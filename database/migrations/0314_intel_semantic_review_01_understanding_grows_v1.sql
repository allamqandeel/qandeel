-- 0314 - ISR-01 ARC 2, Stage 7, the refinement (PO authorization of 2026-12-26, sections 3, 4 and 5; local): LET UNDERSTANDING GROW.
--
-- A. A part of the person's life that is over stays known. Until now a closed context was given to nobody again, and one that ended because it
--    turned out to be another looked the same. Now the two are told apart: JOINED is gone into another; CLOSED is over, and is found by the search
--    that finds everything else, marked as over. Reflect is shown one only when the conversation comes back to it. Only Luna opens it again.
-- B. An understanding may record the earlier one it grew from. Nothing about the earlier one changes by that: not its words, not its standing. Luna
--    says how it stands, by the moves she has. What takes the earlier one from use because something was deleted, forgotten or withheld takes the
--    later one from use too, through any number of steps; the row stays, and she may form it anew from what remains.
-- C. How an understanding stands, in Luna's own judgement, is given with it.
--
-- No score, no class, no rule about what matters; no text is looked at; no new request to a model. One small record of identifiers, as 0290 keeps for
-- facts. The words a model reads are the API's, and were approved by the Product Owner on 2026-12-26 and are in use. Additive. Local only.

CREATE FUNCTION pg_temp.isr01_0314_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(v_edit ->> 'from', E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0314: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, replace(v_edit ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_definition;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- A. A PART OF THEIR LIFE THAT IS OVER
-- ---------------------------------------------------------------------------------------------------------------------

ALTER TABLE cognition_private.living_contexts DROP CONSTRAINT living_contexts_state_check;
ALTER TABLE cognition_private.living_contexts ADD CONSTRAINT living_contexts_state_check CHECK (state IN ('OPEN', 'CLOSED', 'JOINED'));
-- Joining takes everything a context holds with it, and nothing else does.
UPDATE cognition_private.living_contexts c SET state = 'JOINED' WHERE c.state = 'CLOSED' AND NOT EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = c.id);

SELECT pg_temp.isr01_0314_edit('cognition_private.apply_living_contexts_v1(uuid, jsonb, uuid[])'::regprocedure, jsonb_build_array(
  -- (one she makes for what is already over is over)
  jsonb_build_object('from', $e$(id, user_id, name, description) VALUES (v_id, p_user_id, e ->> 'name', e ->> 'description');$e$, 'to',
    $e$(id, user_id, name, description, state) VALUES (v_id, p_user_id, e ->> 'name', e ->> 'description', CASE WHEN (e ->> 'closed')::boolean THEN 'CLOSED' ELSE 'OPEN' END);$e$),
  -- (one that is over can be written on, and stays over or is open again as she says)
  jsonb_build_object('from', $e$WHERE c.id = v_id AND c.user_id = p_user_id AND c.state = 'OPEN' FOR UPDATE;$e$, 'to', $e$WHERE c.id = v_id AND c.user_id = p_user_id AND c.state <> 'JOINED' FOR UPDATE;$e$),
  jsonb_build_object('from', $e$WHERE c.id = v_from AND c.user_id = p_user_id AND c.state = 'OPEN');$e$, 'to', $e$WHERE c.id = v_from AND c.user_id = p_user_id AND c.state <> 'JOINED');$e$),
  jsonb_build_object('from', $e$SET state = 'CLOSED', version = c.version + 1 WHERE c.id = v_from;$e$, 'to', $e$SET state = 'JOINED', version = c.version + 1 WHERE c.id = v_from;$e$)));
SELECT pg_temp.isr01_0314_edit('cognition_private.context_words_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$x.user_id = p_user_id AND x.state = 'OPEN' AND x.description IS NOT NULL$e$, 'to', $e$x.user_id = p_user_id AND x.state <> 'JOINED' AND x.description IS NOT NULL$e$)));
SELECT pg_temp.isr01_0314_edit('cognition_private.reflection_seen_units_v1(uuid, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$c.state = 'OPEN' AND c.description IS NOT NULL$e$, 'to', $e$c.state <> 'JOINED' AND c.description IS NOT NULL$e$)));
SELECT pg_temp.isr01_0314_edit('cognition_private.forget_items_v1(cognition_private.forget_scopes, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$c.state = 'OPEN' AND btrim(c.name) <> ''$e$, 'to', $e$c.state <> 'JOINED' AND btrim(c.name) <> ''$e$)));

-- The one read of the contexts says which are over (a new column: the function is made again, with its text).
DO $$
DECLARE
  v_text text := replace(pg_get_functiondef('cognition_private.living_contexts_v1(uuid)'::regprocedure), E'\r', '');
  v_edit text[];
BEGIN
  FOREACH v_edit SLICE 1 IN ARRAY ARRAY[
    ['earlier text, changed_at timestamp with time zone)', 'earlier text, changed_at timestamp with time zone, is_over boolean)'],
    [$e$WHERE k.user_id = p_user_id AND c.state = 'OPEN' AND k.kind <> 'UNIT'$e$, $e$WHERE k.user_id = p_user_id AND c.state <> 'JOINED' AND k.kind <> 'UNIT'$e$],
    [$e$CASE WHEN w.standing = 'CHANGED' THEN w.changed_at END$e$, $e$CASE WHEN w.standing = 'CHANGED' THEN w.changed_at END, c.state = 'CLOSED'$e$],
    [$e$WHERE c.user_id = p_user_id AND c.state = 'OPEN'$e$, $e$WHERE c.user_id = p_user_id AND c.state <> 'JOINED'$e$]] LOOP
    IF (length(v_text) - length(replace(v_text, v_edit[1], ''))) / length(v_edit[1]) <> 1 THEN RAISE EXCEPTION '0314: living_contexts_v1 is not the text this migration edits: %', v_edit[1]; END IF;
    v_text := replace(v_text, v_edit[1], v_edit[2]);
  END LOOP;
  DROP FUNCTION cognition_private.living_contexts_v1(uuid);
  EXECUTE v_text;
END$$;

-- Reply: found by the one search, and marked. A life is one: nearly every message finds some fact of nearly every part of it. What is over is given when what is
-- NEAREST to the message, in the order the search already has (0296), is a part of it, or when it is what the conversation is filed under.
SELECT pg_temp.isr01_0314_edit('public.server_living_reply_knowledge_v1(uuid, uuid, uuid, boolean, text[], real[], text, integer, integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'updatedAt', c.updated_at, 'wanted',$e$, 'to', $e$'updatedAt', c.updated_at, 'over', c.is_over, 'wanted',$e$),
  jsonb_build_object('from', $e$(SELECT min(f.o) FROM found f WHERE f.id = ANY (l.memory_ids) OR f.id = ANY (l.reading_ids)) AS found_at,$e$, 'to',
    $e$(SELECT min(f.o) FROM found f WHERE (f.id = ANY (l.memory_ids) OR f.id = ANY (l.reading_ids))
                AND (NOT l.is_over OR coalesce(v_read #>> '{nearest,0}', v_read #>> '{found,0}')::uuid = ANY (l.memory_ids))) AS found_at,$e$)));
-- Reflect: when the conversation came back to it - filed under its topic, or a reply of it was given that part of their life.
SELECT pg_temp.isr01_0314_edit('public.server_reflection_material_v1(uuid, integer, text[], integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$WHERE c.thread_ids && v_threads OR c.memory_ids && v_given);$e$, 'to', $e$WHERE c.thread_ids && v_threads OR (NOT c.is_over AND c.memory_ids && v_given)
      OR (c.is_over AND EXISTS (SELECT 1 FROM cognition_private.turn_supplies s WHERE s.user_id = v_row.user_id AND s.turn_id = ANY (v_row.turn_ids) AND c.id = ANY (s.context_ids))));$e$),
  jsonb_build_object('from', $e$jsonb_build_object('id', c.id, 'name', c.name, 'description', CASE$e$, 'to', $e$jsonb_build_object('id', c.id, 'name', c.name, 'over', c.is_over, 'description', CASE$e$),
  jsonb_build_object('from', $e$FROM cognition_private.living_contexts_v1(v_row.user_id) y) x) c)$e$, 'to',
    $e$FROM cognition_private.living_contexts_v1(v_row.user_id) y WHERE NOT y.is_over OR y.id = ANY (v_contexts)) x) c) /* ISR-01 (0314) */$e$),
  jsonb_build_object('from', $e$'evidence', to_jsonb(h.supporting_evidence_ids || h.contradicting_evidence_ids))$e$, 'to',
    $e$'evidence', to_jsonb(h.supporting_evidence_ids || h.contradicting_evidence_ids),
                    'grewFrom', ARRAY(SELECT g.source_reading_id FROM cognition_private.reading_sources g WHERE g.reading_id = h.id AND g.user_id = v_row.user_id ORDER BY 1))$e$)));
-- A message ANDEEL begins with: what is over only when what she means to come back about names it.
SELECT pg_temp.isr01_0314_edit('public.server_initiative_material_v1(uuid, integer, text[], integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$WHERE c.description IS NOT NULL AND (c.id = ANY (v_row.context_ids)$e$, 'to', $e$WHERE c.description IS NOT NULL AND (NOT c.is_over OR c.id = ANY (v_row.context_ids)) AND (c.id = ANY (v_row.context_ids)$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- B. AN UNDERSTANDING THAT GREW FROM ANOTHER
-- ---------------------------------------------------------------------------------------------------------------------

-- (identifiers only, as cognition_private.memory_evidence_sources. The earlier one is no foreign key: that it is gone must stay known.)
CREATE TABLE cognition_private.reading_sources (
  reading_id uuid NOT NULL,
  user_id uuid NOT NULL,
  source_reading_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT cognition_reading_sources_pkey PRIMARY KEY (reading_id, source_reading_id),
  CONSTRAINT cognition_reading_sources_reading_fk FOREIGN KEY (reading_id) REFERENCES public.hypotheses (id) ON DELETE CASCADE,
  CONSTRAINT cognition_reading_sources_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT cognition_reading_sources_other_check CHECK (source_reading_id <> reading_id)
);
CREATE INDEX cognition_reading_sources_user_idx ON cognition_private.reading_sources (user_id, source_reading_id);
ALTER TABLE cognition_private.reading_sources OWNER TO postgres;
ALTER TABLE cognition_private.reading_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.reading_sources FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.reading_sources', 'ACCOUNT_CASCADE');

SELECT pg_temp.isr01_0314_edit('cognition_private.knowledge_formation_shape_valid_v2(jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$(SELECT count(*) FROM jsonb_object_keys(r.v)) <> 6$e$, 'to', $e$(SELECT count(*) FROM jsonb_object_keys(r.v)) <> 6 + (r.v ? 'grewFrom')::integer
                    OR (r.v ? 'grewFrom' AND CASE WHEN jsonb_typeof(r.v -> 'grewFrom') = 'array' THEN
                              EXISTS (SELECT 1 FROM jsonb_array_elements(r.v -> 'grewFrom') e(v) WHERE jsonb_typeof(e.v) <> 'string' OR (e.v #>> '{}') !~ v_uuid) ELSE true END)$e$)));
-- What she names is recorded with the understanding, or the understanding is not formed: one that came from something that may not be used is not kept
-- as if it had not. The earlier one is read, never written.
SELECT pg_temp.isr01_0314_edit('cognition_private.apply_knowledge_formation_v1(uuid, uuid, jsonb, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$p_user_id, v_id, v_version, 'ACTIVE', 'SYSTEM_GENERATION_ACTIVATION');
      IF v_touched <> 1 THEN RAISE EXCEPTION 'FORMATION_READING_SKIPPED' USING ERRCODE = '22023'; END IF;$e$, 'to', $e$p_user_id, v_id, v_version, 'ACTIVE', 'SYSTEM_GENERATION_ACTIVATION');
      IF v_touched <> 1 THEN RAISE EXCEPTION 'FORMATION_READING_SKIPPED' USING ERRCODE = '22023'; END IF;
      -- ISR-01 (0314): the earlier understanding it grew from.
      IF EXISTS (SELECT 1 FROM jsonb_array_elements_text(coalesce(v_item -> 'grewFrom', '[]')) g(id) LEFT JOIN public.hypotheses h ON h.id = g.id::uuid AND h.user_id = p_user_id AND h.origin = 'SYSTEM_GENERATED' AND h.id <> v_id
                  WHERE h.id IS NULL OR cognition_private.reading_barred_v1(p_user_id, h.id) OR cognition_private.reading_withheld_v1(p_user_id, h.id)) THEN
        RAISE EXCEPTION 'FORMATION_READING_SKIPPED' USING ERRCODE = '22023';
      END IF;
      INSERT INTO cognition_private.reading_sources (reading_id, user_id, source_reading_id)
        SELECT DISTINCT v_id, p_user_id, g.id::uuid FROM jsonb_array_elements_text(coalesce(v_item -> 'grewFrom', '[]')) g(id);$e$)));

-- THE ONE QUESTION EVERY READER ASKS (0301, 0307, 0310, 0313), now through the earlier ones as well, and in its two halves: LOST for good to a deletion or a
-- forgetting, or HELD while a forgetting is still being looked for. The search for what to forget reads what is held, and never what is lost: until
-- now it, and what an intention or a name rests on while a search runs, could not tell the two apart. It is answered for all of the person's
-- understandings at once, and a reader asks it once.
CREATE FUNCTION cognition_private.reading_rests_v1(p_user_id uuid) RETURNS TABLE (reading_id uuid, memory_id uuid) LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT DISTINCT l.id, public.personal_evidence_memory_id_v1(l.link) FROM (
    SELECT h.id, pg_catalog.unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) AS link FROM public.hypotheses h WHERE h.user_id = p_user_id
    UNION ALL
    SELECT r.hypothesis_id, pg_catalog.unnest(r.detached_supporting_evidence_ids || r.detached_contradicting_evidence_ids)
      FROM public.hypothesis_evidence_withdrawal_reevaluations r WHERE r.user_id = p_user_id) l
$$;
-- What grew from these, through any number of steps.
CREATE FUNCTION cognition_private.readings_grown_from_v1(p_user_id uuid, p_reading_ids uuid[]) RETURNS uuid[] LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH RECURSIVE down(id) AS (
    SELECT g.reading_id FROM cognition_private.reading_sources g WHERE g.user_id = p_user_id AND g.source_reading_id = ANY (p_reading_ids)
    UNION SELECT g.reading_id FROM down JOIN cognition_private.reading_sources g ON g.source_reading_id = down.id AND g.user_id = p_user_id)
  SELECT ARRAY(SELECT down.id FROM down)
$$;
CREATE FUNCTION cognition_private.lost_readings_v1(p_user_id uuid) RETURNS uuid[] LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_gone uuid[] := cognition_private.memories_of_found_words_v1(p_user_id) || cognition_private.memory_deletion_closure_v1(p_user_id, ARRAY(
                     SELECT s.subject_id FROM cognition_private.suppression_marks s WHERE s.user_id = p_user_id AND s.subject_kind = 'MEMORY'))
    || ARRAY(SELECT s.id FROM cognition_private.erasure_run_subjects s JOIN cognition_private.erasure_runs r ON r.id = s.run_id
              WHERE s.user_id = p_user_id AND s.kind = 'MEMORY' AND r.origin = 'OWNER_DELETION' AND r.subject_kind IN ('MEMORY', 'SESSION'));
  v_lost uuid[] := ARRAY(SELECT DISTINCT x.reading_id FROM cognition_private.reading_rests_v1(p_user_id) x LEFT JOIN public.memories m ON m.id = x.memory_id AND m.user_id = p_user_id
                          WHERE m.status = 'DELETED' OR x.memory_id = ANY (v_gone));
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cognition_private.reading_sources g WHERE g.user_id = p_user_id) THEN RETURN v_lost; END IF;
  -- and what grew from one of these, from one that is gone, or from one that may not be used itself
  RETURN v_lost || cognition_private.readings_grown_from_v1(p_user_id, v_lost
    || ARRAY(SELECT b.id FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = 'READING')
    || ARRAY(SELECT g.source_reading_id FROM cognition_private.reading_sources g WHERE g.user_id = p_user_id
              AND NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = g.source_reading_id AND h.user_id = p_user_id)));
END$$;
CREATE FUNCTION cognition_private.withheld_readings_v1(p_user_id uuid) RETURNS uuid[] LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_held uuid[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cognition_private.unfinished_forgettings_v1(p_user_id)) THEN RETURN cognition_private.lost_readings_v1(p_user_id); END IF;
  v_held := ARRAY(SELECT h.id FROM public.hypotheses h WHERE h.user_id = p_user_id AND cognition_private.forget_held_v1(p_user_id, 'READING', h.id, h.created_at)
                  UNION SELECT x.reading_id FROM cognition_private.reading_rests_v1(p_user_id) x WHERE x.memory_id = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[]));
  RETURN cognition_private.lost_readings_v1(p_user_id) || v_held || cognition_private.readings_grown_from_v1(p_user_id, v_held);
END$$;
CREATE OR REPLACE FUNCTION cognition_private.reading_withheld_v1(p_user_id uuid, p_reading_id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_reading_id = ANY (cognition_private.withheld_readings_v1(p_user_id))
$$;
DO $$
DECLARE r regprocedure;
BEGIN
  FOREACH r IN ARRAY ARRAY['cognition_private.reading_rests_v1(uuid)'::regprocedure, 'cognition_private.readings_grown_from_v1(uuid, uuid[])', 'cognition_private.lost_readings_v1(uuid)',
                           'cognition_private.withheld_readings_v1(uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', r);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', r);
  END LOOP;
  -- Every reader that asks for more than one asks once.
  FOREACH r IN ARRAY ARRAY['cognition_private.unbarred_knowledge_items_v1(uuid)'::regprocedure, 'cognition_private.personal_picture_valid_v1(uuid)', 'cognition_private.opening_note_v1(uuid)',
      'cognition_private.context_words_v1(uuid)', 'cognition_private.living_contexts_v1(uuid)', 'cognition_private.reply_reading_ids_v1(uuid, uuid[])', 'public.server_cognition_read_filter_v1(uuid, text, uuid[])',
      'public.server_reflection_material_v1(uuid, integer, text[], integer)', 'public.server_initiative_material_v1(uuid, integer, text[], integer)', 'public.server_claim_formation_episode_v3(integer, integer, integer, integer)',
      'public.server_read_sensitive_inference_review_v1(uuid, text, uuid, integer)'] LOOP
    IF (SELECT count(*) FROM regexp_matches(replace(pg_get_functiondef(r), E'\r', ''), 'cognition_private\.reading_withheld_v1\((?:p_user_id|v_row\.user_id), [a-z_0-9.]+\)', 'g')) <> 1 THEN
      RAISE EXCEPTION '0314: % does not ask the question once', r;
    END IF;
    EXECUTE regexp_replace(replace(pg_get_functiondef(r), E'\r', ''), 'cognition_private\.reading_withheld_v1\((p_user_id|v_row\.user_id), ([a-z_0-9.]+)\)',
                           '(\2 = ANY ((SELECT cognition_private.withheld_readings_v1(\1))::uuid[]))');
  END LOOP;
END$$;
SELECT pg_temp.isr01_0314_edit('cognition_private.initiative_sources_stand_v1(uuid, uuid[], uuid[], uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$(cognition_private.reading_withheld_v1(p_user_id, i.id)
                             AND NOT EXISTS (SELECT 1 FROM cognition_private.unfinished_forgettings_v1(p_user_id)))$e$, 'to', $e$i.id = ANY ((SELECT cognition_private.lost_readings_v1(p_user_id))::uuid[]) /* ISR-01 (0314) */$e$)));
SELECT pg_temp.isr01_0314_edit('cognition_private.forget_items_v1(cognition_private.forget_scopes, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$
       AND NOT EXISTS (SELECT 1 FROM unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) l(link) JOIN gone ON gone.id = public.personal_evidence_memory_id_v1(l.link))$e$, 'to', $e$
       AND NOT h.id = ANY ((SELECT cognition_private.lost_readings_v1(p_scope.user_id))::uuid[]) /* ISR-01 (0314) */$e$),
  jsonb_build_object('from', $e$AND i.about IS NOT NULL AND i.formed_at <= p.until$e$, 'to', $e$AND i.about IS NOT NULL AND i.formed_at <= p.until
       AND cognition_private.initiative_sources_stand_v1(p_scope.user_id, i.memory_ids, i.reading_ids, i.unit_ids) /* ISR-01 (0314) */$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- C. HOW AN UNDERSTANDING STANDS
-- ---------------------------------------------------------------------------------------------------------------------

SELECT pg_temp.isr01_0314_edit('public.server_personal_reply_knowledge_v1(uuid, boolean, text[], real[], text, integer, uuid[], uuid[], text[], text[], text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'statement', h.statement, 'formedAt', h.created_at,$e$, 'to', $e$'statement', h.statement, 'standing', h.status, 'formedAt', h.created_at,$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- D. THE SAME ANSWER, SOONER
-- ---------------------------------------------------------------------------------------------------------------------
-- Found while measuring with 15,000 facts (it is older than this migration): after a forgetting, every understanding asked again which of all the
-- facts are a copy of the forgotten words. Only a fact that came, itself or through what it took the place of, from a message that holds such words can
-- be one; those are found by their source first, and the question itself is as it was.
SELECT pg_temp.isr01_0314_edit('cognition_private.memories_of_found_words_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  v_turns uuid[];
BEGIN$e$, 'to', $e$  v_turns uuid[];
  v_near uuid[];  -- ISR-01 (0314)
BEGIN$e$),
  jsonb_build_object('from', $e$  RETURN ARRAY(
    WITH RECURSIVE held(id) AS ($e$, 'to', $e$  v_near := ARRAY(
    WITH RECURSIVE place AS MATERIALIZED (
      SELECT DISTINCT w.turn_id AS id FROM cognition_private.withheld_words w JOIN cognition_private.forget_scopes f ON f.id = w.scope_id WHERE w.user_id = p_user_id AND f.state = 'CONFIRMED' AND w.span_start IS NOT NULL),
    near(id) AS (
      SELECT x.id FROM (
        SELECT a.memory_id AS id FROM place JOIN public.post_response_intelligence_executions e ON e.source_turn_id = place.id JOIN public.memory_subject_attributions a ON a.execution_id = e.id AND a.user_id = p_user_id
        UNION SELECT s.memory_id FROM place JOIN cognition_private.memory_evidence_sources s ON s.source_turn_id = place.id AND s.user_id = p_user_id
        UNION SELECT k.result_memory_id FROM place JOIN public.memory_control_commands k ON k.source_turn_id = place.id AND k.user_id = p_user_id WHERE k.result_memory_id IS NOT NULL) x
      UNION SELECT m.id FROM near JOIN public.memories m ON m.supersedes_memory_id = near.id AND m.user_id = p_user_id)
    SELECT near.id FROM near);
  RETURN ARRAY(
    WITH RECURSIVE held(id) AS ($e$),
  jsonb_build_object('from', $e$     WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND EXISTS ($e$, 'to', $e$     WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND m.id = ANY (v_near) AND EXISTS ($e$)));

ALTER FUNCTION cognition_private.living_contexts_v1(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION cognition_private.living_contexts_v1(uuid) FROM PUBLIC, anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
