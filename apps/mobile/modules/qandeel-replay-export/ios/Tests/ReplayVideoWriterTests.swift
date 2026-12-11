import AVFoundation
import CoreMedia
import XCTest
@testable import QandeelReplayExportCore

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — the writer end to end with the real VideoToolbox and AVAssetWriter, on the macOS host
/// (`swift test`) and on the iOS simulator (`xcodebuild test`). A runner or a simulator may have no HARDWARE H.264
/// encoder, so these tests alone set `hardwareOnly: false` (the module never does): every other rule is the app's.
///
/// Proven here: two server parts (`part-0.m4a`, `part-1.m4a`: the server's own encoder flags, a cut at 1024 ms) muxed
/// without re-encode — every kept unit is the source unit byte for byte, in order, part 0's priming carried as the pre-roll with its trim stated and every unit its AAC pre-roll (the edit at 1024, CP-γ), part 1's priming and lead dropped (1 + 4),
/// the tail unit dropped (1), each part placed at its start; Main@4.0; faststart; every frame put in came out; the parts
/// deleted once muxed; and a cancel, the heat and the refusals leave no file. NOT proven here: a hardware encoder, a
/// device's speed, memory and heat, and the audible sync on a phone (CP-γ; a device is NOT TESTED until authorised).
final class ReplayVideoWriterTests: XCTestCase {
  private let width = 720, height = 1280, fps = 30
  private var root: URL!

  /// CP-γ (CI, both rounds): the simulator's first encoder session in a fresh test process starts slowly. Only the first
  /// writer test stalled (15 s and more); the later ones, and the same test on the macOS host (~1 s), did not. So one
  /// warm-up encode runs once per process, and each test measures its own rule, not the simulator's start. The writer's
  /// STALL bound and its hardware rule are unchanged, and the warm-up's time and outcome are logged as evidence.
  private static var warmed = false
  override class func setUp() {
    super.setUp()
    guard !warmed else { return }
    warmed = true
    let began = Date()
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("qandeel-replay-writer-warmup-\(UUID().uuidString)", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    var outcome = "not started"
    do {
      _ = try ReplayExportFiles.ensure(dir)
      var options = ReplayVideoWriter.Options(width: 720, height: 1280, fps: 30, bitrateCeiling: 8_000_000, iframeSec: 10, audio: [])
      options.hardwareOnly = false
      let w = try ReplayVideoWriter(out: try ReplayExportFiles.output(dir, id: "warmup"), options: options, thermal: { 0 }, onStop: { _ in })
      let px = [UInt8](repeating: 128, count: 720 * 1280 * 4)
      try px.withUnsafeBytes { try w.frameRgba($0.baseAddress!, byteLength: $0.count, ptsUs: 0) }
      let r = w.finish()
      outcome = (r["ok"] as? Bool) == true ? "ok" : "not ok: \(String(describing: r["error"] ?? nil))"
      w.cancel()
    } catch { outcome = "refused: \(error)" }
    print("CP-γ encoder warm-up: \(String(format: "%.1f", Date().timeIntervalSince(began))) s, \(outcome)")
  }

  override func setUpWithError() throws {
    root = FileManager.default.temporaryDirectory.appendingPathComponent("qandeel-replay-writer-test-\(UUID().uuidString)", isDirectory: true)
    _ = try ReplayExportFiles.ensure(root)
  }

  override func tearDownWithError() throws {
    try? FileManager.default.removeItem(at: root)
  }

  private func place(_ name: String, as target: String) throws -> URL {
    let dst = ReplayExportFiles.dir(root).appendingPathComponent(target)
    try Data(ReplayExportRulesTests.fixture(name)).write(to: dst)
    return try ReplayExportFiles.inside(root, path: dst.path)
  }

  private func writer(_ audio: [ReplayVideoWriter.AudioPart], stops: @escaping (String) -> Void = { _ in }) throws -> ReplayVideoWriter {
    var options = ReplayVideoWriter.Options(width: width, height: height, fps: fps, bitrateCeiling: 8_000_000, iframeSec: 10, audio: audio)
    options.hardwareOnly = false
    return try ReplayVideoWriter(out: try ReplayExportFiles.output(root, id: "test-1"), options: options, thermal: { 0 }, onStop: stops)
  }

  private func ready(_ w: ReplayVideoWriter, _ note: String = "") -> String? {
    let done = DispatchSemaphore(value: 0)
    var reason: String?
    w.whenFree { reason = $0; done.signal() }
    XCTAssertEqual(done.wait(timeout: .now() + 10), .success, "a slot frees within the bound \(note)")
    return reason
  }

  private func frame(_ k: Int) -> [UInt8] {
    var px = [UInt8](repeating: 255, count: width * height * 4)
    for i in stride(from: 0, to: px.count, by: 4) { px[i] = UInt8(k * 4 & 0xff); px[i + 1] = UInt8((i / 2880) & 0xff); px[i + 2] = 90 }
    return px
  }

  private func pts(_ k: Int) -> Int64 { Int64((Double(k) * 1_000_000 / Double(fps)).rounded()) }

  private func filesLeft() -> [String] { (try? FileManager.default.contentsOfDirectory(atPath: ReplayExportFiles.dir(root).path)) ?? ["?"] }

  /// RECOVERY-01 Task 11 (first physical iPhone export, stopped near its end twice): the video outlasts the audio by many
  /// seconds. The writer must not hold the video input back for an audio track that has nothing more to give.
  func testAVideoThatOutlastsItsAudioByManySecondsStillFinishesWithEveryFrame() throws {
    let a = try place("part-0", as: "audio-000.m4a")
    var stops: [String] = []
    let w = try writer([.init(file: a, startUs: 0)], stops: { stops.append($0) })
    // 4 s at 30 fps over a 1024 ms part. Without the correction the macOS host stopped at frame 79 ("ENCODER": the video
    // input never became ready again, about 1.6 s past the audio's end) - CI run 48812774266; with it, run 48812768717.
    let frames = 120
    let began = Date()
    for k in 0..<frames {
      let free = ready(w, "frame \(k) of \(frames), \(String(format: "%.1f", Date().timeIntervalSince(began))) s in")
      XCTAssertNil(free, "the export was stopped at frame \(k): \(free ?? "") \(stops)")
      if free != nil { return }
      if k % 3 == 2 { try w.repeatFrame(pts(k)) }
      else { try frame(k).withUnsafeBytes { try w.frameRgba($0.baseAddress!, byteLength: $0.count, ptsUs: pts(k)) } }
    }
    let r = w.finish()
    XCTAssertEqual(r["ok"] as? Bool, true, "finish: \(String(describing: r["error"] ?? nil)) \(stops)")
    XCTAssertEqual(r["framesIn"] as? Int, frames)
    XCTAssertEqual(r["framesOut"] as? Int, frames, "every frame put in came out")
    XCTAssertEqual(r["audioParts"] as? Int, 1)
    XCTAssertGreaterThan(r["audioUnits"] as? Int ?? 0, 40, "the part's units were muxed")
    XCTAssertEqual(stops, [], "nothing stopped the export")
    _ = try w.commit()
  }

  func testTwoServerPartsAreMuxedUnitForUnitWithoutReencodeAtTheirStartsAndEveryFrameCameOut() throws {
    let a = try place("part-0", as: "audio-000.m4a")
    let b = try place("part-1", as: "audio-001.m4a")
    let w = try writer([.init(file: a, startUs: 0), .init(file: b, startUs: 1_024_000)])
    let frames = 62 // 2048 ms at 30 fps (the last frame at 2033 ms)
    let began = Date()
    for k in 0..<frames {
      // CP-γ: on a timeout, which frame and how long since the start (the simulator's encoder speed is evidence, not a guess).
      XCTAssertNil(ready(w, "frame \(k) of \(frames), \(String(format: "%.1f", Date().timeIntervalSince(began))) s in"))
      if k % 3 == 2 { try w.repeatFrame(pts(k)) } // B′0: the last frame again, exactly
      else { try frame(k).withUnsafeBytes { try w.frameRgba($0.baseAddress!, byteLength: $0.count, ptsUs: pts(k)) } }
    }
    let r = w.finish()
    XCTAssertEqual(r["ok"] as? Bool, true, "finish: \(String(describing: r["error"] ?? nil))")
    XCTAssertEqual(r["framesIn"] as? Int, frames)
    XCTAssertEqual(r["framesOut"] as? Int, frames, "every frame put in came out")
    XCTAssertEqual(r["audioParts"] as? Int, 2)
    XCTAssertEqual(r["audioUnits"] as? Int, 96, "48 kept units per 1024 ms part")
    XCTAssertEqual(r["primingCarried"] as? Int, 1, "part 0's priming unit: the track's pre-roll, its trim stated")
    XCTAssertEqual(r["primingDropped"] as? Int, 5, "part 1's priming and four-unit lead")
    XCTAssertEqual(r["tailDropped"] as? Int, 1, "part 0's tail unit, at part 1's start")
    XCTAssertEqual(r["encoderDelay"] as? Int, 1024)
    XCTAssertEqual(r["audioRate"] as? Int, 48_000)
    XCTAssertFalse(FileManager.default.fileExists(atPath: a.path), "a part is deleted once muxed")
    XCTAssertFalse(FileManager.default.fileExists(atPath: b.path))
    let out = try w.commit()
    XCTAssertEqual(filesLeft().sorted(), ["test-1.mp4", "test-1.mp4.sanitized"], "only the committed, sanitized MP4 and its CP2-B marker are left")
    XCTAssertEqual(r["bytes"] as? Int, ReplayVideoWriter.size(out))

    let bytes = [UInt8](try Data(contentsOf: out))
    XCTAssertTrue(try Mp4.moovFirst(bytes), "faststart")
    // The audio: the source units, byte for byte, in order, end to end on one clock, never re-encoded.
    let src0 = try Mp4.aacTrack(ReplayExportRulesTests.fixture("part-0"))
    let src1 = try Mp4.aacTrack(ReplayExportRulesTests.fixture("part-1"))
    let s0 = try ReplayExportRulesTests.fixture("part-0"), s1 = try ReplayExportRulesTests.fixture("part-1")
    let expected = src0.units[0...48].map { Array(s0[$0.offset..<($0.offset + $0.size)]) } + src1.units[5...52].map { Array(s1[$0.offset..<($0.offset + $0.size)]) }
    let muxed = try Mp4.aacTrack(bytes)
    XCTAssertEqual(muxed.config, src0.config, "the server's stream, described as it is")
    // CP-γ: the server's own delay is the track's edit (the pre-roll unit's stated trim), and no priming of AVAssetWriter's own.
    XCTAssertEqual(muxed.statedDelay, 1024, "the server's delay, stated as its file states it")
    // CP-γ: on a mismatch, which source unit each muxed unit is (-1: none) — the evidence of an inserted or a missing unit.
    let which = muxed.units.map { u in expected.firstIndex(of: Array(bytes[u.offset..<(u.offset + u.size)])) ?? -1 }
    XCTAssertEqual(muxed.units.count, expected.count, "muxed units as source indices: \(Array(which.prefix(8))) … \(Array(which.suffix(4)))")
    XCTAssertEqual(muxed.units.map { Array(bytes[$0.offset..<($0.offset + $0.size)]) }, expected)
    XCTAssertEqual(muxed.units.map(\.mediaTime), (0..<97).map { Int64($0) * 1024 }, "after the 1024-sample edit, part 1's first unit at exactly 1024 ms (49152 samples)")
    // The video: H.264 Main at Level 4.0.
    let track = try XCTUnwrap(AVURLAsset(url: out).tracks(withMediaType: .video).first)
    let format = track.formatDescriptions[0] as! CMFormatDescription
    let atoms = CMFormatDescriptionGetExtension(format, extensionKey: kCMFormatDescriptionExtension_SampleDescriptionExtensionAtoms) as? [String: Any]
    let avcC = try XCTUnwrap(atoms?["avcC"] as? Data)
    XCTAssertEqual(avcC[avcC.startIndex + 1], 77, "Main profile")
    XCTAssertEqual(avcC[avcC.startIndex + 3], 40, "Level 4.0")
  }

  /// S8B-07 CP2-B D1 (the Product Owner, 2026-11-30): what a `chrm` byte may hold, derived from CoreMedia itself, on the
  /// real AVAssetWriter output. Its `chrm` (exactly ExportSanitizer.chrmBytes) must read back as CoreMedia’s named chroma
  /// locations; then each of its two bytes in turn is set to every value 0…255, the other kept, and the file read back by
  /// AVFoundation: the values CoreMedia reads as a location of their own must be exactly ExportSanitizer.chrmCodes (the
  /// same set as Android’s CHRM_CODES and the server’s), and no other value may read as one. Equal bytes across two
  /// exports would prove nothing about metadata: this reads what the box means. The sanitizer then keeps the real file as it
  /// is and refuses it, naming avc1/chrm, once either byte holds a value outside the set.
  func testChrmHoldsOnlyAChromaLocationAsCoreMediaReadsIt() throws {
    let w = try writer([])
    for k in 0..<3 {
      XCTAssertNil(ready(w, "frame \(k)"))
      try frame(k).withUnsafeBytes { try w.frameRgba($0.baseAddress!, byteLength: $0.count, ptsUs: pts(k)) }
    }
    let r = w.finish()
    XCTAssertEqual(r["ok"] as? Bool, true, "finish: \(String(describing: r["error"] ?? nil))")
    let out = try w.commit()
    let real = [UInt8](try Data(contentsOf: out))
    let fourcc = [UInt8]("chrm".utf8)
    let found = (0...(real.count - 4)).first { Array(real[$0..<$0 + 4]) == fourcc }
    #if targetEnvironment(simulator)
    // `chrm` is allowed in avc1, not required. The iOS simulator's AVAssetWriter writes none (avcC and pasp only; the
    // diagnosis run 46442875848, 2026-11-30), so there it proves only that a file without one is kept as it is. The
    // content and refusal checks run on the macOS host's real chrm below and on ExportSanitizerTests' fixtures everywhere.
    if found == nil {
      _ = try ExportSanitizer.apply(out)
      XCTAssertEqual([UInt8](try Data(contentsOf: out)), real, "a file without chrm is kept as it is")
      print("CP2-B D1 the simulator's AVAssetWriter wrote no chrm; the file without one is kept as it is")
      return
    }
    #endif
    let at = try XCTUnwrap(found, "AVAssetWriter wrote chrm") - 4
    XCTAssertEqual(Mp4.u32(real, at), ExportSanitizer.chrmBytes, "chrm is ten bytes")
    let named = Set([
      kCMFormatDescriptionChromaLocation_Left, kCMFormatDescriptionChromaLocation_Center,
      kCMFormatDescriptionChromaLocation_TopLeft, kCMFormatDescriptionChromaLocation_Top,
      kCMFormatDescriptionChromaLocation_BottomLeft, kCMFormatDescriptionChromaLocation_Bottom,
      kCMFormatDescriptionChromaLocation_DV420,
    ].map { $0 as String })
    let probe = root.appendingPathComponent("chrm-probe", isDirectory: true)
    try FileManager.default.createDirectory(at: probe, withIntermediateDirectories: true)
    func read(_ b: [UInt8], _ name: String) throws -> (top: String?, bottom: String?, atoms: [String]) {
      let url = probe.appendingPathComponent("\(name).mp4")
      try Data(b).write(to: url)
      defer { try? FileManager.default.removeItem(at: url) }
      guard let track = AVURLAsset(url: url).tracks(withMediaType: .video).first, !track.formatDescriptions.isEmpty else { return (nil, nil, []) }
      let f = track.formatDescriptions[0] as! CMFormatDescription
      let ext = { (k: CFString) in CMFormatDescriptionGetExtension(f, extensionKey: k) as? String }
      let atoms = CMFormatDescriptionGetExtension(f, extensionKey: kCMFormatDescriptionExtension_SampleDescriptionExtensionAtoms) as? [String: Any]
      return (ext(kCMFormatDescriptionExtension_ChromaLocationTopField), ext(kCMFormatDescriptionExtension_ChromaLocationBottomField), (atoms ?? [:]).keys.sorted())
    }
    let mine = try read(real, "real")
    let summary = "real chrm (\(real[at + 8]), \(real[at + 9])) read as top \(mine.top ?? "-"), bottom \(mine.bottom ?? "-"), atoms \(mine.atoms)"
    print("CP2-B D1 \(summary)")
    XCTAssertTrue(mine.top.map(named.contains) == true && mine.bottom.map(named.contains) == true, "the real chrm is a named location: \(summary)")
    XCTAssertTrue(ExportSanitizer.chrmCodes.contains(real[at + 8]) && ExportSanitizer.chrmCodes.contains(real[at + 9]), summary)
    // What CoreMedia does with each value (the first run of this test, macOS host, run 46416367620, 2026-11-30): codes 0…5
    // are each a location of their own (Left, Center, TopLeft, Top, BottomLeft, Bottom: H.273's chroma_sample_loc_type);
    // any other value of the top field reads as its fallback, Left, exactly like 0, so "read as a named location" cannot
    // tell it apart; any other value of the bottom field is dropped. The one exception, in EITHER field, is 255: CoreMedia
    // reads it as DV 4:2:0 (run 46416367620: top `255=DV 4:2:0/Left`, bottom `255=Left/DV 4:2:0`), a DV-only location
    // AVAssetWriter never writes for H.264, which the sanitizer refuses (corrected 2026-11-30, the Product Owner's approval;
    // the set 0…5 unchanged). So the codes that carry a location of their own are exactly 0…5, and they are the only ones
    // kept. A value outside them that CoreMedia ever reads as a location other than its fallback or DV 4:2:0 at 255 fails
    // this test.
    let own = [
      kCMFormatDescriptionChromaLocation_Left, kCMFormatDescriptionChromaLocation_Center,
      kCMFormatDescriptionChromaLocation_TopLeft, kCMFormatDescriptionChromaLocation_Top,
      kCMFormatDescriptionChromaLocation_BottomLeft, kCMFormatDescriptionChromaLocation_Bottom,
    ].map { $0 as String }
    XCTAssertEqual(ExportSanitizer.chrmCodes.map { Int($0) }, Array(own.indices), "the kept codes are exactly CoreMedia's own locations")
    for byte in 0..<2 {
      var table: [String] = []
      for v in 0...255 {
        var b = real
        b[at + 8 + byte] = UInt8(v)
        let got = try read(b, "b\(byte)-v\(v)")
        let field = byte == 0 ? got.top : got.bottom
        table.append("\(v)=\(got.top ?? "-")/\(got.bottom ?? "-")")
        if v < own.count {
          XCTAssertEqual(field, own[v], "chrm byte \(byte) = \(v) is its own location")
          XCTAssertEqual(byte == 0 ? got.bottom : got.top, byte == 0 ? mine.bottom : mine.top, "chrm byte \(byte) = \(v) leaves the other field as written")
        } else {
          let noneOfItsOwn = field == nil || field == own[0]
            || (v == 255 && field == (kCMFormatDescriptionChromaLocation_DV420 as String))
          XCTAssertTrue(noneOfItsOwn, "chrm byte \(byte) = \(v) is read as \(field ?? "-"), a location the sanitizer refuses")
        }
      }
      print("CP2-B D1 chrm byte \(byte), as CoreMedia reads every value (top/bottom): \(table.joined(separator: " "))")
    }
    // The sanitizer keeps the real output byte for byte, and refuses it once either byte leaves the set.
    _ = try ExportSanitizer.apply(out)
    XCTAssertEqual([UInt8](try Data(contentsOf: out)), real, "the real (already sanitized) file is kept as it is")
    for byte in 0..<2 {
      for v in [6, 7, 8, 0x0f, 0x7f, 0x80, 0xff] where !ExportSanitizer.chrmCodes.contains(UInt8(v)) {
        var b = real
        b[at + 8 + byte] = UInt8(v)
        let url = probe.appendingPathComponent("refuse-\(byte)-\(v).mp4")
        try Data(b).write(to: url)
        XCTAssertThrowsError(try ExportSanitizer.apply(url), "chrm byte \(byte) = \(v)") {
          XCTAssertEqual($0 as? ExportSanitizer.Refused, ExportSanitizer.Refused(refusal: "UNKNOWN_BOX", at: "avc1/chrm"))
        }
      }
    }
  }

  func testACancelDeletesEveryFileOfTheExportAtOnceAndASlotWaiterHearsWhy() throws {
    let a = try place("part-0", as: "audio-000.m4a")
    let w = try writer([.init(file: a, startUs: 0)])
    for k in 0..<5 {
      XCTAssertNil(ready(w))
      try frame(k).withUnsafeBytes { try w.frameRgba($0.baseAddress!, byteLength: $0.count, ptsUs: pts(k)) }
    }
    w.cancel()
    XCTAssertEqual(ready(w), "CANCELLED")
    XCTAssertThrowsError(try frame(5).withUnsafeBytes { try w.frameRgba($0.baseAddress!, byteLength: $0.count, ptsUs: pts(5)) })
    XCTAssertEqual(w.finish()["ok"] as? Bool, false)
    let gone = expectation(description: "nothing left")
    DispatchQueue.global().async {
      for _ in 0..<100 where !self.filesLeft().isEmpty { usleep(50_000) }
      gone.fulfill()
    }
    wait(for: [gone], timeout: 10)
    XCTAssertEqual(filesLeft(), [], "no MP4, no part, no partial")
  }

  func testSevereHeatStopsTheExportSaysWhyAndLeavesNothing() throws {
    var said: [String] = []
    let w = try writer([], stops: { said.append($0) })
    XCTAssertNil(ready(w))
    try frame(0).withUnsafeBytes { try w.frameRgba($0.baseAddress!, byteLength: $0.count, ptsUs: 0) }
    w.heat(2)
    XCTAssertNil(ready(w), "MODERATE does not stop it")
    w.heat(3)
    XCTAssertEqual(said, ["THERMAL"])
    XCTAssertEqual(ready(w), "THERMAL")
    w.heat(4)
    XCTAssertEqual(said, ["THERMAL"], "said once")
    XCTAssertFalse(FileManager.default.fileExists(atPath: try ReplayExportFiles.output(root, id: "test-1").path))
  }

  func testAPartThatStatesNoDelayOrIsAnotherStreamOrIsOutOfOrderIsRefusedBeforeAnythingIsEncoded() throws {
    var noEdit = try ReplayExportRulesTests.fixture("part-0")
    let edts = try XCTUnwrap(ReplayExportRulesTests.find(noEdit, Array("edts".utf8)))
    noEdit.replaceSubrange(edts..<(edts + 4), with: Array("free".utf8))
    let bare = ReplayExportFiles.dir(root).appendingPathComponent("audio-000.m4a")
    try Data(noEdit).write(to: bare)
    XCTAssertThrowsError(try writer([.init(file: bare, startUs: 0)])) { XCTAssertEqual($0 as? AacPriming.Refusal, .noEncoderDelay) }

    let a = try place("part-0", as: "audio-001.m4a")
    var stereo = try ReplayExportRulesTests.fixture("part-1")
    let dsi = try XCTUnwrap(ReplayExportRulesTests.find(stereo, [0x05, 0x80, 0x80, 0x80, 0x05]))
    stereo[dsi + 6] = 0x90 // channel configuration 2
    let other = ReplayExportFiles.dir(root).appendingPathComponent("audio-002.m4a")
    try Data(stereo).write(to: other)
    XCTAssertThrowsError(try writer([.init(file: a, startUs: 0), .init(file: other, startUs: 1_024_000)])) {
      XCTAssertEqual($0 as? ReplayVideoWriter.Refused, .init(reason: "the audio parts are not one stream"))
    }
    XCTAssertThrowsError(try writer([.init(file: a, startUs: 64_000)]), "the first part starts at 0")
    XCTAssertThrowsError(try writer([.init(file: a, startUs: 0), .init(file: a, startUs: 0)]), "the parts start in order")
    XCTAssertFalse(FileManager.default.fileExists(atPath: try ReplayExportFiles.output(root, id: "test-1").path + ".partial"))
  }

  func testAFrameOfTheWrongSizeOrAnEarlierTimeIsRefusedAndNothingIsRepeatedBeforeAFrame() throws {
    let w = try writer([])
    defer { w.cancel() }
    XCTAssertThrowsError(try w.repeatFrame(0), "nothing to repeat")
    XCTAssertThrowsError(try [UInt8](repeating: 0, count: 16).withUnsafeBytes { try w.frameRgba($0.baseAddress!, byteLength: $0.count, ptsUs: 0) })
    XCTAssertNil(ready(w))
    try frame(0).withUnsafeBytes { try w.frameRgba($0.baseAddress!, byteLength: $0.count, ptsUs: 33_333) }
    XCTAssertNil(ready(w))
    XCTAssertThrowsError(try w.repeatFrame(33_333), "presentation time must increase")
  }
}
