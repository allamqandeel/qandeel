-- 0301 - ISR-01 ARC 2 / Stage 5: what was forgotten is withheld from a model in EVERY form it is stored in (PO, 2026-12-24).
--
-- 0297 withheld the WORDS of the conversation. The same words were still given beside them, as the quotes a subject is grounded in
-- (final evaluation, Gate A). This migration closes the boundary for the stored forms:
-- 1. QUOTES. The grounding words of a strand and of a topic are shown as their unit is shown: the words, or the mark.
-- 2. WHAT WAS MADE OF THEM. A description written before the forgetting for a topic that holds withheld words, a provisional
--    label of a call heard before it, a topic name offered for embedding, a Memory whose every message was named as forgotten in
--    full, and a Reading that rests only on such Memories (or on deleted ones) are not given to a model.
-- 3. BOTH PATHS. A forgetting withholds words for everybody, not only for the people who were on the unified path.
-- Nothing is deleted or rewritten: the person's own screens, the map and Replay read what they read before.

CREATE FUNCTION pg_temp.isr01_0301_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> coalesce((e ->> 'count')::integer, 1) THEN RAISE EXCEPTION 'ISR01_0301 % anchor found % times: %', p_function, v_n, e ->> 'from'; END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHAT RESTS ONLY ON FORGOTTEN WORDS
-- ---------------------------------------------------------------------------------------------------------------------
-- The Memories whose every message was found, by the reading that names the words, to be about the forgotten matter in full.
-- A message withheld whole for another reason (nothing in it was named) decides nothing here: something else may be in it.
CREATE FUNCTION cognition_private.withheld_memories_v1(p_user_id uuid) RETURNS uuid[]
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_turns uuid[];
BEGIN
  IF NOT cognition_private.forgetting_confirmed_v1(p_user_id) THEN RETURN '{}'; END IF;
  v_turns := ARRAY(
    SELECT t.id FROM public.conversation_turns t
     WHERE t.user_id = p_user_id AND t.id IN (SELECT w.turn_id FROM cognition_private.withheld_words w JOIN cognition_private.forget_scopes f ON f.id = w.scope_id
                                               WHERE w.user_id = p_user_id AND f.state = 'CONFIRMED' AND w.span_start IS NOT NULL)
       AND NOT EXISTS (SELECT 1 FROM pg_catalog.regexp_split_to_table(t.content, '') WITH ORDINALITY c(ch, at)
                        WHERE pg_catalog.strpos(E' \t\n\r.,;:!?()[]{}"''-_/\\،؛؟…«»“”‘’–—', c.ch) = 0 AND NOT EXISTS (
                          SELECT 1 FROM cognition_private.withheld_words w JOIN cognition_private.forget_scopes f ON f.id = w.scope_id
                           WHERE w.turn_id = t.id AND f.state = 'CONFIRMED' AND w.span_start IS NOT NULL AND c.at > w.span_start AND c.at <= w.span_end)));
  RETURN ARRAY(
    SELECT x.id FROM (
      SELECT a.memory_id AS id FROM public.memory_subject_attributions a JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id
       WHERE a.user_id = p_user_id AND e.source_turn_id = ANY (v_turns)
      UNION SELECT s.memory_id FROM cognition_private.memory_evidence_sources s WHERE s.user_id = p_user_id AND s.source_turn_id = ANY (v_turns)
      UNION SELECT k.result_memory_id FROM public.memory_control_commands k WHERE k.user_id = p_user_id AND k.result_memory_id IS NOT NULL AND k.source_turn_id = ANY (v_turns)) x
     -- The messages it was told in where they are recorded; else every message it came from.
     WHERE coalesce((SELECT pg_catalog.array_agg(s.source_turn_id) FROM cognition_private.memory_evidence_sources s
                      WHERE s.memory_id = x.id AND s.user_id = p_user_id AND s.source_turn_id IS NOT NULL),
                    cognition_private.memory_origin_turns_v1(p_user_id, ARRAY[x.id])) <@ v_turns
    -- The forgotten words themselves, kept as a Memory of the message they stand in: a copy of the very place that was named.
    UNION
    SELECT m.id FROM public.memories m
     WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND EXISTS (
       SELECT 1 FROM cognition_private.withheld_words w JOIN cognition_private.forget_scopes f ON f.id = w.scope_id
         JOIN public.conversation_turns t ON t.id = w.turn_id
        WHERE w.user_id = p_user_id AND f.state = 'CONFIRMED' AND w.span_start IS NOT NULL
          AND pg_catalog.strpos(pg_catalog.substr(t.content, w.span_start + 1, w.span_end - w.span_start), pg_catalog.btrim(m.content, E' \t\n\r.،؛؟!')) > 0
          AND t.id = ANY (cognition_private.memory_origin_turns_v1(p_user_id, ARRAY[m.id]))));
END$$;

-- A Reading every support of which was forgotten: deleted, or resting only on forgotten words.
CREATE FUNCTION cognition_private.reading_withheld_v1(p_user_id uuid, p_reading_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.forgetting_confirmed_v1(p_user_id) AND EXISTS (
    SELECT 1 FROM public.hypotheses h WHERE h.id = p_reading_id AND h.user_id = p_user_id AND pg_catalog.cardinality(h.supporting_evidence_ids) > 0
       AND NOT EXISTS (SELECT 1 FROM pg_catalog.unnest(h.supporting_evidence_ids) g(link)
                        WHERE public.personal_evidence_memory_id_v1(g.link) IS NULL
                           OR NOT (public.personal_evidence_memory_id_v1(g.link) = ANY (cognition_private.withheld_memories_v1(p_user_id))
                                   OR EXISTS (SELECT 1 FROM cognition_private.suppression_marks s
                                               WHERE s.user_id = p_user_id AND s.subject_kind = 'MEMORY' AND s.subject_id = public.personal_evidence_memory_id_v1(g.link)))))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. QUOTES
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0301_edit('public.get_conversation_focus_runtime_context_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'exact_surface', r.anchor_text$e$, 'to', $e$'exact_surface', cognition_private.shown_unit_v1(p_user_id, r.cu_id, r.anchor_text)$e$)));
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'exact_surface', ie.exact_surface$e$, 'to', $e$'exact_surface', cognition_private.shown_unit_v1(p_user_id, ie.cu_id, ie.exact_surface)$e$),
  jsonb_build_object('from', $e$'committed_cu_text', cu.committed_text$e$, 'to', $e$'committed_cu_text', cognition_private.shown_unit_v1(p_user_id, cu.id, cu.committed_text)$e$)))
  FROM pg_proc p WHERE p.proname = 'get_conversation_thread_identity_dossier_page_v1' AND p.pronamespace = 'public'::regnamespace;
-- What was shown as the mark is cited as the mark: the item is still named by its unit.
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$AND ie.exact_surface = (entry ->> 'exact_surface'))$e$,
    'to', $e$AND (ie.exact_surface = (entry ->> 'exact_surface')
                                 OR ((entry ->> 'exact_surface') = cognition_private.withheld_mark_v1() AND cognition_private.unit_withheld_v1(p_cu.user_id, ie.cu_id))))$e$)))
  FROM pg_proc p WHERE p.proname = 'validate_conversation_thread_lifecycle_decision_v1' AND p.pronamespace = 'public'::regnamespace;
-- The messages a decision about the topics reads beside them.
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'text', un.committed_text$e$, 'to', $e$'text', cognition_private.shown_unit_v1(p_user_id, un.cu_id, un.committed_text)$e$)))
  FROM pg_proc p WHERE p.proname = 'server_read_stewardship_world_v1' AND p.pronamespace = 'public'::regnamespace;
-- The earlier units' own anchors, which the server keeps by place and length: a filler of the same length, never the words.
SELECT pg_temp.isr01_0301_edit('public.get_conversation_focus_thread_runtime_context_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'anchor_text', r.anchor_text$e$, 'to', $e$'anchor_text', CASE WHEN cognition_private.unit_withheld_v1(p_user_id, r.cu_id) THEN pg_catalog.repeat('-', r.span_end - r.span_start) ELSE r.anchor_text END$e$),
  jsonb_build_object('from', $e$'anchor_text', a.anchor_text$e$, 'to', $e$'anchor_text', CASE WHEN cognition_private.unit_withheld_v1(p_user_id, a.cu_id) THEN pg_catalog.repeat('-', a.span_end - a.span_start) ELSE a.anchor_text END$e$)));
-- The subjects a Reading may be grounded in: one whose words are withheld is not offered (kept as stored).
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'FROM jsonb_array_elements(p_universe.entries) AS e(value))', 'to', $e$FROM jsonb_array_elements(p_universe.entries) AS e(value)
     WHERE NOT EXISTS (SELECT 1 FROM public.conversation_reference_resolutions r JOIN public.conversation_units u ON u.id = r.cu_id
                        WHERE r.resolved_handle_id = (e.value ->> 'groundingHandleId')::uuid AND r.anchor_text = (e.value ->> 'subjectText')
                          AND cognition_private.unit_withheld_v1(u.user_id, u.id)))$e$)))
  FROM pg_proc p WHERE p.proname = 'hypothesis_subject_grounding_universe_presentation_v1' AND p.pronamespace = 'public'::regnamespace;
-- It reads what is withheld now.
DO $$ BEGIN EXECUTE (SELECT pg_catalog.format('ALTER FUNCTION %s STABLE', p.oid::regprocedure) FROM pg_proc p WHERE p.proname = 'hypothesis_subject_grounding_universe_presentation_v1' AND p.pronamespace = 'public'::regnamespace); END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT WAS MADE OF THE WORDS
-- ---------------------------------------------------------------------------------------------------------------------
-- A topic's description written before the last forgetting, where the topic holds withheld words (it may sum up what came before
-- its own references). A description written after it is the topic's again.
SELECT pg_temp.isr01_0301_edit('cognition_private.evidence_statement_readable_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'AND (i.session_id IS NULL OR NOT cognition_private.subject_barred_v1',
    'to', $e$AND NOT (i.subject_id IS NOT NULL AND cognition_private.forgetting_confirmed_v1(p_user_id)
                AND i.recorded_at <= (SELECT max(f.confirmed_at) FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED')
                AND EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
                             WHERE x.thread_id = i.subject_id AND x.user_id = p_user_id AND cognition_private.unit_withheld_v1(p_user_id, x.cu_id)))
       AND (i.session_id IS NULL OR NOT cognition_private.subject_barred_v1$e$)));
-- The one list of what is indexed by meaning and found by it: neither embedded nor found.
SELECT pg_temp.isr01_0301_edit('cognition_private.unbarred_knowledge_items_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'WHERE cognition_private.knowledge_item_bar_id_v1(i.item_kind, i.item_id, i.session_id) IS NOT NULL', 'to', $e$WHERE cognition_private.knowledge_item_bar_id_v1(i.item_kind, i.item_id, i.session_id) IS NOT NULL
     AND NOT (i.item_kind = 'TOPIC_NAME_GIST' AND cognition_private.topic_name_withheld_v1(p_user_id, i.item_id))
     AND NOT (i.item_kind = 'MEMORY_ITEM' AND i.item_id = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[]))
     AND NOT (i.item_kind = 'READING' AND cognition_private.reading_withheld_v1(p_user_id, i.item_id))$e$)));
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'AND NOT cognition_private.reading_barred_v1(h.user_id, h.id)', 'to', 'AND NOT cognition_private.reading_barred_v1(h.user_id, h.id) AND NOT cognition_private.reading_withheld_v1(h.user_id, h.id)')))
  FROM pg_proc p WHERE p.proname = 'server_read_reading_embedding_work_v1' AND p.pronamespace = 'public'::regnamespace;

-- What the conversation is given of earlier knowledge, and what a name or a Reading is reviewed against.
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$AND NOT cognition_private.subject_barred_v1(p_user_id, 'MEMORY', m.id)$e$,
    'to', $e$AND NOT cognition_private.subject_barred_v1(p_user_id, 'MEMORY', m.id) AND NOT m.id = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[])$e$)))
  FROM pg_proc p WHERE p.proname = 'server_read_interpretation_earlier_v1' AND p.pronamespace = 'public'::regnamespace;
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$WHERE m.user_id = p_user_id AND ('memory:' || m.id::text) = ANY (h.supporting_evidence_ids))$e$,
    'to', $e$WHERE m.user_id = p_user_id AND ('memory:' || m.id::text) = ANY (h.supporting_evidence_ids) AND NOT m.id = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[]))$e$),
  jsonb_build_object('from', 'WHERE h.user_id = p_user_id AND (p_after IS NULL OR h.id > p_after)', 'to', 'WHERE h.user_id = p_user_id AND (p_after IS NULL OR h.id > p_after) AND NOT cognition_private.reading_withheld_v1(p_user_id, h.id)')))
  FROM pg_proc p WHERE p.proname = 'server_read_sensitive_inference_review_v1' AND p.pronamespace = 'public'::regnamespace;
-- The one filter of what the server may SUPPLY to an analysis (the person's own view has its own, unchanged).
SELECT pg_temp.isr01_0301_edit('public.server_cognition_read_filter_v1(uuid,text,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'WHERE b.kind = p_subject_kind AND b.id = s)', 'to', $e$WHERE b.kind = p_subject_kind AND b.id = s)
      AND NOT (p_subject_kind = 'MEMORY' AND s = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[]))
      AND NOT (p_subject_kind = 'READING' AND cognition_private.reading_withheld_v1(p_user_id, s))$e$)));
-- Memories: the one rule of what may be served, and the readers of the background that select for themselves.
SELECT pg_temp.isr01_0301_edit('cognition_private.servable_memory_ids_v1(uuid,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$WHERE m.user_id = p_user_id AND m.id = ANY (p_ids) AND m.status = 'ACTIVE'$e$,
    'to', $e$WHERE m.user_id = p_user_id AND m.id = ANY (p_ids) AND m.status = 'ACTIVE' AND NOT m.id = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[])$e$)));
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(jsonb_build_object('from', x.f, 'to', x.f || x.t)))
  FROM (VALUES ('cognition_private', 'formation_stretch_memories_v1', $e$WHERE m.user_id = p_user_id AND m.status = 'ACTIVE'$e$, ' AND NOT m.id = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[])'),
               ('public', 'background_known_memories_v4', $e$WHERE m.user_id = v_owner AND m.status = 'ACTIVE'$e$, ' AND NOT m.id = ANY ((SELECT cognition_private.withheld_memories_v1(v_owner))::uuid[])'),
               ('public', 'background_unindexed_memories_v1', $e$WHERE m.user_id = owner_id AND m.status = 'ACTIVE'$e$, ' AND NOT m.id = ANY ((SELECT cognition_private.withheld_memories_v1(owner_id))::uuid[])'),
               ('public', 'background_current_state_memories_v1', $e$WHERE m.user_id = owner_id AND m.status = 'ACTIVE'$e$, ' AND NOT m.id = ANY ((SELECT cognition_private.withheld_memories_v1(owner_id))::uuid[])'),
               ('public', 'server_claim_formation_episode_v3', $e$WHERE m.user_id = v_row.user_id AND m.status = 'ACTIVE'$e$, ' AND NOT m.id = ANY ((SELECT cognition_private.withheld_memories_v1(v_row.user_id))::uuid[])')) x(s, n, f, t)
  JOIN pg_proc p ON p.proname = x.n AND p.pronamespace = x.s::regnamespace;

-- Readings.
SELECT pg_temp.isr01_0301_edit('cognition_private.reply_reading_ids_v1(uuid,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'AND public.hypothesis_reliance_usable_v1(p_user_id, h.id)', 'to', 'AND public.hypothesis_reliance_usable_v1(p_user_id, h.id) AND NOT cognition_private.reading_withheld_v1(p_user_id, h.id)')));
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'AND NOT cognition_private.reading_barred_v1(v_row.user_id, h0.id)', 'to', 'AND NOT cognition_private.reading_barred_v1(v_row.user_id, h0.id) AND NOT cognition_private.reading_withheld_v1(v_row.user_id, h0.id)')))
  FROM pg_proc p WHERE p.proname = 'server_reflection_material_v1' AND p.pronamespace = 'public'::regnamespace;
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$h0.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK')) h$e$,
    'to', $e$h0.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK')
                              AND NOT cognition_private.reading_barred_v1(v_row.user_id, h0.id) AND NOT cognition_private.reading_withheld_v1(v_row.user_id, h0.id)) h$e$)))
  FROM pg_proc p WHERE p.proname = 'server_claim_formation_episode_v3' AND p.pronamespace = 'public'::regnamespace;

-- A call's provisional labels heard before a forgetting confirmed in that conversation.
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$WHERE NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', s.session_id)$e$,
    'to', $e$WHERE NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', s.session_id)
       AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.session_id = s.session_id AND f.state = 'CONFIRMED' AND f.confirmed_at >= s.recorded_at)$e$)))
  FROM pg_proc p WHERE p.proname = 'server_read_call_attention_hints_v1' AND p.pronamespace = 'public'::regnamespace;
SELECT pg_temp.isr01_0301_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'live', CASE WHEN v_live.call_id IS NULL THEN NULL ELSE$e$,
    'to', $e$'live', CASE WHEN v_live.call_id IS NULL
                          OR EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.session_id = v_live.session_id AND f.state = 'CONFIRMED' AND f.confirmed_at >= v_live.recorded_at)
                          THEN NULL ELSE$e$)))
  FROM pg_proc p WHERE p.proname = 'server_read_consolidation_scope_v1' AND p.pronamespace = 'public'::regnamespace;
-- The call's own running understanding keeps earlier speech in memory: it asks, before each request, whether something of this
-- conversation was forgotten since, and which of its open subjects it must not say again.
CREATE FUNCTION public.server_call_attention_withheld_v1(p_user_id uuid, p_call_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH c AS (SELECT k.session_id FROM voice_private.calls k WHERE k.id = p_call_id AND k.user_id = p_user_id),
  f AS (SELECT max(s.confirmed_at) AS at FROM cognition_private.forget_scopes s JOIN c ON c.session_id = s.session_id WHERE s.user_id = p_user_id AND s.state = 'CONFIRMED')
  SELECT jsonb_build_object('at', to_char(f.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
    'subjects', CASE WHEN f.at IS NULL THEN '[]'::jsonb ELSE (
      SELECT coalesce(jsonb_agg(z.track || ':' || z.subject_key ORDER BY z.track, z.subject_key), '[]'::jsonb) FROM (
        SELECT DISTINCT ON (e.track, e.subject_key) e.track, e.subject_key, e.op, e.recorded_at FROM voice_private.call_attention_events e
         WHERE e.call_id = p_call_id AND e.user_id = p_user_id ORDER BY e.track, e.subject_key, e.event_seq DESC) z
       WHERE z.op = 'SET' AND z.recorded_at <= f.at) END) FROM f
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. BOTH PATHS
-- ---------------------------------------------------------------------------------------------------------------------
-- A stored fact the person had forgotten withholds its words whoever they are. (Only the unified path takes a yes about words not
-- learned yet for a forgetting: elsewhere the same outcome says that nothing was found to forget.)
SELECT pg_temp.isr01_0301_edit('cognition_private.record_forget_scope_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$(NEW.outcome = 'TARGET_NOT_FOUND' AND NEW.answers_command_id IS NOT NULL);$e$,
    'to', $e$(NEW.outcome = 'TARGET_NOT_FOUND' AND NEW.answers_command_id IS NOT NULL
                                                        AND EXISTS (SELECT 1 FROM cognition_private.unified_people u WHERE u.user_id = NEW.user_id));$e$),
  jsonb_build_object('from', 'IF NOT EXISTS (SELECT 1 FROM cognition_private.unified_people u WHERE u.user_id = NEW.user_id) THEN RETURN NULL; END IF;', 'to', '')));
SELECT pg_temp.isr01_0301_edit('cognition_private.withhold_origin_of_deleted_memory_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'IF NOT EXISTS (SELECT 1 FROM cognition_private.unified_people u WHERE u.user_id = NEW.user_id) THEN RETURN NULL; END IF;', 'to', '')));
SELECT pg_temp.isr01_0301_edit('public.server_read_begin_v1(uuid,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$THEN RETURN jsonb_build_object('unified', false, 'withheld', false); END IF;$e$,
    'to', $e$THEN
    RETURN jsonb_build_object('unified', false, 'withheld', EXISTS (SELECT 1 FROM public.conversation_turns t CROSS JOIN LATERAL cognition_private.withheld_spans_v1(t.id) w
                                                                     WHERE t.id = ANY (p_turn_ids) AND t.user_id = p_user_id));
  END IF;$e$)));
DROP FUNCTION pg_temp.isr01_0301_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['cognition_private.withheld_memories_v1(uuid)', 'cognition_private.reading_withheld_v1(uuid,uuid)', 'public.server_call_attention_withheld_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', r);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', r);
  END LOOP;
  GRANT EXECUTE ON FUNCTION public.server_call_attention_withheld_v1(uuid, uuid) TO service_role;
END$$;
