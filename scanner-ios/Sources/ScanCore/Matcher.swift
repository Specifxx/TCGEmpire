import Foundation

/// What the text on the card says, before the catalogue is asked.
public struct Reading: Sendable {
  public struct Number: Sendable, Hashable { public let key: String; public let total: String?; public let setHint: String?; public var weak = false }
  public var numbers: [Number] = []
  public var setCodes: Set<String> = []
  public var year: Int?
  public var signature = false
}

public struct Ranked: Sendable {
  public let card: Int
  public var score: Double
  public let name: Double
  public let number: Double
  /// A number or a set code was read, and it is not this card's.
  public var clash = false
  /// Only the word every energy card carries was read, never which energy: a picture alone does not make that sure.
  public var vague = false
}

public enum Certainty: String, Sendable { case sure, check, none }

public struct MatchResult: Sendable {
  public let certainty: Certainty
  /// Best first. Other versions of the very same printing (a foil pattern, a promo stamp) sit in `versions`, not here.
  public let cards: [Int]
  public let versions: [Int]
  public let why: String
  /// The text alone could not separate these: compare their pictures.
  public let needsPictures: Bool
}

/// Turns the lines read off a card into one printing of the catalogue, or a short list, or nothing. Pure and deterministic.
/// The printed number is the key, the name must agree with it, and a tie is never hidden: it goes to the picture check or to the person.
public final class Matcher: @unchecked Sendable {
  public let pack: Pack
  public let rules: GameRules

  private var names: [[UInt8]] = []
  private var nameIndex: [String: Int] = [:]
  private var cardsOfName: [[Int]] = []
  private var namesOfCard: [[Int]] = []
  private var trigrams: [UInt32: [Int32]] = [:]
  private var numberKeys: [(key: String, total: String?)] = []
  private var cardsOfNumber: [String: [Int]] = [:]
  private let abbrs: Set<String>
  /// Pokémon's energy names: the rules text of any card says "Psychic Energy attached", so they count only as a whole title line.
  private var energies = Set<Int>()
  private let lesser: [Bool]
  /// Sets that reprint another set's card with its number kept and only a stamp added (prerelease, promo pack, The List, Prize Pack).
  private let stamped: [Bool]
  /// The names a card carries besides its first: "Optimus Prime - Darksteel Colossus" prints both.
  private var bothNames: [Int: [Int]] = [:]

  public init(pack: Pack) {
    self.pack = pack
    rules = GameRules.named(pack.site)
    abbrs = Set(pack.sets.flatMap { s -> [String] in
      let whole = s.abbr.split(separator: ":").first.map(String.init) ?? ""
      return whole.count >= 2 ? [whole] : []
    })
    let oddSet = pack.sets.map { s in
      ["the list", "world championship", "foreign", "oversize", "jumbo", "art series", "collector's edition", "collectors edition", "international edition", "prize pack", "deck exclusives", "miscellaneous", "battle academy", "trick or trade", "mystery booster", "player rewards", "blister"].contains { s.name.lowercased().contains($0) }
    }
    lesser = pack.cards.map { oddSet[$0.set] || $0.name.contains("(") || $0.name.contains("[") }
    stamped = pack.sets.enumerated().map { i, s in
      oddSet[i] || ["prerelease", "promo", "league", "championship", "reprints", "stamped", "classic collection", "battle stadium", "exclusives"].contains { s.name.lowercased().contains($0) }
    }
    numberKeys.reserveCapacity(pack.cards.count)
    namesOfCard = [[Int]](repeating: [], count: pack.cards.count)
    for (i, c) in pack.cards.enumerated() {
      let k = Text.numberKey(c.number)
      numberKeys.append(k)
      if !k.key.isEmpty { cardsOfNumber[k.key, default: []].append(i) }
      let printed = Text.printedName(c.name)
      var forms = [printed]
      // "Jinx, Demolitionist" and "Fire // Ice" are printed in two places on the card.
      if printed.contains(" // ") { forms += printed.components(separatedBy: " // ") }
      if rules.site == "rift", printed.contains(",") { forms += printed.components(separatedBy: ",") }
      // Magic's crossover cards print a flavour name over the real one; our lists join them with a dash.
      var halves = rules.site == "mtg" ? printed.components(separatedBy: " - ") : []
      // "Reshiram & Charizard GX" is printed over two lines, and the GX is a drawing.
      if rules.site == "dex", printed.contains(" & ") { halves = printed.replacing(/\s(GX|ex|EX|V)$/, with: "").components(separatedBy: " & ") }
      if halves.count == 2 { forms += halves }
      // An energy's own word is art or a symbol more often than print: ENERGY alone is what gets read.
      if rules.site == "dex", printed.hasSuffix(" Energy") { forms.append("Energy") }
      for (n, form) in forms.enumerated() {
        let key = Text.key(form)
        guard key.count >= (n == 0 ? 1 : 4) else { continue }
        let id: Int
        if let known = nameIndex[key] { id = known } else {
          id = names.count
          nameIndex[key] = id
          names.append(Array(key.utf8))
          cardsOfName.append([])
          for t in Set(Self.grams(names[id])) { trigrams[t, default: []].append(Int32(id)) }
        }
        if rules.site == "dex", key.hasSuffix("energy") { energies.insert(id) }
        if halves.count == 2, n > 0 { bothNames[i, default: []].append(id) }
        if !namesOfCard[i].contains(id) { namesOfCard[i].append(id); cardsOfName[id].append(i) }
      }
    }
  }

  private static func grams(_ s: [UInt8]) -> [UInt32] {
    guard s.count >= 3 else { return [] }
    return (0...(s.count - 3)).map { UInt32(s[$0]) << 16 | UInt32(s[$0 + 1]) << 8 | UInt32(s[$0 + 2]) }
  }

  // MARK: reading the lines

  public func read(_ lines: [TextLine]) -> Reading {
    var r = Reading()
    var seen = Set<Reading.Number>()
    func add(_ key: String, _ total: String?, _ hint: String? = nil, weak: Bool = false) {
      let n = Reading.Number(key: key, total: total, setHint: hint, weak: weak)
      if !key.isEmpty, seen.insert(n).inserted { r.numbers.append(n) }
    }
    for l in lines where rules.numberBand.contains(l.midY) {
      // The small star of a signed card is often read as a degree sign: "233°/219".
      var text = l.text.replacing(/[\u{2217}\u{B0}\u{BA}\u{2DA}]/, with: "*")
      // "SV106/5V122": the S of a Shiny Vault number.
      if rules.site == "dex" { text = text.replacing(/\b5V(\d)/) { "SV\($0.1)" } }
      for m in text.matches(of: /([A-Z]{0,4})\s?([0-9OoIlSBZ]{1,4})([a-zA-Z*]{0,2})\s*[\/|]\s*([A-Z]{0,3})([0-9OoIlSBZ]{2,4})/) {
        let (_, prefix, num, suffix, tPrefix, total) = m.output
        // A Magic creature's "3/3" sits at the right edge; a printed collector number never does.
        if rules.site == "mtg", l.midX > 0.7 { continue }
        guard num.contains(where: \.isNumber) || num.count >= 2, total.contains(where: \.isNumber) else { continue }
        let known = abbrs.contains(String(prefix))
        if known { r.setCodes.insert(String(prefix)) }
        // "OGN 066/298" carries a set code; "TG05/TG30" carries a number prefix.
        let keep = tPrefix.isEmpty && !(rules.promoPrefixes.contains(String(prefix)) && !known) ? "" : String(prefix)
        let letters = suffix.uppercased().filter { $0 == "*" || $0.isLetter }
        if letters.contains("*") { r.signature = true }
        let d = Text.digits(num)
        add(Text.trimZeros(keep + d + letters), Text.trimZeros(String(tPrefix) + Text.digits(total)))
        // The letter may be a smudge: the plain number stays possible, a step behind.
        if !letters.isEmpty { add(Text.trimZeros(keep + d), Text.trimZeros(String(tPrefix) + Text.digits(total)), weak: true) }
      }
      for p in rules.promoPrefixes {
        guard let at = text.range(of: p) else { continue }
        let rest = text[at.upperBound...].replacingOccurrences(of: "EN", with: "").drop { $0 == " " || $0 == "•" || $0 == "." }
        let run = rest.prefix { "0123456789OoIl".contains($0) }
        guard run.count >= 1, run.count <= 3, run.contains(where: \.isNumber) else { continue }
        let d = Text.digits(run)
        add(Text.trimZeros(p + d), nil)
        add(Text.trimZeros(d), nil, p)
      }
      // "MEP EN" and "029" are often read as two pieces of one row.
      if rules.slashNumbersOnly, let m = text.wholeMatch(of: /\W*0?(\d{2,3})\W*/) {
        for side in lines where abs(side.midY - l.midY) < 0.02 && side.midX < l.midX && side.midX > l.midX - 0.3 {
          for p in rules.promoPrefixes where p.count == 3 && side.text.replacingOccurrences(of: " ", with: "").contains(/^\W*[A-Z]{3}(EN)?\W*$/) && side.text.contains(p) { add(Text.trimZeros(String(m.1)), nil, p) }
        }
      }
      for raw in text.split(whereSeparator: { !$0.isLetter && !$0.isNumber && $0 != "*" }) {
        let token = String(raw)
        if token.count >= 2, token == token.uppercased(), abbrs.contains(token) { r.setCodes.insert(token) }
        // "BLB•EN" is often read as one word, "BLBEN".
        if token.count >= 5, token.hasSuffix("EN"), abbrs.contains(String(token.dropLast(2))) { r.setCodes.insert(String(token.dropLast(2))) }
        if !rules.slashNumbersOnly, l.midX < 0.65 {
          let d = Text.digits(raw)
          if d.count >= 1, d.count <= 4, raw.filter(\.isNumber).count * 2 >= raw.count, d.allSatisfy(\.isNumber), !(d.count == 4 && (d.hasPrefix("19") || d.hasPrefix("20"))) { add(Text.trimZeros(d), nil) }
          // Riftbound's runes and tokens: "R01a", "T05".
          if rules.site == "rift", let m = token.wholeMatch(of: /([RTP])([0-9OIl]{2})([ab]?)/) { add(Text.trimZeros(String(m.1) + Text.digits(m.2) + m.3.uppercased()), nil) }
        }
      }
    }
    if rules.printsYear {
      for l in lines where l.midY > 0.85 {
        for m in l.text.matches(of: /(19[89]\d|20[0-3]\d)/) { if let y = Int(m.1) { r.year = max(r.year ?? 0, y) } }
      }
    }
    return r
  }

  /// Which way up the rules text runs: a line that starts in lower case carries on from the line above it, which then does not end a
  /// sentence. Above zero the lines are in reading order, below zero the card is probably upside down.
  static func flow(_ lines: [TextLine]) -> Int {
    let prose = lines.filter { $0.text.split(separator: " ").count >= 3 }
    var votes = 0
    for l in prose where l.text.first?.isLowercase == true {
      let above = prose.filter { $0.midY < l.midY - 0.012 && $0.midY > l.midY - 0.08 && $0.x < l.x + l.width && l.x < $0.x + $0.width }.max { $0.midY < $1.midY }
      guard let end = above?.text.last(where: { $0 != " " }) else { continue }
      votes += ".!?\"”)".contains(end) ? -1 : 1
    }
    return votes
  }

  /// Every catalogue name seen on the card, with how well it was read (0...1).
  func namesSeen(_ lines: [TextLine]) -> [Int: Double] {
    var found: [Int: Double] = [:]
    func note(_ id: Int, _ s: Double) { if s > (found[id] ?? 0) { found[id] = s } }
    // Names that stood inside a longer name of the title: "Zoroark" in "Zoroark ex".
    var inner = Set<Int>(), outer = Set<Int>()
    let filler: Set<String> = ["basic", "special", "energy", "trainer", "card"]
    func energyTitle(_ id: Int, inBand: Bool, _ rest: [String]) -> Bool {
      !energies.contains(id) || (inBand && rest.allSatisfy { $0.count <= 2 || filler.contains($0) })
    }
    for l in lines {
      // "Wizards of the Coast" is on every Magic card and is no card's name.
      let low = l.text.lowercased()
      if low.contains("of the coast") || low.contains(/(©|™|tm &).*wizards/) || ((l.midY > 0.8 || l.midY < 0.1) && low.contains("wizards of")) { continue }
      let inBand = rules.nameBand.contains(l.midY)
      // "—Gix, Yawgmoth praetor" under a quote is who said it, not which card this is.
      // Inside the name band it may be a speck beside a real title, or the same quote on a card held upside down: weaker, not nothing.
      let dashed = l.text.first { $0 != " " }.map { "—–-―~".contains($0) } ?? false
      if !inBand, dashed { continue }
      let weight = inBand && !dashed ? 1.0 : 0.7
      var words = l.text.split(whereSeparator: { $0 == " " }).map { Text.key(String($0)) }.filter { !$0.isEmpty }
      if words.count > 12 { words = Array(words.prefix(12)) }
      guard !words.isEmpty else { continue }
      let lineLength = words.reduce(0) { $0 + $1.count }
      var exact: [(id: Int, from: Int, to: Int)] = []
      for from in words.indices {
        var key = ""
        for to in from..<words.count {
          key += words[to]
          guard let id = nameIndex[key] else { continue }
          // A short name inside a longer line ("Basic Mew HP60") is weaker evidence than a name that is the line.
          let share = Double(key.count) / Double(lineLength)
          if key.count < 3 && share < 0.5 { continue }
          // The X of a Magic mana cost is at the right edge; the card named X has it at the left.
          if key.count < 3 && rules.site == "mtg" && l.midX > 0.5 { continue }
          guard energyTitle(id, inBand: inBand, Array(words[..<from]) + Array(words[(to + 1)...])) else { continue }
          exact.append((id, from, to))
          // "Struck terror into the hearts of even": a sentence that uses the word, not a title.
          let prose = rules.site != "rift" && words.count >= 5 && share < 0.35
          note(id, (prose ? 0.5 : weight) * (0.86 + 0.14 * share))
        }
      }
      guard inBand, lineLength >= 4 else { continue }
      for e in exact {
        if exact.contains(where: { $0.from <= e.from && $0.to >= e.to && $0.to - $0.from > e.to - e.from }) { inner.insert(e.id) } else { outer.insert(e.id) }
      }
      // Misread letters: nearest names by shared letter triples, for the line and for the line without its first or last words.
      let n = words.count
      var spans = [0..<n]
      if n > 1 { spans += [1..<n, 0..<(n - 1)] }
      if n > 2 { spans += [0..<(n - 2), 1..<(n - 1)] }
      for span in spans {
        let t = Array(words[span].joined().utf8)
        guard t.count >= 4, t.count <= 60 else { continue }
        let rest = Array(words[..<span.lowerBound]) + Array(words[span.upperBound...])
        var shared: [Int32: Int] = [:]
        let g = Set(Self.grams(t))
        for x in g { for id in trigrams[x] ?? [] { shared[id, default: 0] += 1 } }
        var near: [(id: Int, like: Double)] = []
        for (id, both) in shared {
          let other: Int = max(1, names[Int(id)].count - 2)
          let like: Double = 2.0 * Double(both) / Double(g.count + other)
          if like >= 0.3 { near.append((Int(id), like)) }
        }
        near.sort { $0.like > $1.like }
        for (id, _) in near.prefix(12) where energyTitle(id, inBand: true, rest) {
          let s = Text.similarity(t, names[id])
          if s >= 0.72 { note(id, weight * s * 0.97) }
        }
      }
    }
    // The longer name was read whole, so the shorter one inside it is not the card.
    for id in inner.subtracting(outer).subtracting(energies) { if let s = found[id] { found[id] = min(s, 0.8) } }
    // "Mega Charzard X eX" in the title and "Charizard" in the small print under it: the long name, one letter off, is the card.
    if rules.site != "rift" {
      let long = found.filter { $0.value >= 0.88 && names[$0.key].count >= 6 && !energies.contains($0.key) }
      for (id, s) in found where names[id].count >= 3 && !energies.contains(id) {
        let short = String(decoding: names[id], as: UTF8.self)
        for (l, of) in long where names[l].count >= names[id].count + 3 && String(decoding: names[l], as: UTF8.self).contains(short) { found[id] = min(found[id] ?? s, of - 0.15) }
      }
    }
    return found
  }

  // MARK: ranking

  public func rank(_ lines: [TextLine], setAndNumber: (String?, String?)? = nil) -> (reading: Reading, ranked: [Ranked]) {
    var reading = read(lines)
    // The second reader names the set code and the number apart, so a bare "058" beside "PAL" is a whole number.
    if case let (set?, number?)? = setAndNumber, abbrs.contains(set.uppercased()), !number.contains("/") {
      reading.numbers.append(Reading.Number(key: Text.numberKey(number).key, total: nil, setHint: set.uppercased()))
    }
    let seen = namesSeen(lines)
    var pool = Set<Int>()
    for (id, s) in seen where s >= 0.6 { for c in cardsOfName[id] { pool.insert(c) } }
    for n in reading.numbers where n.total != nil || n.setHint != nil || !reading.setCodes.isEmpty {
      // A number printed without a total ("0124 SOA") is as good as a whole one once its set code was read too.
      for c in cardsOfNumber[n.key] ?? [] where n.total != nil ? numberScore(c, [n]) >= 0.95 : numberScore(c, [n]) >= 0.75 && setHit(c, reading, n) { pool.insert(c) }
    }
    // One name was read letter for letter in the title: a card whose name is only close to it ("Tainted Isle" for "Tainted Field")
    // is most likely a misread number, so it drops back and is never sure on the text alone.
    let title = seen.values.max() ?? 0
    var out: [Ranked] = []
    out.reserveCapacity(pool.count)
    for c in pool {
      var name = 0.0
      // A whole name beats a part of one ("Jinx, Demolitionist" over any other Jinx).
      for (k, id) in namesOfCard[c].enumerated() { if let s = seen[id] { name = max(name, k == 0 ? s : s * 0.9) } }
      if rules.site == "rift", namesOfCard[c].count >= 3 {
        let parts = namesOfCard[c].dropFirst().compactMap { seen[$0] }
        if parts.count == namesOfCard[c].count - 1 { name = max(name, parts.reduce(0, +) / Double(parts.count)) }
      }
      // Both printed names read: this is the crossover card, not the plain one.
      if let two = bothNames[c] {
        let read = two.compactMap { seen[$0] }
        if read.count == 2 { name = max(name, 1.15 * (read[0] + read[1]) / 2) } else if rules.site == "mtg", let s = seen[two[0]] { name = max(name, s) }
      }
      let number = numberScore(c, reading.numbers)
      var score = name + 0.9 * number
      if !reading.setCodes.isEmpty { score += reading.setCodes.contains(abbr(c)) ? 0.3 : -0.1 }
      if let y = reading.year, let sy = pack.sets[pack.cards[c].set].year {
        // A Pokémon card always prints a number. When it was not read, a small and easily misread year must not decide alone.
        if rules.site == "dex", number == 0 { score += abs(y - sy) <= 1 ? 0.04 : -0.05 } else { score += abs(y - sy) <= 1 ? 0.15 : -0.2 }
      }
      if !reading.numbers.isEmpty && number == 0 { score -= 0.15 }
      // The plain printing comes before the same card with a stamp: a stamp is rare, and often worth far more than the card in hand.
      if lesser[c] || stamped[pack.cards[c].set] { score -= 0.02 }
      let otherName = title >= 0.97 && name < 0.97 && name < title - 0.05 && namesOfCard[c].count == 1
      if otherName { score -= 0.25 }
      var vague = energies.contains(namesOfCard[c][0]) && number < 0.5 && namesOfCard[c].count > 1 && (seen[namesOfCard[c][0]] ?? 0) < 0.72
      // Riftbound's runes keep one picture through several sets: without the number a rune is never certain.
      if rules.site == "rift", number < 0.5, Text.printedName(pack.cards[c].name).hasSuffix(" Rune") { vague = true }
      // "4/135" is not the 4/10 of another set: half a number that fits is a number that does not.
      let clash = otherName || (!reading.numbers.isEmpty && number < 0.5) || (!reading.setCodes.isEmpty && !reading.setCodes.contains(abbr(c)))
      out.append(Ranked(card: c, score: score, name: name, number: number, clash: clash, vague: vague))
    }
    out.sort { $0.score != $1.score ? $0.score > $1.score : $0.card < $1.card }
    return (reading, out)
  }

  private func abbr(_ c: Int) -> String { pack.sets[pack.cards[c].set].abbr.split(separator: ":").first.map(String.init) ?? "" }
  private func setHit(_ c: Int, _ r: Reading, _ n: Reading.Number) -> Bool { r.setCodes.contains(abbr(c)) || (n.setHint != nil && n.setHint == abbr(c)) }

  private func numberScore(_ c: Int, _ read: [Reading.Number]) -> Double {
    let (key, total) = numberKeys[c]
    guard !key.isEmpty else { return 0 }
    var best = 0.0
    // Only the plain number was read, and this is the same number with a letter or a star: the mark is tiny and easy to miss,
    // so the card stays a close second and its picture is compared.
    let plain = String(key.reversed().drop { $0 == "*" || $0 == "A" || $0 == "B" }.reversed())
    if plain != key, !plain.isEmpty { for n in read where n.key == plain && n.total != nil && n.total == total { best = max(best, n.weak ? 0.75 : 0.9) } }
    for n in read where n.key == key {
      if let hint = n.setHint { best = max(best, hint == abbr(c) ? 1 : 0.1); continue }
      if let a = n.total, let b = total { best = max(best, a == b ? (n.weak ? 0.8 : 1) : 0.35) } else if n.total != nil { best = max(best, 0.55) } else { best = max(best, total == nil ? 0.75 : 0.5) }
    }
    return best
  }

  /// The same print under another finish or stamp: same number and printed name, in the same set or in one that only adds a stamp.
  /// A photo's text cannot tell these apart, so they are offered together as versions of one card.
  public func sameCard(_ a: Int, _ b: Int) -> Bool {
    if a == b { return true }
    let x = pack.cards[a], y = pack.cards[b], n = numberKeys[a], m = numberKeys[b]
    // Riftbound never gives one plain number ("19", not "NN1") to two cards of a set; the list only spells some names two ways ("Master, Wuju Bladesman", "Master Yi, Wuju Bladesman").
    if rules.site == "rift", x.set == y.set, n.key == m.key, n.key.first?.isNumber == true { return true }
    guard n.key == m.key, Text.key(Text.printedName(x.name)) == Text.key(Text.printedName(y.name)) else { return false }
    if x.set == y.set { return !n.key.isEmpty || x.name == y.name }
    // No number on either: only a reprint that adds nothing but a stamp counts, a Prize Pack card or The List's own "(VIS)" copy.
    if n.key.isEmpty { return onlyStamps(a, over: b) || onlyStamps(b, over: a) }
    // A Pokémon energy with a bare number keeps it in every set that reprints it: 008 is the same Metal Energy everywhere.
    if rules.site == "dex", n.total == nil, m.total == nil, x.name.contains("Energy") { return true }
    return !n.key.isEmpty && (n.total == m.total || n.total == nil || m.total == nil) && (stamped[x.set] || stamped[y.set])
  }

  private func onlyStamps(_ a: Int, over b: Int) -> Bool {
    let set = pack.sets[pack.cards[a].set].name.lowercased()
    // Prize Packs began with the Sword & Shield cards.
    return (set.contains("prize pack") && (pack.sets[pack.cards[b].set].year ?? 0) >= 2020) || (set.contains("the list") && pack.cards[a].name.contains("(\(abbr(b)))"))
  }

  public static let tie = 0.12
  /// How far behind the best a card may be and still be worth a look at its picture: further when what was read does not fit the best.
  private func reach(_ top: Ranked) -> Double { top.score - (top.clash ? 0.4 : Self.tie) }

  /// `pictures`: how like the photo each candidate's own picture is (see PictureCheck), when it was asked.
  public func decide(_ ranked: [Ranked], pictures asked: [Int: Double] = [:]) -> MatchResult {
    // The likeliest card's own picture did not arrive (slow network): the others' pictures prove nothing, so the text decides and we ask.
    let blind = !asked.isEmpty && ranked.first.map { t in !ranked.contains { $0.score >= t.score - 0.05 && asked[$0.card] != nil && ($0.card == t.card || sameCard($0.card, t.card)) } } ?? false
    let pictures = blind ? [:] : asked
    guard let top = ranked.first, top.name + top.number >= 0.72 else { return MatchResult(certainty: .none, cards: [], versions: [], why: "nothing read", needsPictures: false) }
    var list = ranked.filter { $0.score >= top.score - 0.5 }
    if !pictures.isEmpty {
      // Pictures only settle cards the text could not separate; they never lift a card the text ruled out.
      let reach = self.reach(top)
      for i in list.indices where list[i].score >= reach {
        let like: Double = pictures[list[i].card] ?? -1
        let handicap: Double = (lesser[list[i].card] ? 0.004 : 0) + (list[i].number == 0.9 ? 0.02 : 0)
        list[i].score = top.score + like * 0.5 - handicap
      }
      list.sort { $0.score != $1.score ? $0.score > $1.score : $0.card < $1.card }
    }
    let best = list[0]
    let versions = list.dropFirst().filter { sameCard($0.card, best.card) }.map(\.card)
    var groups: [Ranked] = [best]
    for r in list.dropFirst() where !groups.contains(where: { sameCard($0.card, r.card) }) { groups.append(r) }
    let rivals = groups.dropFirst().filter { $0.score >= best.score - Self.tie }
    let agree = best.name >= 0.72 && best.number >= 0.5
    let certainty: Certainty
    let why: String
    if pictures.isEmpty {
      if best.clash || best.vague { certainty = .check; why = "what was read does not fit this printing" }
      else if agree && rivals.isEmpty { certainty = .sure; why = "number and name agree" }
      else if best.name >= 0.95 && rivals.isEmpty { certainty = .sure; why = "the only printing of this name that fits" }
      else { certainty = .check; why = rivals.isEmpty ? "only part of the card was read" : "\(rivals.count + 1) printings fit the text" }
    } else {
      let p = pictures[best.card] ?? 0
      let next = rivals.compactMap { pictures[$0.card] }.max() ?? -1
      if p >= PictureCheck.same && p - next >= PictureCheck.margin && !best.vague && (best.name >= 0.72 || best.number >= 0.75) { certainty = .sure; why = "the picture settles it" } else { certainty = .check; why = "look-alike printings" }
    }
    return MatchResult(certainty: certainty, cards: groups.prefix(24).map(\.card), versions: versions, why: why, needsPictures: pictures.isEmpty && certainty == .check)
  }

  /// The cards whose pictures are worth fetching when the text left a tie.
  public func pictureCandidates(_ ranked: [Ranked], limit: Int = 150) -> [Int] {
    guard let top = ranked.first else { return [] }
    var out: [Int] = []
    let reach = self.reach(top)
    for r in ranked where r.score >= reach && !out.contains(where: { sameCard($0, r.card) }) { out.append(r.card); if out.count == limit { break } }
    return out
  }

  /// Every printing of a card by its printed name; a two-part card answers to its first half too.
  public func cards(named name: String) -> [Int] {
    let key = Text.key(Text.printedName(name.replacingOccurrences(of: " / ", with: " // ")))
    return nameIndex[key].map { cardsOfName[$0] } ?? []
  }

  /// The other printings of the same card, dearest first.
  public func printings(of card: Card) -> [Int] {
    cards(named: card.name).filter { pack.cards[$0] != card }.sorted { (pack.cards[$0].prices.map(\.cents).max() ?? 0) > (pack.cards[$1].prices.map(\.cents).max() ?? 0) }
  }

  /// Search by name or number, for the app's search box.
  public func search(_ query: String, limit: Int = 60) -> [Int] {
    let words = query.split(separator: " ").map(String.init)
    let numberWord = words.last.flatMap { w in w.contains(where: \.isNumber) ? Text.numberKey(w) : nil }
    let nameKey = Text.key(numberWord != nil && words.count > 1 ? words.dropLast().joined() : query)
    var hits: [(Int, Int, Int)] = []
    for (i, c) in pack.cards.enumerated() {
      let whole = Text.key(c.name)
      var tier: Int
      if whole == nameKey { tier = 0 } else if whole.hasPrefix(nameKey) { tier = 1 } else if whole.contains(nameKey) { tier = 2 } else { tier = 9 }
      if let n = numberWord {
        let hit = numberKeys[i].key == n.key && (n.total == nil || n.total == numberKeys[i].total)
        if words.count == 1 { if hit { tier = min(tier, 1) } } else if !hit { tier = 9 }
      }
      if tier < 9 { hits.append((tier, -(c.prices.map(\.cents).max() ?? 0), i)) }
    }
    return hits.sorted { ($0.0, $0.1, $0.2) < ($1.0, $1.1, $1.2) }.prefix(limit).map(\.2)
  }
}
