package expo.modules.qandeelreplayexport

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface
import android.opengl.GLES20
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import expo.modules.kotlin.typedarray.TypedArray
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * S8B-07 CP2-A.2 CP-β.2 — one export's hardware H.264 encode and MP4 mux, reused from the REPLAY-LOCAL-01 / -02 proof
 * encoder (V-A / V-B, record §22.2), production-shaped (the PO's Q-2 – Q-5, 2026-11-29):
 *  - the phone's HARDWARE H.264 encoder only (a software fallback is refused), Surface input, VBR under a ceiling, Main
 *    profile at Level 4.0;
 *  - a frame arrives as the export worker's RGBA pixels, copied at once into one of a few fixed buffers (a bounded queue:
 *    `whenFree` says when one is free), then uploaded and drawn into the encoder's input Surface on this encoder's OWN
 *    render thread, with its own EGL context — never the UI thread, never the JS thread, never another thread's context;
 *  - B′0: `repeat` draws the last uploaded frame again, exactly (the same texture), at a later presentation time;
 *  - the audio is the server's video-grade AAC, copied access unit by access unit (never re-encoded), re-timed by each
 *    file's own stated encoder delay (`AacPriming`); CP-β.3: it comes in PARTS (0206 D, at most 20 minutes each), read
 *    one after another, each unit placed at its part's start on the presentation clock, each part deleted once muxed;
 *  - a watchdog thread of its own (and PowerManager's thermal listener, through `heat`) stops the export at SEVERE heat
 *    or when no frame was accepted or encoded for `ExportWatch.STALL_MS` — even while a draw, an upload or the encoder
 *    never returns: it deletes the files at once, says why (`onStop`), and releases the codec from a thread of its own;
 *  - the MP4 is written to `<out>.partial`; `finish` keeps it only when the encoder ended cleanly AND every frame put in
 *    came out (`framesOut == framesIn`), then faststarts it into `<out>.ready`. Only `commit` makes `<out>`;
 *  - `cancel` (the person, a live call, any failure) deletes everything of this export and returns at once.
 * Nothing about the Replay's content is logged or returned: only counts, sizes and timings.
 */
class ReplayVideoEncoder(
  private val out: File,
  private val o: Options,
  private val thermal: () -> Int,
  private val onStop: (String) -> Unit,
) {
  /** CP-β.3: one part of the server's audio, and where it starts on the video's timeline. */
  data class AudioPart(val file: File, val startUs: Long)
  data class Options(val width: Int, val height: Int, val fps: Int, val bitrateCeiling: Int, val iframeSec: Float, val audio: List<AudioPart>)

  private val partial = ReplayExportFiles.partialOf(out)
  private val ready = ReplayExportFiles.readyOf(out)

  private val codecInfo: MediaCodecInfo
  private val codec: MediaCodec
  private val surface: Surface
  private val muxer: MediaMuxer
  private val codecThread = HandlerThread("qrx-codec").apply { start() }
  private val codecHandler = Handler(codecThread.looper)
  private val glThread = HandlerThread("qrx-gl").apply { start() }
  private val gl = Handler(glThread.looper)
  private val watch: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "qrx-watch").apply { isDaemon = true } }
  @Volatile private var videoTrack = -1
  @Volatile private var audioTrack = -1
  @Volatile private var started = false
  @Volatile private var closing = false
  private val eos = CountDownLatch(1)
  @Volatile private var error: String? = null

  /** The part being muxed (the next one is opened on the codec thread once this one ends), or null. */
  @Volatile private var extractor: MediaExtractor? = null
  private var audioPart = 0
  private val audioFormat: MediaFormat?
  private val audioRate: Int
  /** The first part's stated delay (each part states its own, and each is checked against its own). */
  private val audioDelay: Int
  /** Per part: what is left of its delay to remove on the video's timeline, after what the extractor has applied. */
  private val audioShiftsUs: LongArray
  private val audioBuffer: ByteBuffer
  private var lastAudioUs = -1L
  private var tailDropped = 0
  /** The unit read but not yet written (it belongs after the video written so far), or -1. */
  private var audioPendingSize = -1
  private var audioUnits = 0
  private var primingDropped = 0

  // The render thread's own EGL objects (made and used on `glThread` only).
  private var dpy: EGLDisplay = EGL14.EGL_NO_DISPLAY
  private var eglCtx: EGLContext = EGL14.EGL_NO_CONTEXT
  private var win: EGLSurface = EGL14.EGL_NO_SURFACE
  private var prog = 0
  private var texture = 0
  private val vbo: FloatBuffer = ByteBuffer.allocateDirect(8 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f)); position(0) }

  private val frameBytes = o.width * o.height * 4
  /** The bounded frame queue: a frame (or a repeat) takes a slot; the render thread gives it back once drawn. */
  private val slots = ArrayBlockingQueue<ByteBuffer>(SLOTS)
  private val lock = Any()
  private val waiters = ArrayList<(String?) -> Unit>()
  @Volatile private var stopped: String? = null
  @Volatile private var expecting = true
  @Volatile private var lastProgressNs = System.nanoTime()
  private val released = AtomicBoolean(false)

  // Written on the JS thread only.
  private var lastPtsIn = -1L
  private var uploaded = false
  private var nonMonotonic = 0
  // Written on the render / codec threads.
  @Volatile private var framesIn = 0
  @Volatile private var framesOut = 0
  @Volatile private var bytesOut = 0L

  init {
    require(o.width > 0 && o.height > 0 && o.fps > 0 && o.bitrateCeiling > 0) { "bad export options" }
    // The audio first: every part is opened and checked before anything is encoded — a part that does not state its
    // encoder delay, or is not the first part's stream, is refused (CP-β.3). Only the first part stays open.
    require(o.audio.isEmpty() || (o.audio[0].startUs == 0L && o.audio.zipWithNext().all { (a, b) -> b.startUs > a.startUs })) { "bad audio parts" }
    if (o.audio.isNotEmpty()) {
      var first: MediaFormat? = null
      var rate = 0
      var delay = 0
      var maxInput = 64 * 1024
      val shifts = LongArray(o.audio.size)
      for ((k, part) in o.audio.withIndex()) {
        val x = openAudio(part.file)
        try {
          val f = x.getTrackFormat(x.sampleTrackIndex)
          val audioRate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE)
          // CP-γ (HONOR): the extractor states no delay for a part whose edit list carries the lead; the file's own edit list does.
          val stated = if (f.containsKey(KEY_ENCODER_DELAY)) f.getInteger(KEY_ENCODER_DELAY) else AacEditList.delaySamples(part.file, audioRate)
          val audioDelay = AacPriming.delayOf(stated, audioRate)
          shifts[k] = AacPriming.remainingUs(x.sampleTime, audioDelay, audioRate)
          val head = first
          if (head == null) { first = f; rate = audioRate; delay = audioDelay }
          else if (!AacPriming.sameStream(rate, head.getInteger(MediaFormat.KEY_CHANNEL_COUNT), configOf(head),
              audioRate, f.getInteger(MediaFormat.KEY_CHANNEL_COUNT), configOf(f))) throw IllegalStateException("the audio parts are not one stream")
          if (f.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) maxInput = maxOf(maxInput, f.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
        } catch (e: Exception) { x.release(); extractor?.release(); throw e }
        if (k == 0) extractor = x else x.release()
      }
      audioFormat = first; audioRate = rate; audioDelay = delay; audioShiftsUs = shifts
      audioBuffer = ByteBuffer.allocateDirect(maxInput)
    } else {
      audioFormat = null; audioRate = 0; audioDelay = 0; audioShiftsUs = LongArray(0); audioBuffer = ByteBuffer.allocate(0)
    }

    codecInfo = hardwareAvcEncoder() ?: throw IllegalStateException("no hardware H.264 encoder (software fallback refused)")
    val caps = codecInfo.getCapabilitiesForType(AVC)
    val fmt = MediaFormat.createVideoFormat(AVC, o.width, o.height)
    fmt.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
    fmt.setInteger(MediaFormat.KEY_FRAME_RATE, o.fps)
    fmt.setFloat(MediaFormat.KEY_I_FRAME_INTERVAL, o.iframeSec)
    val encoderCaps = caps.encoderCapabilities ?: throw IllegalStateException("the codec is not an encoder")
    if (!encoderCaps.isBitrateModeSupported(MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_VBR)) throw IllegalStateException("the encoder has no VBR")
    fmt.setInteger(MediaFormat.KEY_BITRATE_MODE, MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_VBR)
    fmt.setInteger(MediaFormat.KEY_BIT_RATE, o.bitrateCeiling)
    if (!caps.profileLevels.any { it.profile == MediaCodecInfo.CodecProfileLevel.AVCProfileMain && it.level >= MediaCodecInfo.CodecProfileLevel.AVCLevel4 }) throw IllegalStateException("the encoder has no Main profile at Level 4.0")
    fmt.setInteger(MediaFormat.KEY_PROFILE, MediaCodecInfo.CodecProfileLevel.AVCProfileMain)
    fmt.setInteger(MediaFormat.KEY_LEVEL, MediaCodecInfo.CodecProfileLevel.AVCLevel4)

    partial.delete(); ready.delete(); out.delete(); out.parentFile?.mkdirs()
    muxer = MediaMuxer(partial.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    codec = MediaCodec.createByCodecName(codecInfo.name)
    codec.setCallback(object : MediaCodec.Callback() {
      override fun onInputBufferAvailable(c: MediaCodec, i: Int) {}
      override fun onOutputFormatChanged(c: MediaCodec, f: MediaFormat) {
        if (closing) return
        try {
          videoTrack = muxer.addTrack(f)
          audioFormat?.let { audioTrack = muxer.addTrack(it) }
          muxer.start(); started = true
        } catch (e: Exception) { fail("mux start") }
      }
      override fun onOutputBufferAvailable(c: MediaCodec, i: Int, info: MediaCodec.BufferInfo) {
        if (closing) return
        try {
          val buf = c.getOutputBuffer(i)!!
          if ((info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && info.size > 0 && started) {
            writeAudioUpTo(info.presentationTimeUs)
            buf.position(info.offset); buf.limit(info.offset + info.size)
            muxer.writeSampleData(videoTrack, buf, info)
            framesOut += 1; bytesOut += info.size; lastProgressNs = System.nanoTime()
          }
          c.releaseOutputBuffer(i, false)
          if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) eos.countDown()
        } catch (e: Exception) { fail("mux write") }
      }
      override fun onError(c: MediaCodec, e: MediaCodec.CodecException) { fail("codec") }
    }, codecHandler)
    codec.configure(fmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
    surface = codec.createInputSurface()
    codec.start()

    // The render thread's own EGL context on the encoder's input Surface (shared with nothing).
    val glError = onGl { setUpGl() }
    if (glError != null) { release(); discardFiles(); throw IllegalStateException(glError) }
    repeat(SLOTS) { slots.add(ByteBuffer.allocateDirect(frameBytes)) }
    watch.scheduleAtFixedRate({ check() }, ExportWatch.PERIOD_MS, ExportWatch.PERIOD_MS, TimeUnit.MILLISECONDS)
  }

  private fun setUpGl() {
    dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
    val v = IntArray(2)
    if (!EGL14.eglInitialize(dpy, v, 0, v, 1)) throw IllegalStateException("no EGL display")
    val attrs = intArrayOf(EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
      EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT, EGL_RECORDABLE_ANDROID, 1, EGL14.EGL_NONE)
    val cfgs = arrayOfNulls<EGLConfig>(1); val n = IntArray(1)
    if (!EGL14.eglChooseConfig(dpy, attrs, 0, cfgs, 0, 1, n, 0) || n[0] < 1) throw IllegalStateException("no recordable EGL config")
    eglCtx = EGL14.eglCreateContext(dpy, cfgs[0], EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
    if (eglCtx == EGL14.EGL_NO_CONTEXT) throw IllegalStateException("no GLES context")
    win = EGL14.eglCreateWindowSurface(dpy, cfgs[0], surface, intArrayOf(EGL14.EGL_NONE), 0)
    if (win == EGL14.EGL_NO_SURFACE) throw IllegalStateException("no encoder window surface")
    if (!EGL14.eglMakeCurrent(dpy, win, win, eglCtx)) throw IllegalStateException("makeCurrent")
    prog = program()
    val t = IntArray(1); GLES20.glGenTextures(1, t, 0); texture = t[0]
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texture)
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_NEAREST)
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_NEAREST)
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
    GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 4)
    GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, o.width, o.height, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null)
    if (GLES20.glGetError() != GLES20.GL_NO_ERROR) throw IllegalStateException("texture")
  }

  private fun program(): Int {
    // vUv.y flipped: the pixels' row 0 is the image's top (Skia's top-left origin), and GL's texture row 0 is v = 0.
    val vs = "attribute vec2 aPos; varying highp vec2 vUv; void main(){ vUv = vec2((aPos.x+1.0)*0.5, 1.0-(aPos.y+1.0)*0.5); gl_Position = vec4(aPos,0.0,1.0); }"
    val fs = "precision highp float; varying highp vec2 vUv; uniform sampler2D uTex; void main(){ gl_FragColor = vec4(texture2D(uTex, vUv).rgb, 1.0); }"
    fun sh(t: Int, src: String): Int { val x = GLES20.glCreateShader(t); GLES20.glShaderSource(x, src); GLES20.glCompileShader(x); val ok = IntArray(1); GLES20.glGetShaderiv(x, GLES20.GL_COMPILE_STATUS, ok, 0); if (ok[0] == 0) throw IllegalStateException("shader"); return x }
    val p = GLES20.glCreateProgram(); GLES20.glAttachShader(p, sh(GLES20.GL_VERTEX_SHADER, vs)); GLES20.glAttachShader(p, sh(GLES20.GL_FRAGMENT_SHADER, fs))
    GLES20.glBindAttribLocation(p, 0, "aPos"); GLES20.glLinkProgram(p); return p
  }

  val encoderName: String get() = codecInfo.name

  /** Runs `block` on the render thread and waits (bounded); the error, or null. */
  private fun onGl(block: () -> Unit): String? {
    val done = CountDownLatch(1)
    var failure: String? = null
    if (!gl.post { try { block() } catch (e: Exception) { failure = e.message ?: "gl" } finally { done.countDown() } }) return "the render thread has ended"
    return if (done.await(GL_WAIT_S, TimeUnit.SECONDS)) failure else "the render thread did not answer"
  }

  // ── frames (called on the JS thread; the work runs on the render thread) ─────────────────────────────────────────

  /** `then(null)` once a slot is free, or `then(reason)` once the export is stopped. */
  fun whenFree(then: (String?) -> Unit) {
    var answer: String? = null
    var now = true
    synchronized(lock) {
      val s = stopped
      if (s != null) answer = s
      else if (slots.peek() == null) { waiters.add(then); now = false }
    }
    if (now) then(answer)
  }

  private fun takeSlot(ptsUs: Long): ByteBuffer {
    stopped?.let { throw IllegalStateException(it) }
    error?.let { throw IllegalStateException(it) }
    if (ptsUs <= lastPtsIn) { nonMonotonic += 1; throw IllegalStateException("presentation time must increase") }
    return slots.poll() ?: throw IllegalStateException("no free slot (await ready)")
  }

  private fun giveBack(slot: ByteBuffer) {
    slots.offer(slot)
    val next: ((String?) -> Unit)? = synchronized(lock) { if (waiters.isEmpty()) null else waiters.removeAt(0) }
    next?.invoke(null)
  }

  /** One drawn frame: its RGBA pixels, copied now; uploaded and encoded on the render thread. */
  fun frameRgba(pixels: TypedArray, ptsUs: Long) {
    if (pixels.byteLength != frameBytes) throw IllegalStateException("a frame is ${o.width} x ${o.height} RGBA")
    val slot = takeSlot(ptsUs)
    slot.clear(); slot.put(pixels.toDirectBuffer()); slot.flip()
    lastPtsIn = ptsUs; uploaded = true; lastProgressNs = System.nanoTime()
    if (!gl.post { try { if (!closing) { upload(slot); draw(ptsUs) } } catch (e: Exception) { fail("render") } finally { giveBack(slot) } }) giveBack(slot)
  }

  /** B′0: the last uploaded frame again, exactly, at `ptsUs`. */
  fun repeat(ptsUs: Long) {
    if (!uploaded) throw IllegalStateException("nothing to repeat")
    val slot = takeSlot(ptsUs)
    lastPtsIn = ptsUs; lastProgressNs = System.nanoTime()
    if (!gl.post { try { if (!closing) draw(ptsUs) } catch (e: Exception) { fail("render") } finally { giveBack(slot) } }) giveBack(slot)
  }

  private fun upload(slot: ByteBuffer) {
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texture)
    GLES20.glTexSubImage2D(GLES20.GL_TEXTURE_2D, 0, 0, 0, o.width, o.height, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, slot)
  }

  private fun draw(ptsUs: Long) {
    GLES20.glViewport(0, 0, o.width, o.height); GLES20.glDisable(GLES20.GL_BLEND)
    GLES20.glUseProgram(prog); GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texture)
    GLES20.glUniform1i(GLES20.glGetUniformLocation(prog, "uTex"), 0)
    GLES20.glEnableVertexAttribArray(0); GLES20.glVertexAttribPointer(0, 2, GLES20.GL_FLOAT, false, 0, vbo)
    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    EGLExt.eglPresentationTimeANDROID(dpy, win, ptsUs * 1000)
    if (!EGL14.eglSwapBuffers(dpy, win)) throw IllegalStateException("swap")
    framesIn += 1; lastProgressNs = System.nanoTime()
  }

  // ── the watchdog ─────────────────────────────────────────────────────────────────────────────────────────────────

  /** PowerManager's thermal listener (the module forwards it): SEVERE stops the export at once. */
  fun heat(status: Int) { if (ExportCapability.mustStop(status)) stop("THERMAL") }

  private fun check() {
    val status = try { thermal() } catch (e: Exception) { 0 }
    ExportWatch.verdict(status, (System.nanoTime() - lastProgressNs) / 1_000_000, expecting && stopped == null)?.let { stop(it) }
  }

  private fun fail(what: String) {
    if (error == null) error = what
    eos.countDown()
    if (expecting) stop("ENCODER")
  }

  /** The watchdog's stop: the files go now, the reason is said, and the codec is released from a thread of its own. */
  fun stop(reason: String) {
    if (end(reason)) onStop(reason)
  }

  /** Cancels the export (the person, a live call, any failure): everything is deleted; nothing is waited on. */
  fun cancel() { end("CANCELLED") }

  private fun end(reason: String): Boolean {
    val pending: List<(String?) -> Unit>
    synchronized(lock) {
      if (stopped != null) return false
      stopped = reason; expecting = false
      pending = ArrayList(waiters); waiters.clear()
    }
    discardFiles()
    pending.forEach { it(reason) }
    Thread({ release(); discardFiles() }, "qrx-stop").start()
    return true
  }

  // ── the end ──────────────────────────────────────────────────────────────────────────────────────────────────────

  /** Ends the encode (off the JS thread). Keeps the file only when everything that went in came out; then faststarts it. */
  fun finish(): Map<String, Any?> {
    synchronized(lock) { stopped?.let { return failed(it) }; expecting = false }
    val signalled = onGl { codec.signalEndOfInputStream() } == null
    val ended = signalled && eos.await(EOS_WAIT_S, TimeUnit.SECONDS)
    if (ended && error == null && stopped == null) {
      val audio = CountDownLatch(1)
      codecHandler.post {
        try {
          writeAudioUpTo(Long.MAX_VALUE)
          // Every part, to its end (CP-β.3): an audio that stopped short is no file.
          if (audioPart != o.audio.size) error = "mux audio"
        } catch (e: Exception) { error = "mux audio" } finally { audio.countDown() }
      }
      if (!audio.await(GL_WAIT_S, TimeUnit.SECONDS)) error = "mux audio"
    }
    val muxed = release()
    // The server's audio is an intermediate: deleted once muxed, whatever the outcome (§22.4), every part of it.
    o.audio.forEach { it.file.delete() }
    stopped?.let { return failed(it) }
    val fine = ended && error == null && muxed && started && framesIn > 0 && framesOut == framesIn
    val partialBytes = if (partial.isFile) partial.length() else 0L
    var chunks = -1
    var sanitized: ExportSanitizer.Report? = null
    if (fine) {
      try { chunks = Faststart.apply(partial, ready) } catch (e: Exception) { partial.delete(); ready.delete() }
      // CP2-B (P-3): the privacy sanitization, in place, before the file can be committed; a refusal keeps no file.
      if (chunks >= 0) {
        try { sanitized = ExportSanitizer.apply(ready) } catch (e: Exception) {
          error = "sanitize " + ((e as? ExportSanitizer.Refused)?.let { if (it.at.isEmpty()) it.refusal else "${it.refusal} ${it.at}" } ?: "IO"); ready.delete(); chunks = -1
        }
      }
    } else partial.delete()
    val ok = fine && chunks >= 0 && ready.isFile && stopped == null
    val bytes = if (ok) ready.length() else 0L
    return mapOf(
      "ok" to ok, "encoder" to codecInfo.name, "framesIn" to framesIn, "framesOut" to framesOut, "videoBytes" to bytesOut,
      "audioUnits" to audioUnits, "primingDropped" to primingDropped, "encoderDelay" to audioDelay, "audioRate" to audioRate,
      "audioParts" to o.audio.size, "tailDropped" to tailDropped,
      "nonMonotonic" to nonMonotonic, "error" to (if (ok) null else (error ?: if (!ended) "no end of stream" else "incomplete")),
      "bytes" to bytes, "partialBytes" to partialBytes,
      // Faststart's copy holds the `.partial` and the `.ready` at once; a rename (moov already first) holds one file.
      "peakBytes" to (if (ok && chunks > 0) partialBytes + bytes else partialBytes),
      "sanitizeMs" to (sanitized?.millis ?: 0L), "sanitizedBoxes" to (sanitized?.freedBoxes ?: 0), "moovBytes" to (sanitized?.moovBytes ?: 0),
    )
  }

  private fun failed(reason: String): Map<String, Any?> = mapOf(
    "ok" to false, "encoder" to codecInfo.name, "framesIn" to framesIn, "framesOut" to framesOut, "videoBytes" to bytesOut,
    "audioUnits" to audioUnits, "primingDropped" to primingDropped, "encoderDelay" to audioDelay, "audioRate" to audioRate,
    "audioParts" to o.audio.size, "tailDropped" to tailDropped,
    "nonMonotonic" to nonMonotonic, "error" to reason, "bytes" to 0L, "partialBytes" to 0L, "peakBytes" to 0L,
  )

  /**
   * Releases everything once, in order: the render thread's EGL objects (on it), the codec (here: a stuck codec blocks
   * only this thread), then the muxer on the codec's own thread (after its last callback). Whether the muxer closed.
   */
  private fun release(): Boolean {
    if (!released.compareAndSet(false, true)) return false
    closing = true
    watch.shutdownNow()
    onGl { releaseGl() }
    try { codec.stop() } catch (e: Exception) {}
    try { codec.release() } catch (e: Exception) {}
    var muxed = false
    val closed = CountDownLatch(1)
    codecHandler.post {
      try { if (started) { muxer.stop(); muxed = true } } catch (e: Exception) {}
      try { muxer.release() } catch (e: Exception) {}
      try { extractor?.release() } catch (e: Exception) {}
      closed.countDown()
    }
    val inTime = closed.await(GL_WAIT_S, TimeUnit.SECONDS)
    try { surface.release() } catch (e: Exception) {}
    glThread.quitSafely(); codecThread.quitSafely()
    return inTime && muxed
  }

  private fun releaseGl() {
    if (dpy == EGL14.EGL_NO_DISPLAY) return
    if (texture != 0) GLES20.glDeleteTextures(1, intArrayOf(texture), 0)
    if (prog != 0) GLES20.glDeleteProgram(prog)
    EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
    if (win != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(dpy, win)
    if (eglCtx != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(dpy, eglCtx)
    EGL14.eglReleaseThread()
    win = EGL14.EGL_NO_SURFACE; eglCtx = EGL14.EGL_NO_CONTEXT
  }

  /** The server audio, unit by unit and part after part, up to the video's `ptsUs` (on the codec thread). */
  private fun writeAudioUpTo(ptsUs: Long) {
    if (audioTrack < 0) return
    val info = MediaCodec.BufferInfo()
    while (true) {
      val x = extractor ?: return
      if (audioPendingSize < 0) {
        audioBuffer.clear()
        val size = x.readSampleData(audioBuffer, 0)
        if (size < 0) { nextAudioPart(); continue }
        audioPendingSize = size
      }
      val local = AacPriming.retimedUs(x.sampleTime, audioShiftsUs[audioPart])
      if (local == null) { primingDropped += 1; audioPendingSize = -1; x.advance(); continue }
      val part = o.audio[audioPart]
      val t = AacPriming.placedUs(local, part.startUs, o.audio.getOrNull(audioPart + 1)?.let { it.startUs - part.startUs }, audioRate)
      if (t == null) { tailDropped += 1; audioPendingSize = -1; x.advance(); continue }
      if (t > ptsUs) return
      if (t <= lastAudioUs) throw IllegalStateException("audio out of order")
      lastAudioUs = t
      val sync = (x.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0
      info.set(0, audioPendingSize, t, if (sync) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
      audioBuffer.position(0); audioBuffer.limit(audioPendingSize)
      muxer.writeSampleData(audioTrack, audioBuffer, info)
      audioUnits += 1; audioPendingSize = -1; x.advance()
    }
  }

  /** The part just muxed is deleted at once (its storage is the next part's); the next one, if any, is opened. */
  private fun nextAudioPart() {
    try { extractor?.release() } catch (e: Exception) {}
    extractor = null
    o.audio[audioPart].file.delete()
    audioPart += 1
    if (audioPart < o.audio.size) extractor = openAudio(o.audio[audioPart].file)
  }

  /** A part's extractor with its AAC track selected, or a refusal. */
  private fun openAudio(file: File): MediaExtractor {
    val x = MediaExtractor()
    try {
      x.setDataSource(file.path)
      val track = (0 until x.trackCount).firstOrNull { x.getTrackFormat(it).getString(MediaFormat.KEY_MIME) == "audio/mp4a-latm" }
        ?: throw IllegalStateException("the audio is not AAC")
      x.selectTrack(track)
      return x
    } catch (e: Exception) { x.release(); throw e }
  }

  /** The stream's AudioSpecificConfig: every part must carry the first part's. */
  private fun configOf(f: MediaFormat): ByteArray? = f.getByteBuffer("csd-0")?.let { b -> ByteArray(b.remaining()).also { b.duplicate().get(it) } }

  /** The verified file becomes the export's unsaved MP4 (only after the server's revalidation). */
  fun commit(): File {
    if (stopped != null || !ready.isFile) throw IllegalStateException("nothing to commit")
    if (!ready.renameTo(out)) { ready.delete(); throw IllegalStateException("commit failed") }
    // CP2-B (P-1): the marker says this file passed the sanitization in `finish` (written only after the rename, synced).
    val marker = ReplayExportFiles.markerOf(out)
    try { java.io.FileOutputStream(marker).use { it.write(ExportSanitizer.CONTRACT_ID.toByteArray(Charsets.US_ASCII)); it.fd.sync() } }
    catch (e: Exception) { out.delete(); marker.delete(); throw IllegalStateException("commit failed") }
    return out
  }

  fun discardFiles() { partial.delete(); ready.delete(); out.delete(); ReplayExportFiles.markerOf(out).delete(); o.audio.forEach { it.file.delete() } }

  companion object {
    const val AVC = "video/avc"
    const val KEY_ENCODER_DELAY = "encoder-delay"
    /** The bounded frame queue: frames in flight between the worker and the encoder (3 × 3.7 MB at 720 × 1280). */
    const val SLOTS = 3
    private const val GL_WAIT_S = 10L
    private const val EOS_WAIT_S = 30L
    private const val EGL_RECORDABLE_ANDROID = 0x3142

    /**
     * The phone's hardware H.264 encoder, or null (a software-only codec is never chosen). Before Android 10 (API 29) the
     * platform cannot say which codec is hardware, so there is none: fail-closed, never a name-based guess.
     */
    fun hardwareAvcEncoder(): MediaCodecInfo? {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
      return MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.firstOrNull {
        it.isEncoder && it.supportedTypes.contains(AVC) && it.isHardwareAccelerated && !it.isSoftwareOnly
      }
    }
  }
}
