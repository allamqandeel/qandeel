// Real-PostgreSQL verifier for migration 0249 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1 completion, the Product Owner's
// DEC-11 / DEC-04 / DEC-12): a Memory FORGET and its suppression are ONE transaction on every path, without deadlock, and
// the historical FORGET tombstones get their governed erasure. Synthetic data only: no provider is called and no text of
// any real conversation exists in this file. No erasure worker runs here except where a scenario says "the worker erases"
// (it calls the worker's two database functions once, AFTER every immediate-prevention assertion): immediate prevention
// never depends on it (DEC-04).
//
//   C0  catalogue: the bounds (200 ms < deadlock_timeout; 40 attempts); the two deferred bindings; the cores owner-only and
//       each the live body plus ONE marked line (md5 of the 0186 / 0228 bodies); v2 / v6 the retrying entry points with their
//       grants; 0244's two entry points dropped and its integrity reader empty; the two read-fence primitives 0236's bodies
//       plus one marked line; no application role executes a cognition_private internal; the DEC-12 operator owner-only
//   A1  ATOMIC (typed FORGET, v2): inside the deleting transaction nothing is visible to another session; at its COMMIT the
//       mark (command id = the FORGET row's id), the person's act, the epoch advance and the OWNER_DELETION erasure run are
//       all there - with no worker and no second call; a ROLLBACK leaves nothing
//   A2  the two-step FORGET binds the answering turn's deletion only
//   A3  the capture's recognised FORGET (v6 -> v4) binds in the capture's transaction
//   A4  every other writer of a FORGET record binds the same way (a direct v4 call, a direct record): the binding sits on
//       the deletion records themselves
//   I1  IMMEDIATE PREVENTION from the commit, on every reader and writer: the Memory read filter and the owner's view; a
//       Reading resting ONLY on the forgotten Memory is barred at once (read filter, barred ids, reading_barred_v1, the
//       unified retrieval) while a Reading with remaining support (another Memory, a topic binding) stays; the unified
//       retrieval (0243 knowledge_embeddings) drops the Memory and that Reading; late writes are refused (the in-flight
//       analysis of an earlier turn, new work naming the Memory or the Reading, the embedding writer); an unrelated write
//       still proceeds; then the worker erases exactly what was barred (0237's multi-source rule agrees)
//   R1  RACE, writer first holding the World clock then reaching its fence, FORGET in between: no 40P01, both commit,
//       the FORGET bound (the FORGET backs off and retries whole)
//   R2  RACE, writer first holding the person's lock shared then needing the World clock: no wait cycle (the FORGET holds
//       nothing before the person's lock); both commit
//   R3  RACE, FORGET first, the writer waits and then meets the fence: refused, never a lost FORGET
//   R4  RACE with the consent withdrawal, in both orders: both acts commit, no deadlock, the FORGET bound
//   R5  RACE, the capture's FORGET against a Session-clock holder that then fences: no 40P01, both commit, bound
//   R6  REPEATED: R1 and R2 alternately, several times, every FORGET bound, no 40P01
//   H1  DEC-12: historical tombstones (before 0244's install instant, never bound): the dry run counts the verdicts and
//       binds nothing; the operator act binds exactly the BIND tombstones (integrity anomalies are reported, never bound),
//       the worker erases each through 0237's gate (an independent restatement and a still-supported Reading are kept);
//       a repeat binds nothing; the read-only dry-run module (no 0235+ object needed) agrees with the operator's counts
//   N1  NEGATIVE CONTROL (the bound): the FORGET's waits unbounded and its retry off -> the R1 race deadlocks (40P01)
//   N2  NEGATIVE CONTROL (the whole retry): the retry off, the bound kept -> the R1 FORGET fails whole (55P03)
//   N3  NEGATIVE CONTROL (the person's lock first): the core without its marked line -> the R2 race forms a deadlock
//       (PostgreSQL aborts one of the two with 40P01)
//   N4  NEGATIVE CONTROL (the binding): the deferred trigger disabled -> the FORGET commits with no mark
//   N5  NEGATIVE CONTROL (derived knowledge): the read-fence primitives without their marked line -> the Reading resting
//       only on the forgotten Memory is still supplied
//   N6  NEGATIVE CONTROL (DEC-12 scope): a tombstone after the install instant is never the operator's
//   E1  the account erasure removes everything; nothing remains
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { CAPTURE_CORE_V6, CAPTURE_V6, FINALIZE_CORE_V2, FINALIZE_V2, FORGET_ATOMICITY_MARK, withoutForgetAtomicityLine } from './isr-01-0249-anchors.mjs';
import { dryRunForgetTombstones } from './isr-01-dec12-forget-tombstones.mjs';
import { reverse0259, setBasedBar0259Applied } from './isr-01-0259-anchor.mjs';
import { READ_FILTER_LINES_0301, readFilterLineLive, forgottenEvidence0301Applied, forgottenSupport0307Applied } from './isr-01-0301-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const c = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = [], on = a) => (await on.query(sql, v)).rows;
const one = async (sql, v = [], on = a) => (await rows(sql, v, on))[0];
const committedUsers = [];
const pids = new Map();
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9245';
let textInstalled = false;
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const RESP = 'INTERPRETATION';
const evidence = {};

// The live bodies 0249 keeps byte for byte in its cores (0186 / 0228 + 0229 pins) and 0236's two read-fence primitives.
const PIN_FINALIZE_V2 = '307a9a7f3b7d633aacb8f0788aa362ad';
const PIN_CAPTURE_V6 = '0f3c48086968952cc8934118321970ab';
const PIN_READING_BARRED = 'f90bf6dca26d16a4664d745a677593cf';
const PIN_BARRED_IDS = 'a088708a16eac3e5805671c5200724cf';
// RE-ANCHORED at ISR-01 integration (a declared re-anchor): 0247 adds its owner-deletion closure branch to barred_ids_v1 before
// 0249's line; the live body without 0249's marked line is then 0236's body plus exactly 0247's counted edit.
const PIN_BARRED_IDS_AFTER_0247 = '724381c7baa18b64367604c539fa31f8';
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, 2026-12-15; a declared re-anchor): 0256's
// one counted edit of barred_ids_v1 (a kept topic / Memory barred until its run has detached its deleted origin) is reversed
// here, so the pin still proves 0236's body plus exactly 0247's counted edit plus 0249's one marked line.
const EDIT_0256_FROM = "     WHERE s.user_id = p_user_id AND s.kind = p_kind AND p_kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')) x";
const EDIT_0256_TO = `     WHERE s.user_id = p_user_id AND p_kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')
       AND (s.kind = p_kind
            -- ISR-01 (0256) DEC-14 (K5): a kept topic / Memory, until the run has detached its deleted origin.
            OR (p_kind IN ('THREAD', 'MEMORY') AND s.kind = p_kind || '_KEPT' AND r.state IN ('PENDING', 'EXPANDED')))) x`;
const without0256 = (src) => (src.split(EDIT_0256_TO).length === 2 ? src.replace(EDIT_0256_TO, () => EDIT_0256_FROM) : src);
const READING_BARRED = 'cognition_private.reading_barred_v1(uuid,uuid)';
const BARRED_IDS = 'cognition_private.barred_ids_v1(uuid,text)';

// ------------------------------------------------------------------------------------------------------------- helpers
async function server(sql, v = [], on = a) {
  await on.query('SET ROLE service_role');
  try { return (await on.query(sql, v)).rows; } finally { await on.query('RESET ROLE').catch(() => undefined); }
}
const count = async (sql, v = [], on = c) => Number((await one(`SELECT (${sql}) AS n`, v, on)).n);
const has = async (rel, id, col = 'id') => (await count(`SELECT count(*) FROM ${rel} WHERE ${col} = $1`, [id])) > 0;
const marksOf = async (u, on = c) => rows('SELECT subject_kind, subject_id, command_id, reason FROM cognition_private.suppression_marks WHERE user_id = $1 ORDER BY marked_at, subject_id', [u], on);
const epochOf = async (u, on = c) => Number((await one('SELECT coalesce((SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1), 1) AS e', [u], on)).e);
const statusOf = async (m, on = c) => (await one('SELECT status FROM public.memories WHERE id = $1', [m], on))?.status;
const filter = async (fn, u, kind, ids, on = c) => (await server(`SELECT subject_id FROM public.${fn}($1, $2, $3)`, [u, kind, ids], on)).map((r) => r.subject_id).sort();
const runOf = async (u, kind, id) => one('SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id], c);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const settle = (promise) => promise.then((value) => ({ ok: true, value }), (error) => ({ ok: false, code: error.code, message: error.message, detail: error.detail }));
async function waitsOnLock(client) {
  const pid = pids.get(client);
  for (let i = 0; i < 100; i += 1) {
    if ((await one("SELECT wait_event_type = 'Lock' AS w FROM pg_stat_activity WHERE pid = $1", [pid], c))?.w === true) return true;
    await sleep(20);
  }
  return false;
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** A function rewritten from its live definition inside the caller's open transaction (rolled back by the caller). */
async function rewrite(fn, mutate, on = a) {
  const def = (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [fn], on)).d.replace(/\r\n/gu, '\n');
  const weakened = mutate(def);
  assert.notEqual(weakened, def, `the weakening of ${fn} matched nothing, so nothing would be proven`);
  await on.query(weakened);
}

// ------------------------------------------------------------------------------------------------------------ fixtures
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
async function removeText() {
  if (!textInstalled) return;
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
  await q('COMMIT');
  textInstalled = false;
}
/**
 * A person; `granted` gives the cognitive consent (the synthetic text), `mode` an activation mode for the 0243 index. Once
 * the synthetic text is installed every new person is granted (an installed catalogue bars a person who has not consented).
 */
async function person({ granted = false, mode = null } = {}) {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  if (granted || textInstalled) {
    await installText();
    assert.equal((await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [id, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  }
  if (mode) {
    assert.equal((await one("SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'VERIFY_0249')", [id, RESP, mode])).outcome, 'CHANGED');
  }
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function userTurn(u, s, status = 'COMPLETED') {
  const id = randomUUID();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
           VALUES ($1, $2, $3, 'USER', $4, 'synthetic fixture turn', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', CASE WHEN $4 = 'COMPLETED' THEN clock_timestamp() END)`,
  [id, s, u, status]);
  return id;
}
let serial = 0;
async function memory(u, content = null) {
  const id = randomUUID();
  serial += 1;
  await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u, content ?? `synthetic fixture memory ${serial}`]);
  return id;
}
/** A Reading citing `supporting` Memories (0243's fixture shape; inserted as the owner, triggers suspended). */
async function reading(u, supporting) {
  const id = randomUUID();
  serial += 1;
  await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids)
           VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'SYSTEM_GENERATED', 'CANDIDATE', $4)`,
  [id, u, `synthetic reading ${serial}`, supporting.map((m) => `memory:${m}`)]));
  return id;
}
/** A named topic (0237's / 0243's fixture) and a Reading bound to it. */
async function topicBinding(u, s, hypothesis) {
  const [id, focus, handle, turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x')", [turn, s, u]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), 1)`, [unit, u, s, turn, batch]);
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, 1, 1)`, [focus, u, s, handle, unit]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, 1, 2, 'TE-01')`, [id, u, focus, s, unit]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, 'synthetic topic', 'probe-v1')", [id, u]);
    await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
             VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, 1, 1)`, [u, s, id, hypothesis]);
  });
  return id;
}
const V2 = 'SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)';
const v2Args = (u, s, turn, { outcome = 'FORGOTTEN', target = null, candidates = [], answers = null } = {}) => [s, u, turn, randomUUID(), 'FORGET', outcome,
  target, null, null, null, null, null, null, candidates, answers, null, null, `reply:${outcome}`, outcome === 'FORGOTTEN' ? 'reply:TARGET_CHANGED' : null, null,
  randomUUID(), null, null];
/** The product function exactly as the API calls it (service_role), on `on`, inside whatever transaction `on` has open. */
const finalize = async (u, s, turn, options = {}, on = a) => (await server(V2, v2Args(u, s, turn, options), on)).map((r) => r.outcome);
/** A typed FORGET of `m` on a fresh GENERATING turn, autocommit. Returns { turn, deletion }. */
async function forget(u, s, m, on = a) {
  const turn = await userTurn(u, s, 'GENERATING');
  assert.deepEqual(await finalize(u, s, turn, { target: m }, on), ['FORGOTTEN']);
  return { turn, deletion: (await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [turn], c)).id };
}
/** A post-response analysis run of a turn (0244's fixture). */
async function execution(u, s, turn) {
  const id = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'RUNNING', 'RECEIVED')`, [id, u, s, turn]);
  return id;
}
/** A RUNNING, FENCED execution at attempt 1 with MEMORY_WRITE and the capture claimed (verify-0229's fixture). */
async function fencedExecution(u, s, turn) {
  const id = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0249', 1)`,
  [id, randomUUID(), u, s, turn]);
  await q('INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES ($1)', [id]);
  for (const key of ['MEMORY_WRITE', 'UNDERSTANDING_CAPTURE_PROVIDER']) {
    assert.equal((await server('SELECT public.claim_post_response_intelligence_effect_v2($1, $2, 1) AS ok', [id, key]))[0].ok, true, `the fenced ${key} claim`);
  }
  return id;
}
const V6 = `SELECT public.complete_post_response_personal_capture_v6($1, $2::uuid[], $3::text[], $4::text[], $5::double precision[], $6::timestamptz[],
  $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::uuid[], $13::text[], $14::text[], $15::uuid[], $16::text[], $17::uuid[], $18::uuid[],
  $19::uuid[], $20::uuid[], $21::uuid[], $22::text[], $23::text[], $24::double precision[], $25::text[], $26::text[], $27::text[], $28::text[], $29::uuid[],
  $30::integer) AS answer`;
const forgetArgs = (exec, forgetIds) => [exec, [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], forgetIds, [], [], [], [], [], [], [], [], [], [], 1];
const captureForget = async (exec, ids, on = a) => (await server(V6, forgetArgs(exec, ids), on))[0].answer;
/** An analysis write of the run `exec` naming Memory `m` (0236's fenced memory_retrieval_terms), in `on`'s OPEN transaction. */
async function fencedWrite(on, exec, u, m, term = 'synthetic-term') {
  await on.query("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${exec}:1`]);
  await on.query('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [m, u, term]);
}
/** The same write as a probe: inside its own transaction on `a`, rolled back; answers whether the fence refused it. */
async function probeWrite(exec, u, table, column, id, term = 'late-synthetic') {
  await q('BEGIN');
  try {
    await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${exec}:1`]);
    await q('SAVEPOINT w');
    try {
      await q(`INSERT INTO public.${table} (${column}, user_id, term) VALUES ($1, $2, $3)`, [id, u, term]);
      return { refused: false };
    } catch (e) {
      await q('ROLLBACK TO SAVEPOINT w');
      return { refused: true, code: e.code, message: e.message, detail: e.detail };
    }
  } finally { await q('ROLLBACK'); }
}
/** The World Semantic Clock of the person, held by `on` (as a writer's historical capture holds it), in `on`'s open transaction. */
const holdWorldClock = (on, u) => on.query('SELECT * FROM public.historical_capture_begin_v1($1, NULL, false)', [u]);
/** The worker's cycle (its two database functions): claim, then bounded passes until the database says the run is done. */
async function workerErases(run) {
  const claimed = (await server('SELECT run_id FROM public.server_claim_cognitive_erasures_v1(500)')).map((r) => r.run_id);
  assert.ok(claimed.includes(run), 'the worker claims the run the FORGET opened');
  for (let i = 0; i < 60; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, 11]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r.outcome;
  }
  throw new Error('the erasure did not finish in 60 passes');
}
// The 0243 index: a 768-dimension fixture vector at cosine `cos` to the query axis.
function vec(cos) {
  const v = new Array(DIMS).fill(0);
  v[0] = cos;
  v[1] = Math.sqrt(Math.max(0, 1 - cos * cos));
  return v;
}
const QUERY = (() => { const v = new Array(DIMS).fill(0); v[0] = 1; return v; })();
async function index(u, kind, id, vector, epoch = null) {
  const digest = (await one('SELECT content_sha256 FROM cognition_private.knowledge_items_v1($1, $2, $3)', [u, kind, id]))?.content_sha256 ?? '0'.repeat(64);
  return (await server('SELECT outcome FROM public.server_record_knowledge_embedding_v1($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [u, RESP, epoch ?? await epochOf(u), kind, id, MODEL, DIMS, digest, vector]))[0].outcome;
}
/** The unified retrieval's candidates for a query equal to `query` (the item indexed with it is the nearest). */
const retrieve = async (u, query = QUERY) => (await server('SELECT item_kind, item_id FROM public.server_unified_retrieval_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
  [u, RESP, [], query, MODEL, DIMS, null, null, null, null, 32], c)).map((r) => r.item_id);
/** Which of `items` ([id, vector]) the retrieval supplies, each asked with its own vector. */
const retrievable = async (u, items) => {
  const out = [];
  for (const [id, v] of items) if ((await retrieve(u, v)).includes(id)) out.push(id);
  return out.sort();
};
/** Server-wide deadlocks counted for this database so far (each backend's pending statistics flushed first). */
async function deadlocks() {
  for (const client of [a, b, c]) { await client.query('SELECT pg_stat_force_next_flush()'); await client.query('SELECT 1'); }
  await sleep(50);
  await c.query('SELECT pg_stat_clear_snapshot()');
  return Number((await one('SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()', [], c)).deadlocks);
}

// ------------------------------------------------------------------------------------------------------------------- C0
async function catalogue(report) {
  await report.section('C0 catalogue: bounds, the two deferred bindings, the cores (live body + one marked line), the entry points, 0244 retired, the read-fence primitives, default-deny', async () => {
    const bounds = await one(`SELECT cognition_private.deletion_lock_wait_v1() AS w, cognition_private.deletion_attempts_v1() AS n,
      current_setting('deadlock_timeout') AS d, extract(epoch FROM cognition_private.deletion_lock_wait_v1()::interval) * 1000 AS wms,
      extract(epoch FROM current_setting('deadlock_timeout')::interval) * 1000 AS dms`);
    assert.equal(bounds.w, '200ms');
    assert.equal(bounds.n, 40);
    assert.ok(Number(bounds.wms) < Number(bounds.dms), `every bounded wait (${bounds.w}) ends before PostgreSQL's deadlock detector looks (${bounds.d})`);
    const triggers = await rows(`SELECT t.tgrelid::regclass::text AS rel, t.tgname, t.tgenabled, t.tgdeferrable, t.tginitdeferred, pg_get_triggerdef(t.oid) AS def
      FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgfoid = 'cognition_private.bind_person_deletion_v1()'::regprocedure ORDER BY 1`);
    assert.deepEqual(triggers.map((t) => [t.rel, t.tgname, t.tgenabled, t.tgdeferrable, t.tginitdeferred]), [
      ['background_memory_commands', 'background_memory_commands_cognition_forget_binds', 'O', true, true],
      ['memory_control_commands', 'memory_control_commands_cognition_forget_binds', 'O', true, true]], 'two deferred bindings, enabled');
    assert.match(triggers[0].def, /WHEN \(\(\(new\.kind = 'FORGET'::text\) AND \(new\.target_memory_id IS NOT NULL\)\)\)/u);
    assert.match(triggers[1].def, /WHEN \(\(\(new\.kind = 'FORGET'::text\) AND \(new\.outcome = 'FORGOTTEN'::text\) AND \(new\.target_memory_id IS NOT NULL\)\)\)/u);
    for (const [core, pin] of [[FINALIZE_CORE_V2, PIN_FINALIZE_V2], [CAPTURE_CORE_V6, PIN_CAPTURE_V6]]) {
      const r = await one(`SELECT p.prosrc, p.prosecdef d, pg_get_userbyid(p.proowner) o, p.proconfig cfg, p.proacl::text acl,
        has_function_privilege('service_role', p.oid, 'EXECUTE') s, has_function_privilege('authenticated', p.oid, 'EXECUTE') au,
        has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p WHERE p.oid = $1::regprocedure`, [core]);
      assert.deepEqual([r.d, r.o, r.cfg, r.s, r.au, r.an], [true, 'postgres', ['search_path=""'], false, false, false], `${core}: definer, owner-only`);
      const marked = r.prosrc.split('\n').filter((line) => line.includes(FORGET_ATOMICITY_MARK));
      assert.equal(marked.length, 1, `${core}: exactly one marked line`);
      assert.match(marked[0], /^ {2}IF .* THEN PERFORM cognition_private\.begin_person_deletion_v1\(.*\); END IF; -- ISR-01 0249 DEC-11: the person's lock FIRST$/u);
      assert.equal((await one('SELECT md5($1) AS h', [withoutForgetAtomicityLine(r.prosrc)])).h, pin, `${core}: the live body byte for byte, the marked line removed`);
    }
    for (const [entry, core] of [[FINALIZE_V2, 'server_finalize_memory_control_turn_core_v2('], [CAPTURE_V6, 'complete_post_response_personal_capture_core_v6(']]) {
      const r = await one(`SELECT p.prosrc, p.prosecdef d, pg_get_userbyid(p.proowner) o, p.proconfig cfg,
        has_function_privilege('service_role', p.oid, 'EXECUTE') s, has_function_privilege('authenticated', p.oid, 'EXECUTE') au,
        has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p WHERE p.oid = $1::regprocedure`, [entry]);
      assert.deepEqual([r.d, r.o, r.cfg, r.s, r.au, r.an], [true, 'postgres', ['search_path=""'], true, false, false], `${entry}: the server channel, unchanged`);
      assert.equal(r.prosrc.split(core).length - 1, 1, `${entry} runs its core once per attempt`);
      assert.match(r.prosrc, /EXCEPTION WHEN lock_not_available OR deadlock_detected THEN/u, `${entry}: retried whole on a bounded wait / a deadlock refusal`);
      assert.match(r.prosrc, /cognition_private\.deletion_attempts_v1\(\)/u);
    }
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('server_record_person_deletions_v1', 'server_pending_person_deletions_v1')`), [], '0244\'s after-commit entry points are dropped');
    assert.equal(await count('SELECT count(*) FROM cognition_private.pending_person_deletions_v1(NULL, NULL)'), 0, 'no committed FORGET is unbound');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259 is
    // applied both primitives are defined over the set-based relation barred_set_v1, which carries 0249's marked line once; the
    // pin then holds for the live body with exactly 0259's counted edit undone.
    const setBased = await setBasedBar0259Applied(rows);
    if (setBased) {
      const { prosrc } = await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', ['cognition_private.barred_set_v1(uuid)']);
      assert.match(withoutForgetAtomicityLine(prosrc), /barred_subjects_v1\(p_user_id\)/u, 'barred_set_v1: exactly one marked line (the derived Readings)');
    }
    for (const [fn, pin] of [[READING_BARRED, PIN_READING_BARRED], [BARRED_IDS, PIN_BARRED_IDS]]) {
      const live = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [fn])).prosrc;
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259
      // is applied the body before 0259 is the live body with exactly 0259's counted edit undone; the rest is checked as before.
      const prosrc = setBased ? reverse0259(live.replace(/\r\n/gu, '\n'), fn) : live;
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): 0255
      // appends one marked line to each primitive (a Reading excluded as an unstated sensitive inference is barred); that line
      // is removed before the pin, so the pin still proves 0236's body + 0247's edit + 0249's one marked line exactly.
      const lines0255 = prosrc.replace(/\r\n/gu, '\n').split('\n');
      assert.ok(lines0255.filter((l) => l.includes('ISR-01 0255 B-4')).length <= 1, `${fn}: at most one 0255 line`);
      // 0256's counted edit (B-2 / DEC-14) is reversed after it (without0256, above).
      const h = (await one('SELECT md5($1) AS h', [withoutForgetAtomicityLine(without0256(lines0255.filter((l) => !l.includes('ISR-01 0255 B-4')).join('\n')))])).h;
      assert.ok(h === pin || (fn === BARRED_IDS && h === PIN_BARRED_IDS_AFTER_0247), `${fn}: 0236's body (with 0247's counted edit where present) plus exactly one marked line`);
      assert.match(prosrc, /readings_resting_on_barred_memories_v1\(p_user_id\)/u);
    }
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal (the DEC-12 operator act included)');
    for (const fn of ['cognition_private.begin_person_deletion_v1(uuid)', 'cognition_private.bind_person_deletion_v1()',
      'cognition_private.operator_bind_historical_forget_tombstones_v1(boolean,integer)', 'cognition_private.historical_forget_tombstones_v1()']) {
      const r = await one('SELECT prosecdef d, pg_get_userbyid(proowner) o, proconfig cfg FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([r.d, r.o, r.cfg], [true, 'postgres', ['search_path=""']], `${fn}: definer, postgres, pinned search_path`);
    }
  });
}

// --------------------------------------------------------------------------------------------------------- A1 ... A4
async function atomicity(report) {
  await report.section('A1 ATOMIC typed FORGET: invisible until its commit; at the commit the mark, the act, the epoch and the erasure run - no worker, no second call; a ROLLBACK leaves nothing', async () => {
    const u = await person();
    const s = await newSession(u);
    const [m, kept] = [await memory(u), await memory(u)];
    // ROLLBACK first: nothing of it remains.
    let turn = await userTurn(u, s, 'GENERATING');
    await q('BEGIN');
    assert.deepEqual(await finalize(u, s, turn, { target: m }), ['FORGOTTEN']);
    await q('ROLLBACK');
    assert.deepEqual([await statusOf(m), await marksOf(u), await epochOf(u)], ['ACTIVE', [], 1], 'a rolled-back FORGET binds nothing');
    // Inside the deleting transaction another session sees nothing of it.
    turn = await userTurn(u, s, 'GENERATING');
    await q('BEGIN');
    assert.deepEqual(await finalize(u, s, turn, { target: m }), ['FORGOTTEN']);
    assert.deepEqual([await statusOf(m), await marksOf(u), await epochOf(u)], ['ACTIVE', [], 1], 'before its commit: neither the delete nor the mark');
    assert.deepEqual(await filter('server_cognition_read_filter_v1', u, 'MEMORY', [m, kept]), [m, kept].sort());
    await q('COMMIT');
    const deletion = (await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [turn], c)).id;
    // At the commit, all of it - with no worker cycle and no second call.
    assert.equal(await statusOf(m), 'DELETED');
    assert.deepEqual(await marksOf(u), [{ subject_kind: 'MEMORY', subject_id: m, command_id: deletion, reason: 'OWNER_DELETION' }], 'the mark, under the FORGET row\'s id');
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1 AND act = 'SUPPRESS' AND command_id = $2", [u, deletion]), 1, 'the person\'s act');
    assert.equal(await epochOf(u), 2, 'the epoch advanced in the same commit');
    assert.equal((await runOf(u, 'MEMORY', m))?.state, 'PENDING', 'the OWNER_DELETION erasure run opened in the same commit');
    assert.deepEqual(await filter('server_cognition_read_filter_v1', u, 'MEMORY', [m, kept]), [kept]);
    assert.deepEqual(await filter('server_cognition_suppression_filter_v1', u, 'MEMORY', [m, kept]), [kept]);
    // A repeat of the same command is 0235's replay: no second act.
    assert.equal((await server('SELECT outcome FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, deletion, 'MEMORY', [m]]))[0].outcome, 'SUPPRESSED');
    assert.deepEqual([await epochOf(u), await count("SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1 AND act = 'SUPPRESS'", [u])], [2, 1]);
    evidence.A1 = { epochAfter: 2, run: 'PENDING', worker: 'not run' };
  });

  await report.section('A2 the two-step FORGET binds the answering turn\'s deletion only', async () => {
    const u = await person();
    const s = await newSession(u);
    const [m1, m2] = [await memory(u), await memory(u)];
    const question = await userTurn(u, s, 'GENERATING');
    assert.deepEqual(await finalize(u, s, question, { outcome: 'CLARIFICATION_REQUIRED', candidates: [m1, m2] }), ['CLARIFICATION_REQUIRED']);
    assert.deepEqual([await marksOf(u), await epochOf(u)], [[], 1], 'the question deletes nothing and binds nothing');
    const asked = (await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [question], c)).id;
    const answer = await userTurn(u, s, 'GENERATING');
    assert.deepEqual(await finalize(u, s, answer, { target: m2, answers: asked }), ['FORGOTTEN']);
    const deleting = (await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [answer], c)).id;
    assert.deepEqual(await marksOf(u), [{ subject_kind: 'MEMORY', subject_id: m2, command_id: deleting, reason: 'OWNER_DELETION' }]);
    assert.equal(await statusOf(m1), 'ACTIVE');
  });

  await report.section('A3 the capture\'s recognised FORGET (v6 -> v4) binds in the capture\'s transaction', async () => {
    const u = await person();
    const s = await newSession(u);
    const m = await memory(u);
    const turn = await userTurn(u, s);
    const exec = await fencedExecution(u, s, turn);
    await q('BEGIN');
    const answer = await captureForget(exec, [m]);
    assert.deepEqual([await statusOf(m), await marksOf(u)], ['ACTIVE', []], 'nothing visible before the capture commits');
    await q('COMMIT');
    assert.notEqual(answer, 'NO_OP', `the capture ran (${answer})`);
    const recorded = await one("SELECT id FROM public.background_memory_commands WHERE execution_id = $1 AND kind = 'FORGET' AND target_memory_id = $2", [exec, m], c);
    assert.ok(recorded, 'the capture recorded its FORGET');
    assert.equal(await statusOf(m), 'DELETED');
    assert.deepEqual(await marksOf(u), [{ subject_kind: 'MEMORY', subject_id: m, command_id: recorded.id, reason: 'OWNER_DELETION' }], 'bound at the capture\'s commit');
    assert.equal((await runOf(u, 'MEMORY', m))?.state, 'PENDING');
    evidence.A3 = { answer };
  });

  await report.section('A4 every writer of a FORGET record binds the same way: a direct FORGET record, a direct record of the capture\'s kind', async () => {
    const u = await person();
    const s = await newSession(u);
    const [m1, m2] = [await memory(u), await memory(u)];
    const turn = await userTurn(u, s);
    const exec = await execution(u, s, turn);
    const [id1, id2] = [randomUUID(), randomUUID()];
    await q('BEGIN');
    await q(`INSERT INTO public.background_memory_commands (id, user_id, session_id, source_turn_id, execution_id, kind, target_memory_id)
             VALUES ($1, $2, $3, $4, $5, 'FORGET', $6)`, [id1, u, s, turn, exec, m1]);
    await q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [m1]);
    await q('COMMIT');
    const turn2 = await userTurn(u, s, 'GENERATING');
    await q('BEGIN');
    await q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [m2]);
    await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, target_memory_id)
             VALUES ($1, $2, $3, $4, 'FORGET', 'FORGOTTEN', $5)`, [id2, u, s, turn2, m2]).catch(async (e) => { await q('ROLLBACK'); throw e; });
    await q('COMMIT');
    assert.deepEqual((await marksOf(u)).map((x) => [x.subject_id, x.command_id]).sort(), [[m1, id1], [m2, id2]].sort(), 'each record bound under its own id');
  });
}

// ------------------------------------------------------------------------------------------------------------------- I1
async function immediate(report) {
  await report.section('I1 IMMEDIATE PREVENTION at the commit: reads (Memory, derived Readings, the 0243 index), late writes refused, an unrelated write proceeds; then the worker erases exactly what was barred', async () => {
    const u = await person({ granted: true, mode: 'SHADOW' });
    const s = await newSession(u);
    const [m, other] = [await memory(u), await memory(u)];
    const onlyOnM = await reading(u, [m]);
    const alsoOther = await reading(u, [m, other]);
    const bound = await reading(u, [m]);
    await topicBinding(u, s, bound);
    const indexed = [['MEMORY_ITEM', m, vec(0.9)], ['MEMORY_ITEM', other, vec(0.5)], ['READING', onlyOnM, vec(0.1)], ['READING', alsoOther, vec(-0.4)]];
    for (const [kind, id, v] of indexed) assert.equal(await index(u, kind, id, v), 'RECORDED', `${kind} indexed`);
    const items = indexed.map(([, id, v]) => [id, v]);
    const before = await userTurn(u, s);
    const inFlight = await execution(u, s, before);
    assert.deepEqual(await retrievable(u, items), [m, other, onlyOnM, alsoOther].sort(), 'before: everything is retrievable');
    const epochBefore = await epochOf(u);

    const { deletion } = await forget(u, s, m);
    assert.ok(deletion);
    // The Memory, from the commit, everywhere.
    assert.equal(await statusOf(m), 'DELETED');
    assert.deepEqual(await filter('server_cognition_read_filter_v1', u, 'MEMORY', [m, other]), [other], 'the read filter (use)');
    assert.deepEqual(await filter('server_cognition_suppression_filter_v1', u, 'MEMORY', [m, other]), [other], 'the owner\'s view');
    // Derived knowledge at once: the Reading resting only on it is barred; one with remaining support is not.
    const barredReadings = (await one(`SELECT ${BARRED_IDS.replace('(uuid,text)', '')}($1, 'READING') AS ids`, [u], c)).ids.sort();
    assert.deepEqual(barredReadings, [onlyOnM], 'barred ids (the reading context, thread knowledge, the personal world, Replay analysis)');
    const rb = async (h) => (await one(`SELECT ${READING_BARRED.replace('(uuid,uuid)', '')}($1, $2) AS b`, [u, h], c)).b;
    assert.deepEqual([await rb(onlyOnM), await rb(alsoOther), await rb(bound)], [true, false, false], 'reading_barred_v1 (the write fence and item reads)');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0301; declared): the bar is unchanged (above: the Reading bound to a live topic is not barred), and what
    // is SUPPLIED to an analysis is narrower: a Reading whose every support was forgotten is not given to a model, bound or not.
    // RE-ANCHORED by Stage 6A (0307, QAN-BL-INTEL-47; declared): and one forgotten support is enough, so the one with another support is not given either. The bar stays.
    const withheld = await forgottenSupport0307Applied(rows);
    const supplied = withheld ? [] : (await forgottenEvidence0301Applied(rows)) ? [alsoOther] : [alsoOther, bound].sort();
    assert.deepEqual(await filter('server_cognition_read_filter_v1', u, 'READING', [onlyOnM, alsoOther, bound]), supplied, 'the READING read filter');
    assert.deepEqual(await retrievable(u, items), (withheld ? [other] : [other, alsoOther]).sort(), 'the unified retrieval (0243 knowledge_embeddings) drops the Memory and the Reading resting on it');
    // Late results: refused.
    const late = await probeWrite(inFlight, u, 'memory_retrieval_terms', 'memory_id', m);
    assert.deepEqual([late.refused, late.code, late.detail], [true, 'PT409', 'DISCARD_CONSENT_CHANGED'], 'the in-flight analysis of an earlier turn is refused (its epoch)');
    const lateOther = await probeWrite(inFlight, u, 'memory_retrieval_terms', 'memory_id', other);
    assert.equal(lateOther.refused, true, 'any late result of work begun before the FORGET is refused (0236, conservative)');
    const after = await userTurn(u, s);
    const fresh = await execution(u, s, after);
    const naming = await probeWrite(fresh, u, 'memory_retrieval_terms', 'memory_id', m);
    assert.deepEqual([naming.refused, naming.detail], [true, 'DISCARD_SUPPRESSED'], 'new work naming the Memory meets its mark');
    const namingReading = await probeWrite(fresh, u, 'reading_retrieval_terms', 'hypothesis_id', onlyOnM);
    assert.deepEqual([namingReading.refused, namingReading.detail], [true, 'DISCARD_SUPPRESSED'], 'new work naming the derived Reading is refused');
    assert.equal(await index(u, 'MEMORY_ITEM', m, vec(0.9)), 'DISCARDED_SUPPRESSED', 'the embedding writer refuses the Memory');
    assert.equal(await index(u, 'READING', onlyOnM, vec(0.7)), 'DISCARDED_SUPPRESSED', 'and the derived Reading');
    assert.equal(await index(u, 'MEMORY_ITEM', other, null, epochBefore), 'DISCARDED_CONSENT_CHANGED', 'a vector computed before the FORGET is refused');
    // NEGATIVE CONTROL of the fence's scope: an unrelated write of new work proceeds.
    assert.equal((await probeWrite(fresh, u, 'memory_retrieval_terms', 'memory_id', other)).refused, false, 'an unrelated write after the FORGET proceeds');
    assert.equal((await probeWrite(fresh, u, 'reading_retrieval_terms', 'hypothesis_id', alsoOther)).refused, false, 'and a still-supported Reading is writable');

    // Only now the worker: it erases exactly what was barred (0237's multi-source rule agrees with the immediate bar).
    assert.equal(await workerErases((await runOf(u, 'MEMORY', m)).id), 'ERASED');
    assert.deepEqual([await has('public.memories', m), await has('public.hypotheses', onlyOnM), await has('public.hypotheses', alsoOther),
      await has('public.hypotheses', bound), await has('public.memories', other)], [false, false, true, true, true], 'erased: the Memory and the Reading resting only on it; kept: the rest');
    assert.equal(await count('SELECT count(*) FROM cognition_private.knowledge_embeddings WHERE user_id = $1 AND item_id = ANY ($2)', [u, [m, onlyOnM]]), 0, 'their vectors are erased');
    evidence.I1 = { barredReadings: barredReadings.length, retrievableAfter: 2 };
  });
}

// ---------------------------------------------------------------------------------------------------------------- races
/** R1's shape: `b` (a writer) holds the World clock, the FORGET starts on `a`, then `b` reaches its fence. */
async function raceWriterHoldsClock(u, s, m, other, inFlight) {
  const turn = await userTurn(u, s, 'GENERATING');
  await b.query('BEGIN');
  try {
    await holdWorldClock(b, u);
    const forgetting = settle(finalize(u, s, turn, { target: m }));
    assert.ok(await waitsOnLock(a), 'the FORGET waits for the World clock the writer holds');
    const t0 = Date.now();
    await fencedWrite(b, inFlight, u, other);
    const writerWaited = Date.now() - t0;
    await b.query('COMMIT');
    return { forgot: await forgetting, writerWaited, turn };
  } catch (e) { await b.query('ROLLBACK').catch(() => undefined); throw e; }
}
/** R2's shape: `b` (a writer) reaches its fence first (the person's lock shared), the FORGET starts, then `b` needs the World clock. */
async function raceWriterFencesFirst(u, s, m, other, inFlight, { forgetting: start = null } = {}) {
  const turn = await userTurn(u, s, 'GENERATING');
  await b.query('BEGIN');
  try {
    await fencedWrite(b, inFlight, u, other);
    const forgetting = settle(start ? start(turn) : finalize(u, s, turn, { target: m }));
    assert.ok(await waitsOnLock(a), 'the FORGET waits for the person\'s lock the writer holds shared');
    const writer = await settle(holdWorldClock(b, u));
    if (writer.ok) await b.query('COMMIT'); else await b.query('ROLLBACK');
    return { forgot: await forgetting, writer, turn };
  } catch (e) { await b.query('ROLLBACK').catch(() => undefined); throw e; }
}
async function raceFixture() {
  const u = await person();
  const s = await newSession(u);
  const [m, other] = [await memory(u), await memory(u)];
  const inFlight = await execution(u, s, await userTurn(u, s));
  return { u, s, m, other, inFlight };
}

async function races(report) {
  const deadlocksAtStart = await deadlocks();
  await report.section('R1 RACE writer (World clock, then its fence) vs FORGET: no 40P01, both commit, the FORGET bound', async () => {
    const { u, s, m, other, inFlight } = await raceFixture();
    const r = await raceWriterHoldsClock(u, s, m, other, inFlight);
    assert.deepEqual(r.forgot, { ok: true, value: ['FORGOTTEN'] }, 'the FORGET completed (retried whole, never lost)');
    assert.equal(await count('SELECT count(*) FROM public.memory_retrieval_terms WHERE memory_id = $1', [other]), 1, 'the writer\'s analysis committed (it was first)');
    assert.equal((await marksOf(u)).length, 1, 'the FORGET bound at its own commit');
    evidence.R1 = { writerWaitedMs: r.writerWaited };
  });

  await report.section('R2 RACE writer (its fence, then the World clock) vs FORGET: the FORGET holds nothing before the person\'s lock - no cycle, both commit', async () => {
    const { u, s, m, other, inFlight } = await raceFixture();
    const r = await raceWriterFencesFirst(u, s, m, other, inFlight);
    assert.equal(r.writer.ok, true, 'the writer took the World clock without waiting for the FORGET');
    assert.deepEqual(r.forgot, { ok: true, value: ['FORGOTTEN'] });
    assert.equal((await marksOf(u)).length, 1);
  });

  await report.section('R3 RACE FORGET first: the writer waits for it, then meets the fence - refused, the FORGET never lost', async () => {
    const { u, s, m, other, inFlight } = await raceFixture();
    const turn = await userTurn(u, s, 'GENERATING');
    await q('BEGIN');
    assert.deepEqual(await finalize(u, s, turn, { target: m }), ['FORGOTTEN']);
    await b.query('BEGIN');
    try {
      const clock = settle(holdWorldClock(b, u));
      assert.ok(await waitsOnLock(b), 'the writer waits for the FORGET\'s World clock');
      await q('COMMIT');
      assert.equal((await clock).ok, true);
      await b.query('SAVEPOINT w');
      const write = await settle(fencedWrite(b, inFlight, u, other));
      assert.deepEqual([write.ok, write.code, write.detail], [false, 'PT409', 'DISCARD_CONSENT_CHANGED'], 'the late result is refused'); // 0268: the fence's controlled PT409
    } finally { await b.query('ROLLBACK'); }
    assert.equal((await marksOf(u)).length, 1, 'the FORGET bound');
  });

  await report.section('R4 RACE with the consent withdrawal, both orders: both acts commit, no deadlock, the FORGET bound', async () => {
    for (const order of ['WITHDRAW_FIRST', 'FORGET_FIRST']) {
      const u = await person({ granted: true });
      const s = await newSession(u);
      const m = await memory(u);
      const turn = await userTurn(u, s, 'GENERATING');
      let withdrawal;
      let forgot;
      if (order === 'WITHDRAW_FIRST') {
        await b.query('BEGIN');
        assert.equal((await rows('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [u, randomUUID()], b))[0].outcome, 'WITHDRAWN');
        forgot = settle(finalize(u, s, turn, { target: m }));
        assert.ok(await waitsOnLock(a), `${order}: the FORGET waits for the person's lock`);
        await sleep(300);
        await b.query('COMMIT');
        forgot = await forgot;
        withdrawal = 'WITHDRAWN';
      } else {
        await q('BEGIN');
        assert.deepEqual(await finalize(u, s, turn, { target: m }), ['FORGOTTEN']);
        const w = settle(rows('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [u, randomUUID()], b));
        await sleep(300);
        await q('COMMIT');
        forgot = { ok: true, value: ['FORGOTTEN'] };
        const done = await w;
        assert.equal(done.ok, true, `${order}: ${done.message}`);
        withdrawal = done.value[0].outcome;
      }
      assert.deepEqual(forgot, { ok: true, value: ['FORGOTTEN'] }, `${order}: the FORGET completed`);
      assert.equal(withdrawal, 'WITHDRAWN', `${order}: the withdrawal completed`);
      assert.equal((await one('SELECT consent_state FROM cognition_private.consent_heads WHERE user_id = $1', [u], c)).consent_state, 'WITHDRAWN');
      assert.equal((await marksOf(u)).length, 1, `${order}: the FORGET bound`);
      assert.equal(await statusOf(m), 'DELETED');
    }
  });

  await report.section('R5 RACE the capture\'s FORGET vs a Session-clock holder that then fences: no 40P01, both commit, bound', async () => {
    const u = await person();
    const s = await newSession(u);
    const [m, other] = [await memory(u), await memory(u)];
    const inFlight = await execution(u, s, await userTurn(u, s));
    const exec = await fencedExecution(u, s, await userTurn(u, s));
    const clock = await one('SELECT count(*)::int AS n FROM public.session_semantic_clocks WHERE session_id = $1', [s]);
    await b.query('BEGIN');
    let capture;
    try {
      await b.query('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [u, s]);
      await holdWorldClock(b, u);
      capture = settle(captureForget(exec, [m]));
      assert.ok(await waitsOnLock(a), 'the capture\'s FORGET waits for the clock the writer holds');
      await fencedWrite(b, inFlight, u, other);
      await b.query('COMMIT');
    } catch (e) { await b.query('ROLLBACK').catch(() => undefined); throw e; }
    const done = await capture;
    assert.equal(done.ok, true, `the capture completed: ${done.message ?? ''}`);
    assert.equal((await marksOf(u)).length, 1, 'bound');
    assert.equal(await statusOf(m), 'DELETED');
    evidence.R5 = { sessionClock: clock.n, answer: done.value };
  });

  await report.section('R6 REPEATED: R1 and R2 alternately, every FORGET bound, no deadlock anywhere', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { u, s, m, other, inFlight } = await raceFixture();
      const r = i % 2 === 0 ? await raceWriterHoldsClock(u, s, m, other, inFlight) : await raceWriterFencesFirst(u, s, m, other, inFlight);
      assert.deepEqual(r.forgot, { ok: true, value: ['FORGOTTEN'] }, `round ${i}`);
      assert.equal((await marksOf(u)).length, 1, `round ${i}: bound`);
    }
    const total = await deadlocks();
    assert.equal(total - deadlocksAtStart, 0, 'PostgreSQL detected no deadlock in R1 ... R6');
    evidence.deadlocksR1toR6 = total - deadlocksAtStart;
  });
}

// ------------------------------------------------------------------------------------------------------------- controls
async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL (the bound): waits unbounded and the retry off - the R1 race deadlocks (40P01)', async () => {
    const { u, s, m, other, inFlight } = await raceFixture();
    const before = await deadlocks();
    await q('BEGIN');
    try {
      await rewrite('cognition_private.deletion_lock_wait_v1()', (d) => d.replace("'200ms'::text", "'30s'::text"));
      await rewrite('cognition_private.deletion_attempts_v1()', (d) => d.replace('SELECT 40', 'SELECT 1'));
      const turn = await userTurn(u, s, 'GENERATING');
      await b.query('BEGIN');
      await holdWorldClock(b, u);
      const forgetting = settle(finalize(u, s, turn, { target: m }));
      assert.ok(await waitsOnLock(a));
      const writer = settle(fencedWrite(b, inFlight, u, other));
      const forgot = await forgetting;
      assert.deepEqual([forgot.ok, forgot.code], [false, '40P01'], `without the bound the two wait for each other: ${forgot.message}`);
      assert.equal((await writer).ok, true, 'the writer proceeds once the FORGET is aborted');
    } finally { await q('ROLLBACK'); await b.query('ROLLBACK'); }
    assert.ok(await deadlocks() > before, 'PostgreSQL counted the deadlock');
  });

  await report.section('N2 NEGATIVE CONTROL (the whole retry): the retry off, the bound kept - the R1 FORGET fails (55P03)', async () => {
    const { u, s, m, other, inFlight } = await raceFixture();
    await q('BEGIN');
    try {
      await rewrite('cognition_private.deletion_attempts_v1()', (d) => d.replace('SELECT 40', 'SELECT 1'));
      const turn = await userTurn(u, s, 'GENERATING');
      await b.query('BEGIN');
      await holdWorldClock(b, u);
      const forgot = await settle(finalize(u, s, turn, { target: m }));
      assert.deepEqual([forgot.ok, forgot.code], [false, '55P03'], 'one bounded attempt alone is refused while the writer holds the clock');
      await fencedWrite(b, inFlight, u, other);
    } finally { await q('ROLLBACK'); await b.query('ROLLBACK'); }
  });

  await report.section('N3 NEGATIVE CONTROL (the person\'s lock first): the core without its marked line - the R2 race forms a deadlock (40P01)', async () => {
    const { u, s, m, other, inFlight } = await raceFixture();
    await q('BEGIN');
    try {
      await rewrite(FINALIZE_CORE_V2, (d) => d.split('\n').filter((line) => !line.includes(FORGET_ATOMICITY_MARK)).join('\n'));
      await rewrite('cognition_private.deletion_lock_wait_v1()', (d) => d.replace("'200ms'::text", "'30s'::text"));
      const turn = await userTurn(u, s, 'GENERATING');
      await b.query('BEGIN');
      await fencedWrite(b, inFlight, u, other);
      // Without the person's lock first the FORGET takes the Memory and the World clock, then waits for the person at its commit.
      assert.deepEqual(await finalize(u, s, turn, { target: m }), ['FORGOTTEN'], 'the body ran without waiting for the person');
      const binding = settle(q('SET CONSTRAINTS ALL IMMEDIATE'));
      assert.ok(await waitsOnLock(a), 'its binding waits for the person\'s lock the writer holds');
      const writer = settle(holdWorldClock(b, u));
      const bound = await binding;
      const wrote = await writer;
      evidence.N3 = { forget: bound.code ?? 'ok', writer: wrote.code ?? 'ok' };
      // A real wait cycle: PostgreSQL's deadlock detector aborts one of the two (40P01) - whichever, a FORGET or an analysis is lost.
      assert.deepEqual([bound.code, wrote.code].filter(Boolean), ['40P01'], 'the inverted order forms a deadlock: ' + JSON.stringify(evidence.N3));
    } finally { await q('ROLLBACK'); await b.query('ROLLBACK'); }
  });

  await report.section('N4 NEGATIVE CONTROL (the binding): the deferred trigger disabled - the FORGET commits with no mark', async () => {
    const u = await person();
    const s = await newSession(u);
    const m = await memory(u);
    for (const disabled of [true, false]) {
      const turn = await userTurn(u, s, 'GENERATING');
      await q('BEGIN');
      try {
        if (disabled) await q('ALTER TABLE public.memory_control_commands DISABLE TRIGGER memory_control_commands_cognition_forget_binds');
        assert.deepEqual(await finalize(u, s, turn, { target: m }), ['FORGOTTEN']);
        await q('SET CONSTRAINTS ALL IMMEDIATE');
        const marks = await count('SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1', [u], a);
        assert.equal(marks, disabled ? 0 : 1, disabled ? 'without the binding the delete commits unbound' : 'with it: bound');
      } finally { await q('ROLLBACK'); }
    }
  });

  await report.section('N5 NEGATIVE CONTROL (derived knowledge): the read-fence primitives without their marked line - the Reading resting only on the forgotten Memory is supplied', async () => {
    const u = await person();
    const s = await newSession(u);
    const m = await memory(u);
    const onlyOnM = await reading(u, [m]);
    await forget(u, s, m);
    const read = async () => (await server('SELECT subject_id FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, 'READING', [onlyOnM]], a)).map((r) => r.subject_id);
    assert.deepEqual(await read(), [], 'with 0249: barred at once');
    await q('BEGIN');
    try {
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259 is applied the
      // marked line lives once, in barred_set_v1, which both primitives and the read filter read; the same weakening removes it there.
      const fence = (await setBasedBar0259Applied(rows)) ? ['cognition_private.barred_set_v1(uuid)'] : [READING_BARRED, BARRED_IDS];
      for (const fn of fence) await rewrite(fn, (d) => d.split('\n').filter((line) => !line.includes(FORGET_ATOMICITY_MARK)).join('\n'));
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0301; declared): the read filter now withholds such a Reading by a second rule of its own. With the
      // marked line gone that rule alone still withholds it; with its lines gone too the Reading is supplied.
      if (await forgottenEvidence0301Applied(rows)) {
        assert.deepEqual(await read(), [], 'without the marked line 0301\'s own rule still withholds it');
        await rewrite('public.server_cognition_read_filter_v1(uuid,text,uuid[])', (d) => READ_FILTER_LINES_0301.reduce((t, asAdded) => {
          const line = readFilterLineLive(t, asAdded); // RE-ANCHORED by ISR-01 Stage 7, the refinement (0314; 2026-12-26; declared)
          assert.equal(t.split(line).length, 2, 'the live filter carries 0301\'s line once');
          return t.split(`\n${line}`).join('');
        }, d));
      }
      assert.deepEqual(await read(), [onlyOnM], 'without the marked lines the derived Reading is supplied until the worker\'s cycle');
    } finally { await q('ROLLBACK'); }
  });
}

// -------------------------------------------------------------------------------------------------------------- DEC-12
async function historical(report) {
  await report.section('H1 + N6 DEC-12 historical tombstones: dry run (counts only), the operator binds BIND only, anomalies reported, the worker erases, a repeat binds nothing; the read-only module agrees', async () => {
    const [u, v] = [await person(), await person()];
    const [s, sv] = [await newSession(u), await newSession(v)];
    const forgotten = await memory(u, 'synthetic forgotten fact');
    const restatement = await memory(u, 'synthetic forgotten fact');
    const otherSupport = await memory(u);
    const onlyOnForgotten = await reading(u, [forgotten]);
    const stillSupported = await reading(u, [forgotten, otherSupport]);
    const notDeleted = await memory(u);
    const capturedForgotten = await memory(u);
    const ofAnother = await memory(v);
    const recent = await memory(u);
    const turn = await userTurn(u, s);
    const exec = await execution(u, s, turn);
    const ids = { typed: randomUUID(), notDeleted: randomUUID(), captured: randomUUID(), crossed: randomUUID(), recent: randomUUID() };
    // Pre-0244 history (as it exists in a database that predates the bindings): tombstones with no mark, backdated.
    await replica(async () => {
      const at = "cognition_private.person_commands_installed_at_v1() - interval '30 days'";
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, target_memory_id, created_at)
               VALUES ($1, $2, $3, $4, 'FORGET', 'FORGOTTEN', $5, ${at})`, [ids.typed, u, s, await userTurn(u, s), forgotten]);
      await q("UPDATE public.memories SET status = 'DELETED' WHERE id = ANY ($1)", [[forgotten, capturedForgotten]]);
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, target_memory_id, created_at)
               VALUES ($1, $2, $3, $4, 'FORGET', 'FORGOTTEN', $5, ${at})`, [ids.notDeleted, u, s, await userTurn(u, s), notDeleted]);
      await q(`INSERT INTO public.background_memory_commands (id, user_id, session_id, source_turn_id, execution_id, kind, target_memory_id, created_at)
               VALUES ($1, $2, $3, $4, $5, 'FORGET', $6, ${at})`, [ids.captured, u, s, turn, exec, capturedForgotten]);
      // An integrity anomaly: a FORGET record naming another person's Memory (never bound for either person).
      await q(`INSERT INTO public.background_memory_commands (id, user_id, session_id, source_turn_id, execution_id, kind, target_memory_id, created_at)
               VALUES ($1, $2, $3, $4, $5, 'FORGET', $6, ${at})`, [ids.crossed, u, s, turn, exec, ofAnother]);
      // N6: a FORGET after the install instant, unbound only because triggers are off here: never the operator's.
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, target_memory_id)
               VALUES ($1, $2, $3, $4, 'FORGET', 'FORGOTTEN', $5)`, [ids.recent, u, s, await userTurn(u, s), recent]);
    });
    const verdicts = Object.fromEntries((await rows('SELECT command_id, verdict FROM cognition_private.historical_forget_tombstones_v1() WHERE user_id = ANY ($1)', [[u, v]], c))
      .map((r) => [r.command_id, r.verdict]));
    assert.deepEqual(verdicts, { [ids.typed]: 'BIND', [ids.captured]: 'BIND', [ids.notDeleted]: 'TARGET_NOT_DELETED', [ids.crossed]: 'TARGET_OF_ANOTHER_PERSON' },
      'the verdicts; N6: the recent tombstone is not historical');
    // The dry run: counts only, nothing bound.
    const dry = (await one('SELECT cognition_private.operator_bind_historical_forget_tombstones_v1(false, 100) AS r')).r;
    assert.equal(dry.executed, false);
    assert.ok(dry.verdicts.BIND >= 2 && dry.verdicts.TARGET_NOT_DELETED >= 1 && dry.verdicts.TARGET_OF_ANOTHER_PERSON >= 1, JSON.stringify(dry));
    assert.deepEqual(await marksOf(u), [], 'the dry run binds nothing');
    // The read-only module (base tables only; what the real run would delete) on the same database.
    const module = await dryRunForgetTombstones(c);
    const mine = module.persons.filter((p) => p.tombstones > 0);
    assert.ok(module.readOnly && module.tombstones.total >= 4, 'the module ran read-only and saw the tombstones');
    assert.equal(module.tombstones.byVerdict.BIND, dry.verdicts.BIND, 'the module and the operator agree on BIND');
    assert.ok(mine.every((p) => /^P\d+$/u.test(p.person)), 'persons are pseudonymised');
    assert.ok(!JSON.stringify(module).includes(u) && !JSON.stringify(module).includes('synthetic'), 'no id and no content in the module output');
    // The operator act.
    const done = (await one('SELECT cognition_private.operator_bind_historical_forget_tombstones_v1(true, 100) AS r')).r;
    assert.equal(done.failed, 0);
    assert.ok(done.bound >= 2, JSON.stringify(done));
    assert.deepEqual((await marksOf(u)).map((x) => [x.subject_id, x.command_id]).sort(), [[forgotten, ids.typed], [capturedForgotten, ids.captured]].sort(),
      'exactly the BIND tombstones, each under its deletion row\'s id');
    assert.deepEqual(await marksOf(v), [], 'another person\'s Memory is never bound by a crossed record');
    // Immediately: the derived Reading resting only on it is barred; the still-supported one is not.
    // RE-ANCHORED by Stage 6A (0307, QAN-BL-INTEL-47; declared): the still-supported one is not barred, and it is not supplied either.
    const stillGiven = (await forgottenSupport0307Applied(rows)) ? [] : [stillSupported];
    // RE-ANCHORED by 0318 (Protection & Memory Control, PO 2026-12-28; declared): what 0307 stopped supplying is not shown to the person either: its words were formed
    // with the forgotten one in view. It is kept, as asserted below, and is formed anew from what remains.
    const stillShown = (await rows("SELECT to_regprocedure('cognition_private.owner_hidden_v1(uuid,text)') IS NOT NULL AS x"))[0].x ? [] : [stillSupported];
    assert.deepEqual(await filter('server_cognition_suppression_filter_v1', u, 'READING', [onlyOnForgotten, stillSupported]), stillShown);
    assert.deepEqual(await filter('server_cognition_read_filter_v1', u, 'READING', [onlyOnForgotten, stillSupported]), stillGiven);
    // The worker erases each through 0237's gate.
    for (const target of [forgotten, capturedForgotten]) assert.equal(await workerErases((await runOf(u, 'MEMORY', target)).id), 'ERASED');
    assert.deepEqual([await has('public.memories', forgotten), await has('public.memories', capturedForgotten), await has('public.hypotheses', onlyOnForgotten)],
      [false, false, false], 'the forgotten Memories and the Reading resting only on them are erased');
    assert.deepEqual([await has('public.memories', restatement), await has('public.memories', otherSupport), await has('public.hypotheses', stillSupported),
      await statusOf(notDeleted), await statusOf(ofAnother)], [true, true, true, 'ACTIVE', 'ACTIVE'], 'kept: an independent restatement, other support, a still-supported Reading, the anomalies\' targets');
    assert.deepEqual([await has('public.memory_control_commands', ids.typed), await has('public.background_memory_commands', ids.captured)], [false, false],
      'the tombstones naming them are erased with them');
    const again = (await one('SELECT cognition_private.operator_bind_historical_forget_tombstones_v1(true, 100) AS r')).r;
    assert.equal(again.bound, 0, 'a repeat binds nothing');
    evidence.H1 = { dry: dry.verdicts, bound: done.bound };
    // Clean the anomalies (synthetic) so the account erasure below meets an ordinary person.
    await replica(() => q('DELETE FROM public.background_memory_commands WHERE id = $1', [ids.crossed]));
  });
}

// --------------------------------------------------------------------------------------------------------------- erase
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [left] = await rows(`SELECT (SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1)::int AS runs,
      (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)::int AS heads,
      (SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1)::int AS marks,
      (SELECT count(*) FROM cognition_private.knowledge_embeddings WHERE user_id = $1)::int AS vectors,
      (SELECT count(*) FROM public.memory_control_commands WHERE user_id = $1)::int AS commands,
      (SELECT count(*) FROM public.background_memory_commands WHERE user_id = $1)::int AS background,
      (SELECT count(*) FROM public.memories WHERE user_id = $1)::int AS memories`, [u]);
    assert.deepEqual(left, { runs: 0, heads: 0, marks: 0, vectors: 0, commands: 0, background: 0, memories: 0 }, `${label}: nothing of the person remains`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}

runVerifier('0249', async (setStage) => {
  await a.connect(); await b.connect(); await c.connect();
  const vector = await a.query("SELECT extversion FROM pg_extension WHERE extname = 'vector'");
  if (vector.rowCount !== 1) throw new Error('verify-migration-0249 requires the pgvector extension (migration 0216) for the 0243 index reader');
  for (const client of [a, b, c]) {
    pids.set(client, (await client.query('SELECT pg_backend_pid() p')).rows[0].p);
    await client.query("SET lock_timeout = '20s'");
    await client.query("SET statement_timeout = '120s'");
  }
  assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.consent_texts')).n), 0, 'the verifier runs on a database whose catalogue is empty');
  const report = createScenarioReport('0249', {
    query: q,
    restore: async () => {
      for (const client of [a, b, c]) { await client.query('ROLLBACK').catch(() => undefined); await client.query('RESET ROLE').catch(() => undefined); }
    },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('atomicity'); await atomicity(report);
  setStage('immediate'); await immediate(report);
  setStage('races'); await races(report);
  setStage('controls'); await controls(report);
  setStage('historical'); await historical(report);
  setStage('account');
  await report.section('E1 the account erasure removes everything; nothing remains', async () => { await erase(); await removeText(); });
  report.print();
  console.log(`0249 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, async () => {
  try {
    for (const client of [a, b, c]) await client.query('ROLLBACK').catch(() => undefined);
    await erase('cleanup'); await removeText();
  } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await c.end().catch(() => undefined);
  }
});
