// Real-PostgreSQL verifier for migration 0292 (INTEL-SEMANTIC-REVIEW-01, ARC 2 / Stage 5): the Personal reply's ONE fenced
// read of what is held about the person, and the evaluation's content-free inventory. Synthetic data only: no provider is
// called and no text of any real conversation exists in this file. Memories, Readings, pending matters, keys and Picture
// sentences are written by the product's own commands (service_role) on 0288's / 0289's fixture: a person, a session, a turn,
// a RUNNING fenced execution with the capture effect claimed.
//
// SUPERUSER SHORTCUTS (each named where it is taken): the capture's completed_at is back-dated (0288's own shortcut); a
// synthetic vector and an index term are inserted with triggers suspended, because the worker that writes them calls a
// provider or runs in the API; one Memory that no analysis produced, a contest and the Reading opened for discussion are
// inserted the same way, because their product routes are the client's and are proven by their own verifiers.
//
//   C0  catalogue: both functions definer, postgres, STABLE, search_path pinned, service_role only; no internal executable
//   F1  malformed requests 22023; the read inside a READ ONLY transaction; UNUSABLE the moment consent is withdrawn
//   S1  the standing picture: exactly what the model judged CORE and that has not ended since; a constant of a type is never
//       read as a judgement (0.85 is `unjudged`, in the order of the person's own emphasis); USEFUL and MINOR are in neither
//   H1  the search answers on every turn in its own rank; meaning brings a key, one shared word does not; without
//       retrieval ACTIVE the word index alone answers
//   K1  a key wanted but not hit says so; a loaded key is not expanded while nothing moved and is again once something did;
//       ended knowledge is not brought by its key
//   V1  what the conversation holds: current content through the same fences - corrected (its successor, over two steps),
//       ended, expired, forgotten
//   R1  Readings: found, opened (exact version, open, recent) and held; contested marked; a retired one gone; what each rests
//       on named; nothing for being of the conversation; none when the provider is not covered
//   L1  (0296) the nearest by meaning and words together, in order, only where retrieval is ACTIVE; which messages already say a
//       Memory, by recorded origin, and never once anything else went into it; a Reading whose basis ended says so and stays
//   U1  two current facts of one single-valued slot name each other and both arrive
//   P1  a provider the consent does not name: only what analysis did not produce
//   I1  isolation: no id, key or term of another person is ever answered
//   T1  the inventory: ids and codes only; every withheld row with its reason
//   E1  the account erasure leaves nothing of this run
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9292';
const CLAIM2 = 'SELECT episode_id, user_id, session_id, attempt, material FROM public.server_claim_formation_episode_v2($1::integer, $2::integer)';
const COMPLETE2 = 'SELECT public.server_complete_formation_episode_v2($1::uuid, $2::integer, $3::jsonb, $4::jsonb) AS answer';
const READ = `SELECT public.server_personal_reply_knowledge_v1($1::uuid, $2::boolean, $3::text[], $4::real[], $5::text, $6::integer, $7::uuid[], $8::uuid[],
  $9::text[], $10::text[], $11::text) AS k`;
const INVENTORY = 'SELECT public.server_personal_reply_inventory_v1($1::uuid, $2::boolean) AS k';
const [MODEL, DIMENSIONS] = ['text-embedding-3-small', 768];
const [QUIET_MS, LEASE_MS] = [3600000, 600000];
let textInstalled = false;
let serial = 0;
let ago = 9000;   // minutes; every back-dated capture is later than the one before it

// ------------------------------------------------------------------------------------------------------------- helpers
async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** `work` inside a transaction that is always rolled back. */
async function control(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
const section = (report, name, body) => report.section(name, async () => {
  try { await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
});
const sorted = (list) => [...list].sort();
const ids = (list) => list.map((x) => x.id);
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
async function removeText() {
  if (!textInstalled) return;
  await replica(() => q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]));
  textInstalled = false;
}
const setMode = async (u, responsibility, mode) => assert.equal((await one(
  "SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'VERIFY_0292')", [u, responsibility, mode])).outcome, 'CHANGED');
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** A completed turn of the session and its RUNNING, FENCED execution at attempt 1, both effects claimed (0249's fixture). */
async function execution(u, s) {
  const [turn, id] = [randomUUID(), randomUUID()];
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
           VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'synthetic fixture turn', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp())`, [turn, s, u]);
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0292', 1)`,
  [id, randomUUID(), u, s, turn]);
  await q('INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES ($1)', [id]);
  for (const key of ['MEMORY_WRITE', 'UNDERSTANDING_CAPTURE_PROVIDER']) {
    assert.equal((await server('SELECT public.claim_post_response_intelligence_effect_v2($1, $2, 1) AS ok', [id, key]))[0].ok, true, `the fenced ${key} claim`);
  }
  return id;
}
const CAST = ['uuid[]', 'text[]', 'text[]', 'double precision[]', 'timestamptz[]', 'text[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]', 'text[]', 'text[]',
  'uuid[]', 'text[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'text[]', 'text[]', 'double precision[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]'];
const CAPTURE_PARAMS = `$1, ${CAST.map((t, i) => `$${i + 2}::${t}`).join(', ')}`;
const FORM = `SELECT public.complete_post_response_knowledge_formation_v1(${CAPTURE_PARAMS}, $30::jsonb, $31::integer) AS answer`;
/** The 29 capture arguments. `memories` are new Memories {id, content[, type, expires, subject, name, relation]}; `o.ended`
 *  ends earlier Memories, `o.correct` ([{old, id, content}]) replaces one by its successor. Nothing else is commanded. */
function captureArgs(x, memories, o = {}) {
  const temporary = (m) => m.type === 'TEMPORARY_STATE';
  const c = o.correct ?? [];
  return [x, memories.map((m) => m.id), memories.map((m) => m.type ?? 'PERSONAL_FACT'), memories.map((m) => m.content), memories.map((m) => m.importance ?? 0.65),
    memories.map((m) => m.expires ?? null), memories.map(() => null), memories.map((m) => (temporary(m) ? 'TEMPORARY' : 'CURRENT')),
    memories.map((m) => m.subject ?? 'SELF'), memories.map((m) => m.name ?? null), memories.map((m) => m.relation ?? null),
    [], [], [], [], [], [], o.ended ?? [], [], c.map((k) => k.old), c.map((k) => k.id), c.map(() => 'PERSONAL_FACT'), c.map((k) => k.content),
    c.map(() => 0.65), c.map(() => null), c.map(() => 'CURRENT'), c.map(() => null), c.map(() => null), []];
}
const newMemory = (fields = {}) => { serial += 1; return { id: randomUUID(), content: `حقيقة اصطناعية رقم ${serial} (${randomUUID().slice(0, 8)}) للاختبار.`, ...fields }; };
const formationOf = (parts = {}) => ({ readings: [], moves: [], pendingOpen: [], pendingResolved: [], pendingDropped: [], ...parts });
const readingOf = (supporting, fields = {}) => {
  serial += 1;
  return { id: randomUUID(), statement: `قراءة اصطناعية رقم ${serial}`, type: 'BEHAVIORAL', domain: 'GENERAL', supporting, contradicting: [], ...fields };
};
/** The product's own finish of a fenced execution at attempt 1 (RUNNING -> COMPLETED). */
const finish = async (x) => assert.equal((await server(
  "SELECT public.finish_post_response_intelligence_execution_v2($1, 'COMPLETED', 'COMPLETED', 'VERIFIER_0292', 1) AS ok", [x]))[0].ok, true, 'the execution is finished');
/** One finished turn of a conversation: the formation command (COMPLETED) on a real execution, then the product's finish. */
async function turn(u, s, list, formation = formationOf(), o = {}) {
  const x = await execution(u, s);
  assert.equal((await server(FORM, [...captureArgs(x, list, o), JSON.stringify(formation), 1]))[0].answer, 'COMPLETED', 'the formation command');
  await finish(x);
  return x;
}
/** BACK-DATING (superuser; replica, because the fenced-completion guard admits only the owner's fenced command): the
 *  capture effect's completed_at, and nothing else, is moved `minutes` into the past. */
async function captureAgo(x, minutes) {
  await replica(async () => assert.equal((await q(`UPDATE public.post_response_intelligence_effects SET completed_at = clock_timestamp() - make_interval(mins => $2::integer)
    WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND state = 'COMPLETED'`, [x, minutes])).rowCount, 1, 'one capture effect back-dated'));
}
/** One quiet (back-dated) turn of the person's `S` conversation. */
async function quietTurn(w, list, formation = formationOf(), o = {}) {
  const x = await turn(w.u, w.S, list, formation, o);
  ago -= 3;
  await captureAgo(x, ago);
  return x;
}
/** The one row a claim must return for the person's `S`: its identity checked. */
async function claimFor(w, attempt = 1, sql = CLAIM2) {
  const got = await server(sql, [QUIET_MS, LEASE_MS]);
  assert.equal(got.length, 1, 'the claim returns exactly one row');
  assert.deepEqual([got[0].user_id, got[0].session_id, got[0].attempt], [w.u, w.S, attempt], 'the due stretch, at this attempt');
  return got[0];
}
/** The episode v2 commit as the API calls it. `formation` / `organization` may be any JSON value. */
const complete2 = async (episode, attempt, formation, organization) =>
  (await server(COMPLETE2, [episode, attempt, JSON.stringify(formation), JSON.stringify(organization)]))[0].answer;
const orgOf = (parts = {}) => ({ keys: [], pictureDrop: [], pictureAdd: [], ...parts });
const keyOf = (memory, key, terms = []) => ({ memoryId: memory.id ?? memory, key, terms });
const sent = (sentence, memoryIds, readingIds = []) => ({ sentence, memoryIds, readingIds });
const sentence = () => { serial += 1; return `جملة اصطناعية رقم ${serial}`; };
const statusOf = async (m) => (await one('SELECT status FROM public.memories WHERE id = $1', [m.id ?? m]))?.status;
const readingRow = (id) => one('SELECT status, version FROM public.hypotheses WHERE id = $1', [id]);
/** A Reading's standing moved by the product's own formation command (a turn of the live conversation, no new Memory). */
async function moveReading(w, reading, standing) {
  const before = await readingRow(reading.id);
  await turn(w.u, w.L, [], formationOf({ moves: [{ readingId: reading.id, expectedVersion: before.version, supporting: [], contradicting: [], standing }] }));
  assert.equal((await readingRow(reading.id)).status, standing, `the Reading is ${standing}`);
}
/** A Memory replaced by its successor through the capture's own correction: the old one is SUPERSEDED. */
async function supersede(w, old) {
  const successor = newMemory();
  await turn(w.u, w.L, [], formationOf(), { correct: [{ old: old.id, ...successor }] });
  assert.deepEqual([await statusOf(old), await statusOf(successor)], ['SUPERSEDED', 'ACTIVE'], 'the correction');
  return successor;
}
/** A Memory barred by the product's own suppression command (the mark, the epoch, the OWNER_DELETION run - one commit). */
async function bar(u, memory) {
  assert.equal((await server('SELECT outcome FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4::uuid[])', [u, randomUUID(), 'MEMORY', [memory.id]]))[0].outcome, 'SUPPRESSED');
  assert.deepEqual(await rows("SELECT reason FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'MEMORY' AND subject_id = $2", [u, memory.id]),
    [{ reason: 'OWNER_DELETION' }], 'the mark');
}
const ACTIVE = { READING_FORMATION: 'ACTIVE', PICTURE: 'ACTIVE', RETRIEVAL: 'ACTIVE' };
async function person(modes = ACTIVE) {
  await installText();
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  assert.equal((await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [id, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  for (const [responsibility, mode] of Object.entries(modes)) await setMode(id, responsibility, mode);
  return id;
}
/** A person with a live conversation `L` (never due) and one, `S`, whose turns are back-dated (each organization pass). */
async function world(modes = ACTIVE) {
  const u = await person(modes);
  return { u, L: await newSession(u), S: await newSession(u) };
}
/** New Memories of the person through the capture's own command. */
async function capture(w, list, formation = formationOf()) { await turn(w.u, w.L, list, formation); return list; }
/** One organization pass whose keys / sentences are given; its stretch is two new Memories. */
async function organize(w, organization) {
  await quietTurn(w, [newMemory({ importance: 0.6 }), newMemory({ importance: 0.6 })]);
  const g = await claimFor(w);
  assert.equal(await complete2(g.episode_id, g.attempt, formationOf(), organization), 'COMPLETED', 'the organization commit');
}
const axis = (n) => Array.from({ length: DIMENSIONS }, (_, i) => (i === n ? 1 : 0));
/** A vector between axis n (mostly) and axis m: near n, never equal to it. */
const near = (n, m) => Array.from({ length: DIMENSIONS }, (_, i) => (i === n ? 0.95 : i === m ? 0.3 : 0));
async function vector(u, kind, id, values) {
  await replica(async () => assert.equal((await q(`INSERT INTO cognition_private.knowledge_embeddings
      (user_id, item_kind, item_id, memory_id, hypothesis_id, embedding_model, dimensions, text_format, content_sha256, embedding)
    SELECT $1, i.item_kind, i.item_id, CASE WHEN i.item_kind = 'MEMORY_ITEM' THEN i.item_id END, CASE WHEN i.item_kind = 'READING' THEN i.item_id END, $4, $5, 1, i.content_sha256,
           $6::real[]::extensions.vector FROM cognition_private.unbarred_knowledge_items_v1($1) i WHERE i.item_kind = $2 AND i.item_id = $3`,
  [u, kind, id, MODEL, DIMENSIONS, values])).rowCount, 1, 'one vector'));
}
const term = (u, memory, word) => replica(() => q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [memory.id, u, word]));
const args = (u, p = {}) => [u, p.covered ?? true, p.terms ?? [], p.query ?? null, p.query ? MODEL : null, p.query ? DIMENSIONS : null, p.retained ?? [], p.readings ?? [], p.loaded ?? [], p.wanted ?? [],
  p.known ?? null];
const read = async (u, p = {}) => (await server(READ, args(u, p)))[0].k;
const inventory = async (u, covered = true) => (await server(INVENTORY, [u, covered]))[0].k;
const itemOf = (k, m) => k.items.find((x) => x.id === (m.id ?? m));
const keyIn = (k, key) => k.keys.find((x) => x.key === key);
const bundleIn = (k, key) => k.bundles.find((x) => x.key === key)?.ids;
async function refused(work, code, label) {
  await q('BEGIN');
  let seen = null;
  try { await work(); } catch (e) { seen = e.code; }
  await q('ROLLBACK');
  await q('RESET ROLE');
  assert.equal(seen, code, label);
}

async function catalogue(report) {
  await section(report, 'C0 both functions are STABLE definers of postgres, service_role only; no application role executes an internal', async () => {
    assert.deepEqual(await rows(`SELECT p.proname AS f, pg_get_function_result(p.oid) AS r, p.provolatile AS vol, p.prosecdef AS d, pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS s, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an,
        EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0) AS pub
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('server_personal_reply_knowledge_v1', 'server_personal_reply_inventory_v1') ORDER BY p.proname`),
    ['server_personal_reply_inventory_v1', 'server_personal_reply_knowledge_v1'].map((f) => ({ f, r: 'jsonb', vol: 's', d: true, o: 'postgres', cfg: ['search_path=""'], s: true, au: false, an: false, pub: false })));
    assert.deepEqual(await rows(`SELECT r.rolname, p.proname FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), []);
  });
}

async function fences(report) {
  await section(report, 'F1 malformed requests are 22023; the read runs READ ONLY; a withdrawn consent answers UNUSABLE and nothing else', async () => {
    const w = await world();
    await capture(w, [newMemory({ importance: 0.9 })]);
    const bad = { 'a missing answer on the provider': [1, null], '33 terms': [2, Array.from({ length: 33 }, (_, i) => `t${i}`)], 'a vector without its model': [3, axis(1)], '17 wanted keys': [9, Array.from({ length: 17 }, (_, i) => `k${i}`)],
      'no retained list': [6, null] };
    for (const [label, [at, value]] of Object.entries(bad)) {
      await refused(() => server(READ, args(w.u).map((x, i) => (i === at ? value : x))), '22023', label);
    }
    await q('BEGIN READ ONLY');
    try { assert.equal((await read(w.u)).state, 'ANSWERED'); } finally { await q('ROLLBACK'); await q('RESET ROLE'); }
    assert.equal((await server('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [w.u, randomUUID()]))[0].outcome, 'WITHDRAWN');
    assert.deepEqual(await read(w.u), { state: 'UNUSABLE' });
    const left = await inventory(w.u);
    assert.deepEqual([left.memories, left.withheld.map((x) => x.reason)], [[], ['CONSENT']]);
  });
}

async function standing(report) {
  await section(report, 'S1 the standing picture is what the model judged CORE and has not ended since; a constant of a type is never a judgement', async () => {
    const w = await world();
    const [core, over, useful, minor, goal, said] = await capture(w, [newMemory({ importance: 0.9 }), newMemory({ importance: 0.9 }), newMemory({ importance: 0.6 }), newMemory({ importance: 0.3 }),
      newMemory({ importance: 0.85, type: 'GOAL' }), newMemory({ importance: 0.65 })]);
    await turn(w.u, w.L, [], formationOf(), { ended: [over.id] });
    const k = await read(w.u);
    assert.deepEqual(k.core, [core.id], 'an ended judgement no longer places it');
    assert.deepEqual(sorted(k.unjudged), sorted([goal.id, said.id]));
    for (const m of [over, useful, minor]) assert.equal(itemOf(k, m), undefined, 'and nothing else is named');
    assert.deepEqual(k.found, []);
    await replica(() => q('UPDATE public.memory_retrieval_profiles SET restated_count = 3 WHERE memory_id = $1', [said.id]));
    assert.deepEqual((await read(w.u)).unjudged, [said.id, goal.id], 'the person\'s own emphasis first, whatever the type');
    const item = itemOf(k, core);
    // 0311 (declared) says beside it when it was first said and ended, whether it has passed, and what it took the place of.
    assert.deepEqual(Object.keys(item).filter((key) => !['setAside', 'firstSaidAt', 'endedAt', 'passed', 'before'].includes(key)).sort() /* 0305 (declared) says beside it whether it is set aside */, ['awaited', 'confirmed', 'content', 'createdAt', 'ended', 'expiresAt', 'id', 'lastStatedAt', 'mates', 'personName', 'personRelation', 'saidIn', 'source', 'subject', 'temporal', 'v']);
    assert.deepEqual([item.content, item.subject, item.temporal, item.ended], [core.content, 'SELF', 'CURRENT', false]);
  });
}

async function search(report) {
  await section(report, 'H1 the search answers in its own rank; meaning brings a key, one shared word does not; without retrieval ACTIVE the word index alone answers', async () => {
    const w = await world();
    const list = await capture(w, Array.from({ length: 6 }, () => newMemory({ importance: 0.6 })));
    const [near0, worded, sibling] = list;
    await organize(w, orgOf({ keys: [keyOf(near0, 'job'), keyOf(sibling, 'job'), keyOf(worded, 'home')] }));
    for (const [i, m] of list.entries()) await vector(w.u, 'MEMORY_ITEM', m.id, axis(i));
    await term(w.u, worded, 'zeta');
    const k = await read(w.u, { terms: ['zeta'], query: near(0, 5) });
    assert.equal(k.search, 'HYBRID');
    assert.deepEqual(sorted(k.found), sorted([near0.id, worded.id]));
    assert.deepEqual([keyIn(k, 'job'), keyIn(k, 'home')], [{ key: 'job', hit: true }, undefined], 'meaning brings its key; a shared word does not');
    assert.deepEqual(sorted(bundleIn(k, 'job')), sorted([near0.id, sibling.id]));
    assert.ok(itemOf(k, sibling), 'a Memory brought by a key arrives with its content');
    const wordless = await read(w.u, { terms: ['zeta'] });
    assert.deepEqual([wordless.found, wordless.keys], [[worded.id], []]);
    assert.deepEqual([(await read(w.u)).found, (await read(w.u)).search], [[], 'HYBRID'], 'no word and no vector: nothing is found');

    const plain = await world({ READING_FORMATION: 'ACTIVE' });
    const [one1, two] = await capture(plain, [newMemory({ importance: 0.6 }), newMemory({ importance: 0.6 })]);
    await term(plain.u, one1, 'alpha'); await term(plain.u, two, 'alpha'); await term(plain.u, two, 'beta');
    const words = await read(plain.u, { terms: ['alpha', 'beta'], query: axis(0) });
    assert.deepEqual([words.search, words.organized, words.found, words.keys, words.picture], ['WORDS', false, [two.id, one1.id], [], []]);
  });
}

async function keys(report) {
  await section(report, 'K1 a wanted key says it was not hit; a loaded one is expanded again only once something moved; ended knowledge does not come by its key', async () => {
    const w = await world();
    const [m1, m2, old] = await capture(w, [newMemory({ importance: 0.6 }), newMemory({ importance: 0.6 }), newMemory({ importance: 0.6 })]);
    await organize(w, orgOf({ keys: [keyOf(m1, 'job'), keyOf(m2, 'job'), keyOf(old, 'job')] }));
    await turn(w.u, w.L, [], formationOf(), { ended: [old.id] });
    const first = await read(w.u, { wanted: ['job', 'unknown key'] });
    assert.deepEqual(first.keys, [{ key: 'job', hit: false }]);
    assert.deepEqual(sorted(bundleIn(first, 'job')), sorted([m1.id, m2.id]));
    const same = await read(w.u, { wanted: ['job'], loaded: ['job'], retained: [m1.id, m2.id], known: first.version });
    assert.deepEqual([same.changed, same.bundles, sorted(same.retained)], [false, [], sorted([m1.id, m2.id])], 'nothing moved: not expanded, its Memories come back as held');
    assert.ok(itemOf(same, m1) && itemOf(same, m2), 'as current content');
    await capture(w, [newMemory({ importance: 0.6 })]);
    const moved = await read(w.u, { wanted: ['job'], loaded: ['job'], known: first.version });
    assert.deepEqual([moved.changed, sorted(bundleIn(moved, 'job'))], [true, sorted([m1.id, m2.id])]);
  });
}

async function held(report) {
  await section(report, 'V1 what the conversation holds comes back as current content or not at all: corrected (over two steps), ended, expired, forgotten', async () => {
    const w = await world();
    const [corrected, ended, expired, forgotten, kept] = await capture(w, [newMemory(), newMemory(), newMemory(), newMemory(), newMemory()]);
    const retained = [corrected, ended, expired, forgotten, kept].map((m) => m.id);
    const before = await read(w.u, { retained });
    assert.deepEqual([sorted(before.retained), before.replaced], [sorted(retained), []]);
    const last = await supersede(w, await supersede(w, corrected));
    await turn(w.u, w.L, [], formationOf(), { ended: [ended.id] });
    await replica(() => q("UPDATE public.memories SET expires_at = created_at + interval '1 microsecond' WHERE id = $1", [expired.id]));
    await bar(w.u, forgotten);
    const now = await read(w.u, { retained });
    // RE-ANCHORED by ISR-01 Stage 7 (0311, D3 / CA-S7-03; declared): what has passed comes back too, marked as what has passed.
    const [{ growth }] = await rows("SELECT to_regprocedure('cognition_private.first_said_at_v1(uuid,uuid)') IS NOT NULL AS growth");
    assert.deepEqual(sorted(now.retained), sorted([last.id, ended.id, kept.id, ...(growth ? [expired.id] : [])]));
    if (growth) assert.deepEqual([itemOf(now, expired).passed, itemOf(now, kept).passed], [true, false]);
    assert.deepEqual(now.replaced, [{ from: corrected.id, to: last.id }]);
    assert.equal(itemOf(now, last).content, last.content);
    assert.equal(itemOf(now, ended).ended, true);
    assert.notEqual(itemOf(now, ended).v, itemOf(before, ended).v, 'its version moved');
    assert.equal(itemOf(now, kept).v, itemOf(before, kept).v, 'an untouched one did not');
    for (const m of growth ? [corrected, forgotten] : [corrected, expired, forgotten]) assert.equal(itemOf(now, m), undefined);
    assert.ok(!JSON.stringify(now).includes(forgotten.content), 'a forgotten statement is nowhere in the answer');
  });
}

async function readings(report) {
  await section(report, 'R1 Readings: found, opened and held; contested marked; what each rests on named; none for being of the conversation; a retired one gone', async () => {
    const w = await world();
    const [m1, m2] = [newMemory({ importance: 0.6 }), newMemory({ importance: 0.6 })];
    const [found, opened, idle] = [readingOf([m1.id, m2.id]), readingOf([m1.id]), readingOf([m2.id])];
    await capture(w, [m1, m2], formationOf({ readings: [found] }));
    for (const r of [opened, idle]) await capture(w, [], formationOf({ readings: [r] }));
    for (const [i, r] of [found, opened, idle].entries()) await vector(w.u, 'READING', r.id, axis(i));
    const k = await read(w.u, { query: near(0, 5) });
    assert.deepEqual([k.foundReadings, ids(k.readings)], [[found.id], [found.id]], 'the others are of the same conversation and are not supplied for it');
    assert.deepEqual([k.readings[0].statement, sorted(k.readings[0].rests), k.readings[0].opened, k.readings[0].contested], [found.statement, sorted([m1.id, m2.id]), false, false]);
    assert.ok(itemOf(k, m1) && itemOf(k, m2), 'what it rests on arrives with it');
    const focus = (version, minutes) => replica(() => q(`INSERT INTO public.understanding_discussion_focus (user_id, hypothesis_id, hypothesis_version, opened_at)
      VALUES ($1, $2, $3, clock_timestamp() - make_interval(mins => $4::integer)) ON CONFLICT (user_id) DO UPDATE SET hypothesis_version = excluded.hypothesis_version, opened_at = excluded.opened_at`, [w.u, opened.id, version, minutes]));
    const { version } = await readingRow(opened.id);
    await focus(version, 1);
    assert.deepEqual((await read(w.u)).readings.map((r) => [r.id, r.opened]), [[opened.id, true]]);
    await focus(version + 1, 1);
    assert.deepEqual((await read(w.u)).readings, [], 'another version is not the one the person opened');
    await focus(version, 31);
    assert.deepEqual((await read(w.u)).readings, [], 'nor one opened long ago');
    await replica(() => q(`INSERT INTO public.understanding_contests (id, user_id, hypothesis_id, command_id, contested_version, lifecycle, reevaluation_before_status, reevaluation_after_status,
      reevaluation_after_version, confidence_evaluation_id, created_at) VALUES (gen_random_uuid(), $1, $2, gen_random_uuid(), 1, 'UNDER_REVIEW', 'ACTIVE', 'MIXED', 2, gen_random_uuid(), clock_timestamp())`, [w.u, idle.id]));
    assert.deepEqual((await read(w.u, { readings: [idle.id] })).readings.map((r) => [r.id, r.contested]), [[idle.id, true]]);
    await moveReading(w, idle, 'RETIRED');
    assert.deepEqual((await read(w.u, { readings: [idle.id, found.id] })).readings.map((r) => r.id), [found.id]);
    const uncovered = await read(w.u, { covered: false, readings: [found.id], query: near(0, 5) });
    assert.deepEqual([uncovered.readings, uncovered.foundReadings], [[], []]);
  });
}

async function slots(report) {
  await section(report, 'U1 two current facts of one single-valued slot name each other and both arrive; an ended one is no mate', async () => {
    const w = await world();
    const [a1, b1, c1] = await capture(w, [newMemory({ importance: 0.6 }), newMemory({ importance: 0.6 }), newMemory({ importance: 0.6 })]);
    await replica(() => q("UPDATE public.memory_retrieval_profiles SET slot = 'RESIDENCE' WHERE memory_id = ANY ($1::uuid[])", [[a1.id, b1.id, c1.id]]));
    await turn(w.u, w.L, [], formationOf(), { ended: [c1.id] });
    const k = await read(w.u, { retained: [a1.id] });
    assert.deepEqual([k.retained, itemOf(k, a1).mates, itemOf(k, b1).mates, itemOf(k, c1)], [[a1.id], [b1.id], [a1.id], undefined]);
  });
}

async function uncovered(report) {
  await section(report, 'P1 a provider the consent does not name is given only what analysis did not produce', async () => {
    const w = await world();
    const [analysed] = await capture(w, [newMemory({ importance: 0.9 })]);
    await organize(w, orgOf({ keys: [keyOf(analysed, 'job')], pictureAdd: [sent(sentence(), [analysed.id])] }));
    const explicit = randomUUID();
    await replica(() => q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status) VALUES ($1, $2, 'PERSONAL_FACT', 'حقيقة صريحة اصطناعية', 'USER_STATED', 1, 0.65, 'ACTIVE')`, [explicit, w.u]));
    await term(w.u, { id: explicit }, 'alpha'); await term(w.u, analysed, 'alpha');
    const covered = await read(w.u, { terms: ['alpha'], wanted: ['job'] });
    assert.ok(covered.picture.length === 1 && covered.core.length === 1 && covered.keys.length === 1);
    const k = await read(w.u, { covered: false, terms: ['alpha'], wanted: ['job'], retained: [analysed.id], query: axis(0) });
    assert.deepEqual([k.search, k.organized, k.found, k.core, k.unjudged, k.retained, k.keys, k.picture, ids(k.items)], ['WORDS', false, [explicit], [], [explicit], [], [], [], [explicit]]);
  });
}

async function isolation(report) {
  await section(report, 'I1 no id, key or term of another person is ever answered', async () => {
    const [A, B] = [await world(), await world()];
    const theirs = newMemory({ importance: 0.9 });
    const reading = readingOf([theirs.id]);
    await capture(A, [theirs], formationOf({ readings: [reading] }));
    await organize(A, orgOf({ keys: [keyOf(theirs, 'job')], pictureAdd: [sent(sentence(), [theirs.id])] }));
    await term(A.u, theirs, 'alpha');
    await vector(A.u, 'MEMORY_ITEM', theirs.id, axis(0));
    const k = await read(B.u, { terms: ['alpha'], query: axis(0), retained: [theirs.id], readings: [reading.id], wanted: ['job'], loaded: ['job'] });
    for (const part of ['items', 'readings', 'picture', 'core', 'unjudged', 'found', 'foundReadings', 'retained', 'replaced', 'keys', 'bundles']) assert.deepEqual(k[part], [], part);
    assert.deepEqual((await inventory(B.u)).withheld, []);
  });
}

async function evaluation(report) {
  await section(report, 'T1 the inventory names ids and codes only, every withheld row with its reason', async () => {
    const w = await world();
    const [ok, forgotten, expired] = await capture(w, [newMemory(), newMemory(), newMemory()]);
    const reading = readingOf([ok.id]);
    await capture(w, [], formationOf({ readings: [reading] }));
    await bar(w.u, forgotten);
    await replica(() => q("UPDATE public.memories SET expires_at = created_at + interval '1 microsecond' WHERE id = $1", [expired.id]));
    const k = await inventory(w.u);
    // RE-ANCHORED by ISR-01 Stage 7 (0311; declared): what has passed is available, so it is listed and no longer withheld.
    const [{ growth }] = await rows("SELECT to_regprocedure('cognition_private.first_said_at_v1(uuid,uuid)') IS NOT NULL AS growth");
    assert.deepEqual([sorted(k.memories), k.readings], [sorted(growth ? [ok.id, expired.id] : [ok.id]), [reading.id]]);
    const reasons = new Map(k.withheld.map((x) => [x.id, x.reason]));
    assert.deepEqual([reasons.get(expired.id), reasons.get(forgotten.id)], [growth ? undefined : 'EXPIRED', 'FENCE']);
    const text = JSON.stringify(k);
    for (const m of [ok, forgotten, expired]) assert.ok(!text.includes(m.content), 'no statement');
    assert.ok(!text.includes(reading.statement), 'no statement');
    const none = await inventory(w.u, false);
    assert.deepEqual([none.memories, none.readings, none.withheld.filter((x) => x.reason === 'NOT_COVERED').map((x) => x.kind).sort()], [[], [], growth ? ['MEMORY', 'MEMORY', 'READING'] : ['MEMORY', 'READING']]);
  });
}

async function lean(report) {
  await section(report, 'L1 (0296) nearest by meaning and words together; a Memory names the messages that say it only while they alone do; a changed basis is told, never acted on', async () => {
    const w = await world();
    const list = await capture(w, Array.from({ length: 6 }, () => newMemory({ importance: 0.6 })));
    const [meant, worded, common, other] = list;
    for (const [i, m] of list.entries()) await vector(w.u, 'MEMORY_ITEM', m.id, axis(i));
    await term(w.u, worded, 'rare'); for (const m of [worded, common, other]) await term(w.u, m, 'common');
    const k = await read(w.u, { terms: ['rare', 'common'], query: near(0, 5) });
    assert.deepEqual(sorted(k.nearest.slice(0, 2)), sorted([meant.id, worded.id]), 'the nearest in meaning and the rare word lead');
    assert.ok(!k.nearest.slice(0, 2).includes(common.id), 'a word many Memories carry says little');
    assert.ok(k.nearest.every((id) => itemOf(k, id)), 'each with its content');
    assert.deepEqual((await read(w.u)).nearest, [], 'no word and no vector: no order to give');
    const plain = await world({ READING_FORMATION: 'ACTIVE' });
    const [p] = await capture(plain, [newMemory()]); await term(plain.u, p, 'rare');
    assert.deepEqual((await read(plain.u, { terms: ['rare'] })).nearest, [], 'not where the person\'s retrieval is not ACTIVE');

    const [said, again, wrong, merged] = await capture(w, [newMemory(), newMemory(), newMemory(), newMemory()]);
    const retained = [said, again, wrong, merged].map((m) => m.id);
    const origin = (await one(`SELECT encode(sha256(convert_to(t.content, 'UTF8')), 'hex') AS d FROM public.memory_subject_attributions s JOIN public.post_response_intelligence_executions x ON x.id = s.execution_id
      JOIN public.conversation_turns t ON t.id = x.source_turn_id WHERE s.memory_id = $1`, [said.id])).d;
    const before = await read(w.u, { retained });
    for (const m of [said, again, wrong, merged]) assert.deepEqual(itemOf(before, m).saidIn, [origin]);
    const successor = await supersede(w, wrong);
    await replica(() => q('UPDATE public.memory_retrieval_profiles SET restated_count = 1 WHERE memory_id = $1', [again.id]));
    await replica(() => q('INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_memory_id) VALUES ($1, $2, $3)', [merged.id, w.u, said.id]));
    const after = await read(w.u, { retained });
    assert.deepEqual(itemOf(after, said).saidIn, [origin]);
    for (const [m, why] of [[again, 'restated since'], [successor, 'a correction'], [merged, 'formed from another Memory']]) assert.equal(itemOf(after, m).saidIn, null, why);

    const [b1, b2] = await capture(w, [newMemory({ importance: 0.6 }), newMemory({ importance: 0.6 })]);
    const r = readingOf([b1.id, b2.id]);
    await capture(w, [], formationOf({ readings: [r] }));
    await vector(w.u, 'READING', r.id, axis(40));
    const reading = async () => (await read(w.u, { query: near(40, 41) })).readings.find((x) => x.id === r.id);
    assert.equal((await reading()).basisChanged, false);
    const { status } = await readingRow(r.id);
    await turn(w.u, w.L, [], formationOf(), { ended: [b1.id] });
    assert.equal((await reading()).basisChanged, true, 'told');
    assert.equal((await readingRow(r.id)).status, status, 'and the Reading keeps its standing');
  });
}

async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await count('SELECT count(*) FROM public.memories WHERE user_id = $1', [u]), 0, `${label}: no Memory remains`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

runVerifier('0292', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the verifier runs on a database whose catalogue is empty');
  const report = createScenarioReport('0292', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  for (const [stage, run] of [['catalogue', catalogue], ['fences', fences], ['standing', standing], ['search', search], ['keys', keys], ['held', held], ['readings', readings], ['lean', lean], ['slots', slots],
    ['uncovered', uncovered], ['isolation', isolation], ['inventory', evaluation]]) { setStage(stage); await run(report); }
  setStage('account');
  await section(report, 'E1 the account erasure leaves nothing of this run', async () => { await erase(); await removeText(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try {
    await q('ROLLBACK').catch(() => undefined);
    await q('RESET ROLE').catch(() => undefined);
    await erase('cleanup'); await removeText();
  } finally {
    await a.end().catch(() => undefined);
  }
});
