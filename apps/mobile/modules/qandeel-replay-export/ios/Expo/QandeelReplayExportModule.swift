import ExpoModulesCore
import Foundation
import os

/// S8B-07 CP2-A.2 CP-β.4 — the Replay video export's native half (iOS): the same functions and event as the Android module
/// (`QandeelReplayExportModule.kt`), so the shared JS export engine binds both through one interface (`native.ts`). The
/// engine hands it each frame's pixels (drawn by the shared worker renderer); its writer's own queue converts and encodes
/// them. This module never decides what is drawn, never reads anything outside its own app-private folder, and never makes
/// a file the user keeps (CP2-B owns any save or share).
///
/// At its creation (app start) the export folder is swept: an export a crash or a kill interrupted leaves nothing. While
/// an export runs, the thermal notification and the writer's watchdog can stop it on their own (`onStop`).
public class QandeelReplayExportModule: Module {
  private let state = NSLock()
  private var running: ReplayVideoWriter?
  private var heatObserver: NSObjectProtocol?
  private let heatQueue: OperationQueue = { let q = OperationQueue(); q.maxConcurrentOperationCount = 1; q.name = "qrx-heat"; return q }()
  private let fetchQueue = DispatchQueue(label: "qrx-fetch")
  /// The audio fetch: a cancel bumps the generation (a fetch of an older one never places its file) and stops it.
  private let fetchLock = NSLock()
  private let generationLock = NSLock()
  private var fetchGeneration = 0
  private var fetching: AudioDownload?

  private var root: URL {
    FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
  }

  private var current: ReplayVideoWriter? {
    get { state.lock(); defer { state.unlock() }; return running }
    set { state.lock(); running = newValue; state.unlock() }
  }

  private static func fail(_ code: String) -> Exception {
    Exception(name: "QandeelReplayExport", description: code, code: code)
  }

  private static func thermalStatus() -> Int {
    ExportThermal.status(thermalStateRawValue: ProcessInfo.processInfo.thermalState.rawValue)
  }

  public func definition() -> ModuleDefinition {
    Name("QandeelReplayExport")

    Events("onStop")

    OnCreate { _ = try? ReplayExportFiles.sweep(self.root) }

    OnDestroy {
      self.cancelFetch()
      self.current?.cancel()
      self.current = nil
      self.unlistenHeat()
    }

    /// D-7: whether this phone can export a Replay of `durationMs` now, and every reason it cannot.
    Function("capability") { (width: Int, height: Int, durationMs: Double) throws -> [String: Any?] in
      let probe = ReplayVideoWriter.probe(width: width, height: height)
      let dir = try ReplayExportFiles.ensure(self.root)
      let freeBytes = (try? dir.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]).volumeAvailableCapacityForImportantUsage) ?? 0
      let facts = ExportCapability.Facts(
        hardwareEncoder: probe.encoder,
        mainProfileLevel4: probe.mainProfileLevel4,
        frameInput: probe.frameInput,
        sizeSupported: probe.sizeSupported,
        // iOS has no low-memory flag to read; the process's own headroom before the system ends it is the fact.
        lowMemory: false,
        availableMemory: Int64(os_proc_available_memory()),
        thermalStatus: Self.thermalStatus(),
        freeBytes: freeBytes
      )
      let reasons = try ExportCapability.reasons(facts, durationMs: Int64(durationMs))
      return ["capable": reasons.isEmpty, "reasons": reasons, "encoder": probe.encoder]
    }

    /// Empties the export folder (before every export; the module also does it at app start).
    Function("sweep") { () throws -> Int in
      try ReplayExportFiles.sweep(self.root)
    }

    /// The folder the export's own inputs (the server's audio parts) are written into.
    Function("folder") { () throws -> String in
      try ReplayExportFiles.ensure(self.root).path
    }

    Function("thermal") { () -> Int in
      Self.thermalStatus()
    }

    /// Fetches one part of the server's video-grade audio (`audio-NNN.m4a`) into the export folder on its own queue
    /// (qrx-fetch) and resolves with its path. https only (or this device's loopback); a `discard` cancels it and no file
    /// of it remains.
    AsyncFunction("fetchAudio") { (url: String, headers: [String: String], part: Int, promise: Promise) in
      let gen = self.generation()
      guard (0...999).contains(part) else { promise.reject("ERR_REPLAY_EXPORT_AUDIO", "bad audio part"); return }
      guard AudioFetch.allowed(url) else { promise.reject("ERR_REPLAY_EXPORT_AUDIO", "the export's audio is fetched over https only"); return }
      self.fetchQueue.async {
        do {
          let dir = try ReplayExportFiles.ensure(self.root)
          let file = try AudioDownload.fetch(url: url, headers: headers, dir: dir, name: try AudioFetch.nameOf(part), lock: self.fetchLock,
                                             opened: { self.setFetching($0, gen) }, isCurrent: { self.generation() == gen })
          promise.resolve(file.path)
        } catch {
          promise.reject("ERR_REPLAY_EXPORT_AUDIO", self.generation() == gen ? "the audio fetch failed" : "cancelled")
        }
        self.setFetching(nil, gen)
      }
    }

    Function("begin") { (id: String, width: Int, height: Int, fps: Int, bitrateCeiling: Int, iframeSec: Double, audioPaths: [String], audioStartsUs: [Double]) throws -> [String: Any?] in
      if self.current != nil { throw Self.fail("an export is already running") }
      // CP-β.3: the server's audio parts, each a file of the export folder, each at its start on the video's timeline.
      guard audioPaths.count == audioStartsUs.count, audioStartsUs.allSatisfy({ $0 >= 0 && $0 == $0.rounded(.down) && $0 < 9.0e15 }) else { throw Self.fail("bad audio parts") }
      let audio = try zip(audioPaths, audioStartsUs).map { path, startUs in
        ReplayVideoWriter.AudioPart(file: try ReplayExportFiles.inside(self.root, path: path), startUs: Int64(startUs))
      }
      let out = try ReplayExportFiles.output(self.root, id: id)
      _ = try ReplayExportFiles.ensure(self.root)
      let writer: ReplayVideoWriter
      do {
        writer = try ReplayVideoWriter(
          out: out,
          options: .init(width: width, height: height, fps: fps, bitrateCeiling: bitrateCeiling, iframeSec: iframeSec, audio: audio),
          thermal: { Self.thermalStatus() },
          onStop: { [weak self] reason in self?.sendEvent("onStop", ["reason": reason]) }
        )
      } catch let refused as ReplayVideoWriter.Refused {
        throw Self.fail(refused.reason)
      }
      self.current = writer
      self.listenHeat(writer)
      return ["encoder": writer.encoderName]
    }

    /// Resolves once the writer's bounded frame queue has a free slot; rejects once the export is stopped.
    AsyncFunction("ready") { (promise: Promise) in
      guard let writer = self.current else { promise.reject("ERR_REPLAY_EXPORT", "no export is running"); return }
      writer.whenFree { stopped in
        if let stopped { promise.reject("ERR_REPLAY_EXPORT_STOPPED", stopped) } else { promise.resolve(nil) }
      }
    }

    Function("frameRgba") { (pixels: Uint8Array, ptsUs: Double) throws in
      guard let writer = self.current else { throw Self.fail("no export is running") }
      do { try writer.frameRgba(pixels.rawPointer, byteLength: pixels.byteLength, ptsUs: Int64(ptsUs)) } catch {
        self.current = nil; self.unlistenHeat(); writer.cancel()
        throw Self.fail((error as? ReplayVideoWriter.Refused)?.reason ?? "frame")
      }
    }

    Function("repeat") { (ptsUs: Double) throws in
      guard let writer = self.current else { throw Self.fail("no export is running") }
      do { try writer.repeatFrame(Int64(ptsUs)) } catch {
        self.current = nil; self.unlistenHeat(); writer.cancel()
        throw Self.fail((error as? ReplayVideoWriter.Refused)?.reason ?? "repeat")
      }
    }

    /// Ends the encode off the JS thread (the end of the encode, the last audio, faststart).
    AsyncFunction("finish") { () throws -> [String: Any?] in
      guard let writer = self.current else { throw Self.fail("no export is running") }
      self.unlistenHeat()
      let result = writer.finish()
      if result["ok"] as? Bool != true { self.current = nil; writer.discardFiles() }
      return Self.numbers(result)
    }

    Function("commit") { () throws -> String in
      guard let writer = self.current else { throw Self.fail("no export is running") }
      self.current = nil
      do { return try writer.commit().path } catch { writer.discardFiles(); throw Self.fail("commit failed") }
    }

    /// Cancels the running export (or discards a finished, uncommitted one) and deletes all of its files, at once.
    Function("discard") { () throws -> Int in
      self.cancelFetch()
      let writer = self.current
      self.current = nil
      self.unlistenHeat()
      writer?.cancel()
      self.fetchLock.lock()
      defer { self.fetchLock.unlock() }
      return try ReplayExportFiles.sweep(self.root)
    }
  }

  private func generation() -> Int { generationLock.lock(); defer { generationLock.unlock() }; return fetchGeneration }

  private func setFetching(_ download: AudioDownload?, _ gen: Int) {
    generationLock.lock()
    if fetchGeneration == gen { fetching = download }
    generationLock.unlock()
  }

  /// Stops the audio fetch at once: its task is cancelled and its file is never placed (the caller sweeps).
  private func cancelFetch() {
    fetchLock.lock()
    generationLock.lock()
    fetchGeneration += 1
    let download = fetching
    fetching = nil
    generationLock.unlock()
    fetchLock.unlock()
    download?.cancel()
  }

  private func listenHeat(_ writer: ReplayVideoWriter) {
    unlistenHeat()
    heatObserver = NotificationCenter.default.addObserver(forName: ProcessInfo.thermalStateDidChangeNotification, object: nil, queue: heatQueue) { [weak writer] _ in
      writer?.heat(Self.thermalStatus())
    }
  }

  private func unlistenHeat() {
    if let observer = heatObserver { NotificationCenter.default.removeObserver(observer) }
    heatObserver = nil
  }

  /// JS numbers are doubles: every integer crosses as one.
  private static func numbers(_ report: [String: Any?]) -> [String: Any?] {
    report.mapValues { value in
      switch value {
      case let v as Int: return Double(v)
      case let v as Int64: return Double(v)
      default: return value
      }
    }
  }
}
