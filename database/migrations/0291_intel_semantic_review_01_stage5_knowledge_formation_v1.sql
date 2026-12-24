-- 0291 - ISR-01 ARC 2 / Stage 5: Personal Knowledge Formation without the removed limits (contract CA-S5-10, as amended by
--        the Product Owner's binding record of 2026-12-23, section 7).
--
-- WHY. The capture command carried cognitive limits inside the database: six facts a message, 280 characters a statement,
-- a passing state only with a stated end of at most fifteen days and only for the person's own, no new knowledge on a turn
-- that also held a memory command. The deeper pass could only close a pending matter and ran only after a silence. What the
-- capture saw was forty items in an order by kind. These decide what the model may understand; they are removed. What stays
-- is what protects the person and the machine.
--
-- WHAT THIS ADDS
--   1. complete_post_response_personal_capture_v8 (and the three functions it is made of). Derived from the committed text of
--      v4 / the v6 core / v6 / v7 by counted substitutions, so every rule not named below is theirs, word for word: the
--      attempt fence, the owner, the voice bands, the person labels, the source order, the forgets and their lock order, the
--      equivalence and disposition rules, compound coverage, provenance and review.
--      Different in v8:
--        * no fact count, no statement length: the bounds that remain (PAYLOAD SANITY) are far above anything a message can
--          hold and exist only so that a malformed payload is refused;
--        * TEMPORARY needs no end, may have a far one, and may be someone else's; a correction may be TEMPORARY; the type is a
--          label and is not tied to it;
--        * a turn that also held an executed memory command keeps its other knowledge. The command's own Memories stay the
--          command's: the turn's command suppresses the return of what it forgot, disabled or corrected (as a later one does),
--          whatever type label either carries;
--        * a message that asks to forget something is still a source of the other knowledge in it (PO 2026-12-23). A FORGET
--          moves the person's epoch (0249), and the fence then refused everything read from the message that asked for it.
--          Section 1.7: such a message is accepted, and only when the reading began after the deletion.
--      A capture still forgets at most three Memories: a destructive act is not widened here.
--   2. background_known_memories_v4: what is to be reviewed, then the Memories the reply was given for this turn, then those
--      that share words with the conversation, then the latest - whole, within a token budget. No count and no order by kind.
--   3. background_turn_commands_v1: which command the turn EXECUTED (0152's command row; a preference saved by the turn's own
--      finalization), never what its text looked like.
--   4. The deeper pass: server_claim_formation_episode_v3 / server_complete_formation_episode_v3. Due at a pause, or while the
--      conversation goes on once enough new Memories have accumulated; the watermark (0288) is unchanged, so nothing is read
--      twice. It may open a pending matter on any current Memory of the person. A stretch is read in parts by token budget.
--   5. Full-meaning indexing: a text longer than the embedding input is indexed whole AND in parts. Every part is an entry of
--      the same item in the EXISTING table; a hit on any part returns the item once.
--
-- WHAT THIS DOES NOT DO
--   * No earlier version of a command is edited: v1-v7, claim v1 / v2, complete v1 / v2 and the known reads stay as they are.
--     Three index functions (0243 as 0251 / 0259 / 0281 left them) are edited in place, by declared counted edits, because
--     their callers - the reply, the index claim and the index worker - must see parts through the same names.
--   * No deletion, suppression, erasure or consent function changes. The knowledge fence (0236) gains the one exception of
--     section 1.7. The index parts go with their item (every deletion of knowledge_embeddings is by item). No existing row
--     changes. Nothing is switched on.

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. The tool: a function's committed text with counted substitutions (temporary; gone with the session)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0291_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0291: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count', v_edit ->> 'from';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- The estimated size of a text in a provider request. An ESTIMATE for a workload budget, never a limit on a text: about one
-- token for three octets (Arabic is two octets a letter), and the item's own frame.
CREATE FUNCTION cognition_private.estimated_item_tokens_v1(p_text text) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT (pg_catalog.octet_length(coalesce(p_text, '')) / 3 + 40)::integer
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE CAPTURE COMMAND, v8
-- ---------------------------------------------------------------------------------------------------------------------
-- 1.1 The typed result of a capture that kept more than the earlier versions could: the same keys, sanity bounds only.
CREATE FUNCTION public.post_response_personal_capture_result_valid_v5(p_value jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
DECLARE
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  list jsonb;
  name text;
  total integer := 0;
BEGIN
  IF p_value IS NULL OR jsonb_typeof(p_value) <> 'object' THEN RETURN false; END IF;
  IF (SELECT array_agg(k ORDER BY k COLLATE "C") FROM jsonb_object_keys(p_value - 'skippedOperations') k)
     IS DISTINCT FROM ARRAY['indexedMemoryIds','memoryIds','retiredMemoryIds','updatedMemoryIds'] THEN RETURN false; END IF;
  IF p_value ? 'skippedOperations' AND NOT public.post_response_personal_capture_skipped_result_valid_v2(jsonb_build_object('skippedOperations', p_value -> 'skippedOperations')) THEN
    RETURN false;
  END IF;
  FOREACH name IN ARRAY ARRAY['memoryIds','indexedMemoryIds','updatedMemoryIds','retiredMemoryIds'] LOOP
    list := p_value->name;
    IF jsonb_typeof(list) <> 'array' OR jsonb_array_length(list) > 1024 THEN RETURN false; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(list) e(v) WHERE jsonb_typeof(e.v) <> 'string' OR e.v #>> '{}' !~ uuid_pattern) THEN RETURN false; END IF;
    IF (SELECT count(DISTINCT e.v) FROM jsonb_array_elements(list) e(v)) <> jsonb_array_length(list) THEN RETURN false; END IF;
    total := total + jsonb_array_length(list);
  END LOOP;
  RETURN total > 0;
END;$$;

CREATE FUNCTION public.post_response_personal_capture_skipped_result_valid_v2(p_value jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT coalesce(pg_catalog.jsonb_typeof(p_value) = 'object'
    AND (SELECT count(*) FROM pg_catalog.jsonb_object_keys(p_value)) = 1
    AND pg_catalog.jsonb_typeof(p_value -> 'skippedOperations') = 'number'
    AND (p_value ->> 'skippedOperations') ~ '^[1-9][0-9]{0,3}$', false)
$$;

ALTER TABLE public.post_response_intelligence_effects DROP CONSTRAINT post_response_intelligence_effects_understanding_result_check;
ALTER TABLE public.post_response_intelligence_effects ADD CONSTRAINT post_response_intelligence_effects_understanding_result_check CHECK (
  effect_key IS DISTINCT FROM 'UNDERSTANDING_CAPTURE_PROVIDER'
  OR (state IS NOT DISTINCT FROM 'CLAIMED' AND result_code IS NULL AND result_reference IS NULL AND result_payload IS NULL)
  OR (state IS NOT DISTINCT FROM 'COMPLETED' AND result_code IS NOT DISTINCT FROM 'NO_UNDERSTANDING_RECORDED' AND result_reference IS NULL
      AND (result_payload IS NULL OR coalesce(public.post_response_personal_capture_skipped_result_valid_v1(result_payload), false)
           OR coalesce(public.post_response_personal_capture_skipped_result_valid_v2(result_payload), false)))
  OR (state IS NOT DISTINCT FROM 'COMPLETED' AND result_code IS NOT DISTINCT FROM 'UNDERSTANDING_RECORDED' AND result_reference IS NULL
      AND result_payload IS NOT NULL
      AND (coalesce(public.post_response_personal_capture_result_valid_v2(result_payload), false)
           OR coalesce(public.post_response_personal_capture_result_valid_v3(result_payload), false)
           OR coalesce(public.post_response_personal_capture_result_valid_v4(result_payload), false)
           OR coalesce(public.post_response_personal_capture_result_valid_v5(result_payload), false))));

-- 1.2 The write: v4's text. PAYLOAD SANITY replaces its cognitive bounds.
SELECT pg_temp.isr01_0291_edit(
  (SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'complete_post_response_personal_capture_v4'),
  jsonb_build_array(
    jsonb_build_object('count', 1, 'from', 'FUNCTION public.complete_post_response_personal_capture_v4(', 'to', 'FUNCTION public.complete_post_response_personal_capture_write_v8('),
    jsonb_build_object('count', 1, 'from', 'item_count > 6 OR index_count > 4 OR forget_count > 3 OR correct_count > 2',
      'to', 'item_count > 256 OR index_count > 64 OR forget_count > 3 OR correct_count > 256'),
    jsonb_build_object('count', 1, 'from', '> 64 * (item_count + index_count + correct_count)', 'to', '> 8192 * (item_count + index_count + correct_count)'),
    jsonb_build_object('count', 1, 'from', 'reaffirmed_count + ended_count + confirmed_count > 20 OR confirmed_count > 3',
      'to', 'reaffirmed_count + ended_count + confirmed_count > 1024'),
    jsonb_build_object('count', 1, 'from', 'char_length(p_contents[i]) > 280', 'to', 'char_length(p_contents[i]) > 20000'),
    jsonb_build_object('count', 1, 'from', $e$
       OR ((p_types[i] = 'TEMPORARY_STATE') <> (p_temporals[i] = 'TEMPORARY'))
       OR ((p_types[i] = 'TEMPORARY_STATE') <> (p_expires_at[i] IS NOT NULL))
       OR (p_expires_at[i] IS NOT NULL AND p_expires_at[i] > CURRENT_TIMESTAMP + interval '15 days')$e$, 'to', $e$
       -- 0291: an end belongs to a passing state only; a passing state needs none.
       OR (p_expires_at[i] IS NOT NULL AND p_temporals[i] <> 'TEMPORARY')$e$),
    jsonb_build_object('count', 1, 'from', $e$always does, is never slotted and never temporary.$e$, 'to', $e$always does and is never slotted.$e$),
    jsonb_build_object('count', 1, 'from', $e$(p_slots[i] IS NOT NULL OR p_temporals[i] = 'TEMPORARY')$e$, 'to', 'p_slots[i] IS NOT NULL'),
    jsonb_build_object('count', 1, 'from', $e$'GOAL','DECISION_COMMITMENT','RELATIONSHIP_CONTEXT')
       OR char_length(p_correct_contents[i]) > 280 OR p_correct_temporals[i] = 'TEMPORARY' THEN$e$,
      'to', $e$'GOAL','DECISION_COMMITMENT','RELATIONSHIP_CONTEXT','TEMPORARY_STATE')
       OR char_length(p_correct_contents[i]) > 20000 THEN$e$),
    -- New knowledge beside an executed command is kept; what the command itself withdrew does not come back.
    jsonb_build_object('count', 1, 'from', E'    EXIT WHEN command_turn;\n', 'to', ''),
    jsonb_build_object('count', 1, 'from', $e$AND m.type = p_types[i] AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (later.created_at, later.id) > (source_row.created_at, source_row.id));$e$,
      'to', $e$AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (later.created_at, later.id) >= (source_row.created_at, source_row.id));$e$),
    jsonb_build_object('count', 1, 'from', 'HAVING count(*) > 64)', 'to', 'HAVING count(*) > 8192)')));

-- 1.3 The core: 0228's text (as 0249 left it), over the write above. Its bound on the facts that together cover a compound
--     statement was the old six facts and two corrections: a message of nine facts left its compound standing beside them.
--     PAYLOAD SANITY now: the facts and the corrections one command may carry.
ALTER TABLE public.memory_compound_coverages DROP CONSTRAINT memory_compound_coverages_shape_check;
ALTER TABLE public.memory_compound_coverages ADD CONSTRAINT memory_compound_coverages_shape_check CHECK (
  cardinality(covering_memory_ids) BETWEEN 2 AND 512 AND cardinality(covering_keys) = cardinality(covering_memory_ids)
  AND array_position(covering_memory_ids, NULL::uuid) IS NULL AND array_position(covering_keys, NULL::text) IS NULL
  AND NOT compound_memory_id = ANY (covering_memory_ids));
SELECT pg_temp.isr01_0291_edit(
  (SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'complete_post_response_personal_capture_core_v6'),
  jsonb_build_array(
    jsonb_build_object('count', 1, 'from', 'FUNCTION public.complete_post_response_personal_capture_core_v6(', 'to', 'FUNCTION public.complete_post_response_personal_capture_core_v8('),
    jsonb_build_object('count', 1, 'from', ':= public.complete_post_response_personal_capture_v4(', 'to', ':= public.complete_post_response_personal_capture_write_v8('),
    jsonb_build_object('count', 1, 'from', 'OR cardinality(used) > 8;', 'to', 'OR cardinality(used) > 512;')));

-- 1.4 The bounded attempts of a capture that forgets: 0249's text.
SELECT pg_temp.isr01_0291_edit(
  (SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'complete_post_response_personal_capture_v6'),
  jsonb_build_array(
    jsonb_build_object('count', 1, 'from', 'FUNCTION public.complete_post_response_personal_capture_v6(', 'to', 'FUNCTION public.complete_post_response_personal_capture_attempts_v8('),
    jsonb_build_object('count', 1, 'from', ':= public.complete_post_response_personal_capture_core_v6(', 'to', ':= public.complete_post_response_personal_capture_core_v8(')));

-- 1.5 The lineage's shape: 0290's text, PAYLOAD SANITY bounds.
SELECT pg_temp.isr01_0291_edit('cognition_private.capture_lineage_shape_valid_v1(jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('count', 1, 'from', 'capture_lineage_shape_valid_v1(', 'to', 'capture_lineage_shape_valid_v2('),
  jsonb_build_object('count', 1, 'from', $e$k NOT IN ('sources', 'supersedes', 'reviewed'))$e$, 'to', $e$k NOT IN ('sources', 'supersedes', 'reviewed', 'readEpoch', 'forgetLeft'))
     -- 0291 (1.8): what the message asked to forget and this command does not. PAYLOAD SANITY bound.
     OR (p_lineage ? 'forgetLeft' AND (pg_catalog.jsonb_typeof(p_lineage -> 'forgetLeft') <> 'array'
           OR pg_catalog.jsonb_array_length(p_lineage -> 'forgetLeft') > 1024
           OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(p_lineage -> 'forgetLeft') r
                       WHERE pg_catalog.jsonb_typeof(r) <> 'string' OR (r #>> '{}') !~ v_uuid)))
     -- 0291 (1.7): the person's epoch the reading began with.
     OR (p_lineage ? 'readEpoch' AND ((p_lineage ->> 'readEpoch') IS NULL OR pg_catalog.jsonb_typeof(p_lineage -> 'readEpoch') <> 'number' OR (p_lineage ->> 'readEpoch') !~ '^[1-9][0-9]{0,14}$'))$e$),
  jsonb_build_object('count', 1, 'from', $e$(p_lineage -> 'reviewed') > 40$e$, 'to', $e$(p_lineage -> 'reviewed') > 4096$e$),
  jsonb_build_object('count', 1, 'from', '-- The capture''s own bounds: six items and two corrections; two corrections.', 'to', '-- 0291: payload sanity, never a bound on what a message may carry.'),
  jsonb_build_object('count', 1, 'from', $e$(p_lineage -> 'sources') > 8$e$, 'to', $e$(p_lineage -> 'sources') > 512$e$),
  jsonb_build_object('count', 1, 'from', $e$(p_lineage -> 'supersedes') > 2$e$, 'to', $e$(p_lineage -> 'supersedes') > 256$e$),
  jsonb_build_object('count', 1, 'from', '-- One fact cites at most six other sources, and an entry with none is not sent.', 'to', '-- An entry with no source is not sent.'),
  jsonb_build_object('count', 1, 'from', 'NOT BETWEEN 1 AND 6', 'to', 'NOT BETWEEN 1 AND 256'),
  jsonb_build_object('count', 1, 'from', 'RETURN v_targets <= 8;', 'to', 'RETURN v_targets <= 1024;')));

-- 1.6 The command: 0290's v7 over the parts above.
SELECT pg_temp.isr01_0291_edit(
  (SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'complete_post_response_personal_capture_v7'),
  jsonb_build_array(
    jsonb_build_object('count', 1, 'from', 'FUNCTION public.complete_post_response_personal_capture_v7(', 'to', 'FUNCTION public.complete_post_response_personal_capture_v8('),
    jsonb_build_object('count', 1, 'from', 'capture_lineage_shape_valid_v1(', 'to', 'capture_lineage_shape_valid_v2('),
    jsonb_build_object('count', 1, 'from', E'  v_result := public.complete_post_response_personal_capture_v6(',
      'to', E'  -- 0291 (1.7): the epoch this reading began with, for this command''s own writes only.\n  PERFORM pg_catalog.set_config(''qandeel.capture_read_epoch'', coalesce(p_lineage ->> ''readEpoch'', ''''), true);\n  v_result := public.complete_post_response_personal_capture_attempts_v8('),
    jsonb_build_object('count', 1, 'from', E'  -- The provenance of what was just written, or nothing of it (a refusal here rolls the Memories back with it).\n',
      'to', E'  PERFORM pg_catalog.set_config(''qandeel.capture_read_epoch'', '''', true);\n  -- 0291 (1.8): what the message asked to forget and this command did not. Only the person''s own, still held.\n  INSERT INTO cognition_private.forgets_left (source_turn_id, memory_id, user_id)\n  SELECT x.source_turn_id, m.id, x.user_id FROM public.post_response_intelligence_executions x\n   CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(coalesce(p_lineage -> ''forgetLeft'', ''[]''::jsonb)) l(id)\n    JOIN public.memories m ON m.id = l.id::uuid AND m.user_id = x.user_id AND m.status <> ''DELETED''\n   WHERE x.id = p_execution_id ON CONFLICT DO NOTHING;\n  -- The provenance of what was just written, or nothing of it (a refusal here rolls the Memories back with it).\n')));

-- 1.8 A FORGET THAT WAS ASKED FOR AND NOT CARRIED OUT IS NEVER SILENT. The destructive bound (K-3) and the commands the reply
--     owns can leave part of a request undone. The capture records which Memories those are, in the transaction that carried
--     out the rest; 0293 tells the next reply. Identifiers only; a row goes with its message, its Memory and its person.
CREATE TABLE cognition_private.forgets_left (
  source_turn_id uuid NOT NULL,
  memory_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT forgets_left_pk PRIMARY KEY (source_turn_id, memory_id),
  CONSTRAINT forgets_left_turn_fk FOREIGN KEY (source_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
  CONSTRAINT forgets_left_memory_fk FOREIGN KEY (memory_id, user_id) REFERENCES public.memories (id, user_id) ON DELETE CASCADE,
  CONSTRAINT forgets_left_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX forgets_left_user_idx ON cognition_private.forgets_left (user_id);
CREATE INDEX forgets_left_memory_idx ON cognition_private.forgets_left (memory_id, user_id);
ALTER TABLE cognition_private.forgets_left OWNER TO postgres;
ALTER TABLE cognition_private.forgets_left ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.forgets_left FROM PUBLIC;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.forgets_left', 'ACCOUNT_CASCADE');

-- 1.7 A MESSAGE THAT ASKS TO FORGET IS STILL A SOURCE. The person asked in this message that something be forgotten; the
--     deletion that followed moved their epoch past the message's own stamp, so the fence called the whole message out of
--     date. True only when ALL of it holds:
--       * the writer is this turn's own shared capture (its effect is claimed), on the tables that hold a Memory;
--       * its reading began at the person's PRESENT epoch: nothing it saw is older than the deletion, and no act of the
--         person came between. A reading that was under way when the deletion landed stays refused, and is read again;
--       * every act since the message is the deletion the person asked for IN this message: the message's own command, or the
--         question that message opened, answered later. A pause, a withdrawal or any other deletion keeps the refusal.
--       * what was forgotten still has its record, so its own words are recognized and refused if the message is made to say
--         them again. Once the erasure has removed it nothing could recognize them, and the refusal stands: the deletion wins.
--     What was forgotten is not a source: the bar, the consent and the closure are checked as always, on the same write.
--     The erasure removes the command itself, so that a message asked for a deletion is recorded on its own (0293 leaves such
--     messages out of what a reply reaches back to): the message, the person and the epoch the deletion moved to - never what
--     was asked, said or forgotten.
CREATE TABLE cognition_private.asked_deletions (
  source_turn_id uuid NOT NULL,
  epoch_after bigint NOT NULL,
  user_id uuid NOT NULL,
  CONSTRAINT asked_deletions_pk PRIMARY KEY (source_turn_id, epoch_after),
  CONSTRAINT asked_deletions_turn_fk FOREIGN KEY (source_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
  CONSTRAINT asked_deletions_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE
);
CREATE INDEX asked_deletions_user_idx ON cognition_private.asked_deletions (user_id);
ALTER TABLE cognition_private.asked_deletions OWNER TO postgres;
ALTER TABLE cognition_private.asked_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.asked_deletions FROM PUBLIC;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.asked_deletions', 'ACCOUNT_CASCADE');
-- In the deletion's own transaction (0249 binds it at commit): the message of the command, and of every question it answers.
CREATE FUNCTION cognition_private.record_asked_deletion_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO cognition_private.asked_deletions (source_turn_id, epoch_after, user_id)
  WITH RECURSIVE asked AS (
    SELECT c.source_turn_id, c.answers_command_id FROM public.memory_control_commands c
     WHERE c.id = NEW.command_id AND c.user_id = NEW.user_id AND c.kind = 'FORGET' AND c.outcome = 'FORGOTTEN'
    UNION
    SELECT c.source_turn_id, c.answers_command_id FROM public.memory_control_commands c JOIN asked a ON c.id = a.answers_command_id WHERE c.user_id = NEW.user_id)
  SELECT a.source_turn_id, NEW.epoch_after, NEW.user_id FROM asked a
  UNION
  SELECT b.source_turn_id, NEW.epoch_after, NEW.user_id FROM public.background_memory_commands b WHERE b.id = NEW.command_id AND b.user_id = NEW.user_id
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END$$;
CREATE TRIGGER consent_events_record_asked_deletion AFTER INSERT ON cognition_private.consent_events
  FOR EACH ROW WHEN (NEW.act = 'SUPPRESS') EXECUTE FUNCTION cognition_private.record_asked_deletion_v1();
-- Every act of the person since this message is a deletion they asked for in it, and what was forgotten still has its record.
CREATE FUNCTION cognition_private.only_asked_deletions_since_v1(p_user_id uuid, p_turn_id uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_since bigint := coalesce((SELECT e.epoch FROM cognition_private.evidence_epochs e WHERE e.evidence_id = p_turn_id), 1);
  v_now bigint := (SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id);
BEGIN
  IF v_now IS NULL OR v_now <= v_since THEN RETURN false; END IF;
  RETURN v_now - v_since = (SELECT count(*) FROM cognition_private.asked_deletions d
                              JOIN cognition_private.consent_events v ON v.user_id = d.user_id AND v.epoch_after = d.epoch_after AND v.act = 'SUPPRESS'
                              JOIN public.memory_control_commands c ON c.id = v.command_id AND c.user_id = d.user_id
                              JOIN public.memories m ON m.id = c.target_memory_id AND m.user_id = d.user_id AND m.status = 'DELETED'
                             WHERE d.source_turn_id = p_turn_id AND d.user_id = p_user_id AND d.epoch_after > v_since AND d.epoch_after <= v_now);
END$$;
-- The same question before the capture begins: 0236's precheck (unchanged) calls such a message out of date, and the capture
-- alone may still begin. Consent, suppression and the conversation are asked again, as for any message.
CREATE FUNCTION public.server_asked_deletion_capture_v1(p_user_id uuid, p_source_turn_id uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_session uuid := (SELECT t.session_id FROM public.conversation_turns t WHERE t.id = p_source_turn_id AND t.user_id = p_user_id);
BEGIN
  RETURN v_session IS NOT NULL AND cognition_private.only_asked_deletions_since_v1(p_user_id, p_source_turn_id)
     AND cognition_private.evidence_fence_v1(p_user_id, '{}'::uuid[], ARRAY[p_source_turn_id],
           jsonb_build_array(jsonb_build_object('kind', 'SESSION', 'id', v_session)), false) = 'PROCEED';
END$$;
CREATE FUNCTION cognition_private.own_forget_capture_v1(p_user_id uuid, p_owner text, p_relation text, p_sources uuid[])
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_read text := nullif(pg_catalog.current_setting('qandeel.capture_read_epoch', true), '');
  v_turn uuid;
BEGIN
  IF v_read IS NULL OR p_owner IS NULL OR p_relation NOT IN ('public.memories', 'public.memory_subject_attributions',
       'public.memory_person_labels', 'public.memory_compound_coverages', 'public.memory_retrieval_terms') THEN RETURN false; END IF;
  SELECT x.source_turn_id INTO v_turn FROM public.post_response_intelligence_executions x
    JOIN public.post_response_intelligence_effects f ON f.execution_id = x.id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'CLAIMED'
   WHERE x.id = split_part(p_owner, ':', 1)::uuid AND x.user_id = p_user_id AND x.state = 'RUNNING';
  IF v_turn IS NULL OR EXISTS (SELECT 1 FROM unnest(p_sources) s WHERE s IS DISTINCT FROM v_turn) THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id AND h.epoch = v_read::bigint)
     AND cognition_private.only_asked_deletions_since_v1(p_user_id, v_turn);
END$$;
SELECT pg_temp.isr01_0291_edit('cognition_private.knowledge_write_fence_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('count', 1, 'from', E'v_sources, v_lineage, v_subjects, true);\n', 'to', E'v_sources, v_lineage, v_subjects, true);
  -- ISR-01 (0291, 1.7): the message that asked for the deletion is still a source of the rest of it. Every other check stands.
  IF v_outcome = ''DISCARD_CONSENT_CHANGED'' AND cognition_private.own_forget_capture_v1((v_row ->> ''user_id'')::uuid, v_token,
       TG_TABLE_SCHEMA || ''.'' || TG_TABLE_NAME, v_sources) THEN
    v_outcome := cognition_private.evidence_fence_v1((v_row ->> ''user_id'')::uuid, ''{}''::uuid[], v_lineage || v_sources, v_subjects, true);
  END IF;\n')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. WHAT THE CAPTURE SEES
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.background_known_memories_v4(p_source_turn_id uuid, p_supplied_memory_ids uuid[], p_terms text[], p_token_budget integer)
RETURNS TABLE(memory_id uuid, type text, content text, subject text, person_name text, person_relation text, temporal text, ended boolean, terms text[],
              source text, confirmed_by_typing boolean, origin_turn_id uuid, rests_on uuid[], review boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_owner uuid;
  v_source public.conversation_turns;
  v_review uuid[];
  v_item record;
  v_ids uuid[] := '{}';
  v_used integer := 0;
BEGIN
  IF p_source_turn_id IS NULL OR p_token_budget IS NULL OR p_token_budget NOT BETWEEN 0 AND 262144
     OR coalesce(cardinality(p_supplied_memory_ids), 0) > 1024 OR coalesce(cardinality(p_terms), 0) > 65536 THEN
    RAISE EXCEPTION 'INVALID_UNDERSTANDING_STATE_REQUEST' USING ERRCODE = '22023';
  END IF;
  SELECT e.user_id INTO v_owner FROM public.post_response_intelligence_executions e
   WHERE e.source_turn_id = p_source_turn_id AND e.state = 'RUNNING';
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'UNDERSTANDING_EXECUTION_NOT_ASSOCIATED' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_source FROM public.conversation_turns t WHERE t.id = p_source_turn_id AND t.user_id = v_owner;
  v_review := ARRAY(SELECT r FROM cognition_private.memories_pending_review_v1(v_owner) r);
  -- Whole items within the budget, in the order they matter for THIS message. An item that does not fit is passed over, not
  -- cut, and does not keep the next one out.
  FOR v_item IN
    SELECT m.id, cognition_private.estimated_item_tokens_v1(m.content) AS cost
      FROM public.memories m
      LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
      LEFT JOIN LATERAL (SELECT count(*) AS n FROM public.memory_retrieval_terms t
                          WHERE t.memory_id = m.id AND t.user_id = m.user_id AND t.term = ANY (coalesce(p_terms, '{}'::text[]))) w ON true
     WHERE m.user_id = v_owner AND m.status = 'ACTIVE'
       AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
       AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT')
       AND public.memory_origin_precedes_turn_v1(v_owner, m.id, v_source.id, v_source.created_at)
     ORDER BY (m.id = ANY (v_review)) DESC, (m.id = ANY (coalesce(p_supplied_memory_ids, '{}'::uuid[]))) DESC, w.n DESC,
              coalesce(p.last_stated_at, m.created_at) DESC, m.id DESC
  LOOP
    EXIT WHEN v_used + 40 > p_token_budget;
    CONTINUE WHEN v_used + v_item.cost > p_token_budget;
    v_ids := v_ids || v_item.id;
    v_used := v_used + v_item.cost;
  END LOOP;
  RETURN QUERY
    SELECT m.id, m.type, m.content, coalesce(a.subject, 'UNATTRIBUTED'), l.person_name, l.person_relation,
           p.temporal, p.ended_at IS NOT NULL,
           ARRAY(SELECT t.term FROM public.memory_retrieval_terms t WHERE t.memory_id = m.id AND t.user_id = m.user_id ORDER BY t.term),
           m.source,
           EXISTS (SELECT 1 FROM public.memory_typed_confirmations c WHERE c.memory_id = m.id AND c.user_id = m.user_id),
           (SELECT o.origin_turn_id FROM public.memory_source_origin_v1(v_owner, m.id) o),
           ARRAY(SELECT s.source_memory_id FROM cognition_private.memory_evidence_sources s
                  WHERE s.memory_id = m.id AND s.user_id = v_owner AND s.source_memory_id IS NOT NULL ORDER BY s.source_memory_id),
           m.id = ANY (v_review)
      FROM unnest(v_ids) WITH ORDINALITY u(id, o)
      JOIN public.memories m ON m.id = u.id AND m.user_id = v_owner
      LEFT JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
      LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
      LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id AND l.user_id = m.user_id
     ORDER BY u.o;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT THE TURN EXECUTED
-- ---------------------------------------------------------------------------------------------------------------------
-- memory_command: the kind of the turn's own command row (0152), or NULL. preference_changed: the person's preferences were
-- last written in the transaction that finalized this turn (0153 applies and finalizes in one transaction, so both carry its
-- instant). A preference that was already so, or that a later turn has changed since, answers false: nothing is then claimed.
-- read_epoch: the person's epoch as the reading of the turn begins (1.7).
CREATE FUNCTION public.background_turn_commands_v1(p_source_turn_id uuid)
RETURNS TABLE(memory_command text, preference_changed boolean, read_epoch bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_owner uuid;
BEGIN
  SELECT e.user_id INTO v_owner FROM public.post_response_intelligence_executions e
   WHERE e.source_turn_id = p_source_turn_id AND e.state = 'RUNNING';
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'UNDERSTANDING_EXECUTION_NOT_ASSOCIATED' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT
    (SELECT c.kind FROM public.memory_control_commands c WHERE c.source_turn_id = p_source_turn_id AND c.user_id = v_owner),
    EXISTS (SELECT 1 FROM public.interaction_preferences i JOIN public.conversation_turns t ON t.id = p_source_turn_id AND t.user_id = v_owner
             WHERE i.user_id = v_owner AND i.version > 0 AND t.completed_at IS NOT NULL AND i.updated_at = t.completed_at),
    coalesce((SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = v_owner), 1);
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE DEEPER PASS
-- ---------------------------------------------------------------------------------------------------------------------
-- 4.1 The shapes: 0288's and 0289's texts, PAYLOAD SANITY bounds (a Reading's own storage bounds, 0021's, are unchanged).
SELECT pg_temp.isr01_0291_edit('cognition_private.knowledge_formation_shape_valid_v1(jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('count', 1, 'from', 'knowledge_formation_shape_valid_v1(', 'to', 'knowledge_formation_shape_valid_v2('),
  jsonb_build_object('count', 1, 'from', $e$(p_formation -> 'readings') > 2$e$, 'to', $e$(p_formation -> 'readings') > 64$e$),
  jsonb_build_object('count', 1, 'from', $e$(p_formation -> 'moves') > 4$e$, 'to', $e$(p_formation -> 'moves') > 1024$e$),
  jsonb_build_object('count', 1, 'from', '(p_formation -> k.key) > 6', 'to', '(p_formation -> k.key) > 1024'),
  jsonb_build_object('count', 1, 'from', 'NOT BETWEEN 1 AND 600', 'to', 'NOT BETWEEN 1 AND 2000'),
  jsonb_build_object('count', 1, 'from', $e$NOT BETWEEN 1 AND 6
$e$, 'to', $e$NOT BETWEEN 1 AND 32
$e$),
  jsonb_build_object('count', 1, 'from', $e$(r.v -> 'contradicting') > 6$e$, 'to', $e$(r.v -> 'contradicting') > 32$e$),
  jsonb_build_object('count', 1, 'from', $e$(m.v -> 'supporting') > 4$e$, 'to', $e$(m.v -> 'supporting') > 32$e$),
  jsonb_build_object('count', 1, 'from', $e$(m.v -> 'contradicting') > 4$e$, 'to', $e$(m.v -> 'contradicting') > 32$e$)));
SELECT pg_temp.isr01_0291_edit('cognition_private.knowledge_organization_shape_valid_v1(jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('count', 1, 'from', 'knowledge_organization_shape_valid_v1(', 'to', 'knowledge_organization_shape_valid_v2('),
  jsonb_build_object('count', 1, 'from', $e$(p_organization -> 'keys') > 48$e$, 'to', $e$(p_organization -> 'keys') > 4096$e$),
  jsonb_build_object('count', 1, 'from', $e$(p_organization -> 'pictureAdd') > 4$e$, 'to', $e$(p_organization -> 'pictureAdd') > 12$e$)));

-- 4.1b What a formed Reading may rest on: 0036's rule (0028, 0152, 0186) - the person's own current words, never a derived
--     insight, one of each duplicate - WITHOUT its window of the 64 newest Memories. The window was the capacity of the older
--     evidence path, which keeps it; here it let nothing a person said earlier support a new understanding of them.
SELECT pg_temp.isr01_0291_edit('public.canonical_eligible_memory_ids_v1(uuid,timestamptz)'::regprocedure, jsonb_build_array(
  jsonb_build_object('count', 1, 'from', 'public.canonical_eligible_memory_ids_v1(', 'to', 'cognition_private.formation_evidence_ids_v1('),
  jsonb_build_object('count', 1, 'from', E'\n    LIMIT 64\n', 'to', E'\n'),
  jsonb_build_object('count', 1, 'from', E'\n  LIMIT 64\n', 'to', E'\n')));
-- Only while the formation writer (0288) is writing; every other caller of the two evidence cores is unchanged.
CREATE FUNCTION cognition_private.formation_evidence_admitted_v1(p_user_id uuid, p_memory_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT pg_catalog.current_setting('qandeel.knowledge_formation_writer', true) IS NOT DISTINCT FROM 'FORMATION'
     AND EXISTS (SELECT 1 FROM cognition_private.formation_evidence_ids_v1(p_user_id, CURRENT_TIMESTAMP) e WHERE e.memory_id = p_memory_id)
$$;
SELECT pg_temp.isr01_0291_edit(p.oid::regprocedure, jsonb_build_array(jsonb_build_object('count', 1,
  'from', E'  IF NOT EXISTS (\n    SELECT 1 FROM public.canonical_eligible_memory_ids_v1(p_user_id, CURRENT_TIMESTAMP) canonical\n    WHERE canonical.memory_id=candidate_memory_id\n  )\n',
  'to', E'  IF NOT EXISTS (\n    SELECT 1 FROM public.canonical_eligible_memory_ids_v1(p_user_id, CURRENT_TIMESTAMP) canonical\n    WHERE canonical.memory_id=candidate_memory_id\n  ) AND NOT cognition_private.formation_evidence_admitted_v1(p_user_id, candidate_memory_id)  -- ISR-01 (0291, 4.1b)\n')))
  FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('background_attach_hypothesis_evidence_v1', 'apply_hypothesis_evidence_update_core_v1');

-- A Reading appears on every topic its facts were said in, not on eight of them (0288); its thirty-two facts are the bound.
SELECT pg_temp.isr01_0291_edit('cognition_private.apply_knowledge_formation_v1(uuid,uuid,jsonb,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('count', 1, 'from', E'\n           LIMIT 8);', 'to', ');')));

-- 4.2 The claim. A stretch is due (a) once the conversation has been quiet for p_quiet_ms, as 0288, or (b) while it goes on,
--     once it holds p_accumulated new Memories. (b) stops the stretch BEFORE the oldest exchange still being worked on: a
--     capture commits with the instant its transaction began, which is after its execution row was created, so nothing that
--     commits later can fall behind the watermark. At a pause one new Memory is enough: keys and pending matters are this
--     pass's work now, and a Memory that waited for company might wait for ever.
CREATE FUNCTION public.server_claim_formation_episode_v3(p_quiet_ms integer, p_lease_ms integer, p_accumulated integer, p_token_budget integer)
RETURNS TABLE(episode_id uuid, user_id uuid, session_id uuid, attempt integer, material jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_due record;
  v_row cognition_private.formation_episodes;
  v_new uuid[];
  v_cut_at timestamptz;
  v_cut_execution uuid;
  v_known uuid[];
  v_used integer;
  v_item record;
BEGIN
  IF p_quiet_ms IS NULL OR p_quiet_ms NOT BETWEEN 60000 AND 86400000 OR p_lease_ms IS NULL OR p_lease_ms NOT BETWEEN 30000 AND 600000
     OR p_accumulated IS NULL OR p_accumulated NOT BETWEEN 1 AND 1000 OR p_token_budget IS NULL OR p_token_budget NOT BETWEEN 1024 AND 262144 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  FOR v_due IN
    SELECT last.user_id, last.session_id, last.execution_id, last.completed_at
      FROM (SELECT DISTINCT ON (e.session_id) e.user_id, e.session_id, e.id AS execution_id, f.completed_at,
                   (SELECT min(r.created_at) FROM public.post_response_intelligence_executions r
                     WHERE r.session_id = e.session_id AND r.state = 'RUNNING') AS working_since
              FROM public.post_response_intelligence_executions e
              JOIN public.post_response_intelligence_effects f
                ON f.execution_id = e.id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'COMPLETED'
             WHERE f.completed_at > CURRENT_TIMESTAMP - interval '7 days'
               AND f.completed_at < coalesce((SELECT min(r.created_at) FROM public.post_response_intelligence_executions r
                                               WHERE r.session_id = e.session_id AND r.state = 'RUNNING'), 'infinity'::timestamptz)
               AND cognition_private.formation_active_v1(e.user_id)
             ORDER BY e.session_id, f.completed_at DESC, e.id) last
      CROSS JOIN LATERAL (SELECT cardinality(cognition_private.formation_stretch_memories_v1(last.user_id, last.session_id, last.completed_at)) AS n) fresh
     WHERE ((last.working_since IS NULL AND last.completed_at < CURRENT_TIMESTAMP - pg_catalog.make_interval(secs => p_quiet_ms / 1000.0) AND fresh.n >= 1)
            OR fresh.n >= p_accumulated)
       AND NOT EXISTS (SELECT 1 FROM cognition_private.formation_episodes d
                        WHERE d.session_id = last.session_id AND d.through_execution_id = last.execution_id
                          AND (d.state <> 'CLAIMED' OR d.lease_until > pg_catalog.clock_timestamp()))
       -- One stretch of a conversation is read at a time: the next one starts from the watermark this one leaves.
       AND NOT EXISTS (SELECT 1 FROM cognition_private.formation_episodes d
                        WHERE d.session_id = last.session_id AND d.state = 'CLAIMED' AND d.lease_until > pg_catalog.clock_timestamp())
     ORDER BY last.completed_at
     LIMIT 20
  LOOP
    v_new := cognition_private.formation_stretch_memories_v1(v_due.user_id, v_due.session_id, v_due.completed_at);
    CONTINUE WHEN cardinality(v_new) < 1;
    -- A long stretch is read in parts, never cut (0288, amendment 3C) - by the request's token budget, no count: this claim
    -- takes it through the last turn that keeps the part within the budget (always at least its first turn).
    IF (SELECT sum(cognition_private.estimated_item_tokens_v1(m.content)) FROM public.memories m WHERE m.id = ANY (v_new)) > p_token_budget THEN
      SELECT c.completed_at, c.execution_id INTO v_cut_at, v_cut_execution
        FROM (SELECT x.completed_at, x.execution_id,
                     sum(x.cost) OVER (ORDER BY x.completed_at, x.execution_id) AS running,
                     row_number() OVER (ORDER BY x.completed_at, x.execution_id) AS position
                FROM (SELECT f.completed_at, e.id AS execution_id, sum(cognition_private.estimated_item_tokens_v1(m.content)) AS cost
                        FROM public.memories m
                        JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
                        JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id AND e.session_id = v_due.session_id
                        JOIN public.post_response_intelligence_effects f
                          ON f.execution_id = e.id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'COMPLETED'
                       WHERE m.id = ANY (v_new) AND m.user_id = v_due.user_id
                       GROUP BY f.completed_at, e.id) x) c
       WHERE c.running <= p_token_budget OR c.position = 1
       ORDER BY c.position DESC
       LIMIT 1;
      v_due.execution_id := v_cut_execution;
      v_due.completed_at := v_cut_at;
      v_new := cognition_private.formation_stretch_memories_v1(v_due.user_id, v_due.session_id, v_due.completed_at);
    END IF;

    INSERT INTO cognition_private.formation_episodes AS d (user_id, session_id, through_execution_id, through_at, state, attempt, lease_until)
    VALUES (v_due.user_id, v_due.session_id, v_due.execution_id, v_due.completed_at, 'CLAIMED', 1,
            pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => p_lease_ms / 1000.0))
    ON CONFLICT ON CONSTRAINT cognition_formation_episodes_once DO UPDATE
      SET state = CASE WHEN d.attempt >= 3 THEN 'EXHAUSTED' ELSE 'CLAIMED' END,
          attempt = least(d.attempt + 1, 3),
          claimed_at = pg_catalog.clock_timestamp(),
          lease_until = EXCLUDED.lease_until,
          completed_at = CASE WHEN d.attempt >= 3 THEN pg_catalog.clock_timestamp() ELSE NULL END
      WHERE d.state = 'CLAIMED' AND d.lease_until <= pg_catalog.clock_timestamp()
    RETURNING d.* INTO v_row;
    CONTINUE WHEN NOT FOUND OR v_row.state <> 'CLAIMED';

    -- What was known before: an open matter first, then what shares words with the stretch, then the latest. Whole, within the
    -- budget; the person's own knowledge and what they said about the people in their life alike.
    v_known := '{}';
    v_used := 0;
    FOR v_item IN
      SELECT m.id, cognition_private.estimated_item_tokens_v1(m.content) AS cost
        FROM public.memories m
        JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id AND a.subject IN ('SELF', 'OTHER')
        LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
        LEFT JOIN LATERAL (SELECT count(*) AS n FROM public.memory_retrieval_terms t
                            WHERE t.memory_id = m.id AND t.user_id = m.user_id
                              AND t.term IN (SELECT s.term FROM public.memory_retrieval_terms s WHERE s.memory_id = ANY (v_new) AND s.user_id = v_row.user_id)) w ON true
       WHERE m.user_id = v_row.user_id AND m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
         AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT') AND NOT m.id = ANY (v_new) AND p.ended_at IS NULL
       ORDER BY (p.pending_state IS NOT DISTINCT FROM 'OPEN') DESC, w.n DESC, coalesce(p.last_stated_at, m.created_at) DESC, m.id DESC
    LOOP
      EXIT WHEN v_used + 40 > p_token_budget;
      CONTINUE WHEN v_used + v_item.cost > p_token_budget;
      v_known := v_known || v_item.id;
      v_used := v_used + v_item.cost;
    END LOOP;

    RETURN QUERY
    WITH eligible AS MATERIALIZED (SELECT c.memory_id FROM cognition_private.formation_evidence_ids_v1(v_row.user_id, CURRENT_TIMESTAMP) c),
    item AS MATERIALIZED (
      SELECT m.id, m.created_at, u.o, u.part, jsonb_build_object('id', m.id, 'type', m.type, 'content', m.content,
               'subject', public.memory_subject_v1(m.user_id, m.id), 'temporal', p.temporal, 'pending', p.pending_state,
               'said', to_char(coalesce(p.last_stated_at, m.created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
               -- Whether the canonical evidence rule (0036) lets a Reading rest on it.
               'evidence', m.id IN (SELECT e.memory_id FROM eligible e)) AS doc
        FROM (SELECT x.id, x.o, 'formed'::text AS part FROM unnest(v_new) WITH ORDINALITY x(id, o)
              UNION ALL SELECT x.id, x.o, 'known' FROM unnest(v_known) WITH ORDINALITY x(id, o)) u
        JOIN public.memories m ON m.id = u.id AND m.user_id = v_row.user_id
        LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id)
    SELECT v_row.id, v_row.user_id, v_row.session_id, v_row.attempt, jsonb_build_object(
      'formed', (SELECT coalesce(jsonb_agg(i.doc ORDER BY i.created_at, i.id), '[]'::jsonb) FROM item i WHERE i.part = 'formed'),
      'known', (SELECT coalesce(jsonb_agg(i.doc ORDER BY i.o), '[]'::jsonb) FROM item i WHERE i.part = 'known'),
      'readings', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'version', h.version, 'status', h.status, 'statement', h.statement,
                            'evidence', to_jsonb(h.supporting_evidence_ids || h.contradicting_evidence_ids)) ORDER BY h.updated_at DESC, h.id), '[]'::jsonb)
                     FROM (SELECT h0.*, sum(cognition_private.estimated_item_tokens_v1(h0.statement)) OVER (ORDER BY h0.updated_at DESC, h0.id) AS running
                             FROM public.hypotheses h0
                            WHERE h0.user_id = v_row.user_id AND h0.origin = 'SYSTEM_GENERATED' AND h0.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK')) h
                    WHERE h.running <= p_token_budget),
      'picture', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'sentence', q.sentence) ORDER BY q.formed_at, q.id), '[]'::jsonb)
                    FROM cognition_private.personal_picture_valid_v1(v_row.user_id) q),
      'keys', (SELECT coalesce(jsonb_agg(jsonb_build_object('memoryId', k.memory_id, 'key', k.context_key) ORDER BY k.memory_id, k.context_key), '[]'::jsonb)
                 FROM cognition_private.servable_context_keys_v1(v_row.user_id) k WHERE k.memory_id = ANY (v_new || v_known)),
      'vocabulary', (SELECT coalesce(jsonb_agg(g.context_key ORDER BY g.n DESC, g.context_key), '[]'::jsonb)
                       FROM (SELECT k.context_key, count(*) AS n FROM cognition_private.servable_context_keys_v1(v_row.user_id) k
                              GROUP BY k.context_key ORDER BY count(*) DESC, k.context_key LIMIT 30) g));
    RETURN;
  END LOOP;
  RETURN;
END;$$;

-- 4.3 The completion: 0288's v1 and 0289's v2 in one, and the pass may OPEN a matter. A matter opens on any Memory of the
--     person that may be served now and is current; which of them is waiting on something is the model's reading.
CREATE FUNCTION public.server_complete_formation_episode_v3(p_episode_id uuid, p_attempt integer, p_formation jsonb, p_organization jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row cognition_private.formation_episodes;
  v_attempt integer;
  v_open uuid[];
BEGIN
  IF p_episode_id IS NULL OR p_attempt IS NULL OR NOT coalesce(cognition_private.knowledge_formation_shape_valid_v2(p_formation), false) THEN
    RAISE EXCEPTION 'INVALID_KNOWLEDGE_FORMATION' USING ERRCODE = '22023';
  END IF;
  IF NOT coalesce(cognition_private.knowledge_organization_shape_valid_v2(p_organization), false) THEN
    RAISE EXCEPTION 'INVALID_KNOWLEDGE_ORGANIZATION' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_row FROM cognition_private.formation_episodes d WHERE d.id = p_episode_id FOR UPDATE;
  IF NOT FOUND OR v_row.state <> 'CLAIMED' OR v_row.attempt <> p_attempt THEN RETURN 'NO_OP'; END IF;
  IF cognition_private.formation_active_v1(v_row.user_id) THEN
    SELECT e.attempt_count INTO v_attempt FROM public.post_response_intelligence_executions e WHERE e.id = v_row.through_execution_id;
    IF FOUND THEN
      v_open := ARRAY(
        SELECT m.id FROM public.memories m
          LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
         WHERE m.user_id = v_row.user_id AND m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
           AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT') AND p.ended_at IS NULL
           AND m.id IN (SELECT s FROM cognition_private.servable_memory_ids_v1(v_row.user_id,
                 ARRAY(SELECT (o.v #>> '{}')::uuid FROM pg_catalog.jsonb_array_elements(p_formation -> 'pendingOpen') o(v))) s));
      -- A Memory no capture has profiled yet (a remembered one) has no row to carry its pending state.
      INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, slot, temporal)
        SELECT o, v_row.user_id, false, NULL, NULL FROM unnest(v_open) o ON CONFLICT (memory_id) DO NOTHING;
      PERFORM public.post_response_owner_enter_v1(v_row.through_execution_id, v_attempt);
      PERFORM cognition_private.apply_knowledge_formation_v1(v_row.user_id, v_row.session_id, p_formation, v_open);
      PERFORM public.post_response_owner_leave_v1();
    END IF;
    IF cognition_private.knowledge_usable_for_v1(v_row.user_id) THEN
      PERFORM cognition_private.apply_knowledge_organization_v1(v_row.user_id, v_row.id, p_organization);
    END IF;
  END IF;
  UPDATE cognition_private.formation_episodes d
     SET state = 'DONE', completed_at = pg_catalog.clock_timestamp()
   WHERE d.id = v_row.id;
  RETURN 'COMPLETED';
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. FULL-MEANING INDEXING
-- ---------------------------------------------------------------------------------------------------------------------
-- The embedding model reads 8,191 tokens and a token is at least one octet, so a text of up to 8,000 octets is always embedded
-- whole (one entry, the item's own digest, as today). A longer one is embedded in parts of 2,000 characters (at most 8,000
-- octets) that overlap by 200, so that what sits on a seam is whole in one of them. Before this a longer text could not be
-- embedded at all, and the provider's refusal of it held up everything else in its batch.
-- No SET clause and no SECURITY DEFINER: it stays inlinable in the set-based readers (0259).
CREATE FUNCTION cognition_private.knowledge_text_parts_v1(p_text text, p_sha256 text)
RETURNS TABLE(part_no integer, part_text text, part_sha256 text) LANGUAGE sql IMMUTABLE AS $$
  SELECT 1, p_text, p_sha256 WHERE pg_catalog.octet_length(p_text) <= 8000
  UNION ALL
  SELECT s.n, s.part, public.reading_embedding_sha256_v1(s.part)
    FROM (SELECT (g.i + 1)::integer AS n, pg_catalog.substr(p_text, g.i * 1800 + 1, 2000) AS part
            FROM pg_catalog.generate_series(0, greatest(0, pg_catalog.ceil((pg_catalog.char_length(p_text) - 200) / 1800.0)::integer - 1)) g(i)
           WHERE pg_catalog.octet_length(p_text) > 8000) s
   WHERE pg_catalog.btrim(s.part) <> ''
$$;

-- An item may carry several entries of one configuration: one for each part.
ALTER TABLE cognition_private.knowledge_embeddings DROP CONSTRAINT cognition_knowledge_embeddings_pk;
ALTER TABLE cognition_private.knowledge_embeddings ADD CONSTRAINT cognition_knowledge_embeddings_pk
  PRIMARY KEY (user_id, item_kind, item_id, embedding_model, dimensions, text_format, content_sha256);

SELECT pg_temp.isr01_0291_edit('public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('count', 1, 'from', 'SELECT i.item_kind, i.item_id, i.embedding_text, i.content_sha256,', 'to', 'SELECT i.item_kind, i.item_id, q.part_text, q.part_sha256,'),
  jsonb_build_object('count', 2, 'from', 'content_sha256 = i.content_sha256)', 'to', 'content_sha256 = q.part_sha256)'),
  jsonb_build_object('count', 1, 'from', 'FROM cognition_private.unbarred_knowledge_items_v1(p_user_id) i
', 'to', 'FROM cognition_private.unbarred_knowledge_items_v1(p_user_id) i
    -- ISR-01 (0291): a text longer than the embedding input is offered part by part, every part an entry of the same item.
    CROSS JOIN LATERAL cognition_private.knowledge_text_parts_v1(i.embedding_text, i.content_sha256) q
'),
  jsonb_build_object('count', 1, 'from', 'ORDER BY i.item_at DESC, i.item_kind, i.item_id
', 'to', 'ORDER BY i.item_at DESC, i.item_kind, i.item_id, q.part_no
')));

SELECT pg_temp.isr01_0291_edit('public.server_record_knowledge_embedding_v1(uuid,text,bigint,text,uuid,text,integer,text,real[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$IF v_item.content_sha256 <> p_content_sha256 THEN$e$, 'to', $e$-- ISR-01 (0291): the digest must be the item's current text, or one of its parts when the text is longer than the input.
  IF NOT EXISTS (SELECT 1 FROM cognition_private.knowledge_text_parts_v1(v_item.embedding_text, v_item.content_sha256) q WHERE q.part_sha256 = p_content_sha256) THEN$e$),
  jsonb_build_object('count', 1, 'from', $e$     AND e.dimensions = p_dimensions AND e.text_format = 1;
  GET DIAGNOSTICS$e$, 'to', $e$     AND e.dimensions = p_dimensions AND e.text_format = 1
     -- ISR-01 (0291): the entries of the item's other current parts stand.
     AND NOT EXISTS (SELECT 1 FROM cognition_private.knowledge_text_parts_v1(v_item.embedding_text, v_item.content_sha256) q WHERE q.part_sha256 = e.content_sha256);
  GET DIAGNOSTICS$e$)));

SELECT pg_temp.isr01_0291_edit('public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamptz,integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$    SELECT i.item_kind AS kind, i.item_id AS id, 1 - (e.embedding OPERATOR(extensions.<=>) v_query) AS sim
      FROM items i JOIN cognition_private.knowledge_embeddings e
$e$, 'to', $e$    -- ISR-01 (0291): an item whose text is indexed in parts is as near as its nearest part, and is ONE candidate.
    SELECT i.item_kind AS kind, i.item_id AS id, max(1 - (e.embedding OPERATOR(extensions.<=>) v_query)) AS sim
      FROM items i CROSS JOIN LATERAL cognition_private.knowledge_text_parts_v1(i.embedding_text, i.content_sha256) q
      JOIN cognition_private.knowledge_embeddings e
$e$),
  jsonb_build_object('count', 1, 'from', $e$AND e.content_sha256 = i.content_sha256
     WHERE v_query IS NOT NULL
$e$, 'to', $e$AND e.content_sha256 = q.part_sha256
     WHERE v_query IS NOT NULL
     GROUP BY i.item_kind, i.item_id
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. PRIVILEGES AND THE DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  -- Internals: executable by nobody but their owner.
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_catalog.pg_proc p
             WHERE (p.pronamespace = 'cognition_private'::regnamespace
                    AND p.proname IN ('estimated_item_tokens_v1', 'capture_lineage_shape_valid_v2', 'knowledge_formation_shape_valid_v2',
                                      'knowledge_organization_shape_valid_v2', 'knowledge_text_parts_v1', 'only_asked_deletions_since_v1', 'own_forget_capture_v1', 'record_asked_deletion_v1', 'formation_evidence_ids_v1', 'formation_evidence_admitted_v1'))
                OR (p.pronamespace = 'public'::regnamespace
                    AND p.proname IN ('complete_post_response_personal_capture_write_v8', 'complete_post_response_personal_capture_core_v8',
                                      'complete_post_response_personal_capture_attempts_v8', 'post_response_personal_capture_result_valid_v5',
                                      'post_response_personal_capture_skipped_result_valid_v2')) LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM service_role', fn); END IF;
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_catalog.pg_proc p
             WHERE p.pronamespace = 'public'::regnamespace
               AND p.proname IN ('complete_post_response_personal_capture_v8', 'background_known_memories_v4', 'background_turn_commands_v1', 'server_asked_deletion_capture_v1',
                                 'server_claim_formation_episode_v3', 'server_complete_formation_episode_v3') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  END LOOP;
END$$;

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_proc p WHERE position('set_config(''qandeel.knowledge_formation_writer'', ''FORMATION''' IN p.prosrc) > 0) <> 1 THEN
    RAISE EXCEPTION 'ISR01_0291_GUARD exactly one function may write what formation writes';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'cognition_private.knowledge_text_parts_v1(text,text)'::regprocedure
              AND (p.prosecdef OR p.proconfig IS NOT NULL)) THEN
    RAISE EXCEPTION 'ISR01_0291_GUARD the parts relation must stay inlinable SQL';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated') AND p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('complete_post_response_personal_capture_v8', 'complete_post_response_personal_capture_write_v8',
                                  'complete_post_response_personal_capture_core_v8', 'complete_post_response_personal_capture_attempts_v8',
                                  'background_known_memories_v4', 'background_turn_commands_v1', 'server_claim_formation_episode_v3',
                                  'server_complete_formation_episode_v3')
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0291_GUARD a client role executes a formation function';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0291_GUARD an application role executes a cognition_private internal';
  END IF;
END$$;
