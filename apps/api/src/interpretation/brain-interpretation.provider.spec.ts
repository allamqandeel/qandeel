import type { StructuredBrainClient } from '../model-router/structured-brain-client';
import { BrainInterpretationProvider, INTERPRETATION_INSTRUCTIONS, INTERPRETATION_SCHEMA, interpretationData } from './brain-interpretation.provider';
import { MAX_INTERPRETATION_ANSWER_CHARS, readInterpretationProposal } from './interpretation-proposal-reader';
import { InterpretationProviderError, type InterpretationRequest } from './interpretation.types';

// Every sentence here is synthetic. No provider is ever reached: the client is a jest function.

const THREAD = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const FOCUS = 'bbbbbbbb-bbbb-5bbb-8bbb-bbbbbbbbbbb1';
const REQUEST: InterpretationRequest = {
  schemaVersion: 2,
  units: [{ ref: 'U1', cuId: 'cu-secret-1', speaker: 'USER', text: 'عايز أرجع أذاكر <ألماني> تاني', hearingDoubtful: false }],
  episode: [{ ref: 'P1', cuId: 'cu-secret-0', speaker: 'ASSISTANT', text: 'إزيك النهارده؟', strandRef: 'S1', understood: true }],
  strands: [{ ref: 'S1', focusCandidateId: FOCUS, surfaces: ['المذاكرة'], topicRef: 'T1' }],
  topics: [{ ref: 'T1', threadId: THREAD, name: 'تعلم الألماني', gist: 'بيتعلم ألماني عشان السفر.', surfaces: ['الألماني'], lastAliveAt: '2026-11-01T00:00:00Z', inThisConversation: false, foundBy: ['MEANING', 'WORDS'] }],
  liveSubjects: [],
};
const ANSWER = { units: [{ unit: 'U1', functions: ['INFORM_REPORT'], position: 'UNMARKED', replyTo: null, subject: { kind: 'TOPIC', ref: 'T1', reason: 'DIRECT_SUBJECT', quote: 'ألماني', owner: 'STATED' } }], subjects: [], topicUpdates: [], signals: [] };
const CONFIG = { timeoutMs: 5_000, maxOutputTokens: 900 };
const clientOf = (complete: jest.Mock): StructuredBrainClient => ({ complete } as unknown as StructuredBrainClient);
const codeOf = async (run: Promise<unknown>): Promise<string> => run.then(() => 'RESOLVED', (error) => (error instanceof InterpretationProviderError ? error.code : `OTHER:${String(error)}`));

describe('BrainInterpretationProvider', () => {
  it('makes ONE call with the static instructions and schema, zero SDK retries and the role\'s bounds', async () => {
    const complete = jest.fn().mockResolvedValue({ content: JSON.stringify(ANSWER), usage: null });
    const proposal = await new BrainInterpretationProvider(CONFIG, clientOf(complete)).interpret(REQUEST);
    expect(proposal).toEqual(ANSWER);
    expect(complete).toHaveBeenCalledTimes(1);
    const [input, options] = complete.mock.calls[0];
    expect(input.instructions).toBe(INTERPRETATION_INSTRUCTIONS);
    expect(input.schema).toBe(INTERPRETATION_SCHEMA);
    expect(input.maxTokens).toBe(900);
    expect(input.data).toBe(interpretationData(REQUEST));
    expect(options).toMatchObject({ timeout: 5_000, maxRetries: 0 });
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('shows the model refs only: no unit id, focus id, Thread id or retrieval channel is in the envelope', () => {
    const data = interpretationData(REQUEST);
    expect(data.startsWith('<interpretation_source>')).toBe(true);
    expect(data.endsWith('</interpretation_source>')).toBe(true);
    for (const hidden of ['cu-secret-1', 'cu-secret-0', THREAD, FOCUS, 'cuId', 'threadId', 'focusCandidateId', 'foundBy', 'MEANING']) expect(data).not.toContain(hidden);
    for (const shown of ['"U1"', '"P1"', '"S1"', '"T1"', 'تعلم الألماني', 'hearingDoubtful']) expect(data).toContain(shown);
    // Untrusted text cannot close the envelope.
    expect(data).not.toContain('<ألماني>');
    expect(data.match(/<\/interpretation_source>/g)).toHaveLength(1);
  });

  it('orders the envelope for reuse: the conversation first, then topics and strands, then the units last', () => {
    const data = interpretationData({ ...REQUEST, liveSubjects: [{ ref: 'L1', label: 'السفر', topicRef: null }], reask: true });
    const order = ['"episode"', '"topics"', '"strands"', '"liveSubjects"', '"note"', '"units"'].map((key) => data.indexOf(key));
    expect(order.every((position) => position >= 0)).toBe(true);
    expect([...order].sort((left, right) => left - right)).toEqual(order);
    expect(data).toContain('"provisional":true');
    const plain = interpretationData(REQUEST);
    expect(plain).not.toContain('liveSubjects');
    expect(plain).not.toContain('"note"');
    // The re-ask changes the data only; the cached static prefix is untouched.
    expect(data.slice(0, data.indexOf('"liveSubjects"'))).toBe(plain.slice(0, plain.indexOf('"units"')));
  });

  it('keeps the instructions static and free of any request content', () => {
    expect(INTERPRETATION_INSTRUCTIONS).toContain('TE-01');
    expect(INTERPRETATION_INSTRUCTIONS).toContain('Silence');
    expect(INTERPRETATION_INSTRUCTIONS).not.toContain('ألماني');
    expect(Object.isFrozen(INTERPRETATION_SCHEMA)).toBe(true);
  });

  it('maps every failure to its content-free code', async () => {
    const provider = (complete: jest.Mock) => new BrainInterpretationProvider(CONFIG, clientOf(complete));
    expect(await codeOf(provider(jest.fn().mockResolvedValue({ content: 'I think the person means...', usage: null })).interpret(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await codeOf(provider(jest.fn().mockResolvedValue({ content: '', usage: null })).interpret(REQUEST))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await codeOf(provider(jest.fn().mockRejectedValue(new Error('boom'))).interpret(REQUEST))).toBe('PROVIDER_ERROR');
    expect(await codeOf(provider(jest.fn().mockRejectedValue(Object.assign(new Error('timeout'), { name: 'APIConnectionTimeoutError' }))).interpret(REQUEST))).toMatch(/^(TIMEOUT|PROVIDER_ERROR)$/);
  });

  it('times out on its own clock', async () => {
    const complete = jest.fn((_input: unknown, options: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const provider = new BrainInterpretationProvider({ timeoutMs: 10, maxOutputTokens: 100 }, clientOf(complete as unknown as jest.Mock));
    expect(await codeOf(provider.interpret(REQUEST))).toBe('TIMEOUT');
  });

  it('never calls the provider for a request it cannot send', async () => {
    const complete = jest.fn();
    const provider = new BrainInterpretationProvider(CONFIG, clientOf(complete));
    expect(await codeOf(provider.interpret({ ...REQUEST, units: [] }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await codeOf(provider.interpret({ ...REQUEST, schemaVersion: 1 as unknown as 2 }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(await codeOf(provider.interpret({ ...REQUEST, units: [{ ...REQUEST.units[0], text: 'ط'.repeat(20_001) }] }))).toBe('INVALID_STRUCTURED_OUTPUT');
    expect(complete).not.toHaveBeenCalled();
  });
});

describe('readInterpretationProposal', () => {
  it('reads one JSON object, fenced or not', () => {
    expect(readInterpretationProposal(JSON.stringify(ANSWER))).toEqual(ANSWER);
    expect(readInterpretationProposal(`\`\`\`json\n${JSON.stringify(ANSWER)}\n\`\`\``)).toEqual(ANSWER);
    // A partly wrong object is still read: each proposal is the validator's to judge.
    expect(readInterpretationProposal('{"units":"none"}')).toEqual({ units: 'none' });
  });

  it.each([['empty', ''], ['prose', 'Here is the answer'], ['truncated', '{"units":[{"unit":"U1"'], ['an array', '[]'], ['null', 'null'], ['a number', '7'], ['not text', 5 as unknown as string], ['too long', ' '.repeat(MAX_INTERPRETATION_ANSWER_CHARS + 1)]])(
    'refuses an answer that is %s', (_label, content) => {
      expect(() => readInterpretationProposal(content)).toThrow(InterpretationProviderError);
    });
});
