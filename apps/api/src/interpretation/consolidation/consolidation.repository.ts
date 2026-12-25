// ISR-01 Stage 2 (WP2.2 / WP2.3, package D) - the one port to the database of the changes of topics made after the fact.
//
// Every function here is ONE service-role RPC; the database decides everything that matters in its own transaction: who
// may be claimed (mode, consent, epoch), how many attempts a row has (never an endless loop), what content a scope may
// release (the bar, suppression, paused lineage), and whether a write is applied (consent, mode, the bar, a stale basis).
// This file only shapes requests and reads answers defensively: an answer it cannot read is "nothing" - no claim, no
// scope, NOT applied - never a guess. Nothing here logs.

import type { CognitiveOutcome, EvidenceOwner } from '../interpretation.types';
import type { CallDisagreement, ConsolidationScope, ConsolidationSettleOutcome, ReconciliationVerdict, ScopeTopic, ScopeUnit } from './consolidation.types';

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
  /** 0304: another disagreement of the same claim whose decision already made this change; it then carries none of its own. */
  readonly settledWith?: string;
}

/** The disagreements of one call this worker holds (0304). Content-free. */
export interface CallReconciliation {
  readonly userId: string;
  readonly sessionId: string;
  readonly callId: string;
  readonly epoch: number;
  readonly items: readonly { readonly workId: string; readonly itemId: string }[];
}
export interface CallReconciliationSettlement { readonly workId: string; readonly outcome: ConsolidationSettleOutcome; readonly cognitiveOutcome: CognitiveOutcome | null }

/** One line of the reconciliation backlog (0275 `server_reconciliation_backlog_v1`). Content-free. */
export interface ReconciliationBacklogRow {
  readonly state: string;
  readonly reasonCode: string | null;
  readonly items: number;
  readonly reconsiderations: number;
}

/** What the worker needs of the database; the worker's specs give it a fake. */
export interface ConsolidationStore {
  claimCall(claimToken: string): Promise<CallReconciliation | null>;
  readCall(work: CallReconciliation, claimToken: string): Promise<{ readonly scope: ConsolidationScope; readonly disagreements: readonly CallDisagreement[] } | null>;
  settleCall(userId: string, claimToken: string, outcomes: readonly CallReconciliationSettlement[]): Promise<void>;
  readHeads(userId: string, sessionId: string | null): Promise<Map<string, string | null>>;
  recordGroundedRevision(userId: string, write: GroundedRevisionWrite): Promise<WriteAnswer>;
  decideReconciliation(userId: string, itemId: string, claimToken: string, decision: ReconciliationDecision): Promise<WriteAnswer>;
  /** P-5: an open matter, written by the two EXISTING evidence writers (0238 item, 0270 statement). */
  recordOpenMatter(userId: string, item: EvidenceItemWrite, statement: string): Promise<WriteAnswer>;
  /** D-2 / D-3 (0278): the topic of a discovered matter, its first name, gist and units, all or none, with no conversation anchor. */
  establishTopic(userId: string, item: EvidenceItemWrite, statement: string, writes: readonly TopicFoundingWrite[]): Promise<WriteAnswer>;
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
const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

export class ConsolidationRepository implements ConsolidationStore {
  constructor(private readonly serviceApi: ConsolidationRpc) {}

  /** Every waiting disagreement of ONE call that has been read, the oldest call first, or null. The database counts and bounds each. */
  async claimCall(claimToken: string): Promise<CallReconciliation | null> {
    const claimed = await this.serviceApi.rpc<unknown>('server_claim_call_reconciliations_v1', { p_claim_token: claimToken });
    if (!isRecord(claimed)) return null;
    const [userId, sessionId, callId, epoch] = [text(claimed.userId), text(claimed.sessionId), text(claimed.callId), Number(claimed.epoch)];
    const items = list(claimed.items).flatMap((item) => { const [workId, itemId] = isRecord(item) ? [text(item.workId), text(item.itemId)] : [null, null]; return workId === null || itemId === null ? [] : [{ workId, itemId }]; });
    return userId === null || sessionId === null || callId === null || !Number.isSafeInteger(epoch) || items.length === 0 ? null : { userId, sessionId, callId, epoch, items };
  }

  /** What they are judged on, as the database released it, read once for all of them; null when this worker no longer holds them. */
  async readCall(work: CallReconciliation, claimToken: string): Promise<{ readonly scope: ConsolidationScope; readonly disagreements: readonly CallDisagreement[] } | null> {
    const read = await this.serviceApi.rpc<unknown>('server_read_call_reconciliations_v1', { p_user_id: work.userId, p_claim_token: claimToken });
    if (!isRecord(read)) return null;
    const units: ScopeUnit[] = list(read.units).flatMap((value) => {
      if (!isRecord(value)) return [];
      const [cuId, words] = [text(value.cuId), text(value.text)];
      if (cuId === null || words === null || (value.speaker !== 'USER' && value.speaker !== 'ASSISTANT')) return [];
      // 0275: only the database's own explicit `true` makes a unit doubtful; ANDEEL's words are never "heard".
      return [{ cuId, speaker: value.speaker, text: words, sessionId: text(value.sessionId) ?? work.sessionId, threadId: text(value.threadId), turnId: text(value.turnId),
        hearingDoubtful: value.speaker === 'USER' && value.hearingDoubtful === true }];
    });
    const topics: ScopeTopic[] = list(read.others).flatMap((value) => {
      const threadId = isRecord(value) ? text(value.threadId) : null;
      return threadId === null || !isRecord(value) ? [] : [{ threadId, name: text(value.name), gist: text(value.gist), ...('headRevisionId' in value ? { headRevisionId: text(value.headRevisionId) } : {}) }];
    });
    const read1 = new Map(list(read.items).flatMap((value) => (isRecord(value) && text(value.itemId) !== null ? [[value.itemId as string, value] as const] : [])));
    return { scope: { units, topics }, disagreements: work.items.flatMap(({ workId, itemId }) => {
      const value = read1.get(itemId);
      if (value === undefined) return [];
      const live = isRecord(value.live) && text(value.live.label) !== null ? value.live : null;
      return [{ workId, itemId, turnId: text(value.turnId), live: live === null ? null : { label: live.label as string, kind: text(live.kind),
        confidence: live.confidence === null || live.confidence === undefined ? null : String(live.confidence), threadId: text(live.threadRef) } }];
    }) };
  }

  async settleCall(userId: string, claimToken: string, outcomes: readonly CallReconciliationSettlement[]): Promise<void> {
    await this.serviceApi.rpc<unknown>('server_settle_call_reconciliations_v1', { p_user_id: userId, p_claim_token: claimToken, p_outcomes: outcomes.map(({ workId, outcome, cognitiveOutcome }) => ({ workId, outcome, cognitiveOutcome })) });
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
      p_decision: { verdict: decision.verdict, reasonCode: decision.reasonCode, ...(decision.settledWith === undefined ? {} : { settledWith: decision.settledWith }),
        // 0272: each element is {item, statement, revision} - written with the decision, all or none.
        revisions: decision.revisions.map((write) => ({ item: itemPayload(write.item), statement: write.statement, revision: write.revision })),
        // 0287: each element is what `establishTopic` sends; the topic is derived in the database (no subjectId anywhere).
        ...(decision.establish === undefined || decision.establish.length === 0 ? {} : {
          establish: decision.establish.map((entry) => ({ item: foundingPayload(entry.item), statement: entry.statement,
            writes: entry.writes.map((write) => ({ item: foundingPayload(write.item), statement: write.statement, revision: write.revision })) })),
        }) },
    }));
  }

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

  /**
   * 0275: the person's reconciliation items by state and reason - what is waiting for evidence (STILL_OPEN), what is in
   * the queue (OPEN) and what ended, including the two ends the reconsideration gives (SUPERSEDED, UNRESOLVED). Content-
   * free counts: nothing ends unseen. An answer that cannot be read is no rows.
   */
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
