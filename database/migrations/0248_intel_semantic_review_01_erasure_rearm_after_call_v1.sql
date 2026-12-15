-- =====================================================================================================================
-- 0248 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1, Stage 1 completion (work package s1f, follow-up): A CONVERSATION'S
--        DELETION HELD BY A LIVE CALL OR AN ACTIVE RECORDING COMPLETES WHEN THE CALL OR THE RECORDING ENDS.
--
-- Authority: the ISR-01 Phase C implementation contract v1 - §4.4 row 2 (a conversation's deletion deletes its turns,
-- units, transcripts, recordings, its Replay versions and exports), §4.5 (the governed erasure), §4.6; the approval
-- annex v1 §4 (immediate exclusion at the command); Stage 1 completion decisions DEC-04 (prevention of use never relies on
-- the worker cycle) and DEC-11 (no gap); the integrator's Stage 1 residue item for s1f (2026-12-15): a deletion during a
-- live call or an active recording ended BLOCKED (VOICE) and nothing re-armed it, so the person's deletion never
-- completed.
--
-- 1. WHY A RUN IS HELD. 0237's expansion (expand_erasure_v1) holds a conversation's evidence back when
--    session_evidence_residue_v1 reports a class (0246: VOICE only while a call of the conversation is not ENDED or one of
--    its recordings is still RECORDING). The conversation's evidence is then left out of the run's closure (no
--    SESSION_EVIDENCE subject), the steps erase everything else, and the run ends BLOCKED with that residue - a final
--    state. The conversation stays barred by its mark throughout (immediate prevention, unchanged).
--
-- 2. THE RE-ARM. The erasure worker's claim (server_claim_cognitive_erasures_v1, the job's one scheduling entry) now first
--    re-arms, back to PENDING, every BLOCKED run that is a person's deletion of a conversation and that the voice module
--    held (VOICE in its residue) once NOTHING holds the conversation's evidence any more: the call has ended and the
--    recording has left RECORDING, and no other class (REPLAY / PUBLIC) holds it. The same claim lists the re-armed run,
--    and the next pass of the existing erasure re-expands it under the person's lock (the residue judged again, the
--    conversation's evidence now in the closure) and runs the same steps - 0246's reach erases the recordings (their keys
--    to the existing media erasure queue), the voice rows and the Replays, and the run ends ERASED. Nothing else changes.
--    A run whose evidence was already in its closure (a residue found by the last step, not the expansion) is never
--    re-armed: re-arming is for the held evidence only, so a run cannot cycle.
--    A call that starts again before the pass simply holds it again (BLOCKED (VOICE)), to be re-armed when it ends.
--
-- 3. THE RECORD CHANGES ONLY BY ITS ERASURE. 0237's guard keeps a finished run final. It now also admits exactly this
--    transition - BLOCKED to PENDING, the identity, the counters and the expansion time unchanged, next_step 0, no
--    residue, not finished - inside the re-arm's own transaction-local setting AND only for a run the re-arm predicate
--    accepts at that moment (the guard re-checks it). Anything else is refused as before.
--
-- Counted CREATE OR REPLACE edits only (0237's claim and guard); no table, no trigger, nothing on the call path. 0246 is
-- not edited.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE RE-ARM PREDICATE AND THE RE-ARM
-- ---------------------------------------------------------------------------------------------------------------------
-- Whether a finished run is a conversation's deletion the voice module held, and nothing holds the conversation now.
CREATE FUNCTION cognition_private.erasure_rearmable_v1(p_run cognition_private.erasure_runs) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_run.state = 'BLOCKED' AND p_run.origin = 'OWNER_DELETION' AND p_run.subject_kind = 'SESSION'
     AND 'VOICE' = ANY (coalesce(p_run.residue_classes, '{}'::text[]))
     AND p_run.residue_classes <@ ARRAY['VOICE', 'REPLAY', 'PUBLIC']::text[]
     -- the expansion held the evidence back (a residue the last step found is never re-armed)
     AND NOT EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
                      WHERE s.run_id = p_run.id AND s.kind = 'SESSION_EVIDENCE')
     AND EXISTS (SELECT 1 FROM public.conversation_sessions c WHERE c.id = p_run.subject_id AND c.user_id = p_run.user_id)
     AND cardinality(cognition_private.session_evidence_residue_v1(p_run.user_id, p_run.subject_id)) = 0
$$;

-- Re-arms (back to PENDING) up to p_limit such runs; returns how many. Called by the worker's claim.
CREATE FUNCTION cognition_private.rearm_voice_held_erasures_v1(p_limit integer) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer;
BEGIN
  PERFORM pg_catalog.set_config('cognition.erasure_rearm', pg_catalog.txid_current()::text, true);
  WITH c AS (
    SELECT r.id FROM cognition_private.erasure_runs r
     WHERE r.state = 'BLOCKED' AND r.origin = 'OWNER_DELETION' AND r.subject_kind = 'SESSION'
       AND 'VOICE' = ANY (coalesce(r.residue_classes, '{}'::text[]))
       AND cognition_private.erasure_rearmable_v1(r)
     ORDER BY r.requested_at, r.id
     LIMIT GREATEST(1, LEAST(coalesce(p_limit, 50), 500))
     FOR UPDATE SKIP LOCKED)
  UPDATE cognition_private.erasure_runs r SET state = 'PENDING', next_step = 0, residue_classes = NULL, finished_at = NULL,
         updated_at = pg_catalog.clock_timestamp()
    FROM c WHERE r.id = c.id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  PERFORM pg_catalog.set_config('cognition.erasure_rearm', '', true);
  RETURN v_n;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. COUNTED EDITS (each tagged ISR-01 (0248))
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0248_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0248: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 2a. The worker's claim re-arms the held runs first, then lists the open runs (the re-armed among them).
SELECT pg_temp.isr01_0248_edit('public.server_claim_cognitive_erasures_v1(integer)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  RETURN QUERY SELECT r.id, r.origin, r.state FROM cognition_private.erasure_runs r
$e$, 'to', $e$  -- ISR-01 (0248): a conversation's deletion the voice module held completes once its call / recording has ended.
  PERFORM cognition_private.rearm_voice_held_erasures_v1(v_limit);
  RETURN QUERY SELECT r.id, r.origin, r.state FROM cognition_private.erasure_runs r
$e$)));

-- 2b. The run's guard admits exactly the re-arm (re-checking the predicate), nothing else.
SELECT pg_temp.isr01_0248_edit('cognition_private.guard_erasure_run_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF TG_OP = 'DELETE' AND cognition_private.account_erasure_v1() THEN RETURN OLD; END IF;
$e$, 'to', $e$  IF TG_OP = 'DELETE' AND cognition_private.account_erasure_v1() THEN RETURN OLD; END IF;
  -- ISR-01 (0248): the re-arm of a conversation's deletion the voice module held, once nothing holds it.
  IF TG_OP = 'UPDATE' AND pg_catalog.current_setting('cognition.erasure_rearm', true) = pg_catalog.txid_current()::text
     AND NEW.id = OLD.id AND NEW.user_id = OLD.user_id AND NEW.origin = OLD.origin
     AND NEW.subject_kind IS NOT DISTINCT FROM OLD.subject_kind AND NEW.subject_id IS NOT DISTINCT FROM OLD.subject_id
     AND NEW.command_id IS NOT DISTINCT FROM OLD.command_id AND NEW.withdrawn_at IS NOT DISTINCT FROM OLD.withdrawn_at
     AND NEW.requested_at = OLD.requested_at AND NEW.expanded_at IS NOT DISTINCT FROM OLD.expanded_at
     AND NEW.passes = OLD.passes AND NEW.rows_erased = OLD.rows_erased
     AND NEW.state = 'PENDING' AND NEW.next_step = 0 AND NEW.residue_classes IS NULL AND NEW.finished_at IS NULL
     AND cognition_private.erasure_rearmable_v1(OLD) THEN
    RETURN NEW;
  END IF;
$e$)));

DROP FUNCTION pg_temp.isr01_0248_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. PRIVILEGES
-- ---------------------------------------------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION cognition_private.erasure_rearmable_v1(cognition_private.erasure_runs) FROM PUBLIC;
REVOKE ALL ON FUNCTION cognition_private.rearm_voice_held_erasures_v1(integer) FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0248: an application role executes a cognition_private internal';
  END IF;
  IF (SELECT count(*) FROM pg_proc p WHERE p.prosrc LIKE '%ISR-01 (0248)%' AND p.oid IN (
        'public.server_claim_cognitive_erasures_v1(integer)'::regprocedure,
        'cognition_private.guard_erasure_run_v1()'::regprocedure)) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0248: a counted edit is not in place';
  END IF;
  -- 0246's reach and the voice residue rule it relies on are in place.
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure)
       NOT LIKE '%erase_session_replays_and_voice_v1(p_run)%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.session_evidence_residue_v1(uuid,uuid)'::regprocedure)
       NOT LIKE '%session_voice_in_flight_v1(p_user, p_session)%' THEN
    RAISE EXCEPTION 'ISR-01 0248: 0246''s conversation reach is not in place';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
                  AND t.tgrelid = 'cognition_private.erasure_runs'::regclass
                  AND t.tgfoid = 'cognition_private.guard_erasure_run_v1()'::regprocedure) THEN
    RAISE EXCEPTION 'ISR-01 0248: the erasure run guard is not installed';
  END IF;
END$$;
