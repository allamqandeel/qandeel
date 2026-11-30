package expo.modules.qandeelreplayexport

import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer

/**
 * S8B-07 CP2-A.2 CP-γ — the encoder delay an AAC part states in its own edit list, read from the file itself.
 *
 * HONOR 2026-11-29 (CP-γ): the platform extractor states `encoder-delay` for a part whose edit list starts at the
 * priming (media_time 1024), but NOT for a later part, whose edit list states the priming and CP-β.3's accepted
 * 4-unit lead together (5120). The writer then refused that part ("states no encoder delay"), so every export of more
 * than one part failed closed. The delay is then read here, from the same box the extractor reads: still the file's
 * own statement, never guessed, and the first unit's time is still checked against it (`AacPriming.remainingUs`).
 *
 * Only the file's one sound track counts, with exactly one edit, starting in the media (not an empty edit), in the
 * track's own sample rate; anything else is null, and null is refused upstream (`AacPriming.delayOf`).
 */
object AacEditList {
  /** The delay in samples the file's sound track states in its edit list, or null. */
  fun delaySamples(file: File, sampleRate: Int): Int? = RandomAccessFile(file, "r").use { f ->
    val moov = moovOf(f) ?: return null
    delaySamples(moov, sampleRate)
  }

  /** The same, from the `moov` box's payload. */
  fun delaySamples(moov: ByteBuffer, sampleRate: Int): Int? {
    val sound = children(moov, 0, moov.limit()).filter { it.type == "trak" }.filter { trak ->
      val mdia = one(moov, trak, "mdia") ?: return@filter false
      val hdlr = one(moov, mdia, "hdlr") ?: return@filter false
      hdlr.end - hdlr.start >= 12 && String(ByteArray(4) { moov.get(hdlr.start + 8 + it) }, Charsets.US_ASCII) == "soun"
    }
    val trak = sound.singleOrNull() ?: return null
    val mdhd = one(moov, one(moov, trak, "mdia") ?: return null, "mdhd") ?: return null
    val timescale = when (moov.get(mdhd.start).toInt()) {
      0 -> if (mdhd.end - mdhd.start >= 16) moov.getInt(mdhd.start + 12).toLong() and 0xffffffffL else return null
      1 -> if (mdhd.end - mdhd.start >= 24) moov.getInt(mdhd.start + 20).toLong() and 0xffffffffL else return null
      else -> return null
    }
    if (timescale != sampleRate.toLong()) return null
    val elst = one(moov, one(moov, trak, "edts") ?: return null, "elst") ?: return null
    if (elst.end - elst.start < 8 || moov.getInt(elst.start + 4) != 1) return null
    val mediaTime = when (moov.get(elst.start).toInt()) {
      0 -> if (elst.end - elst.start >= 16) moov.getInt(elst.start + 12).toLong() else return null
      1 -> if (elst.end - elst.start >= 24) moov.getLong(elst.start + 16) else return null
      else -> return null
    }
    return if (mediaTime in 0..Int.MAX_VALUE.toLong()) mediaTime.toInt() else null
  }

  /** A box's payload: [start, end) within the buffer. */
  private data class Box(val type: String, val start: Int, val end: Int)

  private fun children(b: ByteBuffer, start: Int, end: Int): List<Box> {
    val out = mutableListOf<Box>(); var p = start
    while (p + 8 <= end) {
      val size = b.getInt(p).toLong() and 0xffffffffL
      if (size < 8 || p + size > end) return emptyList()
      out.add(Box(String(ByteArray(4) { b.get(p + 4 + it) }, Charsets.US_ASCII), p + 8, (p + size).toInt()))
      p += size.toInt()
    }
    return if (p == end) out else emptyList()
  }

  private fun one(b: ByteBuffer, parent: Box, type: String): Box? = children(b, parent.start, parent.end).filter { it.type == type }.singleOrNull()

  /** The top-level `moov` payload, or null (no moov, a malformed box, or one larger than 64 MiB). */
  private fun moovOf(f: RandomAccessFile): ByteBuffer? {
    var pos = 0L; val len = f.length(); val hdr = ByteArray(16)
    while (pos + 8 <= len) {
      f.seek(pos); f.readFully(hdr, 0, 8)
      var size = ByteBuffer.wrap(hdr, 0, 4).int.toLong() and 0xffffffffL; var head = 8
      val type = String(hdr, 4, 4, Charsets.US_ASCII)
      if (size == 1L) { f.readFully(hdr, 8, 8); size = ByteBuffer.wrap(hdr, 8, 8).long; head = 16 } else if (size == 0L) size = len - pos
      if (size < head || pos + size > len) return null
      if (type == "moov") {
        if (size - head > 64L * 1024 * 1024) return null
        val payload = ByteArray((size - head).toInt()); f.seek(pos + head); f.readFully(payload)
        return ByteBuffer.wrap(payload)
      }
      pos += size
    }
    return null
  }
}
