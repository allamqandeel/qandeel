// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0223, capture source order): the exact edits 0223 makes to the two functions
// it forward-replaces.
//
// 0223 re-creates complete_post_response_personal_capture_v4 and background_known_memories_v2 as their LATEST statements
// (0186's, the only migration that defines them) with only the edits listed here, `CREATE OR REPLACE` kept, so the
// signature, owner and ACL are unchanged. verify-migration-0223 re-derives each statement from 0186 and these edits,
// requires the result to equal the statement written in 0223 and the live `prosrc` to equal its body; verify-migration-0186
// reads the successor body from here once 0223 is applied (a declared re-anchor). Nothing here is generated at deploy
// time; this module is the reviewable statement of the diff.
import { readFileSync } from 'node:fs';
import { extractStatement } from './voice-foundation-0183-substitutions.mjs';

const MIGRATIONS = new URL('./migrations/', import.meta.url);

export const MIGRATION_0223 = '0223_cross_topic_knowledge_links_01_capture_source_order_v1.sql';
const ORIGIN = '0186_s8b_03_personal_voice_notes_v1.sql';

// Every comment line an edit adds carries this tag, so a reader of the live body can find it.
export const TAG_0223 = 'CTKL-01 (0223)';

/** The acquisition-time comparison 0186 makes five times in the capture (forget, correct, ended, typed confirmation, restate). */
export const ACQUISITION_TIME_GUARD = 'm.created_at < source_row.created_at';
/** Its replacement: the ONE source-order rule (memory_origin_precedes_turn_v1). */
export const SOURCE_ORDER_GUARD = 'public.memory_origin_precedes_turn_v1(execution_row.user_id, m.id, source_row.id, source_row.created_at)';
/** The read's filter: the same rule over the same source turn. */
export const READ_SOURCE_ORDER_GUARD = 'public.memory_origin_precedes_turn_v1(owner_id, m.id, source_row.id, source_row.created_at)';

const COMPLETION_0186 = `  UPDATE public.post_response_intelligence_effects
     SET state = 'COMPLETED', completed_at = CURRENT_TIMESTAMP,
         result_code = CASE WHEN cardinality(created_ids) + cardinality(indexed_ids) + cardinality(updated_ids) + cardinality(retired_ids) = 0
           THEN 'NO_UNDERSTANDING_RECORDED' ELSE 'UNDERSTANDING_RECORDED' END,
         result_payload = CASE WHEN cardinality(created_ids) + cardinality(indexed_ids) + cardinality(updated_ids) + cardinality(retired_ids) = 0 THEN NULL
           ELSE jsonb_build_object('memoryIds', to_jsonb(created_ids::text[]), 'indexedMemoryIds', to_jsonb(indexed_ids::text[]),
                                   'updatedMemoryIds', to_jsonb(updated_ids::text[]), 'retiredMemoryIds', to_jsonb(retired_ids::text[])) END
`;
const COMPLETION_0223 = `  -- ${TAG_0223}: every operation the provider proposed on an earlier Memory (forget, correct, ended, typed confirmation,
  -- restate) that did not apply is counted - a content-free number, never an id or a word. Zero leaves the result exactly
  -- 0186's; otherwise the result carries skippedOperations (1..25), so a refused operation is never a silent success.
  skipped_count :=
      (SELECT count(*) FROM unnest(coalesce(p_forget_memory_ids, '{}') || coalesce(p_correct_memory_ids, '{}')) u(id)
        WHERE NOT u.id = ANY (retired_ids))
    + (SELECT count(*) FROM unnest(coalesce(p_ended_memory_ids, '{}') || coalesce(p_reaffirmed_memory_ids, '{}')) u(id)
        WHERE NOT u.id = ANY (updated_ids))
    + (SELECT count(*) FROM unnest(coalesce(p_confirmed_memory_ids, '{}')) u(id) WHERE NOT u.id = ANY (confirmed_ids));
  UPDATE public.post_response_intelligence_effects
     SET state = 'COMPLETED', completed_at = CURRENT_TIMESTAMP,
         result_code = CASE WHEN cardinality(created_ids) + cardinality(indexed_ids) + cardinality(updated_ids) + cardinality(retired_ids) = 0
           THEN 'NO_UNDERSTANDING_RECORDED' ELSE 'UNDERSTANDING_RECORDED' END,
         result_payload = CASE WHEN cardinality(created_ids) + cardinality(indexed_ids) + cardinality(updated_ids) + cardinality(retired_ids) = 0
           THEN CASE WHEN skipped_count = 0 THEN NULL ELSE jsonb_build_object('skippedOperations', skipped_count) END
           ELSE jsonb_build_object('memoryIds', to_jsonb(created_ids::text[]), 'indexedMemoryIds', to_jsonb(indexed_ids::text[]),
                                   'updatedMemoryIds', to_jsonb(updated_ids::text[]), 'retiredMemoryIds', to_jsonb(retired_ids::text[]))
                || CASE WHEN skipped_count = 0 THEN '{}'::jsonb ELSE jsonb_build_object('skippedOperations', skipped_count) END END
`;

export const SUBSTITUTIONS_0223 = [
  {
    key: 'capture-source-order',
    header: 'FUNCTION public.complete_post_response_personal_capture_v4(',
    // [from, to, how many times `from` occurs in the 0186 statement - every occurrence is replaced]
    edits: [
      ['  v_tokens_known boolean := true;\nBEGIN\n',
       `  v_tokens_known boolean := true;\n  -- ${TAG_0223}: the proposed operations on an earlier Memory that did not apply.\n  skipped_count integer;\nBEGIN\n`, 1],
      ['  -- (a) Forget and correct first, so nothing this same message proposes can bring the withdrawn words back.\n',
       `  -- ${TAG_0223}: an operation acts on a Memory only when the Memory's ORIGIN precedes this turn in the person's own\n`
       + '  -- source-event order (memory_origin_precedes_turn_v1), never by when the Memory was acquired: a Memory an earlier\n'
       + '  -- message produced late, after this turn was already written, is still earlier knowledge this message may change.\n'
       + '  -- (a) Forget and correct first, so nothing this same message proposes can bring the withdrawn words back.\n', 1],
      [ACQUISITION_TIME_GUARD, SOURCE_ORDER_GUARD, 5],
      ["the owner's ACTIVE, unexpired Memory, created before this message, never\n",
       "the owner's ACTIVE, unexpired Memory whose origin precedes this message, never\n", 1],
      [COMPLETION_0186, COMPLETION_0223, 1],
    ],
  },
  {
    key: 'known-memories-source-order',
    header: 'FUNCTION public.background_known_memories_v2(',
    edits: [
      ['DECLARE owner_id uuid;\n', 'DECLARE owner_id uuid;\n  source_row public.conversation_turns;\n', 1],
      ['  END IF;\n  RETURN QUERY\n',
       `  END IF;\n  -- ${TAG_0223}: the source turn whose order decides what this read offers - exactly the set the capture may act on.\n`
       + '  SELECT * INTO source_row FROM public.conversation_turns t WHERE t.id = p_source_turn_id AND t.user_id = owner_id;\n'
       + '  RETURN QUERY\n', 1],
      ["       AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT')\n     ORDER BY\n",
       "       AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT')\n"
       + `       AND ${READ_SOURCE_ORDER_GUARD}\n`
       + '     ORDER BY\n', 1],
    ],
  },
];

const occurrences = (text, needle) => text.split(needle).length - 1;

/** The 0186 statement a substitution starts from (its latest definition). */
export function originStatement(substitution) {
  return extractStatement(readFileSync(new URL(ORIGIN, MIGRATIONS), 'utf8'), substitution.header).statement;
}

/** The 0223 statement for one substitution: the 0186 statement with every declared edit applied its declared number of times. */
export function substitutedStatement0223(substitution) {
  let statement = originStatement(substitution);
  for (const [from, to, count] of substitution.edits) {
    const n = occurrences(statement, from);
    if (n !== count) throw new Error(`${substitution.key}: an edit must match exactly ${count} time(s), matched ${n}: ${from.slice(0, 80)}`);
    statement = statement.split(from).join(to);
  }
  return statement;
}

/** The body of one substitution's 0223 statement (what a verifier pinning the function expects once 0223 is applied). */
export function substitutedBody0223(key) {
  const substitution = SUBSTITUTIONS_0223.find((s) => s.key === key);
  if (!substitution) throw new Error(`no 0223 substitution named ${key}`);
  return extractStatement(substitutedStatement0223(substitution), substitution.header).body;
}

/** The 0223 substitution key that succeeds a 0186 substitution key, if 0223 re-states that function. */
export const SUCCESSOR_OF_0186 = Object.freeze({ 'open-understanding-v4': 'capture-source-order', 'known-memories-v2': 'known-memories-source-order' });

/** Whether migration 0223 is applied to the database `rows` reads. */
export async function captureSourceOrderApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('public.memory_origin_precedes_turn_v1(uuid,uuid,uuid,timestamp with time zone)') IS NOT NULL AS applied");
  return applied;
}
