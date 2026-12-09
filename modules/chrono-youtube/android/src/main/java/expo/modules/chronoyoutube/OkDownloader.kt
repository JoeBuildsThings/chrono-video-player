package expo.modules.chronoyoutube

import java.util.concurrent.TimeUnit
import okhttp3.OkHttpClient
import okhttp3.RequestBody.Companion.toRequestBody
import org.schabi.newpipe.extractor.downloader.Downloader
import org.schabi.newpipe.extractor.downloader.Request
import org.schabi.newpipe.extractor.downloader.Response
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException

/** NewPipeExtractor HTTP layer backed by OkHttp, modelled on NewPipe's own DownloaderImpl. */
class OkDownloader private constructor() : Downloader() {
  private val client = OkHttpClient.Builder()
    .connectTimeout(20, TimeUnit.SECONDS)
    .readTimeout(30, TimeUnit.SECONDS)
    .build()

  override fun execute(request: Request): Response {
    val method = request.httpMethod()
    val url = request.url()
    val data = request.dataToSend()

    val body = when {
      data != null -> data.toRequestBody()
      method == "POST" || method == "PUT" -> ByteArray(0).toRequestBody()
      else -> null
    }

    val builder = okhttp3.Request.Builder()
      .method(method, body)
      .url(url)
      .header("User-Agent", USER_AGENT)

    for ((name, values) in request.headers()) {
      if (values.size > 1) {
        builder.removeHeader(name)
        values.forEach { builder.addHeader(name, it) }
      } else if (values.size == 1) {
        builder.header(name, values[0])
      }
    }

    client.newCall(builder.build()).execute().use { resp ->
      if (resp.code == 429) {
        throw ReCaptchaException("reCaptcha challenge requested", url)
      }
      val text = resp.body?.string()
      return Response(resp.code, resp.message, resp.headers.toMultimap(), text, resp.request.url.toString())
    }
  }

  companion object {
    const val USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0"
    val instance: OkDownloader by lazy { OkDownloader() }
  }
}
