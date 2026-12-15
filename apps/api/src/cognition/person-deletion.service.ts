import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { personCachePurge } from './person-cache-purge';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** The three things a person deletes here, and the database kind each one is (0247). A Memory is deleted by FORGET (0244). */
export const PERSON_DELETION_TARGETS = { topics: 'THREAD', readings: 'READING', conversations: 'SESSION' } as const;
export type PersonDeletionTarget = keyof typeof PERSON_DELETION_TARGETS;
export type PersonDeletionOutcome = 'DELETED' | 'ALREADY_DELETED';

const invalid = () => new BadRequestException({ outcome: 'INVALID_REQUEST' });
const notFound = () => new NotFoundException({ outcome: 'NOT_FOUND' });
const unavailable = () => new ServiceUnavailableException({ outcome: 'UNAVAILABLE' });

/**
 * INTEL-SEMANTIC-REVIEW-01 (WP1.0, migration 0247) — the person's own deletion of a topic, a Reading or a conversation
 * (contract §4.4-§4.6; the PO's DEC-05, DEC-06, DEC-11). ONE database command, in ONE transaction under the person's lock:
 * the suppression mark, the epoch (in-flight analysis is discarded at its commit), the governed erasure opened and its
 * lineage closure computed - so every read is barred from the moment this answers. The physical erasure follows by the
 * CognitiveErasureWorker; nothing here waits for it.
 *
 * DEFAULT-DENY: the person is the authenticated caller, never the request; another person's id and an unknown id are the
 * same 404. IDEMPOTENT: the client's commandId; a repeat answers DELETED, another command for a deleted item
 * ALREADY_DELETED. Nothing about the item is logged (ids only in the database's content-free records).
 */
@Injectable()
export class PersonDeletionService {
  private readonly logger = new Logger('PersonDeletion');

  constructor(private readonly serverApi: SupabaseServiceRoleApiService) {}

  async delete(userId: string, target: PersonDeletionTarget, subjectId: string, body: unknown): Promise<{ outcome: PersonDeletionOutcome }> {
    const commandId = parseCommand(body);
    if (!UUID.test(subjectId)) throw notFound();
    let outcome: unknown;
    try {
      const rows = await this.serverApi.rpc<{ outcome: string }[]>('server_delete_my_cognitive_subject_v1', {
        p_user_id: userId, p_command_id: commandId, p_subject_kind: PERSON_DELETION_TARGETS[target], p_subject_id: subjectId,
      });
      outcome = Array.isArray(rows) ? rows[0]?.outcome : undefined;
    } catch {
      // A contended person lock (2 s, 55P03) or an outage: nothing was recorded; the client retries with the same command.
      this.logger.warn('person deletion unavailable: nothing recorded');
      throw unavailable();
    } finally {
      // ISR-01 A1-P4 (§4.6 step 6): this process's caches of the person are purged at once, also when the answer is lost.
      personCachePurge.purgePerson(userId);
    }
    if (outcome === 'DELETED' || outcome === 'ALREADY_DELETED') return { outcome };
    if (outcome === 'NOT_FOUND') throw notFound();
    if (outcome === 'COMMAND_CONFLICT') throw invalid();
    throw unavailable();
  }
}

function parseCommand(body: unknown): string {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
  const value = body as Record<string, unknown>;
  if (Object.keys(value).some((key) => key !== 'commandId')) throw invalid();
  if (typeof value.commandId !== 'string' || !UUID.test(value.commandId)) throw invalid();
  return value.commandId;
}
