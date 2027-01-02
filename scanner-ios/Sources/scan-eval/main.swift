import CoreImage
import CoreImage.CIFilterBuiltins
import Foundation
import ImageIO
import ScanCore

// How good is the scanner? Takes real card pictures, turns them into the kind of photo a phone takes (on a table, tilted, dim, glare,
// far away, a little blurred), scans them with the app's own code and counts.
//   scan-eval <pack.tsv> <cards> <out folder> [seller-photos.json]
// seller-photos.json: [{"id": card id, "url": a photo a seller took, "title": "..."}]: real hand-made photos, no synthetic step.

setvbuf(stdout, nil, _IOLBF, 0)
let args = CommandLine.arguments
guard args.count >= 4, let count = Int(args[2]) else { fatalError("scan-eval <pack.tsv> <cards> <out> [photos.json]") }
let pack = try Pack(url: URL(fileURLWithPath: args[1]))
let out = URL(fileURLWithPath: args[3])
try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
var t0 = Date()
let scanner = Scanner(pack: pack)
print("\(pack.site): \(pack.cards.count) cards, matcher ready in \(String(format: "%.2f", -t0.timeIntervalSinceNow)) s")

struct RNG: RandomNumberGenerator { var s: UInt64; mutating func next() -> UInt64 { s ^= s << 13; s ^= s >> 7; s ^= s << 17; return s } }
// Other cards every run, so the rules are never fitted to one sample; SEED repeats a run.
let seed = UInt64(ProcessInfo.processInfo.environment["SEED"] ?? "") ?? 20270102
print("seed \(seed)")
var rng = RNG(s: seed)
let session: URLSession = { let c = URLSessionConfiguration.default; c.timeoutIntervalForRequest = 20; c.httpMaximumConnectionsPerHost = 6; return URLSession(configuration: c) }()

func image(_ data: Data) -> CGImage? { CGImageSourceCreateWithData(data as CFData, nil).flatMap { CGImageSourceCreateImageAtIndex($0, 0, nil) } }
func fetch(_ url: URL?) async -> CGImage? {
  guard let url else { return nil }
  for wait in [0, 1, 3] {
    if wait > 0 { try? await Task.sleep(nanoseconds: UInt64(wait) * 1_000_000_000) }
    if let (d, r) = try? await session.data(from: url), (r as? HTTPURLResponse)?.statusCode == 200, let i = image(d) { return i }
  }
  return nil
}
actor Cache { var d: [String: CGImage] = [:]; func get(_ k: String) -> CGImage? { d[k] }; func put(_ k: String, _ v: CGImage) { if d.count > 400 { d.removeAll() }; d[k] = v } }
let cache = Cache()
let load: @Sendable (Card) async -> CGImage? = { c in
  if let i = await cache.get(c.id) { return i }
  guard let i = await fetch(c.imageURL()) else { return nil }
  await cache.put(c.id, i)
  return i
}

enum Look: String, CaseIterable { case plain, tilted, dim, glare, far, blurred }
let ctx = CIContext()

func photo(_ card: CGImage, _ look: Look) -> CIImage {
  let W = 1080.0, H = 1440.0
  let r = { (a: Double, b: Double) in Double.random(in: a...b, using: &rng) }
  // A table: a random colour with grain.
  let base = CIImage(color: CIColor(red: r(0.12, 0.75), green: r(0.12, 0.65), blue: r(0.1, 0.6))).cropped(to: CGRect(x: 0, y: 0, width: W, height: H))
  let noise = CIFilter.randomGenerator().outputImage!.applyingFilter("CIColorControls", parameters: ["inputSaturation": 0, "inputContrast": 0.25]).applyingFilter("CIColorMatrix", parameters: ["inputAVector": CIVector(x: 0, y: 0, z: 0, w: 0.16)]).cropped(to: base.extent)
  let table = noise.composited(over: base)
  let src = CIImage(cgImage: card)
  let width = W * (look == .far ? r(0.5, 0.58) : r(0.7, 0.84)), height = width * 1.4
  let skew = look == .tilted ? 0.09 : 0.025, turn = (look == .tilted ? r(-14, 14) : r(-4, 4)) * .pi / 180
  let cx = W / 2 + r(-30, 30), cy = H / 2 + r(-40, 40)
  func corner(_ sx: Double, _ sy: Double) -> CGPoint {
    let x = sx * width / 2 + r(-skew, skew) * width, y = sy * height / 2 + r(-skew, skew) * width
    return CGPoint(x: cx + x * cos(turn) - y * sin(turn), y: cy + x * sin(turn) + y * cos(turn))
  }
  let f = CIFilter.perspectiveTransform()
  f.inputImage = src; f.topLeft = corner(-1, 1); f.topRight = corner(1, 1); f.bottomRight = corner(1, -1); f.bottomLeft = corner(-1, -1)
  let placed = f.outputImage!
  let shadow = placed.applyingFilter("CIColorMatrix", parameters: ["inputRVector": CIVector(x: 0, y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: 0, z: 0, w: 0), "inputBVector": CIVector(x: 0, y: 0, z: 0, w: 0), "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 0.45)]).applyingGaussianBlur(sigma: 9).transformed(by: CGAffineTransform(translationX: 6, y: -9))
  var p = placed.composited(over: shadow.composited(over: table))
  if look == .glare || look == .tilted {
    let g = CIFilter.radialGradient()
    g.center = CGPoint(x: cx + r(-0.35, 0.35) * width, y: cy + r(-0.35, 0.4) * height); g.radius0 = 20; g.radius1 = Float(look == .glare ? r(240, 420) : 200)
    g.color0 = CIColor(red: 1, green: 1, blue: 1, alpha: look == .glare ? 0.8 : 0.45); g.color1 = CIColor(red: 1, green: 1, blue: 1, alpha: 0)
    p = g.outputImage!.cropped(to: base.extent).composited(over: p)
  }
  if look == .dim { p = p.applyingFilter("CIExposureAdjust", parameters: ["inputEV": -2.0]).applyingFilter("CITemperatureAndTint", parameters: ["inputNeutral": CIVector(x: 6500, y: 0), "inputTargetNeutral": CIVector(x: 4300, y: 0)]) }
  let blur = look == .blurred ? 2.2 : 0.8
  p = p.clampedToExtent().applyingGaussianBlur(sigma: blur).cropped(to: base.extent)
  let cg = ctx.createCGImage(p, from: base.extent)!
  return CIImage(cgImage: cg)
}

func save(_ i: CGImage, _ name: String) {
  let u = out.appendingPathComponent(name)
  if let d = CGImageDestinationCreateWithURL(u as CFURL, "public.jpeg" as CFString, 1, nil) { CGImageDestinationAddImage(d, i, [kCGImageDestinationLossyCompressionQuality: 0.7] as CFDictionary); CGImageDestinationFinalize(d) }
}

func name(_ i: Int) -> String { let c = pack.cards[i]; return "\(c.name) [\(pack.sets[c.set].name) \(c.number)]" }
func plainName(_ s: String) -> String { s.split(separator: "(").first.map { $0.trimmingCharacters(in: .whitespaces).lowercased() } ?? s }
func same(_ a: Int, _ b: Int) -> Bool { let x = pack.cards[a], y = pack.cards[b]; return a == b || (x.set == y.set && x.number == y.number && (!x.number.isEmpty || x.name == y.name) && plainName(x.name.components(separatedBy: " - ")[0]) == plainName(y.name.components(separatedBy: " - ")[0])) }

// The second look (src/lib/scan/read.ts, served by scripts/scan-eval/app-server.ts): asked only when the phone is not sure, as in the app.
let readerURL = ProcessInfo.processInfo.environment["READER_URL"].flatMap { URL(string: $0) }
var asked = 0, unanswered = 0
var changes: [String] = []
func secondLook(_ jpeg: Data) async -> SecondReading? {
  guard let readerURL else { return nil }
  var q = URLRequest(url: readerURL)
  q.httpMethod = "POST"; q.timeoutInterval = 30
  q.setValue("application/json", forHTTPHeaderField: "Content-Type")
  q.httpBody = try? JSONSerialization.data(withJSONObject: ["game": pack.site, "image": jpeg.base64EncodedString()])
  struct Answer: Decodable { let reading: SecondReading }
  guard let (d, r) = try? await session.data(for: q), (r as? HTTPURLResponse)?.statusCode == 200 else { return nil }
  return (try? JSONDecoder().decode(Answer.self, from: d))?.reading
}

struct Tally { var n = 0, sure = 0, sureRight = 0, first = 0, card = 0, listed = 0, nameRight = 0, none = 0, pictures = 0; var ms: [Double] = [] }
var tallies: [String: Tally] = [:]
var misses: [String] = []
var likenessRows: [String] = []

func score(_ truth: Int, _ input: CIImage, _ key: [String], _ tag: String) async {
  let t = Date()
  guard let quick = scanner.quick(input) else { for k in key { tallies[k, default: Tally()].n += 1; tallies[k]!.none += 1 }; return }
  let textMs = -t.timeIntervalSinceNow * 1000
  let scan = await scanner.settle(quick, load: load)
  let r = scan.result
  let first = r.cards.first.map { same($0, truth) } ?? false
  // The same print with a stamp or another foil: the app names the card and offers these as its versions.
  let card = first || (r.cards.first.map { scanner.matcher.sameCard($0, truth) } ?? false)
  let listed = card || r.cards.prefix(12).contains { same($0, truth) }
  let nameOK = r.cards.first.map { plainName(pack.cards[$0].name.components(separatedBy: " - ")[0]) == plainName(pack.cards[truth].name.components(separatedBy: " - ")[0]) } ?? false
  for k in key {
    var x = tallies[k, default: Tally()]
    x.n += 1; x.ms.append(textMs)
    if r.certainty == .sure { x.sure += 1; if card { x.sureRight += 1 } }
    if first { x.first += 1 }; if card { x.card += 1 }; if listed { x.listed += 1 }; if nameOK { x.nameRight += 1 }
    if r.certainty == .none { x.none += 1 }; if quick.result.needsPictures { x.pictures += 1 }
    tallies[k] = x
  }
  if !scan.likeness.isEmpty {
    let mine = scan.likeness.first { scanner.matcher.sameCard($0.key, truth) }?.value ?? -1
    let other = scan.likeness.filter { !scanner.matcher.sameCard($0.key, truth) }.values.max() ?? -1
    likenessRows.append(String(format: "%.3f\t%.3f\t%@", mine, other, tag))
  }
  if readerURL != nil {
    var after = scan, said: SecondReading?
    if Scanner.wantsSecondLook(scan), let j = scanner.picture(of: scan, photo: input) {
      asked += 1
      said = await secondLook(j)
      if let said { after = await scanner.combine(scan, said, load: load) } else { unanswered += 1 }
    }
    let a = after.result
    let first2 = a.cards.first.map { same($0, truth) } ?? false
    let card2 = first2 || (a.cards.first.map { scanner.matcher.sameCard($0, truth) } ?? false)
    for k in key {
      let k = "2nd look: " + k
      var x = tallies[k, default: Tally()]
      x.n += 1
      if a.certainty == .sure { x.sure += 1; if card2 { x.sureRight += 1 } }
      if first2 { x.first += 1 }; if card2 { x.card += 1 }
      if card2 || a.cards.prefix(12).contains(where: { same($0, truth) }) { x.listed += 1 }
      if a.cards.first.map({ plainName(pack.cards[$0].name.components(separatedBy: " - ")[0]) == plainName(pack.cards[truth].name.components(separatedBy: " - ")[0]) }) ?? false { x.nameRight += 1 }
      if a.certainty == .none { x.none += 1 }
      tallies[k] = x
    }
    if card2 != card || (!card2 && said != nil) || (a.certainty == .sure && !card2) {
      changes.append("\(card2 ? "FIXED" : card ? "BROKE" : "STILL") \(a.certainty.rawValue) \(tag) truth \(name(truth)) → \(a.cards.first.map(name) ?? "nothing") (\(a.why)); phone said \(r.cards.first.map(name) ?? "nothing"); reader: \(said.map { "\($0.name ?? "-") | \($0.setCode ?? "-") | \($0.collectorNumber ?? "-") | card \($0.isTradingCard)" } ?? "not asked")")
    }
  }
  if !card {
    let read = scan.lines.filter { $0.y < 0.2 || $0.y > 0.85 }.map { "\($0.text)@\(String(format: "%.2f,%.2f", $0.x, $0.y))" }.joined(separator: " | ")
    misses.append("\(r.certainty.rawValue.uppercased()) \(tag) truth \(name(truth)) → \(r.cards.first.map(name) ?? "nothing") (\(r.why)); listed \(listed); edges \(scan.corners != nil)\n    read: \(read.prefix(500))")
    if misses.count <= 40 { save(scan.card, String(format: "miss-%02d.jpg", misses.count)) }
  }
}

let odd = ["jumbo", "oversize", "art series", "world championship", "foreign", "miscellaneous", "token"]
// Some Riftbound runes carry another set's picture in our data (Spirit Forged R02 shows Origins 042/298): a photo made from it prints the other card's number, so a right answer would count as wrong.
var numbersOfPicture: [URL: Set<String>] = [:]
for c in pack.cards { if let u = c.imageURL(large: true) { numbersOfPicture[u, default: []].insert(c.number.lowercased()) } }
let usable = pack.cards.indices.filter { i in let c = pack.cards[i]; if let u = c.imageURL(large: true), numbersOfPicture[u]!.count > 1 { return false }; let s = pack.sets[c.set].name.lowercased(); return !odd.contains { s.contains($0) } && !c.name.contains("[") && !c.name.lowercased().contains("oversize") && c.imageURL() != nil && !c.name.contains("(Spanish)") && !c.name.contains("(French)") && !c.name.contains("(Italian)") && !c.name.contains("(German)") }
// Half the cards are worth scanning (US$1 and up), half are any card at all.
let dear = usable.filter { (pack.cards[$0].prices.map(\.cents).max() ?? 0) >= 100 }
var sample: [(Int, String)] = dear.shuffled(using: &rng).prefix(count / 2).map { ($0, "1 dollar and up") }
sample += usable.shuffled(using: &rng).prefix(count - sample.count).map { ($0, "any card") }

var missing = 0
for (n, (truth, group)) in sample.enumerated() {
  guard let big = await fetch(pack.cards[truth].imageURL(large: true)) else { missing += 1; continue }
  for (k, look) in Look.allCases.enumerated() where (k + n) % 2 == 0 {
    let p = photo(big, look)
    if n < 2, let cg = ctx.createCGImage(p, from: p.extent) { save(cg, "photo-\(n)-\(look.rawValue).jpg") }
    await score(truth, p, ["ALL", group, look.rawValue], look.rawValue)
  }
  if n % 25 == 24 { let a = tallies["ALL"]!; print("\(n + 1)/\(sample.count): right card \(a.card)/\(a.n), sure \(a.sure), sure and wrong \(a.sure - a.sureRight)") }
}

if args.count > 4, let d = try? Data(contentsOf: URL(fileURLWithPath: args[4])), let rows = try? JSONSerialization.jsonObject(with: d) as? [[String: String]] {
  var done = 0
  for row in rows {
    guard let id = row["id"], let truth = pack.byID[id], let u = row["url"], let i = await fetch(URL(string: u)) else { continue }
    done += 1
    if done <= 12 { save(i, "seller-\(done).jpg") }
    await score(truth, CIImage(cgImage: i), ["SELLER PHOTOS"], "seller \(row["title"] ?? "")")
  }
  print("seller photos read: \(done) of \(rows.count)")
}

func pct(_ a: Int, _ b: Int) -> String { b == 0 ? "-" : String(format: "%.1f%%", 100 * Double(a) / Double(b)) }
var md = "## \(pack.site): \(pack.cards.count) cards\n\nPictures that could not be fetched: \(missing) of \(sample.count)\n\n| Photos | Scans | Right card | and right stamp | In the list | Right name | Said sure | Sure and wrong | Found nothing | Asked pictures | Text time, middle |\n|---|---|---|---|---|---|---|---|---|---|---|\n"
let rows = ["ALL", "1 dollar and up", "any card"] + Look.allCases.map(\.rawValue) + ["SELLER PHOTOS"]
for k in rows + rows.map({ "2nd look: " + $0 }) {
  guard let t = tallies[k] else { continue }
  let mid = t.ms.sorted().dropFirst(t.ms.count / 2).first ?? 0
  md += "| \(k) | \(t.n) | \(pct(t.card, t.n)) | \(pct(t.first, t.n)) | \(pct(t.listed, t.n)) | \(pct(t.nameRight, t.n)) | \(pct(t.sure, t.n)) | \(pct(t.sure - t.sureRight, t.n)) | \(pct(t.none, t.n)) | \(pct(t.pictures, t.n)) | \(Int(mid)) ms |\n"
}
print(md)
try md.write(to: out.appendingPathComponent("summary.md"), atomically: true, encoding: .utf8)
try misses.joined(separator: "\n").write(to: out.appendingPathComponent("misses.txt"), atomically: true, encoding: .utf8)
try likenessRows.joined(separator: "\n").write(to: out.appendingPathComponent("likeness.tsv"), atomically: true, encoding: .utf8)
print(misses.joined(separator: "\n"))
print("LIKENESS (right, best wrong, photo)\n" + likenessRows.joined(separator: "\n"))
print("SECOND LOOK asked \(asked), unanswered \(unanswered)\n" + changes.joined(separator: "\n"))
