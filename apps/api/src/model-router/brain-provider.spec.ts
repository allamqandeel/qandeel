// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04): the ONE brain
// provider selection and the ONE registry of ANDEEL's structured brain roles. No network, no provider call, no paid call.
import { OPENAI_REASONING_EFFORTS } from './providers/openai/openai-client';
import {
  BRAIN_PROVIDERS,
  BRAIN_ROLES,
  loadBrainRole,
  loadBrainRoleConfig,
  loadBrainRoleIdentity,
  selectBrainProvider,
  type BrainRole,
} from './brain-provider';

const LUNA = { MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'openai-test-only' } as NodeJS.ProcessEnv;
const FLASH = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'deepseek-test-only' } as NodeJS.ProcessEnv;
const ROLES = Object.keys(BRAIN_ROLES) as BrainRole[];
const NO_SELECTION = 'MODEL_PROVIDER must be openai or deepseek.';

describe('CROSS-TOPIC-KNOWLEDGE-LINKS-01 the brain provider selection', () => {
  it('two providers exist: OPENAI (GPT-6 Luna, primary) and DEEPSEEK (retained); the operator names one exactly', () => {
    expect(BRAIN_PROVIDERS).toEqual(['OPENAI', 'DEEPSEEK']);
    expect(selectBrainProvider({ MODEL_PROVIDER: 'openai' })).toBe('OPENAI');
    expect(selectBrainProvider({ MODEL_PROVIDER: 'OpenAI' })).toBe('OPENAI');
    expect(selectBrainProvider({ MODEL_PROVIDER: ' deepseek ' })).toBe('DEEPSEEK');
  });

  it.each([undefined, '', '   ', 'anthropic', 'gemini', 'gpt-6-luna', 'deepseek-flash', 'openai,deepseek', 'auto'])(
    'MODEL_PROVIDER=%p selects nothing: no default, no fallback, and the lane fails before any credential is read',
    (value) => {
      expect(() => selectBrainProvider({ MODEL_PROVIDER: value })).toThrow(NO_SELECTION);
      for (const role of ROLES) {
        expect(() => loadBrainRoleIdentity({ ...LUNA, ...FLASH, MODEL_PROVIDER: value } as NodeJS.ProcessEnv, role)).toThrow(NO_SELECTION);
        expect(() => loadBrainRole({ ...LUNA, ...FLASH, MODEL_PROVIDER: value } as NodeJS.ProcessEnv, role)).toThrow(NO_SELECTION);
      }
    },
  );
});

describe('CROSS-TOPIC-KNOWLEDGE-LINKS-01 the brain role registry', () => {
  it('names the nineteen structured roles (fourteen; ISR-01 Stage 2: INTERPRETATION and CONSOLIDATION; Stage 3: STEWARDSHIP; Stage 6B: INITIATIVE; R3 WP4-A: FORGETTING_CONSENT), each with its purpose and the Product Owner\'s proposed reasoning effort (to be measured, not final)', () => {
    expect(Object.fromEntries(ROLES.map((role) => [role, BRAIN_ROLES[role].reasoningEffort]))).toEqual({
      CU_SEGMENTATION: 'low',
      FOCUS_RESOLUTION: 'medium',
      THREAD_ESTABLISHMENT: 'medium',
      THREAD_CONTINUITY: 'low',
      HYPOTHESIS_INTENT_EXTRACTION: 'low',
      HYPOTHESIS_EVIDENCE_ASSOCIATION: 'low',
      HYPOTHESIS_CANDIDATE_GENERATION: 'medium',
      PERSONAL_UNDERSTANDING_CAPTURE: 'medium',
      SHARED_SEMANTIC_READING: 'medium',
      SHARED_KNOWLEDGE_RECALL: 'none',
      SHARED_SPATIAL_PLACEMENT: 'low',
      SHARED_DISCLOSURE_JUDGE: 'low',
      PUBLIC_SEMANTIC_INTERPRETATION: 'medium',
      LIVE_ATTENTION: 'none',
      INTERPRETATION: 'medium',
      CONSOLIDATION: 'medium',
      STEWARDSHIP: 'medium',
      INITIATIVE: 'medium',
      FORGETTING_CONSENT: 'medium',
    });
    for (const role of ROLES) {
      expect(BRAIN_ROLES[role].purpose.length).toBeGreaterThan(0);
      expect(OPENAI_REASONING_EFFORTS).toContain(BRAIN_ROLES[role].reasoningEffort);
    }
  });

  it.each(ROLES)('%s under OPENAI: identity gpt-6-luna, the OpenAI key, the role\'s effort, zero retries; the DeepSeek credential is never consulted', (role) => {
    expect(loadBrainRoleIdentity(LUNA, role)).toEqual({ provider: 'OPENAI', model: 'gpt-6-luna' });
    expect(loadBrainRole(LUNA, role)).toEqual({ provider: 'OPENAI', model: 'gpt-6-luna', apiKey: 'openai-test-only', reasoningEffort: BRAIN_ROLES[role].reasoningEffort, maxRetries: 0 });
    // Only the OpenAI gate and key matter; a complete DeepSeek credential beside them changes nothing.
    expect(loadBrainRole({ ...FLASH, ...LUNA } as NodeJS.ProcessEnv, role)).toMatchObject({ provider: 'OPENAI', apiKey: 'openai-test-only' });
    // The OpenAI selection with only DeepSeek's credential fails at OpenAI's own gate: nothing falls back to DeepSeek.
    expect(() => loadBrainRole({ ...FLASH, MODEL_PROVIDER: 'openai' } as NodeJS.ProcessEnv, role)).toThrow('OPENAI_QUALIFICATION_MODE must be SYNTHETIC_ONLY');
    expect(() => loadBrainRole({ MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' } as NodeJS.ProcessEnv, role)).toThrow(`OPENAI_API_KEY is required for ${BRAIN_ROLES[role].purpose}.`);
    expect(() => loadBrainRole({ ...LUNA, NODE_ENV: 'production' } as NodeJS.ProcessEnv, role)).toThrow('OpenAI is qualification-only and cannot be selected in production.');
  });

  it.each(ROLES)('%s under DEEPSEEK: identity deepseek-flash, the DeepSeek key, thinking off (effort none), zero retries; the OpenAI credential is never consulted', (role) => {
    expect(loadBrainRoleIdentity(FLASH, role)).toEqual({ provider: 'DEEPSEEK', model: 'deepseek-flash' });
    expect(loadBrainRole(FLASH, role)).toEqual({ provider: 'DEEPSEEK', model: 'deepseek-flash', apiKey: 'deepseek-test-only', reasoningEffort: 'none', maxRetries: 0 });
    // S8A-03 F3: DeepSeek's structured functions keep thinking disabled; the OpenAI-only effort variable does not reach DeepSeek.
    expect(loadBrainRole({ ...FLASH, [`${role}_REASONING_EFFORT`]: 'high' } as NodeJS.ProcessEnv, role).reasoningEffort).toBe('none');
    expect(() => loadBrainRole({ ...LUNA, MODEL_PROVIDER: 'deepseek' } as NodeJS.ProcessEnv, role)).toThrow('DEEPSEEK_QUALIFICATION_MODE must be SYNTHETIC_ONLY');
    expect(() => loadBrainRole({ MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' } as NodeJS.ProcessEnv, role)).toThrow(/DEEPSEEK_API_KEY is required/u);
    expect(() => loadBrainRole({ ...FLASH, NODE_ENV: 'production' } as NodeJS.ProcessEnv, role)).toThrow(/cannot be selected in production/u);
  });

  it('the per-role effort override takes exactly one of the six documented values, for that role alone', () => {
    expect(loadBrainRole({ ...LUNA, FOCUS_RESOLUTION_REASONING_EFFORT: 'high' } as NodeJS.ProcessEnv, 'FOCUS_RESOLUTION').reasoningEffort).toBe('high');
    expect(loadBrainRole({ ...LUNA, FOCUS_RESOLUTION_REASONING_EFFORT: 'high' } as NodeJS.ProcessEnv, 'CU_SEGMENTATION').reasoningEffort).toBe('low');
    expect(loadBrainRole({ ...LUNA, LIVE_ATTENTION_REASONING_EFFORT: '' } as NodeJS.ProcessEnv, 'LIVE_ATTENTION').reasoningEffort).toBe('none');
    for (const bad of ['minimal', 'Low', 'MEDIUM', '1', 'auto']) {
      expect(() => loadBrainRole({ ...LUNA, CU_SEGMENTATION_REASONING_EFFORT: bad } as NodeJS.ProcessEnv, 'CU_SEGMENTATION'))
        .toThrow('CU_SEGMENTATION_REASONING_EFFORT must be one of none, low, medium, high, xhigh, max.');
    }
  });

  it('a role\'s own provider / model variable must agree with the selection: nothing is substituted silently', () => {
    expect(() => loadBrainRoleIdentity({ ...LUNA, THREAD_CONTINUITY_PROVIDER: 'DEEPSEEK' } as NodeJS.ProcessEnv, 'THREAD_CONTINUITY')).toThrow('THREAD_CONTINUITY_PROVIDER must be OPENAI.');
    expect(() => loadBrainRoleIdentity({ ...LUNA, THREAD_CONTINUITY_MODEL: 'gpt-5-mini' } as NodeJS.ProcessEnv, 'THREAD_CONTINUITY')).toThrow('THREAD_CONTINUITY_MODEL must be gpt-6-luna.');
    expect(() => loadBrainRoleIdentity({ ...FLASH, THREAD_CONTINUITY_PROVIDER: 'OPENAI' } as NodeJS.ProcessEnv, 'THREAD_CONTINUITY')).toThrow('THREAD_CONTINUITY_PROVIDER must be DEEPSEEK.');
    expect(() => loadBrainRoleIdentity({ ...FLASH, THREAD_CONTINUITY_MODEL: 'deepseek-chat' } as NodeJS.ProcessEnv, 'THREAD_CONTINUITY')).toThrow('THREAD_CONTINUITY_MODEL must be deepseek-flash.');
    expect(loadBrainRoleIdentity({ ...LUNA, THREAD_CONTINUITY_PROVIDER: 'openai', THREAD_CONTINUITY_MODEL: 'gpt-6-luna' } as NodeJS.ProcessEnv, 'THREAD_CONTINUITY')).toEqual({ provider: 'OPENAI', model: 'gpt-6-luna' });
  });

  it('loadBrainRoleConfig is the role\'s brain plus the caller\'s bounds, nothing else', () => {
    expect(loadBrainRoleConfig(LUNA, 'SHARED_SEMANTIC_READING', { timeoutMs: 12_000, maxOutputTokens: 1_200 })).toEqual({
      provider: 'OPENAI', model: 'gpt-6-luna', apiKey: 'openai-test-only', reasoningEffort: 'medium', maxRetries: 0, timeoutMs: 12_000, maxOutputTokens: 1_200,
    });
    expect(loadBrainRoleConfig(FLASH, 'SHARED_SEMANTIC_READING', { timeoutMs: 12_000, maxOutputTokens: 1_200 })).toEqual({
      provider: 'DEEPSEEK', model: 'deepseek-flash', apiKey: 'deepseek-test-only', reasoningEffort: 'none', maxRetries: 0, timeoutMs: 12_000, maxOutputTokens: 1_200,
    });
  });
});
