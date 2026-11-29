package expo.modules.qandeelreplayexport

/**
 * S8B-07 CP2-A.2 CP-β.2 — the server AAC file's own encoder delay, honoured at the remux (record §22.5, SPIKE-04 ADD).
 *
 * MediaMuxer writes no edit list, so the AAC priming samples would play first and push every sound late (REPLAY-LOCAL-02
 * T4: +42.79 ms, FAIL). Each access unit is re-timed by what is left of the delay after the platform extractor's own
 * edit-list handling, and a unit that is wholly priming is dropped (T4b: 0.12 – 0.13 ms). The delay is READ from the
 * file (`encoder-delay`), never assumed: a file that does not state it, or whose first unit contradicts it, is refused,
 * so a video can never carry audio shifted by a guessed amount.
 */
object AacPriming {
  /** The delay the file states, or a refusal. */
  fun delayOf(stated: Int?, sampleRate: Int): Int {
    require(sampleRate > 0) { "the audio states no sample rate" }
    if (stated == null) throw IllegalStateException("the audio states no encoder delay (refused: never guessed)")
    require(stated in 0..(sampleRate / 4)) { "the audio's encoder delay is implausible" }
    return stated
  }

  /**
   * What is left of the stated delay to remove, given the first unit's time as the extractor reports it. The platform
   * extractor applies a file's edit list itself (its priming unit then starts at −delay: nothing is left to remove); a
   * file without one starts at 0 (the whole delay is removed here). Anything else contradicts the file's own facts and
   * is refused. (HONOR 2026-11-29: removing the delay again after the extractor had applied the edit list dropped two
   * units and put every sound 21.5 ms early.)
   */
  fun remainingUs(firstUnitUs: Long, delaySamples: Int, sampleRate: Int): Long {
    val delayUs = delaySamples * 1_000_000L / sampleRate
    val oneSampleUs = 1_000_000L / sampleRate + 1
    return when {
      firstUnitUs == 0L -> delayUs
      kotlin.math.abs(firstUnitUs + delayUs) <= oneSampleUs -> 0L
      else -> throw IllegalStateException("the audio's first unit and its stated encoder delay disagree (refused: never guessed)")
    }
  }

  /** The unit's time on the video's timeline, or null for a unit that is wholly priming (dropped). */
  fun retimedUs(ptsUs: Long, shiftUs: Long): Long? {
    val t = ptsUs - shiftUs
    return if (t >= 0) t else null
  }
}
