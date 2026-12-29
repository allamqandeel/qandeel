-- Protection & Memory Control Completion, part 4 (QAN-BL-INTEL-52 j): knowledge that waits for Luna's review reaches her, and only her own answer releases it.
-- Since 0290 a Memory written from another that was since corrected or ended is held back "until the model has had it before it". Reflect's material has put it first and
-- marked it, and the application's general filter then took it away: she never saw one, and none was released except by the mark of having been shown.
--   * held_for_review_v1 tells what waits BECAUSE A SUPPORT WAS CORRECTED OR ENDED from what is tainted: written from something deleted, forgotten, found by a forgetting,
--     or barred for any other reason. The tainted is given to no model, held or not.
--   * Reflect's material holds only the first kind, each with what became of its support, where that may be told.
--   * What rests on something that still waits, waits with it (it was written while the other was undecided); it needs no decision of its own once that one is taken.
--   * The search for what to forget reads what waits, and the understandings that wait with it: unread, it would come back after the review with the matter in it.
-- No engine, timer or request is added. Forward only.

CREATE FUNCTION pg_temp.pmc_0319_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(v_edit ->> 'from', E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0319: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, replace(v_edit ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_definition;
END$$;

-- 1. What rests on something that waits, waits with it.
SELECT pg_temp.pmc_0319_edit('cognition_private.memories_pending_review_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  RETURN QUERY
  SELECT DISTINCT s.memory_id
$e$, 'to', $e$  RETURN QUERY
  WITH RECURSIVE waiting(id) AS (/* 0319 */
  SELECT DISTINCT s.memory_id
$e$),
  jsonb_build_object('from', $e$     AND NOT (s.memory_id = ANY (v_resting));$e$, 'to', $e$     AND NOT (s.memory_id = ANY (v_resting))
  UNION
  SELECT s.memory_id FROM waiting w JOIN cognition_private.memory_evidence_sources s ON s.source_memory_id = w.id AND s.user_id = p_user_id AND s.reviewed_at IS NULL
    JOIN public.memories d ON d.id = s.memory_id AND d.user_id = s.user_id AND d.status = 'ACTIVE'
   WHERE NOT cognition_private.memory_source_independent_v1(p_user_id, s.memory_id)
     AND NOT EXISTS (SELECT 1 FROM cognition_private.suppression_marks k WHERE k.user_id = p_user_id AND k.subject_kind = 'MEMORY' AND k.subject_id = s.memory_id)
     AND NOT (s.memory_id = ANY (v_resting))
  ) SELECT w.id FROM waiting w; /* 0319 */$e$)));

-- A decision on one of these is recorded on the link to what still waits, too.
SELECT pg_temp.pmc_0319_edit('cognition_private.apply_capture_review_v1(uuid,jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  v_stamp timestamptz := pg_catalog.clock_timestamp();$e$, 'to', $e$  v_stamp timestamptz := pg_catalog.clock_timestamp();
  v_waiting uuid[]; /* 0319 */$e$),
  jsonb_build_object('from', $e$  UPDATE cognition_private.memory_evidence_sources s SET reviewed_at = v_stamp$e$, 'to', $e$  v_waiting := ARRAY(SELECT w FROM cognition_private.memories_pending_review_v1(v_user) w);
  UPDATE cognition_private.memory_evidence_sources s SET reviewed_at = v_stamp$e$),
  jsonb_build_object('from', $e$     AND NOT cognition_private.memory_is_current_v1(v_user, s.source_memory_id);$e$, 'to', $e$     AND (NOT cognition_private.memory_is_current_v1(v_user, s.source_memory_id) OR s.source_memory_id = ANY (v_waiting));$e$)));

-- 2. Waiting, and not tainted. Tainted: something it was written from, at any distance, was deleted, forgotten, or is barred for another reason than waiting.
CREATE FUNCTION cognition_private.held_for_review_v1(p_user_id uuid) RETURNS uuid[] LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_waiting uuid[] := ARRAY(SELECT w FROM cognition_private.memories_pending_review_v1(p_user_id) w);
  v_gone uuid[];
BEGIN
  IF cardinality(v_waiting) = 0 THEN RETURN v_waiting; END IF;
  v_gone := cognition_private.memories_of_found_words_v1(p_user_id)
    || ARRAY(SELECT s.subject_id FROM cognition_private.suppression_marks s WHERE s.user_id = p_user_id AND s.subject_kind = 'MEMORY')
    || ARRAY(SELECT c.id FROM cognition_private.owner_deletion_closure_v1(p_user_id) c WHERE c.kind = 'MEMORY')
    || cognition_private.memories_resting_on_barred_v1(p_user_id);
  RETURN ARRAY(
    SELECT w FROM unnest(v_waiting) w
     WHERE NOT EXISTS (
       WITH RECURSIVE under(id) AS (SELECT w UNION SELECT s.source_memory_id FROM under u JOIN cognition_private.memory_evidence_sources s
                                      ON s.memory_id = u.id AND s.user_id = p_user_id AND s.source_memory_id IS NOT NULL)
       SELECT 1 FROM under u LEFT JOIN public.memories m ON m.id = u.id AND m.user_id = p_user_id
        WHERE u.id = ANY (v_gone) OR m.id IS NULL OR m.status NOT IN ('ACTIVE', 'SUPERSEDED')));
END$$;

-- What became of the supports of one of them, in words that may be told: the words before and after, or that it is over. Null where it cannot be told.
CREATE FUNCTION cognition_private.support_changed_v1(p_user_id uuid, p_memory_id uuid, p_withheld uuid[]) RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_agg(c.change ORDER BY c.at DESC, c.id) FROM (
    SELECT b.id, b.updated_at AS at, CASE WHEN n.content IS NOT NULL THEN jsonb_build_object('was', b.content, 'now', n.content) ELSE jsonb_build_object('was', b.content, 'over', true) END AS change
      FROM cognition_private.memory_evidence_sources s JOIN public.memories b ON b.id = s.source_memory_id AND b.user_id = p_user_id AND b.status IN ('ACTIVE', 'SUPERSEDED')
      LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = b.id AND p.user_id = p_user_id
      LEFT JOIN LATERAL (
        WITH RECURSIVE later(id, n) AS (SELECT b.id, 0 UNION SELECT m.id, l.n + 1 FROM later l JOIN public.memories m ON m.supersedes_memory_id = l.id AND m.user_id = p_user_id WHERE l.n < 40)
        SELECT m.id, m.content FROM later l JOIN public.memories m ON m.id = l.id
         WHERE l.n > 0 AND m.id IN (SELECT cognition_private.servable_memory_ids_v1(p_user_id, ARRAY[m.id])) AND cognition_private.memory_is_current_v1(p_user_id, m.id)
         ORDER BY l.n DESC LIMIT 1) n ON true
     WHERE s.memory_id = p_memory_id AND s.user_id = p_user_id AND s.reviewed_at IS NULL AND NOT cognition_private.memory_is_current_v1(p_user_id, b.id)
       AND NOT b.id = ANY (p_withheld) AND (n.content IS NOT NULL OR (b.status = 'ACTIVE' AND p.ended_at IS NOT NULL))
     ORDER BY b.updated_at DESC, b.id LIMIT 3) c
$$;

-- The understandings that wait only because what they rest on waits.
CREATE FUNCTION cognition_private.readings_waiting_v1(p_user_id uuid) RETURNS uuid[] LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_held uuid[] := cognition_private.held_for_review_v1(p_user_id);
  v_other text[];
BEGIN
  IF cardinality(v_held) = 0 THEN RETURN '{}'; END IF;
  v_other := ARRAY(SELECT 'memory:' || b.id::text FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = 'MEMORY' AND NOT b.id = ANY (v_held));
  RETURN ARRAY(
    SELECT h.id FROM public.hypotheses h
     WHERE h.user_id = p_user_id AND h.id = ANY (cognition_private.readings_resting_on_barred_memories_v1(p_user_id))
       AND (h.supporting_evidence_ids || h.contradicting_evidence_ids) && ARRAY(SELECT 'memory:' || x::text FROM unnest(v_held) x)
       AND NOT (h.supporting_evidence_ids || h.contradicting_evidence_ids) && v_other
       AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE (b.kind = 'READING' AND b.id = h.id) OR (b.kind = 'SESSION' AND h.scope = 'CONVERSATION_SESSION:' || b.id::text)
                         OR (b.kind = 'THREAD' AND b.id IN (SELECT t.thread_id FROM public.thread_reading_bindings t WHERE t.user_id = p_user_id AND t.hypothesis_id = h.id)))
       AND NOT EXISTS (SELECT 1 FROM cognition_private.sensitive_inference_exclusions x WHERE x.user_id = p_user_id AND x.subject_kind = 'READING' AND x.subject_id = h.id));
END$$;

-- 3. Reflect's material: what waits and is not tainted, with what changed; nothing else that waits.
SELECT pg_temp.pmc_0319_edit('public.server_reflection_material_v1(uuid,integer,text[],integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  v_review := ARRAY(SELECT r FROM cognition_private.memories_pending_review_v1(v_row.user_id) r);$e$,
    'to', $e$  v_withheld := cognition_private.withheld_memories_v1(v_row.user_id); /* 0319 */
  v_review := ARRAY(SELECT r FROM unnest(cognition_private.held_for_review_v1(v_row.user_id)) r WHERE NOT r = ANY (v_withheld));$e$),
  jsonb_build_object('from', $e$  v_review uuid[];$e$, 'to', $e$  v_review uuid[];
  v_withheld uuid[]; /* 0319 */$e$),
  jsonb_build_object('from', $e$                 'review', m.id = ANY (v_review), 'asked',$e$,
    'to', $e$                 'review', m.id = ANY (v_review), 'changed', CASE WHEN m.id = ANY (v_review) THEN cognition_private.support_changed_v1(v_row.user_id, m.id, v_withheld) END, 'asked',$e$)));

-- The application's second look, before anything is sent: which of them still wait and may be shown.
CREATE FUNCTION public.server_held_for_review_v1(p_user_id uuid, p_memory_ids uuid[]) RETURNS TABLE (subject_id uuid) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_memory_ids IS NULL OR cardinality(p_memory_ids) > 2000 THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY SELECT h FROM unnest(cognition_private.held_for_review_v1(p_user_id)) h WHERE h = ANY (p_memory_ids) AND NOT h = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[]);
END$$;

-- 4. The search for what to forget reads them too.
SELECT pg_temp.pmc_0319_edit('cognition_private.forget_items_v1(cognition_private.forget_scopes,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_scope.user_id) b),$e$,
    'to', $e$AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_scope.user_id) b
     WHERE NOT (b.kind = 'MEMORY' AND b.id = ANY ((SELECT cognition_private.held_for_review_v1(p_scope.user_id))::uuid[]))
       AND NOT (b.kind = 'READING' AND b.id = ANY ((SELECT cognition_private.readings_waiting_v1(p_scope.user_id))::uuid[]))) /* 0319 */,$e$)));

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.held_for_review_v1(uuid)', 'cognition_private.support_changed_v1(uuid,uuid,uuid[])', 'cognition_private.readings_waiting_v1(uuid)', 'public.server_held_for_review_v1(uuid,uuid[])'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
END$$;
GRANT EXECUTE ON FUNCTION public.server_held_for_review_v1(uuid, uuid[]) TO service_role;
