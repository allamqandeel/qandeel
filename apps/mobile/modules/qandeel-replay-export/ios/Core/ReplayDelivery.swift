import CryptoKit
import Foundation

/// S8B-07 CP2-B (contract v0.2 FINAL §3, §4, §7; annex C, D) — the finished video's deliveries from the ONE working copy
/// (the sanitized, committed MP4 in the export folder; never re-rendered, never copied for a destination), Android's
/// `ReplayDelivery.kt` in Swift for what is not UI: which file is deliverable, its size and digest, and PUBLISH's upload.
/// The Photos save and the share sheet are the Expo module's (`Expo/`), which need the app.
///
/// A file is delivered only when it is the export folder's own committed MP4 AND its `.sanitized` marker exists. Nothing
/// here logs a path, a URL, a header or a byte.
enum ReplayDelivery {
  static let chunk = 256 * 1024
  static let bodyMax = 64 * 1024

  /// The working copy, only when it is deliverable: inside the export folder, an `.mp4`, and marked sanitized.
  static func deliverable(_ root: URL, path: String) -> URL? {
    guard let f = try? ReplayExportFiles.inside(root, path: path), f.pathExtension == "mp4",
          FileManager.default.fileExists(atPath: ReplayExportFiles.markerOf(f).path) else { return nil }
    return f
  }

  /// Its size and SHA-256 (`sha256:<hex>`), read in chunks.
  static func facts(_ f: URL) throws -> (bytes: Int, sha256: String) {
    let h = try FileHandle(forReadingFrom: f)
    defer { try? h.close() }
    var hasher = SHA256()
    var n = 0
    while let data = try h.read(upToCount: chunk), !data.isEmpty { hasher.update(data: data); n += data.count }
    return (n, "sha256:" + hasher.finalize().map { String(format: "%02x", $0) }.joined())
  }

  /// An opaque name for the saved copy: QANDEEL and eight random hex digits (nothing of the Replay, its date or its people).
  static func opaqueName() -> String {
    "QANDEEL_" + (0..<4).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined() + ".mp4"
  }
}

/// PUBLISH: the working copy streamed from its file as the upload's one PUT (`video/mp4`, its exact length), progress
/// reported, the (bounded) JSON body returned. `cancel()` (the user, a live call) stops it at once.
final class ReplayUpload: NSObject, URLSessionDataDelegate, URLSessionTaskDelegate {
  private var session: URLSession!
  private var task: URLSessionUploadTask?
  private var body = Data()
  private let lock = NSLock()
  private var done: ((Int, String) -> Void)?
  private let progress: (Int64, Int64) -> Void

  init(progress: @escaping (Int64, Int64) -> Void) {
    self.progress = progress
    super.init()
    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 60
    config.urlCache = nil
    session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
  }

  func start(url: String, headers: [String: String], file: URL, done: @escaping (Int, String) -> Void) {
    guard AudioFetch.allowed(url), let u = URL(string: url) else { done(0, ""); return }
    var request = URLRequest(url: u)
    request.httpMethod = "PUT"
    for (k, v) in headers { request.setValue(v, forHTTPHeaderField: k) }
    request.setValue("video/mp4", forHTTPHeaderField: "Content-Type")
    lock.lock(); self.done = done; lock.unlock()
    let t = session.uploadTask(with: request, fromFile: file)
    task = t
    t.resume()
  }

  func cancel() { task?.cancel() }

  private func finish(_ status: Int, _ text: String) {
    lock.lock(); let d = done; done = nil; lock.unlock()
    d?(status, text)
    session.finishTasksAndInvalidate()
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
    completionHandler(nil) // never follow a redirect
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didSendBodyData bytesSent: Int64, totalBytesSent: Int64, totalBytesExpectedToSend: Int64) {
    progress(totalBytesSent, totalBytesExpectedToSend)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    lock.lock(); if body.count + data.count <= ReplayDelivery.bodyMax { body.append(data) }; lock.unlock()
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    let status = (task.response as? HTTPURLResponse)?.statusCode ?? 0
    lock.lock(); let text = String(decoding: body, as: UTF8.self); lock.unlock()
    finish(error == nil ? status : 0, error == nil ? text : "")
  }
}
