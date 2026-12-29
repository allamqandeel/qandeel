// Real-PostgreSQL verifier for migration 0319 (Protection & Memory Control Completion, part 4: knowledge that waits for review; QAN-BL-INTEL-52 j).
// Synthetic data only; no provider.
//   C0  catalogue: default-deny; the one new door for the server only
//   H1  corrected and ended supports: what rests on them waits, is given to no model, and reaches Reflect first with what changed
//   H2  silence releases nothing, however often it was shown; her decision releases exactly what she decided, and the next change asks again
//   H3  what rests on a waiting one waits too, and is free when that one is decided
//   H4  tainted is never shown: a support deleted, a support found by a forgetting, a support two steps down
//   H5  while a forgetting is searched nothing waiting is shown; the search itself reads what waits and the understanding on it, and what it names stays away after the review
//   H6  a withdrawal: nothing is shown, and nothing is lost
//   H7  another person's review releases nothing, and sees nothing
//   N1-N3  NEGATIVE CONTROLS
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, control, erase, fact, newSession, one, q, replica, rows, section, server, turn, unifiedPerson, withdraw, finalize } from './unified-verifier-support.mjs';
import { claim, command, complete, material, only, said } from './reflection-verifier-support.mjs';
import { reading } from './initiative-verifier-support.mjs';

const sorted = (list) => [...list].sort();
/** A stretch of the person, reflected on by `answer(claim, turn)`. */
async function reflect(u, s, answer, words = 'كلام اصطناعي عادي') {
  await only(u); const t = await said(u, s, words); const c = await claim(); assert.equal(c?.userId, u);
  const m = await material(c); const got = await answer(m, t);
  assert.equal(await complete(c, { learned: got ? [{ turnId: t, command: got }] : [] }), 'COMPLETED'); return m;
}
const teach = async (u, s, list, more) => { await reflect(u, s, () => command(list, more)); };
const on = (m, ...under) => ({ memoryId: m.id, turnIds: [], memoryIds: under.map((x) => x.id) });
const deciding = (ids, more = {}) => { const c = command([]); return { ...c, ...more, p_lineage: { ...c.p_lineage, reviewed: ids } }; };
const correcting = (old, to) => command([], { correct: [{ old: old.id, ...to }] });
const usable = async (u, list) => sorted((await server("SELECT subject_id AS id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2::uuid[])", [u, list.map((m) => m.id)])).map((r) => r.id));
const waiting = async (u, list) => sorted((await server('SELECT subject_id AS id FROM public.server_held_for_review_v1($1, $2::uuid[])', [u, list.map((m) => m.id)])).map((r) => r.id));
const ids = (...list) => sorted(list.map((m) => m.id));
const shown = (m) => m.known.filter((k) => k.review);
/** base corrected to `right`; `built` rests on it, `own` on nothing. */
async function world() {
  const u = await unifiedPerson(); const s = await newSession(u);
  const [base, built, own, right] = [fact(), fact(), fact(), fact()];
  await teach(u, s, [base, own]); await teach(u, s, [built], { sources: [on(built, base)] });
  assert.deepEqual(await usable(u, [base, built, own]), ids(base, built, own));
  await reflect(u, s, () => correcting(base, right));
  return { u, s, base, built, own, right };
}
const forgetFact = async (u, target) => {
  const s = await newSession(u); const t = await turn(u, s, { content: 'انسى المعلومة دي', status: 'GENERATING' });
  assert.equal((await finalize(u, s, t, { outcome: 'FORGOTTEN', target: target.id }))[0].outcome, 'FORGOTTEN'); return t;
};
const search = async (u) => (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [u]))[0].s;
const named = async (scope, kept = []) => (await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [scope.scopeId, scope.userId, scope.originTurnIds, '[]', kept, scope.attempt]))[0].r;
async function finish(u, kept = []) { const seen = []; for (let n = 0; n < 20; n += 1) { const x = await search(u); if (!x) break; seen.push(...x.kept); if (await named(x, kept.filter((k) => x.kept.some((i) => i.id === k))) === 'NAMED') return seen; } throw new Error('never finished'); }

async function scenarios(report) {
  await section(report, 'C0 catalogue: default-deny', async () => {
    const f = await rows(`SELECT p.proname AS name, p.prosecdef AS definer, pg_get_userbyid(p.proowner) AS owner, ARRAY(SELECT r FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) r WHERE has_function_privilege(r, p.oid, 'EXECUTE')) AS may
      FROM pg_proc p WHERE p.proname IN ('held_for_review_v1', 'support_changed_v1', 'readings_waiting_v1', 'server_held_for_review_v1') ORDER BY 1`);
    assert.deepEqual(f, [{ name: 'held_for_review_v1', definer: false, owner: 'postgres', may: [] }, { name: 'readings_waiting_v1', definer: false, owner: 'postgres', may: [] },
      { name: 'server_held_for_review_v1', definer: true, owner: 'postgres', may: ['service_role'] }, { name: 'support_changed_v1', definer: false, owner: 'postgres', may: [] }]);
  });
  await section(report, 'H1 a corrected and an ended support: it waits, no model has it, and Reflect is shown it first with what changed', async () => {
    const x = await world(); const [plan, step] = [fact(), fact()];
    await teach(x.u, x.s, [plan]); await teach(x.u, x.s, [step], { sources: [on(step, plan)] });
    await reflect(x.u, x.s, () => ({ ...command([]), p_ended_memory_ids: [plan.id] }));
    assert.deepEqual(await usable(x.u, [x.built, step, x.own, x.right]), ids(x.own, x.right), 'neither is supplied');
    const m = await reflect(x.u, x.s, () => null);
    assert.deepEqual(sorted(m.known.slice(0, 2).map((k) => k.id)), ids(x.built, step), 'they come first');
    assert.deepEqual(shown(m).map((k) => [k.id, k.changed]).sort(), [[x.built.id, [{ was: x.base.content, now: x.right.content }]], [step.id, [{ was: plan.content, over: true }]]].sort());
    assert.ok(m.known.filter((k) => !k.review).every((k) => k.changed === null), 'and only they say so');
    assert.deepEqual(await waiting(x.u, [x.built, step, x.own, x.right, x.base]), ids(x.built, step), 'the second look says the same');
  });
  await section(report, 'H2 silence releases nothing; a decision releases what was decided; the next change asks again', async () => {
    const x = await world(); const other = fact();
    await teach(x.u, x.s, [other], { sources: [on(other, x.right)] });
    for (let n = 0; n < 3; n += 1) { const m = await reflect(x.u, x.s, () => (n === 1 ? command([fact()]) : null)); assert.deepEqual(shown(m).map((k) => k.id), [x.built.id], 'shown every time'); }
    assert.deepEqual(await usable(x.u, [x.built]), [], 'and still waiting');
    await reflect(x.u, x.s, () => deciding([x.built.id]));
    assert.deepEqual(await usable(x.u, [x.built, other]), ids(x.built, other), 'released by her answer');
    assert.deepEqual(shown(await reflect(x.u, x.s, () => null)), []);
    const again = fact(); await reflect(x.u, x.s, () => correcting(x.right, again));
    assert.deepEqual(await usable(x.u, [x.built, other]), ids(x.built), 'a later change of another support holds what rests on that one');
  });
  await section(report, 'H3 what rests on a waiting one waits too, and is free with it', async () => {
    const x = await world(); const later = fact();
    await teach(x.u, x.s, [later], { sources: [on(later, x.built, x.own)] });
    assert.deepEqual(await usable(x.u, [x.built, later]), [], 'written while the other was undecided');
    assert.deepEqual(await waiting(x.u, [x.built, later]), ids(x.built, later));
    await reflect(x.u, x.s, () => deciding([x.built.id]));
    assert.deepEqual(await usable(x.u, [x.built, later]), ids(x.built, later));
    const y = await world(); const after = fact(); await teach(y.u, y.s, [after], { sources: [on(after, y.built)] });
    await reflect(y.u, y.s, () => deciding([after.id]));
    assert.deepEqual(await usable(y.u, [y.built, after]), ids(after), 'or decided on its own');
  });
  await section(report, 'H4 tainted is never shown, waiting or not', async () => {
    const x = await world(); const deep = fact();
    await teach(x.u, x.s, [deep], { sources: [on(deep, x.built)] });
    // The first support is deleted by the person: everything written from it.
    await replica(() => q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, 'MEMORY', $2, 'OWNER_DELETION', gen_random_uuid())", [x.u, x.base.id]));
    assert.deepEqual(await waiting(x.u, [x.built, deep]), []);
    assert.deepEqual(shown(await reflect(x.u, x.s, () => null)), []);
    assert.deepEqual(await usable(x.u, [x.built, deep]), [], 'and it is not supplied either');
    // The row of the support is only a tombstone, two steps down.
    const y = await world(); const last = fact(); await teach(y.u, y.s, [last], { sources: [on(last, y.built)] });
    await replica(() => q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [y.base.id]));
    assert.deepEqual([await waiting(y.u, [y.built, last]), shown(await reflect(y.u, y.s, () => null)), await usable(y.u, [y.built, last])], [[], [], []]);
  });
  await section(report, 'H5 while a forgetting is searched nothing waiting is shown; the search reads it, and what it names never comes back', async () => {
    const x = await world(); const s2 = await newSession(x.u); const far = fact(); await teach(x.u, s2, [far]);
    const r = await reading(x.u, [x.built]);
    await forgetFact(x.u, far);
    assert.deepEqual(await waiting(x.u, [x.built]), [], 'unread, it is withheld');
    const seen = await finish(x.u, [r]);
    assert.ok([x.built.id, r].every((id) => seen.some((k) => k.id === id)), 'the search read the waiting fact and the understanding on it');
    assert.deepEqual(await waiting(x.u, [x.built]), ids(x.built), 'not of the matter: it waits for review again');
    await reflect(x.u, x.s, () => deciding([x.built.id]));
    assert.deepEqual(await usable(x.u, [x.built]), ids(x.built));
    assert.deepEqual(await server("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'READING', $2::uuid[])", [x.u, [r]]), [], 'the understanding it named does not come back with the review');
    const y = await world(); const far2 = fact(); await teach(y.u, await newSession(y.u), [far2]); await forgetFact(y.u, far2);
    await finish(y.u, [y.built.id]);
    assert.deepEqual([await waiting(y.u, [y.built]), shown(await reflect(y.u, y.s, () => deciding([y.built.id]))), await usable(y.u, [y.built])], [[], [], []], 'a waiting fact it named is gone, whatever the review says');
  });
  await section(report, 'H6 a withdrawal shows nothing and loses nothing', async () => {
    const x = await world(); await withdraw(x.u);
    assert.deepEqual(await waiting(x.u, [x.built]), []);
    assert.equal((await one('SELECT status FROM public.memories WHERE id = $1', [x.built.id])).status, 'ACTIVE');
  });
  await section(report, 'H7 another person sees nothing and releases nothing', async () => {
    const [x, y] = [await world(), await world()];
    assert.deepEqual(await waiting(y.u, [x.built]), []);
    await reflect(y.u, y.s, () => deciding([x.built.id]));
    assert.deepEqual([await usable(x.u, [x.built]), await usable(y.u, [y.built])], [[], []]);
  });
  const stub = async (signature, from, to) => { const d = (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [signature])).d; assert.equal(d.split(from).length, 2, 'the control edits one place'); await q(d.replace(from, to)); };
  await section(report, 'N1 NEGATIVE CONTROL: without the taint question a deleted support is shown', async () => control(async () => {
    const y = await world(); await replica(() => q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [y.base.id]));
    await stub('cognition_private.held_for_review_v1(uuid)', "m.status NOT IN ('ACTIVE', 'SUPERSEDED')", 'false');
    assert.deepEqual(await waiting(y.u, [y.built]), ids(y.built));
  }));
  await section(report, 'N2 NEGATIVE CONTROL: a search that skips what waits lets the understanding return after the review', async () => control(async () => {
    const x = await world(); const far = fact(); await teach(x.u, await newSession(x.u), [far]); const r = await reading(x.u, [x.built]);
    await stub('cognition_private.forget_items_v1(cognition_private.forget_scopes,uuid[])', "NOT (b.kind = 'READING' AND b.id = ANY (", "NOT (false AND b.id = ANY (");
    await forgetFact(x.u, far); const seen = await finish(x.u, [r]);
    assert.ok(!seen.some((k) => k.id === r), 'never read');
    await reflect(x.u, x.s, () => deciding([x.built.id]));
    assert.equal((await server("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'READING', $2::uuid[])", [x.u, [r]])).length, 1, 'and it is supplied again');
  }));
  await section(report, 'N3 NEGATIVE CONTROL: without the chain, what rests on a waiting one is supplied', async () => control(async () => {
    const x = await world(); const later = fact(); await teach(x.u, x.s, [later], { sources: [on(later, x.built)] });
    await stub('cognition_private.memories_pending_review_v1(uuid)', 'ON s.source_memory_id = w.id AND', 'ON false AND s.source_memory_id = w.id AND');
    assert.deepEqual(await usable(x.u, [later]), ids(later));
  }));
}

runVerifier('0319', async (setStage) => {
  await a.connect(); await q("SET statement_timeout = '60s'");
  const report = createScenarioReport('0319', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
