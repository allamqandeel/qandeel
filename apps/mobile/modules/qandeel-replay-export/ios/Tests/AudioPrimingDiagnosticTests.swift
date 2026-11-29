import AVFoundation
import CoreMedia
import XCTest
@testable import QandeelReplayExportCore

/// CP-γ DIAGNOSTIC (temporary; removed with the fix): how AVAssetWriter writes the server's AAC parts in passthrough.
/// Round 4 showed Apple's own AVAssetReader passthrough copy written exactly (elst 1024, 50 units, sgpd/sbgp) and every
/// hand-made buffer variant padded (elst 960, two extra units). Round 5: which property of the reader's buffers matters,
/// and whether it survives splitting and retiming. It asserts nothing; it prints.
final class AudioPrimingDiagnosticTests: XCTestCase {
  private func srcFile(_ name: String) throws -> (bytes: [UInt8], track: Mp4.AacTrack, url: URL, format: CMFormatDescription) {
    let bytes = try ReplayExportRulesTests.fixture(name)
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("diag-\(name)-\(UUID().uuidString).m4a")
    try Data(bytes).write(to: url)
    return (bytes, try Mp4.aacTrack(bytes), url, try ReplayVideoWriter.platformFormat(url))
  }

  private func readerBuffers(_ url: URL) throws -> [CMSampleBuffer] {
    let asset = AVURLAsset(url: url)
    let reader = try AVAssetReader(asset: asset)
    let out = AVAssetReaderTrackOutput(track: asset.tracks(withMediaType: .audio)[0], outputSettings: nil)
    reader.add(out)
    reader.startReading()
    var all: [CMSampleBuffer] = []
    while let b = out.copyNextSampleBuffer() { all.append(b) }
    return all
  }

  private func split(_ buffers: [CMSampleBuffer]) -> [CMSampleBuffer] {
    var out: [CMSampleBuffer] = []
    for b in buffers {
      for i in 0..<CMSampleBufferGetNumSamples(b) {
        var one: CMSampleBuffer?
        if CMSampleBufferCopySampleBufferForRange(allocator: nil, sampleBuffer: b, sampleRange: CFRange(location: i, length: 1), sampleBufferOut: &one) == noErr, let one { out.append(one) }
      }
    }
    return out
  }

  private func retimed(_ b: CMSampleBuffer, at: Int64) -> CMSampleBuffer? {
    var timing = CMSampleTimingInfo(duration: CMTime(value: 1024, timescale: 48_000), presentationTimeStamp: CMTime(value: at, timescale: 48_000), decodeTimeStamp: .invalid)
    var out: CMSampleBuffer?
    guard CMSampleBufferCreateCopyWithNewTiming(allocator: nil, sampleBuffer: b, sampleTimingEntryCount: 1, sampleTimingArray: &timing, sampleBufferOut: &out) == noErr else { return nil }
    return out
  }

  private func trimOf(_ b: CMSampleBuffer) -> String {
    CMGetAttachment(b, key: kCMSampleBufferAttachmentKey_TrimDurationAtStart, attachmentModeOut: nil).map { String(CMTimeMakeFromDictionary(($0 as! CFDictionary)).seconds * 48_000) } ?? "-"
  }

  private func setTrim(_ b: CMSampleBuffer, _ samples: Int64) {
    CMSetAttachment(b, key: kCMSampleBufferAttachmentKey_TrimDurationAtStart, value: CMTimeCopyAsDictionary(CMTime(value: samples, timescale: 48_000), allocator: kCFAllocatorDefault)!, attachmentMode: kCMAttachmentMode_ShouldPropagate)
  }

  private func describe(_ name: String, _ bytes: [UInt8], _ srcUnits: [[UInt8]]) {
    var line = "CPG-DIAG \(name):"
    for tag in ["elst", "sgpd", "sbgp"] {
      let t = Array(tag.utf8)
      var at: [Int] = []
      var i = 0
      while i + t.count <= bytes.count { if Array(bytes[i..<(i + t.count)]) == t { at.append(i) }; i += 1 }
      line += " \(tag)×\(at.count)"
      if tag == "elst", let p = at.first, p + 24 <= bytes.count {
        func u32(_ o: Int) -> UInt32 { bytes[o..<(o + 4)].reduce(0) { $0 << 8 | UInt32($1) } }
        let n = u32(p + 8)
        var entries: [String] = []
        var o = p + 12
        for _ in 0..<min(n, 3) { entries.append("(\(u32(o)), \(Int32(bitPattern: u32(o + 4))))"); o += 12 }
        line += "[n=\(n) \(entries.joined(separator: " "))]"
      }
      if tag == "sgpd", let p = at.first, p + 28 <= bytes.count {
        line += "[\(bytes[(p + 4)..<min(bytes.count, p + 28)].map { String(format: "%02x", $0) }.joined())]"
      }
    }
    if let t = try? Mp4.aacTrack(bytes) {
      let which = t.units.map { u in srcUnits.firstIndex(of: Array(bytes[u.offset..<(u.offset + u.size)])) ?? -1 }
      line += " units=\(t.units.count) which=\(Array(which.prefix(6)))…\(Array(which.suffix(3))) exact=\(which == Array(0..<srcUnits.count))"
      line += " delay=\(String(describing: t.statedDelay)) timesK1024=\(t.units.enumerated().allSatisfy { $0.element.mediaTime == Int64($0.offset) * 1024 })"
    } else { line += " (parser refused)" }
    print(line)
  }

  private func write(_ name: String, _ format: CMFormatDescription, _ buffers: [CMSampleBuffer], _ srcUnits: [[UInt8]]) {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("diag-\(name)-\(UUID().uuidString).mp4")
    defer { try? FileManager.default.removeItem(at: url) }
    do {
      let w = try AVAssetWriter(outputURL: url, fileType: .mp4)
      let input = AVAssetWriterInput(mediaType: .audio, outputSettings: nil, sourceFormatHint: format)
      input.expectsMediaDataInRealTime = false
      w.add(input)
      guard w.startWriting() else { throw NSError(domain: "start \(String(describing: w.error))", code: 1) }
      w.startSession(atSourceTime: .zero)
      for b in buffers {
        while !input.isReadyForMoreMediaData { usleep(1000) }
        guard input.append(b) else { throw NSError(domain: "append \(String(describing: w.error))", code: 2) }
      }
      input.markAsFinished()
      let done = DispatchSemaphore(value: 0)
      w.finishWriting { done.signal() }
      _ = done.wait(timeout: .now() + 20)
      guard w.status == .completed else { throw NSError(domain: "finish \(String(describing: w.error))", code: 3) }
      describe(name, [UInt8](try Data(contentsOf: url)), srcUnits)
      let rb = (try? readerBuffers(url)) ?? []
      print("CPG-DIAG \(name) read: buffers=\(rb.count) first pts=\(rb.first.map { CMSampleBufferGetPresentationTimeStamp($0).seconds * 48_000 } ?? -1) trim=\(rb.first.map(trimOf) ?? "-") samples=\(rb.reduce(0) { $0 + CMSampleBufferGetNumSamples($1) })")
    } catch { print("CPG-DIAG \(name): error \(error)") }
  }

  private func timing(_ b: CMSampleBuffer) -> String {
    var t = CMSampleTimingInfo()
    _ = CMSampleBufferGetSampleTimingInfo(b, at: 0, timingInfoOut: &t)
    let f = { (c: CMTime) in c.isValid ? String(Int((c.seconds * 48_000).rounded())) : "inv" }
    return "pts=\(f(t.presentationTimeStamp)) dts=\(f(t.decodeTimeStamp)) dur=\(f(t.duration)) out=\(f(CMSampleBufferGetOutputPresentationTimeStamp(b)))"
  }

  private func roll(_ b: CMSampleBuffer) {
    CMSetAttachment(b, key: kCMSampleBufferAttachmentKey_GradualDecoderRefresh, value: 1 as CFNumber, attachmentMode: kCMAttachmentMode_ShouldPropagate)
    CMSetAttachment(b, key: "IsGradualDecoderRefreshAuthoritative" as CFString, value: kCFBooleanTrue, attachmentMode: kCMAttachmentMode_ShouldPropagate)
  }

  /// Round 6: hand-made buffers carrying the reader's pre-roll attachments, on both timing conventions, one part and two.
  func testDiagnoseAacPassthroughPrimingRound6() throws {
    let a = try srcFile("part-0"), b = try srcFile("part-1")
    defer { try? FileManager.default.removeItem(at: a.url); try? FileManager.default.removeItem(at: b.url) }
    let unitsA = a.track.units.map { Array(a.bytes[$0.offset..<($0.offset + $0.size)]) }
    let unitsB = b.track.units.map { Array(b.bytes[$0.offset..<($0.offset + $0.size)]) }
    let sa = split(try readerBuffers(a.url)), sb = split(try readerBuffers(b.url))
    print("CPG-DIAG6 reader part-0 timings: \((0..<3).map { timing(sa[$0]) }.joined(separator: " | ")) … \(timing(sa[sa.count - 1]))")
    print("CPG-DIAG6 reader part-1 timings: \((0..<7).map { timing(sb[$0]) }.joined(separator: " | ")) trim0=\(trimOf(sb[0])) trim1=\(trimOf(sb[1]))")
    for c in [Int64(0), -1024] {
      // One part: unit k at k·1024 + c, every buffer stating the pre-roll, the first its trim of 1024.
      let one = a.track.units.compactMap { u in try? ReplayVideoWriter.audioSample(a.bytes, u, a.format, at: u.mediaTime + c, rate: 48_000) }
      one.forEach(roll); setTrim(one[0], 1024)
      print("CPG-DIAG6 H1(c=\(c)) first: \(timing(one[0]))")
      write("H1onePart(c=\(c))", a.format, one, unitsA)
      // Two parts as production places them: part 0 units 0…48, part 1 units 5…52 from 49·1024, on the same clock.
      var two: [CMSampleBuffer] = []
      for k in 0...48 { if let s = try? ReplayVideoWriter.audioSample(a.bytes, a.track.units[k], a.format, at: Int64(k) * 1024 + c, rate: 48_000) { two.append(s) } }
      for k in 5...52 { if let s = try? ReplayVideoWriter.audioSample(b.bytes, b.track.units[k], a.format, at: Int64(49 + k - 5) * 1024 + c, rate: 48_000) { two.append(s) } }
      two.forEach(roll); setTrim(two[0], 1024)
      write("H2twoParts(c=\(c))", a.format, two, Array(unitsA[0...48]) + Array(unitsB[5...52]))
      // The same with the pre-roll stated on the first buffer only.
      var first: [CMSampleBuffer] = []
      for k in 0...48 { if let s = try? ReplayVideoWriter.audioSample(a.bytes, a.track.units[k], a.format, at: Int64(k) * 1024 + c, rate: 48_000) { first.append(s) } }
      for k in 5...52 { if let s = try? ReplayVideoWriter.audioSample(b.bytes, b.track.units[k], a.format, at: Int64(49 + k - 5) * 1024 + c, rate: 48_000) { first.append(s) } }
      roll(first[0]); setTrim(first[0], 1024)
      write("H3rollFirstOnly(c=\(c))", a.format, first, Array(unitsA[0...48]) + Array(unitsB[5...52]))
    }
  }

  func testDiagnoseAacPassthroughPrimingRound5() throws {
    let a = try srcFile("part-0"), b = try srcFile("part-1")
    defer { try? FileManager.default.removeItem(at: a.url); try? FileManager.default.removeItem(at: b.url) }
    let unitsA = a.track.units.map { Array(a.bytes[$0.offset..<($0.offset + $0.size)]) }
    let unitsB = b.track.units.map { Array(b.bytes[$0.offset..<($0.offset + $0.size)]) }
    let ra = try readerBuffers(a.url), rb = try readerBuffers(b.url)
    let readerFormat = CMSampleBufferGetFormatDescription(ra[0])!
    print("CPG-DIAG part-1 statedDelay=\(String(describing: b.track.statedDelay)) units=\(b.track.units.count) reader buffers=\(rb.count) trim=\(rb.first.map(trimOf) ?? "-")")
    print("CPG-DIAG formats equal=\(CMFormatDescriptionEqual(readerFormat, otherFormatDescription: a.format))")
    print("CPG-DIAG track format ext=\(String(describing: CMFormatDescriptionGetExtensions(a.format)))")
    print("CPG-DIAG reader format ext=\(String(describing: CMFormatDescriptionGetExtensions(readerFormat)))")
    print("CPG-DIAG reader buffer attachments(propagate)=\(String(describing: CMCopyDictionaryOfAttachments(allocator: nil, target: ra[0], attachmentMode: kCMAttachmentMode_ShouldPropagate)))")
    print("CPG-DIAG reader buffer attachments(not)=\(String(describing: CMCopyDictionaryOfAttachments(allocator: nil, target: ra[0], attachmentMode: kCMAttachmentMode_ShouldNotPropagate)))")
    print("CPG-DIAG reader sample attachments=\(String(describing: CMSampleBufferGetSampleAttachmentsArray(ra[0], createIfNecessary: false)))")

    // R1: the reader's buffer split one packet per buffer, as split (no other change).
    let sa = split(ra)
    print("CPG-DIAG split: count=\(sa.count) first pts=\(CMSampleBufferGetPresentationTimeStamp(sa[0]).seconds * 48_000) trim0=\(trimOf(sa[0])) trim1=\(trimOf(sa[1]))")
    write("R1split", a.format, sa, unitsA)
    // R1b: split, the trim (re)stated on the first packet.
    let sb = split(ra); setTrim(sb[0], 1024)
    write("R1bSplitTrim", a.format, sb, unitsA)
    // R2: hand-made per-unit buffers in the READER's format, unit 0 at 0 with a trim of 1024.
    let r2 = a.track.units.compactMap { u in try? ReplayVideoWriter.audioSample(a.bytes, u, readerFormat, at: u.mediaTime, rate: 48_000) }
    setTrim(r2[0], 1024)
    write("R2readerFormatAt0", readerFormat, r2, unitsA)
    // R3: hand-made, the track's format, unit 0 at 0 with a trim of 1024 (round 4's v4 used the same; control).
    let r3 = a.track.units.compactMap { u in try? ReplayVideoWriter.audioSample(a.bytes, u, a.format, at: u.mediaTime, rate: 48_000) }
    setTrim(r3[0], 1024)
    write("R3trackFormatAt0", a.format, r3, unitsA)
    // R4: the reader's split packets retimed (each at its own media time) — does the retiming keep it?
    let r4 = split(ra).enumerated().compactMap { k, s in retimed(s, at: Int64(k) * 1024) }
    if let f = r4.first { setTrim(f, 1024) }
    write("R4splitRetimed", a.format, r4, unitsA)
    // R5: the two parts as production places them: part 0 packets 0…48 at k·1024 (the first trimmed 1024), part 1's
    // packets 5…52 at 49152 + (k − 5)·1024 + 1024 (its start 1024 ms, on the same pre-roll clock), all from the reader.
    let p0 = split(ra), p1 = split(rb)
    var r5: [CMSampleBuffer] = []
    for k in 0...48 where k < p0.count { if let s = retimed(p0[k], at: Int64(k) * 1024) { r5.append(s) } }
    if let f = r5.first { setTrim(f, 1024) }
    for k in 5..<p1.count where k <= 52 {
      // Every packet after the first stated trims nothing.
      if let s = retimed(p1[k], at: 49_152 + Int64(k - 5) * 1024 + 1024) { CMRemoveAttachment(s, key: kCMSampleBufferAttachmentKey_TrimDurationAtStart); r5.append(s) }
    }
    write("R5twoPartsFromReader", a.format, r5, unitsA + unitsB)
  }
}
