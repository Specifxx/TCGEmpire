import SwiftUI
import ScanCore

extension Site {
  /// DexCompare: a nine-pocket binder and set checklists, with every finish priced.
  static let current = Site(
    id: "dex", name: "DexCompare", host: "dexcompare.io",
    accent: Color(red: 0.82, green: 0.19, blue: 0.04), onAccent: .white, backdrop: [Color(red: 0.97, green: 0.96, blue: 0.95), Color(red: 0.95, green: 0.93, blue: 0.90)], scheme: .light,
    extraTab: .sets, collection: .binder, priceNote: "TCGplayer market price, in US dollars: what the card has been selling for.", regional: false,
    hint: "Hold a card in front of the camera",
    notice: "DexCompare is an independent price guide. It is not affiliated with, endorsed or sponsored by Nintendo, Creatures, GAME FREAK or The Pokémon Company. Card names describe the cards being priced.",
    sealedFirst: false, up: Color(red: 0.05, green: 0.45, blue: 0.24), down: Color(red: 0.72, green: 0.11, blue: 0.11),
    cardPath: { card, set in "/card-prices/\(set.slug)/\(card.slug)" })
}
