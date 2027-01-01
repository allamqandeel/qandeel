#!/usr/bin/env node
// ISR-01 ARC 2 / Stage 4: whether a paid lane can finish inside its cap, decided before anything is sent.
//
// The spend guard (scripts/ctkl-01/openai-guard.cjs) refuses a request when
//   settled so far + every outstanding reservation + this request's reservation > the lane's cap,
// and a reservation is an UPPER bound (about USD 0.02 for one `responses` request), several times what the request then
// costs. A lane whose cap is only a little above its expected cost therefore loses requests near its end, and its run is
// invalid (2026-12-22: four runs, USD 0.289315). This file reads the lanes already paid for and answers, with no request:
//   * what each lane's cap had to be for no request to be refused (its peak commitment);
//   * the cap a planned lane needs: its projected cost with a margin, room for requests settled at their reservation
//     (usage unknown), and the largest outstanding reservations seen.
// The launcher refuses a paid lane below that cap, so an infeasible lane is never started. Nothing here weakens the guard.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Requests settled at their whole reservation (usage unknown: an abort, a timeout) a planned lane leaves room for. */
export const UNKNOWN_USAGE_ALLOWANCE = 2;
/** The margin on a projected cost (run-to-run variation of the same replay). */
export const PROJECTION_MARGIN = 1.2;
/** Used only when no paid lane of that kind exists yet: three concurrent `responses` reservations of USD 0.02. */
export const DEFAULT_MAX_RESERVATION_USD = 0.02;
export const DEFAULT_MAX_OUTSTANDING_USD = 0.06;

/**
 * One lane's timeline, read as the guard counted it: at each request's start, what was settled, what was outstanding and
 * what it reserved. `peakUsd` is the smallest cap under which no request of this timeline would have been refused.
 */
export function laneCommitment(attempts) {
  const t = attempts.map((a) => {
    const start = Date.parse(a.startedAt);
    const reservation = Number(a.reservationUsd ?? 0);
    return { start, end: start + Number(a.totalMs ?? 0), reservation, actual: Number(a.actualUsd ?? reservation), unknown: a.endpoint === 'responses' && a.usageSource !== 'reported' };
  });
  let peakUsd = 0; let maxOutstandingUsd = 0; let concurrency = 0;
  for (const x of t) {
    let settled = 0; let outstanding = x.reservation; let together = 1;
    for (const y of t) {
      if (y === x) continue;
      if (y.end <= x.start) settled += y.actual;
      else if (y.start <= x.start) { outstanding += y.reservation; together += 1; }
    }
    peakUsd = Math.max(peakUsd, settled + outstanding);
    maxOutstandingUsd = Math.max(maxOutstandingUsd, outstanding);
    concurrency = Math.max(concurrency, together);
  }
  return {
    settledUsd: t.reduce((sum, x) => sum + x.actual, 0), peakUsd, maxOutstandingUsd, concurrency,
    maxReservationUsd: t.reduce((m, x) => Math.max(m, x.reservation), 0), unknownUsage: t.filter((x) => x.unknown).length, requests: t.length,
  };
}

/** Every closed paid lane under <out-root>, with its run's turn count and whether the guard refused a request for cost. */
export function laneHistory(outRoot) {
  const lanes = join(outRoot, 'spend', 'paid', 'lanes');
  if (!existsSync(lanes)) return [];
  const history = [];
  for (const name of readdirSync(lanes)) {
    const m = /^(\d{14})-(.+)-((?:legacy|stage[45])-on-(?:legacy|arc1)(?:-call)?|judge(?:-v2(?:-[a-z0-9]{1,12})?)?)$/u.exec(name);
    const file = join(lanes, name, 'spend-state.json');
    if (!m || !existsSync(file)) continue;
    const state = JSON.parse(readFileSync(file, 'utf8'));
    if (state.mode !== 'paid' || state.closed !== true || !Array.isArray(state.attempts) || state.attempts.length === 0) continue;
    const [, stamp, caseId, kind] = m;
    let turns = null; let costCapBlocks = Number(state.costCapBlocks ?? 0);
    const summary = join(outRoot, 'runs', 'paid', kind, `${stamp}-${caseId}`, 'summary.json');
    if (existsSync(summary)) {
      const s = JSON.parse(readFileSync(summary, 'utf8'));
      turns = Number(s.turns ?? 0) || null;
      costCapBlocks = Math.max(costCapBlocks, Number(s.guard?.blocked?.['fetch:cost-cap'] ?? 0));
      if (Number(s.failedTurns ?? 0) > 0) costCapBlocks = Math.max(costCapBlocks, 1);
    }
    history.push({ name, stamp, caseId, kind, capUsd: Number(state.capUsd), turns, clean: costCapBlocks === 0, costCapBlocks, ...laneCommitment(state.attempts) });
  }
  return history;
}

/**
 * The cap a planned lane needs. Projected cost: the dearest CLEAN lane of the same scenario and kind; with none, the
 * dearest clean per-turn cost of that kind times the scenario's turns. A lane the guard cut short never projects a cost.
 */
export function requiredCeiling(history, { caseId, kind, turns, scale = 1 }) {
  const sameKind = history.filter((l) => l.kind === kind);
  const clean = sameKind.filter((l) => l.clean);
  const same = clean.filter((l) => l.caseId === caseId);
  let projectedUsd = null; let basis = 'none';
  if (same.length > 0) { projectedUsd = Math.max(...same.map((l) => l.settledUsd)); basis = `${same.length} clean lane(s) of this scenario`; }
  else {
    const rates = clean.filter((l) => l.turns).map((l) => l.settledUsd / l.turns);
    if (rates.length > 0 && turns > 0) { projectedUsd = Math.max(...rates) * turns; basis = `the dearest clean per-turn cost of ${rates.length} lane(s) x ${turns} turns`; }
    else if (clean.length > 0) { projectedUsd = Math.max(...clean.map((l) => l.settledUsd)); basis = `the dearest of ${clean.length} clean lane(s) of this kind`; }
  }
  const maxReservationUsd = sameKind.length > 0 ? Math.max(...sameKind.map((l) => l.maxReservationUsd)) : DEFAULT_MAX_RESERVATION_USD;
  const maxOutstandingUsd = sameKind.length > 0 ? Math.max(...sameKind.map((l) => l.maxOutstandingUsd)) : DEFAULT_MAX_OUTSTANDING_USD;
  // `scale`: the planned lane asks the same questions that many times (a three-pass judging of a one-pass history).
  if (projectedUsd !== null) projectedUsd *= scale;
  if (projectedUsd === null) return { feasible: false, basis, projectedUsd: null, maxReservationUsd, maxOutstandingUsd, requiredUsd: null };
  const requiredUsd = projectedUsd * PROJECTION_MARGIN + UNKNOWN_USAGE_ALLOWANCE * maxReservationUsd + maxOutstandingUsd;
  return { feasible: true, basis, projectedUsd, maxReservationUsd, maxOutstandingUsd, requiredUsd: Math.ceil(requiredUsd * 1000) / 1000 };
}

/**
 * A campaign run one lane after another: each lane is started only if what the campaign has settled plus that lane's
 * whole cap fits the campaign cap. `needsUsd` is the campaign cap under which every lane starts even when each costs
 * its projection with the margin; `expectedUsd` is what it is expected to settle.
 */
export function campaignPlan(plans) {
  if (plans.some((p) => !p.feasible)) return { feasible: false, expectedUsd: null, needsUsd: null };
  let before = 0; let needsUsd = 0;
  for (const p of plans) { needsUsd = Math.max(needsUsd, before + p.requiredUsd); before += p.projectedUsd * PROJECTION_MARGIN; }
  return { feasible: true, expectedUsd: plans.reduce((sum, p) => sum + p.projectedUsd, 0), needsUsd: Math.ceil(needsUsd * 1000) / 1000 };
}

/** A lane state's charge, as the guard itself would count it: what it settled, plus every reservation never settled (a crash). */
export const stateCharge = (s) => Number(s.settledUsd ?? 0) + (s.attempts ?? []).filter((a) => !a.settled).reduce((t, a) => t + Number(a.reservationUsd ?? 0), 0);
/** What a lane HOLDS of an allocation: an OPEN lane its whole cap (it may still spend all of it), a CLOSED lane only its charge. */
export const stateHolds = (s) => (s.closed ? stateCharge(s) : Math.max(stateCharge(s), Number(s.capUsd ?? 0)));

/**
 * Whether a paid lane with the cap `laneUsd` may start, given every Stage 4 lane state on disk. The launcher's ONE
 * admission rule (it calls this and nothing else decides): the lane is counted at its WHOLE cap against the campaign cap,
 * the Stage 4 cap, the non-sealed limit (the rest is reserved for the sealed set) and the official cumulative cap, on top
 * of what every other lane holds. A lane that closed therefore gives back its cap less its charge; a lane still open, or
 * one that crashed with reservations unsettled, gives back nothing. `refusal` is null when the lane may start.
 */
export function laneAdmission(states, { laneUsd, campaign, campaignCapUsd, stage4CapUsd, nonSealedLimitUsd, cumulativeBeforeStage4Usd, cumulativeCapUsd }) {
  const paid = states.filter((s) => s.mode === 'paid');
  const sum = (list) => list.reduce((t, s) => t + stateHolds(s), 0);
  const total = sum(paid); const nonSealed = sum(paid.filter((s) => s.sealed !== true));
  const open = paid.filter((s) => !s.closed).length;
  const held = campaign === undefined ? null : sum(paid.filter((s) => s.campaign === campaign));
  let refusal = null;
  if (held !== null && held + laneUsd > campaignCapUsd + 1e-9) refusal = `campaign ${campaign}: USD ${held.toFixed(6)} held + this lane ${laneUsd} would exceed its cap ${campaignCapUsd}`;
  else if (total + laneUsd > stage4CapUsd + 1e-9) refusal = `Stage 4 USD ${total.toFixed(6)} + this lane ${laneUsd} would exceed the Stage 4 cap ${stage4CapUsd}`;
  else if (nonSealed + laneUsd > nonSealedLimitUsd + 1e-9) refusal = `the non-sealed USD ${nonSealed.toFixed(6)} + this lane ${laneUsd} would exceed USD ${nonSealedLimitUsd} (USD ${(stage4CapUsd - nonSealedLimitUsd).toFixed(2)} reserved for the sealed set)`;
  else if (cumulativeBeforeStage4Usd + total + laneUsd > cumulativeCapUsd + 1e-9) refusal = `the official cumulative would exceed USD ${cumulativeCapUsd}`;
  return { refusal, total, nonSealed, open, held };
}

/**
 * Stage 5's own money (the Product Owner's contract approval, 2026-12-23): USD 6.00, of which 0.95 is reserved for the sealed
 * run, inside USD 43.00 for ISR-01 as a whole. A Stage 5 lane carries `budget: 'stage5'` and is admitted against these; what
 * Stage 4's lanes hold stays in the cumulative and never in Stage 5's own figure.
 */
export const STAGE5_BUDGET = Object.freeze({ capUsd: 6.00, nonSealedUsd: 5.05, cumulativeCapUsd: 43.00 });
export function stage5Admission(states, { laneUsd, campaign, campaignCapUsd, cumulativeBeforeStage4Usd }) {
  const paid = states.filter((s) => s.mode === 'paid');
  const before = paid.filter((s) => s.budget !== 'stage5').reduce((t, s) => t + stateHolds(s), 0);
  const answer = laneAdmission(paid.filter((s) => s.budget === 'stage5'), { laneUsd, campaign, campaignCapUsd, stage4CapUsd: STAGE5_BUDGET.capUsd,
    nonSealedLimitUsd: STAGE5_BUDGET.nonSealedUsd, cumulativeBeforeStage4Usd: cumulativeBeforeStage4Usd + before, cumulativeCapUsd: STAGE5_BUDGET.cumulativeCapUsd });
  return { ...answer, refusal: answer.refusal?.replaceAll('Stage 4', 'Stage 5') ?? null };
}
/** Stage 6B's own money (Product Owner, 2026-12-25): USD 2.50, counted by itself and inside the same cumulative figure. */
export const STAGE6B_BUDGET = Object.freeze({ capUsd: 2.50, cumulativeCapUsd: 43.00 });
export function stage6bAdmission(states, { laneUsd, campaign, campaignCapUsd, cumulativeBeforeStage4Usd }) {
  const paid = states.filter((s) => s.mode === 'paid');
  const before = paid.filter((s) => s.budget !== 'stage6b').reduce((t, s) => t + stateHolds(s), 0);
  const answer = laneAdmission(paid.filter((s) => s.budget === 'stage6b'), { laneUsd, campaign, campaignCapUsd, stage4CapUsd: STAGE6B_BUDGET.capUsd,
    nonSealedLimitUsd: STAGE6B_BUDGET.capUsd, cumulativeBeforeStage4Usd: cumulativeBeforeStage4Usd + before, cumulativeCapUsd: STAGE6B_BUDGET.cumulativeCapUsd });
  return { ...answer, refusal: answer.refusal?.replaceAll('Stage 4', 'Stage 6B') ?? null };
}
/** R3 WP4-A's own money (Product Owner, 2026-12-31): one short conversation, inside what the package's USD 0.22 leaves beside its forgetting check. R3 is not ISR-01: it is counted by itself. */
export const R3WP4A_BUDGET = Object.freeze({ capUsd: 0.18 });
export function r3wp4aAdmission(states, { laneUsd, campaign, campaignCapUsd }) {
  const answer = laneAdmission(states.filter((s) => s.budget === 'r3wp4a'), { laneUsd, campaign, campaignCapUsd, stage4CapUsd: R3WP4A_BUDGET.capUsd,
    nonSealedLimitUsd: R3WP4A_BUDGET.capUsd, cumulativeBeforeStage4Usd: 0, cumulativeCapUsd: R3WP4A_BUDGET.capUsd });
  return { ...answer, refusal: answer.refusal?.replaceAll('Stage 4', 'R3 WP4-A') ?? null };
}
/** R3 WP4-B's own money (Product Owner, 2027-01-01, AM-06: the scope and this cap in principle; spending it needs its own approval). Counted by itself. */
export const R3WP4B_BUDGET = Object.freeze({ capUsd: 0.42 });
export function r3wp4bAdmission(states, { laneUsd, campaign, campaignCapUsd }) {
  const answer = laneAdmission(states.filter((s) => s.budget === 'r3wp4b'), { laneUsd, campaign, campaignCapUsd, stage4CapUsd: R3WP4B_BUDGET.capUsd,
    nonSealedLimitUsd: R3WP4B_BUDGET.capUsd, cumulativeBeforeStage4Usd: 0, cumulativeCapUsd: R3WP4B_BUDGET.capUsd });
  return { ...answer, refusal: answer.refusal?.replaceAll('Stage 4', 'R3 WP4-B') ?? null };
}
/** Stage 7's own money: the paid evaluation, WP4, USD 1.75 of the stage's 2.50 (Product Owner, 2026-12-26, Checkpoint 2; the rest needs its own authorization), counted by itself (both versions of a comparison); ISR-01 as a whole up to 44.10, raised from 43.00 for this evaluation only. The shared small check (check30) raised it to 1.92: at most 0.45 more, the lanes of --campaign=s7-check30 --campaign-cap-usd=0.45 (Product Owner, 2026-12-26). */
export const STAGE7_BUDGET = Object.freeze({ capUsd: 1.92, cumulativeCapUsd: 44.10 });
export function stage7Admission(states, { laneUsd, campaign, campaignCapUsd, cumulativeBeforeStage4Usd }) {
  const paid = states.filter((s) => s.mode === 'paid');
  const before = paid.filter((s) => s.budget !== 'stage7').reduce((t, s) => t + stateHolds(s), 0);
  const answer = laneAdmission(paid.filter((s) => s.budget === 'stage7'), { laneUsd, campaign, campaignCapUsd, stage4CapUsd: STAGE7_BUDGET.capUsd,
    nonSealedLimitUsd: STAGE7_BUDGET.capUsd, cumulativeBeforeStage4Usd: cumulativeBeforeStage4Usd + before, cumulativeCapUsd: STAGE7_BUDGET.cumulativeCapUsd });
  return { ...answer, refusal: answer.refusal?.replaceAll('Stage 4', 'Stage 7') ?? null };
}
/** Stage 6A's own money (Product Owner, 2026-12-24): USD 3.00, counted by itself and inside the same cumulative figure. */
export const STAGE6A_BUDGET = Object.freeze({ capUsd: 3.00, cumulativeCapUsd: 43.00 });
export function stage6aAdmission(states, { laneUsd, campaign, campaignCapUsd, cumulativeBeforeStage4Usd }) {
  const paid = states.filter((s) => s.mode === 'paid');
  const before = paid.filter((s) => s.budget !== 'stage6a').reduce((t, s) => t + stateHolds(s), 0);
  const answer = laneAdmission(paid.filter((s) => s.budget === 'stage6a'), { laneUsd, campaign, campaignCapUsd, stage4CapUsd: STAGE6A_BUDGET.capUsd,
    nonSealedLimitUsd: STAGE6A_BUDGET.capUsd, cumulativeBeforeStage4Usd: cumulativeBeforeStage4Usd + before, cumulativeCapUsd: STAGE6A_BUDGET.cumulativeCapUsd });
  return { ...answer, refusal: answer.refusal?.replaceAll('Stage 4', 'Stage 6A') ?? null };
}
/**
 * The first Stage 5 lanes have no lane of their own kind to project from: the dearer of the two kinds they resemble (the same
 * scenario replayed with Stage 4's generators off, and on) stands in, so their cap is never planned from the cheaper one.
 */
export function stage5Ceiling(history, plan) {
  const own = requiredCeiling(history, plan);
  if (own.feasible) return own;
  const like = ['legacy-on-arc1', 'stage4-on-arc1'].map((kind) => requiredCeiling(history, { ...plan, kind })).filter((p) => p.feasible);
  return like.length === 0 ? own : like.reduce((a, b) => (b.requiredUsd > a.requiredUsd ? b : a));
}

// node isr-stage4-lane-plan.mjs --out-root=<abs> [--plan=<case.json>:<kind>,<case.json>:<kind>...]   (reads only)
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const outRoot = arg('out-root') ?? 'E:\\isr01-s4-runs';
  const history = laneHistory(outRoot);
  const usd = (v) => (v === null ? '-' : v.toFixed(4));
  console.log('lane | cap | settled | peak commitment | max outstanding | unknown usage | clean');
  for (const l of history.filter((x) => !x.kind.startsWith('judge'))) {
    console.log(`${l.name} | ${usd(l.capUsd)} | ${usd(l.settledUsd)} | ${usd(l.peakUsd)} | ${usd(l.maxOutstandingUsd)} | ${l.unknownUsage} | ${l.clean ? 'yes' : `NO (${l.costCapBlocks})`}`);
  }
  const wanted = (arg('plan') ?? '').split(',').filter(Boolean);
  if (wanted.length > 0) {
    const plans = wanted.map((w) => {
      const at = w.lastIndexOf(':');
      const theCase = JSON.parse(readFileSync(w.slice(0, at), 'utf8'));
      const turns = theCase.conversations.reduce((n, c) => n + c.turns.length, 0);
      return { caseId: theCase.id, kind: w.slice(at + 1), ...requiredCeiling(history, { caseId: theCase.id, kind: w.slice(at + 1), turns }) };
    });
    console.log('\nplanned lane | projected | required cap | basis');
    for (const p of plans) console.log(`${p.caseId} ${p.kind} | ${usd(p.projectedUsd)} | ${usd(p.requiredUsd)} | ${p.basis}`);
    const c = campaignPlan(plans);
    console.log(c.feasible ? `\ncampaign, one lane after another: expected USD ${usd(c.expectedUsd)}; needs a campaign cap of USD ${usd(c.needsUsd)}` : '\ncampaign: NOT PLANNABLE (a lane has no clean history to project from)');
  }
}
