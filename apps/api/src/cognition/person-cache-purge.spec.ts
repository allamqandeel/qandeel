import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { capabilityStates } from '../capabilities/andeel-capability-catalogue';
import { CALL_CAPABILITY_READ, CallCapabilityRead } from '../conversation/live-call-capability-read';
import { runReadingEmbeddingIndexCycle, type ReadingEmbeddingIndexRpc } from '../hypothesis/reading-embedding-index.worker';
import { readingQueryEmbedding } from '../hypothesis/reading-query-embedding';
import { UnifiedRetrievalService } from '../hypothesis/unified-retrieval.service';
import { fakeReadingEmbedder } from '../model-router/embeddings/fake-reading-embedder';
import { semanticRetryReplay, withRetryReplay } from '../model-router/retry-replay-brain-client';
import type { StructuredBrainClient, StructuredBrainRequest } from '../model-router/structured-brain-client';
import type { CapabilityReadOutcome } from '../reply-intents/reply-intents.service';
import { CognitiveConsentService } from './cognitive-consent.service';
import { PersonDeletionService } from './person-deletion.service';
import { PersonCachePurge, personCachePurge } from './person-cache-purge';

// INTEL-SEMANTIC-REVIEW-01 WP1.0, drill A1-P4 (contract §4.6 step 6 "In-process caches holding content derived from the
// person's conversations are keyed by person and purged on the deletion event; otherwise they expire within their
// 10-minute bound"; DEC-11 "use of deleted knowledge is prevented at once, including ... caches and late results").
// Each test title starts with its drill scenario id (scripts/intel-semantic-review-01/isr-drills.mjs runs this file).
// Synthetic ids and texts only; no provider is called.

const A = '00000000-0000-4000-8000-00000000a001';
const B = '00000000-0000-4000-8000-00000000b001';
const S1 = '00000000-0000-4000-8000-00000000c001';
const S2 = '00000000-0000-4000-8000-00000000c002';
const T = (n: number) => `00000000-0000-4000-8000-0000000d${String(n).padStart(4, '0')}`;
const flush = () => new Promise((resolve) => setImmediate(resolve));

const capabilities = (topics: string[]): CapabilityReadOutcome => ({
  outcome: 'READ',
  capabilities: { states: capabilityStates({ sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: true, liveCall: true, introductions: true, publicEntry: false }), topics },
});

describe('ISR-01 drill A1-P4: in-process caches are purged by the person\'s command; in-flight results are refused', () => {
  afterEach(() => jest.restoreAllMocks());

  it('A1-P4-K1 the registry: every cache purges; one that throws stops no other; unregister removes it', () => {
    const registry = new PersonCachePurge();
    const seen: string[] = [];
    registry.register((u) => seen.push(`a:${u}`));
    const off = registry.register(() => { throw new Error('broken cache'); });
    registry.register((u) => seen.push(`c:${u}`));
    expect(registry.purgePerson(A)).toBe(2);
    expect(seen).toEqual([`a:${A}`, `c:${A}`]);
    off();
    expect(registry.size).toBe(2);
  });

  it('A1-P4-K2 retry replay (model answers of the analysis chain): the person\'s answers are dropped at once; another person\'s kept', async () => {
    const calls: string[] = [];
    let failNext = false;
    const client: StructuredBrainClient = {
      complete: async (req: StructuredBrainRequest) => {
        calls.push(req.data);
        if (failNext) { failNext = false; throw new Error('timeout'); }
        return { content: `{"n":${calls.length}}`, usage: null };
      },
    };
    const brain = withRetryReplay('ISR_A1_P4', client); // the process store, as production uses it
    const req = (data: string): StructuredBrainRequest => ({ instructions: 'I', schema: { type: 'object' }, data, maxTokens: 10 });
    const options = { timeout: 1000, maxRetries: 0 as const, signal: new AbortController().signal };
    const half = async (user: string, turn: string) => runWithAiUsageAttribution({ userId: user, sourceTurnId: turn }, async () => {
      await brain.complete(req(`${turn}:1`), options);
      failNext = true;
      await expect(brain.complete(req(`${turn}:2`), options)).rejects.toThrow('timeout');
    });
    await half(A, T(1));
    await half(B, T(2));
    expect(personCachePurge.purgePerson(A)).toBeGreaterThanOrEqual(1);
    const before = calls.length;
    await runWithAiUsageAttribution({ userId: A, sourceTurnId: T(1) }, () => brain.complete(req(`${T(1)}:1`), options));
    expect(calls.length).toBe(before + 1); // A's retry asks afresh: nothing of A was replayed
    await runWithAiUsageAttribution({ userId: B, sourceTurnId: T(2) }, () => brain.complete(req(`${T(2)}:1`), options));
    expect(calls.length).toBe(before + 1); // B's answer is still replayed
    semanticRetryReplay.purgePerson(B);
  });

  it('A1-P4-K3 call capability read (the person\'s topics, last-known-good): purged for every conversation of the person at once', async () => {
    const answers: Array<(o: CapabilityReadOutcome | Error) => void> = [];
    const reader = () => new Promise<CapabilityReadOutcome>((resolve, reject) => { answers.push((o) => (o instanceof Error ? reject(o) : resolve(o))); });
    const subject = new CallCapabilityRead(reader, { ...CALL_CAPABILITY_READ, boundMs: 30 });
    const turn = async (userId: string, sessionId: string, answer: CapabilityReadOutcome | Error) => {
      const pending = subject.forTurn({ userId, accessToken: 'synthetic', sessionId });
      await flush();
      answers.shift()!(answer);
      return pending;
    };
    for (const [u, s] of [[A, S1], [A, S2], [B, S1]] as const) expect((await turn(u, s, capabilities(['topic'])))?.source).toBe('READ');
    expect((await turn(A, S1, new Error('down'))).source).toBe('LAST_KNOWN_GOOD'); // control: the kept reading serves
    personCachePurge.purgePerson(A);
    for (const s of [S1, S2]) expect(await turn(A, s, new Error('down'))).toMatchObject({ source: 'UNREAD', capabilities: { topics: [] } });
    expect((await turn(B, S1, new Error('down'))).source).toBe('LAST_KNOWN_GOOD');
  });

  it('A1-P4-K4 unified retrieval memo (the turn\'s query vector): purged for the person by the registry; unregistered on shutdown', async () => {
    const embedder = fakeReadingEmbedder(768);
    const service = new UnifiedRetrievalService({ rpc: async () => [] as never }, readingQueryEmbedding(embedder, 1_000, 'OPEN'));
    await service.queryFor(A, T(3), 'synthetic words');
    await service.queryFor(B, T(4), 'synthetic words');
    await service.queryFor(A, T(3), 'synthetic words');
    expect(embedder.calls).toBe(2);
    personCachePurge.purgePerson(A);
    await service.queryFor(A, T(3), 'synthetic words');
    await service.queryFor(B, T(4), 'synthetic words');
    expect(embedder.calls).toBe(3);
    const registered = personCachePurge.size;
    service.onModuleDestroy();
    expect(personCachePurge.size).toBe(registered - 1);
  });

  it('A1-P4-K5 the person\'s pause and withdrawal purge at once (also when the answer is lost); a resume does not', async () => {
    const purge = jest.spyOn(personCachePurge, 'purgePerson');
    const rpc = jest.fn(async (name: string) => [{ outcome: name.includes('pause') ? 'PAUSED' : name.includes('withdraw') ? 'WITHDRAWN' : 'RESUMED' }]);
    const service = new CognitiveConsentService({ rpc } as never, {} as never);
    const body = () => ({ commandId: '00000000-0000-4000-8000-00000000e001' });
    await service.act(A, 'pause', body());
    await service.act(A, 'withdraw', body());
    await service.act(A, 'resume', body());
    expect(purge.mock.calls).toEqual([[A], [A]]);
    rpc.mockRejectedValueOnce(new Error('transport'));
    await expect(service.act(B, 'pause', body())).rejects.toBeDefined();
    expect(purge).toHaveBeenLastCalledWith(B);
  });

  it("A1-P4-K6 the person's deletion of a topic, a Reading or a conversation purges at once, also when the answer is lost", async () => {
    const purge = jest.spyOn(personCachePurge, 'purgePerson');
    const body = { commandId: '00000000-0000-4000-8000-00000000e002' };
    const ok = new PersonDeletionService({ rpc: async () => [{ outcome: 'DELETED' }] } as never);
    await expect(ok.delete(A, 'topics', T(5), body)).resolves.toEqual({ outcome: 'DELETED' });
    const down = new PersonDeletionService({ rpc: async () => { throw new Error('down'); } } as never);
    await expect(down.delete(B, 'conversations', T(6), body)).rejects.toBeDefined();
    expect(purge.mock.calls).toEqual([[A], [B]]);
  });

  // A1-P4-K7 (the Memory FORGET, 0249 DEC-11: the FORGET and its suppression are one transaction, so the API's purge follows
  // the turn's FORGOTTEN commit) is proved in conversation-orchestrator.service.spec.ts, beside the FORGET turn it follows.

  it('A1-P4-I1 a Reading embedding finishing after the command is refused by the fence: terminal in the cycle, the other person recorded', async () => {
    const SHA = 'a'.repeat(64);
    const H = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
    const records: string[] = [];
    const api: ReadingEmbeddingIndexRpc = {
      rpc: (async (name: string, body: Record<string, unknown>) => {
        if (name === 'server_read_reading_embedding_work_v2') {
          return [{ user_id: A, hypothesis_id: H(1), embedding_text: 'reading', content_sha256: SHA, knowledge_epoch: 1 }, { user_id: B, hypothesis_id: H(2), embedding_text: 'reading', content_sha256: SHA, knowledge_epoch: 1 }];
        }
        records.push(String(body.p_user_id));
        if (body.p_user_id === A) throw Object.assign(new Error('COGNITION_KNOWLEDGE_DISCARDED'), { code: 'PT409' });
        return 1;
      }) as ReadingEmbeddingIndexRpc['rpc'],
    };
    const embedder = fakeReadingEmbedder(768);
    await expect(runReadingEmbeddingIndexCycle(api, embedder, 1_000)).resolves.toEqual({ read: 2, recorded: 1, failedPeople: 1 });
    expect(records).toEqual([A, B]); // A's refused record is not re-sent in the cycle
    expect(embedder.calls).toBe(2); // and never re-embedded in it (the work reader lists none of a paused / barred Reading: verify-0236)
  });
});

describe('the use one reply makes of what was read (0317)', () => {
  it('ends with an act that takes something back, for that person alone; a correction ends nothing; the reply\'s own act does not take back its own words', () => {
    const [one, other] = ['use-a', 'use-b'];
    const [mine, theirs] = [personCachePurge.useOf(one), personCachePurge.useOf(other)];
    personCachePurge.purgePerson(one);
    mine.endedByReply();
    expect([mine.stands(), theirs.stands()]).toEqual([true, true]);
    const beside = personCachePurge.useOf(one);
    beside.endedByReply();
    expect([mine.stands(), beside.stands()]).toEqual([false, true]);
    // What was already taken back is not given again by an act of its own.
    mine.endedByReply();
    expect([mine.stands(), theirs.stands(), personCachePurge.useOf(one).stands()]).toEqual([false, true, true]);
  });
});

describe('0323: what another server is told', () => {
  it('an act ended here ends the use there too, once, for that person only, and is not told back', () => {
    const [here, there] = [new PersonCachePurge(), new PersonCachePurge()];
    const told: string[] = [];
    here.tellOthers((userId) => { told.push(userId); there.endedElsewhere(userId); });
    there.tellOthers((userId) => { told.push(`back:${userId}`); });
    const [theirs, another] = [there.useOf('u'), there.useOf('v')];
    here.purgePerson('u');
    expect(theirs.stands()).toBe(true);
    here.endUse('u');
    expect([theirs.stands(), another.stands(), told]).toEqual([false, true, ['u']]);
  });

  it('one that cannot be told does not fail the act; what the database refused is over for that reply alone', () => {
    const purge = new PersonCachePurge();
    purge.tellOthers(() => { throw new Error('away'); });
    expect(() => purge.endUse('u')).not.toThrow();
    const [refused, other] = [purge.useOf('u'), purge.useOf('u')];
    refused.end();
    expect([refused.stands(), other.stands()]).toEqual([false, true]);
  });
});
