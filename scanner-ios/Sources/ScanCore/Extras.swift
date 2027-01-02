import Foundation

/// The week's price moves and the sealed products, read from the small file scripts/build-packs.mjs writes beside the card list.
public struct Extras: Codable, Sendable {
  public struct Move: Codable, Sendable, Identifiable, Hashable {
    /// The card's id in the pack, its finish (empty when the price is for the card), and its price a week ago and now in US cents.
    public let id: String, kind: String, from: Int, to: Int, pct: Int
  }
  public struct Sealed: Codable, Sendable, Identifiable, Hashable {
    public var id: String { path }
    public let name: String, type: String, path: String, image: String
    /// Market → [lowest price in that market's own money, shops that have it].
    public let prices: [String: [Int]]
    public func price(in market: String) -> (cents: Int, shops: Int)? { prices[market].flatMap { $0.count == 2 && $0[0] > 0 ? ($0[0], $0[1]) : nil } }
  }
  public let site: String, day: String, since: String, up: [Move], down: [Move], sealedDay: String, sealed: [Sealed]

  public static func read(_ data: Data, site: String) -> Extras? {
    guard let e = try? JSONDecoder().decode(Extras.self, from: data), e.site == site, !e.sealed.isEmpty else { return nil }
    return e
  }
}

/// A card someone wants to hear about when it gets cheaper.
public struct Watch: Codable, Sendable, Identifiable, Hashable {
  public var id: String { card }
  public let card: String, kind: String, name: String, currency: String
  /// The price when the watch began, and the price to speak up at.
  public let start: Int
  public var target: Int
  /// Already told about this dip: one message a dip, not one a day.
  public var told = false
  public init(card: String, kind: String, name: String, currency: String, start: Int, percent: Int) {
    self.card = card; self.kind = kind; self.name = name; self.currency = currency; self.start = start; target = Watch.target(start, percent)
  }
  public static func target(_ start: Int, _ percent: Int) -> Int { max(1, start * (100 - percent) / 100) }

  /// Today's price: true when it is time to say so.
  public mutating func check(_ cents: Int) -> Bool {
    if cents > target { told = false; return false }
    defer { told = true }
    return !told
  }
}
