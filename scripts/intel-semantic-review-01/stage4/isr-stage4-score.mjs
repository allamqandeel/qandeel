// ISR-01 ARC 2 / Stage 4 - scores ONE architecture's runs of ONE scenario set with the frozen measures, and optionally
// compares two scores. No database, no network, no model.
//
//   node .../stage4/isr-stage4-score.mjs --cases=<abs set dir> --runs=<abs dir holding the run directories> --out=<abs score.json>
//        [--owed=<abs file>]   also writes the judgement records the judge still owes (keys only)
//   node .../stage4/isr-stage4-score.mjs --compare --baseline=<abs score.json> --candidate=<abs score.json> --out=<abs comparison.json>
//
// A run directory is one the launcher wrote (`<stamp>-<scenario id>`): the LATEST one of each scenario is read, and it must
// hold observed.json (isr-stage4-observe.mjs) and may hold judgements.json (ISR01_STAGE4_JUDGEMENTS_V1). A scenario without a
// run is an incomplete run: nothing is scored. The sealed set is scored only when its seal verifies, and only counts are
// printed (the score file stays outside the repository beside the runs).
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { checkFiles, scenarioFiles, verifySeal } from './isr-stage4-case-check.mjs';
import { compareRuns, requiredJudgements, scoreRun, MEASURE_KEYS } from './isr-stage4-measures.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)(?:=(.+))?$/u.exec(a); return m ? [m[1], m[2] ?? true] : ['?', a]; }));
const stop = (why) => { console.error(`[isr-01 stage4 score] STOP: ${why}`); process.exit(2); };
const abs = (name) => { const v = args[name]; if (typeof v !== 'string' || !isAbsolute(v)) stop(`--${name}=<absolute path> is required`); return v; };
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const line = (score) => Object.fromEntries(MEASURE_KEYS.map((key) => [key, `${score.measures[key].numerator}/${score.measures[key].denominator} ${score.measures[key].rate ?? '-'}% ${score.measures[key].verdict}`]));

if (args.compare === true) {
  const comparison = compareRuns(json(abs('baseline')), json(abs('candidate')));
  writeFileSync(abs('out'), JSON.stringify(comparison, null, 1));
  console.log(JSON.stringify({ comparable: comparison.comparable, notComparableBecause: comparison.notComparableBecause,
    measures: Object.fromEntries(MEASURE_KEYS.map((key) => [key, `${comparison.measures[key].baseline.rate ?? '-'} -> ${comparison.measures[key].candidate.rate ?? '-'} (${comparison.measures[key].direction})`])) }));
  process.exit(0);
}

const casesDir = abs('cases'); const runsDir = abs('runs'); const out = abs('out');
if ('?' in args) stop('unreadable argument');
// A complete set is required for a dev or sealed score; --partial scores what is there (examples, smoke runs), never acceptance grade.
const checked = checkFiles([casesDir], { partial: args.partial === true });
if (checked.problems.length > 0) stop(`the scenario set has ${checked.problems.length} problem(s); run isr-stage4-case-check.mjs`);
const scenarios = scenarioFiles([casesDir]).map((file) => json(file.path));
const sets = [...new Set(scenarios.map((s) => s.stage4?.set))];
if (sets.length !== 1) stop('one set per score');
const set = sets[0];
if (set === 'sealed') { const seal = verifySeal(casesDir); if (!seal.ok) stop('the sealed set does not verify against its manifest'); }

const runDirs = readdirSync(runsDir).filter((name) => statSync(join(runsDir, name)).isDirectory()).sort();
const observed = []; const judgements = []; const missing = [];
for (const scenario of scenarios) {
  const dir = runDirs.filter((name) => name.replace(/^\d{14}-/u, '') === scenario.id && existsSync(join(runsDir, name, 'observed.json'))).at(-1);
  if (!dir) { missing.push(scenario.id); continue; }
  observed.push(json(join(runsDir, dir, 'observed.json')));
  if (existsSync(join(runsDir, dir, 'judgements.json'))) judgements.push(json(join(runsDir, dir, 'judgements.json')));
}
if (missing.length > 0) stop(`${missing.length} scenario(s) have no observed run under --runs (${set === 'sealed' ? 'sealed' : missing.join(', ')})`);
const score = scoreRun({ set, scenarios, observed, judgements });
writeFileSync(out, JSON.stringify(score, null, 1));
// What the judge owes for these runs: every record key the measures read (whether or not it has been given yet).
const owed = scenarios.map((scenario) => ({ scenarioId: scenario.id, keys: requiredJudgements(scenario, observed.find((o) => o.scenarioId === scenario.id)) }));
if (typeof args.owed === 'string') writeFileSync(abs('owed'), JSON.stringify(owed, null, 1));
console.log(JSON.stringify({ set, scenarios: scenarios.length, judged: judgements.length, acceptanceGrade: score.acceptanceGrade ?? false, stage: score.stage?.verdict ?? null,
  criticalViolations: score.critical?.count ?? null, measures: line(score), judgementRecordsRequired: owed.reduce((n, row) => n + row.keys.length, 0) }));
