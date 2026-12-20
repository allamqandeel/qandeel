// ISR-01 ARC 1 Stage 3 (contract §2.3 "In the service", amendment C) - stewardship's stability rule.
//
// Pure. Asked twice: before the model is asked (a signal about a topic the rule would refuse anything for is not asked -
// nothing is paid for an act that could not stand), and on the validated act before it is offered to the writer. The
// database refuses what overrules the person (ACT_OVERRULES_PERSON) on its own; the service does not even propose it.
//
//   1. STABILITY WINDOW. No act on a topic or a unit revised less than the window ago, nor while the episode that revised
//      it is open (default: the end of that episode AND at least 24 h; `STEWARDSHIP_STABILITY_WINDOW_MS`). A topic's
//      establishment counts as its first revision.
//   2. NO REVERSAL WITHOUT NEW EVIDENCE. An act undoing or redoing an earlier STEWARDSHIP act (a merge after a split of the
//      two, a split of a merge's survivor, a reinstatement, a unit moved again, a rename of a renamed topic, ...) must cite
//      a unit committed AFTER that act. The person's own acts are outside this rule: they are precedence (5).
//   3. NO MERGE FROM SIMILARITY ALONE. A merge rests on an IDENTITY item on the person's own words: at least one unit of
//      the person, owned STATED / IMPLIED / CONFIRMED (the validator also refuses doubtful hearing).
//   4. DISTINCT STAYS DISTINCT. Two topics related as PART_OF, CONTAINS or NOT_RELATED are never merged.
//   5. THE PERSON FIRST. Never against a PERSON revision in force: a unit the person placed is not moved; a topic the
//      person reinstated, or that holds a unit the person placed, is not merged away or retired; a topic the person named
//      is not renamed; a relation the person set is not changed; what the person merged or retired is not reinstated.
//   6. BOUNDED. At most `maxActsPerEpisode` stewardship acts per episode (default 3), counting what this episode already
//      decided.
//   7. CONSIDERED ONCE PER REVISION (amendment 7, 0286). A signal whose kind and subjects (its topics and pointed units) match
//      a remembered answer at the same ledger heads is not asked again (STEWARDSHIP_ALREADY_CONSIDERED); any revision of one
//      of its topics re-opens it. Every signal kind.

import type { StewardshipActRecord, StewardshipProposal, StewardshipSignal, StewardshipTopic, StewardshipUnit, StewardshipWorld } from './stewardship.types';

/** The relations that keep two topics distinct (§2.3): never signalled as duplicates, never merged. (Re-exported by the signals.) */
export const DISTINCT_RELATIONS: ReadonlySet<string> = new Set(['PART_OF', 'CONTAINS', 'NOT_RELATED']);

export interface StewardshipStabilityPolicy {
  readonly windowMs: number;
  readonly maxActsPerEpisode: number;
}

export const DEFAULT_STEWARDSHIP_STABILITY: StewardshipStabilityPolicy = Object.freeze({ windowMs: 24 * 60 * 60 * 1000, maxActsPerEpisode: 3 });

/** Configuration: `STEWARDSHIP_STABILITY_WINDOW_MS` (0 .. 30 days) and `STEWARDSHIP_MAX_ACTS_PER_EPISODE` (1 .. 3). */
export function loadStewardshipStabilityPolicy(environment: NodeJS.ProcessEnv = process.env): StewardshipStabilityPolicy {
  return {
    windowMs: readBounded(environment.STEWARDSHIP_STABILITY_WINDOW_MS, DEFAULT_STEWARDSHIP_STABILITY.windowMs, 0, 30 * 24 * 60 * 60 * 1000, 'STEWARDSHIP_STABILITY_WINDOW_MS'),
    maxActsPerEpisode: readBounded(environment.STEWARDSHIP_MAX_ACTS_PER_EPISODE, DEFAULT_STEWARDSHIP_STABILITY.maxActsPerEpisode, 1, 3, 'STEWARDSHIP_MAX_ACTS_PER_EPISODE'),
  };
}

export const STABILITY_REFUSALS = Object.freeze([
  'STEWARDSHIP_EPISODE_ACT_BOUND', 'STEWARDSHIP_TOPIC_NOT_IN_FORCE', 'STEWARDSHIP_UNIT_NOT_OF_TOPIC', 'STEWARDSHIP_STABILITY_WINDOW',
  'STEWARDSHIP_REVERSAL_WITHOUT_NEW_EVIDENCE', 'STEWARDSHIP_MERGE_WITHOUT_IDENTITY', 'STEWARDSHIP_KEEPS_DISTINCT', 'STEWARDSHIP_OVERRULES_PERSON',
  'STEWARDSHIP_ALREADY_CONSIDERED',
] as const);
export type StabilityRefusal = (typeof STABILITY_REFUSALS)[number];

const instant = (iso: string | null): number | null => {
  if (iso === null) return null;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? at : null;
};

/** A topic is stable: the episode that last revised it has ended and the window has passed since that revision. */
export function topicStable(topic: StewardshipTopic, now: number, policy: StewardshipStabilityPolicy): boolean {
  if (topic.revisingEpisodeOpen) return false;
  const revised = Math.max(instant(topic.establishedAt) ?? Number.POSITIVE_INFINITY, instant(topic.revisedAt) ?? Number.NEGATIVE_INFINITY);
  return Number.isFinite(revised) && now - revised >= policy.windowMs;
}

/** A unit's attribution is stable: its first binding, or a revision whose episode ended at least the window ago. */
export function unitStable(unit: StewardshipUnit, now: number, policy: StewardshipStabilityPolicy): boolean {
  if (unit.attributionRevisedAt === null) return true;
  if (unit.attributionEpisodeOpen) return false;
  const revised = instant(unit.attributionRevisedAt);
  return revised !== null && now - revised >= policy.windowMs;
}

/** The topics an act names (each must be in force and stable, except the topic a reinstatement brings back). */
export function topicsOf(proposal: StewardshipProposal): string[] {
  switch (proposal.kind) {
    case 'MERGE': return [proposal.threadId, proposal.intoThreadId];
    case 'REINSTATE': return [proposal.threadId];
    case 'RETIRE': return [proposal.threadId, ...proposal.moves.flatMap((move) => (move.toThreadId === null ? [] : [move.toThreadId]))];
    case 'SPLIT': return [proposal.fromThreadId];
    case 'MOVE': return [proposal.fromThreadId, proposal.toThreadId];
    case 'DETACH': return [proposal.fromThreadId];
    case 'RENAME': case 'REDESCRIBE': return [proposal.threadId];
    case 'RELATE': return [proposal.threadId, proposal.relatedThreadId];
  }
}

/** The units an act re-attributes or detaches (by the act itself, not by a merge's expansion). */
export function unitsOf(proposal: StewardshipProposal): string[] {
  switch (proposal.kind) {
    case 'RETIRE': return proposal.moves.map((move) => move.cuId);
    case 'SPLIT': case 'MOVE': case 'DETACH': return [...proposal.cuIds];
    default: return [];
  }
}

const overlaps = (a: readonly string[], b: readonly string[]): boolean => a.some((id) => b.includes(id));
const includesAll = (haystack: readonly string[], needles: readonly string[]): boolean => needles.every((id) => haystack.includes(id));

/** Whether `proposal` undoes or redoes `earlier` (a STEWARDSHIP act). */
export function reverses(proposal: StewardshipProposal, earlier: StewardshipActRecord): boolean {
  if (earlier.author !== 'STEWARDSHIP') return false;
  const moved = unitsOf(proposal);
  if (moved.length > 0 && overlaps(moved, earlier.cuIds)) return true;
  switch (proposal.kind) {
    case 'MERGE':
      return (earlier.kind === 'SPLIT' && includesAll(earlier.threadIds, [proposal.threadId, proposal.intoThreadId]))
        || (earlier.kind === 'REINSTATE' && earlier.threadIds.includes(proposal.threadId));
    case 'REINSTATE':
      return (earlier.kind === 'MERGE' || earlier.kind === 'RETIRE') && earlier.threadIds.includes(proposal.threadId);
    case 'RETIRE':
      return (earlier.kind === 'SPLIT' || earlier.kind === 'REINSTATE') && earlier.threadIds.includes(proposal.threadId);
    case 'SPLIT':
      return earlier.kind === 'MERGE' && earlier.threadIds.includes(proposal.fromThreadId);
    case 'RENAME':
    case 'REDESCRIBE':
      return earlier.kind === proposal.kind && earlier.threadIds.includes(proposal.threadId);
    case 'RELATE':
      return earlier.kind === 'RELATE' && includesAll(earlier.threadIds, [proposal.threadId, proposal.relatedThreadId]);
    default:
      return false;
  }
}

/** The newest MERGE / RETIRE in force naming the topic (the act a reinstatement would undo). */
function actInForceOn(world: StewardshipWorld, threadId: string): StewardshipActRecord | undefined {
  return world.acts.find((act) => (act.kind === 'MERGE' || act.kind === 'RETIRE' || act.kind === 'REINSTATE') && act.threadIds.includes(threadId));
}

/** Whether a PERSON revision in force would be superseded (§2.3; the database's ACT_OVERRULES_PERSON, not even proposed). */
export function overrulesPerson(world: StewardshipWorld, proposal: StewardshipProposal): boolean {
  const topic = (threadId: string): StewardshipTopic | undefined => world.topics.find((candidate) => candidate.threadId === threadId);
  const unitsPlacedByPerson = (threadId: string): boolean => (topic(threadId)?.units ?? []).some((unit) => unit.attributionAuthor === 'PERSON');
  const placedByPerson = (cuId: string): boolean => world.topics.some((candidate) => candidate.units.some((unit) => unit.cuId === cuId && unit.attributionAuthor === 'PERSON'));
  const personRelation = (a: string, b: string): boolean => world.relations.some((relation) => relation.author === 'PERSON'
    && ((relation.threadId === a && relation.relatedThreadId === b) || (relation.threadId === b && relation.relatedThreadId === a)));
  if (unitsOf(proposal).some(placedByPerson)) return true;
  switch (proposal.kind) {
    case 'MERGE':
      return topic(proposal.threadId)?.personReinstated === true || unitsPlacedByPerson(proposal.threadId) || personRelation(proposal.threadId, proposal.intoThreadId);
    case 'RETIRE':
      return topic(proposal.threadId)?.personReinstated === true || unitsPlacedByPerson(proposal.threadId);
    case 'RENAME':
      return topic(proposal.threadId)?.personNamed === true;
    case 'RELATE':
      return personRelation(proposal.threadId, proposal.relatedThreadId);
    case 'REINSTATE':
      return actInForceOn(world, proposal.threadId)?.author === 'PERSON';
    default:
      return false;
  }
}

/**
 * The verdict on ONE validated act: null when it may be offered to the writer, else the refusal. `decidedThisRun` is the
 * number of acts this run has already had decided (APPLIED / SHADOW_ONLY) for the same episode.
 */
export function stabilityVerdict(
  world: StewardshipWorld, proposal: StewardshipProposal, policy: StewardshipStabilityPolicy, decidedThisRun = 0,
): StabilityRefusal | null {
  if (world.actsThisEpisode + decidedThisRun >= policy.maxActsPerEpisode) return 'STEWARDSHIP_EPISODE_ACT_BOUND';
  const now = instant(world.now) ?? Number.NaN;
  const topicById = new Map(world.topics.map((topic) => [topic.threadId, topic]));
  for (const threadId of topicsOf(proposal)) {
    if (proposal.kind === 'REINSTATE') break;
    const topic = topicById.get(threadId);
    if (topic === undefined) return 'STEWARDSHIP_TOPIC_NOT_IN_FORCE';
    if (!topicStable(topic, now, policy)) return 'STEWARDSHIP_STABILITY_WINDOW';
  }
  const source = proposal.kind === 'RETIRE' ? proposal.threadId : proposal.kind === 'SPLIT' || proposal.kind === 'MOVE' || proposal.kind === 'DETACH' ? proposal.fromThreadId : null;
  for (const cuId of unitsOf(proposal)) {
    const unit = source === null ? undefined : topicById.get(source)?.units.find((candidate) => candidate.cuId === cuId);
    if (unit === undefined) return 'STEWARDSHIP_UNIT_NOT_OF_TOPIC';
    if (!unitStable(unit, now, policy)) return 'STEWARDSHIP_STABILITY_WINDOW';
  }
  if (overrulesPerson(world, proposal)) return 'STEWARDSHIP_OVERRULES_PERSON';
  if (proposal.kind === 'MERGE') {
    if (world.relations.some((relation) => DISTINCT_RELATIONS.has(relation.relation)
      && ((relation.threadId === proposal.threadId && relation.relatedThreadId === proposal.intoThreadId)
        || (relation.threadId === proposal.intoThreadId && relation.relatedThreadId === proposal.threadId)))) return 'STEWARDSHIP_KEEPS_DISTINCT';
    if (!proposal.evidence.some((ref) => ref.speaker === 'USER' && (ref.owner === 'STATED' || ref.owner === 'IMPLIED' || ref.owner === 'CONFIRMED'))) {
      return 'STEWARDSHIP_MERGE_WITHOUT_IDENTITY';
    }
  }
  for (const earlier of world.acts) {
    if (!reverses(proposal, earlier)) continue;
    const after = instant(earlier.committedAt);
    const fresh = after !== null && proposal.evidence.some((ref) => (instant(ref.committedAt) ?? Number.NEGATIVE_INFINITY) > after);
    if (!fresh) return 'STEWARDSHIP_REVERSAL_WITHOUT_NEW_EVIDENCE';
  }
  return null;
}

const sortedKey = (ids: readonly string[]): string => [...ids].sort().join(',');
/** The identity of a signal for the memory: its kind and subjects (topics and pointed units, as sets). */
const considerationKey = (kind: string, threadIds: readonly string[], cuIds: readonly string[]): string => `${kind}|${sortedKey(threadIds)}|${sortedKey(cuIds)}`;

/**
 * Amendment 7 (0286): whether this signal was already answered with its topics at the heads they have now. A record matches
 * on kind and subjects, and every head it names is the world's present head of that topic (a topic the world no longer
 * holds matches nothing). Pure.
 */
export function alreadyConsidered(world: Pick<StewardshipWorld, 'topics' | 'considerations'>, signal: StewardshipSignal): boolean {
  const records = world.considerations ?? [];
  if (records.length === 0) return false;
  const heads = new Map(world.topics.map((topic) => [topic.threadId, topic.headRevisionId]));
  const key = considerationKey(signal.kind, signal.threadIds, signal.cuIds);
  return records.some((record) => considerationKey(record.signal, record.threadIds, record.cuIds) === key
    && record.threadIds.length === record.heads.length
    && record.threadIds.every((threadId, index) => heads.has(threadId) && heads.get(threadId) === record.heads[index]));
}

/**
 * Amendment 7 (0286): the refusals that depend on time, on this run or on a world that moved - not on the signal's topics as
 * they stand at their heads. They are never remembered (the same signal may stand later without any revision).
 */
export const UNREMEMBERED_CODES: ReadonlySet<string> = new Set([
  'STEWARDSHIP_STABILITY_WINDOW', 'STEWARDSHIP_EPISODE_ACT_BOUND', 'STEWARDSHIP_TOPIC_NOT_IN_FORCE', 'STEWARDSHIP_REVERSAL_WITHOUT_NEW_EVIDENCE',
  'STEWARDSHIP_ALREADY_CONSIDERED', 'REVISION_BASIS_STALE', 'ACT_CONFLICT',
]);

/**
 * Amendment 7 (0286): what an ANSWERED signal is remembered as, or null when it is not remembered. Remembered: NONE (the
 * model proposed nothing); a validator refusal (its code); a stability refusal of the validated act that does not depend on
 * time (its code); the writer's SHADOW_ONLY verdict (nothing changed, so the same act would be proposed again); the
 * writer's refusal (its reason, else ACT_REJECTED). Never: what was not asked, a provider failure, an APPLIED act (its heads
 * moved, which re-opens it anyway), a fence / mode / hold outcome (the run stops), a transient refusal (UNREMEMBERED_CODES).
 */
export function considerationOutcome(decision: { readonly outcome: string; readonly code: string | null },
  written?: { readonly outcome: string; readonly reasonCode: string | null }): string | null {
  switch (decision.outcome) {
    case 'NONE':
      return 'NONE';
    case 'REFUSED':
    case 'NOT_STABLE':
      return decision.code !== null && !UNREMEMBERED_CODES.has(decision.code) ? decision.code : null;
    case 'ACT': {
      if (written === undefined) return null;
      if (written.outcome === 'SHADOW_ONLY') return 'SHADOW_ONLY';
      if (written.outcome !== 'REJECTED') return null;
      const code = written.reasonCode ?? 'ACT_REJECTED';
      return UNREMEMBERED_CODES.has(code) ? null : code;
    }
    default:
      return null;
  }
}

/**
 * Before the model is asked: whether ANY act about this signal could stand now (its topics in force and stable, its
 * pointed units stable and not placed by the person, the episode's bound not reached). A signal that fails is not asked.
 */
export function signalAskable(world: StewardshipWorld, signal: StewardshipSignal, policy: StewardshipStabilityPolicy, decidedThisRun = 0): StabilityRefusal | null {
  if (world.actsThisEpisode + decidedThisRun >= policy.maxActsPerEpisode) return 'STEWARDSHIP_EPISODE_ACT_BOUND';
  // Amendment 7 (0286): answered at these heads already - not asked again until one of its topics is revised.
  if (alreadyConsidered(world, signal)) return 'STEWARDSHIP_ALREADY_CONSIDERED';
  const now = instant(world.now) ?? Number.NaN;
  for (const threadId of signal.threadIds) {
    const topic = world.topics.find((candidate) => candidate.threadId === threadId);
    if (topic === undefined) return 'STEWARDSHIP_TOPIC_NOT_IN_FORCE';
    // A duplicate's second topic, or a misattributed unit's other topic, may be the target only: stability of the first
    // (the one acted on) is what matters, but any act on the pair names both, so both must be stable.
    if (!topicStable(topic, now, policy)) return 'STEWARDSHIP_STABILITY_WINDOW';
  }
  const units = world.topics.flatMap((topic) => topic.units).filter((unit) => signal.cuIds.includes(unit.cuId));
  if (units.some((unit) => unit.attributionAuthor === 'PERSON')) return 'STEWARDSHIP_OVERRULES_PERSON';
  if (units.some((unit) => !unitStable(unit, now, policy))) return 'STEWARDSHIP_STABILITY_WINDOW';
  if (signal.kind === 'LIKELY_DUPLICATE' && signal.threadIds.length === 2) {
    const [a, b] = signal.threadIds;
    if (world.relations.some((relation) => DISTINCT_RELATIONS.has(relation.relation)
      && ((relation.threadId === a && relation.relatedThreadId === b) || (relation.threadId === b && relation.relatedThreadId === a)))) return 'STEWARDSHIP_KEEPS_DISTINCT';
  }
  return null;
}

function readBounded(value: string | undefined, fallback: number, min: number, max: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new Error(`${name} must be between ${min} and ${max}.`);
  return parsed;
}
