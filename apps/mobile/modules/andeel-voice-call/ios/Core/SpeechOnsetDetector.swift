import Foundation

/// S8B-06 CP2 (iOS) — the speech-onset detector for LOCAL barge-in only (contract v1.0 §5.1 / §5.2 step 1), the same
/// rules and defaults as the Android engine's `SpeechOnsetDetector.kt` (CP1): it judges every 20 ms frame of the signal
/// the platform delivers AFTER its echo canceller (iOS: the voice-processing I/O unit), and declares an onset after
/// `onsetFrames` consecutive speech frames (10 × 20 ms = the contract's 200 ms), timed at the FIRST frame of the run.
///
/// A frame is speech when it is above the tracked noise floor by `floorMarginDb`, above `absoluteMinDb`, and — while
/// ANDEEL is audible — within `echoGuardDb` of the loudest reply audio rendered in the recent echo window (a residual echo
/// the canceller left is far below the reference; a person talking into the phone is not). Ending the person's turn is the
/// server's VAD (contract §5.1).
///
/// R3 WP1: a MUTED frame moves the floor and never counts toward an onset, so a muted person never cuts ANDEEL's reply;
/// unmuted, an onset needs its own 200 ms, and speech that goes on across the unmute is still heard.
///
/// R3 WP1 (iPhone echo): when the run is long enough to be an onset, `ownVoice` (`EchoWitness`) may say the sound is ANDEEL's
/// own voice: it is then no onset, and it is asked again on every later frame of the run. Once a run was found to be
/// ANDEEL's voice, a person is taken after `clearFrames` frames in a row that are not, and the onset is the start of the
/// 200 ms just judged. A sound never found to be ANDEEL's is an onset at once, as before. Pure: no AVFoundation, no clock.
struct VadConfig: Equatable {
  var onsetFrames: Int = 10
  var floorMarginDb: Double = 10.0
  var absoluteMinDb: Double = -50.0
  var echoGuardDb: Double = -18.0
  /// How fast the floor may rise, per 20 ms frame (0.02 dB = 1 dB per second).
  var floorRisePerFrameDb: Double = 0.02
  var floorInitialDb: Double = -70.0
  /// How many frames in a row must not be ANDEEL's voice, in a run that was (one frame flickers as the canceller adapts).
  var clearFrames: Int = 3
}

final class SpeechOnsetDetector {
  enum Kind { case none, onset }

  struct Decision: Equatable {
    let kind: Kind
    let onsetCaptureMs: Int64
    let speechFrame: Bool
  }

  private let config: VadConfig
  private(set) var floorDb: Double
  private var run = 0
  private var runStartMs: Int64 = 0
  private var declared = false
  private var wasOwnVoice = false
  private var clearRun = 0
  /// How many runs would have cut ANDEEL's reply and were its own voice (content-free).
  private(set) var ownVoiceRuns: Int64 = 0

  init(_ config: VadConfig = VadConfig()) {
    self.config = config
    floorDb = config.floorInitialDb
  }

  func push(frameDb: Double, refDb: Double?, captureMs: Int64, muted: Bool = false, ownVoice: (() -> Bool)? = nil) -> Decision {
    let aboveFloor = frameDb >= floorDb + config.floorMarginDb
    let aboveAbsolute = frameDb >= config.absoluteMinDb
    let aboveEcho = refDb.map { frameDb >= $0 + config.echoGuardDb } ?? true
    let speech = aboveFloor && aboveAbsolute && aboveEcho
    if frameDb < floorDb { floorDb = frameDb } else if !speech { floorDb = min(frameDb, floorDb + config.floorRisePerFrameDb) }
    if !speech || muted {
      run = 0
      declared = false
      wasOwnVoice = false
      return Decision(kind: .none, onsetCaptureMs: -1, speechFrame: speech)
    }
    if run == 0 { runStartMs = captureMs }
    run += 1
    if !declared && run >= config.onsetFrames {
      if let own = ownVoice, own() {
        if !wasOwnVoice { ownVoiceRuns += 1 }
        wasOwnVoice = true
        clearRun = 0
        return Decision(kind: .none, onsetCaptureMs: -1, speechFrame: true)
      }
      if wasOwnVoice {
        clearRun += 1
        if clearRun < config.clearFrames { return Decision(kind: .none, onsetCaptureMs: -1, speechFrame: true) }
        runStartMs = captureMs - Int64(config.onsetFrames - 1) * 20
      }
      declared = true
      return Decision(kind: .onset, onsetCaptureMs: runStartMs, speechFrame: true)
    }
    return Decision(kind: .none, onsetCaptureMs: -1, speechFrame: true)
  }

  func reset() {
    floorDb = config.floorInitialDb
    run = 0
    declared = false
    wasOwnVoice = false
  }

  /// RMS of 16-bit PCM in dBFS; digital silence is -120.
  static func levelDb(_ pcm: UnsafeBufferPointer<Int16>) -> Double {
    if pcm.isEmpty { return -120 }
    var sum = 0.0
    for v in pcm { let d = Double(v); sum += d * d }
    let rms = (sum / Double(pcm.count)).squareRoot() / 32768.0
    return rms <= 1e-6 ? -120 : 20 * log10(rms)
  }

  static func levelDb(_ pcm: [Int16], count: Int? = nil) -> Double {
    let n = min(count ?? pcm.count, pcm.count)
    return pcm.withUnsafeBufferPointer { levelDb(UnsafeBufferPointer(rebasing: $0[0..<n])) }
  }
}
