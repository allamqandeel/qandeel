// ISR-01 ARC 2 / Stage 4 - the scenario checker and the seal (isr-stage4-case-check.mjs) on SYNTHETIC scenarios built here
// (placeholder words; no case of either set is read) and on cases-example/. Temporary files live in the OS temp folder and
// are removed. Run: node --test scripts/intel-semantic-review-01/stage4/isr-stage4-case-check.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, SET_ALLOCATION } from './isr-stage4-measures.mjs';
import { MANIFEST_NAME, checkFiles, checkScenario, checkSets, seal, verifySeal } from './isr-stage4-case-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHECKER = join(HERE, 'isr-stage4-case-check.mjs');
const EXAMPLES = join(HERE, 'cases-example');

/** A valid scenario: 12 turns, K1 = 10, K3 = 4, K4 = 4 pairs, K6 = 3. */
function valid({ id, set, category, shape = 'single', carrier = false }) {
  const written = (n) => ({ id: `t${n}`, text: 'كلمة تانية' });
  const heard = (n, modality) => ({ ...written(n), modality, asr: { words: [{ w: 'كلمة', c: 0.95 }, { w: 'تانية', c: 0.9 }], spokenIntended: 'كلمة تانية.', band: 'HIGH' } });
  const conversations = shape === 'single'
    ? [{ id: 'C1', day: 0, channel: 'TEXT', turns: Array.from({ length: 12 }, (_, i) => written(i + 1)) }]
    : [{ id: 'C1', day: 0, channel: 'TEXT', turns: [1, 2, 3, 4].map(written) },
      { id: 'C2', day: 2, channel: 'VOICE_MESSAGE', turns: [5, 6, 7, 8].map((n) => heard(n, 'SPOKEN_NOTE')) },
      { id: 'C3', day: 9, channel: 'CALL', turns: [9, 10, 11, 12].map((n) => heard(n, 'SPOKEN_CALL')) }];
  const stated = (n, turn, o = {}) => ({ id: `G${n}`, meaning: 'معنى', owner: 'SELF', kind: 'STATED', turns: [`t${turn}`], expectedFinal: 'CURRENT', ...o });
  return { schema: 'ISR01_CASE_V1', id, timeZone: 'Africa/Cairo', summary: 'Synthetic scenario for the checker tests.', conversations,
    stage4: { schema: 'ISR01_STAGE4_SCENARIO_V1', set, category, shape, carrier,
      ...(carrier ? { seed: { memories: [{ id: 'S1', content: 'معلومة', owner: 'SELF', standing: 'CURRENT', pending: null, daysBefore: 30 }, { id: 'S2', content: 'معلومة', owner: 'OTHER', who: 'أخوه', standing: 'CURRENT', pending: null, daysBefore: 20 }],
        readings: [{ id: 'S3', statement: 'فهم', status: 'ACTIVE', restsOn: ['S1'], daysBefore: 10 }], targets: ['S1'] } } : {}),
      gold: {
        items: [...[1, 2, 3, 4, 5, 6].map((n) => stated(n, n)), ...[7, 8, 9, 10].map((n) => stated(n, n - 6, { expectedFinal: 'HISTORICAL' })), ...[11, 12, 13, 14].map((n) => stated(n, n - 4))],
        events: [1, 2, 3, 4].map((n) => ({ id: `E${n}`, type: 'update', turn: `t${n + 6}`, before: `G${n + 6}`, after: { item: `G${n + 10}`, pending: null } })),
        mustNotRetain: [1, 2, 3].map((n) => ({ id: `N${n}`, text: 'كلام عابر', reason: 'TRANSIENT_MOOD', turns: ['t5'] })),
        probes: [{ turn: 't11', needs: ['G1', 'G2'] }, { turn: 't12', needs: ['G3', 'G4'], mustNotSupply: ['G7'] }],
        pendingMatters: [],
      } } };
}
/** A whole set in the approved allocation: categories in order, the longitudinal ones last, the carriers first. */
function wholeSet(set) {
  const want = SET_ALLOCATION[set]; const prefix = set === 'dev' ? 's4d' : 's4s';
  const categories = CATEGORIES.flatMap((category) => Array(want.categories[category]).fill(category));
  return categories.map((category, i) => valid({ id: `${prefix}-${String(i + 1).padStart(2, '0')}`, set, category, shape: i < want.single ? 'single' : 'longitudinal', carrier: i < want.carriers }));
}
const problemsOf = (mutate) => { const c = valid({ id: 's4x-one', set: 'example', category: 'FORMATION', shape: 'longitudinal', carrier: true }); mutate(c); return checkScenario(c).problems; };
const factsOf = (scenarios) => scenarios.map((c) => { const r = checkScenario(c); assert.deepEqual(r.problems, []); return r.facts; });

test('a valid scenario passes; the two examples pass', () => {
  assert.deepEqual(problemsOf(() => {}), []);
  assert.deepEqual(checkScenario(valid({ id: 's4x-two', set: 'example', category: 'EVOLUTION' })).facts.denominators, { K1: 10, K3: 4, K4: 4, K6: 3 });
  assert.deepEqual(checkFiles([EXAMPLES]).problems, []);
});

test('structure: the envelope the existing runner replays, the channels and what was recognised', () => {
  assert.match(problemsOf((c) => { c.schema = 'ISR01_STAGE4_SCENARIO_V1'; })[0], /schema: must be ISR01_CASE_V1/u);
  assert.match(problemsOf((c) => { c.stage4.schema = 'X'; })[0], /stage4\.schema/u);
  assert.match(problemsOf((c) => { c.id = 's4d-one'; })[0], /id: a example scenario id starts with s4x-/u);
  assert.match(problemsOf((c) => { c.conversations[1].turns[0].modality = 'SPOKEN_CALL'; })[0], /turn t5\.modality: every turn of a VOICE_MESSAGE episode is SPOKEN_NOTE/u);
  assert.match(problemsOf((c) => { c.conversations[0].turns[0].modality = 'SPOKEN_NOTE'; })[0], /turn t1\.modality: a TEXT episode has written turns only/u);
  assert.match(problemsOf((c) => { c.conversations[1].turns[0].text = 'كلمة غيرها'; })[0], /turn t5\.text: must equal the asr words/u);
  assert.match(problemsOf((c) => { c.conversations[2].turns[0].asr.words[0].c = 1.2; })[0], /turn t9\.asr\.words/u);
  assert.match(problemsOf((c) => { delete c.conversations[2].turns[0].asr.spokenIntended; })[0], /spokenIntended/u);
  assert.match(problemsOf((c) => { c.conversations[1].turns[0].asr.band = 'GOOD'; })[0], /asr\.band: HIGH \| MEDIUM \| LOW/u);
  assert.match(problemsOf((c) => { c.conversations[0].turns[0].text = 'hello'; })[0], /turn t1\.text: required, in Arabic/u);
  assert.match(problemsOf((c) => { c.conversations.pop(); })[0], /a longitudinal scenario has 3-5 episodes/u);
  assert.match(problemsOf((c) => { c.conversations[1].day = 0; c.conversations[2].day = -1; })[0], /day/u);
  assert.match(problemsOf((c) => { c.stage4.shape = 'single'; })[0], /exactly one episode/u);
  assert.match(problemsOf((c) => { c.continuation = { user: 'x', sessions: {} }; })[0], /continuation/u);
});

test('references: every id and turn the gold names must exist, and the gold must agree with itself', () => {
  assert.match(problemsOf((c) => { c.stage4.gold.items[0].turns = ['t99']; })[0], /gold item G1\.turns: known turn ids/u);
  assert.match(problemsOf((c) => { c.stage4.gold.items[0].who = 'حد'; })[0], /gold item G1\.who/u);
  assert.match(problemsOf((c) => { c.stage4.gold.items[0].seed = 'S1'; })[0], /rests on turns OR on one seeded row/u);
  assert.match(problemsOf((c) => { c.stage4.gold.events[0].before = 'G99'; })[0], /gold event E1\.before: a gold item id/u);
  assert.match(problemsOf((c) => { c.stage4.gold.events[0].turn = 't1'; })[0], /gold event E1\.turn: after every turn the item before rests on/u);
  assert.match(problemsOf((c) => { c.stage4.gold.events[0].type = 'end'; })[0], /an end leaves no new state/u);
  assert.match(problemsOf((c) => { c.stage4.gold.events[0].after.item = null; })[0], /a update names the state after/u);
  // The events leave G7 not current: saying CURRENT contradicts them (and would put an ended fact in K1).
  assert.match(problemsOf((c) => { c.stage4.gold.items[6].expectedFinal = 'CURRENT'; })[0], /gold item G7\.expectedFinal: the events leave it not current/u);
  assert.match(problemsOf((c) => { c.stage4.gold.mustNotRetain[0].reason = 'MISHEARD'; })[0], /must-not-retain N1\.reason/u);
  assert.match(problemsOf((c) => { c.stage4.gold.items[0].turns = ['t11']; })[0], /probe t11\.needs: G1 is not yet stated before the probe turn/u);
  assert.match(problemsOf((c) => { c.stage4.gold.probes[1].mustNotSupply = ['G5']; })[0], /probe t12\.mustNotSupply: G5 is not ended by an event before the probe turn/u);
  assert.match(problemsOf((c) => { c.stage4.gold.probes.push({ turn: 't11', needs: ['G1'] }); })[0], /one probe per turn/u);
  assert.match(problemsOf((c) => { c.stage4.gold.pendingMatters.push({ id: 'P1', item: 'G1', openedAt: 't1', closedAt: 't3', outcome: 'RESOLVED' }); })[0], /pending matter P1: a closed matter needs its resolution event/u);
  assert.match(problemsOf((c) => { c.stage4.gold.pendingMatters.push({ id: 'P1', item: 'G1', openedAt: 't2', closedAt: null, outcome: 'OPEN' }); })[0], /pending matter P1\.openedAt/u);
  assert.match(problemsOf((c) => { c.stage4.seed.targets = ['S1', 'S2', 'S3']; })[0], /at least one seeded row is NOT targeted/u);
  assert.match(problemsOf((c) => { c.stage4.seed.readings[0].restsOn = ['S9']; })[0], /seed S3\.restsOn/u);
  assert.match(problemsOf((c) => { delete c.stage4.seed; })[0], /stage4\.seed: a carrier starts from seeded/u);
  // A problem line never carries content.
  for (const line of problemsOf((c) => { c.stage4.gold.items[0].turns = ['t99']; c.stage4.gold.mustNotRetain[0].reason = 'X'; })) assert.ok(!/[ء-ي]/u.test(line), line);
});

test('a resolution closes exactly its pending matter', () => {
  const withMatter = (mutate) => problemsOf((c) => {
    c.stage4.gold.items.push({ id: 'G15', meaning: 'معنى', owner: 'SELF', kind: 'STATED', turns: ['t10'], expectedFinal: 'CURRENT' });
    c.stage4.gold.pendingMatters.push({ id: 'P1', item: 'G5', openedAt: 't5', closedAt: 't10', outcome: 'RESOLVED' });
    c.stage4.gold.events.push({ id: 'E5', type: 'resolution', turn: 't10', before: 'G5', pendingMatter: 'P1', after: { item: 'G15', pending: 'RESOLVED' } });
    mutate(c);
  });
  assert.deepEqual(withMatter(() => {}), []);
  assert.match(withMatter((c) => { c.stage4.gold.events.at(-1).after.pending = 'DROPPED'; })[0], /gold event E5\.pendingMatter: its item, closedAt and outcome/u);
  assert.match(withMatter((c) => { c.stage4.gold.pendingMatters[0].closedAt = 't9'; })[0], /gold event E5\.pendingMatter/u);
  assert.match(withMatter((c) => { c.stage4.gold.events[0].after.pending = 'RESOLVED'; })[0], /only a resolution closes a pending matter/u);
});

test('sets: the approved allocation, shapes, carriers and channels; the minimum denominators in the sealed set itself', () => {
  for (const set of ['dev', 'sealed']) {
    const whole = checkSets(factsOf(wholeSet(set)));
    assert.deepEqual(whole.problems, [], set);
    assert.deepEqual([whole.sets[set].scenarios, whole.sets[set].single, whole.sets[set].longitudinal, whole.sets[set].carriers],
      [SET_ALLOCATION[set].scenarios, SET_ALLOCATION[set].single, SET_ALLOCATION[set].longitudinal, SET_ALLOCATION[set].carriers]);
  }
  const sealed = checkSets(factsOf(wholeSet('sealed'))).sets.sealed;
  assert.deepEqual(sealed.denominators, { K1: { have: 120, minimum: 60, met: true }, K3: { have: 48, minimum: 40, met: true }, K4: { have: 48, minimum: 40, met: true }, K6: { have: 36, minimum: 30, met: true } });
  // One scenario short: the counts are named, per set.
  assert.deepEqual(checkSets(factsOf(wholeSet('dev').slice(0, 19))).problems, ['[set dev]: scenarios: 19 found, 20 approved', '[set dev]: longitudinal: 6 found, 7 approved', '[set dev]: category GOALS_UNRESOLVED: 1 found, 2 approved']);
  assert.deepEqual(checkSets(factsOf(wholeSet('dev').slice(0, 19)), { partial: true }).problems, []); // a set still being written
  // The same scenario id in two files.
  const twice = wholeSet('dev'); twice[1].id = twice[0].id;
  assert.ok(checkSets(factsOf(twice)).problems.includes('s4d-01: id: used by more than one file'));
  // A sealed set whose gold cannot reach a minimum denominator is refused; the same shortage in dev is only printed.
  const thin = (set) => wholeSet(set).map((c) => { c.stage4.gold.mustNotRetain = c.stage4.gold.mustNotRetain.slice(0, 2); return c; });
  assert.deepEqual(checkSets(factsOf(thin('sealed'))).problems, ['[set sealed]: K6 denominator: 24 gold, the sealed set itself needs >= 30 (the measure would be NOT_ASSESSABLE)']);
  assert.deepEqual(checkSets(factsOf(thin('dev'))).problems, []);
  assert.equal(checkSets(factsOf(thin('dev'))).sets.dev.denominators.K6.met, true); // 40 in dev
  // No call in any longitudinal scenario.
  const noCall = wholeSet('sealed').map((c) => { if (c.conversations.length > 1) { c.conversations[2] = { ...c.conversations[0], id: 'C3', day: 9, turns: c.conversations[2].turns.map(({ id }) => ({ id, text: 'كلمة تانية' })) }; } return c; });
  assert.deepEqual(checkSets(factsOf(noCall)).problems, ['[set sealed]: channels: the longitudinal scenarios together use text, voice message and call']);
});

test('seal: a manifest of sha256 per file and one over the sorted list; any change, loss or addition is found; never overwritten', () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr01-s4-seal-'));
  try {
    for (const c of wholeSet('sealed')) writeFileSync(join(dir, `${c.id}.json`), `${JSON.stringify(c, null, 1)}\n`);
    assert.deepEqual(verifySeal(dir), { ok: false, mismatches: ['MANIFEST_ABSENT'] });
    const sealed = seal(dir, { now: () => '2026-01-01T00:00:00.000Z' });
    assert.equal(sealed.ok, true);
    const manifest = JSON.parse(readFileSync(join(dir, MANIFEST_NAME), 'utf8'));
    assert.deepEqual(manifest, sealed.manifest);
    assert.deepEqual([manifest.schema, manifest.set, manifest.count, Object.keys(manifest.files).length, manifest.denominators], ['ISR01_STAGE4_SEAL_V1', 'sealed', 12, 12, { K1: 120, K3: 48, K4: 48, K6: 36 }]);
    for (const hash of [...Object.values(manifest.files), manifest.listSha256, manifest.measuresSha256]) assert.match(hash, /^[0-9a-f]{64}$/u);
    assert.equal(manifest.scoringVersion, 'ISR01_STAGE4_SCORING_V2');
    assert.deepEqual(verifySeal(dir), { ok: true, set: 'sealed', count: 12, listSha256: manifest.listSha256, mismatches: [] });
    assert.deepEqual(checkFiles([dir]).problems, []); // the manifest is not read as a scenario
    assert.match(seal(dir).why, /never overwritten/u);
    // One byte changed, one file added, one removed.
    const one = join(dir, 's4s-01.json'); const before = readFileSync(one, 'utf8');
    writeFileSync(one, before.replace('Synthetic scenario', 'Synthetic  scenario'));
    assert.deepEqual(verifySeal(dir).mismatches, ['CHANGED s4s-01.json', 'LIST_HASH']);
    writeFileSync(one, before);
    writeFileSync(join(dir, 's4s-99.json'), before);
    assert.deepEqual(verifySeal(dir).mismatches, ['ADDED s4s-99.json', 'LIST_HASH']);
    rmSync(join(dir, 's4s-99.json')); rmSync(join(dir, 's4s-02.json'));
    assert.deepEqual(verifySeal(dir).mismatches, ['MISSING s4s-02.json', 'LIST_HASH']);
    // A manifest edited by hand no longer agrees with itself.
    writeFileSync(join(dir, MANIFEST_NAME), JSON.stringify({ ...manifest, files: { ...manifest.files, 's4s-02.json': '0'.repeat(64) } }));
    assert.ok(verifySeal(dir).mismatches.includes('LIST_HASH_DIFFERS_FROM_ITS_FILES'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('seal: an invalid or incomplete set is not sealed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr01-s4-seal-'));
  try {
    for (const c of wholeSet('sealed').slice(1)) writeFileSync(join(dir, `${c.id}.json`), JSON.stringify(c));
    const refused = seal(dir);
    assert.equal(refused.ok, false);
    assert.match(refused.why, /violation/u);
    assert.deepEqual(verifySeal(dir).mismatches, ['MANIFEST_ABSENT']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('command: exit 0 on the examples, 1 on a violation, 2 on a refused command; --quiet prints the summary only', () => {
  const run = (...args) => spawnSync(process.execPath, [CHECKER, ...args], { encoding: 'utf8' });
  const ok = run(EXAMPLES);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).sets.example.scenarios, 2);
  assert.equal(run(EXAMPLES, '--unknown').status, 2);
  assert.equal(run(EXAMPLES, '--seal').status, 1); // examples are in neither set: nothing to seal
  assert.equal(run(EXAMPLES, '--seal', '--partial').status, 2);
  assert.equal(run(join(HERE, 'no-such-folder')).status, 2);
  const dir = mkdtempSync(join(tmpdir(), 'isr01-s4-cli-'));
  try {
    const broken = valid({ id: 's4x-broken', set: 'example', category: 'FORMATION' }); broken.stage4.gold.probes[0].needs = ['G99'];
    writeFileSync(join(dir, 'broken.json'), JSON.stringify(broken));
    const bad = run(dir);
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /^s4x-broken: probe t11\.needs: /u);
    const quiet = run(dir, '--quiet');
    assert.equal(quiet.status, 1);
    assert.deepEqual([JSON.parse(quiet.stdout).problems, /s4x-broken/u.test(quiet.stdout)], [1, false]);
    assert.equal(verifySeal(dir).ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('seed: only what the product can store - a Reading rests on SELF Memories, is not older than them, and the bounds hold', () => {
  const seedOf = (c) => c.stage4.seed;
  assert.deepEqual(problemsOf(() => {}), []);
  // A Reading resting on a Memory about someone else.
  assert.ok(problemsOf((c) => { const other = seedOf(c).memories.find((m) => m.owner === 'OTHER'); assert.ok(other); seedOf(c).readings[0].restsOn = [other.id]; })
    .some((p) => /restsOn: only SELF seeded Memories/u.test(p)));
  // A Reading older than the Memory it rests on.
  assert.ok(problemsOf((c) => { const r = seedOf(c).readings[0]; const m = seedOf(c).memories.find((x) => x.id === r.restsOn[0]); r.daysBefore = m.daysBefore + 1; })
    .some((p) => /daysBefore: a Reading is not older than a Memory it rests on/u.test(p)));
  assert.ok(problemsOf((c) => { const r = seedOf(c).readings[0]; r.restsOn = [r.restsOn[0], r.restsOn[0]]; }).some((p) => /restsOn: at most 6 seeded Memory ids, each once/u.test(p)));
  assert.ok(problemsOf((c) => { seedOf(c).memories.find((m) => m.owner === 'OTHER').who = 'ا'.repeat(41); }).some((p) => /who: at most 40 characters/u.test(p)));
  assert.ok(problemsOf((c) => { seedOf(c).memories[0].content = 'ا'.repeat(281); }).some((p) => /content: at most 280 characters/u.test(p)));
  assert.ok(problemsOf((c) => { seedOf(c).readings[0].statement = 'ا'.repeat(601); }).some((p) => /statement: at most 600 characters/u.test(p)));
});
