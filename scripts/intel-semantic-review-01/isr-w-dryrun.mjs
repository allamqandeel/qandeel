// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1 Stage 3 - THE W DRY-RUN TOOL (Phase C §9.5 item 2, A1-C4 / A1-C5; WP3.4).
// STAGE 6A (0304, 2026-12-24): this checkout has ONE path. What this tool starts or compares that is not on it (the per-message capture,
// consolidation, stewardship, the LEGACY and per-responsibility modes) no longer exists here. Its stored runs stay readable; to run it
// again as it was, check out the tag andeel-recovery-unified-pre-6a1. Today's paid and free runs: stage4/isr-stage4-launch.mjs.
// Operator-only; never a CI step; never imported by production code.
//
//   node scripts/intel-semantic-review-01/isr-w-dryrun.mjs --simulated --label=<l> --source-run=<abs run dir> --reference=<abs case dir|file>
//        --out-root=<abs> [--db-port=55640] [--lane-cap-usd=<x> --state-dir=<abs>] [--ceiling-usd=0.50]
//        [--plan=none|oracle|<abs plan.json>] [--fixtures=<abs module>] [--keep-copy] [--interpretation-active]
//   node scripts/intel-semantic-review-01/isr-w-dryrun.mjs --paid --confirm-cap-usd=37.00 --preflight=<abs record> --label=<l> --source-run=<abs>
//        --reference=<abs> --out-root=<abs> --lane-cap-usd=<x> --state-dir=<abs spend\lanes\<label>-L1> --ceiling-usd=<x> [--db-port=55640]
//
// --source-run names a KEPT run (its started.json names its database: W is runs\B0v\W\<stamp>-w-world, database
// isr_p20261215002427_fb57d7 on 127.0.0.1:55640; an E1 run works the same way). --reference names the run's case (W's is
// validation\private\W; the scorer reads only its labels; nothing of it is printed or written).
//
// THE FLOW (the source is never written):
//   1. SOURCE DIGEST, read-only: a READ ONLY transaction on a connection opened with default_transaction_read_only = on
//      computes a content-free digest (md5 of ids, attributions, statuses, modes and counts). The connection is closed.
//   2. BYTE COPY: CREATE DATABASE <copy> TEMPLATE <source> (PostgreSQL copies the files; it refuses while anyone else is
//      connected to the source, so nothing writes the source during the copy). The copy's name is new and ^isr_wd_.
//   3. UPGRADE THE COPY: the migrations present at this head and absent at the run's head (git ls-tree), applied in order to
//      the COPY only (the database keeps no migration ledger; the run's head says what it was built with).
//   4. STEWARDSHIP ACTIVE IN THE COPY ONLY: cognitive consent on a synthetic text of the copy (when not already given) and
//      operator_set_activation_mode_v1(person, 'STEWARDSHIP', 'ACTIVE'). Every other responsibility keeps its source mode, except
//      INTERPRETATION with --interpretation-active (contract amendment 2: a SPLIT runs on the marked path only then).
//   4b. EPISODES IN THE COPY ONLY: each conversation's episodes materialised by the product's own derivation (0240), so a world
//      made before 0240 has the ended episodes stewardship is triggered by.
//   5. BEFORE snapshot of the copy; the ORACLE plan, when asked, is derived from it and the reference (simulated only).
//   6. STEWARDSHIP ONLY: isr-stewardship-run.ts under isr-guard.cjs (simulated: + the stand-in transport), its adapter lane A's
//      entry (the paid path) or, simulated only, the controlled plan writer.
//   7. AFTER snapshot; A1-C4 / A1-C5 (isr-stage3-measures.mjs wRepair) and the copy's stewardship measures (C1, C2, S1).
//   8. SOURCE DIGEST again: it must be identical (SOURCE_UNTOUCHED); the copy is dropped unless --keep-copy (only the copy
//      this run created is ever dropped).
// Output (content-free: ids, kinds, codes, counts, digests): <out-root>\<stamp>-wdry\report.json, summary.json, calls.json.
//
// THE PREFLIGHT RULE holds as for isr-batch.mjs: --paid refuses, BEFORE the key is read, unless the record
// spend\lanes\<label>.w-dryrun-preflight.json (isr-preflight.mjs --tool=w-dryrun) passes for this exact command, head and tree.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import profileLib from './isr-profile.cjs';
import dumpLib from './isr-stage3-dump.cjs';
import { committedPlacement, duplicatesAmong, inForceOf, mapCase, overturns, stewardshipRemovals, wRepair } from './isr-stage3-measures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const REPORTS = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01';
const SPEND_ROOT = join(REPORTS, 'spend');
const CAP_USD = profileLib.TOTAL_CAP_USD;
const KEY_FILE = join(homedir(), '.qandeel', 'openai-api-key.txt');
const pg = createRequire(join(REPO, 'apps', 'api', 'package.json'))('pg');
const say = (l) => console.log(`[isr-01 w-dryrun] ${l}`);
const refuse = (w) => { console.error(`[isr-01 w-dryrun] NOT RUN: ${w}; nothing was sent.`); process.exit(2); };

const FLAGS = ['simulated', 'paid', 'keep-copy', 'interpretation-active'];
const VALUED = ['label', 'source-run', 'reference', 'out-root', 'db-port', 'lane-cap-usd', 'state-dir', 'ceiling-usd', 'confirm-cap-usd', 'preflight', 'plan', 'fixtures'];
const read = profileLib.readOptions(process.argv.slice(2), [...FLAGS, ...VALUED]);
if (read.error) refuse(read.error);
const args = read.args;
for (const [k, v] of Object.entries(args)) if (FLAGS.includes(k) ? v !== true : (v === true || v === '')) refuse(`--${k}: ${FLAGS.includes(k) ? 'takes no value' : 'needs a value'}`);
const modes = ['simulated', 'paid'].filter((m) => args[m] === true);
if (modes.length !== 1) refuse('one of --simulated | --paid');
const mode = modes[0];
if (!/^[a-z0-9][a-z0-9-]{0,30}$/u.test(args.label ?? '')) refuse('--label: [a-z0-9-]');
for (const k of ['source-run', 'reference', 'out-root']) if (!args[k] || !isAbsolute(args[k])) refuse(`--${k}=<absolute path> is required`);
if ([args['source-run'], args.reference, args['out-root'], args.plan ?? '', args.fixtures ?? ''].some(profileLib.isHoldoutPath)) refuse('nothing under validation\\holdout is opened by this tool');
if (!resolve(args['out-root']).toLowerCase().startsWith(REPORTS.toLowerCase())) refuse('--out-root must be under the ISR-01 reports folder');
if (mode === 'paid' && (args.plan !== undefined || args.fixtures !== undefined || args['keep-copy'])) refuse('--plan, --fixtures and --keep-copy are for --simulated only');
if (args.fixtures !== undefined && !existsSync(args.fixtures)) refuse('--fixtures=<absolute module>');
const dbPort = args['db-port'] ?? '55640';
if (!['55630', '55640'].includes(dbPort)) refuse('--db-port is 55630 or 55640');
const ceiling = args['ceiling-usd'] ?? (mode === 'simulated' ? '0.50' : undefined);
if (!ceiling || !/^\d{1,2}\.\d{1,4}$/u.test(ceiling) || !(Number(ceiling) > 0 && Number(ceiling) <= CAP_USD)) refuse('--ceiling-usd=<USD> is required');
const laneCap = args['lane-cap-usd'];
if (mode === 'paid' && (laneCap === undefined || !args['state-dir'])) refuse('a paid dry run runs in a lane (--lane-cap-usd, --state-dir)');
if (laneCap !== undefined && (!args['state-dir'] || !(mode === 'paid' ? /^\d{1,2}\.\d{1,4}$/u : /^\d{1,2}\.\d{1,8}$/u).test(laneCap))) refuse('--lane-cap-usd=<USD> needs its own --state-dir');
if (laneCap !== undefined && mode !== 'paid' && resolve(args['state-dir']).toLowerCase().startsWith(join(SPEND_ROOT, 'lanes').toLowerCase())) refuse('a simulated lane keeps its state outside spend\\lanes');
const command = profileLib.normaliseWDryrunCommand({ ...args, 'db-port': dbPort, 'ceiling-usd': ceiling });

// ------------------------------------------------------------------------------------------------ the source run
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const runDir = resolve(args['source-run']);
if (!existsSync(join(runDir, 'started.json')) || !existsSync(join(runDir, 'turns.json'))) refuse('--source-run is not a run directory (started.json, turns.json)');
const started = readJson(join(runDir, 'started.json'));
const SOURCE = started.db;
if (!/^isr_[a-z0-9_]+$/u.test(SOURCE ?? '')) refuse('the source run does not name an isr_* database');
const cases = [];
const walk = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(join(p, f)); else if (p.endsWith('.json')) { try { const c = readJson(p); if (c.schema === 'ISR01_CASE_V1') cases.push(c); } catch { /* not a case */ } } };
walk(resolve(args.reference));
const theCase = cases.find((c) => c.id === started.caseId);
if (!theCase) refuse('the reference holds no case of the source run');
const turns = readJson(join(runDir, 'turns.json'));
const git = (a) => spawnSync('git', ['-C', REPO, ...a], { encoding: 'utf8' });
const headNow = git(['rev-parse', 'HEAD']).stdout.trim();
const cleanNow = git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts']).stdout.trim() === '';

// ------------------------------------------------------------------------------------------------ the spend lane
const stateDir = args['state-dir'] ?? join(SPEND_ROOT, 'w-dryrun');
const spendState = join(stateDir, mode, 'spend-state.json');
let key = '';
if (mode === 'simulated') { rmSync(spendState, { force: true }); key = 'sk-simulated'; }
else {
  if (args['confirm-cap-usd'] !== CAP_USD.toFixed(2)) refuse(`--paid requires --confirm-cap-usd=${CAP_USD.toFixed(2)}`);
  const recordPath = args.preflight;
  if (!recordPath || resolve(recordPath) !== resolve(profileLib.preflightRecordPath(SPEND_ROOT, args.label, 'W_DRYRUN')) || !existsSync(recordPath)) refuse('--paid requires --preflight=<the spend\\lanes\\<label>.w-dryrun-preflight.json record>');
  let record = null; try { record = readJson(recordPath); } catch { refuse('the preflight record cannot be read'); }
  const admitted = profileLib.admitPaid({ record, command, head: headNow, clean: cleanNow });
  if (!admitted.ok) refuse(`PREFLIGHT: ${admitted.why}`);
  if (resolve(stateDir) !== resolve(join(SPEND_ROOT, 'lanes', `${args.label}-L1`))) refuse('PREFLIGHT: the spend state is not the lane of the preflighted label');
  const states = [];
  const w = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) w(q); else if (f === 'spend-state.json') states.push(q); } };
  if (existsSync(SPEND_ROOT)) w(SPEND_ROOT);
  const others = states.filter((q) => resolve(q) !== resolve(spendState)).map((q) => ({ q, s: readJson(q) })).filter((x) => x.s.mode === 'paid')
    .reduce((a, x) => a + (x.q.includes(join('spend', 'lanes')) && !x.s.closed ? Number(x.s.capUsd) : Number(x.s.settledUsd ?? 0)), 0);
  if (others + Number(laneCap) > CAP_USD + 1e-9) refuse(`the lane cap USD ${laneCap} + USD ${others.toFixed(6)} elsewhere would exceed the task cap`);
  if (!existsSync(KEY_FILE)) refuse('the OpenAI key file is missing');
  key = readFileSync(KEY_FILE, 'ascii').trim();
}

// ------------------------------------------------------------------------------------------------ database helpers
const client = (db, readOnly = false) => new pg.Client({ host: '127.0.0.1', port: Number(dbPort), user: 'postgres', password: 'postgres', database: db,
  ...(readOnly ? { options: '-c default_transaction_read_only=on' } : {}) });
async function withDb(db, fn, readOnly = false) { const c = client(db, readOnly); await c.connect(); try { return await fn(c); } finally { await c.end(); } }
const rowsOf = (c) => async (sql, params = []) => (await c.query(sql, params)).rows;

/** A content-free digest of a database's understanding (ids, attributions, statuses, modes, counts), in ONE read-only transaction. */
async function sourceDigest(db) {
  return withDb(db, async (c) => {
    await c.query('BEGIN TRANSACTION READ ONLY');
    try {
      const parts = [];
      const reg = async (n) => (await c.query('SELECT to_regclass($1) IS NOT NULL AS ok', [n])).rows[0].ok;
      const add = async (name, sql) => { parts.push(`${name}=${(await c.query(sql)).rows[0]?.d ?? 'null'}`); };
      await add('threads', "SELECT md5(string_agg(id::text, ',' ORDER BY id)) d FROM public.conversation_threads");
      await add('units', "SELECT md5(string_agg(id::text || ':' || md5(committed_text), ',' ORDER BY id)) d FROM public.conversation_units");
      await add('results', "SELECT md5(string_agg(cu_id::text || ':' || coalesce(thread_id::text, '-'), ',' ORDER BY cu_id)) d FROM public.conversation_thread_semantic_unit_results");
      await add('bindings', "SELECT md5(string_agg(emerging_focus_id::text || ':' || thread_id::text, ',' ORDER BY emerging_focus_id, thread_id)) d FROM public.conversation_thread_focus_bindings");
      await add('names', "SELECT md5(string_agg(thread_id::text || ':' || md5(name_text), ',' ORDER BY thread_id)) d FROM public.conversation_thread_semantic_names");
      await add('memories', "SELECT md5(count(*)::text || ':' || coalesce(max(created_at)::text, '-')) d FROM public.memories");
      await add('readings', "SELECT md5(count(*)::text || ':' || coalesce(max(created_at)::text, '-')) d FROM public.hypotheses");
      if (await reg('cognition_private.understanding_revisions')) await add('ledger', "SELECT md5(count(*)::text || ':' || coalesce(string_agg(id::text, ',' ORDER BY seq), '-')) d FROM cognition_private.understanding_revisions");
      if (await reg('cognition_private.activation_modes')) await add('modes', "SELECT md5(coalesce(string_agg(user_id::text || responsibility || mode, ',' ORDER BY user_id, responsibility), '-')) d FROM cognition_private.activation_modes");
      if (await reg('cognition_private.evidence_items')) await add('evidence', 'SELECT md5(count(*)::text) d FROM cognition_private.evidence_items');
      const modes = await reg('cognition_private.activation_modes') ? (await c.query('SELECT responsibility, mode FROM cognition_private.activation_modes')).rows : [];
      const digest = (await c.query('SELECT md5($1) AS d', [parts.join('|')])).rows[0].d;
      return { digest, modes: Object.fromEntries(modes.map((m) => [m.responsibility, m.mode])) };
    } finally { await c.query('ROLLBACK'); }
  }, true);
}

/** The world of the copy as the measures read it (content stays in memory; nothing of it is written). */
async function snapshot(db, user) {
  return withDb(db, async (c) => {
    const q = rowsOf(c);
    const units = await q(`SELECT id, session_id, session_position, source_turn_id, source_role, committed_text FROM public.conversation_units WHERE user_id = $1 ORDER BY session_id, session_position`, [user]);
    const committed = await q('SELECT cu_id, thread_id FROM public.conversation_thread_semantic_unit_results WHERE user_id = $1', [user]);
    const current = new Map((await dumpLib.currentPlacementOf(q, user)).map((r) => [r.cu, r.thread]));
    const unitResults = committed.map((r) => ({ cu_id: r.cu_id, committed_thread_id: r.thread_id ?? null, thread_id: current.has(r.cu_id) ? current.get(r.cu_id) : (r.thread_id ?? null) }));
    const threads = await q('SELECT id, created_at FROM public.conversation_threads WHERE user_id = $1 ORDER BY created_at, id', [user]);
    const establishmentEvidence = await q(`SELECT e.thread_id, e.cu_id, u.source_role FROM public.conversation_thread_establishment_evidence e JOIN public.conversation_units u ON u.id = e.cu_id WHERE e.user_id = $1`, [user]);
    const named = new Map((await q(`SELECT t.id, (n.name_text IS NOT NULL) AS named FROM public.conversation_threads t
      CROSS JOIN LATERAL cognition_private.understanding_name_at_v1($1, t.id, NULL, NULL) n WHERE t.user_id = $1`, [user])).map((r) => [r.id, r.named === true]));
    const dump = await dumpLib.stage3Dump(q, user);
    const [rows] = await q('SELECT (SELECT count(*) FROM public.memories WHERE user_id = $1)::int AS memories, (SELECT count(*) FROM public.hypotheses WHERE user_id = $1)::int AS readings', [user]);
    // A1-H1 over the copy: the as-of projection at the last position of every conversation, hashed in the database.
    const [asOf] = await q(`SELECT md5(coalesce(string_agg(x.d, '|' ORDER BY x.s), '-')) AS d FROM (
        SELECT s.id::text AS s, (SELECT md5(coalesce(string_agg(a.thread_id::text || ':' || md5(coalesce(a.name_text, '-')) || ':' || coalesce(a.status, '-') || ':' || coalesce(a.merged_into_thread_id::text, '-'), ',' ORDER BY a.thread_id), '-'))
          FROM public.server_read_understanding_as_of_v1($1, (SELECT coalesce(array_agg(t.id), '{}') FROM public.conversation_threads t WHERE t.user_id = $1), s.id,
            (SELECT max(u.session_position) FROM public.conversation_units u WHERE u.session_id = s.id)) a) AS d
          FROM public.conversation_sessions s WHERE s.user_id = $1 AND EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.session_id = s.id)) x`, [user]).catch(() => [{ d: null }]);
    const u = { units, unitResults, threads, establishmentEvidence };
    const created = mapCase(theCase, u, turns, committedPlacement(u));
    const currentMap = mapCase(theCase, u, turns);
    const status = new Map(dump.status.map((s) => [s.thread, s]));
    return { u, dump, state: { mapCreated: created.mapOf, mapCurrent: currentMap.mapOf, units: currentMap.units, threads: currentMap.threads, inForce: inForceOf(dump.status), names: named, status,
      rows, asOf: asOf?.d ?? null } };
  });
}

/** The ORACLE plan (simulated only): merge each surplus topic of a reference topic into its first; retire each false topic. */
function oraclePlan(before) {
  const s = before.state; const acts = [];
  const created = new Map(before.u.threads.map((t) => [t.id, Date.parse(t.created_at)]));
  const evidenceOf = (t) => s.units.find((x) => x.thread === t)?.cu ?? before.u.establishmentEvidence.find((e) => e.thread_id === t && e.source_role === 'USER')?.cu_id ?? null;
  const byRef = new Map();
  for (const t of s.threads.filter((x) => s.inForce.has(x))) { const r = s.mapCreated.get(t); if (r) byRef.set(r, [...(byRef.get(r) ?? []), t]); else acts.push({ kind: 'RETIRE', threadId: t, evidenceCuId: evidenceOf(t), reasonCode: 'ISR_ORACLE_FALSE_TOPIC' }); }
  for (const ts of byRef.values()) { const [first, ...rest] = [...ts].sort((a, b) => created.get(a) - created.get(b)); for (const t of rest) acts.push({ kind: 'MERGE', threadId: t, intoThreadId: first, evidenceCuId: evidenceOf(t), reasonCode: 'ISR_ORACLE_DUPLICATE' }); }
  return { schema: 'ISR01_STEWARDSHIP_PLAN_V1', source: 'ORACLE', acts };
}

// ------------------------------------------------------------------------------------------------ the run
const stamp = new Date().toISOString().replace(/[-:.TZ]/gu, '').slice(0, 14);
const out = join(resolve(args['out-root']), `${stamp}-wdry`);
mkdirSync(out, { recursive: true });
const COPY = `isr_wd${mode === 'paid' ? 'p' : 's'}${stamp}_${randomBytes(3).toString('hex')}`;
if (COPY === SOURCE) refuse('the copy name equals the source');
const report = { schema: 'ISR01_W_DRYRUN_V1', at: new Date().toISOString(), mode, label: args.label, head: headNow, clean: cleanNow, command, caseId: theCase.id,
  source: { db: SOURCE, runHead: started.head ?? null }, copy: { db: COPY, kept: args['keep-copy'] === true } };
let created = false; let exit = 1;
try {
  say(`source ${SOURCE}: read-only digest`);
  const src = await sourceDigest(SOURCE);
  report.source.digestBefore = src.digest;
  report.modes = { source: src.modes };
  say(`byte copy ${SOURCE} -> ${COPY}`);
  await withDb('postgres', (c) => c.query(`CREATE DATABASE ${COPY} TEMPLATE ${SOURCE}`));
  created = true;
  // The migrations this head has and the run's head had not, applied to the COPY in order.
  const atRun = new Set(git(['ls-tree', '--name-only', String(started.head), 'database/migrations/']).stdout.split('\n').map((f) => f.split('/').pop()).filter(Boolean));
  if (atRun.size === 0) throw new Error('the run head is not readable in this repository');
  const toApply = readdirSync(join(REPO, 'database', 'migrations')).filter((f) => /^\d{4}_.*\.sql$/u.test(f) && !atRun.has(f)).sort();
  await withDb(COPY, async (c) => { for (const f of toApply) await c.query(readFileSync(join(REPO, 'database', 'migrations', f), 'utf8')); });
  report.copy.upgrade = { applied: toApply.length, first: toApply[0] ?? null, last: toApply.at(-1) ?? null };
  say(`copy upgraded: ${toApply.length} migration(s)${toApply.length ? ` ${toApply[0]} .. ${toApply.at(-1)}` : ''}`);
  const user = await withDb(COPY, async (c) => {
    const users = (await c.query('SELECT id FROM auth.users')).rows;
    if (users.length !== 1) throw new Error('the copy does not hold exactly one person');
    const u = users[0].id;
    // Consent ONLY when analysis is not already permitted. A source whose person already consented (every E1 run) keeps its
    // epoch: a new grant would move it, and the evidence fence (0236) then discards every act citing the person's earlier
    // units as DISCARDED_CONSENT_CHANGED - an artefact of the copy, never of the product (found by the paid E1 pass,
    // 2026-12-20: a RENAME discarded on ad-021).
    const consentOf = async () => (await c.query(`SELECT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(d.h)) AS permitted, (d.h).epoch AS epoch,
        cognition_private.state_of_v1(d.h) AS state
      FROM (SELECT cognition_private.head_or_default_v1($1, (SELECT x FROM cognition_private.consent_heads x WHERE x.user_id = $1)) AS h) d`, [u])).rows[0];
    const before = await consentOf();
    if (!before.permitted) {
      await c.query("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي', 'synthetic consent text')", ['COGNITIVE_ANALYSIS_V9381']).catch(() => undefined);
      await c.query('SET ROLE service_role');
      await c.query('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [u, 'COGNITIVE_ANALYSIS_V9381']).catch(() => undefined);
      await c.query('RESET ROLE');
    }
    const after = await consentOf();
    report.copy.consent = { granted: !before.permitted, before: { state: before.state, epoch: Number(before.epoch) }, after: { state: after.state, epoch: Number(after.epoch) } };
    if (!after.permitted) throw new Error(`the copy's person may not be analysed (${after.state})`);
    await c.query("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, 'STEWARDSHIP', 'ACTIVE', 'ISR_W_DRYRUN')", [u]);
    if (args['interpretation-active']) await c.query("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, 'INTERPRETATION', 'ACTIVE', 'ISR_W_DRYRUN')", [u]);
    report.modes.copy = Object.fromEntries((await c.query('SELECT responsibility, mode FROM cognition_private.activation_modes WHERE user_id = $1', [u])).rows.map((m) => [m.responsibility, m.mode]));
    // 4b. A world made before 0240 has no episodes, and stewardship is triggered by an ended episode: each conversation's
    // episodes are materialised IN THE COPY by the product's own derivation (0240; deterministic from the turns, independent
    // of any mode or consent), exactly as the product would have recorded them. Counts only are reported.
    const sessions = (await c.query('SELECT id FROM public.conversation_sessions WHERE user_id = $1 ORDER BY created_at, id', [u])).rows;
    let inserted = 0;
    for (const { id } of sessions) inserted += Number((await c.query('SELECT inserted FROM public.server_derive_conversation_episodes_v1($1, $2)', [u, id])).rows[0]?.inserted ?? 0);
    report.copy.episodes = { sessions: sessions.length, inserted, ended: Number((await c.query('SELECT count(*) n FROM cognition_private.conversation_episodes WHERE user_id = $1 AND boundary_at IS NOT NULL', [u])).rows[0].n) };
    say(`copy episodes: ${report.copy.episodes.inserted} derived over ${sessions.length} conversation(s), ${report.copy.episodes.ended} ended`);
    return u;
  });
  const before = await snapshot(COPY, user);
  let planFile = '';
  if (args.plan !== undefined) {
    const plan = args.plan === 'none' ? { schema: 'ISR01_STEWARDSHIP_PLAN_V1', source: 'NONE', acts: [] } : args.plan === 'oracle' ? oraclePlan(before) : readJson(resolve(args.plan));
    planFile = join(out, 'plan.json');
    writeFileSync(planFile, JSON.stringify(plan, null, 1)); // topic and unit ids only
    report.plan = { source: plan.source ?? 'FILE', acts: plan.acts.length, kinds: plan.acts.reduce((a, x) => ({ ...a, [x.kind]: (a[x.kind] ?? 0) + 1 }), {}) };
  }
  say(`stewardship only (${mode}) on ${COPY}`);
  const env = {
    ...Object.fromEntries(['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'COMSPEC', 'WINDIR', 'windir', 'TEMP', 'TMP', 'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'LANG', 'TZ']
      .filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]])),
    NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: key,
    CTKL_SPEND_STATE: spendState, CTKL_RUN_LABEL: `isr01-wdry-${mode}-${stamp}`, CTKL_DISPOSABLE_DB: `127.0.0.1:${dbPort}`, ...(laneCap !== undefined ? { CTKL_CAP_USD: laneCap } : {}),
    ...(mode === 'simulated' ? { CTKL_SIMULATED: '1' } : {}), ISR_DB: COPY, ISR_SOURCE_DB: SOURCE, ISR_OUT: out, ISR_CEILING_USD: ceiling,
    ...(planFile ? { ISR_STEWARDSHIP_PLAN: planFile } : {}), ...(args.fixtures ? { ISR_STEWARDSHIP_FIXTURES: args.fixtures } : {}),
  };
  key = '';
  mkdirSync(dirname(spendState), { recursive: true });
  const preload = [join(HERE, 'isr-guard.cjs'), ...(mode === 'simulated' ? [join(REPO, 'scripts', 'ctkl-01', 'simulated-openai.cjs')] : [])];
  const run = spawnSync(process.execPath, [...preload.flatMap((p) => ['--require', p]), join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'),
    join(HERE, 'isr-stewardship-run.ts')], { cwd: REPO, env, stdio: 'inherit' });
  env.OPENAI_API_KEY = '';
  report.stewardship = { exit: run.status, summary: existsSync(join(out, 'summary.json')) ? readJson(join(out, 'summary.json')) : null };
  const after = await snapshot(COPY, user);
  report.measures = wRepair({ c: theCase, before: before.state, after: after.state });
  // Each reference duplicate group (two or more topics in force BEFORE mapping to one reference topic): did a
  // LIKELY_DUPLICATE signal name two of them, and what became of it. Ids are not reported: the group's size and the outcome.
  {
    const decisions = Array.isArray(report.stewardship?.summary?.decisions) ? report.stewardship.summary.decisions : [];
    const groups = [...duplicatesAmong(before.state.threads.filter((x) => before.state.inForce.has(x)), before.state.mapCreated).byRef.values()]
      .filter((ts) => Array.isArray(ts) && ts.length > 1);
    const pairs = Array.isArray(report.stewardship?.summary?.pairs) ? report.stewardship.summary.pairs : [];
    const inGroup = (p) => groups.some((ts) => ts.includes(p.a) && ts.includes(p.b));
    const mapped = (p) => before.state.mapCreated.get(p.a) && before.state.mapCreated.get(p.b);
    report.measures.duplicateSignals = groups.map((ts) => {
      const hit = decisions.find((d) => d.signal === 'LIKELY_DUPLICATE' && d.threadIds.filter((t) => ts.includes(t)).length >= 2);
      const own = pairs.filter((p) => ts.includes(p.a) && ts.includes(p.b));
      return { topics: ts.length, signalled: hit !== undefined, outcome: hit ? `${hit.outcome}${hit.code ? `:${hit.code}` : ''}` : null,
        pairs: own.map((p) => ({ terms: p.terms, sameName: p.sameName, sharedOrAdjacent: p.sharedOrAdjacent, sameConversation: p.sameConversation, relatedAsDistinct: p.personRelated ?? p.relatedAsDistinct,
          cosine: p.cosine ?? null, longitudinal: p.longitudinal ?? null, candidateRule: p.candidateRule ?? null })) };
    });
    // The pairs of topics that map to DIFFERENT reference topics (true distinct pairs), the same ingredients: what a looser
    // candidate rule would also put to the model.
    report.measures.distinctPairs = pairs.filter((p) => mapped(p) && !inGroup(p) && before.state.mapCreated.get(p.a) !== before.state.mapCreated.get(p.b))
      .map((p) => ({ terms: p.terms, sameName: p.sameName, sharedOrAdjacent: p.sharedOrAdjacent, sameConversation: p.sameConversation, relatedAsDistinct: p.personRelated ?? p.relatedAsDistinct,
          cosine: p.cosine ?? null, longitudinal: p.longitudinal ?? null, candidateRule: p.candidateRule ?? null }));
  }
  // F-2: the per-topic features of every topic in force BEFORE the run, split by whether it maps to a reference topic: a FALSE
  // topic is one the reference does not know (mapCreated has nothing for it). Features only - ids are not reported.
  {
    const topics = Array.isArray(report.stewardship?.summary?.topics) ? report.stewardship.summary.topics : [];
    const before0 = topics.filter((t) => before.state.inForce.has(t.threadId));
    const features = ({ threadId, ...rest }) => rest;
    report.measures.topicFeatures = {
      falseTopics: before0.filter((t) => !before.state.mapCreated.get(t.threadId)).map(features),
      trueTopics: before0.filter((t) => before.state.mapCreated.get(t.threadId)).map(features),
    };
    report.measures.topicVectors = Array.isArray(report.stewardship?.summary?.topicVectors) ? report.stewardship.summary.topicVectors : [];
  }
  // Amendment 7 (F-3): GROUNDING_REVIEW - how many topics it nominated (and why the others were not), how many it asked,
  // the judgements by category and what its RETIRE answers came to; and the repeat asks the consideration memory (0286)
  // avoided (STEWARDSHIP_ALREADY_CONSIDERED), by signal kind. Counts and codes only.
  {
    const decisions = Array.isArray(report.stewardship?.summary?.decisions) ? report.stewardship.summary.decisions : [];
    const topics = Array.isArray(report.stewardship?.summary?.topics) ? report.stewardship.summary.topics : [];
    const count = (values) => values.reduce((acc, v) => ({ ...acc, [v]: (acc[v] ?? 0) + 1 }), {});
    const ASKED = ['NONE', 'REFUSED', 'NOT_STABLE', 'ACT', 'FAILED'];
    const grounding = decisions.filter((d) => d.signal === 'GROUNDING_REVIEW');
    const asked = grounding.filter((d) => ASKED.includes(d.outcome));
    const isFalse = (t) => !before.state.mapCreated.get(t.threadId);
    report.measures.groundingReview = {
      nominatedBeforeRun: { falseTopics: topics.filter((t) => isFalse(t) && t.grounding?.nominated).length, trueTopics: topics.filter((t) => !isFalse(t) && t.grounding?.nominated).length },
      notNominatedBy: count(topics.filter((t) => t.grounding && !t.grounding.nominated).map((t) => t.grounding.failing)),
      decisions: count(grounding.map((d) => d.outcome)),
      asked: asked.length,
      judgements: count(asked.map((d) => d.judgement ?? 'UNREADABLE')),
      retireOutcomes: count(asked.filter((d) => d.outcome !== 'NONE').map((d) => (d.code ? d.outcome + ':' + d.code : d.outcome))),
    };
    const avoided = decisions.filter((d) => d.code === 'STEWARDSHIP_ALREADY_CONSIDERED');
    const runs = Array.isArray(report.stewardship?.summary?.considerations) ? report.stewardship.summary.considerations : [];
    report.measures.considerationMemory = {
      repeatAsksAvoided: avoided.length,
      repeatAsksAvoidedByKind: count(avoided.map((d) => d.signal)),
      asked: decisions.filter((d) => ASKED.includes(d.outcome)).length,
      noneAnswers: decisions.filter((d) => d.outcome === 'NONE').length,
      runs: runs.length,
      written: runs.reduce((acc, r) => { for (const [k, v] of Object.entries(r?.written ?? {})) acc[k] = (acc[k] ?? 0) + Number(v); return acc; }, {}),
      knownAtFirstRun: runs[0]?.known ?? null,
    };
  }
  report.measures.stewardship = {
    'A1-C1C2': (({ rows, ...x }) => x)(stewardshipRemovals({ revisions: after.dump.revisions, mapCreated: after.state.mapCreated, mapCurrent: after.state.mapCurrent, inForce: after.state.inForce,
      threads: after.state.threads, separatePairs: theCase.expected?.separate })),
    'A1-S1': (({ rows, ...x }) => x)(overturns({ revisions: after.dump.revisions, actIdColumn: after.dump.columns.actId, unitTimes: after.dump.unitTimes })),
    revisionsAdded: after.dump.revisions.length - before.dump.revisions.length, columns: after.dump.columns,
  };
  exit = run.status === 0 ? 0 : 1;
} catch (error) {
  report.error = String(error?.message ?? error).split('\n')[0];
  key = '';
} finally {
  if (created && !args['keep-copy']) await withDb('postgres', (c) => c.query(`DROP DATABASE IF EXISTS ${COPY}`)).then(() => say(`dropped the copy ${COPY}`), (e) => say(`could not drop ${COPY}: ${e.message}`));
  report.source.digestAfter = await sourceDigest(SOURCE).then((d) => d.digest, () => null);
  report.sourceUntouched = report.source.digestBefore !== undefined && report.source.digestBefore === report.source.digestAfter;
  if (!report.sourceUntouched) exit = 1;
  writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 1)}\n`);
  const m = report.measures ?? {};
  say(`${exit === 0 ? 'DONE' : 'FAILED'}${report.error ? ` (${report.error})` : ''}: source untouched ${report.sourceUntouched}; A1-C4 ${m['A1-C4_reference_list_pct'] ?? '-'} % (missing ${m['A1-C4_missing_topics_pct'] ?? '-'} %); A1-C5 ${m['A1-C5_not_lost_pct'] ?? '-'} %; report ${join(out, 'report.json')}`);
  process.exit(exit);
}
