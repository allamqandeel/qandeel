-- Protection & Memory Control Completion, part 5 (QAN-BL-INTEL-47 / -52): Luna reads the person's answer to a question about what is kept of them.
-- Until now fixed word lists read it, and only in the very next message; anything said another way was lost, and a list word could be taken for a yes.
--   * open_memory_question_v1: the conversation's newest question, while nobody has settled it. A new question takes its place; an unrelated message neither
--     answers nor closes it. server_open_memory_question_v1 gives the application what the reply may be told of it.
--   * The one executor accepts an answer to that question and to no other, and a yes to several of its options forgets them in one transaction.
--   * What was said after the matter was searched for, and before the yes, is searched too.
--   * server_finalize_memory_control_turn_v3: words Luna wrote beside the result rest on what she was given, so they are saved only while it still stands; and
--     "forgotten" is saved only when the forgetting is done. Otherwise nothing of the turn is written.
-- No engine, timer or request is added. Forward only.

CREATE FUNCTION pg_temp.pmc_0320_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(v_edit ->> 'from', E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0320: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, replace(v_edit ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_definition;
END$$;

-- 1. The open question of a conversation, as a message finds it.
CREATE FUNCTION cognition_private.open_memory_question_v1(p_user_id uuid, p_session_id uuid, p_source_turn_id uuid) RETURNS uuid LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT q.id FROM (
    SELECT c.id FROM public.conversation_turns t
      JOIN public.memory_control_commands c ON c.user_id = t.user_id AND c.session_id = t.session_id AND c.outcome IN ('CLARIFICATION_REQUIRED', 'SUBJECT_CLARIFICATION_REQUIRED')
      JOIN public.conversation_turns s ON s.id = c.source_turn_id
     WHERE t.id = p_source_turn_id AND t.user_id = p_user_id AND t.session_id = p_session_id AND t.role = 'USER' AND (s.created_at, s.id) < (t.created_at, t.id)
     ORDER BY s.created_at DESC, s.id DESC LIMIT 1) q
   WHERE NOT EXISTS (SELECT 1 FROM public.memory_control_commands a WHERE a.answers_command_id = q.id)
$$;

-- What the application needs of it. text and wording are null where no model may be given them now; an option that is gone is absent. No row: nothing is open.
CREATE FUNCTION public.server_open_memory_question_v1(p_user_id uuid, p_session_id uuid, p_source_turn_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_question public.memory_control_commands;
  v_asked text;
  v_options jsonb;
  v_usable boolean;
  v_hidden uuid[];
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_source_turn_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT c.* INTO v_question FROM public.memory_control_commands c WHERE c.id = cognition_private.open_memory_question_v1(p_user_id, p_session_id, p_source_turn_id);
  -- (a correction no longer asks whom it is about: QAN-BL-INTEL-52)
  IF NOT FOUND OR (v_question.kind = 'CORRECT' AND v_question.outcome = 'SUBJECT_CLARIFICATION_REQUIRED') THEN RETURN NULL; END IF;
  v_usable := cognition_private.knowledge_usable_for_v1(p_user_id);
  IF cardinality(v_question.candidate_memory_ids) > 0 THEN
    v_hidden := cognition_private.owner_hidden_v1(p_user_id, 'MEMORY');
    SELECT coalesce(jsonb_agg(jsonb_build_object('number', o.n, 'memoryId', m.id,
             'text', CASE WHEN v_usable AND (m.status = 'DISABLED' OR m.id IN (SELECT cognition_private.servable_memory_ids_v1(p_user_id, ARRAY[m.id]))) THEN m.content END) ORDER BY o.n), '[]'::jsonb)
      INTO v_options
      FROM unnest(v_question.candidate_memory_ids) WITH ORDINALITY o(id, n) JOIN public.memories m ON m.id = o.id AND m.user_id = p_user_id
     -- (0295: a correction already made by the reading of the message has nothing left to answer)
     WHERE m.status IN ('ACTIVE', 'DISABLED') AND (v_question.kind <> 'CORRECT' OR m.status = 'ACTIVE') AND NOT m.id = ANY (v_hidden);
    IF v_options = '[]'::jsonb THEN RETURN NULL; END IF;
  END IF;
  -- The words that first asked for it: they say what was asked, and in which language.
  WITH RECURSIVE up AS (
    SELECT v_question.source_turn_id AS turn_id, v_question.answers_command_id AS answers, 0 AS depth
    UNION ALL SELECT c.source_turn_id, c.answers_command_id, u.depth + 1 FROM up u JOIN public.memory_control_commands c ON c.id = u.answers WHERE u.depth < 16)
  SELECT t.content INTO v_asked FROM up u JOIN public.conversation_turns t ON t.id = u.turn_id ORDER BY u.depth DESC LIMIT 1;
  RETURN jsonb_build_object('commandId', v_question.id, 'kind', v_question.kind, 'asked', v_asked, 'given', v_usable, 'options', coalesce(v_options, '[]'::jsonb),
    'wording', (SELECT w.wording FROM cognition_private.memory_correction_wordings w WHERE w.command_id = v_question.id AND w.user_id = p_user_id));
END$$;

-- 2. The executor: the answer is to the open question, whenever it is said; several options are one yes.
SELECT pg_temp.pmc_0320_edit('public.server_finalize_memory_control_turn_core_v2(uuid,uuid,uuid,uuid,text,text,uuid,uuid,text,text,double precision,double precision,timestamp with time zone,uuid[],uuid,text,uuid,text,text,text,uuid,uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  previous_user_turn_id uuid;
$e$, 'to', $e$  open_question_id uuid; -- 0320
$e$),
  jsonb_build_object('from', $e$    SELECT t.id INTO previous_user_turn_id FROM public.conversation_turns t
      WHERE t.session_id=p_session_id AND t.user_id=p_user_id AND t.role='USER' AND t.status<>'CANCELLED' AND t.id<>source_row.id
        AND (t.created_at, t.id) < (source_row.created_at, source_row.id)
      ORDER BY t.created_at DESC, t.id DESC LIMIT 1;
$e$, 'to', $e$    -- 0320: the conversation's open question, however many messages ago it was asked.
    open_question_id := cognition_private.open_memory_question_v1(p_user_id, p_session_id, source_row.id);
$e$),
  jsonb_build_object('from', $e$pending.source_turn_id IS DISTINCT FROM previous_user_turn_id$e$, 'to', $e$pending.id IS DISTINCT FROM open_question_id$e$),
  jsonb_build_object('from', $e$       OR (p_kind='REMEMBER' AND p_outcome NOT IN ('REMEMBERED','CLARIFICATION_DECLINED'))
$e$, 'to', $e$       OR (p_kind='REMEMBER' AND p_outcome NOT IN ('REMEMBERED','CLARIFICATION_DECLINED'))
       OR (p_outcome IN ('FORGOTTEN','DISABLED') AND NOT candidates <@ pending.candidate_memory_ids) /* 0320 */
$e$),
  jsonb_build_object('from', $e$  -- S8B-03 (0186, E8 / E13): what is kept comes$e$, 'to', $e$  -- 0320: the further options the same yes named.
  IF p_outcome IN ('FORGOTTEN','DISABLED') AND cardinality(candidates) > 0 AND (p_answers_command_id IS NULL OR p_target_memory_id = ANY (candidates))
  THEN RAISE EXCEPTION 'INVALID_MEMORY_CONTROL_SHAPE' USING ERRCODE='22023'; END IF;
  -- S8B-03 (0186, E8 / E13): what is kept comes$e$),
  jsonb_build_object('from', $e$  IF applied='TARGET_CHANGED' THEN
$e$, 'to', $e$  -- 0320: each further option goes with the first, and with its own equal copies; one that is gone already needs nothing.
  IF applied IN ('FORGOTTEN','DISABLED') AND cardinality(candidates) > 0 THEN
    FOR member IN
      SELECT DISTINCT m.id FROM public.memories f JOIN public.memories m ON m.user_id=p_user_id AND (m.id=f.id OR (m.type=f.type AND m.status IN ('ACTIVE','DISABLED')
         AND public.memory_equivalence_key_v1(m.content)=public.memory_equivalence_key_v1(f.content)
         AND (public.memory_subject_v1(p_user_id, f.id) IS NULL OR coalesce(public.memory_subject_v1(p_user_id, m.id), public.memory_subject_v1(p_user_id, f.id)) = public.memory_subject_v1(p_user_id, f.id))))
       WHERE f.user_id=p_user_id AND f.id = ANY (candidates) AND m.id<>target.id ORDER BY m.id
    LOOP
      PERFORM public.memory_dispose_equivalent_v1(p_user_id, member.id, new_command_id, target.id, applied);
    END LOOP;
  END IF;

  IF applied='TARGET_CHANGED' THEN
$e$),
  jsonb_build_object('from', $e$    candidates, p_answers_command_id);$e$, 'to', $e$    CASE WHEN p_outcome IN ('FORGOTTEN','DISABLED') THEN '{}'::uuid[] ELSE candidates END, p_answers_command_id);$e$)));

-- Every fact one confirmed request forgot carries the mark, not the first alone.
SELECT pg_temp.pmc_0320_edit('cognition_private.bind_person_deletion_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$ARRAY[NEW.target_memory_id])$e$, 'to', $e$ARRAY(SELECT NEW.target_memory_id
           UNION SELECT d.memory_id FROM public.memory_equivalence_dispositions d WHERE d.command_id = NEW.id AND d.user_id = NEW.user_id AND d.disposition = 'FORGOTTEN') /* 0320 */)$e$)));

-- 3. The wording a question holds stays while it is open: another command of the conversation does not take it away.
SELECT pg_temp.pmc_0320_edit('cognition_private.settle_memory_correction_wording_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$w.session_id = NEW.session_id AND w.command_id <> NEW.id;$e$, 'to', $e$w.session_id = NEW.session_id AND w.command_id <> NEW.id
     AND (w.command_id = NEW.answers_command_id OR NEW.outcome IN ('CLARIFICATION_REQUIRED', 'SUBJECT_CLARIFICATION_REQUIRED')
          OR EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.id = w.command_id AND NEW.target_memory_id = ANY (c.candidate_memory_ids))); /* 0320 */$e$)));

-- 4. What was said since the matter was searched for is searched before it is called done.
CREATE FUNCTION cognition_private.said_since_named_v1(p_scope_id uuid, p_but_turn_id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f JOIN public.conversation_turns t ON t.user_id = f.user_id AND t.role = 'USER' AND t.status <> 'CANCELLED' AND t.content <> ''
                  WHERE f.id = p_scope_id AND f.named_at IS NOT NULL AND t.created_at > f.named_at AND t.id IS DISTINCT FROM p_but_turn_id)
$$;
SELECT pg_temp.pmc_0320_edit('cognition_private.record_forget_scope_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$           named_at = CASE WHEN NEW.target_memory_id IS NOT NULL$e$, 'to', $e$           named_at = CASE WHEN cognition_private.said_since_named_v1(f.id, NEW.source_turn_id) THEN NULL /* 0320 */ WHEN NEW.target_memory_id IS NOT NULL$e$)));
SELECT pg_temp.pmc_0320_edit('public.server_forgetting_state_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$CASE WHEN f.named_at IS NULL THEN 'UNFINISHED'$e$, 'to', $e$CASE WHEN f.named_at IS NULL OR (f.state = 'REQUESTED' AND cognition_private.said_since_named_v1(f.id,
                     (SELECT t.id FROM public.conversation_turns t WHERE t.session_id = f.session_id AND t.role = 'USER' AND t.status = 'GENERATING' ORDER BY t.created_at DESC, t.id DESC LIMIT 1))) /* 0320 */ THEN 'UNFINISHED'$e$)));

-- 5. The executor's entry for a turn whose answer Luna read.
CREATE FUNCTION public.server_finalize_memory_control_turn_v3(
  p_session_id uuid, p_user_id uuid, p_source_turn_id uuid, p_assistant_turn_id uuid, p_kind text, p_outcome text, p_target_memory_id uuid, p_new_memory_id uuid, p_type text, p_content text,
  p_confidence double precision, p_importance double precision, p_expires_at timestamptz, p_candidate_memory_ids uuid[], p_answers_command_id uuid, p_subject text, p_equivalent_memory_id uuid,
  p_reply text, p_reply_if_changed text, p_reply_if_existing text, p_event_id uuid, p_correlation_id uuid, p_orchestration_id uuid, p_knowledge_epoch bigint, p_says_forgotten boolean)
RETURNS TABLE (outcome text, user_turn jsonb, assistant_turn jsonb, changed_epoch bigint) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  r record;
  v_found boolean;
  v_head bigint;
BEGIN
  IF p_says_forgotten IS NULL THEN RAISE EXCEPTION 'INVALID_MEMORY_CONTROL_SHAPE' USING ERRCODE = '22023'; END IF;
  BEGIN
    SELECT c.outcome, c.user_turn, c.assistant_turn INTO r FROM public.server_finalize_memory_control_turn_v2(p_session_id, p_user_id, p_source_turn_id, p_assistant_turn_id, p_kind, p_outcome,
      p_target_memory_id, p_new_memory_id, p_type, p_content, p_confidence, p_importance, p_expires_at, p_candidate_memory_ids, p_answers_command_id, p_subject, p_equivalent_memory_id,
      p_reply, p_reply_if_changed, p_reply_if_existing, p_event_id, p_correlation_id, p_orchestration_id) c;
    v_found := FOUND;
    IF NOT v_found THEN RETURN; END IF;
    v_head := cognition_private.lock_knowledge_epoch_v1(p_user_id);
    -- This turn's own deletion is recorded when it commits: what is seen here came from elsewhere.
    IF p_knowledge_epoch IS NOT NULL AND NOT cognition_private.knowledge_stands_v1(p_user_id, p_knowledge_epoch, p_source_turn_id, v_head) THEN RAISE EXCEPTION USING ERRCODE = 'PM320', MESSAGE = 'KNOWLEDGE_CHANGED'; END IF;
    IF p_says_forgotten AND r.outcome IN ('FORGOTTEN', 'TARGET_NOT_FOUND') AND EXISTS (SELECT 1 FROM cognition_private.forget_scopes f
         WHERE f.user_id = p_user_id AND f.confirm_turn_id = p_source_turn_id AND (f.named_at IS NULL OR f.found IS FALSE)) THEN RAISE EXCEPTION USING ERRCODE = 'PM320', MESSAGE = 'FORGETTING_NOT_DONE'; END IF;
  EXCEPTION WHEN SQLSTATE 'PM320' THEN
    RETURN QUERY SELECT NULL::text, NULL::jsonb, NULL::jsonb, v_head; RETURN;
  END;
  RETURN QUERY SELECT r.outcome, r.user_turn, r.assistant_turn, NULL::bigint;
END$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.open_memory_question_v1(uuid,uuid,uuid)', 'public.server_open_memory_question_v1(uuid,uuid,uuid)', 'cognition_private.said_since_named_v1(uuid,uuid)',
    'public.server_finalize_memory_control_turn_v3(uuid,uuid,uuid,uuid,text,text,uuid,uuid,text,text,double precision,double precision,timestamp with time zone,uuid[],uuid,text,uuid,text,text,text,uuid,uuid,uuid,bigint,boolean)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
    IF f LIKE 'public.%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f); END IF;
  END LOOP;
END$$;
