import { replyBrainOrigin } from './reply-router.factory';

// RECOVERY-01 Task 9.1 v1.4 §5: the live call warms the brain the ONE selection picks - no default, no other provider.
describe('v1.4 §5 replyBrainOrigin', () => {
  it('OPENAI (Luna): the OpenAI origin', () => {
    expect(replyBrainOrigin({ MODEL_PROVIDER: 'openai' })).toBe('https://api.openai.com');
  });

  it('DEEPSEEK (retained): the DeepSeek origin', () => {
    expect(replyBrainOrigin({ MODEL_PROVIDER: 'deepseek' })).toBe('https://api.deepseek.com');
  });

  it('an unselected brain is refused exactly as the selection refuses it (the warm-up swallows it; nothing is warmed)', () => {
    expect(() => replyBrainOrigin({})).toThrow('MODEL_PROVIDER must be openai or deepseek.');
  });
});
