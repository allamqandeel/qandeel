// Real-PostgreSQL verifier for migration 0331 (R3 WP4-B, QAN-BL-INTEL-52 (k)): the whole list of what ANDEEL remembers, a page at a time. Synthetic data only.
//   C0  default-deny; the older function is the first page of the new one
//   P1  1,230 facts in pages: each once, newest first, none missed, those of one moment never parted; what was the newest 500 is as it was
//   P2  what the person asked to forget is on no page; another person's is on none
//   N1  NEGATIVE CONTROL: pages that part one moment lose facts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, commandOf, erase, exchange, fact, finalize, newSession, one, open, q, replica, rows, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';

const V2 = 'public.server_owner_facts_v2(uuid,timestamptz,integer)';
const page = (u, before, n) => server('SELECT memory_id AS id, updated_at::text AS at FROM public.server_owner_facts_v2($1, $2, $3)', [u, before, n]);
async function all(u, n) {
  const ids = []; let before = null;
  for (let i = 0; i < 200; i += 1) { const got = await page(u, before, n); ids.push(...got.map((r) => r.id)); if (got.length < n) break; before = got.at(-1).at; }
  return ids;
}
/** Facts said over time; every tenth moment holds eight of them. */
const many = async (u, n) => replica(() => q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status, created_at, updated_at)
  SELECT gen_random_uuid(), $1, 'PERSONAL_FACT', 'حقيقة ' || i, 'USER_STATED', 0.9, 0.6, 'ACTIVE', x.at, x.at FROM generate_series(1, $2::int) i
    CROSS JOIN LATERAL (SELECT '2026-06-01'::timestamptz + (CASE WHEN i % 80 < 8 THEN i - i % 80 ELSE i END) * interval '0.000137 seconds' AS at) x`, [u, n]));
const kept = async (u) => (await rows("SELECT id FROM public.memories WHERE user_id = $1 AND status = 'ACTIVE' ORDER BY updated_at DESC, id", [u])).map((r) => r.id);

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    for (const fn of [V2, 'public.server_owner_facts_v1(uuid)']) {
      const may = Object.fromEntries(await Promise.all(['anon', 'authenticated', 'service_role'].map(async (r) => [r, (await one('SELECT has_function_privilege($1, $2, $3) AS ok', [r, fn, 'EXECUTE'])).ok])));
      assert.deepEqual(may, { anon: false, authenticated: false, service_role: true });
    }
    assert.match((await one("SELECT prosrc AS s FROM pg_proc WHERE oid = 'public.server_owner_facts_v1(uuid)'::regprocedure")).s, /server_owner_facts_v2\(p_user_id, NULL, 500\)/u);
  });

  await section(report, 'P1 every one of them', async () => {
    const u = await unifiedPerson(); await many(u, 1230); const expected = await kept(u); assert.equal(expected.length, 1230);
    for (const n of [7, 100, 500]) assert.deepEqual(await all(u, n), expected, `pages of ${n}`);
    assert.deepEqual((await server('SELECT memory_id AS id FROM public.server_owner_facts_v1($1)', [u])).map((r) => r.id), expected.slice(0, 500));
    assert.deepEqual(await page(u, '2020-01-01', 100), []);
  });

  await section(report, 'P2 never what is forgotten or another person\'s', async () => {
    const u = await unifiedPerson(); const s = await newSession(u); const f = fact(); await capture(u, s, await exchange(u, s, 'كلام'), [f]); await many(u, 150);
    const other = await unifiedPerson(); await many(other, 20);
    assert.ok((await all(u, 100)).includes(f.id));
    const s2 = await newSession(u); const asked = await exchange(u, s2, 'انسى دي'); assert.equal(await open(u, asked, 'FORGET', 'انسى دي', [f.id]), 'OPENED');
    await finalize(u, s2, await turn(u, s2, { content: 'اه', status: 'GENERATING' }), { outcome: 'FORGOTTEN', target: f.id, answers: (await commandOf(asked)).id });
    const now = await all(u, 100); assert.ok(!now.includes(f.id)); assert.equal(now.length, 150);
    const theirs = await kept(other); assert.ok(!now.some((id) => theirs.includes(id)));
    assert.deepEqual(await all(randomUUID(), 100), []);
  });

  await section(report, 'N1 NEGATIVE CONTROL: a moment that is parted loses facts', async () => {
    const u = await unifiedPerson(); await many(u, 300); const expected = await kept(u); const def = (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [V2])).d;
    try { const cut = def.replace('ROWS WITH TIES', 'ROWS ONLY'); assert.notEqual(cut, def); await q(cut); assert.ok(new Set(await all(u, 7)).size < expected.length); } finally { await q(def); }
    assert.deepEqual(await all(u, 7), expected);
  });
}

runVerifier('0331', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0331', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();

  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
