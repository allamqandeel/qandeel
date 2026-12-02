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
-- 4. OWNERSHIP AND GRANTS (the 0191 / 0192 posture: postgres-owned, no client role, service_role for the server commands).
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  EXECUTE 'ALTER TABLE voice_private.semantic_analysis_diagnostics OWNER TO postgres';
  EXECUTE 'REVOKE ALL ON TABLE voice_private.semantic_analysis_diagnostics FROM PUBLIC';
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE voice_private.semantic_analysis_diagnostics FROM %I', r);
    END IF;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY[
    'public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)',
    'public.server_record_semantic_analysis_diagnostics_v1(uuid,uuid,uuid,text,text,text,text[],integer)',
    'public.server_read_semantic_failure_class_v1(uuid,uuid)',
    'public.server_read_turn_is_memory_command_v1(uuid,uuid)'] LOOP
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
-- 5. DEPLOY GUARD.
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
       OR has_table_privilege('authenticated', 'voice_private.semantic_analysis_diagnostics', 'SELECT')) THEN
    RAISE EXCEPTION '0210: no client role reaches the server commands or the diagnostics';
  END IF;
END$$;

COMMIT;
