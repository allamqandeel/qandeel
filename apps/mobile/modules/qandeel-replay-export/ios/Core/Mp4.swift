import Foundation

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — the MP4 boxes the export reads and writes, pure (no AVFoundation), so the host tests prove
/// them byte for byte.
///
///   `aacTrack`  the server's AAC part as its own sample tables state it: every access unit (offset, size, media time),
///               the stated encoder delay (the edit list's `media_time`; nil when the file has none — then refused by
///               `AacPriming.delayOf`, never guessed), the AudioSpecificConfig, the rate and channels. Anything outside the
///               server's simple shape (one sound track, AAC-LC, units of 1024, one edit) is refused, never interpreted.
///   `Faststart` Android's `Faststart.kt`: `moov` before `mdat`, every chunk offset (`stco` / `co64`) shifted by its size.
enum Mp4 {
  enum Refusal: Error, Equatable { case bad(String) }

  struct Box: Equatable { let type: String; let offset: Int; let size: Int; let header: Int
    var body: Int { offset + header }
    var end: Int { offset + size }
  }

  struct AacUnit: Equatable { let offset: Int; let size: Int; let mediaTime: Int64 }

  struct AacTrack {
    let sampleRate: Int
    let channels: Int
    let config: [UInt8]
    /// The edit list's `media_time` (in samples: the media timescale is the rate), or nil when the file states none.
    let statedDelay: Int?
    let units: [AacUnit]
  }

  static func u16(_ b: [UInt8], _ o: Int) -> Int { Int(b[o]) << 8 | Int(b[o + 1]) }
  static func u32(_ b: [UInt8], _ o: Int) -> Int { Int(b[o]) << 24 | Int(b[o + 1]) << 16 | Int(b[o + 2]) << 8 | Int(b[o + 3]) }
  static func u64(_ b: [UInt8], _ o: Int) -> UInt64 { (0..<8).reduce(UInt64(0)) { $0 << 8 | UInt64(b[o + $1]) } }

  /// The boxes laid end to end in `b[from..<to]`; a box that runs past its parent is refused.
  static func children(_ b: [UInt8], _ from: Int, _ to: Int) throws -> [Box] {
    var out: [Box] = []
    var p = from
    while p + 8 <= to {
      var size = u32(b, p)
      var header = 8
      if size == 1 {
        guard p + 16 <= to else { throw Refusal.bad("box header") }
        let large = u64(b, p + 8)
        guard large <= UInt64(Int.max) else { throw Refusal.bad("box size") }
        size = Int(large); header = 16
      } else if size == 0 { size = to - p }
      let type = String(decoding: b[(p + 4)..<(p + 8)], as: UTF8.self)
      guard size >= header, p + size <= to else { throw Refusal.bad("box \(type)") }
      out.append(Box(type: type, offset: p, size: size, header: header))
      p += size
    }
    guard p == to else { throw Refusal.bad("trailing bytes") }
    return out
  }

  /// The box's body holds at least `bytes` (every fixed field and table read is checked first: a short box is refused).
  static func need(_ box: Box, _ bytes: Int) throws {
    guard bytes >= 0, box.body + bytes <= box.end else { throw Refusal.bad("short \(box.type)") }
  }

  static func one(_ boxes: [Box], _ type: String) throws -> Box {
    let found = boxes.filter { $0.type == type }
    guard found.count == 1 else { throw Refusal.bad("\(found.count) \(type)") }
    return found[0]
  }

  /// The sound track of an AAC file, from its own tables.
  static func aacTrack(_ b: [UInt8]) throws -> AacTrack {
    let moov = try one(children(b, 0, b.count), "moov")
    let sound = try children(b, moov.body, moov.end).filter { $0.type == "trak" }.filter { trak in
      guard let mdia = try? one(children(b, trak.body, trak.end), "mdia"),
            let hdlr = try? one(children(b, mdia.body, mdia.end), "hdlr"), hdlr.body + 12 <= hdlr.end else { return false }
      return String(decoding: b[(hdlr.body + 8)..<(hdlr.body + 12)], as: UTF8.self) == "soun"
    }
    guard sound.count == 1 else { throw Refusal.bad("\(sound.count) sound tracks") }
    let trak = sound[0]
    let trakKids = try children(b, trak.body, trak.end)
    let mdia = try one(trakKids, "mdia")
    let mdiaKids = try children(b, mdia.body, mdia.end)
    let mdhd = try one(mdiaKids, "mdhd")
    try need(mdhd, 24)
    let timescale = b[mdhd.body] == 1 ? u32(b, mdhd.body + 20) : u32(b, mdhd.body + 12)
    let minf = try one(mdiaKids, "minf")
    let stbl = try one(children(b, minf.body, minf.end), "stbl")
    let tables = try children(b, stbl.body, stbl.end)

    // The sample entry: one `mp4a`, its `esds`, its DecoderSpecificInfo (the AudioSpecificConfig).
    let stsd = try one(tables, "stsd")
    try need(stsd, 8)
    guard u32(b, stsd.body + 4) == 1 else { throw Refusal.bad("stsd entries") }
    let mp4a = try one(children(b, stsd.body + 8, stsd.end), "mp4a")
    try need(mp4a, 28)
    let esds = try one(children(b, mp4a.body + 28, mp4a.end), "esds")
    try need(esds, 4)
    let config = try decoderSpecificInfo(b, esds.body + 4, esds.end)
    let (objectType, rate, channels) = try audioSpecificConfig(config)
    guard objectType == 2 else { throw Refusal.bad("not AAC-LC") }
    guard timescale == rate else { throw Refusal.bad("media timescale") }

    // The edit list: one entry at the normal rate, or none at all (then the delay is unstated: refused by the caller).
    var statedDelay: Int?
    if let edts = trakKids.first(where: { $0.type == "edts" }) {
      let elst = try one(children(b, edts.body, edts.end), "elst")
      try need(elst, 8)
      guard u32(b, elst.body + 4) == 1 else { throw Refusal.bad("edit entries") }
      let v1 = b[elst.body] == 1
      try need(elst, v1 ? 28 : 20)
      let mediaTime = v1 ? Int64(bitPattern: u64(b, elst.body + 16)) : Int64(Int32(truncatingIfNeeded: u32(b, elst.body + 12)))
      let rateAt = elst.body + (v1 ? 24 : 16)
      guard mediaTime >= 0, u32(b, rateAt) == 0x0001_0000 else { throw Refusal.bad("edit") }
      statedDelay = Int(mediaTime)
    }

    // Sizes, chunks, times.
    let stsz = try one(tables, "stsz")
    try need(stsz, 12)
    let uniform = u32(b, stsz.body + 4)
    let count = u32(b, stsz.body + 8)
    guard count > 0 else { throw Refusal.bad("stsz") }
    if uniform == 0 { try need(stsz, 12 + 4 * count) }
    let sizes = (0..<count).map { uniform != 0 ? uniform : u32(b, stsz.body + 12 + 4 * $0) }

    let stts = try one(tables, "stts")
    try need(stts, 8)
    let sttsEntries = u32(b, stts.body + 4)
    try need(stts, 8 + 8 * sttsEntries)
    var deltas: [Int] = []
    for e in 0..<sttsEntries {
      let n = u32(b, stts.body + 8 + 8 * e), d = u32(b, stts.body + 12 + 8 * e)
      guard n <= count - deltas.count else { throw Refusal.bad("stts count") }
      deltas.append(contentsOf: repeatElement(d, count: n))
    }
    guard deltas.count == count else { throw Refusal.bad("stts count") }
    // Every unit is 1024 samples; only the last may be shorter (the encoder's final partial unit).
    guard deltas.dropLast().allSatisfy({ $0 == Int(AacPriming.unitSamples) }), let last = deltas.last, last > 0, last <= Int(AacPriming.unitSamples) else { throw Refusal.bad("stts") }

    var chunkOffsets: [Int] = []
    if let stco = tables.first(where: { $0.type == "stco" }) {
      try need(stco, 8)
      let n = u32(b, stco.body + 4)
      try need(stco, 8 + 4 * n)
      chunkOffsets = (0..<n).map { u32(b, stco.body + 8 + 4 * $0) }
    } else {
      let co64 = try one(tables, "co64")
      try need(co64, 8)
      let n = u32(b, co64.body + 4)
      try need(co64, 8 + 8 * n)
      chunkOffsets = try (0..<n).map {
        let v = u64(b, co64.body + 8 + 8 * $0)
        guard v <= UInt64(Int.max) else { throw Refusal.bad("co64") }
        return Int(v)
      }
    }
    let stsc = try one(tables, "stsc")
    try need(stsc, 8)
    let stscEntries = u32(b, stsc.body + 4)
    try need(stsc, 8 + 12 * stscEntries)
    let runs = (0..<stscEntries).map { (first: u32(b, stsc.body + 8 + 12 * $0), perChunk: u32(b, stsc.body + 12 + 12 * $0)) }
    guard let firstRun = runs.first, firstRun.first == 1 else { throw Refusal.bad("stsc") }

    var units: [AacUnit] = []
    units.reserveCapacity(count)
    var time: Int64 = 0
    for (i, chunkOffset) in chunkOffsets.enumerated() {
      let chunk = i + 1
      guard let run = runs.last(where: { $0.first <= chunk }) else { throw Refusal.bad("stsc") }
      var at = chunkOffset
      for _ in 0..<run.perChunk {
        let k = units.count
        guard k < count else { throw Refusal.bad("more samples than stsz") }
        guard at >= 0, at + sizes[k] <= b.count else { throw Refusal.bad("unit outside the file") }
        units.append(AacUnit(offset: at, size: sizes[k], mediaTime: time))
        at += sizes[k]
        time += Int64(deltas[k])
      }
    }
    guard units.count == count else { throw Refusal.bad("stsc count") }
    return AacTrack(sampleRate: rate, channels: channels, config: config, statedDelay: statedDelay, units: units)
  }

  /// The DecoderSpecificInfo (tag 5) inside the ES_Descriptor (tag 3) / DecoderConfigDescriptor (tag 4) of an `esds`.
  static func decoderSpecificInfo(_ b: [UInt8], _ from: Int, _ to: Int) throws -> [UInt8] {
    func descriptor(_ at: Int) throws -> (tag: UInt8, body: Int, end: Int) {
      guard at < to else { throw Refusal.bad("esds") }
      var p = at + 1, len = 0
      for _ in 0..<4 {
        guard p < to else { throw Refusal.bad("esds length") }
        let c = b[p]; p += 1
        len = len << 7 | Int(c & 0x7f)
        if c & 0x80 == 0 { break }
      }
      guard p + len <= to else { throw Refusal.bad("esds length") }
      return (b[at], p, p + len)
    }
    let es = try descriptor(from)
    guard es.tag == 3, es.body + 3 <= es.end else { throw Refusal.bad("ES_Descriptor") }
    let flags = b[es.body + 2]
    var p = es.body + 3
    if flags & 0x80 != 0 { p += 2 }
    if flags & 0x40 != 0 { guard p < es.end else { throw Refusal.bad("esds url") }; p += 1 + Int(b[p]) }
    if flags & 0x20 != 0 { p += 2 }
    let dc = try descriptor(p)
    guard dc.tag == 4, dc.body + 13 <= dc.end, b[dc.body] == 0x40 else { throw Refusal.bad("not MPEG-4 audio") }
    let dsi = try descriptor(dc.body + 13)
    guard dsi.tag == 5, dsi.end > dsi.body + 1 else { throw Refusal.bad("no AudioSpecificConfig") }
    return Array(b[dsi.body..<dsi.end])
  }

  /// The AudioSpecificConfig's object type, rate and channels (the plain form the server's encoder writes).
  static func audioSpecificConfig(_ c: [UInt8]) throws -> (objectType: Int, rate: Int, channels: Int) {
    let rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350]
    guard c.count >= 2 else { throw Refusal.bad("AudioSpecificConfig") }
    let objectType = Int(c[0] >> 3)
    let index = Int((c[0] & 0x07) << 1 | c[1] >> 7)
    let channels = Int((c[1] >> 3) & 0x0f)
    guard objectType != 31, index < rates.count, channels > 0 else { throw Refusal.bad("AudioSpecificConfig") }
    return (objectType, rates[index], channels)
  }

  /// Whether `moov` precedes `mdat` at the top level (faststart).
  static func moovFirst(_ b: [UInt8]) throws -> Bool {
    let top = try children(b, 0, b.count)
    guard let moov = top.firstIndex(where: { $0.type == "moov" }), let mdat = top.firstIndex(where: { $0.type == "mdat" }) else { throw Refusal.bad("no moov or mdat") }
    return moov < mdat
  }
}

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — MP4 "faststart" (WP0 §5 Container "MP4 / faststart"), Android's `Faststart.kt` in Swift:
/// moves `moov` before `mdat` and shifts every chunk offset (`stco` / `co64`) by `moov`'s size. Nothing else in the file
/// changes. `dst` is written whole (and synced) before `src` is deleted. AVAssetWriter writes `moov` last; its own
/// network optimisation is not used, so the copy and its peak storage are this function's, measured, as on Android.
enum Faststart {
  private static let containers: Set<String> = ["moov", "trak", "mdia", "minf", "stbl"]

  private static func put32(_ b: inout [UInt8], _ o: Int, _ v: UInt64) { for i in 0..<4 { b[o + i] = UInt8(truncatingIfNeeded: v >> (24 - 8 * UInt64(i))) } }
  private static func put64(_ b: inout [UInt8], _ o: Int, _ v: UInt64) { for i in 0..<8 { b[o + i] = UInt8(truncatingIfNeeded: v >> (56 - 8 * UInt64(i))) } }

  /// Shifts every chunk offset inside `b[from..<to]` by `delta`; returns how many were patched.
  static func patch(_ b: inout [UInt8], _ from: Int, _ to: Int, delta: UInt64) throws -> Int {
    var n = 0
    for box in try Mp4.children(b, from, to) {
      if containers.contains(box.type) { n += try patch(&b, box.body, box.end, delta: delta); continue }
      if box.type == "stco" {
        let count = Mp4.u32(b, box.body + 4)
        guard box.body + 8 + 4 * count <= box.end else { throw Mp4.Refusal.bad("stco") }
        for i in 0..<count {
          let q = box.body + 8 + 4 * i
          let v = UInt64(Mp4.u32(b, q)) + delta
          guard v <= 0xffff_ffff else { throw Mp4.Refusal.bad("stco overflow") }
          put32(&b, q, v)
        }
        n += count
      } else if box.type == "co64" {
        let count = Mp4.u32(b, box.body + 4)
        guard box.body + 8 + 8 * count <= box.end else { throw Mp4.Refusal.bad("co64") }
        for i in 0..<count { let q = box.body + 8 + 8 * i; put64(&b, q, Mp4.u64(b, q) + delta) }
        n += count
      }
    }
    return n
  }

  /// Rewrites `src` into `dst` with `moov` first; returns the number of chunk offsets patched (0: `moov` was already
  /// first, and `src` was renamed).
  static func apply(src: URL, dst: URL) throws -> Int {
    let input = try FileHandle(forReadingFrom: src)
    let length = Int(try input.seekToEnd())
    // The top level: read box headers only (the media data is never held in memory).
    var top: [Mp4.Box] = []
    var p = 0
    while p + 8 <= length {
      try input.seek(toOffset: UInt64(p))
      let h = [UInt8](try input.read(upToCount: 16) ?? Data())
      guard h.count >= 8 else { try? input.close(); throw Mp4.Refusal.bad("box header") }
      var size = Mp4.u32(h, 0), header = 8
      if size == 1 {
        guard h.count == 16 else { try? input.close(); throw Mp4.Refusal.bad("box header") }
        size = Int(clamping: Mp4.u64(h, 8)); header = 16
      } else if size == 0 { size = length - p }
      let type = String(decoding: h[4..<8], as: UTF8.self)
      guard size >= header, p + size <= length else { try? input.close(); throw Mp4.Refusal.bad("box \(type) at \(p)") }
      top.append(Mp4.Box(type: type, offset: p, size: size, header: header))
      p += size
    }
    guard p == length else { try? input.close(); throw Mp4.Refusal.bad("trailing bytes after the last box") }
    guard let moov = top.first(where: { $0.type == "moov" }) else { try? input.close(); throw Mp4.Refusal.bad("no moov") }
    guard let mdat = top.first(where: { $0.type == "mdat" }) else { try? input.close(); throw Mp4.Refusal.bad("no mdat") }
    if moov.offset < mdat.offset {
      try input.close()
      try FileManager.default.moveItem(at: src, to: dst)
      return 0
    }
    try input.seek(toOffset: UInt64(moov.offset))
    var mb = [UInt8](try input.read(upToCount: moov.size) ?? Data())
    guard mb.count == moov.size else { try? input.close(); throw Mp4.Refusal.bad("moov") }
    let patched = try patch(&mb, moov.header, mb.count, delta: UInt64(moov.size))
    FileManager.default.createFile(atPath: dst.path, contents: nil)
    let output = try FileHandle(forWritingTo: dst)
    do {
      try output.truncate(atOffset: 0)
      func copy(_ box: Mp4.Box) throws {
        try input.seek(toOffset: UInt64(box.offset))
        var left = box.size
        while left > 0 {
          let chunk = try input.read(upToCount: min(left, 1 << 20)) ?? Data()
          guard !chunk.isEmpty else { throw Mp4.Refusal.bad("short read") }
          try output.write(contentsOf: chunk)
          left -= chunk.count
        }
      }
      for box in top where box.offset < mdat.offset && box.type != "moov" { try copy(box) }
      try output.write(contentsOf: Data(mb))
      for box in top where box.offset >= mdat.offset && box.type != "moov" { try copy(box) }
      try output.synchronize()
      try output.close()
      try input.close()
    } catch {
      try? output.close(); try? input.close()
      try? FileManager.default.removeItem(at: dst)
      throw error
    }
    // Deleted only once closed (and only after dst is whole).
    try FileManager.default.removeItem(at: src)
    return patched
  }
}
