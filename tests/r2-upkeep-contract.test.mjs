// R2 WP4 — upkeep: the weekly Expo check fails only on something new, and an operator script is either type-checked or marked retired.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import YAML from 'yaml';
import { judge, readDifferences, readFailedChecks } from '../scripts/validation/expo-drift.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const accepted = { reviewBy: '2027-03-01', packages: { expo: { installed: '57.0.21', line: '57.0' } } };
const line = (name, installed, expected) => `  ${name}@${installed} - expected version: ${expected}\n`;
const VERSIONS = '✖ Check that packages match versions required by installed Expo SDK\n';
const run = (check, doctor = VERSIONS, over = {}) => judge({ check: { status: 1, output: check }, doctor: { status: 1, output: doctor }, accepted, today: '2026-12-29', ...over }).problems;

test('an accepted difference passes, and every new one fails', () => {
  assert.deepEqual(run(line('expo', '57.0.21', '~57.0.34')), []);
  assert.deepEqual(run(line('expo', '57.0.21', '~57.0.99')), [], 'a later patch on the accepted line');
  assert.deepEqual(judge({ check: { status: 0, output: '' }, doctor: { status: 0, output: '' }, accepted, today: '2026-12-29' }).problems, []);
  for (const [why, problems] of [
    ['a package not in the list', run(line('expo', '57.0.21', '~57.0.34') + line('expo-audio', '57.0.1', '~57.0.2'))],
    ['a scoped package not in the list', run(line('@expo/ui', '57.0.1', '~57.0.2'))],
    ['another installed version', run(line('expo', '57.0.22', '~57.0.34'))],
    ['a new minor line', run(line('expo', '57.0.21', '~57.1.0'))],
    ['a line that only starts alike', run(line('expo', '57.0.21', '~57.01.0'))],
    ['another failed Doctor check', run(line('expo', '57.0.21', '~57.0.34'), `${VERSIONS}✖ Check for duplicate dependencies\n`)],
    ['a check answer that names nothing', run('network error')],
    ['a Doctor answer that names nothing', run(line('expo', '57.0.21', '~57.0.34'), 'network error')],
    ['a review date that has passed', run(line('expo', '57.0.21', '~57.0.34'), VERSIONS, { today: '2027-03-02' })],
    ['a review date that cannot be read', run(line('expo', '57.0.21', '~57.0.34'), VERSIONS, { accepted: { ...accepted, reviewBy: 'later' } })],
  ]) assert.ok(problems.length > 0, why);
  assert.deepEqual(readDifferences('\u001b[1m  @a/b@1.0.0 - expected version: ~1.0.1\u001b[0m\r\n'), [{ name: '@a/b', installed: '1.0.0', expected: '~1.0.1' }]);
  assert.deepEqual(readFailedChecks('✔ fine\n✖ Bad thing\n'), ['Bad thing']);
});

test('the accepted list names the versions really installed, and the weekly workflow asks through it', () => {
  const list = JSON.parse(read('scripts/validation/expo-accepted-drift.json'));
  const lock = JSON.parse(read('package-lock.json')).packages;
  for (const [name, { installed }] of Object.entries(list.packages)) {
    assert.equal((lock[`apps/mobile/node_modules/${name}`] ?? lock[`node_modules/${name}`])?.version, installed, name);
  }
  assert.ok(list.owner && Number.isFinite(Date.parse(list.reviewBy)));
  const steps = YAML.parse(read('.github/workflows/mobile-expo-dependency-drift-advisory.yml')).jobs['live-dependency-drift'].steps;
  assert.ok(steps.some((s) => s.run === 'node scripts/validation/expo-drift.mjs' && s['continue-on-error'] === undefined));
});

test('every operator script is type-checked in CI, or says on its first line that it is retired', () => {
  const config = JSON.parse(read('scripts/tsconfig.json'));
  // Read from the disk, not from Git: the forward-safety mirror has no Git history.
  const files = readdirSync(new URL('../scripts/', import.meta.url), { recursive: true }).map((f) => `scripts/${String(f).replace(/\\/gu, '/')}`)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && !f.includes('/node_modules/'));
  const excluded = config.exclude.map((f) => `scripts/${f}`);
  assert.ok(files.length > 50);
  for (const f of excluded) assert.ok(files.includes(f), `${f} is excluded but does not exist`);
  for (const f of excluded) assert.match(read(f).split('\n')[0], /^\/\/ RETIRED by /u, `${f} is not type-checked, so its first line must say it is retired`);
  assert.deepEqual(config.include, ['**/*.ts']);
  const api = Object.values(YAML.parse(read('.github/workflows/api-ci.yml'), { maxAliasCount: -1 }).jobs).flatMap((j) => j.steps ?? []);
  assert.ok(api.some((s) => s.run === 'npm run typecheck:operator-scripts'));
});
