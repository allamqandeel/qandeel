// RECOVERY-01 Task 8 (Final Completion directive, 2026-12-07, §4) — operator launcher for the bounded paid performance
// validation (operator-only; never a CI step). Approved by the Product Owner: parts A, B and C, synthetic data only, a hard
// cap of USD 0.30 at list price including retries, split here so the parts can never exceed it together:
//   A  the four call recovery lines in Cruz      apps/api/scripts/ctkl-01/record-call-recovery-lines.ts   ≤ USD 0.02 (4 lines)
//   B  BASELINE vs TASK8 through GPT-6 Luna       t8-brain.ts under scripts/ctkl-01/openai-guard.cjs      cap USD 0.10 (guard)
//   C  the TASK8 replies spoken in Cruz           t8-speech.ts                                            cap USD 0.17
//
//   node scripts/voice-recovery-01/t8-launch.mjs --part=brain|speech|lines --out=<absolute dir outside the repository>
//
// The OpenAI key is read from its one file into the brain child's environment only (never printed, logged or written).
// Vertex uses Application Default Credentials (no key in any file). The brain child's environment is an allow-list.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const PROJECT = 'gen-lang-client-0473671267';
const refuse = (why) => { console.error(`[t8 launch] NOT RUN: ${why}; nothing was sent.`); process.exit(2); };
const opt = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const part = opt('part');
const out = opt('out');
if (!['brain', 'speech', 'lines'].includes(part ?? '')) refuse('--part=brain|speech|lines');
if (!out || !isAbsolute(out) || resolve(out).toLowerCase().startsWith(REPO.toLowerCase())) refuse('--out must be an absolute directory outside the repository');

const KEEP = ['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'SystemDrive', 'COMSPEC', 'ComSpec', 'WINDIR', 'windir', 'TEMP', 'TMP',
  'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOMEDRIVE', 'HOMEPATH', 'LANG', 'TZ'];
const base = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
const tsNode = (script) => [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), script];
const brainResult = join(out, 'brain-result.json');

let run;
if (part === 'brain') {
  const keyFile = join(homedir(), '.qandeel', 'openai-api-key.txt');
  if (!existsSync(keyFile)) refuse('the OpenAI key file is absent');
  const env = { ...base, OPENAI_API_KEY: readFileSync(keyFile, 'utf8').trim(), OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', MODEL_PROVIDER: 'openai',
    CTKL_SPEND_STATE: join(out, 'openai-spend-state.json'), CTKL_CAP_USD: '0.10', CTKL_RUN_LABEL: 't8-brain', T8_BRAIN_RESULT: brainResult };
  run = spawnSync(process.execPath, ['--require', join(REPO, 'scripts', 'ctkl-01', 'openai-guard.cjs'), ...tsNode(join(HERE, 't8-brain.ts'))], { cwd: REPO, env, stdio: 'inherit' });
  env.OPENAI_API_KEY = '';
} else if (part === 'speech') {
  if (!existsSync(brainResult)) refuse('the brain result is absent (run --part=brain first)');
  // --only=<ids> resumes C after the first run stopped at its cap (2026-12-07): the first run settled A 0.006468 (list) + B
  // 0.002575 + C 0.142858 (an upper bound: four OVERLOADED failures settled at their full reservation) = 0.151901, so the
  // resumed run's own cap is USD 0.14 and the three parts together stay within the USD 0.30 cap even in the worst case.
  const only = opt('only');
  if (only !== undefined && !/^T8-\d{2}-[a-z0-9-]+(?:,T8-\d{2}-[a-z0-9-]+)*$/u.test(only)) refuse('--only must list case ids');
  const env = { ...base, QANDEEL_VERTEX_TTS_PROJECT: PROJECT, T8_BRAIN_RESULT: brainResult, T8_SPEECH_DIR: join(out, 'speech'),
    T8_SPEECH_CAP_USD: only ? '0.14' : '0.17', ...(only ? { T8_SPEECH_ONLY: only, T8_SPEECH_RUN: 'speech-result-resume' } : {}) };
  run = spawnSync(process.execPath, tsNode(join(HERE, 't8-speech.ts')), { cwd: REPO, env, stdio: 'inherit' });
} else {
  const env = { ...base, QANDEEL_VERTEX_TTS_PROJECT: PROJECT };
  run = spawnSync(process.execPath, [...tsNode(join(REPO, 'apps', 'api', 'scripts', 'ctkl-01', 'record-call-recovery-lines.ts')), join(out, 'call-recovery')], { cwd: REPO, env, stdio: 'inherit' });
}
process.exit(run.status ?? 1);
