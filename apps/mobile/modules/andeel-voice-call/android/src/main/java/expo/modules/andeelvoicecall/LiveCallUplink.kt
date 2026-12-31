package expo.modules.andeelvoicecall

import java.nio.ByteBuffer

/**
 * R3 WP1 (QAN-BL-VOICE-24) — everything the phone sends on a live call, in one ordered log, beside the capture thread.
 *
 * The rules are `live-call-uplink.ts`'s, case for case (`LiveCallUplinkTest`), and `LiveCallUplink.swift`'s. Pure: the
 * socket is a [Wire], time is passed in. Every method may be called from any thread; one lock orders them, and the wire
 * only ever queues, so the capture thread waits for no network and no JavaScript.
 *
 * What bounds it: the microphone goes out while the engine runs AND the app's logic is alive. If JavaScript has said
 * nothing for [OWNER_BOUND_MS] (or [SILENCE_MS] once no engine runs), the link is closed here: an app that will never come
 * back holds neither the call nor the person's voice open. The packets live in memory only; nothing is logged or stored.
 */
class LiveCallUplink {
  interface Wire {
    fun text(value: String)
    fun binary(frame: ByteArray)
    fun abandon()
  }

  data class Resent(val controls: Int, val audio: Int)

  private sealed class Item {
    class Audio(val seq: Long, val captureMs: Long, val packet: ByteArray) : Item()
    class Control(val msgId: Long, val text: String, val ownAckOnly: Boolean, val playoutOf: Long?) : Item()
  }

  private val lock = Any()
  private val log = ArrayList<Item>()
  private var wire: Wire? = null
  private var epoch: Long? = null
  private var nextSeq = 0L
  private var newestCaptureMs = -PACKET_MS
  private var muted = false
  /** Holds the engine began whose MUTE the client has not written yet: each keeps the gate closed by itself. */
  private var openHolds = 0
  private var engineRunning = false
  private var over = false
  private var heartbeating = false
  private var heartbeatN = 0L
  private var nextHeartbeatAt = 0L
  private var aliveAt = 0L
  private var audioSent = 0L
  private var audioBuffered = 0L

  /** The socket opened. Nothing but [raw] goes out until [resume]. */
  fun attach(to: Wire, nowMs: Long) = synchronized(lock) {
    if (over) return@synchronized
    wire = to
    epoch = null
    heartbeating = false
    aliveAt = nowMs
  }

  /** The socket [from] is gone (a later one is untouched). */
  fun detach(from: Wire) = synchronized(lock) {
    if (wire === from) drop()
  }

  fun audio(captureMs: Long, packet: ByteArray) = synchronized(lock) {
    if (over || muted || openHolds > 0 || captureMs % PACKET_MS != 0L) return@synchronized
    val item = Item.Audio(nextSeq, captureMs, packet)
    nextSeq = (nextSeq + 1) and MAX_U32
    newestCaptureMs = captureMs
    log.add(item)
    val oldest = newestCaptureMs - RESEND_BUFFER_MS + PACKET_MS
    log.removeAll { it is Item.Audio && it.captureMs < oldest }
    if (epoch != null) send(item) else audioBuffered += 1
  }

  fun control(msgId: Long, text: String, ownAckOnly: Boolean, playoutOf: Long?) = synchronized(lock) {
    if (over) return@synchronized
    if (playoutOf != null) log.removeAll { it is Item.Control && it.playoutOf == playoutOf }
    log.add(Item.Control(msgId, text, ownAckOnly, playoutOf))
    if (epoch != null) wire?.text(text)
  }

  fun settle(msgId: Long) = synchronized(lock) {
    val index = log.indexOfFirst { it is Item.Control && it.msgId == msgId }
    if (index >= 0) log.removeAt(index)
    Unit
  }

  fun raw(text: String) = synchronized(lock) {
    if (!over) wire?.text(text)
    Unit
  }

  /** A fresh connection's STATE: what the server applied leaves the log, what it lacks goes out in the original order. */
  fun resume(epoch: Long, lastMsgId: Long, resuming: Boolean, fromCaptureMs: Long?): Resent = synchronized(lock) {
    if (over || wire == null) return@synchronized Resent(0, 0)
    this.epoch = epoch
    if (resuming) log.removeAll { it is Item.Control && !it.ownAckOnly && it.msgId <= lastMsgId }
    var controls = 0
    var audio = 0
    for (item in log) {
      when (item) {
        is Item.Control -> {
          wire?.text(item.text)
          controls += 1
        }
        is Item.Audio -> if (fromCaptureMs != null && item.captureMs >= fromCaptureMs) {
          send(item)
          audio += 1
        }
      }
    }
    Resent(controls, audio)
  }

  fun nextCaptureMs(): Long = synchronized(lock) { newestCaptureMs + PACKET_MS }

  fun setMuted(value: Boolean) = synchronized(lock) { muted = value }

  /** The engine released the microphone for another call: its clock will jump, so nothing passes until that is bracketed. */
  fun held() = synchronized(lock) { openHolds += 1 }

  fun holdBracketed() = synchronized(lock) { if (openHolds > 0) openHolds -= 1 }

  fun engine(running: Boolean) = synchronized(lock) { engineRunning = running }

  fun startHeartbeat(nowMs: Long) = synchronized(lock) {
    if (over || wire == null) return@synchronized
    heartbeating = true
    nextHeartbeatAt = nowMs + HEARTBEAT_MS
    aliveAt = nowMs
  }

  fun alive(nowMs: Long) = synchronized(lock) { aliveAt = nowMs }

  /** Every [TICK_MS] or so: the HEARTBEAT, and the bound on an app that no longer answers. */
  fun tick(nowMs: Long) = synchronized(lock) {
    val current = wire ?: return@synchronized
    if (nowMs - aliveAt >= if (engineRunning) OWNER_BOUND_MS else SILENCE_MS) {
      drop()
      current.abandon()
      return@synchronized
    }
    if (!heartbeating || nowMs < nextHeartbeatAt) return@synchronized
    current.text("{\"type\":\"HEARTBEAT\",\"n\":$heartbeatN}")
    heartbeatN = (heartbeatN + 1) and MAX_U32
    nextHeartbeatAt = maxOf(nextHeartbeatAt + HEARTBEAT_MS, nowMs + HEARTBEAT_MS / 2)
  }

  fun counters(): Pair<Long, Long> = synchronized(lock) { audioSent to audioBuffered }

  /** The call is over: nothing is kept and nothing more goes out, whatever the engine still produces. */
  fun clear() = synchronized(lock) {
    over = true
    drop()
    log.clear()
  }

  private fun drop() {
    wire = null
    epoch = null
    heartbeating = false
  }

  private fun send(item: Item.Audio) {
    val to = wire ?: return
    to.binary(frame(epoch ?: return, item.seq, item.captureMs, item.packet))
    audioSent += 1
  }

  companion object {
    const val PACKET_MS = 20L
    const val RESEND_BUFFER_MS = 2000L
    const val HEARTBEAT_MS = 1000L
    const val TICK_MS = 250L
    /** The server's `silenceTimeoutMs`, unchanged. */
    const val SILENCE_MS = 3000L
    /** The server's reconnect grace: past it the call could not be taken up again anyway. */
    const val OWNER_BOUND_MS = 30_000L
    private const val MAX_U32 = 0xffff_ffffL

    /** AUDIO (kind 0x01, version 1): epoch, seq, captureMs, reserved 0, big-endian, then one Opus packet. */
    fun frame(epoch: Long, seq: Long, captureMs: Long, packet: ByteArray): ByteArray =
      ByteBuffer.allocate(20 + packet.size).put(1).put(1).putShort(0)
        .putInt(epoch.toInt()).putInt(seq.toInt()).putInt(captureMs.toInt()).putInt(0).put(packet).array()
  }
}
