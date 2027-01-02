import ScanCore
import SwiftUI

struct SearchView: View {
  @EnvironmentObject var model: Model
  @State private var query = Demo.query
  @State private var hits: [Card] = []
  @State private var about = false
  @State private var path: [Card] = []
  var body: some View {
    NavigationStack(path: $path) {
      ScrollView {
        if query.count >= 2 && hits.isEmpty { ContentUnavailableView.search(text: query) }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 12)], spacing: 16) { ForEach(hits) { c in NavigationLink(value: c) { Tile(card: c) }.buttonStyle(.plain) } }.padding(16)
        if query.count < 2, let p = model.pack { Text("\(p.cards.count.formatted()) cards from \(p.sets.count) sets").foregroundStyle(.secondary).padding(.top, 40) }
      }
      .background(Backdrop()).navigationTitle("Search")
      .navigationDestination(for: Card.self) { CardView(card: $0) }
      .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Name or number")
      .toolbar { Button { about = true } label: { Image(systemName: "info.circle").accessibilityLabel("About this app") } }
      .sheet(isPresented: $about) { AboutView() }
      .task(id: model.scanner != nil) { if let p = model.pack, let i = p.byID[Demo.open] { path = [p.cards[i]] } }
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
}

struct AboutView: View {
  @EnvironmentObject var model: Model
  @Environment(\.dismiss) private var dismiss
  var body: some View {
    NavigationStack {
      List {
        if Site.current.regional, let pack = model.pack { Section { Picker("Show prices for", selection: $model.market) { ForEach(pack.kinds, id: \.code) { Text($0.name).tag($0.code) } } } }
        Section("Prices") { Text(Site.current.priceNote); LabeledContent("Prices of", value: model.pack?.day ?? "") }
        Section("Your privacy") {
          Text("Cards are read on your phone. Pictures are never sent anywhere, there is no account, and your collection stays on this phone. The app downloads the card list, prices and card pictures.")
          Link("Privacy policy", destination: Site.current.url("/privacy"))
        }
        Section { Link("Open \(Site.current.name)", destination: Site.current.url("/?utm_source=scanner_app&utm_medium=app")); Link("Send feedback", destination: Site.current.url("/feedback?utm_source=scanner_app")) }
        Section { Text(Site.current.notice).font(.footnote).foregroundStyle(.secondary) }
      }
      .navigationTitle("About").navigationBarTitleDisplayMode(.inline).toolbar { Button("Done") { dismiss() } }
    }
  }
}
