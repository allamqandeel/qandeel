import {
  DEFAULT_INTERPRETATION_TIMEOUT_MS,
  DEFAULT_INTERPRETATION_WORLD_TOPICS,
  INTERPRETATION_MAX_OUTPUT_TOKENS,
  loadInterpretationBrainConfig,
  readInterpretationWorldTopics,
} from './interpretation-provider.config';
import { INTERPRETATION_PROMPT_VERSION, INTERPRETATION_SCHEMA_VERSION } from './interpretation.types';

const DEEPSEEK = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'k' };
const OPENAI = { MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'k' };

describe('the interpretation role configuration', () => {
  it('reads the selected brain through the one role registry and adds the role\'s own bounds', () => {
    const config = loadInterpretationBrainConfig(DEEPSEEK);
    expect(config).toMatchObject({
      provider: 'DEEPSEEK', timeoutMs: DEFAULT_INTERPRETATION_TIMEOUT_MS, maxOutputTokens: INTERPRETATION_MAX_OUTPUT_TOKENS, maxRetries: 0,
      promptVersion: INTERPRETATION_PROMPT_VERSION, schemaVersion: INTERPRETATION_SCHEMA_VERSION,
    });
    expect(loadInterpretationBrainConfig({ ...OPENAI, INTERPRETATION_TIMEOUT_MS: '45000' }).timeoutMs).toBe(45_000);
    expect(loadInterpretationBrainConfig({ ...OPENAI, INTERPRETATION_TIMEOUT_MS: '  ' }).timeoutMs).toBe(DEFAULT_INTERPRETATION_TIMEOUT_MS);
  });

  it.each(['999', '60001', '1.5', 'soon', '-1'])('refuses a timeout of %s', (value) => {
    expect(() => loadInterpretationBrainConfig({ ...DEEPSEEK, INTERPRETATION_TIMEOUT_MS: value })).toThrow(/INTERPRETATION_TIMEOUT_MS must be between 1000 and 60000/u);
  });

  it('bounds the world-topic work bound, zero included', () => {
    expect(readInterpretationWorldTopics({})).toBe(DEFAULT_INTERPRETATION_WORLD_TOPICS);
    expect(readInterpretationWorldTopics({ INTERPRETATION_WORLD_TOPICS: '0' })).toBe(0);
    expect(readInterpretationWorldTopics({ INTERPRETATION_WORLD_TOPICS: '500' })).toBe(500);
    expect(() => readInterpretationWorldTopics({ INTERPRETATION_WORLD_TOPICS: '501' })).toThrow(/INTERPRETATION_WORLD_TOPICS must be between 0 and 500/u);
  });
});
