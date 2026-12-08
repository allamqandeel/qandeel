import { liveCallProviderOrigins } from './live-call-provider-origins';

// RECOVERY-01 Task 9.1 v1.4 §5: what a call warms - the selected brain (no provider change) and the bound speech origin.
describe('v1.4 §5 the live call provider origins', () => {
  it('OPENAI (Luna) with the speech bound: the brain origin and the speech origin', () => {
    expect(liveCallProviderOrigins({ MODEL_PROVIDER: 'openai', QANDEEL_VERTEX_TTS_PROJECT: 'qandeel-test-1' })).toEqual(['https://api.openai.com', 'https://aiplatform.googleapis.com']);
  });

  it('DEEPSEEK with no speech bound: the brain origin only', () => {
    expect(liveCallProviderOrigins({ MODEL_PROVIDER: 'deepseek' })).toEqual(['https://api.deepseek.com']);
  });

  it('a loopback speech test server is named as it is (the warm-up itself warms https origins only)', () => {
    expect(liveCallProviderOrigins({ MODEL_PROVIDER: 'openai', QANDEEL_VERTEX_TTS_PROJECT: 'qandeel-test-1', QANDEEL_VERTEX_TTS_BASE_URL: 'http://127.0.0.1:9' })).toEqual(['https://api.openai.com', 'http://127.0.0.1:9']);
  });
});
