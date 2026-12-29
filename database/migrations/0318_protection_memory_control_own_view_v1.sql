-- Protection & Memory Control Completion, part 2 (QAN-BL-INTEL-47, QAN-BL-INTEL-26): the person's own view.
-- What rests on something forgotten or deleted is shown by none of the person's screens, by no direct read of the Data API and by no export; until now each of them
-- asked only for the deletion marks. The question is the one the models' doors ask (0301 to 0314). It changes no row, and nothing of Replay.
-- While a forgetting is still being searched, a model is given nothing unread (0310). The person's own view is not emptied for that: it withholds what may belong to the
-- matter by its recorded place - the conversation and the topics of the request and of the messages its facts came from - and everything unread only while no place is known.
-- Forward only.

CREATE FUNCTION pg_temp.pmc_0318_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(v_edit ->> 'from', E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0318: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, replace(v_edit ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_definition;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHAT THE PERSON'S OWN VIEW WITHHOLDS
-- ---------------------------------------------------------------------------------------------------------------------

-- Where the matters still being searched are, by record: the conversations and the topics of each request, its yes, and the messages its facts came from.
-- known: every one of them has a place beyond the conversation it was asked in - a message a fact came from, or a topic its own words were found to belong to.
CREATE FUNCTION cognition_private.matter_places_v1(p_user_id uuid) RETURNS TABLE (known boolean, session_ids uuid[], thread_ids uuid[]) LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH f AS MATERIALIZED (SELECT s.id, s.session_id, s.request_turn_id, ARRAY(SELECT o FROM unnest(s.origin_turn_ids) o WHERE o <> s.request_turn_id) AS origins,
                                 s.origin_turn_ids || s.request_turn_id || s.confirm_turn_id AS turns FROM cognition_private.unfinished_forgettings_v1(p_user_id) s),
  topic AS MATERIALIZED (SELECT DISTINCT f.id, x.thread_id FROM f JOIN public.conversation_units u ON u.source_turn_id = ANY (f.turns) AND u.user_id = p_user_id
                           JOIN cognition_private.projected_unit_results_v1(NULL, NULL) x ON x.cu_id = u.id AND x.user_id = p_user_id AND x.thread_id IS NOT NULL)
  SELECT coalesce((SELECT bool_and(cardinality(f.origins) > 0 OR EXISTS (SELECT 1 FROM topic WHERE topic.id = f.id)) FROM f), true),
         ARRAY(SELECT f.session_id FROM f UNION SELECT t.session_id FROM f JOIN public.conversation_turns t ON t.id = ANY (f.turns) AND t.user_id = p_user_id),
         ARRAY(SELECT DISTINCT topic.thread_id FROM topic)
$$;

-- The person's Memories (or Readings) their own view does not show: marked or in a deletion's closure, found to be the matter, resting on one of these, or, while a
-- forgetting is searched, unread by it and in a place of the matter. Any other kind: its marks.
CREATE FUNCTION cognition_private.owner_hidden_v1(p_user_id uuid, p_kind text) RETURNS uuid[] LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_barred uuid[] := cognition_private.barred_ids_v1(p_user_id, p_kind);
  v_searching boolean;
  v_place record;
  v_memories uuid[];
  v_readings uuid[];
BEGIN
  IF p_kind NOT IN ('MEMORY', 'READING') THEN RETURN v_barred; END IF;
  v_searching := EXISTS (SELECT 1 FROM cognition_private.unfinished_forgettings_v1(p_user_id));
  IF p_kind = 'READING' AND NOT v_searching THEN RETURN v_barred || cognition_private.lost_readings_v1(p_user_id); END IF;
  v_memories := cognition_private.memories_of_found_words_v1(p_user_id);
  IF v_searching THEN
    SELECT * INTO v_place FROM cognition_private.matter_places_v1(p_user_id);
    v_memories := v_memories || ARRAY(
      WITH RECURSIVE near(id) AS (
        SELECT m.id FROM public.memories m
         WHERE m.user_id = p_user_id AND cognition_private.forget_held_v1(p_user_id, 'MEMORY', m.id, m.created_at)
           AND (NOT v_place.known OR EXISTS (
             SELECT 1 FROM public.conversation_turns t
              WHERE t.id = ANY (cognition_private.memory_origin_turns_v1(p_user_id, ARRAY[m.id])) AND t.user_id = p_user_id
                AND (t.session_id = ANY (v_place.session_ids)
                     OR EXISTS (SELECT 1 FROM public.conversation_units u JOIN cognition_private.projected_unit_results_v1(NULL, NULL) x ON x.cu_id = u.id AND x.user_id = p_user_id
                                 WHERE u.source_turn_id = t.id AND u.user_id = p_user_id AND x.thread_id = ANY (v_place.thread_ids)))))
        UNION SELECT s.memory_id FROM near JOIN cognition_private.memory_evidence_sources s ON s.source_memory_id = near.id AND s.user_id = p_user_id
                JOIN public.memories m ON m.id = s.memory_id AND cognition_private.forget_held_v1(p_user_id, 'MEMORY', m.id, m.created_at))
      SELECT near.id FROM near);
  END IF;
  IF p_kind = 'MEMORY' THEN RETURN v_barred || v_memories; END IF;
  v_readings := ARRAY(
    SELECT h.id FROM public.hypotheses h
     WHERE h.user_id = p_user_id AND cognition_private.forget_held_v1(p_user_id, 'READING', h.id, h.created_at)
       AND (NOT v_place.known OR h.scope = ANY (ARRAY(SELECT 'CONVERSATION_SESSION:' || s::text FROM unnest(v_place.session_ids) s))
            OR EXISTS (SELECT 1 FROM public.thread_reading_bindings b WHERE b.hypothesis_id = h.id AND b.user_id = p_user_id
                        AND (b.thread_id = ANY (v_place.thread_ids) OR b.session_id = ANY (v_place.session_ids))))
    UNION SELECT x.reading_id FROM cognition_private.reading_rests_v1(p_user_id) x WHERE x.memory_id = ANY (v_memories));
  RETURN v_barred || cognition_private.lost_readings_v1(p_user_id) || v_readings || cognition_private.readings_grown_from_v1(p_user_id, v_readings);
END$$;

-- A topic's name, in the person's own view. While a forgetting is searched the one question (0310) answers for every topic not read yet; here only for one in a place of
-- the matter, one she already found, or one whose words were named.
CREATE FUNCTION cognition_private.owner_name_hidden_v1(p_user_id uuid, p_thread_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE v_place record;
BEGIN
  IF NOT cognition_private.topic_name_withheld_v1(p_user_id, p_thread_id) THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM cognition_private.unfinished_forgettings_v1(p_user_id)) THEN RETURN true; END IF;
  SELECT * INTO v_place FROM cognition_private.matter_places_v1(p_user_id);
  RETURN NOT v_place.known OR p_thread_id = ANY (v_place.thread_ids)
    OR EXISTS (SELECT 1 FROM cognition_private.forget_examined e JOIN cognition_private.forget_scopes f ON f.id = e.scope_id
                WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND e.kind = 'TOPIC' AND e.item_id = p_thread_id AND e.named)
    OR EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x JOIN public.conversation_units u ON u.id = x.cu_id AND u.user_id = p_user_id
                WHERE x.thread_id = p_thread_id AND x.user_id = p_user_id
                  AND (u.session_id = ANY (v_place.session_ids)
                       OR EXISTS (SELECT 1 FROM cognition_private.withheld_words w JOIN cognition_private.forget_scopes f ON f.id = w.scope_id AND f.state = 'CONFIRMED'
                                   WHERE w.turn_id = u.source_turn_id AND (w.span_start IS NULL OR (w.span_start < u.source_span_end AND w.span_end > u.source_span_start)))));
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE DOORS
-- ---------------------------------------------------------------------------------------------------------------------

-- The Data API: every policy of the one bar (0273) asks these two.
SELECT pg_temp.pmc_0318_edit('owner_read_bar_private.my_barred_ids_v1(text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$    SELECT array_agg(DISTINCT b.id) INTO v_ids FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'MEMORY';$e$,
    'to', $e$    v_ids := cognition_private.owner_hidden_v1(u, 'MEMORY'); /* 0318 */$e$),
  jsonb_build_object('from', $e$    SELECT array_agg(DISTINCT b.id) INTO v_ids FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'READING';$e$,
    'to', $e$    v_ids := cognition_private.owner_hidden_v1(u, 'READING'); /* 0318 */$e$),
  jsonb_build_object('from', $e$    SELECT coalesce(array_agg(DISTINCT b.id), '{}') INTO v_rd FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'READING';$e$,
    'to', $e$    v_rd := cognition_private.owner_hidden_v1(u, 'READING'); /* 0318 */$e$)));
SELECT pg_temp.pmc_0318_edit('owner_read_bar_private.my_barred_refs_v1(text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$    SELECT array_agg(DISTINCT 'memory:' || b.id::text) INTO v_refs FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'MEMORY';$e$,
    'to', $e$    v_refs := ARRAY(SELECT DISTINCT 'memory:' || b::text FROM unnest(cognition_private.owner_hidden_v1(u, 'MEMORY')) b); /* 0318 */$e$)));

-- The app's own filter of the person's view (a Memory list, what may be pointed at).
SELECT pg_temp.pmc_0318_edit('public.server_cognition_suppression_filter_v1(uuid, text, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$FROM unnest(p_subject_ids) AS s$e$,
    'to', $e$FROM (SELECT x FROM unnest(p_subject_ids) x WHERE NOT x = ANY ((SELECT cognition_private.owner_hidden_v1(p_user_id, p_subject_kind))::uuid[])) /* 0318 */ AS o(s)$e$)));

-- The map, and a topic opened.
SELECT pg_temp.pmc_0318_edit('public.get_user_current_personal_world_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$                       WHEN al.alias IS NOT NULL$e$,
    'to', $e$                       WHEN cognition_private.owner_name_hidden_v1(caller, t.id) THEN jsonb_build_object('text', NULL, 'source', 'NONE') /* 0318 */
                       WHEN al.alias IS NOT NULL$e$)));
SELECT pg_temp.pmc_0318_edit('public.get_my_thread_knowledge_v2(uuid, integer, integer, text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  v_after_id uuid := NULL;
$e$,
    'to', $e$  v_after_id uuid := NULL;
  v_hidden uuid[]; /* 0318 */
$e$),
  jsonb_build_object('from', $e$  RETURN QUERY
  WITH current_bindings$e$,
    'to', $e$  v_hidden := cognition_private.owner_hidden_v1(caller, 'READING'); /* 0318 */
  RETURN QUERY
  WITH current_bindings$e$),
  jsonb_build_object('from', $e$     WHERE h.user_id = caller AND EXISTS (SELECT 1 FROM current_bindings cb WHERE cb.hypothesis_id = h.id)$e$,
    'to', $e$     WHERE h.user_id = caller AND NOT h.id = ANY (v_hidden) /* 0318 */ AND EXISTS (SELECT 1 FROM current_bindings cb WHERE cb.hypothesis_id = h.id)$e$),
  jsonb_build_object('from', $e$                 WHEN al.alias IS NOT NULL$e$,
    'to', $e$                 WHEN cognition_private.owner_name_hidden_v1(caller, v_thread.id) THEN jsonb_build_object('text', NULL, 'source', 'NONE') /* 0318 */
                 WHEN al.alias IS NOT NULL$e$),
  jsonb_build_object('from', $e$AND g.status = 'OPEN' AND h.id = ANY (g.related_hypothesis_ids)),$e$,
    'to', $e$AND g.status = 'OPEN' AND h.id = ANY (g.related_hypothesis_ids) AND NOT g.related_hypothesis_ids && v_hidden /* 0318 */),$e$)));
SELECT pg_temp.pmc_0318_edit('public.hypothesis_evidence_reliance_v1(uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$     WHERE h.user_id = caller AND h.id = ANY (p_hypothesis_ids)$e$,
    'to', $e$     WHERE h.user_id = caller AND h.id = ANY (p_hypothesis_ids) AND NOT h.id = ANY ((SELECT cognition_private.owner_hidden_v1(caller, 'READING'))::uuid[]) /* 0318 */$e$)));

-- An understanding taken to a public topic.
SELECT pg_temp.pmc_0318_edit('public_compose_source_private.understanding_state_v1(uuid, uuid, integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  IF NOT public.hypothesis_reliance_usable_v1(p_user, p_hypothesis_id) THEN$e$,
    'to', $e$  IF p_hypothesis_id = ANY (cognition_private.owner_hidden_v1(p_user, 'READING')) /* 0318 */ OR NOT public.hypothesis_reliance_usable_v1(p_user, p_hypothesis_id) THEN$e$)));

-- The older reading door, still open to a signed-in person.
SELECT pg_temp.pmc_0318_edit('public.get_my_reading_context_v5(uuid, text[], real[], text, integer, integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  -- Per-call sets, computed once (F-3: never re-derived inside a join).
$e$,
    'to', $e$  isr_barred_readings := isr_barred_readings || cognition_private.owner_hidden_v1(caller, 'READING'); /* 0318 */
  isr_barred_memories := isr_barred_memories || cognition_private.owner_hidden_v1(caller, 'MEMORY');
  -- Per-call sets, computed once (F-3: never re-derived inside a join).
$e$)));

-- The export: no deleted conversation; a forgotten Memory still held is said to be, without its words; nothing else the person's own view withholds.
SELECT pg_temp.pmc_0318_edit('personal_data_private.build_personal_export_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$              FROM public.conversation_sessions s WHERE s.user_id = p_subject), '[]'::jsonb),$e$,
    'to', $e$              FROM public.conversation_sessions s WHERE s.user_id = p_subject
               AND NOT s.id = ANY ((SELECT cognition_private.owner_hidden_v1(p_subject, 'SESSION'))::uuid[]) /* 0318 */), '[]'::jsonb),$e$),
  jsonb_build_object('from', $e$                       'text', m.content,
                       'kind', lower(m.type),$e$,
    'to', $e$                       'text', CASE WHEN m.status <> 'DELETED' THEN m.content END, /* 0318 */
                       'kind', lower(m.type),$e$),
  jsonb_build_object('from', $e$              FROM public.memories m WHERE m.user_id = p_subject), '[]'::jsonb),$e$,
    'to', $e$              FROM public.memories m WHERE m.user_id = p_subject
               AND (m.status = 'DELETED' OR NOT m.id = ANY ((SELECT cognition_private.owner_hidden_v1(p_subject, 'MEMORY'))::uuid[])) /* 0318 */), '[]'::jsonb),$e$),
  jsonb_build_object('from', $e$             WHERE h.user_id = p_subject
               -- Only an interpretation$e$,
    'to', $e$             WHERE h.user_id = p_subject
               AND NOT h.id = ANY ((SELECT cognition_private.owner_hidden_v1(p_subject, 'READING'))::uuid[]) /* 0318 */
               -- Only an interpretation$e$)));

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.matter_places_v1(uuid)', 'cognition_private.owner_hidden_v1(uuid,text)', 'cognition_private.owner_name_hidden_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
END$$;
