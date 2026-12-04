import { FakeModelRouter } from './fake-model-router';
import { createConfiguredModelRouter } from './model-router.module';
import { DeepSeekModelRouter } from './providers/deepseek/deepseek-model-router';
import { OpenAIModelRouter } from './providers/openai/openai-model-router';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';

describe('ModelRouter provider activation', () => {
  const telemetry=new TelemetryService(new CorrelationService());
  afterEach(() => jest.restoreAllMocks());

  it('keeps the deterministic fake test-only without provider credentials', () => {
    expect(createConfiguredModelRouter({ NODE_ENV: 'test' })).toBeInstanceOf(FakeModelRouter);
  });

  it.each(['deepseek', 'DeepSeek', ' deepseek '])('selects the server-owned DeepSeek configuration when it is named (%p)', (provider) => {
    const instance = {} as DeepSeekModelRouter;
    jest.spyOn(DeepSeekModelRouter, 'fromEnvironment').mockReturnValue(instance);
    const luna = jest.spyOn(OpenAIModelRouter, 'fromEnvironment');
    expect(createConfiguredModelRouter({ NODE_ENV: 'production', MODEL_PROVIDER: provider },telemetry)).toBe(instance);
    expect(luna).not.toHaveBeenCalled();
  });

  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): GPT-6 Luna is the primary brain; it is selected exactly as DeepSeek is.
  it.each(['openai', 'OpenAI', ' openai '])('selects the server-owned OpenAI (GPT-6 Luna) configuration when it is named (%p)', (provider) => {
    const instance = {} as OpenAIModelRouter;
    jest.spyOn(OpenAIModelRouter, 'fromEnvironment').mockReturnValue(instance);
    const deepseek = jest.spyOn(DeepSeekModelRouter, 'fromEnvironment');
    expect(createConfiguredModelRouter({ NODE_ENV: 'production', MODEL_PROVIDER: provider },telemetry)).toBe(instance);
    expect(deepseek).not.toHaveBeenCalled();
  });

  // S8A-03 (D1): the former providers are no longer selectable, and nothing falls back to either brain. CROSS-TOPIC-KNOWLEDGE-LINKS-01
  // re-anchors the one message and moves 'openai' to the selectable set above.
  it.each([undefined, '', 'client-choice', 'claude', 'anthropic', 'gemini'])('fails closed for invalid production configuration: %s', (provider) => {
    const fromEnvironment = jest.spyOn(DeepSeekModelRouter, 'fromEnvironment');
    const luna = jest.spyOn(OpenAIModelRouter, 'fromEnvironment');
    expect(() => createConfiguredModelRouter({
      NODE_ENV: 'production',
      ...(provider === undefined ? {} : { MODEL_PROVIDER: provider }),
    },telemetry)).toThrow('MODEL_PROVIDER must be openai or deepseek.');
    expect(fromEnvironment).not.toHaveBeenCalled();
    expect(luna).not.toHaveBeenCalled();
  });

  it('S8A-01: composes DeepSeek accounted, and its qualification configuration refuses a production process', () => {
    const fromEnvironment = jest.spyOn(DeepSeekModelRouter, 'fromEnvironment');
    const saved = { ...process.env };
    try {
      Object.assign(process.env, { NODE_ENV: 'production', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'test-only' });
      expect(() => createConfiguredModelRouter({ NODE_ENV: 'production', MODEL_PROVIDER: 'deepseek' }, telemetry)).toThrow('cannot be selected in production');
      expect(fromEnvironment).toHaveBeenCalledWith(telemetry, expect.any(Object));
    } finally { process.env = saved; }
  });

  it('CROSS-TOPIC-KNOWLEDGE-LINKS-01: composes OpenAI accounted, and its qualification configuration refuses a production process', () => {
    const fromEnvironment = jest.spyOn(OpenAIModelRouter, 'fromEnvironment');
    const saved = { ...process.env };
    try {
      Object.assign(process.env, { NODE_ENV: 'production', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'test-only' });
      expect(() => createConfiguredModelRouter({ NODE_ENV: 'production', MODEL_PROVIDER: 'openai' }, telemetry)).toThrow('cannot be selected in production');
      expect(fromEnvironment).toHaveBeenCalledWith(telemetry, expect.any(Object));
    } finally { process.env = saved; }
  });

  it('requires canonical telemetry for every production provider',()=>{
    expect(()=>createConfiguredModelRouter({NODE_ENV:'production',MODEL_PROVIDER:'deepseek'})).toThrow('TelemetryService is required');
  });
});
