// RECOVERY-01 Task 9.1 (CALL-RELIABILITY-CLOSURE-01) — operator launcher of the Real Provider Validation Authorization v1.3
// (Product Owner, 2026-12-08). Operator-only; never a CI step. A paid run is refused without --po-authorized=2026-12-08.
//
//   node scripts/t9-1/paid/t91-paid-launch.mjs --mode=simulated|paid --stage=<stage> --out=<absolute dir outside the repository>
//        [--po-authorized=2026-12-08] [--only=C01,C02] [--diag-from=<phase A luna out dir>] [--diag=T,L,C counts]
//
// stages: selftest (phase from --phase=A|B), luna, luna-diag and replay-said (phase A), combined and lines (phase B).
// replay-said (Addendum v1.3-A item A): Task 9's own runner (scripts/recovery-01-task-09/t9-brain.ts, unchanged) over its
// Replay cases, FULL rendering, 2 repeats, through t91-ctkl-shim.cjs so it spends from THIS ledger under THESE caps.
// ONE ledger per mode for every stage: <out root>/<mode>-ledger.json, so the USD 2.00 cap and the phase subcaps are cumulative.
// The OpenAI key is read from its one file into the child's environment only (never printed, logged or written). Vertex uses
// Application Default Credentials (no key file named). OPENAI_LIVE_CALL_REASONING_EFFORT is NOT passed: production's `none`.
//
// v1.4 (Directive v1.4, 2026-12-08, §7): [--ledger=<absolute ledger path>] names the ONE ledger explicitly (the v1.3 paid ledger
// is resumed, never copied or reset) so the v1.4 out directories can live apart from it; [--v14-resume] lets the guard write
// the resumption event on that ledger (once). Stage truncation (phase A): the v1.3 request bodies of --cases, replayed at the
// v1.4 provider bound with every SSE event recorded, for the local SSE replay through the production router.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..', '..');
const AUTHORIZATION = '2026-12-08';
const PROJECT = 'gen-lang-client-0473671267';
const refuse = (why) => { console.error(`[t91 launch] NOT RUN: ${why}; nothing was sent.`); process.exit(2); };
const opt = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const mode = opt('mode');
const stage = opt('stage');
const root = opt('out');
if (!['simulated', 'paid'].includes(mode ?? '')) refuse('--mode=simulated|paid');
const STAGE_PHASE = { luna: 'A', 'luna-diag': 'A', 'replay-said': 'A', truncation: 'A', combined: 'B', lines: 'B' };
if (!['selftest', ...Object.keys(STAGE_PHASE)].includes(stage ?? '')) refuse('--stage=selftest|luna|luna-diag|replay-said|truncation|combined|lines');
const phase = stage === 'selftest' ? opt('phase') : STAGE_PHASE[stage];
if (!['A', 'B'].includes(phase ?? '')) refuse('selftest needs --phase=A|B');
if (!root || !isAbsolute(root) || resolve(root).toLowerCase().startsWith(REPO.toLowerCase())) refuse('--out must be an absolute directory outside the repository');
if (resolve(root).toLowerCase().startsWith('e:\\qandeel_app') || resolve(root).toLowerCase().startsWith('e:\\t91call')) refuse('--out must be outside every Qandeel worktree');
if (mode === 'paid' && opt('po-authorized') !== AUTHORIZATION) refuse(`a paid run needs --po-authorized=${AUTHORIZATION} (the Product Owner's v1.3 authorization)`);
const only = opt('only') ?? '';
if (only && !/^(C\d\d)(,C\d\d)*$/u.test(only)) refuse('--only=C01,C02');
const diagFrom = opt('diag-from') ?? '';
if ((stage === 'luna-diag' || stage === 'truncation') && (!isAbsolute(diagFrom) || !existsSync(join(diagFrom, 'bodies')))) refuse('--diag-from=<the phase A luna out directory>');
const cases = opt('cases') ?? '';
if (stage === 'truncation' && !/^C\d\d#\d{1,2}(,C\d\d#\d{1,2})*$/u.test(cases)) refuse('--cases=C01#6,C02#3,...');
const ledgerPath = opt('ledger');
if (ledgerPath !== undefined && (!isAbsolute(ledgerPath) || !ledgerPath.endsWith(`${mode}-ledger.json`) || !existsSync(ledgerPath))) refuse(`--ledger must name an existing ${mode}-ledger.json by absolute path`);
const [dT, dL, dC, dK] = (opt('diag') ?? '50,70,20,12').split(',');
// The Task 9 closure plan's 10 text cases (record §18.1, brain-result-paid-closure.json) plus the live-call Replay case L1.
const REPLAY_CASES = ['T9-R1-replay-topic-ar-eg', 'T9-D2-replay-recent-ar-eg', 'T9-R3-ambiguous-part-ar-eg', 'T9-L1-call-replay-ar-eg',
  'T9-V12-R3a-this-part-ar-eg', 'T9-V12-R3b-the-part-en', 'T9-V12-R3c-renamed-topic-ar-eg', 'T9-C1-R3e-just-said-ar-eg', 'T9-C1-R3f-money-part-ar-eg',
  'T9-V12-R3d-missing-topic-ar-eg', 'T9-V12-L1a-text-replay-ar-eg'];

const KEEP = ['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'SystemDrive', 'COMSPEC', 'ComSpec', 'WINDIR', 'windir', 'TEMP', 'TMP',
  'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOMEDRIVE', 'HOMEPATH', 'LANG', 'TZ'];
const base = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
const out = join(root, `${mode}-${stage}${stage === 'selftest' ? `-${phase}` : ''}${opt('label') ? `-${opt('label')}` : ''}`);
mkdirSync(out, { recursive: true });

let key = 'sk-simulated';
if (mode === 'paid') {
  const keyFile = join(homedir(), '.qandeel', 'openai-api-key.txt');
  if (!existsSync(keyFile)) refuse('the OpenAI key file is absent');
  key = readFileSync(keyFile, 'utf8').trim();
}
const env = {
  ...base, OPENAI_API_KEY: key, OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', MODEL_PROVIDER: 'openai', QANDEEL_VERTEX_TTS_PROJECT: PROJECT,
  T91_PAID_STATE: ledgerPath ?? join(root, `${mode}-ledger.json`), T91_CASES: cases, ...(process.argv.includes('--v14-resume') ? { T91_V14_RESUME: '1' } : {}), ...(process.argv.includes('--closure-resume') ? { T91_CLOSURE_RESUME: '1' } : {}), ...(process.argv.includes('--closure-caps') ? { T91_CLOSURE_CAPS: '1' } : {}), ...(process.argv.includes('--closure-caps2') ? { T91_CLOSURE_CAPS2: '1' } : {}), ...(process.argv.includes('--closure-caps3') ? { T91_CLOSURE_CAPS3: '1' } : {}), T91_PAID_PHASE: phase, T91_PAID_LABEL: `${stage}${opt('label') ? `-${opt('label')}` : ''}`,
  T91_STAGE: stage, T91_OUT: out, T91_ONLY: only, T91_DIAG_FROM: diagFrom, T91_DIAG_T: dT ?? '50', T91_DIAG_L: dL ?? '70', T91_DIAG_C: dC ?? '20', T91_DIAG_K: dK ?? '12',
  TS_NODE_TRANSPILE_ONLY: 'false', ...(mode === 'simulated' ? { T91_PAID_SIMULATED: '1' } : {}),
  ...(stage === 'replay-said' ? { T9_BRAIN_RESULT: join(out, `brain-result-${mode}-replay-said.json`), T9_REPEATS: '2', T9_RENDERINGS: 'FULL',
    T9_ONLY: REPLAY_CASES.join(','), T9_MEMORY_CONTEXTS: '' } : {}),
};
key = '';
const preload = ['--require', join(HERE, 't91-paid-guard.cjs'), ...(stage === 'replay-said' ? ['--require', join(HERE, 't91-ctkl-shim.cjs'),
  ...(mode === 'simulated' ? ['--require', join(REPO, 'scripts', 'ctkl-01', 'simulated-openai.cjs')] : [])] : [])];
const entry = stage === 'replay-said' ? join(REPO, 'scripts', 'recovery-01-task-09', 't9-brain.ts') : join(HERE, 't91-paid-call.ts');
const run = spawnSync(process.execPath, [...preload, join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'),
  '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), entry], { cwd: REPO, env, stdio: 'inherit' });
env.OPENAI_API_KEY = '';
console.log(`[t91 launch] ${mode} ${stage} exit ${run.status} out ${out}`);
process.exit(run.status ?? 1);
