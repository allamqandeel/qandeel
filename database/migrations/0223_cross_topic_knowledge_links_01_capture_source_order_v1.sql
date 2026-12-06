-- =====================================================================================================================
-- 0223 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13): THE PERSONAL CAPTURE ACTS IN THE PERSON'S SOURCE-EVENT ORDER
-- (AEA-DESIGN-v1 integrity verification, scenario S1 "intention then negation"; a controlled forward correction decided
-- within the Product Owner's QAN-BL-INTEL-13 authority, 2026-12-05: it restores correctness and trades nothing).
--
-- THE DEFECT (the evidence):
--   0186's complete_post_response_personal_capture_v4 lets an operation act on an earlier Memory only when
--   `m.created_at < source_row.created_at` - the Memory's ACQUISITION time against the capture's source turn:
--     0186_s8b_03_personal_voice_notes_v1.sql:1890  forget            (a)
--     0186_s8b_03_personal_voice_notes_v1.sql:1910  correct           (a)
--     0186_s8b_03_personal_voice_notes_v1.sql:2039  ended             (d)
--     0186_s8b_03_personal_voice_notes_v1.sql:2052  typed confirmation(d)
--     0186_s8b_03_personal_voice_notes_v1.sql:2064  restate           (d)
--   while 0186's background_known_memories_v2 (0186:2096-2134) offers the provider EVERY ACTIVE Memory with no order
--   filter. Under analysis backlog an earlier message's Memory is acquired AFTER the later message's turn was written, so
--   the provider is shown the Memory, proposes the change the person asked for, and the write path silently skips it - the
--   effect completes NO_UNDERSTANDING_RECORDED, the RPC answers COMPLETED, and the person's negation is lost. The same
--   synthetic two-message exchange (X1 "I intend to ..." -> Memory m1 GOAL; X2 "I no longer intend to ..." -> capture
--   correction of m1), run twice on a fresh chain through 0222:
--
--     run          | m1 offered to the provider | correction applied | capture effect                                  | m1 afterwards
--     -------------+----------------------------+--------------------+-------------------------------------------------+---------------------------
--     no backlog   | yes                        | yes                | UNDERSTANDING_RECORDED, retiredMemoryIds = [m1] | SUPERSEDED, standing CORRECTED
--     backlog      | yes                        | NO                 | NO_UNDERSTANDING_RECORDED (payload NULL),       | ACTIVE, standing CURRENT
--                  |                            |                    | RPC answer COMPLETED                            |
--
--   (backlog run: X2's turn created 14:09:06.769, m1 acquired 14:09:06.785 by X1's late execution.)
--   Source-event time and acquisition time are different clocks; only the first is the person's order.
--
-- THE RULE (one internal helper, public.memory_origin_precedes_turn_v1; no role may execute it):
--   A capture may act on a Memory (forget / correct / ended / typed confirmation / restate) iff the Memory's ORIGIN precedes
--   the capture's source turn in the person's own source-event order - never by its acquisition time (m.created_at). The
--   known-Memories read offers exactly the Memories that rule admits, so what the provider is shown is what it may change.
--   Both the read (background_known_memories_v2) and the five write checks call the same helper.
--
-- THE ORIGINS (public.memory_source_origin_v1 resolves them in this order; every live writer reaches a turn):
--     writer                                                   | provenance it records                            | origin
--     ---------------------------------------------------------+--------------------------------------------------+-------------------------
--     background_record_memory_v1 (post-response MEMORY_WRITE) | attribution FIRST_PERSON_CAPTURE, execution_id    | EXECUTION_TURN: the execution's source turn
--     complete_post_response_personal_capture_v4 items and     | attribution MODEL_ASSISTED_(RELATION_)CAPTURE,   | EXECUTION_TURN
--       correction successors (v1 / v2 / v3 the same)          |   execution_id                                   |
--     server_finalize_memory_control_turn_v2 REMEMBERED /      | attribution EXPLICIT_STATEMENT / USER_CLARIFIED /| COMMAND_TURN: the command's source turn
--       RECONFIRMED / CORRECTED with a subject                 |   CORRECTION_INHERITED, command_id               |
--     server_finalize_memory_control_turn_v2 CORRECTED of an   | no attribution; memory_control_commands          | COMMAND_TURN (outcome REMEMBERED / RECONFIRMED /
--       UNATTRIBUTED fact (no successor subject)               |   result_memory_id                               |   CORRECTED only; CORRECTED_TO_EXISTING names an
--                                                              |                                                  |   older Memory and is never its origin)
--     Personal Voice Note (0186)                               | a committed turn, then the post-response writers | EXECUTION_TURN / COMMAND_TURN of the note's
--                                                              |   above                                          |   committed turn - its place in the conversation
--     live call (0189-0192)                                    | call turns, then the post-response writers       | EXECUTION_TURN of the call turn
--     anything else (pre-0152 legacy rows, a direct owner      | no execution_id, no command_id, no result row    | ACQUISITION_TIME: m.created_at (the fallback)
--       insert)                                                |                                                  |
--   No live writer produces an ACQUISITION_TIME origin: every application-executable Memory writer (verify-migration-0152's
--   W-1 census) records an execution or a command; verify-migration-0223 counts the fallback rows it meets.
--   Comparison: a turn origin compares (turn.created_at, turn.id) < (source.created_at, source.id) - strict, exactly the
--   order 0152's SUPERSEDED_BY_LATER_COMMAND uses across a person's sessions; the capture's own source turn (an origin equal
--   to it) does not precede it. The ACQUISITION_TIME fallback compares m.created_at < source.created_at - strict, so a tie
--   refuses, exactly 0186's behaviour for such a row. For every turn-origin Memory the rule admits a superset of what 0186
--   admitted (a Memory is acquired after its origin turn), adding precisely the backlog case.
--
-- A SKIPPED OPERATION IS VISIBLE: every proposed operation on an earlier Memory that did not apply (for any reason - origin
-- later, no longer ACTIVE, already ended, a command turn) is counted, content-free, in the effect result:
-- UNDERSTANDING_RECORDED keeps its four lists and gains skippedOperations (1..25); NO_UNDERSTANDING_RECORDED carries
-- {"skippedOperations": n} instead of NULL. With nothing skipped the result is byte-for-byte 0186's. The effect CHECK
-- admits the two new shapes through two new validators (no role); every earlier shape stays valid (a completed row is
-- never rewritten), and the API's durable-recovery parser accepts them (post-response-intelligence-dispatcher.service.ts,
-- validUnderstandingCaptureResult, with its spec).
--
-- Not changed: the signatures (the API repository call is unchanged), owners, SECURITY DEFINER, search_path, volatility
-- and grants of the two replaced functions; every other refusal, lock and write of the capture; the voice rules; the
-- SUPERSEDED_BY_LATER_COMMAND rules (already turn-ordered); the read's columns and order. Not touched: capture v1 / v2
-- (still granted to service_role from 0171 / 0172, never called by the API; v2 still carries two acquisition-time guards -
-- residue reported, not widened here). Forward-only; migrations 0001-0222 are byte-unchanged by this one.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRE-GUARD: the two functions in place are 0186's statements (exactly what 0223 is derived from); the CHECK is
--    0173's; none of 0223's functions exists.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p
       WHERE p.oid = 'public.complete_post_response_personal_capture_v4(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[])'::regprocedure)
       IS DISTINCT FROM 'd35f845f4b69cacbcba7566d65faf935'
     OR (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p
       WHERE p.oid = 'public.background_known_memories_v2(uuid,integer)'::regprocedure)
       IS DISTINCT FROM '49b06fc540c0df364c468813f5909799' THEN
    RAISE EXCEPTION '0223: the capture v4 and the known-Memories read v2 in place must be 0186''s statements';
  END IF;
  IF (SELECT md5(pg_get_constraintdef(c.oid)) FROM pg_constraint c
       WHERE c.conrelid = 'public.post_response_intelligence_effects'::regclass
         AND c.conname = 'post_response_intelligence_effects_understanding_result_check')
     IS DISTINCT FROM md5('CHECK (((effect_key IS DISTINCT FROM ''UNDERSTANDING_CAPTURE_PROVIDER''::text) OR ((NOT (state IS DISTINCT FROM ''CLAIMED''::text)) AND (result_code IS NULL) AND (result_reference IS NULL) AND (result_payload IS NULL)) OR ((NOT (state IS DISTINCT FROM ''COMPLETED''::text)) AND (NOT (result_code IS DISTINCT FROM ''NO_UNDERSTANDING_RECORDED''::text)) AND (result_reference IS NULL) AND (result_payload IS NULL)) OR ((NOT (state IS DISTINCT FROM ''COMPLETED''::text)) AND (NOT (result_code IS DISTINCT FROM ''UNDERSTANDING_RECORDED''::text)) AND (result_reference IS NULL) AND (result_payload IS NOT NULL) AND (COALESCE(post_response_personal_capture_result_valid_v2(result_payload), false) OR COALESCE(post_response_personal_capture_result_valid_v3(result_payload), false)))))') THEN
    RAISE EXCEPTION '0223: the understanding effect CHECK in place must be 0173''s';
  END IF;
  IF to_regproc('public.memory_source_origin_v1') IS NOT NULL OR to_regproc('public.memory_origin_precedes_turn_v1') IS NOT NULL
     OR to_regproc('public.post_response_personal_capture_result_valid_v4') IS NOT NULL
     OR to_regproc('public.post_response_personal_capture_skipped_result_valid_v1') IS NOT NULL THEN
    RAISE EXCEPTION '0223: none of its functions may exist before this migration';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE ORIGIN AND THE RULE (internal: owner postgres, no role executes them; the two SECURITY DEFINER callers run as
--    their owner).
-- ---------------------------------------------------------------------------------------------------------------------
-- A Memory's origin in its owner's source-event order (the header's table). The first resolvable provenance wins; a
-- Memory with none falls back to its acquisition time. Every join is owner-scoped.
CREATE FUNCTION public.memory_source_origin_v1(p_user_id uuid, p_memory_id uuid)
RETURNS TABLE(origin_kind text, origin_turn_id uuid, origin_at timestamptz)
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT o.kind, o.turn_id, o.at FROM (
    -- the post-response execution that recorded it -> that execution's source turn
    SELECT 1 AS rank, 'EXECUTION_TURN'::text AS kind, t.id AS turn_id, t.created_at AS at
      FROM public.memory_subject_attributions a
      JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id AND e.user_id = a.user_id
      JOIN public.conversation_turns t ON t.id = e.source_turn_id AND t.user_id = e.user_id
     WHERE a.memory_id = p_memory_id AND a.user_id = p_user_id
    UNION ALL
    -- the request-path Memory command that recorded it -> that command's turn
    SELECT 2, 'COMMAND_TURN', t.id, t.created_at
      FROM public.memory_subject_attributions a
      JOIN public.memory_control_commands c ON c.id = a.command_id AND c.user_id = a.user_id
      JOIN public.conversation_turns t ON t.id = c.source_turn_id AND t.user_id = c.user_id
     WHERE a.memory_id = p_memory_id AND a.user_id = p_user_id
    UNION ALL
    -- a command that created it without an attribution (CORRECTED of an UNATTRIBUTED fact); CORRECTED_TO_EXISTING excluded
    SELECT 3, 'COMMAND_TURN', t.id, t.created_at
      FROM public.memory_control_commands c
      JOIN public.conversation_turns t ON t.id = c.source_turn_id AND t.user_id = c.user_id
     WHERE c.result_memory_id = p_memory_id AND c.user_id = p_user_id
       AND c.outcome IN ('REMEMBERED','RECONFIRMED','CORRECTED')
    UNION ALL
    -- no determinable origin: the acquisition time
    SELECT 4, 'ACQUISITION_TIME', NULL::uuid, m.created_at
      FROM public.memories m
     WHERE m.id = p_memory_id AND m.user_id = p_user_id
  ) o
  ORDER BY o.rank, o.at, o.turn_id
  LIMIT 1;
$$;

-- THE RULE: does the Memory's origin precede the turn (p_turn_id, created at p_turn_at) in the person's order? A turn origin
-- compares (created_at, id) strictly; the acquisition-time fallback compares the instant strictly (a tie refuses). A
-- Memory that is not the person's, or an unknown turn, never precedes.
CREATE FUNCTION public.memory_origin_precedes_turn_v1(p_user_id uuid, p_memory_id uuid, p_turn_id uuid, p_turn_at timestamptz)
RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT coalesce((
    SELECT CASE WHEN o.origin_turn_id IS NOT NULL THEN (o.origin_at, o.origin_turn_id) < (p_turn_at, p_turn_id)
                ELSE o.origin_at < p_turn_at END
      FROM public.memory_source_origin_v1(p_user_id, p_memory_id) o), false);
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE TWO NEW RESULT SHAPES (content-free) AND THE EFFECT CHECK.
-- ---------------------------------------------------------------------------------------------------------------------
-- UNDERSTANDING_RECORDED with skips: exactly the v3 lists plus skippedOperations, an integer 1..25 (forget 3 + correct 2
-- + restated / ended / confirmed 20).
CREATE FUNCTION public.post_response_personal_capture_result_valid_v4(p_value jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path='' AS $$
BEGIN
  IF p_value IS NULL OR jsonb_typeof(p_value) <> 'object' OR NOT (p_value ? 'skippedOperations') THEN RETURN false; END IF;
  IF jsonb_typeof(p_value->'skippedOperations') <> 'number'
     OR (p_value->>'skippedOperations') !~ '^[1-9][0-9]?$' OR (p_value->>'skippedOperations')::integer > 25 THEN RETURN false; END IF;
  RETURN coalesce(public.post_response_personal_capture_result_valid_v3(p_value - 'skippedOperations'), false);
END;$$;

-- NO_UNDERSTANDING_RECORDED with skips: exactly {"skippedOperations": n}, n an integer 1..25.
CREATE FUNCTION public.post_response_personal_capture_skipped_result_valid_v1(p_value jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path='' AS $$
BEGIN
  IF p_value IS NULL OR jsonb_typeof(p_value) <> 'object' THEN RETURN false; END IF;
  IF (SELECT array_agg(k ORDER BY k COLLATE "C") FROM jsonb_object_keys(p_value) k) IS DISTINCT FROM ARRAY['skippedOperations'] THEN RETURN false; END IF;
  RETURN jsonb_typeof(p_value->'skippedOperations') = 'number'
     AND (p_value->>'skippedOperations') ~ '^[1-9][0-9]?$' AND (p_value->>'skippedOperations')::integer <= 25;
END;$$;

ALTER TABLE public.post_response_intelligence_effects DROP CONSTRAINT post_response_intelligence_effects_understanding_result_check;
ALTER TABLE public.post_response_intelligence_effects ADD CONSTRAINT post_response_intelligence_effects_understanding_result_check CHECK (
  effect_key IS DISTINCT FROM 'UNDERSTANDING_CAPTURE_PROVIDER'
  OR (state IS NOT DISTINCT FROM 'CLAIMED' AND result_code IS NULL AND result_reference IS NULL AND result_payload IS NULL)
  OR (state IS NOT DISTINCT FROM 'COMPLETED' AND result_code IS NOT DISTINCT FROM 'NO_UNDERSTANDING_RECORDED'
      AND result_reference IS NULL
      AND (result_payload IS NULL OR coalesce(public.post_response_personal_capture_skipped_result_valid_v1(result_payload), false)))
  OR (state IS NOT DISTINCT FROM 'COMPLETED' AND result_code IS NOT DISTINCT FROM 'UNDERSTANDING_RECORDED'
      AND result_reference IS NULL AND result_payload IS NOT NULL
      AND (coalesce(public.post_response_personal_capture_result_valid_v2(result_payload), false)
           OR coalesce(public.post_response_personal_capture_result_valid_v3(result_payload), false)
           OR coalesce(public.post_response_personal_capture_result_valid_v4(result_payload), false))));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE CAPTURE AND THE READ: 0186's statements with exactly the declared edits (substitutions "capture-source-order"
--    and "known-memories-source-order" in database/ctkl-01-0223-substitutions.mjs; verify-migration-0223 proves the text).
-- ---------------------------------------------------------------------------------------------------------------------
-- Forward-replaced from 0186_s8b_03_personal_voice_notes_v1.sql (substitution "capture-source-order" in database/ctkl-01-0223-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.complete_post_response_personal_capture_v4(
  p_execution_id uuid,
  p_memory_ids uuid[], p_types text[], p_contents text[], p_importances double precision[],
  p_expires_at timestamptz[], p_slots text[], p_temporals text[], p_subjects text[],
  p_person_names text[], p_person_relations text[],
  p_index_memory_ids uuid[], p_index_slots text[], p_index_temporals text[],
  p_term_memory_ids uuid[], p_terms text[],
  p_reaffirmed_memory_ids uuid[], p_ended_memory_ids uuid[],
  p_forget_memory_ids uuid[],
  p_correct_memory_ids uuid[], p_correct_new_ids uuid[], p_correct_types text[], p_correct_contents text[],
  p_correct_importances double precision[], p_correct_slots text[], p_correct_temporals text[],
  p_confirmed_memory_ids uuid[]
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  execution_row public.post_response_intelligence_executions;
  source_row public.conversation_turns;
  item_count integer := coalesce(cardinality(p_memory_ids), 0);
  index_count integer := coalesce(cardinality(p_index_memory_ids), 0);
  reaffirmed_count integer := coalesce(cardinality(p_reaffirmed_memory_ids), 0);
  ended_count integer := coalesce(cardinality(p_ended_memory_ids), 0);
  forget_count integer := coalesce(cardinality(p_forget_memory_ids), 0);
  correct_count integer := coalesce(cardinality(p_correct_memory_ids), 0);
  command_turn boolean;
  history_open boolean := false;
  new_key text;
  equivalent_id uuid;
  created public.memories;
  target_row public.memories;
  target_subject text;
  label_row public.memory_person_labels;
  command_id uuid;
  copy_id uuid;
  created_ids uuid[] := '{}';
  indexed_ids uuid[] := '{}';
  restate_ids uuid[] := coalesce(p_reaffirmed_memory_ids, '{}');
  updated_ids uuid[] := '{}';
  retired_ids uuid[] := '{}';
  retired_keys text[] := '{}';
  target uuid;
  i integer;
  -- S8B-03 (0186, E6 / E9 / E11 / E13): the turn's voice source, read below; a typed turn keeps exactly v3's values.
  confirmed_count integer := coalesce(cardinality(p_confirmed_memory_ids), 0);
  confirmed_ids uuid[] := '{}';
  v_band text;
  v_source text := 'USER_STATED';
  v_confidence double precision := 0.80;
  v_uncertain text[] := '{}';
  v_tokens_known boolean := true;
  -- CTKL-01 (0223): the proposed operations on an earlier Memory that did not apply.
  skipped_count integer;
BEGIN
  IF p_execution_id IS NULL
     OR coalesce(cardinality(p_types), 0) <> item_count OR coalesce(cardinality(p_contents), 0) <> item_count
     OR coalesce(cardinality(p_importances), 0) <> item_count OR coalesce(cardinality(p_expires_at), 0) <> item_count
     OR coalesce(cardinality(p_slots), 0) <> item_count OR coalesce(cardinality(p_temporals), 0) <> item_count
     OR coalesce(cardinality(p_subjects), 0) <> item_count
     OR coalesce(cardinality(p_person_names), 0) <> item_count OR coalesce(cardinality(p_person_relations), 0) <> item_count
     OR coalesce(cardinality(p_index_slots), 0) <> index_count OR coalesce(cardinality(p_index_temporals), 0) <> index_count
     OR coalesce(cardinality(p_term_memory_ids), 0) <> coalesce(cardinality(p_terms), 0)
     OR coalesce(cardinality(p_correct_new_ids), 0) <> correct_count OR coalesce(cardinality(p_correct_types), 0) <> correct_count
     OR coalesce(cardinality(p_correct_contents), 0) <> correct_count OR coalesce(cardinality(p_correct_importances), 0) <> correct_count
     OR coalesce(cardinality(p_correct_slots), 0) <> correct_count OR coalesce(cardinality(p_correct_temporals), 0) <> correct_count
     OR item_count > 6 OR index_count > 4 OR forget_count > 3 OR correct_count > 2
     OR coalesce(cardinality(p_terms), 0) > 64 * (item_count + index_count + correct_count)
     OR reaffirmed_count + ended_count + confirmed_count > 20 OR confirmed_count > 3
     OR array_position(p_confirmed_memory_ids, NULL) IS NOT NULL
     OR EXISTS (SELECT 1 FROM unnest(coalesce(p_confirmed_memory_ids, '{}')) u(id) GROUP BY u.id HAVING count(*) > 1)
     OR EXISTS (SELECT 1 FROM unnest(coalesce(p_confirmed_memory_ids, '{}')) u(id)
                 WHERE u.id = ANY (coalesce(p_ended_memory_ids, '{}') || coalesce(p_forget_memory_ids, '{}')
                                   || coalesce(p_correct_memory_ids, '{}') || coalesce(p_memory_ids, '{}')
                                   || coalesce(p_correct_new_ids, '{}')))
     OR array_position(p_memory_ids, NULL) IS NOT NULL OR array_position(p_index_memory_ids, NULL) IS NOT NULL
     OR array_position(p_term_memory_ids, NULL) IS NOT NULL
     OR array_position(p_reaffirmed_memory_ids, NULL) IS NOT NULL OR array_position(p_ended_memory_ids, NULL) IS NOT NULL
     OR array_position(p_forget_memory_ids, NULL) IS NOT NULL OR array_position(p_correct_memory_ids, NULL) IS NOT NULL
     OR array_position(p_correct_new_ids, NULL) IS NOT NULL
     OR EXISTS (SELECT 1 FROM unnest(coalesce(p_memory_ids, '{}') || coalesce(p_index_memory_ids, '{}') || coalesce(p_correct_new_ids, '{}')) u(id) GROUP BY u.id HAVING count(*) > 1)
     OR EXISTS (SELECT 1 FROM unnest(coalesce(p_reaffirmed_memory_ids, '{}') || coalesce(p_ended_memory_ids, '{}')
                                     || coalesce(p_forget_memory_ids, '{}') || coalesce(p_correct_memory_ids, '{}')) u(id) GROUP BY u.id HAVING count(*) > 1)
     OR EXISTS (SELECT 1 FROM unnest(coalesce(p_reaffirmed_memory_ids, '{}') || coalesce(p_ended_memory_ids, '{}')
                                     || coalesce(p_forget_memory_ids, '{}') || coalesce(p_correct_memory_ids, '{}')) u(id)
                 WHERE u.id = ANY (coalesce(p_memory_ids, '{}') || coalesce(p_correct_new_ids, '{}')))
  THEN
    RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(coalesce(p_terms, '{}')) t(term)
              WHERE t.term IS NULL OR char_length(t.term) NOT BETWEEN 2 AND 48 OR t.term !~ '^[^[:space:]]+$')
     OR EXISTS (SELECT 1 FROM unnest(coalesce(p_slots, '{}') || coalesce(p_index_slots, '{}') || coalesce(p_correct_slots, '{}')) s(slot)
                 WHERE s.slot IS NOT NULL AND s.slot NOT IN ('RESIDENCE','OCCUPATION','EMPLOYER','STUDY','MARITAL_STATUS','SMOKING'))
     OR EXISTS (SELECT 1 FROM unnest(coalesce(p_temporals, '{}') || coalesce(p_index_temporals, '{}') || coalesce(p_correct_temporals, '{}')) s(temporal)
                 WHERE s.temporal IS NULL OR s.temporal NOT IN ('CURRENT','PAST','PLANNED','TEMPORARY'))
  THEN
    RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023';
  END IF;
  FOR i IN 1..item_count LOOP
    PERFORM public.assert_canonical_memory_shape_v1(p_types[i], p_contents[i], 'USER_STATED', 0.80, p_importances[i], 'ACTIVE', p_expires_at[i]);
    IF p_types[i] NOT IN ('STABLE_PREFERENCE','PERSONAL_FACT','GOAL','DECISION_COMMITMENT','RELATIONSHIP_CONTEXT','TEMPORARY_STATE')
       OR char_length(p_contents[i]) > 280
       OR ((p_types[i] = 'TEMPORARY_STATE') <> (p_temporals[i] = 'TEMPORARY'))
       OR ((p_types[i] = 'TEMPORARY_STATE') <> (p_expires_at[i] IS NOT NULL))
       OR (p_expires_at[i] IS NOT NULL AND p_expires_at[i] > CURRENT_TIMESTAMP + interval '15 days')
       OR p_subjects[i] IS NULL OR p_subjects[i] NOT IN ('SELF','OTHER')
       -- The user's own fact never carries a person label; someone else's always does, is never slotted and never temporary.
       OR (p_subjects[i] = 'SELF' AND (p_person_names[i] IS NOT NULL OR p_person_relations[i] IS NOT NULL))
       OR (p_subjects[i] = 'OTHER' AND (p_person_names[i] IS NULL AND p_person_relations[i] IS NULL))
       OR (p_subjects[i] = 'OTHER' AND (p_slots[i] IS NOT NULL OR p_temporals[i] = 'TEMPORARY'))
       OR char_length(btrim(coalesce(p_person_names[i], 'x'))) NOT BETWEEN 1 AND 40
       OR char_length(btrim(coalesce(p_person_relations[i], 'x'))) NOT BETWEEN 1 AND 40
    THEN
      RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023';
    END IF;
  END LOOP;
  FOR i IN 1..correct_count LOOP
    PERFORM public.assert_canonical_memory_shape_v1(p_correct_types[i], p_correct_contents[i], 'USER_STATED', 0.80, p_correct_importances[i], 'ACTIVE', NULL);
    IF p_correct_types[i] NOT IN ('STABLE_PREFERENCE','PERSONAL_FACT','GOAL','DECISION_COMMITMENT','RELATIONSHIP_CONTEXT')
       OR char_length(p_correct_contents[i]) > 280 OR p_correct_temporals[i] = 'TEMPORARY' THEN
      RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023';
    END IF;
  END LOOP;

  SELECT * INTO execution_row FROM public.post_response_intelligence_executions
   WHERE id = p_execution_id AND state = 'RUNNING' FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (
       SELECT 1 FROM public.post_response_intelligence_effects f
        WHERE f.execution_id = p_execution_id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'CLAIMED') THEN
    RETURN 'NO_OP';
  END IF;

  PERFORM public.memory_equivalence_lock_v1(execution_row.user_id);
  command_turn := EXISTS (SELECT 1 FROM public.memory_control_commands c
                           WHERE c.source_turn_id = execution_row.source_turn_id AND c.user_id = execution_row.user_id);
  SELECT * INTO source_row FROM public.conversation_turns t
   WHERE t.id = execution_row.source_turn_id AND t.user_id = execution_row.user_id;
  -- S8B-03 (0186, §4.9.3): the turn's voice source decides the source, the score and the operations, read here and never
  -- taken from the caller. HIGH adds and changes with full lineage and never forgets; MEDIUM adds about the user and
  -- restates, and never writes about someone else or changes anything; LOW only indexes earlier Memories. A person
  -- label containing a word heard below T_HIGH is refused (E11); when those words are no longer known (the
  -- recording was deleted or expired), no label is accepted. A typed confirmation comes only from typed words.
  SELECT vs.asr_confidence_band INTO v_band FROM public.conversation_turn_voice_sources vs
   WHERE vs.turn_id = source_row.id AND vs.user_id = execution_row.user_id;
  IF FOUND THEN
    v_source := 'MACHINE_ASR';
    v_confidence := voice_private.machine_asr_memory_confidence_v1(v_band);
    SELECT n.uncertain_tokens INTO v_uncertain FROM voice_private.note_transcriptions n
      JOIN voice_private.recordings r ON r.id = n.recording_id
     WHERE n.committed_turn_id = source_row.id AND n.user_id = execution_row.user_id AND r.recording_state = 'STORED';
    v_tokens_known := FOUND;
    v_uncertain := coalesce(v_uncertain, '{}');
    IF forget_count > 0 OR confirmed_count > 0
       OR (v_confidence IS NULL AND (item_count > 0 OR correct_count > 0 OR reaffirmed_count > 0 OR ended_count > 0))
       OR (v_band = 'MEDIUM' AND (correct_count > 0 OR ended_count > 0 OR 'OTHER' = ANY (coalesce(p_subjects, '{}'))))
       OR (NOT v_tokens_known AND 'OTHER' = ANY (coalesce(p_subjects, '{}')))
       OR EXISTS (SELECT 1 FROM unnest(coalesce(p_person_names, '{}') || coalesce(p_person_relations, '{}')) l(label),
                         regexp_split_to_table(public.memory_equivalence_key_v1(l.label), ' ') w(word)
                   WHERE l.label IS NOT NULL AND w.word <> ''
                     AND w.word IN (SELECT public.memory_equivalence_key_v1(u.token) FROM unnest(v_uncertain) u(token)))
    THEN
      RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023';
    END IF;
  END IF;

  -- CTKL-01 (0223): an operation acts on a Memory only when the Memory's ORIGIN precedes this turn in the person's own
  -- source-event order (memory_origin_precedes_turn_v1), never by when the Memory was acquired: a Memory an earlier
  -- message produced late, after this turn was already written, is still earlier knowledge this message may change.
  -- (a) Forget and correct first, so nothing this same message proposes can bring the withdrawn words back.
  IF NOT command_turn THEN
    FOREACH target IN ARRAY coalesce(p_forget_memory_ids, '{}') LOOP
      SELECT * INTO target_row FROM public.memories m
       WHERE m.id = target AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
         AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT') AND public.memory_origin_precedes_turn_v1(execution_row.user_id, m.id, source_row.id, source_row.created_at)
       FOR UPDATE;
      CONTINUE WHEN NOT FOUND;
      IF NOT history_open THEN PERFORM public.historical_capture_begin_v1(execution_row.user_id, execution_row.session_id, true); history_open := true; END IF;
      command_id := gen_random_uuid();
      INSERT INTO public.background_memory_commands (id, user_id, session_id, source_turn_id, execution_id, kind, target_memory_id)
        VALUES (command_id, execution_row.user_id, execution_row.session_id, source_row.id, execution_row.id, 'FORGET', target);
      PERFORM 1 FROM public.server_mark_memory_deleted_v1(execution_row.user_id, target);
      new_key := public.memory_equivalence_key_v1(target_row.content);
      retired_keys := retired_keys || new_key;
      FOR copy_id IN SELECT m.id FROM public.memories m
                      WHERE m.user_id = execution_row.user_id AND m.status = 'ACTIVE' AND m.id <> target
                        AND public.memory_equivalence_key_v1(m.content) = new_key ORDER BY m.id LOOP
        PERFORM public.memory_dispose_equivalent_v1(execution_row.user_id, copy_id, command_id, target, 'FORGOTTEN');
      END LOOP;
      retired_ids := retired_ids || target;
    END LOOP;
    FOR i IN 1..correct_count LOOP
      SELECT * INTO target_row FROM public.memories m
       WHERE m.id = p_correct_memory_ids[i] AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
         AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT') AND public.memory_origin_precedes_turn_v1(execution_row.user_id, m.id, source_row.id, source_row.created_at)
       FOR UPDATE;
      CONTINUE WHEN NOT FOUND;
      target_subject := public.memory_subject_v1(execution_row.user_id, target_row.id);
      CONTINUE WHEN target_subject IS NULL OR (target_subject = 'OTHER' AND p_correct_slots[i] IS NOT NULL);
      IF NOT history_open THEN PERFORM public.historical_capture_begin_v1(execution_row.user_id, execution_row.session_id, true); history_open := true; END IF;
      command_id := gen_random_uuid();
      SELECT * INTO created FROM public.server_supersede_memory_v1(execution_row.user_id, target_row.id, p_correct_new_ids[i],
        p_correct_types[i], p_correct_contents[i], v_source, v_confidence, p_correct_importances[i], 'ACTIVE', NULL);
      CONTINUE WHEN created.id IS NULL;
      INSERT INTO public.background_memory_commands (id, user_id, session_id, source_turn_id, execution_id, kind, target_memory_id, new_memory_id)
        VALUES (command_id, execution_row.user_id, execution_row.session_id, source_row.id, execution_row.id, 'CORRECT', target_row.id, created.id);
      INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id)
        VALUES (created.id, execution_row.user_id, target_subject,
                CASE target_subject WHEN 'SELF' THEN 'MODEL_ASSISTED_CAPTURE' ELSE 'MODEL_ASSISTED_RELATION_CAPTURE' END, execution_row.id);
      SELECT * INTO label_row FROM public.memory_person_labels l WHERE l.memory_id = target_row.id AND l.user_id = execution_row.user_id;
      IF FOUND THEN
        INSERT INTO public.memory_person_labels (memory_id, user_id, person_name, person_relation, execution_id)
          VALUES (created.id, execution_row.user_id, label_row.person_name, label_row.person_relation, execution_row.id);
      END IF;
      INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, slot, temporal)
        VALUES (created.id, execution_row.user_id, true, p_correct_slots[i], p_correct_temporals[i]);
      new_key := public.memory_equivalence_key_v1(target_row.content);
      retired_keys := retired_keys || new_key;
      FOR copy_id IN SELECT m.id FROM public.memories m
                      WHERE m.user_id = execution_row.user_id AND m.status = 'ACTIVE' AND m.id <> created.id
                        AND public.memory_equivalence_key_v1(m.content) = new_key ORDER BY m.id LOOP
        PERFORM public.memory_dispose_equivalent_v1(execution_row.user_id, copy_id, command_id, created.id, 'CORRECTED');
      END LOOP;
      created_ids := created_ids || created.id;
      retired_ids := retired_ids || target_row.id;
    END LOOP;
  END IF;

  -- (b) New atomic Memories.
  FOR i IN 1..item_count LOOP
    EXIT WHEN command_turn;
    new_key := public.memory_equivalence_key_v1(btrim(p_contents[i]));
    CONTINUE WHEN new_key = ANY (retired_keys);
    PERFORM 1 FROM public.memories m
      WHERE m.user_id = execution_row.user_id AND m.type = p_types[i] AND m.status = 'ACTIVE'
        AND public.memory_equivalence_key_v1(m.content) = new_key
      ORDER BY m.id FOR UPDATE;
    -- 0152 SUPERSEDED_BY_LATER_COMMAND, as 0171 / 0172 ...
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.memory_control_commands c
        JOIN public.conversation_turns later ON later.id = c.source_turn_id
        JOIN public.memories m ON m.user_id = c.user_id
          AND (m.id = c.target_memory_id
               OR m.id IN (SELECT d.memory_id FROM public.memory_equivalence_dispositions d
                            WHERE d.command_id = c.id AND d.disposition IN ('FORGOTTEN','DISABLED','CORRECTED')))
       WHERE c.user_id = execution_row.user_id
         AND c.outcome IN ('FORGOTTEN','DISABLED','CORRECTED','CORRECTED_TO_EXISTING')
         AND m.type = p_types[i] AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (later.created_at, later.id) > (source_row.created_at, source_row.id));
    -- ... and the same for a later background forget / correct: an older message never brings its words back.
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.background_memory_commands c
        JOIN public.conversation_turns later ON later.id = c.source_turn_id
        JOIN public.memories m ON m.user_id = c.user_id AND m.id = c.target_memory_id
       WHERE c.user_id = execution_row.user_id
         AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (later.created_at, later.id) > (source_row.created_at, source_row.id));
    IF p_subjects[i] = 'SELF' THEN
      SELECT m.id INTO equivalent_id FROM public.memories m
       WHERE m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
         AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
         AND public.memory_equivalence_key_v1(m.content) = new_key
         AND coalesce(public.memory_subject_v1(execution_row.user_id, m.id), 'SELF') = 'SELF'
       ORDER BY m.created_at, m.id LIMIT 1;
      IF equivalent_id IS NOT NULL THEN
        IF NOT equivalent_id = ANY (restate_ids || coalesce(p_ended_memory_ids, '{}')) THEN restate_ids := restate_ids || equivalent_id; END IF;
        CONTINUE;
      END IF;
    ELSE
      CONTINUE WHEN EXISTS (
        SELECT 1 FROM public.memories m
         WHERE m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
           AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
           AND public.memory_equivalence_key_v1(m.content) = new_key);
    END IF;
    IF NOT history_open THEN PERFORM public.historical_capture_begin_v1(execution_row.user_id, execution_row.session_id, true); history_open := true; END IF;
    SELECT * INTO created FROM public.server_create_memory_v1(execution_row.user_id, p_memory_ids[i], p_types[i], p_contents[i],
      v_source, v_confidence, p_importances[i], 'ACTIVE', p_expires_at[i]);
    INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id)
      VALUES (created.id, execution_row.user_id, p_subjects[i],
              CASE p_subjects[i] WHEN 'SELF' THEN 'MODEL_ASSISTED_CAPTURE' ELSE 'MODEL_ASSISTED_RELATION_CAPTURE' END, execution_row.id);
    IF p_subjects[i] = 'OTHER' THEN
      INSERT INTO public.memory_person_labels (memory_id, user_id, person_name, person_relation, execution_id)
        VALUES (created.id, execution_row.user_id, nullif(btrim(p_person_names[i]), ''), nullif(btrim(p_person_relations[i]), ''), execution_row.id);
    END IF;
    INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, slot, temporal)
      VALUES (created.id, execution_row.user_id, true, p_slots[i], p_temporals[i]);
    created_ids := created_ids || created.id;
  END LOOP;

  -- (c) Backfill index, exactly as 0172.
  FOR i IN 1..index_count LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM public.memories m
       WHERE m.id = p_index_memory_ids[i] AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
         AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP) AND m.type <> 'INTERACTION_PREFERENCE');
    INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal)
      VALUES (p_index_memory_ids[i], execution_row.user_id, true, p_index_slots[i], p_index_temporals[i])
      ON CONFLICT (memory_id) DO UPDATE SET semantic_indexed = true, slot = EXCLUDED.slot, temporal = EXCLUDED.temporal
        WHERE NOT p.semantic_indexed;
    CONTINUE WHEN NOT FOUND;
    indexed_ids := indexed_ids || p_index_memory_ids[i];
  END LOOP;

  INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term)
    SELECT DISTINCT t.memory_id, execution_row.user_id, t.term
      FROM unnest(coalesce(p_term_memory_ids, '{}'), coalesce(p_terms, '{}')) AS t(memory_id, term)
     WHERE t.memory_id = ANY (created_ids || indexed_ids)
    ON CONFLICT DO NOTHING;
  IF EXISTS (SELECT 1 FROM public.memory_retrieval_terms t WHERE t.memory_id = ANY (created_ids || indexed_ids)
              GROUP BY t.memory_id HAVING count(*) > 64) THEN
    RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023';
  END IF;

  -- (d) The living state, SELF and OTHER alike: the owner's ACTIVE, unexpired Memory whose origin precedes this message, never
  --     moved by a message older than its last statement. A Memory forgotten or corrected since the read is skipped.
  IF NOT command_turn THEN
    FOREACH target IN ARRAY coalesce(p_ended_memory_ids, '{}') LOOP
      CONTINUE WHEN NOT EXISTS (
        SELECT 1 FROM public.memories m
         WHERE m.id = target AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
           AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
           AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT')
           AND public.memory_origin_precedes_turn_v1(execution_row.user_id, m.id, source_row.id, source_row.created_at)
           AND public.memory_subject_v1(execution_row.user_id, m.id) IN ('SELF','OTHER'));
      INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal, ended_at, ended_execution_id)
        VALUES (target, execution_row.user_id, false, NULL, 'PAST', CURRENT_TIMESTAMP, execution_row.id)
        ON CONFLICT (memory_id) DO UPDATE SET temporal = 'PAST', ended_at = CURRENT_TIMESTAMP, ended_execution_id = execution_row.id
          WHERE p.ended_at IS NULL AND (p.last_stated_at IS NULL OR p.last_stated_at < source_row.created_at);
      CONTINUE WHEN NOT FOUND;
      updated_ids := updated_ids || target;
    END LOOP;
    -- S8B-03 (0186, E9, M-03): an item the typed message explicitly confirms gains its typed confirmation and counts as a
    -- restatement. Its source, score and words never change; only an earlier MACHINE_ASR Memory qualifies.
    FOREACH target IN ARRAY coalesce(p_confirmed_memory_ids, '{}') LOOP
      CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.memories m
                                 WHERE m.id = target AND m.user_id = execution_row.user_id AND public.memory_origin_precedes_turn_v1(execution_row.user_id, m.id, source_row.id, source_row.created_at));
      CONTINUE WHEN NOT public.record_memory_typed_confirmation_v1(execution_row.user_id, target, source_row.id,
                                                                  'MODEL_ASSISTED_CONFIRMATION', NULL, execution_row.id);
      confirmed_ids := confirmed_ids || target;
      IF NOT target = ANY (restate_ids) THEN restate_ids := restate_ids || target; END IF;
    END LOOP;
    FOREACH target IN ARRAY restate_ids LOOP
      CONTINUE WHEN target = ANY (updated_ids) OR NOT EXISTS (
        SELECT 1 FROM public.memories m
         WHERE m.id = target AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
           AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
           AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT')
           AND public.memory_origin_precedes_turn_v1(execution_row.user_id, m.id, source_row.id, source_row.created_at)
           AND public.memory_subject_v1(execution_row.user_id, m.id) IN ('SELF','OTHER'));
      INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal, last_stated_at, restated_count)
        VALUES (target, execution_row.user_id, false, NULL, NULL, source_row.created_at, 1)
        ON CONFLICT (memory_id) DO UPDATE SET last_stated_at = source_row.created_at, restated_count = p.restated_count + 1
          WHERE p.ended_at IS NULL AND (p.last_stated_at IS NULL OR p.last_stated_at < source_row.created_at);
      CONTINUE WHEN NOT FOUND;
      updated_ids := updated_ids || target;
    END LOOP;
  END IF;
  updated_ids := updated_ids || ARRAY(SELECT c FROM unnest(confirmed_ids) c WHERE NOT c = ANY (updated_ids));

  DELETE FROM public.memory_retrieval_terms t USING public.memories m
   WHERE t.memory_id = m.id AND t.user_id = m.user_id AND m.user_id = execution_row.user_id
     AND m.expires_at IS NOT NULL AND m.expires_at <= CURRENT_TIMESTAMP;
  DELETE FROM public.memory_retrieval_profiles p USING public.memories m
   WHERE p.memory_id = m.id AND p.user_id = m.user_id AND m.user_id = execution_row.user_id
     AND m.expires_at IS NOT NULL AND m.expires_at <= CURRENT_TIMESTAMP;

  -- CTKL-01 (0223): every operation the provider proposed on an earlier Memory (forget, correct, ended, typed confirmation,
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
   WHERE execution_id = p_execution_id AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND state = 'CLAIMED';
  IF NOT FOUND THEN RAISE EXCEPTION 'UNDERSTANDING_CAPTURE_COMPLETION_LOST' USING ERRCODE='55000'; END IF;
  RETURN 'COMPLETED';
END;$$;

-- Forward-replaced from 0186_s8b_03_personal_voice_notes_v1.sql (substitution "known-memories-source-order" in database/ctkl-01-0223-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.background_known_memories_v2(p_source_turn_id uuid, p_limit integer)
RETURNS TABLE(memory_id uuid, type text, content text, subject text, person_name text, person_relation text,
  temporal text, ended boolean, terms text[], source text, confirmed_by_typing boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE owner_id uuid;
  source_row public.conversation_turns;
BEGIN
  IF p_source_turn_id IS NULL OR p_limit IS NULL OR p_limit < 0 THEN
    RAISE EXCEPTION 'INVALID_UNDERSTANDING_STATE_REQUEST' USING ERRCODE='22023';
  END IF;
  SELECT e.user_id INTO owner_id FROM public.post_response_intelligence_executions e
   WHERE e.source_turn_id = p_source_turn_id AND e.state = 'RUNNING';
  IF owner_id IS NULL THEN
    RAISE EXCEPTION 'UNDERSTANDING_EXECUTION_NOT_ASSOCIATED' USING ERRCODE='42501';
  END IF;
  -- CTKL-01 (0223): the source turn whose order decides what this read offers - exactly the set the capture may act on.
  SELECT * INTO source_row FROM public.conversation_turns t WHERE t.id = p_source_turn_id AND t.user_id = owner_id;
  RETURN QUERY
    SELECT m.id, m.type, m.content, coalesce(a.subject, 'UNATTRIBUTED'), l.person_name, l.person_relation,
           p.temporal, p.ended_at IS NOT NULL,
           ARRAY(SELECT t.term FROM public.memory_retrieval_terms t WHERE t.memory_id = m.id AND t.user_id = m.user_id ORDER BY t.term),
           -- S8B-03 (0186, E5): the source reaches the model, and so does a typed confirmation of a MACHINE_ASR item.
           m.source,
           EXISTS (SELECT 1 FROM public.memory_typed_confirmations c WHERE c.memory_id = m.id AND c.user_id = m.user_id)
      FROM public.memories m
      LEFT JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
      LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
      LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id AND l.user_id = m.user_id
     WHERE m.user_id = owner_id AND m.status = 'ACTIVE'
       AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
       AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT')
       AND public.memory_origin_precedes_turn_v1(owner_id, m.id, source_row.id, source_row.created_at)
     ORDER BY
       CASE WHEN p.ended_at IS NOT NULL OR p.temporal = 'PAST' THEN 6
            WHEN a.subject = 'OTHER' OR m.type = 'RELATIONSHIP_CONTEXT' THEN 0
            WHEN a.subject = 'SELF' AND p.slot IS NOT NULL AND p.temporal = 'CURRENT' THEN 1
            WHEN m.type = 'GOAL' THEN 2
            WHEN m.type IN ('TEMPORARY_STATE','DECISION_COMMITMENT') OR p.temporal IN ('PLANNED','TEMPORARY') THEN 3
            WHEN a.subject IS NULL THEN 5
            ELSE 4 END,
       coalesce(p.last_stated_at, m.created_at) DESC, m.id DESC
     LIMIT least(p_limit, 40);
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. OWNERSHIP AND LEAST PRIVILEGE: the four new functions are internal (owner postgres, no role executes them). The two
--    replaced functions keep their owner and ACL (CREATE OR REPLACE); the deploy guard proves both.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION public.memory_source_origin_v1(uuid,uuid) OWNER TO postgres;
ALTER FUNCTION public.memory_origin_precedes_turn_v1(uuid,uuid,uuid,timestamptz) OWNER TO postgres;
ALTER FUNCTION public.post_response_personal_capture_result_valid_v4(jsonb) OWNER TO postgres;
ALTER FUNCTION public.post_response_personal_capture_skipped_result_valid_v1(jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION
  public.memory_source_origin_v1(uuid,uuid),
  public.memory_origin_precedes_turn_v1(uuid,uuid,uuid,timestamptz),
  public.post_response_personal_capture_result_valid_v4(jsonb),
  public.post_response_personal_capture_skipped_result_valid_v1(jsonb)
FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  capture constant regprocedure := 'public.complete_post_response_personal_capture_v4(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[])';
  known constant regprocedure := 'public.background_known_memories_v2(uuid,integer)';
  internal constant regprocedure[] := ARRAY[
    'public.memory_source_origin_v1(uuid,uuid)'::regprocedure,
    'public.memory_origin_precedes_turn_v1(uuid,uuid,uuid,timestamp with time zone)'::regprocedure,
    'public.post_response_personal_capture_result_valid_v4(jsonb)'::regprocedure,
    'public.post_response_personal_capture_skipped_result_valid_v1(jsonb)'::regprocedure];
  f regprocedure;
  capture_src text;
  known_src text;
BEGIN
  -- The two replaced functions: 0186's posture, the server channel only.
  FOREACH f IN ARRAY ARRAY[capture, known] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_proc p
                    WHERE p.oid = f AND pg_get_userbyid(p.proowner) = 'postgres' AND p.prosecdef
                      AND p.proconfig = ARRAY['search_path=""'] AND p.proacl IS NOT NULL
                      AND p.provolatile = CASE WHEN f = capture THEN 'v' ELSE 's' END)
       OR NOT has_function_privilege('service_role', f, 'EXECUTE')
       OR has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE')
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = f AND a.grantee = 0) THEN
      RAISE EXCEPTION '0223: % lost 0186''s posture or grants', f;
    END IF;
  END LOOP;
  -- The four internals: owner postgres, invoker rights, search_path empty, no role and not PUBLIC.
  FOREACH f IN ARRAY internal LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_proc p
                    WHERE p.oid = f AND pg_get_userbyid(p.proowner) = 'postgres' AND NOT p.prosecdef
                      AND p.proconfig = ARRAY['search_path=""'] AND p.proacl IS NOT NULL)
       OR has_function_privilege('service_role', f, 'EXECUTE') OR has_function_privilege('anon', f, 'EXECUTE')
       OR has_function_privilege('authenticated', f, 'EXECUTE')
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = f AND a.grantee = 0) THEN
      RAISE EXCEPTION '0223: the internal % must be owner-only', f;
    END IF;
  END LOOP;
  -- The rule is the ONE helper in both places: no acquisition-time guard is left, five write checks and one read filter.
  SELECT p.prosrc INTO capture_src FROM pg_proc p WHERE p.oid = capture;
  SELECT p.prosrc INTO known_src FROM pg_proc p WHERE p.oid = known;
  IF position('m.created_at < source_row.created_at' IN capture_src) > 0
     OR (SELECT count(*) FROM regexp_matches(capture_src, 'public\.memory_origin_precedes_turn_v1\(execution_row\.user_id, m\.id, source_row\.id, source_row\.created_at\)', 'g')) <> 5
     OR (SELECT count(*) FROM regexp_matches(known_src, 'public\.memory_origin_precedes_turn_v1\(owner_id, m\.id, source_row\.id, source_row\.created_at\)', 'g')) <> 1
     OR position('CTKL-01 (0223)' IN capture_src) = 0 OR position('CTKL-01 (0223)' IN known_src) = 0 THEN
    RAISE EXCEPTION '0223: the capture and the read must both apply exactly the source-order rule';
  END IF;
  -- No other function applies the rule or reads the origin (the two callers and the rule itself only).
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
                AND p.prosrc ~ 'memory_origin_precedes_turn_v1\(' AND p.oid NOT IN (capture, known))
     OR EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
                AND p.prosrc ~ 'memory_source_origin_v1\('
                AND p.oid <> 'public.memory_origin_precedes_turn_v1(uuid,uuid,uuid,timestamp with time zone)'::regprocedure) THEN
    RAISE EXCEPTION '0223: the source-order rule has exactly two callers';
  END IF;
  -- The effect CHECK admits the two new shapes and still every earlier one.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint c
                  WHERE c.conrelid = 'public.post_response_intelligence_effects'::regclass
                    AND c.conname = 'post_response_intelligence_effects_understanding_result_check'
                    AND pg_get_constraintdef(c.oid) ~ 'post_response_personal_capture_skipped_result_valid_v1\(result_payload\)'
                    AND pg_get_constraintdef(c.oid) ~ 'post_response_personal_capture_result_valid_v2\(result_payload\).*post_response_personal_capture_result_valid_v3\(result_payload\).*post_response_personal_capture_result_valid_v4\(result_payload\)') THEN
    RAISE EXCEPTION '0223: the understanding effect CHECK must admit the skipped shapes beside the earlier ones';
  END IF;
END$$;

COMMIT;
