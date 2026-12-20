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
// `--paid` is refused: the paid composition (real recogniser, real providers) is not built in this lane.
// Long calls with a REAL recorder (cases ad-013, ad-065): `--recorder=<module>` loads a module exporting
// `createRecognizer(script)` returning a RealtimeRecognition; nothing else changes. Not used here: no provider is called.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PostgrestEmulator } from '../ctkl-01/memory/postgrest-emulator';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DB = process.env.ISR_DB ?? '';
const PORT = Number(process.env.ISR_PORT ?? 55640);
if (!/^isr_[a-z0-9_]+$/u.test(DB)) throw new Error('ISR_DB must name a disposable isr_* database');
if (PORT !== 55640 && PORT !== 55630) throw new Error('ISR_PORT is 55640 or 55630');
const args = process.argv.slice(2);
const opt = (n: string) => args.find((x) => x.startsWith(`--${n}=`))?.slice(n.length + 3);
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
      subjects.push({ ref: 'N1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: [unit.ref], selectionQuote: quote, name: quote, gist: String(unit.text), related: [] });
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
      subjects.push({ ref: 'N1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: [unit.ref], selectionQuote: quote, name: quote, gist: text, related: [] });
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
      subjects.push({ ref, sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: [unit.ref], selectionQuote: quote, name: durableNameOf(s, seg.durable), gist: seg.text, related: [] });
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
  const first = s.segments.find((x) => x.live !== null);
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

// ------------------------------------------------------------------------------------------------ the run
async function main(): Promise<void> {
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, { prefixes: ['isr_'], poolMax: 8 });
  emu.install();
  process.env.NODE_ENV = 'test';
  const kit = await load();
  await prepareDatabase(emu);
  const wanted = opt('scenario')?.split(',');
  const report: Json = { report: 'ISR-01 live call reconciliation (synthetic, provider-free)', version: 1, generatedAt: new Date().toISOString(),
    database: { host: 'loopback', name: DB }, scenarios: [] as Json[] };
  try {
    const stage2 = opt('stage2');
    if (stage2 !== undefined && stage2 !== 'active' && stage2 !== 'reconcile') throw new Error('--stage2 is active or reconcile');
    const stage3 = opt('stage3');
    if (args.includes('--paid')) throw new Error('NOT RUN: --paid - the paid live-call composition is not built in this lane (simulated only)');
    if (stage3 !== undefined && (stage3 !== 'live' || stage2 !== undefined || !opt('segments'))) throw new Error('--stage3=live needs --segments=<file> and no --stage2');
    for (const scenario of stage3 ? [stage3Scenario(readSegments(opt('segments')!))] : stage2 === 'reconcile' ? RECONCILE_SCENARIOS.filter((s) => !wanted || wanted.includes(s.id)) : stage2 ? [STAGE2_SCENARIO] : SCENARIOS.filter((s) => !wanted || wanted.includes(s.id))) {
      const t0 = Date.now();
      let result: Json;
      try { result = await runScenario(kit, emu, scenario); } catch (error) {
        result = { error: String((error as Error).message ?? error).split('\n')[0], seen: (error as Json).seen ?? null };
      }
      report.scenarios.push({ id: scenario.id, title: scenario.title, durationMs: Date.now() - t0, ...result });
      console.error(`[isr-call] ${scenario.id} ${result.error ? `ERROR ${result.error}` : `mismatches: ${result.mismatches.map((m: Json) => m.class).join(', ') || 'none'}`}`);
    }
  } finally {
    if (opt('stage2') !== 'reconcile') await emu.owner('DELETE FROM cognition_private.consent_texts WHERE version = $1', [CONSENT_TEXT]).catch(async () => {
      await emu.owner(`BEGIN; SET LOCAL session_replication_role = 'replica'; DELETE FROM cognition_private.consent_texts WHERE version = '${CONSENT_TEXT}'; COMMIT;`).catch(() => undefined);
    });
    await emu.close();
  }
  const json = `${JSON.stringify(report, null, 1)}\n`;
  const out = opt('out');
  if (out) writeFileSync(resolve(out), json, 'utf8'); else process.stdout.write(json);
  const failed = report.scenarios.some((s: Json) => s.error);
  setTimeout(() => process.exit(failed ? 1 : 0), 200).unref();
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
  const recognizer = recorder ? (await import(resolve(recorder))).createRecognizer(lines) : new kit.FakeCallRecognizer(() => {
    const line = lines[Math.min(nextLine++, lines.length - 1)];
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
  const interpretation = interpreting
    ? new kit.InterpretationRuntime(serverApi, new kit.CognitionGateService(serverApi), null,
      () => ({ provider: scenario.stage3 ? segmentInterpretation(fakes.count, interpreted, scenario.stage3) : scenario.reconcile ? reconcileInterpretation(fakes.count, interpreted, said.map((x) => x.text)) : controlledInterpretation(fakes.count, interpreted), providerName: 'HARNESS_FAKE', providerModel: 'harness-interpreter', promptVersion: 'isr-01-interpretation-v5', reasoningEffort: 'medium' }), 0)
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
    if (!scenario.stage3) return;
    for (const r of await emu.owner(`SELECT u.committed_text, r.thread_id FROM public.conversation_units u JOIN public.conversation_thread_semantic_unit_results r ON r.cu_id = u.id
      WHERE u.session_id = $1 AND u.source_role = 'USER' AND r.thread_id IS NOT NULL ORDER BY u.session_position`, [session])) {
      const seg = scenario.stage3.segments.find((x) => x.text === String(r.committed_text));
      if (seg && !topicOf.has(seg.durable)) topicOf.set(seg.durable, r.thread_id);
    }
  };
  const consolidated: Json = { reconciliations: 0, verdicts: {}, otherScopes: 0 }; const workerResults: Json[] = [];
  const consolidation = scenario.stage3 ? new kit.ConsolidationWorker({ store: new kit.ConsolidationRepository(serverApi), gate: new kit.CognitionGateService(serverApi), permits: kit.UNGATED_BACKGROUND_PERMITS,
    createBinding: () => ({ provider: segmentConsolidation(scenario.stage3!, consolidated), providerName: 'HARNESS_FAKE', providerModel: 'harness-consolidation', promptVersion: 'isr-01-consolidation-harness-v1', reasoningEffort: 'medium' }),
    observe: (r: Json) => workerResults.push({ settled: r.settled }) }) : null;
  const samples: Json[] = []; const firstVisible = new Map<string, number>(); let sampling = false;
  const sampleOnce = async () => {
    if (sampling || !scenario.stage3) return;
    sampling = true;
    try {
      await consolidation!.drain();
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
  const lane = scenario.reconcile ? kit.liveCallAttentionOf({
    evaluator: scenario.stage3 ? segmentAttention(scenario.stage3, (key) => topicOf.get(key) ?? null, attended) : scriptedAttention({ line: said[2].text, key: scenario.reconcile.key, label: scenario.reconcile.label }, () => firstTopic, attended),
    store: new kit.CallAttentionRepository(serverApi), permits: kit.UNGATED_BACKGROUND_PERMITS, legacyWriterStopped: kit.legacyAttentionWriterStopped(serverApi) }) : null;
  const attentionBinding = new kit.LiveCallAttentionBinding();
  if (lane) attentionBinding.bind(lane);
  const signal = new kit.LiveCallAnalysisSignal();
  const worker = new kit.CallAnalysisWorker({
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
  signal.bind(worker);
  worker.start();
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
      signal: (op: string, outcome: string) => void signals.push(`${op}:${outcome}`), analysisKick: (s: string) => { kicks.push(s); signal.kick(s, 'CALL_ACTIVATED'); },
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
    acked: live.transport.reply.filter((f) => f.acked).length, replied, observations: [...new Set(observations)], signals: [...new Set(signals)] }));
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
      await until(`turn ${turnsBefore + 1} committed`, async () => { playOut(); if (committed.length > turnsBefore) return true; await send(quiet(40)); return false; });
      await until(`reply ${turnsBefore + 1} played`, async () => { playOut(); await send(quiet(100)); return live.transport.sent.some((m) => m.type === 'REPLY_END' && m.callTurnIndex === replied.at(-1)) || withheld.has(replied.at(-1) ?? -1); }, 20_000);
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
        worker.kick(session, 'SCAN');
        const [open] = await emu.owner("SELECT (SELECT count(*) FROM voice_private.call_analysis_queue WHERE call_id = $1 AND half <> 'EXCHANGE' AND queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')) + (SELECT 2 - count(*) FROM voice_private.call_analysis_queue WHERE call_id = $1 AND call_turn_index = $2 AND half <> 'EXCHANGE') AS n", [callId, turnsBefore + 1]);
        return Number(open.n) === 0;
      }, 60_000);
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
    worker.kick(session, 'SCAN');
    const [open] = await emu.owner("SELECT count(*)::int n FROM voice_private.call_analysis_queue WHERE call_id = $1 AND queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')", [callId]);
    return open.n === 0;
  }, 60_000).then(() => true, () => false);
  await worker.stop();
  signal.bind(null);
  await pause(300);
  if (scenario.reconcile) {
    // The settlement of the last halves is not awaited by the queue: wait for 0204's marker of every spoken half.
    await until('every half\'s attention settled', async () => Number((await emu.owner('SELECT count(*)::int n FROM voice_private.call_attention_settlements WHERE call_id = $1', [callId]))[0].n) >= 2 * said.length, 30_000).catch(() => undefined);
    if (scenario.stage3) {
      // The consolidation goes on after END until no reconciliation is open (bounded); the sampler keeps sampling meanwhile.
      await until('the reconciliations decided', async () => { await sampleOnce(); return Number((await emu.owner("SELECT count(*)::int n FROM cognition_private.reconciliation_items WHERE user_id = $1 AND state = 'OPEN'", [user]))[0].n) === 0; }, 45_000).catch(() => undefined);
      await sampleOnce();
      clearInterval(sampler!);
      await consolidation!.stop();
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
