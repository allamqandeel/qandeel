# S8B-06 CP2 (iOS) — QANDEEL's native call: the engine (AVAudioEngine voice processing, libopus, the shared decisions of
# `CallEngineCore`), the call (CallKit, outgoing only) and their Expo module. `Core/` is also a SwiftPM package
# (`Package.swift`) so its decisions are tested on the host and on the iOS simulator without the app.
Pod::Spec.new do |s|
  s.name           = 'QandeelVoiceCall'
  s.version        = '1.0.0'
  s.summary        = 'The QANDEEL native call engine and CallKit lifecycle.'
  s.description    = 'Voice-processing capture and playback, Opus, local barge-in, playout marks, warning cues and the CallKit call.'
  s.license        = 'UNLICENSED'
  s.author         = 'QANDEEL'
  s.homepage       = 'https://qandeel.invalid'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'QandeelOpus'
  s.frameworks = 'AVFoundation', 'CallKit'

  s.source_files = 'Core/**/*.swift', 'Expo/**/*.swift'
  xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
  # RECOVERY-01 Task 11 (iOS REAL EXPERIENCE): WebRTC AEC3 on the call's microphone, linked only when the device library
  # was built before `pod install` (aec3/build-ios-device.sh, aec3/README.md). It is an iOS arm64 DEVICE library: a
  # simulator build never runs the script and keeps the voice-chat path.
  if File.exist?(File.join(__dir__, 'aec3', 'build', 'libqandeelaec3.a'))
    s.vendored_libraries = 'aec3/build/libqandeelaec3.a'
    s.libraries = 'c++'
    xcconfig['OTHER_SWIFT_FLAGS'] = '$(inherited) -DQANDEEL_AEC3'
  end
  s.pod_target_xcconfig = xcconfig
end
