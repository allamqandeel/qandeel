-- =====================================================================================================================
-- 0210 — INTEL-RECOVERY-01: QANDEEL Intelligence Recovery (the Product Owner's authorization, 2026-12-02).
--
-- QRE-01 showed QANDEEL refusing its own understanding: one element-level slip of a model proposal rejected a whole unit,
-- the rejection was reported as a provider outage, the item parked and retried every 300 s forever, and the session's
-- analysis order froze behind it (P1); a café introduced as «بفكر أفتح…» / «المكان ده» never became a subject because the
-- model had not marked it RESOLVED (H-3); a written message after a call committed its analysis ahead of the call's
-- pending turns (P16). The API now normalises proposals instead of refusing them, re-asks once, and otherwise records a
-- unit as uncertain (never lost, never blocking). This migration is the database half:
--
--   1. FOCUS CONTINUITY (0066's writer, forward-replaced). An identity-free continuation of any focus of the Session is
--      stored. Contradictory grounding, an unknown focus and a second focus for one identity stay refused.
--   2. ONE ANALYSIS ORDER FOR WRITTEN AND SPOKEN MESSAGES (P16). A written exchange that completes while earlier items of
--      its session are still open joins the END of that order (server_defer_text_exchange_to_analysis_order_v1), so its
--      analysis is committed after theirs, never ahead of them and never with hindsight. The EXCHANGE half CHECK admits
--      such a trailing item (an index after the call's turns); everything else of 0191's order is unchanged.
--   3. PERSISTED DIAGNOSTICS (no content). voice_private.semantic_analysis_diagnostics records, per established or failed
--      analysis of one turn, its failure class and content-free codes (repairs, uncertainty, whole-turn segmentation,
--      held Thread decisions). Codes only: never words, never a transcript, never memory content. The call analysis
--      worker reads the latest failure class of a turn (server_read_semantic_failure_class_v1) to bound paid retries.
--   4. A MEMORY COMMAND TURN IS NOT HYPOTHESIS MATERIAL (P9). Eligibility no longer pre-judges a message by keyword
--      patterns, so the structural fact that a turn issued or answered a Memory command (0128 / 0152) is read here,
--      content-free (server_read_turn_is_memory_command_v1) - the same rule 0152 / 0173 apply to background capture.
--
-- The Product Owner's completion round (2026-12-02) adds:
--
--   5. QANDEEL'S UNDERSTANDING OF A TOPIC (C1 / C2). The establishing judgement that decides a new Thread now also says
--      what the topic is called (in the person's own language and dialect, or nothing when it is not yet clear) and how
--      it relates to topics the person already has (PART_OF / CONTAINS / RELATED, or nothing). Both are stored in their
--      own append-only, owner-scoped ledgers - never on conversation_threads, whose shape 0068 keeps label- and
--      parent-free - by server_record_thread_semantic_knowledge_v1 (a name: first record wins; relations: see 7). The five readers of a Thread's name
--      (0199, 0200, 0204, 0208's Replay resolver and so its moment read) gain ONE branch: the person's own alias, then
--      QANDEEL's name, then the person's grounding wording, then nothing. A rename always wins; Replay shows QANDEEL's
--      name only from the position the Thread was established at (the judgement that named it), never before.
--   6. NO LOST WRITTEN KNOWLEDGE (C3). A written exchange whose analysis failed is found again
--      (server_read_unanalysed_written_exchanges_v1) and analysed first, in order, by the person's next message; how
--      many paid attempts a turn's analysis has spent is read from its own content-free diagnostics
--      (server_read_semantic_failure_history_v1), so the written path has the call queue's one bound.
--
-- The Product Owner's final decisions (2026-12-02) add:
--
--   7. EVOLVING RELATIONS (D1). A relation is no longer fixed at a topic's establishment. The relations ledger is an
--      append-only history of what QANDEEL understood about a PAIR of the person's topics and WHEN (the session and the
--      semantic position of the unit that made it clear): a relation discovered between two existing topics, a correction,
--      or a withdrawal (NOT_RELATED). Each record is stored once per change - an equivalent judgement writes nothing - and
--      the latest record of a pair is the current understanding; every earlier one stays, so the state at any past
--      position is the records known by then (server_read_thread_relations_v1). Nothing is merged, moved or ranked.
--   8. STRANDED WRITTEN KNOWLEDGE (D2). A written exchange left unanalysed BEFORE a later analysed turn is offered too,
--      marked `stranded`: the API keeps it whole and uncertain at the CURRENT position (no provider request), so the next
--      message's own judgement may understand it from what the person says now. Its turn and every committed position
--      before now are untouched: nothing is analysed as if it had been understood earlier.
-- Unchanged and still enforced: the owner, user isolation (every command proves the turn is the caller's), the Session
-- Semantic Clock, the half coordinator's order gate, integrity abandonment, the daily attempt budget (a safety net; the
-- commercial obligation stays QAN-BL-INTEL-08's) and the account erasure (every new row cascades from its user, session
-- and turn). The one function replaced is its origin statement plus the declared edit in
-- database/intel-recovery-0210-substitutions.mjs.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. FOCUS CONTINUITY.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.persist_conversation_unit_focus_semantics_v1(
  p_cu public.conversation_units,
  p_focus_commit_batch_id uuid,
  p_bundle jsonb,
  p_event_sequence bigint
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  uuid_shape constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  function_vocabulary constant text[] := ARRAY['INFORM_REPORT','ASK','REQUEST','ACKNOWLEDGE','AGREE','DISAGREE_CHALLENGE',
    'ELABORATE','CLARIFY','CORRECT','RECALL','FOCUS_SHIFT','FUNCTION_UNRESOLVED'];
  sequence_vocabulary constant text[] := ARRAY['UNMARKED','INITIATING','RESPONSIVE','FOLLOW_UP'];
  cu_text text := p_cu.committed_text;
  functions text[];
  function_count integer;
  sequence_position text;
  target_cu uuid;
  entries jsonb;
  entry jsonb;
  idx integer;
  entry_count integer;
  a_text text;
  a_occurrence integer;
  a_start integer;
  a_end integer;
  ref_state text;
  ref_handle uuid;
  ref_creates boolean;
  ref_candidates uuid[];
  candidate uuid;
  ref_states text[] := ARRAY[]::text[];
  ref_handles uuid[] := ARRAY[]::uuid[];
  claimant_kind text;
  claimant_handle uuid;
  claim_frame text;
  attention jsonb;
  attention_kind text;
  attention_reason text;
  focus_id uuid;
  creates_focus boolean;
  grounding_index integer;
  grounding_handle uuid;
  focus_grounding_handle uuid;
  current_focus uuid;
BEGIN
  IF p_event_sequence IS NULL OR p_event_sequence < 1 THEN
    RAISE EXCEPTION 'SAME_SP_SEQUENCE_INTEGRITY' USING ERRCODE='55000';
  END IF;
  IF jsonb_typeof(p_bundle) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(p_bundle)) <> 7
     OR NOT (p_bundle ? 'unit_id') OR NOT (p_bundle ? 'functions') OR NOT (p_bundle ? 'sequence_position')
     OR NOT (p_bundle ? 'target_cu_id') OR NOT (p_bundle ? 'references')
     OR NOT (p_bundle ? 'claim_attributions') OR NOT (p_bundle ? 'attention') THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
      DETAIL='A semantic bundle carries exactly unit_id, functions, sequence_position, target_cu_id, references, claim_attributions and attention.';
  END IF;

  -- Conversational functions: frozen vocabulary, non-empty, distinct, and
  -- FUNCTION_UNRESOLVED standing alone (CU-04/05/06).
  IF jsonb_typeof(p_bundle -> 'functions') <> 'array' THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_bundle -> 'functions') AS f(value) WHERE jsonb_typeof(f.value) <> 'string') THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
  END IF;
  SELECT array_agg(f.value ORDER BY f.ordinality) INTO functions
    FROM jsonb_array_elements_text(p_bundle -> 'functions') WITH ORDINALITY AS f(value, ordinality);
  function_count := COALESCE(cardinality(functions), 0);
  IF function_count = 0 OR function_count > 12 OR NOT (functions <@ function_vocabulary)
     OR (SELECT count(DISTINCT f) FROM unnest(functions) AS d(f)) <> function_count
     OR ('FUNCTION_UNRESOLVED' = ANY (functions) AND function_count <> 1) THEN
    RAISE EXCEPTION 'INVALID_FOCUS_FUNCTION' USING ERRCODE='22023',
      DETAIL='Only the frozen conversational-function vocabulary is representable; FUNCTION_UNRESOLVED stands alone.';
  END IF;

  -- Sequence position and prior-CU target binding.
  IF jsonb_typeof(p_bundle -> 'sequence_position') <> 'string' THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
  END IF;
  sequence_position := p_bundle ->> 'sequence_position';
  IF NOT (sequence_position = ANY (sequence_vocabulary)) THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
      DETAIL='Only the four frozen sequence positions are representable.';
  END IF;
  IF jsonb_typeof(p_bundle -> 'target_cu_id') = 'null' THEN
    target_cu := NULL;
  ELSIF jsonb_typeof(p_bundle -> 'target_cu_id') = 'string' AND (p_bundle ->> 'target_cu_id') ~* uuid_shape THEN
    target_cu := (p_bundle ->> 'target_cu_id')::uuid;
    -- A target is a PRIOR committed CU of the same Session and owner: never
    -- the current CU, never a later one, never another Session.
    IF NOT EXISTS (SELECT 1 FROM public.conversation_units t
                    WHERE t.id = target_cu AND t.session_id = p_cu.session_id AND t.user_id = p_cu.user_id
                      AND t.session_position < p_cu.session_position) THEN
      RAISE EXCEPTION 'UNKNOWN_TARGET_CU' USING ERRCODE='22023',
        DETAIL='A local target is a prior committed CU of the same Session.';
    END IF;
    IF sequence_position IN ('INITIATING', 'UNMARKED') THEN
      RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
        DETAIL='An initiating or unmarked contribution binds to no target.';
    END IF;
  ELSE
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
  END IF;

  INSERT INTO public.conversation_unit_focus_semantics (
    cu_id, focus_commit_batch_id, user_id, session_id, session_position, same_sp_event_sequence,
    functions, sequence_position, target_cu_id)
  VALUES (p_cu.id, p_focus_commit_batch_id, p_cu.user_id, p_cu.session_id, p_cu.session_position, p_event_sequence,
    functions, sequence_position, target_cu);

  -- References (CU-10 / CU-11 / CU-16), in index order: a handle first
  -- grounded by this CU becomes selectable for a later index of the same CU.
  entries := p_bundle -> 'references';
  IF jsonb_typeof(entries) <> 'array' OR jsonb_array_length(entries) > 32 THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
  END IF;
  entry_count := jsonb_array_length(entries);
  FOR idx IN 0 .. entry_count - 1 LOOP
    entry := entries -> idx;
    IF jsonb_typeof(entry) <> 'object' THEN
      RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
    END IF;
    IF (SELECT count(*) FROM jsonb_object_keys(entry)) <> 9
       OR NOT (entry ? 'reference_index') OR NOT (entry ? 'anchor_text') OR NOT (entry ? 'anchor_occurrence')
       OR NOT (entry ? 'span_start') OR NOT (entry ? 'span_end') OR NOT (entry ? 'state')
       OR NOT (entry ? 'resolved_handle_id') OR NOT (entry ? 'creates_handle') OR NOT (entry ? 'candidate_handle_ids')
       OR jsonb_typeof(entry -> 'reference_index') <> 'number' OR (entry ->> 'reference_index') <> idx::text
       OR jsonb_typeof(entry -> 'state') <> 'string'
       OR jsonb_typeof(entry -> 'creates_handle') <> 'boolean'
       OR jsonb_typeof(entry -> 'candidate_handle_ids') <> 'array'
       OR jsonb_typeof(entry -> 'resolved_handle_id') NOT IN ('null', 'string') THEN
      RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
        DETAIL='A reference resolution carries exactly its ordered index, an exact anchor, one state, one optional handle, the creates_handle flag and the candidate list.';
    END IF;
    SELECT v.anchor_text, v.anchor_occurrence, v.span_start, v.span_end
      INTO a_text, a_occurrence, a_start, a_end
      FROM public.validate_conversation_focus_anchor_v1(cu_text, entry) v;

    ref_state := entry ->> 'state';
    IF ref_state NOT IN ('RESOLVED', 'AMBIGUOUS', 'UNRESOLVED') THEN
      RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
        DETAIL='A reference is exactly one of RESOLVED, AMBIGUOUS or UNRESOLVED.';
    END IF;
    ref_creates := (entry ->> 'creates_handle')::boolean;
    IF jsonb_typeof(entry -> 'resolved_handle_id') = 'null' THEN
      ref_handle := NULL;
    ELSIF (entry ->> 'resolved_handle_id') ~* uuid_shape THEN
      ref_handle := (entry ->> 'resolved_handle_id')::uuid;
    ELSE
      RAISE EXCEPTION 'UNKNOWN_REFERENCE_HANDLE' USING ERRCODE='22023',
        DETAIL='Only a canonical stable handle UUID is representable; prepared identities never cross this boundary.';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(entry -> 'candidate_handle_ids') AS c(value)
                WHERE jsonb_typeof(c.value) <> 'string' OR (c.value #>> '{}') !~* uuid_shape) THEN
      RAISE EXCEPTION 'UNKNOWN_REFERENCE_HANDLE' USING ERRCODE='22023';
    END IF;
    SELECT COALESCE(array_agg((c.value #>> '{}')::uuid), ARRAY[]::uuid[]) INTO ref_candidates
      FROM jsonb_array_elements(entry -> 'candidate_handle_ids') AS c(value);
    -- Every named candidate must be a same-Session handle BEFORE cardinality
    -- is judged (exactly as the T-03B1a validator orders it), so an invented
    -- or foreign identity is reported as such rather than as a count problem.
    FOREACH candidate IN ARRAY ref_candidates LOOP
      IF NOT EXISTS (SELECT 1 FROM public.conversation_reference_handles h
                      WHERE h.id = candidate AND h.session_id = p_cu.session_id AND h.user_id = p_cu.user_id) THEN
        RAISE EXCEPTION 'UNKNOWN_REFERENCE_HANDLE' USING ERRCODE='22023',
          DETAIL='An ambiguity candidate must be an already-legitimate handle of this Session.';
      END IF;
    END LOOP;

    IF ref_state = 'RESOLVED' THEN
      IF ref_handle IS NULL OR cardinality(ref_candidates) <> 0 THEN
        RAISE EXCEPTION 'INVALID_REFERENCE_CARDINALITY' USING ERRCODE='22023',
          DETAIL='RESOLVED asserts exactly one handle and no ambiguous candidate.';
      END IF;
      IF ref_creates THEN
        -- A new handle is first grounded by THIS CU only.
        IF EXISTS (SELECT 1 FROM public.conversation_reference_handles h WHERE h.id = ref_handle) THEN
          RAISE EXCEPTION 'REFERENCE_HANDLE_ALREADY_GROUNDED' USING ERRCODE='22023',
            DETAIL='A new handle cannot claim first grounding in a different, prior or future CU.';
        END IF;
        INSERT INTO public.conversation_reference_handles (id, user_id, session_id, first_cu_id, first_sp, first_event_sequence)
        VALUES (ref_handle, p_cu.user_id, p_cu.session_id, p_cu.id, p_cu.session_position, p_event_sequence);
      ELSIF NOT EXISTS (SELECT 1 FROM public.conversation_reference_handles h
                         WHERE h.id = ref_handle AND h.session_id = p_cu.session_id AND h.user_id = p_cu.user_id) THEN
        RAISE EXCEPTION 'UNKNOWN_REFERENCE_HANDLE' USING ERRCODE='22023',
          DETAIL='A resolved handle must already be legitimate in this Session before this reference.';
      END IF;
    ELSIF ref_state = 'AMBIGUOUS' THEN
      IF ref_handle IS NOT NULL OR ref_creates
         OR (SELECT count(DISTINCT c) FROM unnest(ref_candidates) AS d(c)) < 2
         OR (SELECT count(DISTINCT c) FROM unnest(ref_candidates) AS d(c)) <> cardinality(ref_candidates) THEN
        RAISE EXCEPTION 'INVALID_REFERENCE_CARDINALITY' USING ERRCODE='22023',
          DETAIL='AMBIGUOUS asserts no identity and at least two distinct candidate handles.';
      END IF;
    ELSIF ref_handle IS NOT NULL OR ref_creates OR cardinality(ref_candidates) <> 0 THEN
      RAISE EXCEPTION 'INVALID_REFERENCE_CARDINALITY' USING ERRCODE='22023',
        DETAIL='UNRESOLVED asserts no identity at all.';
    END IF;

    INSERT INTO public.conversation_reference_resolutions (
      cu_id, reference_index, user_id, session_id, session_position, same_sp_event_sequence,
      anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
    VALUES (p_cu.id, idx, p_cu.user_id, p_cu.session_id, p_cu.session_position, p_event_sequence,
      a_text, a_occurrence, a_start, a_end, ref_state, ref_handle);
    FOREACH candidate IN ARRAY ref_candidates LOOP
      INSERT INTO public.conversation_reference_resolution_candidates (cu_id, reference_index, handle_id, user_id, session_id)
      VALUES (p_cu.id, idx, candidate, p_cu.user_id, p_cu.session_id);
    END LOOP;
    ref_states := array_append(ref_states, ref_state);
    ref_handles := array_append(ref_handles, ref_handle);
  END LOOP;

  -- Claim attributions (CU-13 / CU-14). Only the three canonical claimant
  -- kinds are representable; a handle created by THIS CU's references is a
  -- legitimate claimant.
  entries := p_bundle -> 'claim_attributions';
  IF jsonb_typeof(entries) <> 'array' OR jsonb_array_length(entries) > 16 THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
  END IF;
  entry_count := jsonb_array_length(entries);
  FOR idx IN 0 .. entry_count - 1 LOOP
    entry := entries -> idx;
    IF jsonb_typeof(entry) <> 'object' THEN
      RAISE EXCEPTION 'INVALID_CLAIM_ATTRIBUTION' USING ERRCODE='22023';
    END IF;
    IF (SELECT count(*) FROM jsonb_object_keys(entry)) <> 8
       OR NOT (entry ? 'attribution_index') OR NOT (entry ? 'anchor_text') OR NOT (entry ? 'anchor_occurrence')
       OR NOT (entry ? 'span_start') OR NOT (entry ? 'span_end') OR NOT (entry ? 'claimant_kind')
       OR NOT (entry ? 'claimant_handle_id') OR NOT (entry ? 'claim_frame')
       OR jsonb_typeof(entry -> 'attribution_index') <> 'number' OR (entry ->> 'attribution_index') <> idx::text
       OR jsonb_typeof(entry -> 'claimant_kind') <> 'string' OR jsonb_typeof(entry -> 'claim_frame') <> 'string'
       OR jsonb_typeof(entry -> 'claimant_handle_id') NOT IN ('null', 'string') THEN
      RAISE EXCEPTION 'INVALID_CLAIM_ATTRIBUTION' USING ERRCODE='22023';
    END IF;
    SELECT v.anchor_text, v.anchor_occurrence, v.span_start, v.span_end
      INTO a_text, a_occurrence, a_start, a_end
      FROM public.validate_conversation_focus_anchor_v1(cu_text, entry) v;
    claimant_kind := entry ->> 'claimant_kind';
    claim_frame := entry ->> 'claim_frame';
    IF claimant_kind NOT IN ('CURRENT_CONVERSATIONAL_SPEAKER', 'REFERENCE_HANDLE', 'UNRESOLVED')
       OR claim_frame NOT IN ('DIRECT_ASSERTION', 'REPORTED_SPEECH', 'DIRECT_QUOTATION') THEN
      RAISE EXCEPTION 'INVALID_CLAIM_ATTRIBUTION' USING ERRCODE='22023',
        DETAIL='Only the canonical claimant kinds and the frozen claim frames are representable; NEW_CURRENT_CU_REFERENCE is prepared-only.';
    END IF;
    IF jsonb_typeof(entry -> 'claimant_handle_id') = 'null' THEN
      claimant_handle := NULL;
    ELSIF (entry ->> 'claimant_handle_id') ~* uuid_shape THEN
      claimant_handle := (entry ->> 'claimant_handle_id')::uuid;
    ELSE
      RAISE EXCEPTION 'UNKNOWN_REFERENCE_HANDLE' USING ERRCODE='22023';
    END IF;
    IF (claimant_kind = 'REFERENCE_HANDLE') <> (claimant_handle IS NOT NULL) THEN
      RAISE EXCEPTION 'INVALID_CLAIM_ATTRIBUTION' USING ERRCODE='22023',
        DETAIL='REFERENCE_HANDLE carries exactly one handle; the other claimant kinds carry none.';
    END IF;
    IF claimant_handle IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.conversation_reference_handles h
       WHERE h.id = claimant_handle AND h.session_id = p_cu.session_id AND h.user_id = p_cu.user_id) THEN
      RAISE EXCEPTION 'UNKNOWN_REFERENCE_HANDLE' USING ERRCODE='22023',
        DETAIL='A claimant handle must belong to this Session.';
    END IF;
    INSERT INTO public.conversation_claim_attributions (
      cu_id, attribution_index, user_id, session_id, session_position, same_sp_event_sequence,
      anchor_text, anchor_occurrence, span_start, span_end, claimant_kind, claimant_handle_id, claim_frame)
    VALUES (p_cu.id, idx, p_cu.user_id, p_cu.session_id, p_cu.session_position, p_event_sequence,
      a_text, a_occurrence, a_start, a_end, claimant_kind, claimant_handle, claim_frame);
  END LOOP;

  -- Independent attention (THR-01 / THR-02 / THR-11).
  attention := p_bundle -> 'attention';
  IF jsonb_typeof(attention) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(attention)) <> 5
     OR NOT (attention ? 'kind') OR NOT (attention ? 'reason') OR NOT (attention ? 'emerging_focus_id')
     OR NOT (attention ? 'creates_focus') OR NOT (attention ? 'grounding_reference_index')
     OR jsonb_typeof(attention -> 'kind') <> 'string' OR jsonb_typeof(attention -> 'reason') <> 'string'
     OR jsonb_typeof(attention -> 'creates_focus') <> 'boolean'
     OR jsonb_typeof(attention -> 'emerging_focus_id') NOT IN ('null', 'string')
     OR jsonb_typeof(attention -> 'grounding_reference_index') NOT IN ('null', 'number') THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
      DETAIL='Attention carries exactly kind, reason, emerging_focus_id, creates_focus and grounding_reference_index.';
  END IF;
  attention_kind := attention ->> 'kind';
  attention_reason := attention ->> 'reason';
  creates_focus := (attention ->> 'creates_focus')::boolean;
  IF NOT (
       (attention_kind = 'NO_INDEPENDENT_FOCUS'
          AND attention_reason IN ('INCIDENTAL_OR_SUBORDINATE','LOCAL_CLARIFICATION_OR_CORRECTION','UNRESOLVED_ATTENTION'))
    OR (attention_kind = 'ATTEND_EXISTING_FOCUS'
          AND attention_reason IN ('DIRECT_SUBJECT','DIRECT_REQUEST_OR_QUESTION','SUBSTANTIVE_ELABORATION',
                                   'LOCAL_CLARIFICATION_OR_CORRECTION','EXPLICIT_FOCUS_SHIFT'))
    OR (attention_kind = 'START_NEW_FOCUS'
          AND attention_reason IN ('DIRECT_SUBJECT','EXPLICIT_FOCUS_SHIFT','DIRECT_REQUEST_OR_QUESTION','SUBSTANTIVE_ELABORATION'))) THEN
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
      DETAIL='Only the three frozen attention kinds with their permitted reasons are representable.';
  END IF;
  IF jsonb_typeof(attention -> 'emerging_focus_id') = 'null' THEN
    focus_id := NULL;
  ELSIF (attention ->> 'emerging_focus_id') ~* uuid_shape THEN
    focus_id := (attention ->> 'emerging_focus_id')::uuid;
  ELSE
    RAISE EXCEPTION 'UNKNOWN_FOCUS_CANDIDATE' USING ERRCODE='22023',
      DETAIL='Only a canonical stable emerging_focus_id is representable; prepared identities never cross this boundary.';
  END IF;
  IF jsonb_typeof(attention -> 'grounding_reference_index') = 'null' THEN
    grounding_index := NULL;
  ELSIF (attention ->> 'grounding_reference_index') ~ '^[0-9]{1,2}$' THEN
    grounding_index := (attention ->> 'grounding_reference_index')::integer;
  ELSE
    RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023';
  END IF;
  IF grounding_index IS NOT NULL THEN
    IF grounding_index >= cardinality(ref_states) OR ref_states[grounding_index + 1] <> 'RESOLVED' THEN
      RAISE EXCEPTION 'FOCUS_GROUNDING_REQUIRED' USING ERRCODE='22023',
        DETAIL='Focus grounding names a RESOLVED reference of this same CU.';
    END IF;
    grounding_handle := ref_handles[grounding_index + 1];
  END IF;

  IF attention_kind = 'NO_INDEPENDENT_FOCUS' THEN
    IF focus_id IS NOT NULL OR creates_focus OR grounding_index IS NOT NULL THEN
      RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
        DETAIL='NO_INDEPENDENT_FOCUS carries no focus identity and no grounding.';
    END IF;
  ELSIF attention_kind = 'START_NEW_FOCUS' THEN
    IF focus_id IS NULL OR NOT creates_focus THEN
      RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
        DETAIL='START_NEW_FOCUS creates exactly one new stable focus identity.';
    END IF;
    IF grounding_index IS NULL THEN
      RAISE EXCEPTION 'FOCUS_GROUNDING_REQUIRED' USING ERRCODE='22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.conversation_emerging_focuses f WHERE f.id = focus_id) THEN
      RAISE EXCEPTION 'EMERGING_FOCUS_ALREADY_EXISTS' USING ERRCODE='22023';
    END IF;
    -- Continuity follows resolved identity: an already-represented locus is
    -- attended, never minted twice. The UNIQUE constraint is the structural
    -- backstop behind this typed rejection.
    IF EXISTS (SELECT 1 FROM public.conversation_emerging_focuses f
                WHERE f.session_id = p_cu.session_id AND f.grounding_handle_id = grounding_handle) THEN
      RAISE EXCEPTION 'EXISTING_FOCUS_CONTINUITY_REQUIRED' USING ERRCODE='22023',
        DETAIL='This identity already grounds an Emerging Focus of the Session; attend it instead of starting a second one.';
    END IF;
    INSERT INTO public.conversation_emerging_focuses (
      id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
    VALUES (focus_id, p_cu.user_id, p_cu.session_id, grounding_handle, p_cu.id, p_cu.session_position, p_event_sequence);
  ELSE
    IF focus_id IS NULL OR creates_focus THEN
      RAISE EXCEPTION 'INVALID_FOCUS_PAYLOAD' USING ERRCODE='22023',
        DETAIL='ATTEND_EXISTING_FOCUS names an existing focus and creates none.';
    END IF;
    SELECT f.grounding_handle_id INTO focus_grounding_handle
      FROM public.conversation_emerging_focuses f
     WHERE f.id = focus_id AND f.session_id = p_cu.session_id AND f.user_id = p_cu.user_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'UNKNOWN_FOCUS_CANDIDATE' USING ERRCODE='22023',
        DETAIL='An attended focus must already exist in this Session before this CU.';
    END IF;
    IF grounding_index IS NOT NULL THEN
      IF grounding_handle IS DISTINCT FROM focus_grounding_handle THEN
        RAISE EXCEPTION 'UNGROUNDED_FOCUS_CONTINUITY' USING ERRCODE='22023',
          DETAIL='Identity-specific continuity needs a RESOLVED reference to the handle that grounds the focus.';
      END IF;
    END IF;
    -- INTEL-RECOVERY-01 (0210): an identity-free continuation of ANY focus of this Session is accepted - the current one or an
    -- earlier one returned to, with or without unresolved mentions in the CU. The rule that refused it (the current
    -- focus only, and only with every reference RESOLVED) is withdrawn; contradictory grounding stays refused above.
  END IF;

  INSERT INTO public.conversation_emerging_focus_attention_events (
    cu_id, user_id, session_id, session_position, same_sp_event_sequence,
    attention_kind, attention_reason, emerging_focus_id, grounding_reference_index)
  VALUES (p_cu.id, p_cu.user_id, p_cu.session_id, p_cu.session_position, p_event_sequence,
    attention_kind, attention_reason, focus_id, grounding_index);
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. ONE ANALYSIS ORDER FOR WRITTEN AND SPOKEN MESSAGES.
-- ---------------------------------------------------------------------------------------------------------------------
-- An EXCHANGE item is a written exchange of the session's order: an adopted pre-call exchange (below 1, 0191) or a
-- trailing one deferred behind open items (after every turn of an ENDED call, below). Its reply is always named.
ALTER TABLE voice_private.call_analysis_queue DROP CONSTRAINT call_analysis_queue_half_check;
ALTER TABLE voice_private.call_analysis_queue ADD CONSTRAINT call_analysis_queue_half_check CHECK (CASE half
    WHEN 'EXCHANGE' THEN assistant_turn_id IS NOT NULL
    WHEN 'USER' THEN call_turn_index >= 1 AND assistant_turn_id IS NULL
    WHEN 'ASSISTANT' THEN call_turn_index >= 1 AND assistant_turn_id IS NULL
    ELSE false END);

-- NOT_DEFERRED: nothing earlier is open (or the exchange is already established): the text path establishes it now.
-- DEFERRED: earlier items are open; the exchange is queued after all of them, on the session's latest call, at an index
-- after that call's every turn and item. ALREADY_QUEUED: idempotent. A call still in progress is never appended to (a
-- written turn is not admitted during a call, 0192): LIVE_CALL_IN_PROGRESS.
CREATE FUNCTION public.server_defer_text_exchange_to_analysis_order_v1(p_user_id uuid, p_session_id uuid,
  p_user_turn_id uuid, p_assistant_turn_id uuid)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_call voice_private.calls;
  v_index integer;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_user_turn_id IS NULL OR p_assistant_turn_id IS NULL THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
       SELECT 1 FROM public.conversation_turns u
         JOIN public.conversation_turns a ON a.source_turn_id = u.id
        WHERE u.id = p_user_turn_id AND a.id = p_assistant_turn_id
          AND u.user_id = p_user_id AND u.session_id = p_session_id AND a.user_id = p_user_id AND a.session_id = p_session_id
          AND u.role = 'USER' AND a.role = 'ASSISTANT' AND u.status = 'COMPLETED' AND a.status = 'COMPLETED') THEN
    RAISE EXCEPTION 'TEXT_EXCHANGE_NOT_DEFERRABLE' USING ERRCODE = '22023',
      DETAIL = 'Only a completed written exchange of the caller''s own session joins its analysis order.';
  END IF;
  -- The session's calls are locked in order: the queue of this session is not appended to concurrently.
  PERFORM 1 FROM voice_private.calls c WHERE c.session_id = p_session_id AND c.user_id = p_user_id ORDER BY c.created_at, c.id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q WHERE q.turn_id = p_user_turn_id) THEN
    RETURN 'ALREADY_QUEUED';
  END IF;
  IF EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = p_user_turn_id)
     OR NOT EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q
                     WHERE q.session_id = p_session_id AND q.queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')) THEN
    RETURN 'NOT_DEFERRED';
  END IF;
  SELECT * INTO v_call FROM voice_private.calls c
   WHERE c.session_id = p_session_id AND c.user_id = p_user_id
   ORDER BY c.created_at DESC, c.id DESC LIMIT 1;
  IF v_call.id IS NULL THEN
    RAISE EXCEPTION 'CALL_ANALYSIS_ORDER_INVALID' USING ERRCODE = '55000';
  END IF;
  IF v_call.state <> 'ENDED' THEN
    RAISE EXCEPTION 'LIVE_CALL_IN_PROGRESS' USING ERRCODE = '55000';
  END IF;
  SELECT greatest(v_call.next_call_turn_index, coalesce(max(q.call_turn_index) + 1, 1)) INTO v_index
    FROM voice_private.call_analysis_queue q WHERE q.call_id = v_call.id;
  INSERT INTO voice_private.call_analysis_queue (call_id, call_turn_index, half, user_id, session_id, turn_id, assistant_turn_id)
  VALUES (v_call.id, v_index, 'EXCHANGE', p_user_id, p_session_id, p_user_turn_id, p_assistant_turn_id);
  RETURN 'DEFERRED';
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. PERSISTED DIAGNOSTICS (codes, never content).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE voice_private.semantic_analysis_diagnostics (
  id bigint GENERATED ALWAYS AS IDENTITY,
  user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  source_turn_id uuid NOT NULL,
  -- TEXT: the written path; CALL_HALF / CALL_EXCHANGE: the call analysis worker's items.
  analysis_path text NOT NULL,
  -- ESTABLISHED (with or without repairs / uncertainty), FAILED (a retry follows, or the item parks), DEFERRED (joined
  -- the analysis order behind open items).
  outcome text NOT NULL,
  failure_class text,
  codes text[] NOT NULL DEFAULT '{}'::text[],
  attempt integer,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT semantic_analysis_diagnostics_pk PRIMARY KEY (id),
  CONSTRAINT semantic_analysis_diagnostics_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT semantic_analysis_diagnostics_session_fk FOREIGN KEY (session_id) REFERENCES public.conversation_sessions (id) ON DELETE CASCADE,
  CONSTRAINT semantic_analysis_diagnostics_turn_fk FOREIGN KEY (source_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
  CONSTRAINT semantic_analysis_diagnostics_path_check CHECK (analysis_path IN ('TEXT', 'CALL_HALF', 'CALL_EXCHANGE')),
  CONSTRAINT semantic_analysis_diagnostics_outcome_check CHECK (outcome IN ('ESTABLISHED', 'FAILED', 'DEFERRED')),
  CONSTRAINT semantic_analysis_diagnostics_class_check CHECK (
    (outcome = 'FAILED') = (failure_class IS NOT NULL)
    AND (failure_class IS NULL OR failure_class IN (
      'PROVIDER_UNREACHABLE', 'PROVIDER_TIMEOUT', 'PROVIDER_REJECTED', 'STRUCTURAL', 'INTERNAL', 'DEFERRED', 'STALE', 'TRANSPORT'))),
  -- Codes only: each an upper-case identifier, at most 64 of them. Nothing here can hold words. (The joined form matches
  -- the code grammar AND splits back into exactly as many elements, so no element can hide a space or be NULL.)
  CONSTRAINT semantic_analysis_diagnostics_codes_check CHECK (array_ndims(codes) IS NULL OR (
    array_ndims(codes) = 1 AND cardinality(codes) <= 64
    AND array_to_string(codes, ' ') ~ '^[A-Z][A-Z0-9_]{0,63}( [A-Z][A-Z0-9_]{0,63})*$'
    AND cardinality(regexp_split_to_array(array_to_string(codes, ' '), ' ')) = cardinality(codes))),
  CONSTRAINT semantic_analysis_diagnostics_attempt_check CHECK (attempt IS NULL OR attempt >= 0)
);
CREATE INDEX semantic_analysis_diagnostics_session_idx ON voice_private.semantic_analysis_diagnostics (session_id, recorded_at);
CREATE INDEX semantic_analysis_diagnostics_turn_idx ON voice_private.semantic_analysis_diagnostics (source_turn_id);
CREATE INDEX semantic_analysis_diagnostics_user_idx ON voice_private.semantic_analysis_diagnostics (user_id);
ALTER TABLE voice_private.semantic_analysis_diagnostics ENABLE ROW LEVEL SECURITY;
-- The account erasure removes every row (cascade from the user, the session and the turn).
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('voice_private.semantic_analysis_diagnostics', 'ACCOUNT_CASCADE');

-- The one writer. The turn must be the caller's, in the named session (default deny).
CREATE FUNCTION public.server_record_semantic_analysis_diagnostics_v1(p_user_id uuid, p_session_id uuid,
  p_source_turn_id uuid, p_analysis_path text, p_outcome text, p_failure_class text, p_codes text[], p_attempt integer)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_source_turn_id IS NULL OR p_analysis_path IS NULL OR p_outcome IS NULL
     OR p_codes IS NULL THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_turns t
                  WHERE t.id = p_source_turn_id AND t.user_id = p_user_id AND t.session_id = p_session_id) THEN
    RAISE EXCEPTION 'DIAGNOSTICS_SOURCE_NOT_OWNED' USING ERRCODE = '42501';
  END IF;
  INSERT INTO voice_private.semantic_analysis_diagnostics
    (user_id, session_id, source_turn_id, analysis_path, outcome, failure_class, codes, attempt)
  VALUES (p_user_id, p_session_id, p_source_turn_id, p_analysis_path, p_outcome, p_failure_class, p_codes, p_attempt);
END$$;

-- The class of the latest FAILED analysis of the caller's own turn, or NULL. The call analysis worker reads it after the
-- bounded attempts to choose between waiting for an unreachable provider (unpaid) and the provider-free completion of a
-- paid failure (never an endless paid retry, never a lost turn).
CREATE FUNCTION public.server_read_semantic_failure_class_v1(p_user_id uuid, p_source_turn_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT d.failure_class FROM voice_private.semantic_analysis_diagnostics d
   WHERE d.user_id = p_user_id AND d.source_turn_id = p_source_turn_id AND d.outcome = 'FAILED'
   ORDER BY d.recorded_at DESC, d.id DESC LIMIT 1
$$;

-- Whether the caller's own turn issued or answered a Memory command: a boolean, never the command or its words. A turn
-- that is not the caller's answers false (default deny reveals nothing).
CREATE FUNCTION public.server_read_turn_is_memory_command_v1(p_user_id uuid, p_turn_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.memory_control_commands c
                  WHERE c.user_id = p_user_id AND c.source_turn_id = p_turn_id)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. QANDEEL'S UNDERSTANDING OF A TOPIC (C1 / C2): its name and its relations, beside the Thread, never on it.
-- ---------------------------------------------------------------------------------------------------------------------
-- The name QANDEEL's establishing judgement gave a Thread: one per Thread, never changed (append-only), removed with the
-- Thread (and so by the account erasure, which deletes the person's Threads). The person's rename is a separate ledger
-- (0198) and always wins over it; nothing here can change or hide what the person called a topic.
CREATE TABLE public.conversation_thread_semantic_names (
  thread_id uuid NOT NULL,
  user_id uuid NOT NULL,
  name_text text NOT NULL,
  prompt_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT conversation_thread_semantic_names_pk PRIMARY KEY (thread_id),
  CONSTRAINT conversation_thread_semantic_names_thread_fk FOREIGN KEY (thread_id) REFERENCES public.conversation_threads (id) ON DELETE CASCADE,
  CONSTRAINT conversation_thread_semantic_names_text_check CHECK (
    char_length(name_text) BETWEEN 1 AND 60 AND name_text = btrim(regexp_replace(name_text, '\s+', ' ', 'g'))),
  CONSTRAINT conversation_thread_semantic_names_prompt_check CHECK (char_length(prompt_version) BETWEEN 1 AND 128)
);
CREATE INDEX conversation_thread_semantic_names_user_idx ON public.conversation_thread_semantic_names (user_id);

-- What QANDEEL understood about how two of the person's topics relate, and WHEN (D1): an append-only history, one record
-- per change of the pair's understanding. A pair is stored in one orientation (thread_id < related_thread_id), the
-- relation read from thread_id's side: PART_OF (it is a part of the other, broader topic), CONTAINS (the other is a part
-- of it), RELATED, or NOT_RELATED (an earlier understanding withdrawn). The latest record of a pair is the current
-- understanding; a pair with no record, or whose latest is NOT_RELATED, is unrelated. No hierarchy is imposed, and
-- nothing is ever merged, moved or ranked by a relation. understood_session_id / understood_sp is the unit whose
-- judgement made it clear (the Session Semantic Clock is the chronology authority); prompt_version names the judgement.
CREATE TABLE public.conversation_thread_semantic_relations (
  id bigint GENERATED ALWAYS AS IDENTITY,
  thread_id uuid NOT NULL,
  related_thread_id uuid NOT NULL,
  user_id uuid NOT NULL,
  relation text NOT NULL,
  understood_session_id uuid NOT NULL,
  understood_sp integer NOT NULL,
  prompt_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT conversation_thread_semantic_relations_pk PRIMARY KEY (id),
  CONSTRAINT conversation_thread_semantic_relations_thread_fk FOREIGN KEY (thread_id) REFERENCES public.conversation_threads (id) ON DELETE CASCADE,
  CONSTRAINT conversation_thread_semantic_relations_related_fk FOREIGN KEY (related_thread_id) REFERENCES public.conversation_threads (id) ON DELETE CASCADE,
  CONSTRAINT conversation_thread_semantic_relations_session_fk FOREIGN KEY (understood_session_id) REFERENCES public.conversation_sessions (id) ON DELETE CASCADE,
  CONSTRAINT conversation_thread_semantic_relations_order_check CHECK (thread_id < related_thread_id),
  CONSTRAINT conversation_thread_semantic_relations_relation_check CHECK (relation IN ('PART_OF', 'CONTAINS', 'RELATED', 'NOT_RELATED')),
  CONSTRAINT conversation_thread_semantic_relations_sp_check CHECK (understood_sp >= 1),
  CONSTRAINT conversation_thread_semantic_relations_prompt_check CHECK (char_length(prompt_version) BETWEEN 1 AND 128)
);
CREATE INDEX conversation_thread_semantic_relations_pair_idx ON public.conversation_thread_semantic_relations (user_id, thread_id, related_thread_id, id);
CREATE INDEX conversation_thread_semantic_relations_related_idx ON public.conversation_thread_semantic_relations (related_thread_id);
CREATE INDEX conversation_thread_semantic_relations_session_idx ON public.conversation_thread_semantic_relations (understood_session_id);

CREATE FUNCTION public.reject_conversation_thread_semantic_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = '55000';
END$$;
CREATE TRIGGER conversation_thread_semantic_names_append_only
  BEFORE UPDATE ON public.conversation_thread_semantic_names
  FOR EACH ROW EXECUTE FUNCTION public.reject_conversation_thread_semantic_mutation();
CREATE TRIGGER conversation_thread_semantic_relations_append_only
  BEFORE UPDATE ON public.conversation_thread_semantic_relations
  FOR EACH ROW EXECUTE FUNCTION public.reject_conversation_thread_semantic_mutation();
ALTER TABLE public.conversation_thread_semantic_names ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_thread_semantic_relations ENABLE ROW LEVEL SECURITY;

-- The one writer, at the position of the unit whose judgement understood it (p_session_id / p_sp). Every Thread named
-- must be the caller's, the session the caller's and the position already committed; a Thread of that same session is
-- related only from its establishing position on (no hindsight). An unusable name or relation is refused whole (the API
-- has already normalised them, so a refusal here is a defect, never a judgement). A name: the first record wins. A
-- relation: recorded only when it CHANGES the pair's current understanding - an equivalent judgement, or NOT_RELATED for
-- a pair never related, writes nothing (D1). OUTCOMES: RECORDED, or ALREADY_RECORDED when nothing new was written.
CREATE FUNCTION public.server_record_thread_semantic_knowledge_v1(p_user_id uuid, p_thread_id uuid, p_topic_name text,
  p_relations jsonb, p_prompt_version text, p_session_id uuid, p_sp integer)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_name text := CASE WHEN p_topic_name IS NULL THEN NULL ELSE btrim(regexp_replace(p_topic_name, '\s+', ' ', 'g')) END;
  v_relation jsonb;
  v_related uuid;
  v_kind text;
  v_low uuid;
  v_high uuid;
  v_latest text;
  v_written integer := 0;
  v_count integer;
BEGIN
  IF p_user_id IS NULL OR p_thread_id IS NULL OR p_relations IS NULL OR jsonb_typeof(p_relations) <> 'array'
     OR p_prompt_version IS NULL OR char_length(p_prompt_version) NOT BETWEEN 1 AND 128
     OR p_session_id IS NULL OR p_sp IS NULL OR p_sp < 1
     OR (v_name IS NOT NULL AND char_length(v_name) NOT BETWEEN 1 AND 60) THEN
    RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = p_thread_id AND t.user_id = p_user_id)
     OR NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = p_user_id) THEN
    RAISE EXCEPTION 'THREAD_UNDERSTANDING_NOT_OWNED' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.session_semantic_clocks c WHERE c.session_id = p_session_id AND c.user_id = p_user_id AND c.current_sp >= p_sp) THEN
    RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
  END IF;
  FOR v_relation IN SELECT e.value FROM jsonb_array_elements(p_relations) AS e(value) LOOP
    IF jsonb_typeof(v_relation) <> 'object' OR jsonb_typeof(v_relation -> 'relatedThreadId') <> 'string'
       OR NOT coalesce(v_relation ->> 'relation' IN ('PART_OF', 'CONTAINS', 'RELATED', 'NOT_RELATED'), false)
       OR (v_relation ->> 'relatedThreadId') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
      RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
    END IF;
    v_related := (v_relation ->> 'relatedThreadId')::uuid;
    IF v_related = p_thread_id THEN
      RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = v_related AND t.user_id = p_user_id) THEN
      RAISE EXCEPTION 'THREAD_UNDERSTANDING_NOT_OWNED' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id IN (p_thread_id, v_related)
                AND t.established_session_id = p_session_id AND t.established_sp > p_sp) THEN
      RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF v_name IS NOT NULL THEN
    INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version)
    VALUES (p_thread_id, p_user_id, v_name, p_prompt_version)
    ON CONFLICT (thread_id) DO NOTHING;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_written := v_written + v_count;
  END IF;
  FOR v_relation IN SELECT e.value FROM jsonb_array_elements(p_relations) AS e(value) LOOP
    v_related := (v_relation ->> 'relatedThreadId')::uuid;
    v_kind := v_relation ->> 'relation';
    -- One orientation per pair: the relation is restated from the lower id's side.
    IF p_thread_id < v_related THEN
      v_low := p_thread_id; v_high := v_related;
    ELSE
      v_low := v_related; v_high := p_thread_id;
      v_kind := CASE v_kind WHEN 'PART_OF' THEN 'CONTAINS' WHEN 'CONTAINS' THEN 'PART_OF' ELSE v_kind END;
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('thread-relation:' || v_low::text || ':' || v_high::text, 0));
    SELECT r.relation INTO v_latest FROM public.conversation_thread_semantic_relations r
     WHERE r.user_id = p_user_id AND r.thread_id = v_low AND r.related_thread_id = v_high
     ORDER BY r.id DESC LIMIT 1;
    IF NOT FOUND THEN v_latest := NULL; END IF;
    CONTINUE WHEN v_latest IS NOT DISTINCT FROM v_kind OR (v_kind = 'NOT_RELATED' AND v_latest IS NULL);
    INSERT INTO public.conversation_thread_semantic_relations (thread_id, related_thread_id, user_id, relation, understood_session_id,
      understood_sp, prompt_version)
    VALUES (v_low, v_high, p_user_id, v_kind, p_session_id, p_sp, p_prompt_version);
    v_written := v_written + 1;
  END LOOP;
  RETURN CASE WHEN v_written > 0 THEN 'RECORDED' ELSE 'ALREADY_RECORDED' END;
END$$;

-- The understanding of how the given topics relate, as it is NOW (p_as_of_session_id / p_as_of_sp NULL) or as it was
-- known at a past position (D1): the latest record of each pair among p_thread_ids known by then - a record of that same
-- session at or before the position, or a record written before the unit at that position was committed - and only
-- where that latest record relates them. Rows in the stored orientation (thread_id < related_thread_id). Nothing of
-- another person; at most 256 topics per read.
CREATE FUNCTION public.server_read_thread_relations_v1(p_user_id uuid, p_thread_ids uuid[], p_as_of_session_id uuid, p_as_of_sp integer)
RETURNS TABLE (thread_id uuid, related_thread_id uuid, relation text, understood_session_id uuid, understood_sp integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_at timestamptz;
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL OR cardinality(p_thread_ids) > 256
     OR (p_as_of_session_id IS NULL) <> (p_as_of_sp IS NULL) OR p_as_of_sp < 1 THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF p_as_of_session_id IS NOT NULL THEN
    SELECT min(u.created_at) INTO v_at FROM public.conversation_units u
     WHERE u.session_id = p_as_of_session_id AND u.user_id = p_user_id AND u.session_position = p_as_of_sp;
    IF v_at IS NULL THEN RETURN; END IF;
  END IF;
  RETURN QUERY
  SELECT latest.thread_id, latest.related_thread_id, latest.relation, latest.understood_session_id, latest.understood_sp
    FROM (SELECT DISTINCT ON (r.thread_id, r.related_thread_id) r.thread_id, r.related_thread_id, r.relation,
                 r.understood_session_id, r.understood_sp
            FROM public.conversation_thread_semantic_relations r
           WHERE r.user_id = p_user_id AND r.thread_id = ANY (p_thread_ids) AND r.related_thread_id = ANY (p_thread_ids)
             AND (p_as_of_session_id IS NULL
                  OR (r.understood_session_id = p_as_of_session_id AND r.understood_sp <= p_as_of_sp)
                  OR (r.understood_session_id <> p_as_of_session_id AND r.created_at < v_at))
           ORDER BY r.thread_id, r.related_thread_id, r.id DESC) latest
   WHERE latest.relation <> 'NOT_RELATED'
   ORDER BY latest.thread_id, latest.related_thread_id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. NO LOST WRITTEN KNOWLEDGE (C3).
-- ---------------------------------------------------------------------------------------------------------------------
-- The completed written exchanges of the caller's session that are not yet analysed, BEFORE the given USER turn, oldest
-- first: the USER turn and its ASSISTANT reply, in the columns of 0191's analysis turn read. `stranded` (D2) marks an
-- exchange that precedes the session's latest analysed USER turn: it can no longer be analysed in its own place, so the
-- API keeps it whole and uncertain at the current position (no provider request) for later understanding; one after it
-- is analysed in order, as before. An exchange in the call analysis order is the worker's, never this read's. Nothing of
-- another person; an unknown turn answers nothing.
CREATE FUNCTION public.server_read_unanalysed_written_exchanges_v1(p_user_id uuid, p_session_id uuid, p_before_user_turn_id uuid)
RETURNS TABLE (id uuid, session_id uuid, role text, status text, content text, processing_path text, routing_reason text,
               source_turn_id uuid, idempotency_key text, created_at timestamptz, updated_at timestamptz, completed_at timestamptz,
               stranded boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_before public.conversation_turns;
  v_after timestamptz;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_before_user_turn_id IS NULL THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT t.* INTO v_before FROM public.conversation_turns t
   WHERE t.id = p_before_user_turn_id AND t.user_id = p_user_id AND t.session_id = p_session_id AND t.role = 'USER';
  IF v_before.id IS NULL THEN RETURN; END IF;
  SELECT max(t.created_at) INTO v_after FROM public.conversation_turns t
   WHERE t.session_id = p_session_id AND t.user_id = p_user_id AND t.role = 'USER'
     AND EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = t.id);
  RETURN QUERY
  WITH pending AS (
    SELECT u.id AS user_turn, a.id AS assistant_turn, (v_after IS NOT NULL AND u.created_at < v_after) AS stranded
      FROM public.conversation_turns u
      JOIN public.conversation_turns a ON a.source_turn_id = u.id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED'
                                      AND a.user_id = p_user_id AND a.session_id = p_session_id
     WHERE u.session_id = p_session_id AND u.user_id = p_user_id AND u.role = 'USER' AND u.status = 'COMPLETED'
       AND (u.created_at, u.id) < (v_before.created_at, v_before.id)
       AND NOT EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q WHERE q.turn_id = u.id OR q.assistant_turn_id = u.id)
  ), members AS (
    SELECT pending.user_turn AS turn_id, pending.stranded FROM pending
    UNION ALL SELECT pending.assistant_turn, pending.stranded FROM pending
  )
  SELECT t.id, t.session_id, t.role::text, t.status::text, t.content, t.processing_path::text, t.routing_reason,
         t.source_turn_id, t.idempotency_key, t.created_at, t.updated_at, t.completed_at, m.stranded
    FROM public.conversation_turns t
    JOIN members m ON m.turn_id = t.id
   ORDER BY t.created_at, t.id;
END$$;

-- How many analyses of the caller's own turn failed for a reason more attempts would pay for without helping
-- (PROVIDER_TIMEOUT, PROVIDER_REJECTED, INTERNAL, STALE - the API's PROVIDER_FREE_AFTER) and the latest failure class.
-- An unreachable provider is never counted: it is waited for, unpaid. Counts and codes only.
CREATE FUNCTION public.server_read_semantic_failure_history_v1(p_user_id uuid, p_source_turn_id uuid)
RETURNS TABLE (paid_failures integer, latest_class text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (SELECT count(*)::integer FROM voice_private.semantic_analysis_diagnostics d
           WHERE d.user_id = p_user_id AND d.source_turn_id = p_source_turn_id AND d.outcome = 'FAILED'
             AND d.failure_class IN ('PROVIDER_TIMEOUT', 'PROVIDER_REJECTED', 'INTERNAL', 'STALE')),
         (SELECT d.failure_class FROM voice_private.semantic_analysis_diagnostics d
           WHERE d.user_id = p_user_id AND d.source_turn_id = p_source_turn_id AND d.outcome = 'FAILED'
           ORDER BY d.recorded_at DESC, d.id DESC LIMIT 1)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. ONE BRANCH MORE IN THE NAME OF A TOPIC: the person's alias, then QANDEEL's name, then the grounding wording.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_user_current_personal_world_v1()
RETURNS TABLE (as_of timestamptz, threads jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  RETURN QUERY
  SELECT CURRENT_TIMESTAMP AS as_of,
         (SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', t.id,
                   'home', jsonb_build_object('x', h.placement_x::text, 'y', h.placement_y::text),
                   'name',
                     CASE
                       WHEN al.alias IS NOT NULL THEN jsonb_build_object('text', al.alias, 'source', 'USER_ALIAS')
                       WHEN qn.name_text IS NOT NULL THEN jsonb_build_object('text', qn.name_text, 'source', 'QANDEEL_NAME')
                       WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')
                       ELSE jsonb_build_object('text', NULL, 'source', 'NONE')
                     END,
                   'origin', jsonb_build_object('sessionId', t.established_session_id, 'sp', t.established_sp)
                 ) ORDER BY t.id), '[]'::jsonb)
            FROM public.conversation_threads t
            JOIN public.conversation_thread_homes h ON h.thread_id = t.id
            LEFT JOIN LATERAL (
              SELECT a.alias FROM public.conversation_thread_aliases a
               WHERE a.thread_id = t.id AND a.user_id = caller
               ORDER BY a.id DESC LIMIT 1
            ) al ON true
            -- INTEL-RECOVERY-01 (0210): QANDEEL's name for the topic (its establishing judgement), after the person's own alias.
            LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = caller
            LEFT JOIN LATERAL (
              SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) AS wording
                FROM public.conversation_emerging_focuses f
                JOIN public.conversation_reference_resolutions r
                  ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
               WHERE f.id = t.grounding_emerging_focus_id
                 AND r.session_position <= t.established_sp
                 AND btrim(r.anchor_text) <> ''
               ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index
               LIMIT 1
            ) gw ON true
           WHERE t.user_id = caller
         ) AS threads;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_session_historical_projection_v2(p_session_id uuid, p_tc integer)
RETURNS TABLE(
  session_id uuid,
  live_head integer,
  tc integer,
  sealed boolean,
  revision jsonb,
  moments jsonb,
  emerging_focuses jsonb,
  live_focus jsonb,
  threads jsonb,
  thread_reading_appearances jsonb,
  readings jsonb,
  reading_relations jsonb,
  evidence_participations jsonb,
  materials jsonb,
  gaps jsonb,
  questions jsonb,
  question_appearances jsonb,
  confidences jsonb
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  caller uuid := auth.uid();
BEGIN
  -- V1 decides visibility, coverage, sealing and every rung; it refuses exactly as before. Nothing is re-derived.
  RETURN QUERY
  SELECT v.session_id, v.live_head, v.tc, v.sealed, v.revision, v.moments, v.emerging_focuses, v.live_focus,
         (SELECT coalesce(jsonb_agg(
                   e.value || jsonb_build_object(
                     'name',
                       CASE
                         WHEN al.alias IS NOT NULL THEN jsonb_build_object('text', al.alias, 'source', 'USER_ALIAS')
                         WHEN qn.name_text IS NOT NULL THEN jsonb_build_object('text', qn.name_text, 'source', 'QANDEEL_NAME')
                         WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')
                         ELSE jsonb_build_object('text', NULL, 'source', 'NONE')
                       END,
                     'origin', jsonb_build_object('sessionId', t.established_session_id, 'sp', t.established_sp)
                   ) ORDER BY e.ordinality), '[]'::jsonb)
            FROM jsonb_array_elements(v.threads) WITH ORDINALITY AS e(value, ordinality)
            JOIN public.conversation_threads t ON t.id = (e.value ->> 'id')::uuid AND t.user_id = caller
            LEFT JOIN LATERAL (
              SELECT a.alias FROM public.conversation_thread_aliases a
               WHERE a.thread_id = t.id AND a.user_id = caller
               ORDER BY a.id DESC LIMIT 1
            ) al ON true
            -- INTEL-RECOVERY-01 (0210): QANDEEL's name for the topic (its establishing judgement), after the person's own alias.
            LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = caller
            LEFT JOIN LATERAL (
              SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) AS wording
                FROM public.conversation_emerging_focuses f
                JOIN public.conversation_reference_resolutions r
                  ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
               WHERE f.id = t.grounding_emerging_focus_id
                 AND r.session_position <= t.established_sp
                 AND btrim(r.anchor_text) <> ''
               ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index
               LIMIT 1
            ) gw ON true
         ) AS threads,
         v.thread_reading_appearances,
         gated.readings,
         v.reading_relations, v.evidence_participations, v.materials, v.gaps, v.questions, v.question_appearances,
         gated.confidences
    FROM public.get_session_historical_projection_v1(p_session_id, p_tc) v
   CROSS JOIN LATERAL (
     WITH reliance AS MATERIALIZED (
       SELECT DISTINCT e.value ->> 'id' AS reading_id,
              coalesce((SELECT public.hypothesis_evidence_change_core_v1(
                                 h.user_id, h.id, h.supporting_evidence_ids, h.contradicting_evidence_ids, CURRENT_TIMESTAMP)
                          FROM public.hypotheses h
                         WHERE h.id = (e.value ->> 'id')::uuid AND h.user_id = caller), 'REVIEW_PENDING') AS change
         FROM jsonb_array_elements(v.readings) AS e(value)
     )
     SELECT
       (SELECT coalesce(jsonb_agg(
                 CASE WHEN r.change = 'NONE'
                      THEN e.value || jsonb_build_object('evidenceChange', 'NONE')
                      ELSE e.value || jsonb_build_object(
                             'statement', NULL, 'assumptions', '[]'::jsonb, 'disconfirmingConditions', '[]'::jsonb,
                             'evidenceChange', r.change)
                 END ORDER BY e.ordinality), '[]'::jsonb)
          FROM jsonb_array_elements(v.readings) WITH ORDINALITY AS e(value, ordinality)
          JOIN reliance r ON r.reading_id = e.value ->> 'id') AS readings,
       (SELECT coalesce(jsonb_agg(
                 CASE WHEN r.change = 'NONE' THEN c.value
                      ELSE c.value || jsonb_build_object('assumptions', '[]'::jsonb)
                 END ORDER BY c.ordinality), '[]'::jsonb)
          FROM jsonb_array_elements(v.confidences) WITH ORDINALITY AS c(value, ordinality)
          LEFT JOIN reliance r ON r.reading_id = c.value ->> 'targetReadingId') AS confidences
   ) gated;
END;
$$;

CREATE OR REPLACE FUNCTION public.server_read_call_attention_threads_v1(p_user_id uuid, p_call_id uuid, p_limit integer)
RETURNS TABLE (thread_id uuid, name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_session uuid;
BEGIN
  IF p_user_id IS NULL OR p_call_id IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT c.session_id INTO v_session FROM voice_private.calls c WHERE c.id = p_call_id AND c.user_id = p_user_id;
  IF v_session IS NULL THEN RETURN; END IF;
  RETURN QUERY
  WITH bound AS (
    SELECT b.thread_id AS id, b.bound_sp AS sp FROM public.conversation_thread_focus_bindings b
     WHERE b.session_id = v_session AND b.user_id = p_user_id
    UNION ALL
    SELECT r.thread_id, r.session_position FROM public.conversation_thread_semantic_unit_results r
     WHERE r.session_id = v_session AND r.user_id = p_user_id AND r.thread_id IS NOT NULL
    UNION ALL
    SELECT t.id, t.established_sp FROM public.conversation_threads t
     WHERE t.established_session_id = v_session AND t.user_id = p_user_id
  ), latest AS (SELECT bound.id, max(bound.sp) AS sp FROM bound GROUP BY bound.id)
  SELECT t.id, coalesce(al.alias, qn.name_text, gw.wording)
    FROM latest l
    JOIN public.conversation_threads t ON t.id = l.id AND t.user_id = p_user_id
    LEFT JOIN LATERAL (
      SELECT a.alias FROM public.conversation_thread_aliases a
       WHERE a.thread_id = t.id AND a.user_id = p_user_id ORDER BY a.id DESC LIMIT 1) al ON true
    -- INTEL-RECOVERY-01 (0210): QANDEEL's name for the topic, after the person's own alias.
    LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = p_user_id
    LEFT JOIN LATERAL (
      SELECT left(btrim(regexp_replace(rr.anchor_text, '\s+', ' ', 'g')), 80) AS wording
        FROM public.conversation_emerging_focuses f
        JOIN public.conversation_reference_resolutions rr ON rr.resolved_handle_id = f.grounding_handle_id AND rr.session_id = f.session_id
       WHERE f.id = t.grounding_emerging_focus_id AND rr.session_position <= t.established_sp AND btrim(rr.anchor_text) <> ''
       ORDER BY rr.session_position, rr.same_sp_event_sequence, rr.reference_index LIMIT 1) gw ON true
   WHERE coalesce(al.alias, qn.name_text, gw.wording) IS NOT NULL
   ORDER BY l.sp DESC, t.id
   LIMIT p_limit;
END$$;

CREATE OR REPLACE FUNCTION replay_private.resolve_thread_name_at_v1(p_user_id uuid, p_thread_id uuid, p_session_id uuid, p_sp integer)
RETURNS TABLE (name_text text, name_source text, evidence text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_thread public.conversation_threads;
  v_alias record;
  v_wording text;
  v_name text;
BEGIN
  IF p_user_id IS NULL OR p_thread_id IS NULL OR p_session_id IS NULL OR p_sp IS NULL OR p_sp < 1 THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT t.* INTO v_thread FROM public.conversation_threads t WHERE t.id = p_thread_id AND t.user_id = p_user_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::text, 'NONE'::text, 'NONE'::text;
    RETURN;
  END IF;
  -- 1. The newest alias KNOWN at p, on positive evidence only.
  SELECT a.alias,
         CASE WHEN EXISTS (SELECT 1 FROM public.conversation_session_alias_baselines b
                            WHERE b.session_id = p_session_id AND b.user_id = p_user_id AND b.alias_high_water >= a.id)
              THEN 'BASELINE' ELSE 'BOUND' END AS evidence
    INTO v_alias
    FROM public.conversation_thread_aliases a
   WHERE a.thread_id = p_thread_id AND a.user_id = p_user_id
     AND (EXISTS (SELECT 1 FROM public.conversation_session_alias_baselines b
                   WHERE b.session_id = p_session_id AND b.user_id = p_user_id AND b.alias_high_water >= a.id)
          OR EXISTS (SELECT 1 FROM public.conversation_thread_alias_session_bounds d
                      WHERE d.alias_id = a.id AND d.session_id = p_session_id AND d.user_id = p_user_id
                        AND (d.known_after_sp IS NULL OR p_sp > d.known_after_sp)))
   ORDER BY a.id DESC
   LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT v_alias.alias, 'USER_ALIAS'::text, v_alias.evidence::text;
    RETURN;
  END IF;
  -- INTEL-RECOVERY-01 (0210): 1b. QANDEEL's name (its establishing judgement), once the Thread is established at p.
  IF v_thread.established_session_id IS DISTINCT FROM p_session_id OR v_thread.established_sp <= p_sp THEN
    SELECT n.name_text INTO v_name FROM public.conversation_thread_semantic_names n
     WHERE n.thread_id = p_thread_id AND n.user_id = p_user_id;
    IF v_name IS NOT NULL THEN
      RETURN QUERY SELECT v_name, 'QANDEEL_NAME'::text, 'ESTABLISHMENT_JUDGEMENT'::text;
      RETURN;
    END IF;
  END IF;
  -- 2. The grounding wording (0198's own derivation, unchanged), once the Thread is established at p.
  IF v_thread.established_session_id IS DISTINCT FROM p_session_id OR v_thread.established_sp <= p_sp THEN
    SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) INTO v_wording
      FROM public.conversation_emerging_focuses f
      JOIN public.conversation_reference_resolutions r
        ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
     WHERE f.id = v_thread.grounding_emerging_focus_id
       AND r.session_position <= v_thread.established_sp
       AND btrim(r.anchor_text) <> ''
     ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index
     LIMIT 1;
    IF v_wording IS NOT NULL THEN
      RETURN QUERY SELECT v_wording, 'GROUNDING_WORDING'::text, 'GROUNDING_RESOLUTION'::text;
      RETURN;
    END IF;
  END IF;
  -- 3. No known name.
  RETURN QUERY SELECT NULL::text, 'NONE'::text, 'NONE'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. OWNERSHIP AND GRANTS (the 0191 / 0192 posture: postgres-owned, no client role, service_role for the server commands).
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['voice_private.semantic_analysis_diagnostics', 'public.conversation_thread_semantic_names',
      'public.conversation_thread_semantic_relations'] LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON TABLE %s FROM %I', fn, r);
      END IF;
    END LOOP;
  END LOOP;
  EXECUTE 'ALTER FUNCTION public.reject_conversation_thread_semantic_mutation() OWNER TO postgres';
  EXECUTE 'REVOKE ALL ON FUNCTION public.reject_conversation_thread_semantic_mutation() FROM PUBLIC';
  FOREACH fn IN ARRAY ARRAY[
    'public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)',
    'public.server_record_semantic_analysis_diagnostics_v1(uuid,uuid,uuid,text,text,text,text[],integer)',
    'public.server_read_semantic_failure_class_v1(uuid,uuid)',
    'public.server_read_turn_is_memory_command_v1(uuid,uuid)',
    'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)',
    'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)',
    'public.server_read_unanalysed_written_exchanges_v1(uuid,uuid,uuid)',
    'public.server_read_semantic_failure_history_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF position('INTEL-RECOVERY-01 (0210' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.persist_conversation_unit_focus_semantics_v1(public.conversation_units,uuid,jsonb,bigint)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0210: the focus writer must be the forward-replaced statement';
  END IF;
  IF position('Identity-free continuation is legitimate only for the current focus' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.persist_conversation_unit_focus_semantics_v1(public.conversation_units,uuid,jsonb,bigint)'::regprocedure)) > 0 THEN
    RAISE EXCEPTION '0210: the withdrawn continuity rule must be gone';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND (has_function_privilege('authenticated', 'public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_record_semantic_analysis_diagnostics_v1(uuid,uuid,uuid,text,text,text,text[],integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_read_semantic_failure_class_v1(uuid,uuid)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_read_turn_is_memory_command_v1(uuid,uuid)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_read_unanalysed_written_exchanges_v1(uuid,uuid,uuid)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_read_semantic_failure_history_v1(uuid,uuid)', 'EXECUTE')
       OR has_table_privilege('authenticated', 'public.conversation_thread_semantic_names', 'SELECT')
       OR has_table_privilege('authenticated', 'public.conversation_thread_semantic_relations', 'SELECT')
       OR has_table_privilege('authenticated', 'voice_private.semantic_analysis_diagnostics', 'SELECT')) THEN
    RAISE EXCEPTION '0210: no client role reaches the server commands or the diagnostics';
  END IF;
  IF position('QANDEEL_NAME' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)'::regprocedure)) = 0
     OR position('QANDEEL_NAME' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.get_user_current_personal_world_v1()'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0210: the name readers must be the forward-replaced statements';
  END IF;
END$$;

COMMIT;
