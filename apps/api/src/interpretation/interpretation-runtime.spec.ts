import type { CognitiveDecision } from '../cognition/cognition.types';
import type { InterpretationBinding } from './interpretation-binding';
import {
  InterpretationRuntime,
  type InterpretationContextInput,
  type InterpretationGate,
  type InterpretationRetrieval,
  type InterpretedItem,
} from './interpretation-runtime';
import type { InterpretationKnowledge } from './interpretation-shadow';
import { InterpretationProviderError, type InterpretationProposal, type InterpretationRequest } from './interpretation.types';

// Every sentence here is synthetic. The rpc, the gate, the retrieval and the provider are fakes; nothing leaves the process.

const USER = 'user-1';
const SESSION = 'session-1';
const TURN = 'turn-1';
const T_NEW = 'thread-new';
const T_OLD = 'thread-old';
const T_OTHER = 'thread-other';

type RpcHandler = (body: Record<string, unknown>) => unknown;
function fakeRpc(handlers: Record<string, RpcHandler> = {}) {
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  const rpc = jest.fn(async (name: string, body: Record<string, unknown>) => {
    calls.push({ name, body: JSON.parse(JSON.stringify(body)) as Record<string, unknown> });
    const handler = handlers[name];
    if (handler === undefined) return [];
    return handler(body);
  });
  return { api: { rpc } as unknown as ConstructorParameters<typeof InterpretationRuntime>[0], calls, named: (name: string) => calls.filter((call) => call.name === name) };
}
function fakeGate(overrides: Partial<Record<keyof InterpretationGate, jest.Mock>> = {}) {
  return {
    mode: jest.fn().mockResolvedValue('ACTIVE'),
    recordDecision: jest.fn().mockResolvedValue('decision-1'),
    recordFailure: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}
const ANSWER: InterpretationProposal = {
  units: [{ unit: 'U1', functions: ['INFORM_REPORT'], position: 'UNMARKED', replyTo: null, subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'STATED' } }],
  subjects: [], topicUpdates: [], signals: [],
};
function fakeBinding(answers: readonly (InterpretationProposal | Error | unknown)[]) {
  const requests: InterpretationRequest[] = [];
  let next = 0;
  const interpret = jest.fn(async (request: InterpretationRequest) => {
    requests.push(request);
    const answer = answers[Math.min(next, answers.length - 1)];
    next += 1;
    if (answer instanceof Error) throw answer;
    return answer as InterpretationProposal;
  });
  const binding: InterpretationBinding = { provider: { interpret }, providerName: 'FAKE', providerModel: 'fake-model', promptVersion: 'isr-01-interpretation-v1', reasoningEffort: 'medium' };
  const factory = jest.fn(() => binding);
  return { binding, factory, interpret, requests };
}
const INPUT: InterpretationContextInput = {
  userId: USER, sessionId: SESSION, sourceTurnId: TURN,
  sequence: [
    { cuId: 'cu-1', sourceTurnId: TURN, sourceRole: 'USER', committedText: 'النهارده اتمشيت على النيل', ordinalWithinTurn: 0 },
    { cuId: 'cu-2', sourceTurnId: 'turn-2', sourceRole: 'ASSISTANT', committedText: 'حلو قوي', ordinalWithinTurn: 0 },
  ],
  priorContext: { priorCus: [], referenceHandles: [], focusCandidates: [], currentFocusCandidateId: null },
  focusAttentionHistory: [], focusThreadBindings: [],
};
const row = (thread_id: string, rest: Record<string, unknown> = {}) => ({ thread_id, name_text: null, gist: null, last_alive_at: null, in_session: false, head_revision_id: null, ...rest });
const runtime = (rpc: ReturnType<typeof fakeRpc>, binding = fakeBinding([ANSWER]), gate = fakeGate(), retrieval: InterpretationRetrieval | null = null, budget = 40) =>
  new InterpretationRuntime(rpc.api, gate as unknown as InterpretationGate, retrieval, binding.factory, budget);

describe('InterpretationRuntime.mode', () => {
  it('asks the gate for the INTERPRETATION responsibility', async () => {
    const gate = fakeGate({ mode: jest.fn().mockResolvedValue('SHADOW') });
    expect(await runtime(fakeRpc(), fakeBinding([ANSWER]), gate).mode(USER)).toBe('SHADOW');
    expect(gate.mode).toHaveBeenCalledWith(USER, 'INTERPRETATION');
  });
});

describe('InterpretationRuntime.worldTopics', () => {
  const ROWS = [
    row('w-old', { last_alive_at: '2026-10-01T00:00:00Z' }),
    row('s-1', { in_session: true, name_text: 'النقل', head_revision_id: 'head-s1' }),
    row('w-found-old', { last_alive_at: '2026-09-01T00:00:00Z', gist: 'جملة.' }),
    row('w-new', { last_alive_at: '2026-12-01T00:00:00Z' }),
    row('w-found-new', { last_alive_at: '2026-11-01T00:00:00Z' }),
    row('w-never'),
  ];
  const retrieval = (search: jest.Mock): InterpretationRetrieval => ({ search });
  const FOUND = { state: 'OK', candidates: [
    { kind: 'TOPIC_NAME_GIST', itemId: 'w-found-old', stages: ['WORDS', 'RERANK'] },
    { kind: 'TOPIC_NAME_GIST', itemId: 'w-found-new', stages: ['MEANING'] },
    { kind: 'TOPIC_NAME_GIST', itemId: 'w-found-new', stages: ['STRUCTURE', 'MEANING'] },
    { kind: 'CLAIM', itemId: 'w-old', stages: ['WORDS'] },
  ] };

  it('shows every topic of the conversation, then what retrieval found, then the most recently alive', async () => {
    const rpc = fakeRpc({ server_read_interpretation_topics_v1: () => ROWS });
    const search = jest.fn().mockResolvedValue(FOUND);
    const { topics, heads } = await runtime(rpc, undefined, undefined, retrieval(search)).worldTopics({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, text: 'النيل' });
    expect(topics.map((topic) => [topic.threadId, topic.foundBy])).toEqual([
      ['s-1', []],
      ['w-found-new', ['MEANING', 'STRUCTURE']],
      ['w-found-old', ['WORDS']],
      ['w-new', ['TIME']],
      ['w-old', ['TIME']],
      ['w-never', ['TIME']],
    ]);
    expect(topics[0]).toEqual({ threadId: 's-1', name: 'النقل', gist: null, lastAliveAt: null, inSession: true, foundBy: [] });
    expect(heads.get('s-1')).toBe('head-s1');
    expect(heads.get('w-new')).toBeNull();
    expect(rpc.calls).toEqual([{ name: 'server_read_interpretation_topics_v1', body: { p_user_id: USER, p_session_id: SESSION } }]);
    expect(search).toHaveBeenCalledWith({ userId: USER, turnId: TURN, responsibility: 'INTERPRETATION', text: 'النيل', limit: 32, kinds: ['TOPIC_NAME_GIST'], anchorSessionId: SESSION });
  });

  it('applies the work bound to the wider world only: the conversation\'s own topics are always all shown', async () => {
    const rpc = fakeRpc({ server_read_interpretation_topics_v1: () => ROWS });
    const bounded = await runtime(rpc, undefined, undefined, retrieval(jest.fn().mockResolvedValue(FOUND)), 3).worldTopics({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, text: 'النيل' });
    expect(bounded.topics.map((topic) => topic.threadId)).toEqual(['s-1', 'w-found-new', 'w-found-old', 'w-new']);
    // The heads of every topic read are kept, shown or not.
    expect(bounded.heads.size).toBe(ROWS.length);
    const none = await runtime(rpc, undefined, undefined, null, 0).worldTopics({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, text: 'النيل' });
    expect(none.topics.map((topic) => topic.threadId)).toEqual(['s-1']);
  });

  it('tolerates a retrieval failure: the recently alive topics are still shown', async () => {
    const rpc = fakeRpc({ server_read_interpretation_topics_v1: () => ROWS });
    const { topics } = await runtime(rpc, undefined, undefined, retrieval(jest.fn().mockRejectedValue(new Error('down')))).worldTopics({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, text: 'النيل' });
    expect(topics.map((topic) => topic.threadId)).toEqual(['s-1', 'w-new', 'w-found-new', 'w-old', 'w-found-old', 'w-never']);
    expect(topics.slice(1).every((topic) => topic.foundBy.join() === 'TIME')).toBe(true);
  });

  it('does not search for an item with no words of the person, or when there is no wider world to search', async () => {
    const search = jest.fn().mockResolvedValue(FOUND);
    await runtime(fakeRpc({ server_read_interpretation_topics_v1: () => ROWS }), undefined, undefined, retrieval(search)).worldTopics({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, text: '  ' });
    await runtime(fakeRpc({ server_read_interpretation_topics_v1: () => [ROWS[1]] }), undefined, undefined, retrieval(search)).worldTopics({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, text: 'النيل' });
    expect(search).not.toHaveBeenCalled();
  });

  it('shows nothing of the world when the topic read does not land or answers something else', async () => {
    const failing = fakeRpc({ server_read_interpretation_topics_v1: () => { throw new Error('PT409'); } });
    expect(await runtime(failing).worldTopics({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, text: 'النيل' })).toEqual({ topics: [], heads: new Map(), cosineByThread: new Map() });
    const odd = fakeRpc({ server_read_interpretation_topics_v1: () => null });
    expect((await runtime(odd).worldTopics({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, text: 'النيل' })).topics).toEqual([]);
  });
});

describe('InterpretationRuntime.worldTopics: nearness by meaning for the duplicate guard (v6)', () => {
  const SHA = 'a'.repeat(64);
  const vectors = () => [
    { thread_id: 's-1', content_sha256: SHA, vector_state: 'CURRENT', embedding: [1, 0], vector_known: true },
    { thread_id: 'w-1', content_sha256: SHA, vector_state: 'CURRENT', embedding: [0, 1], vector_known: true },
    { thread_id: 'w-2', content_sha256: SHA, vector_state: 'STALE', embedding: [1, 0], vector_known: true },
  ];
  const ROWS = [row('s-1', { in_session: true }), row('w-1'), row('w-2')];
  const QUERY = { state: 'QUERIED', query: { embedding: [1, 0], model: 'embed-model', dimensions: 2 } };
  const read = (search: jest.Mock, queryFor: jest.Mock, vectorRead: RpcHandler = () => vectors()) => {
    const rpc = fakeRpc({ server_read_interpretation_topics_v1: () => ROWS, server_read_stewardship_topic_vectors_v1: vectorRead });
    return { rpc, go: () => runtime(rpc, undefined, undefined, { search, queryFor }).worldTopics({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, text: 'النيل' }) };
  };

  it('reads the shown topics\' vectors once and gives the cosine with the turn\'s query vector the search already computed', async () => {
    const queryFor = jest.fn().mockResolvedValue(QUERY);
    const { rpc, go } = read(jest.fn().mockResolvedValue({ state: 'ANSWERED', query: 'QUERIED', candidates: [] }), queryFor);
    const { cosineByThread } = await go();
    expect(cosineByThread).toEqual(new Map([['s-1', 1], ['w-1', 0]]));
    expect(queryFor).toHaveBeenCalledWith(USER, TURN, 'النيل');
    expect(rpc.named('server_read_stewardship_topic_vectors_v1')).toEqual([{ name: 'server_read_stewardship_topic_vectors_v1',
      body: { p_user_id: USER, p_thread_ids: ['s-1', 'w-1', 'w-2'], p_embedding_model: 'embed-model', p_dimensions: 2 } }]);
  });

  it('asks for no query vector and reads no vector unless the search answered with the query vector (no new embedding)', async () => {
    for (const query of ['NO_EMBEDDER', 'UNAVAILABLE', undefined]) {
      const queryFor = jest.fn().mockResolvedValue(QUERY);
      const { rpc, go } = read(jest.fn().mockResolvedValue({ state: 'ANSWERED', query, candidates: [] }), queryFor);
      expect((await go()).cosineByThread).toEqual(new Map());
      expect(queryFor).not.toHaveBeenCalled();
      expect(rpc.named('server_read_stewardship_topic_vectors_v1')).toEqual([]);
    }
  });

  it('is fail-soft: a vector read or a query that does not land leaves the guard its words and the conversation', async () => {
    const answered = () => jest.fn().mockResolvedValue({ state: 'ANSWERED', query: 'QUERIED', candidates: [] });
    expect((await read(answered(), jest.fn().mockResolvedValue(QUERY), () => { throw new Error('PT403'); }).go()).cosineByThread).toEqual(new Map());
    expect((await read(answered(), jest.fn().mockResolvedValue(QUERY), () => null).go()).cosineByThread).toEqual(new Map());
    expect((await read(answered(), jest.fn().mockRejectedValue(new Error('down'))).go()).cosineByThread).toEqual(new Map());
    expect((await read(answered(), jest.fn().mockResolvedValue({ state: 'FAILED' })).go()).cosineByThread).toEqual(new Map());
  });
});

describe('InterpretationRuntime.interpret', () => {
  it('makes ONE call, builds the binding once on first need, and returns the validated item with the heads', async () => {
    const rpc = fakeRpc({ server_read_interpretation_topics_v1: () => [row(T_OLD, { head_revision_id: 'head-old' })] });
    const binding = fakeBinding([ANSWER]);
    const subject = runtime(rpc, binding);
    expect(binding.factory).not.toHaveBeenCalled();
    const item = await subject.interpret(INPUT);
    await subject.interpret(INPUT);
    expect(binding.factory).toHaveBeenCalledTimes(1);
    expect(binding.interpret).toHaveBeenCalledTimes(2);
    expect(item.reasked).toBe(false);
    expect(item.validated.outcome).toBe('VALID');
    expect(item.binding).toBe(binding.binding);
    expect(item.request.units.map((unit) => unit.cuId)).toEqual(['cu-1', 'cu-2']);
    expect(item.request.topics.map((topic) => topic.threadId)).toEqual([T_OLD]);
    expect(item.headRevisionIds.get(T_OLD)).toBe('head-old');
    expect(typeof item.durationMs).toBe('number');
  });

  it('reads live hints only for a call half, bounded by that numbered turn', async () => {
    const rpc = fakeRpc({ server_read_call_attention_hints_v1: () => [{ label: 'الكورنيش', thread_ref: null }, { label: '', thread_ref: null }, { label: 5, thread_ref: null }] });
    await runtime(rpc).interpret(INPUT);
    expect(rpc.named('server_read_call_attention_hints_v1')).toEqual([]);
    const item = await runtime(rpc).interpret({ ...INPUT, callHalf: { callId: 'call-1', callTurnIndex: 4, half: 'USER' } });
    expect(rpc.named('server_read_call_attention_hints_v1').map((call) => call.body)).toEqual([{ p_user_id: USER, p_call_id: 'call-1', p_call_turn_index: 4, p_half: 'USER' }]);
    expect(item.request.liveSubjects).toEqual([{ ref: 'L1', label: 'الكورنيش', topicRef: null }]);
  });

  it('interprets without hints when the hint read does not land', async () => {
    const rpc = fakeRpc({ server_read_call_attention_hints_v1: () => { throw new Error('down'); } });
    const item = await runtime(rpc).interpret({ ...INPUT, callHalf: { callId: 'call-1', callTurnIndex: 1, half: 'ASSISTANT' } });
    expect(item.request.liveSubjects).toEqual([]);
  });

  describe('9.2: hearing at interpretation time', () => {
    const SPANS = [{ cuId: 'cu-1', turnId: TURN, spanStart: 0, spanEnd: 24 }, { cuId: 'cu-2', turnId: 'turn-2', spanStart: 0, spanEnd: 7 }];
    const NEW_TOPIC: InterpretationProposal = {
      units: [{ unit: 'U1', functions: ['INFORM_REPORT'], position: 'INITIATING', replyTo: null, subject: { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote: 'اتمشيت على النيل', owner: 'STATED' } },
        { unit: 'U2', functions: ['ACKNOWLEDGE'], position: 'RESPONSIVE', replyTo: 'U1', subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'PROPOSED' } }],
      subjects: [{ ref: 'N1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: ['U1'], selectionQuote: 'اتمشيت على النيل', name: 'المشي على النيل', gist: 'اتمشى على النيل.', related: [] }],
      topicUpdates: [], signals: [],
    };

    it('previews the hearing of the PERSON units before interpreting, by their spans, and marks the doubtful ones in the request', async () => {
      const rpc = fakeRpc({ server_preview_unit_hearing_v1: () => [{ ref: 'U1', doubtful: true, source_modality: 'LIVE_CALL_SPEECH' }] });
      const binding = fakeBinding([ANSWER]);
      const item = await runtime(rpc, binding).interpret({ ...INPUT, unitSpans: SPANS });
      // Only the person's unit is offered (ANDEEL's unit was not heard), with exactly the decreed payload. The ref is a
      // short label of this request (0272 admits [A-Za-z0-9_.:-]{1,32}: a unit id would be refused), mapped back to the unit.
      expect(rpc.named('server_preview_unit_hearing_v1').map((call) => call.body)).toEqual([{ p_user_id: USER, p_units: [{ ref: 'U1', turnId: TURN, spanStart: 0, spanEnd: 24 }] }]);
      for (const unit of (rpc.named('server_preview_unit_hearing_v1')[0].body.p_units as { ref: string }[])) expect(unit.ref).toMatch(/^[A-Za-z0-9_.:-]{1,32}$/u);
      // The preview is read BEFORE the model is asked: the request the model saw already carries the mark.
      expect(binding.requests[0].units.map((unit) => [unit.cuId, unit.hearingDoubtful])).toEqual([['cu-1', true], ['cu-2', false]]);
      expect(item.request.units[0].hearingDoubtful).toBe(true);
    });

    it('the validator then really uses it: a doubtfully heard unit ALONE establishes and states nothing; clearly heard, the same answer does', async () => {
      const heard = await runtime(fakeRpc(), fakeBinding([NEW_TOPIC])).interpret({ ...INPUT, unitSpans: SPANS });
      expect(heard.validated.subjects[0]).toMatchObject({ establish: true, name: 'المشي على النيل' });
      expect(heard.validated.rejections).toEqual([]);
      const doubted = await runtime(fakeRpc({ server_preview_unit_hearing_v1: () => [{ ref: 'U1', doubtful: true, source_modality: 'VOICE_NOTE' }] }), fakeBinding([NEW_TOPIC])).interpret({ ...INPUT, unitSpans: SPANS });
      expect(doubted.validated.rejections.map((rejection) => rejection.code)).toEqual(['SUBJECT_RESTS_ON_UNCERTAIN_HEARING']);
      expect(doubted.validated.subjects.every((subject) => !subject.establish && subject.name === null && subject.gist === null)).toBe(true);
      // The unit keeps its reading (where the talk belongs); only the statement and the establishment are withheld.
      expect(doubted.validated.units[0]).toMatchObject({ cuId: 'cu-1', subject: { kind: 'NEW' } });
    });

    it('asks nothing without spans, ignores rows it cannot read or that name another unit, and a failed read means NOT doubtful - nothing is thrown', async () => {
      const none = fakeRpc();
      await runtime(none).interpret(INPUT);
      await runtime(none).interpret({ ...INPUT, unitSpans: [SPANS[1]] });
      expect(none.named('server_preview_unit_hearing_v1')).toEqual([]);
      for (const answer of [() => { throw new Error('down'); }, () => 'nope', () => [null, { ref: 'U9', doubtful: true }, { ref: 'cu-1', doubtful: true }, { ref: 'U1', doubtful: 'yes' }, { ref: 'U1', doubtful: false }]]) {
        const item = await runtime(fakeRpc({ server_preview_unit_hearing_v1: answer })).interpret({ ...INPUT, unitSpans: SPANS });
        expect(item.request.units.every((unit) => !unit.hearingDoubtful)).toBe(true);
      }
    });
  });

  it('gives an unusable envelope ONE re-ask, marked as such, validated against the same request', async () => {
    const binding = fakeBinding([{ prose: true }, ANSWER]);
    const item = await runtime(fakeRpc(), binding).interpret(INPUT);
    expect(binding.interpret).toHaveBeenCalledTimes(2);
    expect(binding.requests.map((request) => request.reask ?? false)).toEqual([false, true]);
    expect(item.reasked).toBe(true);
    expect(item.request.reask).toBeUndefined();
  });

  it('throws InterpretationProviderError after two unusable envelopes, and never asks a third time', async () => {
    const binding = fakeBinding([{ prose: true }]);
    await expect(runtime(fakeRpc(), binding).interpret(INPUT)).rejects.toMatchObject({ name: 'InterpretationProviderError', code: 'INVALID_STRUCTURED_OUTPUT' });
    expect(binding.interpret).toHaveBeenCalledTimes(2);
  });

  it('lets a provider failure through unchanged, with no re-ask', async () => {
    const binding = fakeBinding([new InterpretationProviderError('TIMEOUT')]);
    await expect(runtime(fakeRpc(), binding).interpret(INPUT)).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(binding.interpret).toHaveBeenCalledTimes(1);
  });
});

async function itemOf(rpc = fakeRpc(), heads: Record<string, string | null> = {}): Promise<InterpretedItem> {
  const item = await runtime(rpc).interpret(INPUT);
  return { ...item, headRevisionIds: new Map(Object.entries(heads)) };
}
const APPLIED = () => [{ outcome: 'APPLIED', reason_code: null }];
const ref = (cuId: string, owner: string, speaker = 'USER') => ({ cuId, speaker, owner }) as InterpretationKnowledge['evidenceRefs'][number];

describe('InterpretationRuntime.recordKnowledge', () => {
  const GROUNDED = 'server_record_grounded_revision_v1';
  const writers = (overrides: Record<string, RpcHandler> = {}) => fakeRpc({ [GROUNDED]: APPLIED, ...overrides });
  const record = async (rpc: ReturnType<typeof fakeRpc>, knowledge: InterpretationKnowledge[], established: string[] = [], heads: Record<string, string | null> = {}, sourceCuIdOf: (threadId: string) => string | null = () => 'cu-1') =>
    runtime(rpc).recordKnowledge({ userId: USER, sessionId: SESSION, item: await itemOf(fakeRpc(), heads), knowledge, sourceCuIdOf, established: new Set(established) });

  it('writes only the GIST of a topic this item established, as ONE grounded revision: item, statement and revision in one call', async () => {
    const rpc = writers();
    const result = await record(rpc, [
      { kind: 'NAME', threadId: T_NEW, text: 'المشي على النيل', evidenceRefs: [ref('cu-1', 'STATED')] },
      { kind: 'GIST', threadId: T_NEW, text: 'بيتمشى على النيل.', evidenceRefs: [ref('cu-1', 'STATED')] },
      { kind: 'RELATION', threadId: T_NEW, relatedThreadId: T_OTHER, relation: 'RELATED', evidenceRefs: [ref('cu-1', 'STATED')] },
    ], [T_NEW]);
    expect(result).toEqual({ applied: 1, refused: [] });
    // 9.4: ONE call. The three-call sequence (item, statement, revision) no longer exists, so nothing can be left half-written.
    expect(rpc.calls.map((call) => call.name)).toEqual([GROUNDED]);
    const body = rpc.calls[0].body;
    const itemId = (body.p_item as { itemId: string }).itemId;
    expect(body).toEqual({ p_user_id: USER,
      p_item: { itemId, responsibility: 'INTERPRETATION', itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_GIST', subjectId: T_NEW, sessionId: SESSION, sourceCuId: 'cu-1',
        promptVersion: 'isr-01-interpretation-v1', references: [{ cuId: 'cu-1', owner: 'STATED' }] },
      p_statement: 'بيتمشى على النيل.',
      p_revision: { revisionId: (body.p_revision as { revisionId: string }).revisionId, kind: 'GIST', author: 'INTERPRETATION', reasonCode: 'INTERPRETED', threadId: T_NEW, basisRevisionId: null,
        evidenceItemId: itemId, sessionId: SESSION, sourceCuId: 'cu-1', promptVersion: 'isr-01-interpretation-v1', model: 'fake-model', reasoningEffort: 'medium' },
    });
    // The statement travels beside the revision, never inside it.
    expect(JSON.stringify(body.p_revision)).not.toContain('بيتمشى');
  });

  it('bases each revision on the topic\'s head and chains the next one through the revision it just wrote', async () => {
    const rpc = writers();
    const result = await record(rpc, [
      { kind: 'NAME', threadId: T_OLD, text: 'مشاوير النيل', evidenceRefs: [ref('cu-1', 'STATED')] },
      { kind: 'GIST', threadId: T_OLD, text: 'بيحب يتمشى على النيل.', evidenceRefs: [ref('cu-1', 'STATED')] },
      { kind: 'RELATION', threadId: T_OLD, relatedThreadId: T_OTHER, relation: 'PART_OF', evidenceRefs: [ref('cu-1', 'IMPLIED')] },
      { kind: 'NAME', threadId: T_OTHER, text: 'الرياضة', evidenceRefs: [ref('cu-1', 'STATED')] },
    ], [], { [T_OLD]: 'head-old' });
    expect(result).toEqual({ applied: 4, refused: [] });
    const bodies = rpc.named(GROUNDED).map((call) => call.body);
    const revisions = bodies.map((body) => body.p_revision as Record<string, unknown>);
    expect(revisions.map((revision) => [revision.kind, revision.threadId, revision.basisRevisionId])).toEqual([
      ['NAME', T_OLD, 'head-old'],
      ['GIST', T_OLD, revisions[0].revisionId],
      ['RELATION', T_OLD, revisions[1].revisionId],
      ['NAME', T_OTHER, null],
    ]);
    expect(revisions[0].nameText).toBe('مشاوير النيل');
    expect(revisions[2]).toMatchObject({ relatedThreadId: T_OTHER, relation: 'PART_OF' });
    expect(new Set(revisions.map((revision) => revision.revisionId)).size).toBe(4);
    // Only a GIST has a statement; a NAME's text travels in its revision. Every revision names its own item.
    expect(bodies.map((body) => body.p_statement)).toEqual([null, 'بيحب يتمشى على النيل.', null, null]);
    expect(bodies.map((body) => (body.p_item as { itemKind: string }).itemKind)).toEqual(['TOPIC_NAME', 'TOPIC_GIST', 'TOPIC_RELATION', 'TOPIC_NAME']);
    for (const body of bodies) expect((body.p_revision as { evidenceItemId: string }).evidenceItemId).toBe((body.p_item as { itemId: string }).itemId);
  });

  it('a refused grounded revision costs only itself, does not move the basis, and no other writer is ever called for it', async () => {
    let calls = 0;
    const rpc = writers({ [GROUNDED]: () => { calls += 1; return calls === 1 ? [{ outcome: 'REFUSED', reason_code: 'EVIDENCE_OWNERSHIP_REFUSED' }] : calls === 2 ? [{ outcome: 'REJECTED', reason_code: 'REVISION_BASIS_STALE' }]
      : calls === 3 ? [{ outcome: 'DISCARDED_SUPPRESSED', reason_code: null }] : APPLIED(); } });
    const gist = (text: string): InterpretationKnowledge => ({ kind: 'GIST', threadId: T_OLD, text, evidenceRefs: [ref('cu-1', 'STATED')] });
    const result = await record(rpc, [gist('أولى.'), gist('تانية.'), gist('تالتة.'), gist('رابعة.'), gist('خامسة.')], [], { [T_OLD]: 'head-old' });
    expect(result).toEqual({ applied: 2, refused: ['EVIDENCE_OWNERSHIP_REFUSED', 'REVISION_BASIS_STALE', 'DISCARDED_SUPPRESSED'] });
    const written = rpc.named(GROUNDED).map((call) => call.body.p_revision as { basisRevisionId: string; revisionId: string });
    expect(written.map((revision) => revision.basisRevisionId)).toEqual(['head-old', 'head-old', 'head-old', 'head-old', written[3].revisionId]);
    expect(new Set(rpc.calls.map((call) => call.name))).toEqual(new Set([GROUNDED]));
  });

  it('answers a content-free fallback code for an unreadable refusal and for a write that throws', async () => {
    let call = 0;
    const rpc = writers({ [GROUNDED]: () => { call += 1; if (call === 1) return [{ outcome: 'nope: يا سلام', reason_code: null }]; if (call === 2) return []; throw new Error('الشبكة وقعت'); } });
    const name = (text: string): InterpretationKnowledge => ({ kind: 'NAME', threadId: T_OLD, text, evidenceRefs: [ref('cu-1', 'STATED')] });
    const result = await record(rpc, [name('أ'), name('ب'), name('ج')]);
    expect(result).toEqual({ applied: 0, refused: ['REVISION_NOT_APPLIED', 'REVISION_NOT_APPLIED', 'KNOWLEDGE_WRITE_UNAVAILABLE'] });
    for (const code of result.refused) expect(code).toMatch(/^[A-Z][A-Z0-9_]{2,63}$/u);
  });

  it('writes CONFIRMED as STATED (nothing is promoted), keeps the other owners, and cites each unit once', async () => {
    const rpc = writers();
    await record(rpc, [{ kind: 'NAME', threadId: T_OLD, text: 'اسم', evidenceRefs: [ref('cu-1', 'CONFIRMED'), ref('cu-2', 'PROPOSED', 'ASSISTANT'), ref('cu-1', 'STATED'), ref('cu-3', 'REPORTED')] }]);
    expect((rpc.named(GROUNDED)[0].body.p_item as { references: unknown }).references).toEqual([
      { cuId: 'cu-1', owner: 'STATED' }, { cuId: 'cu-2', owner: 'PROPOSED' }, { cuId: 'cu-3', owner: 'REPORTED' },
    ]);
  });

  describe('targeted correction: the earlier units a topic was founded on', () => {
    const READ = 'server_read_unit_attribution_v1';
    const attribution = (cuId: string): InterpretationKnowledge => ({ kind: 'ATTRIBUTION', threadId: T_NEW, cuId, evidenceRefs: [ref(cuId, 'STATED'), ref('cu-1', 'STATED')] });

    it('attributes an earlier unit that belongs to NO topic, as one grounded re-attribution made at this item; never one another topic holds', async () => {
      const rpc = writers({ [READ]: () => [{ cu_id: 'cu-early', thread_id: null }, { cu_id: 'cu-taken', thread_id: T_OTHER }] });
      const result = await record(rpc, [attribution('cu-early'), attribution('cu-taken'), attribution('cu-unreadable')], [T_NEW], { [T_NEW]: 'head-new' });
      expect(result).toEqual({ applied: 1, refused: [] });
      expect(rpc.named(READ).map((call) => call.body)).toEqual([{ p_user_id: USER, p_unit_ids: ['cu-early', 'cu-taken', 'cu-unreadable'] }]);
      const [body] = rpc.named(GROUNDED).map((call) => call.body);
      expect(rpc.named(GROUNDED)).toHaveLength(1);
      expect(body.p_statement).toBeNull();
      expect(body.p_item).toMatchObject({ responsibility: 'INTERPRETATION', itemClass: 'KNOWLEDGE', itemKind: 'UNIT_ATTRIBUTION', subjectId: T_NEW, sourceCuId: 'cu-1',
        references: [{ cuId: 'cu-early', owner: 'STATED' }, { cuId: 'cu-1', owner: 'STATED' }] });
      expect(body.p_revision).toMatchObject({ kind: 'REATTRIBUTION', author: 'INTERPRETATION', reasonCode: 'EVIDENCE_OF_TOPIC', threadId: T_NEW, subjectCuId: 'cu-early',
        basisRevisionId: 'head-new', evidenceItemId: (body.p_item as { itemId: string }).itemId, sourceCuId: 'cu-1' });
    });

    it('chains with the topic\'s other revisions, and attributes nothing when the read does not land', async () => {
      const rpc = writers({ [READ]: () => [{ cu_id: 'cu-early', thread_id: null }] });
      await record(rpc, [{ kind: 'GIST', threadId: T_NEW, text: 'خلاصة.', evidenceRefs: [ref('cu-1', 'STATED')] }, attribution('cu-early')], [T_NEW]);
      const revisions = rpc.named(GROUNDED).map((call) => call.body.p_revision as { kind: string; basisRevisionId: string | null; revisionId: string });
      expect(revisions.map((revision) => [revision.kind, revision.basisRevisionId])).toEqual([['GIST', null], ['REATTRIBUTION', revisions[0].revisionId]]);
      const failing = writers({ [READ]: () => { throw new Error('الشبكة وقعت'); } });
      expect(await record(failing, [attribution('cu-early')], [T_NEW])).toEqual({ applied: 0, refused: [] });
      expect(failing.named(GROUNDED)).toEqual([]);
      const none = writers();
      await record(none, [{ kind: 'GIST', threadId: T_NEW, text: 'خلاصة.', evidenceRefs: [ref('cu-1', 'STATED')] }], [T_NEW]);
      expect(none.named(READ)).toEqual([]); // nothing offered: the read is never made
    });
  });

  it('writes nothing for knowledge without evidence or without a unit of this item on the topic', async () => {
    const rpc = writers();
    const none = await record(rpc, [{ kind: 'NAME', threadId: T_OLD, text: 'اسم', evidenceRefs: [] }]);
    const unsourced = await record(rpc, [{ kind: 'NAME', threadId: T_OLD, text: 'اسم', evidenceRefs: [ref('cu-1', 'STATED')] }], [], {}, () => null);
    expect([none, unsourced]).toEqual([{ applied: 0, refused: ['KNOWLEDGE_WITHOUT_EVIDENCE'] }, { applied: 0, refused: ['KNOWLEDGE_WITHOUT_EVIDENCE'] }]);
    expect(rpc.calls).toEqual([]);
  });
});

describe('InterpretationRuntime records (content-free)', () => {
  const decisionsOf = (gate: ReturnType<typeof fakeGate>): CognitiveDecision[] => gate.recordDecision.mock.calls.map((call) => call[1] as CognitiveDecision);

  it('records the cognitive outcome as ONE decision: codes, ids and provenance only', async () => {
    const gate = fakeGate();
    const subject = runtime(fakeRpc(), fakeBinding([ANSWER]), gate);
    const item = await subject.interpret(INPUT);
    await subject.recordOutcome({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, mode: 'ACTIVE', outcome: 'PARTLY_UNDERSTOOD', item });
    await subject.recordOutcome({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, mode: 'ACTIVE', outcome: 'FAILED_OWED' });
    expect(gate.recordDecision.mock.calls.map((call) => call[0])).toEqual([USER, USER]);
    const [understood, failed] = decisionsOf(gate);
    expect(understood).toEqual({
      responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'ANALYSIS_OUTCOME', outcome: 'APPLIED', reasonCode: 'PARTLY_UNDERSTOOD', subjectIds: [TURN], sessionId: SESSION,
      promptVersion: 'isr-01-interpretation-v1', model: 'fake-model', reasoningEffort: 'medium', durationMs: item.durationMs,
    });
    expect(failed).toEqual({ responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'ANALYSIS_OUTCOME', outcome: 'FAILED_OWED', reasonCode: 'FAILED_OWED', subjectIds: [TURN], sessionId: SESSION });
    for (const decision of decisionsOf(gate)) expect(JSON.stringify(decision)).not.toContain('النيل');
  });

  it('records a shadow comparison as SHADOW_ONLY, a shadow failure with its own outcome, and nothing for a malformed code', async () => {
    const gate = fakeGate();
    const subject = runtime(fakeRpc(), fakeBinding([ANSWER]), gate);
    const item = await subject.interpret(INPUT);
    await subject.recordShadow({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, reasonCode: 'AGREE_2_OF_2_NEW_0_VS_0_REJ_0', item });
    await subject.recordShadow({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, reasonCode: 'SHADOW_FAILED_TIMEOUT', outcome: 'NO_CHANGE' });
    await subject.recordShadow({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, reasonCode: 'النيل حلو' });
    await subject.recordShadow({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, reasonCode: 'lower_case' });
    expect(decisionsOf(gate).map((decision) => [decision.mode, decision.decisionKind, decision.outcome, decision.reasonCode, decision.subjectIds, decision.model ?? null])).toEqual([
      ['SHADOW', 'INTERPRETATION_SHADOW', 'SHADOW_ONLY', 'AGREE_2_OF_2_NEW_0_VS_0_REJ_0', [TURN], 'fake-model'],
      ['SHADOW', 'INTERPRETATION_SHADOW', 'NO_CHANGE', 'SHADOW_FAILED_TIMEOUT', [TURN], null],
    ]);
  });

  it('records a provider failure through the gate\'s failure channel, with its cause', async () => {
    const gate = fakeGate();
    const cause = new InterpretationProviderError('UNAVAILABLE');
    const subject = runtime(fakeRpc(), fakeBinding([ANSWER]), gate);
    await subject.recordFailure({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, reasonCode: 'INTERPRETATION_UNAVAILABLE' }, cause);
    await subject.recordFailure({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, reasonCode: 'not a code' });
    expect(gate.recordFailure.mock.calls).toEqual([[USER, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'INTERPRETATION', reasonCode: 'INTERPRETATION_UNAVAILABLE', subjectIds: [TURN], sessionId: SESSION }, cause]]);
  });

  it('never fails the analysis it describes when the record cannot be written', async () => {
    const gate = fakeGate({ recordDecision: jest.fn().mockRejectedValue(new Error('down')), recordFailure: jest.fn().mockRejectedValue(new Error('down')) });
    const subject = runtime(fakeRpc(), fakeBinding([ANSWER]), gate);
    await expect(subject.recordOutcome({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, mode: 'ACTIVE', outcome: 'KNOWLEDGE_CHANGED' })).resolves.toBeUndefined();
    await expect(subject.recordShadow({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, reasonCode: 'SHADOW_NO_CAPACITY' })).resolves.toBeUndefined();
    await expect(subject.recordFailure({ userId: USER, sessionId: SESSION, sourceTurnId: TURN, reasonCode: 'INTERPRETATION_TIMEOUT' })).resolves.toBeUndefined();
  });
});

describe('InterpretationRuntime.enqueueConsolidation', () => {
  const TRIGGERS = [
    { scopeKind: 'TOPIC' as const, scopeId: T_OLD, trigger: 'SIGNAL' as const, signals: ['SUBJECT_CLEAR', 'STATED_FACT'] as const },
    { scopeKind: 'ITEM' as const, scopeId: TURN, trigger: 'OWED' as const, signals: [] },
  ];

  it('enqueues each trigger for its own scope, then offers the session to the backstop', async () => {
    const rpc = fakeRpc();
    await runtime(rpc).enqueueConsolidation(USER, SESSION, TRIGGERS);
    expect(rpc.calls).toEqual([
      { name: 'server_enqueue_consolidation_v1', body: { p_user_id: USER, p_work: { scopeKind: 'TOPIC', scopeId: T_OLD, sessionId: SESSION, trigger: 'SIGNAL', signals: ['SUBJECT_CLEAR', 'STATED_FACT'] } } },
      { name: 'server_enqueue_consolidation_v1', body: { p_user_id: USER, p_work: { scopeKind: 'ITEM', scopeId: TURN, sessionId: SESSION, trigger: 'OWED', signals: [] } } },
      { name: 'server_consolidation_backstop_v1', body: { p_user_id: USER, p_session_id: SESSION } },
      { name: 'server_read_conversation_episodes_v1', body: { p_user_id: USER, p_session_id: SESSION } },
    ]);
  });

  it('offers every CLOSED episode that holds words of the person, once each, and never an open or empty one', async () => {
    const rpc = fakeRpc({ server_read_conversation_episodes_v1: () => [
      { first_turn_id: TURN, last_turn_id: T_OLD, is_open: false, user_turn_count: 2 },
      { first_turn_id: T_OLD, last_turn_id: T_OLD, is_open: true, user_turn_count: 1 },
      { first_turn_id: T_OLD, last_turn_id: T_OLD, is_open: false, user_turn_count: 0 },
      { first_turn_id: null, last_turn_id: null, is_open: false, user_turn_count: 1 },
    ] });
    await runtime(rpc).enqueueConsolidation(USER, SESSION, []);
    expect(rpc.named('server_enqueue_consolidation_v1').map((call) => call.body)).toEqual([
      { p_user_id: USER, p_work: { scopeKind: 'EPISODE', scopeId: TURN, sessionId: SESSION, trigger: 'EPISODE_BOUNDARY', signals: [], firstTurnId: TURN, lastTurnId: T_OLD } },
    ]);
  });

  it('runs the backstop even with no trigger, and never throws whatever the database answers', async () => {
    const quiet = fakeRpc();
    await runtime(quiet).enqueueConsolidation(USER, SESSION, []);
    expect(quiet.calls.map((call) => call.name)).toEqual(['server_consolidation_backstop_v1', 'server_read_conversation_episodes_v1']);
    const failing = fakeRpc({ server_enqueue_consolidation_v1: () => { throw new Error('down'); }, server_consolidation_backstop_v1: () => { throw new Error('down'); } });
    await expect(runtime(failing).enqueueConsolidation(USER, SESSION, TRIGGERS)).resolves.toBeUndefined();
    // One failed enqueue does not cost the next trigger its own attempt.
    expect(failing.named('server_enqueue_consolidation_v1')).toHaveLength(2);
  });
});
