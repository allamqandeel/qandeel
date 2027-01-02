-- R3 WP6 (QAN-BL-REPLAY-SEL-01): SEVERAL PARTS, A PART LEFT OUT, AND ASKING FOR BOTH BY SPEAKING.
--
-- The engine (0100 to 0209) already held a selection with gaps in it: each moment says how many messages were left out before it, and the analysis, the audio
-- and the video are of the selected moments only. Only its two doors took one unbroken part. This opens them; nothing is rebuilt and no saved Replay changes.
--
--   1. open_my_replay_selection_v2 takes parts. V1 is V2 with one part: one body.
--   2. A part asked for in conversation is exactly the exchanges it names. 0233 opened everything from the first time a topic was spoken of to the last, with
--      what was said of other matters in between. Two words are added to the request: what to leave out, and what to join.
--   3. THE MAP OF A PART IS READ FROM THE WHOLE CONVERSATION (WP0), so a copy of a part that leaves the app could show what was left out. Contract v2, 5.3:
--      sharing a part stays closed until the copy is proved closed on its parts. Until now only the launch gate kept it so; opening that gate would have
--      opened this too. Now a video is made of a whole conversation only. The person's own Replay of any part is unchanged.
-- Local only: not run anywhere hosted.

CREATE FUNCTION pg_temp.r3_0342_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_from text;
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(e ->> 'from', E'\r', '');
    v_n := (length(v_def) - length(replace(v_def, v_from, ''))) / length(v_from);
    IF v_n <> 1 THEN RAISE EXCEPTION 'R3_0342 % anchor found % times: %', p_function, v_n, left(v_from, 80); END IF;
    v_def := replace(v_def, v_from, replace(e ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. ONE SELECTION OF SEVERAL PARTS
-- ---------------------------------------------------------------------------------------------------------------------
-- 1 to 100 parts, each by the ids of its first and last message. NULL is the whole of what is named.
CREATE FUNCTION replay_private.parts_valid_v1(p_parts jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  e jsonb;
  k_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
  IF p_parts IS NULL THEN RETURN true; END IF;
  IF jsonb_typeof(p_parts) <> 'array' OR jsonb_array_length(p_parts) NOT BETWEEN 1 AND 100 THEN RETURN false; END IF;
  FOR e IN SELECT x FROM jsonb_array_elements(p_parts) x LOOP
    IF jsonb_typeof(e) <> 'object' OR (SELECT count(*) FROM jsonb_object_keys(e)) <> 2
       OR coalesce(e ->> 'first', '') !~* k_uuid OR coalesce(e ->> 'last', '') !~* k_uuid THEN RETURN false; END IF;
  END LOOP;
  RETURN true;
END$$;
ALTER FUNCTION replay_private.parts_valid_v1(jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION replay_private.parts_valid_v1(jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION replay_private.open_my_replay_selection_v2(p_command_id uuid, p_session_id uuid, p_call_id uuid, p_parts jsonb)
 RETURNS TABLE(outcome text, replay_id uuid, replay_version_id uuid, moment_count integer, coverage_class text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_replay uuid;
  v_preview_command uuid;
  v_finalize_command uuid;
  v_committed public.replay_create_commands;
  v_gate record;
  v_universe integer;
  v_ids uuid[];
  v_unknown integer;
  v_turns uuid[];
  v_words integer[];
  v_coverage text;
  v_live integer;
  v_existing record;
  v_created record;
  v_preview record;
  v_final record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_command_id IS NULL OR p_session_id IS NULL OR NOT replay_private.parts_valid_v1(p_parts) THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_replay := replay_private.derive_identity_v1('REPLAY', v_user, p_command_id);
  v_preview_command := replay_private.derive_identity_v1('OPEN_PREVIEW', v_user, p_command_id);
  v_finalize_command := replay_private.derive_identity_v1('OPEN_FINALIZE', v_user, p_command_id);

  -- An equivalent retry of a committed open answers that open, whatever the gate or the source say now.
  SELECT * INTO v_committed FROM public.replay_create_commands c WHERE c.id = p_command_id;
  IF FOUND THEN
    IF v_committed.actor_user_id = v_user AND v_committed.replay_id = v_replay
       AND EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m
                    WHERE m.id = v_committed.source_manifest_version_id AND m.personal_session_id = p_session_id
                      AND m.personal_source_basis = 'SOURCE_TURNS') THEN
      RETURN QUERY SELECT 'OPENED'::text, v.replay_id, v.id, sp.selected_item_count, sp.coverage_class
        FROM public.replay_versions v
        JOIN public.replay_selection_spec_versions sp ON sp.id = v.selection_spec_version_id
       WHERE v.replay_id = v_replay
         AND v.id = replay_private.derive_identity_v1('REPLAY_VERSION', v_user, v_preview_command);
      RETURN;
    END IF;
    RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;

  -- LOCK ORDER STEP 0: the capability snapshot, held FOR SHARE until this transaction ends.
  SELECT * INTO v_gate FROM replay_private.bind_replay_launch_gate_v1();
  IF v_gate.verdict <> 'ALLOW' THEN
    RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = v_user) THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;

  -- THE RANGE, in the order the creator saw the conversation (the call's own turns when a call is named).
  SELECT count(*)::integer,
         array_agg(s.turn_id ORDER BY s.source_rank) FILTER (WHERE p_call_id IS NULL OR s.call_id = p_call_id)
    INTO v_universe, v_ids
    FROM replay_private.personal_source_turns_v1(p_session_id, v_user) s;
  IF v_ids IS NULL THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;
  -- THE PARTS (0342): each holds everything between its two ends, whichever order they are given in; together they are one selection in the order of the
  -- conversation, no message twice. What lies between two of them is left out, and every moment says how much was left out before it.
  IF p_parts IS NULL THEN
    v_turns := v_ids;
  ELSE
    WITH src AS MATERIALIZED (SELECT x.id, x.n FROM unnest(v_ids) WITH ORDINALITY x(id, n)),
    span AS MATERIALIZED (
      SELECT least(a.n, b.n) AS lo, greatest(a.n, b.n) AS hi
        FROM jsonb_array_elements(p_parts) e(p)
        LEFT JOIN src a ON a.id = (e.p ->> 'first')::uuid LEFT JOIN src b ON b.id = (e.p ->> 'last')::uuid),
    unknown AS (
      SELECT count(*)::integer AS n FROM jsonb_array_elements(p_parts) e(p)
       WHERE NOT EXISTS (SELECT 1 FROM src a WHERE a.id = (e.p ->> 'first')::uuid) OR NOT EXISTS (SELECT 1 FROM src b WHERE b.id = (e.p ->> 'last')::uuid))
    SELECT (SELECT array_agg(s.id ORDER BY s.n) FROM src s WHERE EXISTS (SELECT 1 FROM span p WHERE s.n BETWEEN p.lo AND p.hi)), u.n
      INTO v_turns, v_unknown FROM unknown u;
    IF v_unknown > 0 THEN
      RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    END IF;
  END IF;
  v_words := array_fill(NULL::integer, ARRAY[cardinality(v_turns)]);
  v_coverage := CASE WHEN cardinality(v_turns) = v_universe THEN 'FULL_SOURCE' ELSE 'SELECTED_EXCERPT' END;

  -- A CALL STILL IN PROGRESS (the Product Owner's final decisions, 2026-12-01): its recording is stored only when it ends,
  -- so a selection that includes one of its turns waits for the end. A recording no longer kept (past its 30-day
  -- retention, deleted, erased) never refuses the selection: the turn is presented by its words, said to be so, and its
  -- voice is never replaced (section 2).
  IF EXISTS (SELECT 1 FROM unnest(v_turns) AS t(id)
               JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = t.id
               JOIN voice_private.recordings rc ON rc.id = vs.recording_id
              WHERE rc.recording_state IN ('PENDING_UPLOAD', 'RECORDING')) THEN
    RETURN QUERY SELECT 'RECORDING_UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;

  -- THE SAME SOURCE, ALREADY OPENED: the same turns, finalized, viewable now, and no analysis moved since it was opened
  -- (every moment its own sealed analysis, or held / absent at the Live Head that still stands).
  SELECT c.current_sp INTO v_live FROM public.session_semantic_clocks c
   WHERE c.session_id = p_session_id AND c.user_id = v_user;
  v_live := coalesce(v_live, 0);
  FOR v_existing IN
    SELECT r.id AS replay_id, v.id AS version_id, sp.selected_item_count, sp.coverage_class
      FROM public.replays r
      JOIN public.replay_current_version_state cv ON cv.replay_id = r.id
      JOIN public.replay_versions v ON v.id = cv.current_replay_version_id
      JOIN public.replay_version_finalizations f ON f.replay_version_id = v.id
      JOIN public.replay_source_manifest_versions m ON m.id = v.source_manifest_version_id
      JOIN public.replay_selection_spec_versions sp ON sp.id = v.selection_spec_version_id
     WHERE r.created_by_user_id = v_user AND r.current_lifecycle = 'FINALIZED'
       AND m.personal_session_id = p_session_id AND m.personal_source_basis = 'SOURCE_TURNS'
       AND m.item_count = cardinality(v_turns) AND sp.selected_item_count = m.item_count
       AND (SELECT array_agg(mi.personal_source_turn_id ORDER BY mi.source_item_ordinal)
              FROM public.replay_source_manifest_items mi WHERE mi.manifest_version_id = m.id) = v_turns
       AND NOT EXISTS (SELECT 1 FROM public.replay_analytical_projection_points pt
                        WHERE pt.projection_version_id = v.analytical_projection_version_id
                          AND pt.analysis_state <> 'OWN' AND pt.projection_live_head <> v_live)
     ORDER BY v.created_at DESC, v.id
  LOOP
    IF EXISTS (SELECT 1 FROM replay_private.version_viewing_state_v1(v_existing.replay_id, v_existing.version_id) w
                WHERE w.viewing_state = 'VIEWABLE') THEN
      RETURN QUERY SELECT 'OPENED'::text, v_existing.replay_id, v_existing.version_id, v_existing.selected_item_count,
                          v_existing.coverage_class;
      RETURN;
    END IF;
  END LOOP;

  BEGIN
    SELECT * INTO v_created FROM public.create_replay_draft_v1(
      p_command_id, v_replay,
      replay_private.derive_identity_v1('SOURCE_MANIFEST', v_user, p_command_id),
      replay_private.derive_identity_v1('SELECTION_SPEC', v_user, p_command_id),
      'MY_WORLD', p_session_id, NULL, v_turns, v_turns, v_words, v_words, v_coverage);
    SELECT * INTO v_preview FROM public.prepare_replay_preview_v1(
      v_preview_command, v_replay, v_created.resulting_draft_revision,
      replay_private.derive_identity_v1('ANALYTICAL_PROJECTION', v_user, v_preview_command),
      replay_private.derive_identity_v1('RENDER_CONTRACT', v_user, v_preview_command),
      replay_private.derive_identity_v1('REPLAY_VERSION', v_user, v_preview_command));
    SELECT * INTO v_final FROM public.finalize_replay_version_v1(
      v_finalize_command, v_replay, v_preview.committed_replay_version_id);
  EXCEPTION
    WHEN SQLSTATE '40001' OR SQLSTATE 'PT409' THEN
      RETURN QUERY SELECT CASE WHEN SQLERRM = 'REPLAY_SOURCE_STALE' THEN 'SOURCE_CHANGED' ELSE 'CHANGED' END,
                          NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    WHEN SQLSTATE '0A000' THEN
      RETURN QUERY SELECT CASE WHEN SQLERRM = 'REPLAY_RENDER_MEDIUM_UNAVAILABLE' THEN 'RECORDING_UNAVAILABLE'
                               ELSE 'UNAVAILABLE' END,
                          NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    WHEN SQLSTATE '55000' THEN
      RETURN QUERY SELECT 'CHANGED'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    WHEN SQLSTATE '23505' THEN
      RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    WHEN SQLSTATE '22023' OR SQLSTATE 'P0002' OR SQLSTATE 'P0001' THEN
      RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
  END;

  -- The launch evidence of each act the open performed, under the one gate binding.
  INSERT INTO replay_private.personal_replay_launch_evidence
    (command_kind, command_id, replay_id, capability_scope, restriction_version, feature_flag_state,
     launch_requirements_state, bound_at)
  SELECT k.kind, k.id, v_replay, 'PERSONAL_REPLAY', v_gate.restriction_version, v_gate.feature_flag_state,
         v_gate.launch_requirements_state, clock_timestamp()
    FROM (VALUES ('CREATE', p_command_id), ('PREVIEW', v_preview_command), ('FINALIZE', v_finalize_command)) k(kind, id)
  ON CONFLICT ON CONSTRAINT personal_replay_launch_evidence_pk DO NOTHING;

  RETURN QUERY SELECT 'OPENED'::text, v_final.committed_replay_id, v_final.committed_replay_version_id,
                      v_created.resolved_selected_item_count, v_created.resolved_coverage_class;
END$function$;
ALTER FUNCTION replay_private.open_my_replay_selection_v2(uuid, uuid, uuid, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION replay_private.open_my_replay_selection_v2(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION replay_private.open_my_replay_selection_v2(uuid, uuid, uuid, jsonb) TO authenticated;

CREATE FUNCTION public.open_my_replay_selection_v2(p_command_id uuid, p_session_id uuid, p_call_id uuid, p_parts jsonb)
RETURNS TABLE(outcome text, replay_id uuid, replay_version_id uuid, moment_count integer, coverage_class text)
LANGUAGE sql SET search_path = '' AS $$
  SELECT r.outcome, r.replay_id, r.replay_version_id, r.moment_count, r.coverage_class
    FROM replay_private.open_my_replay_selection_v2(p_command_id, p_session_id, p_call_id, p_parts) r;
$$;
ALTER FUNCTION public.open_my_replay_selection_v2(uuid, uuid, uuid, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.open_my_replay_selection_v2(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.open_my_replay_selection_v2(uuid, uuid, uuid, jsonb) TO authenticated;

-- V1, for an API of before this change: one part, by its two ends; one end alone is refused as it was.
CREATE OR REPLACE FUNCTION replay_private.open_my_replay_selection_v1(p_command_id uuid, p_session_id uuid, p_call_id uuid, p_first_turn_id uuid, p_last_turn_id uuid)
RETURNS TABLE(outcome text, replay_id uuid, replay_version_id uuid, moment_count integer, coverage_class text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT r.outcome, r.replay_id, r.replay_version_id, r.moment_count, r.coverage_class
    FROM replay_private.open_my_replay_selection_v2(p_command_id, p_session_id, p_call_id,
           CASE WHEN p_first_turn_id IS NULL AND p_last_turn_id IS NULL THEN NULL
                ELSE jsonb_build_array(jsonb_build_object('first', p_first_turn_id, 'last', p_last_turn_id)) END) r;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. A VIDEO OF A WHOLE CONVERSATION ONLY, UNTIL A COPY OF A PART IS PROVED CLOSED
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.r3_0342_edit('replay_private.read_my_replay_video_availability_v1(uuid, uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$   WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id$e$, 'to', $e$   WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id
     -- 0342 (contract v2, 5.3): the map of a part is the whole conversation's, so a part has no copy to leave the app with.
     AND EXISTS (SELECT 1 FROM public.replay_selection_spec_versions sp
                  WHERE sp.id = v.selection_spec_version_id AND sp.coverage_class = 'FULL_SOURCE')$e$)));
-- Before the retry of a command too: a package of a part made before this change answers nothing and goes nowhere.
SELECT pg_temp.r3_0342_edit('replay_private.prepare_my_replay_video_package_v1(uuid, uuid, uuid, text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  v_package := replay_private.derive_identity_v1('REPLAY_VIDEO_PACKAGE', v_user, p_command_id);$e$, 'to', $e$  IF EXISTS (SELECT 1 FROM public.replay_versions v JOIN public.replay_selection_spec_versions sp ON sp.id = v.selection_spec_version_id   -- 0342
              WHERE v.id = p_replay_version_id AND sp.coverage_class <> 'FULL_SOURCE') THEN
    RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, p_destination_action;
    RETURN;
  END IF;
  v_package := replay_private.derive_identity_v1('REPLAY_VIDEO_PACKAGE', v_user, p_command_id);$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. ASKED FOR IN CONVERSATION: EXACTLY THE EXCHANGES NAMED, WITH A PART LEFT OUT OR JOINED
-- ---------------------------------------------------------------------------------------------------------------------
-- without: a topic to leave out. also: a topic to join. Both are names, resolved like any topic, and neither is ever guessed.
SELECT pg_temp.r3_0342_edit('andeel_reply_intent_private.action_valid_v1(text, jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$       WHEN p_kind IN ('REPLAY', 'VIDEO_EXPORT')$e$, 'to', $e$       WHEN p_kind IN ('REPLAY', 'VIDEO_EXPORT') AND (p_params ? 'without' OR p_params ? 'also')   -- 0342
         THEN (NOT p_params ? 'without' OR andeel_reply_intent_private.text_ok_v1(p_params -> 'without', 60))
          AND (NOT p_params ? 'also' OR andeel_reply_intent_private.text_ok_v1(p_params -> 'also', 60))
          AND CASE WHEN p_params ->> 'part' = 'whole'
                   THEN NOT p_params ? 'also' AND p_params - 'without' - 'said' = '{"part": "whole"}'::jsonb
                    AND (NOT p_params ? 'said' OR andeel_reply_intent_private.text_ok_v1(p_params -> 'said', 200))
                   ELSE p_params ->> 'part' IN ('recent', 'topic')
                    AND andeel_reply_intent_private.action_valid_v1(p_kind, p_params - 'without' - 'also') END
       WHEN p_kind IN ('REPLAY', 'VIDEO_EXPORT')$e$)));

ALTER TABLE public.andeel_reply_intents ADD COLUMN replay_parts jsonb;
ALTER TABLE public.andeel_reply_intents ADD CONSTRAINT andeel_reply_intents_parts_check
  CHECK (replay_parts IS NULL OR (replay_first_turn_id IS NOT NULL AND pg_catalog.jsonb_typeof(replay_parts) = 'array'
                                  AND pg_catalog.jsonb_array_length(replay_parts) BETWEEN 1 AND 100));
ALTER TABLE public.andeel_reply_intents DROP CONSTRAINT andeel_reply_intents_resolution_check;
ALTER TABLE public.andeel_reply_intents ADD CONSTRAINT andeel_reply_intents_resolution_check CHECK (action_kind IS NULL OR CASE
    WHEN action_kind IN ('OPEN_CONVERSATION', 'OPEN_TOPIC')
      THEN resolution = 'RESOLVED' AND target_session_id IS NOT NULL AND target_sp IS NOT NULL AND target_thread_id IS NOT NULL AND replay_first_turn_id IS NULL
    -- 0342: the whole conversation with something left out is a resolved part of it.
    WHEN action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'whole' AND action_params ? 'without'
      THEN resolution = 'RESOLVED' AND target_session_id = session_id AND replay_first_turn_id IS NOT NULL AND replay_parts IS NOT NULL AND target_thread_id IS NULL
    WHEN action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'whole'
      THEN resolution IS NULL AND target_session_id IS NULL AND replay_first_turn_id IS NULL
    WHEN action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'choose'
      THEN resolution = 'UNRESOLVED' AND target_session_id IS NULL AND target_thread_id IS NULL AND replay_first_turn_id IS NULL
    WHEN action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'recent'
      THEN resolution = 'RESOLVED' AND target_session_id = session_id AND replay_first_turn_id IS NOT NULL AND target_thread_id IS NULL
    WHEN action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'topic'
      THEN (resolution = 'RESOLVED' AND target_session_id IS NOT NULL AND target_thread_id IS NOT NULL AND replay_first_turn_id IS NOT NULL)
        OR (resolution = 'UNRESOLVED' AND target_session_id IS NULL AND target_thread_id IS NULL AND replay_first_turn_id IS NULL)
    ELSE resolution IS NULL AND target_session_id IS NULL AND target_sp IS NULL AND target_thread_id IS NULL AND replay_first_turn_id IS NULL
  END);

-- What the request comes to, as parts of that conversation: the exchanges asked for, those joined, less those left out and less the request itself. NULL when a
-- name in it is not certain, or nothing is left: the person then chooses, and is never shown a part that still holds what they asked to leave out.
CREATE FUNCTION andeel_reply_intent_private.replay_parts_v1(p_user_id uuid, p_request_turn_id uuid, p_session_id uuid, p_params jsonb, p_thread_id uuid,
  p_first_turn_id uuid, p_last_turn_id uuid) RETURNS TABLE (parts jsonb, first_turn_id uuid, last_turn_id uuid, without_thread_id uuid, also_thread_id uuid)
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_without uuid;
  v_also uuid;
  v_session uuid;
BEGIN
  IF p_params ? 'without' THEN
    SELECT r.thread_id, r.session_id INTO v_without, v_session FROM andeel_reply_intent_private.resolve_topic_v1(p_user_id, p_session_id, p_params ->> 'without') r;
    IF v_without IS NULL OR v_session IS DISTINCT FROM p_session_id THEN RETURN; END IF;
  END IF;
  IF p_params ? 'also' THEN
    SELECT r.thread_id, r.session_id INTO v_also, v_session FROM andeel_reply_intent_private.resolve_topic_v1(p_user_id, p_session_id, p_params ->> 'also') r;
    IF v_also IS NULL OR v_session IS DISTINCT FROM p_session_id THEN RETURN; END IF;
  END IF;
  RETURN QUERY
  WITH src AS MATERIALIZED (
    SELECT s.turn_id, s.source_rank, coalesce(s.exchange_turn_id, s.turn_id) AS exchange FROM replay_private.personal_source_turns_v1(p_session_id, p_user_id) s),
  spoken AS MATERIALIZED (   -- the exchanges in which each of the named topics was spoken of
    SELECT t.thread_id, x.exchange
      FROM (SELECT DISTINCT y.thread_id FROM unnest(ARRAY[p_thread_id, v_without, v_also]) y(thread_id) WHERE y.thread_id IS NOT NULL) t
      CROSS JOIN LATERAL andeel_reply_intent_private.topic_positions_v1(p_user_id, t.thread_id) p
      JOIN public.conversation_units u ON u.session_id = p.session_id AND u.session_position = p.sp AND u.user_id = p_user_id
      JOIN src x ON x.turn_id = u.source_turn_id
     WHERE p.session_id = p_session_id),
  ends AS (SELECT (SELECT s.source_rank FROM src s WHERE s.turn_id = p_first_turn_id) AS lo, (SELECT s.source_rank FROM src s WHERE s.turn_id = p_last_turn_id) AS hi),
  kept AS (
    SELECT s.turn_id, s.source_rank FROM src s, ends e
     WHERE s.exchange <> p_request_turn_id
       AND (CASE p_params ->> 'part' WHEN 'whole' THEN true
                                     WHEN 'topic' THEN s.exchange IN (SELECT k.exchange FROM spoken k WHERE k.thread_id = p_thread_id)
                                     ELSE s.source_rank BETWEEN e.lo AND e.hi END
            OR s.exchange IN (SELECT k.exchange FROM spoken k WHERE k.thread_id = v_also))
       AND s.exchange NOT IN (SELECT k.exchange FROM spoken k WHERE k.thread_id = v_without)),
  runs AS (SELECT k.turn_id, k.source_rank, k.source_rank - row_number() OVER (ORDER BY k.source_rank) AS run FROM kept k),
  part AS (
    SELECT min(r.source_rank) AS lo, (array_agg(r.turn_id ORDER BY r.source_rank))[1] AS first_id, (array_agg(r.turn_id ORDER BY r.source_rank DESC))[1] AS last_id
      FROM runs r GROUP BY r.run)
  SELECT a.parts, a.first_id, a.last_id, v_without, v_also
    FROM (SELECT jsonb_agg(jsonb_build_object('first', p.first_id, 'last', p.last_id) ORDER BY p.lo) AS parts,
                 (array_agg(p.first_id ORDER BY p.lo))[1] AS first_id, (array_agg(p.last_id ORDER BY p.lo DESC))[1] AS last_id, count(*) AS n FROM part p) a
   WHERE a.n BETWEEN 1 AND 100;
END$$;
ALTER FUNCTION andeel_reply_intent_private.replay_parts_v1(uuid, uuid, uuid, jsonb, uuid, uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION andeel_reply_intent_private.replay_parts_v1(uuid, uuid, uuid, jsonb, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

SELECT pg_temp.r3_0342_edit('public.server_record_reply_intents_v1(uuid, uuid, jsonb, jsonb, integer, boolean)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  v_available integer;
BEGIN$e$, 'to', $e$  v_available integer;
  v_part record;   -- 0342
  v_parts jsonb;
  v_key text;
BEGIN$e$),
  jsonb_build_object('from', $e$v_params ->> 'part' IN ('recent', 'topic') THEN$e$, 'to', $e$(v_params ->> 'part' IN ('recent', 'topic') OR v_params ? 'without') THEN$e$),
  jsonb_build_object('from', $e$           AND strpos(andeel_reply_intent_private.norm_v1(v_turn.content), andeel_reply_intent_private.norm_v1(v_params ->> 'topic')) > 0) THEN$e$,
    'to', $e$           AND strpos(andeel_reply_intent_private.norm_v1(v_turn.content), andeel_reply_intent_private.norm_v1(v_params ->> 'topic')) > 0)
       OR (v_params ->> 'part' = 'whole'   -- 0342: the whole without a topic is grounded by naming it
           AND char_length(andeel_reply_intent_private.norm_v1(v_params ->> 'without')) >= 2
           AND strpos(andeel_reply_intent_private.norm_v1(v_turn.content), andeel_reply_intent_private.norm_v1(v_params ->> 'without')) > 0) THEN$e$),
  jsonb_build_object('from', $e$  -- v1.2 (FIX-3): the person said a part without saying which: no range, the person chooses it.$e$,
    'to', $e$  -- 0342: the parts themselves. Nothing certain: the person chooses.
  IF v_kind IN ('REPLAY', 'VIDEO_EXPORT') AND (v_resolution = 'RESOLVED' OR (v_params ->> 'part' = 'whole' AND v_params ? 'without')) THEN
    SELECT r.* INTO v_part FROM andeel_reply_intent_private.replay_parts_v1(p_user_id, p_source_turn_id, coalesce(v_target_session, v_turn.session_id), v_params,
                                                                            v_target_thread, v_first, v_last) r;
    v_parts := v_part.parts;
    IF v_parts IS NULL THEN
      v_params := '{"part": "choose"}'::jsonb; v_first := NULL; v_last := NULL; v_target_session := NULL; v_target_sp := NULL; v_target_thread := NULL;
    ELSE
      v_first := v_part.first_turn_id; v_last := v_part.last_turn_id;
      v_target_session := coalesce(v_target_session, v_turn.session_id); v_resolution := 'RESOLVED';
      FOREACH v_key IN ARRAY ARRAY['without', 'also'] LOOP   -- shown by the person's own name for it, as the topic is
        IF v_params ? v_key THEN
          SELECT pg_catalog.btrim(pg_catalog.left(n.name, 60)) INTO v_name FROM andeel_reply_intent_private.topic_names_v1(p_user_id) n
           WHERE n.thread_id = CASE v_key WHEN 'without' THEN v_part.without_thread_id ELSE v_part.also_thread_id END;
          IF andeel_reply_intent_private.text_ok_v1(pg_catalog.to_jsonb(v_name), 60) THEN
            v_params := pg_catalog.jsonb_set(v_params, ARRAY[v_key], pg_catalog.to_jsonb(v_name));
          END IF;
        END IF;
      END LOOP;
    END IF;
  ELSIF v_kind IN ('REPLAY', 'VIDEO_EXPORT') AND v_resolution = 'UNRESOLVED' THEN
    v_params := v_params - 'without' - 'also';
  END IF;
  -- v1.2 (FIX-3): the person said a part without saying which: no range, the person chooses it.$e$),
  jsonb_build_object('from', $e$                                            replay_first_turn_id, replay_last_turn_id, resolution, action_state,$e$,
    'to', $e$                                            replay_first_turn_id, replay_last_turn_id, replay_parts, resolution, action_state,$e$),
  jsonb_build_object('from', $e$          v_first, v_last, CASE WHEN v_kind IS NULL THEN NULL ELSE v_resolution END,$e$,
    'to', $e$          v_first, v_last, v_parts, CASE WHEN v_kind IS NULL THEN NULL ELSE v_resolution END,$e$)));

-- The parts go out with the action. What was prepared before this change has one part, by its two ends.
DO $do$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef('public.open_my_reply_action_v1(uuid)'::regprocedure), E'\r', '');
  v_new text;
BEGIN
  v_new := replace(replace(replace(v_def, 'replay_last_turn_id uuid, resolution text)', 'replay_last_turn_id uuid, resolution text, replay_parts jsonb)'),
                           'NULL::uuid, NULL::uuid, NULL::text;', 'NULL::uuid, NULL::uuid, NULL::text, NULL::jsonb;'),
                   E'                      v_row.resolution;', E'                      v_row.resolution,
                      CASE WHEN v_row.replay_first_turn_id IS NOT NULL THEN coalesce(v_row.replay_parts, pg_catalog.jsonb_build_array(
                        pg_catalog.jsonb_build_object(''first'', v_row.replay_first_turn_id, ''last'', v_row.replay_last_turn_id))) END;   -- 0342');
  IF (length(v_new) - length(v_def)) < 300 OR (SELECT count(*) FROM regexp_matches(v_new, 'NULL::text, NULL::jsonb;', 'g')) <> 3 THEN
    RAISE EXCEPTION 'R3_0342 open_my_reply_action_v1 anchors';
  END IF;
  DROP FUNCTION public.open_my_reply_action_v1(uuid);
  EXECUTE v_new;
END$do$;
ALTER FUNCTION public.open_my_reply_action_v1(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.open_my_reply_action_v1(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.open_my_reply_action_v1(uuid) TO authenticated;
