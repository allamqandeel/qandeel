import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import {
  QANDEEL_ACTION_KINDS, capabilityStates, unknownCapabilityStates,
  type CapabilityGateReading, type CapabilityState, type QandeelActionKind, type QandeelCapabilityId,
} from '../capabilities/qandeel-capability-catalogue';
import type { ReplyIntents } from './reply-intent-markup';
import { actionableIntents, validateActionProposal, validatePreferenceChanges } from './reply-intents';
import type { ActionParamValue, ReplyIntentsView, ReplyPreferenceOutcome } from './reply-intents.types';
import { ReplyIntentsRepository } from './reply-intents.repository';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const GATE_COLUMNS = ['shared_invitation', 'shared_birth', 'replay_creation', 'voice_notes', 'live_call', 'introductions', 'public_entry'] as const;

export type CapabilityStates = Readonly<Record<QandeelCapabilityId, CapabilityState>>;
/** What to open, after the server re-read the capability now. The app executes it through the existing surfaces only. */
export type ReplyActionOpenView =
  | {
    readonly outcome: 'OPENED';
    readonly kind: QandeelActionKind;
    readonly params: Readonly<Record<string, ActionParamValue>>;
    readonly sessionId: string;
    /** REPLAY / VIDEO_EXPORT of the recent part: the range the server resolved when the reply was prepared. */
    readonly range: { readonly firstTurnId: string; readonly lastTurnId: string } | null;
  }
  | { readonly outcome: 'NOT_AVAILABLE_NOW' | 'DISMISSED' | 'UNAVAILABLE' };

/**
 * RECOVERY-01 Task 9 — the capability truth for a Personal turn and the reply intents ledger (migration 0233).
 *
 *   - `capabilities`: the person's availability NOW from the existing gates, read beside the preference read. Fail-soft:
 *     an unreadable answer makes every gated capability UNKNOWN (never AVAILABLE), and the turn goes on.
 *   - `record`: after the reply is committed, what the reply prepared — validated against the ONE catalogue and this
 *     turn's availability (an action) and the IP-IMP-01 vocabulary (preferences) — through the 0233 writer, which applies
 *     preferences through the 0153 write core. Best effort: the reply is already the person's, so a failure here is never
 *     the turn's failure; nothing is shown that was not recorded.
 *   - `list` / `open` / `dismiss`: the owner's.
 * Nothing here logs or stores a reply's words.
 */
@Injectable()
export class ReplyIntentsService {
  constructor(private readonly repository: ReplyIntentsRepository) {}

  async capabilities(accessToken: string): Promise<CapabilityStates> {
    try {
      const gates = decodeGates(await this.repository.availability(accessToken));
      return gates ? capabilityStates(gates) : unknownCapabilityStates();
    } catch {
      return unknownCapabilityStates();
    }
  }

  async record(userId: string, sourceTurnId: string, intents: ReplyIntents, states: CapabilityStates, safetyGuided: boolean): Promise<ReplyIntentsView | undefined> {
    const actionable = actionableIntents(intents, safetyGuided);
    const action = actionable.action ? validateActionProposal(actionable.action, states) : null;
    const { changes } = validatePreferenceChanges(actionable.preferences);
    const proposal = action?.ok ? action.proposal : null;
    if (proposal === null && changes.length === 0) return undefined;
    try {
      const rows = await this.repository.record(userId, sourceTurnId, proposal ? { kind: proposal.kind, params: { ...proposal.params } } : null, changes);
      const row = Array.isArray(rows) && rows.length === 1 ? rows[0] as Record<string, unknown> : null;
      if (!row || (row.outcome !== 'RECORDED' && row.outcome !== 'ALREADY_RECORDED')) return undefined;
      return decodeIntentsRow(row) ?? undefined;
    } catch {
      return undefined;
    }
  }

  /** The views of the given exchanges' intents, by source (USER) turn id. A failed read shows none (never a guess). */
  async list(accessToken: string, sourceTurnIds: readonly string[]): Promise<ReadonlyMap<string, ReplyIntentsView>> {
    if (sourceTurnIds.length === 0) return new Map();
    try {
      const rows = await this.repository.list(accessToken, sourceTurnIds);
      if (!Array.isArray(rows)) return new Map();
      const out = new Map<string, ReplyIntentsView>();
      for (const row of rows as Record<string, unknown>[]) {
        const view = decodeIntentsRow(row);
        if (view && typeof row.source_turn_id === 'string' && sourceTurnIds.includes(row.source_turn_id)) out.set(row.source_turn_id, view);
      }
      return out;
    } catch {
      return new Map();
    }
  }

  async open(accessToken: string, sourceTurnId: string): Promise<ReplyActionOpenView> {
    if (!UUID.test(sourceTurnId)) throw new BadRequestException('Unknown action.');
    const rows = await this.guard(() => this.repository.open(accessToken, sourceTurnId));
    const row = Array.isArray(rows) && rows.length === 1 ? rows[0] as Record<string, unknown> : null;
    if (!row) throw new ServiceUnavailableException('Action could not be opened.');
    if (row.outcome === 'NOT_AVAILABLE_NOW' || row.outcome === 'DISMISSED') return { outcome: row.outcome };
    if (row.outcome === 'UNAVAILABLE') throw new NotFoundException('Unknown action.');
    const kind = actionKind(row.action_kind);
    const params = decodeParams(row.action_params);
    const first = row.replay_first_turn_id;
    const last = row.replay_last_turn_id;
    if (row.outcome !== 'OPENED' || kind === null || params === null || typeof row.session_id !== 'string'
      || (first === null) !== (last === null) || (first !== null && (typeof first !== 'string' || typeof last !== 'string'))) {
      throw new ServiceUnavailableException('Action could not be opened.');
    }
    return { outcome: 'OPENED', kind, params, sessionId: row.session_id,
      range: typeof first === 'string' && typeof last === 'string' ? { firstTurnId: first, lastTurnId: last } : null };
  }

  async dismiss(accessToken: string, sourceTurnId: string): Promise<{ readonly outcome: 'DISMISSED' }> {
    if (!UUID.test(sourceTurnId)) throw new BadRequestException('Unknown action.');
    const rows = await this.guard(() => this.repository.dismiss(accessToken, sourceTurnId));
    const outcome = Array.isArray(rows) && rows.length === 1 ? (rows[0] as Record<string, unknown>).outcome : null;
    if (outcome === 'UNAVAILABLE') throw new NotFoundException('Unknown action.');
    if (outcome !== 'DISMISSED' && outcome !== 'ALREADY_DISMISSED') throw new ServiceUnavailableException('Action could not be dismissed.');
    return { outcome: 'DISMISSED' };
  }

  private async guard<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch {
      throw new ServiceUnavailableException('Actions are unavailable.');
    }
  }
}

function decodeGates(rows: unknown): CapabilityGateReading | null {
  if (!Array.isArray(rows) || rows.length !== 1 || typeof rows[0] !== 'object' || rows[0] === null) return null;
  const row = rows[0] as Record<string, unknown>;
  if (!GATE_COLUMNS.every((column) => typeof row[column] === 'boolean')) return null;
  return {
    sharedInvitation: row.shared_invitation as boolean, sharedBirth: row.shared_birth as boolean,
    replayCreation: row.replay_creation as boolean, voiceNotes: row.voice_notes as boolean, liveCall: row.live_call as boolean,
    introductions: row.introductions as boolean, publicEntry: row.public_entry as boolean,
  };
}

const actionKind = (value: unknown): QandeelActionKind | null =>
  typeof value === 'string' && (QANDEEL_ACTION_KINDS as readonly string[]).includes(value) ? value as QandeelActionKind : null;

function decodeParams(value: unknown): Record<string, ActionParamValue> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const out: Record<string, ActionParamValue> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== 'string' && typeof item !== 'number') return null;
    out[key] = item;
  }
  return out;
}

function decodeIntentsRow(row: Record<string, unknown>): ReplyIntentsView | null {
  let action: ReplyIntentsView['action'] = null;
  if (row.action_kind !== null && row.action_kind !== undefined) {
    const kind = actionKind(row.action_kind);
    const params = decodeParams(row.action_params);
    const state = row.action_state;
    if (kind === null || params === null || (state !== 'PROPOSED' && state !== 'OPENED' && state !== 'DISMISSED')) return null;
    action = { kind, params, state };
  }
  const raw = row.preference_outcomes;
  if (!Array.isArray(raw)) return null;
  const preferences: { field: string; value: string; outcome: ReplyPreferenceOutcome }[] = [];
  for (const item of raw as Record<string, unknown>[]) {
    if (typeof item?.field !== 'string' || typeof item.value !== 'string'
      || (item.outcome !== 'SAVED' && item.outcome !== 'UNCHANGED' && item.outcome !== 'STALE')) return null;
    preferences.push({ field: item.field, value: item.value, outcome: item.outcome });
  }
  return { action, preferences };
}
