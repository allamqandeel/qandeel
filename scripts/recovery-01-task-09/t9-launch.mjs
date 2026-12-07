// RECOVERY-01 Task 9 — operator launcher for the bounded paid validation of identity, capability awareness, initiative,
// prepared actions and standing preferences (operator-only; never a CI step). The implementation record §8 is the PLAN; a
// paid run happens ONLY after the Product Owner's explicit authorization, and the launcher refuses a paid run without
// --po-authorized=<YYYY-MM-DD> naming that authorization's date.
//
//   node scripts/recovery-01-task-09/t9-launch.mjs --mode=simulated --memory=<memory-contexts.json> --out=<absolute dir outside the repository>
//   node scripts/recovery-01-task-09/t9-launch.mjs --mode=paid --po-authorized=<YYYY-MM-DD> --memory=<memory-contexts.json> --out=<absolute dir outside the repository>
//
// v1.1: --memory names the Memory contexts the PRODUCTION retriever served (t9-memory-assemble.ts, run first); every Personal
// case runs under both capability renderings (FULL, COMPACT). The cap stays USD 0.10 until the Product Owner approves another.
//
// simulated: the CTKL-01 local stand-in answers below the guard (free; nothing leaves the process; proves the plumbing only).
// paid:      GPT-6 Luna through the CTKL-01 network and spend guard, cap USD 0.10 at list price including retries.
// The OpenAI key is read from its one file into the child's environment only (never printed, logged or written).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const CAP_USD = '0.10';
const refuse = (why) => { console.error(`[t9 launch] NOT RUN: ${why}; nothing was sent.`); process.exit(2); };
const opt = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const mode = opt('mode');
const out = opt('out');
if (!['simulated', 'paid'].includes(mode ?? '')) refuse('--mode=simulated|paid');
if (!out || !isAbsolute(out) || resolve(out).toLowerCase().startsWith(REPO.toLowerCase())) refuse('--out must be an absolute directory outside the repository');
const memory = opt('memory');
if (!memory || !isAbsolute(memory) || !existsSync(memory)) refuse('--memory=<the absolute path of memory-contexts.json written by t9-memory-assemble.ts>');
// A correction round (--phase=<name>) writes its own result file but the SAME spend state, so the cap stays cumulative.
const phase = opt('phase');
if (phase !== undefined && !/^[a-z0-9-]{1,32}$/u.test(phase)) refuse('--phase must be a short lowercase name');
const only = opt('only') ?? '';
const renderings = opt('renderings') ?? 'FULL,COMPACT';
const repeats = opt('repeats') ?? '2';
if (mode === 'paid' && !/^\d{4}-\d{2}-\d{2}$/u.test(opt('po-authorized') ?? '')) refuse('a paid run needs --po-authorized=<YYYY-MM-DD> (the Product Owner\'s explicit authorization)');

const KEEP = ['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'SystemDrive', 'COMSPEC', 'ComSpec', 'WINDIR', 'windir', 'TEMP', 'TMP',
  'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOMEDRIVE', 'HOMEPATH', 'LANG', 'TZ'];
const base = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
mkdirSync(out, { recursive: true });

let key = 'sk-simulated';
if (mode === 'paid') {
  const keyFile = join(homedir(), '.qandeel', 'openai-api-key.txt');
  if (!existsSync(keyFile)) refuse('the OpenAI key file is absent');
  key = readFileSync(keyFile, 'utf8').trim();
}
const env = { ...base, OPENAI_API_KEY: key, OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', MODEL_PROVIDER: 'openai',
  CTKL_SPEND_STATE: join(out, `${mode}-spend-state.json`), CTKL_CAP_USD: CAP_USD, CTKL_RUN_LABEL: `t9-brain-${mode}`,
  T9_BRAIN_RESULT: join(out, `brain-result-${mode}${phase ? `-${phase}` : ''}.json`), T9_REPEATS: repeats, T9_RENDERINGS: renderings, T9_ONLY: only, T9_MEMORY_CONTEXTS: memory, ...(mode === 'simulated' ? { CTKL_SIMULATED: '1' } : {}) };
key = '';
const preload = ['--require', join(REPO, 'scripts', 'ctkl-01', 'openai-guard.cjs'),
  ...(mode === 'simulated' ? ['--require', join(REPO, 'scripts', 'ctkl-01', 'simulated-openai.cjs')] : [])];
const run = spawnSync(process.execPath, [...preload, join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'),
  join(HERE, 't9-brain.ts')], { cwd: REPO, env, stdio: 'inherit' });
env.OPENAI_API_KEY = '';
process.exit(run.status ?? 1);
