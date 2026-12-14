# RECOVERY-01 Task 11 — the iOS device static library of QANDEEL's AEC3 surface (qandeel_aec3.cc) and
# webrtc-audio-processing v1.3, built by build-ios-device.sh (README.md). Nothing here is built for the simulator or
# the host.
project('qandeel-aec3', 'c', 'cpp', default_options: ['cpp_std=c++17', 'buildtype=release', 'default_library=static', 'warning_level=0'])
wap = subproject('webrtc-audio-processing', default_options: ['default_library=static', 'warning_level=0'])
dep = wap.get_variable('audio_processing_dep')
static_library('qandeelaec3surface', 'qandeel_aec3.cc', dependencies: [dep],
  cpp_args: ['-DNDEBUG', '-DWEBRTC_LIBRARY_IMPL', '-DWEBRTC_APM_DEBUG_DUMP=0', '-DWEBRTC_POSIX', '-DWEBRTC_MAC', '-DWEBRTC_IOS'])
