// INTEL-SEMANTIC-REVIEW-01 (ISR-01) — the OFFLINE REPLAY runner (WP1.8; operator-only; never a CI step; never imported by
// production code). Launched only by scripts/intel-semantic-review-01/isr-launch.mjs, under isr-guard.cjs (and, in simulated
// mode, scripts/ctkl-01/simulated-openai.cjs); it refuses to start without the guard and never reads a key.
//
// What it does: one CASE (a person's conversations as an ordered list of written turns) is replayed through the PRODUCTION
// composition on a FRESH disposable database cloned from the migrated template (isr-db.mjs): ConversationService.createTurn
// (admission, the Orchestrator and its reply, retrieval, the final semantic establishment - CU / focus / Thread), the durable
// outbox and the post-response intelligence (memory, capture, Readings), and the Reading embedding index. After every
// analysis is terminal it writes, outside the repository (ISR_OUT):
//   turns.json          each turn: ids, timings, error, reply length (the reply text only in replies.json)
//   calls.json          every provider request: role, the turn it served, settled USD and reported usage (numbers only)
//   ledger.json         the product's own provider ledger for the run (ai_provider_calls / usage), per role
//   understanding.json  what the product understood: Threads and their names, units, attention events, bindings, relations
//   summary.json        totals per role, per turn and per conversation
// Case files hold private conversation text when they come from the Product Owner's evidence: they live OUTSIDE the
// repository (approval annex OD-4); this runner never copies their text anywhere but ISR_OUT.
//
// STAGE 2 (ISR-01 ARC 1 Stage 2 corrective, 9.8): `ISR_STAGE2=active` (the launcher's --stage2=active) replays the SAME case
// through the SAME composition with the person set ACTIVE for INTERPRETATION + CONSOLIDATION + RECONCILIATION (cognitive
// consent granted on a synthetic consent text of the disposable database) and the consolidation worker hosted by the
// application switched ON. Nothing else differs: it is the code path a paid Stage 2 run uses. Without the variable the
// person is LEGACY, exactly as baseline B-0 was run. `ISR_STAGE2_FIXTURES` (simulated mode ONLY) names a module whose
// `register(table)` replaces stand-in answers, so a free run controls what the interpretation and consolidation "say".
//
// WHAT STANDS IN (as in scripts/ctkl-01/acceptance): Redis (in-process stream), PostgREST (the emulator, production
// transport classes), the HTTP layer and JWT guard (a synthetic token), and unrelated workers switched off by their own
// switches. Spoken turns are not replayed here (no audio path); a case marks them and they are skipped and counted.
import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator, userToken } from '../ctkl-01/memory/postgrest-emulator';
import { InProcessStream } from '../ctkl-01/acceptance/in-process-stream';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DB = process.env.ISR_DB ?? '';
const OUT = process.env.ISR_OUT ?? '';
const CASE_FILE = process.env.ISR_CASE_FILE ?? '';
const CEILING_USD = Number(process.env.ISR_CEILING_USD ?? 'NaN');
// The launcher's declared disposable cluster (55630 without pgvector, 55640 with it); the guard enforces the same two.
// (55840: ISR-01 ARC 2 / Stage 4's own cluster.)
const PORT = Number(process.env.CTKL_DISPOSABLE_DB?.split(':')[1] ?? 55630);
if (!/^isr_[a-z0-9_]+$/u.test(DB)) throw new Error('ISR_DB must name the disposable isr_* database');
if (!OUT || !CASE_FILE) throw new Error('ISR_OUT and ISR_CASE_FILE are required');
if (!(CEILING_USD > 0 && CEILING_USD <= 30)) throw new Error('ISR_CEILING_USD must be in (0, 30]');
mkdirSync(OUT, { recursive: true });
const REPO = resolve(__dirname, '..', '..');
const STAGE2 = process.env.ISR_STAGE2 ?? '';
if (STAGE2 !== '' && STAGE2 !== 'active') throw new Error('ISR_STAGE2 is "active" or absent');
const STAGE2_FIXTURES = process.env.ISR_STAGE2_FIXTURES ?? '';
// STAGE 3 (ISR-01 ARC 1 Stage 3; the launcher's --stewardship=active, with ISR_STAGE2=active): the person is ALSO ACTIVE for
// STEWARDSHIP, and the application's stewardship worker host is switched on by its own switch (lane A: apps/api/src/interpretation/
// stewardship/; the switch name is ISR_STEWARDSHIP_WORKER until lane A names it). understanding.json always carries the
// content-free `stage3` block (isr-stage3-dump.cjs): the ledger, each topic's status, unit / episode instants, aliases.
const STEWARDSHIP = process.env.ISR_STEWARDSHIP ?? '';
if (STEWARDSHIP !== '' && (STEWARDSHIP !== 'active' || STAGE2 !== 'active')) throw new Error('ISR_STEWARDSHIP is "active" with ISR_STAGE2=active, or absent');
// `ISR_STAGE2_DRAIN=consolidation` (the launcher's --drain, simulated + ACTIVE only): the database is a COPY of one a call
// harness left (so it is not fresh, and no person is added to it); the run waits until the application's consolidation worker
// has taken every work row of every person, and then two more scans, so a row that would be offered again is seen.
const DRAIN = process.env.ISR_STAGE2_DRAIN ?? '';
if (DRAIN !== '' && (DRAIN !== 'consolidation' || STAGE2 !== 'active')) throw new Error('ISR_STAGE2_DRAIN is "consolidation" with ISR_STAGE2=active, or absent');
// THE EVALUATION PROFILE (isr-profile.cjs; the launcher's --profile). `topic-only` needs ISR_STAGE2=active and switches off,
// for this run only: the personal-understanding capture (the application is composed WITHOUT PersonalUnderstandingCaptureService,
// which the dispatcher declares @Optional) and the Reading formation path (the person's READING_FORMATION responsibility
// is put in HELD by the application's own operator act). Every artefact is stamped; a disabled role that issues a request
// anyway fails the run. It never substitutes for an integrated run.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PROFILE_LIB = require('./isr-profile.cjs') as Json;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const STAGE3_DUMP = require('./isr-stage3-dump.cjs') as Json;
const PROFILE: string = process.env.ISR_PROFILE ?? 'integrated';
if (!PROFILE_LIB.profileNames.includes(PROFILE)) throw new Error('ISR_PROFILE is "integrated" or "topic-only"');
if (PROFILE === 'topic-only' && (STAGE2 !== 'active' || DRAIN !== '')) throw new Error('ISR_PROFILE=topic-only needs ISR_STAGE2=active and no drain');
const STAMP = PROFILE_LIB.stampOf(PROFILE) as { profile: string; disabled: Json[]; limitations: string[]; acceptanceGrade: boolean };
// EPISODE CLOSE (the launcher's --episode-close=silence; ACTIVE only). An episode closes only when its last activity + the
// configured silence (0240 / 0245: 300 000 ms) is behind the database clock, and a replayed conversation ends within seconds
// and is never written in again. Since D-4 the PRODUCT offers such an episode by itself: the consolidation worker's own scan
// (ConsolidationWorker -> offerEndedEpisodes -> server_consolidation_ended_conversations_v1, then the 0240 reader and the
// 0271 enqueue). With this switch the runner, after the last turn of EACH conversation has settled, only WAITS: the real
// silence on the real clock, then the product's scan and its worker. It calls nothing of the application and writes no row
// (until D-4 it stood in for the missing trigger by calling InterpretationRuntime.enqueueConsolidation itself).
// ISR_EPISODE_SILENCE_MS sets the application's own tunable (cognition_private.operator_set_episode_silence_v1, 60 000 ms
// at least) on the disposable database; absent, the database's configured value is waited. That value is the ONLY thing
// that differs from production here (configuration, through the product's operator act); no clock is faked.
const EPISODE_CLOSE = process.env.ISR_EPISODE_CLOSE ?? '';
if (EPISODE_CLOSE !== '' && (EPISODE_CLOSE !== 'silence' || STAGE2 !== 'active' || DRAIN !== '')) throw new Error('ISR_EPISODE_CLOSE is "silence" with ISR_STAGE2=active, or absent');
const EPISODE_SILENCE_MS = process.env.ISR_EPISODE_SILENCE_MS ? Number(process.env.ISR_EPISODE_SILENCE_MS) : null;
if (EPISODE_SILENCE_MS !== null && (EPISODE_CLOSE === '' || !Number.isInteger(EPISODE_SILENCE_MS) || EPISODE_SILENCE_MS < 60_000 || EPISODE_SILENCE_MS > 86_400_000)) throw new Error('ISR_EPISODE_SILENCE_MS is an integer in 60000..86400000, with ISR_EPISODE_CLOSE');
// STAGE 4 (ISR-01 ARC 2 / Stage 4; scripts/intel-semantic-review-01/stage4/isr-stage4-launch.mjs sets ISR_STAGE4=active): the
// SAME replay with the person ALSO ACTIVE for READING_FORMATION (knowledge formation written) and PICTURE (knowledge
// organization served to the reply), the formation episode worker and the reply's Active Knowledge read switched on by
// their own switches. It composes with ISR_STAGE2 / ISR_STEWARDSHIP or with neither (LEGACY topic pipeline). After each
// conversation the runner only WAITS: the real quiet period, then the product's own episode worker (it calls nothing of
// the application). understanding.json always carries the `stage4` block (stage4/isr-stage4-dump.cjs).
const STAGE4 = process.env.ISR_STAGE4 ?? '';
if (STAGE4 !== '' && (STAGE4 !== 'active' || DRAIN !== '' || PROFILE === 'topic-only')) throw new Error('ISR_STAGE4 is "active" (integrated profile, no drain), or absent');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const STAGE4_DUMP = require('./stage4/isr-stage4-dump.cjs') as Json;
// Stage 4 evaluation fidelity (PO 2026-12-22): ISR_SCENARIO_DAYS=controlled represents a scenario's `day` offsets by
// CONTROLLED TIMESTAMPS (stage4/isr-stage4-clock.cjs): before a conversation that is N days later, everything the person
// already has is moved N days into the past. Real days are never waited for. Unset: every conversation happens "today".
const SCENARIO_DAYS = process.env.ISR_SCENARIO_DAYS ?? '';
// Stage 6A: ISR_QUIET_CLOCK=controlled lets the product's five quiet minutes (and its later pause for topic changes) pass as the
// scenario's days do: the person's rows move into the past, the product's policy is untouched, and its own worker finds the work due.
const QUIET_CLOCK = process.env.ISR_QUIET_CLOCK ?? '';
// ISR_CALL_CARRIER=live drives a scenario's CALL conversation through the product's own live call runtime
// (stage4/isr-stage4-call.ts: what is the product's and what stands in). Unset: a call turn is delivered as before
// (as heard speech when the case carries its recogniser words, as written otherwise).
const CALL_CARRIER = process.env.ISR_CALL_CARRIER ?? '';
/** Content-free: what each reply's knowledge reads were asked and answered (counts only), for the Stage 4 free proofs. */
const knowledgeReads: Json[] = [];
function observeKnowledgeRead(call: Json): void {
  const scope = turnScope.getStore();
  const at = scope ? { conversation: scope.conversation, turn: scope.turn } : {};
  if (call.name === 'server_active_knowledge_v1') {
    const v: Json = Array.isArray(call.value) ? call.value[0]?.k ?? call.value[0] : call.value?.k ?? call.value;
    knowledgeReads.push({ ...at, read: 'ACTIVE_KNOWLEDGE', askedDirect: call.body?.p_direct_ids?.length ?? null, askedHits: call.body?.p_hit_memory_ids?.length ?? null,
      answered: v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => Array.isArray(x)).map(([k, x]) => [k, (x as Json[]).length])) : null });
  } else if (call.name === 'server_unified_retrieval_v1') {
    const rows: Json[] = Array.isArray(call.value) ? call.value : [];
    const stages: Record<string, number> = {};
    for (const r of rows) for (const s of r.stages ?? []) stages[s] = (stages[s] ?? 0) + 1;
    knowledgeReads.push({ ...at, read: 'UNIFIED_SEARCH', kinds: call.body?.p_kinds ?? null, responsibility: call.body?.p_responsibility ?? null, withVector: call.body?.p_query_embedding != null, rows: rows.length, stages });
  } else if (call.name === 'get_my_unified_reading_context_v1') {
    knowledgeReads.push({ ...at, read: 'UNIFIED_READING_CONTEXT', withVector: call.body?.p_query_embedding != null, rows: Array.isArray(call.value) ? call.value.length : null });
  }
}
const { briefOf } = require('./stage5/isr-stage5-lines.cjs') as Json;
const STAGE4_CLOCK = require('./stage4/isr-stage4-clock.cjs') as Json;
const STAGE4_EPISODE_CEILING_MS = 240_000;
// Stage 4 checkpoints (either architecture): after each named turn has settled, what stood is written to
// checkpoints/<turn>.json - needed only for a gold event that a later event changes again (the launcher names the turns).
const STAGE4_CHECKPOINT_TURNS = new Set((process.env.ISR_STAGE4_CHECKPOINT_TURNS ?? '').split(',').filter(Boolean));
if ([...STAGE4_CHECKPOINT_TURNS].some((turn) => !/^t[0-9]{1,3}$/u.test(turn))) throw new Error('ISR_STAGE4_CHECKPOINT_TURNS is a comma-separated list of turn ids');
const STAGE2_CONSENT_TEXT = 'COGNITIVE_ANALYSIS_V9272'; // a synthetic version, installed in the disposable database only
const log = (line: string) => console.log(`[isr-01 replay] ${line}`);

// ------------------------------------------------------------------------------------------------ the case
export interface AsrWord { w: string; c: number | null; startMs?: number; endMs?: number }
// asr.recorded: a HISTORICAL voice message (the Product Owner's stored test data) keeps the band and uncertain tokens the
// product recorded at the time; they are injected verbatim instead of being recomputed from words.
export interface ReplayTurn { id: string; text: string; modality?: 'TEXT' | 'SPOKEN' | 'SPOKEN_NOTE' | 'SPOKEN_CALL'; asr?: { words?: AsrWord[]; recorded?: { band: string; uncertainTokens: string[]; durationMs: number } }; }
export interface ReplayConversation { id: string; day?: number; turns: ReplayTurn[]; }
// B-5 (ISR-01 G3 preparation, 2026-12-19): `continuation` replays LATER turns of a person an earlier run left, on a COPY of
// that run's database (the launcher's --template names it): the person and the named conversations are reused, nothing is
// created or activated for them, and the copy must hold exactly them. Absent, the database must be fresh, as before.
export interface ReplayContinuation { user: string; sessions: Record<string, string>; }
export interface ReplayCase { schema: 'ISR01_CASE_V1'; id: string; timeZone: string; conversations: ReplayConversation[]; settleEachTurn?: boolean; continuation?: ReplayContinuation; }
// STAGE 5 (ISR_STAGE5=active; the Stage 4 launcher's --arch=stage5): the same person and responsibilities as Stage 4, and the
// evaluation's own additions around the request (stage5/isr-stage5-harness.ts).
const STAGE5 = process.env.ISR_STAGE5 ?? '';
const UNIFIED = process.env.ISR_UNIFIED === 'active';
if (UNIFIED && STAGE5 !== 'active') throw new Error('ISR_UNIFIED is "active" with ISR_STAGE5=active, or absent');
if (STAGE5 !== '' && (STAGE5 !== 'active' || STAGE4 !== 'active')) throw new Error('ISR_STAGE5 is "active" with ISR_STAGE4=active, or absent');
// THE STANDARD CONFIGURATION (standard/andeel-standard.cjs; the launcher sets ISR_STANDARD=on): the APPROVED consent text on the
// disposable database, the product's own quiet period, and every line of the configuration checked before the first message.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const STANDARD_LIB = require('./standard/andeel-standard.cjs') as Json;
const STANDARD = process.env.ISR_STANDARD === 'on';
if (STANDARD && !UNIFIED) throw new Error('ISR_STANDARD is "on" with ISR_UNIFIED=active, or absent');
const writtenCase = JSON.parse(readFileSync(CASE_FILE, 'utf8')) as ReplayCase;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const theCase = (STAGE5 === 'active' ? (require('./stage5/isr-stage5-harness') as Json).withConfirmations(writtenCase) : writtenCase) as ReplayCase;
if (theCase.schema !== 'ISR01_CASE_V1' || !Array.isArray(theCase.conversations)) throw new Error('not an ISR01_CASE_V1 case');

// ------------------------------------------------------------------------------------------------ the guard (required)
interface GuardAttempt { n: number; reservationUsd: number; actualUsd: number | null; settled: boolean; usage: Json; httpStatus: number | null; totalMs: number | null }
const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__ as { mode: 'paid' | 'simulated'; disposableDb: Json; capUsd: number; spend: () => { attempts: GuardAttempt[]; settledUsd: number }; selfTest: () => Promise<Json>; run: { blocked: string[] } } | undefined;
if (!guard || !(globalThis as Json).__ISR01_GUARD__) throw new Error('NOT RUN: scripts/intel-semantic-review-01/isr-guard.cjs is not loaded');
if (!guard.disposableDb || guard.disposableDb.port !== PORT) throw new Error('NOT RUN: the guard was not given the ISR-01 disposable database');

Object.assign(process.env, {
  READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: process.env.READING_MEANING_DOOR ?? 'open', READING_EMBEDDING_INDEX_INTERVAL_MS: '5000',
  REDIS_URL: 'redis://in-process-stand-in.invalid', RUNTIME_EVENT_POLL_MS: '250',
  AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true', INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true',
  INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true',
  // Stage 2: the consolidation worker is hosted by the application itself (ConsolidationWorkerHost), switched by its own switch.
  ...(STAGE2 === 'active' ? { ISR_CONSOLIDATION_WORKER: 'on' } : {}),
  ...(STEWARDSHIP === 'active' ? { ISR_STEWARDSHIP_WORKER: 'on' } : {}),
  ...(STAGE4 === 'active' ? { ISR_FORMATION_EPISODE_WORKER: 'on', ISR_ACTIVE_KNOWLEDGE: 'on' } : {}),
  // Stage 5, Steps 2-3: the unified path (Read, Reflect, living knowledge) for the replayed person; its worker is the application's own.
  ...(UNIFIED ? { ISR_UNIFIED_WORKER: 'on', ISR_REFLECTION_QUIET_MS: process.env.ISR_FORMATION_EPISODE_QUIET_MS ?? '300000' } : {}),
});

// ------------------------------------------------------------------------------------------------ provider requests by role
interface Call { n: number | null; role: string; conversation: string | null; turn: string | null; at: number; bytes: number; refusedByCeiling?: true; formation?: 'TURN' | 'EPISODE' | 'REFLECT' }
/**
 * Stage 4 (PO 2026-12-22, D3): knowledge formation and the episode pass travel as the understanding request's own role (no
 * new model responsibility, no new ledger family), so the evaluation's telemetry marks them apart here, content-free, from
 * the request's own schema: the episode pass is the one that asks for the Picture; the per-turn formation the one that asks
 * for Readings. A legacy capture request carries neither and is not marked.
 */
function formationOf(body: Json): 'TURN' | 'EPISODE' | 'REFLECT' | undefined {
  if (body?.text?.format?.name !== 'personal_understanding_capture') return undefined;
  const properties = Object.keys(body?.text?.format?.schema?.properties ?? {});
  if (properties.includes('knownChanges')) return 'REFLECT';
  return properties.includes('picture') ? 'EPISODE' : properties.some((name) => /reading/iu.test(name)) ? 'TURN' : undefined;
}
const calls: Call[] = [];
// P-6: how many units the application's own provider requests SHOWED as doubtfully heard (`hearingDoubtful: true` in the
// request the product built; a count per role, never a word). Read from the request, so it is what the model was given.
const shownDoubtful: Record<string, number> = {};
const turnScope = new AsyncLocalStorage<{ conversation: string; turn: string }>();
const spentUsd = (): number => {
  const attempts = new Map(guard.spend().attempts.map((a) => [a.n, a]));
  return calls.reduce((s, c) => { const a = c.n === null ? undefined : attempts.get(c.n); return s + (a ? Number(a.actualUsd ?? a.reservationUsd) : 0); }, 0);
};
// F-2 (0284): the stewardship topic vectors' embeddings carry one constant purpose header (apps/api reading-embedder.ts).
const EMBEDDING_PURPOSE_HEADER = 'x-andeel-embedding-purpose';
function embeddingPurposeOf(init: Json): string | null {
  const headers = init?.headers;
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(EMBEDDING_PURPOSE_HEADER);
  const entries: [string, unknown][] = Array.isArray(headers) ? headers : Object.entries(headers);
  const hit = entries.find(([k]) => String(k).toLowerCase() === EMBEDDING_PURPOSE_HEADER);
  return hit ? String(hit[1]) : null;
}
function installProviderTagger(): void {
  const below = globalThis.fetch;
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? input);
    if (!url.startsWith('https://api.openai.com/')) return below(input, init);
    let body: Json = {};
    try { body = JSON.parse(String(init.body ?? '{}')); } catch { /* the guard refuses it */ }
    const scope = turnScope.getStore();
    // The brief QANDEEL replied from, per turn (outside the repository): the baseline of same-conversation knowledge (A1-K1).
    // The unified path on an authored scenario: the understanding requests too, so a forgetting can be followed through every one of them.
    if (UNIFIED && body?.text?.format?.name) appendFileSync(join(OUT, 'analysis-requests.jsonl'), JSON.stringify({ at: new Date().toISOString(), name: body.text.format.name, model: body.model, reasoning: body.reasoning ?? null, input: body.input }) + '\n');
    if (scope && !url.endsWith('/v1/embeddings') && !body?.text?.format?.name) appendFileSync(join(OUT, 'briefs.jsonl'), JSON.stringify({ at: new Date().toISOString(), conversation: scope.conversation, turn: scope.turn, ...briefOf(body) }) + '\n');
    const role = url.endsWith('/v1/embeddings') ? (embeddingPurposeOf(init) === 'stewardship-topic-v1' ? 'STEWARDSHIP_TOPIC_EMBEDDING' : scope ? 'QUERY_EMBEDDING' : 'INDEX_EMBEDDING') : (body?.text?.format?.name ? String(body.text.format.name).toUpperCase() : 'LUNA_REPLY');
    const doubtfulShown = (String(init.body ?? '').match(/hearingDoubtful\\*"\s*:\s*true/gu) ?? []).length;
    if (doubtfulShown > 0) shownDoubtful[role] = (shownDoubtful[role] ?? 0) + doubtfulShown;
    if (spentUsd() >= CEILING_USD) {
      calls.push({ n: null, role, conversation: scope?.conversation ?? null, turn: scope?.turn ?? null, at: Date.now(), bytes: 0, refusedByCeiling: true });
      log(`CEILING: run spend USD ${spentUsd().toFixed(6)} >= ${CEILING_USD}; ${role} refused`);
      throw new Error('ISR01_REPLAY_CEILING_REACHED');
    }
    const before = guard.spend().attempts.length;
    const pending = below(input, init);
    const attempt = guard.spend().attempts[before];
    const formation = formationOf(body);
    calls.push({ n: attempt?.n ?? null, role, conversation: scope?.conversation ?? null, turn: scope?.turn ?? null, at: Date.now(), bytes: Buffer.byteLength(String(init.body ?? ''), 'utf8'), ...(formation ? { formation } : {}) });
    // Content-free: which topic correction the reading proposed, and which of its fields it filled.
    if (UNIFIED && role === 'INTERPRETATION') void Promise.resolve(pending).then((r: Json) => r.clone().json()).then((r: Json) => {
      const text = r.output_text ?? (r.output ?? []).flatMap((o: Json) => o.content ?? []).map((c: Json) => c.text ?? '').join('');
      const { topicCorrection: c, correctionAnswer: a } = JSON.parse(text);
      if (c || a) appendFileSync(join(OUT, 'topic-corrections.jsonl'), JSON.stringify({ turn: scope?.turn ?? null, at: new Date().toISOString(),
        correction: c ? { kind: c.kind, certainty: c.certainty, topic: c.topic !== null, otherTopic: c.otherTopic !== null, same: c.topic === c.otherTopic, units: (c.units ?? []).length, basis: (c.basis ?? []).length, name: c.name !== null } : null,
        answer: a?.answer ?? null }) + '\n');
    }).catch(() => undefined);
    return pending;
  }) as typeof fetch;
}
function persistCalls(): Json[] {
  const attempts = new Map(guard.spend().attempts.map((a) => [a.n, a]));
  const rows = calls.map((c) => { const a = c.n === null ? undefined : attempts.get(c.n); return { ...c, usd: a ? (a.actualUsd ?? a.reservationUsd) : null, settled: a?.settled ?? false, usage: a?.usage ?? null, httpStatus: a?.httpStatus ?? null, ms: a?.totalMs ?? null }; });
  writeFileSync(join(OUT, 'calls.json'), JSON.stringify(rows, null, 1));
  return rows;
}

// ------------------------------------------------------------------------------------------------ the composition
// ISR-01 Stage 3: what the application's OWN stewardship worker did. A run that finds no signal writes nothing to the
// ledger, so without this record a replay could not tell "stewardship ran and had nothing to do" from "it never ran". The
// harness attaches an observer to the worker that ConsolidationWorkerHost composed (the dependency the worker already
// declares, `observe`) and records each run content-free: ids, outcome, counts and reason codes. Nothing is called from here:
// the worker drains its own queue on its own timer; the harness only waits for it to be idle.
const stewardshipRuns: Json[] = [];
let stewardshipWorker: Json = null;
const STEWARDSHIP_IDLE_CEILING_MS = 180_000;
const stewardshipRecord = (r: Json): Json => ({ episodeId: r.episodeId ?? null, ran: r.ran, signals: r.signals ?? 0, asked: r.asked ?? 0,
  acts: (r.acts ?? []).map((a: Json) => ({ kind: a.kind ?? null, outcome: a.outcome ?? null, reasonCode: a.reasonCode ?? null })), refused: r.refused ?? [],
  at: new Date().toISOString() });
// ISR-01 Stage 3 (contract §3.4 / §7 amendment 6, the creation-time duplicate guard, prompt v6): what each interpretation
// was shown as possibly the same subject and what became of an establishment beside it. The harness wraps the composed
// runtime's own interpret() (its answer is returned untouched) and records each item content-free: counts and closed codes.
const GUARD_REFUSALS = ['SUBJECT_DIFFERENCE_NOT_SHOWN', 'SUBJECT_DIFFERENCE_UNGROUNDED'];
const guardItems: Json[] = [];
const guardRecord = (item: Json): Json => {
  const marked = (item.request.topics as Json[]).filter((topic) => topic.possiblySame === true);
  const markedIds = new Set(marked.map((topic) => topic.threadId));
  const v = item.validated;
  const refusals = (v.rejections as Json[]).filter((r) => GUARD_REFUSALS.includes(r.code)).map((r) => r.code);
  return {
    promptVersion: item.binding?.promptVersion ?? null, schemaVersion: item.request.schemaVersion, reasked: item.reasked === true,
    topicsShown: item.request.topics.length, marked: marked.length, markedInConversation: marked.filter((topic) => topic.inThisConversation).length,
    established: (v.subjects as Json[]).filter((subject) => subject.establish).length, refusals,
    // the answer's own attachment to a marked topic: units read on it directly, and subjects said to be it
    unitsOnMarked: (v.units as Json[]).filter((u) => u.subject.kind === 'TOPIC' && markedIds.has(u.subject.threadId)).length,
    sameAsMarked: (v.subjects as Json[]).filter((subject) => subject.sameAsThreadId !== null && markedIds.has(subject.sameAsThreadId)).length,
  };
};
function observeGuard(runtime: Json): void {
  if (runtime === null || runtime === undefined || typeof runtime.interpret !== 'function') return;
  const original = runtime.interpret.bind(runtime);
  runtime.interpret = async (input: Json) => {
    const item = await original(input);
    try { guardItems.push(guardRecord(item)); } catch { guardItems.push({ unreadable: true }); }
    return item;
  };
}
const guardSummary = (): Json => {
  const withMarked = guardItems.filter((x) => x.marked > 0);
  const count = (xs: Json[], f: (x: Json) => number) => xs.reduce((n, x) => n + (f(x) ?? 0), 0);
  return {
    items: guardItems.length, itemsWithMarked: withMarked.length, marked: count(guardItems, (x) => x.marked),
    markedInConversation: count(guardItems, (x) => x.markedInConversation),
    establishedBesideMarked: count(withMarked, (x) => x.established), establishedNothingMarked: count(guardItems.filter((x) => !(x.marked > 0)), (x) => x.established),
    refused: Object.fromEntries(GUARD_REFUSALS.map((code) => [code, count(guardItems, (x) => (x.refusals ?? []).filter((r: string) => r === code).length)])),
    unitsOnMarked: count(guardItems, (x) => x.unitsOnMarked), sameAsMarked: count(guardItems, (x) => x.sameAsMarked),
    promptVersions: [...new Set(guardItems.map((x) => x.promptVersion))], schemaVersions: [...new Set(guardItems.map((x) => x.schemaVersion))],
    unreadable: guardItems.filter((x) => x.unreadable).length, rows: guardItems,
  };
};

/** Waits until the application's stewardship worker holds nothing queued and is not draining (bounded; recorded, never hidden). */
async function stewardshipIdle(label: string): Promise<Json> {
  if (stewardshipWorker === null) return null;
  const t0 = Date.now();
  const before = stewardshipRuns.length;
  const busy = () => stewardshipWorker.queued > 0 || stewardshipWorker.draining !== null;
  while (busy() && Date.now() - t0 < STEWARDSHIP_IDLE_CEILING_MS) await new Promise((r) => setTimeout(r, 500));
  const idle = !busy();
  if (!idle) log(`${label}: the stewardship worker was still busy after ${STEWARDSHIP_IDLE_CEILING_MS} ms`);
  return { waitedMs: Date.now() - t0, idle, runs: stewardshipRuns.slice(before) };
}

async function compose(): Promise<{ app: Json; emu: PostgrestEmulator; conversations: Json; notes: Json; captureComposed: boolean; interpretation: Json }> {
  installProviderTagger();
  if (guard.mode === 'simulated') {
    const { registerAcceptanceSimulatedBuilders } = await import('../ctkl-01/acceptance/simulated-builders');
    log(`simulated mode: stand-in answers for ${registerAcceptanceSimulatedBuilders().join(', ')}`);
    if (STAGE2_FIXTURES) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const names: string[] = require(resolve(STAGE2_FIXTURES)).register((globalThis as Json).__CTKL01_SIMULATED_BUILDERS__);
      log(`simulated mode: controlled fixtures for ${names.join(', ')}`);
    }
  } else if (STAGE2_FIXTURES) throw new Error('NOT RUN: ISR_STAGE2_FIXTURES is for simulated mode only');
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, { passThrough: true, prefixes: ['isr_'], poolMax: 24, observe: observeKnowledgeRead });
  emu.install();
  const { Test } = await import('@nestjs/testing');
  const { AppModule } = await import('../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../apps/api/src/runtime-events/redis-streams.transport');
  const { RedisPostResponseConsumer } = await import('../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { ConversationService } = await import('../../apps/api/src/conversation/conversation.service');
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `replay-${process.pid}-${randomUUID().slice(0, 8)}`);
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RedisStreamsTransport).useValue(stream)
    .overrideProvider(RedisPostResponseConsumer).useValue(stream);
  // topic-only: the capture service is NOT composed. The dispatcher's own @Optional branch then answers DONE for the capture
  // stage (no claim, no provider request), exactly as it does when CONSOLIDATION's present writer is stopped.
  const { PersonalUnderstandingCaptureService } = await import('../../apps/api/src/personal-understanding/personal-understanding-capture.service');
  if (PROFILE === 'topic-only') builder = builder.overrideProvider(PersonalUnderstandingCaptureService).useValue(null);
  if (CALL_CARRIER === 'live') builder = await (await import('./stage4/isr-stage4-call')).overrideCallProviders(builder);
  const ref = await builder.compile();
  const app = ref.createNestApplication({ logger: ['error', 'warn'] });
  await app.init();
  const { VoiceNotesService } = await import('../../apps/api/src/voice-media/voice-notes.service');
  const { PostResponseIntelligenceDispatcherService } = await import('../../apps/api/src/post-response-intelligence/post-response-intelligence-dispatcher.service');
  const { InterpretationRuntime } = await import('../../apps/api/src/interpretation/interpretation-runtime');
  // What the composition REALLY holds (read from the dispatcher the application built, not from the profile's name).
  const dispatcher: Json = app.get(PostResponseIntelligenceDispatcherService, { strict: false });
  const captureComposed = dispatcher.understanding !== undefined && dispatcher.understanding !== null;
  if (captureComposed !== (PROFILE !== 'topic-only')) throw new Error(`NOT RUN: the capture service is ${captureComposed ? '' : 'not '}composed under profile ${PROFILE}`);
  if (STEWARDSHIP === 'active') {
    const { ConsolidationWorkerHost } = await import('../../apps/api/src/live-analysis/consolidation-worker.host');
    stewardshipWorker = (app.get(ConsolidationWorkerHost, { strict: false }) as Json)?.stewardship ?? null;
    if (stewardshipWorker === null || typeof stewardshipWorker.enqueue !== 'function') throw new Error('NOT RUN: STEWARDSHIP is ACTIVE but the application composed no stewardship worker');
    const deps: Json = stewardshipWorker.deps;
    const prior = deps.observe;
    deps.observe = (r: Json) => { stewardshipRuns.push(stewardshipRecord(r)); prior?.(r); };
  }
  const interpretation = app.get(InterpretationRuntime, { strict: false });
  if (STAGE2 === 'active') observeGuard(interpretation);
  return { app, emu, conversations: app.get(ConversationService), notes: app.get(VoiceNotesService), captureComposed, interpretation };
}

async function waitSettled(emu: PostgrestEmulator, user: string, label: string, ceilingMs = 900_000): Promise<number> {
  const t0 = Date.now();
  for (;;) {
    const open = await emu.owner(`SELECT o.subject_turn_id FROM public.runtime_event_outbox o
      LEFT JOIN public.post_response_intelligence_executions x ON x.source_turn_id = o.subject_turn_id
      WHERE o.event_type = 'ConversationTurnCompleted' AND o.subject_user_id = $1 AND (x.id IS NULL OR x.state = 'RUNNING')`, [user]);
    const queued = await emu.owner(`SELECT count(*)::int AS n FROM voice_private.call_analysis_queue q WHERE q.user_id = $1 AND q.queue_state IN ('PENDING', 'CLAIMED', 'RETRY_WAIT')`, [user]);
    // Stage 2: the consolidation work the analysis enqueued is part of what the turn costs and understands.
    const consolidating = STAGE2 === 'active'
      ? await emu.owner(`SELECT count(*)::int AS n FROM cognition_private.consolidation_work w WHERE w.user_id = $1 AND w.state IN ('PENDING', 'CLAIMED')${UNIFIED ? " AND w.scope_kind = 'RECONCILIATION'" : ''}`, [user]) : [{ n: 0 }];
    // PARKED (deferred with a next attempt) is counted in understanding.json, not waited for here.
    if (open.length === 0 && Number(queued[0]?.n ?? 0) === 0 && Number(consolidating[0]?.n ?? 0) === 0) return Date.now() - t0;
    if (Date.now() - t0 > ceilingMs) throw new Error(`${label}: analysis not terminal after ${ceilingMs} ms`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

// ------------------------------------------------------------------------------------------------ spoken turns
// A VOICE MESSAGE enters the product at the RECOGNITION BOUNDARY: what the recogniser heard (words with their confidences,
// from the case's fixture) becomes a READY note exactly as the transcription worker would have left it: the band and the
// uncertain tokens are computed by the PRODUCTION classifier (classifyVoiceNote). Then the PRODUCTION commit
// (VoiceNotesService.commitTurn: server_commit_voice_note_turn_v1, the voice source with its band, the unchanged
// Orchestrator with modality VOICE_NOTE and the semantic establishment) runs. Not exercised, because they are not cognition:
// the upload, the storage of the audio and the provider job.
//
// A turn inside a CALL (P-6, Product Owner 2026-12-18: "Preserve genuine word-confidence evidence in the evaluation harness.
// Do not fabricate confidence values or introduce case-specific corrections."). The live call path (the connection, the
// realtime recogniser, the call's reply and its analysis worker) is NOT replayed here, and a WRITTEN turn can carry no
// hearing: the product records a hearing map only for a turn that has a voice source (0239
// server_record_heard_word_map_v1: a Voice Note recording, or a committed LIVE_CALL_SPEECH turn), and summarises hearing
// only for units whose modality is heard speech. So, under ISR_STAGE2=active, a call turn whose case file carries its own
// recogniser words enters at the SAME recognition boundary as a voice message: its words and THEIR confidences (the case's
// values, unchanged; none is invented, defaulted or corrected) become a READY note, the PRODUCTION builder builds the
// hearing map, the PRODUCTION server function records it and the PRODUCTION commit runs. Which units are doubtful is then
// decided by the product alone (UNIT_HEARING_V1: 0239 / 0272 / 0275) - this file holds no threshold and no rule of its own.
// It is recorded as what it is (modalityApproximation CALL_TURN_AS_VOICE_MESSAGE_WITH_RECOGNISER_CONFIDENCE): the units are
// VOICE_NOTE units and the reply is a voice message's, never presented as a call. A call turn with no usable words of its
// own, or a LEGACY replay (baseline B-0 stays what it ran; nothing reads hearing there), is replayed as a written turn as
// before (CALL_TURN_AS_WRITTEN, with the reason code) and carries no confidence at all.
export const CALL_AS_WRITTEN = 'CALL_TURN_AS_WRITTEN';
export const CALL_AS_HEARD = 'CALL_TURN_AS_VOICE_MESSAGE_WITH_RECOGNISER_CONFIDENCE';
export const CALL_AS_HEARD_NO_MAP = 'CALL_TURN_AS_VOICE_MESSAGE_HEARING_MAP_NOT_RECORDED';
/** The case's recogniser words as the product's RecognizedWord. Only the word clock is the harness's (a case has no audio). */
function recognisedWords(turn: ReplayTurn): { words: Json[]; clock: number } {
  let clock = 0;
  const words = (turn.asr?.words ?? []).map((x) => {
    const startMs = x.startMs ?? clock; const endMs = x.endMs ?? startMs + 120 + 70 * [...x.w].length; clock = endMs + 80;
    return { text: x.w, confidence: x.c, startMs, endMs };
  });
  return { words, clock };
}
/**
 * Whether a call turn can be delivered with its own word confidences: every reason is about the turn's SHAPE (never a case
 * id, a word or a value judged here), and the two product functions answer for the rest (the classifier and the map builder).
 */
async function callDeliveryOf(turn: ReplayTurn): Promise<{ heard: true } | { heard: false; reason: string }> {
  if (STAGE2 !== 'active') return { heard: false, reason: 'LEGACY_ARCHITECTURE' };
  const given = turn.asr?.words;
  if (!Array.isArray(given) || given.length === 0) return { heard: false, reason: 'NO_RECOGNISER_WORDS' };
  if (given.some((x) => typeof x?.w !== 'string' || x.w.trim() === '')) return { heard: false, reason: 'RECOGNISER_WORDS_UNREADABLE' };
  if (given.some((x) => typeof x.c !== 'number' || !(x.c >= 0 && x.c <= 1))) return { heard: false, reason: 'WORD_WITHOUT_CONFIDENCE' };
  const { classifyVoiceNote } = await import('../../apps/api/src/voice/asr-confidence/asr-confidence');
  const { buildHeardWordMap } = await import('../../apps/api/src/voice/asr-confidence/heard-word-map');
  const { DEFAULT_ASR_BAND_THRESHOLDS } = await import('../../apps/api/src/voice/asr-confidence/asr-confidence');
  const { words } = recognisedWords(turn);
  const classified = classifyVoiceNote(words) as Json;
  if (classified.kind !== 'TRANSCRIBED') return { heard: false, reason: `CLASSIFIER_${classified.kind}` };
  if (classified.text !== turn.text) return { heard: false, reason: 'WORDS_ARE_NOT_THE_TURN_TEXT' };
  const built = buildHeardWordMap(classified.text, [{ text: classified.text, words }], DEFAULT_ASR_BAND_THRESHOLDS.high) as Json;
  return built.kind === 'MAP' ? { heard: true } : { heard: false, reason: `NO_MAP_${built.reason}` };
}
async function enableVoiceNotes(emu: PostgrestEmulator, user: string): Promise<void> {
  await emu.owner(`UPDATE voice_private.voice_launch_capability_states SET feature_flag_state = 'ENABLED', launch_requirements_state = 'WAIVED_BY_AUTHORIZED_GOVERNANCE'
    WHERE capability_scope = 'PERSONAL_VOICE_NOTE'`);
  await emu.owner(`INSERT INTO voice_private.recording_consents (id, user_id, purpose, consent_version, grant_command_id, granted_at)
    SELECT gen_random_uuid(), $1, 'VOICE_RECORDING', t.version, gen_random_uuid(), clock_timestamp() FROM voice_private.consent_texts t
     WHERE t.purpose = 'VOICE_RECORDING' AND t.is_current`, [user]);
}
async function injectVoiceNote(emu: PostgrestEmulator, user: string, sessionId: string, turn: ReplayTurn): Promise<{ recordingId: string; band: string; uncertain: number; durationMs: number; heardMap?: string }> {
  const { classifyVoiceNote } = await import('../../apps/api/src/voice/asr-confidence/asr-confidence');
  // eslint-disable-next-line prefer-const
  let { words, clock } = recognisedWords(turn);
  const recorded = turn.asr?.recorded;
  const classified = (recorded ? { kind: 'TRANSCRIBED', text: turn.text, band: recorded.band, uncertainTokens: recorded.uncertainTokens } : classifyVoiceNote(words)) as Json;
  if (recorded) clock = recorded.durationMs;
  if (classified.kind !== 'TRANSCRIBED') throw new Error(`spoken turn ${turn.id}: the production classifier answered ${classified.kind}`);
  const recordingId = randomUUID(); const durationMs = clock;
  await emu.owner(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, recording_state, accepted_at, retention_expires_at, created_at)
    VALUES ($1, $2, $3, 'VOICE_NOTE', gen_random_uuid(), 'STORED', now(), now() + interval '30 days', now())`, [recordingId, user, sessionId]);
  await emu.owner(`INSERT INTO voice_private.note_transcriptions (recording_id, user_id, session_id, state, duration_ms, transcript_text, transcript_sha256, asr_confidence_band, uncertain_tokens, created_at, updated_at)
    VALUES ($1, $2, $3, 'READY', $4, $5, encode(sha256(convert_to($5, 'UTF8')), 'hex'), $6, $7::text[], clock_timestamp(), clock_timestamp())`,
    [recordingId, user, sessionId, durationMs, classified.text, classified.band, classified.uncertainTokens]);
  // Stage 2 (9.2): the transcript's hearing map, built by the PRODUCTION builder and recorded through the PRODUCTION server
  // function exactly as the transcription worker does once the transcript is durable (bookkeeping: no map, or a refusal,
  // leaves the note as it is). Only under ISR_STAGE2, so a LEGACY replay stays what baseline B-0 ran; a fixture that
  // recorded the band alone (no words) has no map, and its units then carry no per-unit hearing.
  let heardMap: string | null = null;
  if (STAGE2 === 'active' && !recorded && words.length > 0) {
    const { buildHeardWordMap } = await import('../../apps/api/src/voice/asr-confidence/heard-word-map');
    const { DEFAULT_ASR_BAND_THRESHOLDS } = await import('../../apps/api/src/voice/asr-confidence/asr-confidence');
    const built = buildHeardWordMap(classified.text, [{ text: classified.text, words }], DEFAULT_ASR_BAND_THRESHOLDS.high) as Json;
    heardMap = built.kind === 'MAP'
      ? await emu.asService("SELECT outcome FROM public.server_record_heard_word_map_v1($1, 'VOICE_NOTE', $2, $3::jsonb)", [user, recordingId, JSON.stringify(built.map)]).then((r: Json) => String(r[0]?.outcome ?? 'NO_ANSWER'), () => 'REFUSED')
      : `NO_MAP_${built.reason}`;
  }
  return { recordingId, band: classified.band, uncertain: classified.uncertainTokens.length, durationMs, ...(heardMap ? { heardMap } : {}) };
}

// ------------------------------------------------------------------------------------------------ Stage 2 (ACTIVE)
/** The person under the new architecture: consent on a synthetic text, then the three responsibilities set ACTIVE by the operator. */
async function activateStage2(emu: PostgrestEmulator, user: string): Promise<void> {
  // The standard configuration: the approved text itself, through its own governed installer (a loopback isr_ database only).
  if (STANDARD) execFileSync(process.execPath, [join(REPO, 'database', 'install-cognitive-consent-text.mjs'), '--database-url', `postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, '--confirm', STANDARD_LIB.CONSENT], { stdio: 'pipe' });
  else await emu.owner("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي', 'synthetic consent text')", [STAGE2_CONSENT_TEXT]).catch(() => undefined);
  await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, STANDARD ? STANDARD_LIB.CONSENT : STAGE2_CONSENT_TEXT]);
  for (const responsibility of ['INTERPRETATION', 'CONSOLIDATION', 'RECONCILIATION', ...(STEWARDSHIP === 'active' ? ['STEWARDSHIP'] : [])]) {
    await emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, 'ACTIVE', 'ISR_STAGE2_HARNESS')", [user, responsibility]);
  }
  // topic-only: the present Reading writer is stopped by the application's own stop (0258), before any of its providers.
  if (PROFILE === 'topic-only') await emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, 'READING_FORMATION', 'HELD', 'ISR_TOPIC_ONLY_PROFILE')", [user]);
  const modes = await emu.owner("SELECT responsibility, mode FROM cognition_private.activation_modes WHERE user_id = $1 AND mode <> 'LEGACY' ORDER BY responsibility", [user]);
  const want = JSON.stringify(Object.entries(PROFILE_LIB.expectedModes({ architecture: 'STAGE2_ACTIVE', profile: PROFILE, ...(STEWARDSHIP === 'active' ? { stewardship: 'ACTIVE' } : {}) })).sort());
  if (JSON.stringify(modes.map((m: Json) => [m.responsibility, m.mode]).sort()) !== want) throw new Error('NOT RUN: the person could not be set to the responsibility modes of this architecture and profile');
}
/** Stage 4: consent (when Stage 2 has not granted it), then READING_FORMATION and PICTURE set ACTIVE by the operator. */
async function activateStage4(emu: PostgrestEmulator, user: string): Promise<void> {
  if (STAGE2 !== 'active') {
    await emu.owner("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي', 'synthetic consent text')", [STAGE2_CONSENT_TEXT]).catch(() => undefined);
    await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, STAGE2_CONSENT_TEXT]);
  }
  for (const responsibility of ['READING_FORMATION', 'PICTURE']) await emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, 'ACTIVE', 'ISR_STAGE4_HARNESS')", [user, responsibility]);
  const [held] = await emu.owner("SELECT cognition_private.formation_active_v1($1) AS formation, cognition_private.organization_active_v1($1) AS organization", [user]);
  if (held.formation !== true || held.organization !== true) throw new Error('NOT RUN: the person could not be set ACTIVE for knowledge formation and organization');
}
/**
 * Stage 4: waits for the product's own episode pass over this conversation. The quiet period on the real clock, then the
 * worker's own ask. A conversation with no new Memory left (none formed, or already read
 * while it was going on, 0291) is never offered (the product's rule): recorded.
 */
async function awaitFormationEpisode(emu: PostgrestEmulator, user: string, sessionId: string, conversation: string): Promise<Json> {
  const t0 = Date.now();
  const quietMs = Number(process.env.ISR_FORMATION_EPISODE_QUIET_MS ?? 300_000);
  const [last] = await emu.owner(`SELECT e.id, f.completed_at, greatest(0, ceil(extract(epoch FROM (f.completed_at + $3 * interval '1 millisecond' - clock_timestamp())) * 1000))::int AS wait_ms,
      cardinality(cognition_private.formation_stretch_memories_v1($1, $2, f.completed_at))::int AS formed
    FROM public.post_response_intelligence_executions e JOIN public.post_response_intelligence_effects f
      ON f.execution_id = e.id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'COMPLETED'
   WHERE e.user_id = $1 AND e.session_id = $2 ORDER BY f.completed_at DESC, e.id LIMIT 1`, [user, sessionId, quietMs]);
  if (!last) return { conversation, note: 'NO_COMPLETED_CAPTURE', waitedMs: 0 };
  if (Number(last.formed) < 1) return { conversation, note: 'NO_NEW_MEMORY', formed: Number(last.formed), waitedMs: 0 };
  log(`${conversation}: waiting the quiet period (${Number(last.wait_ms)} ms), then the product's own episode pass`);
  await new Promise((r) => setTimeout(r, Number(last.wait_ms)));
  const dueAt = Date.now();
  let row: Json = null;
  while (Date.now() - dueAt < STAGE4_EPISODE_CEILING_MS) {
    [row] = await emu.owner('SELECT state, attempt FROM cognition_private.formation_episodes WHERE session_id = $1 AND through_execution_id = $2', [sessionId, last.id]);
    if (row && row.state !== 'CLAIMED') break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const passed = row?.state === 'DONE';
  if (!passed) log(`${conversation}: the episode pass did not finish within ${STAGE4_EPISODE_CEILING_MS} ms (${row?.state ?? 'never claimed'})`);
  return { conversation, formed: Number(last.formed), waitedMs: Date.now() - t0, passMs: Date.now() - dueAt, state: row?.state ?? 'NOT_CLAIMED', attempt: row?.attempt ?? null, passed };
}
/** Stage 5, Steps 2-3: waits until the application's own Reflect has learned everything this conversation said. */
async function awaitReflection(emu: PostgrestEmulator, user: string, sessionId: string, conversation: string): Promise<Json> {
  const t0 = Date.now();
  // The standard configuration waits the product's five minutes, and then for the topic changes it kept for later: a scenario's
  // days must not pass over a change still waiting (it would be judged days later than the product would judge it).
  const ceilingMs = STANDARD ? 1_500_000 : STAGE4_EPISODE_CEILING_MS;
  let left = -1; let shifts = 0;
  const pass = async (seconds: number) => { shifts += 1; await emu.owner(STAGE4_CLOCK.ageStatement(user, seconds, 'seconds')); };
  if (QUIET_CLOCK === 'controlled') {
    // Never under a reflection already running: its lease would seem to have run out.
    for (;;) {
      const [now] = await emu.owner(`SELECT count(*)::int AS n FROM cognition_private.reflections r WHERE r.user_id = $1 AND r.state = 'CLAIMED'`, [user]);
      if (Number(now.n) === 0 || Date.now() - t0 > 300_000) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    await pass(301);
  }
  while (Date.now() - t0 < ceilingMs) {
    const [row] = await emu.owner(`SELECT (SELECT count(*) FROM cognition_private.unlearned_turns_v1($1, $2))::int AS n,
      (SELECT count(*) FROM cognition_private.reflections r WHERE r.user_id = $1 AND (r.state = 'CLAIMED' OR (r.topics IS NOT NULL AND ($3 OR r.lease_until < clock_timestamp()))))::int AS busy`, [user, sessionId, STANDARD]);
    left = Number(row.n);
    if (left === 0 && Number(row.busy) === 0) break;
    if (QUIET_CLOCK === 'controlled' && left === 0 && shifts < 6) {
      const [held] = await emu.owner(`SELECT count(*) FILTER (WHERE r.state = 'CLAIMED')::int AS claimed, count(*) FILTER (WHERE r.topics IS NOT NULL AND r.lease_until > clock_timestamp() + interval '4 minutes')::int AS later
        FROM cognition_private.reflections r WHERE r.user_id = $1`, [user]);
      if (Number(held.claimed) === 0 && Number(held.later) > 0) await pass(601);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  const [done] = await emu.owner(`SELECT count(*)::int AS n, coalesce(sum(cardinality(turn_ids)), 0)::int AS turns FROM cognition_private.reflections WHERE user_id = $1 AND session_id = $2 AND state = 'DONE'`, [user, sessionId]);
  if (left !== 0) log(`${conversation}: ${left} message(s) were not reflected on within ${ceilingMs} ms`);
  return { conversation, unified: true, reflections: done.n, turns: done.turns, unlearned: left, clockShifts: shifts, waitedMs: Date.now() - t0, passed: left === 0 };
}
/**
 * What the new architecture recorded, for the scorer and the report. Content stays OUTSIDE the repository (ISR_OUT), as
 * the rest of understanding.json. The scorer reads `unitResults[].thread_id` and `threads[].name_text`: under ACTIVE they
 * are the CURRENT understanding (the ledger's projection - a re-attribution, a detachment and a rename included), and what
 * the commit itself wrote is kept beside them (`committed_thread_id`, `committed_name_text`).
 */
async function stage2Understanding(emu: PostgrestEmulator, user: string, base: Json): Promise<Json> {
  const q = (sql: string) => emu.owner(sql, [user]).catch((e: Json) => [{ error: String(e?.message ?? e).split('\n')[0] }]);
  const topics = await q('SELECT thread_id, name_text, gist, head_revision_id FROM cognition_private.consolidation_topics_v1($1)');
  const unitIds = (base.units as Json[]).map((u) => u.id);
  const current: Json = unitIds.length === 0 ? [] : await emu.owner('SELECT cognition_private.consolidation_units_v1($1, $2::uuid[]) AS units', [user, unitIds]).then((r: Json) => r[0]?.units ?? [], () => null);
  if (Array.isArray(current) && !topics[0]?.error) {
    const threadOf = new Map(current.map((u: Json) => [u.cuId, u.threadId ?? null]));
    const nameOf = new Map((topics as Json[]).map((t) => [t.thread_id, t.name_text]));
    for (const r of base.unitResults as Json[]) if (threadOf.has(r.cu_id)) { r.committed_thread_id = r.thread_id; r.thread_id = threadOf.get(r.cu_id); }
    for (const t of base.threads as Json[]) if (nameOf.has(t.id)) { t.committed_name_text = t.name_text; t.name_text = nameOf.get(t.id) ?? t.name_text; }
  }
  return {
    modes: await q('SELECT responsibility, mode FROM cognition_private.activation_modes WHERE user_id = $1 ORDER BY responsibility'),
    currentTopics: topics, currentAttributionRead: Array.isArray(current),
    decisions: await q('SELECT responsibility, mode, decision_kind, outcome, reason_code, count(*)::int AS n FROM cognition_private.decision_records WHERE user_id = $1 GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 3, 5'),
    evidenceItems: await q('SELECT responsibility, item_kind, count(*)::int AS n FROM cognition_private.evidence_items WHERE user_id = $1 GROUP BY 1, 2 ORDER BY 1, 2'),
    statements: await q('SELECT count(*)::int AS n FROM cognition_private.evidence_statements WHERE user_id = $1'),
    revisions: await q('SELECT revision_kind, author, count(*)::int AS n FROM cognition_private.understanding_revisions WHERE user_id = $1 GROUP BY 1, 2 ORDER BY 1, 2'),
    consolidationWork: await q('SELECT scope_kind, trigger, state, cognitive_outcome, attempts, count(*)::int AS n FROM cognition_private.consolidation_work WHERE user_id = $1 GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 2, 3'),
    reconciliationItems: await q('SELECT state, reason_code, count(*)::int AS n FROM cognition_private.reconciliation_items WHERE user_id = $1 GROUP BY 1, 2 ORDER BY 1'),
  };
}

/** Waits for the application's own consolidation worker to take every work row in the database (counts and codes only). */
async function drainConsolidation(emu: PostgrestEmulator, ceilingMs = 300_000): Promise<Json> {
  const states = () => emu.owner('SELECT scope_kind, state, cognitive_outcome, attempts, count(*)::int AS n FROM cognition_private.consolidation_work GROUP BY 1, 2, 3, 4 ORDER BY 1, 2, 3');
  const open = async () => Number((await emu.owner("SELECT count(*)::int AS n FROM cognition_private.consolidation_work WHERE state IN ('PENDING', 'CLAIMED')"))[0].n);
  const before = await states();
  const t0 = Date.now();
  while (await open() > 0) {
    if (Date.now() - t0 > ceilingMs) throw new Error(`drain: consolidation work still open after ${ceilingMs} ms`);
    await new Promise((r) => setTimeout(r, 500));
  }
  const drainedMs = Date.now() - t0;
  const atDrain = await states();
  // Two more scans of the worker (5 s each): nothing it settled is offered to it again.
  await new Promise((r) => setTimeout(r, 11_000));
  const after = await states();
  log(`drain: every consolidation work row taken in ${drainedMs} ms; unchanged two scans later: ${JSON.stringify(after) === JSON.stringify(atDrain)}`);
  return { before, drainedMs, atDrain, after, stableAfterTwoScans: JSON.stringify(after) === JSON.stringify(atDrain) && await open() === 0 };
}

// ------------------------------------------------------------------------------------------------ the episode boundary
/** The silence this run waits (the application's own tunable; set through its operator act when the launcher names a value). */
async function episodeSilence(emu: PostgrestEmulator): Promise<{ silenceMs: number; reason: string }> {
  if (EPISODE_SILENCE_MS !== null) await emu.owner("SELECT * FROM cognition_private.operator_set_episode_silence_v1($1, 'ISR_HARNESS_EPISODE_CLOSE')", [EPISODE_SILENCE_MS]);
  const [row] = await emu.owner('SELECT silence_ms, reason FROM cognition_private.episode_policy WHERE singleton');
  return { silenceMs: Number(row.silence_ms), reason: String(row.reason) };
}
/** How long the runner waits, past the boundary, for the product's own scan to offer the episode (its ask interval is 30 s, its scan 5 s). */
const EPISODE_OFFER_CEILING_MS = 120_000;
/**
 * After a conversation's last turn has settled: wait until its last activity + the silence is behind the DATABASE clock,
 * then wait for the PRODUCT to offer its closed episodes (the consolidation worker's scan; nothing is called or written
 * from here) and for the worker to take them. Counts only. `episodes` > 1 means the replay itself was slower than the
 * silence between two of the person's messages and the rule split the conversation (recorded, never hidden).
 * `offeredByProduct` false = the product's scan did not offer every closed episode within the ceiling (recorded; the
 * preflight's EPISODE_BOUNDARY_CROSSED then fails on the missing work).
 */
async function closeEpisodes(c: { emu: PostgrestEmulator }, user: string, sessionId: string, conversation: string, silenceMs: number): Promise<Json> {
  const t0 = Date.now();
  const [{ wait_ms }] = await c.emu.owner(`SELECT greatest(0, ceil(extract(epoch FROM (max(t.created_at) + $3 * interval '1 millisecond' - clock_timestamp())) * 1000))::int AS wait_ms
    FROM public.conversation_turns t WHERE t.user_id = $1 AND t.session_id = $2`, [user, sessionId, silenceMs]);
  if (wait_ms === null) return { conversation, waitedMs: 0, episodes: 0, closedEpisodes: 0, episodeWork: 0, note: 'NO_TURN' };
  log(`${conversation}: waiting the silence (${Number(wait_ms)} ms) for the episode boundary, then the product's own offer`);
  await new Promise((r) => setTimeout(r, Number(wait_ms)));
  const boundaryAt = Date.now();
  // The product's scan derives the episodes (0240's reader) and enqueues each closed one that holds a message of the person.
  const counts = async () => {
    const [episodes] = await c.emu.owner(`SELECT count(*)::int AS n, (count(*) FILTER (WHERE e.boundary_at <= clock_timestamp() AND e.user_turn_count > 0))::int AS closed,
        (count(*) FILTER (WHERE e.boundary_at <= clock_timestamp() AND e.user_turn_count > 0 AND EXISTS (SELECT 1 FROM cognition_private.consolidation_work w
          WHERE w.user_id = e.user_id AND w.scope_kind = 'EPISODE' AND w.scope_id = e.first_turn_id AND w.last_turn_id = e.last_turn_id)))::int AS offered
      FROM cognition_private.conversation_episodes e WHERE e.user_id = $1 AND e.session_id = $2`, [user, sessionId]);
    return { n: Number(episodes.n), closed: Number(episodes.closed), offered: Number(episodes.offered) };
  };
  let seen = await counts();
  while (!(seen.closed > 0 && seen.offered === seen.closed) && Date.now() - boundaryAt < EPISODE_OFFER_CEILING_MS) {
    await new Promise((r) => setTimeout(r, 1000));
    seen = await counts();
  }
  const offerMs = Date.now() - boundaryAt;
  const offeredByProduct = seen.closed > 0 && seen.offered === seen.closed;
  if (!offeredByProduct) log(`${conversation}: the product's scan did not offer every closed episode within ${EPISODE_OFFER_CEILING_MS} ms`);
  const [work] = await c.emu.owner("SELECT count(*)::int AS n FROM cognition_private.consolidation_work w WHERE w.user_id = $1 AND w.session_id = $2 AND w.scope_kind = 'EPISODE'", [user, sessionId]);
  const settleMs = await waitSettled(c.emu, user, `${conversation}/episode`);
  return { conversation, waitedMs: Date.now() - t0 - settleMs, offerMs, offeredByProduct, settleMs, episodes: seen.n, closedEpisodes: seen.closed, episodeWork: Number(work.n) };
}

// ------------------------------------------------------------------------------------------------ what was understood
async function understanding(emu: PostgrestEmulator, user: string): Promise<Json> {
  const q = (sql: string) => emu.owner(sql, [user]);
  return {
    sessions: await q('SELECT id, created_at FROM public.conversation_sessions WHERE user_id = $1 ORDER BY created_at'),
    // The committed text is written here, OUTSIDE the repository, for the scorer (placement of each unit against the labels).
    units: await q(`SELECT id, session_id, session_position, source_turn_id, source_role, source_modality, ordinal_within_turn, char_length(committed_text) AS chars, committed_text
      FROM public.conversation_units WHERE user_id = $1 ORDER BY session_id, session_position`),
    // The present architecture's placement of every unit (ESTABLISH_NEW / ATTEND_EXISTING / REOPEN_EXISTING → a Thread; NO_THREAD_ACTION → none).
    unitResults: await q(`SELECT cu_id, outcome, thread_id, emerging_focus_id FROM public.conversation_thread_semantic_unit_results WHERE user_id = $1`).catch((e: Json) => [{ error: String(e?.message ?? e) }]),
    establishmentEvidence: await q(`SELECT e.thread_id, e.cu_id, e.evidence_role, u.source_role FROM public.conversation_thread_establishment_evidence e JOIN public.conversation_units u ON u.id = e.cu_id WHERE e.user_id = $1`).catch((e: Json) => [{ error: String(e?.message ?? e) }]),
    aliases: await q(`SELECT thread_id, alias FROM public.conversation_thread_aliases WHERE user_id = $1`).catch(() => []),
    threads: await q(`SELECT t.id, t.established_session_id, t.established_cu_id, t.established_sp, t.establishment_path, t.created_at, n.name_text, n.prompt_version
      FROM public.conversation_threads t LEFT JOIN public.conversation_thread_semantic_names n ON n.thread_id = t.id WHERE t.user_id = $1 ORDER BY t.created_at`),
    bindings: await q('SELECT emerging_focus_id, thread_id, session_id, bound_cu_id, bound_sp, binding_kind FROM public.conversation_thread_focus_bindings WHERE user_id = $1'),
    attention: await q(`SELECT e.* FROM public.conversation_emerging_focus_attention_events e JOIN public.conversation_emerging_focuses f ON f.id = e.emerging_focus_id
      JOIN public.conversation_sessions s ON s.id = f.session_id WHERE s.user_id = $1`).catch((e: Json) => [{ error: String(e?.message ?? e) }]),
    relations: await q('SELECT thread_id, related_thread_id, relation, created_at FROM public.conversation_thread_semantic_relations WHERE user_id = $1 ORDER BY created_at').catch((e: Json) => [{ error: String(e?.message ?? e) }]),
    // Kept for the baseline of later measures (grounding, ownership, Readings) so the baseline is not re-run for them.
    memories: await q('SELECT id, scope, type, content, source, confidence, status, created_at FROM public.memories WHERE user_id = $1 ORDER BY created_at'),
    readings: await q('SELECT id, statement, type, domain, origin, status, supporting_evidence_ids, created_at FROM public.hypotheses WHERE user_id = $1 ORDER BY created_at'),
    executions: await q('SELECT state, current_stage, count(*)::int AS n FROM public.post_response_intelligence_executions WHERE user_id = $1 GROUP BY 1, 2'),
    // Every responsibility mode the run database holds for the person (LEGACY runs included): what the preflight asserts.
    activationModes: await q('SELECT responsibility, mode FROM cognition_private.activation_modes WHERE user_id = $1 ORDER BY responsibility').catch(() => []),
    // P-6: the product's own hearing records (numbers and ids only): the maps it recorded, and its per-unit summary
    // (UNIT_HEARING_V1). A unit is hearing-doubtful by the product's own test (0272 / 0275: doubtful_count > 0).
    hearingMaps: await q('SELECT source_kind, count(*)::int AS n FROM cognition_private.heard_word_maps WHERE user_id = $1 GROUP BY 1 ORDER BY 1').catch((e: Json) => [{ error: String(e?.message ?? e).split('\n')[0] }]),
    unitHearing: await q(`SELECT h.unit_id, h.source_turn_id, h.source_modality, h.rule_version, h.word_count, h.scored_word_count, h.doubtful_count, h.high_impact_doubtful_count,
        h.doubtful_count > 0 AS hearing_doubtful FROM cognition_private.unit_hearing_confidences h JOIN public.conversation_units u ON u.id = h.unit_id
       WHERE h.user_id = $1 ORDER BY u.session_id, u.session_position`).catch((e: Json) => [{ error: String(e?.message ?? e).split('\n')[0] }]),
    diagnostics: await q('SELECT path, failure_class, count(*)::int AS n FROM voice_private.semantic_analysis_diagnostics WHERE user_id = $1 GROUP BY 1, 2').catch(() => []),
  };
}
async function productLedger(emu: PostgrestEmulator, user: string): Promise<Json> {
  return emu.owner(`SELECT c.feature_family AS role, c.call_state AS state, count(DISTINCT c.id)::int AS calls,
      sum(CASE WHEN u.usage_kind = 'INPUT_TOKEN' THEN u.quantity ELSE 0 END)::bigint AS input,
      sum(CASE WHEN u.usage_kind = 'CACHE_READ_INPUT_TOKEN' THEN u.quantity ELSE 0 END)::bigint AS cache_read,
      sum(CASE WHEN u.usage_kind = 'CACHE_WRITE_INPUT_TOKEN' THEN u.quantity ELSE 0 END)::bigint AS cache_write,
      sum(CASE WHEN u.usage_kind = 'OUTPUT_TOKEN' THEN u.quantity ELSE 0 END)::bigint AS output
    FROM public.ai_provider_calls c LEFT JOIN public.ai_provider_call_usage u ON u.provider_call_id = c.id
    WHERE c.user_id = $1 GROUP BY 1, 2 ORDER BY 1, 2`, [user]);
}

// ------------------------------------------------------------------------------------------------ the run
async function main(): Promise<void> {
  const self = await guard!.selfTest();
  if (!self.allBlocked) throw new Error('NOT RUN: the guard self-test let a forbidden destination through');
  const selfTestBlocked = guard!.run.blocked.length; // the self-test's own refusals are not the run's
  if (existsSync(join(OUT, 'started.json'))) throw new Error(`REFUSED: a run already started in ${OUT}; use a fresh output directory and database`);
  const c = await compose();
  const [{ n }] = await c.emu.owner('SELECT (SELECT count(*) FROM public.conversation_turns) + (SELECT count(*) FROM public.memories) AS n');
  if (DRAIN !== '' && guard!.mode !== 'simulated') throw new Error('NOT RUN: ISR_STAGE2_DRAIN is for simulated mode only');
  const CONTINUATION = theCase.continuation ?? null;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
  if (CONTINUATION !== null) {
    if (DRAIN !== '' || !UUID_RE.test(CONTINUATION.user ?? '') || Object.values(CONTINUATION.sessions ?? {}).some((s) => !UUID_RE.test(s))) throw new Error('NOT RUN: a continuation names one person and UUID sessions, without a drain');
    const [held] = await c.emu.owner(`SELECT (SELECT count(*) FROM auth.users) AS users, (SELECT count(*) FROM auth.users WHERE id = $1) AS person,
      (SELECT count(*) FROM public.conversation_sessions WHERE user_id = $1 AND id = ANY($2::uuid[])) AS sessions`, [CONTINUATION.user, Object.values(CONTINUATION.sessions)]);
    if (Number(n) === 0 || Number(held.users) !== 1 || Number(held.person) !== 1 || Number(held.sessions) !== Object.keys(CONTINUATION.sessions).length) throw new Error(`REFUSED: ${DB} is not a copy holding exactly the continued person and conversations`);
  } else if (Number(n) !== 0 && DRAIN === '') throw new Error(`REFUSED: ${DB} is not fresh`);
  const git = (a: string[]) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
  const clean = git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts']) === '';
  if (guard!.mode === 'paid' && !clean) throw new Error('REFUSED: uncommitted changes; a paid run must name a committed head');
  const caseSha256 = createHash('sha256').update(readFileSync(CASE_FILE)).digest('hex');
  writeFileSync(join(OUT, 'started.json'), JSON.stringify({ at: new Date().toISOString(), mode: guard!.mode, db: DB, head: git(['rev-parse', 'HEAD']), clean, caseId: theCase.id, caseSha256, ceilingUsd: CEILING_USD,
    ...(STAGE2 ? { stage2: STAGE2 } : {}), ...(STEWARDSHIP ? { stewardship: STEWARDSHIP } : {}), ...(STAGE4 ? { stage4: STAGE4 } : {}), profile: STAMP.profile, disabled: STAMP.disabled.map((d) => d.path), capUsd: guard!.capUsd,
    ...(EPISODE_CLOSE ? { episodeClose: EPISODE_CLOSE, episodeSilenceMs: EPISODE_SILENCE_MS } : {}), ...(CONTINUATION ? { continuation: true } : {}) }, null, 1));
  const user = CONTINUATION?.user ?? randomUUID();
  if (!CONTINUATION) await c.emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  if (STAGE2 === 'active' && DRAIN === '' && !CONTINUATION) { await activateStage2(c.emu, user); log('stage 2: INTERPRETATION + CONSOLIDATION + RECONCILIATION ACTIVE; consolidation worker ON'); }
  if (STAGE4 === 'active' && !CONTINUATION) { await activateStage4(c.emu, user); log('stage 4: READING_FORMATION + PICTURE ACTIVE; formation episode worker and Active Knowledge read ON'); }
  // Stage 4 evaluation (PO 2026-12-22): the Stage 1 unified retrieval ACTIVE for the person, in the baseline and the candidate
  // alike (the launcher sets it for every run on the ARC 1 base), so the one difference between the two stays Stage 4. It is
  // what indexes the person's Memories by meaning and lets the unified search answer the reply (0243 / 0251 / 0259).
  if (process.env.ISR_RETRIEVAL === 'active' && !CONTINUATION) {
    await c.emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, 'RETRIEVAL', 'ACTIVE', 'ISR_STAGE4_HARNESS')", [user]);
    const [mode] = await c.emu.owner("SELECT cognition_private.knowledge_mode_active_v1($1, 'RETRIEVAL') AS mode", [user]);
    if (mode?.mode !== 'ACTIVE') throw new Error('NOT RUN: the person could not be set ACTIVE for retrieval');
    log('retrieval: RETRIEVAL ACTIVE (the unified search answers the reply; Memories and Readings indexed by meaning)');
  }
  if (UNIFIED && !CONTINUATION) {
    const [set] = await c.emu.asService('SELECT public.server_set_unified_v1($1, true) AS r', [user]);
    if (set?.r !== 'ENABLED') throw new Error('NOT RUN: the unified path could not be set for the person');
    // The scenario's days are controlled timestamps before now: everything the run says is of this path.
    await c.emu.owner("UPDATE cognition_private.unified_people SET since = '2020-01-01' WHERE user_id = $1", [user]);
    log('unified path ON: one reading per exchange, Reflect, living knowledge');
  }
  if (STANDARD) {
    const [{ PERSONAL_INSTRUCTION_SET }, { READING_PROMPT_VERSION }, { REFLECTION_PROMPT_VERSION }, { unifiedWorkerEnabled, reflectionQuietMs }] = await Promise.all([
      import('../../apps/api/src/conversation/personal-reply-instructions'), import('../../apps/api/src/interpretation/reading'),
      import('../../apps/api/src/reflection/reflection.request'), import('../../apps/api/src/unified/unified-worker.host')]);
    const checks: Json[] = await STANDARD_LIB.activationChecks({ owner: (sql: string, params: Json[]) => c.emu.owner(sql, params), user, environment: process.env, hosted: unifiedWorkerEnabled(), quietMs: reflectionQuietMs(),
      versions: { reply: PERSONAL_INSTRUCTION_SET, read: READING_PROMPT_VERSION, reflect: REFLECTION_PROMPT_VERSION } });
    writeFileSync(join(OUT, 'activation.json'), JSON.stringify(checks, null, 1));
    const failed = checks.filter((x) => !x.ok);
    if (failed.length > 0) throw new Error(`NOT RUN: not the standard configuration - ${failed.map((x) => `${x.check}: ${JSON.stringify(x.found)}`).join('; ')}`);
    log(`standard configuration: ${checks.length} of ${checks.length} checks hold`);
  }
  // Stage 4 carriers (either architecture): the person's earlier knowledge is seeded before the first turn, the same rows
  // for the baseline and the candidate. A refusal stops the run: a partial seed is never replayed over.
  const carrierSeed = (theCase as Json).stage4?.carrier === true ? (theCase as Json).stage4.seed : null;
  if (carrierSeed && !CONTINUATION) {
    const seeded = await (require('./stage4/isr-stage4-seed.cjs') as Json).seedCarrier(
      { owner: (sql: string, params: Json[]) => c.emu.owner(sql, params), asService: (sql: string, params: Json[]) => c.emu.asService(sql, params) }, user, carrierSeed);
    writeFileSync(join(OUT, 'seeds.json'), JSON.stringify(seeded, null, 1));
    // What the seeded knowledge came from was learned when it was: it is not said-elsewhere, nor a stretch for the next reflection.
    if (UNIFIED) await c.emu.owner("INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id) SELECT t.id, t.user_id, t.session_id FROM public.conversation_turns t WHERE t.user_id = $1 AND t.role = 'USER' ON CONFLICT DO NOTHING", [user]);
    log(`stage 4 carrier: ${Object.keys(seeded.rows ?? {}).length} earlier rows seeded`);
  }
  const formationEpisodes: Json[] = [];
  const dayShifts: Json[] = [];
  const liveCalls: Json[] = [];
  let scenarioDay = 0;
  writeFileSync(join(OUT, 'person.json'), JSON.stringify({ user, stage2: STAGE2 || 'legacy', profile: STAMP.profile }, null, 1));
  if (PROFILE === 'topic-only') log(`profile topic-only: ${STAMP.disabled.map((d) => `${d.path} off (${d.switch})`).join('; ')}. NOT an integrated acceptance.`);
  const stage5 = STAGE5 === 'active' ? await (await import('./stage5/isr-stage5-harness')).installStage5({ app: c.app, theCase, out: OUT, scope: () => turnScope.getStore() as Json, log }) : null;
  const silence = EPISODE_CLOSE === 'silence' ? await episodeSilence(c.emu) : null;
  const episodeCloses: Json[] = [];
  const turns: Json[] = []; const replies: Json[] = [];
  const settleEach = theCase.settleEachTurn !== false;
  let skippedSpoken = 0; let voiceNotes = 0;
  if (theCase.conversations.some((cv) => cv.turns.some((t) => t.modality === 'SPOKEN_NOTE' || (t.modality === 'SPOKEN_CALL' && STAGE2 === 'active')))) await enableVoiceNotes(c.emu, user);
  for (const conversation of theCase.conversations) {
    const day: number = Number.isInteger((conversation as Json).day) ? (conversation as Json).day : scenarioDay;
    if (SCENARIO_DAYS === 'controlled' && !CONTINUATION && day > scenarioDay) {
      // Nothing of the earlier conversations is in flight when the days pass (as after a real idle period).
      await waitSettled(c.emu, user, `${conversation.id}/before-days`);
      await c.emu.owner(STAGE4_CLOCK.ageStatement(user, day - scenarioDay));
      const { personCachePurge } = await import('../../apps/api/src/cognition/person-cache-purge');
      personCachePurge.purgePerson(user);
      const [age] = await c.emu.owner(STAGE4_CLOCK.AGE_PROBE, [user]);
      dayShifts.push({ before: conversation.id, days: day - scenarioDay, scenarioDay: day, newestMemoryDays: age?.newestMemoryDays === null ? null : Number(age?.newestMemoryDays), newestTurnDays: Number(age?.newestTurnDays) });
      log(`${conversation.id}: ${day - scenarioDay} scenario day(s) passed by controlled timestamps (the person's newest turn is now ${age?.newestTurnDays} days old)`);
    }
    scenarioDay = Math.max(scenarioDay, day);
    const continued = CONTINUATION?.sessions?.[conversation.id];
    const session: Json = continued ? { id: continued } : await c.conversations.createSession(user, userToken(user));
    const asLiveCall = CALL_CARRIER === 'live' && (conversation as Json).channel === 'CALL';
    if (asLiveCall) {
      // The whole conversation is ONE call through the product's call runtime; each scenario turn is one spoken turn of it.
      const live = await import('./stage4/isr-stage4-call');
      const owner = (sql: string, values?: unknown[]) => c.emu.owner(sql, values as unknown[]);
      await live.enableLiveCalls(owner, user);
      const t0 = Date.now();
      try {
        const call = await live.driveLiveCall({ app: c.app, owner, user, token: userToken(user), sessionId: session.id, timeZone: theCase.timeZone, turns: conversation.turns as Json,
          scope: (turn, work) => turnScope.run({ conversation: conversation.id, turn: turn.id }, work),
          afterTurn: async (turn, r) => {
            const rec: Json = { conversation: conversation.id, turn: turn.id, session: session.id, chars: turn.text.length, startedAt: Date.now() - (r.replyMs ?? 0), modality: 'SPOKEN_CALL',
              carrier: 'LIVE_CALL_RUNTIME', heardWith: r.heardWith, userTurnId: r.userTurnId, assistantTurnId: r.assistantTurnId, replyChars: String(r.reply ?? '').length, delivery: r.delivery,
              committedMs: r.committedMs, replyMs: r.replyMs };
            replies.push({ conversation: conversation.id, turn: turn.id, reply: r.reply });
            await stage5?.afterTurn(turn.id, (work) => turnScope.run({ conversation: conversation.id, turn: `${turn.id}-withheld` }, work));
            if (settleEach) rec.settleMs = await waitSettled(c.emu, user, `${conversation.id}/${turn.id}`);
            turns.push(rec);
            log(`${conversation.id}/${turn.id}: call turn committed ${r.committedMs} ms, reply played ${r.replyMs} ms (${r.delivery})${settleEach ? `, settled ${rec.settleMs} ms` : ''}; run USD ${spentUsd().toFixed(5)}`);
            writeFileSync(join(OUT, 'turns.json'), JSON.stringify(turns, null, 1));
            persistCalls();
          } });
        liveCalls.push({ conversation: conversation.id, callId: call.callId, state: call.state, endReason: call.endReason, turns: call.turns.length, of: conversation.turns.length, refused: call.refused.length, ms: Date.now() - t0 });
      } catch (error) {
        liveCalls.push({ conversation: conversation.id, error: String((error as Json)?.message ?? error).slice(0, 240), ms: Date.now() - t0 });
        log(`${conversation.id}: LIVE CALL ERROR ${String((error as Json)?.message ?? error).slice(0, 240)}`);
      }
    }
    for (const turn of asLiveCall ? [] : conversation.turns) {
      if (turn.modality === 'SPOKEN') { skippedSpoken += 1; continue; }
      // P-6: a call turn with its own recogniser words is delivered at the recognition boundary (see "spoken turns").
      const callDelivery = turn.modality === 'SPOKEN_CALL' ? await callDeliveryOf(turn) : null;
      const asNote = turn.modality === 'SPOKEN_NOTE' || callDelivery?.heard === true;
      const t0 = Date.now();
      const rec: Json = { conversation: conversation.id, turn: turn.id, session: session.id, chars: turn.text.length, startedAt: t0, modality: turn.modality ?? 'TEXT',
        ...(callDelivery === null ? {} : callDelivery.heard ? { modalityApproximation: CALL_AS_HEARD, wordConfidences: turn.asr?.words?.length ?? 0 } : { modalityApproximation: CALL_AS_WRITTEN, asWrittenReason: callDelivery.reason }) };
      // The product's turn admission bound (0131: 40 admissions per rolling 10 minutes per person) refuses a turn BEFORE any
      // provider request; a replay faster than a person meets it, so a refused admission is waited out and retried (the
      // wait is recorded). Any other failure, or a refusal after a provider request was made for the turn, is final.
      for (let attempt = 1; ; attempt += 1) {
        const callsBefore = calls.length;
        try {
          const result: Json = await turnScope.run({ conversation: conversation.id, turn: turn.id }, async () => {
            if (!asNote) return c.conversations.createTurn(user, userToken(user), session.id, { content: turn.text }, theCase.timeZone);
            const note = rec.voiceNote ?? (rec.voiceNote = await injectVoiceNote(c.emu, user, session.id, turn));
            // The product did not record the map (its own refusal): the turn still commits as heard speech, with no per-unit hearing, and says so.
            if (callDelivery?.heard === true && note.heardMap !== 'RECORDED') { rec.modalityApproximation = CALL_AS_HEARD_NO_MAP; delete rec.wordConfidences; }
            voiceNotes += attempt === 1 && turn.modality === 'SPOKEN_NOTE' ? 1 : 0;
            return c.notes.commitTurn(user, userToken(user), note.recordingId, false);
          });
          rec.userTurnId = result?.userTurn?.id ?? null; rec.assistantTurnId = result?.assistantTurn?.id ?? null;
          rec.replyChars = String(result?.assistantTurn?.content ?? '').length;
          replies.push({ conversation: conversation.id, turn: turn.id, reply: result?.assistantTurn?.content ?? null });
          delete rec.error;
          break;
        } catch (error) {
          rec.error = `${(error as Json)?.name ?? 'Error'}: ${String((error as Json)?.message ?? error).slice(0, 240)}`;
          // A voice message's commit answers the SAME admission bound as the application's own 429 (TURN_ADMISSION_LIMITED), not a Data API status.
          const admissionRefused = (/status (?:400|429)/u.test(rec.error) || (asNote && (error as Json)?.getStatus?.() === 429)) && calls.length === callsBefore;
          if (!admissionRefused || attempt >= 30) break;
          rec.admissionWaits = attempt;
          log(`${conversation.id}/${turn.id}: admission refused (no provider request); waiting 30 s (${attempt})`);
          await new Promise((r) => setTimeout(r, 30_000));
        }
      }
      rec.replyMs = Date.now() - t0;
      if (!rec.error) await stage5?.afterTurn(turn.id, (work) => turnScope.run({ conversation: conversation.id, turn: `${turn.id}-withheld` }, work));
      if (settleEach) rec.settleMs = await waitSettled(c.emu, user, `${conversation.id}/${turn.id}`);
      if (STAGE4_CHECKPOINT_TURNS.has(turn.id)) {
        if (!settleEach) rec.settleMs = await waitSettled(c.emu, user, `${conversation.id}/${turn.id}/checkpoint`);
        mkdirSync(join(OUT, 'checkpoints'), { recursive: true });
        writeFileSync(join(OUT, 'checkpoints', `${turn.id}.json`), JSON.stringify(await STAGE4_DUMP.stage4Checkpoint((sql: string, params: Json[]) => c.emu.owner(sql, params), user), null, 1));
      }
      turns.push(rec);
      log(`${conversation.id}/${turn.id}: ${rec.error ? `ERROR ${rec.error}` : `reply ${rec.replyMs} ms`}${settleEach ? `, settled ${rec.settleMs} ms` : ''}; run USD ${spentUsd().toFixed(5)}`);
      writeFileSync(join(OUT, 'turns.json'), JSON.stringify(turns, null, 1));
      persistCalls();
    }
    if (silence !== null) {
      const closed: Json = await closeEpisodes(c, user, session.id, conversation.id, silence.silenceMs);
      const stewardship = await stewardshipIdle(`${conversation.id}/stewardship`);
      episodeCloses.push(stewardship === null ? closed : { ...closed, stewardship });
      persistCalls();
    }
    if (UNIFIED) { formationEpisodes.push(await awaitReflection(c.emu, user, session.id, conversation.id)); persistCalls(); }
    else if (STAGE4 === 'active') { formationEpisodes.push(await awaitFormationEpisode(c.emu, user, session.id, conversation.id)); persistCalls(); }
  }
  if (DRAIN !== '') writeFileSync(join(OUT, 'drain.json'), JSON.stringify(await drainConsolidation(c.emu), null, 1));
  const finalSettleMs = await waitSettled(c.emu, user, 'end');
  const finalStewardship = await stewardshipIdle('end/stewardship');
  await stage5?.finish();
  writeFileSync(join(OUT, 'replies.json'), JSON.stringify(replies, null, 1));
  writeFileSync(join(OUT, 'knowledge-reads.json'), JSON.stringify(knowledgeReads, null, 1));
  const rows = persistCalls();
  const understood = await understanding(c.emu, user);
  if (STAGE2 === 'active') understood.stage2 = await stage2Understanding(c.emu, user, understood);
  // Stage 3: the content-free ledger read every Stage 3 measure rests on (an empty ledger under LEGACY).
  understood.stage3 = await STAGE3_DUMP.stage3Dump((sql: string, params: Json[]) => c.emu.owner(sql, params), user).catch((e: Json) => ({ error: String(e?.message ?? e).split('\n')[0] }));
  // Stage 4: what was formed and organized (content stays in ISR_OUT, outside the repository, as the rest of this file).
  understood.stage4 = await STAGE4_DUMP.stage4Dump((sql: string, params: Json[]) => c.emu.owner(sql, params), user).catch((e: Json) => ({ error: String(e?.message ?? e).split('\n')[0] }));
  writeFileSync(join(OUT, 'understanding.json'), JSON.stringify(understood, null, 1));
  const ledger = await productLedger(c.emu, user);
  writeFileSync(join(OUT, 'ledger.json'), JSON.stringify(ledger, null, 1));
  const byRole: Record<string, Json> = {};
  for (const r of rows) {
    const k = r.role; const b = (byRole[k] ??= { requests: 0, refused: 0, usd: 0, input: 0, cached: 0, cacheWrite: 0, output: 0, ms: 0 });
    if (r.refusedByCeiling) { b.refused += 1; continue; }
    b.requests += 1; b.usd += Number(r.usd ?? 0); b.ms += Number(r.ms ?? 0);
    const u = r.usage ?? {}; b.input += Number(u.input ?? u.promptTokens ?? 0); b.cached += Number(u.cached ?? 0); b.cacheWrite += Number(u.cacheWrite ?? 0); b.output += Number(u.output ?? 0);
  }
  const usd = rows.reduce((s, r) => s + Number(r.usd ?? 0), 0);
  const replayed = turns.filter((t) => !t.error).length;
  // P-6: how the call turns were delivered, how many turns carried the case's own word confidences into the product (a
  // hearing map the PRODUCT recorded), and how many units the PRODUCT marked hearing-doubtful. Counts and codes only.
  const callRecs = turns.filter((t) => t.modality === 'SPOKEN_CALL');
  const approx = (value: string) => callRecs.filter((t) => t.modalityApproximation === value).length;
  const asWrittenReasons: Record<string, number> = {};
  for (const t of callRecs) if (t.asWrittenReason) asWrittenReasons[t.asWrittenReason] = (asWrittenReasons[t.asWrittenReason] ?? 0) + 1;
  const unitHearing: Json[] = Array.isArray(understood.unitHearing) && !understood.unitHearing[0]?.error ? understood.unitHearing : [];
  const heardUnitsOf = (modality: string) => (understood.units as Json[]).filter((u) => u.source_role === 'USER' && u.source_modality === modality).length;
  const hearing = {
    rule: 'UNIT_HEARING_V1 (the product\'s; no threshold or rule of the harness)',
    turnsCarryingWordConfidence: turns.filter((t) => t.voiceNote?.heardMap === 'RECORDED').length,
    callTurnsCarryingWordConfidence: approx(CALL_AS_HEARD), voiceNotesCarryingWordConfidence: turns.filter((t) => t.modality === 'SPOKEN_NOTE' && t.voiceNote?.heardMap === 'RECORDED').length,
    hearingMapsRecorded: Array.isArray(understood.hearingMaps) ? understood.hearingMaps : [],
    personUnits: (understood.units as Json[]).filter((u) => u.source_role === 'USER').length,
    personUnitsByModality: { TEXT: heardUnitsOf('TEXT'), VOICE_NOTE: heardUnitsOf('VOICE_NOTE'), LIVE_CALL_SPEECH: heardUnitsOf('LIVE_CALL_SPEECH') },
    unitsWithHearingSummary: unitHearing.length,
    hearingDoubtfulUnits: unitHearing.filter((h) => h.hearing_doubtful === true).length,
    doubtfulUnitsShownToProviderByRole: shownDoubtful,
  };
  // A disabled role that issued (or tried) a request: the profile did not hold, and the run says so and fails.
  const violations = (PROFILE_LIB.disabledRoles(PROFILE) as string[]).filter((role) => byRole[role] !== undefined);
  const blocked: Record<string, number> = {};
  for (const b of guard!.run.blocked.slice(selfTestBlocked)) blocked[b] = (blocked[b] ?? 0) + 1;
  writeFileSync(join(OUT, 'summary.json'), JSON.stringify({ caseId: theCase.id, mode: guard!.mode, architecture: STAGE2 === 'active' ? 'STAGE2_ACTIVE' : 'LEGACY',
    profile: STAMP.profile, acceptanceGrade: STAMP.acceptanceGrade, disabled: STAMP.disabled, limitations: STAMP.limitations,
    ...(STEWARDSHIP === 'active' ? { stewardship: { mode: 'ACTIVE', workerSwitch: process.env.ISR_STEWARDSHIP_WORKER ?? 'off',
      workerComposed: stewardshipWorker !== null, observed: stewardshipRuns.length,
      byOutcome: stewardshipRuns.reduce((m: Json, r: Json) => ({ ...m, [r.ran]: (m[r.ran] ?? 0) + 1 }), {}),
      signals: stewardshipRuns.reduce((n: number, r: Json) => n + r.signals, 0), asked: stewardshipRuns.reduce((n: number, r: Json) => n + r.asked, 0),
      acts: stewardshipRuns.flatMap((r: Json) => r.acts), endIdle: finalStewardship?.idle ?? null, runs: stewardshipRuns } } : {}),
    ...(STAGE2 === 'active' ? { duplicateGuard: guardSummary() } : {}),
    profileEnforcement: { captureComposed: c.captureComposed, violations },
    scenarioDays: { how: SCENARIO_DAYS === 'controlled' ? 'CONTROLLED_TIMESTAMPS' : 'NOT_REPRESENTED', shifts: dayShifts },
    callCarrier: { how: CALL_CARRIER === 'live' ? 'LIVE_CALL_RUNTIME' : 'AS_TURNS', calls: liveCalls },
    consolidationWorker: { switch: process.env.ISR_CONSOLIDATION_WORKER ?? 'off' },
    ...(STAGE4 === 'active' ? { stage4: { mode: 'ACTIVE', episodeWorkerSwitch: process.env.ISR_FORMATION_EPISODE_WORKER ?? 'off', activeKnowledgeSwitch: process.env.ISR_ACTIVE_KNOWLEDGE ?? 'off',
      quietMs: Number(process.env.ISR_FORMATION_EPISODE_QUIET_MS ?? 300_000), episodes: formationEpisodes } } : {}),
    guard: { mode: guard!.mode, capUsd: guard!.capUsd, ceilingUsd: CEILING_USD, selfTestAllBlocked: self.allBlocked === true, blocked },
    ...(silence !== null ? { episodeClose: { how: 'REAL_SILENCE_THEN_PRODUCT_SCAN', ...silence, silenceSetByHarness: EPISODE_SILENCE_MS !== null, conversations: episodeCloses } } : {}),
    turns: turns.length, replayed, failedTurns: turns.length - replayed, skippedSpoken, voiceNotes, callTurnsAsWritten: approx(CALL_AS_WRITTEN),
    callTurns: { total: callRecs.length, [CALL_AS_WRITTEN]: approx(CALL_AS_WRITTEN), [CALL_AS_HEARD]: approx(CALL_AS_HEARD), [CALL_AS_HEARD_NO_MAP]: approx(CALL_AS_HEARD_NO_MAP), asWrittenReasons },
    callTurnsWithRecogniserConfidence: approx(CALL_AS_HEARD), hearing,
    finalSettleMs, usd, usdPerReplayedTurn: replayed ? usd / replayed : null, byRole, guardSettledUsd: guard!.spend().settledUsd }, null, 1));
  log(`done: ${replayed}/${turns.length} turns, USD ${usd.toFixed(6)} (guard cumulative ${guard!.spend().settledUsd.toFixed(6)})`);
  await c.app.close();
  await c.emu.close();
  if (violations.length > 0) { console.error(`[isr-01 replay] FAILED: profile ${PROFILE} did not hold - ${violations.join(', ')} issued requests`); process.exitCode = 1; }
}
// A FAILED run ENDS. The application it composed keeps its workers' timers alive, so setting an exit code alone left the
// process running for ever after a deadline had fired (the paid run of 2026-12-18 waited 85 minutes behind an expired
// 15-minute ceiling). What was recorded is persisted first; nothing is sent after this line.
main().catch((error) => { console.error(`[isr-01 replay] FAILED: ${(error as Json)?.stack ?? error}`); persistCalls(); process.exit(1); });
