import type { BackgroundPermitGate } from '../live-analysis/background-permits';
import { modelProviderConfigurationStatus } from '../health/model-provider-health.probe';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { countingSensitiveRefusals, legacyAttentionWriterStopped, productionLiveCallAttention } from './live-attention.provider';

const PERMITS: BackgroundPermitGate = { acquire: async () => null };
const OPENAI = { MODEL_PROVIDER: 'openai', OPENAI_API_KEY: 'synthetic-key', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' };
const api = (permitted: unknown, stops: readonly string[] = []) => ({
  rpc: async (name: string) => (name === 'server_cognition_begin_v1' ? (permitted === undefined ? [] : [{ permitted, consent_state: 'X', epoch: 1 }]) : stops.map((responsibility) => ({ responsibility }))),
}) as never;

describe('QAN-BL-INTEL-48: the live-call lane has no switch, says when it is absent, and serves only whoever agreed', () => {
  it('is composed wherever a brain is configured, with no setting of its own', () => {
    const told: string[] = [];
    expect(productionLiveCallAttention({ ...OPENAI }, api(true), PERMITS, (r) => told.push(r))).not.toBeNull();
    expect(told).toEqual([]);
  });

  it('without a brain the server still starts, and the reason names the setting, never a value', () => {
    for (const environment of [{}, { ...OPENAI, OPENAI_API_KEY: '' }]) {
      const told: string[] = [];
      expect(productionLiveCallAttention(environment, api(true), PERMITS, (r) => told.push(r))).toBeNull();
      expect(told).toHaveLength(1);
      expect(told[0]).not.toContain('synthetic-key');
    }
  });

  it('readiness says not_configured whenever the lane cannot be composed', () => {
    expect(modelProviderConfigurationStatus({ ...OPENAI })).toBe('configured');
    expect(modelProviderConfigurationStatus({})).toBe('not_configured');
  });

  it('analysis not permitted now (never agreed, paused, withdrawn) or a stopped writer: nobody is evaluated; unreadable throws', async () => {
    expect(await legacyAttentionWriterStopped(api(true))('u')).toBe(false);
    expect(await legacyAttentionWriterStopped(api(false))('u')).toBe(true);
    expect(await legacyAttentionWriterStopped(api(true, ['RECONCILIATION']))('u')).toBe(true);
    await expect(legacyAttentionWriterStopped(api(undefined))('u')).rejects.toThrow('ANALYSIS_PERMISSION_UNREADABLE');
  });
});

describe('QAN-BL-INTEL-22: what the sensitive-matter check drops is counted for the person it is for', () => {
  it('counts for that person, nothing when nothing was dropped or nobody is named, and the answer goes on unchanged', async () => {
    const [U1, U2, S1] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'];
    const counted: unknown[] = [];
    const answers = [{ kind: 'NONE', developments: [], contextCarry: null, sensitiveRefused: 2, usage: null, providerMs: 1 }, { kind: 'NONE', developments: [], contextCarry: null, usage: null, providerMs: 1 }];
    const evaluator = countingSensitiveRefusals({ evaluate: async () => answers[0] as never }, (userId, refused) => counted.push([userId, refused]));
    const ask = () => evaluator.evaluate({} as never, new AbortController().signal);
    expect(await runWithAiUsageAttribution({ userId: U1, sessionId: S1 }, ask)).toBe(answers[0]);
    await ask(); answers.shift(); await runWithAiUsageAttribution({ userId: U2, sessionId: S1 }, ask);
    expect(counted).toEqual([[U1, 2]]);
  });
});
