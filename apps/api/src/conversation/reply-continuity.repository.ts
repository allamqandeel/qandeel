import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { personCachePurge } from '../cognition/person-cache-purge';
import type { MemoryOutcome, RequestedChange, SpokenFirst } from '../model-router/personal-reply-context.types';
import type { ReplyContinuityReader } from './personal-reply-request.types';
import type { ReplyContinuity } from './reply-moment';
import { SupabaseServiceRoleApiService } from './supabase-service-role-api.service';

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u;
/** People whose zone this process has already recorded; the record itself is the database's. */
const MAX_ZONES_HELD = 10_000;
const DIGEST = /^[0-9a-f]{64}$/u;
const OUTCOMES: readonly MemoryOutcome['outcome'][] = ['KEPT', 'CORRECTED', 'FORGOTTEN', 'NOT_FORGOTTEN', 'NOT_DONE'];

const CHANGES: readonly RequestedChange['kind'][] = ['SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'SEPARATE', 'CALL_IT'];
const STATES: readonly RequestedChange['state'][] = ['DONE', 'ALREADY', 'WAITING', 'NOT_DONE'];
const words = (value: unknown): string[] => (Array.isArray(value) ? value.filter((word): word is string => typeof word === 'string' && word !== '') : []);

/**
 * ISR-01 Stage 5 (0293): the shared history with this person as counted facts, and what the app actually committed to
 * Memory in this conversation since ANDEEL's previous reply. One read by the server for the authenticated person. A value
 * that is not well formed is left out; a forgotten statement never comes back, so FORGOTTEN names nothing.
 */
@Injectable()
export class ReplyContinuityRepository implements ReplyContinuityReader, OnModuleDestroy {
  private readonly zones = new Map<string, string>();
  /** After a withdrawal or a deletion the record may be gone, and must be made again with their next message. */
  private readonly unregisterPurge = personCachePurge.register((userId) => { this.zones.delete(userId); });

  constructor(private readonly serviceApi: SupabaseServiceRoleApiService) {}

  onModuleDestroy(): void {
    this.unregisterPurge();
  }

  /** ISR-01 (0308): the clock the person lives by, with their message. Beside the reply, which never waits for it. */
  private noteTimeZone(userId: string, timeZone: string | undefined): void {
    if (timeZone === undefined || this.zones.get(userId) === timeZone) return;
    if (this.zones.size >= MAX_ZONES_HELD) this.zones.clear();
    this.zones.set(userId, timeZone);
    void Promise.resolve(this.serviceApi.rpc('server_note_time_zone_v1', { p_user_id: userId, p_time_zone: timeZone })).catch(() => { this.zones.delete(userId); });
  }

  async read(turn: { readonly userId: string; readonly sessionId: string; readonly timeZone?: string }): Promise<ReplyContinuity> {
    this.noteTimeZone(turn.userId, turn.timeZone);
    const answer = await this.serviceApi.rpc<Record<string, unknown>>('server_reply_continuity_v1', {
      p_user_id: turn.userId, p_session_id: turn.sessionId, p_time_zone: turn.timeZone ?? 'UTC',
    });
    const day = (value: unknown): string | undefined => (typeof value === 'string' && DAY.test(value) ? value : undefined);
    const lastTalkedOn = day(answer?.lastTalkedOn);
    const knownSince = day(answer?.knownSince);
    const conversations = answer?.conversations;
    const forgottenFrom = answer?.forgottenFrom;
    const heardUnsurely = words(answer?.heardUnsurely);
    const notWorkedThrough = words(answer?.notWorkedThrough);
    const changes = (Array.isArray(answer?.changes) ? answer.changes as unknown[] : []).flatMap((row): RequestedChange[] => {
      const { kind, state, topics, asked } = (row ?? {}) as Record<string, unknown>;
      if (!CHANGES.includes(kind as RequestedChange['kind']) || !STATES.includes(state as RequestedChange['state'])) return [];
      const named = words(topics);
      return [{ kind: kind as RequestedChange['kind'], state: state as RequestedChange['state'], ...(named.length > 0 ? { topics: named } : {}), ...(typeof asked === 'string' && asked !== '' ? { asked } : {}) }];
    });
    const opened = (Array.isArray(answer?.opened) ? answer.opened as unknown[] : []).flatMap((row): SpokenFirst[] => {
      const { at, words: said } = (row ?? {}) as Record<string, unknown>;
      return typeof at === 'string' && MOMENT.test(at) ? [{ at, ...(typeof said === 'string' && said !== '' ? { words: said } : {}) }] : [];
    });
    return {
      ...(opened.length > 0 ? { opened } : {}),
      ...(heardUnsurely.length > 0 ? { heardUnsurely } : {}), ...(changes.length > 0 ? { changes } : {}), ...(notWorkedThrough.length > 0 ? { notWorkedThrough } : {}),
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
