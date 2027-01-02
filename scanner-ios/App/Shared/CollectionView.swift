import ScanCore
import SwiftUI

struct CollectionView: View {
  @EnvironmentObject var model: Model
  @State private var order = Order.newest
  @State private var asking = false
  enum Order: String, CaseIterable { case newest = "Newest", value = "Most valuable", name = "Name", set = "Set" }

  private var rows: [Owned] {
    switch order {
    case .newest: return model.owned
    case .value: return model.owned.sorted { (model.price($0)?.cents ?? 0) > (model.price($1)?.cents ?? 0) }
    case .name: return model.owned.sorted { $0.name < $1.name }
    case .set: return model.owned.sorted { ($0.set, $0.number) < ($1.set, $1.number) }
    }
  }

  var body: some View {
    NavigationStack {
      Group {
        if model.owned.isEmpty { ContentUnavailableView("No cards yet", systemImage: "square.stack.3d.up", description: Text("Scan a card and press Add to collection.")) } else {
          switch Site.current.collection {
          case .gallery: gallery
          case .binder: binder
          case .ledger: ledger
          }
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity).background(Backdrop())
      .navigationTitle(Site.current.collection == .binder ? "Binder" : "Collection")
      .navigationDestination(for: Card.self) { CardView(card: $0) }
      .toolbar {
        if !model.owned.isEmpty {
          Menu {
            Picker("Order", selection: $order) { ForEach(Order.allCases, id: \.self) { Text($0.rawValue) } }
            if let url = model.csv() { ShareLink("Export as a spreadsheet", item: url) }
            Button("Empty the collection", systemImage: "trash", role: .destructive) { asking = true }
          } label: { Image(systemName: "ellipsis.circle").accessibilityLabel("Collection options") }
        }
      }
      .confirmationDialog("Remove all \(model.copies) cards?", isPresented: $asking, titleVisibility: .visible) { Button("Remove them all", role: .destructive) { model.clear() } }
    }
  }

  private var header: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(Money.text(model.total, model.currency)).font(.system(size: 40, weight: .bold, design: .rounded)).monospacedDigit()
      Text("\(model.copies) \(model.copies == 1 ? "card" : "cards"), prices of \(model.pack?.day ?? "")").font(.subheadline).foregroundStyle(.secondary)
      WorthChart(points: model.worthShown, currency: model.currency).padding(.top, 8)
    }.frame(maxWidth: .infinity, alignment: .leading)
  }

  private func card(_ o: Owned) -> Card? { model.pack.flatMap { p in p.byID[o.card].map { p.cards[$0] } } }

  private var gallery: some View {
    ScrollView {
      header.padding(.horizontal, 16)
      LazyVGrid(columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible())], spacing: 18) {
        ForEach(rows) { o in if let c = card(o) { NavigationLink(value: c) { Tile(card: c).overlay(alignment: .topTrailing) { Count(o.copies) } }.buttonStyle(.plain) } }
      }.padding(16)
    }
  }

  /// Nine pockets a page, turned like a binder.
  private var binder: some View {
    let all = rows
    let pages = stride(from: 0, to: all.count, by: 9).map { Array(all[$0..<min($0 + 9, all.count)]) }
    // The page's own height, so the chart above never pushes the top pockets out of it: three rows of pockets, the gaps, the page's edge and the dots.
    return GeometryReader { g in ScrollView { VStack(spacing: 12) {
      header.padding(.horizontal, 20)
      TabView {
        ForEach(Array(pages.enumerated()), id: \.offset) { n, page in
          LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
            ForEach(0..<9, id: \.self) { i in
              if i < page.count, let c = card(page[i]) { NavigationLink(value: c) { CardPicture(card: c).overlay(alignment: .topTrailing) { Count(page[i].copies) } } } else { RoundedRectangle(cornerRadius: 6).strokeBorder(.tertiary, style: StrokeStyle(lineWidth: 1, dash: [5, 4])).aspectRatio(63.0 / 88.0, contentMode: .fit) }
            }
          }
          .padding(12).background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: 16)).shadow(color: .black.opacity(0.08), radius: 10, y: 4)
          .padding(.horizontal, 18).padding(.bottom, 44).frame(maxHeight: .infinity, alignment: .top)
          .accessibilityElement(children: .contain).accessibilityLabel("Page \(n + 1) of \(pages.count)")
        }
      }
      .tabViewStyle(.page(indexDisplayMode: .automatic)).indexViewStyle(.page(backgroundDisplayMode: .always))
      .frame(height: max(0, g.size.width - 76) / 3 * 88 / 63 * 3 + 84)
    } } }
  }

  private var ledger: some View {
    List {
      Section { header.listRowBackground(Color.clear) }
      Section {
        ForEach(rows) { o in
          if let c = card(o) {
            NavigationLink(value: c) {
              HStack(spacing: 12) {
                CardPicture(card: c).frame(width: 38)
                VStack(alignment: .leading, spacing: 2) { Text(o.name).fontWeight(.medium).lineLimit(1); Text("\(o.set)\(o.number.isEmpty ? "" : " " + o.number)\(model.pack?.kind(o.kind).map { o.kind == "N" ? "" : ", \($0.name)" } ?? "")").font(.caption).foregroundStyle(.secondary).lineLimit(1) }
                Spacer()
                VStack(alignment: .trailing, spacing: 2) { if let p = model.price(o) { Text(Money.text(p.cents * o.copies, p.currency)).monospacedDigit() }; Text("\(o.copies) ×").font(.caption).foregroundStyle(.secondary) }
              }
            }.swipeActions { Button("Remove one") { model.change(o, by: -1) }.tint(.red) }
          }
        }
      }
    }.scrollContentBackground(.hidden)
  }
}

private struct Count: View {
  let n: Int
  init(_ n: Int) { self.n = n }
  var body: some View { if n > 1 { Text("\(n)").font(.caption.bold()).padding(.horizontal, 7).padding(.vertical, 3).background(Site.current.accent, in: Capsule()).foregroundStyle(Site.current.onAccent).padding(5) } }
}
