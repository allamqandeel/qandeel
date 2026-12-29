#!/usr/bin/env node
/**
 * R2 WP4 (QAN-BL-CI-18) — the weekly Expo check, made to say something. It failed every week since September on patch versions
 * already known, so a new difference looked like the old ones. It still asks the live Expo service, still prints EVERY difference,
 * and fails on a new one: a package not in the accepted list, another installed version, an expected version outside the accepted
 * patch line, any other failed Doctor check, an answer it cannot read, or an accepted list whose review date has passed.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const VERSION_CHECK = 'Check that packages match versions required by installed Expo SDK';
// eslint-disable-next-line no-control-regex
const plain = (text) => String(text ?? '').replace(/\u001b\[[0-9;]*m/gu, '').replace(/\r/gu, '');

export function readDifferences(text) {
  return [...plain(text).matchAll(/^\s*((?:@[\w.-]+\/)?[\w.-]+)@(\S+) - expected version: (\S+)\s*$/gmu)].map((m) => ({ name: m[1], installed: m[2], expected: m[3] }));
}

/** The names of the Doctor checks that failed. */
export const readFailedChecks = (text) => [...plain(text).matchAll(/^\s*✖ (.+?)\s*$/gmu)].map((m) => m[1]);

/** `check` and `doctor`: `{ status, output }`. Returns the reasons to fail, empty when only accepted differences remain. */
export function judge({ check, doctor, accepted, today }) {
  const problems = [];
  const differences = readDifferences(check.output);
  if (check.status !== 0 && differences.length === 0) problems.push('the dependency check failed without naming a difference: its answer could not be read');
  for (const d of differences) {
    const known = accepted.packages[d.name];
    if (known === undefined) problems.push(`NEW: ${d.name}@${d.installed}, expected ${d.expected}`);
    else if (known.installed !== d.installed) problems.push(`NEW: ${d.name} is ${d.installed}, not the accepted ${known.installed}`);
    else if (!d.expected.replace(/^[~^]/u, '').startsWith(`${known.line}.`)) problems.push(`NEW: ${d.name} is expected at ${d.expected}, outside the accepted line ${known.line}`);
  }
  const failed = readFailedChecks(doctor.output);
  if (doctor.status !== 0 && failed.length === 0) problems.push('Expo Doctor failed without naming a check: its answer could not be read');
  for (const name of failed) if (name !== VERSION_CHECK) problems.push(`Expo Doctor: ${name}`);
  if (failed.includes(VERSION_CHECK) && differences.length === 0) problems.push('Expo Doctor reports a version difference that the dependency check does not name');
  if (!(Date.parse(today) <= Date.parse(accepted.reviewBy))) problems.push(`the accepted list was to be reviewed by ${accepted.reviewBy}`);
  return { problems, differences };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const npm = (script) => {
    const r = spawnSync(`npm run ${script}`, { shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const output = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    process.stdout.write(output);
    return { status: r.status, output };
  };
  const accepted = JSON.parse(readFileSync(new URL('./expo-accepted-drift.json', import.meta.url), 'utf8'));
  const { problems, differences } = judge({ check: npm('deps:check:mobile'), doctor: npm('doctor:mobile'), accepted, today: new Date().toISOString().slice(0, 10) });
  console.log(`\n${differences.length} difference(s) from the live Expo service, all printed above; accepted until ${accepted.reviewBy}, owner ${accepted.owner}.`);
  for (const p of problems) console.log(`::error title=Expo dependency drift::${p}`);
  process.exit(problems.length === 0 ? 0 : 1);
}
