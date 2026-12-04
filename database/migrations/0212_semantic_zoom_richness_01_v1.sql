-- =====================================================================================================================
-- 0212 — SEMANTIC-ZOOM-RICHNESS-01 (RECOVERY-01 Task 5): the historical statement authority of a Replay moment, and the
-- person's conversations of one topic, paginated (the Product Owner's "Final PO Visual Approval, Controlled Contract
-- Correction & CP-1 / CP-2 Execution Authorization", 2026-12-03; the controlled amendment H-1 – H-8 and §3:
-- docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_SEMANTIC_ZOOM_RICHNESS_01_CONTROLLED_AMENDMENT_v1.0.md).
--
-- READS ONLY. Nothing is written, no table is added, no earlier migration is edited, no gate is added:
--
--   A1. replay_private.reading_evidence_at_v1 (no role): H-3. For one Reading of a moment, the evidence as it stood at the
--       moment's represented position TC - the 0151 / 0152 core's own rule, applied to the inputs the 0072 law makes
--       available at TC - and whether that record is available at all:
--         reliance  RELIED | NOT_RELIED_REVIEW_PENDING | NOT_RELIED_NO_REMAINING_SUPPORT | UNKNOWN
--         record    RECORDED | NONE_EXISTED | UNAVAILABLE_PRE_GATE | UNAVAILABLE_UNPOSITIONED
--       A wall-clock value only CLASSIFIES a record as unavailable (the R-C5 mapping 0072 already uses); it never makes an
--       event available. The 0072 law, the core and every projection are unchanged.
--   A2. replay_private / public.read_my_replay_moment_analysis_v4 (authenticated): the moment read v3 unchanged and, only
--       when AVAILABLE, per Reading `relianceAtTc`, `evidenceRecordAtTc` and `presentRestriction` (H-1), its words only
--       where H-2 allows them (gated here, on the server), and no Material the person has since withdrawn (H-4). It wraps
--       v3 outside the point digest, as v2 / v3 do. Same answer under the same inputs and authorization (H-5).
--   A3. P-1 legacy (§3): the moment reads v1 / v2 / v3 - public wrappers and replay_private definers - lose `authenticated`
--       EXECUTE. v4 supersedes them; v4 reaches v3 (and v3 v2, v2 v1) only as their owner, inside the definer chain.
--   B.  public.get_my_thread_conversations_v1 (authenticated): E-B. The caller's conversations in which one of their own
--       topics grew - the 0204 / 0210 membership law inverted (a focus binding, a unit result or the establishment; no
--       single association is required) - newest first, 50 per page, keyset-paginated, never capped.
--
-- Unchanged: 0072 (V1, the law, the digest), 0151 / 0152 / 0186 (the core and its standing), 0200 / 0210 (projection v2
-- and its present gate - H-6), 0169 / 0208 / 0209 / 0211 bodies, every grant not named here, user isolation, erasure.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- A1. The evidence of one Reading as it stood at TC (H-3).
--   p_materials / p_participations are the moment's own V1 answer at TC (the analysis' `materials` - statusAtTc already
--   carries the R-C5 expiry - and `evidence_participations`), so nothing here re-derives an availability V1 decided.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION replay_private.reading_evidence_at_v1(
  p_user_id uuid, p_session_id uuid, p_tc integer, p_hypothesis_id uuid, p_materials jsonb, p_participations jsonb
) RETURNS TABLE (reliance text, record text)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_baseline bigint;
  v_wall timestamptz;
  v_gate timestamptz;
  v_links jsonb;
  v_detached boolean;
  v_detached_supporting boolean;
  v_unpositioned boolean;
  v_tainted boolean;
  v_had_support boolean;
  v_current_support boolean;
BEGIN
  SELECT b.baseline_world_version INTO v_baseline FROM public.session_historical_baselines b
   WHERE b.session_id = p_session_id AND b.user_id = p_user_id;
  v_wall := public.historical_session_position_wall_time_v1(p_session_id, p_tc);
  -- The 0152 gate's own instant: the legacy backfill's rows (one transaction). Absent: this deployment holds no
  -- pre-gate Material the backfill could date, and every moment is evaluated as after the gate (the protective side).
  SELECT min(a.created_at) INTO v_gate FROM public.memory_subject_attributions a WHERE a.basis = 'LEGACY_FIRST_PERSON_CAPTURE';

  SELECT coalesce(jsonb_agg(p.value), '[]'::jsonb) INTO v_links
    FROM jsonb_array_elements(coalesce(p_participations, '[]'::jsonb)) AS p(value)
   WHERE p.value ->> 'hypothesisId' = p_hypothesis_id::text;

  -- A 0151 detach available at TC (only WITHDRAWN links are ever detached: 0151's link-removal invariant).
  SELECT EXISTS (SELECT 1 FROM public.historical_evidence_participation_events e
                  WHERE e.user_id = p_user_id AND e.hypothesis_id = p_hypothesis_id AND e.event_kind = 'DETACHED'
                    AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc)
                         OR e.world_version <= v_baseline)),
         EXISTS (SELECT 1 FROM public.historical_evidence_participation_events e
                  WHERE e.user_id = p_user_id AND e.hypothesis_id = p_hypothesis_id AND e.event_kind = 'DETACHED'
                    AND e.evidence_role = 'SUPPORTING'
                    AND ((e.session_id = p_session_id AND e.session_position IS NOT NULL AND e.session_position <= p_tc)
                         OR e.world_version <= v_baseline))
    INTO v_detached, v_detached_supporting;

  -- An input that could change the verdict, NOT available at TC, not anchored later in this Session, yet recorded at or
  -- before TC's wall time: a world-only (or other-Session) event whose order against TC the record cannot give.
  v_unpositioned :=
    EXISTS (SELECT 1 FROM public.historical_evidence_participation_events e
             WHERE e.user_id = p_user_id AND e.hypothesis_id = p_hypothesis_id
               AND e.world_version > v_baseline
               AND NOT (e.session_id IS NOT DISTINCT FROM p_session_id AND e.session_position IS NOT NULL)
               AND e.created_at <= v_wall)
    OR EXISTS (SELECT 1 FROM public.historical_material_events m
                JOIN jsonb_array_elements(v_links) AS l(value) ON (l.value ->> 'memoryId')::uuid = m.memory_id
               WHERE m.user_id = p_user_id AND m.event_kind = 'STATUS_TRANSITION'
                 AND m.world_version > v_baseline
                 AND NOT (m.session_id IS NOT DISTINCT FROM p_session_id AND m.session_position IS NOT NULL)
                 AND m.created_at <= v_wall);

  IF jsonb_array_length(v_links) = 0 AND NOT v_detached THEN
    IF v_unpositioned THEN
      RETURN QUERY SELECT 'UNKNOWN'::text, 'UNAVAILABLE_UNPOSITIONED'::text;
    ELSE
      RETURN QUERY SELECT 'RELIED'::text, 'NONE_EXISTED'::text;
    END IF;
    RETURN;
  END IF;
  IF v_gate IS NOT NULL AND v_wall < v_gate THEN
    RETURN QUERY SELECT 'UNKNOWN'::text, 'UNAVAILABLE_PRE_GATE'::text;
    RETURN;
  END IF;
  IF v_unpositioned THEN
    RETURN QUERY SELECT 'UNKNOWN'::text, 'UNAVAILABLE_UNPOSITIONED'::text;
    RETURN;
  END IF;

  -- The core's own rule (0151 / 0152's evidence-change core over 0186's evidence standing - neither predicate is called here), with
  -- each input as it stood at TC: the status V1 gives at TC, the immutable source and type, and the immutable subject
  -- attribution (a legacy-backfill attribution only once its own instant has passed).
  WITH standing AS (
    SELECT l.value ->> 'role' AS role,
      CASE
        WHEN mt.value ->> 'statusAtTc' IN ('DELETED','DISABLED') THEN 'WITHDRAWN'
        WHEN mt.value ->> 'statusAtTc' = 'SUPERSEDED' THEN 'CORRECTED'
        WHEN mt.value ->> 'statusAtTc' IN ('ACTIVE','EXPIRED') AND mt.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR')
             AND mt.value ->> 'type' <> 'DERIVED_INSIGHT' AND a.subject = 'OTHER' THEN 'NOT_SELF'
        WHEN mt.value ->> 'statusAtTc' IN ('ACTIVE','EXPIRED') AND mt.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR')
             AND mt.value ->> 'type' <> 'DERIVED_INSIGHT' AND a.subject IS NULL THEN 'UNATTRIBUTED'
        WHEN mt.value ->> 'statusAtTc' = 'EXPIRED' THEN 'LAPSED'
        WHEN mt.value ->> 'statusAtTc' = 'ACTIVE' AND mt.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR')
             AND mt.value ->> 'type' <> 'DERIVED_INSIGHT' AND a.subject = 'SELF' THEN 'CURRENT'
        ELSE 'OTHER' END AS standing
      FROM jsonb_array_elements(v_links) AS l(value)
      LEFT JOIN LATERAL (
        SELECT x.value, x.value ->> 'source' AS source FROM jsonb_array_elements(coalesce(p_materials, '[]'::jsonb)) AS x(value)
         WHERE x.value ->> 'id' = l.value ->> 'memoryId' LIMIT 1) mt ON true
      LEFT JOIN public.memory_subject_attributions a
        ON a.memory_id = (l.value ->> 'memoryId')::uuid AND a.user_id = p_user_id
       AND (a.basis <> 'LEGACY_FIRST_PERSON_CAPTURE' OR a.created_at <= v_wall)
  )
  SELECT v_detached OR EXISTS (SELECT 1 FROM standing s WHERE s.standing IN ('WITHDRAWN','CORRECTED','NOT_SELF','UNATTRIBUTED')),
         EXISTS (SELECT 1 FROM standing s WHERE s.role = 'SUPPORTING') OR v_detached_supporting,
         EXISTS (SELECT 1 FROM standing s WHERE s.role = 'SUPPORTING' AND s.standing = 'CURRENT')
    INTO v_tainted, v_had_support, v_current_support;

  RETURN QUERY SELECT
    CASE WHEN v_had_support AND NOT v_current_support THEN 'NOT_RELIED_NO_REMAINING_SUPPORT'
         WHEN v_tainted THEN 'NOT_RELIED_REVIEW_PENDING'
         ELSE 'RELIED' END,
    'RECORDED'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- A2. The moment read v4: v3's answer, and - only when AVAILABLE - the H-1 answers per Reading, the words only where H-2
--     allows them, and no Material the person has since withdrawn (H-4: DELETED / DISABLED, whose only writers are the
--     person's own Memory commands).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION replay_private.read_my_replay_moment_analysis_v4(
  p_replay_id uuid, p_replay_version_id uuid, p_selected_ordinal integer
) RETURNS TABLE (outcome text, selected_ordinal integer, tc integer, analysis jsonb, thread_names jsonb, thread_relations jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_row record;
  v_session uuid;
  v_withdrawn uuid[];
  v_analysis jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  FOR v_row IN SELECT r.* FROM replay_private.read_my_replay_moment_analysis_v3(p_replay_id, p_replay_version_id, p_selected_ordinal) r LOOP
    v_analysis := v_row.analysis;
    IF v_row.outcome = 'AVAILABLE' THEN
      SELECT m.personal_session_id INTO v_session
        FROM public.replay_versions v
        JOIN public.replays rp ON rp.id = v.replay_id AND rp.created_by_user_id = v_user
        JOIN public.replay_source_manifest_versions m ON m.id = v.source_manifest_version_id AND m.source_class = 'MY_WORLD'
       WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id;
      SELECT coalesce(array_agg(mm.id), ARRAY[]::uuid[]) INTO v_withdrawn
        FROM public.memories mm
       WHERE mm.user_id = v_user AND mm.status IN ('DELETED','DISABLED')
         AND mm.id IN (SELECT (e.value ->> 'id')::uuid FROM jsonb_array_elements(coalesce(v_analysis -> 'materials', '[]'::jsonb)) AS e(value));
      WITH judged AS (
        SELECT e.ordinality, e.value, j.reliance, j.record,
               CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v_analysis -> 'evidence_participations', '[]'::jsonb)) AS p(value)
                                  WHERE p.value ->> 'hypothesisId' = e.value ->> 'id' AND p.value ->> 'role' = 'SUPPORTING'
                                    AND (p.value ->> 'memoryId')::uuid = ANY (v_withdrawn))
                    THEN 'SUPPORT_WITHDRAWN_BY_YOU' ELSE 'NONE' END AS restriction
          FROM jsonb_array_elements(coalesce(v_analysis -> 'readings', '[]'::jsonb)) WITH ORDINALITY AS e(value, ordinality)
          CROSS JOIN LATERAL replay_private.reading_evidence_at_v1(
            v_user, v_session, v_row.tc, (e.value ->> 'id')::uuid, v_analysis -> 'materials', v_analysis -> 'evidence_participations') j
      ), shown AS (
        SELECT j.*, (j.reliance IN ('RELIED','UNKNOWN') AND j.restriction = 'NONE') AS words FROM judged j
      )
      SELECT v_analysis || jsonb_build_object(
          'readings', (SELECT coalesce(jsonb_agg(
                         CASE WHEN s.words
                              THEN s.value || jsonb_build_object('relianceAtTc', s.reliance, 'evidenceRecordAtTc', s.record,
                                                                 'presentRestriction', s.restriction)
                              ELSE s.value || jsonb_build_object('statement', NULL, 'assumptions', '[]'::jsonb,
                                                                 'disconfirmingConditions', '[]'::jsonb,
                                                                 'relianceAtTc', s.reliance, 'evidenceRecordAtTc', s.record,
                                                                 'presentRestriction', s.restriction)
                         END ORDER BY s.ordinality), '[]'::jsonb) FROM shown s),
          'confidences', (SELECT coalesce(jsonb_agg(
                         CASE WHEN coalesce((SELECT s.words FROM shown s WHERE s.value ->> 'id' = c.value ->> 'targetReadingId'), false)
                              THEN c.value ELSE c.value || jsonb_build_object('assumptions', '[]'::jsonb) END
                         ORDER BY c.ordinality), '[]'::jsonb)
                         FROM jsonb_array_elements(coalesce(v_analysis -> 'confidences', '[]'::jsonb)) WITH ORDINALITY AS c(value, ordinality)),
          'materials', (SELECT coalesce(jsonb_agg(m.value ORDER BY m.ordinality), '[]'::jsonb)
                          FROM jsonb_array_elements(coalesce(v_analysis -> 'materials', '[]'::jsonb)) WITH ORDINALITY AS m(value, ordinality)
                         WHERE NOT ((m.value ->> 'id')::uuid = ANY (v_withdrawn))),
          'evidence_participations', (SELECT coalesce(jsonb_agg(p.value ORDER BY p.ordinality), '[]'::jsonb)
                          FROM jsonb_array_elements(coalesce(v_analysis -> 'evidence_participations', '[]'::jsonb)) WITH ORDINALITY AS p(value, ordinality)
                         WHERE NOT ((p.value ->> 'memoryId')::uuid = ANY (v_withdrawn))))
        INTO v_analysis;
    END IF;
    RETURN QUERY SELECT v_row.outcome, v_row.selected_ordinal, v_row.tc, v_analysis, v_row.thread_names, v_row.thread_relations;
  END LOOP;
END$$;

CREATE FUNCTION public.read_my_replay_moment_analysis_v4(p_replay_id uuid, p_replay_version_id uuid, p_selected_ordinal integer)
RETURNS TABLE (outcome text, selected_ordinal integer, tc integer, analysis jsonb, thread_names jsonb, thread_relations jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.outcome, r.selected_ordinal, r.tc, r.analysis, r.thread_names, r.thread_relations
    FROM replay_private.read_my_replay_moment_analysis_v4(p_replay_id, p_replay_version_id, p_selected_ordinal) r;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- B. E-B: the caller's conversations in which one of their topics grew, newest first, 50 per page (keyset), no cap.
--    Membership is 0204 / 0210's law inverted: a focus binding OR a unit result OR the establishment - any one suffices.
--    The title and the opening follow 0197's catalog rules. `covered`: whether the conversation has a historical
--    projection to land in (0072 coverage); an uncovered one is still listed.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.get_my_thread_conversations_v1(
  p_thread_id uuid, p_after_latest_at timestamptz DEFAULT NULL, p_after_session_id uuid DEFAULT NULL, p_limit integer DEFAULT 50
) RETURNS TABLE (session_id uuid, latest_sp integer, latest_at timestamptz, title text, opening text, covered boolean, more boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF p_thread_id IS NULL OR (p_after_latest_at IS NULL) <> (p_after_session_id IS NULL)
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'THREAD_CONVERSATIONS_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
  WITH bound AS (
    SELECT b.session_id AS sid, b.bound_sp AS sp FROM public.conversation_thread_focus_bindings b
     WHERE b.thread_id = p_thread_id AND b.user_id = caller
    UNION ALL
    SELECT r.session_id, r.session_position FROM public.conversation_thread_semantic_unit_results r
     WHERE r.thread_id = p_thread_id AND r.user_id = caller
    UNION ALL
    SELECT t.established_session_id, t.established_sp FROM public.conversation_threads t
     WHERE t.id = p_thread_id AND t.user_id = caller AND t.established_session_id IS NOT NULL
  ), latest AS (
    SELECT bound.sid, max(bound.sp) AS sp FROM bound GROUP BY bound.sid
  ), keyed AS (
    SELECT l.sid, l.sp, coalesce(u.created_at, s.created_at) AS at
      FROM latest l
      JOIN public.conversation_sessions s ON s.id = l.sid AND s.user_id = caller
      LEFT JOIN public.conversation_units u ON u.session_id = l.sid AND u.session_position = l.sp AND u.user_id = caller
  ), page AS (
    SELECT k.* FROM keyed k
     WHERE p_after_latest_at IS NULL OR (k.at, k.sid) < (p_after_latest_at, p_after_session_id)
     ORDER BY k.at DESC, k.sid DESC
     LIMIT p_limit + 1
  ), numbered AS (
    SELECT p.*, row_number() OVER (ORDER BY p.at DESC, p.sid DESC) AS n, count(*) OVER () AS total FROM page p
  )
  SELECT n.sid, n.sp, n.at, t.title, o.opening, coalesce(c.coverage_state = 'COVERED', false), n.total > p_limit
    FROM numbered n
    LEFT JOIN LATERAL (
      SELECT l.title FROM public.conversation_session_titles l
       WHERE l.session_id = n.sid AND l.user_id = caller ORDER BY l.id DESC LIMIT 1) t ON true
    LEFT JOIN LATERAL (
      SELECT left(btrim(regexp_replace(ct.content, '\s+', ' ', 'g')), 120) AS opening FROM public.conversation_turns ct
       WHERE ct.session_id = n.sid AND ct.user_id = caller AND ct.role = 'USER'
       ORDER BY ct.created_at ASC, ct.id ASC LIMIT 1) o ON true
    LEFT JOIN public.session_historical_coverage c ON c.session_id = n.sid AND c.user_id = caller
   WHERE n.n <= p_limit
   ORDER BY n.at DESC, n.sid DESC;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- OWNERSHIP AND GRANTS: postgres-owned; the H-3 rule reaches no role; v4 (both halves) and E-B reach `authenticated`
-- only; the superseded moment reads v1 / v2 / v3 (both halves) no longer reach any client role.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'replay_private.reading_evidence_at_v1(uuid,uuid,integer,uuid,jsonb,jsonb)',
    'replay_private.read_my_replay_moment_analysis_v4(uuid,uuid,integer)',
    'public.read_my_replay_moment_analysis_v4(uuid,uuid,integer)',
    'public.get_my_thread_conversations_v1(uuid,timestamptz,uuid,integer)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
  END LOOP;
  -- A3 (P-1 legacy): superseded by v4.
  FOREACH fn IN ARRAY ARRAY[
    'public.read_my_replay_moment_analysis_v1(uuid,uuid,integer)',
    'replay_private.read_my_replay_moment_analysis_v1(uuid,uuid,integer)',
    'public.read_my_replay_moment_analysis_v2(uuid,uuid,integer)',
    'replay_private.read_my_replay_moment_analysis_v2(uuid,uuid,integer)',
    'public.read_my_replay_moment_analysis_v3(uuid,uuid,integer)',
    'replay_private.read_my_replay_moment_analysis_v3(uuid,uuid,integer)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
  END LOOP;
END$$;

GRANT EXECUTE ON FUNCTION
  replay_private.read_my_replay_moment_analysis_v4(uuid, uuid, integer),
  public.read_my_replay_moment_analysis_v4(uuid, uuid, integer),
  public.get_my_thread_conversations_v1(uuid, timestamptz, uuid, integer)
  TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    IF has_function_privilege('authenticated', 'replay_private.reading_evidence_at_v1(uuid,uuid,integer,uuid,jsonb,jsonb)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.read_my_replay_moment_analysis_v4(uuid,uuid,integer)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.get_my_thread_conversations_v1(uuid,timestamptz,uuid,integer)', 'EXECUTE') THEN
      RAISE EXCEPTION '0212: the moment words reach a client only through v4, and the H-3 rule reaches no role';
    END IF;
    FOREACH fn IN ARRAY ARRAY[
      'public.read_my_replay_moment_analysis_v1(uuid,uuid,integer)', 'replay_private.read_my_replay_moment_analysis_v1(uuid,uuid,integer)',
      'public.read_my_replay_moment_analysis_v2(uuid,uuid,integer)', 'replay_private.read_my_replay_moment_analysis_v2(uuid,uuid,integer)',
      'public.read_my_replay_moment_analysis_v3(uuid,uuid,integer)', 'replay_private.read_my_replay_moment_analysis_v3(uuid,uuid,integer)'] LOOP
      IF has_function_privilege('authenticated', fn, 'EXECUTE') THEN
        RAISE EXCEPTION '0212: the superseded moment read % still reaches authenticated', fn;
      END IF;
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND (has_function_privilege('anon', 'public.read_my_replay_moment_analysis_v4(uuid,uuid,integer)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.get_my_thread_conversations_v1(uuid,timestamptz,uuid,integer)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0212: no anonymous read';
  END IF;
END$$;

COMMIT;
