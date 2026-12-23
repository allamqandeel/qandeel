-- 0294 - ISR-01 ARC 2 / Stage 5 (QAN-BL-INTEL-43, Knowledge Write Efficiency; Product Owner authorization 2026-12-23): the
--        cost of the knowledge write fence. NO RULE CHANGES: both functions return exactly the rows they returned.
--
-- WHY. Every fenced row asks whether a Reading is barred. The answer needs the person's whole barred set, and the derived
-- Readings (0249, 0262, 0263) computed that set more than once for one question:
--   * once for the Memories and once more for the topics (barred_subjects_v1, twice);
--   * and AGAIN for every Memory and topic a candidate Reading rests on (subject_barred_v1), which the planner may also run
--     for every Memory of the person.
-- 0290 made that relation dearer (two more branches, one of them a function planned anew on every call), so every repetition
-- costs more: for a person with Memories held for review, many times more.
--
-- WHAT THIS DOES
--   1. cognition_private.memories_pending_review_v1 (0290): the same query. Nothing recorded to review answers at once; the
--      Memories resting on a deleted one are read once, not once per row; and its plan is kept.
--   2. cognition_private.readings_resting_on_barred_memories_v1: the barred set is read ONCE, and the two tests per item
--      look in it. subject_barred_v1(person, kind, id) is defined as "id is in barred_subjects_v1(person) of that kind"
--      (0259, the one definition), and both functions are STABLE: the same statement snapshot, so the same answer.
--
-- WHAT THIS DOES NOT DO. Nothing is remembered between rows, statements or transactions: every fenced row still takes the
-- person's lock and reads consent, epochs and the bar as they are then. The fence, the bar's definition, its readers, the
-- closures and the erasure are not touched.

-- 1. What is held for review (0290, 4B).
CREATE OR REPLACE FUNCTION cognition_private.memories_pending_review_v1(p_user_id uuid) RETURNS SETOF uuid
LANGUAGE plpgsql STABLE SET search_path = '' SET plan_cache_mode = 'auto' AS $$
DECLARE
  v_resting uuid[];
BEGIN
  -- ISR-01 (0294): the set 0290 defines, in one reading.
  IF NOT EXISTS (SELECT 1 FROM cognition_private.memory_evidence_sources s
                  WHERE s.user_id = p_user_id AND s.source_memory_id IS NOT NULL AND s.reviewed_at IS NULL) THEN RETURN; END IF;
  v_resting := cognition_private.memories_resting_on_barred_v1(p_user_id);
  RETURN QUERY
  SELECT DISTINCT s.memory_id
    FROM cognition_private.memory_evidence_sources s
    JOIN public.memories d ON d.id = s.memory_id AND d.user_id = s.user_id AND d.status = 'ACTIVE'
   WHERE s.user_id = p_user_id AND s.source_memory_id IS NOT NULL AND s.reviewed_at IS NULL
     AND NOT cognition_private.memory_is_current_v1(p_user_id, s.source_memory_id)
     AND NOT cognition_private.memory_source_independent_v1(p_user_id, s.memory_id)
     AND NOT EXISTS (SELECT 1 FROM cognition_private.suppression_marks k
                      WHERE k.user_id = p_user_id AND k.subject_kind = 'MEMORY' AND k.subject_id = s.memory_id)
     AND NOT EXISTS (SELECT 1 FROM cognition_private.owner_deletion_closure_v1(p_user_id) c WHERE c.kind = 'MEMORY' AND c.id = s.memory_id)
     AND NOT (s.memory_id = ANY (v_resting));
END$$;

-- 2. The derived Readings: counted edits of the live text, so everything else is byte for byte what it was.
CREATE FUNCTION pg_temp.isr01_0294_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0294: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count', v_edit ->> 'from';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;
SELECT pg_temp.isr01_0294_edit('cognition_private.readings_resting_on_barred_memories_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  v_held uuid[] := ARRAY(SELECT b.id FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = 'MEMORY');$e$,
    'to', $e$  v_held uuid[];   -- ISR-01 (0294): read below, once with the topics$e$),
  jsonb_build_object('count', 1, 'from', $e$  v_topics uuid[] := ARRAY(SELECT b.id FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = 'THREAD');
BEGIN
$e$, 'to', $e$  v_topics uuid[];
BEGIN
  SELECT coalesce(array_agg(b.id) FILTER (WHERE b.kind = 'MEMORY'), '{}'::uuid[]), coalesce(array_agg(b.id) FILTER (WHERE b.kind = 'THREAD'), '{}'::uuid[])
    INTO v_held, v_topics FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind IN ('MEMORY', 'THREAD');
$e$),
  jsonb_build_object('count', 1, 'from', $e$NOT cognition_private.subject_barred_v1(p_user_id, 'MEMORY', m.id)$e$, 'to', $e$NOT (m.id = ANY (v_held))$e$),
  jsonb_build_object('count', 1, 'from', $e$NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', b.thread_id)$e$, 'to', $e$NOT (b.thread_id = ANY (v_topics))$e$)));

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.memories_pending_review_v1(uuid)', 'cognition_private.readings_resting_on_barred_memories_v1(uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = fn::regprocedure AND (p.prosecdef OR p.provolatile <> 's')) THEN
      RAISE EXCEPTION 'ISR01_0294_GUARD % must stay a STABLE internal', fn;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_function_privilege(r.rolname, fn, 'EXECUTE')) THEN
      RAISE EXCEPTION 'ISR01_0294_GUARD an application role executes %', fn;
    END IF;
  END LOOP;
END$$;
