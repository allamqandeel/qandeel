package expo.modules.qandeelreplayexport

import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer

/**
 * S8B-07 CP2-B (contract v0.2 FINAL §5; P-3) — `QANDEEL_REPLAY_EXPORT_SANITIZATION_V1` on the phone: the server's
 * reference rules (`apps/api/src/replay-media/export-sanitization.ts`) in Kotlin, applied IN PLACE to the faststarted
 * file before it becomes the unsaved MP4, on the encoder's finish thread (never the UI or JS thread).
 *
 * Every byte it writes lies before `mdat` (in `moov`, or a top-level `free` / `skip` payload, zeroed): `mdat`, every chunk
 * offset and the file's length are untouched; nothing is re-encoded. An allow-list: times zeroed, mdhd language `und`,
 * hdlr names canonical, udta / meta / uuid and any other box not allowed where removal is allowed become `free` of the
 * same size (payload zeroed); anything unknown inside stbl, stsd or a sample entry is refused (the file is not kept).
 */
object ExportSanitizer {
  const val CONTRACT_ID = "QANDEEL_REPLAY_EXPORT_SANITIZATION_V1"
  /** The movie header is read whole into memory: never more than this (CP2-B annex A). */
  const val MOOV_MAX_BYTES = 16 * 1024 * 1024

  /** `at`: the parent and box types of an UNKNOWN_BOX (structure names only, never content). */
  class Refused(val refusal: String, val at: String = "") : Exception("SANITIZATION_$refusal")

  /** What the rewrite did: sizes and counts only. */
  data class Report(val moovBytes: Int, val freedBoxes: Int, val zeroedFreeBytes: Long, val millis: Long)

  private class Box(val type: String, val start: Int, val header: Int, val size: Int, val body: Int, val children: List<Box>?)

  private val TOP_ALLOWED = setOf("ftyp", "moov", "mdat", "free", "skip")
  private val REMOVED = setOf("udta", "meta", "uuid")
  private val CONTAINERS = setOf("moov", "trak", "mdia", "minf", "stbl", "edts", "dinf", "udta", "mvex")
  private val VISUAL = setOf("avc1")
  private val AUDIO = setOf("mp4a")
  private val ALLOWED: Map<String, Set<String>> = mapOf(
    "moov" to setOf("mvhd", "trak", "free", "skip"),
    "trak" to setOf("tkhd", "edts", "mdia", "free", "skip"),
    "edts" to setOf("elst"),
    "mdia" to setOf("mdhd", "hdlr", "minf", "free", "skip"),
    "minf" to setOf("vmhd", "smhd", "dinf", "stbl", "free", "skip"),
    "dinf" to setOf("dref"),
    "dref" to setOf("url "),
    "stbl" to setOf("stsd", "stts", "ctts", "stss", "sdtp", "cslg", "stsz", "stsc", "stco", "co64", "sgpd", "sbgp"),
    "stsd" to VISUAL + AUDIO,
    // `chrm`: Apple's chroma location (a decoding parameter, no metadata): an 8-byte header and one 16-bit field (GPAC's
    // ChromaInfoBox), kept only at exactly CHRM_BYTES and only when each of its two bytes is a code in CHRM_CODES (D1).
    "avc1" to setOf("avcC", "colr", "pasp", "btrt", "fiel", "clap", "chrm"),
    "mp4a" to setOf("esds", "btrt", "chan"),
  )
  private val REMOVABLE_UNDER = setOf("moov", "trak", "mdia", "minf")
  const val CHRM_BYTES = 10
  /**
   * The chroma-location codes a `chrm` byte may hold: the six CoreMedia reads as a location of its own (H.273's
   * chroma_sample_loc_type 0..5; the iOS writer test checks them against CoreMedia on every run). Tightened from 0..7 after
   * that test's first run (2026-11-30): 6 and 7 carry no location of their own. DV 4:2:0 (255) is refused too.
   */
  val CHRM_CODES = 0..5
  private val HANDLER_NAMES = mapOf("vide" to "VideoHandler", "soun" to "SoundHandler")
  /** ISO 639-2/T 'und', packed. */
  val MDHD_UND = (('u'.code - 0x60) shl 10) or (('n'.code - 0x60) shl 5) or ('d'.code - 0x60)

  private fun u32(b: ByteArray, at: Int): Long = ByteBuffer.wrap(b, at, 4).int.toLong() and 0xffffffffL
  private fun u16(b: ByteArray, at: Int): Int = ((b[at].toInt() and 0xff) shl 8) or (b[at + 1].toInt() and 0xff)
  private fun fourcc(b: ByteArray, at: Int) = String(b, at, 4, Charsets.ISO_8859_1)

  private fun read(b: ByteArray, from: Int, to: Int, depth: Int = 0): List<Box> {
    if (depth > 12) throw Refused("STRUCTURE")
    val out = mutableListOf<Box>(); var at = from
    while (at < to) {
      if (at + 8 > to) throw Refused("STRUCTURE")
      var size = u32(b, at); var header = 8
      if (size == 1L) { if (at + 16 > to) throw Refused("STRUCTURE"); size = ByteBuffer.wrap(b, at + 8, 8).long; header = 16 }
      if (size < header || at + size > to) throw Refused("STRUCTURE")
      val type = fourcc(b, at + 4); val body = at + header; val end = (at + size).toInt()
      val children = when {
        type in CONTAINERS -> read(b, body, end, depth + 1)
        type == "stsd" || type == "dref" -> {
          if (body + 8 > end) throw Refused("STRUCTURE")
          read(b, body + 8, end, depth + 1).also { if (it.size.toLong() != u32(b, body + 4)) throw Refused("STRUCTURE") }
        }
        type in VISUAL || type in AUDIO -> {
          val fields = if (type in VISUAL) 78 else 28
          if (body + fields > end) throw Refused("STRUCTURE")
          if (type in AUDIO && u16(b, body + 8) != 0) throw Refused("STRUCTURE")
          read(b, body + fields, end, depth + 1)
        }
        else -> null
      }
      out.add(Box(type, at, header, size.toInt(), body, children)); at = end
    }
    return out
  }

  private fun zeroTimes(b: ByteArray, box: Box) {
    val v = b[box.body].toInt() and 0xff
    if (v != 0 && v != 1) throw Refused("STRUCTURE")
    val width = if (v == 1) 8 else 4
    if (box.body + 4 + 2 * width > box.start + box.size) throw Refused("STRUCTURE")
    b.fill(0, box.body + 4, box.body + 4 + 2 * width)
  }

  /** The movie header's rewrite, in place, within `b[moov.start, moov.start + moov.size)`; returns the boxes freed. */
  fun sanitizeMovie(b: ByteArray, from: Int, to: Int): Int {
    if (to - from > MOOV_MAX_BYTES) throw Refused("MOOV_TOO_LARGE")
    val moov = read(b, from, to).singleOrNull()?.takeIf { it.type == "moov" } ?: throw Refused("STRUCTURE")
    var freed = 0
    val unknown = mutableListOf<String>()
    fun visit(box: Box, parent: Box?) {
      if (parent != null) {
        val allowed = ALLOWED[parent.type]
        if (allowed != null && box.type !in allowed) {
          if (box.type in REMOVED || parent.type in REMOVABLE_UNDER) {
            "free".toByteArray(Charsets.ISO_8859_1).copyInto(b, box.start + 4)
            b.fill(0, box.start + box.header, box.start + box.size)
            freed++
            return
          }
          unknown.add("${parent.type}/${box.type}")
          return
        }
      }
      if (box.type == "chrm" && (box.size != CHRM_BYTES || (b[box.body].toInt() and 0xff) !in CHRM_CODES
            || (b[box.body + 1].toInt() and 0xff) !in CHRM_CODES)) { unknown.add("avc1/chrm"); return }
      if (box.type == "mvhd" || box.type == "tkhd" || box.type == "mdhd") zeroTimes(b, box)
      if (box.type == "mdhd") {
        val at = box.body + 4 + if ((b[box.body].toInt() and 0xff) == 1) 28 else 16
        b[at] = (MDHD_UND shr 8).toByte(); b[at + 1] = MDHD_UND.toByte()
      }
      if (box.type == "hdlr") {
        val at = box.body + 24; val end = box.start + box.size
        if (at > end) throw Refused("STRUCTURE")
        val name = HANDLER_NAMES[fourcc(b, box.body + 8)]
        b.fill(0, at, end)
        if (name != null && name.length + 1 <= end - at) name.toByteArray(Charsets.ISO_8859_1).copyInto(b, at)
      }
      box.children?.forEach { visit(it, box) }
    }
    visit(moov, null)
    // Every unknown box is named at once (types only), then the file is refused.
    if (unknown.isNotEmpty()) throw Refused("UNKNOWN_BOX", unknown.joinToString(","))
    return freed
  }

  private data class Top(val type: String, val start: Long, val header: Int, val size: Long)

  private fun topLevel(f: RandomAccessFile): List<Top> {
    val out = mutableListOf<Top>(); var pos = 0L; val len = f.length(); val hdr = ByteArray(16)
    while (pos < len) {
      if (pos + 8 > len) throw Refused("STRUCTURE")
      f.seek(pos); f.readFully(hdr, 0, 8)
      var size = ByteBuffer.wrap(hdr, 0, 4).int.toLong() and 0xffffffffL; var header = 8
      if (size == 1L) { f.readFully(hdr, 8, 8); size = ByteBuffer.wrap(hdr, 8, 8).long; header = 16 } else if (size == 0L) size = len - pos
      if (size < header || pos + size > len) throw Refused("STRUCTURE")
      out.add(Top(String(hdr, 4, 4, Charsets.ISO_8859_1), pos, header, size)); pos += size
    }
    return out
  }

  /**
   * Sanitizes `file` in place: ftyp first, then free/skip, ONE moov, ONE mdat (faststart). The top-level free/skip payloads
   * before mdat are zeroed and the movie header rewritten at its own offset; the file's length and mdat are untouched.
   */
  fun apply(file: File): Report {
    val t0 = System.nanoTime()
    RandomAccessFile(file, "rw").use { f ->
      val length = f.length()
      val top = topLevel(f)
      if (top.size < 3 || top[0].type != "ftyp") throw Refused("STRUCTURE")
      if (top.any { it.type !in TOP_ALLOWED }) throw Refused("METADATA_PRESENT")
      val moov = top.singleOrNull { it.type == "moov" } ?: throw Refused("STRUCTURE")
      val mdat = top.singleOrNull { it.type == "mdat" } ?: throw Refused("STRUCTURE")
      if (moov.start > mdat.start) throw Refused("NOT_FASTSTART")
      if (moov.size > MOOV_MAX_BYTES) throw Refused("MOOV_TOO_LARGE")
      var zeroed = 0L
      for (box in top) {
        if (box.start >= mdat.start) break
        if (box.type == "free" || box.type == "skip") {
          val n = (box.size - box.header).toInt()
          if (n > 0) { f.seek(box.start + box.header); f.write(ByteArray(n)); zeroed += n }
        }
      }
      val mb = ByteArray(moov.size.toInt()); f.seek(moov.start); f.readFully(mb)
      val freed = sanitizeMovie(mb, 0, mb.size)
      f.seek(moov.start); f.write(mb)
      if (f.length() != length) throw Refused("STRUCTURE")
      f.fd.sync()
      return Report(mb.size, freed, zeroed, (System.nanoTime() - t0) / 1_000_000)
    }
  }
}
