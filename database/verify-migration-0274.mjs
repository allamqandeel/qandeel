// Real-PostgreSQL verifier for migration 0274 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 2, targeted semantic correction).
// Synthetic data only: no provider is called, every text is placeholder text. Every scenario runs inside one transaction
// that is ROLLED BACK, so nothing is left to erase.
//
//   C1  catalogue: one new server-channel definer (service_role only) and one private predicate; the identity guard of
//       0272 is the same function on the same five tables, now reading the identity FAMILY; no table, column or trigger
//       was added
//   I1  THE IDENTITY FAMILY: on each of the five guarded tables a writer that is not the marked interpretation writer of
//       an ACTIVE person is refused for the first version AND for a later version of the interpretation prompt; a version
//       outside the family (another prompt, a malformed version) passes the guard; the marked writer of an ACTIVE person
//       passes it with a later version
//   N1  NEGATIVE CONTROL: 0272's equality restored - a later version of the prompt is written by anyone
//   A1  THE CURRENT ATTRIBUTION: a unit placed in a topic is answered with it; a unit with a committed result and no
//       topic is answered with none; a unit without a committed result, and another person's unit, are not answered
//   A2  FILLING IN, NEVER EARLIER: the interpretation attributes an earlier, unattributed unit to the topic it is evidence
//       of (a grounded re-attribution, the 0272 writer); from that instant the unit reads under the topic in the current
//       understanding; as of its own position it still reads under none
//   A3  THE READ FENCE AND THE MODES: LEGACY, SHADOW and HELD persons are answered nothing; a paused analysis answers
//       nothing; a deleted conversation's units are not answered; a unit of a deleted topic is not answered (the topic is
//       never named)
//   N2  NEGATIVE CONTROL: the mode gate removed - a LEGACY person is answered
//   L1  the request is validated (a NULL id, more than 256 ids, a NULL array); anon and a signed-in person cannot call it
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9274';
const READ = 'public.server_read_unit_attribution_v1(uuid,uuid[])';
const GUARD = 'cognition_private.guard_interpretation_identity_v1()';
const GUARDED = { conversation_focus_commit_batches: 'focus_prompt_version', conversation_thread_commit_batches: 'thread_prompt_version',
  conversation_thread_semantic_commit_batches: 'continuity_prompt_version', conversation_thread_semantic_names: 'prompt_version',
  conversation_thread_semantic_relations: 'prompt_version' };
const IDENTITY_ERROR = 'COGNITION_INTERPRETATION_IDENTITY_WITHOUT_WRITER';

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return await rows(sql, v); } finally { await q('RESET ROLE').catch(() => undefined); }
}
/** `work` inside a transaction that is always rolled back. */
async function rolledBack(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
/** The error of `work` behind a savepoint (null when it did not fail); the surrounding transaction stays usable. */
async function errorOf(work) {
  await q('SAVEPOINT probe');
  try { await work(); await q('RELEASE SAVEPOINT probe'); return null; } catch (e) { await q('ROLLBACK TO SAVEPOINT probe'); await q('RESET ROLE').catch(() => undefined); return e; }
}
async function replica(work) {
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); } finally { await q("SET LOCAL session_replication_role = 'origin'"); }
}
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
  await q(body.replace(from, () => to));
}

// ----------------------------------------------------------------------------------------------------------- fixtures
const command = (fn, u, extra = []) => rows(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
const setMode = (u, responsibility, mode) => q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0274']);
async function person(modes = {}) {
  const u = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  if ((await one('SELECT count(*)::int n FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION])).n === 0) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  }
  assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION]))[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(u, r, m);
  return u;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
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
    out.push({ id: unit, sp, turn, s, role });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
/** A topic established at `unit` with its focus binding (written around the triggers: an earlier understanding). */
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, s, unit.id, unit.sp]);
  });
  return id;
}
/** The unit's committed result: placed in `thread`, or (null) read with no topic. */
async function result(u, unit, thread) {
  const focus = thread === null ? null : (await one('SELECT grounding_emerging_focus_id f FROM public.conversation_threads WHERE id = $1', [thread])).f;
  await replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
      emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, $7, '{}', NULL)`,
    [unit.id, u, unit.s, unit.sp, thread === null ? 'NO_THREAD_ACTION' : 'ATTEND_EXISTING', focus, thread]));
}
const read = async (u, ids) => Object.fromEntries((await server(`SELECT cu_id, thread_id FROM ${READ.replace('(uuid,uuid[])', '')}($1, $2::uuid[])`, [u, ids])).map((r) => [r.cu_id, r.thread_id]));
const unitTopic = async (cu, s = null, p = null) => (await one('SELECT (SELECT x.thread_id FROM cognition_private.projected_unit_results_v1($1, $2) x WHERE x.cu_id = $3) AS t', [s, p, cu])).t;
const del = async (u, kind, id) => (await rows('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id]))[0].outcome;
/** A person with one conversation: a (USER, no topic), b (USER, establishes T), c (USER, placed in T), d (USER, no committed result). */
async function world(modes = { INTERPRETATION: 'ACTIVE' }) {
  const u = await person(modes);
  const s = await newSession(u);
  const [ua, ub, uc, ud] = await units(u, s, ['USER', 'USER', 'USER', 'USER']);
  const T = await topic(u, s, ub);
  await result(u, ua, null);
  await result(u, ub, T);
  await result(u, uc, T);
  return { u, s, ua, ub, uc, ud, T };
}
/** The grounded re-attribution the interpretation writes for an earlier unit that is evidence of a topic (the API's shape). */
async function attribute(w, unit, thread) {
  const itemId = randomUUID();
  const item = { itemId, responsibility: 'INTERPRETATION', itemClass: 'KNOWLEDGE', itemKind: 'UNIT_ATTRIBUTION', subjectId: thread, sessionId: w.s,
    sourceCuId: unit.id, promptVersion: 'isr-01-interpretation-v2', references: [{ cuId: unit.id, owner: 'STATED' }, { cuId: w.ub.id, owner: 'STATED' }] };
  const revision = { revisionId: randomUUID(), kind: 'REATTRIBUTION', author: 'INTERPRETATION', reasonCode: 'EVIDENCE_OF_TOPIC', threadId: thread, subjectCuId: unit.id,
    basisRevisionId: (await one('SELECT cognition_private.revision_head_v1($1) AS h', [thread])).h, evidenceItemId: itemId, sessionId: w.s, sourceCuId: unit.id,
    promptVersion: 'isr-01-interpretation-v2', model: 'probe', reasoningEffort: 'medium' };
  const [r] = await server('SELECT outcome, reason_code FROM public.server_record_grounded_revision_v1($1, $2::jsonb, $3, $4::jsonb)',
    [w.u, JSON.stringify(item), null, JSON.stringify(revision)]);
  return [r.outcome, r.reason_code];
}

// ----------------------------------------------------------------------------------------------------------- scenarios
async function main() {
  await a.connect();
  const report = createScenarioReport('0274', { query: q, restore: () => q('RESET ROLE').catch(() => undefined) });

  await report.section('C1 catalogue: one server-channel definer, one private predicate, the same guard on the same five tables', async () => {
    const fn = await one(`SELECT p.prosecdef, p.provolatile, p.proconfig FROM pg_proc p WHERE p.oid = $1::regprocedure`, [READ]);
    assert.deepEqual([fn.prosecdef, fn.provolatile, fn.proconfig], [true, 's', ['search_path=""']]);
    for (const [role, expected] of [['service_role', true], ['authenticated', false], ['anon', false]]) {
      assert.equal((await one('SELECT has_function_privilege($1, $2, $3) AS h', [role, READ, 'EXECUTE'])).h, expected, role);
    }
    assert.equal((await one("SELECT has_function_privilege('authenticated', 'cognition_private.is_interpretation_identity_v1(text)', 'EXECUTE') AS h")).h, false);
    const guards = await rows(`SELECT c.relname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid
        WHERE NOT t.tgisinternal AND p.oid = $1::regprocedure AND t.tgenabled = 'O' ORDER BY c.relname`, [GUARD]);
    assert.deepEqual(guards.map((g) => g.relname), Object.keys(GUARDED).sort());
    assert.equal((await one('SELECT cognition_private.interpretation_identity_v1() AS i')).i, 'isr-01-interpretation-v1', "0272's first version is still answered");
    for (const [version, expected] of [['isr-01-interpretation-v1', true], ['isr-01-interpretation-v2', true], ['isr-01-interpretation-v10', true],
      ['isr-01-interpretation-v0', false], ['isr-01-interpretation-v', false], ['isr-01-consolidation-v1', false], ['x-isr-01-interpretation-v2', false],
      ['isr-01-interpretation-v2 ', false], [null, false]]) {
      assert.equal((await one('SELECT cognition_private.is_interpretation_identity_v1($1) AS i', [version])).i, expected, String(version));
    }
  });

  /** The error of a minimal INSERT naming `version` on a guarded table (the guard is the table's only BEFORE INSERT trigger). */
  const insertError = (table, column, u, version) => errorOf(() => q(`INSERT INTO public.${table} (user_id, ${column}) VALUES ($1, $2)`, [u, version]));
  const refusedByGuard = (e) => e !== null && e.code === '23514' && e.message === IDENTITY_ERROR;

  await report.section('I1 the identity family: every version of the interpretation prompt is the marked ACTIVE writer\'s alone', async () => {
    await rolledBack(async () => {
      const legacy = await person();
      const active = await person({ INTERPRETATION: 'ACTIVE' });
      for (const [table, column] of Object.entries(GUARDED)) {
        for (const version of ['isr-01-interpretation-v1', 'isr-01-interpretation-v2', 'isr-01-interpretation-v7', 'isr-01-interpretation-v8']) {
          assert.ok(refusedByGuard(await insertError(table, column, legacy, version)), `${table}: a LEGACY person, ${version}`);
          assert.ok(refusedByGuard(await insertError(table, column, active, version)), `${table}: an ACTIVE person without the writer's mark, ${version}`);
        }
        // Outside the family the guard does not speak (the minimal row then fails on the table's own constraints).
        for (const version of ['focus-resolution-anchored-v2', 'isr-01-consolidation-v1', 'isr-01-interpretation-v']) {
          const e = await insertError(table, column, legacy, version);
          assert.ok(e !== null && !refusedByGuard(e), `${table}: ${version} passes the guard`);
        }
        // The marked interpretation writer of an ACTIVE person passes the guard with a later version.
        await q("SELECT set_config('qandeel.cognition_writer', 'INTERPRETATION', true)");
        const marked = await insertError(table, column, active, 'isr-01-interpretation-v2');
        assert.ok(marked !== null && !refusedByGuard(marked), `${table}: the marked writer of an ACTIVE person passes the guard`);
        assert.ok(refusedByGuard(await insertError(table, column, legacy, 'isr-01-interpretation-v2')), `${table}: the mark alone, for a LEGACY person, is refused`);
        await q("SELECT set_config('qandeel.cognition_writer', '', true)");
      }
    });
  });

  await report.section('N1 NEGATIVE CONTROL: 0272\'s equality - a later version of the prompt is written by anyone', async () => {
    await rolledBack(async () => {
      await rewrite(GUARD, 'IF cognition_private.is_interpretation_identity_v1(pg_catalog.to_jsonb(NEW) ->> TG_ARGV[0]) /* ISR-01 (0274): every version */',
        'IF (pg_catalog.to_jsonb(NEW) ->> TG_ARGV[0]) = cognition_private.interpretation_identity_v1()');
      const legacy = await person();
      const e = await insertError('conversation_thread_semantic_names', 'prompt_version', legacy, 'isr-01-interpretation-v2');
      assert.ok(e !== null && !refusedByGuard(e), 'the later version passes the old guard');
      assert.ok(refusedByGuard(await insertError('conversation_thread_semantic_names', 'prompt_version', legacy, 'isr-01-interpretation-v1')), 'the first version is still refused');
    });
  });

  await report.section('A1 the current attribution: placed, unplaced, without a result, another person\'s', async () => {
    await rolledBack(async () => {
      const w = await world();
      const other = await world();
      const answer = await read(w.u, [w.ua.id, w.ub.id, w.uc.id, w.ud.id, other.uc.id]);
      assert.deepEqual(answer, { [w.ua.id]: null, [w.ub.id]: w.T, [w.uc.id]: w.T });
      assert.deepEqual(await read(w.u, []), {});
    });
  });

  await report.section('A2 filling in: an earlier unattributed unit joins its topic from that instant on, never earlier', async () => {
    await rolledBack(async () => {
      const w = await world({ INTERPRETATION: 'ACTIVE', CONSOLIDATION: 'ACTIVE', RECONCILIATION: 'ACTIVE' });
      assert.equal(await unitTopic(w.ua.id), null);
      assert.deepEqual(await attribute(w, w.ua, w.T), ['APPLIED', null]);
      assert.equal((await read(w.u, [w.ua.id]))[w.ua.id], w.T, 'the current understanding places the unit in its topic');
      assert.equal(await unitTopic(w.ua.id), w.T);
      assert.equal(await unitTopic(w.ua.id, w.s, w.ua.sp), null, 'as of its own position the unit still belongs to no topic');
      assert.equal(await unitTopic(w.ua.id, w.s, w.ub.sp), null, 'and as of every position before the revision');
      const revision = await one(`SELECT author, reason_code, revision_kind, subject_cu_id, thread_id, anchor_session_id, anchor_sp, detached
          FROM cognition_private.understanding_revisions WHERE user_id = $1`, [w.u]);
      assert.deepEqual([revision.author, revision.reason_code, revision.revision_kind, revision.subject_cu_id, revision.thread_id, revision.detached],
        ['INTERPRETATION', 'EVIDENCE_OF_TOPIC', 'REATTRIBUTION', w.ua.id, w.T, false]);
      assert.equal(revision.anchor_session_id, w.s);
      assert.equal(Number(revision.anchor_sp), w.ud.sp, "anchored at the conversation's committed head (CA-01 item 6)");
    });
  });

  await report.section('A3 the read fence and the modes', async () => {
    await rolledBack(async () => {
      for (const mode of [null, 'SHADOW', 'HELD']) {
        const w = await world(mode === null ? {} : { INTERPRETATION: mode });
        assert.deepEqual(await read(w.u, [w.ua.id, w.ub.id, w.uc.id]), {}, `${mode ?? 'LEGACY'}: nothing is answered`);
      }
      const paused = await world();
      assert.equal((await command('server_pause_cognitive_analysis_v1', paused.u))[0].outcome, 'PAUSED');
      assert.deepEqual(await read(paused.u, [paused.ua.id, paused.uc.id]), {}, 'a paused analysis answers nothing');
      const gone = await world();
      const s2 = await newSession(gone.u);
      const [kept] = await units(gone.u, s2, ['USER']);
      await result(gone.u, kept, null);
      assert.equal(await del(gone.u, 'SESSION', gone.s), 'DELETED');
      assert.deepEqual(await read(gone.u, [gone.ua.id, gone.uc.id, kept.id]), { [kept.id]: null }, 'a deleted conversation is not answered; the kept one is');
      const topicGone = await world();
      assert.equal(await del(topicGone.u, 'THREAD', topicGone.T), 'DELETED');
      const answer = await read(topicGone.u, [topicGone.ua.id, topicGone.uc.id]);
      assert.ok(!(topicGone.uc.id in answer) && !Object.values(answer).includes(topicGone.T), 'a deleted topic is never named, and its unit is not offered as free');
    });
  });

  await report.section('N2 NEGATIVE CONTROL: the mode gate removed - a LEGACY person is answered', async () => {
    await rolledBack(async () => {
      await rewrite(READ, "IF v_mode IS DISTINCT FROM 'ACTIVE' THEN RETURN; END IF;", '');
      const w = await world({});
      assert.deepEqual(await read(w.u, [w.ua.id]), { [w.ua.id]: null });
    });
  });

  await report.section('L1 the request is validated; only the server channel may call', async () => {
    await rolledBack(async () => {
      const w = await world();
      const invalid = async (ids) => { const e = await errorOf(() => server(`SELECT * FROM public.server_read_unit_attribution_v1($1, $2::uuid[])`, [w.u, ids])); assert.equal(e?.code, '22023'); };
      await invalid([w.ua.id, null]);
      await invalid(Array.from({ length: 257 }, () => randomUUID()));
      await invalid(null);
      for (const role of ['anon', 'authenticated']) {
        const e = await errorOf(async () => { await q(`SET ROLE ${role}`); await q('SELECT * FROM public.server_read_unit_attribution_v1($1, $2::uuid[])', [w.u, [w.ua.id]]); });
        assert.equal(e?.code, '42501', role);
      }
    });
  });

  report.print();
  report.assertAllPassed();
}

main().then(() => a.end(), async (error) => { console.error(error); await a.end().catch(() => undefined); process.exit(1); });
