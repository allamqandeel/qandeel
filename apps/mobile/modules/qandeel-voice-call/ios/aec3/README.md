# WebRTC AEC3 for the iOS call (RECOVERY-01 Task 11)

The iOS call runs with **no Apple voice processing** (the session's `default` mode), so QANDEEL's voice reaches the
loudspeaker as the voice messages play it: no ducking, no muffling, no compression. The echo of that voice is removed
from the **microphone only**, by WebRTC's AEC3, before the engine's barge-in detector and the uplink see it. The output
path is not touched: no gain, no limiter.

The cleaned microphone's level is then set by `Core/MicrophoneLevel.swift` (the acceptance correction, 2026-12-12): up
to +10 dB for a soft voice, none for a raised one, the level it follows falling 6 dB a second, and a peak ceiling of
−3 dBFS. It replaced a fixed +10 dB make-up that clipped a raised voice and lifted the room to the server's speech
threshold in the first acceptance test.

- **Source:** `webrtc-audio-processing` v1.3 (`https://gitlab.freedesktop.org/pulseaudio/webrtc-audio-processing`),
  commit `8e258a1933d405073c9e6465628a69ac7d2a1f13`, fetched and checked by `build-ios-device.sh`; its abseil-cpp
  dependency through the library's own meson wrap.
- **Licences:** webrtc-audio-processing is BSD-3-Clause (`COPYING`, copied next to the built library); abseil-cpp is
  Apache-2.0. A distributed build must carry both notices (the app's third-party notices: owed by the release work, not
  by this task).
- **QANDEEL's own file:** `qandeel_aec3.cc`, the four-function C surface (`qandeel_aec3_create / _render / _capture /
  _destroy`). Not part of the library.
- **Built by:** `build-ios-device.sh` (macOS, Xcode, meson, ninja) into `build/libqandeelaec3.a`, iOS arm64 device only.
  Nothing binary is committed.
- **Linked by:** `QandeelVoiceCall.podspec`, only when `build/libqandeelaec3.a` exists; it then defines `QANDEEL_AEC3`
  for the pod's Swift. Without it (the simulator, the host tests, CI's simulator gates) the call keeps the voice-chat
  path it had before Task 11, unchanged.
- **Measured on the Product Owner's iPhone 11 Pro Max (2026-12-12):** Cruz in a call at −37.7 dBFS against −36.3 dBFS
  through the voice-message path, the same spectrum; the voice-chat path measured muffled. One false barge-in about
  280 ms into the first reply after the canceller starts was observed; Protocol v4 resumes a false barge-in. Interruption
  on other iPhone models is an open item to verify there (it is not claimed as a property of iOS).

## Required for every iOS device build (Product Owner, 2026-12-17)

Every iOS **device** build that a person will use (a device test, TestFlight, a release) runs `build-ios-device.sh` before
`pod install`, checks that `build/libqandeelaec3.a` exists, and checks that the installed app's executable exports
`_qandeel_aec3_create` (`nm <app>/QANDEEL | grep " T _qandeel_aec3_create$"`). The pod links the library silently when
it is present and silently falls back when it is not, so a build without this step still compiles and runs, but its call
uses Apple's voice-chat path: QANDEEL's voice is muffled and a person's voice over it is not detected. This happened once,
in `INTEL-SEMANTIC-REVIEW-01`'s G2 device round (2026-12-17): a build-only workflow omitted the step, interruption failed
on the iPhone, and the rebuilt app with AEC3 detected four interruptions out of four with a clearer voice. Simulator and
CI gate builds keep the voice-chat path (the library is arm64-device only).
