#if DEBUG
import CoreImage
import CoreImage.CIFilterBuiltins
import ScanCore
import SwiftUI

/// Plays moving cards through the live scanner where there is no camera: `-demoLive <folder of card pictures named by product id>`.
/// A hand that shakes and comes closer, one card after another, in real time: a frame the scanner is too slow for is missed, as on a phone.
/// Prints what the app put in the tray for each card. Not in the app people get.
@MainActor enum Live {
  static let folder = UserDefaults.standard.string(forKey: "demoLive").map { URL(fileURLWithPath: $0) }
  private static var truth: Card?, shown = Date(), got: [(card: Card, sure: Bool, listed: Bool, after: Double)] = [], started = false

  static func took(_ item: Scanned) {
    guard folder != nil, let truth else { return }
    got.append((item.card, item.sure, ([item.card] + item.others).contains(truth), Date().timeIntervalSince(shown)))
  }

  static func play(_ camera: Camera, _ pack: Pack) async {
    guard let folder, !started else { return }
    started = true
    // simctl keeps --stdout inside the simulator, so the answers go to a file beside the pictures.
    freopen(folder.deletingLastPathComponent().appendingPathComponent("live.log").path, "w", stdout)
    setvbuf(stdout, nil, _IOLBF, 0)
    let files = ((try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []).filter { $0.pathExtension == "jpg" }.sorted { $0.path < $1.path }
    var right = 0, listed = 0, sureWrong = 0, extra = 0, none = 0, times: [Double] = []
    for (n, file) in files.enumerated() {
      guard let i = pack.byID[file.deletingPathExtension().lastPathComponent], let picture = CIImage(contentsOf: file) else { continue }
      let card = pack.cards[i]
      truth = card; shown = Date(); got = []
      var frames = 0
      // Up to 15 seconds a card, and one more second once it is read, to catch a second, different answer.
      while Date().timeIntervalSince(shown) < 15, got.first.map({ Date().timeIntervalSince(shown) < $0.after + 1 }) ?? true {
        let t = Date().timeIntervalSince(shown)
        await Task.detached { camera.see(frame(picture, t, Double(n))) }.value
        frames += 1
      }
      let first = got.first
      if let first {
        times.append(first.after)
        if first.card == card { right += 1 }
        if first.listed { listed += 1 }
        if !first.listed && first.sure { sureWrong += 1 }
        extra += got.count - 1
      } else { none += 1 }
      let said = got.map { "\($0.card.name) \($0.card.number)\($0.sure ? " sure" : "")\($0.card == card ? " RIGHT" : $0.listed ? " listed" : " WRONG") \(String(format: "%.1f", $0.after))s" }.joined(separator: " | ")
      print("LIVE \(card.name) \(card.number): \(said.isEmpty ? "NOTHING" : said) (\(frames) frames)")
      // Every other card is swapped with nothing in between, as people flick through a pile.
      if n % 2 == 0 { for _ in 0..<4 { await Task.detached { camera.see(frame(nil, 0, Double(n))) }.value } }
    }
    times.sort()
    print("LIVE TOTAL \(times.count + none) cards: first answer right \(right), right card offered \(listed), sure and wrong \(sureWrong), nothing \(none), second answers \(extra), middle time \(String(format: "%.1f", times.isEmpty ? 0 : times[times.count / 2]))s")
    print("LIVE DONE")
  }

  nonisolated private static let context = CIContext()
  /// What the camera would see `t` seconds in.
  nonisolated private static func frame(_ card: CIImage?, _ t: Double, _ seed: Double) -> CIImage {
    let W = 1080.0, H = 1920.0, whole = CGRect(x: 0, y: 0, width: W, height: H)
    let table = CIImage(color: CIColor(red: 0.3 + 0.2 * sin(seed), green: 0.28, blue: 0.3 - 0.15 * sin(seed * 2))).cropped(to: whole)
    guard let card else { return table }
    let near = min(1, t / 2), width = W * (0.5 + 0.28 * near), height = width * card.extent.height / card.extent.width
    let shake = 14 * (1.4 - near)
    let cx = W / 2 + shake * sin(t * 7.1 + seed) + 60 * (1 - near), cy = H / 2 + shake * cos(t * 5.3 + seed), turn = (4 * sin(seed * 3) + 1.5 * sin(t * 3.7)) * .pi / 180
    let lean = 0.03 * sin(t * 1.3 + seed)
    func corner(_ x: Double, _ y: Double) -> CGPoint {
      let a = x * width / 2 * (1 + lean * y), b = y * height / 2 * (1 + lean * x)
      return CGPoint(x: cx + a * cos(turn) - b * sin(turn), y: cy + a * sin(turn) + b * cos(turn))
    }
    let f = CIFilter.perspectiveTransform()
    f.inputImage = card; f.topLeft = corner(-1, 1); f.topRight = corner(1, 1); f.bottomRight = corner(1, -1); f.bottomLeft = corner(-1, -1)
    let glare = CIFilter.radialGradient()
    glare.center = CGPoint(x: cx + 0.3 * width * sin(t * 0.9 + seed), y: cy + 0.3 * height * cos(t * 0.7)); glare.radius0 = 10; glare.radius1 = 220
    glare.color0 = CIColor(red: 1, green: 1, blue: 1, alpha: 0.35); glare.color1 = CIColor(red: 1, green: 1, blue: 1, alpha: 0)
    var p = glare.outputImage!.cropped(to: whole).composited(over: f.outputImage!.composited(over: table))
    // Out of focus until the hand settles, and a smear while it still moves.
    p = p.clampedToExtent().applyingGaussianBlur(sigma: 0.7 + 3 * (1 - near)).applyingFilter("CIMotionBlur", parameters: ["inputRadius": 1 + 5 * (1 - near), "inputAngle": t]).cropped(to: whole)
    return context.createCGImage(p, from: whole).map { CIImage(cgImage: $0) } ?? p
  }
}

extension Camera {
  func see(_ image: CIImage) { queue.sync { look(image) } }
}
#endif
