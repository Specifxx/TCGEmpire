import ScanCore
import SwiftUI

struct CardView: View {
  @EnvironmentObject var model: Model
  let card: Card
  @State private var shops: [Shop]?

  var body: some View {
    let set = model.pack?.set(of: card)
    List {
      Section {
        CardPicture(card: card, large: true).frame(maxWidth: 260).frame(maxWidth: .infinity).listRowBackground(Color.clear).listRowSeparator(.hidden)
        VStack(alignment: .leading, spacing: 4) {
          Text(card.name).font(.title2.bold())
          Text([set?.name, card.number, card.rarity].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")).foregroundStyle(.secondary)
        }.listRowBackground(Color.clear)
      }
      Section {
        ForEach(card.prices, id: \.kind) { p in
          if let k = model.pack?.kind(p.kind) { LabeledContent(k.name) { Text(Money.text(p.cents, k.currency)).monospacedDigit().fontWeight(.semibold).foregroundStyle(.primary) } }
        }
        if card.prices.isEmpty { Text("No price yet").foregroundStyle(.secondary) }
        if let set { SiteLink(card: card, set: set).listRowSeparator(.hidden) }
      } header: { Text("Price") } footer: { Text("\(Site.current.priceNote) Prices of \(model.pack?.day ?? "").") }
      if Site.current.regional, let shops, !shops.isEmpty {
        Section("Shops with it in stock") { ForEach(shops) { s in LabeledContent { Text(Money.text(s.cents, s.currency)).monospacedDigit().foregroundStyle(.primary) } label: { Text(s.name); if !s.condition.isEmpty { Text(s.condition) } } } }
      }
      WatchSection(card: card)
      Section {
        Stepper { LabeledContent("In your collection", value: "\(model.copies(of: card))") } onIncrement: { model.add(card) } onDecrement: { if let o = model.owned.first(where: { $0.card == card.id }) { model.change(o, by: -1) } }
      }
      let more = printings
      if !more.isEmpty { Section("Other printings") { ScrollView(.horizontal, showsIndicators: false) { HStack(alignment: .top, spacing: 12) { ForEach(more) { c in NavigationLink(value: c) { Tile(card: c).frame(width: 104) }.buttonStyle(.plain) } } } } }
    }
    .scrollContentBackground(.hidden).background(Backdrop())
    .navigationBarTitleDisplayMode(.inline)
    .navigationDestination(for: Card.self) { CardView(card: $0) }
    .task(id: model.market) { if Site.current.regional { shops = await Shop.load(card, market: model.market) } }
  }

  private var printings: [Card] {
    guard let pack = model.pack, let m = model.scanner?.matcher else { return [] }
    return m.printings(of: card).prefix(20).map { pack.cards[$0] }
  }
}

/// To the card's own page on the site, where every price row is: how the free app earns its keep.
struct SiteLink: View {
  let card: Card, set: CardSet
  var body: some View {
    Link(destination: Site.current.cardURL(card, set)) { Label("See where to buy on \(Site.current.name)", systemImage: "arrow.up.right").frame(maxWidth: .infinity).padding(.vertical, 4) }
      .buttonStyle(.bordered).tint(Site.current.accent)
  }
}

/// RiftCompare's live shop prices for one card, in the chosen market.
struct Shop: Identifiable {
  let id: String, name: String, condition: String, cents: Int, currency: String
  static func load(_ card: Card, market: String) async -> [Shop]? {
    var c = URLComponents(url: Site.current.url("/api/v1/card/\(card.slug)/listings.json"), resolvingAgainstBaseURL: false)!
    c.queryItems = [URLQueryItem(name: "market", value: market)]
    guard let (d, r) = try? await URLSession.shared.data(from: c.url!), (r as? HTTPURLResponse)?.statusCode == 200,
      let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let currency = j["currency"] as? String, let rows = j["listings"] as? [[String: Any]] else { return nil }
    return rows.prefix(12).enumerated().compactMap { n, x in
      guard let name = x["retailerName"] as? String, let cents = x["priceCents"] as? Int else { return nil }
      return Shop(id: "\(n)", name: name, condition: [(x["condition"] as? String) ?? "", (x["isFoil"] as? Bool) == true ? "Foil" : ""].filter { !$0.isEmpty }.joined(separator: ", "), cents: cents, currency: currency)
    }
  }
}
