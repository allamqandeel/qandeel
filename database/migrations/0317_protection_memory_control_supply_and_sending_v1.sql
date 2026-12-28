-- 0317 - Protection & Memory Control Completion, parts 2 and 3 (PO authorization of 2026-12-28; local; QAN-BL-INTEL-47, QAN-BL-INTEL-52 a to c).
--
-- 1. THE SENDING CHECK. The person's permission has a number already: consent_heads.epoch, raised in the same transaction as every withdrawal, pause, erasure,
--    deletion and confirmed forgetting (0235, 0236, 0249). A request carries the number its material was read under; the call that records the attempt (which every
--    request already makes last before it is sent) compares it under the person's lock, and so does the call that settles it. So for one person a change and a
--    sending have one order: a change that committed first refuses the sending, and one that commits after it finds an attempt on record, whose answer is refused.
--    What was sent cannot be recalled.
-- 2. THE FORGET SEARCH never gives what stands in a deleted conversation, nor what was said while analysis was not permitted - but for the request itself, which is
--    the person's own act. A message it may not give does not hold it open: it stays withheld, whole.
-- 3. AFTER A WITHDRAWAL, a reply or an opening of ANDEEL's reaches a model only when the record shows that it was given no stored knowledge. The person's own
--    messages stay. And a spoken exchange that a deletion or a forgetting cut through stays withheld.
--
-- No text is judged, no score, no request to a model, no new recurring work. Local only.

CREATE FUNCTION pg_temp.pmc_0317_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(v_edit ->> 'from', E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0317: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, replace(v_edit ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_definition;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE SENDING CHECK
-- ---------------------------------------------------------------------------------------------------------------------

-- Does what was read under p_epoch still stand? Without one: under the number its message was stamped with (0235; no stamp is the first), or, for the reading of a
-- message, the number that reading began under (0298), as the write fence asks it. What only gives (a grant, a resumption) takes nothing away.
CREATE FUNCTION cognition_private.knowledge_stands_v1(p_user_id uuid, p_epoch bigint, p_turn_id uuid, p_head bigint) RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH given AS (SELECT coalesce(p_epoch, (SELECT e.epoch FROM cognition_private.evidence_epochs e WHERE e.evidence_id = p_turn_id AND e.user_id = p_user_id), 1) AS epoch)
  SELECT g.epoch = p_head
      OR NOT EXISTS (SELECT 1 FROM cognition_private.consent_events v WHERE v.user_id = p_user_id AND v.epoch_after > g.epoch AND v.act NOT IN ('GRANT', 'RESUME'))
      OR (p_epoch IS NULL AND cognition_private.begun_after_forgetting_v1(p_user_id, p_turn_id, g.epoch, p_head))
    FROM given g
$$;

-- The number in force, read under the person's lock and held to the end of the transaction (shared: only a change waits for it, and it waits for a change).
CREATE FUNCTION cognition_private.lock_knowledge_epoch_v1(p_user_id uuid) RETURNS bigint LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_epoch bigint;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(cognition_private.person_lock_key_v1(p_user_id));
  SELECT h.epoch INTO v_epoch FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  RETURN coalesce(v_epoch, 1);
END$$;

-- As begin_ai_provider_call_v1, for a request that may carry what is known of the person. Refused, no attempt is recorded, and none may be made.
CREATE FUNCTION public.begin_ai_provider_call_v4(p_call_id uuid, p_user_id uuid, p_session_id uuid, p_source_turn_id uuid, p_provider text, p_requested_model text,
  p_operation text, p_feature_family text, p_processing_path text, p_knowledge_epoch bigint)
RETURNS TABLE (begin_outcome text, attempt_number integer, knowledge_epoch bigint) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_head bigint;
BEGIN
  IF p_user_id IS NULL OR p_knowledge_epoch < 1 THEN RAISE EXCEPTION 'INVALID_PROVIDER_CALL' USING ERRCODE = '22023'; END IF;
  v_head := cognition_private.lock_knowledge_epoch_v1(p_user_id);
  IF (p_knowledge_epoch IS NOT NULL OR p_source_turn_id IS NOT NULL) AND NOT cognition_private.knowledge_stands_v1(p_user_id, p_knowledge_epoch, p_source_turn_id, v_head) THEN
    RETURN QUERY SELECT 'KNOWLEDGE_CHANGED'::text, NULL::integer, v_head; RETURN;
  END IF;
  RETURN QUERY SELECT b.begin_outcome, b.attempt_number, v_head FROM public.begin_ai_provider_call_v1(p_call_id, p_user_id, p_session_id, p_source_turn_id, p_provider,
    p_requested_model, p_operation, p_feature_family, p_processing_path) b;
END$$;

-- As settle_ai_provider_call_v3 (what was spent is recorded whatever changed meanwhile), and whether the answer may still be used.
CREATE FUNCTION public.settle_ai_provider_call_v4(p_call_id uuid, p_user_id uuid, p_outcome text, p_usage_completeness text, p_usage jsonb, p_usage_source text,
  p_termination text, p_output_received boolean, p_knowledge_epoch bigint)
RETURNS TABLE (settle_outcome text, call_state text, rating_state text, knowledge_stands boolean, knowledge_epoch bigint) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head bigint;
  v_turn uuid;
  v_stands boolean;
BEGIN
  v_head := cognition_private.lock_knowledge_epoch_v1(p_user_id);
  SELECT c.source_turn_id INTO v_turn FROM public.ai_provider_calls c WHERE c.id = p_call_id AND c.user_id = p_user_id;
  v_stands := (p_knowledge_epoch IS NULL AND v_turn IS NULL) OR cognition_private.knowledge_stands_v1(p_user_id, p_knowledge_epoch, v_turn, v_head);
  RETURN QUERY SELECT s.settle_outcome, s.call_state, s.rating_state, v_stands, v_head FROM public.settle_ai_provider_call_v3(p_call_id, p_user_id, p_outcome, p_usage_completeness,
    p_usage, p_usage_source, p_termination, p_output_received) s;
END$$;

-- As finalize_conversation_turn_v2, for a reply that may carry what is known of the person: not saved when that changed since it was read.
CREATE FUNCTION public.finalize_conversation_turn_v3(p_session_id uuid, p_user_id uuid, p_source_turn_id uuid, p_assistant_turn_id uuid, p_content text, p_safety_disposition text,
  p_event_id uuid, p_correlation_id uuid, p_orchestration_id uuid, p_question_binding_id uuid, p_knowledge_epoch bigint)
RETURNS TABLE (user_turn jsonb, assistant_turn jsonb, changed_epoch bigint) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_head bigint;
BEGIN
  IF p_user_id IS NULL OR p_source_turn_id IS NULL THEN RAISE EXCEPTION 'INVALID_USER' USING ERRCODE = '22023'; END IF;
  v_head := cognition_private.lock_knowledge_epoch_v1(p_user_id);
  IF NOT cognition_private.knowledge_stands_v1(p_user_id, p_knowledge_epoch, p_source_turn_id, v_head) THEN
    RETURN QUERY SELECT NULL::jsonb, NULL::jsonb, v_head; RETURN;
  END IF;
  RETURN QUERY SELECT f.user_turn, f.assistant_turn, NULL::bigint FROM public.finalize_conversation_turn_v2(p_session_id, p_user_id, p_source_turn_id, p_assistant_turn_id, p_content,
    p_safety_disposition, p_event_id, p_correlation_id, p_orchestration_id, p_question_binding_id) f;
END$$;

-- The index's work, with the number it was read under (one statement: what is read and the number are of one moment).
CREATE FUNCTION public.server_read_reading_embedding_work_v2(p_embedding_model text, p_dimensions integer, p_limit integer)
RETURNS TABLE (user_id uuid, hypothesis_id uuid, embedding_text text, content_sha256 text, knowledge_epoch bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT w.user_id, w.hypothesis_id, w.embedding_text, w.content_sha256, coalesce((SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = w.user_id), 1)
    FROM public.server_read_reading_embedding_work_v1(p_embedding_model, p_dimensions, p_limit) w
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE FORGET SEARCH
-- ---------------------------------------------------------------------------------------------------------------------

-- May this message be given to a model at all? The request to forget is given although analysis was not permitted when it was made; a deleted conversation never is.
CREATE FUNCTION cognition_private.message_may_be_given_v1(p_user_id uuid, p_session_id uuid, p_turn_id uuid, p_source_turn_id uuid, p_request_turn_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT NOT EXISTS (SELECT 1 FROM cognition_private.suppression_marks s WHERE s.user_id = p_user_id AND s.subject_kind = 'SESSION' AND s.subject_id = p_session_id)
     AND (p_turn_id = p_request_turn_id
          OR NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.evidence_id = coalesce(p_source_turn_id, p_turn_id) AND NOT e.analysis_permitted))
$$;

SELECT pg_temp.pmc_0317_edit('cognition_private.forget_items_v1(cognition_private.forget_scopes, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$     WHERE s.must OR (NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = s.session_id)
                      AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.evidence_id = coalesce(s.source_turn_id, s.id) AND NOT e.analysis_permitted))$e$,
    'to', $e$     WHERE cognition_private.message_may_be_given_v1(p_scope.user_id, s.session_id, s.id, s.source_turn_id, p_scope.request_turn_id) /* 0317 */$e$)));

SELECT pg_temp.pmc_0317_edit('public.server_claim_forget_scope_v1(uuid, uuid, integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  v_room integer;
BEGIN$e$, 'to', $e$  v_room integer;
  v_epoch bigint; /* 0317 */
BEGIN$e$),
  jsonb_build_object('from', $e$  v_before := v_scope;$e$, 'to', $e$  v_before := v_scope;
  -- (0317: before anything of the person is read for it)
  v_epoch := coalesce((SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = v_scope.user_id), 1);$e$),
  jsonb_build_object('from', $e$FROM public.conversation_turns t WHERE t.user_id = v_scope.user_id AND t.content <> '' AND (t.id = v_scope.request_turn_id$e$,
    'to', $e$FROM public.conversation_turns t WHERE t.user_id = v_scope.user_id AND t.content <> ''
         AND cognition_private.message_may_be_given_v1(v_scope.user_id, t.session_id, t.id, t.source_turn_id, v_scope.request_turn_id) /* 0317 */ AND (t.id = v_scope.request_turn_id$e$),
  -- Neither the request nor a message its fact came from may be given: what the matter is cannot be told, so nothing is asked and nothing is released.
  jsonb_build_object('from', $e$  IF NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = v_scope.id AND e.read_at IS NULL)
     AND$e$, 'to', $e$  IF NOT (v_context && (v_origins || v_scope.request_turn_id)) THEN
    DELETE FROM cognition_private.forget_examined e WHERE e.scope_id = v_scope.id AND e.read_at IS NULL;
    UPDATE cognition_private.forget_scopes f SET failures = v_before.failures, paused_at = v_before.paused_at, resumes = v_before.resumes, retry_at = pg_catalog.clock_timestamp() + interval '1 hour' WHERE f.id = v_scope.id;
    RETURN NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = v_scope.id AND e.read_at IS NULL)
     AND$e$),
  jsonb_build_object('from', $e$'attempt', v_scope.attempts, 'userId'$e$, 'to', $e$'attempt', v_scope.attempts, 'knowledgeEpoch', v_epoch, 'userId'$e$)));

SELECT pg_temp.pmc_0317_edit('public.server_name_forgotten_words_v1(uuid, uuid, uuid[], jsonb, uuid[], integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  UPDATE cognition_private.forget_scopes f SET named_at = pg_catalog.clock_timestamp(),
         origin_turn_ids$e$, 'to', $e$  -- (0317) What could not be given was not read. It is withheld whole, for good, and says nothing of whether the matter was found.
  INSERT INTO cognition_private.withheld_words (scope_id, user_id, turn_id)
  SELECT p_scope_id, p_user_id, t.id FROM public.conversation_turns t
   WHERE t.user_id = p_user_id AND t.role IN ('USER', 'ASSISTANT') AND t.content <> '' AND t.created_at <= coalesce(v_scope.confirmed_at, pg_catalog.clock_timestamp())
     AND NOT cognition_private.message_may_be_given_v1(p_user_id, t.session_id, t.id, t.source_turn_id, v_scope.request_turn_id)
     AND NOT EXISTS (SELECT 1 FROM cognition_private.withheld_words w WHERE w.scope_id = p_scope_id AND w.turn_id = t.id);
  UPDATE cognition_private.forget_scopes f SET named_at = pg_catalog.clock_timestamp(),
         origin_turn_ids$e$),
  jsonb_build_object('from', $e$WHERE w.scope_id = p_scope_id AND NOT w.unread AND t.created_at < r.created_at$e$,
    'to', $e$WHERE w.scope_id = p_scope_id AND NOT w.unread AND t.created_at < r.created_at
                            AND cognition_private.message_may_be_given_v1(p_user_id, t.session_id, t.id, t.source_turn_id, f.request_turn_id) /* 0317 */$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT A MODEL IS GIVEN OF AN EARLIER REPLY
-- ---------------------------------------------------------------------------------------------------------------------

-- A message whose reply was given nothing stored of the person, nor anything that may repeat it. Written once, before the reply is saved.
CREATE TABLE cognition_private.turns_given_nothing (
  turn_id uuid NOT NULL PRIMARY KEY REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX cognition_turns_given_nothing_user ON cognition_private.turns_given_nothing (user_id);
ALTER TABLE cognition_private.turns_given_nothing OWNER TO postgres;
ALTER TABLE cognition_private.turns_given_nothing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.turns_given_nothing FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.turns_given_nothing', 'ACCOUNT_CASCADE');

-- Is it on record that this reply was given nothing stored? Either it was written down, or the person's permission did not let anything be given: the message came
-- while they had withdrawn, or before they ever agreed, and they did not agree before it was answered. An opening rests on what is stored, always.
CREATE FUNCTION cognition_private.reply_given_nothing_v1(p_user_id uuid, p_reply_id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_turns a WHERE a.id = p_reply_id AND a.user_id = p_user_id AND a.source_turn_id IS NOT NULL AND (
      EXISTS (SELECT 1 FROM cognition_private.turns_given_nothing n WHERE n.turn_id = a.source_turn_id)
      OR EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.evidence_id = a.source_turn_id AND NOT e.analysis_permitted
                  AND coalesce((SELECT v.act FROM cognition_private.consent_events v WHERE v.user_id = p_user_id AND v.act <> 'SUPPRESS' AND v.epoch_after <= e.epoch
                                 ORDER BY v.epoch_after DESC LIMIT 1), 'WITHDRAW') IN ('WITHDRAW', 'ERASE')
                  AND NOT EXISTS (SELECT 1 FROM cognition_private.consent_events v WHERE v.user_id = p_user_id AND v.act = 'GRANT' AND v.epoch_after > e.epoch AND v.recorded_at <= a.created_at))))
$$;

CREATE OR REPLACE FUNCTION cognition_private.memory_exchange_withheld_v1(p_user_id uuid, p_turn_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_turn record;
BEGIN
  SELECT t.role, t.session_id, t.source_turn_id, t.created_at INTO v_turn FROM public.conversation_turns t WHERE t.id = p_turn_id AND t.user_id = p_user_id;
  IF NOT FOUND THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM cognition_private.suppression_marks s WHERE s.user_id = p_user_id AND s.subject_kind = 'SESSION' AND s.subject_id = v_turn.session_id) THEN RETURN true; END IF;
  IF v_turn.role <> 'ASSISTANT' THEN RETURN false; END IF;
  IF cognition_private.knowledge_usable_for_v1(p_user_id) THEN
    -- A spoken exchange cannot be prepared again once some of it was heard: one that a deletion, a forgetting or a withdrawal cut through is not given.
    RETURN (EXISTS (SELECT 1 FROM public.conversation_call_turns c WHERE c.turn_id = v_turn.source_turn_id)
            OR EXISTS (SELECT 1 FROM voice_private.voice_note_reply_deliveries d WHERE d.assistant_turn_id = p_turn_id AND d.delivery = 'WITHHELD_TAIL'))
       AND EXISTS (SELECT 1 FROM cognition_private.consent_events v JOIN public.conversation_turns u ON u.id = v_turn.source_turn_id
                    WHERE v.user_id = p_user_id AND v.act NOT IN ('GRANT', 'RESUME', 'PAUSE') AND v.recorded_at > u.created_at AND v.recorded_at <= v_turn.created_at)
       AND NOT EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.source_turn_id = v_turn.source_turn_id AND c.user_id = p_user_id);
  END IF;
  -- The app's own reply to a Memory command reads the stored fact itself, whatever the permission (0312); any other, by its record.
  IF EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.source_turn_id = v_turn.source_turn_id AND c.user_id = p_user_id
              AND NOT (c.outcome = 'CLARIFICATION_REQUIRED' AND c.answers_command_id IS NULL AND c.created_at > v_turn.created_at)) THEN RETURN true; END IF;
  RETURN NOT cognition_private.reply_given_nothing_v1(p_user_id, p_turn_id);
END$$;

-- The reply to this message was given nothing stored - and no earlier reply that may repeat it: that is asked here, of the record.
CREATE FUNCTION public.server_record_turn_given_nothing_v1(p_user_id uuid, p_turn_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_turn record;
BEGIN
  IF p_user_id IS NULL OR p_turn_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT t.session_id, t.created_at INTO v_turn FROM public.conversation_turns t WHERE t.id = p_turn_id AND t.user_id = p_user_id AND t.role = 'USER';
  IF NOT FOUND OR EXISTS (SELECT 1 FROM public.conversation_turns a WHERE a.session_id = v_turn.session_id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED' AND a.content <> ''
                             AND a.source_turn_id IS DISTINCT FROM p_turn_id
                             AND NOT cognition_private.reply_given_nothing_v1(p_user_id, a.id) AND NOT cognition_private.memory_exchange_withheld_v1(p_user_id, a.id)) THEN RETURN false; END IF;
  INSERT INTO cognition_private.turns_given_nothing (turn_id, user_id) VALUES (p_turn_id, p_user_id) ON CONFLICT (turn_id) DO NOTHING;
  RETURN true;
END$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.knowledge_stands_v1(uuid,bigint,uuid,bigint)', 'cognition_private.lock_knowledge_epoch_v1(uuid)', 'cognition_private.message_may_be_given_v1(uuid,uuid,uuid,uuid,uuid)',
    'cognition_private.reply_given_nothing_v1(uuid,uuid)', 'public.begin_ai_provider_call_v4(uuid,uuid,uuid,uuid,text,text,text,text,text,bigint)',
    'public.settle_ai_provider_call_v4(uuid,uuid,text,text,jsonb,text,text,boolean,bigint)', 'public.finalize_conversation_turn_v3(uuid,uuid,uuid,uuid,text,text,uuid,uuid,uuid,uuid,bigint)',
    'public.server_read_reading_embedding_work_v2(text,integer,integer)', 'public.server_record_turn_given_nothing_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
    IF f LIKE 'public.%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f); END IF;
  END LOOP;
END$$;
