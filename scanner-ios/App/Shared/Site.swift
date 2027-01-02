import SwiftUI
import ScanCore

/// Ours, not Foundation's text scanner.
typealias Scanner = ScanCore.Scanner

/// What makes one app different from the next. Each app's own is in App/Sites/<site>/Site.swift.
struct Site {
  enum ExtraTab { case sets, deck }
  enum CollectionStyle { case gallery, binder, ledger }
  let id: String, name: String, host: String
  let accent: Color, onAccent: Color, backdrop: [Color], scheme: ColorScheme
  let extraTab: ExtraTab, collection: CollectionStyle
  let priceNote: String
  /// Prices are one per market (Rift) rather than one per finish (Dex, MTG).
  let regional: Bool
  let hint: String, notice: String
  /// Sealed products before the week's moves on the Prices tab.
  let sealedFirst: Bool
  let up: Color, down: Color
  let cardPath: (Card, CardSet) -> String

  func url(_ path: String) -> URL { URL(string: "https://\(host)\(path)")! }
  func cardURL(_ card: Card, _ set: CardSet) -> URL { url(cardPath(card, set) + "?utm_source=scanner_app&utm_medium=app") }
  /// Today's card list, rebuilt every morning by .github/workflows/scanner-packs.yml.
  var packURL: URL { URL(string: "https://raw.githubusercontent.com/Specifxx/TCGEmpire/scanner-packs/\(id).tsv")! }
  var extrasURL: URL { URL(string: "https://raw.githubusercontent.com/Specifxx/TCGEmpire/scanner-packs/\(id)-extras.json")! }
  /// Rift keeps one address for every market; Dex and MTG have one a market.
  func sealedURL(_ s: Extras.Sealed, market: String) -> URL { url("/\(regional ? "" : market.lowercased() + "/")\(s.path)?utm_source=scanner_app&utm_medium=app") }
}

struct Backdrop: View {
  var body: some View { LinearGradient(colors: Site.current.backdrop, startPoint: .top, endPoint: .bottom).ignoresSafeArea() }
}

enum Money {
  static func text(_ cents: Int, _ currency: String) -> String { (Double(cents) / 100).formatted(.currency(code: currency).presentation(.narrow)) }
}
