import SwiftUI

@main struct ScannerApp: App {
  @StateObject private var model = Model()
  @State private var tab = Demo.tab
  var body: some Scene {
    WindowGroup {
      TabView(selection: $tab) {
        ScanView(visible: tab == 0).tabItem { Label("Scan", systemImage: "viewfinder") }.tag(0)
        CollectionView().tabItem { Label(Site.current.collection == .binder ? "Binder" : "Collection", systemImage: Site.current.collection == .binder ? "book.closed" : "square.stack.3d.up") }.tag(1)
        Group { if Site.current.extraTab == .deck { DeckView() } else { SetsView() } }
          .tabItem { if Site.current.extraTab == .deck { Label("Deck check", systemImage: "checklist") } else { Label("Sets", systemImage: "square.grid.3x3") } }.tag(2)
        SearchView().tabItem { Label("Search", systemImage: "magnifyingglass") }.tag(3)
      }
      .tint(Site.current.accent).preferredColorScheme(Site.current.scheme)
      .environmentObject(model)
      .task { await model.start() }
    }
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
  static func fill(_ m: Model) { if on { Task { await m.fillDemo(UserDefaults.standard.string(forKey: "demoCards") ?? "") } } }
  #else
  static let on = false, tab = 0, photo: UIImage? = nil, query = "", open = ""
  static func fill(_ m: Model) {}
  #endif
}

#if DEBUG
extension Model {
  func fillDemo(_ ids: String) async {
    while pack == nil { try? await Task.sleep(for: .milliseconds(100)) }
    if let d = UserDefaults.standard.string(forKey: "demoDeck") { deckText = d.replacingOccurrences(of: ";", with: "\n") }
    for (n, id) in ids.split(separator: ",").enumerated() { if let p = pack, let i = p.byID[String(id)] { add(p.cards[i], copies: n % 5 == 3 ? 2 : 1) } }
  }
}
#endif
