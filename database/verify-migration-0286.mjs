// Real-PostgreSQL verifier for migration 0286 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 3, contract amendment 7): STEWARDSHIP'S
// CONSIDERATION MEMORY - the content-free record of each answered signal, its fenced writer, its read at the topics' present
// heads, and its erasure. Synthetic data only: no provider is called, every text is placeholder text. Every scenario runs
// inside one transaction that is ROLLED BACK.
//
//   C1  catalogue: the table default-deny (RLS on, owned by postgres, no application privilege), its checks (kinds, ids,
//       heads aligned with topics, code-shaped outcome), its foreign keys (the account and the conversation, cascading) and
//       its ACCOUNT_CASCADE registration; the two server functions SECURITY DEFINER, service_role only (PUBLIC, anon,
//       authenticated: none); the read STABLE; the cognition_private helpers executed by no application role; the erasure
//       step and its residue check carry this migration's edit and every earlier one
//   W1  THE WRITER: RECORDED (units stored sorted, no text anywhere); once per (kind, subjects, heads, outcome) - DUPLICATE;
//       another outcome at the same heads is a second record; a head that is not the topic's head is STALE; another
//       person's topic, unit or episode, a topic not in force - NOT_FOUND; every malformed request refused (22023)
//   F1  THE FENCE: LEGACY / HELD - NOT_ACTIVE, nothing read; SHADOW reads and writes; a moved epoch -
//       DISCARDED_CONSENT_CHANGED; consent withdrawn - DISCARDED, nothing read; a barred topic, unit or conversation of the
//       episode - DISCARDED, nothing written
//   R1  THE READ: a record is returned only while EVERY head it names is still its topic's head (a new revision re-opens it);
//       only records whose topics are all among the given ones; another person's ids: nothing; bounds (200, no NULL)
//   E1  ERASURE: a topic's governed deletion erases the records naming it (others stay); a topic KEPT by a conversation's
//       deletion (0256), a record asked in that conversation, and a record naming a unit of it are targeted by the run's
//       step 0 (and a record naming a unit that no longer exists); a consent erasure erases every record of the person; the
//       account and the conversation cascade (foreign keys); the residue check counts none afterwards
//   G1  DEFAULT-DENY: anon / authenticated cannot call either function nor read the table; service_role cannot read it
//       directly, only through the read
//   N1  IN-PLACE NEGATIVE CONTROLS (inside the rolled-back transaction, nothing persists): with the read's head filter
//       removed, a record at a superseded head IS returned (R1 would fail); with the erasure predicate disabled, a deleted
//       topic's record survives its run and the residue check reports it (E1 would fail)
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v).catch((e) => { if (process.env.VERIFY_DEBUG) console.error('SQLERR', e.code, e.message, e.detail ?? '', String(sql).slice(0, 110)); throw e; });
const rows = async (sql, v = []) => (await q(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9286';
const READ = 'public.server_read_stewardship_considerations_v1(uuid,uuid[])';
const WRITE = 'public.server_record_stewardship_consideration_v1(uuid,bigint,uuid,text,uuid[],uuid[],uuid[],text)';
const TABLE = 'cognition_private.stewardship_considerations';

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return await rows(sql, v); } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function rolledBack(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
async function errorOf(work) {
  await q('SAVEPOINT probe');
  try { await work(); await q('RELEASE SAVEPOINT probe'); return null; } catch (e) { await q('ROLLBACK TO SAVEPOINT probe'); await q('RESET ROLE').catch(() => undefined); return e; }
}
async function replica(work) {
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); } finally { await q("SET LOCAL session_replication_role = 'origin'"); }
}

// ----------------------------------------------------------------------------------------------------------- fixtures
const setMode = (u, responsibility, mode) => q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0286']);
async function person(modes = { STEWARDSHIP: 'ACTIVE' }) {
  const u = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  if ((await one('SELECT count(*)::int n FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION])).n === 0) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  }
  assert.equal((await rows('SELECT * FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(u, r, m);
  return u;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function units(u, s, n) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at)
             VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x', clock_timestamp() + make_interval(secs => $4))`, [turn, s, u, sp]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [unit, u, s, turn, batch, sp]);
    out.push({ id: unit, sp, turn, s, batch });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
const unitResult = (u, unit, outcome, focus = null, thread = null) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '{}'::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, focus, thread]));
/** A topic established at `unit` with ANDEEL's first name `name` - written around the triggers, no Home. */
async function topic(u, unit, name) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, unit.s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface,
               source_kind, created_at) VALUES ($1, 0, $2, $3, $4, 0, 'x', 'ESTABLISHMENT', now())`, [id, u, unit.s, unit.id]);
    if (name !== null) await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, name]);
  });
  await unitResult(u, unit, 'ESTABLISH_NEW', focus, id);
  return { id, focus, handle };
}
/** One ended episode of the conversation (the run's trigger); a message run's id is its first turn's. */
async function episode(u, s, first, last) {
  const id = first;
  await replica(() => q(`INSERT INTO cognition_private.conversation_episodes (id, user_id, session_id, episode_kind, call_id, ordinal, first_turn_id, last_turn_id,
      turn_count, user_turn_count, written_count, voice_note_count, started_at, last_activity_at, boundary_at, boundary_kind, silence_ms, rule_version, derived_at)
      VALUES ($1, $2, $3, 'MESSAGE_RUN', NULL, 1, $1, $4, 4, 4, 4, 0, now() - interval '2 hours', now() - interval '90 minutes', now() - interval '80 minutes', 'SILENCE',
              300000, 'EPISODE_V1', now())`, [id, u, s, last]));
  return id;
}
/** A person in `modes` with one conversation, one ended episode and three topics. */
async function world(modes = { STEWARDSHIP: 'ACTIVE' }) {
  const u = await person(modes);
  const s = await newSession(u);
  const x = await units(u, s, 4);
  const t1 = await topic(u, x[0], 'اسم أ');
  const t2 = await topic(u, x[1], 'اسم ب');
  const t3 = await topic(u, x[2], null);
  const e = await episode(u, s, x[0].turn, x[3].turn);
  return { u, s, x, e, t1: t1.id, t2: t2.id, t3: t3.id, T1: t1 };
}
const epochOf = async (u) => Number((await one('SELECT coalesce((SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1), 1) e', [u])).e);
const headOf = async (t) => (await one('SELECT cognition_private.revision_head_v1($1) h', [t])).h;
/** An OPERATOR NAME revision of the topic: a new head (STEWARDSHIP's mode governs the operator writer). */
async function revise(u, t, name) {
  const [r] = await server('SELECT * FROM public.server_record_understanding_revision_v1($1, $2::jsonb)', [u, JSON.stringify({
    revisionId: randomUUID(), kind: 'NAME', author: 'OPERATOR', reasonCode: 'VERIFY_0286', basisRevisionId: await headOf(t), threadId: t, nameText: name })]);
  assert.equal(r.outcome, 'APPLIED', 'the revision applied');
  return headOf(t);
}
async function write(u, { episodeId, kind = 'GROUNDING_REVIEW', threads, heads = null, cus = [], outcome = 'NONE', epoch = null }) {
  const e = epoch ?? await epochOf(u);
  const h = heads ?? await Promise.all(threads.map(headOf));
  return (await server(`SELECT outcome FROM ${WRITE.replace(/\(.*/u, '')}($1, $2, $3, $4, $5::uuid[], $6::uuid[], $7::uuid[], $8)`, [u, e, episodeId, kind, threads, h, cus, outcome]))[0].outcome;
}
const read = (u, ids) => server(`SELECT signal_kind, thread_ids, head_revision_ids, cu_ids, outcome FROM ${READ.replace(/\(.*/u, '')}($1, $2::uuid[])`, [u, ids]);
const count = async (u) => Number((await one(`SELECT count(*)::int n FROM ${TABLE} WHERE user_id = $1`, [u])).n);
const mark = (u, kind, id) => replica(() => q(`INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
    VALUES ($1, $2, $3, 'OWNER_DELETION', gen_random_uuid())`, [u, kind, id]));
const del = async (u, kind, id) => (await rows('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id]))[0].outcome;
const runOf = (u, kind, id) => one('SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]);
async function eraseToEnd(run) {
  for (let pass = 0; pass < 30; pass += 1) {
    const [r] = await rows('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (r.run_state === 'ERASED' || r.outcome === 'ALREADY_FINISHED' || !['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r;
  }
  throw new Error('the erasure run did not finish');
}
const kinds = async (run, id) => (await rows('SELECT kind FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND id = $2 ORDER BY kind', [run, id])).map((r) => r.kind);
const remaining = async (run) => (await one('SELECT cognition_private.erasure_remaining_v1(r) x FROM cognition_private.erasure_runs r WHERE r.id = $1', [run])).x;

async function main() {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0286', { restore: () => q('RESET ROLE').catch(() => undefined) });
  const inner = report.section.bind(report);
  report.section = (name, body) => inner(name, async () => {
    try { return await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
  });

  await report.section('C1 catalogue: default-deny table, its checks and keys, service_role-only functions, the erasure edits', async () => {
    const t = await one("SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) o FROM pg_class c WHERE c.oid = $1::regclass", [TABLE]);
    assert.deepEqual([t.rls, t.o], [true, 'postgres']);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one('SELECT has_table_privilege($1, $2::regclass, \'SELECT,INSERT,UPDATE,DELETE\') x', [role, TABLE])).x, false, `${role} on the table`);
    }
    const columns = (await rows("SELECT column_name c FROM information_schema.columns WHERE table_schema = 'cognition_private' AND table_name = 'stewardship_considerations' ORDER BY ordinal_position")).map((r) => r.c);
    assert.deepEqual(columns, ['id', 'user_id', 'signal_kind', 'thread_ids', 'head_revision_ids', 'cu_ids', 'outcome', 'episode_id', 'session_id', 'considered_at'],
      'content-free: ids, codes and an instant only');
    const fks = await rows("SELECT confrelid::regclass::text r, confdeltype d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY 1", [TABLE]);
    assert.deepEqual(fks.map((f) => [f.r.replace(/^public\./u, ''), f.d]).sort(), [['conversation_sessions', 'c'], ['users', 'c']], 'the conversation and the account, cascading');
    assert.equal((await one("SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1", [TABLE])).coverage, 'ACCOUNT_CASCADE');
    for (const fn of [READ, WRITE]) {
      const p = await one('SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o FROM pg_proc p WHERE p.oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.d, p.o], [true, 'postgres'], fn);
      assert.equal((await one("SELECT has_function_privilege('service_role', $1, 'EXECUTE') x", [fn])).x, true, `service_role ${fn}`);
      for (const role of ['anon', 'authenticated']) assert.equal((await one('SELECT has_function_privilege($1, $2, \'EXECUTE\') x', [role, fn])).x, false, `${role} ${fn}`);
      assert.equal((await one(`SELECT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
          WHERE p.oid = $1::regprocedure AND x.grantee = 0) e`, [fn])).e, false, `PUBLIC ${fn}`);
    }
    assert.equal((await one('SELECT provolatile v FROM pg_proc WHERE oid = $1::regprocedure', [READ])).v, 's', 'the read is STABLE');
    for (const fn of ['cognition_private.erasure_consideration_targeted_v1(cognition_private.erasure_runs,uuid[],uuid[],uuid)',
      'cognition_private.erase_stewardship_considerations_v1(cognition_private.erasure_runs)']) {
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one('SELECT has_function_privilege($1, $2, \'EXECUTE\') x', [role, fn])).x, false, `${role} ${fn}`);
    }
    const step = (await one("SELECT prosrc s FROM pg_proc WHERE oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure")).s;
    for (const needle of ['cognition_private.erase_stewardship_considerations_v1(p_run)', 'cognition_private.erase_knowledge_embeddings_v1(p_run)',
      'cognition_private.erasure_withdraw_replays_v1(p_run)', "cognition_private.pending_corrections"]) assert.ok(step.includes(needle), `erasure step: ${needle}`);
    const residue = (await one("SELECT prosrc s FROM pg_proc WHERE oid = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure")).s;
    for (const needle of ['cognition_private.erasure_consideration_targeted_v1(', 'cognition_private.erasure_understanding_revisions_v1(p_run.id)',
      'cognition_private.erasure_embedding_targeted_v1(', 'cognition_private.pending_corrections']) assert.ok(residue.includes(needle), `residue check: ${needle}`);
    await rolledBack(async () => {
      const w = await world();
      const direct = (over) => errorOf(() => q(`INSERT INTO ${TABLE} (user_id, signal_kind, thread_ids, head_revision_ids, cu_ids, outcome, episode_id, session_id)
          VALUES ($1, $2, $3::uuid[], $4::uuid[], $5::uuid[], $6, $7, $8)`, [w.u, over.kind ?? 'THIN_TOPIC', over.threads ?? [w.t1], over.heads ?? [null],
        over.cus ?? [], over.outcome ?? 'NONE', w.e, w.s]));
      assert.equal(await direct({}), null, 'a well-formed row');
      assert.equal((await direct({ kind: 'SOMETHING' }))?.code, '23514', 'an unknown kind');
      assert.equal((await direct({ outcome: 'not a code' }))?.code, '23514', 'an outcome that is no code');
      assert.equal((await direct({ heads: [null, null] }))?.code, '23514', 'heads not aligned with topics');
      assert.equal((await direct({ threads: [] , heads: [] }))?.code, '23514', 'no topic');
    });
  });

  await report.section('W1 the writer: recorded, once per answer at the same heads, stale refused, not found, malformed refused', async () => {
    await rolledBack(async () => {
      const w = await world();
      const other = await world();
      const h1 = await revise(w.u, w.t1, 'اسم أ ٢');
      assert.equal(await write(w.u, { episodeId: w.e, kind: 'LIKELY_DUPLICATE', threads: [w.t1, w.t2] }), 'RECORDED');
      assert.equal(await write(w.u, { episodeId: w.e, kind: 'LIKELY_DUPLICATE', threads: [w.t1, w.t2] }), 'DUPLICATE', 'once per answer');
      assert.equal(await write(w.u, { episodeId: w.e, kind: 'LIKELY_DUPLICATE', threads: [w.t1, w.t2], outcome: 'MERGE_WITHOUT_IDENTITY' }), 'RECORDED', 'another outcome');
      // The pointed units are stored sorted (a set); the same set in another order is the same answer.
      const [u1, u2] = [w.x[0].id, w.x[1].id].sort();
      assert.equal(await write(w.u, { episodeId: w.e, kind: 'TWO_MATTERS', threads: [w.t1], cus: [u2, u1] }), 'RECORDED');
      assert.equal(await write(w.u, { episodeId: w.e, kind: 'TWO_MATTERS', threads: [w.t1], cus: [u1, u2] }), 'DUPLICATE');
      assert.deepEqual((await one(`SELECT cu_ids FROM ${TABLE} WHERE user_id = $1 AND signal_kind = 'TWO_MATTERS'`, [w.u])).cu_ids, [u1, u2]);
      const stored = await one(`SELECT thread_ids, head_revision_ids, episode_id, session_id FROM ${TABLE} WHERE user_id = $1 AND signal_kind = 'LIKELY_DUPLICATE' LIMIT 1`, [w.u]);
      assert.deepEqual([stored.thread_ids, stored.head_revision_ids, stored.episode_id, stored.session_id], [[w.t1, w.t2], [h1, null], w.e, w.s]);
      // STALE: a head that is not the topic's head now (the record would describe a world that no longer is).
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1], heads: [null] }), 'STALE');
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t2], heads: [h1] }), 'STALE');
      // NOT_FOUND: another person's topic, unit or episode; a topic not in force.
      assert.equal(await write(other.u, { episodeId: other.e, threads: [w.t1] }), 'NOT_FOUND', 'another person\'s topic');
      assert.equal(await write(other.u, { episodeId: other.e, kind: 'MISATTRIBUTED_UNIT', threads: [other.t1], cus: [w.x[0].id] }), 'NOT_FOUND', 'another person\'s unit');
      assert.equal(await write(w.u, { episodeId: other.e, threads: [w.t1] }), 'NOT_FOUND', 'another person\'s episode');
      const [retired] = await server('SELECT * FROM public.server_record_understanding_revision_v1($1, $2)', [w.u, JSON.stringify({
        revisionId: randomUUID(), kind: 'RETIREMENT', author: 'OPERATOR', reasonCode: 'VERIFY_0286', threadId: w.t3, basisRevisionId: await headOf(w.t3) })]);
      assert.equal(retired.outcome, 'APPLIED');
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t3] }), 'NOT_FOUND', 'a topic not in force');
      assert.equal(await count(other.u), 0);
      assert.equal(await count(w.u), 3);
      // Malformed: refused before anything (22023).
      for (const [label, call] of [
        ['kind', () => write(w.u, { episodeId: w.e, kind: 'SOMETHING', threads: [w.t2] })],
        ['outcome', () => write(w.u, { episodeId: w.e, threads: [w.t2], outcome: 'none' })],
        ['heads', () => write(w.u, { episodeId: w.e, threads: [w.t2], heads: [null, null] })],
        ['no topic', () => write(w.u, { episodeId: w.e, threads: [], heads: [] })],
        ['a NULL topic', () => write(w.u, { episodeId: w.e, threads: [null], heads: [null] })],
        ['a repeated topic', () => write(w.u, { episodeId: w.e, kind: 'LIKELY_DUPLICATE', threads: [w.t2, w.t2], heads: [null, null] })],
        ['17 topics', () => write(w.u, { episodeId: w.e, threads: Array.from({ length: 17 }, () => randomUUID()), heads: Array.from({ length: 17 }, () => null) })],
        ['65 units', () => write(w.u, { episodeId: w.e, threads: [w.t2], cus: Array.from({ length: 65 }, () => randomUUID()) })],
        ['a NULL unit', () => write(w.u, { episodeId: w.e, threads: [w.t2], cus: [null] })],
      ]) assert.equal((await errorOf(call))?.code, '22023', label);
    });
  });

  await report.section('F1 the fence: mode, consent, epoch, the bar - refused, nothing written, nothing read', async () => {
    await rolledBack(async () => {
      for (const modes of [{}, { STEWARDSHIP: 'HELD' }]) {
        const w = await world(modes);
        assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1] }), 'NOT_ACTIVE', JSON.stringify(modes));
        assert.equal(await count(w.u), 0);
        await replica(() => q(`INSERT INTO ${TABLE} (user_id, signal_kind, thread_ids, head_revision_ids, cu_ids, outcome, episode_id, session_id)
            VALUES ($1, 'THIN_TOPIC', ARRAY[$2]::uuid[], ARRAY[NULL]::uuid[], '{}', 'NONE', $3, $4)`, [w.u, w.t1, w.e, w.s]));
        assert.deepEqual(await read(w.u, [w.t1]), [], `${JSON.stringify(modes)}: nothing read`);
      }
      const shadow = await world({ STEWARDSHIP: 'SHADOW' });
      assert.equal(await write(shadow.u, { episodeId: shadow.e, threads: [shadow.t1], outcome: 'SHADOW_ONLY' }), 'RECORDED', 'SHADOW writes');
      assert.equal((await read(shadow.u, [shadow.t1])).length, 1, 'SHADOW reads');
    });
    await rolledBack(async () => {
      const w = await world();
      const e = await epochOf(w.u);
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1], epoch: e + 1 }), 'DISCARDED_CONSENT_CHANGED', 'the run began under another consent');
      assert.equal(await count(w.u), 0);
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1] }), 'RECORDED');
      assert.equal((await server('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [w.u, randomUUID()]))[0].outcome, 'WITHDRAWN');
      assert.deepEqual(await read(w.u, [w.t1, w.t2]), [], 'withdrawn: nothing read');
      assert.match(await write(w.u, { episodeId: w.e, threads: [w.t2] }), /^DISCARDED_/u, 'withdrawn: refused');
      assert.equal(await count(w.u), 1);
    });
    await rolledBack(async () => {
      // A barred topic, a barred unit, a barred conversation of the episode: refused, nothing written.
      const w = await world();
      await mark(w.u, 'THREAD', w.t1);
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1] }), 'DISCARDED_SUPPRESSED', 'a barred topic');
      await mark(w.u, 'UNIT', w.x[3].id);
      assert.equal(await write(w.u, { episodeId: w.e, kind: 'MISATTRIBUTED_UNIT', threads: [w.t2], cus: [w.x[3].id] }), 'DISCARDED_SUPPRESSED', 'a barred unit');
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t2] }), 'RECORDED', 'an unbarred topic of the same person');
      await mark(w.u, 'SESSION', w.s);
      assert.match(await write(w.u, { episodeId: w.e, kind: 'THIN_TOPIC', threads: [w.t2] }), /^DISCARDED_/u, 'the episode\'s conversation barred');
      assert.equal(await count(w.u), 1);
    });
  });

  await report.section('R1 the read: only at the present heads (a revision re-opens), only the given topics, default-deny, bounds', async () => {
    await rolledBack(async () => {
      const w = await world();
      const other = await world();
      assert.equal(await write(w.u, { episodeId: w.e, kind: 'LIKELY_DUPLICATE', threads: [w.t1, w.t2] }), 'RECORDED');
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t3] }), 'RECORDED');
      let got = await read(w.u, [w.t1, w.t2, w.t3]);
      assert.deepEqual(got.map((r) => r.signal_kind).sort(), ['GROUNDING_REVIEW', 'LIKELY_DUPLICATE']);
      assert.deepEqual((await read(w.u, [w.t1, w.t3])).map((r) => r.signal_kind), ['GROUNDING_REVIEW'], 'a record whose topics are not all given is not returned');
      // A new head of ONE of its topics: the pair's record is no longer returned (the signal is open again); the other stays.
      const h2 = await revise(w.u, w.t2, 'اسم ب ٢');
      got = await read(w.u, [w.t1, w.t2, w.t3]);
      assert.deepEqual(got.map((r) => r.signal_kind), ['GROUNDING_REVIEW'], 're-opened by a new head');
      // Answered again at the new head: returned again.
      assert.equal(await write(w.u, { episodeId: w.e, kind: 'LIKELY_DUPLICATE', threads: [w.t1, w.t2] }), 'RECORDED');
      got = await read(w.u, [w.t1, w.t2, w.t3]);
      assert.deepEqual(got.find((r) => r.signal_kind === 'LIKELY_DUPLICATE').head_revision_ids, [null, h2]);
      assert.equal(await count(w.u), 3, 'the superseded record stays (erased with its topics), only never read');
      assert.deepEqual(await read(other.u, [w.t1, w.t2, w.t3]), [], 'another person: nothing');
      assert.deepEqual(await read(w.u, []), []);
      assert.equal((await errorOf(() => read(w.u, Array.from({ length: 201 }, () => randomUUID()))))?.code, '22023', 'at most 200');
      assert.equal((await errorOf(() => read(w.u, [w.t1, null])))?.code, '22023', 'no NULL id');
    });
  });

  await report.section('E1 erasure: a deleted topic, a kept topic and its conversation, a consent erasure, the account - nothing remains', async () => {
    await rolledBack(async () => {
      // The topic's governed deletion: the records naming it go; another topic's record stays.
      const w = await world();
      assert.equal(await write(w.u, { episodeId: w.e, kind: 'LIKELY_DUPLICATE', threads: [w.t1, w.t2] }), 'RECORDED');
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1] }), 'RECORDED');
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t2] }), 'RECORDED');
      assert.equal(await del(w.u, 'THREAD', w.t1), 'DELETED');
      const run = await runOf(w.u, 'THREAD', w.t1);
      await eraseToEnd(run.id);
      assert.equal((await runOf(w.u, 'THREAD', w.t1)).state, 'ERASED');
      assert.equal(Number((await one(`SELECT count(*)::int n FROM ${TABLE} WHERE $1 = ANY (thread_ids)`, [w.t1])).n), 0, 'no record names the deleted topic');
      assert.equal(await count(w.u), 1, 'the other topic\'s record stays');
      assert.equal(await remaining(run.id), false, 'the residue check counts none');
    });
    await rolledBack(async () => {
      // A conversation's deletion: a topic KEPT on independent evidence (0256), a record asked in that conversation, a record
      // naming a unit of it - all targeted by the run's step 0; a record of another conversation about another topic stays.
      // (The run's later steps detach the kept topic - a Home-world update this Home-free fixture cannot carry - so the step's
      // own erasure function is called with the expanded run, as verify-0284 E1 does.)
      const w = await world();
      const s2 = await newSession(w.u);
      const [b, c, d] = await units(w.u, s2, 3);
      await unitResult(w.u, b, 'ATTEND_EXISTING', w.T1.focus, w.t1);
      const outside = (await topic(w.u, c, 'اسم د')).id;
      const e2 = await episode(w.u, s2, b.turn, d.turn);
      assert.equal(await write(w.u, { episodeId: e2, threads: [w.t1] }), 'RECORDED', 'about the kept topic');
      assert.equal(await write(w.u, { episodeId: w.e, threads: [outside] }), 'RECORDED', 'asked in the deleted conversation');
      assert.equal(await write(w.u, { episodeId: e2, kind: 'MISATTRIBUTED_UNIT', threads: [outside], cus: [w.x[3].id] }), 'RECORDED', 'naming a unit of it');
      assert.equal(await write(w.u, { episodeId: e2, kind: 'THIN_TOPIC', threads: [outside] }), 'RECORDED', 'outside the closure');
      assert.equal(await del(w.u, 'SESSION', w.s), 'DELETED');
      const run = await runOf(w.u, 'SESSION', w.s);
      assert.deepEqual(await kinds(run.id, w.t1), ['THREAD_KEPT'], 'kept on independent evidence');
      const targeted = async (threads, cus, session) => (await one(`SELECT cognition_private.erasure_consideration_targeted_v1(r, $2::uuid[], $3::uuid[], $4) t
          FROM cognition_private.erasure_runs r WHERE r.id = $1`, [run.id, threads, cus, session])).t;
      assert.deepEqual([await targeted([w.t1], [], s2), await targeted([outside], [], w.s), await targeted([outside], [w.x[3].id], s2),
        await targeted([outside], [], s2), await targeted([outside], [randomUUID()], s2)], [true, true, true, false, true],
        'kept topic / asked in it / a unit of it / outside / a unit that no longer exists');
      assert.equal(await remaining(run.id), true, 'before the step: residue');
      await one('SELECT cognition_private.erase_stewardship_considerations_v1(r) n FROM cognition_private.erasure_runs r WHERE r.id = $1', [run.id]);
      assert.deepEqual((await rows(`SELECT signal_kind k FROM ${TABLE} WHERE user_id = $1`, [w.u])).map((r) => r.k), ['THIN_TOPIC'], 'only the record outside the closure');
    });
    await rolledBack(async () => {
      // A consent erasure: every record of the person.
      const w = await world();
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1] }), 'RECORDED');
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t2] }), 'RECORDED');
      assert.equal((await server('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [w.u, randomUUID()]))[0].outcome, 'WITHDRAWN');
      await replica(() => q("UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - interval '31 days', erase_due_at = withdrawn_at - interval '1 day' WHERE user_id = $1", [w.u]));
      await server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
      const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [w.u]))?.id;
      assert.ok(run, 'the due withdrawal is scheduled');
      await eraseToEnd(run);
      assert.equal(await count(w.u), 0, 'every record of the person');
      assert.equal(await remaining(run), false, 'the residue check counts none');
    });
    await rolledBack(async () => {
      // The conversation's and the account's foreign keys cascade (the governed paths above prove the run end to end).
      const w = await world();
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1] }), 'RECORDED');
      // What is proved here is the keys and the registration (the account erasure removes the person's other rows first).
      const fks = await rows(`SELECT replace(confrelid::regclass::text, 'public.', '') r, confdeltype d, pg_get_constraintdef(oid) def FROM pg_constraint
          WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY 1`, [TABLE]);
      assert.deepEqual(fks.map((f) => [f.r, f.d]), [['conversation_sessions', 'c'], ['users', 'c']]);
      assert.match(fks[0].def, /\(session_id, user_id\)/u, 'the conversation key carries the person (no cross-person reference)');
      assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [TABLE])).coverage, 'ACCOUNT_CASCADE');
    });
  });

  await report.section('G1 default-deny: no client role calls the functions or reads the table; service_role only through the read', async () => {
    await rolledBack(async () => {
      const w = await world();
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1] }), 'RECORDED');
      for (const role of ['anon', 'authenticated']) {
        for (const call of [
          () => q(`SELECT * FROM ${READ.replace(/\(.*/u, '')}($1, $2::uuid[])`, [w.u, [w.t1]]),
          () => q(`SELECT * FROM ${WRITE.replace(/\(.*/u, '')}($1, 1, $2, 'THIN_TOPIC', $3::uuid[], ARRAY[NULL]::uuid[], '{}'::uuid[], 'NONE')`, [w.u, w.e, [w.t1]]),
          () => q(`SELECT count(*) FROM ${TABLE}`),
        ]) {
          await q(`SET ROLE ${role}`);
          assert.equal((await errorOf(call))?.code, '42501', `${role} refused`);
        }
      }
      await q('SET ROLE service_role');
      assert.equal((await errorOf(() => q(`SELECT count(*) FROM ${TABLE}`)))?.code, '42501', 'service_role reads only through the read');
      await q('RESET ROLE');
    });
  });

  await report.section('N1 in-place negative controls: without the head filter or the erasure predicate, R1 and E1 would fail', async () => {
    await rolledBack(async () => {
      const w = await world();
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1] }), 'RECORDED');
      await revise(w.u, w.t1, 'اسم أ ٣');
      assert.deepEqual(await read(w.u, [w.t1]), [], 'with the filter: the superseded record is not read');
      // The read WITHOUT its head filter (this transaction only).
      const def = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [READ])).d;
      const filter = /\n\s+AND NOT EXISTS \(SELECT 1 FROM unnest\(c\.thread_ids, c\.head_revision_ids\) z\(t, h\)\n\s+WHERE z\.h IS DISTINCT FROM cognition_private\.revision_head_v1\(z\.t\)\)/u;
      assert.match(def, filter, 'the filter is where the control removes it');
      await q(def.replace(filter, ''));
      assert.equal((await read(w.u, [w.t1])).length, 1, 'without it the superseded record IS read: R1 would fail');
    });
    await rolledBack(async () => {
      const w = await world();
      assert.equal(await write(w.u, { episodeId: w.e, threads: [w.t1] }), 'RECORDED');
      // The erasure predicate disabled (this transaction only).
      await q(`CREATE OR REPLACE FUNCTION cognition_private.erasure_consideration_targeted_v1(p_run cognition_private.erasure_runs, p_thread_ids uuid[], p_cu_ids uuid[],
          p_session_id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT false $$`);
      assert.equal(await del(w.u, 'THREAD', w.t1), 'DELETED');
      const run = await runOf(w.u, 'THREAD', w.t1);
      await rows('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run.id]);
      assert.equal(Number((await one(`SELECT count(*)::int n FROM ${TABLE} WHERE $1 = ANY (thread_ids)`, [w.t1])).n), 1,
        'without it the deleted topic\'s record survives its run: E1 would fail');
    });
  });

  const summary = report.print();
  await a.end();
  if (summary.failed > 0) {
    console.error(`verify-migration-0286 FAILED: ${summary.failed} of ${summary.total}`);
    process.exitCode = 1;
  } else {
    console.log(`verify-migration-0286: every check passed (${summary.total})`);
  }
}

main().catch(async (error) => {
  console.error('verify-migration-0286 FAILED');
  console.error(error);
  await a.end().catch(() => undefined);
  process.exitCode = 1;
});
