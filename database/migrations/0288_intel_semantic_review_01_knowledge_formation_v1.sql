-- 0288 - ISR-01 ARC 2 / Stage 4 (Deep Personal Understanding), Step 2: Personal Knowledge Formation and Evolution.
--
-- WHAT THIS ADDS (and nothing else)
--   1. The formation writer's marker and admission. A person whose READING_FORMATION is ACTIVE has no Reading writer
--      today: 0252 stops the present one and nothing replaces it. The formation command below is that replacement. It
--      marks its own transaction (qandeel.knowledge_formation_writer) and is admitted on the tables 0252 / 0258 map to
--      READING_FORMATION, for a person whose READING_FORMATION is ACTIVE, and nowhere else. HELD still stops it. The
--      Memory tables need no admission: since 0272 Memory capture is stopped under CONSOLIDATION HELD only.
--   2. One more source in the closed vocabulary of Reading lifecycle transitions: KNOWLEDGE_FORMATION. The edges, the
--      optimistic version and the audit row are 0036's, unchanged.
--   3. The pending-matter facet of a Memory: three nullable columns on memory_retrieval_profiles (the Memory's living
--      state, 0172). It is a facet of personal knowledge, not a topic strand: the topic pipeline's OPEN_MATTER is not
--      read, written or changed here. Nothing schedules, notifies or polls on it (Stage 6).
--   4. public.complete_post_response_knowledge_formation_v1 - the ONE atomic formation commit. It calls the unchanged
--      capture command (complete_post_response_personal_capture_v6: its fences, voice-band rules, limits, consent fence,
--      result payload) and then, in the same transaction and only while READING_FORMATION is ACTIVE, applies what the
--      same model call read beyond Memories: Reading evidence and standing, new Readings, pending matters. A part that
--      is stale, ineligible or discarded by the consent fence is skipped on its own; it never undoes the Memories.
--
--   5. Episode-level formation: cognition_private.formation_episodes (the watermark of what was formed through, with a
--      leased, attempt-fenced claim) and its two service commands. One pass over the Memories a quiet stretch formed;
--      it reads no topic, no episode row and no consolidation work.
--
-- WHAT THIS DOES NOT DO
--   No topic is read to FORM anything and no topic table is named here: formation never waits for, asks for or depends
--   on a topic. One OPTIONAL association follows a formed Reading (PO 2026-12-22): where the turns in which its
--   supporting Memories were said already have a topic, that topic is recorded as the Reading's appearance, through the
--   existing reader (call_attention_turn_threads_v1) and the existing writer (record_thread_reading_appearance_v1, which
--   keeps its own write boundary). No topic, no association; a refusal or failure of it leaves the Reading as formed.
--   No interpretation / consolidation / stewardship object, no prompt, no activation mode, no effect key
--   and no provider budget is touched. A person in LEGACY is served byte for byte as before: the new function is not
--   called for them, and the one edited function answers the same for an unmarked transaction.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE FORMATION WRITER
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.formation_writer_v1() RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(pg_catalog.current_setting('qandeel.knowledge_formation_writer', true) = 'FORMATION', false)
$$;

CREATE FUNCTION cognition_private.formation_active_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.activation_modes m
                  WHERE m.user_id = p_user_id AND m.responsibility = 'READING_FORMATION' AND m.mode = 'ACTIVE')
$$;

CREATE FUNCTION cognition_private.formation_writer_admitted_v1(p_user_id uuid, p_relation text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.formation_writer_v1()
     AND coalesce(cognition_private.legacy_writer_responsibility_v1(p_relation) = 'READING_FORMATION', false)
     AND cognition_private.formation_active_v1(p_user_id)
$$;

-- The present (legacy) writer of a responsibility is stopped under ACTIVE / HELD (0252, 0271). The marked formation
-- writer is not the present writer: on a READING_FORMATION table of a person whose READING_FORMATION is ACTIVE it is the
-- responsibility's new writer. One counted replacement; an unmarked transaction reads exactly what it read before.
DO $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef('cognition_private.legacy_writer_stopped_v1(uuid,text)'::regprocedure);
  v_from text := $e$AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility NOT IN ('RECONCILIATION', 'CONSOLIDATION'))))$e$;
  v_to text := $e$AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility NOT IN ('RECONCILIATION', 'CONSOLIDATION'))))
     -- ISR-01 Stage 4 (0288): the marked formation writer is READING_FORMATION's new writer, never the stopped one.
     AND NOT cognition_private.formation_writer_admitted_v1(p_user_id, p_relation)$e$;
BEGIN
  IF (length(v_def) - length(replace(v_def, v_from, ''))) / length(v_from) <> 1 THEN
    RAISE EXCEPTION 'ISR01_0288_EDIT_MISMATCH legacy_writer_stopped_v1';
  END IF;
  EXECUTE replace(v_def, v_from, v_to);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. READING LIFECYCLE: ONE MORE SERVER-DERIVED SOURCE
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.hypothesis_lifecycle_transitions DROP CONSTRAINT hypothesis_lifecycle_transitions_source_check;
ALTER TABLE public.hypothesis_lifecycle_transitions ADD CONSTRAINT hypothesis_lifecycle_transitions_source_check
  CHECK (source IN ('AUTHENTICATED_TRANSITION', 'SYSTEM_GENERATION_ACTIVATION', 'KNOWLEDGE_FORMATION'));

DO $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef('public.transition_hypothesis_core_v1(uuid,uuid,integer,text,text)'::regprocedure);
  v_from text := $e$p_source NOT IN ('AUTHENTICATED_TRANSITION','SYSTEM_GENERATION_ACTIVATION')$e$;
  v_to text := $e$p_source NOT IN ('AUTHENTICATED_TRANSITION','SYSTEM_GENERATION_ACTIVATION','KNOWLEDGE_FORMATION')$e$;
BEGIN
  IF (length(v_def) - length(replace(v_def, v_from, ''))) / length(v_from) <> 1 THEN
    RAISE EXCEPTION 'ISR01_0288_EDIT_MISMATCH transition_hypothesis_core_v1';
  END IF;
  EXECUTE replace(v_def, v_from, v_to);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE PENDING-MATTER FACET OF A MEMORY
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.memory_retrieval_profiles
  ADD COLUMN pending_state text,
  ADD COLUMN pending_since timestamptz,
  ADD COLUMN pending_closed_at timestamptz,
  ADD CONSTRAINT memory_retrieval_profiles_pending_check CHECK (
    (pending_state IS NULL AND pending_since IS NULL AND pending_closed_at IS NULL)
    OR (pending_state = 'OPEN' AND pending_since IS NOT NULL AND pending_closed_at IS NULL)
    OR (pending_state IN ('RESOLVED', 'DROPPED') AND pending_since IS NOT NULL AND pending_closed_at IS NOT NULL));

CREATE INDEX memory_retrieval_profiles_pending_open_idx
  ON public.memory_retrieval_profiles (user_id, pending_since) WHERE pending_state = 'OPEN';

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE ATOMIC FORMATION COMMIT
-- ---------------------------------------------------------------------------------------------------------------------
-- p_formation (every key required, every list bounded; ids are the caller's verified ids, never the model's text):
--   { "readings":         [ { "id": uuid, "statement": text, "type": text, "domain": text,
--                             "supporting": [memory uuid], "contradicting": [memory uuid] } ]            (at most 2)
--     "moves":            [ { "readingId": uuid, "expectedVersion": int, "supporting": [memory uuid],
--                             "contradicting": [memory uuid], "standing": null | ACTIVE | SUPPORTED | MIXED | WEAK | RETIRED } ] (at most 4)
--     "pendingOpen":      [memory uuid]   (at most 6: this call's new Memories)
--     "pendingResolved":  [memory uuid]   (at most 6)
--     "pendingDropped":   [memory uuid]   (at most 6) }
CREATE FUNCTION cognition_private.knowledge_formation_shape_valid_v1(p_formation jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
BEGIN
  RETURN NOT (p_formation IS NULL OR jsonb_typeof(p_formation) <> 'object'
     OR (SELECT count(*) FROM jsonb_object_keys(p_formation)) <> 5
     OR NOT p_formation ?& ARRAY['readings', 'moves', 'pendingOpen', 'pendingResolved', 'pendingDropped']
     OR jsonb_typeof(p_formation -> 'readings') <> 'array' OR jsonb_array_length(p_formation -> 'readings') > 2
     OR jsonb_typeof(p_formation -> 'moves') <> 'array' OR jsonb_array_length(p_formation -> 'moves') > 4
     OR EXISTS (SELECT 1 FROM unnest(ARRAY['pendingOpen', 'pendingResolved', 'pendingDropped']) k(key)
                 WHERE jsonb_typeof(p_formation -> k.key) <> 'array' OR jsonb_array_length(p_formation -> k.key) > 6
                    OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_formation -> k.key) e(v)
                                WHERE jsonb_typeof(e.v) <> 'string' OR (e.v #>> '{}') !~ v_uuid))
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_formation -> 'readings') r(v)
                 WHERE jsonb_typeof(r.v) <> 'object'
                    OR NOT r.v ?& ARRAY['id', 'statement', 'type', 'domain', 'supporting', 'contradicting']
                    OR (SELECT count(*) FROM jsonb_object_keys(r.v)) <> 6
                    OR coalesce(r.v ->> 'id', '') !~ v_uuid
                    OR char_length(btrim(coalesce(r.v ->> 'statement', ''))) NOT BETWEEN 1 AND 600
                    OR jsonb_typeof(r.v -> 'supporting') <> 'array' OR jsonb_array_length(r.v -> 'supporting') NOT BETWEEN 1 AND 6
                    OR jsonb_typeof(r.v -> 'contradicting') <> 'array' OR jsonb_array_length(r.v -> 'contradicting') > 6
                    OR EXISTS (SELECT 1 FROM jsonb_array_elements((r.v -> 'supporting') || (r.v -> 'contradicting')) e(v)
                                WHERE jsonb_typeof(e.v) <> 'string' OR (e.v #>> '{}') !~ v_uuid))
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_formation -> 'moves') m(v)
                 WHERE jsonb_typeof(m.v) <> 'object'
                    OR NOT m.v ?& ARRAY['readingId', 'expectedVersion', 'supporting', 'contradicting', 'standing']
                    OR (SELECT count(*) FROM jsonb_object_keys(m.v)) <> 5
                    OR coalesce(m.v ->> 'readingId', '') !~ v_uuid
                    OR jsonb_typeof(m.v -> 'expectedVersion') <> 'number' OR (m.v ->> 'expectedVersion') !~ '^[1-9][0-9]{0,8}$'
                    OR jsonb_typeof(m.v -> 'supporting') <> 'array' OR jsonb_array_length(m.v -> 'supporting') > 4
                    OR jsonb_typeof(m.v -> 'contradicting') <> 'array' OR jsonb_array_length(m.v -> 'contradicting') > 4
                    OR EXISTS (SELECT 1 FROM jsonb_array_elements((m.v -> 'supporting') || (m.v -> 'contradicting')) e(v)
                                WHERE jsonb_typeof(e.v) <> 'string' OR (e.v #>> '{}') !~ v_uuid)
                    OR NOT (jsonb_typeof(m.v -> 'standing') = 'null'
                            OR coalesce(m.v ->> 'standing', '') IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'RETIRED'))));
END;$$;

-- The formation part, applied for one person in one conversation. The caller has passed its own fence and set the owner
-- token of the execution whose turn is the consent context; this function alone sets the writer's marker.
CREATE FUNCTION cognition_private.apply_knowledge_formation_v1(
  p_user_id uuid, p_session_id uuid, p_formation jsonb, p_new_memory_ids uuid[]
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item jsonb;
  v_id uuid;
  v_version integer;
  v_status text;
  v_standing text;
  v_memory uuid;
  v_touched integer;
  v_threads uuid[];
  v_thread uuid;
  v_ctx record;
BEGIN
  PERFORM pg_catalog.set_config('qandeel.knowledge_formation_writer', 'FORMATION', true);

  -- Pending matters. Opened only on a Memory this execution created; closed only when open; the person's own rows only.
  UPDATE public.memory_retrieval_profiles p
     SET pending_state = 'OPEN', pending_since = CURRENT_TIMESTAMP, pending_closed_at = NULL
   WHERE p.user_id = p_user_id AND p.pending_state IS NULL
     AND p.memory_id IN (SELECT (e.v #>> '{}')::uuid FROM jsonb_array_elements(p_formation -> 'pendingOpen') e(v))
     AND p.memory_id = ANY (coalesce(p_new_memory_ids, '{}'::uuid[]))
     AND EXISTS (SELECT 1 FROM public.memories m WHERE m.id = p.memory_id AND m.user_id = p.user_id AND m.status = 'ACTIVE');
  UPDATE public.memory_retrieval_profiles p
     SET pending_state = 'RESOLVED', pending_closed_at = CURRENT_TIMESTAMP
   WHERE p.user_id = p_user_id AND p.pending_state = 'OPEN'
     AND p.memory_id IN (SELECT (e.v #>> '{}')::uuid FROM jsonb_array_elements(p_formation -> 'pendingResolved') e(v));
  UPDATE public.memory_retrieval_profiles p
     SET pending_state = 'DROPPED', pending_closed_at = CURRENT_TIMESTAMP
   WHERE p.user_id = p_user_id AND p.pending_state = 'OPEN'
     AND p.memory_id IN (SELECT (e.v #>> '{}')::uuid FROM jsonb_array_elements(p_formation -> 'pendingDropped') e(v));

  -- Reading moves: evidence through the canonical update core (eligibility, version, hypothesis_updates), standing
  -- through the canonical transition core (0036 edges, audit row). One move that is stale, ineligible, already attached,
  -- not allowed or discarded by the consent fence is skipped whole; the others and the Memories stand.
  FOR v_item IN SELECT m.v FROM jsonb_array_elements(p_formation -> 'moves') WITH ORDINALITY m(v, o) ORDER BY m.o LOOP
    BEGIN
      v_id := (v_item ->> 'readingId')::uuid;
      v_version := (v_item ->> 'expectedVersion')::integer;
      SELECT h.status INTO v_status FROM public.hypotheses h
       WHERE h.id = v_id AND h.user_id = p_user_id AND h.version = v_version AND h.origin = 'SYSTEM_GENERATED'
         AND h.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK') FOR UPDATE;
      CONTINUE WHEN NOT FOUND;
      FOR v_memory IN SELECT (e.v #>> '{}')::uuid FROM jsonb_array_elements(v_item -> 'supporting') e(v) LOOP
        SELECT count(*) INTO v_touched FROM public.apply_hypothesis_evidence_update_core_v1(
          p_user_id, pg_catalog.gen_random_uuid(), v_id, v_version, 'memory:' || v_memory::text, 'SUPPORTING');
        IF v_touched <> 1 THEN RAISE EXCEPTION 'FORMATION_MOVE_SKIPPED' USING ERRCODE = '22023'; END IF;
        v_version := v_version + 1;
      END LOOP;
      FOR v_memory IN SELECT (e.v #>> '{}')::uuid FROM jsonb_array_elements(v_item -> 'contradicting') e(v) LOOP
        SELECT count(*) INTO v_touched FROM public.apply_hypothesis_evidence_update_core_v1(
          p_user_id, pg_catalog.gen_random_uuid(), v_id, v_version, 'memory:' || v_memory::text, 'CONTRADICTING');
        IF v_touched <> 1 THEN RAISE EXCEPTION 'FORMATION_MOVE_SKIPPED' USING ERRCODE = '22023'; END IF;
        v_version := v_version + 1;
      END LOOP;
      v_standing := v_item ->> 'standing';
      IF v_standing IS NOT NULL AND v_standing <> v_status THEN
        SELECT count(*) INTO v_touched FROM public.transition_hypothesis_core_v1(
          p_user_id, v_id, v_version, v_standing, 'KNOWLEDGE_FORMATION');
        IF v_touched <> 1 THEN RAISE EXCEPTION 'FORMATION_MOVE_SKIPPED' USING ERRCODE = '22023'; END IF;
      END IF;
    EXCEPTION WHEN SQLSTATE '22023' OR SQLSTATE 'PT409' THEN
      NULL;
    END;
  END LOOP;

  -- New Readings: created as the canonical system Reading of this conversation, evidence attached through the canonical
  -- attach (eligible Memories only), then admitted CANDIDATE -> ACTIVE as generation admits (0036). All or nothing each.
  FOR v_item IN SELECT r.v FROM jsonb_array_elements(p_formation -> 'readings') WITH ORDINALITY r(v, o) ORDER BY r.o LOOP
    BEGIN
      v_id := (v_item ->> 'id')::uuid;
      SELECT count(*) INTO v_touched FROM public.background_create_system_hypothesis_v1(
        p_user_id, v_id, btrim(v_item ->> 'statement'), v_item ->> 'type', v_item ->> 'domain',
        'CONVERSATION_SESSION:' || p_session_id::text, '{}'::text[], '{}'::text[]);
      IF v_touched <> 1 THEN RAISE EXCEPTION 'FORMATION_READING_SKIPPED' USING ERRCODE = '22023'; END IF;
      v_version := 1;
      FOR v_memory IN SELECT (e.v #>> '{}')::uuid FROM jsonb_array_elements(v_item -> 'supporting') e(v) LOOP
        SELECT count(*) INTO v_touched FROM public.background_attach_hypothesis_evidence_v1(
          p_user_id, v_id, 'memory:' || v_memory::text, 'SUPPORTING');
        IF v_touched <> 1 THEN RAISE EXCEPTION 'FORMATION_READING_SKIPPED' USING ERRCODE = '22023'; END IF;
        v_version := v_version + 1;
      END LOOP;
      FOR v_memory IN SELECT (e.v #>> '{}')::uuid FROM jsonb_array_elements(v_item -> 'contradicting') e(v) LOOP
        SELECT count(*) INTO v_touched FROM public.background_attach_hypothesis_evidence_v1(
          p_user_id, v_id, 'memory:' || v_memory::text, 'CONTRADICTING');
        IF v_touched <> 1 THEN RAISE EXCEPTION 'FORMATION_READING_SKIPPED' USING ERRCODE = '22023'; END IF;
        v_version := v_version + 1;
      END LOOP;
      SELECT count(*) INTO v_touched FROM public.transition_hypothesis_core_v1(
        p_user_id, v_id, v_version, 'ACTIVE', 'SYSTEM_GENERATION_ACTIVATION');
      IF v_touched <> 1 THEN RAISE EXCEPTION 'FORMATION_READING_SKIPPED' USING ERRCODE = '22023'; END IF;
      -- THE OPTIONAL TOPIC ASSOCIATION (see the header). The Reading above is formed whatever happens here: each step is
      -- its own block, and nothing in it is a condition of anything else. The topics are those ALREADY established for
      -- the turns in which the Reading's supporting Memories were said; formation establishes, names and asks for none.
      BEGIN
        v_threads := ARRAY(
          SELECT DISTINCT t.thread_id
            FROM pg_catalog.jsonb_array_elements(v_item -> 'supporting') e(v)
            JOIN public.memory_subject_attributions a ON a.memory_id = (e.v #>> '{}')::uuid AND a.user_id = p_user_id
            JOIN public.post_response_intelligence_executions x ON x.id = a.execution_id AND x.user_id = p_user_id
            CROSS JOIN LATERAL voice_private.call_attention_turn_threads_v1(x.source_turn_id) t(thread_id)
           LIMIT 8);
        IF pg_catalog.cardinality(v_threads) > 0 THEN
          SELECT c.session_id, c.session_position, c.same_sp_event_sequence, c.world_version INTO v_ctx
            FROM public.historical_capture_begin_v1(p_user_id, p_session_id, false) c;
          IF v_ctx.session_id = p_session_id AND v_ctx.session_position IS NOT NULL THEN
            FOREACH v_thread IN ARRAY v_threads LOOP
              BEGIN
                PERFORM 1 FROM public.record_thread_reading_appearance_v1(
                  p_user_id, p_session_id, v_thread, v_id, v_ctx.session_position, v_ctx.same_sp_event_sequence, v_ctx.world_version);
              EXCEPTION WHEN OTHERS THEN
                NULL;
              END;
            END LOOP;
          END IF;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    EXCEPTION WHEN SQLSTATE '22023' OR SQLSTATE 'PT409' OR SQLSTATE '23505' OR SQLSTATE '23514' THEN
      NULL;
    END;
  END LOOP;

  PERFORM pg_catalog.set_config('qandeel.knowledge_formation_writer', '', true);
END;$$;

CREATE FUNCTION public.complete_post_response_knowledge_formation_v1(
  p_execution_id uuid, p_memory_ids uuid[], p_types text[], p_contents text[], p_importances double precision[],
  p_expires_at timestamptz[], p_slots text[], p_temporals text[], p_subjects text[], p_person_names text[],
  p_person_relations text[], p_index_memory_ids uuid[], p_index_slots text[], p_index_temporals text[],
  p_term_memory_ids uuid[], p_terms text[], p_reaffirmed_memory_ids uuid[], p_ended_memory_ids uuid[],
  p_forget_memory_ids uuid[], p_correct_memory_ids uuid[], p_correct_new_ids uuid[], p_correct_types text[],
  p_correct_contents text[], p_correct_importances double precision[], p_correct_slots text[], p_correct_temporals text[],
  p_correct_person_names text[], p_correct_person_relations text[], p_confirmed_memory_ids uuid[],
  p_formation jsonb, p_attempt integer
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_exec public.post_response_intelligence_executions;
  v_result text;
BEGIN
  -- Shape first: a malformed command writes nothing at all (the Memories included).
  IF NOT coalesce(cognition_private.knowledge_formation_shape_valid_v1(p_formation), false) THEN
    RAISE EXCEPTION 'INVALID_KNOWLEDGE_FORMATION' USING ERRCODE = '22023';
  END IF;

  -- The Memories: the unchanged capture command - its owner fence, limits, voice-band rules, consent fence and result.
  v_result := public.complete_post_response_personal_capture_v6(p_execution_id, p_memory_ids, p_types, p_contents,
    p_importances, p_expires_at, p_slots, p_temporals, p_subjects, p_person_names, p_person_relations, p_index_memory_ids,
    p_index_slots, p_index_temporals, p_term_memory_ids, p_terms, p_reaffirmed_memory_ids, p_ended_memory_ids,
    p_forget_memory_ids, p_correct_memory_ids, p_correct_new_ids, p_correct_types, p_correct_contents,
    p_correct_importances, p_correct_slots, p_correct_temporals, p_correct_person_names, p_correct_person_relations,
    p_confirmed_memory_ids, p_attempt);
  IF v_result IS DISTINCT FROM 'COMPLETED' THEN RETURN v_result; END IF;

  SELECT * INTO v_exec FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id;
  -- Formation is the ACTIVE writer or no writer. A mode that changed after the dispatcher's test keeps the Memories
  -- (the capture's own rules decided them) and forms nothing further.
  IF NOT cognition_private.formation_active_v1(v_exec.user_id) THEN RETURN v_result; END IF;

  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  PERFORM cognition_private.apply_knowledge_formation_v1(v_exec.user_id, v_exec.session_id, p_formation,
    coalesce(p_memory_ids, '{}'::uuid[]) || coalesce(p_correct_new_ids, '{}'::uuid[]));
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. EPISODE-LEVEL FORMATION: ONE PASS OVER WHAT THE TURNS OF A STRETCH OF CONVERSATION FORMED
-- ---------------------------------------------------------------------------------------------------------------------
-- A stretch of conversation that has gone quiet is read once more as a whole: not its text again (each turn was read
-- once, by its own formation call) but the Memories those calls formed, beside what was already known and the person's
-- Readings. It depends on nothing of the topic pipeline: no episode row, no consolidation work, no topic.
--
-- The WATERMARK is the conversation's last post-response execution whose capture completed. A row here says "formed
-- through that execution": CLAIMED while a worker holds it (a lease; a crashed or failed worker's claim expires and is
-- taken again, at most three attempts), DONE once committed, EXHAUSTED after the third lost attempt (visible, never
-- silent). What is due is DERIVED on every ask from the ledger and the Memories themselves, so a restart, a repeated ask
-- or two workers at once can neither lose a stretch nor form it twice (the unique key and the attempt fence).
CREATE TABLE cognition_private.formation_episodes (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  through_execution_id uuid NOT NULL,
  through_at timestamptz NOT NULL,
  state text NOT NULL,
  attempt integer NOT NULL DEFAULT 1,
  claimed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  lease_until timestamptz NOT NULL,
  completed_at timestamptz,
  CONSTRAINT cognition_formation_episodes_user_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT cognition_formation_episodes_session_fk FOREIGN KEY (session_id, user_id)
    REFERENCES public.conversation_sessions(id, user_id) ON DELETE CASCADE,
  CONSTRAINT cognition_formation_episodes_once UNIQUE (session_id, through_execution_id),
  CONSTRAINT cognition_formation_episodes_state_check CHECK (state IN ('CLAIMED', 'DONE', 'EXHAUSTED')),
  CONSTRAINT cognition_formation_episodes_attempt_check CHECK (attempt BETWEEN 1 AND 3),
  CONSTRAINT cognition_formation_episodes_done_check CHECK ((state = 'CLAIMED') = (completed_at IS NULL))
);
CREATE INDEX cognition_formation_episodes_session_idx ON cognition_private.formation_episodes (session_id, through_at DESC);
-- THE CLAIM'S OWN READS (PO 2026-12-22, the claim query's indexing posture). The worker asks, on every tick, for the
-- conversations whose understanding effect completed in the last seven days; without these two indexes that is a scan of
-- every effect row of every turn ever taken, and one scan of every execution per conversation considered (its RUNNING
-- test and its stretch). The first bounds the window to the completed understanding effects inside it; the second
-- answers "this conversation's executions". Additive: no existing reader changes its result.
CREATE INDEX post_response_intelligence_effects_understanding_done_idx
  ON public.post_response_intelligence_effects (completed_at) INCLUDE (execution_id)
  WHERE effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND state = 'COMPLETED';
CREATE INDEX post_response_intelligence_executions_session_idx
  ON public.post_response_intelligence_executions (session_id, state);

-- Claims at most one due stretch and answers everything the one model call reads: ids, text and standing only, for the
-- claiming worker. p_quiet_ms: how long the conversation's last capture must have been complete (the worker passes the
-- episode silence). A stretch is due when it formed at least two live Memories since the previous watermark: one Memory
-- is the turn's own business, and a stretch that formed nothing has nothing to read.
CREATE FUNCTION cognition_private.formation_stretch_memories_v1(p_user_id uuid, p_session_id uuid, p_through_at timestamptz)
RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  -- The live Memories this conversation formed after its last finished stretch and up to p_through_at.
  SELECT coalesce(array_agg(DISTINCT m.id), '{}'::uuid[])
    FROM public.memories m
    JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
    JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id AND e.session_id = p_session_id
    JOIN public.post_response_intelligence_effects f
      ON f.execution_id = e.id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'COMPLETED'
   WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
     AND f.completed_at > (SELECT coalesce(max(d.through_at), '-infinity'::timestamptz)
                             FROM cognition_private.formation_episodes d
                            WHERE d.session_id = p_session_id AND d.state IN ('DONE', 'EXHAUSTED'))
     AND f.completed_at <= p_through_at
$$;

CREATE FUNCTION public.server_claim_formation_episode_v1(p_quiet_ms integer, p_lease_ms integer)
RETURNS TABLE (episode_id uuid, user_id uuid, session_id uuid, attempt integer, material jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_due record;
  v_row cognition_private.formation_episodes;
  v_new uuid[];
  v_cut_at timestamptz;
  v_cut_execution uuid;
BEGIN
  IF p_quiet_ms IS NULL OR p_quiet_ms NOT BETWEEN 60000 AND 86400000 OR p_lease_ms IS NULL OR p_lease_ms NOT BETWEEN 30000 AND 600000 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  FOR v_due IN
    SELECT last.user_id, last.session_id, last.execution_id, last.completed_at
      FROM (SELECT DISTINCT ON (e.session_id) e.user_id, e.session_id, e.id AS execution_id, f.completed_at
              FROM public.post_response_intelligence_executions e
              JOIN public.post_response_intelligence_effects f
                ON f.execution_id = e.id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'COMPLETED'
             WHERE f.completed_at > CURRENT_TIMESTAMP - interval '7 days'
               AND cognition_private.formation_active_v1(e.user_id)
             ORDER BY e.session_id, f.completed_at DESC, e.id) last
     WHERE last.completed_at < CURRENT_TIMESTAMP - pg_catalog.make_interval(secs => p_quiet_ms / 1000.0)
       -- Nothing of this conversation is still being worked on: the stretch is whole.
       AND NOT EXISTS (SELECT 1 FROM public.post_response_intelligence_executions r
                        WHERE r.session_id = last.session_id AND r.state = 'RUNNING')
       AND NOT EXISTS (SELECT 1 FROM cognition_private.formation_episodes d
                        WHERE d.session_id = last.session_id AND d.through_execution_id = last.execution_id
                          AND (d.state <> 'CLAIMED' OR d.lease_until > pg_catalog.clock_timestamp()))
       -- A stretch is offered only when it formed at least two Memories. The test is part of the SELECTION, before the
       -- limit: a quiet conversation that formed less is never among the twenty, so it cannot keep a due one waiting.
       AND cardinality(cognition_private.formation_stretch_memories_v1(last.user_id, last.session_id, last.completed_at)) >= 2
     ORDER BY last.completed_at
     LIMIT 20
  LOOP
    v_new := cognition_private.formation_stretch_memories_v1(v_due.user_id, v_due.session_id, v_due.completed_at);
    CONTINUE WHEN cardinality(v_new) < 2;
    -- A LONG STRETCH IS READ IN PARTS, NEVER CUT (PO 2026-12-22, amendment 3C). One pass reads at most twelve formed
    -- Memories (the bounded context of one call). When the stretch formed more, this claim takes it only through the last
    -- turn that keeps the part within twelve (always at least its first turn), and its watermark stops there: the rest
    -- stays due and is the next claim's part, in order. Nothing formed is skipped by the episode pass.
    IF cardinality(v_new) > 12 THEN
      SELECT c.completed_at, c.execution_id INTO v_cut_at, v_cut_execution
        FROM (SELECT x.completed_at, x.execution_id,
                     sum(x.n) OVER (ORDER BY x.completed_at, x.execution_id) AS running,
                     row_number() OVER (ORDER BY x.completed_at, x.execution_id) AS position
                FROM (SELECT f.completed_at, e.id AS execution_id, count(DISTINCT m.id) AS n
                        FROM public.memories m
                        JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
                        JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id AND e.session_id = v_due.session_id
                        JOIN public.post_response_intelligence_effects f
                          ON f.execution_id = e.id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'COMPLETED'
                       WHERE m.id = ANY (v_new) AND m.user_id = v_due.user_id
                       GROUP BY f.completed_at, e.id) x) c
       WHERE c.running <= 12 OR c.position = 1
       ORDER BY c.position DESC
       LIMIT 1;
      v_due.execution_id := v_cut_execution;
      v_due.completed_at := v_cut_at;
      v_new := cognition_private.formation_stretch_memories_v1(v_due.user_id, v_due.session_id, v_due.completed_at);
      CONTINUE WHEN cardinality(v_new) < 2;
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
    -- Another worker took it first, or its third claim just expired (EXHAUSTED): the next due stretch.
    CONTINUE WHEN NOT FOUND OR v_row.state <> 'CLAIMED';

    RETURN QUERY SELECT v_row.id, v_row.user_id, v_row.session_id, v_row.attempt, jsonb_build_object(
      'formed', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'type', m.type, 'content', m.content,
                          'subject', public.memory_subject_v1(m.user_id, m.id), 'temporal', p.temporal, 'pending', p.pending_state)
                          ORDER BY m.created_at, m.id), '[]'::jsonb)
                   FROM public.memories m LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
                  WHERE m.id = ANY (v_new) AND m.user_id = v_row.user_id),
      'known', (SELECT coalesce(jsonb_agg(k.item ORDER BY k.pending_first, k.created_at DESC), '[]'::jsonb)
                  FROM (SELECT jsonb_build_object('id', m.id, 'type', m.type, 'content', m.content,
                                 'subject', public.memory_subject_v1(m.user_id, m.id), 'temporal', p.temporal, 'pending', p.pending_state) AS item,
                               (p.pending_state IS DISTINCT FROM 'OPEN') AS pending_first, m.created_at
                          FROM public.memories m
                          LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
                         WHERE m.user_id = v_row.user_id AND m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
                           AND NOT m.id = ANY (v_new) AND p.ended_at IS NULL
                           AND m.id IN (SELECT c.memory_id FROM public.canonical_eligible_memory_ids_v1(v_row.user_id, CURRENT_TIMESTAMP) c)
                         ORDER BY (p.pending_state IS DISTINCT FROM 'OPEN'), m.created_at DESC
                         LIMIT 40) k),
      'readings', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'version', h.version, 'status', h.status, 'statement', h.statement,
                            'evidence', to_jsonb(h.supporting_evidence_ids || h.contradicting_evidence_ids)) ORDER BY h.updated_at DESC), '[]'::jsonb)
                     FROM (SELECT * FROM public.hypotheses h0
                            WHERE h0.user_id = v_row.user_id AND h0.origin = 'SYSTEM_GENERATED' AND h0.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK')
                            ORDER BY h0.updated_at DESC LIMIT 12) h));
    RETURN;
  END LOOP;
  RETURN;
END;$$;

-- Commits one stretch: only the attempt that holds the claim, once (the attempt is the fence: a lapsed lease nobody has
-- re-claimed still commits, a re-claimed one answers NO_OP). The formation part
-- is 0288's own (same shape, same canonical cores, same skip-not-fail, same consent fence under the watermark execution's
-- turn). A stretch opens no pending matter (a matter opens on the turn that states it).
CREATE FUNCTION public.server_complete_formation_episode_v1(p_episode_id uuid, p_attempt integer, p_formation jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row cognition_private.formation_episodes;
  v_attempt integer;
BEGIN
  IF p_episode_id IS NULL OR p_attempt IS NULL
     OR NOT coalesce(cognition_private.knowledge_formation_shape_valid_v1(p_formation), false)
     OR jsonb_array_length(p_formation -> 'pendingOpen') <> 0 THEN
    RAISE EXCEPTION 'INVALID_KNOWLEDGE_FORMATION' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_row FROM cognition_private.formation_episodes d WHERE d.id = p_episode_id FOR UPDATE;
  IF NOT FOUND OR v_row.state <> 'CLAIMED' OR v_row.attempt <> p_attempt THEN RETURN 'NO_OP'; END IF;
  IF cognition_private.formation_active_v1(v_row.user_id) THEN
    SELECT e.attempt_count INTO v_attempt FROM public.post_response_intelligence_executions e WHERE e.id = v_row.through_execution_id;
    IF FOUND THEN
      PERFORM public.post_response_owner_enter_v1(v_row.through_execution_id, v_attempt);
      PERFORM cognition_private.apply_knowledge_formation_v1(v_row.user_id, v_row.session_id, p_formation, '{}'::uuid[]);
      PERFORM public.post_response_owner_leave_v1();
    END IF;
  END IF;
  UPDATE cognition_private.formation_episodes d
     SET state = 'DONE', completed_at = pg_catalog.clock_timestamp()
   WHERE d.id = v_row.id;
  RETURN 'COMPLETED';
END;$$;

ALTER TABLE cognition_private.formation_episodes OWNER TO postgres;
ALTER TABLE cognition_private.formation_episodes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.formation_episodes FROM PUBLIC;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.formation_episodes', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. PRIVILEGES
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.formation_writer_v1()', 'cognition_private.formation_active_v1(uuid)',
      'cognition_private.formation_writer_admitted_v1(uuid,text)', 'cognition_private.knowledge_formation_shape_valid_v1(jsonb)',
      'cognition_private.formation_stretch_memories_v1(uuid,uuid,timestamp with time zone)',
      'cognition_private.apply_knowledge_formation_v1(uuid,uuid,jsonb,uuid[])'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_catalog.pg_proc p
             WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('complete_post_response_knowledge_formation_v1',
                   'server_claim_formation_episode_v1', 'server_complete_formation_episode_v1') LOOP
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
-- 7. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  -- An unmarked transaction is never the formation writer, for anyone, on any table.
  IF cognition_private.formation_writer_v1()
     OR cognition_private.formation_writer_admitted_v1(NULL, 'public.hypotheses') THEN
    RAISE EXCEPTION 'ISR01_0288_GUARD unmarked transaction admitted';
  END IF;
  -- The marker is set by exactly one function.
  IF (SELECT count(*) FROM pg_catalog.pg_proc p WHERE p.prosrc LIKE '%set_config(''qandeel.knowledge_formation_writer''%') <> 1 THEN
    RAISE EXCEPTION 'ISR01_0288_GUARD marker writers';
  END IF;
  -- The admission covers READING_FORMATION tables only: never a Memory table (and never a topic table: the verifier proves
  -- that one, so that this migration names no topic relation at all - the optional association above goes through two
  -- existing functions, and the Reading's topic appearance is a READING_FORMATION table, admitted like the Reading).
  PERFORM pg_catalog.set_config('qandeel.knowledge_formation_writer', 'FORMATION', true);
  IF cognition_private.formation_writer_admitted_v1(NULL, 'public.memories')
     OR cognition_private.formation_writer_admitted_v1(NULL, 'public.hypotheses') THEN
    PERFORM pg_catalog.set_config('qandeel.knowledge_formation_writer', '', true);
    RAISE EXCEPTION 'ISR01_0288_GUARD admission too wide';
  END IF;
  PERFORM pg_catalog.set_config('qandeel.knowledge_formation_writer', '', true);
END$$;
