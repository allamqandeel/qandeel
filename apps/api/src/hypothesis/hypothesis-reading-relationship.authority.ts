// CTKL-01 Step B (D-CTKL-10) - the deterministic server authority over a candidate's proposed Reading relations. Pure: no
// provider, no database, no clock. The provider PROPOSES ids; this authority admits only ids of the Readings the server
// showed the model for this exact generation (the relatable universe), refuses duplicates, malformed lists and over-long
// lists, and the database judges the durable proposal again against canonical truth before anything becomes canonical.
// Nothing here reads statement text, compares wording or consults Evidence.
import { MAX_READING_RELATIONSHIPS_PER_CANDIDATE, type ReadingRelationshipRejectionReason } from './hypothesis-reading-relationship.types';

export type ReadingRelationshipAuthorization =
  | { readonly status: 'AUTHORIZED'; readonly relatedReadingIds: readonly string[] }
  | { readonly status: 'REJECTED'; readonly reason: ReadingRelationshipRejectionReason };

/**
 * Authorizes one candidate's proposed relations against the Readings the server offered for this generation. An absent
 * proposal is the explicit "relates to nothing"; anything that is not a bounded, duplicate-free list of ids drawn from
 * the offered Readings is REJECTED with a typed reason - the candidate fails, it is never silently un-related.
 */
export function authorizeReadingRelationships(
  proposed: unknown,
  relatable: ReadonlyArray<string> | undefined,
): ReadingRelationshipAuthorization {
  if (proposed === undefined) return { status: 'AUTHORIZED', relatedReadingIds: [] };
  if (!Array.isArray(proposed) || proposed.some((id) => typeof id !== 'string' || id.length === 0)) {
    return { status: 'REJECTED', reason: 'READING_RELATIONSHIP_MALFORMED' };
  }
  if (proposed.length > MAX_READING_RELATIONSHIPS_PER_CANDIDATE) return { status: 'REJECTED', reason: 'READING_RELATIONSHIP_LIMIT_EXCEEDED' };
  if (new Set(proposed).size !== proposed.length) return { status: 'REJECTED', reason: 'READING_RELATIONSHIP_DUPLICATE' };
  const allowed = new Set(relatable ?? []);
  if (proposed.some((id) => !allowed.has(id))) return { status: 'REJECTED', reason: 'READING_RELATIONSHIP_OUTSIDE_UNIVERSE' };
  return { status: 'AUTHORIZED', relatedReadingIds: [...(proposed as string[])] };
}
