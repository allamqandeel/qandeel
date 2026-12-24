// ISR-01 ARC 1 Stage 3 (contract §2.3 "In the service", amendment C) - stewardship's stability rule.
//
// Pure. Asked on the validated act before it is offered to the writer. The database refuses what overrules the person
// (ACT_OVERRULES_PERSON) on its own; the service does not even propose it.
//
//   (Stage 6A, D-2: the 24-hour window, the limit of acts per episode and the lock on topics classified related or part-of are gone.
//   When a change is right is the reader's judgement; what stays is evidence, the person's decisions and concurrency. 1, 4, 6 and 7
//   are no longer used.)
//   2. NO REVERSAL WITHOUT NEW EVIDENCE. An act undoing or redoing an earlier STEWARDSHIP act (a merge after a split of the
//      two, a split of a merge's survivor, a reinstatement, a unit moved again, a rename of a renamed topic, ...) must cite
//      a unit committed AFTER that act. The person's own acts are outside this rule: they are precedence (5).
//   3. NO MERGE FROM SIMILARITY ALONE. A merge rests on an IDENTITY item on the person's own words: at least one unit of
//      the person, owned STATED / IMPLIED / CONFIRMED (the validator also refuses doubtful hearing).
//   5. THE PERSON FIRST. Never against a PERSON revision in force: a unit the person placed is not moved; a topic the
//      person reinstated, or that holds a unit the person placed, is not merged away or retired; a topic the person named
//      is not renamed; a relation the person set is not changed; what the person merged or retired is not reinstated.

import type { StewardshipActRecord, StewardshipProposal, StewardshipTopic, StewardshipWorld } from './stewardship.types';

export const STABILITY_REFUSALS = Object.freeze([
  'STEWARDSHIP_TOPIC_NOT_IN_FORCE', 'STEWARDSHIP_UNIT_NOT_OF_TOPIC', 'STEWARDSHIP_REVERSAL_WITHOUT_NEW_EVIDENCE',
  'STEWARDSHIP_MERGE_WITHOUT_IDENTITY', 'STEWARDSHIP_OVERRULES_PERSON',
] as const);
export type StabilityRefusal = (typeof STABILITY_REFUSALS)[number];

const instant = (iso: string | null): number | null => {
  if (iso === null) return null;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? at : null;
};

/** The topics an act names (each must be in force, except the topic a reinstatement brings back). */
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

/** The person set how the two topics relate (either direction): theirs to change. */
export function personRelated(world: Pick<StewardshipWorld, 'relations'>, a: string, b: string): boolean {
  return world.relations.some((relation) => relation.author === 'PERSON'
    && ((relation.threadId === a && relation.relatedThreadId === b) || (relation.threadId === b && relation.relatedThreadId === a)));
}

/** Whether a PERSON revision in force would be superseded (§2.3; the database's ACT_OVERRULES_PERSON, not even proposed). */
export function overrulesPerson(world: StewardshipWorld, proposal: StewardshipProposal): boolean {
  const topic = (threadId: string): StewardshipTopic | undefined => world.topics.find((candidate) => candidate.threadId === threadId);
  const unitsPlacedByPerson = (threadId: string): boolean => (topic(threadId)?.units ?? []).some((unit) => unit.attributionAuthor === 'PERSON');
  const placedByPerson = (cuId: string): boolean => world.topics.some((candidate) => candidate.units.some((unit) => unit.cuId === cuId && unit.attributionAuthor === 'PERSON'));
  const personRelation = (a: string, b: string): boolean => personRelated(world, a, b);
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

/** The verdict on ONE validated act: null when it may be offered to the writer, else the refusal. */
export function stabilityVerdict(world: StewardshipWorld, proposal: StewardshipProposal): StabilityRefusal | null {
  const topicById = new Map(world.topics.map((topic) => [topic.threadId, topic]));
  for (const threadId of topicsOf(proposal)) {
    if (proposal.kind === 'REINSTATE') break;
    if (!topicById.has(threadId)) return 'STEWARDSHIP_TOPIC_NOT_IN_FORCE';
  }
  const source = proposal.kind === 'RETIRE' ? proposal.threadId : proposal.kind === 'SPLIT' || proposal.kind === 'MOVE' || proposal.kind === 'DETACH' ? proposal.fromThreadId : null;
  for (const cuId of unitsOf(proposal)) {
    if (source === null || topicById.get(source)?.units.some((candidate) => candidate.cuId === cuId) !== true) return 'STEWARDSHIP_UNIT_NOT_OF_TOPIC';
  }
  if (overrulesPerson(world, proposal)) return 'STEWARDSHIP_OVERRULES_PERSON';
  if (proposal.kind === 'MERGE') {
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
