import Foundation

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — the server AAC file's own encoder delay, honoured at the remux: the same rule as Android's
/// `AacPriming.kt` (record §22.5, SPIKE-04 ADD; CP-β.3 parts), in the same units (µs), so both phones place every unit
/// alike. The delay is READ from the file (its edit list's `media_time`, `Mp4.aacTrack`), never assumed: a file that does
/// not state it, or whose first unit contradicts it, is refused, so a video can never carry audio shifted by a guess.
///
/// iOS reads the units from the file's own sample tables (`Mp4`), never through a platform reader's timeline: the first
/// unit is the file's first, at 0, so the whole stated delay is removed here (`remainingUs(0, …)`).
enum AacPriming {
  enum Refusal: Error, Equatable {
    case noSampleRate, noEncoderDelay, implausibleDelay, delayDisagrees, badUnit
  }

  /// Samples per AAC-LC access unit.
  static let unitSamples: Int64 = 1024

  /// The delay the file states, or a refusal.
  static func delayOf(stated: Int?, sampleRate: Int) throws -> Int {
    guard sampleRate > 0 else { throw Refusal.noSampleRate }
    guard let stated else { throw Refusal.noEncoderDelay } // never guessed
    guard stated >= 0 && stated <= sampleRate / 4 else { throw Refusal.implausibleDelay }
    return stated
  }

  /// What is left of the stated delay to remove, given the first unit's time: 0 → the whole delay; at −delay (an edit list
  /// already applied) → nothing; anything else contradicts the file's own facts and is refused.
  static func remainingUs(firstUnitUs: Int64, delaySamples: Int, sampleRate: Int) throws -> Int64 {
    let delayUs = Int64(delaySamples) * 1_000_000 / Int64(sampleRate)
    let oneSampleUs = 1_000_000 / Int64(sampleRate) + 1
    if firstUnitUs == 0 { return delayUs }
    if abs(firstUnitUs + delayUs) <= oneSampleUs { return 0 }
    throw Refusal.delayDisagrees
  }

  /// The unit's time on the video's timeline, or nil for a unit that is wholly priming (dropped).
  static func retimedUs(_ ptsUs: Int64, shiftUs: Int64) -> Int64? {
    let t = ptsUs - shiftUs
    return t >= 0 ? t : nil
  }

  /// CP-β.3 (0206 D) — a unit of one audio PART on the video's timeline: the part's start plus the unit's re-timed time, or
  /// nil when less than half a unit of the part is left at its start (an encoder's trailing flush unit, which would overlap
  /// the next part). The last part has no end here (`lengthUs` nil): the video's own end bounds it.
  static func placedUs(localUs: Int64, startUs: Int64, lengthUs: Int64?, sampleRate: Int) throws -> Int64? {
    guard localUs >= 0 && startUs >= 0 && sampleRate > 0 else { throw Refusal.badUnit }
    if let lengthUs, (lengthUs - localUs) * Int64(sampleRate) < unitSamples / 2 * 1_000_000 { return nil }
    return startUs + localUs
  }

  /// CP-β.3: every part is the same stream (the server's one format), so the writer's one audio track describes them all.
  static func sameStream(rateA: Int, channelsA: Int, configA: [UInt8]?, rateB: Int, channelsB: Int, configB: [UInt8]?) -> Bool {
    guard let configA, let configB else { return false }
    return rateA == rateB && channelsA == channelsB && configA == configB
  }
}
