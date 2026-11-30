package expo.modules.qandeelreplayexport

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.file.Files
import java.util.Base64

/**
 * S8B-07 CP2-A.2 CP-γ — the delay a part states in its own edit list (HONOR 2026-11-29: the extractor states none for a
 * part whose edit list carries the 4-unit lead). Read from the one sound track's single edit, in its own rate; anything
 * else is null, so the writer refuses it as before.
 */
class AacEditListTest {
  private fun box(type: String, vararg payload: ByteArray): ByteArray {
    val body = ByteArrayOutputStream().apply { payload.forEach { write(it) } }.toByteArray()
    return ByteBuffer.allocate(8 + body.size).putInt(8 + body.size).put(type.toByteArray(Charsets.US_ASCII)).put(body).array()
  }
  private fun u32(vararg v: Long): ByteArray = ByteBuffer.allocate(4 * v.size).apply { v.forEach { putInt(it.toInt()) } }.array()
  private fun u64(v: Long): ByteArray = ByteBuffer.allocate(8).putLong(v).array()
  private fun hdlr(kind: String) = box("hdlr", u32(0, 0), kind.toByteArray(Charsets.US_ASCII), u32(0, 0, 0), byteArrayOf(0))
  private fun mdhd(timescale: Long) = box("mdhd", u32(0, 0, 0, timescale, 0), u32(0))
  private fun elst0(vararg mediaTimes: Long) = box("elst", u32(0, mediaTimes.size.toLong()), *mediaTimes.map { u32(1000, it, 0x10000) }.toTypedArray())
  private fun elst1(mediaTime: Long) = box("elst", u32(0x01000000L, 1), u64(1000), u64(mediaTime), u32(0x10000))
  private fun trak(kind: String, timescale: Long, edts: ByteArray?) =
    box("trak", *listOfNotNull(edts?.let { box("edts", it) }, box("mdia", mdhd(timescale), hdlr(kind))).toTypedArray())
  private fun moov(vararg traks: ByteArray): ByteBuffer = ByteBuffer.wrap(box("moov", *traks)).let { ByteBuffer.wrap(it.array().copyOfRange(8, it.limit())) }

  @Test fun `the sound track's single edit states the delay, in its own rate, in either version of the box`() {
    assertEquals(5120, AacEditList.delaySamples(moov(trak("soun", 48_000, elst0(5120))), 48_000))
    assertEquals(1024, AacEditList.delaySamples(moov(trak("soun", 48_000, elst0(1024))), 48_000))
    assertEquals(5120, AacEditList.delaySamples(moov(trak("soun", 48_000, elst1(5120))), 48_000))
    assertEquals(0, AacEditList.delaySamples(moov(trak("soun", 48_000, elst0(0))), 48_000))
    assertEquals(5120, AacEditList.delaySamples(moov(trak("vide", 30_000, elst0(0)), trak("soun", 48_000, elst0(5120))), 48_000))
  }

  @Test fun `anything else states nothing, so the writer still refuses it`() {
    assertNull("no edit list", AacEditList.delaySamples(moov(trak("soun", 48_000, null)), 48_000))
    assertNull("two edits", AacEditList.delaySamples(moov(trak("soun", 48_000, elst0(0, 1024))), 48_000))
    assertNull("an empty edit", AacEditList.delaySamples(moov(trak("soun", 48_000, elst0(0xffffffffL))), 48_000))
    assertNull("another rate", AacEditList.delaySamples(moov(trak("soun", 44_100, elst0(5120))), 48_000))
    assertNull("no sound track", AacEditList.delaySamples(moov(trak("vide", 48_000, elst0(5120))), 48_000))
    assertNull("two sound tracks", AacEditList.delaySamples(moov(trak("soun", 48_000, elst0(1024)), trak("soun", 48_000, elst0(5120))), 48_000))
    assertNull("a truncated box", AacEditList.delaySamples(ByteBuffer.wrap(box("trak", u32(0)).copyOf(10)), 48_000))
  }

  @Test fun `the server's own lead part (the iOS fixture, made with the server's flags) states 5120, the first part 1024`() {
    val dir = File("../ios/Tests/Fixtures")
    for ((name, delay) in listOf("part-0" to 1024, "part-1" to 5120)) {
      val bytes = Base64.getMimeDecoder().decode(File(dir, "$name.m4a.base64.txt").readText(Charsets.US_ASCII))
      val f = Files.createTempFile("qandeel-aac-edit-list", ".m4a").toFile()
      try {
        f.writeBytes(bytes)
        assertEquals(name, delay, AacEditList.delaySamples(f, 48_000))
        assertNull("$name at another rate", AacEditList.delaySamples(f, 44_100))
      } finally { f.delete() }
    }
  }
}
