import * as registry from './model-profile.registry';
import { resolveDeepSeekModel, resolveOpenAILiveCallModel, resolveOpenAIModel } from './model-profile.registry';

describe('Model Profile Registry', () => {
  it('maps the DeepSeek Flash profile and its server-owned thinking deterministically', () => {
    expect(resolveDeepSeekModel('FAST')).toEqual({ model: 'deepseek-flash', thinking: 'disabled' });
    expect(resolveDeepSeekModel('DEEP')).toEqual({ model: 'deepseek-flash', thinking: 'enabled', reasoningEffort: 'low' });
  });

  it('CROSS-TOPIC-KNOWLEDGE-LINKS-01: maps the GPT-6 Luna reply profile with one tunable effort per path and the live call at none', () => {
    expect(resolveOpenAIModel('FAST', {})).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'low' });
    expect(resolveOpenAIModel('DEEP', {})).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'medium' });
    expect(resolveOpenAILiveCallModel({})).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'none' });
    expect(resolveOpenAIModel('DEEP', { OPENAI_REPLY_DEEP_REASONING_EFFORT: 'high' })).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'high' });
    expect(resolveOpenAIModel('FAST', { OPENAI_REPLY_DEEP_REASONING_EFFORT: 'high' })).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'low' });
    expect(resolveOpenAILiveCallModel({ OPENAI_LIVE_CALL_REASONING_EFFORT: 'low' })).toEqual({ model: 'gpt-6-luna', reasoningEffort: 'low' });
    expect(() => resolveOpenAIModel('FAST', { OPENAI_REPLY_FAST_REASONING_EFFORT: 'minimal' })).toThrow('OPENAI_REPLY_FAST_REASONING_EFFORT must be one of none, low, medium, high, xhigh, max.');
    expect(() => resolveOpenAILiveCallModel({ OPENAI_LIVE_CALL_REASONING_EFFORT: 'auto' })).toThrow('OPENAI_LIVE_CALL_REASONING_EFFORT must be one of');
  });

  it('holds exactly the two brain providers\' profiles: GPT-6 Luna (primary) and the retained DeepSeek Flash; no Anthropic or Gemini profile (S8A-03 D1)', () => {
    // RE-ANCHORED from S8A-03 (D1), under CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI adoption, 2026-12-04).
    expect(Object.keys(registry).sort()).toEqual([
      'DEEPSEEK_MODEL_PROFILE', 'OPENAI_LIVE_CALL_REASONING_EFFORT', 'OPENAI_MODEL_PROFILE',
      'resolveDeepSeekModel', 'resolveOpenAILiveCallModel', 'resolveOpenAIModel',
    ]);
  });
});
