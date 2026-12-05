// CROSS-TOPIC-KNOWLEDGE-LINKS-01 Addendum D (migration 0222, exact-input revalidation): what the earlier verifiers that
// census, grant-check or call the conversation commit family need once 0222 is applied.
//
// 0222 creates commit_finalized_exchange_with_full_semantic_chain_v2 and commit_conversation_units_call_half_v2: each is
// its v1 (0191's statement) without the p_expected_same_sp_event_sequence argument, refusing STALE only when the Session
// clock's current_sp or the world Thread identity version moved. service_role executes the two v2 coordinators; the two
// v1 coordinators are revoked from every role and kept only for the provenance of the verifiers that prove them
// (verify-migration-0071 / 0150 / 0183 / 0190 / 0191), which call them as their owner after 0222. verify-migration-0222
// proves all of it. The signatures are derived here once so no verifier copies them.
export const MIGRATION_0222 = '0222_cross_topic_knowledge_links_01_exact_input_revalidation_v1.sql';

const EXCHANGE_ARGS_V2 = 'uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint';
const HALF_ARGS_V2 = 'uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint';

export const EXCHANGE_V1 = `public.commit_finalized_exchange_with_full_semantic_chain_v1(${EXCHANGE_ARGS_V2},bigint)`;
export const EXCHANGE_V2 = `public.commit_finalized_exchange_with_full_semantic_chain_v2(${EXCHANGE_ARGS_V2})`;
export const HALF_V1 = `public.commit_conversation_units_call_half_v1(${HALF_ARGS_V2},bigint)`;
export const HALF_V2 = `public.commit_conversation_units_call_half_v2(${HALF_ARGS_V2})`;

/** The function names (pg_proc.proname) of the two retired v1 coordinators and of their v2 successors. */
export const RETIRED_V1_NAMES = Object.freeze(['commit_conversation_units_call_half_v1', 'commit_finalized_exchange_with_full_semantic_chain_v1']);
export const V2_NAMES = Object.freeze(['commit_conversation_units_call_half_v2', 'commit_finalized_exchange_with_full_semantic_chain_v2']);

/** Whether migration 0222 is applied to the database `rows` reads. */
export async function exactInputRevalidationApplied(rows) {
  const [{ applied }] = await rows('SELECT to_regprocedure($1) IS NOT NULL AS applied', [EXCHANGE_V2]);
  return applied;
}

/** The name of the FINAL (exchange) coordinator service_role executes: v2 once 0222 is applied, v1 before. */
export async function finalCoordinatorName(rows) {
  return (await exactInputRevalidationApplied(rows)) ? V2_NAMES[1] : RETIRED_V1_NAMES[1];
}
