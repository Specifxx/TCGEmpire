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
  static let shared = Model()
  @Published var scanner: Scanner?
  @Published var failed = false
  @Published private(set) var owned: [Owned] = []
  @Published private(set) var extras: Extras?
  @Published private(set) var watches: [Watch] = []
  @Published private(set) var worth: [Worth] = []
  /// A card to show: someone tapped its alert.
  @Published var opening: String?
  @Published var deckText: String { didSet { UserDefaults.standard.set(deckText, forKey: "deck") } }
  @Published var market: String { didSet { UserDefaults.standard.set(market, forKey: "market"); record() } }

  var pack: Pack? { scanner?.matcher.pack }
  private let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
  private var file: URL { folder.appendingPathComponent("collection.json") }
  private var watchFile: URL { folder.appendingPathComponent("watching.json") }
  private var worthFile: URL { folder.appendingPathComponent("worth.json") }
  private var freshExtras: URL { folder.appendingPathComponent("\(Site.current.id)-extras.json") }
  private var freshPack: URL { folder.appendingPathComponent("\(Site.current.id).tsv") }

  init() {
    deckText = UserDefaults.standard.string(forKey: "deck") ?? ""
    let region = Locale.current.region?.identifier ?? "US"
    let guess = ["AU": "AU", "NZ": Site.current.regional ? "AU" : "NZ", "GB": "UK", "CA": "CA", "SG": "SG", "US": "US"][region] ?? (["DE", "FR", "ES", "IT", "NL", "BE", "AT", "IE", "PT", "FI"].contains(region) ? "EU" : "US")
    market = UserDefaults.standard.string(forKey: "market") ?? guess
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    if let d = try? Data(contentsOf: file), let saved = try? JSONDecoder().decode([Owned].self, from: d) { owned = saved }
    if let d = try? Data(contentsOf: watchFile), let saved = try? JSONDecoder().decode([Watch].self, from: d) { watches = saved }
    if let d = try? Data(contentsOf: worthFile), let saved = try? JSONDecoder().decode([Worth].self, from: d) { worth = saved }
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
    loadExtras()
    remember()
    await daily()
  }

  private func loadExtras() {
    let saved = [freshExtras, Bundle.main.url(forResource: "\(Site.current.id)-extras", withExtension: "json")].compactMap { $0.flatMap { try? Data(contentsOf: $0) } }.compactMap { Extras.read($0, site: Site.current.id) }
    extras = saved.max { $0.day < $1.day }
  }

  /// What a later check behind the scenes holds the download against, without opening the whole list first.
  private func remember() {
    guard let pack else { return }
    UserDefaults.standard.set(pack.day, forKey: "packDay"); UserDefaults.standard.set(pack.cards.count, forKey: "packCards")
  }

  /// Once a day, today's prices. A bad, partial or older download is thrown away.
  private func download() async -> Pack? {
    let last = UserDefaults.standard.double(forKey: "packChecked")
    guard Date().timeIntervalSince1970 - last > 20 * 3600, let (d, r) = try? await URLSession.shared.data(from: Site.current.packURL), (r as? HTTPURLResponse)?.statusCode == 200 else { return nil }
    let keep = freshPack, day = UserDefaults.standard.string(forKey: "packDay") ?? "", count = UserDefaults.standard.integer(forKey: "packCards")
    let made = await Task.detached(priority: .utility) { () -> Pack? in
      guard let p = try? Pack(text: String(decoding: d, as: UTF8.self)), p.site == Site.current.id, p.day >= day, p.cards.count * 10 >= count * 9 else { return nil }
      try? d.write(to: keep, options: .atomic)
      return p
    }.value
    guard let made else { return nil }
    UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: "packChecked")
    if let (d, r) = try? await URLSession.shared.data(from: Site.current.extrasURL), (r as? HTTPURLResponse)?.statusCode == 200, Extras.read(d, site: Site.current.id) != nil { try? d.write(to: freshExtras, options: .atomic); loadExtras() }
    return made
  }

  private func refresh() async {
    guard let new = await download() else { return }
    scanner = await Task.detached(priority: .utility) { Scanner(pack: new) }.value
    remember()
  }

  /// Opening the app: new prices if there are any, the watched cards, today's point on the chart.
  func daily() async {
    guard !Demo.on else { return }
    await refresh()
    if let pack { look(at: pack) }
    record()
  }

  /// The iPhone woke the app for a moment: today's prices, then the watched cards.
  func checkInBackground() async {
    guard !watches.isEmpty else { return }
    Alerts.schedule()
    guard let new = await download() else { return }
    look(at: new)
    if scanner != nil { scanner = await Task.detached(priority: .utility) { Scanner(pack: new) }.value; remember() }
  }

  // MARK: watching

  func card(_ id: String) -> Card? { pack.flatMap { p in p.byID[id].map { p.cards[$0] } } }
  func watch(_ card: Card) -> Watch? { watches.first { $0.card == card.id } }

  func startWatching(_ card: Card) {
    guard let p = price(card), watch(card) == nil else { return }
    watches.insert(Watch(card: card.id, kind: p.kind.code, name: card.name, currency: p.kind.currency, start: p.cents, percent: 10), at: 0)
    saveWatches()
  }
  func retarget(_ card: Card, percent: Int) {
    guard let i = watches.firstIndex(where: { $0.card == card.id }) else { return }
    watches[i].target = Watch.target(watches[i].start, percent); watches[i].told = false
    saveWatches()
  }
  func unwatch(_ card: Card) { watches.removeAll { $0.card == card.id }; saveWatches() }

  private func look(at pack: Pack) {
    guard !watches.isEmpty else { return }
    for i in watches.indices {
      guard let c = pack.byID[watches[i].card], let p = pack.cards[c].prices.first(where: { [kind = watches[i].kind] in $0.kind == kind }) else { continue }
      if watches[i].check(p.cents) { Alerts.tell(watches[i], p.cents) }
    }
    saveWatches()
  }
  private func saveWatches() {
    guard !Demo.on else { return }
    if let d = try? JSONEncoder().encode(watches) { try? d.write(to: watchFile, options: .atomic) }
    if !watches.isEmpty { Alerts.schedule() }
  }

  // MARK: worth

  /// The points of the currency now shown.
  var worthShown: [Worth] { worth.filter { $0.currency == currency } }

  /// One point a day: the latest total of that day's prices.
  private func record() {
    guard !Demo.on, let pack else { return }
    worth.removeAll { $0.day == pack.day && $0.currency == currency }
    if !owned.isEmpty { worth.append(Worth(day: pack.day, currency: currency, cents: total)) }
    worth = Array(worth.sorted { $0.day < $1.day }.suffix(800))
    if let d = try? JSONEncoder().encode(worth) { try? d.write(to: worthFile, options: .atomic) }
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

  func clear() { owned = []; worth = []; save() }
  #if DEBUG
  func demoWorth(_ w: [Worth]) { worth = w }
  #endif

  private func save() {
    guard !Demo.on else { return }
    if let d = try? JSONEncoder().encode(owned) { try? d.write(to: file, options: .atomic) }
    record()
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
