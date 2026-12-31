// Real-PostgreSQL verifier for migration 0327 (R3 WP3): the person's whole list of conversations. Synthetic data only; no provider.
//   C0  catalogue: v2 is a pinned definer for the person alone; v1 is nobody's
//   P1  every conversation is reached, once, newest activity first, page by page, two at the same instant included
//   P2  a conversation nothing was said, called, recorded or named in is not listed, and is still there
//   P3  a row is what 0197 made it: the current title, the first words of the person (120), the newest turn, the number of turns
//   P4  only the person's own; a deleted conversation is gone at once   N4  NEGATIVE CONTROL: without the bar it is still listed
//   P5  a page asked for wrongly is refused   P6  years of conversations: a page is read fast, wherever it is
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, control, count, erase, exchange, newSession, one, q, replica, rows, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';

const V2 = 'public.list_conversation_sessions_v2(integer,timestamptz,uuid)';
async function as(role, uid, sql, v = []) {

  await q("SELECT set_config('request.jwt.claims', $1, false)", [uid ? JSON.stringify({ sub: uid, role }) : '']);
  await q(`SET ROLE ${role}`);
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); await q("SELECT set_config('request.jwt.claims', '', false)").catch(() => undefined); }
}
const page = (u, limit, before = null) => as('authenticated', u, 'SELECT id, title, opening, last_turn_at, turn_count, listed_at::text AS listed_at FROM public.list_conversation_sessions_v2($1, $2::timestamptz, $3)', [limit, before?.listed_at ?? null, before?.id ?? null]);
async function whole(u, limit) {
  const all = []; let last = null;
  for (;;) { const p = await page(u, limit, last); all.push(...p); if (p.length < limit) return all; last = p[p.length - 1]; }
}
const refused = async (work, code) => { let e; try { await work(); } catch (x) { e = x; } assert.equal(e?.code, code); };
const RECORDING = `INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, recording_state, upload_deadline)
                   VALUES ($1, $2, $3, 'VOICE_NOTE', gen_random_uuid(), 'PENDING_UPLOAD', now() + interval '1 hour')`;
const at = (minutes) => new Date(Date.UTC(2020, 0, 1) + minutes * 60_000).toISOString();

async function prove(report) {
  await section(report, 'C0 only the person reads it, and there is one way to read it', async () => {
    const p = await one('SELECT prosecdef, proowner::regrole::text AS owner, proconfig::text AS config FROM pg_proc WHERE oid = $1::regprocedure', [V2]);
    assert.deepEqual([p.prosecdef, p.owner, /search_path=/u.test(p.config)], [true, 'postgres', true]);
    for (const [role, v2] of [['authenticated', true], ['anon', false], ['service_role', false]]) {
      const x = await one("SELECT has_function_privilege($1, $2, 'EXECUTE') AS v2, has_function_privilege($1, 'public.list_conversation_sessions_v1(integer)', 'EXECUTE') AS v1", [role, V2]);
      assert.deepEqual(x, { v2, v1: false }, role);
    }
  });

  await section(report, 'P1 every conversation is reached once, newest activity first', async () => {
    const u = await unifiedPerson(); const expected = [];
    for (let n = 0; n < 23; n += 1) { const s = await newSession(u); await exchange(u, s, `محادثة ${n}`, at(Math.floor(n / 3))); expected.push({ id: s, at: at(Math.floor(n / 3)) }); }
    expected.sort((x, y) => (x.at === y.at ? (x.id < y.id ? 1 : -1) : x.at < y.at ? 1 : -1));
    for (const limit of [4, 5, 23, 100]) assert.deepEqual((await whole(u, limit)).map((r) => r.id), expected.map((e) => e.id), `pages of ${limit}`);
    // Something said in the oldest one brings it to the top.
    const oldest = expected[expected.length - 1].id;
    await exchange(u, oldest, 'رجعت إليها');
    assert.equal((await page(u, 1))[0].id, oldest);
  });

  await section(report, 'P2 an empty conversation is not listed, and nothing is deleted', async () => {
    const u = await unifiedPerson();
    const [empty, said, named, called, noted] = [await newSession(u), await newSession(u), await newSession(u), await newSession(u), await newSession(u)];
    await turn(u, said, { content: 'كلمة' });
    await as('authenticated', u, 'SELECT public.set_conversation_session_title_v1($1, $2)', [named, 'اسم']);
    await replica(async () => {
      await q(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, end_reason, connection_epoch, created_at, connect_deadline, started_at, ended_at)
               VALUES ($1, $2, $3, $4, 'ENDED', 'USER_ENDED', 1, now() - interval '9 minutes', now() - interval '8 minutes', now() - interval '9 minutes', now())`, [randomUUID(), u, called, randomUUID()]);
      await q(RECORDING, [randomUUID(), u, noted]);
    });
    assert.deepEqual((await page(u, 100)).map((r) => r.id).sort(), [said, named, called, noted].sort());
    assert.equal(await count('SELECT count(*) FROM public.conversation_sessions WHERE id = $1', [empty]), 1);
  });

  await section(report, 'P3 what a row says', async () => {
    const u = await unifiedPerson(); const s = await newSession(u);
    await turn(u, s, { content: `  أول   ${'م'.repeat(200)} `, at: at(1) }); await turn(u, s, { content: 'ثانية', at: at(5) });
    for (const t of ['قديم', 'جديد']) await as('authenticated', u, 'SELECT public.set_conversation_session_title_v1($1, $2)', [s, t]);
    const [r] = await page(u, 10);
    assert.deepEqual([r.title, r.opening, r.last_turn_at.toISOString(), r.turn_count], ['جديد', `أول ${'م'.repeat(200)}`.slice(0, 120), at(5), 2]);
  });

  const remove = async (u, s) => assert.equal((await server("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, 'SESSION', $3)", [u, randomUUID(), s]))[0].outcome, 'DELETED');
  await section(report, 'P4 only the person\'s own, and a deleted one is gone at once', async () => {
    const [u, other] = [await unifiedPerson(), await unifiedPerson()]; const [kept, gone, theirs] = [await newSession(u), await newSession(u), await newSession(other)];
    for (const [p, s] of [[u, kept], [u, gone], [other, theirs]]) await exchange(p, s);
    assert.deepEqual((await page(other, 100)).map((r) => r.id), [theirs]);
    await refused(() => as('authenticated', null, 'SELECT * FROM public.list_conversation_sessions_v2(5)'), '42501');
    await refused(() => as('anon', null, 'SELECT * FROM public.list_conversation_sessions_v2(5)'), '42501');
    await remove(u, gone);
    assert.deepEqual((await page(u, 100)).map((r) => r.id), [kept]);
    await control(async () => {
      const { d } = await one('SELECT pg_get_functiondef($1::regprocedure) d', [V2]);
      const without = d.replace("AND NOT cognition_private.subject_barred_v1(u, 'SESSION', s.id)", '');
      assert.notEqual(without, d);
      await q(without);
      assert.deepEqual((await page(u, 100)).map((r) => r.id).sort(), [kept, gone].sort(), 'N4: without the bar it is still listed');
    });
  });

  await section(report, 'P5 a page asked for wrongly is refused', async () => {
    const u = await unifiedPerson();
    for (const args of [[null, null, null], [0, null, null], [101, null, null], [5, at(1), null], [5, null, randomUUID()]]) {
      await refused(() => as('authenticated', u, 'SELECT * FROM public.list_conversation_sessions_v2($1, $2::timestamptz, $3)', args), '22023');
    }
  });

  await section(report, 'P6 years of conversations', async () => {
    const u = await unifiedPerson();
    await replica(async () => {
      await q(`INSERT INTO public.conversation_sessions (id, user_id, status, channel, created_at) SELECT gen_random_uuid(), $1, 'IDLE', 'TEXT', '2020-01-01'::timestamptz + g * interval '8 hours' FROM generate_series(1, 2000) g`, [u]);
      await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at, created_at)
               SELECT gen_random_uuid(), s.id, $1, 'USER', 'COMPLETED', 'كلام اصطناعي', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', s.created_at, s.created_at + g * interval '1 minute'
                 FROM public.conversation_sessions s, generate_series(1, 10) g WHERE s.user_id = $1`, [u]);
    });
    await q('ANALYZE public.conversation_sessions, public.conversation_turns');
    const timed = async (before) => { const t = performance.now(); const p = await page(u, 50, before); return [performance.now() - t, p]; };
    const [first, p1] = await timed(null);
    const deep = (await rows('SELECT s.id, max(t.created_at)::text AS listed_at FROM public.conversation_sessions s JOIN public.conversation_turns t ON t.session_id = s.id WHERE s.user_id = $1 GROUP BY s.id ORDER BY 2 LIMIT 1 OFFSET 60', [u]))[0];
    const [last, p2] = await timed(deep);
    assert.deepEqual([p1.length, p2.length], [50, 50]);
    console.log(`  2,000 conversations, 20,000 messages: the first page ${first.toFixed(0)} ms, one near the end ${last.toFixed(0)} ms`);
    assert.ok(Math.max(first, last) < 2000, 'a page is not slow');
  });
}


runVerifier('0327', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0327', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await prove(report);
  await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
