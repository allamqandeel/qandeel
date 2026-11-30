import Foundation

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — fetches the server's video-grade audio parts into the export folder, natively: the same
/// rules as Android's `AudioFetch.kt`.
///
/// Each part goes to `audio-NNN.m4a.partial` and becomes `audio-NNN.m4a` only once complete, and only while the fetch is
/// still the current one: a cancel (the module's `discard`) cancels the task and makes `isCurrent` false, so a fetch the
/// user or a live call stopped never leaves a file. The bytes stream straight into the export folder (never the system's
/// download cache); the session is ephemeral (no cookie, no URL cache), never follows a redirect, and the URL, its headers
/// and the bytes are never logged.
enum AudioFetch {
  enum Refusal: Error, Equatable { case badPart, notAllowed, cancelled, http(Int), notPlaced }

  /// CP-β.3: the server's audio comes in parts (0206 D, at most 20 minutes each), each its own file. The name has no
  /// upper bound (CP-γ, the PO): past 999 it only grows a digit, so the count of parts never limits a Replay's duration.
  static func nameOf(_ part: Int) throws -> String {
    guard part >= 0 else { throw Refusal.badPart }
    return String(format: "audio-%03d.m4a", part)
  }

  /// Android's connect bound; URLSession has no separate connect timeout, so the read bound below also covers the connect.
  static let connectS: TimeInterval = 15
  static let readS: TimeInterval = 30

  /// Only https, or plain http to this device's own loopback (the proof's evidence server).
  static func allowed(_ url: String) -> Bool {
    guard let u = URLComponents(string: url), u.user == nil, u.password == nil, let host = u.host, !host.isEmpty, let scheme = u.scheme?.lowercased() else { return false }
    switch scheme {
    case "https": return true
    case "http": return host == "127.0.0.1" || host == "localhost" || host == "[::1]" || host == "::1"
    default: return false
    }
  }

  /// One piece of the body into the `.partial`, only while the fetch is current.
  static func append(_ data: Data, to handle: FileHandle, isCurrent: () -> Bool) throws {
    guard isCurrent() else { throw Refusal.cancelled }
    try handle.write(contentsOf: data)
  }
}

/// One fetch: a data task whose body is appended to the `.partial` as it arrives. `fetch` blocks its caller (the module's
/// own fetch queue, never the JS thread) until the task ends.
final class AudioDownload: NSObject, URLSessionDataDelegate {
  private let isCurrent: () -> Bool
  private let handle: FileHandle
  private let finished = DispatchSemaphore(value: 0)
  private let state = NSLock()
  private var failure: Error?
  private var task: URLSessionTask?

  private init(handle: FileHandle, isCurrent: @escaping () -> Bool) {
    self.handle = handle
    self.isCurrent = isCurrent
  }

  /// Downloads `url` into `dir/name`; returns the finished file. `opened` receives the download (so a cancel can stop it);
  /// `isCurrent` is asked before the rename, under `lock`, the same lock the cancel's sweep takes.
  static func fetch(url: String, headers: [String: String], dir: URL, name: String, lock: NSLock,
                    opened: (AudioDownload) -> Void, isCurrent: @escaping () -> Bool) throws -> URL {
    guard AudioFetch.allowed(url), let target = URL(string: url) else { throw AudioFetch.Refusal.notAllowed }
    let fm = FileManager.default
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    let partial = dir.appendingPathComponent("\(name).partial")
    let done = dir.appendingPathComponent(name)
    try? fm.removeItem(at: partial)
    guard fm.createFile(atPath: partial.path, contents: nil) else { throw AudioFetch.Refusal.notPlaced }
    let handle: FileHandle
    do { handle = try FileHandle(forWritingTo: partial) } catch { try? fm.removeItem(at: partial); throw error }
    let download = AudioDownload(handle: handle, isCurrent: isCurrent)
    let config = URLSessionConfiguration.ephemeral
    config.urlCache = nil
    config.httpCookieStorage = nil
    config.requestCachePolicy = .reloadIgnoringLocalCacheData
    config.timeoutIntervalForRequest = AudioFetch.readS
    let queue = OperationQueue()
    queue.maxConcurrentOperationCount = 1
    let session = URLSession(configuration: config, delegate: download, delegateQueue: queue)
    defer { session.invalidateAndCancel() }
    var request = URLRequest(url: target, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: AudioFetch.readS)
    request.httpMethod = "GET"
    for (k, v) in headers { request.setValue(v, forHTTPHeaderField: k) }
    let task = session.dataTask(with: request)
    download.state.lock(); download.task = task; download.state.unlock()
    do {
      opened(download)
      guard isCurrent() else { throw AudioFetch.Refusal.cancelled }
      task.resume()
      download.finished.wait()
      try handle.synchronize()
      try handle.close()
      download.state.lock(); let failure = download.failure; download.state.unlock()
      if let failure { throw failure }
      lock.lock()
      defer { lock.unlock() }
      guard isCurrent() else { throw AudioFetch.Refusal.cancelled }
      try? fm.removeItem(at: done)
      do { try fm.moveItem(at: partial, to: done) } catch { throw AudioFetch.Refusal.notPlaced }
      return done
    } catch {
      try? handle.close()
      try? fm.removeItem(at: partial)
      throw error
    }
  }

  /// Stops the fetch at once: the task is cancelled and its file is never placed (the caller sweeps).
  func cancel() {
    state.lock(); let t = task; state.unlock()
    t?.cancel()
  }

  private func fail(_ error: Error) {
    state.lock(); if failure == nil { failure = error }; state.unlock()
  }

  // A redirect is never followed (it could leave https): the 3xx itself is the answer, and it is not 200.
  func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
    completionHandler(nil)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                  completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
    let code = (response as? HTTPURLResponse)?.statusCode ?? 0
    if code != 200 { fail(AudioFetch.Refusal.http(code)); completionHandler(.cancel); return }
    completionHandler(.allow)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    do { try AudioFetch.append(data, to: handle, isCurrent: isCurrent) } catch { fail(error); dataTask.cancel() }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    if let error { fail(isCurrent() ? error : AudioFetch.Refusal.cancelled) }
    else if !isCurrent() { fail(AudioFetch.Refusal.cancelled) }
    else if (task.response as? HTTPURLResponse)?.statusCode != 200 { fail(AudioFetch.Refusal.http((task.response as? HTTPURLResponse)?.statusCode ?? 0)) }
    finished.signal()
  }
}
