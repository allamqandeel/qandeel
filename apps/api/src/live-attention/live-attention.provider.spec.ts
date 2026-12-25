import type { BackgroundPermitGate } from '../live-analysis/background-permits';
import { modelProviderConfigurationStatus } from '../health/model-provider-health.probe';
import { legacyAttentionWriterStopped, productionLiveCallAttention } from './live-attention.provider';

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
