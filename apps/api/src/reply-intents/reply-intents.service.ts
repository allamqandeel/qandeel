import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import {
  ANDEEL_ACTION_KINDS, capabilityStates, unknownCapabilityStates,
  type CapabilityGateReading, type CapabilityState, type AndeelActionKind, type AndeelCapabilityId,
} from '../capabilities/andeel-capability-catalogue';
import type { ReplyIntents } from './reply-intent-markup';
import { actionAttempted, actionableIntents, validateActionProposal, validatePreferenceChanges } from './reply-intents';
import type {
  ActionParamValue, ReplyActionResolution, ReplyIntentsView, ReplyPreferenceOutcome, ReplyPreferenceView, ReplyPreferencesSettledView,
} from './reply-intents.types';
import { ReplyIntentsRepository } from './reply-intents.repository';
import { DataApiError } from '../conversation/supabase-data-api.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const GATE_COLUMNS = ['shared_invitation', 'shared_birth', 'replay_creation', 'voice_notes', 'live_call', 'introductions', 'public_entry'] as const;
const PREFERENCE_OUTCOMES: readonly ReplyPreferenceOutcome[] = ['PROPOSED', 'SAVED', 'UNCHANGED', 'STALE', 'DISMISSED', 'UNGROUNDED'];
/** v1.2 (FIX-5): an attempted action whose record could not be written: the person is told nothing was prepared. */
const NOT_PREPARED: ReplyIntentsView = Object.freeze({ action: null, preferences: Object.freeze([]) as readonly ReplyPreferenceView[], notPrepared: true });

/**
 * What `record` did: NONE (the reply prepared and proposed nothing), RECORDED (the ledger's view), or FAILED (the write
 * failed: an attempted action is shown as NOT prepared, never as prepared; a preference proposal is not shown).
 */
export type RecordedReplyIntents =
  | { readonly outcome: 'NONE' }
  | { readonly outcome: 'RECORDED'; readonly view: ReplyIntentsView }
  | { readonly outcome: 'FAILED'; readonly view?: ReplyIntentsView };
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F]/u;

export type CapabilityStates = Readonly<Record<AndeelCapabilityId, CapabilityState>>;
/** The turn's capability truth: availability now, and this conversation's topic names (newest first, ≤ 8). */
export interface TurnCapabilities {
  readonly states: CapabilityStates;
  readonly topics: readonly string[];
}
export const UNREAD_TURN_CAPABILITIES: TurnCapabilities = Object.freeze({ states: unknownCapabilityStates(), topics: Object.freeze([]) as readonly string[] });

/**
 * RECOVERY-01 Task 9.1, Directive v1.4 §4 — what one capability read gave: READ (the person's own answer, decoded), REFUSED
 * (the Data API refused the caller - 401 / 403 - or answered something that is not a valid reading: nothing about this
 * person may be assumed from it), or FAILED (the read did not complete: a transport failure, a server error, a timeout).
 */
export type CapabilityReadOutcome =
  | { readonly outcome: 'READ'; readonly capabilities: TurnCapabilities }
  | { readonly outcome: 'REFUSED' | 'FAILED' };

/** What to open, after the server re-read the capability now. The app executes it through the existing surfaces only. */
export type ReplyActionOpenView =
  | {
    readonly outcome: 'OPENED';
    readonly kind: AndeelActionKind;
    readonly params: Readonly<Record<string, ActionParamValue>>;
    /** The conversation the reply was given in. */
    readonly sessionId: string;
    /** What the server resolved when the reply was prepared (never the model's): null when the kind names nothing. */
    readonly resolution: ReplyActionResolution;
    /** The conversation the action points to (OPEN_CONVERSATION / OPEN_TOPIC, a resolved Replay part). */
    readonly targetSessionId: string | null;
    /** OPEN_CONVERSATION / OPEN_TOPIC: the topic's last moment (Session Position) in that conversation. */
    readonly targetPosition: number | null;
    /** OPEN_TOPIC / a resolved topic part: the person's own topic. */
    readonly topicId: string | null;
    /** A resolved REPLAY / VIDEO_EXPORT: its parts, each by its first and last message, in the conversation's order (0342). */
    readonly parts: readonly { readonly firstTurnId: string; readonly lastTurnId: string }[] | null;
  }
  | { readonly outcome: 'NOT_AVAILABLE_NOW' | 'DISMISSED' | 'UNAVAILABLE' };

/** The person's prepared Shared World suggestion: WAITING (`worldId` null) or READY in the World it now belongs to. */
export interface PreparedWorldView {
  readonly sourceTurnId: string;
  readonly name: string | null;
  readonly purpose: string | null;
  readonly worldId: string | null;
}

/**
 * RECOVERY-01 Task 9 — the capability truth for a Personal turn and the reply intents ledger (migration 0233).
 *
 *   - `capabilities`: the person's availability NOW from the existing gates and this conversation's topics, read beside the
 *     preference read. Fail-soft: an unreadable answer makes every gated capability UNKNOWN (never AVAILABLE) and names no
 *     topic, and the turn goes on.
 *   - `record`: after the reply is committed, what the reply prepared — validated against the ONE catalogue and this
 *     turn's availability (an action) and the IP-IMP-01 vocabulary (preferences) — through the 0233 writer, which resolves
 *     a named target against the person's own data and keeps each preference as a PROPOSAL (v1.2, FIX-1) when the cited
 *     words are the person's own. Best effort: the reply is already the person's, so a failure here is never the turn's
 *     failure; nothing is shown as prepared or proposed that was not recorded (v1.2, FIX-5: an action the reply tried to
 *     prepare and that was not recorded is shown as not prepared).
 *   - `confirmPreferences` / `dismissPreferences` (v1.2, FIX-1): the person's own decision on a reply's proposals; the
 *     confirmation applies them through the 0153 write core against the version the TURN read, exactly once.
 *   - `list` / `open` / `dismiss`, and the Shared World preparation (`bindPreparedWorld` / `preparedWorlds` /
 *     `settlePreparedWorld`): the owner's.
 * Nothing here logs or stores a reply's words.
 */
@Injectable()
export class ReplyIntentsService {
  constructor(private readonly repository: ReplyIntentsRepository) {}

  async capabilities(accessToken: string, sessionId: string | null): Promise<TurnCapabilities> {
    const read = await this.readCapabilities(accessToken, sessionId);
    return read.outcome === 'READ' ? read.capabilities : UNREAD_TURN_CAPABILITIES;
  }

  /** The same read, saying why it gave nothing (v1.4 §4: only a FAILED read may fall back to a recent reading). */
  async readCapabilities(accessToken: string, sessionId: string | null): Promise<CapabilityReadOutcome> {
    let rows: unknown;
    try {
      rows = await this.repository.availability(accessToken, sessionId);
    } catch (error) {
      return { outcome: error instanceof DataApiError && (error.status === 401 || error.status === 403) ? 'REFUSED' : 'FAILED' };
    }
    const gates = decodeGates(rows);
    return gates ? { outcome: 'READ', capabilities: { states: capabilityStates(gates), topics: decodeTopics(rows) } } : { outcome: 'REFUSED' };
  }

  async record(userId: string, sourceTurnId: string, intents: ReplyIntents, states: CapabilityStates, safetyGuided: boolean,
    expectedVersion: number): Promise<RecordedReplyIntents> {
    const actionable = actionableIntents(intents, safetyGuided);
    const attempted = actionAttempted(actionable);
    const action = actionable.action ? validateActionProposal(actionable.action, states) : null;
    const { changes } = validatePreferenceChanges(actionable.preferences);
    const proposal = action?.ok ? action.proposal : null;
    if (!attempted && changes.length === 0) return { outcome: 'NONE' };
    const failed: RecordedReplyIntents = attempted ? { outcome: 'FAILED', view: NOT_PREPARED } : { outcome: 'FAILED' };
    try {
      const rows = await this.repository.record(userId, sourceTurnId, proposal ? { kind: proposal.kind, params: { ...proposal.params } } : null,
        changes.map(({ field, value, said }) => ({ field, value, said })), expectedVersion, attempted);
      const row = Array.isArray(rows) && rows.length === 1 ? rows[0] as Record<string, unknown> : null;
      if (!row || (row.outcome !== 'RECORDED' && row.outcome !== 'ALREADY_RECORDED')) return failed;
      const view = decodeIntentsRow(row);
      return view ? { outcome: 'RECORDED', view } : failed;
    } catch {
      return failed;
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
    const resolution = decodeResolution(row.resolution);
    const parts = decodeParts(row.replay_parts);
    const targetSessionId = optionalId(row.target_session_id);
    const topicId = optionalId(row.target_thread_id);
    const targetPosition = row.target_sp === null ? null : Number.isSafeInteger(row.target_sp) && (row.target_sp as number) >= 0 ? row.target_sp as number : undefined;
    if (row.outcome !== 'OPENED' || kind === null || params === null || typeof row.session_id !== 'string' || resolution === undefined
      || parts === undefined
      || targetSessionId === undefined || topicId === undefined || targetPosition === undefined) {
      throw new ServiceUnavailableException('Action could not be opened.');
    }
    return { outcome: 'OPENED', kind, params, sessionId: row.session_id, resolution, targetSessionId, targetPosition, topicId, parts };
  }

  async dismiss(accessToken: string, sourceTurnId: string): Promise<{ readonly outcome: 'DISMISSED' }> {
    if (!UUID.test(sourceTurnId)) throw new BadRequestException('Unknown action.');
    const rows = await this.guard(() => this.repository.dismiss(accessToken, sourceTurnId));
    const outcome = Array.isArray(rows) && rows.length === 1 ? (rows[0] as Record<string, unknown>).outcome : null;
    if (outcome === 'UNAVAILABLE') throw new NotFoundException('Unknown action.');
    if (outcome !== 'DISMISSED' && outcome !== 'ALREADY_DISMISSED') throw new ServiceUnavailableException('Action could not be dismissed.');
    return { outcome: 'DISMISSED' };
  }

  /** v1.2 (FIX-1): the person confirms the preferences a reply proposed: each applied once, never over a newer choice. */
  confirmPreferences(accessToken: string, sourceTurnId: string): Promise<ReplyPreferencesSettledView> {
    return this.settlePreferences(sourceTurnId, 'CONFIRMED', () => this.repository.confirmPreferences(accessToken, sourceTurnId));
  }

  /** v1.2 (FIX-1): the person sets the proposals aside; nothing changes. */
  dismissPreferences(accessToken: string, sourceTurnId: string): Promise<ReplyPreferencesSettledView> {
    return this.settlePreferences(sourceTurnId, 'DISMISSED', () => this.repository.dismissPreferences(accessToken, sourceTurnId));
  }

  private async settlePreferences(sourceTurnId: string, done: 'CONFIRMED' | 'DISMISSED', work: () => Promise<unknown>): Promise<ReplyPreferencesSettledView> {
    if (!UUID.test(sourceTurnId)) throw new BadRequestException('Unknown proposal.');
    const rows = await this.guard(work);
    const row = Array.isArray(rows) && rows.length === 1 ? rows[0] as Record<string, unknown> : null;
    if (row?.outcome === 'UNAVAILABLE') throw new NotFoundException('Unknown proposal.');
    const preferences = row ? decodePreferences(row.preference_outcomes) : null;
    if (!row || (row.outcome !== done && row.outcome !== 'ALREADY_SETTLED') || preferences === null) {
      throw new ServiceUnavailableException('Proposal could not be settled.');
    }
    return { outcome: row.outcome === 'ALREADY_SETTLED' ? 'ALREADY_SETTLED' : done, preferences };
  }

  /**
   * D-T9-1: keeps the person's edited Shared World suggestion with the invitation command their app just sent (the
   * existing invitation authority sent it; nothing here sends, reveals or creates anything).
   */
  async bindPreparedWorld(accessToken: string, sourceTurnId: string, body: unknown): Promise<{ readonly outcome: 'BOUND' }> {
    const input = decodeBindBody(body);
    if (!UUID.test(sourceTurnId) || input === null) throw new BadRequestException('Invalid preparation.');
    const rows = await this.guard(() => this.repository.bindPreparedWorld(accessToken, sourceTurnId, input.commandId, input.name, input.purpose));
    const outcome = Array.isArray(rows) && rows.length === 1 ? (rows[0] as Record<string, unknown>).outcome : null;
    if (outcome === 'UNAVAILABLE') throw new NotFoundException('Unknown preparation.');
    if (outcome !== 'BOUND') throw new ServiceUnavailableException('Preparation could not be kept.');
    return { outcome: 'BOUND' };
  }

  /** The person's kept Shared World suggestions: WAITING until the World their invitation produced exists and is theirs. */
  async preparedWorlds(accessToken: string): Promise<readonly PreparedWorldView[]> {
    const rows = await this.guard(() => this.repository.listPreparedWorlds(accessToken));
    if (!Array.isArray(rows)) throw new ServiceUnavailableException('Preparations are unavailable.');
    const out: PreparedWorldView[] = [];
    for (const row of rows as Record<string, unknown>[]) {
      const name = row.name === null || typeof row.name === 'string' ? row.name : undefined;
      const purpose = row.purpose === null || typeof row.purpose === 'string' ? row.purpose : undefined;
      const worldId = optionalId(row.world_id);
      if (typeof row.source_turn_id !== 'string' || !UUID.test(row.source_turn_id) || name === undefined || purpose === undefined || worldId === undefined) {
        throw new ServiceUnavailableException('Preparations are unavailable.');
      }
      out.push({ sourceTurnId: row.source_turn_id, name, purpose, worldId });
    }
    return out;
  }

  /** USED once it became the World's settings proposal, DISMISSED when the person sets it aside. Idempotent. */
  async settlePreparedWorld(accessToken: string, sourceTurnId: string, body: unknown): Promise<{ readonly outcome: 'SETTLED' }> {
    const outcome = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).outcome : undefined;
    if (!UUID.test(sourceTurnId) || (outcome !== 'USED' && outcome !== 'DISMISSED')) throw new BadRequestException('Invalid settlement.');
    const rows = await this.guard(() => this.repository.settlePreparedWorld(accessToken, sourceTurnId, outcome));
    const result = Array.isArray(rows) && rows.length === 1 ? (rows[0] as Record<string, unknown>).outcome : null;
    if (result === 'UNAVAILABLE') throw new NotFoundException('Unknown preparation.');
    if (result !== 'SETTLED' && result !== 'ALREADY_SETTLED') throw new ServiceUnavailableException('Preparation could not be settled.');
    return { outcome: 'SETTLED' };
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

/** This conversation's topic names; a malformed answer names none (the topics are a help, never a requirement). */
function decodeTopics(rows: unknown): readonly string[] {
  const topics = Array.isArray(rows) ? (rows[0] as Record<string, unknown> | undefined)?.topics : undefined;
  if (!Array.isArray(topics) || topics.length > 8 || !topics.every((t) => typeof t === 'string' && t.length > 0 && t.length <= 60)) return [];
  return topics as string[];
}

function decodeBindBody(body: unknown): { commandId: string; name: string | null; purpose: string | null } | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const { commandId, name, purpose } = body as Record<string, unknown>;
  const text = (value: unknown, max: number): string | null | undefined => {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (trimmed === '') return null;
    return [...trimmed].length <= max && !CONTROL.test(trimmed) ? trimmed : undefined;
  };
  const n = text(name, 80);
  const p = text(purpose, 500);
  if (typeof commandId !== 'string' || !UUID.test(commandId) || n === undefined || p === undefined || (n === null && p === null)) return null;
  return { commandId, name: n, purpose: p };
}

const actionKind = (value: unknown): AndeelActionKind | null =>
  typeof value === 'string' && (ANDEEL_ACTION_KINDS as readonly string[]).includes(value) ? value as AndeelActionKind : null;

/** A uuid, null, or undefined when malformed. */
const optionalId = (value: unknown): string | null | undefined =>
  value === null || value === undefined ? null : typeof value === 'string' && UUID.test(value) ? value : undefined;

const decodeResolution = (value: unknown): ReplyActionResolution | undefined =>
  value === null || value === undefined ? null : value === 'RESOLVED' || value === 'UNRESOLVED' ? value : undefined;

/** The parts as 0342 answers them; undefined when they are not exactly that. */
function decodeParts(value: unknown): readonly { readonly firstTurnId: string; readonly lastTurnId: string }[] | null | undefined {
  if (value === null) return null;
  if (!Array.isArray(value) || value.length < 1) return undefined;
  const out: { firstTurnId: string; lastTurnId: string }[] = [];
  for (const part of value as unknown[]) {
    const { first, last } = (part ?? {}) as Record<string, unknown>;
    if (typeof first !== 'string' || typeof last !== 'string' || !UUID.test(first) || !UUID.test(last)) return undefined;
    out.push({ firstTurnId: first, lastTurnId: last });
  }
  return out;
}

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
    const resolution = decodeResolution(row.resolution);
    if (kind === null || params === null || resolution === undefined || (state !== 'PROPOSED' && state !== 'OPENED' && state !== 'DISMISSED')) return null;
    action = { kind, params, state, resolution };
  }
  const preferences = decodePreferences(row.preference_outcomes);
  const notPrepared = row.action_not_prepared;
  if (preferences === null || (notPrepared !== undefined && typeof notPrepared !== 'boolean') || (notPrepared === true && action !== null)) return null;
  return notPrepared === true ? { action, preferences, notPrepared: true } : { action, preferences };
}

function decodePreferences(raw: unknown): ReplyPreferenceView[] | null {
  if (!Array.isArray(raw)) return null;
  const preferences: ReplyPreferenceView[] = [];
  for (const item of raw as Record<string, unknown>[]) {
    if (typeof item?.field !== 'string' || typeof item.value !== 'string'
      || !PREFERENCE_OUTCOMES.includes(item.outcome as ReplyPreferenceOutcome)) return null;
    preferences.push({ field: item.field, value: item.value, outcome: item.outcome as ReplyPreferenceOutcome });
  }
  return preferences;
}
