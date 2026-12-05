// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214): the one feature family 0214 admits, and the probes that tell an earlier
// verifier whether 0214 is applied. Every earlier verifier that pins the exact family list adds exactly this one, and
// nothing else, once the probe answers true (0214's own verifier proves the family admitted, its operation known and its
// partition INPUT_TOKEN only). The read probe tells 0213's verifier that v1 of the reply-context read is retired from the
// client roles (v2 is the one read path; v1's body is unchanged and is still called by its owner in that verifier).
export const EMBEDDING_FAMILIES = Object.freeze(['READING_RETRIEVAL_EMBEDDING']);

// One row, one boolean column `embedding`: whether 0214's embedding index exists.
export const EMBEDDING_COST_PROBE = "SELECT to_regclass('public.reading_embeddings') IS NOT NULL AS embedding";

// One row, one boolean column `v2`: whether 0214's hybrid read exists (and v1 is therefore retired from every client role).
export const HYBRID_READ_PROBE = "SELECT to_regprocedure('public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer)') IS NOT NULL AS v2";
