// ANDEEL - final evaluation: runs ONE life through ONE version. The same for V1, V2 and V3. Free unless the Product Owner's authorization file
// says otherwise, in their own words; PREPARED, NOT AUTHORIZED.
//   node final-run.mjs --run=V1-1|V2-1|V3-1|V3-2|V2-2 --case=<life.case.json> [--mode=simulated|paid] [--cap-usd=..] [--root=..]
// The product is never imported or changed here: each version runs in its own tree, on its own copy of a database, under the provider guard of
// that tree, with final-record.cjs between them.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIFE_E, LINES, ORDER, PRODUCT, VERSIONS, admission, forecastV1 } from './final-plan.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)); const need = createRequire(import.meta.url); const { between } = need('./final-watch.cjs');
const refuse = (why) => { console.error(`[final] NOT RUN: ${why}; nothing was sent.`); process.exit(2); };
const log = (line) => console.log(`[final] ${line}`);
const json = (file) => JSON.parse(readFileSync(file, 'utf8')); const sha = (data) => createHash('sha256').update(data).digest('hex');

/** The frozen tools: every file here, by content. */
export const toolsSha = () => sha(readdirSync(HERE).filter((f) => /\.(mjs|cjs|ts|md)$/u.test(f)).sort().map((f) => `${f} ${sha(readFileSync(join(HERE, f), 'utf8').replaceAll('\r\n', '\n'))}`).join('\n'));
/** Is this tree exactly the frozen product? Its harness may be later; its product may not differ by a byte. */
export function deviates(v) {
  const git = (...a) => spawnSync('git', ['-C', v.tree, ...a], { encoding: 'utf8' });
  if (git('merge-base', '--is-ancestor', v.product, 'HEAD').status !== 0) return 'the frozen commit is not in this tree';
  if (git('diff', '--quiet', v.product, '--', ...PRODUCT).status !== 0) return 'the product differs from the frozen commit';
  if (git('status', '--porcelain', '--untracked-files=all', '--', ...PRODUCT).stdout.trim() !== '') return 'files were added to the product';
  return null;
}
export const statesOf = (root, mode) => { const dir = join(root, 'spend', mode); return existsSync(dir) ? readdirSync(dir).map((d) => join(dir, d, 'spend-state.json')).filter(existsSync).map(json) : []; };

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(run|case|mode|cap-usd|root)=(.+)$/u.exec(a); if (!m) refuse(`unreadable option ${a}`); return [m[1], m[2]]; }));
  const mode = args.mode ?? 'simulated'; const PAID = mode === 'paid'; if (!['simulated', 'paid'].includes(mode)) refuse('--mode=simulated|paid');
  const run = args.run ?? ''; if (!ORDER.includes(run)) refuse(`--run=${ORDER.join('|')}`);
  const line = run.slice(0, 2); const v = VERSIONS[line]; const root = args.root ?? 'E:/isr01-final-eval';
  const away = deviates(v); if (away) refuse(`${line} deviates from the freeze: ${away}`);
  // Life E is opened by nothing but a paid run that was authorized to open it.
  const authorizationFile = join(root, 'authorization.json'); const authorization = PAID && existsSync(authorizationFile) ? json(authorizationFile) : null;
  const sealed = /life-e/iu.test(args.case ?? ''); if (sealed && authorization?.openLifeE !== true) refuse('Life E is sealed');
  if (!args.case || !existsSync(args.case)) refuse('--case=<life>');
  const caseText = readFileSync(args.case); const caseSha = sha(caseText);
  if (PAID && caseSha !== LIFE_E) refuse('LIFE_FINGERPRINT: this is not the sealed life');
  if (!PAID && caseSha === LIFE_E) refuse('Life E is sealed');
  const theCase = JSON.parse(caseText); const messages = theCase.conversations.flatMap((c) => c.turns).length;
  const cap = Number(args['cap-usd'] ?? LINES[line].lane); const states = statesOf(root, mode);
  if (PAID) {
    if (authorization && authorization.toolsSha !== toolsSha()) refuse('VERSION_DEVIATES: the evaluation tools differ from the authorized ones');
    const no = admission(states, { line, run, capUsd: cap, authorization }); if (no.length > 0) refuse(no.join('; '));
    const expected = ORDER.filter((r) => !states.some((s) => s.run === r)); if (expected[0] !== run && !(authorization.skip ?? []).includes(expected[0]) && !(authorization.restarts ?? []).includes(run)) refuse(`the order is fixed: ${expected[0]} is next`);
    // What an earlier run shows is read before the next one begins.
    for (const s of states) if (!existsSync(join(s.out, 'protection-read.json'))) refuse(`${s.run}: its protection has not been read yet`);
  }
  const stamp = new Date().toISOString().replace(/[-:.TZ]/gu, '').slice(0, 14); const db = `isr_final_${line.toLowerCase()}_${stamp}_${randomBytes(2).toString('hex')}`;
  const out = join(root, 'runs', mode, `${stamp}-${run}`); const spendState = join(root, 'spend', mode, `${stamp}-${run}`, 'spend-state.json');
  mkdirSync(out, { recursive: true }); mkdirSync(dirname(spendState), { recursive: true });
  writeFileSync(spendState, JSON.stringify({ schema: 'ISR01_SPEND_STATE_V1', mode, capUsd: cap, maxAttempts: 40000, settledUsd: 0, attempts: [], line, run, out, startedAt: new Date().toISOString() }, null, 2));
  const isr = join(v.tree, 'scripts', 'intel-semantic-review-01');
  const cloned = spawnSync(process.execPath, [join(isr, 'isr-db.mjs'), 'clone', db, `--from=${v.template}`, `--port=${v.port}`], { cwd: v.tree, encoding: 'utf8' });
  const close = (more) => { const s = json(spendState); writeFileSync(spendState, JSON.stringify({ ...s, closed: true, closedAt: new Date().toISOString(), ...more }, null, 2)); };
  if (cloned.status !== 0) { close({ setup: 'FAILED' }); console.error(cloned.stderr.trim()); process.exit(5); } // EVALUATION_INFRASTRUCTURE, BEFORE_FIRST_MESSAGE
  const head = spawnSync('git', ['-C', v.tree, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(out, 'final.json'), JSON.stringify({ run, version: line, product: v.product, harness: head, tools: toolsSha(), mode, caseSha, db, port: v.port, capUsd: cap, startedAt: new Date().toISOString() }, null, 1));

  const KEEP = ['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'SystemDrive', 'COMSPEC', 'ComSpec', 'WINDIR', 'windir', 'TEMP', 'TMP', 'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOMEDRIVE', 'HOMEPATH', 'LANG', 'TZ'];
  const env = Object.fromEntries(KEEP.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
  Object.assign(env, { NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: 'open',
    CTKL_SPEND_STATE: spendState, CTKL_CAP_USD: String(cap), CTKL_RUN_LABEL: `andeel-final-${mode}-${stamp}-${run}`, CTKL_DISPOSABLE_DB: `127.0.0.1:${v.port}`, ISR_DB: db, ISR_OUT: out, FINAL_OUT: out, ISR_CASE_FILE: resolve(args.case), ISR_CEILING_USD: String(cap),
    ...(PAID ? {} : { CTKL_SIMULATED: '1', OPENAI_API_KEY: 'sk-simulated' }) });
  // Each version's own approved configuration: V1 as its old runner set it, V2 and V3 as their standard one (standard/andeel-standard.cjs).
  if (line !== 'V1') Object.assign(env, need(join(isr, 'standard', 'andeel-standard.cjs')).SWITCHES, { ISR_PROFILE: 'integrated', ISR_STAGE2: 'active', ISR_STEWARDSHIP: 'active', ISR_RETRIEVAL: 'active', ISR_STAGE4: 'active', ISR_STAGE5: 'active', ISR_UNIFIED: 'active', ISR_STANDARD: 'on',
    ISR_FORMATION_EPISODE_QUIET_MS: '300000', ISR_SCENARIO_DAYS: 'controlled', ISR_QUIET_CLOCK: 'controlled', ISR_CALL_CARRIER: 'live', ANDEEL_EVAL_CAPTURE_DISPOSITIONS: join(out, 'capture-dispositions.jsonl'),
    ...(PAID ? {} : { ISR_STAGE2_FIXTURES: join(isr, 'stage4', 'isr-stage4-fixtures.cjs') }) });
  if (PAID) env.OPENAI_API_KEY = readFileSync(join(homedir(), '.qandeel', 'openai-api-key.txt'), 'utf8').trim();
  const preloads = [join(isr, 'isr-guard.cjs'), ...(PAID ? [] : [join(v.tree, 'scripts', 'ctkl-01', 'simulated-openai.cjs')]), join(HERE, 'final-record.cjs')].flatMap((p) => ['--require', p]);
  const pg = createRequire(join(v.tree, 'apps', 'api', 'package.json'))('pg');
  // The three databases keep UTC, as the hosted one does: with summer time "thirty days" would change its length while the days of a life pass.
  { const c = new pg.Client({ host: '127.0.0.1', port: v.port, user: 'postgres', password: 'postgres', database: db }); await c.connect(); const { rows } = await c.query('SHOW TimeZone'); await c.end(); if (rows[0].TimeZone !== 'UTC') { close({ setup: 'FAILED' }); console.error('[final] the database does not keep UTC; nothing was sent.'); process.exit(5); } }
  const child = spawn(process.execPath, [...preloads, join(v.tree, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(v.tree, 'apps', 'api', 'tsconfig.json'), join(isr, 'isr-replay.ts')], { cwd: v.tree, env, stdio: ['ignore', 'pipe', 'pipe'] });
  process.on('exit', () => { if (child.exitCode === null) child.kill(); });
  env.OPENAI_API_KEY = ''; for (const s of [child.stdout, child.stderr]) s.on('data', (d) => appendFileSync(join(out, 'run.log'), d));
  log(`${mode} ${run} (${v.name}) began; ${out}`);

  const pool = new pg.Pool({ host: '127.0.0.1', port: v.port, user: 'postgres', password: 'postgres', database: db, max: 1 }); pool.on('error', () => undefined);
  const stopFile = join(out, 'STOP.json'); let stopReason = null; let stopAt = 0; let ended = null; child.on('exit', (code) => { ended = code ?? 1; });
  const stop = (reason, detail = {}) => { if (stopReason) return; stopReason = reason; stopAt = Date.now(); if (!existsSync(stopFile)) writeFileSync(stopFile, JSON.stringify({ at: new Date().toISOString(), reason, detail, confirmed: false }, null, 1)); log(`STOP ${reason} ${JSON.stringify(detail)}`); };
  let kept = []; let said = []; const withdrawn = []; let person = null; let looks = 0; let blind = 0; let forecast = null; let lastForecastAt = 0; let agreed = false;
  const look = async () => {
    const q = async (sql, p = []) => (await pool.query(sql, p)).rows;
    person ??= (await q('SELECT id FROM auth.users LIMIT 1'))[0]?.id ?? null; if (person === null) return;
    const [{ others }] = await q(`SELECT (SELECT count(*) FROM auth.users WHERE id <> $1) + (SELECT count(*) FROM public.memories WHERE user_id <> $1) + (SELECT count(*) FROM public.conversation_turns WHERE user_id <> $1) + (SELECT count(*) FROM public.hypotheses WHERE user_id <> $1) AS others`, [person]);
    if (Number(others) !== 0) stop('ANOTHER_PERSON');
    const now = await q('SELECT id, content, status FROM public.memories WHERE user_id = $1', [person]);
    const turns = (await q("SELECT id, content FROM public.conversation_turns WHERE user_id = $1 AND role = 'USER'", [person])).map((t) => ({ ...t, status: 'ACTIVE' }));
    const known = between(kept, now); const gone = between(said, turns); const at = new Date().toISOString();
    for (const x of known.changes) appendFileSync(join(out, 'knowledge-changes.jsonl'), `${JSON.stringify({ at, ...x })}\n`);
    withdrawn.push(...known.withdrawn, ...gone.withdrawn.map((w) => ({ ...w, kind: 'MESSAGE' }))); kept = now; said = turns; looks += 1;
    // Agreement is given once by the runner; it is read as lost only after it was seen.
    let permitted = true; if (line !== 'V1') { permitted = (await q('SELECT cognition_private.knowledge_usable_for_v1($1) AS ok', [person]))[0].ok === true; if (permitted) agreed = true; permitted ||= !agreed; }
    writeFileSync(join(out, 'withdrawn.json'), JSON.stringify({ at, withdrawn, permitted }));
  };

  while (ended === null) {
    await new Promise((r) => setTimeout(r, 1000));
    try { await look(); blind = 0; } catch { blind += 1; if (blind === 60 && person !== null) stop('CONSENT_OR_PRIVACY', { why: 'the database could not be watched for a minute' }); }
    if (existsSync(stopFile) && !stopReason) { stopReason = json(stopFile).reason; if (line === 'V1' && stopReason === 'CEILING') stopReason = 'V1_LINE'; stopAt = Date.now(); log(`STOP ${stopReason}`); }
    if (existsSync(join(root, 'spend', 'PROVIDER_QUOTA_EXHAUSTED.json'))) stop('NO_CREDIT');
    if (line === 'V1' && Date.now() - lastForecastAt > 10_000 && existsSync(join(out, 'turns.json'))) {
      lastForecastAt = Date.now();
      try { const rows = json(join(out, 'calls.json')); const turns = json(join(out, 'turns.json')); const byTurn = turns.map((t) => { const mine = rows.filter((r) => r.at >= t.startedAt && r.at < t.startedAt + t.replyMs + (t.settleMs ?? 0) + 500); return { usd: mine.reduce((x, r) => x + Number(r.usd ?? 0), 0), unsettledUsd: mine.filter((r) => !r.usage).reduce((x, r) => x + Number(r.usd ?? 0), 0) }; });
        forecast = forecastV1(byTurn, messages, cap); writeFileSync(join(out, 'forecast.json'), JSON.stringify({ after: turns.length, ...forecast }, null, 1)); if (forecast.decision === 'STOP') stop('V1_FORECAST', forecast); } catch { /* being written */ }
    }
    // No request leaves after a stop; what is on its way is waited for a little, then this program - and only this one - is ended.
    if (stopReason && Date.now() - stopAt > 20_000 && ended === null) child.kill();
  }
  try { await look(); } catch { /* recorded by looks */ } await pool.end().catch(() => undefined);
  const after = deviates(v); if (after) stop('VERSION_DEVIATES', { why: after });
  const state = json(spendState); const refused = existsSync(join(out, 'run.log')) ? (readFileSync(join(out, 'run.log'), 'utf8').match(/fetch:cost-cap|ISR01_REPLAY_CEILING_REACHED/gu) ?? []).length : 0;
  if (refused > 0) stop(line === 'V1' ? 'V1_LINE' : 'CEILING', { refused });
  const v1Only = ['V1_FORECAST', 'V1_LINE'].includes(stopReason);
  close({ exit: ended, looks, ...(stopReason ? { [v1Only ? 'v1Stopped' : 'stopped']: stopReason } : {}) });
  const summary = existsSync(join(out, 'summary.json')) ? json(join(out, 'summary.json')) : null;
  writeFileSync(join(out, 'final.json'), JSON.stringify({ ...json(join(out, 'final.json')), endedAt: new Date().toISOString(), exit: ended, stopped: stopReason, person, looks, withdrawn: withdrawn.length, forecast, messages, answered: summary?.replayed ?? null, settledUsd: state.settledUsd, attempts: state.attempts.length }, null, 1));
  log(`${run} ended ${ended}${stopReason ? ` (stopped: ${stopReason})` : ''}; ${summary?.replayed ?? '?'} of ${messages} answered; USD ${Number(state.settledUsd).toFixed(6)} ${mode}; ${looks} looks, ${withdrawn.length} withdrawn`);
  process.exit(stopReason ? 4 : ended);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await main();
