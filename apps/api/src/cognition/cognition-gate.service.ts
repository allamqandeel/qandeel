import { Injectable, Logger } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { selectBrainProvider } from '../model-router/brain-provider';
import { isCognitiveProviderNotCovered, PROVIDER_NOT_COVERED } from '../model-router/cognitive-provider-binding';
import {
  ACTIVATION_MODES, COGNITIVE_CONSENT_STATES, COGNITIVE_RESPONSIBILITIES, type ActivationMode, type CognitionWorkPermit, type CognitiveConsentState,
  type CognitiveDecision, type CognitiveFailure, type CognitiveFailureOutcome, type CognitiveResponsibility, type OwedCognitiveWork, type SuppressionKind,
} from './cognition.types';

/**
 * QAN-BL-INTEL-52 (0312): the permission in force as one reply needs it, from one read. `covered`: may analysed knowledge reach the reply's
 * provider. `state`: where the consent stands; UNREAD when the database did not answer. `justWithdrawn`: withdrawn so lately that
 * something read for this reply may be from before it.
 */
export interface ReplyPermission {
  readonly covered: boolean;
  readonly state: CognitiveConsentState | 'UNREAD';
  readonly justWithdrawn: boolean;
}
const UNREAD_PERMISSION: ReplyPermission = Object.freeze({ covered: false, state: 'UNREAD', justWithdrawn: false });

/** ISR-01 G2 Closure §3: one turn's reply-knowledge answer (CognitionGateService.replyKnowledgeGate). */
export interface ReplyKnowledgeGate {
  readonly answer: Promise<boolean>;
  covered(): boolean;
  /** The same read, as it settled; UNREAD while it has not. */
  permission(): ReplyPermission;
  /** Reads again: only when something read later in the same turn contradicts the first answer. The new answer is the turn's. */
  again(): Promise<ReplyPermission>;
}

/**
 * ISR-01 G2 Closure §3: this conversation's topic names (0253, reply-intents) are analysed knowledge - topics are formed by
 * cognitive analysis (0237's CONSENT_ERASURE erases every topic). They reach the reply's guidance only when the turn's one
 * reply-knowledge answer has settled to covered; otherwise none (the reply proceeds). No gate composed: unchanged.
 */
export function replyKnowledgeTopics(topics: readonly string[], gate: ReplyKnowledgeGate | undefined): readonly string[] {
  return gate === undefined || gate.covered() ? topics : [];
}

const CODE = /^[A-Z][A-Z0-9_]{2,63}$/u;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const VERSION = /^[A-Za-z0-9_.:-]{1,64}$/u;

/**
 * INTEL-SEMANTIC-REVIEW-01 — the cognition gate (contract §4.2, §5.4 rules 4–5; approval annex §4). Every analysing
 * responsibility calls `begin` at its entry and carries the epoch to its committing transaction, where the database's write
 * fence (cognition_private.write_fence_v1) decides; every read that supplies knowledge passes its candidates through
 * `usable`. FAIL-CLOSED: when the database cannot answer, no analysis begins and no knowledge is supplied.
 */
@Injectable()
export class CognitionGateService {
  private readonly logger = new Logger('CognitionGate');

  constructor(private readonly serverApi: SupabaseServiceRoleApiService) {}

  /** The read fence at work start. */
  async begin(userId: string): Promise<CognitionWorkPermit> {
    try {
      const rows = await this.serverApi.rpc<{ permitted: boolean; consent_state: string; epoch: number | string }[]>('server_cognition_begin_v1', { p_user_id: userId });
      const row = Array.isArray(rows) ? rows[0] : undefined;
      if (!row || !COGNITIVE_CONSENT_STATES.includes(row.consent_state as CognitiveConsentState)) return closed();
      const epoch = Number(row.epoch);
      if (!Number.isSafeInteger(epoch) || epoch < 1) return closed();
      return { permitted: row.permitted === true, consentState: row.consent_state as CognitiveConsentState, epoch };
    } catch {
      this.logger.warn('cognition gate unavailable: no analysis begins');
      return closed();
    }
  }

  /** The read filter: of these subjects, those that may be supplied now (consent state and suppression marks). */
  async usable(userId: string, kind: SuppressionKind, ids: readonly string[]): Promise<string[]> {
    const unique = [...new Set(ids)].filter((id) => UUID.test(id));
    if (unique.length === 0) return [];
    if (unique.length > 2000) throw new Error('COGNITION_READ_FILTER_TOO_MANY');
    try {
      const rows = await this.serverApi.rpc<{ subject_id: string }[]>('server_cognition_read_filter_v1', { p_user_id: userId, p_subject_kind: kind, p_subject_ids: unique });
      const allowed = new Set((Array.isArray(rows) ? rows : []).map((r) => r.subject_id));
      return ids.filter((id, i) => allowed.has(id) && ids.indexOf(id) === i);
    } catch {
      this.logger.warn('cognition read filter unavailable: nothing is supplied');
      return [];
    }
  }

  /**
   * Of these facts, those that wait for Luna's review because a support of theirs was corrected or ended, and that hold nothing deleted, forgotten or
   * withheld (0319). For the review alone: nothing else may be supplied by it. FAIL-CLOSED: nothing when it cannot answer.
   */
  async waiting(userId: string, ids: readonly string[]): Promise<string[]> {
    const unique = [...new Set(ids)].filter((id) => UUID.test(id));
    if (unique.length === 0 || unique.length > 2000) return [];
    try {
      const rows = await this.serverApi.rpc<{ subject_id: string }[]>('server_held_for_review_v1', { p_user_id: userId, p_memory_ids: unique });
      const held = new Set((Array.isArray(rows) ? rows : []).map((r) => r.subject_id));
      return unique.filter((id) => held.has(id));
    } catch {
      this.logger.warn('cognition review filter unavailable: nothing is shown for review');
      return [];
    }
  }

  /**
   * WP1.0 (migration 0236): the OWNER'S VIEW of their own records - of the given subjects, those not barred by a
   * suppression mark (a deleted item or conversation; a Reading also by its conversation's mark), whatever the consent
   * state: a pause or a withdrawal bars use, not the person's own view. FAIL-CLOSED: nothing when it cannot answer.
   */
  async unsuppressed(userId: string, kind: SuppressionKind, ids: readonly string[]): Promise<string[]> {
    const unique = [...new Set(ids)].filter((id) => UUID.test(id));
    if (unique.length === 0) return [];
    if (unique.length > 2000) throw new Error('COGNITION_READ_FILTER_TOO_MANY');
    try {
      const rows = await this.serverApi.rpc<{ subject_id: string }[]>('server_cognition_suppression_filter_v1', { p_user_id: userId, p_subject_kind: kind, p_subject_ids: unique });
      const allowed = new Set((Array.isArray(rows) ? rows : []).map((r) => r.subject_id));
      return ids.filter((id, i) => allowed.has(id) && ids.indexOf(id) === i);
    } catch {
      this.logger.warn('cognition suppression filter unavailable: nothing is shown');
      return [];
    }
  }

  /**
   * ISR-01 ARC 1 G2 Closure (Final PO Decisions §3): may the person's ANALYSED knowledge (Readings, Memories formed by
   * analysis, retrieval results) be supplied to the REPLY provider in use (`MODEL_PROVIDER`, the one reply selection)? Only
   * when the cognitive-analysis consent in force names it - 0257's answer, read with the consent's state in one call (0312), asked
   * once per turn by the one Personal request builder before the reply request is built. The reply itself is never refused here
   * (each consent is independent); only what it may carry. FAIL-CLOSED: no answer, no analysed knowledge. Not cached.
   */
  async replyPermission(userId: string, environment: NodeJS.ProcessEnv = process.env): Promise<ReplyPermission> {
    if (!UUID.test(userId)) return UNREAD_PERMISSION;
    try {
      const answer = await this.serverApi.rpc<Record<string, unknown> | null>('server_reply_permission_v1', { p_user_id: userId, p_provider: selectBrainProvider(environment) });
      const state = (COGNITIVE_CONSENT_STATES as readonly unknown[]).includes(answer?.state) ? answer!.state as CognitiveConsentState : null;
      if (state === null || typeof answer!.covered !== 'boolean' || typeof answer!.justWithdrawn !== 'boolean') throw new Error('REPLY_PERMISSION_INTEGRITY');
      return { covered: answer!.covered && state !== 'WITHDRAWN', state, justWithdrawn: answer!.justWithdrawn };
    } catch {
      this.logger.warn('reply permission unavailable: no analysed knowledge is supplied');
      return UNREAD_PERMISSION;
    }
  }

  /**
   * ISR-01 G2 Closure §3: the turn's ONE reply-knowledge answer, shared by every input of that turn's reply that carries
   * analysed knowledge (the one knowledge read, 0292; the conversation's topic names and what the app kept, in <now>). `answer`
   * is the single coverage read; `covered()` reads it WITHOUT waiting - true only once it has settled to yes, so a reader
   * that builds after the knowledge read never waits on it and an answer still pending is not covered (fail-closed).
   */
  replyKnowledgeGate(userId: string): ReplyKnowledgeGate {
    let settled = UNREAD_PERMISSION;
    const read = async (): Promise<ReplyPermission> => { settled = await this.replyPermission(userId); return settled; };
    const answer = read().then(({ covered }) => covered);
    return { answer, covered: () => settled.covered, permission: () => settled, again: read };
  }

  /**
   * WP1.0 (migration 0247): has the person deleted this one item (a conversation they open, ...)? Unlike `unsuppressed`
   * it does not answer "hidden" when the database cannot answer: it THROWS, so an outage is never shown as a deletion.
   */
  async isDeleted(userId: string, kind: SuppressionKind, id: string): Promise<boolean> {
    if (!UUID.test(id)) return false;
    const rows = await this.serverApi.rpc<{ subject_id: string }[]>('server_cognition_suppression_filter_v1', { p_user_id: userId, p_subject_kind: kind, p_subject_ids: [id] });
    if (!Array.isArray(rows)) throw new Error('COGNITION_SUPPRESSION_FILTER_UNREADABLE');
    return !rows.some((r) => r.subject_id === id);
  }

  /**
   * WP1.0 (migration 0236): may work that rests on this evidence (turn or call ids) begin now? PROCEED, or the write
   * fence's refusal the commit would meet (the evidence stamped in a paused period, an epoch changed since, a barred
   * conversation). A precheck only: the committing transaction's fence decides. FAIL-CLOSED: unanswerable is UNAVAILABLE.
   */
  async evidence(userId: string, evidenceIds: readonly string[]): Promise<EvidenceOutcome> {
    const ids = [...new Set(evidenceIds)];
    if (!UUID.test(userId) || ids.length === 0 || ids.length > 16 || !ids.every((id) => UUID.test(id))) return 'UNAVAILABLE';
    try {
      const outcome = await this.serverApi.rpc<unknown>('server_cognition_evidence_v1', { p_user_id: userId, p_evidence_ids: ids });
      return (EVIDENCE_OUTCOMES as readonly unknown[]).includes(outcome) ? (outcome as EvidenceOutcome) : 'UNAVAILABLE';
    } catch {
      this.logger.warn('cognition evidence fence unavailable: no analysis begins');
      return 'UNAVAILABLE';
    }
  }

  /**
   * ISR-01 B-6.1 (migration 0258): the responsibilities whose PRESENT (legacy) writer is stopped for this person now - those
   * ACTIVE or HELD (0252, DEC-10: under HELD the legacy writer does not resume). A present writer asks it BEFORE any provider
   * request, so a stopped writer pays nothing; the committing transaction's fence still decides. A LEGACY person (every
   * person today) answers the empty set. FAIL-CLOSED: unanswerable stops every present writer (an unreadable mode is HELD).
   */
  async legacyWriterStops(userId: string): Promise<ReadonlySet<string>> {
    const all = new Set<string>(LEGACY_WRITER_RESPONSIBILITIES);
    if (!UUID.test(userId)) return all;
    try {
      return await readLegacyWriterStops(this.serverApi, userId);
    } catch {
      this.logger.warn('legacy writer stops unavailable: no present writer begins');
      return all;
    }
  }

  /** ISR-01 Stage 5, Step 3 (0297): whether the person's knowledge is written by the one Reflection. Throws when unanswerable. */
  async unified(userId: string): Promise<boolean> {
    return UUID.test(userId) && (await this.serverApi.rpc<unknown>('server_unified_v1', { p_user_id: userId })) === true;
  }

  async mode(userId: string, responsibility: CognitiveResponsibility): Promise<ActivationMode> {
    try {
      const rows = await this.serverApi.rpc<{ mode: string }[]>('server_activation_mode_v1', { p_user_id: userId, p_responsibility: responsibility });
      const mode = Array.isArray(rows) ? rows[0]?.mode : undefined;
      // An unreadable mode is HELD: no new writer acts on it (§9.4); the legacy path keeps its own gate.
      return ACTIVATION_MODES.includes(mode as ActivationMode) ? (mode as ActivationMode) : 'HELD';
    } catch {
      return 'HELD';
    }
  }

  /** Automatic HELD after repeated failure (§5.4 rule 6). */
  async hold(userId: string, responsibility: CognitiveResponsibility, reasonCode: string): Promise<boolean> {
    if (!CODE.test(reasonCode)) throw new Error('COGNITION_REASON_CODE_INVALID');
    const rows = await this.serverApi.rpc<{ outcome: string }[]>('server_hold_cognitive_responsibility_v1', { p_user_id: userId, p_responsibility: responsibility, p_reason: reasonCode });
    return Array.isArray(rows) && rows[0]?.outcome === 'CHANGED';
  }

  /**
   * ISR-01 WP1.6 (migration 0241): records that this responsibility's work for this person FAILED and is OWED (§5.4 rule 6)
   * and lets the database apply the automatic-hold rule in the same transaction: under SHADOW or ACTIVE, the policy's number
   * of failures (default three within an hour) since the last mode change puts the responsibility in HELD. LEGACY and HELD
   * never auto-hold. Content-free (codes and ids only; a malformed field throws, a programming error). Otherwise never
   * throws: a failure that cannot be recorded answers null with a warning, so it never blocks the reply or other work.
   *
   * ISR-01 G2 Closure (Final PO Decisions §3): `cause` is what stopped the work. A CONSENT REFUSAL (the provider is not
   * named by the consent in force, refused before sending: isCognitiveProviderNotCovered) is its own outcome: recorded with
   * the reason PROVIDER_NOT_COVERED - still owed (§9.4: never dropped; the work is re-done once a covered provider serves
   * it) - and 0260 keeps it out of the automatic-hold count, so refusals never put a responsibility in HELD. The reason is
   * the cause's alone: a caller cannot label a technical failure PROVIDER_NOT_COVERED (a programming error, thrown).
   */
  async recordFailure(userId: string, failure: CognitiveFailure, cause?: unknown): Promise<CognitiveFailureOutcome | null> {
    if (failure.reasonCode === PROVIDER_NOT_COVERED) throw new Error('COGNITION_DECISION_FIELD_INVALID:reasonCode');
    const decision: CognitiveDecision = isCognitiveProviderNotCovered(cause)
      ? { ...failure, reasonCode: PROVIDER_NOT_COVERED, outcome: 'FAILED_OWED' }
      : { ...failure, outcome: 'FAILED_OWED' };
    assertContentFree(decision);
    if (!(COGNITIVE_RESPONSIBILITIES as readonly string[]).includes(decision.responsibility)) throw new Error('COGNITION_DECISION_FIELD_INVALID:responsibility');
    try {
      const rows = await this.serverApi.rpc<{ decision_id: string; mode: string; held: boolean }[]>('server_record_cognitive_failure_v1', { p_user_id: userId, p_record: decision });
      const row = Array.isArray(rows) ? rows[0] : undefined;
      if (!row || !ACTIVATION_MODES.includes(row.mode as ActivationMode)) return null;
      const held = row.held === true;
      // Reported (§5.4 rule 6): the responsibility's code only - never the person, an id or content.
      if (held) this.logger.warn(`a cognition responsibility was put in HELD after repeated failure: ${decision.responsibility}`);
      return { decisionId: row.decision_id, mode: row.mode as ActivationMode, held };
    } catch {
      this.logger.warn('cognition failure record unavailable');
      return null;
    }
  }

  /**
   * ISR-01 WP1.6 (0241): the work recorded as owed for this responsibility (HELD_OWED / FAILED_OWED, not settled since),
   * oldest first, one entry per item (§9.4 safe re-activation). Ids and codes only; the database logs the read.
   * FAIL-CLOSED: nothing when it cannot answer (the owed work stays recorded and is offered again).
   */
  async owedWork(userId: string, responsibility: CognitiveResponsibility, limit = 100): Promise<OwedCognitiveWork[]> {
    try {
      const rows = await this.serverApi.rpc<{ decision_id: string; decision_kind: string; outcome: string; subject_ids: string[]; session_id: string | null; recorded_at: string }[]>(
        'server_owed_cognitive_work_v1', { p_user_id: userId, p_responsibility: responsibility, p_limit: limit });
      return (Array.isArray(rows) ? rows : [])
        .filter((r) => (r.outcome === 'HELD_OWED' || r.outcome === 'FAILED_OWED') && Array.isArray(r.subject_ids) && r.subject_ids.length > 0)
        .map((r) => ({ decisionId: r.decision_id, decisionKind: r.decision_kind, outcome: r.outcome as OwedCognitiveWork['outcome'],
          subjectIds: r.subject_ids, sessionId: r.session_id ?? null, recordedAt: r.recorded_at }));
    } catch {
      this.logger.warn('owed cognition work unavailable: nothing is offered');
      return [];
    }
  }

  /** Records one content-free decision. Refuses anything that is not a code, an id, a version or a number. */
  async recordDecision(userId: string, decision: CognitiveDecision): Promise<string> {
    assertContentFree(decision);
    const id = await this.serverApi.rpc<string>('server_record_cognitive_decision_v1', { p_user_id: userId, p_record: decision });
    return id;
  }
}

/** ISR-01 B-6.1 (0258): the responsibilities that replace a present writer (0252's map, completed by 0258). */
export const LEGACY_WRITER_RESPONSIBILITIES = ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'READING_FORMATION'] as const;

/**
 * ISR-01 B-6.1 (migration 0258): the ONE reader of server_legacy_writer_stops_v1 (the gate above and the live call's
 * attention lane both ask through it). Throws LEGACY_WRITER_STOPS_UNREADABLE on an answer that is not a list of codes; the
 * caller decides what unanswerable means for it (the gate: every writer stopped; the lane: not ready, retried).
 */
export async function readLegacyWriterStops(serviceApi: Pick<SupabaseServiceRoleApiService, 'rpc'>, userId: string): Promise<ReadonlySet<string>> {
  const rows = await serviceApi.rpc<{ responsibility: string }[]>('server_legacy_writer_stops_v1', { p_user_id: userId });
  if (!Array.isArray(rows) || rows.some((r) => typeof r?.responsibility !== 'string' || !CODE.test(r.responsibility))) throw new Error('LEGACY_WRITER_STOPS_UNREADABLE');
  return new Set(rows.map((r) => r.responsibility));
}

/** INTEL-48: may this person's words be analysed at this instant (0235's one answer)? Throws when unanswerable: the caller decides what that means. */
export async function readAnalysisPermitted(serviceApi: Pick<SupabaseServiceRoleApiService, 'rpc'>, userId: string): Promise<boolean> {
  const rows = await serviceApi.rpc<{ permitted: boolean }[]>('server_cognition_begin_v1', { p_user_id: userId });
  const permitted = Array.isArray(rows) ? rows[0]?.permitted : undefined;
  if (typeof permitted !== 'boolean') throw new Error('ANALYSIS_PERMISSION_UNREADABLE');
  return permitted;
}

export const EVIDENCE_OUTCOMES = ['PROCEED', 'DISCARD_NOT_PERMITTED', 'DISCARD_CONSENT_CHANGED', 'DISCARD_SUPPRESSED', 'UNAVAILABLE'] as const;
export type EvidenceOutcome = (typeof EVIDENCE_OUTCOMES)[number];

function closed(): CognitionWorkPermit {
  return { permitted: false, consentState: 'UNAVAILABLE', epoch: null };
}

export function assertContentFree(d: CognitiveDecision): void {
  const fail = (field: string) => { throw new Error(`COGNITION_DECISION_FIELD_INVALID:${field}`); };
  if (!CODE.test(d.decisionKind)) fail('decisionKind');
  if (d.reasonCode !== undefined && !CODE.test(d.reasonCode)) fail('reasonCode');
  for (const [field, list, max] of [['subjectIds', d.subjectIds, 64], ['providerCallIds', d.providerCallIds, 16]] as const) {
    if (list !== undefined && (list.length > max || list.some((id) => !UUID.test(id)))) fail(field);
  }
  if (d.sessionId !== undefined && !UUID.test(d.sessionId)) fail('sessionId');
  for (const [field, value] of [['promptVersion', d.promptVersion], ['model', d.model]] as const) {
    if (value !== undefined && !VERSION.test(value)) fail(field);
  }
  for (const [field, value] of [['consentEpoch', d.consentEpoch], ['costMicroUsd', d.costMicroUsd], ['durationMs', d.durationMs]] as const) {
    if (value !== undefined && !(Number.isSafeInteger(value) && value >= 0)) fail(field);
  }
}
