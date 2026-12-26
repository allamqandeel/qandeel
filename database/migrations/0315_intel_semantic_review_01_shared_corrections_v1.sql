-- 0315 - ISR-01 ARC 2, Stage 7, the final focused package (PO authorization of 2026-12-27, sections 1 to 3; local). SHARED: the same file stands on corrected
-- Stage 6 and on Stage 7, and every function it edits has the same text on both where it is edited.
--
-- 1. How sure Luna is, is stored as she says it. "Less sure" of something well supported had no place to go but the lowest level: the edge
--    SUPPORTED -> ACTIVE did not exist. Reflect is given what each understanding rests on, for and against, as the facts themselves.
-- 2. A correction may say that a fact was filed under the wrong person. Only the SUBJECT of the fact (whom it is about) can change, only when she says so, and
--    only within the same person's own knowledge. Whose knowledge it is never changes.
-- 3. What the person tells about the people in their life may support an understanding of the person. Until now a fact was refused as support for the one
--    reason that somebody else is its subject (0152). What is deleted, withheld, corrected or of an unknown subject stands as before.
--
-- No score, no rule about what matters; no text is looked at; no new table; no new request to a model. Local only.

CREATE FUNCTION pg_temp.isr01_0315_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(v_edit ->> 'from', E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0315: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, replace(v_edit ->> 'to', E'\r', ''));
  END LOOP;
  -- (a function that is given one more argument is a new function: the one it takes the place of goes first)
  IF position('p_correct_subjects text[] DEFAULT' in v_definition) > 0 THEN EXECUTE format('DROP FUNCTION %s', p_function); END IF;
  EXECUTE v_definition;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. HOW SURE, AND ON WHAT
-- ---------------------------------------------------------------------------------------------------------------------

SELECT pg_temp.isr01_0315_edit('public.hypothesis_lifecycle_transition_allowed_v1(text, text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$WHEN 'SUPPORTED' THEN p_to_status IN ('MIXED','WEAK','REJECTED','RETIRED')$e$, 'to', $e$WHEN 'SUPPORTED' THEN p_to_status IN ('ACTIVE','MIXED','WEAK','REJECTED','RETIRED')$e$)));

-- The fact as it now reads: itself, or what a correction put in its place.
CREATE FUNCTION cognition_private.evidence_now_v1(p_user_id uuid, p_links text[]) RETURNS TABLE (o bigint, memory_id uuid, changed boolean) LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH RECURSIVE chain(o, id, status, steps) AS (
    SELECT l.o, m.id, m.status, 0 FROM pg_catalog.unnest(p_links) WITH ORDINALITY l(link, o)
      JOIN public.memories m ON m.id = public.personal_evidence_memory_id_v1(l.link) AND m.user_id = p_user_id
    UNION ALL
    SELECT chain.o, n.id, n.status, chain.steps + 1 FROM chain JOIN public.memories n ON n.supersedes_memory_id = chain.id AND n.user_id = p_user_id
     WHERE chain.status = 'SUPERSEDED' AND chain.steps < 64)
  SELECT DISTINCT ON (chain.o) chain.o, chain.id, chain.steps > 0 FROM chain WHERE chain.status = 'ACTIVE' ORDER BY chain.o, chain.steps DESC
$$;
ALTER FUNCTION cognition_private.evidence_now_v1(uuid, text[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION cognition_private.evidence_now_v1(uuid, text[]) FROM PUBLIC, anon, authenticated, service_role;

SELECT pg_temp.isr01_0315_edit('public.server_reflection_material_v1(uuid, integer, text[], integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  v_row cognition_private.reflections;$e$, 'to', $e$  v_row cognition_private.reflections;
  v_near uuid[]; -- ISR-01 (0315)$e$),
  -- What the understandings she is shown rest on is shown with them, as facts like any other: within a quarter of the room, only what may be given.
  -- (the question which understandings may be used is the one the function already asks: its own words, copied)
  jsonb_build_object('from', $e$  -- Memories no reflection labelled yet$e$, 'to', replace($e$  v_near := v_known;
  v_used := 0;
  FOR v_item IN
    SELECT m.id, cognition_private.estimated_item_tokens_v1(m.content) AS cost, min(s.o * 1000 + e.o) AS place
      FROM (SELECT h1.*, sum(cognition_private.estimated_item_tokens_v1(h1.statement)) OVER (ORDER BY h1.o) AS running FROM (
              SELECT h0.*, row_number() OVER (ORDER BY (EXISTS (SELECT 1 FROM unnest(h0.supporting_evidence_ids || h0.contradicting_evidence_ids) x(e)
                                                                 WHERE replace(x.e, 'memory:', '') = ANY (v_near::text[]))) DESC, h0.updated_at DESC, h0.id) AS o
                FROM public.hypotheses h0
               WHERE h0.user_id = v_row.user_id AND h0.origin = 'SYSTEM_GENERATED' AND h0.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK')
                 AND NOT cognition_private.reading_barred_v1(v_row.user_id, h0.id) AND {MAY BE USED}) h1) s
      CROSS JOIN LATERAL cognition_private.evidence_now_v1(v_row.user_id, s.supporting_evidence_ids || s.contradicting_evidence_ids) e
      JOIN public.memories m ON m.id = e.memory_id
     WHERE s.running <= p_token_budget / 2 AND m.id = ANY (v_servable) AND NOT m.id = ANY (v_near)
       AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT')
     GROUP BY m.id, m.content ORDER BY place
  LOOP
    EXIT WHEN v_used + 40 > p_token_budget / 4;
    CONTINUE WHEN v_used + v_item.cost > p_token_budget / 4;
    v_known := v_known || v_item.id;
    v_used := v_used + v_item.cost;
  END LOOP;
  -- Memories no reflection labelled yet$e$, '{MAY BE USED}',
    (regexp_match(pg_get_functiondef('public.server_reflection_material_v1(uuid, integer, text[], integer)'::regprocedure), 'reading_barred_v1\(v_row\.user_id, h0\.id\) AND (NOT [^\n\r]*?)\) h1\) h'))[1])),
  jsonb_build_object('from', $e$'evidence', to_jsonb(h.supporting_evidence_ids || h.contradicting_evidence_ids)$e$, 'to', $e$'evidence', to_jsonb(h.supporting_evidence_ids || h.contradicting_evidence_ids),
                    'for', ARRAY(SELECT e.memory_id FROM cognition_private.evidence_now_v1(v_row.user_id, h.supporting_evidence_ids) e ORDER BY e.o),
                    'against', ARRAY(SELECT e.memory_id FROM cognition_private.evidence_now_v1(v_row.user_id, h.contradicting_evidence_ids) e ORDER BY e.o),
                    'corrected', ARRAY(SELECT e.memory_id FROM cognition_private.evidence_now_v1(v_row.user_id, h.supporting_evidence_ids || h.contradicting_evidence_ids) e WHERE e.changed ORDER BY e.o)$e$),
  jsonb_build_object('from', $e$WHERE replace(e.e, 'memory:', '') = ANY (v_known::text[])$e$, 'to', $e$WHERE replace(e.e, 'memory:', '') = ANY (v_near::text[])$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. WHOM A FACT IS ABOUT
-- ---------------------------------------------------------------------------------------------------------------------

-- p_correct_subjects: for each correction whom the corrected fact is about, or NULL: as the fact it corrects.
SELECT pg_temp.isr01_0315_edit((SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace AND p.proname = 'learn_write_v1'), jsonb_build_array(
  jsonb_build_object('from', $e$p_confirmed_memory_ids uuid[])
 RETURNS jsonb$e$, 'to', $e$p_confirmed_memory_ids uuid[], p_correct_subjects text[] DEFAULT NULL::text[])
 RETURNS jsonb$e$),
  jsonb_build_object('from', $e$  SELECT * INTO execution_row FROM public.post_response_intelligence_executions
   WHERE id = p_execution_id;$e$, 'to', $e$  IF coalesce(cardinality(p_correct_subjects), 0) NOT IN (0, correct_count)
     OR EXISTS (SELECT 1 FROM unnest(p_correct_subjects) s(v) WHERE s.v IS NOT NULL AND s.v NOT IN ('SELF','OTHER')) THEN
    RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023';
  END IF;

  SELECT * INTO execution_row FROM public.post_response_intelligence_executions
   WHERE id = p_execution_id;$e$),
  -- (a fact whose subject was never established stays protected; ISR-01 0315)
  jsonb_build_object('from', $e$      CONTINUE WHEN target_subject IS NULL OR (target_subject = 'OTHER' AND p_correct_slots[i] IS NOT NULL);$e$, 'to',
    $e$      CONTINUE WHEN target_subject IS NULL;
      target_subject := coalesce(p_correct_subjects[i], target_subject);
      CONTINUE WHEN target_subject = 'OTHER' AND p_correct_slots[i] IS NOT NULL;$e$),
  jsonb_build_object('from', $e$      IF FOUND THEN
        INSERT INTO public.memory_person_labels (memory_id, user_id, person_name, person_relation, execution_id)
          VALUES (created.id, execution_row.user_id, label_row.person_name$e$, 'to', $e$      IF FOUND AND p_correct_subjects[i] IS NULL THEN
        INSERT INTO public.memory_person_labels (memory_id, user_id, person_name, person_relation, execution_id)
          VALUES (created.id, execution_row.user_id, label_row.person_name$e$)));

SELECT pg_temp.isr01_0315_edit((SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace AND p.proname = 'learn_core_v1'), jsonb_build_array(
  jsonb_build_object('from', $e$p_attempt integer)
 RETURNS jsonb$e$, 'to', $e$p_attempt integer, p_correct_subjects text[] DEFAULT NULL::text[])
 RETURNS jsonb$e$),
  jsonb_build_object('from', $e$  c_relations text[] := p_correct_person_relations;$e$, 'to', $e$  c_relations text[] := p_correct_person_relations;
  c_subjects text[] := p_correct_subjects;$e$),
  jsonb_build_object('from', $e$      correct_count := cardinality(keep);$e$, 'to', $e$      c_subjects := CASE WHEN coalesce(cardinality(p_correct_subjects), 0) = 0 THEN NULL ELSE ARRAY(SELECT p_correct_subjects[k] FROM unnest(keep) WITH ORDINALITY u(k, o) ORDER BY u.o) END;
      correct_count := cardinality(keep);$e$),
  jsonb_build_object('from', $e$c_ids, c_new, c_types, c_contents, c_importances, c_slots, c_temporals, p_confirmed_memory_ids);$e$, 'to', $e$c_ids, c_new, c_types, c_contents, c_importances, c_slots, c_temporals, p_confirmed_memory_ids, c_subjects);$e$)));
DO $$
DECLARE r regprocedure;
BEGIN
  FOR r IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace AND p.proname IN ('learn_write_v1', 'learn_core_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', r);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', r);
  END LOOP;
END$$;
SELECT pg_temp.isr01_0315_edit('cognition_private.learn_turn_v1(uuid, uuid, jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$cognition_private.command_texts_v1(c, 'p_confirmed_memory_ids')::uuid[], x.attempt_count);$e$, 'to',
    $e$cognition_private.command_texts_v1(c, 'p_confirmed_memory_ids')::uuid[], x.attempt_count, cognition_private.command_texts_v1(c, 'p_correct_subjects'));$e$),
  -- (where the subject is given, the person it was filed under is never carried over: whom it names is who is named)
  jsonb_build_object('from', $e$  PERFORM cognition_private.apply_capture_lineage_v1(x.id, v_lineage);$e$, 'to', $e$  DELETE FROM public.memory_person_labels l
   USING unnest(v_new, cognition_private.command_texts_v1(c, 'p_correct_subjects'), v_correct_names, v_correct_relations) g(new_id, subject, person_name, person_relation)
   WHERE l.memory_id = g.new_id AND l.user_id = p_user_id AND g.subject IS NOT NULL
     AND nullif(btrim(g.person_name), '') IS NULL AND nullif(btrim(g.person_relation), '') IS NULL; -- ISR-01 (0315)
  PERFORM cognition_private.apply_capture_lineage_v1(x.id, v_lineage);$e$)));
-- Several records of one mistake filed under the same wrong person become the one right fact together.
SELECT pg_temp.isr01_0315_edit('cognition_private.apply_capture_lineage_v1(uuid, jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$           AND public.memory_subject_v1(x.user_id, m.id) IS NOT DISTINCT FROM v_subject);$e$, 'to',
    $e$           AND (public.memory_subject_v1(x.user_id, m.id) IS NOT DISTINCT FROM v_subject
                OR public.memory_subject_v1(x.user_id, m.id) = (SELECT public.memory_subject_v1(x.user_id, b.target_memory_id) FROM public.background_memory_commands b WHERE b.id = v_command))); -- ISR-01 (0315)$e$)));

-- Stage 7 gives, beside a fact, the words it took the place of (0311). What was filed under somebody else was never this person's: it is not their "before".
DO $do$
BEGIN
  IF to_regprocedure('cognition_private.words_before_v1(uuid, uuid, text)') IS NULL THEN RETURN; END IF; -- (corrected Stage 6 gives no such words)
  PERFORM pg_temp.isr01_0315_edit('cognition_private.words_before_v1(uuid, uuid, text)'::regprocedure, jsonb_build_array(
    jsonb_build_object('from', $e$   WHERE m.id = p_memory_id AND m.user_id = p_user_id AND o.origin_turn_id$e$, 'to', $e$   WHERE m.id = p_memory_id AND m.user_id = p_user_id
     AND public.memory_subject_v1(p_user_id, m.id) IS NOT DISTINCT FROM public.memory_subject_v1(p_user_id, b.id) -- ISR-01 (0315)
     AND NOT EXISTS (SELECT 1 FROM public.memory_person_labels x JOIN public.memory_person_labels y ON y.memory_id = b.id AND y.user_id = p_user_id
                      WHERE x.memory_id = m.id AND x.user_id = p_user_id AND (x.person_name <> y.person_name OR x.person_relation <> y.person_relation))
     AND o.origin_turn_id$e$)));
END$do$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT THEY TELL OF THE PEOPLE IN THEIR LIFE MAY SUPPORT AN UNDERSTANDING OF THEM
-- ---------------------------------------------------------------------------------------------------------------------
-- No understanding could rest on such a fact before, so nothing that exists reads differently, now or at an earlier moment of a Replay.

SELECT pg_temp.isr01_0315_edit('cognition_private.formation_evidence_ids_v1(uuid, timestamp with time zone)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$attribution.subject='SELF') -- MEM-AR-01C CC-M1 (0152)$e$, 'to', $e$attribution.subject IN ('SELF','OTHER')) -- MEM-AR-01C CC-M1 (0152); ISR-01 (0315)$e$)));
SELECT pg_temp.isr01_0315_edit('public.personal_evidence_standing_v1(uuid, text, timestamp with time zone)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$
      WHEN m.status IN ('ACTIVE','EXPIRED') AND m.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR') AND m.type <> 'DERIVED_INSIGHT' AND a.subject = 'OTHER' THEN 'NOT_SELF'$e$, 'to', ''),
  jsonb_build_object('from', $e$a.subject = 'SELF' THEN 'CURRENT'$e$, 'to', $e$a.subject IN ('SELF','OTHER') THEN 'CURRENT' -- ISR-01 (0315)$e$)));
SELECT pg_temp.isr01_0315_edit('replay_private.reading_evidence_at_v1(uuid, uuid, integer, uuid, jsonb, jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$
        WHEN mt.value ->> 'statusAtTc' IN ('ACTIVE','EXPIRED') AND mt.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR')
             AND mt.value ->> 'type' <> 'DERIVED_INSIGHT' AND a.subject = 'OTHER' THEN 'NOT_SELF'$e$, 'to', ''),
  jsonb_build_object('from', $e$a.subject = 'SELF' THEN 'CURRENT'$e$, 'to', $e$a.subject IN ('SELF','OTHER') THEN 'CURRENT' /* ISR-01 (0315) */$e$)));

NOTIFY pgrst, 'reload schema';
