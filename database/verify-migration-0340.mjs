// Real-PostgreSQL verifier for migration 0340 (R3 WP5, QAN-BL-NOTIF-03): reminders the person asked for. Two connections stand for two servers. Synthetic data
// only; no provider, no phone: what reaches a real phone is proved on a phone.
//   C0  catalogue: default-deny, who may call what, the account erasure covers both tables
//   S1  set, changed and cancelled: what is stored is what was asked, on the person's own clock, in summer and in winter
//   S2  all or nothing, and the truth about it: a time that went by, one that is gone, a message no longer being answered; sent again, nothing twice
//   S3  another person reads, changes and cancels nothing
//   F1  its moment: one Activity item and one notification per phone, however many servers ask at once, and none again after a restart
//   F2  late: it arrives and names its own time; before its time, cancelled or moved: nothing arrives
//   F3  one that cannot be told now waits and holds back no other
//   P1  the phone is notified at once, and the ordinary minute stays for everything else
//   T1  opened, it leads to its conversation; not to one that was deleted
//   E1  the person's copy of their data, and what Luna is told
//   N1  NEGATIVE CONTROL: without the lock on what is due, two servers take the same one
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, control, count, erase, newSession, one, q, rows, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';

const b = new pg.Client({ connectionString: process.env.DATABASE_URL });
const ZONE = 'Africa/Cairo';
const people = [];
async function someone() { const u = await unifiedPerson(); people.push(u); return { u, s: await newSession(u) }; }
const asking = (x) => turn(x.u, x.s, { content: 'فكّرني', status: 'GENERATING' });
const ask = async (x, requests, { t, zone = ZONE, u = x.u } = {}) => {
  const source = t ?? await asking(x);
  return (await server('SELECT public.server_apply_reminders_v1($1, $2, $3, $4) AS o', [u, source, zone, JSON.stringify(requests)]))[0].o;
};
const local = async (shift, zone = ZONE) => (await one("SELECT to_char(date_trunc('minute', clock_timestamp() + $1::interval) AT TIME ZONE $2, 'YYYY-MM-DD\"T\"HH24:MI') AS t", [shift, zone])).t;
const mine = (x) => rows('SELECT * FROM reminder_private.reminders WHERE user_id = $1 ORDER BY due_at, id', [x.u]);
const as = async (x, sql, v = []) => {
  await q('BEGIN');
  try { await q("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: x.u, role: 'authenticated' })]); await q("SELECT set_config('request.jwt.claim.sub', $1, true)", [x.u]); await q('SET LOCAL ROLE authenticated');
    const out = (await q(sql, v)).rows; await q('COMMIT'); return out; } catch (e) { await q('ROLLBACK'); throw e; }
};
const fire = async (run = server) => (await run('SELECT * FROM public.server_fire_due_reminders_v1(200)'))[0];
const items = (x) => rows("SELECT i.* FROM public.activity_items i WHERE i.user_id = $1 AND i.kind = 'REMINDER' ORDER BY i.created_at, i.id", [x.u]);
/** Time passes: the reminder's own moment moves into the past, as if it had been asked for earlier. */
const pass = (x, by) => q("UPDATE reminder_private.reminders SET due_at = due_at - $2::interval, next_at = next_at - $2::interval WHERE user_id = $1 AND state = 'WAITING'", [x.u, by]);
const phone = async (x, permission = 'GRANTED') => (await as(x, "SELECT * FROM public.sync_own_push_device_v1($1, 'ANDROID', $2, NULL, $3, $4, 'ar', '1.0.0')", [randomUUID(), permission === 'GRANTED' ? `token-${randomUUID()}` : null, permission, ZONE]));

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    for (const t of ['reminders', 'applied_turns']) {
      assert.equal((await one('SELECT relrowsecurity AS r FROM pg_class WHERE oid = $1::regclass', [`reminder_private.${t}`])).r, true);
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one("SELECT has_table_privilege($1, $2, 'SELECT, INSERT, UPDATE, DELETE') AS p", [role, `reminder_private.${t}`])).p, false, `${role} ${t}`);
      assert.equal((await one('SELECT coverage AS c FROM account_erasure_private.coverage_registry WHERE relation = $1', [`reminder_private.${t}`])).c, 'ACCOUNT_CASCADE');
    }
    const may = async (role, f) => (await one("SELECT has_function_privilege($1, $2, 'EXECUTE') AS p", [role, f])).p;
    for (const f of ['public.server_apply_reminders_v1(uuid,uuid,text,jsonb)', 'public.server_reply_reminders_v1(uuid,text)', 'public.server_fire_due_reminders_v1(integer)']) {
      assert.deepEqual([await may('anon', f), await may('authenticated', f), await may('service_role', f)], [false, false, true], f);
    }
    for (const f of ['public.list_my_reminders_v1()', 'public.cancel_my_reminder_v1(uuid,integer)']) {
      assert.deepEqual([await may('anon', f), await may('authenticated', f), await may('service_role', f)], [false, true, false], f);
    }
  });

  await section(report, 'S1 set, changed, cancelled', async () => {
    const x = await someone();
    const year = new Date().getUTCFullYear() + 1;
    assert.equal(await ask(x, [{ act: 'SET', at: `${year}-01-15T09:00`, what: 'أكلّم العيادة' }, { act: 'SET', at: `${year}-07-15T09:00`, what: 'تجديد الرخصة' }]), 'APPLIED');
    const [winter, summer] = await mine(x);
    assert.equal(winter.due_at.toISOString(), `${year}-01-15T07:00:00.000Z`, 'Cairo in winter');
    assert.equal(summer.due_at.toISOString(), `${year}-07-15T06:00:00.000Z`, 'Cairo in summer: nine in the morning there as well');
    assert.equal(winter.session_id, x.s);
    assert.equal(await ask(x, [{ act: 'CHANGE', id: winter.id, version: 1, at: `${year}-01-16T10:30` }, { act: 'CANCEL', id: summer.id, version: 1 }]), 'APPLIED');
    const [moved, gone] = await mine(x);
    assert.deepEqual([moved.due_at.toISOString(), moved.what, moved.version, moved.state], [`${year}-01-16T08:30:00.000Z`, 'أكلّم العيادة', 2, 'WAITING']);
    assert.deepEqual([gone.state, gone.what], ['CANCELLED', null], 'a cancelled one keeps no words');
    assert.equal(await ask(x, [{ act: 'CHANGE', id: winter.id, version: 2, what: 'أكلّم المعمل' }]), 'APPLIED');
    assert.deepEqual((await mine(x)).map((r) => r.what), ['أكلّم المعمل', null]);
    const list = await as(x, 'SELECT * FROM public.list_my_reminders_v1()');
    assert.deepEqual(list.map((r) => [r.id, r.what, r.version]), [[winter.id, 'أكلّم المعمل', 3]]);
    assert.equal((await as(x, 'SELECT public.cancel_my_reminder_v1($1, 1) AS o', [winter.id]))[0].o, 'CHANGED');
    assert.equal((await as(x, 'SELECT public.cancel_my_reminder_v1($1, 3) AS o', [winter.id]))[0].o, 'CANCELLED');
    assert.equal((await as(x, 'SELECT public.cancel_my_reminder_v1($1, 3) AS o', [winter.id]))[0].o, 'CANCELLED', 'pressed twice');
    assert.equal((await as(x, 'SELECT * FROM public.list_my_reminders_v1()')).length, 0);
  });

  await section(report, 'S2 all or nothing, and the truth', async () => {
    const x = await someone();
    const soon = await local('2 hours');
    assert.equal(await ask(x, [{ act: 'SET', at: soon, what: 'الأول' }, { act: 'SET', at: await local('-1 hour'), what: 'الثاني' }]), 'PAST');
    assert.equal((await mine(x)).length, 0, 'nothing of it was done');
    assert.equal(await ask(x, [{ act: 'SET', at: soon, what: 'الأول' }, { act: 'CANCEL', id: randomUUID(), version: 1 }]), 'NOT_FOUND');
    assert.equal((await mine(x)).length, 0);
    const t = await asking(x);
    for (let i = 0; i < 2; i += 1) assert.equal(await ask(x, [{ act: 'SET', at: soon, what: 'الأول' }], { t }), 'APPLIED');
    assert.equal(await ask(x, [{ act: 'SET', at: soon, what: 'الأول' }]), 'APPLIED', 'the same again in another message');
    assert.equal((await mine(x)).length, 1);
    const closed = await turn(x.u, x.s, { content: 'فكّرني', status: 'COMPLETED' });
    assert.equal(await ask(x, [{ act: 'SET', at: soon, what: 'بعد الإيقاف' }], { t: closed }), 'NOT_NOW');
    for (const bad of [[], [{ act: 'SET', at: '2099-02-30T09:00', what: 'x' }], [{ act: 'SET', at: '2099-02-20', what: 'x' }], [{ act: 'SET', at: soon }], [{ act: 'CHANGE', id: randomUUID(), version: 1 }], [{ act: 'REPEAT', at: soon, what: 'x' }]]) {
      await assert.rejects(ask(x, bad), /REMINDER_REQUEST_INVALID/u, JSON.stringify(bad));
    }
    await assert.rejects(ask(x, [{ act: 'SET', at: soon, what: 'x'.repeat(201) }]), /check constraint/u);
    await q(`INSERT INTO reminder_private.reminders (user_id, session_id, source_turn_id, what, due_at, time_zone, next_at) SELECT $1, $2, gen_random_uuid(), 'x' || g, now() + interval '1 day', 'UTC', now() + interval '1 day' FROM generate_series(1, 199) g`, [x.u, x.s]);
    assert.equal(await ask(x, [{ act: 'SET', at: soon, what: 'واحد زيادة' }]), 'FULL');
  });

  await section(report, 'S3 another person', async () => {
    const x = await someone(); const y = await someone();
    await ask(x, [{ act: 'SET', at: await local('2 hours'), what: 'خاص' }]);
    const [r] = await mine(x);
    assert.equal(await ask(y, [{ act: 'CANCEL', id: r.id, version: 1 }]), 'NOT_FOUND');
    assert.equal((await as(y, 'SELECT * FROM public.list_my_reminders_v1()')).length, 0);
    assert.equal((await as(y, 'SELECT public.cancel_my_reminder_v1($1, 1) AS o', [r.id]))[0].o, 'GONE');
    assert.equal(await ask(x, [{ act: 'SET', at: await local('2 hours'), what: 'x' }], { t: await asking(y) }), 'NOT_NOW', 'the message of another person');
    assert.equal((await mine(x))[0].state, 'WAITING');
    assert.deepEqual((await server('SELECT public.server_reply_reminders_v1($1, $2) AS r', [y.u, ZONE]))[0].r.waiting, []);
  });

  await section(report, 'F1 its moment, once', async () => {
    const x = await someone(); await phone(x); const asked = 10; // all of a new person's reminders, so each count below is this number
    await ask(x, Array.from({ length: asked }, (_, i) => ({ act: 'SET', at: soonAt(i), what: `تذكير ${i}` })).map((r) => ({ ...r })));
    assert.deepEqual(await fire(), { fired: 0, late: 0, failed: 0 }, 'not before its time');
    await pass(x, '3 hours');
    const other = async (sql) => (await b.query(sql)).rows;
    const both = await Promise.all([fire(), fire(other)]);
    assert.equal(both[0].fired + both[1].fired, asked);
    assert.equal((await fire()).fired, 0, 'asked again, as after a restart');
    const shown = await items(x);
    assert.equal(shown.length, asked);
    for (const i of shown) assert.deepEqual([i.category, i.requested, i.interruption_class, i.entry_destination, i.disclosure_max, i.attention], ['QANDEEL', true, 2, 'PERSONAL_CONVERSATION', 'L3', 'NEW']);
    await server('SELECT * FROM public.server_plan_push_attempts_v1(200)'); await server('SELECT * FROM public.server_plan_push_attempts_v1(200)');
    assert.equal(await count('SELECT count(*) FROM public.push_delivery_attempts WHERE user_id = $1', [x.u]), asked);
  });

  await section(report, 'F2 late, moved, cancelled', async () => {
    const x = await someone();
    await ask(x, [{ act: 'SET', at: await local('10 minutes'), what: 'في وقته' }]); await pass(x, '11 minutes'); assert.deepEqual(await fire(), { fired: 1, late: 0, failed: 0 });
    assert.equal((await items(x))[0].secondary_ar, null);
    await ask(x, [{ act: 'SET', at: await local('10 minutes'), what: 'متأخر' }]); await pass(x, '2 days');
    const due = (await one("SELECT to_char(due_at AT TIME ZONE $2, 'YYYY-MM-DD') AS d, to_char(due_at AT TIME ZONE $2, 'HH24:MI') AS t FROM reminder_private.reminders WHERE user_id = $1 AND state = 'WAITING'", [x.u, ZONE]));
    assert.deepEqual(await fire(), { fired: 1, late: 1, failed: 0 });
    const [, late] = await items(x);
    assert.equal(late.secondary_ar, `كان موعد هذا التذكير يوم ${due.d} الساعة ${due.t}.`);
    assert.equal(late.secondary_en, `This reminder was due on ${due.d} at ${due.t}.`);
    await ask(x, [{ act: 'SET', at: await local('10 minutes'), what: 'هيتأجل' }, { act: 'SET', at: await local('12 minutes'), what: 'هيتلغي' }]);
    const waiting = (await mine(x)).filter((r) => r.state === 'WAITING');
    await ask(x, [{ act: 'CHANGE', id: waiting[0].id, version: 1, at: await local('5 hours') }, { act: 'CANCEL', id: waiting[1].id, version: 1 }]);
    await pass(x, '1 hour');
    assert.equal((await fire()).fired, 0);
    assert.equal((await items(x)).length, 2);
    await pass(x, '5 hours'); assert.equal((await fire()).fired, 1); assert.equal((await items(x)).length, 3);
  });

  await section(report, 'F3 one that cannot be told', async () => {
    const x = await someone(); const y = await someone();
    await ask(x, [{ act: 'SET', at: await local('10 minutes'), what: 'عالق' }]); await ask(y, [{ act: 'SET', at: await local('11 minutes'), what: 'سليم' }]);
    await pass(x, '20 minutes'); await pass(y, '20 minutes');
    await control(async () => {
      await q(`CREATE FUNCTION pg_temp.refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.body_ar = 'عالق' THEN RAISE EXCEPTION 'synthetic'; END IF; RETURN NEW; END$$`);
      await q('CREATE TRIGGER refuse BEFORE INSERT ON public.activity_items FOR EACH ROW EXECUTE FUNCTION pg_temp.refuse()');
      const r = (await q('SELECT * FROM public.server_fire_due_reminders_v1(200)')).rows[0];
      assert.deepEqual([r.fired, r.failed], [1, 1]);
      const stuck = (await mine(x))[0];
      assert.equal(stuck.state, 'WAITING'); assert.equal(stuck.failures, 1); assert.ok(stuck.next_at > new Date());
      assert.equal((await q('SELECT * FROM public.server_fire_due_reminders_v1(200)')).rows[0].failed, 0, 'not at once again');
    });
    assert.equal((await fire()).fired, 2);
  });

  await section(report, 'P1 the phone at once', async () => {
    const x = await someone(); await phone(x);
    await ask(x, [{ act: 'SET', at: await local('10 minutes'), what: 'حالًا' }]); await pass(x, '11 minutes'); await fire();
    await server("SELECT * FROM public.server_publish_activity_candidate_v1($1, 'k', 'k', 'QANDEEL', 'PROACTIVE', 2, false, false, 'PERSONAL', NULL, NULL, NULL, 'PERSONAL_CONVERSATION', NULL, 'QANDEEL', 'أ', 'a', NULL, NULL, false, 'L1', clock_timestamp(), NULL)", [x.u]);
    await server('SELECT * FROM public.server_plan_push_attempts_v1(200)');
    const waits = await rows('SELECT i.kind, extract(epoch FROM a.next_attempt_at - i.created_at)::int AS s FROM public.push_delivery_attempts a JOIN public.activity_items i ON i.id = a.item_id WHERE a.user_id = $1 ORDER BY i.kind', [x.u]);
    assert.deepEqual(waits, [{ kind: 'PROACTIVE', s: 60 }, { kind: 'REMINDER', s: 0 }]);
  });

  await section(report, 'T1 where it leads', async () => {
    const x = await someone(); const y = await someone();
    await ask(x, [{ act: 'SET', at: await local('10 minutes'), what: 'افتحني' }]); await pass(x, '11 minutes'); await fire();
    const [i] = await items(x);
    const leads = async (who) => (await as(who, 'SELECT public.own_opening_session_v1($1) AS s', [i.id]))[0].s;
    assert.equal(await leads(x), x.s); assert.equal(await leads(y), null);
    assert.equal((await server("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, 'SESSION', $3)", [x.u, randomUUID(), x.s]))[0].outcome, 'DELETED');
    assert.equal(await leads(x), null, 'its conversation was deleted');
  });

  await section(report, 'E1 their copy, and what Luna is told', async () => {
    const x = await someone();
    await ask(x, [{ act: 'SET', at: await local('3 hours'), what: 'ينتظر' }, { act: 'SET', at: await local('4 hours'), what: 'يُلغى' }, { act: 'SET', at: await local('10 minutes'), what: 'وصل' }]);
    const cancelled = (await mine(x)).find((r) => r.what === 'يُلغى');
    await ask(x, [{ act: 'CANCEL', id: cancelled.id, version: 1 }]);
    await q("UPDATE reminder_private.reminders SET due_at = now() - interval '1 minute', next_at = now() - interval '1 minute' WHERE user_id = $1 AND what = 'وصل'", [x.u]); await fire();
    const told = (await server('SELECT public.server_reply_reminders_v1($1, $2) AS r', [x.u, ZONE]))[0].r;
    assert.deepEqual([told.waiting.map((w) => [w.what, w.at]), told.arrived.map((w) => w.what), told.more, told.phone], [[['ينتظر', await local('3 hours')]], ['وصل'], 0, false]);
    await phone(x); assert.equal((await server('SELECT public.server_reply_reminders_v1($1, $2) AS r', [x.u, ZONE]))[0].r.phone, true);
    const copy = (await one('SELECT personal_data_private.build_personal_export_v1($1) AS e', [x.u])).e.reminders;
    assert.deepEqual(copy.map((r) => [r.text, r.state]), [['وصل', 'arrived'], ['ينتظر', 'waiting']]);
    // (0341: one that Activity still shows is kept, so that a later forgetting finds it; Activity keeps 90 days itself, 0136)
    await q("DELETE FROM public.activity_items WHERE user_id = $1 AND kind = 'REMINDER'", [x.u]);
    await q("UPDATE reminder_private.reminders SET ended_at = now() - interval '91 days' WHERE user_id = $1 AND state <> 'WAITING'", [x.u]); await fire();
    assert.deepEqual((await mine(x)).map((r) => r.what), ['ينتظر'], 'what ended long ago is removed');
  });

  await section(report, 'N1 NEGATIVE CONTROL: without the lock', async () => {
    const x = await someone();
    await ask(x, [{ act: 'SET', at: await local('10 minutes'), what: 'مرتين' }]); await pass(x, '11 minutes');
    await q('BEGIN'); await b.query('BEGIN');
    try {
      const due = "SELECT id FROM reminder_private.reminders WHERE user_id = $1 AND state = 'WAITING' AND next_at <= clock_timestamp()";
      assert.equal((await q(`${due} FOR UPDATE SKIP LOCKED`, [x.u])).rows.length, 1);
      await b.query('RESET ROLE');
      assert.equal((await b.query(`${due} FOR UPDATE SKIP LOCKED`, [x.u])).rows.length, 0, 'with it, the other server passes it by');
      assert.equal((await b.query(due, [x.u])).rows.length, 1, 'without it, both take it');
    } finally { await q('ROLLBACK'); await b.query('ROLLBACK'); await b.query('SET ROLE service_role'); }
  });
}
let base = [];
const soonAt = (i) => base[i % base.length];

runVerifier('0340', async (setStage) => {
  await a.connect(); await b.connect();
  for (const run of [q, (sql) => b.query(sql)]) { await run("SET lock_timeout = '20s'"); await run("SET statement_timeout = '60s'"); }
  await b.query('SET ROLE service_role');
  base = [await local('2 hours'), await local('121 minutes')];
  const report = createScenarioReport('0340', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account');
  await section(report, 'Z1 the account erasure leaves nothing', async () => {
    const left = () => count('SELECT (SELECT count(*) FROM reminder_private.reminders WHERE user_id = ANY ($1::uuid[])) + (SELECT count(*) FROM reminder_private.applied_turns WHERE user_id = ANY ($1::uuid[]))', [people]);
    assert.ok(await left() > 0, 'there is something to erase');
    await erase(); assert.equal(await left(), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await Promise.all([a, b].map((c) => c.end().catch(() => undefined))); }
});
