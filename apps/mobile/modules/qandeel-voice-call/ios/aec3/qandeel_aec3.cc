// RECOVERY-01 Task 11 (iOS REAL EXPERIENCE) — QANDEEL's own C surface over WebRTC's audio processing module: the AEC3
// echo canceller and its high-pass filter, 16 kHz mono, 10 ms frames, for the iOS call's raw microphone. No noise
// suppression and no gain control here (the call's microphone path is otherwise untouched). Not part of
// webrtc-audio-processing; built with it by build-ios-device.sh (README.md).
#include <memory>
#include "api/audio/echo_canceller3_config.h"
#include "api/audio/echo_control.h"
#include "api/scoped_refptr.h"
#include "modules/audio_processing/aec3/echo_canceller3.h"
#include "modules/audio_processing/include/audio_processing.h"

namespace {
class Factory : public webrtc::EchoControlFactory {
 public:
  explicit Factory(const webrtc::EchoCanceller3Config& c) : c_(c) {}
  std::unique_ptr<webrtc::EchoControl> Create(int rate, int render, int capture) override {
    return std::make_unique<webrtc::EchoCanceller3>(c_, rate, render, capture);
  }

 private:
  webrtc::EchoCanceller3Config c_;
};
struct Handle {
  rtc::scoped_refptr<webrtc::AudioProcessing> apm;
};
}  // namespace

extern "C" {
void* qandeel_aec3_create(void) {
  webrtc::EchoCanceller3Config c;
  auto* h = new Handle();
  h->apm = webrtc::AudioProcessingBuilder().SetEchoControlFactory(std::make_unique<Factory>(c)).Create();
  webrtc::AudioProcessing::Config cfg;
  cfg.echo_canceller.enabled = true;
  cfg.echo_canceller.mobile_mode = false;
  cfg.high_pass_filter.enabled = true;
  cfg.noise_suppression.enabled = false;
  cfg.gain_controller1.enabled = false;
  cfg.gain_controller2.enabled = false;
  h->apm->ApplyConfig(cfg);
  return h;
}
// The audio about to be played (160 samples, 16 kHz). Called before the capture frame it will echo into.
void qandeel_aec3_render(void* p, const short* far160) {
  auto* h = static_cast<Handle*>(p);
  const webrtc::StreamConfig sc(16000, 1);
  short scratch[160];
  h->apm->ProcessReverseStream(far160, sc, sc, scratch);
}
// One captured frame (160 samples, 16 kHz), cleaned in place. AEC3 finds the echo delay itself.
void qandeel_aec3_capture(void* p, short* near160) {
  auto* h = static_cast<Handle*>(p);
  const webrtc::StreamConfig sc(16000, 1);
  h->apm->set_stream_delay_ms(0);
  h->apm->ProcessStream(near160, sc, sc, near160);
}
void qandeel_aec3_destroy(void* p) { delete static_cast<Handle*>(p); }
}
