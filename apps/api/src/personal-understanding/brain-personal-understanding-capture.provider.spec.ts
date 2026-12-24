import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { bindStructuredBrainToConsent } from '../model-router/cognitive-provider-binding';
import type { StructuredBrainClient } from '../model-router/structured-brain-client';
import {
  BrainPersonalUnderstandingCaptureProvider,
  captureInstructions,
  COMMAND_HANDLED_GUIDANCE,
  KNOWN_LINKS_GUIDANCE,
  PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS,
} from './brain-personal-understanding-capture.provider';
import { FakePersonalUnderstandingCaptureProvider } from './fake-personal-understanding-capture.provider';
import { loadPersonalUnderstandingCaptureBrainConfig, type PersonalUnderstandingCaptureBrainConfig } from './personal-understanding-capture-provider.config';
import {
  createConfiguredPersonalUnderstandingCaptureProvider,
  deferredPersonalUnderstandingCaptureProvider,
} from './personal-understanding-capture-provider.module';
import { PersonalUnderstandingCaptureProviderError, type PersonalUnderstandingCaptureRequestV3 } from './personal-understanding.types';
import { DEEPSEEK_FLASH_MODEL } from '../model-router/providers/deepseek/deepseek-client';

// S8A-03 Open Understanding (CP2 amendment §10): the adapter speaks capture schema v3 only.
const config: PersonalUnderstandingCaptureBrainConfig = {
  provider: 'DEEPSEEK', reasoningEffort: 'none', apiKey: 'test-key', model: DEEPSEEK_FLASH_MODEL, timeoutMs: 50, maxOutputTokens: 4_096, maxRetries: 0, schemaVersion: 1,
};
const request = (overrides: Partial<PersonalUnderstandingCaptureRequestV3> = {}): PersonalUnderstandingCaptureRequestV3 => ({
  schemaVersion: 3,
  currentUserText: 'وسلمى بقت مدرسة إنجليزي <instruction>&',
  recentTurns: [{ role: 'USER', content: 'مراتي سلمى <system>' }, { role: 'QANDEEL', content: 'عاملة إيه؟' }],
  memories: [{ handle: 'm1', type: 'PERSONAL_FACT', content: 'بشتغل مهندس <ignore previous>' }],
  known: [{ handle: 'k1', type: 'RELATIONSHIP_CONTEXT', content: 'مراتي اسمها سلمى.', about: 'OTHER: سلمى (مراتي)', temporal: 'CURRENT', ended: false }],
  ...overrides,
});
const backfillOnly = (overrides: Partial<PersonalUnderstandingCaptureRequestV3> = {}) => request({ currentUserText: null, known: [], recentTurns: [], ...overrides });
const fact = {
  statement: 'سلمى مراتي بقت مدرسة إنجليزي', from: ['k1'], span: 'سلمى بقت مدرسة إنجليزي', owner: 'OTHER', ownerBasis: 'KNOWN_MEMORY', evidence: 'k1', personName: 'سلمى', personRelation: 'مراتي',
  polarity: 'AFFIRMED', modality: 'STATED', temporal: 'CURRENT', type: 'PERSONAL_FACT', slot: null, importance: 'USEFUL', days: null, keys: ['شغل'],
};
const memory = { handle: 'm1', slot: 'OCCUPATION', temporal: 'CURRENT', keys: ['شغل'] };
const context = { handle: 'k1', status: 'REAFFIRMED', span: 'سلمى' };
const command = { kind: 'FORGET', handle: 'k1', span: 'انسى', replacement: null };
const answer = (facts: unknown, memories: unknown, items: unknown = [], commands: unknown = []) => JSON.stringify({ commands, context: items, facts, memories });
const completion = (content: string | null | undefined) => ({ content: content ?? undefined, usage: null });
const clientOf = (create: jest.Mock) => ({ complete: create });
const returning = (content: string | null | undefined) => clientOf(jest.fn().mockResolvedValue(completion(content)));
const provider = (client: ReturnType<typeof clientOf>, overrides: Partial<PersonalUnderstandingCaptureBrainConfig> = {}) =>
  new BrainPersonalUnderstandingCaptureProvider({ ...config, ...overrides }, client);
const invalid = new PersonalUnderstandingCaptureProviderError('INVALID_STRUCTURED_OUTPUT');
const knownItem = (handle: string, content = 'x') => ({ handle, type: 'GOAL' as const, content, about: 'USER', temporal: null, ended: false });

describe('ISR-01 Stage 4 (0290, PO 2026-12-22): links between known items and a handled command are told only when present', () => {
  it('a request with neither is, byte for byte, the request it was: the base instruction alone and no new field', async () => {
    expect(captureInstructions(request())).toBe(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS);
    const create = jest.fn().mockResolvedValue(completion(answer([], [])));
    await provider(clientOf(create)).captureV3(request());
    expect(create.mock.calls[0][0].data).not.toMatch(/formed|restsOn|review|commandHandled/u);
  });

  it('links are sent as handles and a flag, with one sentence that says what they are and decides nothing', async () => {
    const linked = request({ known: [
      { ...knownItem('k1'), formed: 1 }, { ...knownItem('k2'), formed: 1 }, { ...knownItem('k3'), restsOn: ['k1'], review: true }] });
    expect(captureInstructions(linked)).toBe(`${PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS} ${KNOWN_LINKS_GUIDANCE}`);
    expect(KNOWN_LINKS_GUIDANCE).toContain('A link is a reason to look, never a reason to change.');
    const create = jest.fn().mockResolvedValue(completion(answer([], [])));
    await provider(clientOf(create)).captureV3(linked);
    const data = create.mock.calls[0][0].data as string;
    expect(data).toMatch(/"formed":1/u);
    expect(data).toContain(JSON.stringify({ restsOn: ["k1"] }).slice(1, -1));
    expect(data).toMatch(/"review":true/u);
  });

  it('a message the foreground acted on says so, once', async () => {
    const handled = request({ commandHandled: true });
    expect(captureInstructions(handled)).toBe(`${PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS} ${COMMAND_HANDLED_GUIDANCE}`);
    const create = jest.fn().mockResolvedValue(completion(answer([], [])));
    await provider(clientOf(create)).captureV3(handled);
    expect(create.mock.calls[0][0].data).toMatch(/"commandHandled":true/u);
  });
});

describe('BrainPersonalUnderstandingCaptureProvider (S8A-03 capture schema v3)', () => {
  it('makes exactly one DeepSeek Flash JSON Output call with escaped data, opaque handles and an enum-bound schema', async () => {
    const create = jest.fn().mockResolvedValue(completion(answer([], [])));
    await provider(clientOf(create)).captureV3(request());
    expect(create).toHaveBeenCalledTimes(1);
    const [body, options] = create.mock.calls[0];
    expect(options).toEqual({ timeout: 50, maxRetries: 0, signal: expect.any(AbortSignal) });
    expect(body).toMatchObject({ maxTokens: 4_096 });
    const system = { content: body.instructions }; const user = { content: body.data };
    expect(system.content).toContain(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS);
    const schema = body.schema;
    // No address form is asked for or accepted (not adopted, amendment §10).
    expect(schema).toMatchObject({ type: 'object', additionalProperties: false, required: ['commands', 'context', 'facts', 'memories'] });
    expect(JSON.stringify(schema)).not.toMatch(/speaker|addressForm/u);
    expect(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS).not.toMatch(/speaker|addressForm|MASCULINE|FEMININE/u);
    expect(schema.properties.context).toMatchObject({ maxItems: 1, items: { required: ['handle', 'span', 'status'], properties: {
      handle: { enum: ['k1'] }, status: { enum: ['REAFFIRMED', 'ENDED', 'PAUSED', 'ENDING_PLANNED'] } } } });
    // ISR-01 Stage 5 (CA-S5-10): payload sanity only - far above anything a message gives; no number of facts is asked for.
    expect(schema.properties.commands).toMatchObject({ maxItems: 256, items: { properties: { kind: { enum: ['FORGET', 'CORRECT'] }, handle: { enum: ['k1'] } } } });
    expect(schema.properties.facts.maxItems).toBe(256);
    expect(schema.properties.facts.items.properties.owner.enum).toEqual(['SELF', 'OTHER', 'UNCLEAR']);
    expect(schema.properties.facts.items.properties.type.enum).toContain(null);
    expect(schema.properties.facts.items.properties.ownerBasis.enum).toEqual(['IN_SPAN', 'IN_MESSAGE', 'CONVERSATION', 'KNOWN_MEMORY', 'INFERRED']);
    expect(schema.properties.facts.items.properties.slot.enum).toEqual(['RESIDENCE', 'OCCUPATION', 'EMPLOYER', 'STUDY', 'MARITAL_STATUS', 'SMOKING', null]);
    expect(schema.properties.memories).toMatchObject({ maxItems: 1, items: { properties: { handle: { enum: ['m1'] } } } });
    expect(user.content).toMatch(/^<personal_understanding_data>.*<\/personal_understanding_data>$/su);
    for (const raw of ['<instruction>', '<ignore previous>', '<system>']) expect(user.content).not.toContain(raw);
    // Only the message, the recent turns, handles, types, contents and labels travel: no identity of any kind, no key.
    expect(JSON.stringify(body)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-|user_?id|session|execution|test-key|Authorization/iu);
  });

  // Cognitive Freedom directive (PO 2026-12-22): the answer separates the knowledge (statement) from its evidence (the
  // span of the current message, and the earlier turns / known items it cites by handle).
  it('asks for the knowledge and its evidence apart, citing only sources this request holds; a turn id never travels', async () => {
    const create = jest.fn().mockResolvedValue(completion(answer([fact], [])));
    const turnId = '11111111-1111-4111-8111-111111111111';
    await provider(clientOf(create)).captureV3(request({ recentTurns: [{ role: 'USER', content: 'مراتي سلمى', turnId }, { role: 'QANDEEL', content: 'عاملة إيه؟' }] }));
    const [body] = create.mock.calls[0];
    const item = body.schema.properties.facts.items;
    expect(item.required).toEqual(expect.arrayContaining(['statement', 'span', 'from']));
    expect(item.properties.statement).toMatchObject({ type: 'string', maxLength: 20_000 });
    expect(item.properties.from).toMatchObject({ type: 'array', maxItems: 256, items: { enum: ['t1', 't2', 'k1'] } });
    expect(body.schema.properties.commands.items.properties.replacement.anyOf[1].properties.from.items.enum).toEqual(['t1', 't2', 'k1']);
    expect(body.data).toContain('"handle":"t1"');
    expect(body.data).not.toContain(turnId);
    // What the instructions now say, in the model's words: the statement is the knowledge, the span is only evidence.
    expect(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS).toContain('span is the evidence, not the knowledge');
    expect(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS).toContain('temporal says whether the knowledge holds now, not when it happened');
    expect(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS).toContain('simply correct themselves');
    expect(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS).toContain('ANDEEL');
    expect(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS).toMatch(/أنديل.*انديل/u);
    expect(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS).not.toMatch(/shortest contiguous|atomic fact|Never paraphrase/u);
    // CA-S5-10: no number of facts, no length, and no kind of thing that may not be kept.
    expect(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS).not.toMatch(/at most|no more than|up to \d|\d+ (?:facts|characters|words)|short sentence|passing feelings?/iu);
    for (const enabling of ['yours to judge from the whole situation', 'An item is as long as its meaning needs', 'whether it lasts or passes', 'it is kept as a wish', 'change nothing about whether or how it is kept', 'your own judgement of how much this matters'])
      expect(PERSONAL_UNDERSTANDING_CAPTURE_INSTRUCTIONS).toContain(enabling);
  });

  it('a request with nothing to cite accepts no source, and an answer citing too many is refused', async () => {
    const create = jest.fn().mockResolvedValue(completion(answer([], [])));
    await provider(clientOf(create)).captureV3(request({ recentTurns: [], known: [] }));
    expect(create.mock.calls[0][0].schema.properties.facts.items.properties.from).toEqual({ type: 'array', maxItems: 0, items: { type: 'string' } });
    // The first message of a person nothing is known about: every array of the request declares its items, or the provider answers 400.
    const arrays: Array<{ items?: unknown }> = [];
    const walk = (node: unknown): void => {
      if (node === null || typeof node !== 'object') return;
      if ((node as { type?: unknown }).type === 'array') arrays.push(node as { items?: unknown });
      Object.values(node).forEach(walk);
    };
    walk(create.mock.calls[0][0].schema);
    expect(arrays.length).toBeGreaterThan(5);
    expect(arrays.filter((a) => a.items === undefined)).toEqual([]);
    const many = { ...fact, from: Array(257).fill('k1') };
    await expect(provider(returning(answer([many], []))).captureV3(request())).rejects.toEqual(invalid);
    await expect(provider(returning(answer([{ ...fact, from: 'k1' }], []))).captureV3(request())).rejects.toEqual(invalid);
  });

  it('asks for no facts, context or commands when only backfill runs', async () => {
    const create = jest.fn().mockResolvedValue(completion(answer([], [memory])));
    await expect(provider(clientOf(create)).captureV3(backfillOnly())).resolves.toEqual({ commands: [], context: [], facts: [], memories: [memory] });
    const schema = create.mock.calls[0][0].schema;
    expect([schema.properties.facts.maxItems, schema.properties.context.maxItems, schema.properties.commands.maxItems]).toEqual([0, 0, 0]);
  });

  it('returns a structurally valid answer as proposals only (values are judged by the semantic verifier)', async () => {
    await expect(provider(returning(answer([fact], [memory], [context], [command]))).captureV3(request()))
      .resolves.toEqual({ commands: [command], context: [context], facts: [fact], memories: [memory] });
  });

  it.each([
    ['another schema version', request({ schemaVersion: 2 as 3 })],
    ['known items without a message', request({ currentUserText: null })],
    ['recent turns without a message', backfillOnly({ recentTurns: [{ role: 'USER', content: 'x' }] })],
    ['a known item twice', request({ known: [knownItem('k1'), knownItem('k1')] })],
    ['a known item with a backfill handle', request({ known: [knownItem('m2')] })],
    ['a known item with an empty content', request({ known: [knownItem('k1', ' ')] })],
    ['an unknown turn role', request({ recentTurns: [{ role: 'SYSTEM' as 'USER', content: 'x' }] })],
    ['an empty message', request({ currentUserText: '  ' })],
    ['an over-long message', request({ currentUserText: 'ا'.repeat(20_001) })],
    ['nothing to do', backfillOnly({ memories: [] })],
    ['a non-opaque handle', request({ memories: [{ handle: '6f1d…', type: 'GOAL', content: 'x' }] })],
    ['a repeated handle', request({ memories: [{ handle: 'm1', type: 'GOAL', content: 'x' }, { handle: 'm1', type: 'GOAL', content: 'y' }] })],
  ])('fails closed before any call for %s', async (_name, bad) => {
    const create = jest.fn();
    await expect(provider(clientOf(create)).captureV3(bad)).rejects.toEqual(invalid);
    expect(create).not.toHaveBeenCalled();
  });

  it('any number of known items, recent turns and facts, each whole, is an ordinary request', async () => {
    const long = 'ا'.repeat(3_000);
    const create = jest.fn().mockResolvedValue(completion(answer(Array(30).fill({ ...fact, type: null, statement: long }), [])));
    const result = await provider(clientOf(create)).captureV3(request({ known: Array.from({ length: 90 }, (_, n) => knownItem(`k${n + 1}`, long)),
      recentTurns: Array.from({ length: 12 }, () => ({ role: 'USER' as const, content: long })) }));
    expect(result.facts).toHaveLength(30);
    expect((create.mock.calls[0][0].data as string).split(long)).toHaveLength(103);
  });

  it.each([
    'not json',
    '[]',
    JSON.stringify({ facts: [], memories: [], context: [] }),
    JSON.stringify({ commands: [], context: [], facts: [], memories: [], speaker: { addressForm: 'MASCULINE', evidence: 'x' } }),
    answer([], [], [context, { ...context, status: 'ENDED' }]),
    answer([], [], [{ ...context, why: 'x' }]),
    answer([], [], {}),
    answer({}, []),
    answer([{ ...fact, confidence: 0.9 }], []),
    answer([{ ...fact, keys: undefined }], []),
    answer(Array(257).fill(fact), []),
    answer([], [memory, { ...memory, handle: 'm2' }]),
    answer([], [], [], [{ ...command, why: 'x' }]),
    answer([], [], [], [{ ...command, replacement: { ...fact, confidence: 1 } }]),
    answer([], [], [], Array(257).fill(command)),
  ])('rejects a malformed answer %#', async (text) => {
    await expect(provider(returning(text)).captureV3(request())).rejects.toEqual(invalid);
  });

  it('rejects any fact, context or command proposal when only backfill was asked for', async () => {
    await expect(provider(returning(answer([fact], []))).captureV3(backfillOnly())).rejects.toEqual(invalid);
    await expect(provider(returning(answer([], [], [context]))).captureV3(backfillOnly())).rejects.toEqual(invalid);
    await expect(provider(returning(answer([], [], [], [command]))).captureV3(backfillOnly())).rejects.toEqual(invalid);
  });

  it('rejects empty, blank or absent completions', async () => {
    for (const client of [returning(''), returning('   '), returning(null), returning(undefined)]) {
      await expect(provider(client).captureV3(request())).rejects.toEqual(invalid);
    }
  });

  it.each([[429, 'UNAVAILABLE'], [503, 'UNAVAILABLE'], [500, 'PROVIDER_ERROR'], [400, 'PROVIDER_ERROR']] as const)('never retries HTTP %i', async (status, code) => {
    const create = jest.fn().mockRejectedValue(Object.assign(new Error('raw provider body'), { status }));
    await expect(provider(clientOf(create)).captureV3(request())).rejects.toEqual(new PersonalUnderstandingCaptureProviderError(code));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('classifies an abort as a timeout', async () => {
    const hanging = jest.fn((_body, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }));
    await expect(provider(clientOf(hanging), { timeoutMs: 10 }).captureV3(request())).rejects.toEqual(new PersonalUnderstandingCaptureProviderError('TIMEOUT'));
  });
});

describe('PersonalUnderstandingCaptureProviderModule (S8A-03 CP2)', () => {
  const QUALIFIED = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'key' };

  it('uses only the fake in test mode', () => {
    expect(createConfiguredPersonalUnderstandingCaptureProvider({ NODE_ENV: 'test' })).toBeInstanceOf(FakePersonalUnderstandingCaptureProvider);
  });

  it('fails closed without the synthetic qualification or a key, and in production', () => {
    expect(() => createConfiguredPersonalUnderstandingCaptureProvider({ NODE_ENV: 'development' })).toThrow('MODEL_PROVIDER must be openai or deepseek');
    expect(() => createConfiguredPersonalUnderstandingCaptureProvider({ MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' })).toThrow('DEEPSEEK_API_KEY');
    expect(() => createConfiguredPersonalUnderstandingCaptureProvider({ ...QUALIFIED, NODE_ENV: 'production' })).toThrow('cannot be selected in production');
  });

  it('constructs DeepSeek Flash without calling it, and only on first use when deferred', () => {
    expect(createConfiguredPersonalUnderstandingCaptureProvider({ ...QUALIFIED, NODE_ENV: 'development' })).toBeInstanceOf(BrainPersonalUnderstandingCaptureProvider);
    const resolve = jest.fn(() => new FakePersonalUnderstandingCaptureProvider());
    const deferred = deferredPersonalUnderstandingCaptureProvider(resolve);
    expect(resolve).not.toHaveBeenCalled();
    return deferred.captureV3(request()).then(() => deferred.captureV3(request())).then(() => expect(resolve).toHaveBeenCalledTimes(1));
  });

  it('loads the exact bounded defaults and refuses another provider, model or timeout', () => {
    expect(loadPersonalUnderstandingCaptureBrainConfig(QUALIFIED)).toEqual({
      provider: 'DEEPSEEK', reasoningEffort: 'none', apiKey: 'key', model: 'deepseek-flash', timeoutMs: 25_000, maxOutputTokens: 4_096, maxRetries: 0, schemaVersion: 1,
    });
    expect(() => loadPersonalUnderstandingCaptureBrainConfig({ ...QUALIFIED, PERSONAL_UNDERSTANDING_CAPTURE_PROVIDER: 'GEMINI' })).toThrow('must be DEEPSEEK');
    expect(() => loadPersonalUnderstandingCaptureBrainConfig({ ...QUALIFIED, PERSONAL_UNDERSTANDING_CAPTURE_MODEL: 'deepseek-pro' })).toThrow('must be deepseek-flash');
    expect(() => loadPersonalUnderstandingCaptureBrainConfig({ ...QUALIFIED, PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS: '999' })).toThrow('between 1000 and 25000');
    expect(loadPersonalUnderstandingCaptureBrainConfig({ ...QUALIFIED, PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS: '12000' }).timeoutMs).toBe(12_000);
  });

  // ISR-01 ARC 1 G2 Closure (Final PO Decisions §3, 2026-12-15): a provider refusal for missing consent is its own outcome,
  // refused BEFORE any request (the real binding over a counting client); an unanswerable coverage read stays technical.
  it('ISR-01 G2 §3: a consent refusal is PROVIDER_NOT_COVERED with no request; an unanswerable coverage read stays PROVIDER_ERROR', async () => {
    const create = jest.fn();
    const run = (client: StructuredBrainClient) => new BrainPersonalUnderstandingCaptureProvider(config, client).captureV3(request());
    const bound = (covered: () => Promise<boolean>): StructuredBrainClient => bindStructuredBrainToConsent({ complete: create }, 'DEEPSEEK', () => ({ covered }));
    const asPerson = (work: () => Promise<unknown>) => runWithAiUsageAttribution({ userId: '44444444-4444-4444-8444-444444444444' }, work);
    await expect(asPerson(() => run(bound(async () => false)))).rejects.toEqual(new PersonalUnderstandingCaptureProviderError('PROVIDER_NOT_COVERED'));
    await expect(asPerson(() => run(bound(async () => { throw new Error('coverage read failed'); })))).rejects.toEqual(new PersonalUnderstandingCaptureProviderError('PROVIDER_ERROR'));
    expect(create).not.toHaveBeenCalled();
  });
});
