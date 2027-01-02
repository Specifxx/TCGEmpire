import ScanCore
import SwiftUI

/// Card pictures, kept on the phone once seen.
actor Pictures {
  static let shared = Pictures()
  private let session: URLSession = {
    let c = URLSessionConfiguration.default
    c.urlCache = URLCache(memoryCapacity: 40_000_000, diskCapacity: 400_000_000)
    c.requestCachePolicy = .returnCacheDataElseLoad
    c.timeoutIntervalForRequest = 12
    return URLSession(configuration: c)
  }()
  private var memory: [URL: UIImage] = [:]

  func image(_ url: URL?) async -> UIImage? {
    guard let url else { return nil }
    if let m = memory[url] { return m }
    guard let (d, r) = try? await session.data(from: url), (r as? HTTPURLResponse)?.statusCode == 200, let i = UIImage(data: d) else { return nil }
    if memory.count > 150 { memory.removeAll() }
    memory[url] = i
    return i
  }
}

struct CardPicture: View {
  let card: Card
  var large = false
  @State private var image: UIImage?
  @State private var missing = false
  var body: some View {
    ZStack {
      RoundedRectangle(cornerRadius: 8).fill(.quaternary)
      if let image { Image(uiImage: image).resizable().scaledToFit().clipShape(RoundedRectangle(cornerRadius: large ? 14 : 6)) }
      else if missing { Text(card.name).font(.caption2).multilineTextAlignment(.center).padding(4).foregroundStyle(.secondary) }
    }
    .aspectRatio(63.0 / 88.0, contentMode: .fit)
    .accessibilityLabel(card.name)
    .task(id: card.id) {
      image = nil; missing = false
      if let i = await Pictures.shared.image(card.imageURL(large: large)) { image = i } else { missing = true }
    }
  }
}

/// A product photo.
struct WebPicture: View {
  let url: URL?
  @State private var image: UIImage?
  var body: some View {
    ZStack { RoundedRectangle(cornerRadius: 8).fill(.white); if let image { Image(uiImage: image).resizable().scaledToFit().padding(3) } }
      .accessibilityHidden(true).task(id: url) { image = await Pictures.shared.image(url) }
  }
}
