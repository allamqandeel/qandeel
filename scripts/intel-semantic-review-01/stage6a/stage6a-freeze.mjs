// ANDEEL - Stage 6A: what was frozen before the baseline, by hash. Free.
//   node stage6a-freeze.mjs [--write]     (without --write: checks, exit 1 when anything of "judgement" moved)
// "judgement" (lives, rubric, observation, counts, thresholds, verdict) never changes after the baseline. "runner" may follow the
// product (a removed switch, a new column); a change there is named in the report.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const FILES = {
  judgement: ['stage6a/lives/life-a.src.cjs', 'stage6a/lives/life-b.src.cjs', 'stage6a/lives/s6a-life-a.json', 'stage6a/lives/s6a-life-b.json', 'stage6a/stage6a-life.cjs', 'stage6a/stage6a-observe.mjs', 'stage6a/stage6a-judge.mjs',
    'stage6a/stage6a-score.mjs', 'stage6a/stage6a-verdict.mjs', 'stage6a/THRESHOLDS.json', 'stage4/isr-stage4-measures.mjs'],
  runner: ['isr-replay.ts', 'stage4/isr-stage4-clock.cjs', 'stage4/isr-stage4-dump.cjs', 'stage4/isr-stage4-lane-plan.mjs', 'stage4/isr-stage4-launch.mjs', 'standard/andeel-standard.cjs'],
};
const at = new URL('./FREEZE.sha256.json', import.meta.url);
const hash = (file) => createHash('sha256').update(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replaceAll('\r', '')).digest('hex');
const now = Object.fromEntries(Object.entries(FILES).map(([kind, files]) => [kind, Object.fromEntries(files.map((f) => [f, hash(f)]))]));
if (process.argv.includes('--write')) { writeFileSync(at, `${JSON.stringify({ schema: 'ANDEEL_STAGE6A_FREEZE_V1', ...now }, null, 1)}\n`); console.log('frozen'); } else {
  const then = JSON.parse(readFileSync(at, 'utf8')); const moved = (kind) => FILES[kind].filter((f) => then[kind][f] !== now[kind][f]);
  console.log(JSON.stringify({ judgementMoved: moved('judgement'), runnerMoved: moved('runner') })); process.exitCode = moved('judgement').length ? 1 : 0;
}
