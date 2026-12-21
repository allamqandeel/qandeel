// ISR-01 Stage 2 (WP2.2 / WP2.3, package D) - the consolidation worker's one port to the database.
//
// Every function here is ONE service-role RPC; the database decides everything that matters in its own transaction: who
// may be claimed (mode, consent, epoch), how many attempts a row has (never an endless loop), what content a scope may
// release (the bar, suppression, paused lineage), and whether a write is applied (consent, mode, the bar, a stale basis).
// This file only shapes requests and reads answers defensively: an answer it cannot read is "nothing" - no claim, no
// scope, NOT applied - never a guess. Nothing here logs.

import type { CognitiveOutcome, EvidenceOwner, KnowledgeSignal } from '../interpretation.types';
import { KNOWLEDGE_SIGNALS } from '../interpretation.types';
import {
  CONSOLIDATION_SCOPE_KINDS,
  CONSOLIDATION_TRIGGERS,
  type ConsolidationScope,
  type ConsolidationScopeKind,
  type ConsolidationSettleOutcome,
  type ConsolidationTriggerKind,
  type ConsolidationWork,
  type ReconciliationVerdict,
  type ScopeTopic,
  type ScopeUnit,
} from './consolidation.types';

export interface ConsolidationRpc {
  rpc<T>(name: string, body: Record<string, unknown>): Promise<T>;
}

/** The answer of a database writer: its outcome and, when it refused, its content-free reason. */
export interface WriteAnswer {
  readonly outcome: string;
  readonly reasonCode: string | null;
}

export interface EvidenceItemWrite {
  readonly itemId: string;
  readonly responsibility: 'CONSOLIDATION' | 'RECONCILIATION';
  readonly itemKind: string;
  readonly subjectId: string | null;
  readonly sessionId: string;
  readonly sourceCuId: string;
  readonly promptVersion: string;
  readonly references: readonly { readonly cuId: string; readonly owner: EvidenceOwner }[];
}

/** One revision exactly as `server_record_understanding_revision_v1` takes it (0242). */
export interface RevisionWrite {
  readonly revisionId: string;
  readonly kind: 'NAME' | 'GIST' | 'RELATION' | 'REATTRIBUTION';
  readonly author: 'CONSOLIDATION' | 'RECONCILIATION';
  readonly reasonCode: string;
  readonly threadId: string;
  readonly nameText?: string;
  readonly relatedThreadId?: string;
  readonly relation?: string;
  readonly subjectCuId?: string;
  /**
   * ISR-01 Stage 2 corrective (9.3, 0272): a REATTRIBUTION that moves its unit to NO topic. `threadId` is then the topic
   * the unit LEAVES (the ledger's thread is never null); from this revision's instant on the unit belongs to no topic.
   */
  readonly detached?: true;
  readonly basisRevisionId: string | null;
  readonly evidenceItemId: string;
  /** The conversation anchor (0242 item 6). Absent for consolidation's own revisions (D-3). */
  readonly sessionId?: string;
  readonly sourceCuId?: string;
  readonly promptVersion: string;
  readonly model: string;
  readonly reasoningEffort: string;
}

/**
 * ISR-01 Stage 2 corrective (9.4): ONE grounded revision - the evidence item it rests on, the statement of a gist (null
 * for every other kind) and the revision itself, whose `evidenceItemId` is that item. Written all three or none.
 */
export interface GroundedRevisionWrite {
  readonly item: EvidenceItemWrite;
  readonly statement: string | null;
  readonly revision: RevisionWrite;
}

/** One founding revision of a topic established at consolidation: the database sets its topic; it is never anchored in a conversation (D-3). */
export interface TopicFoundingWrite {
  readonly item: EvidenceItemWrite;
  readonly statement: string | null;
  readonly revision: Omit<RevisionWrite, 'threadId' | 'sessionId' | 'sourceCuId' | 'evidenceItemId'>;
}

export interface ReconciliationDecision {
  readonly verdict: ReconciliationVerdict;
  readonly reasonCode: string;
  /** Each with its own evidence item and statement: the decision records them in its ONE transaction, or none of them. */
  readonly revisions: readonly GroundedRevisionWrite[];
  /**
   * 0287: topics the decision establishes - each exactly what `establishTopic` sends (0278's canonical establishment) -
   * applied inside the same all-or-none transaction, after the revisions. Absent or empty: none.
   */
  readonly establish?: readonly { readonly item: EvidenceItemWrite; readonly statement: string; readonly writes: readonly TopicFoundingWrite[] }[];
}

/** One line of the reconciliation backlog (0275 `server_reconciliation_backlog_v1`). Content-free. */
export interface ReconciliationBacklogRow {
  readonly state: string;
  readonly reasonCode: string | null;
  readonly items: number;
  readonly reconsiderations: number;
}

/** What the worker needs of the database; the worker's specs give it a fake. */
export interface ConsolidationStore {
  claim(claimToken: string): Promise<ConsolidationWork | null>;
  readScope(work: ConsolidationWork, claimToken: string): Promise<ConsolidationScope | null>;
  readHeads(userId: string, sessionId: string | null): Promise<Map<string, string | null>>;
  recordGroundedRevision(userId: string, write: GroundedRevisionWrite): Promise<WriteAnswer>;
  decideReconciliation(userId: string, itemId: string, claimToken: string, decision: ReconciliationDecision): Promise<WriteAnswer>;
  /** P-5: an open matter, written by the two EXISTING evidence writers (0238 item, 0270 statement). */
  recordOpenMatter(userId: string, item: EvidenceItemWrite, statement: string): Promise<WriteAnswer>;
  /** D-2 / D-3 (0278): the topic of a discovered matter, its first name, gist and units, all or none, with no conversation anchor. */
  establishTopic(userId: string, item: EvidenceItemWrite, statement: string, writes: readonly TopicFoundingWrite[]): Promise<WriteAnswer>;
  settle(work: ConsolidationWork, claimToken: string, outcome: ConsolidationSettleOutcome, cognitiveOutcome: CognitiveOutcome | null): Promise<string>;
}

const CODE = /^[A-Z][A-Z0-9_]{2,63}$/u;
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.length > 0 ? value : null);
const first = (rows: unknown): Record<string, unknown> | undefined => {
  const row = Array.isArray(rows) ? rows[0] : rows;
  return isRecord(row) ? row : undefined;
};
const answerOf = (rows: unknown): WriteAnswer => {
  const row = first(rows);
  const outcome = text(row?.outcome);
  const reason = text(row?.reason_code);
  return { outcome: outcome !== null && CODE.test(outcome) ? outcome : 'UNREADABLE', reasonCode: reason !== null && CODE.test(reason) ? reason : null };
};
const member = <T extends string>(vocabulary: readonly T[], value: unknown): value is T => typeof value === 'string' && (vocabulary as readonly string[]).includes(value);

export class ConsolidationRepository implements ConsolidationStore {
  constructor(private readonly serviceApi: ConsolidationRpc) {}

  /** ONE row, the oldest that may run now, or null. The database counts the attempt and bounds it. */
  async claim(claimToken: string): Promise<ConsolidationWork | null> {
    const row = first(await this.serviceApi.rpc<unknown>('server_claim_consolidation_work_v1', { p_claim_token: claimToken }));
    if (row === undefined) return null;
    const workId = text(row.work_id);
    const userId = text(row.user_id);
    const scopeId = text(row.scope_id);
    const attempts = Number(row.attempts);
    const consentEpoch = Number(row.consent_epoch);
    if (workId === null || userId === null || scopeId === null || !member(CONSOLIDATION_SCOPE_KINDS, row.scope_kind) || !member(CONSOLIDATION_TRIGGERS, row.trigger)
      || !Number.isSafeInteger(attempts) || !Number.isSafeInteger(consentEpoch) || (row.mode !== 'SHADOW' && row.mode !== 'ACTIVE')) return null;
    const signals = (Array.isArray(row.signals) ? row.signals : []).filter((signal): signal is KnowledgeSignal => member(KNOWLEDGE_SIGNALS, signal));
    return {
      workId, userId, sessionId: text(row.session_id), scopeKind: row.scope_kind as ConsolidationScopeKind, scopeId,
      trigger: row.trigger as ConsolidationTriggerKind, signals, attempts, consentEpoch, mode: row.mode,
    };
  }

  /** The content the consolidation judges on, as the database released it; null when this worker no longer holds the row. */
  async readScope(work: ConsolidationWork, claimToken: string): Promise<ConsolidationScope | null> {
    const scope = await this.serviceApi.rpc<unknown>('server_read_consolidation_scope_v1', { p_user_id: work.userId, p_work_id: work.workId, p_claim_token: claimToken });
    if (!isRecord(scope)) return null;
    const topicOf = (value: unknown): ScopeTopic | null => {
      if (!isRecord(value)) return null;
      const threadId = text(value.threadId);
      if (threadId === null) return null;
      return { threadId, name: text(value.name), gist: text(value.gist), ...('headRevisionId' in value ? { headRevisionId: text(value.headRevisionId) } : {}) };
    };
    const topic = topicOf(scope.topic);
    const units: ScopeUnit[] = [];
    for (const value of Array.isArray(scope.units) ? scope.units : []) {
      if (!isRecord(value)) continue;
      const cuId = text(value.cuId);
      const unitText = text(value.text);
      const sessionId = text(value.sessionId) ?? work.sessionId;
      if (cuId === null || unitText === null || sessionId === null || (value.speaker !== 'USER' && value.speaker !== 'ASSISTANT')) continue;
      // A TOPIC scope's units are, by the read's own definition, the units currently attributed to that topic.
      units.push({ cuId, speaker: value.speaker, text: unitText, sessionId, threadId: text(value.threadId) ?? (work.scopeKind === 'TOPIC' ? topic?.threadId ?? null : null),
        // 0275: only the database's own explicit `true` makes a unit doubtful; ANDEEL's words are never "heard".
        turnId: text(value.turnId), hearingDoubtful: value.speaker === 'USER' && value.hearingDoubtful === true });
    }
    const live = isRecord(scope.live) && text(scope.live.label) !== null
      ? { label: scope.live.label as string, kind: text(scope.live.kind), confidence: scope.live.confidence === null || scope.live.confidence === undefined ? null : String(scope.live.confidence),
          threadId: text(scope.live.threadRef) }
      : null;
    return {
      scopeKind: work.scopeKind,
      topic,
      units,
      related: (Array.isArray(scope.related) ? scope.related : []).flatMap((value) => {
        const threadId = isRecord(value) ? text(value.threadId) : null;
        const relation = isRecord(value) ? text(value.relation) : null;
        return threadId === null || relation === null || !isRecord(value) ? [] : [{ threadId, name: text(value.name), relation }];
      }),
      others: (Array.isArray(scope.others) ? scope.others : []).flatMap((value) => { const other = topicOf(value); return other === null ? [] : [other]; }),
      live,
      reconciliation: work.scopeKind === 'RECONCILIATION' && isRecord(scope.item)
        ? { turnId: text(scope.item.turnId), reconsiderations: Number.isSafeInteger(scope.reconsiderations) && (scope.reconsiderations as number) > 0 ? (scope.reconsiderations as number) : 0 }
        : null,
    };
  }

  /**
   * The ledger head of each of the person's current topics (0270's reader: 0242 requires a revision's basis to BE the
   * head). Used only for a topic whose head the scope read did not state. A read that does not land answers no heads: a
   * revision based on nothing is then refused by the database as stale, never applied on a guess.
   */
  async readHeads(userId: string, sessionId: string | null): Promise<Map<string, string | null>> {
    const heads = new Map<string, string | null>();
    try {
      const rows = await this.serviceApi.rpc<unknown>('server_read_interpretation_topics_v1', { p_user_id: userId, p_session_id: sessionId });
      for (const row of Array.isArray(rows) ? rows : []) {
        if (isRecord(row) && text(row.thread_id) !== null) heads.set(row.thread_id as string, text(row.head_revision_id));
      }
    } catch {
      // No heads.
    }
    return heads;
  }

  /**
   * ISR-01 Stage 2 corrective (9.4, 0272): the item, the statement and the revision in ONE transaction. A refusal of any
   * of them is ANSWERED (never raised) and leaves none of the three: no orphan item, no statement nothing points at.
   */
  async recordGroundedRevision(userId: string, write: GroundedRevisionWrite): Promise<WriteAnswer> {
    return answerOf(await this.serviceApi.rpc<unknown>('server_record_grounded_revision_v1', {
      p_user_id: userId, p_item: itemPayload(write.item), p_statement: write.statement, p_revision: { ...write.revision },
    }));
  }

  /**
   * The verdict and its grounded revisions in ONE all-or-nothing decision. Every entry of `revisions` is the revision as
   * 0242 takes it, carrying beside it the evidence `item` it rests on (0238's payload) and its `statement` (a gist's text,
   * else null): the database records all three inside the decision, so a refused or stale decision leaves nothing behind.
   */
  async decideReconciliation(userId: string, itemId: string, claimToken: string, decision: ReconciliationDecision): Promise<WriteAnswer> {
    return answerOf(await this.serviceApi.rpc<unknown>('server_decide_reconciliation_v1', {
      p_user_id: userId, p_item_id: itemId, p_claim_token: claimToken,
      p_decision: { verdict: decision.verdict, reasonCode: decision.reasonCode,
        // 0272: each element is {item, statement, revision} - written with the decision, all or none.
        revisions: decision.revisions.map((write) => ({ item: itemPayload(write.item), statement: write.statement, revision: write.revision })),
        // 0287: each element is what `establishTopic` sends; the topic is derived in the database (no subjectId anywhere).
        ...(decision.establish === undefined || decision.establish.length === 0 ? {} : {
          establish: decision.establish.map((entry) => ({ item: foundingPayload(entry.item), statement: entry.statement,
            writes: entry.writes.map((write) => ({ item: foundingPayload(write.item), statement: write.statement, revision: write.revision })) })),
        }) },
    }));
  }

  /**
   * 0275: the person's reconciliation items by state and reason - what is waiting for evidence (STILL_OPEN), what is in
   * the queue (OPEN) and what ended, including the two ends the reconsideration gives (SUPERSEDED, UNRESOLVED). Content-
   * free counts: nothing ends unseen. An answer that cannot be read is no rows.
   */
  async establishTopic(userId: string, item: EvidenceItemWrite, statement: string, writes: readonly TopicFoundingWrite[]): Promise<WriteAnswer> {
    return answerOf(await this.serviceApi.rpc<unknown>('server_establish_consolidated_topic_v1', {
      p_user_id: userId, p_item: foundingPayload(item), p_statement: statement,
      p_writes: writes.map((write) => ({ item: foundingPayload(write.item), statement: write.statement, revision: write.revision })),
    }));
  }

  async recordOpenMatter(userId: string, item: EvidenceItemWrite, statement: string): Promise<WriteAnswer> {
    const answer = answerOf(await this.serviceApi.rpc<unknown>('server_record_evidence_item_v1', { p_user_id: userId, p_item: itemPayload(item) }));
    if (answer.outcome !== 'APPLIED') return answer;
    try {
      const recorded = await this.serviceApi.rpc<unknown>('server_record_evidence_statement_v1', { p_user_id: userId, p_item_id: item.itemId, p_statement: statement });
      return recorded === 'RECORDED' ? answer : { outcome: 'NO_CHANGE', reasonCode: typeof recorded === 'string' && CODE.test(recorded) ? recorded : null };
    } catch {
      // The matter already carries its statement (statements are immutable): it stands as first told.
      return { outcome: 'NO_CHANGE', reasonCode: null };
    }
  }

  async reconciliationBacklog(userId: string): Promise<ReconciliationBacklogRow[]> {
    const rows = await this.serviceApi.rpc<unknown>('server_reconciliation_backlog_v1', { p_user_id: userId });
    return (Array.isArray(rows) ? rows : []).flatMap((row) => {
      if (!isRecord(row)) return [];
      const state = text(row.state);
      const reason = text(row.reason_code);
      const items = Number(row.items);
      const reconsiderations = Number(row.reconsiderations);
      if (state === null || !CODE.test(state) || !Number.isSafeInteger(items) || items < 0 || !Number.isSafeInteger(reconsiderations) || reconsiderations < 0) return [];
      return [{ state, reasonCode: reason !== null && CODE.test(reason) ? reason : null, items, reconsiderations }];
    });
  }

  async settle(work: ConsolidationWork, claimToken: string, outcome: ConsolidationSettleOutcome, cognitiveOutcome: CognitiveOutcome | null): Promise<string> {
    const settled = await this.serviceApi.rpc<unknown>('server_settle_consolidation_work_v1', {
      p_user_id: work.userId, p_work_id: work.workId, p_claim_token: claimToken, p_outcome: outcome, p_cognitive_outcome: cognitiveOutcome,
    });
    return typeof settled === 'string' && CODE.test(settled) ? settled : 'UNREADABLE';
  }
}

function itemPayload(item: EvidenceItemWrite): Record<string, unknown> {
  return { itemId: item.itemId, responsibility: item.responsibility, itemClass: 'KNOWLEDGE', itemKind: item.itemKind, subjectId: item.subjectId,
    sessionId: item.sessionId, sourceCuId: item.sourceCuId, promptVersion: item.promptVersion, references: item.references.map((reference) => ({ cuId: reference.cuId, owner: reference.owner })) };
}

/** An item of a topic's founding (0278): its topic is derived in the database, so it carries no subjectId at all. */
function foundingPayload(item: EvidenceItemWrite): Record<string, unknown> {
  const { subjectId: _derived, ...founding } = itemPayload(item);
  return founding;
}
