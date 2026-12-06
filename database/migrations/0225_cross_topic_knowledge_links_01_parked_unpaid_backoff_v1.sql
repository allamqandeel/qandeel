-- =====================================================================================================================
-- 0225 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13), Task 6 workstream B4 (PO Q4): A PARKED ITEM RESUMES AT THE FIRST
-- PROBE AFTER A PROVIDER OUTAGE, NOT A FIXED 300 s LATER.
--
-- THE DEFECT (the evidence, MODELLED, post-response-execution-measurement.proof.spec.ts 'B4. the PARKED retry policy'):
--   0221's server_settle_call_analysis_item_v1 parks an item at its third failed attempt and asks again
--   policy.parked_retry_seconds (300 s) later, whatever the failure. An item parked by a 20 - 60 s outage therefore waits
--   about 306 s, and every later item of the person's session waits behind it (one analysis order). Over the eight
--   single-person live 20-min baselines (3 % of items parked once): T4 fails 7 of 8, knowledge lag p50 up to 2014 s,
--   stale turns at the reply p50 up to 45 - against 4 of 8, p50 <= 198 s and stale p50 <= 15 with this rule.
--
-- THE RULE (one forward replacement, one branch):
--   Only the PARKED branch of the settlement changes, and only for the UNPAID failure classes
--   (semantic-failure-class.ts: PROVIDER_UNREACHABLE - the provider was not reached; DEFERRED - nothing was asked;
--   TRANSPORT - the database or the network between). Their next attempt keeps the bounded retries' own doubling,
--   retry_base_seconds x 2^(attempt - 1), capped at parked_retry_seconds: probes at 2, 6, 14, 30, 62, 126, 254, 510 s,
--   then every 300 s. No new number: both values are 0191's policy. Every other code (a paid class never reaches PARKED -
--   it completes PROVIDER_FREE at the paid bound, INTEL-RECOVERY-01 C3) keeps the fixed parked delay.
--
-- UNCHANGED (asserted below and by the verifier): the signature, owner, definer, empty search_path, VOLATILE,
-- service_role only; 0191's policy (3 attempts, 2 s base, 300 s parked, 2000 attempts per person per UTC day, 2
-- confirmations, 120 s lease); the claim (it still counts each probe in the daily attempt budget and refuses before
-- next_attempt_at); NOT_HOLDER, ALREADY_SETTLED, COMPLETE, RELEASE, INTEGRITY_FAILURE, the bounded RETRY_WAIT.
--
-- ROUND 3 (independent review; amended in place before merge, declared):
--   R3-1 THE RECOVERY SIGNAL (review MAJOR, B4): a PARKED item of an unreachable / deferred provider path waited out its
--        backoff even after the provider was reachable again. server_wake_recovered_call_analysis_v1(limit) is called by
--        a worker that has just COMMITTED an analysis through the provider (the path is reachable): it pulls the next
--        attempt of at most p_limit PARKED items whose last failure was PROVIDER_UNREACHABLE or DEFERRED to now, ONCE in
--        each item's life (recovery_woken_at, a new nullable column). At most one probe per parked item per recovery and
--        never a busy loop or a paid retry storm: an item that fails again keeps its own backoff. Items only, SKIP LOCKED
--        (no wait, no lock-order edge). TRANSPORT and DAILY_BUDGET_EXHAUSTED items are not woken (the provider is not
--        their cause).
--   R3-2 THE LOCK ORDER (review MINOR S1, 40P01 against the heartbeat): the settlement takes the session lease row FIRST,
--        then the item - the order of 0191's claim and of 0226's renew - instead of the item, then the lease.
--   The daily attempt budget is unchanged and still counts every claim, unpaid probes included: 0191 counts attempts, and
--   an attempt cannot be proven unpaid at its settlement (an unreachable later layer may follow a paid earlier one).
--
-- Forward-only. Verified by verify-migration-0225.mjs (real PostgreSQL, with negative controls: 0221's settlement
-- re-installed parks 300 s for the same failure; a wake without its once-per-item mark wakes the same item twice; the
-- settlement that locks the item first deadlocks against the heartbeat).
-- =====================================================================================================================

BEGIN;

-- 0. PRE-GUARD: the settlement in place is 0221's (fixed parked delay).
DO $$
BEGIN
  IF position('v_next := clock_timestamp() + make_interval(secs => policy.parked_retry_seconds);' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'::regprocedure)) = 0
     OR position('q.call_id IS NOT DISTINCT FROM p_call_id' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0225: the settlement in place must be 0221''s';
  END IF;
END$$;

-- 1a. R3-1: the once-per-item recovery mark (nullable; only the wake below reads or writes it).
ALTER TABLE voice_private.call_analysis_queue ADD COLUMN recovery_woken_at timestamptz;

-- 1. THE SETTLEMENT (0221's statement; the PARKED delay of the unpaid classes and, R3-2, the lock order differ).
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
    UPDATE voice_private.call_analysis_attempt_days d SET attempts = greatest(d.attempts - 1, 0)
     WHERE d.user_id = v_item.user_id AND d.attempt_day = (clock_timestamp() AT TIME ZONE 'UTC')::date;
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
  IF v_item.attempt_count >= policy.max_provider_attempts THEN
    -- CTKL-01 T6-B4 (0225): an UNPAID failure (the provider was not reached, nothing was asked, or the database / network
    -- between) keeps the same doubling as the bounded retries, capped at the policy's parked delay, so the item resumes
    -- at the first probe after an outage instead of a fixed parked delay. Every other code keeps the fixed delay. Each
    -- probe is still a claim inside the daily attempt budget; no paid retry is added.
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

-- 1b. R3-1: THE RECOVERY SIGNAL. Called by a worker that has just committed an analysis through the provider (the worker
--     bounds how often); it answers the sessions whose PARKED item it woke, so the worker kicks them.
CREATE FUNCTION public.server_wake_recovered_call_analysis_v1(p_limit integer)
RETURNS TABLE (session_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 1000 THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- CTKL-01 T6-B R3-1 (0225): once per item (recovery_woken_at), only the provider-path classes, only a wait still ahead.
  RETURN QUERY
  WITH due AS (
    SELECT q.session_id AS s, q.call_id AS c, q.call_turn_index AS i, q.half AS h
      FROM voice_private.call_analysis_queue q
     WHERE q.queue_state = 'PARKED' AND q.last_failure IN ('PROVIDER_UNREACHABLE', 'DEFERRED')
       AND q.recovery_woken_at IS NULL AND q.next_attempt_at > clock_timestamp()
     ORDER BY q.next_attempt_at
     LIMIT p_limit
     FOR UPDATE SKIP LOCKED)
  UPDATE voice_private.call_analysis_queue q
     SET next_attempt_at = clock_timestamp(), recovery_woken_at = clock_timestamp()
    FROM due
   WHERE q.session_id = due.s AND q.call_id IS NOT DISTINCT FROM due.c AND q.call_turn_index = due.i AND q.half = due.h
  RETURNING q.session_id;
END$$;

ALTER FUNCTION public.server_wake_recovered_call_analysis_v1(integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_wake_recovered_call_analysis_v1(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_wake_recovered_call_analysis_v1(integer) TO service_role;

-- 2. POST-GUARD.
DO $$
DECLARE
  fn constant regprocedure := 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'::regprocedure;
  settle_src text;
BEGIN
  SELECT p.prosrc INTO settle_src FROM pg_proc p WHERE p.oid = fn;
  IF position('CTKL-01 T6-B4 (0225)' IN settle_src) = 0
     OR position($q$WHEN p_failure_code IN ('PROVIDER_UNREACHABLE', 'DEFERRED', 'TRANSPORT')$q$ IN settle_src) = 0
     OR position('ELSE policy.parked_retry_seconds END' IN settle_src) = 0
     OR position('NOT_HOLDER' IN settle_src) = 0
     OR position('policy.retry_base_seconds * (1 << (v_item.attempt_count - 1))' IN settle_src) = 0
     OR position('CTKL-01 T6-B R3-2 (0225)' IN settle_src) = 0
     OR position('PERFORM 1 FROM voice_private.session_semantic_leases l WHERE l.session_id = p_session_id FOR UPDATE;' IN settle_src)
        > position('FOR UPDATE;' IN settle_src) THEN
    RAISE EXCEPTION '0225: the settlement must differ from 0221''s only in the unpaid PARKED delay';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = fn AND p.prosecdef AND p.provolatile = 'v'
                    AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""']) THEN
    RAISE EXCEPTION '0225: the settlement is a postgres-owned VOLATILE definer with an empty search_path';
  END IF;
  IF NOT has_function_privilege('service_role', fn, 'EXECUTE')
     OR has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE') THEN
    RAISE EXCEPTION '0225: the settlement reaches the server channel only';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'public.server_wake_recovered_call_analysis_v1(integer)'::regprocedure AND p.prosecdef
                    AND p.provolatile = 'v' AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""'])
     OR NOT has_function_privilege('service_role', 'public.server_wake_recovered_call_analysis_v1(integer)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.server_wake_recovered_call_analysis_v1(integer)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.server_wake_recovered_call_analysis_v1(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION '0225: the recovery signal is a postgres-owned VOLATILE definer for the server channel only';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = 'voice_private.call_analysis_queue'::regclass
                    AND a.attname = 'recovery_woken_at' AND NOT a.attnotnull AND NOT a.attisdropped) THEN
    RAISE EXCEPTION '0225: the recovery mark is one nullable column';
  END IF;
  IF (SELECT ARRAY[p.max_provider_attempts, p.retry_base_seconds, p.parked_retry_seconds, p.daily_attempt_budget,
                   p.integrity_confirmations, p.item_lease_seconds] FROM voice_private.call_analysis_policy_v1() p)
     IS DISTINCT FROM ARRAY[3, 2, 300, 2000, 2, 120] THEN
    RAISE EXCEPTION '0225: 0191''s analysis policy is unchanged';
  END IF;
END$$;

COMMIT;
