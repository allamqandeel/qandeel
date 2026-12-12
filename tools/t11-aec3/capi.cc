// Task 11 proof of concept ONLY: a minimal C surface over WebRTC's audio processing (AEC3 + high-pass), 16 kHz mono,
// 10 ms frames, for the iOS evaluation build. Nothing here is product code.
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
struct Handle { rtc::scoped_refptr<webrtc::AudioProcessing> apm; };
}  // namespace

extern "C" {
// external_delay != 0: the caller states the echo delay on every capture frame (AEC3 skips its own delay search).
void* t11_aec3_create_ex(int external_delay) {
  webrtc::EchoCanceller3Config c;
  c.delay.use_external_delay_estimator = external_delay != 0;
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
void* t11_aec3_create(void) { return t11_aec3_create_ex(0); }
// The audio about to be played (160 samples). Call before the capture frame it will echo into.
void t11_aec3_render(void* p, const short* far160) {
  auto* h = static_cast<Handle*>(p);
  const webrtc::StreamConfig sc(16000, 1);
  short scratch[160];
  h->apm->ProcessReverseStream(far160, sc, sc, scratch);
}
// One captured frame (160 samples), cleaned in place.
void t11_aec3_capture(void* p, short* near160, int delay_ms) {
  auto* h = static_cast<Handle*>(p);
  const webrtc::StreamConfig sc(16000, 1);
  h->apm->set_stream_delay_ms(delay_ms);
  h->apm->ProcessStream(near160, sc, sc, near160);
}
void t11_aec3_destroy(void* p) { delete static_cast<Handle*>(p); }
}
