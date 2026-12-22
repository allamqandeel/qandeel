-- 0290 - ISR-01 ARC 2 / Stage 4 (Deep Personal Understanding): Knowledge Integrity - multi-source provenance and
--        many-to-one replacement (Product Owner directive 2026-12-22, "Knowledge Integrity, Cognitive Freedom & Stage 4
--        Value Correction", section 5: one narrow provenance migration).
--
-- WHY. Since the Cognitive Freedom correction a Memory holds the knowledge as the model understood it, and that knowledge
-- may rest on more than the message it was said in: on earlier turns of the conversation and on Memories ANDEEL already
-- held. Until now only the source turn was recorded (the capture's attribution), so
--   * a Memory stayed usable after a Memory it was built from had been forgotten, because its own turn still stood;
--   * one correction of several records of the same mistake could replace only ONE of them: the others left the present
--     through an ENDING, which keeps a statement that was never true as valid history.
--
-- WHAT THIS ADDS
--   1. cognition_private.memory_evidence_sources: for a Memory, the earlier turns and the known Memories it rests on
--      beside its source turn. IDENTIFIERS ONLY - no conversation text, no statement, no provider output. It is not a
--      knowledge store: every statement stays where it is (public.memories).
--   2. The two atomic commands, next version. complete_post_response_personal_capture_v7 = v6, unchanged, and IN THE SAME
--      TRANSACTION the provenance of what it wrote; complete_post_response_knowledge_formation_v2 = 0288's command,
--      unchanged, and the same. A cited source that is not the person's own, or is no longer there, refuses the whole
--      command (22023): no Memory commits while a relationship it rests on is missing.
--   3. Many-to-one replacement. A further record a correction's replacement replaces is retired through the EXISTING
--      equivalent disposition (0152 memory_dispose_equivalent_v1, 'CORRECTED': status SUPERSEDED and a
--      memory_equivalence_dispositions row naming the replacement) - the mechanism capture v4 already uses for an exact
--      copy of a corrected Memory. Nothing new reads it: the deletion closure, the read fences, the index and the Picture
--      already follow that status and that row. The target is one capture v4 itself accepted in this command (it is sent
--      as an ending, so v4's own source-order rule validated it) or one already ended.
--   4. Dependencies in deletion. A Memory that rests on a Memory in a deletion's closure joins the closure (to the
--      fixpoint) - in the erasure's expansion (0237) and in the at-once closure (0249), by the same union - and is barred
--      from the deletion's commit (0259's one relation), so the reply, the retriever, the Personal Picture and the Active
--      Knowledge Context stop using it at once, through the fences that already exist. A Memory the person's own act
--      supports (0256 DEC-14's rule: their own remember / reconfirm / correct command, or a typed confirmation, in a
--      conversation that is not deleted) is independently supported and is kept.
--   5. Consent erasure removes every row of the table (the relationships are analysis output); the account erasure and
--      the erasure of either Memory or of the cited turn remove them by the foreign keys.
--
-- WHAT THIS DOES NOT DO
--   * No existing row is changed and none is back-filled: a Memory written before 0290 has no recorded source beside its
--     turn, exactly as before. Historical Replay reads nothing here.
--   * No function of capture v4 / v6 or of 0288's formation command is edited: the two new commands call them.
--   * 0238's evidence record (evidence_items / evidence_references) is not reused for this: by its own rule an item cites
--     committed conversation units with a CA-06 owner on every reference and never another item, and it is written by a
--     mode-gated writer outside the capture's transaction. The capture's sources are turns and Memories, written atomically.
--   * cognition_private.memory_chains_v1 is not edited (the consent erasure decides by it); correction and ending do not
--     cascade to what cites the corrected Memory - the model corrects each record it finds mistaken (many-to-one above).
--   * No topic table, no Live Map projection.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE RELATION
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.memory_evidence_sources (
  memory_id uuid NOT NULL,
  user_id uuid NOT NULL,
  -- Exactly one of the two: an earlier turn of the Memory's own conversation, or a Memory the person already had.
  source_turn_id uuid,
  source_memory_id uuid,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT cognition_memory_evidence_sources_memory_fk FOREIGN KEY (memory_id, user_id) REFERENCES public.memories (id, user_id) ON DELETE CASCADE,
  CONSTRAINT cognition_memory_evidence_sources_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT cognition_memory_evidence_sources_turn_fk FOREIGN KEY (source_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
  CONSTRAINT cognition_memory_evidence_sources_source_fk FOREIGN KEY (source_memory_id, user_id) REFERENCES public.memories (id, user_id) ON DELETE CASCADE,
  CONSTRAINT cognition_memory_evidence_sources_one_check CHECK ((source_turn_id IS NULL) <> (source_memory_id IS NULL)),
  CONSTRAINT cognition_memory_evidence_sources_other_check CHECK (source_memory_id IS DISTINCT FROM memory_id)
);
CREATE UNIQUE INDEX cognition_memory_evidence_sources_turn_key ON cognition_private.memory_evidence_sources (memory_id, source_turn_id)
  WHERE source_turn_id IS NOT NULL;
CREATE UNIQUE INDEX cognition_memory_evidence_sources_memory_key ON cognition_private.memory_evidence_sources (memory_id, source_memory_id)
  WHERE source_memory_id IS NOT NULL;
CREATE INDEX cognition_memory_evidence_sources_dependents_idx ON cognition_private.memory_evidence_sources (user_id, source_memory_id)
  WHERE source_memory_id IS NOT NULL;
CREATE INDEX cognition_memory_evidence_sources_turn_idx ON cognition_private.memory_evidence_sources (source_turn_id)
  WHERE source_turn_id IS NOT NULL;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE LINEAGE OF ONE CAPTURE COMMAND
-- ---------------------------------------------------------------------------------------------------------------------
-- p_lineage = { "sources":    [ { "memoryId": uuid, "turnIds": [uuid...], "memoryIds": [uuid...] } ... ],
--               "supersedes": [ { "memoryId": uuid, "targetIds": [uuid...] } ... ] }
-- Identifiers only. `sources` names NEW Memories of the command (an item or a correction's replacement); `supersedes`
-- names a correction's replacement and the further records it replaces.
CREATE FUNCTION cognition_private.capture_lineage_shape_valid_v1(p_lineage jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  e jsonb;
  v_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_seen text[] := '{}';
  v_targets integer := 0;
BEGIN
  IF p_lineage IS NULL OR pg_catalog.jsonb_typeof(p_lineage) <> 'object'
     OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(p_lineage) k WHERE k NOT IN ('sources', 'supersedes'))
     OR pg_catalog.jsonb_typeof(p_lineage -> 'sources') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_typeof(p_lineage -> 'supersedes') IS DISTINCT FROM 'array'
     -- The capture's own bounds: six items and two corrections; two corrections.
     OR pg_catalog.jsonb_array_length(p_lineage -> 'sources') > 8
     OR pg_catalog.jsonb_array_length(p_lineage -> 'supersedes') > 2 THEN
    RETURN false;
  END IF;
  FOR e IN SELECT s FROM pg_catalog.jsonb_array_elements(p_lineage -> 'sources') s LOOP
    IF pg_catalog.jsonb_typeof(e) <> 'object'
       OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(e) k WHERE k NOT IN ('memoryId', 'turnIds', 'memoryIds'))
       OR pg_catalog.jsonb_typeof(e -> 'memoryId') IS DISTINCT FROM 'string' OR (e ->> 'memoryId') !~ v_uuid
       OR (e ->> 'memoryId') = ANY (v_seen)
       OR pg_catalog.jsonb_typeof(e -> 'turnIds') IS DISTINCT FROM 'array' OR pg_catalog.jsonb_typeof(e -> 'memoryIds') IS DISTINCT FROM 'array'
       -- One fact cites at most six other sources, and an entry with none is not sent.
       OR pg_catalog.jsonb_array_length(e -> 'turnIds') + pg_catalog.jsonb_array_length(e -> 'memoryIds') NOT BETWEEN 1 AND 6
       OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements((e -> 'turnIds') || (e -> 'memoryIds')) x
                   WHERE pg_catalog.jsonb_typeof(x) <> 'string' OR (x #>> '{}') !~ v_uuid) THEN
      RETURN false;
    END IF;
    v_seen := v_seen || (e ->> 'memoryId');
  END LOOP;
  v_seen := '{}';
  FOR e IN SELECT s FROM pg_catalog.jsonb_array_elements(p_lineage -> 'supersedes') s LOOP
    IF pg_catalog.jsonb_typeof(e) <> 'object'
       OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(e) k WHERE k NOT IN ('memoryId', 'targetIds'))
       OR pg_catalog.jsonb_typeof(e -> 'memoryId') IS DISTINCT FROM 'string' OR (e ->> 'memoryId') !~ v_uuid
       OR (e ->> 'memoryId') = ANY (v_seen)
       OR pg_catalog.jsonb_typeof(e -> 'targetIds') IS DISTINCT FROM 'array' OR pg_catalog.jsonb_array_length(e -> 'targetIds') < 1
       OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(e -> 'targetIds') x
                   WHERE pg_catalog.jsonb_typeof(x) <> 'string' OR (x #>> '{}') !~ v_uuid) THEN
      RETURN false;
    END IF;
    v_seen := v_seen || (e ->> 'memoryId');
    v_targets := v_targets + pg_catalog.jsonb_array_length(e -> 'targetIds');
  END LOOP;
  -- The further records all the corrections of one message replace.
  RETURN v_targets <= 8;
END$$;

-- Applied by the two commands below, after the capture command answered COMPLETED, in its transaction.
CREATE FUNCTION cognition_private.apply_capture_lineage_v1(p_execution_id uuid, p_lineage jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  x public.post_response_intelligence_executions;
  e jsonb;
  v_memory uuid;
  v_target uuid;
  v_command uuid;
  v_subject text;
BEGIN
  SELECT * INTO x FROM public.post_response_intelligence_executions r WHERE r.id = p_execution_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_CAPTURE_LINEAGE' USING ERRCODE = '22023'; END IF;

  FOR e IN SELECT s FROM pg_catalog.jsonb_array_elements(p_lineage -> 'sources') s LOOP
    v_memory := (e ->> 'memoryId')::uuid;
    -- Only a Memory THIS command wrote carries sources. One it did not write (a repeat of something known, a target
    -- that was no longer there) does not exist, so nothing is recorded for it.
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.memory_subject_attributions a
                               WHERE a.memory_id = v_memory AND a.user_id = x.user_id AND a.execution_id = x.id);
    -- An earlier turn: of the same person and the same conversation, never the source turn itself (the attribution holds it).
    IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements_text(e -> 'turnIds') t(id)
                WHERE NOT EXISTS (SELECT 1 FROM public.conversation_turns c
                                   WHERE c.id = t.id::uuid AND c.user_id = x.user_id AND c.session_id = x.session_id
                                     AND c.id <> x.source_turn_id)) THEN
      RAISE EXCEPTION 'CAPTURE_SOURCE_UNAVAILABLE' USING ERRCODE = '22023';
    END IF;
    -- A known Memory: the person's own, still held (ACTIVE, or SUPERSEDED - its chain stands for it), not barred.
    IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements_text(e -> 'memoryIds') s(id)
                WHERE s.id::uuid = v_memory
                   OR NOT EXISTS (SELECT 1 FROM public.memories m
                                   WHERE m.id = s.id::uuid AND m.user_id = x.user_id AND m.status IN ('ACTIVE', 'SUPERSEDED')
                                     AND NOT cognition_private.subject_barred_v1(x.user_id, 'MEMORY', m.id))) THEN
      RAISE EXCEPTION 'CAPTURE_SOURCE_UNAVAILABLE' USING ERRCODE = '22023';
    END IF;
    INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_turn_id)
      SELECT DISTINCT v_memory, x.user_id, t.id::uuid FROM pg_catalog.jsonb_array_elements_text(e -> 'turnIds') t(id)
      ON CONFLICT DO NOTHING;
    INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_memory_id)
      SELECT DISTINCT v_memory, x.user_id, s.id::uuid FROM pg_catalog.jsonb_array_elements_text(e -> 'memoryIds') s(id)
      ON CONFLICT DO NOTHING;
  END LOOP;

  FOR e IN SELECT s FROM pg_catalog.jsonb_array_elements(p_lineage -> 'supersedes') s LOOP
    v_memory := (e ->> 'memoryId')::uuid;
    -- The replacement is a correction THIS command applied (capture v4 recorded its command).
    SELECT b.id INTO v_command FROM public.background_memory_commands b
     WHERE b.execution_id = x.id AND b.user_id = x.user_id AND b.kind = 'CORRECT' AND b.new_memory_id = v_memory;
    CONTINUE WHEN NOT FOUND;
    v_subject := public.memory_subject_v1(x.user_id, v_memory);
    FOR v_target IN SELECT DISTINCT t.id::uuid FROM pg_catalog.jsonb_array_elements_text(e -> 'targetIds') t(id) ORDER BY 1 LOOP
      -- A further record of the same mistake: the person's own live Memory of the same owner, already out of the present
      -- (ended by this command, so capture v4's own rules accepted it, or ended before). Anything else is left as it is.
      CONTINUE WHEN NOT EXISTS (
        SELECT 1 FROM public.memories m
          JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
         WHERE m.id = v_target AND m.user_id = x.user_id AND m.status = 'ACTIVE' AND m.id <> v_memory
           AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT') AND p.ended_at IS NOT NULL
           AND public.memory_subject_v1(x.user_id, m.id) IS NOT DISTINCT FROM v_subject);
      PERFORM public.memory_dispose_equivalent_v1(x.user_id, v_target, v_command, v_memory, 'CORRECTED');
    END LOOP;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE TWO ATOMIC COMMANDS, NEXT VERSION (the previous ones are called, not edited)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.complete_post_response_personal_capture_v7(
  p_execution_id uuid, p_memory_ids uuid[], p_types text[], p_contents text[], p_importances double precision[],
  p_expires_at timestamptz[], p_slots text[], p_temporals text[], p_subjects text[], p_person_names text[],
  p_person_relations text[], p_index_memory_ids uuid[], p_index_slots text[], p_index_temporals text[],
  p_term_memory_ids uuid[], p_terms text[], p_reaffirmed_memory_ids uuid[], p_ended_memory_ids uuid[],
  p_forget_memory_ids uuid[], p_correct_memory_ids uuid[], p_correct_new_ids uuid[], p_correct_types text[],
  p_correct_contents text[], p_correct_importances double precision[], p_correct_slots text[], p_correct_temporals text[],
  p_correct_person_names text[], p_correct_person_relations text[], p_confirmed_memory_ids uuid[],
  p_lineage jsonb, p_attempt integer
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_result text;
BEGIN
  -- Shape first: a malformed command writes nothing at all (the Memories included).
  IF NOT coalesce(cognition_private.capture_lineage_shape_valid_v1(p_lineage), false) THEN
    RAISE EXCEPTION 'INVALID_CAPTURE_LINEAGE' USING ERRCODE = '22023';
  END IF;
  v_result := public.complete_post_response_personal_capture_v6(p_execution_id, p_memory_ids, p_types, p_contents,
    p_importances, p_expires_at, p_slots, p_temporals, p_subjects, p_person_names, p_person_relations, p_index_memory_ids,
    p_index_slots, p_index_temporals, p_term_memory_ids, p_terms, p_reaffirmed_memory_ids, p_ended_memory_ids,
    p_forget_memory_ids, p_correct_memory_ids, p_correct_new_ids, p_correct_types, p_correct_contents,
    p_correct_importances, p_correct_slots, p_correct_temporals, p_correct_person_names, p_correct_person_relations,
    p_confirmed_memory_ids, p_attempt);
  IF v_result IS DISTINCT FROM 'COMPLETED' THEN RETURN v_result; END IF;
  -- The provenance of what was just written, or nothing of it (a refusal here rolls the Memories back with it).
  PERFORM cognition_private.apply_capture_lineage_v1(p_execution_id, p_lineage);
  RETURN v_result;
END;$$;

CREATE FUNCTION public.complete_post_response_knowledge_formation_v2(
  p_execution_id uuid, p_memory_ids uuid[], p_types text[], p_contents text[], p_importances double precision[],
  p_expires_at timestamptz[], p_slots text[], p_temporals text[], p_subjects text[], p_person_names text[],
  p_person_relations text[], p_index_memory_ids uuid[], p_index_slots text[], p_index_temporals text[],
  p_term_memory_ids uuid[], p_terms text[], p_reaffirmed_memory_ids uuid[], p_ended_memory_ids uuid[],
  p_forget_memory_ids uuid[], p_correct_memory_ids uuid[], p_correct_new_ids uuid[], p_correct_types text[],
  p_correct_contents text[], p_correct_importances double precision[], p_correct_slots text[], p_correct_temporals text[],
  p_correct_person_names text[], p_correct_person_relations text[], p_confirmed_memory_ids uuid[],
  p_lineage jsonb, p_formation jsonb, p_attempt integer
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_result text;
BEGIN
  IF NOT coalesce(cognition_private.capture_lineage_shape_valid_v1(p_lineage), false) THEN
    RAISE EXCEPTION 'INVALID_CAPTURE_LINEAGE' USING ERRCODE = '22023';
  END IF;
  -- 0288's command, unchanged: the capture (v6) and, in the same transaction, what the same call formed.
  v_result := public.complete_post_response_knowledge_formation_v1(p_execution_id, p_memory_ids, p_types, p_contents,
    p_importances, p_expires_at, p_slots, p_temporals, p_subjects, p_person_names, p_person_relations, p_index_memory_ids,
    p_index_slots, p_index_temporals, p_term_memory_ids, p_terms, p_reaffirmed_memory_ids, p_ended_memory_ids,
    p_forget_memory_ids, p_correct_memory_ids, p_correct_new_ids, p_correct_types, p_correct_contents,
    p_correct_importances, p_correct_slots, p_correct_temporals, p_correct_person_names, p_correct_person_relations,
    p_confirmed_memory_ids, p_formation, p_attempt);
  IF v_result IS DISTINCT FROM 'COMPLETED' THEN RETURN v_result; END IF;
  PERFORM cognition_private.apply_capture_lineage_v1(p_execution_id, p_lineage);
  RETURN v_result;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. DEPENDENCIES IN DELETION
-- ---------------------------------------------------------------------------------------------------------------------
-- Independently supported: the person's own act names this very Memory (0256 DEC-14's rule, its first and third
-- clauses) in a conversation that is not deleted. The mark is read from its table: this function is under the bar's own
-- relation and must not read the relation.
CREATE FUNCTION cognition_private.memory_source_independent_v1(p_user uuid, p_memory uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.memory_control_commands k
                  WHERE k.user_id = p_user AND k.result_memory_id = p_memory
                    AND k.outcome IN ('REMEMBERED', 'RECONFIRMED', 'CORRECTED', 'CORRECTED_TO_EXISTING')
                    AND NOT EXISTS (SELECT 1 FROM cognition_private.suppression_marks s
                                     WHERE s.user_id = p_user AND s.subject_kind = 'SESSION' AND s.subject_id = k.session_id))
      OR EXISTS (SELECT 1 FROM public.memory_typed_confirmations c
                   JOIN public.conversation_turns t ON t.id = c.source_turn_id AND t.user_id = c.user_id
                  WHERE c.user_id = p_user AND c.memory_id = p_memory
                    AND NOT EXISTS (SELECT 1 FROM cognition_private.suppression_marks s
                                     WHERE s.user_id = p_user AND s.subject_kind = 'SESSION' AND s.subject_id = t.session_id))
$$;

CREATE FUNCTION pg_temp.isr01_0290_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0290: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- The deletion closure, in its two places (0237's expansion and 0249's at-once copy of it), by the same union: what
-- rests on a Memory of the closure, unless the person's own act supports it.
SELECT pg_temp.isr01_0290_edit('cognition_private.memory_deletion_closure_v1(uuid,uuid[])', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$WHERE d.user_id = p_user AND d.cause_memory_id = ANY (v_mem))) x);$e$,
    'to', $e$WHERE d.user_id = p_user AND d.cause_memory_id = ANY (v_mem)
               -- ISR-01 (0290): a Memory resting on one of these (a recorded source), not independently supported.
               UNION SELECT s.memory_id FROM cognition_private.memory_evidence_sources s
                WHERE s.user_id = p_user AND s.source_memory_id = ANY (v_mem)
                  AND NOT cognition_private.memory_source_independent_v1(p_user, s.memory_id))) x);$e$)));

SELECT pg_temp.isr01_0290_edit('cognition_private.expand_erasure_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$WHERE d.user_id = u AND d.cause_memory_id = ANY (v_mem))) x);$e$,
    'to', $e$WHERE d.user_id = u AND d.cause_memory_id = ANY (v_mem)
                 -- ISR-01 (0290): a Memory resting on one of these (a recorded source), not independently supported.
                 UNION SELECT s.memory_id FROM cognition_private.memory_evidence_sources s
                  WHERE s.user_id = u AND s.source_memory_id = ANY (v_mem)
                    AND NOT cognition_private.memory_source_independent_v1(u, s.memory_id))) x);$e$)));

-- At once, from the deletion's commit: what the closure of the person's deleted (marked) Memories reaches. Nothing is
-- computed for a person no Memory of whom records a Memory source - every earlier person, exactly as before 0290.
CREATE FUNCTION cognition_private.memories_resting_on_barred_v1(p_user_id uuid) RETURNS uuid[]
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_barred uuid[];
BEGIN
  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM cognition_private.memory_evidence_sources s
                                       WHERE s.user_id = p_user_id AND s.source_memory_id IS NOT NULL) THEN
    RETURN '{}'::uuid[];
  END IF;
  v_barred := ARRAY(SELECT m.subject_id FROM cognition_private.suppression_marks m WHERE m.user_id = p_user_id AND m.subject_kind = 'MEMORY');
  IF cardinality(v_barred) = 0 THEN RETURN '{}'::uuid[]; END IF;
  RETURN ARRAY(SELECT c FROM unnest(cognition_private.memory_deletion_closure_v1(p_user_id, v_barred)) c WHERE NOT (c = ANY (v_barred)));
END$$;

-- 0259's ONE definition of "barred" gains the branch: every reader and every write fence follows it.
SELECT pg_temp.isr01_0290_edit('cognition_private.barred_subjects_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT c.kind, c.id FROM cognition_private.owner_deletion_closure_v1(p_user_id) c$e$,
    'to', $e$  SELECT c.kind, c.id FROM cognition_private.owner_deletion_closure_v1(p_user_id) c
  UNION ALL
  -- ISR-01 (0290): a Memory resting on a deleted Memory is barred from the deletion's commit, as the erasure will remove it.
  SELECT 'MEMORY'::text, d.id FROM unnest(cognition_private.memories_resting_on_barred_v1(p_user_id)) d(id)$e$)));

-- Consent erasure: the relationships are analysis output and leave with it (0289's organization step and residue check).
SELECT pg_temp.isr01_0290_edit('cognition_private.erase_knowledge_organization_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  GET DIAGNOSTICS v_m = ROW_COUNT;
  RETURN v_n + v_m;$e$,
    'to', $e$  GET DIAGNOSTICS v_m = ROW_COUNT;
  v_n := v_n + v_m;
  -- ISR-01 (0290): the recorded sources of the person's Memories.
  DELETE FROM cognition_private.memory_evidence_sources s WHERE s.user_id = p_run.user_id AND p_run.origin = 'CONSENT_ERASURE';
  GET DIAGNOSTICS v_m = ROW_COUNT;
  RETURN v_n + v_m;$e$)));

SELECT pg_temp.isr01_0290_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      OR (p_run.origin = 'CONSENT_ERASURE' AND EXISTS (SELECT 1 FROM cognition_private.memory_context_keys x WHERE x.user_id = p_run.user_id))$e$,
    'to', $e$      OR (p_run.origin = 'CONSENT_ERASURE' AND EXISTS (SELECT 1 FROM cognition_private.memory_context_keys x WHERE x.user_id = p_run.user_id))
      OR (p_run.origin = 'CONSENT_ERASURE' AND EXISTS (SELECT 1 FROM cognition_private.memory_evidence_sources x WHERE x.user_id = p_run.user_id))$e$)));

DROP FUNCTION pg_temp.isr01_0290_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.memory_evidence_sources OWNER TO postgres;
ALTER TABLE cognition_private.memory_evidence_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.memory_evidence_sources FROM PUBLIC;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.memory_evidence_sources', 'ACCOUNT_CASCADE');

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.capture_lineage_shape_valid_v1(jsonb)', 'cognition_private.apply_capture_lineage_v1(uuid,jsonb)',
      'cognition_private.memory_source_independent_v1(uuid,uuid)', 'cognition_private.memories_resting_on_barred_v1(uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_catalog.pg_proc p
             WHERE p.pronamespace = 'public'::regnamespace
               AND p.proname IN ('complete_post_response_personal_capture_v7', 'complete_post_response_knowledge_formation_v2') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', fn);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  t regclass := 'cognition_private.memory_evidence_sources'::regclass;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.oid = t AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR01_0290_GUARD % is not default-deny', t;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
              AND has_table_privilege(r.rolname, t, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR01_0290_GUARD an application role holds a direct privilege on %', t;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid = t AND c.contype = 'f'
                  AND c.confrelid = 'public.users'::regclass AND c.confdeltype = 'c') THEN
    RAISE EXCEPTION 'ISR01_0290_GUARD % does not go with the account', t;
  END IF;
  -- The table holds identifiers only: no text column may ever be added to it unseen.
  IF EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = t AND a.attnum > 0 AND NOT a.attisdropped
              AND a.atttypid NOT IN ('uuid'::regtype, 'timestamptz'::regtype)) THEN
    RAISE EXCEPTION 'ISR01_0290_GUARD % holds something other than identifiers', t;
  END IF;
  -- The bar's relations stay inlinable SQL (0259), and the two closures carry the same union.
  IF (SELECT count(*) FROM pg_proc p WHERE p.oid IN ('cognition_private.barred_subjects_v1(uuid)'::regprocedure, 'cognition_private.barred_set_v1(uuid)'::regprocedure)
        AND NOT p.prosecdef AND p.proconfig IS NULL AND p.provolatile = 's' AND p.prolang = (SELECT l.oid FROM pg_language l WHERE l.lanname = 'sql')) <> 2 THEN
    RAISE EXCEPTION 'ISR01_0290_GUARD the bar relations must stay inlinable SQL';
  END IF;
  IF (SELECT count(*) FROM pg_proc p WHERE p.oid IN ('cognition_private.memory_deletion_closure_v1(uuid,uuid[])'::regprocedure,
        'cognition_private.expand_erasure_v1(cognition_private.erasure_runs)'::regprocedure)
        AND position('cognition_private.memory_source_independent_v1(' IN p.prosrc) > 0) <> 2 THEN
    RAISE EXCEPTION 'ISR01_0290_GUARD the two deletion closures must carry the same dependency union';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0290_GUARD an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated') AND p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('complete_post_response_personal_capture_v7', 'complete_post_response_knowledge_formation_v2')
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0290_GUARD a client role executes a capture command';
  END IF;
END$$;
