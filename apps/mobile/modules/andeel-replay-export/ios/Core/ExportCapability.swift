import Foundation

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — D-7: the export is offered by capability (encoder, memory, heat, storage), never by a
/// model list. Pure: the module gathers the facts, this decides. The same thresholds, reasons and order as Android's
/// `ExportCapability.kt`, so the shared engine and its reasons are one; the thresholds are PROPOSED (record §22.10).
///
/// The heat scale is Android's PowerManager status (0 NONE … 6 SHUTDOWN), which the shared engine compares against
/// (`REPLAY_EXPORT_STOP_THERMAL` = 3). iOS's `ProcessInfo.ThermalState` is mapped onto it by `ExportThermal`.
enum ExportCapability {
  /// An export starts only at NONE or LIGHT.
  static let startThermalMax = 1
  /// SEVERE: a running export stops here (the phone is protected, never pushed).
  static let stopThermalAt = 3
  static let minAvailableMemory: Int64 = 512 * 1024 * 1024
  /// The VBR ceiling bounds the video's rate, so its size: 8 Mb/s = 1000 bytes per ms, twice (the `.partial` and faststart).
  static let bytesPerMsBound: Int64 = 2 * 1000
  static let storageMargin: Int64 = 64 * 1024 * 1024

  struct Facts: Equatable {
    /// The hardware H.264 encoder (VideoToolbox, hardware required), or nil when the phone has none (software is refused).
    var hardwareEncoder: String?
    var mainProfileLevel4: Bool
    /// The encoder takes the frames as pixel buffers (Android's `surfaceInput`; the shared reason name is kept).
    var frameInput: Bool
    var sizeSupported: Bool
    var lowMemory: Bool
    var availableMemory: Int64
    var thermalStatus: Int
    var freeBytes: Int64
  }

  static func storageNeeded(durationMs: Int64) -> Int64 { durationMs * bytesPerMsBound + storageMargin }

  struct NoDuration: Error {}

  /// Empty: capable. Otherwise every reason, in a fixed order (Android's).
  static func reasons(_ f: Facts, durationMs: Int64) throws -> [String] {
    guard durationMs > 0 else { throw NoDuration() } // a Replay has a duration
    var out: [String] = []
    if f.hardwareEncoder == nil {
      out.append("NO_HARDWARE_ENCODER")
    } else {
      if !f.mainProfileLevel4 { out.append("NO_MAIN_PROFILE_LEVEL_4") }
      if !f.frameInput { out.append("NO_SURFACE_INPUT") }
      if !f.sizeSupported { out.append("SIZE_NOT_SUPPORTED") }
    }
    if f.lowMemory || f.availableMemory < minAvailableMemory { out.append("LOW_MEMORY") }
    if f.thermalStatus > startThermalMax { out.append("THERMAL") }
    if f.freeBytes < storageNeeded(durationMs: durationMs) { out.append("LOW_STORAGE") }
    return out
  }

  static func mustStop(thermalStatus: Int) -> Bool { thermalStatus >= stopThermalAt }
}

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — PROPOSED for the PO's review: `ProcessInfo.ThermalState` on Android's heat scale.
/// nominal → 0 (NONE), fair → 1 (LIGHT: an export may still start), serious → 3 (SEVERE: a running export stops; Apple asks
/// apps to cut CPU / GPU work here), critical → 4 (CRITICAL). A state this build does not know is treated as the most
/// severe (fail-safe), never as cool.
enum ExportThermal {
  static func status(thermalStateRawValue raw: Int) -> Int {
    switch raw {
    case 0: return 0
    case 1: return 1
    case 2: return 3
    default: return 4
    }
  }
}
