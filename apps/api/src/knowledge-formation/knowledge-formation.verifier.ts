// ISR-01 ARC 2: what engineering protects in a formation answer. It judges no meaning. It resolves handles to the person's
// own verified ids, drops what cannot be resolved, keeps evidence single and eligible, keeps a standing on a canonical
// lifecycle edge, and refuses a Reading that names a sensitive matter the person did not state.
import { randomUUID } from 'node:crypto';
import { checkSensitiveInference } from '../cognition/sensitive-inference';
import { canTransitionHypothesis } from '../hypothesis/hypothesis-lifecycle';
import type { HypothesisStatus } from '../hypothesis/hypothesis.types';
import {
  FORMATION_READING_DOMAIN, FORMATION_READING_TYPE, MAX_FORMATION_READING_EVIDENCE,
  type FormationKnownReading, type FormationStanding, type KnowledgeFormationExtras, type VerifiedFormation,
} from './knowledge-formation.types';

const STANDING_TARGET: Readonly<Record<FormationStanding, HypothesisStatus | null>> = {
  UNCHANGED: null, STRONGER: 'SUPPORTED', MIXED: 'MIXED', LESS_SURE: 'ACTIVE', WEAK: 'WEAK', NO_LONGER_HOLDS: 'RETIRED',
};

/** The status a standing moves a Reading to, on a canonical edge only (0036); null when it moves nothing. */
export function standingTarget(current: HypothesisStatus, standing: FormationStanding): HypothesisStatus | null {
  // Less sure of what was not well supported to begin with: there is one level under it, as before (0315).
  const target = standing === 'LESS_SURE' && current !== 'SUPPORTED' ? 'WEAK' : STANDING_TARGET[standing];
  if (target === null || target === current) return null;
  if (canTransitionHypothesis(current, target)) return target;
  // A WEAK Reading that is better supported returns to ACTIVE first: the only upward edge 0036 gives it.
  if (standing === 'STRONGER' && canTransitionHypothesis(current, 'ACTIVE')) return 'ACTIVE';
  return null;
}

/**
 * One item of the request: the person's own Memory. evidence: the canonical evidence rule (0036) lets a Reading rest on it.
 * pending: its open or closed matter, null when it never had one.
 */
export interface FormationCitable { readonly memoryId: string; readonly content: string; readonly evidence: boolean; readonly pending: 'OPEN' | 'CLOSED' | null }

/** Resolves an answer over the request's handles. Everything unresolved is dropped, never guessed. */
export function verifyFormationWith(
  extras: KnowledgeFormationExtras, cite: (handle: string) => FormationCitable | null, known: readonly FormationKnownReading[],
  /** Told of each reading refused for a sensitive matter nobody stated. No content. */
  refused: () => void = () => undefined,
): VerifiedFormation {
  const context = { readings: known };
  const resolved = (list: readonly string[], taken: Set<string>): string[] => {
    const ids: string[] = [];
    for (const handle of list) {
      const cited = cite(handle);
      if (!cited || !cited.evidence || taken.has(cited.memoryId)) continue;
      taken.add(cited.memoryId);
      ids.push(cited.memoryId);
      if (ids.length === MAX_FORMATION_READING_EVIDENCE) break;
    }
    return ids;
  };

  const moves: Array<VerifiedFormation['moves'][number]> = [];
  const moved = new Set<string>();
  for (const move of extras.readingMoves) {
    const reading = context.readings.find((candidate) => candidate.handle === move.handle);
    if (!reading || moved.has(reading.readingId)) continue;
    const taken = new Set(reading.attachedEvidenceIds.map((id) => id.replace(/^memory:/u, '')));
    const supporting = resolved(move.supports, taken);
    const contradicting = resolved(move.contradicts, taken);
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
    const supporting = resolved(proposal.supports, taken);
    const contradicting = resolved(proposal.contradicts, taken);
    // A Reading rests on what the person said: with no resolvable support it is not formed.
    if (supporting.length === 0) continue;
    const stated = [...proposal.supports, ...proposal.contradicts].map((handle) => cite(handle)?.content ?? '');
    if (checkSensitiveInference([statement], stated).outcome !== 'ACCEPTED') { refused(); continue; }
    existing.add(statement);
    const readingIds = (handles: readonly string[] = []): string[] => [...new Set(handles.flatMap((handle) => known.find((reading) => reading.handle === handle)?.readingId ?? []))];
    const grewFrom = readingIds(proposal.grewFrom);
    const absorbs = readingIds(proposal.absorbs);
    readings.push({ id: randomUUID(), statement, type: FORMATION_READING_TYPE, domain: FORMATION_READING_DOMAIN, supporting, contradicting, ...(grewFrom.length > 0 ? { grewFrom } : {}), ...(absorbs.length > 0 ? { absorbs } : {}) });
  }

  const pendingOpen: string[] = []; const pendingResolved: string[] = []; const pendingDropped: string[] = [];
  const marked = new Set<string>();
  for (const entry of extras.pending) {
    const item = cite(entry.ref);
    if (!item || marked.has(item.memoryId)) continue;
    // What is pending is the model's reading, on any current item. A matter opens once and closes only where one is open.
    if (entry.state === 'OPEN' ? item.pending !== null : item.pending !== 'OPEN') continue;
    marked.add(item.memoryId);
    (entry.state === 'OPEN' ? pendingOpen : entry.state === 'RESOLVED' ? pendingResolved : pendingDropped).push(item.memoryId);
  }
  return { readings, moves, pendingOpen, pendingResolved, pendingDropped };
}
