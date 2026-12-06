// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0218): the probe that tells an earlier verifier whether 0218 is applied - and
// therefore that v3 of the reply-context read (0215) is retired from every role. Its body is unchanged; an earlier
// verifier keeps proving it by calling it as its owner under the person's own claims (0218's own verifier proves v4, the
// one read path, and that v4 equals v3 on every lexical door).

// One row, one boolean column `v4`: whether 0218's rank-only read exists.
export const RANK_READ_PROBE = "SELECT to_regprocedure('public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer)') IS NOT NULL AS v4";
