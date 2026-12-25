-- 0307 - ISR-01 ARC 2 / Stage 6A, closure (Product Owner's decision at Checkpoint B, 2026-12-24): what rests on something forgotten is
--        withheld at once (QAN-BL-INTEL-47); looking again is retired.
--
-- WHY. Two rules of 0301 asked whether EVERY support was forgotten: a Reading of two Memories, one of them forgotten, was still given to
-- the reply and to the reflection; a Memory told over several messages, one of them forgotten in full, could still be served. And the
-- erasure takes the forgotten row away, after which the link that names it counted as an ordinary one.
--
-- WHAT THIS CHANGES.
--   1. withheld_memories_v1: a Memory made from a message forgotten in full is withheld, unless the person said it again in a message that
--      stays; so is a Memory written from a withheld one.
--   2. reading_withheld_v1: a Reading is withheld as soon as ONE thing it was formed from or weighed against was forgotten, whether its row
--      is still there, already erased, or already taken off the Reading. Every reader of 0301 asks this one function.
--   3. The contexts, the opening note and the earlier picture ask it too for the Readings they name.
--   4. LOOKING AGAIN (0305) is retired: no date to look again, no record of what was shown, no turn of its own for old items. What is
--      left of a reflection's room is given as it was before 0305, the latest said first.
-- NOT CHANGED: nothing is deleted and no row of the person's is altered; their own screens, their map and Replay read as before; the erasure
-- keeps its rules; setting aside and bringing back, what was asked to be remembered, the search and every way knowledge is revised stay.
-- Luna may understand anew from what remains: nothing forgotten is before her.

CREATE FUNCTION pg_temp.isr01_0307_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR01_0307 % anchor found % times: %', p_function, v_n, left(e ->> 'from', 80); END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. MEMORIES
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0307_edit('cognition_private.withheld_memories_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  RETURN ARRAY(
    SELECT x.id FROM ($e$, 'to', $e$  RETURN ARRAY(
    WITH RECURSIVE held(id) AS (
    SELECT x.id FROM ($e$),
  jsonb_build_object('from', $e$k.result_memory_id IS NOT NULL AND k.source_turn_id = ANY (v_turns)) x
     -- The messages it was told in where they are recorded; else every message it came from.
     WHERE coalesce((SELECT pg_catalog.array_agg(s.source_turn_id) FROM cognition_private.memory_evidence_sources s
                      WHERE s.memory_id = x.id AND s.user_id = p_user_id AND s.source_turn_id IS NOT NULL),
                    cognition_private.memory_origin_turns_v1(p_user_id, ARRAY[x.id])) <@ v_turns$e$,
    'to', $e$k.result_memory_id IS NOT NULL AND k.source_turn_id = ANY (v_turns)
        AND k.outcome IN ('REMEMBERED', 'CORRECTED')) x
     -- ISR-01 (0307): one message it was made from is enough, unless the person said it again in a message that stays.
     WHERE NOT EXISTS (SELECT 1 FROM public.memory_control_commands k WHERE k.user_id = p_user_id AND k.result_memory_id = x.id
                          AND k.outcome IN ('REMEMBERED', 'RECONFIRMED', 'CORRECTED', 'CORRECTED_TO_EXISTING') AND NOT k.source_turn_id = ANY (v_turns))
       AND NOT EXISTS (SELECT 1 FROM public.memory_typed_confirmations c WHERE c.user_id = p_user_id AND c.memory_id = x.id AND NOT c.source_turn_id = ANY (v_turns))$e$),
  jsonb_build_object('from', $e$          AND t.id = ANY (cognition_private.memory_origin_turns_v1(p_user_id, ARRAY[m.id]))));$e$,
    'to', $e$          AND t.id = ANY (cognition_private.memory_origin_turns_v1(p_user_id, ARRAY[m.id])))
    -- ISR-01 (0307): written from a withheld one, and not told by the person themself.
    UNION
    SELECT s.memory_id FROM held b JOIN cognition_private.memory_evidence_sources s ON s.source_memory_id = b.id AND s.user_id = p_user_id
     WHERE NOT cognition_private.memory_source_independent_v1(p_user_id, s.memory_id))
    SELECT b.id FROM held b);$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. READINGS
-- ---------------------------------------------------------------------------------------------------------------------
-- Formed from or weighed against something the person had forgotten: withheld words, a forgotten Memory (its row marked, deleted or already
-- erased) or one that goes with it. What was taken off the Reading at the forgetting still made its words.
-- The deletion of a whole conversation keeps its own rule (DEC-14, 0247 / 0262): a Reading with independent evidence is re-evaluated and read again.
CREATE OR REPLACE FUNCTION cognition_private.reading_withheld_v1(p_user_id uuid, p_reading_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH rests AS MATERIALIZED (
    SELECT DISTINCT public.personal_evidence_memory_id_v1(l.link) AS id FROM (
      SELECT pg_catalog.unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) AS link FROM public.hypotheses h WHERE h.id = p_reading_id AND h.user_id = p_user_id
      UNION ALL
      SELECT pg_catalog.unnest(r.detached_supporting_evidence_ids || r.detached_contradicting_evidence_ids)
        FROM public.hypothesis_evidence_withdrawal_reevaluations r WHERE r.hypothesis_id = p_reading_id AND r.user_id = p_user_id) l)
  SELECT EXISTS (SELECT 1 FROM rests JOIN public.memories m ON m.id = rests.id AND m.user_id = p_user_id AND m.status = 'DELETED')
      OR EXISTS (SELECT 1 FROM rests JOIN cognition_private.erasure_run_subjects s ON s.user_id = p_user_id AND s.kind = 'MEMORY' AND s.id = rests.id
                   JOIN cognition_private.erasure_runs r ON r.id = s.run_id AND r.origin = 'OWNER_DELETION' AND r.subject_kind = 'MEMORY')
      OR EXISTS (SELECT 1 FROM rests WHERE rests.id = ANY ((SELECT cognition_private.withheld_memories_v1(p_user_id))::uuid[]))
      OR EXISTS (SELECT 1 FROM rests WHERE rests.id = ANY ((SELECT cognition_private.memory_deletion_closure_v1(p_user_id, ARRAY(
                   SELECT s.subject_id FROM cognition_private.suppression_marks s WHERE s.user_id = p_user_id AND s.subject_kind = 'MEMORY')))::uuid[]))
$$;

-- What names Readings: a context, the opening note, the picture before it.
SELECT pg_temp.isr01_0307_edit('cognition_private.living_contexts_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'READING' AND bar.id = h.id))$e$,
    'to', $e$NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'READING' AND bar.id = h.id)
                        AND NOT cognition_private.reading_withheld_v1(p_user_id, h.id))$e$)));
SELECT pg_temp.isr01_0307_edit('cognition_private.opening_note_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$b.kind = 'READING' AND b.id = h.id))$e$, 'to', $e$b.kind = 'READING' AND b.id = h.id)
             AND NOT cognition_private.reading_withheld_v1(p_user_id, h.id))$e$)));
SELECT pg_temp.isr01_0307_edit('cognition_private.personal_picture_valid_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$b.kind = 'READING' AND b.id = h.id))$e$, 'to', $e$b.kind = 'READING' AND b.id = h.id)
             AND NOT cognition_private.reading_withheld_v1(p_user_id, h.id))$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. LOOKING AGAIN IS RETIRED
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0307_edit('public.server_reflection_material_v1(uuid,integer,text[],integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'  v_again uuid[] := ''{}''; -- ISR-01 (0305): shown only because it was time to look at them again\n', 'to', ''),
  jsonb_build_object('from', $e$ AS cost,
           NOT (m.id = ANY (v_review) OR m.id = ANY (v_given) OR w.n > 0 OR p.pending_state IS NOT DISTINCT FROM 'OPEN'
                OR EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = ANY (v_contexts) AND l.kind = 'MEMORY' AND l.item_id = m.id)) AS untouched$e$, 'to', ' AS cost'),
  jsonb_build_object('from', $e$(p.pending_state IS NOT DISTINCT FROM 'OPEN') DESC,
              -- ISR-01 (0305): the room that is left
              coalesce(p.look_again_at <= CURRENT_TIMESTAMP, false) DESC, p.shown_at NULLS FIRST, m.created_at, m.id$e$,
    'to', $e$(p.pending_state IS NOT DISTINCT FROM 'OPEN') DESC, coalesce(p.last_stated_at, m.created_at) DESC, m.id DESC$e$),
  jsonb_build_object('from', E'\n    IF v_item.untouched THEN v_again := v_again || v_item.id; END IF;', 'to', ''),
  jsonb_build_object('from', $e$ 'lookedAgain', m.id = ANY (v_again),$e$, 'to', '')));

SELECT pg_temp.isr01_0307_edit('cognition_private.apply_item_standing_v1(uuid,jsonb,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  UPDATE public.memory_retrieval_profiles p SET look_again_at = v_now + LEAST(GREATEST(x.days, 1), 36500) * interval '1 day'
    FROM unnest(cognition_private.command_texts_v1(c, 'p_look_again_ids')::uuid[], cognition_private.command_texts_v1(c, 'p_look_again_days')::integer[]) x(id, days)
   WHERE p.memory_id = x.id AND p.user_id = p_user_id;
  -- Looked at now; what was due has come.
  INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal, shown_at)
  SELECT m.id, p_user_id, false, NULL, NULL, v_now FROM public.memories m
   WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND m.id = ANY (cognition_private.command_texts_v1(c, 'p_shown_ids')::uuid[])
  ON CONFLICT (memory_id) DO UPDATE SET shown_at = v_now, look_again_at = CASE WHEN p.look_again_at > v_now THEN p.look_again_at END;
$e$, 'to', '')));

ALTER TABLE public.memory_retrieval_profiles DROP COLUMN look_again_at, DROP COLUMN shown_at;

DROP FUNCTION pg_temp.isr01_0307_edit(regprocedure, jsonb);
