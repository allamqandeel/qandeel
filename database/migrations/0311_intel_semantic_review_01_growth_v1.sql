-- 0311 - ISR-01 ARC 2, Stage 7 (PO contract of 2026-12-26, amendments CA-S7-01..18): WHAT CHANGED STAYS KNOWN, WITH WHAT IT RESTS ON.
--
-- 1. A context's description records what it was written from, and the messages before Luna when she wrote it. It is given while all of that
--    stands. When something of it ended, was replaced or passed in the ordinary way, it is given to Reflect once more as earlier words, to write
--    anew. When something of it was forgotten, deleted, barred or withheld it is not given at all.
-- 2. Knowledge whose days have passed is no longer dropped: it is marked, and how it turned out is not known (CA-S7-12: also under a Reading).
-- 3. A forgetting whose words are still being looked for HOLDS what Luna wrote from what she knew (CA-S7-13). It erases it when the matter was
--    found, or when anything was left unread; and gives it back when everything was read and nothing was found.
-- 4. The late marks a finished deletion leaves on messages (Defect B) erase what could have come from them: by what a text rests on and by the
--    messages that were before Luna when she wrote it, never by its date alone. What has no such record is erased, as before.
-- 5. A correction of a fact learned from the very same message is carried out (Defect A); one that is not is counted, never silent.
-- 6. Contexts and the note may rest on ANDEEL's own messages. They never become a fact, an ending or evidence.
-- 7. INTEL-50: whether a moment Luna chose was a day or an hour.
--
-- No new table and no new model request. Additive. Local only: not run anywhere hosted.

CREATE FUNCTION pg_temp.isr01_0311_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(v_edit ->> 'from', E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0311: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, replace(v_edit ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_definition;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. WHAT IS RECORDED
-- ---------------------------------------------------------------------------------------------------------------------
-- rests_*: what a description was written from. NULL: written before 0311, no record. seen_unit_ids: the message parts that were before Luna.
ALTER TABLE cognition_private.living_contexts
  -- (rests_over_ids: those of them that were already over, ended or passed, when it was written: compared by state, never by a date)
  ADD COLUMN rests_memory_ids uuid[], ADD COLUMN rests_over_ids uuid[], ADD COLUMN rests_reading_ids uuid[], ADD COLUMN rests_thread_ids uuid[], ADD COLUMN rests_unit_ids uuid[], ADD COLUMN seen_unit_ids uuid[];
ALTER TABLE cognition_private.living_context_versions
  ADD COLUMN rests_memory_ids uuid[], ADD COLUMN rests_reading_ids uuid[], ADD COLUMN rests_thread_ids uuid[], ADD COLUMN rests_unit_ids uuid[], ADD COLUMN seen_unit_ids uuid[],
  ADD COLUMN written_at timestamptz;
ALTER TABLE cognition_private.opening_notes ADD COLUMN seen_unit_ids uuid[];
ALTER TABLE cognition_private.initiatives
  ADD COLUMN seen_unit_ids uuid[],
  -- INTEL-50: Luna gave a day and no hour.
  ADD COLUMN from_day boolean NOT NULL DEFAULT false, ADD COLUMN until_day boolean NOT NULL DEFAULT false;
ALTER TABLE cognition_private.reflections
  ADD COLUMN seen_unit_ids uuid[],
  -- Corrections Luna made that were not carried out (a newer message had changed the fact meanwhile).
  ADD COLUMN corrections_left integer NOT NULL DEFAULT 0;
ALTER TABLE cognition_private.living_context_links DROP CONSTRAINT living_context_links_kind_check;
ALTER TABLE cognition_private.living_context_links ADD CONSTRAINT living_context_links_kind_check CHECK (kind IN ('MEMORY', 'READING', 'THREAD', 'UNIT'));
-- The time of what it replaced had passed. (What a Memory's own days say stays in memories.expires_at.)
ALTER TABLE public.memory_retrieval_profiles ADD COLUMN passed_at timestamptz;

-- Since when an item's time has passed; NULL while it has not, or when the person said it again afterwards.
CREATE FUNCTION cognition_private.passed_since_v1(p_expires_at timestamptz, p_passed_at timestamptz, p_last_stated_at timestamptz) RETURNS timestamptz
LANGUAGE sql STABLE AS $$ -- no SET: built-ins only, and read once per item, so the planner must be able to fold it into the read
  SELECT CASE WHEN LEAST(p_expires_at, p_passed_at) <= CURRENT_TIMESTAMP AND (p_last_stated_at IS NULL OR p_last_stated_at <= LEAST(p_expires_at, p_passed_at)) THEN LEAST(p_expires_at, p_passed_at) END
$$;
CREATE FUNCTION cognition_private.memory_passed_since_v1(p_user_id uuid, p_memory_id uuid) RETURNS timestamptz
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) FROM public.memories m
    LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id WHERE m.id = p_memory_id AND m.user_id = p_user_id
$$;
-- When the person first told of an item, through everything it replaced. NULL where the message is not known: a storage time is no such day.
CREATE FUNCTION cognition_private.first_said_at_v1(p_user_id uuid, p_memory_id uuid) RETURNS timestamptz
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH RECURSIVE back(id, before, n) AS (
    SELECT m.id, m.supersedes_memory_id, 0 FROM public.memories m WHERE m.id = p_memory_id AND m.user_id = p_user_id
    UNION ALL SELECT m.id, m.supersedes_memory_id, b.n + 1 FROM back b JOIN public.memories m ON m.id = b.before AND m.user_id = p_user_id WHERE b.n < 64)
  SELECT o.origin_at FROM (SELECT b.id FROM back b ORDER BY b.n DESC LIMIT 1) r CROSS JOIN LATERAL public.memory_source_origin_v1(p_user_id, r.id) o WHERE o.origin_turn_id IS NOT NULL
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. PASSED KNOWLEDGE STAYS (D3; CA-S7-03, CA-S7-12)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0311_edit('cognition_private.servable_memory_ids_v1(uuid, uuid[])'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', E'     AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)\n', 'to', '')));
-- For what may only be said of the present: the picture and the context keys of before the reflection.
CREATE FUNCTION cognition_private.present_memory_ids_v1(p_user_id uuid, p_ids uuid[]) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT s FROM cognition_private.servable_memory_ids_v1(p_user_id, p_ids) s LEFT JOIN public.memories m ON m.id = s AND m.user_id = p_user_id LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = s AND p.user_id = p_user_id
   WHERE cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) IS NULL
$$;
SELECT pg_temp.isr01_0311_edit('cognition_private.personal_picture_valid_v1(uuid)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', 'cognition_private.servable_memory_ids_v1(p_user_id, s.memory_ids)', 'to', 'cognition_private.present_memory_ids_v1(p_user_id, s.memory_ids)')));
SELECT pg_temp.isr01_0311_edit('cognition_private.servable_context_keys_v1(uuid)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', 'cognition_private.servable_memory_ids_v1(p_user_id,', 'to', 'cognition_private.present_memory_ids_v1(p_user_id,')));
-- (nothing calls this read any more; it has no way to say that something has passed, so it gives only what has not)
SELECT pg_temp.isr01_0311_edit(p.oid::regprocedure, (SELECT jsonb_agg(jsonb_build_object('from', x, 'to', replace(x, 'servable_memory_ids_v1', 'present_memory_ids_v1')))
    FROM (SELECT DISTINCT l AS x FROM regexp_split_to_table(replace(p.prosrc, E'\r', ''), E'\n') l WHERE l LIKE '%servable_memory_ids_v1%') lines))
  FROM pg_catalog.pg_proc p WHERE p.proname = 'server_active_knowledge_v1';

-- A Reading may rest on it, new or old; what the item says, that its time passed and that its outcome is unknown stay with it.
SELECT pg_temp.isr01_0311_edit('cognition_private.formation_evidence_ids_v1(uuid, timestamptz)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', E'\n      AND (memory.expires_at IS NULL OR memory.expires_at>p_now)', 'to', '')));
SELECT pg_temp.isr01_0311_edit('public.canonical_eligible_memory_ids_v1(uuid, timestamptz)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', E'\n      AND (memory.expires_at IS NULL OR memory.expires_at>p_now)', 'to', '')));
SELECT pg_temp.isr01_0311_edit('public.hypothesis_evidence_change_core_v1(uuid, uuid, text[], text[], timestamptz)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', $e$l.standing = 'CURRENT') AS current_support$e$, 'to', $e$l.standing IN ('CURRENT', 'LAPSED')) AS current_support$e$)));

-- The person may do with it whatever they may do with any other (ownership comes with availability).
SELECT pg_temp.isr01_0311_edit('public.server_disable_memory_v1(uuid, uuid)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', $e$target.status<>'ACTIVE' OR (target.expires_at IS NOT NULL AND target.expires_at<=CURRENT_TIMESTAMP) THEN$e$, 'to', $e$target.status<>'ACTIVE' THEN$e$)));
SELECT pg_temp.isr01_0311_edit('public.record_memory_typed_confirmation_v1(uuid, uuid, uuid, text, uuid, uuid)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', $e$m.source = 'MACHINE_ASR'
                    AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP))$e$, 'to', $e$m.source = 'MACHINE_ASR')$e$)));
SELECT pg_temp.isr01_0311_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$IF NOT (target.status='ACTIVE' AND (target.expires_at IS NULL OR target.expires_at>CURRENT_TIMESTAMP)) THEN$e$, 'to', $e$IF target.status<>'ACTIVE' THEN$e$),
  -- Its words were corrected; its time had passed all the same.
  jsonb_build_object('from', E'        result_id := changed.id;\n', 'to', E'        result_id := changed.id;\n        PERFORM cognition_private.carry_passed_v1(p_user_id, target.id, changed.id); -- ISR-01 (0311)\n')))
  FROM pg_catalog.pg_proc p WHERE p.proname = 'server_finalize_memory_control_turn_core_v2';
CREATE FUNCTION cognition_private.carry_passed_v1(p_user_id uuid, p_from uuid, p_to uuid) RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal, passed_at)
  SELECT p_to, p_user_id, false, NULL, NULL, x.at FROM (SELECT cognition_private.memory_passed_since_v1(p_user_id, p_from) AS at) x WHERE x.at IS NOT NULL
  ON CONFLICT (memory_id) DO UPDATE SET passed_at = EXCLUDED.passed_at
$$;
SELECT pg_temp.isr01_0311_edit('public.server_personal_reply_inventory_v1(uuid, boolean)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', $e$ WHEN m.expires_at IS NOT NULL AND m.expires_at <= CURRENT_TIMESTAMP THEN 'EXPIRED'$e$, 'to', '')));

-- In the other worlds nothing changes: what has passed is not offered there, nor what replaced it.
SELECT pg_temp.isr01_0311_edit(f::regprocedure, jsonb_build_array(jsonb_build_object('from', 'AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)', 'to',
  'AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP) AND NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles g WHERE g.memory_id = m.id AND g.passed_at IS NOT NULL)')))
  FROM unnest(ARRAY['introductions_preparation_private.read_own_assistance_items_v1()', 'introductions_preparation_private.eligible_prior_item_v1(uuid, uuid)']) f;
SELECT pg_temp.isr01_0311_edit('shared_knowledge_private.item_v1(uuid, uuid)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', '(m.expires_at IS NOT NULL AND m.expires_at <= CURRENT_TIMESTAMP) THEN', 'to',
  '(m.expires_at IS NOT NULL AND m.expires_at <= CURRENT_TIMESTAMP) OR EXISTS (SELECT 1 FROM public.memory_retrieval_profiles g WHERE g.memory_id = m.id AND g.passed_at IS NOT NULL) THEN')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. LEARNING (D3, D6 A)
-- ---------------------------------------------------------------------------------------------------------------------
-- What a message may correct: what was said before it (0223); and what was learned from that very message, unless the person said it again since.
CREATE FUNCTION cognition_private.memory_open_to_turn_v1(p_user_id uuid, p_memory_id uuid, p_turn_id uuid, p_turn_at timestamptz) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT public.memory_origin_precedes_turn_v1(p_user_id, p_memory_id, p_turn_id, p_turn_at)
      OR (EXISTS (SELECT 1 FROM public.memory_source_origin_v1(p_user_id, p_memory_id) o WHERE o.origin_turn_id = p_turn_id)
          AND NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles p WHERE p.memory_id = p_memory_id AND p.last_stated_at > p_turn_at))
$$;
SELECT pg_temp.isr01_0311_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$WHERE m.id = p_correct_memory_ids[i] AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
         AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT') AND public.memory_origin_precedes_turn_v1($e$,
    'to', $e$WHERE m.id = p_correct_memory_ids[i] AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
         AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT') AND cognition_private.memory_open_to_turn_v1($e$),
  jsonb_build_object('from', $e$m.status = 'ACTIVE'
         AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP) AND m.type <> 'INTERACTION_PREFERENCE');$e$, 'to', $e$m.status = 'ACTIVE' AND m.type <> 'INTERACTION_PREFERENCE');$e$),
  -- (what has passed can still be said to be over, or to be so still)
  jsonb_build_object('from', $e$WHERE m.id = target AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
           AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
           AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT')
           AND public.memory_origin_precedes_turn_v1(execution_row.user_id, m.id, source_row.id, source_row.created_at)
           AND public.memory_subject_v1(execution_row.user_id, m.id) IN ('SELF','OTHER'));
      INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal, ended_at$e$,
    'to', $e$WHERE m.id = target AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
           AND m.type NOT IN ('INTERACTION_PREFERENCE','DERIVED_INSIGHT')
           AND public.memory_origin_precedes_turn_v1(execution_row.user_id, m.id, source_row.id, source_row.created_at)
           AND public.memory_subject_v1(execution_row.user_id, m.id) IN ('SELF','OTHER'));
      INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal, ended_at$e$),
  jsonb_build_object('from', $e$WHERE m.id = target AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'
           AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)$e$, 'to', $e$WHERE m.id = target AND m.user_id = execution_row.user_id AND m.status = 'ACTIVE'$e$),
  jsonb_build_object('from', $e$  DELETE FROM public.memory_retrieval_terms t USING public.memories m
   WHERE t.memory_id = m.id AND t.user_id = m.user_id AND m.user_id = execution_row.user_id
     AND m.expires_at IS NOT NULL AND m.expires_at <= CURRENT_TIMESTAMP;
  DELETE FROM public.memory_retrieval_profiles p USING public.memories m
   WHERE p.memory_id = m.id AND p.user_id = m.user_id AND m.user_id = execution_row.user_id
     AND m.expires_at IS NOT NULL AND m.expires_at <= CURRENT_TIMESTAMP;

$e$, 'to', '')))
  FROM pg_catalog.pg_proc p WHERE p.proname = 'learn_write_v1';
-- A further record of the same mistake, learned from the same message, goes with the corrected one.
SELECT pg_temp.isr01_0311_edit('cognition_private.apply_capture_lineage_v1(uuid, jsonb)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', $e$'DERIVED_INSIGHT') AND p.ended_at IS NOT NULL$e$, 'to', $e$'DERIVED_INSIGHT')
           AND (p.ended_at IS NOT NULL OR (cognition_private.memory_open_to_turn_v1(x.user_id, m.id, x.source_turn_id, (SELECT t.created_at FROM public.conversation_turns t WHERE t.id = x.source_turn_id))
                                           AND NOT public.memory_origin_precedes_turn_v1(x.user_id, m.id, x.source_turn_id, (SELECT t.created_at FROM public.conversation_turns t WHERE t.id = x.source_turn_id))))$e$)));
-- What replaces something whose time had passed is past too, unless she says that it holds again or one of the records was not over.
SELECT pg_temp.isr01_0311_edit('cognition_private.learn_turn_v1(uuid, uuid, jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'endedAt', p.ended_at, 'by', p.ended_execution_id)$e$, 'to', $e$'endedAt', p.ended_at, 'by', p.ended_execution_id, 'passedAt', cognition_private.memory_passed_since_v1(p_user_id, c2.old_id))$e$),
  jsonb_build_object('from', $e$JOIN public.memory_retrieval_profiles p ON p.memory_id = c2.old_id AND p.user_id = p_user_id AND p.ended_at IS NOT NULL
   WHERE NOT$e$, 'to', $e$LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = c2.old_id AND p.user_id = p_user_id
   WHERE (p.ended_at IS NOT NULL OR cognition_private.memory_passed_since_v1(p_user_id, c2.old_id) IS NOT NULL) AND NOT$e$),
  jsonb_build_object('from', $e$WHERE q.memory_id = o.id::uuid AND q.ended_at IS NOT NULL));$e$, 'to', $e$WHERE q.memory_id = o.id::uuid AND q.ended_at IS NOT NULL)
                        AND cognition_private.memory_passed_since_v1(p_user_id, o.id::uuid) IS NULL);$e$),
  jsonb_build_object('from', $e$p.user_id = p_user_id AND p.ended_at IS NULL;$e$, 'to', $e$p.user_id = p_user_id AND p.ended_at IS NULL AND (o.e ->> 'endedAt') IS NOT NULL;
  UPDATE public.memory_retrieval_profiles p SET passed_at = (o.e ->> 'passedAt')::timestamptz
    FROM pg_catalog.jsonb_array_elements(v_over) o(e) WHERE p.memory_id = (o.e ->> 'newId')::uuid AND p.user_id = p_user_id AND (o.e ->> 'passedAt') IS NOT NULL;$e$)));
SELECT pg_temp.isr01_0311_edit(p.oid::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', $e$m.status = 'ACTIVE'
               AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
               AND m.id IN (SELECT r.id::uuid$e$, 'to', $e$m.status = 'ACTIVE'
               AND m.id IN (SELECT r.id::uuid$e$)))
  FROM pg_catalog.pg_proc p WHERE p.proname = 'learn_core_v1';

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT LUNA'S OWN WORDS REST ON (D1, D5; CA-S7-01, -13)
-- ---------------------------------------------------------------------------------------------------------------------
-- Message parts that may be used: there, permitted, not barred, no part forgotten. One of ANDEEL's also needs all of that of the message it answered.
CREATE FUNCTION cognition_private.usable_unit_ids_v1(p_user_id uuid, p_ids uuid[]) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH u AS MATERIALIZED (SELECT x.id, x.source_turn_id, x.session_id, coalesce(t.source_turn_id, t.id) AS said_with FROM public.conversation_units x JOIN public.conversation_turns t ON t.id = x.source_turn_id
                           WHERE x.user_id = p_user_id AND x.id = ANY (coalesce(p_ids, '{}'))),
  bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind IN ('UNIT', 'SESSION') AND EXISTS (SELECT 1 FROM u))
  SELECT u.id FROM u
   WHERE NOT cognition_private.unit_withheld_v1(p_user_id, u.id)
     AND NOT EXISTS (SELECT 1 FROM bar WHERE (bar.kind = 'UNIT' AND bar.id = u.id) OR (bar.kind = 'SESSION' AND bar.id = u.session_id))
     AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.evidence_id IN (u.source_turn_id, u.said_with) AND NOT e.analysis_permitted)
     AND (u.said_with = u.source_turn_id OR NOT EXISTS (SELECT 1 FROM public.conversation_units q WHERE q.source_turn_id = u.said_with AND q.user_id = p_user_id
            AND (cognition_private.unit_withheld_v1(p_user_id, q.id) OR EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'UNIT' AND bar.id = q.id))))
$$;
-- Written before a confirmed forgetting whose words are still being looked for: held back, neither given nor erased.
CREATE FUNCTION cognition_private.words_held_v1(p_user_id uuid, p_written_at timestamptz) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.unfinished_forgettings_v1(p_user_id) f WHERE p_written_at <= f.confirmed_at)
$$;

-- How each open context's description stands: CURRENT (all it rests on stands), CHANGED (something of it ended, was replaced or passed in the
-- ordinary way, and nothing else), or NONE.
CREATE FUNCTION cognition_private.context_words_v1(p_user_id uuid) RETURNS TABLE (context_id uuid, standing text, changed_at timestamptz)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH c AS MATERIALIZED (SELECT x.* FROM cognition_private.living_contexts x WHERE x.user_id = p_user_id AND x.state = 'OPEN' AND x.description IS NOT NULL),
  bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind IN ('MEMORY', 'READING', 'THREAD') AND EXISTS (SELECT 1 FROM c)),
  hidden AS MATERIALIZED (SELECT w AS id FROM unnest(cognition_private.withheld_memories_v1(p_user_id)) w),
  k AS MATERIALIZED (SELECT c.id AS context_id, c.updated_at, r.id, r.id = ANY (c.rests_over_ids) AS over FROM c CROSS JOIN LATERAL unnest(c.rests_memory_ids) r(id)
                     UNION ALL SELECT c.id, c.updated_at, l.item_id, NULL FROM c JOIN cognition_private.living_context_links l ON l.context_id = c.id AND l.kind = 'MEMORY' WHERE c.rests_memory_ids IS NULL),
  one AS MATERIALIZED (SELECT DISTINCT k.id, m.status FROM k LEFT JOIN public.memories m ON m.id = k.id AND m.user_id = p_user_id),
  after AS MATERIALIZED (SELECT one.id, n.id AS now_id FROM one CROSS JOIN LATERAL unnest(cognition_private.memories_now_v1(p_user_id, ARRAY[one.id])) n(id) WHERE one.status = 'SUPERSEDED'),
  ok AS MATERIALIZED (SELECT s AS id FROM cognition_private.servable_memory_ids_v1(p_user_id, ARRAY(SELECT one.id FROM one UNION SELECT after.now_id FROM after)) s),
  item AS (
    SELECT k.context_id,
           CASE WHEN ok.id IS NOT NULL THEN CASE WHEN CASE WHEN k.over IS NULL THEN coalesce(p.ended_at > k.updated_at, false) OR coalesce(g.at > k.updated_at, false)
                                                        ELSE k.over <> (p.ended_at IS NOT NULL OR g.at IS NOT NULL) END THEN 'CHANGED' ELSE 'STANDS' END
                WHEN one.status = 'SUPERSEDED' AND NOT EXISTS (SELECT 1 FROM hidden WHERE hidden.id = k.id) AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'MEMORY' AND bar.id = k.id)
                     AND EXISTS (SELECT 1 FROM after a WHERE a.id = k.id) AND NOT EXISTS (SELECT 1 FROM after a WHERE a.id = k.id AND a.now_id NOT IN (SELECT ok.id FROM ok)) THEN 'CHANGED'
                ELSE 'GONE' END AS standing,
           CASE WHEN ok.id IS NOT NULL THEN coalesce(p.ended_at, g.at, p.last_stated_at) ELSE m.updated_at END AS at
      FROM k JOIN one ON one.id = k.id LEFT JOIN ok ON ok.id = k.id LEFT JOIN public.memories m ON m.id = k.id
      LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = k.id AND p.user_id = p_user_id CROSS JOIN LATERAL (SELECT cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) AS at) g
    UNION ALL
    SELECT c.id, CASE WHEN h.id IS NULL OR EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'READING' AND bar.id = h.id) OR cognition_private.reading_withheld_v1(p_user_id, h.id) THEN 'GONE'
                      WHEN h.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK') THEN 'STANDS' ELSE 'CHANGED' END, h.updated_at
      FROM c CROSS JOIN LATERAL unnest(c.rests_reading_ids) r(id) LEFT JOIN public.hypotheses h ON h.id = r.id AND h.user_id = p_user_id
    UNION ALL
    SELECT c.id, CASE WHEN t.id IS NULL OR EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id) THEN 'GONE' ELSE 'STANDS' END, NULL
      FROM c CROSS JOIN LATERAL unnest(c.rests_thread_ids) r(id) LEFT JOIN public.conversation_threads t ON t.id = r.id AND t.user_id = p_user_id
    UNION ALL
    SELECT c.id, CASE WHEN r.id IN (SELECT cognition_private.usable_unit_ids_v1(p_user_id, ARRAY(SELECT u FROM c c1, unnest(c1.rests_unit_ids) u))) THEN 'STANDS' ELSE 'GONE' END, NULL
      FROM c CROSS JOIN LATERAL unnest(c.rests_unit_ids) r(id))
  SELECT c.id,
         CASE WHEN cognition_private.words_held_v1(p_user_id, c.updated_at) THEN 'NONE'
              -- written before 0311: as 0299 has it, all the facts it holds stand; of what it was written from there is no record
              WHEN c.rests_memory_ids IS NULL THEN CASE WHEN x.n = x.stands AND NOT x.passed THEN 'CURRENT' ELSE 'NONE' END
              WHEN x.n = 0 OR x.gone > 0 THEN 'NONE' WHEN x.n = x.stands THEN 'CURRENT' ELSE 'CHANGED' END, x.changed_at
    FROM c CROSS JOIN LATERAL (SELECT count(*) AS n, count(*) FILTER (WHERE i.standing = 'STANDS') AS stands, count(*) FILTER (WHERE i.standing = 'GONE') AS gone,
                                      max(i.at) FILTER (WHERE i.standing = 'CHANGED') AS changed_at,
                                      c.rests_memory_ids IS NULL AND EXISTS (SELECT 1 FROM k WHERE k.context_id = c.id AND cognition_private.memory_passed_since_v1(p_user_id, k.id) IS NOT NULL) AS passed
                                 FROM item i WHERE i.context_id = c.id) x
$$;

DROP FUNCTION cognition_private.living_contexts_v1(uuid);
-- The open contexts, holding what may be used now. A replaced fact is followed to what replaced it. earlier: the words that no longer stand, for Reflect alone.
CREATE FUNCTION cognition_private.living_contexts_v1(p_user_id uuid)
RETURNS TABLE (id uuid, name text, description text, updated_at timestamptz, memory_ids uuid[], reading_ids uuid[], thread_ids uuid[], earlier text, changed_at timestamptz)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH raw AS MATERIALIZED (SELECT k.* FROM cognition_private.living_context_links k JOIN cognition_private.living_contexts c ON c.id = k.context_id WHERE k.user_id = p_user_id AND c.state = 'OPEN' AND k.kind <> 'UNIT'),
  l AS MATERIALIZED (
    SELECT r.context_id, r.kind, r.item_id, r.added_at FROM raw r WHERE r.kind <> 'MEMORY' OR NOT EXISTS (SELECT 1 FROM public.memories s WHERE s.id = r.item_id AND s.status = 'SUPERSEDED')
    UNION ALL SELECT r.context_id, r.kind, n.id, r.added_at FROM raw r JOIN public.memories s ON s.id = r.item_id AND s.user_id = p_user_id AND s.status = 'SUPERSEDED'
                CROSS JOIN LATERAL unnest(cognition_private.memories_now_v1(p_user_id, ARRAY[r.item_id])) n(id) WHERE r.kind = 'MEMORY'),
  m AS MATERIALIZED (SELECT v.v AS id, p.set_aside_at FROM cognition_private.servable_memory_ids_v1(p_user_id, ARRAY(SELECT l.item_id FROM l WHERE l.kind = 'MEMORY')) v(v)
                       LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = v.v AND p.user_id = p_user_id),
  bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind IN ('READING', 'THREAD')),
  r AS MATERIALIZED (SELECT h.id FROM public.hypotheses h WHERE h.user_id = p_user_id AND h.id IN (SELECT l.item_id FROM l WHERE l.kind = 'READING')
                        AND h.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK') AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'READING' AND bar.id = h.id)
                        AND NOT cognition_private.reading_withheld_v1(p_user_id, h.id)),
  w AS MATERIALIZED (SELECT * FROM cognition_private.context_words_v1(p_user_id))
  SELECT c.id, CASE WHEN NOT cognition_private.forget_held_v1(p_user_id, 'CONTEXT', c.id, c.created_at) THEN c.name END, /* ISR-01 (0310) */
         CASE WHEN w.standing = 'CURRENT' THEN c.description END, c.updated_at,
         ARRAY(SELECT l.item_id FROM l JOIN m ON m.id = l.item_id WHERE l.context_id = c.id AND l.kind = 'MEMORY' AND m.set_aside_at IS NULL GROUP BY l.item_id ORDER BY max(l.added_at) DESC, l.item_id),
         ARRAY(SELECT l.item_id FROM l JOIN r ON r.id = l.item_id WHERE l.context_id = c.id AND l.kind = 'READING' ORDER BY l.added_at DESC, l.item_id),
         ARRAY(SELECT l.item_id FROM l WHERE l.context_id = c.id AND l.kind = 'THREAD' AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = l.item_id) ORDER BY l.added_at DESC, l.item_id),
         CASE WHEN w.standing = 'CHANGED' THEN c.description END, CASE WHEN w.standing = 'CHANGED' THEN w.changed_at END
    FROM cognition_private.living_contexts c LEFT JOIN w ON w.context_id = c.id WHERE c.user_id = p_user_id AND c.state = 'OPEN'
$$;

SELECT pg_temp.isr01_0311_edit('cognition_private.opening_note_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'   WHERE s.user_id = p_user_id\n', 'to', E'   WHERE s.user_id = p_user_id AND NOT cognition_private.words_held_v1(p_user_id, s.formed_at) /* ISR-01 (0311) */\n'),
  jsonb_build_object('from', $e$(p.ended_at > s.formed_at OR p.set_aside_at > s.formed_at)))$e$, 'to', $e$(p.ended_at > s.formed_at OR p.set_aside_at > s.formed_at))
             AND NOT coalesce(cognition_private.memory_passed_since_v1(p_user_id, v) > s.formed_at, false))$e$),
  jsonb_build_object('from', $e$     -- ISR-01 (0305): the person's words it rests on are still theirs to be used: there, permitted, not barred, no part of them forgotten
     AND (SELECT count(*) FROM public.conversation_units u
           WHERE u.user_id = p_user_id AND u.id = ANY (s.unit_ids) AND u.source_role = 'USER' AND NOT cognition_private.unit_withheld_v1(p_user_id, u.id)
             AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE (b.kind = 'UNIT' AND b.id = u.id) OR (b.kind = 'SESSION' AND b.id = u.session_id))
             AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs ee WHERE ee.evidence_id = u.source_turn_id AND NOT ee.analysis_permitted))$e$,
    'to', $e$     -- ISR-01 (0305, 0311): the messages it rests on, theirs or ANDEEL's, may still be used
     AND (SELECT count(*) FROM cognition_private.usable_unit_ids_v1(p_user_id, s.unit_ids))$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. WHAT A FORGETTING TAKES WITH IT (D6 B; CA-S7-13, -14)
-- ---------------------------------------------------------------------------------------------------------------------
-- Everything Luna wrote, as before 0311; the name of a context that held the forgotten fact, under any of its wordings.
SELECT pg_temp.isr01_0311_edit('cognition_private.erase_derived_words_v1(uuid, uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'     SET description = NULL,\n', 'to', E'     SET description = NULL, rests_memory_ids = NULL, rests_over_ids = NULL, rests_reading_ids = NULL, rests_thread_ids = NULL, rests_unit_ids = NULL, seen_unit_ids = NULL,\n'),
  jsonb_build_object('from', $e$l.kind = 'MEMORY' AND l.item_id = p_memory_id) THEN NULL$e$, 'to', $e$l.kind = 'MEMORY' AND (l.item_id = p_memory_id OR l.item_id = ANY (cognition_private.memory_chains_v1(p_user_id, ARRAY[p_memory_id])))) THEN NULL$e$),
  jsonb_build_object('from', $e$l.user_id = p_user_id AND l.kind = 'MEMORY' AND l.item_id = p_memory_id;$e$, 'to', $e$l.user_id = p_user_id AND l.kind = 'MEMORY' AND (l.item_id = p_memory_id OR l.item_id = ANY (cognition_private.memory_chains_v1(p_user_id, ARRAY[p_memory_id])));$e$),
  jsonb_build_object('from', 'SET about = NULL WHERE i.user_id', 'to', 'SET about = NULL, seen_unit_ids = NULL WHERE i.user_id')));

-- Whether a text could have come from what a deletion took: it has no record of what it rests on; or it was there when the deletion was asked for;
-- or it rests on something the deletion reaches; or a message it marks was before Luna when she wrote it.
CREATE FUNCTION cognition_private.words_touched_v1(p_user_id uuid, p_run_ids uuid[], p_unit_ids uuid[], p_asked_at timestamptz, p_written_at timestamptz,
  p_memory_ids uuid[], p_reading_ids uuid[], p_thread_ids uuid[], p_rests_unit_ids uuid[], p_seen_unit_ids uuid[]) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_seen_unit_ids IS NULL OR p_written_at IS NULL OR p_written_at <= p_asked_at OR p_seen_unit_ids && p_unit_ids OR coalesce(p_rests_unit_ids && p_unit_ids, false)
      OR EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s WHERE s.run_id = ANY (p_run_ids)
                  AND ((s.kind = 'MEMORY' AND s.id = ANY (coalesce(p_memory_ids, '{}'))) OR (s.kind IN ('READING', 'READING_KEPT') AND s.id = ANY (coalesce(p_reading_ids, '{}'))) OR (s.kind = 'THREAD' AND s.id = ANY (coalesce(p_thread_ids, '{}')))
                       OR (s.kind = 'UNIT_MARK' AND (s.id = ANY (p_seen_unit_ids) OR s.id = ANY (coalesce(p_rests_unit_ids, '{}'))))))
      -- (a Reading kept on other support was formed from it all the same)
      OR EXISTS (SELECT 1 FROM public.hypotheses h CROSS JOIN LATERAL unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) l(link)
                   JOIN cognition_private.erasure_run_subjects s ON s.run_id = ANY (p_run_ids) AND s.kind = 'MEMORY' AND s.id = public.personal_evidence_memory_id_v1(l.link)
                  WHERE h.user_id = p_user_id AND h.id = ANY (coalesce(p_reading_ids, '{}')))
$$;
CREATE FUNCTION cognition_private.erase_touched_words_v1(p_user_id uuid, p_run_ids uuid[], p_unit_ids uuid[], p_asked_at timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM cognition_private.opening_notes n WHERE n.user_id = p_user_id
     AND cognition_private.words_touched_v1(p_user_id, p_run_ids, p_unit_ids, p_asked_at, n.formed_at, n.memory_ids, n.reading_ids, NULL, n.unit_ids, n.seen_unit_ids);
  DELETE FROM cognition_private.living_context_versions v WHERE v.user_id = p_user_id
     AND cognition_private.words_touched_v1(p_user_id, p_run_ids, p_unit_ids, p_asked_at, v.written_at, v.rests_memory_ids, v.rests_reading_ids, v.rests_thread_ids, v.rests_unit_ids, v.seen_unit_ids);
  -- (a context made since goes nameless with its words)
  UPDATE cognition_private.living_contexts c SET description = NULL, name = CASE WHEN c.created_at > p_asked_at THEN NULL ELSE c.name END,
         rests_memory_ids = NULL, rests_over_ids = NULL, rests_reading_ids = NULL, rests_thread_ids = NULL, rests_unit_ids = NULL, seen_unit_ids = NULL
   WHERE c.user_id = p_user_id AND c.description IS NOT NULL
     AND cognition_private.words_touched_v1(p_user_id, p_run_ids, p_unit_ids, p_asked_at, c.updated_at, c.rests_memory_ids, c.rests_reading_ids, c.rests_thread_ids, c.rests_unit_ids, c.seen_unit_ids);
  UPDATE cognition_private.reflections r SET topics = NULL WHERE r.user_id = p_user_id AND r.topics IS NOT NULL
     AND cognition_private.words_touched_v1(p_user_id, p_run_ids, p_unit_ids, p_asked_at, r.completed_at, NULL, NULL, NULL, NULL, r.seen_unit_ids);
  UPDATE cognition_private.initiatives i SET about = NULL, seen_unit_ids = NULL WHERE i.user_id = p_user_id AND i.about IS NOT NULL
     AND cognition_private.words_touched_v1(p_user_id, p_run_ids, p_unit_ids, p_asked_at, i.formed_at, i.memory_ids, i.reading_ids, NULL, i.unit_ids, i.seen_unit_ids);
  PERFORM cognition_private.withdraw_initiatives_v1(p_user_id, 'SOURCE_LOST', false);
END$$;
CREATE OR REPLACE FUNCTION cognition_private.erase_derived_words_trigger_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_runs uuid[];
  v_asked timestamptz;
BEGIN
  IF TG_TABLE_NAME = 'suppression_marks' THEN
    IF NEW.subject_kind IN ('UNIT', 'EMERGING_FOCUS') THEN
      -- The mark a deletion under way leaves on a message (0237 step 0): what was there when it was asked for was erased then.
      SELECT pg_catalog.array_agg(r.id), max(r.requested_at) INTO v_runs, v_asked FROM cognition_private.erasure_runs r
       WHERE r.user_id = NEW.user_id AND r.command_id = NEW.command_id AND r.origin = 'OWNER_DELETION' AND r.state = 'EXPANDED';
    END IF;
    IF v_runs IS NOT NULL THEN
      PERFORM cognition_private.erase_touched_words_v1(NEW.user_id, v_runs, CASE WHEN NEW.subject_kind = 'UNIT' THEN ARRAY[NEW.subject_id] ELSE '{}'::uuid[] END, v_asked);
    ELSE
      PERFORM cognition_private.erase_derived_words_v1(NEW.user_id, CASE WHEN NEW.subject_kind = 'MEMORY' THEN NEW.subject_id END);
    END IF;
    RETURN NULL;
  END IF;
  -- A confirmed forgetting (0297, 0310). Found, or not all of it read: everything goes. Being looked for, or all read and nothing found: only what
  -- has no record of what it rests on; the rest is held back meanwhile (words_held_v1), and given again when nothing was found.
  IF NEW.found IS TRUE OR (NEW.named_at IS NOT NULL AND (NEW.found IS NULL OR NEW.unread_session_ids <> '{}'
       OR EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = NEW.id AND e.whole))) THEN
    PERFORM cognition_private.erase_derived_words_v1(NEW.user_id, NULL);
  ELSE
    PERFORM cognition_private.erase_touched_words_v1(NEW.user_id, '{}', '{}', '-infinity');
  END IF;
  RETURN NULL;
END$$;
DROP TRIGGER forget_scopes_erase_derived_words ON cognition_private.forget_scopes;
CREATE TRIGGER forget_scopes_erase_derived_words AFTER INSERT OR UPDATE OF state, named_at ON cognition_private.forget_scopes
  FOR EACH ROW WHEN (NEW.state = 'CONFIRMED') EXECUTE FUNCTION cognition_private.erase_derived_words_trigger_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. REFLECT
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0311_edit('public.server_claim_reflection_v1(integer, integer, integer, integer, integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'  v_first timestamptz;\n', 'to', E'  v_first timestamptz;\n  v_before uuid[];\n'),
  -- (proposals written before a forgetting whose words are still looked for wait with everything else she wrote)
  jsonb_build_object('from', 'WHERE r.topics IS NOT NULL AND r.lease_until <= pg_catalog.clock_timestamp()', 'to',
    'WHERE r.topics IS NOT NULL AND r.lease_until <= pg_catalog.clock_timestamp() AND NOT cognition_private.words_held_v1(r.user_id, r.completed_at)'),
  jsonb_build_object('from', E'    CONTINUE WHEN NOT FOUND;\n    RETURN jsonb_build_object(''kind'', ''STRETCH''', 'to', $e$    CONTINUE WHEN NOT FOUND;
    v_before := ARRAY(SELECT x.id FROM public.conversation_turns x WHERE x.session_id = v_row.session_id AND x.status <> 'CANCELLED' AND x.content <> '' AND x.created_at < v_first
                         AND x.role IN ('USER', 'ASSISTANT') AND NOT x.id = ANY (v_all) ORDER BY x.created_at DESC, x.id DESC LIMIT 4);
    -- ISR-01 (0311): the message parts put before Luna; whatever she writes now can have come from any of them.
    UPDATE cognition_private.reflections r SET seen_unit_ids = ARRAY(SELECT u.id FROM public.conversation_units u WHERE u.user_id = v_row.user_id AND NOT cognition_private.unit_withheld_v1(v_row.user_id, u.id)
             AND u.source_turn_id IN (SELECT i FROM unnest(v_all || v_before) i UNION
               SELECT o.turn_id FROM public.conversation_turns t CROSS JOIN LATERAL cognition_private.openings_between_v1(t.session_id, cognition_private.message_beside_v1(t.id, false), t.created_at) o WHERE t.id = ANY (v_turns)))
     WHERE r.id = v_row.id;
    RETURN jsonb_build_object('kind', 'STRETCH'$e$),
  jsonb_build_object('from', $e$coalesce(array_agg(b.id), '{}')) FROM (
                   SELECT x.id FROM public.conversation_turns x WHERE x.session_id = v_row.session_id AND x.status <> 'CANCELLED' AND x.content <> '' AND x.created_at < v_first
                      AND x.role IN ('USER', 'ASSISTANT') AND NOT x.id = ANY (v_all) ORDER BY x.created_at DESC, x.id DESC LIMIT 4) b));$e$,
    'to', $e$v_before)));$e$)));

SELECT pg_temp.isr01_0311_edit('public.server_reflection_material_v1(uuid, integer, text[], integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'  v_item record;\n', 'to', E'  v_item record;\n  v_zone text;\n  v_touched uuid[];\n'),
  jsonb_build_object('from', $e$  v_threads := ARRAY(SELECT DISTINCT x.thread_id$e$, 'to', $e$  v_zone := coalesce(cognition_private.person_zone_v1(v_row.user_id), 'UTC');
  v_threads := ARRAY(SELECT DISTINCT x.thread_id$e$),
  jsonb_build_object('from', $e$m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
       AND m.type NOT IN$e$, 'to', $e$m.status = 'ACTIVE'
       -- ISR-01 (0311): what has passed comes when the stretch is about it, never to fill the room.
       AND (cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) IS NULL OR m.id = ANY (v_review) OR m.id = ANY (v_given) OR w.n > 0
            OR EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = ANY (v_contexts) AND l.kind = 'MEMORY' AND l.item_id = m.id))
       AND m.type NOT IN$e$),
  jsonb_build_object('from', $e$AND m.id = ANY (v_servable) ORDER BY m.created_at, m.id LIMIT 4);$e$, 'to', $e$AND cognition_private.memory_passed_since_v1(v_row.user_id, m.id) IS NULL
       AND m.id = ANY (v_servable) ORDER BY m.created_at, m.id LIMIT 4);
  -- The items the stretch is about: for these also the words they took the place of, one step back.
  v_touched := ARRAY(SELECT m.id FROM public.memories m WHERE m.id = ANY (v_known) AND (m.id = ANY (v_given)
       OR EXISTS (SELECT 1 FROM public.memory_retrieval_terms t WHERE t.memory_id = m.id AND t.user_id = m.user_id AND t.term = ANY (coalesce(p_terms, '{}')))
       OR EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = ANY (v_contexts) AND l.kind = 'MEMORY' AND l.item_id = m.id)));$e$),
  jsonb_build_object('from', $e$'ended', p.ended_at IS NOT NULL, 'pending', p.pending_state,
                 'said', to_char(coalesce(p.last_stated_at, m.created_at) AT TIME ZONE coalesce(cognition_private.person_zone_v1(v_row.user_id), 'UTC'), 'YYYY-MM-DD'), 'source', m.source,$e$,
    'to', $e$'ended', p.ended_at IS NOT NULL, 'pending', p.pending_state,
                 'said', to_char(coalesce(p.last_stated_at, CASE WHEN q.origin_turn_id IS NOT NULL THEN q.origin_at END) AT TIME ZONE v_zone, 'YYYY-MM-DD'), 'first', to_char(CASE WHEN m.supersedes_memory_id IS NOT NULL THEN cognition_private.first_said_at_v1(v_row.user_id, m.id) WHEN q.origin_turn_id IS NOT NULL THEN q.origin_at END AT TIME ZONE v_zone, 'YYYY-MM-DD'),
                 'endLearned', to_char(p.ended_at AT TIME ZONE v_zone, 'YYYY-MM-DD'), 'passed', p.ended_at IS NULL AND cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) IS NOT NULL,
                 'before', CASE WHEN m.supersedes_memory_id IS NOT NULL AND m.id = ANY (v_touched) THEN cognition_private.words_before_v1(v_row.user_id, m.id, v_zone) END, 'source', m.source,$e$),
  jsonb_build_object('from', $e$'originTurnId', (SELECT o.origin_turn_id FROM public.memory_source_origin_v1(v_row.user_id, m.id) o),$e$, 'to', $e$'originTurnId', q.origin_turn_id,$e$),
  jsonb_build_object('from', $e$LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id AND l.user_id = m.user_id),
    'readings'$e$, 'to', $e$LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id AND l.user_id = m.user_id
               CROSS JOIN LATERAL public.memory_source_origin_v1(v_row.user_id, m.id) q),
    'readings'$e$),
  jsonb_build_object('from', $e$SELECT y.*, row_number() OVER ($e$, 'to', $e$SELECT y.*, (y.id = ANY (v_contexts) OR y.memory_ids && v_touched) AS about, row_number() OVER ($e$),
  jsonb_build_object('from', $e$'described', c.description IS NOT NULL, 'touched', c.id = ANY (v_contexts),$e$, 'to', $e$'described', c.description IS NOT NULL, 'touched', c.id = ANY (v_contexts),
                    'earlier', CASE WHEN c.about AND c.running <= p_token_budget / 2 THEN c.earlier END,
                    'changedOn', CASE WHEN c.about AND c.earlier IS NOT NULL THEN to_char(c.changed_at AT TIME ZONE v_zone, 'YYYY-MM-DD') END,$e$),
  jsonb_build_object('from', $e$estimated_item_tokens_v1(coalesce(x.description, '')))$e$, 'to', $e$estimated_item_tokens_v1(coalesce(x.description, CASE WHEN x.about THEN x.earlier END, '')))$e$)));
-- The words an item took the place of, one step back, while nothing of them was forgotten, deleted, withheld or turned off.
CREATE FUNCTION cognition_private.words_before_v1(p_user_id uuid, p_memory_id uuid, p_zone text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object('content', b.content, 'said', to_char(coalesce(p.last_stated_at, o.origin_at) AT TIME ZONE p_zone, 'YYYY-MM-DD'), 'until', to_char(n.origin_at AT TIME ZONE p_zone, 'YYYY-MM-DD'))
    FROM public.memories m JOIN public.memories b ON b.id = m.supersedes_memory_id AND b.user_id = m.user_id AND b.status = 'SUPERSEDED'
    LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = b.id AND p.user_id = b.user_id
    CROSS JOIN LATERAL public.memory_source_origin_v1(p_user_id, b.id) o CROSS JOIN LATERAL public.memory_source_origin_v1(p_user_id, m.id) n
   WHERE m.id = p_memory_id AND m.user_id = p_user_id AND o.origin_turn_id IS NOT NULL AND n.origin_turn_id IS NOT NULL
     AND NOT b.id = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[])
     AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) x WHERE x.kind = 'MEMORY' AND x.id = b.id)
$$;

DROP FUNCTION cognition_private.apply_living_contexts_v1(uuid, jsonb);
CREATE FUNCTION cognition_private.apply_living_contexts_v1(p_user_id uuid, p_contexts jsonb, p_seen_unit_ids uuid[] DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  e jsonb;
  v_id uuid;
  v_from uuid;
BEGIN
  FOR e IN SELECT x FROM jsonb_array_elements(p_contexts) x LOOP
    v_id := (e ->> 'id')::uuid;
    IF (e ->> 'created')::boolean THEN
      CONTINUE WHEN (e ->> 'name') IS NULL;
      INSERT INTO cognition_private.living_contexts (id, user_id, name, description) VALUES (v_id, p_user_id, e ->> 'name', e ->> 'description');
    ELSE
      PERFORM 1 FROM cognition_private.living_contexts c WHERE c.id = v_id AND c.user_id = p_user_id AND c.state = 'OPEN' FOR UPDATE;
      CONTINUE WHEN NOT FOUND;
      INSERT INTO cognition_private.living_context_versions (context_id, user_id, version, name, description, state, rests_memory_ids, rests_reading_ids, rests_thread_ids, rests_unit_ids, seen_unit_ids, written_at)
        SELECT c.id, c.user_id, c.version, c.name, c.description, c.state, c.rests_memory_ids, c.rests_reading_ids, c.rests_thread_ids, c.rests_unit_ids, c.seen_unit_ids, c.updated_at
          FROM cognition_private.living_contexts c WHERE c.id = v_id;
      UPDATE cognition_private.living_contexts c SET name = coalesce(e ->> 'name', c.name), description = coalesce(e ->> 'description', c.description), version = c.version + 1,
             state = CASE WHEN (e ->> 'closed')::boolean THEN 'CLOSED' ELSE 'OPEN' END,
             -- a new description is written over what it rests on now; without one the old one keeps its date, and what it rested on
             updated_at = CASE WHEN (e ->> 'description') IS NOT NULL THEN pg_catalog.clock_timestamp() ELSE c.updated_at END
       WHERE c.id = v_id;
    END IF;
    -- Joined: what the other held together is held here from now on.
    FOR v_from IN SELECT (j #>> '{}')::uuid FROM jsonb_array_elements(e -> 'joins') j LOOP
      CONTINUE WHEN v_from = v_id OR NOT EXISTS (SELECT 1 FROM cognition_private.living_contexts c WHERE c.id = v_from AND c.user_id = p_user_id AND c.state = 'OPEN');
      INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id, added_at)
        SELECT v_id, l.user_id, l.kind, l.item_id, l.added_at FROM cognition_private.living_context_links l WHERE l.context_id = v_from ON CONFLICT DO NOTHING;
      DELETE FROM cognition_private.living_context_links l WHERE l.context_id = v_from;
      UPDATE cognition_private.living_contexts c SET state = 'CLOSED', version = c.version + 1 WHERE c.id = v_from;
    END LOOP;
    -- A link to a fact that was replaced follows it, before anything is taken off or put on.
    INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id, added_at)
      SELECT v_id, p_user_id, 'MEMORY', n.id, l.added_at FROM cognition_private.living_context_links l JOIN public.memories s ON s.id = l.item_id AND s.user_id = p_user_id AND s.status = 'SUPERSEDED'
        CROSS JOIN LATERAL unnest(cognition_private.memories_now_v1(p_user_id, ARRAY[l.item_id])) n(id) WHERE l.context_id = v_id AND l.kind = 'MEMORY' ON CONFLICT DO NOTHING;
    DELETE FROM cognition_private.living_context_links l USING public.memories s WHERE l.context_id = v_id AND l.kind = 'MEMORY' AND s.id = l.item_id AND s.user_id = p_user_id AND s.status = 'SUPERSEDED';
    DELETE FROM cognition_private.living_context_links l USING jsonb_array_elements(e -> 'remove') r
     WHERE l.context_id = v_id AND l.kind = r ->> 'kind' AND l.item_id = (r ->> 'id')::uuid;
    INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id)
    SELECT DISTINCT v_id, p_user_id, a ->> 'kind', (a ->> 'id')::uuid FROM jsonb_array_elements(e -> 'add') a
     WHERE CASE a ->> 'kind'
             WHEN 'MEMORY' THEN EXISTS (SELECT 1 FROM cognition_private.servable_memory_ids_v1(p_user_id, ARRAY[(a ->> 'id')::uuid]))
             WHEN 'READING' THEN EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = (a ->> 'id')::uuid AND h.user_id = p_user_id)
             WHEN 'THREAD' THEN EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = (a ->> 'id')::uuid AND t.user_id = p_user_id)
             WHEN 'UNIT' THEN EXISTS (SELECT 1 FROM cognition_private.usable_unit_ids_v1(p_user_id, ARRAY[(a ->> 'id')::uuid])) ELSE false END
    ON CONFLICT DO NOTHING;
    -- A context rests on something, or it is not one.
    IF (e ->> 'created')::boolean AND NOT EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = v_id) THEN
      DELETE FROM cognition_private.living_contexts c WHERE c.id = v_id;
    ELSIF (e ->> 'description') IS NOT NULL THEN
      -- What these words were written from: what the context holds at this moment and may be used.
      UPDATE cognition_private.living_contexts c SET seen_unit_ids = p_seen_unit_ids,
             rests_memory_ids = ARRAY(SELECT s FROM cognition_private.servable_memory_ids_v1(p_user_id, ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = v_id AND l.kind = 'MEMORY')) s ORDER BY s),
             rests_reading_ids = ARRAY(SELECT h.id FROM public.hypotheses h JOIN cognition_private.living_context_links l ON l.context_id = v_id AND l.kind = 'READING' AND l.item_id = h.id
                                        WHERE h.user_id = p_user_id AND h.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK') AND NOT cognition_private.reading_barred_v1(p_user_id, h.id) AND NOT cognition_private.reading_withheld_v1(p_user_id, h.id) ORDER BY h.id),
             rests_thread_ids = ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = v_id AND l.kind = 'THREAD' AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', l.item_id) ORDER BY 1),
             rests_unit_ids = ARRAY(SELECT u FROM cognition_private.usable_unit_ids_v1(p_user_id, ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = v_id AND l.kind = 'UNIT')) u ORDER BY u)
       WHERE c.id = v_id;
      UPDATE cognition_private.living_contexts c SET rests_over_ids = ARRAY(SELECT p.memory_id FROM public.memory_retrieval_profiles p JOIN public.memories m ON m.id = p.memory_id AND m.user_id = p.user_id
               WHERE p.user_id = p_user_id AND p.memory_id = ANY (c.rests_memory_ids) AND (p.ended_at IS NOT NULL OR cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) IS NOT NULL) ORDER BY 1) WHERE c.id = v_id;
    END IF;
  END LOOP;
END$$;

-- The messages that were before Luna, with those behind her own earlier words that she was given: while a deletion is not finished, its late marks
-- must still find what came from them at second hand. NULL (no record) stays NULL. Without one under way, only the stretch itself.
CREATE FUNCTION cognition_private.reflection_seen_units_v1(p_user_id uuid, p_seen_unit_ids uuid[]) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH w AS (SELECT n.seen_unit_ids AS seen FROM cognition_private.opening_notes n WHERE n.user_id = p_user_id
             UNION ALL SELECT c.seen_unit_ids FROM cognition_private.living_contexts c WHERE c.user_id = p_user_id AND c.state = 'OPEN' AND c.description IS NOT NULL
             UNION ALL SELECT i.seen_unit_ids FROM cognition_private.initiatives i WHERE i.user_id = p_user_id AND i.about IS NOT NULL AND i.state IN ('WAITING', 'CLAIMED', 'LAPSED'))
  SELECT CASE WHEN p_seen_unit_ids IS NULL THEN NULL
              WHEN NOT EXISTS (SELECT 1 FROM cognition_private.erasure_runs r WHERE r.user_id = p_user_id AND r.state IN ('PENDING', 'EXPANDED')) THEN p_seen_unit_ids
              WHEN EXISTS (SELECT 1 FROM w WHERE w.seen IS NULL) THEN NULL
              ELSE ARRAY(SELECT x FROM unnest(p_seen_unit_ids) x UNION SELECT y FROM w, unnest(w.seen) y) END
$$;

SELECT pg_temp.isr01_0311_edit('public.server_complete_reflection_v1(uuid, integer, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'  v_exec public.post_response_intelligence_executions;\n', 'to', E'  v_exec public.post_response_intelligence_executions;\n  v_seen uuid[];\n  v_left integer;\n'),
  -- ISR-01 (0311): something was deleted while she thought, or a message she was given was marked: thought over again.
  jsonb_build_object('from', E'f WHERE f.created_at > v_row.claimed_at) THEN\n', 'to', $e$f WHERE f.created_at > v_row.claimed_at)
     OR EXISTS (SELECT 1 FROM cognition_private.suppression_marks k WHERE k.user_id = v_row.user_id AND k.marked_at > v_row.claimed_at
                 AND (k.subject_kind IN ('MEMORY', 'READING', 'THREAD', 'SESSION') OR (k.subject_kind = 'UNIT' AND (v_row.seen_unit_ids IS NULL OR k.subject_id = ANY (v_row.seen_unit_ids))))) THEN
$e$),
  jsonb_build_object('from', E'    PERFORM cognition_private.learn_turn_v1(v_row.user_id, (e ->> ''turnId'')::uuid, e -> ''command'');\n  END LOOP;\n', 'to',
    $e$    PERFORM cognition_private.learn_turn_v1(v_row.user_id, (e ->> 'turnId')::uuid, e -> 'command');
  END LOOP;
  -- A correction that was not carried out is counted. (One that a compound's own fact takes along has its disposition.)
  SELECT count(*) INTO v_left FROM jsonb_array_elements(p_learned) x
    CROSS JOIN LATERAL unnest(cognition_private.command_texts_v1(x -> 'command', 'p_correct_memory_ids')::uuid[], cognition_private.command_texts_v1(x -> 'command', 'p_correct_new_ids')::uuid[]) k(old_id, new_id)
   WHERE NOT EXISTS (SELECT 1 FROM public.memories m WHERE m.id = k.new_id AND m.user_id = v_row.user_id)
     AND NOT EXISTS (SELECT 1 FROM public.memory_compound_dispositions d WHERE d.compound_memory_id = k.old_id AND d.user_id = v_row.user_id);
  v_seen := cognition_private.reflection_seen_units_v1(v_row.user_id, v_row.seen_unit_ids);
$e$),
  jsonb_build_object('from', 'PERFORM cognition_private.apply_living_contexts_v1(v_row.user_id, p_contexts);', 'to', 'PERFORM cognition_private.apply_living_contexts_v1(v_row.user_id, p_contexts, v_seen);'),
  jsonb_build_object('from', '(user_id, position, sentence, memory_ids, reading_ids, unit_ids)', 'to', '(user_id, position, sentence, memory_ids, reading_ids, unit_ids, seen_unit_ids)'),
  jsonb_build_object('from', $e$coalesce(x.e -> 'unitIds', '[]'::jsonb)) i)$e$, 'to', $e$coalesce(x.e -> 'unitIds', '[]'::jsonb)) i), v_seen$e$),
  jsonb_build_object('from', 'PERFORM cognition_private.apply_come_back_v1(v_row.user_id, p_come_back);', 'to', 'PERFORM cognition_private.apply_come_back_v1(v_row.user_id, p_come_back, v_seen);'),
  jsonb_build_object('from', E'         topics = CASE WHEN', 'to', E'         seen_unit_ids = v_seen, corrections_left = v_left,\n         topics = CASE WHEN'),
  jsonb_build_object('from', $e$  RETURN 'COMPLETED';$e$, 'to', $e$  RETURN CASE WHEN v_left > 0 THEN 'COMPLETED_CORRECTION_LEFT' ELSE 'COMPLETED' END;$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. WHAT SHE MEANS TO COME BACK TO: A DAY OR AN HOUR (INTEL-50)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.shown_moment_v1(p_at timestamp, p_day boolean) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT to_char(p_at, CASE WHEN p_day THEN 'YYYY-MM-DD' ELSE 'YYYY-MM-DD"T"HH24:MI' END) $$;
DO $$
DECLARE v_text text := replace(pg_get_functiondef('cognition_private.apply_come_back_v1(uuid, jsonb)'::regprocedure), E'\r', '');
BEGIN
  DROP FUNCTION cognition_private.apply_come_back_v1(uuid, jsonb);
  EXECUTE replace(v_text, '(p_user_id uuid, p_come_back jsonb)', '(p_user_id uuid, p_come_back jsonb, p_seen_unit_ids uuid[] DEFAULT NULL)');
END$$;
SELECT pg_temp.isr01_0311_edit('cognition_private.apply_come_back_v1(uuid, jsonb, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'context_ids, from_local, until_local, from_at, until_at, next_at)', 'to', 'context_ids, from_local, until_local, from_at, until_at, next_at, from_day, until_day, seen_unit_ids)'),
  jsonb_build_object('from', 'v_context, v_from, v_until, v_from AT TIME ZONE v_zone, v_until AT TIME ZONE v_zone, v_from AT TIME ZONE v_zone);', 'to',
    $e$v_context, v_from, v_until, v_from AT TIME ZONE v_zone, v_until AT TIME ZONE v_zone, v_from AT TIME ZONE v_zone,
              length(e ->> 'from') = 10, length(e ->> 'until') = 10, p_seen_unit_ids);$e$),
  jsonb_build_object('from', 'context_ids = v_context,', 'to', $e$context_ids = v_context,
             from_day = CASE WHEN (e ->> 'from') IS NULL THEN i.from_day ELSE length(e ->> 'from') = 10 END, until_day = CASE WHEN (e ->> 'until') IS NULL THEN i.until_day ELSE length(e ->> 'until') = 10 END,
             seen_unit_ids = CASE WHEN (e ->> 'about') IS NULL THEN i.seen_unit_ids ELSE p_seen_unit_ids END,$e$)));
SELECT pg_temp.isr01_0311_edit('cognition_private.reflection_come_back_v1(uuid, uuid, uuid[], uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$to_char(i.from_local, 'YYYY-MM-DD"T"HH24:MI')$e$, 'to', 'cognition_private.shown_moment_v1(i.from_local, i.from_day)'),
  jsonb_build_object('from', $e$to_char(i.until_local, 'YYYY-MM-DD"T"HH24:MI')$e$, 'to', 'cognition_private.shown_moment_v1(i.until_local, i.until_day)'),
  jsonb_build_object('from', $e$WHERE i.user_id = p_user_id AND (i.state IN$e$, 'to', $e$WHERE i.user_id = p_user_id AND NOT cognition_private.initiative_held_v1(i) AND (i.state IN$e$)));
SELECT pg_temp.isr01_0311_edit('public.server_initiative_material_v1(uuid, integer, text[], integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$to_char(v_row.from_local, 'YYYY-MM-DD"T"HH24:MI')$e$, 'to', 'cognition_private.shown_moment_v1(v_row.from_local, v_row.from_day)'),
  jsonb_build_object('from', $e$to_char(v_row.until_local, 'YYYY-MM-DD"T"HH24:MI')$e$, 'to', 'cognition_private.shown_moment_v1(v_row.until_local, v_row.until_day)'),
  jsonb_build_object('from', $e$ AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)$e$, 'to', ''),
  jsonb_build_object('from', $e$'said', to_char(coalesce(f.last_stated_at, m.created_at) AT TIME ZONE v_zone, 'YYYY-MM-DD'), 'since'$e$, 'to',
    $e$'said', to_char(coalesce(f.last_stated_at, CASE WHEN q.origin_turn_id IS NOT NULL THEN q.origin_at END) AT TIME ZONE v_zone, 'YYYY-MM-DD'), 'first', to_char(CASE WHEN m.supersedes_memory_id IS NOT NULL THEN cognition_private.first_said_at_v1(v_row.user_id, m.id) WHEN q.origin_turn_id IS NOT NULL THEN q.origin_at END AT TIME ZONE v_zone, 'YYYY-MM-DD'),
                  'endLearned', to_char(f.ended_at AT TIME ZONE v_zone, 'YYYY-MM-DD'), 'passed', f.ended_at IS NULL AND cognition_private.passed_since_v1(m.expires_at, f.passed_at, f.last_stated_at) IS NOT NULL, 'since'$e$),
  jsonb_build_object('from', $e$ON l.memory_id = m.id AND l.user_id = m.user_id
               WHERE m.user_id = v_row.user_id AND m.id = ANY (v_rests || v_known))$e$, 'to', $e$ON l.memory_id = m.id AND l.user_id = m.user_id
                CROSS JOIN LATERAL public.memory_source_origin_v1(v_row.user_id, m.id) q
               WHERE m.user_id = v_row.user_id AND m.id = ANY (v_rests || v_known))$e$)));

SELECT pg_temp.isr01_0311_edit('public.server_complete_initiative_v1(uuid, integer, jsonb)'::regprocedure, jsonb_build_array(jsonb_build_object(
  'from', 'from_local = v_from, until_local = v_until,', 'to', $e$from_local = v_from, until_local = v_until, from_day = length(p_verdict ->> 'from') = 10, until_day = length(p_verdict ->> 'until') = 10,$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. REPLY (D2, D3, D4)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0311_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'    pg_catalog.cardinality(v_memories)::text,\n', 'to', E'    pg_catalog.cardinality(v_memories)::text,\n    (SELECT count(*)::text FROM public.memories m WHERE m.user_id = p_user_id AND m.expires_at <= CURRENT_TIMESTAMP),\n'),
  -- What has passed is given when the search finds it: it is not ranked as near, not standing knowledge, not under a key.
  jsonb_build_object('from', $e$s.set_aside_at IS NOT NULL)), -- ISR-01 (0305)$e$, 'to', $e$s.set_aside_at IS NOT NULL)
              AND NOT EXISTS (SELECT 1 FROM public.memories x LEFT JOIN public.memory_retrieval_profiles z ON z.memory_id = x.id AND z.user_id = x.user_id
                               WHERE x.id = i AND x.user_id = p_user_id AND cognition_private.passed_since_v1(x.expires_at, z.passed_at, z.last_stated_at) IS NOT NULL)), -- ISR-01 (0305, 0311)$e$),
  jsonb_build_object('from', $e$= 'CORE' AND p.ended_at IS NULL$e$, 'to', $e$= 'CORE' AND p.ended_at IS NULL AND cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) IS NULL$e$),
  jsonb_build_object('from', $e$                         AND p.ended_at IS NULL AND p.temporal IS DISTINCT FROM 'PAST'
                       ORDER BY$e$, 'to', $e$                         AND p.ended_at IS NULL AND p.temporal IS DISTINCT FROM 'PAST' AND cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) IS NULL
                       ORDER BY$e$),
  jsonb_build_object('from', $e$                                     AND p.ended_at IS NULL AND p.temporal IS DISTINCT FROM 'PAST'
$e$, 'to', $e$                                     AND p.ended_at IS NULL AND p.temporal IS DISTINCT FROM 'PAST' AND cognition_private.memory_passed_since_v1(p_user_id, k.memory_id) IS NULL
$e$),
  jsonb_build_object('from', 'p.pending_closed_at, coalesce(p.last_stated_at, m.created_at) AS stated', 'to',
    'p.pending_closed_at, coalesce(p.last_stated_at, m.created_at) AS stated, p.last_stated_at, m.supersedes_memory_id AS over_id, CASE WHEN p.ended_at IS NULL THEN cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) END AS passed'),
  jsonb_build_object('from', $e$k.temporal = 'CURRENT' AND k.ended_at IS NULL GROUP BY$e$, 'to', $e$k.temporal = 'CURRENT' AND k.ended_at IS NULL AND k.passed IS NULL GROUP BY$e$),
  jsonb_build_object('from', 'k.pending_closed_at, k.expires_at)),', 'to', 'k.pending_closed_at, k.expires_at, k.passed)),'),
  jsonb_build_object('from', $e$'lastStatedAt', k.stated,$e$, 'to', $e$'lastStatedAt', coalesce(k.last_stated_at, CASE WHEN q.origin_turn_id IS NOT NULL THEN q.origin_at END), 'firstSaidAt', CASE WHEN k.over_id IS NOT NULL THEN cognition_private.first_said_at_v1(p_user_id, k.id) WHEN q.origin_turn_id IS NOT NULL THEN q.origin_at END,
               'endedAt', k.ended_at, 'passed', k.passed IS NOT NULL, 'before', CASE WHEN k.over_id IS NOT NULL AND (k.id = ANY (v_found) OR k.id = ANY (p_retained_ids)) THEN cognition_private.words_before_v1(p_user_id, k.id, coalesce(cognition_private.person_zone_v1(p_user_id), 'UTC')) END,$e$),
  jsonb_build_object('from', 'FROM known k JOIN wanted w ON w.id = k.id', 'to', 'FROM known k JOIN wanted w ON w.id = k.id CROSS JOIN LATERAL public.memory_source_origin_v1(p_user_id, k.id) q')))
  FROM pg_catalog.pg_proc p WHERE p.proname = 'server_personal_reply_knowledge_v1';

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. WHO MAY CALL
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure::text AS f FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'cognition_private' AND p.proname IN ('passed_since_v1', 'memory_passed_since_v1', 'first_said_at_v1', 'present_memory_ids_v1', 'carry_passed_v1', 'memory_open_to_turn_v1', 'usable_unit_ids_v1',
                    'words_held_v1', 'context_words_v1', 'living_contexts_v1', 'words_touched_v1', 'erase_touched_words_v1', 'words_before_v1', 'apply_living_contexts_v1', 'reflection_seen_units_v1', 'shown_moment_v1',
                    'apply_come_back_v1', 'erase_derived_words_trigger_v1') LOOP
    EXECUTE pg_catalog.format('ALTER FUNCTION %s OWNER TO postgres', r.f);
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', r.f);
  END LOOP;
END$$;

NOTIFY pgrst, 'reload schema';
