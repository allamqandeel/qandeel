// ISR-01 Stage 2 (WP2.2 / WP2.3 / WP2.5, package D) - proposal-level validation of one consolidation answer.
//
// The same posture as `interpretation-validator.ts`, and its helpers: only an answer that is not an envelope at all is
// REJECTED as a whole; inside an envelope every proposal (a topic's name, its gist, one relation, one reattribution, the
// verdict) stands or falls alone (CA-07). The ownership rule is the interpretation's (CA-06): nothing rests only on
// ANDEEL's words, nor only on what is PROPOSED, HYPOTHETICAL or INFERRED; an ASSISTANT unit is never the person's own
// statement, whatever owner the model wrote; a doubtfully heard unit of the person supports nothing alone. A unit supports a statement ABOUT A TOPIC only when it is a unit of that
// topic - attributed to it now, or moved to it by a reattribution this same answer makes and that was itself kept.
//
// Pure: no I/O. Every identity in the result is one the request carried.

import { FOCUS_TOPIC_RELATIONS, type FocusTopicRelationKind } from '../../conversational-focus/conversational-focus.types';
import { checkSensitiveInference } from '../../cognition/sensitive-inference';
import { ownershipOf, statementOf, type ValidatedEvidenceRef } from '../interpretation-validator';
import { EVIDENCE_OWNERS, MAX_INTERPRETATION_GIST_CHARS, MAX_INTERPRETATION_NAME_CHARS, type EvidenceOwner } from '../interpretation.types';
import {
  RECONCILIATION_VERDICTS,
  REVISING_VERDICTS,
  type ConsolidationProposal,
  type ConsolidationRequest,
  type ConsolidationRequestUnit,
  type ReconciliationVerdict,
} from './consolidation.types';

export const CONSOLIDATION_REJECTION_CODES = Object.freeze([
  'TOPIC_MALFORMED', 'TOPIC_UNKNOWN', 'TOPIC_DUPLICATE', 'NAME_UNUSABLE', 'GIST_UNUSABLE', 'NAME_SENSITIVE_NOT_STATED', 'GIST_SENSITIVE_NOT_STATED',
  'RELATION_DROPPED', 'REATTRIBUTION_MALFORMED', 'REATTRIBUTION_UNIT_UNKNOWN', 'REATTRIBUTION_TARGET_UNKNOWN', 'REATTRIBUTION_DUPLICATE',
  'EVIDENCE_UNKNOWN', 'WITHOUT_EVIDENCE', 'RESTS_ON_QANDEEL_ONLY', 'RESTS_ON_UNOWNED_EVIDENCE', 'RESTS_ON_UNCERTAIN_HEARING', 'EVIDENCE_NOT_OF_TOPIC',
  'VERDICT_INVALID', 'VERDICT_WITHOUT_REVISIONS', 'OPEN_MATTER_MALFORMED', 'OPEN_MATTER_OF_A_TOPIC', 'OPEN_MATTER_DUPLICATE',
  // 0287: a reconciliation keeps a matter only as a topic it establishes; one it would merely keep open is not its to record.
  'OPEN_MATTER_NOT_ESTABLISHED',
] as const);
export type ConsolidationRejectionCode = (typeof CONSOLIDATION_REJECTION_CODES)[number];

export interface ConsolidationRejection {
  readonly proposal: 'TOPIC' | 'REATTRIBUTION' | 'VERDICT' | 'OPEN_MATTER';
  readonly ref: string;
  readonly code: ConsolidationRejectionCode;
}

/** One evidence unit of a kept proposal: the unit, who said it, whose it is, and the conversation it belongs to. */
export interface ConsolidationEvidenceRef extends ValidatedEvidenceRef {
  readonly sessionId: string;
}

/** One revision the consolidation proposes, resolved to server identities, resting on evidence the person owns. */
export type ConsolidationRevision =
  | { readonly kind: 'NAME'; readonly threadId: string; readonly text: string; readonly evidenceRefs: readonly ConsolidationEvidenceRef[] }
  | { readonly kind: 'GIST'; readonly threadId: string; readonly text: string; readonly evidenceRefs: readonly ConsolidationEvidenceRef[] }
  | { readonly kind: 'RELATION'; readonly threadId: string; readonly relatedThreadId: string; readonly relation: FocusTopicRelationKind;
      readonly evidenceRefs: readonly ConsolidationEvidenceRef[] }
  | { readonly kind: 'REATTRIBUTION'; readonly cuId: string; readonly sessionId: string; readonly fromThreadId: string | null;
      /** The topic the unit belongs to; null: to NO topic (9.3: written as a `detached` revision of `fromThreadId`). */
      readonly threadId: string | null; readonly evidenceRefs: readonly ConsolidationEvidenceRef[] };

/** P-5: a matter consolidation recognised outside every topic; it rests on the person's own, clearly heard words. */
export interface ValidatedOpenMatter {
  readonly gist: string;
  readonly evidenceRefs: readonly ConsolidationEvidenceRef[];
  /** D-2: consolidation judges the matter a topic already; null: it is kept as an open matter only. */
  readonly establish: { readonly name: string } | null;
}

export type ValidatedConsolidation =
  | {
      readonly outcome: 'VALID';
      /** RECONCILIATION scope: the verdict that stands after validation; null for every other scope. */
      readonly verdict: ReconciliationVerdict | null;
      /** In write order: reattributions first, then each topic's name, gist and relations. */
      readonly revisions: readonly ConsolidationRevision[];
      readonly openMatters: readonly ValidatedOpenMatter[];
      readonly rejections: readonly ConsolidationRejection[];
      /** How many proposals the answer carried (statements, relations, reattributions, and the verdict when one is due). */
      readonly proposalsTotal: number;
    }
  | { readonly outcome: 'REJECTED'; readonly reason: 'INVALID_PROVIDER_PAYLOAD' };

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const refOf = (value: unknown): string => (typeof value === 'string' && value.length > 0 && value.length <= 12 ? value : '?');
const OWNERSHIP_CODE = Object.freeze({ QANDEEL_ONLY: 'RESTS_ON_QANDEEL_ONLY', UNOWNED: 'RESTS_ON_UNOWNED_EVIDENCE', UNCERTAIN_HEARING: 'RESTS_ON_UNCERTAIN_HEARING' } as const);

export function validateConsolidation(proposal: ConsolidationProposal, request: ConsolidationRequest): ValidatedConsolidation {
  if (!isRecord(proposal) || !Array.isArray(proposal.topics) || !Array.isArray(proposal.reattributions)) return { outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' };
  const rejections: ConsolidationRejection[] = [];
  const reject = (kind: ConsolidationRejection['proposal'], ref: string, code: ConsolidationRejectionCode): void => { rejections.push({ proposal: kind, ref, code }); };
  const unitByRef = new Map(request.units.map((unit) => [unit.ref, unit]));
  const topicByRef = new Map(request.topics.map((topic) => [topic.ref, topic]));
  const personWords = request.units.filter((unit) => unit.speaker === 'USER').map((unit) => unit.text);
  let proposalsTotal = 0;

  /** The cited units with their owners, or a rejection code. ANDEEL's unit is PROPOSED unless it is the model's INFERRED. */
  const evidenceOf = (value: unknown): { readonly unit: ConsolidationRequestUnit; readonly owner: EvidenceOwner }[] | ConsolidationRejectionCode => {
    if (!Array.isArray(value) || value.length === 0) return 'WITHOUT_EVIDENCE';
    const cited = new Map<string, { unit: ConsolidationRequestUnit; owner: EvidenceOwner }>();
    for (const entry of value) {
      const unit = isRecord(entry) && typeof entry.unit === 'string' ? unitByRef.get(entry.unit) : undefined;
      if (unit === undefined || !isRecord(entry) || !(EVIDENCE_OWNERS as readonly unknown[]).includes(entry.owner)) return 'EVIDENCE_UNKNOWN';
      const stated = entry.owner as EvidenceOwner;
      if (!cited.has(unit.ref)) cited.set(unit.ref, { unit, owner: unit.speaker === 'ASSISTANT' && stated !== 'INFERRED' ? 'PROPOSED' : stated });
    }
    return [...cited.values()];
  };
  // 0275: the interpretation's ownership rule WITH the hearing. A name, a gist, a relation or a reattribution whose only
  // owned person units were doubtfully heard is refused (RESTS_ON_UNCERTAIN_HEARING): a consolidation writes durable
  // statements and corrections, and doubtfully heard words support neither. One clearly heard owned unit is enough.
  const owned = (evidence: readonly { readonly unit: ConsolidationRequestUnit; readonly owner: EvidenceOwner }[]): ConsolidationRejectionCode | null => {
    const verdict = ownershipOf(evidence.map((entry) => ({ speaker: entry.unit.speaker, owner: entry.owner, hearingDoubtful: entry.unit.hearingDoubtful })));
    return verdict === 'SUPPORTED' ? null : OWNERSHIP_CODE[verdict];
  };
  const publicRefs = (evidence: readonly { readonly unit: ConsolidationRequestUnit; readonly owner: EvidenceOwner }[]): ConsolidationEvidenceRef[] =>
    evidence.map((entry) => ({ cuId: entry.unit.cuId, speaker: entry.unit.speaker, owner: entry.owner, sessionId: entry.unit.sessionId }));

  // ---- 1. Reattributions (first: a kept one decides which topic its unit may support below). ----
  const reattributions: Extract<ConsolidationRevision, { kind: 'REATTRIBUTION' }>[] = [];
  const topicRefOfUnit = new Map(request.units.map((unit) => [unit.ref, unit.topicRef]));
  const moved = new Set<string>();
  for (const entry of proposal.reattributions as readonly unknown[]) {
    proposalsTotal += 1;
    if (!isRecord(entry)) { reject('REATTRIBUTION', '?', 'REATTRIBUTION_MALFORMED'); continue; }
    const ref = refOf(entry.unit);
    const unit = unitByRef.get(ref);
    if (unit === undefined) { reject('REATTRIBUTION', ref, 'REATTRIBUTION_UNIT_UNKNOWN'); continue; }
    if (moved.has(ref)) { reject('REATTRIBUTION', ref, 'REATTRIBUTION_DUPLICATE'); continue; }
    const target = entry.to === 'NONE' ? null : typeof entry.to === 'string' ? topicByRef.get(entry.to) : undefined;
    if (target === undefined) { reject('REATTRIBUTION', ref, 'REATTRIBUTION_TARGET_UNKNOWN'); continue; }
    // Saying where a unit already is proposes nothing.
    if ((target?.ref ?? null) === unit.topicRef) { proposalsTotal -= 1; continue; }
    const cited = evidenceOf(entry.evidence);
    if (typeof cited === 'string') { reject('REATTRIBUTION', ref, cited); continue; }
    // ISR-01 Stage 2 corrective (9.3): a unit is moved to NO topic only on what the PERSON said. ANDEEL's words are not
    // evidence for it at all (they are dropped, not merely outweighed), and silence - no person unit cited - is none.
    const evidence = target === null ? cited.filter((item) => item.unit.speaker === 'USER') : cited;
    const refused = evidence.length === 0 ? 'RESTS_ON_QANDEEL_ONLY' : owned(evidence);
    if (refused !== null) { reject('REATTRIBUTION', ref, refused); continue; }
    moved.add(ref);
    topicRefOfUnit.set(ref, target?.ref ?? null);
    reattributions.push({
      kind: 'REATTRIBUTION', cuId: unit.cuId, sessionId: unit.sessionId,
      fromThreadId: unit.topicRef === null ? null : topicByRef.get(unit.topicRef)?.threadId ?? null,
      threadId: target?.threadId ?? null, evidenceRefs: publicRefs(evidence),
    });
  }

  // ---- 2. Topic entries: a name, a gist and relations, each its own proposal resting on the entry's evidence. ----
  const statements: ConsolidationRevision[] = [];
  const seenTopics = new Set<string>();
  for (const entry of proposal.topics as readonly unknown[]) {
    if (!isRecord(entry)) { proposalsTotal += 1; reject('TOPIC', '?', 'TOPIC_MALFORMED'); continue; }
    const ref = refOf(entry.topic);
    const topic = topicByRef.get(ref);
    const relationEntries = Array.isArray(entry.relations) ? (entry.relations as readonly unknown[]) : [];
    const carried = (entry.name === null || entry.name === undefined ? 0 : 1) + (entry.gist === null || entry.gist === undefined ? 0 : 1) + relationEntries.length;
    proposalsTotal += Math.max(carried, topic === undefined || seenTopics.has(ref) ? 1 : 0);
    if (topic === undefined) { reject('TOPIC', ref, 'TOPIC_UNKNOWN'); continue; }
    if (seenTopics.has(ref)) { reject('TOPIC', ref, 'TOPIC_DUPLICATE'); continue; }
    seenTopics.add(ref);
    if (carried === 0) continue;
    const cited = evidenceOf(entry.evidence);
    if (typeof cited === 'string') { reject('TOPIC', ref, cited); continue; }
    const evidence = cited.filter((item) => topicRefOfUnit.get(item.unit.ref) === ref);
    if (evidence.length === 0) { reject('TOPIC', ref, 'EVIDENCE_NOT_OF_TOPIC'); continue; }
    const refused = owned(evidence);
    if (refused !== null) { reject('TOPIC', ref, refused); continue; }
    const evidenceRefs = publicRefs(evidence);
    const statement = (value: unknown, maxChars: number, unusable: ConsolidationRejectionCode, sensitive: ConsolidationRejectionCode, current: string | null): string | null => {
      if (value === null || value === undefined) return null;
      const text = statementOf(value, maxChars);
      if (text === null) { reject('TOPIC', ref, unusable); return null; }
      if (checkSensitiveInference([text], personWords).outcome === 'REJECTED') { reject('TOPIC', ref, sensitive); return null; }
      // Restating what already stands proposes nothing.
      if (text === current) { proposalsTotal -= 1; return null; }
      return text;
    };
    const name = statement(entry.name, MAX_INTERPRETATION_NAME_CHARS, 'NAME_UNUSABLE', 'NAME_SENSITIVE_NOT_STATED', topic.name);
    const gist = statement(entry.gist, MAX_INTERPRETATION_GIST_CHARS, 'GIST_UNUSABLE', 'GIST_SENSITIVE_NOT_STATED', topic.gist);
    if (name !== null) statements.push({ kind: 'NAME', threadId: topic.threadId, text: name, evidenceRefs });
    if (gist !== null) statements.push({ kind: 'GIST', threadId: topic.threadId, text: gist, evidenceRefs });
    const relatedSeen = new Set<string>();
    for (const relation of relationEntries) {
      const related = isRecord(relation) && typeof relation.topic === 'string' ? topicByRef.get(relation.topic) : undefined;
      if (related === undefined || related.ref === ref || relatedSeen.has(related.ref) || !isRecord(relation) || !(FOCUS_TOPIC_RELATIONS as readonly unknown[]).includes(relation.relation)) {
        reject('TOPIC', ref, 'RELATION_DROPPED');
        continue;
      }
      relatedSeen.add(related.ref);
      // The relation as it is already understood (shown for the topic under consolidation) proposes nothing.
      if (topic.focus && request.related.some((known) => known.topicRef === related.ref && known.relation === relation.relation)) { proposalsTotal -= 1; continue; }
      statements.push({ kind: 'RELATION', threadId: topic.threadId, relatedThreadId: related.threadId, relation: relation.relation as FocusTopicRelationKind, evidenceRefs });
    }
  }

  // ---- 3. The verdict (RECONCILIATION only). ----
  // P-5: open matters. Every unit it rests on belongs to no topic (after the reattributions above), is the person's own
  // and is not only doubtfully heard; a unit tells ONE matter.
  const openMatters: ValidatedOpenMatter[] = [];
  const told = new Set<string>();
  // 0287 (Modified Option B): a RECONCILIATION may establish the topic a live reading named without a reference - the same
  // judgement, evidence rule and canonical establishment as consolidation's (0278). A matter it would only keep open is
  // refused there: the decision records topics, never open matters.
  const reconciling = request.scopeKind === 'RECONCILIATION';
  for (const entry of !Array.isArray(proposal.openMatters) ? [] : (proposal.openMatters as readonly unknown[])) {
    proposalsTotal += 1;
    if (!isRecord(entry)) { reject('OPEN_MATTER', '?', 'OPEN_MATTER_MALFORMED'); continue; }
    if (reconciling && entry.establish !== true) { reject('OPEN_MATTER', '?', 'OPEN_MATTER_NOT_ESTABLISHED'); continue; }
    const cited = evidenceOf(entry.evidence);
    if (typeof cited === 'string') { reject('OPEN_MATTER', '?', cited); continue; }
    const evidence = cited.filter((item) => item.unit.speaker === 'USER');
    const ref = evidence[0]?.unit.ref ?? '?';
    if (evidence.length === 0) { reject('OPEN_MATTER', ref, 'RESTS_ON_QANDEEL_ONLY'); continue; }
    if (evidence.some((item) => (topicRefOfUnit.get(item.unit.ref) ?? null) !== null)) { reject('OPEN_MATTER', ref, 'OPEN_MATTER_OF_A_TOPIC'); continue; }
    if (evidence.some((item) => told.has(item.unit.ref))) { reject('OPEN_MATTER', ref, 'OPEN_MATTER_DUPLICATE'); continue; }
    const refused = owned(evidence);
    if (refused !== null) { reject('OPEN_MATTER', ref, refused); continue; }
    const gist = statementOf(entry.gist, MAX_INTERPRETATION_GIST_CHARS);
    if (gist === null) { reject('OPEN_MATTER', ref, 'GIST_UNUSABLE'); continue; }
    if (checkSensitiveInference([gist], personWords).outcome === 'REJECTED') { reject('OPEN_MATTER', ref, 'GIST_SENSITIVE_NOT_STATED'); continue; }
    for (const item of evidence) told.add(item.unit.ref);
    // D-2: a topic needs a usable name that states nothing sensitive the person did not; without one the matter stays open.
    const named = entry.establish === true ? statementOf(entry.name, MAX_INTERPRETATION_NAME_CHARS) : null;
    const establish = named !== null && checkSensitiveInference([named], personWords).outcome !== 'REJECTED' ? { name: named } : null;
    if (entry.establish === true && establish === null) reject('OPEN_MATTER', ref, 'NAME_UNUSABLE');
    if (reconciling && establish === null) continue;
    openMatters.push({ gist, evidenceRefs: publicRefs(evidence), establish });
  }

  let revisions: ConsolidationRevision[] = [...reattributions, ...statements];
  let established: readonly ValidatedOpenMatter[] = openMatters;
  let verdict: ReconciliationVerdict | null = null;
  if (request.scopeKind === 'RECONCILIATION') {
    proposalsTotal += 1;
    if (!(RECONCILIATION_VERDICTS as readonly unknown[]).includes(proposal.verdict)) {
      reject('VERDICT', '?', 'VERDICT_INVALID');
      verdict = 'STILL_OPEN';
    } else {
      verdict = proposal.verdict as ReconciliationVerdict;
      // A verdict that changes something must carry a change that survived (0287: a revision, or a topic it establishes);
      // one that does not, carries none.
      if (REVISING_VERDICTS.includes(verdict) && revisions.length === 0 && openMatters.length === 0) {
        reject('VERDICT', verdict, 'VERDICT_WITHOUT_REVISIONS');
        verdict = 'STILL_OPEN';
      }
    }
    if (!REVISING_VERDICTS.includes(verdict)) { revisions = []; established = []; }
  }
  return { outcome: 'VALID', verdict, revisions, openMatters: established, rejections, proposalsTotal };
}
