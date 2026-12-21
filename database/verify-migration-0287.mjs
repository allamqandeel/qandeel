// Real-PostgreSQL verifier for migration 0287 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 3, lane C, contract §7 amendment 11,
// the Product Owner's "Modified Option B"): A RECONCILIATION MAY ESTABLISH THE TOPIC A LIVE READING NAMED WITHOUT A
// REFERENCE, through the one canonical establishment (0278), inside its all-or-none decision. Synthetic data only: no
// provider is called, every text is placeholder text. Every scenario runs inside one transaction that is ROLLED BACK.
//
//   C1  catalogue: the decision keeps its definer identity and grants; anon / authenticated cannot call it
//   D1  DETECTION (unchanged, asserted): agreement only when the live topic reference is one of the turn's durable topics.
//       A live subject with no reference is never an agreement - against a durable topic, or against none - and is queued
//       for the model (one item, one DISAGREEMENT work row); a real topic mismatch is queued as before
//   E1  a label-only live reading ADOPTED by establishing its topic: one decision, APPLIED; the topic exists, the unit is
//       its; the item is LIVE_ADOPTED with the founding revisions as its revision_ids; the decision record says APPLIED
//   E2  DETACH + ESTABLISH (the durable reading had another topic): the unit leaves that topic and founds the new one, in
//       ONE decision (the establishment runs after the decision's own revisions)
//   E3  ALL OR NONE: an establishment the canonical path refuses (a unit still of a topic) leaves nothing - no topic, no
//       revision, no item - and the item is STILL_OPEN with the refusal's code; a malformed `establish`, or one under a
//       verdict that changes nothing, is refused as a request (22023)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v).catch((e) => { if (process.env.VERIFY_DEBUG) console.error('SQLERR', e.code, e.message, e.detail ?? '', e.hint ?? '', String(sql).slice(0, 110)); throw e; });
const rows = async (sql, v = []) => (await q(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9287';
const DECIDE = 'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)';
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
const ALL = { INTERPRETATION: 'ACTIVE', CONSOLIDATION: 'ACTIVE', RECONCILIATION: 'ACTIVE' };
async function person(modes = ALL) {
  const u = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  if ((await one('SELECT count(*)::int n FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION])).n === 0) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  }
  assert.equal((await rows('SELECT * FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, r, m, 'VERIFY_0287']);
  return u;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function unit(u, s) {
  const sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) + 1 AS sp', [s])).sp);
  const [turn, batch, id] = [randomUUID(), randomUUID(), randomUUID()];
  await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x')", [turn, s, u]);
  await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
             unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
           VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
  await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
             ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
           VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [id, u, s, turn, batch, sp]);
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  // The person's own reference in the unit (the identity dossier of a topic founded on it).
  await replica(() => q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
      same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state) VALUES ($1, 0, $2, $3, $4, 1, 'x', 1, 0, 1, 'UNRESOLVED')`, [id, u, s, sp]));
  return { id, turn, s, sp };
}
/** An existing topic of the person, established at `at` (written around the triggers: an earlier understanding). */
async function topic(u, at) {
  const [id, focus] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [focus, u, at.s, at.id, at.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, at.s, at.id, at.sp]);
  });
  return id;
}
/** The unit's committed result: in `thread`, or (null) read with no topic. */
async function result(u, x, thread) {
  const focus = thread === null ? null : (await one('SELECT grounding_emerging_focus_id f FROM public.conversation_threads WHERE id = $1', [thread])).f;
  await replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
      emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, $7, '{}', NULL)`,
    [x.id, u, x.s, x.sp, thread === null ? 'NO_THREAD_ACTION' : 'ATTEND_EXISTING', focus, thread]));
}
const topicOf = async (cu) => (await one('SELECT thread_id t FROM cognition_private.projected_unit_results_v1(NULL, NULL) WHERE cu_id = $1', [cu]))?.t ?? null;
const epochOf = async (u) => Number((await one('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u])).epoch);

/** A reconciliation item of `x`'s turn (live: `liveRef`), its work claimed: what the worker holds when it decides. */
async function claimedItem(u, x, liveRef) {
  await q(`UPDATE cognition_private.consolidation_work SET state = 'DISCARDED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp()
           WHERE state IN ('PENDING', 'CLAIMED')`);
  const item = (await one(`INSERT INTO cognition_private.reconciliation_items (user_id, session_id, call_id, track, call_turn_index, turn_id, subject_key,
      live_event_seq, live_thread_ref, durable_thread_ids, basis_identity_version)
    VALUES ($1, $2, gen_random_uuid(), 'USER', 1, $3, 'subject-1', 1, $4, '{}', COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0))
    RETURNING id`, [u, x.s, x.turn, liveRef])).id;
  await q(`SELECT * FROM cognition_private.enqueue_consolidation_work_v1($1, $2, 'RECONCILIATION', $3, 'DISAGREEMENT', '{}', NULL, NULL, 'ACTIVE', $4)`, [u, x.s, item, await epochOf(u)]);
  const token = randomUUID();
  const claimed = await server('SELECT * FROM public.server_claim_consolidation_work_v1($1)', [token]);
  assert.equal(claimed.length, 1, 'the item\'s work is claimed');
  return { item, token };
}
const PROVENANCE = { promptVersion: 'isr-01-consolidation-v5', model: 'probe-model', reasoningEffort: 'low' };
/** What the worker sends for one topic to establish (consolidation.worker foundingWrites): name, gist, the unit. */
function founding(x) {
  const references = [{ cuId: x.id, owner: 'STATED' }];
  const base = { responsibility: 'CONSOLIDATION', itemClass: 'KNOWLEDGE', sessionId: x.s, sourceCuId: x.id, promptVersion: PROVENANCE.promptVersion, references };
  const writes = [];
  let head = null;
  for (const [kind, itemKind, extra, statement] of [['NAME', 'TOPIC_NAME', { nameText: 'synthetic name' }, null], ['GIST', 'TOPIC_GIST', {}, 'synthetic gist'],
    ['REATTRIBUTION', 'UNIT_ATTRIBUTION', { subjectCuId: x.id }, null]]) {
    const revisionId = randomUUID();
    writes.push({ item: { itemId: randomUUID(), itemKind, ...base }, statement,
      revision: { revisionId, kind, author: 'CONSOLIDATION', reasonCode: 'CONSOLIDATED', ...extra, basisRevisionId: head, ...PROVENANCE } });
    head = revisionId;
  }
  return { item: { itemId: randomUUID(), itemKind: 'TOPIC_ESTABLISHMENT', ...base }, statement: 'synthetic statement', writes };
}
/** The decision's own detaching revision of `x` from `thread` (consolidation.worker prepare, author RECONCILIATION). */
function detach(x, thread, verdict) {
  const itemId = randomUUID();
  return { item: { itemId, responsibility: 'RECONCILIATION', itemClass: 'KNOWLEDGE', itemKind: 'UNIT_ATTRIBUTION', subjectId: thread, sessionId: x.s, sourceCuId: x.id,
      promptVersion: PROVENANCE.promptVersion, references: [{ cuId: x.id, owner: 'STATED' }] },
    statement: null,
    revision: { revisionId: randomUUID(), kind: 'REATTRIBUTION', author: 'RECONCILIATION', reasonCode: verdict, threadId: thread, subjectCuId: x.id, detached: true,
      basisRevisionId: null, evidenceItemId: itemId, sessionId: x.s, sourceCuId: x.id, ...PROVENANCE } };
}
const decide = async (u, h, decision) =>
  (await server(`SELECT outcome, reason_code FROM public.server_decide_reconciliation_v1($1, $2, $3, $4::jsonb)`, [u, h.item, h.token, JSON.stringify(decision)]))[0];
const itemOf = (id) => one('SELECT state, reason_code, cardinality(revision_ids)::int n FROM cognition_private.reconciliation_items WHERE id = $1', [id]);
const counts = async (u) => one(`SELECT (SELECT count(*)::int FROM public.conversation_threads WHERE user_id = $1) topics,
  (SELECT count(*)::int FROM cognition_private.understanding_revisions WHERE user_id = $1) revisions,
  (SELECT count(*)::int FROM cognition_private.evidence_items WHERE user_id = $1) items`, [u]);

// ----------------------------------------------------------------------------------------------- detection (0271, as is)
/** 0271's detection for `x`'s turn, the live subject referring to `liveRef` (null: a label only). Items and work it queued. */
async function detect(u, x, liveRef) {
  const before = Number((await one('SELECT count(*) n FROM cognition_private.reconciliation_items WHERE user_id = $1', [u])).n);
  const call = randomUUID();
  // The call is evidence stamped at the person's consent epoch, as its recording stamps it (0236).
  await q('INSERT INTO cognition_private.evidence_epochs (evidence_id, user_id, epoch, analysis_permitted) VALUES ($1, $2, $3, true)', [call, u, await epochOf(u)]);
  await q(`SELECT cognition_private.reconcile_settled_subject_v1(
      jsonb_populate_record(NULL::voice_private.call_analysis_queue, jsonb_build_object('call_id', $1::uuid, 'call_turn_index', 1, 'half', 'USER',
        'user_id', $2::uuid, 'session_id', $3::uuid, 'turn_id', $4::uuid, 'queue_state', 'COMPLETE')),
      jsonb_populate_record(NULL::voice_private.call_attention_events, jsonb_build_object('call_id', $1::uuid, 'event_seq', 1, 'user_id', $2::uuid,
        'session_id', $3::uuid, 'track', 'USER', 'op', 'SET', 'subject_key', 'subject-1', 'label', 'x', 'kind', 'TOPIC', 'confidence', 'HIGH', 'thread_ref', $5::uuid)),
      false)`, [call, u, x.s, x.turn, liveRef]);
  const items = Number((await one('SELECT count(*) n FROM cognition_private.reconciliation_items WHERE user_id = $1', [u])).n) - before;
  const work = Number((await one(`SELECT count(*) n FROM cognition_private.consolidation_work w JOIN cognition_private.reconciliation_items i ON i.id = w.scope_id
    WHERE i.user_id = $1 AND i.call_id = $2 AND w.scope_kind = 'RECONCILIATION' AND w.trigger = 'DISAGREEMENT'`, [u, call])).n);
  return { items, work };
}

async function main() {
  await a.connect();
  const report = createScenarioReport('0287', { query: q, restore: () => q('RESET ROLE').catch(() => undefined) });

  await report.section('C1 catalogue: the decision keeps its definer identity and grants', async () => {
    const f = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
      has_function_privilege('anon', p.oid, 'EXECUTE') an, has_function_privilege('authenticated', p.oid, 'EXECUTE') au FROM pg_proc p WHERE p.oid = $1::regprocedure`, [DECIDE]);
    assert.deepEqual([f.d, f.o, f.s, f.an, f.au], [true, 'postgres', true, false, false]);
  });

  await report.section('D1 detection: agreement only on a live reference that is a durable topic; a label-only reading is always a disagreement for the model', async () => {
    await rolledBack(async () => {
      const u = await person();
      const s = await newSession(u);
      const withTopic = await unit(u, s);
      const t1 = await topic(u, withTopic);
      await result(u, withTopic, t1);
      const other = await unit(u, s);
      const t2 = await topic(u, other);
      const noTopic = await unit(u, s);
      await result(u, noTopic, null);
      assert.deepEqual(await detect(u, withTopic, t1), { items: 0, work: 0 }, 'live = durable: agreement, nothing queued');
      assert.deepEqual(await detect(u, withTopic, null), { items: 1, work: 1 }, 'label-only live vs a durable topic: queued for the model');
      assert.deepEqual(await detect(u, noTopic, null), { items: 1, work: 1 }, 'label-only live vs no durable topic: NOT an agreement, queued for the model');
      assert.deepEqual(await detect(u, withTopic, t2), { items: 1, work: 1 }, 'a real topic mismatch: queued, as before');
    });
  });

  await report.section('E1 a label-only live reading adopted by establishing its topic, in ONE decision', async () => {
    await rolledBack(async () => {
      const u = await person();
      const x = await unit(u, await newSession(u));
      await result(u, x, null);
      const h = await claimedItem(u, x, null);
      const before = await counts(u);
      const f = founding(x);
      assert.deepEqual(await decide(u, h, { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED', revisions: [], establish: [f] }), { outcome: 'APPLIED', reason_code: 'LIVE_ADOPTED' });
      const after = await counts(u);
      assert.equal(after.topics, before.topics + 1, 'the topic exists');
      assert.equal(after.revisions, before.revisions + 3, 'its name, gist and the unit');
      const founded = await topicOf(x.id);
      assert.ok(founded !== null, 'the unit is the new topic\'s');
      assert.deepEqual(await itemOf(h.item), { state: 'LIVE_ADOPTED', reason_code: 'LIVE_ADOPTED', n: 3 });
      assert.deepEqual(await one(`SELECT outcome, reason_code FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = 'RECONCILIATION'`, [u]),
        { outcome: 'APPLIED', reason_code: 'LIVE_ADOPTED' });
    });
  });

  await report.section('E2 detach + establish: the durable topic was not it; the unit leaves it and founds the new one, in ONE decision', async () => {
    await rolledBack(async () => {
      const u = await person();
      const s = await newSession(u);
      const anchor = await unit(u, s);
      const t1 = await topic(u, anchor);
      const x = await unit(u, s);
      await result(u, x, t1);
      assert.equal(await topicOf(x.id), t1);
      const h = await claimedItem(u, x, null);
      const r = await decide(u, h, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_REFINED', revisions: [detach(x, t1, 'BOTH_REFINED')], establish: [founding(x)] });
      assert.deepEqual(r, { outcome: 'APPLIED', reason_code: 'BOTH_REFINED' });
      const now = await topicOf(x.id);
      assert.ok(now !== null && now !== t1, 'the unit is the new topic\'s');
      assert.deepEqual(await itemOf(h.item), { state: 'BOTH_REFINED', reason_code: 'BOTH_REFINED', n: 4 });
    });
  });

  await report.section('E3 all or none: a refused establishment leaves nothing; malformed or non-revising requests are refused', async () => {
    await rolledBack(async () => {
      const u = await person();
      const s = await newSession(u);
      const anchor = await unit(u, s);
      const t1 = await topic(u, anchor);
      const x = await unit(u, s);
      await result(u, x, t1);
      const h = await claimedItem(u, x, null);
      const before = await counts(u);
      const r = await decide(u, h, { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED', revisions: [], establish: [founding(x)] });
      assert.deepEqual(r, { outcome: 'STILL_OPEN', reason_code: 'ESTABLISHMENT_EVIDENCE_OF_A_TOPIC' });
      assert.deepEqual(await counts(u), before, 'no topic, no revision, no item');
      assert.equal(await topicOf(x.id), t1);
      assert.deepEqual(await itemOf(h.item), { state: 'STILL_OPEN', reason_code: 'ESTABLISHMENT_EVIDENCE_OF_A_TOPIC', n: 0 });
      // With a revision before the refused establishment: the revision goes too.
      const y = await unit(u, s);
      await result(u, y, t1);
      const h2 = await claimedItem(u, y, null);
      const z = await unit(u, s);
      await result(u, z, t1);
      const mid = await counts(u);
      assert.deepEqual(await decide(u, h2, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_REFINED', revisions: [detach(y, t1, 'BOTH_REFINED')], establish: [founding(z)] }),
        { outcome: 'STILL_OPEN', reason_code: 'ESTABLISHMENT_EVIDENCE_OF_A_TOPIC' });
      assert.deepEqual(await counts(u), mid, 'the decision\'s own revision is rolled back with the refused establishment');
      assert.equal(await topicOf(y.id), t1);
      for (const bad of [
        { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED', revisions: [], establish: [{ ...founding(x), extra: 1 }] },
        { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED', revisions: [], establish: [] },
        { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED', revisions: [], establish: [1, 2, 3, 4, 5].map(() => founding(x)) },
        { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_STANDS', revisions: [], establish: [founding(x)] },
        { verdict: 'STILL_OPEN', reasonCode: 'STILL_OPEN', revisions: [], establish: [founding(x)] },
      ]) {
        const e = await errorOf(() => decide(u, h, bad));
        assert.equal(e?.code, '22023', 'refused as a request');
      }
    });
  });

  report.print();
  report.assertAllPassed();
}

main().then(() => a.end(), async (error) => { console.error(error); await a.end().catch(() => undefined); process.exit(1); });
