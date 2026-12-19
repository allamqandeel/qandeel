// swift-tools-version:5.9
// S8B-07 CP2-A.2 CP-β.4 (iOS) — the export's rules and its writer as a package, so they are built and tested without the
// app: `swift test` on the macOS host and `xcodebuild test -destination 'platform=iOS Simulator,…'`. The app links the
// same files through `AndeelReplayExport.podspec`; the Expo module (`Expo/`) is the pod's only extra.
import PackageDescription

let package = Package(
  name: "AndeelReplayExport",
  platforms: [.iOS("16.4"), .macOS(.v13)],
  products: [.library(name: "AndeelReplayExportCore", targets: ["AndeelReplayExportCore"])],
  targets: [
    .target(name: "AndeelReplayExportCore", path: "Core"),
    .testTarget(
      name: "AndeelReplayExportCoreTests",
      dependencies: ["AndeelReplayExportCore"],
      path: "Tests",
      resources: [.copy("Fixtures")]
    ),
  ]
)
