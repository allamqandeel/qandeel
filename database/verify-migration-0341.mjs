// Real-PostgreSQL verifier for migration 0341 (R3 WP5; PO decision of 2027-01-01, 3B): a reminder never brings back what the person asked to forget, and is
// never cancelled by it. Synthetic data only; who names the matter stands for Luna (her own judgement needs the real model).
//   C0  catalogue: nobody but the server's own functions may ask what is withheld
//   S1  two reminders asked for in ONE message: the search is shown both, and only the one of the matter loses its words, to Luna, in the list and at its moment
//   S2  while it is looked for, Luna is given the words of none; a question not answered yet, or answered no, withholds nothing
//   S3  the person's own new words, and the same words asked for again, are theirs; a new time alone brings nothing back
//   S4  one Luna was not shown follows the message it was asked for in
//   S5  another person's forgetting changes nothing here
//   P1  what is due is found by its index, and never by reading everyone's reminders
//   S6  one that arrived BEFORE the forgetting loses its words in Activity and keeps its place, time and state; an unrelated one keeps all of it
//   S7  between the yes and the end of the search nothing tells the words: list, Activity, notification, copy; then the unrelated ones have theirs again
//   S8  a copy of their data prepared before the yes is prepared again without them
//   R1  at the same time: a reminder told beside the yes, and a copy prepared beside it, whichever comes first
//   N1  NEGATIVE CONTROL: without the rule, the forgotten words are given and arrive
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, commandOf, control, erase, exchange, finalize, newSession, one, open, q, rows, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';

// A second server at the same time.
const b = new pg.Client({ connectionString: process.env.DATABASE_URL });
const LOAN = 'أكلّم أحمد بشأن السلفة'; const DOCTOR = 'ميعاد الدكتور'; const NEUTRAL = 'تذكير بأمر طلبت نسيانه'; const HELD = 'تذكير';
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
const feed = async (u) => (await rows("SELECT i.id, i.body_ar, i.body_en, i.secondary_ar, i.occurred_at, i.last_occurred_at, i.attention, i.entry_destination FROM public.activity_items i WHERE i.user_id = $1 AND i.kind = 'REMINDER' ORDER BY i.occurred_at, i.id", [u]));
const said = async (u) => (await feed(u)).map((i) => i.body_ar).sort();
const fixed = ({ body_ar, body_en, ...rest }) => rest;
/** A copy is asked for (the password proof is not this verifier's matter), and prepared by the worker's own pass. */
const wantsCopy = (u) => q("INSERT INTO personal_data_private.data_exports (user_id, command_id, status) VALUES ($1, $2, 'PREPARING')", [u, randomUUID()]);
const prepare = async () => { await q('SELECT personal_data_private.prepare_data_exports_v1(20)'); };
const fetched = async (u) => { const x = await one('SELECT status, content FROM personal_data_private.data_exports WHERE user_id = $1 ORDER BY requested_at DESC LIMIT 1', [u]); return x.status === 'READY' ? x.content.reminders.map((r) => r.text).sort() : x.status; };
const pushed = async (u) => {
  await q("INSERT INTO public.push_delivery_attempts (user_id, item_id, device_id, next_attempt_at) SELECT i.user_id, i.id, d.id, clock_timestamp() - interval '1 second' FROM public.activity_items i JOIN public.push_devices d ON d.user_id = i.user_id WHERE i.user_id = $1", [u]);
  return (await server('SELECT claim FROM public.server_claim_push_attempts_v1(100, 60, $1)', [randomUUID()])).map((r) => r.claim.item.body_ar).sort();
};
const forgotten = async () => { const x = await person(); await yes(x, await wants(x)); await read(x, [x.loan.id], [x.t]); return x; };

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    for (const role of ['anon', 'authenticated', 'service_role']) for (const f of ['withheld_v1(uuid)', 'line_v1(text,boolean,text)', 'follow_forgetting_v1()']) assert.equal((await one("SELECT has_function_privilege($1, 'reminder_private.' || $2, 'EXECUTE') AS p", [role, f])).p, false, role + f);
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
    assert.deepEqual(await list(x.u), [null, null], 'nor does their own list tell them yet');
    await read(x, []);
    assert.deepEqual(await words(x.u), [LOAN, DOCTOR], 'none of them was the matter');
    assert.deepEqual(await list(x.u), [LOAN, DOCTOR]);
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
  await section(report, 'S6 one that arrived before', async () => {
    const x = await person(); await arrive(x.u); const before = await feed(x.u);
    assert.deepEqual(before.map((i) => i.body_ar).sort(), [LOAN, DOCTOR].sort());
    await yes(x, await wants(x)); const shown = await read(x, [x.loan.id], [x.t]);
    assert.deepEqual(shown.filter((k) => k.kind === 'REMINDER').length, 2, 'those that arrived are read too');
    const after = await feed(x.u);
    assert.deepEqual(after.map((i) => i.body_ar).sort(), [NEUTRAL, DOCTOR].sort());
    assert.ok(after.some((i) => i.body_en === 'A reminder about something you asked to forget') && !JSON.stringify(after).includes('السلفة'));
    assert.deepEqual(after.map(fixed), before.map(fixed), 'its place, time and state are as they were');
    assert.deepEqual((await reminders(x.u)).map((r) => r.state), ['FIRED', 'FIRED']);
    assert.deepEqual(await copied(x.u), [null, DOCTOR].sort());
    // kept as long as Activity shows it, so that a later forgetting still finds it
    await q("UPDATE reminder_private.reminders SET ended_at = clock_timestamp() - interval '100 days' WHERE user_id = $1", [x.u]);
    await server('SELECT * FROM public.server_fire_due_reminders_v1(200)'); assert.equal((await reminders(x.u)).length, 2);
    await q('DELETE FROM public.activity_items WHERE user_id = $1', [x.u]);
    await server('SELECT * FROM public.server_fire_due_reminders_v1(200)'); assert.equal((await reminders(x.u)).length, 0);
  });
  await section(report, 'S7 between the yes and the end of the search', async () => {
    const x = await person();
    await q("UPDATE reminder_private.reminders SET due_at = clock_timestamp(), next_at = clock_timestamp() WHERE id = $1", [x.loan.id]); await server('SELECT * FROM public.server_fire_due_reminders_v1(200)');
    const d = randomUUID();
    await q("INSERT INTO public.push_devices (id, user_id, installation_id, platform, transport, apns_environment, push_token, token_digest, token_updated_at, status, os_permission, time_zone, locale, app_version, last_synced_at, created_at) SELECT $1::uuid, $2::uuid, $3::uuid, 'ANDROID', 'FCM', NULL, 'synthetic-' || $1::text, encode(sha256(convert_to($1::text, 'UTF8')), 'hex'), clock_timestamp(), 'ACTIVE', 'GRANTED', 'Africa/Cairo', 'ar', '1.0.0', clock_timestamp(), clock_timestamp() - interval '1 day'", [d, x.u, randomUUID()]);
    const asked = await wants(x);
    assert.deepEqual(await said(x.u), [LOAN], 'asked, not answered: as it was');
    await yes(x, asked);
    assert.deepEqual(await said(x.u), [HELD], 'the yes itself takes the words away');
    assert.deepEqual(await list(x.u), [null]); assert.deepEqual(await copied(x.u), [null, null]);
    await q("UPDATE reminder_private.reminders SET due_at = clock_timestamp(), next_at = clock_timestamp() WHERE id = $1", [x.doctor.id]); await server('SELECT * FROM public.server_fire_due_reminders_v1(200)');
    assert.deepEqual(await said(x.u), [HELD, HELD], 'one whose moment comes now is told all the same, at its time');
    assert.deepEqual(await pushed(x.u), [HELD, HELD], 'a notification says no more');
    await read(x, [x.loan.id], [x.t]);
    assert.deepEqual(await said(x.u), [NEUTRAL, DOCTOR].sort(), 'known: the unrelated one has its words again');
  });
  await section(report, 'S8 a copy prepared before', async () => {
    const x = await person(); await wantsCopy(x.u); await prepare(); assert.deepEqual(await fetched(x.u), [LOAN, DOCTOR].sort());
    const asked = await wants(x); assert.deepEqual(await fetched(x.u), [LOAN, DOCTOR].sort());
    await yes(x, asked); assert.equal(await fetched(x.u), 'PREPARING', 'not to be fetched after the yes');
    await prepare(); assert.deepEqual(await fetched(x.u), [null, null]);
    await read(x, [x.loan.id], [x.t]); assert.equal(await fetched(x.u), 'PREPARING'); await prepare();
    assert.deepEqual(await fetched(x.u), [null, DOCTOR].sort());
    const other = await person(); await wantsCopy(other.u); await prepare(); await forgotten(); assert.deepEqual(await fetched(other.u), [LOAN, DOCTOR].sort(), 'another person keeps theirs');
  });
  await section(report, 'R1 at the same time', async () => {
    const due = (u) => q("UPDATE reminder_private.reminders SET due_at = clock_timestamp(), next_at = clock_timestamp() WHERE user_id = $1", [u]);
    const FIRE = 'SELECT * FROM public.server_fire_due_reminders_v1(200)';
    // the reminder is told first, and not committed when the yes comes
    const x = await person(); const asked = await wants(x); await wantsCopy(x.u); await due(x.u);
    await b.query('BEGIN'); await b.query(FIRE); await b.query('SELECT personal_data_private.prepare_data_exports_v1(20)');
    const answer = yes(x, asked); await new Promise((r) => { setTimeout(r, 1500); });
    await b.query('COMMIT'); await answer;
    assert.deepEqual(await said(x.u), [HELD, HELD]); assert.equal(await fetched(x.u), 'PREPARING');
    // the yes comes first, and is not committed when the reminder is told
    const y = await person(); const wanted = await wants(y); await yes(y, wanted);
    await q("UPDATE cognition_private.forget_scopes SET state = 'REQUESTED', confirmed_at = NULL WHERE user_id = $1", [y.u]); await wantsCopy(y.u); await due(y.u);
    await b.query('BEGIN'); await b.query("UPDATE cognition_private.forget_scopes SET state = 'CONFIRMED', confirmed_at = clock_timestamp() WHERE user_id = $1", [y.u]); await b.query('SET CONSTRAINTS ALL IMMEDIATE');
    await prepare(); assert.equal(await fetched(y.u), 'PREPARING', 'no copy is prepared beside it');
    const told = server(FIRE); void told.catch(() => undefined); await new Promise((r) => { setTimeout(r, 1000); }); await b.query('COMMIT'); await told;
    assert.deepEqual(await said(y.u), [HELD, HELD]); await prepare(); assert.deepEqual(await fetched(y.u), [null, null]);
  });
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
      await q('CREATE OR REPLACE FUNCTION reminder_private.withheld_v1(p_user_id uuid) RETURNS TABLE (id uuid, found boolean) LANGUAGE sql STABLE SET search_path = \'\' AS $$ SELECT NULL::uuid, true WHERE false $$');
      assert.deepEqual(await words(x.u), [LOAN, DOCTOR]);
      assert.ok(JSON.stringify(await arrive(x.u)).includes('السلفة'));
    });
  });
  await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
}

runVerifier('0341', async (setStage) => {
  await a.connect(); await b.connect(); await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '60s'");
  const report = createScenarioReport('0341', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await b.end().catch(() => undefined); await a.end().catch(() => undefined); }
});
