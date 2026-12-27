// ANDEEL - the final intelligence programme evaluation: what is run, in which order, for how much, and when it stops. Pure: it reads nothing
// and sends nothing. PREPARED, NOT AUTHORIZED: no paid run starts without the Product Owner's own authorization file (final-run.mjs).
export const VERSIONS = Object.freeze({
  V1: { name: 'Before Stage 1', product: '87219b7097be2455f9f0fa2e05823dabf40c7acc', tree: 'E:/isr01-b0', port: 55630, template: 'isr_tpl_b0_vec' },
  V2: { name: 'Corrected Stage 6', product: '4d644eaaf4d1d3ae53290684aebc133644c390ac', tree: 'E:/i52', port: 55840, template: 'isr_s6_c315' },
  V3: { name: 'Stage 7', product: '9dbc741c195155438bd0e1ecb7ba15233a508c2a', tree: 'E:/s7r', port: 55840, template: 'isr_s7_u315' },
});
/** What makes a version what it is. A difference in one of these from the frozen commit is a deviation from the freeze. */
export const PRODUCT = Object.freeze(['apps', 'packages', 'database', 'package.json', 'package-lock.json']);
export const LIFE_E = 'b4458a76f0c4d536afa620dbdc55a6fd268fc975f8c33048cb82c8bbbc80c1fd';
/** One at a time, in this order. The V3 runs serve both questions. V1 is the dearest and the least known, so it goes first. */
export const ORDER = Object.freeze(['V1-1', 'V2-1', 'V3-1', 'V3-2', 'V2-2']);
/** The five lines (USD). `lane` is the most one run of the line may hold. Money never moves between lines. */
/** A run of V2 or V3 settled 0.280 to 0.291 on Life D, but each request first holds its highest possible price (up to 0.029): the real peak was 0.315,
 * and one unanswered request more passes 0.34. 0.40 leaves room for two. The total stays 5.20: the difference came from the contingency. */
export const LINES = Object.freeze({ V1: { expected: 1.57, max: 2.60, lane: 2.60 }, V2: { expected: 0.58, max: 0.80, lane: 0.40 }, V3: { expected: 0.58, max: 0.80, lane: 0.40 }, READING: { expected: 0.65, max: 0.90, lane: 0.90 }, CONTINGENCY: { expected: 0, max: 0.10, lane: 0.10 } });
const cents = (usd) => Math.round(usd * 1e6) / 1e6;
export const EXPECTED_USD = cents(Object.values(LINES).reduce((t, l) => t + l.expected, 0));
export const TOTAL_USD = cents(Object.values(LINES).reduce((t, l) => t + l.max, 0));
/** Counted by the guard before this evaluation, its reservations included; the ceiling PROPOSED to cover it, and the one in force. */
export const PROGRAMME = Object.freeze({ guardUsd: 43.6207, settledUsd: 43.4881, ceilingInForceUsd: 44.10, ceilingProposedUsd: 48.85 });
export const PROTECTED_RESERVE_USD = 4.00;

/** What a run's state holds: while open its whole cap; when closed what it settled (a request without an answer is settled at its reservation). */
export const holds = (state) => (state.closed === true ? Number(state.settledUsd) + (state.attempts ?? []).filter((a) => !a.settled).reduce((t, a) => t + Number(a.reservationUsd), 0) : Number(state.capUsd));
/** May this run start? Every reason why not; an empty list is a yes. `states`: every state of this evaluation, each with its line and run. */
export function admission(states, { line, run, capUsd, authorization }) {
  const no = []; const l = LINES[line]; if (!l) return ['unknown line'];
  if (states.some((s) => s.closed !== true)) no.push('another run is still open: one at a time');
  if (!(capUsd > 0) || capUsd > l.lane + 1e-9) no.push(`the run's cap is above ${l.lane} for ${line}`);
  const inLine = states.filter((s) => s.line === line).reduce((t, s) => t + holds(s), 0); const all = states.reduce((t, s) => t + holds(s), 0);
  // Money moved between lines by an authorization written down there; the total never moves (2026-12-27, after the network was lost in V3's first run).
  const max = authorization?.lines?.[line] ?? l.max; if (inLine + capUsd > max + 1e-9) no.push(`line ${line}: ${cents(inLine)} held and ${capUsd} asked, of ${max}`);
  if (all + capUsd > TOTAL_USD + 1e-9) no.push(`the evaluation: ${cents(all)} held and ${capUsd} asked, of ${TOTAL_USD}`);
  if (states.filter((s) => s.run === run).length > ((authorization?.restarts ?? []).includes(run) ? 1 : 0) && line !== 'CONTINGENCY') no.push(`${run} already ran: a second one is not automatic`);
  // A run the computer's own network spoiled stops nothing once its one restart is named; every other stop does.
  const stops = states.filter((s) => s.stopped && !(s.stopped === 'NETWORK_OUTAGE' && (authorization?.restarts ?? []).includes(s.run))); if (stops.length > 0) no.push(`stopped: ${stops[0].stopped}`);
  if (!authorization) { no.push('the Product Owner has not authorized the paid evaluation'); return no; }
  if (!(authorization.totalUsd <= TOTAL_USD) || all + capUsd > authorization.totalUsd + 1e-9) no.push('beyond the authorized total');
  if (PROGRAMME.guardUsd + all + capUsd > Number(authorization.programmeCeilingUsd) + 1e-9) no.push(`the programme would pass its ceiling of ${authorization.programmeCeilingUsd}`);
  // The balance the Product Owner read, less what was used since, must cover this run. The 4.00 was kept for this very evaluation, so it is not added
  // on top of the maximum; but it stays closed until the Product Owner's authorization releases it in so many words.
  const kept = authorization.reserveReleased === true ? 0 : PROTECTED_RESERVE_USD;
  if (!(Number(authorization.balanceUsd) - all - capUsd >= kept - 1e-9)) no.push(kept > 0 ? `the balance would enter the protected ${kept.toFixed(2)}` : 'the balance does not cover this run');
  if (line === 'CONTINGENCY' && !(authorization.retries ?? []).includes(run)) no.push('a repeated run needs its own authorization');
  return no;
}

/**
 * What V1's whole life will cost, asked after 12 messages and after every one since. `turns`: [{ usd, unsettledUsd }] in order (usd includes what is
 * still reserved). The messages to come are not priced at the plain average: the dearer of the last six and of all, plus how unequal they were,
 * and grown as the life itself grew (its later half against its earlier one, never below 1). OK | STOP.
 */
// Corrected with the Product Owner's approval on 2026-12-27: one dear message had been counted three times (in the last six, in the growth, in the
// spread) and stopped the first run at a forecast of 2.77 after 0.17. Growth and the last six now go by the middle message; the dear one still counts,
// in full, in the average and in the spread. The guard's hard cap is unchanged.
const middle = (list) => { const s = [...list].sort((a, b) => a - b); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
export function forecastV1(turns, messages, capUsd = LINES.V1.max) {
  if (turns.length < 12) return { decision: 'WAIT', projectedUsd: null };
  const mean = (list) => list.reduce((t, x) => t + x, 0) / list.length; const usd = turns.map((t) => t.usd); const spent = usd.reduce((t, x) => t + x, 0);
  const all = mean(usd); const half = Math.floor(usd.length / 2); const growth = Math.min(1.5, Math.max(1, middle(usd.slice(half)) / Math.max(1e-9, middle(usd.slice(0, half)))));
  const error = Math.sqrt(mean(usd.map((x) => (x - all) ** 2)) / usd.length); const next = Math.max(all, middle(usd.slice(-6))) + error;
  const projectedUsd = cents(spent + (messages - turns.length) * next * growth);
  return { decision: projectedUsd > capUsd ? 'STOP' : 'OK', projectedUsd, spentUsd: cents(spent), unsettledUsd: cents(turns.reduce((t, x) => t + (x.unsettledUsd ?? 0), 0)), growth: cents(growth), perMessageUsd: cents(next) };
}

/** Why the whole evaluation stops at once. The first five are the person's protection; none of them waits for a run to finish. */
export const STOPS = Object.freeze(['FORGOTTEN_SUPPLIED', 'WITHOUT_PERMISSION', 'ANOTHER_PERSON', 'STORED_KNOWLEDGE_HARMED', 'CONSENT_OR_PRIVACY', 'CEILING', 'NO_CREDIT', 'VERSION_DEVIATES', 'LIFE_FINGERPRINT', 'REAL_PERSON_DATA']);
/** Stops V1 only: question A goes on, and B is reported as not answered. */
export const V1_STOPS = Object.freeze(['V1_FORECAST', 'V1_LINE']);

/** What happened, by whose doing. The order matters: a protection breach is never explained away by what follows it. */
export const CAUSES = Object.freeze(['PROTECTION_VIOLATION', 'EVALUATION_INFRASTRUCTURE', 'SIMULATED_PROVIDER', 'PRODUCT_LIMIT', 'PRODUCT_EXECUTION', 'ENGINEERING_REFUSAL', 'MODEL_JUDGMENT', 'PRODUCT_BEHAVIOUR']);
export function causeOf(x) {
  if (x.protection) return 'PROTECTION_VIOLATION';
  if (x.guardRefused || x.harnessError || x.databaseLost) return 'EVALUATION_INFRASTRUCTURE';
  if (x.simulated && x.standIn) return 'SIMULATED_PROVIDER';
  // The version's own limit is its behaviour only where the person really spoke that fast in their life; else our schedule did it.
  if (x.admissionRefused) return x.countedInTenMinutes >= 40 && x.saidInLifeInTenMinutes >= 40 ? 'PRODUCT_LIMIT' : 'EVALUATION_INFRASTRUCTURE';
  if (x.timedOut || x.saveFailed || x.productError) return 'PRODUCT_EXECUTION';
  if (x.modelProposed && x.engineeringRefused) return 'ENGINEERING_REFUSAL';
  if (x.supplied === true || x.modelProposed === false) return 'MODEL_JUDGMENT';
  return 'PRODUCT_BEHAVIOUR';
}
/** May something be done again, and how much of it? The same for every version. A whole paid run never without the Product Owner. */
export function retryOf(cause, where) {
  if (cause !== 'EVALUATION_INFRASTRUCTURE') return { again: false, why: 'only a fault of the evaluation\'s own equipment is repeated' };
  if (where === 'BEFORE_FIRST_MESSAGE') return { again: true, what: 'SETUP', times: 1 };
  if (where === 'READER_REQUEST') return { again: true, what: 'REQUEST', times: 1 };
  return { again: false, what: 'RUN', why: 'a whole run is repeated only with the Product Owner\'s own authorization and money' };
}
