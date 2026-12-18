// Real-PostgreSQL verifier for migration 0277 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 2, semantic completion: P-4 / P-5).
// Synthetic data only: no provider is called, every text is placeholder text. Every scenario runs inside one transaction
// that is ROLLED BACK, so nothing is left to erase.
//
//   C1  catalogue: ONE new server-channel definer (service_role only, STABLE); the migration adds no table, column,
//       trigger or writer
//   O1  AN OPEN MATTER, BY THE EXISTING WRITERS: an evidence item (CONSOLIDATION / KNOWLEDGE / OPEN_MATTER) with its
//       statement, written by server_record_evidence_item_v1 + server_record_evidence_statement_v1, is answered with its
//       statement, its units and the strand its units attend; from ANOTHER conversation it is answered too (no cutoff),
//       marked not of this conversation; an item of another kind, or without a statement, is not answered
//   O2  NO LONGER OPEN: once the strand its units attend is bound to a topic, or one of its units is placed in a topic, it
//       is not answered; two statements of one strand answer once (the latest)
//   O3  THE FENCES: a deleted conversation's matter is not answered; another person's is never answered
//   M1  MEMORY: only the ids given, only this person's, only ACTIVE, never a barred one; nothing is FOUND here
//   G1  THE MODES AND CONSENT: LEGACY, SHADOW and HELD persons, and a paused analysis, are answered nothing
//   N1  NEGATIVE CONTROL: the mode gate removed - a LEGACY person is answered
//   L1  the request is validated (a NULL array, a NULL id, more than 64 ids); anon and a signed-in person cannot call it
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';


const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9277';
const READ = 'public.server_read_interpretation_earlier_v1(uuid,uuid,uuid[])';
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
const setMode = (u, responsibility, mode) => q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0277']);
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
const del = async (u, kind, id) => (await rows('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id]))[0].outcome;
/** An open strand: a focus the given units attend (written around the triggers: an earlier understanding). */
async function strand(u, s, list) {
  const focus = randomUUID();
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [focus, u, s, list[0].id, list[0].sp]);
    for (const unit of list) {
      await q(`INSERT INTO public.conversation_emerging_focus_attention_events (cu_id, user_id, session_id, session_position, same_sp_event_sequence,
                 attention_kind, attention_reason, emerging_focus_id) VALUES ($1, $2, $3, $4, 1, 'ATTEND_EXISTING_FOCUS', 'DIRECT_SUBJECT', $5)`, [unit.id, u, s, unit.sp, focus]);
    }
  });
  return focus;
}
async function bind(u, focus, unit) {
  const id = randomUUID();
  await replica(async () => {
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, unit.s, unit.id, unit.sp]);
  });
  return id;
}
/** The API's two calls (consolidation.repository recordOpenMatter): the item, then its statement. */
async function matter(u, list, statement, kind = 'OPEN_MATTER') {
  const itemId = randomUUID();
  const item = { itemId, responsibility: 'CONSOLIDATION', itemClass: 'KNOWLEDGE', itemKind: kind, subjectId: null, sessionId: list[0].s, sourceCuId: list[0].id,
    promptVersion: 'isr-01-consolidation-v3', references: list.map((unit) => ({ cuId: unit.id, owner: 'STATED' })) };
  const [r] = await server('SELECT outcome, reason_code FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(item)]);
  assert.equal(r.outcome, 'APPLIED', `the item is recorded (${r.reason_code})`);
  if (statement !== null) {
    const [st] = await server('SELECT public.server_record_evidence_statement_v1($1, $2, $3) AS o', [u, itemId, statement]);
    assert.equal(st.o, 'RECORDED');
  }
  return itemId;
}
async function memory(u, content, status = 'ACTIVE') {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
                         VALUES ($1, $2, 'PERSONAL_FACT', $3, 'USER_STATED', 1, 1, $4)`, [id, u, content, status]));
  return id;
}
const read = (u, s, ids = []) => server(`SELECT * FROM public.server_read_interpretation_earlier_v1($1, $2, $3::uuid[])`, [u, s, ids]);
const ALL = { INTERPRETATION: 'ACTIVE', CONSOLIDATION: 'ACTIVE' };
// DECLARED RE-ANCHOR (0278, P-4): from 0278 on, an open matter of ANOTHER conversation is supplied only when retrieval
// found it (0278's verifier R1 proves that rule). At that level these scenarios read from the matter's own conversation.
let RELEVANCE = false;
const from = (w) => (RELEVANCE ? w.s1 : w.s2);
/** A person with two conversations: s1 holds a, b (an open strand) and c; s2 is the current one. */
async function world(modes = ALL) {
  const u = await person(modes);
  const s1 = await newSession(u);
  const [ua, ub, uc] = await units(u, s1, ['USER', 'USER', 'USER']);
  const focus = await strand(u, s1, [ua, ub]);
  const s2 = await newSession(u);
  return { u, s1, s2, ua, ub, uc, focus };
}

// ----------------------------------------------------------------------------------------------------------- scenarios
async function main() {
  await a.connect();
  RELEVANCE = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [READ])).d.includes('ISR-01 (0278, P-4)');
  const report = createScenarioReport('0277', { query: q, restore: () => q('RESET ROLE').catch(() => undefined) });

  await report.section('C1 catalogue: one server-channel definer; nothing else', async () => {
    const fn = await one(`SELECT p.prosecdef, p.provolatile, p.proconfig FROM pg_proc p WHERE p.oid = $1::regprocedure`, [READ]);
    assert.deepEqual([fn.prosecdef, fn.provolatile, fn.proconfig], [true, 's', ['search_path=""']]);
    for (const [role, expected] of [['service_role', true], ['authenticated', false], ['anon', false]]) {
      assert.equal((await one('SELECT has_function_privilege($1, $2, $3) AS h', [role, READ, 'EXECUTE'])).h, expected, role);
    }
    const { readFileSync } = await import('node:fs');
    const text = readFileSync(new URL('./migrations/0277_intel_semantic_review_01_stage2_semantic_completion_v1.sql', import.meta.url), 'utf8')
      .split('\n').filter((line) => !line.trimStart().startsWith('--')).join('\n');
    assert.equal(text.split('CREATE FUNCTION').length - 1, 1, 'one function');
    for (const word of ['CREATE TABLE', 'ALTER TABLE', 'CREATE TRIGGER', 'CREATE OR REPLACE', 'INSERT INTO', 'UPDATE ', 'DELETE FROM']) assert.ok(!text.includes(word), word);
  });

  await report.section('O1 an open matter written by the existing writers is answered, from any conversation', async () => {
    await rolledBack(async () => {
      const w = await world();
      const id = await matter(w.u, [w.ua, w.ub], 'synthetic open matter');
      await matter(w.u, [w.uc], 'synthetic other kind', 'TOPIC_GIST');
      await matter(w.u, [w.uc], null);
      const other = await read(w.u, from(w));
      assert.equal(other.length, 1);
      assert.deepEqual([other[0].kind, other[0].item_id, other[0].focus_id, other[0].in_session, other[0].content, other[0].unit_ids],
        ['OPEN_MATTER', id, w.focus, RELEVANCE, 'synthetic open matter', [w.ua.id, w.ub.id]]);
      assert.equal((await read(w.u, w.s1))[0].in_session, true);
      // no cutoff: an old matter is answered
      await replica(() => q("UPDATE cognition_private.evidence_items SET recorded_at = recorded_at - interval '5 years' WHERE id = $1", [id]));
      assert.equal((await read(w.u, from(w))).length, 1);
    });
  });

  await report.section('O2 a matter whose strand became a topic, or whose unit was placed in a topic, is no longer answered; one strand answers once', async () => {
    await rolledBack(async () => {
      const w = await world();
      await matter(w.u, [w.ua], 'first statement');
      await replica(() => q("UPDATE cognition_private.evidence_items SET recorded_at = recorded_at - interval '1 hour' WHERE user_id = $1", [w.u]));
      await matter(w.u, [w.ua, w.ub], 'second statement');
      const answered = await read(w.u, from(w));
      assert.deepEqual(answered.map((r) => r.content), ['second statement']);
      await bind(w.u, w.focus, w.ub);
      assert.equal((await read(w.u, from(w))).length, 0);
    });
    await rolledBack(async () => {
      const w = await world();
      await matter(w.u, [w.uc], 'a matter with no strand');
      assert.equal((await read(w.u, from(w))).length, 1);
      const T = await topic(w.u, w.s1, w.ub);
      await result(w.u, w.uc, T);
      assert.equal((await read(w.u, from(w))).length, 0);
    });
  });

  await report.section('O3 a deleted conversation\'s matter and another person\'s matter are not answered', async () => {
    await rolledBack(async () => {
      const w = await world();
      const x = await world();
      await matter(w.u, [w.ua], 'mine');
      await matter(x.u, [x.ua], 'theirs');
      assert.deepEqual((await read(w.u, from(w))).map((r) => r.content), ['mine']);
      assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
      assert.equal((await read(w.u, from(w))).length, 0);
    });
  });

  await report.section('M1 memory: only the ids given, this person\'s, ACTIVE, not barred', async () => {
    await rolledBack(async () => {
      const w = await world();
      const x = await world();
      const [m1, m2, gone, theirs] = [await memory(w.u, 'remembered one'), await memory(w.u, 'remembered two'), await memory(w.u, 'old', 'SUPERSEDED'), await memory(x.u, 'theirs')];
      assert.equal((await read(w.u, from(w))).length, 0, 'nothing is found here');
      const answered = await read(w.u, w.s2, [m1, gone, theirs, randomUUID()]);
      assert.deepEqual(answered.map((r) => [r.kind, r.item_id, r.content]), [['MEMORY', m1, 'remembered one']]);
      assert.deepEqual((await read(w.u, w.s2, [m1, m2])).map((r) => r.item_id).sort(), [m1, m2].sort());
      await replica(() => q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, 'MEMORY', $2, 'OWNER_DELETION', gen_random_uuid())", [w.u, m2]));
      assert.deepEqual((await read(w.u, w.s2, [m1, m2])).map((r) => r.item_id), [m1], 'a barred memory is not answered');
    });
  });

  await report.section('G1 LEGACY, SHADOW, HELD and a paused analysis are answered nothing', async () => {
    for (const mode of ['LEGACY', 'SHADOW', 'HELD']) {
      await rolledBack(async () => {
        const w = await world();
        await matter(w.u, [w.ua], 'synthetic');
        const m = await memory(w.u, 'remembered');
        assert.equal((await read(w.u, from(w), [m])).length, 2);
        await setMode(w.u, 'INTERPRETATION', mode);
        assert.equal((await read(w.u, from(w), [m])).length, 0, mode);
      });
    }
    await rolledBack(async () => {
      const w = await world();
      await matter(w.u, [w.ua], 'synthetic');
      assert.equal((await command('server_pause_cognitive_analysis_v1', w.u))[0].outcome, 'PAUSED');
      assert.equal((await read(w.u, from(w))).length, 0);
    });
  });

  await report.section('N1 NEGATIVE CONTROL: the mode gate removed - a LEGACY person is answered', async () => {
    await rolledBack(async () => {
      await rewrite(READ, "IF v_mode IS DISTINCT FROM 'ACTIVE' THEN RETURN; END IF;", '');
      const w = await world();
      const m = await memory(w.u, 'remembered');
      await setMode(w.u, 'INTERPRETATION', 'LEGACY');
      assert.equal((await read(w.u, from(w), [m])).length, 1);
    });
  });

  await report.section('L1 the request is validated; only the server channel may call', async () => {
    await rolledBack(async () => {
      const w = await world();
      const invalid = async (ids) => { const e = await errorOf(() => read(w.u, w.s2, ids)); assert.equal(e?.code, '22023'); };
      await invalid([randomUUID(), null]);
      await invalid(Array.from({ length: 65 }, () => randomUUID()));
      await invalid(null);
      for (const role of ['anon', 'authenticated']) {
        const e = await errorOf(async () => { await q(`SET ROLE ${role}`); await q('SELECT * FROM public.server_read_interpretation_earlier_v1($1, $2, $3::uuid[])', [w.u, w.s2, []]); });
        assert.equal(e?.code, '42501', role);
      }
    });
  });

  report.print();
  report.assertAllPassed();
}

main().then(() => a.end(), async (error) => { console.error(error); await a.end().catch(() => undefined); process.exit(1); });
