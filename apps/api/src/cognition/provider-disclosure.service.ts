import { createHash } from 'node:crypto';
import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { BRAIN_PROVIDERS, type BrainProvider } from '../model-router/brain-provider';
import { replyDisclosureGate, supabaseProviderDisclosureCoverage, type ReplyDisclosureGate } from '../model-router/provider-disclosure-binding';
import type { ProviderDisclosureService as DisclosedService } from '../model-router/provider-disclosure-text';

/**
 * ISR-01 AI-01 (G2 Final Acceptance Directions, 2026-12-15; migration 0265) — the Personal reply's disclosure gate: the
 * turn's ONE read of `server_provider_disclosure_covered_v1` for the REPLY service and the selected reply provider, launched
 * where the turn already launches its gather (the written / voice-note turn and the live call). See
 * model-router/provider-disclosure-binding.ts. Optional wherever it is composed: absent (unit tests), nothing is asked.
 */
@Injectable()
export class ProviderDisclosureGateService {
  constructor(private readonly serverApi: SupabaseServiceRoleApiService) {}

  replyGate(userId: string, environment: NodeJS.ProcessEnv = process.env): ReplyDisclosureGate {
    return replyDisclosureGate(userId, supabaseProviderDisclosureCoverage(this.serverApi), environment);
  }
}

export type ProviderDisclosureState = 'NOT_INSTALLED' | 'NOT_ASKED' | 'AGREED' | 'DECLINED' | 'VERSION_NOT_CURRENT';
const STATES: readonly string[] = ['NOT_INSTALLED', 'NOT_ASKED', 'AGREED', 'DECLINED', 'VERSION_NOT_CURRENT'];
const SERVICES: readonly DisclosedService[] = ['REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const VERSION = /^PROVIDER_DISCLOSURE_(REPLY|SHARED_WORLD|PUBLIC_WORLD)_V[1-9][0-9]{0,3}$/u;
const SHA256 = /^[0-9a-f]{64}$/u;
const invalid = () => new BadRequestException({ outcome: 'INVALID_REQUEST' });
const unavailable = () => new ServiceUnavailableException({ outcome: 'UNAVAILABLE' });
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/** The current installed text of a service, exactly as the catalogue holds it (the screen shows exactly this). */
export interface ProviderDisclosureTextView {
  readonly version: string;
  readonly providers: readonly BrainProvider[];
  readonly ar: string;
  readonly en: string;
  readonly arSha256: string;
  readonly enSha256: string;
}

export interface ProviderDisclosureView {
  readonly service: DisclosedService;
  readonly state: ProviderDisclosureState;
  readonly askNow: boolean;
  readonly text: ProviderDisclosureTextView | null;
}

interface ViewRow {
  service: string; state: string; decided_version: string | null; current_version: string | null; providers: string[] | null;
  text_ar: string | null; text_en: string | null; text_ar_sha256: string | null; text_en_sha256: string | null; ask_now: boolean;
}

/**
 * ISR-01 AI-01 — the person's provider disclosures (0265): the state per service with the CURRENT installed text, and the
 * person's act on the version they were shown («أوافق» / "I agree" → AGREED; «لا أوافق الآن» / "Not now" → DECLINED),
 * idempotent per command. With nothing installed every service is NOT_INSTALLED, `text` null and `askNow` false: the
 * transition, in which nothing is asked.
 */
@Injectable()
export class ProviderDisclosureService {
  constructor(private readonly serverApi: SupabaseServiceRoleApiService) {}

  async state(userId: string): Promise<{ readonly disclosures: readonly ProviderDisclosureView[] }> {
    let rows: unknown;
    try {
      rows = await this.serverApi.rpc<ViewRow[]>('server_provider_disclosure_view_v1', { p_user_id: userId });
    } catch {
      throw unavailable();
    }
    if (!Array.isArray(rows) || rows.length !== SERVICES.length) throw unavailable();
    return { disclosures: (rows as ViewRow[]).map((row, index) => viewOf(row, SERVICES[index] as DisclosedService)) };
  }

  async decide(userId: string, decision: 'AGREED' | 'DECLINED', body: unknown): Promise<{ readonly outcome: string }> {
    const { commandId, service, version } = parse(body);
    let rows: unknown;
    try {
      rows = await this.serverApi.rpc<{ outcome: string }[]>('server_decide_provider_disclosure_v1', {
        p_user_id: userId, p_command_id: commandId, p_service: service, p_version: version, p_decision: decision,
      });
    } catch {
      throw unavailable();
    }
    const outcome = Array.isArray(rows) ? (rows[0] as { outcome?: unknown } | undefined)?.outcome : undefined;
    if (outcome === decision || outcome === 'VERSION_NOT_CURRENT') return { outcome: outcome as string };
    if (outcome === 'COMMAND_CONFLICT') throw invalid();
    throw unavailable();
  }
}

/** One service's state, with its text only when the catalogue answered it whole and each language matches its digest. */
function viewOf(row: ViewRow, expected: DisclosedService): ProviderDisclosureView {
  if (row.service !== expected || !STATES.includes(row.state) || typeof row.ask_now !== 'boolean') throw unavailable();
  if (row.current_version === null) {
    if (row.state !== 'NOT_INSTALLED') throw unavailable();
    return { service: expected, state: 'NOT_INSTALLED', askNow: false, text: null };
  }
  const { current_version: version, text_ar: ar, text_en: en, text_ar_sha256: arSha256, text_en_sha256: enSha256, providers } = row;
  if (!VERSION.test(version) || !version.startsWith(`PROVIDER_DISCLOSURE_${expected}_`) || typeof ar !== 'string' || typeof en !== 'string'
    || typeof arSha256 !== 'string' || typeof enSha256 !== 'string' || !SHA256.test(arSha256) || !SHA256.test(enSha256)
    || sha256(ar) !== arSha256 || sha256(en) !== enSha256 || !Array.isArray(providers) || providers.length === 0
    || !providers.every((provider) => (BRAIN_PROVIDERS as readonly string[]).includes(provider))) throw unavailable();
  return {
    service: expected, state: row.state as ProviderDisclosureState, askNow: row.ask_now,
    text: { version, providers: providers as BrainProvider[], ar, en, arSha256, enSha256 },
  };
}

function parse(body: unknown): { commandId: string; service: DisclosedService; version: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
  const value = body as Record<string, unknown>;
  if (Object.keys(value).some((key) => !['commandId', 'service', 'version'].includes(key))) throw invalid();
  if (typeof value.commandId !== 'string' || !UUID.test(value.commandId)) throw invalid();
  if (typeof value.service !== 'string' || !(SERVICES as readonly string[]).includes(value.service)) throw invalid();
  if (typeof value.version !== 'string' || !VERSION.test(value.version) || !value.version.startsWith(`PROVIDER_DISCLOSURE_${value.service}_`)) throw invalid();
  return { commandId: value.commandId, service: value.service as DisclosedService, version: value.version };
}
