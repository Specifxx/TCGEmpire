import Foundation
import ScanCore

/// When the phone cannot tell, our server's reader looks at the picture of that one card. Only after the person said yes, and never in the way:
/// offline, switched off or busy, the phone's own answer stands. The server side is src/app/api/scan/app/route.ts.
enum SecondLook {
  /// On since 2 Jan 2027 (DECISIONS.md): the accuracy test measured it. The privacy pages, store descriptions, App Privacy answers and
  /// PrivacyInfo.xcprivacy say that a picture can be sent: change them with this.
  static let on = true
  static let key = "secondLook" // "" not asked yet, "yes", "no"
  static var choice: String { Demo.on || !on ? "no" : UserDefaults.standard.string(forKey: key) ?? "" }
  static let explained = "Your phone reads each card itself. When it is not sure, this sends the picture of that one card to our server at riftcompare.com, where an AI service (Claude, by Anthropic) reads the name and number. We do not keep the picture, nothing about you goes with it, and Anthropic deletes it within 30 days unless the law or misuse rules make it keep it. Switched off, pictures never leave your phone."

  static func ask(_ jpeg: Data) async -> SecondReading? {
    var q = URLRequest(url: URL(string: "https://riftcompare.com/api/scan/app")!)
    q.httpMethod = "POST"; q.timeoutInterval = 12
    q.setValue("application/json", forHTTPHeaderField: "Content-Type")
    q.httpBody = try? JSONSerialization.data(withJSONObject: ["game": Site.current.id, "image": jpeg.base64EncodedString()])
    struct Answer: Decodable { let reading: SecondReading }
    guard let (d, r) = try? await URLSession.shared.data(for: q), (r as? HTTPURLResponse)?.statusCode == 200 else { return nil }
    return (try? JSONDecoder().decode(Answer.self, from: d))?.reading
  }
}
