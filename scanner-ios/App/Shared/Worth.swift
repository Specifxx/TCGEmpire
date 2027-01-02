import Charts
import SwiftUI

/// What the collection was worth on one day, kept on the phone.
struct Worth: Codable, Identifiable { var id: String { day + currency }; let day: String, currency: String; var cents: Int }

struct WorthChart: View {
  private struct Point: Identifiable { var id: Date { date }; let date: Date, value: Double }
  let points: [Worth], currency: String
  var body: some View {
    let dated = points.suffix(90).compactMap { p in Day.date(p.day).map { Point(date: $0, value: Double(p.cents) / 100) } }
    if dated.count >= 2, let lo = dated.map(\.value).min(), let hi = dated.map(\.value).max() {
      let room = max((hi - lo) * 0.15, hi * 0.02, 0.5)
      Chart(dated) { p in
        AreaMark(x: .value("Day", p.date), yStart: .value("Base", lo - room), yEnd: .value("Worth", p.value)).foregroundStyle(LinearGradient(colors: [Site.current.accent.opacity(0.28), .clear], startPoint: .top, endPoint: .bottom))
        LineMark(x: .value("Day", p.date), y: .value("Worth", p.value)).foregroundStyle(Site.current.accent).lineStyle(StrokeStyle(lineWidth: 2.5, lineCap: .round))
      }
      .chartYScale(domain: (lo - room)...(hi + room))
      .chartYAxis { AxisMarks(position: .trailing, values: .automatic(desiredCount: 3)) { AxisGridLine(); AxisValueLabel(format: FloatingPointFormatStyle<Double>.Currency(code: currency).presentation(.narrow).precision(.fractionLength(0))) } }
      .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { AxisValueLabel(format: Day.style) } }
      .frame(height: 96).accessibilityLabel("What your cards were worth, day by day")
    } else { Text("One point is saved each day you open the app. Your chart starts with the second.").font(.caption).foregroundStyle(.secondary) }
  }
}
