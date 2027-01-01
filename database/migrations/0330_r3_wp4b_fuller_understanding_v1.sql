-- R3 WP4-B, AM-02: an understanding that now lives whole in a fuller one. Approved by the Product Owner on 2026-12-31
-- (docs/final-roadmap/ANDEEL_R3_WP3_MERGE_WP2_INTEGRATION_AND_WP4B_AUTHORIZATION_PO_DECISION_2026-12-31.md section 5). No provider call, no row changed
-- or removed. Forward only.
--
-- Luna names it (`absorbs`), and only she. It leaves what is current with a standing of its own, ABSORBED, and not RETIRED: it was not wrong. It keeps its
-- words, its evidence and its history, so the map and Replay say of it what was true at each moment. The fuller one is recorded as grown from it, so what is
-- forgotten, corrected or deleted in it reaches the fuller one (0314). If no fuller understanding holds it any more, it stands again as it stood.

ALTER TABLE public.hypotheses DROP CONSTRAINT hypotheses_status_check, ADD CONSTRAINT hypotheses_status_check
  CHECK (status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REJECTED', 'RETIRED', 'REOPENED', 'ABSORBED'));
ALTER TABLE public.hypothesis_lifecycle_transitions
  DROP CONSTRAINT hypothesis_lifecycle_transitions_before_status_check, ADD CONSTRAINT hypothesis_lifecycle_transitions_before_status_check
    CHECK (before_status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REJECTED', 'RETIRED', 'REOPENED', 'ABSORBED')),
  DROP CONSTRAINT hypothesis_lifecycle_transitions_after_status_check, ADD CONSTRAINT hypothesis_lifecycle_transitions_after_status_check
    CHECK (after_status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REJECTED', 'RETIRED', 'REOPENED', 'ABSORBED'));
ALTER TABLE cognition_private.reading_sources ADD COLUMN absorbed boolean NOT NULL DEFAULT false;

CREATE FUNCTION pg_temp.r3_0330_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_text text := replace(pg_catalog.pg_get_functiondef(p_function), E'\r\n', E'\n');
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    IF (length(v_text) - length(replace(v_text, replace(e ->> 'from', E'\r\n', E'\n'), ''))) <> length(replace(e ->> 'from', E'\r\n', E'\n')) THEN
      RAISE EXCEPTION '0330 cannot find its place in %', p_function;
    END IF;
    v_text := replace(v_text, replace(e ->> 'from', E'\r\n', E'\n'), e ->> 'to');
  END LOOP;
  EXECUTE v_text;
END$$;

SELECT pg_temp.r3_0330_edit('public.hypothesis_lifecycle_transition_allowed_v1(text, text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  RETURN CASE p_from_status$e$, 'to', $e$  -- R3 WP4-B (0330): into a fuller understanding, and back as it stood when none holds it.
  IF p_to_status = 'ABSORBED' THEN RETURN p_from_status IN ('ACTIVE','SUPPORTED','MIXED','WEAK'); END IF;
  IF p_from_status = 'ABSORBED' THEN RETURN p_to_status IN ('ACTIVE','SUPPORTED','MIXED','WEAK'); END IF;
  RETURN CASE p_from_status$e$)));

-- A disagreement the person holds open about an understanding is never closed by absorbing it: it stays current (below).

/* Stands again: what no fuller understanding holds any more (it no longer holds, was deleted, or may not be used). As it stood before. */
CREATE FUNCTION cognition_private.return_absorbed_readings_v1(p_user_id uuid, p_session_id uuid) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item record;
  v_out uuid[];
  v_count integer := 0;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.user_id = p_user_id AND h.status = 'ABSORBED') THEN RETURN 0; END IF;
  v_out := ARRAY(SELECT b.id FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = 'READING') || cognition_private.withheld_readings_v1(p_user_id);
  LOOP
    SELECT h.id, h.version, (SELECT t.before_status FROM public.hypothesis_lifecycle_transitions t WHERE t.hypothesis_id = h.id AND t.user_id = p_user_id AND t.after_status = 'ABSORBED'
                              ORDER BY t.after_version DESC LIMIT 1) AS stood INTO v_item
      FROM public.hypotheses h
     WHERE h.user_id = p_user_id AND h.status = 'ABSORBED' AND NOT h.id = ANY (v_out)
       AND NOT EXISTS (SELECT 1 FROM cognition_private.reading_sources g JOIN public.hypotheses f ON f.id = g.reading_id AND f.user_id = p_user_id
                        WHERE g.source_reading_id = h.id AND g.user_id = p_user_id AND g.absorbed AND f.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'ABSORBED') AND NOT f.id = ANY (v_out))
     ORDER BY h.id LIMIT 1;
    EXIT WHEN NOT FOUND;
    BEGIN
      PERFORM public.historical_capture_begin_v1(p_user_id, p_session_id, false);
      PERFORM 1 FROM public.transition_hypothesis_core_v1(p_user_id, v_item.id, v_item.version, v_item.stood, 'KNOWLEDGE_FORMATION');
    EXCEPTION WHEN SQLSTATE '22023' OR SQLSTATE 'PT409' THEN
      RETURN v_count; -- It stays as it is; it is looked at again the next time something is understood.
    END;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END$$;
ALTER FUNCTION cognition_private.return_absorbed_readings_v1(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION cognition_private.return_absorbed_readings_v1(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

/* One known understanding enters the new one. What may not be (another person's, no longer current, withheld, disagreed with) is left as it is, and
   so is one whose step is refused; the fuller one is formed either way. */
CREATE FUNCTION cognition_private.absorb_reading_v1(p_user_id uuid, p_fuller_id uuid, p_reading_id uuid) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_version integer;
BEGIN
  SELECT h.version INTO v_version FROM public.hypotheses h
   WHERE h.id = p_reading_id AND h.user_id = p_user_id AND h.id <> p_fuller_id AND h.origin = 'SYSTEM_GENERATED' AND h.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK')
     AND NOT EXISTS (SELECT 1 FROM public.understanding_contests c WHERE c.hypothesis_id = h.id AND c.user_id = p_user_id AND c.lifecycle = 'UNDER_REVIEW')
     AND NOT cognition_private.reading_barred_v1(p_user_id, h.id) AND NOT cognition_private.reading_withheld_v1(p_user_id, h.id) FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO cognition_private.reading_sources (reading_id, user_id, source_reading_id, absorbed) VALUES (p_fuller_id, p_user_id, p_reading_id, true)
    ON CONFLICT (reading_id, source_reading_id) DO UPDATE SET absorbed = true;
  PERFORM 1 FROM public.transition_hypothesis_core_v1(p_user_id, p_reading_id, v_version, 'ABSORBED', 'KNOWLEDGE_FORMATION');
  -- A part of their life that held it holds the fuller one.
  INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id)
    SELECT l.context_id, l.user_id, 'READING', p_fuller_id FROM cognition_private.living_context_links l WHERE l.user_id = p_user_id AND l.kind = 'READING' AND l.item_id = p_reading_id ON CONFLICT DO NOTHING;
  RETURN true;
EXCEPTION WHEN SQLSTATE '22023' OR SQLSTATE 'PT409' THEN
  RETURN false;
END$$;
ALTER FUNCTION cognition_private.absorb_reading_v1(uuid, uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION cognition_private.absorb_reading_v1(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

SELECT pg_temp.r3_0330_edit('cognition_private.apply_knowledge_formation_v1(uuid, uuid, jsonb, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  -- New Readings: created as$e$, 'to', $e$  PERFORM cognition_private.return_absorbed_readings_v1(p_user_id, p_session_id); -- R3 WP4-B (0330)

  -- New Readings: created as$e$),
  jsonb_build_object('from', $e$        SELECT DISTINCT v_id, p_user_id, g.id::uuid FROM jsonb_array_elements_text(coalesce(v_item -> 'grewFrom', '[]')) g(id);$e$, 'to', $e$        SELECT DISTINCT v_id, p_user_id, g.id::uuid FROM jsonb_array_elements_text(coalesce(v_item -> 'grewFrom', '[]')) g(id);
      -- R3 WP4-B (0330): what now lives whole in it.
      PERFORM cognition_private.absorb_reading_v1(p_user_id, v_id, a.id::uuid) FROM (SELECT DISTINCT x.id FROM jsonb_array_elements_text(coalesce(v_item -> 'absorbs', '[]')) x(id) ORDER BY x.id) a;$e$),
  -- and it belongs to the topics they belonged to, so none of them loses what is understood of it
  jsonb_build_object('from', $e$            CROSS JOIN LATERAL voice_private.call_attention_turn_threads_v1(x.source_turn_id) t(thread_id));$e$, 'to', $e$            CROSS JOIN LATERAL voice_private.call_attention_turn_threads_v1(x.source_turn_id) t(thread_id)
          UNION SELECT b.thread_id FROM cognition_private.reading_sources g JOIN public.thread_reading_bindings b ON b.hypothesis_id = g.source_reading_id AND b.user_id = p_user_id AND b.unbound_sp IS NULL WHERE g.reading_id = v_id AND g.absorbed);$e$)));
SELECT pg_temp.r3_0330_edit('cognition_private.knowledge_formation_shape_valid_v2(jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$<> 6 + (r.v ? 'grewFrom')::integer$e$, 'to', $e$<> 6 + (r.v ? 'grewFrom')::integer + (r.v ? 'absorbs')::integer
                    OR (r.v ? 'absorbs' AND CASE WHEN jsonb_typeof(r.v -> 'absorbs') = 'array' THEN
                              EXISTS (SELECT 1 FROM jsonb_array_elements(r.v -> 'absorbs') e(v) WHERE jsonb_typeof(e.v) <> 'string' OR (e.v #>> '{}') !~ v_uuid) ELSE true END)$e$)));
-- What is being forgotten is looked for in it too: it is still shown in the history, and may stand again.
SELECT pg_temp.r3_0330_edit('cognition_private.forget_items_v1(cognition_private.forget_scopes, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED') AND h.created_at <= p.until$e$, 'to',
                             $e$h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED', 'ABSORBED') AND h.created_at <= p.until$e$)));
SELECT pg_temp.r3_0330_edit('personal_data_private.build_personal_export_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$WHEN h.status = 'REOPENED' THEN 'being reconsidered'$e$, 'to', $e$WHEN h.status = 'REOPENED' THEN 'being reconsidered'
                                      WHEN h.status = 'ABSORBED' THEN 'part of a fuller understanding'$e$),
  jsonb_build_object('from', $e$h.status IN ('REOPENED', 'REJECTED', 'RETIRED')$e$, 'to', $e$h.status IN ('REOPENED', 'REJECTED', 'RETIRED', 'ABSORBED')$e$)));

NOTIFY pgrst, 'reload schema';
