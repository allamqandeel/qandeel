import { BadRequestException, ConflictException, HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { CognitionGateService } from '../cognition/cognition-gate.service';
import { personCachePurge } from '../cognition/person-cache-purge';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { knowledgeCorrectionsEnabled } from './knowledge-corrections.flag';
import { answerOf, personAct, threadsOf, type ActAnswerRow, type CorrectionAnswer, type CorrectionMove, type CorrectionSubject, type PersonCorrection } from './person-act';

export { answerOf, personAct, threadsOf };
export type { CorrectionAnswer, CorrectionMove, CorrectionSubject, PersonCorrection } from './person-act';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** The act writer's bound (0281). */
const MAX_SUBJECTS = 256;
/** A topic name as the ledger keeps it (0242 NAME; the interpretation's name bound). */
export const MAX_CORRECTION_NAME_CHARS = 60;

const invalid = () => new BadRequestException({ outcome: 'INVALID_REQUEST' });
const notFound = () => new NotFoundException({ outcome: 'NOT_FOUND' });
const unavailable = () => new ServiceUnavailableException({ outcome: 'UNAVAILABLE' });

export interface CorrectionNote {
  readonly id: string;
  readonly kind: 'MERGE' | 'SPLIT' | 'RETIREMENT' | 'REINSTATEMENT';
  readonly threadId: string;
  readonly threadName: string | null;
  readonly relatedThreadId: string | null;
  readonly relatedThreadName: string | null;
  readonly createdAt: string;
  readonly seen: boolean;
}

interface HeadRow { thread_id: string; head_revision_id: string | null; status: string }

/**
 * Stage 3 contract §7 amendment 4 (World correction controls): one selectable part of a topic - one of the person's own
 * units attributed to it now - as its id and its existing displayed text (excerpted; `clipped` says so). 0282 section 13.
 */
export interface TopicPart {
  readonly cuId: string;
  readonly text: string;
  readonly clipped: boolean;
}

/**
 * ISR-01 Stage 3 (contract §2.5, WP3.2) - the person's own corrections of their topics: merge, split, not-a-topic,
 * reinstate, move / detach units, and the quiet notes of what ANDEEL changed on its own. Each act is ONE call of the act
 * writer (0281) with author PERSON; the rename stays the alias route (unchanged).
 *
 * DEFAULT-DENY: the person is the authenticated caller, never the request; a topic that is not the caller's (or unknown)
 * is 404 before anything is written, and a unit that is not theirs is the same 404. IDEMPOTENT: the client's commandId is
 * the act id; a repeat answers as recorded. OFF (the server flag): every route is 404. Nothing about a topic is logged.
 */
@Injectable()
export class KnowledgeCorrectionsService {
  private readonly logger = new Logger('KnowledgeCorrections');

  /** The environment the flag is read from on every request (a test replaces it). */
  environment: NodeJS.ProcessEnv = process.env;

  constructor(private readonly serverApi: SupabaseServiceRoleApiService, private readonly gate: CognitionGateService) {}

  /** Whether the actions exist at all (the flag) - the routes are 404 otherwise. */
  private requireOn(): void {
    if (!knowledgeCorrectionsEnabled(this.environment)) throw notFound();
  }

  async correct(userId: string, threadIdParam: string | null, request: (body: Record<string, unknown>) => PersonCorrection, body: unknown): Promise<CorrectionAnswer> {
    this.requireOn();
    if (threadIdParam !== null && !UUID.test(threadIdParam)) throw notFound();
    const { commandId, rest } = commandOf(body);
    const correction = request(rest);
    // A LEGACY person (every hosted person today, D-S3-5): nothing read or written.
    if ((await this.gate.mode(userId, 'STEWARDSHIP')) === 'LEGACY') throw new ConflictException({ outcome: 'NOT_ACTIVE' });
    const threads = threadsOf(correction);
    let row: ActAnswerRow | undefined;
    try {
      const heads = threads.length === 0 ? [] : await this.serverApi.rpc<HeadRow[]>('server_read_understanding_heads_v1', { p_user_id: userId, p_thread_ids: threads });
      const basis: Record<string, string | null> = {};
      for (const head of Array.isArray(heads) ? heads : []) basis[head.thread_id] = head.head_revision_id ?? null;
      // Default-deny: a topic that is not the caller's is never named to the writer.
      if (threads.some((thread) => !(thread in basis))) throw notFound();
      const rows = await this.serverApi.rpc<ActAnswerRow[]>('server_record_understanding_act_v1', {
        p_user_id: userId, p_act: personAct(commandId, correction, basis, 'PERSON_CORRECTION'),
      });
      row = Array.isArray(rows) ? rows[0] : undefined;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.warn('person correction unavailable: nothing recorded');
      throw unavailable();
    } finally {
      personCachePurge.purgePerson(userId);
    }
    const answer = answerOf(row);
    if (answer === 'NOT_FOUND') throw notFound();
    if (answer === 'CONFLICT') throw invalid();
    if (answer === null) throw unavailable();
    if (answer.outcome !== 'APPLIED') throw new ConflictException(answer);
    return answer;
  }

  /** The quiet notes: what ANDEEL (or support) changed on its own, newest first, with the topics' present names. */
  async notes(userId: string): Promise<{ active: boolean; notes: CorrectionNote[] }> {
    this.requireOn();
    if ((await this.gate.mode(userId, 'STEWARDSHIP')) === 'LEGACY') return { active: false, notes: [] };
    try {
      const rows = await this.serverApi.rpc<{ note_id: string; note_kind: CorrectionNote['kind']; thread_id: string; related_thread_id: string | null;
        created_at: string; seen_at: string | null }[]>('server_read_understanding_notes_v1', { p_user_id: userId, p_limit: 50 });
      const list = Array.isArray(rows) ? rows : [];
      const ids = [...new Set(list.flatMap((row) => [row.thread_id, ...(row.related_thread_id ? [row.related_thread_id] : [])]))];
      const names = new Map<string, string | null>();
      if (ids.length > 0) {
        const current = await this.serverApi.rpc<{ thread_id: string; name_text: string | null }[]>('server_read_understanding_current_v1', { p_user_id: userId, p_thread_ids: ids });
        for (const topic of Array.isArray(current) ? current : []) names.set(topic.thread_id, topic.name_text ?? null);
      }
      return {
        active: true,
        notes: list.map((row) => ({
          id: row.note_id, kind: row.note_kind, threadId: row.thread_id, threadName: names.get(row.thread_id) ?? null,
          relatedThreadId: row.related_thread_id, relatedThreadName: row.related_thread_id ? names.get(row.related_thread_id) ?? null : null,
          createdAt: row.created_at, seen: row.seen_at !== null,
        })),
      };
    } catch {
      this.logger.warn('understanding notes unavailable');
      throw unavailable();
    }
  }

  /**
   * Amendment 4: the parts of one of the person's topics they may split off or move (0282's server_read_topic_parts_v1).
   * Default-deny in the database: a topic that is not the caller's, unknown, barred, merged or retired has no parts (one
   * answer, no existence oracle). OFF: 404. LEGACY: 409 NOT_ACTIVE, nothing read. Nothing about a part is logged.
   */
  async parts(userId: string, threadId: string): Promise<{ parts: TopicPart[] }> {
    this.requireOn();
    if (!UUID.test(threadId)) throw notFound();
    if ((await this.gate.mode(userId, 'STEWARDSHIP')) === 'LEGACY') throw new ConflictException({ outcome: 'NOT_ACTIVE' });
    let rows: unknown;
    try {
      rows = await this.serverApi.rpc<unknown>('server_read_topic_parts_v1', { p_user_id: userId, p_thread_id: threadId });
    } catch {
      this.logger.warn('topic parts unavailable');
      throw unavailable();
    }
    const list = Array.isArray(rows) ? rows as { cu_id?: unknown; part_text?: unknown; clipped?: unknown }[] : [];
    return {
      parts: list.filter((row) => typeof row?.cu_id === 'string' && UUID.test(row.cu_id) && typeof row.part_text === 'string' && typeof row.clipped === 'boolean')
        .map((row) => ({ cuId: row.cu_id as string, text: row.part_text as string, clipped: row.clipped as boolean })),
    };
  }

  async seeNote(userId: string, noteId: string): Promise<{ outcome: 'SEEN' | 'ALREADY_SEEN' }> {
    this.requireOn();
    if (!UUID.test(noteId)) throw notFound();
    let outcome: string | undefined;
    try {
      const rows = await this.serverApi.rpc<{ outcome: string }[]>('server_acknowledge_understanding_note_v1', { p_user_id: userId, p_note_id: noteId });
      outcome = Array.isArray(rows) ? rows[0]?.outcome : undefined;
    } catch {
      throw unavailable();
    }
    if (outcome === 'SEEN' || outcome === 'ALREADY_SEEN') return { outcome };
    if (outcome === 'NOT_FOUND') throw notFound();
    if (outcome === 'NOT_ACTIVE') throw new ConflictException({ outcome: 'NOT_ACTIVE' });
    throw unavailable();
  }
}

// ------------------------------------------------------------------------------------------------ request bodies (pure)

function commandOf(body: unknown): { commandId: string; rest: Record<string, unknown> } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
  const { commandId, ...rest } = body as Record<string, unknown>;
  if (typeof commandId !== 'string' || !UUID.test(commandId)) throw invalid();
  return { commandId, rest };
}

function onlyKeys(body: Record<string, unknown>, allowed: readonly string[]): void {
  if (Object.keys(body).some((key) => !allowed.includes(key))) throw invalid();
}

function uuidOf(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw invalid();
  return value;
}

function subjectOf(value: unknown): CorrectionSubject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  const entry = value as Record<string, unknown>;
  const keys = Object.keys(entry);
  if (keys.length === 1 && keys[0] === 'cuId') return { cuId: uuidOf(entry.cuId) };
  if (keys.length === 1 && keys[0] === 'focusId') return { focusId: uuidOf(entry.focusId) };
  throw invalid();
}

function subjectsOf(value: unknown): CorrectionSubject[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SUBJECTS) throw invalid();
  return value.map(subjectOf);
}

function nameOf(value: unknown): string {
  if (typeof value !== 'string') throw invalid();
  const name = value.replace(/\s+/gu, ' ').trim();
  if (name.length === 0 || [...name].length > MAX_CORRECTION_NAME_CHARS) throw invalid();
  return name;
}

/** Amendment 4: a split's name is optional - absent, null or blank, and the new topic is established unnamed. */
function optionalNameOf(value: unknown): string | null {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return null;
  return nameOf(value);
}

/** The five bodies, each exactly its fields (anything else is 400 before the database). */
export const CORRECTION_REQUESTS = {
  merge: (threadId: string) => (body: Record<string, unknown>): PersonCorrection => {
    onlyKeys(body, ['intoThreadId']);
    const intoThreadId = uuidOf(body.intoThreadId);
    if (intoThreadId === threadId) throw invalid();
    return { kind: 'MERGE', threadId, intoThreadId };
  },
  split: (threadId: string) => (body: Record<string, unknown>): PersonCorrection => {
    onlyKeys(body, ['subjects', 'name']);
    return { kind: 'SPLIT', fromThreadId: threadId, subjects: subjectsOf(body.subjects), name: optionalNameOf(body.name) };
  },
  notATopic: (threadId: string) => (body: Record<string, unknown>): PersonCorrection => {
    onlyKeys(body, ['moves']);
    const raw = body.moves === undefined ? [] : body.moves;
    if (!Array.isArray(raw) || raw.length > MAX_SUBJECTS) throw invalid();
    const moves = raw.map((entry): CorrectionMove => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw invalid();
      const { toThreadId, ...subject } = entry as Record<string, unknown>;
      if (toThreadId === threadId) throw invalid();
      return { subject: subjectOf(subject), toThreadId: toThreadId === null ? null : uuidOf(toThreadId) };
    });
    return { kind: 'RETIRE', threadId, moves };
  },
  reinstate: (threadId: string) => (body: Record<string, unknown>): PersonCorrection => {
    onlyKeys(body, []);
    return { kind: 'REINSTATE', threadId };
  },
  /** `toThreadId: null` - the units belong to no topic: DETACH (0272's detached re-attribution of each unit). */
  move: (body: Record<string, unknown>): PersonCorrection => {
    onlyKeys(body, ['subjects', 'toThreadId']);
    if (!('toThreadId' in body)) throw invalid();
    const subjects = subjectsOf(body.subjects);
    return body.toThreadId === null ? { kind: 'DETACH', subjects } : { kind: 'MOVE', subjects, toThreadId: uuidOf(body.toThreadId) };
  },
} as const;
