// ISR-01 ARC 1 Stage 3 (WP3.1) - the one port to the database of joining and separating a person's topics.
//
// Every function here is ONE service-role RPC; the database decides everything that matters in its own transaction: what
// world a person's stewardship may read (the STEWARDSHIP mode, consent, the bar, suppression), and whether an act is
// applied (mode, consent, precedence, a stale basis, every 0242 / §2.2 refusal). This file only shapes requests and reads
// answers defensively: an answer it cannot read is "nothing" - no world, NOT applied - never a guess. Nothing here logs.
//
// `server_read_stewardship_world_v1` is 0281's (section 5), built from docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_STEWARDSHIP_DB_READS_v1.md read 1 and verified by
// database/verify-migration-0281.mjs (W1).

import { FOCUS_TOPIC_RELATIONS } from '../../conversational-focus/conversational-focus.types';
import { EVIDENCE_OWNERS, type EvidenceOwner } from '../interpretation.types';
import type { StewardshipActJson } from './stewardship-act-binding';
import {
  STEWARDSHIP_ACT_KINDS,
  type RevisionAuthor,
  type StewardshipActKind,
  type StewardshipActRecord,
  type StewardshipRelation,
  type StewardshipTopic,
  type StewardshipUnit,
  type StewardshipUnitEvidence,
  type StewardshipWorld,
} from './stewardship.types';

export interface StewardshipRpc {
  rpc<T>(name: string, body: Record<string, unknown>): Promise<T>;
}

/** The answer of the act writer: its outcome and, when it refused, its content-free reason. */
export interface ActWriteAnswer {
  readonly outcome: string;
  readonly reasonCode: string | null;
}

/** The world is read at the end of an episode of the conversation. Content-free. */
export interface StewardshipTrigger {
  readonly userId: string;
  readonly sessionId: string;
  readonly episodeId: string;
}

const CODE = /^[A-Z][A-Z0-9_]{2,63}$/u;
const AUTHORS: readonly RevisionAuthor[] = ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'PERSON', 'OPERATOR'];
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.length > 0 ? value : null);
const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && id.length > 0) : []);
const instantOf = (value: unknown): string | null => { const at = text(value); return at !== null && Number.isFinite(Date.parse(at)) ? at : null; };
const member = <T extends string>(vocabulary: readonly T[], value: unknown): value is T => typeof value === 'string' && (vocabulary as readonly string[]).includes(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export class StewardshipRepository {
  constructor(private readonly serviceApi: StewardshipRpc) {}

  /** The world of one run, as the database released it; null when it released nothing (mode, consent) or is unreadable. */
  async readWorld(trigger: StewardshipTrigger): Promise<StewardshipWorld | null> {
    const world = await this.serviceApi.rpc<unknown>('server_read_stewardship_world_v1', {
      p_user_id: trigger.userId, p_session_id: trigger.sessionId, p_episode_id: trigger.episodeId,
    });
    return readStewardshipWorld(world);
  }

  async recordAct(userId: string, act: StewardshipActJson): Promise<ActWriteAnswer> {
    const rows = await this.serviceApi.rpc<unknown>('server_record_understanding_act_v1', { p_user_id: userId, p_act: act });
    const row = Array.isArray(rows) ? rows[0] : rows;
    const outcome = isRecord(row) ? text(row.outcome) : null;
    const reason = isRecord(row) ? text(row.reason_code) : null;
    return { outcome: outcome !== null && CODE.test(outcome) ? outcome : 'UNREADABLE', reasonCode: reason !== null && CODE.test(reason) ? reason : null };
  }
}

const SHA256 = /^[0-9a-f]{64}$/u;
type TopicVectorState = 'CURRENT' | 'STALE' | 'MISSING';
const VECTOR_STATES: readonly TopicVectorState[] = ['CURRENT', 'STALE', 'MISSING'];

/** One row of 0284's read. Ids, a digest and a vector: no text. */
export interface TopicVectorRow {
  readonly threadId: string;
  /** The digest of the topic's current text (format 1); null: it has no text. */
  readonly contentSha256: string | null;
  readonly state: TopicVectorState;
  /** Only when CURRENT. */
  readonly embedding: readonly number[] | null;
  /** A vector of that digest already exists for the person (the writer reuses it: no provider call). */
  readonly vectorKnown: boolean;
}

/**
 * Defensive reader of 0284's rows: a row that is not well formed is dropped (its topic simply has no vector); a vector is
 * kept only on a CURRENT row, of exactly the configured length, finite. An answer that is no list is null (unreadable).
 */
export function readTopicVectorRows(value: unknown, dimensions: number): TopicVectorRow[] | null {
  if (!Array.isArray(value)) return null;
  return value.flatMap((row): TopicVectorRow[] => {
    if (!isRecord(row)) return [];
    const threadId = text(row.thread_id);
    const rawSha = row.content_sha256;
    const sha = rawSha === null || rawSha === undefined ? null : text(rawSha);
    if (threadId === null || (rawSha !== null && rawSha !== undefined && (sha === null || !SHA256.test(sha))) || !member(VECTOR_STATES, row.vector_state)) return [];
    const vector = Array.isArray(row.embedding) && row.embedding.length === dimensions && row.embedding.every((x) => typeof x === 'number' && Number.isFinite(x))
      ? (row.embedding as number[]) : null;
    return [{ threadId, contentSha256: sha, state: row.vector_state, embedding: row.vector_state === 'CURRENT' ? vector : null, vectorKnown: row.vector_known === true }];
  });
}

/** Defensive reader of read 1's jsonb. Anything malformed is dropped (a unit, a topic); a malformed envelope is null. */
export function readStewardshipWorld(value: unknown): StewardshipWorld | null {
  if (!isRecord(value) || !isRecord(value.episode)) return null;
  const now = instantOf(value.now);
  const episodeId = text(value.episode.episodeId);
  const sessionId = text(value.episode.sessionId);
  if (now === null || episodeId === null || sessionId === null) return null;
  const actsThisEpisode = Number(value.actsThisEpisode ?? 0);
  return {
    now,
    episode: { episodeId, sessionId, endedAt: instantOf(value.episode.endedAt) },
    topics: list(value.topics).flatMap((topic) => { const read = topicOf(topic); return read === null ? [] : [read]; }),
    relations: list(value.relations).flatMap((relation): StewardshipRelation[] => {
      if (!isRecord(relation)) return [];
      const threadId = text(relation.threadId);
      const relatedThreadId = text(relation.relatedThreadId);
      if (threadId === null || relatedThreadId === null || !member(FOCUS_TOPIC_RELATIONS, relation.relation) || !member(AUTHORS, relation.author)) return [];
      return [{ threadId, relatedThreadId, relation: relation.relation, author: relation.author }];
    }),
    acts: list(value.acts).flatMap((act): StewardshipActRecord[] => {
      if (!isRecord(act)) return [];
      const actId = text(act.actId);
      const committedAt = instantOf(act.committedAt);
      if (actId === null || committedAt === null || !member(AUTHORS, act.author) || !member(STEWARDSHIP_ACT_KINDS, act.kind)) return [];
      return [{ actId, author: act.author, kind: act.kind as StewardshipActKind, committedAt, threadIds: ids(act.threadIds), cuIds: ids(act.cuIds) }];
    }),
    actsThisEpisode: Number.isSafeInteger(actsThisEpisode) && actsThisEpisode >= 0 ? actsThisEpisode : 0,
  };
}

function topicOf(value: unknown): StewardshipTopic | null {
  if (!isRecord(value)) return null;
  const threadId = text(value.threadId);
  const establishedAt = instantOf(value.establishedAt);
  if (threadId === null || establishedAt === null) return null;
  // A revision instant that is present but unreadable makes the topic unknowable, never "never revised".
  if (value.revisedAt !== null && value.revisedAt !== undefined && instantOf(value.revisedAt) === null) return null;
  const embedding = Array.isArray(value.embedding) && value.embedding.length > 0 && value.embedding.every((x) => typeof x === 'number' && Number.isFinite(x))
    ? (value.embedding as number[]) : null;
  const personEvidenceItems = Number(value.personEvidenceItems ?? 0);
  return {
    threadId,
    name: text(value.name),
    gist: text(value.gist),
    // Amendment 4: only the database's explicit `true` (an unreadable flag is "named": no naming is asked on a guess).
    unnamed: value.unnamed === true,
    headRevisionId: text(value.headRevisionId),
    establishedAt,
    revisedAt: instantOf(value.revisedAt),
    // Unreadable is OPEN: an episode whose end is not known is not a stable one.
    revisingEpisodeOpen: value.revisingEpisodeOpen !== false,
    personNamed: value.personNamed === true,
    personReinstated: value.personReinstated === true,
    personEvidenceItems: Number.isSafeInteger(personEvidenceItems) && personEvidenceItems >= 0 ? personEvidenceItems : 0,
    embedding,
    units: list(value.units).flatMap((unit) => { const read = unitOf(unit); return read === null ? [] : [read]; }),
  };
}

function unitOf(value: unknown): StewardshipUnit | null {
  if (!isRecord(value)) return null;
  const cuId = text(value.cuId);
  const unitText = text(value.text);
  const sessionId = text(value.sessionId);
  const committedAt = instantOf(value.committedAt);
  const ordinal = Number(value.ordinal);
  if (cuId === null || unitText === null || sessionId === null || committedAt === null || !Number.isSafeInteger(ordinal)
    || (value.speaker !== 'USER' && value.speaker !== 'ASSISTANT')) return null;
  if (value.attributionRevisedAt !== null && value.attributionRevisedAt !== undefined && instantOf(value.attributionRevisedAt) === null) return null;
  return {
    cuId, speaker: value.speaker, text: unitText, sessionId, ordinal, committedAt,
    // Only the database's own explicit `true` makes a unit doubtful; ANDEEL's words are never "heard" (0275's rule).
    hearingDoubtful: value.speaker === 'USER' && value.hearingDoubtful === true,
    attributionAuthor: member(AUTHORS, value.attributionAuthor) ? value.attributionAuthor : null,
    attributionRevisedAt: instantOf(value.attributionRevisedAt),
    attributionEpisodeOpen: value.attributionRevisedAt !== null && value.attributionRevisedAt !== undefined && value.attributionEpisodeOpen !== false,
    evidence: list(value.evidence).flatMap((item): StewardshipUnitEvidence[] => {
      if (!isRecord(item)) return [];
      const itemId = text(item.itemId);
      const itemKind = text(item.itemKind);
      if (itemId === null || itemKind === null || !CODE.test(itemKind) || !member(EVIDENCE_OWNERS, item.owner)) return [];
      return [{ itemId, itemKind, subjectThreadId: text(item.subjectThreadId), owner: item.owner as EvidenceOwner }];
    }),
  };
}
