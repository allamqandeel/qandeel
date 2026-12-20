import Foundation

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — the export's watchdog rule (the PO's Q-4), pure and the same as Android's `ExportWatch.kt`:
/// it runs on a queue of its own, so heat and a stall stop an export even while its rendering, its pixel conversion or its
/// encoder never returns. The writer feeds it the heat (`ExportThermal`) and the time since the export last made progress.
enum ExportWatch {
  /// How often the watchdog looks (it also hears `ProcessInfo.thermalStateDidChangeNotification` at once).
  static let periodMs: Int64 = 500
  /// PROPOSED: no frame accepted or encoded for this long while frames are expected — the export is stalled.
  static let stallMs: Int64 = 15_000

  /// THERMAL at SEVERE and above; STALL after `stallMs` without progress while frames are expected; else nil.
  static func verdict(thermalStatus: Int, sinceProgressMs: Int64, expectingFrames: Bool) -> String? {
    if ExportCapability.mustStop(thermalStatus: thermalStatus) { return "THERMAL" }
    if expectingFrames && sinceProgressMs >= stallMs { return "STALL" }
    return nil
  }
}
