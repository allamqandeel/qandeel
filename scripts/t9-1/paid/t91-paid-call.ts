/**
 * RECOVERY-01 Task 9.1 (CALL-RELIABILITY-CLOSURE-01) — Real Provider Validation Authorization v1.3 (Product Owner, 2026-12-08):
 * the ONE paid-validation harness (operator-only; never a CI step; never imported by production code). Started only by
 * t91-paid-launch.mjs, under t91-paid-guard.cjs (one cumulative ledger, USD 2.00 hard cap, phase subcaps, reservations before
 * every request). Synthetic data only (t91-conversations.ts): no real person, Memory, conversation or account.
 *
 * What runs is PRODUCTION code, composed as the live call composes it:
 *   - LiveCallTurnEngine + LiveCallReplyService (Safety gate, behavioural policy, preferences, the bounded foreground gatherer,
 *     the ONE context budget assembler, Task 9's ReplyIntentsService, QANDEEL's self-knowledge and capability knowledge);
 *   - OpenAIModelRouter.forLiveCall over the production keep-alive transport liveCallFetch() (v1.4: the production LIVE_REPLY_COMPLETION - 320 speech + 704 action-reserve tokens, first token 2 s, 1.5 s stall,
 *     15 s ceiling - and the CTKL-01 bounded retry), every request through the guard's wrap();
 *   - phase B: the production speech route exactly as voice.module.ts builds it (VertexSpeechAdapter over liveCallFetch(),
 *     ADC, ONE shared SpeechAdmissionGuard(VERTEX_SPEECH_LIMITS), segmentTimeoutMs, speechRetryDelayMs), Cruz voice, and the
 *     installed recovery lines (callFailureLine(loadCallRecoveryLines())).
 * Replaced (documented limits): the recognizer (a scripted FINAL per utterance: Speechmatics is not exercised), the phone
 * (a channel that plays the reply out in real time), the call-turn store (in memory; 0190 is proven on PostgreSQL), the data
 * API reads (served from that store as 0190's functions shape them), Memory (the synthetic person's six items), Hypothesis
 * (EMPTY), the preference and reply-intent repositories (recorded; DB behaviour proven separately). Phase A's speech is the
 * deterministic fake (Luna is the subject); phase B's is real.
 *
 * T91_STAGE: selftest | luna (phase A) | luna-diag (phase A) | truncation (phase A, v1.4) | combined (phase B) | lines (phase B).
 * Nothing secret is printed or written: no key, token or header. The synthetic texts (prompts and replies) are written to
 * the out directory (outside the repository) because the 160-token and meaning-loss review needs them.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { AiProviderCallAccounting, type AiProviderCallSettleRecord } from '../../../apps/api/src/ai-usage/ai-provider-call-accounting';
import { BehavioralResponsePolicyService } from '../../../apps/api/src/conversation/behavioral-response-policy.service';
import { LiveCallReplyService } from '../../../apps/api/src/conversation/live-call-reply.service';
import { SafetyResponseGateService } from '../../../apps/api/src/conversation/safety-response-gate.service';
import type { SupabaseDataApiService } from '../../../apps/api/src/conversation/supabase-data-api.service';
import type { HypothesisReasoningContextService } from '../../../apps/api/src/hypothesis/hypothesis-reasoning-context.service';
import { liveCallFetch, liveCallKeepAliveFetch } from '../../../apps/api/src/http-transport/live-call-keep-alive-fetch';
import { BoundedForegroundIntelligenceGathererService } from '../../../apps/api/src/intelligence-runtime/bounded-foreground-intelligence-gatherer.service';
import { IntegratedContextBudgetAssemblerService } from '../../../apps/api/src/intelligence-runtime/integrated-context-budget-assembler.service';
import type { InteractionPreferencesRepository } from '../../../apps/api/src/interaction-preferences/interaction-preferences.repository';
import { InteractionPreferencesService } from '../../../apps/api/src/interaction-preferences/interaction-preferences.service';
import type { MemoryRetrieverService } from '../../../apps/api/src/memory/memory-retriever.service';
import { createOpenAIClient } from '../../../apps/api/src/model-router/providers/openai/openai-client';
import { OpenAIModelRouter } from '../../../apps/api/src/model-router/providers/openai/openai-model-router';
import { LoopbackOpenAIResponses, loopbackCompleted, loopbackTextDelta } from '../../../apps/api/src/model-router/providers/openai/testing/loopback-openai-responses.server';
import { CorrelationService } from '../../../apps/api/src/observability/correlation.service';
import { TelemetryService } from '../../../apps/api/src/observability/telemetry.service';
import type { ReplyIntentsRepository } from '../../../apps/api/src/reply-intents/reply-intents.repository';
import { ReplyIntentsService } from '../../../apps/api/src/reply-intents/reply-intents.service';
import { composeSpeechStyle } from '../../../apps/api/src/speech-rendering/speech-performance';
import type { LiveCallSpeechStream } from '../../../apps/api/src/voice/call/live-call-speech.port';
import { callFailureLine, loadCallRecoveryLines, type CallFailureLine } from '../../../apps/api/src/voice/call-turn/call-failure-line';
import { LiveCallConversationBinding, type LiveCallConversation, type LiveCallReplyOutcome, type LiveCallReplyRequest } from '../../../apps/api/src/voice/call-turn/live-call-conversation.port';
import { LiveCallTurnEngine, type CallTurnObservation } from '../../../apps/api/src/voice/call-turn/live-call-turn.engine';
import { FakeCallRecognizer } from '../../../apps/api/src/voice/call-turn/testing/fake-call-recognizer';
import { FakeCallSynthesis, fakeCallSynthesisRoute } from '../../../apps/api/src/voice/call-turn/testing/fake-call-synthesis';
import { FakeCallTurnChannel } from '../../../apps/api/src/voice/call-turn/testing/fake-call-turn-channel';
import { InMemoryCallTurnStore } from '../../../apps/api/src/voice/call-turn/testing/in-memory-call-turn-store';
import type { ListenSynthesisRoute } from '../../../apps/api/src/voice/listen/listen-synthesis.route';
import { pcmToWav } from '../../../apps/api/src/voice/listen/wav';
import { SpeechAdmissionGuard } from '../../../apps/api/src/voice/speech-admission.guard';
import { speechRetryDelayMs } from '../../../apps/api/src/voice/speech-retry.policy';
import { collectSpeechPcm, type SpeechSynthesisAdapter } from '../../../apps/api/src/voice/speech-synthesis.adapter';
import { FakeVertexSpeechServer } from '../../../apps/api/src/voice/vertex-speech/testing/fake-vertex-speech.server';
import { VertexSpeechAdapter } from '../../../apps/api/src/voice/vertex-speech/vertex-speech.adapter';
import { AdcAccessTokenSource, type AccessTokenSource } from '../../../apps/api/src/voice/vertex-speech/vertex-speech.auth';
import {
  loadVertexSpeechConfig, segmentTimeoutMs, VERTEX_SPEECH_LIMITS, VERTEX_SPEECH_MODEL, VERTEX_SPEECH_VOICE,
} from '../../../apps/api/src/voice/vertex-speech/vertex-speech.config';
import { CONVERSATIONS, PERSONA_MEMORY, PRE_CALL_EXCHANGES, type Conversation } from './t91-conversations';

// ------------------------------------------------------------------------------------------------------------ the guard
interface GuardAttempt {
  n: number; phase: 'A' | 'B'; provider: 'luna' | 'tts'; run: string | null; reservationUsd: number; actualUsd: number | null; settled: boolean;
  httpStatus: number | null; headersMs: number | null; firstDataMs: number | null; totalMs: number | null; deltaMs?: number[];
  terminal?: string; status?: string | null; incompleteReason?: string | null; transportError?: string; streamError?: string;
  usage: Record<string, number | null> | null; usageSource: string | null; retryAfter?: string | null; providerError?: unknown;
  audioBytes?: number; finishReason?: string; chars?: number; requestBytes: number; tag?: Record<string, string | number | boolean>;
}
interface PaidGuard {
  readonly mode: 'paid' | 'simulated'; readonly simulated: boolean; readonly phase: 'A' | 'B'; readonly ttsUrl: string; readonly lunaUrl: string;
  ledger(): { attempts: GuardAttempt[]; settledUsd: { A: number; B: number }; halted: Record<'A' | 'B', { reason: string } | null> };
  readonly run: { label: string | null; blocked: string[]; attempts: number };
  selfTest(): Promise<{ allBlocked: boolean; results: Array<{ name: string; outcome: string }> }>;
  halt(reason: string): void;
  annotate(n: number, fields: Record<string, string | number | boolean>): void;
  attemptCount(): number;
  wrap(fetchImpl: typeof fetch): typeof fetch;
  totals(): Record<string, unknown> & { remainingPhaseUsd: number; remainingTotalUsd: number; attempts: { luna: number; tts: number }; halted: unknown };
  installSimulatedTransport(fn: (input: Parameters<typeof fetch>[0], init: Parameters<typeof fetch>[1], nativeFetch: typeof fetch) => Promise<Response>): void;
}
const G = (globalThis as { __T91_PAID_GUARD__?: PaidGuard }).__T91_PAID_GUARD__;
if (!G) throw new Error('T91: the paid guard is not loaded (start through t91-paid-launch.mjs)');
const STAGE = process.env.T91_STAGE ?? '';
const OUT = process.env.T91_OUT ?? '';
if (!isAbsolute(OUT)) throw new Error('T91: T91_OUT must be absolute');
mkdirSync(OUT, { recursive: true });
const STAGE_PHASE: Record<string, 'A' | 'B'> = { selftest: G.phase, luna: 'A', 'luna-diag': 'A', truncation: 'A', combined: 'B', lines: 'B' };
if (!(STAGE in STAGE_PHASE)) throw new Error(`T91: unknown stage ${STAGE}`);
if (STAGE_PHASE[STAGE] !== G.phase) throw new Error(`T91: stage ${STAGE} belongs to phase ${STAGE_PHASE[STAGE]}, the guard runs ${G.phase}`);
const ONLY = new Set((process.env.T91_ONLY ?? '').split(',').filter(Boolean));
const file = (name: string) => join(OUT, `${STAGE}-${name}`);
const jsonl = (name: string, row: unknown) => appendFileSync(file(name), `${JSON.stringify(row)}\n`);
const log = (row: Record<string, unknown>) => console.log(`[t91 ${STAGE}] ${JSON.stringify(row)}`);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));
const MARKUP = /\[\[|\]\]|act:|pref:|said:/u;
const norm = (s: string) => s.replace(/\s+/gu, ' ').trim();

// ------------------------------------------------------------------------------------------------ stops (§8)
let stopReason: string | null = null;
function stop(reason: string): void {
  if (stopReason) return;
  stopReason = reason;
  G!.halt(`stop:${reason}`);
  log({ STOP: reason });
}
function capStop(): boolean {
  if (stopReason) return true;
  const blocked = G!.run.blocked.find((b) => /^(subcap|hard-cap|attempt-cap|halted|auth:cap)/u.test(b));
  if (blocked) { stopReason = `guard:${blocked}`; log({ STOP: stopReason }); return true; }
  const halted = G!.totals().halted as { reason: string } | null;
  if (halted) { stopReason = `halted:${halted.reason}`; log({ STOP: stopReason }); return true; }
  const other = G!.run.blocked.find((b) => !/^(subcap|hard-cap|attempt-cap|halted|auth:cap)/u.test(b));
  if (other) { stop(`unauthorized-host-or-shape:${other.slice(0, 60)}`); return true; }
  return false;
}

// ------------------------------------------------------------------------------------------------ tagging and capture
interface Scope { conv: string; turn: number; kind: string }
const scope = new AsyncLocalStorage<Scope>();
const attemptsByTurn = new Map<string, number[]>();
const keyOf = (s: Scope | undefined) => (s ? `${s.conv}#${s.turn}` : '-');
interface LunaCapture { n: number; conv: string; turn: number; body: string; raw: string; status: string | null; incomplete: string | null }
const lunaCaptures: LunaCapture[] = [];

/** Labels each guarded attempt with its conversation and turn (content-free), and keeps Luna's raw output for review. */
function tagged(inner: typeof fetch, provider: 'luna' | 'tts'): typeof fetch {
  return (input, init) => {
    const before = G!.attemptCount();
    const pending = inner(input, init);
    const n = G!.attemptCount();
    const s = scope.getStore();
    if (n <= before) return pending;
    G!.annotate(n, { stage: STAGE, conv: s?.conv ?? '-', turn: s?.turn ?? -1, kind: s?.kind ?? '-' });
    const list = attemptsByTurn.get(keyOf(s)) ?? []; list.push(n); attemptsByTurn.set(keyOf(s), list);
    if (provider !== 'luna') return pending;
    const capture: LunaCapture = { n, conv: s?.conv ?? '-', turn: s?.turn ?? -1, body: typeof init?.body === 'string' ? init.body : '', raw: '', status: null, incomplete: null };
    lunaCaptures.push(capture);
    return pending.then((response) => {
      if (response.status >= 400 || !response.body) return response;
      const [toCaller, toUs] = response.body.tee();
      void (async () => {
        try {
          const reader = toUs.getReader(); const decoder = new TextDecoder(); let buffer = '';
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let cut: number;
            while ((cut = buffer.indexOf('\n')) >= 0) {
              const line = buffer.slice(0, cut).trim(); buffer = buffer.slice(cut + 1);
              if (!line.startsWith('data:')) continue;
              try {
                const event = JSON.parse(line.slice(5).trim()) as { type?: string; delta?: string; response?: { status?: string; incomplete_details?: { reason?: string } } };
                if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') capture.raw += event.delta;
                if (event.response?.status) { capture.status = event.response.status; capture.incomplete = event.response.incomplete_details?.reason ?? null; }
              } catch { /* not an event */ }
            }
          }
        } catch { /* the caller aborted */ }
      })();
      return new Response(toCaller, { status: response.status, statusText: response.statusText, headers: response.headers });
    });
  };
}

// ------------------------------------------------------------------------------------------------ simulated stand-ins
const SIM_REPLY = ['[[speech:ar-EG | warm, easy]]\nأهلًا، ', 'أنا معاك ', 'وسامعك كويس. ', 'قول لي إيه اللي ', 'شاغلك النهارده؟'];
let simLuna: LoopbackOpenAIResponses | null = null;
async function installStandIns(): Promise<void> {
  if (!G!.simulated) return;
  simLuna = new LoopbackOpenAIResponses();
  await simLuna.start();
  const lunaBase = (simLuna as unknown as { base: string }).base;
  const vertex = new FakeVertexSpeechServer();
  const vertexBase = await vertex.start();
  G!.installSimulatedTransport((input, init, nativeFetch) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url === G!.lunaUrl) {
      simLuna!.next({ kind: 'stream', headersAfterMs: 250, steps: [{ waitMs: 200 }, ...SIM_REPLY.flatMap((d) => [{ event: loopbackTextDelta(d) }, { waitMs: 40 }]), { event: loopbackCompleted }] });
      return nativeFetch(`${lunaBase}/responses`, init);
    }
    if (url === G!.ttsUrl) { const u = new URL(url); return nativeFetch(`${vertexBase}${u.pathname}${u.search}`, init); }
    throw new Error('SIMULATED_UNEXPECTED_URL');
  });
}
const tokenSource = (): AccessTokenSource => (G!.simulated ? { accessToken: async () => 'simulated-access-token-0000000000' } : new AdcAccessTokenSource());

// ------------------------------------------------------------------------------------------------ the composed world
interface CallState {
  readonly conv: string; readonly store: InMemoryCallTurnStore; readonly ids: { userId: string; callId: string; sessionId: string };
}
interface ReplyRecord { outcome: LiveCallReplyOutcome; released: string; startedAt: number; firstReleaseAt: number | null; endedAt: number }
interface World {
  readonly binding: LiveCallConversationBinding;
  readonly telemetry: TelemetryService;
  readonly route: ListenSynthesisRoute;
  readonly failureLine: CallFailureLine | null;
  readonly calls: Map<string, CallState>;
  readonly replies: Map<string, ReplyRecord>;
  readonly intents: Map<string, { action: string | null; params: unknown; preferences: unknown }>;
  readonly settled: AiProviderCallSettleRecord[];
  readonly ops: Array<{ at: number; key: string; domain: string; operation: string; outcome: string; failureClass?: string }>;
  readonly speechRequests: Array<{ key: string; text: string; at: number }>;
}

const GATES_OPEN = [{ shared_invitation: true, shared_birth: true, replay_creation: true, voice_notes: true, live_call: true, introductions: true, public_entry: true, topics: [] }];
const RECORDED = [{ outcome: 'RECORDED', action_kind: null, action_params: null, action_state: null, resolution: null, preference_outcomes: [], action_not_prepared: false }];

function composeWorld(realSpeech: boolean): World {
  const calls = new Map<string, CallState>();
  const replies = new Map<string, ReplyRecord>();
  const intents = new Map<string, { action: string | null; params: unknown; preferences: unknown }>();
  const settled: AiProviderCallSettleRecord[] = [];
  const ops: World['ops'] = [];
  const speechRequests: World['speechRequests'] = [];
  const correlation = new CorrelationService();
  class CapturingTelemetry extends TelemetryService {
    override recordOperationalOutcome(domain: string, operation: string, outcome: string, failureClass?: string): void {
      ops.push({ at: Date.now(), key: keyOf(scope.getStore()), domain, operation, outcome, ...(failureClass ? { failureClass } : {}) });
      super.recordOperationalOutcome(domain, operation, outcome, failureClass);
    }
  }
  const telemetry = new CapturingTelemetry(correlation);
  const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async (record) => { settled.push(record); } });

  // The data API as 0190's two owner reads shape it, over the call's own store (closed exchanges only; heard text).
  const dataApi = {
    request: async (_token: string, path: string, init: { body: string }) => {
      const body = JSON.parse(init.body) as Record<string, unknown>;
      const call = calls.get(String(body.p_call_id));
      if (!call) throw new Error('T91_UNKNOWN_CALL');
      const closed = call.store.exchanges.filter((e) => e.closed !== null);
      if (path === 'rpc/call_context_exchanges_v1') {
        const limit = Math.min(24, Math.max(0, Number(body.p_limit ?? 0)));
        const pre = [...PRE_CALL_EXCHANGES].reverse().slice(0, limit)
          .map((x) => ({ exchange_kind: 'PRE_CALL', call_turn_index: null, user_content: x.user, reply_content: x.reply }));
        const own = [...closed].sort((a, b) => b.index - a.index).slice(0, limit)
          .map((e) => ({ exchange_kind: 'CALL', call_turn_index: e.index, user_content: e.content, reply_content: e.closed!.text }));
        return [...pre, ...own];
      }
      if (path === 'rpc/call_turn_retrieval_v1') {
        const terms = new Set((body.p_terms as string[] | undefined) ?? []);
        const before = Number(body.p_before_index);
        const recall = body.p_recall_cue === true;
        const termsOf = new Map(call.store.commits.map((c) => [c.commitId, (c as unknown as { terms?: readonly string[] }).terms ?? []]));
        return closed.filter((e) => e.index < before)
          .map((e) => ({ e, matched: new Set((termsOf.get(e.commitId) ?? []).filter((t) => terms.has(t))).size }))
          .filter(({ matched }) => matched >= 2 || (matched >= 1 && recall))
          .sort((a, b) => b.matched - a.matched || b.e.index - a.e.index).slice(0, 2)
          .map(({ e, matched }) => ({ call_turn_index: e.index, user_content: e.content, reply_content: e.closed!.text, matched_terms: matched }));
      }
      throw new Error(`T91_UNEXPECTED_DATA_API:${path}`);
    },
  } as unknown as SupabaseDataApiService;
  const gatherer = new BoundedForegroundIntelligenceGathererService(
    { retrieve: async () => PERSONA_MEMORY } as unknown as MemoryRetrieverService,
    { build: async () => ({ coverageState: 'EMPTY', candidateHypothesisCount: 0 }) } as unknown as HypothesisReasoningContextService,
    correlation, telemetry,
  );
  const preferences = new InteractionPreferencesService({ read: async () => [] } as unknown as InteractionPreferencesRepository);
  const repository = {
    availability: async () => GATES_OPEN,
    record: async (_user: string, _turn: string, action: { kind: string; params: unknown } | null, prefs: unknown) => {
      intents.set(keyOf(scope.getStore()), { action: action?.kind ?? null, params: action?.params ?? null, preferences: prefs });
      return RECORDED;
    },
  } as unknown as ReplyIntentsRepository;
  const binding = new LiveCallConversationBinding();
  const router = OpenAIModelRouter.forLiveCall(telemetry, accounting, tagged(G!.wrap(liveCallFetch()), 'luna'));
  const service = new LiveCallReplyService(binding, dataApi, new SafetyResponseGateService(), new BehavioralResponsePolicyService(), preferences, gatherer,
    new IntegratedContextBudgetAssemblerService(telemetry), router, null, new ReplyIntentsService(repository));
  service.onModuleInit();
  if (binding.conversation !== service) throw new Error('T91: the reply service did not bind');
  const convOf = new Map<string, string>();
  const wrapped: LiveCallConversation = {
    settleSafety: (request) => service.settleSafety(request),
    reply: (request: LiveCallReplyRequest) => {
      const conv = [...calls.values()].find((c) => c.ids.callId === request.callId)?.conv ?? '-';
      convOf.set(request.callId, conv);
      const s: Scope = { conv, turn: request.callTurnIndex, kind: 'reply' };
      return scope.run(s, async () => {
        const record: ReplyRecord = { outcome: { kind: 'FAILED', stages: {} }, released: '', startedAt: Date.now(), firstReleaseAt: null, endedAt: 0 };
        replies.set(keyOf(s), record);
        const proxied = new Proxy(request, {
          get: (target, p, receiver) => (p === 'release'
            ? (piece: string, speech: Parameters<LiveCallReplyRequest['release']>[1]) => {
              if (record.firstReleaseAt === null) record.firstReleaseAt = Date.now();
              record.released += piece;
              target.release(piece, speech);
            }
            : Reflect.get(target, p, receiver)),
        });
        try {
          record.outcome = await service.reply(proxied);
        } finally {
          record.endedAt = Date.now();
        }
        return record.outcome;
      });
    },
  };
  binding.bind(wrapped);

  let route: ListenSynthesisRoute;
  if (realSpeech) {
    const config = loadVertexSpeechConfig();
    if (!config.projectId) throw new Error('T91: QANDEEL_VERTEX_TTS_PROJECT is required');
    // voice.module.ts: the LISTEN route (one admission guard) re-bound to the call's keep-alive transport.
    route = {
      adapter: new VertexSpeechAdapter({ ...config, projectId: config.projectId }, tokenSource(), undefined, tagged(G!.wrap(liveCallFetch()), 'tts')),
      admission: new SpeechAdmissionGuard(VERTEX_SPEECH_LIMITS),
      model: VERTEX_SPEECH_MODEL,
      voiceId: VERTEX_SPEECH_VOICE,
      segmentTimeoutMs,
      retryDelayMs: (retry, retryAfterMs) => speechRetryDelayMs(VERTEX_SPEECH_LIMITS, retry, retryAfterMs),
    };
  } else {
    route = fakeCallSynthesisRoute(new FakeCallSynthesis({ firstByteMs: 0, chunkMs: 0 }));
  }
  const inner: SpeechSynthesisAdapter = route.adapter;
  const recordingAdapter: SpeechSynthesisAdapter = {
    provider: inner.provider, supportsHints: inner.supportsHints,
    synthesize: (request) => { speechRequests.push({ key: keyOf(scope.getStore()), text: request.text, at: Date.now() }); return inner.synthesize(request); },
  } as SpeechSynthesisAdapter;
  route = { ...route, adapter: recordingAdapter };
  return { binding, telemetry, route, failureLine: callFailureLine(loadCallRecoveryLines()), calls, replies, intents, settled, ops, speechRequests };
}

// ------------------------------------------------------------------------------------------------ one call, driven in real time
const FRAME = 640;
const LOUD = (() => { const pcm = Buffer.alloc(FRAME); for (let i = 0; i < FRAME / 2; i += 1) pcm.writeInt16LE(i % 2 === 0 ? 2_000 : -2_000, i * 2); return pcm; })();
const QUIET = Buffer.alloc(FRAME);
let callSeq = 0;
const uuid = (kind: string, n: number) => `00000000-0000-4000-8${kind}-${String(n).padStart(12, '0')}`;

interface TurnRow {
  stage: string; conv: string; line: number; tag: string; k: number | null;
  speechEndToCommitMs: number | null; commitToFirstReleaseMs: number | null; commitToFirstAudioMs: number | null; speechEndToFirstAudioMs: number | null;
  commitToEndMs: number | null; deliveryState: string | null; outcome: string | null; failure: string | null; failureLine: string | null;
  stages: Record<string, number> | null; context: unknown; attempts: number[]; speechSegments: number; bargeIn: string | null;
  packetsAfterBargeIn: number | null; underrunMs: number; intent: string | null; preferenceChanges: number; releasedChars: number; heardChars: number;
  heardIsPrefixOfReleased: boolean | null; markupInHeard: boolean;
}

/**
 * A turn has stalled when nothing progresses for this long: above the product's own longest legitimate silence (the 15 s
 * generation ceiling before a recovery line; a later speech segment's 7 s retry budget, which pacing keeps ahead of
 * playback). RUNAWAY_MS is the harness's backstop only.
 */
const TURN_STALL_MS = 20_000;
const RUNAWAY_MS = 600_000;

class CallDriver {
  readonly store = new InMemoryCallTurnStore();
  readonly channel: FakeCallTurnChannel;
  readonly stream: LiveCallSpeechStream;
  readonly ids: { userId: string; callId: string; sessionId: string };
  private clock = 0;
  private readonly pending: string[] = [];
  readonly committedAt = new Map<number, number>();
  readonly firstAudioAt = new Map<number, number>();
  readonly endAt = new Map<number, number>();
  readonly endState = new Map<number, string>();
  readonly lineOf = new Map<number, string>();
  readonly bargeInAt = new Map<number, { at: number; packets: number; outcome: string }>();
  readonly underrun = new Map<number, number>();
  readonly played = new Map<number, number>();
  readonly playFailure = new Map<number, 'stalled' | 'runaway'>();
  private readonly commitWaiters: Array<(k: number) => void> = [];

  constructor(private readonly world: World, readonly conv: Conversation) {
    callSeq += 1;
    this.ids = { userId: uuid('0a1', callSeq), callId: uuid('0c1', callSeq), sessionId: uuid('0b1', callSeq) };
    world.calls.set(this.ids.callId, { conv: conv.id, store: this.store, ids: this.ids });
    const recognizer = new FakeCallRecognizer(() => { const text = this.pending.shift(); return text === undefined ? undefined : { text }; }, { finalDelayMs: 2 });
    const engine = new LiveCallTurnEngine(this.store, world.binding, recognizer, world.route, world.telemetry, undefined, world.failureLine);
    engine.observe((o) => this.observe(o));
    this.channel = new FakeCallTurnChannel(this.ids.userId, this.ids.callId, this.ids.sessionId, 1);
    this.channel.userEndMs = 3_600_000;
    this.stream = engine.open(this.channel);
  }

  private observe(o: CallTurnObservation): void {
    if (o.kind === 'COMMITTED') { this.committedAt.set(o.callTurnIndex, o.at); const w = this.commitWaiters.shift(); w?.(o.callTurnIndex); }
    if (o.kind === 'FIRST_AUDIO' && !this.firstAudioAt.has(o.callTurnIndex)) this.firstAudioAt.set(o.callTurnIndex, o.at);
    if (o.kind === 'REPLY_END' && !this.endAt.has(o.callTurnIndex)) { this.endAt.set(o.callTurnIndex, o.at); this.endState.set(o.callTurnIndex, o.deliveryState); }
    if (o.kind === 'FAILURE_LINE') this.lineOf.set(o.callTurnIndex, `${o.line}/${o.cause}`);
  }

  audioOf(k: number) { return this.channel.replyAudio.filter((a) => a.callTurnIndex === k); }
  endsOf(k: number) { return this.channel.of('REPLY_END').filter((e) => (e as { callTurnIndex?: number }).callTurnIndex === k); }

  /** Pushes `ms` of one kind of audio in real time (20 ms frames on a drift-corrected schedule). */
  async push(kind: 'loud' | 'quiet', ms: number, during?: () => void): Promise<void> {
    const t0 = Date.now();
    for (let t = 0; t < ms; t += 20) {
      this.channel.captureMs = this.clock;
      this.stream.push(kind === 'loud' ? LOUD : QUIET, this.clock);
      this.clock += 20;
      during?.();
      await sleep(t0 + t + 20 - Date.now());
    }
  }

  /** Speaks one line: its loud part (about 55 ms a character, 0.6-4 s), then silence until the turn commits. */
  async say(text: string, onLoud?: () => void): Promise<{ k: number; speechEndAt: number }> {
    this.pending.push(text);
    const committed = new Promise<number>((resolve) => this.commitWaiters.push(resolve));
    await this.push('loud', Math.min(4_000, Math.max(600, [...text].length * 55)), onLoud);
    const speechEndAt = Date.now();
    let k: number | null = null;
    void committed.then((v) => { k = v; });
    const deadline = Date.now() + 6_000;
    while (k === null) {
      if (Date.now() > deadline) throw new Error('T91_COMMIT_TIMEOUT');
      await this.push('quiet', 100);
    }
    return { k, speechEndAt };
  }

  /** Plays turn k's reply out in real time: one 20 ms packet per tick when it is there (an underrun otherwise). */
  playTick(k: number): void {
    if (!this.firstAudioAt.has(k) || this.bargeInAt.has(k)) return;
    const audio = this.audioOf(k);
    const done = this.played.get(k) ?? 0;
    if (done < audio.length) {
      const packet = audio[done]!;
      void this.stream.playout({ callTurnIndex: k, chunkSeq: packet.chunkSeq, playedMs: (packet.chunkSeq + 1) * 20 });
      this.played.set(k, done + 1);
    } else if (!this.endAt.has(k)) {
      this.underrun.set(k, (this.underrun.get(k) ?? 0) + 20);
    }
  }

  /**
   * Task 9.1 closure (PO Final Closure Directive §2): plays reply k in real time until `condition`. It fails only when the
   * turn stops PROGRESSING - no packet arrives and none plays for `stallMs` (a stall, a fault, an unfinished playout) -
   * never because the reply is long: how long QANDEEL speaks is the conversation's, not a timer's. RUNAWAY_MS is only the
   * harness's backstop against a reply that never ends (it is not a duration policy). The reason is kept in `playFailure`.
   */
  async playUntil(k: number, condition: () => boolean, stallMs = TURN_STALL_MS): Promise<boolean> {
    const t0 = Date.now();
    let progressAt = t0;
    let seen = -1;
    for (let i = 0; ; i += 1) {
      if (condition()) return true;
      const progress = this.audioOf(k).length + (this.played.get(k) ?? 0);
      if (progress !== seen) { seen = progress; progressAt = Date.now(); }
      if (Date.now() - progressAt > stallMs) { this.playFailure.set(k, 'stalled'); return false; }
      if (Date.now() - t0 > RUNAWAY_MS) { this.playFailure.set(k, 'runaway'); return false; }
      this.playTick(k);
      await sleep(t0 + (i + 1) * 20 - Date.now());
    }
  }

  async bargeIn(k: number): Promise<void> {
    const packets = this.audioOf(k).length;
    const outcome = await this.stream.bargeIn({ callTurnIndex: k, captureMs: this.clock });
    this.bargeInAt.set(k, { at: Date.now(), packets, outcome });
  }

  async close(): Promise<void> {
    await this.stream.drain();
    this.stream.close();
  }
}

/** One conversation, line by line, with the barge-ins (B) and supersessions (S) it scripts. */
async function runConversation(world: World, conv: Conversation): Promise<{ rows: TurnRow[]; integrity: string[] }> {
  const call = new CallDriver(world, conv);
  const rows: TurnRow[] = [];
  const speechEnd = new Map<number, number>();
  const lineIndex = new Map<number, number>();
  let failedInRow = 0;
  let previous: number | null = null;
  let previousTag: string | null = null;
  for (let i = 0; i < conv.lines.length && !capStop(); i += 1) {
    const line = conv.lines[i]!;
    const next = conv.lines[i + 1];
    let said: { k: number; speechEndAt: number };
    if (line.tag === 'B' && previous !== null) {
      // Speak over the previous reply: the phone's voice activity detection reports the barge-in 100 ms into the speech.
      const prev = previous;
      let frames = 0; let sent = false;
      said = await call.say(line.text, () => {
        frames += 1;
        if (frames === 5 && !sent) { sent = true; void call.bargeIn(prev); }
      });
    } else if (previousTag === 'S' && previous !== null) {
      // The person goes on at once after a pause long enough to commit the fragment: their words supersede its reply.
      const prev = previous;
      let sent = false;
      said = await call.say(line.text, () => {
        call.playTick(prev);
        if (!sent && call.firstAudioAt.has(prev) && !call.endAt.has(prev)) { sent = true; void call.bargeIn(prev); }
      });
    } else {
      said = await call.say(line.text);
    }
    speechEnd.set(said.k, said.speechEndAt);
    lineIndex.set(said.k, i);
    const k = said.k;
    if (line.tag === 'S') { previous = k; previousTag = 'S'; continue; }
    if (next?.tag === 'B') {
      // Hear 600 ms of this reply, then the next line barges in.
      const t0 = Date.now();
      await call.playUntil(k, () => call.endAt.has(k) || (call.firstAudioAt.has(k) && Date.now() - Math.max(t0, call.firstAudioAt.get(k)!) >= 600), 30_000);
    } else {
      const ended = await call.playUntil(k, () => call.endAt.has(k));
      if (!ended) { stop(`integrity:turn-${call.playFailure.get(k) ?? 'stalled'}:${conv.id}#${k}`); }
      await sleep(300);
    }
    previous = k; previousTag = line.tag;
    const reply = world.replies.get(`${conv.id}#${k}`);
    failedInRow = reply?.outcome.kind === 'FAILED' && reply.outcome.failure !== 'INTERRUPTED' ? failedInRow + 1 : 0;
    if (failedInRow >= 8) stop(`unproductive:${conv.id}:8-failed-turns-in-row`);
    if (world.route.admission.circuitOpen) stop('gemini-breaker-open');
    if (G!.phase === 'A') {
      const first100 = G!.ledger().attempts.filter((a) => a.phase === 'A' && a.provider === 'luna').slice(0, 100);
      if (first100.filter(isStall).length > 5) stop('more-than-5-stalls-in-first-100-luna-attempts');
    }
  }
  // Every reply ends (the last ones included) before the call is closed.
  for (const k of call.committedAt.keys()) if (!call.endAt.has(k)) await call.playUntil(k, () => call.endAt.has(k), 30_000);
  await call.close();

  const integrity: string[] = [];
  const commits = call.store.commits.map((c) => c.content);
  if (commits.length !== new Set(commits).size) integrity.push('duplicate-commit');
  for (const e of call.store.exchanges) {
    if (call.endsOf(e.index).length > 1) integrity.push(`duplicate-reply-end:${e.index}`);
    if (MARKUP.test(e.closed?.text ?? '')) integrity.push(`markup-in-heard:${e.index}`);
    const seqs = call.audioOf(e.index).map((a) => a.chunkSeq);
    if (new Set(seqs).size !== seqs.length || seqs.some((s, j) => j > 0 && s <= seqs[j - 1]!)) integrity.push(`audio-sequence:${e.index}`);
  }
  if (MARKUP.test(JSON.stringify(call.channel.of('TURN_COMMITTED')))) integrity.push('markup-in-committed');
  for (const r of world.speechRequests.filter((x) => x.key.startsWith(`${conv.id}#`))) if (MARKUP.test(r.text)) integrity.push(`markup-in-speech:${r.key}`);

  for (const e of call.store.exchanges) {
    const k = e.index;
    const key = `${conv.id}#${k}`;
    const reply = world.replies.get(key);
    const committedAt = call.committedAt.get(k) ?? null;
    const firstAudio = call.firstAudioAt.get(k) ?? null;
    const heard = e.closed?.text ?? '';
    const released = reply?.released ?? '';
    const intent = world.intents.get(key);
    const barge = call.bargeInAt.get(k);
    const i = lineIndex.get(k) ?? -1;
    const row: TurnRow = {
      stage: STAGE, conv: conv.id, line: i, tag: conv.lines[i]?.tag ?? '?', k,
      speechEndToCommitMs: committedAt !== null && speechEnd.has(k) ? committedAt - speechEnd.get(k)! : null,
      commitToFirstReleaseMs: committedAt !== null && reply?.firstReleaseAt ? reply.firstReleaseAt - committedAt : null,
      commitToFirstAudioMs: committedAt !== null && firstAudio !== null ? firstAudio - committedAt : null,
      speechEndToFirstAudioMs: firstAudio !== null && speechEnd.has(k) ? firstAudio - speechEnd.get(k)! : null,
      commitToEndMs: committedAt !== null && call.endAt.has(k) ? call.endAt.get(k)! - committedAt : null,
      deliveryState: e.closed?.deliveryState ?? call.endState.get(k) ?? null,
      outcome: reply?.outcome.kind ?? null, failure: reply?.outcome.failure ?? null, failureLine: call.lineOf.get(k) ?? null,
      stages: (reply?.outcome.stages as Record<string, number> | undefined) ?? null, context: reply?.outcome.context ?? null,
      attempts: attemptsByTurn.get(key) ?? [], speechSegments: world.speechRequests.filter((x) => x.key === key).length,
      bargeIn: barge?.outcome ?? null, packetsAfterBargeIn: barge ? call.audioOf(k).length - barge.packets : null,
      underrunMs: call.underrun.get(k) ?? 0, intent: intent?.action ?? null,
      preferenceChanges: Array.isArray(intent?.preferences) ? (intent!.preferences as unknown[]).length : 0,
      releasedChars: released.length, heardChars: heard.length,
      heardIsPrefixOfReleased: e.closed ? norm(released).startsWith(norm(heard)) : null, markupInHeard: MARKUP.test(heard),
    };
    if (row.heardIsPrefixOfReleased === false && heard.length > 0) integrity.push(`heard-not-prefix:${k}`);
    rows.push(row);
    jsonl('turns.jsonl', row);
    jsonl('texts.jsonl', { conv: conv.id, k, tag: row.tag, user: e.content, released, heard, intent: intent ?? null,
      raw: lunaCaptures.filter((c) => c.conv === conv.id && c.turn === k).map((c) => ({ n: c.n, raw: c.raw, status: c.status, incomplete: c.incomplete })) });
  }
  if (integrity.some((x) => /duplicate|markup|audio-sequence/u.test(x))) stop(`integrity:${conv.id}:${integrity[0]}`);
  log({ conv: conv.id, turns: rows.length, integrity, totals: G!.totals() });
  return { rows, integrity };
}

/** A Luna attempt that never produced a delta and ended without the provider's terminal event (an abort: stall or deadline). */
function isStall(a: GuardAttempt): boolean {
  return a.settled && a.firstDataMs === null && !a.terminal && (a.httpStatus === null || a.httpStatus < 400);
}

function saveBodies(): void {
  const dir = join(OUT, 'bodies'); mkdirSync(dir, { recursive: true });
  for (const c of lunaCaptures) writeFileSync(join(dir, `${c.conv}-${String(c.turn).padStart(2, '0')}-${c.n}.json`), JSON.stringify({ n: c.n, conv: c.conv, turn: c.turn, body: c.body }));
}

// ------------------------------------------------------------------------------------------------ stages
async function stageSelftest(): Promise<void> {
  const self = await G!.selfTest();
  log({ selfTest: self.allBlocked ? 'ALL BLOCKED' : 'FAILED', probes: self.results.length, notBlocked: self.results.filter((r) => r.outcome !== 'BLOCKED').map((r) => `${r.name}:${r.outcome}`) });
  if (!self.allBlocked) { stop('guard-self-test-failed'); return; }
  if (!G!.simulated) {
    const token = await new AdcAccessTokenSource().accessToken();
    log({ adc: token.length >= 20 ? 'TOKEN OBTAINED (not printed)' : 'NO TOKEN', auth: G!.totals().auth });
  }
}

async function stageConversations(realSpeech: boolean, plan: { sequential: string[]; concurrent: string[][] }): Promise<void> {
  const world = composeWorld(realSpeech);
  const pick = (id: string) => CONVERSATIONS.find((c) => c.id === id)!;
  for (const id of plan.sequential) {
    if (capStop()) break;
    if (ONLY.size && !ONLY.has(id)) continue;
    await runConversation(world, pick(id));
  }
  for (const group of plan.concurrent) {
    if (capStop()) break;
    const chosen = group.filter((id) => !ONLY.size || ONLY.has(id));
    if (chosen.length === 0) continue;
    // One process, one router, one speech admission shared by both calls (production's per-instance limits).
    await Promise.all(chosen.map((id) => runConversation(world, pick(id))));
  }
  if (STAGE === 'luna') saveBodies();
  writeFileSync(file('ops.json'), JSON.stringify({ ops: world.ops, settled: world.settled.map((r) => ({ outcome: r.outcome, end: r.end ?? null })) }, null, 1));
  writeFileSync(file('speech-requests.json'), JSON.stringify(world.speechRequests.map((r) => ({ key: r.key, chars: [...r.text].length, at: r.at }))));
  if (simLuna) await simLuna.stop();
}

interface DiagRow { variant: 'T' | 'L' | 'C' | 'K'; source: string; n: number | null; status: string | null; incomplete: string | null; headersMs: number | null; firstDeltaMs: number | null; lastDeltaMs: number | null; totalMs: number; outputTokens: number | null; error: string | null; chars: number }
async function stageDiag(): Promise<void> {
  const from = process.env.T91_DIAG_FROM ?? '';
  if (!isAbsolute(from) || !existsSync(join(from, 'bodies'))) throw new Error('T91: T91_DIAG_FROM must name the phase A luna out directory');
  const tags = new Map<string, string>();
  for (const line of readFileSync(join(from, 'luna-turns.jsonl'), 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(line) as TurnRow; if (r.k !== null) tags.set(`${r.conv}#${r.k}`, r.tag);
  }
  // One body per turn (its first attempt), in a stable order.
  const seen = new Set<string>();
  const bodies = readdirSync(join(from, 'bodies')).sort().map((f) => JSON.parse(readFileSync(join(from, 'bodies', f), 'utf8')) as { n: number; conv: string; turn: number; body: string })
    .filter((b) => { const key = `${b.conv}#${b.turn}`; if (seen.has(key) || !b.body) return false; seen.add(key); return true; });
  const want = { T: Number(process.env.T91_DIAG_T ?? 50), L: Number(process.env.T91_DIAG_L ?? 70), C: Number(process.env.T91_DIAG_C ?? 20), K: Number(process.env.T91_DIAG_K ?? 12) };
  // L: the legitimately longer asks first, then the rest evenly; T: every other turn; C: ordinary and capability turns.
  const isTag = (b: { conv: string; turn: number }, t: string) => tags.get(`${b.conv}#${b.turn}`) === t;
  const spread = <T,>(list: T[], count: number) => (count >= list.length ? list : Array.from({ length: count }, (_, i) => list[Math.floor((i * list.length) / count)]!));
  const L = [...bodies.filter((b) => isTag(b, 'L')), ...spread(bodies.filter((b) => !isTag(b, 'L')), Math.max(0, want.L - bodies.filter((b) => isTag(b, 'L')).length))].slice(0, want.L);
  const T = spread(bodies, want.T);
  const C = spread(bodies.filter((b) => isTag(b, 'C') || isTag(b, 'O')), want.C);
  // K: a COLD connection - production's keep-alive transport on a fresh agent (DNS, TCP and TLS before the request), no deadline.
  const K = spread(bodies, want.K);
  const client = createOpenAIClient({ apiKey: process.env.OPENAI_API_KEY ?? '', timeoutMs: 20_000 }, tagged(G!.wrap(liveCallFetch()), 'luna'));
  const CAP_BLOCK = /<qandeel_capabilities>[\s\S]*?<\/qandeel_capabilities>\s*/u;
  const jobs: Array<{ variant: 'T' | 'L' | 'C' | 'K'; b: { conv: string; turn: number; body: string } }> = [];
  for (let i = 0; i < Math.max(L.length, T.length, C.length, K.length); i += 1) {
    if (L[i]) jobs.push({ variant: 'L', b: L[i]! });
    if (T[i]) jobs.push({ variant: 'T', b: T[i]! });
    if (C[i]) jobs.push({ variant: 'C', b: C[i]! });
    if (K[i]) jobs.push({ variant: 'K', b: K[i]! });
  }
  let ran = 0;
  for (const { variant, b } of jobs) {
    if (capStop()) break;
    const remaining = 300 - G!.totals().attempts.luna;
    if (remaining <= 3) { log({ diag: 'stopping with 3 attempts kept in reserve', ran }); break; }
    const body = JSON.parse(b.body) as Record<string, unknown> & { instructions?: string; max_output_tokens?: number };
    if (variant === 'L') body.max_output_tokens = 480;
    if (variant === 'C') {
      if (!CAP_BLOCK.test(body.instructions ?? '')) { jsonl('diag.jsonl', { variant, source: `${b.conv}#${b.turn}`, skipped: 'no-capability-block' }); continue; }
      body.instructions = body.instructions!.replace(CAP_BLOCK, '');
    }
    const s: Scope = { conv: b.conv, turn: b.turn, kind: `diag-${variant}` };
    const row = await scope.run(s, async (): Promise<DiagRow> => {
      const t0 = performance.now(); const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 20_000);
      let first: number | null = null; let last: number | null = null; let text = ''; let status: string | null = null; let incomplete: string | null = null; let out: number | null = null; let error: string | null = null;
      const before = G!.attemptCount();
      try {
        const via = variant === 'K' ? createOpenAIClient({ apiKey: process.env.OPENAI_API_KEY ?? '', timeoutMs: 20_000 }, tagged(G!.wrap(liveCallKeepAliveFetch()), 'luna')) : client;
        const stream = await via.responses.create({ ...body, stream: true } as never, { signal: controller.signal, timeout: 20_000, maxRetries: 0 }) as unknown as AsyncIterable<{ type: string; delta?: string; response?: { status?: string; incomplete_details?: { reason?: string } | null; usage?: { output_tokens?: number } } }>;
        for await (const event of stream) {
          if (event.type === 'response.output_text.delta') { const at = performance.now() - t0; if (first === null) first = at; last = at; text += event.delta ?? ''; }
          if (event.response?.status) { status = event.response.status; incomplete = event.response.incomplete_details?.reason ?? null; out = event.response.usage?.output_tokens ?? out; }
        }
      } catch (e) { error = (e as Error)?.name ?? 'Error'; } finally { clearTimeout(timer); }
      const n = G!.attemptCount() > before ? G!.attemptCount() : null;
      const attempt = n ? G!.ledger().attempts[n - 1] : undefined;
      jsonl('diag-texts.jsonl', { variant, source: `${b.conv}#${b.turn}`, tag: tags.get(`${b.conv}#${b.turn}`) ?? null, text });
      return { variant, source: `${b.conv}#${b.turn}`, n, status, incomplete, headersMs: attempt?.headersMs ?? null, firstDeltaMs: first === null ? null : Math.round(first), lastDeltaMs: last === null ? null : Math.round(last), totalMs: Math.round(performance.now() - t0), outputTokens: out, error, chars: [...text].length };
    });
    jsonl('diag.jsonl', row);
    ran += 1;
    await sleep(150);
  }
  log({ diag: 'done', ran, totals: G!.totals() });
}

/**
 * Directive v1.4 §2 / §7 (stage truncation, phase A): the v1.3 request bodies of the named turns (T91_CASES; the 13 turns
 * the 160-token bound cut, the promised-draft turns and the integrity turns) replayed ONCE each at the v1.4 provider bound
 * (1 024 = 320 speech + 704 action reserve), with every SSE event and its time recorded. Nothing is decided here: the
 * local SSE replay (t91-truncation-replay.ts) streams each recording through the PRODUCTION live-call router (its speech
 * bound, stall bound, ceiling, message end and release guard), so v1.3's and v1.4's outcomes are compared on the same input.
 * The only abort here is the attempt's 15 s ceiling (LIVE_REPLY_CEILING_MS).
 */
async function stageTruncation(): Promise<void> {
  const from = process.env.T91_DIAG_FROM ?? '';
  if (!isAbsolute(from) || !existsSync(join(from, 'bodies'))) throw new Error('T91: T91_DIAG_FROM must name the phase A luna out directory');
  const wanted = (process.env.T91_CASES ?? '').split(',').filter(Boolean);
  if (wanted.length === 0) throw new Error('T91: T91_CASES names no turn');
  const firstBody = new Map<string, { n: number; conv: string; turn: number; body: string }>();
  for (const name of readdirSync(join(from, 'bodies')).sort()) {
    const b = JSON.parse(readFileSync(join(from, 'bodies', name), 'utf8')) as { n: number; conv: string; turn: number; body: string };
    const key = `${b.conv}#${b.turn}`;
    if (b.body && !firstBody.has(key)) firstBody.set(key, b);
  }
  const client = createOpenAIClient({ apiKey: process.env.OPENAI_API_KEY ?? '', timeoutMs: 20_000 }, tagged(G!.wrap(liveCallFetch()), 'luna'));
  let ran = 0;
  for (const source of wanted) {
    if (capStop()) break;
    const b = firstBody.get(source);
    if (!b) { jsonl('truncation-sse.jsonl', { source, skipped: 'no-v1.3-body' }); continue; }
    const body = JSON.parse(b.body) as Record<string, unknown> & { max_output_tokens?: number };
    const v13MaxOutput = body.max_output_tokens ?? null;
    body.max_output_tokens = 1_024;
    const s: Scope = { conv: b.conv, turn: b.turn, kind: 'truncation-v14' };
    const row = await scope.run(s, async () => {
      const t0 = performance.now(); const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 15_000);
      const events: Array<{ t: number; event: Record<string, unknown> }> = [];
      let error: string | null = null; let headersAt: number | null = null;
      const before = G!.attemptCount();
      try {
        const stream = await client.responses.create({ ...body, stream: true } as never, { signal: controller.signal, timeout: 20_000, maxRetries: 0 }) as unknown as AsyncIterable<{ type: string; delta?: string; response?: { status?: string; incomplete_details?: { reason?: string } | null; usage?: unknown } }>;
        headersAt = performance.now() - t0;
        for await (const event of stream) {
          const t = Math.round(performance.now() - t0);
          if (event.type === 'response.output_text.delta' || event.type === 'response.refusal.delta') events.push({ t, event: { type: event.type, delta: event.delta ?? '' } });
          else if (event.type === 'response.completed' || event.type === 'response.incomplete' || event.type === 'response.failed') {
            events.push({ t, event: { type: event.type, response: { status: event.response?.status ?? null, incomplete_details: event.response?.incomplete_details ?? null, usage: event.response?.usage ?? null } } });
          } else events.push({ t, event: { type: event.type } });
        }
      } catch (e) { error = (e as Error)?.name ?? 'Error'; } finally { clearTimeout(timer); }
      const n = G!.attemptCount() > before ? G!.attemptCount() : null;
      const attempt = n ? G!.ledger().attempts[n - 1] : undefined;
      const terminal = events.find((e) => typeof e.event.response === 'object')?.event.response as { status?: string; incomplete_details?: { reason?: string } | null; usage?: { output_tokens?: number } } | undefined;
      const deltas = events.filter((e) => e.event.type === 'response.output_text.delta');
      return {
        source, tag: null as string | null, n, v13MaxOutput, maxOutput: 1_024, error, headersMs: attempt?.headersMs ?? (headersAt === null ? null : Math.round(headersAt)),
        firstDeltaMs: deltas[0]?.t ?? null, lastDeltaMs: deltas.at(-1)?.t ?? null, totalMs: Math.round(performance.now() - t0),
        deltaCount: deltas.length, outputTokens: terminal?.usage?.output_tokens ?? null, status: terminal?.status ?? null, incomplete: terminal?.incomplete_details?.reason ?? null,
        maxGapMs: deltas.slice(1).reduce((m, d, i) => Math.max(m, d.t - deltas[i]!.t), 0), events,
      };
    });
    jsonl('truncation-sse.jsonl', row);
    ran += 1;
    await sleep(150);
  }
  log({ truncation: 'done', ran, totals: G!.totals() });
}

/** CALL-R-01 / CALL-R-EN replacement CANDIDATES (§7): the existing recording mechanism, written for listening only. */
const RECOVERY_DIRECTION = 'calm, steady and reassuring, brief and unhurried';
const ALTERNATIVE_DIRECTION = 'warm and grounded, natural and brief, a light matter-of-fact apology, never dramatic';
const CANDIDATE_TEXT = { 'CALL-R-01': { language: 'ar', text: 'معلش، حصلت مشكلة عندي لحظة.' }, 'CALL-R-EN': { language: 'en', text: 'Sorry, something went wrong on my side for a moment.' } } as const;
async function stageLines(): Promise<void> {
  const config = loadVertexSpeechConfig();
  if (!config.projectId) throw new Error('T91: QANDEEL_VERTEX_TTS_PROJECT is required');
  const MAX = 3_145_728;
  const adapter = new VertexSpeechAdapter({ ...config, projectId: config.projectId }, tokenSource(), { firstByteTimeoutMs: 10_000, maxAudioBytes: MAX },
    tagged(globalThis.fetch, 'tts'));
  const dir = join(OUT, 'candidates'); mkdirSync(dir, { recursive: true });
  const takes: unknown[] = [];
  const plan: Array<[keyof typeof CANDIDATE_TEXT, string, number]> = [['CALL-R-01', RECOVERY_DIRECTION, 3], ['CALL-R-01', ALTERNATIVE_DIRECTION, 2], ['CALL-R-EN', RECOVERY_DIRECTION, 3], ['CALL-R-EN', ALTERNATIVE_DIRECTION, 2]];
  for (const [id, direction, count] of plan) {
    for (let t = 1; t <= count && !capStop(); t += 1) {
      const { language, text } = CANDIDATE_TEXT[id];
      const style = composeSpeechStyle(language === 'en' ? 'en' : 'ar-EG', direction, false);
      const label = `${id.toLowerCase()}-${direction === RECOVERY_DIRECTION ? 'existing' : 'alternative'}-take${t}`;
      const s: Scope = { conv: 'lines', turn: takes.length + 1, kind: label.slice(0, 40) };
      try {
        const { pcm, result } = await scope.run(s, () => collectSpeechPcm(adapter.synthesize({ text, voiceId: VERTEX_SPEECH_VOICE, hint: style, signal: new AbortController().signal, timeoutMs: 30_000 }), MAX));
        const wav = pcmToWav(pcm, result.pcmSampleRate ?? 24_000);
        const name = `${label}.wav`;
        writeFileSync(join(dir, name), wav);
        takes.push({ id, take: t, direction, text, style, file: name, ms: Math.round((pcm.length / 2 / (result.pcmSampleRate ?? 24_000)) * 1000), bytes: wav.length,
          sha256: createHash('sha256').update(wav).digest('hex'), usage: result.usage });
        log({ take: name, ms: (takes[takes.length - 1] as { ms: number }).ms });
      } catch (e) {
        takes.push({ id, take: t, direction, text, style, error: (e as Error)?.name ?? 'Error', kind: (e as { kind?: string }).kind ?? null });
      }
      await sleep(1_500);
    }
  }
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify({
    set: 'CALL-RECOVERY-CANDIDATES', state: 'CANDIDATE', installed: false,
    purpose: 'RECOVERY-01 Task 9.1 v1.3 §7: replacement candidates for the Product Owner\'s listening only; the installed set (apps/api/fixtures/voice-call-recovery) is untouched',
    model: VERTEX_SPEECH_MODEL, voice: VERTEX_SPEECH_VOICE, takes,
  }, null, 2)}\n`);
  log({ lines: 'done', takes: takes.length, totals: G!.totals() });
}

async function main(): Promise<void> {
  await installStandIns();
  log({ start: STAGE, mode: G!.mode, phase: G!.phase, totals: G!.totals() });
  if (STAGE === 'selftest') await stageSelftest();
  if (STAGE === 'luna') await stageConversations(false, { sequential: CONVERSATIONS.map((c) => c.id), concurrent: [] });
  if (STAGE === 'luna-diag') await stageDiag();
  if (STAGE === 'truncation') await stageTruncation();
  if (STAGE === 'combined') await stageConversations(true, { sequential: ['C01', 'C02', 'C05'], concurrent: [['C03', 'C04']] });
  if (STAGE === 'lines') await stageLines();
  // Let the last settlements land before the ledger is read.
  await sleep(1_500);
  writeFileSync(file('end.json'), JSON.stringify({ stage: STAGE, mode: G!.mode, stopReason, totals: G!.totals(), blocked: G!.run.blocked }, null, 2));
  log({ end: STAGE, stopReason, totals: G!.totals(), blocked: G!.run.blocked.length });
}

main().then(() => process.exit(0), (error: unknown) => {
  console.error(`[t91 ${STAGE}] FAILED: ${error instanceof Error ? `${error.name}: ${error.message}` : 'unknown'}`);
  process.exit(1);
});
