// Real-PostgreSQL verifier for migration 0237 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.0: the governed ERASURE of
// barred knowledge - erasure on request and the 30-day automatic erasure after a withdrawal). Synthetic data only: no
// provider is called and no text of any real conversation exists in this file.
//
//   C0  catalogue: the erasure record and its closure (default-deny, postgres-owned, no role privilege, registered,
//       cascading from the account, guarded); the deletion trigger on the marks; the five resurrection guards; the job's
//       two entry points service_role's only; the Personal erasure gate opened only by the two governed erasures
//   D1  MEMORY deletion: the version chain, the Memory control record, the Reading resting only on it and the kept
//       Reading's evidence update are erased; the independent Memory and the Reading with remaining support are kept; the
//       transcript stays and the unit the Memory came from is suppressed
//   D2  READING deletion: the Reading, its information gap, the relationship naming it and its meaning-index vector are
//       erased; the other Reading and the conversation are kept
//   D3  THREAD deletion: the topic, its Home and name are erased; the Reading bound only to it is erased, the Reading also
//       bound to another topic is kept with that binding only (the MULTI-SOURCE rule); the focus and the unit it was
//       established from are suppressed; the conversation and its units are kept
//   D4  SESSION deletion (written conversation): the evidence (turns, units, the session) and everything derived from it -
//       its interpretation, its topic, its Reading, the Memory commanded in it, its analysis run - are erased; another
//       conversation of the same person is untouched
//   D5  SESSION deletion with a live-call recording: the derived layers are erased, the evidence is the voice module's
//       (BLOCKED, residue VOICE) and stays barred by its mark
//   J1  the 30-day job erases a due withdrawn person's analysis-derived knowledge (topics, Readings, interpretation, the
//       analysis Memory) and keeps the account, every conversation's evidence, the consent record and the explicit Memory
//   J2  the job does nothing before the due date
//   J3  RACE renewal-first: the renewal commits before the job takes the lock - CANCELLED, nothing erased (both the renewal
//       committed before scheduling and the renewal holding the lock while the job waits)
//   J4  RACE job-first: the renewal waits for the erasing transaction; the erasure stands, consent is granted afterwards
//   J5  idempotent: a rerun answers ALREADY_FINISHED and a rescheduling creates no second run; nothing changes
//   R1  bounded and resumable: one step per pass until done; a pass rolled back leaves the run as it was and the next
//       resumes; a contended lock answers RETRY with nothing done
//   L1  a late writer records nothing: an erased topic, Reading, Memory, focus or conversation cannot be inserted again
//       under its id, and a late understanding of the erased topic is refused
//   N1  NEGATIVE CONTROL: without the resurrection guard the erased Reading would be re-created under its id
//   N2  NEGATIVE CONTROL: without the head re-check a renewed person's knowledge would be erased
//   N3  NEGATIVE CONTROL: without the multi-source rule the still-supported Reading would be erased
//   N4  NEGATIVE CONTROL: outside the gate the same deletion is refused by the existing guard (no trigger is disabled)
//   E1  the account erasure still removes everything, the new erasure records included; nothing remains
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { grantableVoiceConsent } from './qandeel-voice-0188-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9001';
let textInstalled = false;

// ------------------------------------------------------------------------------------------------------ the session helpers
async function server(sql, v = [], on = a) {
  await on.query('SET ROLE service_role');
  try { return (await on.query(sql, v)).rows; } finally { await on.query('RESET ROLE').catch(() => undefined); }
}
const srv1 = async (sql, v = []) => (await server(sql, v))[0];
/** The person's command, committed on the other connection. */
const command = (fn, u, extra = []) => b.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
const suppress = async (u, kind, ids) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids])).rows[0].outcome;
/** Fixture writes around the triggers (as verify-migration-0236.mjs's topic()), committed. */
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const has = async (rel, id, col = 'id') => (await count(`SELECT count(*) FROM ${rel} WHERE ${col} = $1`, [id])) > 0;
const marked = async (u, kind, id) => (await count('SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id])) === 1;
const runOf = async (u, kind, id) => (await one('SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]))?.id;
const advance = (run, budget = 64, on = a) => server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, budget], on).then((r) => r[0]);
/** Advance a run to its end (one pass per call, as the job does); returns the last answer and the number of passes. */
async function toEnd(run, budget = 64) {
  for (let i = 1; i <= 60; i += 1) {
    const r = await advance(run, budget);
    if (r.outcome !== 'IN_PROGRESS') return { ...r, calls: i };
  }
  throw new Error('the erasure did not finish in 60 passes');
}
/** The person's deletion, then its erasure to the end. */
async function deleteAndErase(u, kind, id) {
  assert.equal(await suppress(u, kind, [id]), 'SUPPRESSED');
  const run = await runOf(u, kind, id);
  assert.ok(run, `the deletion of a ${kind} recorded its erasure in the command's transaction`);
  return { run, ...(await toEnd(run)) };
}
async function refused(work, message) {
  await q('SAVEPOINT r');
  let error = null;
  try { await work(); } catch (e) { error = e; }
  await q('ROLLBACK TO SAVEPOINT r');
  await q('RELEASE SAVEPOINT r');
  assert.ok(error, `refused: ${message}`);
  return error;
}
const refusedNow = async (work, message) => {
  await q('BEGIN');
  try { return await refused(work, message); } finally { await q('ROLLBACK'); }
};
async function lockWaiter(on) {
  const pid = (await on.query('SELECT pg_backend_pid() p')).rows[0].p;
  return async () => {
    for (let i = 0; i < 80; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      if ((await one("SELECT wait_event_type = 'Lock' w FROM pg_stat_activity WHERE pid = $1", [pid]))?.w === true) return true;
    }
    return false;
  };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------------------------------------------------ the fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** Units of the session written as the owner (the 0210 fixture): one turn per entry. */
async function units(u, s, roles) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (const role of roles) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, $4, 'COMPLETED', 'x')", [turn, s, u, role]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $7)`, [unit, u, s, turn, batch, role, sp]);
    out.push({ id: unit, sp, turn, s });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
/** A topic established at `unit` with a Home and its emerging focus (the 0210 fixture). */
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $6, 9, 0, $6, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                     'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [id, u, s, unit.id, unit.sp, unit.sp]);
  });
  return { id, focus };
}
const understand = async (u, thread, name, at) =>
  (await server('SELECT public.server_record_thread_semantic_knowledge_v1($1, $2, $3, $4::jsonb, $5, $6, $7) AS o',
    [u, thread, name, '[]', 'probe-understanding-v1', at.s, at.sp]))[0].o;
/** A Reading (scope: the conversation, or the person's general scope), with its evidence Memories. */
async function reading(u, { s = null, supporting = [], origin = 'SYSTEM_GENERATED' } = {}) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids)
           VALUES ($1, $2, 'synthetic fixture reading', 'BEHAVIORAL', 'GENERAL', $3, $4, 'CANDIDATE', $5)`,
    [id, u, s ? `CONVERSATION_SESSION:${s}` : 'PERSONAL', origin, supporting.map((m) => `memory:${m}`)]));
  return id;
}
async function bind(u, s, thread, hypothesis, sp) {
  await replica(() => q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1, 1)`, [u, s, thread, hypothesis, sp]));
}
async function memory(u, { supersedes = null, source = 'USER_STATED', status = 'ACTIVE' } = {}) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status, supersedes_memory_id)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', $3, 0.9, 0.5, $4, $5)`, [id, u, source, status, supersedes]));
  return id;
}
/** The person's explicit "remember" command in a conversation, whose result is `m`. */
async function remembered(u, s, turn, m) {
  await replica(() => q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
           VALUES (gen_random_uuid(), $1, $2, $3, 'REMEMBER', 'REMEMBERED', $4)`, [u, s, turn, m]));
}
/** A post-response analysis run of a turn, and a Memory it captured (an analysis-derived Memory). */
async function execution(u, s, turn) {
  const id = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'RUNNING', 'RECEIVED')`, [id, u, s, turn]);
  return id;
}
async function captured(u, exec) {
  const m = await memory(u);
  await replica(() => q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id)
           VALUES ($1, $2, 'SELF', 'MODEL_ASSISTED_CAPTURE', $3)`, [m, u, exec]));
  return m;
}
async function gapAbout(u, readings) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.information_gaps (id, user_id, information_needed, why_it_matters, related_hypothesis_ids)
           VALUES ($1, $2, 'synthetic fixture gap', 'synthetic fixture reason', $3)`, [id, u, readings]));
  return id;
}
async function relationship(u, from, to, exec, turn) {
  await replica(() => q(`INSERT INTO public.hypothesis_reading_relationships (hypothesis_id, user_id, related_hypothesis_ids, execution_id, source_turn_id)
           VALUES ($1, $2, $3, $4, $5)`, [from, u, [to], exec, turn]));
}
async function evidenceUpdate(u, h, m) {
  await replica(() => q(`INSERT INTO public.hypothesis_updates (id, user_id, hypothesis_id, before_version, after_version, evidence_id, evidence_role, source)
           VALUES (gen_random_uuid(), $1, $2, 1, 2, $3, 'SUPPORTING', 'QANDEEL_HYPOTHESIS_UPDATE_LOOP')`, [u, h, `memory:${m}`]));
}
/** A focus interpretation of a unit (the interpretation layer above the evidence). */
async function interpretation(u, unit) {
  await replica(() => q(`INSERT INTO public.conversation_unit_focus_semantics (cu_id, user_id, session_id, session_position, same_sp_event_sequence,
             functions, sequence_position, focus_commit_batch_id)
           SELECT $1, $2, $3, $4, 1, ARRAY['INFORM_REPORT'], 'UNMARKED', gen_random_uuid()`, [unit.id, u, unit.s, unit.sp]));
}
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const VECTOR = Array.from({ length: DIMS }, () => 1 / Math.sqrt(DIMS));
async function indexed(u, h) {
  await replica(() => q("UPDATE public.hypotheses SET created_at = clock_timestamp() + interval '1 day' WHERE id = $1", [h]));
  const work = await server('SELECT hypothesis_id, content_sha256 FROM public.server_read_reading_embedding_work_v1($1, $2, 64)', [MODEL, DIMS]);
  const sha = work.find((w) => w.hypothesis_id === h)?.content_sha256;
  assert.ok(sha, 'the Reading is offered to the meaning index');
  await server('SELECT public.server_record_reading_embeddings_v1($1, $2, $3, $4::jsonb) AS n', [u, MODEL, DIMS,
    JSON.stringify([{ hypothesisId: h, contentSha256: sha, embedding: VECTOR }])]);
  assert.ok(await has('public.reading_embeddings', h, 'hypothesis_id'), 'the vector is recorded');
}

// --------------------------------------------------------------------------------------------- consent (a synthetic text)
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
async function granted() {
  await installText();
  const u = await person();
  assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  return u;
}
const withdraw = async (u) => assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
/** Test-only time travel: the withdrawal's 30 days have passed (the head is immutable for every role; replica mode). */
async function due(u) {
  await replica(() => q("UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - interval '31 days', erase_due_at = withdrawn_at - interval '1 day' WHERE user_id = $1", [u]));
}
const consentRunOf = async (u) => (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [u]))?.id;
const claim = () => server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
/** A person's knowledge in every layer the consent erasure covers and keeps. */
async function knowledgeOf(u) {
  const s = await newSession(u);
  const [ua, ub] = await units(u, s, ['USER', 'USER']);
  await interpretation(u, ua);
  const t = await topic(u, s, ua);
  const r = await reading(u, { s });
  await bind(u, s, t.id, r, ua.sp);
  const exec = await execution(u, s, ua.turn);
  const analysed = await captured(u, exec);
  const explicit = await memory(u);
  await remembered(u, s, ub.turn, explicit);
  const imported = await memory(u, { source: 'IMPORTED' });
  await q("INSERT INTO public.conversation_session_titles (session_id, user_id, title) VALUES ($1, $2, 'synthetic title')", [s, u]);
  return { u, s, ua, ub, t, r, exec, analysed, explicit, imported };
}
async function erased(k) {
  return {
    topic: await has('public.conversation_threads', k.t.id), reading: await has('public.hypotheses', k.r),
    interpretation: (await count('SELECT count(*) FROM public.conversation_unit_focus_semantics WHERE cu_id = $1', [k.ua.id])) > 0,
    focus: await has('public.conversation_emerging_focuses', k.t.focus), analysed: await has('public.memories', k.analysed),
  };
}
async function kept(k) {
  return {
    account: await has('public.users', k.u), session: await has('public.conversation_sessions', k.s),
    units: await count('SELECT count(*) FROM public.conversation_units WHERE session_id = $1', [k.s]),
    turns: await count('SELECT count(*) FROM public.conversation_turns WHERE session_id = $1', [k.s]),
    explicit: await has('public.memories', k.explicit), imported: await has('public.memories', k.imported),
    consent: (await one('SELECT consent_state FROM cognition_private.consent_heads WHERE user_id = $1', [k.u]))?.consent_state,
  };
}
const NOTHING_ERASED = { topic: true, reading: true, interpretation: true, focus: true, analysed: true };
const ALL_ERASED = { topic: false, reading: false, interpretation: false, focus: false, analysed: false };

// ------------------------------------------------------------------------------------------------------------- catalogue
async function catalogue(report) {
  await report.section('C0 catalogue: the record, the closure, the triggers, the job entry points, the gate', async () => {
    for (const rel of ['cognition_private.erasure_runs', 'cognition_private.erasure_run_subjects']) {
      assert.deepEqual(await one('SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = $1::regclass', [rel]), { rls: true, owner: 'postgres' }, rel);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await one('SELECT has_table_privilege($1, $2, \'SELECT,INSERT,UPDATE,DELETE\') p', [role, rel])).p, false, `${role} on ${rel}`);
      }
      assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [rel]))?.coverage, 'ACCOUNT_CASCADE', rel);
      assert.equal((await one("SELECT confdeltype d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' AND confrelid = 'public.users'::regclass", [rel]))?.d, 'c', rel);
    }
    assert.deepEqual((await rows(`SELECT tgrelid::regclass::text rel, encode(tgargs, 'escape') arg, tgtype FROM pg_trigger
        WHERE NOT tgisinternal AND tgfoid = 'cognition_private.refuse_erased_resurrection_v1()'::regprocedure ORDER BY 1`)).map((t) => [t.rel, t.arg.replace(/\\000$/u, ''), t.tgtype]),
      [['conversation_emerging_focuses', 'EMERGING_FOCUS', 7], ['conversation_sessions', 'SESSION_EVIDENCE', 7], ['conversation_threads', 'THREAD', 7],
        ['hypotheses', 'READING', 7], ['memories', 'MEMORY', 7]], 'the resurrection guard: BEFORE INSERT FOR EACH ROW on the five item tables');
    // DECLARED (ISR-01 WP1.3, 0238): 0238 fences its own two evidence tables with the same trigger, declared and proven by
    // verify-migration-0238.mjs; 0242 fences its ledger likewise (ISR-01 WP1.1, proven by verify-migration-0242.mjs); every
    // other trigger of this function is still one of 0236's 32.
    assert.equal(await count(`SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure
        AND tgrelid::regclass::text NOT IN ('cognition_private.evidence_items', 'cognition_private.evidence_references', 'cognition_private.understanding_revisions', 'cognition_private.knowledge_embeddings')`), 32, '0236 unchanged');
    assert.equal((await one(`SELECT tgtype FROM pg_trigger WHERE tgrelid = 'cognition_private.suppression_marks'::regclass
        AND tgfoid = 'cognition_private.record_owner_deletion_v1()'::regprocedure`))?.tgtype, 5, 'the deletion is recorded AFTER INSERT of its mark, per row');
    for (const fn of ['public.server_claim_cognitive_erasures_v1(integer)', 'public.server_erase_cognitive_run_v1(uuid,integer)']) {
      assert.deepEqual(await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
          has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]),
      { d: true, o: 'postgres', s: true, au: false, an: false }, `${fn}: the job's, service_role only`);
    }
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal');
    const setters = await rows(`SELECT n.nspname || '.' || p.proname AS fn FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE p.prosrc ~ 'set_config\\(''qandeel\\.personal_erasure''' ORDER BY 1`);
    assert.deepEqual(setters.map((s) => s.fn), ['cognition_private.erase_run_v1', 'personal_data_private.erase_personal_account_v1'], 'the gate: the two governed erasures only');
    const src = (await one("SELECT prosrc s FROM pg_proc WHERE oid = 'cognition_private.erase_run_v1(uuid,integer)'::regprocedure")).s;
    assert.ok(src.indexOf('lock_person_v1') < src.indexOf("consent_state = 'WITHDRAWN'") && src.indexOf("consent_state = 'WITHDRAWN'") < src.indexOf('expand_erasure_v1')
      && src.indexOf('expand_erasure_v1') < src.indexOf("set_config('qandeel.personal_erasure'"), 'the lock, then the head re-judged, then the closure, then the gate');
    assert.ok(!/DISABLE\s+TRIGGER|session_replication_role/iu.test((await rows(`SELECT prosrc FROM pg_proc WHERE pronamespace = 'cognition_private'::regnamespace`)).map((r) => r.prosrc).join('\n')),
      'no trigger is disabled by the erasure');
  });
}

// ------------------------------------------------------------------------------------------------------- erasure on request
async function deletions(report) {
  await report.section('D1 MEMORY deletion: the chain, its control record, the Reading resting on it, the evidence link are erased; the rest is kept', async () => {
    const u = await person();
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    const m0 = await memory(u, { status: 'SUPERSEDED' });
    const m1 = await memory(u, { supersedes: m0 });
    await remembered(u, s, unit.turn, m0);
    const m2 = await memory(u);
    const only = await reading(u, { supporting: [m1] });
    const multi = await reading(u, { supporting: [m1, m2] });
    await evidenceUpdate(u, multi, m1);
    await evidenceUpdate(u, multi, m2);
    const r = await deleteAndErase(u, 'MEMORY', m1);
    assert.equal(r.outcome, 'ERASED');
    assert.deepEqual([await has('public.memories', m0), await has('public.memories', m1)], [false, false], 'the whole version chain is erased');
    assert.equal(await has('public.memories', m2), true, 'the independent Memory is kept');
    assert.equal(await has('public.hypotheses', only), false, 'the Reading resting only on the Memory is erased (no support remains)');
    assert.equal(await has('public.hypotheses', multi), true, 'the Reading with another source is kept (the multi-source rule)');
    assert.deepEqual((await rows('SELECT evidence_id FROM public.hypothesis_updates WHERE hypothesis_id = $1', [multi])).map((x) => x.evidence_id), [`memory:${m2}`],
      'only its link to the erased Memory is erased');
    assert.equal(await count('SELECT count(*) FROM public.memory_control_commands WHERE user_id = $1', [u]), 0, 'the control record naming it is erased');
    assert.deepEqual([await has('public.conversation_turns', unit.turn), await has('public.conversation_units', unit.id)], [true, true], 'the transcript stays');
    assert.equal(await marked(u, 'UNIT', unit.id), true, 'the unit the Memory came from is suppressed (§4.6 step 4)');
    assert.equal(await count("SELECT count(*) FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND kind = 'READING_KEPT' AND id = $2", [r.run, multi]), 1);
    assert.equal(await count("SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND responsibility = 'ERASURE' AND outcome = 'APPLIED' AND reason_code = 'ERASED'", [u]), 1,
      'a content-free deletion record');
  });

  await report.section('D2 READING deletion: the Reading, its gap, the relationship naming it, its vector are erased; the other Reading stays', async () => {
    const u = await person();
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    const target = await reading(u, { s });
    const other = await reading(u, { s });
    const exec = await execution(u, s, unit.turn);
    await relationship(u, other, target, exec, unit.turn);
    const gap = await gapAbout(u, [target]);
    await indexed(u, target);
    const r = await deleteAndErase(u, 'READING', target);
    assert.equal(r.outcome, 'ERASED');
    assert.equal(await has('public.hypotheses', target), false);
    assert.equal(await has('public.information_gaps', gap), false, 'the gap about it is erased (conservative)');
    assert.equal(await count('SELECT count(*) FROM public.hypothesis_reading_relationships WHERE hypothesis_id = $1', [other]), 0, 'the relationship naming it is erased');
    assert.equal(await has('public.reading_embeddings', target, 'hypothesis_id'), false, 'its vector is erased (§4.6 step 5)');
    assert.deepEqual([await has('public.hypotheses', other), await has('public.conversation_units', unit.id), await has('public.conversation_sessions', s)], [true, true, true]);
  });

  await report.section('D3 THREAD deletion: the topic, Home and name erased; multi-source binding; focus and unit suppressed; conversation kept', async () => {
    const u = await person();
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const t = await topic(u, s, u1);
    const t2 = await topic(u, s, u2);
    assert.equal(await understand(u, t.id, 'synthetic topic name', { s, sp: u1.sp }), 'RECORDED');
    const onlyHere = await reading(u, { s });
    const both = await reading(u, { s });
    await bind(u, s, t.id, onlyHere, u1.sp);
    await bind(u, s, t.id, both, u1.sp);
    await bind(u, s, t2.id, both, u2.sp);
    const r = await deleteAndErase(u, 'THREAD', t.id);
    assert.equal(r.outcome, 'ERASED');
    assert.equal(await has('public.conversation_threads', t.id), false);
    assert.equal(await count('SELECT count(*) FROM public.conversation_thread_homes WHERE thread_id = $1', [t.id]), 0);
    assert.equal(await count('SELECT count(*) FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [t.id]), 0, 'its name is erased');
    assert.equal(await has('public.hypotheses', onlyHere), false, 'the Reading bound only to it is erased');
    assert.equal(await has('public.hypotheses', both), true, 'the Reading with another topic is kept');
    assert.deepEqual((await rows('SELECT thread_id FROM public.thread_reading_bindings WHERE hypothesis_id = $1', [both])).map((x) => x.thread_id), [t2.id]);
    assert.equal(await has('public.conversation_threads', t2.id), true);
    assert.deepEqual([await marked(u, 'EMERGING_FOCUS', t.focus), await marked(u, 'UNIT', u1.id), await marked(u, 'UNIT', u2.id)], [true, true, false],
      'its focus and establishing unit are suppressed; nothing else');
    assert.deepEqual([await has('public.conversation_units', u1.id), await has('public.conversation_emerging_focuses', t.focus), await has('public.conversation_sessions', s)],
      [true, true, true], 'the conversation (§4.4: a deleted topic keeps the person\'s evidence)');
  });

  await report.section('D4 SESSION deletion: the evidence and everything derived from it are erased; another conversation is untouched', async () => {
    const u = await person();
    const s = await newSession(u);
    const other = await newSession(u);
    const [ua, ub] = await units(u, s, ['USER', 'ASSISTANT']);
    const [elsewhere] = await units(u, other, ['USER']);
    await interpretation(u, ua);
    await interpretation(u, elsewhere);
    const t = await topic(u, s, ua);
    const r = await reading(u, { s });
    const m = await memory(u);
    await remembered(u, s, ua.turn, m);
    const exec = await execution(u, s, ub.turn);
    const analysed = await captured(u, exec);
    const res = await deleteAndErase(u, 'SESSION', s);
    assert.equal(res.outcome, 'ERASED');
    assert.equal(await has('public.conversation_sessions', s), false, 'the conversation is erased');
    assert.equal(await count('SELECT count(*) FROM public.conversation_turns WHERE session_id = $1', [s]), 0, 'its turns');
    assert.equal(await count('SELECT count(*) FROM public.conversation_units WHERE session_id = $1', [s]), 0, 'its units');
    assert.deepEqual([await has('public.conversation_threads', t.id), await has('public.hypotheses', r), await has('public.memories', m),
      await has('public.memories', analysed), await has('public.post_response_intelligence_executions', exec)], [false, false, false, false, false],
    'its topic, its Reading, the Memories formed in it and its analysis run');
    assert.deepEqual([await has('public.conversation_sessions', other), await has('public.conversation_units', elsewhere.id),
      await count('SELECT count(*) FROM public.conversation_unit_focus_semantics WHERE cu_id = $1', [elsewhere.id])], [true, true, 1], 'the other conversation is untouched');
    assert.equal(await marked(u, 'SESSION', s), true, 'the content-free mark stays');
  });

  await report.section('D5 SESSION deletion with a live-call recording: derived layers erased, evidence BLOCKED (VOICE) and still barred', async () => {
    const x = await activeCall();
    const r = await reading(x.u, { s: x.s });
    const res = await deleteAndErase(x.u, 'SESSION', x.s);
    assert.deepEqual([res.outcome, res.residue_classes], ['BLOCKED', ['VOICE']]);
    assert.equal(await has('public.hypotheses', r), false, 'the conversation\'s Reading is erased');
    assert.deepEqual([await has('public.conversation_sessions', x.s), await has('voice_private.calls', x.call)], [true, true], 'the voice module\'s evidence stays');
    assert.equal(await marked(x.u, 'SESSION', x.s), true, 'and stays barred');
    assert.equal(await count("SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND reason_code = 'EVIDENCE_HELD_BY_OTHER_MODULE'", [x.u]), 1);
  });
}

// ------------------------------------------------------------------------------------------- the live call (0222's path)
const LIVE = 'PERSONAL_LIVE_CALL';
let liveGateOpened = false;
async function activeCall() {
  const u = await person();
  const s = await newSession(u);
  if (!liveGateOpened) {
    await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'ENABLED', 'SATISFIED', 'verify-0237', 'real-PostgreSQL proof')", [LIVE]);
    liveGateOpened = true;
  }
  assert.equal((await srv1('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [u, randomUUID(), await grantableVoiceConsent(srv1)])).outcome, 'GRANTED');
  const call = randomUUID();
  assert.equal((await srv1('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [u, s, call, randomUUID()])).outcome, 'BEGUN');
  assert.equal((await srv1('SELECT * FROM public.server_activate_call_v1($1, $2, 1)', [u, call])).outcome, 'ACTIVE');
  return { u, s, call };
}
async function closeLiveGate() {
  if (!liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'DISABLED', 'UNSATISFIED', 'verify-0237', 'closed again after the proof')", [LIVE]);
  liveGateOpened = false;
}

// ------------------------------------------------------------------------------------------------- the 30-day erasure job
async function job(report) {
  await report.section('J1 the 30-day job erases a due withdrawn person\'s derived knowledge; account, evidence, consent record, explicit Memory kept', async () => {
    const k = await knowledgeOf(await granted());
    await withdraw(k.u);
    await due(k.u);
    assert.ok((await claim()).some((x) => x.origin === 'CONSENT_ERASURE'), 'scheduled');
    const run = await consentRunOf(k.u);
    const r = await toEnd(run);
    assert.equal(r.outcome, 'ERASED');
    assert.deepEqual(await erased(k), ALL_ERASED, 'topics, Readings, interpretation, focuses and the analysis Memory are erased');
    assert.deepEqual(await kept(k), { account: true, session: true, units: 2, turns: 2, explicit: true, imported: true, consent: 'WITHDRAWN' },
      'the account, the conversation\'s evidence, the explicit and the imported Memory, the consent record are kept');
    assert.equal(await count('SELECT count(*) FROM public.post_response_intelligence_executions WHERE id = $1', [k.exec]), 1, 'the run row stays (no re-analysis of the same turns)');
  });

  await report.section('J2 the job does nothing before the due date', async () => {
    const k = await knowledgeOf(await granted());
    await withdraw(k.u);
    await claim();
    assert.equal(await consentRunOf(k.u), undefined, 'not scheduled before 30 days');
    assert.deepEqual(await erased(k), NOTHING_ERASED);
  });

  await report.section('J3 RACE renewal-first: renewed before scheduling, or holding the lock while the job waits - CANCELLED, nothing erased', async () => {
    const first = await knowledgeOf(await granted());
    await withdraw(first.u);
    await due(first.u);
    await claim();
    const run = await consentRunOf(first.u);
    assert.equal((await command('server_grant_cognitive_consent_v1', first.u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED', 'renewed');
    assert.equal((await advance(run)).outcome, 'CANCELLED', 'the renewal committed first wins');
    assert.deepEqual(await erased(first), NOTHING_ERASED);
    assert.equal((await claim()).some((x) => x.run_id === run), false, 'the cancelled run is not offered again');
    // The renewal holds the person's lock (uncommitted) when the job comes: the job waits, then finds the renewal.
    const second = await knowledgeOf(await granted());
    await withdraw(second.u);
    await due(second.u);
    await claim();
    const run2 = await consentRunOf(second.u);
    await b.query('BEGIN');
    assert.equal((await b.query('SELECT * FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [second.u, randomUUID(), TEXT_VERSION])).rows[0].outcome, 'GRANTED');
    const pending = advance(run2);
    await sleep(400);
    await b.query('COMMIT');
    assert.equal((await pending).outcome, 'CANCELLED', 'the job took the lock after the renewal committed');
    assert.deepEqual(await erased(second), NOTHING_ERASED);
  });

  await report.section('J4 RACE job-first: the renewal waits for the erasing transaction; the erasure stands, consent is granted afterwards', async () => {
    const k = await knowledgeOf(await granted());
    await withdraw(k.u);
    await due(k.u);
    await claim();
    const run = await consentRunOf(k.u);
    await q('BEGIN');
    const first = await advance(run);
    assert.equal(first.outcome, 'ERASED');
    const waiting = await lockWaiter(b);
    const renewal = command('server_grant_cognitive_consent_v1', k.u, [TEXT_VERSION]);
    assert.ok(await waiting(), 'the renewal waits for the erasing transaction');
    await q('COMMIT');
    assert.equal((await renewal).rows[0].outcome, 'GRANTED');
    assert.deepEqual(await erased(k), ALL_ERASED, 'the erasure that committed first stands');
    assert.equal((await kept(k)).consent, 'GRANTED');
  });

  await report.section('J5 idempotent: a rerun is ALREADY_FINISHED, a rescheduling makes no second run, nothing changes', async () => {
    const k = await knowledgeOf(await granted());
    await withdraw(k.u);
    await due(k.u);
    await claim();
    const run = await consentRunOf(k.u);
    const done = await toEnd(run);
    const before = await one('SELECT rows_erased, passes FROM cognition_private.erasure_runs WHERE id = $1', [run]);
    await claim();
    assert.equal(await count("SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [k.u]), 1, 'one run per withdrawal');
    const again = await advance(run);
    assert.deepEqual([again.outcome, again.run_state], ['ALREADY_FINISHED', done.run_state]);
    assert.deepEqual(await one('SELECT rows_erased, passes FROM cognition_private.erasure_runs WHERE id = $1', [run]), before, 'nothing changed');
    assert.deepEqual(await kept(k), { account: true, session: true, units: 2, turns: 2, explicit: true, imported: true, consent: 'WITHDRAWN' });
  });
}

// -------------------------------------------------------------------------------------------- bounded, resumable, late writers
async function resumable(report) {
  await report.section('R1 bounded and resumable: one step per pass; a rolled-back pass leaves the run as it was; a contended lock answers RETRY', async () => {
    const k = await knowledgeOf(await person());
    assert.equal(await suppress(k.u, 'SESSION', [k.s]), 'SUPPRESSED');
    const run = await runOf(k.u, 'SESSION', k.s);
    // A pass that dies (rolled back) after expanding and erasing part: the run is exactly as before.
    await q('BEGIN');
    assert.equal((await advance(run, 6)).outcome, 'IN_PROGRESS');
    await q('ROLLBACK');
    assert.deepEqual(await one('SELECT state, next_step, passes FROM cognition_private.erasure_runs WHERE id = $1', [run]), { state: 'PENDING', next_step: 0, passes: 0 });
    assert.deepEqual(await erased(k), NOTHING_ERASED, 'nothing of the rolled-back pass remains');
    // Contention: the person's lock is held elsewhere for longer than the job waits.
    await b.query('RESET ROLE');
    await b.query('BEGIN');
    await b.query('SELECT cognition_private.lock_person_v1($1, true)', [k.u]);
    const contended = await advance(run, 1);
    await b.query('ROLLBACK');
    await b.query('SET ROLE service_role');
    assert.deepEqual([contended.outcome, contended.run_state, contended.next_step], ['RETRY', 'PENDING', 0], 'RETRY, nothing done');
    // One step per pass, resuming where the last stopped.
    const steps = [];
    let r;
    for (let i = 0; i < 40; i += 1) {
      r = await advance(run, 1);
      steps.push(r.next_step);
      if (r.outcome !== 'IN_PROGRESS') break;
    }
    assert.equal(r.outcome, 'ERASED');
    assert.ok(steps.length >= 11, `bounded: ${steps.length} passes`);
    assert.deepEqual(steps.slice(0, 10), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'each pass resumes at the next step');
    assert.equal(await has('public.conversation_sessions', k.s), false);
  });

  await report.section('L1 a late writer records nothing: no erased id is inserted again; a late understanding of the erased topic is refused', async () => {
    const u = await person();
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    const t = await topic(u, s, unit);
    const r = await reading(u, { s });
    const m0 = await memory(u, { status: 'SUPERSEDED' });
    const m = await memory(u, { supersedes: m0 });
    const restingOnM = await reading(u, { supporting: [m] });
    const doomed = await newSession(u);
    assert.equal((await deleteAndErase(u, 'THREAD', t.id)).outcome, 'ERASED');
    assert.equal((await deleteAndErase(u, 'READING', r)).outcome, 'ERASED');
    assert.equal((await deleteAndErase(u, 'MEMORY', m)).outcome, 'ERASED');
    assert.equal((await deleteAndErase(u, 'SESSION', doomed)).outcome, 'ERASED');
    // A deleted item itself is refused by 0236's fence (its mark) or by the guard, whichever trigger runs first; an item
    // erased only as part of the closure (no mark: the superseded version, the Reading that rested on the Memory) by the guard.
    const back = (sql, v, re) => refusedNow(() => q(sql, v), 'resurrection').then((e) => assert.match(e.message, re, e.message));
    const EITHER = /COGNITION_ERASED_SUBJECT_CANNOT_RETURN|COGNITION_KNOWLEDGE_DISCARDED/u;
    const GUARD = /COGNITION_ERASED_SUBJECT_CANNOT_RETURN/u;
    const H = "INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status) VALUES ($1, $2, 'late', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'USER_PROPOSED', 'CANDIDATE')";
    const M = "INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status) VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'late', 'USER_STATED', 0.9, 0.5, 'ACTIVE')";
    await back(H, [r, u], EITHER);
    await back(H, [restingOnM, u], GUARD);
    await back(M, [m, u], EITHER);
    await back(M, [m0, u], GUARD);
    await back(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [t.id, u, t.focus, s, unit.id, unit.sp], EITHER);
    await back("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [doomed, u], GUARD);
    const late = await refusedNow(() => understand(u, t.id, 'late name', { s, sp: unit.sp }).then((o) => { if (o !== 'RECORDED') throw new Error(`not recorded: ${o}`); }), 'late understanding');
    assert.ok(late, 'the late understanding of the erased topic is not recorded');
    assert.equal(await count('SELECT count(*) FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [t.id]), 0, 'nothing was recorded');
  });
}

// --------------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  const rewrite = async (fn, from, to) => {
    const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
    assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
    await q(body.replace(from, to));
  };
  await report.section('N1 NEGATIVE CONTROL: without the resurrection guard the erased Reading would be re-created under its id', async () => {
    const u = await person();
    const r = await reading(u);
    assert.equal((await deleteAndErase(u, 'READING', r)).outcome, 'ERASED');
    await q('BEGIN');
    try {
      await rewrite('cognition_private.refuse_erased_resurrection_v1()', "  IF EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects", '  IF false AND EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects');
      await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status) VALUES ($1, $2, 'late', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'USER_PROPOSED', 'CANDIDATE')`, [r, u]);
      assert.equal(await has('public.hypotheses', r), true, 'without the guard the erased id returns');
    } finally { await q('ROLLBACK'); }
    assert.equal(await has('public.hypotheses', r), false);
  });
  await report.section('N2 NEGATIVE CONTROL: without the head re-check a renewed person\'s knowledge would be erased', async () => {
    const k = await knowledgeOf(await granted());
    await withdraw(k.u);
    await due(k.u);
    await claim();
    const run = await consentRunOf(k.u);
    assert.equal((await command('server_grant_cognitive_consent_v1', k.u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
    await q('BEGIN');
    try {
      await rewrite('cognition_private.erase_run_v1(uuid,integer)', "AND NOT (v_head.consent_state = 'WITHDRAWN'", "AND false AND NOT (v_head.consent_state = 'WITHDRAWN'");
      const r = await one('SELECT * FROM cognition_private.erase_run_v1($1, 64)', [run]);
      assert.notEqual(r.outcome, 'CANCELLED', 'without the re-check the renewal is ignored');
      assert.equal(await has('public.hypotheses', k.r), false, 'and the renewed person\'s Reading is erased');
    } finally { await q('ROLLBACK'); }
    assert.equal((await advance(run)).outcome, 'CANCELLED', 'with it, the renewal wins');
    assert.deepEqual(await erased(k), NOTHING_ERASED);
  });
  await report.section('N3 NEGATIVE CONTROL: without the multi-source rule the still-supported Reading would be erased', async () => {
    const u = await person();
    const [m1, m2] = [await memory(u), await memory(u)];
    const multi = await reading(u, { supporting: [m1, m2] });
    assert.equal(await suppress(u, 'MEMORY', [m1]), 'SUPPRESSED');
    const run = await runOf(u, 'MEMORY', m1);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.expand_erasure_v1(cognition_private.erasure_runs)', '  v_rd := v_rd || v_drop;', '  v_rd := v_rd || v_drop || v_kept;');
      await one('SELECT * FROM cognition_private.erase_run_v1($1, 64)', [run]);
      assert.equal(await has('public.hypotheses', multi), false, 'without the rule the Reading with remaining support is erased');
    } finally { await q('ROLLBACK'); }
    assert.equal((await toEnd(run)).outcome, 'ERASED');
    assert.equal(await has('public.hypotheses', multi), true, 'with it, the Reading is kept');
  });
  await report.section('N4 NEGATIVE CONTROL: outside the gate the same deletion is refused by the existing guard', async () => {
    const u = await person();
    const m = await memory(u);
    const e = await refusedNow(() => q('DELETE FROM public.memories WHERE id = $1', [m]), 'ungated deletion');
    assert.equal(e.code, '55000', e.message);
    assert.equal(await has('public.memories', m), true);
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [{ n }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.erasure_run_subjects WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)
      + (SELECT count(*) FROM public.conversation_sessions WHERE user_id = $1)
      + (SELECT count(*) FROM public.memories WHERE user_id = $1)
      + (SELECT count(*) FROM public.hypotheses WHERE user_id = $1) AS n`, [u]);
    assert.equal(Number(n), 0, `${label}: the erasure records, marks, decisions and every item leave with the account`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}
async function removeText() {
  if (!textInstalled) return;
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
  await q('COMMIT');
  textInstalled = false;
}

runVerifier('0237', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '180s'");
  await b.query('SET ROLE service_role'); await b.query("SET lock_timeout = '20s'");
  assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.consent_texts')).n), 0, 'the verifier runs on a database whose catalogue is empty');
  const report = createScenarioReport('0237', {
    query: q,
    restore: async () => {
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined);
      await b.query('ROLLBACK').catch(() => undefined); await b.query('SET ROLE service_role').catch(() => undefined);
    },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('deletions'); await deletions(report); await closeLiveGate();
  setStage('job'); await job(report);
  setStage('resumable'); await resumable(report);
  setStage('controls'); await controls(report);
  setStage('erasure');
  await report.section('E1 the account erasure still removes everything, the erasure records included; nothing remains', async () => {
    await erase();
    await removeText();
    const [{ residue }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.erasure_runs) + (SELECT count(*) FROM cognition_private.erasure_run_subjects)
      + (SELECT count(*) FROM cognition_private.consent_heads) + (SELECT count(*) FROM cognition_private.consent_texts)
      + (SELECT count(*) FROM cognition_private.suppression_marks) + (SELECT count(*) FROM personal_data_private.erasure_authorizations) AS residue`);
    assert.equal(Number(residue), 0, 'the run leaves nothing behind');
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await b.query('ROLLBACK').catch(() => undefined); await closeLiveGate(); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined);
  }
});
