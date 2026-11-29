package expo.modules.qandeelreplayexport

/**
 * S8B-07 CP2-A.2 CP-β.2 (the PO's Q-4, 2026-11-29) — the export's watchdog rule, pure: it runs on a thread of its own,
 * so heat and a stall stop an export even while its rendering (the worker), its upload (the render thread) or its
 * encoder never returns. The module feeds it the thermal status and the time since the export last made progress (a
 * frame encoded or a frame accepted); it names why the export must stop, or nothing.
 */
object ExportWatch {
  /** How often the watchdog looks (it also hears PowerManager's thermal listener at once). */
  const val PERIOD_MS = 500L
  /** PROPOSED: no frame accepted or encoded for this long while frames are expected — the export is stalled. */
  const val STALL_MS = 15_000L

  /** THERMAL at SEVERE and above; STALL after `STALL_MS` without progress while frames are expected; else null. */
  fun verdict(thermalStatus: Int, sinceProgressMs: Long, expectingFrames: Boolean): String? = when {
    ExportCapability.mustStop(thermalStatus) -> "THERMAL"
    expectingFrames && sinceProgressMs >= STALL_MS -> "STALL"
    else -> null
  }
}
