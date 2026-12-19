#!/usr/bin/env node
// ISR-01 ARC 1 Stage 2 focused completion - the consolidation recovery path, END TO END, free (simulated provider).
//
// ONE run of the real composition (isr-launch --simulated --stage2=active --episode-close=silence) over the synthetic
// case cases/stage2-discovery.json with fixtures/stage2-discovery.cjs: the live reading misses a matter told in the first
// conversation, the person never writes in it again, the PRODUCT's own scan offers the ended episode, the consolidation
// judges the matter a topic, and the existing establishment authority creates it. This script asserts what that run left:
// counts, codes and booleans only.
//
//   node scripts/intel-semantic-review-01/isr-stage2-discovery.mjs --template=<db> [--port=55640] [--run-dir=<a finished run>]
//
// --live  THE REGRESSION OF THE BLOCKING DEFECT of 2026-12-18 (case stage2-discovery-live): the reading's own proposal is
//         refused, the item is owed, the incremental consolidation establishes the topic WHILE the conversation is going on,
//         and the person's next two turns are analysed and bound to it. Before the correction in 0278 the first of them
//         left its batch PARTIAL for ever and every later analysis of the person was refused.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const opt = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const PORT = opt('port') ?? '55640';
const TEMPLATE = opt('template');
const LIVE = process.argv.includes('--live');
const CASE = LIVE ? 'stage2-discovery-live' : 'stage2-discovery';
const ROOT = resolve(opt('out-root') ?? `E:/QANDEEL_REPORTS/INTEL-SEMANTIC-REVIEW-01/runs/simulated/S2F-${CASE.slice(7)}`);
let dir = opt('run-dir');
if (!dir) {
  if (!TEMPLATE) { console.error('NOT RUN: --template=<database> (or --run-dir=<a finished run>) is required'); process.exit(2); }
  const run = spawnSync(process.execPath, [join(HERE, 'isr-launch.mjs'), '--simulated', `--case=${join(HERE, 'cases', `${CASE}.json`)}`, `--template=${TEMPLATE}`, `--db-port=${PORT}`,
    `--out-root=${ROOT}`, '--stage2=active', ...(LIVE ? [] : ['--episode-close=silence', '--episode-silence-ms=60000']), `--fixtures=${join(HERE, 'fixtures', 'stage2-discovery.cjs')}`], { cwd: REPO, encoding: 'utf8' });
  if (run.status !== 0) { console.error(run.stdout, run.stderr); process.exit(1); }
  dir = readdirSync(ROOT).filter((d) => d.endsWith(`-${CASE}`)).sort().map((d) => join(ROOT, d)).pop();
}
const read = (f) => (existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), 'utf8')) : null);
const summary = read('summary.json'); const started = read('started.json'); const person = read('person.json'); const seen = read('fixture-observations.json');
const { Client } = createRequire(join(REPO, 'apps', 'api', 'package.json'))('pg');
const db = new Client({ connectionString: `postgres://postgres:postgres@127.0.0.1:${PORT}/${started.db}` });
await db.connect();
const q = async (sql, args = [person.user]) => (await db.query(sql, args)).rows;
const u = person.user;

if (LIVE) {
  const threads = await q('SELECT t.id, t.created_at, (t.established_session_id IS NULL) AS detached FROM public.conversation_threads t WHERE t.user_id = $1');
  const turns = await q("SELECT t.created_at FROM public.conversation_turns t JOIN public.conversation_sessions s ON s.id = t.session_id WHERE s.user_id = $1 AND t.role = 'USER' ORDER BY t.created_at");
  const results = await q("SELECT r.outcome, (r.thread_id IS NOT NULL) AS on_topic FROM public.conversation_thread_semantic_unit_results r JOIN public.conversation_units cu ON cu.id = r.cu_id WHERE r.user_id = $1 AND cu.source_role = 'USER' ORDER BY r.session_position");
  const states = await q('SELECT public.conversation_full_semantic_batch_state_v1(b.session_id, b.user_id, b.source_turn_id, b.id) AS v, count(*)::int n FROM public.conversation_unit_commit_batches b WHERE b.user_id = $1 GROUP BY 1');
  const work = await q('SELECT scope_kind, state, cognitive_outcome FROM cognition_private.consolidation_work WHERE user_id = $1');
  const [session] = await q('SELECT id FROM public.conversation_sessions WHERE user_id = $1');
  const context = await q('SELECT 1 FROM public.get_conversation_full_semantic_runtime_context_v1($2, $1)', [u, session.id]).then(() => 'READABLE', (e) => `REFUSED ${e.message}`);
  await db.end();
  const checks = [];
  const check = (id, what, ok, detail) => checks.push({ id, what, result: ok ? 'PASS' : 'FAIL', detail });
  check('L-01', 'the run completed: every turn answered, none failed', summary?.replayed === 3 && summary?.failedTurns === 0, { replayed: summary?.replayed, failed: summary?.failedTurns });
  check('L-02', 'the topic was established by the incremental consolidation WHILE the conversation was going on (after the first turn, before the second)',
    threads.length === 1 && threads[0].detached && work.some((w) => w.scope_kind === 'ITEM' && w.state === 'DONE' && w.cognitive_outcome === 'KNOWLEDGE_CHANGED')
    && turns.length === 3 && new Date(threads[0].created_at) > new Date(turns[0].created_at) && new Date(threads[0].created_at) < new Date(turns[1].created_at), { threads: threads.length, work });
  check('L-03', 'the next turn was analysed and BOUND to that topic in the same conversation, and the turn after it attends it', results.length === 3 && !results[0].on_topic
    && results[1].outcome === 'ACTIVATE_EXISTING_IN_SESSION' && results[1].on_topic && results[2].outcome === 'ATTEND_EXISTING' && results[2].on_topic, results);
  check('L-04', 'every committed batch of the conversation is COMPLETE (the batch of the binding unit was PARTIAL before the correction)', states.length === 1 && states[0].v === 'COMPLETE', states);
  check('L-05', 'the conversation can still be analysed: its runtime context is readable, and the reading of both later turns was shown the topic', context === 'READABLE'
    && (seen?.interpretations ?? []).slice(1).every((i) => i.topicsShown === 1), { context, interpretations: seen?.interpretations });
  for (const c of checks) console.log(`${c.result.padEnd(5)} ${c.id}  ${c.what}${c.result === 'FAIL' ? `
        ${JSON.stringify(c.detail)}` : ''}`);
  const failed = checks.filter((c) => c.result === 'FAIL').length;
  console.log(`
${checks.length - failed} of ${checks.length} passed; run ${dir}; database ${started.db}; paid USD 0`);
  process.exit(failed ? 1 : 0);
}
const sessions = await q('SELECT s.id, (SELECT max(cu.session_position) FROM public.conversation_units cu WHERE cu.session_id = s.id) AS head, (SELECT max(t.created_at) FROM public.conversation_turns t WHERE t.session_id = s.id) AS last_turn FROM public.conversation_sessions s WHERE s.user_id = $1 ORDER BY s.created_at');
const [first, second] = sessions;
const threads = await q(`SELECT t.id, t.created_at, (t.established_session_id IS NULL AND t.established_cu_id IS NULL AND t.established_sp IS NULL AND t.grounding_emerging_focus_id IS NULL) AS detached,
    EXISTS (SELECT 1 FROM public.conversation_thread_homes h WHERE h.thread_id = t.id) AS home,
    (SELECT count(*)::int FROM public.conversation_thread_identity_evidence ie WHERE ie.thread_id = t.id) AS dossier,
    (SELECT count(*)::int FROM public.conversation_thread_establishment_events e WHERE e.thread_id = t.id) AS events
  FROM public.conversation_threads t WHERE t.user_id = $1 ORDER BY t.created_at`);
const T = threads[0]?.id ?? null;
const revisions = await q('SELECT revision_kind, author, (anchor_session_id IS NULL AND source_cu_id IS NULL) AS unanchored, count(*)::int n FROM cognition_private.understanding_revisions WHERE user_id = $1 AND thread_id = $2 GROUP BY 1, 2, 3 ORDER BY 1', [u, T]);
const work = await q('SELECT session_id, scope_kind, trigger, state, cognitive_outcome FROM cognition_private.consolidation_work WHERE user_id = $1 ORDER BY created_at');
const told = await q(`SELECT cu.id, cu.session_position AS sp, (x.thread_id IS NOT DISTINCT FROM $3::uuid) AS now_on_topic,
    ((SELECT a.thread_id FROM cognition_private.projected_unit_results_v1($2, $4) a WHERE a.cu_id = cu.id) IS NULL) AS then_no_topic
  FROM public.conversation_units cu LEFT JOIN cognition_private.projected_unit_results_v1(NULL, NULL) x ON x.cu_id = cu.id
  WHERE cu.user_id = $1 AND cu.session_id = $2 AND cu.source_role = 'USER' ORDER BY cu.session_position`, [u, first.id, T, first.head]);
const ofFirst = (await q(`SELECT count(DISTINCT x.thread_id)::int n FROM cognition_private.projected_unit_results_v1(NULL, NULL) x JOIN public.conversation_units cu ON cu.id = x.cu_id WHERE cu.user_id = $1 AND cu.session_id = $2 AND x.thread_id IS NOT NULL`, [u, first.id]))[0].n;
const name = async (session, sp) => (await q('SELECT name_text AS v FROM cognition_private.understanding_name_at_v1($1, $2, $3, $4)', [u, T, session, sp]))[0]?.v ?? null;
const nameNow = T ? await name(null, null) : null;
const nameThen = T ? await name(first.id, first.head) : null;
const context = T ? await q('SELECT 1 FROM public.get_conversation_thread_lifecycle_runtime_context_v1($2, $1)', [u, second.id]).then(() => 'READABLE', (e) => `REFUSED ${e.message}`) : null;
await db.end();

const checks = [];
const check = (id, what, ok, detail) => checks.push({ id, what, result: ok ? 'PASS' : 'FAIL', detail });
const closes = summary?.episodeClose?.conversations ?? [];
check('D-01', 'the run completed: every turn answered, none failed', summary?.replayed === 3 && summary?.failedTurns === 0, { replayed: summary?.replayed, failed: summary?.failedTurns });
check('D-02', 'the live reading made NO topic while the person was writing (it was shown none and opened none)', (seen?.interpretations ?? []).slice(0, 2).every((i) => i.topicsShown === 0) && threads.every((t) => new Date(t.created_at) > new Date(first.last_turn)), { interpretations: seen?.interpretations });
check('D-03', 'the PRODUCT offered each ended episode by itself (no further message, no harness call) and the worker finished it', closes.length === 2 && closes.every((c) => c.offeredByProduct === true)
  && work.length === 2 && work.every((w) => w.scope_kind === 'EPISODE' && w.trigger === 'EPISODE_BOUNDARY' && w.state === 'DONE'), { closes: closes.map((c) => ({ c: c.conversation, offeredByProduct: c.offeredByProduct, offerMs: c.offerMs })), work: work.map((w) => `${w.state}/${w.cognitive_outcome}`) });
check('D-04', 'the matter of the closed conversation is ONE topic, established by the consolidation through the establishment authority: a Home and an identity dossier', ofFirst === 1 && threads.length >= 1 && threads.every((t) => t.home && t.dossier > 0)
  && work.find((w) => w.session_id === first.id)?.cognitive_outcome === 'KNOWLEDGE_CHANGED', threads.map(({ id, created_at, ...t }) => t));
check('D-05', 'D-3: the topic belongs to no conversation position (origin-detached, no establishment event) and every revision of it is unanchored', threads.length >= 1 && threads.every((t) => t.detached && t.events === 0)
  && revisions.length > 0 && revisions.every((r) => r.author === 'CONSOLIDATION' && r.unanchored) && ['NAME', 'GIST', 'REATTRIBUTION'].every((k) => revisions.some((r) => r.revision_kind === k)), revisions);
check('D-06', 'current understanding evolved: both of the person\'s units of the closed conversation are on the topic, and it has a name', told.length === 2 && told.every((x) => x.now_on_topic) && typeof nameNow === 'string' && nameNow.length > 0, { units: told.map((x) => x.now_on_topic), named: nameNow !== null });
check('D-07', 'no hindsight: as of the last position the closed conversation reached, the units are on no topic and the topic has no name', told.length === 2 && told.every((x) => x.then_no_topic) && nameThen === null, { units: told.map((x) => x.then_no_topic), namedThen: nameThen !== null });
check('D-08', 'a later conversation is analysed with the topic as an EXISTING topic (the frozen chain reads the person; the reading was shown one topic)', context === 'READABLE' && seen?.interpretations?.[2]?.topicsShown === 1, { context, shown: seen?.interpretations?.[2] });
for (const c of checks) console.log(`${c.result.padEnd(5)} ${c.id}  ${c.what}${c.result === 'FAIL' ? `\n        ${JSON.stringify(c.detail)}` : ''}`);
const failed = checks.filter((c) => c.result === 'FAIL').length;
console.log(`\n${checks.length - failed} of ${checks.length} passed; run ${dir}; database ${started.db}; paid USD 0`);
process.exit(failed ? 1 : 0);
