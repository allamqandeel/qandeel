// INTEL-RECOVERY-01 (C1 / C2, the Product Owner's completion round, 2026-12-02): what QANDEEL understood about a topic
// when it established it - a name that says what the subject IS, and how it relates to the person's other topics.
//
// Both are proposed by the SAME Thread-establishment judgement that decides whether a Thread exists (no extra provider
// call), and both are the model's understanding, never a keyword rule, a similarity threshold or a fixed hierarchy:
//   - `topicName` is optional. When the conversation does not yet say what the subject is, the model answers null and
//     the person's own grounding wording names the topic, as before. The person's own name (USER_ALIAS) always wins.
//   - `relatedTopics` is optional and usually empty. A relation is recorded only between the newly established topic
//     and a topic the person already has; it never merges, splits or re-identifies a topic, and nothing requires one.
// The proposal is NORMALISED, never refused (amendment R-1): a name that cannot be shown is dropped to null, and a
// relation that names no known topic or no known kind is dropped, each with a content-free repair code.
// ISR-01 B-4 (sensitive inference, 2026-12-15): a name that names a sensitive matter the person's own words in the
// conversation do not state is dropped the same way (TOPIC_NAME_SENSITIVE_NOT_STATED): the person's own words name the
// topic instead (MAP-VISUAL-REFRESH-01 §6.4's SENSITIVE_CATEGORY_NOT_STATED, for the establishment's name).
import { checkSensitiveInference, TOPIC_NAME_SENSITIVE_REPAIR } from '../cognition/sensitive-inference';


/** One of the person's existing topics, as the establishment judgement sees it: an opaque ref and the person's words. */
export interface KnownTopic {
  /** `T1`, `T2`, ... - opaque, request-local; the model never sees or authors a Thread id. */
  readonly topicRef: string;
  /** The exact committed surfaces that identify the topic (its grounding or identity evidence), deduplicated. */
  readonly surfaces: readonly string[];
}

/**
 * How a newly established topic relates to one known topic:
 * PART_OF - it is a part, aspect or sub-topic of the known topic (the known topic is the broader one);
 * CONTAINS - the known topic is a part of it (it is the broader one);
 * RELATED - meaningfully connected, neither containing the other.
 */
export const TOPIC_RELATIONS = Object.freeze(['PART_OF', 'CONTAINS', 'RELATED'] as const);
export type TopicRelation = (typeof TOPIC_RELATIONS)[number];

export interface RelatedTopicProposal {
  readonly topicRef: string;
  readonly relation: TopicRelation;
}

/**
 * The display bound of a topic name: the same 1..60 characters as the person's own alias (0198), so a name QANDEEL
 * proposes and a name the person chooses are held to one rule. A presentation bound, not a semantic one.
 */
export const MAX_TOPIC_NAME_CHARS = 60;

/** The normalised understanding of one establishment, still in request-local refs. */
export interface ThreadUnderstandingProposal {
  readonly topicName: string | null;
  readonly relatedTopics: readonly RelatedTopicProposal[];
  /** Content-free repair codes (diagnostics only). */
  readonly repairs: readonly string[];
}

/** The understanding of one newly established Thread, resolved to canonical ids, ready to record. */
export interface PreparedThreadUnderstanding {
  readonly threadId: string;
  readonly topicName: string | null;
  readonly relations: readonly { readonly relatedThreadId: string; readonly relation: TopicRelation }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Whitespace-normalised, 1..60 characters, or null. Never rewritten beyond whitespace: the words are the model's. */
export function topicNameOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.replace(/\s+/gu, ' ').trim();
  if (name.length === 0 || [...name].length > MAX_TOPIC_NAME_CHARS) return null;
  return name;
}

/** Reads the model's name and relations against the topics it was actually shown (normalised, never refused). */
export function readThreadUnderstanding(
  topicName: unknown,
  relatedTopics: unknown,
  knownTopics: readonly KnownTopic[],
  /** ISR-01 B-4: the person's own committed words of the conversation the name was formed from (USER units only). */
  personWords: readonly string[] = [],
): ThreadUnderstandingProposal {
  const repairs: string[] = [];
  let name = topicNameOf(topicName);
  if (name === null && topicName !== null && topicName !== undefined) repairs.push('TOPIC_NAME_DROPPED');
  if (name !== null && checkSensitiveInference([name], personWords).outcome === 'REJECTED') {
    name = null;
    repairs.push(TOPIC_NAME_SENSITIVE_REPAIR);
  }
  const known = new Set(knownTopics.map((topic) => topic.topicRef));
  const seen = new Set<string>();
  const relations: RelatedTopicProposal[] = [];
  for (const item of Array.isArray(relatedTopics) ? relatedTopics : []) {
    if (!isRecord(item) || typeof item.topicRef !== 'string' || !known.has(item.topicRef)
      || typeof item.relation !== 'string' || !(TOPIC_RELATIONS as readonly string[]).includes(item.relation)) {
      repairs.push('TOPIC_RELATION_DROPPED');
      continue;
    }
    // One relation per known topic: the first the model stated is kept, a repetition is dropped.
    if (seen.has(item.topicRef)) {
      repairs.push('TOPIC_RELATION_DUPLICATE_DROPPED');
      continue;
    }
    seen.add(item.topicRef);
    relations.push({ topicRef: item.topicRef, relation: item.relation as TopicRelation });
  }
  if (relatedTopics !== undefined && !Array.isArray(relatedTopics)) repairs.push('TOPIC_RELATIONS_DROPPED');
  return { topicName: name, relatedTopics: relations, repairs };
}

/** Request-local refs for the person's known topics, in a deterministic order; each Thread appears once. */
export function knownTopicsOf(topics: readonly { readonly threadId: string; readonly surfaces: readonly string[] }[]): {
  readonly knownTopics: readonly KnownTopic[];
  readonly threadIdByRef: ReadonlyMap<string, string>;
} {
  const knownTopics: KnownTopic[] = [];
  const threadIdByRef = new Map<string, string>();
  const seen = new Set<string>();
  for (const topic of topics) {
    if (seen.has(topic.threadId)) continue;
    const surfaces = [...new Set(topic.surfaces.filter((surface) => surface.trim().length > 0))];
    if (surfaces.length === 0) continue;
    seen.add(topic.threadId);
    const topicRef = `T${knownTopics.length + 1}`;
    knownTopics.push({ topicRef, surfaces });
    threadIdByRef.set(topicRef, topic.threadId);
  }
  return { knownTopics, threadIdByRef };
}
