import SwiftUI
import ScanCore

extension Site {
  /// RiftCompare: every store's price in six markets, live on the card page.
  static let current = Site(
    id: "rift", name: "RiftCompare", host: "riftcompare.com",
    accent: Color(red: 0.21, green: 0.82, blue: 0.51), onAccent: .black, backdrop: [Color(red: 0.07, green: 0.13, blue: 0.24), Color(red: 0.03, green: 0.05, blue: 0.10)], scheme: .dark,
    extraTab: .sets, collection: .gallery, priceNote: "Cheapest shop price found by RiftCompare. Postage is extra.", regional: true,
    hint: "Hold a Riftbound card in front of the camera",
    notice: "RiftCompare was created under Riot Games' \"Legal Jibber Jabber\" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.",
    cardPath: { card, _ in "/card/\(card.slug)" })
}
