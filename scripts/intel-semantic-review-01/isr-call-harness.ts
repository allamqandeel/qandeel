// INTEL-SEMANTIC-REVIEW-01 (ISR-01) — the LIVE CALL RECONCILIATION HARNESS (WP1.8 call path; contract §10 spoken
// validation, FIX-03). Operator / test tool: never a CI step against a shared database, never imported by production code.
//
//   ISR_DB=isr_<name> node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json \
//     scripts/intel-semantic-review-01/isr-call-harness.ts [--scenario=<id>[,<id>]] [--out=<file.json>] [--negative=no-precheck] [--stage2=active|reconcile]
//     [--stage3=live --segments=<abs ISR01_CALL_SEGMENTS_V1 json>]
//
// ISR_DB names a DISPOSABLE isr_* database on 127.0.0.1:55640 (or :55630), migrated through ISR-01's migrations (isr-db.mjs
// clone / apply). Everything it writes is synthetic and stays in that database.
//
// What runs, IN PROCESS, as production composes it (live-call.service.ts attach): the call CONNECTION (LiveCallConnection:
// HELLO, real Opus uplink frames, the recording's user track, suspend / resume, END) over the real LiveCallRepository and
// VoiceMediaService (their RPCs served by the PostgREST emulator from the real database functions), whose speech sink is
// the real LiveCallTurnEngine over the real CallTurnRepository (durable commits, Safety, barge-in, closes). What stands in:
//   - the recognizer: FakeCallRecognizer (the script's lines are the finals; word confidences synthetic);
//   - ANDEEL's reply: a fake LiveCallConversation (fixed synthetic pieces, Safety ALLOW) - no reply generation, no provider;
//   - the synthesis route: FakeCallSynthesis; the object store: the in-memory store (segment bytes are not kept);
//   - the socket: a fake transport; the access token: synthetic (authentication is not exercised).
// ISR-01 ARC 1 Final Corrective Round (B-6.7): the call's ANALYSIS WORKER runs too, in process, as the worker host composes
// it (call-analysis-worker.host.ts): the real CallAnalysisWorker over the real CallAnalysisRepository and the real
// ConversationSemanticEstablishmentService over the real ConversationSemanticRuntimeRepository (its mode-aware cognition
// precheck included), kicked by the call through the real LiveCallAnalysisSignal. What stands in: the four provider
// BINDINGS (segmentation proposes the legal zero-unit batch; focus, Thread and continuity refuse and are counted - none is
// reached by a zero-unit half), the permits (ungated: one call, one session) and the Safety of an ended call (ALLOW).
// Every provider call is COUNTED, per claimed item.
// No provider of any kind is called: the global fetch is the emulator's, which refuses every other origin.
//
// After each scenario it RECONCILES the script against what is durable and reports every MISMATCH CLASS it finds:
//   M-TURNS       the person's committed turns differ from the script's spoken lines (count, order, text)
//   M-REPLIES     an answered turn has no closed ANDEEL turn, or an interrupted one is not recorded as interrupted
//   M-CALL        the call record (state, end reason, connection epoch) is not what the scenario did
//   M-RECORDING   the call has no LIVE_CALL recording, or its user track has no stored segment
//   M-EPISODE     the call is not exactly one episode (0240) of its turns
//   M-HEARING     a spoken turn has no hearing map (0239's bookkeeping), or one is supplied for analysis while paused (DEC-08)
//   M-EVIDENCE    an evidence item (0238) exists for a LEGACY person, or cites a turn that is not permitted
//   M-ANALYSIS    the post-call analysis queue does not hold each committed half once, or holds work on a turn committed
//                 while analysis was not permitted, or the turn's evidence stamp (0236) is not the consent state at commit
//   M-FORGET      the subject forgotten mid-call is still usable after the command
//   M-WORKER      (B-6.7) a queued half is not settled COMPLETE by the worker once the call ended
//   M-PROVIDER    (B-6.7) a half of a turn not permitted at its commit, or of a person whose INTERPRETATION is HELD, asked a
//                 provider; or, in a run with no consent act and nothing held, a half with words was completed without asking
//   M-OWED        (B-6.7) a person turn committed while a responsibility is HELD has no HELD_OWED record (0252), or one
//                 committed while nothing is held has one
// A mismatch is a FINDING of the harness, reported by class with counts and ids only (never text).
//
// ISR-01 ARC 1 Stage 3 (WP3.5, the live-call evaluation): `--stage3=live --segments=<file>` drives a file of TIMED recogniser
// text segments (ISR01_CALL_SEGMENTS_V1, synthetic; see cases/stage3-call-segments.json and the README) through the same live
// call path, ONE person ACTIVE for INTERPRETATION + CONSOLIDATION + RECONCILIATION: each segment is a spoken turn of its own
// duration and gap; the durable interpretation, the live attention lane's evaluator and the consolidation's RECONCILIATION
// answers are controlled BY THE SEGMENTS (durable / live / ref / answer; no model exists behind them); the application's
// ConsolidationWorker runs IN PROCESS during the call (drained on the sampler's tick), and the map is SAMPLED with
// timestamps (topics in force, current attribution, ledger). It reports (content-free) under `stage3`:
//   A1-L1  where the live and durable readings disagreed: the reconciled attribution agrees with the segment's reference
//   A1-L2  late corrections (the reference is not the durable reading) applied DURING the call (committed before END)
//   A1-L3  median / p95 from a reconciling revision's committed_at to the first sample that shows it
//   A1-K2  the topics opened in the first half of the call visible (in force) in a sample taken during the call
//   A1-L4  INVARIANT_TEST: a property of the live path proven by its invariant test, not measured here.
// The report is stamped `composition: CONTROLLED` and `mode: provider-free`.
//
// Stage 3 WP3.5 live-call composition: `--stage3=live --composition=real --segments=<file>` drives the SAME call with the call's
// UNDERSTANDING on the REAL Model Router bindings, composed by the APPLICATION itself (AppModule, as isr-replay.ts composes it:
// in-process stream for Redis, the PostgREST emulator, every unrelated worker off by its own switch, NODE_ENV development):
//   - the durable establishment: the application's ConversationSemanticEstablishmentService (segmentation, the unified
//     interpretation with its retrieval, and the three legacy judges a LEGACY person would use), its shared background permits
//     (DatabaseBackgroundPermitGate) and its claim bound, in a CallAnalysisWorker composed as call-analysis-worker.host.ts
//     composes it (the application's own host is switched off, LIVE_CALL_ANALYSIS_WORKER=off, so exactly one worker claims);
//   - the provisional live attention lane: the application's LIVE_CALL_ATTENTION (productionLiveCallAttention, switched ON by
//     LIVE_CALL_PROVISIONAL_ATTENTION=ON) - the brain evaluator, 0204's writer, the mode-aware stop - and its settlement;
//   - consolidation / reconciliation: a ConsolidationWorker composed as consolidation-worker.host.ts composes it
//     (brainConsolidationBinding over the production accounting, the application's gate and permits, the ended-episode offer),
//     drained on the sampler's tick as in the controlled run (the application's own host stays off).
// What still stands in, by design: the recogniser (each segment's timed FINAL with the case's OWN word confidences - never
// invented - placed on the call clock where its sound was sent), ANDEEL's reply (the fixed stand-in above), the Safety of an
// ended call (ALLOW), synthesis, the socket and the object store. Nothing of the product is changed: this is composition only.
// It runs ONLY under isr-guard.cjs (launched by isr-call-live.mjs; simulated: + the stand-in transport, the acceptance
// stand-ins and this file's call-live stand-ins below), never reads a key, and writes under ISR_OUT: calls.json (every
// provider request with its ROLE - the structured format's name - for isr-cost-by-responsibility.mjs) and summary.json
// (content-free). The segments carry NO controlled reading (isr-call-segments.mjs converts a case); the measures are read
// from what the product recorded (see stage3MeasuresReal), and what a run cannot determine reads NOT_RECORDED, never zero.
// The report is stamped `composition: REAL_MODELS` and the guard's mode (simulated | paid).
// `--paid` on this command line is refused: a paid live-call run goes through isr-call-live.mjs (the guard, the free preflight
// isr-preflight.mjs --tool=call-live, the lane, the key) and is the guard's mode, never an option of the harness.
// Long calls with a REAL recorder (cases ad-013, ad-065): `--recorder=<module>` loads a module exporting
// `createRecognizer(script)` returning a RealtimeRecognition; nothing else changes. Not used here: no provider is called.
import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator } from '../ctkl-01/memory/postgrest-emulator';

if (process.env.ISR_ALLOW_RETIRED !== 'never') throw new Error('NOT RUN: this measures the separate passes 0304 retired; run it from their recovery reference (andeel-recovery-unified-pre-6a1)');
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DB = process.env.ISR_DB ?? '';
const PORT = Number(process.env.ISR_PORT ?? 55640);
if (!/^isr_[a-z0-9_]+$/u.test(DB)) throw new Error('ISR_DB must name a disposable isr_* database');
if (PORT !== 55640 && PORT !== 55630) throw new Error('ISR_PORT is 55640 or 55630');
const args = process.argv.slice(2);
const opt = (n: string) => args.find((x) => x.startsWith(`--${n}=`))?.slice(n.length + 3);
// Stage 3 WP3.5 live-call composition: `--composition=real` (with --stage3=live) composes the call's understanding on the real
// Model Router bindings (see the header); absent (or `controlled`), every run is exactly what it was.
const COMPOSITION = opt('composition') ?? 'controlled';
const REAL = COMPOSITION === 'real';
const CONSENT_TEXT = 'COGNITIVE_ANALYSIS_V9253'; // a synthetic version, installed for the run and removed after it

// The pieces this harness drives (imported after the emulator is installed: the Data API clients read the environment).
interface Kit {
  LiveCallConnection: Json; LiveCallRegistry: Json; LiveCallRepository: Json; VoiceMediaService: Json; VoiceMediaRepository: Json;
  InMemoryPrivateAudioObjectStore: Json; SupabaseServiceRoleApiService: Json; LiveCallTurnEngine: Json; CallTurnRepository: Json;
  LiveCallConversationBinding: Json; FakeCallRecognizer: Json; FakeCallSynthesis: Json; fakeCallSynthesisRoute: Json;
  encodeAudioFrame: Json; decodeReplyAudioFrame: Json; OpusPacketEncoder: Json; UPLINK_OPUS: Json; synthPcm: Json; plainPerformance: Json;
  CallAnalysisWorker: Json; CallAnalysisRepository: Json; ConversationSemanticEstablishmentService: Json; ConversationSemanticRuntimeRepository: Json;
  UNGATED_BACKGROUND_PERMITS: Json; LiveCallAnalysisSignal: Json; InterpretationRuntime: Json; CognitionGateService: Json;
  liveCallAttentionOf: Json; legacyAttentionWriterStopped: Json; signallingAttentionSettlement: Json; CallAttentionRepository: Json; LiveCallAttentionBinding: Json;
  ConsolidationWorker: Json; ConsolidationRepository: Json;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const STAGE3_DUMP = require('./isr-stage3-dump.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PROFILE_LIB = require('./isr-profile.cjs');

/**
 * ISR-01 Stage 3 (contract §3.4, the creation-time duplicate guard, prompt v6): a controlled reading that opens a new topic
 * states that it differs from every topic the request marked possiblySame, on the unit that opens it - the stand-in's
 * readings are its scenario's, so the guard must not refuse them (its own refusal is proved by the specs and the replay).
 */
const differsFromMarked = (topics: readonly Json[] | undefined, unitRef: string): Json[] =>
  (topics ?? []).filter((t: Json) => t.possiblySame === true).map((t: Json) => ({ topic: String(t.ref), units: [unitRef] }));

/**
 * Stage 2: the controlled interpretation of one call half (a stand-in reading, no criterion of the product): the person's
 * unit attends the call's open strand when there is one, else it opens ONE new subject by explicit selection (its own first
 * words), named and stated by them; ANDEEL's unit has no subject. It counts as a provider call of the claimed half.
 */
function controlledInterpretation(count: () => void, seen: Json[]) {
  return { interpret: async (request: Json) => {
    count();
    seen.push({ units: request.units.length, doubtful: request.units.filter((u: Json) => u.hearingDoubtful).length, strands: request.strands.length, topics: request.topics.length });
    const latest = request.strands.at(-1)?.ref ?? null;
    const units: Json[] = []; const subjects: Json[] = []; const signals: Json[] = [];
    let opened = false;
    for (const unit of request.units as Json[]) {
      if (unit.speaker !== 'USER') { units.push({ unit: unit.ref, functions: ['ACKNOWLEDGE'], position: 'RESPONSIVE', replyTo: null, subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'PROPOSED' } }); continue; }
      const words = String(unit.text).split(/\s+/u);
      if (latest !== null || opened) { units.push({ unit: unit.ref, functions: ['INFORM_REPORT'], position: 'FOLLOW_UP', replyTo: null, subject: { kind: opened ? 'NEW' : 'STRAND', ref: opened ? 'N1' : latest, reason: 'DIRECT_SUBJECT', quote: null, owner: 'STATED' } }); continue; }
      opened = true;
      const quote = words.slice(0, 3).join(' ');
      units.push({ unit: unit.ref, functions: ['INFORM_REPORT'], position: 'INITIATING', replyTo: null, subject: { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote, owner: 'STATED' } });
      subjects.push({ ref: 'N1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: [unit.ref], selectionQuote: quote, name: quote, gist: String(unit.text), related: [], differsFrom: differsFromMarked(request.topics, unit.ref) });
      signals.push({ kind: 'SUBJECT_CLEAR', unit: unit.ref, subject: 'N1' });
    }
    return { units, subjects, topicUpdates: [], signals };
  } };
}

/**
 * Stage 2 reconciliation (`--stage2=reconcile`): the controlled DURABLE reading of a three-line call (a stand-in, no criterion
 * of the product). Line 1 opens a topic, line 2 opens a second one, and line 3 is read as continuing the SECOND - while the
 * live lane (below) heard line 3 as the FIRST. The two readings of the same half therefore differ, by construction.
 */
function reconcileInterpretation(count: () => void, seen: Json[], lines: readonly string[]) {
  const quoteOf = (text: string) => text.split(/\s+/u).slice(0, 3).join(' ');
  return { interpret: async (request: Json) => {
    count();
    seen.push({ units: request.units.length, doubtful: request.units.filter((u: Json) => u.hearingDoubtful).length, strands: request.strands.length, topics: request.topics.length, liveSubjects: request.liveSubjects?.length ?? 0 });
    const units: Json[] = []; const subjects: Json[] = []; const signals: Json[] = [];
    for (const unit of request.units as Json[]) {
      const text = String(unit.text);
      if (unit.speaker !== 'USER') { units.push({ unit: unit.ref, functions: ['ACKNOWLEDGE'], position: 'RESPONSIVE', replyTo: null, subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'PROPOSED' } }); continue; }
      if (text === lines[2]) {
        const topic = (request.topics as Json[]).find((t) => t.name === quoteOf(lines[1]));
        const strand = (request.strands as Json[]).find((st) => topic && st.topicRef === topic.ref);
        const subject = strand ? { kind: 'STRAND', ref: strand.ref } : topic ? { kind: 'TOPIC', ref: topic.ref } : null;
        units.push({ unit: unit.ref, functions: ['INFORM_REPORT'], position: 'FOLLOW_UP', replyTo: null,
          subject: subject ? { ...subject, reason: 'DIRECT_SUBJECT', quote: null, owner: 'STATED' } : { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'STATED' } });
        continue;
      }
      const quote = quoteOf(text);
      units.push({ unit: unit.ref, functions: ['INFORM_REPORT'], position: 'INITIATING', replyTo: null, subject: { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote, owner: 'STATED' } });
      subjects.push({ ref: 'N1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: [unit.ref], selectionQuote: quote, name: quote, gist: text, related: [], differsFrom: differsFromMarked(request.topics, unit.ref) });
      signals.push({ kind: 'SUBJECT_CLEAR', unit: unit.ref, subject: 'N1' });
    }
    return { units, subjects, topicUpdates: [], signals };
  } };
}

/**
 * Stage 2 reconciliation: the controlled LIVE reading (the provisional attention lane's evaluator; no model exists behind it).
 * It says nothing until the person's line 3 is heard, then names ONE subject for it, pointing at the FIRST topic of the call
 * when the lane was shown that topic (else at no topic). ANDEEL's own speech develops nothing.
 */
function scriptedAttention(script: { line: string; key: string; label: string }, firstTopic: () => string | null, seen: Json[]) {
  const usage = { promptTokens: 0, cacheHitTokens: 0, completionTokens: 0 };
  return { evaluate: async (input: Json) => {
    const hit = input.track === 'USER' ? (input.newEvidence as Json[]).find((e) => String(e.text) === script.line) : undefined;
    const shown = (input.threads as Json[]).find((t) => t.id === firstTopic())?.id ?? null;
    seen.push({ track: input.track, evidence: input.newEvidence.length, threadsShown: input.threads.length, development: hit !== undefined, pointsAtFirstTopic: hit !== undefined && shown !== null });
    if (hit === undefined) return { kind: 'NONE', developments: [], contextCarry: null, usage, providerMs: 1 };
    return { kind: 'DEVELOPMENTS', contextCarry: null, usage, providerMs: 1,
      developments: [{ op: 'SET', subjectKey: script.key, label: script.label, kind: 'EXPERIENCE', confidence: 'HIGH', threadRef: shown, dependsOnSeq: hit.seq }] };
  } };
}

/** The phone's side of the socket: it keeps the server's messages and the reply audio frames it would play. */
class Transport {
  readonly sent: Json[] = [];
  readonly reply: Array<{ callTurnIndex: number; chunkSeq: number; offsetMs: number; acked: boolean }> = [];
  closed: { code: number; reason: string } | null = null;
  bufferedBytes = 0;
  constructor(private readonly decode: (frame: Buffer) => Json) {}
  sendBinary(frame: Buffer): void {
    const f = this.decode(frame);
    if (f) this.reply.push({ callTurnIndex: f.callTurnIndex, chunkSeq: f.chunkSeq, offsetMs: f.offsetMs, acked: false });
  }
  sendText(text: string): void { this.sent.push(JSON.parse(text)); }
  close(code: number, reason: string): void { this.closed ??= { code, reason }; }
  last(type: string): Json { return this.sent.filter((m) => m.type === type).at(-1); }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(what: string, condition: () => boolean | Promise<boolean>, ms = 15_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await condition())) {
    // Stage 3 WP3.5 live-call composition: a refused ceiling or cap ends the run at once (nothing more is waited for or sent).
    if (stopReason !== null) throw new Error(`HARNESS_STOPPED: ${stopReason} (${what})`);
    if (Date.now() > deadline) throw new Error(`HARNESS_TIMEOUT: ${what}`);
    await pause(10);
  }
}

// ------------------------------------------------------------------------------------------------ scenarios
/** One step of a call: a spoken line (speech then silence), a person's command between turns, a reconnect, or barge-in. */
type Step =
  | { kind: 'SAY'; text: string }
  | { kind: 'BARGE_IN'; text: string }
  | { kind: 'PAUSE' } | { kind: 'RESUME' } | { kind: 'WITHDRAW' }
  | { kind: 'FORGET' }
  | { kind: 'RECONNECT' };
/** `hold`: the responsibility set HELD by the operator before the call (B-6.7: the call goes on, its analysis asks nothing). */
interface Scenario { id: string; title: string; steps: Step[]; hold?: string; stage2?: true; reconcile?: { label: string; key: string; modes: readonly string[] }; stage3?: Segments }

// ------------------------------------------------------------------------------------------------ Stage 3: timed segments
interface Segment { id: string; text: string; startMs: number; endMs: number; ref: string; durable: string; live: string | null; answer?: string }
interface Segments { schema: 'ISR01_CALL_SEGMENTS_V1'; id: string; topics: Array<{ key: string; label: string }>; segments: Segment[] }
const ANSWERS = ['REFERENCE', 'LIVE_ADOPTED', 'DURABLE_STANDS', 'STILL_OPEN'];
/**
 * Stage 3 WP3.5 live-call composition: a segment of a REAL_MODELS run (isr-call-segments.mjs): NO controlled reading; `ref` may
 * be null (the reference says no topic); `labels` when the turn was labelled in several segments; `words` the recogniser's
 * words with the case's own confidences, timed from the segment's start.
 */
interface RealSegment { id: string; text: string; startMs: number; endMs: number; ref: string | null; labels?: Array<{ quote: string; ref: string | null }>; words?: Array<{ w: string; c: number; startMs: number; endMs: number }> }
function readRealSegments(file: string): Segments & { sha256: string } {
  const raw = readFileSync(resolve(file));
  const s = JSON.parse(raw.toString('utf8')) as Json;
  const keys = new Set((s.topics ?? []).map((t: Json) => t.key));
  const segs = (Array.isArray(s.segments) ? s.segments : []) as RealSegment[];
  const okRef = (r: Json) => r === null || keys.has(r);
  const bad = s.schema !== 'ISR01_CALL_SEGMENTS_V1' || !/^[a-z0-9][a-z0-9-]{0,40}$/u.test(String(s.id)) || keys.size === 0 || keys.size !== s.topics.length
    || [...keys].some((k) => !/^[a-z0-9][a-z0-9_-]{0,63}$/u.test(String(k))) || segs.length < 2 || segs.length > 400
    || new Set(segs.map((x) => x.text)).size !== segs.length
    || segs.some((x, i) => typeof x.text !== 'string' || x.text.trim() === '' || !okRef(x.ref) || !(x.endMs > x.startMs) || (i > 0 && x.startMs < segs[i - 1].endMs)
      || (x.labels !== undefined && (!Array.isArray(x.labels) || x.labels.some((l) => !okRef(l.ref))))
      || (x.words !== undefined && (!Array.isArray(x.words) || x.words.length === 0 || x.words.map((w) => w.w).join(' ') !== x.text
        || x.words.some((w) => typeof w.c !== 'number' || !(w.c >= 0 && w.c <= 1) || !(w.endMs >= w.startMs) || w.endMs > x.endMs - x.startMs))));
  if (bad) throw new Error('--segments: not a valid ISR01_CALL_SEGMENTS_V1 file for a real composition');
  // No controlled reading enters a real composition: the models produce the readings.
  if (segs.some((x) => 'durable' in x || 'live' in x || 'answer' in x)) throw new Error('--segments: a REAL_MODELS run takes no controlled reading (durable / live / answer); convert the case with isr-call-segments.mjs');
  return { ...(s as Segments), sha256: createHash('sha256').update(raw).digest('hex') };
}
function readSegments(file: string): Segments {
  const s = JSON.parse(readFileSync(resolve(file), 'utf8')) as Segments;
  const keys = new Set((s.topics ?? []).map((t) => t.key));
  const bad = s.schema !== 'ISR01_CALL_SEGMENTS_V1' || !/^[a-z0-9][a-z0-9-]{0,40}$/u.test(String(s.id)) || keys.size === 0 || keys.size !== s.topics.length
    || [...keys].some((k) => !/^[a-z0-9][a-z0-9_-]{0,63}$/u.test(k)) || !Array.isArray(s.segments) || s.segments.length < 2 || s.segments.length > 40
    || new Set(s.segments.map((x) => x.text)).size !== s.segments.length
    || s.segments.some((x, i) => !keys.has(x.ref) || !keys.has(x.durable) || (x.live !== null && !keys.has(x.live)) || (x.answer !== undefined && !ANSWERS.includes(x.answer))
      || !(x.endMs > x.startMs) || (i > 0 && x.startMs < s.segments[i - 1].endMs) || String(x.text).split(/\s+/u).length < 3);
  if (bad) throw new Error('--segments: not a valid ISR01_CALL_SEGMENTS_V1 file');
  return s;
}
const quoteOf = (text: string) => text.split(/\s+/u).slice(0, 3).join(' ');
/** The name the durable reading gives a topic key: the first words of the segment that opened it. */
const durableNameOf = (s: Segments, key: string) => quoteOf(s.segments.find((x) => x.durable === key)!.text);
/** The controlled DURABLE reading: each person unit is attributed to its segment's `durable` topic (opened by its first segment). */
function segmentInterpretation(count: () => void, seen: Json[], s: Segments) {
  return { interpret: async (request: Json) => {
    count();
    seen.push({ units: request.units.length, strands: request.strands.length, topics: request.topics.length, liveSubjects: request.liveSubjects?.length ?? 0 });
    const units: Json[] = []; const subjects: Json[] = []; const signals: Json[] = []; const opened = new Map<string, string>();
    const none = (unit: Json, owner: string) => units.push({ unit: unit.ref, functions: ['ACKNOWLEDGE'], position: 'RESPONSIVE', replyTo: null, subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner } });
    for (const unit of request.units as Json[]) {
      const seg = unit.speaker === 'USER' ? s.segments.find((x) => x.text === String(unit.text)) : undefined;
      if (!seg) { none(unit, unit.speaker === 'USER' ? 'STATED' : 'PROPOSED'); continue; }
      const topic = (request.topics as Json[]).find((t) => t.name === durableNameOf(s, seg.durable));
      const strand = topic ? (request.strands as Json[]).find((st) => st.topicRef === topic.ref) : undefined;
      if (topic || opened.has(seg.durable)) {
        const subject = strand ? { kind: 'STRAND', ref: strand.ref } : topic ? { kind: 'TOPIC', ref: topic.ref } : { kind: 'NEW', ref: opened.get(seg.durable) };
        units.push({ unit: unit.ref, functions: ['INFORM_REPORT'], position: 'FOLLOW_UP', replyTo: null, subject: { ...subject, reason: 'DIRECT_SUBJECT', quote: null, owner: 'STATED' } });
        continue;
      }
      const ref = `N${opened.size + 1}`; opened.set(seg.durable, ref);
      const quote = quoteOf(seg.text);
      units.push({ unit: unit.ref, functions: ['INFORM_REPORT'], position: 'INITIATING', replyTo: null, subject: { kind: 'NEW', ref, reason: 'DIRECT_SUBJECT', quote, owner: 'STATED' } });
      subjects.push({ ref, sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: [unit.ref], selectionQuote: quote, name: durableNameOf(s, seg.durable), gist: seg.text, related: [], differsFrom: differsFromMarked(request.topics, unit.ref) });
      signals.push({ kind: 'SUBJECT_CLEAR', unit: unit.ref, subject: ref });
    }
    return { units, subjects, topicUpdates: [], signals };
  } };
}
/** The controlled LIVE reading: a person's segment with `live` names that subject, pointing at its topic when the lane was shown it. */
function segmentAttention(s: Segments, threadOf: (key: string) => string | null, seen: Json[]) {
  const usage = { promptTokens: 0, cacheHitTokens: 0, completionTokens: 0 };
  return { evaluate: async (input: Json) => {
    const hits = new Map<string, Json>();
    if (input.track === 'USER') for (const e of input.newEvidence as Json[]) { const seg = s.segments.find((x) => x.text === String(e.text) && x.live !== null); if (seg) hits.set(seg.live!, { e, seg }); }
    seen.push({ track: input.track, evidence: input.newEvidence.length, threadsShown: input.threads.length, developments: hits.size });
    if (hits.size === 0) return { kind: 'NONE', developments: [], contextCarry: null, usage, providerMs: 1 };
    return { kind: 'DEVELOPMENTS', contextCarry: null, usage, providerMs: 1, developments: [...hits.entries()].map(([key, { e }]) => ({ op: 'SET', subjectKey: key,
      label: s.topics.find((t) => t.key === key)!.label, kind: 'EXPERIENCE', confidence: 'HIGH', threadRef: (input.threads as Json[]).find((t) => t.id === threadOf(key))?.id ?? null, dependsOnSeq: e.seq })) };
  } };
}
/** The controlled CONSOLIDATION: a RECONCILIATION is answered per its segment (`answer`, default REFERENCE: the verdict that makes the reference true). */
function segmentConsolidation(s: Segments, seen: Json) {
  return { consolidate: async (request: Json) => {
    if (request.scopeKind !== 'RECONCILIATION') { seen.otherScopes += 1; return { verdict: null, topics: [], reattributions: [] }; }
    const unit = (request.units as Json[]).find((u) => u.speaker === 'USER' && u.later !== true);
    const seg = unit ? s.segments.find((x) => x.text === String(unit.text)) : undefined;
    const live = request.live?.topicRef ?? null;
    let verdict = seg?.answer ?? 'REFERENCE';
    if (verdict === 'REFERENCE') verdict = !seg ? 'STILL_OPEN' : seg.ref === seg.live ? 'LIVE_ADOPTED' : seg.ref === seg.durable ? 'DURABLE_STANDS' : 'STILL_OPEN';
    if (verdict === 'LIVE_ADOPTED' && (!unit || !live)) verdict = 'STILL_OPEN';
    seen.reconciliations += 1; seen.verdicts[verdict] = (seen.verdicts[verdict] ?? 0) + 1;
    return verdict === 'LIVE_ADOPTED' ? { verdict, topics: [], reattributions: [{ unit: unit.ref, to: live, evidence: [{ unit: unit.ref, owner: 'STATED' }] }] } : { verdict, topics: [], reattributions: [] };
  } };
}
const stage3Scenario = (s: Segments): Scenario => {
  // A real composition's segments carry no live reading: the reconcile block then only says which responsibilities are ACTIVE.
  const first = REAL ? undefined : s.segments.find((x) => x.live !== null);
  return { id: `S3L-${s.id}`, title: 'Stage 3 live-call evaluation: timed segments, reconciliation during the call', stage2: true, stage3: s,
    reconcile: { label: first ? s.topics.find((t) => t.key === first.live)!.label : '-', key: first?.live ?? '-', modes: ['INTERPRETATION', 'CONSOLIDATION', 'RECONCILIATION'] },
    steps: s.segments.map((x) => ({ kind: 'SAY' as const, text: x.text })) };
};
const pctOf = (n: number, d: number) => (d === 0 ? null : Math.round((1000 * n) / d) / 10);
const quantile = (xs: number[], q: number) => { if (xs.length === 0) return null; const v = [...xs].sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)]; };
/** A1-L1 / L2 / L3 / K2 of one Stage 3 call (content-free: ids, counts, milliseconds). */
async function stage3Measures(emu: PostgrestEmulator, s: Segments, x: { user: string; session: string; callStartAt: number; callEndAt: number; samples: Json[]; firstVisible: Map<string, number>; consolidated: Json; workerResults: Json[] }): Promise<Json> {
  const q = (sql: string, params: Json[] = []) => emu.owner(sql, params);
  const units = await q(`SELECT u.id, u.committed_text, r.thread_id FROM public.conversation_units u LEFT JOIN public.conversation_thread_semantic_unit_results r ON r.cu_id = u.id
    WHERE u.session_id = $1 AND u.source_role = 'USER' ORDER BY u.session_position`, [x.session]);
  const segOf = new Map<string, Segment>(); const keyOfThread = new Map<string, string>();
  for (const u of units) { const seg = s.segments.find((y) => y.text === String(u.committed_text)); if (!seg) continue; segOf.set(u.id, seg); if (u.thread_id && !keyOfThread.has(u.thread_id)) keyOfThread.set(u.thread_id, seg.durable); }
  const threadOfKey = new Map([...keyOfThread.entries()].map(([t, k]) => [k, t]));
  const current = new Map((await STAGE3_DUMP.currentPlacementOf(q, x.user)).map((r: Json) => [r.cu, r.thread]));
  const dump = await STAGE3_DUMP.stage3Dump(q, x.user);
  const reconciling = dump.revisions.filter((r: Json) => r.author === 'RECONCILIATION');
  const disputed = [...segOf.entries()].filter(([, seg]) => seg.live !== null && seg.live !== seg.durable);
  const agree = disputed.filter(([cu, seg]) => keyOfThread.get(String(current.get(cu))) === seg.ref);
  const needed = disputed.filter(([, seg]) => seg.ref !== seg.durable);
  const movedAt = (cu: string) => reconciling.filter((r: Json) => r.kind === 'REATTRIBUTION' && r.cu === cu).map((r: Json) => Date.parse(r.at)).sort((a: number, b: number) => a - b)[0];
  const during = needed.filter(([cu]) => movedAt(cu) !== undefined && movedAt(cu) <= x.callEndAt);
  const after = needed.filter(([cu]) => movedAt(cu) !== undefined && movedAt(cu) > x.callEndAt);
  const latencies = reconciling.filter((r: Json) => x.firstVisible.has(r.id)).map((r: Json) => Math.max(0, x.firstVisible.get(r.id)! - Date.parse(r.at)));
  const half = (s.segments.at(-1)!.endMs + s.segments[0].startMs) / 2;
  const firstHalf = [...new Set(s.segments.filter((y) => y.startMs < half).map((y) => y.durable))];
  const callSamples = x.samples.filter((m) => m.at <= x.callEndAt);
  const visible = firstHalf.filter((k) => threadOfKey.has(k) && callSamples.some((m) => m.inForce.includes(threadOfKey.get(k))));
  return {
    segments: s.id, samples: { total: x.samples.length, duringCall: callSamples.length }, callMs: x.callEndAt - x.callStartAt,
    consolidation: { ...x.consolidated, settled: x.workerResults.reduce((a: Json, r: Json) => ({ ...a, [r.settled]: (a[r.settled] ?? 0) + 1 }), {}) },
    reconcilingRevisions: reconciling.length,
    'A1-L1_reconciled_agrees_with_reference_pct': pctOf(agree.length, disputed.length), 'A1-L1_disputed': disputed.length,
    'A1-L2_late_corrections_applied_during_call': { needed: needed.length, duringCall: during.length, afterCall: after.length, pct: pctOf(during.length, needed.length) },
    'A1-L3_visible_latency_ms': { n: latencies.length, unseen: reconciling.length - latencies.length, p50: quantile(latencies, 0.5), p95: quantile(latencies, 0.95) },
    'A1-K2_first_half_topics_visible_pct': pctOf(visible.length, firstHalf.length), 'A1-K2_first_half_topics': firstHalf.length,
    'A1-L4': 'INVARIANT_TEST',
  };
}
/**
 * Stage 3 WP3.5 live-call composition: A1-L1 / L2 / L3 / K2 of a REAL_MODELS call, from what the PRODUCT recorded (content-free:
 * ids, counts, milliseconds). The formulas are the controlled run's (stage3Measures); only where the readings come from differs:
 *   - each person unit's SEGMENT is the one whose text its turn carries (the recogniser's final is the turn's text), and its
 *     REFERENCE is the segment's `ref`, or - for a turn labelled in several segments - the label of the segment the unit carries
 *     (exact quote first, then word overlap: the scorer's rule, isr-stage3-measures.mjs mapCase);
 *   - each topic's reference key is the one most of its person evidence carries (its units AS COMMITTED and its establishment
 *     evidence), none when units of no topic outnumber it (mapCase's rule);
 *   - "live != durable" is the product's own detection: a reconciliation item (0271) of the person's half; its disputed units are
 *     the half's units committed to one of the item's durable topics (all of them when the item names none);
 *   - the durable reading is the committed attribution; the reconciled one is the current projection (currentPlacementOf).
 * What a run cannot determine reads NOT_RECORDED (never zero): a share over nothing, a latency nothing was seen to need.
 */
const NOT_RECORDED = 'NOT_RECORDED';
const nr = <T>(v: T | null) => (v === null ? NOT_RECORDED : v);
const normText = (t: string) => String(t ?? '').normalize('NFKC').replace(/[ً-ٰـ]/gu, '').replace(/[آأإٱ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
const overlapOf = (a: string, b: string) => { const A = new Set(normText(a).split(' ').filter(Boolean)); const B = new Set(normText(b).split(' ').filter(Boolean)); let n = 0; for (const t of A) if (B.has(t)) n += 1; return A.size ? n / A.size : 0; };
function referenceOf(seg: RealSegment, unitText: string): string | null {
  if (!seg.labels || seg.labels.length === 0) return seg.ref;
  const text = normText(unitText);
  const exact = seg.labels.find((l) => l.quote && text.includes(normText(l.quote)));
  return (exact ?? [...seg.labels].map((l) => [l, overlapOf(l.quote ?? '', unitText)] as const).sort((a, b) => b[1] - a[1])[0][0]).ref;
}
async function stage3MeasuresReal(emu: PostgrestEmulator, s: Segments, x: { user: string; session: string; callId: string; callStartAt: number; callEndAt: number; samples: Json[]; firstVisible: Map<string, number>; workerResults: Json[] }): Promise<Json> {
  const q = (sql: string, params: Json[] = []) => emu.owner(sql, params);
  const segs = s.segments as unknown as RealSegment[];
  const units = await q(`SELECT u.id, u.committed_text, u.source_turn_id, t.content AS turn_text, r.thread_id FROM public.conversation_units u JOIN public.conversation_turns t ON t.id = u.source_turn_id
    LEFT JOIN public.conversation_thread_semantic_unit_results r ON r.cu_id = u.id WHERE u.session_id = $1 AND u.source_role = 'USER' ORDER BY u.session_position`, [x.session]);
  const segOf = new Map<string, RealSegment>(); const refOf = new Map<string, string | null>(); const committed = new Map<string, string | null>(); const turnOf = new Map<string, string>();
  for (const u of units) {
    const seg = segs.find((y) => y.text === String(u.turn_text)); if (!seg) continue;
    segOf.set(u.id, seg); refOf.set(u.id, referenceOf(seg, String(u.committed_text))); committed.set(u.id, u.thread_id ?? null); turnOf.set(u.id, u.source_turn_id);
  }
  // Each topic's reference key (mapCase's rule over the committed attribution and the establishment evidence).
  const evidence = await q("SELECT e.thread_id, e.cu_id FROM public.conversation_thread_establishment_evidence e JOIN public.conversation_units u ON u.id = e.cu_id WHERE e.user_id = $1 AND u.source_role = 'USER'", [x.user]);
  const threads = (await q('SELECT id FROM public.conversation_threads WHERE user_id = $1 ORDER BY created_at, id', [x.user])).map((t: Json) => t.id as string);
  const keyOfThread = new Map<string, string | null>();
  for (const t of threads) {
    const voters = new Set<string>([...committed.entries()].filter(([, th]) => th === t).map(([cu]) => cu));
    for (const e of evidence) if (e.thread_id === t && segOf.has(e.cu_id)) voters.add(e.cu_id);
    const counts: Record<string, number> = {}; let nulls = 0;
    for (const cu of voters) { const r = refOf.get(cu) ?? null; if (r === null) nulls += 1; else counts[r] = (counts[r] ?? 0) + 1; }
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    keyOfThread.set(t, best && best[1] >= nulls ? best[0] : null);
  }
  const keyOf = (thread: string | null | undefined) => (thread ? keyOfThread.get(thread) ?? null : null);
  const current = new Map<string, string | null>((await STAGE3_DUMP.currentPlacementOf(q, x.user)).map((r: Json) => [r.cu, r.thread]));
  const dump = await STAGE3_DUMP.stage3Dump(q, x.user);
  const reconciling = dump.revisions.filter((r: Json) => r.author === 'RECONCILIATION');
  const items = await q('SELECT id, state, track, call_turn_index, turn_id, live_thread_ref, durable_thread_ids FROM cognition_private.reconciliation_items WHERE user_id = $1 ORDER BY detected_at', [x.user]);
  const disputedSet = new Set<string>();
  for (const item of items.filter((i: Json) => i.track === 'USER')) {
    const ofTurn = [...turnOf.entries()].filter(([, turn]) => turn === item.turn_id).map(([cu]) => cu);
    const durable = new Set((Array.isArray(item.durable_thread_ids) ? item.durable_thread_ids : []) as string[]);
    const chosen = durable.size === 0 ? ofTurn : ofTurn.filter((cu) => durable.has(String(committed.get(cu))));
    for (const cu of chosen.length ? chosen : ofTurn) disputedSet.add(cu);
  }
  const disputed = [...disputedSet];
  const agree = disputed.filter((cu) => keyOf(current.has(cu) ? current.get(cu) : committed.get(cu)) === (refOf.get(cu) ?? null));
  const needed = disputed.filter((cu) => keyOf(committed.get(cu)) !== (refOf.get(cu) ?? null));
  const movedAt = (cu: string) => reconciling.filter((r: Json) => r.kind === 'REATTRIBUTION' && r.cu === cu).map((r: Json) => Date.parse(r.at)).sort((a: number, b: number) => a - b)[0];
  const during = needed.filter((cu) => movedAt(cu) !== undefined && movedAt(cu) <= x.callEndAt);
  const after = needed.filter((cu) => movedAt(cu) !== undefined && movedAt(cu) > x.callEndAt);
  const latencies = reconciling.filter((r: Json) => x.firstVisible.has(r.id)).map((r: Json) => Math.max(0, x.firstVisible.get(r.id)! - Date.parse(r.at)));
  const half = (segs.at(-1)!.endMs + segs[0].startMs) / 2;
  const firstHalfTopics = [...new Set([...segOf.entries()].filter(([, seg]) => seg.startMs < half).map(([cu]) => committed.get(cu)).filter((t): t is string => typeof t === 'string'))];
  const callSamples = x.samples.filter((m) => m.at <= x.callEndAt);
  const visible = firstHalfTopics.filter((t) => callSamples.some((m) => m.inForce.includes(t)));
  const live = await q("SELECT count(*) FILTER (WHERE track = 'USER' AND op = 'SET')::int AS sets, count(*) FILTER (WHERE track = 'USER' AND op = 'SET' AND thread_ref IS NOT NULL)::int AS pointed FROM voice_private.call_attention_events WHERE call_id = $1", [x.callId]);
  const work = await q('SELECT scope_kind, state, cognitive_outcome, count(*)::int AS n FROM cognition_private.consolidation_work WHERE user_id = $1 GROUP BY 1, 2, 3 ORDER BY 1, 2, 3', [x.user]);
  return {
    segments: s.id, composition: 'REAL_MODELS', samples: { total: x.samples.length, duringCall: callSamples.length }, callMs: x.callEndAt - x.callStartAt,
    units: { person: units.length, mappedToSegment: segOf.size, ofNoReferenceTopic: [...refOf.values()].filter((r) => r === null).length },
    topics: { created: threads.length, mappedToReference: [...keyOfThread.values()].filter((k) => k !== null).length },
    live: { userSets: Number(live[0]?.sets ?? 0), pointingAtATopic: Number(live[0]?.pointed ?? 0) },
    reconciliationItems: { total: items.length, byState: items.reduce((a: Json, i: Json) => ({ ...a, [i.state]: (a[i.state] ?? 0) + 1 }), {}), personHalves: items.filter((i: Json) => i.track === 'USER').length },
    consolidation: { work, settled: x.workerResults.reduce((a: Json, r: Json) => ({ ...a, [r.settled]: (a[r.settled] ?? 0) + 1 }), {}) },
    reconcilingRevisions: reconciling.length,
    'A1-L1_reconciled_agrees_with_reference_pct': nr(pctOf(agree.length, disputed.length)), 'A1-L1_disputed': disputed.length,
    'A1-L2_late_corrections_applied_during_call': { needed: needed.length, duringCall: during.length, afterCall: after.length, pct: nr(pctOf(during.length, needed.length)) },
    'A1-L3_visible_latency_ms': { n: latencies.length, unseen: reconciling.length - latencies.length, p50: nr(quantile(latencies, 0.5)), p95: nr(quantile(latencies, 0.95)) },
    'A1-K2_first_half_topics_visible_pct': nr(pctOf(visible.length, firstHalfTopics.length)), 'A1-K2_first_half_topics': firstHalfTopics.length,
    'A1-L4': 'INVARIANT_TEST',
  };
}
// ISR-01 Stage 2 corrective (9.8): `--stage2=active` runs ONE opt-in scenario (never part of the default C1..C7 set): the same
// real call path with the person ACTIVE for INTERPRETATION + CONSOLIDATION + RECONCILIATION, the REAL InterpretationRuntime
// over the disposable database and a controlled interpretation provider (no model exists behind it). Each half then goes
// through the interpretation's own call-half writer; the report's `stage2` block states what the database holds.
const STAGE2_SCENARIO: Scenario = { id: 'S2A', title: 'Stage 2 ACTIVE: two spoken turns through the interpreted call-half writer', stage2: true,
  steps: [{ kind: 'SAY', text: 'اتمشيت على النيل الصبح بدري' }, { kind: 'SAY', text: 'والمشي ده بيريح دماغي' }] };
// ISR-01 Stage 2 (non-vacuous reconciliation): `--stage2=reconcile` runs these opt-in scenarios, one person and one call
// each, and STOPS after the call's analysis settled: the items the settlement opened and their RECONCILIATION work are left
// in the database for the application's own consolidation worker (isr-stage2-active-path.mjs drains them through the real
// Nest application). The call adds the REAL provisional attention lane (CallAttentionTracker over CallAttentionRepository,
// 0204's writer) with a controlled evaluator, and the worker settles each half through 0204's settlement (0271's detection).
// RC1..RC5 differ only in the live subject's label (the controlled consolidation answers a verdict per label) and RC5 in its
// first line and in a fourth line that opens a third topic AFTER the disagreement was detected (the person's world moves on);
// RCL1 is ACTIVE except RECONCILIATION (the control of that responsibility); RCL0 sets no mode at all.
const RC_LINES = ['اتمشيت على النيل الصبح بدري', 'الشغل ضاغط عليا الأيام دي', 'والمشي ده بيريح دماغي'];
const ALL_ACTIVE = ['INTERPRETATION', 'CONSOLIDATION', 'RECONCILIATION'];
const rc = (id: string, title: string, label: string, key: string, modes: readonly string[], first = RC_LINES[0], more: readonly string[] = []): Scenario => ({ id, title, stage2: true, reconcile: { label, key, modes },
  steps: [first, RC_LINES[1], RC_LINES[2], ...more].map((text) => ({ kind: 'SAY' as const, text })) });
const RECONCILE_SCENARIOS: Scenario[] = [
  rc('RC1', 'reconciliation: the live reading is adopted (a grounded re-attribution)', 'المشي على النيل', 'nile-walk', ALL_ACTIVE),
  rc('RC2', 'reconciliation: the durable reading stands', 'مشي الصبح', 'morning-walk', ALL_ACTIVE),
  rc('RC3', 'reconciliation: both refined (a re-attribution, a name and a gist with its statement)', 'راحة الدماغ', 'rest-of-mind', ALL_ACTIVE),
  rc('RC4', 'reconciliation: still open', 'موضوع لسه مش واضح', 'not-yet-clear', ALL_ACTIVE),
  rc('RC5', 'reconciliation: newer knowledge lands before the decision (STALE)', 'المشي على الكورنيش', 'corniche-walk', ALL_ACTIVE, 'اتمشيت على الكورنيش بالليل', ['وعايز أسافر إسكندرية قريب']),
  rc('RCL1', 'control: the same call, RECONCILIATION left LEGACY', 'مشي الصبح', 'morning-walk', ['INTERPRETATION', 'CONSOLIDATION']),
  rc('RCL0', 'control: the same call, a LEGACY person (no mode set)', 'مشي الصبح', 'morning-walk', []),
];
// Synthetic lines (no person's words).
const L = (n: number) => `سطر اصطناعي رقم ${n}`;
export const SCENARIOS: Scenario[] = [
  { id: 'C1', title: 'control: three plain turns', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'SAY', text: L(2) }, { kind: 'SAY', text: L(3) }] },
  { id: 'C2', title: 'interruption / barge-in during ANDEEL\'s reply', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'BARGE_IN', text: L(2) }, { kind: 'SAY', text: L(3) }] },
  { id: 'C3', title: 'reconnect mid-call (a lost connection, the same call resumed)', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'RECONNECT' }, { kind: 'SAY', text: L(2) }] },
  { id: 'C4', title: 'consent withdrawn mid-call', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'WITHDRAW' }, { kind: 'SAY', text: L(2) }] },
  { id: 'C5', title: 'pause mid-call, then resume', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'PAUSE' }, { kind: 'SAY', text: L(2) }, { kind: 'RESUME' }, { kind: 'SAY', text: L(3) }] },
  { id: 'C6', title: 'FORGET spoken mid-call (the deletion command of the turn)', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'FORGET' }, { kind: 'SAY', text: L(2) }] },
  { id: 'C7', title: 'INTERPRETATION HELD by the operator before the call (B-6.7)', hold: 'INTERPRETATION', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'SAY', text: L(2) }] },
];

// ------------------------------------------------------------------------------------------------ Stage 3 WP3.5: the real composition
// Everything below is used ONLY with --composition=real, under the guard (isr-call-live.mjs launches it).
interface GuardApi { mode: 'paid' | 'simulated'; disposableDb: Json; capUsd: number; spend: () => { attempts: Json[]; settledUsd: number }; selfTest: () => Promise<Json>; run: { blocked: string[] } }
const guardOf = (): GuardApi | null => ((globalThis as Json).__ISR01_GUARD__ ? (globalThis as Json).__CTKL01_OPENAI_GUARD__ ?? null : null);
const OUT_DIR = process.env.ISR_OUT ?? '';
const CEILING_USD = Number(process.env.ISR_CEILING_USD ?? 'NaN');
/** Every provider request of the run: its role (the structured format's name), numbers only. */
interface Call { n: number | null; role: string; at: number; bytes: number; refusedByCeiling?: true }
const calls: Call[] = [];
/** Analysis work started from here (the call worker, its kicks, the consolidation drain): an embedding inside it is a QUERY. */
const analysisScope = new AsyncLocalStorage<true>();
/** Why the run must stop at once (a refusal of the per-run ceiling or of the guard's cap): every wait then gives up. */
let stopReason: string | null = null;
/** The guard's self-test (its own refusals are not the run's). */
const SELF_TEST = { blocked: 0, allBlocked: false };
const spentUsd = (guard: GuardApi): number => {
  const attempts = new Map(guard.spend().attempts.map((a: Json) => [a.n, a]));
  return calls.reduce((s, c) => { const a: Json = c.n === null ? undefined : attempts.get(c.n); return s + (a ? Number(a.actualUsd ?? a.reservationUsd) : 0); }, 0);
};
/** isr-replay.ts's tagger: the role, the per-run ceiling (refused before the guard is asked), the attempt the guard counted. */
function installProviderTagger(guard: GuardApi): void {
  const below = globalThis.fetch;
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? input);
    if (!url.startsWith('https://api.openai.com/')) return below(input, init);
    let body: Json = {};
    try { body = JSON.parse(String(init.body ?? '{}')); } catch { /* the guard refuses it */ }
    const role = url.endsWith('/v1/embeddings') ? (analysisScope.getStore() ? 'QUERY_EMBEDDING' : 'INDEX_EMBEDDING') : (body?.text?.format?.name ? String(body.text.format.name).toUpperCase() : 'LUNA_REPLY');
    if (spentUsd(guard) >= CEILING_USD) {
      calls.push({ n: null, role, at: Date.now(), bytes: 0, refusedByCeiling: true });
      stopReason ??= 'ISR01_CALL_CEILING_REACHED';
      throw new Error('ISR01_CALL_CEILING_REACHED');
    }
    const before = guard.spend().attempts.length;
    const pending = below(input, init);
    calls.push({ n: guard.spend().attempts[before]?.n ?? null, role, at: Date.now(), bytes: Buffer.byteLength(String(init.body ?? ''), 'utf8') });
    return pending.catch((error: Json) => { if (String(error?.message ?? '').includes('fetch:cost-cap')) stopReason ??= 'GUARD_COST_CAP'; throw error; });
  }) as typeof fetch;
}
function persistCalls(guard: GuardApi): Json[] {
  const attempts = new Map(guard.spend().attempts.map((a: Json) => [a.n, a]));
  const rows = calls.map((c) => { const a: Json = c.n === null ? undefined : attempts.get(c.n); return { ...c, usd: a ? (a.actualUsd ?? a.reservationUsd) : null, settled: a?.settled ?? false, usage: a?.usage ?? null, httpStatus: a?.httpStatus ?? null, ms: a?.totalMs ?? null }; });
  if (OUT_DIR) writeFileSync(join(OUT_DIR, 'calls.json'), JSON.stringify(rows, null, 1));
  return rows;
}

/**
 * SIMULATED MODE ONLY (never registered under a paid guard): stand-in answers for the call's roles, on top of the acceptance
 * stand-ins (scripts/ctkl-01/acceptance/simulated-builders.ts), so a free run exercises the whole real path - a disagreement
 * of the live and durable readings, its reconciliation item, the RECONCILIATION consolidation and a reconciling revision.
 * They read only the request the product built (never the segments' reference) and prove the path, not any quality:
 *   interpretation    a person's CLEARLY HEARD unit opens a new subject (its own first words) when the conversation has no
 *                     strand yet or when a hash of its words says so (about one in two), else attends the latest strand;
 *   live_attention    once at least two topics are shown, the person's newest evidence points at one of them chosen by a hash
 *                     of its words (so the live and durable readings sometimes disagree, as the path needs);
 *   consolidation     a reconciliation with a live topic adopts it for the disputed person unit (LIVE_ADOPTED); any other
 *                     scope changes nothing.
 */
function registerCallLiveSimulatedBuilders(): string[] {
  const table = (globalThis as Json).__CTKL01_SIMULATED_BUILDERS__ as Record<string, (schema: Json, body: Json, data: string) => Json> | undefined;
  if (!table) throw new Error('simulated: scripts/ctkl-01/simulated-openai.cjs is not loaded');
  const tagged = (data: string, tag: string): Json => { const inner = new RegExp(`<${tag}>([\\s\\S]*)</${tag}>`, 'u').exec(data)?.[1]; if (!inner) throw new Error(`simulated: no <${tag}>`); return JSON.parse(inner); };
  const hash = (text: string) => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
  table.interpretation = (_schema, _body, data) => {
    const source = tagged(data, 'interpretation_source');
    const strands = (source.strands ?? []) as Json[];
    const latest = strands.length > 0 ? String(strands[strands.length - 1].ref) : null;
    const units: Json[] = []; const subjects: Json[] = []; const signals: Json[] = [];
    let opened: string | null = null; let lastUser: string | null = null;
    for (const unit of (source.units ?? []) as Json[]) {
      const text = String(unit.text);
      if (unit.speaker !== 'USER') {
        units.push({ unit: unit.ref, functions: ['ACKNOWLEDGE'], position: 'RESPONSIVE', replyTo: lastUser, subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'PROPOSED' } });
        continue;
      }
      lastUser = String(unit.ref);
      const words = text.split(/\s+/u);
      if (opened === null && unit.hearingDoubtful !== true && (latest === null || hash(text) % 2 === 0)) {
        opened = `N${subjects.length + 1}`;
        const quote = words.slice(0, 4).join(' ');
        units.push({ unit: unit.ref, functions: ['INFORM_REPORT'], position: 'INITIATING', replyTo: null, subject: { kind: 'NEW', ref: opened, reason: 'DIRECT_SUBJECT', quote, owner: 'STATED' } });
        subjects.push({ ref: opened, sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: [unit.ref], selectionQuote: quote,
          name: words.slice(0, 5).join(' ').replace(/[.,!?؟،]+$/u, '').slice(0, 60), gist: text.replace(/\s+/gu, ' ').trim().slice(0, 400), related: [],
          differsFrom: differsFromMarked(source.topics, unit.ref) });
        signals.push({ kind: 'SUBJECT_CLEAR', unit: unit.ref, subject: opened });
        continue;
      }
      if (opened === null && latest === null) { units.push({ unit: unit.ref, functions: ['INFORM_REPORT'], position: 'INITIATING', replyTo: null, subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'STATED' } }); continue; }
      units.push({ unit: unit.ref, functions: ['INFORM_REPORT'], position: 'FOLLOW_UP', replyTo: null,
        subject: { kind: opened !== null ? 'NEW' : 'STRAND', ref: opened ?? latest, reason: 'DIRECT_SUBJECT', quote: null, owner: 'STATED' } });
    }
    return { units, subjects, topicUpdates: [], signals };
  };
  table.live_attention = (_schema, _body, data) => {
    const source = tagged(data, 'call_evidence');
    const threads = (source.threads ?? []) as Json[]; const evidence = (source.newEvidence ?? []) as Json[];
    if (source.speaker !== 'USER' || threads.length < 2 || evidence.length === 0) return { developments: [], contextCarry: null };
    const newest = evidence[evidence.length - 1];
    const pick = threads[hash(String(newest.text)) % threads.length];
    return { developments: [{ op: 'SET', subjectKey: `sim-${String(pick.id).slice(0, 8)}`, label: 'synthetic', kind: 'TOPIC', confidence: 'HIGH', threadRef: String(pick.id), dependsOnSeq: Number(newest.seq) }], contextCarry: null };
  };
  table.consolidation = (_schema, _body, data) => {
    const source = tagged(data, 'consolidation_source');
    const none = { verdict: null, topics: [], reattributions: [], openMatters: [] };
    if (source.scope !== 'RECONCILIATION') return none;
    const unit = ((source.units ?? []) as Json[]).find((u) => u.speaker === 'USER' && u.later !== true);
    const live = source.live?.topic ?? null;
    if (!unit || !live || unit.topic === live) return { ...none, verdict: 'STILL_OPEN' };
    return { ...none, verdict: 'LIVE_ADOPTED', reattributions: [{ unit: unit.ref, to: live, evidence: [{ unit: unit.ref, owner: 'STATED' }] }] };
  };
  return ['interpretation', 'live_attention', 'consolidation'];
}

/** The application, composed as isr-replay.ts composes it, and the production parts the call's understanding is built from. */
interface RealApp {
  app: Json; semantic: Json; permits: Json; attention: Json; claimBoundMs: number; gate: Json; consolidationBinding: Json; offerEndedEpisodes: (serviceApi: Json) => Promise<unknown>;
  callAnalysisStart: () => string; signallingAttentionSettlement: Json; CallAttentionRepository: Json; facts: Json;
  frontierSettled: Json; answeredRecovery: (worker: Json) => () => void;
}
let REAL_APP: RealApp | null = null;
async function composeReal(guard: GuardApi): Promise<RealApp> {
  const api = '../../apps/api/src';
  if (guard.mode === 'simulated') {
    const { registerAcceptanceSimulatedBuilders } = await import('../ctkl-01/acceptance/simulated-builders');
    console.error(`[isr-call] simulated: stand-in answers for ${registerAcceptanceSimulatedBuilders().join(', ')}; call-live stand-ins for ${registerCallLiveSimulatedBuilders().join(', ')}`);
  }
  const { Test } = await import('@nestjs/testing');
  const { AppModule } = await import(`${api}/app.module`);
  const { RedisStreamsTransport } = await import(`${api}/runtime-events/redis-streams.transport`);
  const { RedisPostResponseConsumer } = await import(`${api}/post-response-intelligence/redis-post-response-consumer`);
  const { InProcessStream } = await import('../ctkl-01/acceptance/in-process-stream');
  const stream = new InProcessStream(join(OUT_DIR, 'stream-journal.json'), `call-live-${process.pid}-${randomUUID().slice(0, 8)}`);
  const ref = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(RedisStreamsTransport).useValue(stream).overrideProvider(RedisPostResponseConsumer).useValue(stream).compile();
  const app = ref.createNestApplication({ logger: ['error', 'warn'] });
  await app.init();
  const { ConversationSemanticEstablishmentService } = await import(`${api}/live-focus/conversation-semantic-establishment.service`);
  const { InterpretationRuntime } = await import(`${api}/interpretation/interpretation-runtime`);
  const { CognitionGateService } = await import(`${api}/cognition/cognition-gate.service`);
  const host = await import(`${api}/live-analysis/call-analysis-worker.host`);
  const attentionModule = await import(`${api}/live-attention/live-attention.provider`);
  const { brainConsolidationBinding } = await import(`${api}/interpretation/consolidation/consolidation-binding`);
  const { productionAiProviderCallAccounting } = await import(`${api}/ai-usage/production-ai-provider-call-accounting`);
  const { offerEndedEpisodes } = await import(`${api}/interpretation/consolidation/episode-boundary-offer`);
  const { callAnalysisStart } = await import(`${api}/live-analysis/call-analysis.worker`);
  const { CallAttentionRepository } = await import(`${api}/live-attention/call-attention.repository`);
  const semantic = app.get(ConversationSemanticEstablishmentService, { strict: false });
  const interpretation = app.get(InterpretationRuntime, { strict: false });
  const permits = app.get(host.BACKGROUND_PERMIT_GATE, { strict: false });
  const attention = app.get(attentionModule.LIVE_CALL_ATTENTION, { strict: false });
  const claimBoundMs = app.get(host.CALL_ANALYSIS_CLAIM_BOUND_MS, { strict: false });
  const { POST_RESPONSE_REDIS_CONSUMER } = await import(`${api}/post-response-intelligence/post-response-intelligence.types`);
  let laneDone: Json = null;
  try { laneDone = app.get(POST_RESPONSE_REDIS_CONSUMER, { strict: false }); } catch { laneDone = null; }
  if (!attention) throw new Error('NOT RUN: the application composed no live attention lane (LIVE_CALL_PROVISIONAL_ATTENTION)');
  if ((semantic as Json).wiring?.interpretation !== interpretation) throw new Error('NOT RUN: the establishment does not carry the application\'s interpretation runtime');
  const facts = { semantic: 'APPLICATION_COMPOSED', interpretationRetrieval: (interpretation as Json).retrieval !== null && (interpretation as Json).retrieval !== undefined,
    attention: 'APPLICATION_COMPOSED', consolidationBinding: 'BRAIN_CONSOLIDATION_BINDING', permits: 'APPLICATION_COMPOSED', permitsKind: (permits as Json)?.constructor?.name ?? null,
    callAnalysisStart: callAnalysisStart(), claimBoundMs, frontierWake: laneDone ? 'APPLICATION_STREAM' : 'NONE', writtenHandOff: 'OFF (written exchanges only; not the call path)', applicationCallWorker: process.env.LIVE_CALL_ANALYSIS_WORKER === 'off' ? 'OFF' : 'ON', applicationConsolidationWorker: process.env.ISR_CONSOLIDATION_WORKER === 'on' ? 'ON' : 'OFF',
    recogniser: 'SEGMENT_FINALS_WITH_CASE_WORD_CONFIDENCES', reply: 'FIXED_STAND_IN', endedCallSafety: 'ALLOW_STAND_IN', synthesis: 'FAKE', objectStore: 'IN_MEMORY' };
  return { app, semantic, permits, attention, claimBoundMs: Number(claimBoundMs), gate: app.get(CognitionGateService, { strict: false }),
    consolidationBinding: brainConsolidationBinding(process.env, productionAiProviderCallAccounting()), offerEndedEpisodes, callAnalysisStart,
    signallingAttentionSettlement: attentionModule.signallingAttentionSettlement, CallAttentionRepository, facts,
    frontierSettled: host.laneDoneFrontierWake(laneDone), answeredRecovery: (worker: Json) => host.providerAnsweredRecovery(worker, host.analysisProvider()) };
}

// ------------------------------------------------------------------------------------------------ the run
async function main(): Promise<void> {
  // Stage 3 WP3.5 live-call composition: refused before anything is opened unless it is the real composition under the guard.
  if (args.includes('--paid')) throw new Error('NOT RUN: --paid - a paid live-call run goes through isr-call-live.mjs (guard, preflight, lane); the harness takes no --paid');
  if (COMPOSITION !== 'controlled' && COMPOSITION !== 'real') throw new Error('--composition is controlled or real');
  const guard = REAL ? guardOf() : null;
  if (REAL) {
    if (opt('stage3') !== 'live') throw new Error('--composition=real needs --stage3=live');
    if (!guard) throw new Error('NOT RUN: --composition=real runs only under scripts/intel-semantic-review-01/isr-guard.cjs (isr-call-live.mjs)');
    if (!guard.disposableDb || guard.disposableDb.port !== PORT) throw new Error('NOT RUN: the guard was not given the ISR-01 disposable database');
    if (!OUT_DIR || !(CEILING_USD > 0 && CEILING_USD <= 30)) throw new Error('NOT RUN: ISR_OUT and ISR_CEILING_USD (0, 30] are required');
    const self = await guard.selfTest();
    if (!self.allBlocked) throw new Error('NOT RUN: the guard self-test let a forbidden destination through');
    SELF_TEST.blocked = guard.run.blocked.length; SELF_TEST.allBlocked = self.allBlocked === true;
    installProviderTagger(guard);
    // The application's switches, as isr-replay.ts sets them; the attention lane ON; both application-hosted workers OFF (the
    // harness composes each worker as its host does, so exactly one of each runs).
    Object.assign(process.env, {
      REDIS_URL: 'redis://in-process-stand-in.invalid', RUNTIME_EVENT_POLL_MS: '250', READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: process.env.READING_MEANING_DOOR ?? 'open',
      AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true', INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true',
      INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true',
      LIVE_CALL_PROVISIONAL_ATTENTION: 'ON', LIVE_CALL_ANALYSIS_WORKER: 'off',
    });
    delete process.env.ISR_CONSOLIDATION_WORKER; delete process.env.ISR_STEWARDSHIP_WORKER;
  }
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, REAL ? { passThrough: true, prefixes: ['isr_'], poolMax: 24 } : { prefixes: ['isr_'], poolMax: 8 });
  emu.install();
  if (!REAL) process.env.NODE_ENV = 'test';
  const kit = await load();
  await prepareDatabase(emu);
  const wanted = opt('scenario')?.split(',');
  const report: Json = { report: REAL ? 'ISR-01 live call evaluation (real model composition)' : 'ISR-01 live call reconciliation (synthetic, provider-free)', version: 1, generatedAt: new Date().toISOString(),
    ...(opt('stage3') !== undefined ? { composition: REAL ? 'REAL_MODELS' : 'CONTROLLED', mode: REAL ? guard!.mode : 'provider-free' } : {}),
    database: { host: 'loopback', name: DB }, scenarios: [] as Json[] };
  let realSegments: (Segments & { sha256: string }) | null = null;
  const git = (a: string[]) => execFileSync('git', ['-C', resolve(__dirname, '..', '..'), ...a], { encoding: 'utf8' }).trim();
  const clean = REAL ? git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts']) === '' : null;
  try {
    const stage2 = opt('stage2');
    if (stage2 !== undefined && stage2 !== 'active' && stage2 !== 'reconcile') throw new Error('--stage2 is active or reconcile');
    const stage3 = opt('stage3');
    if (stage3 !== undefined && (stage3 !== 'live' || stage2 !== undefined || !opt('segments'))) throw new Error('--stage3=live needs --segments=<file> and no --stage2');
    if (REAL) {
      if (guard!.mode === 'paid' && !clean) throw new Error('REFUSED: uncommitted changes; a paid run must name a committed head');
      realSegments = readRealSegments(opt('segments')!);
      REAL_APP = await composeReal(guard!);
    }
    for (const scenario of stage3 ? [stage3Scenario(realSegments ?? readSegments(opt('segments')!))] : stage2 === 'reconcile' ? RECONCILE_SCENARIOS.filter((s) => !wanted || wanted.includes(s.id)) : stage2 ? [STAGE2_SCENARIO] : SCENARIOS.filter((s) => !wanted || wanted.includes(s.id))) {
      const t0 = Date.now();
      let result: Json;
      try { result = await runScenario(kit, emu, scenario); } catch (error) {
        result = { error: String((error as Error).message ?? error).split('\n')[0], seen: (error as Json).seen ?? null };
      }
      report.scenarios.push({ id: scenario.id, title: scenario.title, durationMs: Date.now() - t0, ...result });
      console.error(`[isr-call] ${scenario.id} ${result.error ? `ERROR ${result.error}` : `mismatches: ${result.mismatches.map((m: Json) => m.class).join(', ') || 'none'}`}`);
    }
  } catch (error) {
    if (!REAL) throw error;
    report.error = String((error as Error).message ?? error).split('\n')[0];
  } finally {
    if (opt('stage2') !== 'reconcile') await emu.owner('DELETE FROM cognition_private.consent_texts WHERE version = $1', [CONSENT_TEXT]).catch(async () => {
      await emu.owner(`BEGIN; SET LOCAL session_replication_role = 'replica'; DELETE FROM cognition_private.consent_texts WHERE version = '${CONSENT_TEXT}'; COMMIT;`).catch(() => undefined);
    });
    if (REAL) {
      // What was recorded is persisted first; the application then closes (bounded: a worker's timer never holds the run open).
      writeRealSummary(guard!, report, realSegments, clean, git);
      await Promise.race([REAL_APP?.app.close(), pause(15_000)]).catch(() => undefined);
    }
    await emu.close();
  }
  const json = `${JSON.stringify(report, null, 1)}\n`;
  const out = opt('out');
  if (out) writeFileSync(resolve(out), json, 'utf8'); else process.stdout.write(json);
  const failed = report.error !== undefined || report.scenarios.some((s: Json) => s.error);
  setTimeout(() => process.exit(failed ? 1 : 0), 200).unref();
}

/** summary.json of a real composition (content-free: codes, counts, numbers, the guard's own state). */
function writeRealSummary(guard: GuardApi, report: Json, segments: (Segments & { sha256: string }) | null, clean: boolean | null, git: (a: string[]) => string): void {
  const rows = persistCalls(guard);
  const byRole: Record<string, Json> = {};
  for (const r of rows) {
    const b = (byRole[r.role] ??= { requests: 0, refused: 0, usd: 0, input: 0, cached: 0, output: 0, ms: 0 });
    if (r.refusedByCeiling || r.n === null) { b.refused += 1; continue; }
    b.requests += 1; b.usd += Number(r.usd ?? 0); b.ms += Number(r.ms ?? 0);
    const u = r.usage ?? {}; b.input += Number(u.input ?? u.promptTokens ?? 0); b.cached += Number(u.cached ?? 0); b.output += Number(u.output ?? 0);
  }
  const blocked: Record<string, number> = {};
  for (const b of guard.run.blocked.slice(SELF_TEST.blocked)) blocked[b] = (blocked[b] ?? 0) + 1;
  const scenario = report.scenarios[0];
  const stamp = PROFILE_LIB.TOOL_PROFILES['call-live-real'];
  writeFileSync(join(OUT_DIR, 'summary.json'), JSON.stringify({ tool: 'CALL_LIVE', mode: guard.mode, composition: 'REAL_MODELS', architecture: stamp.architecture, profile: stamp.profile,
    acceptanceGrade: stamp.acceptanceGrade, limitations: stamp.limitations, compositionFacts: REAL_APP?.facts ?? null, head: git(['rev-parse', 'HEAD']), clean, db: DB,
    segments: segments ? { id: segments.id, count: segments.segments.length, sha256: segments.sha256 } : null,
    guard: { mode: guard.mode, capUsd: guard.capUsd, ceilingUsd: CEILING_USD, selfTestAllBlocked: SELF_TEST.allBlocked, blocked },
    stopped: stopReason, error: report.error ?? scenario?.error ?? null,
    turns: segments?.segments.length ?? 0, replayed: Number(scenario?.counts?.durableUserTurns ?? 0), failedTurns: (segments?.segments.length ?? 0) - Number(scenario?.counts?.durableUserTurns ?? 0),
    modes: Array.isArray(scenario?.reconciliation?.modes) ? scenario.reconciliation.modes : [],
    stage3: scenario?.stage3 ?? null, byRole, usd: rows.reduce((s, r) => s + Number(r.usd ?? 0), 0), guardSettledUsd: guard.spend().settledUsd }, null, 1));
}

async function load(): Promise<Kit> {
  const api = '../../apps/api/src';
  const connection = await import(`${api}/voice/call/live-call.connection`);
  const protocol = await import(`${api}/voice/call/live-call.protocol`);
  const codec = await import(`${api}/voice/call/codec/opus-codec`);
  const voice = await import(`${api}/voice/call/testing/synthetic-voice`);
  const store = await import(`${api}/voice-media/private-audio-object.store`);
  const recognizer = await import(`${api}/voice/call-turn/testing/fake-call-recognizer`);
  const synthesis = await import(`${api}/voice/call-turn/testing/fake-call-synthesis`);
  return {
    LiveCallConnection: connection.LiveCallConnection, LiveCallRegistry: connection.LiveCallRegistry,
    LiveCallRepository: (await import(`${api}/voice/call/live-call.repository`)).LiveCallRepository,
    VoiceMediaService: (await import(`${api}/voice-media/voice-media.service`)).VoiceMediaService,
    VoiceMediaRepository: (await import(`${api}/voice-media/voice-media.repository`)).VoiceMediaRepository,
    InMemoryPrivateAudioObjectStore: store.InMemoryPrivateAudioObjectStore,
    SupabaseServiceRoleApiService: (await import(`${api}/conversation/supabase-service-role-api.service`)).SupabaseServiceRoleApiService,
    LiveCallTurnEngine: (await import(`${api}/voice/call-turn/live-call-turn.engine`)).LiveCallTurnEngine,
    CallTurnRepository: (await import(`${api}/voice/call-turn/call-turn.repository`)).CallTurnRepository,
    LiveCallConversationBinding: (await import(`${api}/voice/call-turn/live-call-conversation.port`)).LiveCallConversationBinding,
    FakeCallRecognizer: recognizer.FakeCallRecognizer, FakeCallSynthesis: synthesis.FakeCallSynthesis, fakeCallSynthesisRoute: synthesis.fakeCallSynthesisRoute,
    encodeAudioFrame: protocol.encodeAudioFrame, decodeReplyAudioFrame: protocol.decodeReplyAudioFrame, OpusPacketEncoder: codec.OpusPacketEncoder, UPLINK_OPUS: codec.UPLINK_OPUS, synthPcm: voice.synthPcm,
    plainPerformance: (await import(`${api}/speech-rendering/speech-performance`)).plainPerformance,
    CallAnalysisWorker: (await import(`${api}/live-analysis/call-analysis.worker`)).CallAnalysisWorker,
    CallAnalysisRepository: (await import(`${api}/live-analysis/call-analysis.repository`)).CallAnalysisRepository,
    ConversationSemanticEstablishmentService: (await import(`${api}/live-focus/conversation-semantic-establishment.service`)).ConversationSemanticEstablishmentService,
    ConversationSemanticRuntimeRepository: (await import(`${api}/live-focus/conversation-semantic-runtime.repository`)).ConversationSemanticRuntimeRepository,
    UNGATED_BACKGROUND_PERMITS: (await import(`${api}/live-analysis/background-permits`)).UNGATED_BACKGROUND_PERMITS,
    LiveCallAnalysisSignal: (await import(`${api}/voice/call-turn/live-call-analysis.signal`)).LiveCallAnalysisSignal,
    InterpretationRuntime: (await import(`${api}/interpretation/interpretation-runtime`)).InterpretationRuntime,
    CognitionGateService: (await import(`${api}/cognition/cognition-gate.service`)).CognitionGateService,
    ...(await import(`${api}/live-attention/live-attention.provider`).then((m) => ({ liveCallAttentionOf: m.liveCallAttentionOf, legacyAttentionWriterStopped: m.legacyAttentionWriterStopped, signallingAttentionSettlement: m.signallingAttentionSettlement }))),
    CallAttentionRepository: (await import(`${api}/live-attention/call-attention.repository`)).CallAttentionRepository,
    LiveCallAttentionBinding: (await import(`${api}/voice/call-turn/live-call-attention.port`)).LiveCallAttentionBinding,
    ConsolidationWorker: (await import(`${api}/interpretation/consolidation/consolidation.worker`)).ConsolidationWorker,
    ConsolidationRepository: (await import(`${api}/interpretation/consolidation/consolidation.repository`)).ConsolidationRepository,
  };
}

/** The disposable database's switches for a synthetic run: live calls enabled, a synthetic consent text for cognition. */
async function prepareDatabase(emu: PostgrestEmulator): Promise<void> {
  await emu.owner(`UPDATE voice_private.voice_launch_capability_states SET feature_flag_state = 'ENABLED', launch_requirements_state = 'WAIVED_BY_AUTHORIZED_GOVERNANCE'
    WHERE capability_scope = 'PERSONAL_LIVE_CALL'`);
  await emu.owner("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي', 'synthetic consent text')", [CONSENT_TEXT])
    .catch(() => undefined); // already installed by an earlier run
}

async function person(emu: PostgrestEmulator): Promise<{ user: string; session: string }> {
  const user = randomUUID();
  const session = randomUUID();
  await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  await emu.owner(`INSERT INTO voice_private.recording_consents (id, user_id, purpose, consent_version, grant_command_id, granted_at)
    SELECT gen_random_uuid(), $1, 'VOICE_RECORDING', t.version, gen_random_uuid(), clock_timestamp() FROM voice_private.consent_texts t
     WHERE t.purpose = 'VOICE_RECORDING' AND t.is_current`, [user]);
  await emu.owner("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [session, user]);
  await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, CONSENT_TEXT]);
  return { user, session };
}

async function runScenario(kit: Kit, emu: PostgrestEmulator, scenario: Scenario): Promise<Json> {
  let seen: () => Json = () => null;
  try {
    return await runScenarioInner(kit, emu, scenario, (f) => { seen = f; });
  } catch (error) {
    // Content-free: message types and counts only.
    throw Object.assign(error as Error, { seen: seen() });
  }
}

/** B-6.7: per claimed item, the provider calls its work made (one worker, one session: the items run one at a time). */
interface WorkerTally { items: Array<{ callTurnIndex: number; half: string; calls: number; outcome: string | null; failure: string | null }>; strayCalls: number }

/** The four provider bindings of the establishment, counted (no provider exists behind them). */
function countedBindings(tally: WorkerTally, stage2 = false) {
  let current: WorkerTally['items'][number] | null = null;
  const count = () => { if (current) current.calls += 1; else tally.strayCalls += 1; };
  const binding = (provider: Json) => () => ({ provider, providerName: 'HARNESS_FAKE', providerModel: 'harness-fake' });
  // Segmentation: the legal zero-unit proposal (`1 turn = 0..N committed CUs`), so no later layer is asked.
  // Stage 2: ONE unit per half (the half's own words), so the interpretation has something to read.
  const segmentation = { propose: async (request: Json) => { count(); return { units: stage2 ? [{ text: String(request.sourceText), occurrence: 1 }] : [] }; } };
  // Any other layer: counted, then refused (a zero-unit half never reaches it; reaching it is a finding).
  const refusing = () => new Proxy({}, { get: (_t, prop) => (prop === 'then' ? undefined : async () => { count(); throw new Error('HARNESS_UNEXPECTED_LAYER'); }) });
  const observe = (o: Json) => {
    if (o.kind === 'CLAIMED') { current = { callTurnIndex: o.callTurnIndex, half: o.half, calls: 0, outcome: null, failure: null }; tally.items.push(current); }
    if (o.kind === 'SETTLED' && current) { current.outcome = o.outcome; current.failure = o.failure; current = null; }
  };
  return { segmentation: binding(segmentation), focus: binding(refusing()), thread: binding(refusing()), continuity: binding(refusing()), observe, count };
}

async function runScenarioInner(kit: Kit, emu: PostgrestEmulator, scenario: Scenario, expose: (f: () => Json) => void): Promise<Json> {
  const { user, session } = await person(emu);
  if (scenario.hold) await emu.owner('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, \'HELD\', \'ISR_CALL_HARNESS\')', [user, scenario.hold]);
  const interpreting = scenario.stage2 === true && (scenario.reconcile?.modes.includes('INTERPRETATION') ?? true);
  if (scenario.stage2) for (const responsibility of scenario.reconcile?.modes ?? ALL_ACTIVE) {
    await emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, 'ACTIVE', 'ISR_CALL_HARNESS')", [user, responsibility]);
  }
  const callId = randomUUID();
  const phone = randomUUID();
  const serverApi = new kit.SupabaseServiceRoleApiService();
  const callStore = new kit.LiveCallRepository(serverApi);
  const media = new kit.VoiceMediaService(new kit.VoiceMediaRepository(serverApi), new kit.InMemoryPrivateAudioObjectStore());
  const binding = new kit.LiveCallConversationBinding();
  const replied: number[] = [];
  binding.bind({
    settleSafety: async (request: Json) => { await request.storeSafety('ALLOW'); },
    reply: async (request: Json) => {
      replied.push(request.callTurnIndex);
      await request.storeSafety('ALLOW');
      for (const piece of ['رد اصطناعي أول.', 'رد اصطناعي ثان.', 'رد اصطناعي ثالث.']) {
        if (request.signal.aborted) return { kind: 'WITHHELD_TAIL', stages: {} };
        request.release(piece, { performance: kit.plainPerformance(false), hints: [] });
        await pause(120);
      }
      return { kind: 'COMPLETE', stages: {} };
    },
  });
  const said = scenario.steps.filter((s): s is Extract<Step, { text: string }> => 'text' in s).map((s) => ({ text: s.text }));
  // Synthetic word confidences (the last word of each line doubtful), as the realtime adapter carries them (WP1.4).
  // Stage 2: the FIRST line is heard clearly (so its subject may be established and stated), the later ones doubtfully.
  const lines = said.map(({ text }, line) => ({ text, words: text.split(' ').map((w, i, all) => ({ text: w, confidence: i === all.length - 1 && !(scenario.stage2 && line === 0) && !scenario.reconcile ? 0.55 : 0.97, startMs: i * 200, endMs: i * 200 + 180 })) }));
  // One script across the call's recognition sessions (a resumed connection opens a new session; it goes on, as a person does).
  let nextLine = 0;
  let spoke = { startMs: 0, endMs: 0 };
  const recorder = opt('recorder');
  // A real recorder (long calls, ad-013 / ad-065) replaces only the recognizer: `createRecognizer(lines)` of the given module.
  // Stage 3 WP3.5 live-call composition: the FINAL carries the segment's OWN recogniser words and confidences (none when the
  // case had none), each word placed on the call clock inside the span where the segment's sound was sent.
  const realWords = (index: number) => {
    const seg = scenario.stage3?.segments[index] as unknown as RealSegment | undefined;
    if (!seg?.words) return undefined;
    const scale = (spoke.endMs - spoke.startMs) / (seg.endMs - seg.startMs);
    return seg.words.map((w) => ({ text: w.w, confidence: w.c, startMs: spoke.startMs + Math.round(w.startMs * scale), endMs: spoke.startMs + Math.round(w.endMs * scale) }));
  };
  const recognizer = recorder ? (await import(resolve(recorder))).createRecognizer(lines) : new kit.FakeCallRecognizer(() => {
    const index = Math.min(nextLine++, lines.length - 1);
    const line = lines[index];
    if (REAL) { const words = realWords(index); return { text: line.text, words: words ?? [], startMs: spoke.startMs, endMs: spoke.endMs }; }
    // Stage 2 reconciliation: the FINAL is placed on the call clock (where its sound was sent), so it is evidence for the lane.
    return scenario.reconcile ? { ...line, startMs: spoke.startMs, endMs: spoke.endMs } : line;
  }, { finalDelayMs: 5 });
  // B-6.7: the analysis worker, composed as its host composes it, kicked by the call through the signal.
  const tally: WorkerTally = { items: [], strayCalls: 0 };
  const fakes = countedBindings(tally, interpreting);
  const runtime = new kit.ConversationSemanticRuntimeRepository(serverApi);
  // Stage 2: the names of the server functions the analysis called (content-free), and what each interpretation was shown.
  const rpcNames: Record<string, number> = {}; const interpreted: Json[] = [];
  if (scenario.stage2) {
    const rpc = serverApi.rpc.bind(serverApi);
    serverApi.rpc = (name: string, body: Json, ...rest: Json[]) => { rpcNames[name] = (rpcNames[name] ?? 0) + 1; return rpc(name, body, ...rest); };
  }
  // DECLARED RE-ANCHOR (ISR-01 Stage 3 contract §7 amendment 4): the harness interpreter carries prompt v5 (previous pin: v4).
  // A real composition: the application's establishment carries the application's interpretation runtime (none built here).
  const interpretation = interpreting && !REAL
    ? new kit.InterpretationRuntime(serverApi, new kit.CognitionGateService(serverApi), null,
      () => ({ provider: scenario.stage3 ? segmentInterpretation(fakes.count, interpreted, scenario.stage3) : scenario.reconcile ? reconcileInterpretation(fakes.count, interpreted, said.map((x) => x.text)) : controlledInterpretation(fakes.count, interpreted), providerName: 'HARNESS_FAKE', providerModel: 'harness-interpreter', promptVersion: 'isr-01-interpretation-v8', reasoningEffort: 'medium' }), 0)
    : undefined;
  // The harness's NEGATIVE CONTROL (`--negative=no-precheck`): the worker's cognition precheck always answers PROCEED, as
  // before 0236 / 0258. The reconciliation must then find M-PROVIDER (a not-permitted or HELD half asked a provider).
  if (opt('negative') === 'no-precheck') runtime.readCognitionEvidence = async () => 'PROCEED';
  // Stage 2 reconciliation: the provisional attention lane, composed as live-attention.provider.ts composes it (the real
  // tracker, 0204's writer, the mode-aware stop of the present attention writer) over a controlled evaluator.
  const attended: Json[] = []; let firstTopic: string | null = null;
  // Stage 3: the durable topic of each segment key (refreshed after each analysed turn), the in-process consolidation, the sampler.
  const topicOf = new Map<string, string>();
  const refreshTopics = async () => {
    if (!scenario.stage3 || REAL) return;
    for (const r of await emu.owner(`SELECT u.committed_text, r.thread_id FROM public.conversation_units u JOIN public.conversation_thread_semantic_unit_results r ON r.cu_id = u.id
      WHERE u.session_id = $1 AND u.source_role = 'USER' AND r.thread_id IS NOT NULL ORDER BY u.session_position`, [session])) {
      const seg = scenario.stage3.segments.find((x) => x.text === String(r.committed_text));
      if (seg && !topicOf.has(seg.durable)) topicOf.set(seg.durable, r.thread_id);
    }
  };
  const consolidated: Json = { reconciliations: 0, verdicts: {}, otherScopes: 0 }; const workerResults: Json[] = [];
  // A real composition: the worker composed as consolidation-worker.host.ts composes it (stewardship off), on the sampler's tick.
  const consolidation = REAL ? new kit.ConsolidationWorker({ store: new kit.ConsolidationRepository(serverApi), gate: REAL_APP!.gate, permits: REAL_APP!.permits,
    createBinding: REAL_APP!.consolidationBinding, offerEndedEpisodes: () => REAL_APP!.offerEndedEpisodes(serverApi), observe: (r: Json) => workerResults.push({ settled: r.settled }) })
    : scenario.stage3 ? new kit.ConsolidationWorker({ store: new kit.ConsolidationRepository(serverApi), gate: new kit.CognitionGateService(serverApi), permits: kit.UNGATED_BACKGROUND_PERMITS,
    createBinding: () => ({ provider: segmentConsolidation(scenario.stage3!, consolidated), providerName: 'HARNESS_FAKE', providerModel: 'harness-consolidation', promptVersion: 'isr-01-consolidation-harness-v1', reasoningEffort: 'medium' }),
    observe: (r: Json) => workerResults.push({ settled: r.settled }) }) : null;
  const samples: Json[] = []; const firstVisible = new Map<string, number>(); let sampling = false;
  const sampleOnce = async () => {
    if (sampling || !scenario.stage3) return;
    sampling = true;
    try {
      // Stage 3 final corrective round (2026-12-21): the drain is started, not awaited. Awaiting it stamped a revision
      // committed early in a drain as visible only when the whole drain (rows of ~5 s model calls each) had ended, which
      // inflated A1-L3; drain() hands back the drain in flight, so samples keep their own ~0.3 s cadence beside it.
      void analysisScope.run(true, () => consolidation!.drain());
      const q = (sql: string, params: Json[] = []) => emu.owner(sql, params);
      const at = Date.now();
      const status = await STAGE3_DUMP.statusOf(q, user);
      const placement = new Map((await STAGE3_DUMP.currentPlacementOf(q, user)).map((r: Json) => [r.cu, r.thread]));
      const revisions = await q("SELECT id, revision_kind, subject_cu_id, thread_id, related_thread_id FROM cognition_private.understanding_revisions WHERE user_id = $1 AND author = 'RECONCILIATION'", [user]);
      for (const r of revisions) {
        if (firstVisible.has(r.id)) continue;
        const shown = r.revision_kind !== 'REATTRIBUTION' || (placement.has(r.subject_cu_id) && [r.thread_id, r.related_thread_id].includes(placement.get(r.subject_cu_id)));
        if (shown) firstVisible.set(r.id, at);
      }
      samples.push({ at, inForce: status.filter((t: Json) => t.status === 'ACTIVE').map((t: Json) => t.thread), revisions: revisions.length });
    } catch { /* a sample that failed is skipped */ } finally { sampling = false; }
  };
  const sampler = scenario.stage3 ? setInterval(() => { void sampleOnce(); }, 300) : null;
  let callStartAt = Date.now(); let callEndAt = 0;
  const lane = REAL ? REAL_APP!.attention : scenario.reconcile ? kit.liveCallAttentionOf({
    evaluator: scenario.stage3 ? segmentAttention(scenario.stage3, (key) => topicOf.get(key) ?? null, attended) : scriptedAttention({ line: said[2].text, key: scenario.reconcile.key, label: scenario.reconcile.label }, () => firstTopic, attended),
    store: new kit.CallAttentionRepository(serverApi), permits: kit.UNGATED_BACKGROUND_PERMITS, legacyWriterStopped: kit.legacyAttentionWriterStopped(serverApi) }) : null;
  const attentionBinding = new kit.LiveCallAttentionBinding();
  if (lane) attentionBinding.bind(lane);
  const signal = new kit.LiveCallAnalysisSignal();
  // A real composition: the worker composed as call-analysis-worker.host.ts composes it, over the application's own parts.
  const worker = REAL ? new kit.CallAnalysisWorker({
    store: new kit.CallAnalysisRepository(serverApi), semantic: REAL_APP!.semantic, permits: REAL_APP!.permits,
    safety: { settleEndedCallSafety: async (request: Json) => { await request.storeSafety('ALLOW'); } },
    start: REAL_APP!.callAnalysisStart(), maxClaimHoldMs: REAL_APP!.claimBoundMs,
    attentionSettlement: REAL_APP!.signallingAttentionSettlement(new REAL_APP!.CallAttentionRepository(serverApi), lane),
    frontierSettled: REAL_APP!.frontierSettled, observe: fakes.observe,
  }) : new kit.CallAnalysisWorker({
    store: new kit.CallAnalysisRepository(serverApi),
    semantic: new kit.ConversationSemanticEstablishmentService(runtime, fakes.segmentation, fakes.focus,
      fakes.thread, fakes.continuity, kit.UNGATED_BACKGROUND_PERMITS, ...(interpretation ? [{ interpretation }] : [])),
    permits: kit.UNGATED_BACKGROUND_PERMITS,
    safety: { settleEndedCallSafety: async (request: Json) => { await request.storeSafety('ALLOW'); } },
    start: 'AFTER_FIRST_AUDIO',
    maxClaimHoldMs: 120_000,
    observe: fakes.observe,
    ...(lane ? { attentionSettlement: kit.signallingAttentionSettlement(new kit.CallAttentionRepository(serverApi), lane) } : {}),
  });
  // A real composition: every kick reaches the worker inside the analysis scope (its embeddings are then tagged QUERY_EMBEDDING).
  signal.bind(REAL ? { kick: (s: string, reason: Json) => analysisScope.run(true, () => worker.kick(s, reason)) } : worker);
  if (REAL) analysisScope.run(true, () => worker.start()); else worker.start();
  const stopRecovery = REAL ? REAL_APP!.answeredRecovery(worker) : () => undefined;
  const engine = new kit.LiveCallTurnEngine(new kit.CallTurnRepository(serverApi), binding, recognizer, kit.fakeCallSynthesisRoute(new kit.FakeCallSynthesis()), undefined, signal, null, attentionBinding);
  const committed: number[] = [];
  const observations: string[] = [];
  engine.observe((o: Json) => { observations.push(o.kind === 'ENDPOINT' ? `ENDPOINT:${o.event}` : o.kind); if (o.kind === 'COMMITTED') committed.push(Date.now()); });
  const registry = new kit.LiveCallRegistry();
  const kicks: string[] = [];
  const signals: string[] = [];
  const connect = () => {
    const transport = new Transport(kit.decodeReplyAudioFrame);
    const connection = new kit.LiveCallConnection(transport, user, Date.now() + 3_600_000, {
      store: callStore, media, speech: engine, authenticate: async () => ({ userId: user }), registry,
      clock: { now: () => Date.now(), setTimeout: (fn: () => void, ms: number) => { const t = setTimeout(fn, ms); t.unref?.(); return t; }, clearTimeout: (h: Json) => clearTimeout(h) },
      signal: (op: string, outcome: string) => void signals.push(`${op}:${outcome}`), analysisKick: (s: string) => { kicks.push(s); analysisScope.run(true, () => signal.kick(s, 'CALL_ACTIVATED')); },
    }, 'synthetic-token', 'Africa/Cairo');
    return { transport, connection };
  };

  // The uplink: real Opus packets of a synthetic voiced signal (speech) and of silence, 20 ms each, on the capture clock.
  const encoder = new kit.OpusPacketEncoder(kit.UPLINK_OPUS.rate, kit.UPLINK_OPUS.bitrate);
  const voiced = kit.synthPcm(kit.UPLINK_OPUS.rate, 50).map((pcm: Buffer) => encoder.encode(pcm));
  const quietEncoder = new kit.OpusPacketEncoder(kit.UPLINK_OPUS.rate, kit.UPLINK_OPUS.bitrate);
  const zero = Buffer.alloc(kit.synthPcm(kit.UPLINK_OPUS.rate, 1)[0].length);
  const silent = Array.from({ length: 10 }, () => quietEncoder.encode(zero)).at(-1) as Buffer; // a settled silent frame
  quietEncoder.close();
  let captureMs = 0;
  let seq = 1;
  let live = connect();
  expose(() => ({ messages: live.transport.sent.map((m) => (m.type === 'STATE' ? `STATE:${m.state}` : m.type)), replyFrames: live.transport.reply.length,
    acked: live.transport.reply.filter((f) => f.acked).length, replied, observations: [...new Set(observations)], signals: [...new Set(signals)], ...(REAL ? { lastObservations: observations.slice(-24), lastSignals: signals.slice(-12), committedTurns: committed.length } : {}) }));
  let msgId = 100;
  const withheld = new Set<number>(); // reply turns the person talked over: the phone stops playing them
  /** The phone plays what it received and says so (PLAYOUT), as a real phone does, except a reply it was barged into. */
  const playOut = () => {
    for (const f of live.transport.reply) {
      if (f.acked || withheld.has(f.callTurnIndex)) continue;
      f.acked = true;
      live.connection.onText(JSON.stringify({ type: 'PLAYOUT', msgId: (msgId += 1), callTurnIndex: f.callTurnIndex, chunkSeq: f.chunkSeq, playedMs: f.offsetMs + 20 }));
    }
  };
  const send = async (packets: Buffer[]) => {
    for (const packet of packets) {
      live.connection.onBinary(kit.encodeAudioFrame({ epoch: epoch(), seq, captureMs, packet }));
      seq += 1;
      captureMs += 20;
      if (seq % 5 === 0) playOut();
      await pause(20);
    }
  };
  const epoch = () => Number(live.transport.last('STATE')?.epoch ?? 1);
  const speech = (ms: number) => Array.from({ length: ms / 20 }, (_, i) => voiced[i % voiced.length]);
  const quiet = (ms: number) => Array.from({ length: ms / 20 }, () => silent);

  live.connection.onText(JSON.stringify({ type: 'HELLO', v: 1, callId, sessionId: session, clientInstanceId: phone, resume: false }));
  callStartAt = Date.now();
  await until('the call is CONNECTING', () => live.transport.last('STATE')?.epoch !== undefined);
  const timeline: Json[] = [];
  const forgotten: string[] = [];
  const consentAt: Array<{ turnsBefore: number; act: string }> = [];
  let interrupted = 0;
  for (const [stepIndex, step] of scenario.steps.entries()) {
    const turnsBefore = committed.length;
    const bargedNext = scenario.steps[stepIndex + 1]?.kind === 'BARGE_IN';
    if (step.kind === 'SAY' || step.kind === 'BARGE_IN') {
      if (step.kind === 'BARGE_IN') {
        // ANDEEL is speaking (the previous turn's reply has begun): the person talks over it.
        const index = replied.at(-1) ?? 0;
        await until('a reply is under way', async () => { if (live.transport.reply.some((f) => f.callTurnIndex === index)) return true; await send(quiet(40)); return false; });
        live.connection.onText(JSON.stringify({ type: 'BARGE_IN', msgId: (msgId += 1), callTurnIndex: index, captureMs }));
        interrupted += 1;
      }
      // A reply the person will talk over is not played out by the phone (it is still under way when they speak).
      if (bargedNext) withheld.add(turnsBefore + 1);
      const spokeFrom = captureMs;
      // Stage 3: each segment is spoken for its own duration and followed by its own gap (at least the endpoint's silence).
      const seg = scenario.stage3?.segments[stepIndex]; const next = scenario.stage3?.segments[stepIndex + 1];
      const r20 = (ms: number) => Math.round(ms / 20) * 20;
      await send(speech(seg ? Math.min(6_000, Math.max(200, r20(seg.endMs - seg.startMs))) : 700));
      spoke = { startMs: spokeFrom, endMs: captureMs };
      await send(quiet(seg && next ? Math.min(5_000, Math.max(1_200, r20(next.startMs - seg.endMs))) : 1_200));
      await until(`turn ${turnsBefore + 1} committed`, async () => { playOut(); if (committed.length > turnsBefore) return true; await send(quiet(40)); return false; }, REAL ? 60_000 : 15_000);
      await until(`reply ${turnsBefore + 1} played`, async () => { playOut(); await send(quiet(100)); return live.transport.sent.some((m) => m.type === 'REPLY_END' && m.callTurnIndex === replied.at(-1)) || withheld.has(replied.at(-1) ?? -1); }, REAL ? 60_000 : 20_000);
    } else if (step.kind === 'RECONNECT') {
      live.connection.onTransportClosed();
      await until('the call is RECONNECTING', async () => (await emu.owner('SELECT state FROM voice_private.calls WHERE id = $1', [callId]))[0]?.state === 'RECONNECTING');
      live = connect();
      live.connection.onText(JSON.stringify({ type: 'HELLO', v: 1, callId, sessionId: session, clientInstanceId: phone, resume: true }));
      await until('the call resumed', () => live.transport.last('STATE')?.state === 'ACTIVE');
      captureMs = Number(live.transport.last('STATE')?.resumeFromCaptureMs ?? captureMs);
      seq = 1;
    } else if (step.kind === 'FORGET') {
      // The deletion command a spoken FORGET leads to (0244): here the person's Memory, suppressed by their own command.
      const memory = randomUUID();
      await emu.owner(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
        VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [memory, user]);
      await emu.asService("SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), 'MEMORY', $2)", [user, [memory]]);
      forgotten.push(memory);
    } else {
      const fn = { PAUSE: 'server_pause_cognitive_analysis_v1', RESUME: 'server_resume_cognitive_analysis_v1', WITHDRAW: 'server_withdraw_cognitive_consent_v1' }[step.kind];
      await emu.asService(`SELECT * FROM public.${fn}($1, gen_random_uuid())`, [user]);
    }
    if (scenario.reconcile) {
      // The durable reading of this turn is committed (and its halves' attention settled) before the person speaks again, so
      // the lane is shown the first topic at the next committed turn - the order of a person who pauses between sentences.
      await until(`turn ${turnsBefore + 1} analysed`, async () => {
        analysisScope.run(true, () => worker.kick(session, 'SCAN'));
        // A real composition's analysis outlasts the connection's 3 s inbound-silence limit: the phone goes on streaming silence
        // while the person waits, as a real phone does (the controlled analysis settles well inside it, so it sends none).
        if (REAL) { playOut(); await send(quiet(100)); }
        const [open] = await emu.owner("SELECT (SELECT count(*) FROM voice_private.call_analysis_queue WHERE call_id = $1 AND half <> 'EXCHANGE' AND queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')) + (SELECT 2 - count(*) FROM voice_private.call_analysis_queue WHERE call_id = $1 AND call_turn_index = $2 AND half <> 'EXCHANGE') AS n", [callId, turnsBefore + 1]);
        return Number(open.n) === 0;
      }, REAL ? 180_000 : 60_000);
      await refreshTopics();
      firstTopic ??= (await emu.owner('SELECT id FROM public.conversation_threads WHERE user_id = $1 ORDER BY created_at, id LIMIT 1', [user]))[0]?.id ?? null;
    }
    timeline.push({ step: step.kind, turnsBefore });
    if (step.kind === 'PAUSE' || step.kind === 'RESUME' || step.kind === 'WITHDRAW') consentAt.push({ turnsBefore, act: step.kind });
  }
  await until('the last reply played', async () => { playOut(); await send(quiet(100)); return live.transport.sent.some((m) => m.type === 'REPLY_END' && m.callTurnIndex === replied.at(-1)); }, 20_000);
  callEndAt = Date.now();
  live.connection.onText(JSON.stringify({ type: 'END', msgId: (msgId += 1) }));
  await until('the call ENDED', async () => (await emu.owner('SELECT state FROM voice_private.calls WHERE id = $1', [callId]))[0]?.state === 'ENDED');
  encoder.close();
  // B-6.7: the worker drains the call's analysis order (every half terminal), then stops.
  const settled = await until('the call\'s analysis settled', async () => {
    analysisScope.run(true, () => worker.kick(session, 'SCAN'));
    const [open] = await emu.owner("SELECT count(*)::int n FROM voice_private.call_analysis_queue WHERE call_id = $1 AND queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')", [callId]);
    return open.n === 0;
  }, REAL ? 300_000 : 60_000).then(() => true, () => false);
  stopRecovery();
  await worker.stop();
  signal.bind(null);
  await pause(300);
  if (scenario.reconcile) {
    // The settlement of the last halves is not awaited by the queue: wait for 0204's marker of every spoken half.
    await until('every half\'s attention settled', async () => Number((await emu.owner('SELECT count(*)::int n FROM voice_private.call_attention_settlements WHERE call_id = $1', [callId]))[0].n) >= 2 * said.length, REAL ? 120_000 : 30_000).catch(() => undefined);
    if (scenario.stage3) {
      // The consolidation goes on after END until no reconciliation is open (bounded); the sampler keeps sampling meanwhile.
      await until('the reconciliations decided', async () => { await analysisScope.run(true, () => consolidation!.drain()); await sampleOnce(); return Number((await emu.owner("SELECT count(*)::int n FROM cognition_private.reconciliation_items WHERE user_id = $1 AND state = 'OPEN'", [user]))[0].n) === 0; }, REAL ? 300_000 : 45_000).catch(() => undefined);
      await sampleOnce();
      clearInterval(sampler!);
      await consolidation!.stop();
      if (REAL) {
        if (stopReason !== null) throw new Error(`HARNESS_STOPPED: ${stopReason}`);
        const facts = await reconcileFacts(emu, user, session, callId);
        const userTurns = Number((await emu.owner("SELECT count(*)::int n FROM public.conversation_turns WHERE session_id = $1 AND role = 'USER'", [session]))[0].n);
        // Content-free: a real model's live label / subject key is not written into the report.
        facts.events = Array.isArray(facts.events) ? facts.events.map(({ label: _l, subject_key: _k, ...rest }: Json) => rest) : facts.events;
        const dq = (sql: string) => emu.owner(sql, [user]).catch((e: Error) => [{ error: e.message.split(/\r?\n/u)[0] }]);
        const decisions = await dq('SELECT responsibility, mode, decision_kind, outcome, reason_code, count(*)::int AS n FROM cognition_private.decision_records WHERE user_id = $1 GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 3, 5');
        // The product's own hearing of the person's units (doubtful or not; content-free counts), as the runtime reads it.
        const hearing = await emu.owner(`SELECT COALESCE(jsonb_agg(jsonb_build_object('ref', 'U' || u.session_position, 'turnId', u.source_turn_id, 'spanStart', u.source_span_start, 'spanEnd', u.source_span_end)), '[]'::jsonb) AS units
            FROM public.conversation_units u WHERE u.session_id = $1 AND u.source_role = 'USER'`, [session])
          .then((rows: Json[]) => emu.asService('SELECT doubtful, source_modality, count(*)::int AS n FROM public.server_preview_unit_hearing_v1($1, $2::jsonb) GROUP BY 1, 2 ORDER BY 1', [user, JSON.stringify(rows[0].units)]))
          .catch((e: Error) => [{ error: e.message.split(/\r?\n/u)[0] }]);
        const halves = tally.items.reduce((a: Json, i: Json) => ({ ...a, [`${i.half}:${i.outcome}${i.failure ? `:${i.failure}` : ''}`]: (a[`${i.half}:${i.outcome}${i.failure ? `:${i.failure}` : ''}`] ?? 0) + 1 }), {});
        return { mismatches: [], drained: settled, person: { user, session, callId }, counts: { durableUserTurns: userTurns, said: said.length, analysedHalves: tally.items.length, halves }, decisions, hearing,
          stage3: await stage3MeasuresReal(emu, scenario.stage3, { user, session, callId, callStartAt, callEndAt, samples, firstVisible, workerResults }), reconciliation: facts };
      }
      return { mismatches: [], drained: settled, person: { user, session, callId }, stage3: await stage3Measures(emu, scenario.stage3, { user, session, callStartAt, callEndAt, samples, firstVisible, consolidated, workerResults }),
        reconciliation: await reconcileFacts(emu, user, session, callId) };
    }
    return { mismatches: [], drained: settled, person: { user, session, callId }, attended, interpreted, reconciliation: await reconcileFacts(emu, user, session, callId) };
  }
  const stage2 = scenario.stage2 ? await stage2Facts(emu, user, session, rpcNames, interpreted) : undefined;
  if (stage2) {
    const reconciled = await reconcile(emu, { user, session, callId, scenario, said: said.map((s) => s.text), replied, interrupted, forgotten, consentAt, reconnects: 0, kicks: kicks.length, timeline, worker: { drained: settled, ...tally } });
    // M-EVIDENCE is the LEGACY person's rule (no evidence item); an ACTIVE person's items are the point of this scenario.
    return { ...reconciled, mismatches: reconciled.mismatches.filter((m: Json) => m.class !== 'M-EVIDENCE'), stage2 };
  }
  return reconcile(emu, { user, session, callId, scenario, said: said.map((s) => s.text), replied, interrupted, forgotten, consentAt, reconnects: scenario.steps.filter((s) => s.kind === 'RECONNECT').length, kicks: kicks.length, timeline,
    worker: { drained: settled, ...tally } });
}

// ------------------------------------------------------------------------------------------------ Stage 2 facts
/** What the database holds after an ACTIVE call (content-free: versions, kinds, codes and counts only). */
async function stage2Facts(emu: PostgrestEmulator, user: string, session: string, rpcNames: Record<string, number>, interpreted: Json[]): Promise<Json> {
  const q = (sql: string, params: Json[] = [user]) => emu.owner(sql, params).catch((e: Error) => [{ error: e.message.split('\n')[0] }]);
  const units = await emu.owner('SELECT u.id, u.source_role FROM public.conversation_units u WHERE u.session_id = $1 ORDER BY u.session_position', [session]);
  return {
    rpc: rpcNames, interpreted,
    units: { USER: units.filter((u: Json) => u.source_role === 'USER').length, ASSISTANT: units.filter((u: Json) => u.source_role === 'ASSISTANT').length },
    focusProvenance: await q('SELECT focus_prompt_version, focus_provider, focus_model, focus_schema_version, count(*)::int AS n FROM public.conversation_focus_commit_batches WHERE user_id = $1 GROUP BY 1, 2, 3, 4'),
    threadProvenance: await q('SELECT thread_prompt_version, count(*)::int AS n FROM public.conversation_thread_commit_batches WHERE user_id = $1 GROUP BY 1'),
    continuityProvenance: await q('SELECT continuity_prompt_version, count(*)::int AS n FROM public.conversation_thread_semantic_commit_batches WHERE user_id = $1 GROUP BY 1'),
    names: await q('SELECT prompt_version, count(*)::int AS n FROM public.conversation_thread_semantic_names WHERE user_id = $1 GROUP BY 1'),
    threads: Number((await emu.owner('SELECT count(*)::int n FROM public.conversation_threads WHERE user_id = $1', [user]))[0].n),
    decisions: await q('SELECT responsibility, mode, decision_kind, outcome, reason_code, prompt_version, count(*)::int AS n FROM cognition_private.decision_records WHERE user_id = $1 GROUP BY 1, 2, 3, 4, 5, 6 ORDER BY 1, 3, 5'),
    evidenceItems: await q('SELECT responsibility, item_kind, prompt_version, count(*)::int AS n FROM cognition_private.evidence_items WHERE user_id = $1 GROUP BY 1, 2, 3 ORDER BY 1, 2'),
    statements: Number((await emu.owner('SELECT count(*)::int n FROM cognition_private.evidence_statements WHERE user_id = $1', [user]))[0].n),
    revisions: await q('SELECT revision_kind, author, prompt_version, model, count(*)::int AS n FROM cognition_private.understanding_revisions WHERE user_id = $1 GROUP BY 1, 2, 3, 4 ORDER BY 1'),
    consolidationWork: await q('SELECT scope_kind, trigger, state, count(*)::int AS n FROM cognition_private.consolidation_work WHERE user_id = $1 GROUP BY 1, 2, 3 ORDER BY 1, 2'),
    // The reader's own answer for the committed units' spans (the same call the runtime makes before interpreting).
    hearing: await emu.owner(`SELECT COALESCE(jsonb_agg(jsonb_build_object('ref', 'U' || u.session_position, 'turnId', u.source_turn_id, 'spanStart', u.source_span_start, 'spanEnd', u.source_span_end)), '[]'::jsonb) AS units
        FROM public.conversation_units u WHERE u.session_id = $1 AND u.source_role = 'USER'`, [session])
      .then((rows: Json[]) => emu.asService('SELECT doubtful, source_modality, count(*)::int AS n FROM public.server_preview_unit_hearing_v1($1, $2::jsonb) GROUP BY 1, 2 ORDER BY 1', [user, JSON.stringify(rows[0].units)]))
      .catch((e: Error) => [{ error: e.message.split('\n')[0] }]),
  };
}

/** What a reconciliation scenario's call left (ids, codes, counts; the labels are the script's own synthetic ones). */
async function reconcileFacts(emu: PostgrestEmulator, user: string, session: string, callId: string): Promise<Json> {
  const q = (sql: string, params: Json[] = [user]) => emu.owner(sql, params).catch((e: Error) => [{ error: e.message.split('\n')[0] }]);
  return {
    modes: await q('SELECT responsibility, mode FROM cognition_private.activation_modes WHERE user_id = $1 ORDER BY 1'),
    threads: (await q('SELECT id FROM public.conversation_threads WHERE user_id = $1 ORDER BY created_at, id')).map((t: Json) => t.id),
    units: await q(`SELECT u.id, u.session_position AS sp, u.source_turn_id AS turn, r.thread_id AS thread FROM public.conversation_units u
      LEFT JOIN public.conversation_thread_semantic_unit_results r ON r.cu_id = u.id WHERE u.session_id = $1 AND u.source_role = 'USER' ORDER BY u.session_position`, [session]),
    events: await q('SELECT event_seq, track, op, subject_key, label, kind, confidence, thread_ref, settles_event_seq, call_turn_index FROM voice_private.call_attention_events WHERE call_id = $1 ORDER BY event_seq', [callId]),
    settlements: await q('SELECT track, call_turn_index, half_state, confirmed, expired FROM voice_private.call_attention_settlements WHERE call_id = $1 ORDER BY call_turn_index, track', [callId]),
    evaluations: await q('SELECT track, outcome, count(*)::int n FROM voice_private.call_attention_evaluations WHERE call_id = $1 GROUP BY 1, 2 ORDER BY 1, 2', [callId]),
    items: await q('SELECT id, state, track, call_turn_index, turn_id, live_thread_ref, durable_thread_ids, basis_identity_version, detected_at FROM cognition_private.reconciliation_items WHERE user_id = $1 ORDER BY detected_at'),
    work: await q('SELECT scope_kind, trigger, state, count(*)::int n FROM cognition_private.consolidation_work WHERE user_id = $1 GROUP BY 1, 2, 3 ORDER BY 1, 2'),
    identityVersion: Number((await q('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0) AS n'))[0]?.n ?? 0),
  };
}

// ------------------------------------------------------------------------------------------------ reconciliation
async function reconcile(emu: PostgrestEmulator, run: Json): Promise<Json> {
  const mismatches: Json[] = [];
  const add = (klass: string, detail: Json) => mismatches.push({ class: klass, ...detail });
  const turns = await emu.owner(`SELECT t.id, t.role, t.status, t.content, t.created_at, ee.analysis_permitted AS permitted
      FROM public.conversation_turns t LEFT JOIN cognition_private.evidence_epochs ee ON ee.evidence_id = t.id
     WHERE t.session_id = $1 ORDER BY t.created_at, t.role DESC`, [run.session]);
  const users = turns.filter((t: Json) => t.role === 'USER');
  const assistants = turns.filter((t: Json) => t.role === 'ASSISTANT');
  // M-TURNS
  if (users.length !== run.said.length || users.some((t: Json, i: number) => t.content !== run.said[i])) {
    add('M-TURNS', { expected: run.said.length, durable: users.length, positionsDiffering: users.map((t: Json, i: number) => (t.content === run.said[i] ? null : i)).filter((x: Json) => x !== null) });
  }
  // M-REPLIES
  const exchanges = await emu.owner(`SELECT call_turn_index, delivery_state, close_reason, barge_in_capture_ms FROM voice_private.call_exchanges
     WHERE call_id = $1 ORDER BY call_turn_index`, [run.callId]);
  if (assistants.length < run.replied.length) add('M-REPLIES', { answered: run.replied.length, closedAndeelTurns: assistants.length });
  const interruptedDurable = exchanges.filter((e: Json) => e.delivery_state === 'INTERRUPTED' || e.barge_in_capture_ms !== null).length;
  if (run.interrupted > 0 && interruptedDurable < run.interrupted) add('M-REPLIES', { bargeIns: run.interrupted, interruptedDurable });
  // M-CALL
  const [call] = await emu.owner('SELECT state, end_reason, connection_epoch FROM voice_private.calls WHERE id = $1', [run.callId]);
  if (!call || call.state !== 'ENDED' || call.end_reason !== 'USER_ENDED' || Number(call.connection_epoch) !== 1 + run.reconnects) {
    add('M-CALL', { state: call?.state ?? null, endReason: call?.end_reason ?? null, epoch: call ? Number(call.connection_epoch) : null, expectedEpoch: 1 + run.reconnects });
  }
  // M-RECORDING
  const recordings = await emu.owner(`SELECT r.id, r.recording_state, (SELECT count(*)::int FROM voice_private.recording_objects o WHERE o.recording_id = r.id) AS objects
      FROM voice_private.recordings r WHERE r.call_id = $1 AND r.recording_kind = 'LIVE_CALL'`, [run.callId]).catch(() => [] as Json[]);
  if (recordings.length !== 1 || recordings[0].objects === 0) add('M-RECORDING', { recordings: recordings.length, objects: recordings[0]?.objects ?? 0 });
  // M-EPISODE (0240's reader answers for SHADOW / ACTIVE CONSOLIDATION only: a mode is set for this synthetic person)
  await emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, 'CONSOLIDATION', 'SHADOW', 'ISR_CALL_HARNESS')", [run.user]).catch(() => undefined);
  const episodes = await emu.asService('SELECT * FROM public.server_read_conversation_episodes_v1($1, $2)', [run.user, run.session]).catch((e: Error) => [{ error: e.message.split('\n')[0] }]);
  // After a withdrawal nothing of the person's knowledge is read (0235 knowledge_usable): the reader answers no episode.
  const withdrawn = run.consentAt.some((c: Json) => c.act === 'WITHDRAW');
  if (episodes.length !== (withdrawn ? 0 : 1) || episodes[0]?.error) add('M-EPISODE', { episodes: episodes.length, expected: withdrawn ? 0 : 1, readable: !episodes[0]?.error });
  // M-HEARING
  const maps = await emu.owner('SELECT turn_id FROM cognition_private.heard_word_maps WHERE user_id = $1', [run.user]);
  const mapped = new Set(maps.map((m: Json) => m.turn_id));
  const unmapped = users.filter((t: Json) => !mapped.has(t.id)).length;
  if (unmapped > 0) add('M-HEARING', { spokenTurns: users.length, withoutHearingMap: unmapped });
  // M-EVIDENCE: a LEGACY person (no mode but the harness's CONSOLIDATION SHADOW for the reader) has no evidence item
  const items = Number((await emu.owner('SELECT count(*)::int n FROM cognition_private.evidence_items WHERE user_id = $1', [run.user]))[0].n);
  if (items > 0) add('M-EVIDENCE', { items });
  // M-ANALYSIS
  const queue = await emu.owner('SELECT turn_id, half, call_turn_index FROM voice_private.call_analysis_queue WHERE call_id = $1', [run.callId]);
  const perTurn = new Map<string, number>();
  for (const q of queue) perTurn.set(q.turn_id, (perTurn.get(q.turn_id) ?? 0) + 1);
  const notQueued = users.filter((t: Json) => !perTurn.has(t.id)).length;
  const twice = [...perTurn.values()].filter((n) => n > 2).length;
  const queuedWhileNotPermitted = users.filter((t: Json) => t.permitted === false && perTurn.has(t.id)).length;
  const unstamped = users.filter((t: Json) => t.permitted === null).length;
  if (notQueued > 0 || twice > 0) add('M-ANALYSIS', { committedTurns: users.length, notQueued, queuedMoreThanTwoHalves: twice });
  // Not a mismatch: the queue orders the call's halves whatever the consent (the units are evidence); the worker's mode-aware
  // precheck (server_cognition_legacy_evidence_v1, 0258) completes a not-permitted half provider-free and the 0236 fence
  // refuses any late result. Reported as an observation; M-PROVIDER below reconciles what the worker did with it.
  const observations: Json[] = [];
  if (queuedWhileNotPermitted > 0) observations.push({ kind: 'QUEUED_WHILE_NOT_PERMITTED', halves: queuedWhileNotPermitted });
  if (unstamped > 0) add('M-ANALYSIS', { turnsWithoutEvidenceStamp: unstamped });
  // The stamp must follow the consent acts of the run: turns after PAUSE / WITHDRAW not permitted, after RESUME permitted.
  const expectedPermitted = users.map((_: Json, i: number) => {
    const last = run.consentAt.filter((c: Json) => c.turnsBefore <= i).at(-1);
    return !last || last.act === 'RESUME';
  });
  const stampDiffers = users.filter((t: Json, i: number) => t.permitted !== null && t.permitted !== expectedPermitted[i]).length;
  if (stampDiffers > 0) add('M-ANALYSIS', { evidenceStampDiffersFromConsent: stampDiffers });
  // DEC-08 for hearing: a paused turn's unit (if any was analysed) is never supplied
  const unitIds = (await emu.owner('SELECT id FROM public.conversation_units WHERE session_id = $1', [run.session])).map((u: Json) => u.id);
  if (unitIds.length > 0) {
    await emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, 'INTERPRETATION', 'SHADOW', 'ISR_CALL_HARNESS')", [run.user]).catch(() => undefined);
    const supplied = new Set((await emu.asService('SELECT unit_id FROM public.server_read_unit_hearing_v1($1, $2)', [run.user, unitIds])).map((h: Json) => h.unit_id));
    const pausedUnits = await emu.owner(`SELECT u.id FROM public.conversation_units u JOIN cognition_private.evidence_epochs ee ON ee.evidence_id = u.source_turn_id
       WHERE u.session_id = $1 AND NOT ee.analysis_permitted`, [run.session]);
    if (pausedUnits.some((u: Json) => supplied.has(u.id))) add('M-HEARING', { pausedUnitsSupplied: pausedUnits.filter((u: Json) => supplied.has(u.id)).length });
  }
  // M-WORKER / M-PROVIDER (B-6.7): what the worker did with each queued half, and the provider calls each asked.
  const turnById = new Map(turns.map((t: Json) => [t.id, t]));
  const permittedOfHalf = (q: Json): boolean | null => {
    const own = turnById.get(q.turn_id) as Json;
    if (q.half === 'USER' || (own && own.permitted !== null)) return own?.permitted ?? null;
    // The reply's half follows its person turn's stamp.
    const index = Number(q.call_turn_index) - 1;
    return users[index]?.permitted ?? null;
  };
  const states = await emu.owner('SELECT turn_id, half, call_turn_index, queue_state, last_failure FROM voice_private.call_analysis_queue WHERE call_id = $1', [run.callId]);
  const unsettled = states.filter((q: Json) => q.queue_state !== 'COMPLETE');
  if (!run.worker.drained || unsettled.length > 0) add('M-WORKER', { halves: states.length, notComplete: unsettled.length, states: [...new Set(unsettled.map((q: Json) => q.queue_state))] });
  const callsOf = (q: Json) => run.worker.items.filter((i: Json) => i.callTurnIndex === Number(q.call_turn_index) && i.half === q.half).reduce((n: number, i: Json) => n + i.calls, 0);
  const held = Boolean(run.scenario.hold);
  const refusedAsked = states.filter((q: Json) => (held || permittedOfHalf(q) === false) && callsOf(q) > 0).length;
  const quiet = !held && run.consentAt.length === 0;
  const withWords = (q: Json) => ((turnById.get(q.turn_id) as Json)?.content ?? '').length > 0;
  const unaskedWhilePermitted = quiet ? states.filter((q: Json) => q.queue_state === 'COMPLETE' && withWords(q) && callsOf(q) === 0).length : 0;
  if (refusedAsked > 0 || unaskedWhilePermitted > 0 || run.worker.strayCalls > 0) {
    add('M-PROVIDER', { refusedHalvesThatAsked: refusedAsked, permittedHalvesNeverAsked: unaskedWhilePermitted, callsOutsideAnItem: run.worker.strayCalls });
  }
  const providerCalls = run.worker.items.reduce((n: number, i: Json) => n + i.calls, 0) + run.worker.strayCalls;
  // M-OWED (0252 / B-6.5): a person turn committed while HELD (and permitted) is owed; none is while nothing is held.
  const owed = await emu.owner("SELECT subject_ids[1] AS turn_id FROM cognition_private.decision_records WHERE user_id = $1 AND outcome = 'HELD_OWED'", [run.user]);
  const owedTurns = new Set(owed.map((o: Json) => o.turn_id));
  const owedExpected = held ? users.filter((t: Json) => t.permitted !== false).length : 0;
  const owedFound = users.filter((t: Json) => owedTurns.has(t.id)).length;
  if (owedFound !== owedExpected || owed.length !== owedFound) add('M-OWED', { expected: owedExpected, owedTurns: owedFound, owedRecords: owed.length });
  // M-FORGET
  for (const memory of run.forgotten) {
    const usable = await emu.asService("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2)", [run.user, [memory]]);
    if (usable.length > 0) add('M-FORGET', { forgottenStillUsable: 1 });
  }
  return {
    counts: { said: run.said.length, durableUserTurns: users.length, durableAndeelTurns: assistants.length, replied: run.replied.length, bargeIns: run.interrupted,
      interruptedDurable, reconnects: run.reconnects, recordings: recordings.length, recordingObjects: recordings[0]?.objects ?? 0, episodes: episodes.length,
      hearingMaps: maps.length, evidenceItems: items, analysisQueue: queue.length, analysisKicks: run.kicks, units: unitIds.length,
      analysisComplete: states.length - unsettled.length, workerClaims: run.worker.items.length, providerCalls, owedRecords: owed.length },
    timeline: run.timeline,
    observations,
    mismatches,
  };
}

if (require.main === module) void main();
