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

  /**
   * CP-β.3 (0206 D) — a unit of one audio PART on the video's timeline: the part's start plus the unit's own re-timed time
   * (`retimedUs`), or null when less than half a unit of the part is left at its start. The server cuts the parts on a
   * grid of whole units, so a part's last true unit ends exactly where the next part's first begins; an encoder's trailing
   * flush unit starts there too (at most a microsecond off, the extractor rounds), and would overlap the next part.
   * The last part has no end here (`lengthUs` null): the video's own end bounds it.
   */
  fun placedUs(localUs: Long, startUs: Long, lengthUs: Long?, sampleRate: Int): Long? {
    require(localUs >= 0 && startUs >= 0 && sampleRate > 0) { "bad audio unit" }
    if (lengthUs != null && (lengthUs - localUs) * sampleRate < UNIT_SAMPLES / 2 * 1_000_000L) return null
    return startUs + localUs
  }

  /** CP-β.3: every part is the same stream (the server's one format), so the muxer's one audio track describes them all. */
  fun sameStream(rateA: Int, channelsA: Int, configA: ByteArray?, rateB: Int, channelsB: Int, configB: ByteArray?): Boolean =
    rateA == rateB && channelsA == channelsB && configA != null && configB != null && configA.contentEquals(configB)

  /** Samples per AAC-LC access unit. */
  const val UNIT_SAMPLES = 1024L
}
