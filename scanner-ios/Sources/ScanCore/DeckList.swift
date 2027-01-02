import Foundation

public struct DeckLine: Identifiable, Sendable {
  public var id: String { name }
  public let name: String
  public var wanted: Int
  public let have: Int
  /// The cheapest printing, and its price.
  public let card: Card
  public let cents: Int?
}

public enum DeckList {
  /// "4 Lightning Bolt", "4x Lightning Bolt (M10) 146", "Lightning Bolt": the copies and the name.
  static func parse(_ line: String) -> (Int, String)? {
    var s = line.trimmingCharacters(in: .whitespaces)
    guard !s.isEmpty, !s.hasPrefix("//"), !s.hasPrefix("#") else { return nil }
    var n = 1
    if let m = s.prefixMatch(of: /(\d{1,2})\s?[xX]?\s+/) { n = Int(m.1) ?? 1; s = String(s[m.range.upperBound...]) }
    if let m = s.firstMatch(of: /\s+[\(\[][A-Za-z0-9]{2,6}[\)\]].*$/) { s = String(s[..<m.range.lowerBound]) }
    s = s.replacing(/\s+\*[A-Z]+\*$/, with: "").trimmingCharacters(in: .whitespaces)
    let heading = ["deck", "sideboard", "commander", "maybeboard", "companion", "about", "lands", "creatures"].contains(s.lowercased().trimmingCharacters(in: [":"]))
    return s.isEmpty || heading ? nil : (n, s)
  }

  public static func check(_ text: String, matcher: Matcher, have: (Card) -> Int) -> (lines: [DeckLine], unknown: [String]) {
    var out: [DeckLine] = [], unknown: [String] = [], at: [String: Int] = [:]
    for raw in text.split(whereSeparator: \.isNewline) {
      guard let (n, name) = parse(String(raw)) else { continue }
      let ids = matcher.cards(named: name)
      guard let first = ids.first else { unknown.append(name); continue }
      let cards = ids.map { matcher.pack.cards[$0] }
      let printed = Text.printedName(matcher.pack.cards[first].name)
      if let i = at[printed] { out[i].wanted += n; continue }
      let cheapest = cards.compactMap { c in c.prices.map(\.cents).min().map { (c, $0) } }.min { $0.1 < $1.1 }
      at[printed] = out.count
      out.append(DeckLine(name: printed, wanted: n, have: cards.reduce(0) { $0 + have($1) }, card: cheapest?.0 ?? cards[0], cents: cheapest?.1))
    }
    return (out, unknown)
  }
}
