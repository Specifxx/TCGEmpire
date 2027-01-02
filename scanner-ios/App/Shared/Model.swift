import Foundation
import ScanCore
import SwiftUI

/// One line of the collection. The name and number are kept with it, so a card never turns into a blank if the list changes.
struct Owned: Codable, Identifiable, Hashable {
  var id: String { card + "|" + kind }
  let card: String
  var kind: String
  var copies: Int
  var added: Date
  let name: String, set: String, number: String
}

struct SavedDeck: Codable { var text: String }

@MainActor final class Model: ObservableObject {
  @Published var scanner: Scanner?
  @Published var failed = false
  @Published private(set) var owned: [Owned] = []
  @Published var deckText: String { didSet { UserDefaults.standard.set(deckText, forKey: "deck") } }
  @Published var market: String { didSet { UserDefaults.standard.set(market, forKey: "market") } }

  var pack: Pack? { scanner?.matcher.pack }
  private let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
  private var file: URL { folder.appendingPathComponent("collection.json") }
  private var freshPack: URL { folder.appendingPathComponent("\(Site.current.id).tsv") }

  init() {
    deckText = UserDefaults.standard.string(forKey: "deck") ?? ""
    let region = Locale.current.region?.identifier ?? "US"
    let guess = ["AU": "AU", "NZ": "AU", "GB": "UK", "CA": "CA", "SG": "SG", "US": "US"][region] ?? (["DE", "FR", "ES", "IT", "NL", "BE", "AT", "IE", "PT", "FI"].contains(region) ? "EU" : "US")
    market = UserDefaults.standard.string(forKey: "market") ?? guess
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    if let d = try? Data(contentsOf: file), let saved = try? JSONDecoder().decode([Owned].self, from: d) { owned = saved }
    Demo.fill(self)
  }

  func start() async {
    guard scanner == nil else { return }
    let fresh = freshPack
    let bundled = Bundle.main.url(forResource: Site.current.id, withExtension: "tsv")
    let made = await Task.detached(priority: .userInitiated) { () -> Scanner? in
      // The list that came with the app is used whenever the downloaded one is missing, broken or older.
      let own = bundled.flatMap { try? Pack(url: $0) }
      if let new = try? Pack(url: fresh), new.site == Site.current.id, new.day >= (own?.day ?? "") { return Scanner(pack: new) }
      return own.map { Scanner(pack: $0) }
    }.value
    scanner = made
    failed = made == nil
    if !Demo.on { await refresh() }
  }

  /// Once a day, today's prices. A bad or partial download is thrown away.
  private func refresh() async {
    let last = UserDefaults.standard.double(forKey: "packChecked")
    guard Date().timeIntervalSince1970 - last > 20 * 3600, let now = pack else { return }
    guard let (d, r) = try? await URLSession.shared.data(from: Site.current.packURL), (r as? HTTPURLResponse)?.statusCode == 200 else { return }
    let keep = freshPack
    let made = await Task.detached(priority: .utility) { () -> Scanner? in
      guard let p = try? Pack(text: String(decoding: d, as: UTF8.self)), p.site == now.site, p.day >= now.day, p.cards.count * 10 >= now.cards.count * 9 else { return nil }
      try? d.write(to: keep, options: .atomic)
      return Scanner(pack: p)
    }.value
    if let made { scanner = made; UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: "packChecked") }
  }

  // MARK: prices

  /// The price to show first: the chosen market's, or the plainest finish's.
  func price(_ card: Card) -> (kind: PriceKind, cents: Int)? {
    guard let pack else { return nil }
    if Site.current.regional { return card.prices.first { $0.kind == market }.flatMap { p in pack.kind(p.kind).map { ($0, p.cents) } } }
    return card.prices.first.flatMap { p in pack.kind(p.kind).map { ($0, p.cents) } }
  }

  func price(_ o: Owned) -> (cents: Int, currency: String)? {
    guard let pack, let i = pack.byID[o.card] else { return nil }
    let code = Site.current.regional ? market : o.kind
    guard let p = pack.cards[i].prices.first(where: { $0.kind == code }), let k = pack.kind(code) else { return nil }
    return (p.cents, k.currency)
  }

  var currency: String { pack.flatMap { Site.current.regional ? $0.kind(market)?.currency : $0.kinds.first?.currency } ?? "USD" }
  var total: Int { owned.reduce(0) { $0 + (price($1)?.cents ?? 0) * $1.copies } }
  var copies: Int { owned.reduce(0) { $0 + $1.copies } }

  // MARK: collection

  func copies(of card: Card) -> Int { owned.reduce(0) { $0 + ($1.card == card.id ? $1.copies : 0) } }

  func add(_ card: Card, kind: String? = nil, copies: Int = 1) {
    guard let pack else { return }
    let k = kind ?? (Site.current.regional ? "" : card.prices.first?.kind ?? "")
    if let i = owned.firstIndex(where: { $0.card == card.id && $0.kind == k }) { owned[i].copies += copies; owned[i].added = .now } else {
      owned.insert(Owned(card: card.id, kind: k, copies: copies, added: .now, name: card.name, set: pack.set(of: card).name, number: card.number), at: 0)
    }
    save()
  }

  func change(_ o: Owned, by n: Int) {
    guard let i = owned.firstIndex(of: o) else { return }
    owned[i].copies += n
    if owned[i].copies <= 0 { owned.remove(at: i) }
    save()
  }

  func clear() { owned = []; save() }

  private func save() {
    guard !Demo.on else { return }
    if let d = try? JSONEncoder().encode(owned) { try? d.write(to: file, options: .atomic) }
  }

  /// The whole collection as a spreadsheet file.
  func csv() -> URL? {
    let q = { (s: String) in "\"" + s.replacingOccurrences(of: "\"", with: "\"\"") + "\"" }
    var lines = ["Name,Set,Number,Finish,Copies,Price each,Currency"]
    for o in owned {
      let p = price(o)
      lines.append([q(o.name), q(o.set), q(o.number), q(pack?.kind(o.kind)?.name ?? ""), "\(o.copies)", p.map { String(format: "%.2f", Double($0.cents) / 100) } ?? "", p?.currency ?? ""].joined(separator: ","))
    }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("\(Site.current.id)-collection.csv")
    return (try? lines.joined(separator: "\n").write(to: url, atomically: true, encoding: .utf8)).map { url }
  }
}
