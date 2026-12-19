-- =====================================================================================================================
-- 0270 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 2 (Topic Intelligence), WP2.1 / WP2.2 / WP2.5: THE INTERPRETATION
--        WRITER, topic gists, and unsettled analysis.
--
-- Authority: the Phase C implementation contract v1 §5.4 (additive migrations; every account-linked table registered for
-- erasure; three paid attempts remain the bound; every cognitive decision writes its record), §6.2 WP2.1 ("one
-- INTERPRETATION role per analysed item ... naming and gist"), WP2.2 (the CONSOLIDATION role), WP2.5 / CA-07 ("owed items
-- taken up by consolidation"), §9.3 (ACTIVE: "new writer; present judges for that responsibility stop"; HELD: "no writer
-- for that responsibility"), §9.4; the approval annex §4 (the write fence, the read fence, and "restart, retry, rollback":
-- consent states and suppression marks are outside the activation modes - every path reads them); the Stage 1 Completion
-- Decisions DEC-10 / DEC-08 and the Final Corrective Decisions B-6 as 0252 / 0258 implement them.
--
-- WHAT THIS MIGRATION MAKES TRUE (every change is a new object or a declared, counted edit of a live definition):
--
--   1. TWO FEATURE FAMILIES. public.ai_provider_calls admits INTERPRETATION and CONSOLIDATION (the CHECK re-issued from
--      0214's full list with exactly these two added after the text families). 0231's unpaid-probe refund counts an
--      INTERPRETATION provider row as an analysis attempt exactly as it counts the four establishment families, so the
--      three-paid-attempts bound and the daily attempt budget are counted the same way for the new path.
--   2. THE INTERPRETATION WRITER. 0252 stops the present writer of the INTERPRETATION tables while the person's
--      INTERPRETATION is ACTIVE or HELD; until now nothing could write them under ACTIVE. The new writer writes the SAME
--      frozen tables through the SAME atomic commit (0226's fenced commits, unchanged), marked for its transaction:
--        cognition_private.interpretation_writer_v1()          the transaction's marker (qandeel.cognition_writer)
--        cognition_private.interpretation_active_v1(person)    the person's INTERPRETATION mode is exactly ACTIVE
--        cognition_private.interpretation_writer_admitted_v1   marker AND ACTIVE AND a table 0252 maps to INTERPRETATION
--      and two counted edits: 0236's write fence (0252's clause, as it stands after 0268) and the thread-understanding
--      writer's inline fence (0252's clause 1b) do not apply 0252's LEGACY stop to an admitted write. NOTHING ELSE OF
--      EITHER FENCE CHANGES: the admission is evaluated only AFTER the fence answered PROCEED (consent permits, the same
--      consent epoch, nothing suppressed, under the person's lock shared with the deletion and consent commands), so the
--      marker can never turn a consent, epoch, suppression or pause refusal into a write. HELD still stops every writer,
--      marked or not (the admission requires ACTIVE, read under that same lock: a mode change takes it exclusively).
--      The server channel reaches the writer only through three wrappers, each with the argument list and the answer of
--      the function it wraps (a deploy guard compares them):
--        public.server_commit_interpreted_exchange_v1(...)       wraps public.server_commit_finalized_exchange_v1 (0226)
--        public.server_commit_interpreted_call_half_v1(...)      wraps public.server_commit_call_analysis_half_v1 (0226)
--        public.server_record_interpreted_thread_knowledge_v1(...) wraps public.server_record_thread_semantic_knowledge_v1
--      Unless the person's INTERPRETATION is ACTIVE the two commits refuse with the fence's own controlled identity
--      (PT409 COGNITION_KNOWLEDGE_DISCARDED, DETAIL DISCARD_INTERPRETATION_NOT_ACTIVE: terminal, nothing written) and the
--      knowledge wrapper answers DISCARDED, as the function it wraps answers every discard. Otherwise each sets the
--      marker for its transaction, calls the wrapped function with the same arguments, and resets the marker before it
--      returns and when the wrapped function raises (the refusal is re-raised exactly as it was).
--   3. TOPIC GISTS. 0242's GIST revision names the evidence item whose statement "lives in its own store": that store.
--      cognition_private.evidence_statements - one immutable statement (1..400 characters, one line) per evidence item
--      (0238), the person's. DERIVED CONTENT, so it is held exactly as the item it belongs to:
--        written   only behind the 0236 fence, re-evaluated for the statement's own commit over the item's whole lineage
--                  (the unit whose analysis began the item: its epoch; every unit the item cites; their conversations;
--                  the item's subject), under the person's lock - and only while the item's responsibility is ACTIVE
--                  for the person (cognition_private.evidence_statement_fence_v1, BEFORE INSERT, any writer);
--        read      only through cognition_private.evidence_statement_readable_v1: never while a unit it rests on, that
--                  unit's conversation, the item's own unit / conversation or its subject is barred, never when a cited
--                  unit was committed while analysis was not permitted (DEC-08), and never once the item lost ANY of the
--                  references it had when the statement was written (reference_count, set by the fence trigger: a
--                  statement formed from words that are gone is not shown, whatever removed them);
--        erased    with its item (ON DELETE CASCADE: 0237's topic / Reading / Memory / conversation erasure and the
--                  30-day consent erasure erase the items, 0238 6b), with the account (cascade, registered
--                  ACCOUNT_CASCADE), and - one counted edit of 0247's re-evaluation - whenever a conversation deletion
--                  KEEPS an item on its independent evidence while removing the references to the deleted conversation:
--                  the item may stay, its statement (formed from all of them) never does.
--      public.server_record_evidence_statement_v1(person, item, statement) -> RECORDED | NOT_FOUND | DISCARDED.
--      public.server_read_interpretation_topics_v1(person, session): the person's CURRENT topics for the interpretation
--      (not merged, not retired; the current name by 0242's precedence; the current gist; when last alive; whether bound
--      in the given conversation) - nothing under LEGACY / HELD, nothing while the person's knowledge is not usable,
--      never a barred topic or one established in a barred conversation, never a name excluded as an unstated sensitive
--      inference (0255), never an unreadable gist; last-alive never counts a barred conversation. It also answers each
--      topic's ledger head (0242 revision_head_v1; NULL = no revision yet), the basis a new revision must name.
--   4. UNSETTLED ANALYSIS (CA-07). An ANALYSIS_OUTCOME decision record (content-free; its reason code is the cognitive
--      outcome, its first subject the analysed turn) whose LATEST record for that turn says PARTLY_UNDERSTOOD,
--      NOT_YET_CLEAR or FAILED_OWED is unsettled work. public.server_unsettled_analysis_v1(person, session, limit) offers
--      it oldest first, at most 200, only while fewer than three CONSOLIDATION attempts were recorded for the turn (never
--      an endless loop) and only while it can still be processed lawfully (0258's owed_work_void_v1: the conversation
--      exists and is not deleted, the same consent epoch, no withdrawal); each read is logged. Three counted edits keep
--      0252 / 0258's rules true for it: the 90-day prune keeps every analysis outcome of a turn while the turn is still
--      offered (so the attempt count that bounds it never ages out from under it); the conversation's deletion and the
--      withdrawal erase every outcome that says unsettled, not only the latest (erase_owed_work_v1), and the append-only
--      guard admits exactly that deletion.
--
-- WHAT IS NOT CHANGED: the modes, the operator act, DEC-03's rule; 0236's fence outcomes and their order; 0252's stop for
-- every unmarked writer and for every table not mapped to INTERPRETATION (the Reading meaning index follows the retrieval
-- responsibility and is never admitted by this marker); 0226's commits and 0222's coordinators (wrapped, never edited);
-- the present name writer for a LEGACY / SHADOW person; every reader of the present path; the consent states and the
-- suppression marks. Every person today is LEGACY: nothing here changes what is written or read for them.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0270_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0270: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE FEATURE FAMILIES (0214's CHECK, the full list, with INTERPRETATION and CONSOLIDATION after the text families)
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.ai_provider_calls DROP CONSTRAINT ai_provider_calls_feature_family_check;
ALTER TABLE public.ai_provider_calls ADD CONSTRAINT ai_provider_calls_feature_family_check CHECK (feature_family IN (
  'CONVERSATION_REPLY', 'CU_SEGMENTATION', 'FOCUS_RESOLUTION', 'THREAD_FORMATION', 'THREAD_CONTINUITY',
  'HYPOTHESIS_INTENT_EXTRACTION', 'HYPOTHESIS_EVIDENCE_ASSOCIATION', 'HYPOTHESIS_CANDIDATE_GENERATION',
  'PERSONAL_UNDERSTANDING_CAPTURE', 'SHARED_SEMANTIC_READING', 'SHARED_KNOWLEDGE_RECALL', 'SHARED_SPATIAL_PLACEMENT',
  'SHARED_DISCLOSURE_JUDGE', 'PUBLIC_SEMANTIC_INTERPRETATION', 'PUBLIC_QANDEEL_REPLY', 'LIVE_ATTENTION_EVALUATION',
  'INTERPRETATION', 'CONSOLIDATION',
  'VOICE_NOTE_TRANSCRIPTION', 'LIVE_CALL_TRANSCRIPTION', 'SPEECH_SYNTHESIS', 'SPEECH_RENDERING',
  'READING_RETRIEVAL_EMBEDDING'));

-- 0231's unpaid-probe refund: an INTERPRETATION provider row since the claim is an analysis attempt (it keeps the claim's
-- attempt counted), exactly as a row of the four establishment families is.
SELECT pg_temp.isr01_0270_edit('public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$AND c.feature_family IN ('CU_SEGMENTATION', 'FOCUS_RESOLUTION', 'THREAD_FORMATION', 'THREAD_CONTINUITY')) THEN$e$,
    'to', $e$AND c.feature_family IN ('CU_SEGMENTATION', 'FOCUS_RESOLUTION', 'THREAD_FORMATION', 'THREAD_CONTINUITY',
                                             'INTERPRETATION' /* ISR-01 (0270, WP2.1): the one judgement that replaces the three */)) THEN$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE INTERPRETATION WRITER
-- ---------------------------------------------------------------------------------------------------------------------
-- The transaction's marker. Set only by the three wrappers below, for their own transaction, and reset before they return.
CREATE FUNCTION cognition_private.interpretation_writer_v1() RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(pg_catalog.current_setting('qandeel.cognition_writer', true) = 'INTERPRETATION', false)
$$;

-- The person's INTERPRETATION is exactly ACTIVE (§9.3: the new writer writes). No row = LEGACY.
CREATE FUNCTION cognition_private.interpretation_active_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.activation_modes m
                  WHERE m.user_id = p_user_id AND m.responsibility = 'INTERPRETATION' AND m.mode = 'ACTIVE')
$$;

-- Whether 0252's LEGACY stop does not apply to this write: the marked interpretation writer, for a person whose
-- INTERPRETATION is ACTIVE, on a table 0252 maps to INTERPRETATION by name. The Reading meaning index (0258: it follows the
-- retrieval responsibility, which is INTERPRETATION only until DEC-16 re-points it) is never the interpretation's to write.
-- Called by the two fences only AFTER they answered PROCEED and under the person's lock: it admits nothing they refused.
CREATE FUNCTION cognition_private.interpretation_writer_admitted_v1(p_user_id uuid, p_relation text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.interpretation_writer_v1()
     AND p_relation IS DISTINCT FROM 'public.reading_embeddings'
     AND coalesce(cognition_private.legacy_writer_responsibility_v1(p_relation) = 'INTERPRETATION', false)
     AND cognition_private.interpretation_active_v1(p_user_id)
$$;

-- 2a. 0236's write fence, 0252's clause as it stands after 0268 (PT409).
SELECT pg_temp.isr01_0270_edit('cognition_private.knowledge_write_fence_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  IF cognition_private.legacy_writer_stopped_v1((v_row ->> 'user_id')::uuid, TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = 'DISCARD_LEGACY_WRITER_STOPPED';$e$,
    'to', $e$  IF cognition_private.legacy_writer_stopped_v1((v_row ->> 'user_id')::uuid, TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) THEN
    -- ISR-01 (0270, WP2.1): ... except the marked interpretation writer of a person whose INTERPRETATION is ACTIVE, on
    -- an INTERPRETATION table: the new writer of §9.3. Reached only after the fence above proceeded; HELD still stops.
    IF NOT cognition_private.interpretation_writer_admitted_v1((v_row ->> 'user_id')::uuid, TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = 'DISCARD_LEGACY_WRITER_STOPPED';
    END IF;$e$)));

-- 2b. The thread-understanding writer's inline fence (QANDEEL's names and relations), 0252's clause 1b.
SELECT pg_temp.isr01_0270_edit('cognition_private.thread_understanding_fence_v1(uuid,uuid,uuid,integer,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  IF v_outcome = 'PROCEED' AND cognition_private.legacy_writer_stopped_v1(p_user_id, 'public.conversation_thread_semantic_names') THEN$e$,
    'to', $e$  IF v_outcome = 'PROCEED' AND cognition_private.legacy_writer_stopped_v1(p_user_id, 'public.conversation_thread_semantic_names')
     -- ISR-01 (0270, WP2.1): ... except the marked interpretation writer while INTERPRETATION is ACTIVE; HELD still stops.
     AND NOT cognition_private.interpretation_writer_admitted_v1(p_user_id, 'public.conversation_thread_semantic_names') THEN$e$)));

-- 2c. The wrappers (service_role only). Each: ACTIVE or nothing; the marker for this transaction; the wrapped function with
--     the same arguments; the marker reset before returning and when the wrapped function raises.
-- The written exchange (0226's fenced commit, its argument list and its answer, unchanged).
CREATE FUNCTION public.server_commit_interpreted_exchange_v1(
  p_claim_token uuid,
  p_session_id uuid,
  p_user_id uuid,
  p_user_source_turn_id uuid,
  p_user_batch_id uuid,
  p_user_units jsonb,
  p_user_focus_units jsonb,
  p_user_thread_units jsonb,
  p_user_lifecycle_units jsonb,
  p_user_live_focus_units jsonb,
  p_assistant_source_turn_id uuid,
  p_assistant_batch_id uuid,
  p_assistant_units jsonb,
  p_assistant_focus_units jsonb,
  p_assistant_thread_units jsonb,
  p_assistant_lifecycle_units jsonb,
  p_assistant_live_focus_units jsonb,
  p_evaluator_version text,
  p_policy_version text,
  p_segmentation_provider text,
  p_segmentation_model text,
  p_segmentation_prompt_version text,
  p_focus_evaluator_version text,
  p_focus_policy_version text,
  p_focus_provider text,
  p_focus_model text,
  p_focus_prompt_version text,
  p_focus_schema_version integer,
  p_thread_evaluator_version text,
  p_thread_policy_version text,
  p_thread_provider text,
  p_thread_model text,
  p_thread_prompt_version text,
  p_thread_schema_version integer,
  p_continuity_evaluator_version text,
  p_continuity_policy_version text,
  p_continuity_provider text,
  p_continuity_model text,
  p_continuity_prompt_version text,
  p_continuity_schema_version integer,
  p_lifecycle_reducer_version text,
  p_lf_reducer_version text,
  p_expected_current_sp integer,
  p_expected_world_thread_identity_version bigint
) RETURNS TABLE(
  live_head integer,
  same_sp_event_sequence bigint,
  world_thread_identity_version bigint,
  live_focus_kind text,
  live_focus_ref uuid,
  live_focus_sp integer,
  user_units jsonb,
  assistant_units jsonb,
  user_event jsonb,
  assistant_event jsonb,
  live_focus_transitions jsonb
) LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT cognition_private.interpretation_active_v1(p_user_id) THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = 'DISCARD_INTERPRETATION_NOT_ACTIVE';
  END IF;
  PERFORM pg_catalog.set_config('qandeel.cognition_writer', 'INTERPRETATION', true);
  BEGIN
    RETURN QUERY SELECT * FROM public.server_commit_finalized_exchange_v1(
      p_claim_token, p_session_id, p_user_id, p_user_source_turn_id, p_user_batch_id, p_user_units,
      p_user_focus_units, p_user_thread_units, p_user_lifecycle_units, p_user_live_focus_units, p_assistant_source_turn_id, p_assistant_batch_id,
      p_assistant_units, p_assistant_focus_units, p_assistant_thread_units, p_assistant_lifecycle_units, p_assistant_live_focus_units, p_evaluator_version,
      p_policy_version, p_segmentation_provider, p_segmentation_model, p_segmentation_prompt_version, p_focus_evaluator_version, p_focus_policy_version,
      p_focus_provider, p_focus_model, p_focus_prompt_version, p_focus_schema_version, p_thread_evaluator_version, p_thread_policy_version,
      p_thread_provider, p_thread_model, p_thread_prompt_version, p_thread_schema_version, p_continuity_evaluator_version, p_continuity_policy_version,
      p_continuity_provider, p_continuity_model, p_continuity_prompt_version, p_continuity_schema_version, p_lifecycle_reducer_version, p_lf_reducer_version,
      p_expected_current_sp, p_expected_world_thread_identity_version);
  EXCEPTION WHEN OTHERS THEN
    -- The marker never outlives the commit it was set for: reset, then the refusal exactly as it was raised.
    PERFORM pg_catalog.set_config('qandeel.cognition_writer', '', true);
    RAISE;
  END;
  PERFORM pg_catalog.set_config('qandeel.cognition_writer', '', true);
END$$;

-- One call half (0226's fenced commit, its argument list and its answer, unchanged).
CREATE FUNCTION public.server_commit_interpreted_call_half_v1(
  p_claim_token uuid,
  p_session_id uuid,
  p_user_id uuid,
  p_call_id uuid,
  p_call_turn_index integer,
  p_half text,
  p_source_turn_id uuid,
  p_batch_id uuid,
  p_units jsonb,
  p_focus_units jsonb,
  p_thread_units jsonb,
  p_lifecycle_units jsonb,
  p_live_focus_units jsonb,
  p_evaluator_version text,
  p_policy_version text,
  p_segmentation_provider text,
  p_segmentation_model text,
  p_segmentation_prompt_version text,
  p_focus_evaluator_version text,
  p_focus_policy_version text,
  p_focus_provider text,
  p_focus_model text,
  p_focus_prompt_version text,
  p_focus_schema_version integer,
  p_thread_evaluator_version text,
  p_thread_policy_version text,
  p_thread_provider text,
  p_thread_model text,
  p_thread_prompt_version text,
  p_thread_schema_version integer,
  p_continuity_evaluator_version text,
  p_continuity_policy_version text,
  p_continuity_provider text,
  p_continuity_model text,
  p_continuity_prompt_version text,
  p_continuity_schema_version integer,
  p_lifecycle_reducer_version text,
  p_lf_reducer_version text,
  p_expected_current_sp integer,
  p_expected_world_thread_identity_version bigint
) RETURNS TABLE(
  outcome text,
  live_head integer,
  same_sp_event_sequence bigint,
  world_thread_identity_version bigint,
  live_focus_kind text,
  live_focus_ref uuid,
  live_focus_sp integer,
  units jsonb,
  unit_event jsonb,
  live_focus_transitions jsonb
) LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT cognition_private.interpretation_active_v1(p_user_id) THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = 'DISCARD_INTERPRETATION_NOT_ACTIVE';
  END IF;
  PERFORM pg_catalog.set_config('qandeel.cognition_writer', 'INTERPRETATION', true);
  BEGIN
    RETURN QUERY SELECT * FROM public.server_commit_call_analysis_half_v1(
      p_claim_token, p_session_id, p_user_id, p_call_id, p_call_turn_index, p_half,
      p_source_turn_id, p_batch_id, p_units, p_focus_units, p_thread_units, p_lifecycle_units,
      p_live_focus_units, p_evaluator_version, p_policy_version, p_segmentation_provider, p_segmentation_model, p_segmentation_prompt_version,
      p_focus_evaluator_version, p_focus_policy_version, p_focus_provider, p_focus_model, p_focus_prompt_version, p_focus_schema_version,
      p_thread_evaluator_version, p_thread_policy_version, p_thread_provider, p_thread_model, p_thread_prompt_version, p_thread_schema_version,
      p_continuity_evaluator_version, p_continuity_policy_version, p_continuity_provider, p_continuity_model, p_continuity_prompt_version, p_continuity_schema_version,
      p_lifecycle_reducer_version, p_lf_reducer_version, p_expected_current_sp, p_expected_world_thread_identity_version);
  EXCEPTION WHEN OTHERS THEN
    -- The marker never outlives the commit it was set for: reset, then the refusal exactly as it was raised.
    PERFORM pg_catalog.set_config('qandeel.cognition_writer', '', true);
    RAISE;
  END;
  PERFORM pg_catalog.set_config('qandeel.cognition_writer', '', true);
END$$;

-- QANDEEL's names and relations of a topic (0210 / 0213's writer, its argument list and its answer, unchanged). That
-- function answers every discard with DISCARDED; so does this one when the person's INTERPRETATION is not ACTIVE.
CREATE FUNCTION public.server_record_interpreted_thread_knowledge_v1(p_user_id uuid, p_thread_id uuid, p_topic_name text, p_relations jsonb,
  p_prompt_version text, p_session_id uuid, p_sp integer)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_answer text;
BEGIN
  IF NOT cognition_private.interpretation_active_v1(p_user_id) THEN RETURN 'DISCARDED'; END IF;
  PERFORM pg_catalog.set_config('qandeel.cognition_writer', 'INTERPRETATION', true);
  BEGIN
    v_answer := public.server_record_thread_semantic_knowledge_v1(p_user_id, p_thread_id, p_topic_name, p_relations, p_prompt_version,
                                                                  p_session_id, p_sp);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_catalog.set_config('qandeel.cognition_writer', '', true);
    RAISE;
  END;
  PERFORM pg_catalog.set_config('qandeel.cognition_writer', '', true);
  RETURN v_answer;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. TOPIC GISTS: the statement of an evidence item (derived content: fenced on write, barred on read, erased by lineage)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.evidence_statements (
    item_id uuid NOT NULL,
    user_id uuid NOT NULL,
    statement text NOT NULL,
    reference_count integer NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_evidence_statements_pk PRIMARY KEY (item_id),
    CONSTRAINT cognition_evidence_statements_item_fk FOREIGN KEY (item_id) REFERENCES cognition_private.evidence_items (id) ON DELETE CASCADE,
    CONSTRAINT cognition_evidence_statements_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_evidence_statements_statement_check CHECK (
        char_length(statement) BETWEEN 1 AND 400 AND statement !~ '[\n\r]' AND statement = btrim(statement)),
    CONSTRAINT cognition_evidence_statements_reference_count_check CHECK (reference_count >= 1)
);
CREATE INDEX cognition_evidence_statements_user_idx ON cognition_private.evidence_statements (user_id);

-- Immutable: never updated; deleted only with its item or the account (0235's guard yields inside the governed erasure
-- and the account erasure only, exactly as for the item's references).
CREATE TRIGGER cognition_evidence_statements_append_only BEFORE UPDATE OR DELETE ON cognition_private.evidence_statements
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();

-- THE WRITE FENCE of a statement (annex §4, any writer, the table owner included). A statement has no unit column of its
-- own: its evidence is its item's. So 0236's fence (evidence_fence_v1, under the person's lock, in the committing
-- transaction) is asked over exactly what the item and its references were fenced on when they were written - the unit
-- whose analysis began the item as SOURCE (its turn's epoch), every cited unit as LINEAGE, every one of those units and
-- conversations, the item's conversation and the item's subject as SUBJECTS - and refuses with the fence's identity.
-- Then, under that lock: only while the item's responsibility is ACTIVE for the person (§9.3: HELD writes nothing;
-- LEGACY / SHADOW have no new writer). The row's reference_count and instant are the database's, never the writer's.
CREATE FUNCTION cognition_private.evidence_statement_fence_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item cognition_private.evidence_items;
  v_sources uuid[] := '{}'::uuid[];
  v_lineage uuid[] := '{}'::uuid[];
  v_subjects jsonb := '[]'::jsonb;
  v_unit record;
  v_count integer := 0;
  v_outcome text;
BEGIN
  SELECT * INTO v_item FROM cognition_private.evidence_items i WHERE i.id = NEW.item_id;
  IF NOT FOUND OR v_item.user_id IS DISTINCT FROM NEW.user_id THEN
    PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_ITEM_NOT_THE_PERSONS');
  END IF;
  IF v_item.source_cu_id IS NOT NULL THEN
    SELECT u.source_turn_id AS turn, u.session_id AS session INTO v_unit FROM public.conversation_units u WHERE u.id = v_item.source_cu_id;
    IF FOUND THEN
      v_sources := v_sources || v_unit.turn;
      v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_unit.session);
    END IF;
    v_subjects := v_subjects || jsonb_build_object('kind', 'UNIT', 'id', v_item.source_cu_id);
  END IF;
  IF v_item.session_id IS NOT NULL THEN v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_item.session_id); END IF;
  IF v_item.subject_id IS NOT NULL THEN v_subjects := v_subjects || jsonb_build_object('kind', 'THREAD', 'id', v_item.subject_id); END IF;
  FOR v_unit IN SELECT r.cu_id AS unit, u.source_turn_id AS turn, u.session_id AS session
                  FROM cognition_private.evidence_references r LEFT JOIN public.conversation_units u ON u.id = r.cu_id
                 WHERE r.item_id = NEW.item_id ORDER BY r.reference_ordinal LOOP
    v_count := v_count + 1;
    IF v_unit.turn IS NOT NULL THEN
      v_lineage := v_lineage || v_unit.turn;
      v_subjects := v_subjects || jsonb_build_object('kind', 'SESSION', 'id', v_unit.session);
    END IF;
    v_subjects := v_subjects || jsonb_build_object('kind', 'UNIT', 'id', v_unit.unit);
  END LOOP;
  v_outcome := cognition_private.evidence_fence_v1(NEW.user_id, v_sources, v_lineage, v_subjects, true);
  IF v_outcome <> 'PROCEED' THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = v_outcome;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cognition_private.activation_modes m
                  WHERE m.user_id = NEW.user_id AND m.responsibility = v_item.responsibility AND m.mode = 'ACTIVE') THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = 'DISCARD_RESPONSIBILITY_NOT_ACTIVE';
  END IF;
  -- An item always has a reference (0238 refuses one without at its commit); a statement of none is refused here.
  IF v_count = 0 THEN PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_ITEM_WITHOUT_REFERENCE'); END IF;
  NEW.reference_count := v_count;
  NEW.recorded_at := clock_timestamp();
  RETURN NEW;
END$$;
CREATE TRIGGER evidence_statements_cognition_fence BEFORE INSERT ON cognition_private.evidence_statements
    FOR EACH ROW EXECUTE FUNCTION cognition_private.evidence_statement_fence_v1();

-- THE READ FENCE of a statement (annex §4 "derived knowledge", evaluated at read time): the person's, complete, and
-- nothing it rests on barred or committed while analysis was not permitted.
CREATE FUNCTION cognition_private.evidence_statement_readable_v1(p_user_id uuid, p_item_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM cognition_private.evidence_statements s JOIN cognition_private.evidence_items i ON i.id = s.item_id
     WHERE s.item_id = p_item_id AND s.user_id = p_user_id AND i.user_id = p_user_id
       -- every reference the statement was formed from is still there
       AND s.reference_count = (SELECT count(*) FROM cognition_private.evidence_references r WHERE r.item_id = i.id)
       AND cognition_private.evidence_item_refusal_v1(i.id) IS NULL
       AND (i.session_id IS NULL OR NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', i.session_id))
       AND (i.subject_id IS NULL OR NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', i.subject_id))
       AND (i.source_cu_id IS NULL OR NOT EXISTS (
             SELECT 1 FROM (SELECT 1) one LEFT JOIN public.conversation_units cu ON cu.id = i.source_cu_id
              WHERE cu.id IS NULL OR cognition_private.subject_barred_v1(p_user_id, 'UNIT', cu.id)
                 OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', cu.session_id)
                 OR EXISTS (SELECT 1 FROM cognition_private.evidence_epochs ee WHERE ee.evidence_id = cu.source_turn_id AND NOT ee.analysis_permitted)))
       AND NOT EXISTS (
             SELECT 1 FROM cognition_private.evidence_references r LEFT JOIN public.conversation_units cu ON cu.id = r.cu_id
              WHERE r.item_id = i.id
                AND (cu.id IS NULL OR cognition_private.subject_barred_v1(p_user_id, 'UNIT', cu.id)
                     OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', cu.session_id)
                     OR EXISTS (SELECT 1 FROM cognition_private.evidence_epochs ee WHERE ee.evidence_id = cu.source_turn_id AND NOT ee.analysis_permitted))))
$$;

-- THE WRITER (service_role). RECORDED (also a replay of the same statement) | NOT_FOUND (no such item of this person: it
-- was never applied - a SHADOW verdict rolled it back - or it is gone) | DISCARDED (the fence refused: consent, epoch,
-- suppression, pause, or the item's responsibility is not ACTIVE). A malformed request is 22023, never a verdict; a
-- different statement for an item that has one is refused (a statement is immutable).
CREATE FUNCTION public.server_record_evidence_statement_v1(p_user_id uuid, p_item_id uuid, p_statement text) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_existing text;
  v_message text;
BEGIN
  IF p_user_id IS NULL OR p_item_id IS NULL OR p_statement IS NULL OR char_length(p_statement) NOT BETWEEN 1 AND 400
     OR p_statement ~ '[\n\r]' OR p_statement <> btrim(p_statement) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cognition_private.evidence_items i WHERE i.id = p_item_id AND i.user_id = p_user_id) THEN
    RETURN 'NOT_FOUND';
  END IF;
  SELECT s.statement INTO v_existing FROM cognition_private.evidence_statements s WHERE s.item_id = p_item_id;
  IF FOUND THEN
    IF v_existing = p_statement THEN RETURN 'RECORDED'; END IF;
    RAISE EXCEPTION 'COGNITION_EVIDENCE_STATEMENT_IMMUTABLE' USING ERRCODE = '23505';
  END IF;
  BEGIN
    INSERT INTO cognition_private.evidence_statements (item_id, user_id, statement, reference_count)
    VALUES (p_item_id, p_user_id, p_statement, 1 /* replaced by the item's own count in the BEFORE trigger */);
  EXCEPTION
    WHEN SQLSTATE 'PT409' THEN
      GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
      IF v_message <> 'COGNITION_KNOWLEDGE_DISCARDED' THEN RAISE; END IF;
      RETURN 'DISCARDED';
    WHEN foreign_key_violation OR check_violation THEN
      -- The item left (an erasure in flight) between the read above and the insert.
      RETURN 'NOT_FOUND';
    WHEN unique_violation THEN
      SELECT s.statement INTO v_existing FROM cognition_private.evidence_statements s WHERE s.item_id = p_item_id;
      IF v_existing = p_statement THEN RETURN 'RECORDED'; END IF;
      RAISE EXCEPTION 'COGNITION_EVIDENCE_STATEMENT_IMMUTABLE' USING ERRCODE = '23505';
  END;
  RETURN 'RECORDED';
END$$;

-- 0247's re-evaluation (a conversation deletion that KEEPS an item on its independent evidence): the references to the
-- deleted conversation go, and with them the item's statement - it was formed from all of them. Every candidate of the
-- re-evaluation is an item citing a unit of the deleted conversation, so its statement goes whether the item stays or not.
SELECT pg_temp.isr01_0270_edit('cognition_private.erasure_reevaluate_evidence_items_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    LOOP  -- a confirmation of words that are gone confirms nothing (transitively)$e$,
    'to', $e$    -- ISR-01 (0270): the item's statement was formed from every reference it had; it never outlives one of them.
    DELETE FROM cognition_private.evidence_statements st WHERE st.item_id = v_item;
    GET DIAGNOSTICS k = ROW_COUNT; v_n := v_n + k;
    LOOP  -- a confirmation of words that are gone confirms nothing (transitively)$e$)));

-- THE TOPICS THE INTERPRETATION READS (service_role): the person's current topics. p_session_id may be NULL (no
-- conversation: in_session is false everywhere). At most 500, the most recently alive first. head_revision_id is the
-- topic's ledger head (0242 revision_head_v1; NULL = no revision yet): 0242's writer requires a revision's
-- basisRevisionId to BE the head at its commit (REVISION_BASIS_STALE otherwise), and this is the server channel's read of it.
CREATE FUNCTION public.server_read_interpretation_topics_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (thread_id uuid, name_text text, gist text, last_alive_at timestamptz, in_session boolean, head_revision_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'INTERPRETATION') m;
  -- LEGACY (the default) and HELD: the interpretation does not run; nothing is supplied to it (0239's posture).
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
    WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b)
    SELECT t.id,
           -- 0255 B-4: a QANDEEL name excluded as an unstated sensitive inference is never supplied (the person's own alias is theirs).
           CASE WHEN n.name_source <> 'USER_ALIAS' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', t.id)
                THEN NULL ELSE n.name_text END,
           (SELECT es.statement FROM cognition_private.understanding_facets_at_v1(p_user_id, t.id, NULL, NULL) f
              JOIN cognition_private.evidence_statements es ON es.item_id = f.gist_evidence_item_id AND es.user_id = p_user_id
             WHERE cognition_private.evidence_statement_readable_v1(p_user_id, es.item_id)),
           (SELECT max(x.at) FROM (
              SELECT r.created_at AS at, r.session_id AS sid FROM public.conversation_thread_semantic_unit_results r
               WHERE r.thread_id = t.id AND r.user_id = p_user_id
              UNION ALL
              SELECT fb.created_at, fb.session_id FROM public.conversation_thread_focus_bindings fb
               WHERE fb.thread_id = t.id AND fb.user_id = p_user_id) x
             WHERE NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = x.sid)) AS alive,
           p_session_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.conversation_thread_focus_bindings fb
                                                 WHERE fb.thread_id = t.id AND fb.user_id = p_user_id AND fb.session_id = p_session_id),
           cognition_private.revision_head_v1(t.id)
      FROM public.conversation_threads t
      CROSS JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, t.id, NULL, NULL) n
      CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t.id, NULL, NULL) s
     WHERE t.user_id = p_user_id AND s.status = 'ACTIVE'
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = t.established_session_id)
     ORDER BY alive DESC NULLS LAST, t.id
     LIMIT 500;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. UNSETTLED ANALYSIS (CA-07 / WP2.5)
-- ---------------------------------------------------------------------------------------------------------------------
-- An analysis outcome that is still the LATEST word on its analysed turn and says the turn is not settled.
CREATE FUNCTION cognition_private.analysis_unsettled_v1(p_record cognition_private.decision_records) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_record.decision_kind = 'ANALYSIS_OUTCOME' AND cardinality(p_record.subject_ids) >= 1
     AND coalesce(p_record.reason_code IN ('PARTLY_UNDERSTOOD', 'NOT_YET_CLEAR', 'FAILED_OWED'), false)
     AND NOT EXISTS (SELECT 1 FROM cognition_private.decision_records s
                      WHERE s.user_id = p_record.user_id AND s.decision_kind = 'ANALYSIS_OUTCOME'
                        AND s.subject_ids[1] = p_record.subject_ids[1]
                        AND (s.recorded_at, s.id) > (p_record.recorded_at, p_record.id))
$$;

-- The consolidation attempts recorded for an analysed turn (the bound of CA-07's "existing attempt budget": three).
CREATE FUNCTION cognition_private.analysis_consolidation_attempts_v1(p_user_id uuid, p_subject_id uuid) RETURNS integer
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT count(*)::integer FROM cognition_private.decision_records s
   WHERE s.user_id = p_user_id AND s.decision_kind = 'ANALYSIS_OUTCOME' AND s.responsibility = 'CONSOLIDATION'
     AND s.subject_ids[1] = p_subject_id
$$;

-- Whether an analysed turn is still OFFERED to the consolidation: its latest outcome is unsettled, fewer than three
-- consolidation attempts were recorded for it, and it may still be processed lawfully (0258).
CREATE FUNCTION cognition_private.analysis_turn_offered_v1(p_user_id uuid, p_subject_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.decision_records d
                  WHERE d.user_id = p_user_id AND d.decision_kind = 'ANALYSIS_OUTCOME' AND d.subject_ids[1] = p_subject_id
                    AND cognition_private.analysis_unsettled_v1(d)
                    AND cognition_private.analysis_consolidation_attempts_v1(p_user_id, p_subject_id) < 3
                    AND NOT cognition_private.owed_work_void_v1(d))
$$;

-- The unsettled analysis of a person (p_session_id NULL: of every conversation), oldest first; each read is logged.
CREATE FUNCTION public.server_unsettled_analysis_v1(p_user_id uuid, p_session_id uuid, p_limit integer)
RETURNS TABLE (decision_id uuid, source_turn_id uuid, session_id uuid, cognitive_outcome text, attempts integer, recorded_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_rows integer;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  RETURN QUERY
    SELECT d.id, d.subject_ids[1], d.session_id, d.reason_code,
           cognition_private.analysis_consolidation_attempts_v1(p_user_id, d.subject_ids[1]), d.recorded_at
      FROM cognition_private.decision_records d
     WHERE d.user_id = p_user_id AND d.decision_kind = 'ANALYSIS_OUTCOME'
       AND (p_session_id IS NULL OR d.session_id = p_session_id)
       AND cognition_private.analysis_unsettled_v1(d)
       AND cognition_private.analysis_consolidation_attempts_v1(p_user_id, d.subject_ids[1]) < 3
       -- never work that can no longer be processed lawfully (0258: the conversation, the consent epoch, a withdrawal)
       AND NOT cognition_private.owed_work_void_v1(d)
     ORDER BY d.recorded_at, d.id
     LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 100), 200));
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  INSERT INTO cognition_private.decision_record_reads (user_id, reader, purpose_code, rows_read)
  VALUES (p_user_id, 'cognition.unsettled-analysis', 'OWED_WORK', v_rows);
END$$;

-- 4a. The 90-day prune keeps unsettled analysis while it is still offered (0252's rule for owed work, for this class).
SELECT pg_temp.isr01_0270_edit('public.server_prune_cognitive_decisions_v1(integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$       OR cognition_private.owed_work_void_v1(x))
$e$,
    'to', $e$       OR cognition_private.owed_work_void_v1(x))
       -- ISR-01 (0270, CA-07): unsettled analysis is owed work too - every analysis outcome of a turn is kept while the turn
       -- is still offered (its latest outcome unsettled, fewer than three consolidation attempts, still lawful to process),
       -- so the attempt count that bounds it never ages out from under it; then they age out as before.
       AND NOT (x.decision_kind = 'ANALYSIS_OUTCOME' AND cardinality(x.subject_ids) >= 1
                AND cognition_private.analysis_turn_offered_v1(x.user_id, x.subject_ids[1]))
$e$)));

-- 4b. The conversation's deletion and the withdrawal erase it with the owed work (0258 B-6.5), whatever its attempts.
SELECT pg_temp.isr01_0270_edit('cognition_private.erase_owed_work_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$   WHERE d.user_id = p_user_id AND d.outcome IN ('HELD_OWED', 'FAILED_OWED') AND cognition_private.owed_unsettled_v1(d)
$e$,
    'to', $e$   WHERE d.user_id = p_user_id
     AND ((d.outcome IN ('HELD_OWED', 'FAILED_OWED') AND cognition_private.owed_unsettled_v1(d))
          -- ISR-01 (0270, CA-07): unsettled analysis is owed work of the conversation too - every outcome saying so, not
          -- only the latest of its turn (erasing the latest alone would leave the one before it standing as the latest).
          OR (d.decision_kind = 'ANALYSIS_OUTCOME' AND d.reason_code IN ('PARTLY_UNDERSTOOD', 'NOT_YET_CLEAR', 'FAILED_OWED')))
$e$)));

-- 4c. The append-only guard admits exactly that deletion, inside 0258's transaction-bound owed erasure.
SELECT pg_temp.isr01_0270_edit('cognition_private.guard_append_only_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    IF OLD.outcome IN ('HELD_OWED', 'FAILED_OWED') THEN RETURN OLD; END IF;
$e$,
    'to', $e$    IF OLD.outcome IN ('HELD_OWED', 'FAILED_OWED') THEN RETURN OLD; END IF;
    -- ISR-01 (0270, CA-07): ... and an unsettled analysis outcome (content-free; its turn's conversation is being deleted).
    IF OLD.decision_kind = 'ANALYSIS_OUTCOME' AND OLD.reason_code IN ('PARTLY_UNDERSTOOD', 'NOT_YET_CLEAR', 'FAILED_OWED') THEN RETURN OLD; END IF;
$e$)));

DROP FUNCTION pg_temp.isr01_0270_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES AND ERASURE COVERAGE (§5.4 rule 1)
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.evidence_statements OWNER TO postgres;
ALTER TABLE cognition_private.evidence_statements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.evidence_statements FROM PUBLIC;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.evidence_statements', 'ACCOUNT_CASCADE');

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.interpretation_writer_v1()', 'cognition_private.interpretation_active_v1(uuid)',
      'cognition_private.interpretation_writer_admitted_v1(uuid,text)', 'cognition_private.evidence_statement_fence_v1()',
      'cognition_private.evidence_statement_readable_v1(uuid,uuid)',
      'cognition_private.analysis_unsettled_v1(cognition_private.decision_records)',
      'cognition_private.analysis_consolidation_attempts_v1(uuid,uuid)', 'cognition_private.analysis_turn_offered_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
             AND p.proname IN ('server_commit_interpreted_exchange_v1', 'server_commit_interpreted_call_half_v1',
                               'server_record_interpreted_thread_knowledge_v1', 'server_record_evidence_statement_v1',
                               'server_read_interpretation_topics_v1', 'server_unsettled_analysis_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
  v_pair text[];
  v_new regprocedure;
  v_old regprocedure;
BEGIN
  -- The six public functions: one of each, postgres-owned definers with an empty search_path, the server channel only.
  IF (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('server_commit_interpreted_exchange_v1', 'server_commit_interpreted_call_half_v1',
                          'server_record_interpreted_thread_knowledge_v1', 'server_record_evidence_statement_v1',
                          'server_read_interpretation_topics_v1', 'server_unsettled_analysis_v1')
        AND p.prosecdef AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""']
        AND has_function_privilege('service_role', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND NOT EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0)) <> 6 THEN
    RAISE EXCEPTION 'ISR-01 0270: a public function of this migration is not a postgres-owned definer for the server channel only';
  END IF;
  -- Each wrapper has exactly the arguments and the answer of the function it wraps.
  FOREACH v_pair SLICE 1 IN ARRAY ARRAY[
      ARRAY['server_commit_interpreted_exchange_v1', 'server_commit_finalized_exchange_v1'],
      ARRAY['server_commit_interpreted_call_half_v1', 'server_commit_call_analysis_half_v1'],
      ARRAY['server_record_interpreted_thread_knowledge_v1', 'server_record_thread_semantic_knowledge_v1']] LOOP
    SELECT p.oid::regprocedure INTO STRICT v_new FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = v_pair[1];
    SELECT p.oid::regprocedure INTO STRICT v_old FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = v_pair[2];
    IF pg_get_function_identity_arguments(v_new) IS DISTINCT FROM pg_get_function_identity_arguments(v_old)
       OR pg_get_function_result(v_new) IS DISTINCT FROM pg_get_function_result(v_old) THEN
      RAISE EXCEPTION 'ISR-01 0270: % does not have the arguments and the answer of %', v_pair[1], v_pair[2];
    END IF;
    v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = v_new);
    IF v_src NOT LIKE '%cognition_private.interpretation_active_v1(p_user_id)%'
       OR v_src NOT LIKE '%set_config(''qandeel.cognition_writer'', ''INTERPRETATION'', true)%public.' || v_pair[2] || '(%EXCEPTION WHEN OTHERS THEN%set_config(''qandeel.cognition_writer'', '''', true);%RAISE;%set_config(''qandeel.cognition_writer'', '''', true);%' THEN
      RAISE EXCEPTION 'ISR-01 0270: % is not ACTIVE-gated, marked and reset around %', v_pair[1], v_pair[2];
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0270: an application role executes a cognition_private internal';
  END IF;
  -- The marker is read by the one marker function; nothing but the three wrappers sets it.
  IF (SELECT count(*) FROM pg_proc p WHERE p.prosrc LIKE '%qandeel.cognition_writer%') <> 4
     OR (SELECT count(*) FROM pg_proc p WHERE p.prosrc LIKE '%set_config(''qandeel.cognition_writer''%') <> 3 THEN
    RAISE EXCEPTION 'ISR-01 0270: the writer marker is set or read outside the three wrappers and the one marker function';
  END IF;
  -- The two fences: 0270's admission sits on 0252's stop only, after the fence's own refusal; every earlier edit is kept.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure);
  IF v_src NOT LIKE '%IF v_person_act_possible AND cardinality(v_sources) = 0 AND cardinality(v_lineage) = 0 THEN RETURN NEW; END IF;%v_outcome := cognition_private.evidence_fence_v1(%IF v_outcome <> ''PROCEED'' THEN%DETAIL = v_outcome;%ISR-01 (0252, DEC-10)%legacy_writer_stopped_v1(%ISR-01 (0270, WP2.1)%interpretation_writer_admitted_v1(%DISCARD_LEGACY_WRITER_STOPPED%'
     OR (length(v_src) - length(replace(v_src, 'interpretation_writer', ''))) / length('interpretation_writer') <> 1
     OR (length(v_src) - length(replace(v_src, 'ERRCODE = ''PT409''', ''))) / length('ERRCODE = ''PT409''') <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0270: the write fence does not carry the admission on 0252''s stop only, after its own refusal';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.thread_understanding_fence_v1(uuid,uuid,uuid,integer,jsonb)'::regprocedure);
  IF v_src NOT LIKE '%v_outcome := cognition_private.evidence_fence_v1(%ISR-01 (0252, DEC-10)%IF v_outcome = ''PROCEED'' AND cognition_private.legacy_writer_stopped_v1(%ISR-01 (0270, WP2.1)%interpretation_writer_admitted_v1(%RETURN ''DISCARD_LEGACY_WRITER_STOPPED'';%RETURN v_outcome;%' THEN
    RAISE EXCEPTION 'ISR-01 0270: the inline thread-understanding fence does not carry the admission on 0252''s stop only';
  END IF;
  -- The admission requires all of: the marker, ACTIVE, an INTERPRETATION table by name (never the Reading meaning index).
  IF cognition_private.interpretation_writer_admitted_v1(NULL, 'public.conversation_threads')
     OR cognition_private.legacy_writer_responsibility_v1('public.conversation_thread_semantic_names') <> 'INTERPRETATION' THEN
    RAISE EXCEPTION 'ISR-01 0270: the admission answers true without a person, or 0252''s map changed';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.interpretation_writer_admitted_v1(uuid,text)'::regprocedure);
  IF v_src NOT LIKE '%interpretation_writer_v1()%reading_embeddings%= ''INTERPRETATION''%interpretation_active_v1(p_user_id)%' THEN
    RAISE EXCEPTION 'ISR-01 0270: the admission is not the declared conjunction';
  END IF;
  -- The settlement keeps 0231 and counts the new family; the family CHECK admits the two.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'::regprocedure);
  IF v_src NOT LIKE '%CTKL-01 TASK 6 OC-B (0231): A PROBE THE LEDGER PROVES UNPAID%''THREAD_CONTINUITY'',%''INTERPRETATION''%' THEN
    RAISE EXCEPTION 'ISR-01 0270: the settlement lost 0231''s refund or does not count the INTERPRETATION family';
  END IF;
  IF NOT (SELECT pg_get_constraintdef(c.oid) ~ '''INTERPRETATION''' AND pg_get_constraintdef(c.oid) ~ '''CONSOLIDATION'''
                 AND pg_get_constraintdef(c.oid) ~ '''READING_RETRIEVAL_EMBEDDING''' AND pg_get_constraintdef(c.oid) ~ '''LIVE_ATTENTION_EVALUATION'''
            FROM pg_constraint c WHERE c.conname = 'ai_provider_calls_feature_family_check' AND c.conrelid = 'public.ai_provider_calls'::regclass) THEN
    RAISE EXCEPTION 'ISR-01 0270: the feature family CHECK is not the declared one';
  END IF;
  -- The statements: default-deny, no application privilege, fenced, immutable, cascading from the item and the account.
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.oid = 'cognition_private.evidence_statements'::regclass
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres'))
     OR EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
                 AND has_table_privilege(r.rolname, 'cognition_private.evidence_statements', 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0270: the evidence statements are not default-deny';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgrelid = 'cognition_private.evidence_statements'::regclass
        AND t.tgfoid IN ('cognition_private.evidence_statement_fence_v1()'::regprocedure, 'cognition_private.guard_append_only_v1()'::regprocedure)) <> 2
     OR (SELECT count(*) FROM pg_constraint c WHERE c.conrelid = 'cognition_private.evidence_statements'::regclass AND c.contype = 'f'
           AND c.confdeltype = 'c' AND c.confrelid IN ('cognition_private.evidence_items'::regclass, 'public.users'::regclass)) <> 2
     OR NOT EXISTS (SELECT 1 FROM account_erasure_private.coverage_registry r
                     WHERE r.relation = 'cognition_private.evidence_statements' AND r.coverage = 'ACCOUNT_CASCADE') THEN
    RAISE EXCEPTION 'ISR-01 0270: the evidence statements are not fenced, immutable, cascading and registered';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.evidence_statement_fence_v1()'::regprocedure);
  IF v_src NOT LIKE '%cognition_private.evidence_fence_v1(NEW.user_id, v_sources, v_lineage, v_subjects, true)%DETAIL = v_outcome;%DISCARD_RESPONSIBILITY_NOT_ACTIVE%' THEN
    RAISE EXCEPTION 'ISR-01 0270: the statement fence does not ask 0236''s fence under the person''s lock';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_reevaluate_evidence_items_v1(cognition_private.erasure_runs)'::regprocedure)
       NOT LIKE '%ISR-01 (0270)%DELETE FROM cognition_private.evidence_statements%EVIDENCE_REMAINING_SUPPORT_BARRED%' THEN
    RAISE EXCEPTION 'ISR-01 0270: the re-evaluation does not erase the statement of a re-evaluated item';
  END IF;
  -- Unsettled analysis: the prune, the owed erasure and the guard keep 0252 / 0258 and carry this migration's clause.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_prune_cognitive_decisions_v1(integer)'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0252, DEC-10)%ISR-01 (0258, B-6.5)%ISR-01 (0270, CA-07)%analysis_turn_offered_v1(%' THEN
    RAISE EXCEPTION 'ISR-01 0270: the prune lost an earlier exemption or does not keep unsettled analysis';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erase_owed_work_v1(uuid,uuid)'::regprocedure);
  IF v_src NOT LIKE '%cognition.owed_erasure%owed_unsettled_v1(d)%ISR-01 (0270, CA-07)%d.decision_kind = ''ANALYSIS_OUTCOME'' AND d.reason_code IN (%p_session_id IS NULL OR d.session_id = p_session_id%' THEN
    RAISE EXCEPTION 'ISR-01 0270: the owed erasure does not cover unsettled analysis within its conversation bound';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.guard_append_only_v1()'::regprocedure);
  IF v_src NOT LIKE '%cognition_private.account_erasure_v1()%cognition.retention_prune%ISR-01 (0258, B-6.5)%cognition.owed_erasure%ISR-01 (0270, CA-07)%COGNITION_RECORD_IS_APPEND_ONLY%' THEN
    RAISE EXCEPTION 'ISR-01 0270: the append-only guard lost an earlier admission or lacks the unsettled-analysis one';
  END IF;
END$$;
