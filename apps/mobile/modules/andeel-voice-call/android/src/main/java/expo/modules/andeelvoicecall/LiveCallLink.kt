package expo.modules.andeelvoicecall

import android.os.SystemClock
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString

/**
 * R3 WP1 (QAN-BL-VOICE-24) — one live call's socket, native: OkHttp (the library React Native's own WebSocket uses) under the
 * call's [LiveCallUplink]. One link per call; JavaScript opens each connection (URL, subprotocols and headers are its
 * decision) and reads what arrives; only the uplink writes. The header with the bearer is never logged or kept.
 */
class LiveCallLink(private val events: Events) {
  interface Events {
    fun opened(id: Long, protocol: String?)
    fun text(id: Long, text: String)
    fun binary(id: Long, bytes: ByteArray)
    fun closed(id: Long, code: Int)
  }

  val uplink = LiveCallUplink()
  private val lock = Any()
  private var current: Connection? = null
  private var disposed = false
  private val ticker = ScheduledThreadPoolExecutor(1) { Thread(it, "andeel-live-call-link").apply { isDaemon = true } }.apply {
    scheduleWithFixedDelay({ uplink.tick(now()) }, LiveCallUplink.TICK_MS, LiveCallUplink.TICK_MS, TimeUnit.MILLISECONDS)
  }

  fun open(id: Long, url: String, protocols: List<String>, headers: Map<String, String>) {
    val request = Request.Builder().url(url).apply {
      headers.forEach { (name, value) -> header(name, value) }
      header("Sec-WebSocket-Protocol", protocols.joinToString(", "))
    }.build()
    val connection = Connection(id)
    synchronized(lock) {
      if (disposed) return
      current?.cancel()
      current = connection
      connection.socket = CLIENT.newWebSocket(request, connection)
    }
  }

  fun close(id: Long, code: Int, reason: String) {
    val connection = synchronized(lock) { current?.takeIf { it.id == id } } ?: return
    if (connection.socket?.close(code, reason) != true) connection.cancel()
  }

  /** The call is over. The socket's own close (if JavaScript sent one) still goes out; nothing else does. */
  fun dispose() {
    uplink.clear()
    ticker.shutdownNow()
    synchronized(lock) {
      disposed = true
      // Idempotent after a close: OkHttp sends one close frame and then lets the connection go.
      current?.socket?.close(1000, null)
      current = null
    }
  }

  private inner class Connection(val id: Long) : WebSocketListener(), LiveCallUplink.Wire {
    @Volatile var socket: WebSocket? = null
    private var done = false

    override fun onOpen(webSocket: WebSocket, response: Response) {
      socket = webSocket
      if (synchronized(lock) { current !== this }) return webSocket.cancel()
      uplink.attach(this, now())
      events.opened(id, response.header("Sec-WebSocket-Protocol"))
    }

    override fun onMessage(webSocket: WebSocket, text: String) = events.text(id, text)
    override fun onMessage(webSocket: WebSocket, bytes: ByteString) = events.binary(id, bytes.toByteArray())

    // The server's close frame is the close (as React Native's socket): its code reaches JavaScript at once.
    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
      webSocket.close(1000, null)
      finish(code)
    }

    override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = finish(code)
    override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = finish(ABNORMAL)

    override fun text(value: String) {
      socket?.send(value)
    }

    override fun binary(frame: ByteArray) {
      socket?.send(frame.toByteString())
    }

    override fun abandon() = cancel()

    fun cancel() {
      socket?.cancel()
    }

    private fun finish(code: Int) {
      if (synchronized(this) { done.also { done = true } }) return
      uplink.detach(this)
      events.closed(id, code)
    }
  }

  companion object {
    /** RFC 6455: closed without a close frame. */
    private const val ABNORMAL = 1006
    private fun now() = SystemClock.elapsedRealtime()

    /** The timeouts React Native's WebSocket uses: 10 s to connect and to write, no read timeout (the call has its own). */
    private val CLIENT: OkHttpClient by lazy {
      OkHttpClient.Builder().connectTimeout(10, TimeUnit.SECONDS).writeTimeout(10, TimeUnit.SECONDS).readTimeout(0, TimeUnit.MILLISECONDS).build()
    }
  }
}
