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

  availability(accessToken: string): Promise<unknown> {
    return this.rpc(accessToken, 'read_my_qandeel_capability_availability_v1', {});
  }

  record(userId: string, sourceTurnId: string, action: { kind: string; params: Record<string, string | number> } | null,
    preferences: readonly { field: string; value: string }[]): Promise<unknown> {
    if (!UUID.test(userId) || !UUID.test(sourceTurnId)) throw new Error('REPLY_INTENTS_INVALID_IDENTITY');
    return this.serviceApi.rpc<unknown>('server_record_reply_intents_v1', {
      p_user_id: userId, p_source_turn_id: sourceTurnId, p_action: action, p_preferences: preferences,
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

  private rpc(accessToken: string, name: string, body: Record<string, unknown>): Promise<unknown> {
    return this.dataApi.request<unknown>(accessToken, `rpc/${name}`, { method: 'POST', body: JSON.stringify(body) });
  }
}
