package expo.modules.qandeelreplayexport

import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

/**
 * S8B-07 CP2-A.2 CP-β.2 — fetches the server's video-grade audio into the export folder, natively. (HONOR 2026-11-29:
 * expo-file-system cannot write into `noBackupFilesDir`, so the JS side cannot place the file where the export reads it.)
 *
 * The file goes to `audio-NNN.m4a.partial` (NNN: the part, CP-β.3) and becomes `audio-NNN.m4a` only once complete, and only while the fetch is still the
 * current one: a cancel (the module's `discard`) closes the connection and makes `isCurrent` false, so a fetch the user
 * or a live call stopped never leaves a file. The URL, its headers and the bytes are never logged.
 */
object AudioFetch {
  /**
   * CP-β.3: the server's audio comes in parts (0206 D, at most 20 minutes each), each its own file. The name has no
   * upper bound (CP-γ, the PO): past 999 it only grows a digit, so the count of parts never limits a Replay's duration.
   */
  fun nameOf(part: Int): String {
    require(part >= 0) { "bad audio part" }
    return "audio-%03d.m4a".format(part)
  }
  private const val CONNECT_MS = 15_000
  private const val READ_MS = 30_000

  /** Only https, or plain http to this device's own loopback (the proof's evidence server through `adb reverse`). */
  fun allowed(url: String): Boolean {
    val u = try { URI(url) } catch (e: Exception) { return false }
    if (u.userInfo != null || u.host.isNullOrEmpty()) return false
    return when (u.scheme?.lowercase()) {
      "https" -> true
      "http" -> u.host == "127.0.0.1" || u.host == "localhost" || u.host == "[::1]" || u.host == "::1"
      else -> false
    }
  }

  /**
   * Downloads `url` into `dir`; returns the finished file. `opened` receives the connection (so a cancel can close it);
   * `isCurrent` is asked before the rename, under `lock`, the same lock the cancel's sweep takes.
   */
  fun fetch(url: String, headers: Map<String, String>, dir: File, name: String, lock: Any, opened: (HttpURLConnection) -> Unit, isCurrent: () -> Boolean): File {
    require(allowed(url)) { "the export's audio is fetched over https only" }
    dir.mkdirs()
    val partial = File(dir, "$name.partial")
    val done = File(dir, name)
    val c = URL(url).openConnection() as HttpURLConnection
    try {
      c.instanceFollowRedirects = false
      c.connectTimeout = CONNECT_MS
      c.readTimeout = READ_MS
      for ((k, v) in headers) c.setRequestProperty(k, v)
      opened(c)
      if (!isCurrent()) throw IllegalStateException("cancelled")
      val code = c.responseCode
      if (code != 200) throw IllegalStateException("audio HTTP $code")
      c.inputStream.use { input -> copy(input, partial, isCurrent) }
      synchronized(lock) {
        if (!isCurrent()) throw IllegalStateException("cancelled")
        if (!partial.renameTo(done)) throw IllegalStateException("the audio file could not be placed")
      }
      return done
    } catch (e: Exception) {
      partial.delete()
      throw e
    } finally {
      c.disconnect()
    }
  }

  internal fun copy(input: InputStream, to: File, isCurrent: () -> Boolean) {
    to.outputStream().use { out ->
      val buf = ByteArray(64 * 1024)
      while (true) {
        if (!isCurrent()) throw IllegalStateException("cancelled")
        val n = input.read(buf)
        if (n < 0) break
        out.write(buf, 0, n)
      }
    }
  }
}
