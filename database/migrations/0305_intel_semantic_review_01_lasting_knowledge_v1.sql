-- 0305 - ISR-01 ARC 2 / Stage 6A, WP6A.2 - 6A.4 (execution contract 4.3 - 4.5; amendment A1): the moment and the lasting, setting
--        aside, looking again.
--
-- WHY. What was once written stayed in the front of what ANDEEL knows for ever, whatever became of its worth, and an item that no
-- conversation touched was never looked at again.
--
-- WHAT THIS CHANGES. No new store, no pass, no request, no rule about what is worth knowing: Luna decides, these are her answers.
--   1. An item may be SET ASIDE. It leaves the opening note, the nearest guesses, what a context brings by itself and the ordinary list of a
--      reflection. The search still finds it when the person speaks of it, the reply is told it was set aside, and the next reflection
--      sees it and may bring it back. It is no deletion, no expiry and no ending: the row, its evidence, the person's view of it and
--      every rule of forgetting are untouched.
--   2. The room a reflection has left after what the conversation touches goes to what Luna wanted to look at again, then to what
--      she has not looked at for the longest time. Same budget, same request. One instant per item says when it was last shown.
--   3. What the person asked to be remembered is marked: by their command, or by Luna where the command's grammar missed it. A
--      corrected item stays asked for.
--   4. A sentence of the opening note may rest on the person's words themselves. When those words are forgotten, barred or gone, so is
--      the sentence.

CREATE FUNCTION pg_temp.isr01_0305_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> coalesce((e ->> 'times')::integer, 1) THEN RAISE EXCEPTION 'ISR01_0305 % anchor found % times: %', p_function, v_n, left(e ->> 'from', 80); END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHAT IS KEPT ABOUT AN ITEM
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.memory_retrieval_profiles
  ADD COLUMN set_aside_at timestamptz,
  ADD COLUMN look_again_at timestamptz,
  ADD COLUMN shown_at timestamptz,
  ADD COLUMN asked_at timestamptz;
COMMENT ON COLUMN public.memory_retrieval_profiles.set_aside_at IS 'Luna set it aside: found when spoken of, not brought by itself. Not a deletion, an expiry or an ending (0305).';
COMMENT ON COLUMN public.memory_retrieval_profiles.look_again_at IS 'When Luna wanted to look at it again. It hides and deletes nothing (0305).';
COMMENT ON COLUMN public.memory_retrieval_profiles.shown_at IS 'When a reflection last had it before it (0305).';
COMMENT ON COLUMN public.memory_retrieval_profiles.asked_at IS 'Since when: the person wanted it remembered, as Luna understood them; a command of theirs says so by itself (0305).';

CREATE FUNCTION cognition_private.asked_to_remember_v1(p_user_id uuid, p_memory_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  -- The item, and what a command of the person's corrected into it.
  WITH RECURSIVE before(id) AS (
    SELECT p_memory_id
    UNION SELECT c.target_memory_id FROM before b JOIN public.memory_control_commands c ON c.user_id = p_user_id AND c.kind = 'CORRECT' AND c.result_memory_id = b.id AND c.target_memory_id IS NOT NULL)
  SELECT EXISTS (SELECT 1 FROM before b JOIN public.memory_retrieval_profiles p ON p.memory_id = b.id AND p.user_id = p_user_id AND p.asked_at IS NOT NULL)
      OR EXISTS (SELECT 1 FROM before b JOIN public.memory_control_commands c ON c.user_id = p_user_id AND c.kind = 'REMEMBER' AND c.result_memory_id = b.id)
$$;

-- The corrected facts of one command that replace something asked for, read before anything is replaced: they stay asked for.
CREATE FUNCTION cognition_private.asked_successors_v1(p_user_id uuid, c jsonb) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT ARRAY(SELECT x.new_id FROM unnest(cognition_private.command_texts_v1(c, 'p_correct_memory_ids')::uuid[], cognition_private.command_texts_v1(c, 'p_correct_new_ids')::uuid[]) x(old_id, new_id)
                WHERE cognition_private.asked_to_remember_v1(p_user_id, x.old_id)
               UNION SELECT (l ->> 'memoryId')::uuid FROM jsonb_array_elements(coalesce(c -> 'p_lineage' -> 'supersedes', '[]'::jsonb)) l, jsonb_array_elements_text(l -> 'targetIds') t(id)
                WHERE cognition_private.asked_to_remember_v1(p_user_id, t.id::uuid))
$$;

-- What one reflection said of the items themselves, once their knowledge is written: c holds only what it has to say (a missing key says
-- nothing). Every id is held to the person's own active items here.
CREATE FUNCTION cognition_private.apply_item_standing_v1(p_user_id uuid, c jsonb, p_inherited uuid[]) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_said_again uuid[];
BEGIN
  UPDATE public.memory_retrieval_profiles p SET asked_at = v_now
   WHERE p.user_id = p_user_id AND p.asked_at IS NULL
     AND p.memory_id = ANY (cognition_private.command_texts_v1(c, 'p_asked_ids')::uuid[] || p_inherited);
  UPDATE public.memory_retrieval_profiles p SET look_again_at = v_now + LEAST(GREATEST(x.days, 1), 36500) * interval '1 day'
    FROM unnest(cognition_private.command_texts_v1(c, 'p_look_again_ids')::uuid[], cognition_private.command_texts_v1(c, 'p_look_again_days')::integer[]) x(id, days)
   WHERE p.memory_id = x.id AND p.user_id = p_user_id;
  -- Looked at now; what was due has come.
  INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal, shown_at)
  SELECT m.id, p_user_id, false, NULL, NULL, v_now FROM public.memories m
   WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND m.id = ANY (cognition_private.command_texts_v1(c, 'p_shown_ids')::uuid[])
  ON CONFLICT (memory_id) DO UPDATE SET shown_at = v_now, look_again_at = CASE WHEN p.look_again_at > v_now THEN p.look_again_at END;
  -- Knowledge given again in the very words of a set-aside item is that item, brought back.
  v_said_again := ARRAY(SELECT m.id FROM public.memories m JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id AND p.set_aside_at IS NOT NULL
                         WHERE m.user_id = p_user_id AND m.status = 'ACTIVE'
                           AND public.memory_equivalence_key_v1(m.content) IN (SELECT public.memory_equivalence_key_v1(pg_catalog.btrim(t)) FROM unnest(cognition_private.command_texts_v1(c, 'p_contents')) t));
  UPDATE public.memory_retrieval_profiles p SET set_aside_at = NULL
   WHERE p.user_id = p_user_id AND p.memory_id = ANY (v_said_again || cognition_private.command_texts_v1(c, 'p_brought_back_ids')::uuid[]);
  INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal, set_aside_at)
  SELECT m.id, p_user_id, false, NULL, NULL, v_now FROM public.memories m
   WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND m.id = ANY (cognition_private.command_texts_v1(c, 'p_set_aside_ids')::uuid[])
  ON CONFLICT (memory_id) DO UPDATE SET set_aside_at = coalesce(p.set_aside_at, v_now);
END$$;

SELECT pg_temp.isr01_0305_edit('cognition_private.learn_turn_v1(uuid,uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('from', E'DECLARE\n', 'to', E'DECLARE\n  v_asked uuid[] := cognition_private.asked_successors_v1(p_user_id, c); -- ISR-01 (0305)\n'),
  jsonb_build_object('from', $e$  RETURN v_result;
END$e$, 'to', $e$  PERFORM cognition_private.apply_item_standing_v1(p_user_id, c, v_asked); -- ISR-01 (0305)
  RETURN v_result;
END$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. WHAT A REFLECTION IS SHOWN
-- ---------------------------------------------------------------------------------------------------------------------
-- First what the conversation touches, in the order it had; then what Luna wanted to see again; then what she has not looked at for the
-- longest time. A set-aside item comes only when a reply of the stretch was given it.
SELECT pg_temp.isr01_0305_edit('public.server_reflection_material_v1(uuid,integer,text[],integer)', jsonb_build_array(
  jsonb_build_object('from', $e$       AND (m.id = ANY (v_review) OR m.id = ANY (v_servable))
     ORDER BY (m.id = ANY (v_review)) DESC, (m.id = ANY (v_given)) DESC,
              (w.n + CASE WHEN EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = ANY (v_contexts) AND l.kind = 'MEMORY' AND l.item_id = m.id) THEN 2 ELSE 0 END) DESC,
              (p.pending_state IS NOT DISTINCT FROM 'OPEN') DESC, coalesce(p.last_stated_at, m.created_at) DESC, m.id DESC$e$,
    'to', $e$       AND (m.id = ANY (v_review) OR m.id = ANY (v_servable))
       AND (p.set_aside_at IS NULL OR m.id = ANY (v_given)) -- ISR-01 (0305)
     ORDER BY (m.id = ANY (v_review)) DESC, (m.id = ANY (v_given)) DESC,
              (w.n + CASE WHEN EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = ANY (v_contexts) AND l.kind = 'MEMORY' AND l.item_id = m.id) THEN 2 ELSE 0 END) DESC,
              (p.pending_state IS NOT DISTINCT FROM 'OPEN') DESC,
              -- ISR-01 (0305): the room that is left
              coalesce(p.look_again_at <= CURRENT_TIMESTAMP, false) DESC, p.shown_at NULLS FIRST, m.created_at, m.id$e$),
  jsonb_build_object('from', $e$    v_known := v_known || v_item.id;$e$, 'to', $e$    v_known := v_known || v_item.id;
    IF v_item.untouched THEN v_again := v_again || v_item.id; END IF;$e$),
  jsonb_build_object('from', $e$    SELECT m.id, cognition_private.estimated_item_tokens_v1(m.content) AS cost$e$, 'to', $e$    SELECT m.id, cognition_private.estimated_item_tokens_v1(m.content) AS cost,
           NOT (m.id = ANY (v_review) OR m.id = ANY (v_given) OR w.n > 0 OR p.pending_state IS NOT DISTINCT FROM 'OPEN'
                OR EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = ANY (v_contexts) AND l.kind = 'MEMORY' AND l.item_id = m.id)) AS untouched$e$),
  jsonb_build_object('from', E'DECLARE\n', 'to', E'DECLARE\n  v_again uuid[] := ''{}''; -- ISR-01 (0305): shown only because it was time to look at them again\n'),
  jsonb_build_object('from', $e$'review', m.id = ANY (v_review), $e$, 'to', $e$'review', m.id = ANY (v_review), 'asked', cognition_private.asked_to_remember_v1(v_row.user_id, m.id),
                 'setAside', p.set_aside_at IS NOT NULL, 'lookedAgain', m.id = ANY (v_again), $e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT A SET-ASIDE ITEM NO LONGER DOES
-- ---------------------------------------------------------------------------------------------------------------------
-- The nearest guesses are made among the rest; the search itself still finds it, and the reply is told.
SELECT pg_temp.isr01_0305_edit('public.server_personal_reply_knowledge_v1(uuid,boolean,text[],real[],text,integer,uuid[],uuid[],text[],text[],text)', jsonb_build_array(
  jsonb_build_object('from', $e$cognition_private.reply_nearest_memories_v1(p_user_id, v_memories, p_terms$e$, 'to', $e$cognition_private.reply_nearest_memories_v1(p_user_id,
      ARRAY(SELECT i FROM pg_catalog.unnest(v_memories) i WHERE NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles s WHERE s.memory_id = i AND s.user_id = p_user_id AND s.set_aside_at IS NOT NULL)), -- ISR-01 (0305)
      p_terms$e$),
  jsonb_build_object('from', $e$p.ended_at, p.pending_state, p.pending_since,$e$, 'to', $e$p.ended_at, p.set_aside_at, p.pending_state, p.pending_since,$e$),
  jsonb_build_object('from', $e$k.ended_at, k.pending_state, k.pending_since, k.pending_closed_at, k.expires_at)),$e$, 'to', $e$k.ended_at, k.set_aside_at, k.pending_state, k.pending_since, k.pending_closed_at, k.expires_at)),
               'setAside', k.set_aside_at IS NOT NULL,$e$)));

-- A context keeps its link, so that an item brought back is where it was; by itself it no longer brings it.
SELECT pg_temp.isr01_0305_edit('cognition_private.living_contexts_v1(uuid)', jsonb_build_array(
  jsonb_build_object('from', $e$SELECT v.v AS id, p.ended_at FROM$e$, 'to', $e$SELECT v.v AS id, p.ended_at, p.set_aside_at FROM$e$),
  jsonb_build_object('from', $e$WHERE l.context_id = c.id AND l.kind = 'MEMORY' ORDER BY l.added_at DESC, l.item_id)$e$,
    'to', $e$WHERE l.context_id = c.id AND l.kind = 'MEMORY' AND m.set_aside_at IS NULL ORDER BY l.added_at DESC, l.item_id)$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE NOTE MAY REST ON WORDS
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.opening_notes ADD COLUMN unit_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE cognition_private.opening_notes DROP CONSTRAINT cognition_opening_notes_rests;
ALTER TABLE cognition_private.opening_notes ADD CONSTRAINT cognition_opening_notes_rests
  CHECK (pg_catalog.cardinality(memory_ids) + pg_catalog.cardinality(reading_ids) + pg_catalog.cardinality(unit_ids) >= 1);

SELECT pg_temp.isr01_0305_edit('cognition_private.opening_note_v1(uuid)', jsonb_build_array(
  jsonb_build_object('from', $e$p.ended_at > s.formed_at))$e$, 'to', $e$(p.ended_at > s.formed_at OR p.set_aside_at > s.formed_at)))$e$),
  jsonb_build_object('from', $e$   ORDER BY s.position$e$, 'to', $e$     -- ISR-01 (0305): the person's words it rests on are still theirs to be used: there, permitted, not barred, no part of them forgotten
     AND (SELECT count(*) FROM public.conversation_units u
           WHERE u.user_id = p_user_id AND u.id = ANY (s.unit_ids) AND u.source_role = 'USER' AND NOT cognition_private.unit_withheld_v1(p_user_id, u.id)
             AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE (b.kind = 'UNIT' AND b.id = u.id) OR (b.kind = 'SESSION' AND b.id = u.session_id))
             AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs ee WHERE ee.evidence_id = u.source_turn_id AND NOT ee.analysis_permitted)) = pg_catalog.cardinality(s.unit_ids)
   ORDER BY s.position$e$)));

SELECT pg_temp.isr01_0305_edit('public.server_complete_reflection_v1(uuid,integer,jsonb,jsonb,jsonb,jsonb,jsonb)', jsonb_build_array(
  jsonb_build_object('from', $e$(user_id, position, sentence, memory_ids, reading_ids)$e$, 'to', $e$(user_id, position, sentence, memory_ids, reading_ids, unit_ids)$e$),
  jsonb_build_object('from', $e$FROM jsonb_array_elements(x.e -> 'readingIds') i)$e$, 'to', $e$FROM jsonb_array_elements(x.e -> 'readingIds') i),
           ARRAY(SELECT i::uuid FROM jsonb_array_elements_text(coalesce(x.e -> 'unitIds', '[]'::jsonb)) i)$e$)));

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.asked_to_remember_v1(uuid,uuid)', 'cognition_private.asked_successors_v1(uuid,jsonb)', 'cognition_private.apply_item_standing_v1(uuid,jsonb,uuid[])'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
END$$;
DROP FUNCTION pg_temp.isr01_0305_edit(regprocedure, jsonb);
