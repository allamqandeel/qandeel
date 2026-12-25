// ISR-01 Stage 3 (contract §2.6, amendment B) - where a natural correction goes. PURE: no database, no provider, no clock.
// The interpretation understood the correction and the validator accepted it (the person's own units, topics of the
// person's current world, never a question, a doubt or a disagreement); this decides only its route:
//
//   CALL_IT, EXPLICIT                                        -> ALIAS    the person's own name (the alias ledger; not consequential)
//   CALL_IT, TENTATIVE                                       -> NONE     an alias text cannot wait content-free (GAP, reported)
//   BELONGS_TO, EXPLICIT, only units of the current item     -> APPLY    MOVE  (PERSON, anchored in the Session)
//   NOT_PART_OF, EXPLICIT, only units of the current item    -> APPLY    DETACH (0272's detached re-attribution, amendment 1)
//   SAME_AS, EXPLICIT                                        -> APPLY    MERGE  {threadId, intoThreadId}   (Stage 6A, D-1: plainly said is
//   NOT_A_TOPIC, EXPLICIT                                    -> APPLY    RETIRE {threadId}                  carried out, not asked again)
//   SAME_AS / NOT_A_TOPIC, TENTATIVE                         -> PENDING  the same acts
//   SEPARATE                                                 -> PENDING  SPLIT  {fromThreadId, subjects?} + its grounded name
//                                                               (amendment 4: held beside the act, never in it; no subjects when
//                                                               the units are not yet clear)
//   BELONGS_TO / NOT_PART_OF, TENTATIVE or of earlier units  -> PENDING  MOVE / DETACH
//
// A PENDING correction is asked by the next reply (reply intent CONFIRM_CORRECTION) and answered by the person's next unit.
// Natural separation (Stage 3 amendment 4, GAP-B1): naming the new topic is ANDEEL's job. A clear separation (its units and
// a grounded name) is asked naming both matters and a bare "yes" completes it; otherwise the one question clarifies, and the
// answer's completion (the units, the person's own name) finishes it - or, still unclear, the database declines it.

import { createHash } from 'node:crypto';
import type { ValidatedCorrectionAnswer, ValidatedTopicCorrection } from '../interpretation/interpretation-validator';
import type { PendingCorrectionAsk, TopicCorrectionNameSource } from '../interpretation/interpretation.types';
import type { PersonCorrection } from './person-act';

export type PendingCorrectionKind = 'SAME_AS' | 'NOT_A_TOPIC' | 'NOT_PART_OF' | 'BELONGS_TO' | 'SEPARATE';

export type CorrectionRoute =
  | { readonly route: 'NONE'; readonly reason: 'NO_CORRECTION' | 'TENTATIVE_ALIAS' }
  | { readonly route: 'ALIAS'; readonly changeId: string; readonly threadId: string; readonly alias: string; readonly sourceCuId: string }
  | { readonly route: 'APPLY'; readonly actId: string; readonly act: PersonCorrection; readonly sourceCuId: string }
  | { readonly route: 'PENDING'; readonly pendingId: string; readonly kind: PendingCorrectionKind; readonly certainty: 'EXPLICIT' | 'TENTATIVE';
      readonly act: PersonCorrection; readonly sourceCuId: string;
      /** Amendment 4: a separation's grounded name for the other matter, with whose it is (held while open, never in the act). */
      readonly proposedName?: { readonly name: string; readonly nameSource: TopicCorrectionNameSource } };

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
      // Amendment 4: the act carries no name (it is held beside it); its units may be none yet (the question asks).
      return correction.threadId ? { kind: 'SPLIT', fromThreadId: correction.threadId, subjects: subjects(correction), name: '' } : null;
    case 'CALL_IT':
      return null;
  }
}

export function routeTopicCorrection(sessionId: string, correction: ValidatedTopicCorrection | undefined): CorrectionRoute {
  if (correction === undefined) return { route: 'NONE', reason: 'NO_CORRECTION' };
  const sourceCuId = correction.basisCuIds[0];
  if (correction.kind === 'CALL_IT') {
    if (correction.certainty !== 'EXPLICIT') return { route: 'NONE', reason: 'TENTATIVE_ALIAS' };
    return correction.threadId && correction.name && sourceCuId !== undefined
      ? { route: 'ALIAS', changeId: correctionId(sessionId, correction, 'ACT'), threadId: correction.threadId, alias: correction.name, sourceCuId } : { route: 'NONE', reason: 'NO_CORRECTION' };
  }
  const act = actOf(correction);
  if (act === null || sourceCuId === undefined) return { route: 'NONE', reason: 'NO_CORRECTION' };
  if (correction.certainty === 'EXPLICIT' && (correction.kind === 'SAME_AS' || correction.kind === 'NOT_A_TOPIC'
    || (correction.currentItemOnly && (correction.kind === 'BELONGS_TO' || correction.kind === 'NOT_PART_OF')))) {
    return { route: 'APPLY', actId: correctionId(sessionId, correction, 'ACT'), act, sourceCuId };
  }
  const proposedName = correction.kind === 'SEPARATE' && correction.name !== null && correction.nameSource !== null && correction.subjectCuIds.length > 0
    ? { name: correction.name, nameSource: correction.nameSource } : null;
  return { route: 'PENDING', pendingId: correctionId(sessionId, correction, 'PENDING'), kind: correction.kind, certainty: correction.certainty, act, sourceCuId,
    ...(proposedName ? { proposedName } : {}) };
}

/**
 * Amendment 4: what an open separation's question leaves to the answer, from the held correction - UNITS and NAME when its
 * units are not clear, NAME when only the name is missing (a bare "yes" then establishes it unnamed), nothing when both are
 * held (a bare "yes" completes it).
 */
export function separationAsks(held: { readonly subject_cu_ids?: readonly string[] | null; readonly proposed_name?: string | null }): PendingCorrectionAsk[] {
  if (!Array.isArray(held.subject_cu_ids) || held.subject_cu_ids.length === 0) return ['UNITS', 'NAME'];
  return typeof held.proposed_name === 'string' && held.proposed_name.length > 0 ? [] : ['NAME'];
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
    case 'SPLIT': return { kind: 'SPLIT', fromThreadId: act.fromThreadId, ...(act.subjects.length > 0 ? { subjects: act.subjects } : {}) };
    case 'MOVE': return { kind: 'MOVE', subjects: act.subjects, toThreadId: act.toThreadId };
    case 'DETACH': return { kind: 'DETACH', subjects: act.subjects };
  }
}

/**
 * The person's answer to the open confirmation: CONFIRMS / DECLINES as understood, otherwise - the person's next unit went
 * on about something else - IGNORE (the question expires). The database accepts yes or no from any message after the one that
 * proposed the change (0303), and IGNORE only once the question was asked.
 */
export function routeCorrectionAnswer(pendingId: string | null, answer: ValidatedCorrectionAnswer | undefined, firstPersonCuId: string | null):
  { readonly pendingId: string; readonly resolution: 'CONFIRM' | 'DECLINE' | 'IGNORE'; readonly cuId: string; readonly completion: CorrectionCompletion | null } | null {
  if (pendingId === null) return null;
  if (answer !== undefined && answer.pendingId === pendingId) {
    const confirms = answer.answer === 'CONFIRMS';
    return { pendingId, resolution: confirms ? 'CONFIRM' : 'DECLINE', cuId: answer.cuId, completion: confirms ? completionOf(answer) : null };
  }
  return firstPersonCuId === null ? null : { pendingId, resolution: 'IGNORE', cuId: firstPersonCuId, completion: null };
}

/** Amendment 4: 0282's completion of a confirmed separation - `name` (the person's own) and `subjects` (units); null for none. */
export interface CorrectionCompletion { readonly name?: string; readonly subjects?: readonly { readonly cuId: string }[] }

function completionOf(answer: ValidatedCorrectionAnswer): CorrectionCompletion | null {
  const units = answer.completion?.subjectCuIds ?? [];
  const name = answer.completion?.name;
  if (units.length === 0 && name === undefined) return null;
  return { ...(name !== undefined ? { name } : {}), ...(units.length > 0 ? { subjects: units.map((cuId) => ({ cuId })) } : {}) };
}
