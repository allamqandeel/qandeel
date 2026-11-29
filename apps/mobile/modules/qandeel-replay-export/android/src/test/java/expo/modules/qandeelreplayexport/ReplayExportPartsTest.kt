package expo.modules.qandeelreplayexport

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.file.Files

/**
 * S8B-07 CP2-A.2 CP-β.2 — the export's pure parts: the intermediates folder (swept, bounded to itself), the AAC encoder
 * delay (read, never guessed), the capability gate (D-7) and faststart (moov first, every chunk offset shifted).
 */
class ReplayExportPartsTest {
  private fun tmp(): File = Files.createTempDirectory("qandeel-replay-export-test").toFile()

  @Test fun `the sweep empties the export folder, nested files included, and keeps the folder`() {
    val root = tmp()
    try {
      val d = ReplayExportFiles.dir(root).also { it.mkdirs() }
      File(d, "a.mp4.partial").writeText("x"); File(d, "a.mp4.ready").writeText("x"); File(d, "audio.m4a").writeText("x")
      File(d, "nested").mkdirs(); File(d, "nested/b").writeText("x")
      assertEquals(4, ReplayExportFiles.sweep(root))
      assertTrue(d.isDirectory)
      assertEquals(0, d.listFiles()!!.size)
      assertEquals(0, ReplayExportFiles.sweep(root))
      File(root, "other").writeText("kept")
      ReplayExportFiles.sweep(root)
      assertTrue("nothing outside the export folder is touched", File(root, "other").isFile)
    } finally { root.deleteRecursively() }
  }

  @Test fun `an export id is a token, never a path, and an input must sit directly in the export folder`() {
    val root = tmp()
    try {
      assertEquals(File(ReplayExportFiles.dir(root), "abc-1.mp4"), ReplayExportFiles.output(root, "abc-1"))
      for (bad in listOf("", "../x", "a/b", "a.b", "x".repeat(65))) {
        try { ReplayExportFiles.output(root, bad); fail("accepted $bad") } catch (e: IllegalArgumentException) {}
      }
      val d = ReplayExportFiles.dir(root).also { it.mkdirs() }
      val audio = File(d, "audio.m4a").also { it.writeText("x") }
      assertEquals(audio.canonicalFile, ReplayExportFiles.inside(root, audio.path))
      val outside = File(root, "secret.m4a").also { it.writeText("x") }
      for (p in listOf(outside.path, File(d, "../secret.m4a").path, File(d, "missing.m4a").path, d.path)) {
        try { ReplayExportFiles.inside(root, p); fail("read $p") } catch (e: IllegalArgumentException) {}
      }
    } finally { root.deleteRecursively() }
  }

  @Test fun `the AAC encoder delay is read from the file, never guessed, and priming units are dropped`() {
    try { AacPriming.delayOf(null, 48_000); fail("a missing delay was guessed") } catch (e: IllegalStateException) {}
    try { AacPriming.delayOf(48_000, 48_000); fail("an implausible delay was accepted") } catch (e: IllegalArgumentException) {}
    assertEquals(1024, AacPriming.delayOf(1024, 48_000))
    // A file without an edit list: its first unit at 0, so the whole delay (1024 samples at 48 kHz = 21 333 us) is left
    // to remove: the first unit is wholly priming, the second starts at 0.
    val whole = AacPriming.remainingUs(0, 1024, 48_000)
    assertEquals(21_333L, whole)
    assertNull(AacPriming.retimedUs(0, whole))
    assertEquals(0L, AacPriming.retimedUs(21_333, whole))
    assertEquals(1_000_000L - 21_333, AacPriming.retimedUs(1_000_000, whole))
    // A file whose edit list the extractor already applied (its priming unit at −delay): nothing is left; only that unit
    // is dropped. (HONOR 2026-11-29: removing the delay again dropped two units, every sound 21.5 ms early.)
    val none = AacPriming.remainingUs(-21_333, 1024, 48_000)
    assertEquals(0L, none)
    assertNull(AacPriming.retimedUs(-21_333, none))
    assertEquals(0L, AacPriming.retimedUs(0, none))
    assertEquals(500_000L, AacPriming.retimedUs(500_000, AacPriming.remainingUs(0, 0, 24_000)))
    // Facts that disagree are refused, never reconciled by a guess.
    for (first in longArrayOf(-42_666, -10_000, 5_000)) {
      try { AacPriming.remainingUs(first, 1024, 48_000); fail("first unit $first us was accepted") } catch (e: IllegalStateException) {}
    }
  }

  private val capable = ExportCapability.Facts("c2.qti.avc.encoder", true, true, true, false, 2L shl 30, 0, 8L shl 30)

  @Test fun `the capability gate names every reason, and stops a running export at SEVERE heat`() {
    assertEquals(emptyList<String>(), ExportCapability.reasons(capable, 300_000))
    assertEquals(listOf("NO_HARDWARE_ENCODER"), ExportCapability.reasons(capable.copy(hardwareEncoder = null, mainProfileLevel4 = false), 300_000))
    assertEquals(listOf("NO_MAIN_PROFILE_LEVEL_4", "NO_SURFACE_INPUT", "SIZE_NOT_SUPPORTED"),
      ExportCapability.reasons(capable.copy(mainProfileLevel4 = false, surfaceInput = false, sizeSupported = false), 300_000))
    assertEquals(listOf("LOW_MEMORY"), ExportCapability.reasons(capable.copy(lowMemory = true), 300_000))
    assertEquals(listOf("LOW_MEMORY"), ExportCapability.reasons(capable.copy(availableMemory = ExportCapability.MIN_AVAILABLE_MEMORY - 1), 300_000))
    assertEquals(emptyList<String>(), ExportCapability.reasons(capable.copy(thermalStatus = 1), 300_000))
    assertEquals(listOf("THERMAL"), ExportCapability.reasons(capable.copy(thermalStatus = 2), 300_000))
    // No duration cap: a longer Replay needs more room, never a refusal of its own.
    val hour = 3_600_000L
    assertEquals(emptyList<String>(), ExportCapability.reasons(capable.copy(freeBytes = ExportCapability.storageNeeded(hour)), hour))
    assertEquals(listOf("LOW_STORAGE"), ExportCapability.reasons(capable.copy(freeBytes = ExportCapability.storageNeeded(hour) - 1), hour))
    assertFalse(ExportCapability.mustStop(2))
    assertTrue(ExportCapability.mustStop(3))
  }

  private fun box(type: String, body: ByteArray): ByteArray {
    val b = ByteBuffer.allocate(8 + body.size); b.putInt(8 + body.size); b.put(type.toByteArray(Charsets.US_ASCII)); b.put(body); return b.array()
  }
  private fun cat(vararg parts: ByteArray): ByteArray = ByteArrayOutputStream().also { o -> parts.forEach { o.write(it) } }.toByteArray()
  private fun stco(offsets: IntArray): ByteArray {
    val b = ByteBuffer.allocate(8 + 4 * offsets.size); b.putInt(0); b.putInt(offsets.size); offsets.forEach { b.putInt(it) }; return box("stco", b.array())
  }

  @Test fun `faststart moves moov before mdat and shifts every chunk offset by moov's size`() {
    val root = tmp()
    try {
      val ftyp = box("ftyp", "isom\u0000\u0000\u0002\u0000".toByteArray(Charsets.US_ASCII))
      val payload = ByteArray(100) { it.toByte() }
      val mdat = box("mdat", payload)
      val first = ftyp.size + 8 // the first sample's offset, as MediaMuxer writes it
      val moov = box("moov", box("trak", box("mdia", box("minf", box("stbl", stco(intArrayOf(first, first + 40)))))))
      val src = File(root, "a.partial").also { it.writeBytes(cat(ftyp, mdat, moov)) }
      val dst = File(root, "a.ready")
      assertEquals(2, Faststart.apply(src, dst))
      assertFalse(src.exists())
      val out = dst.readBytes()
      assertEquals("ftyp", String(out, 4, 4, Charsets.US_ASCII))
      assertEquals("moov", String(out, ftyp.size + 4, 4, Charsets.US_ASCII))
      val mdatAt = ftyp.size + moov.size
      assertEquals("mdat", String(out, mdatAt + 4, 4, Charsets.US_ASCII))
      assertArrayEquals(payload, out.copyOfRange(mdatAt + 8, mdatAt + 8 + payload.size))
      // The patched offsets point at the same sample bytes in the new file.
      val o = ByteBuffer.wrap(out)
      val stcoAt = ftyp.size + 8 * 5 + 8 // moov, trak, mdia, minf, stbl headers, then stco's own header
      assertEquals(first + moov.size, o.getInt(stcoAt + 8))
      assertEquals(first + 40 + moov.size, o.getInt(stcoAt + 12))
      assertEquals(payload[0], out[o.getInt(stcoAt + 8)])
      assertEquals(payload[40], out[o.getInt(stcoAt + 12)])
    } finally { root.deleteRecursively() }
  }

  @Test fun `faststart refuses a damaged file`() {
    val root = tmp()
    try {
      val src = File(root, "a.partial").also { it.writeBytes(cat(box("ftyp", ByteArray(8)), byteArrayOf(0, 0, 0, 99, 'm'.code.toByte(), 'd'.code.toByte(), 'a'.code.toByte(), 't'.code.toByte()))) }
      try { Faststart.apply(src, File(root, "a.ready")); fail("a damaged file was accepted") } catch (e: IllegalStateException) {}
      val noMoov = File(root, "b.partial").also { it.writeBytes(cat(box("ftyp", ByteArray(8)), box("mdat", ByteArray(4)))) }
      try { Faststart.apply(noMoov, File(root, "b.ready")); fail("a file without moov was accepted") } catch (e: IllegalStateException) {}
    } finally { root.deleteRecursively() }
  }

  @Test fun `the watchdog stops at SEVERE heat at any time, and on a stall only while frames are expected`() {
    assertEquals("THERMAL", ExportWatch.verdict(3, 0, true))
    assertEquals("THERMAL", ExportWatch.verdict(4, 0, false))
    assertEquals(null, ExportWatch.verdict(2, ExportWatch.STALL_MS - 1, true))
    assertEquals("STALL", ExportWatch.verdict(2, ExportWatch.STALL_MS, true))
    assertEquals(null, ExportWatch.verdict(0, 10 * ExportWatch.STALL_MS, false))
    assertTrue(ExportWatch.PERIOD_MS * 4 <= ExportWatch.STALL_MS)
  }

  @Test fun `the export's audio is fetched over https only, or plain http to this device's own loopback`() {
    assertTrue(AudioFetch.allowed("https://media.example.com/v/a.m4a?sig=x"))
    assertTrue(AudioFetch.allowed("http://127.0.0.1:8829/get?path=a.m4a"))
    assertTrue(AudioFetch.allowed("http://localhost:8829/a"))
    assertTrue(AudioFetch.allowed("http://[::1]:8829/a"))
    assertFalse(AudioFetch.allowed("http://media.example.com/a.m4a"))
    assertFalse(AudioFetch.allowed("http://127.0.0.1.example.com/a"))
    assertFalse(AudioFetch.allowed("http://10.0.2.2:8829/a"))
    assertFalse(AudioFetch.allowed("https://user:pw@media.example.com/a"))
    assertFalse(AudioFetch.allowed("file:///data/data/x/a.m4a"))
    assertFalse(AudioFetch.allowed("content://x/a"))
    assertFalse(AudioFetch.allowed("ftp://media.example.com/a"))
    assertFalse(AudioFetch.allowed("not a url"))
    assertFalse(AudioFetch.allowed("https:///a"))
  }

  @Test fun `a cancelled audio copy stops at once, and a refused URL opens no connection and leaves no file`() {
    val root = tmp()
    try {
      val d = ReplayExportFiles.dir(root).also { it.mkdirs() }
      val to = File(d, "${AudioFetch.nameOf(0)}.partial")
      AudioFetch.copy(java.io.ByteArrayInputStream(ByteArray(200_000) { 7 }), to) { true }
      assertEquals(200_000L, to.length())
      var asks = 0
      try { AudioFetch.copy(java.io.ByteArrayInputStream(ByteArray(200_000)), to) { asks += 1; asks < 2 }; fail("a cancelled copy must throw") } catch (e: IllegalStateException) {}
      assertEquals(2, asks)
      try {
        AudioFetch.fetch("http://media.example.com/a.m4a", emptyMap(), d, AudioFetch.nameOf(0), Any(), opened = { fail("no connection may open") }, isCurrent = { true })
        fail("a plain-http URL must be refused")
      } catch (e: IllegalArgumentException) {}
      assertFalse(File(d, AudioFetch.nameOf(0)).exists())
    } finally { root.deleteRecursively() }
  }

  @Test fun `CP-beta-3 audio parts - each unit at its part's start, a trailing flush unit dropped, one stream, one file per part`() {
    // A 64 ms grid part (3 units of 1024 samples at 48 kHz): units at 0, 21 333 and 42 666 us are kept, at its start.
    val len = 64_000L
    assertEquals(1_200_000_000L, AacPriming.placedUs(0, 1_200_000_000L, len, 48_000))
    assertEquals(1_200_042_666L, AacPriming.placedUs(42_666, 1_200_000_000L, len, 48_000))
    // The encoder's flush unit starts where the next part begins (64 000 us, or a microsecond before, rounded): dropped.
    assertNull(AacPriming.placedUs(64_000, 0, len, 48_000))
    assertNull(AacPriming.placedUs(63_999, 0, len, 48_000))
    // Half a unit (10 667 us) before the end is still a unit's start; less than half is not.
    assertEquals(53_333L, AacPriming.placedUs(53_333, 0, len, 48_000))
    assertNull(AacPriming.placedUs(53_334, 0, len, 48_000))
    // The last part has no end of its own: every unit is kept.
    assertEquals(4_000_000_000L, AacPriming.placedUs(2_800_000_000L, 1_200_000_000L, null, 48_000))
    try { AacPriming.placedUs(-1, 0, len, 48_000); fail("a priming unit was placed") } catch (e: IllegalArgumentException) {}
    // The parts are one stream: the same rate, channels and AudioSpecificConfig, or refused.
    val asc = byteArrayOf(0x11, 0x88.toByte())
    assertTrue(AacPriming.sameStream(48_000, 1, asc, 48_000, 1, asc.copyOf()))
    assertFalse(AacPriming.sameStream(48_000, 1, asc, 24_000, 1, asc))
    assertFalse(AacPriming.sameStream(48_000, 1, asc, 48_000, 2, asc))
    assertFalse(AacPriming.sameStream(48_000, 1, asc, 48_000, 1, byteArrayOf(0x12, 0x10)))
    assertFalse(AacPriming.sameStream(48_000, 1, null, 48_000, 1, null))
    // One file per part, named by its index only, with no upper bound: the count of parts never limits the duration.
    assertEquals("audio-000.m4a", AudioFetch.nameOf(0))
    assertEquals("audio-002.m4a", AudioFetch.nameOf(2))
    assertEquals("audio-1000.m4a", AudioFetch.nameOf(1000))
    assertEquals("audio-123456.m4a", AudioFetch.nameOf(123_456))
    try { AudioFetch.nameOf(-1); fail("part -1 was named") } catch (e: IllegalArgumentException) {}
  }

  @Test fun `CP-beta-3 a part after a cut states its lead as encoder delay - every unit before its start is dropped, none after`() {
    // The PO's acceptance of CP-beta-3 (2026-11-29): the server encodes 4 units before a later part's start and states
    // them with its 1024 priming samples (5120 at 48 kHz). The extractor applies the edit list (unit k at k * 1024 - 5120
    // samples): nothing more is removed, and exactly the five units wholly before 0 are dropped as priming.
    assertEquals(5120, AacPriming.delayOf(5120, 48_000))
    val unitUs = { k: Int -> (k * 1024L - 5120L) * 1_000_000L / 48_000 }
    val shift = AacPriming.remainingUs(unitUs(0), 5120, 48_000)
    assertEquals(0L, shift)
    for (k in 0 until 5) assertNull("unit $k is lead", AacPriming.retimedUs(unitUs(k), shift))
    assertEquals(0L, AacPriming.retimedUs(unitUs(5), shift))
    assertEquals(21_333L, AacPriming.retimedUs(unitUs(6), shift))
    // A file without an edit list states the same 5120: its first unit at 0, the whole delay removed, the same five dropped.
    val bare = AacPriming.remainingUs(0, 5120, 48_000)
    assertEquals(106_666L, bare)
    for (k in 0 until 5) assertNull(AacPriming.retimedUs(k * 1024L * 1_000_000L / 48_000, bare))
    assertEquals(0L, AacPriming.retimedUs(5 * 1024L * 1_000_000L / 48_000, bare))
    // A part before a cut ends with its tail unit at exactly the next part's start: dropped by the half-unit rule.
    assertNull(AacPriming.placedUs(1_200_000_000L, 0, 1_200_000_000L, 48_000))
  }
}
