import Accelerate
import AVFoundation
import CoreMedia
import CoreVideo
import Foundation
import VideoToolbox

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — the frame's pixels on the encoder's input: RGBA_8888 (the shared renderer's readback,
/// premultiplied, row 0 the image's top) into a BGRA pixel buffer, channel for channel. Row 0 stays the top (a pixel
/// buffer's row 0 is its top, as Skia's is). The encoder takes the colour and ignores alpha, as Android's draw does.
enum PixelRule {
  struct Refused: Error {}

  static func bgra(fromRgba src: UnsafeRawPointer, width: Int, height: Int, to dst: UnsafeMutableRawPointer, rowBytes: Int) throws {
    guard width > 0, height > 0, rowBytes >= width * 4 else { throw Refused() }
    var s = vImage_Buffer(data: UnsafeMutableRawPointer(mutating: src), height: vImagePixelCount(height), width: vImagePixelCount(width), rowBytes: width * 4)
    var d = vImage_Buffer(data: dst, height: vImagePixelCount(height), width: vImagePixelCount(width), rowBytes: rowBytes)
    let map: [UInt8] = [2, 1, 0, 3]
    guard vImagePermuteChannels_ARGB8888(&s, &d, map, vImage_Flags(kvImageNoFlags)) == kvImageNoError else { throw Refused() }
  }
}

/// S8B-07 CP2-A.2 CP-β.4 (iOS) — one export's hardware H.264 encode and MP4 mux: Android's `ReplayVideoEncoder.kt` on
/// VideoToolbox and AVAssetWriter, behind the same module interface (`native.ts`), production-shaped by the same rules
/// (the PO's Q-2 – Q-5, 2026-11-29):
///  - the phone's HARDWARE H.264 encoder only (`RequireHardwareAcceleratedVideoEncoder`, then read back; a software
///    fallback is refused, and before iOS 17.4 the platform cannot say which encoder is hardware, so there is none:
///    fail-closed, as Android before API 29), VBR at the ceiling's average, Main profile at Level 4.0, no frame reordering;
///  - a frame arrives as the export worker's RGBA pixels, copied at once into one of a few fixed slots (a bounded queue:
///    `whenFree` says when one is free), then converted and encoded on this writer's OWN queue (`qrx-video`) — never the
///    UI thread, never the JS thread;
///  - B′0: `repeat` encodes the last converted pixel buffer again, exactly (the same buffer), at a later time;
///  - the audio is the server's video-grade AAC, copied access unit by access unit (never re-encoded), read from each
///    part's own sample tables (`Mp4.aacTrack`), re-timed by its own stated encoder delay (`AacPriming`), each unit placed
///    at its part's start on the presentation clock, each part deleted once muxed (CP-β.3);
///  - a watchdog queue of its own (and the thermal notification, through `heat`) stops the export at SEVERE heat or when
///    no frame was accepted or encoded for `ExportWatch.stallMs` — even while a conversion or the encoder never returns:
///    it deletes the files at once, says why (`onStop`), and releases the encoder and the writer from a thread of its own;
///  - the MP4 is written to `<out>.partial`; `finish` keeps it only when the encoder ended cleanly AND every frame put in
///    came out (`framesOut == framesIn`), then faststarts it into `<out>.ready`. Only `commit` makes `<out>`;
///  - `cancel` (the person, a live call, any failure) deletes everything of this export and returns at once.
/// Nothing about the Replay's content is logged or returned: only counts, sizes and timings.
final class ReplayVideoWriter {
  /// CP-β.3: one part of the server's audio, and where it starts on the video's timeline.
  struct AudioPart { let file: URL; let startUs: Int64 }

  struct Options {
    let width: Int
    let height: Int
    let fps: Int
    let bitrateCeiling: Int
    let iframeSec: Double
    let audio: [AudioPart]
    /// Always true in the app (the module never sets it). Only this package's own tests encode without the hardware
    /// requirement, on a host or simulator that may have no hardware encoder; every other rule is the same.
    var hardwareOnly: Bool = true
  }

  struct Refused: Error, Equatable { let reason: String }

  /// The bounded frame queue: frames in flight between the worker and the encoder (3 × 3.7 MB at 720 × 1280).
  static let slots = 3
  static let waitS: Double = 10
  static let eosWaitS: Double = 30
  static let hardwareName = "VideoToolbox H.264 (hardware)"

  private let out: URL
  private let partial: URL
  private let ready: URL
  private let o: Options
  private let thermal: () -> Int
  private let onStop: (String) -> Void
  let encoderName: String

  private let session: VTCompressionSession
  private let writer: AVAssetWriter
  private let videoQueue = DispatchQueue(label: "qrx-video")
  private let muxQueue = DispatchQueue(label: "qrx-mux")
  private let watchQueue = DispatchQueue(label: "qrx-watch")
  private var watch: DispatchSourceTimer?
  private let frameBytes: Int

  // The audio (the mux queue only, after init).
  private let audioFormat: CMFormatDescription?
  private let audioRate: Int
  /// The first part's stated delay (each part states its own, and each is checked against its own).
  private let audioDelay: Int
  private let partDelays: [Int]
  private let audioShiftsUs: [Int64]
  private var currentPart: Mp4.AacTrack?
  private var currentBytes: [UInt8] = []
  private var audioPart = 0
  private var unitIndex = 0
  private var lastAudioUs: Int64 = -1

  // The mux (the mux queue only).
  private var videoInput: AVAssetWriterInput?
  private var audioInput: AVAssetWriterInput?
  private var started = false
  private var videoFinished = false
  /// RECOVERY-01 Task 11 (first physical iPhone export): the audio input is marked finished the moment its last unit is
  /// written. While it stays open with nothing more to give, the writer holds the VIDEO input not-ready to keep its
  /// interleaving, so a video that outlasts the audio stalled near its end and the export was stopped.
  private var audioFinished = false

  // The render side (the video queue only).
  private var lastBuffer: CVPixelBuffer?

  // Shared state, under `lock`.
  private let lock = NSLock()
  private var free: [UnsafeMutableRawPointer] = []
  private let allSlots: [UnsafeMutableRawPointer]
  private var waiters: [(String?) -> Void] = []
  private var stopped: String?
  private var expecting = true
  private var closing = false
  private var released = false
  private var error: String?
  private var lastProgressNs = DispatchTime.now().uptimeNanoseconds
  private var lastPtsIn: Int64 = -1
  private var uploaded = false
  private var nonMonotonic = 0
  private var framesIn = 0
  private var framesOut = 0
  private var bytesOut = 0
  private var audioUnits = 0
  private var primingDropped = 0
  private var primingCarried = 0
  private var tailDropped = 0

  init(out: URL, options o: Options, thermal: @escaping () -> Int, onStop: @escaping (String) -> Void) throws {
    guard o.width > 0, o.height > 0, o.fps > 0, o.bitrateCeiling > 0, o.iframeSec > 0 else { throw Refused(reason: "bad export options") }
    // The audio first: every part is read and checked before anything is encoded — a part that does not state its
    // encoder delay, or is not the first part's stream, is refused (CP-β.3). Only the first part stays loaded.
    let ordered = zip(o.audio, o.audio.dropFirst()).allSatisfy { $1.startUs > $0.startUs }
    guard o.audio.isEmpty || (o.audio[0].startUs == 0 && ordered) else { throw Refused(reason: "bad audio parts") }
    var first: Mp4.AacTrack?
    var firstBytes: [UInt8] = []
    var delays: [Int] = []
    var shifts: [Int64] = []
    for part in o.audio {
      let (track, bytes) = try Self.loadPart(part.file)
      let delay = try AacPriming.delayOf(stated: track.statedDelay, sampleRate: track.sampleRate)
      // The units are read from the file's own tables: its first unit is at 0, so the whole stated delay is removed.
      shifts.append(try AacPriming.remainingUs(firstUnitUs: 0, delaySamples: delay, sampleRate: track.sampleRate))
      delays.append(delay)
      if let head = first {
        guard AacPriming.sameStream(rateA: head.sampleRate, channelsA: head.channels, configA: head.config,
                                    rateB: track.sampleRate, channelsB: track.channels, configB: track.config) else { throw Refused(reason: "the audio parts are not one stream") }
      } else { first = track; firstBytes = bytes }
    }
    self.audioFormat = try o.audio.first.map { try Self.platformFormat($0.file) }
    self.audioRate = first?.sampleRate ?? 0
    self.audioDelay = delays.first ?? 0
    self.partDelays = delays
    self.audioShiftsUs = shifts
    self.currentPart = first
    self.currentBytes = firstBytes

    let partialFile = ReplayExportFiles.partialOf(out)
    let readyFile = ReplayExportFiles.readyOf(out)
    let fm = FileManager.default
    for f in [partialFile, readyFile, out] { try? fm.removeItem(at: f) }
    try fm.createDirectory(at: out.deletingLastPathComponent(), withIntermediateDirectories: true)
    let made = try Self.makeSession(width: o.width, height: o.height, hardwareOnly: o.hardwareOnly)
    let assetWriter: AVAssetWriter
    do {
      try Self.configure(made, o)
      assetWriter = try AVAssetWriter(outputURL: partialFile, fileType: .mp4)
    } catch {
      VTCompressionSessionInvalidate(made)
      throw error
    }
    assetWriter.shouldOptimizeForNetworkUse = false // faststart is `Faststart`'s, measured (as on Android)

    self.out = out
    self.partial = partialFile
    self.ready = readyFile
    self.o = o
    self.thermal = thermal
    self.onStop = onStop
    self.frameBytes = o.width * o.height * 4
    self.encoderName = o.hardwareOnly ? Self.hardwareName : "VideoToolbox H.264 (test: hardware not required)"
    self.session = made
    self.writer = assetWriter
    let slots = (0..<Self.slots).map { _ in UnsafeMutableRawPointer.allocate(byteCount: o.width * o.height * 4, alignment: 64) }
    self.allSlots = slots
    self.free = slots
    let timer = DispatchSource.makeTimerSource(queue: watchQueue)
    timer.schedule(deadline: .now() + .milliseconds(Int(ExportWatch.periodMs)), repeating: .milliseconds(Int(ExportWatch.periodMs)))
    timer.setEventHandler { [weak self] in self?.check() }
    watch = timer
    timer.resume()
  }

  deinit {
    watch?.cancel()
    allSlots.forEach { $0.deallocate() }
  }

  // ── the encoder ──────────────────────────────────────────────────────────────────────────────────────────────────

  /// A VideoToolbox H.264 session that takes BGRA pixel buffers; with `hardwareOnly`, a hardware encoder or nothing.
  static func makeSession(width: Int, height: Int, hardwareOnly: Bool) throws -> VTCompressionSession {
    var spec: [String: Any] = [:]
    if hardwareOnly {
      guard #available(iOS 17.4, macOS 10.9, *) else { throw Refused(reason: "no hardware H.264 encoder (software fallback refused)") }
      spec[kVTVideoEncoderSpecification_RequireHardwareAcceleratedVideoEncoder as String] = true
    }
    let attributes: [String: Any] = [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: width,
      kCVPixelBufferHeightKey as String: height,
      kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
    ]
    var made: VTCompressionSession?
    let status = VTCompressionSessionCreate(allocator: kCFAllocatorDefault, width: Int32(width), height: Int32(height), codecType: kCMVideoCodecType_H264,
                                            encoderSpecification: spec as CFDictionary, imageBufferAttributes: attributes as CFDictionary,
                                            compressedDataAllocator: nil, outputCallback: nil, refcon: nil, compressionSessionOut: &made)
    guard status == noErr, let session = made else { throw Refused(reason: hardwareOnly ? "no hardware H.264 encoder (software fallback refused)" : "no H.264 encoder") }
    if hardwareOnly, #available(iOS 17.4, macOS 10.9, *) {
      // Read back, never assumed: the session says it is on the hardware encoder.
      var using: CFBoolean?
      let read = VTSessionCopyProperty(session, key: kVTCompressionPropertyKey_UsingHardwareAcceleratedVideoEncoder, allocator: kCFAllocatorDefault, valueOut: &using)
      guard read == noErr, let using, CFBooleanGetValue(using) else {
        VTCompressionSessionInvalidate(session)
        throw Refused(reason: "no hardware H.264 encoder (software fallback refused)")
      }
    }
    return session
  }

  /// Main@4.0, VBR at the ceiling's average, the GOP, no reordering (presentation = decode order, as on Android).
  static func configure(_ s: VTCompressionSession, _ o: Options) throws {
    func set(_ key: CFString, _ value: CFTypeRef, _ refusal: String) throws {
      guard VTSessionSetProperty(s, key: key, value: value) == noErr else { throw Refused(reason: refusal) }
    }
    try set(kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_Main_4_0, "the encoder has no Main profile at Level 4.0")
    try set(kVTCompressionPropertyKey_RealTime, kCFBooleanFalse, "the encoder refused offline encoding")
    try set(kVTCompressionPropertyKey_AllowFrameReordering, kCFBooleanFalse, "the encoder refused no reordering")
    try set(kVTCompressionPropertyKey_AverageBitRate, NSNumber(value: o.bitrateCeiling), "the encoder refused the bit rate")
    try set(kVTCompressionPropertyKey_ExpectedFrameRate, NSNumber(value: o.fps), "the encoder refused the frame rate")
    try set(kVTCompressionPropertyKey_MaxKeyFrameIntervalDuration, NSNumber(value: o.iframeSec), "the encoder refused the GOP")
    try set(kVTCompressionPropertyKey_MaxKeyFrameInterval, NSNumber(value: Int((o.iframeSec * Double(o.fps)).rounded())), "the encoder refused the GOP")
    guard VTCompressionSessionPrepareToEncodeFrames(s) == noErr, VTCompressionSessionGetPixelBufferPool(s) != nil else { throw Refused(reason: "the encoder takes no pixel buffers") }
  }

  /// D-7's encoder facts: a hardware encoder at all (probed at a standard size), the export's size, Main@4.0, pixel input.
  static func probe(width: Int, height: Int) -> (encoder: String?, mainProfileLevel4: Bool, frameInput: Bool, sizeSupported: Bool) {
    guard let any = try? makeSession(width: 640, height: 480, hardwareOnly: true) else { return (nil, false, false, false) }
    VTCompressionSessionInvalidate(any)
    guard let sized = try? makeSession(width: width, height: height, hardwareOnly: true) else { return (hardwareName, false, false, false) }
    defer { VTCompressionSessionInvalidate(sized) }
    let main = VTSessionSetProperty(sized, key: kVTCompressionPropertyKey_ProfileLevel, value: kVTProfileLevel_H264_Main_4_0) == noErr
    let input = VTCompressionSessionPrepareToEncodeFrames(sized) == noErr && VTCompressionSessionGetPixelBufferPool(sized) != nil
    return (hardwareName, main, input, true)
  }

  // ── frames (called on the JS thread; the work runs on the video queue) ───────────────────────────────────────────

  /// `then(nil)` once a slot is free, or `then(reason)` once the export is stopped.
  func whenFree(_ then: @escaping (String?) -> Void) {
    lock.lock()
    let answer = stopped
    let now = answer != nil || !free.isEmpty
    if !now { waiters.append(then) }
    lock.unlock()
    if now { then(answer) }
  }

  private func takeSlot(_ ptsUs: Int64) throws -> UnsafeMutableRawPointer {
    lock.lock()
    defer { lock.unlock() }
    if let s = stopped { throw Refused(reason: s) }
    if let e = error { throw Refused(reason: e) }
    if ptsUs <= lastPtsIn { nonMonotonic += 1; throw Refused(reason: "presentation time must increase") }
    guard let slot = free.popLast() else { throw Refused(reason: "no free slot (await ready)") }
    lastPtsIn = ptsUs
    lastProgressNs = DispatchTime.now().uptimeNanoseconds
    return slot
  }

  private func giveBack(_ slot: UnsafeMutableRawPointer) {
    lock.lock()
    free.append(slot)
    let next = waiters.isEmpty ? nil : waiters.removeFirst()
    lock.unlock()
    next?(nil)
  }

  private var isClosing: Bool { lock.lock(); defer { lock.unlock() }; return closing }

  private func progress() { lock.lock(); lastProgressNs = DispatchTime.now().uptimeNanoseconds; lock.unlock() }

  /// One drawn frame: its RGBA pixels, copied now; converted and encoded on the video queue.
  func frameRgba(_ pixels: UnsafeRawPointer, byteLength: Int, ptsUs: Int64) throws {
    guard byteLength == frameBytes else { throw Refused(reason: "a frame is \(o.width) x \(o.height) RGBA") }
    let slot = try takeSlot(ptsUs)
    slot.copyMemory(from: pixels, byteCount: frameBytes)
    lock.lock(); uploaded = true; lock.unlock()
    videoQueue.async { [self] in
      defer { giveBack(slot) }
      if isClosing { return }
      do {
        let buffer = try pixelBuffer(slot)
        lastBuffer = buffer
        try encode(buffer, ptsUs)
      } catch { fail("render") }
    }
  }

  /// B′0: the last converted frame again, exactly, at `ptsUs`.
  func repeatFrame(_ ptsUs: Int64) throws {
    lock.lock(); let any = uploaded; lock.unlock()
    guard any else { throw Refused(reason: "nothing to repeat") }
    let slot = try takeSlot(ptsUs)
    videoQueue.async { [self] in
      defer { giveBack(slot) }
      if isClosing { return }
      guard let buffer = lastBuffer else { fail("render"); return }
      do { try encode(buffer, ptsUs) } catch { fail("render") }
    }
  }

  private func pixelBuffer(_ slot: UnsafeMutableRawPointer) throws -> CVPixelBuffer {
    guard let pool = VTCompressionSessionGetPixelBufferPool(session) else { throw Refused(reason: "no pixel buffer pool") }
    var made: CVPixelBuffer?
    guard CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &made) == kCVReturnSuccess, let buffer = made else { throw Refused(reason: "no pixel buffer") }
    CVPixelBufferLockBaseAddress(buffer, [])
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    guard let base = CVPixelBufferGetBaseAddress(buffer) else { throw Refused(reason: "no pixel buffer memory") }
    try PixelRule.bgra(fromRgba: slot, width: o.width, height: o.height, to: base, rowBytes: CVPixelBufferGetBytesPerRow(buffer))
    return buffer
  }

  private func encode(_ buffer: CVPixelBuffer, _ ptsUs: Int64) throws {
    let status = VTCompressionSessionEncodeFrame(session, imageBuffer: buffer, presentationTimeStamp: CMTime(value: ptsUs, timescale: 1_000_000),
                                                 duration: .invalid, frameProperties: nil, infoFlagsOut: nil) { [weak self] status, flags, sample in
      self?.encoded(status, flags, sample)
    }
    guard status == noErr else { throw Refused(reason: "encode") }
    lock.lock(); framesIn += 1; lastProgressNs = DispatchTime.now().uptimeNanoseconds; lock.unlock()
  }

  /// The encoder's output (its own thread): muxed on the mux queue, the server audio first up to this frame's time.
  private func encoded(_ status: OSStatus, _ flags: VTEncodeInfoFlags, _ sample: CMSampleBuffer?) {
    if isClosing { return }
    guard status == noErr, !flags.contains(.frameDropped), let sample, let format = CMSampleBufferGetFormatDescription(sample) else { fail("codec"); return }
    muxQueue.sync {
      if isClosing { return }
      do {
        if !started { try startMux(format) }
        let ptsUs = CMTimeConvertScale(CMSampleBufferGetPresentationTimeStamp(sample), timescale: 1_000_000, method: .roundHalfAwayFromZero).value
        try writeAudioUpTo(ptsUs)
        guard let input = videoInput, waitReady(input), writer.status == .writing, input.append(sample) else { throw Refused(reason: "mux write") }
        lock.lock(); framesOut += 1; bytesOut += CMSampleBufferGetTotalSampleSize(sample); lastProgressNs = DispatchTime.now().uptimeNanoseconds; lock.unlock()
      } catch { fail(started ? "mux write" : "mux start") }
    }
  }

  /// The writer's tracks, on the first encoded frame (its format is known only then), as Android's `onOutputFormatChanged`.
  private func startMux(_ format: CMFormatDescription) throws {
    let video = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: format)
    video.expectsMediaDataInRealTime = false
    guard writer.canAdd(video) else { throw Refused(reason: "mux start") }
    writer.add(video)
    if let audioFormat {
      let audio = AVAssetWriterInput(mediaType: .audio, outputSettings: nil, sourceFormatHint: audioFormat)
      audio.expectsMediaDataInRealTime = false
      guard writer.canAdd(audio) else { throw Refused(reason: "mux start") }
      writer.add(audio)
      audioInput = audio
    }
    guard writer.startWriting() else { throw Refused(reason: "mux start") }
    writer.startSession(atSourceTime: .zero)
    videoInput = video
    started = true
  }

  /// Bounded: an input that never becomes ready is the watchdog's stall, never a wait forever.
  private func waitReady(_ input: AVAssetWriterInput) -> Bool {
    let deadline = DispatchTime.now().uptimeNanoseconds + UInt64(Self.waitS * 1e9)
    while !input.isReadyForMoreMediaData {
      if isClosing || DispatchTime.now().uptimeNanoseconds > deadline { return false }
      usleep(2_000)
    }
    return true
  }

  // ── the audio (the mux queue) ────────────────────────────────────────────────────────────────────────────────────

  static func loadPart(_ file: URL) throws -> (Mp4.AacTrack, [UInt8]) {
    let bytes = [UInt8](try Data(contentsOf: file, options: .mappedIfSafe))
    return (try Mp4.aacTrack(bytes), bytes)
  }

  /// The platform's own description of the server's AAC stream (its esds), the writer's audio track's format.
  static func platformFormat(_ file: URL) throws -> CMFormatDescription {
    let asset = AVURLAsset(url: file)
    guard let track = asset.tracks(withMediaType: .audio).first, track.formatDescriptions.count == 1 else { throw Refused(reason: "the audio is not AAC") }
    let format = track.formatDescriptions[0] as! CMFormatDescription
    guard CMFormatDescriptionGetMediaSubType(format) == kAudioFormatMPEG4AAC else { throw Refused(reason: "the audio is not AAC") }
    return format
  }

  /// The server audio, unit by unit and part after part, up to the video's `ptsUs`.
  private func writeAudioUpTo(_ ptsUs: Int64) throws {
    guard let input = audioInput, let format = audioFormat else { return }
    let rate = Int64(audioRate)
    while audioPart < o.audio.count {
      guard let track = currentPart else { throw Refused(reason: "mux audio") }
      if unitIndex >= track.units.count { try nextAudioPart(); continue }
      let unit = track.units[unitIndex]
      guard let local = AacPriming.retimedUs(unit.mediaTime * 1_000_000 / rate, shiftUs: audioShiftsUs[audioPart]) else {
        // CP-γ (CI, macOS host): the first part's priming is the track's pre-roll, carried before 0 with its trim stated
        // (and every unit states AAC's one-unit pre-roll, `audioSample`). A later part's priming and lead are dropped, as on
        // Android.
        if audioPart == 0 {
          let before = unit.mediaTime - Int64(partDelays[0])
          let sample = try Self.audioSample(currentBytes, unit, format, at: before, rate: audioRate)
          try Self.statesTrim(sample, samples: min(AacPriming.unitSamples, -before), rate: audioRate)
          guard waitReady(input), writer.status == .writing, input.append(sample) else { throw Refused(reason: "mux audio") }
          lock.lock(); primingCarried += 1; lastProgressNs = DispatchTime.now().uptimeNanoseconds; lock.unlock()
        } else {
          lock.lock(); primingDropped += 1; lock.unlock()
        }
        unitIndex += 1
        continue
      }
      let part = o.audio[audioPart]
      let length: Int64? = audioPart + 1 < o.audio.count ? o.audio[audioPart + 1].startUs - part.startUs : nil
      guard let t = try AacPriming.placedUs(localUs: local, startUs: part.startUs, lengthUs: length, sampleRate: audioRate) else {
        lock.lock(); tailDropped += 1; lock.unlock()
        unitIndex += 1
        continue
      }
      if t > ptsUs { return }
      guard t > lastAudioUs else { throw Refused(reason: "audio out of order") }
      // On the track's own clock, in samples: the part's start (whole milliseconds, so whole samples) plus the unit's place.
      let localSamples = unit.mediaTime - Int64(partDelays[audioPart])
      guard localSamples >= 0 else { throw Refused(reason: "mux audio") }
      let at = part.startUs * rate / 1_000_000 + localSamples
      let sample = try Self.audioSample(currentBytes, unit, format, at: at, rate: audioRate)
      guard waitReady(input), writer.status == .writing, input.append(sample) else { throw Refused(reason: "mux audio") }
      lastAudioUs = t
      unitIndex += 1
      lock.lock(); audioUnits += 1; lastProgressNs = DispatchTime.now().uptimeNanoseconds; lock.unlock()
    }
    // Every part is written to its end: the writer waits on the audio no more (see `audioFinished`).
    if !audioFinished { input.markAsFinished(); audioFinished = true }
  }

  /// The part just muxed is deleted at once (its storage is the next part's); the next one, if any, is loaded and re-read.
  private func nextAudioPart() throws {
    try? FileManager.default.removeItem(at: o.audio[audioPart].file)
    currentPart = nil
    currentBytes = []
    audioPart += 1
    unitIndex = 0
    if audioPart < o.audio.count {
      let (track, bytes) = try Self.loadPart(o.audio[audioPart].file)
      currentPart = track
      currentBytes = bytes
    }
  }

  /// CP-γ: the pre-roll unit states how much of its start is priming, so AVAssetWriter writes the server's own delay as
  /// the track's edit, as the server's file states it.
  static func statesTrim(_ sample: CMSampleBuffer, samples: Int64, rate: Int) throws {
    guard samples > 0, let trim = CMTimeCopyAsDictionary(CMTime(value: samples, timescale: CMTimeScale(rate)), allocator: kCFAllocatorDefault) else {
      throw Refused(reason: "mux audio")
    }
    CMSetAttachment(sample, key: kCMSampleBufferAttachmentKey_TrimDurationAtStart, value: trim, attachmentMode: kCMAttachmentMode_ShouldPropagate)
  }

  /// CP-γ (CI, macOS host): AAC's pre-roll — one unit decoded before the next is heard — stated as AVFoundation's own
  /// reading of the server's file states it (`GradualDecoderRefresh` 1, authoritative). Without it AVAssetWriter assumed priming of its
  /// own (2112) and added units (an edit at 960) whatever the trim; with it, the track is the server's units exactly, its
  /// edit the server's delay and its pre-roll the file's `roll` group, as Apple's own passthrough copy writes it.
  static let preRollKey = "IsGradualDecoderRefreshAuthoritative" as CFString
  static func statesPreRoll(_ sample: CMSampleBuffer) {
    CMSetAttachment(sample, key: kCMSampleBufferAttachmentKey_GradualDecoderRefresh, value: 1 as CFNumber, attachmentMode: kCMAttachmentMode_ShouldPropagate)
    CMSetAttachment(sample, key: preRollKey, value: kCFBooleanTrue, attachmentMode: kCMAttachmentMode_ShouldPropagate)
  }

  /// One access unit as a sample of the writer's audio track (its bytes copied, never decoded), its pre-roll stated.
  static func audioSample(_ bytes: [UInt8], _ unit: Mp4.AacUnit, _ format: CMFormatDescription, at: Int64, rate: Int) throws -> CMSampleBuffer {
    var made: CMBlockBuffer?
    guard CMBlockBufferCreateWithMemoryBlock(allocator: kCFAllocatorDefault, memoryBlock: nil, blockLength: unit.size, blockAllocator: kCFAllocatorDefault,
                                             customBlockSource: nil, offsetToData: 0, dataLength: unit.size, flags: kCMBlockBufferAssureMemoryNowFlag,
                                             blockBufferOut: &made) == kCMBlockBufferNoErr, let block = made else { throw Refused(reason: "mux audio") }
    let copied = bytes.withUnsafeBytes { raw in
      CMBlockBufferReplaceDataBytes(with: raw.baseAddress! + unit.offset, blockBuffer: block, offsetIntoDestination: 0, dataLength: unit.size)
    }
    guard copied == kCMBlockBufferNoErr else { throw Refused(reason: "mux audio") }
    var packet = AudioStreamPacketDescription(mStartOffset: 0, mVariableFramesInPacket: 0, mDataByteSize: UInt32(unit.size))
    var sample: CMSampleBuffer?
    guard CMAudioSampleBufferCreateReadyWithPacketDescriptions(allocator: kCFAllocatorDefault, dataBuffer: block, formatDescription: format, sampleCount: 1,
                                                               presentationTimeStamp: CMTime(value: at, timescale: CMTimeScale(rate)),
                                                               packetDescriptions: &packet, sampleBufferOut: &sample) == noErr, let sample else { throw Refused(reason: "mux audio") }
    statesPreRoll(sample)
    return sample
  }

  // ── the watchdog ─────────────────────────────────────────────────────────────────────────────────────────────────

  /// The thermal notification (the module forwards it): SEVERE stops the export at once.
  func heat(_ status: Int) { if ExportCapability.mustStop(thermalStatus: status) { stop("THERMAL") } }

  private func check() {
    let status = thermal()
    lock.lock()
    let since = Int64((DispatchTime.now().uptimeNanoseconds - lastProgressNs) / 1_000_000)
    let expectingFrames = expecting && stopped == nil
    lock.unlock()
    if let reason = ExportWatch.verdict(thermalStatus: status, sinceProgressMs: since, expectingFrames: expectingFrames) { stop(reason) }
  }

  private func fail(_ what: String) {
    lock.lock()
    if error == nil { error = what }
    let running = expecting
    lock.unlock()
    if running { stop("ENCODER") }
  }

  /// The watchdog's stop: the files go now, the reason is said, and the encoder is released from a thread of its own.
  func stop(_ reason: String) { if end(reason) { onStop(reason) } }

  /// Cancels the export (the person, a live call, any failure): everything is deleted; nothing is waited on.
  func cancel() { _ = end("CANCELLED") }

  private func end(_ reason: String) -> Bool {
    lock.lock()
    if stopped != nil { lock.unlock(); return false }
    stopped = reason
    expecting = false
    let pending = waiters
    waiters.removeAll()
    lock.unlock()
    discardFiles()
    pending.forEach { $0(reason) }
    let t = Thread { [self] in _ = release(); discardFiles() }
    t.name = "qrx-stop"
    t.start()
    return true
  }

  // ── the end ──────────────────────────────────────────────────────────────────────────────────────────────────────

  /// Runs `block` on `queue` and waits (bounded); whether it ran in time.
  private func bounded(_ queue: DispatchQueue, _ seconds: Double, _ block: @escaping () -> Void) -> Bool {
    let done = DispatchSemaphore(value: 0)
    queue.async { block(); done.signal() }
    return done.wait(timeout: .now() + seconds) == .success
  }

  /// Ends the encode (off the JS thread). Keeps the file only when everything that went in came out; then faststarts it.
  func finish() -> [String: Any?] {
    lock.lock()
    if let s = stopped { lock.unlock(); return failed(s) }
    expecting = false
    lock.unlock()
    // Every queued frame handed to the encoder, then every frame out of it.
    let drained = bounded(videoQueue, Self.waitS) {}
    let encoder = session
    var completed = false
    let ended = drained && bounded(DispatchQueue.global(qos: .userInitiated), Self.eosWaitS) {
      completed = VTCompressionSessionCompleteFrames(encoder, untilPresentationTimeStamp: .invalid) == noErr
    } && completed
    lock.lock(); var clean = error == nil && stopped == nil; lock.unlock()
    if ended && clean {
      var audioError = false
      let inTime = bounded(muxQueue, Self.waitS) { [self] in
        do {
          // The video is complete, so the writer waits on it no more; then every part, to its end (CP-β.3).
          if started { videoInput?.markAsFinished(); videoFinished = true }
          try writeAudioUpTo(Int64.max)
          if audioPart != o.audio.count { audioError = true }
        } catch { audioError = true }
      }
      if audioError || !inTime { lock.lock(); if error == nil { error = "mux audio" }; lock.unlock() }
    }
    let muxed = release()
    // The server's audio is an intermediate: deleted once muxed, whatever the outcome (§22.4), every part of it.
    o.audio.forEach { try? FileManager.default.removeItem(at: $0.file) }
    lock.lock()
    let stoppedNow = stopped
    clean = error == nil
    let counts = (framesIn, framesOut)
    lock.unlock()
    if let s = stoppedNow { return failed(s) }
    let fine = ended && clean && muxed && started && counts.0 > 0 && counts.1 == counts.0
    let partialBytes = Self.size(partial)
    var chunks = -1
    var sanitized: ExportSanitizer.Report? = nil
    if fine {
      do { chunks = try Faststart.apply(src: partial, dst: ready) } catch { try? FileManager.default.removeItem(at: partial); try? FileManager.default.removeItem(at: ready) }
      // CP2-B (P-3): the privacy sanitization, in place, before the file can be committed; a refusal keeps no file.
      if chunks >= 0 {
        do { sanitized = try ExportSanitizer.apply(ready) } catch let failure {
          lock.lock(); self.error = "sanitize " + ((failure as? ExportSanitizer.Refused).map { $0.at.isEmpty ? $0.refusal : "\($0.refusal) \($0.at)" } ?? "IO"); lock.unlock()
          try? FileManager.default.removeItem(at: ready); chunks = -1
        }
      }
    } else { try? FileManager.default.removeItem(at: partial) }
    lock.lock()
    let ok = fine && chunks >= 0 && FileManager.default.fileExists(atPath: ready.path) && stopped == nil
    let reason: String? = ok ? nil : (error ?? (ended ? "incomplete" : "no end of stream"))
    lock.unlock()
    let bytes = ok ? Self.size(ready) : 0
    var result = report(error: reason)
    result["ok"] = ok
    result["bytes"] = bytes
    result["partialBytes"] = partialBytes
    // Faststart's copy holds the `.partial` and the `.ready` at once; a rename (moov already first) holds one file.
    result["peakBytes"] = ok && chunks > 0 ? partialBytes + bytes : partialBytes
    result["sanitizeMs"] = sanitized?.millis ?? 0
    result["sanitizedBoxes"] = sanitized?.freedBoxes ?? 0
    result["moovBytes"] = sanitized?.moovBytes ?? 0
    return result
  }

  private func report(error reason: String?) -> [String: Any?] {
    lock.lock()
    defer { lock.unlock() }
    return [
      "ok": false, "encoder": encoderName, "framesIn": framesIn, "framesOut": framesOut, "videoBytes": bytesOut,
      "audioUnits": audioUnits, "primingDropped": primingDropped, "primingCarried": primingCarried, "encoderDelay": audioDelay, "audioRate": audioRate,
      "audioParts": o.audio.count, "tailDropped": tailDropped, "nonMonotonic": nonMonotonic, "error": reason,
      "bytes": 0, "partialBytes": 0, "peakBytes": 0,
    ]
  }

  private func failed(_ reason: String) -> [String: Any?] { report(error: reason) }

  static func size(_ url: URL) -> Int {
    ((try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? NSNumber)?.intValue ?? 0
  }

  /// Releases everything once: the encoder (here: a stuck encoder blocks only this thread), then the writer on the mux
  /// queue (after its last append) — finished when the export ended cleanly, cancelled otherwise. Whether it completed.
  private func release() -> Bool {
    lock.lock()
    if released { lock.unlock(); return false }
    released = true
    closing = true
    let abandon = stopped != nil
    lock.unlock()
    watch?.cancel()
    VTCompressionSessionInvalidate(session)
    var muxed = false
    let inTime = bounded(muxQueue, Self.waitS + Self.eosWaitS) { [self] in
      guard started else { return }
      if abandon {
        if writer.status == .writing { writer.cancelWriting() }
        return
      }
      if !videoFinished { videoInput?.markAsFinished(); videoFinished = true }
      if !audioFinished { audioInput?.markAsFinished(); audioFinished = true }
      let done = DispatchSemaphore(value: 0)
      writer.finishWriting { done.signal() }
      if done.wait(timeout: .now() + Self.eosWaitS) == .success { muxed = writer.status == .completed }
    }
    return inTime && muxed
  }

  /// The verified file becomes the export's unsaved MP4 (only after the server's revalidation).
  func commit() throws -> URL {
    lock.lock(); let s = stopped; lock.unlock()
    guard s == nil, FileManager.default.fileExists(atPath: ready.path) else { throw Refused(reason: "nothing to commit") }
    do {
      try? FileManager.default.removeItem(at: out)
      try FileManager.default.moveItem(at: ready, to: out)
    } catch {
      try? FileManager.default.removeItem(at: ready)
      throw Refused(reason: "commit failed")
    }
    // CP2-B (P-1): the marker says this file passed the sanitization in `finish` (written only after the move, synced).
    let marker = ReplayExportFiles.markerOf(out)
    do {
      FileManager.default.createFile(atPath: marker.path, contents: nil)
      let h = try FileHandle(forWritingTo: marker)
      try h.write(contentsOf: Data(ExportSanitizer.contractId.utf8))
      try h.synchronize()
      try h.close()
    } catch {
      try? FileManager.default.removeItem(at: out); try? FileManager.default.removeItem(at: marker)
      throw Refused(reason: "commit failed")
    }
    return out
  }

  func discardFiles() {
    let fm = FileManager.default
    for f in [partial, ready, out, ReplayExportFiles.markerOf(out)] { try? fm.removeItem(at: f) }
    o.audio.forEach { try? fm.removeItem(at: $0.file) }
  }
}
