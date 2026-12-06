import { FakeHypothesisEvidenceAssociationProvider } from './fake-hypothesis-evidence-association.provider';
import { BrainHypothesisEvidenceAssociationProvider } from './brain-hypothesis-evidence-association.provider';
import { loadHypothesisEvidenceAssociationBrainConfig } from './hypothesis-evidence-association-provider.config';
import { createConfiguredHypothesisEvidenceAssociationProvider } from './hypothesis-evidence-association-provider.module';

const QUALIFIED = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'key' };

describe('HypothesisEvidenceAssociationProviderModule', () => {
  it('uses only the fake in test mode without a network call', () => expect(createConfiguredHypothesisEvidenceAssociationProvider({ NODE_ENV: 'test' })).toBeInstanceOf(FakeHypothesisEvidenceAssociationProvider));
  it('fails closed without the synthetic qualification or a key', () => {
    expect(() => createConfiguredHypothesisEvidenceAssociationProvider({ NODE_ENV: 'development' })).toThrow('MODEL_PROVIDER must be openai or deepseek');
    expect(() => createConfiguredHypothesisEvidenceAssociationProvider({ GOOGLE_AI_API_KEY: 'key' })).toThrow('MODEL_PROVIDER must be openai or deepseek');
    expect(() => createConfiguredHypothesisEvidenceAssociationProvider({ MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' })).toThrow('DEEPSEEK_API_KEY');
  });
  it('refuses production whatever it declares (S8A-01 qualification boundary)', () => expect(() => createConfiguredHypothesisEvidenceAssociationProvider({ ...QUALIFIED, NODE_ENV: 'production' })).toThrow('cannot be selected in production'));
  it('constructs DeepSeek Flash without invoking it outside test mode', () => expect(createConfiguredHypothesisEvidenceAssociationProvider({ ...QUALIFIED, NODE_ENV: 'development' })).toBeInstanceOf(BrainHypothesisEvidenceAssociationProvider));
  it('loads the exact bounded defaults and refuses a leftover provider or model selection', () => {
    expect(loadHypothesisEvidenceAssociationBrainConfig(QUALIFIED)).toEqual({ provider: 'DEEPSEEK', reasoningEffort: 'none', apiKey: 'key', model: 'deepseek-flash', timeoutMs: 5_000, maxOutputTokens: 256, maxRetries: 0, schemaVersion: 1 });
    expect(() => loadHypothesisEvidenceAssociationBrainConfig({ ...QUALIFIED, HYPOTHESIS_EVIDENCE_ASSOCIATION_PROVIDER: 'GEMINI' })).toThrow('must be DEEPSEEK');
    expect(() => loadHypothesisEvidenceAssociationBrainConfig({ ...QUALIFIED, HYPOTHESIS_EVIDENCE_ASSOCIATION_MODEL: 'gemini-2.5-flash-lite' })).toThrow('must be deepseek-flash');
    expect(() => loadHypothesisEvidenceAssociationBrainConfig({ ...QUALIFIED, HYPOTHESIS_EVIDENCE_ASSOCIATION_MAX_OUTPUT_TOKENS: '513' })).toThrow('between 1 and 512');
  });
});
