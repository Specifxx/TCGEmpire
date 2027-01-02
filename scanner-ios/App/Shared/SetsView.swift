import ScanCore
import SwiftUI

/// Every set, how much of it you have, and what the rest would cost.
struct SetsView: View {
  @EnvironmentObject var model: Model
  @State private var query = ""
  var body: some View {
    NavigationStack {
      List {
        if let pack = model.pack {
          let have = Set(model.owned.map(\.card))
          let shown = pack.sets.indices.filter { query.isEmpty || pack.sets[$0].name.localizedCaseInsensitiveContains(query) }
          ForEach(shown, id: \.self) { i in
            let ids = pack.cardsOfSet[i]
            let n = ids.reduce(0) { $0 + (have.contains(pack.cards[$1].id) ? 1 : 0) }
            NavigationLink { SetView(set: i) } label: {
              VStack(alignment: .leading, spacing: 6) {
                HStack { Text(pack.sets[i].name).fontWeight(.medium); Spacer(); Text("\(n) of \(ids.count)").font(.subheadline).monospacedDigit().foregroundStyle(.secondary) }
                ProgressView(value: Double(n), total: Double(max(1, ids.count))).tint(Site.current.accent)
              }.padding(.vertical, 4)
            }
          }
        }
      }
      .scrollContentBackground(.hidden).background(Backdrop())
      .searchable(text: $query, prompt: "Find a set").navigationTitle("Sets")
    }
  }
}

private struct SetView: View {
  @EnvironmentObject var model: Model
  let set: Int
  @State private var missingOnly = false
  var body: some View {
    let pack = model.pack!
    let have = Set(model.owned.map(\.card))
    let all = pack.cardsOfSet[set].map { pack.cards[$0] }
    let missing = all.filter { !have.contains($0.id) }
    let cost = missing.reduce(0) { $0 + (model.price($1)?.cents ?? 0) }
    ScrollView {
      VStack(alignment: .leading, spacing: 4) {
        Text("\(all.count - missing.count) of \(all.count) cards").font(.title3.bold())
        Text("The \(missing.count) you are missing come to \(Money.text(cost, model.currency)) at today's prices.").font(.subheadline).foregroundStyle(.secondary)
        Toggle("Show only what is missing", isOn: $missingOnly).tint(Site.current.accent).padding(.top, 6)
      }.padding(.horizontal, 16)
      LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 12)], spacing: 16) {
        ForEach(missingOnly ? missing : all) { c in NavigationLink { CardView(card: c) } label: { Tile(card: c, faded: !have.contains(c.id)) }.buttonStyle(.plain) }
      }.padding(16)
    }
    .background(Backdrop()).navigationTitle(pack.sets[set].name).navigationBarTitleDisplayMode(.inline)
  }
}
