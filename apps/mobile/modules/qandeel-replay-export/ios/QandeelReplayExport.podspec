# S8B-07 CP2-A.2 CP-β.4 (iOS) — the Replay video export's native half: the hardware H.264 encode (VideoToolbox), the MP4
# mux with the server's AAC copied unit by unit (AVAssetWriter), faststart, the export folder and the audio fetch, and
# their Expo module. `Core/` is also a SwiftPM package (`Package.swift`) so its rules and its writer are tested on the
# host and on the iOS simulator without the app.
Pod::Spec.new do |s|
  s.name           = 'QandeelReplayExport'
  s.version        = '1.0.0'
  s.summary        = 'The QANDEEL Replay video export (iOS writer).'
  s.description    = 'Hardware H.264 encode of the shared renderer\'s frames, the server audio muxed without re-encode, faststart.'
  s.license        = 'UNLICENSED'
  s.author         = 'QANDEEL'
  s.homepage       = 'https://qandeel.invalid'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'VideoToolbox', 'CoreMedia', 'CoreVideo', 'Accelerate', 'Photos', 'CryptoKit'

  s.source_files = 'Core/**/*.swift', 'Expo/**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
