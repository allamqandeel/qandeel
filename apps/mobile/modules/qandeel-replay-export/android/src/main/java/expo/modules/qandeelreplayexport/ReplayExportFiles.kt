package expo.modules.qandeelreplayexport

import java.io.File

/**
 * S8B-07 CP2-A.2 CP-β.2 — where an export's intermediates live (record §22.4, PRIV-04 / PRIV-05 as amended).
 *
 * One folder under the app's `noBackupFilesDir` (app-private, never in a cloud backup or a device transfer). It holds the
 * server's video-grade audio file, the `.partial` MP4 and the unsaved MP4, and nothing else. Everything in it is deleted
 * at app start (a crash or a kill leaves nothing behind), before every export, and on every failure, cancel or refusal.
 * An unsaved MP4 never outlives the process: it becomes the user's copy only through an explicit save or share (CP2-B).
 */
object ReplayExportFiles {
  const val DIR = "replay-export"
  private val ID = Regex("^[A-Za-z0-9-]{1,64}$")

  fun dir(root: File): File = File(root, DIR)

  /** Deletes everything an earlier run left. Returns how many files went. */
  fun sweep(root: File): Int {
    val d = dir(root)
    var files = 0
    // Bottom-up: a folder's contents go before the folder itself; the export folder stays.
    for (f in d.walkBottomUp()) {
      if (f == d) continue
      val wasFile = f.isFile
      if (f.delete() && wasFile) files += 1
    }
    if ((d.listFiles() ?: emptyArray()).isNotEmpty()) throw IllegalStateException("the export folder could not be emptied")
    return files
  }

  /** The export's unsaved MP4. The id is the caller's own opaque token, never a path. */
  fun output(root: File, id: String): File {
    require(ID.matches(id)) { "an export id is 1–64 letters, digits or dashes" }
    return File(dir(root), "$id.mp4")
  }

  fun partialOf(out: File): File = File(out.path + ".partial")
  fun readyOf(out: File): File = File(out.path + ".ready")
  /** CP2-B (P-1): written (and synced) once the committed MP4 is the sanitized one; no delivery without it. */
  fun markerOf(out: File): File = File(out.path + ".sanitized")

  /** An input the export may read: a plain file directly inside the export folder, never anything else on the device. */
  fun inside(root: File, path: String): File {
    val f = File(path).canonicalFile
    val d = dir(root).canonicalFile
    require(f.parentFile == d && f.isFile) { "an export reads only its own folder" }
    return f
  }
}
