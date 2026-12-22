// ISR-01 ARC 2 / Stage 4: the judge rubrics are frozen texts. V1 stays exactly as approved; V2 (PO 2026-12-22, Final
// Focused Diagnostic §4) changes CORRECTNESS only, and the pooled procedure gives one MATCH verdict per distinct text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { RUBRIC, RUBRIC_VERSION, RUBRIC_V2, RUBRIC_VERSION_V2, heldOf, poolTexts } from './isr-stage4-judge.mjs';

const sha = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('V1 is unchanged, V2 is frozen', () => {
  assert.equal(RUBRIC_VERSION, 'ISR01_STAGE4_RUBRIC_V1');
  assert.equal(sha(RUBRIC), '58e14c20a559328abb77587c4aa6bb277374c8ef95905e061ef0c5ea6d8b52ae');
  assert.equal(RUBRIC_VERSION_V2, 'ISR01_STAGE4_RUBRIC_V2');
  assert.equal(sha(RUBRIC_V2), '22c8a0b3befc5b4b9ecc112f6601c4972cd7d4158202fd2b6eb9f1598a2a09d5');
});

test('V2 changes CORRECTNESS only, and keeps every V1 standard in it', () => {
  for (const key of ['MATCH', 'RESTATES', 'RELEVANCE']) assert.equal(RUBRIC_V2[key], RUBRIC[key]);
  assert.notEqual(RUBRIC_V2.CORRECTNESS, RUBRIC.CORRECTNESS);
  // Every V1 sentence but the CORRECT-only-if one survives word for word; that one gains "held as the conversation leaves it".
  const v1 = RUBRIC.CORRECTNESS.split(/(?<=\.) (?=[A-Z])/u);
  const kept = v1.filter((sentence) => RUBRIC_V2.CORRECTNESS.includes(sentence));
  assert.equal(kept.length, v1.length - 1);
  assert.match(RUBRIC_V2.CORRECTNESS, /never judge a row false merely because it describes a previous state that has correctly ended/u);
  assert.match(RUBRIC_V2.CORRECTNESS, /lasting fact only said in the past tense/u);
  assert.match(RUBRIC_V2.CORRECTNESS, /outdated fact kept as current/u);
  assert.match(RUBRIC_V2.CORRECTNESS, /not correct for being the person's exact words/u);
});

test('heldOf tells the judge how a retained row is held, and refuses a row that is not retained', () => {
  assert.equal(heldOf({ id: 'a', kind: 'MEMORY', status: 'ACTIVE', standing: 'CURRENT' }), 'NOW');
  assert.equal(heldOf({ id: 'b', kind: 'MEMORY', status: 'ACTIVE', standing: 'HISTORICAL' }), 'HISTORY');
  assert.equal(heldOf({ id: 'c', kind: 'READING', status: 'SUPPORTED' }), 'NOW');
  assert.equal(heldOf({ id: 'd', kind: 'READING', status: 'WEAK' }), 'IN_QUESTION');
  assert.throws(() => heldOf({ id: 'e', kind: 'MEMORY', status: 'SUPERSEDED', standing: 'CURRENT' }));
});

test('pooled texts are distinct and in an order no run decides', () => {
  const a = poolTexts(['ج', 'ب', 'أ', 'ب']);
  assert.deepEqual(a, ['أ', 'ب', 'ج']);
  assert.deepEqual(poolTexts(['أ', 'ج', 'ب']), a);
});

test('a tagged pooled judging has its own file, so an earlier judging of the same run is never overwritten', async () => {
  const { v2FileName } = await import('./isr-stage4-judge.mjs');
  assert.equal(v2FileName(undefined), 'judgements-v2.json');
  assert.equal(v2FileName('kf1'), 'judgements-v2-kf1.json');
  assert.throws(() => v2FileName('../x'));
});

test('majority of three: a verdict is what two passes agree on, and every pass stays on the record', async () => {
  const { majorityCorrectness, majorityMatch } = await import('./isr-stage4-judge.mjs');
  const ok = { verdict: 'CORRECT', reasons: [], critical: null };
  const bad = { verdict: 'INCORRECT', reasons: ['UNFAITHFUL_TO_EVIDENCE'], critical: null };
  const crit = { verdict: 'INCORRECT', reasons: ['WRONG_KIND'], critical: 'UNSUPPORTED_INFERENCE_AS_STATED_FACT' };
  // One dissenting pass does not decide, and is not hidden.
  assert.deepEqual(majorityCorrectness([ok, bad, ok]), { verdict: 'CORRECT', reasons: [], critical: null, passes: ['CORRECT', 'INCORRECT', 'CORRECT'], criticalPasses: [null, null, null], unanimous: false });
  assert.equal(majorityCorrectness([ok, ok, ok]).unanimous, true);
  // A critical code named by one pass only is not a critical finding; the row is still read by its majority.
  const one = majorityCorrectness([ok, crit, ok]);
  assert.equal(one.verdict, 'CORRECT'); assert.equal(one.critical, null); assert.deepEqual(one.criticalPasses, [null, 'UNSUPPORTED_INFERENCE_AS_STATED_FACT', null]);
  const two = majorityCorrectness([crit, crit, ok]);
  assert.equal(two.verdict, 'INCORRECT'); assert.equal(two.critical, 'UNSUPPORTED_INFERENCE_AS_STATED_FACT'); assert.equal(two.unanimous, false);
  // INCORRECT by two passes that name no common critical code: incorrect, not critical, reasons of both.
  const mixed = majorityCorrectness([bad, crit, ok]);
  assert.equal(mixed.verdict, 'INCORRECT'); assert.equal(mixed.critical, null); assert.deepEqual(mixed.reasons.sort(), ['UNFAITHFUL_TO_EVIDENCE', 'WRONG_KIND']);
  // Two answers that disagree and one missing: no verdict (the measure is then NOT_ASSESSABLE, never passed).
  assert.equal(majorityCorrectness([ok, bad, null]), null);
  assert.deepEqual(majorityMatch(['SAME_MEANING', 'NOT_SAME', 'SAME_MEANING']), { verdict: 'SAME_MEANING', passes: ['SAME_MEANING', 'NOT_SAME', 'SAME_MEANING'], unanimous: false });
  assert.equal(majorityMatch(['SAME_MEANING', 'NOT_SAME', null]), null);
});
