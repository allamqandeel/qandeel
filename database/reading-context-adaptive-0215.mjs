// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0215): the probe that tells an earlier verifier whether 0215 is applied - and
// therefore that v2 of the reply-context read (0214) and v1 of the supply (0213) are retired from every role. Their bodies
// are unchanged; an earlier verifier keeps proving them by calling them as their owner under the person's own claims
// (0215's own verifier proves v3 and the supply v2, the one read path and the one supply path).

// One row, one boolean column `v3`: whether 0215's Adaptive Knowledge Context read exists.
export const ADAPTIVE_READ_PROBE = "SELECT to_regprocedure('public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer)') IS NOT NULL AS v3";
