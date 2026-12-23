// ISR-01 ARC 2 / Stage 4, Step 2: what engineering protects in a formation answer. It judges no meaning. It resolves
// handles to the person's own verified ids, drops what cannot be resolved, keeps evidence single and eligible, keeps a
// standing on a canonical lifecycle edge, and refuses a Reading that names a sensitive matter the person did not state.
import { randomUUID } from 'node:crypto';
import { checkSensitiveInference } from '../cognition/sensitive-inference';
import { canTransitionHypothesis } from '../hypothesis/hypothesis-lifecycle';
import type { HypothesisStatus } from '../hypothesis/hypothesis.types';
import { asSaid } from '../personal-understanding/personal-understanding-semantic.verifier';
import type {
  PersonalUnderstandingCaptureCommandV3, PersonalUnderstandingCaptureOutputV3, UnderstandingKnownItem,
} from '../personal-understanding/personal-understanding.types';
import {
  EMPTY_FORMATION, MAX_FORMATION_MOVE_EVIDENCE, MAX_FORMATION_PENDING, MAX_FORMATION_READING_EVIDENCE,
  type FormationKnownReading, type FormationStanding, type KnowledgeFormationExtras, type VerifiedFormation,
} from './knowledge-formation.types';

export interface FormationVerificationContext {
  readonly message: string;
  readonly known: readonly UnderstandingKnownItem[];
  readonly readings: readonly FormationKnownReading[];
}

const STANDING_TARGET: Readonly<Record<FormationStanding, HypothesisStatus | null>> = {
  UNCHANGED: null, STRONGER: 'SUPPORTED', MIXED: 'MIXED', WEAKER: 'WEAK', NO_LONGER_HOLDS: 'RETIRED',
};

/** The status a standing moves a Reading to, on a canonical edge only (0036); null when it moves nothing. */
export function standingTarget(current: HypothesisStatus, standing: FormationStanding): HypothesisStatus | null {
  const target = STANDING_TARGET[standing];
  if (target === null || target === current) return null;
  if (canTransitionHypothesis(current, target)) return target;
  // A WEAK Reading that is better supported returns to ACTIVE first: the only upward edge 0036 gives it.
  if (standing === 'STRONGER' && canTransitionHypothesis(current, 'ACTIVE')) return 'ACTIVE';
  return null;
}

/** One citable item: the person's own verified Memory. opens: a pending matter may OPEN on it (a fact of this very message). */
export interface FormationCitable { readonly memoryId: string; readonly content: string; readonly opens: boolean }

/**
 * Resolves the formation answer against the VERIFIED capture command. A fact handle (f-n) resolves only when that fact was
 * kept as a new Memory by the capture's own verifier; a known handle only to a live known item the same command does not
 * forget, correct or end. Everything unresolved is dropped, never guessed.
 */
export function verifyFormation(
  extras: KnowledgeFormationExtras, capture: PersonalUnderstandingCaptureOutputV3, command: PersonalUnderstandingCaptureCommandV3,
  context: FormationVerificationContext,
): VerifiedFormation {
  const newByContent = new Map(command.items.map((item) => [item.content, item] as const));
  const gone = new Set([...command.forget, ...command.ended, ...command.corrections.map((correction) => correction.targetMemoryId)]);
  const knownByHandle = new Map(context.known.map((item) => [item.handle, item] as const));
  return verifyFormationWith(extras, (handle) => {
    if (handle.startsWith('f')) {
      const fact = capture.facts[Number(handle.slice(1)) - 1];
      const item = fact ? newByContent.get(asSaid(fact.statement)) : undefined;
      return item ? { memoryId: item.memoryId, content: item.content, opens: true } : null;
    }
    const known = knownByHandle.get(handle);
    return !known || known.ended || gone.has(known.memoryId) ? null : { memoryId: known.memoryId, content: known.content, opens: false };
  }, [context.message], context.readings);
}

/** The same protection for any handle space (the turn's f / k handles, the episode's e / k handles). */
export function verifyFormationWith(
  extras: KnowledgeFormationExtras, cite: (handle: string) => FormationCitable | null, grounding: readonly string[], known: readonly FormationKnownReading[],
): VerifiedFormation {
  const context = { readings: known };
  const contentOf = new Map<string, string>();
  const opening = new Set<string>();
  const resolve = (handle: string): string | null => {
    const cited = cite(handle);
    if (!cited) return null;
    contentOf.set(cited.memoryId, cited.content);
    if (cited.opens) opening.add(cited.memoryId);
    return cited.memoryId;
  };
  const resolved = (list: readonly string[], max: number, taken: Set<string>): string[] => {
    const ids: string[] = [];
    for (const handle of list) {
      const id = resolve(handle);
      if (id === null || taken.has(id)) continue;
      taken.add(id);
      ids.push(id);
      if (ids.length === max) break;
    }
    return ids;
  };

  const moves: Array<VerifiedFormation['moves'][number]> = [];
  const moved = new Set<string>();
  for (const move of extras.readingMoves) {
    const reading = context.readings.find((candidate) => candidate.handle === move.handle);
    if (!reading || moved.has(reading.readingId)) continue;
    const taken = new Set(reading.attachedEvidenceIds.map((id) => id.replace(/^memory:/u, '')));
    const supporting = resolved(move.supports, MAX_FORMATION_MOVE_EVIDENCE, taken);
    const contradicting = resolved(move.contradicts, MAX_FORMATION_MOVE_EVIDENCE, taken);
    const standing = standingTarget(reading.status, move.standing);
    if (supporting.length === 0 && contradicting.length === 0 && standing === null) continue;
    moved.add(reading.readingId);
    moves.push({ readingId: reading.readingId, expectedVersion: reading.version, supporting, contradicting, standing });
  }

  const readings: Array<VerifiedFormation['readings'][number]> = [];
  const existing = new Set(context.readings.map((reading) => reading.statement.trim()));
  for (const proposal of extras.readings) {
    const statement = proposal.statement.trim();
    if (existing.has(statement)) continue;
    const taken = new Set<string>();
    const supporting = resolved(proposal.supports, MAX_FORMATION_READING_EVIDENCE, taken);
    const contradicting = resolved(proposal.contradicts, MAX_FORMATION_READING_EVIDENCE, taken);
    // A Reading rests on what the person said: with no resolvable support it is not formed.
    if (supporting.length === 0) continue;
    const stated = [...grounding, ...[...supporting, ...contradicting].map((id) => contentOf.get(id) ?? '')];
    if (checkSensitiveInference([statement], stated).outcome !== 'ACCEPTED') continue;
    existing.add(statement);
    readings.push({ id: randomUUID(), statement, type: proposal.type, domain: proposal.domain, supporting, contradicting });
  }

  const pendingOpen: string[] = []; const pendingResolved: string[] = []; const pendingDropped: string[] = [];
  const marked = new Set<string>();
  for (const entry of extras.pending) {
    const id = resolve(entry.ref);
    if (id === null || marked.has(id)) continue;
    const isNew = opening.has(id);
    // A matter opens on a fact of this message and closes on something already known: the other pairings mean nothing.
    if ((entry.state === 'OPEN') !== isNew) continue;
    marked.add(id);
    const target = entry.state === 'OPEN' ? pendingOpen : entry.state === 'RESOLVED' ? pendingResolved : pendingDropped;
    if (target.length < MAX_FORMATION_PENDING) target.push(id);
  }
  return { readings, moves, pendingOpen, pendingResolved, pendingDropped };
}

/**
 * The same formation after the capture command lost items (the voice band, or the database's refusal of a person label):
 * nothing may cite a Memory that will not be written.
 */
export function pruneFormation(formation: VerifiedFormation, before: PersonalUnderstandingCaptureCommandV3, after: PersonalUnderstandingCaptureCommandV3): VerifiedFormation {
  const kept = new Set(after.items.map((item) => item.memoryId));
  const dropped = new Set(before.items.map((item) => item.memoryId).filter((id) => !kept.has(id)));
  if (dropped.size === 0) return formation;
  const live = (ids: readonly string[]) => ids.filter((id) => !dropped.has(id));
  return {
    readings: formation.readings.map((reading) => ({ ...reading, supporting: live(reading.supporting), contradicting: live(reading.contradicting) }))
      .filter((reading) => reading.supporting.length > 0),
    moves: formation.moves.map((move) => ({ ...move, supporting: live(move.supporting), contradicting: live(move.contradicting) }))
      .filter((move) => move.supporting.length > 0 || move.contradicting.length > 0 || move.standing !== null),
    pendingOpen: live(formation.pendingOpen), pendingResolved: formation.pendingResolved, pendingDropped: formation.pendingDropped,
  };
}

export { EMPTY_FORMATION };
