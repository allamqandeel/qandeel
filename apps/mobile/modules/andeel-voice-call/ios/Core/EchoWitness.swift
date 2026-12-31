import Foundation

/// R3 WP1 (iPhone echo, Product Owner 2026-12-30): is the sound the phone is about to interrupt ANDEEL for ANDEEL's own voice?
///
/// The loudspeaker lifts the quiet opening of a reply (a breath, a pause) by about 35 dB, and the echo canceller, which
/// sees a nearly silent reference, lets it through at the level of speech. Level cannot tell it from a person; its shape
/// can. This keeps the last moments of the cleaned microphone and of the audio handed to the loudspeaker, and answers what
/// share of the last 200 ms of the microphone is a filtered copy of that audio (0 … 1):
///   - both at 4 kHz (a 13-tap low-pass, every fourth sample);
///   - the echo's delay: the best normalized correlation between 30 and 110 ms (61 ms was measured on the iPhone 11 Pro Max);
///   - the best 65-tap filter (±8 ms) around that delay, by regularized least squares; the share is the energy it explains.
/// It is asked again on every frame while the sound goes on, so a person is heard as soon as their voice is the larger
/// part: no wait is imposed. A delay outside the window, or no reference, answers 0 and the engine decides as before.
/// It decides the LOCAL cut only: the uplink never waits for it, so every word still reaches the server.
/// Pure arithmetic: no clock, nothing stored beyond half a second of samples in memory, nothing logged.
final class EchoWitness {
  static let window = 800
  static let half = 32
  static let minLag = 120
  static let maxLag = 440
  static let regularization = 0.01
  /// Recordings of the phone: ANDEEL's echo 0.35 and above, a person 0.2 and below in most windows.
  static let threshold = 0.35
  private static let hop = 80
  private static let keep = window + maxLag + half
  private static let taps: [Double] = (0..<13).map { 0.5 + 0.5 * cos(Double.pi * Double($0 - 6) / 7) }

  private var mic = [Double](repeating: 0, count: EchoWitness.keep)
  private var ref = [Double](repeating: 0, count: EchoWitness.keep)
  private var micTail = [Double](repeating: 0, count: 12)
  private var refTail = [Double](repeating: 0, count: 12)
  private var filled = 0

  func reset() {
    filled = 0
  }

  /// One 20 ms frame (320 samples, 16 kHz) of the cleaned microphone and of ANDEEL's audio for the same instants.
  func push(mic frame: [Int16], reference: [Int16]) {
    guard frame.count == 320, reference.count == 320 else { reset(); return }
    EchoWitness.append(frame, &mic, &micTail)
    EchoWitness.append(reference, &ref, &refTail)
    filled = min(EchoWitness.keep, filled + EchoWitness.hop)
  }

  private static func append(_ frame: [Int16], _ line: inout [Double], _ tail: inout [Double]) {
    let x = tail + frame.map(Double.init)
    line.removeFirst(hop)
    for i in 0..<hop {
      var s = 0.0
      for j in 0..<13 { s += x[i * 4 + j] * taps[j] }
      line.append(s)
    }
    tail = Array(x[320..<332])
  }

  /// The share of the last 200 ms of the microphone that is a filtered copy of ANDEEL's own audio.
  func share() -> Double {
    guard filled == EchoWitness.keep else { return 0 }
    return mic.withUnsafeBufferPointer { y in ref.withUnsafeBufferPointer { r in EchoWitness.share(y, r) } }
  }

  private static func share(_ y: UnsafeBufferPointer<Double>, _ r: UnsafeBufferPointer<Double>) -> Double {
    let n = window, h = half, k = 2 * half + 1, a = keep - window
    var ey = 0.0
    for i in a..<keep { ey += y[i] * y[i] }
    guard ey > 0 else { return 0 }

    // The delay.
    var en = 0.0
    for i in 0..<n { let v = r[a + i - minLag]; en += v * v }
    var best = 0.0, lag = -1
    for l in minLag...maxLag {
      if l > minLag { en += r[a - l] * r[a - l] - r[a + n - l] * r[a + n - l] }
      guard en > Double(n) else { continue }
      var d = 0.0
      for i in 0..<n { d += y[a + i] * r[a + i - l] }
      let c = d * d / (en * ey)
      if c > best { best = c; lag = l }
    }
    guard lag >= 0 else { return 0 }

    // The filter around it: normal equations (the matrix shifts along its diagonals), regularized, eliminated in place.
    let o = a - lag + h
    var g = [Double](repeating: 0, count: k * k)
    var b = [Double](repeating: 0, count: k)
    for p in 0..<k {
      for q in p..<k {
        var s = 0.0
        if p == 0 { for i in 0..<n { s += r[o + i] * r[o + i - q] } }
        else { s = g[(p - 1) * k + q - 1] + r[o - p] * r[o - q] - r[o + n - p] * r[o + n - q] }
        g[p * k + q] = s
        g[q * k + p] = s
      }
      var s = 0.0
      for i in 0..<n { s += r[o + i - p] * y[a + i] }
      b[p] = s
    }
    var trace = 0.0
    for p in 0..<k { trace += g[p * k + p] }
    trace /= Double(k)
    guard trace > 0 else { return 0 }
    var m = g, w = b
    for p in 0..<k { m[p * k + p] += trace * regularization }
    for c in 0..<k {
      for q in (c + 1)..<max(k, c + 1) {
        let f = m[q * k + c] / m[c * k + c]
        for j in c..<k { m[q * k + j] -= f * m[c * k + j] }
        w[q] -= f * w[c]
      }
    }
    for c in stride(from: k - 1, through: 0, by: -1) {
      var s = w[c]
      for j in (c + 1)..<max(k, c + 1) { s -= m[c * k + j] * w[j] }
      w[c] = s / m[c * k + c]
    }
    var left = ey
    for p in 0..<k {
      left -= 2 * w[p] * b[p]
      for q in 0..<k { left += w[p] * w[q] * g[p * k + q] }
    }
    return max(0, 1 - left / ey)
  }
}
