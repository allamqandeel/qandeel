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
const PORT = Number(process.env.CTKL_DISPOSABLE_DB?.split(':')[1] ?? 55630);
if (!/^isr_[a-z0-9_]+$/u.test(DB)) throw new Error('ISR_DB must name the disposable isr_* database');
if (!OUT || !CASE_FILE) throw new Error('ISR_OUT and ISR_CASE_FILE are required');
if (!(CEILING_USD > 0 && CEILING_USD <= 30)) throw new Error('ISR_CEILING_USD must be in (0, 30]');
mkdirSync(OUT, { recursive: true });
const REPO = resolve(__dirname, '..', '..');
const STAGE2 = process.env.ISR_STAGE2 ?? '';
if (STAGE2 !== '' && STAGE2 !== 'active') throw new Error('ISR_STAGE2 is "active" or absent');
const STAGE2_FIXTURES = process.env.ISR_STAGE2_FIXTURES ?? '';
// `ISR_STAGE2_DRAIN=consolidation` (the launcher's --drain, simulated + ACTIVE only): the database is a COPY of one a call
// harness left (so it is not fresh, and no person is added to it); the run waits until the application's consolidation worker
// has taken every work row of every person, and then two more scans, so a row that would be offered again is seen.
const DRAIN = process.env.ISR_STAGE2_DRAIN ?? '';
if (DRAIN !== '' && (DRAIN !== 'consolidation' || STAGE2 !== 'active')) throw new Error('ISR_STAGE2_DRAIN is "consolidation" with ISR_STAGE2=active, or absent');
const STAGE2_CONSENT_TEXT = 'COGNITIVE_ANALYSIS_V9272'; // a synthetic version, installed in the disposable database only
const log = (line: string) => console.log(`[isr-01 replay] ${line}`);

// ------------------------------------------------------------------------------------------------ the case
export interface AsrWord { w: string; c: number | null; startMs?: number; endMs?: number }
// asr.recorded: a HISTORICAL voice message (the Product Owner's stored test data) keeps the band and uncertain tokens the
// product recorded at the time; they are injected verbatim instead of being recomputed from words.
export interface ReplayTurn { id: string; text: string; modality?: 'TEXT' | 'SPOKEN' | 'SPOKEN_NOTE' | 'SPOKEN_CALL'; asr?: { words?: AsrWord[]; recorded?: { band: string; uncertainTokens: string[]; durationMs: number } }; }
export interface ReplayConversation { id: string; day?: number; turns: ReplayTurn[]; }
export interface ReplayCase { schema: 'ISR01_CASE_V1'; id: string; timeZone: string; conversations: ReplayConversation[]; settleEachTurn?: boolean; }
const theCase = JSON.parse(readFileSync(CASE_FILE, 'utf8')) as ReplayCase;
if (theCase.schema !== 'ISR01_CASE_V1' || !Array.isArray(theCase.conversations)) throw new Error('not an ISR01_CASE_V1 case');

// ------------------------------------------------------------------------------------------------ the guard (required)
interface GuardAttempt { n: number; reservationUsd: number; actualUsd: number | null; settled: boolean; usage: Json; httpStatus: number | null; totalMs: number | null }
const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__ as { mode: 'paid' | 'simulated'; disposableDb: Json; capUsd: number; spend: () => { attempts: GuardAttempt[]; settledUsd: number }; selfTest: () => Promise<Json> } | undefined;
if (!guard || !(globalThis as Json).__ISR01_GUARD__) throw new Error('NOT RUN: scripts/intel-semantic-review-01/isr-guard.cjs is not loaded');
if (!guard.disposableDb || guard.disposableDb.port !== PORT) throw new Error('NOT RUN: the guard was not given the ISR-01 disposable database');

Object.assign(process.env, {
  READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: process.env.READING_MEANING_DOOR ?? 'open', READING_EMBEDDING_INDEX_INTERVAL_MS: '5000',
  REDIS_URL: 'redis://in-process-stand-in.invalid', RUNTIME_EVENT_POLL_MS: '250',
  AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true', INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true',
  INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true',
  // Stage 2: the consolidation worker is hosted by the application itself (ConsolidationWorkerHost), switched by its own switch.
  ...(STAGE2 === 'active' ? { ISR_CONSOLIDATION_WORKER: 'on' } : {}),
});

// ------------------------------------------------------------------------------------------------ provider requests by role
interface Call { n: number | null; role: string; conversation: string | null; turn: string | null; at: number; bytes: number; refusedByCeiling?: true }
const calls: Call[] = [];
const turnScope = new AsyncLocalStorage<{ conversation: string; turn: string }>();
const spentUsd = (): number => {
  const attempts = new Map(guard.spend().attempts.map((a) => [a.n, a]));
  return calls.reduce((s, c) => { const a = c.n === null ? undefined : attempts.get(c.n); return s + (a ? Number(a.actualUsd ?? a.reservationUsd) : 0); }, 0);
};
function installProviderTagger(): void {
  const below = globalThis.fetch;
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? input);
    if (!url.startsWith('https://api.openai.com/')) return below(input, init);
    let body: Json = {};
    try { body = JSON.parse(String(init.body ?? '{}')); } catch { /* the guard refuses it */ }
    const scope = turnScope.getStore();
    // The brief QANDEEL replied from, per turn (outside the repository): the baseline of same-conversation knowledge (A1-K1).
    if (scope && !url.endsWith('/v1/embeddings') && !body?.text?.format?.name) appendFileSync(join(OUT, 'briefs.jsonl'), JSON.stringify({ conversation: scope.conversation, turn: scope.turn, input: body?.input ?? null, instructions: body?.instructions ?? null }) + '\n');
    const role = url.endsWith('/v1/embeddings') ? (scope ? 'QUERY_EMBEDDING' : 'INDEX_EMBEDDING') : (body?.text?.format?.name ? String(body.text.format.name).toUpperCase() : 'LUNA_REPLY');
    if (spentUsd() >= CEILING_USD) {
      calls.push({ n: null, role, conversation: scope?.conversation ?? null, turn: scope?.turn ?? null, at: Date.now(), bytes: 0, refusedByCeiling: true });
      log(`CEILING: run spend USD ${spentUsd().toFixed(6)} >= ${CEILING_USD}; ${role} refused`);
      throw new Error('ISR01_REPLAY_CEILING_REACHED');
    }
    const before = guard.spend().attempts.length;
    const pending = below(input, init);
    const attempt = guard.spend().attempts[before];
    calls.push({ n: attempt?.n ?? null, role, conversation: scope?.conversation ?? null, turn: scope?.turn ?? null, at: Date.now(), bytes: Buffer.byteLength(String(init.body ?? ''), 'utf8') });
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
async function compose(): Promise<{ app: Json; emu: PostgrestEmulator; conversations: Json; notes: Json }> {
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
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, { passThrough: true, prefixes: ['isr_'], poolMax: 24 });
  emu.install();
  const { Test } = await import('@nestjs/testing');
  const { AppModule } = await import('../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../apps/api/src/runtime-events/redis-streams.transport');
  const { RedisPostResponseConsumer } = await import('../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { ConversationService } = await import('../../apps/api/src/conversation/conversation.service');
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `replay-${process.pid}-${randomUUID().slice(0, 8)}`);
  const ref = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RedisStreamsTransport).useValue(stream)
    .overrideProvider(RedisPostResponseConsumer).useValue(stream)
    .compile();
  const app = ref.createNestApplication({ logger: ['error', 'warn'] });
  await app.init();
  const { VoiceNotesService } = await import('../../apps/api/src/voice-media/voice-notes.service');
  return { app, emu, conversations: app.get(ConversationService), notes: app.get(VoiceNotesService) };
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
      ? await emu.owner(`SELECT count(*)::int AS n FROM cognition_private.consolidation_work w WHERE w.user_id = $1 AND w.state IN ('PENDING', 'CLAIMED')`, [user]) : [{ n: 0 }];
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
// the upload, the storage of the audio and the provider job. A turn inside a CALL is not yet replayed through the live call
// path; it is replayed as a written turn and recorded as such (modalityApproximation), never presented as a call.
async function enableVoiceNotes(emu: PostgrestEmulator, user: string): Promise<void> {
  await emu.owner(`UPDATE voice_private.voice_launch_capability_states SET feature_flag_state = 'ENABLED', launch_requirements_state = 'WAIVED_BY_AUTHORIZED_GOVERNANCE'
    WHERE capability_scope = 'PERSONAL_VOICE_NOTE'`);
  await emu.owner(`INSERT INTO voice_private.recording_consents (id, user_id, purpose, consent_version, grant_command_id, granted_at)
    SELECT gen_random_uuid(), $1, 'VOICE_RECORDING', t.version, gen_random_uuid(), clock_timestamp() FROM voice_private.consent_texts t
     WHERE t.purpose = 'VOICE_RECORDING' AND t.is_current`, [user]);
}
async function injectVoiceNote(emu: PostgrestEmulator, user: string, sessionId: string, turn: ReplayTurn): Promise<{ recordingId: string; band: string; uncertain: number; durationMs: number; heardMap?: string }> {
  const { classifyVoiceNote } = await import('../../apps/api/src/voice/asr-confidence/asr-confidence');
  let clock = 0;
  const words = (turn.asr?.words ?? []).map((x) => {
    const startMs = x.startMs ?? clock; const endMs = x.endMs ?? startMs + 120 + 70 * [...x.w].length; clock = endMs + 80;
    return { text: x.w, confidence: x.c, startMs, endMs };
  });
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
  await emu.owner("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي', 'synthetic consent text')", [STAGE2_CONSENT_TEXT]).catch(() => undefined);
  await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, STAGE2_CONSENT_TEXT]);
  for (const responsibility of ['INTERPRETATION', 'CONSOLIDATION', 'RECONCILIATION']) {
    await emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, 'ACTIVE', 'ISR_STAGE2_HARNESS')", [user, responsibility]);
  }
  const modes = await emu.owner('SELECT responsibility, mode FROM cognition_private.activation_modes WHERE user_id = $1 ORDER BY responsibility', [user]);
  if (modes.length !== 3 || modes.some((m: Json) => m.mode !== 'ACTIVE')) throw new Error('NOT RUN: the person could not be set ACTIVE for the three responsibilities');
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
  if (existsSync(join(OUT, 'started.json'))) throw new Error(`REFUSED: a run already started in ${OUT}; use a fresh output directory and database`);
  const c = await compose();
  const [{ n }] = await c.emu.owner('SELECT (SELECT count(*) FROM public.conversation_turns) + (SELECT count(*) FROM public.memories) AS n');
  if (DRAIN !== '' && guard!.mode !== 'simulated') throw new Error('NOT RUN: ISR_STAGE2_DRAIN is for simulated mode only');
  if (Number(n) !== 0 && DRAIN === '') throw new Error(`REFUSED: ${DB} is not fresh`);
  const git = (a: string[]) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
  const clean = git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts']) === '';
  if (guard!.mode === 'paid' && !clean) throw new Error('REFUSED: uncommitted changes; a paid run must name a committed head');
  const caseSha256 = createHash('sha256').update(readFileSync(CASE_FILE)).digest('hex');
  writeFileSync(join(OUT, 'started.json'), JSON.stringify({ at: new Date().toISOString(), mode: guard!.mode, db: DB, head: git(['rev-parse', 'HEAD']), clean, caseId: theCase.id, caseSha256, ceilingUsd: CEILING_USD,
    ...(STAGE2 ? { stage2: STAGE2 } : {}) }, null, 1));
  const user = randomUUID();
  await c.emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  if (STAGE2 === 'active' && DRAIN === '') { await activateStage2(c.emu, user); log('stage 2: INTERPRETATION + CONSOLIDATION + RECONCILIATION ACTIVE; consolidation worker ON'); }
  writeFileSync(join(OUT, 'person.json'), JSON.stringify({ user, stage2: STAGE2 || 'legacy' }, null, 1));
  const turns: Json[] = []; const replies: Json[] = [];
  const settleEach = theCase.settleEachTurn !== false;
  let skippedSpoken = 0; let callAsText = 0; let voiceNotes = 0;
  if (theCase.conversations.some((cv) => cv.turns.some((t) => t.modality === 'SPOKEN_NOTE'))) await enableVoiceNotes(c.emu, user);
  for (const conversation of theCase.conversations) {
    const session: Json = await c.conversations.createSession(user, userToken(user));
    for (const turn of conversation.turns) {
      if (turn.modality === 'SPOKEN') { skippedSpoken += 1; continue; }
      const asNote = turn.modality === 'SPOKEN_NOTE';
      if (turn.modality === 'SPOKEN_CALL') callAsText += 1;
      const t0 = Date.now();
      const rec: Json = { conversation: conversation.id, turn: turn.id, session: session.id, chars: turn.text.length, startedAt: t0, modality: turn.modality ?? 'TEXT', ...(turn.modality === 'SPOKEN_CALL' ? { modalityApproximation: 'CALL_TURN_AS_WRITTEN' } : {}) };
      // The product's turn admission bound (0131: 40 admissions per rolling 10 minutes per person) refuses a turn BEFORE any
      // provider request; a replay faster than a person meets it, so a refused admission is waited out and retried (the
      // wait is recorded). Any other failure, or a refusal after a provider request was made for the turn, is final.
      for (let attempt = 1; ; attempt += 1) {
        const callsBefore = calls.length;
        try {
          const result: Json = await turnScope.run({ conversation: conversation.id, turn: turn.id }, async () => {
            if (!asNote) return c.conversations.createTurn(user, userToken(user), session.id, { content: turn.text }, theCase.timeZone);
            const note = rec.voiceNote ?? (rec.voiceNote = await injectVoiceNote(c.emu, user, session.id, turn));
            voiceNotes += attempt === 1 ? 1 : 0;
            return c.notes.commitTurn(user, userToken(user), note.recordingId, false);
          });
          rec.userTurnId = result?.userTurn?.id ?? null; rec.assistantTurnId = result?.assistantTurn?.id ?? null;
          rec.replyChars = String(result?.assistantTurn?.content ?? '').length;
          replies.push({ conversation: conversation.id, turn: turn.id, reply: result?.assistantTurn?.content ?? null });
          delete rec.error;
          break;
        } catch (error) {
          rec.error = `${(error as Json)?.name ?? 'Error'}: ${String((error as Json)?.message ?? error).slice(0, 240)}`;
          const admissionRefused = /status (?:400|429)/u.test(rec.error) && calls.length === callsBefore;
          if (!admissionRefused || attempt >= 30) break;
          rec.admissionWaits = attempt;
          log(`${conversation.id}/${turn.id}: admission refused (no provider request); waiting 30 s (${attempt})`);
          await new Promise((r) => setTimeout(r, 30_000));
        }
      }
      rec.replyMs = Date.now() - t0;
      if (settleEach) rec.settleMs = await waitSettled(c.emu, user, `${conversation.id}/${turn.id}`);
      turns.push(rec);
      log(`${conversation.id}/${turn.id}: ${rec.error ? `ERROR ${rec.error}` : `reply ${rec.replyMs} ms`}${settleEach ? `, settled ${rec.settleMs} ms` : ''}; run USD ${spentUsd().toFixed(5)}`);
      writeFileSync(join(OUT, 'turns.json'), JSON.stringify(turns, null, 1));
      persistCalls();
    }
  }
  if (DRAIN !== '') writeFileSync(join(OUT, 'drain.json'), JSON.stringify(await drainConsolidation(c.emu), null, 1));
  const finalSettleMs = await waitSettled(c.emu, user, 'end');
  writeFileSync(join(OUT, 'replies.json'), JSON.stringify(replies, null, 1));
  const rows = persistCalls();
  const understood = await understanding(c.emu, user);
  if (STAGE2 === 'active') understood.stage2 = await stage2Understanding(c.emu, user, understood);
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
  writeFileSync(join(OUT, 'summary.json'), JSON.stringify({ caseId: theCase.id, mode: guard!.mode, architecture: STAGE2 === 'active' ? 'STAGE2_ACTIVE' : 'LEGACY', turns: turns.length, replayed, failedTurns: turns.length - replayed, skippedSpoken, voiceNotes, callTurnsAsWritten: callAsText,
    finalSettleMs, usd, usdPerReplayedTurn: replayed ? usd / replayed : null, byRole, guardSettledUsd: guard!.spend().settledUsd }, null, 1));
  log(`done: ${replayed}/${turns.length} turns, USD ${usd.toFixed(6)} (guard cumulative ${guard!.spend().settledUsd.toFixed(6)})`);
  await c.app.close();
  await c.emu.close();
}
main().catch((error) => { console.error(`[isr-01 replay] FAILED: ${(error as Json)?.stack ?? error}`); persistCalls(); process.exitCode = 1; });
