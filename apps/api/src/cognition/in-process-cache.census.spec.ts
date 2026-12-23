import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * INTEL-SEMANTIC-REVIEW-01 DEC-11 (migration 0249) - "prevented at once" includes caches: no API in-process cache may keep
 * serving a Memory, or knowledge derived from it, after the person's FORGET commits.
 *
 * THE CENSUS. Every class-level Map / Set / WeakMap of the API (outside tests) is listed here with what it holds. None
 * holds a Memory item or a Reading: Memories and Readings are read from the database on every use, through the read fences
 * that 0249 makes exact at the FORGET's commit. The two that hold text derived from private conversation are bypassed at
 * the write: SemanticRetryReplay replays a provider answer for the same analysis input only, and that analysis still
 * commits through the 0236 write fence, which refuses it once the FORGET advanced the person's epoch; the unified
 * retrieval memo holds a turn's query vector only (its candidates are asked of the database every time - the
 * unified-retrieval spec proves it). A NEW cache fails this census until it is reviewed and classified here.
 */
const HOLDS = {
  'cognition/person-cache-purge.ts:purgers': 'the purge functions the caches below registered (code; ISR-01 A1-P4)',
  'conversation/live-call-capability-read.ts:kept': 'a call\'s capability flags',
  'human-model/him-calculation.registry.ts:models': 'registered calculation models (code)',
  'human-model/him-definition.registry.ts:definitions': 'registered metric definitions (code)',
  'hypothesis/unified-retrieval.service.ts:memo': 'a turn\'s query vector (no candidate, no item)',
  // RE-ANCHORED by ISR-01 ARC 1 Stage 3 (WP3.1, 2026-12-20; declared): the stewardship worker's queue and its record of the
  // episodes already run - ids and the consent epoch only (no Memory item, no Reading, no content).
  'interpretation/stewardship/stewardship.worker.ts:pending': 'settled episodes waiting for stewardship (person, conversation, episode ids; consent epoch)',
  'interpretation/stewardship/stewardship.worker.ts:ran': 'person:episode keys already run',
  // ADDED by ISR-01 ARC 2 Stage 4 (Step 3, 0289; declared): the Active Knowledge Context keeps, per person, the NAMES
  // of the context keys in play and the knowledge version last seen - no item, no sentence, no content. Every item it
  // transmits is read from the database on the turn that sends it (server_active_knowledge_v1, fenced).
  'memory/active-knowledge-context.ts:kept': 'a person\'s context key names in play and the knowledge version last seen (no item, no sentence)',
  // ADDED by ISR-01 ARC 2 Stage 5 (0292; declared): what is in play for a conversation between its turns - key names, item
  // ids, versions and turn numbers. Every item sent is read as current content by that turn's one fenced read.
  'memory/personal-reply-knowledge.service.ts:kept': 'a conversation\'s context key names in play, item ids, versions and turn numbers (no item, no sentence)',
  'memory/personal-reply-knowledge.service.ts:contexts': 'one request\'s own supply, for as long as that request holds it (weak; no other turn reaches it)',
  'live-analysis/call-analysis.worker.ts:draining': 'call ids being drained',
  'live-analysis/call-analysis.worker.ts:again': 'call ids to drain again',
  'live-analysis/call-analysis.worker.ts:timers': 'timers per call',
  'live-analysis/call-analysis.worker.ts:inFlight': 'promises in flight',
  'live-analysis/call-analysis.worker.ts:wakers': 'wake-up promises per call',
  'live-attention/call-attention.tracker.ts:phoneOpen': 'call ids whose phone surface is open',
  'model-router/providers/openai/testing/loopback-openai-responses.server.ts:open': 'test server sockets',
  'model-router/retry-replay-brain-client.ts:answers': 'analysis answers for a retried call half (refused at the write fence after a FORGET)',
  'model-router/retry-replay-brain-client.ts:failures': 'failure order per source turn',
  'post-response-intelligence/post-response-intelligence-consumer.service.ts:held': 'delivery events held per lane',
  'post-response-intelligence/post-response-intelligence-consumer.service.ts:busyLanes': 'busy lane keys',
  'post-response-intelligence/post-response-intelligence-consumer.service.ts:attempts': 'promises in flight',
  'post-response-intelligence/post-response-provider-budget.ts:recoverySlots': 'provider effect names (per execution)',
  'post-response-intelligence/post-response-provider-budget.ts:spentSlots': 'provider effect names (per execution)',
  'post-response-intelligence/redis-post-response-consumer.ts:observedLive': 'consumer names seen live',
  'replay-media/media-worker.service.ts:inFlight': 'promises in flight',
  'speech-rendering/spoken-language-continuity.ts:entries': 'the spoken language of a conversation',
  'thread-establishment/home-placement/home-placement-engine.ts:cells': 'one placement computation\'s grid',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts:semanticsByCuId': 'one establishment computation\'s inputs',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts:positionByCuId': 'one establishment computation\'s inputs',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts:committedTextByCuId': 'one establishment computation\'s inputs',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts:focusGroundingHandleIds': 'one establishment computation\'s inputs',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts:startedCuByFocusId': 'one establishment computation\'s inputs',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts:handleGrounding': 'one establishment computation\'s inputs',
  'thread-lifecycle/conversation-thread-lifecycle-establishment.service.ts:bindings': 'one establishment computation\'s inputs',
  'voice/call/gateway/live-call.gateway.ts:upgrades': 'connection-rate counters',
  'voice/call/live-call.clock-marks.ts:calls': 'clock marks per call',
  'voice/call/live-call.connection.ts:byCall': 'live connections',
  'voice/call/live-call.connection.ts:timers': 'timers',
  'voice/call/live-call.connection.ts:endingNotices': 'ending notice numbers',
  'voice/call/live-call.service.ts:live': 'live connections',
  'voice/call/testing/in-memory-call-authority.ts:held': 'test locks',
  'voice/call/testing/in-memory-call-authority.ts:timers': 'test timers',
  'voice/call-turn/call-reply.ts:waiters': 'waiters',
  'voice/call-turn/live-call-turn.engine.ts:replies': 'the call\'s replies in progress (each gathers its context per turn)',
  'voice/call-turn/live-call-turn.engine.ts:texts': 'text verdicts in progress',
  'voice/call-turn/live-call-turn.engine.ts:bargeInFollow': 'timers',
  'voice/live-note/live-voice-note.service.ts:entries': 'voice notes in progress',
  'voice/live-note/live-voice-note.service.ts:byUser': 'the person\'s note in progress',
  'voice/live-reply/live-reply.service.ts:replies': 'replies in progress (each gathers its context per turn)',
  'voice/live-reply/live-reply.service.ts:finalWaiters': 'waiters',
  'voice/live-reply/live-reply.service.ts:progressWaiters': 'waiters',
  'voice/speechmatics/speechmatics-realtime.adapter.ts:timers': 'timers',
  'voice/speechmatics/speechmatics-realtime.adapter.ts:namedTimers': 'timers',
  'voice/testing/fake-batch-transcription-jobs.ts:crashes': 'test crash plan',
  'voice/vertex-speech/testing/fake-vertex-speech.server.ts:open': 'test server sockets',
} as const;

const ROOT = join(__dirname, '..');
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : sources(path);
    return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') && !e.name.endsWith('.d.ts') ? [path] : [];
  });
}

describe('ISR-01 DEC-11 (0249): no API in-process cache keeps serving a forgotten Memory', () => {
  it('every class-level Map / Set / WeakMap is in the reviewed census, and none holds a Memory item or a Reading', () => {
    const found: string[] = [];
    for (const file of sources(ROOT)) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/(?:private (?:readonly )?|this\.)([A-Za-z_]+)\s*(?::[^=;\n]+)?=\s*new (?:Map|Set|WeakMap|WeakSet)\b/gu)) {
        found.push(`${relative(ROOT, file).replace(/\\/gu, '/')}:${m[1]}`);
      }
    }
    expect([...new Set(found)].sort()).toEqual(Object.keys(HOLDS).sort());
    for (const holds of Object.values(HOLDS)) expect(holds).not.toMatch(/\b(memory|memories|reading|readings)\b/iu);
  });

  // ISR-01 drill A1-P4 (§4.6 step 6): the census entries that hold something derived from the person's conversations are
  // purged at once by the person's command (pause, withdraw, FORGET, deletion, account erasure) through personCachePurge;
  // each cache's purge is proved in person-cache-purge.spec.ts (K2-K4), each command's in K5-K7 and the account erasure spec.
  it("A1-P4-K0 every census entry holding something derived from the person's conversations registers with the person cache purge", () => {
    const purged = ['conversation/live-call-capability-read.ts:kept', 'hypothesis/unified-retrieval.service.ts:memo', 'memory/active-knowledge-context.ts:kept',
      'memory/personal-reply-knowledge.service.ts:kept', 'model-router/retry-replay-brain-client.ts:answers', 'model-router/retry-replay-brain-client.ts:failures'];
    for (const entry of purged) {
      expect(Object.keys(HOLDS)).toContain(entry);
      const source = readFileSync(join(ROOT, entry.split(':')[0]!), 'utf8');
      expect(source.includes('personCachePurge.register(') || source.includes('purge?.register(')).toBe(true);
    }
  });

  it('no cache module of the API names Memory items (no LRU or cache library in the API)', () => {
    const offenders = sources(ROOT).filter((file) => /from ['"](lru-cache|node-cache|cache-manager|@nestjs\/cache-manager)['"]/u.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
