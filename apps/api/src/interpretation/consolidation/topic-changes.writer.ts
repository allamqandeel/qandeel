// ISR-01 (WP2.2, package D; one path since Stage 6A, WP6A.1) - changes of topics made after the fact, offered to the database one by one.
//
// Each surviving proposal is ONE grounded revision (its evidence item, a gist's statement and the revision, written together or not at all -
// 0272), or one matter that becomes a topic (0278). The database decides (consent, mode, the bar, a stale basis): a refused proposal costs
// only itself and leaves nothing behind. A responsibility put on HOLD meanwhile is neither a failure nor an outcome: the work is asked
// for again (RETRY). Nothing here logs: results carry counts and content-free codes, never words.

import { createHash, randomUUID } from 'node:crypto';
import type { EvidenceOwner } from '../interpretation.types';
import { validateConsolidation, type ConsolidationEvidenceRef, type ConsolidationRevision, type ValidatedOpenMatter } from './consolidation-validator';
import type { ConsolidationStore, GroundedRevisionWrite, TopicFoundingWrite, WriteAnswer } from './consolidation.repository';
import type { ConsolidationProposal, ConsolidationRequest, ConsolidationScope } from './consolidation.types';

export interface Provenance { readonly promptVersion: string; readonly model: string; readonly reasoningEffort: string }
export interface TopicChangesResult { readonly settled: 'DONE' | 'RETRY' | 'DISCARDED' | 'FAILED'; readonly applied: number; readonly refused: readonly string[] }

const CODE = /^[A-Z][A-Z0-9_]{2,63}$/u;
export const codeOf = (value: unknown, fallback: string): string => (typeof value === 'string' && CODE.test(value) ? value : fallback);
const ITEM_KIND = Object.freeze({ NAME: 'TOPIC_NAME', GIST: 'TOPIC_GIST', RELATION: 'TOPIC_RELATION', REATTRIBUTION: 'UNIT_ATTRIBUTION' } as const);

/**
 * The references of an evidence item: the whole unit with its owner. CONFIRMED needs a route and the earlier reference it
 * confirms (0238); a consolidation names neither, so the person's own words are recorded as what they are at that unit -
 * STATED - and nothing is promoted (CA-06 "reuse does not promote"). The same rule as the interpretation's writer.
 */
export function referencesOf(refs: readonly ConsolidationEvidenceRef[]): { cuId: string; owner: EvidenceOwner }[] {
  return refs.map((ref) => ({ cuId: ref.cuId, owner: ref.owner === 'CONFIRMED' ? 'STATED' : ref.owner }));
}

/** Validates one proposal over one scope and offers every change that stands. FAILED: the proposal is no proposal at all. */
export async function applyTopicChanges(
  deps: { readonly store: Pick<ConsolidationStore, 'readHeads' | 'recordGroundedRevision' | 'recordOpenMatter' | 'establishTopic'> },
  work: { readonly userId: string; readonly sessionId: string }, scope: ConsolidationScope, request: ConsolidationRequest, proposal: ConsolidationProposal, provenance: Provenance,
): Promise<TopicChangesResult> {
  const validated = validateConsolidation(proposal, request);
  if (validated.outcome === 'REJECTED') return { settled: 'FAILED', applied: 0, refused: [] };
  const refused: string[] = validated.rejections.map((rejection) => rejection.code);
  const heads = await headsOf(deps.store, work, scope, validated.revisions);
  let applied = 0;
  for (const revision of validated.revisions) {
    const prepared = prepareRevision(revision, 'CONSOLIDATION', 'CONSOLIDATED', heads, provenance);
    if (typeof prepared === 'string') { refused.push(prepared); continue; }
    let answer: WriteAnswer;
    try {
      answer = await deps.store.recordGroundedRevision(work.userId, prepared);
    } catch {
      refused.push('KNOWLEDGE_WRITE_UNAVAILABLE');
      continue;
    }
    if (answer.outcome === 'HELD_OWED') return { settled: 'RETRY', applied, refused };
    if (answer.outcome === 'NOT_ACTIVE') return { settled: 'DISCARDED', applied, refused };
    if (answer.outcome === 'SHADOW_ONLY') continue;
    if (answer.outcome !== 'APPLIED') { refused.push(codeOf(answer.reasonCode ?? answer.outcome, 'REVISION_NOT_APPLIED')); continue; }
    heads.set(prepared.revision.threadId, prepared.revision.revisionId);
    applied += 1;
  }
  // P-5: matters recognised outside every topic. One item per matter, identified by the unit that first tells it, so a
  // later consolidation of the same units records nothing twice. It establishes nothing: the interpretation is shown
  // it, and the existing establishment authority decides at a unit the person says.
  for (const matter of validated.openMatters) {
    const source = matter.evidenceRefs[0];
    const references = referencesOf(matter.evidenceRefs);
    if (source === undefined || references.length === 0) continue;
    let answer: WriteAnswer;
    // D-2: a matter consolidation judges a topic already is established now, through the existing authorities (0278),
    // with no conversation anchor (D-3: no earlier instant of any conversation shows it). A refusal leaves nothing of
    // it and the matter is kept as an open matter instead, so nothing the person told is lost.
    if (matter.establish !== null) {
      let founded: WriteAnswer | null = null;
      try {
        founded = await deps.store.establishTopic(work.userId, {
          itemId: topicFoundingItemId(work.userId, source.cuId), responsibility: 'CONSOLIDATION', itemKind: 'TOPIC_ESTABLISHMENT', subjectId: null,
          sessionId: source.sessionId, sourceCuId: source.cuId, promptVersion: provenance.promptVersion, references,
        }, matter.gist, foundingWrites(matter, matter.establish.name, references, provenance));
      } catch {
        refused.push('KNOWLEDGE_WRITE_UNAVAILABLE');
      }
      if (founded !== null) {
        if (founded.outcome === 'HELD_OWED') return { settled: 'RETRY', applied, refused };
        if (founded.outcome === 'NOT_ACTIVE') return { settled: 'DISCARDED', applied, refused };
        if (founded.outcome === 'APPLIED') { applied += 1; continue; }
        if (founded.outcome === 'NO_CHANGE' || founded.outcome === 'SHADOW_ONLY') continue;
        refused.push(codeOf(founded.reasonCode ?? founded.outcome, 'TOPIC_NOT_ESTABLISHED'));
      }
    }
    try {
      answer = await deps.store.recordOpenMatter(work.userId, {
        itemId: openMatterItemId(work.userId, source.cuId), responsibility: 'CONSOLIDATION', itemKind: 'OPEN_MATTER', subjectId: null,
        sessionId: source.sessionId, sourceCuId: source.cuId, promptVersion: provenance.promptVersion, references,
      }, matter.gist);
    } catch {
      refused.push('KNOWLEDGE_WRITE_UNAVAILABLE');
      continue;
    }
    if (answer.outcome === 'HELD_OWED') return { settled: 'RETRY', applied, refused };
    if (answer.outcome === 'NOT_ACTIVE') return { settled: 'DISCARDED', applied, refused };
    if (answer.outcome === 'APPLIED') applied += 1;
    else if (answer.outcome !== 'NO_CHANGE' && answer.outcome !== 'SHADOW_ONLY') refused.push(codeOf(answer.reasonCode ?? answer.outcome, 'OPEN_MATTER_NOT_RECORDED'));
  }
  return { settled: 'DONE', applied, refused };
}

/**
 * The ledger head of every topic a revision will rest on (0242: a revision's basis must BE the head). The scope read's
 * own statement of a head wins; a topic it did not state a head for is read once through the server's topic reader.
 */
export async function headsOf(store: Pick<ConsolidationStore, 'readHeads'>, work: { readonly userId: string; readonly sessionId: string }, scope: ConsolidationScope, revisions: readonly ConsolidationRevision[]): Promise<Map<string, string | null>> {
  const heads = new Map<string, string | null>();
  for (const topic of scope.topics) {
    if (topic.headRevisionId !== undefined) heads.set(topic.threadId, topic.headRevisionId);
  }
  // A unit moved to no topic is written in the ledger of the topic it LEAVES (9.3): that topic's head is its basis.
  const ledgerOf = (revision: ConsolidationRevision): string | null => revision.threadId ?? (revision.kind === 'REATTRIBUTION' ? revision.fromThreadId : null);
  if (revisions.some((revision) => { const threadId = ledgerOf(revision); return threadId !== null && !heads.has(threadId); })) {
    for (const [threadId, head] of await store.readHeads(work.userId, work.sessionId)) {
      if (!heads.has(threadId)) heads.set(threadId, head);
    }
  }
  return heads;
}

/**
 * Shapes ONE grounded revision - the evidence item, a gist's statement and the revision - without writing anything
 * (9.4: the database writes the three together or none). Answers a content-free code for a proposal that has no
 * evidence to rest on.
 *
 * 9.3: a unit moved to NO topic is a REATTRIBUTION in the ledger of the topic it LEAVES, marked `detached`: from that
 * revision's instant on the unit belongs to no topic (never earlier - Replay as-of an earlier instant is unchanged). It
 * rests on the person's own units only (the validator kept nothing else for it).
 */
export function prepareRevision(
  revision: ConsolidationRevision, author: 'CONSOLIDATION' | 'RECONCILIATION', reasonCode: string,
  heads: ReadonlyMap<string, string | null>, provenance: Provenance,
): GroundedRevisionWrite | string {
  const detached = revision.kind === 'REATTRIBUTION' && revision.threadId === null;
  const threadId = revision.threadId ?? (revision.kind === 'REATTRIBUTION' ? revision.fromThreadId : null);
  // A unit of no topic "moved to no topic" proposes nothing (the validator never keeps it); there is no ledger for it.
  if (threadId === null) return 'REATTRIBUTION_WITHOUT_TOPIC';
  const references = referencesOf(revision.evidenceRefs);
  const source = revision.kind === 'REATTRIBUTION'
    ? { cuId: revision.cuId, sessionId: revision.sessionId }
    : revision.evidenceRefs.find((ref) => ref.speaker === 'USER') ?? null;
  if (references.length === 0 || source === null) return 'KNOWLEDGE_WITHOUT_EVIDENCE';
  const itemId = randomUUID();
  return {
    item: { itemId, responsibility: author, itemKind: ITEM_KIND[revision.kind], subjectId: threadId,
      sessionId: source.sessionId, sourceCuId: source.cuId, promptVersion: provenance.promptVersion, references },
    statement: revision.kind === 'GIST' ? revision.text : null,
    revision: {
      revisionId: randomUUID(), kind: revision.kind, author, reasonCode, threadId,
      ...(revision.kind === 'NAME' ? { nameText: revision.text } : {}),
      ...(revision.kind === 'RELATION' ? { relatedThreadId: revision.relatedThreadId, relation: revision.relation } : {}),
      ...(revision.kind === 'REATTRIBUTION' ? { subjectCuId: revision.cuId } : {}),
      ...(detached ? { detached: true as const } : {}),
      basisRevisionId: heads.get(threadId) ?? null, evidenceItemId: itemId,
      // D-3: consolidation works after the fact, outside every conversation's own analysis. Its revisions carry no
      // conversation anchor, so 0242 bounds them in EVERY conversation to positions after the one reached now: the current
      // understanding moves, no earlier instant of a conversation's Replay does. A reconciliation decides inside its own
      // decision and keeps its anchor.
      ...(author === 'CONSOLIDATION' ? {} : { sessionId: source.sessionId, sourceCuId: source.cuId }), ...provenance,
    },
  };
}

/** The founding item of a topic established at consolidation: stable from the person and the unit that first tells the matter. */
export function topicFoundingItemId(userId: string, cuId: string): string {
  const hex = createHash('sha256').update(`isr-01:topic-founding:${userId}:${cuId}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * The founding revisions of a topic established at consolidation, in ledger order: its first name, its gist, then each of
 * the person's units that tell it. Each rests on the one before (0242: a revision's basis is the head). None carries a
 * conversation anchor (D-3): 0242 bounds each, in every conversation, to positions after the one reached now.
 */
export function foundingWrites(
  matter: ValidatedOpenMatter, name: string, references: readonly { cuId: string; owner: EvidenceOwner }[],
  provenance: Provenance,
): TopicFoundingWrite[] {
  const source = matter.evidenceRefs[0];
  const writes: TopicFoundingWrite[] = [];
  let head: string | null = null;
  const add = (kind: 'NAME' | 'GIST' | 'REATTRIBUTION', extra: { nameText?: string; subjectCuId?: string }, statement: string | null, sessionId: string, cuId: string): void => {
    const revisionId = randomUUID();
    writes.push({
      item: { itemId: randomUUID(), responsibility: 'CONSOLIDATION', itemKind: ITEM_KIND[kind], subjectId: null, sessionId, sourceCuId: cuId, promptVersion: provenance.promptVersion, references: [...references] },
      statement,
      revision: { revisionId, kind, author: 'CONSOLIDATION', reasonCode: 'CONSOLIDATED', ...extra, basisRevisionId: head, ...provenance },
    });
    head = revisionId;
  };
  add('NAME', { nameText: name }, null, source.sessionId, source.cuId);
  add('GIST', {}, matter.gist, source.sessionId, source.cuId);
  for (const ref of matter.evidenceRefs) if (ref.speaker === 'USER') add('REATTRIBUTION', { subjectCuId: ref.cuId }, null, ref.sessionId, ref.cuId);
  return writes;
}

/** The one evidence item of an open matter: a stable identity from the person and the unit that first tells it. */
export function openMatterItemId(userId: string, cuId: string): string {
  const hex = createHash('sha256').update(`isr-01:open-matter:${userId}:${cuId}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
