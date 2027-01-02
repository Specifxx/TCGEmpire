import Foundation

/// How one game prints its cards. Everything a game needs is here; the matcher never names a game.
public struct GameRules: Sendable {
  public let site: String
  /// The part of an upright card (0 = top, 1 = bottom) where the name is printed.
  public let nameBand: ClosedRange<Double>
  /// The part where the collector number and set code are printed.
  public let numberBand: ClosedRange<Double>
  /// Numbers are always printed "066/298"; otherwise a bare "249" counts too.
  public let slashNumbersOnly: Bool
  /// Promo prefixes printed in the number ("SWSH123", "SVP EN 045").
  public let promoPrefixes: [String]
  /// The card prints a copyright year worth reading.
  public let printsYear: Bool

  public static let rift = GameRules(site: "rift", nameBand: 0...1, numberBand: 0.8...1, slashNumbersOnly: false, promoPrefixes: [], printsYear: false)
  public static let dex = GameRules(site: "dex", nameBand: 0...0.2, numberBand: 0.5...1, slashNumbersOnly: true, promoPrefixes: ["SWSH", "SVP", "MEP", "HGSS", "SM", "XY", "BW", "DP", "SVE", "MEE", "SH", "RT", "SL", "AR", "RC", "TG", "GG"], printsYear: true)
  public static let mtg = GameRules(site: "mtg", nameBand: 0...0.2, numberBand: 0.86...1, slashNumbersOnly: false, promoPrefixes: [], printsYear: true)

  public static func named(_ site: String) -> GameRules {
    switch site { case "dex": return .dex; case "mtg": return .mtg; default: return .rift }
  }
}

public struct PriceKind: Sendable, Hashable {
  public let code: String
  public let name: String
  public let currency: String
}

public struct CardSet: Sendable {
  public let slug: String
  public let name: String
  public let abbr: String
  public let released: String
  public var year: Int? { Int(released.prefix(4)) }
}

public struct Card: Sendable, Identifiable, Hashable {
  public let id: String
  public let set: Int
  public let name: String
  public let number: String
  public let slug: String
  let imagePath: String
  public let rarity: String
  /// Price kind code → cents, in the order the site lists them.
  public let prices: [(kind: String, cents: Int)]

  public static func == (a: Card, b: Card) -> Bool { a.id == b.id }
  public func hash(into h: inout Hasher) { h.combine(id) }

  /// The card's photo: the address the site itself uses, or TCGplayer's by product id.
  public func imageURL(large: Bool = false) -> URL? {
    if !imagePath.isEmpty { return URL(string: imagePath) }
    let size = large ? "in_1000x1000" : "400w"
    return URL(string: "https://tcgplayer-cdn.tcgplayer.com/product/\(id)_\(size).jpg")
  }
}

/// One site's whole card list, read from the tab-separated pack that scripts/build-packs.mjs writes.
public final class Pack: @unchecked Sendable {
  public let site: String
  public let day: String
  public let kinds: [PriceKind]
  public let sets: [CardSet]
  public let cards: [Card]
  public let byID: [String: Int]
  public lazy var cardsOfSet: [[Int]] = {
    var out = [[Int]](repeating: [], count: sets.count)
    for (i, c) in cards.enumerated() { out[c.set].append(i) }
    return out
  }()

  public enum PackError: Error { case unreadable }

  public init(text: String) throws {
    var site = "", day = ""
    var kinds: [PriceKind] = [], sets: [CardSet] = [], cards: [Card] = []
    cards.reserveCapacity(text.utf8.count / 70)
    for line in text.split(separator: "\n") {
      let f = line.split(separator: "\t", omittingEmptySubsequences: false)
      switch f.first {
      case "V" where f.count >= 4:
        guard f[1] == "1" else { throw PackError.unreadable }
        site = String(f[2]); day = String(f[3])
      case "K" where f.count >= 4: kinds.append(PriceKind(code: String(f[1]), name: String(f[2]), currency: String(f[3])))
      case "S" where f.count >= 5: sets.append(CardSet(slug: String(f[1]), name: String(f[2]), abbr: String(f[3]).uppercased(), released: String(f[4])))
      case "C" where f.count >= 9:
        guard let set = Int(f[2]), set < sets.count else { continue }
        let prices: [(kind: String, cents: Int)] = f[8].split(separator: "|").compactMap { p in
          let kv = p.split(separator: ":")
          guard kv.count == 2, let cents = Int(kv[1]) else { return nil }
          return (String(kv[0]), cents)
        }
        cards.append(Card(id: String(f[1]), set: set, name: String(f[3]), number: String(f[4]), slug: String(f[5]), imagePath: String(f[6]), rarity: String(f[7]), prices: prices))
      default: continue
      }
    }
    guard !cards.isEmpty, !site.isEmpty else { throw PackError.unreadable }
    self.site = site; self.day = day; self.kinds = kinds; self.sets = sets; self.cards = cards
    var byID = [String: Int](minimumCapacity: cards.count)
    for (i, c) in cards.enumerated() { byID[c.id] = i }
    self.byID = byID
  }

  public convenience init(url: URL) throws { try self.init(text: String(contentsOf: url, encoding: .utf8)) }

  public func set(of card: Card) -> CardSet { sets[card.set] }
  public func kind(_ code: String) -> PriceKind? { kinds.first { $0.code == code } }
}
