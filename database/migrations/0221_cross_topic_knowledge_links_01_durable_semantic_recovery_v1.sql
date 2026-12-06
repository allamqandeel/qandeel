-- =====================================================================================================================
-- 0221 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13): DURABLE SEMANTIC RECOVERY (the Product Owner's clarification,
-- 2026-12-05: a typed exchange whose semantic establishment failed is recovered automatically, even when the person closes
-- the app or sends no further message). The database half of AEA-DESIGN-v1 Addendum B (B-1 .. B-7).
--
-- The demonstrated facts:
--   * Today a written exchange whose in-request establishment fails (a provider timeout, an outage, the foreground
--     deadline) is recovered ONLY by the person's own next message in the same session (0210 C3, the written catch-up).
--     With no next message, the exchange is never understood, and the post-response chain of its turn waits at the
--     frontier ceiling and then skips its frontier-bound stage (0220 FRONTIER_NOT_ESTABLISHED).
--   * The durable machinery that recovers an analysis whatever happens to the request already exists: 0191's ordered
--     analysis queue (one head per session, a session lease, an item lease reclaimed when a worker dies, L5's three paid
--     attempts, integrity confirmed twice, PARKED unpaid waiting) and the call analysis worker that drains it through the
--     SAME establishExchange the written path uses. It accepts only items that belong to a call.
--
-- What this migration changes (B-7; service_role only, SECURITY DEFINER, search_path '', schema-qualified):
--
--   1. A CALL-LESS EXCHANGE ITEM. voice_private.call_analysis_queue.call_id becomes nullable for an EXCHANGE item ONLY
--      (call_analysis_queue_call_less_check); a USER or ASSISTANT half always names its call. The primary key becomes a
--      UNIQUE constraint of the SAME name over the SAME columns, so every ON CONFLICT (call_id, call_turn_index, half)
--      keeps inferring it; call-less items are numbered per session (call_analysis_queue_call_less_order_idx, a partial
--      unique index on (session_id, call_turn_index) WHERE call_id IS NULL). provider_free marks an item the worker must
--      complete with no provider request (a STRANDED exchange, 0210 D2) - an EXCHANGE item only.
--   2. ONE ORDER. voice_private.call_analysis_head_v1 is forward-replaced: the session's call-less items first (they were
--      queued before the session had any call), then each call's items exactly as 0191 orders them. A later call's half
--      therefore waits behind an open call-less item (CALL_HALF_OUT_OF_ORDER, 0191's own refusal); an item abandoned for
--      integrity is skipped by the head as before, so a permanently blocked exchange never blocks later knowledge (B-4).
--   3. THE CLAIM AND THE SETTLEMENT, NULL-SAFE. server_claim_call_analysis_item_v1 is recreated (its row gains
--      provider_free; IDLE is decided on the head's turn, never on its call) and server_settle_call_analysis_item_v1 is
--      forward-replaced; both name an item by (session, call IS NOT DISTINCT FROM, index, half). A NULL call is accepted
--      for an EXCHANGE only. Every rule of 0191 - the session lease, the daily budget, L5, B3, RELEASE refunds - is kept.
--   4. THE DEFERRAL OF A SESSION WITH NO CALL. server_defer_text_exchange_to_analysis_order_v1 (0210) appended to the
--      session's latest call and refused a session with none. Open items can now exist in a session with no call (the
--      call-less ones), so the exchange is appended as a call-less item after them. Serialised as the recovery command
--      below is.
--   5. THE RECOVERY COMMAND. server_enqueue_text_exchange_recovery_v1(user, session, user turn, reply turn, own work
--      lease) - called by the request whose establishment failed (with the 0131 work lease it holds) and by the post-
--      response consumer's safety net at its frontier ceiling (FrontierRecoveryPort, no lease) - answers:
--        ALREADY_QUEUED       the exchange is already in the analysis order (idempotent);
--        ALREADY_ESTABLISHED  its analysis is committed: nothing is queued and nothing is paid again (B-3);
--        IN_PROGRESS          another live 0131 work lease of the session exists (a request that may still establish it
--                             itself): nothing is queued; the caller's own lease is passed over;
--        ENQUEUED             every unestablished, unqueued written exchange of the session up to and including this one
--                             is appended, oldest first (0191's adoption predicate). An exchange that precedes the
--                             session's latest analysed USER turn (0210's STRANDED rule) is queued provider_free. Each
--                             item's attempt_count is seeded from its own paid-failure history (0210's predicate,
--                             PROVIDER_TIMEOUT / PROVIDER_REJECTED / INTERNAL / STALE), capped at L5's three, so the
--                             request and the worker share ONE bound of three paid attempts.
--      Placement is the deferral's: a session with no call gets call-less items; a session whose latest call ENDED gets
--      items appended after that call's every turn and item; a call still in progress is never appended to
--      (LIVE_CALL_IN_PROGRESS, the 0210 refusal - the call's activation adopts the exchange, 0191). Serialisation: the
--      person's live-call lock (the advisory lock server_begin_call_v1 and 0192's admission trigger take), then the
--      session row, then the session's calls in order - so a call cannot begin, and no concurrent recovery or deferral can
--      append, between the reading of the order and the append; activation's adoption excludes a queued exchange.
--
-- What it deliberately does not change: 0220's readiness (a live item reads PENDING, ABANDONED_INTEGRITY reads NEVER -
-- it names items by their turns, never by their call), the worker's L5 / B3 policy constants, 0191's commit staleness
-- rules, the commit-instants ledger (a recovered exchange commits at its real, later instant: no backdating, B-5).
-- Nothing here reads or returns words; outcomes are codes.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRE-GUARD: the statements in place are the ones this migration forward-replaces.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT c.contype FROM pg_constraint c
       WHERE c.conrelid = 'voice_private.call_analysis_queue'::regclass AND c.conname = 'call_analysis_queue_pk') IS DISTINCT FROM 'p' THEN
    RAISE EXCEPTION '0221: the analysis queue key in place must be 0190''s primary key';
  END IF;
  IF position('JOIN voice_private.calls c ON c.id = q.call_id' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'voice_private.call_analysis_head_v1(uuid)'::regprocedure)) = 0
     OR position('IF v_head.call_id IS NULL THEN' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_claim_call_analysis_item_v1(uuid,uuid)'::regprocedure)) = 0
     OR position('p_session_id IS NULL OR p_call_id IS NULL OR' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'::regprocedure)) = 0
     OR position('CALL_ANALYSIS_ORDER_INVALID' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0221: the head and claim / settle in place must be 0191''s, the deferral 0210''s';
  END IF;
  IF to_regprocedure('public.server_post_response_readiness_v1(uuid,uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION '0221: 0220''s readiness must be in place';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. A CALL-LESS EXCHANGE ITEM.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE voice_private.call_analysis_queue DROP CONSTRAINT call_analysis_queue_pk;
ALTER TABLE voice_private.call_analysis_queue ALTER COLUMN call_id DROP NOT NULL;
ALTER TABLE voice_private.call_analysis_queue
  ADD CONSTRAINT call_analysis_queue_pk UNIQUE (call_id, call_turn_index, half),
  ADD COLUMN provider_free boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT call_analysis_queue_call_less_check CHECK (call_id IS NOT NULL OR half = 'EXCHANGE'),
  ADD CONSTRAINT call_analysis_queue_provider_free_check CHECK (NOT provider_free OR half = 'EXCHANGE');
CREATE UNIQUE INDEX call_analysis_queue_call_less_order_idx ON voice_private.call_analysis_queue (session_id, call_turn_index)
  WHERE call_id IS NULL;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. ONE ORDER: call-less items first, then each call's items as 0191 orders them.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION voice_private.call_analysis_head_v1(p_session_id uuid) RETURNS voice_private.call_analysis_queue
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT q.* FROM voice_private.call_analysis_queue q LEFT JOIN voice_private.calls c ON c.id = q.call_id
   WHERE q.session_id = p_session_id AND q.queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')
   ORDER BY (q.call_id IS NOT NULL), c.created_at, c.id, q.call_turn_index,
            CASE q.half WHEN 'EXCHANGE' THEN 0 WHEN 'USER' THEN 1 ELSE 2 END
   LIMIT 1;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE CLAIM (recreated: its row gains provider_free) AND THE SETTLEMENT, NULL-SAFE.
-- ---------------------------------------------------------------------------------------------------------------------
DROP FUNCTION public.server_claim_call_analysis_item_v1(uuid, uuid);
CREATE FUNCTION public.server_claim_call_analysis_item_v1(p_session_id uuid, p_claim_token uuid)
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
  v_day := (clock_timestamp() AT TIME ZONE 'UTC')::date;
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
    v_next := clock_timestamp() + make_interval(secs => policy.parked_retry_seconds);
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

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE ORDER'S ONE SERIALISATION AND PLACEMENT (shared by the deferral and the recovery command).
-- ---------------------------------------------------------------------------------------------------------------------
-- The person's live-call lock (server_begin_call_v1, 0192's admission trigger), then the session row, then the session's
-- calls in order. Returns the session's latest call (NULL id when it has none). Internal: no role executes it.
CREATE FUNCTION voice_private.lock_session_analysis_order_v1(p_user_id uuid, p_session_id uuid) RETURNS voice_private.calls
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_call voice_private.calls;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('qandeel.live-call.v1:' || p_user_id::text, 0));
  PERFORM 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = p_user_id FOR NO KEY UPDATE;
  PERFORM 1 FROM voice_private.calls c WHERE c.session_id = p_session_id AND c.user_id = p_user_id ORDER BY c.created_at, c.id FOR UPDATE;
  SELECT * INTO v_call FROM voice_private.calls c
   WHERE c.session_id = p_session_id AND c.user_id = p_user_id
   ORDER BY c.created_at DESC, c.id DESC LIMIT 1;
  RETURN v_call;
END$$;

-- The next index of the order after everything queued: call-less when the session has no call; after the latest ENDED
-- call's every turn and item otherwise. A call still in progress is never appended to (0210).
CREATE FUNCTION voice_private.next_session_analysis_index_v1(p_session_id uuid, p_call voice_private.calls) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_index integer;
BEGIN
  IF p_call.id IS NULL THEN
    SELECT coalesce(max(q.call_turn_index) + 1, 1) INTO v_index
      FROM voice_private.call_analysis_queue q WHERE q.session_id = p_session_id AND q.call_id IS NULL;
    RETURN v_index;
  END IF;
  IF p_call.state <> 'ENDED' THEN
    RAISE EXCEPTION 'LIVE_CALL_IN_PROGRESS' USING ERRCODE = '55000';
  END IF;
  SELECT greatest(p_call.next_call_turn_index, coalesce(max(q.call_turn_index) + 1, 1)) INTO v_index
    FROM voice_private.call_analysis_queue q WHERE q.call_id = p_call.id;
  RETURN v_index;
END$$;

-- 0210's deferral, forward-replaced: a session whose open items are call-less (it has no call) appends call-less.
CREATE OR REPLACE FUNCTION public.server_defer_text_exchange_to_analysis_order_v1(p_user_id uuid, p_session_id uuid,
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
  -- CTKL-01 (0221): the order's one serialisation (the session's calls are locked in order, as 0210 locked them).
  v_call := voice_private.lock_session_analysis_order_v1(p_user_id, p_session_id);
  IF EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q WHERE q.turn_id = p_user_turn_id) THEN
    RETURN 'ALREADY_QUEUED';
  END IF;
  IF EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = p_user_turn_id)
     OR NOT EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q
                     WHERE q.session_id = p_session_id AND q.queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')) THEN
    RETURN 'NOT_DEFERRED';
  END IF;
  v_index := voice_private.next_session_analysis_index_v1(p_session_id, v_call);
  INSERT INTO voice_private.call_analysis_queue (call_id, call_turn_index, half, user_id, session_id, turn_id, assistant_turn_id)
  VALUES (v_call.id, v_index, 'EXCHANGE', p_user_id, p_session_id, p_user_turn_id, p_assistant_turn_id);
  RETURN 'DEFERRED';
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE RECOVERY COMMAND (B-2 / B-3).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_enqueue_text_exchange_recovery_v1(p_user_id uuid, p_session_id uuid, p_user_turn_id uuid,
  p_assistant_turn_id uuid, p_own_work_lease_id uuid DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  policy record;
  v_user public.conversation_turns;
  v_assistant uuid;
  v_call voice_private.calls;
  v_index integer;
  v_after timestamptz;
  r record;
BEGIN
  SELECT * INTO policy FROM voice_private.call_analysis_policy_v1();
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_user_turn_id IS NULL THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- The exchange: a completed written USER turn of the caller's own session and its completed reply (named, or the one
  -- finalized for it). A call turn is the call's (its halves are queued by the call itself).
  SELECT u.* INTO v_user FROM public.conversation_turns u
   WHERE u.id = p_user_turn_id AND u.user_id = p_user_id AND u.session_id = p_session_id AND u.role = 'USER' AND u.status = 'COMPLETED'
     AND NOT EXISTS (SELECT 1 FROM public.conversation_call_turns ct WHERE ct.turn_id = u.id);
  SELECT a.id INTO v_assistant FROM public.conversation_turns a
   WHERE a.source_turn_id = p_user_turn_id AND a.user_id = p_user_id AND a.session_id = p_session_id
     AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED' AND (p_assistant_turn_id IS NULL OR a.id = p_assistant_turn_id)
   ORDER BY a.created_at, a.id LIMIT 1;
  IF v_user.id IS NULL OR v_assistant IS NULL THEN
    RAISE EXCEPTION 'TEXT_EXCHANGE_NOT_RECOVERABLE' USING ERRCODE = '22023',
      DETAIL = 'Only a completed written exchange of the caller''s own session is recovered through its analysis order.';
  END IF;
  v_call := voice_private.lock_session_analysis_order_v1(p_user_id, p_session_id);
  IF EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q WHERE q.turn_id = p_user_turn_id) THEN
    RETURN 'ALREADY_QUEUED';
  END IF;
  IF EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = p_user_turn_id) THEN
    RETURN 'ALREADY_ESTABLISHED';
  END IF;
  -- 0131: a live work lease of this session that is not the caller's own: that request may still establish it itself.
  IF EXISTS (SELECT 1 FROM public.conversation_turn_work_leases w
              WHERE w.session_id = p_session_id AND w.user_id = p_user_id AND w.expires_at > CURRENT_TIMESTAMP
                AND w.lease_id IS DISTINCT FROM p_own_work_lease_id) THEN
    RETURN 'IN_PROGRESS';
  END IF;
  v_index := voice_private.next_session_analysis_index_v1(p_session_id, v_call);
  -- 0210 D2: an exchange that precedes the session's latest analysed USER turn is STRANDED.
  SELECT max(t.created_at) INTO v_after FROM public.conversation_turns t
   WHERE t.session_id = p_session_id AND t.user_id = p_user_id AND t.role = 'USER'
     AND EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = t.id);
  FOR r IN
    SELECT u.id AS user_turn_id,
           CASE WHEN u.id = p_user_turn_id THEN v_assistant ELSE reply.id END AS assistant_turn_id,
           (v_after IS NOT NULL AND u.created_at < v_after) AS stranded,
           (SELECT count(*)::integer FROM voice_private.semantic_analysis_diagnostics d
             WHERE d.user_id = p_user_id AND d.source_turn_id = u.id AND d.outcome = 'FAILED'
               AND d.failure_class IN ('PROVIDER_TIMEOUT', 'PROVIDER_REJECTED', 'INTERNAL', 'STALE')) AS paid_failures
      FROM public.conversation_turns u
      CROSS JOIN LATERAL (SELECT a.id FROM public.conversation_turns a
                           WHERE a.source_turn_id = u.id AND a.user_id = p_user_id AND a.session_id = p_session_id
                             AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED'
                           ORDER BY a.created_at, a.id LIMIT 1) reply
     WHERE u.session_id = p_session_id AND u.user_id = p_user_id AND u.role = 'USER' AND u.status = 'COMPLETED'
       AND (u.created_at, u.id) <= (v_user.created_at, v_user.id)
       AND NOT EXISTS (SELECT 1 FROM public.conversation_call_turns ct WHERE ct.turn_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q WHERE q.turn_id = u.id OR q.assistant_turn_id = u.id)
     ORDER BY u.created_at, u.id
  LOOP
    INSERT INTO voice_private.call_analysis_queue
      (call_id, call_turn_index, half, user_id, session_id, turn_id, assistant_turn_id, attempt_count, provider_free)
    VALUES (v_call.id, v_index, 'EXCHANGE', p_user_id, p_session_id, r.user_turn_id, r.assistant_turn_id,
            least(r.paid_failures, policy.max_provider_attempts), r.stranded);
    v_index := v_index + 1;
  END LOOP;
  RETURN 'ENQUEUED';
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. OWNERSHIP AND LEAST PRIVILEGE: the server channel only; the internals no role's.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION voice_private.lock_session_analysis_order_v1(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION voice_private.next_session_analysis_index_v1(uuid, voice_private.calls) OWNER TO postgres;
ALTER FUNCTION public.server_claim_call_analysis_item_v1(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION public.server_enqueue_text_exchange_recovery_v1(uuid, uuid, uuid, uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION voice_private.lock_session_analysis_order_v1(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION voice_private.next_session_analysis_index_v1(uuid, voice_private.calls) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.server_claim_call_analysis_item_v1(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.server_enqueue_text_exchange_recovery_v1(uuid, uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_claim_call_analysis_item_v1(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.server_enqueue_text_exchange_recovery_v1(uuid, uuid, uuid, uuid, uuid) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  -- The key: a UNIQUE constraint of 0190's name over 0190's columns; call-less items numbered per session.
  IF (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
       WHERE c.conrelid = 'voice_private.call_analysis_queue'::regclass AND c.conname = 'call_analysis_queue_pk')
     IS DISTINCT FROM 'UNIQUE (call_id, call_turn_index, half)'
     OR EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid = 'voice_private.call_analysis_queue'::regclass AND c.contype = 'p') THEN
    RAISE EXCEPTION '0221: the queue key is UNIQUE (call_id, call_turn_index, half) under 0190''s name';
  END IF;
  IF (SELECT pg_get_indexdef('voice_private.call_analysis_queue_call_less_order_idx'::regclass))
     IS DISTINCT FROM 'CREATE UNIQUE INDEX call_analysis_queue_call_less_order_idx ON voice_private.call_analysis_queue USING btree (session_id, call_turn_index) WHERE (call_id IS NULL)' THEN
    RAISE EXCEPTION '0221: call-less items are numbered once per session';
  END IF;
  IF (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
       WHERE c.conrelid = 'voice_private.call_analysis_queue'::regclass AND c.conname = 'call_analysis_queue_call_less_check')
     IS DISTINCT FROM $def$CHECK (((call_id IS NOT NULL) OR (half = 'EXCHANGE'::text)))$def$
     OR (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
       WHERE c.conrelid = 'voice_private.call_analysis_queue'::regclass AND c.conname = 'call_analysis_queue_provider_free_check')
     IS DISTINCT FROM $def$CHECK (((NOT provider_free) OR (half = 'EXCHANGE'::text)))$def$ THEN
    RAISE EXCEPTION '0221: only an EXCHANGE item may be call-less or provider-free';
  END IF;
  IF position('LEFT JOIN voice_private.calls c ON c.id = q.call_id' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'voice_private.call_analysis_head_v1(uuid)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0221: the head orders call-less items first';
  END IF;
  IF position('IF v_head.turn_id IS NULL THEN' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_claim_call_analysis_item_v1(uuid,uuid)'::regprocedure)) = 0
     OR position('q.call_id IS NOT DISTINCT FROM p_call_id' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'::regprocedure)) = 0
     OR position('lock_session_analysis_order_v1' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0221: the claim, the settlement and the deferral are the forward-replaced statements';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'public.server_claim_call_analysis_item_v1(uuid,uuid)'::regprocedure
                    AND 'provider_free' = ANY (p.proargnames)) THEN
    RAISE EXCEPTION '0221: the claim names whether its item is provider-free';
  END IF;
  -- L5 / B3 unchanged.
  IF (SELECT ARRAY[p.max_provider_attempts, p.integrity_confirmations, p.item_lease_seconds] FROM voice_private.call_analysis_policy_v1() p)
     IS DISTINCT FROM ARRAY[3, 2, 120] THEN
    RAISE EXCEPTION '0221: 0191''s analysis policy is unchanged';
  END IF;
  FOREACH fn IN ARRAY ARRAY[
    'public.server_enqueue_text_exchange_recovery_v1(uuid,uuid,uuid,uuid,uuid)',
    'public.server_claim_call_analysis_item_v1(uuid,uuid)',
    'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)',
    'public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)'] LOOP
    IF NOT has_function_privilege('service_role', fn, 'EXECUTE')
       OR has_function_privilege('anon', fn, 'EXECUTE')
       OR has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION '0221: % reaches the server channel only', fn;
    END IF;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY[
    'voice_private.lock_session_analysis_order_v1(uuid,uuid)',
    'voice_private.next_session_analysis_index_v1(uuid,voice_private.calls)',
    'voice_private.call_analysis_head_v1(uuid)'] LOOP
    IF has_function_privilege('service_role', fn, 'EXECUTE')
       OR has_function_privilege('authenticated', fn, 'EXECUTE')
       OR has_function_privilege('anon', fn, 'EXECUTE') THEN
      RAISE EXCEPTION '0221: % is no role''s', fn;
    END IF;
  END LOOP;
  IF (SELECT p.provolatile FROM pg_proc p WHERE p.oid = 'public.server_enqueue_text_exchange_recovery_v1(uuid,uuid,uuid,uuid,uuid)'::regprocedure) <> 'v' THEN
    RAISE EXCEPTION '0221: the recovery command writes';
  END IF;
END$$;

COMMIT;
