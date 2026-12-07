import { Injectable } from '@nestjs/common';
import { SupabaseDataApiService } from '../conversation/supabase-data-api.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * RECOVERY-01 Task 9 (migration 0233) — the transport to the capability availability read and the reply intents ledger.
 * The owner's reads and commands go with the CALLER's token (`auth.uid()` decides whose rows); only the writer, which runs
 * after the reply is committed, is the server's (service_role) with the verified user id the turn already carries.
 */
@Injectable()
export class ReplyIntentsRepository {
  constructor(
    private readonly dataApi: SupabaseDataApiService,
    private readonly serviceApi: SupabaseServiceRoleApiService,
  ) {}

  /** The gates now, and this conversation's topic names when `sessionId` is the caller's (v1.1). */
  availability(accessToken: string, sessionId: string | null): Promise<unknown> {
    return this.rpc(accessToken, 'read_my_qandeel_capability_availability_v1', { p_session_id: sessionId !== null && UUID.test(sessionId) ? sessionId : null });
  }

  /**
   * `expectedVersion`: the Interaction Preferences version the TURN read (0 for no record), kept with the proposals and
   * compared on the person's confirmation. `actionAttempted` (v1.2, FIX-5): the reply tried to prepare an action.
   */
  record(userId: string, sourceTurnId: string, action: { kind: string; params: Record<string, string | number> } | null,
    preferences: readonly { field: string; value: string; said: string }[], expectedVersion: number, actionAttempted: boolean): Promise<unknown> {
    if (!UUID.test(userId) || !UUID.test(sourceTurnId)) throw new Error('REPLY_INTENTS_INVALID_IDENTITY');
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) throw new Error('REPLY_INTENTS_INVALID_VERSION');
    return this.serviceApi.rpc<unknown>('server_record_reply_intents_v1', {
      p_user_id: userId, p_source_turn_id: sourceTurnId, p_action: action, p_preferences: preferences, p_expected_version: expectedVersion,
      p_action_attempted: actionAttempted,
    });
  }

  list(accessToken: string, sourceTurnIds: readonly string[]): Promise<unknown> {
    if (!sourceTurnIds.every((id) => UUID.test(id))) throw new Error('REPLY_INTENTS_INVALID_IDENTITY');
    return this.rpc(accessToken, 'list_my_reply_intents_v1', { p_source_turn_ids: sourceTurnIds });
  }

  open(accessToken: string, sourceTurnId: string): Promise<unknown> {
    return this.rpc(accessToken, 'open_my_reply_action_v1', { p_source_turn_id: sourceTurnId });
  }

  dismiss(accessToken: string, sourceTurnId: string): Promise<unknown> {
    return this.rpc(accessToken, 'dismiss_my_reply_action_v1', { p_source_turn_id: sourceTurnId });
  }

  /** v1.2 (FIX-1): the person confirms, or sets aside, the preferences a reply proposed. */
  confirmPreferences(accessToken: string, sourceTurnId: string): Promise<unknown> {
    return this.rpc(accessToken, 'confirm_my_reply_preferences_v1', { p_source_turn_id: sourceTurnId });
  }

  dismissPreferences(accessToken: string, sourceTurnId: string): Promise<unknown> {
    return this.rpc(accessToken, 'dismiss_my_reply_preferences_v1', { p_source_turn_id: sourceTurnId });
  }

  bindPreparedWorld(accessToken: string, sourceTurnId: string, commandId: string, name: string | null, purpose: string | null): Promise<unknown> {
    return this.rpc(accessToken, 'bind_my_prepared_world_suggestion_v1', {
      p_source_turn_id: sourceTurnId, p_command_id: commandId, p_name: name, p_purpose: purpose,
    });
  }

  listPreparedWorlds(accessToken: string): Promise<unknown> {
    return this.rpc(accessToken, 'list_my_prepared_world_suggestions_v1', {});
  }

  settlePreparedWorld(accessToken: string, sourceTurnId: string, outcome: 'USED' | 'DISMISSED'): Promise<unknown> {
    return this.rpc(accessToken, 'settle_my_prepared_world_suggestion_v1', { p_source_turn_id: sourceTurnId, p_outcome: outcome });
  }

  private rpc(accessToken: string, name: string, body: Record<string, unknown>): Promise<unknown> {
    return this.dataApi.request<unknown>(accessToken, `rpc/${name}`, { method: 'POST', body: JSON.stringify(body) });
  }
}
