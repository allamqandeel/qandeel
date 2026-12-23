-- 0295 - ISR-01 ARC 2 / Stage 5 (Checkpoint A, Product Owner authorization of the focused correction, 2026-12-23): a correction
--        the person stated is not lost behind a question nobody answered.
--
-- WHY. The capture of a message (0171 .. 0291) leaves every forget, correction and ending of that message to the foreground when
-- the message has a Memory command. Since 0293 a reply may OPEN such a command: it asks the person to confirm a correction and
-- changes nothing yet. When the person simply goes on, nothing was corrected by anyone, and the old statement stayed current.
--
-- WHAT THIS DOES (counted edits of the live text; everything else is byte for byte what it was)
--   1. public.complete_post_response_personal_capture_write_v8: a command that only ASKED (CLARIFICATION_REQUIRED,
--      SUBJECT_CLARIFICATION_REQUIRED) no longer withholds the corrections, endings and restatements of its message.
--   2. public.background_turn_commands_v1: a correction that was only asked about is not reported as one already carried out.
--
-- WHAT STAYS
--   * A command that was carried out, declined or not heard clearly: the message's changes are the foreground's alone, as before.
--   * FORGETTING: the capture carries out no forget on a message with ANY command. A forget or a stop awaiting the person's yes
--     still changes nothing, and what it names (and every equal copy) is not corrected meanwhile, so that the yes still reaches it.
--   * Ownership, the order of messages, the voice bands, consent, epochs, the fence, the lineage: not touched.

CREATE FUNCTION pg_temp.isr01_0295_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR01_0295 % anchor found % times: %', p_function, v_n, e ->> 'from'; END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

SELECT pg_temp.isr01_0295_edit(p.oid::regprocedure, pg_catalog.jsonb_build_array(
  pg_catalog.jsonb_build_object('from', E'  command_turn boolean;\n',
    'to', E'  command_turn boolean;\n  -- ISR-01 0295: any command of the turn, and the words of what a forget or a stop is still asking the person about.\n'
       || E'  command_open boolean;\n  asked_keys text[];\n'),
  pg_catalog.jsonb_build_object(
    'from', E'  command_turn := EXISTS (SELECT 1 FROM public.memory_control_commands c\n'
         || E'                           WHERE c.source_turn_id = execution_row.source_turn_id AND c.user_id = execution_row.user_id);\n',
    'to', E'  command_open := EXISTS (SELECT 1 FROM public.memory_control_commands c\n'
       || E'                           WHERE c.source_turn_id = execution_row.source_turn_id AND c.user_id = execution_row.user_id);\n'
       || E'  -- ISR-01 0295: a command that only asked has carried nothing out, so it withholds no correction the person stated.\n'
       || E'  command_turn := EXISTS (SELECT 1 FROM public.memory_control_commands c\n'
       || E'                           WHERE c.source_turn_id = execution_row.source_turn_id AND c.user_id = execution_row.user_id\n'
       || E'                             AND c.outcome NOT IN (''CLARIFICATION_REQUIRED'', ''SUBJECT_CLARIFICATION_REQUIRED''));\n'
       || E'  asked_keys := ARRAY(SELECT DISTINCT public.memory_equivalence_key_v1(m.content) FROM public.memory_control_commands c\n'
       || E'                        JOIN public.memories m ON m.user_id = c.user_id AND m.id = ANY (c.candidate_memory_ids)\n'
       || E'                       WHERE c.source_turn_id = execution_row.source_turn_id AND c.user_id = execution_row.user_id\n'
       || E'                         AND c.kind IN (''FORGET'', ''DISABLE''));\n'),
  pg_catalog.jsonb_build_object(
    'from', E'    FOREACH target IN ARRAY coalesce(p_forget_memory_ids, ''{}'') LOOP\n',
    'to', E'    FOREACH target IN ARRAY CASE WHEN command_open THEN ''{}''::uuid[] ELSE coalesce(p_forget_memory_ids, ''{}'') END LOOP\n'),
  pg_catalog.jsonb_build_object(
    'from', E'      CONTINUE WHEN target_subject IS NULL OR (target_subject = ''OTHER'' AND p_correct_slots[i] IS NOT NULL);\n',
    'to', E'      CONTINUE WHEN target_subject IS NULL OR (target_subject = ''OTHER'' AND p_correct_slots[i] IS NOT NULL);\n'
       || E'      CONTINUE WHEN public.memory_equivalence_key_v1(target_row.content) = ANY (asked_keys);\n')))
  FROM pg_catalog.pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'complete_post_response_personal_capture_write_v8';

SELECT pg_temp.isr01_0295_edit('public.background_turn_commands_v1(uuid)', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
  'from', E'WHERE c.source_turn_id = p_source_turn_id AND c.user_id = v_owner),\n',
  'to', E'WHERE c.source_turn_id = p_source_turn_id AND c.user_id = v_owner\n'
     || E'       -- ISR-01 0295: a correction the person was only asked about has not been carried out.\n'
     || E'       AND NOT (c.kind = ''CORRECT'' AND c.outcome IN (''CLARIFICATION_REQUIRED'', ''SUBJECT_CLARIFICATION_REQUIRED''))),\n')));
