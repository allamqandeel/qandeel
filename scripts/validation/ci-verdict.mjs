#!/usr/bin/env node
// R2 WP1 — what a CI run says, in four results instead of two. Read-only: it changes no run and starts none.
//
//   PASSED               every job that ran succeeded, and none was lost
//   PRODUCT FAILED       a check ran and failed. Also the answer whenever the evidence is not clear
//   ENVIRONMENT FAILED   what is missing was never tested: no machine took the job, or it was stopped. NEVER a pass: it is
//                        reported NOT TESTED and still blocks whatever it blocked before
//   NOT TESTED           the gate's own case table shows no failed case, but a case was not reached and the reason is not proven to be
//                        the environment. NEVER a pass, and never excused as an environment failure
//
// usage: gh run view <id> --json databaseId,workflowName,conclusion,jobs > run.json
//        node scripts/validation/ci-verdict.mjs run.json [--cases results.tsv]
//        (--cases: the case table an iPhone gate keeps in its evidence; it separates a failed case from one never tested)
// exit: 0 PASSED, 1 PRODUCT FAILED, 2 ENVIRONMENT FAILED, 3 NOT TESTED. Known failures (known-main-failures.json) are named beside the
// result with their owner; being known never changes a result.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Jobs that only record what the other jobs did: their failure repeats another's, when there is one. */
const RECORDERS = ['Validation evidence (VAL-01)'];
const GOOD = new Set(['success', 'skipped', 'neutral']);

export function readCases(tsv) {
  return tsv.split('\n').slice(1).filter(Boolean).map((line) => { const [name, result, detail = ''] = line.split('\t'); return { name, result, detail }; });
}

/** One job: its result and the reason, from what the run records about it. */
export function judgeJob(job, cases = null) {
  if (job.conclusion === 'success') return { result: 'PASSED', why: '' };
  if (job.conclusion === 'skipped') return { result: 'NOT RUN', why: 'skipped, by its own condition or because a job before it did not pass; not tested here' };
  const steps = job.steps ?? [];
  const failed = steps.filter((s) => s.conclusion === 'failure' || s.conclusion === 'timed_out');
  if (steps.length === 0 && ['cancelled', 'failure'].includes(job.conclusion)) return { result: 'ENVIRONMENT FAILED', why: 'no machine took the job: not one step ran' };
  if (failed.length > 0 && failed.every((s) => s.name === 'Set up job')) return { result: 'ENVIRONMENT FAILED', why: 'the machine could not be prepared' };
  if (failed.length === 0 && job.conclusion === 'cancelled') return { result: 'ENVIRONMENT FAILED', why: 'stopped before it finished; no check had failed' };
  const missing = (cases ?? []).filter((c) => c.result !== 'PASS');
  if (job.conclusion === 'failure' && missing.length > 0 && missing.every((c) => c.result === 'NOT TESTED')) {
    return missing.every((c) => /INFRASTRUCTURE/u.test(c.detail)) ? { result: 'ENVIRONMENT FAILED', why: 'its own case table holds no failed case: the missing ones were never tested' }
      : { result: 'NOT TESTED', why: `no case failed, but these were not reached, for a reason not proven to be the environment: ${missing.map((c) => c.name).join(', ')}` };
  }
  return { result: 'PRODUCT FAILED', why: failed.length > 0 ? `failed at: ${failed.map((s) => s.name).join('; ')}` : `ended "${job.conclusion}" with no reason recorded` };
}

/** `casesOf`: the case table of one job, for a gate with several cells; `cases` is the one table of a gate with one. */
export function judgeRun(run, { cases = null, casesOf = () => cases, known = [] } = {}) {
  const jobs = run.jobs.map((job) => ({ name: job.name, ...judgeJob(job, casesOf(job)) }));
  const lost = jobs.some((j) => j.result === 'PRODUCT FAILED' && !RECORDERS.includes(j.name)) || jobs.some((j) => ['ENVIRONMENT FAILED', 'NOT TESTED'].includes(j.result));
  for (const j of jobs) if (RECORDERS.includes(j.name) && j.result === 'PRODUCT FAILED' && lost) { j.result = 'FOLLOWS'; j.why = 'it records what the jobs above did not give'; }
  const has = (result) => jobs.some((j) => j.result === result);
  // A run that GitHub does not call a success is never PASSED here, whatever its jobs say.
  const result = has('PRODUCT FAILED') ? 'PRODUCT FAILED' : has('NOT TESTED') ? 'NOT TESTED' : has('ENVIRONMENT FAILED') ? 'ENVIRONMENT FAILED'
    : GOOD.has(run.conclusion) && has('PASSED') ? 'PASSED' : 'PRODUCT FAILED';
  const all = run.jobs.flatMap((job) => casesOf(job) ?? []);
  const failedCases = (cases ?? all).filter((c) => c.result === 'FAIL').map((c) => c.name);
  const notTested = [...jobs.filter((j) => j.result === 'ENVIRONMENT FAILED').map((j) => j.name),
    ...(cases ?? all).filter((c) => c.result === 'NOT TESTED').map((c) => c.name)];
  const matched = known.filter((k) => k.workflow === run.workflowName && (k.case ? failedCases.includes(k.case) || notTested.includes(k.case) : jobs.some((j) => j.name === k.job && j.result !== 'PASSED')));
  return { result, jobs, failedCases, notTested, known: matched };
}

function main(argv) {
  const [file, flag, casesFile] = argv;
  if (!file || (flag !== undefined && (flag !== '--cases' || !casesFile))) { process.stderr.write('usage: ci-verdict.mjs <run.json> [--cases results.tsv]\n'); return 1; }
  const run = JSON.parse(readFileSync(file, 'utf8'));
  const known = JSON.parse(readFileSync(new URL('./known-main-failures.json', import.meta.url), 'utf8')).failures;
  const v = judgeRun(run, { cases: casesFile ? readCases(readFileSync(casesFile, 'utf8')) : null, known });
  const out = [`${v.result} — ${run.workflowName} (${run.databaseId})`];
  for (const j of v.jobs) out.push(`  ${j.result.padEnd(18)} ${j.name}${j.why ? ` — ${j.why}` : ''}`);
  if (v.failedCases.length) out.push(`  failed cases: ${v.failedCases.join(', ')}`);
  if (v.notTested.length) out.push(`  NOT TESTED: ${v.notTested.join(', ')}`);
  for (const k of v.known) out.push(`  known: ${k.case ?? k.job} — ${k.item}, owner ${k.owner}; removed by: ${k.removedBy}`);
  process.stdout.write(`${out.join('\n')}\n`);
  return v.result === 'PASSED' ? 0 : { 'PRODUCT FAILED': 1, 'ENVIRONMENT FAILED': 2, 'NOT TESTED': 3 }[v.result];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
