/// RECOVERY-01 Task 11 (acceptance correction, 2026-12-12) — the level of the call's microphone after the echo canceller.
///
/// The default-mode microphone is raw: a soft voice reaches the uplink about 10 dB lower than through Apple's voice
/// processing; a raised voice reaches it at the same level. The first build's fixed +10 dB clipped the raised voice
/// (thousands of samples at full scale in each acceptance call, against 1 in 3.7 million on the voice-chat path), and lifted
/// the room's noise after a turn to the server's speech threshold. This stage gives the gain to a soft voice only:
///   - the level it follows is the loudest recent frame, falling 6 dB a second (`release`);
///   - the gain brings that level toward −20 dBFS (`target`), between 0 dB and +10 dB (`maxGain`): a soft voice keeps
///     +10 dB, a raised voice none, and for over a second after a raised voice the room is not lifted;
///   - a frame's gain never takes its peak above −3 dBFS (`ceiling`): no sample clips.
/// Pure arithmetic on one 20 ms frame; the microphone path only (QANDEEL's voice is never touched).
struct MicrophoneLevel {
  static let maxGain: Float = 3.1623
  static let target: Float = 0.1
  static let ceiling: Float = 23_197
  /// 10^(−6 / 20 / 50): 6 dB a second at 50 frames a second (3 dB a second was measured on the acceptance calls too:
  /// the same noise result, but a soft voice right after a raised one was found up to 0.4 s later).
  static let release: Float = 0.986_279

  private(set) var gain: Float = MicrophoneLevel.maxGain
  private var level: Float = 0

  mutating func apply(_ frame: inout [Int16]) {
    guard !frame.isEmpty else { return }
    var sum: Float = 0
    var peak: Float = 0
    for sample in frame {
      let v = Float(sample)
      sum += v * v
      peak = max(peak, abs(v))
    }
    let rms = (sum / Float(frame.count)).squareRoot() / 32_768
    level = max(rms, level * MicrophoneLevel.release)
    var g = level > 0 ? min(MicrophoneLevel.maxGain, max(1, MicrophoneLevel.target / level)) : MicrophoneLevel.maxGain
    if peak * g > MicrophoneLevel.ceiling { g = MicrophoneLevel.ceiling / peak }
    gain = g
    for i in frame.indices {
      frame[i] = Int16(max(-32_768, min(32_767, (Float(frame[i]) * g).rounded())))
    }
  }
}
