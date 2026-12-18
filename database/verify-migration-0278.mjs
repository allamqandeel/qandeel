// Real-PostgreSQL verifier for migration 0278 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 2, focused completion: D-2 / D-3,
// P-4, D-4, with D-7's governed erasure). Synthetic data only: no provider is called, every text is placeholder text.
// Every scenario runs inside one transaction that is ROLLED BACK, so nothing is left to erase.
//
//   C1  catalogue: the new server-channel functions (service_role only); no table, column or trigger is added
//   E1  ESTABLISHMENT AT THE CONSOLIDATION INSTANT (D-2): a matter told in two units becomes a topic with a Home, a name,
//       a gist and its units, with no further unit of the person; replayed, it changes nothing
//   E2  NO HINDSIGHT (D-3): the topic has no founding conversation and no establishment event; at EVERY position the
//       conversation had reached, its units still belong to no topic and the topic has no name; the current world shows
//       both; a unit said AFTERWARDS sees them
//   E3  ALL OR NONE: a refused founding revision leaves no topic, no Home, no item; units of a topic, or QANDEEL's words
//       alone, establish nothing
//   E4  THE MODES: LEGACY answers NOT_ACTIVE, SHADOW and HELD leave no topic
//   D1  GOVERNED ERASURE (D-7): deleting the conversation that holds all its units erases the topic; with a unit of a
//       surviving conversation attributed to it, the topic is kept
//   R1  RELEVANCE (P-4): an open matter of another conversation is supplied only with a retrieval-found Memory that rests
//       on a turn it was told in; of this conversation it is always supplied; no age rule
//   B1  THE EPISODE BOUNDARY (D-4): an ended conversation of an ACTIVE person is answered once it is quiet, offered through
//       the existing reader and enqueue as ONE piece of work, and never answered again; LEGACY, a paused analysis and a
//       deleted conversation are not answered
//   N1  NEGATIVE CONTROL: with the relevance rule removed, the other conversation's matter is supplied again
//   L1  the requests are validated; anon and a signed-in person cannot call
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';


const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v).catch((e) => { if (process.env.VERIFY_DEBUG) console.error('SQLERR', e.code, e.message, e.detail ?? '', e.hint ?? '', String(sql).slice(0, 110)); throw e; });
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9278';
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
const setMode = (u, responsibility, mode) => q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0278']);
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
/** A person with two conversations: s1 holds a, b (an open strand) and c; s2 is the current one. */
async function world(modes = ALL) {
  const u = await person(modes);
  const s1 = await newSession(u);
  const [ua, ub, uc] = await units(u, s1, ['USER', 'USER', 'USER']);
  const focus = await strand(u, s1, [ua, ub]);
  const s2 = await newSession(u);
  return { u, s1, s2, ua, ub, uc, focus };
}

const ESTABLISH = 'public.server_establish_consolidated_topic_v1(uuid,jsonb,text,jsonb)';
const ENDED = 'public.server_consolidation_ended_conversations_v1(integer,integer)';
const PROVENANCE = { promptVersion: 'isr-01-consolidation-v4', model: 'probe-model', reasoningEffort: 'low' };
/** What the consolidation worker sends (consolidation.worker foundingWrites): name, gist, each unit; each rests on the one before. */
function founding(list, { name = 'synthetic name', breakBasis = false } = {}) {
  const references = list.map((unit) => ({ cuId: unit.id, owner: 'STATED' }));
  const item = { itemId: randomUUID(), responsibility: 'CONSOLIDATION', itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_ESTABLISHMENT', sessionId: list[0].s, sourceCuId: list[0].id,
    promptVersion: PROVENANCE.promptVersion, references };
  const writes = [];
  let headId = null;
  const add = (kind, itemKind, extra, statement, unit) => {
    const revisionId = randomUUID();
    writes.push({ item: { itemId: randomUUID(), responsibility: 'CONSOLIDATION', itemClass: 'KNOWLEDGE', itemKind, sessionId: unit.s, sourceCuId: unit.id, promptVersion: PROVENANCE.promptVersion, references },
      statement, revision: { revisionId, kind, author: 'CONSOLIDATION', reasonCode: 'CONSOLIDATED', ...extra, basisRevisionId: headId, ...PROVENANCE } });
    headId = revisionId;
  };
  add('NAME', 'TOPIC_NAME', { nameText: name }, null, list[0]);
  add('GIST', 'TOPIC_GIST', {}, 'synthetic gist', list[0]);
  for (const unit of list.filter((x) => x.role === 'USER')) add('REATTRIBUTION', 'UNIT_ATTRIBUTION', { subjectCuId: unit.id }, null, unit);
  if (breakBasis) writes[1].revision.basisRevisionId = randomUUID();
  return { item, writes };
}
const establish = async (u, f, statement = 'synthetic statement') =>
  (await server(`SELECT * FROM ${ESTABLISH.split('(')[0]}($1, $2::jsonb, $3, $4::jsonb)`, [u, JSON.stringify(f.item), statement, JSON.stringify(f.writes)]))[0];
const topicOf = async (cu, s = null, p = null) => (await one('SELECT thread_id t FROM cognition_private.projected_unit_results_v1($1, $2) WHERE cu_id = $3', [s, p, cu]))?.t ?? null;
const nameAt = async (u, t, s = null, p = null) => (await one('SELECT name_text n FROM cognition_private.understanding_name_at_v1($1, $2, $3, $4)', [u, t, s, p]))?.n ?? null;
const runOf = async (u, kind, id) => one('SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]);
const kinds = async (run, id) => (await rows('SELECT kind FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND id = $2 ORDER BY 1', [run, id])).map((r) => r.kind);
const counts = async (u) => one(`SELECT (SELECT count(*)::int FROM public.conversation_threads WHERE user_id = $1) threads, (SELECT count(*)::int FROM public.conversation_thread_homes WHERE user_id = $1) homes,
  (SELECT count(*)::int FROM cognition_private.evidence_items WHERE user_id = $1) items, (SELECT count(*)::int FROM cognition_private.understanding_revisions WHERE user_id = $1) revisions`, [u]);
/** The person's own reference in a unit (0067's resolution; written around the triggers: an earlier understanding). */
const surface = (u, unit) => replica(() => q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
    same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state) VALUES ($1, 0, $2, $3, $4, 1, 'x', 1, 0, 1, 'UNRESOLVED')`, [unit.id, u, unit.s, unit.sp]));
/** A person with one conversation holding a, b (the person's, read with no topic) and q (QANDEEL's). */
async function told(modes = ALL) {
  const u = await person(modes);
  const s1 = await newSession(u);
  const [ua, uq, ub] = await units(u, s1, ['USER', 'ASSISTANT', 'USER']);
  for (const unit of [ua, uq, ub]) await result(u, unit, null);
  for (const unit of [ua, ub]) await surface(u, unit);
  return { u, s1, ua, uq, ub };
}

// ----------------------------------------------------------------------------------------------------------- scenarios
async function main() {
  await a.connect();
  const report = createScenarioReport('0278', { query: q, restore: () => q('RESET ROLE').catch(() => undefined) });

  await report.section('C1 catalogue: the server-channel functions; no table, column or trigger', async () => {
    for (const [fn, volatility] of [[ESTABLISH, 'v'], [ENDED, 's']]) {
      const row = await one('SELECT p.prosecdef, p.provolatile, p.proconfig FROM pg_proc p WHERE p.oid = $1::regprocedure', [fn]);
      assert.deepEqual([row.prosecdef, row.provolatile, row.proconfig], [true, volatility, ['search_path=""']], fn);
      for (const [role, expected] of [['service_role', true], ['authenticated', false], ['anon', false]]) {
        assert.equal((await one('SELECT has_function_privilege($1, $2, $3) AS h', [role, fn, 'EXECUTE'])).h, expected, `${fn} ${role}`);
      }
    }
    const { readFileSync } = await import('node:fs');
    const text = readFileSync(new URL('./migrations/0278_intel_semantic_review_01_stage2_focused_completion_v1.sql', import.meta.url), 'utf8')
      .split('\n').filter((line) => !line.trimStart().startsWith('--')).join('\n');
    for (const word of ['CREATE TABLE', 'ALTER TABLE', 'CREATE TRIGGER', 'ADD COLUMN']) assert.ok(!text.includes(word), word);
  });

  await report.section('E1 a discovered matter becomes a topic at the consolidation instant, with no further unit; a replay changes nothing', async () => {
    await rolledBack(async () => {
      const w = await told();
      const f = founding([w.ua, w.ub]);
      const answer = await establish(w.u, f);
      assert.deepEqual([answer.outcome, answer.reason_code], ['APPLIED', null]);
      const t = answer.thread_id;
      assert.deepEqual(await counts(w.u), { threads: 1, homes: 1, items: 5, revisions: 4 });
      assert.equal(await topicOf(w.ua.id), t);
      assert.equal(await topicOf(w.ub.id), t);
      assert.equal(await topicOf(w.uq.id), null, "QANDEEL's unit is not moved");
      assert.equal(await nameAt(w.u, t), 'synthetic name');
      assert.equal((await one("SELECT count(*)::int n FROM public.conversation_thread_identity_evidence WHERE thread_id = $1 AND source_kind = 'ESTABLISHMENT'", [t])).n, 2, "its identity dossier: the person's own references (0070 requires one of every topic)");
      await q('SELECT * FROM public.get_conversation_thread_lifecycle_runtime_context_v1($1, $2)', [await newSession(w.u), w.u]);
      assert.equal((await one('SELECT establishment_path p FROM public.conversation_threads WHERE id = $1', [t])).p, 'TE-02');
      const again = await establish(w.u, f);
      assert.deepEqual([again.outcome, again.reason_code, again.thread_id], ['NO_CHANGE', 'TOPIC_ALREADY_ESTABLISHED', t]);
      assert.deepEqual(await counts(w.u), { threads: 1, homes: 1, items: 5, revisions: 4 });
    });
  });

  await report.section('E2 no hindsight: nothing of the topic is visible at any position the conversation had reached; the world and a later unit see it', async () => {
    await rolledBack(async () => {
      const w = await told();
      const t = (await establish(w.u, founding([w.ua, w.ub]))).thread_id;
      const row = await one('SELECT grounding_emerging_focus_id g, established_session_id s, established_cu_id c, established_sp p FROM public.conversation_threads WHERE id = $1', [t]);
      assert.deepEqual([row.g, row.s, row.c, row.p], [null, null, null, null]);
      assert.equal((await one('SELECT count(*)::int n FROM public.conversation_thread_establishment_events WHERE thread_id = $1', [t])).n, 0);
      assert.equal((await one('SELECT count(*)::int n FROM cognition_private.understanding_revisions WHERE user_id = $1 AND (anchor_session_id IS NOT NULL OR source_cu_id IS NOT NULL)', [w.u])).n, 0);
      assert.equal((await one('SELECT count(*)::int n FROM public.historical_thread_availability WHERE thread_id = $1', [t])).n, 1, 'its world version is the one of now');
      for (const p of [1, 2, 3]) {
        assert.equal(await topicOf(w.ua.id, w.s1, p), null, `unit a at position ${p}`);
        assert.equal(await topicOf(w.ub.id, w.s1, p), null, `unit b at position ${p}`);
        assert.notEqual(await nameAt(w.u, t, w.s1, p), 'synthetic name', `the name at position ${p}`);
      }
      // the person says something afterwards: from that instant the conversation knows
      await units(w.u, w.s1, ['USER']);
      assert.equal(await topicOf(w.ua.id, w.s1, 4), t);
      assert.equal(await nameAt(w.u, t, w.s1, 4), 'synthetic name');
      assert.equal(await topicOf(w.ua.id, w.s1, 3), null, 'never earlier');
    });
  });

  await report.section('E3 all or none: a refused founding revision, units of a topic, or QANDEEL\'s words alone leave nothing', async () => {
    await rolledBack(async () => {
      const w = await told();
      const refused = await establish(w.u, founding([w.ua, w.ub], { breakBasis: true }));
      assert.notEqual(refused.outcome, 'APPLIED');
      assert.equal(refused.thread_id, null);
      const left = await counts(w.u);
      assert.deepEqual([left.threads, left.homes, left.items, left.revisions], [0, 0, 0, 0]);
      const alone = await establish(w.u, founding([w.uq]));
      assert.deepEqual([alone.outcome, alone.reason_code], ['REJECTED', 'ESTABLISHMENT_WITHOUT_PERSON_EVIDENCE']);
      const [bare] = await units(w.u, w.s1, ['USER']);
      await result(w.u, bare, null);
      const faceless = await establish(w.u, founding([bare]));
      assert.deepEqual([faceless.outcome, faceless.reason_code], ['REJECTED', 'ESTABLISHMENT_WITHOUT_IDENTITY_SURFACE']);
      assert.equal((await counts(w.u)).threads, 0);
      const T = await topic(w.u, w.s1, w.ua);
      const [ux] = await units(w.u, w.s1, ['USER']);
      await result(w.u, ux, T);
      const taken = await establish(w.u, founding([w.ua, ux]));
      assert.deepEqual([taken.outcome, taken.reason_code], ['REJECTED', 'ESTABLISHMENT_EVIDENCE_OF_A_TOPIC']);
      assert.equal((await counts(w.u)).threads, 1);
    });
  });

  await report.section('E4 LEGACY answers NOT_ACTIVE; SHADOW and HELD leave no topic', async () => {
    for (const [mode, expected] of [['LEGACY', 'NOT_ACTIVE'], ['SHADOW', 'SHADOW_ONLY'], ['HELD', 'HELD_OWED']]) {
      await rolledBack(async () => {
        const w = await told();
        await setMode(w.u, 'CONSOLIDATION', mode);
        const answer = await establish(w.u, founding([w.ua, w.ub]));
        assert.equal(answer.outcome, expected, mode);
        const left = await counts(w.u);
        assert.deepEqual([left.threads, left.homes], [0, 0], mode);
      });
    }
  });

  await report.section('D1 governed erasure: the topic goes with the only conversation that tells it, and is kept when another still does', async () => {
    await rolledBack(async () => {
      const w = await told();
      const t = (await establish(w.u, founding([w.ua, w.ub]))).thread_id;
      assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
      assert.deepEqual(await kinds((await runOf(w.u, 'SESSION', w.s1)).id, t), ['THREAD'], 'judged, and erased with the only conversation that tells it');
    });
    await rolledBack(async () => {
      const w = await told();
      const s2 = await newSession(w.u);
      const [uc] = await units(w.u, s2, ['USER']);
      await result(w.u, uc, null);
      await surface(w.u, uc);
      const t = (await establish(w.u, founding([w.ua, w.ub, uc]))).thread_id;
      assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
      assert.deepEqual(await kinds((await runOf(w.u, 'SESSION', w.s1)).id, t), ['THREAD_KEPT'], 'judged, and kept on the surviving conversation');
    });
  });

  await report.section('R1 relevance: another conversation\'s matter needs a retrieval-found Memory of a turn it was told in; this conversation\'s is always supplied', async () => {
    await rolledBack(async () => {
      const w = await world();
      const id = await matter(w.u, [w.ua, w.ub], 'synthetic open matter');
      await replica(() => q("UPDATE cognition_private.evidence_items SET recorded_at = recorded_at - interval '5 years' WHERE id = $1", [id]));
      assert.equal((await read(w.u, w.s1)).length, 1, 'of this conversation, however old');
      assert.equal((await read(w.u, w.s2)).length, 0, 'not found: not supplied');
      const [mine, elsewhere] = [await memory(w.u, 'remembered of that turn'), await memory(w.u, 'remembered of another turn')];
      await replica(async () => {
        await q("INSERT INTO public.memory_typed_confirmations (memory_id, user_id, source_turn_id, basis, command_id, confirmed_at) VALUES ($1, $2, $3, 'EXPLICIT_MEMORY_COMMAND', gen_random_uuid(), now())", [mine, w.u, w.ub.turn]);
        await q("INSERT INTO public.memory_typed_confirmations (memory_id, user_id, source_turn_id, basis, command_id, confirmed_at) VALUES ($1, $2, $3, 'EXPLICIT_MEMORY_COMMAND', gen_random_uuid(), now())", [elsewhere, w.u, w.uc.turn]);
      });
      assert.deepEqual((await read(w.u, w.s2, [elsewhere])).map((r) => r.kind), ['MEMORY'], 'a Memory of another turn finds only itself');
      assert.deepEqual((await read(w.u, w.s2, [mine])).map((r) => r.kind).sort(), ['MEMORY', 'OPEN_MATTER'], 'found through the Memory of its turn');
    });
  });

  await report.section('B1 the episode boundary: an ended conversation is answered once quiet, offered as ONE piece of work, then never again; LEGACY, pause and deletion answer nothing', async () => {
    const ended = async () => (await server('SELECT user_id, session_id FROM public.server_consolidation_ended_conversations_v1(60000, 100)')).map((r) => r.session_id);
    /** A conversation of one message, said `minutes` ago by a person activated before it. */
    const quiet = async (minutes, modes = ALL) => {
      const u = await person(modes);
      const s1 = await newSession(u);
      const [ua] = await units(u, s1, ['USER']);
      await replica(async () => {
        await q("UPDATE public.conversation_turns SET created_at = created_at - make_interval(mins => $2) WHERE session_id = $1", [s1, minutes]);
        await q("UPDATE cognition_private.activation_modes SET changed_at = now() - interval '1 day' WHERE user_id = $1", [u]);
      });
      return { u, s1, ua };
    };
    await rolledBack(async () => {
      const fresh = await quiet(0);
      const w = await quiet(30);
      const legacy = await quiet(30, {});
      let answered = await ended();
      assert.ok(answered.includes(w.s1), 'quiet: answered');
      assert.ok(!answered.includes(fresh.s1), 'still in progress: not answered');
      assert.ok(!answered.includes(legacy.s1), 'LEGACY: not answered');
      // the product's offer (episode-boundary-offer.ts): the existing reader, then the existing enqueue
      const episodes = await server('SELECT * FROM public.server_read_conversation_episodes_v1($1, $2)', [w.u, w.s1]);
      const closed = episodes.filter((e) => !e.is_open && e.first_turn_id !== null && e.last_turn_id !== null && e.user_turn_count > 0);
      assert.equal(closed.length, 1, 'the existing reader says the episode is closed');
      const offer = () => server('SELECT * FROM public.server_enqueue_consolidation_v1($1, $2::jsonb)', [w.u, JSON.stringify({ scopeKind: 'EPISODE', scopeId: closed[0].first_turn_id,
        sessionId: w.s1, trigger: 'EPISODE_BOUNDARY', signals: [], firstTurnId: closed[0].first_turn_id, lastTurnId: closed[0].last_turn_id })]);
      await offer();
      const work = () => one("SELECT count(*)::int n FROM cognition_private.consolidation_work WHERE user_id = $1 AND scope_kind = 'EPISODE'", [w.u]);
      assert.equal((await work()).n, 1);
      assert.ok(!(await ended()).includes(w.s1), 'offered: never answered again');
      await offer();
      assert.equal((await work()).n, 1, 'offered twice: still one piece of work');
    });
    await rolledBack(async () => {
      const w = await quiet(30);
      assert.equal((await command('server_pause_cognitive_analysis_v1', w.u))[0].outcome, 'PAUSED');
      assert.ok(!(await ended()).includes(w.s1), 'paused: not answered');
    });
    await rolledBack(async () => {
      const w = await quiet(30);
      assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
      assert.ok(!(await ended()).includes(w.s1), 'deleted: not answered');
    });
  });

  await report.section('N1 NEGATIVE CONTROL: the relevance rule removed - the other conversation\'s matter is supplied without being found', async () => {
    await rolledBack(async () => {
      await rewrite(READ, 'AND (i.session_id = p_session_id\n', 'AND (true OR i.session_id = p_session_id\n');
      const w = await world();
      await matter(w.u, [w.ua, w.ub], 'synthetic open matter');
      assert.equal((await read(w.u, w.s2)).length, 1);
    });
  });

  await report.section('L1 the requests are validated; only the server channel may call', async () => {
    await rolledBack(async () => {
      const w = await told();
      const f = founding([w.ua, w.ub]);
      const invalid = async (item, statement, writes) => {
        const e = await errorOf(() => server(`SELECT * FROM ${ESTABLISH.split('(')[0]}($1, $2::jsonb, $3, $4::jsonb)`, [w.u, JSON.stringify(item), statement, JSON.stringify(writes)]));
        assert.equal(e?.code, '22023');
      };
      await invalid({ ...f.item, subjectId: randomUUID() }, 'x', f.writes);
      await invalid({ ...f.item, itemKind: 'OPEN_MATTER' }, 'x', f.writes);
      await invalid({ ...f.item, references: [] }, 'x', f.writes);
      await invalid(f.item, '', f.writes);
      // D-3: a founding revision anchored inside a conversation is refused
      await invalid(f.item, 'x', f.writes.map((write, i) => (i === 0 ? { ...write, revision: { ...write.revision, sessionId: w.s1 } } : write)));
      for (const role of ['anon', 'authenticated']) {
        const e = await errorOf(async () => { await q(`SET ROLE ${role}`); await q(`SELECT * FROM ${ESTABLISH.split('(')[0]}($1, $2::jsonb, $3, $4::jsonb)`, [w.u, JSON.stringify(f.item), 'x', '[]']); });
        assert.equal(e?.code, '42501', role);
      }
    });
  });

  report.print();
  report.assertAllPassed();
}

main().then(() => a.end(), async (error) => { console.error(error); await a.end().catch(() => undefined); process.exit(1); });
