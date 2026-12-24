-- 0306 - ISR-01 ARC 2 / Stage 6A, the one corrective round (execution contract 4.1; Product Owner decision D-1; INTEL-46):
--        a matter the person said is its own becomes its own, also when the reading had already begun its topic.
--
-- WHY. The Stage 6A evaluation showed a separation the person asked for and confirmed refused, and truthfully told as not done. The
-- message that said "this is its own matter" had opened that matter's topic when it was read; the rest of the matter stood in the other
-- topic, which it had already told, so a second new topic had no reference left to be known by (ACT_SPLIT_WITHOUT_IDENTITY_SURFACE).
--
-- WHAT THIS CHANGES (functions only; no row of any person changes)
--   1. server_record_understanding_act_v1: when the message in which the person asked opened the matter's own topic, what they take
--      apart goes there, and no second topic of the same matter is made.
--   2. cognition_private.act_establish_split_topic_v1: when every reference of what is taken apart already tells another topic, the new
--      topic is known by the person's own words that asked for it.

CREATE FUNCTION pg_temp.isr01_0306_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR01_0306 % anchor found % times: %', p_function, v_n, left(e ->> 'from', 80); END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- The person's messages of one request: the one that asked and, when there was a question, the one that answered it.
CREATE FUNCTION cognition_private.request_messages_v1(p_user_id uuid, p_act_id uuid, p_source_cu_id uuid) RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(pg_catalog.array_agg(u.id), ARRAY[]::uuid[]) FROM public.conversation_units u
   WHERE u.user_id = p_user_id AND u.source_role = 'USER'
     AND (u.id = p_source_cu_id
          OR u.id = (SELECT p.source_cu_id FROM cognition_private.pending_corrections p WHERE p.id = p_act_id AND p.user_id = p_user_id)
          OR u.id = (SELECT c.source_cu_id FROM cognition_private.topic_changes_asked c WHERE c.id = p_act_id AND c.user_id = p_user_id));
$$;

-- The topic one of those messages opened, while it is in force and is not the one the matter is taken out of; none when there are several.
CREATE FUNCTION cognition_private.request_own_topic_v1(p_user_id uuid, p_act_id uuid, p_source_cu_id uuid, p_from uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN count(*) = 1 THEN (pg_catalog.array_agg(t.id))[1] END FROM public.conversation_threads t
   WHERE t.user_id = p_user_id AND t.id <> p_from
     AND t.established_cu_id = ANY (cognition_private.request_messages_v1(p_user_id, p_act_id, p_source_cu_id))
     AND cognition_private.thread_in_force_v1(p_user_id, t.id, NULL, NULL);
$$;

ALTER FUNCTION cognition_private.request_messages_v1(uuid, uuid, uuid) OWNER TO postgres;
ALTER FUNCTION cognition_private.request_own_topic_v1(uuid, uuid, uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION cognition_private.request_messages_v1(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION cognition_private.request_own_topic_v1(uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

SELECT pg_temp.isr01_0306_edit('public.server_record_understanding_act_v1(uuid,jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $q$          v_new := cognition_private.act_establish_split_topic_v1(p_user_id, v_act, v_units);
$q$, 'to', $q$          -- ISR-01 (0306): the message that said the matter is its own may have opened its topic already; then that is where it goes.
          v_new := CASE WHEN v_author = 'PERSON' THEN cognition_private.request_own_topic_v1(p_user_id, v_act, v_source, v_from) END;
          IF v_new IS NULL THEN v_new := cognition_private.act_establish_split_topic_v1(p_user_id, v_act, v_units); END IF;
$q$)));

SELECT pg_temp.isr01_0306_edit('cognition_private.act_establish_split_topic_v1(uuid,uuid,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $q$  GET DIAGNOSTICS v_person = ROW_COUNT;
$q$, 'to', $q$  GET DIAGNOSTICS v_person = ROW_COUNT;
  -- ISR-01 (0306): what is taken apart had told the other topic with all its references; the person's request tells this one.
  IF v_person = 0 THEN
    INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface, source_kind)
    SELECT v_thread, (row_number() OVER (ORDER BY cu.created_at, cu.session_position, cu.id, r.reference_index) - 1)::integer,
           p_user_id, cu.session_id, r.cu_id, r.reference_index, r.anchor_text, 'ESTABLISHMENT'
      FROM public.conversation_reference_resolutions r
      JOIN public.conversation_units cu ON cu.id = r.cu_id
     WHERE r.cu_id = ANY (cognition_private.request_messages_v1(p_user_id, p_act_id, NULL)) AND length(r.anchor_text) > 0
       AND NOT EXISTS (SELECT 1 FROM public.conversation_thread_identity_evidence ie
                        WHERE ie.session_id = cu.session_id AND ie.cu_id = r.cu_id AND ie.reference_index = r.reference_index);
    GET DIAGNOSTICS v_person = ROW_COUNT;
  END IF;
$q$)));

DROP FUNCTION pg_temp.isr01_0306_edit(regprocedure, jsonb);
