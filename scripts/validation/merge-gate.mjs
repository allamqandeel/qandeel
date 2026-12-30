#!/usr/bin/env node
/**
 * R2 WP5 — `merge-gate`: one result for a pull request to `main`, read from the gates that ran on its exact head.
 *
 * It runs no test and changes no run. It works out which gates the change needs from the gates' own path filters, waits for them, and
 * reports each under its own name: PASSED, PRODUCT FAILED, ENVIRONMENT FAILED or NOT TESTED (ci-verdict.mjs). Every one but PASSED blocks,
 * the iPhone gates included. A gate that the change does not reach is NOT NEEDED, and a gate whose own plan ran none of its tests is NOT RUN BY
 * ITS PLAN, each with the reason; neither is called a pass. A plan made for another base branch proves nothing: that gate is NOT TESTED.
 *
 * An exception is the Product Owner's, for ONE pull request, ONE head, ONE gate and ONE result. It is a comment on that pull request:
 *
 *   ANDEEL-MERGE-EXCEPTION
 *   head: <the full commit>
 *   gate: <the workflow's name>
 *   accepts: PRODUCT FAILED | ENVIRONMENT FAILED | NOT TESTED
 *   cases: <each case or job that is accepted, separated by semicolons>
 *   decision: <where the Product Owner's decision is recorded>
 *
 * The gate keeps its real result and is shown as an exception; a new commit, another case or a worse result voids it. An exception allows
 * one merge. It accepts no function and allows no release. After writing it, this check is run again; the tests are not.
 *
 * usage: node scripts/validation/merge-gate.mjs --pr <number> [--once] [--head <commit> --base <commit>]
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { judgeRun, readCases } from './ci-verdict.mjs';

export const SELF = '.github/workflows/merge-gate.yml';
const BLOCKING = ['PRODUCT FAILED', 'ENVIRONMENT FAILED', 'NOT TESTED'];

/** GitHub's path filter, for the forms our gates use. Any other form throws: a filter this cannot read must never excuse a gate. */
export function pathMatches(pattern, path) {
  if (/[!?+[\]{}()|\\]/u.test(pattern)) throw new Error(`path filter not understood: ${pattern}`);
  const source = pattern.split(/(\*\*\/|\*\*|\*)/u).map((p) => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*' })[p] ?? p.replace(/[.^$]/gu, '\\$&')).join('');
  return new RegExp(`^${source}$`, 'u').test(path);
}

/** Every pull-request gate, and whether this change needs it. `workflows`: `[{ file, name, on }]`, parsed. */
export function neededGates(workflows, changed) {
  return workflows.filter((w) => w.file !== SELF && w.on && typeof w.on === 'object' && 'pull_request' in w.on).map((w) => {
    const rule = w.on.pull_request ?? {};
    const unknown = Object.keys(rule).filter((k) => !['paths', 'types'].includes(k));
    if (unknown.length > 0) throw new Error(`${w.file}: pull_request rule not understood: ${unknown.join(', ')}`);
    return { file: w.file, name: w.name, needed: !rule.paths || changed.some((path) => rule.paths.some((pattern) => pathMatches(pattern, path))) };
  });
}

const EXCEPTION = /^ANDEEL-MERGE-EXCEPTION[ \t]*\n([\s\S]+)$/u;
/** The exceptions written on this pull request for this head, by the repository's owner. A malformed one is refused by name. */
export function readExceptions(comments, head) {
  const accepted = [], refused = [];
  for (const c of comments) {
    const body = EXCEPTION.exec(String(c.body ?? '').replace(/\r\n/gu, '\n').trim())?.[1];
    if (body === undefined) continue;
    const field = Object.fromEntries(body.split('\n').map((l) => /^(head|gate|accepts|cases|decision):\s*(.+)$/u.exec(l.trim())).filter(Boolean).map((m) => [m[1], m[2].trim()]));
    const why = c.author_association !== 'OWNER' ? 'not written by the owner of the repository'
      : ['head', 'gate', 'accepts', 'cases', 'decision'].find((k) => !field[k]) ? 'a line is missing'
        : field.head !== head ? 'it is for another commit'
          : !BLOCKING.includes(field.accepts) ? 'it accepts no known result' : null;
    if (why) refused.push({ url: c.html_url, why });
    else accepted.push({ gate: field.gate, accepts: field.accepts, cases: field.cases.split(';').map((s) => s.trim()).filter(Boolean), decision: field.decision, url: c.html_url });
  }
  return { accepted, refused };
}

/** What did not pass, by name: a failed or missing case where the gate keeps a case table, otherwise the job. */
export function lostOf(verdict, casesOf, jobs) {
  return verdict.jobs.filter((j) => BLOCKING.includes(j.result)).flatMap((j) => {
    const missing = (casesOf(jobs.find((x) => x.name === j.name)) ?? []).filter((c) => c.result !== 'PASS').map((c) => c.name);
    return missing.length > 0 ? missing : [j.name];
  });
}

/** Jobs that plan or record, and jobs that stand in for others: neither is a gate's own test. */
const HELPER = /impact plan$|^Change-aware plan|^Validation evidence/u, STAND_IN = /^Health check of an unchanged merge$|contracts that read the changed paths/u;

/** `gates`: `[{ name, needed, run }]`; `run` is null, or `{ id, status, conclusion, created, jobs, casesOf }`. `rebased`: when the base branch last changed. */
export function decide({ gates, exceptions, finished = true, rebased = null }) {
  const rows = gates.map(({ name, needed, run }) => {
    if (!run) return needed ? { name, result: 'NOT TESTED', blocks: true, why: 'the change needs this gate, and it never started', lost: ['the whole gate'] }
      : { name, result: 'NOT NEEDED', blocks: false, why: 'no changed file is among its inputs', lost: [] };
    if (run.status !== 'completed') return { name, run: run.id, result: finished ? 'NOT TESTED' : 'RUNNING', blocks: true, why: finished ? 'it did not finish in time' : '', lost: ['the whole gate'] };
    const verdict = judgeRun({ ...run, workflowName: name }, { casesOf: run.casesOf });
    if (verdict.result === 'PASSED') {
      const skipped = run.jobs.filter((j) => j.conclusion === 'skipped' && !STAND_IN.test(j.name)).map((j) => j.name.replace(/ \$\{\{.*$/u, ''));
      if (skipped.length > 0 && rebased !== null && Date.parse(rebased) > Date.parse(run.created)) {
        return { name, run: run.id, result: 'NOT TESTED', blocks: true, lost: skipped, why: `its plan was made for another base branch; close and reopen the pull request to run it. Not run: ${skipped.join('; ')}` };
      }
      const tested = run.jobs.some((j) => j.conclusion === 'success' && !HELPER.test(j.name));
      return { name, run: run.id, result: tested ? 'PASSED' : 'NOT RUN BY ITS PLAN', blocks: false, lost: [],
        why: skipped.length > 0 ? `its plan found that the change cannot reach these, or kept their earlier result: ${skipped.join('; ')}` : '' };
    }
    const lost = lostOf(verdict, run.casesOf, run.jobs);
    return { name, run: run.id, result: verdict.result, blocks: true, lost, why: verdict.jobs.filter((j) => BLOCKING.includes(j.result)).map((j) => `${j.name}: ${j.why}`).join('; ') + `. Not passed: ${lost.join('; ')}${run.aside ? `. ${run.aside}` : ''}` };
  });
  for (const row of rows) {
    if (!row.blocks || row.result === 'RUNNING' || !row.run) continue; // a gate that never started has nothing to accept
    const e = exceptions.find((x) => x.gate === row.name && x.accepts === row.result && row.lost.length > 0 && row.lost.every((l) => x.cases.includes(l)));
    if (e) { row.blocks = false; row.exception = e; }
  }
  const blocked = rows.filter((r) => r.blocks);
  return { rows, blocked, result: blocked.length > 0 ? 'BLOCKED' : rows.some((r) => r.exception) ? 'ALLOWED BY EXCEPTION' : 'PASSED' };
}

export function render({ rows, result }, refused = []) {
  const cell = (s) => String(s ?? '').replace(/\|/gu, '/').replace(/\n/gu, ' ').slice(0, 600);
  return [`### merge-gate — **${result}**`, '',
    ...(result === 'ALLOWED BY EXCEPTION' ? ['The gates below did not all pass. The exception allows this one merge; it accepts no function and allows no release.', ''] : []),
    '| Gate | Result | Run | Detail |', '|---|---|---|---|',
    ...rows.map((r) => `| ${cell(r.name)} | ${r.result}${r.exception ? ' (merge allowed by exception)' : ''} | ${r.run ?? '—'} | ${cell(r.exception ? `${r.why}. Decision: ${r.exception.decision}` : r.why)} |`),
    ...refused.map((r) => `\nAn exception was refused: ${r.why} (${r.url})`)].join('\n');
}

// ── what GitHub and Git say ──────────────────────────────────────────────────────────────────────────────────────────────────
const REPO = process.env.GITHUB_REPOSITORY ?? 'allamqandeel/qandeel';
const call = (command, args) => {
  const r = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${command} ${args.slice(0, 3).join(' ')}: ${(r.stderr ?? '').trim().split('\n')[0]}`);
  return r.stdout;
};
const api = (path) => JSON.parse(call('gh', ['api', path]));

// The steps whose failure a case table explains; a job that failed anywhere else is judged without it.
const CASE_TABLES = {
  '.github/workflows/cosmos-ios-world-gate.yml': { steps: /^(World gate \(|Native gestures \(|Results$)/u, table: /[\\/]gate[\\/]results\.tsv$/u,
    artifact: (job) => (/iPhone 17 en$/u.test(job) ? 'ios-world-gate-i17-en' : /iPhone 17 ar$/u.test(job) ? 'ios-world-gate-i17-ar' : /16e en$/u.test(job) ? 'ios-world-gate-small-en' : null) },
  '.github/workflows/ios-targeted-gate.yml': { steps: /^Prove the live call/u, table: /[\\/]results\.tsv$/u, aside: /[\\/]ui-touch\.tsv$/u, artifact: (job, names) => (/live call/u.test(job) ? names.find((n) => n.startsWith('ios-targeted-gate-live-call-')) ?? null : null) },
};
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

export function readRun(file, r) {
  const run = { id: r.id, status: r.status, conclusion: r.conclusion, created: r.created_at, jobs: [], casesOf: () => null };
  if (r.status !== 'completed') return run;
  run.jobs = api(`repos/${REPO}/actions/runs/${r.id}/jobs?filter=latest&per_page=100`).jobs;
  const rule = CASE_TABLES[file];
  if (!rule || r.conclusion === 'success') return run;
  const names = api(`repos/${REPO}/actions/runs/${r.id}/artifacts?per_page=100`).artifacts.filter((a) => !a.expired).map((a) => a.name);
  const tables = new Map();
  for (const job of run.jobs.filter((j) => j.conclusion === 'failure')) {
    const failed = (job.steps ?? []).filter((s) => s.conclusion === 'failure').map((s) => s.name);
    const artifact = rule.artifact(job.name, names);
    if (failed.length === 0 || !failed.every((s) => rule.steps.test(s)) || !names.includes(artifact)) continue;
    const dir = mkdtempSync(join(tmpdir(), 'merge-gate-'));
    try {
      call('gh', ['run', 'download', String(r.id), '-R', REPO, '-n', artifact, '-D', dir]);
      const found = walk(dir).filter((f) => rule.table.test(f));
      const aside = walk(dir).filter((f) => rule.aside?.test(f)).flatMap((f) => readCases(readFileSync(f, 'utf8').replace(/\r\n/gu, '\n'))).filter((c) => c.result !== 'PASS');
      if (aside.length > 0) run.aside = `Reported apart by the gate, not deciding: ${aside.map((c) => `${c.name} ${c.result}`).join('; ')}`;
      if (found.length === 1) tables.set(job.name, readCases(readFileSync(found[0], 'utf8').replace(/\r\n/gu, '\n')));
    } catch { /* no table: the job is judged without one, which is the stricter answer */ } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  run.casesOf = (job) => tables.get(job.name) ?? null;
  return run;
}

async function main(argv) {
  const { default: YAML } = await import('yaml');
  const arg = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
  const pr = arg('--pr');
  if (!/^\d+$/u.test(pr ?? '')) throw new Error('usage: merge-gate.mjs --pr <number> [--once] [--head <commit> --base <commit>]');
  const head = arg('--head') ?? api(`repos/${REPO}/pulls/${pr}`).head.sha;
  const base = arg('--base') ?? api(`repos/${REPO}/pulls/${pr}`).base.sha;
  const changed = call('git', ['diff', '--name-only', '--no-renames', `${base}...${head}`]).split('\n').filter(Boolean);
  if (changed.length === 0) throw new Error('no changed file could be read');
  // The gates as the change itself leaves them, which is how GitHub reads them for this pull request.
  const files = call('git', ['ls-tree', '--name-only', head, '.github/workflows/']).split('\n').filter((f) => /\.ya?ml$/u.test(f));
  const workflows = files.map((file) => { const y = YAML.parse(call('git', ['show', `${head}:${file}`])); return { file, name: y.name, on: y.on }; });
  const gates = neededGates(workflows, changed);

  const started = Date.now(), minutes = () => (Date.now() - started) / 60000;
  const once = argv.includes('--once'), LIMIT = 330, SETTLE = 4;
  for (;;) {
    let runs;
    try {
      runs = api(`repos/${REPO}/actions/runs?head_sha=${head}&event=pull_request&per_page=100`).workflow_runs;
    } catch (error) { if (once || minutes() > LIMIT) throw error; runs = null; }
    if (runs) {
      const latest = (file) => runs.filter((r) => r.path.split('@')[0] === file).sort((a, b) => b.id - a.id)[0] ?? null;
      const waiting = gates.filter((g) => { const r = latest(g.file); return r ? r.status !== 'completed' : g.needed && minutes() < SETTLE; });
      if (once || waiting.length === 0 || minutes() > LIMIT) {
        const { accepted, refused } = readExceptions(api(`repos/${REPO}/issues/${pr}/comments?per_page=100`), head);
        const rebased = api(`repos/${REPO}/issues/${pr}/events?per_page=100`).filter((e) => e.event === 'base_ref_changed').map((e) => e.created_at).sort().at(-1) ?? null;
        const answer = decide({ gates: gates.map((g) => { const r = latest(g.file); return { ...g, run: r ? readRun(g.file, r) : null }; }), exceptions: accepted, finished: !once, rebased });
        const text = render(answer, refused);
        process.stdout.write(`${text}\n`);
        if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
        return answer.result === 'BLOCKED' ? 1 : 0;
      }
      process.stdout.write(`${Math.round(minutes())} min: waiting for ${waiting.map((g) => g.name).join(', ')}\n`);
    }
    await new Promise((done) => { setTimeout(done, 60000); });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Any error here is a refusal: the check never passes on something it could not read.
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => { process.stdout.write(`### merge-gate — **BLOCKED**\n\nIt could not read the answer: ${error.message}\n`); process.exitCode = 1; });
}
