// INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (Knowledge Stewardship), migration 0281 - THE ACT WRITER.
// Real PostgreSQL. Every scenario runs inside one transaction that is ROLLED BACK (nothing is committed by this verifier).
// Authority: the frozen Stage 3 contract §2.1 - §2.3 and §3.2 (drills), amendments 1 - 2.
//
//   S0  the objects: the act table (registered ACCOUNT_CASCADE, cascades with its revision and its account, RLS on, no
//       application grant); the act writer executable by service_role only; the person-merge exception exact
//   L1  LEGACY (every hosted person, D-S3-5): NOT_ACTIVE, nothing read or written (no revision, no item, no decision record)
//   L2  SHADOW: the verdict only - nothing of the act remains, one decision record
//   L3  HELD: a STEWARDSHIP act is owed (HELD_OWED, nothing written); a PERSON act is applied
//   M1  a PERSON merge rests on the act: the absorbed topic MERGED into the survivor, its strand and units follow the
//       survivor in the current projection; REINSTATE restores the topic and every member exactly (A1-C3)
//   M2  a STEWARDSHIP merge needs an IDENTITY item on the person's own units: a KNOWLEDGE item is refused and nothing
//       remains (not even the item); with an IDENTITY item it is applied, resting on that item
//   P1  precedence: stewardship never supersedes the person (reinstating a person's merge; moving a unit the person moved)
//   R1  RETIRE with a move to no topic (0272's detached form): retired, the unit has no topic; REINSTATE brings it back
//   X1  SPLIT: a topic established at the act's instant (origin-detached, its own Home, a dossier from the person's own
//       reference), the subject re-attributed to it, the source keeps the rest; ACT_SPLIT_WHOLE, ACT_SUBJECT_NOT_OF_TOPIC
//   V1  MOVE gives a topic to an analysed unit that had none ("this belongs to X")
//   B1  a stale basis is refused and nothing is written; a replayed act id answers APPLIED with the same revisions
//   K1  rule M: after a merge the survivor's topic sheet reads the absorbed topic's Readings; reinstatement ends it exactly
//   K2  rule M byte identity with nothing merged; NEGATIVE CONTROL: without the edit the absorbed Reading is lost
//   W1  the stewardship world read: nothing under LEGACY, while the episode is open or for another person; the topics in force
//       with their units, the acts and this episode's acts; a merged topic leaves it; NOT_RELATED is released
//   P2  PO proof A (indirect precedence): an autonomous merge, retirement, split or detachment whose bulk member moves would
//       carry a unit or strand the person placed is refused whole with nothing written; a reinstatement keeps the person's
//       later corrections
//   C1..C4  PO proof B, on separate connections with COMMITTED fixtures (each person erased by the governed account
//       erasure afterwards): C1 the per-episode act bound under a burst of concurrent stewardship acts and in a held race
//       (the second waits, then is refused); C2 one act executed at once on several connections answers APPLIED once,
//       with one set of revisions; C3 two acts on one basis at once: one applies, the other is refused stale, nothing of it
//       remains; C4 mixed acts over overlapping topics, repeated: no deadlock or lock timeout, every revision belongs to one
//       applied act, every unit's topic is in force
//   N1  amendment 4: a split name the person gave is theirs (stewardship cannot rename it); a name ANDEEL proposed and the
//       person confirmed stays refinable; nameSource only on a SPLIT, and only ANDEEL's for an act not by the person
//   H1  A1-H1 / A1-H2: Replays opened BEFORE the acts - every position unchanged row for row, zero digest mismatches, while
//       the current view changed (merge, split, retirement with a detachment)
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const tq = (sql, v = []) => rt.q(sql, v);
const trows = (sql, v = []) => rt.rows(sql, v);
const tone = async (sql, v = []) => (await trows(sql, v))[0];
const owner = () => rt.asRole('postgres');
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9281';
const ACT = 'public.server_record_understanding_act_v1';
let placement = 0;

// ----------------------------------------------------------------------------------------------- fixtures (0272's own)
async function treplica(work) {
  await owner();
  await tq("SET LOCAL session_replication_role = 'replica'");
  const out = await work();
  await tq("SET LOCAL session_replication_role = 'origin'");
  return out;
}
async function tsession(u) {
  const id = randomUUID();
  await owner();
  await tq("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function tunits(u, s, n) {
  await owner();
  let sp = Number((await tone('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await tq("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'نص اصطناعي')", [turn, s, u]);
    await tq(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await tq(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [unit, u, s, turn, batch, sp]);
    out.push({ id: unit, sp, s, batch, turn });
  }
  await tq(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
// DECLARED RE-ANCHOR (ISR-01 Stage 3, F-1, migration 0283): a STEWARDSHIP act is an episode's - it carries the person's
// episode whose end began its run (else REJECTED STEWARDSHIP_ACT_WITHOUT_EPISODE / STEWARDSHIP_EPISODE_NOT_THE_PERSONS), and
// that episode's last turn must be of the current consent epoch. Every STEWARDSHIP act below therefore carries a real ended
// episode of the person (one turn, in a conversation of its own, said now); before 0283 it carried none, or a random id.
// The rule itself is proven by verify-migration-0283.mjs.
const EPISODE_SQL = `INSERT INTO cognition_private.conversation_episodes (id, user_id, session_id, episode_kind, call_id, ordinal, first_turn_id,
    last_turn_id, turn_count, user_turn_count, written_count, voice_note_count, started_at, last_activity_at, boundary_at, boundary_kind, silence_ms, rule_version)
    VALUES ($1, $2, $3, 'MESSAGE_RUN', NULL, 1, $1, $1, 1, 1, 1, 0, now() - interval '2 hours', now() - interval '90 minutes',
            now() - interval '80 minutes', 'SILENCE', 300000, 'EPISODE_V1')`;
async function tepisode(u) {
  const s = await tsession(u);
  const [unit] = await tunits(u, s, 1);
  await owner();
  await tq(EPISODE_SQL, [unit.turn, u, s]);
  return unit.turn;
}
async function tfocus(u, unit) {
  const [id, handle] = [randomUUID(), randomUUID()];
  await treplica(() => tq(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
             started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)`, [id, u, unit.s, handle, unit.id, unit.sp]));
  return { id, handle };
}
const tbind = (u, f, thread, unit, kind) => treplica(() => tq(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id,
    thread_id, user_id, session_id, bound_cu_id, bound_sp, same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, $7)`,
[f, thread, u, unit.s, unit.id, unit.sp, kind]));
const tresult = (u, unit, outcome, f = null, thread = null, candidates = []) => treplica(() => tq(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, f, thread, candidates]));
const treference = (u, unit, wording, handle) => treplica(() => tq(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id,
    session_id, session_position, same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
    VALUES ($1, 0, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [unit.id, u, unit.s, unit.sp, wording, [...wording].length, handle]));
async function ttopic(u, unit, firstName) {
  const f = await tfocus(u, unit);
  const id = randomUUID();
  placement += 1;
  await treplica(async () => {
    await tq(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, f.id, unit.s, unit.id, unit.sp]);
    await tq("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme, created_at) VALUES ($1, 'QANDEEL_OSDAP_V1', now()) ON CONFLICT DO NOTHING", [u]);
    await tq(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $3, 0, 0, $3, 0, sha256('w'::bytea), sha256('o'::bytea), 'canonical-home-placement-engine-v1',
               $4, $5, $6, 2)`, [id, u, placement * 1000, unit.s, unit.id, unit.sp]);
    await tq('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, 1000000)', [id, u]);
    await tq(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface,
               source_kind, created_at) VALUES ($1, 0, $2, $3, $4, 0, 'x', 'ESTABLISHMENT', now())`, [id, u, unit.s, unit.id]);
    await tq("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, firstName]);
  });
  await tbind(u, f.id, id, unit, 'ESTABLISHMENT');
  await tresult(u, unit, 'ESTABLISH_NEW', f.id, id);
  return { id, focus: f.id, handle: f.handle };
}

/**
 * One conversation of eight units: A at 1 (attended at 2), B at 3 (attended at 4, whose unit also names a reference no
 * dossier holds), C at 5 (6: nothing), 7: nothing (analysed, no topic), 8: nothing. The person granted the consent;
 * `modes` are set for the person.
 */
async function world(modes = { STEWARDSHIP: 'ACTIVE' }) {
  const u = randomUUID();
  await rt.provisionHumans([u]);
  await owner();
  if (!(await tone('SELECT EXISTS (SELECT 1 FROM cognition_private.consent_texts WHERE version = $1) e', [TEXT_VERSION])).e) {
  await tq("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  }
  await rt.asRole('service_role');
  assert.equal((await tone('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [u, TEXT_VERSION])).outcome, 'GRANTED');
  await owner();
  for (const [r, m] of Object.entries(modes)) await tq('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, r, m, 'VERIFY_0281']);
  const s = await tsession(u);
  const x = await tunits(u, s, 8);
  const A = await ttopic(u, x[0], 'اسم أ');
  await tresult(u, x[1], 'ATTEND_EXISTING', A.focus, A.id);
  const B = await ttopic(u, x[2], 'اسم ب');
  await tresult(u, x[3], 'ATTEND_EXISTING', B.focus, B.id);
  await treference(u, x[3], 'موضوع جانبي', B.handle);
  const C = await ttopic(u, x[4], 'اسم ج');
  await tresult(u, x[5], 'NO_THREAD_ACTION');
  await tresult(u, x[6], 'NO_THREAD_ACTION');
  await tresult(u, x[7], 'NO_THREAD_ACTION');
  return { u, s, x, A, B, C };
}

// ------------------------------------------------------------------------------------------------------ the act calls
const head = async (thread) => { await owner(); return (await tone('SELECT cognition_private.revision_head_v1($1) h', [thread])).h; };
async function basisOf(...threads) {
  const out = {};
  for (const t of threads) out[t] = await head(t);
  return out;
}
async function act(u, body) {
  // 0283: a STEWARDSHIP act that names no episode is given one of the person's (the declared re-anchor above).
  if (body.author === 'STEWARDSHIP' && !('episodeId' in body)) body = { ...body, episodeId: await tepisode(u) };
  await rt.asRole('service_role');
  const r = await tone(`SELECT * FROM ${ACT}($1, $2::jsonb)`, [u, JSON.stringify({ actId: randomUUID(), reasonCode: 'VERIFY_0281', ...body })]);
  await owner();
  return r;
}
const item = (cuIds, itemClass = 'IDENTITY') => ({
  item: { itemId: randomUUID(), responsibility: 'STEWARDSHIP', itemClass, itemKind: 'TOPIC_IDENTITY',
    references: cuIds.map((cuId) => ({ cuId, owner: 'STATED' })) },
});
const topicOf = async (cu, s = null, p = null) => { await owner(); return (await tone('SELECT (SELECT x.thread_id FROM cognition_private.projected_unit_results_v1($1, $2) x WHERE x.cu_id = $3) AS t', [s, p, cu])).t; };
const statusOf = async (u, t) => { await owner(); return tone('SELECT * FROM cognition_private.understanding_status_at_v1($1, $2, NULL, NULL)', [u, t]); };
const counts = async (u) => {
  await owner();
  return tone(`SELECT (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1)::int AS revisions,
                      (SELECT count(*) FROM cognition_private.understanding_act_revisions WHERE user_id = $1)::int AS acts,
                      (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = $1)::int AS items,
                      (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = 'UNDERSTANDING_ACT')::int AS decisions,
                      (SELECT count(*) FROM public.conversation_threads WHERE user_id = $1)::int AS topics`, [u]);
};
const currentUnits = async (w) => { await owner(); return trows('SELECT cu_id, thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) WHERE user_id = $1 ORDER BY session_position', [w.u]); };


// ------------------------------------------------------------------------------------------------------ rule M fixtures
async function treading(w, thread, s = w.s, { unbound = false } = {}) {
  const id = randomUUID();
  await treplica(async () => {
    await tq(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status)
               VALUES ($1, $2, 'قراءة اصطناعية', 'BEHAVIORAL', 'GENERAL', $3, 'SYSTEM_GENERATED', 'CANDIDATE')`, [id, w.u, `CONVERSATION_SESSION:${s}`]);
    await tq(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
               VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, 1, 1)`, [w.u, s, thread, id]);
    if (unbound) await tq('UPDATE public.thread_reading_bindings SET unbound_sp = 1, unbound_event_sequence = 2 WHERE hypothesis_id = $1', [id]);
  });
  return id;
}
const KNOWLEDGE = 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)';
const knowledge = async (w, t) => { const r = JSON.parse(JSON.stringify(await rt.call(w.u, KNOWLEDGE, [t, 32, null, null]))); await owner(); return r; };
const readingIds = (k) => (k[0]?.readings ?? []).map((r) => r.id).sort();
const RULE_M_TO = 'WHERE b.thread_id = ANY (cognition_private.merge_closure_v1(caller, ARRAY[v_thread.id])) AND b.user_id = caller /* ISR-01 (0281): rule M */';
const RULE_M_FROM = 'WHERE b.thread_id = v_thread.id AND b.user_id = caller';
/** The topic sheet's reader as it was before 0281 (inside the scenario's rolled-back transaction). */
async function withoutRuleM() {
  await owner();
  const body = (await tone('SELECT pg_get_functiondef($1::regprocedure) d', [KNOWLEDGE])).d;
  assert.equal(body.split(RULE_M_TO).length - 1, 2, 'the rule M edit is present twice');
  await tq(body.split(RULE_M_TO).join(RULE_M_FROM));
}
const closure = async (w, t) => { await owner(); return (await tone('SELECT cognition_private.merge_closure_v1($1, ARRAY[$2]::uuid[]) c', [w.u, t])).c; };
const survivor = async (w, t) => { await owner(); return (await tone('SELECT cognition_private.merge_survivor_v1($1, $2) s', [w.u, t])).s; };

// ------------------------------------------------------------------------------------------------ the Replay proof
async function openReplay(u, s) {
  await rt.setGate();
  const [r] = await rt.call(u, 'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)', [randomUUID(), s, null, null, null]);
  await owner();
  assert.equal(r.outcome, 'OPENED', 'the Replay opens');
}
const digestEquality = async (u) => {
  await owner();
  const r = await tone('SELECT * FROM cognition_private.replay_digest_equality_v1($1)', [u]);
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]));
};
async function asOf(w, threads) {
  const out = {};
  for (let p = 1; p <= w.x.length; p += 1) {
    // The document's revision.worldVersion is the person's PRESENT identity clock (0070), which a SPLIT advances so analyses in
    // flight read the topics again (as 0278's establishment does): a freshness token, not as-of content. Compared on its own below.
    out[`v1:${p}`] = JSON.parse(JSON.stringify(await rt.call(w.u, 'public.get_session_historical_projection_v1(uuid,integer)', [w.s, p])))
      .map((d) => ({ ...d, revision: { ...d.revision, worldVersion: '<the present identity clock>' } }));
    await owner();
    out[`units:${p}`] = await trows(`SELECT cu_id, session_position, outcome, emerging_focus_id, thread_id FROM cognition_private.projected_unit_results_v1($1, $2)
        WHERE user_id = $3 ORDER BY session_position, cu_id`, [w.s, p, w.u]);
    out[`strands:${p}`] = await trows(`SELECT emerging_focus_id, thread_id, binding_kind FROM cognition_private.projected_focus_bindings_v1($1, $2)
        WHERE user_id = $3 ORDER BY emerging_focus_id, thread_id`, [w.s, p, w.u]);
    for (const t of threads) {
      out[`name:${t}:${p}`] = await trows('SELECT * FROM replay_private.resolve_thread_name_at_v1($1, $2, $3, $4)', [w.u, t, w.s, p]);
      out[`status:${t}:${p}`] = await trows('SELECT status, merged_into_thread_id FROM cognition_private.understanding_status_at_v1($1, $2, $3, $4)', [w.u, t, w.s, p]);
    }
  }
  await owner();
  return out;
}

// ------------------------------------------------------------------------------------------------------- scenarios
async function scenarios(report) {
  const scenario = async (name, body) => {
    await owner();
    await tq('BEGIN');
    try { await report.isolated(name, body); } finally { await tq('ROLLBACK').catch(() => undefined); }
  };

  await scenario('S0 the objects: act table registered and cascading, RLS on, no application grant; the writer for service_role only; the person-merge exception exact', async () => {
    assert.equal((await tone("SELECT coverage c FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.understanding_act_revisions'")).c, 'ACCOUNT_CASCADE');
    assert.equal((await tone("SELECT relrowsecurity r FROM pg_class WHERE oid = 'cognition_private.understanding_act_revisions'::regclass")).r, true);
    const fks = await trows(`SELECT confrelid::regclass::text t, confdeltype d FROM pg_constraint WHERE conrelid = 'cognition_private.understanding_act_revisions'::regclass AND contype = 'f' ORDER BY 1`);
    assert.deepEqual(fks, [{ t: 'cognition_private.understanding_revisions', d: 'c' }, { t: 'users', d: 'c' }]);
    for (const r of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await tone("SELECT has_table_privilege($1, 'cognition_private.understanding_act_revisions', 'SELECT,INSERT,UPDATE,DELETE') p", [r])).p, false, `${r}: no table grant`);
      assert.equal((await tone(`SELECT has_function_privilege($1, '${ACT}(uuid,jsonb)', 'EXECUTE') p`, [r])).p, r === 'service_role', `${r}: the writer`);
    }
    assert.equal(Number((await tone(`SELECT count(*) n FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
        AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`)).n), 0, 'no application role executes an internal');
    const shape = (await tone("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname = 'cognition_understanding_revisions_shape_check'")).d;
    assert.match(shape, /revision_kind = 'MERGE'::text\) AND \(author = 'PERSON'::text\)/u, 'the one exception: a MERGE by the PERSON');
  });

  await scenario('L1 LEGACY: NOT_ACTIVE, nothing read or written (no revision, act, item or decision record)', async () => {
    const w = await world({});
    const before = await counts(w.u);
    const r = await act(w.u, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id), evidence: item([w.x[3].id]) });
    assert.equal(r.outcome, 'NOT_ACTIVE');
    assert.deepEqual(await counts(w.u), before);
  });

  await scenario('L2 SHADOW: the verdict only - nothing of the act remains, one decision record', async () => {
    const w = await world({ STEWARDSHIP: 'SHADOW' });
    const before = await counts(w.u);
    const r = await act(w.u, { kind: 'MERGE', author: 'PERSON', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id) });
    assert.equal(r.outcome, 'SHADOW_ONLY');
    assert.deepEqual(await counts(w.u), { ...before, decisions: before.decisions + 1 });
    assert.equal((await statusOf(w.u, w.B.id)).status, 'ACTIVE');
  });

  await scenario('L3 HELD: a STEWARDSHIP act is owed and writes nothing; a PERSON act is applied (0258 B-6.4)', async () => {
    const w = await world({ STEWARDSHIP: 'HELD' });
    const before = await counts(w.u);
    const s = await act(w.u, { kind: 'RETIRE', author: 'STEWARDSHIP', threadId: w.C.id, basis: await basisOf(w.C.id), evidence: item([w.x[4].id], 'KNOWLEDGE') });
    assert.equal(s.outcome, 'HELD_OWED');
    assert.deepEqual(await counts(w.u), { ...before, decisions: before.decisions + 1 });
    const p = await act(w.u, { kind: 'RETIRE', author: 'PERSON', threadId: w.C.id, basis: await basisOf(w.C.id) });
    assert.equal(p.outcome, 'APPLIED');
    assert.equal((await statusOf(w.u, w.C.id)).status, 'RETIRED');
  });

  await scenario('M1 a PERSON merge (on the act) moves the strand and units to the survivor; REINSTATE restores the topic and every member exactly (A1-C3)', async () => {
    const w = await world();
    const original = await currentUnits(w);
    const m = await act(w.u, { kind: 'MERGE', author: 'PERSON', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id) });
    assert.equal(m.outcome, 'APPLIED', JSON.stringify(m));
    const st = await statusOf(w.u, w.B.id);
    assert.deepEqual([st.status, st.merged_into_thread_id], ['MERGED', w.A.id]);
    assert.deepEqual([await topicOf(w.x[2].id), await topicOf(w.x[3].id)], [w.A.id, w.A.id], 'B\'s units follow A now');
    assert.equal((await tone('SELECT count(*)::int n FROM cognition_private.understanding_act_revisions WHERE act_id = (SELECT act_id FROM cognition_private.understanding_act_revisions WHERE revision_id = $1)', [m.revision_ids[0]])).n, m.revision_ids.length);
    const r = await act(w.u, { kind: 'REINSTATE', author: 'PERSON', threadId: w.B.id, basis: await basisOf(w.B.id) });
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    assert.equal((await statusOf(w.u, w.B.id)).status, 'ACTIVE');
    assert.deepEqual(await currentUnits(w), original, 'every unit is where it was before the merge');
  });

  await scenario('M2 a STEWARDSHIP merge needs IDENTITY evidence on the person\'s units: KNOWLEDGE refused with nothing left; IDENTITY applied', async () => {
    const w = await world();
    const before = await counts(w.u);
    const bad = await act(w.u, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id), evidence: item([w.x[3].id], 'KNOWLEDGE') });
    assert.deepEqual([bad.outcome, bad.reason_code], ['REJECTED', 'REVISION_MERGE_WITHOUT_IDENTITY_EVIDENCE']);
    assert.deepEqual(await counts(w.u), { ...before, decisions: before.decisions + 1 }, 'nothing of the act remains, not even its item');
    const good = await act(w.u, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id), evidence: item([w.x[3].id]),
      promptVersion: 'stewardship-v1', model: 'probe-model', reasoningEffort: 'low' });
    assert.equal(good.outcome, 'APPLIED', JSON.stringify(good));
    const rested = await trows('SELECT DISTINCT evidence_item_id IS NOT NULL AS e, author FROM cognition_private.understanding_revisions WHERE id = ANY($1::uuid[])', [good.revision_ids]);
    assert.deepEqual(rested, [{ e: true, author: 'STEWARDSHIP' }]);
  });

  await scenario('P1 precedence: stewardship cannot reinstate the person\'s merge, nor move a unit the person moved (ACT_OVERRULES_PERSON)', async () => {
    const w = await world();
    assert.equal((await act(w.u, { kind: 'MERGE', author: 'PERSON', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id) })).outcome, 'APPLIED');
    const r = await act(w.u, { kind: 'REINSTATE', author: 'STEWARDSHIP', threadId: w.B.id, basis: await basisOf(w.B.id), evidence: item([w.x[3].id], 'KNOWLEDGE') });
    assert.deepEqual([r.outcome, r.reason_code], ['REJECTED', 'ACT_OVERRULES_PERSON']);
    assert.equal((await act(w.u, { kind: 'MOVE', author: 'PERSON', toThreadId: w.C.id, subjects: [{ cuId: w.x[1].id }], basis: await basisOf(w.C.id) })).outcome, 'APPLIED');
    const m = await act(w.u, { kind: 'MOVE', author: 'STEWARDSHIP', toThreadId: w.A.id, subjects: [{ cuId: w.x[1].id }], basis: await basisOf(w.A.id), evidence: item([w.x[1].id], 'KNOWLEDGE') });
    assert.deepEqual([m.outcome, m.reason_code], ['REJECTED', 'ACT_OVERRULES_PERSON']);
    assert.equal(await topicOf(w.x[1].id), w.C.id, 'the person\'s move stands');
    const o = await act(w.u, { kind: 'MOVE', author: 'OPERATOR', reasonCode: 'OPERATOR_PERSON_ORDER', toThreadId: w.A.id, subjects: [{ cuId: w.x[1].id }], basis: await basisOf(w.A.id), evidence: item([w.x[1].id], 'KNOWLEDGE') });
    assert.equal(o.outcome, 'APPLIED', 'an operator act on the person\'s own order may');
  });

  await scenario('R1 RETIRE with a move to no topic (0272\'s detached form); REINSTATE brings the topic and the unit back', async () => {
    const w = await world();
    const r = await act(w.u, { kind: 'RETIRE', author: 'PERSON', threadId: w.C.id, moves: [{ cuId: w.x[4].id, toThreadId: null }], basis: await basisOf(w.C.id) });
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    assert.equal((await statusOf(w.u, w.C.id)).status, 'RETIRED');
    assert.equal(await topicOf(w.x[4].id), null);
    assert.equal(Number((await tone('SELECT count(*) n FROM cognition_private.understanding_revisions WHERE id = ANY($1::uuid[]) AND detached', [r.revision_ids])).n), 1);
    const back = await act(w.u, { kind: 'REINSTATE', author: 'PERSON', threadId: w.C.id, basis: await basisOf(w.C.id) });
    assert.equal(back.outcome, 'APPLIED', JSON.stringify(back));
    assert.deepEqual([(await statusOf(w.u, w.C.id)).status, await topicOf(w.x[4].id)], ['ACTIVE', w.C.id]);
  });

  await scenario('X1 SPLIT establishes a topic at the act\'s instant (origin-detached, own Home, dossier from the person\'s reference); refusals', async () => {
    const w = await world();
    const whole = await act(w.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: w.B.id, name: 'جانب', subjects: [{ cuId: w.x[2].id }, { cuId: w.x[3].id }], basis: await basisOf(w.B.id) });
    assert.deepEqual([whole.outcome, whole.reason_code], ['REJECTED', 'ACT_SPLIT_WHOLE']);
    // RE-ANCHORED by ARC 2 Stage 6A (0303, declared; was a unit of another topic): a unit that already has a topic of its own is the person's
    // decision recorded, not a refusal (verify-0303 D3); one that is of no topic of theirs is refused as before.
    const foreign = await act(w.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: w.B.id, name: 'جانب', subjects: [{ cuId: randomUUID() }], basis: await basisOf(w.B.id) });
    assert.deepEqual([foreign.outcome, foreign.reason_code], ['REJECTED', 'ACT_SUBJECT_NOT_OF_TOPIC']);
    const before = await counts(w.u);
    const r = await act(w.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: w.B.id, name: 'جانب', subjects: [{ cuId: w.x[3].id }], basis: await basisOf(w.B.id) });
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    const t = r.established_thread_id;
    assert.ok(t);
    const row = await tone('SELECT established_session_id, established_cu_id, grounding_emerging_focus_id FROM public.conversation_threads WHERE id = $1', [t]);
    assert.deepEqual(row, { established_session_id: null, established_cu_id: null, grounding_emerging_focus_id: null }, 'origin-detached');
    assert.equal(Number((await tone('SELECT count(*) n FROM public.conversation_thread_homes WHERE thread_id = $1', [t])).n), 1, 'its own Home');
    assert.equal(Number((await tone("SELECT count(*) n FROM public.conversation_thread_identity_evidence WHERE thread_id = $1 AND cu_id = $2", [t, w.x[3].id])).n), 1, 'a dossier from the person\'s own reference');
    assert.deepEqual([await topicOf(w.x[3].id), await topicOf(w.x[2].id)], [t, w.B.id], 'the subject left; the source kept the rest');
    assert.equal((await tone("SELECT name FROM andeel_reply_intent_private.topic_names_v1($1) WHERE thread_id = $2", [w.u, t])).name, 'جانب');
    assert.equal((await counts(w.u)).topics, before.topics + 1);
  });

  await scenario('P2 PO proof A: no autonomous act overrides a person’s placement indirectly (merge / retire / split / detach members); refused whole; reinstatement keeps later corrections', async () => {
    const S = (u) => item(u, 'IDENTITY');
    const refusedWhole = async (w, body, label) => {
      const before = await counts(w.u);
      const units = await currentUnits(w);
      const r = await act(w.u, body);
      assert.deepEqual([r.outcome, r.reason_code], ['REJECTED', 'ACT_OVERRULES_PERSON'], label + ' ' + JSON.stringify(r));
      const after = await counts(w.u);
      assert.deepEqual({ ...after, items: before.items }, { ...before, decisions: before.decisions + 1 }, label + ': nothing written but one refusal decision record');
      assert.deepEqual(await currentUnits(w), units, label + ': attribution unchanged');
    };
    // (a) MERGE: the person took x3 out of B into A; merging A into B would carry it back.
    const a = await world();
    assert.equal((await act(a.u, { kind: 'MOVE', author: 'PERSON', toThreadId: a.A.id, subjects: [{ cuId: a.x[3].id }], basis: await basisOf(a.A.id) })).outcome, 'APPLIED');
    await refusedWhole(a, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: a.A.id, intoThreadId: a.B.id, basis: await basisOf(a.A.id, a.B.id), evidence: S([a.x[0].id, a.x[2].id]) }, 'merge');
    // NEGATIVE CONTROL: with no person placement among A's members the same merge applies.
    const a2 = await world();
    assert.equal((await act(a2.u, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: a2.A.id, intoThreadId: a2.B.id, basis: await basisOf(a2.A.id, a2.B.id), evidence: S([a2.x[0].id, a2.x[2].id]) })).outcome, 'APPLIED');
    // (b) RETIRE: the person put x3 in A; retiring A (moving only its own units) would leave the person's unit under a retired topic.
    const b = await world();
    assert.equal((await act(b.u, { kind: 'MOVE', author: 'PERSON', toThreadId: b.A.id, subjects: [{ cuId: b.x[3].id }], basis: await basisOf(b.A.id) })).outcome, 'APPLIED');
    await refusedWhole(b, { kind: 'RETIRE', author: 'STEWARDSHIP', threadId: b.A.id, moves: [{ cuId: b.x[0].id, toThreadId: b.C.id }, { cuId: b.x[1].id, toThreadId: b.C.id }], basis: await basisOf(b.A.id), evidence: item([b.x[0].id], 'KNOWLEDGE') }, 'retire');
    // (c) DETACH of a strand: the person moved x1 (A's strand) to C; detaching the strand would take x1 out of C.
    const c = await world();
    assert.equal((await act(c.u, { kind: 'MOVE', author: 'PERSON', toThreadId: c.C.id, subjects: [{ cuId: c.x[1].id }], basis: await basisOf(c.C.id) })).outcome, 'APPLIED');
    await refusedWhole(c, { kind: 'DETACH', author: 'STEWARDSHIP', subjects: [{ focusId: c.A.focus }], basis: {}, evidence: item([c.x[0].id], 'KNOWLEDGE') }, 'detach strand');
    // (d) SPLIT of a strand: the person moved x1 out of A and back; x6 joined A by the person; a split of A's strand would carry x1.
    const d = await world();
    for (const [t, cu] of [[d.C.id, d.x[1].id], [d.A.id, d.x[1].id], [d.A.id, d.x[6].id]]) {
      assert.equal((await act(d.u, { kind: 'MOVE', author: 'PERSON', toThreadId: t, subjects: [{ cuId: cu }], basis: await basisOf(t) })).outcome, 'APPLIED');
    }
    await refusedWhole(d, { kind: 'SPLIT', author: 'STEWARDSHIP', fromThreadId: d.A.id, name: 'جانب', subjects: [{ focusId: d.A.focus }], basis: await basisOf(d.A.id), evidence: S([d.x[0].id]) }, 'split strand');
    // (e) MERGE / MOVE of a strand one of whose units the person moved elsewhere: the strand would carry the unit with it.
    const e = await world();
    assert.equal((await act(e.u, { kind: 'MOVE', author: 'PERSON', toThreadId: e.C.id, subjects: [{ cuId: e.x[1].id }], basis: await basisOf(e.C.id) })).outcome, 'APPLIED');
    await refusedWhole(e, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: e.A.id, intoThreadId: e.B.id, basis: await basisOf(e.A.id, e.B.id), evidence: S([e.x[0].id, e.x[2].id]) }, 'merge strand');
    await refusedWhole(e, { kind: 'MOVE', author: 'STEWARDSHIP', toThreadId: e.B.id, subjects: [{ focusId: e.A.focus }], basis: await basisOf(e.B.id), evidence: item([e.x[0].id], 'KNOWLEDGE') }, 'move strand');
    assert.deepEqual([await topicOf(e.x[0].id), await topicOf(e.x[1].id)], [e.A.id, e.C.id]);
    // (f) REINSTATE keeps the person's later correction: after a stewardship merge of A into B the person moved x0 to C;
    //     reinstating A brings back what the merge took and is still the merge's (x1), never x0.
    const f = await world();
    assert.equal((await act(f.u, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: f.A.id, intoThreadId: f.B.id, basis: await basisOf(f.A.id, f.B.id), evidence: S([f.x[0].id, f.x[2].id]) })).outcome, 'APPLIED');
    assert.deepEqual([await topicOf(f.x[0].id), await topicOf(f.x[1].id)], [f.B.id, f.B.id]);
    assert.equal((await act(f.u, { kind: 'MOVE', author: 'PERSON', toThreadId: f.C.id, subjects: [{ cuId: f.x[0].id }], basis: await basisOf(f.C.id) })).outcome, 'APPLIED');
    assert.equal((await act(f.u, { kind: 'REINSTATE', author: 'PERSON', threadId: f.A.id, basis: await basisOf(f.A.id) })).outcome, 'APPLIED');
    assert.deepEqual([await topicOf(f.x[0].id), await topicOf(f.x[1].id)], [f.C.id, f.A.id], 'the person’s later move stands; the rest comes back');
    // (g) the same, but stewardship reinstates: refused whole (the strand would carry the person's unit back).
    const g = await world();
    assert.equal((await act(g.u, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: g.A.id, intoThreadId: g.B.id, basis: await basisOf(g.A.id, g.B.id), evidence: S([g.x[0].id, g.x[2].id]) })).outcome, 'APPLIED');
    assert.equal((await act(g.u, { kind: 'MOVE', author: 'PERSON', toThreadId: g.C.id, subjects: [{ cuId: g.x[0].id }], basis: await basisOf(g.C.id) })).outcome, 'APPLIED');
    await refusedWhole(g, { kind: 'REINSTATE', author: 'STEWARDSHIP', threadId: g.A.id, basis: await basisOf(g.A.id), evidence: item([g.x[1].id], 'KNOWLEDGE') }, 'stewardship reinstatement');
  });

  await scenario('N1 amendment 4: the person\u2019s split name outranks a stewardship rename; a confirmed proposed name stays refinable; nameSource is bounded', async () => {
    const rename = async (w, t) => act(w.u, { kind: 'RENAME', author: 'STEWARDSHIP', threadId: t, name: 'اسم أدق', basis: await basisOf(t), evidence: item([w.x[3].id], 'KNOWLEDGE') });
    const reasonOf = async (t) => { await owner(); return (await tone("SELECT reason_code r FROM cognition_private.understanding_revisions WHERE thread_id = $1 AND revision_kind = 'NAME' ORDER BY seq DESC LIMIT 1", [t]))?.r; };
    const given = await world();
    const g = await act(given.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: given.B.id, name: 'جانب', nameSource: 'PERSON', subjects: [{ cuId: given.x[3].id }], basis: await basisOf(given.B.id) });
    assert.equal(g.outcome, 'APPLIED', JSON.stringify(g));
    assert.equal(await reasonOf(g.established_thread_id), 'SPLIT_NAME');
    const over = await rename(given, g.established_thread_id);
    assert.deepEqual([over.outcome, over.reason_code], ['REJECTED', 'ACT_OVERRULES_PERSON'], 'the person\u2019s own name is theirs');
    const proposed = await world();
    const pr = await act(proposed.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: proposed.B.id, name: 'جانب', nameSource: 'ANDEEL', subjects: [{ cuId: proposed.x[3].id }], basis: await basisOf(proposed.B.id) });
    assert.equal(pr.outcome, 'APPLIED', JSON.stringify(pr));
    assert.equal(await reasonOf(pr.established_thread_id), 'SPLIT_NAME_PROPOSED');
    const refined = await rename(proposed, pr.established_thread_id);
    assert.equal(refined.outcome, 'APPLIED', JSON.stringify(refined));
    // An unnamed split the person confirmed (ANDEEL names it later through stewardship): applied, no NAME revision, no name yet.
    const unnamed = await world();
    const un = await act(unnamed.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: unnamed.B.id, nameSource: 'ANDEEL', subjects: [{ cuId: unnamed.x[3].id }], basis: await basisOf(unnamed.B.id) });
    assert.equal(un.outcome, 'APPLIED', JSON.stringify(un));
    assert.equal(await reasonOf(un.established_thread_id), undefined, 'no NAME revision');
    await owner();
    assert.equal((await tone('SELECT name_text FROM cognition_private.understanding_name_at_v1($1, $2, NULL, NULL)', [unnamed.u, un.established_thread_id]))?.name_text ?? null, null);
    // NEGATIVE CONTROL: without the nameSource the person's split name is SPLIT_NAME (the default stays the person's).
    const plain = await world();
    const pl = await act(plain.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: plain.B.id, name: 'جانب', subjects: [{ cuId: plain.x[3].id }], basis: await basisOf(plain.B.id) });
    assert.equal(await reasonOf(pl.established_thread_id), 'SPLIT_NAME');
    for (const bad of [{ kind: 'RENAME', author: 'PERSON', threadId: plain.B.id, name: 'x', nameSource: 'PERSON', basis: await basisOf(plain.B.id) },
                       { kind: 'SPLIT', author: 'STEWARDSHIP', fromThreadId: plain.B.id, name: 'x', nameSource: 'PERSON', subjects: [{ cuId: plain.x[2].id }], basis: await basisOf(plain.B.id), evidence: item([plain.x[2].id]) },
                       { kind: 'SPLIT', author: 'PERSON', fromThreadId: plain.B.id, subjects: [{ cuId: plain.x[2].id }], basis: await basisOf(plain.B.id) },
                       { kind: 'SPLIT', author: 'PERSON', fromThreadId: plain.B.id, name: 'x', nameSource: 'SOMEONE', subjects: [{ cuId: plain.x[2].id }], basis: await basisOf(plain.B.id) }]) {
      await owner();
      await tq('SAVEPOINT n1');
      await assert.rejects(act(plain.u, bad), (e) => e.code === '22023', JSON.stringify(bad.nameSource));
      await tq('ROLLBACK TO SAVEPOINT n1');
      await owner();
    }
  });

  await scenario('X2 SPLIT for a person whose INTERPRETATION is ACTIVE (the marked writer; the marker restored) and HELD (refused by the fence, nothing written)', async () => {
    const w = await world({ STEWARDSHIP: 'ACTIVE', INTERPRETATION: 'ACTIVE' });
    const r = await act(w.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: w.B.id, name: 'جانب', subjects: [{ cuId: w.x[3].id }], basis: await basisOf(w.B.id) });
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    assert.equal(await topicOf(w.x[3].id), r.established_thread_id);
    assert.equal((await tone("SELECT coalesce(current_setting('qandeel.cognition_writer', true), '') m")).m, '', 'the marker is restored');
    const h = await world({ STEWARDSHIP: 'ACTIVE', INTERPRETATION: 'HELD' });
    const before = await counts(h.u);
    const held = await act(h.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: h.B.id, name: 'جانب', subjects: [{ cuId: h.x[3].id }], basis: await basisOf(h.B.id) });
    assert.deepEqual([held.outcome, held.reason_code], ['SKIPPED_NOT_PERMITTED', 'DISCARD_LEGACY_WRITER_STOPPED']);
    assert.deepEqual(await counts(h.u), { ...before, decisions: before.decisions + 1 });
  });

  await scenario('V1 MOVE gives a topic to an analysed unit that had none ("this belongs to X")', async () => {
    const w = await world();
    assert.equal(await topicOf(w.x[6].id), null);
    const r = await act(w.u, { kind: 'MOVE', author: 'PERSON', toThreadId: w.A.id, subjects: [{ cuId: w.x[6].id }], basis: await basisOf(w.A.id) });
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    assert.equal(await topicOf(w.x[6].id), w.A.id);
    const d = await act(w.u, { kind: 'DETACH', author: 'PERSON', subjects: [{ cuId: w.x[6].id }], basis: {} });
    assert.equal(d.outcome, 'APPLIED', JSON.stringify(d));
    assert.equal(await topicOf(w.x[6].id), null, 'and DETACH takes it back to no topic');
  });

  await scenario('B1 a stale basis is refused with nothing written; a replayed act id answers APPLIED with the same revisions and writes nothing', async () => {
    const w = await world();
    const stale = { [w.C.id]: randomUUID() };
    const before = await counts(w.u);
    const s = await act(w.u, { kind: 'RETIRE', author: 'PERSON', threadId: w.C.id, basis: stale });
    assert.deepEqual([s.outcome, s.reason_code], ['REJECTED', 'REVISION_BASIS_STALE']);
    assert.deepEqual(await counts(w.u), { ...before, decisions: before.decisions + 1 });
    const body = { actId: randomUUID(), kind: 'RETIRE', author: 'PERSON', threadId: w.C.id, basis: await basisOf(w.C.id) };
    const first = await act(w.u, body);
    const mid = await counts(w.u);
    const again = await act(w.u, body);
    assert.deepEqual([again.outcome, again.revision_ids], ['APPLIED', first.revision_ids]);
    assert.deepEqual(await counts(w.u), mid);
  });


  await scenario('K1 rule M: after a merge the survivor topic sheet reads the absorbed topic Readings; reinstatement ends it exactly (byte for byte)', async () => {
    const w = await world();
    const ra = await treading(w, w.A.id);
    const rb = await treading(w, w.B.id);
    const [a0, b0] = [await knowledge(w, w.A.id), await knowledge(w, w.B.id)];
    assert.deepEqual([readingIds(a0), readingIds(b0)], [[ra], [rb]]);
    assert.deepEqual([await closure(w, w.A.id), await survivor(w, w.B.id)], [[w.A.id], w.B.id]);
    assert.equal((await act(w.u, { kind: 'MERGE', author: 'PERSON', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id) })).outcome, 'APPLIED');
    assert.deepEqual(readingIds(await knowledge(w, w.A.id)), [ra, rb].sort(), 'the survivor reads both');
    assert.deepEqual([await closure(w, w.A.id), await survivor(w, w.B.id)], [[w.A.id, w.B.id], w.A.id]);
    assert.equal((await act(w.u, { kind: 'REINSTATE', author: 'PERSON', threadId: w.B.id, basis: await basisOf(w.B.id) })).outcome, 'APPLIED');
    assert.deepEqual([await knowledge(w, w.A.id), await knowledge(w, w.B.id)], [a0, b0], 'byte for byte as before the merge');
    assert.deepEqual([await closure(w, w.A.id), await survivor(w, w.B.id)], [[w.A.id], w.B.id]);
  });

  await scenario('K2 rule M byte identity with nothing merged (the reader before 0281 answers the same); NEGATIVE CONTROL: without the edit a merge hides the absorbed Reading', async () => {
    const w = await world();
    const ra = await treading(w, w.A.id);
    const rb = await treading(w, w.B.id);
    await treading(w, w.C.id);
    // CORRECTION (2026-12-21): an unbound Reading leaves the topic sheet, with rule M as without it (0219 K2's rule); the
    // edit once silenced the line's "AND b.unbound_sp IS NULL" behind a trailing line comment.
    const gone = await treading(w, w.A.id, w.s, { unbound: true });
    const now = [await knowledge(w, w.A.id), await knowledge(w, w.B.id), await knowledge(w, w.C.id)];
    await tq('SAVEPOINT k2');
    await withoutRuleM();
    assert.deepEqual(readingIds(now[0]), [ra], 'an unbound Reading does not answer on its topic sheet');
    assert.ok(!readingIds(now[0]).includes(gone));
    assert.deepEqual([await knowledge(w, w.A.id), await knowledge(w, w.B.id), await knowledge(w, w.C.id)], now, 'identical to the reader before 0281');
    await tq('ROLLBACK TO SAVEPOINT k2');
    assert.equal((await act(w.u, { kind: 'MERGE', author: 'PERSON', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id) })).outcome, 'APPLIED');
    assert.deepEqual(readingIds(await knowledge(w, w.A.id)), [ra, rb].sort());
    await withoutRuleM();
    assert.deepEqual(readingIds(await knowledge(w, w.A.id)), [ra], 'without rule M the absorbed topic Reading is lost from the survivor');
  });


  await scenario('W1 the stewardship world read: gated (LEGACY, open episode, another person), shaped for the worker, counts this episode\u2019s acts', async () => {
    const WORLD = 'SELECT public.server_read_stewardship_world_v1($1, $2, $3) AS w';
    const episode = async (w, ended) => {
      const id = w.x[0].turn;
      await treplica(() => tq(`INSERT INTO cognition_private.conversation_episodes (id, user_id, session_id, episode_kind, call_id, ordinal, first_turn_id, last_turn_id,
          turn_count, user_turn_count, written_count, voice_note_count, started_at, last_activity_at, boundary_at, boundary_kind, silence_ms, rule_version, derived_at)
          VALUES ($1, $2, $3, 'MESSAGE_RUN', NULL, 1, $1, $4, 8, 8, 8, 0, now() - interval '2 hours', now() - interval '90 minutes',
                  CASE WHEN $5 THEN now() - interval '80 minutes' END, CASE WHEN $5 THEN 'SILENCE' END, 300000, 'EPISODE_V1', now())`,
      [id, w.u, w.s, w.x[7].turn, ended]));
      return id;
    };
    const read = async (u, s, e) => { await rt.asRole('service_role'); const r = (await tone(WORLD, [u, s, e])).w; await owner(); return r; };
    const legacy = await world({});
    assert.equal(await read(legacy.u, legacy.s, await episode(legacy, true)), null, 'LEGACY: nothing');
    const open = await world();
    assert.equal(await read(open.u, open.s, await episode(open, false)), null, 'an open episode: nothing');
    const w = await world();
    const e = await episode(w, true);
    assert.equal(await read(open.u, w.s, e), null, 'another person\u2019s episode: nothing');
    await treplica(() => tq(`INSERT INTO public.conversation_thread_semantic_relations (thread_id, related_thread_id, user_id, relation, understood_session_id, understood_sp, prompt_version)
        VALUES ($1, $2, $3, 'NOT_RELATED', $4, 5, 'probe-v1')`, [[w.B.id, w.C.id].sort()[0], [w.B.id, w.C.id].sort()[1], w.u, w.s]));
    const first = await read(w.u, w.s, e);
    assert.ok(first && first.episode.episodeId === e && first.episode.sessionId === w.s && first.episode.endedAt, 'the envelope');
    assert.deepEqual(first.topics.map((t) => t.threadId).sort(), [w.A.id, w.B.id, w.C.id].sort());
    const a = first.topics.find((t) => t.threadId === w.A.id);
    assert.deepEqual([a.name, a.units.map((u) => u.cuId), a.units[0].speaker, a.units[0].text, a.revisingEpisodeOpen, a.personNamed],
      ['اسم أ', [w.x[0].id, w.x[1].id], 'USER', 'x', false, false]);
    assert.equal(a.headRevisionId, null);
    assert.ok(first.relations.some((r) => [r.threadId, r.relatedThreadId].sort().join() === [w.B.id, w.C.id].sort().join() && r.relation === 'NOT_RELATED' && r.author === 'INTERPRETATION'));
    assert.deepEqual([first.acts, first.actsThisEpisode], [[], 0]);
    const EPISODES = 'SELECT episode_id, session_id FROM public.server_stewardship_episodes_v1($1, 10)';
    await rt.asRole('service_role');
    assert.deepEqual((await tq(EPISODES, [w.u])).rows, [{ episode_id: e, session_id: w.s }], 'the ended episode, ids only');
    assert.deepEqual((await tq(EPISODES, [open.u])).rows, [], 'an open episode is not offered');
    assert.deepEqual((await tq(EPISODES, [legacy.u])).rows, [], 'LEGACY: nothing');
    await owner();
    const m = await act(w.u, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id),
      evidence: item([w.x[3].id]), episodeId: e });
    assert.equal(m.outcome, 'APPLIED', JSON.stringify(m));
    const after = await read(w.u, w.s, e);
    assert.deepEqual(after.topics.map((t) => t.threadId).sort(), [w.A.id, w.C.id].sort(), 'a merged topic leaves the world');
    const a2 = after.topics.find((t) => t.threadId === w.A.id);
    assert.deepEqual(a2.units.map((u) => u.cuId).sort(), [w.x[0].id, w.x[1].id, w.x[2].id, w.x[3].id].sort(), 'the survivor carries the absorbed units');
    assert.equal(a2.units.find((u) => u.cuId === w.x[3].id).attributionAuthor, 'STEWARDSHIP');
    assert.equal(after.actsThisEpisode, 1);
    assert.deepEqual([after.acts.length, after.acts[0].author, after.acts[0].kind], [1, 'STEWARDSHIP', 'MERGE']);
    assert.ok(after.acts[0].threadIds.includes(w.A.id) && after.acts[0].threadIds.includes(w.B.id));
  });

  await scenario('H1 A1-H1 / A1-H2: Replays opened before a merge, a split and a retirement with a detachment - every position unchanged, zero digest mismatches; the current view changed', async () => {
    const w = await world();
    await openReplay(w.u, w.s);
    const bound = await digestEquality(w.u);
    assert.deepEqual([bound.replays, bound.point_mismatches, bound.projection_mismatches, bound.unavailable], [1, 0, 0, 0]);
    assert.ok(bound.points >= w.x.length, 'the Replay bound real points');
    const threads = [w.A.id, w.B.id, w.C.id];
    const before = await asOf(w, threads);
    const nowBefore = await currentUnits(w);
    const split = await act(w.u, { kind: 'SPLIT', author: 'PERSON', fromThreadId: w.B.id, name: 'جانب', subjects: [{ cuId: w.x[3].id }], basis: await basisOf(w.B.id) });
    assert.equal(split.outcome, 'APPLIED', JSON.stringify(split));
    assert.equal((await act(w.u, { kind: 'MERGE', author: 'PERSON', threadId: w.B.id, intoThreadId: w.A.id, basis: await basisOf(w.B.id, w.A.id) })).outcome, 'APPLIED');
    assert.equal((await act(w.u, { kind: 'RETIRE', author: 'PERSON', threadId: w.C.id, moves: [{ cuId: w.x[4].id, toThreadId: null }], basis: await basisOf(w.C.id) })).outcome, 'APPLIED');
    const after = await asOf(w, threads);
    assert.deepEqual(Object.keys(after), Object.keys(before));
    for (const key of Object.keys(before)) {
      if (process.env.VERIFY_DEBUG && JSON.stringify(after[key]) !== JSON.stringify(before[key])) console.error(key, JSON.stringify(before[key]), '=>', JSON.stringify(after[key]));
      assert.deepEqual(after[key], before[key], `${key}: unchanged by the acts recorded after it`);
    }
    assert.deepEqual(await digestEquality(w.u), bound, 'every bound digest re-derives exactly');
    const doc = (await rt.call(w.u, 'public.get_session_historical_projection_v1(uuid,integer)', [w.s, 1]))[0];
    await owner();
    assert.equal(String(doc.revision.worldVersion), String((await tone('SELECT current_version v FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1', [w.u])).v),
      'the one field set aside is exactly the present identity clock');
    assert.notDeepEqual(await currentUnits(w), nowBefore, 'the current understanding did change');
    for (let p = 1; p <= w.x.length; p += 1) {
      await owner();
      const t = await tone('SELECT count(*)::int n FROM cognition_private.projected_unit_results_v1($1, $2) WHERE thread_id = $3', [w.s, p, split.established_thread_id]);
      assert.equal(t.n, 0, `no hindsight: the split topic is not in any position (${p})`);
    }
  });
}

// ---------------------------------------------------------------------------------------------- PO proof B (C1 - C4)
const committedUsers = [];
let textCommitted = false;
const clients = [];
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
async function connections(n) {
  while (clients.length < n) {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    await c.query("SET lock_timeout = '20s'"); await c.query("SET statement_timeout = '120s'");
    await c.query('SET ROLE service_role');
    clients.push(c);
  }
  return clients.slice(0, n);
}
/** world() and three further topics D, E, F (each on a unit of a second conversation), COMMITTED. */
async function committedWorld() {
  await owner();
  const hadText = (await tone('SELECT count(*)::int n FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION])).n > 0;
  await tq('BEGIN');
  try {
    const w = await world();
    const s2 = await tsession(w.u);
    const y = await tunits(w.u, s2, 3);
    w.D = await ttopic(w.u, y[0], 'اسم د'); w.E = await ttopic(w.u, y[1], 'اسم ه'); w.F = await ttopic(w.u, y[2], 'اسم و');
    w.y = y;
    await owner();
    await tq('COMMIT');
    committedUsers.push(w.u);
    if (!hadText) textCommitted = true;
    return w;
  } catch (e) { await tq('ROLLBACK').catch(() => undefined); throw e; }
}
const actOn = async (c, u, body) => {
  try {
    return (await c.query(`SELECT * FROM ${ACT}($1, $2::jsonb)`, [u, JSON.stringify({ actId: randomUUID(), reasonCode: 'VERIFY_0281', ...body })])).rows[0];
  } catch (e) { return { error: e.code, message: e.message }; }
};
/** 0283 (the declared re-anchor above): a real ended episode of the committed person, COMMITTED. */
async function committedEpisode(w) {
  const [s, turn] = [randomUUID(), randomUUID()];
  await admin.query("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [s, w.u]);
  await admin.query("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'نص اصطناعي')", [turn, s, w.u]);
  await admin.query(EPISODE_SQL, [turn, w.u, s]);
  return turn;
}
const headOn = async (t) => (await admin.query('SELECT cognition_private.revision_head_v1($1) h', [t])).rows[0].h;
const renameOf = async (w, topic, unit, episodeId, extra = {}) => ({ kind: 'RENAME', author: 'STEWARDSHIP', threadId: topic.id, name: 'اسم أدق',
  basis: { [topic.id]: await headOn(topic.id) }, evidence: item([unit.id], 'KNOWLEDGE'), episodeId, ...extra });
const episodeActs = async (u, e) => (await admin.query(`SELECT count(*)::int n FROM cognition_private.decision_records d WHERE d.user_id = $1
    AND d.decision_kind = 'UNDERSTANDING_ACT' AND d.outcome IN ('APPLIED', 'SHADOW_ONLY') AND $2 = ANY (d.subject_ids)`, [u, e])).rows[0].n;
/** No partial act: every revision of the person belongs to exactly one act, and every unit's topic is in force. */
async function consistent(w, label) {
  const r = (await admin.query(`SELECT (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1)::int AS revisions,
      (SELECT count(*) FROM cognition_private.understanding_act_revisions WHERE user_id = $1)::int AS members,
      (SELECT count(*) FROM cognition_private.projected_unit_results_v1(NULL, NULL) u WHERE u.user_id = $1 AND u.thread_id IS NOT NULL
          AND NOT cognition_private.thread_in_force_v1($1, u.thread_id, NULL, NULL))::int AS stray`, [w.u])).rows[0];
  assert.equal(r.revisions, r.members, `${label}: every revision is an act's`);
  assert.equal(r.stray, 0, `${label}: every unit's topic is in force`);
}
async function waitingOn(pid, ms = 15_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const row = (await admin.query('SELECT wait_event_type t, wait_event e FROM pg_stat_activity WHERE pid = $1', [pid])).rows[0];
    if (row?.t === 'Lock') return `${row.t}/${row.e}`;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return null;
}
/** `first` in a transaction held open on one connection; `second` starts on another; then the first commits. */
async function race(first, second) {
  const [holder, racer] = await connections(2);
  await holder.query('BEGIN');
  try {
    const firstAnswer = await first(holder);
    const pid = (await racer.query('SELECT pg_backend_pid() AS p')).rows[0].p;
    let settled = false;
    const pending = second(racer).then((r) => { settled = true; return r; });
    const waited = await waitingOn(pid);
    const settledWhileOpen = settled;
    await holder.query('COMMIT');
    return { firstAnswer, waited, settledWhileOpen, secondAnswer: await pending };
  } catch (e) { await holder.query('ROLLBACK').catch(() => undefined); throw e; }
}
async function eraseCommitted(label) {
  const q = (sql, v = []) => admin.query(sql, v);
  for (const u of committedUsers.splice(0)) {
    const del = (await q(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u])).rows[0];
    const retiredBefore = (await q('SELECT digest FROM personal_data_private.retired_account_identifiers')).rows.map((r) => r.digest);
    await q('SET ROLE service_role');
    const outcome = (await q('SELECT public.server_erase_account_v1($1) AS outcome', [del.id])).rows[0].outcome;
    await q('RESET ROLE');
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const left = (await q(`SELECT (SELECT count(*) FROM public.conversation_threads WHERE user_id = $1)::int t,
        (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1)::int r,
        (SELECT count(*) FROM cognition_private.understanding_act_revisions WHERE user_id = $1)::int a`, [u])).rows[0];
    assert.deepEqual(left, { t: 0, r: 0, a: 0 }, `${label}: nothing of the person remains`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM account_erasure_private.deletion_progress WHERE deletion_id = $1', [del.id]);
    await q('DELETE FROM personal_data_private.retired_account_identifiers WHERE NOT (digest = ANY($1::text[]))', [retiredBefore]);
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
  if (textCommitted) {
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
    await q('COMMIT');
    textCommitted = false;
  }
}
async function concurrently(label, work) {
  try { await work(); } finally { await eraseCommitted(label); }
}

async function concurrency(report) {
  await admin.connect();
  const topicsOf = (w) => [[w.A, w.x[0]], [w.B, w.x[2]], [w.C, w.x[4]], [w.D, w.y[0]], [w.E, w.y[1]], [w.F, w.y[2]]];

  await report.section('C1 the per-episode act bound holds under concurrency: a burst of six stewardship acts of one episode on six connections applies exactly three; a held race waits and is refused', async () => {
    await concurrently('C1', async () => {
      const w = await committedWorld();
      const e = await committedEpisode(w);
      const bodies = [];
      for (const [t, unit] of topicsOf(w)) bodies.push(await renameOf(w, t, unit, e));
      const cs = await connections(6);
      const answers = await Promise.all(bodies.map((b, i) => actOn(cs[i], w.u, b)));
      const applied = answers.filter((a) => a.outcome === 'APPLIED').length;
      // RE-ANCHORED by 0303 (declared, Stage 6A D-2): there is no fixed number of acts; the six apply, each whole.
      const unbounded = (await admin.query("SELECT to_regclass('cognition_private.topic_changes_asked') IS NOT NULL AS yes")).rows[0].yes;
      if (unbounded) {
        assert.equal(applied, 6, 'every act applies: ' + JSON.stringify(answers.map((a) => a.outcome ?? a.error)));
        assert.equal(await episodeActs(w.u, e), 6);
        await consistent(w, 'C1 burst');
        return;
      }
      assert.equal(applied, 3, 'exactly the bound applies: ' + JSON.stringify(answers.map((a) => a.outcome ?? a.error)));
      assert.deepEqual(answers.filter((a) => a.outcome !== 'APPLIED').map((a) => [a.outcome, a.reason_code]),
        [['REJECTED', 'STEWARDSHIP_EPISODE_ACT_BOUND'], ['REJECTED', 'STEWARDSHIP_EPISODE_ACT_BOUND'], ['REJECTED', 'STEWARDSHIP_EPISODE_ACT_BOUND']]);
      assert.equal(await episodeActs(w.u, e), 3);
      await consistent(w, 'C1 burst');
      // A held race on a fresh episode with the bound at 1: the second act waits for the first, then is refused.
      const e2 = await committedEpisode(w);
      const fresh = async (t, unit, ep, extra = {}) => ({ ...(await renameOf(w, t, unit, ep)), name: 'اسم ' + randomUUID().slice(0, 4), ...extra });
      const r = await race(async (c) => actOn(c, w.u, await fresh(w.D, w.y[0], e2, { episodeActBound: 1 })),
        async (c) => actOn(c, w.u, await fresh(w.E, w.y[1], e2, { episodeActBound: 1 })));
      assert.equal(r.firstAnswer.outcome, 'APPLIED', JSON.stringify(r.firstAnswer));
      assert.ok(r.waited !== null && !r.settledWhileOpen, `the second act of the episode waits for the first (${r.waited})`);
      assert.deepEqual([r.secondAnswer.outcome, r.secondAnswer.reason_code], ['REJECTED', 'STEWARDSHIP_EPISODE_ACT_BOUND'], JSON.stringify(r.secondAnswer));
      assert.equal(await episodeActs(w.u, e2), 1);
      // NEGATIVE CONTROL: another episode's acts are not counted against it.
      const other = await actOn((await connections(1))[0], w.u, await fresh(w.E, w.y[1], await committedEpisode(w), { episodeActBound: 1 }));
      assert.equal(other.outcome, 'APPLIED', JSON.stringify(other));
      await consistent(w, 'C1 race');
    });
  });

  await report.section('C2 duplicate execution is idempotent: one act on four connections at once, and in a held race, answers APPLIED with one set of revisions', async () => {
    await concurrently('C2', async () => {
      const w = await committedWorld();
      // A person's act has no episode: only the act's own lock serialises it (a stewardship act's episode is its own, 0283).
      const body = { kind: 'MOVE', author: 'PERSON', toThreadId: w.A.id, subjects: [{ cuId: w.x[6].id }], basis: { [w.A.id]: await headOn(w.A.id) }, actId: randomUUID() };
      const cs = await connections(4);
      const answers = await Promise.all(cs.map((c) => actOn(c, w.u, body)));
      assert.deepEqual(answers.map((a) => a.outcome ?? a.error), ['APPLIED', 'APPLIED', 'APPLIED', 'APPLIED'], JSON.stringify(answers));
      assert.ok(answers.every((a) => JSON.stringify(a.revision_ids) === JSON.stringify(answers[0].revision_ids)), 'the same revisions for every execution');
      const members = (await admin.query('SELECT count(*)::int n FROM cognition_private.understanding_act_revisions WHERE act_id = $1', [body.actId])).rows[0].n;
      assert.equal(members, answers[0].revision_ids.length, 'one set of revisions');
      const decisions = (await admin.query("SELECT count(*)::int n FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = 'UNDERSTANDING_ACT' AND $2 = ANY (subject_ids)", [w.u, body.actId])).rows[0].n;
      assert.equal(decisions, 1, 'one decision record');
      const again = { ...(await renameOf(w, w.B, w.x[2], await committedEpisode(w))), actId: randomUUID() };
      const r = await race((c) => actOn(c, w.u, again), (c) => actOn(c, w.u, again));
      assert.ok(r.waited !== null && !r.settledWhileOpen, `the replay waits for the act (${r.waited})`);
      assert.deepEqual([r.secondAnswer.outcome, JSON.stringify(r.secondAnswer.revision_ids)], ['APPLIED', JSON.stringify(r.firstAnswer.revision_ids)], JSON.stringify(r.secondAnswer));
      await consistent(w, 'C2');
    });
  });

  await report.section('C3 a stale proposal fails safely: two acts on one basis at once, and in a held race - one applies, the other is refused stale and leaves nothing', async () => {
    await concurrently('C3', async () => {
      const w = await committedWorld();
      const cs = await connections(2);
      const before = (await admin.query('SELECT count(*)::int n FROM cognition_private.understanding_revisions WHERE user_id = $1', [w.u])).rows[0].n;
      const first = await renameOf(w, w.A, w.x[0], await committedEpisode(w));
      const second = { ...first, name: 'اسم آخر', episodeId: await committedEpisode(w) };
      const answers = await Promise.all([actOn(cs[0], w.u, first), actOn(cs[1], w.u, second)]);
      assert.deepEqual(answers.map((a) => a.outcome ?? a.error).sort(), ['APPLIED', 'REJECTED'], JSON.stringify(answers));
      assert.equal(answers.find((a) => a.outcome === 'REJECTED').reason_code, 'REVISION_BASIS_STALE');
      const won = answers.find((a) => a.outcome === 'APPLIED');
      const after = (await admin.query('SELECT count(*)::int n FROM cognition_private.understanding_revisions WHERE user_id = $1', [w.u])).rows[0].n;
      assert.equal(after - before, won.revision_ids.length, 'only the applied act wrote');
      const stale = await renameOf(w, w.B, w.x[2], await committedEpisode(w));
      const staleOther = { ...stale, name: 'اسم آخر', episodeId: await committedEpisode(w) };
      const r = await race((c) => actOn(c, w.u, stale), (c) => actOn(c, w.u, staleOther));
      assert.equal(r.firstAnswer.outcome, 'APPLIED');
      assert.deepEqual([r.secondAnswer.outcome, r.secondAnswer.reason_code], ['REJECTED', 'REVISION_BASIS_STALE'], JSON.stringify(r.secondAnswer));
      await consistent(w, 'C3');
    });
  });

  await report.section('C4 lock order: mixed acts of the person and of stewardship over overlapping topics, at once on seven connections, three rounds - no deadlock, no lock timeout, no error; nothing partial', async () => {
    for (let round = 1; round <= 3; round += 1) {
      await concurrently(`C4.${round}`, async () => {
        const w = await committedWorld();
        const h = async (...ts) => Object.fromEntries(await Promise.all(ts.map(async (t) => [t.id, await headOn(t.id)])));
        const e = await committedEpisode(w);
        const bodies = [
          { kind: 'MERGE', author: 'STEWARDSHIP', threadId: w.A.id, intoThreadId: w.B.id, basis: await h(w.A, w.B), evidence: item([w.x[0].id, w.x[2].id]), episodeId: e },
          { kind: 'MOVE', author: 'PERSON', toThreadId: w.A.id, subjects: [{ cuId: w.x[6].id }], basis: await h(w.A) },
          { kind: 'MOVE', author: 'PERSON', toThreadId: w.C.id, subjects: [{ cuId: w.x[7].id }], basis: await h(w.C) },
          { kind: 'RENAME', author: 'STEWARDSHIP', threadId: w.D.id, name: 'اسم أدق', basis: await h(w.D), evidence: item([w.y[0].id], 'KNOWLEDGE'), episodeId: e },
          { kind: 'RETIRE', author: 'PERSON', threadId: w.E.id, moves: [{ cuId: w.y[1].id, toThreadId: w.F.id }], basis: await h(w.E) },
          { kind: 'RELATE', author: 'STEWARDSHIP', threadId: w.D.id, relatedThreadId: w.F.id, relation: 'RELATED', basis: await h(w.D), evidence: item([w.y[0].id], 'KNOWLEDGE'), episodeId: e },
          { kind: 'MERGE', author: 'PERSON', threadId: w.F.id, intoThreadId: w.D.id, basis: await h(w.F, w.D) },
        ];
        const cs = await connections(7);
        const answers = await Promise.all(bodies.map((b, i) => actOn(cs[i], w.u, b)));
        for (const [i, a] of answers.entries()) {
          assert.ok(a.outcome === 'APPLIED' || a.outcome === 'REJECTED', `round ${round}, act ${i} (${bodies[i].kind}): ${a.error ?? a.outcome} ${a.message ?? a.reason_code ?? ''}`);
        }
        if (process.env.VERIFY_DEBUG) console.error(`C4.${round}`, JSON.stringify(answers.map((a, i) => `${bodies[i].kind}:${a.outcome}:${a.reason_code ?? ''}`)));
        assert.ok(answers.some((a) => a.outcome === 'APPLIED'), 'something applied');
        assert.ok(await episodeActs(w.u, e) <= 3);
        await consistent(w, `C4.${round}`);
      });
    }
  });
}

runVerifier('0281', async (setStage) => {
  await rt.client.connect();
  await tq("SET lock_timeout = '20s'"); await tq("SET statement_timeout = '120s'");
  setStage('scenarios');
  const report = createScenarioReport('0281', { query: tq, restore: () => owner() });
  for (const k of ['section', 'isolated']) {
    const inner = report[k].bind(report);
    report[k] = (name, body) => inner(name, async () => {
      try { return await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
    });
  }
  await scenarios(report);
  setStage('concurrency');
  await concurrency(report);
  report.print();
  report.assertAllPassed();
}, async () => {
  await tq('ROLLBACK').catch(() => undefined);
  await rt.client.end().catch(() => undefined);
  for (const c of [admin, ...clients]) await c.end().catch(() => undefined);
});
