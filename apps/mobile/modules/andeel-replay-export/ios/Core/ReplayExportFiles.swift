import Foundation

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — where an export's intermediates live (record §22.4, PRIV-04 / PRIV-05 as amended): the
/// same rules as Android's `ReplayExportFiles.kt`.
///
/// One folder under the app's Application Support, flagged excluded from backup (never in an iCloud or computer backup,
/// read back after it is set). It holds the server's audio parts, the `.partial` MP4 and the unsaved MP4, and nothing
/// else. Everything in it is deleted at app start, before every export, and on every failure, cancel or refusal. An
/// unsaved MP4 never outlives the process: it becomes the user's copy only through an explicit save or share (CP2-B).
enum ReplayExportFiles {
  enum Refusal: Error, Equatable { case badId, outsideFolder, notEmptied, backupNotExcluded }

  static let dirName = "replay-export"

  static func dir(_ root: URL) -> URL { root.appendingPathComponent(dirName, isDirectory: true) }

  /// The folder, made if missing and flagged excluded from backup; the flag is read back, never assumed.
  static func ensure(_ root: URL) throws -> URL {
    var d = dir(root)
    try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try d.setResourceValues(values)
    var fresh = d
    fresh.removeAllCachedResourceValues()
    guard (try? fresh.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup) == true else { throw Refusal.backupNotExcluded }
    return d
  }

  /// Deletes everything an earlier run left (nested files included); the folder stays. Returns how many files went.
  @discardableResult
  static func sweep(_ root: URL) throws -> Int {
    let d = dir(root)
    let fm = FileManager.default
    guard fm.fileExists(atPath: d.path) else { return 0 }
    var files = 0
    for name in try fm.contentsOfDirectory(atPath: d.path) {
      let item = d.appendingPathComponent(name)
      files += countFiles(item)
      try? fm.removeItem(at: item)
    }
    guard try fm.contentsOfDirectory(atPath: d.path).isEmpty else { throw Refusal.notEmptied }
    return files
  }

  private static func countFiles(_ url: URL) -> Int {
    var isDir: ObjCBool = false
    guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDir) else { return 0 }
    if !isDir.boolValue { return 1 }
    let names = (try? FileManager.default.contentsOfDirectory(atPath: url.path)) ?? []
    return names.reduce(0) { $0 + countFiles(url.appendingPathComponent($1)) }
  }

  /// The export's unsaved MP4. The id is the caller's own opaque token, never a path.
  static func output(_ root: URL, id: String) throws -> URL {
    guard id.range(of: "^[A-Za-z0-9-]{1,64}$", options: .regularExpression) != nil else { throw Refusal.badId }
    return dir(root).appendingPathComponent("\(id).mp4")
  }

  static func partialOf(_ out: URL) -> URL { URL(fileURLWithPath: out.path + ".partial") }
  static func readyOf(_ out: URL) -> URL { URL(fileURLWithPath: out.path + ".ready") }
  /// CP2-B (P-1): written (and synced) once the committed MP4 is the sanitized one; no delivery without it.
  static func markerOf(_ out: URL) -> URL { URL(fileURLWithPath: out.path + ".sanitized") }

  /// An input the export may read: a plain file directly inside the export folder, never anything else on the device.
  static func inside(_ root: URL, path: String) throws -> URL {
    let f = URL(fileURLWithPath: path).resolvingSymlinksInPath().standardizedFileURL
    let d = dir(root).resolvingSymlinksInPath().standardizedFileURL
    var isDir: ObjCBool = true
    guard f.deletingLastPathComponent().standardizedFileURL.path == d.path,
          FileManager.default.fileExists(atPath: f.path, isDirectory: &isDir), !isDir.boolValue else { throw Refusal.outsideFolder }
    return f
  }
}
