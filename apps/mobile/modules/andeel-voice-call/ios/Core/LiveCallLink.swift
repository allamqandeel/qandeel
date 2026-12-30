import Foundation

/// R3 WP1 (QAN-BL-VOICE-24) — one live call's socket, native: `URLSessionWebSocketTask` under the call's `LiveCallUplink` (the
/// Android twin is `LiveCallLink.kt`). One link per call; JavaScript opens each connection (URL, subprotocols and headers are
/// its decision) and reads what arrives; only the uplink writes. The header with the bearer is never logged or kept.
protocol LiveCallLinkEvents: AnyObject {
  func linkOpened(_ id: Int64, protocolName: String?)
  func linkText(_ id: Int64, _ text: String)
  func linkBinary(_ id: Int64, _ bytes: Data)
  func linkClosed(_ id: Int64, code: Int)
}

final class LiveCallLink: NSObject, URLSessionWebSocketDelegate {
  let uplink = LiveCallUplink()
  /// RFC 6455: closed without a close frame.
  private static let abnormal = 1006
  private static let connectTimeoutMs = 10_000

  private weak var events: LiveCallLinkEvents?
  private let queue = DispatchQueue(label: "andeel.live-call.link")
  private lazy var session: URLSession = {
    let configuration = URLSessionConfiguration.ephemeral
    // A muted, quiet call may bring nothing for minutes. The call has its own liveness (HEARTBEAT, the server's bounds).
    configuration.timeoutIntervalForRequest = 24 * 3600
    configuration.timeoutIntervalForResource = 24 * 3600
    configuration.httpShouldSetCookies = false
    let delegateQueue = OperationQueue()
    delegateQueue.maxConcurrentOperationCount = 1
    delegateQueue.underlyingQueue = queue
    return URLSession(configuration: configuration, delegate: self, delegateQueue: delegateQueue)
  }()
  private var ticker: DispatchSourceTimer?
  /// Only on `queue`.
  private var current: Connection?
  private var disposed = false

  init(events: LiveCallLinkEvents) {
    self.events = events
    super.init()
    let timer = DispatchSource.makeTimerSource(queue: queue)
    timer.schedule(deadline: .now() + .milliseconds(Int(LiveCallUplink.tickMs)), repeating: .milliseconds(Int(LiveCallUplink.tickMs)))
    timer.setEventHandler { [weak self] in self?.uplink.tick(nowMs: Self.nowMs()) }
    timer.resume()
    ticker = timer
  }

  static func nowMs() -> Int64 { Int64(DispatchTime.now().uptimeNanoseconds / 1_000_000) }

  func open(id: Int64, url: String, protocols: [String], headers: [String: String]) {
    queue.async { [self] in
      guard !disposed else { return }
      current?.task.cancel()
      guard let target = URL(string: url) else {
        events?.linkClosed(id, code: Self.abnormal)
        return
      }
      var request = URLRequest(url: target)
      headers.forEach { request.setValue($0.value, forHTTPHeaderField: $0.key) }
      request.setValue(protocols.joined(separator: ", "), forHTTPHeaderField: "Sec-WebSocket-Protocol")
      let connection = Connection(id: id, task: session.webSocketTask(with: request))
      current = connection
      connection.task.resume()
      queue.asyncAfter(deadline: .now() + .milliseconds(Self.connectTimeoutMs)) { [weak self, weak connection] in
        guard let self, let connection, !connection.opened, !connection.done else { return }
        connection.task.cancel()
        self.finish(connection, code: Self.abnormal)
      }
    }
  }

  func close(id: Int64, code: Int, reason: String) {
    queue.async { [self] in
      guard let connection = current, connection.id == id else { return }
      connection.task.cancel(with: URLSessionWebSocketTask.CloseCode(rawValue: code) ?? .normalClosure, reason: reason.data(using: .utf8))
      finish(connection, code: code)
    }
  }

  /// The call is over. The socket's own close (if JavaScript sent one) still goes out; nothing else does.
  func dispose() {
    uplink.clear()
    queue.async { [self] in
      guard !disposed else { return }
      disposed = true
      ticker?.cancel()
      ticker = nil
      if let connection = current, !connection.done { connection.task.cancel(with: .normalClosure, reason: nil) }
      current = nil
      session.finishTasksAndInvalidate()
    }
  }

  // ------------------------------------------------------------------ URLSession (on `queue`)

  func urlSession(_: URLSession, webSocketTask: URLSessionWebSocketTask, didOpenWithProtocol name: String?) {
    guard let connection = current, connection.task === webSocketTask, !connection.done else { return }
    connection.opened = true
    uplink.attach(connection, nowMs: Self.nowMs())
    receive(connection)
    events?.linkOpened(connection.id, protocolName: name)
  }

  func urlSession(_: URLSession, webSocketTask: URLSessionWebSocketTask, didCloseWith closeCode: URLSessionWebSocketTask.CloseCode, reason _: Data?) {
    guard let connection = current, connection.task === webSocketTask else { return }
    finish(connection, code: closeCode.rawValue)
  }

  func urlSession(_: URLSession, task: URLSessionTask, didCompleteWithError _: Error?) {
    guard let connection = current, connection.task === task else { return }
    // The server's close code, when its frame was read before the connection ended.
    let code = connection.task.closeCode.rawValue
    finish(connection, code: code > 0 ? code : Self.abnormal)
  }

  private func receive(_ connection: Connection) {
    connection.task.receive { [weak self, weak connection] result in
      self?.queue.async {
        guard let self, let connection, !connection.done else { return }
        switch result {
        case .success(.string(let text)): self.events?.linkText(connection.id, text)
        case .success(.data(let bytes)): self.events?.linkBinary(connection.id, bytes)
        case .success: break
        case .failure: return // `didCloseWith` or `didCompleteWithError` says how it ended
        }
        self.receive(connection)
      }
    }
  }

  private func finish(_ connection: Connection, code: Int) {
    guard !connection.done else { return }
    connection.done = true
    uplink.detach(connection)
    if current === connection { current = nil }
    events?.linkClosed(connection.id, code: code)
  }

  private final class Connection: LiveCallWire {
    let id: Int64
    let task: URLSessionWebSocketTask
    /// Only on the link's queue.
    var opened = false
    var done = false

    init(id: Int64, task: URLSessionWebSocketTask) {
      self.id = id
      self.task = task
    }

    // `send` queues and returns, in the order of the calls; a failure arrives as the task's end.
    func text(_ value: String) { task.send(.string(value)) { _ in } }
    func binary(_ frame: Data) { task.send(.data(frame)) { _ in } }
    func abandon() { task.cancel() }
  }
}
