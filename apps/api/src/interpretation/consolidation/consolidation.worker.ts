// ISR-01 Stage 2 (WP2.2 / WP2.3, package D) - the scoped consolidation worker.
//
// ONE claimed work row at a time, each exactly this:
//   1. claim (0271: one row, oldest first; the database counts the attempt and ends a row at its bound - never a loop here);
//   2. consent: the read fence (`CognitionGateService.begin`, fail-closed). Not permitted, or the person's consent epoch
//      moved since the row was enqueued -> DISCARDED: nothing is read, nothing is asked;
//   3. ONE shared background permit, asked WITHOUT waiting and never inside the reply's critical window: consolidation
//      yields to the live reply and to the live analysis. No permit -> the claim is released as RETRY;
//   4. the scope's content, as the database releases it (bar, consent and suppression already applied there);
//   5. ONE call of the CONSOLIDATION role, inside the claim's own AI-COST-01 attribution scope;
//   6. proposal-level validation, then each surviving proposal is offered to the database as ONE grounded revision (its
//      evidence item, a gist's statement and the revision, written together or not at all - 0272). The database decides
//      (consent, mode, the bar, a stale basis): a refused proposal costs only itself and leaves nothing behind;
//   7. the row is settled with its cognitive outcome. A provider failure settles FAILED (the database asks again until
//      its bound, then FAILED_OWED).
//
// A RECONCILIATION row differs only in step 6: the verdict and its grounded revisions go through ONE all-or-nothing
// decision (`server_decide_reconciliation_v1`), which refuses a decision made on a world that has moved since (STALE).
// An item left undecided (STILL_OPEN, STALE, a refused revision) is NOT asked again from here - no timer, no retry loop.
// The database offers it again (0275) only when NEW EVIDENCE is committed for its conversation or its topics (or its
// decision was STALE: re-based on the current world first), as a new work row this worker claims like any other; the
// offers of one item are bounded there, and an item that uses them up ends UNRESOLVED with its record - never dropped.
//
// A responsibility the database put on HOLD while the row was in flight (0241: HELD_OWED) is neither a failure nor an
// outcome of the row: the claim is released uncounted (RETRY) and the scan yields. The database offers no row of a held
// person, so nothing loops; an operator's release makes the row claimable again. A person no longer in the new
// architecture at all (NOT_ACTIVE) has the row DISCARDED.
//
// Nothing here logs. Results carry identifiers, counts and content-free codes, never words.

import { createHash, randomUUID } from 'node:crypto';
import { runWithAiUsageAttribution } from '../../ai-usage/ai-usage-attribution';
import type { CognitionWorkPermit } from '../../cognition/cognition.types';
import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import type { CognitiveOutcome, EvidenceOwner } from '../interpretation.types';
import { buildConsolidationRequest } from './brain-consolidation.provider';
import type { ConsolidationBinding, ConsolidationBindingFactory } from './consolidation-binding';
import { validateConsolidation, type ConsolidationEvidenceRef, type ConsolidationRevision, type ValidatedOpenMatter } from './consolidation-validator';
import type { ConsolidationStore, GroundedRevisionWrite, TopicFoundingWrite, WriteAnswer } from './consolidation.repository';
import { EPISODE_BOUNDARY_OFFER_POLICY } from './episode-boundary-offer';
import {
  ConsolidationProviderError,
  REVISING_VERDICTS,
  type ConsolidationProposal,
  type ConsolidationResult,
  type ConsolidationScope,
  type ConsolidationSettleOutcome,
  type ConsolidationWork,
} from './consolidation.types';

export const CONSOLIDATION_WORKER_POLICY = Object.freeze({
  /** The scan that finds work (there is no kick: a row waits at most this long while the worker is idle). */
  scanIntervalMs: 5_000,
  /** Rows one scan takes before it yields to the next (bounds one loop; the queue itself is the database's). */
  drainLimit: 20,
});

export interface ConsolidationWorkerDeps {
  readonly store: ConsolidationStore;
  readonly gate: { begin(userId: string): Promise<CognitionWorkPermit> };
  readonly permits: BackgroundPermitGate;
  readonly createBinding: ConsolidationBindingFactory;
  readonly observe?: (result: ConsolidationResult) => void;
  /**
   * D-4: offers the episodes that have ENDED since the last ask (`episode-boundary-offer.ts`; never throws). Asked from
   * this worker's own scan, at most once per EPISODE_BOUNDARY_OFFER_POLICY.intervalMs; absent, nothing is offered here.
   */
  readonly offerEndedEpisodes?: () => Promise<unknown>;
}

const CODE = /^[A-Z][A-Z0-9_]{2,63}$/u;
const codeOf = (value: unknown, fallback: string): string => (typeof value === 'string' && CODE.test(value) ? value : fallback);
const ITEM_KIND = Object.freeze({ NAME: 'TOPIC_NAME', GIST: 'TOPIC_GIST', RELATION: 'TOPIC_RELATION', REATTRIBUTION: 'UNIT_ATTRIBUTION' } as const);

/**
 * The references of an evidence item: the whole unit with its owner. CONFIRMED needs a route and the earlier reference it
 * confirms (0238); a consolidation names neither, so the person's own words are recorded as what they are at that unit -
 * STATED - and nothing is promoted (CA-06 "reuse does not promote"). The same rule as the interpretation's writer.
 */
function referencesOf(refs: readonly ConsolidationEvidenceRef[]): { cuId: string; owner: EvidenceOwner }[] {
  return refs.map((ref) => ({ cuId: ref.cuId, owner: ref.owner === 'CONFIRMED' ? 'STATED' : ref.owner }));
}

export class ConsolidationWorker {
  private binding: ConsolidationBinding | null = null;
  private timer: NodeJS.Timeout | null = null;
  private draining: Promise<void> | null = null;
  private stopped = false;
  private episodesOfferedAt: number | null = null;

  constructor(private readonly deps: ConsolidationWorkerDeps) {}

  start(): void {
    if (this.timer !== null || this.stopped) return;
    this.timer = setInterval(() => { void this.drain(); }, CONSOLIDATION_WORKER_POLICY.scanIntervalMs);
    this.timer.unref?.();
    void this.drain();
  }

  /** Stops scanning and waits for the row in flight (it is settled, or its lease lapses; nothing is lost). */
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    await this.draining;
  }

  /** One scan: rows one at a time until none may run now, the bound of one loop, or a row that had to yield. Never throws. */
  drain(): Promise<void> {
    if (this.draining === null) {
      this.draining = this.drainOnce().finally(() => { this.draining = null; });
    }
    return this.draining;
  }

  private async drainOnce(): Promise<void> {
    // D-4: before the rows, the episodes that ended with no further message are offered (they become ordinary rows).
    const offer = this.deps.offerEndedEpisodes;
    if (offer !== undefined && !this.stopped
        && (this.episodesOfferedAt === null || Date.now() - this.episodesOfferedAt >= EPISODE_BOUNDARY_OFFER_POLICY.intervalMs)) {
      this.episodesOfferedAt = Date.now();
      await offer().catch(() => undefined);
    }
    for (let taken = 0; taken < CONSOLIDATION_WORKER_POLICY.drainLimit && !this.stopped; taken += 1) {
      let result: ConsolidationResult | null;
      try {
        result = await this.processOne();
      } catch {
        // A claim or settlement that failed in transport: the row's lease lapses and a later scan claims it again.
        return;
      }
      // No row, or no capacity now: the next scan asks again (a RETRY row would otherwise be claimed in a tight loop).
      if (result === null || result.settled === 'RETRY') return;
    }
  }

  /** Claims and processes ONE work row; null when none may run now. Exported for the proofs. */
  async processOne(): Promise<ConsolidationResult | null> {
    const token = randomUUID();
    const work = await this.deps.store.claim(token);
    if (work === null) return null;
    const result = await this.process(work, token);
    try {
      this.deps.observe?.(result);
    } catch {
      // An observer never changes the work.
    }
    return result;
  }

  private async process(work: ConsolidationWork, token: string): Promise<ConsolidationResult> {
    const settle = async (outcome: ConsolidationSettleOutcome, cognitiveOutcome: CognitiveOutcome | null, applied = 0, refused: readonly string[] = []): Promise<ConsolidationResult> => {
      const settled = await this.deps.store.settle(work, token, outcome, cognitiveOutcome);
      // The database's own word wins where it says more than the request did: a FAILED at the attempt bound is FAILED_OWED
      // (terminal), and a claim no longer held settled nothing.
      return { workId: work.workId, settled: settled === 'NOT_HOLDER' || settled === 'FAILED_OWED' ? settled : outcome, cognitiveOutcome, applied, refused };
    };

    const consent = await this.deps.gate.begin(work.userId);
    if (!consent.permitted || consent.epoch !== work.consentEpoch) return settle('DISCARDED', null);

    const permit = await this.deps.permits.acquire(work.userId, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: true, maxWaitMs: 0 });
    if (permit === null) return settle('RETRY', null);
    try {
      const scope = await this.deps.store.readScope(work, token);
      if (scope === null) return { workId: work.workId, settled: 'NOT_HOLDER', cognitiveOutcome: null, applied: 0, refused: [] };
      // Nothing the database may release for this scope: there is nothing to look back on, and nothing is asked.
      if (scope.units.length === 0) return settle('DONE', 'UNDERSTOOD_NOTHING_NEW');

      const request = buildConsolidationRequest(work, scope);
      let binding: ConsolidationBinding;
      let proposal: ConsolidationProposal;
      try {
        binding = this.binding ??= this.deps.createBinding();
        proposal = await runWithAiUsageAttribution(
          { userId: work.userId, ...(work.sessionId === null ? {} : { sessionId: work.sessionId }) },
          () => binding.provider.consolidate(request),
        );
      } catch (error) {
        // A consent refusal sent nothing and is no failure of the provider (ISR-01 G2 Closure, decisions §3).
        if (error instanceof ConsolidationProviderError && error.code === 'PROVIDER_NOT_COVERED') return settle('DISCARDED', null);
        return settle('FAILED', 'FAILED_OWED');
      }
      const validated = validateConsolidation(proposal, request);
      if (validated.outcome === 'REJECTED') return settle('FAILED', 'FAILED_OWED');

      const refused: string[] = validated.rejections.map((rejection) => rejection.code);
      const provenance = { promptVersion: binding.promptVersion, model: binding.providerModel, reasoningEffort: binding.reasoningEffort };
      const heads = await this.headsOf(work, scope, validated.revisions);
      let applied = 0;

      if (work.scopeKind === 'RECONCILIATION') {
        const verdict = validated.verdict ?? 'STILL_OPEN';
        const revisions: GroundedRevisionWrite[] = [];
        for (const revision of validated.revisions) {
          const prepared = this.prepare(revision, 'RECONCILIATION', verdict, heads, provenance);
          if (typeof prepared === 'string') { refused.push(prepared); continue; }
          revisions.push(prepared);
          // One decision is all-or-nothing in the database: a later revision of the same topic rests on this one.
          heads.set(prepared.revision.threadId, prepared.revision.revisionId);
        }
        // 0287 (Modified Option B): a topic the live reading named without a reference may be established by the decision,
        // through the ONE canonical establishment (0278), inside the decision's all-or-none - never beside it.
        const establish = validated.openMatters.flatMap((matter) => {
          const source = matter.evidenceRefs[0];
          const references = referencesOf(matter.evidenceRefs);
          if (matter.establish === null || source === undefined || references.length === 0) return [];
          return [{
            item: { itemId: topicFoundingItemId(work.userId, source.cuId), responsibility: 'CONSOLIDATION' as const, itemKind: 'TOPIC_ESTABLISHMENT', subjectId: null,
              sessionId: source.sessionId, sourceCuId: source.cuId, promptVersion: provenance.promptVersion, references },
            statement: matter.gist, writes: foundingWrites(matter, matter.establish.name, references, provenance),
          }];
        });
        // A verdict that changes something, none of whose changes could be prepared, decides nothing.
        const decided = REVISING_VERDICTS.includes(verdict) && revisions.length === 0 && establish.length === 0 ? 'STILL_OPEN' : verdict;
        let answer: WriteAnswer;
        try {
          answer = await this.deps.store.decideReconciliation(work.userId, work.scopeId, token, decided === verdict
            ? { verdict: decided, reasonCode: decided, revisions, ...(establish.length > 0 ? { establish } : {}) }
            : { verdict: decided, reasonCode: decided, revisions: [] });
        } catch {
          return settle('FAILED', 'FAILED_OWED', 0, refused);
        }
        if (answer.outcome === 'HELD_OWED') return settle('RETRY', null, 0, refused);
        if (answer.outcome === 'NOT_ACTIVE') return settle('DISCARDED', null, 0, refused);
        if (answer.outcome === 'APPLIED') applied = decided === verdict ? revisions.length + establish.length : 0;
        // STALE (the world moved since the detection: 0272 names why in the reason), STILL_OPEN (a revision of the decision
        // was refused), DISCARDED (consent, suppression): nothing of the decision was written; the item is not decided.
        // The settlement below is where the database looks at it again (0275): STALE is re-based and offered once more,
        // an open item waits for new evidence, an exhausted one ends UNRESOLVED.
        else if (answer.outcome !== 'NO_CHANGE' && answer.outcome !== 'SHADOW_ONLY') refused.push(codeOf(answer.reasonCode ?? answer.outcome, 'RECONCILIATION_NOT_APPLIED'));
        const open = decided === 'STILL_OPEN' || (answer.outcome !== 'APPLIED' && answer.outcome !== 'NO_CHANGE' && answer.outcome !== 'SHADOW_ONLY');
        return settle('DONE', open ? 'NOT_YET_CLEAR' : refused.length > 0 ? 'PARTLY_UNDERSTOOD' : applied > 0 ? 'KNOWLEDGE_CHANGED' : 'UNDERSTOOD_NOTHING_NEW', applied, refused);
      }

      for (const revision of validated.revisions) {
        const prepared = this.prepare(revision, 'CONSOLIDATION', 'CONSOLIDATED', heads, provenance);
        if (typeof prepared === 'string') { refused.push(prepared); continue; }
        let answer: WriteAnswer;
        try {
          answer = await this.deps.store.recordGroundedRevision(work.userId, prepared);
        } catch {
          refused.push('KNOWLEDGE_WRITE_UNAVAILABLE');
          continue;
        }
        if (answer.outcome === 'HELD_OWED') return settle('RETRY', null, applied, refused);
        if (answer.outcome === 'NOT_ACTIVE') return settle('DISCARDED', null, applied, refused);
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
            founded = await this.deps.store.establishTopic(work.userId, {
              itemId: topicFoundingItemId(work.userId, source.cuId), responsibility: 'CONSOLIDATION', itemKind: 'TOPIC_ESTABLISHMENT', subjectId: null,
              sessionId: source.sessionId, sourceCuId: source.cuId, promptVersion: provenance.promptVersion, references,
            }, matter.gist, foundingWrites(matter, matter.establish.name, references, provenance));
          } catch {
            refused.push('KNOWLEDGE_WRITE_UNAVAILABLE');
          }
          if (founded !== null) {
            if (founded.outcome === 'HELD_OWED') return settle('RETRY', null, applied, refused);
            if (founded.outcome === 'NOT_ACTIVE') return settle('DISCARDED', null, applied, refused);
            if (founded.outcome === 'APPLIED') { applied += 1; continue; }
            if (founded.outcome === 'NO_CHANGE' || founded.outcome === 'SHADOW_ONLY') continue;
            refused.push(codeOf(founded.reasonCode ?? founded.outcome, 'TOPIC_NOT_ESTABLISHED'));
          }
        }
        try {
          answer = await this.deps.store.recordOpenMatter(work.userId, {
            itemId: openMatterItemId(work.userId, source.cuId), responsibility: 'CONSOLIDATION', itemKind: 'OPEN_MATTER', subjectId: null,
            sessionId: source.sessionId, sourceCuId: source.cuId, promptVersion: provenance.promptVersion, references,
          }, matter.gist);
        } catch {
          refused.push('KNOWLEDGE_WRITE_UNAVAILABLE');
          continue;
        }
        if (answer.outcome === 'HELD_OWED') return settle('RETRY', null, applied, refused);
        if (answer.outcome === 'NOT_ACTIVE') return settle('DISCARDED', null, applied, refused);
        if (answer.outcome === 'APPLIED') applied += 1;
        else if (answer.outcome !== 'NO_CHANGE' && answer.outcome !== 'SHADOW_ONLY') refused.push(codeOf(answer.reasonCode ?? answer.outcome, 'OPEN_MATTER_NOT_RECORDED'));
      }
      return settle('DONE', refused.length > 0 ? 'PARTLY_UNDERSTOOD' : applied > 0 ? 'KNOWLEDGE_CHANGED' : 'UNDERSTOOD_NOTHING_NEW', applied, refused);
    } finally {
      await permit.release().catch(() => undefined);
    }
  }

  /**
   * The ledger head of every topic a revision will rest on (0242: a revision's basis must BE the head). The scope read's
   * own statement of a head wins; a topic it did not state a head for is read once through the server's topic reader.
   */
  private async headsOf(work: ConsolidationWork, scope: ConsolidationScope, revisions: readonly ConsolidationRevision[]): Promise<Map<string, string | null>> {
    const heads = new Map<string, string | null>();
    for (const topic of [...(scope.topic === null ? [] : [scope.topic]), ...scope.others]) {
      if (topic.headRevisionId !== undefined) heads.set(topic.threadId, topic.headRevisionId);
    }
    // A unit moved to no topic is written in the ledger of the topic it LEAVES (9.3): that topic's head is its basis.
    const ledgerOf = (revision: ConsolidationRevision): string | null => revision.threadId ?? (revision.kind === 'REATTRIBUTION' ? revision.fromThreadId : null);
    if (revisions.some((revision) => { const threadId = ledgerOf(revision); return threadId !== null && !heads.has(threadId); })) {
      for (const [threadId, head] of await this.deps.store.readHeads(work.userId, work.sessionId)) {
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
  private prepare(
    revision: ConsolidationRevision, author: 'CONSOLIDATION' | 'RECONCILIATION', reasonCode: string,
    heads: ReadonlyMap<string, string | null>, provenance: { promptVersion: string; model: string; reasoningEffort: string },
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
function foundingWrites(
  matter: ValidatedOpenMatter, name: string, references: readonly { cuId: string; owner: EvidenceOwner }[],
  provenance: { promptVersion: string; model: string; reasoningEffort: string },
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
