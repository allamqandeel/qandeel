import XCTest
@testable import QandeelCallCore

/// RECOVERY-01 Task 11 (acceptance correction) — the microphone level after the echo canceller: +10 dB for a soft voice
/// only, nothing for a raised one, the room not lifted after a raised voice, and never a clipped sample. The first
/// build's fixed +10 dB failed each of the last three on the Product Owner's iPhone (2026-12-12).
final class MicrophoneLevelTests: XCTestCase {
  /// One 20 ms frame (320 samples at 16 kHz) of a 200 Hz tone at `dbfs` RMS, continuing the phase of frame `index`.
  private func tone(_ dbfs: Float, _ index: Int) -> [Int16] {
    let amplitude = powf(10, dbfs / 20) * 32_768 * sqrtf(2)
    return (0..<320).map { n in
      let t = Float(index * 320 + n) / 16_000
      return Int16(max(-32_768, min(32_767, (amplitude * sinf(2 * .pi * 200 * t)).rounded())))
    }
  }

  private func rmsDb(_ frame: [Int16]) -> Float {
    let sum = frame.reduce(Float(0)) { $0 + Float($1) * Float($1) }
    return 20 * log10f(max(1e-9, (sum / Float(frame.count)).squareRoot() / 32_768))
  }

  func testSoftVoiceGetsTenDecibels() {
    var stage = MicrophoneLevel()
    var out: [Int16] = []
    for i in 0..<50 { out = tone(-42, i); stage.apply(&out) }
    XCTAssertEqual(stage.gain, MicrophoneLevel.maxGain, accuracy: 0.001)
    XCTAssertEqual(rmsDb(out), -32, accuracy: 0.3)
  }

  func testRaisedVoiceGetsNoGainAndNeverClips() {
    var stage = MicrophoneLevel()
    var peak: Int32 = 0
    for i in 0..<100 {
      var frame = tone(-8, i) // peaks about −5 dBFS: +10 dB would clip every cycle
      stage.apply(&frame)
      XCTAssertLessThanOrEqual(stage.gain, 1.0001)
      peak = max(peak, frame.map { abs(Int32($0)) }.max() ?? 0)
    }
    XCTAssertLessThanOrEqual(Float(peak), MicrophoneLevel.ceiling + 1)
  }

  func testFullScaleInputIsLimitedBelowTheCeiling() {
    var stage = MicrophoneLevel()
    for i in 0..<20 {
      var frame = (0..<320).map { n -> Int16 in ((i * 320 + n) % 7 < 3) ? 32_767 : -32_768 }
      stage.apply(&frame)
      XCTAssertLessThanOrEqual(Float(frame.map { abs(Int32($0)) }.max() ?? 0), MicrophoneLevel.ceiling + 1)
    }
  }

  func testTheRoomIsNotLiftedForASecondAfterARaisedVoice() {
    var stage = MicrophoneLevel()
    for i in 0..<100 { var f = tone(-12, i); stage.apply(&f) } // 2 s of a raised voice
    for i in 0..<50 { // 1 s of room noise at −50 dBFS right after
      var f = tone(-50, i)
      stage.apply(&f)
      XCTAssertEqual(stage.gain, 1, accuracy: 0.0001, "frame \(i): the gain rose within 1 s of a raised voice")
    }
  }

  func testTheGainReturnsAtSixDecibelsASecond() {
    var stage = MicrophoneLevel()
    for i in 0..<50 { var f = tone(-20, i); stage.apply(&f) } // the level sits at the target: 0 dB
    XCTAssertEqual(stage.gain, 1, accuracy: 0.01)
    for i in 0..<50 { var f = tone(-70, i); stage.apply(&f) } // 1 s of near-silence: the level falls 6 dB
    XCTAssertEqual(20 * log10f(stage.gain), 6, accuracy: 0.2)
  }
}
