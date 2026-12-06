// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0219, D-CTKL-14): the probe that tells an earlier verifier whether 0219 is
// applied - and therefore that v1 of the topic knowledge read (0213 §5) is retired from every role. Its body is unchanged;
// an earlier verifier keeps proving it by calling it as its owner under the person's own claims (0219's own verifier
// proves v2, the one read path, with its formation keyset cursor).

// One row, one boolean column `v2`: whether 0219's topic knowledge read v2 exists.
export const KEYSET_READ_PROBE = "SELECT to_regprocedure('public.get_my_thread_knowledge_v2(uuid,integer,integer,text)') IS NOT NULL AS v2";
