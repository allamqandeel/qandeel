package expo.modules.qandeelreplayexport

import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer

/**
 * S8B-07 CP2-A.2 CP-β.2 — MP4 "faststart" (WP0 §5 Container "MP4 / faststart"), reused from REPLAY-LOCAL-02 (V-B).
 *
 * MediaMuxer writes `moov` after `mdat`. This moves `moov` before `mdat` and shifts every chunk offset (`stco` / `co64`)
 * by `moov`'s size. Nothing else in the file changes. `dst` is written whole before `src` is deleted.
 */
object Faststart {
  private data class Box(val type: String, val offset: Long, val size: Long)

  private fun topLevel(f: RandomAccessFile): List<Box> {
    val out = mutableListOf<Box>(); var pos = 0L; val len = f.length(); val hdr = ByteArray(16)
    while (pos + 8 <= len) {
      f.seek(pos); f.readFully(hdr, 0, 8)
      var size = ByteBuffer.wrap(hdr, 0, 4).int.toLong() and 0xffffffffL
      val type = String(hdr, 4, 4, Charsets.US_ASCII)
      if (size == 1L) { f.readFully(hdr, 8, 8); size = ByteBuffer.wrap(hdr, 8, 8).long } else if (size == 0L) size = len - pos
      if (size < 8 || pos + size > len) throw IllegalStateException("bad box $type at $pos")
      out.add(Box(type, pos, size)); pos += size
    }
    if (pos != len) throw IllegalStateException("trailing bytes after the last box")
    return out
  }

  private val CONTAINERS = setOf("moov", "trak", "mdia", "minf", "stbl")
  private fun patch(b: ByteBuffer, start: Int, end: Int, delta: Long): Int {
    var p = start; var n = 0
    while (p + 8 <= end) {
      val size = b.getInt(p).toLong() and 0xffffffffL; val type = String(ByteArray(4) { b.get(p + 4 + it) }, Charsets.US_ASCII)
      if (size < 8 || p + size > end) throw IllegalStateException("bad child $type")
      when {
        type in CONTAINERS -> n += patch(b, p + 8, (p + size).toInt(), delta)
        type == "stco" -> { val count = b.getInt(p + 12); for (i in 0 until count) { val q = p + 16 + i * 4; val v = (b.getInt(q).toLong() and 0xffffffffL) + delta; if (v > 0xffffffffL) throw IllegalStateException("stco overflow"); b.putInt(q, v.toInt()) }; n += count }
        type == "co64" -> { val count = b.getInt(p + 12); for (i in 0 until count) { val q = p + 16 + i * 8; b.putLong(q, b.getLong(q) + delta) }; n += count }
      }
      p += size.toInt()
    }
    return n
  }

  /** Rewrites `src` into `dst` with `moov` first; returns the number of chunk offsets patched. */
  fun apply(src: File, dst: File): Int {
    val patched = RandomAccessFile(src, "r").use { f -> rewrite(f, dst) } ?: run {
      if (!src.renameTo(dst)) throw IllegalStateException("rename failed")
      return 0
    }
    // Deleted only once closed (and only after dst is whole).
    src.delete()
    return patched
  }

  /** Writes the moov-first file into `dst`; null when `moov` is already first (nothing to rewrite). */
  private fun rewrite(f: RandomAccessFile, dst: File): Int? {
    val boxes = topLevel(f)
    val moov = boxes.firstOrNull { it.type == "moov" } ?: throw IllegalStateException("no moov")
    val mdat = boxes.firstOrNull { it.type == "mdat" } ?: throw IllegalStateException("no mdat")
    if (moov.offset < mdat.offset) return null
    if (moov.size > Int.MAX_VALUE) throw IllegalStateException("moov too large")
    val mb = ByteArray(moov.size.toInt()); f.seek(moov.offset); f.readFully(mb)
    val patched = patch(ByteBuffer.wrap(mb), 8, mb.size, moov.size)
    RandomAccessFile(dst, "rw").use { o ->
      o.setLength(0)
      val chunk = ByteArray(1 shl 20)
      val copy = { b: Box -> f.seek(b.offset); var left = b.size; while (left > 0) { val n = minOf(left, chunk.size.toLong()).toInt(); f.readFully(chunk, 0, n); o.write(chunk, 0, n); left -= n } }
      for (b in boxes) { if (b.offset >= mdat.offset) break; if (b.type != "moov") copy(b) }
      o.write(mb)
      for (b in boxes) if (b.offset >= mdat.offset && b.type != "moov") copy(b)
      o.fd.sync()
    }
    return patched
  }
}
