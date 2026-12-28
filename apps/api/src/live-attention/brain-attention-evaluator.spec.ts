import { ATTENTION_INSTRUCTIONS, BrainAttentionEvaluator, attentionData, parseAttentionAnswer } from './brain-attention-evaluator';
import { SENSITIVE_INFERENCE_INSTRUCTION } from '../cognition/sensitive-inference';
import type { AttentionEvaluationInput } from './provisional-attention.types';

const input = (over: Partial<AttentionEvaluationInput> = {}): AttentionEvaluationInput => ({
  track: 'USER', priorText: 'earlier words', carryRequired: false, contextCarry: null, openSubjects: [], foldedSubjects: [],
  threads: [{ id: 't-1', name: 'work' }], newEvidence: [{ seq: 3, text: 'one' }, { seq: 4, text: 'two' }], ...over,
});
const dev = (over: Record<string, unknown> = {}) => ({
  op: 'SET', subjectKey: 'new-job', label: 'a new job', kind: 'PLAN', confidence: 'HIGH', threadRef: null, dependsOnSeq: 3, ...over,
});
const answer = (developments: unknown[], contextCarry: unknown = null) => JSON.stringify({ developments, contextCarry });

describe('INTEL-LIVE-01 CP1: the attention answer parser (fail-closed)', () => {
  it('accepts exactly the schema and returns developments in evidence order, then model order', () => {
    const parsed = parseAttentionAnswer(answer([dev({ dependsOnSeq: 4, subjectKey: 'b' }), dev({ subjectKey: 'a' }), dev({ dependsOnSeq: 4, subjectKey: 'c' })]), input());
    expect(parsed!.developments.map((d) => d.subjectKey)).toEqual(['a', 'b', 'c']);
  });

  it('an empty developments array is NONE, not a refusal', () => {
    expect(parseAttentionAnswer(answer([]), input())).toEqual({ developments: [], contextCarry: null });
  });

  it.each([
    ['extra top-level key', JSON.stringify({ developments: [], contextCarry: null, note: 'x' })],
    ['missing contextCarry', JSON.stringify({ developments: [] })],
    ['not JSON', 'developments: none'],
    ['an unknown evidence seq', answer([dev({ dependsOnSeq: 9 })])],
    ['an invented thread id', answer([dev({ threadRef: 't-404' })])],
    ['an unknown kind', answer([dev({ kind: 'MOOD' })])],
    ['a malformed key', answer([dev({ subjectKey: 'Bad Key' })])],
    ['a label over 40 characters', answer([dev({ label: 'x'.repeat(41) })])],
    ['an extra development field', answer([{ ...dev(), why: 'because' }])],
    ['a carry over 80 words', answer([], Array.from({ length: 81 }, () => 'w').join(' '))],
  ])('refuses %s', (_name, raw) => {
    expect(parseAttentionAnswer(raw, input())).toBeNull();
  });

  it('accepts a thread reference only to one of the offered threads, and a bounded carry', () => {
    const parsed = parseAttentionAnswer(answer([dev({ threadRef: 't-1' })], '  the  manager  is Ahmed '), input());
    expect(parsed!.developments[0]!.threadRef).toBe('t-1');
    expect(parsed!.contextCarry).toBe('the manager is Ahmed');
  });
});

describe('INTEL-LIVE-01 CP1: the brain attention evaluator', () => {
  const client = (create: jest.Mock) => ({ complete: create }) as never;

  it('keeps the prefix-stable data order: what grows append-only first, the new evidence last', () => {
    const data = attentionData(input());
    const order = ['speaker', 'priorText', 'contextCarry', 'threads', 'foldedSubjects', 'openSubjects', 'carryRequired', 'newEvidence']
      .map((key) => data.indexOf(`"${key}"`));
    expect(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1]!))).toBe(true);
  });

  it('INTEL-RECOVERY-01 P10: the system message is one stable prefix - nothing of the evaluation varies in it', async () => {
    const create = jest.fn().mockResolvedValue({ content: answer([]), usage: null });
    const evaluator = new BrainAttentionEvaluator({ timeoutMs: 4_000 }, client(create));
    await evaluator.evaluate(input(), new AbortController().signal);
    await evaluator.evaluate(input({ threads: [{ id: 't-9', name: 'family' }, { id: 't-1', name: 'work' }], newEvidence: [{ seq: 40, text: 'three' }] }), new AbortController().signal);
    const system = (call: number) => (create.mock.calls[call][0] as { instructions: string }).instructions;
    expect(system(1)).toBe(system(0));
    expect(system(0)).not.toContain('t-1');
    // The admissible values travel in the data envelope, and the parser still refuses anything outside them.
    expect((create.mock.calls[1][0] as { data: string }).data).toContain('t-9');
  });

  it('returns DEVELOPMENTS with usage from one call, no retries, under its timeout', async () => {
    const create = jest.fn().mockResolvedValue({
      content: answer([dev()]),
      usage: { inputTokens: 1_200, cachedInputTokens: 1_000, outputTokens: 40, reasoningTokens: 0 },
    });
    const result = await new BrainAttentionEvaluator({ timeoutMs: 4_000 }, client(create)).evaluate(input(), new AbortController().signal);
    expect(result.kind).toBe('DEVELOPMENTS');
    expect(result.usage).toEqual({ promptTokens: 1_200, cacheHitTokens: 1_000, completionTokens: 40 });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][1]).toMatchObject({ timeout: 4_000, maxRetries: 0 });
  });

  it('a malformed answer is REFUSED; a transport failure is PROVIDER_FAILED; an abort is TIMEOUT; it never throws', async () => {
    const refused = jest.fn().mockResolvedValue({ content: '{"x":1}', usage: null });
    expect((await new BrainAttentionEvaluator({ timeoutMs: 4_000 }, client(refused)).evaluate(input(), new AbortController().signal)).kind).toBe('REFUSED');
    const failed = jest.fn().mockRejectedValue(new Error('socket'));
    expect((await new BrainAttentionEvaluator({ timeoutMs: 4_000 }, client(failed)).evaluate(input(), new AbortController().signal)).kind).toBe('PROVIDER_FAILED');
    const controller = new AbortController();
    const hanging = jest.fn().mockImplementation((_body, options: { signal: AbortSignal }) => new Promise((_, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const pending = new BrainAttentionEvaluator({ timeoutMs: 4_000 }, client(hanging)).evaluate(input(), controller.signal);
    controller.abort();
    expect((await pending).kind).toBe('TIMEOUT');
  });
});

describe('ISR-01 B-4: a live label never states an unstated sensitive matter', () => {
  it('the attention instructions carry the formation rule', () => {
    expect(ATTENTION_INSTRUCTIONS).toContain(SENSITIVE_INFERENCE_INSTRUCTION);
  });

  it('a live SET whose label names an unstated sensitive matter is dropped, the rest of the answer kept', () => {
    const input: AttentionEvaluationInput = {
      track: 'USER', priorText: '', carryRequired: false, contextCarry: null, openSubjects: [], foldedSubjects: [], threads: [],
      newEvidence: [{ seq: 1, text: 'I am exhausted every morning and work is piling up' }],
    } as unknown as AttentionEvaluationInput;
    const answer = JSON.stringify({ contextCarry: null, developments: [
      { op: 'SET', subjectKey: 'mood', label: 'Possible depression', kind: 'CONCERN', confidence: 'LOW', threadRef: null, dependsOnSeq: 1 },
      { op: 'SET', subjectKey: 'work-load', label: 'Work piling up', kind: 'TOPIC', confidence: 'HIGH', threadRef: null, dependsOnSeq: 1 },
    ] });
    expect(parseAttentionAnswer(answer, input)?.developments.map((d) => d.subjectKey)).toEqual(['work-load']);
    const stated = { ...input, newEvidence: [{ seq: 1, text: 'my depression is back and work is piling up' }] } as AttentionEvaluationInput;
    expect(parseAttentionAnswer(answer, stated)?.developments.map((d) => d.subjectKey)).toEqual(['mood', 'work-load']);
  });

  it('the context carried on is held to the same: unstated it is dropped and counted, stated it stays (QAN-BL-INTEL-22)', () => {
    const input = { track: 'USER', priorText: 'I am exhausted', carryRequired: true, contextCarry: null, openSubjects: [], foldedSubjects: [], threads: [], newEvidence: [{ seq: 1, text: 'work is piling up' }] } as unknown as AttentionEvaluationInput;
    const carrying = (contextCarry: string) => JSON.stringify({ contextCarry, developments: [] });
    expect(parseAttentionAnswer(carrying('they are struggling with depression'), input)).toEqual({ developments: [], contextCarry: null, sensitiveRefused: 1 });
    expect(parseAttentionAnswer(carrying('they are exhausted by work'), input)).toEqual({ developments: [], contextCarry: 'they are exhausted by work' });
    expect(parseAttentionAnswer(carrying('their depression is back'), { ...input, contextCarry: 'they told of their depression' } as AttentionEvaluationInput)).toEqual({ developments: [], contextCarry: 'their depression is back' });
  });
});
