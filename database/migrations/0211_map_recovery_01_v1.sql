-- =====================================================================================================================
-- 0211 — MAP-RECOVERY-01 FIX-2: the person's established topic relations, as an authorized Personal read
-- (the Product Owner's "Final Correction & Completion Authorization", 2026-12-02, D1).
--
-- 0210 stores what QANDEEL understood about a PAIR of the person's topics and WHEN (an append-only ledger; the latest
-- record of a pair is the understanding, NOT_RELATED withdraws) and reads it only through the server-only
-- server_read_thread_relations_v1 (service_role). No client surface could show it, so the Living Knowledge Map, the
-- Replay and its video drew no relation at all. This migration adds READS ONLY, through the existing authorized
-- boundaries - nothing is written, no ledger is added, 0210 is not edited, and the server-only reader stays server-only:
--
--   1. public.thread_relations_known_v1 (no role): the ONE rule, over 0210's own reader. For the given topics of one
--      person, the pairs whose latest record known at the position relates them - now (no position), or as known at a
--      Session Position (0210's law: a record of that session at or before it, or a record written before the unit at
--      that position was committed). `[{a, b, kind}]` in the stored orientation (a < b; `kind` read from a's side:
--      PART_OF / CONTAINS / RELATED). Only topics that appear in the ledger are passed on, so 0210's 256-topic bound is a
--      bound on related topics.
--   2. public.get_my_thread_relations_v1(session, tc) (authenticated): the caller's own, through the projection that
--      already decides what the caller may see. Both null: the CURRENT Personal World's topics (0199's set: the caller's
--      Threads with a Home) and their current relations. Both set: exactly the Threads get_session_historical_projection_v1
--      discloses at (session, tc) - its owner check, coverage and position refusals are the read's own - and their
--      relations as known at that position. An endpoint the projection does not disclose there is never named.
--   3. replay_private / public.read_my_replay_moment_analysis_v3 (authenticated): the moment read v2 unchanged and, only
--      when AVAILABLE, `thread_relations` among the analysis's own Threads as known at the moment's TC.
--
-- Unchanged: 0210's ledger, writer and reader; every existing projection (byte-identical); the 0198 shape guard of
-- projection v2; user isolation; the account erasure (no row is added).
-- =====================================================================================================================

BEGIN;

CREATE FUNCTION public.thread_relations_known_v1(p_user_id uuid, p_thread_ids uuid[], p_as_of_session_id uuid, p_as_of_sp integer)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('a', r.thread_id, 'b', r.related_thread_id, 'kind', r.relation)
                            ORDER BY r.thread_id, r.related_thread_id), '[]'::jsonb)
    FROM public.server_read_thread_relations_v1(
           p_user_id,
           ARRAY(SELECT DISTINCT x.id FROM unnest(p_thread_ids) AS x(id)
                  WHERE EXISTS (SELECT 1 FROM public.conversation_thread_semantic_relations s
                                 WHERE s.user_id = p_user_id AND (s.thread_id = x.id OR s.related_thread_id = x.id))),
           p_as_of_session_id, p_as_of_sp) r;
$$;

CREATE FUNCTION public.get_my_thread_relations_v1(p_session_id uuid, p_tc integer)
RETURNS TABLE (relations jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  caller uuid := auth.uid();
  v_threads jsonb;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF (p_session_id IS NULL) <> (p_tc IS NULL) THEN
    RAISE EXCEPTION 'SESSION_POSITION_NOT_ADDRESSABLE' USING ERRCODE = '22023';
  END IF;
  IF p_session_id IS NULL THEN
    RETURN QUERY SELECT public.thread_relations_known_v1(caller,
      ARRAY(SELECT t.id FROM public.conversation_threads t JOIN public.conversation_thread_homes h ON h.thread_id = t.id
             WHERE t.user_id = caller), NULL, NULL);
    RETURN;
  END IF;
  -- The projection's own authorization and position law (FORBIDDEN, coverage, SESSION_POSITION_NOT_ADDRESSABLE).
  SELECT p.threads INTO v_threads FROM public.get_session_historical_projection_v1(p_session_id, p_tc) p;
  RETURN QUERY SELECT public.thread_relations_known_v1(caller,
    ARRAY(SELECT (e.value ->> 'id')::uuid FROM jsonb_array_elements(coalesce(v_threads, '[]'::jsonb)) AS e(value)),
    p_session_id, p_tc);
END$$;

-- The moment read v3: v2's answer unchanged and, only when AVAILABLE, the relations among the analysis's own Threads as
-- known at the moment's represented position. Nothing else.
CREATE FUNCTION replay_private.read_my_replay_moment_analysis_v3(
  p_replay_id uuid, p_replay_version_id uuid, p_selected_ordinal integer
) RETURNS TABLE (outcome text, selected_ordinal integer, tc integer, analysis jsonb, thread_names jsonb, thread_relations jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_row record;
  v_session uuid;
  v_relations jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  FOR v_row IN SELECT r.* FROM replay_private.read_my_replay_moment_analysis_v2(p_replay_id, p_replay_version_id, p_selected_ordinal) r LOOP
    v_relations := NULL;
    IF v_row.outcome = 'AVAILABLE' THEN
      SELECT m.personal_session_id INTO v_session
        FROM public.replay_versions v
        JOIN public.replays rp ON rp.id = v.replay_id AND rp.created_by_user_id = v_user
        JOIN public.replay_source_manifest_versions m ON m.id = v.source_manifest_version_id AND m.source_class = 'MY_WORLD'
       WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id;
      v_relations := public.thread_relations_known_v1(v_user,
        ARRAY(SELECT (e.value ->> 'id')::uuid FROM jsonb_array_elements(coalesce(v_row.analysis -> 'threads', '[]'::jsonb)) AS e(value)),
        v_session, v_row.tc);
    END IF;
    RETURN QUERY SELECT v_row.outcome, v_row.selected_ordinal, v_row.tc, v_row.analysis, v_row.thread_names, v_relations;
  END LOOP;
END$$;

CREATE FUNCTION public.read_my_replay_moment_analysis_v3(p_replay_id uuid, p_replay_version_id uuid, p_selected_ordinal integer)
RETURNS TABLE (outcome text, selected_ordinal integer, tc integer, analysis jsonb, thread_names jsonb, thread_relations jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.outcome, r.selected_ordinal, r.tc, r.analysis, r.thread_names, r.thread_relations
    FROM replay_private.read_my_replay_moment_analysis_v3(p_replay_id, p_replay_version_id, p_selected_ordinal) r;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- OWNERSHIP AND GRANTS: postgres-owned; the rule reaches no role; the two reads reach `authenticated` only.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.thread_relations_known_v1(uuid,uuid[],uuid,integer)',
    'public.get_my_thread_relations_v1(uuid,integer)',
    'replay_private.read_my_replay_moment_analysis_v3(uuid,uuid,integer)',
    'public.read_my_replay_moment_analysis_v3(uuid,uuid,integer)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
  END LOOP;
END$$;

GRANT EXECUTE ON FUNCTION
  public.get_my_thread_relations_v1(uuid, integer),
  replay_private.read_my_replay_moment_analysis_v3(uuid, uuid, integer),
  public.read_my_replay_moment_analysis_v3(uuid, uuid, integer)
  TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND (has_function_privilege('authenticated', 'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.thread_relations_known_v1(uuid,uuid[],uuid,integer)', 'EXECUTE')
       OR has_table_privilege('authenticated', 'public.conversation_thread_semantic_relations', 'SELECT')
       OR NOT has_function_privilege('authenticated', 'public.get_my_thread_relations_v1(uuid,integer)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.read_my_replay_moment_analysis_v3(uuid,uuid,integer)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0211: the relations reach a client only through the two authorized reads';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND (has_function_privilege('anon', 'public.get_my_thread_relations_v1(uuid,integer)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.read_my_replay_moment_analysis_v3(uuid,uuid,integer)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0211: no anonymous read';
  END IF;
END$$;

COMMIT;
