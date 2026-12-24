import { Injectable } from '@nestjs/common';
import type { MemoryOutcome } from '../model-router/personal-reply-context.types';
import type { ReplyContinuityReader } from './personal-reply-request.types';
import type { ReplyContinuity } from './reply-moment';
import { SupabaseServiceRoleApiService } from './supabase-service-role-api.service';

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const DIGEST = /^[0-9a-f]{64}$/u;
const OUTCOMES: readonly MemoryOutcome['outcome'][] = ['KEPT', 'CORRECTED', 'FORGOTTEN', 'NOT_FORGOTTEN', 'NOT_DONE'];

/**
 * ISR-01 Stage 5 (0293): the shared history with this person as counted facts, and what the app actually committed to
 * Memory in this conversation since ANDEEL's previous reply. One read by the server for the authenticated person. A value
 * that is not well formed is left out; a forgotten statement never comes back, so FORGOTTEN names nothing.
 */
@Injectable()
export class ReplyContinuityRepository implements ReplyContinuityReader {
  constructor(private readonly serviceApi: SupabaseServiceRoleApiService) {}

  async read(turn: { readonly userId: string; readonly sessionId: string; readonly timeZone?: string }): Promise<ReplyContinuity> {
    const answer = await this.serviceApi.rpc<Record<string, unknown>>('server_reply_continuity_v1', {
      p_user_id: turn.userId, p_session_id: turn.sessionId, p_time_zone: turn.timeZone ?? 'UTC',
    });
    const day = (value: unknown): string | undefined => (typeof value === 'string' && DAY.test(value) ? value : undefined);
    const lastTalkedOn = day(answer?.lastTalkedOn);
    const knownSince = day(answer?.knownSince);
    const conversations = answer?.conversations;
    const forgottenFrom = answer?.forgottenFrom;
    const heardUnsurely = Array.isArray(answer?.heardUnsurely) ? answer.heardUnsurely.filter((word): word is string => typeof word === 'string' && word !== '') : [];
    return {
      ...(heardUnsurely.length > 0 ? { heardUnsurely } : {}),
      ...(lastTalkedOn !== undefined ? { lastTalkedOn } : {}), ...(knownSince !== undefined ? { knownSince } : {}),
      ...(typeof conversations === 'number' && Number.isSafeInteger(conversations) && conversations > 0 ? { conversations } : {}),
      outcomes: (Array.isArray(answer?.outcomes) ? answer.outcomes as unknown[] : []).flatMap((row) => {
        const { outcome, what } = (row ?? {}) as Record<string, unknown>;
        if (!OUTCOMES.includes(outcome as MemoryOutcome['outcome'])) return [];
        return [{ outcome: outcome as MemoryOutcome['outcome'], ...(outcome !== 'FORGOTTEN' && typeof what === 'string' && what !== '' ? { what } : {}) }];
      }),
      // Not well formed is unknown, never "nothing was forgotten".
      forgottenFrom: Array.isArray(forgottenFrom) && forgottenFrom.every((digest) => typeof digest === 'string' && DIGEST.test(digest)) ? forgottenFrom as string[] : null,
    };
  }
}
