package expo.modules.chronocrash

import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ChronoCrashModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ChronoCrash")

    // Normally CrashStore is already set up by CrashLifecycleListener. This covers the case
    // where the lifecycle dispatcher did not run (it is idempotent).
    OnCreate {
      appContext.reactContext?.let { ctx ->
        try {
          CrashStore.install(ctx)
        } catch (_: Throwable) {
        }
      }
    }

    // All functions are synchronous so a crash handler in JS can write before the process dies.
    Function("readLastCrash") { CrashStore.readLastCrash() }

    Function("clearLastCrash") { CrashStore.clear() }

    Function("writeJsCrash") { text: String -> CrashStore.writeJsCrash(text) }

    Function("appendJsEvent") { text: String -> CrashStore.appendJsEvent(text) }

    Function("readJsEvents") { CrashStore.readJsEvents() }

    Function("readExitReport") { CrashStore.readExitReport() }

    // Test hook only, reached through a hidden long press (see modules/chrono-crash/index.ts).
    // Throws on the main thread so the default uncaught handler sees a real native crash.
    Function("crashNativeForTest") {
      Handler(Looper.getMainLooper()).post {
        throw RuntimeException("Chrono test crash (native)", IllegalStateException("Deliberate cause for testing"))
      }
    }
  }
}
