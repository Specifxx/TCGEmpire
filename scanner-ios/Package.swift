// swift-tools-version:5.9
import PackageDescription

let regex: [SwiftSetting] = [.enableUpcomingFeature("BareSlashRegexLiterals")]

// ScanCore is the scanner itself (Apple Vision, on the phone, no server call). scan-eval measures it on a Mac in CI.
let package = Package(
  name: "ScanCore",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [.library(name: "ScanCore", targets: ["ScanCore"])],
  targets: [
    .target(name: "ScanCore", swiftSettings: regex),
    .executableTarget(name: "scan-eval", dependencies: ["ScanCore"], swiftSettings: regex),
    .testTarget(name: "ScanCoreTests", dependencies: ["ScanCore"], swiftSettings: regex),
  ]
)
