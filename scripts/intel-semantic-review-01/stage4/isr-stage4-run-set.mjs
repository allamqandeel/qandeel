// ISR-01 ARC 2 / Stage 4 - replays EVERY scenario of one set on one architecture, FREE (it only starts the free launcher),
// a few side by side, and builds each run's observed record. A dry run of the whole set proves the harness carries every
// scenario (calls, voice messages, carriers, checkpoints) before any paid request is admitted.
//
//   node scripts/intel-semantic-review-01/stage4/isr-stage4-run-set.mjs --cases=<abs set dir> --arch=legacy|stage4
//        [--base=legacy|arc1] [--parallel=3] [--quiet-ms=60000] [--out-root=E:\isr01-s4-runs] [--only=<id>,<id>]
//
// Prints one line per scenario (id, exit, seconds, counts) and a last line with the totals. Exit 0 only when every
// scenario replayed and was observed. Nothing here can reach a provider: it never passes --mode=paid to the launcher.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scenarioFiles } from './isr-stage4-case-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.+)$/u.exec(a); return m ? [m[1], m[2]] : ['?', a]; }));
const stop = (why) => { console.error(`[isr-01 stage4 run-set] STOP: ${why}`); process.exit(2); };
if ('?' in args || !args.cases || !isAbsolute(args.cases) || !['legacy', 'stage4', 'stage5'].includes(args.arch)) stop('--cases=<abs set dir> --arch=legacy|stage4|stage5 are required');
const parallel = Number(args.parallel ?? 3);
if (!Number.isInteger(parallel) || parallel < 1 || parallel > 4) stop('--parallel is 1..4');
const only = args.only ? new Set(args.only.split(',')) : null;
const files = scenarioFiles([args.cases]).filter((file) => only === null || only.has(JSON.parse(readFileSync(file.path, 'utf8')).id));
if (files.length === 0) stop('no scenario to run');
const sealed = /sealed/iu.test(args.cases);
const pass = ['base', 'quiet-ms', 'out-root', 'template'].filter((name) => args[name] !== undefined).map((name) => `--${name}=${args[name]}`);

function one(file, index) {
  return new Promise((resolve) => {
    const started = Date.now();
    const label = sealed ? `(sealed ${index + 1})` : JSON.parse(readFileSync(file.path, 'utf8')).id;
    const child = spawn(process.execPath, [join(HERE, 'isr-stage4-launch.mjs'), `--case=${file.path}`, `--arch=${args.arch}`, ...pass], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; }); child.stderr.on('data', (chunk) => { out += chunk; });
    child.on('close', (code) => {
      const runDir = /results in (.+?)\r?\n/u.exec(out)?.[1]?.trim() ?? null;
      let observed = null;
      if (code === 0 && runDir) {
        const o = spawnSync(process.execPath, [join(HERE, 'isr-stage4-observe.mjs'), `--run=${runDir}`, `--case=${file.path}`], { encoding: 'utf8' });
        if (o.status === 0) { try { observed = JSON.parse(o.stdout.trim()); } catch { observed = null; } }
      }
      const turns = /done: (\d+)\/(\d+) turns/u.exec(out);
      const row = { scenario: label, exit: code, seconds: Math.round((Date.now() - started) / 1000), turns: turns ? `${turns[1]}/${turns[2]}` : null,
        observed: observed === null ? null : { retained: observed.retained, pendingOpen: observed.pendingOpen, checkpoints: observed.checkpoints, probes: observed.probes,
          suppliedPerProbe: observed.suppliedPerProbe, unreadableProbes: observed.unreadableProbes.length, seeds: observed.seeds },
        ...(code !== 0 || observed === null ? { why: (out.split(/\r?\n/u).filter((line) => /STOP|FAILED|NOT RUN|Error|refus/u.test(line)).at(-1) ?? 'no observed record').slice(0, 300) } : {}) };
      console.log(JSON.stringify(row));
      resolve(row);
    });
  });
}

const queue = files.map((file, index) => ({ file, index })); const rows = [];
await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, async () => {
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) rows.push(await one(next.file, next.index));
}));
const failed = rows.filter((row) => row.exit !== 0 || row.observed === null);
console.log(JSON.stringify({ arch: args.arch, base: args.base ?? 'legacy', scenarios: rows.length, replayedAndObserved: rows.length - failed.length, failed: failed.length,
  completeTurns: rows.filter((row) => row.turns && row.turns.split('/')[0] === row.turns.split('/')[1]).length, wallSeconds: Math.round(process.uptime()) }));
process.exit(failed.length === 0 ? 0 : 1);
