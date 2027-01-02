import CoreImage
import CoreImage.CIFilterBuiltins
import Foundation
import Vision

/// Finds the card in a photo, straightens it and reads its text. All on the device.
public final class CardReader: @unchecked Sendable {
  public static let size = CGSize(width: 900, height: 1260)
  private let context = CIContext(options: [.cacheIntermediates: false])
  private let rules: GameRules
  public init(rules: GameRules) { self.rules = rules }

  public struct Found { public let image: CGImage; public let corners: [CGPoint]? }

  /// Where the card may be, best guess first: its outline, the sheet Vision segments, the guide frame.
  /// An outline can turn out to be the card's text box, so the caller moves on when one cannot be read.
  /// `corners` are normalised with a top-left origin, nil for the guide frame.
  public func findCards(_ photo: CIImage, guide: CGRect = CGRect(x: 0.08, y: 0.08, width: 0.84, height: 0.84)) -> [() -> Found?] {
    let request = VNDetectRectanglesRequest()
    request.minimumAspectRatio = 0.55
    request.maximumAspectRatio = 0.85
    request.minimumSize = 0.3
    request.minimumConfidence = 0.5
    request.maximumObservations = 6
    request.quadratureTolerance = 22
    let handler = VNImageRequestHandler(ciImage: photo, options: [:])
    try? handler.perform([request])
    let outline = (request.results ?? []).max { area($0) < area($1) }
    let w = photo.extent.width, h = photo.extent.height, o = photo.extent.origin
    var out: [() -> Found?] = []
    if let outline { out.append { self.straighten(photo, outline) } }
    out.append {
      let doc = VNDetectDocumentSegmentationRequest()
      try? handler.perform([doc])
      guard let r = doc.results?.first, r.confidence > 0.6, self.area(r) > 0.12 else { return nil }
      if let q = outline, abs(self.area(q) - self.area(r)) < 0.06 * self.area(r) { return nil }
      return self.straighten(photo, r)
    }
    out.append {
      let crop = CGRect(x: o.x + guide.minX * w, y: o.y + (1 - guide.maxY) * h, width: guide.width * w, height: guide.height * h)
      return self.render(photo.cropped(to: crop)).map { Found(image: $0, corners: nil) }
    }
    return out
  }

  private func straighten(_ photo: CIImage, _ q: VNRectangleObservation) -> Found? {
    let w = photo.extent.width, h = photo.extent.height, o = photo.extent.origin
    let p = { (c: CGPoint) in CGPoint(x: o.x + c.x * w, y: o.y + c.y * h) }
    var tl = p(q.topLeft), tr = p(q.topRight), br = p(q.bottomRight), bl = p(q.bottomLeft)
    // Lying on its side: turn the corners so the long edge runs down.
    if hypot(tl.x - tr.x, tl.y - tr.y) > hypot(tl.x - bl.x, tl.y - bl.y) { (tl, tr, br, bl) = (bl, tl, tr, br) }
    let f = CIFilter.perspectiveCorrection()
    f.inputImage = photo; f.topLeft = tl; f.topRight = tr; f.bottomRight = br; f.bottomLeft = bl
    guard let out = f.outputImage, let cg = render(out) else { return nil }
    return Found(image: cg, corners: [q.topLeft, q.topRight, q.bottomRight, q.bottomLeft].map { CGPoint(x: $0.x, y: 1 - $0.y) })
  }

  private func area(_ r: VNRectangleObservation) -> CGFloat { r.boundingBox.width * r.boundingBox.height }

  private func render(_ image: CIImage) -> CGImage? {
    let e = image.extent
    guard e.width > 40, e.height > 40 else { return nil }
    let moved = image.transformed(by: CGAffineTransform(translationX: -e.minX, y: -e.minY))
    let scaled = moved.transformed(by: CGAffineTransform(scaleX: Self.size.width / e.width, y: Self.size.height / e.height))
    return context.createCGImage(scaled, from: CGRect(origin: .zero, size: Self.size))
  }

  public func turned(_ card: CGImage, _ orientation: CGImagePropertyOrientation) -> CGImage? {
    let i = CIImage(cgImage: card).oriented(orientation)
    return context.createCGImage(i, from: i.extent)
  }

  public func text(_ card: CGImage) -> [TextLine] {
    var lines = recognise(card, region: nil)
    // The number line is the smallest print on the card: read that strip again on its own, enlarged.
    lines += recognise(card, region: CGRect(x: 0, y: 0, width: 1, height: 0.13))
    return lines
  }

  private func recognise(_ card: CGImage, region: CGRect?) -> [TextLine] {
    var image = CIImage(cgImage: card)
    var top = 0.0, share = 1.0
    if let r = region {
      let h = image.extent.height
      image = image.cropped(to: CGRect(x: 0, y: r.minY * h, width: image.extent.width, height: r.height * h))
      let sharpen = CIFilter.unsharpMask()
      sharpen.inputImage = image.transformed(by: CGAffineTransform(scaleX: 2.4, y: 2.4)); sharpen.radius = 3; sharpen.intensity = 0.7
      image = (sharpen.outputImage ?? image).cropped(to: CGRect(x: 0, y: 0, width: 2.4 * Self.size.width, height: 2.4 * r.height * h))
      top = 1 - r.maxY; share = r.height
    }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    request.recognitionLanguages = ["en-US"]
    guard let cg = context.createCGImage(image, from: image.extent) else { return [] }
    try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
    return (request.results ?? []).compactMap { o in
      guard let t = o.topCandidates(1).first, t.confidence >= 0.2 else { return nil }
      let b = o.boundingBox
      return TextLine(t.string, x: b.minX, y: top + (1 - b.maxY) * share, width: b.width, height: b.height * share)
    }
  }
}

/// How alike two straightened cards look, 0...1: for printings that share a name, where the frame, art or border decides.
public final class PictureCheck: @unchecked Sendable {
  /// Same printing: at least this alike, and ahead of the next by `margin`. Set from the accuracy test, not by feel.
  public static let same = 0.62
  public static let margin = 0.08
  private static let w = 40, h = 56
  private let context = CIContext(options: [.cacheIntermediates: false])
  public init() {}

  public struct Print: Sendable { let v: [Float] }

  /// A small picture of the card, each colour centred and scaled, so the light of the room does not count.
  public func print(_ image: CGImage) -> Print? {
    let (w, h) = (Self.w, Self.h)
    var px = [UInt8](repeating: 0, count: w * h * 4)
    let ok = px.withUnsafeMutableBytes { buf -> Bool in
      guard let c = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
      c.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: w, height: h))
      c.interpolationQuality = .high
      c.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
      return true
    }
    guard ok else { return nil }
    var v = [Float](repeating: 0, count: w * h * 3)
    for ch in 0..<3 {
      var mean: Float = 0
      for i in 0..<(w * h) { mean += Float(px[i * 4 + ch]) }
      mean /= Float(w * h)
      for i in 0..<(w * h) { v[ch * w * h + i] = Float(px[i * 4 + ch]) - mean }
    }
    let norm = max(1e-3, v.reduce(0) { $0 + $1 * $1 }.squareRoot())
    return Print(v: v.map { $0 / norm })
  }

  public func likeness(_ a: Print, _ b: Print) -> Double { Double(zip(a.v, b.v).reduce(Float(0)) { $0 + $1.0 * $1.1 }) }
}

/// The whole scan, start to finish.
public final class Scanner: @unchecked Sendable {
  public let matcher: Matcher
  public let reader: CardReader
  public let pictures = PictureCheck()
  public init(pack: Pack) { matcher = Matcher(pack: pack); reader = CardReader(rules: matcher.rules) }

  public struct Scan { public let result: MatchResult; public let card: CGImage; public let corners: [CGPoint]?; public let lines: [TextLine]; public let ranked: [Ranked]; public let likeness: [Int: Double] }

  /// Text only: fast, offline. Tries the card upside down and on its side when the first reading finds nothing.
  public func quick(_ photo: CIImage, thorough: Bool = true) -> Scan? {
    var best: Scan?
    for place in reader.findCards(photo).prefix(thorough ? 3 : 1) {
      guard let found = place() else { continue }
      for turn in thorough ? [CGImagePropertyOrientation.up, .down, .right, .left] : [.up, .down] {
        guard var image = turn == .up ? found.image : reader.turned(found.image, turn) else { continue }
        var lines = reader.text(image)
        var (_, ranked) = matcher.rank(lines)
        // Vision reads upside-down print too: when the lines only make sense turned around, the card is the wrong way up.
        let flipped = lines.map { TextLine($0.text, x: 1 - $0.x - $0.width, y: 1 - $0.y - $0.height, width: $0.width, height: $0.height) }
        let (_, other) = matcher.rank(flipped)
        // A name quoted at the foot of the card looks like a title upside down, so the order of the rules text has the last word.
        let order = Matcher.flow(flipped) - Matcher.flow(lines)
        let upsideDown = order >= 2 || (order > -2 && (other.first?.score ?? 0) > (ranked.first?.score ?? 0) + 0.05)
        if upsideDown, let upright = reader.turned(image, .down) {
          image = upright; lines = flipped + reader.text(upright); ranked = matcher.rank(lines).ranked
        }
        let result = matcher.decide(ranked)
        let scan = Scan(result: result, card: image, corners: found.corners, lines: lines, ranked: ranked, likeness: [:])
        if best == nil || (ranked.first?.score ?? 0) > (best?.ranked.first?.score ?? 0) { best = scan }
        if result.certainty == .sure || (ranked.first?.name ?? 0) >= 0.9 { return best }
      }
    }
    return best
  }

  /// Settles a tie by comparing the photo with each candidate's own picture, fetched by `load`.
  public func settle(_ scan: Scan, load: @escaping @Sendable (Card) async -> CGImage?) async -> Scan {
    guard scan.result.needsPictures, let mine = pictures.print(scan.card) else { return scan }
    let ids = matcher.pictureCandidates(scan.ranked)
    guard !ids.isEmpty else { return scan }
    let pack = matcher.pack, pictures = pictures
    let like = await withTaskGroup(of: (Int, Double)?.self) { group in
      for id in ids {
        group.addTask {
          guard let image = await load(pack.cards[id]), let p = pictures.print(image) else { return nil }
          return (id, pictures.likeness(mine, p))
        }
      }
      var out: [Int: Double] = [:]
      for await r in group { if let (id, l) = r { out[id] = l } }
      return out
    }
    guard !like.isEmpty else { return scan }
    return Scan(result: matcher.decide(scan.ranked, pictures: like), card: scan.card, corners: scan.corners, lines: scan.lines, ranked: scan.ranked, likeness: like)
  }
}
