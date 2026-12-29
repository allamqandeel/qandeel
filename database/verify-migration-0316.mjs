// Real-PostgreSQL verifier for migration 0316 (Protection & Memory Control Completion, part 1; QAN-BL-MATCH-07). Synthetic keys only.
//   C0  catalogue: the claim is the server's alone; the first form is the second with every kind
//   F1  with 100 older recordings due, a photo is taken in the very next turn, and so are the oldest recordings
//   F2  a kind whose store is not there is never taken: its attempts, its due time and its lease stay as they were, and it is taken once the store is there
//   F3  what one kind does not use is there for the others; within a kind the oldest go first; nothing not yet due, and nothing leased, is taken
//   F4  two workers at once take no key twice, and a lapsed lease is taken again
//   F5  a wrong kind, limit or lease is refused, and nothing is leased by it
//   N1  NEGATIVE CONTROL: with the oldest first whatever their kind, as it was, the photo waits
import assert from 'node:assert/strict';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const [a, b] = [0, 1].map(() => new pg.Client({ connectionString: process.env.DATABASE_URL }));
const rows = async (sql, v = [], on = a) => (await on.query(sql, v)).rows;
const QUEUE = 'introduction_sharing_private.media_erasure_queue';
const ALL = ['intro-media', 'voice-note', 'voice-call', 'voice-reply'];
const put = async (kind, n, minutes) => (await rows(`INSERT INTO ${QUEUE} (storage_key, not_before)
  SELECT $1 || '/' || gen_random_uuid(), clock_timestamp() - make_interval(mins => $3) - i * interval '1 second' FROM generate_series(1, $2) i RETURNING storage_key`, [kind, n, minutes])).map((r) => r.storage_key);
const claim = async (kinds = ALL, limit = 25, on = a) => (await rows('SELECT * FROM public.server_claim_media_erasures_v2($1, 60, $2)', [limit, kinds], on)).map((r) => r.storage_key);
const of = (keys, kind) => keys.filter((k) => k.startsWith(`${kind}/`));
const stateOf = (keys) => rows(`SELECT storage_key, not_before, attempts, lease_id, lease_until FROM ${QUEUE} WHERE storage_key = ANY ($1::text[]) ORDER BY 1`, [keys]);
const refused = async (work) => { await a.query('SAVEPOINT s'); await assert.rejects(work, (e) => e.code === '22023'); await a.query('ROLLBACK TO SAVEPOINT s'); };

runVerifier('0316', async (setStage) => {
  await a.connect(); await b.connect();
  const report = createScenarioReport('0316', { query: (...x) => a.query(...x) });
  /** Every scenario is a transaction of its own on an empty queue, and leaves nothing. */
  const section = (name, body) => report.section(name, async () => {
    await a.query('BEGIN');
    try { await a.query(`DELETE FROM ${QUEUE}`); await body(); } finally { await a.query('ROLLBACK'); }
  });
  setStage('scenarios');
  await section('C0 the claim is the server\'s alone, and the first form is the second with every kind', async () => {
    for (const fn of ['public.server_claim_media_erasures_v2(integer,integer,text[])', 'public.server_claim_introduction_media_erasures_v1(integer,integer)']) {
      const [p] = await rows(`SELECT prosecdef, proconfig, has_function_privilege('service_role', oid, 'EXECUTE') s, has_function_privilege('authenticated', oid, 'EXECUTE') u, has_function_privilege('anon', oid, 'EXECUTE') n
        FROM pg_proc WHERE oid = $1::regprocedure`, [fn]);
      assert.deepEqual([p.prosecdef, p.proconfig, p.s, p.u, p.n], [true, ['search_path=""'], true, false, false], fn);
    }
    const [{ list }] = await rows("SELECT pg_get_constraintdef(oid) AS list FROM pg_constraint WHERE conname = 'media_erasure_queue_key_check'");
    assert.ok(list.includes(`(${ALL.join('|')})`), 'the kinds it knows are the kinds the queue may hold');
    const keys = [...await put('voice-call', 30, 5), ...await put('intro-media', 1, 1)];
    const taken = (await rows('SELECT storage_key FROM public.server_claim_introduction_media_erasures_v1(25, 60)')).map((r) => r.storage_key);
    assert.equal(taken.length, 25); assert.ok(taken.includes(keys.at(-1)));
  });
  await section('F1 with 100 older recordings due, the photo is taken in the very next turn, and the oldest recordings with it', async () => {
    const old = await put('voice-call', 100, 60); const [photo] = await put('intro-media', 1, 0);
    const taken = await claim();
    assert.equal(taken.length, 25); assert.ok(taken.includes(photo));
    assert.deepEqual(of(taken, 'voice-call').sort(), old.slice(-24).sort(), 'the 24 oldest recordings');
  });
  await section('F2 a kind whose store is not there is left exactly as it was, and taken once the store is there', async () => {
    const old = await put('voice-call', 100, 60); const [photo] = await put('intro-media', 1, 0);
    const before = await stateOf(old);
    assert.deepEqual(await claim(['intro-media']), [photo]);
    assert.deepEqual(await claim(['intro-media']), [], 'and the turn after finds nothing');
    assert.deepEqual(await stateOf(old), before);
    assert.equal((await claim()).length, 25);
  });
  await section('F3 the share a kind does not use is there for the others; oldest first; nothing before its time', async () => {
    const calls = await put('voice-call', 40, 30); const notes = await put('voice-note', 3, 1); const photos = await put('intro-media', 40, 2); const later = await put('voice-reply', 5, -10);
    const taken = await claim();
    assert.deepEqual([taken.length, of(taken, 'voice-note').length, of(taken, 'voice-call').length, of(taken, 'intro-media').length], [25, 3, 11, 11]);
    assert.deepEqual(of(taken, 'intro-media').sort(), photos.slice(-11).sort());
    assert.deepEqual(of(taken, 'voice-call').sort(), calls.slice(-11).sort());
    assert.deepEqual(of(taken, 'voice-note').sort(), notes.sort());
    const again = await claim();
    assert.equal(again.filter((k) => taken.includes(k) || later.includes(k)).length, 0);
    assert.equal((await claim(ALL, 200)).length, 83 - 50, 'every due key is reached');
  });
  await report.section('F4 two workers at once take no key twice, and a lapsed lease is taken again', async () => {
    const keys = [...await put('voice-note', 30, 9), ...await put('intro-media', 5, 1)];
    await a.query('BEGIN'); await b.query('BEGIN');
    const first = await claim(ALL, 10, a); const second = await claim(ALL, 10, b);
    await a.query('COMMIT'); await b.query('COMMIT');
    const third = await claim(ALL, 200, b);
    const mine = [...first, ...second, ...third].filter((k) => keys.includes(k));
    assert.deepEqual([first.length, new Set(mine).size, mine.length], [10, 35, 35]);
    await a.query(`UPDATE ${QUEUE} SET lease_until = clock_timestamp() - interval '1 second' WHERE storage_key = $1`, [keys[0]]);
    assert.deepEqual((await claim(ALL, 200)).filter((k) => keys.includes(k)), [keys[0]]);
  });
  await section('F5 a wrong kind, limit or lease is refused, and nothing is leased by it', async () => {
    const keys = await put('intro-media', 2, 1);
    for (const bad of [[25, 60, ['photos']], [25, 60, null], [0, 60, ALL], [201, 60, ALL], [25, 4, ALL]]) await refused(() => a.query('SELECT * FROM public.server_claim_media_erasures_v2($1, $2, $3)', bad));
    assert.deepEqual(await claim([]), []);
    assert.ok((await stateOf(keys)).every((r) => r.lease_id === null));
  });
  await section('N1 NEGATIVE CONTROL: the oldest first whatever their kind, as it was, leaves the photo waiting', async () => {
    const [{ body }] = await rows("SELECT replace(pg_get_functiondef('public.server_claim_media_erasures_v2(integer,integer,text[])'::regprocedure), 'ORDER BY d.place, d.not_before', 'ORDER BY d.not_before') AS body");
    await a.query(body);
    await put('voice-call', 100, 60); const [photo] = await put('intro-media', 1, 0);
    assert.ok(!(await claim()).includes(photo));
  });
  report.print();
  report.assertAllPassed();
}, async () => { for (const c of [a, b]) { await c.query('ROLLBACK').catch(() => undefined); await c.end().catch(() => undefined); } });
