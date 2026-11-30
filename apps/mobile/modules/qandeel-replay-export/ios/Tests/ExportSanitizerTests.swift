import CryptoKit
import XCTest
@testable import QandeelReplayExportCore

/// S8B-07 CP2-B (P-3) — QANDEEL_REPLAY_EXPORT_SANITIZATION_V1 on iOS, case for case against Android's
/// `ExportSanitizerTest.kt` and the server's reference rewrite (`export-sanitization.ts`): the same dirty fixture (made by
/// the server's spec builder) and the same digest of its rewrite.
final class ExportSanitizerTests: XCTestCase {
  static let dirty = [UInt8](Data(base64Encoded:
    "AAAAGGZ0eXBpc29tAAACAGlzb21tcDQyAAAASGZyZWUwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAw" +
    "MDAwMDAwMDAwMDAwMDAwMDAwMDAwAAAEvm1vb3YAAABsbXZoZAAAAABfAAAAXwAAAAAAA+gAAAu4AAEAAAEAAAAAAAAAAAAAAAAB" +
    "AAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAImdHJhawAAAFx0" +
    "a2hkAAAAB18AAABfAAAAAAAAAQAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAA" +
    "QAAAAALQAAAFAAAAAAAAJGVkdHMAAAAcZWxzdAAAAAAAAAABAAAIAAAAAAAAAQAAAAABgm1kaWEAAAAgbWRoZAAAAABfAAAAXwAA" +
    "AAAAPAAAAAgAFccAAAAAADFoZGxyAAAAAAAAAAB2aWRlAAAAAAAAAAAAAAAAQ29yZSBNZWRpYSBWaWRlbwAAAAEpbWluZgAAABR2" +
    "bWhkAAAAAQAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAA6XN0YmwAAAB1c3RzZAAAAAAAAAAB" +
    "AAAAZWF2YzEAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAC0AUAAEgAAABIAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
    "AAAAAAAAAAAY//8AAAAPYXZjQwFNQCj/4AAAAAAYc3R0cwAAAAAAAAABAAAABAAAAgAAAAAkc3RzegAAAAAAAAAAAAAABAAAACAA" +
    "AAAgAAAAIAAAACAAAAAcc3RzYwAAAAAAAAABAAAAAQAAAAQAAAABAAAAFHN0Y28AAAAAAAAAAQAABSYAAAAcdWR0YQAAABSpdG9v" +
    "TGF2ZjYxLjcuMTAwAAACCHRyYWsAAABcdGtoZAAAAAdfAAAAXwAAAAAAAAIAAAAAAAAQAAAAAAAAAAAAAAAAAAEAAAAAAQAAAAAA" +
    "AAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQAAEAAAAAAAAAEAAAAA" +
    "AWRtZGlhAAAAIG1kaGQAAAAAXwAAAF8AAAAAALuAAAAQABXHAAAAAAAxaGRscgAAAAAAAAAAc291bgAAAAAAAAAAAAAAAENvcmUg" +
    "TWVkaWEgQXVkaW8AAAABC21pbmYAAAAQc21oZAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAA" +
    "z3N0YmwAAABbc3RzZAAAAAAAAAABAAAAS21wNGEAAAAAAAAAAQAAAAAAAAAAAAEAEAAAAAC7gAAAAAAAJ2VzZHMAAAAAAxkAAQAE" +
    "EUAVAAAAAAD6AAAA+gAFAhGIBgECAAAAGHN0dHMAAAAAAAAAAQAAAAQAAAQAAAAAJHN0c3oAAAAAAAAAAAAAAAQAAAAMAAAADQAA" +
    "AA4AAAAPAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAAEAAAAAQAAABRzdGNvAAAAAAAAAAEAAAWmAAAAHHVkdGEAAAAUqXRvb0xhdmY2" +
    "MS43LjEwMAAAABx1ZHRhAAAAFG1ldGEAAAAAAAAAAAAAAAAAAAC+bWRhdPiVL4r/KoOoWapH8zrbc0QUEhQ8OYKuDn7FfUnQunMg" +
    "DhPa7s7XX7+tJtgmWw2Cbe0AS7/HUnapPN1sZuP9crjImOF82QQNYzumQ+EDrac8nTqUVm5stA6TMH0osldyJ0bK/jaGffdQFNct" +
    "ys6J/gU7pQENkcS/kXYxuV6mF/aqKlnS6w861yMmXTXQ0bYIUwuySNPZvzi5znTWtxu0OjEeVx+R+V3OWjgT1cIxmxJBEE8EMEnP"
  )!)
  static let cleanSha256 = "9f3dee61ed519a4624014c07a648f8c9fb9596dc8083d57a1f7d7b4c78921b2c"
  static let mdatAt = 1310

  private func sha(_ b: [UInt8]) -> String { SHA256.hash(data: Data(b)).map { String(format: "%02x", $0) }.joined() }
  private func file(_ b: [UInt8]) throws -> URL {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("sanitize-\(UUID().uuidString).mp4")
    try Data(b).write(to: url)
    return url
  }
  private func refusal(_ b: [UInt8]) throws -> String? {
    let url = try file(b)
    defer { try? FileManager.default.removeItem(at: url) }
    do { _ = try ExportSanitizer.apply(url); return nil } catch let r as ExportSanitizer.Refused { return r.refusal }
  }
  private func index(_ b: [UInt8], _ s: String) -> Int {
    let n = [UInt8](s.utf8)
    return (0...(b.count - n.count)).first { Array(b[$0..<$0 + n.count]) == n }!
  }

  func testTheRewriteIsTheServersByteForByteInPlaceAtTheSameSizeMdatUntouched() throws {
    let d = Self.dirty
    let url = try file(d)
    defer { try? FileManager.default.removeItem(at: url) }
    let report = try ExportSanitizer.apply(url)
    let clean = [UInt8](try Data(contentsOf: url))
    XCTAssertEqual(clean.count, d.count)
    XCTAssertEqual(sha(clean), Self.cleanSha256)
    XCTAssertEqual(Array(clean[Self.mdatAt...]), Array(d[Self.mdatAt...]))
    XCTAssertEqual(report.freedBoxes, 3) // the movie's udta and each track's udta
    _ = try ExportSanitizer.apply(url)
    XCTAssertEqual(sha([UInt8](try Data(contentsOf: url))), Self.cleanSha256, "a sanitized file is left as it is")
  }

  func testItRefusesWhatItMayNotGuessAt() throws {
    let d = Self.dirty
    var odd = d
    let stco = index(d, "stco")
    for (i, c) in "xxxx".utf8.enumerated() { odd[stco + i] = c }
    XCTAssertEqual(try refusal(odd), "UNKNOWN_BOX")
    XCTAssertEqual(try refusal(d + [0, 0, 0, 8] + [UInt8]("uuid".utf8)), "METADATA_PRESENT")
    let moovAt = index(d, "moov") - 4
    let late = Array(d[0..<moovAt]) + Array(d[Self.mdatAt...]) + Array(d[moovAt..<Self.mdatAt])
    XCTAssertEqual(try refusal(late), "NOT_FASTSTART")
    XCTAssertNotNil(try refusal(Array(d[0..<20])), "a truncated file was accepted")
  }

  /// The fixture with a `chrm` (8-byte header, [hi, lo], then size - 10 zero bytes) appended to the video sample entry:
  /// avc1 and each of its ancestors grow by its size (the sanitizer reads no chunk offset).
  private func withChrm(_ hi: UInt8, _ lo: UInt8, size: Int = 10) -> [UInt8] {
    let d = Self.dirty
    var heads: [Int] = []
    for t in ["moov", "trak", "mdia", "minf", "stbl", "stsd", "avc1"] {
      let from = (heads.last ?? 0) + 4, n = [UInt8](t.utf8)
      heads.append((from...(d.count - 4)).first { Array(d[$0..<$0 + 4]) == n }! - 4)
    }
    let end = heads.last! + Mp4.u32(d, heads.last!)
    var out = d
    for h in heads {
      let v = Mp4.u32(out, h) + size
      for i in 0..<4 { out[h + i] = UInt8(truncatingIfNeeded: v >> (24 - 8 * i)) }
    }
    let chrm: [UInt8] = [0, 0, 0, UInt8(size)] + [UInt8]("chrm".utf8) + [hi, lo] + [UInt8](repeating: 0, count: size - 10)
    return Array(out[0..<end]) + chrm + Array(out[end...])
  }

  /// S8B-07 CP2-B D1: `chrm` is kept only at ten bytes holding two chroma-location codes (the set itself is derived from
  /// CoreMedia on the real AVAssetWriter output: ReplayVideoWriterTests.testChrmHoldsOnlyAChromaLocationAsCoreMediaReadsIt).
  func testChrmIsKeptOnlyAtTenBytesHoldingTwoChromaLocationCodes() throws {
    for hi in ExportSanitizer.chrmCodes { for lo in ExportSanitizer.chrmCodes {
      let d = withChrm(hi, lo)
      let url = try file(d)
      defer { try? FileManager.default.removeItem(at: url) }
      _ = try ExportSanitizer.apply(url)
      let clean = [UInt8](try Data(contentsOf: url))
      XCTAssertEqual(clean.count, d.count)
      let at = index(clean, "chrm")
      XCTAssertEqual([clean[at + 4], clean[at + 5]], [hi, lo], "chrm kept with its two codes")
    } }
    for (hi, lo) in [(6, 0), (0, 7), (8, 0), (0, 8), (0, 0xff), (0xff, 0xff), (0x51, 0x41), (0x80, 1), (1, 0x7f)] as [(UInt8, UInt8)] {
      let url = try file(withChrm(hi, lo))
      defer { try? FileManager.default.removeItem(at: url) }
      XCTAssertThrowsError(try ExportSanitizer.apply(url), "chrm (\(hi), \(lo))") {
        XCTAssertEqual($0 as? ExportSanitizer.Refused, ExportSanitizer.Refused(refusal: "UNKNOWN_BOX", at: "avc1/chrm"))
      }
    }
    XCTAssertEqual(try refusal(withChrm(0, 0, size: 12)), "UNKNOWN_BOX")
  }
}
