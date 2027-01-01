-- R3 WP4-B: a message that answers the open question AND asks for something else is two requests. Approved by the Product Owner on 2027-01-01
-- (docs/final-roadmap/ANDEEL_R3_WP4B_FORGETTING_CORRECTION_AND_PAID_CONTINUATION_PO_DECISION_2027-01-01.md section 2). Found in the paid check: "no, not those;
-- forget the loan" closed the first question and dropped the new request, because a message could hold one Memory command only.
-- Now it can hold one answer and one request of its own, each its own command. The new request only asks: what it names is changed when a later message
-- confirms it, and the answer to the first is never an answer to it. No row is changed. Forward only.

ALTER TABLE public.memory_control_commands DROP CONSTRAINT memory_control_commands_source_turn_key;
CREATE UNIQUE INDEX memory_control_commands_source_turn_request_key ON public.memory_control_commands (source_turn_id) WHERE answers_command_id IS NULL;
CREATE UNIQUE INDEX memory_control_commands_source_turn_answer_key ON public.memory_control_commands (source_turn_id) WHERE answers_command_id IS NOT NULL;

CREATE FUNCTION pg_temp.r3_0332_edit(p_function regprocedure, p_from text, p_to text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_text text := replace(pg_catalog.pg_get_functiondef(p_function), E'\r\n', E'\n');
  v_from text := replace(p_from, E'\r\n', E'\n');
BEGIN
  IF length(v_text) - length(replace(v_text, v_from, '')) <> length(v_from) THEN RAISE EXCEPTION '0332 cannot find its place in %', p_function; END IF;
  EXECUTE replace(v_text, v_from, p_to);
END$$;

-- Beside an answer that settled its question, never beside one that is still being asked or was not heard: one question is open at a time.
SELECT pg_temp.r3_0332_edit('public.server_open_memory_confirmation_v1(uuid, uuid, text, text, uuid[], text)'::regprocedure,
  $e$WHERE c.source_turn_id = p_source_turn_id) THEN RETURN 'ALREADY_RECORDED'$e$,
  $e$WHERE c.source_turn_id = p_source_turn_id
              AND (c.answers_command_id IS NULL OR c.outcome IN ('CLARIFICATION_REQUIRED', 'SUBJECT_CLARIFICATION_REQUIRED', 'NOT_HEARD_CLEARLY'))) THEN RETURN 'ALREADY_RECORDED'$e$);

-- What the message did stands before what it only asked.
SELECT pg_temp.r3_0332_edit('public.background_turn_commands_v1(uuid)'::regprocedure,
  $e$AND NOT (c.kind = 'CORRECT' AND c.outcome IN ('CLARIFICATION_REQUIRED', 'SUBJECT_CLARIFICATION_REQUIRED'))),$e$,
  $e$AND NOT (c.kind = 'CORRECT' AND c.outcome IN ('CLARIFICATION_REQUIRED', 'SUBJECT_CLARIFICATION_REQUIRED'))
     ORDER BY (c.answers_command_id IS NULL) LIMIT 1),$e$);
-- The history takes its place in the conversation from the command that changed a Memory.
SELECT pg_temp.r3_0332_edit('public.history_material_in_session_v1()'::regprocedure,
  $e$AND c.session_id = NEW.session_id;$e$,
  $e$AND c.session_id = NEW.session_id
   ORDER BY (c.target_memory_id IS NULL AND c.result_memory_id IS NULL), (c.answers_command_id IS NULL) LIMIT 1;$e$);

NOTIFY pgrst, 'reload schema';
