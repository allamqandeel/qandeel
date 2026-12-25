// Real-PostgreSQL verifier for migration 0289 (INTEL-SEMANTIC-REVIEW-01, ARC 2 / Stage 4, Step 3: Knowledge Organization
// and the Active Knowledge Context): the context keys, the Personal Picture, the second version of the two episode
// commands, the reply's one fenced read per turn, and the erasure of all of it. Synthetic data only: no provider is called
// and no text of any real conversation exists in this file. Every Memory, Reading, pending matter, key and sentence is
// written by the product's own commands as the API calls them (service_role) on a real fixture: a person, a session, a
// turn, a RUNNING fenced execution at attempt 1 with MEMORY_WRITE and the capture effect claimed (0288's fixture).
//
// SUPERUSER SHORTCUTS (each named where it is taken; nothing else is written around the product):
//   * "quiet" is made by back-dating ONE column, post_response_intelligence_effects.completed_at of the capture effect
//     (0288's own shortcut); an expired lease (K1 only) by back-dating formation_episodes.lease_until
//   * T1's fixture: one public.conversation_threads row a person, inserted with the triggers suspended
//   * E1: the residue rows (a sentence, a key) are inserted directly; a due consent erasure is made by back-dating
//     consent_heads (0286's own shortcut); cognition_private.erasure_remaining_v1 / erase_knowledge_organization_v1 are
//     read / called directly where a run can no longer be stepped
//   * the reads of cognition_private tables and of personal_picture_valid_v1 (no application role may read them)
//
//   C0  catalogue: the two tables (postgres, RLS on, no policy, no application privilege, their keys and CHECKs, both
//       ACCOUNT_CASCADE in the erasure coverage registry); the three public functions (definer, postgres, search_path
//       pinned, service_role only; the read STABLE); the nine internals and every cognition_private function executable
//       by no application role; the erasure step and its residue check carry this migration's edit and 0286's; no
//       organization function names a topic table; an application role is refused on the tables and (anon /
//       authenticated) on the functions
//   K1  keys through the episode v2 commands: the claim is v1's row plus picture / keys / vocabulary; the commit is
//       COMPLETED, the episode DONE, the keys normalised; a repeat is not duplicated; a fifth key is skipped; another
//       person's Memory, a non-ACTIVE Memory and an unknown id are skipped; the NEXT claim shows the keys and vocabulary
//   P1  the Personal Picture: a sentence on live Memories (and a standing Reading) is stored and valid; a sentence one
//       item of which does not stand is not kept; pictureDrop removes only the named sentence of its own person; then
//       invalidation, each alone: (a) the Memory ended, (b) the Memory no longer ACTIVE, (c) the Memory barred, (d) the
//       Reading RETIRED - not valid and not served at once, physically removed at the next organization commit
//   P2  at most 12 sentences a person (the cap is on the live count: a drop makes room in the same commit)
//   S1  shape: every malformed organization raises 22023 INVALID_KNOWLEDGE_ORGANIZATION, writes nothing (the formation
//       neither) and leaves the episode CLAIMED; the bounds themselves are admitted; the vocabulary holds at most 30 keys
//   S2  a key that is only whitespace (a tab, a newline) is an EMPTY key: refused like '' and '   '. (What it guards: a
//       key the shape check admits and the writer empties must not reach the table's CHECK as a 23514 that rolls the
//       whole commit back - the check and the writer read a key by ONE text rule.)
//   S3  a sentence that is only whitespace (a tab, a newline, both) is an EMPTY sentence: refused, nothing written. (P1
//       holds the other half of the rule: a sentence is stored with every white-space run as one space, none at an end.)
//   N1  fences: a wrong attempt, an unknown episode and a DONE episode answer NO_OP and write nothing; READING_FORMATION
//       HELD after the claim - COMPLETED, DONE, nothing organized; consent withdrawn after the claim - nothing organized,
//       and the read answers UNUSABLE
//   A1  the reply's read: INACTIVE unless PICTURE is ACTIVE; the ACTIVE answer's keys; the version (stable, and moved by
//       a new Memory, a matter opened / closed, a new key, a new sentence, a bar, a Reading's standing, an ended Memory);
//       valid; inPlay by hit / term / wanted key and nothing else; bundles (loaded keys, changed, 12 items, open first,
//       ended last, the item's fields, never a barred / non-ACTIVE Memory); a key whose only Memory is barred, SUPERSEDED
//       or expired is in neither inPlay nor bundles nor the next claim's keys / vocabulary, while its row is still stored,
//       and a key another servable Memory carries stays; pending (6, newest first, none barred / ended);
//       bad parameters 22023; the read inside a READ ONLY transaction
//   I1  isolation: a person's read and claim never return anything of another person, whatever ids / keys / terms are given
//   T1  topics untouched: public.conversation_threads of every person of this run, row for row, as before
//   E1  erasure: a FORGET's run (every sentence formed before it, the forgotten Memory's keys; residue reported and
//       removed by another pass; a sentence formed after the request stays); a consent erasure (no sentence, no key;
//       residue reported and removed); the account erasure (nothing in either table)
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
const topicsBefore = new Map();
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9289';
const KEYS = 'cognition_private.memory_context_keys';
const PICTURE = 'cognition_private.personal_picture';
const CLAIM1 = 'SELECT episode_id, user_id, session_id, attempt, material FROM public.server_claim_formation_episode_v1($1::integer, $2::integer)';
const CLAIM2 = 'SELECT episode_id, user_id, session_id, attempt, material FROM public.server_claim_formation_episode_v2($1::integer, $2::integer)';
const COMPLETE2 = 'SELECT public.server_complete_formation_episode_v2($1::uuid, $2::integer, $3::jsonb, $4::jsonb) AS answer';
const READ = 'SELECT public.server_active_knowledge_v1($1::uuid, $2::uuid[], $3::text[], $4::uuid[], $5::uuid[], $6::text[], $7::text[], $8::text) AS k';
// QUIET: one hour. Every stretch this verifier makes due is back-dated by days; a turn it does NOT back-date is recent, so
// its conversation can never become due while the verifier runs (the claim is global: it returns any person's due stretch).
const [QUIET_MS, LEASE_MS] = [3600000, 600000];
const evidence = {};
let textInstalled = false;
let serial = 0;
let ago = 9000;   // minutes; every back-dated capture is later than the one before it (and older than the quiet hour)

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
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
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
  "SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'VERIFY_0289')", [u, responsibility, mode])).outcome, 'CHANGED');
/** T1: the person's topic rows, row for row. */
const topicsOf = (u) => one(`SELECT count(*)::int AS n, md5(coalesce(string_agg(t::text, '|' ORDER BY t.id), '')) AS h
  FROM public.conversation_threads t WHERE t.user_id = $1`, [u]);
/** A consenting person; `modes` are activation modes (none = LEGACY: no activation row at all). */
async function person(modes = {}) {
  await installText();
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  assert.equal((await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [id, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(id, r, m);
  // T1's FIXTURE (superuser, triggers suspended): one topic row of the person, so that "the topics are untouched" is
  // proven on rows that exist.
  await replica(() => q(`INSERT INTO public.conversation_threads (id, user_id, established_event_sequence, establishment_path)
    VALUES ($1, $2, 2, 'TE-01')`, [randomUUID(), id]));
  topicsBefore.set(id, await topicsOf(id));
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** A person whose formation is ACTIVE, with a LIVE conversation `L` (its turns are never back-dated: never due) and a
 *  conversation `S` whose every turn is back-dated (each `stretch` of it is due at once). */
async function world(modes = { READING_FORMATION: 'ACTIVE' }) {
  const u = await person(modes);
  return { u, L: await newSession(u), S: await newSession(u) };
}
/** A completed turn of the session and its RUNNING, FENCED execution at attempt 1, both effects claimed (0249's fixture). */
async function execution(u, s) {
  const [turn, id] = [randomUUID(), randomUUID()];
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
           VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'synthetic fixture turn', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp())`, [turn, s, u]);
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0289', 1)`,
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
  return [x, memories.map((m) => m.id), memories.map((m) => m.type ?? 'PERSONAL_FACT'), memories.map((m) => m.content), memories.map(() => 0.65),
    memories.map((m) => m.expires ?? null), memories.map(() => null), memories.map((m) => (temporary(m) ? 'TEMPORARY' : 'CURRENT')),
    memories.map((m) => m.subject ?? 'SELF'), memories.map((m) => m.name ?? null), memories.map((m) => m.relation ?? null),
    [], [], [], [], [], [], o.ended ?? [], [], c.map((k) => k.old), c.map((k) => k.id), c.map(() => 'PERSONAL_FACT'), c.map((k) => k.content),
    c.map(() => 0.65), c.map(() => null), c.map(() => 'CURRENT'), c.map(() => null), c.map(() => null), []];
}
const newMemory = (fields = {}) => { serial += 1; return { id: randomUUID(), content: `حقيقة اصطناعية رقم ${serial} (${randomUUID().slice(0, 8)}) للاختبار.`, ...fields }; };
const memories = (n) => Array.from({ length: n }, () => newMemory());
const formationOf = (parts = {}) => ({ readings: [], moves: [], pendingOpen: [], pendingResolved: [], pendingDropped: [], ...parts });
const readingOf = (supporting, fields = {}) => {
  serial += 1;
  return { id: randomUUID(), statement: `قراءة اصطناعية رقم ${serial}`, type: 'BEHAVIORAL', domain: 'GENERAL', supporting, contradicting: [], ...fields };
};
/** The product's own finish of a fenced execution at attempt 1 (RUNNING -> COMPLETED). */
const finish = async (x) => assert.equal((await server(
  "SELECT public.finish_post_response_intelligence_execution_v2($1, 'COMPLETED', 'COMPLETED', 'VERIFIER_0289', 1) AS ok", [x]))[0].ok, true, 'the execution is finished');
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
/** A due stretch: `n` new Memories of `S` in quiet turns (the capture takes at most 6 a turn). */
async function stretch(w, n = 2) {
  const list = memories(n);
  for (let i = 0; i < n; i += 6) await quietTurn(w, list.slice(i, i + 6));
  return list;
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
/** One whole organization pass: a new due stretch, its v2 claim, its v2 commit (COMPLETED). `organization` may be a
 *  function of the stretch's Memories. Returns the episode, the claim's material and the Memories. */
async function organize(w, organization = orgOf(), { formation = formationOf(), n = 2 } = {}) {
  const list = await stretch(w, n);
  const g = await claimFor(w);
  const org = typeof organization === 'function' ? organization(list) : organization;
  assert.equal(await complete2(g.episode_id, g.attempt, formation, org), 'COMPLETED', 'the organization commit');
  return { episode: g.episode_id, material: g.material, memories: list };
}
const episodeOf = (id) => one('SELECT state, attempt, completed_at IS NOT NULL AS completed FROM cognition_private.formation_episodes WHERE id = $1', [id]);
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
const keyLine = (memory, key, terms = []) => `${memory.id ?? memory}|${key}|${sorted(terms).join(',')}`;
/** The person's keys as sorted "memory|key|terms" lines. */
const keysOf = async (u) => sorted((await rows(`SELECT memory_id AS m, context_key AS k, terms AS t FROM ${KEYS} WHERE user_id = $1`, [u])).map((r) => keyLine(r.m, r.k, r.t)));
/** The person's sentences as stored, oldest first. */
const pictureOf = (u) => rows(`SELECT id, sentence, memory_ids, reading_ids, episode_id FROM ${PICTURE} WHERE user_id = $1 ORDER BY formed_at, id`, [u]);
const validOf = (u) => rows('SELECT id, sentence FROM cognition_private.personal_picture_valid_v1($1) ORDER BY formed_at, id', [u]);
/** The reply's read as the API calls it. */
const read = async (u, p = {}) => (await server(READ, [u, p.hits ?? [], p.terms ?? [], p.direct ?? [], p.retained ?? [], p.loaded ?? [], p.wanted ?? [], p.known ?? null]))[0].k;
const organized = async (u) => [await count(`SELECT count(*) FROM ${KEYS} WHERE user_id = $1`, [u]), await count(`SELECT count(*) FROM ${PICTURE} WHERE user_id = $1`, [u])];

// ------------------------------------------------------------------------------------------------------------------- C0
async function catalogue(report) {
  await section(report, 'C0 catalogue: the two tables default-deny and ACCOUNT_CASCADE, the three public functions service_role only (the read STABLE), no internal executable by an application role, the erasure edits, no topic table named', async () => {
    const ANY = 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER';
    for (const table of [KEYS, PICTURE]) {
      assert.deepEqual(await one(`SELECT pg_get_userbyid(c.relowner) AS o, c.relrowsecurity AS rls, (SELECT count(*) FROM pg_policy WHERE polrelid = c.oid)::int AS policies,
        has_table_privilege('service_role', c.oid, '${ANY}') AS s, has_table_privilege('authenticated', c.oid, '${ANY}') AS au, has_table_privilege('anon', c.oid, '${ANY}') AS an,
        EXISTS (SELECT 1 FROM aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) x WHERE x.grantee = 0) AS pub FROM pg_class c WHERE c.oid = $1::regclass`, [table]),
      { o: 'postgres', rls: true, policies: 0, s: false, au: false, an: false, pub: false }, `${table}: postgres, RLS on, no policy, no application grant`);
      assert.deepEqual(await rows('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [table]), [{ coverage: 'ACCOUNT_CASCADE' }], `${table}: the erasure coverage registry row`);
    }
    const columns = async (table) => (await rows(`SELECT a.attname AS c, format_type(a.atttypid, a.atttypmod) AS t, a.attnotnull AS nn FROM pg_attribute a
      WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`, [table])).map((c) => `${c.c} ${c.t}${c.nn ? ' NOT NULL' : ''}`);
    const constraints = async (table) => Object.fromEntries((await rows('SELECT conname AS n, pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conrelid = $1::regclass', [table])).map((c) => [c.n, c.d]));
    assert.deepEqual(await columns(KEYS), ['memory_id uuid NOT NULL', 'user_id uuid NOT NULL', 'context_key text NOT NULL', 'terms text[] NOT NULL', 'created_at timestamp with time zone NOT NULL']);
    assert.deepEqual(await columns(PICTURE), ['id uuid NOT NULL', 'user_id uuid NOT NULL', 'sentence text NOT NULL', 'memory_ids uuid[] NOT NULL', 'reading_ids uuid[] NOT NULL',
      'episode_id uuid NOT NULL', 'formed_at timestamp with time zone NOT NULL'], 'the Picture carries no type, score or label');
    const k = await constraints(KEYS);
    assert.equal(k.cognition_memory_context_keys_pkey, 'PRIMARY KEY (memory_id, context_key)');
    assert.match(k.cognition_memory_context_keys_memory_fk ?? '', /FOREIGN KEY \(memory_id, user_id\) REFERENCES (public\.)?memories\(id, user_id\) ON DELETE CASCADE/u);
    assert.match(k.cognition_memory_context_keys_user_fk ?? '', /FOREIGN KEY \(user_id\) REFERENCES (public\.)?users\(id\) ON DELETE CASCADE/u);
    assert.match(k.cognition_memory_context_keys_key_check ?? '', /char_length\(context_key\) >= 1.*char_length\(context_key\) <= 60.*context_key = lower\(btrim\(context_key\)\)/u);
    assert.match(k.cognition_memory_context_keys_terms_check ?? '', /cardinality\(terms\) <= 6/u);
    const p = await constraints(PICTURE);
    assert.match(p.cognition_personal_picture_user_fk ?? '', /FOREIGN KEY \(user_id\) REFERENCES (public\.)?users\(id\) ON DELETE CASCADE/u);
    assert.match(p.cognition_personal_picture_episode_fk ?? '', /FOREIGN KEY \(episode_id\) REFERENCES cognition_private\.formation_episodes\(id\) ON DELETE CASCADE/u);
    assert.match(p.cognition_personal_picture_sentence_check ?? '', /char_length\(btrim\(sentence\)\) >= 1.*char_length\(btrim\(sentence\)\) <= 400/u);
    assert.match(p.cognition_personal_picture_rests_check ?? '', /cardinality\(memory_ids\) \+ cardinality\(reading_ids\)\) >= 1.*<= 8/u);

    const posture = { d: true, o: 'postgres', cfg: ['search_path=""'], s: true, au: false, an: false, pub: false };
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text AS f, pg_get_function_result(p.oid) AS r, p.provolatile AS vol,
      p.prosecdef AS d, pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg, has_function_privilege('service_role', p.oid, 'EXECUTE') AS s,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an,
      EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0) AS pub
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
       AND p.proname IN ('server_claim_formation_episode_v2', 'server_complete_formation_episode_v2', 'server_active_knowledge_v1') ORDER BY p.proname`), [
      { f: 'server_active_knowledge_v1(uuid,uuid[],text[],uuid[],uuid[],text[],text[],text)', r: 'jsonb', vol: 's', ...posture },
      { f: 'server_claim_formation_episode_v2(integer,integer)', r: 'TABLE(episode_id uuid, user_id uuid, session_id uuid, attempt integer, material jsonb)', vol: 'v', ...posture },
      { f: 'server_complete_formation_episode_v2(uuid,integer,jsonb,jsonb)', r: 'text', vol: 'v', ...posture }], 'the three public functions; the read is STABLE');
    for (const fn of ['cognition_private.organization_active_v1(uuid)', 'cognition_private.servable_memory_ids_v1(uuid,uuid[])',
      'cognition_private.personal_picture_valid_v1(uuid)', 'cognition_private.knowledge_organization_shape_valid_v1(jsonb)',
      'cognition_private.apply_knowledge_organization_v1(uuid,uuid,jsonb)', 'cognition_private.active_knowledge_item_v1(uuid,uuid)',
      'cognition_private.erase_knowledge_organization_v1(cognition_private.erasure_runs)',
      'cognition_private.organization_text_v1(text)', 'cognition_private.servable_context_keys_v1(uuid)']) {
      const r = await one(`SELECT pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg, has_function_privilege('service_role', p.oid, 'EXECUTE') AS s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an,
        EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0) AS pub FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([r.o, r.cfg, r.s, r.au, r.an, r.pub], ['postgres', ['search_path=""'], false, false, false, false], `${fn}: owner-only`);
    }
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [],
    'no application role executes a cognition_private function');
    const step = (await one("SELECT prosrc AS s FROM pg_proc WHERE oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure")).s;
    for (const needle of ['cognition_private.erase_knowledge_organization_v1(p_run)', 'cognition_private.erase_stewardship_considerations_v1(p_run)',
      'cognition_private.erase_knowledge_embeddings_v1(p_run)', 'cognition_private.erasure_withdraw_replays_v1(p_run)']) assert.ok(step.includes(needle), `the erasure step: ${needle}`);
    const residue = (await one("SELECT prosrc AS s FROM pg_proc WHERE oid = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure")).s;
    for (const needle of ['cognition_private.personal_picture x WHERE x.user_id = p_run.user_id AND x.formed_at <= p_run.requested_at',
      "p_run.origin = 'CONSENT_ERASURE' AND EXISTS (SELECT 1 FROM cognition_private.memory_context_keys x WHERE x.user_id = p_run.user_id)",
      'cognition_private.erasure_consideration_targeted_v1(', 'cognition_private.erasure_understanding_revisions_v1(p_run.id)']) assert.ok(residue.includes(needle), `the residue check: ${needle}`);
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text AS f FROM pg_proc p
      WHERE p.proname IN ('server_active_knowledge_v1', 'server_claim_formation_episode_v2', 'server_complete_formation_episode_v2', 'apply_knowledge_organization_v1',
                          'personal_picture_valid_v1', 'servable_memory_ids_v1', 'active_knowledge_item_v1', 'erase_knowledge_organization_v1', 'organization_active_v1',
                          'knowledge_organization_shape_valid_v1', 'organization_text_v1', 'servable_context_keys_v1')
        AND (p.prosrc LIKE '%conversation_threads%' OR p.prosrc LIKE '%thread_%' OR p.prosrc LIKE '%emerging_focus%')`), [], 'no organization function names a topic table');
    // Behaviour, not only the catalogue: the roles are refused where the catalogue says they are.
    const refused = async (role, sql, v = []) => control(async () => {
      await q(`SET LOCAL ROLE ${role}`);
      return q(sql, v).then(() => null, (e) => e.code);
    });
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const table of [KEYS, PICTURE]) assert.equal(await refused(role, `SELECT count(*) FROM ${table}`), '42501', `${role} reads ${table}`);
    }
    for (const role of ['anon', 'authenticated']) {
      assert.equal(await refused(role, CLAIM2, [QUIET_MS, LEASE_MS]), '42501', `${role} claims`);
      assert.equal(await refused(role, COMPLETE2, [randomUUID(), 1, JSON.stringify(formationOf()), JSON.stringify(orgOf())]), '42501', `${role} commits`);
      assert.equal(await refused(role, READ, [randomUUID(), [], [], [], [], [], [], null]), '42501', `${role} reads the active knowledge`);
    }
  });
}

// ------------------------------------------------------------------------------------------------------------------- K1
async function keys(report) {
  await section(report, 'K1 keys through the episode v2 commands: v1\'s row plus picture / keys / vocabulary; COMPLETED, DONE, normalised; no duplicate; a fifth key, another person\'s Memory, a non-ACTIVE Memory, an unknown id skipped; the next claim shows them', async () => {
    const [A, B] = [await world(), await world()];
    assert.equal(await count("SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1 AND responsibility = 'PICTURE'", [A.u]), 0, 'PICTURE is not ACTIVE: the keys are WRITTEN by formation alone');
    const [k1, old, bM, m1, m2, m3, m4] = memories(7);
    await turn(A.u, A.L, [k1, old]);
    const successor = await supersede(A, old);
    await turn(B.u, B.L, [bM]);
    await quietTurn(A, [m1, m2]);

    // The claim: v1's row, plus the three organization keys. The same stretch claimed again by v1 (its lease expired by
    // BACK-DATING formation_episodes.lease_until, superuser) is the same row at the next attempt with the same material.
    const g = await claimFor(A);
    assert.deepEqual(sorted(Object.keys(g.material)), ['formed', 'keys', 'known', 'picture', 'readings', 'vocabulary']);
    assert.deepEqual([g.material.picture, g.material.keys, g.material.vocabulary], [[], [], []], 'nothing organized yet');
    assert.deepEqual(sorted(ids(g.material.formed)), sorted([m1.id, m2.id]), 'formed: the two Memories of the stretch');
    assert.equal((await q("UPDATE cognition_private.formation_episodes SET lease_until = clock_timestamp() - interval '1 second' WHERE id = $1 AND state = 'CLAIMED'", [g.episode_id])).rowCount, 1);
    const v1 = await claimFor(A, 2, CLAIM1);
    assert.equal(v1.episode_id, g.episode_id, 'the same watermark row');
    const { picture: _p, keys: _k, vocabulary: _v, ...asV1 } = g.material;
    assert.deepEqual(v1.material, asV1, 'v2\'s material is v1\'s, plus picture / keys / vocabulary');

    const org = orgOf({ keys: [
      keyOf(m1, '  The   FAMILY  ', ['family', 'family', 'اهل']),   // lower-cased, trimmed, inner whitespace collapsed
      keyOf(m1, 'the family', ['other']),                           // the same key again: not duplicated, its terms kept
      keyOf(m1, 'k2'), keyOf(m1, 'K3 '), keyOf(m1, 'k4'),
      keyOf(m1, 'k5'),                                              // a fifth key of one Memory
      keyOf(m2, 'The Family', ['family']),
      keyOf(m2, 'العمل\t \nالجديد', ['عمل']),
      keyOf(bM, 'intruder'),                                        // another person's Memory
      keyOf(old, 'old key'),                                        // a non-ACTIVE Memory
      keyOf(randomUUID(), 'ghost'),                                 // no such Memory
      keyOf(k1, 'the move', ['move'])] });                          // a Memory of another conversation of the person
    assert.equal(await complete2(g.episode_id, 1, formationOf(), org), 'NO_OP', 'the stale attempt 1');
    assert.deepEqual(await organized(A.u), [0, 0], 'and writes nothing');
    assert.equal(await complete2(g.episode_id, 2, formationOf(), org), 'COMPLETED');
    assert.deepEqual(await episodeOf(g.episode_id), { state: 'DONE', attempt: 2, completed: true }, 'the episode is DONE');
    const first = sorted([keyLine(m1, 'the family', ['family', 'اهل']), keyLine(m1, 'k2'), keyLine(m1, 'k3'), keyLine(m1, 'k4'),
      keyLine(m2, 'the family', ['family']), keyLine(m2, 'العمل الجديد', ['عمل']), keyLine(k1, 'the move', ['move'])]);
    assert.deepEqual(await keysOf(A.u), first, 'the keys, normalised; the repeat, the fifth key and the three unusable Memories skipped');
    assert.equal(await count(`SELECT count(*) FROM ${KEYS} WHERE user_id <> $1 OR memory_id = ANY ($2::uuid[])`, [A.u, [bM.id, old.id]]), 0, 'no key of anyone else, none on the skipped Memories');

    // The NEXT claim of the person: the keys of the Memories it is shown, and the vocabulary.
    await quietTurn(A, [m3, m4]);
    const next = await claimFor(A);
    const shown = ids([...next.material.formed, ...next.material.known]);
    assert.deepEqual(sorted(ids(next.material.formed)), sorted([m3.id, m4.id]));
    for (const m of [m1, m2, k1, successor]) assert.ok(shown.includes(m.id), 'a live Memory of the person is shown');
    assert.ok(!shown.includes(old.id), 'the SUPERSEDED Memory is not shown');
    assert.deepEqual(sorted(next.material.keys.map((x) => `${x.memoryId}|${x.key}`)), sorted(first.map((line) => line.split('|').slice(0, 2).join('|'))), 'keys: {memoryId, key} of the shown Memories');
    assert.deepEqual(next.material.keys.map((x) => sorted(Object.keys(x))), next.material.keys.map(() => ['key', 'memoryId']));
    assert.deepEqual(sorted(next.material.vocabulary), sorted(['the family', 'k2', 'k3', 'k4', 'العمل الجديد', 'the move']), 'vocabulary: each key once');
    assert.equal(next.material.vocabulary[0], 'the family', 'vocabulary: the most used key first');
    assert.deepEqual(next.material.picture, []);
    // A later commit: the same key is still not duplicated (its first terms stay), a fifth key is still skipped.
    assert.equal(await complete2(next.episode_id, 1, formationOf(), orgOf({ keys: [keyOf(m1, 'THE FAMILY', ['later']), keyOf(m1, 'k6'), keyOf(m3, ' K2')] })), 'COMPLETED');
    assert.deepEqual(await keysOf(A.u), sorted([...first, keyLine(m3, 'k2')]), 'across commits: no duplicate, no fifth key');
    assert.deepEqual(await organized(B.u), [0, 0], 'the other person has nothing');
    evidence.K1 = { keys: first.length + 1, skipped: 5 };
  });
}

// -------------------------------------------------------------------------------------------------------------- P1 / P2
async function picture(report) {
  await section(report, 'P1 the Personal Picture: stored and valid on live items; a sentence with an item that does not stand is not kept; pictureDrop only the named sentence of its own person; (a) ended, (b) not ACTIVE, (c) barred, (d) Reading RETIRED - each alone: not valid, not served, removed at the next commit', async () => {
    const [P, Q] = [await world(), await world()];
    const [ma, mb, mc, md, me, mf, mx, q1] = memories(8);
    const [rd, rr, rq] = [readingOf([md.id]), readingOf([me.id]), readingOf([q1.id])];
    await turn(P.u, P.L, [ma, mb, mc, md, me, mf], formationOf({ readings: [rd] }));
    await turn(P.u, P.L, [mx], formationOf({ readings: [rr] }));
    await supersede(P, mx);
    await moveReading(P, rr, 'RETIRED');
    assert.equal((await readingRow(rd.id))?.status, 'ACTIVE', 'the fixture Reading stands');
    await turn(Q.u, Q.L, [q1], formationOf({ readings: [rq] }));
    await organize(Q, (m) => orgOf({ keys: [keyOf(m[0], 'q key')], pictureAdd: [sent(sentence(), [m[0].id])] }));
    const [sQ] = await pictureOf(Q.u);
    assert.ok(sQ, 'the other person has a sentence');

    // Stored: trimmed, its ids once each, the episode that formed it.
    const [tA, tB, tC, tD, tE, tX] = Array.from({ length: 6 }, sentence);
    // (tA is given with white space at both ends and a tab / newline run for each inner space: stored by the one text rule.)
    const o1 = await organize(P, orgOf({ pictureAdd: [sent(` \t ${tA.replace(/ /gu, ' \t\n ')} \n `, [ma.id, ma.id]), sent(tB, [mb.id]), sent(tC, [mc.id]), sent(tD, [md.id], [rd.id])] }));
    // (Sentences of one commit are compared as a set: their order is formed_at's, and the read's order is checked against
    // the table's below.)
    const asSet = (list) => sorted(list.map((r) => JSON.stringify([r.sentence, sorted(r.memory_ids), r.reading_ids, r.episode_id])));
    assert.deepEqual(asSet(await pictureOf(P.u)), sorted([[tA, [ma.id], [], o1.episode], [tB, [mb.id], [], o1.episode], [tC, [mc.id], [], o1.episode],
      [tD, [md.id], [rd.id], o1.episode]].map((r) => JSON.stringify(r))), 'four sentences, as given');
    assert.deepEqual(sorted((await validOf(P.u)).map((r) => r.sentence)), sorted([tA, tB, tC, tD]), 'all four are valid');
    // Not kept: an id that does not exist, another person's Memory. COMPLETED all the same.
    await organize(P, orgOf({ pictureAdd: [sent(tE, [me.id, mf.id]), sent(tX, [me.id]), sent(sentence(), [randomUUID()]), sent(sentence(), [q1.id])] }));
    const six = await pictureOf(P.u);
    assert.deepEqual(sorted(six.map((r) => r.sentence)), sorted([tA, tB, tC, tD, tE, tX]), 'the two resting on live Memories are kept, the two others are not');
    const [sA, sB, sC, sD, sE, sX] = [tA, tB, tC, tD, tE, tX].map((t) => six.find((r) => r.sentence === t));
    assert.deepEqual(sorted(sE.memory_ids), sorted([me.id, mf.id]));
    // Not kept: a non-ACTIVE Memory, another person's Reading, one bad id among good ones, a RETIRED Reading. The drop
    // removes the named sentence of this person only (another person's id and an unknown id change nothing).
    const o3 = await organize(P, orgOf({ pictureDrop: [sX.id, sQ.id, randomUUID()],
      pictureAdd: [sent(sentence(), [mx.id]), sent(sentence(), [me.id], [rq.id]), sent(sentence(), [me.id, randomUUID()]), sent(sentence(), [me.id], [rr.id])] }));
    assert.deepEqual(o3.material.picture, six.map((r) => ({ id: r.id, sentence: r.sentence })), 'the claim shows the Picture as it stood: {id, sentence}, oldest first');
    assert.deepEqual(sorted(ids(await pictureOf(P.u))), sorted(ids([sA, sB, sC, sD, sE])), 'the dropped sentence is gone, the four unusable sentences were not kept');
    assert.deepEqual(ids(await pictureOf(Q.u)), [sQ.id], 'the other person\'s sentence is not dropped by this person\'s command');

    // Invalidation. PICTURE ACTIVE, so that the reply's read is checked beside the validity function.
    await setMode(P.u, 'PICTURE', 'ACTIVE');
    const expectPicture = async (valid, stored, label) => {
      const table = await pictureOf(P.u);   // oldest first, as stored
      assert.deepEqual(sorted(ids(await validOf(P.u))), sorted(ids(valid)), `${label}: personal_picture_valid_v1`);
      assert.deepEqual((await read(P.u)).picture, table.filter((r) => ids(valid).includes(r.id)).map((r) => ({ id: r.id, sentence: r.sentence, rests: r.memory_ids })),
        `${label}: the read's picture ({id, sentence, rests: the Memories it was formed from}, oldest first)`);
      assert.deepEqual(sorted(ids(table)), sorted(ids(stored)), `${label}: the rows`);
    };
    await expectPicture([sA, sB, sC, sD, sE], [sA, sB, sC, sD, sE], 'before');
    // (a) the Memory ended (the capture's own ending): its profile's ended_at is set, the Memory itself stays ACTIVE.
    await turn(P.u, P.L, [], formationOf(), { ended: [ma.id] });
    assert.deepEqual([await count('SELECT count(*) FROM public.memory_retrieval_profiles WHERE memory_id = $1 AND ended_at IS NOT NULL', [ma.id]), await statusOf(ma)], [1, 'ACTIVE']);
    await expectPicture([sB, sC, sD, sE], [sA, sB, sC, sD, sE], '(a) ended: at once');
    const o4 = await organize(P);
    assert.deepEqual(sorted(ids(o4.material.picture)), sorted(ids([sB, sC, sD, sE])), '(a) the next claim does not show it');
    await expectPicture([sB, sC, sD, sE], [sB, sC, sD, sE], '(a) ended: removed at the next commit');
    // (b) the Memory no longer ACTIVE (the capture's own correction: SUPERSEDED).
    await supersede(P, mb);
    await expectPicture([sC, sD, sE], [sB, sC, sD, sE], '(b) not ACTIVE: at once');
    await organize(P);
    await expectPicture([sC, sD, sE], [sC, sD, sE], '(b) not ACTIVE: removed at the next commit');
    // (c) the Memory barred (the product's suppression command): its row and status are untouched.
    await bar(P.u, mc);
    assert.equal(await statusOf(mc), 'ACTIVE', 'barred, not changed');
    await expectPicture([sD, sE], [sC, sD, sE], '(c) barred: at once');
    await organize(P);
    await expectPicture([sD, sE], [sD, sE], '(c) barred: removed at the next commit');
    // (d) a Reading it rests on RETIRED (the formation command's own move); its Memory still stands.
    await moveReading(P, rd, 'RETIRED');
    assert.equal(await statusOf(md), 'ACTIVE');
    await expectPicture([sE], [sD, sE], '(d) Reading RETIRED: at once');
    await organize(P);
    await expectPicture([sE], [sE], '(d) Reading RETIRED: removed at the next commit');
    assert.deepEqual(ids(await pictureOf(Q.u)), [sQ.id], 'the other person\'s sentence stands throughout');
    evidence.P1 = { stored: 6, notKept: 6, invalidated: 4 };
  });

  await section(report, 'P2 at most 12 sentences a person: the thirteenth is not kept (COMPLETED); a drop makes room in the same commit', async () => {
    const R = await world();
    let anchor;
    for (let i = 0; i < 3; i += 1) {
      const o = await organize(R, (m) => { anchor ??= m[0]; return orgOf({ pictureAdd: Array.from({ length: 4 }, () => sent(sentence(), [anchor.id])) }); });
      assert.equal((await pictureOf(R.u)).length, 4 * (i + 1), `after commit ${i + 1}`);
      assert.ok(o.episode);
    }
    const twelve = await pictureOf(R.u);
    await organize(R, orgOf({ pictureAdd: [sent(sentence(), [anchor.id]), sent(sentence(), [anchor.id])] }));
    assert.deepEqual(ids(await pictureOf(R.u)), ids(twelve), 'twelve: no thirteenth, nothing displaced');
    const [kept, over] = [sentence(), sentence()];
    await organize(R, orgOf({ pictureDrop: [twelve[0].id], pictureAdd: [sent(kept, [anchor.id]), sent(over, [anchor.id])] }));
    const after = await pictureOf(R.u);
    assert.deepEqual([after.length, after.at(-1).sentence, ids(after).includes(twelve[0].id), after.some((r) => r.sentence === over)], [12, kept, false, false],
      'one dropped, one added, the second add is over the cap');
    assert.equal((await validOf(R.u)).length, 12, 'all twelve are valid');
  });
}

// -------------------------------------------------------------------------------------------------------------- S1 / S2
async function shape(report) {
  await section(report, 'S1 shape: a malformed organization raises 22023 INVALID_KNOWLEDGE_ORGANIZATION, writes nothing and leaves the episode CLAIMED; the bounds themselves are admitted; the vocabulary holds at most 30 keys', async () => {
    const w = await world();
    const m = await stretch(w, 8);
    const g = await claimFor(w);
    const id = m[0].id;
    const K = (over = {}) => ({ memoryId: id, key: 'k', terms: [], ...over });
    const ADD = (over = {}) => ({ sentence: 's', memoryIds: [id], readingIds: [], ...over });
    const uuids = (n) => Array.from({ length: n }, () => randomUUID());
    const malformed = {
      'a missing key': { keys: [], pictureDrop: [] },
      'an extra key': { ...orgOf(), extra: [] },
      'not an object (an array)': [],
      'not an object (a string)': 'x',
      'JSON null': null,
      'keys not an array (an object)': orgOf({ keys: {} }),
      'keys not an array (a string)': orgOf({ keys: 'x' }),
      'pictureDrop not an array': orgOf({ pictureDrop: 5 }),
      'pictureAdd not an array': orgOf({ pictureAdd: null }),
      '49 keys': orgOf({ keys: Array.from({ length: 49 }, (_, i) => K({ key: `k${i}` })) }),
      '13 drops': orgOf({ pictureDrop: uuids(13) }),
      '5 adds': orgOf({ pictureAdd: Array.from({ length: 5 }, () => ADD()) }),
      'a key entry that is not an object': orgOf({ keys: ['x'] }),
      'a key entry with a missing field': orgOf({ keys: [{ memoryId: id, key: 'k' }] }),
      'a key entry with an extra field': orgOf({ keys: [K({ extra: 1 })] }),
      'a key entry with a bad uuid': orgOf({ keys: [K({ memoryId: 'not-a-uuid' })] }),
      'a key entry whose memoryId is not a string': orgOf({ keys: [K({ memoryId: 5 })] }),
      'an empty key': orgOf({ keys: [K({ key: '' })] }),
      'a blank key': orgOf({ keys: [K({ key: '   ' })] }),
      'a key that is not a string': orgOf({ keys: [K({ key: 5 })] }),
      'a key of 61 characters': orgOf({ keys: [K({ key: 'x'.repeat(61) })] }),
      '7 terms': orgOf({ keys: [K({ terms: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] })] }),
      'terms not an array': orgOf({ keys: [K({ terms: 'a' })] }),
      'a term that is not a string': orgOf({ keys: [K({ terms: [5] })] }),
      'an empty term': orgOf({ keys: [K({ terms: [''] })] }),
      'a term of 61 characters': orgOf({ keys: [K({ terms: ['x'.repeat(61)] })] }),
      'a drop that is not a uuid': orgOf({ pictureDrop: ['x'] }),
      'a drop that is not a string': orgOf({ pictureDrop: [5] }),
      'an add that is not an object': orgOf({ pictureAdd: ['x'] }),
      'an add with a missing field': orgOf({ pictureAdd: [{ sentence: 's', memoryIds: [id] }] }),
      'an add with an extra field': orgOf({ pictureAdd: [ADD({ extra: 1 })] }),
      'an empty sentence': orgOf({ pictureAdd: [ADD({ sentence: '' })] }),
      'a blank sentence': orgOf({ pictureAdd: [ADD({ sentence: '   ' })] }),
      'a sentence that is not a string': orgOf({ pictureAdd: [ADD({ sentence: 5 })] }),
      'a sentence of 401 characters': orgOf({ pictureAdd: [ADD({ sentence: 'x'.repeat(401) })] }),
      'an add with no ids': orgOf({ pictureAdd: [ADD({ memoryIds: [] })] }),
      'an add with 9 ids': orgOf({ pictureAdd: [ADD({ memoryIds: uuids(5), readingIds: uuids(4) })] }),
      'a bad uuid in memoryIds': orgOf({ pictureAdd: [ADD({ memoryIds: ['x'] })] }),
      'a bad uuid in readingIds': orgOf({ pictureAdd: [ADD({ readingIds: ['x'] })] }),
      'an id that is not a string': orgOf({ pictureAdd: [ADD({ memoryIds: [5] })] }),
      'memoryIds not an array': orgOf({ pictureAdd: [ADD({ memoryIds: id })] }),
      'readingIds not an array': orgOf({ pictureAdd: [ADD({ readingIds: {} })] }),
    };
    const bad = (e) => e.code === '22023' && e.message === 'INVALID_KNOWLEDGE_ORGANIZATION';
    // The formation beside each of them is well formed and WOULD write a Reading: it must not be written either.
    const formation = formationOf({ readings: [readingOf([m[0].id, m[1].id])] });
    for (const [name, organization] of Object.entries(malformed)) await assert.rejects(() => complete2(g.episode_id, 1, formation, organization), bad, name);
    await assert.rejects(() => server(COMPLETE2, [g.episode_id, 1, JSON.stringify(formation), null]), bad, 'SQL NULL');
    // A malformed FORMATION beside a well-formed organization is 0288's refusal, and writes nothing either.
    await assert.rejects(() => complete2(g.episode_id, 1, { ...formation, extra: [] }, orgOf({ keys: [K()] })), (e) => e.code === '22023' && e.message === 'INVALID_KNOWLEDGE_FORMATION', 'a malformed formation');
    assert.deepEqual([await organized(w.u), await count('SELECT count(*) FROM public.hypotheses WHERE user_id = $1', [w.u]), await episodeOf(g.episode_id)],
      [[0, 0], 0, { state: 'CLAIMED', attempt: 1, completed: false }], 'nothing was written; the episode is still CLAIMED at attempt 1');
    // The bounds themselves: 48 keys (a key of 60 characters, 6 terms of 60), 12 drops, 4 adds (400 characters, 8 ids). The
    // bounds are those of the text as the one rule stores it: white space around the 60 / 400 characters does not count.
    const long = `${'ك'.repeat(59)}x`;
    const terms = Array.from({ length: 6 }, (_, i) => `${i}${'t'.repeat(59)}`);
    const atBounds = orgOf({
      keys: m.flatMap((memory, i) => Array.from({ length: 6 }, (_, j) => keyOf(memory, i === 0 && j === 0 ? `\t ${long} \n` : `key ${i} ${j}`, i === 0 && j === 0 ? terms : []))),
      pictureDrop: uuids(12),
      pictureAdd: [sent(`\n ${'ج'.repeat(400)}\t `, ids(m)), sent(sentence(), [m[0].id]), sent(sentence(), [m[1].id]), sent(sentence(), [m[2].id])] });
    assert.deepEqual([atBounds.keys.length, atBounds.pictureDrop.length, atBounds.pictureAdd.length, atBounds.pictureAdd[0].memoryIds.length], [48, 12, 4, 8]);
    assert.equal(await complete2(g.episode_id, 1, formation, atBounds), 'COMPLETED', 'the same episode still serves a well-formed command');
    assert.deepEqual([await organized(w.u), await count('SELECT count(*) FROM public.hypotheses WHERE user_id = $1', [w.u]), (await episodeOf(g.episode_id)).state], [[32, 4], 1, 'DONE'],
      'four keys a Memory, four sentences, the Reading');
    const stored = await keysOf(w.u);
    assert.ok(stored.includes(keyLine(m[0], long, terms)), 'the key of 60 characters with its 6 terms');
    assert.ok((await pictureOf(w.u)).some((r) => r.sentence === 'ج'.repeat(400) && r.memory_ids.length === 8), 'the sentence of 400 characters on 8 items');
    // 32 distinct keys: the next claim's vocabulary holds 30.
    const next = await organize(w);
    assert.deepEqual([next.material.vocabulary.length, new Set(next.material.vocabulary).size, next.material.keys.length], [30, 30, 32], 'vocabulary: at most 30; keys: those of the shown Memories');
    evidence.S1 = Object.keys(malformed).length + 2;
  });

  await section(report, 'S2 a key that is only whitespace (a tab, a newline) is an empty key: 22023 INVALID_KNOWLEDGE_ORGANIZATION, nothing written, the episode still CLAIMED and still served', async () => {
    const w = await world();
    const m = await stretch(w);
    const g = await claimFor(w);
    try {
      const outcomes = {};
      for (const [name, key] of Object.entries({ 'a tab': '\t', 'a newline between spaces': ' \n ' })) {
        outcomes[name] = await complete2(g.episode_id, 1, formationOf(), orgOf({ keys: [keyOf(m[0], key)] }))
          .then((answer) => ({ answer }), (e) => ({ code: e.code, message: e.message.split('\n')[0] }));
      }
      evidence.S2 = outcomes;
      for (const [name, outcome] of Object.entries(outcomes)) {
        assert.ok(outcome.code === '22023' && outcome.message === 'INVALID_KNOWLEDGE_ORGANIZATION',
          `a key that is only ${name} normalises to the empty string and must be refused as malformed (22023 INVALID_KNOWLEDGE_ORGANIZATION); got ${JSON.stringify(outcome)}`);
      }
      assert.deepEqual([await organized(w.u), await episodeOf(g.episode_id)], [[0, 0], { state: 'CLAIMED', attempt: 1, completed: false }]);
    } finally {
      // Whatever happened, the stretch is committed: no due stretch of this scenario is left for a later claim.
      await complete2(g.episode_id, 1, formationOf(), orgOf()).catch(() => undefined);
    }
    assert.equal((await episodeOf(g.episode_id)).state, 'DONE');
  });

  await section(report, 'S3 a sentence that is only whitespace (a tab, a newline, both) is an empty sentence: 22023 INVALID_KNOWLEDGE_ORGANIZATION, nothing written, the episode still CLAIMED and still served', async () => {
    const w = await world();
    const m = await stretch(w);
    const g = await claimFor(w);
    try {
      const outcomes = {};
      for (const [name, text] of Object.entries({ 'a tab': '\t', 'a newline between spaces': ' \n ', 'tabs and newlines': '\t\n\r\n\t' })) {
        // A well-formed key and a well-formed sentence beside it: neither may be written.
        outcomes[name] = await complete2(g.episode_id, 1, formationOf(), orgOf({ keys: [keyOf(m[0], 'beside')], pictureAdd: [sent(sentence(), [m[0].id]), sent(text, [m[1].id])] }))
          .then((answer) => ({ answer }), (e) => ({ code: e.code, message: e.message.split('\n')[0] }));
      }
      evidence.S3 = outcomes;
      for (const [name, outcome] of Object.entries(outcomes)) {
        assert.ok(outcome.code === '22023' && outcome.message === 'INVALID_KNOWLEDGE_ORGANIZATION',
          `a sentence that is only ${name} is empty and must be refused as malformed (22023 INVALID_KNOWLEDGE_ORGANIZATION); got ${JSON.stringify(outcome)}`);
      }
      assert.deepEqual([await organized(w.u), await episodeOf(g.episode_id)], [[0, 0], { state: 'CLAIMED', attempt: 1, completed: false }], 'nothing was written; the episode is still CLAIMED');
      assert.equal(await count(`SELECT count(*) FROM ${PICTURE} WHERE sentence !~ '[^[:space:]]'`), 0, 'no sentence of anyone is only white space');
    } finally {
      // Whatever happened, the stretch is committed: no due stretch of this scenario is left for a later claim.
      await complete2(g.episode_id, 1, formationOf(), orgOf()).catch(() => undefined);
    }
    assert.equal((await episodeOf(g.episode_id)).state, 'DONE');
  });
}

// ------------------------------------------------------------------------------------------------------------------- N1
async function fences(report) {
  await section(report, 'N1 fences: a wrong attempt, an unknown episode, a DONE episode - NO_OP, nothing written; READING_FORMATION HELD after the claim - COMPLETED, DONE, nothing organized; consent withdrawn after the claim - nothing organized, the read UNUSABLE', async () => {
    const full = (m) => orgOf({ keys: [keyOf(m[0], sentence()), keyOf(m[1], sentence())], pictureAdd: [sent(sentence(), [m[0].id]), sent(sentence(), [m[1].id])] });
    // The attempt and the state.
    const N = await world();
    const m = await stretch(N);
    const g = await claimFor(N);
    for (const attempt of [2, 3, 0]) assert.equal(await complete2(g.episode_id, attempt, formationOf(), full(m)), 'NO_OP', `attempt ${attempt} does not hold the claim`);
    assert.equal(await complete2(randomUUID(), 1, formationOf(), full(m)), 'NO_OP', 'an episode that does not exist');
    assert.deepEqual([await organized(N.u), await episodeOf(g.episode_id)], [[0, 0], { state: 'CLAIMED', attempt: 1, completed: false }], 'no NO_OP wrote anything');
    assert.equal(await complete2(g.episode_id, 1, formationOf(), full(m)), 'COMPLETED', 'the holder commits');
    const written = [await keysOf(N.u), ids(await pictureOf(N.u))];
    assert.deepEqual([written[0].length, written[1].length], [2, 2]);
    assert.equal(await complete2(g.episode_id, 1, formationOf(), full(m)), 'NO_OP', 'a repeat on the DONE episode');
    assert.deepEqual([await keysOf(N.u), ids(await pictureOf(N.u))], written, 'the repeat wrote no key and no sentence');
    // READING_FORMATION HELD after the claim.
    const H = await world();
    const mh = await stretch(H);
    const gh = await claimFor(H);
    await setMode(H.u, 'READING_FORMATION', 'HELD');
    assert.equal(await complete2(gh.episode_id, 1, formationOf({ readings: [readingOf([mh[0].id, mh[1].id])] }), full(mh)), 'COMPLETED');
    assert.deepEqual([await episodeOf(gh.episode_id), await organized(H.u), await count('SELECT count(*) FROM public.hypotheses WHERE user_id = $1', [H.u])],
      [{ state: 'DONE', attempt: 1, completed: true }, [0, 0], 0], 'HELD: the episode is DONE, no key, no sentence (and no Reading)');
    // Consent withdrawn after the claim (the product's own withdrawal): knowledge may not be used, so none is organized.
    const W = await world();
    await setMode(W.u, 'PICTURE', 'ACTIVE');
    const first = await organize(W, full);
    assert.deepEqual(await organized(W.u), [2, 2], 'before the withdrawal the organization is written');
    assert.equal((await read(W.u)).state, 'ACTIVE');
    const mw = await stretch(W);
    const gw = await claimFor(W);
    assert.equal((await server('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [W.u, randomUUID()]))[0].outcome, 'WITHDRAWN');
    const answer = await complete2(gw.episode_id, 1, formationOf(), full(mw));
    assert.equal(answer, 'COMPLETED', 'withdrawn: 0288\'s commit still closes the stretch');
    assert.deepEqual([await organized(W.u), (await episodeOf(gw.episode_id)).state], [[2, 2], 'DONE'], 'withdrawn: no key and no sentence was added');
    assert.deepEqual(await read(W.u, { retained: ids(first.memories), hits: ids(first.memories) }), { state: 'UNUSABLE' }, 'withdrawn: the read answers UNUSABLE, and nothing else');
    evidence.N1 = { withdrawnAnswer: answer };
  });
}

// ------------------------------------------------------------------------------------------------------------------- A1
/** What the read must say of a Memory: read from the tables, never from the read. */
async function itemOf(memory) {
  const r = await one(`SELECT m.id, m.type, m.content, m.source, (SELECT s.subject FROM public.memory_subject_attributions s WHERE s.memory_id = m.id) AS subject,
      p.temporal, p.ended_at IS NOT NULL AS ended, p.pending_state AS pending, to_jsonb(coalesce(p.last_stated_at, m.created_at)) #>> '{}' AS "lastStatedAt",
      l.person_name AS "personName", l.person_relation AS "personRelation"
    FROM public.memories m JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id
   WHERE m.id = $1`, [memory.id ?? memory]);
  assert.ok(r, 'the fixture Memory');
  return r;
}
const ITEM_KEYS = ['content', 'ended', 'id', 'lastStatedAt', 'pending', 'personName', 'personRelation', 'source', 'subject', 'temporal', 'type'];

async function activeKnowledge(report) {
  await section(report, 'A1 the reply\'s read: INACTIVE unless PICTURE is ACTIVE; the ACTIVE answer; the version and what moves it; valid; inPlay; bundles; pending; bad parameters; READ ONLY', async () => {
    const [V, O] = [await world(), await world()];
    const g = memories(14);
    const [gB, gS, gSecret, oM] = memories(4);
    const gO = newMemory({ subject: 'OTHER', name: 'سارة', relation: 'أخت' });
    const open = memories(7);
    const rv = readingOf([g[0].id]);
    await turn(V.u, V.L, g.slice(0, 6), formationOf({ readings: [rv] }));
    await turn(V.u, V.L, g.slice(6, 12));
    await turn(V.u, V.L, [g[12], g[13], gB, gS, gO, gSecret]);
    for (const o of open) await turn(V.u, V.L, [o], formationOf({ pendingOpen: [o.id] }));
    await turn(O.u, O.L, [oM]);
    const [g13, g14] = [g[12], g[13]];
    const BIG = [...g.slice(0, 13), open[5], open[6]];   // 15 Memories under one key: two open matters, one (g13) ended below
    const SMALL = [g13, g14, gB, gS, open[4]];
    const tV = sentence();
    const first = await organize(V, orgOf({ keys: [...BIG.map((m) => keyOf(m, 'big', ['big', 'كبير'])), ...SMALL.map((m) => keyOf(m, 'small', ['small'])),
      keyOf(g14, 'solo', ['solo']), keyOf(g[11], 'wanted only'), keyOf(gO, 'kin', ['kin']),
      // 'secret' only on gSecret, 'half secret' on gSecret and on a Memory that stays servable, 'old only' only on gS.
      keyOf(gSecret, 'secret', ['secret']), keyOf(gSecret, 'half secret', ['half']), keyOf(g[10], 'half secret', ['half']), keyOf(gS, 'old only', ['old'])],
    pictureAdd: [sent(tV, [g[0].id], [rv.id])] }));
    assert.deepEqual(await organized(V.u), [27, 1], 'the fixture: 27 keys, one sentence');
    const [sV] = await pictureOf(V.u);
    await turn(V.u, V.L, [], formationOf(), { ended: [g13.id] });
    const gS2 = await supersede(V, gS);
    await bar(V.u, gB);
    // (gSecret is barred further down, between two reads.)

    // PICTURE not ACTIVE: exactly INACTIVE, whatever exists and whatever is asked.
    const asked = { hits: [g14.id], terms: ['big'], retained: ids(g), wanted: ['solo'] };
    assert.deepEqual(await read(V.u, asked), { state: 'INACTIVE' }, 'no PICTURE row (LEGACY)');
    for (const mode of ['SHADOW', 'HELD']) {
      await setMode(V.u, 'PICTURE', mode);
      assert.deepEqual(await read(V.u, asked), { state: 'INACTIVE' }, `PICTURE ${mode}`);
    }
    await setMode(V.u, 'PICTURE', 'ACTIVE');

    // The ACTIVE answer.
    const r0 = await read(V.u);
    assert.deepEqual(sorted(Object.keys(r0)), ['bundles', 'changed', 'direct', 'inPlay', 'pending', 'picture', 'state', 'valid', 'version']);
    assert.match(r0.version, /^[0-9a-f]{32}$/u, 'version: 32 hex');
    assert.deepEqual([r0.state, r0.changed, r0.valid, r0.inPlay, r0.bundles, r0.direct, r0.picture.map(({ id, sentence }) => ({ id, sentence }))],
      ['ACTIVE', true, [], [], [], [], [{ id: sV.id, sentence: tV }]]);
    assert.deepEqual(r0.picture[0].rests, (await pictureOf(V.u)).find((row) => row.id === sV.id).memory_ids, 'a sentence names the Memories it rests on');
    const version = async () => (await read(V.u)).version;
    assert.equal(await version(), r0.version, 'nothing changed: the same version');
    assert.deepEqual([(await read(V.u, { known: r0.version })).changed, (await read(V.u, { known: 'f'.repeat(32) })).changed, (await read(V.u, { known: null })).changed], [false, true, true]);

    // valid: exactly the retained ids that are the person's ACTIVE, unexpired, unbarred Memories.
    const soon = newMemory({ type: 'TEMPORARY_STATE', expires: new Date(Date.now() + 2500).toISOString() });
    await turn(V.u, V.L, [soon]);
    const retained = [g[0].id, g[0].id, g13.id, gS.id, gS2.id, gB.id, oM.id, randomUUID(), soon.id];
    assert.deepEqual(sorted((await read(V.u, { retained })).valid), sorted([g[0].id, g13.id, gS2.id, soon.id]), 'valid: live (an ended Memory is still a live one), each once; not the SUPERSEDED, the barred, another person\'s, an unknown id');
    await sleep(Math.max(0, new Date(soon.expires).getTime() - Date.now()) + 300);
    assert.deepEqual(sorted((await read(V.u, { retained })).valid), sorted([g[0].id, g13.id, gS2.id]), 'valid: not the expired Memory');

    // direct: the Memories this turn's search found, as items, in the ORDER GIVEN, each once - and only where the Memory may
    // be served now (the same fence as `valid`): no key and no sentence is needed for a found Memory to be served.
    const found = await read(V.u, { direct: [g13.id, soon.id, gS.id, gB.id, oM.id, randomUUID(), g[0].id, g13.id, gS2.id] });
    assert.deepEqual(ids(found.direct), [g13.id, g[0].id, gS2.id], 'direct: in the order given, once; not the expired, the SUPERSEDED, the barred, another person\'s, an unknown id');
    assert.deepEqual(sorted(Object.keys(found.direct[0])), ['content', 'ended', 'id', 'lastStatedAt', 'pending', 'personName', 'personRelation', 'source', 'subject', 'temporal', 'type']);
    assert.deepEqual(found.inPlay, [], 'direct alone brings no key into play (the caller names its hits)');

    // inPlay: by a hit Memory, by a stored term, by a wanted key - and nothing else.
    const inPlay = async (p) => sorted((await read(V.u, p)).inPlay);
    assert.deepEqual(await inPlay({ hits: [g14.id] }), ['small', 'solo'], '(i) the keys of a hit Memory');
    assert.deepEqual(await inPlay({ terms: ['big'] }), ['big'], '(ii) a stored term');
    assert.deepEqual(await inPlay({ terms: ['كبير', 'no such term'] }), ['big'], '(ii) a stored term (Arabic)');
    assert.deepEqual(await inPlay({ wanted: ['wanted only'] }), ['wanted only'], '(iii) a wanted key');
    assert.deepEqual(await inPlay({ hits: [first.memories[0].id, oM.id, randomUUID()], terms: ['no such term', 'wanted only'], wanted: ['no such key', 'big term'], loaded: ['big', 'small'] }), [],
      'nothing else: a hit without a key, another person\'s Memory, a term that is a key\'s name, a loaded key');
    assert.deepEqual(await inPlay({ hits: [g14.id], terms: ['kin'], wanted: ['wanted only', 'no such key'] }), ['kin', 'small', 'solo', 'wanted only'], 'the three together');

    // bundles: one per in-play key; the item's fields; open matters first, ended last; never a barred / non-ACTIVE Memory.
    const all = await read(V.u, { hits: [g14.id], terms: ['kin'], wanted: ['wanted only'] });
    assert.deepEqual(all.bundles.map((b) => b.key), ['kin', 'small', 'solo', 'wanted only'], 'one bundle per in-play key');
    assert.deepEqual(all.bundles.map((b) => sorted(Object.keys(b))), all.bundles.map(() => ['items', 'key']));
    const bundle = (r, key) => r.bundles.find((b) => b.key === key)?.items;
    for (const item of all.bundles.flatMap((b) => b.items)) assert.deepEqual(sorted(Object.keys(item)), ITEM_KEYS, 'the item\'s fields');
    assert.deepEqual(bundle(all, 'small'), [await itemOf(open[4]), await itemOf(g14), await itemOf(g13)], 'small: the open matter first, the ended Memory last; not the barred, not the SUPERSEDED Memory');
    assert.deepEqual(bundle(all, 'small').map((i) => [i.pending, i.ended]), [['OPEN', false], [null, false], [null, true]]);
    assert.deepEqual(bundle(all, 'solo'), [await itemOf(g14)]);
    assert.deepEqual(bundle(all, 'wanted only'), [await itemOf(g[11])]);
    assert.deepEqual(bundle(all, 'kin'), [await itemOf(gO)]);
    assert.deepEqual([bundle(all, 'kin')[0].subject, bundle(all, 'kin')[0].personName, bundle(all, 'kin')[0].personRelation, bundle(all, 'kin')[0].content], ['OTHER', 'سارة', 'أخت', gO.content]);
    assert.deepEqual([bundle(all, 'solo')[0].type, bundle(all, 'solo')[0].subject, bundle(all, 'solo')[0].temporal, bundle(all, 'solo')[0].source], ['PERSONAL_FACT', 'SELF', 'CURRENT', 'USER_STATED']);
    const big = bundle(await read(V.u, { terms: ['big'] }), 'big');
    assert.equal(big.length, 12, 'big: 15 Memories carry the key, 12 are returned');
    assert.deepEqual(sorted(ids(big.slice(0, 2))), sorted([open[5].id, open[6].id]), 'big: the two open matters first');
    assert.ok(big.slice(2).every((i) => i.pending === null && i.ended === false && ids(g.slice(0, 12)).includes(i.id)), 'big: then live Memories; the ended one, last, is beyond the 12');
    assert.equal(new Set(ids(big)).size, 12);
    // A key in p_loaded_keys: omitted while nothing changed, returned when the knowledge moved (or no version is known).
    const now = await version();
    const loaded = { hits: [g14.id], wanted: ['wanted only'], loaded: ['small', 'no such key'] };
    const [same, stale, none] = [await read(V.u, { ...loaded, known: now }), await read(V.u, { ...loaded, known: r0.version }), await read(V.u, loaded)];
    assert.notEqual(now, r0.version, 'the fixture moved the version since the first read (a Memory was written)');
    for (const r of [same, stale, none]) assert.deepEqual(sorted(r.inPlay), ['small', 'solo', 'wanted only'], 'in play whatever is loaded');
    assert.deepEqual([same.changed, same.bundles.map((b) => b.key)], [false, ['solo', 'wanted only']], 'unchanged: the loaded key is omitted');
    assert.deepEqual([stale.changed, stale.bundles.map((b) => b.key)], [true, ['small', 'solo', 'wanted only']], 'a stale version: every bundle in play afresh');
    assert.deepEqual([none.changed, none.bundles.map((b) => b.key)], [true, ['small', 'solo', 'wanted only']], 'no version known: every bundle in play');

    // A key is served ONLY through Memories that may be served now. Asked every way at once: by the Memory as a hit, by
    // the keys' terms, by the keys as wanted.
    const everyWay = { hits: [gSecret.id], terms: ['secret', 'half'], wanted: ['secret', 'half secret'] };
    const keyed = (r) => Object.fromEntries(r.bundles.map((b) => [b.key, ids(b.items)]));
    const live = await read(V.u, everyWay);
    assert.deepEqual([sorted(live.inPlay), sorted(Object.keys(keyed(live))), keyed(live).secret, sorted(keyed(live)['half secret'] ?? [])],
      [['half secret', 'secret'], ['half secret', 'secret'], [gSecret.id], sorted([gSecret.id, g[10].id])], 'before the bar: both keys in play, the Memory in both bundles');
    await bar(V.u, gSecret);
    const secretRows = [keyLine(gSecret, 'half secret', ['half']), keyLine(gSecret, 'secret', ['secret'])];
    assert.deepEqual((await keysOf(V.u)).filter((line) => line.startsWith(`${gSecret.id}|`)), sorted(secretRows), 'the bar removed no key row: what follows is the read\'s own fence');
    const barred = await read(V.u, everyWay);
    assert.deepEqual(barred.inPlay, ['half secret'], 'a key whose only Memory is barred is not in play (hit, term, wanted); a key another servable Memory carries stays');
    assert.deepEqual(keyed(barred), { 'half secret': [g[10].id] }, 'no bundle for the barred-only key; the shared key\'s bundle holds the servable Memory only');
    assert.deepEqual(barred.bundles[0].items, [await itemOf(g[10])]);
    for (const p of [{ hits: [gSecret.id] }, { terms: ['secret'] }, { wanted: ['secret'] }, { hits: [gB.id] }, { hits: [gS.id] }, { terms: ['old'] }, { wanted: ['old only'] }]) {
      const r = await read(V.u, p);
      assert.deepEqual([r.inPlay, r.bundles], [[], []], `nothing is in play through a Memory that may not be served: ${JSON.stringify(Object.keys(p))}`);
    }
    for (const p of [{ terms: ['half'] }, { wanted: ['half secret'] }, { hits: [g[10].id] }]) {
      const r = await read(V.u, p);
      assert.ok(r.inPlay.includes('half secret') && !r.inPlay.includes('secret'), 'the shared key stays in play through its servable Memory');
      assert.deepEqual(keyed(r)['half secret'], [g[10].id]);
    }
    assert.ok(!JSON.stringify(await read(V.u, { hits: [gSecret.id, gB.id, gS.id, g14.id], terms: ['secret', 'half', 'old', 'big', 'small'], wanted: ['secret', 'half secret', 'old only'], retained: [gSecret.id, gB.id, gS.id] }))
      .match(new RegExp(`${gSecret.id}|${gB.id}|${gS.id}|"secret"|"old only"`, 'u')), 'neither a barred / SUPERSEDED Memory nor a key only it carries is anywhere in the answer');

    // pending: at most 6 open matters, newest first.
    const pendingIds = async () => ids((await read(V.u)).pending);
    const newestFirst = (list) => ids([...list].reverse());
    assert.deepEqual(await pendingIds(), newestFirst(open.slice(1)), 'pending: the six newest of seven open matters, newest first');
    const expectedPending = [];
    for (const o of [...open.slice(1)].reverse()) expectedPending.push(await itemOf(o));
    assert.deepEqual(r0.pending, expectedPending, 'pending: the same item as a bundle\'s');

    // The version moves with everything that can change what may be served. Each step: one product command between two reads.
    const moved = {};
    const moves = async (name, act) => {
      const before = await version();
      await act();
      const after = await version();
      assert.notEqual(after, before, `the version moves: ${name}`);
      assert.equal(await version(), after, `and is stable after: ${name}`);
      assert.deepEqual([(await read(V.u, { known: before })).changed, (await read(V.u, { known: after })).changed], [true, false], `changed: ${name}`);
      moved[name] = true;
    };
    const [n1, n2] = memories(2);
    const memoryCount = () => count('SELECT count(*) FROM public.memories WHERE user_id = $1', [V.u]);
    await moves('a new Memory', () => turn(V.u, V.L, [n1]));
    await moves('a matter opened (with its Memory: a matter is opened only on a Memory of the same call)', () => turn(V.u, V.L, [n2], formationOf({ pendingOpen: [n2.id] })));
    assert.deepEqual(await pendingIds(), [n2.id, ...newestFirst(open.slice(2))], 'pending: the new matter first, the oldest of six leaves');
    const held = await memoryCount();
    await moves('a matter closed', () => turn(V.u, V.L, [], formationOf({ pendingResolved: [n2.id] })));
    assert.equal(await memoryCount(), held, 'closing a matter wrote no Memory');
    assert.deepEqual(await pendingIds(), newestFirst(open.slice(1)), 'pending: a RESOLVED matter is not listed');
    // A key / a sentence: the stretch (its two Memories) is made BEFORE the first read, so the commit alone is between.
    const forKey = await stretch(V);
    await moves('a new key', async () => {
      const c = await claimFor(V);
      // The pass is shown keys by the same rule: not the key whose only Memory is barred ('secret') or SUPERSEDED ('old
      // only'); the key another servable Memory carries ('half secret', 'small') stays, through that Memory only.
      assert.deepEqual(sorted(c.material.vocabulary), ['big', 'half secret', 'kin', 'small', 'solo', 'wanted only'], 'the claim\'s vocabulary: the keys of servable Memories only');
      assert.equal(c.material.vocabulary[0], 'big');
      assert.ok(c.material.keys.length > 0 && c.material.keys.every((x) => ![gSecret.id, gB.id, gS.id].includes(x.memoryId) && !['secret', 'old only'].includes(x.key)),
        'the claim\'s keys: none of a barred or SUPERSEDED Memory');
      assert.ok(!JSON.stringify([c.material.keys, c.material.vocabulary]).match(new RegExp(`${gSecret.id}|${gB.id}|${gS.id}|"secret"|"old only"`, 'u')));
      assert.equal(await complete2(c.episode_id, 1, formationOf(), orgOf({ keys: [keyOf(forKey[0], 'late key')] })), 'COMPLETED');
    });
    const forSentence = await stretch(V);
    await moves('a new picture sentence', async () => {
      const c = await claimFor(V);
      assert.equal(await complete2(c.episode_id, 1, formationOf(), orgOf({ pictureAdd: [sent(sentence(), [forSentence[0].id])] })), 'COMPLETED');
    });
    assert.deepEqual(await organized(V.u), [28, 2], 'the unserved keys are still stored (27 + the late key)');
    // A key whose only Memory EXPIRES: in play while the Memory lives, gone with it (no command in between).
    const brief = newMemory({ type: 'TEMPORARY_STATE', expires: new Date(Date.now() + 8000).toISOString() });
    await quietTurn(V, [brief, newMemory()]);
    const cb = await claimFor(V);
    assert.equal(await complete2(cb.episode_id, 1, formationOf(), orgOf({ keys: [keyOf(brief, 'brief', ['brief'])] })), 'COMPLETED');
    assert.ok(new Date(brief.expires).getTime() - Date.now() > 500, 'the fixture: the Memory has not expired yet');
    const alive = await read(V.u, { wanted: ['brief'] });
    assert.deepEqual([alive.inPlay, keyed(alive)], [['brief'], { brief: [brief.id] }], 'while its Memory lives the key is in play');
    await sleep(Math.max(0, new Date(brief.expires).getTime() - Date.now()) + 300);
    for (const p of [{ wanted: ['brief'] }, { terms: ['brief'] }, { hits: [brief.id] }]) {
      const r = await read(V.u, p);
      assert.deepEqual([r.inPlay, r.bundles], [[], []], 'a key whose only Memory expired is not in play');
    }
    assert.deepEqual(await organized(V.u), [29, 2], 'its row is still stored');
    await moves('a Memory barred', () => bar(V.u, open[6]));
    assert.deepEqual(await pendingIds(), newestFirst(open.slice(0, 6)), 'pending: none barred (the seventh, oldest, matter enters)');
    assert.ok(!ids(bundle(await read(V.u, { terms: ['big'] }), 'big')).includes(open[6].id), 'big: the barred Memory left the bundle');
    await moves('a Reading\'s standing moving', () => moveReading(V, rv, 'SUPPORTED'));
    assert.deepEqual(ids((await read(V.u)).picture)[0], sV.id, 'a SUPPORTED Reading still holds its sentence');
    await moves('a Memory ended', () => turn(V.u, V.L, [], formationOf(), { ended: [open[5].id] }));
    assert.deepEqual(await pendingIds(), newestFirst(open.slice(0, 5)), 'pending: an ended Memory\'s matter is not listed');

    // Bad parameters.
    const invalid = (e) => e.code === '22023' && e.message === 'COGNITION_REQUEST_INVALID';
    const call = (over) => server(READ, Object.values({ u: V.u, hits: [], terms: [], direct: [], retained: [], loaded: [], wanted: [], known: null, ...over }));
    const many = (n) => Array.from({ length: n }, () => randomUUID());
    for (const [name, over] of Object.entries({ 'NULL user': { u: null }, 'NULL hits': { hits: null }, 'NULL terms': { terms: null }, 'NULL retained': { retained: null },
      'NULL loaded keys': { loaded: null }, 'NULL wanted keys': { wanted: null }, '65 hits': { hits: many(65) }, '65 terms': { terms: many(65) },
      'NULL direct': { direct: null }, '17 direct': { direct: many(17) },
      '601 retained': { retained: many(601) }, '65 loaded keys': { loaded: many(65) }, '17 wanted keys': { wanted: many(17) } })) {
      await assert.rejects(() => call(over), invalid, name);
    }
    assert.equal((await call({ hits: many(64), terms: many(64), direct: many(16), retained: many(600), loaded: many(64), wanted: many(16) }))[0].k.state, 'ACTIVE', 'the bounds themselves are admitted');
    // STABLE: the read inside a READ ONLY transaction.
    await q('BEGIN TRANSACTION READ ONLY');
    try {
      const inside = await read(V.u, { hits: [g14.id], terms: ['big'], retained: ids(g), wanted: ['wanted only'] });
      assert.deepEqual([inside.state, sorted(inside.inPlay), inside.valid.length], ['ACTIVE', ['big', 'small', 'solo', 'wanted only'], 14]);
      assert.equal((await one('SHOW transaction_read_only')).transaction_read_only, 'on');
    } finally { await q('ROLLBACK'); }
    evidence.A1 = { versionMovedBy: Object.keys(moved).length };
  });
}

// ------------------------------------------------------------------------------------------------------------------- I1
async function isolation(report) {
  await section(report, 'I1 isolation: a person\'s read and claim return nothing of another person, whatever Memory ids, keys and terms are given', async () => {
    const [A, B] = [await world(), await world()];
    const build = async (w, tag) => {
      const [m1, m2] = memories(2);
      // The stretch itself: the first Memory carries an open matter (opened by the turn that forms it).
      await quietTurn(w, [m1, m2], formationOf({ pendingOpen: [m1.id] }));
      const g = await claimFor(w);
      const text = sentence();
      assert.equal(await complete2(g.episode_id, 1, formationOf(), orgOf({ keys: [keyOf(m1, 'shared', ['t-shared']), keyOf(m2, `only ${tag}`, [`t-${tag}`])],
        pictureAdd: [sent(text, [m1.id, m2.id])] })), 'COMPLETED');
      await setMode(w.u, 'PICTURE', 'ACTIVE');
      return { m1, m2, text, sentenceId: (await pictureOf(w.u))[0].id };
    };
    const [a1, b1] = [await build(A, 'a'), await build(B, 'b')];
    const everything = { hits: [a1.m1.id, a1.m2.id, b1.m1.id, b1.m2.id], terms: ['t-shared', 't-a', 't-b'], retained: [a1.m1.id, a1.m2.id, b1.m1.id, b1.m2.id],
      direct: [a1.m1.id, b1.m1.id, a1.m2.id, b1.m2.id],
      wanted: ['shared', 'only a', 'only b'] };
    for (const [w, mine, theirs, tag] of [[A, a1, b1, 'a'], [B, b1, a1, 'b']]) {
      const r = await read(w.u, everything);
      assert.deepEqual(sorted(r.valid), sorted([mine.m1.id, mine.m2.id]), `${tag}: valid`);
      assert.deepEqual(sorted(r.inPlay), ['shared', `only ${tag}`].sort(), `${tag}: inPlay`);
      assert.deepEqual(r.picture.map((s) => ({ ...s, rests: sorted(s.rests) })), [{ id: mine.sentenceId, sentence: mine.text, rests: sorted([mine.m1.id, mine.m2.id]) }], `${tag}: picture`);
      assert.deepEqual(ids(r.direct), [mine.m1.id, mine.m2.id], `${tag}: direct (never another person's Memory)`);
      assert.deepEqual(ids(r.pending), [mine.m1.id], `${tag}: pending`);
      assert.deepEqual(Object.fromEntries(r.bundles.map((b) => [b.key, ids(b.items)])), { shared: [mine.m1.id], [`only ${tag}`]: [mine.m2.id] }, `${tag}: bundles`);
      const text = JSON.stringify(r);
      for (const foreign of [theirs.m1.id, theirs.m2.id, theirs.m1.content, theirs.m2.content, theirs.text, theirs.sentenceId, `only ${tag === 'a' ? 'b' : 'a'}`]) {
        assert.ok(!text.includes(foreign), `${tag}: nothing of the other person is anywhere in the answer`);
      }
    }
    // The claim's material: only the person's own picture, keys and vocabulary.
    const list = await stretch(A);
    const g = await claimFor(A);
    assert.deepEqual([g.material.picture, sorted(g.material.vocabulary), sorted(g.material.keys.map((k) => k.memoryId))],
      [[{ id: a1.sentenceId, sentence: a1.text }], ['only a', 'shared'], sorted([a1.m1.id, a1.m2.id])], 'the claim: the person\'s own organization only');
    assert.ok(!JSON.stringify(g.material).includes(b1.m1.id) && !JSON.stringify(g.material).includes(b1.text));
    // The person's command cannot key or rest on the other person's Memories, nor drop the other person's sentence.
    assert.equal(await complete2(g.episode_id, 1, formationOf(), orgOf({ keys: [keyOf(b1.m1, 'taken')], pictureDrop: [b1.sentenceId],
      pictureAdd: [sent(sentence(), [list[0].id, b1.m1.id])] })), 'COMPLETED');
    assert.deepEqual([await organized(A.u), await organized(B.u), ids(await pictureOf(B.u))], [[2, 1], [2, 1], [b1.sentenceId]], 'nothing crossed');
  });
}

// ------------------------------------------------------------------------------------------------------------------- T1
async function topics(report) {
  await section(report, 'T1 topics untouched: public.conversation_threads of every person of this run is row for row what it was before any key or sentence was written', async () => {
    let total = 0;
    for (const u of committedUsers) {
      const now = await topicsOf(u);
      assert.deepEqual(now, topicsBefore.get(u), 'the person\'s topic rows');
      total += now.n;
    }
    assert.equal(total, committedUsers.length, 'one topic row a person, as the fixture made them');
    assert.ok(await count(`SELECT count(*) FROM ${KEYS} WHERE user_id = ANY ($1::uuid[])`, [committedUsers]) > 50, 'the people of this run carry keys');
    evidence.T1 = { people: committedUsers.length, topics: total };
  });
}

// ------------------------------------------------------------------------------------------------------------------- E1
const eraseRun = async (run, budget) => (await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, budget]))[0];
/** READ of the owner-only residue check (superuser): no application role may call it. */
const remaining = async (run) => (await one('SELECT cognition_private.erasure_remaining_v1(r) AS x FROM cognition_private.erasure_runs r WHERE r.id = $1', [run])).x;

async function erasure(report) {
  await section(report, 'E1a a FORGET\'s run: every sentence formed before it and the forgotten Memory\'s keys go; residue is reported and removed by another pass; a sentence formed after the request stays', async () => {
    const F = await world();
    const o = await organize(F, (m) => orgOf({ keys: [keyOf(m[0], 'kf one'), keyOf(m[1], 'kf two')], pictureAdd: [sent(sentence(), [m[0].id]), sent(sentence(), [m[1].id])] }), { n: 3 });
    const [f1, f2] = o.memories;
    assert.deepEqual(await organized(F.u), [2, 2]);
    await bar(F.u, f1);   // the FORGET: the product's suppression command opens the OWNER_DELETION run in its own commit
    const run = (await one("SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = 'MEMORY' AND subject_id = $2", [F.u, f1.id]));
    assert.equal(run?.state, 'PENDING', 'the run is open');
    assert.equal((await validOf(F.u)).length, 1, 'at once: the sentence on the forgotten Memory is not valid; the other still is');
    assert.equal(await remaining(run.id), true, 'before any step: the run has residue');
    // Step 0 alone.
    const pass1 = await eraseRun(run.id, 1);
    assert.deepEqual([pass1.outcome, pass1.next_step], ['IN_PROGRESS', 1]);
    assert.deepEqual([(await pictureOf(F.u)).length, (await keysOf(F.u)).includes(keyLine(f2, 'kf two'))], [0, true], 'step 0: EVERY sentence formed before the run is gone; a live Memory\'s key stays');
    // RESIDUE (superuser inserts): a sentence dated before the request, and one formed after it.
    const [late, after] = [randomUUID(), randomUUID()];
    await q(`INSERT INTO ${PICTURE} (id, user_id, sentence, memory_ids, episode_id, formed_at)
             VALUES ($1, $2, 'جملة اصطناعية قبل الطلب', $3::uuid[], $4, (SELECT r.requested_at - interval '1 second' FROM cognition_private.erasure_runs r WHERE r.id = $5))`, [late, F.u, [f2.id], o.episode, run.id]);
    await q(`INSERT INTO ${PICTURE} (id, user_id, sentence, memory_ids, episode_id) VALUES ($1, $2, 'جملة اصطناعية بعد الطلب', $3::uuid[], $4)`, [after, F.u, [f2.id], o.episode]);
    const pass2 = await eraseRun(run.id, 64);
    assert.deepEqual([pass2.outcome, pass2.run_state, pass2.next_step], ['IN_PROGRESS', 'EXPANDED', 0], 'the pass ended with residue: the run is not finished, it starts over');
    assert.deepEqual([await count('SELECT count(*) FROM public.memories WHERE id = $1', [f1.id]), sorted(ids(await pictureOf(F.u))), await remaining(run.id)], [0, sorted([late, after]), true],
      'the Memory is erased; the sentence dated before the request is what remains');
    assert.equal(await control(async () => { await q(`DELETE FROM ${PICTURE} WHERE id = $1`, [late]); return remaining(run.id); }), false, 'CONTROL (rolled back): without that sentence nothing remains - it IS the residue');
    const pass3 = await eraseRun(run.id, 64);
    assert.deepEqual([pass3.outcome, pass3.run_state], ['ERASED', 'ERASED'], 'another pass removes it and the run ends');
    assert.deepEqual([ids(await pictureOf(F.u)), await keysOf(F.u), await remaining(run.id)], [[after], [keyLine(f2, 'kf two')], false],
      'no sentence formed before the run remains; the one formed after it stays; the forgotten Memory\'s key is gone, the live Memory\'s stays');
    assert.deepEqual(ids(await validOf(F.u)), [after], 'and the later sentence is valid');
  });

  await section(report, 'E1b a consent erasure (the product\'s erase-now command): no sentence and no key remains; the residue check reports each and the erasure removes it', async () => {
    const G = await world();
    await setMode(G.u, 'PICTURE', 'ACTIVE');
    const o = await organize(G, (m) => orgOf({ keys: [keyOf(m[0], 'kg one', ['g']), keyOf(m[1], 'kg two')], pictureAdd: [sent(sentence(), [m[0].id]), sent(sentence(), [m[1].id])] }));
    assert.deepEqual(await organized(G.u), [2, 2]);
    const [answer] = await server('SELECT outcome, run_state FROM public.server_erase_cognitive_understanding_now_v1($1, $2)', [G.u, randomUUID()]);
    assert.deepEqual([answer.outcome, answer.run_state], ['ERASED', 'ERASED'], 'the consent erasure ran to its end');
    assert.deepEqual([await organized(G.u), await count('SELECT count(*) FROM public.memories WHERE user_id = $1', [G.u])], [[0, 0], 0], 'no key, no sentence (and no Memory)');
    assert.deepEqual(await read(G.u, { retained: ids(o.memories), wanted: ['kg one'], terms: ['g'] }), { state: 'UNUSABLE' });
    const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [G.u])).id;
    assert.equal(await remaining(run), false, 'the finished run has no residue');
    // RESIDUE PROBES (superuser, each inside a rolled-back transaction, the foreign keys suspended - the Memories and the
    // episode are gone): a key; a sentence dated before the request; a sentence formed after it. The run is ERASED and can
    // no longer be stepped, so the step's own function is called directly.
    const erase = async () => Number((await one('SELECT cognition_private.erase_knowledge_organization_v1(r) AS n FROM cognition_private.erasure_runs r WHERE r.id = $1', [run])).n);
    const probe = async (insert) => control(async () => {
      await q("SET LOCAL session_replication_role = 'replica'");
      await insert();
      const before = await remaining(run);
      const erased = await erase();
      return [before, erased, await remaining(run), await organized(G.u)];
    });
    assert.deepEqual(await probe(() => q(`INSERT INTO ${KEYS} (memory_id, user_id, context_key) VALUES ($1, $2, 'residue')`, [randomUUID(), G.u])), [true, 1, false, [0, 0]], 'a key is residue of a consent erasure, and is erased');
    assert.deepEqual(await probe(() => q(`INSERT INTO ${PICTURE} (user_id, sentence, memory_ids, episode_id, formed_at)
      VALUES ($1, 'جملة', $2::uuid[], $3, (SELECT r.requested_at FROM cognition_private.erasure_runs r WHERE r.id = $4))`, [G.u, [randomUUID()], randomUUID(), run])), [true, 1, false, [0, 0]],
    'a sentence formed up to the request is residue, and is erased');
    assert.deepEqual(await probe(() => q(`INSERT INTO ${PICTURE} (user_id, sentence, memory_ids, episode_id) VALUES ($1, 'جملة', $2::uuid[], $3)`, [G.u, [randomUUID()], randomUUID()])), [false, 0, false, [0, 1]],
      'a sentence formed after the request is not this run\'s');
    assert.deepEqual(await organized(G.u), [0, 0], 'the probes left nothing');
  });

  await section(report, 'E1c a consent erasure stepped (withdrawal, then the due run): step 0 removes every key and sentence; a key written meanwhile is residue, and another pass removes it', async () => {
    const G = await world();
    await organize(G, (m) => orgOf({ keys: [keyOf(m[0], 'kw one'), keyOf(m[1], 'kw two')], pictureAdd: [sent(sentence(), [m[0].id])] }));
    assert.deepEqual(await organized(G.u), [2, 1]);
    assert.equal((await server('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [G.u, randomUUID()]))[0].outcome, 'WITHDRAWN');
    assert.deepEqual(await organized(G.u), [2, 1], 'the withdrawal itself erases nothing yet');
    // BACK-DATING (superuser, 0286's own): the withdrawal is made due.
    await replica(() => q("UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - interval '31 days', erase_due_at = withdrawn_at - interval '1 day' WHERE user_id = $1", [G.u]));
    await server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
    const run = (await one("SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [G.u]));
    assert.equal(run?.state, 'PENDING', 'the due withdrawal is scheduled');
    assert.equal(await remaining(run.id), true);
    const pass1 = await eraseRun(run.id, 1);
    assert.deepEqual([pass1.outcome, pass1.next_step, await organized(G.u)], ['IN_PROGRESS', 1, [0, 0]], 'step 0: no key and no sentence remains');
    // RESIDUE (superuser, the foreign key suspended so that the row does not go with its Memory): a key of the person.
    await replica(() => q(`INSERT INTO ${KEYS} (memory_id, user_id, context_key) VALUES ($1, $2, 'residue')`, [randomUUID(), G.u]));
    const pass2 = await eraseRun(run.id, 64);
    assert.deepEqual([pass2.outcome, pass2.run_state, pass2.next_step, await organized(G.u), await remaining(run.id)], ['IN_PROGRESS', 'EXPANDED', 0, [1, 0], true],
      'the pass ended with the key still there: residue, the run starts over');
    assert.equal(await control(async () => { await q(`DELETE FROM ${KEYS} WHERE user_id = $1`, [G.u]); return remaining(run.id); }), false, 'CONTROL (rolled back): without the key nothing remains');
    const pass3 = await eraseRun(run.id, 64);
    assert.deepEqual([pass3.outcome, await organized(G.u), await remaining(run.id)], ['ERASED', [0, 0], false], 'another pass removes it and the run ends');
  });
}

async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [left] = await rows(`SELECT (SELECT count(*) FROM ${KEYS} WHERE user_id = $1)::int AS keys,
      (SELECT count(*) FROM ${PICTURE} WHERE user_id = $1)::int AS sentences,
      (SELECT count(*) FROM public.memories WHERE user_id = $1)::int AS memories,
      (SELECT count(*) FROM public.memory_retrieval_profiles WHERE user_id = $1)::int AS profiles,
      (SELECT count(*) FROM public.hypotheses WHERE user_id = $1)::int AS readings,
      (SELECT count(*) FROM public.conversation_threads WHERE user_id = $1)::int AS topics,
      (SELECT count(*) FROM public.post_response_intelligence_executions WHERE user_id = $1)::int AS executions,
      (SELECT count(*) FROM cognition_private.formation_episodes WHERE user_id = $1)::int AS episodes,
      (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1)::int AS modes,
      (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)::int AS heads`, [u]);
    assert.deepEqual(left, { keys: 0, sentences: 0, memories: 0, profiles: 0, readings: 0, topics: 0, executions: 0, episodes: 0, modes: 0, heads: 0 }, `${label}: nothing of the person remains`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

runVerifier('0289', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the verifier runs on a database whose catalogue is empty');
  assert.deepEqual(await server(CLAIM2, [QUIET_MS, LEASE_MS]), [], 'no stretch of an earlier run is due');
  const report = createScenarioReport('0289', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('keys'); await keys(report);
  setStage('picture'); await picture(report);
  setStage('shape'); await shape(report);
  setStage('fences'); await fences(report);
  setStage('active knowledge'); await activeKnowledge(report);
  setStage('isolation'); await isolation(report);
  setStage('topics'); await topics(report);
  setStage('erasure'); await erasure(report);
  setStage('account');
  await section(report, 'E1d the account erasure leaves no row in either table (nor anything else of the person)', async () => {
    const people = [...committedUsers];
    const held = await organized0(people);
    assert.ok(held[0] > 50 && held[1] > 10, 'the erasure is proven on a database that holds keys and sentences');
    assert.deepEqual(await server(CLAIM2, [QUIET_MS, LEASE_MS]), [], 'nothing is left due by this verifier');
    await erase(); await removeText();
    assert.deepEqual(await organized0(people), [0, 0], 'no key and no sentence of the people of this run remains');
    assert.deepEqual([await count(`SELECT count(*) FROM ${KEYS}`), await count(`SELECT count(*) FROM ${PICTURE}`)], [0, 0], 'nor of anyone');
    evidence.E1 = { people: people.length, keys: held[0], sentences: held[1] };
  });
  report.print();
  console.log(`0289 EVIDENCE ${JSON.stringify(evidence)}`);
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

async function organized0(people) {
  return [await count(`SELECT count(*) FROM ${KEYS} WHERE user_id = ANY ($1::uuid[])`, [people]), await count(`SELECT count(*) FROM ${PICTURE} WHERE user_id = ANY ($1::uuid[])`, [people])];
}
