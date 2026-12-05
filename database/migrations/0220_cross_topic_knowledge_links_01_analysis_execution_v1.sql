-- =====================================================================================================================
-- 0220 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6): THE ANALYSIS EXECUTION ARCHITECTURE CORRECTION (the Product
-- Owner's "Live Intelligence & Analysis Execution Recovery" decision, 2026-12-05: concurrent intelligence execution with
-- ordered, causally safe knowledge persistence). The database half of AEA-DESIGN-v1 (M1, S2, S3 + M3).
--
-- The demonstrated facts (the M1 classification, file:line for every claim):
--   * The ONLY way post-response work can fail a live analysis half's commit is by advancing the Session Semantic Clock's
--     same_sp_event_sequence (stale token 1, PT409): every post-response write that opens a Session-associated historical
--     capture (historical_capture_begin_v1 -> reserve_session_same_sp_event_v1, 0072 / 0065) bumps it. Post-response never
--     moves current_sp or the Thread identity version. Those writes are short single-RPC transactions; none spans a
--     provider call - yet 0191's post-response lease is held for a whole execution (provider calls included, 120 s).
--   * Only candidate generation needs the source exchange's completed causal frontier (0072 §11A.0); a frontier miss is
--     discovered today only AFTER the ledger acquire, so every redelivery consumes one of the execution's five attempts.
--   * Since 0213, the withdrawn-evidence housekeeping opens the Session capture UNCONDITIONALLY whenever the execution
--     exists - every ALLOW dispatch and every redelivery, text Sessions included - contradicting 0213's own rule (a capture
--     opens "ONLY when it is about to write something", 0213 header §1).
--
-- What this migration adds (service_role only, SECURITY DEFINER, search_path '', schema-qualified):
--
--   1. THE SHORT SESSION WRITE LEASE. server_acquire_session_semantic_write_lease_v1(user, session, holder) is 0191's
--      server_acquire_session_semantic_lease_v1 rule exactly - NOT_FOUND for a Session that is not the person's,
--      NOT_REQUIRED for a Session with no unended call and no open call analysis item (a text Session is unchanged),
--      ACQUIRED through voice_private.take_session_semantic_lease_v1 with holder kind POST_RESPONSE, BUSY with the
--      reservation of the next turn for 0191's reservation_seconds (which the worker's claim honours) - except the lease
--      length: write_lease_seconds = 15 (voice_private.session_semantic_write_lease_policy_v1, a constant of this
--      migration; 0191's policy function is not touched). The API takes it right before one clock-advancing write RPC and
--      releases it right after, through the EXISTING server_release_session_semantic_lease_v1 (fenced by holder: it drops
--      only that holder's lease and only that holder's reservation). A holder that dies blocks the analysis worker for
--      at most 15 s, not 120 s. The 0191 acquire, release, take and drop are unchanged and keep serving their callers.
--   2. READINESS BEFORE ACQUIRE. server_post_response_readiness_v1(user, session, source turn) -> (frontier,
--      pending_predecessor_turn_id), STABLE, asked by the consumer BEFORE the ledger acquire, so a not-ready delivery
--      acquires nothing and consumes no attempt (AEA-DESIGN-v1 Addendum A; the coordinator's decisions of 2026-12-05):
--        frontier  ESTABLISHED      the 0072 causal frontier predicate holds for the source exchange (the predicate of
--                                   post_response_source_causal_frontier_v1, which build_hypothesis_subject_grounding_
--                                   universe_v1 consults; that helper is keyed by an execution id and is no role's, so
--                                   the predicate is stated here keyed by the source turn, verbatim in its three
--                                   conditions; the verifier proves equality with the universe builder on every state)
--                  PENDING          the predicate does not hold AND a voice_private.call_analysis_queue item of the
--                                   exchange (the source turn, or a turn finalized as its reply: a USER / ASSISTANT half,
--                                   a PREDECESSOR_ABANDONED half, an EXCHANGE item) is still alive (PENDING, CLAIMED,
--                                   RETRY_WAIT, PARKED). That durable work resolves to ESTABLISHED or NEVER, so the
--                                   consumer waits on it without a ceiling. A live item wins over an abandoned one.
--                  NEVER            the predicate does not hold, no item of the exchange is alive, AND one was
--                                   ABANDONED_INTEGRITY (0191 B3: "never established later" - the half coordinator and
--                                   the full coordinator both refuse it): terminal for candidate generation (A-4).
--                  NOT_ESTABLISHED  the predicate does not hold and nothing durable is pending (a text exchange: its
--                                   establishment is synchronous in the request and is retried only by a later message).
--                                   The consumer waits up to a bounded ceiling and then ends candidate generation.
--        pending_predecessor_turn_id  the EARLIEST turn of the SAME person (any Session), in the durable turn order
--                                   conversation_turns (created_at, id) (0186's order law), strictly before the source
--                                   turn, that has a ConversationTurnCompleted row in runtime_event_outbox created at or
--                                   after THE ORDERING EPOCH of this migration (A-1), and whose post-response execution is
--                                   RUNNING (whatever the row's outbox status: a publish that succeeded but whose outbox
--                                   ack failed into QUARANTINED still runs) or is absent while the row is not QUARANTINED
--                                   (A-2); a terminal execution never counts; NULL when none. It is the cross-instance
--                                   ordering of one person's executions.
--      THE ORDERING EPOCH (A-1): voice_private.post_response_ordering_epoch_v1(), an immutable constant no role may
--      execute, recorded once as this migration's transaction time. Rows created before it - history that predates the
--      ledger, or that older consumers acknowledged - never block anyone. It is not a time threshold: every row created
--      since the mechanism exists counts, however old it grows.
--      A source turn that is not the person's turn of that Session is refused (22023).
--      OUTBOX RETENTION (A-5, a governance constraint): no migration and no API path purges runtime_event_outbox rows
--      today (only the account erasure deletes a person's rows, with the person). A FUTURE OUTBOX RETENTION PURGE MUST
--      KEEP EVERY ConversationTurnCompleted ROW WHOSE EXECUTION IS ABSENT OR RUNNING: were such a row purged, its turn
--      would silently stop counting as a predecessor.
--   3. TWO INDEXES that keep readiness bounded by the person's own rows (never a scan of every person's): the person's
--      ConversationTurnCompleted outbox rows by creation (the epoch bound), carrying the turn and the outbox status, and
--      the Live Focus commitment batches by source turn (the frontier predicate's per-turn probe; 0071 indexed them by
--      batch only).
--   4. THE HOUSEKEEPING CAPTURE FIX. background_reevaluate_withdrawn_hypothesis_evidence_v2 is forward-replaced with its
--      exact signature, owner, posture and grants: the same validation, the same world-only path without an owning
--      execution, the same core (0151, unchanged) - but the Session capture is begun ONLY when the core is about to write:
--      the core's own candidates (the person's Readings with a WITHDRAWN link, in id order, at most p_limit) are locked
--      first, in the core's own order, and only if at least one exists is the capture begun. The core re-derives the
--      same links under the same locks in the same transaction, so a locked candidate is always written. A call with no
--      work therefore advances no clock; a call with work writes exactly as before.
--   5. THE LEDGER'S HONEST FRONTIER OUTCOME (A-4). The post_response_intelligence_executions outcome_code CHECK (0022) is
--      forward-replaced under its own name with every 0022 code kept and exactly one added: FRONTIER_NOT_ESTABLISHED, which
--      the consumer writes with state SKIPPED when candidate generation ends because the frontier is NEVER (current_stage
--      'FRONTIER_NEVER') or because a NOT_ESTABLISHED wait reached its ceiling (current_stage 'FRONTIER_WAIT_CEILING';
--      current_stage is free text). A second CHECK of its own name binds that pairing (the coordinator's decision of
--      2026-12-05): FRONTIER_NOT_ESTABLISHED only with state SKIPPED and current_stage FRONTIER_NEVER or
--      FRONTIER_WAIT_CEILING. Nothing else of the ledger changes.
--
-- What this migration deliberately does NOT do: it changes no 0191 function, no policy value of 0191, no table shape, no
-- ledger semantic of 0022 beyond the one added outcome code, no frontier semantic (0072), no knowledge write guard; the
-- consumer's handling of the four frontiers is the API's; it adds no per-person lease table (the predecessor rule IS the
-- per-person order). Forward-only. Migrations 0001-0219 are byte-unchanged.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRE-GUARD: the housekeeping body in place is 0213's (the one this migration forward-replaces).
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text := (SELECT p.prosrc FROM pg_proc p
                  WHERE p.oid = 'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)'::regprocedure);
BEGIN
  IF position('PERFORM public.historical_capture_begin_v1(execution_row.user_id, execution_row.session_id, false);' IN v_src) = 0
     OR position('RETURN public.reevaluate_withdrawn_hypothesis_evidence_core_v1(p_user_id, p_limit);' IN v_src) = 0
     OR position('CTKL-01 (0220)' IN v_src) <> 0 THEN
    RAISE EXCEPTION '0220: the housekeeping body in place must be 0213''s';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE SHORT SESSION WRITE LEASE (M1).
-- ---------------------------------------------------------------------------------------------------------------------
-- The write lease outlasts one protected write RPC (a short transaction, no provider call) by a wide margin; a holder that
-- dies frees the worker after at most this long. 0191's item lease (120 s) and reservation (10 s) are unchanged.
CREATE FUNCTION voice_private.session_semantic_write_lease_policy_v1(OUT write_lease_seconds integer)
LANGUAGE sql IMMUTABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT 15;
$$;

-- 0191's acquire rule (server_acquire_session_semantic_lease_v1) exactly, with the short write lease.
CREATE FUNCTION public.server_acquire_session_semantic_write_lease_v1(p_user_id uuid, p_session_id uuid, p_holder uuid)
RETURNS TABLE (outcome text, lease_until timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  policy record;
  v_write_lease_seconds integer;
BEGIN
  SELECT * INTO policy FROM voice_private.call_analysis_policy_v1();
  SELECT w.write_lease_seconds INTO v_write_lease_seconds FROM voice_private.session_semantic_write_lease_policy_v1() w;
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_holder IS NULL THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = p_user_id) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text, NULL::timestamptz; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM voice_private.calls c WHERE c.session_id = p_session_id AND c.state <> 'ENDED')
     AND NOT EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q
                      WHERE q.session_id = p_session_id AND q.queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')) THEN
    RETURN QUERY SELECT 'NOT_REQUIRED'::text, NULL::timestamptz; RETURN;
  END IF;
  IF voice_private.take_session_semantic_lease_v1(p_session_id, p_user_id, p_holder, 'POST_RESPONSE', v_write_lease_seconds) THEN
    RETURN QUERY SELECT 'ACQUIRED'::text, l.lease_until FROM voice_private.session_semantic_leases l WHERE l.session_id = p_session_id;
    RETURN;
  END IF;
  UPDATE voice_private.session_semantic_leases l
     SET reserved_by = p_holder, reserved_until = clock_timestamp() + make_interval(secs => policy.reservation_seconds)
   WHERE l.session_id = p_session_id AND (l.reserved_by IS NULL OR l.reserved_until <= clock_timestamp() OR l.reserved_by = p_holder);
  RETURN QUERY SELECT 'BUSY'::text, NULL::timestamptz;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. READINESS BEFORE ACQUIRE (S3 + M3) AND ITS INDEXES.
-- ---------------------------------------------------------------------------------------------------------------------
-- THE ORDERING EPOCH (A-1): this migration's transaction time, recorded once as an immutable constant no role may execute.
DO $do$
BEGIN
  EXECUTE format($create$CREATE FUNCTION voice_private.post_response_ordering_epoch_v1(OUT ordering_epoch timestamptz)
LANGUAGE sql IMMUTABLE SECURITY DEFINER SET search_path = '' AS $epoch$
  SELECT %L::timestamptz;
$epoch$
$create$, CURRENT_TIMESTAMP);
END$do$;

CREATE INDEX runtime_event_outbox_turn_completed_epoch_idx ON public.runtime_event_outbox (subject_user_id, created_at)
  INCLUDE (subject_turn_id, status) WHERE event_type = 'ConversationTurnCompleted';
CREATE INDEX conversation_live_focus_commit_batches_source_turn_idx ON public.conversation_live_focus_commit_batches (source_turn_id);

CREATE FUNCTION public.server_post_response_readiness_v1(p_user_id uuid, p_session_id uuid, p_source_turn_id uuid)
RETURNS TABLE (frontier text, pending_predecessor_turn_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  source_row public.conversation_turns;
  user_turn public.conversation_turns;
  exchange_turns uuid[];
  related_turns uuid[];
  established boolean := false;
  v_frontier text;
  v_predecessor uuid;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_source_turn_id IS NULL THEN
    RAISE EXCEPTION 'POST_RESPONSE_READINESS_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO source_row FROM public.conversation_turns t
   WHERE t.id = p_source_turn_id AND t.session_id = p_session_id AND t.user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'POST_RESPONSE_READINESS_REQUEST_INVALID' USING ERRCODE = '22023',
      DETAIL = 'The source turn must be the person''s own turn of that Session.';
  END IF;

  -- The 0072 causal frontier predicate (post_response_source_causal_frontier_v1, 11A.0), keyed by the source turn:
  -- (1) the finalized exchange relation exactly as the FINAL chain locks it - a COMPLETED USER source turn of no other
  -- turn - and (2) at least one COMPLETED ASSISTANT turn finalized as its response, and (3) EVERY turn of the exchange
  -- carries the FINAL layer (a Live Focus commitment batch of that turn, Session and person).
  SELECT * INTO user_turn FROM public.conversation_turns t
   WHERE t.id = p_source_turn_id AND t.session_id = p_session_id
     AND t.user_id = p_user_id AND t.role = 'USER' AND t.status = 'COMPLETED'
     AND t.source_turn_id IS NULL;
  IF FOUND THEN
    SELECT array_agg(t.id) INTO exchange_turns FROM public.conversation_turns t
     WHERE t.source_turn_id = user_turn.id AND t.session_id = user_turn.session_id
       AND t.user_id = user_turn.user_id AND t.role = 'ASSISTANT' AND t.status = 'COMPLETED';
    IF exchange_turns IS NOT NULL THEN
      exchange_turns := exchange_turns || user_turn.id;
      established := NOT EXISTS (
        SELECT 1 FROM unnest(exchange_turns) AS source(id)
         WHERE NOT EXISTS (SELECT 1 FROM public.conversation_live_focus_commit_batches b
                            WHERE b.source_turn_id = source.id AND b.session_id = p_session_id
                              AND b.user_id = p_user_id));
    END IF;
  END IF;
  IF established THEN
    v_frontier := 'ESTABLISHED';
  ELSE
    -- The exchange's turns as the call analysis queue names them: the source turn and every turn finalized as its reply,
    -- whatever that reply's status (a half is queued for its turn, an EXCHANGE item for the USER turn and its reply).
    SELECT array_agg(t.id) INTO related_turns FROM public.conversation_turns t
     WHERE t.session_id = p_session_id AND t.user_id = p_user_id
       AND (t.id = p_source_turn_id OR t.source_turn_id = p_source_turn_id);
    IF EXISTS (
      -- Durable work still alive resolves to ESTABLISHED or NEVER (0191 B): the consumer waits on it.
      SELECT 1 FROM voice_private.call_analysis_queue q
       WHERE q.session_id = p_session_id AND q.user_id = p_user_id
         AND q.queue_state IN ('PENDING', 'CLAIMED', 'RETRY_WAIT', 'PARKED')
         AND (q.turn_id = ANY (related_turns) OR q.assistant_turn_id = ANY (related_turns))) THEN
      v_frontier := 'PENDING';
    ELSIF EXISTS (
      -- 0191 B3: an analysis item abandoned for a confirmed integrity failure is never established later.
      SELECT 1 FROM voice_private.call_analysis_queue q
       WHERE q.session_id = p_session_id AND q.user_id = p_user_id AND q.queue_state = 'ABANDONED_INTEGRITY'
         AND (q.turn_id = ANY (related_turns) OR q.assistant_turn_id = ANY (related_turns))) THEN
      v_frontier := 'NEVER';
    ELSE
      v_frontier := 'NOT_ESTABLISHED';
    END IF;
  END IF;

  -- The earliest earlier turn of the person whose execution has not ended, in turn order, among the person's
  -- ConversationTurnCompleted rows created since the ordering epoch (the index above). The execution and then the turn
  -- are each reached through a LATERAL probe on their unique key alone, with LIMIT 1, so they are probed per candidate and
  -- never scanned or hashed whole whatever the statistics say (the 0218 F-3 discipline); the turn is probed only for a
  -- candidate that counts - its execution RUNNING, or absent while its outbox row is not QUARANTINED (its probe names
  -- the execution's state, which fixes that order).
  SELECT t.id INTO v_predecessor
    FROM public.runtime_event_outbox o
    LEFT JOIN LATERAL (SELECT e.state FROM public.post_response_intelligence_executions e
                        WHERE e.source_turn_id = o.subject_turn_id LIMIT 1) e ON true
    CROSS JOIN LATERAL (SELECT x.id, x.user_id, x.created_at FROM public.conversation_turns x
                         WHERE x.id = o.subject_turn_id
                           AND (e.state = 'RUNNING' OR (e.state IS NULL AND o.status <> 'QUARANTINED')) LIMIT 1) t
   WHERE o.subject_user_id = p_user_id AND o.event_type = 'ConversationTurnCompleted'
     AND o.created_at >= voice_private.post_response_ordering_epoch_v1()
     AND t.user_id = p_user_id
     AND (t.created_at, t.id) < (source_row.created_at, source_row.id)
   ORDER BY t.created_at, t.id
   LIMIT 1;

  RETURN QUERY SELECT v_frontier, v_predecessor;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE HOUSEKEEPING CAPTURE FIX (M1): 0213's body, the capture begun only when the core is about to write.
-- ---------------------------------------------------------------------------------------------------------------------
-- PG-02 (0151) inside the Session's own post-response execution: captured for the execution that owns the source turn,
-- so a detachment made while the person is in a conversation is disclosed there; world-only when no execution owns it.
CREATE OR REPLACE FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(p_user_id uuid, p_source_turn_id uuid, p_limit integer DEFAULT 32)
RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  execution_row public.post_response_intelligence_executions;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_PERSONAL_EVIDENCE_REEVALUATION' USING ERRCODE='22023';
  END IF;
  IF p_source_turn_id IS NOT NULL THEN
    SELECT e.* INTO execution_row FROM public.post_response_intelligence_executions e
     WHERE e.source_turn_id = p_source_turn_id AND e.user_id = p_user_id;
    -- CTKL-01 (0220): the capture is begun ONLY when the core is about to write (0213's own rule). The core's candidates
    -- - its own selection, in its own order, within its own bounds - are locked first; the core re-derives the same
    -- WITHDRAWN links under the same locks in this transaction, so a locked candidate is always written. Out-of-bounds
    -- limits reach the core unchanged, which refuses them exactly as before.
    IF FOUND AND p_limit BETWEEN 1 AND 32 THEN
      PERFORM h.id FROM public.hypotheses h
        WHERE h.user_id = p_user_id
          AND EXISTS (SELECT 1 FROM unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) AS link
                       WHERE public.personal_evidence_standing_v1(p_user_id, link, CURRENT_TIMESTAMP) = 'WITHDRAWN')
        ORDER BY h.id
        LIMIT p_limit
        FOR UPDATE;
      IF FOUND THEN
        PERFORM public.historical_capture_begin_v1(execution_row.user_id, execution_row.session_id, false);
      END IF;
    END IF;
  END IF;
  RETURN public.reevaluate_withdrawn_hypothesis_evidence_core_v1(p_user_id, p_limit);
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE LEDGER'S HONEST FRONTIER OUTCOME (A-4): 0022's outcome codes, every one kept, plus FRONTIER_NOT_ESTABLISHED.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
       WHERE c.conrelid = 'public.post_response_intelligence_executions'::regclass
         AND c.conname = 'post_response_intelligence_executions_outcome_code_check')
     IS DISTINCT FROM $def$CHECK (((outcome_code IS NULL) OR (outcome_code = ANY (ARRAY['COMPLETED'::text, 'SAFETY_SKIPPED'::text, 'NOT_ELIGIBLE'::text, 'INTENT_NOT_AUTHORIZED'::text, 'ASSEMBLY_NOT_READY'::text, 'AUTHORITY_REJECTED'::text, 'CANONICAL_MISMATCH'::text, 'LEGACY_UNSUPPORTED'::text, 'POISON_EVENT'::text, 'MAX_ATTEMPTS'::text, 'INDETERMINATE_EFFECT'::text, 'EXECUTION_FAILED'::text]))))$def$ THEN
    RAISE EXCEPTION '0220: the ledger outcome CHECK in place must be 0022''s';
  END IF;
END$$;
ALTER TABLE public.post_response_intelligence_executions
  DROP CONSTRAINT post_response_intelligence_executions_outcome_code_check,
  ADD CONSTRAINT post_response_intelligence_executions_outcome_code_check CHECK (outcome_code IS NULL OR outcome_code IN (
    'COMPLETED', 'SAFETY_SKIPPED', 'NOT_ELIGIBLE', 'INTENT_NOT_AUTHORIZED', 'ASSEMBLY_NOT_READY', 'AUTHORITY_REJECTED', 'CANONICAL_MISMATCH', 'LEGACY_UNSUPPORTED', 'POISON_EVENT', 'MAX_ATTEMPTS', 'INDETERMINATE_EFFECT', 'EXECUTION_FAILED',
    'FRONTIER_NOT_ESTABLISHED'));
-- The honest frontier outcome is a skip with one of its two declared stages, and nothing else.
ALTER TABLE public.post_response_intelligence_executions
  ADD CONSTRAINT post_response_intelligence_executions_frontier_outcome_check CHECK (
    outcome_code IS DISTINCT FROM 'FRONTIER_NOT_ESTABLISHED'
    OR (state = 'SKIPPED' AND current_stage IN ('FRONTIER_NEVER', 'FRONTIER_WAIT_CEILING')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. OWNERSHIP AND LEAST PRIVILEGE: the server channel only; the policy constants no role's.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION voice_private.session_semantic_write_lease_policy_v1() OWNER TO postgres;
ALTER FUNCTION voice_private.post_response_ordering_epoch_v1() OWNER TO postgres;
ALTER FUNCTION public.server_acquire_session_semantic_write_lease_v1(uuid, uuid, uuid) OWNER TO postgres;
ALTER FUNCTION public.server_post_response_readiness_v1(uuid, uuid, uuid) OWNER TO postgres;
ALTER FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid, uuid, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION voice_private.session_semantic_write_lease_policy_v1() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION voice_private.post_response_ordering_epoch_v1() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.server_acquire_session_semantic_write_lease_v1(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.server_post_response_readiness_v1(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid, uuid, integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_acquire_session_semantic_write_lease_v1(uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.server_post_response_readiness_v1(uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid, uuid, integer) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  IF (SELECT w.write_lease_seconds FROM voice_private.session_semantic_write_lease_policy_v1() w) <> 15
     OR (SELECT p.item_lease_seconds FROM voice_private.call_analysis_policy_v1() p) <> 120
     OR (SELECT p.reservation_seconds FROM voice_private.call_analysis_policy_v1() p) <> 10 THEN
    RAISE EXCEPTION '0220: the write lease is 15 s; 0191''s item lease (120 s) and reservation (10 s) are unchanged';
  END IF;
  IF position('policy.item_lease_seconds' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_acquire_session_semantic_lease_v1(uuid,uuid,uuid)'::regprocedure)) = 0
     OR position('v_write_lease_seconds' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_acquire_session_semantic_write_lease_v1(uuid,uuid,uuid)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0220: 0191''s acquire keeps its item lease; the write lease acquire uses the write lease';
  END IF;
  IF position('CTKL-01 (0220)' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0220: the forward-replaced housekeeping must be in place';
  END IF;
  IF (SELECT p.provolatile FROM pg_proc p WHERE p.oid = 'public.server_post_response_readiness_v1(uuid,uuid,uuid)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION '0220: readiness is a STABLE read';
  END IF;
  FOREACH fn IN ARRAY ARRAY[
    'public.server_acquire_session_semantic_write_lease_v1(uuid,uuid,uuid)',
    'public.server_post_response_readiness_v1(uuid,uuid,uuid)',
    'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)',
    'public.server_acquire_session_semantic_lease_v1(uuid,uuid,uuid)',
    'public.server_release_session_semantic_lease_v1(uuid,uuid)'] LOOP
    IF NOT has_function_privilege('service_role', fn, 'EXECUTE')
       OR has_function_privilege('anon', fn, 'EXECUTE')
       OR has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION '0220: % reaches the server channel only', fn;
    END IF;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['voice_private.session_semantic_write_lease_policy_v1()', 'voice_private.post_response_ordering_epoch_v1()'] LOOP
    IF has_function_privilege('service_role', fn, 'EXECUTE')
       OR has_function_privilege('authenticated', fn, 'EXECUTE')
       OR has_function_privilege('anon', fn, 'EXECUTE') THEN
      RAISE EXCEPTION '0220: % is no role''s', fn;
    END IF;
  END LOOP;
  -- The ordering epoch is this migration's transaction time, immutable.
  IF voice_private.post_response_ordering_epoch_v1() IS DISTINCT FROM CURRENT_TIMESTAMP
     OR (SELECT p.provolatile FROM pg_proc p WHERE p.oid = 'voice_private.post_response_ordering_epoch_v1()'::regprocedure) <> 'i' THEN
    RAISE EXCEPTION '0220: the ordering epoch is this migration''s transaction time, recorded once';
  END IF;
  -- The ledger outcome CHECK is 0022's plus exactly FRONTIER_NOT_ESTABLISHED.
  IF (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
       WHERE c.conrelid = 'public.post_response_intelligence_executions'::regclass
         AND c.conname = 'post_response_intelligence_executions_outcome_code_check')
     IS DISTINCT FROM $def$CHECK (((outcome_code IS NULL) OR (outcome_code = ANY (ARRAY['COMPLETED'::text, 'SAFETY_SKIPPED'::text, 'NOT_ELIGIBLE'::text, 'INTENT_NOT_AUTHORIZED'::text, 'ASSEMBLY_NOT_READY'::text, 'AUTHORITY_REJECTED'::text, 'CANONICAL_MISMATCH'::text, 'LEGACY_UNSUPPORTED'::text, 'POISON_EVENT'::text, 'MAX_ATTEMPTS'::text, 'INDETERMINATE_EFFECT'::text, 'EXECUTION_FAILED'::text, 'FRONTIER_NOT_ESTABLISHED'::text]))))$def$ THEN
    RAISE EXCEPTION '0220: the ledger outcome CHECK is 0022''s plus FRONTIER_NOT_ESTABLISHED';
  END IF;
  -- ... and FRONTIER_NOT_ESTABLISHED is a SKIPPED execution at one of its two declared stages.
  IF (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
       WHERE c.conrelid = 'public.post_response_intelligence_executions'::regclass
         AND c.conname = 'post_response_intelligence_executions_frontier_outcome_check')
     IS DISTINCT FROM $def$CHECK (((outcome_code IS DISTINCT FROM 'FRONTIER_NOT_ESTABLISHED'::text) OR ((state = 'SKIPPED'::text) AND (current_stage = ANY (ARRAY['FRONTIER_NEVER'::text, 'FRONTIER_WAIT_CEILING'::text])))))$def$ THEN
    RAISE EXCEPTION '0220: FRONTIER_NOT_ESTABLISHED is bound to SKIPPED at FRONTIER_NEVER or FRONTIER_WAIT_CEILING';
  END IF;
END$$;

COMMIT;
