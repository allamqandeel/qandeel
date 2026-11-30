package expo.modules.qandeelreplayexport

import android.app.ActivityManager
import android.content.Context
import android.media.MediaCodecInfo
import android.os.Build
import android.os.PowerManager
import android.os.StatFs
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.typedarray.Uint8Array
import java.io.File
import java.net.HttpURLConnection
import java.util.concurrent.Executors

/**
 * S8B-07 CP2-A.2 CP-β.2 — the Replay video export's native half (Android). The JS export engine hands it each frame's
 * pixels (drawn by the export's worklet runtime); its encoder's own render thread uploads and encodes them. This module
 * never decides what is drawn, never reads anything outside its own app-private folder, and never makes a file the
 * user keeps (CP2-B owns any save or share).
 *
 * At its creation (app start) the export folder is swept: an export a crash or a kill interrupted leaves nothing. While
 * an export runs, PowerManager's thermal listener and the encoder's watchdog can stop it on their own (`onStop`).
 */
class QandeelReplayExportModule : Module() {
  private val ctx: Context get() = appContext.reactContext ?: throw IllegalStateException("no context")
  private val root: File get() = ctx.noBackupFilesDir
  @Volatile private var encoder: ReplayVideoEncoder? = null
  private var heatListener: Any? = null
  private val heatExecutor = Executors.newSingleThreadExecutor { r -> Thread(r, "qrx-heat").apply { isDaemon = true } }
  private val fetchExecutor = Executors.newSingleThreadExecutor { r -> Thread(r, "qrx-fetch").apply { isDaemon = true } }
  /** The audio fetch: a cancel bumps the generation (a fetch of an older one never places its file) and closes it. */
  private val fetchLock = Any()
  @Volatile private var fetchGeneration = 0
  @Volatile private var fetching: HttpURLConnection? = null
  /** CP2-B: one delivery at a time (save or upload) on its own thread; a cancel bumps the generation and closes the upload. */
  private val deliverExecutor = Executors.newSingleThreadExecutor { r -> Thread(r, "qrx-deliver").apply { isDaemon = true } }
  @Volatile private var deliveryGeneration = 0
  @Volatile private var uploading: HttpURLConnection? = null

  override fun definition() = ModuleDefinition {
    Name("QandeelReplayExport")

    Events("onStop", "onUploadProgress")

    OnCreate { try { ReplayExportFiles.sweep(root) } catch (e: Exception) {} }

    OnDestroy { cancelFetch(); cancelDelivery(); encoder?.cancel(); encoder = null; unlistenHeat() }

    // ---- CP2-B: the finished video's deliveries, from the one sanitized working copy (ReplayDelivery) ----

    /** The working copy's size and SHA-256, or null when it is not deliverable (not the folder's marked MP4). */
    AsyncFunction("workingCopy") { path: String, promise: Promise ->
      val f = ReplayDelivery.deliverable(root, path)
      if (f == null) promise.resolve(null)
      else deliverExecutor.execute {
        try { val (bytes, sha) = ReplayDelivery.facts(f); promise.resolve(mapOf("bytes" to bytes.toDouble(), "sha256" to sha)) }
        catch (e: Exception) { promise.resolve(null) }
      }
    }

    /** DOWNLOAD: "SAVED", "CANCELLED", "UNAVAILABLE", "NOT_DELIVERABLE" or "FAILED". */
    AsyncFunction("saveToLibrary") { path: String, promise: Promise ->
      val f = ReplayDelivery.deliverable(root, path)
      if (f == null) { promise.resolve("NOT_DELIVERABLE"); return@AsyncFunction }
      val gen = deliveryGeneration
      deliverExecutor.execute {
        val outcome = try { ReplayDelivery.saveToGallery(ctx, f) { deliveryGeneration != gen } } catch (e: Exception) { "FAILED" }
        promise.resolve(outcome)
      }
    }

    /** SHARE_EXTERNALLY: the system chooser with the file; "HANDED" (it proves nothing was sent), "NOT_DELIVERABLE" or "FAILED". */
    AsyncFunction("share") { path: String, promise: Promise ->
      val f = ReplayDelivery.deliverable(root, path)
      val activity = appContext.currentActivity
      if (f == null) promise.resolve("NOT_DELIVERABLE")
      else if (activity == null) promise.resolve("FAILED")
      else activity.runOnUiThread { promise.resolve(try { ReplayDelivery.share(activity, f) } catch (e: Exception) { "FAILED" }) }
    }

    /** PUBLISH: the working copy as the upload's one PUT; resolves { status, body } ({ status: 0 } when cancelled or unreachable). */
    AsyncFunction("upload") { url: String, headers: Map<String, String>, path: String, promise: Promise ->
      val f = ReplayDelivery.deliverable(root, path)
      if (f == null || !AudioFetch.allowed(url)) { promise.resolve(mapOf("status" to 0, "body" to "")); return@AsyncFunction }
      val gen = deliveryGeneration
      deliverExecutor.execute {
        val (status, body) = try {
          ReplayDelivery.upload(url, headers, f, opened = { uploading = it }, cancelled = { deliveryGeneration != gen },
            progress = { sent, total -> sendEvent("onUploadProgress", mapOf("sent" to sent.toDouble(), "total" to total.toDouble())) })
        } catch (e: Exception) { 0 to "" } finally { if (deliveryGeneration == gen) uploading = null }
        promise.resolve(mapOf("status" to status, "body" to body))
      }
    }

    /** Cancels a running save (its pending row deleted) or upload (its connection closed), at once. */
    Function("cancelDelivery") { cancelDelivery() }

    /** Revokes the share's grants and deletes the working copy and its marker. Whether a file went. */
    Function("discardWorkingCopy") { path: String ->
      val f = try { ReplayExportFiles.inside(root, path) } catch (e: Exception) { null }
      if (f == null) false else {
        ReplayDelivery.revoke(ctx, f)
        ReplayExportFiles.markerOf(f).delete()
        f.delete()
      }
    }

    /** D-7: whether this phone can export a Replay of `durationMs` now, and every reason it cannot. */
    Function("capability") { width: Int, height: Int, durationMs: Double ->
      val enc = ReplayVideoEncoder.hardwareAvcEncoder()
      val caps = enc?.getCapabilitiesForType(ReplayVideoEncoder.AVC)
      val mem = ActivityManager.MemoryInfo().also { (ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(it) }
      ReplayExportFiles.dir(root).mkdirs()
      val facts = ExportCapability.Facts(
        hardwareEncoder = enc?.name,
        mainProfileLevel4 = caps?.profileLevels?.any { it.profile == MediaCodecInfo.CodecProfileLevel.AVCProfileMain && it.level >= MediaCodecInfo.CodecProfileLevel.AVCLevel4 } == true,
        surfaceInput = caps?.colorFormats?.contains(MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface) == true,
        sizeSupported = caps?.videoCapabilities?.isSizeSupported(width, height) == true,
        lowMemory = mem.lowMemory,
        availableMemory = mem.availMem,
        thermalStatus = thermalStatus(),
        freeBytes = StatFs(ReplayExportFiles.dir(root).path).availableBytes,
      )
      val reasons = ExportCapability.reasons(facts, durationMs.toLong())
      mapOf("capable" to reasons.isEmpty(), "reasons" to reasons, "encoder" to enc?.name)
    }

    /** Empties the export folder (before every export; the module also does it at app start). */
    Function("sweep") { ReplayExportFiles.sweep(root) }

    /** The folder the export's own inputs (the server's audio file) are written into. */
    Function("folder") { ReplayExportFiles.dir(root).also { it.mkdirs() }.path }

    Function("thermal") { thermalStatus() }

    /**
     * Fetches one part of the server's video-grade audio (CP-β.3: `audio-NNN.m4a`) into the export folder on its own
     * thread (qrx-fetch) and resolves with its path. https only (or this device's loopback); a `discard` cancels it and
     * no file of it remains.
     */
    AsyncFunction("fetchAudio") { url: String, headers: Map<String, String>, part: Int, promise: Promise ->
      val gen = fetchGeneration
      if (part < 0) promise.reject("ERR_REPLAY_EXPORT_AUDIO", "bad audio part", null)
      else if (!AudioFetch.allowed(url)) promise.reject("ERR_REPLAY_EXPORT_AUDIO", "the export's audio is fetched over https only", null)
      else fetchExecutor.execute {
        try {
          val f = AudioFetch.fetch(url, headers, ReplayExportFiles.dir(root), AudioFetch.nameOf(part), fetchLock, opened = { fetching = it }, isCurrent = { fetchGeneration == gen })
          promise.resolve(f.path)
        } catch (e: Exception) {
          promise.reject("ERR_REPLAY_EXPORT_AUDIO", if (fetchGeneration == gen) "the audio fetch failed" else "cancelled", null)
        } finally { if (fetchGeneration == gen) fetching = null }
      }
    }

    Function("begin") { id: String, width: Int, height: Int, fps: Int, bitrateCeiling: Int, iframeSec: Double, audioPaths: List<String>, audioStartsUs: List<Double> ->
      if (encoder != null) throw IllegalStateException("an export is already running")
      // CP-β.3: the server's audio parts, each a file of the export folder, each at its start on the video's timeline.
      require(audioPaths.size == audioStartsUs.size && audioStartsUs.all { it >= 0 && it == Math.floor(it) && it < 9.0e15 }) { "bad audio parts" }
      val audio = audioPaths.map { ReplayExportFiles.inside(root, it) }.zip(audioStartsUs) { file, startUs -> ReplayVideoEncoder.AudioPart(file, startUs.toLong()) }
      val e = ReplayVideoEncoder(
        ReplayExportFiles.output(root, id), ReplayVideoEncoder.Options(width, height, fps, bitrateCeiling, iframeSec.toFloat(), audio),
        thermal = { thermalStatus() },
        onStop = { reason -> sendEvent("onStop", mapOf("reason" to reason)) },
      )
      encoder = e
      listenHeat(e)
      mapOf("encoder" to e.encoderName)
    }

    /** Resolves once the encoder's bounded frame queue has a free slot; rejects once the export is stopped. */
    AsyncFunction("ready") { promise: Promise ->
      val e = encoder
      if (e == null) promise.reject("ERR_REPLAY_EXPORT", "no export is running", null)
      else e.whenFree { stopped -> if (stopped == null) promise.resolve(null) else promise.reject("ERR_REPLAY_EXPORT_STOPPED", stopped, null) }
    }

    Function("frameRgba") { pixels: Uint8Array, ptsUs: Double ->
      val e = encoder ?: throw IllegalStateException("no export is running")
      try { e.frameRgba(pixels, ptsUs.toLong()) } catch (x: Exception) { encoder = null; unlistenHeat(); e.cancel(); throw x }
    }

    Function("repeat") { ptsUs: Double ->
      val e = encoder ?: throw IllegalStateException("no export is running")
      try { e.repeat(ptsUs.toLong()) } catch (x: Exception) { encoder = null; unlistenHeat(); e.cancel(); throw x }
    }

    /** Ends the encode off the JS thread (the end of stream, the last audio, faststart). */
    AsyncFunction("finish") {
      val e = encoder ?: throw IllegalStateException("no export is running")
      unlistenHeat()
      val result = e.finish()
      if (result["ok"] != true) { encoder = null; e.discardFiles() }
      result
    }

    Function("commit") {
      val e = encoder ?: throw IllegalStateException("no export is running")
      encoder = null
      try { e.commit().path } catch (x: Exception) { e.discardFiles(); throw x }
    }

    /** Cancels the running export (or discards a finished, uncommitted one) and deletes all of its files, at once. */
    Function("discard") {
      cancelFetch()
      val e = encoder
      encoder = null
      unlistenHeat()
      e?.cancel()
      synchronized(fetchLock) { ReplayExportFiles.sweep(root) }
    }
  }

  private fun cancelDelivery() {
    deliveryGeneration += 1
    val c = uploading
    uploading = null
    if (c != null) Thread({ try { c.disconnect() } catch (e: Exception) {} }, "qrx-upload-stop").apply { isDaemon = true }.start()
  }

  /** Stops the audio fetch at once: its connection is closed and its file is never placed (the caller sweeps). */
  private fun cancelFetch() {
    synchronized(fetchLock) { fetchGeneration += 1 }
    val c = fetching
    fetching = null
    if (c != null) Thread({ try { c.disconnect() } catch (e: Exception) {} }, "qrx-fetch-stop").apply { isDaemon = true }.start()
  }

  private fun power(): PowerManager = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager

  private fun thermalStatus(): Int = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) power().currentThermalStatus else 0

  private fun listenHeat(e: ReplayVideoEncoder) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    val l = PowerManager.OnThermalStatusChangedListener { status -> e.heat(status) }
    power().addThermalStatusListener(heatExecutor, l)
    heatListener = l
  }

  private fun unlistenHeat() {
    val l = heatListener ?: return
    heatListener = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) try { power().removeThermalStatusListener(l as PowerManager.OnThermalStatusChangedListener) } catch (e: Exception) {}
  }
}
