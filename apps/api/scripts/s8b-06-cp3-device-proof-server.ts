/**
 * S8B-06 CP3 — the device proof's integrated server: the REAL S8B-05 live call (gateway, connection, call authority
 * repository, call turn repository 0190 – 0192, voice media service and track writers, the REAL call turn engine and the
 * REAL LIVE_CALL REALTIME reply service: the one Safety gate, the one Personal reply request builder) and the
 * REAL `GET /voice/calls/truth` and the REAL Voice Notes controller (`GET /voice/capability`), over a REAL local PostgreSQL carrying migrations through
 * 0192, for a REAL phone (the CP3 proof app) reached through `adb reverse`. It is not CP2's fake gateway.
 *
 * Stand-ins, and only these (as the S8B-05 CP4 proof): the PostgREST hop (pg shims as service_role / the owner), the S3
 * store (in memory), the token check (ONE fixed synthetic bearer, for the ONE synthetic person below), and the three
 * providers as FAKES: a scripted recognizer (each end of an utterance the engine detects is answered with the next
 * numbered synthetic line, so the words committed are the script's, not the person's), a streaming DeepSeek (fixed proof
 * text) and a speech synthesis that answers with a generated tone (so the reply can be HEARD and cut on the phone). The
 * conversation's history and its written-turn route are answered here from the same database, in the API's own shape: the
 * proof stands in for the conversation service, never for the call. CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-VOICE-10): the
 * call's recovery lines are the INSTALLED pinned recordings (apps/api/fixtures/voice-call-recovery), as the API loads them,
 * and `POST /proof/reply-failure?kind=TRANSIENT|PERMANENT|TIMEOUT|SPEECH|off` makes every following reply fail that way at
 * its source (the synthetic DeepSeek answers HTTP 503 / 401 or never answers; the tone synthesis fails before audio), so
 * the REAL router classifies it and the REAL engine chooses and plays the line. No network, no paid API, no real voice, no
 * transcript of the person: the recognizer never hears words, and nothing is logged but counts and identifiers of THIS
 * synthetic proof.
 *
 * INTEL-LIVE-01 CP2 (the Android emulator evidence, B5′ / B6′), each OFF unless its variable is set: with
 * `PROOF_ATTENTION_SCENARIO=a|d` (and PROOF_ATTENTION=ON) the scripted recognizer answers each FINAL with the CP1 corpus scenario's USER
 * segments spoken since the previous FINAL (exactly the words spoken, whatever the endpointer split or a reconnect) and the fake evaluator is the corpus annotation's oracle (ANDEEL's annotated development on ANDEEL's
 * first evidence), and `POST /proof/speak-scenario` speaks the scenario's USER turn as the stimulus, one segment at a
 * time with a 650 ms pause (the endpointer finalizes at 500 ms of silence and commits at 800 ms: each pause ends an
 * utterance, never the turn); with `PROOF_PROBE=ON` the proof app's attention probe reports its instants
 * (`/proof/probe`, `/proof/clock`, `/proof/probe/report`); `PROOF_ORACLE_LATENCY=CP1` holds the stand-in evaluator's
 * answers for CP1's provider latency model. Every v3 frame the lane hands the connection is recorded
 * (`attention-sent`: its kind, seq, op, track, produced clock position, size of a snapshot and the delivery; never a label).
 * For the iOS Targeted Gate's v3 cases: `POST /proof/attention-hold?on=1` withholds every attention frame of the call's
 * CURRENT connection (as if lost in transit: the lane is told NOT_LISTENING, `attention-withheld` is recorded) until
 * `on=0`; `POST /proof/drop` cuts the live-call sockets (a network loss: the phone resumes on a new connection, whose
 * frames are never withheld); `/proof/attention` also counts the open subjects per track; and each clock-mark outcome
 * the live-call service signals is recorded (`clock-signal`: operation and outcome only).
 *
 * RECOVERY-01 Task 9 (ITG-T9; Task 9 record §18.5, Task 9.1 record §19.9): the REAL ReplyIntentsService (0233's
 * capability read and reply intents ledger, over THIS database) is passed to the REAL LiveCallReplyService, and the REAL
 * ReplyIntentsController answers the proof person's open / preference routes. The conversation stand-in's history carries
 * each exchange's `replyIntents` by the ConversationService's own rule. `POST /proof/reply-marker` makes the NEXT
 * synthetic reply end with `[[act:REPLAY | part: choose]]` and one `[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: …]]` citing
 * the words of the scripted recognizer's FINAL that turn answers, so the REAL writer grounds them; `GET /proof/reply-intents`
 * reads what 0233 recorded for the proof person (kinds, states and outcomes only, never a word). Personal Replay is launched
 * in THIS throwaway database (the 0169 operator act), so the prepared part is AVAILABLE to the capability read.
 *
 * Host-only control routes (`/proof/*`, loopback, no bearer) let the operator read the evidence (the call, its exchanges,
 * its tracks), move THIS fixture call's start so its 60 minutes end soon (T-5 / T-1 / MAX_LENGTH), as the CP4 proof, and
 * set THIS throwaway database's realtime capacity (0 for the CAPACITY_FULL case, then back to the shipped 2).
 *
 * It refuses anything but a loopback database and changes the database it is given (the Voice Gate rows of THAT
 * throwaway database, one synthetic person and Session): run it only on a disposable local clone.
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55437/proof806 PORT=8806 \
 *     node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.scripts.json apps/api/scripts/s8b-06-cp3-device-proof-server.ts
 */
import 'reflect-metadata';
import { APIError } from 'openai';
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import {
  BadRequestException, Body, Controller, Get, HttpCode, HttpException, Module, Param, Post, Query, Req, UnauthorizedException, UseGuards, type INestApplication,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { accountedDeepSeekStreamingChatCompletions } from '../src/ai-usage/accounted-provider-clients';
import { AiProviderCallAccounting } from '../src/ai-usage/ai-provider-call-accounting';
import { SupabaseAiProviderCallLedger } from '../src/ai-usage/ai-provider-call-ledger.repository';
import { SupabaseAuthGuard } from '../src/auth/supabase-auth.guard';
import { SupabaseAuthService } from '../src/auth/supabase-auth.service';
import { ConversationHistoricalProjectionController } from '../src/conversation/conversation-historical-projection.controller';
import { ConversationTemporalController } from '../src/conversation/conversation-temporal.controller';
import { LiveCallReplyService } from '../src/conversation/live-call-reply.service';
import { SafetyResponseGateService } from '../src/conversation/safety-response-gate.service';
import { DataApiError, type SupabaseDataApiService } from '../src/conversation/supabase-data-api.service';
import type { SupabaseServiceRoleApiService } from '../src/conversation/supabase-service-role-api.service';
import type { SourceAnchor } from '../src/conversation-unit/cu-anchor-mapper';
import type { CuSegmentationRequest } from '../src/conversation-unit/cu-segmentation-provider.types';
import { TemporalDeliveryRepository } from '../src/conversation-unit/temporal-delivery.repository';
import { HistoricalProjectionRepository } from '../src/historical-projection/historical-projection.repository';
import { DatabaseBackgroundPermitGate } from '../src/live-analysis/background-permits';
import { CallAnalysisRepository } from '../src/live-analysis/call-analysis.repository';
import { CALL_ANALYSIS_POLICY, CallAnalysisWorker, callAnalysisClaimBoundMs, callAnalysisStart, type CallAnalysisObservation } from '../src/live-analysis/call-analysis.worker';
import { callAnalysisChainTimeouts } from '../src/conversation/conversation.module';
import { ConversationSemanticEstablishmentService } from '../src/live-focus/conversation-semantic-establishment.service';
import { ConversationSemanticRuntimeRepository } from '../src/live-focus/conversation-semantic-runtime.repository';
import { FakeThreadContinuityProvider } from '../src/thread-lifecycle/fake-thread-continuity.provider';
import type { InteractionPreferencesRepository } from '../src/interaction-preferences/interaction-preferences.repository';
import { InteractionPreferencesService } from '../src/interaction-preferences/interaction-preferences.service';
import { DeepSeekModelRouter } from '../src/model-router/providers/deepseek/deepseek-model-router';
import { loadDeepSeekLiveCallConfig } from '../src/model-router/providers/deepseek/deepseek-model-router.config';
import { correlation } from '../src/observability/shared-correlation';
import { TelemetryService } from '../src/observability/telemetry.service';
import { InMemoryPrivateAudioObjectStore } from '../src/voice-media/private-audio-object.store';
import { VoiceMediaRepository } from '../src/voice-media/voice-media.repository';
import { VoiceMediaService } from '../src/voice-media/voice-media.service';
import { VoiceNotesRepository } from '../src/voice-media/voice-notes.repository';
import { VoiceNotesController } from '../src/voice-media/voice-notes.controller';
import { VoiceNotesService } from '../src/voice-media/voice-notes.service';
import { readOggOpus } from '../src/voice/call/codec/ogg-opus';
import { LiveCallGateway } from '../src/voice/call/gateway/live-call.gateway';
import { LiveCallConnection } from '../src/voice/call/live-call.connection';
import { LIVE_CALL_SPEECH_SINK, type LiveCallSpeechSink } from '../src/voice/call/live-call-speech.port';
import { LiveCallTruthController } from '../src/voice/call/live-call-truth.controller';
import { LiveCallRepository } from '../src/voice/call/live-call.repository';
import { LiveCallService } from '../src/voice/call/live-call.service';
import { LIVE_CALL_PATH } from '../src/voice/call/live-call.protocol';
import { LIVE_CALL_STORE } from '../src/voice/call/live-call.store';
import { SpeechSynthesisFailure } from '../src/voice/speech-synthesis.adapter';
import { callFailureLine, loadCallRecoveryLines } from '../src/voice/call-turn/call-failure-line';
import { CallTurnRepository } from '../src/voice/call-turn/call-turn.repository';
import { LiveCallAnalysisSignal } from '../src/voice/call-turn/live-call-analysis.signal';
import { CallAttentionRepository } from '../src/live-attention/call-attention.repository';
import { liveCallAttentionOf, signallingAttentionSettlement } from '../src/live-attention/live-attention.provider';
import type { AttentionDevelopment, AttentionEvaluationInput, AttentionEvaluationResult, AttentionEvaluator } from '../src/live-attention/provisional-attention.types';
import { FakeAttentionEvaluator } from '../src/live-attention/testing/fake-attention-evaluator';
import { LiveCallAttentionBinding } from '../src/voice/call-turn/live-call-attention.port';
import { LiveCallConversationBinding } from '../src/voice/call-turn/live-call-conversation.port';
import { LiveCallTurnEngine, type CallTurnObservation } from '../src/voice/call-turn/live-call-turn.engine';
import { fakeCallSynthesisRoute } from '../src/voice/call-turn/testing/fake-call-synthesis';
import {
  FakeCallRecognizer, numberedCallLines, type FakeCallFinal, type FakeCallLine, type FakeCallScript,
} from '../src/voice/call-turn/testing/fake-call-recognizer';
import { ReplyIntentsController } from '../src/reply-intents/reply-intents.controller';
import { ReplyIntentsRepository } from '../src/reply-intents/reply-intents.repository';
import { ReplyIntentsService } from '../src/reply-intents/reply-intents.service';
import type { ReplyIntentsView } from '../src/reply-intents/reply-intents.types';
import { CORPUS, type Scenario } from './intel-live-01/corpus';
import type { RealtimeRecognition } from '../src/voice/live-note/live-voice-note.service';
import { productionPersonalReply } from './personal-reply/production-personal-reply';
import {
  type SpeechSynthesisAdapter, type SpeechSynthesisRequest, type SpeechSynthesisResult, type SpeechSynthesisSession,
} from '../src/voice/speech-synthesis.adapter';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Pool, types: pgTypes } = require('pg') as { Pool: new (config: { connectionString: string; max: number }) => PgPool; types: PgTypes };
interface PgTypes { getTypeParser(oid: number, format?: string): (value: string) => unknown }
interface PgQueryConfig { text: string; values?: unknown[]; types?: PgTypes }
interface PgClient { query(text: string | PgQueryConfig, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>; release(): void }
interface PgPool { connect(): Promise<PgClient>; query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>; end(): Promise<void> }

/** The ONE synthetic person of the proof and the proof app's matching in-memory identity (s806cp3-proof-world.ts). */
export const PROOF_USER = 'a8060000-0000-4000-8000-0000000000a1';
export const PROOF_SESSION = 'a8060000-0000-4000-8000-000000000003';
export const PROOF_BEARER = 's806cp3-proof-bearer';
// RE-ANCHORED by RECOVERY-01 Task 11 (migration 0234): the current recording consent is VOICE_RECORDING_V4 (V3 is history).
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (migration 0261, 2026-12-15): the current recording consent is VOICE_RECORDING_V5 (V4 is history).
// RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; declared): the current
// recording consent is VOICE_RECORDING_V6, V5 with the brand rule alone applied (V5 is history; a V5 grant is asked again).
const VOICE_CONSENT_CURRENT = 'VOICE_RECORDING_V6';
const DEEPSEEK_ENV = { NODE_ENV: 'development', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'synthetic-proof-not-a-key' } as NodeJS.ProcessEnv;
const EVENTS = process.env.PROOF_EVENTS_FILE ?? null;

function loopbackUrl(): string {
  const url = process.env.DATABASE_URL ?? '';
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    host = '';
  }
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) throw new Error('S806CP3_PROOF_REFUSED: DATABASE_URL must name a loopback throwaway database');
  return url;
}

/** An evidence line: counts, timings and THIS proof's identifiers only. */
function evidence(kind: string, detail: Record<string, unknown>): void {
  const line = JSON.stringify({ at: Date.now(), kind, ...detail });
  process.stdout.write(`${line}\n`);
  if (EVENTS) appendFileSync(EVENTS, `${line}\n`);
}

/**
 * INTEL-LIVE-01 CP1 — the iOS Targeted Gate's stimulus. A GitHub macOS runner has no microphone, so the simulator's
 * uplink is silence and no turn could ever end. `POST /proof/speak?ms=` arms a synthetic VOICED signal (three harmonics
 * under a syllable envelope: energy, never speech) over what the endpointer hears of THIS proof's connection for that
 * long: the REAL endpointer then ends a REAL turn, the scripted recognizer answers its FINAL, the REAL engine commits it
 * and the reply plays on the phone. The phone's own packets still arrive, are still recorded and are still counted; only
 * the decoded frames the turn engine is handed are replaced while armed. Off unless armed; the device proof never arms it.
 */
let stimulusFrames = 0;
let openStreams = 0;
let stimulusSample = 0;
/** INTEL-LIVE-01 CP2: who waits for the armed stimulus to be used up (`/proof/speak-scenario`). */
const stimulusWaiters = new Set<() => void>();
/**
 * INTEL-LIVE-01 CP2: the texts of the scenario segments whose stimulus was used up and that no FINAL has answered yet. The
 * next finalize() answers them all, in order: a segment's words are its own whatever the endpointer split, and whichever
 * recognition session (a reconnect opens a new one) hears it.
 */
const spokenSegments: string[] = [];
/**
 * INTEL-LIVE-01 CP2: the connection epochs whose attention frames are withheld (`/proof/attention-hold`), and the open ones.
 * QAN-BL-CI-16: the hold follows the call, so a connection that replaces a lost one is held too, until `/proof/drop` cuts
 * the call on purpose: only the connection after that cut is free to restore what was withheld.
 */
let holdFollowsCall = false;
const heldEpochs = new Set<number>();
const openEpochs = new Set<number>();
const callSockets = new Set<{ destroy(): void }>();

/**
 * INTEL-LIVE-01 CP1 — the iOS Targeted Gate's call commands (PO, 2026-11-25, the final functional validation approach).
 * The simulator's synthetic touch delivery dropped the call-entry tap (runs 45612961224, 45630621237, 45659136860), so the
 * gate's functional cases start and end the call through the proof root instead (`s806cp3-call-commands.ts`): it calls
 * the session's own CallOwner exactly as the call entry and End do. ONE command at a time, each consumed once:
 * `POST /proof/call?do=` queues it, `GET /proof/call/next` hands it out once (held until one is queued or 20 s pass: one
 * open request, no continuous polling), `POST /proof/call/ack` records what the app did with it, once.
 */
type CallCommand = { id: number; op: 'start' | 'end'; taken: boolean; acked: boolean };
let callCommand: CallCommand | null = null;
let callCommandSeq = 0;
const callCommandWaiters = new Set<() => void>();
function stimulusFrame(bytes: number): Buffer {
  const out = Buffer.alloc(bytes);
  for (let i = 0; i < Math.floor(bytes / 2); i += 1) {
    const t = (stimulusSample + i) / 16000;
    const envelope = 0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t);
    const v = envelope * 2600 * (Math.sin(2 * Math.PI * 180 * t) + 0.5 * Math.sin(2 * Math.PI * 360 * t) + 0.25 * Math.sin(2 * Math.PI * 540 * t));
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v))), i * 2);
  }
  stimulusSample += Math.floor(bytes / 2);
  return out;
}

/** INTEL-LIVE-01 CP2: the corpus scenario the emulator evidence runs (a or d), or none. */
function scenarioOf(id: string | undefined): Scenario | null {
  if (id === undefined || id === '') return null;
  if (id !== 'a' && id !== 'd') throw new Error('S806CP3_PROOF_REFUSED: PROOF_ATTENTION_SCENARIO must be a or d');
  if (process.env.PROOF_ATTENTION !== 'ON') throw new Error('S806CP3_PROOF_REFUSED: a scenario needs PROOF_ATTENTION=ON');
  return CORPUS.find((x) => x.id === id)!;
}

const andeelToldFor = new WeakSet<Scenario>();
/**
 * INTEL-LIVE-01 CP2: the annotation oracle of the CP1 corpus proof, live: exactly the scenario's annotation for the USER
 * evidence it is shown (by its text: the scripted recognizer's FINAL is the segment), and ANDEEL's annotated development
 * on ANDEEL's first evidence (the reply's words are the synthetic reply's, not the corpus's; a scenario with none, d, sets
 * CP1's proof subject there). It decides nothing.
 */
function oracleOf(scenario: Scenario, input: AttentionEvaluationInput): AttentionEvaluationResult {
  const developments: AttentionDevelopment[] = [];
  const first = input.newEvidence[0];
  if (input.track === 'USER') {
    for (const e of input.newEvidence) {
      const seg = scenario.segments.find((x) => x.track === 'USER' && x.text === e.text);
      for (const d of seg?.devs ?? []) developments.push({ op: d.op, subjectKey: d.key, label: d.label, kind: d.kind, confidence: 'HIGH', threadRef: null, dependsOnSeq: e.seq });
    }
  } else if (first && !andeelToldFor.has(scenario)) {
    andeelToldFor.add(scenario);
    for (const seg of scenario.segments.filter((x) => x.track === 'QANDEEL')) {
      for (const d of seg.devs) developments.push({ op: d.op, subjectKey: d.key, label: d.label, kind: d.kind, confidence: 'HIGH', threadRef: null, dependsOnSeq: first.seq });
    }
    // A scenario with no ANDEEL annotation (d): CP1's proof subject, as the gate's evaluator always set it.
    if (developments.length === 0) developments.push({ op: 'SET', subjectKey: 'proof_qandeel_subject', label: 'موضوع اختباري', kind: 'TOPIC', confidence: 'HIGH', threadRef: null, dependsOnSeq: first.seq });
  }
  return developments.length === 0
    ? { kind: 'NONE', developments: [], contextCarry: null, usage: null, providerMs: 0 }
    : { kind: 'DEVELOPMENTS', developments, contextCarry: null, usage: null, providerMs: 0 };
}

/**
 * INTEL-LIVE-01 CP2 (B6′): with `PROOF_ORACLE_LATENCY=CP1`, each answer of the stand-in evaluator is held for the CP1
 * corpus proof's provider latency model (650 ms + a seeded 0 – 850 ms, prng 204), so developments reach the phone when
 * a provider's would and the in-speech / tail split is exercised. The latency is the stand-in's; nothing else changes.
 */
function withProviderLatency(inner: AttentionEvaluator): AttentionEvaluator {
  let seed = 204;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  return {
    evaluate: async (input, signal) => {
      const result = await inner.evaluate(input, signal);
      const ms = Math.round(650 + next() * 850);
      await new Promise<void>((resolve) => { const t = setTimeout(resolve, ms); signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true }); });
      return signal.aborted ? { kind: 'TIMEOUT', usage: null, providerMs: ms } : { ...result, providerMs: ms } as AttentionEvaluationResult;
    },
  };
}

/**
 * R4 / F-F: the speech sink as composed, with each PLAYOUT the engine judged a VIOLATION reported in numbers only: the
 * reply it names, the chunk and instant the phone confirmed, what this connection sent for that reply, and the rule's
 * chunk bound. Nothing is changed: the verdict is the engine's.
 */
function watchedSink(sink: LiveCallSpeechSink): LiveCallSpeechSink {
  return {
    open(channel) {
      const sent = new Map<number, { count: number; maxSeq: number }>();
      const last = new Map<number, { chunkSeq: number; playedMs: number; verdict: string }>();
      let lastPushAt: number | null = null;
      openStreams += 1;
      openEpochs.add(channel.epoch);
      if (holdFollowsCall) {
        heldEpochs.add(channel.epoch);
        evidence('attention-hold-followed', { epoch: channel.epoch });
      }
      const stream = sink.open({
        ...channel,
        accessToken: () => channel.accessToken(), latestCaptureMs: () => channel.latestCaptureMs(),
        settleUserTrack: () => channel.settleUserTrack(), andeelEndMs: () => channel.andeelEndMs(),
        andeelSilence: (endMs) => channel.andeelSilence(endMs), andeelAppend: (packet, clockMs) => channel.andeelAppend(packet, clockMs),
        settleAndeelTrack: () => channel.settleAndeelTrack(), send: (message) => channel.send(message),
        // INTEL-LIVE-01 CP2: the connection's v3 disclosure, forwarded as it is (the lane reaches the phone through it).
        discloseAttention: channel.discloseAttention ? (disclosure) => {
          const at = Date.now();
          if (heldEpochs.has(channel.epoch)) {
            evidence('attention-withheld', { epoch: channel.epoch, frame: disclosure.kind, seq: disclosure.seq });
            return 'NOT_LISTENING';
          }
          const delivery = channel.discloseAttention!(disclosure);
          evidence('attention-sent', disclosure.kind === 'EVENT'
            ? { epoch: channel.epoch, sentAt: at, frame: 'EVENT', seq: disclosure.seq, op: disclosure.op, track: disclosure.subject.track, producedClockMs: disclosure.producedClockMs, delivery }
            : { epoch: channel.epoch, sentAt: at, frame: 'STATE', seq: disclosure.seq, entries: disclosure.entries.length, delivery });
          return delivery;
        } : undefined,
        sendReplyAudio: (packet) => {
          const was = sent.get(packet.callTurnIndex) ?? { count: 0, maxSeq: -1 };
          sent.set(packet.callTurnIndex, { count: was.count + 1, maxSeq: Math.max(was.maxSeq, packet.chunkSeq) });
          channel.sendReplyAudio(packet);
        },
      });
      return {
        ...stream,
        push: (pcm, captureMs) => {
          // R4: the phone's uplink is carried by its JS thread; a long gap between frames is a stalled phone (counted, no audio).
          const at = Date.now();
          if (lastPushAt !== null && at - lastPushAt >= 400) evidence('uplink-gap', { epoch: channel.epoch, ms: at - lastPushAt, captureMs });
          lastPushAt = at;
          if (stimulusFrames > 0) {
            stimulusFrames -= 1;
            if (stimulusFrames === 0) {
              evidence('stimulus-end', { epoch: channel.epoch, captureMs });
              for (const wake of [...stimulusWaiters]) wake();
            }
            stream.push(stimulusFrame(pcm.length), captureMs);
            return;
          }
          stream.push(pcm, captureMs);
        },
        // R3 WP1: a class instance's methods are not spread: without this the engine never heard the MUTE.
        uplinkMuted: (muted) => stream.uplinkMuted?.(muted),
        bargeIn: (input) => stream.bargeIn(input), textTurn: (input) => stream.textTurn(input),
        drain: () => stream.drain(),
        close: () => {
          openStreams -= 1;
          openEpochs.delete(channel.epoch);
          stream.close();
        },
        playout: async (input) => {
          const verdict = await stream.playout(input);
          if (verdict === 'VIOLATION') {
            const mine = sent.get(input.callTurnIndex) ?? null;
            evidence('playout-violation', {
              epoch: channel.epoch, callTurnIndex: input.callTurnIndex, chunkSeq: input.chunkSeq, playedMs: input.playedMs,
              sentHere: mine?.count ?? 0, maxSeqSentHere: mine?.maxSeq ?? null,
              insideChunk: input.playedMs >= input.chunkSeq * 20 && input.playedMs <= (input.chunkSeq + 1) * 20,
              previous: last.get(input.callTurnIndex) ?? null,
            });
          }
          last.set(input.callTurnIndex, { chunkSeq: input.chunkSeq, playedMs: input.playedMs, verdict });
          return verdict;
        },
      };
    },
  };
}

/**
 * INTEL-LIVE-01 CP1 (the iOS Targeted Gate): the scripted recognizer's FINAL carries no position (0 – 0), which the turn's
 * words never needed. The attention lane places evidence on the call clock, so here each FINAL is placed where the stream
 * stood when the engine forced it, its last 500 ms being the finalize silence (CALL_ENDPOINTING), as a real recognizer's
 * word times would place it. Nothing else of the recognizer changes.
 */
function placedRecognition(inner: RealtimeRecognition): RealtimeRecognition {
  return {
    openStream: async (request) => {
      const session = await inner.openStream(request);
      let streamMs = 0;
      const events = session.events[Symbol.asyncIterator]();
      return {
        send: async (chunk: Buffer) => {
          streamMs += chunk.length / 32;
          await session.send(chunk);
        },
        events: {
          [Symbol.asyncIterator]: () => ({
            next: async () => {
              const next = await events.next();
              if (next.done || next.value.kind !== 'FINAL' || next.value.speech.endMs > 0) return next;
              const endMs = Math.max(20, Math.round(streamMs) - 500);
              return { done: false as const, value: { kind: 'FINAL' as const, speech: { ...next.value.speech, startMs: Math.max(0, endMs - 1_000), endMs } } };
            },
          }),
        },
        finalize: () => session.finalize(),
        end: () => session.end(),
        abort: () => session.abort(),
      };
    },
  };
}

/** R2: the semantic establishment's RPCs (the S8B-05 CP3 analysis proof's allowlist), beside the server_* functions. */
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0222, Addendum D; declared): the repository commits through the v2
// half and FINAL coordinators (v1 without the Same-SP sequence argument); v1 is executable by no role, so the allowlist names v2.
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 T6-B (migration 0226; declared): production now commits through the claim-fenced
// server_commit_call_analysis_half_v1 / server_commit_finalized_exchange_v1 wrappers; their jsonb arguments are encoded as the
// v2 coordinators' are (a server_* name alone would leave an array of objects a Postgres array literal, 22P02).
const SEMANTIC_RPC = /^(?:server_commit_call_analysis_half_v1|server_commit_finalized_exchange_v1|commit_conversation_units_call_half_v2|commit_finalized_exchange_with_full_semantic_chain_v2|get_conversation_full_semantic_integrated_batch_snapshot_v1|get_conversation_full_semantic_runtime_context_v1|get_conversation_thread_identity_dossier_page_v1)$/u;

/** A value as PostgREST would pass it: the call RPCs' arrays as they are; the semantic RPCs' as the CP3 proof encodes them. */
function rpcValue(name: string, v: unknown): unknown {
  if (SEMANTIC_RPC.test(name)) {
    return Array.isArray(v) && v.length > 0 && v.every((e) => typeof e === 'string') ? v : v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
  }
  // INTEL-LIVE-01 CP1: 0204's writer takes its events as jsonb (an array of objects), as PostgREST sends any JSON value.
  // RECOVERY-01 Task 9 (ITG-T9): so does 0233's writer its preferences (p_preferences jsonb, an array of objects).
  if (name === 'server_record_call_attention_evaluation_v1' || name === 'server_record_reply_intents_v1') return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v;
}

/** PostgREST's service_role hop, as a shim (the CP4 proof's): the same function, the same role, the same error identity. */
class PgServiceRoleRpc {
  constructor(private readonly pool: PgPool) {}

  async rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
    if (!/^(?:server_[a-z0-9_]+|begin_ai_provider_call_v[124]|settle_ai_provider_call_v[34])$/u.test(name) && !SEMANTIC_RPC.test(name)) throw new Error('S806CP3_PROOF_RPC_NAME');
    const entries = Object.entries(body);
    const args = entries.map(([key], i) => `${key} => $${i + 1}`).join(', ');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE service_role');
      const result = await client.query(`SELECT * FROM public.${name}(${args})`, entries.map(([, v]) => rpcValue(name, v)));
      await client.query('COMMIT');
      return JSON.parse(JSON.stringify(result.rows)) as T;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      const e = error as { code?: string; message?: string };
      // The refusing function, its SQLSTATE and the database's own refusal text (first line; the proof's content is synthetic).
      evidence('rpc-error', { rpc: name, code: e.code ?? null, reason: String(e.message ?? '').split(/\r?\n/u)[0]!.slice(0, 160) });
      throw new DataApiError(400, { databaseCode: e.code, databaseMessage: e.message });
    } finally {
      client.release();
    }
  }
}

/**
 * CTKL-01 (ITG-07, run 47546713586): PostgREST answers a `bigint` column as a JSON NUMBER; node-postgres decodes int8
 * (OID 20) as a string. The owner hop decodes it as PostgREST does, so an owner read that checks its integer type (the
 * temporal v2 read's `world_version`, 0213) sees what production sends. Every other type keeps node-postgres' decoding.
 */
const POSTGREST_OWNER_TYPES: PgTypes = {
  getTypeParser: (oid, format) => (oid === 20 && format !== 'binary' ? (value: string) => Number(value) : pgTypes.getTypeParser(oid, format)),
};

/**
 * PostgREST's owner hop, as a shim: `authenticated` with the owner's claims, RPC only.
 * R3 WP2 (ITG-07, run 53048144779): PostgREST gives each argument by the type the function DECLARES, so a list for a `jsonb` argument is JSON; node-postgres
 * writes any list as a PostgreSQL array, which 0328's live map refuses (its `p_regions`). The declared types are read from the catalogue, never from a name here.
 */
class PgOwnerDataApi {
  private readonly jsonArguments = new Map<string, Promise<ReadonlySet<string>>>();

  constructor(private readonly pool: PgPool) {}

  /** The names of a function's json / jsonb arguments. */
  private jsonArgumentsOf(name: string): Promise<ReadonlySet<string>> {
    const known = this.jsonArguments.get(name);
    if (known) return known;
    const read = this.pool.query(`SELECT p.proargnames[a.i] AS name FROM pg_proc p CROSS JOIN LATERAL unnest(p.proargtypes::oid[]) WITH ORDINALITY a(type, i)
      WHERE p.pronamespace = 'public'::regnamespace AND p.proname = $1 AND a.type IN ('json'::regtype, 'jsonb'::regtype)`, [name])
      .then((found) => new Set((found.rows as { name: string }[]).map((row) => row.name)));
    this.jsonArguments.set(name, read);
    read.catch(() => this.jsonArguments.delete(name));
    return read;
  }

  async request<T>(accessToken: string, path: string, init: { body?: string } = {}): Promise<T> {
    if (accessToken !== PROOF_BEARER) throw new DataApiError(401);
    const name = /^rpc\/([a-z0-9_]+)$/u.exec(path)?.[1];
    if (!name) throw new Error('S806CP3_PROOF_OWNER_PATH');
    const entries = Object.entries(JSON.parse(init.body ?? '{}') as Record<string, unknown>);
    const args = entries.map(([key], i) => `${key} => $${i + 1}`).join(', ');
    const json = await this.jsonArgumentsOf(name);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE authenticated');
      await client.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: PROOF_USER, role: 'authenticated' })]);
      const result = await client.query({ text: `SELECT * FROM public.${name}(${args})`, values: entries.map(([key, v]) => (json.has(key) && v !== null ? JSON.stringify(v) : v)), types: POSTGREST_OWNER_TYPES });
      await client.query('COMMIT');
      return JSON.parse(JSON.stringify(result.rows)) as T;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      const e = error as { code?: string; message?: string };
      throw new DataApiError(400, { databaseCode: e.code, databaseMessage: e.message });
    } finally {
      client.release();
    }
  }
}

/** CTKL-01 (QAN-BL-VOICE-10): how the following replies fail at their source, set by `POST /proof/reply-failure` (null: they do not). */
type ProofReplyFailure = 'TRANSIENT' | 'PERMANENT' | 'TIMEOUT' | 'SPEECH';
const proofReplyFailure: { kind: ProofReplyFailure | null } = { kind: null };

/**
 * RECOVERY-01 Task 9 (ITG-T9): `POST /proof/reply-marker` arms it; the NEXT reply streamed takes it, once. The words its
 * preference marker cites are the scripted recognizer's latest FINAL, which is the turn that reply answers (kept here,
 * never logged).
 */
const proofReplyMarker: { armed: boolean } = { armed: false };
const lastScriptedFinal: { text: string | null } = { text: null };

/**
 * The scripted FINAL's leading words that a marker can cite as they are (0233 grounds them in the turn's own words): whole
 * words, none carrying a control character, a bracket or the marker's bar, at most 120 characters; null when none.
 */
function citableWords(text: string | null): string | null {
  if (text === null) return null;
  const words: string[] = [];
  for (const word of text.trim().split(/\s+/u)) {
    if (/[\u0000-\u001F\u007F-\u009F<>[\]{}|]/u.test(word) || [...[...words, word].join(' ')].length > 120) break;
    words.push(word);
  }
  const said = words.join(' ');
  return [...said].length >= 2 ? said : null;
}

/** The end block the armed reply carries (rule 5b of reply-intent-markup.ts: intent markers, each on its own line). */
function replyMarkerTail(final: string | null): { text: string; grounded: boolean } {
  const said = citableWords(final);
  return {
    text: `\n[[act:REPLAY | part: choose]]${said === null ? '' : `\n[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: ${said}]]`}`,
    grounded: said !== null,
  };
}

/** The synthetic DeepSeek: one fixed proof reply per turn, streamed in three pieces (fixture text, not a model's). */
class SyntheticDeepSeek {
  private k = 0;

  readonly create = async (_body: Record<string, unknown>, options: { signal?: AbortSignal } = {}): Promise<AsyncIterable<Record<string, unknown>>> => {
    this.k += 1;
    const k = this.k;
    const signal = options.signal;
    // The provider's own answers, as the SDK raises them (the router classifies by these classes and statuses only).
    if (proofReplyFailure.kind === 'TRANSIENT') throw APIError.generate(503, { error: { message: 'synthetic' } }, undefined, new Headers());
    if (proofReplyFailure.kind === 'PERMANENT') throw APIError.generate(401, { error: { message: 'synthetic' } }, undefined, new Headers());
    const wait = (ms: number) => new Promise<void>((resolve, reject) => {
      if (signal?.aborted) return reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      const timer = setTimeout(resolve, ms);
      signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      }, { once: true });
    });
    const content = (text: string) => ({ choices: [{ index: 0, delta: { content: text }, finish_reason: null }] });
    const neverAnswers = proofReplyFailure.kind === 'TIMEOUT';
    // RECOVERY-01 Task 9 (ITG-T9): the armed marker goes to the next reply that is streamed (a failed one is no reply).
    const marker = proofReplyMarker.armed && !neverAnswers ? replyMarkerTail(lastScriptedFinal.text) : null;
    if (marker !== null) {
      proofReplyMarker.armed = false;
      evidence('reply-marker', { step: 'consumed', reply: k, grounded: marker.grounded });
    }
    async function* stream(): AsyncGenerator<Record<string, unknown>> {
      // TIMEOUT: no first token ever comes; the router's own first-token bound ends it.
      if (neverAnswers) await wait(600_000);
      await wait(300);
      yield content(`هذا رد اختباري رقم ${k} من خادم الإثبات.`);
      await wait(120);
      yield content(' الصوت الذي تسمعه نغمة مولدة وليس صوت قنديل،');
      await wait(120);
      yield content(' ويمكنك مقاطعتها بالكلام أو بإرسال رسالة مكتوبة في أي وقت.');
      if (marker !== null) {
        await wait(120);
        yield content(marker.text);
      }
      yield { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] };
      yield { choices: [], usage: { prompt_tokens: 200, completion_tokens: 40 } };
    }
    return stream();
  };
}

/**
 * The reply's voice in the proof: a generated two-tone signal (PCM 24 kHz, 40 ms chunks), about six seconds per reply,
 * so it can be heard, cut by speech (barge-in) and cut by a sent message (T1) on the real phone. Not a voice.
 */
class ProofToneSynthesis implements SpeechSynthesisAdapter {
  readonly provider = 'GEMINI' as const;
  readonly supportsHints = true;
  private static readonly CHUNKS = 150;

  synthesize(request: SpeechSynthesisRequest): SpeechSynthesisSession {
    // SPEECH: the voice service fails before any audio (a known, retryable kind: the call tries once more, then gives up).
    if (proofReplyFailure.kind === 'SPEECH') {
      const failed = Promise.reject(new SpeechSynthesisFailure('UNAVAILABLE', false, true));
      failed.catch(() => undefined);
      return { result: failed, chunks: { async *[Symbol.asyncIterator]() { await failed; } } };
    }
    let settle!: (result: SpeechSynthesisResult) => void;
    const result = new Promise<SpeechSynthesisResult>((resolve) => { settle = resolve; });
    result.catch(() => undefined);
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    return {
      result,
      chunks: {
        async *[Symbol.asyncIterator]() {
          await sleep(250);
          let produced = 0;
          for (let i = 0; i < ProofToneSynthesis.CHUNKS; i += 1) {
            if (request.signal.aborted) {
              settle({ operation: 'GEMINI_SPEECH_GENERATION', voiceId: request.voiceId, hintApplied: true, usage: { completeness: 'ABSENT' } });
              return;
            }
            if (i > 0) await sleep(10);
            const pcm = Buffer.alloc(1_920);
            const frequency = Math.floor(i / 25) % 2 === 0 ? 392 : 523;
            for (let s = 0; s < 960; s += 1) {
              const t = (i * 960 + s) / 24_000;
              pcm.writeInt16LE(Math.round(5_000 * Math.sin(2 * Math.PI * frequency * t)), s * 2);
            }
            produced += 1;
            yield { sequence: i, audio: pcm, contentType: 'audio/pcm' };
          }
          settle({
            operation: 'GEMINI_SPEECH_GENERATION', voiceId: request.voiceId, hintApplied: true, pcmSampleRate: 24_000,
            usage: { completeness: 'COMPLETE', source: 'PROVIDER_REPORTED', inputTokens: Math.ceil(request.text.length / 4), audioOutputTokens: produced * 25 },
          } as SpeechSynthesisResult);
        },
      },
    };
  }
}

/**
 * Proof instrumentation only: WHICH check of the connection refused the phone (PROTOCOL_VIOLATION / OVERLOADED), as the
 * source line of its caller and the connection's phase. No message content, no audio.
 */
function instrumentRefusals(): void {
  const proto = LiveCallConnection.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const name of ['violation', 'overloaded']) {
    const original = proto[name]!;
    proto[name] = function (this: { phase?: string }, ...args: unknown[]) {
      const caller = (new Error().stack ?? '').split('\n')[2]?.trim().replace(/^at /u, '').replace(/.*[\\/]src[\\/]/u, 'src/') ?? '?';
      evidence('refusal', { check: name, caller, phase: this.phase ?? null });
      return original.apply(this, args);
    };
  }
  // An exception inside a queued handler closes with PROTOCOL_VIOLATION too (reason INTERNAL): every close code is noted.
  const lose = proto.lose!;
  // INTEL-LIVE-01 CP1: with the connection epoch the loss ended, for the iOS Targeted Gate's ITG-03 recovery record.
  proto.lose = function (this: { phase?: string; epoch?: number | null }, ...args: unknown[]) {
    evidence('connection-lose', { code: args[0] ?? null, reason: args[1] ?? null, phase: this.phase ?? null, epoch: this.epoch ?? null });
    return lose.apply(this, args);
  };
  // RECOVERY-01 Task 9.1 (R-7): every close the SERVER chose (a refusal, a failed call, a call ended elsewhere, the normal
  // ENDED close) with its code, reason, phase and epoch: the terminal reason of a call the phone could not report.
  const shut = proto.shut!;
  proto.shut = function (this: { phase?: string; epoch?: number | null }, ...args: unknown[]) {
    evidence('connection-shut', { code: args[0] ?? null, reason: args[1] ?? null, phase: this.phase ?? null, epoch: this.epoch ?? null });
    return shut.apply(this, args);
  };
}

async function main(): Promise<void> {
  instrumentRefusals();
  const pool = new Pool({ connectionString: loopbackUrl(), max: 16 });
  const sql = async (text: string, values: unknown[] = []) => (await pool.query(text, values)).rows;
  const asServiceRole = async (text: string, values: unknown[]) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE service_role');
      const result = await client.query(text, values);
      await client.query('COMMIT');
      return result.rows;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  };
  const serverApi = new PgServiceRoleRpc(pool) as unknown as SupabaseServiceRoleApiService;
  const ownerApi = new PgOwnerDataApi(pool) as unknown as SupabaseDataApiService;

  // ---------------------------------------------------------------- the synthetic person, the gates of THIS database
  await sql('INSERT INTO auth.users(id) VALUES ($1) ON CONFLICT DO NOTHING', [PROOF_USER]);
  await sql("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT') ON CONFLICT DO NOTHING", [PROOF_SESSION, PROOF_USER]);
  for (const scope of ['PERSONAL_LIVE_CALL', 'PERSONAL_VOICE_NOTE']) {
    await sql("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'ENABLED', 'SATISFIED', 's8b-06-cp3-device-proof', 'local synthetic device proof')", [scope]);
  }
  await serverApi.rpc('server_grant_voice_recording_consent_v1', { p_user_id: PROOF_USER, p_command_id: randomUUID(), p_consent_version: VOICE_CONSENT_CURRENT });
  // RECOVERY-01 Task 9 (ITG-T9): Personal Replay launched in THIS throwaway database (0169's operator act, the ONLY way its
  // gate changes), so a prepared Replay part is AVAILABLE to 0233's capability read. The proof app reaches no Replay route.
  await sql("SELECT * FROM replay_private.set_replay_launch_capability_v1('PERSONAL_REPLAY', 'ENABLED', 'SATISFIED', 's8b-06-cp3-device-proof', 'local synthetic device proof: ITG-T9')");

  // ---------------------------------------------------------------- the composition: real services, three fake providers
  const telemetry = new TelemetryService(correlation);
  const accounting = new AiProviderCallAccounting(new SupabaseAiProviderCallLedger(serverApi), telemetry, () => correlation.current());
  const deepseek = new SyntheticDeepSeek();
  const router = new DeepSeekModelRouter(loadDeepSeekLiveCallConfig(DEEPSEEK_ENV), { chat: { completions: { create: async () => { throw new Error('S806CP3_NO_UNARY'); } } } } as never,
    telemetry, accountedDeepSeekStreamingChatCompletions({ chat: { completions: { create: deepseek.create } } } as never, 'CONVERSATION_REPLY', accounting));
  const binding = new LiveCallConversationBinding();
  // ISR-01 Stage 5 (CA-S5): the REAL one builder with its REAL knowledge and shared-history reads (0292 / 0293) over THIS database.
  const personalReply = productionPersonalReply({ serviceApi: serverApi, telemetry, correlation });
  // RECOVERY-01 Task 9 (ITG-T9): the REAL capability read and reply intents ledger (0233) over THIS database, composed as
  // ReplyIntentsModule composes it: the owner's reads by the proof bearer, the writer as service_role.
  const replyIntents = new ReplyIntentsService(new ReplyIntentsRepository(ownerApi, serverApi));
  const replyService = new LiveCallReplyService(binding, ownerApi, new SafetyResponseGateService(),
    new InteractionPreferencesService({ read: async () => [] } as unknown as InteractionPreferencesRepository), personalReply, router, null, replyIntents);
  replyService.onModuleInit();
  // The scripted recognizer: each end of an utterance is the next numbered synthetic line (never the person's words).
  const scenario: Scenario | null = scenarioOf(process.env.PROOF_ATTENTION_SCENARIO);
  // QAN-BL-VOICE-11 (RECOVERY-01 Task 8): the source has no end. The former 400-line array ran out, and every utterance after
  // it was answered with no words, so no turn committed until a restart (HONOR P6). PROOF_NUMBERED_FROM (default 1) lets a
  // device proof start just below the old boundary and cross it within a few turns.
  const numberedFrom = Number(process.env.PROOF_NUMBERED_FROM ?? '1');
  if (!Number.isSafeInteger(numberedFrom) || numberedFrom < 1) throw new Error('PROOF_NUMBERED_FROM must be a positive integer');
  const numbered = numberedCallLines({ from: numberedFrom });
  // INTEL-LIVE-01 CP2: under a corpus scenario, a FINAL answers the scenario segments spoken since the last one (see
  // spokenSegments); any other utterance (`/proof/speak`) the next numbered line, counted across sessions.
  let numberedNext = numberedFrom - 1;
  const source: () => FakeCallLine | undefined = scenario === null ? numbered : () => {
    if (spokenSegments.length > 0) {
      const texts = spokenSegments.splice(0);
      evidence('scripted-final', { segments: texts.length, numbered: null });
      return texts.map((text) => ({ text }));
    }
    numberedNext += 1;
    evidence('scripted-final', { segments: 0, numbered: numberedNext });
    return numbered();
  };
  // RECOVERY-01 Task 9 (ITG-T9): the latest FINAL's words are kept (in memory only) for the armed reply marker to cite.
  const script: FakeCallScript = () => {
    const line = source();
    const finals: readonly FakeCallFinal[] = line === undefined ? [] : 'text' in line ? [line] : line;
    const last = finals[finals.length - 1];
    if (last !== undefined) lastScriptedFinal.text = last.text;
    return line;
  };
  const recognizer = new FakeCallRecognizer(script, { finalDelayMs: 150 });
  const recognition: RealtimeRecognition = placedRecognition({ openStream: (request) => recognizer.openStream(request) });
  // CTKL-01 (QAN-BL-VOICE-10): the installed, pinned recovery recordings, loaded and verified exactly as the API does.
  const failureLine = callFailureLine(loadCallRecoveryLines());
  // R2: the analysis's one in-process signal: the engine kicks it at a commit, the first audio and an exchange's close, and
  // LiveCallService at the call's activation (S8B-05 CP3).
  const signal = new LiveCallAnalysisSignal();
  // INTEL-LIVE-01 CP1 (the iOS Targeted Gate): the provisional attention lane, ON only with PROOF_ATTENTION=ON, composed by
  // its ONE adapter (liveCallAttentionOf) over 0204's REAL writer and 0191's REAL background permits, bound into the REAL
  // engine as the API binds it. Only the evaluator is a stand-in, so no model is called: shown evidence of a track whose
  // proof subject is not open yet, it sets that one subject; otherwise it answers NONE.
  const attentionBinding = new LiveCallAttentionBinding();
  const attentionEvaluator = new FakeAttentionEvaluator((input: AttentionEvaluationInput): AttentionEvaluationResult => {
    if (scenario !== null) return oracleOf(scenario, input);
    const key = `proof_${input.track.toLowerCase()}_subject`;
    const first = input.newEvidence[0];
    if (!first || input.openSubjects.some((s) => s.subjectKey === key)) return { kind: 'NONE', developments: [], contextCarry: null, usage: null, providerMs: 0 };
    return {
      kind: 'DEVELOPMENTS', contextCarry: null, usage: null, providerMs: 0,
      developments: [{ op: 'SET', subjectKey: key, label: 'موضوع اختباري', kind: 'TOPIC', confidence: 'HIGH', threadRef: null, dependsOnSeq: first.seq }],
    };
  });
  const engine = new LiveCallTurnEngine(new CallTurnRepository(serverApi), binding, recognition, fakeCallSynthesisRoute(new ProofToneSynthesis()), telemetry, signal, failureLine, attentionBinding);
  engine.observe((o: CallTurnObservation) => evidence('turn', o as unknown as Record<string, unknown>));

  // ---------------------------------------------------------------- R2: the live analysis (S8B-05 CP3), real, over fakes
  // The REAL worker, queue repository, background permits and semantic establishment (B1, the Thread layer, LF) over
  // THIS database. Only the four layer providers are synthetic (no model is called): the S8B-05 CP3 analysis proof's
  // segmentation (one unit per sentence) and focus (a USER turn's first unit starts a focus on its first word), and a
  // Thread provider that establishes the FIRST such focus by TE-01 on that word (so the phone's Map has a Thread to show)
  // and then answers NO_ESTABLISHMENT, as that proof's does; with PROOF_R2_THREAD=none it never establishes (that proof's
  // own configuration). Run 4 found why a call stalled after an establishment: when the establishing USER CU is followed
  // at once by a USER CU that starts another focus (the reply between them was interrupted before a word was heard, so it
  // has no unit), the database's relation (0070 `conversation_thread_cu_relation_v1`, `bound_sp < cu.session_position`)
  // counts the establishing CU as away from its own Thread and derives SUSTAINED_DEPARTURE, while the reducer
  // derives none (docs/thread-lifecycle-cross-session-continuity-v1.md §3: never away while its attention is on the
  // Thread's bound focus): THREAD_LIFECYCLE_TRANSITIONS_NOT_CANONICAL, the item PARKED, every later item behind it.
  type Bindings = ConstructorParameters<typeof ConversationSemanticEstablishmentService>;
  type FocusProvider = ReturnType<Bindings[2]>['provider'];
  type FocusProposal = Awaited<ReturnType<FocusProvider['propose']>>;
  type ThreadProvider = ReturnType<Bindings[3]>['provider'];
  type ThreadProposal = Awaited<ReturnType<ThreadProvider['propose']>>;
  const layerCalls = { segmentation: 0, focus: 0, thread: 0 };
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const segmentation = {
    propose: async (request: CuSegmentationRequest) => {
      layerCalls.segmentation += 1;
      await wait(40);
      const units: SourceAnchor[] = request.sourceText.split(/(?<=[.؟!])\s+/u).map((text) => text.trim()).filter((text) => text.length > 0)
        .map((text) => ({ text, occurrence: 1 }));
      return { units };
    },
  };
  const focus: FocusProvider = {
    propose: async (request) => {
      layerCalls.focus += 1;
      await wait(40);
      const none: FocusProposal = {
        functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null, references: [], claimAttributions: [],
        attention: { kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, groundingAnchor: null, reason: 'INCIDENTAL_OR_SUBORDINATE' },
      };
      if (request.currentCu.sourceRole !== 'USER' || request.currentCu.ordinalWithinTurn !== 0) return none;
      const word = request.currentCu.committedText.split(/\s+/u)[0]!;
      return {
        ...none,
        references: [{ anchor: { text: word, occurrence: 1 }, state: 'RESOLVED', resolvedHandleId: null, candidateHandleIds: [], newReference: true }],
        attention: { kind: 'START_NEW_FOCUS', existingFocusCandidateId: null, groundingAnchor: { text: word, occurrence: 1 }, reason: 'DIRECT_SUBJECT' },
      };
    },
  };
  let threadProposed = process.env.PROOF_R2_THREAD === 'none';
  const thread: ThreadProvider = {
    propose: async (request): Promise<ThreadProposal> => {
      layerCalls.thread += 1;
      await wait(40);
      if (threadProposed || request.currentCu.sourceRole !== 'USER' || request.currentFocusSemantics.attention.kind !== 'START_NEW_FOCUS') {
        return { decision: 'NO_ESTABLISHMENT', path: null, evidenceCuIds: [], explicitSelectionAnchor: null };
      }
      const word = request.currentCu.committedText.split(/\s+/u)[0]!;
      threadProposed = true;
      return { decision: 'ESTABLISH_THREAD', path: 'TE-01', evidenceCuIds: [request.currentCu.cuId], explicitSelectionAnchor: { text: word, occurrence: 1 } };
    },
  };
  const continuity = FakeThreadContinuityProvider.nominatingAll({ decision: 'DISTINCT_NEW', threadId: null, candidateThreadIds: [], currentEvidenceReferenceIndexes: [], priorEvidenceRefs: [] });
  const permits = new DatabaseBackgroundPermitGate(serverApi);
  const attentionLane = process.env.PROOF_ATTENTION === 'ON' ? liveCallAttentionOf({
    evaluator: process.env.PROOF_ORACLE_LATENCY === 'CP1' ? withProviderLatency(attentionEvaluator) : attentionEvaluator, store: new CallAttentionRepository(serverApi), permits,
    // Kinds, tracks and outcomes only: never a word or a label.
    observe: (_callId, o) => evidence('attention', { observation: o.kind, track: 'track' in o ? o.track : null, outcome: 'outcome' in o ? o.outcome : null, reason: 'reason' in o ? o.reason : null }),
    signal: (op, outcome) => evidence('attention-signal', { op, outcome }),
  }) : null;
  if (attentionLane) {
    attentionBinding.bind(attentionLane);
    evidence('attention-lane', { state: 'ON' });
  }
  const synthetic = { providerName: 'OPENAI', providerModel: 'gpt-5-mini' } as const;
  const semantic = new ConversationSemanticEstablishmentService(
    new ConversationSemanticRuntimeRepository(serverApi),
    () => ({ provider: segmentation, ...synthetic }),
    () => ({ provider: focus, ...synthetic }),
    () => ({ provider: thread, ...synthetic }),
    () => ({ provider: continuity, ...synthetic }),
    permits,
  );
  const worker = new CallAnalysisWorker({
    store: new CallAnalysisRepository(serverApi), semantic, permits, safety: replyService, start: callAnalysisStart(), maxClaimHoldMs: callAnalysisClaimBoundMs(CALL_ANALYSIS_POLICY.permitWaitMs, callAnalysisChainTimeouts()),
    // INTEL-LIVE-01 CP1: the attention settlement, composed as CallAnalysisWorkerHost composes it, only while the lane is ON.
    attentionSettlement: attentionLane ? signallingAttentionSettlement(new CallAttentionRepository(serverApi), attentionLane) : undefined,
    // Ids, counts and outcomes only; the periodic scan's kicks are left out.
    observe: (o: CallAnalysisObservation) => {
      if (o.kind === 'KICK' && o.reason === 'SCAN') return;
      evidence('analysis', { ...(o as unknown as Record<string, unknown>), layerCalls: { ...layerCalls } });
    },
  });
  signal.bind(worker);
  worker.start();

  /** R2: what the phone reads of the Analysis, as the real controllers answer it: the live head, counts, never content. */
  const observed = <T extends object>(read: string, target: T): T => new Proxy(target, {
    get(object, property, receiver) {
      const value = Reflect.get(object, property, receiver) as unknown;
      if (typeof value !== 'function') return value;
      return async (...args: unknown[]) => {
        const out = (await (value as (...a: unknown[]) => Promise<unknown>).apply(object, args)) as Record<string, unknown> | unknown[] | null;
        const counts: Record<string, unknown> = {};
        if (out && !Array.isArray(out)) {
          for (const [key, v] of Object.entries(out)) {
            if (Array.isArray(v)) counts[key] = v.length;
            else if (typeof v === 'number' || (typeof v === 'string' && /^(?:liveHead|kind|state)$/u.test(key))) counts[key] = v;
            else if (v && typeof v === 'object' && 'kind' in v) counts[key] = (v as { kind: unknown }).kind;
          }
        } else if (Array.isArray(out)) counts.items = out.length;
        evidence('analysis-read', { read, method: String(property), ...counts });
        return out;
      };
    },
  });
  const objects = new InMemoryPrivateAudioObjectStore();
  const media = new VoiceMediaService(new VoiceMediaRepository(serverApi), objects);
  const notes = new VoiceNotesService(new VoiceNotesRepository(serverApi), serverApi, null as never);
  const notesRepository = new VoiceNotesRepository(serverApi);
  const auth = {
    authenticate: async (authorization: string | undefined) => {
      const token = /^Bearer (.+)$/u.exec(authorization ?? '')?.[1] ?? '';
      if (token !== PROOF_BEARER) throw new UnauthorizedException();
      return { userId: PROOF_USER, accessToken: token };
    },
  };

  // ---------------------------------------------------------------- the conversation stand-in (the API's own shape)
  const exchanges = async (limit: number) => {
    const users = (await sql(`SELECT id, content, idempotency_key, created_at, status FROM public.conversation_turns
        WHERE session_id = $1 AND role = 'USER' ORDER BY created_at DESC, id DESC LIMIT $2`, [PROOF_SESSION, limit + 1]));
    const hasOlder = users.length > limit;
    const page = users.slice(0, limit).reverse();
    const ids = page.map((u) => u.id);
    const replies = ids.length === 0 ? [] : await sql(`SELECT id, content, created_at, source_turn_id FROM public.conversation_turns
        WHERE session_id = $1 AND role = 'ASSISTANT' AND status = 'COMPLETED' AND source_turn_id = ANY($2::uuid[])`, [PROOF_SESSION, ids]);
    const bySource = new Map(replies.map((r) => [String(r.source_turn_id), r]));
    const delivery = replies.length === 0 ? [] : await notesRepository.callReplyDelivery(PROOF_USER, PROOF_SESSION, replies.map((r) => String(r.id)));
    const deliveryOf = new Map(delivery.map((d) => [d.turn_id, d.delivery_state]));
    const iso = (v: unknown) => new Date(String(v)).toISOString();
    // S8B-06 CP3 R3: the finished calls through the API's own 0193 read and the same window rule as ConversationService
    // (the newest page: open at the newest end, from its oldest turn when an older page exists).
    const callRows = await notesRepository.sessionFinishedCalls(PROOF_USER, PROOF_SESSION, hasOlder ? iso(page[0].created_at) : null, null);
    const calls = callRows.map((c) => ({ callId: c.call_id, startedAt: iso(c.started_at), endedAt: iso(c.ended_at), endReason: c.end_reason, atMaxLength: c.at_max_length === true })).reverse();
    // RECOVERY-01 Task 9 (ITG-T9): what a reply prepared rides beside a completed reply, read through the REAL service with
    // the proof bearer, by ConversationService's own rule: the ACTION only when the reply was heard to the end, a proposed
    // preference always.
    const shown = page.map((u) => String(u.id)).filter((id) => bySource.has(id));
    const intentsBySource = await replyIntents.list(PROOF_BEARER, shown);
    return {
      exchanges: page.map((u) => {
        const reply = bySource.get(String(u.id));
        const listed: ReplyIntentsView | undefined = intentsBySource.get(String(u.id));
        const heard = reply !== undefined && (deliveryOf.get(String(reply.id)) ?? 'COMPLETE') === 'COMPLETE';
        const intents = listed === undefined ? undefined : heard ? listed
          : listed.preferences.length > 0 ? { action: null, preferences: listed.preferences } : undefined;
        return {
          userTurn: { id: u.id, content: u.content, idempotencyKey: u.idempotency_key, createdAt: iso(u.created_at) },
          replyState: reply ? 'COMPLETED' : u.status === 'FAILED' ? 'FAILED' : 'PENDING',
          assistantTurn: reply ? { id: reply.id, content: reply.content, createdAt: iso(reply.created_at) } : null,
          ...(reply && deliveryOf.has(String(reply.id)) ? { deliveryState: deliveryOf.get(String(reply.id)) } : {}),
          ...(intents ? { replyIntents: intents } : {}),
        };
      }),
      hasOlder,
      ...(calls.length > 0 ? { calls } : {}),
    };
  };

  @Controller('conversation/sessions')
  @UseGuards(SupabaseAuthGuard)
  class ProofConversationController {
    @Get(':sessionId/turns')
    async history(@Param('sessionId') sessionId: string, @Query('limit') limit?: string) {
      if (sessionId !== PROOF_SESSION) throw new HttpException('not found', 404);
      const page = await exchanges(Math.min(Number(limit ?? 30) || 30, 100));
      evidence('history', { exchanges: page.exchanges.length, calls: page.calls?.length ?? 0, replyIntents: page.exchanges.filter((e) => 'replyIntents' in e).length });
      return page;
    }

    @Post(':sessionId/turns')
    @HttpCode(201)
    async submit(@Param('sessionId') sessionId: string, @Body() body: { content?: string; idempotencyKey?: string }) {
      if (sessionId !== PROOF_SESSION || typeof body.content !== 'string' || typeof body.idempotencyKey !== 'string') throw new HttpException('bad request', 400);
      // The database's own turn authorities (create as the owner, claim and finalize as service_role); only the reply text
      // is the proof's fixed line (outside a call; inside one the phone writes over the call, D-05-07).
      let user = (await sql("SELECT * FROM public.conversation_turns WHERE session_id = $1 AND idempotency_key = $2 AND role = 'USER'", [PROOF_SESSION, body.idempotencyKey]))[0];
      if (!user) {
        [user] = await ownerApi.request<Array<Record<string, unknown>>>(PROOF_BEARER, 'rpc/create_user_conversation_turn', {
          body: JSON.stringify({ p_id: randomUUID(), p_session_id: PROOF_SESSION, p_content: body.content, p_idempotency_key: body.idempotencyKey }),
        });
      }
      const answered = await sql("SELECT 1 FROM public.conversation_turns WHERE source_turn_id = $1 AND role = 'ASSISTANT'", [user!.id]);
      if (answered.length === 0) {
        await asServiceRole('SELECT * FROM public.claim_conversation_turn($1, $2, $3, $4, $5)', [PROOF_SESSION, PROOF_USER, user!.id, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT']);
        await asServiceRole('SELECT * FROM public.finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, NULL, NULL, NULL)',
          [PROOF_SESSION, PROOF_USER, user!.id, randomUUID(), 'رد اختباري مكتوب من خادم الإثبات.', 'ALLOW', randomUUID()]);
        user = (await sql('SELECT * FROM public.conversation_turns WHERE id = $1', [user!.id]))[0];
      }
      const reply = (await sql("SELECT * FROM public.conversation_turns WHERE source_turn_id = $1 AND role = 'ASSISTANT'", [user!.id]))[0];
      evidence('written-turn', { userTurn: user!.id });
      return { userTurn: user, ...(reply ? { assistantTurn: reply } : {}) };
    }
  }

  @Controller('proof')
  class ProofControlController {
    @Get('state')
    async state() {
      const call = (await sql(`SELECT id, state, connection_epoch::int AS epoch, started_at, ended_at, end_reason FROM voice_private.calls
          WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [PROOF_USER]))[0] ?? null;
      if (!call) return { call: null };
      const rows = await sql(`SELECT e.call_turn_index::int AS k, e.delivery_state, e.generation_state, e.heard_mark_ms::int AS heard,
          e.produced_audio_ms::int AS produced, e.close_reason, e.barge_in_capture_ms::int AS barge_in, e.committed_epoch::int AS epoch,
          ct.turn_channel, u.content AS user_text, t.content AS reply_text
          FROM voice_private.call_exchanges e JOIN public.conversation_turns u ON u.id = e.user_turn_id
          JOIN public.conversation_call_turns ct ON ct.turn_id = e.user_turn_id
          LEFT JOIN public.conversation_turns t ON t.id = e.assistant_turn_id
          WHERE e.call_id = $1 ORDER BY e.call_turn_index`, [call.id]);
      const segments = await sql(`SELECT o.track, o.storage_key, o.clock_start_ms::int AS s, o.clock_end_ms::int AS e FROM voice_private.recording_objects o
          JOIN voice_private.recordings r ON r.id = o.recording_id WHERE r.call_id = $1 ORDER BY o.track, o.segment_index`, [call.id]);
      const tracks: Record<string, { segments: number; packets: number; clockMs: number }> = {};
      for (const s of segments) {
        const t = (tracks[String(s.track)] ??= { segments: 0, packets: 0, clockMs: 0 });
        const object = objects.objects.get(String(s.storage_key));
        t.segments += 1;
        t.packets += object ? readOggOpus(object.bytes).packets.length : 0;
        t.clockMs += Number(s.e) - Number(s.s);
      }
      const recording = await sql('SELECT recording_state, started_at, retention_expires_at FROM voice_private.recordings WHERE call_id = $1', [call.id]);
      return { call, exchanges: rows, tracks, recording };
    }

    /** THIS throwaway database's realtime capacity (the operator act of 0189), for the CAPACITY_FULL case; 2 is the shipped value. */
    @Post('capacity')
    async capacity(@Query('seats') seats: string) {
      const n = Number(seats);
      if (!Number.isInteger(n) || n < 0 || n > 2) throw new HttpException('seats 0..2', 400);
      await sql("SELECT voice_private.set_live_call_policy_v1($1, 30, 15, 20, 3600, 's8b-06-cp3-device-proof', 'local synthetic device proof: capacity case')", [n]);
      evidence('capacity', { seats: n });
      return { seats: n };
    }

    /** THIS fixture call's start, moved so its 60 minutes end in `seconds` (the CP4 proof's move; no policy changed). */
    @Post('ends-in')
    async endsIn(@Query('seconds') seconds: string) {
      const s = Number(seconds);
      if (!Number.isFinite(s) || s < 5 || s > 600) throw new HttpException('seconds 5..600', 400);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SET LOCAL session_replication_role = 'replica'");
        const moved = await client.query(`UPDATE voice_private.calls SET started_at = clock_timestamp() - interval '3600 seconds' + make_interval(secs => $2)
            WHERE user_id = $1 AND state <> 'ENDED' RETURNING id`, [PROOF_USER, s]);
        await client.query('COMMIT');
        evidence('ends-in', { seconds: s, moved: moved.rows.length });
        return { moved: moved.rows.length };
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    }
    /** INTEL-LIVE-01 CP1: arms the stimulus for `ms` of uplink (see stimulusFrame). */
    @Post('speak')
    speak(@Query('ms') ms: string) {
      const n = Number(ms);
      if (!Number.isInteger(n) || n < 200 || n > 5000) throw new HttpException('ms 200..5000', 400);
      if (openStreams === 0) throw new HttpException('no call connection is open', 409);
      stimulusFrames = Math.ceil(n / 20);
      evidence('stimulus', { ms: n });
      return { frames: stimulusFrames };
    }

    /**
     * INTEL-LIVE-01 CP2: speaks the scenario's USER turn `turn` (segments `from`..`to`, default all) as the stimulus: each
     * segment for its corpus length, then a
     * 650 ms pause (an utterance ends, the turn does not); the turn ends after its last segment (the endpointer commits it).
     * Answers at once; each segment's start and end are evidence (`scenario-segment`), the turn's end `scenario-turn-end`.
     */
    @Post('speak-scenario')
    speakScenario(@Query('turn') turn: string, @Query('from') from?: string, @Query('to') to?: string) {
      if (scenario === null) throw new HttpException('no scenario', 409);
      if (openStreams === 0) throw new HttpException('no call connection is open', 409);
      const index = Number(turn);
      const all = scenario.segments.filter((x) => x.track === 'USER' && x.turn === index);
      const first = from === undefined ? 0 : Number(from);
      const last = to === undefined ? all.length - 1 : Number(to);
      if (!Number.isInteger(first) || !Number.isInteger(last) || first < 0 || last >= all.length || first > last) throw new HttpException('no such USER turn or segment range', 400);
      const segs = all.slice(first, last + 1);
      void (async () => {
        for (const [k, seg] of segs.entries()) {
          const i = first + k;
          const ms = seg.t1 - seg.t0;
          const used = new Promise<void>((resolve) => { const wake = () => { stimulusWaiters.delete(wake); resolve(); }; stimulusWaiters.add(wake); });
          const startAt = Date.now();
          stimulusFrames = Math.ceil(ms / 20);
          await used;
          spokenSegments.push(seg.text);
          evidence('scenario-segment', { scenario: scenario.id, turn: index, index: i, startAt, endAt: Date.now(), ms, devs: seg.devs.length });
          if (k < segs.length - 1) await new Promise<void>((resolve) => setTimeout(resolve, 650));
        }
        evidence('scenario-turn-end', { scenario: scenario.id, turn: index, from: first, to: last });
      })();
      return { segments: segs.length, from: first, to: last };
    }

    /** INTEL-LIVE-01 CP2: withholds (on=1) the attention frames of the connections open now and of any that replaces them before `/proof/drop`, or stops withholding (on=0). */
    @Post('attention-hold')
    attentionHold(@Query('on') on: string) {
      if (on !== '1' && on !== '0') throw new HttpException('on 1|0', 400);
      holdFollowsCall = on === '1';
      if (on === '0') heldEpochs.clear();
      else for (const epoch of openEpochs) heldEpochs.add(epoch);
      evidence('attention-hold', { on: on === '1', epochs: [...heldEpochs] });
      return { epochs: [...heldEpochs] };
    }

    /** CTKL-01 (QAN-BL-VOICE-10): how every following reply fails at its source, until `kind=off`. */
    @Post('reply-failure')
    replyFailure(@Query('kind') kind: string) {
      if (!['TRANSIENT', 'PERMANENT', 'TIMEOUT', 'SPEECH', 'off'].includes(kind)) throw new BadRequestException();
      proofReplyFailure.kind = kind === 'off' ? null : kind as ProofReplyFailure;
      evidence('reply-failure', { kind: proofReplyFailure.kind });
      return { kind: proofReplyFailure.kind };
    }

    /**
     * RECOVERY-01 Task 9 (ITG-T9): the NEXT synthetic reply ends with `[[act:REPLAY | part: choose]]` and one
     * `[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: …]]` citing the words of the scripted FINAL it answers (see replyMarkerTail).
     * Armed once; the reply that takes it records `reply-marker` `consumed`. Nothing is written here.
     */
    @Post('reply-marker')
    replyMarker() {
      if (proofReplyMarker.armed) throw new HttpException('a reply marker is already armed', 409);
      proofReplyMarker.armed = true;
      evidence('reply-marker', { step: 'armed' });
      return { armed: true };
    }

    /**
     * RECOVERY-01 Task 9 (ITG-T9): what 0233 recorded for THIS proof person, each row by its exchange's USER turn and the
     * call it belongs to: the action's kind, part, state and resolution, and each preference's field, value and outcome
     * (closed enumerations; the cited words are never kept by 0233), and the person's Interaction Preferences record.
     */
    @Get('reply-intents')
    async replyIntentsRead() {
      const rows = await sql(`SELECT r.source_turn_id AS "sourceTurnId", ct.call_id AS "callId", r.action_kind AS "actionKind",
          r.action_params ->> 'part' AS part, r.action_state AS "actionState", r.resolution, r.action_not_prepared AS "notPrepared",
          r.preference_version AS "preferenceVersion",
          coalesce((SELECT jsonb_agg(jsonb_build_object('field', x.e ->> 'field', 'value', x.e ->> 'value', 'outcome', x.e ->> 'outcome') ORDER BY x.n)
                      FROM jsonb_array_elements(r.preference_outcomes) WITH ORDINALITY x(e, n)), '[]'::jsonb) AS preferences
          FROM public.andeel_reply_intents r LEFT JOIN public.conversation_call_turns ct ON ct.turn_id = r.source_turn_id
          WHERE r.user_id = $1 ORDER BY r.created_at, r.source_turn_id`, [PROOF_USER]);
      const record = (await sql(`SELECT reply_length AS "replyLength", reply_language AS "replyLanguage", humour, explanation_style AS "explanationStyle",
          version FROM public.interaction_preferences WHERE user_id = $1`, [PROOF_USER]))[0] ?? null;
      return { rows, preferences: record, markerArmed: proofReplyMarker.armed };
    }

    /** INTEL-LIVE-01 CP2: cuts every live-call socket now (a network loss); the phone resumes on a new connection. */
    @Post('drop')
    drop() {
      holdFollowsCall = false;
      const n = callSockets.size;
      for (const socket of [...callSockets]) socket.destroy();
      evidence('proof-drop', { sockets: n });
      return { sockets: n };
    }

    /** INTEL-LIVE-01 CP2: whether the proof app's attention probe runs, and in which language its mirror compiles. */
    @Get('probe')
    probe() {
      return { on: process.env.PROOF_PROBE === 'ON', language: process.env.PROOF_PROBE_LANG === 'en' ? 'en' : 'ar' };
    }

    /** INTEL-LIVE-01 CP2: this server's clock, for the probe's offset. */
    @Get('clock')
    clock() {
      return { at: Date.now() };
    }

    /** INTEL-LIVE-01 CP2: the probe's rows (instants, the layer's seq and size, the stage digest; nothing else is kept). */
    @Post('probe/report')
    @HttpCode(204)
    probeReport(@Body() body: { rows?: unknown }) {
      if (process.env.PROOF_PROBE !== 'ON' || !Array.isArray(body?.rows)) throw new HttpException('probe off', 409);
      for (const r of body.rows as Array<Record<string, unknown>>) {
        const ok = (r.kind === 'applied' || r.kind === 'digest' || r.kind === 'tick') && Number.isFinite(r.at) && Number.isInteger(r.seq) && Number.isInteger(r.marks)
          && (r.digest === null || (typeof r.digest === 'string' && /^[0-9a-z]{1,64}$/u.test(r.digest))) && typeof r.stage === 'string' && /^[A-Z_]{1,32}$/u.test(r.stage);
        if (ok) evidence('probe', { row: r.kind, phoneAt: r.at, seq: r.seq, marks: r.marks, digest: r.digest, stage: r.stage });
      }
    }

    /** INTEL-LIVE-01 CP1: queues ONE call command for the proof root (see callCommand); refused while one is unanswered. */
    @Post('call')
    queueCallCommand(@Query('do') op: string) {
      if (op !== 'start' && op !== 'end') throw new HttpException('do start|end', 400);
      if (callCommand !== null && !callCommand.acked) throw new HttpException('a call command is still unanswered', 409);
      callCommandSeq += 1;
      callCommand = { id: callCommandSeq, op, taken: false, acked: false };
      evidence('call-command', { step: 'queued', id: callCommand.id, op });
      for (const wake of [...callCommandWaiters]) wake();
      return { id: callCommand.id, op };
    }

    /**
     * INTEL-LIVE-01 CP1: the proof root takes the queued command, once; held until one is queued or 20 s pass. A request
     * whose connection closed while held takes nothing (a local check: a follower that went away took a command it never ran).
     */
    @Get('call/next')
    async nextCallCommand(@Req() req: { socket?: { destroyed?: boolean } }) {
      if (callCommand === null || callCommand.taken) {
        await new Promise<void>((resolve) => {
          const wake = () => { clearTimeout(timer); callCommandWaiters.delete(wake); resolve(); };
          const timer = setTimeout(wake, 20_000);
          callCommandWaiters.add(wake);
        });
      }
      if (callCommand === null || callCommand.taken || req.socket?.destroyed === true) return { id: null };
      callCommand.taken = true;
      evidence('call-command', { step: 'taken', id: callCommand.id, op: callCommand.op });
      return { id: callCommand.id, op: callCommand.op };
    }

    /** INTEL-LIVE-01 CP1: what the app did with the command it took (the owner's stage just after), recorded once. */
    @Post('call/ack')
    ackCallCommand(@Query('id') id: string, @Query('outcome') outcome: string, @Query('stage') stage: string) {
      if (callCommand === null || String(callCommand.id) !== id || !callCommand.taken || callCommand.acked) throw new HttpException('no such taken command', 409);
      if (!/^[A-Z_]{1,32}$/u.test(outcome ?? '') || !/^[A-Z_]{1,32}$/u.test(stage ?? '')) throw new HttpException('outcome and stage', 400);
      callCommand.acked = true;
      evidence('call-command', { step: 'executed', id: callCommand.id, op: callCommand.op, outcome, stage });
      return { id: callCommand.id };
    }

    /**
     * RECOVERY-01 Task 9.1 (R-7): the app's own account of its call, as the proof root's trace reports each change of the
     * CallOwner (`s806cp3-call-trace.ts`): the stage, the notice, whether the end was unchosen, the phone's clock. Closed
     * enumerations only; never a person, a word or a byte.
     */
    @Post('call/trace')
    traceCall(@Query('seq') seq: string, @Query('stage') stage: string, @Query('notice') notice: string, @Query('stopped') stopped: string, @Query('at') at: string) {
      if (!/^[0-9]{1,6}$/u.test(seq ?? '') || !/^[0-9]{1,15}$/u.test(at ?? '') || !/^(?:YES|NO)$/u.test(stopped ?? '')
        || !/^[A-Z_]{1,32}$/u.test(stage ?? '') || !/^[A-Z_]{1,32}$/u.test(notice ?? '')) throw new HttpException('seq, stage, notice, stopped and at', 400);
      evidence('client-call', { seq: Number(seq), stage, notice, stopped: stopped === 'YES', phoneAt: Number(at) });
      return { seq: Number(seq) };
    }

    /** INTEL-LIVE-01 CP1: what 0204 recorded of THIS proof's latest call, in counts only (never a label or a word). */
    @Get('attention')
    async attention() {
      const call = (await sql('SELECT id FROM voice_private.calls WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1', [PROOF_USER]))[0] ?? null;
      if (!call) return { call: null };
      const evaluations = await sql(`SELECT track, outcome, count(*)::int AS n FROM voice_private.call_attention_evaluations
          WHERE call_id = $1 GROUP BY track, outcome ORDER BY track, outcome`, [call.id]);
      const events = await sql(`SELECT track, op, count(*)::int AS n FROM voice_private.call_attention_events
          WHERE call_id = $1 GROUP BY track, op ORDER BY track, op`, [call.id]);
      const settlements = await sql(`SELECT track, half_state, count(*)::int AS n FROM voice_private.call_attention_settlements
          WHERE call_id = $1 GROUP BY track, half_state ORDER BY track, half_state`, [call.id]);
      // INTEL-LIVE-01 CP2: the subjects open now, per track (a subject whose latest event is a SET), and the latest event_seq.
      const open = await sql(`SELECT track, count(*)::int AS n FROM (SELECT DISTINCT ON (track, subject_key) track, op FROM voice_private.call_attention_events
          WHERE call_id = $1 ORDER BY track, subject_key, event_seq DESC) latest WHERE op = 'SET' GROUP BY track ORDER BY track`, [call.id]);
      const last = (await sql('SELECT coalesce(max(event_seq), 0)::int AS seq FROM voice_private.call_attention_events WHERE call_id = $1', [call.id]))[0];
      return { call: call.id, evaluatorCalls: attentionEvaluator.inputs.length, evaluations, events, settlements, open, lastSeq: last?.seq ?? 0 };
    }
  }

  @Module({
    controllers: [LiveCallTruthController, VoiceNotesController, ProofConversationController, ProofControlController,
      ConversationTemporalController, ConversationHistoricalProjectionController, ReplyIntentsController],
    providers: [
      // RECOVERY-01 Task 9 (ITG-T9): the REAL reply intents controller (open, dismiss, the preference confirm / dismiss)
      // over the same service the call reply records through.
      { provide: ReplyIntentsService, useValue: replyIntents },
      // R2: the REAL temporal and historical-projection controllers, over the owner's channel, as the API composes them.
      { provide: TemporalDeliveryRepository, useValue: observed('temporal', new TemporalDeliveryRepository(ownerApi)) },
      { provide: HistoricalProjectionRepository, useValue: observed('historical-projection', new HistoricalProjectionRepository(ownerApi)) },
      { provide: LiveCallAnalysisSignal, useValue: signal },
      { provide: SupabaseAuthService, useValue: auth },
      SupabaseAuthGuard,
      { provide: VoiceNotesService, useValue: notes },
      { provide: LIVE_CALL_STORE, useValue: new LiveCallRepository(serverApi) },
      { provide: VoiceMediaService, useValue: media },
      { provide: LIVE_CALL_SPEECH_SINK, useValue: watchedSink(engine) },
      LiveCallService,
      LiveCallGateway,
    ],
  })
  class ProofModule {}

  const app: INestApplication = await NestFactory.create(ProofModule, { logger: ['error', 'warn'] });
  // INTEL-LIVE-01 CP1: each HTTP request's method, path, status and time (never its query, headers or body), so a case
  // that saw nothing happen tells whether the app asked this server at all (the iOS Targeted Gate's run 45612961224:
  // ITG-02's tap reached the app, and the app's own log cannot name the paths it read).
  app.use((req: { method: string; url: string }, res: { statusCode: number; on(event: 'finish', listener: () => void): void }, next: () => void) => {
    const started = Date.now();
    res.on('finish', () => evidence('http', { method: req.method, path: req.url.split('?')[0], status: res.statusCode, ms: Date.now() - started }));
    next();
  });
  // INTEL-LIVE-01 CP2: the live-call sockets (for `/proof/drop`), and the live-call service's clock-mark outcomes.
  (app.getHttpServer() as { on(event: 'upgrade', listener: (req: { url?: string }, socket: { destroy(): void; once(e: 'close', l: () => void): void }) => void): void })
    .on('upgrade', (req, socket) => {
      if (!(req.url ?? '').startsWith(LIVE_CALL_PATH)) return;
      callSockets.add(socket);
      socket.once('close', () => callSockets.delete(socket));
    });
  const liveCalls = app.get(LiveCallService);
  const signalled = liveCalls.signal.bind(liveCalls);
  // RECOVERY-01 Task 9.1 (R-7): every outcome of the call's lifecycle (upgrade, begin, resume, activate, fenced, suspend,
  // end, lease, violation, overload) as the production code signals it - closed enumerations, never a person or a word.
  liveCalls.signal = (operation: string, outcome: string) => {
    evidence(operation.startsWith('clock_') ? 'clock-signal' : 'call-signal', { operation, outcome });
    signalled(operation, outcome);
  };
  const port = Number(process.env.PORT ?? 8806);
  await app.listen(port, '127.0.0.1');
  evidence('listening', { port, ws: `ws://127.0.0.1:${port}${LIVE_CALL_PATH}`, user: PROOF_USER, session: PROOF_SESSION });
  const stop = async () => {
    await worker.stop().catch(() => undefined);
    await app.close().catch(() => undefined);
    await pool.end().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
}

main().catch((error: unknown) => {
  process.stderr.write(`S806CP3_PROOF_SERVER_FAILED ${(error as Error).message}\n`);
  process.exit(1);
});
