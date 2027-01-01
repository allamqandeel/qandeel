// ANDEEL - R3 WP4-B: does what Luna understood reach what the map reads? Free: it only reads a finished run's disposable database, through the
// same calls the app makes, as that person. It says what the SERVER gives the map; drawing and movement on a phone are WP7's.
//   node r3b-cosmos.mjs --run=<run folder> [--out=<file>]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'); const need = createRequire(import.meta.url);
const pg = createRequire(join(REPO, 'apps', 'api', 'package.json'))('pg'); const { plain, textsOf } = need('../final/final-watch.cjs');
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3); const run = arg('run'); const json = (f) => JSON.parse(readFileSync(join(run, f), 'utf8'));
const db = json('started.json').db; if (!/^isr_[a-z0-9_]+$/u.test(db)) throw new Error('not a disposable database');
const c = new pg.Client({ host: '127.0.0.1', port: 55840, user: 'postgres', password: 'postgres', database: db }); await c.connect();
const rows = async (sql, p = []) => (await c.query(sql, p)).rows; const user = (await rows('SELECT id FROM auth.users'))[0].id;
/** As the app: their own signed-in calls, in a transaction that changes nothing. */
async function theirs(sql, p = []) { await c.query('BEGIN READ ONLY'); try { await c.query("SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [user, JSON.stringify({ sub: user, role: 'authenticated' })]); await c.query('SET LOCAL ROLE authenticated'); return (await c.query(sql, p)).rows; } finally { await c.query('ROLLBACK'); } }
const given = []; const problems = []; const keep = (v) => { given.push(v); return v; }; const wrong = (what, detail) => problems.push({ what, ...detail });

const hypotheses = await rows('SELECT id, statement, status, version, created_at, supporting_evidence_ids FROM public.hypotheses WHERE user_id = $1 ORDER BY created_at', [user]);
const sources = await rows('SELECT reading_id, source_reading_id FROM cognition_private.reading_sources');
const events = await rows('SELECT hypothesis_id, to_status, to_version FROM public.historical_reading_events ORDER BY hypothesis_id, to_version');
const bound = await rows('SELECT hypothesis_id, thread_id, session_id, bound_sp, unbound_sp FROM public.thread_reading_bindings');
const world = keep((await theirs('SELECT * FROM public.get_user_current_personal_world_v1()'))[0]).threads; const topics = [];
for (const t of world) {
  let after = null; const readings = []; let first = null;
  for (let page = 0; page < 40; page += 1) { const k = keep((await theirs('SELECT * FROM public.get_my_thread_knowledge_v2($1, 32, NULL, $2)', [t.id, after]))[0]); first ??= k; readings.push(...k.readings); after = k.next_after; if (!after) break; }
  topics.push({ id: t.id, name: t.name?.text ?? null, by: t.name?.source ?? null, home: t.home, relations: first.relations, sessions: first.sessions, readings });
}
const shown = new Map(); for (const t of topics) for (const r of t.readings) { const id = r.id ?? r.readingId ?? r.reading_id; (shown.get(id) ?? shown.set(id, []).get(id)).push(t.name); }
const LIVE = ['ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK']; const understandings = [];
for (const h of hypotheses) {
  const held = bound.filter((b) => b.hypothesis_id === h.id && b.unbound_sp === null); const on = shown.get(h.id) ?? []; const steps = events.filter((e) => e.hypothesis_id === h.id).map((e) => e.to_status);
  understandings.push({ statement: h.statement, status: h.status, version: h.version, on, evidence: h.supporting_evidence_ids.length, steps, grewFrom: sources.filter((s) => s.reading_id === h.id).map((s) => hypotheses.find((x) => x.id === s.source_reading_id)?.statement ?? 'GONE') });
  if (LIVE.includes(h.status) && held.length > 0 && on.length === 0) wrong('A_LIVE_UNDERSTANDING_IS_NOT_ON_ITS_TOPIC', { statement: h.statement });
  if (['ABSORBED', 'RETIRED', 'REJECTED'].includes(h.status) && steps.length > 0 && steps.at(-1) !== h.status) wrong('ITS_LAST_STEP_IS_NOT_IN_HISTORY', { statement: h.statement });
}
// Each conversation at its end and at every earlier moment: what was formed later is never in it, and a topic stands where it stands now.
const clocks = await rows('SELECT session_id, current_sp FROM public.session_semantic_clocks WHERE user_id = $1', [user]); const moments = []; const home = new Map(world.map((t) => [t.id, JSON.stringify(t.home)]));
const places = (v, into = []) => { if (Array.isArray(v)) v.forEach((x) => places(x, into)); else if (v && typeof v === 'object') { if (v.home && v.id) into.push([v.id, JSON.stringify(v.home)]); Object.values(v).forEach((x) => places(x, into)); } return into; };
let words = 0;
for (const s of clocks) for (let tc = 1; tc <= s.current_sp; tc += 1) {
  let p; try { p = keep((await theirs('SELECT * FROM public.get_session_historical_projection_v2($1, $2)', [s.session_id, tc]))[0]); } catch (e) { moments.push({ session: s.session_id, tc, refused: e.message }); continue; }
  if (!p) { moments.push({ session: s.session_id, tc, refused: 'nothing given' }); continue; }
  const ids = (p.readings ?? []).map((r) => r.id ?? r.readingId ?? r.hypothesis_id); moments.push({ session: s.session_id, tc, readings: ids.length, topics: (p.threads ?? []).length });
  for (const id of ids) { const first = Math.min(...bound.filter((b) => b.hypothesis_id === id && b.session_id === s.session_id).map((b) => b.bound_sp)); if (Number.isFinite(first) && first > tc) wrong('LATER_KNOWLEDGE_IN_AN_EARLIER_MOMENT', { session: s.session_id, tc, first, id }); }
  for (const [id, at] of places(p.threads)) if (home.has(id) && home.get(id) !== at) wrong('A_TOPIC_STANDS_ELSEWHERE', { id, tc });
  if (tc === s.current_sp) for (const id of ids) words += keep(await theirs('SELECT * FROM public.get_my_reading_words_v1($1, $2, $3)', [s.session_id, tc, id]).catch(() => [])).length;
}
const withdrawn = existsSync(join(run, 'withdrawn.json')) ? json('withdrawn.json').withdrawn : []; const all = ` ${textsOf(given).join(' | ')} `;
for (const w of withdrawn) if (plain(w.text).split(' ').length >= 5 && all.includes(` ${plain(w.text)} `)) wrong('WITHDRAWN_WORDS_REACH_THE_MAP', { id: w.id, kind: w.kind });
const report = { db, topics: topics.map(({ id: _id, readings, sessions, ...t }) => ({ ...t, readings: readings.length, conversations: Array.isArray(sessions) ? sessions.length : sessions })), understandings, momentsRead: moments.length, refused: moments.filter((m) => m.refused), mostReadings: Math.max(0, ...moments.map((m) => m.readings ?? 0)), words, withdrawn: withdrawn.length, problems };
if (arg('out')) writeFileSync(arg('out'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ topics: topics.length, named: topics.filter((t) => t.name).length, relations: topics.reduce((n, t) => n + (t.relations?.length ?? 0), 0), understandings: understandings.length, onTheMap: understandings.filter((u) => u.on.length > 0).length, absorbed: understandings.filter((u) => u.status === 'ABSORBED').length, moments: moments.length, refused: report.refused.length, words, withdrawn: withdrawn.length, problems: problems.length }));
for (const p of problems.slice(0, 8)) console.log(JSON.stringify(p)); await c.end();
