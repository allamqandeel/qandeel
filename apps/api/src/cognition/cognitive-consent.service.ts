import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { COGNITIVE_CONSENT_STATES, type CognitiveConsentState } from './cognition.types';
import { personCachePurge } from './person-cache-purge';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const VERSION = /^COGNITIVE_ANALYSIS_V[1-9][0-9]{0,3}$/u;
const invalid = () => new BadRequestException({ outcome: 'INVALID_REQUEST' });
const unavailable = () => new ServiceUnavailableException({ outcome: 'UNAVAILABLE' });

type Act = 'pause' | 'resume' | 'withdraw';
const ACTS: Record<Act, { rpc: string; outcomes: readonly string[] }> = {
  pause: { rpc: 'server_pause_cognitive_analysis_v1', outcomes: ['PAUSED', 'NOT_GRANTED'] },
  resume: { rpc: 'server_resume_cognitive_analysis_v1', outcomes: ['RESUMED', 'NOT_PAUSED'] },
  withdraw: { rpc: 'server_withdraw_cognitive_consent_v1', outcomes: ['WITHDRAWN', 'NOT_GRANTED'] },
};

/**
 * INTEL-SEMANTIC-REVIEW-01 (WP1.0) — the person's cognitive-analysis consent (contract §4.2–4.3; OD-1, OD-8). The consent
 * TEXT is Product copy installed after the Copy Gate (none is installed yet: `currentVersion` is null); this service reads
 * the state and records the person's four acts. Each act is idempotent per command, recorded in the database in the same
 * transaction as the epoch that stops in-flight work (approval annex §4). The response carries no epoch and no internal id.
 */
@Injectable()
export class CognitiveConsentService {
  constructor(private readonly serverApi: SupabaseServiceRoleApiService) {}

  async state(userId: string) {
    const row = await this.first<{ consent_state: string; consent_version: string | null; current_version: string | null; analysis_permitted: boolean;
      knowledge_usable: boolean; erase_due_at: string | null }>('server_cognitive_consent_state_v1', { p_user_id: userId });
    if (!row || !COGNITIVE_CONSENT_STATES.includes(row.consent_state as CognitiveConsentState)) throw unavailable();
    return {
      consentState: row.consent_state as CognitiveConsentState,
      grantedVersion: row.consent_version,
      currentVersion: row.current_version,
      understandingActive: row.analysis_permitted === true,
      knowledgeInUse: row.knowledge_usable === true,
      erasureDueAt: row.erase_due_at,
    };
  }

  async grant(userId: string, body: unknown) {
    const { commandId, version } = parse(body, true);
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

  private async first<T>(name: string, body: Record<string, unknown>): Promise<T | undefined> {
    try {
      const rows = await this.serverApi.rpc<T[]>(name, body);
      return Array.isArray(rows) ? rows[0] : undefined;
    } catch {
      throw unavailable();
    }
  }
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
