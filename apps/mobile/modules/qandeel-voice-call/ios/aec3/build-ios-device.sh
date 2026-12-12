#!/usr/bin/env bash
# RECOVERY-01 Task 11 — builds aec3/build/libqandeelaec3.a (iOS arm64 device) from the pinned webrtc-audio-processing
# v1.3 source and QANDEEL's qandeel_aec3.cc. Run on macOS with Xcode, meson and ninja, BEFORE `pod install`: the pod
# links the library, and compiles the call's AEC3 path, only when this file exists (QandeelVoiceCall.podspec). No binary
# is committed; the source is fetched by tag and checked against its commit.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
cd "$here"
WAP_TAG=v1.3
WAP_COMMIT=8e258a1933d405073c9e6465628a69ac7d2a1f13
rm -rf subprojects build
mkdir -p subprojects
git clone --quiet --depth 1 --branch "$WAP_TAG" https://gitlab.freedesktop.org/pulseaudio/webrtc-audio-processing.git subprojects/webrtc-audio-processing
test "$(git -C subprojects/webrtc-audio-processing rev-parse HEAD)" = "$WAP_COMMIT"
cp subprojects/webrtc-audio-processing/subprojects/abseil-cpp.wrap subprojects/
# Newer libc++ no longer brings <cstdint> / <cstring> / <string> in transitively; the library's sources assume it does.
sed -i '' "s/^common_cxxflags = common_cflags\$/common_cxxflags = common_cflags + ['-include', 'cstdint', '-include', 'cstring', '-include', 'string']/" \
  subprojects/webrtc-audio-processing/meson.build
grep -q "common_cxxflags = common_cflags + \['-include', 'cstdint'" subprojects/webrtc-audio-processing/meson.build
SDK="$(xcrun --sdk iphoneos --show-sdk-path)"
cat > ios.cross <<CROSS
[binaries]
c = ['clang', '-arch', 'arm64', '-isysroot', '$SDK', '-miphoneos-version-min=16.4']
cpp = ['clang++', '-arch', 'arm64', '-isysroot', '$SDK', '-miphoneos-version-min=16.4', '-stdlib=libc++']
objc = ['clang', '-arch', 'arm64', '-isysroot', '$SDK', '-miphoneos-version-min=16.4']
ar = 'ar'
strip = 'strip'
[host_machine]
system = 'ios'
cpu_family = 'aarch64'
cpu = 'arm64'
endian = 'little'
CROSS
meson setup build --cross-file ios.cross --buildtype=release --default-library=static
meson compile -C build
find build -name '*.a' ! -name 'libqandeelaec3.a' | sort > build/libs.txt
libtool -static -o build/libqandeelaec3.a $(cat build/libs.txt)
lipo -info build/libqandeelaec3.a
# The symbols are read into a file first: `nm | grep -q` would end nm with a broken pipe under pipefail.
nm -g build/libqandeelaec3.a > build/symbols.txt 2>/dev/null || true
for symbol in qandeel_aec3_create qandeel_aec3_render qandeel_aec3_capture qandeel_aec3_destroy; do
  grep -q " T _$symbol\$" build/symbols.txt
done
for notice in COPYING LICENSE; do
  if [ -f "subprojects/webrtc-audio-processing/$notice" ]; then cp "subprojects/webrtc-audio-processing/$notice" build/LICENSE-webrtc-audio-processing; fi
done
test -f build/LICENSE-webrtc-audio-processing
shasum -a 256 build/libqandeelaec3.a
