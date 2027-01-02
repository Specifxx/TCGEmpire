import PhotosUI
import ScanCore
import SwiftUI

/// A card the camera just read, waiting in the tray.
struct Scanned: Identifiable, Equatable {
  let id = UUID()
  var card: Card
  /// Other printings it could be, and other finishes of the same one.
  var others: [Card]
  var sure: Bool
  /// How many of `others` are this very card with a stamp or another finish, which a photo cannot always tell.
  var versions = 0
  var kept = false
  /// The second reader is at it.
  var looking = false
  static func == (a: Scanned, b: Scanned) -> Bool { a.id == b.id && a.card == b.card && a.kept == b.kept && a.sure == b.sure && a.looking == b.looking }
}

struct ScanView: View {
  @EnvironmentObject var model: Model
  @StateObject private var camera = Camera()
  @Environment(\.scenePhase) private var phase
  @State private var tray: [Scanned] = []
  @State private var busy = false
  @State private var message: String?
  @State private var photo: PhotosPickerItem?
  @State private var picking: Scanned?
  @State private var opened: Card?
  /// A scan waiting for the one question about the second look.
  @State private var waiting: (scan: Scanner.Scan, photo: CIImage?, item: UUID?)?
  @AppStorage(SecondLook.key) private var secondLook = ""
  let visible: Bool

  var body: some View {
    NavigationStack {
      VStack(spacing: 12) {
        top
        Spacer()
        note
        if let last = tray.first { ResultCard(item: last, opened: $opened, picking: $picking, keep: keep).transition(.move(edge: .bottom).combined(with: .opacity)).id(last.id) }
        if tray.count > 1 { TrayRow(items: Array(tray.dropFirst().prefix(12)), opened: $opened) }
      }
      .padding(.horizontal, 14).padding(.bottom, 10)
      .animation(.snappy, value: tray)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background { backdrop }
      .toolbar(.hidden, for: .navigationBar)
      .navigationDestination(item: $opened) { CardView(card: $0) }
      .sheet(item: $picking) { item in WhichOne(item: item) { chosen in choose(item, chosen) } }
      .alert("Want a second look when your phone isn't sure?", isPresented: Binding(get: { waiting != nil }, set: { if !$0 { waiting = nil } })) {
        Button("Yes, use it") { secondLook = "yes"; if let w = waiting { Task { await lookAgain(w.scan, photo: w.photo, item: w.item) } } }
        Button("No, stay on my phone", role: .cancel) { secondLook = "no"; if waiting?.item == nil { message = Self.nothing } }
      } message: { Text("The picture of that one card goes to our server, where an AI service (Claude, by Anthropic) reads its name and number. We do not keep it. You can change this under Prices, About.") }
    }
    .onAppear { camera.found = { scan in Task { await take(scan) } }; camera.use(model.scanner) }
    .onChange(of: model.pack?.day) { camera.use(model.scanner) }
    .onChange(of: photo) { _, p in Task { await read(p) } }
    .onChange(of: picking != nil || opened != nil || waiting != nil) { _, covered in camera.pause(covered) }
    .task(id: visible && phase == .active) { if visible && phase == .active && Demo.photo == nil { await camera.start() } else { camera.stop() } }
    #if DEBUG
    .task(id: model.scanner != nil) { if let s = model.scanner { camera.use(s); await Live.play(camera, s.matcher.pack) } }
    #endif
    .task(id: model.scanner != nil) { if let demo = Demo.photo, let s = model.scanner, tray.isEmpty { await read(demo, s) } }
  }

  /// What the camera sees, behind everything: in the background, so its size never moves the buttons off the screen.
  private var backdrop: some View {
    ZStack {
      if let demo = Demo.photo { Color.black.overlay { Image(uiImage: demo).resizable().scaledToFill() }.clipped() } else { Color.black; Preview(session: camera.session) }
      if let c = camera.corners, c.count == 4 {
        Outline(corners: c, aspect: camera.frameAspect).stroke(Site.current.accent, style: StrokeStyle(lineWidth: 4, lineJoin: .round)).animation(.easeOut(duration: 0.15), value: c)
      } else if tray.isEmpty { Guide() }
    }
    .ignoresSafeArea()
  }

  private var top: some View {
    HStack {
      VStack(alignment: .leading, spacing: 1) {
        Text(Site.current.name).font(.headline)
        Text(tray.isEmpty ? "Scanner" : "\(tray.count) scanned, \(Money.text(tray.reduce(0) { $0 + (model.price($1.card)?.cents ?? 0) }, model.currency))").font(.caption).monospacedDigit()
      }
      Spacer()
      if camera.state == .running { Button { camera.toggleTorch() } label: { Image(systemName: camera.torch ? "bolt.fill" : "bolt.slash").frame(width: 44, height: 44) }.accessibilityLabel(camera.torch ? "Turn the light off" : "Turn the light on") }
      PhotosPicker(selection: $photo, matching: .images) { Image(systemName: "photo").frame(width: 44, height: 44) }.accessibilityLabel("Scan a photo")
    }
    .padding(.leading, 16).padding(.trailing, 6).padding(.vertical, 4)
    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18))
    .environment(\.colorScheme, .dark).foregroundStyle(.white)
  }

  @ViewBuilder private var note: some View {
    let text: String? = message ?? (model.failed ? "The card list could not be opened. Please reinstall the app." : model.scanner == nil ? "Opening the card list" : camera.state == .denied ? nil : camera.state == .missing ? "No camera here. Pick a photo of a card instead." : busy ? "Comparing printings" : tray.isEmpty ? Site.current.hint : nil)
    if camera.state == .denied {
      VStack(spacing: 10) {
        Text("The camera is switched off for this app. Turn it on in Settings, or pick a photo of a card.").multilineTextAlignment(.center)
        Button("Open Settings") { UIApplication.shared.open(URL(string: UIApplication.openSettingsURLString)!) }.buttonStyle(.borderedProminent).tint(Site.current.accent).foregroundStyle(Site.current.onAccent)
      }.padding().background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18)).environment(\.colorScheme, .dark)
    } else if let text {
      Text(text).font(.subheadline.weight(.medium)).padding(.horizontal, 16).padding(.vertical, 10).background(.ultraThinMaterial, in: Capsule()).environment(\.colorScheme, .dark).foregroundStyle(.white)
    }
  }

  private static let nothing = "No card found in that photo. Try one with the whole card in view."

  private func take(_ scan: Scanner.Scan, photo: CIImage? = nil) async {
    guard let scanner = model.scanner else { return }
    var done = scan
    if scan.result.needsPictures { busy = true; done = await scanner.settle(scan) { await Pictures.shared.image($0.imageURL())?.cgImage }; busy = false }
    let pack = scanner.matcher.pack
    guard let first = done.result.cards.first else { return }
    let others = (done.result.versions + done.result.cards.dropFirst()).map { pack.cards[$0] }
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    message = nil
    let item = Scanned(card: pack.cards[first], others: others, sure: done.result.certainty == .sure, versions: done.result.versions.count)
    tray.insert(item, at: 0)
    #if DEBUG
    Live.took(item)
    #endif
    UIAccessibility.post(notification: .announcement, argument: pack.cards[first].name)
    if Scanner.wantsSecondLook(done) { await second(done, photo: photo, item: item.id) }
  }

  /// Asks first, once. True when a second look is under way or the question is on the screen.
  @discardableResult private func second(_ scan: Scanner.Scan, photo: CIImage?, item: UUID?) async -> Bool {
    switch SecondLook.choice {
    case "yes": await lookAgain(scan, photo: photo, item: item); return true
    case "": waiting = (scan, photo, item); return true
    default: return false
    }
  }

  /// The card stays on the screen meanwhile; what the reader adds replaces it only if nobody chose or kept it by then.
  private func lookAgain(_ scan: Scanner.Scan, photo: CIImage?, item: UUID?) async {
    guard let scanner = model.scanner else { return }
    let at = { tray.firstIndex { $0.id == item } }
    if let i = at() { tray[i].looking = true } else { busy = true }
    defer { if let i = at() { tray[i].looking = false } else { busy = false } }
    let jpeg = await Task.detached { scanner.picture(of: scan, photo: photo) }.value
    guard let jpeg, let said = await SecondLook.ask(jpeg) else { if item == nil { message = Self.nothing }; return }
    let done = await scanner.combine(scan, said) { await Pictures.shared.image($0.imageURL())?.cgImage }
    let pack = scanner.matcher.pack
    guard done.result.certainty != .none, let first = done.result.cards.first else { if item == nil { message = Self.nothing }; return }
    let others = (done.result.versions + done.result.cards.dropFirst()).map { pack.cards[$0] }
    let sure = done.result.certainty == .sure, versions = done.result.versions.count
    if let i = at() {
      guard !tray[i].kept, !tray[i].sure else { return }
      tray[i].card = pack.cards[first]; tray[i].others = others; tray[i].sure = sure; tray[i].versions = versions
    } else if item == nil {
      message = nil
      tray.insert(Scanned(card: pack.cards[first], others: others, sure: sure, versions: versions), at: 0)
    }
  }

  private func read(_ item: PhotosPickerItem?) async {
    guard let item, let scanner = model.scanner else { return }
    photo = nil
    guard let d = try? await item.loadTransferable(type: Data.self), let i = UIImage(data: d) else { message = "That photo could not be opened."; return }
    await read(i, scanner)
  }

  private func read(_ i: UIImage, _ scanner: Scanner) async {
    busy = true; message = nil
    let upright = UIGraphicsImageRenderer(size: i.size).image { _ in i.draw(at: .zero) }
    let scan = await Task.detached { upright.cgImage.flatMap { scanner.quick(CIImage(cgImage: $0)) } }.value
    busy = false
    let whole = upright.cgImage.map { CIImage(cgImage: $0) }
    guard let scan else { message = Self.nothing; return }
    if scan.result.certainty != .none { await take(scan, photo: whole) } else if await !second(scan, photo: whole, item: nil) { message = Self.nothing }
  }

  private func keep(_ item: Scanned, kind: String?) {
    model.add(item.card, kind: kind)
    if let i = tray.firstIndex(where: { $0.id == item.id }) { tray[i].kept = true }
    UINotificationFeedbackGenerator().notificationOccurred(.success)
  }

  private func choose(_ item: Scanned, _ card: Card) {
    guard let i = tray.firstIndex(where: { $0.id == item.id }) else { return }
    tray[i].others = [tray[i].card] + tray[i].others.filter { $0 != card }
    tray[i].card = card; tray[i].sure = true; tray[i].versions = 0; tray[i].kept = false
  }
}

private struct Guide: View {
  var body: some View {
    RoundedRectangle(cornerRadius: 18).stroke(.white.opacity(0.75), style: StrokeStyle(lineWidth: 3, dash: [34, 22]))
      .aspectRatio(63.0 / 88.0, contentMode: .fit).padding(.horizontal, 54).accessibilityHidden(true)
  }
}

/// The newest scan: what it is, what it costs, keep it or correct it.
private struct ResultCard: View {
  @EnvironmentObject var model: Model
  let item: Scanned
  @Binding var opened: Card?
  @Binding var picking: Scanned?
  let keep: (Scanned, String?) -> Void
  @State private var kind: String?

  /// The picked finish's price, else the plain one's.
  private func shown(_ card: Card) -> (PriceKind, Int)? {
    if let kind, let p = card.prices.first(where: { $0.kind == kind }), let k = model.pack?.kind(kind) { return (k, p.cents) }
    return model.price(card).map { ($0.kind, $0.cents) }
  }

  var body: some View {
    let card = item.card
    let price = shown(card)
    VStack(spacing: 12) {
      HStack(alignment: .top, spacing: 14) {
        Button { opened = card } label: { CardPicture(card: card).frame(width: 84) }
        VStack(alignment: .leading, spacing: 4) {
          Text(card.name).font(.headline).lineLimit(2)
          Text("\(model.pack?.set(of: card).name ?? "") \(card.number)").font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
          if let price { Text(Money.text(price.1, price.0.currency)).font(.title2.bold()).monospacedDigit() } else { Text("No price yet").font(.subheadline).foregroundStyle(.secondary) }
          if !Site.current.regional, card.prices.count > 1 {
            Picker("Finish", selection: Binding(get: { kind ?? card.prices[0].kind }, set: { kind = $0 })) { ForEach(card.prices, id: \.kind) { Text(model.pack?.kind($0.kind)?.name ?? $0.kind).tag($0.kind) } }.pickerStyle(.menu).tint(Site.current.accent).padding(.leading, -12)
          }
        }
        Spacer(minLength: 0)
      }
      if item.looking { Label { Text("Having a second look") } icon: { ProgressView() }.font(.subheadline).frame(maxWidth: .infinity, alignment: .leading) }
      else if !item.sure { Button { picking = item } label: { Label("This card has look-alikes. Check it is the right one.", systemImage: "exclamationmark.triangle").font(.subheadline).frame(maxWidth: .infinity, alignment: .leading) }.tint(.orange) }
      else if item.versions > 0 { Button { picking = item } label: { Label("Has a stamp or a special foil? Pick that version, its price differs.", systemImage: "seal").font(.subheadline).frame(maxWidth: .infinity, alignment: .leading) }.tint(.secondary) }
      HStack(spacing: 10) {
        Button { keep(item, kind) } label: { Label(item.kept ? "Add another" : "Add to collection", systemImage: item.kept ? "checkmark" : "plus").frame(maxWidth: .infinity).padding(.vertical, 4) }
          .buttonStyle(.borderedProminent).tint(Site.current.accent).foregroundStyle(Site.current.onAccent)
        if !item.others.isEmpty { Button("Wrong card?") { picking = item }.buttonStyle(.bordered).padding(.vertical, 4) }
      }
      if let set = model.pack?.set(of: card) { SiteLink(card: card, set: set) }
    }
    .padding(14).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 22))
  }
}

private struct TrayRow: View {
  let items: [Scanned]
  @Binding var opened: Card?
  var body: some View {
    ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 8) { ForEach(items) { i in Button { opened = i.card } label: { CardPicture(card: i.card).frame(height: 62) } } } }
  }
}

/// The other printings, side by side with their prices.
private struct WhichOne: View {
  @EnvironmentObject var model: Model
  @Environment(\.dismiss) private var dismiss
  let item: Scanned
  let choose: (Card) -> Void
  @State private var query = ""
  var body: some View {
    NavigationStack {
      let cards = query.count >= 2 ? (model.scanner?.matcher.search(query, limit: 60) ?? []).compactMap { model.pack?.cards[$0] } : [item.card] + item.others
      ScrollView { LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 12)], spacing: 16) { ForEach(cards) { c in Button { choose(c); dismiss() } label: { Tile(card: c) }.buttonStyle(.plain) } }.padding(16) }
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Name or number")
        .navigationTitle("Which one is it?").navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
    }
  }
}

struct Tile: View {
  @EnvironmentObject var model: Model
  let card: Card
  var faded = false
  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      CardPicture(card: card).opacity(faded ? 0.35 : 1)
      Text(card.name).font(.caption.weight(.semibold)).lineLimit(1)
      Text("\(model.pack?.set(of: card).name ?? "") \(card.number)").font(.caption2).foregroundStyle(.secondary).lineLimit(1)
      if let p = model.price(card) { Text(Money.text(p.cents, p.kind.currency)).font(.caption.weight(.semibold)).monospacedDigit() } else { Text("No price yet").font(.caption2).foregroundStyle(.secondary) }
    }
  }
}
