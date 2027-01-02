import SwiftUI
import ScanCore

extension Site {
  /// MTG Compare: a ledger of what you own, and a deck check that says what is missing and what it costs.
  static let current = Site(
    id: "mtg", name: "MTG Compare", host: "mtgcompare.app",
    accent: Color(red: 0.60, green: 0.36, blue: 0.90), onAccent: .white, backdrop: [Color(red: 0.12, green: 0.08, blue: 0.22), Color(red: 0.04, green: 0.03, blue: 0.08)], scheme: .dark,
    extraTab: .deck, collection: .ledger, priceNote: "TCGplayer market price, in US dollars: what the card has been selling for.", regional: false,
    hint: "Hold a Magic card in front of the camera",
    notice: "MTG Compare is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.",
    sealedFirst: false, up: Color(red: 0.35, green: 0.86, blue: 0.55), down: Color(red: 1, green: 0.50, blue: 0.48),
    cardPath: { card, set in "/card-prices/\(set.slug)/\(card.slug)" })
}
