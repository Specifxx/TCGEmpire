import ScanCore
import SwiftUI

/// Paste a decklist; see what you own and what the rest costs at the cheapest printing.
struct DeckView: View {
  @EnvironmentObject var model: Model
  @State private var lines: [DeckLine] = []
  @State private var unknown: [String] = []
  @FocusState private var typing: Bool

  var body: some View {
    NavigationStack {
      List {
        Section {
          TextField("4 Lightning Bolt\n1 Sol Ring", text: $model.deckText, axis: .vertical).lineLimit(4...10).focused($typing).autocorrectionDisabled().textInputAutocapitalization(.words)
          HStack { Button("Check this deck") { typing = false; check() }.buttonStyle(.borderedProminent).tint(Site.current.accent).foregroundStyle(Site.current.onAccent).disabled(model.deckText.isEmpty); Spacer(); PasteButton(payloadType: String.self) { s in Task { @MainActor in model.deckText = s.first ?? ""; check() } }.labelStyle(.titleAndIcon).tint(.gray) }
        } header: { Text("Decklist") } footer: { Text("One card a line, with the number of copies first. A list copied from any deck builder works.") }
        if !lines.isEmpty {
          let need = lines.reduce(0) { $0 + max(0, $1.wanted - $1.have) }, cost = lines.reduce(0) { $0 + max(0, $1.wanted - $1.have) * ($1.cents ?? 0) }
          Section {
            VStack(alignment: .leading, spacing: 2) {
              Text(need == 0 ? "You own the whole deck" : Money.text(cost, model.currency)).font(.system(size: 34, weight: .bold, design: .rounded)).monospacedDigit()
              Text(need == 0 ? "Every card is in your collection." : "for the \(need) \(need == 1 ? "card" : "cards") you are missing, each at its cheapest printing").font(.subheadline).foregroundStyle(.secondary)
            }.listRowBackground(Color.clear)
          }
          Section {
            ForEach(lines) { l in
              NavigationLink { CardView(card: l.card) } label: {
                HStack { Image(systemName: l.have >= l.wanted ? "checkmark.circle.fill" : "circle").foregroundStyle(l.have >= l.wanted ? Site.current.accent : .secondary).accessibilityLabel(l.have >= l.wanted ? "Owned" : "Missing")
                  VStack(alignment: .leading) { Text(l.name); Text("You have \(min(l.have, l.wanted)) of \(l.wanted)").font(.caption).foregroundStyle(.secondary) }
                  Spacer(); if let c = l.cents { Text(Money.text(c, model.currency)).monospacedDigit() } }
              }
            }
          }
        }
        if !unknown.isEmpty { Section("Not recognised") { ForEach(unknown, id: \.self) { Text($0) } } }
      }
      .scrollContentBackground(.hidden).background(Backdrop()).navigationTitle("Deck check")
      .task(id: Demo.on ? "\(model.scanner != nil) \(model.owned.count) \(model.deckText)" : "") { if Demo.on, model.scanner != nil, !model.deckText.isEmpty { check() } }
    }
  }

  private func check() {
    guard let m = model.scanner?.matcher else { return }
    let result = DeckList.check(model.deckText, matcher: m) { c in model.copies(of: c) }
    lines = result.lines; unknown = result.unknown
  }
}
