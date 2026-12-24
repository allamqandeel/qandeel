// Real-PostgreSQL verifier for migration 0304 (ISR-01 ARC 2 / Stage 6A, WP6A.1): one path for everyone who agreed, and the disagreements
// of a call judged together. Synthetic data only.
//   C0  catalogue: service role only; the per-person setter is gone
//   P1  agreeing is the path: seven responsibilities active and learning begins; without agreement nothing is active and nothing is learned
//   P2  a hold survives a new agreement; the start of learning is the first one; what was said during a pause is never given to a reflection
//   P3  the previous passes are offered nothing of a person who agreed
//   G1  a call's disagreements wait until it ended and is read; a half that cannot be read does not hold them for ever
//   G2  one claim takes them all, no other worker gets any, and one reading holds every live reading, the later words and the topics
//   G3  each has its own decision; a decision of the same request does not make another stale, and is not new evidence for one left open
//   G4  one decision may rest on another's change; never on one that is not decided, of another call, or of another person
//   G5  what changed elsewhere after the reading still makes a decision stale, and it is offered again
//   G6  one that failed is asked again within its bound; one left open is offered again on new words, and never dropped
//   N1  NEGATIVE CONTROL: without the exclusion of G3 the second decision of one request is stale
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, call, control, count, erase, newSession, one, person, q, replica, rows, section, server, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';
import { ago, claim as reflect, only, read, record, said } from './reflection-verifier-support.mjs';

const ACTIVE = ['CONSOLIDATION', 'INTERPRETATION', 'PICTURE', 'READING_FORMATION', 'RECONCILIATION', 'RETRIEVAL', 'STEWARDSHIP'];
const modesOf = async (u, mode = 'ACTIVE') => (await rows('SELECT responsibility r FROM cognition_private.activation_modes WHERE user_id = $1 AND mode = $2 ORDER BY 1', [u, mode])).map((x) => x.r);
const TEXT = async () => (await one("SELECT version FROM cognition_private.consent_texts WHERE is_current AND purpose = 'COGNITIVE_ANALYSIS'")).version;
const grant = async (u) => (await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), await TEXT()]))[0].outcome;
const consent = async (u, act) => (await server(`SELECT outcome FROM public.server_${act}_cognitive_analysis_v1($1, $2)`, [u, randomUUID()]))[0].outcome;

const unitOf = async (t) => (await one('SELECT id, session_id s, session_position sp, source_turn_id turn FROM public.conversation_units WHERE source_turn_id = $1', [t]));
async function speak(u, s, content = 'كلام اصطناعي', role = 'USER') {
  const t = await turn(u, s, { content, role }); await read(u, s, t); const x = await unitOf(t);
  await replica(() => q('INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3) ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp', [s, u, x.sp]));
  return x;
}
async function topic(u, at, name = 'موضوع') {
  const [id, focus] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [focus, u, at.s, at.id, at.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, at.s, at.id, at.sp]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, name]);
    await q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
        emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence) VALUES ($1, gen_random_uuid(), $2, $3, $4, 'ATTEND_EXISTING', $5, $6, '{}', NULL)`, [at.id, u, at.s, at.sp, focus, id]);
  });
  return id;
}
const attribute = (u, x, thread) => replica(async () => q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
    emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
  SELECT $1, gen_random_uuid(), $2, $3, $4, 'ATTEND_EXISTING', t.grounding_emerging_focus_id, t.id, '{}', NULL FROM public.conversation_threads t WHERE t.id = $5`, [x.id, u, x.s, x.sp, thread]));
const endCall = (c, seconds) => replica(() => q(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', seat_lease_until = NULL, started_at = coalesce(started_at, created_at),
  ended_at = clock_timestamp() - make_interval(secs => $2) WHERE id = $1`, [c, seconds]));
const queued = (u, x, c, state) => replica(() => q(`INSERT INTO voice_private.call_analysis_queue (call_id, call_turn_index, half, user_id, session_id, turn_id, queue_state, next_attempt_at, settled_at)
  VALUES ($1, 1, 'USER', $2, $3, $4, $5::text, CASE WHEN $5::text = 'PARKED' THEN clock_timestamp() + interval '1 hour' END, CASE WHEN $5::text = 'COMPLETE' THEN clock_timestamp() END)`, [c, u, x.s, x.turn, state]));
let seq = 0;
/** What a call's live reading and its later one disagreed on, as 0271 records it. */
async function disagree(u, x, c, live, durable) {
  seq += 1;
  await replica(() => q(`INSERT INTO voice_private.call_attention_events (call_id, event_seq, user_id, session_id, track, op, subject_key, label, kind, confidence, thread_ref,
      anchor_clock_ms, evidence_clock_ms, eval_seq, produced_clock_ms) SELECT $1, $2, $3, $4, 'USER', 'SET', 'subject-1', 'المسموع لحظتها', 'TOPIC', 'HIGH', $5, 0, 1, $2, 2`, [c, seq, u, x.s, live]));
  const id = (await one(`INSERT INTO cognition_private.reconciliation_items (user_id, session_id, call_id, track, call_turn_index, turn_id, subject_key, live_event_seq, live_thread_ref,
      durable_thread_ids, basis_identity_version) VALUES ($1, $2, $3, 'USER', $4, $5, 'subject-1', $6, $7, $8, 0) RETURNING id`, [u, x.s, c, seq, x.turn, seq, live, [durable]])).id;
  await q("SELECT cognition_private.enqueue_consolidation_work_v1($1, $2, 'RECONCILIATION', $3, 'DISAGREEMENT', '{}', NULL, NULL, 'ACTIVE', (SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1))", [u, x.s, id]);
  return id;
}
/** A person with a call: two topics and `n` messages placed in the first though heard as the second. */
async function disputed(n = 2, { ended = 60 } = {}) {
  await q("UPDATE cognition_private.consolidation_work SET state = 'DISCARDED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp() WHERE state IN ('PENDING', 'CLAIMED')");
  const u = await unifiedPerson(); const s = await newSession(u); const c = await call(u, s);
  const home = await topic(u, await speak(u, s), 'البيت'); const work = await topic(u, await speak(u, s), 'الشغل');
  const said = []; const items = [];
  for (let k = 0; k < n; k += 1) { const x = await speak(u, s, `كلام ${k}`); await attribute(u, x, home); said.push(x); items.push(await disagree(u, x, c, work, home)); }
  if (ended !== null) await endCall(c, ended);
  return { u, s, c, home, work, said, items };
}
const claim = async (token = randomUUID()) => { const r = (await server('SELECT public.server_claim_call_reconciliations_v1($1) AS r', [token]))[0].r; return r === null ? null : { ...r, token }; };
const world = async (h) => (await server('SELECT public.server_read_call_reconciliations_v1($1, $2) AS r', [h.userId, h.token]))[0].r;
const decide = async (h, item, decision) => { const r = (await server('SELECT outcome, reason_code FROM public.server_decide_reconciliation_v1($1, $2, $3, $4::jsonb)', [h.userId, item, h.token, JSON.stringify(decision)]))[0]; return [r.outcome, r.reason_code]; };
const settle = async (h, outcomes) => (await server('SELECT public.server_settle_call_reconciliations_v1($1, $2, $3::jsonb) AS r', [h.userId, h.token, JSON.stringify(outcomes)]))[0].r;
const settleAll = (h, outcome = 'DONE', what = 'NOT_YET_CLEAR') => settle(h, h.items.map((i) => ({ workId: i.workId, outcome, cognitiveOutcome: outcome === 'DONE' ? what : null })));
const stateOf = async (id) => { const r = await one('SELECT state, reason_code FROM cognition_private.reconciliation_items WHERE id = $1', [id]); return [r.state, r.reason_code]; };
const headOf = async (t) => (await one('SELECT cognition_private.revision_head_v1($1) h', [t])).h;
/** The worker's own write: this unit belongs to that topic. */
async function moved(x, to) {
  const itemId = randomUUID(); const provenance = { promptVersion: 'isr-01-consolidation-v7', model: 'probe', reasoningEffort: 'low' };
  return { item: { itemId, responsibility: 'RECONCILIATION', itemClass: 'KNOWLEDGE', itemKind: 'UNIT_ATTRIBUTION', subjectId: to, sessionId: x.s, sourceCuId: x.id, promptVersion: provenance.promptVersion, references: [{ cuId: x.id, owner: 'STATED' }] },
    statement: null, revision: { revisionId: randomUUID(), kind: 'REATTRIBUTION', author: 'RECONCILIATION', reasonCode: 'LIVE_ADOPTED', threadId: to, subjectCuId: x.id, basisRevisionId: await headOf(to), evidenceItemId: itemId, sessionId: x.s, sourceCuId: x.id, ...provenance } };
}
const adopt = async (x, to) => ({ verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED', revisions: [await moved(x, to)] });
const OPEN = { verdict: 'STILL_OPEN', reasonCode: 'STILL_OPEN', revisions: [] };
const topicOf = async (x) => (await one('SELECT thread_id t FROM cognition_private.projected_unit_results_v1(NULL, NULL) WHERE cu_id = $1', [x.id])).t;

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.proname IN ('server_claim_call_reconciliations_v1', 'server_read_call_reconciliations_v1', 'server_settle_call_reconciliations_v1')
      AND p.prosecdef AND has_function_privilege('service_role', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')`), 3);
    assert.equal(await count("SELECT count(*) FROM pg_proc WHERE proname = 'server_set_unified_v1'"), 0);
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.proname IN ('start_learning_v1', 'start_learning_at_consent_v1', 'call_read_v1') AND has_function_privilege('service_role', p.oid, 'EXECUTE')`), 0);
  });
  await section(report, 'P1 agreeing is the path', async () => {
    const u = await unifiedPerson();
    assert.deepEqual([await modesOf(u), (await server('SELECT public.server_unified_v1($1) AS r', [u]))[0].r], [ACTIVE, true]);
    assert.equal(await count("SELECT count(*) FROM cognition_private.activation_mode_events WHERE user_id = $1 AND actor = 'CONSENT'", [u]), ACTIVE.length);
    const s = await newSession(u); await only(u); await said(u, s, 'كلام', 600);
    assert.equal((await reflect())?.userId, u, 'and what they say is learned');
    const stranger = randomUUID(); await q('INSERT INTO auth.users(id) VALUES ($1)', [stranger]);
    try {
      const other = await newSession(stranger); const t = await turn(stranger, other, { at: ago(700) }); await read(stranger, other, t); await record(stranger, other, t);
      assert.deepEqual([await modesOf(stranger), (await server('SELECT public.server_unified_v1($1) AS r', [stranger]))[0].r, await reflect({ quiet: 1000 })], [[], false, null]);
    } finally { await replica(async () => { for (const x of ['public.conversation_units', 'public.conversation_unit_commit_batches', 'public.post_response_intelligence_executions', 'public.conversation_turns', 'public.conversation_sessions']) await q(`DELETE FROM ${x} WHERE user_id = $1`, [stranger]); await q('DELETE FROM public.users WHERE id = $1', [stranger]); await q('DELETE FROM auth.users WHERE id = $1', [stranger]); }); }
  });
  await section(report, 'P2 a hold, a pause and a second agreement', async () => {
    const u = await unifiedPerson();
    await q("SELECT cognition_private.operator_set_activation_mode_v1($1, 'STEWARDSHIP', 'HELD', 'VERIFY_0304')", [u]);
    const since = async () => (await one('SELECT since::text FROM cognition_private.unified_people WHERE user_id = $1', [u])).since;
    const first = await since();
    await withdraw(u); assert.equal(await grant(u), 'GRANTED');
    assert.deepEqual([await modesOf(u, 'HELD'), (await modesOf(u)).length, await since()], [['STEWARDSHIP'], 6, first]);
    const s = await newSession(u); await only(u);
    assert.equal(await consent(u, 'pause'), 'PAUSED');
    const hidden = await said(u, s, 'كلام وقت الإيقاف', 600);
    assert.equal((await consent(u, 'resume')).startsWith('RESUMED') || (await grant(u)) === 'GRANTED', true);
    const shown = await said(u, s, 'كلام بعده', 500);
    const c = await reflect();
    assert.deepEqual([...new Set(c.units.map((x) => x.turnId))].includes(hidden), false);
    assert.equal(c.units.some((x) => x.turnId === shown), true);
  });
  await section(report, 'P3 the previous passes', async () => {
    const u = await unifiedPerson(); const s = await newSession(u);
    await q(`INSERT INTO cognition_private.consolidation_work (user_id, session_id, scope_kind, scope_id, trigger, consent_epoch, mode_at_enqueue)
      SELECT $1, $2, 'EPISODE', gen_random_uuid(), 'EPISODE_BOUNDARY', epoch, 'ACTIVE' FROM cognition_private.consent_heads WHERE user_id = $1`, [u, s]);
    assert.equal((await server('SELECT * FROM public.server_claim_consolidation_work_v1(gen_random_uuid())')).filter((r) => r.user_id === u).length, 0);
    assert.equal(await claim(), null);
  });
  await section(report, 'G1 not before the call is read', async () => {
    const d = await disputed(1, { ended: null });
    assert.equal(await claim(), null, 'the call goes on');
    await endCall(d.c, 60); await queued(d.u, d.said[0], d.c, 'PARKED');
    assert.equal(await claim(), null, 'something of it is still to be read');
    await endCall(d.c, 1900);
    assert.equal((await claim())?.items.length, 1, 'but not for ever');
  });
  await section(report, 'G2 all of a call at once', async () => {
    const elsewhere = await disputed(0); const d = await disputed(3); const later = await speak(d.u, d.s, 'وبعدين قال');
    const h = await claim();
    assert.deepEqual([h.callId, h.items.map((i) => i.itemId)], [d.c, d.items]);
    assert.equal(await claim(), null);
    const w = await world(h);
    assert.deepEqual(w.items.map((i) => [i.itemId, i.turnId, i.live.label, i.live.threadRef]), d.items.map((id, k) => [id, d.said[k].turn, 'المسموع لحظتها', d.work]));
    const units = w.units.map((x) => x.cuId);
    assert.equal([...d.said, later].every((x) => units.includes(x.id)), true);
    assert.deepEqual([w.others.map((t) => t.threadId).sort(), w.others.some((t) => t.threadId === elsewhere.home)], [[d.home, d.work].sort(), false]);
    assert.equal((await server('SELECT public.server_read_call_reconciliations_v1($1, $2) AS r', [d.u, randomUUID()]))[0].r, null, 'only its holder reads it');
  });
  await section(report, 'G3 each its own decision, none stale because of another', async () => {
    const d = await disputed(3); const h = await claim(); await world(h);
    assert.deepEqual(await decide(h, d.items[0], await adopt(d.said[0], d.work)), ['APPLIED', 'LIVE_ADOPTED']);
    assert.deepEqual(await decide(h, d.items[1], await adopt(d.said[1], d.work)), ['APPLIED', 'LIVE_ADOPTED']);
    assert.deepEqual(await decide(h, d.items[2], OPEN), ['NO_CHANGE', 'STILL_OPEN']);
    assert.deepEqual([await topicOf(d.said[0]), await topicOf(d.said[1]), await topicOf(d.said[2])], [d.work, d.work, d.home]);
    assert.deepEqual(new Set(Object.values(await settleAll(h))), new Set(['DONE']));
    assert.deepEqual([await stateOf(d.items[2]), await claim()], [['STILL_OPEN', 'STILL_OPEN'], null], 'its own request brought nothing new to it');
    await speak(d.u, d.s, 'كلام جديد');
    await q("SELECT cognition_private.reconsider_reconciliation_v1($1, $2, '{}', false)", [d.u, d.s]);
    assert.deepEqual((await claim())?.items.map((i) => i.itemId), [d.items[2]], 'new words do');
  });
  await section(report, 'N1 NEGATIVE CONTROL', async () => {
    const d = await disputed(2);
    await control(async () => {
      const body = (await one("SELECT pg_get_functiondef('public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'::regprocedure) d")).d;
      const weak = body.replaceAll('AND NOT n.id = ANY (v_together)', ''); assert.notEqual(weak, body); await q(weak);
      await replica0(() => q('INSERT INTO public.conversation_world_thread_identity_clocks (user_id, current_version) VALUES ($1, 1) ON CONFLICT (user_id) DO UPDATE SET current_version = 1', [d.u]));
      const h = await claim(); await world(h);
      await decide(h, d.items[0], await adopt(d.said[0], d.work));
      await replica0(() => q('UPDATE public.conversation_world_thread_identity_clocks SET current_version = current_version + 1 WHERE user_id = $1', [d.u]));
      assert.deepEqual(await decide(h, d.items[1], await adopt(d.said[1], d.work)), ['STALE', 'STALE']);
    });
  });
  await section(report, 'G4 one change for several disagreements', async () => {
    const d = await disputed(3); const other = await disputed(0); const h = await (async () => { await q("UPDATE cognition_private.consolidation_work SET state = 'PENDING', settled_at = NULL WHERE scope_id = ANY ($1)", [d.items]); return claim(); })();
    await world(h);
    const withOf = (id) => ({ verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_ADOPTED', revisions: [], settledWith: id });
    await decide(h, d.items[0], await adopt(d.said[0], d.work));
    assert.deepEqual(await decide(h, d.items[1], withOf(d.items[0])), ['APPLIED', 'LIVE_ADOPTED']);
    assert.deepEqual(await one('SELECT a.revision_ids = b.revision_ids AS same FROM cognition_private.reconciliation_items a, cognition_private.reconciliation_items b WHERE a.id = $1 AND b.id = $2', [d.items[0], d.items[1]]), { same: true });
    for (const wrong of [d.items[2], randomUUID(), other.u]) assert.deepEqual(await decide(h, d.items[2], withOf(wrong)), ['STILL_OPEN', 'SETTLED_WITH_NOT_DECIDED']);
    await assert.rejects(decide(h, d.items[2], { ...OPEN, settledWith: d.items[0] }), /COGNITION_REQUEST_INVALID/u);
    await assert.rejects(decide(h, d.items[2], { ...await adopt(d.said[2], d.work), settledWith: d.items[0] }), /COGNITION_REQUEST_INVALID/u);
  });
  await section(report, 'G5 what is newer than the reading stands', async () => {
    const d = await disputed(1); const h = await claim(); await world(h);
    const newer = await adopt(d.said[0], d.work); newer.revisions[0].revision.author = 'CONSOLIDATION'; newer.revisions[0].item.responsibility = 'CONSOLIDATION';
    const { item, revision } = newer.revisions[0];
    assert.equal((await server('SELECT outcome FROM public.server_record_grounded_revision_v1($1, $2, $3, $4)', [d.u, JSON.stringify(item), null, JSON.stringify(revision)]))[0].outcome, 'APPLIED');
    assert.deepEqual(await decide(h, d.items[0], await adopt(d.said[0], d.home)), ['STALE', 'STALE']);
    await settleAll(h);
    const again = await stateOf(d.items[0]);
    assert.equal(['OPEN', 'SUPERSEDED'].includes(again[0]), true, `offered again, or no longer a disagreement (${again})`);
  });
  await section(report, 'G6 never dropped', async () => {
    const d = await disputed(2); let h = await claim(); await world(h);
    assert.deepEqual(new Set(Object.values(await settleAll(h, 'FAILED'))), new Set(['FAILED']));
    h = await claim(); assert.equal(h.items.length, 2, 'asked again');
    await settleAll(h, 'RETRY'); h = await claim(); assert.equal(h.items.length, 2, 'no capacity is no attempt');
    await settleAll(h, 'FAILED'); h = await claim(); await settleAll(h, 'FAILED');
    assert.equal(await claim(), null);
    assert.equal(await count("SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND responsibility = 'RECONCILIATION' AND outcome = 'FAILED_OWED'", [d.u]), 2, 'and what could not be judged says so');
  });
  await section(report, 'Z1 the account erasure leaves nothing', async () => {
    await erase();
    assert.equal(await count('SELECT (SELECT count(*) FROM cognition_private.reconciliation_items) + (SELECT count(*) FROM cognition_private.unified_people)'), 0);
  });
}
/** Inside a scenario that is rolled back. */
const replica0 = async (work) => { await q("SET LOCAL session_replication_role = 'replica'"); try { await work(); } finally { await q("SET LOCAL session_replication_role = 'origin'"); } };

runVerifier('0304', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0304', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
