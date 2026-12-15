-- =====================================================================================================================
-- 0236 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.0: the IMMEDIATE-EXCLUSION fences on the PRESENT
--        architecture's knowledge paths (the write fence of every knowledge writer, the read fence of the knowledge reads).
--
-- Authority: the ISR-01 Phase C implementation contract v1 §4.1–4.8 and its approval annex v1 §4 (immediate knowledge
-- exclusion): a deletion (suppression mark), a pause or a withdrawal stops use at once. Every read that supplies knowledge
-- filters on the consent state and the suppression marks AT READ TIME; every result that records knowledge checks, IN ITS
-- OWN COMMITTING TRANSACTION and under the person's lock shared with the commands, that consent still permits under the
-- epoch its work began with and that no input or lineage subject is barred - otherwise it records nothing but its outcome.
-- 0235 installed the consent, the marks, the epoch and the fence primitives; this migration wires them into the writers
-- and readers that exist today. It changes no reply, no provider, no queue order, no permit and no latency rule.
--
-- EVIDENCE vs INTERPRETATION. The conversation's own evidence (turns, conversation_units, their batches) is NEVER fenced:
-- a paused person's turns still commit. Only the interpretation layers and the derived knowledge are.
--
-- 1. THE EPOCH A WORK BEGAN WITH: EVIDENCE EPOCH STAMPS (the mechanism chosen; contract §4.4).
--    The analysing work of the present architecture does not carry an epoch from its start to its commit (its writers are
--    SQL coordinators driven by queues, retries and recovery readers). Instead the epoch is STAMPED ON THE EVIDENCE: when a
--    conversation turn (or a live call) is inserted, an AFTER INSERT trigger records the person's epoch and whether analysis
--    was permitted at that moment (cognition_private.evidence_epochs; a row is written only when it differs from the default
--    "epoch 1, permitted", so a database without any consent act gains no row at all). Every analysis of a turn began after
--    that turn existed, so the turn's stamp is the epoch its work began with. This is the simplest sound mechanism:
--      * deterministic under races: a command that commits after the stamp advances the epoch, so the stamp no longer
--        matches and the late result is discarded (the stamp is read without a lock; a command still in flight at stamp
--        time is invisible, which can only make the stamp OLDER - never let a result through);
--      * no backfill: a turn of a paused (or not granted) period is stamped "not permitted" and is never analysed, before
--        or after a resume; a retry, a redelivery, a restart or a recovery reader meets the same stamp;
--      * conservative: any command (suppression included) discards every analysis still in flight of the person's earlier
--        turns; such turns complete provider-free (kept whole and uncertain), as an outage would leave them.
-- 2. THE LOCK. 0235's head row lock cannot serialise a writer against a command for a person who has no head yet (a SELECT
--    does not wait for an uncommitted INSERT). lock_person_v1 therefore first takes a transaction advisory lock on the
--    person (exclusive for a command, shared for a writer); the writers' fence takes the same lock SHARED and the head
--    FOR SHARE when it exists, and never creates a head. Commands and writers are thus serialised for every person.
--    LOCK ORDER (deadlock freedom). Within the person's lock the order is fixed: the ADVISORY lock first, then the HEAD row
--    (FOR UPDATE by a command, FOR SHARE by a writer's fence), then data rows. A COMMAND takes nothing else after the head:
--    it writes only cognition_private rows of the same person, so it never waits for a data row while holding the advisory
--    lock. A WRITER reaches the fence from inside its own transaction (a BEFORE INSERT trigger), so the data rows it locked
--    earlier (the session clock, the call's attention lock, its execution) are already held; it then takes only SHARED
--    locks, which never wait for another writer. The one hazard is the lock QUEUE: a command WAITING for the exclusive lock
--    would make a second writer's shared request wait behind it, and if that second writer holds a data row the first
--    writer needs, the three would form a cycle. A command therefore first TRIES the exclusive lock without queueing
--    (pg_try_advisory_xact_lock, every 50 ms for up to 1 s) so later shared requests are granted at once; only after that
--    does it queue (and PostgreSQL's deadlock detector remains the last resort, answering 40P01, a transient refusal).
-- 3. THE WRITE FENCE: BEFORE INSERT TRIGGERS on every knowledge table (cognition_private.knowledge_write_fence_v1), so no
--    writer body that earlier migrations pin (by digest or by body checks) is rewritten. A trigger resolves the row's
--    lineage (its committing unit's source turn, the execution's source turn, the call, the post-response execution named
--    by the transaction's owner token) and its subjects (session, unit, thread, emerging focus, Reading, Memory), and calls
--    cognition_private.evidence_fence_v1. A refusal raises 55000 COGNITION_KNOWLEDGE_DISCARDED (DETAIL: the outcome) and the
--    writer's transaction records nothing. Rows that carry no interpretation - the explicit "uncertain" outcome a
--    provider-free completion records (FUNCTION_UNRESOLVED / UNRESOLVED_ATTENTION / NO_THREAD_ACTION) - are exempt by the
--    triggers' WHEN clauses: the unit chain refused by the fence commits its units with that explicit outcome and nothing of
--    the interpretation layers. The API asks server_cognition_evidence_v1 before any provider request and completes the
--    analysis provider-free when the evidence is not permitted.
--    The thread understanding writer (server_record_thread_semantic_knowledge_v1) fences inline and answers DISCARDED.
-- 4. THE READ FENCE, at read time, by two rules (directive §3.D):
--      * SUPPRESSION (a deleted item or conversation) bars the item EVERYWHERE - analysis, reply context, and the owner's
--        own screens and Replay;
--      * CONSENT (pause / withdrawal) bars USE - analysis inputs and reply context - but not the owner's own view of their
--        own records.
--    Analysis and reply context (consent and marks): get_my_reading_context_v5, read_him_brain_context_for_turn_v1 (the
--    reply's Brain Context), background_read_him_brain_context_source_v1 (its materialization input), the embedding work
--    reader, server_cognition_read_filter_v1 (the API's filter of the Memories and Readings it supplies; now with the
--    Readings of a barred conversation) - and in the API the memory retriever's knowledge picture and recall.
--    The owner's own view (marks only): get_my_thread_knowledge_v2 (the topic page), server_read_thread_relations_v1 (and
--    with it thread_relations_known_v1: the topic page, Replay), get_user_current_personal_world_v1 (the personal world),
--    replay_private.read_my_replay_moment_analysis_v4 (Replay's moment analysis), and in the API the Memory control list
--    through server_cognition_suppression_filter_v1.
--    Each SQL reader is rewritten from its LIVE definition by declared, counted text edits (section 7), so nothing else of
--    it changes. The live call's attention SETTLEMENT confirms an attention subject only when the fence still proceeds
--    (otherwise it expires it): a settlement is a sweep for every person and must never fail on one person's refusal.
-- 5. A REFUSAL IS TERMINAL. The fence's 55000 COGNITION_KNOWLEDGE_DISCARDED is deterministic; the API never retries it: the
--    unit chain completes provider-free at once, a post-response execution records SKIPPED / NOT_ELIGIBLE at stage
--    COGNITION_KNOWLEDGE_DISCARDED, and the live call's attention stops (FENCED). The meaning-index worker's refused batch
--    is not offered again: the work reader (section 7e) no longer lists a barred Reading or a person whose consent bars use.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. EVIDENCE EPOCH STAMPS
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.evidence_epochs (
    evidence_id uuid NOT NULL,
    user_id uuid NOT NULL,
    epoch bigint NOT NULL,
    analysis_permitted boolean NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_evidence_epochs_pk PRIMARY KEY (evidence_id),
    CONSTRAINT cognition_evidence_epochs_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_evidence_epochs_epoch_check CHECK (epoch >= 1)
);
CREATE INDEX cognition_evidence_epochs_user_idx ON cognition_private.evidence_epochs (user_id);
CREATE TRIGGER cognition_evidence_epochs_append_only BEFORE UPDATE OR DELETE ON cognition_private.evidence_epochs
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();

-- The person's head as the fences read it: an absent head is NOT_GRANTED at epoch 1 (as server_cognition_begin_v1).
CREATE FUNCTION cognition_private.head_or_default_v1(p_user_id uuid, p_head cognition_private.consent_heads)
RETURNS cognition_private.consent_heads
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads := p_head;
BEGIN
  IF v_head.user_id IS NULL THEN
    v_head.user_id := p_user_id; v_head.consent_state := 'NOT_GRANTED'; v_head.epoch := 1;
  END IF;
  RETURN v_head;
END$$;

CREATE FUNCTION cognition_private.stamp_evidence_epoch_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_permitted boolean;
BEGIN
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = NEW.user_id;
  v_head := cognition_private.head_or_default_v1(NEW.user_id, v_head);
  v_permitted := cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head));
  IF v_head.epoch > 1 OR NOT v_permitted THEN
    INSERT INTO cognition_private.evidence_epochs (evidence_id, user_id, epoch, analysis_permitted)
    VALUES (NEW.id, NEW.user_id, v_head.epoch, v_permitted)
    ON CONFLICT (evidence_id) DO NOTHING;
  END IF;
  RETURN NULL;
END$$;
CREATE TRIGGER conversation_turns_cognition_evidence_epoch AFTER INSERT ON public.conversation_turns
    FOR EACH ROW EXECUTE FUNCTION cognition_private.stamp_evidence_epoch_v1();
CREATE TRIGGER calls_cognition_evidence_epoch AFTER INSERT ON voice_private.calls
    FOR EACH ROW EXECUTE FUNCTION cognition_private.stamp_evidence_epoch_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PERSON'S LOCK (commands exclusive, writers shared), before the head row lock
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.person_lock_key_v1(p_user_id uuid) RETURNS bigint
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT pg_catalog.hashtextextended('cognition-person:' || p_user_id::text, 0) $$;

CREATE OR REPLACE FUNCTION cognition_private.lock_person_v1(p_user_id uuid, p_exclusive boolean)
RETURNS cognition_private.consent_heads
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_try integer;
  v_got boolean := false;
BEGIN
  -- ISR-01 (0236): the person's advisory lock first, so a writer whose fence finds no head is still serialised with a
  -- command that creates it.
  IF p_exclusive THEN
    -- Not queued at first (see the header's LOCK ORDER): a queued exclusive request would hold later writers' shared
    -- requests behind it. Up to 1 s of attempts, then the ordinary wait.
    FOR v_try IN 1..20 LOOP
      v_got := pg_catalog.pg_try_advisory_xact_lock(cognition_private.person_lock_key_v1(p_user_id));
      EXIT WHEN v_got;
      PERFORM pg_catalog.pg_sleep(0.05);
    END LOOP;
    IF NOT v_got THEN
      PERFORM pg_catalog.pg_advisory_xact_lock(cognition_private.person_lock_key_v1(p_user_id));
    END IF;
  ELSE
    PERFORM pg_catalog.pg_advisory_xact_lock_shared(cognition_private.person_lock_key_v1(p_user_id));
  END IF;
  INSERT INTO cognition_private.consent_heads (user_id) SELECT u.id FROM public.users u WHERE u.id = p_user_id
  ON CONFLICT (user_id) DO NOTHING;
  IF p_exclusive THEN
    SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id FOR UPDATE;
  ELSE
    SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id FOR SHARE;
  END IF;
  RETURN v_head;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE BARS AND THE EVIDENCE FENCE
-- ---------------------------------------------------------------------------------------------------------------------
-- Existing knowledge may be used (0235's read filter: no head = usable; else knowledge_usable_v1 of the state).
CREATE FUNCTION cognition_private.knowledge_usable_for_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT NOT EXISTS (SELECT 1 FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id
                      AND NOT cognition_private.knowledge_usable_v1(cognition_private.state_of_v1(h)))
$$;

-- A Reading is barred by its own mark or by the mark of the conversation it was formed in (its CONVERSATION_SESSION scope).
CREATE FUNCTION cognition_private.reading_barred_v1(p_user_id uuid, p_hypothesis_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.subject_barred_v1(p_user_id, 'READING', p_hypothesis_id)
      OR EXISTS (SELECT 1 FROM public.hypotheses h JOIN cognition_private.suppression_marks m
                   ON m.user_id = p_user_id AND m.subject_kind = 'SESSION' AND h.scope = 'CONVERSATION_SESSION:' || m.subject_id::text
                  WHERE h.id = p_hypothesis_id AND h.user_id = p_user_id)
$$;

-- The person's barred ids of one kind (READING: with the Readings of barred conversations), for the set-based readers.
CREATE FUNCTION cognition_private.barred_ids_v1(p_user_id uuid, p_kind text) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(DISTINCT x.id), '{}'::uuid[]) FROM (
    SELECT m.subject_id AS id FROM cognition_private.suppression_marks m WHERE m.user_id = p_user_id AND m.subject_kind = p_kind
    UNION ALL
    SELECT h.id FROM cognition_private.suppression_marks m
      JOIN public.hypotheses h ON h.user_id = p_user_id AND h.scope = 'CONVERSATION_SESSION:' || m.subject_id::text
     WHERE p_kind = 'READING' AND m.user_id = p_user_id AND m.subject_kind = 'SESSION') x
$$;

-- THE EVIDENCE FENCE.
--   p_sources: the evidence the work began from (turn or call ids): each stamp must be permitted and of the CURRENT epoch.
--   p_lineage: earlier evidence the result also rests on: each must have been permitted (no epoch equality).
--   p_subjects: [{"kind", "id"}] inputs and lineage subjects: none may be barred.
--   p_lock: true in a committing transaction (the person's lock SHARED, the head FOR SHARE); false for a precheck.
-- PROCEED | DISCARD_NOT_PERMITTED | DISCARD_CONSENT_CHANGED | DISCARD_SUPPRESSED (0235's vocabulary).
CREATE FUNCTION cognition_private.evidence_fence_v1(p_user_id uuid, p_sources uuid[], p_lineage uuid[], p_subjects jsonb, p_lock boolean)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_id uuid;
  v_stamp cognition_private.evidence_epochs;
BEGIN
  IF p_user_id IS NULL THEN RETURN 'DISCARD_NOT_PERMITTED'; END IF;
  IF p_lock THEN
    PERFORM pg_catalog.pg_advisory_xact_lock_shared(cognition_private.person_lock_key_v1(p_user_id));
    SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id FOR SHARE;
  ELSE
    SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  END IF;
  v_head := cognition_private.head_or_default_v1(p_user_id, v_head);
  IF NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN RETURN 'DISCARD_NOT_PERMITTED'; END IF;
  FOREACH v_id IN ARRAY coalesce(p_sources, '{}'::uuid[]) LOOP
    SELECT * INTO v_stamp FROM cognition_private.evidence_epochs e WHERE e.evidence_id = v_id;
    IF FOUND THEN
      IF NOT v_stamp.analysis_permitted THEN RETURN 'DISCARD_NOT_PERMITTED'; END IF;
      IF v_stamp.epoch <> v_head.epoch THEN RETURN 'DISCARD_CONSENT_CHANGED'; END IF;
    ELSIF v_head.epoch <> 1 THEN
      RETURN 'DISCARD_CONSENT_CHANGED';
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e
              WHERE e.evidence_id = ANY (coalesce(p_lineage, '{}'::uuid[])) AND NOT e.analysis_permitted) THEN
    RETURN 'DISCARD_NOT_PERMITTED';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_subjects, '[]'::jsonb)) s
              WHERE CASE WHEN s ->> 'kind' = 'READING' THEN cognition_private.reading_barred_v1(p_user_id, (s ->> 'id')::uuid)
                         ELSE cognition_private.subject_barred_v1(p_user_id, s ->> 'kind', (s ->> 'id')::uuid) END) THEN
    RETURN 'DISCARD_SUPPRESSED';
  END IF;
  RETURN 'PROCEED';
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE WRITE FENCE ON THE KNOWLEDGE TABLES
-- ---------------------------------------------------------------------------------------------------------------------
-- TG_ARGV: what the row rests on, each 'KIND:column' (a uuid or uuid[] column of NEW):
--   CU:<col>          the committing unit: its source turn is a SOURCE; the unit and its session are subjects
--   LINEAGE_CU:<col>  an earlier unit: its source turn is LINEAGE; the unit and its session are subjects
--   EXECUTION:<col>   a post-response execution: its source turn is a SOURCE; its session is a subject
--   CALL:<col>        a live call: the call is a SOURCE
--   CONTEXT           the post-response execution named by this transaction's owner token (qandeel.post_response_owner),
--                     when there is one: its source turn is a SOURCE; without a token only the state and the subjects decide
--   CONTEXT_ONLY      as CONTEXT, but a row written with no token and no other lineage is the person's own act: not fenced
--   SESSION | UNIT | THREAD | EMERGING_FOCUS | READING | MEMORY:<col>   subjects
CREATE FUNCTION cognition_private.knowledge_write_fence_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row jsonb := to_jsonb(NEW);
  v_sources uuid[] := '{}'::uuid[];
  v_lineage uuid[] := '{}'::uuid[];
  v_subjects jsonb := '[]'::jsonb;
  v_person_act_possible boolean := false;
  v_token text := nullif(pg_catalog.current_setting('qandeel.post_response_owner', true), '');
  v_arg text;
  v_kind text;
  v_value jsonb;
  v_id uuid;
  v_turn uuid;
  v_session uuid;
  v_outcome text;
BEGIN
  FOREACH v_arg IN ARRAY TG_ARGV LOOP
    v_kind := split_part(v_arg, ':', 1);
    IF v_kind IN ('CONTEXT', 'CONTEXT_ONLY') THEN
      IF v_token IS NULL THEN
        v_person_act_possible := v_person_act_possible OR v_kind = 'CONTEXT_ONLY';
      ELSE
        SELECT e.source_turn_id, e.session_id INTO v_turn, v_session FROM public.post_response_intelligence_executions e
         WHERE e.id = split_part(v_token, ':', 1)::uuid;
        IF FOUND THEN
          v_sources := v_sources || v_turn;
          v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_session);
        END IF;
      END IF;
      CONTINUE;
    END IF;
    v_value := v_row -> split_part(v_arg, ':', 2);
    CONTINUE WHEN v_value IS NULL OR jsonb_typeof(v_value) = 'null';
    FOR v_id IN SELECT (x #>> '{}')::uuid FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_value) = 'array' THEN v_value
                                                                       ELSE jsonb_build_array(v_value) END) x LOOP
      CASE v_kind
        WHEN 'CU', 'LINEAGE_CU' THEN
          SELECT u.source_turn_id, u.session_id INTO v_turn, v_session FROM public.conversation_units u WHERE u.id = v_id;
          IF FOUND THEN
            IF v_kind = 'CU' THEN v_sources := v_sources || v_turn; ELSE v_lineage := v_lineage || v_turn; END IF;
            v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_session);
          END IF;
          v_subjects := v_subjects || jsonb_build_object('kind', 'UNIT', 'id', v_id);
        WHEN 'EXECUTION' THEN
          SELECT e.source_turn_id, e.session_id INTO v_turn, v_session FROM public.post_response_intelligence_executions e WHERE e.id = v_id;
          IF FOUND THEN
            v_sources := v_sources || v_turn;
            v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_session);
          END IF;
        WHEN 'CALL' THEN
          v_sources := v_sources || v_id;
        ELSE
          v_subjects := v_subjects || jsonb_build_object('kind', v_kind, 'id', v_id);
      END CASE;
    END LOOP;
  END LOOP;
  IF v_person_act_possible AND cardinality(v_sources) = 0 AND cardinality(v_lineage) = 0 THEN RETURN NEW; END IF;
  v_outcome := cognition_private.evidence_fence_v1((v_row ->> 'user_id')::uuid, v_sources, v_lineage, v_subjects, true);
  IF v_outcome <> 'PROCEED' THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = '55000', DETAIL = v_outcome;
  END IF;
  RETURN NEW;
END$$;

-- The interpretation layers of the unit chain (text exchange, call half). A provider-free completion's explicit
-- "uncertain" rows carry no interpretation and are exempt, so a refused chain commits its units with that outcome.
CREATE TRIGGER conversation_unit_focus_semantics_cognition_fence BEFORE INSERT ON public.conversation_unit_focus_semantics
    FOR EACH ROW WHEN (NOT (NEW.functions = ARRAY['FUNCTION_UNRESOLVED']::text[] AND NEW.sequence_position = 'UNMARKED' AND NEW.target_cu_id IS NULL))
    EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:cu_id', 'LINEAGE_CU:target_cu_id', 'SESSION:session_id');
CREATE TRIGGER conversation_emerging_focus_attention_events_cognition_fence BEFORE INSERT ON public.conversation_emerging_focus_attention_events
    FOR EACH ROW WHEN (NOT (NEW.attention_kind = 'NO_INDEPENDENT_FOCUS' AND NEW.attention_reason = 'UNRESOLVED_ATTENTION' AND NEW.emerging_focus_id IS NULL))
    EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:cu_id', 'EMERGING_FOCUS:emerging_focus_id', 'SESSION:session_id');
CREATE TRIGGER conversation_thread_semantic_unit_results_cognition_fence BEFORE INSERT ON public.conversation_thread_semantic_unit_results
    FOR EACH ROW WHEN (NOT (NEW.outcome = 'NO_THREAD_ACTION' AND NEW.thread_id IS NULL AND NEW.emerging_focus_id IS NULL
                            AND coalesce(cardinality(NEW.candidate_thread_ids), 0) = 0))
    EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:cu_id', 'THREAD:thread_id', 'THREAD:candidate_thread_ids',
      'EMERGING_FOCUS:emerging_focus_id', 'SESSION:session_id');
CREATE TRIGGER conversation_emerging_focuses_cognition_fence BEFORE INSERT ON public.conversation_emerging_focuses
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:started_cu_id', 'SESSION:session_id');
CREATE TRIGGER conversation_reference_handles_cognition_fence BEFORE INSERT ON public.conversation_reference_handles
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:first_cu_id', 'SESSION:session_id');
CREATE TRIGGER conversation_reference_resolutions_cognition_fence BEFORE INSERT ON public.conversation_reference_resolutions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:cu_id', 'SESSION:session_id');
CREATE TRIGGER conversation_reference_resolution_candidates_cognition_fence BEFORE INSERT ON public.conversation_reference_resolution_candidates
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:cu_id', 'SESSION:session_id');
CREATE TRIGGER conversation_claim_attributions_cognition_fence BEFORE INSERT ON public.conversation_claim_attributions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:cu_id', 'SESSION:session_id');
CREATE TRIGGER conversation_threads_cognition_fence BEFORE INSERT ON public.conversation_threads
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:established_cu_id', 'SESSION:established_session_id',
      'EMERGING_FOCUS:grounding_emerging_focus_id');
CREATE TRIGGER conversation_thread_homes_cognition_fence BEFORE INSERT ON public.conversation_thread_homes
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:established_cu_id', 'THREAD:thread_id');
CREATE TRIGGER conversation_thread_focus_bindings_cognition_fence BEFORE INSERT ON public.conversation_thread_focus_bindings
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:bound_cu_id', 'THREAD:thread_id', 'EMERGING_FOCUS:emerging_focus_id',
      'SESSION:session_id');
CREATE TRIGGER conversation_thread_establishment_events_cognition_fence BEFORE INSERT ON public.conversation_thread_establishment_events
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:cu_id', 'THREAD:thread_id', 'EMERGING_FOCUS:emerging_focus_id',
      'SESSION:session_id');
CREATE TRIGGER conversation_thread_establishment_evidence_cognition_fence BEFORE INSERT ON public.conversation_thread_establishment_evidence
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('LINEAGE_CU:cu_id', 'THREAD:thread_id', 'SESSION:session_id');
CREATE TRIGGER conversation_thread_identity_evidence_cognition_fence BEFORE INSERT ON public.conversation_thread_identity_evidence
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('LINEAGE_CU:cu_id', 'THREAD:thread_id', 'SESSION:session_id');
CREATE TRIGGER conversation_thread_lifecycle_events_cognition_fence BEFORE INSERT ON public.conversation_thread_lifecycle_events
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:cu_id', 'THREAD:thread_id', 'SESSION:session_id');
CREATE TRIGGER conversation_live_focus_transitions_cognition_fence BEFORE INSERT ON public.conversation_live_focus_transitions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:cu_id', 'SESSION:session_id');

-- The post-response knowledge (Readings, Memories, their indexes, relations, groundings, evaluations, gaps, bindings).
-- The person's own explicit Memory commands write with no post-response owner token: they are not analysis (CONTEXT_ONLY).
CREATE TRIGGER hypotheses_cognition_fence BEFORE INSERT ON public.hypotheses
    FOR EACH ROW WHEN (NEW.origin = 'SYSTEM_GENERATED')
    EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CONTEXT', 'READING:competing_hypothesis_ids');
CREATE TRIGGER hypothesis_updates_cognition_fence BEFORE INSERT ON public.hypothesis_updates
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CONTEXT', 'READING:hypothesis_id');
CREATE TRIGGER confidence_evaluations_cognition_fence BEFORE INSERT ON public.confidence_evaluations
    FOR EACH ROW WHEN (NEW.target_type = 'HYPOTHESIS')
    EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CONTEXT', 'READING:target_id', 'READING:alternative_hypothesis_ids');
CREATE TRIGGER information_gaps_cognition_fence BEFORE INSERT ON public.information_gaps
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CONTEXT', 'READING:related_hypothesis_ids');
CREATE TRIGGER thread_reading_bindings_cognition_fence BEFORE INSERT ON public.thread_reading_bindings
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CONTEXT', 'READING:hypothesis_id', 'THREAD:thread_id', 'SESSION:session_id');
CREATE TRIGGER hypothesis_reading_relationships_cognition_fence BEFORE INSERT ON public.hypothesis_reading_relationships
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('EXECUTION:execution_id', 'READING:hypothesis_id',
      'READING:related_hypothesis_ids');
CREATE TRIGGER hypothesis_subject_groundings_cognition_fence BEFORE INSERT ON public.hypothesis_subject_groundings
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('EXECUTION:execution_id', 'READING:hypothesis_id', 'SESSION:session_id',
      'EMERGING_FOCUS:emerging_focus_id');
CREATE TRIGGER reading_retrieval_keys_cognition_fence BEFORE INSERT ON public.reading_retrieval_keys
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('EXECUTION:execution_id', 'READING:hypothesis_id');
CREATE TRIGGER reading_retrieval_terms_cognition_fence BEFORE INSERT ON public.reading_retrieval_terms
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CONTEXT_ONLY', 'READING:hypothesis_id');
CREATE TRIGGER memories_cognition_fence BEFORE INSERT ON public.memories
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CONTEXT_ONLY', 'MEMORY:supersedes_memory_id');
CREATE TRIGGER memory_subject_attributions_cognition_fence BEFORE INSERT ON public.memory_subject_attributions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CONTEXT_ONLY', 'EXECUTION:execution_id', 'MEMORY:memory_id');
CREATE TRIGGER memory_person_labels_cognition_fence BEFORE INSERT ON public.memory_person_labels
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('EXECUTION:execution_id', 'MEMORY:memory_id');
CREATE TRIGGER memory_compound_coverages_cognition_fence BEFORE INSERT ON public.memory_compound_coverages
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('EXECUTION:execution_id', 'MEMORY:compound_memory_id',
      'MEMORY:covering_memory_ids');
CREATE TRIGGER memory_retrieval_terms_cognition_fence BEFORE INSERT ON public.memory_retrieval_terms
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CONTEXT_ONLY', 'MEMORY:memory_id');
-- The meaning index (no epoch: computed from a stored Reading; the state and the Reading's bars decide).
CREATE TRIGGER reading_embeddings_cognition_fence BEFORE INSERT ON public.reading_embeddings
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('READING:hypothesis_id');
-- The live call's provisional attention: what is SET (or withdrawn) rests on the call, stamped when it began. CONFIRMED and
-- EXPIRED settlements derive from the turn's thread layer, which its own fence already decided.
CREATE TRIGGER call_attention_events_cognition_fence BEFORE INSERT ON voice_private.call_attention_events
    FOR EACH ROW WHEN (NEW.op IN ('SET', 'WITHDRAW'))
    EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CALL:call_id', 'SESSION:session_id', 'THREAD:thread_ref');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE PRECHECK (service_role): may work that rests on this evidence begin now? No lock; the commit's fence decides.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_cognition_evidence_v1(p_user_id uuid, p_evidence_ids uuid[])
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_sessions jsonb;
BEGIN
  IF p_user_id IS NULL OR p_evidence_ids IS NULL OR cardinality(p_evidence_ids) NOT BETWEEN 1 AND 16
     OR array_position(p_evidence_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('kind', 'SESSION', 'id', x.session_id)), '[]'::jsonb) INTO v_sessions
    FROM (SELECT t.session_id FROM public.conversation_turns t WHERE t.id = ANY (p_evidence_ids) AND t.user_id = p_user_id
          UNION SELECT c.session_id FROM voice_private.calls c WHERE c.id = ANY (p_evidence_ids) AND c.user_id = p_user_id) x;
  RETURN cognition_private.evidence_fence_v1(p_user_id, p_evidence_ids, '{}'::uuid[], v_sessions, false);
END$$;

-- 5b. The API's filters of the items it supplies (service_role), both with the Readings of a barred conversation (a Reading
--     formed in it carries its CONVERSATION_SESSION scope):
--   server_cognition_read_filter_v1 (0235's, replaced in place): USE - knowledge usable and not barred (analysis, replies);
--   server_cognition_suppression_filter_v1 (new): the OWNER'S VIEW - not barred, whatever the consent state.
CREATE OR REPLACE FUNCTION public.server_cognition_read_filter_v1(p_user_id uuid, p_subject_kind text, p_subject_ids uuid[])
RETURNS TABLE (subject_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
BEGIN
  IF p_user_id IS NULL OR p_subject_kind IS NULL OR p_subject_ids IS NULL OR cardinality(p_subject_ids) > 2000 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  IF FOUND AND NOT cognition_private.knowledge_usable_v1(cognition_private.state_of_v1(v_head)) THEN RETURN; END IF;
  -- ISR-01 (0236): a Reading is barred by its own mark or by its conversation's.
  RETURN QUERY SELECT DISTINCT s FROM unnest(p_subject_ids) AS s
    WHERE s IS NOT NULL AND NOT CASE WHEN p_subject_kind = 'READING' THEN cognition_private.reading_barred_v1(p_user_id, s)
                                     ELSE cognition_private.subject_barred_v1(p_user_id, p_subject_kind, s) END;
END$$;

CREATE FUNCTION public.server_cognition_suppression_filter_v1(p_user_id uuid, p_subject_kind text, p_subject_ids uuid[])
RETURNS TABLE (subject_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_subject_kind IS NULL OR p_subject_ids IS NULL OR cardinality(p_subject_ids) > 2000 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY SELECT DISTINCT s FROM unnest(p_subject_ids) AS s
    WHERE s IS NOT NULL AND NOT CASE WHEN p_subject_kind = 'READING' THEN cognition_private.reading_barred_v1(p_user_id, s)
                                     ELSE cognition_private.subject_barred_v1(p_user_id, p_subject_kind, s) END;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE THREAD UNDERSTANDING WRITER: fenced inline (its name has no session of its own), answering DISCARDED
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.thread_understanding_fence_v1(p_user_id uuid, p_thread_id uuid, p_session_id uuid, p_sp integer, p_pending jsonb)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_sources uuid[];
  v_subjects jsonb;
BEGIN
  -- The work began from the unit(s) at the understood position: their source turn(s) are its evidence.
  SELECT coalesce(array_agg(DISTINCT u.source_turn_id), '{}'::uuid[]) INTO v_sources FROM public.conversation_units u
   WHERE u.session_id = p_session_id AND u.user_id = p_user_id AND u.session_position = p_sp;
  SELECT jsonb_build_array(jsonb_build_object('kind', 'THREAD', 'id', p_thread_id), jsonb_build_object('kind', 'SESSION', 'id', p_session_id))
         || coalesce((SELECT jsonb_agg(jsonb_build_object('kind', 'THREAD', 'id', x.id))
                        FROM (SELECT (p.value ->> 'low')::uuid AS id FROM jsonb_array_elements(p_pending) p
                              UNION SELECT (p.value ->> 'high')::uuid FROM jsonb_array_elements(p_pending) p) x), '[]'::jsonb)
    INTO v_subjects;
  RETURN cognition_private.evidence_fence_v1(p_user_id, v_sources, '{}'::uuid[], v_subjects, true);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. DECLARED EDITS OF LIVE DEFINITIONS (the inline writer fence; the read fences). Each edit must match exactly the
--    declared number of times in the live definition, or the migration stops.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0236_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0236: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 7a. server_record_thread_semantic_knowledge_v1: after the "nothing to change" answer and before the capture.
SELECT pg_temp.isr01_0236_edit('public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    RETURN 'ALREADY_RECORDED';
  END IF;
$e$,
    'to', $e$    RETURN 'ALREADY_RECORDED';
  END IF;
  -- ISR-01 (0236): the write fence, in this committing transaction under the person's lock: consent still permits under
  -- the epoch of the understood unit's turn and nothing it rests on is barred - otherwise nothing is recorded.
  IF cognition_private.thread_understanding_fence_v1(p_user_id, p_thread_id, p_session_id, p_sp, v_pending) <> 'PROCEED' THEN
    RETURN 'DISCARDED';
  END IF;
$e$)));

-- 7b. get_my_reading_context_v5: nothing when knowledge is not usable or the conversation is barred; no barred Reading,
--     Memory link or topic enters any door, any scoring background or any topic name.
SELECT pg_temp.isr01_0236_edit('public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  links text[];
$e$, 'to', $e$  links text[];
  -- ISR-01 (0236): the read fence (the bars at read time).
  isr_barred_readings uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'READING');
  isr_barred_memories uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'MEMORY');
  isr_barred_threads uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'THREAD');
$e$),
  jsonb_build_object('count', 1, 'from', $e$  -- Per-call sets, computed once$e$, 'to', $e$  IF NOT cognition_private.knowledge_usable_for_v1(caller) OR cognition_private.subject_barred_v1(caller, 'SESSION', p_session_id) THEN
    RETURN;
  END IF;
  -- Per-call sets, computed once$e$),
  jsonb_build_object('count', 1, 'from', $e$INTO thread_ids FROM public.session_thread_ids_v1(caller, p_session_id) s;$e$,
    'to', $e$INTO thread_ids FROM public.session_thread_ids_v1(caller, p_session_id) s WHERE NOT (s.thread_id = ANY (isr_barred_threads));$e$),
  jsonb_build_object('count', 1, 'from', $e$AND live.user_id = caller AND live.status = 'ACTIVE'$e$,
    'to', $e$AND live.user_id = caller AND live.status = 'ACTIVE' AND NOT (t.memory_id = ANY (isr_barred_memories))$e$),
  jsonb_build_object('count', 2, 'from', $e$h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')$e$,
    'to', $e$h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED') AND NOT (h.id = ANY (isr_barred_readings))$e$),
  jsonb_build_object('count', 4, 'from', $e$cur.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')$e$,
    'to', $e$cur.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED') AND NOT (cur.id = ANY (isr_barred_readings))$e$),
  jsonb_build_object('count', 1, 'from', $e$JOIN public.conversation_threads t ON t.id = b.thread_id AND t.user_id = caller$e$,
    'to', $e$JOIN public.conversation_threads t ON t.id = b.thread_id AND t.user_id = caller AND NOT (t.id = ANY (isr_barred_threads))$e$)));

-- 7c. get_my_thread_knowledge_v2 (the owner's topic page): a barred topic answers as an unknown topic; no barred Reading
--     and no barred conversation is supplied.
SELECT pg_temp.isr01_0236_edit('public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  RETURN QUERY
  WITH current_bindings AS MATERIALIZED ($e$, 'to', $e$  -- ISR-01 (0236): the read fence of the owner's own view (the marks at read time; consent bars use, not the view).
  IF cognition_private.subject_barred_v1(caller, 'THREAD', v_thread.id) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH current_bindings AS MATERIALIZED ($e$),
  jsonb_build_object('count', 1, 'from', $e$     WHERE b.thread_id = v_thread.id AND b.user_id = caller AND b.unbound_sp IS NULL$e$,
    'to', $e$     WHERE b.thread_id = v_thread.id AND b.user_id = caller AND b.unbound_sp IS NULL
       AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', b.session_id)$e$),
  jsonb_build_object('count', 1, 'from', $e$     WHERE h.user_id = caller AND EXISTS (SELECT 1 FROM current_bindings cb WHERE cb.hypothesis_id = h.id)$e$,
    'to', $e$     WHERE h.user_id = caller AND EXISTS (SELECT 1 FROM current_bindings cb WHERE cb.hypothesis_id = h.id)
       AND NOT cognition_private.reading_barred_v1(caller, h.id)$e$)));

-- 7d. server_read_thread_relations_v1 (and through it thread_relations_known_v1: the topic page, the relations read, the
--     Replay moment analysis): no relation of a barred topic or of a barred conversation.
SELECT pg_temp.isr01_0236_edit('public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$   WHERE latest.relation <> 'NOT_RELATED'
$e$, 'to', $e$   WHERE latest.relation <> 'NOT_RELATED'
     -- ISR-01 (0236): the read fence (the marks at read time; the owner's view and Replay read it, analysis is fenced at its start).
     AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', latest.thread_id)
     AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', latest.related_thread_id)
     AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', latest.understood_session_id)
$e$)));

-- 7e. server_read_reading_embedding_work_v1: no work of a person whose analysis is not permitted, none of a barred Reading.
SELECT pg_temp.isr01_0236_edit('public.server_read_reading_embedding_work_v1(text,integer,integer)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$           WHERE h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
$e$, 'to', $e$           WHERE h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
             -- ISR-01 (0236): the person's analysis permitted now, the Reading not barred.
             AND cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(cognition_private.head_or_default_v1(h.user_id,
                   (SELECT hd FROM cognition_private.consent_heads hd WHERE hd.user_id = h.user_id))))
             AND NOT cognition_private.reading_barred_v1(h.user_id, h.id)
$e$)));

-- 7f. read_him_brain_context_for_turn_v1 (the reply's Brain Context): nothing when knowledge is not usable or the
--     conversation is barred.
SELECT pg_temp.isr01_0236_edit('public.read_him_brain_context_for_turn_v1(uuid,uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$ IF p_user_id IS NULL OR p_user_id<>u THEN RAISE EXCEPTION 'Brain Context reads are owner-exact' USING ERRCODE='42501';END IF;
$e$, 'to', $e$ IF p_user_id IS NULL OR p_user_id<>u THEN RAISE EXCEPTION 'Brain Context reads are owner-exact' USING ERRCODE='42501';END IF;
 -- ISR-01 (0236): the read fence (consent and the marks at read time).
 IF NOT cognition_private.knowledge_usable_for_v1(u) OR cognition_private.subject_barred_v1(u,'SESSION',p_session_id) THEN RETURN;END IF;
$e$)));

-- 7g. background_read_him_brain_context_source_v1 (the materialization's input): nothing when the execution's evidence would
--     be refused by the write fence (not permitted, an epoch changed since, a barred conversation).
SELECT pg_temp.isr01_0236_edit('public.background_read_him_brain_context_source_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$ ) THEN RAISE EXCEPTION 'Unknown or non-canonical Brain Context source turn' USING ERRCODE='42501';END IF;
$e$, 'to', $e$ ) THEN RAISE EXCEPTION 'Unknown or non-canonical Brain Context source turn' USING ERRCODE='42501';END IF;
 -- ISR-01 (0236): the read fence of an analysis input (the precheck's answer, without a lock).
 IF cognition_private.evidence_fence_v1(execution_row.user_id,ARRAY[execution_row.source_turn_id],'{}'::uuid[],
      jsonb_build_array(jsonb_build_object('kind','SESSION','id',execution_row.session_id)),false)<>'PROCEED' THEN RETURN;END IF;
$e$)));

-- 7h. get_user_current_personal_world_v1 (the owner's personal world): no barred topic; QANDEEL's name and the grounding
--     wording of a topic established in a barred conversation are not shown (the person's own alias still is).
SELECT pg_temp.isr01_0236_edit('public.get_user_current_personal_world_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$           WHERE t.user_id = caller
$e$, 'to', $e$           WHERE t.user_id = caller
             -- ISR-01 (0236): the read fence of the owner's own view (the marks at read time).
             AND NOT (t.id = ANY (cognition_private.barred_ids_v1(caller, 'THREAD')))
$e$),
  jsonb_build_object('count', 1, 'from', $e$LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = caller$e$,
    'to', $e$LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = caller
                  AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', t.established_session_id)$e$),
  jsonb_build_object('count', 1, 'from', $e$               WHERE f.id = t.grounding_emerging_focus_id
$e$, 'to', $e$               WHERE f.id = t.grounding_emerging_focus_id
                 AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', t.established_session_id)
$e$)));

-- 7i. replay_private.read_my_replay_moment_analysis_v4 (Replay's moment analysis, the owner's view): a barred Memory is
--     withdrawn as a deleted one is; a barred Reading (its own mark or its conversation's) and its confidences leave the
--     analysis; a barred topic leaves the topics and their names.
SELECT pg_temp.isr01_0236_edit('replay_private.read_my_replay_moment_analysis_v4(uuid,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  v_analysis jsonb;
$e$, 'to', $e$  v_analysis jsonb;
  -- ISR-01 (0236): the read fence of the owner's own view (the marks at read time).
  isr_barred_readings uuid[] := cognition_private.barred_ids_v1((SELECT auth.uid()), 'READING');
  isr_barred_memories uuid[] := cognition_private.barred_ids_v1((SELECT auth.uid()), 'MEMORY');
  isr_barred_threads uuid[] := cognition_private.barred_ids_v1((SELECT auth.uid()), 'THREAD');
$e$),
  jsonb_build_object('count', 1, 'from', $e$WHERE mm.user_id = v_user AND mm.status IN ('DELETED','DISABLED')$e$,
    'to', $e$WHERE mm.user_id = v_user AND (mm.status IN ('DELETED','DISABLED') OR mm.id = ANY (isr_barred_memories))$e$),
  jsonb_build_object('count', 1, 'from', $e$v_analysis -> 'evidence_participations') j
$e$, 'to', $e$v_analysis -> 'evidence_participations') j
         WHERE NOT ((e.value ->> 'id')::uuid = ANY (isr_barred_readings))
$e$),
  jsonb_build_object('count', 1, 'from', $e$WITH ORDINALITY AS c(value, ordinality)),$e$,
    'to', $e$WITH ORDINALITY AS c(value, ordinality)
                         WHERE NOT coalesce((c.value ->> 'targetReadingId')::uuid = ANY (isr_barred_readings), false)),$e$),
  jsonb_build_object('count', 1, 'from', $e$        INTO v_analysis;
$e$, 'to', $e$        INTO v_analysis;
      IF v_analysis ? 'threads' THEN
        v_analysis := jsonb_set(v_analysis, '{threads}', (SELECT coalesce(jsonb_agg(t.value ORDER BY t.ordinality), '[]'::jsonb)
          FROM jsonb_array_elements(v_analysis -> 'threads') WITH ORDINALITY AS t(value, ordinality)
         WHERE NOT ((t.value ->> 'id')::uuid = ANY (isr_barred_threads))));
      END IF;
$e$),
  jsonb_build_object('count', 1, 'from', $e$RETURN QUERY SELECT v_row.outcome, v_row.selected_ordinal, v_row.tc, v_analysis, v_row.thread_names, v_row.thread_relations;$e$,
    'to', $e$RETURN QUERY SELECT v_row.outcome, v_row.selected_ordinal, v_row.tc, v_analysis,
      CASE WHEN v_row.thread_names IS NULL OR jsonb_typeof(v_row.thread_names) <> 'array' THEN v_row.thread_names
           ELSE (SELECT coalesce(jsonb_agg(n.value ORDER BY n.ordinality), '[]'::jsonb)
                   FROM jsonb_array_elements(v_row.thread_names) WITH ORDINALITY AS n(value, ordinality)
                  WHERE NOT ((n.value ->> 'threadId')::uuid = ANY (isr_barred_threads))) END,
      v_row.thread_relations;$e$)));

-- 7j. voice_private.settle_call_attention_half_v1 (the live call's settlement, also the sweep's): an open attention subject
--     is CONFIRMED to its topic only when the write fence still proceeds for the call (under the person's lock); otherwise
--     it EXPIRES, recording no topic knowledge - the sweep never fails on one person's refusal.
SELECT pg_temp.isr01_0236_edit('voice_private.settle_call_attention_half_v1(uuid,integer,text)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$                   AND v_open.thread_ref IN (SELECT voice_private.call_attention_turn_threads_v1(v_q.turn_id));
$e$, 'to', $e$                   AND v_open.thread_ref IN (SELECT voice_private.call_attention_turn_threads_v1(v_q.turn_id))
                   -- ISR-01 (0236): the write fence, in this committing transaction under the person's lock.
                   AND cognition_private.evidence_fence_v1(v_q.user_id, ARRAY[p_call_id], '{}'::uuid[],
                         jsonb_build_array(jsonb_build_object('kind', 'SESSION', 'id', v_open.session_id),
                                           jsonb_build_object('kind', 'THREAD', 'id', v_open.thread_ref)), true) = 'PROCEED';
$e$)));

DROP FUNCTION pg_temp.isr01_0236_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  ALTER TABLE cognition_private.evidence_epochs ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON cognition_private.evidence_epochs FROM PUBLIC;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  REVOKE ALL ON FUNCTION public.server_cognition_evidence_v1(uuid, uuid[]) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.server_cognition_suppression_filter_v1(uuid, text, uuid[]) FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.server_cognition_evidence_v1(uuid, uuid[]) TO service_role;
    GRANT EXECUTE ON FUNCTION public.server_cognition_suppression_filter_v1(uuid, text, uuid[]) TO service_role;
  END IF;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.evidence_epochs', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0236: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0236: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0236: an application role executes a cognition_private internal';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure) <> 32 THEN
    RAISE EXCEPTION 'ISR-01 0236: the write fence is not installed on every knowledge table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN ('public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)'::regprocedure,
                 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)'::regprocedure,
                 'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)'::regprocedure,
                 'public.server_read_reading_embedding_work_v1(text,integer,integer)'::regprocedure,
                 'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)'::regprocedure,
                 'public.read_him_brain_context_for_turn_v1(uuid,uuid,uuid)'::regprocedure,
                 'public.background_read_him_brain_context_source_v1(uuid)'::regprocedure,
                 'public.get_user_current_personal_world_v1()'::regprocedure,
                 'replay_private.read_my_replay_moment_analysis_v4(uuid,uuid,integer)'::regprocedure,
                 'voice_private.settle_call_attention_half_v1(uuid,integer,text)'::regprocedure,
                 'public.server_cognition_read_filter_v1(uuid,text,uuid[])'::regprocedure)
                AND (pg_get_userbyid(p.proowner) <> 'postgres' OR NOT p.prosecdef OR p.prosrc NOT LIKE '%ISR-01 (0236)%')) THEN
    RAISE EXCEPTION 'ISR-01 0236: a fenced definition is not in place';
  END IF;
END$$;
