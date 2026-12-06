-- =====================================================================================================================
-- 0226 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13), Task 6 workstream B, coordinator follow-up 1 and 4 (PO Q3, the
-- directive's bar for a narrow execution-claim lease: "supports fencing, heartbeat and transfer, and cannot let a stale
-- worker commit"): THE ANALYSIS COMMIT IS FENCED BY THE CLAIM, THE CLAIM HAS A HEARTBEAT, AND A WRITTEN EXCHANGE IS
-- COMMITTED ONLY AT THE HEAD OF ITS SESSION'S ANALYSIS ORDER.
--
-- THE GAPS (the evidence, LOCAL REAL, T6-B3 b3-lease-proof.mjs on PostgreSQL 17.10, two committed connections):
--   G1  a worker whose claim lapsed and was TRANSFERRED could still commit once when its inputs were still current
--       (COMMITTED, one batch): 0191 / 0222 fence the SETTLEMENT by the claim token (NOT_HOLDER) and the commit only by its
--       inputs (current_sp, the world Thread identity version);
--   G2  the 120 s item lease was never renewed: a worker still computing at 120 s lost its claim to a second worker;
--   G3  commit_finalized_exchange_with_full_semantic_chain_v2 has no head-of-order check (only the half coordinator has
--       CALL_HALF_OUT_OF_ORDER): an exchange committed while an EARLIER item of its session was open (P1: e2 committed
--       while e1, the head, was CLAIMED). Reachable through the API: a written request's deferral (0210 / 0221) answers
--       NOT_DEFERRED under the order lock, the lock ends with that statement, and the S3 sweep of an ENDED call can close
--       that call's open exchange (queueing its ASSISTANT half, an EARLIER item) before the request's commit lands.
--
-- THE RULES (service_role only, SECURITY DEFINER, search_path '', schema-qualified; nothing here reads or returns words):
--   1. THE CLAIM'S HEARTBEAT. server_renew_call_analysis_claim_v1(session, call, index, half, token) extends the item's
--      lease and the session's CALL_ANALYSIS lease by the policy's item lease (120 s from now; it never accumulates) ONLY
--      while the caller still holds a LIVE claim: RENEWED; anything else is LOST (a lapsed claim is never revived - it is
--      transferable, 0191's claim takes it) or NOT_FOUND. Locks: the session lease row, then the item (the claim's order).
--      The worker bounds it (CALL_ANALYSIS_POLICY.maxClaimHoldMs) and stops on the first LOST.
--   2. THE FENCED COMMITS (the coordinators are WRAPPED, never edited: 0222's v2 bodies stay byte-for-byte what
--      verify-migration-0222 proves). Each takes the Session clock row FIRST (AF66-01, exactly as v2 does, so the lock order
--      of every analysis commit is unchanged), then the item, then calls v2 in the SAME transaction:
--        server_commit_call_analysis_half_v1(token, <v2's arguments>)
--        server_commit_finalized_exchange_v1(token, <v2's arguments>)   token NULL = the written request path
--      voice_private.call_analysis_commit_fence_v1 refuses CALL_ANALYSIS_NOT_HOLDER (55000, nothing written) unless the
--      item is settled (COMPLETE / ABANDONED: v2 replays or refuses on its own terms) or the caller holds it: CLAIMED, the
--      SAME claim token, lease_until in the future. 0221's settlement fence, applied to the commit. A token for an
--      exchange the order does not hold is refused; a written request (no token) may not commit an exchange the order
--      holds (it was handed to the durable order: the claim holder commits it).
--   3. HEAD OF ORDER FOR A WRITTEN EXCHANGE. When the exchange would be written (its USER batch ABSENT), the wrapper refuses
--      EXCHANGE_OUT_OF_ORDER (55000, nothing written - the half coordinator's CALL_HALF_OUT_OF_ORDER, for the exchange) if
--      the session's analysis-order head is an open item other than this exchange. A replay (batches COMPLETE) is never
--      refused for order. The API answers it like the deferral: the exchange joins the order (0221's recovery) and the
--      request answers PENDING.
--   4. THE CENSUS (0222's deploy guard, re-stated): the analysis-context writers are unchanged; the functions reaching a
--      writer are 0222's declared list plus exactly these two wrappers. Of the conversation commit family still exactly
--      the two v2 coordinators commit for service_role (the wrappers are named outside that family on purpose: they are
--      fences, not coordinators); the API calls only the wrappers (contract tests).
--
-- KEPT, deliberately: v2 stays executable by service_role - the pinned verifiers (0071, 0201, 0220, 0221, 0222, the AEA
-- integrity proof) seed their worlds through it as the server channel. The API's one seam
-- (conversation-semantic-runtime.repository.ts) calls only the wrappers; retiring v2's grant is a follow-up that needs
-- those verifiers re-anchored. No session lease or lock is held across a provider call (the heartbeat is one short
-- statement every 30 s); 0191's policy is unchanged. Forward-only; 0001 - 0225 are byte-unchanged.
--
-- ROUND 3 (independent review; amended in place before merge, declared):
--   R3-5 SOURCE ORDER OF THE CALL-LESS ITEMS (review MINOR S4): 0221 ordered a session's call-less EXCHANGE items by
--        their queue index, so an exchange refused EXCHANGE_OUT_OF_ORDER and handed to the order (0221's recovery appends
--        at the next index) was analysed AFTER a later exchange deferred before it (e0, e2, e1). voice_private.
--        call_analysis_head_v1 is forward-replaced: call-less items first (unchanged), ordered by their USER turn's
--        (created_at, id) - the conversation's own order - then the index; a call's items exactly as before. And the
--        exchange wrapper refuses only when the head PRECEDES the exchange (an open call item, or an earlier written
--        exchange): an exchange written before a later deferred one commits in its own place instead of being refused.
--   R3-B5 THE STATE OF A QUEUED WRITTEN EXCHANGE (review MAJOR B5): server_read_text_exchange_analysis_state_v1(user,
--        session, user turn) answers the queue state of the exchange's EXCHANGE item (or NONE), so a request that is told
--        ALREADY_QUEUED states COMPLETED (a replay from storage), ABANDONED, or PENDING accurately.
--
-- Verified by verify-migration-0226.mjs (real PostgreSQL, negative controls: a fence-less fence re-installed lets the
-- stale worker commit; a renew that ignores the lease revives a lapsed claim; a wrapper without the head check commits
-- out of order; 0221's index-ordered head re-installed analyses e2 before e1).
-- =====================================================================================================================

BEGIN;

-- 0. PRE-GUARD: 0222's two v2 coordinators and 0225's settlement are in place; nothing of 0226 exists.
DO $$
BEGIN
  IF to_regprocedure('public.commit_finalized_exchange_with_full_semantic_chain_v2(uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint)') IS NULL
     OR to_regprocedure('public.commit_conversation_units_call_half_v2(uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint)') IS NULL THEN
    RAISE EXCEPTION '0226: 0222''s v2 coordinators must be in place';
  END IF;
  IF position('CTKL-01 T6-B4 (0225)' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0226: 0225''s settlement must be in place';
  END IF;
  IF to_regproc('public.server_renew_call_analysis_claim_v1') IS NOT NULL OR to_regproc('public.server_commit_finalized_exchange_v1') IS NOT NULL
     OR to_regproc('public.server_commit_call_analysis_half_v1') IS NOT NULL OR to_regproc('voice_private.call_analysis_commit_fence_v1') IS NOT NULL
     OR to_regproc('public.server_read_text_exchange_analysis_state_v1') IS NOT NULL THEN
    RAISE EXCEPTION '0226: no 0226 function may exist before this migration';
  END IF;
  IF position('ORDER BY (q.call_id IS NOT NULL), c.created_at, c.id, q.call_turn_index,' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'voice_private.call_analysis_head_v1(uuid)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0226: the analysis head in place must be 0221''s';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0b. R3-5: THE ONE ORDER, IN SOURCE ORDER. 0221's head with one change: a session's call-less items are ordered by their
--     USER turn's (created_at, id) before the queue index (an item handed to the order late keeps the conversation's
--     place). Calls and their halves exactly as 0221 / 0191 order them. Owner and grants are kept (CREATE OR REPLACE).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION voice_private.call_analysis_head_v1(p_session_id uuid) RETURNS voice_private.call_analysis_queue
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT q.* FROM voice_private.call_analysis_queue q LEFT JOIN voice_private.calls c ON c.id = q.call_id
    LEFT JOIN public.conversation_turns t ON q.call_id IS NULL AND t.id = q.turn_id
   WHERE q.session_id = p_session_id AND q.queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')
   ORDER BY (q.call_id IS NOT NULL), c.created_at, c.id, t.created_at, t.id, q.call_turn_index,
            CASE q.half WHEN 'EXCHANGE' THEN 0 WHEN 'USER' THEN 1 ELSE 2 END
   LIMIT 1;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE CLAIM'S HEARTBEAT.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_renew_call_analysis_claim_v1(p_session_id uuid, p_call_id uuid, p_call_turn_index integer,
  p_half text, p_claim_token uuid)
RETURNS TABLE (outcome text, lease_until timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  policy record;
  v_item voice_private.call_analysis_queue;
  v_lease voice_private.session_semantic_leases;
  v_until timestamptz;
BEGIN
  SELECT * INTO policy FROM voice_private.call_analysis_policy_v1();
  IF p_session_id IS NULL OR (p_call_id IS NULL AND p_half IS DISTINCT FROM 'EXCHANGE') OR p_call_turn_index IS NULL
     OR p_half IS NULL OR p_half NOT IN ('EXCHANGE', 'USER', 'ASSISTANT') OR p_claim_token IS NULL THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- The claim's lock order: the session lease row, then the item (server_claim_call_analysis_item_v1 takes them so).
  SELECT * INTO v_lease FROM voice_private.session_semantic_leases l WHERE l.session_id = p_session_id FOR UPDATE;
  SELECT * INTO v_item FROM voice_private.call_analysis_queue q
   WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM p_call_id
     AND q.call_turn_index = p_call_turn_index AND q.half = p_half
   FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'NOT_FOUND'::text, NULL::timestamptz; RETURN; END IF;
  -- Only a LIVE claim is extended: a lapsed one is never revived (it is transferable: 0191's claim takes it).
  IF v_item.queue_state <> 'CLAIMED' OR v_item.claim_token IS DISTINCT FROM p_claim_token
     OR v_item.lease_until IS NULL OR v_item.lease_until <= clock_timestamp() THEN
    RETURN QUERY SELECT 'LOST'::text, v_item.lease_until; RETURN;
  END IF;
  v_until := clock_timestamp() + make_interval(secs => policy.item_lease_seconds);
  UPDATE voice_private.call_analysis_queue q SET lease_until = v_until
   WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM p_call_id
     AND q.call_turn_index = p_call_turn_index AND q.half = p_half;
  UPDATE voice_private.session_semantic_leases l SET lease_until = v_until
   WHERE l.session_id = p_session_id AND l.holder = p_claim_token;
  RETURN QUERY SELECT 'RENEWED'::text, v_until;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE FENCE (internal: no role executes it). The caller holds the Session clock row; the item is locked second, as the
--    half coordinator locks it.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION voice_private.call_analysis_commit_fence_v1(p_session_id uuid, p_user_id uuid, p_call_id uuid,
  p_call_turn_index integer, p_half text, p_turn_id uuid, p_claim_token uuid)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item voice_private.call_analysis_queue;
BEGIN
  IF p_half = 'EXCHANGE' THEN
    SELECT * INTO v_item FROM voice_private.call_analysis_queue q
     WHERE q.session_id = p_session_id AND q.user_id = p_user_id AND q.turn_id = p_turn_id AND q.half = 'EXCHANGE'
     FOR UPDATE;
  ELSE
    SELECT * INTO v_item FROM voice_private.call_analysis_queue q
     WHERE q.call_id = p_call_id AND q.call_turn_index = p_call_turn_index AND q.half = p_half
       AND q.session_id = p_session_id AND q.user_id = p_user_id
     FOR UPDATE;
  END IF;
  IF NOT FOUND THEN
    -- No item: a written exchange outside the order, committed by its own request (no token). A half always has an item
    -- (v2 refuses CALL_HALF_NOT_QUEUED); a token for an item that does not exist holds nothing.
    IF p_claim_token IS NOT NULL THEN
      RAISE EXCEPTION 'CALL_ANALYSIS_NOT_HOLDER' USING ERRCODE = '55000',
        DETAIL = 'The analysis order holds no item for this commit; nothing was written.';
    END IF;
    RETURN;
  END IF;
  -- A settled item: v2 replays a stored batch (no write) or refuses an abandoned one on its own terms.
  IF v_item.queue_state IN ('COMPLETE', 'ABANDONED_INTEGRITY') THEN RETURN; END IF;
  IF p_claim_token IS NULL OR v_item.queue_state <> 'CLAIMED' OR v_item.claim_token IS DISTINCT FROM p_claim_token
     OR v_item.lease_until IS NULL OR v_item.lease_until <= clock_timestamp() THEN
    RAISE EXCEPTION 'CALL_ANALYSIS_NOT_HOLDER' USING ERRCODE = '55000',
      DETAIL = 'Only the holder of the item''s live claim commits it (a lapsed or transferred claim commits nothing); nothing was written.';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE FENCED HALF COMMIT: the Session clock row first, the fence, then 0222's v2 in the same transaction.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_commit_call_analysis_half_v1(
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
) LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023';
  END IF;
  -- AF66-01: the Session clock FIRST (v2 takes it again, in the same transaction).
  PERFORM 1 FROM public.session_semantic_clocks c WHERE c.session_id = p_session_id AND c.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  PERFORM voice_private.call_analysis_commit_fence_v1(p_session_id, p_user_id, p_call_id, p_call_turn_index, p_half, p_source_turn_id, p_claim_token);
  RETURN QUERY SELECT * FROM public.commit_conversation_units_call_half_v2(
    p_session_id,
    p_user_id,
    p_call_id,
    p_call_turn_index,
    p_half,
    p_source_turn_id,
    p_batch_id,
    p_units,
    p_focus_units,
    p_thread_units,
    p_lifecycle_units,
    p_live_focus_units,
    p_evaluator_version,
    p_policy_version,
    p_segmentation_provider,
    p_segmentation_model,
    p_segmentation_prompt_version,
    p_focus_evaluator_version,
    p_focus_policy_version,
    p_focus_provider,
    p_focus_model,
    p_focus_prompt_version,
    p_focus_schema_version,
    p_thread_evaluator_version,
    p_thread_policy_version,
    p_thread_provider,
    p_thread_model,
    p_thread_prompt_version,
    p_thread_schema_version,
    p_continuity_evaluator_version,
    p_continuity_policy_version,
    p_continuity_provider,
    p_continuity_model,
    p_continuity_prompt_version,
    p_continuity_schema_version,
    p_lifecycle_reducer_version,
    p_lf_reducer_version,
    p_expected_current_sp,
    p_expected_world_thread_identity_version);
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE FENCED EXCHANGE COMMIT: the Session clock row first, the fence, the head of order, then 0222's v2.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_commit_finalized_exchange_v1(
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
) LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_head voice_private.call_analysis_queue;
  v_head_turn public.conversation_turns;
  v_own_turn public.conversation_turns;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL OR p_user_source_turn_id IS NULL OR p_user_batch_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_COMMIT_IDENTITY' USING ERRCODE='22023';
  END IF;
  -- AF66-01: the Session clock FIRST (v2 takes it again, in the same transaction).
  PERFORM 1 FROM public.session_semantic_clocks c WHERE c.session_id = p_session_id AND c.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  PERFORM voice_private.call_analysis_commit_fence_v1(p_session_id, p_user_id, NULL, NULL, 'EXCHANGE', p_user_source_turn_id, p_claim_token);
  -- The head of the session's analysis order (0191 O1 / O2 for an exchange): written only when nothing earlier is open.
  IF public.conversation_full_semantic_batch_state_v1(p_session_id, p_user_id, p_user_source_turn_id, p_user_batch_id) = 'ABSENT' THEN
    v_head := voice_private.call_analysis_head_v1(p_session_id);
    IF v_head.turn_id IS NOT NULL AND NOT (v_head.half = 'EXCHANGE' AND v_head.turn_id = p_user_source_turn_id) THEN
      -- CTKL-01 T6-B R3-5 (0226): refused only when the head PRECEDES this exchange (an open call item, or a call-less
      -- item whose USER turn is earlier): an exchange written before a later queued one commits in its own place.
      SELECT * INTO v_own_turn FROM public.conversation_turns t WHERE t.id = p_user_source_turn_id;
      IF v_head.call_id IS NULL THEN
        SELECT * INTO v_head_turn FROM public.conversation_turns t WHERE t.id = v_head.turn_id;
      END IF;
      IF v_head.call_id IS NOT NULL OR v_own_turn.id IS NULL OR v_head_turn.id IS NULL
         OR (v_head_turn.created_at, v_head_turn.id) < (v_own_turn.created_at, v_own_turn.id) THEN
        RAISE EXCEPTION 'EXCHANGE_OUT_OF_ORDER' USING ERRCODE='55000',
          DETAIL='A written exchange is established only after every earlier item of its session is settled; nothing was written.';
      END IF;
    END IF;
  END IF;
  RETURN QUERY SELECT * FROM public.commit_finalized_exchange_with_full_semantic_chain_v2(
    p_session_id,
    p_user_id,
    p_user_source_turn_id,
    p_user_batch_id,
    p_user_units,
    p_user_focus_units,
    p_user_thread_units,
    p_user_lifecycle_units,
    p_user_live_focus_units,
    p_assistant_source_turn_id,
    p_assistant_batch_id,
    p_assistant_units,
    p_assistant_focus_units,
    p_assistant_thread_units,
    p_assistant_lifecycle_units,
    p_assistant_live_focus_units,
    p_evaluator_version,
    p_policy_version,
    p_segmentation_provider,
    p_segmentation_model,
    p_segmentation_prompt_version,
    p_focus_evaluator_version,
    p_focus_policy_version,
    p_focus_provider,
    p_focus_model,
    p_focus_prompt_version,
    p_focus_schema_version,
    p_thread_evaluator_version,
    p_thread_policy_version,
    p_thread_provider,
    p_thread_model,
    p_thread_prompt_version,
    p_thread_schema_version,
    p_continuity_evaluator_version,
    p_continuity_policy_version,
    p_continuity_provider,
    p_continuity_model,
    p_continuity_prompt_version,
    p_continuity_schema_version,
    p_lifecycle_reducer_version,
    p_lf_reducer_version,
    p_expected_current_sp,
    p_expected_world_thread_identity_version);
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4b. R3-B5: THE STATE OF A QUEUED WRITTEN EXCHANGE (the person's own; NONE when the order holds no item for it).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_read_text_exchange_analysis_state_v1(p_user_id uuid, p_session_id uuid, p_user_turn_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE((SELECT q.queue_state FROM voice_private.call_analysis_queue q
                    WHERE q.session_id = p_session_id AND q.user_id = p_user_id AND q.turn_id = p_user_turn_id
                      AND q.half = 'EXCHANGE' AND q.call_id IS NULL), 'NONE');
$$;
ALTER FUNCTION public.server_read_text_exchange_analysis_state_v1(uuid,uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_read_text_exchange_analysis_state_v1(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_read_text_exchange_analysis_state_v1(uuid,uuid,uuid) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. OWNERSHIP AND LEAST PRIVILEGE: the server channel only; the fence no role's.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION public.server_renew_call_analysis_claim_v1(uuid,uuid,integer,text,uuid) OWNER TO postgres;
ALTER FUNCTION voice_private.call_analysis_commit_fence_v1(uuid,uuid,uuid,integer,text,uuid,uuid) OWNER TO postgres;
ALTER FUNCTION public.server_commit_call_analysis_half_v1(uuid,uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) OWNER TO postgres;
ALTER FUNCTION public.server_commit_finalized_exchange_v1(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_renew_call_analysis_claim_v1(uuid,uuid,integer,text,uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION voice_private.call_analysis_commit_fence_v1(uuid,uuid,uuid,integer,text,uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.server_commit_call_analysis_half_v1(uuid,uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.server_commit_finalized_exchange_v1(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_renew_call_analysis_claim_v1(uuid,uuid,integer,text,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.server_commit_call_analysis_half_v1(uuid,uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.server_commit_finalized_exchange_v1(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. POST-GUARD: the posture, the policy, and 0222's census re-stated with exactly the two wrappers added.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn regprocedure;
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
  -- 0222's declared callers plus exactly the two 0226 wrappers (CTKL-01 T6-B).
  declared_callers constant text[] := ARRAY[
    'commit_conversation_units_call_half_v1',
    'commit_conversation_units_call_half_v2',
    'commit_finalized_exchange_conversation_units_v1',
    'commit_finalized_exchange_with_focus_and_thread_v1',
    'commit_finalized_exchange_with_focus_thread_lifecycle_v1',
    'commit_finalized_exchange_with_focus_v1',
    'commit_finalized_exchange_with_full_semantic_chain_v1',
    'commit_finalized_exchange_with_full_semantic_chain_v2',
    'server_commit_call_analysis_half_v1',
    'server_commit_finalized_exchange_v1'];
  writers text[];
  callers text[];
  v_count integer;
BEGIN
  FOREACH fn IN ARRAY ARRAY['public.server_renew_call_analysis_claim_v1(uuid,uuid,integer,text,uuid)'::regprocedure, 'voice_private.call_analysis_commit_fence_v1(uuid,uuid,uuid,integer,text,uuid,uuid)'::regprocedure,
                            'public.server_commit_call_analysis_half_v1(uuid,uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint)'::regprocedure, 'public.server_commit_finalized_exchange_v1(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint)'::regprocedure] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = fn AND p.prosecdef AND p.provolatile = 'v'
                      AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""']) THEN
      RAISE EXCEPTION '0226: % is a postgres-owned VOLATILE definer with an empty search_path', fn;
    END IF;
    IF has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE')
       OR has_function_privilege('service_role', fn, 'EXECUTE') <> (fn <> 'voice_private.call_analysis_commit_fence_v1(uuid,uuid,uuid,integer,text,uuid,uuid)'::regprocedure)
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a WHERE p.oid = fn AND a.grantee = 0) THEN
      RAISE EXCEPTION '0226: % reaches the server channel only (the fence no role)', fn;
    END IF;
  END LOOP;
  IF (SELECT ARRAY[p.max_provider_attempts, p.retry_base_seconds, p.parked_retry_seconds, p.daily_attempt_budget,
                   p.integrity_confirmations, p.item_lease_seconds] FROM voice_private.call_analysis_policy_v1() p)
     IS DISTINCT FROM ARRAY[3, 2, 300, 2000, 2, 120] THEN
    RAISE EXCEPTION '0226: 0191''s analysis policy is unchanged';
  END IF;
  -- R3-5 / R3-B5: the source-ordered head (owner, definer, no role) and the state read (the server channel only).
  IF position('ORDER BY (q.call_id IS NOT NULL), c.created_at, c.id, t.created_at, t.id, q.call_turn_index,' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'voice_private.call_analysis_head_v1(uuid)'::regprocedure)) = 0
     OR NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'voice_private.call_analysis_head_v1(uuid)'::regprocedure AND p.prosecdef
                       AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""'])
     OR has_function_privilege('service_role', 'voice_private.call_analysis_head_v1(uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'voice_private.call_analysis_head_v1(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'voice_private.call_analysis_head_v1(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION '0226: the analysis head is the source-ordered one, owned by postgres and executable by no role';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'public.server_read_text_exchange_analysis_state_v1(uuid,uuid,uuid)'::regprocedure
                    AND p.prosecdef AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""'])
     OR NOT has_function_privilege('service_role', 'public.server_read_text_exchange_analysis_state_v1(uuid,uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.server_read_text_exchange_analysis_state_v1(uuid,uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.server_read_text_exchange_analysis_state_v1(uuid,uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION '0226: the queued exchange state read reaches the server channel only';
  END IF;
  SELECT COALESCE(array_agg(DISTINCT n.nspname || '.' || p.proname ORDER BY n.nspname || '.' || p.proname), '{}') INTO writers
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
     AND p.prosrc ~* ('(insert\s+into|update|delete\s+from)\s+(public\.)?(' || array_to_string(context_tables, '|') || ')\M');
  IF writers IS DISTINCT FROM declared_writers THEN
    RAISE EXCEPTION '0226: the analysis-context writer census is %, not the declared %', writers, declared_writers;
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
    RAISE EXCEPTION '0226: the functions reaching an analysis-context writer are %, not the declared %', callers, declared_callers;
  END IF;
  SELECT count(*) INTO v_count FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND (p.proname LIKE 'commit\_conversation\_units%' OR p.proname LIKE 'commit\_finalized\_exchange%')
     AND has_function_privilege('service_role', p.oid, 'EXECUTE');
  IF v_count <> 2 THEN
    RAISE EXCEPTION '0226: of the conversation commit family exactly the two v2 coordinators commit for service_role (found %)', v_count;
  END IF;
END$$;

COMMIT;
