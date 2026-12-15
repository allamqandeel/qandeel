import { Injectable, Logger } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import {
  ACTIVATION_MODES, COGNITIVE_CONSENT_STATES, COGNITIVE_RESPONSIBILITIES, type ActivationMode, type CognitionWorkPermit, type CognitiveConsentState,
  type CognitiveDecision, type CognitiveFailure, type CognitiveFailureOutcome, type CognitiveResponsibility, type OwedCognitiveWork, type SuppressionKind,
} from './cognition.types';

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
   */
  async recordFailure(userId: string, failure: CognitiveFailure): Promise<CognitiveFailureOutcome | null> {
    const decision: CognitiveDecision = { ...failure, outcome: 'FAILED_OWED' };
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

  /**
   * ISR-01 WP1.0 (migration 0244): the person's own deletion committed by this turn (a Memory FORGET, conversational or
   * recognised by the capture) becomes the 0235 suppression command for exactly the deleted subject: the fences bind from
   * its commit and the 0237 erasure run opens in the same transaction. Called AFTER the delete's own commit, in its own
   * transaction (0236's lock order); the command id is the deletion row's id, so a repeat is the same command.
   * NEVER THROWS and never undoes the delete: a failed attempt is retried here (bounded); whatever still fails stays pending
   * in the database (a deletion row without a mark), where the CognitiveErasureWorker's sweep retries it every cycle.
   * Logs nothing but a content-free warning.
   */
  async recordPersonDeletions(userId: string, sourceTurnId: string): Promise<PersonDeletionRecord> {
    if (!UUID.test(userId) || !UUID.test(sourceTurnId)) return { suppressed: 0, pending: true };
    for (let attempt = 1; attempt <= PERSON_DELETION_ATTEMPTS; attempt += 1) {
      try {
        const rows = await this.serverApi.rpc<{ outcome: string }[]>('server_record_person_deletions_v1', { p_user_id: userId, p_source_turn_id: sourceTurnId });
        const list = Array.isArray(rows) ? rows : [];
        const suppressed = list.filter((r) => r?.outcome === 'SUPPRESSED').length;
        if (list.some((r) => r?.outcome !== 'SUPPRESSED' && r?.outcome !== 'NOTHING_TO_SUPPRESS')) {
          this.logger.warn('a person deletion command was not recorded; the erasure sweep retries it');
          return { suppressed, pending: true };
        }
        return { suppressed, pending: false };
      } catch {
        // A contended person lock (55P03 after 2 s) or an outage: nothing of the attempt committed.
      }
    }
    this.logger.warn('a person deletion command is pending after retries; the erasure sweep retries it');
    return { suppressed: 0, pending: true };
  }

  /** Records one content-free decision. Refuses anything that is not a code, an id, a version or a number. */
  async recordDecision(userId: string, decision: CognitiveDecision): Promise<string> {
    assertContentFree(decision);
    const id = await this.serverApi.rpc<string>('server_record_cognitive_decision_v1', { p_user_id: userId, p_record: decision });
    return id;
  }
}

/** Attempts of one person deletion command inside the request (each its own transaction); the sweep takes over after. */
export const PERSON_DELETION_ATTEMPTS = 3;
export interface PersonDeletionRecord {
  /** Deletions of the turn whose suppression this call committed. */
  readonly suppressed: number;
  /** True when a deletion of the turn may still be unsuppressed: the erasure worker's sweep records it. */
  readonly pending: boolean;
}

export const EVIDENCE_OUTCOMES =['PROCEED', 'DISCARD_NOT_PERMITTED', 'DISCARD_CONSENT_CHANGED', 'DISCARD_SUPPRESSED', 'UNAVAILABLE'] as const;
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
