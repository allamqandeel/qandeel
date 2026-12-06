-- =====================================================================================================================
-- 0231 — CROSS-TOPIC-KNOWLEDGE-LINKS-01, TASK 6 FINAL PRODUCT OUTCOME CORRECTION, STREAM B (QAN-BL-INTEL-14): A CALL
-- ANALYSIS PROBE THAT PROVABLY REACHED NO PROVIDER DOES NOT SPEND THE PERSON'S DAILY ATTEMPT BUDGET, AN ITEM'S FIRST
-- ATTEMPT IS NOT RATIONED BY IT, AND THE CLAIM DECIDES ON THE LOCKED ITEM (NO SECOND CLAIM OF AN ITEM THAT IS NOT DUE).
--
-- THE FINDING (read from 0191 / 0221 / 0225 on a real PostgreSQL, verify-migration-0231.mjs B1):
--   0191's budget (2,000 claims per person per UTC day) is counted at every claim. At the budget the claim parks the head
--   item durably (PARKED, last_failure DAILY_BUDGET_EXHAUSTED, next attempt at the next UTC midnight) - nothing is dropped
--   and it resumes by itself; the API now observes it (claim:budget_deferred, OC-B). But a parked item of an unreachable
--   provider probes on 0225's backoff (8, 16 ... 300 s) and every probe was a counted attempt, although a deferred probe
--   asked nobody: a long outage could spend the person's knowledge budget on probes that cost nothing.
--   0225 kept them counted because "an attempt cannot be proven unpaid at its settlement (an unreachable later layer may
--   follow a paid earlier one)". The accounting ledger proves it: AI-COST-01 writes a PENDING public.ai_provider_calls row
--   (the person's, with the database's clock) BEFORE every provider request and makes no request without it.
--
-- THE RULE (one forward replacement of 0225's settlement, one block; the budget is unchanged):
--   A PROVIDER_FAILURE settlement of an unpaid class (PROVIDER_UNREACHABLE, DEFERRED, TRANSPORT) by the token that still
--   holds the session lease gives one attempt back to the claim's UTC day when the person has NO analysis-family row
--   (CU_SEGMENTATION, FOCUS_RESOLUTION, THREAD_FORMATION, THREAD_CONTINUITY - the four bindings of the establishment) in
--   public.ai_provider_calls started at or after the claim (the lease's acquired_at), other than CANCELLED_BEFORE_PROVIDER.
--   Any other such row - PENDING, failed, succeeded, of this claim or of another session's analysis of the same person -
--   keeps the attempt counted. HONEST LIMIT: an unreachable request usually WAS emitted (a FAILED row, usage unknown) and
--   is not provably unbilled, so it stays counted; the refund applies to deferred work, a database / network failure
--   before the request and an accounting refusal.
--
-- THE FIRST ATTEMPT (the coordinator's decision under the Task 6 directive "Do not allow an artificial daily attempt
--   ceiling to silently discard user knowledge. Preserve legitimate resource protections and the approved evaluation cost
--   authority"): at about 612 items an hour of call (MODELLED), first attempts alone reached 2,000 after about 3.3 hours
--   of calls a day, and a daily heavy caller's backlog could never drain - knowledge discarded in effect. 0191 introduced
--   the budget for its retries (L5: "three provider attempts per half, backoff 2 s then 4 s, then PARKED and retried every
--   5 min within the person's daily budget of the analysis lock class"); nothing in 0191 states that first attempts are a
--   cost ceiling. So the claim counts an attempt only when the item already has one (attempt_count > 0: a retry, a probe,
--   a takeover of a lapsed claim); RELEASE and the unpaid refund give back only a counted attempt (attempt_count > 1
--   after the claim). The budget's size (2,000), its UTC day and its durable DAILY_BUDGET_EXHAUSTED park are unchanged;
--   the first attempts stay bounded by turn admission (0131), the call's own length and AI-COST-01's ledger and spend
--   controls. (An item parked by the budget before this migration resumes at its UTC midnight, as it was told.)
--
-- UNCHANGED (asserted below and by the verifier): the signature, owner, definer, empty search_path, VOLATILE, service_role
-- only; 0191's policy (3, 2 s, 300 s, 2000 per day, 2, 120 s); the attempt count, every delay and state of 0225 (P1 - P5,
-- W1 of verify-migration-0225.mjs), the lock order (the lease row first), NOT_HOLDER, ALREADY_SETTLED, COMPLETE,
-- RELEASE's state, INTEGRITY_FAILURE; the claim's order, lease, a retry's budget count and refusal; the recovery wake.
--
-- THE CLAIM RACE (found by the OC-B LOCAL REAL run, 8 people / 3 worker instances, before this migration): 0221's claim
--   decides due-ness on the head it read BEFORE taking the session lease. A claim that waited on the lease row while
--   another instance claimed AND settled the same item (the settlement drops the lease) then took the lease and claimed the
--   item again at once - an attempt before its next_attempt_at, outside the backoff and counted in the budget: four of
--   eight parked heads were probed twice within 20 ms and their next park doubled (32 -> 64 s), so they resumed after the
--   outage a whole backoff step later. ONE block, after the item lock: the locked row decides - not due yet, or held by
--   another live claim, answers WAITING exactly as the head check does. Nothing else of the claim changes.
--
-- ALSO: the recovery wake (0225 R3-1) is now signalled by any answer of the selected provider (OC-B,
-- provider-reachability.ts), so it gets the partial index of its own predicate instead of reading the whole queue.
--
-- Forward-only. Verified by verify-migration-0231.mjs (real PostgreSQL, negative controls embedded: 0225's settlement
-- re-installed refunds nothing; a ledger-blind refund gives back a paid attempt; a budget that counts first attempts
-- again parks a heavy caller's first attempts; 0221's claim re-installed claims an item that is not due when its lease
-- was released under it, on two connections).
-- =====================================================================================================================

BEGIN;

-- 0. PRE-GUARD: the settlement in place is 0225's; the claim in place is 0221's.
DO $$
DECLARE
  settle_src text := (SELECT p.prosrc FROM pg_proc p
    WHERE p.oid = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'::regprocedure);
  claim_src text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_claim_call_analysis_item_v1(uuid,uuid)'::regprocedure);
BEGIN
  IF position('CTKL-01 T6-B R3-2 (0225)' IN settle_src) = 0 OR position('CTKL-01 T6-B4 (0225)' IN settle_src) = 0
     OR position('(0231)' IN settle_src) > 0 THEN
    RAISE EXCEPTION '0231: the settlement in place must be 0225''s';
  END IF;
  IF position('CTKL-01 (0221): an empty order is decided on the head''s turn' IN claim_src) = 0 OR position('(0231)' IN claim_src) > 0 THEN
    RAISE EXCEPTION '0231: the claim in place must be 0221''s';
  END IF;
END$$;

-- 1. THE SETTLEMENT (0225's statement; the claim instant is read and the proven-unpaid refund added).
CREATE OR REPLACE FUNCTION public.server_settle_call_analysis_item_v1(p_session_id uuid, p_call_id uuid, p_call_turn_index integer,
  p_half text, p_claim_token uuid, p_outcome text, p_failure_code text)
RETURNS TABLE (outcome text, queue_state text, next_attempt_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  policy record;
  v_item voice_private.call_analysis_queue;
  v_next timestamptz;
  v_user_batch uuid;
  v_assistant_batch uuid;
  v_claimed_at timestamptz;
BEGIN
  SELECT * INTO policy FROM voice_private.call_analysis_policy_v1();
  -- CTKL-01 (0221): a NULL call names a call-less item, which is always an EXCHANGE.
  IF p_session_id IS NULL OR (p_call_id IS NULL AND p_half IS DISTINCT FROM 'EXCHANGE') OR p_call_turn_index IS NULL
     OR p_half IS NULL OR p_claim_token IS NULL
     OR p_outcome IS NULL OR p_outcome NOT IN ('COMPLETE', 'RELEASE', 'PROVIDER_FAILURE', 'INTEGRITY_FAILURE')
     OR (p_failure_code IS NOT NULL AND p_failure_code !~ '^[A-Z][A-Z0-9_]{0,63}$')
     OR ((p_outcome IN ('PROVIDER_FAILURE', 'INTEGRITY_FAILURE')) <> (p_failure_code IS NOT NULL)) THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- CTKL-01 T6-B R3-2 (0225): the session lease row FIRST, then the item - the order of 0191's claim and 0226's renew (the
  -- item first deadlocked against a heartbeat renewing the same claim, 40P01).
  PERFORM 1 FROM voice_private.session_semantic_leases l WHERE l.session_id = p_session_id FOR UPDATE;
  -- CTKL-01 TASK 6 OC-B (0231): this claim's own instant - the lease its token took (0191 keeps acquired_at for one holder) -
  -- read before the lease is dropped below. NULL when the token no longer holds it (then nothing is refunded).
  SELECT l.acquired_at INTO v_claimed_at FROM voice_private.session_semantic_leases l
   WHERE l.session_id = p_session_id AND l.holder = p_claim_token AND l.holder_kind = 'CALL_ANALYSIS';
  SELECT * INTO v_item FROM voice_private.call_analysis_queue q
   WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM p_call_id
     AND q.call_turn_index = p_call_turn_index AND q.half = p_half
   FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'NOT_FOUND'::text, NULL::text, NULL::timestamptz; RETURN; END IF;
  PERFORM voice_private.drop_session_semantic_lease_v1(p_session_id, p_claim_token);
  IF v_item.queue_state IN ('COMPLETE', 'ABANDONED_INTEGRITY') THEN
    RETURN QUERY SELECT 'ALREADY_SETTLED'::text, v_item.queue_state, NULL::timestamptz; RETURN;
  END IF;
  IF v_item.claim_token IS DISTINCT FROM p_claim_token THEN
    RETURN QUERY SELECT 'NOT_HOLDER'::text, v_item.queue_state, v_item.next_attempt_at; RETURN;
  END IF;
  IF p_outcome = 'COMPLETE' THEN
    IF v_item.half <> 'EXCHANGE' THEN RAISE EXCEPTION 'CALL_ANALYSIS_ITEM_NOT_ESTABLISHED' USING ERRCODE = '55000'; END IF;
    SELECT b.id INTO v_user_batch FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = v_item.turn_id;
    SELECT b.id INTO v_assistant_batch FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = v_item.assistant_turn_id;
    IF v_user_batch IS NULL OR v_assistant_batch IS NULL
       OR public.conversation_full_semantic_batch_state_v1(p_session_id, v_item.user_id, v_item.turn_id, v_user_batch) <> 'COMPLETE'
       OR public.conversation_full_semantic_batch_state_v1(p_session_id, v_item.user_id, v_item.assistant_turn_id, v_assistant_batch) <> 'COMPLETE' THEN
      RAISE EXCEPTION 'CALL_ANALYSIS_ITEM_NOT_ESTABLISHED' USING ERRCODE = '55000';
    END IF;
    UPDATE voice_private.call_analysis_queue q
       SET queue_state = 'COMPLETE', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp()
     WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM p_call_id
       AND q.call_turn_index = p_call_turn_index AND q.half = p_half;
    RETURN QUERY SELECT 'SETTLED'::text, 'COMPLETE'::text, NULL::timestamptz; RETURN;
  END IF;
  IF p_outcome = 'RELEASE' THEN
    UPDATE voice_private.call_analysis_queue q
       SET queue_state = 'PENDING', claim_token = NULL, lease_until = NULL, attempt_count = greatest(q.attempt_count - 1, 0)
     WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM p_call_id
       AND q.call_turn_index = p_call_turn_index AND q.half = p_half;
    -- CTKL-01 TASK 6 OC-B (0231): only a counted attempt is given back (an item's first attempt is not counted, below).
    IF v_item.attempt_count > 1 THEN
      UPDATE voice_private.call_analysis_attempt_days d SET attempts = greatest(d.attempts - 1, 0)
       WHERE d.user_id = v_item.user_id AND d.attempt_day = (clock_timestamp() AT TIME ZONE 'UTC')::date;
    END IF;
    RETURN QUERY SELECT 'SETTLED'::text, 'PENDING'::text, NULL::timestamptz; RETURN;
  END IF;
  IF p_outcome = 'INTEGRITY_FAILURE' THEN
    IF v_item.integrity_failures + 1 >= policy.integrity_confirmations THEN
      UPDATE voice_private.call_analysis_queue q
         SET queue_state = 'ABANDONED_INTEGRITY', claim_token = NULL, lease_until = NULL, integrity_failures = q.integrity_failures + 1,
             last_failure = p_failure_code, settled_at = clock_timestamp()
       WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM p_call_id
         AND q.call_turn_index = p_call_turn_index AND q.half = p_half;
      RETURN QUERY SELECT 'SETTLED'::text, 'ABANDONED_INTEGRITY'::text, NULL::timestamptz; RETURN;
    END IF;
    v_next := clock_timestamp() + make_interval(secs => policy.retry_base_seconds);
    UPDATE voice_private.call_analysis_queue q
       SET queue_state = 'RETRY_WAIT', claim_token = NULL, lease_until = NULL, integrity_failures = q.integrity_failures + 1,
           last_failure = p_failure_code, next_attempt_at = v_next
     WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM p_call_id
       AND q.call_turn_index = p_call_turn_index AND q.half = p_half;
    RETURN QUERY SELECT 'SETTLED'::text, 'RETRY_WAIT'::text, v_next; RETURN;
  END IF;
  -- CTKL-01 TASK 6 OC-B (0231): A PROBE THE LEDGER PROVES UNPAID GIVES ITS DAILY ATTEMPT BACK. An unpaid failure class
  -- (PROVIDER_UNREACHABLE / DEFERRED / TRANSPORT) whose claim began NO analysis provider attempt - no row of the person's
  -- in public.ai_provider_calls of the four analysis families since the claim, other than one cancelled before the
  -- provider - never reached a provider: AI-COST-01 writes the PENDING row before any request and refuses the request when
  -- it cannot (fail-closed). Any such row, of this claim or of anything else of the person's in that window, keeps the
  -- attempt counted (conservative). The attempt count, the backoff and the parked state are unchanged; the budget is too.
  -- Only a counted attempt (a retry or probe: the item's attempt count after its claim is above one) is given back.
  IF p_failure_code IN ('PROVIDER_UNREACHABLE', 'DEFERRED', 'TRANSPORT') AND v_claimed_at IS NOT NULL AND v_item.attempt_count > 1
     AND NOT EXISTS (SELECT 1 FROM public.ai_provider_calls c
                      WHERE c.user_id = v_item.user_id AND c.started_at >= v_claimed_at
                        AND c.call_state <> 'CANCELLED_BEFORE_PROVIDER'
                        AND c.feature_family IN ('CU_SEGMENTATION', 'FOCUS_RESOLUTION', 'THREAD_FORMATION', 'THREAD_CONTINUITY')) THEN
    UPDATE voice_private.call_analysis_attempt_days d SET attempts = greatest(d.attempts - 1, 0)
     WHERE d.user_id = v_item.user_id AND d.attempt_day = (v_claimed_at AT TIME ZONE 'UTC')::date;
  END IF;
  IF v_item.attempt_count >= policy.max_provider_attempts THEN
    -- CTKL-01 T6-B4 (0225): an UNPAID failure (the provider was not reached, nothing was asked, or the database / network
    -- between) keeps the same doubling as the bounded retries, capped at the policy's parked delay, so the item resumes
    -- at the first probe after an outage instead of a fixed parked delay. Every other code keeps the fixed delay. Each
    -- probe is still a claim inside the daily attempt budget (0231: unless the ledger proves it unpaid, above); no paid
    -- retry is added.
    v_next := clock_timestamp() + make_interval(secs => CASE
      WHEN p_failure_code IN ('PROVIDER_UNREACHABLE', 'DEFERRED', 'TRANSPORT')
        THEN least(policy.parked_retry_seconds, policy.retry_base_seconds * (1 << least(v_item.attempt_count - 1, 20)))
      ELSE policy.parked_retry_seconds END);
    UPDATE voice_private.call_analysis_queue q
       SET queue_state = 'PARKED', claim_token = NULL, lease_until = NULL, last_failure = p_failure_code, next_attempt_at = v_next
     WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM p_call_id
       AND q.call_turn_index = p_call_turn_index AND q.half = p_half;
    RETURN QUERY SELECT 'SETTLED'::text, 'PARKED'::text, v_next; RETURN;
  END IF;
  v_next := clock_timestamp() + make_interval(secs => policy.retry_base_seconds * (1 << (v_item.attempt_count - 1)));
  UPDATE voice_private.call_analysis_queue q
     SET queue_state = 'RETRY_WAIT', claim_token = NULL, lease_until = NULL, last_failure = p_failure_code, next_attempt_at = v_next
   WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM p_call_id
     AND q.call_turn_index = p_call_turn_index AND q.half = p_half;
  RETURN QUERY SELECT 'SETTLED'::text, 'RETRY_WAIT'::text, v_next;
END$$;

ALTER FUNCTION public.server_settle_call_analysis_item_v1(uuid, uuid, integer, text, uuid, text, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_settle_call_analysis_item_v1(uuid, uuid, integer, text, uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_settle_call_analysis_item_v1(uuid, uuid, integer, text, uuid, text, text) TO service_role;

-- 2. THE CLAIM (0221's statement; the locked item decides; an item's first attempt is not counted).
CREATE OR REPLACE FUNCTION public.server_claim_call_analysis_item_v1(p_session_id uuid, p_claim_token uuid)
RETURNS TABLE (outcome text, call_id uuid, call_turn_index integer, half text, user_id uuid, turn_id uuid,
               assistant_turn_id uuid, attempt_count integer, next_attempt_at timestamptz, provider_free boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  policy record;
  v_head voice_private.call_analysis_queue;
  v_item voice_private.call_analysis_queue;
  v_now timestamptz;
  v_day date;
  v_attempts integer;
BEGIN
  SELECT * INTO policy FROM voice_private.call_analysis_policy_v1();
  IF p_session_id IS NULL OR p_claim_token IS NULL THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- B3 (0191): a reply's half whose USER half was abandoned goes with it. Only call halves have a predecessor half.
  FOR i IN 1 .. 64 LOOP
    v_head := voice_private.call_analysis_head_v1(p_session_id);
    EXIT WHEN v_head.turn_id IS NULL OR v_head.half <> 'ASSISTANT' OR NOT EXISTS (
      SELECT 1 FROM voice_private.call_analysis_queue u
       WHERE u.call_id = v_head.call_id AND u.call_turn_index = v_head.call_turn_index AND u.half = 'USER'
         AND u.queue_state = 'ABANDONED_INTEGRITY');
    UPDATE voice_private.call_analysis_queue q
       SET queue_state = 'ABANDONED_INTEGRITY', claim_token = NULL, lease_until = NULL, next_attempt_at = NULL,
           last_failure = 'PREDECESSOR_ABANDONED', settled_at = clock_timestamp()
     WHERE q.call_id = v_head.call_id AND q.call_turn_index = v_head.call_turn_index AND q.half = 'ASSISTANT';
  END LOOP;
  -- CTKL-01 (0221): an empty order is decided on the head's turn (every item names one); a call-less head has no call.
  IF v_head.turn_id IS NULL THEN
    RETURN QUERY SELECT 'IDLE'::text, NULL::uuid, NULL::integer, NULL::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::integer,
                        NULL::timestamptz, NULL::boolean;
    RETURN;
  END IF;
  v_now := clock_timestamp();
  IF v_head.queue_state = 'CLAIMED' AND v_head.lease_until > v_now AND v_head.claim_token <> p_claim_token THEN
    RETURN QUERY SELECT 'WAITING'::text, v_head.call_id, v_head.call_turn_index, v_head.half, v_head.user_id, NULL::uuid, NULL::uuid,
                        v_head.attempt_count, v_head.lease_until, NULL::boolean;
    RETURN;
  END IF;
  IF v_head.queue_state IN ('RETRY_WAIT', 'PARKED') AND v_head.next_attempt_at > v_now THEN
    RETURN QUERY SELECT 'WAITING'::text, v_head.call_id, v_head.call_turn_index, v_head.half, v_head.user_id, NULL::uuid, NULL::uuid,
                        v_head.attempt_count, v_head.next_attempt_at, NULL::boolean;
    RETURN;
  END IF;
  IF NOT voice_private.take_session_semantic_lease_v1(p_session_id, v_head.user_id, p_claim_token, 'CALL_ANALYSIS',
                                                       policy.item_lease_seconds) THEN
    RETURN QUERY SELECT 'BUSY'::text, NULL::uuid, NULL::integer, NULL::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::integer,
                        NULL::timestamptz, NULL::boolean;
    RETURN;
  END IF;
  SELECT * INTO v_item FROM voice_private.call_analysis_queue q
   WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM v_head.call_id
     AND q.call_turn_index = v_head.call_turn_index AND q.half = v_head.half
   FOR UPDATE;
  IF v_item.queue_state IN ('COMPLETE', 'ABANDONED_INTEGRITY') THEN
    PERFORM voice_private.drop_session_semantic_lease_v1(p_session_id, p_claim_token);
    RETURN QUERY SELECT 'WAITING'::text, NULL::uuid, NULL::integer, NULL::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::integer,
                        clock_timestamp(), NULL::boolean;
    RETURN;
  END IF;
  -- CTKL-01 TASK 6 OC-B (0231): THE LOCKED ITEM DECIDES. The head above was read before the lease was taken; a claim that
  -- waited on the lease row while another worker claimed AND settled the same item (dropping the lease) took the lease and
  -- claimed the item again at once - an attempt before its next_attempt_at, outside the backoff, counted in the budget
  -- (LOCAL REAL, three instances: four of eight parked heads were probed twice within 20 ms and their next park doubled).
  -- The locked row is re-read: not due yet, or held by another live claim, answers WAITING exactly as the head check does.
  IF (v_item.queue_state IN ('RETRY_WAIT', 'PARKED') AND v_item.next_attempt_at > clock_timestamp())
     OR (v_item.queue_state = 'CLAIMED' AND v_item.lease_until > clock_timestamp() AND v_item.claim_token IS DISTINCT FROM p_claim_token) THEN
    PERFORM voice_private.drop_session_semantic_lease_v1(p_session_id, p_claim_token);
    RETURN QUERY SELECT 'WAITING'::text, v_item.call_id, v_item.call_turn_index, v_item.half, v_item.user_id, NULL::uuid, NULL::uuid,
                        v_item.attempt_count, CASE WHEN v_item.queue_state = 'CLAIMED' THEN v_item.lease_until ELSE v_item.next_attempt_at END,
                        NULL::boolean;
    RETURN;
  END IF;
  v_day := (clock_timestamp() AT TIME ZONE 'UTC')::date;
  -- CTKL-01 TASK 6 OC-B (0231): AN ITEM'S FIRST ATTEMPT IS NOT RATIONED. The first claim of an item (no attempt of it
  -- counted yet: a RELEASE, which started no provider work, gives its attempt back) is the analysis of conversation the
  -- person actually had; its volume is bounded by turn admission (0131), the call's own length and the AI-COST-01 ledger
  -- and spend controls, all unchanged. The daily budget bounds what it was introduced for (0191 L5: "then PARKED and
  -- retried every 5 min within the person's daily budget"): retries and probes, which keep counting against the same
  -- 2,000 and park DAILY_BUDGET_EXHAUSTED at it, never dropped. The settlement gives back only an attempt that was counted.
  IF v_item.attempt_count > 0 THEN
    INSERT INTO voice_private.call_analysis_attempt_days AS d (user_id, attempt_day, attempts)
    VALUES (v_item.user_id, v_day, 1)
    ON CONFLICT (user_id, attempt_day) DO UPDATE SET attempts = d.attempts + 1 WHERE d.attempts < policy.daily_attempt_budget
    RETURNING d.attempts INTO v_attempts;
    IF v_attempts IS NULL THEN
      UPDATE voice_private.call_analysis_queue q
         SET queue_state = 'PARKED', claim_token = NULL, lease_until = NULL, last_failure = 'DAILY_BUDGET_EXHAUSTED',
             next_attempt_at = ((v_day + 1)::timestamp AT TIME ZONE 'UTC')
       WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM v_item.call_id
         AND q.call_turn_index = v_item.call_turn_index AND q.half = v_item.half;
      PERFORM voice_private.drop_session_semantic_lease_v1(p_session_id, p_claim_token);
      RETURN QUERY SELECT 'BUDGET_EXHAUSTED'::text, v_item.call_id, v_item.call_turn_index, v_item.half, v_item.user_id, NULL::uuid,
                          NULL::uuid, v_item.attempt_count, ((v_day + 1)::timestamp AT TIME ZONE 'UTC'), NULL::boolean;
      RETURN;
    END IF;
  END IF;
  UPDATE voice_private.call_analysis_queue q
     SET queue_state = 'CLAIMED', claim_token = p_claim_token,
         lease_until = clock_timestamp() + make_interval(secs => policy.item_lease_seconds),
         attempt_count = q.attempt_count + 1, next_attempt_at = NULL,
         first_claimed_at = coalesce(q.first_claimed_at, clock_timestamp())
   WHERE q.session_id = p_session_id AND q.call_id IS NOT DISTINCT FROM v_item.call_id
     AND q.call_turn_index = v_item.call_turn_index AND q.half = v_item.half
  RETURNING * INTO v_item;
  RETURN QUERY SELECT 'CLAIMED'::text, v_item.call_id, v_item.call_turn_index, v_item.half, v_item.user_id, v_item.turn_id,
                      v_item.assistant_turn_id, v_item.attempt_count, NULL::timestamptz, v_item.provider_free;
END$$;

ALTER FUNCTION public.server_claim_call_analysis_item_v1(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_claim_call_analysis_item_v1(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_claim_call_analysis_item_v1(uuid, uuid) TO service_role;

-- 3. THE RECOVERY WAKE'S OWN INDEX (its predicate and order, 0225 R3-1).
CREATE INDEX call_analysis_queue_recovery_wake_idx ON voice_private.call_analysis_queue (next_attempt_at)
  WHERE queue_state = 'PARKED' AND recovery_woken_at IS NULL;

-- 4. POST-GUARD.
DO $$
DECLARE
  fn constant regprocedure := 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'::regprocedure;
  claim_fn constant regprocedure := 'public.server_claim_call_analysis_item_v1(uuid,uuid)'::regprocedure;
  settle_src text;
  claim_src text;
BEGIN
  SELECT p.prosrc INTO claim_src FROM pg_proc p WHERE p.oid = claim_fn;
  IF position('CTKL-01 TASK 6 OC-B (0231): THE LOCKED ITEM DECIDES' IN claim_src) = 0
     OR position('CTKL-01 (0221): an empty order is decided on the head''s turn' IN claim_src) = 0
     OR position('THE LOCKED ITEM DECIDES' IN claim_src) < position('FOR UPDATE;' IN claim_src)
     OR position('THE LOCKED ITEM DECIDES' IN claim_src) > position('INSERT INTO voice_private.call_analysis_attempt_days' IN claim_src) THEN
    RAISE EXCEPTION '0231: the claim must be 0221''s with the locked-item check only, after the item lock and before the budget';
  END IF;
  IF position('CTKL-01 TASK 6 OC-B (0231): AN ITEM''S FIRST ATTEMPT IS NOT RATIONED' IN claim_src) = 0
     OR position('IF v_item.attempt_count > 0 THEN' IN claim_src) = 0
     OR position('IF v_item.attempt_count > 0 THEN' IN claim_src) > position('INSERT INTO voice_private.call_analysis_attempt_days' IN claim_src)
     OR position('''DAILY_BUDGET_EXHAUSTED''' IN claim_src) < position('IF v_item.attempt_count > 0 THEN' IN claim_src) THEN
    RAISE EXCEPTION '0231: the claim counts a retry only, and a retry at the budget still parks DAILY_BUDGET_EXHAUSTED';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = claim_fn AND p.prosecdef AND p.provolatile = 'v'
                    AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""'])
     OR NOT has_function_privilege('service_role', claim_fn, 'EXECUTE')
     OR has_function_privilege('anon', claim_fn, 'EXECUTE') OR has_function_privilege('authenticated', claim_fn, 'EXECUTE') THEN
    RAISE EXCEPTION '0231: the claim is a postgres-owned VOLATILE definer for the server channel only';
  END IF;
  SELECT p.prosrc INTO settle_src FROM pg_proc p WHERE p.oid = fn;
  IF position('CTKL-01 TASK 6 OC-B (0231): A PROBE THE LEDGER PROVES UNPAID' IN settle_src) = 0
     OR position($q$AND c.call_state <> 'CANCELLED_BEFORE_PROVIDER'$q$ IN settle_src) = 0
     OR position('AND v_claimed_at IS NOT NULL AND v_item.attempt_count > 1' IN settle_src) = 0
     OR position('only a counted attempt is given back' IN settle_src) = 0
     OR position('CTKL-01 T6-B4 (0225)' IN settle_src) = 0
     OR position('CTKL-01 T6-B R3-2 (0225)' IN settle_src) = 0
     OR position('NOT_HOLDER' IN settle_src) = 0
     OR position('policy.retry_base_seconds * (1 << (v_item.attempt_count - 1))' IN settle_src) = 0
     OR position('PERFORM 1 FROM voice_private.session_semantic_leases l WHERE l.session_id = p_session_id FOR UPDATE;' IN settle_src)
        > position('FOR UPDATE;' IN settle_src)
     OR position('drop_session_semantic_lease_v1' IN settle_src) < position('INTO v_claimed_at' IN settle_src) THEN
    RAISE EXCEPTION '0231: the settlement must be 0225''s with the proven-unpaid refund only';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = fn AND p.prosecdef AND p.provolatile = 'v'
                    AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""']) THEN
    RAISE EXCEPTION '0231: the settlement is a postgres-owned VOLATILE definer with an empty search_path';
  END IF;
  IF NOT has_function_privilege('service_role', fn, 'EXECUTE')
     OR has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE') THEN
    RAISE EXCEPTION '0231: the settlement reaches the server channel only';
  END IF;
  IF (SELECT pg_get_indexdef('voice_private.call_analysis_queue_recovery_wake_idx'::regclass))
     IS DISTINCT FROM 'CREATE INDEX call_analysis_queue_recovery_wake_idx ON voice_private.call_analysis_queue USING btree (next_attempt_at) WHERE ((queue_state = ''PARKED''::text) AND (recovery_woken_at IS NULL))' THEN
    RAISE EXCEPTION '0231: the recovery wake index is its predicate';
  END IF;
  IF (SELECT ARRAY[p.max_provider_attempts, p.retry_base_seconds, p.parked_retry_seconds, p.daily_attempt_budget,
                   p.integrity_confirmations, p.item_lease_seconds] FROM voice_private.call_analysis_policy_v1() p)
     IS DISTINCT FROM ARRAY[3, 2, 300, 2000, 2, 120] THEN
    RAISE EXCEPTION '0231: 0191''s analysis policy is unchanged';
  END IF;
END$$;

COMMIT;
