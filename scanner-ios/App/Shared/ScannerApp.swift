import ScanCore
import SwiftUI
import UserNotifications

@main struct ScannerApp: App {
  @StateObject private var model = Model.shared
  @Environment(\.scenePhase) private var phase
  init() { UNUserNotificationCenter.current().delegate = AlertTaps.shared }
  @State private var tab = Demo.tab
  var body: some Scene {
    WindowGroup {
      TabView(selection: $tab) {
        ScanView(visible: tab == 0).tabItem { Label("Scan", systemImage: "viewfinder") }.tag(0)
        CollectionView().tabItem { Label(Site.current.collection == .binder ? "Binder" : "Collection", systemImage: Site.current.collection == .binder ? "book.closed" : "square.stack.3d.up") }.tag(1)
        Group { if Site.current.extraTab == .deck { DeckView() } else { SetsView() } }
          .tabItem { if Site.current.extraTab == .deck { Label("Deck check", systemImage: "checklist") } else { Label("Sets", systemImage: "square.grid.3x3") } }.tag(2)
        PricesView().tabItem { Label("Prices", systemImage: "chart.line.uptrend.xyaxis") }.tag(3)
      }
      .tint(Site.current.accent).preferredColorScheme(Site.current.scheme)
      .environmentObject(model)
      .task { await model.start() }
      .onChange(of: model.opening) { _, card in if card != nil { tab = 3 } }
      .onChange(of: phase) { _, now in if now == .background && !model.watches.isEmpty { Alerts.schedule() } else if now == .active && model.scanner != nil { Task { await model.daily() } } }
    }
    .backgroundTask(.appRefresh(Alerts.task)) { await Model.shared.checkInBackground() }
  }
}

/// Fills the screens for the store pictures and the simulator check: `-demoTab 1 -demoPhoto /path.jpg`. Not in the app people get.
@MainActor enum Demo {
  #if DEBUG
  static let on = UserDefaults.standard.object(forKey: "demoTab") != nil
  static let tab = UserDefaults.standard.integer(forKey: "demoTab")
  static let photo = UserDefaults.standard.string(forKey: "demoPhoto").flatMap { UIImage(contentsOfFile: $0) }
  static let query = UserDefaults.standard.string(forKey: "demoQuery") ?? ""
  static let open = UserDefaults.standard.string(forKey: "demoOpen") ?? ""
  static let sealed = UserDefaults.standard.bool(forKey: "demoSealed")
  static func fill(_ m: Model) { if on { Task { await m.fillDemo(UserDefaults.standard.string(forKey: "demoCards") ?? "") } } }
  #else
  static let on = false, sealed = false, tab = 0, photo: UIImage? = nil, query = "", open = ""
  static func fill(_ m: Model) {}
  #endif
}

#if DEBUG
extension Model {
  func fillDemo(_ ids: String) async {
    while pack == nil { try? await Task.sleep(for: .milliseconds(100)) }
    if let d = UserDefaults.standard.string(forKey: "demoDeck") { deckText = d.replacingOccurrences(of: ";", with: "\n") }
    for (n, id) in ids.split(separator: ",").enumerated() { if let p = pack, let i = p.byID[String(id)] { add(p.cards[i], copies: n % 5 == 3 ? 2 : 1); if n < 3 && UserDefaults.standard.bool(forKey: "demoWatch") { startWatching(p.cards[i]) } } }
    // A sample collection with a sample fortnight, to see the chart.
    if let end = pack.flatMap({ Day.date($0.day) }) {
      let swing = [0.93, 0.94, 0.935, 0.95, 0.96, 0.955, 0.95, 0.965, 0.97, 0.98, 0.975, 0.985, 0.99, 1]
      demoWorth(swing.enumerated().map { n, k in Worth(day: Day.text(end.addingTimeInterval(Double(n - 13) * 86400)), currency: currency, cents: Int(Double(total) * k)) })
    }
  }
}
#endif
