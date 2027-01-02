import Foundation

/// A line of text read off the card. The box is in card coordinates: 0...1, top-left origin.
public struct TextLine: Sendable {
  public let text: String
  public let x: Double, y: Double, width: Double, height: Double
  public init(_ text: String, x: Double, y: Double, width: Double = 0.3, height: Double = 0.03) {
    self.text = text; self.x = x; self.y = y; self.width = width; self.height = height
  }
  var midY: Double { y + height / 2 }
  var midX: Double { x + width / 2 }
}

enum Text {
  /// Letters and digits only, lower case, no accents: "Élan Vital's" → "elanvitals".
  static func key(_ s: String) -> String {
    var out = ""
    out.reserveCapacity(s.utf8.count)
    for u in s.folding(options: [.diacriticInsensitive, .caseInsensitive, .widthInsensitive], locale: nil).unicodeScalars {
      if (u.value >= 97 && u.value <= 122) || (u.value >= 48 && u.value <= 57) { out.unicodeScalars.append(u) }
      else if u.value == 0xE6 { out += "ae" } else if u.value == 0xF8 { out += "o" }
    }
    return out
  }

  /// The name as the card prints it: no "(Borderless)", no " - 199/165" our lists add to tell printings apart.
  static func printedName(_ name: String) -> String {
    var s = name
    while let open = s.firstIndex(of: "("), let close = s[open...].firstIndex(of: ")") { s.removeSubrange(open...close) }
    if let dash = s.range(of: " - ", options: .backwards), s[dash.upperBound...].contains(where: \.isNumber) { s = String(s[..<dash.lowerBound]) }
    if let bracket = s.firstIndex(of: "[") { s = String(s[..<bracket]) }
    return s.trimmingCharacters(in: .whitespaces)
  }

  /// "066a/298" → ("66A", "298"); "TG05/TG30" → ("TG5", "TG30"); "0249" → ("249", nil).
  static func numberKey(_ raw: String) -> (key: String, total: String?) {
    let parts = raw.uppercased().replacingOccurrences(of: " ", with: "").split(separator: "/", omittingEmptySubsequences: false)
    return (trimZeros(String(parts.first ?? "")), parts.count > 1 ? trimZeros(String(parts[1])) : nil)
  }

  static func trimZeros(_ s: String) -> String {
    let prefix = s.prefix { $0.isLetter }
    let rest = s.dropFirst(prefix.count)
    let digits = rest.drop { $0 == "0" }
    return String(prefix) + (digits.first?.isNumber == true ? String(digits) : (rest.isEmpty ? "" : "0" + digits))
  }

  /// A digit run as the camera misreads it: O for 0, l or I for 1, S for 5, B for 8.
  static func digits(_ s: Substring) -> String {
    String(s.map { c -> Character in
      switch c { case "O", "o", "D", "Q": return "0"; case "I", "l", "i", "|", "!": return "1"; case "S", "s": return "5"; case "B": return "8"; case "Z", "z": return "2"; default: return c }
    })
  }

  static func similarity(_ a: [UInt8], _ b: [UInt8]) -> Double {
    if a.isEmpty || b.isEmpty { return 0 }
    if a == b { return 1 }
    var prev = Array(0...b.count), cur = [Int](repeating: 0, count: b.count + 1)
    for i in 1...a.count {
      cur[0] = i
      for j in 1...b.count { cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1)) }
      swap(&prev, &cur)
    }
    return 1 - Double(prev[b.count]) / Double(max(a.count, b.count))
  }
}
