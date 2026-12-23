package expo.modules.chronocrash

import android.annotation.TargetApi
import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import android.os.Process
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.io.PrintWriter
import java.io.StringWriter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.system.exitProcess

/**
 * Crash files live in filesDir/crash. Everything here is synchronous and swallows its own
 * failures: crash capture must never be the reason the app dies.
 *
 * Files only ever contain stack traces, Android exit records and device facts. No URLs,
 * file names of videos or user data are written on purpose.
 */
object CrashStore {
  private const val DIR = "crash"
  private const val CRASH_FILE = "last-crash.txt"
  private const val EVENTS_FILE = "js-events.txt"
  private const val EXIT_SEEN_FILE = "exit-seen.txt"
  private const val MAX_CRASH_BYTES = 64 * 1024
  private const val MAX_EVENTS_BYTES = 16 * 1024
  private const val MAX_TRACE_IN_BYTES = 512 * 1024
  private const val MAX_TRACE_OUT_CHARS = 10 * 1024
  private const val EVENT_SEPARATOR = "\n~~~~\n"

  /** A JS fatal is followed by a native rethrow (JavascriptException); keep both in one report. */
  private const val FOLLOW_UP_WINDOW_MS = 20_000L

  @Volatile private var appContext: Context? = null
  @Volatile private var crashDir: File? = null
  @Volatile private var staticHeader: String = ""
  private val lock = Any()

  @Volatile private var handlerInstalled = false

  fun install(context: Context) {
    init(context)
    synchronized(lock) {
      if (handlerInstalled) return
      handlerInstalled = true
      val current = Thread.getDefaultUncaughtExceptionHandler()
      if (current !is ChronoCrashHandler) {
        Thread.setDefaultUncaughtExceptionHandler(ChronoCrashHandler(current))
      }
    }
  }

  fun init(context: Context) {
    if (crashDir != null) return
    synchronized(lock) {
      if (crashDir != null) return
      val app = context.applicationContext ?: context
      appContext = app
      staticHeader = try {
        buildStaticHeader(app)
      } catch (_: Throwable) {
        "Device: ${Build.MODEL} (${Build.MANUFACTURER})\n"
      }
      val dir = File(app.filesDir, DIR)
      if (!dir.exists()) dir.mkdirs()
      crashDir = dir
    }
  }

  // ---------------------------------------------------------------- native crash

  fun writeNativeCrash(thread: Thread, error: Throwable) {
    val dir = crashDir ?: return
    val report = buildString {
      append("Chrono Player crash report\n")
      append("Type: native uncaught exception\n")
      append("Time (UTC): ").append(utcNow()).append('\n')
      append("Thread: ").append(thread.name).append('\n')
      append(staticHeader)
      append(safeMemoryNow())
      append("\nStack trace:\n")
      append(stackTraceOf(error))
    }
    synchronized(lock) {
      val file = File(dir, CRASH_FILE)
      val previous = recentJsReport(file)
      val text = if (previous != null) "$previous\n\n=== Native follow up ===\n$report" else report
      writeAtomic(file, text, MAX_CRASH_BYTES)
    }
  }

  private fun recentJsReport(file: File): String? = try {
    if (file.exists() && System.currentTimeMillis() - file.lastModified() < FOLLOW_UP_WINDOW_MS) {
      val text = readCapped(file, MAX_CRASH_BYTES)
      if (text.contains("Type: JS")) text else null
    } else {
      null
    }
  } catch (_: Throwable) {
    null
  }

  private fun stackTraceOf(error: Throwable): String = try {
    val sw = StringWriter()
    // printStackTrace includes the full "Caused by" chain and suppressed exceptions.
    error.printStackTrace(PrintWriter(sw))
    sw.toString()
  } catch (_: Throwable) {
    // Allocation failed (likely OutOfMemoryError): fall back to a minimal walk.
    try {
      val sb = StringBuilder()
      var t: Throwable? = error
      var depth = 0
      while (t != null && depth < 8) {
        sb.append(if (depth == 0) "" else "Caused by: ").append(t.toString()).append('\n')
        for (frame in t.stackTrace.take(40)) sb.append("\tat ").append(frame.toString()).append('\n')
        t = t.cause
        depth++
      }
      sb.toString()
    } catch (_: Throwable) {
      error.javaClass.name
    }
  }

  // ---------------------------------------------------------------- JS side

  fun writeJsCrash(text: String) {
    val dir = crashDir ?: return
    val report = buildString {
      append("Chrono Player crash report\n")
      append("Type: JS error\n")
      append("Time (UTC): ").append(utcNow()).append('\n')
      append(staticHeader)
      append(safeMemoryNow())
      append('\n')
      append(text)
      if (!text.endsWith("\n")) append('\n')
    }
    synchronized(lock) {
      writeAtomic(File(dir, CRASH_FILE), report, MAX_CRASH_BYTES)
    }
  }

  fun readLastCrash(): String? {
    val dir = crashDir ?: return null
    synchronized(lock) {
      val file = File(dir, CRASH_FILE)
      return try {
        if (file.exists() && file.length() > 0) readCapped(file, MAX_CRASH_BYTES) else null
      } catch (_: Throwable) {
        null
      }
    }
  }

  /** Small rolling log for non fatal JS errors and unhandled promise rejections. */
  fun appendJsEvent(text: String) {
    val dir = crashDir ?: return
    synchronized(lock) {
      try {
        val file = File(dir, EVENTS_FILE)
        val existing = if (file.exists()) readCapped(file, MAX_EVENTS_BYTES) else ""
        val entry = "[${utcNow()}] ${text.take(4 * 1024)}"
        val entries = (if (existing.isEmpty()) emptyList() else existing.split(EVENT_SEPARATOR)).toMutableList()
        entries.add(entry)
        var joined = entries.joinToString(EVENT_SEPARATOR)
        while (entries.size > 1 && joined.toByteArray(Charsets.UTF_8).size > MAX_EVENTS_BYTES) {
          entries.removeAt(0)
          joined = entries.joinToString(EVENT_SEPARATOR)
        }
        writeAtomic(file, joined, MAX_EVENTS_BYTES)
      } catch (_: Throwable) {
      }
    }
  }

  fun readJsEvents(): String? {
    val dir = crashDir ?: return null
    synchronized(lock) {
      val file = File(dir, EVENTS_FILE)
      return try {
        if (file.exists() && file.length() > 0) readCapped(file, MAX_EVENTS_BYTES) else null
      } catch (_: Throwable) {
        null
      }
    }
  }

  /** Clears the crash file and the event log, and marks Android exit records as seen. */
  fun clear() {
    val dir = crashDir ?: return
    synchronized(lock) {
      try {
        File(dir, CRASH_FILE).delete()
        File(dir, EVENTS_FILE).delete()
      } catch (_: Throwable) {
      }
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) markExitsSeen(dir)
      } catch (_: Throwable) {
      }
    }
  }

  // ---------------------------------------------------------------- Android exit records

  /**
   * Abnormal process deaths recorded by Android since the last clear(): native crashes (for
   * example a SIGSEGV inside libVLC), ANRs and low memory kills while visible. None of these
   * can be caught by a Java handler, so this is the only way to see them without adb.
   * Requires Android 11 (API 30); returns null below that.
   */
  fun readExitReport(): String? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    val dir = crashDir ?: return null
    return try {
      synchronized(lock) { buildExitReport(dir) }
    } catch (_: Throwable) {
      null
    }
  }

  @TargetApi(Build.VERSION_CODES.R)
  private fun exitInfos(): List<ApplicationExitInfo> {
    val ctx = appContext ?: return emptyList()
    val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return emptyList()
    // pid 0 = any process of this package; newest first.
    return am.getHistoricalProcessExitReasons(ctx.packageName, 0, 16)
  }

  @TargetApi(Build.VERSION_CODES.R)
  private fun markExitsSeen(dir: File) {
    val newest = exitInfos().maxOfOrNull { it.timestamp } ?: return
    writeAtomic(File(dir, EXIT_SEEN_FILE), newest.toString(), 64)
  }

  private fun readSeen(dir: File): Long = try {
    val f = File(dir, EXIT_SEEN_FILE)
    if (f.exists()) f.readText().trim().toLong() else 0L
  } catch (_: Throwable) {
    0L
  }

  @TargetApi(Build.VERSION_CODES.R)
  private fun isAbnormal(info: ApplicationExitInfo): Boolean = when (info.reason) {
    ApplicationExitInfo.REASON_CRASH,
    ApplicationExitInfo.REASON_CRASH_NATIVE,
    ApplicationExitInfo.REASON_ANR,
    ApplicationExitInfo.REASON_INITIALIZATION_FAILURE,
    ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE,
    ApplicationExitInfo.REASON_DEPENDENCY_DIED -> true
    // Kills that only matter when the user was looking at the app.
    ApplicationExitInfo.REASON_LOW_MEMORY,
    ApplicationExitInfo.REASON_SIGNALED,
    ApplicationExitInfo.REASON_OTHER,
    ApplicationExitInfo.REASON_UNKNOWN,
    ApplicationExitInfo.REASON_PERMISSION_CHANGE,
    ApplicationExitInfo.REASON_FREEZER ->
      info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_PERCEPTIBLE
    else -> false
  }

  @TargetApi(Build.VERSION_CODES.R)
  private fun buildExitReport(dir: File): String? {
    val all = exitInfos()
    val seen = readSeen(dir)
    val fresh = all.filter { it.timestamp > seen && isAbnormal(it) }
    if (fresh.isEmpty()) return null

    val sb = StringBuilder()
    sb.append("Android exit records (newest first)\n")
    for (info in fresh.take(6)) sb.append(describeExit(info))

    fresh.firstOrNull { it.reason == ApplicationExitInfo.REASON_CRASH_NATIVE }?.let { info ->
      // API 31+ attaches the tombstone (a protobuf). Keep only safe, frame like strings.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val strings = traceStrings(info)
        if (!strings.isNullOrEmpty()) {
          sb.append("\nNative crash tombstone, filtered strings (${utc(info.timestamp)}):\n").append(strings)
        }
      }
    }
    fresh.firstOrNull { it.reason == ApplicationExitInfo.REASON_ANR }?.let { info ->
      val strings = traceStrings(info)
      if (!strings.isNullOrEmpty()) {
        sb.append("\nANR trace, start (${utc(info.timestamp)}):\n").append(strings)
      }
    }

    val others = all.filter { it !in fresh }.take(5)
    if (others.isNotEmpty()) {
      sb.append("\nOther recent exits:\n")
      for (info in others) {
        sb.append("  ").append(utc(info.timestamp)).append("  ").append(reasonName(info.reason))
          .append("  ").append(importanceName(info.importance)).append('\n')
      }
    }
    sb.append('\n').append(staticHeader)
    return sb.toString()
  }

  @TargetApi(Build.VERSION_CODES.R)
  private fun describeExit(info: ApplicationExitInfo): String = buildString {
    append("\n").append(utc(info.timestamp)).append('\n')
    append("  Reason: ").append(reasonName(info.reason)).append('\n')
    append("  Importance: ").append(importanceName(info.importance)).append('\n')
    append("  Status: ").append(info.status).append('\n')
    info.description?.takeIf { it.isNotBlank() }?.let { append("  Detail: ").append(sanitizeLine(it.take(300))).append('\n') }
    append("  Memory: pss ").append(info.pss / 1024).append(" MB, rss ").append(info.rss / 1024).append(" MB\n")
    append("  Process: ").append(info.processName ?: "?").append('\n')
  }

  @TargetApi(Build.VERSION_CODES.R)
  private fun traceStrings(info: ApplicationExitInfo): String? = try {
    info.traceInputStream?.use { extractSafeStrings(it) }
  } catch (_: Throwable) {
    null
  }

  /** Printable runs from a text or protobuf trace, with anything that could carry user data removed. */
  private fun extractSafeStrings(input: InputStream): String {
    val out = StringBuilder()
    val run = StringBuilder()
    val seen = HashSet<String>()
    val buf = ByteArray(8192)
    var total = 0

    fun flush() {
      if (run.length >= 4) {
        val line = run.toString().trim()
        if (line.length in 4..240 && isSafeTraceLine(line) && seen.add(line)) {
          out.append(line).append('\n')
        }
      }
      run.setLength(0)
    }

    while (total < MAX_TRACE_IN_BYTES && out.length < MAX_TRACE_OUT_CHARS) {
      val n = input.read(buf)
      if (n < 0) break
      for (i in 0 until n) {
        val b = buf[i].toInt() and 0xff
        if (b in 0x20..0x7e) run.append(b.toChar()) else flush()
      }
      total += n
    }
    flush()
    return if (out.length > MAX_TRACE_OUT_CHARS) out.substring(0, MAX_TRACE_OUT_CHARS) + "\n[truncated]\n" else out.toString()
  }

  private val unsafeMarkers = listOf(
    "://", "/storage/", "/sdcard", "content:", "file:", "@", "token", "key=", "auth", "cookie",
    "password", "secret", "bearer", "session", "http", "www."
  )

  private fun isSafeTraceLine(line: String): Boolean {
    val lower = line.lowercase(Locale.US)
    return unsafeMarkers.none { lower.contains(it) }
  }

  private fun sanitizeLine(line: String): String = if (isSafeTraceLine(line)) line else "[removed]"

  private fun reasonName(reason: Int): String = when (reason) {
    ApplicationExitInfo.REASON_EXIT_SELF -> "EXIT_SELF"
    ApplicationExitInfo.REASON_SIGNALED -> "SIGNALED"
    ApplicationExitInfo.REASON_LOW_MEMORY -> "LOW_MEMORY (killed for memory)"
    ApplicationExitInfo.REASON_CRASH -> "CRASH (Java)"
    ApplicationExitInfo.REASON_CRASH_NATIVE -> "CRASH_NATIVE (C or C++ code)"
    ApplicationExitInfo.REASON_ANR -> "ANR (app froze)"
    ApplicationExitInfo.REASON_INITIALIZATION_FAILURE -> "INITIALIZATION_FAILURE"
    ApplicationExitInfo.REASON_PERMISSION_CHANGE -> "PERMISSION_CHANGE"
    ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE -> "EXCESSIVE_RESOURCE_USAGE"
    ApplicationExitInfo.REASON_USER_REQUESTED -> "USER_REQUESTED"
    ApplicationExitInfo.REASON_USER_STOPPED -> "USER_STOPPED"
    ApplicationExitInfo.REASON_DEPENDENCY_DIED -> "DEPENDENCY_DIED"
    ApplicationExitInfo.REASON_OTHER -> "OTHER"
    ApplicationExitInfo.REASON_FREEZER -> "FREEZER"
    ApplicationExitInfo.REASON_PACKAGE_STATE_CHANGE -> "PACKAGE_STATE_CHANGE"
    ApplicationExitInfo.REASON_PACKAGE_UPDATED -> "PACKAGE_UPDATED"
    else -> "UNKNOWN ($reason)"
  }

  private fun importanceName(importance: Int): String = when {
    importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND -> "foreground ($importance)"
    importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND_SERVICE -> "foreground service ($importance)"
    importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE -> "visible ($importance)"
    importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_PERCEPTIBLE -> "perceptible ($importance)"
    importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_SERVICE -> "service ($importance)"
    importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_CACHED -> "background ($importance)"
    else -> "gone ($importance)"
  }

  // ---------------------------------------------------------------- device facts

  private fun buildStaticHeader(ctx: Context): String = buildString {
    val (versionName, versionCode) = try {
      val info = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
      @Suppress("DEPRECATION")
      val code = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else info.versionCode.toLong()
      (info.versionName ?: "?") to code
    } catch (_: Throwable) {
      "?" to -1L
    }
    append("App: ").append(versionName).append(" (").append(versionCode).append(")\n")
    append("Device: ").append(Build.MODEL).append(" (").append(Build.MANUFACTURER).append(")\n")
    append("Android: ").append(Build.VERSION.RELEASE).append(" (SDK ").append(Build.VERSION.SDK_INT).append(")\n")
    append("ABIs: ").append(Build.SUPPORTED_ABIS.joinToString(", ")).append('\n')
    append("Process: ").append(if (Process.is64Bit()) "64 bit" else "32 bit").append('\n')
    try {
      val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val mi = ActivityManager.MemoryInfo()
      am.getMemoryInfo(mi)
      append("RAM: ").append(mi.totalMem / MB).append(" MB total, low RAM device ")
        .append(if (am.isLowRamDevice) "yes" else "no")
        .append(", heap class ").append(am.memoryClass).append(" MB")
        .append(", large heap class ").append(am.largeMemoryClass).append(" MB\n")
    } catch (_: Throwable) {
    }
  }

  private fun safeMemoryNow(): String = try {
    val rt = Runtime.getRuntime()
    val used = (rt.totalMemory() - rt.freeMemory()) / MB
    val sb = StringBuilder()
    sb.append("Java heap: ").append(used).append(" of ").append(rt.maxMemory() / MB).append(" MB\n")
    appContext?.let { ctx ->
      val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
      if (am != null) {
        val mi = ActivityManager.MemoryInfo()
        am.getMemoryInfo(mi)
        sb.append("System RAM free: ").append(mi.availMem / MB).append(" MB")
          .append(if (mi.lowMemory) " (low memory)" else "").append('\n')
      }
    }
    sb.toString()
  } catch (_: Throwable) {
    ""
  }

  // ---------------------------------------------------------------- file helpers

  private const val MB = 1024L * 1024L

  private fun utcNow(): String = utc(System.currentTimeMillis())

  private fun utc(millis: Long): String = try {
    val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    fmt.timeZone = TimeZone.getTimeZone("UTC")
    fmt.format(Date(millis))
  } catch (_: Throwable) {
    millis.toString()
  }

  private fun readCapped(file: File, cap: Int): String {
    file.inputStream().use { input ->
      val bytes = ByteArray(minOf(file.length(), cap.toLong()).toInt())
      var off = 0
      while (off < bytes.size) {
        val n = input.read(bytes, off, bytes.size - off)
        if (n < 0) break
        off += n
      }
      return String(bytes, 0, off, Charsets.UTF_8)
    }
  }

  private fun writeAtomic(file: File, text: String, cap: Int) {
    try {
      var bytes = text.toByteArray(Charsets.UTF_8)
      if (bytes.size > cap) {
        val marker = "\n[truncated]\n".toByteArray(Charsets.UTF_8)
        bytes = bytes.copyOf(cap - marker.size) + marker
      }
      file.parentFile?.let { if (!it.exists()) it.mkdirs() }
      val tmp = File(file.parentFile, file.name + ".tmp")
      FileOutputStream(tmp).use { out ->
        out.write(bytes)
        out.flush()
        out.fd.sync()
      }
      if (!tmp.renameTo(file)) {
        file.delete()
        tmp.renameTo(file)
      }
    } catch (_: Throwable) {
    }
  }
}

/** Records the crash synchronously, then hands over to whatever handler was installed before. */
class ChronoCrashHandler(
  private val previous: Thread.UncaughtExceptionHandler?
) : Thread.UncaughtExceptionHandler {
  private val handling = AtomicBoolean(false)

  override fun uncaughtException(thread: Thread, error: Throwable) {
    if (handling.compareAndSet(false, true)) {
      try {
        CrashStore.writeNativeCrash(thread, error)
      } catch (_: Throwable) {
      }
    }
    if (previous != null) {
      previous.uncaughtException(thread, error)
    } else {
      Process.killProcess(Process.myPid())
      exitProcess(10)
    }
  }
}
