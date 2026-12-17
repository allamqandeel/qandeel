-- INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1, G2 device round (2026-12-17, Product Owner direction): the write fence's
-- refusal is a normal controlled outcome, never an HTTP 500.
--
-- 0236's write fence (cognition_private.knowledge_write_fence_v1, edited by 0252) refuses a late write after a pause, a
-- withdrawal or a deletion with the message COGNITION_KNOWLEDGE_DISCARDED. It raised SQLSTATE 55000, which PostgREST
-- answers with HTTP 500, so an expected refusal (the device round: a call's analysis that began before the person paused)
-- looked like a server failure on the Data API. The refusal now carries PostgREST's controlled code PT409: the Data API
-- answers HTTP 409 Conflict ("the person's state changed since the work began"), with the same message and DETAIL.
--
-- Nothing else about the fence changes: the same rows are refused, the refusal stays terminal (the API records the
-- discarded outcome and never retries), and the DETAIL (DISCARD_CONSENT_CHANGED, DISCARD_SUPPRESSED, ...) is unchanged.
-- The four functions that absorb the fence's refusal internally (they turn it into a recorded outcome) now catch PT409 as
-- well as 55000; their other 55000 refusals (COGNITION_ERASED_SUBJECT_CANNOT_RETURN, ...) are untouched, and so is every
-- other 55000 handler in the schema (none of them absorbs the fence's refusal; erase_run_v1 catches only its own
-- COGNITION_ERASURE_RESIDUE and re-raises the rest). Every edit is declared with its exact occurrence count.

CREATE FUNCTION pg_temp.isr01_0268_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0268: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 1. The fence raises the controlled code (both of its raises: the consent/epoch/marks refusal and 0252's stopped writer).
SELECT pg_temp.isr01_0268_edit('cognition_private.knowledge_write_fence_v1()', jsonb_build_array(
  jsonb_build_object('count', 2,
    'from', $e$RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = '55000'$e$,
    'to',   $e$RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409'$e$)));

-- 2. The functions that absorb the refusal into a recorded outcome catch the new code too.
SELECT pg_temp.isr01_0268_edit('public.server_record_evidence_item_v1(uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$WHEN object_not_in_prerequisite_state THEN$e$,
    'to',   $e$WHEN object_not_in_prerequisite_state OR SQLSTATE 'PT409' THEN$e$)));
SELECT pg_temp.isr01_0268_edit('public.server_record_understanding_revision_v1(uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$WHEN object_not_in_prerequisite_state THEN$e$,
    'to',   $e$WHEN object_not_in_prerequisite_state OR SQLSTATE 'PT409' THEN$e$)));
SELECT pg_temp.isr01_0268_edit('public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$WHEN object_not_in_prerequisite_state THEN$e$,
    'to',   $e$WHEN object_not_in_prerequisite_state OR SQLSTATE 'PT409' THEN$e$)));
SELECT pg_temp.isr01_0268_edit('cognition_private.erasure_reevaluate_kept_readings_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$EXCEPTION WHEN SQLSTATE '55000' THEN$e$,
    'to',   $e$EXCEPTION WHEN SQLSTATE '55000' OR SQLSTATE 'PT409' THEN$e$)));

-- 3. Postcondition: no function raises the fence's message with 55000 any more, and every absorber catches PT409.
DO $post$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO v_bad FROM pg_proc p
   WHERE p.prosrc ~ $r$RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = '55000'$r$;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION '0268: still raising the fence refusal with 55000: %', v_bad; END IF;
  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO v_bad FROM pg_proc p
   WHERE p.prosrc ~ $r$(=|<>) 'COGNITION_KNOWLEDGE_DISCARDED'$r$ AND p.prosrc !~ $r$SQLSTATE 'PT409'$r$;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION '0268: absorbs the fence refusal without catching PT409: %', v_bad; END IF;
END$post$;
