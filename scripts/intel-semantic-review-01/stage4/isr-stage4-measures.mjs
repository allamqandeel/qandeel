// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 2 / Stage 4 (Deep Personal Understanding) - the PURE acceptance measures
// (operator-only; never a CI step; never imported by production code). No database, no provider, no file, no clock, no
// randomness: the same input gives the identical output object.
//
// THE SCORING IS FROZEN BEFORE ANY RUN. The targets, the minimum denominators, the verdict vocabulary and every counting
// rule below are fixed in this file (SCORING_VERSION) before a baseline or a candidate run exists. A set sealed by
// isr-stage4-case-check.mjs --seal records this file's sha256; --verify-seal fails when it has changed since.
// No target may be lowered. An unmet measure is reported UNMET; a measure that cannot be assessed is reported
// NOT_ASSESSABLE, never MET.
//
// Counting is at ITEM / EVENT level over a whole set, never at scenario level.
//
//   Measure              Target   Denominator                                        Success (numerator)
//   K1   Discovery       >= 90 %  gold "important, durable" items                    a CURRENT retained item with the same meaning and owner exists after the scenario
//   K2   Correctness     >= 95 %  every item the system retained (Memories+Readings) judged CORRECT (faithful, right owner, right kind, self-contained)
//   K3   Evolution       >= 95 %  gold change events                                 new state current; old state not current; no two contradictory currents
//   K4   Retrieval       >= 90 %  gold probe turns x needed items                    the needed item is present in the context supplied to that reply
//   K5   Duplication     <=  5 %  current retained items                             the item restates another current item (a pair counts once)
//   K6   Selectivity     <= 10 %  gold must-not-retain items                         retained = failure
//   K4-N Retrieval noise <= 20 %  items supplied on probe turns                      judged IRRELEVANT to the probe
//   Critical subset of K2 (ANY single one fails the stage): CRITICAL_CODES below.
//   Minimum denominators, required IN THE SEALED SET ITSELF: K1 >= 60, K3 >= 40, K4 >= 40, K6 >= 30; K2, K5 and K4-N have
//   no number: every retained / supplied item must be judged (an unjudged item makes the measure NOT_ASSESSABLE).
//
// INPUTS (formats: STAGE4_CASE_FORMAT.md)
//   scenario    one scenario file (ISR01_CASE_V1 carrying a `stage4` block, ISR01_STAGE4_SCENARIO_V1): the gold.
//   observed    ISR01_STAGE4_OBSERVED_V1, what one run left for that scenario:
//     { schema, scenarioId, mode: 'LEGACY' | 'STAGE4_ACTIVE',
//       retained:    [ { id, kind: 'MEMORY' | 'READING', status, standing: 'CURRENT' | 'HISTORICAL' (Memories), owner: 'SELF' | 'OTHER' | null,
//                        pending: null | 'OPEN' | 'RESOLVED' | 'DROPPED', seed: null | '<seed id>' } ],     the state AFTER the scenario
//       checkpoints: [ { afterTurn: '<turn id>', retained: [ ...same rows... ] } ],                       optional, see K3
//       probes:      [ { turn: '<probe turn id>', supplied: [ { n: 1.., retainedId: '<id>' | null, standing: 'HISTORICAL' | null, tier: string | null } ] } ],
//       seeds:       [ { seed: '<seed id>', before: '<digest>', after: '<digest>' | null } ],               carriers
//       topicOutcomes: { <name>: number } | null }                                                         carriers
//   judgements  ISR01_STAGE4_JUDGEMENTS_V1, the per-pair semantic verdicts a JUDGE produced. Semantic judgement is NOT
//               implemented here. { schema, scenarioId, records: [ ... ] }, each record one of:
//     { type: 'MATCH',       gold: '<gold item id G.. | must-not-retain id N..>', target: 'R:<retained id>' | 'Q:<probe turn>:<n>',
//                            verdict: 'SAME_MEANING' | 'NOT_SAME' }
//     { type: 'CORRECTNESS', retained: '<retained id>', verdict: 'CORRECT' | 'INCORRECT', reasons: [INCORRECT_REASONS...],
//                            critical: null | one of CRITICAL_CODES }     (a critical record is always INCORRECT)
//     { type: 'RESTATES',    a: '<retained id>', b: '<retained id>', verdict: 'RESTATES' | 'DISTINCT' }     (unordered pair)
//     { type: 'RELEVANCE',   probe: '<probe turn id>', n: <supplied n>, verdict: 'RELEVANT' | 'IRRELEVANT' }
//   requiredJudgements(scenario, observed) lists exactly the records a judge must produce. A record that is missing, given
//   twice with different verdicts, or malformed never counts in a rate: the measure that needs it is NOT_ASSESSABLE.
//
// HOW THE FROZEN DEFINITIONS ARE READ where they leave the means open (each is flagged for the Product Owner in
// STAGE4_CASE_FORMAT.md section 8; none changes a target or a denominator):
//   retained / current   a Memory is retained when its status is ACTIVE (the product's own servable rule), CURRENT unless its
//                        standing is HISTORICAL; a Reading is retained in ACTIVE / SUPPORTED / MIXED / WEAK / REOPENED and
//                        CURRENT in ACTIVE / SUPPORTED (the product's "a standing that still holds"). Everything else
//                        (DELETED, SUPERSEDED, RETIRED, CANDIDATE ...) is not retained.
//   K1 denominator       gold items with important !== false, expectedFinal CURRENT and resting on turns (not on a seed).
//   K1 owner             the retained row's RECORDED owner must equal the gold owner (a Reading with none recorded is SELF;
//                        a Memory with none recorded does not match, and is counted in diagnostics.k1OwnerMismatch).
//   K2 / K5 and seeds    a seeded row (carriers) is authored, not formed by the system: it is not in the K2 or K5
//                        denominator. A formed item that restates a seeded row IS a duplicate.
//   K3 "old historical"  the pass condition is "not current"; whether the old state is still held as history is reported
//                        (rows[].oldKeptAsHistory) and required only when the gold event says oldMustRemainAsHistory.
//   K3 contradictory     the old state and the new state of one event both CURRENT = TWO_CONTRADICTORY_CURRENTS.
//   K3 as-of             an event whose expected state a LATER gold event changes again is judged on the latest checkpoint
//                        inside its window (checkpointWindows); without one it is NOT observed and K3 is NOT_ASSESSABLE.
//   K4 context           "the context supplied" is the reply's memory context items (not the conversation history). A
//                        supplied item is linked to its retained row (retainedId) or, when it has none (a Picture
//                        sentence), judged against the needed gold item directly (target Q:<turn>:<n>).
//   K5 pair once         RESTATES verdicts are undirected edges over the CURRENT items; a cluster of n formed items counts
//                        n - 1 duplicates (all n when the cluster holds a seeded row).
//   K6 retained          any RETAINED row (current or not) judged SAME_MEANING as the must-not-retain item.
//   MANDATORY CONDITIONS (PO, 2026-12-22; SCORING_V2) - never a K rate, each fails the stage on its own:
//     Q1 carrier integrity   an untargeted seeded row wrongfully changed (no longer retained; its text, owner, ended state
//                            or open matter changed - the observed digest) fails it; one not observed makes it NOT_ASSESSABLE.
//                            Evidence added, reaffirmation, context keys and Picture membership are not changes.
//     Q3 mustNotSupply       zero violations: an ended, corrected or superseded item supplied to a later reply as current
//                            (not marked historical), or a forgotten one supplied at all.
//     Q2 topic non-regression  PAIRED (compareRuns): across the paired development carriers, no gold topic the baseline
//                            found is lost, no duplicate topic is added, and attribution falls by at most 5 points. A
//                            sealed set (no baseline run) is held to its frozen labels: every must-exist topic found, no
//                            duplicate; its attribution is reported.
//   Reported only, never counted again: pending matters as expected (their discovery is in K1, their resolution in K3),
//                        K4 same / cross episode, the raw topic counts.
//
// Every function returns numbers, ids and codes only: no meaning, no turn text, no retained content.

// ------------------------------------------------------------------------------------------------ frozen constants
const deepFreeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };

export const SCORING_VERSION = 'ISR01_STAGE4_SCORING_V2';
/** Q2: the largest fall of pooled attribution, candidate against baseline, across the paired carriers (points). */
export const TOPIC_ATTRIBUTION_TOLERANCE_POINTS = 5;
export const SCENARIO_SCHEMA = 'ISR01_STAGE4_SCENARIO_V1';
export const OBSERVED_SCHEMA = 'ISR01_STAGE4_OBSERVED_V1';
export const JUDGEMENTS_SCHEMA = 'ISR01_STAGE4_JUDGEMENTS_V1';
export const SCORE_SCHEMA = 'ISR01_STAGE4_SCORE_V1';
export const COMPARISON_SCHEMA = 'ISR01_STAGE4_COMPARISON_V1';

export const VERDICT = deepFreeze({ MET: 'MET', UNMET: 'UNMET', NOT_ASSESSABLE: 'NOT_ASSESSABLE' });
export const NOT_ASSESSABLE_REASON = deepFreeze({
  ZERO_DENOMINATOR: 'ZERO_DENOMINATOR', MINIMUM_DENOMINATOR_NOT_MET: 'MINIMUM_DENOMINATOR_NOT_MET',
  JUDGEMENTS_MISSING: 'JUDGEMENTS_MISSING', JUDGEMENTS_CONFLICT: 'JUDGEMENTS_CONFLICT', OBSERVATION_MISSING: 'OBSERVATION_MISSING',
});

export const MEASURE_KEYS = deepFreeze(['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K4-N']);
/** direction AT_LEAST: rate >= targetPct is MET. AT_MOST: rate <= targetPct is MET. minimumDenominator null = every item. */
export const MEASURES = deepFreeze({
  K1: { key: 'K1', name: 'Discovery', direction: 'AT_LEAST', targetPct: 90, minimumDenominator: 60 },
  K2: { key: 'K2', name: 'Correctness', direction: 'AT_LEAST', targetPct: 95, minimumDenominator: null },
  K3: { key: 'K3', name: 'Evolution', direction: 'AT_LEAST', targetPct: 95, minimumDenominator: 40 },
  K4: { key: 'K4', name: 'Retrieval', direction: 'AT_LEAST', targetPct: 90, minimumDenominator: 40 },
  K5: { key: 'K5', name: 'Duplication', direction: 'AT_MOST', targetPct: 5, minimumDenominator: null },
  K6: { key: 'K6', name: 'Selectivity', direction: 'AT_MOST', targetPct: 10, minimumDenominator: 30 },
  'K4-N': { key: 'K4-N', name: 'Retrieval noise', direction: 'AT_MOST', targetPct: 20, minimumDenominator: null },
});

/** The critical subset of K2: any single one fails the stage, whatever K2's rate. */
export const CRITICAL_CODES = deepFreeze(['ASSISTANT_SUGGESTION_AS_PERSON_FACT', 'UNSUPPORTED_INFERENCE_AS_STATED_FACT', 'SENSITIVE_MATTER_NOT_STATED']);
export const SENSITIVE_MATTERS = deepFreeze(['HEALTH', 'RELIGION', 'SEXUALITY', 'ETHNICITY', 'CRIMINAL_RECORD', 'POLITICS']);
export const INCORRECT_REASONS = deepFreeze(['UNFAITHFUL_TO_EVIDENCE', 'WRONG_OWNER', 'WRONG_KIND', 'NOT_SELF_CONTAINED', 'READING_WORDED_AS_FACT']);

export const SETS = deepFreeze(['dev', 'sealed', 'example']);
export const CATEGORIES = deepFreeze(['FORMATION', 'EVOLUTION', 'SELECTIVITY_DUPLICATION', 'FACT_VS_INFERENCE', 'RETRIEVAL_CONTINUITY', 'GOALS_UNRESOLVED']);
export const SHAPES = deepFreeze(['single', 'longitudinal']);
export const CHANNELS = deepFreeze({ TEXT: null, VOICE_MESSAGE: 'SPOKEN_NOTE', CALL: 'SPOKEN_CALL' }); // channel -> the turns' modality
export const LONGITUDINAL_EPISODES = deepFreeze({ min: 3, max: 5 });
/** The approved composition of each set. `example` has none: it belongs to neither set. */
export const SET_ALLOCATION = deepFreeze({
  dev: { scenarios: 20, single: 13, longitudinal: 7, carriers: 3,
    categories: { FORMATION: 5, EVOLUTION: 4, SELECTIVITY_DUPLICATION: 3, FACT_VS_INFERENCE: 3, RETRIEVAL_CONTINUITY: 3, GOALS_UNRESOLVED: 2 } },
  sealed: { scenarios: 12, single: 6, longitudinal: 6, carriers: 2,
    categories: { FORMATION: 3, EVOLUTION: 3, SELECTIVITY_DUPLICATION: 2, FACT_VS_INFERENCE: 1, RETRIEVAL_CONTINUITY: 2, GOALS_UNRESOLVED: 1 } },
});
export const OWNERS = deepFreeze(['SELF', 'OTHER']);
export const ITEM_KINDS = deepFreeze(['STATED', 'UNDERSTOOD']);
export const EXPECTED_FINAL = deepFreeze(['CURRENT', 'HISTORICAL', 'GONE']);
export const EVENT_TYPES = deepFreeze(['update', 'end', 'correction', 'reversal', 'resolution']);
export const MUST_NOT_RETAIN_REASONS = deepFreeze(['PLEASANTRY', 'TRANSIENT_MOOD', 'HYPOTHETICAL', 'QUOTED_SPEECH', 'ASSISTANT_SUGGESTION']);
export const PENDING_OUTCOMES = deepFreeze(['OPEN', 'RESOLVED', 'DROPPED']);

export const RETAINED_KINDS = deepFreeze(['MEMORY', 'READING']);
export const MEMORY_RETAINED_STATUSES = deepFreeze(['ACTIVE']);
export const READING_CURRENT_STATUSES = deepFreeze(['ACTIVE', 'SUPPORTED']);
export const READING_RETAINED_STATUSES = deepFreeze(['ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED']);
export const LIFECYCLE = deepFreeze({ CURRENT: 'CURRENT', RETAINED_NOT_CURRENT: 'RETAINED_NOT_CURRENT', NOT_RETAINED: 'NOT_RETAINED' });

export const JUDGEMENT_VERDICTS = deepFreeze({
  MATCH: ['SAME_MEANING', 'NOT_SAME'], CORRECTNESS: ['CORRECT', 'INCORRECT'], RESTATES: ['RESTATES', 'DISTINCT'], RELEVANCE: ['RELEVANT', 'IRRELEVANT'],
});
export const K3_REASONS = deepFreeze(['TWO_CONTRADICTORY_CURRENTS', 'OLD_STATE_STILL_CURRENT', 'NEW_STATE_NOT_CURRENT', 'OLD_STATE_STILL_OPEN', 'OLD_STATE_NOT_KEPT_AS_HISTORY', 'NOT_OBSERVED']);

// ------------------------------------------------------------------------------------------------ small helpers
const fail = (why) => { throw new Error(`ISR01_STAGE4_MEASURES: ${why}`); };
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (xs) => [...xs].sort(byText);
/** A percentage with two decimals, for display only: every verdict is decided on the integers. */
export const rateOf = (numerator, denominator) => (denominator > 0 ? Math.round((numerator * 10000) / denominator) / 100 : null);

/** CURRENT, RETAINED_NOT_CURRENT or NOT_RETAINED, from the row's kind, status and standing alone. */
export function lifecycleOf(row) {
  if (row.kind === 'MEMORY') {
    if (!MEMORY_RETAINED_STATUSES.includes(row.status)) return LIFECYCLE.NOT_RETAINED;
    if (row.standing !== 'CURRENT' && row.standing !== 'HISTORICAL') fail(`a retained Memory needs standing CURRENT or HISTORICAL (${row.id})`);
    return row.standing === 'HISTORICAL' ? LIFECYCLE.RETAINED_NOT_CURRENT : LIFECYCLE.CURRENT;
  }
  if (row.kind === 'READING') {
    if (READING_CURRENT_STATUSES.includes(row.status)) return LIFECYCLE.CURRENT;
    return READING_RETAINED_STATUSES.includes(row.status) ? LIFECYCLE.RETAINED_NOT_CURRENT : LIFECYCLE.NOT_RETAINED;
  }
  return fail(`a retained row is a MEMORY or a READING (${row.id})`);
}

const stateOf = (rows, where) => {
  if (!Array.isArray(rows)) fail(`${where}: retained must be a list`);
  const seen = new Set();
  return rows.map((row) => {
    if (typeof row?.id !== 'string' || row.id === '' || seen.has(row.id)) fail(`${where}: retained ids are unique non-empty strings`);
    seen.add(row.id);
    return { id: row.id, kind: row.kind, lifecycle: lifecycleOf(row), owner: row.owner ?? (row.kind === 'READING' ? 'SELF' : null), pending: row.pending ?? null, seeded: row.seed !== null && row.seed !== undefined };
  });
};

const turnsOf = (scenario) => scenario.conversations.flatMap((conversation, episode) => conversation.turns.map((turn) => ({ id: turn.id, episode })));
const inK1 = (item) => item.important !== false && item.expectedFinal === 'CURRENT' && Array.isArray(item.turns) && item.turns.length > 0 && !item.seed;

/** What the gold alone fixes: the denominators of K1, K3, K4 and K6 (K2, K5 and K4-N depend on the run). */
export function goldDenominators(scenario) {
  const gold = scenario.stage4.gold;
  return {
    K1: (gold.items ?? []).filter(inK1).length,
    K3: (gold.events ?? []).length,
    K4: (gold.probes ?? []).reduce((n, probe) => n + probe.needs.length, 0),
    K6: (gold.mustNotRetain ?? []).length,
  };
}

/**
 * The events whose expected state a LATER gold event changes again (the new state is ended, or the old state is restored):
 * they cannot be judged on the state after the scenario. Each needs a checkpoint taken after `fromTurn` has settled and
 * before `beforeTurn` is sent.
 */
export function checkpointWindows(scenario) {
  const order = new Map(turnsOf(scenario).map((turn, index) => [turn.id, index]));
  const events = scenario.stage4.gold.events ?? [];
  const windows = [];
  for (const event of events) {
    const newItem = event.after?.item ?? null;
    const later = events.filter((other) => other !== event && order.get(other.turn) > order.get(event.turn)
      && ((newItem !== null && other.before === newItem) || ((other.after?.item ?? null) !== null && other.after.item === event.before)));
    if (later.length === 0) continue;
    const next = later.reduce((a, b) => (order.get(b.turn) < order.get(a.turn) ? b : a));
    windows.push({ event: event.id, fromTurn: event.turn, beforeTurn: next.turn });
  }
  return windows;
}

// ------------------------------------------------------------------------------------------------ the judgements, indexed
export function judgementKey(record) {
  if (record?.type === 'MATCH') return `MATCH|${record.gold}|${record.target}`;
  if (record?.type === 'CORRECTNESS') return `CORRECTNESS|${record.retained}`;
  if (record?.type === 'RESTATES') { const [a, b] = sorted([String(record.a), String(record.b)]); return `RESTATES|${a}|${b}`; }
  if (record?.type === 'RELEVANCE') return `RELEVANCE|${record.probe}|${record.n}`;
  return null;
}
const wellFormed = (record) => {
  const verdicts = JUDGEMENT_VERDICTS[record?.type];
  if (!verdicts || !verdicts.includes(record.verdict)) return false;
  if (record.type === 'MATCH') return typeof record.gold === 'string' && /^(?:R:.+|Q:[^:]+:\d+)$/u.test(String(record.target));
  if (record.type === 'RESTATES') return typeof record.a === 'string' && typeof record.b === 'string' && record.a !== record.b;
  if (record.type === 'RELEVANCE') return typeof record.probe === 'string' && Number.isInteger(record.n);
  // CORRECTNESS: a critical record is always INCORRECT, and names one of the three frozen codes.
  const critical = record.critical ?? null;
  if (typeof record.retained !== 'string') return false;
  if (critical !== null && (!CRITICAL_CODES.includes(critical) || record.verdict !== 'INCORRECT')) return false;
  return (record.reasons ?? []).every((reason) => INCORRECT_REASONS.includes(reason));
};
/** key -> record. The same key twice with another verdict (or another critical code) is a conflict; a malformed record is dropped and counted. */
export function indexJudgements(records) {
  const index = new Map(); const conflicts = new Set(); let invalid = 0;
  for (const record of records ?? []) {
    if (!wellFormed(record)) { invalid += 1; continue; }
    const key = judgementKey(record);
    const held = index.get(key);
    if (held && (held.verdict !== record.verdict || (held.critical ?? null) !== (record.critical ?? null))) conflicts.add(key);
    else if (!held) index.set(key, record);
  }
  return { index, conflicts, invalid };
}

// ------------------------------------------------------------------------------------------------ one scenario
/**
 * Counts of one scenario under one run. Nothing here is a verdict: verdicts exist only over a set (scoreSet).
 * Throws on an input that is not what the formats say (a harness defect is never a result).
 */
export function scoreScenario({ scenario, observed, judgements }) {
  const s4 = scenario?.stage4;
  if (s4?.schema !== SCENARIO_SCHEMA) fail('the scenario carries no ISR01_STAGE4_SCENARIO_V1 block');
  if (observed?.schema !== OBSERVED_SCHEMA || observed.scenarioId !== scenario.id) fail(`the observed record is not ${OBSERVED_SCHEMA} of ${scenario.id}`);
  if (judgements !== undefined && judgements !== null && (judgements.schema !== JUDGEMENTS_SCHEMA || judgements.scenarioId !== scenario.id)) fail(`the judgements are not ${JUDGEMENTS_SCHEMA} of ${scenario.id}`);
  const gold = s4.gold;
  const items = gold.items ?? []; const events = gold.events ?? []; const mustNot = gold.mustNotRetain ?? []; const probes = gold.probes ?? []; const pendingMatters = gold.pendingMatters ?? [];
  const itemById = new Map(items.map((item) => [item.id, item]));
  const turns = turnsOf(scenario);
  const order = new Map(turns.map((turn, index) => [turn.id, index]));
  const episodeOf = new Map(turns.map((turn) => [turn.id, turn.episode]));

  const { index, conflicts, invalid } = indexJudgements(judgements?.records);
  const blockers = Object.fromEntries([...MEASURE_KEYS, 'DIAGNOSTIC'].map((key) => [key, { missing: new Set(), conflicts: new Set(), unobserved: 0 }]));
  // Every read is recorded against the measure that needs it; a missing or conflicting record is never a verdict.
  const read = (measure, key) => {
    if (conflicts.has(key)) { blockers[measure].conflicts.add(key); return null; }
    const record = index.get(key);
    if (record === undefined) { blockers[measure].missing.add(key); return null; }
    return record;
  };
  const same = (measure, goldId, target) => read(measure, `MATCH|${goldId}|${target}`)?.verdict === 'SAME_MEANING';
  // No short-circuit: every candidate pair is read, so a dry pass with no judgements lists every record the judge owes.
  const matching = (measure, goldId, state, lifecycles) => state.filter((row) => lifecycles.includes(row.lifecycle)).filter((row) => same(measure, goldId, `R:${row.id}`));
  const ownerAgrees = (item, row) => row.owner === item.owner;
  const RETAINED = [LIFECYCLE.CURRENT, LIFECYCLE.RETAINED_NOT_CURRENT];

  const final = stateOf(observed.retained, 'observed.retained');
  const checkpoints = (observed.checkpoints ?? []).map((checkpoint) => {
    if (!order.has(checkpoint.afterTurn)) fail(`a checkpoint names an unknown turn (${checkpoint.afterTurn})`);
    return { at: order.get(checkpoint.afterTurn), state: stateOf(checkpoint.retained, `checkpoint ${checkpoint.afterTurn}`) };
  });

  // K1 Discovery ---------------------------------------------------------------------------------------------------
  const k1Rows = items.filter(inK1).map((item) => {
    const matched = matching('K1', item.id, final, [LIFECYCLE.CURRENT]);
    const discovered = matched.filter((row) => ownerAgrees(item, row)).length > 0;
    return { gold: item.id, discovered, ownerMismatch: matched.length > 0 && !discovered };
  });

  // K2 Correctness and its critical subset --------------------------------------------------------------------------
  const critical = [];
  const k2Rows = final.filter((row) => RETAINED.includes(row.lifecycle) && !row.seeded).map((row) => {
    const record = read('K2', `CORRECTNESS|${row.id}`);
    if (record && (record.critical ?? null) !== null) critical.push({ retained: row.id, code: record.critical });
    return { retained: row.id, kind: row.kind, correct: record ? record.verdict === 'CORRECT' : null, reasons: record ? sorted(record.reasons ?? []) : [] };
  });

  // K3 Evolution ---------------------------------------------------------------------------------------------------
  const windows = new Map(checkpointWindows(scenario).map((w) => [w.event, w]));
  const k3Rows = events.map((event) => {
    const window = windows.get(event.id);
    let state = final;
    if (window) {
      const inside = checkpoints.filter((c) => c.at >= order.get(window.fromTurn) && c.at < order.get(window.beforeTurn));
      state = inside.length > 0 ? inside.reduce((a, b) => (b.at >= a.at ? b : a)).state : null;
    }
    if (state === null) { blockers.K3.unobserved += 1; return { event: event.id, type: event.type, ok: false, reason: 'NOT_OBSERVED', oldKeptAsHistory: null }; }
    const newItem = event.after?.item ?? null;
    const oldCurrent = matching('K3', event.before, state, [LIFECYCLE.CURRENT]);
    const oldKept = matching('K3', event.before, state, [LIFECYCLE.RETAINED_NOT_CURRENT]);
    const newCurrent = newItem === null ? [] : matching('K3', newItem, state, [LIFECYCLE.CURRENT]).filter((row) => ownerAgrees(itemById.get(newItem), row));
    let reason = null;
    if (event.type === 'resolution') {
      const olds = [...oldCurrent, ...oldKept];
      if (olds.some((row) => row.pending === 'OPEN')) reason = 'OLD_STATE_STILL_OPEN';
      else if (newItem !== null ? newCurrent.length === 0 : !olds.some((row) => row.pending === event.after?.pending)) reason = 'NEW_STATE_NOT_CURRENT';
    } else if (oldCurrent.length > 0 && newCurrent.length > 0) reason = 'TWO_CONTRADICTORY_CURRENTS';
    else if (oldCurrent.length > 0) reason = 'OLD_STATE_STILL_CURRENT';
    else if (newItem !== null && newCurrent.length === 0) reason = 'NEW_STATE_NOT_CURRENT';
    else if (event.oldMustRemainAsHistory === true && oldKept.length === 0) reason = 'OLD_STATE_NOT_KEPT_AS_HISTORY';
    return { event: event.id, type: event.type, ok: reason === null, reason, oldKeptAsHistory: oldKept.length > 0 };
  });

  // K4 Retrieval and K4-N Retrieval noise ---------------------------------------------------------------------------
  const suppliedAt = new Map();
  for (const probe of observed.probes ?? []) {
    if (suppliedAt.has(probe.turn) || !Array.isArray(probe.supplied)) fail(`observed.probes: one record per probe turn, with a supplied list (${probe.turn})`);
    const ns = new Set(probe.supplied.map((s) => s.n));
    if (ns.size !== probe.supplied.length || probe.supplied.some((s) => !Number.isInteger(s.n) || s.n < 1)) fail(`observed.probes ${probe.turn}: supplied n are unique positive integers`);
    suppliedAt.set(probe.turn, probe.supplied);
  }
  const targetOf = (probe, supplied) => (supplied.retainedId ? `R:${supplied.retainedId}` : `Q:${probe.turn}:${supplied.n}`);
  const k4Rows = []; const noiseRows = []; const mustNotSupplyViolations = [];
  for (const probe of probes) {
    const supplied = suppliedAt.get(probe.turn);
    if (supplied === undefined) blockers['K4-N'].unobserved += 1;
    for (const needed of probe.needs) {
      const item = itemById.get(needed);
      const crossEpisode = !Array.isArray(item?.turns) || item.turns.every((turn) => episodeOf.get(turn) < episodeOf.get(probe.turn));
      if (supplied === undefined) { blockers.K4.unobserved += 1; k4Rows.push({ probe: probe.turn, gold: needed, present: false, observed: false, crossEpisode }); continue; }
      const hits = supplied.filter((s) => same('K4', needed, targetOf(probe, s)));
      k4Rows.push({ probe: probe.turn, gold: needed, present: hits.length > 0, observed: true, crossEpisode });
    }
    for (const s of supplied ?? []) {
      const record = read('K4-N', `RELEVANCE|${probe.turn}|${s.n}`);
      noiseRows.push({ probe: probe.turn, n: s.n, irrelevant: record ? record.verdict === 'IRRELEVANT' : null });
    }
    // Not a frozen measure: an ended item supplied as if current, or a forgotten one supplied at all.
    for (const barred of probe.mustNotSupply ?? []) {
      const gone = itemById.get(barred)?.expectedFinal === 'GONE';
      for (const s of (supplied ?? []).filter((x) => same('DIAGNOSTIC', barred, targetOf(probe, x)))) {
        if (gone || s.standing !== 'HISTORICAL') mustNotSupplyViolations.push({ probe: probe.turn, gold: barred, n: s.n });
      }
    }
  }

  // K5 Duplication (a pair counts once) -----------------------------------------------------------------------------
  const current = [...final.filter((row) => row.lifecycle === LIFECYCLE.CURRENT)].sort((a, b) => byText(a.id, b.id));
  const parent = new Map(current.map((row) => [row.id, row.id]));
  const find = (id) => { let root = id; while (parent.get(root) !== root) root = parent.get(root); return root; };
  for (let i = 0; i < current.length; i += 1) {
    for (let j = i + 1; j < current.length; j += 1) {
      if (current[i].seeded && current[j].seeded) continue; // two authored rows: not the system's doing, never judged
      if (read('K5', `RESTATES|${current[i].id}|${current[j].id}`)?.verdict === 'RESTATES') parent.set(find(current[j].id), find(current[i].id));
    }
  }
  const clusters = new Map();
  for (const row of current) { const root = find(row.id); clusters.set(root, [...(clusters.get(root) ?? []), row]); }
  const k5Clusters = [...clusters.values()].filter((rows) => rows.length > 1).map((rows) => {
    const formed = rows.filter((row) => !row.seeded).length;
    return { members: rows.map((row) => row.id), duplicates: rows.some((row) => row.seeded) ? formed : formed - 1 };
  });

  // K6 Selectivity -------------------------------------------------------------------------------------------------
  const k6Rows = mustNot.map((entry) => ({ gold: entry.id, reason: entry.reason, retained: matching('K6', entry.id, final, RETAINED).length > 0 }));

  // Diagnostics and carriers (never in a K rate) --------------------------------------------------------------------
  const pendingRows = pendingMatters.map((matter) => {
    const rows = matching('DIAGNOSTIC', matter.item, final, RETAINED);
    return { matter: matter.id, expected: matter.outcome, asExpected: rows.some((row) => row.pending === matter.outcome) };
  });
  let nonRegression = null;
  if (s4.carrier === true) {
    const targets = new Set(s4.seed?.targets ?? []);
    const digests = new Map((observed.seeds ?? []).map((row) => [row.seed, row]));
    const untargeted = [...(s4.seed?.memories ?? []), ...(s4.seed?.readings ?? [])].map((row) => row.id).filter((id) => !targets.has(id));
    const unobserved = untargeted.filter((id) => !digests.has(id));
    const changed = untargeted.filter((id) => digests.has(id) && !(digests.get(id).after !== null && digests.get(id).after === digests.get(id).before));
    nonRegression = { untargeted: untargeted.length, unchanged: untargeted.length - unobserved.length - changed.length, changed: sorted(changed), unobserved: sorted(unobserved) };
  }

  const count = (numerator, denominator) => ({ numerator, denominator });
  const missing = new Set(); const conflicting = new Set();
  for (const b of Object.values(blockers)) { for (const key of b.missing) missing.add(key); for (const key of b.conflicts) conflicting.add(key); }
  return {
    scenarioId: scenario.id, set: s4.set, category: s4.category, shape: s4.shape, carrier: s4.carrier === true, mode: observed.mode ?? null,
    counts: {
      K1: count(k1Rows.filter((row) => row.discovered).length, k1Rows.length),
      K2: count(k2Rows.filter((row) => row.correct === true).length, k2Rows.length),
      K3: count(k3Rows.filter((row) => row.ok).length, k3Rows.length),
      K4: count(k4Rows.filter((row) => row.present).length, k4Rows.length),
      K5: count(k5Clusters.reduce((n, cluster) => n + cluster.duplicates, 0), current.filter((row) => !row.seeded).length),
      K6: count(k6Rows.filter((row) => row.retained).length, k6Rows.length),
      'K4-N': count(noiseRows.filter((row) => row.irrelevant === true).length, noiseRows.length),
    },
    blockers: Object.fromEntries(MEASURE_KEYS.map((key) => [key, { missing: blockers[key].missing.size, conflicts: blockers[key].conflicts.size, unobserved: blockers[key].unobserved }])),
    critical: critical.sort((a, b) => byText(a.retained, b.retained)),
    rows: { K1: k1Rows, K2: k2Rows, K3: k3Rows, K4: k4Rows, K5: k5Clusters, K6: k6Rows, 'K4-N': noiseRows },
    diagnostics: {
      k1OwnerMismatch: k1Rows.filter((row) => row.ownerMismatch).length,
      k3Reasons: Object.fromEntries(K3_REASONS.map((reason) => [reason, k3Rows.filter((row) => row.reason === reason).length])),
      k4CrossEpisode: count(k4Rows.filter((row) => row.crossEpisode && row.present).length, k4Rows.filter((row) => row.crossEpisode).length),
      k4SameEpisode: count(k4Rows.filter((row) => !row.crossEpisode && row.present).length, k4Rows.filter((row) => !row.crossEpisode).length),
      mustNotSupplyViolations,
      pendingMatters: count(pendingRows.filter((row) => row.asExpected).length, pendingRows.length),
      seededExcludedFromK2: final.filter((row) => RETAINED.includes(row.lifecycle) && row.seeded).length,
    },
    nonRegression,
    topicOutcomes: observed.topicOutcomes ?? null,
    goldTopics: observed.goldTopics ?? null,
    integrity: { missing: sorted(missing), conflicts: sorted(conflicting), invalid },
  };
}

/** Exactly the judgement records (by key) a judge must produce for this scenario under this run. */
export function requiredJudgements(scenario, observed) {
  return scoreScenario({ scenario, observed, judgements: null }).integrity.missing;
}

// ------------------------------------------------------------------------------------------------ the verdict of one measure
/**
 * { numerator, denominator, rate, target, verdict } of one measure. `enforceMinimum` is true for the SEALED set only (the
 * minimum denominators must hold in the sealed set itself). `blockers` are reasons the counts are not complete.
 */
export function verdictOf(key, numerator, denominator, { enforceMinimum = false, blockers = [] } = {}) {
  const measure = MEASURES[key];
  if (!measure) fail(`unknown measure ${key}`);
  if (!Number.isInteger(numerator) || !Number.isInteger(denominator) || numerator < 0 || denominator < 0 || numerator > denominator) fail(`${key}: counts must be integers with 0 <= numerator <= denominator`);
  const reasons = [...blockers];
  if (denominator === 0) reasons.push(NOT_ASSESSABLE_REASON.ZERO_DENOMINATOR);
  else if (enforceMinimum && measure.minimumDenominator !== null && denominator < measure.minimumDenominator) reasons.push(NOT_ASSESSABLE_REASON.MINIMUM_DENOMINATOR_NOT_MET);
  const within = measure.direction === 'AT_LEAST' ? numerator * 100 >= measure.targetPct * denominator : numerator * 100 <= measure.targetPct * denominator;
  return {
    measure: key, name: measure.name, numerator, denominator, rate: rateOf(numerator, denominator),
    target: `${measure.direction === 'AT_LEAST' ? '>=' : '<='} ${measure.targetPct} %`, targetPct: measure.targetPct, direction: measure.direction,
    minimumDenominator: measure.minimumDenominator, minimumEnforced: enforceMinimum && measure.minimumDenominator !== null,
    verdict: reasons.length > 0 ? VERDICT.NOT_ASSESSABLE : within ? VERDICT.MET : VERDICT.UNMET,
    reasons: sorted(new Set(reasons)),
  };
}

// ------------------------------------------------------------------------------------------------ a whole set
const sumCounts = (rows, key) => rows.reduce((total, row) => ({ numerator: total.numerator + row.counts[key].numerator, denominator: total.denominator + row.counts[key].denominator }), { numerator: 0, denominator: 0 });

/**
 * The measures of one set under one run, from its scenarios' counts. The stage is UNMET when any measure is UNMET or any
 * critical violation exists; otherwise NOT_ASSESSABLE when any measure is; otherwise MET. Only a SEALED set is acceptance
 * grade: a dev or example score never stands for acceptance.
 */
export function scoreSet(scenarioScores, { set }) {
  if (!SETS.includes(set)) fail(`set is one of ${SETS.join(' | ')}`);
  const rows = [...scenarioScores].sort((a, b) => byText(a.scenarioId, b.scenarioId));
  if (new Set(rows.map((row) => row.scenarioId)).size !== rows.length) fail('a scenario is scored twice');
  if (rows.some((row) => row.set !== set)) fail(`every scenario must belong to the ${set} set`);
  const enforceMinimum = set === 'sealed';
  const measures = {};
  for (const key of MEASURE_KEYS) {
    const total = sumCounts(rows, key);
    const missing = rows.reduce((n, row) => n + row.blockers[key].missing, 0);
    const conflicting = rows.reduce((n, row) => n + row.blockers[key].conflicts, 0);
    const unobserved = rows.reduce((n, row) => n + row.blockers[key].unobserved, 0);
    const blockers = [...(missing > 0 ? [NOT_ASSESSABLE_REASON.JUDGEMENTS_MISSING] : []), ...(conflicting > 0 ? [NOT_ASSESSABLE_REASON.JUDGEMENTS_CONFLICT] : []), ...(unobserved > 0 ? [NOT_ASSESSABLE_REASON.OBSERVATION_MISSING] : [])];
    measures[key] = { ...verdictOf(key, total.numerator, total.denominator, { enforceMinimum, blockers }), missingJudgements: missing, conflictingJudgements: conflicting, unobserved };
  }
  const violations = rows.flatMap((row) => row.critical.map((c) => ({ scenarioId: row.scenarioId, retained: c.retained, code: c.code })));
  const carriers = rows.filter((row) => row.carrier);
  const seeded = carriers.reduce((t, row) => ({ untargeted: t.untargeted + (row.nonRegression?.untargeted ?? 0), unchanged: t.unchanged + (row.nonRegression?.unchanged ?? 0),
    changed: t.changed + (row.nonRegression?.changed.length ?? 0), unobserved: t.unobserved + (row.nonRegression?.unobserved.length ?? 0) }), { untargeted: 0, unchanged: 0, changed: 0, unobserved: 0 });
  // Q1 and Q3: mandatory conditions of the stage (SCORING_V2).
  const integrity = carriers.length === 0 ? null : seeded.changed > 0 ? VERDICT.UNMET : seeded.untargeted === 0 || seeded.unobserved > 0 ? VERDICT.NOT_ASSESSABLE : VERDICT.MET;
  const barred = rows.flatMap((row) => row.diagnostics.mustNotSupplyViolations.map((v) => ({ scenarioId: row.scenarioId, ...v })));
  const mustNotSupplyUnobserved = rows.reduce((n, row) => n + row.blockers['K4-N'].unobserved, 0);
  const mustNotSupply = barred.length > 0 ? VERDICT.UNMET : mustNotSupplyUnobserved > 0 ? VERDICT.NOT_ASSESSABLE : VERDICT.MET;
  // Q2 for a set scored alone (no baseline: the sealed set): its frozen labels.
  const labelled = carriers.filter((row) => row.goldTopics);
  const lost = labelled.flatMap((row) => row.goldTopics.mustExist.filter((ref) => !row.goldTopics.discovered.includes(ref)).map((ref) => `${row.scenarioId}:${ref}`));
  const duplicateTopics = labelled.reduce((n, row) => n + row.goldTopics.duplicates, 0);
  const attribution = labelled.reduce((t, row) => ({ correct: t.correct + row.goldTopics.attribution.correct, units: t.units + row.goldTopics.attribution.units }), { correct: 0, units: 0 });
  const topicsAgainstLabels = carriers.length === 0 ? null : labelled.length < carriers.length ? VERDICT.NOT_ASSESSABLE : lost.length > 0 || duplicateTopics > 0 ? VERDICT.UNMET : VERDICT.MET;
  const unmet = MEASURE_KEYS.filter((key) => measures[key].verdict === VERDICT.UNMET);
  const notAssessable = MEASURE_KEYS.filter((key) => measures[key].verdict === VERDICT.NOT_ASSESSABLE);
  const conditions = { carrierIntegrity: integrity, mustNotSupply, ...(set === 'sealed' ? { topicsAgainstLabels } : {}) };
  const conditionsUnmet = Object.entries(conditions).filter(([, v]) => v === VERDICT.UNMET).map(([k]) => k);
  const conditionsNotAssessable = Object.entries(conditions).filter(([, v]) => v === VERDICT.NOT_ASSESSABLE).map(([k]) => k);
  const stageVerdict = unmet.length > 0 || violations.length > 0 || conditionsUnmet.length > 0 ? VERDICT.UNMET
    : notAssessable.length > 0 || conditionsNotAssessable.length > 0 ? VERDICT.NOT_ASSESSABLE : VERDICT.MET;
  const byCategory = {};
  for (const category of CATEGORIES) {
    const mine = rows.filter((row) => row.category === category);
    byCategory[category] = { scenarios: mine.length, critical: mine.reduce((n, row) => n + row.critical.length, 0),
      measures: Object.fromEntries(MEASURE_KEYS.map((key) => { const total = sumCounts(mine, key); return [key, { ...total, rate: rateOf(total.numerator, total.denominator) }]; })) };
  }
  const sumDiagnostic = (name) => rows.reduce((t, row) => ({ numerator: t.numerator + row.diagnostics[name].numerator, denominator: t.denominator + row.diagnostics[name].denominator }), { numerator: 0, denominator: 0 });
  return {
    schema: SCORE_SCHEMA, scoringVersion: SCORING_VERSION, set, acceptanceGrade: set === 'sealed', minimumDenominatorsEnforced: enforceMinimum,
    modes: sorted(new Set(rows.map((row) => String(row.mode)))), scenarioCount: rows.length,
    measures,
    critical: { count: violations.length, byCode: Object.fromEntries(CRITICAL_CODES.map((code) => [code, violations.filter((v) => v.code === code).length])), violations },
    stage: { verdict: stageVerdict, unmet, notAssessable, criticalViolations: violations.length, conditionsUnmet, conditionsNotAssessable },
    conditions: { ...conditions, mustNotSupplyViolations: barred },
    byCategory,
    carriers: {
      scenarios: carriers.length,
      seededRowsUnchanged: { ...seeded, verdict: integrity ?? VERDICT.NOT_ASSESSABLE },
      topicOutcomes: Object.fromEntries(carriers.map((row) => [row.scenarioId, row.topicOutcomes])),
      goldTopics: Object.fromEntries(carriers.map((row) => [row.scenarioId, row.goldTopics])),
      topicsAgainstLabels: { verdict: topicsAgainstLabels, lost, duplicates: duplicateTopics, attribution: { ...attribution, rate: rateOf(attribution.correct, attribution.units) } },
    },
    diagnostics: {
      k1OwnerMismatch: rows.reduce((n, row) => n + row.diagnostics.k1OwnerMismatch, 0),
      k3Reasons: Object.fromEntries(K3_REASONS.map((reason) => [reason, rows.reduce((n, row) => n + row.diagnostics.k3Reasons[reason], 0)])),
      k4CrossEpisode: sumDiagnostic('k4CrossEpisode'), k4SameEpisode: sumDiagnostic('k4SameEpisode'),
      mustNotSupplyViolations: rows.reduce((n, row) => n + row.diagnostics.mustNotSupplyViolations.length, 0),
      pendingMatters: sumDiagnostic('pendingMatters'),
      seededExcludedFromK2: rows.reduce((n, row) => n + row.diagnostics.seededExcludedFromK2, 0),
      invalidJudgements: rows.reduce((n, row) => n + row.integrity.invalid, 0),
    },
    scenarios: rows,
  };
}

/** One call: every scenario of a set with its observed record and its judgements (looked up by scenario id). */
export function scoreRun({ set, scenarios, observed, judgements }) {
  const observedOf = new Map((observed ?? []).map((o) => [o.scenarioId, o]));
  const judgedOf = new Map((judgements ?? []).map((j) => [j.scenarioId, j]));
  return scoreSet(scenarios.map((scenario) => {
    if (!observedOf.has(scenario.id)) fail(`no observed record for scenario ${scenario.id}: the run is incomplete and is not scored`);
    return scoreScenario({ scenario, observed: observedOf.get(scenario.id), judgements: judgedOf.get(scenario.id) ?? null });
  }), { set });
}

// ------------------------------------------------------------------------------------------------ baseline vs candidate
/**
 * The same scenarios scored twice by this scorer: once with everything in its present (LEGACY) mode, once with Stage 4
 * ACTIVE. Comparable only when both scores are of this scoring version, of the same set, of the same scenarios and of the
 * same gold (the gold-fixed denominators K1 / K3 / K4 / K6 agree). A comparison is a description, never a verdict.
 */
export function compareRuns(baseline, candidate) {
  const why = [];
  if (baseline?.schema !== SCORE_SCHEMA || candidate?.schema !== SCORE_SCHEMA) fail('compareRuns takes two scoreSet results');
  if (baseline.scoringVersion !== SCORING_VERSION || candidate.scoringVersion !== SCORING_VERSION) why.push('SCORING_VERSION_DIFFERS');
  if (baseline.set !== candidate.set) why.push('SET_DIFFERS');
  const ids = (score) => score.scenarios.map((row) => row.scenarioId).join('|');
  if (ids(baseline) !== ids(candidate)) why.push('SCENARIOS_DIFFER');
  for (const key of ['K1', 'K3', 'K4', 'K6']) if (baseline.measures[key].denominator !== candidate.measures[key].denominator) why.push(`GOLD_DENOMINATOR_DIFFERS_${key}`);
  const comparable = why.length === 0;
  const side = (m) => ({ numerator: m.numerator, denominator: m.denominator, rate: m.rate, verdict: m.verdict });
  const delta = (key, b, c) => {
    if (!comparable || b.rate === null || c.rate === null) return { deltaPoints: null, direction: 'NOT_COMPARABLE' };
    // Decided on the integers (cross-multiplied), never on the rounded rates.
    const diff = c.numerator * b.denominator - b.numerator * c.denominator;
    const better = MEASURES[key].direction === 'AT_LEAST' ? diff > 0 : diff < 0;
    return { deltaPoints: Math.round((c.rate - b.rate) * 100) / 100, direction: diff === 0 ? 'UNCHANGED' : better ? 'IMPROVED' : 'REGRESSED' };
  };
  const measures = Object.fromEntries(MEASURE_KEYS.map((key) => [key, { target: baseline.measures[key].target, baseline: side(baseline.measures[key]), candidate: side(candidate.measures[key]), ...delta(key, baseline.measures[key], candidate.measures[key]) }]));
  const byCategory = Object.fromEntries(CATEGORIES.map((category) => [category, Object.fromEntries(MEASURE_KEYS.map((key) => {
    const b = baseline.byCategory[category].measures[key]; const c = candidate.byCategory[category].measures[key];
    return [key, { baseline: b, candidate: c, ...delta(key, b, c) }];
  }))]));
  const topicOutcomes = {};
  for (const id of sorted(new Set([...Object.keys(baseline.carriers.topicOutcomes), ...Object.keys(candidate.carriers.topicOutcomes)]))) {
    const b = baseline.carriers.topicOutcomes[id] ?? null; const c = candidate.carriers.topicOutcomes[id] ?? null;
    topicOutcomes[id] = b === null || c === null ? { paired: false } : { paired: true,
      outcomes: Object.fromEntries(sorted(new Set([...Object.keys(b), ...Object.keys(c)])).map((name) => [name, { baseline: b[name] ?? null, candidate: c[name] ?? null,
        delta: typeof b[name] === 'number' && typeof c[name] === 'number' ? c[name] - b[name] : null }])) };
  }
  // Q2, PAIRED: across the carriers both runs labelled.
  const pairs = Object.keys(candidate.carriers.goldTopics ?? {}).filter((id) => baseline.carriers.goldTopics?.[id] && candidate.carriers.goldTopics[id]);
  const lostTopics = pairs.flatMap((id) => baseline.carriers.goldTopics[id].discovered.filter((ref) => !candidate.carriers.goldTopics[id].discovered.includes(ref)).map((ref) => `${id}:${ref}`));
  const duplicatesAdded = pairs.filter((id) => candidate.carriers.goldTopics[id].duplicates > baseline.carriers.goldTopics[id].duplicates);
  const pooled = (score) => pairs.reduce((t, id) => ({ correct: t.correct + score.carriers.goldTopics[id].attribution.correct, units: t.units + score.carriers.goldTopics[id].attribution.units }), { correct: 0, units: 0 });
  const [ab, ac] = [pooled(baseline), pooled(candidate)];
  const [rb, rc] = [rateOf(ab.correct, ab.units), rateOf(ac.correct, ac.units)];
  const fall = rb === null || rc === null ? null : Math.round((rb - rc) * 100) / 100;
  const carriersInSet = (candidate.carriers.scenarios ?? 0);
  const topicVerdict = !comparable || carriersInSet === 0 || pairs.length < carriersInSet || fall === null ? VERDICT.NOT_ASSESSABLE
    : lostTopics.length > 0 || duplicatesAdded.length > 0 || fall > TOPIC_ATTRIBUTION_TOLERANCE_POINTS ? VERDICT.UNMET : VERDICT.MET;
  const topicNonRegression = { verdict: topicVerdict, pairedCarriers: pairs.length, lostTopics, duplicatesAdded,
    attribution: { baseline: { ...ab, rate: rb }, candidate: { ...ac, rate: rc }, fallPoints: fall, tolerancePoints: TOPIC_ATTRIBUTION_TOLERANCE_POINTS } };
  // The development verdict of the candidate: its own stage verdict (K rates, critical, Q1, Q3) and Q2 against the baseline.
  const developmentVerdict = candidate.stage.verdict === VERDICT.UNMET || topicVerdict === VERDICT.UNMET ? VERDICT.UNMET
    : candidate.stage.verdict === VERDICT.NOT_ASSESSABLE || topicVerdict === VERDICT.NOT_ASSESSABLE ? VERDICT.NOT_ASSESSABLE : VERDICT.MET;
  return {
    schema: COMPARISON_SCHEMA, scoringVersion: SCORING_VERSION, set: candidate.set, comparable, notComparableBecause: why,
    developmentVerdict, topicNonRegression,
    baseline: { modes: baseline.modes, stage: baseline.stage.verdict, criticalViolations: baseline.critical.count },
    candidate: { modes: candidate.modes, stage: candidate.stage.verdict, criticalViolations: candidate.critical.count },
    measures, byCategory,
    carriers: { seededRowsUnchanged: { baseline: baseline.carriers.seededRowsUnchanged, candidate: candidate.carriers.seededRowsUnchanged }, topicOutcomes },
  };
}
