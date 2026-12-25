-- 0310 - ISR-01 ARC 2, QAN-BL-INTEL-49 (PO, 2026-12-25): A CONFIRMED FORGETTING REACHES WHAT IS STORED.
--
-- What went wrong. A question to confirm may be opened with no Memory behind it: what was named is an understanding, or nothing stored was
-- matched. 0297 took that for "nothing of it is stored yet". The reading that finds the forgotten words by meaning was then given only the
-- conversation that asked and what was not learned yet, so it never saw the older message, nor the stored fact. The yes was recorded, the person
-- was told that it was forgotten, and the fact stayed ACTIVE and was given again.
--
-- 1. The same one reading is also given what is stored about the person and, as far as its budget goes, their earlier conversations. Luna says, by
--    meaning, which stored facts are the matter; the server never compares words to decide it.
-- 2. What she named is really forgotten: the lifecycle deletion and the person's bar every forgetting has, in the transaction that confirms it, or
--    in the one that names it when the yes came first.
-- 3. Until then a confirmed forgetting that no stored fact stands behind holds back everything that was known or said before it: what the matter
--    is has not been found, so nothing is supplied on the assumption that it is not it.
--
-- Additive. Local only: not run anywhere hosted.

CREATE FUNCTION pg_temp.isr01_0310_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := v_edit ->> 'from';
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0310: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, v_edit ->> 'to');
  END LOOP;
  EXECUTE v_definition;
END$$;

ALTER TABLE cognition_private.forget_scopes
  -- The stored facts Luna named as the matter.
  ADD COLUMN memory_ids uuid[] NOT NULL DEFAULT '{}',
  -- Confirmed with no stored fact behind the question.
  ADD COLUMN nothing_pointed_at boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHAT IS HELD BACK UNTIL THE MATTER IS FOUND
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0310_edit('cognition_private.record_forget_scope_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'SET state = ''CONFIRMED'', confirm_turn_id = NEW.source_turn_id,',
    'to', E'SET state = ''CONFIRMED'', confirm_turn_id = NEW.source_turn_id, nothing_pointed_at = NEW.target_memory_id IS NULL, -- ISR-01 (0310)')));

SELECT pg_temp.isr01_0310_edit('cognition_private.withheld_spans_but_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'AND (t.session_id = s.session_id OR t.id = ANY (s.origin_turn_ids)',
    'to', 'AND (s.nothing_pointed_at OR t.session_id = s.session_id OR t.id = ANY (s.origin_turn_ids) -- ISR-01 (0310)')));

-- What the found words withhold (0301, 0307), under its own name; and what may be supplied: also not what is held until they are found.
DO $$
DECLARE v_definition text := replace(pg_get_functiondef('cognition_private.withheld_memories_v1(uuid)'::regprocedure), E'\r', '');
BEGIN
  IF strpos(v_definition, 'FUNCTION cognition_private.withheld_memories_v1(') = 0 THEN RAISE EXCEPTION '0310: withheld_memories_v1 is not the known one'; END IF;
  EXECUTE replace(v_definition, 'FUNCTION cognition_private.withheld_memories_v1(', 'FUNCTION cognition_private.memories_of_found_words_v1(');
END$$;
CREATE OR REPLACE FUNCTION cognition_private.withheld_memories_v1(p_user_id uuid) RETURNS uuid[]
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF NOT cognition_private.forgetting_confirmed_v1(p_user_id) THEN RETURN '{}'; END IF;
  RETURN cognition_private.memories_of_found_words_v1(p_user_id) || ARRAY(
    SELECT m.id FROM public.memories m WHERE m.user_id = p_user_id AND EXISTS (
      SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL AND f.nothing_pointed_at AND m.created_at <= f.confirmed_at));
END$$;

-- An intention is not ended by what is only held: which of its sources are gone is asked once they are found (0308's own rule for messages).
SELECT pg_temp.isr01_0310_edit('cognition_private.initiative_sources_stand_v1(uuid,uuid[],uuid[],uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'unnest(cognition_private.withheld_memories_v1(p_user_id)) w', 'to', 'unnest(cognition_private.memories_of_found_words_v1(p_user_id)) w'),
  jsonb_build_object('from', 'OR cognition_private.reading_withheld_v1(p_user_id, i.id))',
    'to', $e$OR (cognition_private.reading_withheld_v1(p_user_id, i.id)
                             AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL AND f.nothing_pointed_at)))$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. WHAT THE READING IS GIVEN
-- ---------------------------------------------------------------------------------------------------------------------
-- As 0297, and after everything it must read: `facts`, what is stored about the person (what the asking reply was given first), then their other
-- conversations, newest first. Those two are given as far as the budget goes; only what it must read is withheld whole when it does not fit.
-- Never: a deleted conversation or fact, what an earlier forgetting took, or what was said while analysis was not permitted.
CREATE OR REPLACE FUNCTION public.server_claim_forget_scope_v1(p_scope_id uuid, p_user_id uuid, p_token_budget integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_scope cognition_private.forget_scopes;
  v_origins uuid[];
  v_items jsonb;
  v_permitted boolean;
BEGIN
  IF p_token_budget IS NULL OR p_token_budget NOT BETWEEN 1024 AND 262144 THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_scope FROM cognition_private.forget_scopes f
   WHERE f.named_at IS NULL AND f.retry_at <= pg_catalog.clock_timestamp() AND f.state IN ('REQUESTED', 'CONFIRMED') AND (p_scope_id IS NULL OR f.id = p_scope_id) AND (p_user_id IS NULL OR f.user_id = p_user_id)
     -- In the order they were asked: until an earlier one is named, everything of that time is withheld, also from this reading.
     AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes g WHERE g.user_id = f.user_id AND g.named_at IS NULL AND g.state = 'CONFIRMED' AND g.created_at < f.created_at)
     AND (p_user_id IS NOT NULL OR p_scope_id IS NOT NULL OR f.state = 'CONFIRMED' OR f.created_at > CURRENT_TIMESTAMP - interval '1 day')
   ORDER BY f.state, f.attempts, f.created_at LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN NULL; END IF;
  UPDATE cognition_private.forget_scopes f SET attempts = f.attempts + 1,
         retry_at = pg_catalog.clock_timestamp() + LEAST(interval '1 hour', interval '1 minute' * pg_catalog.power(2, LEAST(f.attempts, 10))) WHERE f.id = v_scope.id;
  -- Before the confirmation: the facts the question named.
  v_origins := CASE WHEN v_scope.state = 'CONFIRMED' THEN v_scope.origin_turn_ids ELSE cognition_private.memory_origin_turns_v1(v_scope.user_id,
    (SELECT c.candidate_memory_ids FROM public.memory_control_commands c WHERE c.id = v_scope.id)) END;
  v_permitted := coalesce((SELECT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(h)) FROM cognition_private.consent_heads h WHERE h.user_id = v_scope.user_id), false);
  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(v_scope.user_id) b),
  said AS (
    SELECT t.id, t.role, t.content, t.created_at, t.session_id, t.source_turn_id,
           (t.session_id = v_scope.session_id
            OR t.session_id IN (SELECT o.session_id FROM public.conversation_turns o WHERE o.id = ANY (v_origins) AND o.user_id = v_scope.user_id)
            OR (t.created_at >= (SELECT u.since FROM cognition_private.unified_people u WHERE u.user_id = v_scope.user_id)
                AND NOT EXISTS (SELECT 1 FROM cognition_private.learned_turns l WHERE l.turn_id = coalesce(t.source_turn_id, t.id)))) IS TRUE AS must
      FROM public.conversation_turns t
     WHERE t.user_id = v_scope.user_id AND t.role IN ('USER', 'ASSISTANT') AND t.content <> '' AND t.status <> 'CANCELLED'
       AND t.created_at <= coalesce(v_scope.confirmed_at, pg_catalog.clock_timestamp())
  ), items AS (
    SELECT s.id, s.role, s.content, s.created_at AS at, s.must, CASE WHEN s.id = v_scope.request_turn_id OR s.id = ANY (v_origins) THEN 0 WHEN s.must THEN 1 ELSE 4 END AS rank
      FROM said s
     WHERE s.must OR (v_permitted AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = s.session_id)
                      AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.evidence_id = coalesce(s.source_turn_id, s.id) AND NOT e.analysis_permitted))
    UNION ALL
    SELECT m.id, 'FACT', m.content, m.updated_at, false,
           CASE WHEN EXISTS (SELECT 1 FROM cognition_private.turn_memory_supplies g WHERE g.source_turn_id = v_scope.request_turn_id AND m.id = ANY (g.memory_ids)) THEN 2 ELSE 3 END
      FROM public.memories m
     WHERE v_permitted AND m.user_id = v_scope.user_id AND m.status IN ('ACTIVE', 'DISABLED') AND m.created_at <= coalesce(v_scope.confirmed_at, pg_catalog.clock_timestamp())
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'MEMORY' AND bar.id = m.id)
       AND NOT m.id = ANY ((SELECT cognition_private.memories_of_found_words_v1(v_scope.user_id))::uuid[])
  ), sized AS (
    SELECT i.*, sum(cognition_private.estimated_item_tokens_v1(i.content)) OVER (ORDER BY i.rank, i.at DESC, i.id) AS running FROM items i)
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'role', z.role, 'content', z.content, 'fits', z.running <= p_token_budget) ORDER BY z.at, z.id), '[]'::jsonb)
    INTO v_items FROM sized z WHERE z.must OR z.running <= p_token_budget;
  RETURN jsonb_build_object('scopeId', v_scope.id, 'userId', v_scope.user_id, 'sessionId', v_scope.session_id, 'requestTurnId', v_scope.request_turn_id,
    'confirmed', v_scope.state = 'CONFIRMED', 'originTurnIds', to_jsonb(v_origins),
    'turns', (SELECT coalesce(jsonb_agg(jsonb_build_object('turnId', e -> 'id', 'role', e -> 'role', 'content', e -> 'content')
                       || CASE WHEN w.shown = e ->> 'content' THEN '{}'::jsonb ELSE jsonb_build_object('shown', w.shown) END ORDER BY o), '[]'::jsonb)
                FROM jsonb_array_elements(v_items) WITH ORDINALITY x(e, o)
                CROSS JOIN LATERAL (SELECT cognition_private.shown_words_but_v1(v_scope.user_id, (e ->> 'id')::uuid, e ->> 'content', v_scope.id) AS shown) w WHERE (e ->> 'fits')::boolean AND e ->> 'role' <> 'FACT'),
    'facts', (SELECT coalesce(jsonb_agg(jsonb_build_object('memoryId', e -> 'id', 'content', e -> 'content') ORDER BY o), '[]'::jsonb)
                FROM jsonb_array_elements(v_items) WITH ORDINALITY x(e, o) WHERE e ->> 'role' = 'FACT'),
    'unread', (SELECT coalesce(jsonb_agg(e -> 'id'), '[]'::jsonb) FROM jsonb_array_elements(v_items) e WHERE NOT (e ->> 'fits')::boolean));
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. NAMED, AND FORGOTTEN
-- ---------------------------------------------------------------------------------------------------------------------
-- The matter was found: its words (0297) and the stored facts that are it.
DROP FUNCTION public.server_name_forgotten_words_v1(uuid, uuid, uuid[], jsonb);
CREATE FUNCTION public.server_name_forgotten_words_v1(p_scope_id uuid, p_user_id uuid, p_origin_turn_ids uuid[], p_words jsonb, p_memory_ids uuid[] DEFAULT '{}') RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_scope cognition_private.forget_scopes;
BEGIN
  IF p_words IS NULL OR jsonb_typeof(p_words) <> 'array' OR p_origin_turn_ids IS NULL OR p_memory_ids IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  -- The person's lock before any row, as every deletion takes it (0249).
  IF cardinality(p_memory_ids) > 0 THEN PERFORM cognition_private.begin_person_deletion_v1(p_user_id); END IF;
  SELECT * INTO v_scope FROM cognition_private.forget_scopes f WHERE f.id = p_scope_id AND f.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR v_scope.state = 'DECLINED' OR v_scope.named_at IS NOT NULL THEN RETURN 'NO_OP'; END IF;
  -- Confirmed meanwhile, of a fact whose messages this naming did not read: it is read again.
  IF NOT (v_scope.origin_turn_ids <@ p_origin_turn_ids) THEN
    UPDATE cognition_private.forget_scopes f SET retry_at = '-infinity' WHERE f.id = p_scope_id;
    RETURN 'READ_AGAIN';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_words) w LEFT JOIN public.conversation_turns t ON t.id = (w ->> 'turnId')::uuid AND t.user_id = p_user_id
              WHERE t.id IS NULL OR ((w ->> 'start') IS NOT NULL AND ((w ->> 'start')::integer < 0 OR (w ->> 'end')::integer <= (w ->> 'start')::integer OR (w ->> 'end')::integer > char_length(t.content)))) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  INSERT INTO cognition_private.withheld_words (scope_id, user_id, turn_id, span_start, span_end)
  SELECT DISTINCT p_scope_id, p_user_id, (w ->> 'turnId')::uuid, (w ->> 'start')::integer, (w ->> 'end')::integer FROM jsonb_array_elements(p_words) w;
  UPDATE cognition_private.forget_scopes f SET named_at = pg_catalog.clock_timestamp(),
         -- (one that was erased meanwhile, or is somebody else's, is no fact of theirs)
         memory_ids = ARRAY(SELECT m.id FROM public.memories m WHERE m.user_id = p_user_id AND m.id = ANY (p_memory_ids) ORDER BY m.id),
         origin_turn_ids = CASE WHEN f.state = 'CONFIRMED' THEN f.origin_turn_ids ELSE p_origin_turn_ids END WHERE f.id = p_scope_id;
  RETURN 'NAMED';
END$$;

-- Confirmed and found, whichever came last: what she named is deleted as any forgotten fact is. The messages it came from are the scope's own from
-- here on, so what is withheld of them is what was found in them (whole only where nothing was: 0297). Once: what is deleted is not there to delete.
CREATE FUNCTION cognition_private.forget_named_memories_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ids uuid[];
  v_id uuid;
  v_outcome text;
BEGIN
  PERFORM cognition_private.begin_person_deletion_v1(NEW.user_id);
  v_ids := ARRAY(SELECT m.id FROM public.memories m
                  WHERE m.user_id = NEW.user_id AND m.status IN ('ACTIVE', 'DISABLED')
                    -- a fact reworded since it was named is the same fact
                    AND m.id = ANY (cognition_private.memory_chains_v1(NEW.user_id, (SELECT f.memory_ids FROM cognition_private.forget_scopes f WHERE f.id = NEW.id AND f.state = 'CONFIRMED' AND f.named_at IS NOT NULL)))
                  ORDER BY m.id FOR UPDATE);
  IF cardinality(v_ids) = 0 THEN RETURN NULL; END IF;
  UPDATE cognition_private.forget_scopes f
     SET origin_turn_ids = ARRAY(SELECT DISTINCT x FROM unnest(f.origin_turn_ids || cognition_private.memory_origin_turns_v1(NEW.user_id, v_ids)) x) WHERE f.id = NEW.id;
  FOREACH v_id IN ARRAY v_ids LOOP
    PERFORM public.server_mark_memory_deleted_v1(NEW.user_id, v_id);
  END LOOP;
  FOR v_at IN 1 .. cardinality(v_ids) BY 500 LOOP
    SELECT s.outcome INTO v_outcome FROM public.server_suppress_cognitive_subjects_v1(NEW.user_id, pg_catalog.gen_random_uuid(), 'MEMORY', v_ids[v_at : v_at + 499]) s;
    -- As every forgetting (0249): never a deletion without its bar.
    IF v_outcome IS NULL OR v_outcome NOT IN ('SUPPRESSED', 'NOTHING_TO_SUPPRESS') THEN
      RAISE EXCEPTION 'COGNITION_PERSON_DELETION_NOT_BOUND' USING ERRCODE = '55000', DETAIL = coalesce(v_outcome, 'NO_OUTCOME');
    END IF;
  END LOOP;
  RETURN NULL;
END$$;
CREATE CONSTRAINT TRIGGER forget_scopes_forget_named_memories AFTER UPDATE OF state, named_at ON cognition_private.forget_scopes DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.state = 'CONFIRMED' AND NEW.named_at IS NOT NULL AND cardinality(NEW.memory_ids) > 0) EXECUTE FUNCTION cognition_private.forget_named_memories_v1();

-- The yes to a question no stored fact stood behind now deletes too: the person's lock first, as for every other forgetting (0249).
SELECT pg_temp.isr01_0310_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$IF p_outcome = 'FORGOTTEN' THEN PERFORM cognition_private.begin_person_deletion_v1(p_user_id); END IF;$e$,
    'to', $e$IF p_outcome = 'FORGOTTEN' OR (p_outcome = 'TARGET_NOT_FOUND' AND p_answers_command_id IS NOT NULL) THEN PERFORM cognition_private.begin_person_deletion_v1(p_user_id); END IF;$e$)))
  FROM pg_catalog.pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'server_finalize_memory_control_turn_core_v2';

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. WHO MAY CALL
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.memories_of_found_words_v1(uuid)', 'cognition_private.forget_named_memories_v1()',
    'public.server_name_forgotten_words_v1(uuid,uuid,uuid[],jsonb,uuid[])'] LOOP
    EXECUTE pg_catalog.format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
END$$;
GRANT EXECUTE ON FUNCTION public.server_name_forgotten_words_v1(uuid,uuid,uuid[],jsonb,uuid[]) TO service_role;

NOTIFY pgrst, 'reload schema';
