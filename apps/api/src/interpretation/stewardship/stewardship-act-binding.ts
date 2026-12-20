// ISR-01 ARC 1 Stage 3 (WP3.1; contract §2.2) - ONE validated stewardship answer becomes ONE act for the act writer
// `public.server_record_understanding_act_v1(p_user_id uuid, p_act jsonb)`.
//
// The caller never lists member revisions (the server expands the act); it names the act's kind and inputs, the common
// fields (actId, author STEWARDSHIP, reasonCode, basis, promptVersion / model / reasoningEffort) and the evidence the act
// rests on: `{item, statement}`, the item exactly as 0238's `server_record_evidence_item_v1` takes it (responsibility
// STEWARDSHIP; ids, codes and a version only) and the statement as 0272's grounded writer takes it (a gist's text, else
// null). A MERGE's item is IDENTITY and cites the person's own units only (the validator kept nothing else for it).
//
// The writer as built in 0281 (integration owner, 2026-12-20): only the keys actId, kind, author, reasonCode, basis,
// threadId, intoThreadId, fromThreadId, toThreadId, relatedThreadId, relation, name, subjects, moves, evidence,
// sessionId, sourceCuId, promptVersion, model, reasoningEffort (any other is a 22023 error). There is no top-level
// statement: a SPLIT's and a REDESCRIBE's statement is `evidence.statement`. RETIRE moves are `{cuId, toThreadId}`.
// The basis names exactly: MERGE both topics; REINSTATE / RETIRE / RENAME / REDESCRIBE / RELATE threadId; SPLIT
// fromThreadId; MOVE toThreadId; DETACH nothing.
//
// Out-of-Session (contract §2.2): a STEWARDSHIP act carries no `sessionId` / `sourceCuId` anchor of its own - those are
// a PERSON act's inside a conversation. The evidence item still names the unit it was first told in (0238's fence).
//
// Pure: ids come from the caller (random in production, fixed in the specs).

import { randomUUID } from 'node:crypto';
import type { EvidenceOwner } from '../interpretation.types';
import { REASON_FOR_SIGNAL, type StewardshipActKind, type StewardshipEvidenceRef, type StewardshipProposal, type StewardshipSignalKind } from './stewardship.types';

/** One evidence item exactly as 0238's writer takes it. */
export interface StewardshipEvidenceItemJson {
  readonly itemId: string;
  readonly responsibility: 'STEWARDSHIP';
  readonly itemClass: 'IDENTITY' | 'KNOWLEDGE';
  readonly itemKind: string;
  readonly subjectId: string;
  readonly sessionId: string;
  readonly sourceCuId: string;
  readonly promptVersion: string;
  readonly references: readonly { readonly cuId: string; readonly owner: EvidenceOwner }[];
}

/** A unit subject of an act (contract §2.2 `subjects[]`; a focus would be `{ focusId }`, which stewardship never names). */
export interface StewardshipSubjectJson { readonly cuId: string }

interface ActCommonJson {
  readonly actId: string;
  readonly kind: StewardshipActKind;
  readonly author: 'STEWARDSHIP';
  readonly reasonCode: string;
  /** Each named topic's ledger head as read (null: no revision yet). Stale means REVISION_BASIS_STALE, nothing written. */
  readonly basis: Readonly<Record<string, string | null>>;
  readonly promptVersion: string;
  readonly model: string;
  readonly reasoningEffort: string;
  /** The episode whose end began this run (0281 records it on the act's decision, so the per-episode bound holds across processes). */
  readonly episodeId?: string;
  /** The episode's act bound (1..3), enforced by the writer under the episode's lock (PO proof B). */
  readonly episodeActBound?: number;
  readonly evidence: { readonly item: StewardshipEvidenceItemJson; readonly statement: string | null };
}

export type StewardshipActJson = ActCommonJson & (
  | { readonly kind: 'MERGE'; readonly threadId: string; readonly intoThreadId: string }
  | { readonly kind: 'REINSTATE'; readonly threadId: string }
  | { readonly kind: 'RETIRE'; readonly threadId: string; readonly moves: readonly { readonly cuId: string; readonly toThreadId: string | null }[] }
  | { readonly kind: 'SPLIT'; readonly fromThreadId: string; readonly subjects: readonly StewardshipSubjectJson[]; readonly name: string }
  | { readonly kind: 'MOVE'; readonly subjects: readonly StewardshipSubjectJson[]; readonly toThreadId: string }
  | { readonly kind: 'DETACH'; readonly subjects: readonly StewardshipSubjectJson[] }
  | { readonly kind: 'RENAME'; readonly threadId: string; readonly name: string }
  | { readonly kind: 'REDESCRIBE'; readonly threadId: string }
  | { readonly kind: 'RELATE'; readonly threadId: string; readonly relatedThreadId: string; readonly relation: string }
);

/** The 0238 item kind of each act's evidence (^[A-Z][A-Z0-9_]{2,63}$). */
export const ITEM_KIND_OF_ACT: Readonly<Record<StewardshipActKind, string>> = Object.freeze({
  MERGE: 'TOPIC_IDENTITY_MERGE',
  REINSTATE: 'TOPIC_REINSTATEMENT',
  RETIRE: 'TOPIC_RETIREMENT',
  SPLIT: 'TOPIC_SPLIT',
  MOVE: 'UNIT_ATTRIBUTION',
  DETACH: 'UNIT_DETACHMENT',
  RENAME: 'TOPIC_NAME',
  REDESCRIBE: 'TOPIC_GIST',
  RELATE: 'TOPIC_RELATION',
});

export interface StewardshipProvenance {
  readonly promptVersion: string;
  readonly model: string;
  readonly reasoningEffort: string;
}

export interface StewardshipActInput {
  readonly proposal: StewardshipProposal;
  readonly signal: StewardshipSignalKind;
  /** The ledger head of every topic the act names, as read (a topic missing here is based on null). */
  readonly heads: ReadonlyMap<string, string | null>;
  readonly provenance: StewardshipProvenance;
  readonly actId?: string;
  readonly itemId?: string;
  /** The triggering episode; absent only in a proof that builds an act outside a run. */
  readonly episodeId?: string;
  /** The run's configured per-episode act bound (sent with an episode's act; the writer enforces it across processes). */
  readonly episodeActBound?: number;
}

/** The topics the writer requires the basis to name (0281), exactly. */
export function basisTopicsOf(proposal: StewardshipProposal): string[] {
  switch (proposal.kind) {
    case 'MERGE': return [proposal.threadId, proposal.intoThreadId];
    case 'SPLIT': return [proposal.fromThreadId];
    case 'MOVE': return [proposal.toThreadId];
    case 'DETACH': return [];
    default: return [proposal.threadId];
  }
}

/** The topic the act's evidence item is about. */
function subjectOf(proposal: StewardshipProposal): string {
  switch (proposal.kind) {
    case 'SPLIT': case 'MOVE': case 'DETACH': return proposal.fromThreadId;
    default: return proposal.threadId;
  }
}

/**
 * The references of the act's item: each cited unit with its owner. CONFIRMED needs a route and the reference it confirms
 * (0238), which an answer does not name: the person's words are recorded as what they are at that unit - STATED - and
 * nothing is promoted (CA-06; consolidation's and the interpretation's rule).
 */
function referencesOf(evidence: readonly StewardshipEvidenceRef[]): { cuId: string; owner: EvidenceOwner }[] {
  return evidence.map((ref) => ({ cuId: ref.cuId, owner: ref.owner === 'CONFIRMED' ? 'STATED' : ref.owner }));
}

/** ONE act. Throws only on a programming error (a proposal with no unit of the person: the validator never keeps one). */
export function buildStewardshipAct(input: StewardshipActInput): StewardshipActJson {
  const { proposal, provenance } = input;
  const source = proposal.evidence.find((ref) => ref.speaker === 'USER');
  if (source === undefined) throw new Error('STEWARDSHIP_ACT_WITHOUT_PERSON_EVIDENCE');
  const statement = proposal.kind === 'REDESCRIBE' || proposal.kind === 'SPLIT' ? proposal.statement : null;
  const basis: Record<string, string | null> = {};
  for (const threadId of basisTopicsOf(proposal)) basis[threadId] = input.heads.get(threadId) ?? null;
  const common: ActCommonJson = {
    actId: input.actId ?? randomUUID(),
    kind: proposal.kind,
    author: 'STEWARDSHIP',
    reasonCode: REASON_FOR_SIGNAL[input.signal],
    basis,
    promptVersion: provenance.promptVersion,
    model: provenance.model,
    reasoningEffort: provenance.reasoningEffort,
    ...(input.episodeId === undefined ? {} : { episodeId: input.episodeId }),
    ...(input.episodeId === undefined || input.episodeActBound === undefined ? {} : { episodeActBound: input.episodeActBound }),
    evidence: {
      item: {
        itemId: input.itemId ?? randomUUID(), responsibility: 'STEWARDSHIP', itemClass: proposal.kind === 'MERGE' ? 'IDENTITY' : 'KNOWLEDGE',
        itemKind: ITEM_KIND_OF_ACT[proposal.kind], subjectId: subjectOf(proposal), sessionId: source.sessionId, sourceCuId: source.cuId,
        promptVersion: provenance.promptVersion,
        references: referencesOf(proposal.kind === 'MERGE' ? proposal.evidence.filter((ref) => ref.speaker === 'USER') : proposal.evidence),
      },
      statement,
    },
  };
  const subjects = (cuIds: readonly string[]): StewardshipSubjectJson[] => cuIds.map((cuId) => ({ cuId }));
  switch (proposal.kind) {
    case 'MERGE': return { ...common, kind: 'MERGE', threadId: proposal.threadId, intoThreadId: proposal.intoThreadId };
    case 'REINSTATE': return { ...common, kind: 'REINSTATE', threadId: proposal.threadId };
    case 'RETIRE': return { ...common, kind: 'RETIRE', threadId: proposal.threadId, moves: proposal.moves.map((move) => ({ cuId: move.cuId, toThreadId: move.toThreadId })) };
    case 'SPLIT': return { ...common, kind: 'SPLIT', fromThreadId: proposal.fromThreadId, subjects: subjects(proposal.cuIds), name: proposal.name };
    case 'MOVE': return { ...common, kind: 'MOVE', subjects: subjects(proposal.cuIds), toThreadId: proposal.toThreadId };
    case 'DETACH': return { ...common, kind: 'DETACH', subjects: subjects(proposal.cuIds) };
    case 'RENAME': return { ...common, kind: 'RENAME', threadId: proposal.threadId, name: proposal.name };
    case 'REDESCRIBE': return { ...common, kind: 'REDESCRIBE', threadId: proposal.threadId };
    case 'RELATE': return { ...common, kind: 'RELATE', threadId: proposal.threadId, relatedThreadId: proposal.relatedThreadId, relation: proposal.relation };
  }
}
