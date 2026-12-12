// Task 11 EVALUATION BUILD ONLY (this branch never merges): WebRTC AEC3 (the standalone webrtc-audio-processing v1.3,
// built in CI as T11/libt11aec3.a) between the raw microphone (no Apple voice processing) and the engine's onset detector
// and uplink. A limited proof of concept: 16 kHz mono, 10 ms frames, the reference taken from the engine's own output.
import Foundation
import os

@_silgen_name("t11_aec3_create") private func t11_aec3_create() -> UnsafeMutableRawPointer?
@_silgen_name("t11_aec3_render") private func t11_aec3_render(_ handle: UnsafeMutableRawPointer?, _ far: UnsafePointer<Int16>)
@_silgen_name("t11_aec3_capture") private func t11_aec3_capture(_ handle: UnsafeMutableRawPointer?, _ near: UnsafeMutablePointer<Int16>, _ delayMs: Int32)
@_silgen_name("t11_aec3_destroy") private func t11_aec3_destroy(_ handle: UnsafeMutableRawPointer?)

final class T11Aec3 {
  static let shared = T11Aec3()
  /// What a real call uses in this evaluation build: no Apple voice processing, measurement mode, the bottom microphone, AEC3.
  static let callPreset: [String: Any] = ["mode": "measurement", "sessionEcho": true, "aec": true, "makeupDb": 20.0, "dataSource": "Bottom", "agc": true, "outputGainDb": 3.0]
  /// CallKit configures the session before the engine starts: the statics it reads must already hold the preset.
  static func applyCallStatics() { T11Variant.mode = "measurement"; T11Variant.sessionEcho = true; T11Variant.dataSource = "Bottom"; T11Variant.defaultToSpeaker = false; T11Variant.bypass = false }
  private var handle: UnsafeMutableRawPointer?
  private let lock = OSAllocatedUnfairLock()
  private static let capacity = 96_000
  private var ring = [Float](repeating: 0, count: T11Aec3.capacity)
  private var written: Int64 = 0
  private var refStartNs: UInt64 = 0
  private var micStartNs: UInt64 = 0
  private var micSamples: Int64 = 0
  private var makeup: Float = 10
  private var leadSamples: Int64 = 0
  private var frames = 0
  private var underruns = 0
  private var stale = 0
  private var spentNs: UInt64 = 0
  private var clipped = 0

  func begin(makeupDb: Double, leadMs: Double) {
    end()
    handle = t11_aec3_create()
    lock.lock()
    written = 0; refStartNs = 0
    lock.unlock()
    micStartNs = 0; micSamples = 0; frames = 0; underruns = 0; stale = 0; spentNs = 0; clipped = 0
    makeup = Float(pow(10, makeupDb / 20))
    leadSamples = Int64(leadMs * 24)
    T11Aec.pushRef = { [weak self] p, n, ns in self?.pushRef(p, n, ns) }
    T11Aec.process = { [weak self] f, ns in self?.process(f, ns) ?? f }
    T11Aec.stats = { [weak self] in self?.stats() ?? "-" }
  }

  func end() {
    T11Aec.pushRef = nil; T11Aec.process = nil
    if let h = handle { t11_aec3_destroy(h) }
    handle = nil
  }

  /// The exact samples the engine hands the system (24 kHz), with the host time they are for.
  private func pushRef(_ p: UnsafePointer<Float>, _ n: Int, _ hostNs: UInt64) {
    lock.lock()
    if refStartNs == 0 { refStartNs = hostNs }
    for i in 0..<n { ring[Int((written + Int64(i)) % Int64(T11Aec3.capacity))] = p[i] }
    written += Int64(n)
    lock.unlock()
  }

  /// One 20 ms microphone frame (320 samples at 16 kHz): two 10 ms canceller frames, each after its reference.
  private func process(_ frame: [Int16], _ nowNs: UInt64) -> [Int16] {
    guard let h = handle, frame.count == 320 else { return frame }
    let began = DispatchTime.now().uptimeNanoseconds
    if micStartNs == 0 { micStartNs = nowNs > 20_000_000 ? nowNs - 20_000_000 : nowNs }
    var out = frame
    var far = [Int16](repeating: 0, count: 160)
    var src = [Float](repeating: 0, count: 244)
    for half in 0..<2 {
      let micNs = Double(micStartNs) + Double(micSamples) / 16_000 * 1e9
      lock.lock()
      let startNs = refStartNs, have = written
      let at = startNs == 0 ? Int64(-1) : Int64(((micNs - Double(startNs)) / 1e9 * 24_000).rounded()) + leadSamples
      var missing = false, old = false
      for i in 0..<244 {
        let j = at - 1 + Int64(i)
        if startNs == 0 || j < 0 { src[i] = 0 } else if j >= have { src[i] = 0; missing = true } else if j < have - Int64(T11Aec3.capacity) { src[i] = 0; old = true } else { src[i] = ring[Int(j % Int64(T11Aec3.capacity))] }
      }
      lock.unlock()
      if missing { underruns += 1 }
      if old { stale += 1 }
      // 24 kHz -> 16 kHz: a 3-tap smoothing then linear interpolation (enough for a reference signal).
      for n in 0..<160 {
        let x = Double(n) * 1.5
        let i = Int(x), frac = Float(x - Double(i))
        let a = 0.25 * src[i] + 0.5 * src[i + 1] + 0.25 * src[i + 2]
        let b = 0.25 * src[i + 1] + 0.5 * src[i + 2] + 0.25 * src[i + 3]
        far[n] = Int16(max(-1, min(1, a + (b - a) * frac)) * 32767)
      }
      far.withUnsafeBufferPointer { t11_aec3_render(h, $0.baseAddress!) }
      out.withUnsafeMutableBufferPointer { t11_aec3_capture(h, $0.baseAddress! + half * 160, 0) }
      micSamples += 160
    }
    if makeup != 1 {
      for i in 0..<320 {
        let v = Float(out[i]) * makeup
        if v > 32767 || v < -32768 { clipped += 1 }
        out[i] = Int16(max(-32768, min(32767, v)))
      }
    }
    frames += 1
    spentNs += DispatchTime.now().uptimeNanoseconds - began
    return out
  }

  private func stats() -> String {
    let ms = Double(spentNs) / 1e6
    return "frames=\(frames) aecMs=\(String(format: "%.0f", ms)) perFrameUs=\(frames > 0 ? Int(Double(spentNs) / 1e3 / Double(frames)) : 0) underruns=\(underruns) stale=\(stale) clipped=\(clipped)"
  }

  /// The process's CPU time, memory footprint and the device's thermal state.
  static func resources() -> [String: Any] {
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size)
    let kr = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
    return [
      "cpuMs": Int(Double(clock()) / Double(CLOCKS_PER_SEC) * 1000),
      "memMb": kr == KERN_SUCCESS ? Int(info.phys_footprint / 1_048_576) : -1,
      "thermal": ProcessInfo.processInfo.thermalState.rawValue,
      "aec": T11Aec.stats?() ?? "-",
    ]
  }
}
