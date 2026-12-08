import { AiProviderCallAccounting, type AiProviderCallSettleRecord } from '../ai-usage/ai-provider-call-accounting';
import { BehavioralResponsePolicyService } from './behavioral-response-policy.service';
import { LiveCallReplyService } from './live-call-reply.service';
import { SafetyResponseGateService } from './safety-response-gate.service';
import type { SupabaseDataApiService } from './supabase-data-api.service';
import type { HypothesisReasoningContextService } from '../hypothesis/hypothesis-reasoning-context.service';
import { BoundedForegroundIntelligenceGathererService } from '../intelligence-runtime/bounded-foreground-intelligence-gatherer.service';
import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';
import type { InteractionPreferencesRepository } from '../interaction-preferences/interaction-preferences.repository';
import { InteractionPreferencesService } from '../interaction-preferences/interaction-preferences.service';
import type { MemoryRetrieverService } from '../memory/memory-retriever.service';
import { OpenAIModelRouter } from '../model-router/providers/openai/openai-model-router';
import {
  LoopbackOpenAIResponses, loopbackCompleted, loopbackIncomplete, loopbackTextDelta, type LoopbackBehaviour,
} from '../model-router/providers/openai/testing/loopback-openai-responses.server';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import type { ReplyIntentsRepository } from '../reply-intents/reply-intents.repository';
import { ReplyIntentsService } from '../reply-intents/reply-intents.service';
import type { LiveCallSpeechStream } from '../voice/call/live-call-speech.port';
import type { CallFailureLine, CallRecoveryLineId } from '../voice/call-turn/call-failure-line';
import { LiveCallConversationBinding } from '../voice/call-turn/live-call-conversation.port';
import { LiveCallTurnEngine } from '../voice/call-turn/live-call-turn.engine';
import { FakeCallRecognizer, numberedCallLines } from '../voice/call-turn/testing/fake-call-recognizer';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from '../voice/call-turn/testing/fake-call-synthesis';
import { FakeCallTurnChannel } from '../voice/call-turn/testing/fake-call-turn-channel';
import { InMemoryCallTurnStore } from '../voice/call-turn/testing/in-memory-call-turn-store';

/**
 * RECOVERY-01 Task 9.1 (T91-X2, directive v1.2 §3) — Task 9's reply intent channel on Task 9.1's live call, on the
 * combined candidate (Task 9 78e7be55 + Task 9.1 e1b689ce). Production engine, production reply service, the real Task 9
 * intent parser inside the real release guard, the real ReplyIntentsService (its validators against the ONE catalogue),
 * the router the call composes (`forLiveCall`, real OpenAI SDK, real socket to a loopback endpoint). Replaced: the
 * provider, the speech provider, the recognizer, the store, the phone and the 0233 repository (its writes are recorded,
 * DB behaviour is proven separately on PostgreSQL). Real clock, production bounds. No network beyond 127.0.0.1, no paid call.
 *
 *   X2-01 a valid action at the end: spoken exactly as without it; recorded once; no marker in any audible or stored text
 *   X2-02 an action and a preference, split across deltas: removed whole; both reach the ledger once
 *   X2-03 an unknown action kind: removed, never acted on (not prepared); the speech is untouched
 *   X2-04 an opener never closed (rule 3): the reply before it is delivered whole; counted as rejected
 *   X2-05 an opener inside a word (Task 9's fail-closed rule): what this costs the call, measured
 *   X2-06 the 160-token call bound cuts a marker: the words before it are delivered whole (the T91-X2 correction)
 *   X2-07 the ledger write fails: the call goes on, the next turn is answered
 *   X2-08 the ledger write is slow: what it delays, measured
 *   X2-09 the capability read is slow, or fails: what it delays, measured; never the reply's failure
 *   X2-10 a first-token stall, then an answer with an action: one record, from the answer only
 *   X2-11 barge-in after the reply was generated with an action: the reply is INTERRUPTED; the record exists (the 0233
 *         delivery check, not the call, keeps an unheard action unopenable)
 *   X2-12 partial content, then a stall before the marker: no record
 */

const FRAME = 640;
const loud = (): Buffer => {
  const pcm = Buffer.alloc(FRAME);
  for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2);
  return pcm;
};
const quiet = (): Buffer => Buffer.alloc(FRAME);

async function until(condition: () => boolean, ms = 12_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('CONDITION_NOT_MET');
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const LINE_BYTE: Readonly<Record<CallRecoveryLineId, number>> = { 'CALL-R-01': 0xf1, 'CALL-R-02': 0xf2, 'CALL-R-03': 0xf3, 'CALL-R-EN': 0xfe };
const FAILURE_LINE = Object.fromEntries(Object.entries(LINE_BYTE).map(([id, byte]) => [id, [0, 1, 2].map((i) => Buffer.from([byte, i]))])) as unknown as CallFailureLine;
const tagOf = (text: string): string => /T\d+[AB]/u.exec(text)?.[0] ?? 'UNTAGGED';
const MARKUP = /\[\[|\]\]|act:|pref:|said:/u;

const sentenceA = (n: number) => `[[speech:ar-EG | warm, an easy smile]]\nأهلًا بك يا صديقي T${n}A. `;
const sentenceB = (n: number) => `قل لي أكثر عن يومك T${n}B.`;
const ACT = '\n[[act:OPEN_MY_WORLD]]';
const reply = (n: number, ...tail: string[]): LoopbackBehaviour => ({
  kind: 'stream', headersAfterMs: 330,
  steps: [{ waitMs: 180 }, { event: loopbackTextDelta(sentenceA(n)) }, { waitMs: 60 }, { event: loopbackTextDelta(sentenceB(n)) },
    ...tail.flatMap((delta) => [{ waitMs: 20 }, { event: loopbackTextDelta(delta) }]), { event: loopbackCompleted }],
});
const STALL: LoopbackBehaviour = { kind: 'stream', headersAfterMs: 330, steps: [{ hang: true }] };

const IDS = { userId: '00000000-0000-4000-8000-0000000000a9', callId: '00000000-0000-4000-8000-0000000000c9', sessionId: '00000000-0000-4000-8000-0000000000b9' };
const GATES_OPEN = [{ shared_invitation: true, shared_birth: true, replay_creation: true, voice_notes: true, live_call: true, introductions: true, public_entry: true, topics: [] }];
const RECORDED = [{ outcome: 'RECORDED', action_kind: null, action_params: null, action_state: null, resolution: null, preference_outcomes: [], action_not_prepared: false }];

const provider = new LoopbackOpenAIResponses();
const ENV = { OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'loopback-test-only' };
const saved: Record<string, string | undefined> = {};
const metrics: Record<string, unknown> = {};

beforeAll(async () => {
  for (const [name, value] of Object.entries(ENV)) { saved[name] = process.env[name]; process.env[name] = value; }
  await provider.start();
});
afterAll(async () => {
  await provider.stop();
  for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  console.log(`T91-X2 live-call reply-intent metrics: ${JSON.stringify(metrics)}`);
});
afterEach(() => { jest.restoreAllMocks(); provider.reset(); });

interface RepositoryBehaviour {
  availabilityDelayMs?: number;
  availabilityFails?: boolean;
  recordDelayMs?: number;
  recordFails?: boolean;
}

/** One call on the production engine and reply service with Task 9's reply intents service over a recording repository. */
class Call {
  readonly store = new InMemoryCallTurnStore();
  readonly synthesis = new FakeCallSynthesis();
  readonly settled: AiProviderCallSettleRecord[] = [];
  readonly engine: LiveCallTurnEngine;
  readonly channel: FakeCallTurnChannel;
  readonly stream: LiveCallSpeechStream;
  readonly committedAt = new Map<number, number>();
  readonly firstAudioAt = new Map<number, number>();
  readonly firstSpeechRequestAt = new Map<number, number>();
  readonly endAt = new Map<number, number>();
  readonly records: Array<{ action: unknown; preferences: unknown; attempted: boolean; at: number }> = [];
  clock = 0;

  constructor(from: number, readonly repo: RepositoryBehaviour = {}) {
    const correlation = new CorrelationService();
    const telemetry = new TelemetryService(correlation);
    const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async (record) => { this.settled.push(record); } });
    const dataApi = { request: jest.fn(async () => []) } as unknown as SupabaseDataApiService;
    const gatherer = new BoundedForegroundIntelligenceGathererService(
      { retrieve: jest.fn().mockResolvedValue([]) } as unknown as MemoryRetrieverService,
      { build: jest.fn().mockResolvedValue({ coverageState: 'EMPTY', candidateHypothesisCount: 0 }) } as unknown as HypothesisReasoningContextService,
      correlation, telemetry,
    );
    const preferences = new InteractionPreferencesService({ read: jest.fn().mockResolvedValue([]) } as unknown as InteractionPreferencesRepository);
    const repository = {
      availability: async () => {
        if (repo.availabilityDelayMs) await sleep(repo.availabilityDelayMs);
        if (repo.availabilityFails) throw new Error('AVAILABILITY_UNREADABLE');
        return GATES_OPEN;
      },
      record: async (_user: string, _turn: string, action: unknown, prefs: unknown, _version: number, attempted: boolean) => {
        this.records.push({ action, preferences: prefs, attempted, at: Date.now() });
        if (repo.recordDelayMs) await sleep(repo.recordDelayMs);
        if (repo.recordFails) throw new Error('LEDGER_UNAVAILABLE');
        return RECORDED;
      },
    } as unknown as ReplyIntentsRepository;
    const binding = new LiveCallConversationBinding();
    const service = new LiveCallReplyService(binding, dataApi, new SafetyResponseGateService(), new BehavioralResponsePolicyService(), preferences, gatherer,
      new IntegratedContextBudgetAssemblerService(telemetry), OpenAIModelRouter.forLiveCall(telemetry, accounting, provider.fetch), null,
      new ReplyIntentsService(repository));
    service.onModuleInit();
    const recognizer = new FakeCallRecognizer(numberedCallLines({ from }), { finalDelayMs: 2 });
    this.engine = new LiveCallTurnEngine(this.store, binding, recognizer, fakeCallSynthesisRoute(this.synthesis), telemetry, undefined, FAILURE_LINE);
    this.channel = new FakeCallTurnChannel(IDS.userId, IDS.callId, IDS.sessionId, 1);
    this.channel.userEndMs = 3_600_000;
    this.stream = this.engine.open(this.channel);
  }

  async speak(kind: 'loud' | 'quiet', ms: number): Promise<void> {
    for (let t = 0; t < ms; t += 20) {
      this.channel.captureMs = this.clock;
      this.stream.push(kind === 'loud' ? loud() : quiet(), this.clock);
      this.clock += 20;
      await new Promise((resolve) => setImmediate(resolve));
    }
  }

  committedUser() { return this.channel.of('TURN_COMMITTED').filter((m) => m.role === 'USER'); }
  ends(k: number) { return this.channel.of('REPLY_END').filter((e) => e.callTurnIndex === k); }
  audioOf(k: number) { return this.channel.replyAudio.filter((a) => a.callTurnIndex === k); }
  lineOf(k: number): CallRecoveryLineId | null {
    const byte = this.audioOf(k).map((a) => a.packet[0]).find((b) => b !== undefined && b >= 0xf1);
    return (Object.entries(LINE_BYTE).find(([, b]) => b === byte)?.[0] as CallRecoveryLineId | undefined) ?? null;
  }
  state(k: number): string | undefined { return this.store.exchanges.find((e) => e.index === k)?.closed?.deliveryState; }
  heardText(k: number): string { return this.store.exchanges.find((e) => e.index === k)?.closed?.text ?? ''; }
  synthesized(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const r of this.synthesis.requests) counts[tagOf(r.text)] = (counts[tagOf(r.text)] ?? 0) + 1;
    return counts;
  }

  async utter(): Promise<number> {
    const before = this.committedUser().length;
    await this.speak('loud', 400);
    await this.speak('quiet', 1_000);
    await until(() => this.committedUser().length === before + 1);
    const k = this.committedUser()[before]!.callTurnIndex;
    this.committedAt.set(k, Date.now());
    provider.mark();
    return k;
  }

  async playOut(k: number, speechBefore = this.synthesis.requests.length): Promise<void> {
    let played = 0;
    await until(() => {
      const audio = this.audioOf(k);
      if (this.synthesis.requests.length > speechBefore && !this.firstSpeechRequestAt.has(k)) this.firstSpeechRequestAt.set(k, Date.now());
      if (audio.length > 0 && !this.firstAudioAt.has(k)) this.firstAudioAt.set(k, Date.now());
      while (played < audio.length) {
        void this.stream.playout({ callTurnIndex: k, chunkSeq: audio[played]!.chunkSeq, playedMs: (audio[played]!.chunkSeq + 1) * 20 });
        played += 1;
      }
      const ended = this.ends(k).length > 0;
      if (ended && !this.endAt.has(k)) this.endAt.set(k, Date.now());
      return ended;
    });
  }

  /** One utterance and its reply, played out; the timings from the commit. */
  async turn(): Promise<{ k: number; firstSpeechMs: number; firstAudioMs: number; endMs: number }> {
    const speechBefore = this.synthesis.requests.length;
    const k = await this.utter();
    await this.playOut(k, speechBefore);
    const at = this.committedAt.get(k)!;
    return { k, firstSpeechMs: this.firstSpeechRequestAt.get(k)! - at, firstAudioMs: this.firstAudioAt.get(k)! - at, endMs: this.endAt.get(k)! - at };
  }

  ledger(): string[] { return this.settled.map((r) => `${r.outcome}/${r.end?.termination ?? '-'}`); }

  /** Nothing of the intent channel reached speech, the stored (heard) text, or the phone. */
  expectNoMarkup(): void {
    for (const r of this.synthesis.requests) expect(r.text).not.toMatch(MARKUP);
    for (const e of this.store.exchanges) expect(e.closed?.text ?? '').not.toMatch(MARKUP);
    expect(JSON.stringify(this.channel.of('TURN_COMMITTED'))).not.toMatch(MARKUP);
  }

  expectNoDuplicates(utterances: number): void {
    expect(this.store.commits).toHaveLength(utterances);
    expect(new Set(this.store.commits.map((c) => c.content)).size).toBe(utterances);
    for (const exchange of this.store.exchanges) expect(this.ends(exchange.index).length).toBeLessThanOrEqual(1);
    for (const [tag, count] of Object.entries(this.synthesized())) expect([tag, count]).toEqual([tag, 1]);
  }

  async close(): Promise<void> {
    await this.stream.drain();
    this.stream.close();
  }
}

describe('RECOVERY-01 Task 9.1 (T91-X2) — Task 9\'s reply intents on the live call, combined candidate, real SDK and socket', () => {
  jest.setTimeout(60_000);

  it('X2-01: a valid action at the end - spoken exactly as without it, the same first audio; recorded once; no marker anywhere', async () => {
    const call = new Call(100);
    // A first turn warms the process (its first socket, its first SSE parse), so the two turns compared below are both
    // warm: the comparison is between the action and no action, not between a cold and a warm turn. Same ±150 ms bound.
    provider.next(reply(99));
    await call.turn();
    provider.next(reply(100));
    const plain = await call.turn();
    provider.next(reply(101, ACT));
    const withAction = await call.turn();

    expect([call.state(plain.k), call.state(withAction.k)]).toEqual(['COMPLETE', 'COMPLETE']);
    expect(call.heardText(withAction.k)).toContain('T101A');
    expect(call.heardText(withAction.k)).toContain('T101B');
    expect(call.synthesized()).toEqual({ T99A: 1, T99B: 1, T100A: 1, T100B: 1, T101A: 1, T101B: 1 });
    // Task 8: the delivery line still directs the first piece of both replies (a performance hint, never spoken).
    const hints = call.synthesis.requests.filter((r) => /T10[01]A/u.test(r.text)).map((r) => r.hint);
    expect(hints[0]).not.toBeNull();
    expect(hints[1]).toEqual(hints[0]);
    expect(call.records).toEqual([{ action: { kind: 'OPEN_MY_WORLD', params: {} }, preferences: [], attempted: true, at: expect.any(Number) }]);
    call.expectNoMarkup();
    call.expectNoDuplicates(3);
    // The marker after the last sentence does not hold the reply's speech back.
    expect(Math.abs(withAction.firstAudioMs - plain.firstAudioMs)).toBeLessThan(150);
    metrics.X2_01 = { plain, withAction };
    await call.close();
  });

  it('X2-02: an action and a preference, split across deltas - removed whole; both reach the ledger once', async () => {
    const call = new Call(200);
    provider.next(reply(200, '\n[[ac', 't:OPEN_MY_W', 'ORLD]]\n[[pref:REPLY_LENGTH=ALWAYS', '_BRIEF | said: خليك مختصر]]'));
    const t = await call.turn();
    expect(call.state(t.k)).toBe('COMPLETE');
    expect(call.synthesized()).toEqual({ T200A: 1, T200B: 1 });
    expect(call.records).toHaveLength(1);
    expect(call.records[0]).toMatchObject({ action: { kind: 'OPEN_MY_WORLD' }, preferences: [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', said: 'خليك مختصر' }], attempted: true });
    call.expectNoMarkup();
    call.expectNoDuplicates(1);
    metrics.X2_02 = t;
    await call.close();
  });

  it('X2-03: an unknown action kind - removed, never acted on (not prepared); the speech is untouched', async () => {
    const call = new Call(300);
    provider.next(reply(300, '\n[[act:LAUNCH_EVERYTHING | now: yes]]'));
    const t = await call.turn();
    expect(call.state(t.k)).toBe('COMPLETE');
    expect(call.synthesized()).toEqual({ T300A: 1, T300B: 1 });
    expect(call.records).toEqual([{ action: null, preferences: [], attempted: true, at: expect.any(Number) }]);
    call.expectNoMarkup();
    metrics.X2_03 = t;
    await call.close();
  });

  it('X2-04: an opener never closed (rule 3) - the reply before it is delivered whole; counted as rejected, not prepared', async () => {
    const call = new Call(400);
    provider.next(reply(400, '\n[[act:PUBLIC_DRAFT | title: يومي'));
    const t = await call.turn();
    expect(call.state(t.k)).toBe('COMPLETE');
    expect(call.heardText(t.k)).toContain('T400B');
    expect(call.synthesized()).toEqual({ T400A: 1, T400B: 1 });
    expect(call.records).toEqual([{ action: null, preferences: [], attempted: true, at: expect.any(Number) }]);
    call.expectNoMarkup();
    metrics.X2_04 = t;
    await call.close();
  });

  it('X2-05: an opener inside a word (Task 9 fails it closed) - measured: what the person hears and what follows', async () => {
    const call = new Call(500);
    provider.next(reply(500, 'كلمة[[act:OPEN_MY_WORLD]]ثانية'));
    const t = await call.turn();
    provider.next(reply(501));
    const next = await call.turn();
    metrics.X2_05 = { state: call.state(t.k), heard: { A: call.heardText(t.k).includes('T500A'), B: call.heardText(t.k).includes('T500B') }, line: call.lineOf(t.k), records: call.records.length, t, next: call.state(next.k) };
    // Never a marker spoken or stored, never a record, and the call goes on.
    call.expectNoMarkup();
    expect(call.records).toEqual([]);
    expect(call.state(next.k)).toBe('COMPLETE');
    expect(call.heardText(t.k)).toContain('T500A');
    await call.close();
  });

  it('X2-06: the 160-token call bound cuts a marker - the words before it are delivered whole; nothing is prepared', async () => {
    const cutMarker = (n: number, reason: string): LoopbackBehaviour => ({
      kind: 'stream', headersAfterMs: 330,
      steps: [{ waitMs: 180 }, { event: loopbackTextDelta(sentenceA(n)) }, { waitMs: 60 }, { event: loopbackTextDelta(sentenceB(n)) },
        { waitMs: 20 }, { event: loopbackTextDelta('\n[[act:PUBLIC_DRAFT | title: يومي | text: كان يومًا طويلًا') }, { event: loopbackIncomplete(reason) }],
    });
    const call = new Call(600);
    provider.next(cutMarker(600, 'max_output_tokens'));
    const t = await call.turn();
    // Before the T91-X2 correction: WITHHELD_TAIL, T600B never spoken (record §18).
    expect(call.state(t.k)).toBe('COMPLETE');
    expect(call.heardText(t.k)).toContain('T600A');
    expect(call.heardText(t.k)).toContain('T600B');
    expect(call.lineOf(t.k)).toBeNull();
    expect(call.records).toEqual([{ action: null, preferences: [], attempted: true, at: expect.any(Number) }]);
    // The provider's own account stays what it was: an incomplete response.
    expect(call.ledger()).toEqual(['FAILED/INCOMPLETE']);
    // A filtered response is never completed this way: it stays withheld after the released sentence.
    provider.next(cutMarker(601, 'content_filter'));
    const filtered = await call.turn();
    expect(call.state(filtered.k)).toBe('WITHHELD_TAIL');
    expect(call.heardText(filtered.k)).not.toContain('T601B');
    expect(call.records).toHaveLength(1);
    provider.next(reply(602));
    const next = await call.turn();
    expect(call.state(next.k)).toBe('COMPLETE');
    call.expectNoMarkup();
    call.expectNoDuplicates(3);
    metrics.X2_06 = { cut: t, filtered: filtered.k, ledger: call.ledger() };
    await call.close();
  });

  it('X2-07: the ledger write fails - the reply stands COMPLETE, the call goes on, the next turn is answered', async () => {
    const call = new Call(700, { recordFails: true });
    provider.next(reply(700, ACT));
    const t = await call.turn();
    provider.next(reply(701, ACT));
    const next = await call.turn();
    expect([call.state(t.k), call.state(next.k)]).toEqual(['COMPLETE', 'COMPLETE']);
    expect(call.lineOf(t.k)).toBeNull();
    expect(call.records).toHaveLength(2);
    call.expectNoMarkup();
    call.expectNoDuplicates(2);
    metrics.X2_07 = { t, next };
    await call.close();
  });

  it('X2-08: the ledger write is slow (2 000 ms) - measured: the reply\'s speech is not delayed; what its end waits for', async () => {
    const call = new Call(800, { recordDelayMs: 2_000 });
    provider.next(reply(800));
    const plain = await call.turn();
    provider.next(reply(801, ACT));
    const slow = await call.turn();
    provider.next(reply(802));
    const after = await call.turn();
    expect([call.state(plain.k), call.state(slow.k), call.state(after.k)]).toEqual(['COMPLETE', 'COMPLETE', 'COMPLETE']);
    expect(Math.abs(slow.firstAudioMs - plain.firstAudioMs)).toBeLessThan(150);
    call.expectNoDuplicates(3);
    metrics.X2_08 = { plain, slow, after, endDelayMs: slow.endMs - plain.endMs };
    await call.close();
  });

  it('X2-09: the capability read is slow (1 500 ms), then fails - measured: what it delays; never the reply\'s failure', async () => {
    const slow = new Call(900, { availabilityDelayMs: 1_500 });
    provider.next(reply(900, ACT));
    const t = await slow.turn();
    expect(slow.state(t.k)).toBe('COMPLETE');
    await slow.close();
    const failing = new Call(910, { availabilityFails: true });
    // A gated kind (introductions): with the read failed its capability is UNKNOWN, never AVAILABLE.
    provider.next(reply(910, '\n[[act:OPEN_INTRODUCTIONS]]'));
    const f = await failing.turn();
    expect(failing.state(f.k)).toBe('COMPLETE');
    // UNKNOWN capabilities: the action is never prepared (NOT_AVAILABLE), the speech is whole.
    expect(failing.records).toEqual([{ action: null, preferences: [], attempted: true, at: expect.any(Number) }]);
    expect(failing.synthesized()).toEqual({ T910A: 1, T910B: 1 });
    metrics.X2_09 = { slowRead: t, failedRead: f };
    await failing.close();
  });

  it('X2-10: a first-token stall, then an answer with an action - the retry answers; one record, from the answer only', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const call = new Call(1000);
    provider.next(STALL, reply(1000, ACT));
    const t = await call.turn();
    expect(call.state(t.k)).toBe('COMPLETE');
    expect(provider.requests).toHaveLength(2);
    expect(call.records).toHaveLength(1);
    expect(call.records[0]).toMatchObject({ action: { kind: 'OPEN_MY_WORLD' }, attempted: true });
    expect(call.ledger()).toEqual(['FAILED/TIMED_OUT', 'SUCCEEDED/COMPLETED']);
    call.expectNoMarkup();
    call.expectNoDuplicates(1);
    metrics.X2_10 = t;
    await call.close();
  });

  it('X2-11: barge-in after the reply was generated with an action - INTERRUPTED; the record exists, its delivery is the 0233 gate\'s', async () => {
    const call = new Call(1100);
    provider.next(reply(1100, ACT));
    const k = await call.utter();
    await until(() => call.records.length === 1 && call.audioOf(k).length > 0);
    void call.stream.playout({ callTurnIndex: k, chunkSeq: call.audioOf(k)[0]!.chunkSeq, playedMs: 20 });
    await call.speak('loud', 100);
    expect(await call.stream.bargeIn({ callTurnIndex: k, captureMs: call.clock })).toBe('APPLIED');
    const audioAtBargeIn = call.audioOf(k).length;
    await call.speak('quiet', 1_000);
    await until(() => call.ends(k).length > 0 && call.committedUser().length === 2);
    // Nothing of the reply reaches the phone after the barge-in; the exchange closes INTERRUPTED at what was heard.
    expect(call.audioOf(k)).toHaveLength(audioAtBargeIn);
    expect(call.ends(k)[0]).toMatchObject({ deliveryState: 'INTERRUPTED' });
    expect(call.state(k)).toBe('INTERRUPTED');
    expect(call.heardText(k)).not.toContain('T1100B');
    expect(call.records).toHaveLength(1);
    call.expectNoMarkup();
    metrics.X2_11 = { audioPacketsAtBargeIn: audioAtBargeIn, after: call.audioOf(k).length, heardB: call.heardText(k).includes('T1100B') };
    await call.close();
  });

  it('X2-12: partial content, then a stall before the marker - WITHHELD_TAIL, no record, nothing retried', async () => {
    const call = new Call(1200);
    provider.next({ kind: 'stream', headersAfterMs: 330, steps: [{ waitMs: 180 }, { event: loopbackTextDelta(sentenceA(1200)) }, { waitMs: 60 }, { event: loopbackTextDelta('قل لي') }, { hang: true }] });
    const t = await call.turn();
    expect(call.state(t.k)).toBe('WITHHELD_TAIL');
    expect(provider.requests).toHaveLength(1);
    expect(call.records).toEqual([]);
    call.expectNoMarkup();
    metrics.X2_12 = t;
    await call.close();
  });
});
