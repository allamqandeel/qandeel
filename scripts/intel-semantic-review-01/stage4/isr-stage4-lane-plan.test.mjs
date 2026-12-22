// ISR-01 ARC 2 / Stage 4: the lane plan reads a lane as the spend guard counted it, and a planned cap leaves the room the
// guard's reservations need. Free: no request, no database.
import assert from 'node:assert/strict';
import test from 'node:test';
import { campaignPlan, laneCommitment, requiredCeiling, PROJECTION_MARGIN, UNKNOWN_USAGE_ALLOWANCE } from './isr-stage4-lane-plan.mjs';

const at = (second, ms, reservationUsd, actualUsd, usageSource = 'reported') => ({ endpoint: 'responses', startedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, second)).toISOString(), totalMs: ms, reservationUsd, actualUsd, usageSource });

test('the peak commitment is settled + outstanding + own reservation, as the guard counts it', () => {
  // Two requests overlap (both outstanding at second 1), then a third starts after both settled.
  const c = laneCommitment([at(0, 3000, 0.02, 0.003), at(1, 3000, 0.02, 0.004), at(10, 1000, 0.02, 0.002)]);
  assert.equal(c.concurrency, 2);
  assert.ok(Math.abs(c.maxOutstandingUsd - 0.04) < 1e-12);
  assert.ok(Math.abs(c.settledUsd - 0.009) < 1e-12);
  // The peak is the overlap (0.04), not the end (0.007 settled + 0.02): a cap of the settled cost alone would have refused.
  assert.ok(Math.abs(c.peakUsd - 0.04) < 1e-12);
  assert.ok(c.peakUsd > c.settledUsd);
});

test('a request settled at its reservation (usage unknown) is counted as such', () => {
  const c = laneCommitment([at(0, 1000, 0.02, 0.02, 'unknown'), at(5, 1000, 0.02, 0.003)]);
  assert.equal(c.unknownUsage, 1);
  assert.ok(Math.abs(c.settledUsd - 0.023) < 1e-12);
});

const lane = (caseId, kind, settledUsd, extra = {}) => ({ caseId, kind, settledUsd, turns: 20, clean: true, maxReservationUsd: 0.02, maxOutstandingUsd: 0.046, ...extra });

test('a planned cap is the projected cost with its margin, room for unknown usage, and the outstanding reservations', () => {
  const history = [lane('a', 'stage4-on-arc1', 0.07), lane('a', 'stage4-on-arc1', 0.08), lane('a', 'legacy-on-arc1', 0.5)];
  const plan = requiredCeiling(history, { caseId: 'a', kind: 'stage4-on-arc1', turns: 20 });
  assert.equal(plan.feasible, true);
  assert.equal(plan.projectedUsd, 0.08);
  const exact = 0.08 * PROJECTION_MARGIN + UNKNOWN_USAGE_ALLOWANCE * 0.02 + 0.046;
  assert.ok(plan.requiredUsd >= exact && plan.requiredUsd - exact < 0.001);
  // The caps that failed on 2026-12-22 were the projected cost plus about USD 0.01-0.03: far below what is needed.
  assert.ok(0.08 + 0.03 < plan.requiredUsd);
});

test('a lane the guard cut short never projects a cost; a new scenario is projected by turns', () => {
  const history = [lane('a', 'stage4-on-arc1', 0.02, { clean: false }), lane('b', 'stage4-on-arc1', 0.06, { turns: 20 })];
  const plan = requiredCeiling(history, { caseId: 'a', kind: 'stage4-on-arc1', turns: 30 });
  assert.ok(Math.abs(plan.projectedUsd - 0.09) < 1e-12);
  assert.equal(requiredCeiling([lane('a', 'stage4-on-arc1', 0.02, { clean: false })], { caseId: 'a', kind: 'stage4-on-arc1', turns: 30 }).feasible, false);
});

test('a campaign run one lane after another needs the earlier costs plus the last cap, not the sum of caps', () => {
  const plans = [{ feasible: true, projectedUsd: 0.08, requiredUsd: 0.182 }, { feasible: true, projectedUsd: 0.08, requiredUsd: 0.182 }];
  const c = campaignPlan(plans);
  assert.ok(Math.abs(c.expectedUsd - 0.16) < 1e-12);
  assert.ok(c.needsUsd >= 0.08 * PROJECTION_MARGIN + 0.182 && c.needsUsd < 0.182 * 2);
  assert.equal(campaignPlan([{ feasible: false }]).feasible, false);
});
