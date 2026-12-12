# Task 11 proof of concept ONLY (this branch never merges): a command-line WebRTC AEC3 with every double-talk setting
# reachable, built from the standalone webrtc-audio-processing sources, to study recordings from the iPhone offline.
project('t11-aec3', 'c', 'cpp', default_options: ['cpp_std=gnu++17', 'buildtype=release', 'default_library=static', 'warning_level=0'])
wap = subproject('webrtc-audio-processing', default_options: ['default_library=static', 'warning_level=0'])
dep = wap.get_variable('audio_processing_dep')
flags = ['-DNDEBUG', '-DWEBRTC_LIBRARY_IMPL', '-DWEBRTC_APM_DEBUG_DUMP=0', '-include', 'cstdint', '-include', 'cstring', '-include', 'string']
if host_machine.system() == 'windows'
  flags += ['-DWEBRTC_WIN', '-DNOMINMAX', '-D_USE_MATH_DEFINES', '-D__STDC_FORMAT_MACROS=1']
else
  flags += ['-DWEBRTC_POSIX', '-DWEBRTC_LINUX']
endif
if host_machine.system() != 'ios'
  executable('aec3tool', 'main.cc', dependencies: [dep], cpp_args: flags, link_args: host_machine.system() == 'windows' ? ['-static'] : [])
endif
if host_machine.system() == 'ios'
  static_library('t11aec3capi', 'capi.cc', dependencies: [dep], cpp_args: ['-DNDEBUG', '-DWEBRTC_LIBRARY_IMPL', '-DWEBRTC_APM_DEBUG_DUMP=0', '-DWEBRTC_POSIX', '-DWEBRTC_MAC', '-DWEBRTC_IOS'])
endif
