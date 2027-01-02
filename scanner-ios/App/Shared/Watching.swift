import BackgroundTasks
import ScanCore
import SwiftUI
import UserNotifications

/// Price alerts that need no account: the phone itself looks at the day's prices, when the app is opened and about once a day behind the scenes.
enum Alerts {
  static let task = "prices.daily"

  /// Asks the iPhone to wake the app later. It chooses the moment, and may skip a day.
  static func schedule() {
    let r = BGAppRefreshTaskRequest(identifier: task)
    r.earliestBeginDate = .now.addingTimeInterval(10 * 3600)
    try? BGTaskScheduler.shared.submit(r)
  }

  static func allowed(asking: Bool) async -> Bool {
    let c = UNUserNotificationCenter.current()
    switch await c.notificationSettings().authorizationStatus {
    case .authorized, .provisional, .ephemeral: return true
    case .notDetermined: return asking ? ((try? await c.requestAuthorization(options: [.alert, .sound])) ?? false) : false
    default: return false
    }
  }

  static func tell(_ w: Watch, _ cents: Int) {
    let c = UNMutableNotificationContent()
    c.title = "\(w.name) is down to \(Money.text(cents, w.currency))"
    c.body = "It was \(Money.text(w.start, w.currency)) when you started watching it."
    c.sound = .default
    c.userInfo = ["card": w.card]
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: w.card, content: c, trigger: nil))
  }
}

/// A tap on an alert opens its card; an alert that arrives while the app is open still shows.
final class AlertTaps: NSObject, UNUserNotificationCenterDelegate {
  static let shared = AlertTaps()
  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .sound] }
  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
    guard let card = response.notification.request.content.userInfo["card"] as? String else { return }
    await MainActor.run { Model.shared.opening = card }
  }
}

/// On the card's page: watch it, and choose how much cheaper it should get.
struct WatchSection: View {
  @EnvironmentObject var model: Model
  let card: Card
  @State private var allowed = true
  var body: some View {
    Section {
      if let w = model.watch(card) {
        LabeledContent {
          Menu { ForEach([5, 10, 20, 30, 50], id: \.self) { p in Button("\(Money.text(Watch.target(w.start, p), w.currency)) (\(p)% lower)") { model.retarget(card, percent: p) } } } label: { Text(Money.text(w.target, w.currency)).monospacedDigit().fontWeight(.semibold) }
        } label: { Label("Tell me at", systemImage: "bell.fill") }
        Button("Stop watching", role: .destructive) { model.unwatch(card) }
      } else if model.price(card) != nil {
        Button { model.startWatching(card); Task { allowed = await Alerts.allowed(asking: !Demo.on) } } label: { Label("Tell me when the price drops", systemImage: "bell") }
      }
    } footer: {
      if model.watch(card) != nil {
        if allowed { Text("Your iPhone checks when you open the app, and about once a day by itself.") } else {
          Button("Notifications are off for this app. Turn them on in Settings.") { UIApplication.shared.open(URL(string: UIApplication.openNotificationSettingsURLString)!) }.font(.footnote)
        }
      }
    }
    .task { if model.watch(card) != nil && !Demo.on { allowed = await Alerts.allowed(asking: false) } }
  }
}
