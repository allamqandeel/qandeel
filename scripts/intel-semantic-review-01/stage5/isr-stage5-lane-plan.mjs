// ISR-01 ARC 2 / Stage 5: what the campaign is expected to cost, from the cohort as it stands and the lanes already paid for.
// A PROJECTION ONLY: it sends nothing, writes nothing, authorizes nothing. The lanes, their approved figures and the cap are
// those of the binding record, section 8; the per-lane caps come from Stage 4's own planner (isr-stage4-lane-plan.mjs).
//
//   node scripts/intel-semantic-review-01/stage5/isr-stage5-lane-plan.mjs [--out-root=E:\isr01-s4-runs] [--lanes]
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { scenarioFiles } from '../stage4/isr-stage4-case-check.mjs';
import { DEFAULT_MAX_OUTSTANDING_USD, campaignPlan, laneHistory, requiredCeiling } from '../stage4/isr-stage4-lane-plan.mjs';
import { CASES, HISTORY_BUDGET_TOKENS, REPLY_TOKENS, readCohort } from './isr-stage5-cohort.mjs';
import { caseTurns, estimateTokens, parseArgs, readJson } from './isr-stage5-lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const HARD_CAP_USD = 6;
export const APPROVED = Object.freeze({ probes: 0.25, checkpointA: 0.34, finalCandidate: 1.9, previousOnCohort: 0.6, judging: 0.65, corrective: 0.55, sealedReserve: 0.95 });
/** The whole-lane cost of a turn (reply, learning, embeddings) of the previous configuration, and the input price of one token. */
export const USD_PER_TURN = 0.00385; export const USD_PER_INPUT_TOKEN = 1e-7;
/** The kind of lane already on disk that a Stage 5 lane resembles most: Luna with learning on, the Stage 4 generators off. */
const LIKE = 'legacy-on-arc1';

/** Conversation tokens sent over a whole case: at each turn, what was said before it, up to the budget. Billed as if never cached. */
export function historyTokens(theCase, budget = HISTORY_BUDGET_TOKENS) {
  let sent = 0;
  for (const c of theCase.conversations) { let before = 0; for (const t of c.turns) { sent += Math.min(before, budget); before += estimateTokens(t.text) + REPLY_TOKENS + 14; } }
  return sent;
}
export function project({ cohort, development, approved = APPROVED, rate = USD_PER_TURN }) {
  const turns = (cases) => cases.reduce((n, c) => n + caseTurns(c).length, 0);
  const history = (cases) => cases.reduce((n, c) => n + historyTokens(c, c.stage5?.historyBudgetTokens ?? undefined), 0) * USD_PER_INPUT_TOKEN;
  const all = [...development, ...cohort];
  const lines = [
    { lane: 'Probes', approved: approved.probes, projected: approved.probes, basis: 'as approved' },
    { lane: 'Checkpoint A (four evolution scenarios)', approved: approved.checkpointA, projected: approved.checkpointA, basis: 'as approved' },
    { lane: `Final candidate (${turns(development)} development + ${turns(cohort)} cohort turns)`, approved: approved.finalCandidate, projected: turns(all) * rate + history(all), basis: `USD ${rate} a turn, and USD ${history(all).toFixed(3)} for the longer conversation` },
    { lane: `P on the cohort (${turns(cohort)} turns)`, approved: approved.previousOnCohort, projected: turns(cohort) * rate, basis: `USD ${rate} a turn` },
    { lane: 'Judging, conversational judging, ablation', approved: approved.judging, projected: approved.judging, basis: `as approved; ${cohort.flatMap((c) => c.stage5?.compare ?? []).reduce((n, c) => n + (c.withhold ?? []).length, 0)} ablation replies` },
    { lane: 'One corrective round', approved: approved.corrective, projected: approved.corrective, basis: 'as approved' },
    { lane: 'Sealed reserve', approved: approved.sealedReserve, projected: approved.sealedReserve, basis: 'as approved; never drawn on' } ];
  const sum = (k) => lines.reduce((n, l) => n + l[k], 0);
  return { lines, approvedUsd: sum('approved'), projectedUsd: sum('projected'), hardCapUsd: HARD_CAP_USD, headroomUsd: HARD_CAP_USD - sum('projected'), fits: sum('projected') <= HARD_CAP_USD };
}
function main(argv) {
  let args; try { args = parseArgs(argv, ['out-root', 'lanes']); } catch (e) { console.error(`NOT RUN: ${e.message}`); return 2; }
  const cohort = readCohort(CASES).map((c) => c.theCase); const development = scenarioFiles([join(HERE, '..', 'stage4', 'cases-dev')]).map((f) => readJson(f.path));
  const p = project({ cohort, development }); const usd = (n) => n.toFixed(2);
  console.log('Projection only; nothing here authorizes a paid lane.\n\n| Lane | Approved USD | Projected USD | Basis |\n|---|---:|---:|---|');
  for (const l of p.lines) console.log(`| ${l.lane} | ${usd(l.approved)} | ${usd(l.projected)} | ${l.basis} |`);
  console.log(`| **Total** | **${usd(p.approvedUsd)}** | **${usd(p.projectedUsd)}** | hard cap ${usd(p.hardCapUsd)}, headroom ${usd(p.headroomUsd)} |`);
  if (args.lanes) {
    const history = laneHistory(resolve(typeof args['out-root'] === 'string' ? args['out-root'] : 'E:\\isr01-s4-runs'));
    const plans = [...development, ...cohort].map((c) => ({ id: c.id, ...requiredCeiling(history, { caseId: c.id, kind: LIKE, turns: caseTurns(c).length }) }));
    console.log('\n| S5 lane | Projected USD | Cap the lane needs |\n|---|---:|---:|'); for (const l of plans) console.log(`| ${l.id} | ${l.projectedUsd?.toFixed(4) ?? '-'} | ${l.requiredUsd?.toFixed(3) ?? '-'} |`);
    const c = campaignPlan(plans); console.log(c.feasible ? `\nOne lane after another: USD ${c.expectedUsd.toFixed(2)} expected at the dearest rates seen, campaign cap USD ${c.needsUsd.toFixed(2)}` : `\nNo clean ${LIKE} lane to project from (default outstanding USD ${DEFAULT_MAX_OUTSTANDING_USD})`);
  }
  return p.fits ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
