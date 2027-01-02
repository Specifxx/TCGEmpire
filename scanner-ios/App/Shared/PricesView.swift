import ScanCore
import SwiftUI

/// Search, and under it what the site knows today: cards you watch, the week's moves, sealed products.
struct PricesView: View {
  @EnvironmentObject var model: Model
  @State private var query = Demo.query
  @State private var hits: [Card] = []
  @State private var about = false
  @State private var path = NavigationPath()
  enum Which: Hashable { case up, down, sealed }

  var body: some View {
    NavigationStack(path: $path) {
      ScrollView { if query.count < 2 { today } else { results } }
        .background(Backdrop()).navigationTitle("Prices")
        .navigationDestination(for: Card.self) { CardView(card: $0) }
        .navigationDestination(for: Which.self) { FullList(list: $0) }
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Name or number")
        .toolbar { Button { about = true } label: { Image(systemName: "info.circle").accessibilityLabel("About this app") } }
        .sheet(isPresented: $about) { AboutView() }
        .task(id: (model.opening ?? "") + "\(model.scanner != nil)") { open(model.opening) }
        .task(id: model.scanner != nil) { open(Demo.open); if Demo.sealed { path = NavigationPath([Which.sealed]) } }
        .task(id: query + (model.pack?.day ?? "")) {
          guard query.count >= 2, let m = model.scanner?.matcher else { hits = []; return }
          try? await Task.sleep(for: .milliseconds(180))
          guard !Task.isCancelled else { return }
          let q = query
          let found = await Task.detached { m.search(q).map { m.pack.cards[$0] } }.value
          if !Task.isCancelled { hits = found }
        }
    }
  }

  private func open(_ id: String?) {
    guard let id, let p = model.pack, let i = p.byID[id] else { return }
    path = NavigationPath([p.cards[i]])
    model.opening = nil
  }

  @ViewBuilder private var results: some View {
    if hits.isEmpty { ContentUnavailableView.search(text: query) }
    LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 12)], spacing: 16) { ForEach(hits) { c in NavigationLink(value: c) { Tile(card: c) }.buttonStyle(.plain) } }.padding(16)
  }

  @ViewBuilder private var today: some View {
    LazyVStack(alignment: .leading, spacing: 28) {
      if !model.watches.isEmpty { Block("Watching") { strip(model.watches.compactMap { model.card($0.card) }) } }
      if let x = model.extras {
        if Site.current.sealedFirst { sealed(x); moves(x) } else { moves(x); sealed(x) }
      }
    }.padding(.vertical, 12)
  }

  @ViewBuilder private func moves(_ x: Extras) -> some View {
    let note = "TCGplayer market price, \(Day.short(x.since)) to \(Day.short(x.day))"
    if x.up.count > 2 { Block("Up this week", note: note, all: Which.up) { movers(x.up) } }
    if x.down.count > 2 { Block("Down this week", note: note, all: Which.down) { movers(x.down) } }
  }

  @ViewBuilder private func movers(_ all: [Extras.Move]) -> some View {
    if Site.current.collection == .ledger {
      VStack(spacing: 0) { ForEach(all.prefix(5)) { m in if let c = model.card(m.id) { NavigationLink(value: c) { MoveRow(move: m, card: c) }.buttonStyle(.plain); Divider() } } }.padding(.horizontal, 16)
    } else {
      ScrollView(.horizontal, showsIndicators: false) { HStack(alignment: .top, spacing: 12) { ForEach(all.prefix(12)) { m in if let c = model.card(m.id) { NavigationLink(value: c) { MoveTile(move: m, card: c).frame(width: 124) }.buttonStyle(.plain) } } }.padding(.horizontal, 16) }
    }
  }

  @ViewBuilder private func sealed(_ x: Extras) -> some View {
    let here = x.sealed.filter { $0.price(in: model.market) != nil }
    if !here.isEmpty {
      Block("Sealed", note: "Shop prices on \(Site.current.name), \(Day.short(x.sealedDay)). Postage is extra.", all: Which.sealed) {
        VStack(spacing: 0) { ForEach(here.prefix(5)) { s in SealedRow(item: s); Divider() } }.padding(.horizontal, 16)
      }
    }
  }

  private func strip(_ cards: [Card]) -> some View {
    ScrollView(.horizontal, showsIndicators: false) { HStack(alignment: .top, spacing: 12) { ForEach(cards) { c in NavigationLink(value: c) { Tile(card: c).frame(width: 110) }.buttonStyle(.plain) } }.padding(.horizontal, 16) }
  }
}

private struct Block<Content: View>: View {
  let title: String, note: String?, all: PricesView.Which?
  let content: Content
  init(_ title: String, note: String? = nil, all: PricesView.Which? = nil, @ViewBuilder content: () -> Content) { self.title = title; self.note = note; self.all = all; self.content = content() }
  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      VStack(alignment: .leading, spacing: 2) {
        HStack { Text(title).font(.title3.bold()).accessibilityAddTraits(.isHeader); Spacer(); if let all { NavigationLink("See all", value: all).font(.subheadline) } }
        if let note { Text(note).font(.caption).foregroundStyle(.secondary) }
      }.padding(.horizontal, 16)
      content
    }
  }
}

private struct FullList: View {
  @EnvironmentObject var model: Model
  let list: PricesView.Which
  @State private var query = ""
  var body: some View {
    ScrollView {
      LazyVStack(spacing: 0) {
        if let x = model.extras {
          switch list {
          case .up, .down: ForEach(list == .up ? x.up : x.down) { m in if let c = model.card(m.id) { NavigationLink(value: c) { MoveRow(move: m, card: c) }.buttonStyle(.plain); Divider() } }
          case .sealed: ForEach(x.sealed.filter { $0.price(in: model.market) != nil && (query.isEmpty || $0.name.localizedCaseInsensitiveContains(query)) }) { s in SealedRow(item: s); Divider() }
          }
        }
      }.padding(.horizontal, 16)
    }
    .background(Backdrop()).navigationTitle(list == .up ? "Up this week" : list == .down ? "Down this week" : "Sealed").navigationBarTitleDisplayMode(.inline)
    .modifier(Finder(on: list == .sealed, text: $query))
    .toolbar { if list == .sealed { Menu { Picker("Shops in", selection: $model.market) { ForEach(Market.all(model.extras), id: \.self) { Text(Market.name($0)).tag($0) } } } label: { Text(Market.name(model.market)) } } }
  }
}

private struct Finder: ViewModifier {
  let on: Bool
  @Binding var text: String
  func body(content: Content) -> some View { if on { content.searchable(text: $text, prompt: "Set or product") } else { content } }
}

private struct Change: View {
  let pct: Int
  var body: some View {
    Label("\(abs(pct))%", systemImage: pct > 0 ? "arrow.up.right" : "arrow.down.right").labelStyle(.titleAndIcon).font(.caption.bold()).monospacedDigit()
      .foregroundStyle(pct > 0 ? Site.current.up : Site.current.down).accessibilityLabel("\(pct > 0 ? "Up" : "Down") \(abs(pct)) percent")
  }
}

private struct MoveTile: View {
  @EnvironmentObject var model: Model
  let move: Extras.Move, card: Card
  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      CardPicture(card: card)
      Text(card.name).font(.caption.weight(.semibold)).lineLimit(1)
      Text(model.pack?.set(of: card).name ?? "").font(.caption2).foregroundStyle(.secondary).lineLimit(1)
      HStack(spacing: 6) { Text(Money.text(move.to, "USD")).font(.caption.weight(.semibold)).monospacedDigit(); Change(pct: move.pct) }
    }
  }
}

private struct MoveRow: View {
  @EnvironmentObject var model: Model
  let move: Extras.Move, card: Card
  var body: some View {
    HStack(spacing: 12) {
      CardPicture(card: card).frame(width: 38)
      VStack(alignment: .leading, spacing: 2) {
        Text(card.name).fontWeight(.medium).lineLimit(1)
        Text([model.pack?.set(of: card).name ?? "", ["", "N"].contains(move.kind) ? "" : model.pack?.kind(move.kind)?.name ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(.caption).foregroundStyle(.secondary).lineLimit(1)
      }
      Spacer()
      VStack(alignment: .trailing, spacing: 2) { Text(Money.text(move.to, "USD")).monospacedDigit(); Change(pct: move.pct) }
    }.padding(.vertical, 8).contentShape(Rectangle())
  }
}

/// A box, its lowest price in the chosen market and how many shops have it. The shops themselves are on the site.
private struct SealedRow: View {
  @EnvironmentObject var model: Model
  let item: Extras.Sealed
  var body: some View {
    if let p = item.price(in: model.market) {
      Link(destination: Site.current.sealedURL(item, market: model.market)) {
        HStack(spacing: 12) {
          WebPicture(url: URL(string: item.image)).frame(width: 54, height: 54)
          VStack(alignment: .leading, spacing: 2) {
            Text(item.name).fontWeight(.medium).lineLimit(2).multilineTextAlignment(.leading)
            Text("From \(Money.text(p.cents, Market.currency(model.market))) · \(p.shops) \(p.shops == 1 ? "store" : "stores")").font(.subheadline).foregroundStyle(.secondary).monospacedDigit()
          }
          Spacer(minLength: 0)
          Image(systemName: "arrow.up.right").font(.caption.bold()).foregroundStyle(.secondary).accessibilityHidden(true)
        }.padding(.vertical, 8).contentShape(Rectangle())
      }.buttonStyle(.plain).accessibilityHint("Opens \(Site.current.name)")
    }
  }
}

enum Market {
  private static let known: [(String, String, String)] = [("US", "United States", "USD"), ("UK", "United Kingdom", "GBP"), ("CA", "Canada", "CAD"), ("AU", "Australia", "AUD"), ("NZ", "New Zealand", "NZD"), ("EU", "Europe", "EUR"), ("SG", "Singapore", "SGD")]
  static func name(_ code: String) -> String { known.first { $0.0 == code }?.1 ?? code }
  static func currency(_ code: String) -> String { known.first { $0.0 == code }?.2 ?? "USD" }
  static func all(_ x: Extras?) -> [String] { known.map(\.0).filter { m in x?.sealed.contains { $0.prices[m] != nil } ?? false } }
}

enum Day {
  private static let iso = Date.ISO8601FormatStyle().year().month().day()
  static let style = Date.FormatStyle(timeZone: .gmt).day().month(.abbreviated)
  static func date(_ day: String) -> Date? { try? iso.parse(day) }
  static func text(_ date: Date) -> String { iso.format(date) }
  /// "2027-01-01" as "1 Jan", the reader's own way round.
  static func short(_ day: String) -> String {
    date(day)?.formatted(style) ?? day
  }
}

struct AboutView: View {
  @EnvironmentObject var model: Model
  @Environment(\.dismiss) private var dismiss
  @AppStorage(SecondLook.key) private var secondLook = ""
  var body: some View {
    NavigationStack {
      List {
        if let x = model.extras { Section { Picker("Shops in", selection: $model.market) { ForEach(Site.current.regional ? model.pack?.kinds.map(\.code) ?? [] : Market.all(x), id: \.self) { Text(Market.name($0)).tag($0) } } } }
        Section("Prices") { Text(Site.current.priceNote); LabeledContent("Prices of", value: model.pack?.day ?? "") }
        if SecondLook.on { Section {
          Toggle("Second look by our AI reader", isOn: Binding(get: { secondLook == "yes" }, set: { secondLook = $0 ? "yes" : "no" }))
        } header: { Text("Your privacy") } footer: { Text(SecondLook.explained) } }
        Section {
          Text("There is no account. Your collection and the cards you watch stay on this phone. The app downloads the card list, prices and pictures." + (SecondLook.on ? "" : " Cards are read on your phone, and the pictures you take never leave it."))
          Link("Privacy policy", destination: Site.current.url("/privacy#scanner-app"))
        }
        Section { Link("Open \(Site.current.name)", destination: Site.current.url("/?utm_source=scanner_app&utm_medium=app")); Link("Send feedback", destination: Site.current.url("/feedback?utm_source=scanner_app")) }
        Section { Text(Site.current.notice).font(.footnote).foregroundStyle(.secondary) }
      }
      .navigationTitle("About").navigationBarTitleDisplayMode(.inline).toolbar { Button("Done") { dismiss() } }
    }
  }
}
