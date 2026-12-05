import type {
  AiProviderCallBeginRecord,
  AiProviderCallLedger,
  AiProviderCallSettleRecord,
} from './ai-provider-call-accounting';

/** The one RPC capability the ledger needs: the explicit service-role channel, never a caller token. */
export interface AiLedgerRpc {
  rpc<T>(name: string, body: Record<string, unknown>): Promise<T>;
}

/**
 * AI-COST-01 (migration 0135): the provider-call ledger through the server channel.
 *
 * It sends server-known identities and normalized numbers only, and reads a typed outcome. Anything but the outcomes
 * the commands define is an integrity failure - for `begin` that means no provider call starts.
 */
export class SupabaseAiProviderCallLedger implements AiProviderCallLedger {
  constructor(private readonly serviceApi: AiLedgerRpc) {}

  async begin(record: AiProviderCallBeginRecord): Promise<void> {
    // S8A-04 CP2 (0175): Shared World work begins through the command that verifies the payer wrote the causing message.
    const rows = record.sourceWorldId !== undefined && record.sourceSharedMaterialId !== undefined
      ? await this.serviceApi.rpc<Array<{ begin_outcome: string }>>('begin_ai_provider_call_v2', {
        p_call_id: record.callId,
        p_user_id: record.userId,
        p_source_world_id: record.sourceWorldId,
        p_source_shared_material_id: record.sourceSharedMaterialId,
        p_provider: record.provider,
        p_requested_model: record.requestedModel,
        p_operation: record.operation,
        p_feature_family: record.featureFamily,
        p_processing_path: record.processingPath,
      })
      : await this.serviceApi.rpc<Array<{ begin_outcome: string }>>('begin_ai_provider_call_v1', {
        p_call_id: record.callId,
        p_user_id: record.userId,
        p_session_id: record.sessionId,
        p_source_turn_id: record.sourceTurnId,
        p_provider: record.provider,
        p_requested_model: record.requestedModel,
        p_operation: record.operation,
        p_feature_family: record.featureFamily,
        p_processing_path: record.processingPath,
      });
    const outcome = rows?.[0]?.begin_outcome;
    if (outcome !== 'BEGUN' && outcome !== 'ALREADY_BEGUN') throw new Error('AI_PROVIDER_CALL_BEGIN_INTEGRITY');
  }

  async settle(record: AiProviderCallSettleRecord): Promise<void> {
    const body = {
      p_call_id: record.callId,
      p_user_id: record.userId,
      p_outcome: record.outcome,
      p_usage_completeness: record.usage.completeness,
      p_usage: record.usage.completeness === 'ABSENT' ? {} : { ...record.usage.quantities },
    };
    // CTKL-01 (F-5, 0217): every attempt settles through v3 - the operation's own partition (an embedding's COMPLETE usage is
    // INPUT_TOKEN only, which v1's provider partition never knew), the provider's own report, and how the attempt ended (none
    // for a cancellation before the provider).
    const rows = await this.serviceApi.rpc<Array<{ settle_outcome: string }>>('settle_ai_provider_call_v3', {
      ...body,
      p_usage_source: 'PROVIDER_REPORTED',
      p_termination: record.end?.termination ?? null,
      p_output_received: record.end ? record.end.outputReceived : null,
    });
    const outcome = rows?.[0]?.settle_outcome;
    if (outcome !== 'SETTLED' && outcome !== 'ALREADY_SETTLED') throw new Error('AI_PROVIDER_CALL_SETTLE_INTEGRITY');
  }
}
