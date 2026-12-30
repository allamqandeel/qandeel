#if os(iOS)
import Foundation
import os

#if ANDEEL_AEC3
@_silgen_name("qandeel_aec3_create") private func qandeel_aec3_create() -> UnsafeMutableRawPointer?
@_silgen_name("qandeel_aec3_render") private func qandeel_aec3_render(_ handle: UnsafeMutableRawPointer?, _ far: UnsafePointer<Int16>)
@_silgen_name("qandeel_aec3_capture") private func qandeel_aec3_capture(_ handle: UnsafeMutableRawPointer?, _ near: UnsafeMutablePointer<Int16>)
@_silgen_name("qandeel_aec3_destroy") private func qandeel_aec3_destroy(_ handle: UnsafeMutableRawPointer?)
#endif

/// RECOVERY-01 Task 11 (iOS REAL EXPERIENCE) — WebRTC AEC3 between the call's raw microphone (no Apple voice processing:
/// the session's `default` mode) and the engine (the barge-in detector and the uplink). The reference is the engine's own
/// output, sample for sample as it is handed to the system (24 kHz), placed against the microphone by host time.
///
/// Only the MICROPHONE path is processed: ANDEEL's voice reaches the loudspeaker unchanged (no gain, no limiter), as
/// the voice messages play it. The cleaned microphone's level is set by `MicrophoneLevel` (up to +10 dB for a soft voice,
/// none for a raised one, never clipped; the acceptance correction of the first build's fixed +10 dB). Present only in a
/// build that linked the library (`aec3/README.md`); `EchoCanceller3.make()` is nil otherwise and the call keeps its
/// voice-chat path.
final class EchoCanceller3 {
  /// Whether this build carries the canceller (the device build that ran `aec3/build-ios-device.sh`).
  static var available: Bool {
    #if ANDEEL_AEC3
    return true
    #else
    return false
    #endif
  }

  /// The barge-in detector's echo guard while the canceller runs: the echo is already removed from what it hears, so it
  /// compares the person's voice with ANDEEL's own level no more (the measured setting, −60 dB).
  static let echoGuardDb: Double = -60

  static func make() -> EchoCanceller3? {
    #if ANDEEL_AEC3
    guard let handle = qandeel_aec3_create() else { return nil }
    return EchoCanceller3(handle: handle)
    #else
    return nil
    #endif
  }

  private var handle: UnsafeMutableRawPointer?
  private let lock = OSAllocatedUnfairLock()
  private static let capacity = 96_000
  private var ring = [Float](repeating: 0, count: EchoCanceller3.capacity)
  private var written: Int64 = 0
  private var refStartNs: UInt64 = 0
  private var micStartNs: UInt64 = 0
  private var micSamples: Int64 = 0
  private var level = MicrophoneLevel()
  private var far = [Int16](repeating: 0, count: 160)
  private var source = [Float](repeating: 0, count: 244)
  /// ANDEEL's audio given to the canceller for the frame just processed (the capture thread's; `EchoWitness` reads it).
  private(set) var reference = [Int16](repeating: 0, count: 320)

  private init(handle: UnsafeMutableRawPointer) {
    self.handle = handle
  }

  deinit {
    #if ANDEEL_AEC3
    if let h = handle { qandeel_aec3_destroy(h) }
    #endif
    handle = nil
  }

  /// The exact samples handed to the system (24 kHz) and the host time of the first (the render callback).
  func pushRender(_ samples: UnsafePointer<Float>, _ count: Int, hostNs: UInt64) {
    lock.lock()
    if refStartNs == 0 { refStartNs = hostNs }
    for i in 0..<count { ring[Int((written + Int64(i)) % Int64(EchoCanceller3.capacity))] = samples[i] }
    written += Int64(count)
    lock.unlock()
  }

  /// One 20 ms microphone frame (320 samples, 16 kHz): two 10 ms canceller frames, each after its reference.
  func process(_ frame: [Int16], nowNs: UInt64) -> [Int16] {
    #if ANDEEL_AEC3
    guard let h = handle, frame.count == 320 else { return frame }
    if micStartNs == 0 { micStartNs = nowNs > 20_000_000 ? nowNs - 20_000_000 : nowNs }
    var out = frame
    for half in 0..<2 {
      let micNs = Double(micStartNs) + Double(micSamples) / 16_000 * 1e9
      lock.lock()
      let startNs = refStartNs, have = written
      let at = startNs == 0 ? Int64(-1) : Int64(((micNs - Double(startNs)) / 1e9 * 24_000).rounded())
      for i in 0..<244 {
        let j = at - 1 + Int64(i)
        if startNs == 0 || j < 0 || j >= have || j < have - Int64(EchoCanceller3.capacity) { source[i] = 0 }
        else { source[i] = ring[Int(j % Int64(EchoCanceller3.capacity))] }
      }
      lock.unlock()
      // 24 kHz -> 16 kHz: a 3-tap smoothing then linear interpolation (enough for an echo reference).
      for n in 0..<160 {
        let x = Double(n) * 1.5
        let i = Int(x), frac = Float(x - Double(i))
        let a = 0.25 * source[i] + 0.5 * source[i + 1] + 0.25 * source[i + 2]
        let b = 0.25 * source[i + 1] + 0.5 * source[i + 2] + 0.25 * source[i + 3]
        far[n] = Int16(max(-1, min(1, a + (b - a) * frac)) * 32767)
      }
      for n in 0..<160 { reference[half * 160 + n] = far[n] }
      far.withUnsafeBufferPointer { qandeel_aec3_render(h, $0.baseAddress!) }
      out.withUnsafeMutableBufferPointer { qandeel_aec3_capture(h, $0.baseAddress! + half * 160) }
      micSamples += 160
    }
    level.apply(&out)
    return out
    #else
    return frame
    #endif
  }
}
#endif
