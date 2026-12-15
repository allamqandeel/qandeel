-- =====================================================================================================================
-- 0266 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 G2 CLOSURE, package d8: THE AS-OF PROJECTION'S DIRECT PATH AND THE
--        DELETED CONVERSATION'S OWN MAP (QAN-BL-INTEL-25, the residue 0263 reported). Provisional number 0266 (confirmed at
--        integration).
--
-- Authority (binding order): the Product Owner's G2 Final Acceptance Directions, item INTEL-25 ("derived knowledge of a
-- topic under deletion must be barred at once, on every path"); the Stage 1 completion decision DEC-11 ("Use of deleted
-- knowledge is prevented at once, including derived knowledge"); the Final Corrective Decision DEC-14 and its amendment
-- (K5: "Until the detach runs, a kept item is barred like the deleted content itself"); 0247 §5 (a deleted conversation is
-- not found from the command's commit).
--
-- THE GAPS (reported by 0263, verified here on real PostgreSQL):
--   a. public.get_session_historical_projection_v1(uuid,integer) (0072), the raw as-of source every session-map and Replay
--      reader is built on, reads no bar and was granted EXECUTE to `authenticated`. A signed-in person calling it directly
--      through the Data API read a kept topic's Reading (its statement) while the owner-deletion run was open - the readers
--      the app uses (V2, 0263) withhold it.
--   b. While a conversation's erasure run is open, its OWN session map was served whole to its owner: V2 and the
--      session-bound topic relations (get_my_thread_relations_v1) asked no SESSION bar, so the deleted conversation's words
--      (its moments), its Memories, Readings, questions and topics were readable through V2 until the run erased the rows.
--
-- 1. THE DIRECT PATH IS CLOSED (a privilege, nothing in the body). EXECUTE on V1 is revoked from PUBLIC, anon and
--    authenticated; service_role keeps what it had (nothing; V1 never was a server command). V1 is SECURITY DEFINER and
--    reads auth.uid() itself, so every internal caller keeps working unchanged - proven, not assumed (the verifier's
--    census): every function that calls V1 is SECURITY DEFINER owned by postgres (V2, get_my_thread_relations_v1, the
--    Replay builder build_replay_analytical_projection_v1, derive_replay_version_truth_currency_v1, the moment read
--    replay_private.read_my_replay_moment_analysis_v1, replay_digest_equality_v1), except ONE invoker chain -
--    cognition_private.replay_projection_shows_v1 <- withdraw_replays_showing_v1 <- erasure_withdraw_replays_v1 <-
--    erasure_step_v1 - that no application role executes and that is entered only from definers (erase_run_v1, the
--    trigger withdraw_replays_on_mark_v1), so it runs as postgres. No view, policy or default names V1. The alternative (the
--    bar inside V1) was rejected: the erasure's own Replay withdrawal and the Replay digest audit read V1 for a conversation
--    under deletion and must see what it showed; a bar there would blind the erasure. A privilege is the least invasive
--    correct fix: V1's body, and every byte-pinned verifier of it, is unchanged.
-- 2. THE DELETED CONVERSATION'S OWN MAP (one counted edit each, every earlier line byte-identical). V2 and the session-bound
--    branch of get_my_thread_relations_v1 refuse a barred conversation (cognition_private.subject_barred_v1, kind SESSION:
--    the person's mark, from the deletion command's commit, for ever) exactly as they refuse a conversation that is not the
--    caller's: FORBIDDEN (42501) - the API's existing "a Session this caller cannot see" (404), as resume and history answer
--    (0247 §5). The refusal is placed in the readers, not in V1, for the reason in 1. Unchanged and already refusing (proven
--    by the verifier): the Replay moment read of the deleted conversation (0246: its versions not viewable from the
--    commit), the conversations page (0256), the catalogue (0247).
-- 3. THE BAR'S PLAN (a planner setting, nothing in the body; measured, not assumed). 0263 widened 0249's derived Readings
--    (cognition_private.readings_resting_on_barred_memories_v1, the one PL/pgSQL member of the bar) to start from barred
--    topics. Measured per person, p50 of 5 after 2 warm-ups, before 0263 -> after 0263: at about 500 items nothing material
--    (every reader-facing figure under 35 ms, under 2x); at about 50 000 items with barred topics and an open run the
--    custom plan is unchanged (derived 2.39 s -> 2.65 s) but from the sixth call in one session PostgreSQL switches the
--    function's cached statements to a generic plan that is about 5x slower after 0263 (derived 2.5 s -> 13.9 s; the
--    barred set 4.9 s -> 34.4 s; the Reading ids 2.5 s -> 13.7 s) - an API connection is long-lived, so every reader
--    from then on pays it. The smallest fix that changes no result: the function always plans its statements for the
--    actual person (plan_cache_mode = force_custom_plan, a function SET like its search_path); the body is byte-identical.
--    Measured after: the custom-plan figures on every call (derived 2.5 s). The 50k absolute cost is the existing
--    QAN-BL-INTEL-21 residue (performance only), not a 0263 regression.
-- NOT DONE HERE (reported): the deleted conversation's raw rows (its turns, call turns, Memories, Readings) stay readable to
--    their owner by row-level security on the person's own tables (e.g. conversation_turns_select_own,
--    hypotheses_select_own) through the Data API until the run erases them; a barred item that is never erased (a forgotten
--    topic's Reading) stays readable that way. That is a table-policy change across the person's tables, not a reader
--    edit; it is admitted as residue (QAN-BL-INTEL-26, BG-06), not filled here.
--
-- NOTHING IS ACTIVATED: every person stays LEGACY, the consent catalogue stays empty, no provider is called. No table and
-- no copy changes; the only privilege change is section 1.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0266_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0266: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE DIRECT PATH: no application role executes the raw as-of source
-- ---------------------------------------------------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.get_session_historical_projection_v1(uuid, integer) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE DELETED CONVERSATION'S OWN MAP
-- ---------------------------------------------------------------------------------------------------------------------
-- 2-1. The session map (V2, the API's).
SELECT pg_temp.isr01_0266_edit('public.get_session_historical_projection_v2(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$BEGIN
  -- V1 decides visibility, coverage, sealing and every rung; it refuses exactly as before. Nothing is re-derived.
$e$,
    'to', $e$BEGIN
  -- ISR-01 (0266, QAN-BL-INTEL-25): a deleted conversation (its mark, from the command's commit) is not the caller's to see,
  -- while its erasure runs and after: the same refusal as another person's conversation.
  IF cognition_private.subject_barred_v1(caller, 'SESSION', p_session_id) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  -- V1 decides visibility, coverage, sealing and every rung; it refuses exactly as before. Nothing is re-derived.
$e$)));

-- 2-2. The topic relations known at one position of a conversation (the session-bound branch).
SELECT pg_temp.isr01_0266_edit('public.get_my_thread_relations_v1(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  -- The projection's own authorization and position law (FORBIDDEN, coverage, SESSION_POSITION_NOT_ADDRESSABLE).
$e$,
    'to', $e$  -- ISR-01 (0266, QAN-BL-INTEL-25): a deleted conversation is refused like one that is not the caller's.
  IF cognition_private.subject_barred_v1(caller, 'SESSION', p_session_id) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  -- The projection's own authorization and position law (FORBIDDEN, coverage, SESSION_POSITION_NOT_ADDRESSABLE).
$e$)));

DROP FUNCTION pg_temp.isr01_0266_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE BAR'S PLAN: the derived Readings are always planned for the actual person
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION cognition_private.readings_resting_on_barred_memories_v1(uuid) SET plan_cache_mode = force_custom_plan;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. DEPLOY GUARD: the final grants; every caller of V1 runs as its owner; this migration's edits and every earlier one kept
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_v1 regprocedure := 'public.get_session_historical_projection_v1(uuid,integer)'::regprocedure;
  v_src text;
BEGIN
  -- 1: V1 executed by its owner only (no PUBLIC entry, no application role).
  IF has_function_privilege('anon', v_v1, 'EXECUTE') OR has_function_privilege('authenticated', v_v1, 'EXECUTE')
     OR has_function_privilege('service_role', v_v1, 'EXECUTE')
     OR EXISTS (SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 WHERE p.oid = v_v1 AND a.privilege_type = 'EXECUTE' AND a.grantee <> p.proowner) THEN
    RAISE EXCEPTION 'ISR-01 0266: the raw as-of projection is still executable by a role other than its owner';
  END IF;
  IF NOT (SELECT p.prosecdef AND pg_get_userbyid(p.proowner) = 'postgres' FROM pg_proc p WHERE p.oid = v_v1) THEN
    RAISE EXCEPTION 'ISR-01 0266: the raw as-of projection is no postgres-owned definer';
  END IF;
  -- Every caller of V1 runs as postgres: a postgres-owned definer, or an invoker no application role executes (its own
  -- callers are proven definers by the verifier's census).
  IF EXISTS (SELECT 1 FROM pg_proc p
              WHERE p.oid <> v_v1 AND p.prosrc LIKE '%get_session_historical_projection_v1(%'
                AND NOT (p.prosecdef AND pg_get_userbyid(p.proowner) = 'postgres')
                AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
                     OR has_function_privilege('service_role', p.oid, 'EXECUTE'))) THEN
    RAISE EXCEPTION 'ISR-01 0266: an invoker an application role executes calls the raw as-of projection';
  END IF;
  -- The readers stay the person's: V2 and the relations authenticated-executable, never anon.
  IF NOT has_function_privilege('authenticated', 'public.get_session_historical_projection_v2(uuid,integer)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.get_my_thread_relations_v1(uuid,integer)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.get_session_historical_projection_v2(uuid,integer)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.get_my_thread_relations_v1(uuid,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0266: a session-map reader''s privileges moved';
  END IF;
  -- 2: the SESSION refusals present; 0256's and 0263's edits of V2 kept.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.get_session_historical_projection_v2(uuid,integer)'::regprocedure);
  IF strpos(v_src, '-- ISR-01 (0266, QAN-BL-INTEL-25): a deleted conversation (its mark, from the command''s commit) is not the caller''s to see,') = 0
     OR strpos(v_src, 'IF cognition_private.subject_barred_v1(caller, ''SESSION'', p_session_id) THEN') = 0
     OR strpos(v_src, 'isr_barred_threads uuid[] := cognition_private.barred_ids_v1(auth.uid(), ''THREAD'');') = 0
     OR strpos(v_src, 'CASE WHEN t.id = ANY (isr_barred_threads)') = 0
     OR strpos(v_src, 'AND NOT (h.id = ANY (isr_barred_readings))), ''REVIEW_PENDING'') AS change') = 0
     OR strpos(v_src, '''origin'', CASE WHEN t.established_session_id IS NULL THEN ''null''::jsonb /* ISR-01 (0256) DEC-14 */') = 0
     OR strpos(v_src, 'FROM public.get_session_historical_projection_v1(p_session_id, p_tc) v') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0266: the session map lost an edit';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.get_my_thread_relations_v1(uuid,integer)'::regprocedure);
  IF strpos(v_src, '-- ISR-01 (0266, QAN-BL-INTEL-25): a deleted conversation is refused like one that is not the caller''s.') = 0
     OR strpos(v_src, 'IF cognition_private.subject_barred_v1(caller, ''SESSION'', p_session_id) THEN') = 0
     OR strpos(v_src, 'SELECT p.threads INTO v_threads FROM public.get_session_historical_projection_v1(p_session_id, p_tc) p;') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0266: the session-bound relations lost an edit';
  END IF;
  -- 3: the derived Readings planned for the actual person, their search path kept.
  IF NOT (SELECT p.proconfig @> ARRAY['plan_cache_mode=force_custom_plan', 'search_path=""'] FROM pg_proc p
           WHERE p.oid = 'cognition_private.readings_resting_on_barred_memories_v1(uuid)'::regprocedure) THEN
    RAISE EXCEPTION 'ISR-01 0266: the derived Readings are not pinned to custom plans';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0266: an application role executes a cognition_private internal';
  END IF;
END$$;
