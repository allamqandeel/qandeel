package expo.modules.qandeelreplayexport

import android.app.ActivityManager
import android.content.Context
import android.media.MediaCodecInfo
import android.os.Build
import android.os.PowerManager
import android.os.StatFs
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * S8B-07 CP2-A.2 CP-β.2 — the Replay video export's native half (Android). The JS export engine drives it frame by frame
 * on the thread whose GPU context renders the frames; this module never decides what is drawn, never reads anything
 * outside its own app-private folder, and never makes a file the user keeps (CP2-B owns any save or share).
 *
 * At its creation (app start) the export folder is swept: an export a crash or a kill interrupted leaves nothing.
 */
class QandeelReplayExportModule : Module() {
  private val ctx: Context get() = appContext.reactContext ?: throw IllegalStateException("no context")
  private val root: File get() = ctx.noBackupFilesDir
  private var encoder: ReplayVideoEncoder? = null

  override fun definition() = ModuleDefinition {
    Name("QandeelReplayExport")

    OnCreate { try { ReplayExportFiles.sweep(root) } catch (e: Exception) {} }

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

    Function("begin") { id: String, width: Int, height: Int, fps: Int, bitrateCeiling: Int, iframeSec: Double, audioPath: String? ->
      if (encoder != null) throw IllegalStateException("an export is already running")
      val audio = audioPath?.let { ReplayExportFiles.inside(root, it) }
      val e = ReplayVideoEncoder(ReplayExportFiles.output(root, id), ReplayVideoEncoder.Options(width, height, fps, bitrateCeiling, iframeSec.toFloat(), audio))
      encoder = e
      mapOf("encoder" to e.encoderName)
    }

    Function("frame") { texId: Int, ptsUs: Double ->
      val e = encoder ?: throw IllegalStateException("no export is running")
      try { e.frame(texId, ptsUs.toLong()) } catch (x: Exception) { encoder = null; e.abort(); throw x }
    }

    Function("finish") {
      val e = encoder ?: throw IllegalStateException("no export is running")
      val result = e.finish()
      if (result["ok"] != true) { encoder = null; e.discardFiles() }
      result
    }

    Function("commit") {
      val e = encoder ?: throw IllegalStateException("no export is running")
      encoder = null
      try { e.commit().path } catch (x: Exception) { e.discardFiles(); throw x }
    }

    /** Cancels the running export (or discards a finished, uncommitted one) and deletes all of its files. */
    Function("discard") {
      val e = encoder
      encoder = null
      e?.abort()
      ReplayExportFiles.sweep(root)
    }
  }

  private fun thermalStatus(): Int =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).currentThermalStatus else 0
}
