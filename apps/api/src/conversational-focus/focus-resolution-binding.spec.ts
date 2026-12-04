import type { AiProviderCallAccounting } from '../ai-usage/ai-provider-call-accounting';
import { brainFocusResolutionBinding } from './focus-resolution-binding';
import { BrainFocusResolutionProvider } from './brain-focus-resolution.provider';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01: the binding builds its adapter over the SELECTED brain's accounted client (OPENAI, GPT-6
// Luna, or the retained DEEPSEEK); there is no default and no fallback between them.
const QUALIFIED = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'k' };
const LUNA = { MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'k' };
const accounting = () => ({ track: jest.fn() } as unknown as AiProviderCallAccounting);

describe('the lazy focus-resolution binding', () => {
  it('creating the factory reads no environment; only calling it does', () => {
    const a = accounting();
    const factory = brainFocusResolutionBinding({}, a);
    expect(typeof factory).toBe('function');
    expect(() => factory()).toThrow(/MODEL_PROVIDER must be openai or deepseek/u);
    expect(a.track).not.toHaveBeenCalled();
  });

  it('yields the adapter over the selected brain\'s accounted client and its provenance identity without any network call', () => {
    for (const [environment, name, model] of [[QUALIFIED, 'DEEPSEEK', 'deepseek-flash'], [LUNA, 'OPENAI', 'gpt-6-luna']] as const) {
      const a = accounting();
      const binding = brainFocusResolutionBinding(environment, a)();
      expect(binding.provider).toBeInstanceOf(BrainFocusResolutionProvider);
      expect([binding.providerName, binding.providerModel]).toEqual([name, model]);
      expect(a.track).not.toHaveBeenCalled();
    }
  });

  it('refuses a leftover provider or model selection, a key without a selection, a selection without its own key, and production', () => {
    const a = accounting();
    expect(() => brainFocusResolutionBinding({ ...QUALIFIED, FOCUS_RESOLUTION_PROVIDER: 'OPENAI' }, a)()).toThrow(/must be DEEPSEEK/u);
    expect(() => brainFocusResolutionBinding({ ...QUALIFIED, FOCUS_RESOLUTION_MODEL: 'gpt-5-mini' }, a)()).toThrow(/must be deepseek-flash/u);
    expect(() => brainFocusResolutionBinding({ ...LUNA, FOCUS_RESOLUTION_PROVIDER: 'DEEPSEEK' }, a)()).toThrow(/must be OPENAI/u);
    expect(() => brainFocusResolutionBinding({ ...LUNA, FOCUS_RESOLUTION_MODEL: 'gpt-5-mini' }, a)()).toThrow(/must be gpt-6-luna/u);
    expect(() => brainFocusResolutionBinding({ OPENAI_API_KEY: 'k' }, a)()).toThrow(/MODEL_PROVIDER/u);
    // No fallback: the DeepSeek credential never serves an OpenAI selection, nor the reverse.
    expect(() => brainFocusResolutionBinding({ ...QUALIFIED, MODEL_PROVIDER: 'openai' }, a)()).toThrow(/OPENAI_QUALIFICATION_MODE/u);
    expect(() => brainFocusResolutionBinding({ ...LUNA, MODEL_PROVIDER: 'deepseek' }, a)()).toThrow(/DEEPSEEK_QUALIFICATION_MODE/u);
    expect(() => brainFocusResolutionBinding({ ...QUALIFIED, NODE_ENV: 'production' }, a)()).toThrow(/cannot be selected in production/u);
    expect(() => brainFocusResolutionBinding({ ...LUNA, NODE_ENV: 'production' }, a)()).toThrow(/cannot be selected in production/u);
    expect(a.track).not.toHaveBeenCalled();
  });
});
