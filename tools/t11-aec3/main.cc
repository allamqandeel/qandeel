// Task 11 proof of concept ONLY. usage:
//   aec3tool <mic16k.pcm> <ref16k.pcm> <out.pcm> <linear.f32> [key=value ...]
// 16 kHz mono 16-bit streams, the reference already aligned so that it never lags its echo. Writes the canceller's full
// output and its LINEAR-filter output (before the suppressor), and prints the time it took.
#include <array>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <vector>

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

std::vector<int16_t> Read(const char* path) {
  std::vector<int16_t> v;
  FILE* f = std::fopen(path, "rb");
  if (!f) { std::fprintf(stderr, "cannot read %s\n", path); std::exit(2); }
  std::fseek(f, 0, SEEK_END); long n = std::ftell(f); std::fseek(f, 0, SEEK_SET);
  v.resize(static_cast<size_t>(n / 2));
  if (!v.empty() && std::fread(v.data(), 2, v.size(), f) != v.size()) { std::fprintf(stderr, "short read\n"); std::exit(2); }
  std::fclose(f);
  return v;
}
}  // namespace

int main(int argc, char** argv) {
  if (argc < 5) { std::fprintf(stderr, "usage: aec3tool mic ref out linear [key=value...]\n"); return 2; }
  webrtc::EchoCanceller3Config c;
  bool high_pass = true, noise = false;
  int delay_ms = 0;
  auto& s = c.suppressor;
  std::map<std::string, std::function<void(float)>> set = {
    {"dn.enr_threshold", [&](float v) { s.dominant_nearend_detection.enr_threshold = v; }},
    {"dn.enr_exit_threshold", [&](float v) { s.dominant_nearend_detection.enr_exit_threshold = v; }},
    {"dn.snr_threshold", [&](float v) { s.dominant_nearend_detection.snr_threshold = v; }},
    {"dn.hold_duration", [&](float v) { s.dominant_nearend_detection.hold_duration = static_cast<int>(v); }},
    {"dn.trigger_threshold", [&](float v) { s.dominant_nearend_detection.trigger_threshold = static_cast<int>(v); }},
    {"dn.use_during_initial_phase", [&](float v) { s.dominant_nearend_detection.use_during_initial_phase = v != 0; }},
    {"normal.lf.enr_transparent", [&](float v) { s.normal_tuning.mask_lf.enr_transparent = v; }},
    {"normal.lf.enr_suppress", [&](float v) { s.normal_tuning.mask_lf.enr_suppress = v; }},
    {"normal.lf.emr_transparent", [&](float v) { s.normal_tuning.mask_lf.emr_transparent = v; }},
    {"normal.hf.enr_transparent", [&](float v) { s.normal_tuning.mask_hf.enr_transparent = v; }},
    {"normal.hf.enr_suppress", [&](float v) { s.normal_tuning.mask_hf.enr_suppress = v; }},
    {"normal.hf.emr_transparent", [&](float v) { s.normal_tuning.mask_hf.emr_transparent = v; }},
    {"normal.max_inc", [&](float v) { s.normal_tuning.max_inc_factor = v; }},
    {"normal.max_dec_lf", [&](float v) { s.normal_tuning.max_dec_factor_lf = v; }},
    {"nearend.lf.enr_transparent", [&](float v) { s.nearend_tuning.mask_lf.enr_transparent = v; }},
    {"nearend.lf.enr_suppress", [&](float v) { s.nearend_tuning.mask_lf.enr_suppress = v; }},
    {"nearend.lf.emr_transparent", [&](float v) { s.nearend_tuning.mask_lf.emr_transparent = v; }},
    {"nearend.hf.enr_transparent", [&](float v) { s.nearend_tuning.mask_hf.enr_transparent = v; }},
    {"nearend.hf.enr_suppress", [&](float v) { s.nearend_tuning.mask_hf.enr_suppress = v; }},
    {"nearend.hf.emr_transparent", [&](float v) { s.nearend_tuning.mask_hf.emr_transparent = v; }},
    {"nearend.max_inc", [&](float v) { s.nearend_tuning.max_inc_factor = v; }},
    {"nearend.max_dec_lf", [&](float v) { s.nearend_tuning.max_dec_factor_lf = v; }},
    {"nearend_average_blocks", [&](float v) { s.nearend_average_blocks = static_cast<size_t>(v); }},
    {"floor_first_increase", [&](float v) { s.floor_first_increase = v; }},
    {"ep.default_gain", [&](float v) { c.ep_strength.default_gain = v; }},
    {"ep.default_len", [&](float v) { c.ep_strength.default_len = v; }},
    {"ep.echo_can_saturate", [&](float v) { c.ep_strength.echo_can_saturate = v != 0; }},
    {"ep.bounded_erl", [&](float v) { c.ep_strength.bounded_erl = v != 0; }},
    {"erle.min", [&](float v) { c.erle.min = v; }},
    {"erle.max_l", [&](float v) { c.erle.max_l = v; }},
    {"erle.max_h", [&](float v) { c.erle.max_h = v; }},
    {"erle.onset_detection", [&](float v) { c.erle.onset_detection = v != 0; }},
    {"filter.refined_len", [&](float v) { c.filter.refined.length_blocks = static_cast<size_t>(v); }},
    {"filter.coarse_len", [&](float v) { c.filter.coarse.length_blocks = static_cast<size_t>(v); }},
    {"filter.initial_state_seconds", [&](float v) { c.filter.initial_state_seconds = v; }},
    {"filter.conservative_initial_phase", [&](float v) { c.filter.conservative_initial_phase = v != 0; }},
    {"filter.use_linear_filter", [&](float v) { c.filter.use_linear_filter = v != 0; }},
    {"filter.coarse_output", [&](float v) { c.filter.enable_coarse_filter_output_usage = v != 0; }},
    {"removal.linear_and_stable", [&](float v) { c.echo_removal_control.linear_and_stable_echo_path = v != 0; }},
    {"removal.has_clock_drift", [&](float v) { c.echo_removal_control.has_clock_drift = v != 0; }},
    {"render.power_gain_db", [&](float v) { c.render_levels.render_power_gain_db = v; }},
    {"render.active_limit", [&](float v) { c.render_levels.active_render_limit = v; }},
    {"model.reverb_in_nonlinear", [&](float v) { c.echo_model.model_reverb_in_nonlinear_mode = v != 0; }},
    {"audibility.lf", [&](float v) { c.echo_audibility.audibility_threshold_lf = v; }},
    {"audibility.mf", [&](float v) { c.echo_audibility.audibility_threshold_mf = v; }},
    {"audibility.hf", [&](float v) { c.echo_audibility.audibility_threshold_hf = v; }},
    {"hb.max_gain_during_echo", [&](float v) { s.high_bands_suppression.max_gain_during_echo = v; }},
    {"delay.default", [&](float v) { c.delay.default_delay = static_cast<size_t>(v); }},
    {"delay.external", [&](float v) { c.delay.use_external_delay_estimator = v != 0; }},
    {"delay.headroom_samples", [&](float v) { c.delay.delay_headroom_samples = static_cast<size_t>(v); }},
    {"hp", [&](float v) { high_pass = v != 0; }},
    {"ns", [&](float v) { noise = v != 0; }},
    {"delay_ms", [&](float v) { delay_ms = static_cast<int>(v); }},
  };
  for (int i = 5; i < argc; ++i) {
    std::string a = argv[i];
    size_t eq = a.find('=');
    auto it = eq == std::string::npos ? set.end() : set.find(a.substr(0, eq));
    if (it == set.end()) { std::fprintf(stderr, "unknown setting %s\n", a.c_str()); return 2; }
    it->second(static_cast<float>(std::atof(a.c_str() + eq + 1)));
  }
  c.filter.export_linear_aec_output = true;
  const bool unchanged = webrtc::EchoCanceller3Config::Validate(&c);

  std::vector<int16_t> mic = Read(argv[1]), ref = Read(argv[2]);
  rtc::scoped_refptr<webrtc::AudioProcessing> apm(
      webrtc::AudioProcessingBuilder().SetEchoControlFactory(std::make_unique<Factory>(c)).Create());
  webrtc::AudioProcessing::Config cfg;
  cfg.echo_canceller.enabled = true;
  cfg.echo_canceller.mobile_mode = false;
  cfg.echo_canceller.export_linear_aec_output = true;
  cfg.high_pass_filter.enabled = high_pass;
  cfg.noise_suppression.enabled = noise;
  cfg.gain_controller1.enabled = false;
  cfg.gain_controller2.enabled = false;
  apm->ApplyConfig(cfg);

  const webrtc::StreamConfig sc(16000, 1);
  std::vector<int16_t> out(mic.size(), 0);
  std::vector<float> lin(mic.size(), 0.f);
  int16_t render[160], scratch[160];
  size_t linear_frames = 0;
  const auto t0 = std::chrono::steady_clock::now();
  for (size_t at = 0; at + 160 <= mic.size(); at += 160) {
    for (size_t i = 0; i < 160; ++i) render[i] = at + i < ref.size() ? ref[at + i] : 0;
    apm->ProcessReverseStream(render, sc, sc, scratch);
    apm->set_stream_delay_ms(delay_ms);
    apm->ProcessStream(mic.data() + at, sc, sc, out.data() + at);
    std::array<float, 160> l;
    if (apm->GetLinearAecOutput(rtc::ArrayView<std::array<float, 160>>(&l, 1))) {
      std::memcpy(lin.data() + at, l.data(), sizeof(float) * 160);
      ++linear_frames;
    }
  }
  const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
  FILE* fo = std::fopen(argv[3], "wb"); std::fwrite(out.data(), 2, out.size(), fo); std::fclose(fo);
  FILE* fl = std::fopen(argv[4], "wb"); std::fwrite(lin.data(), sizeof(float), lin.size(), fl); std::fclose(fl);
  std::printf("{\"seconds\":%.2f,\"processMs\":%.1f,\"linearFrames\":%zu,\"configUnchangedByValidate\":%s}\n",
              mic.size() / 16000.0, ms, linear_frames, unchanged ? "true" : "false");
  return 0;
}
