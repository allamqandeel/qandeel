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
  LoopbackOpenAIResponses, loopbackCompleted, loopbackTextDelta, type LoopbackBehaviour,
} from '../model-router/providers/openai/testing/loopback-openai-responses.server';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import type { LiveCallSpeechStream } from '../voice/call/live-call-speech.port';
import type { CallFailureLine, CallRecoveryLineId } from '../voice/call-turn/call-failure-line';
import { LiveCallConversationBinding } from '../voice/call-turn/live-call-conversation.port';
import { LiveCallTurnEngine } from '../voice/call-turn/live-call-turn.engine';
import { FakeCallRecognizer, numberedCallLines } from '../voice/call-turn/testing/fake-call-recognizer';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from '../voice/call-turn/testing/fake-call-synthesis';
import { FakeCallTurnChannel } from '../voice/call-turn/testing/fake-call-turn-channel';
import { InMemoryCallTurnStore } from '../voice/call-turn/testing/in-memory-call-turn-store';

/**
 * RECOVERY-01 Task 9.1 (T91-X1 evidence review): the production live-call integration proof. It lives beside the live
 * call's conversation, not under voice/, because it composes the router with the call engine (voice/ stays provider-free). Whole calls on the production
 * turn engine and the production reply service (Safety, context, guidance, the release guard) with the router the live
 * call composes - `OpenAIModelRouter.forLiveCall` over the real OpenAI SDK and a real socket - and only the provider (a
 * loopback endpoint), the speech provider, the recognizer, the store and the phone replaced. Real clock, production bounds
 * (2 000 ms first token, 5 000 ms whole). No network beyond 127.0.0.1, no OpenAI call, no paid call.
 *
 *   I1  a first-token stall before any content: the fresh request answers; the person hears the reply once, no line
 *   I2  partial content, then a stall: the released sentence is spoken once and kept (WITHHELD_TAIL); never a retry
 *   I3  the fresh request stalls too: the TIMEOUT line (CALL-R-03), never the UNKNOWN one; the call goes on
 *   I4  supersession: the person's next turn commits while the brain is stalled; the stalled reply is closed, not retried
 *   I5  barge-in after partial content: the reply stops, what was spoken stands, nothing is retried
 *
 * Each case also proves: one commit per utterance, one close per exchange, one ledger row per provider attempt, and every
 * released piece synthesized exactly once.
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

const LINE_BYTE: Readonly<Record<CallRecoveryLineId, number>> = { 'CALL-R-01': 0xf1, 'CALL-R-02': 0xf2, 'CALL-R-03': 0xf3, 'CALL-R-EN': 0xfe };
const FAILURE_LINE = Object.fromEntries(Object.entries(LINE_BYTE).map(([id, byte]) => [id, [0, 1, 2].map((i) => Buffer.from([byte, i]))])) as unknown as CallFailureLine;
const tagOf = (text: string): string => /T\d+[AB]/u.exec(text)?.[0] ?? 'UNTAGGED';

// The reply the brain streams for turn n: a delivery line and two tagged sentences (the guard releases the first early).
const sentenceA = (n: number) => `[[speech:ar-EG | warm, an easy smile]]\nأهلًا بك يا صديقي T${n}A. `;
const sentenceB = (n: number) => `قل لي أكثر عن يومك T${n}B.`;
const answers = (n: number): LoopbackBehaviour => ({
  kind: 'stream', headersAfterMs: 330, steps: [{ waitMs: 180 }, { event: loopbackTextDelta(sentenceA(n)) }, { waitMs: 60 }, { event: loopbackTextDelta(sentenceB(n)) }, { event: loopbackCompleted }],
});
const STALL: LoopbackBehaviour = { kind: 'stream', headersAfterMs: 330, steps: [{ hang: true }] };
const partialThenStall = (n: number): LoopbackBehaviour => ({
  kind: 'stream', headersAfterMs: 330, steps: [{ waitMs: 180 }, { event: loopbackTextDelta(sentenceA(n)) }, { waitMs: 60 }, { event: loopbackTextDelta('قل لي') }, { hang: true }],
});

const IDS = { userId: '00000000-0000-4000-8000-0000000000a9', callId: '00000000-0000-4000-8000-0000000000c9', sessionId: '00000000-0000-4000-8000-0000000000b9' };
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
  console.log(`T91-X1 live-call integration metrics: ${JSON.stringify(metrics)}`);
});
afterEach(() => { jest.restoreAllMocks(); provider.reset(); });

/** One call on the production engine and reply service, the brain on the real router, SDK and socket. */
class Call {
  readonly store = new InMemoryCallTurnStore();
  readonly synthesis = new FakeCallSynthesis();
  readonly settled: AiProviderCallSettleRecord[] = [];
  readonly engine: LiveCallTurnEngine;
  readonly channel: FakeCallTurnChannel;
  readonly stream: LiveCallSpeechStream;
  readonly committedAt = new Map<number, number>();
  readonly firstAudioAt = new Map<number, number>();
  clock = 0;

  constructor(from: number) {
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
    const binding = new LiveCallConversationBinding();
    const service = new LiveCallReplyService(binding, dataApi, new SafetyResponseGateService(), new BehavioralResponsePolicyService(), preferences, gatherer,
      new IntegratedContextBudgetAssemblerService(telemetry), OpenAIModelRouter.forLiveCall(telemetry, accounting, provider.fetch));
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
  /** How many times each tagged sentence was sent to speech. */
  synthesized(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const r of this.synthesis.requests) counts[tagOf(r.text)] = (counts[tagOf(r.text)] ?? 0) + 1;
    return counts;
  }

  /** The person says one utterance; resolves with its call turn index once committed. */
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

  /** Plays reply k's packets as they come (speech, then any line), until the server ends it. */
  async playOut(k: number): Promise<void> {
    let played = 0;
    await until(() => {
      const audio = this.audioOf(k);
      if (audio.length > 0 && !this.firstAudioAt.has(k)) this.firstAudioAt.set(k, Date.now());
      while (played < audio.length) {
        void this.stream.playout({ callTurnIndex: k, chunkSeq: audio[played]!.chunkSeq, playedMs: (audio[played]!.chunkSeq + 1) * 20 });
        played += 1;
      }
      return this.ends(k).length > 0;
    });
  }

  /** Commit → first reply audio packet (ms). */
  firstAudioMs(k: number): number | null {
    const committed = this.committedAt.get(k);
    const first = this.firstAudioAt.get(k);
    return committed === undefined || first === undefined ? null : first - committed;
  }

  ledger(): string[] { return this.settled.map((r) => `${r.outcome}/${r.end?.termination ?? '-'}/${r.end?.outputReceived ? 'output' : 'none'}`); }

  /** No utterance committed twice and every exchange closed exactly once (one assistant turn each). */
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

describe('RECOVERY-01 Task 9.1 (T91-X1) — the live call\'s brain on the production path, through the real SDK and socket', () => {
  jest.setTimeout(60_000);

  it('I1: a first-token stall before any content - the fresh request answers inside the budget; spoken once, one assistant turn, no line', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0); // the longest default pause (500 ms)
    const call = new Call(100);
    provider.next(answers(100));
    const k0 = await call.utter();
    await call.playOut(k0);
    provider.next(STALL, answers(101));
    const k1 = await call.utter();
    await call.playOut(k1);
    provider.next(answers(102));
    const k2 = await call.utter();
    await call.playOut(k2);

    // The person heard the reply, not a recovery line (before the correction: CALL-R-02, the UNKNOWN line, at ~2 s).
    expect([k0, k1, k2].map((k) => call.lineOf(k))).toEqual([null, null, null]);
    expect([k0, k1, k2].map((k) => call.state(k))).toEqual(['COMPLETE', 'COMPLETE', 'COMPLETE']);
    expect(call.heardText(k1)).toContain('T101A');
    expect(call.heardText(k1)).toContain('T101B');
    expect(call.synthesized()).toEqual({ T100A: 1, T100B: 1, T101A: 1, T101B: 1, T102A: 1, T102B: 1 });
    expect(call.ledger()).toEqual(['SUCCEEDED/COMPLETED/output', 'FAILED/TIMED_OUT/none', 'SUCCEEDED/COMPLETED/output', 'SUCCEEDED/COMPLETED/output']);
    call.expectNoDuplicates(3);
    const stalled = call.firstAudioMs(k1)!;
    // Stall (2 000) + pause (500) + headers and first sentence (~510) + speech: under the 5 000 ms budget.
    expect(stalled).toBeGreaterThan(2_500);
    expect(stalled).toBeLessThan(5_000);
    metrics.I1 = { firstAudioMs: { healthy: call.firstAudioMs(k0), afterStall: stalled, next: call.firstAudioMs(k2) }, providerRequests: 4 };
    await call.close();
  });

  it('I2: partial content, then a stall - the released sentence is spoken once and kept (WITHHELD_TAIL); no retry, no line; v1.4: the stall bound ends it 1 500 ms after the last text', async () => {
    const call = new Call(200);
    provider.next(partialThenStall(200));
    const k = await call.utter();
    await call.playOut(k);
    const endedMs = Date.now() - call.committedAt.get(k)!;
    expect(provider.requests).toHaveLength(1);
    expect(call.state(k)).toBe('WITHHELD_TAIL');
    expect(call.heardText(k)).toContain('T200A');
    expect(call.lineOf(k)).toBeNull();
    expect(call.synthesized()).toEqual({ T200A: 1 });
    expect(call.ledger()).toEqual(['FAILED/TIMED_OUT/output']);
    // Last text at ~570 ms after the request; the v1.4 stall bound (1 500 ms) ends the attempt at ~2 070 ms (was 5 000 ms whole).
    expect(endedMs).toBeGreaterThanOrEqual(2_000);
    expect(endedMs).toBeLessThan(3_000);
    provider.next(answers(201));
    const next = await call.utter();
    await call.playOut(next);
    expect(call.state(next)).toBe('COMPLETE');
    call.expectNoDuplicates(2);
    metrics.I2 = { firstAudioMs: call.firstAudioMs(k), replyEndMs: endedMs };
    await call.close();
  });

  it('I3: the fresh request stalls too - the TIMEOUT line (CALL-R-03), never the UNKNOWN line; the next turn is answered', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const call = new Call(300);
    provider.next(STALL, STALL);
    const k = await call.utter();
    await call.playOut(k);
    const lineMs = call.firstAudioMs(k);
    expect(provider.requests).toHaveLength(2);
    expect(call.state(k)).toBe('FAILED');
    expect(call.lineOf(k)).toBe('CALL-R-03');
    expect(call.heardText(k)).not.toMatch(/T\d+[AB]/u);
    expect(call.ledger()).toEqual(['FAILED/TIMED_OUT/none', 'FAILED/TIMED_OUT/none']);
    expect(lineMs).toBeGreaterThan(4_400);
    expect(lineMs).toBeLessThan(5_200);
    provider.next(answers(301));
    const next = await call.utter();
    await call.playOut(next);
    expect(call.state(next)).toBe('COMPLETE');
    call.expectNoDuplicates(2);
    metrics.I3 = { lineMs };
    await call.close();
  });

  it('I4: supersession - the person\'s next turn commits while the brain is stalled; the stalled reply is closed, never retried, no line', async () => {
    const call = new Call(400);
    provider.next(STALL, answers(401));
    const k1 = await call.utter();
    await until(() => provider.requests.length === 1);
    await new Promise((resolve) => setTimeout(resolve, 700)); // the brain is waiting (headers at 330 ms, no text)
    const k2 = await call.utter(); // the next committed turn closes k1 (N1)
    await until(() => call.ends(k1).length > 0);
    await call.playOut(k2);
    await new Promise((resolve) => setTimeout(resolve, 2_500)); // past k1's first-token bound and pause: nothing follows
    expect(provider.requests).toHaveLength(2); // k1's one stalled request, k2's answer: k1 was never retried
    expect(call.lineOf(k1)).toBeNull();
    expect(call.audioOf(k1)).toEqual([]);
    expect(call.state(k2)).toBe('COMPLETE');
    expect(call.ledger()).toEqual(['FAILED/CANCELLED/none', 'SUCCEEDED/COMPLETED/output']);
    call.expectNoDuplicates(2);
    metrics.I4 = { supersededAfterMs: call.committedAt.get(k2)! - call.committedAt.get(k1)!, closed: call.ends(k1)[0]?.deliveryState ?? null };
    await call.close();
  });

  it('I5: barge-in after partial content - the reply stops at once, what was spoken stands, nothing is retried or spoken twice', async () => {
    const call = new Call(500);
    provider.next(partialThenStall(500), answers(501));
    const k = await call.utter();
    await until(() => call.audioOf(k).length > 0);
    for (const packet of call.audioOf(k)) void call.stream.playout({ callTurnIndex: k, chunkSeq: packet.chunkSeq, playedMs: (packet.chunkSeq + 1) * 20 });
    await call.speak('loud', 100);
    expect(await call.stream.bargeIn({ callTurnIndex: k, captureMs: call.clock })).toBe('APPLIED');
    await call.speak('quiet', 1_000);
    await until(() => call.ends(k).length > 0);
    await until(() => call.committedUser().length === 2);
    const next = call.committedUser()[1]!.callTurnIndex;
    await call.playOut(next);
    expect(call.ends(k)[0]).toMatchObject({ deliveryState: 'INTERRUPTED' });
    expect(provider.requests).toHaveLength(2);
    expect(call.lineOf(k)).toBeNull();
    expect(call.synthesized()).toEqual({ T500A: 1, T501A: 1, T501B: 1 });
    expect(call.ledger()).toEqual(['FAILED/CANCELLED/output', 'SUCCEEDED/COMPLETED/output']);
    call.expectNoDuplicates(2);
    await call.close();
  });
});
