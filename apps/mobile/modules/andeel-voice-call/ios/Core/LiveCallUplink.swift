import Foundation

/// R3 WP1 (QAN-BL-VOICE-24) — everything the phone sends on a live call, in one ordered log, beside the capture thread. The
/// rules are `live-call-uplink.ts`'s and `LiveCallUplink.kt`'s, case for case (`LiveCallUplinkTests`). Pure: the socket is a
/// `Wire`, time is passed in. Any thread may call any method; one lock orders them, and the wire only ever queues, so the
/// capture thread waits for no network and no JavaScript.
///
/// What bounds it: the microphone goes out while the engine runs AND the app's logic is alive. If JavaScript has said nothing
/// for `ownerBoundMs` (or `silenceMs` once no engine runs), the link is closed here: an app that will never come back holds
/// neither the call nor the person's voice open. The packets live in memory only; nothing is logged or stored.
protocol LiveCallWire: AnyObject {
  func text(_ value: String)
  func binary(_ frame: Data)
  func abandon()
}

final class LiveCallUplink {
  struct Resent: Equatable { let controls: Int; let audio: Int }

  private enum Item {
    case audio(seq: UInt32, captureMs: Int64, packet: [UInt8])
    case control(msgId: Int64, text: String, ownAckOnly: Bool, playoutOf: Int64?)
  }

  static let packetMs: Int64 = 20
  static let resendBufferMs: Int64 = 2000
  static let heartbeatMs: Int64 = 1000
  static let tickMs: Int64 = 250
  /// The server's `silenceTimeoutMs`, unchanged.
  static let silenceMs: Int64 = 3000
  /// The server's reconnect grace: past it the call could not be taken up again anyway.
  static let ownerBoundMs: Int64 = 30_000

  private let lock = NSLock()
  private var log: [Item] = []
  private var wire: LiveCallWire?
  private var epoch: UInt32?
  private var nextSeq: UInt32 = 0
  private var newestCaptureMs: Int64 = -LiveCallUplink.packetMs
  private var muted = false
  /// Holds the engine began whose MUTE the client has not written yet: each keeps the gate closed by itself.
  private var openHolds = 0
  private var engineRunning = false
  private var over = false
  private var heartbeating = false
  private var heartbeatN: UInt32 = 0
  private var nextHeartbeatAt: Int64 = 0
  private var aliveAt: Int64 = 0
  private var audioSent: Int64 = 0
  private var audioBuffered: Int64 = 0

  private func locked<T>(_ body: () -> T) -> T {
    lock.lock()
    defer { lock.unlock() }
    return body()
  }

  /// The socket opened. Nothing but `raw` goes out until `resume`.
  func attach(_ to: LiveCallWire, nowMs: Int64) {
    locked {
      guard !over else { return }
      wire = to
      epoch = nil
      heartbeating = false
      aliveAt = nowMs
    }
  }

  /// The socket `from` is gone (a later one is untouched).
  func detach(_ from: LiveCallWire) {
    locked { if wire === from { drop() } }
  }

  func audio(captureMs: Int64, packet: [UInt8]) {
    locked {
      guard !over, !muted, openHolds == 0, captureMs % Self.packetMs == 0 else { return }
      let seq = nextSeq
      nextSeq &+= 1
      newestCaptureMs = captureMs
      log.append(.audio(seq: seq, captureMs: captureMs, packet: packet))
      let oldest = newestCaptureMs - Self.resendBufferMs + Self.packetMs
      log.removeAll { if case .audio(_, let at, _) = $0 { return at < oldest } else { return false } }
      if epoch != nil { send(seq, captureMs, packet) } else { audioBuffered += 1 }
    }
  }

  func control(msgId: Int64, text: String, ownAckOnly: Bool, playoutOf: Int64?) {
    locked {
      guard !over else { return }
      if let reply = playoutOf {
        log.removeAll { if case .control(_, _, _, let of) = $0 { return of == reply } else { return false } }
      }
      log.append(.control(msgId: msgId, text: text, ownAckOnly: ownAckOnly, playoutOf: playoutOf))
      if epoch != nil { wire?.text(text) }
    }
  }

  func settle(_ msgId: Int64) {
    locked {
      if let index = log.firstIndex(where: { if case .control(let id, _, _, _) = $0 { return id == msgId } else { return false } }) {
        log.remove(at: index)
      }
    }
  }

  func raw(_ text: String) {
    locked { if !over { wire?.text(text) } }
  }

  /// A fresh connection's STATE: what the server applied leaves the log, what it lacks goes out in the original order.
  func resume(epoch: UInt32, lastMsgId: Int64, resuming: Bool, fromCaptureMs: Int64?) -> Resent {
    locked {
      guard !over, wire != nil else { return Resent(controls: 0, audio: 0) }
      self.epoch = epoch
      if resuming {
        log.removeAll { if case .control(let id, _, let own, _) = $0 { return !own && id <= lastMsgId } else { return false } }
      }
      var controls = 0
      var audio = 0
      for item in log {
        switch item {
        case .control(_, let text, _, _):
          wire?.text(text)
          controls += 1
        case .audio(let seq, let captureMs, let packet):
          guard let from = fromCaptureMs, captureMs >= from else { continue }
          send(seq, captureMs, packet)
          audio += 1
        }
      }
      return Resent(controls: controls, audio: audio)
    }
  }

  func nextCaptureMs() -> Int64 { locked { newestCaptureMs + Self.packetMs } }
  func setMuted(_ value: Bool) { locked { muted = value } }

  /// The engine released the microphone for another call: its clock will jump, so nothing passes until that is bracketed.
  func held() { locked { openHolds += 1 } }
  func holdBracketed() { locked { if openHolds > 0 { openHolds -= 1 } } }
  func engine(running: Bool) { locked { engineRunning = running } }

  func startHeartbeat(nowMs: Int64) {
    locked {
      guard !over, wire != nil else { return }
      heartbeating = true
      nextHeartbeatAt = nowMs + Self.heartbeatMs
      aliveAt = nowMs
    }
  }

  func alive(nowMs: Int64) { locked { aliveAt = nowMs } }

  /// Every `tickMs` or so: the HEARTBEAT, and the bound on an app that no longer answers.
  func tick(nowMs: Int64) {
    locked {
      guard let current = wire else { return }
      if nowMs - aliveAt >= (engineRunning ? Self.ownerBoundMs : Self.silenceMs) {
        drop()
        current.abandon()
        return
      }
      guard heartbeating, nowMs >= nextHeartbeatAt else { return }
      current.text("{\"type\":\"HEARTBEAT\",\"n\":\(heartbeatN)}")
      heartbeatN &+= 1
      nextHeartbeatAt = max(nextHeartbeatAt + Self.heartbeatMs, nowMs + Self.heartbeatMs / 2)
    }
  }

  func counters() -> (audioSent: Int64, audioBuffered: Int64) { locked { (audioSent, audioBuffered) } }

  /// The call is over: nothing is kept and nothing more goes out, whatever the engine still produces.
  func clear() {
    locked {
      over = true
      drop()
      log.removeAll()
    }
  }

  private func drop() {
    wire = nil
    epoch = nil
    heartbeating = false
  }

  private func send(_ seq: UInt32, _ captureMs: Int64, _ packet: [UInt8]) {
    guard let to = wire, let epoch else { return }
    to.binary(Self.frame(epoch: epoch, seq: seq, captureMs: UInt32(truncatingIfNeeded: captureMs), packet: packet))
    audioSent += 1
  }

  /// AUDIO (kind 0x01, version 1): epoch, seq, captureMs, reserved 0, big-endian, then one Opus packet.
  static func frame(epoch: UInt32, seq: UInt32, captureMs: UInt32, packet: [UInt8]) -> Data {
    var out = Data([1, 1, 0, 0])
    out.reserveCapacity(20 + packet.count)
    for value in [epoch, seq, captureMs, 0] {
      out.append(contentsOf: [UInt8(truncatingIfNeeded: value >> 24), UInt8(truncatingIfNeeded: value >> 16), UInt8(truncatingIfNeeded: value >> 8), UInt8(truncatingIfNeeded: value)])
    }
    out.append(contentsOf: packet)
    return out
  }
}
