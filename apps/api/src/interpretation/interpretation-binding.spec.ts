import type { AiProviderCallAccounting } from '../ai-usage/ai-provider-call-accounting';
import { BrainInterpretationProvider } from './brain-interpretation.provider';
import { brainInterpretationBinding } from './interpretation-binding';
import { loadInterpretationBrainConfig } from './interpretation-provider.config';
import { INTERPRETATION_PROMPT_VERSION } from './interpretation.types';

const DEEPSEEK = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'k' };
const OPENAI = { MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'k' };
const accounting = () => ({ track: jest.fn() } as unknown as AiProviderCallAccounting);

describe('the lazy interpretation binding', () => {
  it('creating the factory reads no environment; only calling it does', () => {
    const a = accounting();
    const factory = brainInterpretationBinding({}, a);
    expect(typeof factory).toBe('function');
    expect(() => factory()).toThrow(/MODEL_PROVIDER/u);
    expect(a.track).not.toHaveBeenCalled();
  });

  it('yields the adapter over the selected brain and its provenance identity, without any network call', () => {
    for (const [environment, name] of [[DEEPSEEK, 'DEEPSEEK'], [OPENAI, 'OPENAI']] as const) {
      const a = accounting();
      const binding = brainInterpretationBinding(environment, a)();
      const config = loadInterpretationBrainConfig(environment);
      expect(binding.provider).toBeInstanceOf(BrainInterpretationProvider);
      expect(binding.providerName).toBe(name);
      expect(binding.providerModel).toBe(config.model);
      expect(binding.promptVersion).toBe(INTERPRETATION_PROMPT_VERSION);
      expect(binding.reasoningEffort).toBe(config.reasoningEffort);
      expect(a.track).not.toHaveBeenCalled();
    }
  });

  it('has no fallback between providers and cannot be selected in production', () => {
    const a = accounting();
    expect(() => brainInterpretationBinding({ ...DEEPSEEK, MODEL_PROVIDER: 'openai' }, a)()).toThrow(/OPENAI_QUALIFICATION_MODE/u);
    expect(() => brainInterpretationBinding({ ...OPENAI, MODEL_PROVIDER: 'deepseek' }, a)()).toThrow(/DEEPSEEK_QUALIFICATION_MODE/u);
    expect(() => brainInterpretationBinding({ ...DEEPSEEK, NODE_ENV: 'production' }, a)()).toThrow(/production/u);
  });
});
