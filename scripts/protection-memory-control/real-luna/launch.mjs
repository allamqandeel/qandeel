// The real-Luna check of Protection & Memory Control (record, section 7). Free unless --mode=paid.
//   node scripts/protection-memory-control/real-luna/launch.mjs --out=<absolute folder> [--template=pmc_n] [--inject=WRONG|MISS|LEAK|TOLD|PASTKNOWN|PROBE|PROBELATE]
//   ... --mode=paid --confirm=58-requests-0.30-usd
//   ... --resume=<result.json of the stopped paid run>: only what that run did not reach, inside the same 58 requests and USD 0.30 (its spending is carried on).
// Paid: one time only (a paid state in the folder refuses another), on a clean committed head that passed the free rehearsal. The key goes from the key file into the
// child's environment and nowhere else. The guard (isr-guard.cjs) reserves the highest cost of each request before it is sent and lets nothing pass USD 0.30 or 58 requests.
import { spawnSync, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)); const REPO = resolve(HERE, '..', '..', '..'); const ISR = join(REPO, 'scripts', 'intel-semantic-review-01');
const args = Object.fromEntries(process.argv.slice(2).map((a) => /^--([a-z]+)=(.+)$/u.exec(a)?.slice(1) ?? ['unreadable', a]));
const refuse = (why) => { console.error(`NOT RUN: ${why}; nothing was sent.`); process.exit(2); };
if (args.unreadable || !args.out || !isAbsolute(args.out)) refuse('--out=<absolute folder>');
const A3 = args.plan === 'a3'; if (args.plan !== undefined && !A3) refuse('--plan=a3 or nothing'); const [TOTAL, CAP] = A3 ? [52, '0.05'] : [58, '0.30']; const SECOND = A3 ? 44 : 0; const CONFIRM = `${TOTAL}-requests-${CAP}-usd${A3 ? '-and-second-judgements' : ''}`; /* at most one second judgement beside each reply of an open question that read a yes */ // R3 WP4-A (A3)
if (A3 && args.resume) refuse('the A3 check is not resumed');
const PAID = args.mode === 'paid'; if (args.mode !== undefined && !PAID) refuse('--mode=paid or nothing');
const git = (...a) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim(); const head = git('rev-parse', 'HEAD'); const clean = git('status', '--porcelain') === '';
const stamp = new Date().toISOString().replace(/\D/gu, '').slice(0, 14); const out = join(args.out, PAID ? 'paid' : 'rehearsal', PAID ? (args.resume ? 'resumed' : 'run') : `${stamp}${args.inject ? `-${args.inject}` : ''}`); const passed = join(args.out, 'rehearsal', `passed-${args.resume ? 'resumed-' : ''}${head}.json`);
let key = 'sk-simulated';
if (PAID) {
  if (args.confirm !== CONFIRM || args.inject) refuse(`--confirm=${CONFIRM}`); if (!clean) refuse('a paid run names a clean committed head'); if (!existsSync(passed)) refuse('this head has not passed the free rehearsal'); if (existsSync(out)) refuse('the paid check was already started once');
  key = readFileSync(join(homedir(), '.qandeel', 'openai-api-key.txt'), 'utf8').trim(); if (!/^sk-[A-Za-z0-9_-]{20,}$/u.test(key)) refuse('the key file does not hold one key');
}
const earlier = args.resume ? JSON.parse(readFileSync(args.resume, 'utf8')) : null; if (earlier && (!earlier.paid || !earlier.stop || !(earlier.requests < 58))) refuse('--resume names a paid run that was stopped');
mkdirSync(out, { recursive: true });
if (earlier && PAID) { mkdirSync(join(out, 'spend')); copyFileSync(join(dirname(args.resume), 'spend', 'spend-state.json'), join(out, 'spend', 'spend-state.json')); } const db = `isr_pmc_${stamp}${args.inject ? `_${args.inject.toLowerCase()}` : ''}`;
const { SWITCHES } = createRequire(import.meta.url)(join(ISR, 'standard', 'andeel-standard.cjs'));
const pg = createRequire(join(REPO, 'package.json'))('pg'); const admin = new pg.Client('postgres://postgres:postgres@127.0.0.1:55840/postgres'); await admin.connect(); await admin.query(`CREATE DATABASE ${db} TEMPLATE ${/^[a-z0-9_]+$/u.exec(args.template ?? 'pmc_n')[0]}`); await admin.end();
const env = Object.fromEntries(['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'COMSPEC', 'ComSpec', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'TZ'].filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
const { READING_EMBEDDINGS: _e, READING_MEANING_DOOR: _d, ...switches } = SWITCHES; // no embedding request: it would be one beyond the 58
Object.assign(env, { NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', ...switches, OPENAI_API_KEY: key, CTKL_SPEND_STATE: join(out, 'spend', 'spend-state.json'), CTKL_CAP_USD: CAP, CTKL_MAX_ATTEMPTS: String(TOTAL + SECOND), ...(A3 ? { PMC_PLAN: 'a3' } : {}), CTKL_RUN_LABEL: `pmc-real-luna-${stamp}`, CTKL_DISPOSABLE_DB: '127.0.0.1:55840',
  ...(PAID ? {} : { CTKL_SIMULATED: '1' }), PMC_DB: db, PMC_OUT: out, PMC_HEAD: head, ...(earlier ? { PMC_RESUME: args.resume } : {}), ...(args.inject ? { PMC_INJECT: args.inject } : {}) });
const ran = spawnSync(process.execPath, [...(PAID ? [] : ['--require', join(HERE, '..', 'offline.cjs')]), '--require', join(ISR, 'isr-guard.cjs'), ...(PAID ? [] : ['--require', join(REPO, 'scripts', 'ctkl-01', 'simulated-openai.cjs')]), join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), join(HERE, 'check.ts')], { cwd: REPO, env, stdio: 'inherit' });
console.log(`${PAID ? 'PAID' : 'FREE'} exited ${ran.status}; database ${db}; ${out}`);
if (!PAID && !args.inject && ran.status === 0) { const r = JSON.parse(readFileSync(join(out, 'result.json'), 'utf8')); if (clean && (earlier?.requests ?? 0) + r.requests === TOTAL && r.results.every((x) => x.ok)) { writeFileSync(passed, JSON.stringify({ at: new Date().toISOString() })); console.log('rehearsal passed for this head'); } else console.log('not recorded: the tree is not clean, or not everything was as expected'); }
process.exit(ran.status ?? 1);
