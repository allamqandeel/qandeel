-- =====================================================================================================================
-- 0222 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13): EXACT-INPUT REVALIDATION OF THE ANALYSIS COMMITS (AEA-DESIGN-v1
-- Addendum D, D-1; a controlled amendment of S8B-05/06 §1.6 / L3 within the Product Owner's approved direction "never hold
-- an exclusive session lease throughout a provider request; revalidate before applying", 2026-12-05).
--
-- THE FALSE CONFLICT (the evidence):
--   * A modelled 30-minute live call still diverged after 0220 (25 of 151 turns never completed, p50 lag 912 s): every
--     clock-advancing post-response write had to wait behind the call-analysis worker's whole-item session lease, because
--     a post-response write could make the worker's next half commit STALE (PT409) by advancing the Session Semantic
--     Clock's same_sp_event_sequence.
--   * The worker's analysis reads ONLY: turns; prior units; focus candidates, prior meanings and attention history; Thread
--     focus bindings and lifecycle history; the current Live Focus - all versioned by current_sp (the context refuses any
--     row beyond its base SP, 0070:2210-2218, 0071:1650-1656); Thread identity dossiers and known Threads - versioned by
--     the world Thread identity version (0070:2097-2145); and topic relations (conversation_thread_semantic_relations),
--     written ONLY by server_record_thread_semantic_knowledge_v1 on the live-focus establishment path, never by
--     post-response. Its provider inputs never include Memories, Readings, Hypotheses, confidence, information gaps or
--     retrieval keys (thread-continuity-provider.types.ts:14-18, thread-establishment-provider.types.ts:12-15,
--     live-focus.types.ts:16-21).
--   * The seven post-response write RPCs (housekeeping, memory, personal capture v4, update batch, gap sync, hypothesis
--     persistence, confidence batch) reserve a Same-SP slot at the open head (historical_capture_begin_v1 ->
--     reserve_session_same_sp_event_v1, 0072:831-850), which advances ONLY same_sp_event_sequence. They never move
--     current_sp and never move the world Thread identity version, and none of them reaches a writer of an analysis-
--     context table (the census of section 4 below, derived from the catalogue).
--   * same_sp_event_sequence orders events inside the open SP and is never a Moment (0065:73-75); a unit commit allocates
--     its SPs at commit time from the locked clock (0191:830-857). The sequence check was inherited from the pre-0072
--     focus-token design (docs/conversation-focus-runtime-integration-readiness-v1.md:90).
--   So a STALE refusal caused only by post-response events was a FALSE conflict: a paid re-evaluation of an unchanged
--   context, a second one a counted provider failure (R16), three a PROVIDER_FREE unit - lost live knowledge.
--
-- THE RULE: AN ANALYSIS COMMIT REVALIDATES EXACTLY ITS INPUTS.
--   public.commit_conversation_units_call_half_v2 and public.commit_finalized_exchange_with_full_semantic_chain_v2 are
--   0191's v1 statements with exactly these edits (verify-migration-0222 proves the text): the parameter
--   p_expected_same_sp_event_sequence is gone, its validation is gone, and the first stale authority compares current_sp
--   only. The second authority (the world Thread identity version) is unchanged. Every other refusal is byte for byte
--   v1's: identity, CALL_HALF_NOT_QUEUED, SEMANTIC_ITEM_ABANDONED, CALL_HALF_RELATION, PARTIAL (FULL_SEMANTIC_BATCH_
--   INTEGRITY), head-of-order (CALL_HALF_OUT_OF_ORDER), CALL_HALF_PREDECESSOR_ABANDONED, CALL_TURN_HALF_ESTABLISHMENT_ONLY,
--   INVALID_FINALIZED_EXCHANGE_RELATION, REPLAY (a COMPLETE batch is returned from storage, no token check), the same
--   lock order (the Session clock row FIRST, AF66-01) and the same returned row. A post-response capture and an analysis
--   commit still serialize on the Session clock row lock - the short "right to modify" - exactly as before.
--
-- THE CONSTRAINT FOR EVERY FUTURE CHANGE (recorded in the amendment): any knowledge that ever enters a segmentation,
-- focus, Thread or continuity prompt MUST carry its own version, checked by these commits at commit time. The deploy
-- guard below pins which functions may write the analysis-context tables (section 4), so a future writer cannot widen
-- the inputs silently: it fails this guard (and verify-migration-0222) until its version is added here.
--
-- v1 RETIRED (supersession discipline): the API calls v2 only. Both v1 functions are REVOKED from every role (PUBLIC,
-- anon, authenticated, service_role) - no channel can call them - but they are KEPT, not dropped: pinned verifiers still
-- prove their provenance on the live catalogue (verify-migration-0150's stale-state census of the 0071 coordinator and
-- its 0191 re-statement, verify-migration-0191's substitution "full-coordinator-o3a", verify-migration-0183 / 0190's
-- "the coordinator is untouched"), and the historical verifiers' fixtures (0071, 0072, 0139-0141, 0183, 0191, 0201) seed
-- worlds through them as the owner or, once 0222 is applied, through v2.
--
-- Not changed: the worker's claim-time session lease (D-3: one worker per session, serial by contract - it is now only the
-- session's analysis-order right to compute; no knowledge writer waits on it), R16 (D-5: a second stale is a provider
-- failure, three PROVIDER_FREE - now counting only genuine staleness), the batch writer, 0191's queue, every policy
-- constant. Forward-only; migrations 0001-0221 are byte-unchanged by this one.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRE-GUARD: the two v1 bodies in place are 0191's (exactly the statements v2 is derived from); no v2 exists.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p
       WHERE p.oid = 'public.commit_conversation_units_call_half_v1(uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint,bigint)'::regprocedure)
       IS DISTINCT FROM '9b73789fef67ca8ca5c9dcff9c984fc6'
     OR (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p
       WHERE p.oid = 'public.commit_finalized_exchange_with_full_semantic_chain_v1(uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint,bigint)'::regprocedure)
       IS DISTINCT FROM '580c3c4e1b9eb4c6ffbf1079099aa976' THEN
    RAISE EXCEPTION '0222: the half and the full coordinator in place must be 0191''s v1 statements';
  END IF;
  IF to_regproc('public.commit_conversation_units_call_half_v2') IS NOT NULL
     OR to_regproc('public.commit_finalized_exchange_with_full_semantic_chain_v2') IS NOT NULL THEN
    RAISE EXCEPTION '0222: no v2 coordinator may exist before this migration';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE FULL EXCHANGE COORDINATOR v2: 0191's v1 statement, revalidating exactly its inputs.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.commit_finalized_exchange_with_full_semantic_chain_v2(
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
) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  clock_row public.session_semantic_clocks;
  identity_row public.conversation_world_thread_identity_clocks;
  user_turn_row public.conversation_turns;
  assistant_turn_row public.conversation_turns;
  user_state text;
  assistant_state text;
  both_exist boolean;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL
     OR p_user_source_turn_id IS NULL OR p_assistant_source_turn_id IS NULL
     OR p_user_batch_id IS NULL OR p_assistant_batch_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023';
  END IF;
  IF p_user_source_turn_id = p_assistant_source_turn_id OR p_user_batch_id = p_assistant_batch_id THEN
    RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023',
      DETAIL='A finalized exchange carries two distinct source turns and two distinct commitment batches.';
  END IF;
  IF p_expected_current_sp IS NOT NULL AND p_expected_current_sp < 1 THEN
    RAISE EXCEPTION 'INVALID_FOCUS_CONTEXT_TOKEN' USING ERRCODE='22023',
      DETAIL='The expected semantic-clock token is current_sp (>= 1, or NULL before the first SP).';
  END IF;
  IF p_expected_world_thread_identity_version IS NULL OR p_expected_world_thread_identity_version < 0 THEN
    RAISE EXCEPTION 'INVALID_THREAD_IDENTITY_CONTEXT_TOKEN' USING ERRCODE='22023',
      DETAIL='The expected user/world Thread identity version is a non-negative technical version.';
  END IF;

  -- AF66-01: exactly ONE Session clock, acquired FIRST and held for the whole
  -- exchange transaction, before every source row, semantic row, identity
  -- version, world row and LF row.
  SELECT * INTO clock_row FROM public.session_semantic_clocks c
    WHERE c.session_id = p_session_id AND c.user_id = p_user_id
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;

  SELECT * INTO user_turn_row FROM public.conversation_turns t
    WHERE t.id = p_user_source_turn_id AND t.session_id = p_session_id AND t.user_id = p_user_id
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  SELECT * INTO assistant_turn_row FROM public.conversation_turns t
    WHERE t.id = p_assistant_source_turn_id AND t.session_id = p_session_id AND t.user_id = p_user_id
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;

  IF user_turn_row.role <> 'USER'
     OR user_turn_row.status <> 'COMPLETED'
     OR user_turn_row.source_turn_id IS NOT NULL
     OR assistant_turn_row.role <> 'ASSISTANT'
     OR assistant_turn_row.status <> 'COMPLETED'
     OR assistant_turn_row.source_turn_id IS DISTINCT FROM user_turn_row.id THEN
    RAISE EXCEPTION 'INVALID_FINALIZED_EXCHANGE_RELATION' USING ERRCODE='22023',
      DETAIL='A finalized exchange is one COMPLETED USER source turn and the COMPLETED ASSISTANT turn finalized as its response, in that order.';
  END IF;
  -- S8B-05 CP3 (0191, CA-05-01 O3a / B3): a numbered call turn is established by the half coordinator only, and an exchange whose
  -- analysis was abandoned for integrity is never established later.
  IF EXISTS (SELECT 1 FROM public.conversation_call_turns ct WHERE ct.turn_id IN (p_user_source_turn_id, p_assistant_source_turn_id)) THEN
    RAISE EXCEPTION 'CALL_TURN_HALF_ESTABLISHMENT_ONLY' USING ERRCODE='55000';
  END IF;
  IF EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q WHERE q.turn_id = p_user_source_turn_id AND q.queue_state = 'ABANDONED_INTEGRITY') THEN
    RAISE EXCEPTION 'SEMANTIC_ITEM_ABANDONED' USING ERRCODE='55000';
  END IF;

  -- BOTH halves through the ONE full-chain completeness authority, BEFORE the
  -- token logic and BEFORE either writer: ABSENT + ABSENT or COMPLETE + COMPLETE.
  user_state := public.conversation_full_semantic_batch_state_v1(p_session_id, p_user_id, p_user_source_turn_id, p_user_batch_id);
  assistant_state := public.conversation_full_semantic_batch_state_v1(p_session_id, p_user_id, p_assistant_source_turn_id, p_assistant_batch_id);
  IF NOT ((user_state = 'ABSENT' AND assistant_state = 'ABSENT')
          OR (user_state = 'COMPLETE' AND assistant_state = 'COMPLETE')) THEN
    RAISE EXCEPTION 'FULL_SEMANTIC_BATCH_INTEGRITY' USING ERRCODE='55000',
      DETAIL='A finalized exchange is committed as a whole or not at all: one half canonical while the other is absent or structurally partial is never completed, replayed or repaired.';
  END IF;

  -- Stale-context protection, first authority: the Session Semantic Clock's committed position - exactly the analysis
  -- input it versions (CTKL-01 0222). The Same-SP event sequence orders events inside the open SP and is no input.
  both_exist := user_state = 'COMPLETE';
  IF NOT both_exist
     AND clock_row.current_sp IS DISTINCT FROM p_expected_current_sp THEN
    RAISE EXCEPTION 'STALE_CONVERSATIONAL_FOCUS_CONTEXT' USING ERRCODE='PT409',
      DETAIL='The Session Semantic Clock moved after the prior context was read; nothing was written. Re-read the context and evaluate again.';
  END IF;

  -- Stale-context protection, second authority: the user/world Thread
  -- Identity Clock, locked AFTER the Session clock and compared BEFORE any
  -- canonical mutation. LF adds no third authority: the current LF is read
  -- under the same Session clock token, and the token moves with every SP.
  IF NOT both_exist THEN
    INSERT INTO public.conversation_world_thread_identity_clocks (user_id)
    VALUES (p_user_id)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT * INTO identity_row FROM public.conversation_world_thread_identity_clocks w
      WHERE w.user_id = p_user_id
      FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'WORLD_THREAD_IDENTITY_CLOCK_MISSING' USING ERRCODE='55000';
    END IF;
    IF identity_row.current_version IS DISTINCT FROM p_expected_world_thread_identity_version THEN
      RAISE EXCEPTION 'STALE_THREAD_IDENTITY_CONTEXT' USING ERRCODE='PT409',
        DETAIL='The user/world Thread identity dossiers changed after they were screened; nothing was written. Re-read the context and the dossiers and resolve again.';
    END IF;
  END IF;

  -- USER block first, ASSISTANT block second: canonical conversational order.
  SELECT COALESCE(jsonb_agg(to_jsonb(u) ORDER BY u.ordinal_within_turn), '[]'::jsonb)
    INTO user_units
    FROM public.commit_conversation_units_with_full_semantic_chain_v1(
      p_session_id, p_user_id, p_user_source_turn_id, p_user_batch_id, p_user_units,
      p_evaluator_version, p_policy_version, p_segmentation_provider,
      p_segmentation_model, p_segmentation_prompt_version,
      p_user_focus_units, p_focus_evaluator_version, p_focus_policy_version,
      p_focus_provider, p_focus_model, p_focus_prompt_version, p_focus_schema_version,
      p_user_thread_units, p_thread_evaluator_version, p_thread_policy_version,
      p_thread_provider, p_thread_model, p_thread_prompt_version, p_thread_schema_version,
      p_user_lifecycle_units, p_continuity_evaluator_version, p_continuity_policy_version,
      p_continuity_provider, p_continuity_model, p_continuity_prompt_version, p_continuity_schema_version,
      p_lifecycle_reducer_version, p_user_live_focus_units, p_lf_reducer_version) u;

  SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.ordinal_within_turn), '[]'::jsonb)
    INTO assistant_units
    FROM public.commit_conversation_units_with_full_semantic_chain_v1(
      p_session_id, p_user_id, p_assistant_source_turn_id, p_assistant_batch_id, p_assistant_units,
      p_evaluator_version, p_policy_version, p_segmentation_provider,
      p_segmentation_model, p_segmentation_prompt_version,
      p_assistant_focus_units, p_focus_evaluator_version, p_focus_policy_version,
      p_focus_provider, p_focus_model, p_focus_prompt_version, p_focus_schema_version,
      p_assistant_thread_units, p_thread_evaluator_version, p_thread_policy_version,
      p_thread_provider, p_thread_model, p_thread_prompt_version, p_thread_schema_version,
      p_assistant_lifecycle_units, p_continuity_evaluator_version, p_continuity_policy_version,
      p_continuity_provider, p_continuity_model, p_continuity_prompt_version, p_continuity_schema_version,
      p_lifecycle_reducer_version, p_assistant_live_focus_units, p_lf_reducer_version) a;

  SELECT c.current_sp, c.same_sp_event_sequence INTO live_head, same_sp_event_sequence
    FROM public.session_semantic_clocks c WHERE c.session_id = p_session_id;
  SELECT COALESCE((SELECT w.current_version FROM public.conversation_world_thread_identity_clocks w WHERE w.user_id = p_user_id), 0)
    INTO world_thread_identity_version;
  SELECT f.live_focus_kind, f.live_focus_ref, f.live_focus_sp INTO live_focus_kind, live_focus_ref, live_focus_sp
    FROM public.conversation_session_live_focus_before_v1(p_session_id, NULL) f;
  SELECT to_jsonb(e) INTO user_event FROM public.conversation_unit_commit_events e
    WHERE e.commit_batch_id = p_user_batch_id;
  SELECT to_jsonb(e) INTO assistant_event FROM public.conversation_unit_commit_events e
    WHERE e.commit_batch_id = p_assistant_batch_id;
  -- The LF transitions created or replayed for this exchange, in SP order:
  -- reference identity only, never the same-SP sequence, never a label.
  SELECT COALESCE(jsonb_agg(jsonb_build_object('session_position', t.session_position, 'to_kind', t.to_kind, 'to_ref', t.to_ref)
                            ORDER BY t.session_position), '[]'::jsonb)
    INTO live_focus_transitions
    FROM public.conversation_live_focus_transitions t
   WHERE t.commit_batch_id IN (p_user_batch_id, p_assistant_batch_id);
  RETURN NEXT;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE HALF COORDINATOR v2: 0191's v1 statement, revalidating exactly its inputs.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.commit_conversation_units_call_half_v2(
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
) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  clock_row public.session_semantic_clocks;
  identity_row public.conversation_world_thread_identity_clocks;
  item_row voice_private.call_analysis_queue;
  head_row voice_private.call_analysis_queue;
  turn_row public.conversation_turns;
  call_turn_row public.conversation_call_turns;
  user_call_turn_id uuid;
  voice_modality text;
  batch_state text;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL OR p_call_id IS NULL OR p_call_turn_index IS NULL OR p_call_turn_index < 1
     OR p_half IS NULL OR p_half NOT IN ('USER', 'ASSISTANT') OR p_source_turn_id IS NULL OR p_batch_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023';
  END IF;
  IF p_expected_current_sp IS NOT NULL AND p_expected_current_sp < 1 THEN
    RAISE EXCEPTION 'INVALID_FOCUS_CONTEXT_TOKEN' USING ERRCODE='22023',
      DETAIL='The expected semantic-clock token is current_sp (>= 1, or NULL before the first SP).';
  END IF;
  IF p_expected_world_thread_identity_version IS NULL OR p_expected_world_thread_identity_version < 0 THEN
    RAISE EXCEPTION 'INVALID_THREAD_IDENTITY_CONTEXT_TOKEN' USING ERRCODE='22023',
      DETAIL='The expected user/world Thread identity version is a non-negative technical version.';
  END IF;

  -- AF66-01: the Session clock first, held for the whole transaction.
  SELECT * INTO clock_row FROM public.session_semantic_clocks c
    WHERE c.session_id = p_session_id AND c.user_id = p_user_id
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;

  SELECT * INTO item_row FROM voice_private.call_analysis_queue q
   WHERE q.call_id = p_call_id AND q.call_turn_index = p_call_turn_index AND q.half = p_half
     AND q.session_id = p_session_id AND q.user_id = p_user_id
   FOR UPDATE;
  IF NOT FOUND OR item_row.turn_id <> p_source_turn_id THEN
    RAISE EXCEPTION 'CALL_HALF_NOT_QUEUED' USING ERRCODE='22023';
  END IF;
  IF item_row.queue_state = 'ABANDONED_INTEGRITY' THEN
    RAISE EXCEPTION 'SEMANTIC_ITEM_ABANDONED' USING ERRCODE='55000',
      DETAIL='An analysis item abandoned for a confirmed integrity failure is never established later (B3).';
  END IF;

  SELECT * INTO turn_row FROM public.conversation_turns t
    WHERE t.id = p_source_turn_id AND t.session_id = p_session_id AND t.user_id = p_user_id
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  SELECT * INTO call_turn_row FROM public.conversation_call_turns ct WHERE ct.turn_id = p_source_turn_id;
  SELECT vs.source_modality INTO voice_modality FROM public.conversation_turn_voice_sources vs
   WHERE vs.turn_id = turn_row.id FOR KEY SHARE;
  -- R3 as A1 widened it: a numbered call turn, spoken (a LIVE_CALL_SPEECH source) or typed during the call (none).
  IF call_turn_row.turn_id IS NULL OR call_turn_row.call_id <> p_call_id OR call_turn_row.call_turn_index <> p_call_turn_index
     OR call_turn_row.turn_role <> p_half
     OR (call_turn_row.turn_channel = 'SPEECH' AND voice_modality IS DISTINCT FROM 'LIVE_CALL_SPEECH')
     OR (call_turn_row.turn_channel = 'TEXT' AND voice_modality IS NOT NULL) THEN
    RAISE EXCEPTION 'CALL_HALF_RELATION' USING ERRCODE='22023';
  END IF;
  IF p_half = 'USER' THEN
    IF turn_row.role <> 'USER' OR turn_row.status NOT IN ('GENERATING', 'COMPLETED') OR turn_row.source_turn_id IS NOT NULL THEN
      RAISE EXCEPTION 'CALL_HALF_RELATION' USING ERRCODE='22023';
    END IF;
  ELSE
    SELECT ct.turn_id INTO user_call_turn_id FROM public.conversation_call_turns ct
     WHERE ct.call_id = p_call_id AND ct.call_turn_index = p_call_turn_index AND ct.turn_role = 'USER';
    IF turn_row.role <> 'ASSISTANT' OR turn_row.status <> 'COMPLETED' OR user_call_turn_id IS NULL
       OR turn_row.source_turn_id IS DISTINCT FROM user_call_turn_id THEN
      RAISE EXCEPTION 'CALL_HALF_RELATION' USING ERRCODE='22023';
    END IF;
  END IF;

  batch_state := public.conversation_full_semantic_batch_state_v1(p_session_id, p_user_id, p_source_turn_id, p_batch_id);
  IF batch_state = 'PARTIAL' THEN
    RAISE EXCEPTION 'FULL_SEMANTIC_BATCH_INTEGRITY' USING ERRCODE='55000',
      DETAIL='A structurally partial half is never completed, replayed or repaired.';
  END IF;

  IF batch_state = 'ABSENT' THEN
    -- O1 / O2 / B1: only the head of the session's analysis order is established.
    head_row := voice_private.call_analysis_head_v1(p_session_id);
    IF head_row.call_id IS DISTINCT FROM p_call_id OR head_row.call_turn_index IS DISTINCT FROM p_call_turn_index
       OR head_row.half IS DISTINCT FROM p_half THEN
      RAISE EXCEPTION 'CALL_HALF_OUT_OF_ORDER' USING ERRCODE='55000',
        DETAIL='A half is established only after every earlier item of its session is settled; nothing was written.';
    END IF;
    IF p_half = 'ASSISTANT' AND NOT EXISTS (
         SELECT 1 FROM voice_private.call_analysis_queue u
          WHERE u.call_id = p_call_id AND u.call_turn_index = p_call_turn_index AND u.half = 'USER' AND u.queue_state = 'COMPLETE') THEN
      RAISE EXCEPTION 'CALL_HALF_PREDECESSOR_ABANDONED' USING ERRCODE='55000',
        DETAIL='A reply''s half follows its USER half; a USER half abandoned for integrity takes its exchange with it (B3).';
    END IF;

    -- Stale-context protection, first authority: the Session Semantic Clock's committed position - exactly the analysis
    -- input it versions (CTKL-01 0222). The Same-SP event sequence orders events inside the open SP and is no input.
    IF clock_row.current_sp IS DISTINCT FROM p_expected_current_sp THEN
      RAISE EXCEPTION 'STALE_CONVERSATIONAL_FOCUS_CONTEXT' USING ERRCODE='PT409',
        DETAIL='The Session Semantic Clock moved after the prior context was read; nothing was written. Re-read the context and evaluate again.';
    END IF;
    -- Second authority: the user/world Thread Identity Clock, locked after the Session clock.
    INSERT INTO public.conversation_world_thread_identity_clocks (user_id)
    VALUES (p_user_id)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT * INTO identity_row FROM public.conversation_world_thread_identity_clocks w
      WHERE w.user_id = p_user_id
      FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'WORLD_THREAD_IDENTITY_CLOCK_MISSING' USING ERRCODE='55000';
    END IF;
    IF identity_row.current_version IS DISTINCT FROM p_expected_world_thread_identity_version THEN
      RAISE EXCEPTION 'STALE_THREAD_IDENTITY_CONTEXT' USING ERRCODE='PT409',
        DETAIL='The user/world Thread identity dossiers changed after they were screened; nothing was written. Re-read the context and the dossiers and resolve again.';
    END IF;

    SELECT COALESCE(jsonb_agg(to_jsonb(u) ORDER BY u.ordinal_within_turn), '[]'::jsonb)
      INTO units
      FROM public.commit_conversation_units_with_full_semantic_chain_v1(
        p_session_id, p_user_id, p_source_turn_id, p_batch_id, p_units,
        p_evaluator_version, p_policy_version, p_segmentation_provider,
        p_segmentation_model, p_segmentation_prompt_version,
        p_focus_units, p_focus_evaluator_version, p_focus_policy_version,
        p_focus_provider, p_focus_model, p_focus_prompt_version, p_focus_schema_version,
        p_thread_units, p_thread_evaluator_version, p_thread_policy_version,
        p_thread_provider, p_thread_model, p_thread_prompt_version, p_thread_schema_version,
        p_lifecycle_units, p_continuity_evaluator_version, p_continuity_policy_version,
        p_continuity_provider, p_continuity_model, p_continuity_prompt_version, p_continuity_schema_version,
        p_lifecycle_reducer_version, p_live_focus_units, p_lf_reducer_version) u;
    outcome := 'COMMITTED';
  ELSE
    SELECT COALESCE(jsonb_agg(to_jsonb(u) ORDER BY u.ordinal_within_turn), '[]'::jsonb)
      INTO units
      FROM public.conversation_units u WHERE u.commit_batch_id = p_batch_id;
    outcome := 'REPLAYED';
  END IF;

  UPDATE voice_private.call_analysis_queue q
     SET queue_state = 'COMPLETE', claim_token = NULL, lease_until = NULL, next_attempt_at = NULL,
         settled_at = clock_timestamp()
   WHERE q.call_id = p_call_id AND q.call_turn_index = p_call_turn_index AND q.half = p_half AND q.queue_state <> 'COMPLETE';

  SELECT c.current_sp, c.same_sp_event_sequence INTO live_head, same_sp_event_sequence
    FROM public.session_semantic_clocks c WHERE c.session_id = p_session_id;
  SELECT COALESCE((SELECT w.current_version FROM public.conversation_world_thread_identity_clocks w WHERE w.user_id = p_user_id), 0)
    INTO world_thread_identity_version;
  SELECT f.live_focus_kind, f.live_focus_ref, f.live_focus_sp INTO live_focus_kind, live_focus_ref, live_focus_sp
    FROM public.conversation_session_live_focus_before_v1(p_session_id, NULL) f;
  SELECT to_jsonb(e) INTO unit_event FROM public.conversation_unit_commit_events e WHERE e.commit_batch_id = p_batch_id;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('session_position', t.session_position, 'to_kind', t.to_kind, 'to_ref', t.to_ref)
                            ORDER BY t.session_position), '[]'::jsonb)
    INTO live_focus_transitions
    FROM public.conversation_live_focus_transitions t
   WHERE t.commit_batch_id = p_batch_id;
  RETURN NEXT;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. OWNERSHIP AND LEAST PRIVILEGE: v2 exactly v1's posture (owner postgres, the server channel only); v1 no role's.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION public.commit_finalized_exchange_with_full_semantic_chain_v2(uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) OWNER TO postgres;
ALTER FUNCTION public.commit_conversation_units_call_half_v2(uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.commit_finalized_exchange_with_full_semantic_chain_v2(uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.commit_conversation_units_call_half_v2(uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.commit_finalized_exchange_with_full_semantic_chain_v2(uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.commit_conversation_units_call_half_v2(uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) TO service_role;
-- v1 RETIRED: kept for the pinned provenance verifiers (header), callable by no role.
REVOKE ALL ON FUNCTION public.commit_finalized_exchange_with_full_semantic_chain_v1(uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint,bigint) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.commit_conversation_units_call_half_v1(uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint,bigint) FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
-- THE ANALYSIS-CONTEXT WRITER CENSUS. The analysis-context tables are every table the worker's context reads that its
-- two versions protect (the units; the focus layer; the Thread establishment layer; the Thread lifecycle layer; the Live
-- Focus transitions; the commitment batches) plus the unversioned topic relations. The census is DERIVED from the
-- catalogue at migration time - every function of any non-system schema whose source INSERTs into, UPDATEs or DELETEs
-- from one of them - and must EQUAL the declared list: the per-Moment batch writers (the FINAL writer and the four
-- earlier writers 0071 retired for every role), the four layer persisters only they call, the Thread knowledge writer
-- (the live-focus path's topic relations; the worker's own CALL_ANALYSIS lease orders it, D-3) and the account erasure
-- (which deletes a whole person). Then every function that reaches a writing function (transitively, through the calls
-- in its source) must EQUAL the declared coordinator list: the two v2 coordinators, the two retired v1 coordinators and
-- the four earlier exchange coordinators 0071 retired. Neither list contains any post-response function, and a new
-- writer or caller fails here until its own version is added to the commits (header).
DO $$
DECLARE
  context_tables constant text[] := ARRAY[
    'conversation_units',
    'conversation_unit_focus_semantics', 'conversation_emerging_focuses', 'conversation_emerging_focus_attention_events',
    'conversation_reference_handles', 'conversation_reference_resolution_candidates', 'conversation_reference_resolutions',
    'conversation_claim_attributions',
    'conversation_threads', 'conversation_thread_establishment_evidence', 'conversation_thread_establishment_events',
    'conversation_thread_homes', 'conversation_thread_origin_members',
    'conversation_thread_focus_bindings', 'conversation_thread_lifecycle_events', 'conversation_thread_identity_evidence',
    'conversation_thread_semantic_unit_results',
    'conversation_live_focus_transitions',
    'conversation_unit_commit_batches', 'conversation_focus_commit_batches', 'conversation_thread_commit_batches',
    'conversation_thread_semantic_commit_batches', 'conversation_live_focus_commit_batches',
    'conversation_thread_semantic_relations'];
  declared_writers constant text[] := ARRAY[
    'personal_data_private.erase_personal_account_v1',
    'public.commit_conversation_units_v1',
    'public.commit_conversation_units_with_focus_and_thread_v1',
    'public.commit_conversation_units_with_focus_thread_lifecycle_v1',
    'public.commit_conversation_units_with_focus_v1',
    'public.commit_conversation_units_with_full_semantic_chain_v1',
    'public.persist_conversation_live_focus_transition_v1',
    'public.persist_conversation_thread_establishment_v1',
    'public.persist_conversation_thread_lifecycle_layer_v1',
    'public.persist_conversation_unit_focus_semantics_v1',
    'public.server_record_thread_semantic_knowledge_v1'];
  declared_callers constant text[] := ARRAY[
    'commit_conversation_units_call_half_v1',
    'commit_conversation_units_call_half_v2',
    'commit_finalized_exchange_conversation_units_v1',
    'commit_finalized_exchange_with_focus_and_thread_v1',
    'commit_finalized_exchange_with_focus_thread_lifecycle_v1',
    'commit_finalized_exchange_with_focus_v1',
    'commit_finalized_exchange_with_full_semantic_chain_v1',
    'commit_finalized_exchange_with_full_semantic_chain_v2'];
  writers text[];
  callers text[];
  v_count integer;
  fn text;
BEGIN
  SELECT COALESCE(array_agg(DISTINCT n.nspname || '.' || p.proname ORDER BY n.nspname || '.' || p.proname), '{}') INTO writers
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
     AND p.prosrc ~* ('(insert\s+into|update|delete\s+from)\s+(public\.)?(' || array_to_string(context_tables, '|') || ')\M');
  IF writers IS DISTINCT FROM declared_writers THEN
    RAISE EXCEPTION '0222: the analysis-context writer census is %, not the declared %', writers, declared_writers;
  END IF;
  WITH RECURSIVE reach(name) AS (
    SELECT split_part(w, '.', 2) COLLATE "C" FROM unnest(declared_writers) w WHERE w <> 'personal_data_private.erase_personal_account_v1'
    UNION
    SELECT p.proname::text COLLATE "C"
      FROM reach r, pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
       AND p.proname::text <> r.name
       AND p.prosrc ~ ('\m' || r.name || '\s*\(')
  )
  SELECT COALESCE(array_agg(r.name ORDER BY r.name), '{}') INTO callers
    FROM reach r
   WHERE r.name NOT IN (SELECT split_part(w, '.', 2) FROM unnest(declared_writers) w);
  IF callers IS DISTINCT FROM declared_callers THEN
    RAISE EXCEPTION '0222: the functions reaching an analysis-context writer are %, not the declared %', callers, declared_callers;
  END IF;

  -- v2 revalidates exactly its inputs: current_sp and the world Thread identity version, never the Same-SP sequence.
  FOREACH fn IN ARRAY ARRAY[
    'public.commit_finalized_exchange_with_full_semantic_chain_v2(uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint)',
    'public.commit_conversation_units_call_half_v2(uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint)'] LOOP
    IF (SELECT position('p_expected_same_sp_event_sequence' IN p.prosrc) FROM pg_proc p WHERE p.oid = fn::regprocedure) <> 0
       OR (SELECT position('clock_row.current_sp IS DISTINCT FROM p_expected_current_sp' IN p.prosrc) FROM pg_proc p WHERE p.oid = fn::regprocedure) = 0
       OR (SELECT position('identity_row.current_version IS DISTINCT FROM p_expected_world_thread_identity_version' IN p.prosrc) FROM pg_proc p WHERE p.oid = fn::regprocedure) = 0
       OR (SELECT count(*) FROM regexp_matches((SELECT p.prosrc FROM pg_proc p WHERE p.oid = fn::regprocedure), 'ERRCODE=''PT409''', 'g')) <> 2 THEN
      RAISE EXCEPTION '0222: % must revalidate exactly current_sp and the world Thread identity version (two PT409 sites)', fn;
    END IF;
    IF (SELECT pg_get_userbyid(p.proowner) FROM pg_proc p WHERE p.oid = fn::regprocedure) <> 'postgres'
       OR NOT (SELECT p.prosecdef FROM pg_proc p WHERE p.oid = fn::regprocedure)
       OR (SELECT p.proconfig FROM pg_proc p WHERE p.oid = fn::regprocedure) IS DISTINCT FROM ARRAY['search_path=""']
       OR NOT has_function_privilege('service_role', fn, 'EXECUTE')
       OR has_function_privilege('anon', fn, 'EXECUTE')
       OR has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION '0222: % is postgres''s, SECURITY DEFINER with an empty search_path, and the server channel''s only', fn;
    END IF;
  END LOOP;

  -- v1 retired: no role (PUBLIC included) may execute either v1 coordinator.
  FOREACH fn IN ARRAY ARRAY[
    'public.commit_finalized_exchange_with_full_semantic_chain_v1(uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint,bigint)',
    'public.commit_conversation_units_call_half_v1(uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint,bigint)'] LOOP
    IF has_function_privilege('service_role', fn, 'EXECUTE') OR has_function_privilege('anon', fn, 'EXECUTE')
       OR has_function_privilege('authenticated', fn, 'EXECUTE')
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                   WHERE p.oid = fn::regprocedure AND a.grantee = 0) THEN
      RAISE EXCEPTION '0222: the retired % is callable by a role', fn;
    END IF;
  END LOOP;

  -- D-05 as amended (0191's guard, re-anchored): of the conversation commit family exactly the two v2 coordinators commit
  -- for service_role; the batch writer and every retired committer for no role.
  SELECT count(*) INTO v_count FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND (p.proname LIKE 'commit\_conversation\_units%' OR p.proname LIKE 'commit\_finalized\_exchange%')
     AND has_function_privilege('service_role', p.oid, 'EXECUTE');
  IF v_count <> 2 THEN
    RAISE EXCEPTION '0222: exactly the two v2 coordinators commit for service_role (found %)', v_count;
  END IF;
END$$;

COMMIT;
