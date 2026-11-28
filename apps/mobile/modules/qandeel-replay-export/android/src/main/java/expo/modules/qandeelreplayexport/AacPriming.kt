package expo.modules.qandeelreplayexport

/**
 * S8B-07 CP2-A.2 CP-β.2 — the server AAC file's own encoder delay, honoured at the remux (record §22.5, SPIKE-04 ADD).
 *
 * MediaMuxer writes no edit list, so the AAC priming samples would play first and push every sound late (REPLAY-LOCAL-02
 * T4: +42.79 ms, FAIL). Each access unit is re-timed by −delay and a unit that is wholly priming is dropped (T4b:
 * 0.12 – 0.13 ms). The delay is READ from the file (`encoder-delay`), never assumed: a file that does not state it is
 * refused, so a video can never carry audio shifted by a guessed amount.
 */
object AacPriming {
  /** The delay the file states, or a refusal. */
  fun delayOf(stated: Int?, sampleRate: Int): Int {
    require(sampleRate > 0) { "the audio states no sample rate" }
    if (stated == null) throw IllegalStateException("the audio states no encoder delay (refused: never guessed)")
    require(stated in 0..(sampleRate / 4)) { "the audio's encoder delay is implausible" }
    return stated
  }

  /** The unit's time on the video's timeline, or null for a unit that is wholly priming (dropped). */
  fun retimedUs(ptsUs: Long, delaySamples: Int, sampleRate: Int): Long? {
    val t = ptsUs - delaySamples * 1_000_000L / sampleRate
    return if (t >= 0) t else null
  }
}
