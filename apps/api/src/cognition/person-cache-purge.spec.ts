import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { capabilityStates } from '../capabilities/qandeel-capability-catalogue';
import { CALL_CAPABILITY_READ, CallCapabilityRead } from '../conversation/live-call-capability-read';
import { runReadingEmbeddingIndexCycle, type ReadingEmbeddingIndexRpc } from '../hypothesis/reading-embedding-index.worker';
import { readingQueryEmbedding } from '../hypothesis/reading-query-embedding';
import { UnifiedRetrievalService } from '../hypothesis/unified-retrieval.service';
import { fakeReadingEmbedder } from '../model-router/embeddings/fake-reading-embedder';
import { semanticRetryReplay, withRetryReplay } from '../model-router/retry-replay-brain-client';
import type { StructuredBrainClient, StructuredBrainRequest } from '../model-router/structured-brain-client';
import type { CapabilityReadOutcome } from '../reply-intents/reply-intents.service';
import { CognitionGateService } from './cognition-gate.service';
import { CognitiveConsentService } from './cognitive-consent.service';
import { CognitiveErasureWorker } from './cognitive-erasure.worker';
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

/**
 * K0: THE INVENTORY. Every process-lifetime Map / Set / WeakMap of apps/api (a class field or a module binding; a constant
 * named in capitals is a fixed vocabulary and exempt) is classified here. A new one fails this census until it is
 * classified, so no cache that can hold a person's knowledge is added without a purge or a stated guarantee.
 *   PURGED            holds something derived from the person's conversations; registered with personCachePurge, purged
 *                     at once by pause / withdraw / deletion / account erasure (K2-K4); otherwise its own bound (<= 10 min)
 *   IN_FLIGHT_FENCED  work or deliveries in flight (ids, promises, timers); its result commits only through the 0236 write
 *                     fence (refused, terminal, when the command committed first - I1-I6), or is evidence, not knowledge
 *   SCOPED            lives inside one request, call or computation and is dropped with it; nothing survives a request
 *   NOT_PERSON_DATA   transport, timers, rate limits, listeners, registries, fixtures: nothing of a person's knowledge
 */
const INVENTORY: Record<string, 'PURGED' | 'IN_FLIGHT_FENCED' | 'SCOPED' | 'NOT_PERSON_DATA'> = {
  'conversation/live-call-capability-read.ts#kept': 'PURGED', // the person's topics (last-known-good, 30 s)
  'hypothesis/unified-retrieval.service.ts#memo': 'PURGED', // the turn's query vector (10 min); results re-read through 0243's filter
  'model-router/retry-replay-brain-client.ts#answers': 'PURGED', // model answers of the analysis chain (10 min)
  'model-router/retry-replay-brain-client.ts#failures': 'PURGED', // per-turn failure marks of the same store
  'live-analysis/call-analysis.worker.ts#draining': 'IN_FLIGHT_FENCED',
  'live-analysis/call-analysis.worker.ts#again': 'IN_FLIGHT_FENCED',
  'live-analysis/call-analysis.worker.ts#timers': 'IN_FLIGHT_FENCED',
  'live-analysis/call-analysis.worker.ts#inFlight': 'IN_FLIGHT_FENCED',
  'live-analysis/call-analysis.worker.ts#wakers': 'IN_FLIGHT_FENCED',
  'live-attention/call-attention.tracker.ts#phoneOpen': 'IN_FLIGHT_FENCED',
  'post-response-intelligence/post-response-intelligence-consumer.service.ts#held': 'IN_FLIGHT_FENCED',
  'post-response-intelligence/post-response-intelligence-consumer.service.ts#busyLanes': 'IN_FLIGHT_FENCED',
  'post-response-intelligence/post-response-intelligence-consumer.service.ts#attempts': 'IN_FLIGHT_FENCED',
  'replay-media/media-worker.service.ts#inFlight': 'IN_FLIGHT_FENCED',
  'voice/live-note/live-voice-note.service.ts#entries': 'IN_FLIGHT_FENCED', // words of a note being recognised: evidence
  'voice/live-note/live-voice-note.service.ts#byUser': 'IN_FLIGHT_FENCED',
  'voice/live-reply/live-reply.service.ts#replies': 'IN_FLIGHT_FENCED',
  'voice/call-turn/live-call-turn.engine.ts#replies': 'SCOPED', // one call's replies
  'voice/call-turn/live-call-turn.engine.ts#texts': 'SCOPED',
  'voice/call-turn/live-call-turn.engine.ts#bargeInFollow': 'SCOPED',
  'voice/call/live-call.connection.ts#byCall': 'SCOPED',
  'voice/call/live-call.connection.ts#timers': 'SCOPED',
  'voice/call/live-call.connection.ts#endingNotices': 'SCOPED',
  'voice/call/live-call.service.ts#live': 'SCOPED',
  'voice/call/live-call.clock-marks.ts#calls': 'SCOPED',
  'shared-world/shared-attribution-notes.ts#matchCache': 'SCOPED', // reset in finally around one synchronous scan
  'shared-world/shared-attribution-notes.ts#nameCache': 'SCOPED',
  'thread-establishment/home-placement/home-placement-engine.ts#cells': 'SCOPED', // one placement computation's index
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts#semanticsByCuId': 'SCOPED', // one walk (ThreadLayerWalk)
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts#positionByCuId': 'SCOPED',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts#committedTextByCuId': 'SCOPED',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts#focusGroundingHandleIds': 'SCOPED',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts#startedCuByFocusId': 'SCOPED',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts#handleGrounding': 'SCOPED',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts#bindings': 'SCOPED',
  'memory/memory-retriever.service.ts#uncoveredHistorical': 'SCOPED', // a default parameter
  'speech-rendering/spoken-language-continuity.ts#entries': 'NOT_PERSON_DATA', // a language tag per conversation (12 h)
  'ai-usage/provider-reachability.ts#listeners': 'NOT_PERSON_DATA',
  'brain-eval/brain-eval.golden-round2.suite.ts#byId': 'NOT_PERSON_DATA',
  'brain-eval/brain-eval.golden-round3.suite.ts#byId': 'NOT_PERSON_DATA',
  'cognition/person-cache-purge.ts#purgers': 'NOT_PERSON_DATA',
  'conversation/supabase-data-api.service.ts#upstreamFailureIdentity': 'NOT_PERSON_DATA',
  'memory/memory-data-api.service.ts#upstreamFailureIdentity': 'NOT_PERSON_DATA',
  'http-security/route-rate-limit.census.ts#resolved': 'NOT_PERSON_DATA',
  'http-transport/live-call-keep-alive-fetch.ts#lastWarmUp': 'NOT_PERSON_DATA',
  'human-model/him-calculation.registry.ts#models': 'NOT_PERSON_DATA',
  'human-model/him-definition.registry.ts#definitions': 'NOT_PERSON_DATA',
  'memory/memory-control.resolution.ts#words': 'NOT_PERSON_DATA',
  'push/push-transport.ts#sessions': 'NOT_PERSON_DATA',
  'voice/call/gateway/live-call.gateway.ts#upgrades': 'NOT_PERSON_DATA',
  'voice/call-turn/call-reply.ts#waiters': 'NOT_PERSON_DATA',
  'voice/live-reply/live-reply.service.ts#finalWaiters': 'NOT_PERSON_DATA',
  'voice/live-reply/live-reply.service.ts#progressWaiters': 'NOT_PERSON_DATA',
  'voice/speechmatics/speechmatics-realtime.adapter.ts#timers': 'NOT_PERSON_DATA',
  'voice/speechmatics/speechmatics-realtime.adapter.ts#namedTimers': 'NOT_PERSON_DATA',
  'voice-media/private-audio-object.store.ts#objects': 'NOT_PERSON_DATA', // the in-memory store of specs and local runs
  'voice-media/private-audio-object.store.ts#failing': 'NOT_PERSON_DATA',
};

function processStores(): string[] {
  const root = join(__dirname, '..');
  const field = /^(?: {2}(?:(?:private|protected|public|static)\s+)*(?:readonly\s+)?|(?:export\s+)?(?:const|let)\s+)(\w+)\s*(?::[^=\n]*)?=\s*new\s+(?:Map|Set|WeakMap)\b/gmu;
  const lazy = /^(?:export\s+)?let\s+(\w+)\s*:\s*(?:Map|Set)<[^\n]*=\s*null;/gmu;
  const found = new Set<string>();
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) { if (entry.name !== 'testing') walk(path); continue; }
      if (!entry.name.endsWith('.ts') || entry.name.endsWith('.spec.ts') || entry.name.endsWith('.d.ts')) continue;
      const source = readFileSync(path, 'utf8');
      for (const re of [field, lazy]) {
        re.lastIndex = 0;
        for (let m = re.exec(source); m !== null; m = re.exec(source)) {
          if (/^[A-Z][A-Z0-9_]*$/u.test(m[1]!)) continue;
          found.add(`${relative(root, path).split(sep).join('/')}#${m[1]}`);
        }
      }
    }
  };
  walk(root);
  return [...found].sort();
}

const capabilities = (topics: string[]): CapabilityReadOutcome => ({
  outcome: 'READ',
  capabilities: { states: capabilityStates({ sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: true, liveCall: true, introductions: true, publicEntry: false }), topics },
});

describe('ISR-01 drill A1-P4: in-process caches are purged by the person\'s command; in-flight results are refused', () => {
  afterEach(() => jest.restoreAllMocks());

  it('A1-P4-K0 every process-lifetime store of apps/api is classified; every PURGED one is registered', () => {
    const stores = processStores();
    expect(stores.filter((s) => !(s in INVENTORY))).toEqual([]);
    expect(Object.keys(INVENTORY).filter((s) => !stores.includes(s))).toEqual([]);
    // The process registry holds the module store (retry replay) from import time; the others register per instance (K3, K4).
    expect(personCachePurge.size).toBeGreaterThanOrEqual(1);
  });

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
    const service = new CognitiveConsentService({ rpc } as never);
    const body = () => ({ commandId: '00000000-0000-4000-8000-00000000e001' });
    await service.act(A, 'pause', body());
    await service.act(A, 'withdraw', body());
    await service.act(A, 'resume', body());
    expect(purge.mock.calls).toEqual([[A], [A]]);
    rpc.mockRejectedValueOnce(new Error('transport'));
    await expect(service.act(B, 'pause', body())).rejects.toBeDefined();
    expect(purge).toHaveBeenLastCalledWith(B);
  });

  it('A1-P4-K6 the person\'s deletion (FORGET, topic, conversation) purges at once, whatever the suppression command answers', async () => {
    const purge = jest.spyOn(personCachePurge, 'purgePerson');
    const ok = new CognitionGateService({ rpc: async () => [{ outcome: 'SUPPRESSED' }] } as never);
    await expect(ok.recordPersonDeletions(A, T(5))).resolves.toEqual({ suppressed: 1, pending: false });
    const down = new CognitionGateService({ rpc: async () => { throw new Error('down'); } } as never);
    await expect(down.recordPersonDeletions(B, T(6))).resolves.toEqual({ suppressed: 0, pending: true });
    expect(purge.mock.calls).toEqual([[A], [B]]);
  });

  it('A1-P4-K7 the erasure worker\'s sweep of a pending deletion purges that person too', async () => {
    const purge = jest.spyOn(personCachePurge, 'purgePerson');
    const rpc = jest.fn(async (name: string) => (name === 'server_pending_person_deletions_v1'
      ? [{ user_id: A, source_turn_id: T(7) }, { user_id: B, source_turn_id: T(8) }] : [{ outcome: 'SUPPRESSED' }]));
    const worker = new CognitiveErasureWorker({ rpc } as never);
    await expect(worker.sweepPersonDeletions()).resolves.toEqual({ listed: 2, recorded: 2, failed: 0 });
    expect(purge.mock.calls).toEqual([[A], [B]]);
  });

  it('A1-P4-I1 a Reading embedding finishing after the command is refused by the fence: terminal in the cycle, the other person recorded', async () => {
    const SHA = 'a'.repeat(64);
    const H = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
    const records: string[] = [];
    const api: ReadingEmbeddingIndexRpc = {
      rpc: (async (name: string, body: Record<string, unknown>) => {
        if (name === 'server_read_reading_embedding_work_v1') {
          return [{ user_id: A, hypothesis_id: H(1), embedding_text: 'reading', content_sha256: SHA }, { user_id: B, hypothesis_id: H(2), embedding_text: 'reading', content_sha256: SHA }];
        }
        records.push(String(body.p_user_id));
        if (body.p_user_id === A) throw Object.assign(new Error('COGNITION_KNOWLEDGE_DISCARDED'), { code: '55000' });
        return 1;
      }) as ReadingEmbeddingIndexRpc['rpc'],
    };
    const embedder = fakeReadingEmbedder(768);
    await expect(runReadingEmbeddingIndexCycle(api, embedder, 1_000)).resolves.toEqual({ read: 2, recorded: 1, failedPeople: 1 });
    expect(records).toEqual([A, B]); // A's refused record is not re-sent in the cycle
    expect(embedder.calls).toBe(2); // and never re-embedded in it (the work reader lists none of a paused / barred Reading: verify-0236)
  });
});
