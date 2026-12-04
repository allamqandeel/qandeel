// CROSS-TOPIC-KNOWLEDGE-LINKS-01 Step B (D-CTKL-10, Option R; migration 0213) - a relationship between Readings is a
// Reading's own fact: when a Reading is formed, the generation that formed it may say which of the person's CURRENT
// Readings it bears on (the same matter met in another conversation, a consequence, a condition, a tension). There is no
// relation kind, no inferred relation, no second engine: the model judges, the server authorizes against exactly the
// Readings it showed the model, and the database re-verifies against canonical truth when the Reading is persisted (owner,
// current status, distinct, not the Reading itself) in the SAME transaction as the Reading. Set once, never extended.

/** One Reading may relate to at most eight of the person's Readings (the database bound). */
export const MAX_READING_RELATIONSHIPS_PER_CANDIDATE = 8;

/** The durable, server-authorized relations of ONE accepted candidate: exactly the Readings it relates to (possibly none). */
export interface DurableReadingRelationshipSelection {
  readonly hypothesisId: string;
  readonly relatedReadingIds: readonly string[];
}

export const READING_RELATIONSHIP_REJECTION_REASONS = [
  'READING_RELATIONSHIP_MALFORMED',
  'READING_RELATIONSHIP_OUTSIDE_UNIVERSE',
  'READING_RELATIONSHIP_DUPLICATE',
  'READING_RELATIONSHIP_LIMIT_EXCEEDED',
] as const;
export type ReadingRelationshipRejectionReason = (typeof READING_RELATIONSHIP_REJECTION_REASONS)[number];
