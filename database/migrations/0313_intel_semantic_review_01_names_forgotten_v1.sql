-- 0313 - QAN-BL-INTEL-47, the correction of a name (PO authorization of 2026-12-26, section 6; local). It stands alone: nothing of Stage 7's
-- refinement is in it, and it can be adopted without it.
--
-- THE DEFECT. Luna gives a part of the person's life a name. A deleted CONVERSATION erased the descriptions she wrote, and left the name: only a
-- single deleted fact took the name with it. A name written from what was deleted was therefore given to a model again, and stayed stored.
--
-- 1. A name records what it was written from, as a description does since 0311: the items the context held, and the message parts before Luna.
-- 2. It is given only while all it was written from stands. The question is the one an intention is asked (0308), not a second one.
-- 3. What a deletion or a forgetting takes, it takes the names of too - and no other name.
-- 4. A context that lost its name keeps what it holds. Luna may name it again from what remains; nothing names it for her.
--
-- 5. An understanding that rested on a deleted conversation and on something else was given again with its old text (DEC-14). The Product Owner
--    decided on 2026-12-25 (item 2 of QAN-BL-INTEL-47) that it returns only when what it says is supported by what remains: it is withheld, as
--    after the forgetting of one fact (0307), and Luna may form it anew. The row, its history, its re-evaluation and Replay are not touched.
--
-- By recorded origin only. No text is looked at. No new table, no model request. Additive. Local only: not run anywhere hosted.

CREATE FUNCTION pg_temp.isr01_0313_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(v_edit ->> 'from', E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0313: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, replace(v_edit ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_definition;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHAT A NAME WAS WRITTEN FROM
-- ---------------------------------------------------------------------------------------------------------------------
-- NULL: no record. name_seen_unit_ids: the message parts that were before Luna when she wrote it, and when she wrote what she renamed.
ALTER TABLE cognition_private.living_contexts
  ADD COLUMN named_at timestamptz, ADD COLUMN name_memory_ids uuid[], ADD COLUMN name_reading_ids uuid[], ADD COLUMN name_thread_ids uuid[],
  ADD COLUMN name_unit_ids uuid[], ADD COLUMN name_seen_unit_ids uuid[];

-- The contexts whose name may be given. (Without a record: what the context holds stands for it.)
CREATE FUNCTION cognition_private.context_names_v1(p_user_id uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH c AS MATERIALIZED (
    SELECT x.id, coalesce(x.name_memory_ids, ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = x.id AND l.kind = 'MEMORY')) AS m,
           coalesce(x.name_reading_ids, ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = x.id AND l.kind = 'READING')) AS r,
           coalesce(x.name_thread_ids, ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = x.id AND l.kind = 'THREAD')) AS t,
           coalesce(x.name_unit_ids, ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = x.id AND l.kind = 'UNIT')) AS u
      FROM cognition_private.living_contexts x WHERE x.user_id = p_user_id AND x.name IS NOT NULL),
  topic AS MATERIALIZED (SELECT DISTINCT i AS id FROM c, unnest(c.t) i WHERE cognition_private.subject_barred_v1(p_user_id, 'THREAD', i)
                          OR NOT EXISTS (SELECT 1 FROM public.conversation_threads x WHERE x.id = i AND x.user_id = p_user_id)),
  -- Nearly always everything stands: asked once for all of them, and one by one only when something does not.
  whole AS MATERIALIZED (SELECT cognition_private.initiative_sources_stand_v1(p_user_id, ARRAY(SELECT DISTINCT i FROM c, unnest(c.m) i), ARRAY(SELECT DISTINCT i FROM c, unnest(c.r) i),
                                  ARRAY(SELECT DISTINCT i FROM c, unnest(c.u) i)) AS stands WHERE EXISTS (SELECT 1 FROM c))
  SELECT c.id FROM c CROSS JOIN whole
   WHERE NOT EXISTS (SELECT 1 FROM topic WHERE topic.id = ANY (c.t))
     AND CASE WHEN whole.stands THEN true ELSE cognition_private.initiative_sources_stand_v1(p_user_id, c.m, c.r, c.u) END
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. LUNA NAMES IT
-- ---------------------------------------------------------------------------------------------------------------------
-- A name she repeats is the name it had, with the record it had. A new one is written over what the context holds now, and over what its earlier
-- words, and those of a context joined into it, were written from: they were before her.
CREATE FUNCTION cognition_private.record_context_name_v1(p_user_id uuid, p_before cognition_private.living_contexts[], p_context_id uuid, p_seen_unit_ids uuid[]) RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  WITH b AS MATERIALIZED (SELECT x.* FROM unnest(p_before) x WHERE x.id IS NOT NULL),
  l AS MATERIALIZED (SELECT k.kind, k.item_id FROM cognition_private.living_context_links k WHERE k.context_id = p_context_id)
  UPDATE cognition_private.living_contexts c SET named_at = pg_catalog.clock_timestamp(),
         name_memory_ids = ARRAY(SELECT s FROM cognition_private.servable_memory_ids_v1(p_user_id, ARRAY(SELECT l.item_id FROM l WHERE l.kind = 'MEMORY')) s
                                 UNION SELECT i FROM b, unnest(b.name_memory_ids) i WHERE b.name IS NOT NULL UNION SELECT i FROM b, unnest(b.rests_memory_ids) i WHERE b.description IS NOT NULL),
         name_reading_ids = ARRAY(SELECT h.id FROM public.hypotheses h JOIN l ON l.kind = 'READING' AND l.item_id = h.id WHERE h.user_id = p_user_id
                                     AND NOT cognition_private.reading_barred_v1(p_user_id, h.id) AND NOT cognition_private.reading_withheld_v1(p_user_id, h.id)
                                  UNION SELECT i FROM b, unnest(b.name_reading_ids) i WHERE b.name IS NOT NULL UNION SELECT i FROM b, unnest(b.rests_reading_ids) i WHERE b.description IS NOT NULL),
         name_thread_ids = ARRAY(SELECT l.item_id FROM l WHERE l.kind = 'THREAD' AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', l.item_id)
                                 UNION SELECT i FROM b, unnest(b.name_thread_ids) i WHERE b.name IS NOT NULL UNION SELECT i FROM b, unnest(b.rests_thread_ids) i WHERE b.description IS NOT NULL),
         name_unit_ids = ARRAY(SELECT u FROM cognition_private.usable_unit_ids_v1(p_user_id, ARRAY(SELECT l.item_id FROM l WHERE l.kind = 'UNIT')) u
                               UNION SELECT i FROM b, unnest(b.name_unit_ids) i WHERE b.name IS NOT NULL UNION SELECT i FROM b, unnest(b.rests_unit_ids) i WHERE b.description IS NOT NULL),
         name_seen_unit_ids = CASE WHEN p_seen_unit_ids IS NULL OR EXISTS (SELECT 1 FROM b WHERE (b.name IS NOT NULL AND b.name_seen_unit_ids IS NULL) OR (b.description IS NOT NULL AND b.seen_unit_ids IS NULL)) THEN NULL
                                   ELSE ARRAY(SELECT i FROM unnest(p_seen_unit_ids) i UNION SELECT i FROM b, unnest(b.name_seen_unit_ids) i WHERE b.name IS NOT NULL
                                              UNION SELECT i FROM b, unnest(b.seen_unit_ids) i WHERE b.description IS NOT NULL) END
   WHERE c.id = p_context_id AND c.user_id = p_user_id
$$;
SELECT pg_temp.isr01_0313_edit('cognition_private.apply_living_contexts_v1(uuid, jsonb, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'  v_from uuid;\nBEGIN', 'to', E'  v_from uuid;\n  v_was cognition_private.living_contexts;\n  v_words cognition_private.living_contexts[];   -- ISR-01 (0313): the words that were there before\nBEGIN'),
  jsonb_build_object('from', E'    v_id := (e ->> ''id'')::uuid;\n', 'to', E'    v_id := (e ->> ''id'')::uuid;\n    v_words := ''{}'';\n    v_was := NULL;\n'),
  jsonb_build_object('from', $e$      PERFORM 1 FROM cognition_private.living_contexts c WHERE c.id = v_id AND c.user_id = p_user_id AND c.state = 'OPEN' FOR UPDATE;
      CONTINUE WHEN NOT FOUND;$e$, 'to', $e$      SELECT c.* INTO v_was FROM cognition_private.living_contexts c WHERE c.id = v_id AND c.user_id = p_user_id AND c.state = 'OPEN' FOR UPDATE;
      CONTINUE WHEN NOT FOUND;
      v_words := v_words || v_was;$e$),
  jsonb_build_object('from', E'      INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id, added_at)\n        SELECT v_id, l.user_id', 'to',
    E'      v_words := v_words || ARRAY(SELECT c FROM cognition_private.living_contexts c WHERE c.id = v_from);\n      INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id, added_at)\n        SELECT v_id, l.user_id'),
  jsonb_build_object('from', E'(p.ended_at IS NOT NULL OR cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) IS NOT NULL) ORDER BY 1) WHERE c.id = v_id;\n    END IF;\n', 'to',
    E'(p.ended_at IS NOT NULL OR cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) IS NOT NULL) ORDER BY 1) WHERE c.id = v_id;\n    END IF;\n    IF (e ->> ''name'') IS NOT NULL AND (e ->> ''name'') IS DISTINCT FROM v_was.name THEN PERFORM cognition_private.record_context_name_v1(p_user_id, v_words, v_id, p_seen_unit_ids); END IF;\n')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. IT IS GIVEN WHILE WHAT IT WAS WRITTEN FROM STANDS (Reply, Read, Reflect, a new message of ANDEEL's, and the search for a forgotten matter)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0313_edit('cognition_private.living_contexts_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'w AS MATERIALIZED (SELECT * FROM cognition_private.context_words_v1(p_user_id))', 'to',
    'w AS MATERIALIZED (SELECT * FROM cognition_private.context_words_v1(p_user_id)),' || E'\n' || '  named AS MATERIALIZED (SELECT n AS id FROM cognition_private.context_names_v1(p_user_id) n)'),
  jsonb_build_object('from', $e$CASE WHEN NOT cognition_private.forget_held_v1(p_user_id, 'CONTEXT', c.id, c.created_at) THEN c.name END, /* ISR-01 (0310) */$e$, 'to',
    $e$CASE WHEN EXISTS (SELECT 1 FROM named WHERE named.id = c.id) AND NOT cognition_private.forget_held_v1(p_user_id, 'CONTEXT', c.id, c.created_at) THEN c.name END, /* ISR-01 (0310, 0313) */$e$)));
SELECT pg_temp.isr01_0313_edit('cognition_private.forget_items_v1(cognition_private.forget_scopes, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$c.state = 'OPEN' AND btrim(c.name) <> '' AND c.created_at <= p.until$e$, 'to',
    $e$c.state = 'OPEN' AND btrim(c.name) <> '' AND c.created_at <= p.until AND c.id IN (SELECT cognition_private.context_names_v1(p_scope.user_id)) /* ISR-01 (0313) */$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. WHAT A DELETION TAKES
-- ---------------------------------------------------------------------------------------------------------------------
-- The names whose origin is gone: something they were written from, or a message part that was before Luna. p_unrecorded: and those with no record.
CREATE FUNCTION cognition_private.erase_context_names_v1(p_user_id uuid, p_unrecorded boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_lost uuid[];
BEGIN
  v_lost := ARRAY(
    WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind IN ('UNIT', 'SESSION')),
    seen AS MATERIALIZED (SELECT DISTINCT i AS id FROM cognition_private.living_contexts c, unnest(c.name_seen_unit_ids) i WHERE c.user_id = p_user_id AND c.name IS NOT NULL),
    taken AS MATERIALIZED (SELECT seen.id FROM seen LEFT JOIN public.conversation_units u ON u.id = seen.id AND u.user_id = p_user_id
                            WHERE u.id IS NULL OR EXISTS (SELECT 1 FROM bar WHERE (bar.kind = 'UNIT' AND bar.id = u.id) OR (bar.kind = 'SESSION' AND bar.id = u.session_id))),
    stand AS MATERIALIZED (SELECT n AS id FROM cognition_private.context_names_v1(p_user_id) n)
    SELECT c.id FROM cognition_private.living_contexts c WHERE c.user_id = p_user_id AND c.name IS NOT NULL
       AND (NOT EXISTS (SELECT 1 FROM stand WHERE stand.id = c.id) OR (p_unrecorded AND c.name_seen_unit_ids IS NULL)
            OR EXISTS (SELECT 1 FROM taken WHERE taken.id = ANY (c.name_seen_unit_ids))));
  UPDATE cognition_private.living_context_versions v SET name = NULL WHERE v.user_id = p_user_id AND v.context_id = ANY (v_lost) AND v.name IS NOT NULL;
  UPDATE cognition_private.living_contexts c SET name = NULL WHERE c.user_id = p_user_id AND c.id = ANY (v_lost);
  UPDATE cognition_private.living_contexts c SET named_at = NULL, name_memory_ids = NULL, name_reading_ids = NULL, name_thread_ids = NULL, name_unit_ids = NULL, name_seen_unit_ids = NULL
   WHERE c.user_id = p_user_id AND c.name IS NULL AND c.named_at IS NOT NULL;
END$$;
SELECT pg_temp.isr01_0313_edit('cognition_private.erase_derived_words_v1(uuid, uuid)'::regprocedure, jsonb_build_array(
  -- (before the links are taken: they are the record of a name that has none)
  jsonb_build_object('from', E'BEGIN\n  DELETE FROM cognition_private.opening_notes n', 'to', E'BEGIN\n  PERFORM cognition_private.erase_context_names_v1(p_user_id, true); -- ISR-01 (0313)\n  DELETE FROM cognition_private.opening_notes n')));
-- (a forgetting whose words are still looked for: a name without a record is held and read for it, as before - 0310)
SELECT pg_temp.isr01_0313_edit('cognition_private.erase_touched_words_v1(uuid, uuid[], uuid[], timestamptz)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'BEGIN\n  DELETE FROM cognition_private.opening_notes n', 'to', E'BEGIN\n  PERFORM cognition_private.erase_context_names_v1(p_user_id, cardinality(p_run_ids) > 0); -- ISR-01 (0313)\n  DELETE FROM cognition_private.opening_notes n')));

-- When its facts and understandings are physically gone.
SELECT pg_temp.isr01_0313_edit('cognition_private.erase_knowledge_organization_v1(cognition_private.erasure_runs)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'BEGIN\n', 'to', E'BEGIN\n  PERFORM cognition_private.erase_context_names_v1(p_run.user_id, true); -- ISR-01 (0313)\n')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. AN UNDERSTANDING THAT ALSO RESTS ON A DELETED CONVERSATION IS NOT SIMPLY RESTORED
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0313_edit('cognition_private.reading_withheld_v1(uuid, uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$ AND r.origin = 'OWNER_DELETION' AND r.subject_kind = 'MEMORY')$e$, 'to', $e$ AND r.origin = 'OWNER_DELETION' AND r.subject_kind IN ('MEMORY', 'SESSION') /* ISR-01 (0313) */)$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE NAMES THAT ARE THERE
-- ---------------------------------------------------------------------------------------------------------------------
-- What each holds now stands for what it was written from, and every reflection since the context was made for what was before Luna: more than it
-- was, never less. Where a reflection has no record there is none here either. Then the names a past deletion left behind go.
UPDATE cognition_private.living_contexts c SET named_at = c.created_at,
       name_memory_ids = ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = c.id AND l.kind = 'MEMORY' ORDER BY 1),
       name_reading_ids = ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = c.id AND l.kind = 'READING' ORDER BY 1),
       name_thread_ids = ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = c.id AND l.kind = 'THREAD' ORDER BY 1),
       name_unit_ids = ARRAY(SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = c.id AND l.kind = 'UNIT' ORDER BY 1),
       name_seen_unit_ids = (SELECT CASE WHEN count(*) > 0 AND count(*) = count(r.seen_unit_ids) THEN ARRAY(SELECT DISTINCT i FROM cognition_private.reflections x, unnest(x.seen_unit_ids) i
                                                                                                          WHERE x.user_id = c.user_id AND x.completed_at >= c.created_at) END
                               FROM cognition_private.reflections r WHERE r.user_id = c.user_id AND r.completed_at >= c.created_at)
 WHERE c.name IS NOT NULL;
DO $$
DECLARE v_user uuid;
BEGIN
  FOR v_user IN SELECT DISTINCT c.user_id FROM cognition_private.living_contexts c JOIN cognition_private.suppression_marks m ON m.user_id = c.user_id LOOP
    PERFORM cognition_private.erase_context_names_v1(v_user, true);
  END LOOP;
END$$;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure::text AS f FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'cognition_private' AND p.proname IN ('context_names_v1', 'record_context_name_v1', 'erase_context_names_v1') LOOP
    EXECUTE pg_catalog.format('ALTER FUNCTION %s OWNER TO postgres', r.f);
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', r.f);
  END LOOP;
END$$;

NOTIFY pgrst, 'reload schema';
