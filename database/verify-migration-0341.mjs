// Real-PostgreSQL verifier for migration 0341 (R3 WP5; PO decision of 2027-01-01, 3B): a reminder never brings back what the person asked to forget, and is
// never cancelled by it. Synthetic data only; who names the matter stands for Luna (her own judgement needs the real model).
//   C0  catalogue: nobody but the server's own functions may ask what is withheld
//   S1  two reminders asked for in ONE message: the search is shown both, and only the one of the matter loses its words, to Luna, in the list and at its moment
//   S2  while it is looked for, Luna is given the words of none; a question not answered yet, or answered no, withholds nothing
//   S3  the person's own new words, and the same words asked for again, are theirs; a new time alone brings nothing back
//   S4  one Luna was not shown follows the message it was asked for in
//   S5  another person's forgetting changes nothing here
//   P1  what is due is found by its index, and never by reading everyone's reminders
//   N1  NEGATIVE CONTROL: without the rule, the forgotten words are given and arrive
import assert from 'node:assert/strict';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, commandOf, control, erase, exchange, finalize, newSession, one, open, q, rows, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';

const LOAN = 'أكلّم أحمد بشأن السلفة'; const DOCTOR = 'ميعاد الدكتور'; const NEUTRAL = 'تذكير بأمر طلبت نسيانه';
const inHours = async (n) => (await one("SELECT to_char((clock_timestamp() + $1 * interval '1 hour') AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD\"T\"HH24:MI') AS t", [n])).t;
const reminders = (u) => rows('SELECT * FROM reminder_private.reminders WHERE user_id = $1 ORDER BY due_at', [u]);
async function ask(u, s, requests, content = 'فكّرني بالحاجتين دول') {
  const t = await turn(u, s, { content, status: 'GENERATING' });
  assert.equal((await server("SELECT public.server_apply_reminders_v1($1, $2, 'Africa/Cairo', $3) AS o", [u, t, JSON.stringify(requests)]))[0].o, 'APPLIED');
  await q("UPDATE public.conversation_turns SET status = 'COMPLETED' WHERE id = $1", [t]);
  return t;
}
async function person() {
  const u = await unifiedPerson(); const s = await newSession(u); await exchange(u, s, 'أهلاً');
  const t = await ask(u, s, [{ act: 'SET', at: await inHours(2), what: LOAN }, { act: 'SET', at: await inHours(3), what: DOCTOR }]);
  const [loan, doctor] = await reminders(u);
  return { u, s, t, loan, doctor };
}
const wants = async (x) => { const t = await exchange(x.u, x.s, 'انسى موضوع السلفة'); assert.equal(await open(x.u, t, 'FORGET', 'انسى موضوع السلفة', []), 'OPENED'); return t; };
const yes = async (x, asked) => { const t = await turn(x.u, x.s, { content: 'أيوه', status: 'GENERATING' });
  assert.equal((await finalize(x.u, x.s, t, { outcome: 'TARGET_NOT_FOUND', target: null, answers: (await commandOf(asked)).id }))[0].outcome, 'TARGET_NOT_FOUND'); };
/** Luna's reading: the request whole, the messages given in `turns`, and the kept items in `ids`. */
async function read(x, ids, turns = []) {
  const seen = [];
  for (let n = 0; n < 9; n += 1) {
    const scope = (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [x.u]))[0].s;
    assert.ok(scope, 'there is a part to read'); seen.push(...scope.kept);
    const words = scope.turns.filter((t) => t.turnId === scope.requestTurnId || turns.includes(t.turnId)).map((t) => ({ turnId: t.turnId, start: 0, end: Array.from(t.content).length }));
    const r = (await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r',
      [scope.scopeId, x.u, scope.originTurnIds, JSON.stringify(words), scope.kept.map((k) => k.id).filter((id) => ids.includes(id)), scope.attempt]))[0].r;
    if (r === 'NAMED') return seen;
    assert.equal(r, 'MORE');
  }
  throw new Error('never finished');
}
const told = async (u) => (await server("SELECT public.server_reply_reminders_v1($1, 'Africa/Cairo') AS r", [u]))[0].r;
const words = async (u) => (await told(u)).waiting.map((w) => w.what);
const copied = async (u) => (await one('SELECT personal_data_private.build_personal_export_v1($1) AS e', [u])).e.reminders.map((r) => r.text).sort();
async function list(u) {
  await q('BEGIN');
  try { await q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: u, role: 'authenticated' }), u]); await q('SET LOCAL ROLE authenticated');
    return (await q('SELECT * FROM public.list_my_reminders_v1()')).rows.map((r) => r.what); } finally { await q('ROLLBACK'); }
}
const arrive = async (u) => {
  await q("UPDATE reminder_private.reminders SET due_at = clock_timestamp(), next_at = clock_timestamp() WHERE user_id = $1 AND state = 'WAITING'", [u]);
  await server('SELECT * FROM public.server_fire_due_reminders_v1(200)');
  return (await rows("SELECT i.* FROM public.activity_items i WHERE i.user_id = $1 AND i.kind = 'REMINDER' ORDER BY i.created_at, i.id", [u]));
};
const forgotten = async () => { const x = await person(); await yes(x, await wants(x)); await read(x, [x.loan.id], [x.t]); return x; };

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one("SELECT has_function_privilege($1, 'reminder_private.withheld_v1(uuid,boolean)', 'EXECUTE') AS p", [role])).p, false, role);
  });
  await section(report, 'S1 only the one of the matter loses its words', async () => {
    const x = await person(); await yes(x, await wants(x));
    const shown = await read(x, [x.loan.id], [x.t]);
    assert.deepEqual(shown.filter((k) => k.kind === 'REMINDER').map((k) => k.content).sort(), [LOAN, DOCTOR].sort(), 'the search is shown both');
    assert.deepEqual(await words(x.u), [null, DOCTOR], 'asked for in the same message, the other keeps its words');
    assert.deepEqual(await list(x.u), [null, DOCTOR]);
    assert.deepEqual(await copied(x.u), [null, DOCTOR].sort(), 'nor in the copy of their data, while it waits');
    assert.deepEqual((await reminders(x.u)).map((r) => r.state), ['WAITING', 'WAITING'], 'nothing was cancelled');
    const text = JSON.stringify(await arrive(x.u));
    assert.ok(!text.includes('السلفة') && text.includes(NEUTRAL) && text.includes(DOCTOR), text);
    assert.deepEqual((await told(x.u)).arrived.map((r) => r.what), [DOCTOR], 'nor is Luna told of it once it arrived');
    assert.deepEqual(await copied(x.u), [null, DOCTOR].sort(), 'nor in the copy once it arrived');
  });
  await section(report, 'S2 while it is looked for, and without a yes', async () => {
    const x = await person(); const asked = await wants(x);
    assert.deepEqual(await words(x.u), [LOAN, DOCTOR], 'asked, not answered');
    await yes(x, asked);
    assert.deepEqual(await words(x.u), [null, null], 'confirmed, and not read yet');
    assert.deepEqual(await list(x.u), [LOAN, DOCTOR], 'their own list waits for what is found');
    await read(x, []);
    assert.deepEqual(await words(x.u), [LOAN, DOCTOR], 'none of them was the matter');
    const y = await person(); const no = await wants(y);
    await read(y, [y.loan.id], [y.t]); // read before the answer, as it is in life
    await q("UPDATE cognition_private.forget_scopes SET state = 'DECLINED', confirmed_at = NULL WHERE id = $1", [(await commandOf(no)).id]);
    assert.deepEqual(await words(y.u), [LOAN, DOCTOR], 'a no withholds nothing');
  });
  await section(report, 'S3 new words are theirs', async () => {
    const x = await forgotten(); const at = await inHours(5);
    await ask(x.u, x.s, [{ act: 'CHANGE', id: x.loan.id, version: 1, at }]);
    assert.deepEqual((await words(x.u)).filter((w) => w === null).length, 1, 'a new time brings nothing back');
    await ask(x.u, x.s, [{ act: 'CHANGE', id: x.loan.id, version: 2, what: 'أكلّم أحمد' }]);
    assert.deepEqual((await words(x.u)).sort(), ['أكلّم أحمد', DOCTOR].sort());
    const y = await forgotten(); const same = (await one("SELECT to_char(due_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD\"T\"HH24:MI') AS t FROM reminder_private.reminders WHERE id = $1", [y.loan.id])).t;
    await ask(y.u, y.s, [{ act: 'SET', at: same, what: LOAN }]);
    assert.deepEqual(await words(y.u), [LOAN, DOCTOR], 'asked for again, it is one, with its words');
  });
  await section(report, 'S4 not shown to her: the message decides', async () => {
    const x = await forgotten();
    await q("DELETE FROM cognition_private.forget_examined WHERE user_id = $1 AND kind = 'REMINDER'", [x.u]);
    assert.deepEqual(await words(x.u), [null, null], 'its message is withheld');
    await q('DELETE FROM cognition_private.withheld_words WHERE user_id = $1 AND turn_id = $2', [x.u, x.t]);
    assert.deepEqual(await words(x.u), [LOAN, DOCTOR], 'its message is not');
  });
  await section(report, 'S5 another person', async () => { const y = await person(); await forgotten(); assert.deepEqual(await words(y.u), [LOAN, DOCTOR]); });
  await section(report, 'P1 what is due is found by its index', async () => {
    const def = (await one("SELECT pg_get_functiondef('public.server_fire_due_reminders_v1(integer)'::regprocedure) AS d")).d;
    const where = /FROM reminder_private\.reminders r (WHERE r\.state = 'WAITING' AND r\.next_at <= \S+)/u.exec(def)[1];
    const plan = async (w) => { await q('BEGIN'); try { await q('SET LOCAL enable_seqscan = off'); return JSON.stringify((await rows(`EXPLAIN SELECT * FROM reminder_private.reminders r ${w} ORDER BY r.next_at, r.id LIMIT 200`))); } finally { await q('ROLLBACK'); } };
    assert.match(await plan(where), /Index Cond: \(next_at/u);
    assert.doesNotMatch(await plan(where.replace('statement_timestamp', 'clock_timestamp')), /Index Cond: \(next_at/u, 'the clock of 0340 reads them all');
  });
  await section(report, 'N1 negative control', async () => {
    const x = await forgotten();
    await control(async () => {
      await q('CREATE OR REPLACE FUNCTION reminder_private.withheld_v1(p_user_id uuid, p_unfinished boolean) RETURNS TABLE (id uuid) LANGUAGE sql STABLE SET search_path = \'\' AS $$ SELECT NULL::uuid WHERE false $$');
      assert.deepEqual(await words(x.u), [LOAN, DOCTOR]);
      assert.ok(JSON.stringify(await arrive(x.u)).includes('السلفة'));
    });
  });
  await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
}

runVerifier('0341', async (setStage) => {
  await a.connect(); await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '60s'");
  const report = createScenarioReport('0341', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
