// ISR-01 Stage 3 (WP3.5) live-call composition: the call segments converter (isr-call-segments.mjs). Free: synthetic cases in a
// temporary folder only (a folder NAMED validation\holdout stands in for the sealed one, which is never opened).
//   node --test scripts/intel-semantic-review-01/isr-call-segments.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const convert = (args) => spawnSync(process.execPath, [join(HERE, 'isr-call-segments.mjs'), ...args], { encoding: 'utf8', timeout: 60_000 });
const words = (text, c) => text.split(' ').map((w, i) => ({ w, c: typeof c === 'function' ? c(i) : c }));
/** A synthetic ISR01_CASE_V1 call: three spoken turns (one labelled twice, one of no topic, one with no recogniser words) and a typed one. */
function syntheticCase() {
  const t = ['alpha bravo charlie delta echo', 'foxtrot golf hotel india juliet kilo', 'lima mike november oscar papa'];
  return { schema: 'ISR01_CASE_V1', id: 'syn-001', conversations: [{ id: 'C1', turns: [
    { id: 'T1', modality: 'SPOKEN_CALL', text: t[0], asr: { words: words(t[0], (i) => (i === 2 ? 0.41 : 0.96)) } },
    { id: 'T2', modality: 'SPOKEN_CALL', text: t[1], asr: { words: words(t[1], 0.93) } },
    { id: 'TX', modality: 'TEXT', text: 'typed between' },
    { id: 'T3', modality: 'SPOKEN_CALL', text: t[2] },
  ] }],
  expected: { topics: [{ ref: 'R1', name: 'SECRET NAME ONE', gist: 'SECRET GIST' }, { ref: 'R2', name: 'SECRET NAME TWO' }],
    units: [{ turn: 'T1', segments: [{ quote: 'alpha bravo', topic: 'R1' }] }, { turn: 'T2', segments: [{ quote: 'foxtrot golf', topic: null }, { quote: 'india juliet kilo', topic: 'R2' }] },
      { turn: 'T3', segments: [{ quote: 'lima mike', topic: null }] }] } };
}

test('a case becomes ISR01_CALL_SEGMENTS_V1 with NO controlled reading: the reference from the labels, the recogniser words with their own confidences', () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-call-seg-'));
  try {
    const casePath = join(dir, 'dev', 'syn-001.json'); mkdirSync(dirname(casePath), { recursive: true });
    writeFileSync(casePath, JSON.stringify(syntheticCase()));
    const out = join(dir, 'out', 'syn-001.segments.json');
    const r = convert([`--case=${casePath}`, `--out=${out}`]);
    assert.equal(r.status, 0, r.stderr);
    const s = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(s.schema, 'ISR01_CALL_SEGMENTS_V1');
    assert.equal(s.readings, 'NONE');
    assert.deepEqual(s.topics, [{ key: 'r1', label: 'R1' }, { key: 'r2', label: 'R2' }]);
    assert.equal(JSON.stringify(s).includes('SECRET'), false, 'no topic name or gist is copied');
    assert.deepEqual(s.segments.map((x) => x.id), ['T1', 'T2', 'T3']);
    for (const x of s.segments) for (const k of ['durable', 'live', 'answer']) assert.equal(k in x, false, `${x.id}.${k}`);
    assert.deepEqual(s.segments.map((x) => x.ref), ['r1', 'r2', null]);
    assert.deepEqual(s.segments[1].labels, [{ quote: 'foxtrot golf', ref: null }, { quote: 'india juliet kilo', ref: 'r2' }]);
    assert.equal('labels' in s.segments[0], false);
    // The case's own confidences, never invented; the replay's word clock (120 + 70 x characters, 80 between words).
    assert.deepEqual(s.segments[0].words.map((w) => w.c), [0.96, 0.96, 0.41, 0.96, 0.96]);
    assert.deepEqual(s.segments[0].words.slice(0, 2).map((w) => [w.startMs, w.endMs]), [[0, 470], [550, 1020]]);
    assert.equal('words' in s.segments[2], false, 'a turn without recogniser words carries none');
    // Segments follow each other on the call clock, --gap-ms apart.
    assert.equal(s.segments[1].startMs, s.segments[0].endMs + 1500);
    assert.equal(s.source.caseId, 'syn-001');
    assert.match(r.stdout, /3 segments, 2 topics, 2 with word confidences, without words: NO_RECOGNISER_WORDS 1/u);
    assert.equal(/alpha|foxtrot|lima/u.test(r.stdout + r.stderr), false, 'no case text is printed');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a holdout case is refused BEFORE it is opened unless --holdout; with --holdout it stays sealed and only counts are printed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-call-seg-'));
  try {
    const sealedDir = join(dir, 'validation', 'holdout', 'AD'); mkdirSync(sealedDir, { recursive: true });
    const casePath = join(sealedDir, 'syn-001.json');
    writeFileSync(casePath, JSON.stringify(syntheticCase()));
    // Refused without --holdout, even with an output outside the holdout; nothing is written.
    const out = join(dir, 'out', 'x.json');
    const refused = convert([`--case=${casePath}`, `--out=${out}`]);
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /NOT RUN: the case is under validation\\holdout; it is not opened without --holdout/u);
    assert.equal(existsSync(out), false);
    // Not opened at all: a sealed path that is not even JSON is refused with the same holdout reason.
    writeFileSync(join(sealedDir, 'broken.json'), 'not json');
    assert.match(convert([`--case=${join(sealedDir, 'broken.json')}`, `--out=${out}`]).stderr, /not opened without --holdout/u);
    // --holdout writes only under the holdout.
    const outside = convert([`--case=${casePath}`, `--out=${out}`, '--holdout']);
    assert.equal(outside.status, 2);
    assert.match(outside.stderr, /written only under validation\\holdout/u);
    const sealedOut = join(dir, 'validation', 'holdout', 'segments', 'x.json');
    const ok = convert([`--case=${casePath}`, `--out=${sealedOut}`, '--holdout']);
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /converted a sealed case \(counts only\): 3 segments, 2 topics/u);
    assert.equal(/syn-001|C1|alpha|holdout\\|validation/u.test(ok.stdout), false, 'no id, path or text of a sealed case is printed');
    // --holdout is only for a sealed case.
    const devPath = join(dir, 'dev.json'); writeFileSync(devPath, JSON.stringify(syntheticCase()));
    assert.match(convert([`--case=${devPath}`, `--out=${out}`, '--holdout']).stderr, /only for a case under validation\\holdout/u);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the converter refuses an output inside the repository, a bad option and a case it cannot read', () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-call-seg-'));
  try {
    const casePath = join(dir, 'c.json'); writeFileSync(casePath, JSON.stringify(syntheticCase()));
    assert.match(convert([`--case=${casePath}`, `--out=${join(HERE, 'cases', 'never.json')}`]).stderr, /outside the repository/u);
    assert.equal(existsSync(join(HERE, 'cases', 'never.json')), false);
    assert.equal(convert([`--case=${casePath}`]).status, 2);
    assert.equal(convert([`--case=${casePath}`, `--out=${join(dir, 'o.json')}`, '--unknown=1']).status, 2);
    writeFileSync(casePath, JSON.stringify({ schema: 'OTHER' }));
    assert.match(convert([`--case=${casePath}`, `--out=${join(dir, 'o.json')}`]).stderr, /not an ISR01_CASE_V1 case/u);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
