import Foundation

/// S8B-07 CP2-B (contract v0.2 FINAL §5; P-3) — `QANDEEL_REPLAY_EXPORT_SANITIZATION_V1` on iOS: the server's reference
/// rules (`apps/api/src/replay-media/export-sanitization.ts`) and Android's `ExportSanitizer.kt` in Swift, case for case,
/// applied IN PLACE to the faststarted file before it becomes the unsaved MP4, on the writer's finish queue (never the
/// main or JS thread).
///
/// Every byte it writes lies before `mdat` (in `moov`, or a top-level `free` / `skip` payload, zeroed): `mdat`, every
/// chunk offset and the file's length are untouched; nothing is re-encoded. An allow-list: times zeroed, mdhd language
/// `und`, hdlr names canonical, udta / meta / uuid and any other box not allowed where removal is allowed become `free` of
/// the same size (payload zeroed); anything unknown inside stbl, stsd or a sample entry is refused (no file is kept).
enum ExportSanitizer {
  static let contractId = "QANDEEL_REPLAY_EXPORT_SANITIZATION_V1"
  /// The movie header is read whole into memory: never more than this (CP2-B annex A).
  static let moovMaxBytes = 16 * 1024 * 1024

  /// `at`: the parent and box types of an UNKNOWN_BOX (structure names only, never content).
  struct Refused: Error, Equatable { let refusal: String; var at: String = "" }
  /// What the rewrite did: sizes and counts only.
  struct Report: Equatable { let moovBytes: Int; let freedBoxes: Int; let zeroedFreeBytes: Int; let millis: Int }

  private struct Box { let type: String; let start: Int; let header: Int; let size: Int; let body: Int; let children: [Box]? }

  private static let topAllowed: Set<String> = ["ftyp", "moov", "mdat", "free", "skip"]
  private static let removed: Set<String> = ["udta", "meta", "uuid"]
  private static let containers: Set<String> = ["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf", "udta", "mvex"]
  private static let visual: Set<String> = ["avc1"]
  private static let audio: Set<String> = ["mp4a"]
  private static let allowed: [String: Set<String>] = [
    "moov": ["mvhd", "trak", "free", "skip"],
    "trak": ["tkhd", "edts", "mdia", "free", "skip"],
    "edts": ["elst"],
    "mdia": ["mdhd", "hdlr", "minf", "free", "skip"],
    "minf": ["vmhd", "smhd", "dinf", "stbl", "free", "skip"],
    "dinf": ["dref"],
    "dref": ["url "],
    "stbl": ["stsd", "stts", "ctts", "stss", "sdtp", "cslg", "stsz", "stsc", "stco", "co64", "sgpd", "sbgp"],
    "stsd": visual.union(audio),
    // `chrm`: Apple's chroma location (AVAssetWriter writes it; a decoding parameter, no metadata): an 8-byte header and
    // one 16-bit field (GPAC's ChromaInfoBox), kept only at exactly chrmBytes and only when each of its two bytes is a
    // chroma-location code in chrmCodes (the Product Owner's D1 control, 2026-11-30).
    "avc1": ["avcC", "colr", "pasp", "btrt", "fiel", "clap", "chrm"],
    "mp4a": ["esds", "btrt", "chan"],
  ]
  private static let removableUnder: Set<String> = ["moov", "trak", "mdia", "minf"]
  static let chrmBytes = 10
  /// The chroma-location codes a `chrm` byte may hold: the six CoreMedia reads as a location of its own (Left, Center,
  /// TopLeft, Top, BottomLeft, Bottom: H.273's chroma_sample_loc_type 0…5), as Apple's own parser decodes them
  /// (`ReplayVideoWriterTests.testChrmHoldsOnlyAChromaLocationAsCoreMediaReadsIt` checks the set against CoreMedia on the
  /// real AVAssetWriter output on every run and fails if it differs). Anything else is UNKNOWN_BOX, DV 4:2:0 (255) included.
  /// Tightened from 0…7 after that test's first run (2026-11-30): CoreMedia gives 6 and 7 no location of their own.
  static let chrmCodes: ClosedRange<UInt8> = 0...5
  private static let handlerNames = ["vide": "VideoHandler", "soun": "SoundHandler"]
  /// ISO 639-2/T 'und', packed.
  static let mdhdUnd = ((Int(Character("u").asciiValue!) - 0x60) << 10) | ((Int(Character("n").asciiValue!) - 0x60) << 5) | (Int(Character("d").asciiValue!) - 0x60)

  private static func fourcc(_ b: [UInt8], _ at: Int) -> String { String(decoding: b[at..<at + 4], as: UTF8.self) }

  private static func read(_ b: [UInt8], _ from: Int, _ to: Int, _ depth: Int = 0) throws -> [Box] {
    guard depth <= 12 else { throw Refused(refusal: "STRUCTURE") }
    var out: [Box] = []
    var at = from
    while at < to {
      guard at + 8 <= to else { throw Refused(refusal: "STRUCTURE") }
      var size = Mp4.u32(b, at), header = 8
      if size == 1 {
        guard at + 16 <= to else { throw Refused(refusal: "STRUCTURE") }
        size = Int(clamping: Mp4.u64(b, at + 8)); header = 16
      }
      guard size >= header, at + size <= to else { throw Refused(refusal: "STRUCTURE") }
      let type = fourcc(b, at + 4), body = at + header, end = at + size
      var children: [Box]? = nil
      if containers.contains(type) {
        children = try read(b, body, end, depth + 1)
      } else if type == "stsd" || type == "dref" {
        guard body + 8 <= end else { throw Refused(refusal: "STRUCTURE") }
        let c = try read(b, body + 8, end, depth + 1)
        guard c.count == Mp4.u32(b, body + 4) else { throw Refused(refusal: "STRUCTURE") }
        children = c
      } else if visual.contains(type) || audio.contains(type) {
        let fields = visual.contains(type) ? 78 : 28
        guard body + fields <= end else { throw Refused(refusal: "STRUCTURE") }
        if audio.contains(type) && Mp4.u16(b, body + 8) != 0 { throw Refused(refusal: "STRUCTURE") }
        children = try read(b, body + fields, end, depth + 1)
      }
      out.append(Box(type: type, start: at, header: header, size: size, body: body, children: children))
      at = end
    }
    return out
  }

  private static func fill(_ b: inout [UInt8], _ from: Int, _ to: Int) { if to > from { for i in from..<to { b[i] = 0 } } }

  private static func zeroTimes(_ b: inout [UInt8], _ box: Box) throws {
    let v = Int(b[box.body])
    guard v == 0 || v == 1 else { throw Refused(refusal: "STRUCTURE") }
    let width = v == 1 ? 8 : 4
    guard box.body + 4 + 2 * width <= box.start + box.size else { throw Refused(refusal: "STRUCTURE") }
    fill(&b, box.body + 4, box.body + 4 + 2 * width)
  }

  /// The movie header's rewrite, in place, within `b[from..<to]` (exactly one `moov`); returns the boxes freed.
  static func sanitizeMovie(_ b: inout [UInt8], _ from: Int, _ to: Int) throws -> Int {
    guard to - from <= moovMaxBytes else { throw Refused(refusal: "MOOV_TOO_LARGE") }
    let boxes = try read(b, from, to)
    guard boxes.count == 1, let moov = boxes.first, moov.type == "moov" else { throw Refused(refusal: "STRUCTURE") }
    var freed = 0
    var unknown: [String] = []
    func visit(_ box: Box, _ parent: Box?) throws {
      if let parent = parent, let ok = allowed[parent.type], !ok.contains(box.type) {
        if removed.contains(box.type) || removableUnder.contains(parent.type) {
          for (i, c) in "free".utf8.enumerated() { b[box.start + 4 + i] = c }
          fill(&b, box.start + box.header, box.start + box.size)
          freed += 1
          return
        }
        unknown.append("\(parent.type)/\(box.type)")
        return
      }
      if box.type == "chrm"
        && (box.size != chrmBytes || !chrmCodes.contains(b[box.body]) || !chrmCodes.contains(b[box.body + 1])) {
        unknown.append("avc1/chrm"); return
      }
      if box.type == "mvhd" || box.type == "tkhd" || box.type == "mdhd" { try zeroTimes(&b, box) }
      if box.type == "mdhd" {
        let at = box.body + 4 + (b[box.body] == 1 ? 28 : 16)
        b[at] = UInt8(truncatingIfNeeded: mdhdUnd >> 8); b[at + 1] = UInt8(truncatingIfNeeded: mdhdUnd)
      }
      if box.type == "hdlr" {
        let at = box.body + 24, end = box.start + box.size
        guard at <= end else { throw Refused(refusal: "STRUCTURE") }
        let name = handlerNames[fourcc(b, box.body + 8)]
        fill(&b, at, end)
        if let name = name, name.utf8.count + 1 <= end - at { for (i, c) in name.utf8.enumerated() { b[at + i] = c } }
      }
      for c in box.children ?? [] { try visit(c, box) }
    }
    try visit(moov, nil)
    // Every unknown box is named at once (types only), then the file is refused.
    if !unknown.isEmpty { throw Refused(refusal: "UNKNOWN_BOX", at: unknown.joined(separator: ",")) }
    return freed
  }

  /// Sanitizes `url` in place: ftyp first, then free/skip, ONE moov, ONE mdat (faststart). The top-level free/skip
  /// payloads before mdat are zeroed and the movie header rewritten at its own offset; the length and mdat are untouched.
  static func apply(_ url: URL) throws -> Report {
    let t0 = DispatchTime.now().uptimeNanoseconds
    let f = try FileHandle(forUpdating: url)
    defer { try? f.close() }
    let length = Int(try f.seekToEnd())
    var top: [(type: String, start: Int, header: Int, size: Int)] = []
    var p = 0
    while p < length {
      guard p + 8 <= length else { throw Refused(refusal: "STRUCTURE") }
      try f.seek(toOffset: UInt64(p))
      let h = [UInt8](try f.read(upToCount: 16) ?? Data())
      guard h.count >= 8 else { throw Refused(refusal: "STRUCTURE") }
      var size = Mp4.u32(h, 0), header = 8
      if size == 1 {
        guard h.count == 16 else { throw Refused(refusal: "STRUCTURE") }
        size = Int(clamping: Mp4.u64(h, 8)); header = 16
      } else if size == 0 { size = length - p }
      guard size >= header, p + size <= length else { throw Refused(refusal: "STRUCTURE") }
      top.append((fourcc(h, 4), p, header, size))
      p += size
    }
    guard top.count >= 3, top[0].type == "ftyp" else { throw Refused(refusal: "STRUCTURE") }
    guard top.allSatisfy({ topAllowed.contains($0.type) }) else { throw Refused(refusal: "METADATA_PRESENT") }
    let moovs = top.filter { $0.type == "moov" }, mdats = top.filter { $0.type == "mdat" }
    guard moovs.count == 1, mdats.count == 1, let moov = moovs.first, let mdat = mdats.first else { throw Refused(refusal: "STRUCTURE") }
    guard moov.start < mdat.start else { throw Refused(refusal: "NOT_FASTSTART") }
    guard moov.size <= moovMaxBytes else { throw Refused(refusal: "MOOV_TOO_LARGE") }
    var zeroed = 0
    for box in top where box.start < mdat.start && (box.type == "free" || box.type == "skip") {
      let n = box.size - box.header
      if n > 0 { try f.seek(toOffset: UInt64(box.start + box.header)); try f.write(contentsOf: Data(count: n)); zeroed += n }
    }
    try f.seek(toOffset: UInt64(moov.start))
    var mb = [UInt8](try f.read(upToCount: moov.size) ?? Data())
    guard mb.count == moov.size else { throw Refused(refusal: "STRUCTURE") }
    let freed = try sanitizeMovie(&mb, 0, mb.count)
    try f.seek(toOffset: UInt64(moov.start))
    try f.write(contentsOf: Data(mb))
    guard Int(try f.seekToEnd()) == length else { throw Refused(refusal: "STRUCTURE") }
    try f.synchronize()
    return Report(moovBytes: mb.count, freedBoxes: freed, zeroedFreeBytes: zeroed, millis: Int((DispatchTime.now().uptimeNanoseconds - t0) / 1_000_000))
  }
}
