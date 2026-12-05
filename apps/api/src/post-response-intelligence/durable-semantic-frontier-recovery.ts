import { Injectable } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import type { FrontierRecoveryOutcome, FrontierRecoveryPort, FrontierRecoverySubject } from './post-response-intelligence.types';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221, QAN-BL-INTEL-13; AEA-DESIGN-v1 Addendum B-2): the post-response consumer's safety
// net for Durable Semantic Recovery. When a NOT_ESTABLISHED frontier wait reaches its ceiling, the consumer asks this port
// (POST_RESPONSE_FRONTIER_RECOVERY). It calls the SAME database command the request's own failure handler calls
// (server_enqueue_text_exchange_recovery_v1), so a crash after the turn's outbox row committed but before establishment ran
// is still recovered by the existing call analysis worker - no second engine, no second establishment path.
//
// It names no work lease (it holds none): while any live work lease of the session exists, the database answers
// IN_PROGRESS and nothing is queued (a request may still establish the exchange itself); the consumer keeps waiting and
// asks again at its next ceiling crossing. The reply turn is derived by the database (the consumer knows only the turn).
//
//   ENQUEUED / ALREADY_QUEUED  -> RECOVERY_SCHEDULED  (the durable order owns it; readiness now reads PENDING)
//   ALREADY_ESTABLISHED        -> NOTHING_TO_RECOVER
//   IN_PROGRESS, a refusal (not a written exchange, a live call), a transport failure -> UNAVAILABLE (the wait continues)
//
// Identifiers in, a closed outcome out. Nothing here logs, and no content is read.
@Injectable()
export class DurableSemanticFrontierRecovery implements FrontierRecoveryPort {
  constructor(private readonly serviceApi: SupabaseServiceRoleApiService) {}

  async recover(subject: FrontierRecoverySubject): Promise<FrontierRecoveryOutcome> {
    let outcome: unknown;
    try {
      outcome = await this.serviceApi.rpc<unknown>('server_enqueue_text_exchange_recovery_v1', {
        p_user_id: subject.userId,
        p_session_id: subject.sessionId,
        p_user_turn_id: subject.turnId,
        p_assistant_turn_id: null,
        p_own_work_lease_id: null,
      });
    } catch {
      return 'UNAVAILABLE';
    }
    if (outcome === 'ENQUEUED' || outcome === 'ALREADY_QUEUED') return 'RECOVERY_SCHEDULED';
    if (outcome === 'ALREADY_ESTABLISHED') return 'NOTHING_TO_RECOVER';
    return 'UNAVAILABLE';
  }
}
