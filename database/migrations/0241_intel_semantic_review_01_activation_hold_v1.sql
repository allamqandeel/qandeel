-- =====================================================================================================================
-- 0241 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.6: AUTOMATIC HELD ON REPEATED FAILURE and the OWED WORK.
--
-- Authority: the ISR-01 Phase C implementation contract v1 §5.4 rule 6 ("a responsibility that fails records *failed,
-- owed*, releases the item, never blocks the reply or the person's other work; three paid attempts remain the bound; a
-- responsibility failing repeatedly is put in HELD automatically and reported"), §6.2 WP1.6, §9.3 (activation modes held in
-- the database, changeable without a deployment; HELD: no writer for that responsibility, evidence keeps being committed,
-- the work recorded as owed) and §9.4 (the default rollback is ACTIVE -> HELD; owed work "bounded; oldest first; never
-- dropped"; safe re-activation "owed work is processed oldest first ... the decision records show what was skipped"),
-- §4.8 / OD-7 (decision records content-free, every diagnostic read logged), and the approval annex v1 §4 ("Restart, retry,
-- rollback": consent states and suppression marks are outside the activation modes).
--
-- 0235 installed the modes (no row = LEGACY), their append-only history, the operator act and an explicit hold
-- (server_hold_cognitive_responsibility_v1, ACTIVE / SHADOW only). What it left to the caller is WHEN to hold. This
-- migration makes that the database's: nothing here reads or writes conversation content; every new column is a code, a
-- count or an instant.
--
-- 1. THE RULE. A failure is a decision record with outcome FAILED_OWED (§5.4 rule 6's "failed, owed") of one of the seven
--    responsibilities, recorded under SHADOW or ACTIVE. When the person's CURRENT mode for that responsibility is SHADOW or
--    ACTIVE and, counting only failures recorded under that same mode, since its last mode change and within the policy's
--    window, the policy's threshold is reached, the mode becomes HELD (actor AUTOMATIC_HOLD, reason REPEATED_FAILURE) and
--    one content-free decision record (AUTOMATIC_HOLD / APPLIED / REPEATED_FAILURE, subject_ids = the counted failure
--    records) reports it. Everything else is not a failure of the responsibility: REJECTED (the database refusing an
--    unsupported item is a verdict, CA-07), DISCARDED_* and SKIPPED_NOT_PERMITTED (the person's consent and deletions),
--    HELD_OWED (the hold itself). LEGACY never auto-holds (no new writer runs there); HELD is already the safe stop.
-- 2. THE NUMBERS (contract gap, flagged: §5.4 says "repeatedly" and gives no number). They are CONFIGURATION in the database
--    (§9.3: changeable without a deployment), per responsibility, operator-set, with a conservative default: THREE failures
--    within ONE HOUR (the same three as §5.4's paid-attempt bound; an hour is short enough that one faulty release is
--    stopped within the person's next conversation). Bounds: 2..64 failures (a hold record names at most 64), 60 s..7 days.
-- 3. WHERE IT RUNS. An AFTER INSERT trigger on the decision records evaluates the rule for every FAILED_OWED recorded under
--    SHADOW / ACTIVE, whoever records it - the API's recorder or a database writer - so no writer can forget it. The rule
--    takes the person's lock EXCLUSIVE (as a mode change does): from the trigger WITHOUT WAITING (a writer that records a
--    failure while it holds the person's lock SHARED, or another transaction does, must never deadlock on it - the
--    evaluation is then left to the next failure, the failure itself is always recorded); through the API's recorder
--    (server_record_cognitive_failure_v1) by WAITING for it before the record is written, so concurrent failures of one
--    person are counted exactly once each and exactly one hold is recorded.
-- 4. LEAVING HELD is the documented act only: cognition_private.operator_set_activation_mode_v1 (0235; no application role
--    executes it). No service_role function moves a responsibility out of HELD. After the act the count restarts: only
--    failures recorded after the latest mode change count, so a re-activation is never re-held by the failures that held it.
-- 5. THE OWED WORK (§9.4). public.server_owed_cognitive_work_v1 lists, oldest first and bounded, the work recorded as owed
--    (HELD_OWED, FAILED_OWED) whose item - the record's first subject id - has no later settling decision of the same kind
--    (APPLIED, SHADOW_ONLY, NO_CHANGE, REJECTED, DISCARDED_*, SKIPPED_NOT_PERMITTED); one entry per item (its oldest), so
--    re-processing an item twice is never offered. Ids and codes only; the read is logged (OD-7). Re-doing the work is the
--    writer's own: it passes the same fences as any work (annex §4), so owed work resting on deleted knowledge or on a
--    changed consent is discarded, never applied.
--
-- WHAT IS NOT CHANGED: the modes table, its history, the operator act, the explicit hold, the decision-record writer, the
-- reader of the mode (0235); every present (LEGACY) path - none of them reads a mode, and nothing here is reached by a
-- LEGACY decision; the consent states and the suppression marks (outside the modes, annex §4).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE POLICY (configuration; one row per responsibility; operator-set; guarded)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.activation_hold_policy (
    responsibility text NOT NULL,
    failure_threshold integer NOT NULL,
    window_seconds integer NOT NULL,
    reason text NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_activation_hold_policy_pk PRIMARY KEY (responsibility),
    CONSTRAINT cognition_activation_hold_policy_responsibility_check CHECK (responsibility IN (
        'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE')),
    CONSTRAINT cognition_activation_hold_policy_threshold_check CHECK (failure_threshold BETWEEN 2 AND 64),
    CONSTRAINT cognition_activation_hold_policy_window_check CHECK (window_seconds BETWEEN 60 AND 604800),
    CONSTRAINT cognition_activation_hold_policy_reason_check CHECK (reason ~ '^[A-Z][A-Z0-9_]{2,63}$')
);
INSERT INTO cognition_private.activation_hold_policy (responsibility, failure_threshold, window_seconds, reason)
SELECT r, 3, 3600, 'CONSERVATIVE_DEFAULT'
  FROM unnest(ARRAY['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE']) r;

CREATE FUNCTION cognition_private.guard_hold_policy_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND pg_catalog.current_setting('cognition.definer', true) = pg_catalog.txid_current()::text
     AND NEW.responsibility = OLD.responsibility THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'COGNITION_HOLD_POLICY_CHANGES_ONLY_BY_ITS_COMMAND' USING ERRCODE = '55000';
END$$;
CREATE TRIGGER cognition_activation_hold_policy_guarded BEFORE UPDATE OR DELETE ON cognition_private.activation_hold_policy
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_hold_policy_v1();

-- Operator act (psql as the owner): set one responsibility's threshold and window.
CREATE FUNCTION cognition_private.operator_set_hold_policy_v1(p_responsibility text, p_failure_threshold integer, p_window_seconds integer,
    p_reason text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_responsibility IS NULL OR p_failure_threshold IS NULL OR p_window_seconds IS NULL OR p_reason IS NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.set_config('cognition.definer', pg_catalog.txid_current()::text, true);
  UPDATE cognition_private.activation_hold_policy p
     SET failure_threshold = p_failure_threshold, window_seconds = p_window_seconds, reason = p_reason, changed_at = clock_timestamp()
   WHERE p.responsibility = p_responsibility;
  PERFORM pg_catalog.set_config('cognition.definer', '', true);
  IF NOT FOUND THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  RETURN QUERY SELECT 'SET'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE RULE: true when this evaluation put the responsibility in HELD
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.hold_on_repeated_failure_v1(p_user_id uuid, p_responsibility text, p_wait boolean)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode cognition_private.activation_modes;
  v_policy cognition_private.activation_hold_policy;
  v_failures uuid[];
BEGIN
  -- An unlocked first look: LEGACY (no row) and HELD never auto-hold, and take no lock.
  IF NOT EXISTS (SELECT 1 FROM cognition_private.activation_modes m
                  WHERE m.user_id = p_user_id AND m.responsibility = p_responsibility AND m.mode IN ('SHADOW', 'ACTIVE')) THEN
    RETURN false;
  END IF;
  IF p_wait THEN
    PERFORM cognition_private.lock_person_v1(p_user_id, true);
  ELSE
    -- Never waits (header 3): the advisory lock, then the head row, both or nothing.
    IF NOT pg_catalog.pg_try_advisory_xact_lock(cognition_private.person_lock_key_v1(p_user_id)) THEN RETURN false; END IF;
    BEGIN
      PERFORM 1 FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id FOR UPDATE NOWAIT;
    EXCEPTION WHEN lock_not_available THEN
      RETURN false;
    END;
  END IF;
  SELECT * INTO v_mode FROM cognition_private.activation_modes m
   WHERE m.user_id = p_user_id AND m.responsibility = p_responsibility FOR UPDATE;
  IF NOT FOUND OR v_mode.mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN false; END IF;
  SELECT * INTO v_policy FROM cognition_private.activation_hold_policy p WHERE p.responsibility = p_responsibility;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT array_agg(f.id ORDER BY f.recorded_at, f.id) INTO v_failures FROM (
    SELECT d.id, d.recorded_at FROM cognition_private.decision_records d
     WHERE d.user_id = p_user_id AND d.responsibility = p_responsibility AND d.outcome = 'FAILED_OWED'
       AND d.mode = v_mode.mode
       AND d.recorded_at >= v_mode.changed_at
       AND d.recorded_at >= clock_timestamp() - make_interval(secs => v_policy.window_seconds)
     ORDER BY d.recorded_at DESC, d.id DESC
     LIMIT v_policy.failure_threshold) f;
  IF coalesce(cardinality(v_failures), 0) < v_policy.failure_threshold THEN RETURN false; END IF;
  PERFORM cognition_private.change_mode_v1(p_user_id, p_responsibility, 'HELD', 'REPEATED_FAILURE', 'AUTOMATIC_HOLD');
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids)
  VALUES (p_user_id, p_responsibility, v_mode.mode, 'AUTOMATIC_HOLD', 'APPLIED', 'REPEATED_FAILURE', v_failures);
  RETURN true;
END$$;

-- Every FAILED_OWED of a responsibility recorded under SHADOW / ACTIVE, whoever records it (header 3). Never waits.
CREATE FUNCTION cognition_private.decision_hold_on_failure_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM cognition_private.hold_on_repeated_failure_v1(NEW.user_id, NEW.responsibility, false);
  RETURN NULL;
END$$;
CREATE TRIGGER cognition_decision_records_hold_on_repeated_failure AFTER INSERT ON cognition_private.decision_records
    FOR EACH ROW
    WHEN (NEW.outcome = 'FAILED_OWED' AND NEW.mode IN ('SHADOW', 'ACTIVE') AND NEW.responsibility IN (
          'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE'))
    EXECUTE FUNCTION cognition_private.decision_hold_on_failure_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE API'S RECORDER OF A FAILURE (service_role): the record and the rule, exactly once per failure
-- ---------------------------------------------------------------------------------------------------------------------
-- p_record: server_record_cognitive_decision_v1's fields; outcome FAILED_OWED (given or implied); one of the seven
-- responsibilities; mode = the mode the work ran under. Answers the record's id, the mode now, and whether THIS failure put
-- the responsibility in HELD.
CREATE FUNCTION public.server_record_cognitive_failure_v1(p_user_id uuid, p_record jsonb)
RETURNS TABLE (decision_id uuid, mode text, held boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_resp text;
  v_before text;
  v_after text;
  v_id uuid;
BEGIN
  IF p_user_id IS NULL OR p_record IS NULL OR jsonb_typeof(p_record) <> 'object' THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_resp := p_record ->> 'responsibility';
  IF v_resp IS NULL OR v_resp NOT IN ('INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE')
     OR coalesce(p_record ->> 'outcome', 'FAILED_OWED') <> 'FAILED_OWED' THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_before := (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, v_resp) m);
  -- Concurrent failures of one person are serialised before the count (header 3); LEGACY and HELD take no lock.
  IF v_before IN ('SHADOW', 'ACTIVE') THEN
    PERFORM cognition_private.lock_person_v1(p_user_id, true);
    v_before := (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, v_resp) m);
  END IF;
  v_id := public.server_record_cognitive_decision_v1(p_user_id, p_record || '{"outcome": "FAILED_OWED"}'::jsonb);
  v_after := (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, v_resp) m);
  RETURN QUERY SELECT v_id, v_after, (v_before IN ('SHADOW', 'ACTIVE') AND v_after = 'HELD');
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE OWED WORK (service_role): oldest first, one entry per item, bounded; the read logged (OD-7)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_owed_cognitive_work_v1(p_user_id uuid, p_responsibility text, p_limit integer)
RETURNS TABLE (decision_id uuid, decision_kind text, outcome text, subject_ids uuid[], session_id uuid, recorded_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_rows integer;
BEGIN
  IF p_user_id IS NULL OR p_responsibility IS NULL OR p_responsibility NOT IN ('INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION',
       'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    SELECT o.id, o.decision_kind, o.outcome, o.subject_ids, o.session_id, o.recorded_at FROM (
      SELECT DISTINCT ON (d.decision_kind, d.subject_ids[1]) d.*
        FROM cognition_private.decision_records d
       WHERE d.user_id = p_user_id AND d.responsibility = p_responsibility
         AND d.outcome IN ('HELD_OWED', 'FAILED_OWED') AND cardinality(d.subject_ids) >= 1
         AND NOT EXISTS (
           SELECT 1 FROM cognition_private.decision_records s
            WHERE s.user_id = p_user_id AND s.responsibility = p_responsibility AND s.decision_kind = d.decision_kind
              AND s.subject_ids[1] = d.subject_ids[1] AND s.outcome NOT IN ('HELD_OWED', 'FAILED_OWED')
              AND s.recorded_at > d.recorded_at)
       ORDER BY d.decision_kind, d.subject_ids[1], d.recorded_at, d.id) o
     ORDER BY o.recorded_at, o.id
     LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 100), 500));
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  INSERT INTO cognition_private.decision_record_reads (user_id, reader, purpose_code, rows_read)
  VALUES (p_user_id, 'cognition.owed-work', 'OWED_WORK', v_rows);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES: default-deny; the internals no application role's; the two server functions service_role's only
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.activation_hold_policy ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.activation_hold_policy FROM PUBLIC;
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.guard_hold_policy_v1()', 'cognition_private.operator_set_hold_policy_v1(text,integer,integer,text)',
      'cognition_private.hold_on_repeated_failure_v1(uuid,text,boolean)', 'cognition_private.decision_hold_on_failure_v1()',
      'public.server_record_cognitive_failure_v1(uuid,jsonb)', 'public.server_owed_cognitive_work_v1(uuid,text,integer)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.server_record_cognitive_failure_v1(uuid, jsonb) TO service_role;
    GRANT EXECUTE ON FUNCTION public.server_owed_cognitive_work_v1(uuid, text, integer) TO service_role;
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT count(*) FROM cognition_private.activation_hold_policy) <> 7 THEN
    RAISE EXCEPTION 'ISR-01 0241: the hold policy must hold one row per responsibility';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0241: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0241: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0241: an application role executes a cognition_private internal';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgrelid = 'cognition_private.decision_records'::regclass
        AND t.tgfoid = 'cognition_private.decision_hold_on_failure_v1()'::regprocedure) <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0241: the automatic hold is not installed';
  END IF;
END$$;
