// ISR-01 Stage 3 (contract §2.2 / §2.5 / §2.6) - the person's act as the one act writer (0281) takes it, and its answer as
// the person's answer. PURE (no framework, no database): shared by the correction routes and the natural correction.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const CODE = /^[A-Z][A-Z0-9_]{2,63}$/u;

export interface ActAnswerRow { outcome: string; reason_code: string | null; revision_ids?: string[] | null; established_thread_id?: string | null }

/** One subject of an act: a unit, or a focus (= its units). Never both. */
export type CorrectionSubject = { readonly cuId: string } | { readonly focusId: string };
export interface CorrectionMove { readonly subject: CorrectionSubject; readonly toThreadId: string | null }

/** What the person asked, before the server adds the act id, the author and the basis. */
export type PersonCorrection =
  | { readonly kind: 'MERGE'; readonly threadId: string; readonly intoThreadId: string }
  /** amendment 4: `name` null - the person kept the matter apart without naming it; ANDEEL names it later (nameSource ANDEEL). */
  | { readonly kind: 'SPLIT'; readonly fromThreadId: string; readonly subjects: readonly CorrectionSubject[]; readonly name: string | null }
  | { readonly kind: 'RETIRE'; readonly threadId: string; readonly moves: readonly CorrectionMove[] }
  | { readonly kind: 'REINSTATE'; readonly threadId: string }
  | { readonly kind: 'MOVE'; readonly subjects: readonly CorrectionSubject[]; readonly toThreadId: string }
  | { readonly kind: 'DETACH'; readonly subjects: readonly CorrectionSubject[] };

export type CorrectionAnswer =
  | { readonly outcome: 'APPLIED'; readonly establishedThreadId?: string }
  | { readonly outcome: 'NOT_ACTIVE' | 'SHADOW_ONLY' | 'STALE' | 'NOT_NOW' | 'REFUSED'; readonly reasonCode?: string };

/** Every topic an act names: each needs the person's own topic and its head (the basis). */
export function threadsOf(correction: PersonCorrection): string[] {
  const named: (string | null)[] = [];
  switch (correction.kind) {
    case 'MERGE': named.push(correction.threadId, correction.intoThreadId); break;
    case 'SPLIT': named.push(correction.fromThreadId); break;
    case 'RETIRE': named.push(correction.threadId, ...correction.moves.map((move) => move.toThreadId)); break;
    case 'REINSTATE': named.push(correction.threadId); break;
    case 'MOVE': named.push(correction.toThreadId); break;
    case 'DETACH': break;
  }
  return [...new Set(named.filter((id): id is string => id !== null))];
}

/**
 * The act as the one act writer (0281, contract §2.2) takes it: author PERSON (a person's act rests on the act itself, no
 * evidence), the basis each named topic's head as read now. `sessionId` / `sourceCuId` only for a correction made inside
 * a conversation (anchored at the Session's head).
 */
export function personAct(actId: string, correction: PersonCorrection, basis: Readonly<Record<string, string | null>>,
  reasonCode: string, anchor?: { readonly sessionId: string; readonly sourceCuId: string }): Record<string, unknown> {
  const common = { actId, author: 'PERSON', reasonCode, basis, ...(anchor ? { sessionId: anchor.sessionId, sourceCuId: anchor.sourceCuId } : {}) };
  switch (correction.kind) {
    case 'MERGE': return { ...common, kind: 'MERGE', threadId: correction.threadId, intoThreadId: correction.intoThreadId };
    // amendment 4: an unnamed split is established unnamed (no NAME revision); the act writer takes it only as nameSource ANDEEL.
    case 'SPLIT': return { ...common, kind: 'SPLIT', fromThreadId: correction.fromThreadId, subjects: correction.subjects,
      ...(correction.name === null ? { nameSource: 'ANDEEL' } : { name: correction.name }) };
    case 'RETIRE': return { ...common, kind: 'RETIRE', threadId: correction.threadId,
      ...(correction.moves.length > 0 ? { moves: correction.moves.map((move) => ({ ...move.subject, toThreadId: move.toThreadId })) } : {}) };
    case 'REINSTATE': return { ...common, kind: 'REINSTATE', threadId: correction.threadId };
    case 'MOVE': return { ...common, kind: 'MOVE', subjects: correction.subjects, toThreadId: correction.toThreadId };
    case 'DETACH': return { ...common, kind: 'DETACH', subjects: correction.subjects };
  }
}

/**
 * The act writer's answer as the person's answer. Only APPLIED is a change; everything else changed nothing and says why,
 * so the client never shows a refusal or a "not now" as a success (a fence refusal - e.g. a SPLIT while INTERPRETATION is
 * HELD - is NOT_NOW with its own reason).
 */
export function answerOf(row: ActAnswerRow | undefined): CorrectionAnswer | 'NOT_FOUND' | 'CONFLICT' | null {
  if (row === undefined) return null;
  const reasonCode = typeof row.reason_code === 'string' && CODE.test(row.reason_code) ? row.reason_code : undefined;
  switch (row.outcome) {
    case 'APPLIED':
      return { outcome: 'APPLIED', ...(typeof row.established_thread_id === 'string' && UUID.test(row.established_thread_id) ? { establishedThreadId: row.established_thread_id } : {}) };
    case 'NOT_ACTIVE': return { outcome: 'NOT_ACTIVE' };
    case 'SHADOW_ONLY': return { outcome: 'SHADOW_ONLY' };
    case 'ACT_CONFLICT': return 'CONFLICT';
    case 'HELD_OWED': case 'SKIPPED_NOT_PERMITTED': case 'DISCARDED_CONSENT_CHANGED': case 'DISCARDED_SUPPRESSED':
      return { outcome: 'NOT_NOW', ...(reasonCode ? { reasonCode } : {}) };
    case 'REJECTED':
      if (reasonCode === 'REVISION_SUBJECT_NOT_THE_PERSONS') return 'NOT_FOUND';
      if (reasonCode === 'REVISION_BASIS_STALE') return { outcome: 'STALE', reasonCode };
      return { outcome: 'REFUSED', ...(reasonCode ? { reasonCode } : {}) };
    default: return null;
  }
}

