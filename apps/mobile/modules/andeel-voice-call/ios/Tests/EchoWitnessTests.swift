import XCTest
@testable import AndeelCallCore

/// R3 WP1 (iPhone echo) — a sound that would cut ANDEEL's reply is first asked whether it is ANDEEL's own voice. Synthetic
/// signals only. The pinned shares come from the reference implementation the recordings of the phone were measured with,
/// on the same generated samples: they prove this is that arithmetic, not that a loudspeaker behaves so.
final class EchoWitnessTests: XCTestCase {
  /// Low-passed noise from a fixed generator: a sound of its own, unlike any other seed's.
  struct Noise {
    private var state: UInt32
    private var a = 0.0
    private var b = 0.0
    init(_ seed: UInt32) { state = seed }
    mutating func next() -> Double {
      state = state &* 1_664_525 &+ 1_013_904_223
      let u = Double(state) / 4_294_967_296 * 2 - 1
      a += 0.35 * (u - a)
      b += 0.35 * (a - b)
      return b
    }
  }

  static func noise(_ seed: UInt32, _ count: Int, gain: Double) -> [Double] {
    var g = Noise(seed)
    return (0..<count).map { _ in gain * g.next() }
  }

  static func sample(_ v: Double) -> Int16 { Int16(max(-32_768, min(32_767, (v + 0.5).rounded(.down)))) }

  private func share(delay: Int = 976, echo: Double = 1, person: Double = 0, squash: Bool = false, refGain: Double = 3000) -> Double {
    let frames = 40
    let ref = Self.noise(12_345, frames * 320, gain: refGain)
    let voice = Self.noise(999, frames * 320, gain: 3000)
    let witness = EchoWitness()
    for k in 0..<frames {
      var m = [Int16](), r = [Int16]()
      for i in 0..<320 {
        let t = k * 320 + i
        var e = t >= delay ? ref[t - delay] : 0
        if squash { e = (1 + Double(k % 5) * 0.5) * e / (1 + abs(e) / 1500) }
        m.append(Self.sample(echo * e + person * voice[t]))
        r.append(Self.sample(ref[t]))
      }
      witness.push(mic: m, reference: r)
    }
    return witness.share()
  }

  func testTheSharesOfTheReferenceImplementation() {
    XCTAssertEqual(share(), 0.999243, accuracy: 1e-4, "an echo")
    XCTAssertEqual(share(echo: 50, refGain: 40), 0.999053, accuracy: 1e-4, "a quiet opening the loudspeaker lifts by 34 dB")
    XCTAssertEqual(share(squash: true), 0.899200, accuracy: 1e-4, "an echo through a loudspeaker that compresses and rides its gain")
    XCTAssertEqual(share(delay: 512), 0.999240, accuracy: 1e-4, "32 ms")
    XCTAssertEqual(share(delay: 1728), 0.999233, accuracy: 1e-4, "108 ms")
    XCTAssertEqual(share(echo: 0, person: 1), 0.082244, accuracy: 1e-4, "a person")
    XCTAssertEqual(share(person: 2), 0.312079, accuracy: 1e-4, "a person 6 dB above the echo")
    XCTAssertEqual(share(person: 0.5), 0.843662, accuracy: 1e-4, "a person 6 dB under the echo")
  }

  func testNothingToCompareAnswersZero() {
    XCTAssertEqual(EchoWitness().share(), 0)
    XCTAssertEqual(share(person: 1, refGain: 0), 0, "ANDEEL is silent")
    XCTAssertLessThan(share(delay: 3000), EchoWitness.threshold, "an echo later than the window is not recognized: the engine decides as before")
    let witness = EchoWitness()
    witness.push(mic: [Int16](repeating: 900, count: 320), reference: [])
    XCTAssertEqual(witness.share(), 0)
  }

  // ------------------------------------------------------------------ the detector

  /// Pushes loud frames; `own(k)` = the k-th frame's window is ANDEEL's voice. Returns the frame of the onset and its instant.
  private func onset(frames: Int, own: @escaping (Int) -> Bool) -> (frame: Int, onsetMs: Int64)? {
    let d = SpeechOnsetDetector(VadConfig(echoGuardDb: -60))
    for _ in 0..<50 { _ = d.push(frameDb: -80, refDb: nil, captureMs: 0) }
    for k in 0..<frames {
      let r = d.push(frameDb: -22, refDb: -12, captureMs: Int64(k) * 20, ownVoice: { own(k) })
      if r.kind == .onset { return (k, r.onsetCaptureMs) }
    }
    return nil
  }

  func testAPersonIsAnOnsetAfter200msAsBefore() {
    let r = onset(frames: 40) { _ in false }
    XCTAssertEqual(r?.frame, 9)
    XCTAssertEqual(r?.onsetMs, 0)
  }

  func testAndeelsVoiceIsNoOnsetHoweverLongItGoesOnAndAFlickerIsNotAPerson() {
    XCTAssertNil(onset(frames: 200) { _ in true })
    XCTAssertNil(onset(frames: 200) { $0 % 5 != 0 })
  }

  func testAPersonWhoTalksOverAndeelsVoiceIsHeardAsSoonAsTheirsIsTheSound() {
    let r = onset(frames: 60) { $0 < 25 }
    XCTAssertEqual(r?.frame, 27, "three frames, 60 ms: no other wait")
    XCTAssertEqual(r?.onsetMs, 360, "the onset is the start of the 200 ms judged, not of ANDEEL's voice before it")
  }

  func testEachRunIsJudgedAnew() {
    let d = SpeechOnsetDetector(VadConfig(echoGuardDb: -60))
    for _ in 0..<50 { _ = d.push(frameDb: -80, refDb: nil, captureMs: 0) }
    for k in 0..<12 { XCTAssertEqual(d.push(frameDb: -22, refDb: -12, captureMs: Int64(k) * 20, ownVoice: { true }).kind, .none) }
    _ = d.push(frameDb: -80, refDb: -12, captureMs: 240)
    for k in 13..<22 { XCTAssertEqual(d.push(frameDb: -22, refDb: -12, captureMs: Int64(k) * 20, ownVoice: { false }).kind, .none) }
    XCTAssertEqual(d.push(frameDb: -22, refDb: -12, captureMs: 440, ownVoice: { false }).kind, .onset)
    XCTAssertEqual(d.ownVoiceRuns, 1)
  }
}
