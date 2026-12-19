-- =====================================================================================================================
-- 0276 — INTEL-SEMANTIC-REVIEW-01 (ISR-01): A DELETED CONVERSATION'S PERSONAL MEASUREMENTS ARE ERASED WITH IT
--        (QAN-BL-INTEL-26, open point 2). A separate migration; 0273 and every earlier migration are not edited.
--
-- Authority: the Product Owner's decision of 2026-12-18 on QAN-BL-INTEL-26: "Conversation deletion must remove associated
-- personal measurement content and identifiers unless an explicitly approved retention requirement applies. Properly
-- anonymized aggregate statistics may remain under the governing contracts."; the ISR-01 Phase C implementation contract
-- v1 §4.4 row 2 (delete a conversation: "every derived item resting on it"), §4.5 (governed deletion is the one exception
-- to immutability: the existing gate, no trigger disabled, a resurrection guard) and §4.8 (records and retention).
--
-- THE GAP. The HIM measurement rows taken IN a conversation are keyed to it by context, not by a foreign key
-- (context_kind = 'CONVERSATION_SESSION', context_id = the session id as text). The governed erasure of a deleted
-- conversation (0237 as edited) follows foreign keys and its own lists, so it never reached them: they stayed, with a
-- dangling session id, holding ids, codes, instants and the person's structured answer (response_code) and its score.
-- 0273 hides them from the owner's own reads; account deletion erases them (0130). Nothing erased them for a conversation.
--
-- THE ROWS (the census, on the schema at 0273):
--   him_measurement_events          context_kind / context_id           the measurement taken in the conversation
--   him_measurement_observations    context_kind / context_id           the person's structured answer (response_code)
--   him_calculation_results         context_kind / context_id           its calculated score
--   him_calibration_evaluations     context_kind / context_id           an evaluation of such a result
--   him_metric_snapshots            context_kind / context_id           the snapshot of such a result
--   him_energy_calculation_supersessions   measurement_event_id         the corrections inside such a measurement event
--   him_session_context_bindings    conversation_session_id (FK)        which goal / situation / decision / relationship
--                                                                       the conversation was bound to (ids only)
--   NOT conversation-keyed, untouched: him_measurement_targets (the person's own goal / situation / decision /
--   relationship, 0013) and every measurement whose context is such a target (context_kind GOAL / SITUATION / DECISION /
--   RELATIONSHIP / GLOBAL): no column of those rows names a conversation or a turn. The catalogue tables
--   (him_metric_definitions, him_scale_contracts, him_calculation_models, him_governance_approvals,
--   him_canonical_model_bindings) hold no person.
--
-- RETENTION. No explicitly approved retention requirement exists for any of these rows: the measurement contracts
-- (docs/hse-energy-measurement-model-v1.md, docs/human-model-him-runtime-foundation-v1.md,
-- docs/him-metric-calculation-calibration-runtime-v1.md) say "append-only" / "immutable", which the ISR-01 contract §4.5
-- resolves ("Immutability protects the past against alteration ... It is not a promise to keep data the person asked to
-- delete"); the ISR-01 contract §4.8 lists no measurement record; the account erasure (0130) already erases all of them.
-- No anonymized aggregate of them is stored anywhere (the trend, snapshot and aggregation reads of 0017 / 0018 / 0052 -
-- 0061 are computed at read time from these rows), so nothing is kept and nothing needs recomputation.
--
-- THE FIX.
--   1. cognition_private.erase_conversation_measurements_v1: erases the rows above for the given conversations through
--      0237's erase_where_v1 (children first along the foreign keys), inside the EXISTING governed erasure boundary - it
--      opens nothing itself, so outside the boundary the immutability guards refuse it as before.
--   2. The erasure of a deleted conversation calls it: ONE counted edit of the live erasure_step_v1, step 9 (the
--      conversation's derived layers - the same run, the same transaction as that pass), for an OWNER_DELETION of a
--      SESSION. It is NOT conditional on the conversation's evidence being erasable: when another module holds the
--      evidence (a recording, a Replay, a publication: the run ends BLOCKED, 0237 §2) the measurements still go - no
--      other module owns them. A consent erasure (OD-1) keeps every conversation's evidence and is not changed.
--   3. The residue check reads them: ONE counted edit of the live erasure_remaining_v1 - a measurement row of the deleted
--      conversation still standing starts another pass.
--   4. RESURRECTION GUARD (§4.5 step 3): BEFORE INSERT on him_measurement_events and him_session_context_bindings - a
--      measurement or a binding can no longer be recorded for a conversation the person deleted (55000
--      COGNITION_ERASED_SUBJECT_CANNOT_RETURN, 0237's code). Observations, results, snapshots, evaluations and
--      supersessions all require an event's observation by foreign key, so the event is the one door.
--   5. ONE-TIME BACKFILL, idempotent: the rows earlier deletions left - a CONVERSATION_SESSION context whose conversation
--      no longer exists, or whose conversation is the subject of an owner deletion - are erased here, inside the same
--      governed boundary, opened for this migration's own transaction and closed again before the block ends.
--
-- WHAT DOES NOT CHANGE: no table, column, policy or grant; 0273's read bar (its policies now hide rows that no longer
-- exist); the account erasure; every other erasure step; no trigger is disabled.
-- NOTHING IS ACTIVATED: no mode, consent text or copy changes.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. The erasure of the conversation-keyed measurement rows (inside the governed boundary its caller opened).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.erase_conversation_measurements_v1(p_user_id uuid, p_session_ids text[]) RETURNS bigint
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_owner text := CASE WHEN p_user_id IS NULL THEN '' ELSE format(' AND user_id = %L::uuid', p_user_id) END;
  v_ctx text;
  v_n bigint := 0;
  t text;
BEGIN
  IF coalesce(cardinality(p_session_ids), 0) = 0 THEN RETURN 0; END IF;
  v_ctx := format('context_kind = ''CONVERSATION_SESSION'' AND lower(context_id) = ANY (%L::text[])', p_session_ids) || v_owner;
  -- The corrections inside a measurement event of the conversation (they reference its observations, results, snapshots).
  v_n := cognition_private.erase_where_v1('public.him_energy_calculation_supersessions',
           format('measurement_event_id IN (SELECT e.id FROM public.him_measurement_events e WHERE %s)', v_ctx) || v_owner);
  -- Children first: an evaluation references its result, a snapshot its result and observation, an observation its event.
  FOREACH t IN ARRAY ARRAY['public.him_calibration_evaluations', 'public.him_metric_snapshots', 'public.him_calculation_results',
      'public.him_measurement_observations', 'public.him_measurement_events'] LOOP
    v_n := v_n + cognition_private.erase_where_v1(t::regclass, v_ctx);
  END LOOP;
  -- The conversation's binding to a goal / situation / decision / relationship (ids only).
  v_n := v_n + cognition_private.erase_where_v1('public.him_session_context_bindings',
           format('conversation_session_id::text = ANY (%L::text[])', p_session_ids) || v_owner);
  RETURN v_n;
END$$;

-- Whether a measurement row of that conversation still stands (the residue check).
CREATE FUNCTION cognition_private.conversation_measurements_remain_v1(p_user_id uuid, p_session_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.him_measurement_events x WHERE x.user_id = p_user_id AND x.context_kind = 'CONVERSATION_SESSION' AND lower(x.context_id) = p_session_id::text)
      OR EXISTS (SELECT 1 FROM public.him_measurement_observations x WHERE x.user_id = p_user_id AND x.context_kind = 'CONVERSATION_SESSION' AND lower(x.context_id) = p_session_id::text)
      OR EXISTS (SELECT 1 FROM public.him_calculation_results x WHERE x.user_id = p_user_id AND x.context_kind = 'CONVERSATION_SESSION' AND lower(x.context_id) = p_session_id::text)
      OR EXISTS (SELECT 1 FROM public.him_calibration_evaluations x WHERE x.user_id = p_user_id AND x.context_kind = 'CONVERSATION_SESSION' AND lower(x.context_id) = p_session_id::text)
      OR EXISTS (SELECT 1 FROM public.him_metric_snapshots x WHERE x.user_id = p_user_id AND x.context_kind = 'CONVERSATION_SESSION' AND lower(x.context_id) = p_session_id::text)
      OR EXISTS (SELECT 1 FROM public.him_session_context_bindings x WHERE x.user_id = p_user_id AND x.conversation_session_id = p_session_id)
$$;

COMMENT ON FUNCTION cognition_private.erase_conversation_measurements_v1(uuid, text[]) IS
  'ISR-01 0276: erases the HIM measurement rows keyed to the given conversations (context CONVERSATION_SESSION) and their context bindings, children first. Opens no boundary: it deletes only inside the governed erasure its caller opened.';
COMMENT ON FUNCTION cognition_private.conversation_measurements_remain_v1(uuid, uuid) IS
  'ISR-01 0276: whether a HIM measurement row or context binding of that conversation still stands (the erasure''s residue check).';

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. / 3. The counted edits of the live erasure step and residue check (0237 as edited by 0238 - 0262).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0276_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0276: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

SELECT pg_temp.isr01_0276_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    -- The live call's provisional attention (the voice module's derived layer; the recording is the voice module's).$e$,
    'to', $e$    -- ISR-01 (0276, QAN-BL-INTEL-26): a deleted conversation's personal measurements (HIM rows keyed to it by context, and
    -- its context bindings) - whether or not another module holds the conversation's evidence.
    IF p_run.origin = 'OWNER_DELETION' AND p_run.subject_kind = 'SESSION' THEN
      n := n + cognition_private.erase_conversation_measurements_v1(p_run.user_id, ARRAY[p_run.subject_id::text]);
    END IF;
    -- The live call's provisional attention (the voice module's derived layer; the recording is the voice module's).$e$)));

SELECT pg_temp.isr01_0276_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT EXISTS (SELECT 1 FROM public.memories x JOIN s ON s.kind = 'MEMORY' AND s.id = x.id)$e$,
    'to', $e$  SELECT EXISTS (SELECT 1 FROM public.memories x JOIN s ON s.kind = 'MEMORY' AND s.id = x.id)
      -- ISR-01 (0276, QAN-BL-INTEL-26): a measurement row of the deleted conversation still standing is residue.
      OR (p_run.origin = 'OWNER_DELETION' AND p_run.subject_kind = 'SESSION'
          AND cognition_private.conversation_measurements_remain_v1(p_run.user_id, p_run.subject_id))$e$)));

DROP FUNCTION pg_temp.isr01_0276_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. The resurrection guard: nothing is measured in, or bound to, a conversation the person deleted.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.refuse_deleted_conversation_measurement_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_session text;
BEGIN
  IF TG_TABLE_NAME = 'him_session_context_bindings' THEN
    v_session := NEW.conversation_session_id::text;
  ELSIF NEW.context_kind = 'CONVERSATION_SESSION' THEN
    v_session := lower(NEW.context_id);
  END IF;
  IF v_session IS NOT NULL AND EXISTS (
       SELECT 1 FROM cognition_private.erasure_runs r
        WHERE r.user_id = NEW.user_id AND r.origin = 'OWNER_DELETION' AND r.subject_kind = 'SESSION' AND r.subject_id::text = v_session) THEN
    RAISE EXCEPTION 'COGNITION_ERASED_SUBJECT_CANNOT_RETURN' USING ERRCODE = '55000',
      DETAIL = 'Nothing is measured in a conversation the person deleted (contract §4.5 step 3).';
  END IF;
  RETURN NEW;
END$$;

COMMENT ON FUNCTION cognition_private.refuse_deleted_conversation_measurement_v1() IS
  'ISR-01 0276: refuses a HIM measurement event or context binding for a conversation that is the subject of an owner deletion.';

CREATE TRIGGER him_measurement_events_deleted_conversation BEFORE INSERT ON public.him_measurement_events
  FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_deleted_conversation_measurement_v1();
CREATE TRIGGER him_session_context_bindings_deleted_conversation BEFORE INSERT ON public.him_session_context_bindings
  FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_deleted_conversation_measurement_v1();

REVOKE ALL ON FUNCTION cognition_private.erase_conversation_measurements_v1(uuid, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION cognition_private.conversation_measurements_remain_v1(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION cognition_private.refuse_deleted_conversation_measurement_v1() FROM PUBLIC;
DO $privileges$
DECLARE
  v_role text;
  v_fn text;
BEGIN
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = v_role) THEN
      FOREACH v_fn IN ARRAY ARRAY['cognition_private.erase_conversation_measurements_v1(uuid, text[])',
          'cognition_private.conversation_measurements_remain_v1(uuid, uuid)',
          'cognition_private.refuse_deleted_conversation_measurement_v1()'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', v_fn, v_role);
      END LOOP;
    END IF;
  END LOOP;
END
$privileges$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. The one-time backfill (idempotent: a second execution finds nothing and opens nothing).
--    The verifier replays exactly this block: keep the $backfill$ delimiters.
-- ---------------------------------------------------------------------------------------------------------------------
DO $backfill$
DECLARE
  v_sessions text[];
  v_n bigint;
BEGIN
  -- The conversations that no longer exist, or that the person deleted, and still have a measurement row or a binding.
  SELECT array_agg(DISTINCT x.sid) INTO v_sessions
    FROM (SELECT lower(m.context_id) AS sid FROM public.him_measurement_events m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION SELECT lower(m.context_id) FROM public.him_measurement_observations m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION SELECT lower(m.context_id) FROM public.him_calculation_results m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION SELECT lower(m.context_id) FROM public.him_calibration_evaluations m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION SELECT lower(m.context_id) FROM public.him_metric_snapshots m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION SELECT b.conversation_session_id::text FROM public.him_session_context_bindings b) x
   WHERE NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id::text = x.sid)
      OR EXISTS (SELECT 1 FROM cognition_private.erasure_runs r
                  WHERE r.origin = 'OWNER_DELETION' AND r.subject_kind = 'SESSION' AND r.subject_id::text = x.sid);
  IF v_sessions IS NULL THEN
    RAISE NOTICE 'ISR-01 0276 backfill: no measurement row of a deleted conversation';
    RETURN;
  END IF;
  -- THE GATE (0130's governed Personal erasure boundary), for this transaction only; closed again below.
  INSERT INTO personal_data_private.erasure_authorizations (transaction_id, deletion_id)
  VALUES (pg_catalog.txid_current(), gen_random_uuid());
  PERFORM pg_catalog.set_config('qandeel.personal_erasure', pg_catalog.txid_current()::text, true);
  v_n := cognition_private.erase_conversation_measurements_v1(NULL, v_sessions);
  DELETE FROM personal_data_private.erasure_authorizations a WHERE a.transaction_id = pg_catalog.txid_current();
  PERFORM pg_catalog.set_config('qandeel.personal_erasure', '', true);
  RAISE NOTICE 'ISR-01 0276 backfill: % row(s) of % deleted conversation(s) erased', v_n, cardinality(v_sessions);
END
$backfill$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Deploy guard.
-- ---------------------------------------------------------------------------------------------------------------------
DO $guard$
DECLARE
  v_src text;
  v_call CONSTANT text := 'cognition_private.erase_conversation_measurements_v1(p_run.user_id, ARRAY[p_run.subject_id::text])';
  v_check CONSTANT text := 'cognition_private.conversation_measurements_remain_v1(p_run.user_id, p_run.subject_id)';
BEGIN
  -- The step erases the measurements once, in step 9 (before the evidence step), and every earlier edit is kept.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure);
  IF (length(v_src) - length(replace(v_src, v_call, ''))) / length(v_call) <> 1
     OR strpos(v_src, v_call) > strpos(v_src, 'WHEN 10 THEN') OR strpos(v_src, v_call) < strpos(v_src, 'WHEN 9 THEN')
     OR strpos(v_src, 'erasure_detach_kept_origins_v1(p_run)') = 0 OR strpos(v_src, 'erasure_reevaluate_evidence_items_v1(p_run)') = 0
     OR strpos(v_src, 'erasure_withdraw_replays_v1(p_run)') = 0 OR strpos(v_src, 'erase_session_replays_and_voice_v1(p_run)') = 0
     OR strpos(v_src, 'erase_knowledge_embeddings_v1(p_run)') = 0 OR strpos(v_src, 'erasure_understanding_revisions_v1(r)') = 0
     OR strpos(v_src, 'erasure_hearing_sessions_v1(r)') = 0 OR strpos(v_src, 'erasure_episode_sessions_v1(r)') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0276: the erasure step does not erase the measurements once in step 9, or lost an earlier edit';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure);
  IF (length(v_src) - length(replace(v_src, v_check, ''))) / length(v_check) <> 1
     OR strpos(v_src, 'erasure_evidence_items_v1(p_run.id)') = 0 OR strpos(v_src, 'erasure_understanding_revisions_v1(p_run.id)') = 0
     OR strpos(v_src, 'erasure_embedding_targeted_v1(') = 0 OR strpos(v_src, 'erasure_episode_sessions_v1(p_run.id)') = 0
     OR strpos(v_src, 'erasure_hearing_sessions_v1(p_run.id)') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0276: the residue check does not read the measurements once, or lost an earlier edit';
  END IF;
  -- The new functions: pinned search_path, no application role; the eraser and the check are invokers that open nothing.
  IF EXISTS (SELECT 1 FROM pg_proc p
              WHERE p.oid IN ('cognition_private.erase_conversation_measurements_v1(uuid, text[])'::regprocedure,
                              'cognition_private.conversation_measurements_remain_v1(uuid, uuid)'::regprocedure,
                              'cognition_private.refuse_deleted_conversation_measurement_v1()'::regprocedure)
                AND (p.proconfig IS DISTINCT FROM ARRAY['search_path=""']
                     OR has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
                     OR has_function_privilege('service_role', p.oid, 'EXECUTE')
                     OR p.prosrc ~ 'set_config\(''qandeel\.personal_erasure''|erasure_authorizations|session_replication_role|DISABLE TRIGGER'))
     OR (SELECT p.prosecdef FROM pg_proc p WHERE p.oid = 'cognition_private.erase_conversation_measurements_v1(uuid, text[])'::regprocedure)
     OR (SELECT p.prosecdef FROM pg_proc p WHERE p.oid = 'cognition_private.conversation_measurements_remain_v1(uuid, uuid)'::regprocedure) THEN
    RAISE EXCEPTION 'ISR-01 0276: a new function is not the governed one';
  END IF;
  -- The guard is installed on both doors, BEFORE INSERT, enabled.
  IF (SELECT count(*) FROM pg_trigger t
       WHERE t.tgfoid = 'cognition_private.refuse_deleted_conversation_measurement_v1()'::regprocedure AND NOT t.tgisinternal
         AND t.tgenabled = 'O' AND t.tgtype = 7
         AND t.tgrelid IN ('public.him_measurement_events'::regclass, 'public.him_session_context_bindings'::regclass)) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0276: the deleted-conversation guard is not installed on both tables';
  END IF;
  -- The backfill left nothing, and the boundary is closed.
  IF EXISTS (SELECT 1 FROM (
               SELECT lower(m.context_id) AS sid FROM public.him_measurement_events m WHERE m.context_kind = 'CONVERSATION_SESSION'
               UNION SELECT lower(m.context_id) FROM public.him_measurement_observations m WHERE m.context_kind = 'CONVERSATION_SESSION'
               UNION SELECT lower(m.context_id) FROM public.him_calculation_results m WHERE m.context_kind = 'CONVERSATION_SESSION'
               UNION SELECT lower(m.context_id) FROM public.him_calibration_evaluations m WHERE m.context_kind = 'CONVERSATION_SESSION'
               UNION SELECT lower(m.context_id) FROM public.him_metric_snapshots m WHERE m.context_kind = 'CONVERSATION_SESSION'
               UNION SELECT b.conversation_session_id::text FROM public.him_session_context_bindings b) x
              WHERE NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id::text = x.sid)
                 OR EXISTS (SELECT 1 FROM cognition_private.erasure_runs r
                             WHERE r.origin = 'OWNER_DELETION' AND r.subject_kind = 'SESSION' AND r.subject_id::text = x.sid)) THEN
    RAISE EXCEPTION 'ISR-01 0276: a measurement row of a deleted conversation survived the backfill';
  END IF;
  IF EXISTS (SELECT 1 FROM personal_data_private.erasure_authorizations a WHERE a.transaction_id = pg_catalog.txid_current())
     OR coalesce(pg_catalog.current_setting('qandeel.personal_erasure', true), '') <> '' THEN
    RAISE EXCEPTION 'ISR-01 0276: the backfill left the erasure boundary open';
  END IF;
END
$guard$;
