package expo.modules.qandeelreplayexport

import android.app.Activity
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * S8B-07 CP2-B (contract v0.2 FINAL §3, §4, §7, §10; annex C, D) — the finished video's three deliveries from the ONE
 * working copy (the sanitized, committed MP4 in the export folder; never re-rendered, never copied for a destination):
 *
 *   DOWNLOAD          MediaStore `Movies/ANDEEL` (`Movies/QANDEEL` before the ANDEEL brand migration of 2026-12-19; earlier saves stay there) (API 29+: no permission at all). The user's one copy is written pending
 *                     (`IS_PENDING = 1`) and published only once whole; a cancel or a failure deletes the pending row.
 *                     Below API 29 the destination is unavailable: the app holds no storage permission (`blockedPermissions`).
 *   SHARE_EXTERNALLY  `ACTION_SEND` through the system chooser, a FileProvider URI of the working copy with a temporary
 *                     read grant (revoked when the copy is discarded). Handing it over proves nothing was sent.
 *   PUBLISH           the working copy streamed as the upload's one PUT to the Replay Media Service (fixed length, never
 *                     buffered whole); a cancel (the user, a live call) closes the connection at once.
 *
 * A file is delivered only when it is the export folder's own committed MP4 AND its `.sanitized` marker exists. Nothing
 * here logs a path, a URI, a URL, a header or a byte; the saved file's name is opaque (no date, no title, no person).
 */
object ReplayDelivery {
  private const val CONNECT_MS = 15_000
  private const val READ_MS = 60_000
  private const val CHUNK = 256 * 1024
  private const val BODY_MAX = 64 * 1024
  const val AUTHORITY_SUFFIX = ".qandeel.replayexport"

  class Cancelled : Exception("cancelled")

  /** The working copy, only when it is deliverable: inside the export folder, an `.mp4`, and marked sanitized. */
  fun deliverable(root: File, path: String): File? {
    val f = try { ReplayExportFiles.inside(root, path) } catch (e: Exception) { return null }
    if (!f.name.endsWith(".mp4") || !ReplayExportFiles.markerOf(f).isFile) return null
    return f
  }

  /** Its size and SHA-256 (`sha256:<hex>`), read in chunks off the JS thread. */
  fun facts(f: File): Pair<Long, String> {
    val md = MessageDigest.getInstance("SHA-256")
    val buf = ByteArray(CHUNK)
    var n = 0L
    f.inputStream().use { input -> while (true) { val r = input.read(buf); if (r < 0) break; md.update(buf, 0, r); n += r } }
    return n to "sha256:" + md.digest().joinToString("") { "%02x".format(it) }
  }

  /** An opaque display name: QANDEEL and eight random hex digits (nothing of the Replay, its date or its people). */
  fun opaqueName(): String {
    val b = ByteArray(4).also { SecureRandom().nextBytes(it) }
    return "ANDEEL_" + b.joinToString("") { "%02x".format(it) } + ".mp4"
  }

  /** DOWNLOAD: "SAVED", "CANCELLED", "UNAVAILABLE" (below API 29) or throws. */
  fun saveToGallery(ctx: Context, f: File, cancelled: () -> Boolean): String {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "UNAVAILABLE"
    val resolver = ctx.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.Video.Media.DISPLAY_NAME, opaqueName())
      put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
      put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/ANDEEL")
      put(MediaStore.Video.Media.IS_PENDING, 1)
    }
    val uri = resolver.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values)
      ?: throw IllegalStateException("no row")
    try {
      resolver.openOutputStream(uri, "w").use { out ->
        if (out == null) throw IllegalStateException("no stream")
        f.inputStream().use { input ->
          val buf = ByteArray(CHUNK)
          while (true) {
            if (cancelled()) throw Cancelled()
            val r = input.read(buf); if (r < 0) break
            out.write(buf, 0, r)
          }
        }
      }
      if (cancelled()) throw Cancelled()
      resolver.update(uri, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
      return "SAVED"
    } catch (e: Exception) {
      try { resolver.delete(uri, null, null) } catch (x: Exception) {}
      if (e is Cancelled) return "CANCELLED"
      throw e
    }
  }

  fun uriOf(ctx: Context, f: File): Uri = FileProvider.getUriForFile(ctx, ctx.packageName + AUTHORITY_SUFFIX, f)

  /** SHARE_EXTERNALLY: the chooser is shown with the file; "HANDED" (never "sent"). */
  fun share(activity: Activity, f: File): String {
    val uri = uriOf(activity, f)
    val send = Intent(Intent.ACTION_SEND).apply {
      type = "video/mp4"
      putExtra(Intent.EXTRA_STREAM, uri)
      clipData = ClipData.newRawUri("", uri)
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    val chooser = Intent.createChooser(send, null).apply { addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION) }
    activity.startActivity(chooser)
    return "HANDED"
  }

  /** Revokes every read grant on the working copy's URI (before it is deleted). */
  fun revoke(ctx: Context, f: File) {
    try { ctx.revokeUriPermission(uriOf(ctx, f), Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (e: Exception) {}
  }

  /**
   * PUBLISH: streams `f` as one PUT of exactly its length (`video/mp4`) to `url` (https, or this device's loopback for the
   * local proof); reports progress; returns the status and the (bounded) JSON body. A cancel closes the connection.
   */
  fun upload(url: String, headers: Map<String, String>, f: File, opened: (HttpURLConnection) -> Unit, cancelled: () -> Boolean,
    progress: (Long, Long) -> Unit): Pair<Int, String> {
    require(AudioFetch.allowed(url)) { "the upload goes over https only" }
    val length = f.length()
    val c = URL(url).openConnection() as HttpURLConnection
    try {
      c.instanceFollowRedirects = false
      c.connectTimeout = CONNECT_MS
      c.readTimeout = READ_MS
      c.requestMethod = "PUT"
      c.doOutput = true
      c.setFixedLengthStreamingMode(length)
      for ((k, v) in headers) c.setRequestProperty(k, v)
      c.setRequestProperty("Content-Type", "video/mp4")
      opened(c)
      var sent = 0L
      var last = 0L
      c.outputStream.use { out ->
        f.inputStream().use { input ->
          val buf = ByteArray(CHUNK)
          while (true) {
            if (cancelled()) throw Cancelled()
            val r = input.read(buf); if (r < 0) break
            out.write(buf, 0, r); sent += r
            if (sent - last >= 4L * CHUNK || sent == length) { progress(sent, length); last = sent }
          }
        }
      }
      val code = c.responseCode
      val stream = if (code in 200..299) c.inputStream else c.errorStream
      val body = stream?.use { s ->
        val bytes = ByteArray(BODY_MAX); var n = 0
        while (n < BODY_MAX) { val r = s.read(bytes, n, BODY_MAX - n); if (r < 0) break; n += r }
        String(bytes, 0, n, Charsets.UTF_8)
      } ?: ""
      return code to body
    } finally {
      try { c.disconnect() } catch (e: Exception) {}
    }
  }
}
