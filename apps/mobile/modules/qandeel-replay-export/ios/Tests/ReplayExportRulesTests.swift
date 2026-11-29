import XCTest
@testable import QandeelReplayExportCore

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — the export's pure rules, case for case against the Android JUnit tests
/// (`ReplayExportPartsTest.kt`): the two platforms decide the same way, so an Android finding cannot silently differ on
/// iOS. Then what only iOS has: the server part read from its own sample tables (the fixtures are made by the server's own
/// encoder flags: `part-0.m4a` 1024 ms + a one-unit tail, delay 1024; `part-1.m4a` a four-unit lead + 1024 ms, delay 5120),
/// the RGBA → BGRA pixel rule and the heat mapping.
final class ReplayExportRulesTests: XCTestCase {
  private func tmp() throws -> URL {
    let d = FileManager.default.temporaryDirectory.appendingPathComponent("qandeel-replay-export-test-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
    return d
  }

  /// A server-format part, kept as base64 text (no audio file ships under the app; the call module's precedent).
  static func fixture(_ name: String) throws -> [UInt8] {
    let url = try XCTUnwrap(Bundle.module.url(forResource: "\(name).m4a.base64", withExtension: "txt", subdirectory: "Fixtures"))
    let data = try XCTUnwrap(Data(base64Encoded: try String(contentsOf: url, encoding: .utf8), options: .ignoreUnknownCharacters))
    return [UInt8](data)
  }

  func testTheSweepEmptiesTheExportFolderNestedFilesIncludedAndKeepsTheFolder() throws {
    let root = try tmp()
    defer { try? FileManager.default.removeItem(at: root) }
    let d = try ReplayExportFiles.ensure(root)
    for name in ["a.mp4.partial", "a.mp4.ready", "audio.m4a"] { try Data("x".utf8).write(to: d.appendingPathComponent(name)) }
    try FileManager.default.createDirectory(at: d.appendingPathComponent("nested"), withIntermediateDirectories: true)
    try Data("x".utf8).write(to: d.appendingPathComponent("nested/b"))
    XCTAssertEqual(try ReplayExportFiles.sweep(root), 4)
    var isDir: ObjCBool = false
    XCTAssertTrue(FileManager.default.fileExists(atPath: d.path, isDirectory: &isDir) && isDir.boolValue)
    XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: d.path), [])
    XCTAssertEqual(try ReplayExportFiles.sweep(root), 0)
    try Data("kept".utf8).write(to: root.appendingPathComponent("other"))
    try ReplayExportFiles.sweep(root)
    XCTAssertTrue(FileManager.default.fileExists(atPath: root.appendingPathComponent("other").path), "nothing outside the export folder is touched")
  }

  func testTheExportFolderIsExcludedFromBackupAsReadBack() throws {
    let root = try tmp()
    defer { try? FileManager.default.removeItem(at: root) }
    var d = try ReplayExportFiles.ensure(root)
    d.removeAllCachedResourceValues()
    XCTAssertEqual(try d.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup, true)
  }

  func testAnExportIdIsATokenNeverAPathAndAnInputMustSitDirectlyInTheExportFolder() throws {
    let root = try tmp()
    defer { try? FileManager.default.removeItem(at: root) }
    XCTAssertEqual(try ReplayExportFiles.output(root, id: "abc-1").lastPathComponent, "abc-1.mp4")
    for bad in ["", "../x", "a/b", "a.b", String(repeating: "x", count: 65)] {
      XCTAssertThrowsError(try ReplayExportFiles.output(root, id: bad), "accepted \(bad)")
    }
    let d = try ReplayExportFiles.ensure(root)
    let audio = d.appendingPathComponent("audio.m4a")
    try Data("x".utf8).write(to: audio)
    XCTAssertEqual(try ReplayExportFiles.inside(root, path: audio.path).path, audio.resolvingSymlinksInPath().standardizedFileURL.path)
    let outside = root.appendingPathComponent("secret.m4a")
    try Data("x".utf8).write(to: outside)
    for p in [outside.path, d.path + "/../secret.m4a", d.appendingPathComponent("missing.m4a").path, d.path] {
      XCTAssertThrowsError(try ReplayExportFiles.inside(root, path: p), "read \(p)")
    }
  }

  func testTheAacEncoderDelayIsReadFromTheFileNeverGuessedAndPrimingUnitsAreDropped() throws {
    XCTAssertThrowsError(try AacPriming.delayOf(stated: nil, sampleRate: 48_000)) { XCTAssertEqual($0 as? AacPriming.Refusal, .noEncoderDelay) }
    XCTAssertThrowsError(try AacPriming.delayOf(stated: 48_000, sampleRate: 48_000)) { XCTAssertEqual($0 as? AacPriming.Refusal, .implausibleDelay) }
    XCTAssertEqual(try AacPriming.delayOf(stated: 1024, sampleRate: 48_000), 1024)
    let whole = try AacPriming.remainingUs(firstUnitUs: 0, delaySamples: 1024, sampleRate: 48_000)
    XCTAssertEqual(whole, 21_333)
    XCTAssertNil(AacPriming.retimedUs(0, shiftUs: whole))
    XCTAssertEqual(AacPriming.retimedUs(21_333, shiftUs: whole), 0)
    XCTAssertEqual(AacPriming.retimedUs(1_000_000, shiftUs: whole), 1_000_000 - 21_333)
    let none = try AacPriming.remainingUs(firstUnitUs: -21_333, delaySamples: 1024, sampleRate: 48_000)
    XCTAssertEqual(none, 0)
    XCTAssertNil(AacPriming.retimedUs(-21_333, shiftUs: none))
    XCTAssertEqual(AacPriming.retimedUs(0, shiftUs: none), 0)
    XCTAssertEqual(AacPriming.retimedUs(500_000, shiftUs: try AacPriming.remainingUs(firstUnitUs: 0, delaySamples: 0, sampleRate: 24_000)), 500_000)
    for first: Int64 in [-42_666, -10_000, 5_000] {
      XCTAssertThrowsError(try AacPriming.remainingUs(firstUnitUs: first, delaySamples: 1024, sampleRate: 48_000), "first unit \(first) us was accepted")
    }
  }

  private let capable = ExportCapability.Facts(hardwareEncoder: "VideoToolbox H.264 (hardware)", mainProfileLevel4: true, frameInput: true, sizeSupported: true,
                                               lowMemory: false, availableMemory: 2 << 30, thermalStatus: 0, freeBytes: 8 << 30)

  func testTheCapabilityGateNamesEveryReasonAndStopsARunningExportAtSevereHeat() throws {
    func with(_ change: (inout ExportCapability.Facts) -> Void) -> ExportCapability.Facts { var f = capable; change(&f); return f }
    XCTAssertEqual(try ExportCapability.reasons(capable, durationMs: 300_000), [])
    XCTAssertEqual(try ExportCapability.reasons(with { $0.hardwareEncoder = nil; $0.mainProfileLevel4 = false }, durationMs: 300_000), ["NO_HARDWARE_ENCODER"])
    XCTAssertEqual(try ExportCapability.reasons(with { $0.mainProfileLevel4 = false; $0.frameInput = false; $0.sizeSupported = false }, durationMs: 300_000),
                   ["NO_MAIN_PROFILE_LEVEL_4", "NO_SURFACE_INPUT", "SIZE_NOT_SUPPORTED"])
    XCTAssertEqual(try ExportCapability.reasons(with { $0.lowMemory = true }, durationMs: 300_000), ["LOW_MEMORY"])
    XCTAssertEqual(try ExportCapability.reasons(with { $0.availableMemory = ExportCapability.minAvailableMemory - 1 }, durationMs: 300_000), ["LOW_MEMORY"])
    XCTAssertEqual(try ExportCapability.reasons(with { $0.thermalStatus = 1 }, durationMs: 300_000), [])
    XCTAssertEqual(try ExportCapability.reasons(with { $0.thermalStatus = 2 }, durationMs: 300_000), ["THERMAL"])
    // No duration cap: a longer Replay needs more room, never a refusal of its own.
    let hour: Int64 = 3_600_000
    XCTAssertEqual(try ExportCapability.reasons(with { $0.freeBytes = ExportCapability.storageNeeded(durationMs: hour) }, durationMs: hour), [])
    XCTAssertEqual(try ExportCapability.reasons(with { $0.freeBytes = ExportCapability.storageNeeded(durationMs: hour) - 1 }, durationMs: hour), ["LOW_STORAGE"])
    XCTAssertThrowsError(try ExportCapability.reasons(capable, durationMs: 0), "a Replay has a duration")
    XCTAssertFalse(ExportCapability.mustStop(thermalStatus: 2))
    XCTAssertTrue(ExportCapability.mustStop(thermalStatus: 3))
  }

  func testIosHeatIsMappedOntoTheSharedScaleFailSafe() {
    // ProcessInfo.ThermalState: nominal 0, fair 1, serious 2, critical 3.
    XCTAssertEqual(ExportThermal.status(thermalStateRawValue: ProcessInfo.ThermalState.nominal.rawValue), 0)
    XCTAssertEqual(ExportThermal.status(thermalStateRawValue: ProcessInfo.ThermalState.fair.rawValue), 1)
    XCTAssertEqual(ExportThermal.status(thermalStateRawValue: ProcessInfo.ThermalState.serious.rawValue), 3)
    XCTAssertEqual(ExportThermal.status(thermalStateRawValue: ProcessInfo.ThermalState.critical.rawValue), 4)
    XCTAssertEqual(ExportThermal.status(thermalStateRawValue: 99), 4, "an unknown state is the most severe, never cool")
    XCTAssertTrue(try ExportCapability.reasons(with(thermal: 1), durationMs: 1000).isEmpty, "fair: an export may start")
    XCTAssertTrue(ExportCapability.mustStop(thermalStatus: ExportThermal.status(thermalStateRawValue: ProcessInfo.ThermalState.serious.rawValue)), "serious: a running export stops")
  }

  private func with(thermal: Int) -> ExportCapability.Facts { var f = capable; f.thermalStatus = thermal; return f }

  private func box(_ type: String, _ body: [UInt8]) -> [UInt8] {
    let size = UInt32(8 + body.count)
    return [UInt8(size >> 24), UInt8(size >> 16 & 0xff), UInt8(size >> 8 & 0xff), UInt8(size & 0xff)] + Array(type.utf8) + body
  }
  private func be32(_ v: Int) -> [UInt8] { [UInt8(v >> 24 & 0xff), UInt8(v >> 16 & 0xff), UInt8(v >> 8 & 0xff), UInt8(v & 0xff)] }
  private func stco(_ offsets: [Int]) -> [UInt8] { box("stco", [0, 0, 0, 0] + be32(offsets.count) + offsets.flatMap { be32($0) }) }

  func testFaststartMovesMoovBeforeMdatAndShiftsEveryChunkOffsetByMoovsSize() throws {
    let root = try tmp()
    defer { try? FileManager.default.removeItem(at: root) }
    let ftyp = box("ftyp", Array("isom".utf8) + [0, 0, 2, 0])
    let payload = (0..<100).map { UInt8($0) }
    let mdat = box("mdat", payload)
    let first = ftyp.count + 8
    let moov = box("moov", box("trak", box("mdia", box("minf", box("stbl", stco([first, first + 40]))))))
    let src = root.appendingPathComponent("a.partial")
    let dst = root.appendingPathComponent("a.ready")
    try Data(ftyp + mdat + moov).write(to: src)
    XCTAssertEqual(try Faststart.apply(src: src, dst: dst), 2)
    XCTAssertFalse(FileManager.default.fileExists(atPath: src.path))
    let out = [UInt8](try Data(contentsOf: dst))
    XCTAssertEqual(String(decoding: out[4..<8], as: UTF8.self), "ftyp")
    XCTAssertEqual(String(decoding: out[(ftyp.count + 4)..<(ftyp.count + 8)], as: UTF8.self), "moov")
    let mdatAt = ftyp.count + moov.count
    XCTAssertEqual(String(decoding: out[(mdatAt + 4)..<(mdatAt + 8)], as: UTF8.self), "mdat")
    XCTAssertEqual(Array(out[(mdatAt + 8)..<(mdatAt + 8 + payload.count)]), payload)
    let stcoAt = ftyp.count + 8 * 5 + 8
    XCTAssertEqual(Mp4.u32(out, stcoAt + 8), first + moov.count)
    XCTAssertEqual(Mp4.u32(out, stcoAt + 12), first + 40 + moov.count)
    XCTAssertEqual(out[Mp4.u32(out, stcoAt + 8)], payload[0])
    XCTAssertEqual(out[Mp4.u32(out, stcoAt + 12)], payload[40])
    XCTAssertTrue(try Mp4.moovFirst(out))
  }

  func testFaststartRefusesADamagedFile() throws {
    let root = try tmp()
    defer { try? FileManager.default.removeItem(at: root) }
    let src = root.appendingPathComponent("a.partial")
    try Data(box("ftyp", [UInt8](repeating: 0, count: 8)) + [0, 0, 0, 99] + Array("mdat".utf8)).write(to: src)
    XCTAssertThrowsError(try Faststart.apply(src: src, dst: root.appendingPathComponent("a.ready")), "a damaged file was accepted")
    let noMoov = root.appendingPathComponent("b.partial")
    try Data(box("ftyp", [UInt8](repeating: 0, count: 8)) + box("mdat", [0, 0, 0, 0])).write(to: noMoov)
    XCTAssertThrowsError(try Faststart.apply(src: noMoov, dst: root.appendingPathComponent("b.ready")), "a file without moov was accepted")
  }

  func testTheWatchdogStopsAtSevereHeatAtAnyTimeAndOnAStallOnlyWhileFramesAreExpected() {
    XCTAssertEqual(ExportWatch.verdict(thermalStatus: 3, sinceProgressMs: 0, expectingFrames: true), "THERMAL")
    XCTAssertEqual(ExportWatch.verdict(thermalStatus: 4, sinceProgressMs: 0, expectingFrames: false), "THERMAL")
    XCTAssertNil(ExportWatch.verdict(thermalStatus: 2, sinceProgressMs: ExportWatch.stallMs - 1, expectingFrames: true))
    XCTAssertEqual(ExportWatch.verdict(thermalStatus: 2, sinceProgressMs: ExportWatch.stallMs, expectingFrames: true), "STALL")
    XCTAssertNil(ExportWatch.verdict(thermalStatus: 0, sinceProgressMs: 10 * ExportWatch.stallMs, expectingFrames: false))
    XCTAssertTrue(ExportWatch.periodMs * 4 <= ExportWatch.stallMs)
  }

  func testTheExportsAudioIsFetchedOverHttpsOnlyOrPlainHttpToThisDevicesOwnLoopback() {
    XCTAssertTrue(AudioFetch.allowed("https://media.example.com/v/a.m4a?sig=x"))
    XCTAssertTrue(AudioFetch.allowed("http://127.0.0.1:8829/get?path=a.m4a"))
    XCTAssertTrue(AudioFetch.allowed("http://localhost:8829/a"))
    XCTAssertTrue(AudioFetch.allowed("http://[::1]:8829/a"))
    XCTAssertFalse(AudioFetch.allowed("http://media.example.com/a.m4a"))
    XCTAssertFalse(AudioFetch.allowed("http://127.0.0.1.example.com/a"))
    XCTAssertFalse(AudioFetch.allowed("http://10.0.2.2:8829/a"))
    XCTAssertFalse(AudioFetch.allowed("https://user:pw@media.example.com/a"))
    XCTAssertFalse(AudioFetch.allowed("file:///data/data/x/a.m4a"))
    XCTAssertFalse(AudioFetch.allowed("content://x/a"))
    XCTAssertFalse(AudioFetch.allowed("ftp://media.example.com/a"))
    XCTAssertFalse(AudioFetch.allowed("not a url"))
    XCTAssertFalse(AudioFetch.allowed("https:///a"))
  }

  func testACancelledAudioCopyStopsAtOnceAndARefusedUrlOpensNoConnectionAndLeavesNoFile() throws {
    let root = try tmp()
    defer { try? FileManager.default.removeItem(at: root) }
    let d = try ReplayExportFiles.ensure(root)
    let to = d.appendingPathComponent("\(try AudioFetch.nameOf(0)).partial")
    FileManager.default.createFile(atPath: to.path, contents: nil)
    let handle = try FileHandle(forWritingTo: to)
    for _ in 0..<4 { try AudioFetch.append(Data(repeating: 7, count: 50_000), to: handle, isCurrent: { true }) }
    var asks = 0
    XCTAssertThrowsError(try AudioFetch.append(Data(count: 50_000), to: handle, isCurrent: { asks += 1; return asks < 1 })) {
      XCTAssertEqual($0 as? AudioFetch.Refusal, .cancelled)
    }
    try handle.close()
    XCTAssertEqual(ReplayVideoWriter.size(to), 200_000, "nothing is written once the fetch is no longer current")
    XCTAssertThrowsError(try AudioDownload.fetch(url: "http://media.example.com/a.m4a", headers: [:], dir: d, name: try AudioFetch.nameOf(0), lock: NSLock(),
                                                 opened: { _ in XCTFail("no connection may open") }, isCurrent: { true })) {
      XCTAssertEqual($0 as? AudioFetch.Refusal, .notAllowed)
    }
    XCTAssertFalse(FileManager.default.fileExists(atPath: d.appendingPathComponent(try AudioFetch.nameOf(0)).path))
  }

  func testCPBeta3AudioPartsEachUnitAtItsPartsStartATrailingFlushUnitDroppedOneStreamOneFilePerPart() throws {
    let len: Int64 = 64_000
    XCTAssertEqual(try AacPriming.placedUs(localUs: 0, startUs: 1_200_000_000, lengthUs: len, sampleRate: 48_000), 1_200_000_000)
    XCTAssertEqual(try AacPriming.placedUs(localUs: 42_666, startUs: 1_200_000_000, lengthUs: len, sampleRate: 48_000), 1_200_042_666)
    XCTAssertNil(try AacPriming.placedUs(localUs: 64_000, startUs: 0, lengthUs: len, sampleRate: 48_000))
    XCTAssertNil(try AacPriming.placedUs(localUs: 63_999, startUs: 0, lengthUs: len, sampleRate: 48_000))
    XCTAssertEqual(try AacPriming.placedUs(localUs: 53_333, startUs: 0, lengthUs: len, sampleRate: 48_000), 53_333)
    XCTAssertNil(try AacPriming.placedUs(localUs: 53_334, startUs: 0, lengthUs: len, sampleRate: 48_000))
    XCTAssertEqual(try AacPriming.placedUs(localUs: 2_800_000_000, startUs: 1_200_000_000, lengthUs: nil, sampleRate: 48_000), 4_000_000_000)
    XCTAssertThrowsError(try AacPriming.placedUs(localUs: -1, startUs: 0, lengthUs: len, sampleRate: 48_000), "a priming unit was placed")
    let asc: [UInt8] = [0x11, 0x88]
    XCTAssertTrue(AacPriming.sameStream(rateA: 48_000, channelsA: 1, configA: asc, rateB: 48_000, channelsB: 1, configB: Array(asc)))
    XCTAssertFalse(AacPriming.sameStream(rateA: 48_000, channelsA: 1, configA: asc, rateB: 24_000, channelsB: 1, configB: asc))
    XCTAssertFalse(AacPriming.sameStream(rateA: 48_000, channelsA: 1, configA: asc, rateB: 48_000, channelsB: 2, configB: asc))
    XCTAssertFalse(AacPriming.sameStream(rateA: 48_000, channelsA: 1, configA: asc, rateB: 48_000, channelsB: 1, configB: [0x12, 0x10]))
    XCTAssertFalse(AacPriming.sameStream(rateA: 48_000, channelsA: 1, configA: nil, rateB: 48_000, channelsB: 1, configB: nil))
    XCTAssertEqual(try AudioFetch.nameOf(0), "audio-000.m4a")
    XCTAssertEqual(try AudioFetch.nameOf(2), "audio-002.m4a")
    XCTAssertEqual(try AudioFetch.nameOf(1000), "audio-1000.m4a", "no upper bound: the count of parts never limits the duration")
    XCTAssertEqual(try AudioFetch.nameOf(123_456), "audio-123456.m4a")
    XCTAssertThrowsError(try AudioFetch.nameOf(-1), "part -1 was named")
  }

  func testCPBeta3APartAfterACutStatesItsLeadAsEncoderDelayEveryUnitBeforeItsStartIsDroppedNoneAfter() throws {
    XCTAssertEqual(try AacPriming.delayOf(stated: 5120, sampleRate: 48_000), 5120)
    let unitUs = { (k: Int64) -> Int64 in (k * 1024 - 5120) * 1_000_000 / 48_000 }
    let shift = try AacPriming.remainingUs(firstUnitUs: unitUs(0), delaySamples: 5120, sampleRate: 48_000)
    XCTAssertEqual(shift, 0)
    for k: Int64 in 0..<5 { XCTAssertNil(AacPriming.retimedUs(unitUs(k), shiftUs: shift), "unit \(k) is lead") }
    XCTAssertEqual(AacPriming.retimedUs(unitUs(5), shiftUs: shift), 0)
    XCTAssertEqual(AacPriming.retimedUs(unitUs(6), shiftUs: shift), 21_333)
    let bare = try AacPriming.remainingUs(firstUnitUs: 0, delaySamples: 5120, sampleRate: 48_000)
    XCTAssertEqual(bare, 106_666)
    for k: Int64 in 0..<5 { XCTAssertNil(AacPriming.retimedUs(k * 1024 * 1_000_000 / 48_000, shiftUs: bare)) }
    XCTAssertEqual(AacPriming.retimedUs(5 * 1024 * 1_000_000 / 48_000, shiftUs: bare), 0)
    XCTAssertNil(try AacPriming.placedUs(localUs: 1_200_000_000, startUs: 0, lengthUs: 1_200_000_000, sampleRate: 48_000))
  }

  // ── iOS only: the server's part from its own tables ────────────────────────────────────────────────────────────

  func testTheServersPartIsReadFromItsOwnSampleTablesWithItsStatedDelay() throws {
    let p0 = try Mp4.aacTrack(Self.fixture("part-0"))
    XCTAssertEqual(p0.sampleRate, 48_000)
    XCTAssertEqual(p0.channels, 1)
    XCTAssertEqual(p0.config, [0x11, 0x88, 0x56, 0xe5, 0x00], "AAC-LC, 48 kHz, mono (the server's AudioSpecificConfig)")
    XCTAssertEqual(p0.statedDelay, 1024, "the encoder's priming, from the edit list")
    XCTAssertEqual(p0.units.count, 50, "1024 priming + 49152 + a 1024 tail = 50 units")
    XCTAssertEqual(p0.units.map(\.mediaTime), (0..<50).map { Int64($0) * 1024 })
    let p1 = try Mp4.aacTrack(Self.fixture("part-1"))
    XCTAssertEqual(p1.statedDelay, 5120, "the priming and the four-unit lead, stated as encoder delay")
    XCTAssertEqual(p1.units.count, 53)
    XCTAssertTrue(AacPriming.sameStream(rateA: p0.sampleRate, channelsA: p0.channels, configA: p0.config, rateB: p1.sampleRate, channelsB: p1.channels, configB: p1.config))
    // The units tile the file's media data exactly, end to end.
    for (a, b) in zip(p0.units, p0.units.dropFirst()) { XCTAssertEqual(a.offset + a.size, b.offset) }
    XCTAssertTrue(try Mp4.moovFirst(Self.fixture("part-0")))
  }

  func testAPartThatStatesNoDelayOrIsNotTheServersShapeIsRefusedNeverInterpreted() throws {
    var noEdit = try Self.fixture("part-0")
    let edts = try XCTUnwrap(Self.find(noEdit, Array("edts".utf8)))
    noEdit.replaceSubrange(edts..<(edts + 4), with: Array("free".utf8))
    let track = try Mp4.aacTrack(noEdit)
    XCTAssertNil(track.statedDelay)
    XCTAssertThrowsError(try AacPriming.delayOf(stated: track.statedDelay, sampleRate: track.sampleRate)) { XCTAssertEqual($0 as? AacPriming.Refusal, .noEncoderDelay) }
    var cut = try Self.fixture("part-0")
    cut.removeLast(10)
    XCTAssertThrowsError(try Mp4.aacTrack(cut), "a truncated file")
    var notLc = try Self.fixture("part-0")
    let dsi = try XCTUnwrap(Self.find(notLc, [0x05, 0x80, 0x80, 0x80, 0x05]))
    notLc[dsi + 5] = 0x29 // object type 5 (SBR)
    XCTAssertThrowsError(try Mp4.aacTrack(notLc), "not AAC-LC")
  }

  func testTheFramesPixelsBecomeBgraChannelForChannelRowZeroStillTheTop() throws {
    // 2 × 2 RGBA, premultiplied, row 0 the top; the destination rows padded (as a pixel buffer's may be).
    let rgba: [UInt8] = [1, 2, 3, 255, 4, 5, 6, 255, 7, 8, 9, 128, 10, 11, 12, 0]
    var bgra = [UInt8](repeating: 0xee, count: 2 * 16)
    try rgba.withUnsafeBytes { src in
      try bgra.withUnsafeMutableBytes { dst in
        try PixelRule.bgra(fromRgba: src.baseAddress!, width: 2, height: 2, to: dst.baseAddress!, rowBytes: 16)
      }
    }
    XCTAssertEqual(Array(bgra[0..<8]), [3, 2, 1, 255, 6, 5, 4, 255])
    XCTAssertEqual(Array(bgra[16..<24]), [9, 8, 7, 128, 12, 11, 10, 0])
    XCTAssertEqual(Array(bgra[8..<16]), [UInt8](repeating: 0xee, count: 8), "the row padding is not written")
  }

  static func find(_ b: [UInt8], _ needle: [UInt8]) -> Int? {
    guard b.count >= needle.count else { return nil }
    for i in 0...(b.count - needle.count) where Array(b[i..<(i + needle.count)]) == needle { return i }
    return nil
  }
}
