import { createHash } from 'node:crypto';
import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { COGNITIVE_CONSENT_STATES, type CognitiveConsentState } from './cognition.types';
import { personCachePurge } from './person-cache-purge';
import { SensitiveInferenceReevaluationService } from './sensitive-inference-reevaluation.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const VERSION = /^COGNITIVE_ANALYSIS_V[1-9][0-9]{0,3}$/u;
const SHA256 = /^[0-9a-f]{64}$/u;
const invalid = () => new BadRequestException({ outcome: 'INVALID_REQUEST' });
const unavailable = () => new ServiceUnavailableException({ outcome: 'UNAVAILABLE' });

type Act = 'pause' | 'resume' | 'withdraw';
const ACTS: Record<Act, { rpc: string; outcomes: readonly string[] }> = {
  pause: { rpc: 'server_pause_cognitive_analysis_v1', outcomes: ['PAUSED', 'NOT_GRANTED'] },
  // ISR-01 (0257, DEC-19): a resume while a newer version is current is refused with VERSION_NOT_CURRENT (nothing recorded):
  // the person grants the current version, which resumes analysis under it.
  resume: { rpc: 'server_resume_cognitive_analysis_v1', outcomes: ['RESUMED', 'NOT_PAUSED', 'VERSION_NOT_CURRENT'] },
  withdraw: { rpc: 'server_withdraw_cognitive_consent_v1', outcomes: ['WITHDRAWN', 'NOT_GRANTED'] },
};

/**
 * The erasure of the person's CURRENT withdrawal, or (0257, DEC-17) of their latest "delete everything" request when they never
 * granted, as the person may be told it (0237's run states, 0257's view).
 */
export type CognitiveErasureView = 'ERASING' | 'ERASED' | 'BLOCKED';
const ERASURE_OF_RUN: Readonly<Record<string, CognitiveErasureView>> = { PENDING: 'ERASING', EXPANDED: 'ERASING', ERASED: 'ERASED', BLOCKED: 'BLOCKED' };

/** The installed consent text, exactly as the catalogue holds it (DEC-01: the screen shows exactly this). */
export interface CognitiveConsentTextView {
  readonly version: string;
  readonly ar: string;
  readonly en: string;
  readonly arSha256: string;
  readonly enSha256: string;
}

interface ViewRow {
  consent_state: string; consent_version: string | null; current_version: string | null; analysis_permitted: boolean; knowledge_usable: boolean;
  erase_due_at: string | null; text_ar: string | null; text_en: string | null; text_ar_sha256: string | null; text_en_sha256: string | null;
  deferred_version: string | null; ask_now: boolean; erasure_state: string | null; understanding_held: boolean;
}

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/**
 * INTEL-SEMANTIC-REVIEW-01 — the person's cognitive-analysis consent (contract §4.2–4.3; OD-1, OD-8; DEC-01). The state
 * (0235) with the CURRENT installed text and the person's "Not now" (0250), and the person's acts: the four of 0235, "Not
 * now" for the current version, and "delete everything ANDEEL understood about me, now" (0250 over 0237's consent
 * erasure). Each act is idempotent per command, recorded in the database in the same transaction as the epoch that stops
 * in-flight work (approval annex §4). The response carries no epoch and no internal id. With an empty catalogue `text` is
 * null and `askNow` false: the transition state, in which no screen asks anything.
 */
@Injectable()
export class CognitiveConsentService {
  constructor(private readonly serverApi: SupabaseServiceRoleApiService, private readonly older: SensitiveInferenceReevaluationService) {}

  async state(userId: string) {
    // ISR-01 (0257): v2 is 0250's view unchanged plus the DEC-17 erasure state and whether any understanding is held.
    const row = await this.first<ViewRow>('server_cognitive_consent_view_v2', { p_user_id: userId });
    if (!row || !COGNITIVE_CONSENT_STATES.includes(row.consent_state as CognitiveConsentState)) throw unavailable();
    return {
      consentState: row.consent_state as CognitiveConsentState,
      grantedVersion: row.consent_version,
      currentVersion: row.current_version,
      understandingActive: row.analysis_permitted === true,
      knowledgeInUse: row.knowledge_usable === true,
      erasureDueAt: row.erase_due_at,
      erasure: row.erasure_state === null ? null : (ERASURE_OF_RUN[row.erasure_state] ?? null),
      askNow: row.ask_now === true,
      /** ISR-01 (0257, DEC-17): ANDEEL holds some understanding of the person (the "delete everything" entry is offered). */
      hasUnderstanding: row.understanding_held === true,
      text: textOf(row),
    };
  }

  /**
   * The consent promises that nothing sensitive is inferred which the person did not say. What was formed before they agreed is therefore checked first
   * (QAN-BL-INTEL-22): until that has finished nothing is granted, so nothing older is used; a check that fails grants nothing, and the person may try again.
   */
  async grant(userId: string, body: unknown) {
    const { commandId, version } = parse(body, true);
    await this.older.reevaluatePerson(userId).catch(() => { throw unavailable(); });
    const row = await this.first<{ outcome: string }>('server_grant_cognitive_consent_v1', { p_user_id: userId, p_command_id: commandId, p_consent_version: version });
    if (row?.outcome === 'GRANTED' || row?.outcome === 'VERSION_NOT_CURRENT') return { outcome: row.outcome };
    if (row?.outcome === 'COMMAND_CONFLICT') throw invalid();
    throw unavailable();
  }

  async act(userId: string, act: Act, body: unknown) {
    const { commandId } = parse(body, false);
    let row: { outcome: string } | undefined;
    try {
      row = await this.first<{ outcome: string }>(ACTS[act].rpc, { p_user_id: userId, p_command_id: commandId });
    } finally {
      // ISR-01 §4.6 step 6 (DEC-11): a pause or a withdrawal purges this process's caches of the person at once, after its
      // commit (and also when its answer was lost: a purge is never wrong, only a re-read).
      if (act !== 'resume') personCachePurge.purgePerson(userId);
    }
    if (row && ACTS[act].outcomes.includes(row.outcome)) return { outcome: row.outcome };
    if (row?.outcome === 'COMMAND_CONFLICT') throw invalid();
    throw unavailable();
  }

  /** «لا أوافق الآن» / "Not now" for the current version (0250): not a consent act; the person is not asked again for it. */
  async defer(userId: string, body: unknown) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const value = body as Record<string, unknown>;
    if (Object.keys(value).some((key) => key !== 'version') || typeof value.version !== 'string' || !VERSION.test(value.version)) throw invalid();
    const row = await this.first<{ outcome: string }>('server_defer_cognitive_consent_v1', { p_user_id: userId, p_consent_version: value.version });
    if (row?.outcome === 'DEFERRED' || row?.outcome === 'VERSION_NOT_CURRENT' || row?.outcome === 'NOT_ASKED') return { outcome: row.outcome };
    throw unavailable();
  }

  /**
   * "Delete everything ANDEEL understood about me", now (OD-1; 0250): the withdrawal (use stops at its commit) and 0237's
   * consent erasure of it, begun in the same transaction. A person who never granted (0257, DEC-17): their existing
   * knowledge is barred at once and erased through 0237, with no withdrawal. ERASED | ERASING (the worker completes it) |
   * BLOCKED.
   */
  async eraseNow(userId: string, body: unknown) {
    const { commandId } = parse(body, false);
    let row: { outcome: string } | undefined;
    try {
      row = await this.first<{ outcome: string }>('server_erase_cognitive_understanding_now_v1', { p_user_id: userId, p_command_id: commandId });
    } finally {
      // ISR-01 §4.6 step 6 (DEC-11) / DEC-17: the erasure purges this process's caches of the person at once, as a withdrawal does.
      personCachePurge.purgePerson(userId);
    }
    if (row && ['ERASED', 'ERASING', 'BLOCKED'].includes(row.outcome)) return { outcome: row.outcome };
    if (row?.outcome === 'COMMAND_CONFLICT') throw invalid();
    throw unavailable();
  }

  private async first<T>(name: string, body: Record<string, unknown>): Promise<T | undefined> {
    try {
      const rows = await this.serverApi.rpc<T[]>(name, body);
      return Array.isArray(rows) ? rows[0] : undefined;
    } catch {
      throw unavailable();
    }
  }
}

/**
 * The installed text, only when the catalogue answered it whole and each language is exactly the text its stored
 * SHA-256 names (the database computes and checks those digests itself; a text that does not match them is never shown).
 */
function textOf(row: ViewRow): CognitiveConsentTextView | null {
  if (row.current_version === null) return null;
  const { current_version: version, text_ar: ar, text_en: en, text_ar_sha256: arSha256, text_en_sha256: enSha256 } = row;
  if (!VERSION.test(version) || typeof ar !== 'string' || typeof en !== 'string' || typeof arSha256 !== 'string' || typeof enSha256 !== 'string'
    || !SHA256.test(arSha256) || !SHA256.test(enSha256) || sha256(ar) !== arSha256 || sha256(en) !== enSha256) throw unavailable();
  return { version, ar, en, arSha256, enSha256 };
}

function parse(body: unknown, withVersion: boolean): { commandId: string; version: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
  const value = body as Record<string, unknown>;
  const allowed = withVersion ? ['commandId', 'version'] : ['commandId'];
  if (Object.keys(value).some((key) => !allowed.includes(key))) throw invalid();
  if (typeof value.commandId !== 'string' || !UUID.test(value.commandId)) throw invalid();
  if (withVersion && (typeof value.version !== 'string' || !VERSION.test(value.version))) throw invalid();
  return { commandId: value.commandId, version: withVersion ? (value.version as string) : '' };
}
