import XCTest
@testable import AndeelCallCore

/// R3 WP1 — the native uplink against `live-call-uplink.ts`, case for case with `LiveCallUplinkTest.kt`.
final class LiveCallUplinkTests: XCTestCase {
  private final class Recorder: LiveCallWire {
    private let lock = NSLock()
    private var entries: [String] = []
    private(set) var abandoned = 0
    var sent: [String] { lock.lock(); defer { lock.unlock() }; return entries }
    private func add(_ value: String) { lock.lock(); entries.append(value); lock.unlock() }
    func text(_ value: String) { add(value) }
    func binary(_ frame: Data) {
      let bytes = [UInt8](frame)
      func u32(_ at: Int) -> UInt32 { bytes[at..<(at + 4)].reduce(0) { $0 << 8 | UInt32($1) } }
      add("e\(u32(4)):A\(u32(8))@\(u32(12))")
    }
    func abandon() { abandoned += 1 }
  }

  private let packet: [UInt8] = [0x48, 7]

  private func speak(_ uplink: LiveCallUplink, _ from: Int64, _ to: Int64) {
    for ms in stride(from: from, through: to, by: 20) { uplink.audio(captureMs: ms, packet: packet) }
  }

  private func live() -> (LiveCallUplink, Recorder) {
    let uplink = LiveCallUplink()
    let wire = Recorder()
    uplink.attach(wire, nowMs: 0)
    _ = uplink.resume(epoch: 1, lastMsgId: 0, resuming: false, fromCaptureMs: 0)
    return (uplink, wire)
  }

  func testTheFrameIsTheFrozenProtocolsOwn() {
    XCTAssertEqual([UInt8](LiveCallUplink.frame(epoch: 2, seq: 256, captureMs: 5120, packet: packet)),
                   [1, 1, 0, 0, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0x14, 0, 0, 0, 0, 0, 0x48, 7])
  }

  func testPacketsAreNumberedAndOnlyALiveConnectionCarriesThem() {
    let uplink = LiveCallUplink()
    let wire = Recorder()
    speak(uplink, 0, 20)
    uplink.attach(wire, nowMs: 0)
    uplink.raw("HELLO")
    speak(uplink, 40, 40)
    XCTAssertEqual(wire.sent, ["HELLO"])
    _ = uplink.resume(epoch: 3, lastMsgId: 0, resuming: false, fromCaptureMs: 0)
    speak(uplink, 60, 60)
    XCTAssertEqual(wire.sent, ["HELLO", "e3:A0@0", "e3:A1@20", "e3:A2@40", "e3:A3@60"])
    XCTAssertEqual(uplink.counters().audioSent, 4)
    XCTAssertEqual(uplink.counters().audioBuffered, 3)
  }

  func testAMuteStandsBetweenThePacketsItSeparatesAndSpendsNoSeq() {
    let (uplink, wire) = live()
    speak(uplink, 0, 20)
    uplink.setMuted(true)
    XCTAssertEqual(uplink.nextCaptureMs(), 40)
    uplink.control(msgId: 1, text: "MUTE", ownAckOnly: false, playoutOf: nil)
    speak(uplink, 40, 60)
    uplink.control(msgId: 2, text: "UNMUTE", ownAckOnly: false, playoutOf: nil)
    uplink.setMuted(false)
    speak(uplink, 80, 80)
    XCTAssertEqual(wire.sent, ["e1:A0@0", "e1:A1@20", "MUTE", "UNMUTE", "e1:A2@80"])
  }

  func testAHoldClosesTheGateByItselfUntilItsMuteIsWritten() {
    let (uplink, wire) = live()
    speak(uplink, 0, 0)
    uplink.held()
    speak(uplink, 5000, 5020)
    XCTAssertEqual(wire.sent, ["e1:A0@0"])
    uplink.setMuted(true)
    uplink.control(msgId: 1, text: "MUTE", ownAckOnly: false, playoutOf: nil)
    uplink.holdBracketed()
    uplink.held()
    uplink.control(msgId: 2, text: "UNMUTE", ownAckOnly: false, playoutOf: nil)
    uplink.setMuted(false)
    speak(uplink, 5040, 5040)
    XCTAssertEqual(wire.sent, ["e1:A0@0", "MUTE", "UNMUTE"])
    uplink.setMuted(true)
    uplink.control(msgId: 3, text: "MUTE2", ownAckOnly: false, playoutOf: nil)
    uplink.holdBracketed()
    uplink.control(msgId: 4, text: "UNMUTE2", ownAckOnly: false, playoutOf: nil)
    uplink.setMuted(false)
    speak(uplink, 9000, 9000)
    XCTAssertEqual(wire.sent, ["e1:A0@0", "MUTE", "UNMUTE", "MUTE2", "UNMUTE2", "e1:A1@9000"])
  }

  func testAResumeSettlesWhatWasAppliedAndResendsTheRestInOrderOnce() {
    let (uplink, first) = live()
    speak(uplink, 0, 180)
    uplink.control(msgId: 1, text: "P1", ownAckOnly: false, playoutOf: 1)
    uplink.control(msgId: 2, text: "T2", ownAckOnly: true, playoutOf: nil)
    uplink.control(msgId: 3, text: "END", ownAckOnly: false, playoutOf: nil)
    uplink.settle(3)
    uplink.detach(first)
    speak(uplink, 200, 220)
    let second = Recorder()
    uplink.attach(second, nowMs: 0)
    uplink.raw("HELLO")
    XCTAssertEqual(uplink.resume(epoch: 2, lastMsgId: 9, resuming: true, fromCaptureMs: 140), LiveCallUplink.Resent(controls: 1, audio: 5))
    XCTAssertEqual(second.sent, ["HELLO", "e2:A7@140", "e2:A8@160", "e2:A9@180", "T2", "e2:A10@200", "e2:A11@220"])
    XCTAssertEqual(first.sent.count, 13)
  }

  func testOnlyTheNewestPlayoutOfOneReplyStays() {
    let uplink = LiveCallUplink()
    for i in Int64(1)...5 { uplink.control(msgId: i, text: "P\(i)", ownAckOnly: false, playoutOf: 7) }
    uplink.control(msgId: 6, text: "Q6", ownAckOnly: false, playoutOf: 8)
    let wire = Recorder()
    uplink.attach(wire, nowMs: 0)
    _ = uplink.resume(epoch: 1, lastMsgId: 0, resuming: true, fromCaptureMs: nil)
    XCTAssertEqual(wire.sent, ["P5", "Q6"])
  }

  func testTwoSecondsOfAudioAreKept() {
    let uplink = LiveCallUplink()
    speak(uplink, 0, 5000)
    let wire = Recorder()
    uplink.attach(wire, nowMs: 0)
    XCTAssertEqual(uplink.resume(epoch: 1, lastMsgId: 0, resuming: true, fromCaptureMs: 0).audio, 100)
    XCTAssertEqual(wire.sent.first, "e1:A151@3020")
  }

  func testTheHeartbeatNeedsNoJavaScriptAndTheOwnerBoundEndsIt() {
    let (uplink, wire) = live()
    uplink.engine(running: true)
    uplink.startHeartbeat(nowMs: 0)
    for t in stride(from: Int64(250), through: 29_750, by: 250) { uplink.tick(nowMs: t) }
    XCTAssertEqual(wire.sent.count, 29)
    XCTAssertEqual(wire.sent.first, "{\"type\":\"HEARTBEAT\",\"n\":0}")
    XCTAssertEqual(wire.abandoned, 0)
    uplink.tick(nowMs: 30_000)
    XCTAssertEqual(wire.abandoned, 1)
    speak(uplink, 0, 0)
    uplink.tick(nowMs: 31_000)
    XCTAssertEqual(wire.sent.count, 29, "nothing goes out after it")
  }

  func testWithoutAnEngineASilentAppHoldsTheCallNoLongerThanBefore() {
    let (uplink, wire) = live()
    uplink.engine(running: true)
    uplink.startHeartbeat(nowMs: 0)
    uplink.engine(running: false)
    uplink.tick(nowMs: 2_900)
    XCTAssertEqual(wire.abandoned, 0)
    uplink.tick(nowMs: 3_000)
    XCTAssertEqual(wire.abandoned, 1)
  }

  func testNothingLeavesAfterTheCallIsOver() {
    let (uplink, wire) = live()
    uplink.clear()
    speak(uplink, 0, 100)
    uplink.control(msgId: 1, text: "END", ownAckOnly: false, playoutOf: nil)
    uplink.raw("x")
    uplink.tick(nowMs: 60_000)
    uplink.attach(Recorder(), nowMs: 0)
    XCTAssertTrue(wire.sent.isEmpty)
  }

  func testALateCloseOfAnOlderSocketLeavesTheNewOne() {
    let (uplink, first) = live()
    let second = Recorder()
    uplink.attach(second, nowMs: 0)
    _ = uplink.resume(epoch: 2, lastMsgId: 0, resuming: true, fromCaptureMs: nil)
    uplink.detach(first)
    speak(uplink, 0, 0)
    XCTAssertEqual(second.sent, ["e2:A0@0"])
  }
}
