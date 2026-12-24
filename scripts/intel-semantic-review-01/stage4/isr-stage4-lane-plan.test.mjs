// ISR-01 ARC 2 / Stage 4: the lane plan reads a lane as the spend guard counted it, and a planned cap leaves the room the
// guard's reservations need. Free: no request, no database.
import assert from 'node:assert/strict';
import test from 'node:test';
import { campaignPlan, laneAdmission, laneCommitment, requiredCeiling, stage5Admission, stage5Ceiling, stateCharge, stateHolds, PROJECTION_MARGIN, UNKNOWN_USAGE_ALLOWANCE } from './isr-stage4-lane-plan.mjs';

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

// The launcher's paid admission (laneAdmission is the one rule it applies). PO "Final Cognitive Freedom & Knowledge
// Integrity Completion" (2026-12-22) section 12: the lane ceilings of the next measurement total more than its campaign
// cap, and that is feasible only because a CLOSED lane holds its charge, not its cap.
const LIMITS = { stage4CapUsd: 5, nonSealedLimitUsd: 4.05, cumulativeBeforeStage4Usd: 33.847028, cumulativeCapUsd: 40 };
const state = (capUsd, settledUsd, extra = {}) => ({ mode: 'paid', capUsd, settledUsd, attempts: [], closed: true, ...extra });

test('an open lane holds its whole cap; a closed lane holds its charge; a crashed lane keeps its unsettled reservations', () => {
  assert.equal(stateHolds(state(0.328, 0.05, { closed: false })), 0.328);
  assert.equal(stateHolds(state(0.328, 0.2008)), 0.2008);
  const crashed = state(0.328, 0.1, { attempts: [{ settled: true, reservationUsd: 0.02 }, { settled: false, reservationUsd: 0.02 }, { settled: false, reservationUsd: 0.02 }] });
  assert.ok(Math.abs(stateCharge(crashed) - 0.14) < 1e-12, 'in flight when it died: counted at the reservation, never forgotten');
  assert.ok(Math.abs(stateHolds(crashed) - 0.14) < 1e-12);
  assert.equal(stateHolds({ ...crashed, closed: false }), 0.328);
});

test('eight lanes whose caps total USD 1.718 run one after another under a campaign cap of USD 1.111, and not side by side', () => {
  // The planned replay lanes (cap, projected cost): isr-stage4-lane-plan.mjs on the paid history of 2026-12-22.
  const lanes = [[0.214, 0.106], [0.328, 0.2008], [0.165, 0.0654], [0.177, 0.0752], [0.206, 0.0993], [0.274, 0.1562], [0.185, 0.0815], [0.169, 0.0688]];
  assert.ok(Math.abs(lanes.reduce((t, l) => t + l[0], 0) - 1.718) < 1e-9);
  const earlier = [state(0.4, 0.2), state(0.3, 0.1, { campaign: 'another' })];          // other lanes never count against this campaign
  const ask = (states, laneUsd) => laneAdmission(states, { ...LIMITS, laneUsd, campaign: 'm2', campaignCapUsd: 1.111 });
  // One after another, each closing at its projected cost with the 20 % margin: every lane is admitted.
  let states = [...earlier];
  for (const [capUsd, projectedUsd] of lanes) {
    const a = ask(states, capUsd);
    assert.equal(a.refusal, null);
    const open = state(capUsd, 0, { campaign: 'm2', closed: false });
    assert.ok(Math.abs(ask([...states, open], 0).held - (a.held + capUsd)) < 1e-9, 'while it runs the lane holds its whole cap');
    states = [...states, state(capUsd, projectedUsd * PROJECTION_MARGIN, { campaign: 'm2' })];
  }
  assert.ok(Math.abs(ask(states, 0).held - lanes.reduce((t, l) => t + l[1] * PROJECTION_MARGIN, 0)) < 1e-9 && ask(states, 0).held < 1.111, 'what the campaign holds at its end is what its lanes were charged (USD 1.02384), not their caps');
  // Side by side (none closed): the sixth lane is refused, and nothing was sent for it.
  states = [...earlier]; const refused = [];
  for (const [capUsd] of lanes) {
    const a = ask(states, capUsd);
    if (a.refusal !== null) { refused.push(capUsd); assert.match(a.refusal, /^campaign m2: USD 1\.090000 held \+ this lane 0\.274 would exceed its cap 1\.111$/u); break; }
    states = [...states, state(capUsd, 0, { campaign: 'm2', closed: false })];
  }
  assert.deepEqual(refused, [0.274]);
});

test('a lane is refused when its whole cap would pass the Stage 4 cap, the non-sealed limit or the cumulative cap', () => {
  const spent = [state(7, 1.841777)];                                                     // closed: its cap of 7 no longer counts
  const ask = (states, laneUsd, limits = {}) => laneAdmission(states, { ...LIMITS, ...limits, laneUsd });
  const now = ask(spent, 0.328);
  assert.equal(now.refusal, null);
  assert.ok(Math.abs(now.nonSealed - 1.841777) < 1e-9 && now.open === 0 && now.held === null);
  // The sealed reserve: non-sealed lanes can never take the last USD 0.95, whatever the Stage 4 cap still allows.
  assert.equal(ask(spent, 2.208).refusal, null);
  assert.match(ask(spent, 2.209).refusal, /^the non-sealed USD 1\.841777 \+ this lane 2\.209 would exceed USD 4\.05 \(USD 0\.95 reserved for the sealed set\)$/u);
  // A sealed lane counts toward the Stage 4 cap and not toward the non-sealed limit.
  const withSealed = [...spent, state(0.95, 0.9, { sealed: true })];
  assert.ok(Math.abs(ask(withSealed, 0.1).nonSealed - 1.841777) < 1e-9 && Math.abs(ask(withSealed, 0.1).total - 2.741777) < 1e-9);
  assert.match(ask([state(5, 4.9, { sealed: true })], 0.2).refusal, /^Stage 4 USD 4\.900000 \+ this lane 0\.2 would exceed the Stage 4 cap 5$/u);
  // An open lane elsewhere is counted at its whole cap until it closes.
  assert.match(ask([...spent, state(2, 0.01, { closed: false })], 0.3).refusal, /^the non-sealed USD 3\.841777/u);
  assert.equal(ask(spent, 0.3, { cumulativeBeforeStage4Usd: 37.9 }).refusal, 'the official cumulative would exceed USD 40');
  // A simulated state is never money.
  assert.equal(ask([{ mode: 'simulated', capUsd: 100, settledUsd: 50, attempts: [], closed: false }], 0.3).total, 0);
});

test('Stage 5 lanes are counted against their own allocation, and with every earlier lane inside the cumulative cap', () => {
  const earlier = [state(5, 2.774751)];
  const five = (capUsd, settledUsd, more = {}) => state(capUsd, settledUsd, { budget: 'stage5', ...more });
  const ask = (states, laneUsd, more = {}) => stage5Admission(states, { laneUsd, cumulativeBeforeStage4Usd: 33.847028, ...more });
  assert.equal(ask(earlier, 5).refusal, null);
  assert.equal(ask(earlier, 5).total, 0, 'what Stage 4 spent is not Stage 5\'s');
  // The sealed reserve is Stage 5's own: the last USD 0.95 of 6.00 is closed to every other lane.
  assert.equal(ask([...earlier, five(3, 3)], 2.05).refusal, null);
  assert.match(ask([...earlier, five(3, 3)], 2.06).refusal, /^the non-sealed USD 3\.000000 \+ this lane 2\.06 would exceed USD 5\.05 \(USD 0\.95 reserved for the sealed set\)$/u);
  assert.match(ask([...earlier, five(5.9, 5.9, { sealed: true })], 0.2).refusal, /^Stage 5 USD 5\.900000 \+ this lane 0\.2 would exceed the Stage 5 cap 6$/u);
  assert.equal(ask([state(9, 6)], 5, { cumulativeBeforeStage4Usd: 33.847028 }).refusal, 'the official cumulative would exceed USD 43');
  assert.match(ask([...earlier, five(0.4, 0.3, { campaign: 'a' })], 0.4, { campaign: 'a', campaignCapUsd: 0.6 }).refusal, /^campaign a: USD 0\.300000 held/u);
});

test('the first Stage 5 lane is planned from the dearer kind it resembles, and from its own kind once one exists', () => {
  const lane = (kind, settledUsd) => ({ kind, caseId: 'x', clean: true, turns: 10, settledUsd, maxReservationUsd: 0.02, maxOutstandingUsd: 0.04 });
  const plan = { caseId: 'x', kind: 'stage5-on-arc1', turns: 10 };
  assert.equal(stage5Ceiling([], plan).feasible, false);
  assert.equal(stage5Ceiling([lane('legacy-on-arc1', 0.1), lane('stage4-on-arc1', 0.2)], plan).projectedUsd, 0.2);
  assert.equal(stage5Ceiling([lane('legacy-on-arc1', 0.1), lane('stage4-on-arc1', 0.2), lane('stage5-on-arc1', 0.05)], plan).projectedUsd, 0.05);
});
