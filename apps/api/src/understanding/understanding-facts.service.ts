import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { personCachePurge } from '../cognition/person-cache-purge';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { containsObviousSecret } from '../memory/memory-write-evaluator.service';
import { isUnderstandingToken, understandingFactRef } from './understanding-projection';

export interface UnderstandingFactsView { readonly facts: readonly { readonly ref: string; readonly text: string }[] }

const COMMAND_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
export const MAX_FACT_TEXT = 280;

interface FactRow { memory_id: string; type: string; content: string; importance: number; expires_at: string | null }

/**
 * Protection & Memory Control, part 6 (migration 0321): the facts ANDEEL keeps, and the person's own correction of one of them.
 *
 * What may be shown is decided in the database (nothing the person asked to forget). A correction is written as it was typed, by the same
 * execution a confirmed correction in the conversation has; nothing reads or judges the words, except that a password or a key is not kept.
 *   200  { corrected: true }            — these are the words it has now (also when the same command is sent again);
 *   409  UNDERSTANDING_FACT_CHANGED     — it is not among the person's facts any more as it was shown; nothing was done;
 *   400                                 — not a correction this route takes.
 */
@Injectable()
export class UnderstandingFactsService {
  constructor(private readonly serviceApi: SupabaseServiceRoleApiService) {}

  async list(userId: string): Promise<UnderstandingFactsView> {
    return { facts: (await this.kept(userId)).map((row) => ({ ref: understandingFactRef(userId, row.memory_id), text: row.content })) };
  }

  async correct(userId: string, ref: unknown, body: unknown): Promise<{ readonly corrected: true }> {
    const { commandId, text } = this.validate(body);
    if (!isUnderstandingToken(ref)) throw new NotFoundException('Understanding item not found.');
    if (containsObviousSecret(text)) throw new BadRequestException({ code: 'UNDERSTANDING_FACT_NOT_KEPT' });
    // None by this name: the same command may have been carried out already; the database tells.
    const fact = (await this.kept(userId)).find((row) => understandingFactRef(userId, row.memory_id) === ref);
    const ends = fact?.expires_at && new Date(fact.expires_at).getTime() > Date.now() ? fact.expires_at : null;
    const outcome = await this.call(() => this.serviceApi.rpc<unknown>('server_correct_memory_v1', {
      p_user_id: userId, p_command_id: commandId, p_memory_id: fact?.memory_id ?? null, p_new_memory_id: randomUUID(),
      p_type: !fact || fact.type === 'DERIVED_INSIGHT' ? 'PERSONAL_FACT' : fact.type, p_content: text, p_confidence: 0.98, p_importance: fact?.importance ?? 0.6, p_expires_at: ends,
    }));
    if (outcome === 'CHANGED') throw new ConflictException({ code: 'UNDERSTANDING_FACT_CHANGED' });
    if (outcome !== 'CORRECTED' && outcome !== 'UNCHANGED') throw new ServiceUnavailableException('Understanding is unavailable.');
    if (outcome === 'CORRECTED') personCachePurge.purgePerson(userId);
    return { corrected: true };
  }

  private async kept(userId: string): Promise<FactRow[]> {
    const rows = await this.call(() => this.serviceApi.rpc<FactRow[]>('server_owner_facts_v1', { p_user_id: userId }));
    if (!Array.isArray(rows) || !rows.every((row) => typeof row?.memory_id === 'string' && typeof row.content === 'string' && typeof row.type === 'string')) {
      throw new ServiceUnavailableException('Understanding is unavailable.');
    }
    return rows;
  }

  private async call<T>(work: () => Promise<T>): Promise<T> {
    try { return await work(); } catch { throw new ServiceUnavailableException('Understanding is unavailable.'); }
  }

  private validate(body: unknown): { commandId: string; text: string } {
    const value = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : {};
    const text = typeof value.text === 'string' ? value.text.replace(/\s+/gu, ' ').trim() : '';
    if (Object.keys(value).sort().join() !== 'commandId,text' || typeof value.commandId !== 'string' || !COMMAND_ID.test(value.commandId)
      || text === '' || [...text].length > MAX_FACT_TEXT || /\p{Cc}/u.test(text)) throw new BadRequestException('commandId and the corrected text are required.');
    return { commandId: value.commandId.toLowerCase(), text };
  }
}
