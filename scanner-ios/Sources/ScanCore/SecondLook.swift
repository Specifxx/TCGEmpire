import CoreImage
import Foundation
import ImageIO

/// What our server's reader saw on the card: text only, never which card it is. The matcher decides that, as it does for the phone's own reading.
public struct SecondReading: Codable, Sendable {
  public var isTradingCard: Bool
  public var name: String?, setCode: String?, collectorNumber: String?, language: String?
  public init(isTradingCard: Bool = true, name: String? = nil, setCode: String? = nil, collectorNumber: String? = nil, language: String? = nil) {
    self.isTradingCard = isTradingCard; self.name = name; self.setCode = setCode; self.collectorNumber = collectorNumber; self.language = language
  }
}

extension Matcher {
  /// The reader's words, placed where the card prints them.
  func lines(_ r: SecondReading) -> [TextLine] {
    var out: [TextLine] = []
    if let n = r.name, !n.isEmpty { out.append(TextLine(n, x: 0.08, y: 0.08, width: 0.5)) }
    let bottom = [r.setCode, r.collectorNumber].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
    if !bottom.isEmpty { out.append(TextLine(bottom, x: 0.05, y: 0.94, width: 0.3)) }
    return out
  }

  /// Both readings together. The reader's comes first, since the phone could not decide; what the phone saw breaks its ties, and a card the
  /// phone saw nothing of is never certain: a reader can make up a likely number.
  public func merge(_ mine: [Ranked], _ second: SecondReading) -> [Ranked] {
    guard second.isTradingCard else { return mine }
    let theirs = rank(lines(second), setAndNumber: (second.setCode, second.collectorNumber)).ranked
    guard let top = theirs.first, top.name >= 0.72 || top.number >= 0.95 else { return mine }
    let seen = Dictionary(mine.map { ($0.card, $0) }, uniquingKeysWith: { a, _ in a })
    var out = theirs.map { r -> Ranked in
      var x = r
      if let m = seen[r.card] { x.score += 0.5 * max(0, m.score); x.vague = r.vague && m.vague } else { x.vague = true }
      return x
    }
    let known = Set(out.map(\.card))
    for m in mine where !known.contains(m.card) { var x = m; x.score *= 0.5; out.append(x) }
    return out.sorted { $0.score != $1.score ? $0.score > $1.score : $0.card < $1.card }
  }
}

extension Scanner {
  /// Worth asking: the phone found a card and is not sure which, or found nothing at all.
  public static func wantsSecondLook(_ scan: Scan) -> Bool { scan.result.certainty != .sure }

  /// The straightened card, or the whole photo when no card edges were found in it, small enough to send.
  public func picture(of scan: Scan, photo: CIImage? = nil) -> Data? {
    guard scan.corners == nil || scan.result.certainty == .none, let photo else { return Self.jpeg(scan.card) }
    let k = min(1, 1400 / max(photo.extent.width, photo.extent.height))
    let small = photo.transformed(by: CGAffineTransform(scaleX: k, y: k))
    return CIContext().createCGImage(small, from: small.extent).flatMap(Self.jpeg)
  }

  static func jpeg(_ image: CGImage) -> Data? {
    let d = NSMutableData()
    guard let to = CGImageDestinationCreateWithData(d, "public.jpeg" as CFString, 1, nil) else { return nil }
    CGImageDestinationAddImage(to, image, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
    return CGImageDestinationFinalize(to) ? d as Data : nil
  }

  /// The phone's scan with the reader's words added, and the pictures compared again when that still leaves a tie.
  public func combine(_ scan: Scan, _ second: SecondReading, load: @escaping @Sendable (Card) async -> CGImage?) async -> Scan {
    let ranked = matcher.merge(scan.ranked, second)
    let result = matcher.decide(ranked)
    let both = Scan(result: result, card: scan.card, corners: scan.corners, lines: scan.lines, ranked: ranked, likeness: [:])
    return await settle(both, load: load)
  }
}
