-- =====================================================================================================================
-- 0260 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 G2 Closure, package d2: a PROVIDER REFUSAL FOR MISSING CONSENT is its own
--        outcome and never counts toward the AUTOMATIC HELD. Provisional number (the integrator may renumber it).
--
-- Authority: the Product Owner's "ARC 1 — Final PO Decisions & G2 Closure Directions" (2026-12-15) §3, binding over every
-- earlier decision:
--   "Coverage is checked before data is sent, never after a result arrives. Each service's consent is independent. A
--    provider refusal for missing consent is classified separately from technical failures, so it never leads to an
--    automatic HELD."
-- and DEC-03 / DEC-10 (the automatic HELD after repeated failure, 0241; RETRIEVAL counted since 0259, DEC-16), DEC-18 / B-3
-- (0257: the consent in force names the providers; the API refuses any other BEFORE sending).
--
-- WHAT A REFUSAL IS. 0257's binding (model-router/cognitive-provider-binding.ts) refuses a provider the person's consent in
-- force does not name before any request: nothing is sent, nothing is paid, and asking again cannot succeed until the
-- consent or the provider changes. That is not a fault of the responsibility's writer. Yet DEC-03's rule (0241,
-- cognition_private.hold_on_repeated_failure_v1) counts every FAILED_OWED alike, so three refusals in an hour - for example
-- after an operator selects a provider the current consent version does not name - would put the responsibility in HELD and
-- stop the person's writer as though it were faulty.
--
-- THE RULE. A refusal is recorded as owed work (outcome FAILED_OWED: §9.4, owed work is never dropped; it is re-done once a
-- covered provider serves it, through the same fences) with the reserved reason code PROVIDER_NOT_COVERED, which ONLY the
-- API's cognition gate writes, and only when the cause is the binding's own refusal (cognition-gate.service.ts
-- recordFailure: a caller cannot label a technical failure so). One counted edit of 0241's hold rule: the count of failures
-- skips that reason code. Nothing else changes: the trigger still evaluates every FAILED_OWED (a refusal finds nothing to
-- count), technical failures (PROVIDER_TIMEOUT, PROVIDER_ERROR, RETRIEVAL_UNAVAILABLE, ...) count exactly as before, the
-- policy (three within one hour) and the window are unchanged, and the owed-work readers (0241 / 0252 / 0258) still offer a
-- refused item as owed.
--
-- Section 3 adds the not-covered reply's Memory filter (the read filter composed with 0237's analysis rule, service role only).
--
-- Nothing here reads or writes conversation content, installs a text, activates a mode or calls a provider.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRECONDITIONS: the hold rule as 0241 left it (no later migration edited it); 0257's binding answer exists
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  IF to_regprocedure('cognition_private.hold_on_repeated_failure_v1(uuid,text,boolean)') IS NULL
     OR to_regprocedure('public.server_record_cognitive_failure_v1(uuid,jsonb)') IS NULL
     OR to_regprocedure('public.server_cognitive_provider_covered_v1(uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'ISR-01 0260: a 0241 / 0257 piece this migration composes is missing';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.hold_on_repeated_failure_v1(uuid,text,boolean)'::regprocedure);
  IF strpos(v_src, 'PROVIDER_NOT_COVERED') > 0 THEN
    RAISE EXCEPTION 'ISR-01 0260: the hold rule already names PROVIDER_NOT_COVERED';
  END IF;
END$$;

CREATE FUNCTION pg_temp.isr01_0260_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0260: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE HOLD RULE COUNTS TECHNICAL FAILURES ONLY (decisions §3)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0260_edit('cognition_private.hold_on_repeated_failure_v1(uuid,text,boolean)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$     WHERE d.user_id = p_user_id AND d.responsibility = p_responsibility AND d.outcome = 'FAILED_OWED'
       AND d.mode = v_mode.mode$e$,
    'to', $e$     WHERE d.user_id = p_user_id AND d.responsibility = p_responsibility AND d.outcome = 'FAILED_OWED'
       -- ISR-01 (0260, G2 Closure §3): a provider refusal for missing consent is not a failure of the writer
       AND d.reason_code IS DISTINCT FROM 'PROVIDER_NOT_COVERED'
       AND d.mode = v_mode.mode$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE DEPLOY GUARD: the edit landed once; 0241's lines (and verify-0241's probes' anchors) stand; the trigger and the
--    recorder are unchanged
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.hold_on_repeated_failure_v1(uuid,text,boolean)'::regprocedure);
BEGIN
  IF (length(v_src) - length(replace(v_src, 'AND d.reason_code IS DISTINCT FROM ''PROVIDER_NOT_COVERED''', '')))
       / length('AND d.reason_code IS DISTINCT FROM ''PROVIDER_NOT_COVERED''') <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0260: the hold rule does not skip PROVIDER_NOT_COVERED exactly once';
  END IF;
  IF strpos(v_src, E'       AND d.recorded_at >= v_mode.changed_at\n') = 0
     OR strpos(v_src, E'       AND d.recorded_at >= clock_timestamp() - make_interval(secs => v_policy.window_seconds)\n') = 0
     OR strpos(v_src, 'LIMIT v_policy.failure_threshold') = 0
     OR strpos(v_src, 'PERFORM cognition_private.change_mode_v1(p_user_id, p_responsibility, ''HELD'', ''REPEATED_FAILURE'', ''AUTOMATIC_HOLD'');') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0260: the hold rule lost an earlier line';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgrelid = 'cognition_private.decision_records'::regclass
        AND t.tgfoid = 'cognition_private.decision_hold_on_failure_v1()'::regprocedure
        AND pg_get_triggerdef(t.oid) LIKE '%''RETRIEVAL''%') <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0260: the automatic-hold trigger is not 0259''s';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_record_cognitive_failure_v1(uuid,jsonb)'::regprocedure)
       NOT LIKE '%''RETRIEVAL'')   -- ISR-01 (0259, DEC-16)%' THEN
    RAISE EXCEPTION 'ISR-01 0260: the failure recorder lost 0259''s edit';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0260: an application role executes a cognition_private internal';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE REPLY'S ANALYSED KNOWLEDGE FOLLOWS ITS PROVIDER'S COVERAGE (decisions §3; the coordinator's direction to d2)
--
-- The reply prompt carries the person's ANALYSED knowledge (Readings, Memories formed by analysis, retrieval results). It
-- may reach the reply provider only when the cognitive-analysis consent in force names that provider (0257's
-- server_cognitive_provider_covered_v1, asked by the API's one gate at the foreground gatherer before the reply request is
-- built). When it does not, the reply goes on (each consent is independent) and supplies only Memories that are NOT
-- analysis-produced. That distinction exists in ONE place, 0237's cognition_private.analysis_memory_chain_v1 (a chain is
-- analysis-produced when one of its versions came from analysis - a background command, a model capture, a SYSTEM_DERIVED
-- or MACHINE_ASR source - and none is the result of the person's explicit "remember" / "correct" command, contract §4.3);
-- it is not reachable by the API and is not re-implemented there (one engine). This server read composes it with the read
-- filter, unchanged: of the given Memories, those that may be supplied now (0235 / 0236 / 0259: consent and marks, exactly
-- as server_cognition_read_filter_v1 answers - explicit Memories stay governed as today) AND are not analysis-produced.
-- It is used ONLY on the not-covered path, in place of the read filter (no added read). Service role only.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_cognition_read_filter_not_analysis_v1(p_user_id uuid, p_memory_ids uuid[])
RETURNS TABLE (subject_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.subject_id FROM public.server_cognition_read_filter_v1(p_user_id, 'MEMORY', p_memory_ids) r
   WHERE NOT cognition_private.analysis_memory_chain_v1(p_user_id, cognition_private.memory_chains_v1(p_user_id, ARRAY[r.subject_id]))
$$;

DO $$
DECLARE
  fn constant text := 'public.server_cognition_read_filter_not_analysis_v1(uuid,uuid[])';
BEGIN
  EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn); END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn); END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated') AND has_function_privilege(r.rolname, fn, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0260: the reply-knowledge filter is reachable by a person''s role';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = fn::regprocedure)
       NOT LIKE '%public.server_cognition_read_filter_v1(p_user_id, ''MEMORY'', p_memory_ids)%cognition_private.analysis_memory_chain_v1(%' THEN
    RAISE EXCEPTION 'ISR-01 0260: the reply-knowledge filter does not compose the read filter and 0237''s analysis rule';
  END IF;
END$$;
