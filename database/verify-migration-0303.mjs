// Real-PostgreSQL verifier for migration 0303 (ISR-01 ARC 2 / Stage 6A, WP6A.0): a requested change is carried out once, tied to its own
// request, and reported as it stands. Synthetic data only.
//   C0  catalogue: default-deny, cascading, service role only
//   A1  yes or no counts from any message after the one that proposed the change; the same message, and moving on unasked, do not
//   A2  a separation whose units are not clear is still asked, not lost
//   S1  the state of each change: WAITING, DONE, NOT_DONE; an earlier success is never the answer to a newer request
//   S2  the same request read again is one change; one interrupted after it was opened is not done; a name settles in its transaction
//   S3  another person's words or topics open nothing; withheld or deleted words are not repeated; earlier unread messages are named
//   E1  a corrected fact that was over stays over, with its date; holdsAgain brings it back; one that replaces a fact still going on is not over
//   R1  the reply is told what the reading of this conversation corrected
//   D2  no fixed number of topic changes: a fourth and a fifth act of one conversation apply
//   D3  what already stands as the person asked is not refused: a matter of its own is their decision; the rest of a request is carried out
//   N1  NEGATIVE CONTROL: a success claimed without its act is not DONE
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, continuity, count, erase, exchange, fact, newSession, one, q, replica, rows, section, server, statusOf, turn, unifiedPerson } from './unified-verifier-support.mjs';

/** One message of the person's (or ANDEEL's) with its one unit; each a second after the one before. */
let tick = 0;
async function said(u, s, content, role = 'USER') {
  tick += 1;
  const [t, batch, id] = [randomUUID(), randomUUID(), randomUUID()];
  const sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp) + 1;
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at, created_at)
           VALUES ($1, $2, $3, $4, 'COMPLETED', $5, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp(), clock_timestamp() - interval '4 minutes' + make_interval(secs => $6))`, [t, s, u, role, content, tick]);
  await replica(async () => {
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, t, Buffer.from(t)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, $7, $8, sha256(convert_to($8, 'UTF8')), $9)`, [id, u, s, t, batch, role, [...content].length, content, sp]);
    await q('INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3) ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp', [s, u, sp]);
  });
  return { id, turn: t, sp, s };
}
async function topic(u, unit, name) {
  const [id, focus] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [focus, u, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, unit.s, unit.id, unit.sp]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, name]);
  });
  return id;
}
/** The unit analysed: on the topic (through its strand) or, with none, on no topic. */
const attributed = async (w, unit, thread) => replica(async () => {
  const focus = thread === null ? null : (await one('SELECT grounding_emerging_focus_id AS f FROM public.conversation_threads WHERE id = $1', [thread])).f;
  await q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
           SELECT u.id, u.commit_batch_id, u.user_id, u.session_id, u.session_position, $2, $3, $4, '{}', 2 FROM public.conversation_units u WHERE u.id = $1`, [unit.id, thread === null ? 'NO_THREAD_ACTION' : 'ATTEND_EXISTING', focus, thread]);
  await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position, same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
           SELECT u.id, 0, u.user_id, u.session_id, u.session_position, 1, left(u.committed_text, 3), 1, 0, 3, 'RESOLVED', gen_random_uuid() FROM public.conversation_units u WHERE u.id = $1`, [unit.id]);
});
const topicOf = async (unit) => (await one('SELECT thread_id AS t FROM cognition_private.projected_unit_results_v1(NULL, NULL) WHERE cu_id = $1', [unit]))?.t ?? null;
async function world(names = ['الشغل', 'المكتب', 'السفر']) {
  const u = await unifiedPerson(); const s = await newSession(u); const topics = [];
  for (const name of names) topics.push(await topic(u, await said(u, s, `كلام عن ${name}`), name));
  return { u, s, topics };
}
const openChange = async (u, s, unit, kind, threadIds, { id = randomUUID(), alias = null } = {}) =>
  ({ id, answer: (await server('SELECT public.server_open_topic_change_v1($1, $2, $3) AS r', [u, JSON.stringify({ id, sessionId: s, sourceCuId: unit.id, kind, threadIds }), alias]))[0].r });
const act = async (u, body, extra = {}) => {
  const threads = [body.threadId, body.intoThreadId, body.fromThreadId, body.toThreadId].filter(Boolean);
  const basis = Object.fromEntries((await server('SELECT * FROM public.server_read_understanding_heads_v1($1, $2::uuid[])', [u, threads])).map((r) => [r.thread_id, r.head_revision_id]));
  return (await server('SELECT * FROM public.server_record_understanding_act_v1($1, $2)', [u, JSON.stringify({ author: 'PERSON', reasonCode: 'PERSON_NATURAL_CORRECTION', basis, ...body, ...extra })]))[0];
};
const propose = async (w, unit, id = randomUUID(), body = { kind: 'MERGE', threadId: w.topics[0], intoThreadId: w.topics[1] }, kind = 'SAME_AS') => { const [r] = await server('SELECT * FROM public.server_propose_pending_correction_v1($1, $2)',
  [w.u, JSON.stringify({ pendingId: id, sessionId: w.s, sourceCuId: unit.id, correctionKind: kind, certainty: 'TENTATIVE', act: body })]); assert.equal(r.outcome, 'PROPOSED', r.reason_code); return id; };
const resolve = async (u, id, resolution, unit) => (await server('SELECT * FROM public.server_resolve_pending_correction_v1($1, $2, $3, $4, NULL)', [u, id, resolution, unit.id]))[0].outcome;
const changes = async (w) => (await continuity(w.u, w.s)).changes ?? [];
const memory = (id) => one('SELECT m.status, m.content, p.temporal, p.ended_at AS ended FROM public.memories m LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id WHERE m.id = $1', [id]);
const change = async (u, t, corrected = [], ended = []) => (await server('SELECT public.server_apply_read_updates_v1($1, $2, $3::jsonb) AS r',
  [u, t, JSON.stringify({ corrected: corrected.map((c) => ({ temporal: 'CURRENT', terms: ['بنك'], alsoIds: [], ...c })), ended })]))[0].r;
/** A message read and recorded, ready to change what is stored. */
async function message(u, s) {
  const t = await exchange(u, s);
  await server('SELECT public.server_read_begin_v1($1, $2::uuid[])', [u, [t]]);
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
    safety_disposition, state, current_stage, attempt_count) VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2, $3, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_UNIFIED', 1)`, [u, s, t]);
  return t;
}

async function notDoneWithoutItsAct() {
  const w = await world(); const m = await said(w.u, w.s, 'خليهم موضوع واحد');
  await openChange(w.u, w.s, m, 'SAME_AS', w.topics.slice(0, 2));
  assert.deepEqual((await changes(w)).map((c) => c.state), ['NOT_DONE']);
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.deepEqual(await one("SELECT relrowsecurity AS rls, pg_get_userbyid(relowner) AS o FROM pg_class WHERE oid = 'cognition_private.topic_changes_asked'::regclass"), { rls: true, o: 'postgres' });
    assert.equal(await count("SELECT count(*) FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.topic_changes_asked'"), 1);
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count(`SELECT count(*) FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_table_privilege(r.rolname, 'cognition_private.topic_changes_asked', 'SELECT')`), 0);
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.proname = 'server_open_topic_change_v1' AND has_function_privilege('service_role', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')`), 1);
  });
  await section(report, 'A1 an answer given before the question', async () => {
    const w = await world(); const m = await said(w.u, w.s, 'يمكن الاتنين واحد');
    const id = await propose(w, m);
    assert.equal(await resolve(w.u, id, 'CONFIRM', m), 'NOT_ASKED', 'the message that proposed it is not its answer');
    const yes = await said(w.u, w.s, 'أيوه هما واحد');
    assert.equal(await resolve(w.u, id, 'IGNORE', yes), 'NOT_ASKED', 'moving on needs a question');
    assert.equal(await resolve(w.u, id, 'CONFIRM', yes), 'CONFIRMED');
    assert.equal(await resolve(w.u, id, 'CONFIRM', yes), 'ALREADY_RESOLVED');
    const [r] = await server('SELECT * FROM public.server_mark_pending_correction_asked_v1($1, $2, $3)', [w.u, id, yes.turn]);
    assert.equal(r.outcome, 'EXPIRED', 'a settled one is not asked about');
    const no = await world(); const n = await said(no.u, no.s, 'يمكن الاتنين واحد'); const other = await propose(no, n);
    assert.equal(await resolve(no.u, other, 'DECLINE', await said(no.u, no.s, 'لا خلاص سيبهم')), 'DECLINED');
  });
  await section(report, 'A2 an unclear separation still gets its question', async () => {
    const w = await world(); const m = await said(w.u, w.s, 'فيه حاجتين هنا');
    const id = await propose(w, m, randomUUID(), { kind: 'SPLIT', fromThreadId: w.topics[0] }, 'SEPARATE');
    assert.equal(await resolve(w.u, id, 'CONFIRM', await said(w.u, w.s, 'أيوه')), 'NOT_ASKED');
    assert.equal((await one('SELECT state FROM cognition_private.pending_corrections WHERE id = $1', [id])).state, 'PENDING');
  });
  await section(report, 'S1 each change has its own state', async () => {
    const w = await world(['أ', 'ب', 'ج', 'د']);
    assert.equal((await continuity(w.u, w.s)).changes, undefined, 'nothing asked, nothing said');
    const m1 = await said(w.u, w.s, 'أ وب واحد');
    const first = await openChange(w.u, w.s, m1, 'SAME_AS', [w.topics[0], w.topics[1]]);
    assert.equal(first.answer, 'OPENED');
    assert.equal((await act(w.u, { actId: first.id, kind: 'MERGE', threadId: w.topics[0], intoThreadId: w.topics[1], sessionId: w.s, sourceCuId: m1.id })).outcome, 'APPLIED');
    const m2 = await said(w.u, w.s, 'وج ود برضه');
    const second = await openChange(w.u, w.s, m2, 'SAME_AS', [w.topics[2], w.topics[3]]);
    assert.deepEqual(await changes(w), [{ kind: 'SAME_AS', state: 'DONE', topics: ['أ', 'ب'], asked: 'أ وب واحد' }, { kind: 'SAME_AS', state: 'NOT_DONE', topics: ['ج', 'د'], asked: 'وج ود برضه' }]);
    await propose({ ...w, topics: [w.topics[2], w.topics[3]] }, m2, second.id);
    assert.deepEqual((await changes(w)).map((c) => c.state), ['DONE', 'WAITING']);
    assert.equal(await resolve(w.u, second.id, 'CONFIRM', await said(w.u, w.s, 'أيوه')), 'CONFIRMED');
    assert.deepEqual((await changes(w)).map((c) => c.state), ['DONE', 'DONE'], 'the act of a confirmation carries the same id');
  });
  await section(report, 'S2 one request, one change; an interrupted one is not done; a name settles at once', async () => {
    await notDoneWithoutItsAct();
    const w = await world(); const m = await said(w.u, w.s, 'سمّي الشغل: الدوام');
    const x = await openChange(w.u, w.s, m, 'CALL_IT', [w.topics[0]], { alias: 'الدوام' });
    assert.equal(x.answer, 'APPLIED');
    assert.equal((await openChange(w.u, w.s, m, 'CALL_IT', [w.topics[0]], { id: x.id, alias: 'الدوام' })).answer, 'ALREADY_OPEN');
    assert.deepEqual(await changes(w), [{ kind: 'CALL_IT', state: 'DONE', topics: ['الدوام'], asked: 'سمّي الشغل: الدوام' }]);
    const out = await said(w.u, w.s, 'المكتب مش موضوع');
    const r = await openChange(w.u, w.s, out, 'NOT_A_TOPIC', [w.topics[1]]);
    for (let k = 0; k < 2; k += 1) assert.equal((await act(w.u, { actId: r.id, kind: 'RETIRE', threadId: w.topics[1], moves: [], sessionId: w.s, sourceCuId: out.id })).outcome, 'APPLIED', 'read twice, carried out once');
    assert.equal(await count('SELECT count(DISTINCT act_id) FROM cognition_private.understanding_act_revisions WHERE user_id = $1', [w.u]), 1);
    assert.equal(await count('SELECT count(*) FROM public.conversation_units WHERE source_turn_id = $1', [out.turn]), 1, 'the conversation keeps its words');
  });
  await section(report, 'S3 only their own, and never forgotten words', async () => {
    const [w, o] = [await world(), await world()]; const m = await said(w.u, w.s, 'دول واحد');
    assert.equal((await openChange(w.u, w.s, m, 'SAME_AS', [w.topics[0], o.topics[0]])).answer, 'NOT_FOUND');
    assert.equal((await openChange(o.u, w.s, m, 'NOT_A_TOPIC', [o.topics[0]])).answer, 'NOT_FOUND');
    const x = await openChange(w.u, w.s, m, 'SAME_AS', w.topics.slice(0, 2));
    assert.equal((await openChange(o.u, o.s, await said(o.u, o.s, 'ده'), 'NOT_A_TOPIC', [o.topics[0]], { id: x.id })).answer, 'NOT_FOUND', 'another person\'s change');
    assert.equal((await continuity(o.u, o.s)).changes, undefined);
    assert.equal((await changes(w)).length, 1);
    await rows('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [w.u, randomUUID(), 'THREAD', w.topics[0]]);
    assert.deepEqual(await changes(w), [], 'a deleted topic is not spoken of');
    const u = await unifiedPerson(); const s = await newSession(u); await turn(u, s, { content: 'رسالة لسه ما اتقرتش' }); await turn(u, s, { content: 'الرسالة الحالية' });
    assert.deepEqual((await continuity(u, s)).notWorkedThrough, ['رسالة لسه ما اتقرتش']);
  });
  await section(report, 'E1 what was over stays over', async () => {
    const u = await unifiedPerson(); const s = await newSession(u); const f = [fact(), fact(), fact(), fact()];
    await capture(u, s, await exchange(u, s), f);
    assert.equal(await change(u, await message(u, s), [], [f[0].id, f[1].id, f[2].id]), 'APPLIED');
    const before = await memory(f[0].id); assert.ok(before.ended);
    const shown = await server('SELECT item_id AS id, ended FROM public.server_read_interpretation_earlier_v1($1, $2, $3::uuid[])', [u, s, f.map((x) => x.id)]);
    assert.deepEqual(Object.fromEntries(shown.map((r) => [r.id, r.ended])), { [f[0].id]: true, [f[1].id]: true, [f[2].id]: true, [f[3].id]: false }, 'the reading sees which are over');
    const [n0, n1, n2] = [randomUUID(), randomUUID(), randomUUID()];
    assert.equal(await change(u, await message(u, s), [{ memoryId: f[0].id, newId: n0, statement: 'موافقة البنك كانت في مارس.' }, { memoryId: f[1].id, newId: n1, statement: 'رجع يشتغل في البنك.', holdsAgain: true },
      { memoryId: f[2].id, newId: n2, statement: 'الاتنين كانوا نفس الحاجة.', alsoIds: [f[3].id] }]), 'APPLIED');
    const kept = await memory(n0); assert.equal(kept.temporal, 'PAST'); assert.equal(String(kept.ended), String(before.ended), 'its own date'); assert.equal(await statusOf(f[0].id), 'SUPERSEDED');
    assert.deepEqual([(await memory(n1)).ended, (await memory(n1)).temporal], [null, 'CURRENT']);
    assert.equal((await memory(n2)).ended, null, 'one of the two was still going on');
  });
  await section(report, 'R1 the reply is told what the reading corrected', async () => {
    const u = await unifiedPerson(); const s = await newSession(u); const f = fact();
    await capture(u, s, await exchange(u, s), [f]);
    const t = await message(u, s); await change(u, t, [{ memoryId: f.id, newId: randomUUID(), statement: 'الحقيقة الصحيحة.' }]);
    assert.deepEqual((await continuity(u, s)).outcomes.filter((o) => o.outcome === 'CORRECTED'), [{ outcome: 'CORRECTED', what: 'الحقيقة الصحيحة.' }]);
  });
  await section(report, 'D2 no fixed number of topic changes', async () => {
    assert.equal(await count("SELECT count(*) FROM pg_proc p WHERE p.proname = 'server_record_understanding_act_v1' AND p.prosrc LIKE '%EPISODE_ACT_BOUND%'"), 0);
    const w = await world(['أ', 'ب', 'ج', 'د', 'هـ', 'و']);
    for (const t of w.topics.slice(0, 5)) assert.equal((await act(w.u, { actId: randomUUID(), kind: 'MERGE', threadId: t, intoThreadId: w.topics[5] })).outcome, 'APPLIED');
  });
  await section(report, 'D3 what already stands as the person asked', async () => {
    const w = await world(['تعب أمي', 'الخناقة', 'المحل']);
    const [care, fight, shop] = w.topics; const about = async (text, topic) => { const m = await said(w.u, w.s, text); await attributed(w, m, topic); return m; };
    const [c1, c2] = [await about('أمي تعبانة', care), await about('وسامح مش بيساعد', care)];
    // the message that says the matter is its own was read into its own topic already
    const own = await about('خناقتي مع سامح حاجة لوحدها', fight);
    const x = await openChange(w.u, w.s, own, 'SEPARATE', [care]);
    const split = { kind: 'SPLIT', fromThreadId: care, nameSource: 'PERSON', name: 'مشاكل الورث', sessionId: w.s, sourceCuId: own.id };
    const done = await act(w.u, { ...split, actId: x.id, subjects: [{ cuId: own.id }] });
    assert.equal(done.outcome, 'APPLIED', String(done.reason_code));
    assert.deepEqual((await changes(w)).map((c) => c.state), ['DONE']);
    assert.equal((await one("SELECT cognition_private.act_person_decided_v1(id) AS mine FROM cognition_private.understanding_revisions WHERE user_id = $1 AND revision_kind = 'SPLIT' AND thread_id = $2 AND related_thread_id = $3", [w.u, fight, care])).mine, true, 'their decision from now on');
    assert.equal(await topicOf(c1.id), care, 'nothing else moved');
    // one already apart, one not: the one that is not is carried out
    const y = await about('وده كمان', care); const z = await openChange(w.u, w.s, y, 'SEPARATE', [care]);
    const rest = await act(w.u, { ...split, actId: z.id, subjects: [{ cuId: own.id }, { cuId: c2.id }] }); assert.equal(rest.outcome, 'APPLIED', `the rest of it: ${rest.outcome} ${rest.reason_code}`);
    assert.ok(![care, fight].includes(await topicOf(c2.id)));
    // taken out of, or moved to, where it already is: said as it is, never as carried out
    const m = await said(w.u, w.s, 'أيوه افصلهم'); await attributed(w, m, null); const n = await openChange(w.u, w.s, m, 'NOT_PART_OF', []);
    const already = await act(w.u, { actId: n.id, kind: 'DETACH', subjects: [{ cuId: m.id }], sessionId: w.s, sourceCuId: m.id });
    assert.deepEqual([already.outcome, already.reason_code], ['REJECTED', 'ACT_ALREADY_SO']);
    const p = await about('ده بتاع المحل', shop); const o = await openChange(w.u, w.s, p, 'BELONGS_TO', [shop]);
    assert.equal((await act(w.u, { actId: o.id, kind: 'MOVE', toThreadId: shop, subjects: [{ cuId: p.id }], sessionId: w.s, sourceCuId: p.id })).reason_code, 'ACT_ALREADY_SO');
    assert.deepEqual((await changes(w)).map((c) => c.state), ['DONE', 'DONE', 'ALREADY', 'ALREADY']);
  });
  await section(report, 'N1 NEGATIVE CONTROL: a state that trusts the request instead of the act fails S2', async () => {
    const def = (await one("SELECT pg_get_functiondef(oid) AS d FROM pg_proc WHERE proname = 'topic_changes_v1'")).d;
    await q(def.replace("c.alias_outcome = 'APPLIED' OR", 'true OR'));
    try { await assert.rejects(notDoneWithoutItsAct(), /NOT_DONE/u); } finally { await q(def); }
  });
}

runVerifier('0303', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0303', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); assert.equal(await count('SELECT count(*) FROM cognition_private.topic_changes_asked'), 0); });
  assert.equal((await rows('SELECT 1')).length, 1);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
