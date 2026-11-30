// swift-tools-version:5.9
// S8B-07 CP2-A.2 CP-β.4 (iOS) — the export's rules and its writer as a package, so they are built and tested without the
// app: `swift test` on the macOS host and `xcodebuild test -destination 'platform=iOS Simulator,…'`. The app links the
// same files through `QandeelReplayExport.podspec`; the Expo module (`Expo/`) is the pod's only extra.
import PackageDescription

let package = Package(
  name: "QandeelReplayExport",
  platforms: [.iOS("16.4"), .macOS(.v13)],
  products: [.library(name: "QandeelReplayExportCore", targets: ["QandeelReplayExportCore"])],
  targets: [
    .target(name: "QandeelReplayExportCore", path: "Core"),
    .testTarget(
      name: "QandeelReplayExportCoreTests",
      dependencies: ["QandeelReplayExportCore"],
      path: "Tests",
      resources: [.copy("Fixtures")]
    ),
  ]
)
