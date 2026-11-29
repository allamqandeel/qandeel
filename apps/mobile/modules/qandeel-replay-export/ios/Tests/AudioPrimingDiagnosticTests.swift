import AVFoundation
import CoreMedia
import XCTest
@testable import QandeelReplayExportCore

/// CP-γ DIAGNOSTIC (temporary; removed with the fix): how AVAssetWriter writes the server's AAC part 0 in passthrough,
/// variant by variant, and how AVAssetReader hands the server's own file out. It asserts nothing; it prints.
final class AudioPrimingDiagnosticTests: XCTestCase {
  private func src() throws -> (bytes: [UInt8], track: Mp4.AacTrack, url: URL, format: CMFormatDescription) {
    let bytes = try ReplayExportRulesTests.fixture("part-0")
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("diag-src-\(UUID().uuidString).m4a")
    try Data(bytes).write(to: url)
    return (bytes, try Mp4.aacTrack(bytes), url, try ReplayVideoWriter.platformFormat(url))
  }

  private func describeFile(_ name: String, _ bytes: [UInt8], _ srcUnits: [[UInt8]]) {
    var line = "CPG-DIAG \(name):"
    for tag in ["elst", "sgpd", "sbgp", "iTunSMPB"] {
      let t = Array(tag.utf8)
      var at: [Int] = []
      var i = 0
      while i + t.count <= bytes.count { if Array(bytes[i..<(i + t.count)]) == t { at.append(i) }; i += 1 }
      line += " \(tag)×\(at.count)"
      if tag == "elst", let p = at.first, p + 24 <= bytes.count {
        let v = bytes[p + 4]
        func u32(_ o: Int) -> UInt32 { bytes[o..<(o + 4)].reduce(0) { $0 << 8 | UInt32($1) } }
        let n = u32(p + 8)
        var entries: [String] = []
        var o = p + 12
        for _ in 0..<min(n, 3) {
          if v == 0 { entries.append("(\(u32(o)), \(Int32(bitPattern: u32(o + 4))))"); o += 12 } else { entries.append("(v1)"); o += 20 }
        }
        line += "[v\(v) n=\(n) \(entries.joined(separator: " "))]"
      }
    }
    if let t = try? Mp4.aacTrack(bytes) {
      let which = t.units.map { u in srcUnits.firstIndex(of: Array(bytes[u.offset..<(u.offset + u.size)])) ?? -1 }
      line += " units=\(t.units.count) which=\(Array(which.prefix(6)))…\(Array(which.suffix(2))) firstTimes=\(t.units.prefix(4).map(\.mediaTime))"
    } else { line += " (parser refused)" }
    print(line)
  }

  private func readBack(_ name: String, _ url: URL) {
    let asset = AVURLAsset(url: url)
    guard let track = asset.tracks(withMediaType: .audio).first, let reader = try? AVAssetReader(asset: asset) else { print("CPG-DIAG \(name) read: none"); return }
    let out = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
    reader.add(out)
    reader.startReading()
    var lines: [String] = []
    var n = 0
    while let s = out.copyNextSampleBuffer() {
      if n < 4 {
        let trim = CMGetAttachment(s, key: kCMSampleBufferAttachmentKey_TrimDurationAtStart, attachmentModeOut: nil).map { CMTimeMakeFromDictionary(($0 as! CFDictionary)).seconds * 48_000 }
        lines.append("pts=\(CMSampleBufferGetPresentationTimeStamp(s).seconds * 48_000) n=\(CMSampleBufferGetNumSamples(s)) trim=\(trim.map { String($0) } ?? "-")")
      }
      n += CMSampleBufferGetNumSamples(s)
    }
    print("CPG-DIAG \(name) read: \(lines.joined(separator: " | ")) total=\(n) timeRange=\(track.timeRange.start.seconds * 48_000)+\(track.timeRange.duration.seconds * 48_000)")
  }

  private enum Variant: String, CaseIterable { case v1NegTrim, v2NoPropagate, v3SessionNeg, v4ZeroBasedTrim, v5Mov, v6NoPriming, v7NoFill, v8ReaderCopy }

  func testDiagnoseAacPassthroughPriming() throws {
    let s = try src()
    let srcUnits = s.track.units.map { Array(s.bytes[$0.offset..<($0.offset + $0.size)]) }
    print("CPG-DIAG source units=\(s.track.units.count) statedDelay=\(String(describing: s.track.statedDelay))")
    describeFile("source", s.bytes, srcUnits)
    readBack("source", s.url)
    for v in Variant.allCases {
      let url = FileManager.default.temporaryDirectory.appendingPathComponent("diag-\(v.rawValue)-\(UUID().uuidString).\(v == .v5Mov ? "mov" : "mp4")")
      do {
        let w = try AVAssetWriter(outputURL: url, fileType: v == .v5Mov ? .mov : .mp4)
        let input = AVAssetWriterInput(mediaType: .audio, outputSettings: nil, sourceFormatHint: s.format)
        input.expectsMediaDataInRealTime = false
        w.add(input)
        guard w.startWriting() else { throw NSError(domain: "start \(String(describing: w.error))", code: 1) }
        w.startSession(atSourceTime: v == .v3SessionNeg ? CMTime(value: -1024, timescale: 48_000) : .zero)
        var samples: [CMSampleBuffer] = []
        if v == .v8ReaderCopy {
          let asset = AVURLAsset(url: s.url)
          let reader = try AVAssetReader(asset: asset)
          let out = AVAssetReaderTrackOutput(track: asset.tracks(withMediaType: .audio)[0], outputSettings: nil)
          reader.add(out)
          reader.startReading()
          while let b = out.copyNextSampleBuffer() { samples.append(b) }
        } else {
          for (k, unit) in s.track.units.enumerated() {
            if v == .v6NoPriming && k == 0 { continue }
            let at: Int64 = v == .v4ZeroBasedTrim ? unit.mediaTime : unit.mediaTime - 1024
            let b = try ReplayVideoWriter.audioSample(s.bytes, unit, s.format, at: at, rate: 48_000)
            if k == 0 {
              let trim = CMTimeCopyAsDictionary(CMTime(value: 1024, timescale: 48_000), allocator: kCFAllocatorDefault)!
              CMSetAttachment(b, key: kCMSampleBufferAttachmentKey_TrimDurationAtStart, value: trim,
                              attachmentMode: v == .v2NoPropagate ? kCMAttachmentMode_ShouldNotPropagate : kCMAttachmentMode_ShouldPropagate)
            }
            if v == .v7NoFill { CMSetAttachment(b, key: kCMSampleBufferAttachmentKey_FillDiscontinuitiesWithSilence, value: kCFBooleanFalse, attachmentMode: kCMAttachmentMode_ShouldPropagate) }
            samples.append(b)
          }
        }
        for b in samples {
          while !input.isReadyForMoreMediaData { usleep(1000) }
          guard input.append(b) else { throw NSError(domain: "append \(String(describing: w.error))", code: 2) }
        }
        input.markAsFinished()
        let done = DispatchSemaphore(value: 0)
        w.finishWriting { done.signal() }
        _ = done.wait(timeout: .now() + 20)
        guard w.status == .completed else { throw NSError(domain: "finish \(String(describing: w.error))", code: 3) }
        describeFile(v.rawValue, [UInt8](try Data(contentsOf: url)), srcUnits)
        readBack(v.rawValue, url)
      } catch { print("CPG-DIAG \(v.rawValue): error \(error)") }
      try? FileManager.default.removeItem(at: url)
    }
    try? FileManager.default.removeItem(at: s.url)
  }
}
