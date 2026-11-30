package expo.modules.qandeelreplayexport

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.security.MessageDigest
import java.util.Base64

/**
 * S8B-07 CP2-B (P-3) — QANDEEL_REPLAY_EXPORT_SANITIZATION_V1 on Android, against the server's reference rewrite
 * (`export-sanitization.ts`): the fixture is a dirty movie (creation times, Core Media handler names, language 'eng', udta
 * with meta and a tool tag, an ASCII-'0' reserved free) made by the server's spec builder; the server's own rewrite of it
 * has the digest below (export-distribution-check.spec.ts asserts the same digest), and iOS's ExportSanitizerTests the same.
 */
class ExportSanitizerTest {
  companion object {
    val DIRTY: ByteArray = Base64.getDecoder().decode(
      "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",
    )
    const val CLEAN_SHA256 = "9f3dee61ed519a4624014c07a648f8c9fb9596dc8083d57a1f7d7b4c78921b2c"
    const val MDAT_AT = 1310
  }

  private fun sha(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }
  private fun file(b: ByteArray): File = Files.createTempFile("sanitize", ".mp4").toFile().also { it.writeBytes(b); it.deleteOnExit() }
  private fun refusal(b: ByteArray): String? = try { ExportSanitizer.apply(file(b)); null } catch (e: ExportSanitizer.Refused) { e.refusal }

  @Test fun `the rewrite is the server's, byte for byte, in place, at the same size, mdat untouched`() {
    val f = file(DIRTY)
    val report = ExportSanitizer.apply(f)
    val clean = f.readBytes()
    assertEquals(DIRTY.size, clean.size)
    assertEquals(CLEAN_SHA256, sha(clean))
    assertArrayEquals(DIRTY.copyOfRange(MDAT_AT, DIRTY.size), clean.copyOfRange(MDAT_AT, clean.size))
    assertEquals(3, report.freedBoxes) // the movie's udta and each track's udta
    // Idempotent: a sanitized file is left byte for byte as it is.
    ExportSanitizer.apply(f)
    assertEquals(CLEAN_SHA256, sha(f.readBytes()))
  }

  @Test fun `it refuses what it may not guess at`() {
    val stco = String(DIRTY, Charsets.ISO_8859_1).indexOf("stco")
    val odd = DIRTY.copyOf().also { "xxxx".toByteArray(Charsets.ISO_8859_1).copyInto(it, stco) }
    assertEquals("UNKNOWN_BOX", refusal(odd))
    val uuid = byteArrayOf(0, 0, 0, 8) + "uuid".toByteArray(Charsets.ISO_8859_1)
    assertEquals("METADATA_PRESENT", refusal(DIRTY + uuid))
    // moov after mdat: the top level reordered (the sanitizer reads no chunk offset).
    val moovAt = String(DIRTY, Charsets.ISO_8859_1).indexOf("moov") - 4
    val late = DIRTY.copyOfRange(0, moovAt) + DIRTY.copyOfRange(MDAT_AT, DIRTY.size) + DIRTY.copyOfRange(moovAt, MDAT_AT)
    assertEquals("NOT_FASTSTART", refusal(late))
    if (refusal(DIRTY.copyOfRange(0, 20)) == null) fail("a truncated file was accepted")
  }
}
