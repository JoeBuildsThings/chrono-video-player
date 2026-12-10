package expo.modules.chronoyoutube

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.stream.DeliveryMethod
import org.schabi.newpipe.extractor.stream.StreamInfo
import org.schabi.newpipe.extractor.stream.StreamType

class ResolveException(message: String, cause: Throwable?) :
  CodedException("ERR_YOUTUBE_RESOLVE", message, cause)

class ChronoYoutubeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ChronoYoutube")

    // Runs off the main thread: extraction does network I/O.
    AsyncFunction("resolve") { url: String ->
      ensureInit()
      val info = try {
        StreamInfo.getInfo(ServiceList.YouTube, url)
      } catch (e: Exception) {
        throw ResolveException(e.message ?: e.javaClass.simpleName, e)
      }

      val muxed = info.videoStreams
        .filter { it.isUrl && it.deliveryMethod == DeliveryMethod.PROGRESSIVE_HTTP }
        .map { mapOf("url" to it.content, "height" to it.height, "format" to it.format?.suffix, "codec" to it.codec) }

      val videoOnly = info.videoOnlyStreams
        .filter { it.isUrl && it.deliveryMethod == DeliveryMethod.PROGRESSIVE_HTTP }
        .map { mapOf("url" to it.content, "height" to it.height, "format" to it.format?.suffix, "codec" to it.codec) }

      val audio = info.audioStreams
        .filter { it.isUrl && it.deliveryMethod == DeliveryMethod.PROGRESSIVE_HTTP }
        .map { mapOf("url" to it.content, "bitrate" to it.averageBitrate, "format" to it.format?.suffix) }

      val thumbnail = info.thumbnails.maxByOrNull { it.height }?.url

      mapOf(
        "title" to info.name,
        "uploader" to info.uploaderName,
        "durationSec" to info.duration,
        "thumbnail" to thumbnail,
        "isLive" to (info.streamType == StreamType.LIVE_STREAM || info.streamType == StreamType.AUDIO_LIVE_STREAM),
        "hlsUrl" to info.hlsUrl?.takeIf { it.isNotEmpty() },
        "muxed" to muxed,
        "videoOnly" to videoOnly,
        "audio" to audio
      )
    }
  }

  companion object {
    @Volatile private var initialised = false

    @Synchronized
    private fun ensureInit() {
      if (!initialised) {
        NewPipe.init(OkDownloader.instance)
        initialised = true
      }
    }
  }
}
