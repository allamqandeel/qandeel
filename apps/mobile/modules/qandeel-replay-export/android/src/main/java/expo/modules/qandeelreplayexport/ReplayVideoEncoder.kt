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
import android.opengl.GLES30
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * S8B-07 CP2-A.2 CP-β.2 — one export's hardware H.264 encode and MP4 mux, reused from the REPLAY-LOCAL-01 / -02 proof
 * encoder (V-A / V-B, record §22.2), production-shaped:
 *  - the phone's HARDWARE H.264 encoder only (a software fallback is refused), Surface input, VBR under a ceiling, Main
 *    profile at Level 4.0 (WP0 §5 KEEP);
 *  - the frame arrives as the renderer's GPU texture: drawn into the encoder's input Surface by an EGL context SHARED
 *    with the renderer's, on the calling thread, which gets its own context back — no CPU readback;
 *  - the audio is the server's video-grade AAC file, copied access unit by access unit (never re-encoded), re-timed by
 *    the file's own stated encoder delay (`AacPriming`);
 *  - the MP4 is written to `<out>.partial`; `finish` keeps it only when the encoder ended cleanly AND every frame put in
 *    came out (`framesOut == framesIn`), then faststarts it into `<out>.ready`. Only `commit` makes `<out>`;
 *  - `abort` (cancel, a live call, heat, any failure) deletes everything of this export.
 * Nothing about the Replay's content is logged or returned: only counts and timings.
 */
class ReplayVideoEncoder(private val out: File, private val o: Options) {
  data class Options(val width: Int, val height: Int, val fps: Int, val bitrateCeiling: Int, val iframeSec: Float, val audio: File?)

  private val partial = ReplayExportFiles.partialOf(out)
  private val ready = ReplayExportFiles.readyOf(out)

  private val codecInfo: MediaCodecInfo
  private val codec: MediaCodec
  private val surface: Surface
  private val muxer: MediaMuxer
  private val thread = HandlerThread("qandeel-replay-export").apply { start() }
  @Volatile private var videoTrack = -1
  @Volatile private var audioTrack = -1
  @Volatile private var started = false
  private val eos = CountDownLatch(1)
  @Volatile private var error: String? = null

  private val extractor: MediaExtractor?
  private val audioFormat: MediaFormat?
  private val audioRate: Int
  private val audioDelay: Int
  private val audioBuffer: ByteBuffer
  /** The unit read but not yet written (it belongs after the video written so far), or -1. */
  private var audioPendingSize = -1
  private var audioUnits = 0
  private var primingDropped = 0

  private val dpy: EGLDisplay
  private val eglCtx: EGLContext
  private val win: EGLSurface
  private var prog = 0
  private var sampler = 0
  private val vbo: FloatBuffer

  private var framesIn = 0
  @Volatile private var framesOut = 0
  @Volatile private var bytesOut = 0L
  private var lastPtsIn = -1L
  @Volatile private var nonMonotonic = 0

  init {
    require(o.width > 0 && o.height > 0 && o.fps > 0 && o.bitrateCeiling > 0) { "bad export options" }
    // The audio first: a file that does not state its encoder delay is refused before anything is encoded.
    if (o.audio != null) {
      val x = MediaExtractor()
      x.setDataSource(o.audio.path)
      val track = (0 until x.trackCount).firstOrNull { x.getTrackFormat(it).getString(MediaFormat.KEY_MIME) == "audio/mp4a-latm" }
        ?: run { x.release(); throw IllegalStateException("the audio is not AAC") }
      x.selectTrack(track)
      val f = x.getTrackFormat(track)
      audioRate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE)
      audioDelay = AacPriming.delayOf(if (f.containsKey(KEY_ENCODER_DELAY)) f.getInteger(KEY_ENCODER_DELAY) else null, audioRate)
      audioBuffer = ByteBuffer.allocateDirect(if (f.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) f.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) else 64 * 1024)
      extractor = x; audioFormat = f
    } else {
      extractor = null; audioFormat = null; audioRate = 0; audioDelay = 0; audioBuffer = ByteBuffer.allocate(0)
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
        try {
          videoTrack = muxer.addTrack(f)
          audioFormat?.let { audioTrack = muxer.addTrack(it) }
          muxer.start(); started = true
        } catch (e: Exception) { error = "mux start"; eos.countDown() }
      }
      override fun onOutputBufferAvailable(c: MediaCodec, i: Int, info: MediaCodec.BufferInfo) {
        try {
          val buf = c.getOutputBuffer(i)!!
          if ((info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && info.size > 0 && started) {
            writeAudioUpTo(info.presentationTimeUs)
            buf.position(info.offset); buf.limit(info.offset + info.size)
            muxer.writeSampleData(videoTrack, buf, info)
            framesOut += 1; bytesOut += info.size
          }
          c.releaseOutputBuffer(i, false)
          if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) eos.countDown()
        } catch (e: Exception) { error = "mux write"; eos.countDown() }
      }
      override fun onError(c: MediaCodec, e: MediaCodec.CodecException) { error = "codec"; eos.countDown() }
    }, Handler(thread.looper))
    codec.configure(fmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
    surface = codec.createInputSurface()
    codec.start()

    // EGL, shared with the renderer's context current on this thread (its texture is then visible here).
    val prevDpy = EGL14.eglGetCurrentDisplay(); val prevCtx = EGL14.eglGetCurrentContext()
    val prevDraw = EGL14.eglGetCurrentSurface(EGL14.EGL_DRAW); val prevRead = EGL14.eglGetCurrentSurface(EGL14.EGL_READ)
    if (prevCtx == EGL14.EGL_NO_CONTEXT) throw IllegalStateException("the renderer's EGL context must be current on the calling thread")
    dpy = prevDpy
    val attrs = intArrayOf(EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
      EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT, EGL_RECORDABLE_ANDROID, 1, EGL14.EGL_NONE)
    val cfgs = arrayOfNulls<EGLConfig>(1); val n = IntArray(1)
    if (!EGL14.eglChooseConfig(dpy, attrs, 0, cfgs, 0, 1, n, 0) || n[0] < 1) throw IllegalStateException("no recordable EGL config")
    eglCtx = EGL14.eglCreateContext(dpy, cfgs[0], prevCtx, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE), 0)
    if (eglCtx == EGL14.EGL_NO_CONTEXT) throw IllegalStateException("no shared GLES 3 context")
    win = EGL14.eglCreateWindowSurface(dpy, cfgs[0], surface, intArrayOf(EGL14.EGL_NONE), 0)
    if (win == EGL14.EGL_NO_SURFACE) throw IllegalStateException("no encoder window surface")
    vbo = ByteBuffer.allocateDirect(8 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f)); position(0) }
    EGL14.eglMakeCurrent(dpy, win, win, eglCtx)
    prog = program()
    // A sampler object, so the renderer's texture's own parameters are never touched.
    val s = IntArray(1); GLES30.glGenSamplers(1, s, 0); sampler = s[0]
    GLES30.glSamplerParameteri(sampler, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_NEAREST); GLES30.glSamplerParameteri(sampler, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_NEAREST)
    GLES30.glSamplerParameteri(sampler, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE); GLES30.glSamplerParameteri(sampler, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
    EGL14.eglMakeCurrent(prevDpy, prevDraw, prevRead, prevCtx)
  }

  private fun program(): Int {
    // vUv.y flipped: texture row 0 is the image's top (Skia's top-left origin).
    val vs = "attribute vec2 aPos; varying highp vec2 vUv; void main(){ vUv = vec2((aPos.x+1.0)*0.5, 1.0-(aPos.y+1.0)*0.5); gl_Position = vec4(aPos,0.0,1.0); }"
    val fs = "precision highp float; varying highp vec2 vUv; uniform sampler2D uTex; void main(){ gl_FragColor = vec4(texture2D(uTex, vUv).rgb, 1.0); }"
    fun sh(t: Int, src: String): Int { val x = GLES20.glCreateShader(t); GLES20.glShaderSource(x, src); GLES20.glCompileShader(x); val ok = IntArray(1); GLES20.glGetShaderiv(x, GLES20.GL_COMPILE_STATUS, ok, 0); if (ok[0] == 0) throw IllegalStateException("shader"); return x }
    val p = GLES20.glCreateProgram(); GLES20.glAttachShader(p, sh(GLES20.GL_VERTEX_SHADER, vs)); GLES20.glAttachShader(p, sh(GLES20.GL_FRAGMENT_SHADER, fs))
    GLES20.glBindAttribLocation(p, 0, "aPos"); GLES20.glLinkProgram(p); return p
  }

  val encoderName: String get() = codecInfo.name

  /** One frame: the renderer's texture → the encoder's Surface at `ptsUs` (strictly increasing). */
  fun frame(texId: Int, ptsUs: Long) {
    error?.let { throw IllegalStateException(it) }
    if (ptsUs <= lastPtsIn) { nonMonotonic += 1; throw IllegalStateException("presentation time must increase") }
    val pd = EGL14.eglGetCurrentDisplay(); val pc = EGL14.eglGetCurrentContext(); val pdr = EGL14.eglGetCurrentSurface(EGL14.EGL_DRAW); val prd = EGL14.eglGetCurrentSurface(EGL14.EGL_READ)
    if (!EGL14.eglMakeCurrent(dpy, win, win, eglCtx)) throw IllegalStateException("makeCurrent")
    try {
      GLES20.glViewport(0, 0, o.width, o.height); GLES20.glDisable(GLES20.GL_BLEND)
      GLES20.glUseProgram(prog); GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
      GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texId); GLES30.glBindSampler(0, sampler)
      GLES20.glUniform1i(GLES20.glGetUniformLocation(prog, "uTex"), 0)
      GLES20.glEnableVertexAttribArray(0); GLES20.glVertexAttribPointer(0, 2, GLES20.GL_FLOAT, false, 0, vbo)
      GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
      GLES30.glBindSampler(0, 0); GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, 0)
      EGLExt.eglPresentationTimeANDROID(dpy, win, ptsUs * 1000)
      if (!EGL14.eglSwapBuffers(dpy, win)) throw IllegalStateException("swap")
    } finally {
      EGL14.eglMakeCurrent(pd, pdr, prd, pc)
    }
    lastPtsIn = ptsUs; framesIn += 1
  }

  /** The server audio, unit by unit, up to the video's `ptsUs` (on the encoder thread; at the end, after it stopped). */
  private fun writeAudioUpTo(ptsUs: Long) {
    val x = extractor ?: return
    if (audioTrack < 0) return
    val info = MediaCodec.BufferInfo()
    while (true) {
      if (audioPendingSize < 0) {
        audioBuffer.clear()
        val size = x.readSampleData(audioBuffer, 0)
        if (size < 0) return
        audioPendingSize = size
      }
      val t = AacPriming.retimedUs(x.sampleTime, audioDelay, audioRate)
      if (t == null) { primingDropped += 1; audioPendingSize = -1; x.advance(); continue }
      if (t > ptsUs) return
      val sync = (x.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0
      info.set(0, audioPendingSize, t, if (sync) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
      audioBuffer.position(0); audioBuffer.limit(audioPendingSize)
      muxer.writeSampleData(audioTrack, audioBuffer, info)
      audioUnits += 1; audioPendingSize = -1; x.advance()
    }
  }

  /** Ends the encode. Keeps the file only when everything that went in came out; then faststarts it to `<out>.ready`. */
  fun finish(): Map<String, Any?> {
    codec.signalEndOfInputStream()
    val ended = eos.await(30, TimeUnit.SECONDS)
    var stopped = true
    try { if (ended && error == null) writeAudioUpTo(Long.MAX_VALUE) } catch (e: Exception) { error = "mux audio" }
    try { codec.stop() } catch (e: Exception) {}
    codec.release()
    try { if (started) muxer.stop() } catch (e: Exception) { stopped = false }
    muxer.release(); releaseGl(); surface.release(); extractor?.release(); thread.quitSafely()
    val fine = ended && error == null && stopped && started && framesIn > 0 && framesOut == framesIn
    var chunks = -1
    if (fine) {
      try { chunks = Faststart.apply(partial, ready) } catch (e: Exception) { partial.delete(); ready.delete() }
    } else partial.delete()
    val ok = fine && chunks >= 0 && ready.isFile
    return mapOf(
      "ok" to ok, "encoder" to codecInfo.name, "framesIn" to framesIn, "framesOut" to framesOut, "videoBytes" to bytesOut,
      "audioUnits" to audioUnits, "primingDropped" to primingDropped, "encoderDelay" to audioDelay, "audioRate" to audioRate,
      "nonMonotonic" to nonMonotonic, "error" to (if (ok) null else (error ?: if (!ended) "no end of stream" else "incomplete")),
      "bytes" to (if (ok) ready.length() else 0L),
    )
  }

  /** The verified file becomes the export's unsaved MP4 (only after the server's revalidation). */
  fun commit(): File {
    if (!ready.isFile) throw IllegalStateException("nothing to commit")
    if (!ready.renameTo(out)) { ready.delete(); throw IllegalStateException("commit failed") }
    return out
  }

  /** Stops everything and deletes every file of this export. */
  fun abort() {
    try { codec.stop() } catch (e: Exception) {}
    try { codec.release() } catch (e: Exception) {}
    try { if (started) muxer.stop() } catch (e: Exception) {}
    try { muxer.release() } catch (e: Exception) {}
    try { releaseGl() } catch (e: Exception) {}
    try { surface.release() } catch (e: Exception) {}
    try { extractor?.release() } catch (e: Exception) {}
    thread.quitSafely()
    discardFiles()
  }

  fun discardFiles() { partial.delete(); ready.delete(); out.delete() }

  private var glReleased = false
  private fun releaseGl() {
    if (glReleased) return
    glReleased = true
    val pd = EGL14.eglGetCurrentDisplay(); val pc = EGL14.eglGetCurrentContext(); val pdr = EGL14.eglGetCurrentSurface(EGL14.EGL_DRAW); val prd = EGL14.eglGetCurrentSurface(EGL14.EGL_READ)
    EGL14.eglMakeCurrent(dpy, win, win, eglCtx)
    if (sampler != 0) GLES30.glDeleteSamplers(1, intArrayOf(sampler), 0)
    GLES20.glDeleteProgram(prog)
    if (pc != EGL14.EGL_NO_CONTEXT) EGL14.eglMakeCurrent(pd, pdr, prd, pc) else EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
    EGL14.eglDestroySurface(dpy, win); EGL14.eglDestroyContext(dpy, eglCtx)
  }

  companion object {
    const val AVC = "video/avc"
    const val KEY_ENCODER_DELAY = "encoder-delay"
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
