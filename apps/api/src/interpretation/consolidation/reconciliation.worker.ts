// ISR-01 Stage 6A (WP6A.1, amendment A4; from the Stage 2 consolidation worker, WP2.3) - the disagreements of a call, judged together.
//
// While a person speaks, a listener keeps a provisional reading (live attention); when Read has finished with the call, the database offers
// every message on which the two differ, all of one call at once (0304). One round:
//   1. consent: the read fence (`CognitionGateService.begin`, fail-closed). Not permitted, or the person's consent epoch moved since -> DISCARDED;
//   2. ONE shared background permit, asked WITHOUT waiting and never inside the reply's critical window: no permit -> RETRY, uncounted;
//   3. the material, read once for all of them, as the database releases it (bar, consent and suppression already applied there);
//   4. ONE call of the CONSOLIDATION role for all of them. One request is the preference, not a ceiling: a call with more to decide than one
//      answer has room for, or an answer that came back unusable or without one of them, is asked in parts;
//   5. each disagreement gets its own all-or-nothing decision (`server_decide_reconciliation_v1`), which refuses one made on a world that has
//      moved since it was read. A change several of them need is made once and shared;
//   6. the rows are settled together. One without a decision is FAILED and asked again within its bound; one left open is offered again by the
//      database when something new is said (0275), and an exhausted one ends with its record - never dropped.
//
// Nothing here logs. Results carry identifiers, counts and content-free codes, never words.

import { randomUUID } from 'node:crypto';
import { runWithAiUsageAttribution } from '../../ai-usage/ai-usage-attribution';
import type { CognitionWorkPermit } from '../../cognition/cognition.types';
import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import type { CognitiveOutcome } from '../interpretation.types';
import { buildReconciliationRequest } from './brain-consolidation.provider';
import type { ConsolidationBinding, ConsolidationBindingFactory } from './consolidation-binding';
import { validateConsolidation } from './consolidation-validator';
import type { CallReconciliationSettlement, ConsolidationStore, GroundedRevisionWrite, WriteAnswer } from './consolidation.repository';
import { ConsolidationProviderError, REVISING_VERDICTS, type CallDisagreement, type ConsolidationScope, type DisagreementProposal, type ReconciliationVerdict } from './consolidation.types';
import { codeOf, foundingWrites, headsOf, prepareRevision, referencesOf, topicFoundingItemId, type Provenance } from './topic-changes.writer';

export const RECONCILIATION_WORKER_POLICY = Object.freeze({
  /** The scan that finds work: a call is offered at most this long after it was read. */
  scanIntervalMs: 5_000,
  /** Calls one scan takes before it yields to the next. */
  drainLimit: 20,
  /** What one decision may need of an answer, with its thinking; the answer's room divided by it is what one request asks at most. */
  answerTokensEach: 800,
  /** Within the lease of the claim (0271: 120 s): after this long no further request of the same claim begins. */
  askUntilMs: 60_000,
});

export interface ReconciliationResult {
  readonly callId: string;
  readonly requests: number;
  readonly items: readonly { readonly itemId: string; readonly outcome: CallReconciliationSettlement['outcome']; readonly cognitiveOutcome: CognitiveOutcome | null; readonly applied: number; readonly refused: readonly string[] }[];
}
export interface ReconciliationWorkerDeps {
  readonly store: Pick<ConsolidationStore, 'claimCall' | 'readCall' | 'readHeads' | 'decideReconciliation' | 'settleCall'>;
  readonly gate: { begin(userId: string): Promise<CognitionWorkPermit> };
  readonly permits: BackgroundPermitGate;
  readonly createBinding: ConsolidationBindingFactory;
  readonly observe?: (result: ReconciliationResult) => void;
}

type Settled = Omit<ReconciliationResult['items'][number], 'itemId'>;
const settledAs = (outcome: Settled['outcome'], cognitiveOutcome: CognitiveOutcome | null = null, applied = 0, refused: readonly string[] = []): Settled => ({ outcome, cognitiveOutcome, applied, refused });
const FAILED = settledAs('FAILED', 'FAILED_OWED');

export class ReconciliationWorker {
  private binding: ConsolidationBinding | null = null;
  private timer: NodeJS.Timeout | null = null;
  private draining: Promise<void> | null = null;
  private stopped = false;

  constructor(private readonly deps: ReconciliationWorkerDeps) {}

  start(): void {
    if (this.timer !== null || this.stopped) return;
    this.timer = setInterval(() => { void this.drain(); }, RECONCILIATION_WORKER_POLICY.scanIntervalMs);
    this.timer.unref?.();
    void this.drain();
  }

  /** Stops scanning and waits for the call in flight (it is settled, or its lease lapses; nothing is lost). */
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    await this.draining;
  }

  /** One scan. Never throws: a claim or a settlement that failed in transport lapses with its lease and is claimed again. */
  drain(): Promise<void> {
    this.draining ??= (async () => {
      for (let taken = 0; taken < RECONCILIATION_WORKER_POLICY.drainLimit && !this.stopped; taken += 1) {
        const result = await this.processOne();
        if (result === null || result.items.some((item) => item.outcome === 'RETRY')) return;
      }
    })().catch(() => undefined).finally(() => { this.draining = null; });
    return this.draining;
  }

  /** Claims and settles the disagreements of ONE call; null when none may run now. */
  async processOne(): Promise<ReconciliationResult | null> {
    const token = randomUUID();
    const work = await this.deps.store.claimCall(token);
    if (work === null) return null;
    const settled = new Map<string, Settled>();
    let requests = 0;
    const all = (value: Settled): void => { for (const item of work.items) if (!settled.has(item.itemId)) settled.set(item.itemId, value); };
    const consent = await this.deps.gate.begin(work.userId);
    if (!consent.permitted || consent.epoch !== work.epoch) all(settledAs('DISCARDED'));
    else {
      const permit = await this.deps.permits.acquire(work.userId, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: true, maxWaitMs: 0 });
      if (permit === null) all(settledAs('RETRY'));
      else {
        try {
          const read = await this.deps.store.readCall(work, token);
          if (read === null) all(settledAs('DISCARDED'));
          // Nothing the database may release: there is nothing to look back on, and nothing is asked.
          else if (read.scope.units.length === 0) all(settledAs('DONE', 'UNDERSTOOD_NOTHING_NEW'));
          else requests = await this.judge(work, token, read.scope, read.disagreements, settled);
        } finally {
          await permit.release().catch(() => undefined);
        }
        all(FAILED);
      }
    }
    await this.deps.store.settleCall(work.userId, token, work.items.map((item) => { const { outcome, cognitiveOutcome } = settled.get(item.itemId) as Settled; return { workId: item.workId, outcome, cognitiveOutcome }; }));
    const result = { callId: work.callId, requests, items: work.items.map((item) => ({ itemId: item.itemId, ...(settled.get(item.itemId) as Settled) })) };
    try { this.deps.observe?.(result); } catch { /* an observer never changes the work */ }
    return result;
  }

  private async judge(
    work: { readonly userId: string; readonly sessionId: string; readonly epoch: number }, token: string, scope: ConsolidationScope, disagreements: readonly CallDisagreement[], settled: Map<string, Settled>,
  ): Promise<number> {
    const until = Date.now() + RECONCILIATION_WORKER_POLICY.askUntilMs;
    const world: World = { scope, heads: new Map(), movedBy: new Map() };
    let requests = 0;
    let binding: ConsolidationBinding;
    try { binding = this.binding ??= this.deps.createBinding(); } catch { return requests; }
    const room = Math.max(1, Math.floor(binding.maxOutputTokens / RECONCILIATION_WORKER_POLICY.answerTokensEach));
    const waiting: (readonly CallDisagreement[])[] = [];
    for (let at = 0; at < disagreements.length; at += room) waiting.push(disagreements.slice(at, at + room));
    while (waiting.length > 0 && Date.now() < until) {
      const group = waiting.shift() as readonly CallDisagreement[];
      const request = buildReconciliationRequest(world.scope, group);
      let decisions: readonly DisagreementProposal[];
      requests += 1;
      try {
        decisions = await runWithAiUsageAttribution({ userId: work.userId, sessionId: work.sessionId, knowledgeEpoch: work.epoch }, () => binding.provider.reconcile(request));
      } catch (error) {
        const code = error instanceof ConsolidationProviderError ? error.code : null;
        // A consent refusal sent nothing and is no failure of the provider (ISR-01 G2 Closure, decisions 3).
        if (code === 'PROVIDER_NOT_COVERED') { for (const item of group) settled.set(item.itemId, settledAs('DISCARDED')); continue; }
        if (code !== 'INVALID_STRUCTURED_OUTPUT' || group.length === 1) continue;
        waiting.unshift(...halves(group));
        continue;
      }
      const byRef = new Map<string, DisagreementProposal>();
      for (const entry of decisions) if (entry !== null && typeof entry === 'object' && typeof entry.disagreement === 'string' && !byRef.has(entry.disagreement)) byRef.set(entry.disagreement, entry);
      const itemOf = new Map(request.disagreements.map((entry, at) => [entry.ref, group[at]]));
      const missing = [...itemOf].filter(([ref]) => !byRef.has(ref)).map(([, item]) => item);
      if (missing.length === group.length && group.length > 1) waiting.unshift(...halves(group));
      else if (missing.length > 0 && missing.length < group.length) waiting.unshift(missing);
      // The decisions that make a change first; then those that rest on one of them.
      const rests = (entry: DisagreementProposal): boolean => typeof entry.settledWith === 'string' && itemOf.has(entry.settledWith) && entry.settledWith !== entry.disagreement;
      const answered = [...byRef.values()].filter((entry) => itemOf.has(entry.disagreement));
      for (const entry of [...answered.filter((e) => !rests(e)), ...answered.filter(rests)]) {
        const item = itemOf.get(entry.disagreement) as CallDisagreement;
        const outcome = await this.decide(work, token, item, entry, rests(entry) ? (itemOf.get(entry.settledWith as string) as CallDisagreement).itemId : null, world, group,
          { promptVersion: binding.promptVersion, model: binding.providerModel, reasoningEffort: binding.reasoningEffort });
        settled.set(item.itemId, outcome);
      }
    }
    return requests;
  }

  private async decide(
    work: { readonly userId: string; readonly sessionId: string }, token: string, item: CallDisagreement, proposal: DisagreementProposal, restsOn: string | null, world: World,
    group: readonly CallDisagreement[], provenance: Provenance,
  ): Promise<Settled> {
    // The world as the decisions before this one left it.
    const validated = validateConsolidation({ ...proposal, openMatters: proposal.openMatters ?? [] }, buildReconciliationRequest(world.scope, group));
    if (validated.outcome === 'REJECTED') return FAILED;
    let refused: string[] = validated.rejections.map((rejection) => rejection.code);
    const wanted = proposal.verdict !== null && REVISING_VERDICTS.includes(proposal.verdict) ? proposal.verdict : null;
    const nothingOfItsOwn = validated.revisions.length === 0 && validated.openMatters.length === 0;
    // The change it asks for is one that was just made for another of them.
    const shared = wanted === null || !nothingOfItsOwn ? null : restsOn ?? this.alreadyMoved(proposal, item, world, group);
    let verdict: ReconciliationVerdict = shared !== null && wanted !== null ? wanted : validated.verdict ?? 'STILL_OPEN';
    const revisions: GroundedRevisionWrite[] = [];
    let establish: NonNullable<Parameters<ConsolidationStore['decideReconciliation']>[3]['establish']> = [];
    // The change is there, made for the other: that this one brought none is no refusal.
    if (shared !== null) refused = refused.filter((code) => code !== 'VERDICT_WITHOUT_REVISIONS');
    else {
      for (const [thread, head] of await headsOf(this.deps.store, work, { ...world.scope, topics: world.scope.topics.filter((topic) => !world.heads.has(topic.threadId)) }, validated.revisions)) {
        if (!world.heads.has(thread)) world.heads.set(thread, head);
      }
      const heads = new Map(world.heads);
      for (const revision of validated.revisions) {
        const prepared = prepareRevision(revision, 'RECONCILIATION', verdict, heads, provenance);
        if (typeof prepared === 'string') { refused.push(prepared); continue; }
        revisions.push(prepared);
        // One decision is all-or-nothing in the database: a later revision of the same topic rests on this one.
        heads.set(prepared.revision.threadId, prepared.revision.revisionId);
      }
      // 0287: a topic the live reading named without a reference may be established by the decision, inside its all-or-none.
      establish = validated.openMatters.flatMap((matter) => {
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
      if (REVISING_VERDICTS.includes(verdict) && revisions.length === 0 && establish.length === 0) verdict = 'STILL_OPEN';
    }
    let answer: WriteAnswer;
    try {
      answer = await this.deps.store.decideReconciliation(work.userId, item.itemId, token, { verdict, reasonCode: verdict,
        revisions: verdict === 'STILL_OPEN' ? [] : revisions, ...(establish.length > 0 && verdict !== 'STILL_OPEN' ? { establish } : {}), ...(shared === null ? {} : { settledWith: shared }) });
    } catch {
      return { ...FAILED, refused };
    }
    if (answer.outcome === 'HELD_OWED') return settledAs('RETRY', null, 0, refused);
    if (answer.outcome === 'NOT_ACTIVE' || answer.outcome === 'NOT_HOLDER') return settledAs('DISCARDED', null, 0, refused);
    let applied = 0;
    if (answer.outcome === 'APPLIED') {
      applied = revisions.length + establish.length;
      const units = new Map(world.scope.units.map((unit) => [unit.cuId, unit]));
      for (const { revision } of revisions) {
        world.heads.set(revision.threadId, revision.revisionId);
        const unit = revision.subjectCuId === undefined ? undefined : units.get(revision.subjectCuId);
        if (unit !== undefined) { units.set(unit.cuId, { ...unit, threadId: revision.detached ? null : revision.threadId }); world.movedBy.set(unit.cuId, item.itemId); }
      }
      world.scope = { ...world.scope, units: world.scope.units.map((unit) => units.get(unit.cuId) ?? unit) };
      for (const matter of establish) for (const reference of matter.item.references) world.movedBy.set(reference.cuId, item.itemId);
    } else if (answer.outcome !== 'NO_CHANGE' && answer.outcome !== 'SHADOW_ONLY') refused.push(codeOf(answer.reasonCode ?? answer.outcome, 'RECONCILIATION_NOT_APPLIED'));
    // STALE (the world moved since it was read), STILL_OPEN (a revision of the decision was refused), DISCARDED (consent, suppression):
    // nothing of the decision was written and the item is not decided. The settlement is where the database looks at it again.
    const open = verdict === 'STILL_OPEN' || (answer.outcome !== 'APPLIED' && answer.outcome !== 'NO_CHANGE' && answer.outcome !== 'SHADOW_ONLY');
    return settledAs('DONE', open ? 'NOT_YET_CLEAR' : refused.length > 0 ? 'PARTLY_UNDERSTOOD' : applied > 0 || shared !== null ? 'KNOWLEDGE_CHANGED' : 'UNDERSTOOD_NOTHING_NEW', applied, refused);
  }

  /** The other disagreement whose decision already moved a unit this proposal moves (or founds a topic on), or null. */
  private alreadyMoved(proposal: DisagreementProposal, item: CallDisagreement, world: World, group: readonly CallDisagreement[]): string | null {
    const unitOf = new Map(buildReconciliationRequest(world.scope, group).units.map((unit) => [unit.ref, unit.cuId]));
    const named = [...(Array.isArray(proposal.reattributions) ? proposal.reattributions : []).map((entry) => entry?.unit),
      ...(Array.isArray(proposal.openMatters) ? proposal.openMatters : []).flatMap((entry) => (Array.isArray(entry?.evidence) ? entry.evidence.map((cited: { unit?: string } | null) => cited?.unit) : []))];
    for (const ref of named) { const by = world.movedBy.get(unitOf.get(ref) ?? ''); if (by !== undefined && by !== item.itemId) return by; }
    return null;
  }
}

const halves = <T>(group: readonly T[]): (readonly T[])[] => [group.slice(0, Math.ceil(group.length / 2)), group.slice(Math.ceil(group.length / 2))];

/** What the decisions of one claim know of each other. */
interface World { scope: ConsolidationScope; readonly heads: Map<string, string | null>; readonly movedBy: Map<string, string> }
