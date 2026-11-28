package expo.modules.qandeelreplayexport

/**
 * S8B-07 CP2-A.2 CP-β.2 — D-7: the export is offered by capability (encoder, memory, thermal, storage), never by a model
 * list. Pure: the module gathers the facts, this decides. Every reason a phone is not capable is named; none is guessed
 * away. The thresholds are PROPOSED for the PO's review (record §22.10), from the HONOR proofs (V-B: RSS ≤ 412 MB,
 * thermal status 0) and the VBR ceiling.
 */
object ExportCapability {
  /** PowerManager.THERMAL_STATUS_LIGHT: an export starts only at NONE or LIGHT. */
  const val START_THERMAL_MAX = 1
  /** PowerManager.THERMAL_STATUS_SEVERE: a running export stops here (the phone is protected, never pushed). */
  const val STOP_THERMAL_AT = 3
  const val MIN_AVAILABLE_MEMORY = 512L * 1024 * 1024
  /** The VBR ceiling bounds the video's rate, so its size: 8 Mb/s = 1000 bytes per ms, twice (the `.partial` and faststart). */
  const val BYTES_PER_MS_BOUND = 2 * 1000L
  const val STORAGE_MARGIN = 64L * 1024 * 1024

  data class Facts(
    /** The hardware H.264 encoder's name, or null when the phone has none (software is refused). */
    val hardwareEncoder: String?,
    val mainProfileLevel4: Boolean,
    val surfaceInput: Boolean,
    val sizeSupported: Boolean,
    val lowMemory: Boolean,
    val availableMemory: Long,
    val thermalStatus: Int,
    val freeBytes: Long,
  )

  fun storageNeeded(durationMs: Long): Long = durationMs * BYTES_PER_MS_BOUND + STORAGE_MARGIN

  /** Empty: capable. Otherwise every reason, in a fixed order. */
  fun reasons(f: Facts, durationMs: Long): List<String> {
    require(durationMs > 0) { "a Replay has a duration" }
    val out = ArrayList<String>()
    if (f.hardwareEncoder == null) out += "NO_HARDWARE_ENCODER"
    else {
      if (!f.mainProfileLevel4) out += "NO_MAIN_PROFILE_LEVEL_4"
      if (!f.surfaceInput) out += "NO_SURFACE_INPUT"
      if (!f.sizeSupported) out += "SIZE_NOT_SUPPORTED"
    }
    if (f.lowMemory || f.availableMemory < MIN_AVAILABLE_MEMORY) out += "LOW_MEMORY"
    if (f.thermalStatus > START_THERMAL_MAX) out += "THERMAL"
    if (f.freeBytes < storageNeeded(durationMs)) out += "LOW_STORAGE"
    return out
  }

  fun mustStop(thermalStatus: Int): Boolean = thermalStatus >= STOP_THERMAL_AT
}
