// Real-PostgreSQL verifier for migration 0321 (Protection & Memory Control Completion, part 6: a stored fact corrected on the Understanding screen). Synthetic data only; no provider.
//   C0  catalogue: default-deny; the conversation and the screen run one correction
//   F1  the facts that are shown: the person's own and kept, held ones as well, nothing they asked to forget
//   D1  corrected: the new words are what is used, the old are not; the same tap twice is one correction
//   D2  nothing is done to what is not there any more, not theirs, or already so
//   D3  corrected to a fact that is already kept: one fact
//   D4  a held fact, and after a withdrawal: the person may still correct
//   M1  an older message, read later, does not bring the old words back; a newer one may
//   E1  the first conversation is deleted: what was said on the screen stays, the old words are gone
//   E2  the fact itself is forgotten: every version of it goes
//   E3  a correction made in the deleted conversation goes with it, as before
//   E4  deleted conversation, then forgotten; and a correction of a correction
//   N1-N4  NEGATIVE CONTROLS
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, commandOf, control, count, erase, exchange, fact, finalize, newSession, one, open, q, reading, replyKnowledge, rows, section, server, statusOf, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';

const CORRECT = 'public.server_correct_memory_v1(uuid,uuid,uuid,uuid,text,text,double precision,double precision,timestamptz)';
const correct = async (u, memory, content, { command = randomUUID(), id = randomUUID() } = {}) => ({ command, id,
  said: (await server("SELECT public.server_correct_memory_v1($1, $2, $3, $4, 'PERSONAL_FACT', $5, 0.98, 0.6, NULL) AS r", [u, command, memory, id, content]))[0].r });
const facts = async (u) => (await server('SELECT memory_id AS id, content FROM public.server_owner_facts_v1($1)', [u]));
const shown = async (u) => (await facts(u)).map((f) => f.id).sort();
const words = () => fact().content;
const refused = (work, code) => assert.rejects(work, (e) => { assert.equal(e.code, code); return true; });
const removeConversation = async (u, s) => assert.equal((await server("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, 'SESSION', $3)", [u, randomUUID(), s]))[0].outcome, 'DELETED');
/** The erasure worker, to the end of everything it owes this person. */
async function worker(u) {
  for (let n = 0; n < 40; n += 1) {
    const due = await rows("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND state IN ('PENDING', 'EXPANDED') ORDER BY requested_at", [u]);
    if (due.length === 0) break;
    for (const { id } of due) await q('SELECT * FROM cognition_private.erase_run_v1($1, 64)', [id]);
  }
  assert.deepEqual((await rows('SELECT DISTINCT state FROM cognition_private.erasure_runs WHERE user_id = $1', [u])).map((r) => r.state), ['ERASED'], 'every erasure is done');
}
const there = async (id) => (await count('SELECT count(*) FROM public.memories WHERE id = $1', [id])) === 1;
const given = async (u, id, text) => (await replyKnowledge(u, [id])).includes(text);
/** One fact, said in one conversation. */
async function world() {
  const u = await unifiedPerson(); const s = await newSession(u); const f = fact();
  await capture(u, s, await exchange(u, s, 'كلام عن الحقيقة'), [f]);
  return { u, s, f };
}
async function forget(u, id) {
  const s = await newSession(u); const asked = await exchange(u, s, 'انسى دي');
  assert.equal(await open(u, asked, 'FORGET', 'انسى دي', [id]), 'OPENED');
  assert.equal((await finalize(u, s, await turn(u, s, { content: 'اه', status: 'GENERATING' }), { outcome: 'FORGOTTEN', target: id, answers: (await commandOf(asked)).id }))[0].outcome, 'FORGOTTEN');
}
/** The same correction, said and confirmed in a conversation. */
async function correctInConversation(u, s, id, content) {
  const asked = await exchange(u, s, 'لا، صححها'); assert.equal(await open(u, asked, 'CORRECT', 'لا، صححها', [id], content), 'OPENED');
  const made = { id: randomUUID(), content };
  assert.equal((await finalize(u, s, await turn(u, s, { content: 'اه', status: 'GENERATING' }), { kind: 'CORRECT', outcome: 'CORRECTED', target: id, answers: (await commandOf(asked)).id, made }))[0].outcome, 'CORRECTED');
  return made;
}
const stub = async (signature, from, to) => {
  const { d } = await one("SELECT replace(pg_get_functiondef($1::regprocedure), E'\\r', '') AS d", [signature]);
  assert.equal(d.split(from).length, 2, 'the control edits one place');
  const weakened = d.replace(from, () => to); assert.notEqual(weakened, d); await q(weakened);
};
/** A fact, and what was understood from it: when the fact changes, that waits for a review. */
async function rests(u, on) {
  const s = await newSession(u); const d = fact(); const t = await exchange(u, s, 'كلام مبني على اللي فات'); await capture(u, s, t, [d]);
  await q('DELETE FROM cognition_private.memory_evidence_sources WHERE memory_id = $1', [d.id]);
  await q('INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_memory_id) VALUES ($1, $2, $3)', [d.id, u, on]);
  return d;
}
const waiting = async (u) => (await rows('SELECT x FROM cognition_private.memories_pending_review_v1($1) x', [u])).map((r) => r.x);

async function scenarios(report) {
  await section(report, 'C0 catalogue: default-deny; one correction', async () => {
    const f = await rows(`SELECT p.proname AS name, p.prosecdef AS definer, pg_get_userbyid(p.proowner) AS owner, ARRAY(SELECT r FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) r WHERE has_function_privilege(r, p.oid, 'EXECUTE')) AS may
      FROM pg_proc p WHERE p.proname IN ('correct_memory_v1', 'owner_facts_hidden_v1', 'said_on_screen_v1', 'memory_chains_beside_v1', 'server_correct_memory_v1', 'server_owner_facts_v1') ORDER BY 1`);
    assert.deepEqual(f, [{ name: 'correct_memory_v1', definer: false, owner: 'postgres', may: [] }, { name: 'memory_chains_beside_v1', definer: false, owner: 'postgres', may: [] },
      { name: 'owner_facts_hidden_v1', definer: false, owner: 'postgres', may: [] }, { name: 'said_on_screen_v1', definer: false, owner: 'postgres', may: [] }, { name: 'server_correct_memory_v1', definer: true, owner: 'postgres', may: ['service_role'] },
      { name: 'server_owner_facts_v1', definer: true, owner: 'postgres', may: ['service_role'] }]);
    const run = await rows("SELECT proname AS n FROM pg_proc WHERE prosrc ~ 'cognition_private\\.correct_memory_v1' ORDER BY 1");
    assert.deepEqual(run.map((r) => r.n), ['server_correct_memory_v1', 'server_finalize_memory_control_turn_core_v2']);
    const u = await unifiedPerson(); const s = await newSession(u); const t = await exchange(u, s);
    for (const [kind, outcome, session, source] of [['FORGET', 'TARGET_NOT_FOUND', null, null], ['REMEMBER', 'ALREADY_REMEMBERED', null, null], ['CORRECT', 'ALREADY_CORRECT', null, null], ['INSPECT', 'INSPECTED', s, null], ['INSPECT', 'INSPECTED', null, t]]) {
      await refused(() => q('INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5)', [u, session, source, kind, outcome]), '23514');
    }
  });
  await section(report, 'F1 the facts that are shown', async () => {
    const x = await world(); const y = await world(); const d = await rests(x.u, x.f.id);
    assert.deepEqual(await shown(x.u), [x.f.id, d.id].sort()); assert.deepEqual(await shown(y.u), [y.f.id]);
    const c = await correct(x.u, x.f.id, words());
    assert.deepEqual(await waiting(x.u), [d.id]); assert.deepEqual(await shown(x.u), [c.id, d.id].sort(), 'what waits for a review is still theirs to see');
    assert.equal(await given(x.u, d.id, d.content), false, 'and is given to no reply');
    await forget(x.u, c.id); assert.deepEqual(await shown(x.u), [], 'and nothing of what they asked to forget, nor what was written from it');
  });
  await section(report, 'D1 the corrected words are what is used, and one tap is one correction', async () => {
    const x = await world(); const text = words(); const c = await correct(x.u, x.f.id, text);
    assert.equal(c.said, 'CORRECTED');
    assert.deepEqual([await statusOf(x.f.id), await statusOf(c.id)], ['SUPERSEDED', 'ACTIVE']);
    assert.deepEqual(await one('SELECT session_id, source_turn_id, kind, outcome, target_memory_id AS t, result_memory_id AS r, answers_command_id AS a FROM public.memory_control_commands WHERE id = $1', [c.command]),
      { session_id: null, source_turn_id: null, kind: 'CORRECT', outcome: 'CORRECTED', t: x.f.id, r: c.id, a: null });
    assert.deepEqual(await one('SELECT subject, basis, command_id FROM public.memory_subject_attributions WHERE memory_id = $1', [c.id]), { subject: 'SELF', basis: 'CORRECTION_INHERITED', command_id: c.command });
    assert.equal(await given(x.u, c.id, text), true); assert.equal(await given(x.u, x.f.id, x.f.content), false, 'and the old words are given to no reply');
    assert.equal((await correct(x.u, x.f.id, text, c)).said, 'CORRECTED'); assert.equal((await correct(x.u, null, text, c)).said, 'CORRECTED'); assert.equal((await correct(x.u, null, text)).said, 'CHANGED');
    assert.equal(await count('SELECT count(*) FROM public.memories WHERE user_id = $1', [x.u]), 2); assert.equal(await count('SELECT count(*) FROM public.memory_control_commands WHERE user_id = $1', [x.u]), 1);
    await refused(() => correct(x.u, x.f.id, words(), { command: c.command }), '42501');
    const y = await unifiedPerson(); await refused(() => correct(y, x.f.id, text, { command: c.command }), '42501');
  });
  await section(report, 'D2 nothing is done to what is not there any more, not theirs, or already so', async () => {
    const x = await world(); const y = await world();
    assert.equal((await correct(y.u, x.f.id, words())).said, 'CHANGED'); assert.equal((await correct(x.u, x.f.id, x.f.content)).said, 'UNCHANGED');
    for (const bad of ['', '   ', 'س'.repeat(281)]) await refused(() => correct(x.u, x.f.id, bad), '22023');
    assert.equal(await statusOf(x.f.id), 'ACTIVE');
    await correct(x.u, x.f.id, words()); assert.equal((await correct(x.u, x.f.id, words())).said, 'CHANGED');
    await forget(y.u, y.f.id); assert.equal((await correct(y.u, y.f.id, words())).said, 'CHANGED');
    assert.equal(await count('SELECT count(*) FROM public.memory_control_commands WHERE user_id = $1 AND session_id IS NULL', [y.u]), 0);
  });
  await section(report, 'D3 corrected to a fact that is already kept: one fact', async () => {
    const x = await world(); const other = fact(); await capture(x.u, x.s, await exchange(x.u, x.s), [other]);
    const c = await correct(x.u, x.f.id, other.content); assert.equal(c.said, 'CORRECTED');
    assert.deepEqual(await shown(x.u), [other.id]); assert.equal(await there(c.id), false);
    assert.equal((await correct(x.u, x.f.id, other.content, c)).said, 'CORRECTED', 'the same tap again');
    await removeConversation(x.u, x.s); await worker(x.u);
    assert.deepEqual(await shown(x.u), [other.id], 'said on the screen: it stays'); assert.equal(await there(x.f.id), false);
  });
  await section(report, 'D4 a fact that waits for a review, and a person who withdrew: they may still correct', async () => {
    const x = await world(); const d = await rests(x.u, x.f.id); await correct(x.u, x.f.id, words()); assert.deepEqual(await waiting(x.u), [d.id]);
    const text = words(); const c = await correct(x.u, d.id, text); assert.equal(c.said, 'CORRECTED');
    assert.deepEqual(await waiting(x.u), []); assert.equal(await given(x.u, c.id, text), true, 'their own words wait for nothing');
    const y = await world(); await withdraw(y.u); const after = await correct(y.u, y.f.id, words());
    assert.equal(after.said, 'CORRECTED'); assert.deepEqual(await shown(y.u), [after.id]);
  });
  await section(report, 'M1 an older message, read later, does not bring the old words back; a newer one may', async () => {
    const x = await world(); const old = await exchange(x.u, x.s, 'نفس الحقيقة تاني'); const late = await reading(x.u, x.s, old);
    await correct(x.u, x.f.id, words());
    const before = await shown(x.u);
    await late.land((await late.read()).epoch, [{ id: randomUUID(), content: x.f.content }]); await late.end();
    assert.deepEqual(await shown(x.u), before);
    const fresh = await reading(x.u, x.s, await exchange(x.u, x.s, 'رجعت زي الأول')); const again = randomUUID();
    await fresh.land((await fresh.read()).epoch, [{ id: again, content: x.f.content }]); await fresh.end();
    assert.ok((await shown(x.u)).includes(again));
  });
  await section(report, 'E1 the first conversation is deleted: what was said on the screen stays, the old words are gone', async () => {
    const x = await world(); const text = words(); const c = await correct(x.u, x.f.id, text);
    await removeConversation(x.u, x.s); assert.deepEqual(await shown(x.u), [c.id], 'from the moment it is asked');
    await worker(x.u);
    assert.deepEqual(await shown(x.u), [c.id]); assert.equal(await given(x.u, c.id, text), true); assert.equal(await there(x.f.id), false);
    assert.deepEqual(await one('SELECT m.supersedes_memory_id AS s, c.target_memory_id AS t FROM public.memories m JOIN public.memory_control_commands c ON c.result_memory_id = m.id WHERE m.id = $1', [c.id]), { s: null, t: null });
    assert.equal((await correct(x.u, x.f.id, text, c)).said, 'CORRECTED', 'the same tap, sent again after it');
  });
  await section(report, 'E2 the fact itself is forgotten: every version of it goes', async () => {
    const x = await world(); const c = await correct(x.u, x.f.id, words()); await forget(x.u, c.id); await worker(x.u);
    assert.deepEqual([await there(x.f.id), await there(c.id)], [false, false]);
    const y = await world(); const k = await correct(y.u, y.f.id, words()); await forget(y.u, k.id); await removeConversation(y.u, y.s); await worker(y.u);
    assert.deepEqual([await there(y.f.id), await there(k.id)], [false, false], 'a deleted conversation keeps nothing that was to be forgotten');
  });
  await section(report, 'E3 a correction made in the deleted conversation goes with it, as before', async () => {
    const x = await world(); const made = await correctInConversation(x.u, x.s, x.f.id, words());
    assert.equal(await statusOf(made.id), 'ACTIVE'); await removeConversation(x.u, x.s); await worker(x.u);
    assert.deepEqual([await there(x.f.id), await there(made.id)], [false, false]);
  });
  await section(report, 'E4 a correction of a correction; deleted, then forgotten', async () => {
    const x = await world(); const b = await correct(x.u, x.f.id, words()); const c = await correct(x.u, b.id, words());
    await removeConversation(x.u, x.s); await worker(x.u);
    assert.deepEqual([await there(x.f.id), await shown(x.u)], [false, [c.id]]);
    await forget(x.u, c.id); await worker(x.u); assert.equal(await count('SELECT count(*) FROM public.memories WHERE user_id = $1', [x.u]), 0);
    // corrected on the screen, then once more in a conversation that is deleted: that one goes, and the replaced words do not come back
    const y = await world(); const k = await correct(y.u, y.f.id, words()); const s2 = await newSession(y.u); const made = await correctInConversation(y.u, s2, k.id, words());
    await removeConversation(y.u, s2); await worker(y.u); assert.equal(await there(made.id), false); assert.deepEqual(await shown(y.u), []);
  });

  await section(report, 'N1 NEGATIVE CONTROL: resting on the deleted conversation, the screen\'s words go with it', async () => control(async () => {
    await stub('cognition_private.said_on_screen_v1(uuid)', 'c.session_id IS NULL', 'false');
    const x = await world(); const c = await correct(x.u, x.f.id, words()); await removeConversation(x.u, x.s); await worker(x.u); assert.equal(await there(c.id), false);
  }));
  await section(report, 'N2 NEGATIVE CONTROL: without the correction\'s own time an older message brings the old words back', async () => control(async () => {
    await stub(await writer(), 'coalesce(later.created_at, c.created_at)', 'later.created_at');
    const x = await world(); const late = await reading(x.u, x.s, await exchange(x.u, x.s)); await correct(x.u, x.f.id, words());
    const back = randomUUID(); await late.land((await late.read()).epoch, [{ id: back, content: x.f.content }]); assert.ok((await shown(x.u)).includes(back));
  }));
  await section(report, 'N3 NEGATIVE CONTROL: unasked, what is to be forgotten is corrected', async () => control(async () => {
    await stub(CORRECT, "OR p_memory_id = ANY (cognition_private.owner_facts_hidden_v1(p_user_id))", '');
    const x = await world(); await removeConversation(x.u, x.s); assert.equal((await correct(x.u, x.f.id, words())).said, 'CORRECTED');
  }));
  await section(report, 'N4 NEGATIVE CONTROL: outside the erasure no link and no record is changed', async () => {
    const x = await world(); const c = await correct(x.u, x.f.id, words());
    await refused(() => q('UPDATE public.memories SET supersedes_memory_id = NULL WHERE id = $1', [c.id]), '55000');
    await refused(() => q('UPDATE public.memory_control_commands SET target_memory_id = NULL WHERE id = $1', [c.command]), '42501');
  });
}
const writer = async () => (await one("SELECT oid::regprocedure::text AS f FROM pg_proc WHERE proname = 'complete_post_response_personal_capture_write_v8'")).f;

runVerifier('0321', async (setStage) => {
  await a.connect(); await q("SET statement_timeout = '60s'");
  const report = createScenarioReport('0321', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
