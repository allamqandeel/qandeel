#!/usr/bin/env node
/**
 * R2 WP3 — must the iPhone live-call gate run again on this update of a pull request?
 *
 * It answers CARRY_FORWARD only when an earlier head of the SAME pull request passed this gate, on exactly the content that would be
 * merged, and nothing changed since can reach what the gate proves. Everything else answers RUN: a push to `main`, a manual run, a file
 * this list does not name, a base that moved, a failed read, or an error here. A carried result is never called a new pass: the summary
 * names the run it rests on and every changed file.
 *
 * The idea is that of closed pull request 412 and of the World gate's own exact-input evidence. Pure rules first; the I/O is at the end.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { classifyPath } from '../validation/change-planner.mjs';

export const GATE_WORKFLOW = 'ios-targeted-gate.yml';
export const GATE_JOB = 'iOS Targeted Gate — live call (iPhone 17, iOS 26.5)';

/** Why a changed file cannot reach the gate, or null when it can or might. An unknown path is always null. */
export function cannotReach(file) {
  const path = String(file ?? '').trim().replace(/\\/gu, '/');
  if (path === '') return null;
  if (classifyPath(path).kind === 'DOC') return 'prose'; // the change planner's own definition
  if (path.startsWith('tests/')) return 'a root contract: never on the phone';
  if (/^apps\/mobile\/src\/.*(?:\/__tests__\/.+|\.test\.[jt]sx?)$/u.test(path)) return 'a Jest test: never bundled';
  if (/^apps\/api\/src\/.*\.spec\.ts$/u.test(path)) return 'an API unit test: never served';
  if (path.startsWith('.github/workflows/') && path !== `.github/workflows/${GATE_WORKFLOW}`) return 'another workflow';
  return null;
}

/** `evidence`: earlier heads as `{ runId, headSha, conclusion, jobConclusion, ancestor, containsBase, delta }`, facts read from GitHub and Git. */
export function planLiveCallGate({ event, headContainsBase, evidence }) {
  const run = (reason) => ({ decision: 'RUN', reason, source: null, skipped: [] });
  if (event !== 'pull_request') return run('not a pull-request update');
  if (headContainsBase !== true) return run('the base moved: what would be merged is not what an earlier head tested');
  for (const e of Array.isArray(evidence) ? evidence : []) {
    if (e?.conclusion !== 'success' || e.jobConclusion !== 'success' || e.ancestor !== true || e.containsBase !== true || !Array.isArray(e.delta)) continue;
    const reasons = e.delta.map((file) => ({ file, why: cannotReach(file) }));
    if (reasons.some((r) => r.why === null)) continue;
    return { decision: 'CARRY_FORWARD', reason: `run ${e.runId} passed this gate at ${e.headSha}, and nothing changed since can reach it`, source: e.runId, skipped: reasons };
  }
  return run('no earlier head of this pull request proves this content');
}

const call = (command, args) => {
  const r = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout.trim() : null;
};
const isAncestor = (a, b) => spawnSync('git', ['merge-base', '--is-ancestor', a, b]).status === 0;

function readEvidence({ repository, branch, base, head }) {
  const list = JSON.parse(call('gh', ['api', '--method', 'GET', `repos/${repository}/actions/workflows/${GATE_WORKFLOW}/runs`, '-f', `branch=${branch}`,
    '-f', 'event=pull_request', '-f', 'per_page=30']) ?? '{}').workflow_runs ?? [];
  return list.filter((r) => r.status === 'completed' && r.conclusion === 'success' && r.head_sha !== head && r.head_repository?.full_name === repository).map((r) => {
    const jobs = JSON.parse(call('gh', ['api', `repos/${repository}/actions/runs/${r.id}/jobs?filter=latest&per_page=100`]) ?? '{}').jobs ?? [];
    const ancestor = isAncestor(r.head_sha, head);
    const delta = ancestor ? call('git', ['diff', '--name-only', '--no-renames', r.head_sha, head]) : null;
    return {
      runId: r.id, headSha: r.head_sha, conclusion: r.conclusion, jobConclusion: jobs.find((j) => j.name === GATE_JOB)?.conclusion ?? null, ancestor,
      containsBase: isAncestor(base, r.head_sha), delta: delta === null ? null : delta.split('\n').filter(Boolean),
    };
  });
}

function main() {
  const { EVENT: event, PR_BASE: base, PR_HEAD: head, PR_REF: branch, GITHUB_REPOSITORY: repository } = process.env;
  let plan;
  try {
    const pr = event === 'pull_request' && base && head && branch;
    plan = planLiveCallGate({ event, headContainsBase: Boolean(pr) && isAncestor(base, head), evidence: pr ? readEvidence({ repository, branch, base, head }) : [] });
  } catch (error) {
    plan = { decision: 'RUN', reason: `the plan failed: ${String(error?.message ?? error).split('\n')[0]}`, source: null, skipped: [] };
  }
  const text = [`### iPhone live-call gate — plan: **${plan.decision}**`, plan.reason,
    ...(plan.decision === 'CARRY_FORWARD' ? ['', 'The gate did NOT run on this head; the result above is the earlier one.', '', '| changed file | why it cannot reach the gate |', '|---|---|',
      ...plan.skipped.map((s) => `| ${s.file} | ${s.why} |`)] : [])].join('\n');
  process.stdout.write(`${text}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `decision=${plan.decision}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
