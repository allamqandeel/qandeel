// ISR-01 Stage 3 (contract §2.6, amendment B) - where a natural correction goes. PURE: no database, no provider, no clock.
// The interpretation understood the correction and the validator accepted it (the person's own units, topics of the
// person's current world, never a question, a doubt or a disagreement); this decides only its route:
//
//   CALL_IT, EXPLICIT                                        -> ALIAS    the person's own name (the alias ledger; not consequential)
//   CALL_IT, TENTATIVE                                       -> NONE     an alias text cannot wait content-free (GAP, reported)
//   BELONGS_TO, EXPLICIT, only units of the current item     -> APPLY    MOVE  (PERSON, anchored in the Session)
//   NOT_PART_OF, EXPLICIT, only units of the current item    -> APPLY    DETACH (0272's detached re-attribution, amendment 1)
//   SAME_AS                                                  -> PENDING  MERGE  {threadId, intoThreadId}
//   NOT_A_TOPIC                                              -> PENDING  RETIRE {threadId}
//   SEPARATE                                                 -> PENDING  SPLIT  {fromThreadId, subjects} (its name: GAP-B1)
//   BELONGS_TO / NOT_PART_OF, TENTATIVE or of earlier units  -> PENDING  MOVE / DETACH
//
// A PENDING correction is asked by the next reply (reply intent CONFIRM_CORRECTION) and answered by the person's next unit.

import { createHash } from 'node:crypto';
import type { ValidatedCorrectionAnswer, ValidatedTopicCorrection } from '../interpretation/interpretation-validator';
import type { PersonCorrection } from './person-act';

export type PendingCorrectionKind = 'SAME_AS' | 'NOT_A_TOPIC' | 'NOT_PART_OF' | 'BELONGS_TO' | 'SEPARATE';

export type CorrectionRoute =
  | { readonly route: 'NONE'; readonly reason: 'NO_CORRECTION' | 'TENTATIVE_ALIAS' }
  | { readonly route: 'ALIAS'; readonly threadId: string; readonly alias: string }
  | { readonly route: 'APPLY'; readonly actId: string; readonly act: PersonCorrection; readonly sourceCuId: string }
  | { readonly route: 'PENDING'; readonly pendingId: string; readonly kind: PendingCorrectionKind; readonly certainty: 'EXPLICIT' | 'TENTATIVE';
      readonly act: PersonCorrection; readonly sourceCuId: string };

/**
 * A stable id for the same correction understood again (a retried analysis of the same item): the database then answers
 * as recorded instead of acting twice. Derived from the conversation, the person's units and the kind only.
 */
export function correctionId(sessionId: string, correction: ValidatedTopicCorrection, purpose: 'ACT' | 'PENDING'): string {
  const hex = createHash('sha256').update(JSON.stringify([purpose, sessionId, correction.kind, correction.threadId, correction.otherThreadId,
    [...correction.subjectCuIds].sort(), [...correction.basisCuIds].sort()])).digest('hex');
  // RFC 4122 shape, version 8 (custom), variant 10.
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16)}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

function subjects(correction: ValidatedTopicCorrection): { cuId: string }[] {
  return correction.subjectCuIds.map((cuId) => ({ cuId }));
}

/** The act a correction kind names (the pending one is stored content-free: no name, no statement). */
function actOf(correction: ValidatedTopicCorrection): PersonCorrection | null {
  switch (correction.kind) {
    case 'SAME_AS':
      return correction.threadId && correction.otherThreadId ? { kind: 'MERGE', threadId: correction.threadId, intoThreadId: correction.otherThreadId } : null;
    case 'NOT_A_TOPIC':
      return correction.threadId ? { kind: 'RETIRE', threadId: correction.threadId, moves: [] } : null;
    case 'NOT_PART_OF':
      return correction.subjectCuIds.length > 0 ? { kind: 'DETACH', subjects: subjects(correction) } : null;
    case 'BELONGS_TO':
      return correction.otherThreadId && correction.subjectCuIds.length > 0 ? { kind: 'MOVE', subjects: subjects(correction), toThreadId: correction.otherThreadId } : null;
    case 'SEPARATE':
      // The name is completed at confirmation (GAP-B1); the pending act carries none.
      return correction.threadId && correction.subjectCuIds.length > 0 ? { kind: 'SPLIT', fromThreadId: correction.threadId, subjects: subjects(correction), name: '' } : null;
    case 'CALL_IT':
      return null;
  }
}

export function routeTopicCorrection(sessionId: string, correction: ValidatedTopicCorrection | undefined): CorrectionRoute {
  if (correction === undefined) return { route: 'NONE', reason: 'NO_CORRECTION' };
  const sourceCuId = correction.basisCuIds[0];
  if (correction.kind === 'CALL_IT') {
    if (correction.certainty !== 'EXPLICIT') return { route: 'NONE', reason: 'TENTATIVE_ALIAS' };
    return correction.threadId && correction.name ? { route: 'ALIAS', threadId: correction.threadId, alias: correction.name } : { route: 'NONE', reason: 'NO_CORRECTION' };
  }
  const act = actOf(correction);
  if (act === null || sourceCuId === undefined) return { route: 'NONE', reason: 'NO_CORRECTION' };
  if (correction.certainty === 'EXPLICIT' && correction.currentItemOnly && (correction.kind === 'BELONGS_TO' || correction.kind === 'NOT_PART_OF')) {
    return { route: 'APPLY', actId: correctionId(sessionId, correction, 'ACT'), act, sourceCuId };
  }
  return { route: 'PENDING', pendingId: correctionId(sessionId, correction, 'PENDING'), kind: correction.kind, certainty: correction.certainty, act, sourceCuId };
}

/**
 * The pending act as 0282 stores it (content-free): exactly the act writer's fields of its kind, subjects as units.
 * A SPLIT's name is not stored (it is not content-free): it is completed at confirmation.
 */
export function pendingActJson(act: PersonCorrection): Record<string, unknown> {
  switch (act.kind) {
    case 'MERGE': return { kind: 'MERGE', threadId: act.threadId, intoThreadId: act.intoThreadId };
    case 'RETIRE': return { kind: 'RETIRE', threadId: act.threadId };
    case 'REINSTATE': return { kind: 'REINSTATE', threadId: act.threadId };
    case 'SPLIT': return { kind: 'SPLIT', fromThreadId: act.fromThreadId, subjects: act.subjects };
    case 'MOVE': return { kind: 'MOVE', subjects: act.subjects, toThreadId: act.toThreadId };
    case 'DETACH': return { kind: 'DETACH', subjects: act.subjects };
  }
}

/**
 * The person's answer to the open confirmation: CONFIRMS / DECLINES as understood, otherwise - the person's next unit went
 * on about something else - IGNORE (the question expires). The database accepts an answer only from a unit of a turn
 * after the asking reply, so the item the question was asked in never answers it.
 */
export function routeCorrectionAnswer(pendingId: string | null, answer: ValidatedCorrectionAnswer | undefined, firstPersonCuId: string | null):
  { readonly pendingId: string; readonly resolution: 'CONFIRM' | 'DECLINE' | 'IGNORE'; readonly cuId: string } | null {
  if (pendingId === null) return null;
  if (answer !== undefined && answer.pendingId === pendingId) return { pendingId, resolution: answer.answer === 'CONFIRMS' ? 'CONFIRM' : 'DECLINE', cuId: answer.cuId };
  return firstPersonCuId === null ? null : { pendingId, resolution: 'IGNORE', cuId: firstPersonCuId };
}
