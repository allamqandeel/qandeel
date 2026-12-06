-- =====================================================================================================================
-- 0220 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6): THE ANALYSIS EXECUTION ARCHITECTURE CORRECTION (the Product
-- Owner's "Live Intelligence & Analysis Execution Recovery" decision, 2026-12-05: concurrent intelligence execution with
-- ordered, causally safe knowledge persistence). The database half of AEA-DESIGN-v1 (S3 + M3; M1 / S2 as amended by
-- Addendum D: post-response takes no session lease at all, see item 1).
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
--   1. (RETIRED BEFORE SHIPPING.) This migration first carried a SHORT session write lease for the clock-advancing
--      post-response writes. CTKL-01 Addendum D superseded it before 0220 was ever pushed: the half and exchange commits
--      now revalidate exactly their analysis inputs (0222: current_sp and the world Thread identity version, not the
--      Same-SP event sequence), so a post-response write can no longer make an analysis commit stale and post-response
--      takes no session lease at all. Nothing of the write lease remains here; the 0191 acquire, release, take and drop
--      are unchanged and keep serving the call-analysis worker.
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
--      'FRONTIER_NEVER'; current_stage is free text). A NOT_ESTABLISHED wait that reaches its ceiling is NOT final (the
--      Product Owner's "Durable Semantic Recovery" clarification, 2026-12-05): the consumer asks the durable recovery
--      (0221) and keeps waiting, so it has no ledger outcome. A second CHECK of its own name binds the pairing:
--      FRONTIER_NOT_ESTABLISHED only with state SKIPPED and current_stage FRONTIER_NEVER. Nothing else of the ledger
--      changes.
--   6. THE ACQUIRE'S CONCURRENT REDELIVERY (found by verify-ctkl-01-aea-integrity S7, multi-instance same user). 0022's
--      acquire_post_response_intelligence_execution_v1 inserts with ON CONFLICT (source_turn_id) DO NOTHING, but the
--      ledger is also unique on event_id (and on id). Two instances acquiring the same event at once both pass the
--      arbiter pre-check; the second then waits on the first's event_id index entry and, that index not being an arbiter,
--      fails 23505 (post_response_intelligence_executions_event_id_key) instead of joining as the next attempt. Only one
--      execution row ever existed and the redelivery recovered, so no knowledge was lost or duplicated, but a robust
--      acquire must not depend on a retry. The body is forward-replaced under its own signature with exactly two
--      changes: the conflict is untargeted (every unique index is an arbiter, so the racing insert waits and then does
--      nothing), and a call whose identifiers conflict with ANOTHER turn's execution (an event_id or id reused for a
--      different source turn), which an untargeted DO NOTHING would otherwise swallow, is refused
--      EXECUTION_IDENTITY_MISMATCH (22023) instead of 23505. Everything else, the identity check, the attempt counting
--      and the returned row, is 0022's byte for byte; owner and grants are kept.
--
-- What this migration deliberately does NOT do: it changes no 0191 function, no policy value of 0191, no table shape, no
-- ledger semantic of 0022 beyond the one added outcome code and the acquire's race (item 6), no frontier semantic (0072), no knowledge write guard; the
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
-- 1. (Retired before shipping: the short session write lease, superseded by 0222's exact-input revalidation.)
-- ---------------------------------------------------------------------------------------------------------------------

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
-- The honest frontier outcome is a skip at its one declared stage, and nothing else.
ALTER TABLE public.post_response_intelligence_executions
  ADD CONSTRAINT post_response_intelligence_executions_frontier_outcome_check CHECK (
    outcome_code IS DISTINCT FROM 'FRONTIER_NOT_ESTABLISHED'
    OR (state = 'SKIPPED' AND current_stage = 'FRONTIER_NEVER'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4b. THE ACQUIRE'S CONCURRENT REDELIVERY (item 6): 0022's body with an untargeted conflict and a refused foreign identity.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT md5(p.prosrc) FROM pg_proc p
       WHERE p.oid = 'public.acquire_post_response_intelligence_execution_v1(uuid,uuid,uuid,uuid,uuid,text,text,text)'::regprocedure)
     IS DISTINCT FROM 'e85b3999aafa955edeeb5e01df534a0f' THEN
    RAISE EXCEPTION '0220: the acquire body in place must be 0022''s';
  END IF;
END$$;
CREATE OR REPLACE FUNCTION public.acquire_post_response_intelligence_execution_v1(p_id uuid,p_event_id uuid,p_user_id uuid,p_session_id uuid,p_source_turn_id uuid,p_event_version text,p_processing_path text,p_safety_disposition text)
RETURNS SETOF public.post_response_intelligence_executions LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE current public.post_response_intelligence_executions;
BEGIN
 INSERT INTO public.post_response_intelligence_executions(id,event_id,user_id,session_id,source_turn_id,event_version,processing_path,safety_disposition,state,current_stage)
 VALUES(p_id,p_event_id,p_user_id,p_session_id,p_source_turn_id,p_event_version,p_processing_path,p_safety_disposition,'RUNNING','ACQUIRED')
 ON CONFLICT DO NOTHING;
 SELECT * INTO current FROM public.post_response_intelligence_executions WHERE source_turn_id=p_source_turn_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'EXECUTION_IDENTITY_MISMATCH' USING ERRCODE='22023';END IF;
 IF current.event_id<>p_event_id OR current.user_id<>p_user_id OR current.session_id<>p_session_id THEN RAISE EXCEPTION 'EXECUTION_IDENTITY_MISMATCH' USING ERRCODE='22023';END IF;
 IF current.state='RUNNING' AND current.id<>p_id THEN UPDATE public.post_response_intelligence_executions SET attempt_count=LEAST(attempt_count+1,5),updated_at=CURRENT_TIMESTAMP WHERE id=current.id RETURNING * INTO current;END IF;
 RETURN NEXT current;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. OWNERSHIP AND LEAST PRIVILEGE: the server channel only; the policy constants no role's.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION voice_private.post_response_ordering_epoch_v1() OWNER TO postgres;
ALTER FUNCTION public.server_post_response_readiness_v1(uuid, uuid, uuid) OWNER TO postgres;
ALTER FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid, uuid, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION voice_private.post_response_ordering_epoch_v1() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.server_post_response_readiness_v1(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid, uuid, integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_post_response_readiness_v1(uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid, uuid, integer) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  IF (SELECT p.item_lease_seconds FROM voice_private.call_analysis_policy_v1() p) <> 120
     OR (SELECT p.reservation_seconds FROM voice_private.call_analysis_policy_v1() p) <> 10 THEN
    RAISE EXCEPTION '0220: 0191''s item lease (120 s) and reservation (10 s) are unchanged';
  END IF;
  IF position('policy.item_lease_seconds' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_acquire_session_semantic_lease_v1(uuid,uuid,uuid)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0220: 0191''s acquire keeps its item lease';
  END IF;
  -- Retired before shipping (Addendum D): no session write lease exists.
  IF to_regprocedure('public.server_acquire_session_semantic_write_lease_v1(uuid,uuid,uuid)') IS NOT NULL
     OR to_regprocedure('voice_private.session_semantic_write_lease_policy_v1()') IS NOT NULL THEN
    RAISE EXCEPTION '0220: the short session write lease is retired';
  END IF;
  IF position('CTKL-01 (0220)' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0220: the forward-replaced housekeeping must be in place';
  END IF;
  IF (SELECT p.provolatile FROM pg_proc p WHERE p.oid = 'public.server_post_response_readiness_v1(uuid,uuid,uuid)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION '0220: readiness is a STABLE read';
  END IF;
  FOREACH fn IN ARRAY ARRAY[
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
  FOREACH fn IN ARRAY ARRAY['voice_private.post_response_ordering_epoch_v1()'] LOOP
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
  -- ... and FRONTIER_NOT_ESTABLISHED is a SKIPPED execution at its one declared stage.
  IF (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
       WHERE c.conrelid = 'public.post_response_intelligence_executions'::regclass
         AND c.conname = 'post_response_intelligence_executions_frontier_outcome_check')
     IS DISTINCT FROM $def$CHECK (((outcome_code IS DISTINCT FROM 'FRONTIER_NOT_ESTABLISHED'::text) OR ((state = 'SKIPPED'::text) AND (current_stage = 'FRONTIER_NEVER'::text))))$def$ THEN
    RAISE EXCEPTION '0220: FRONTIER_NOT_ESTABLISHED is bound to SKIPPED at FRONTIER_NEVER';
  END IF;
  -- The acquire: an untargeted conflict, a refused foreign identity, 0022's owner and grants (the server channel only).
  IF (SELECT md5(p.prosrc) FROM pg_proc p
       WHERE p.oid = 'public.acquire_post_response_intelligence_execution_v1(uuid,uuid,uuid,uuid,uuid,text,text,text)'::regprocedure)
     IS DISTINCT FROM 'fbde4aa9c1c645a319bcd3c356e88ab6'
     OR (SELECT pg_get_userbyid(p.proowner) FROM pg_proc p
          WHERE p.oid = 'public.acquire_post_response_intelligence_execution_v1(uuid,uuid,uuid,uuid,uuid,text,text,text)'::regprocedure) <> 'postgres'
     OR NOT has_function_privilege('service_role', 'public.acquire_post_response_intelligence_execution_v1(uuid,uuid,uuid,uuid,uuid,text,text,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.acquire_post_response_intelligence_execution_v1(uuid,uuid,uuid,uuid,uuid,text,text,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.acquire_post_response_intelligence_execution_v1(uuid,uuid,uuid,uuid,uuid,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION '0220: the acquire is 0022''s with an untargeted conflict and a refused foreign identity, on the server channel only';
  END IF;
END$$;

COMMIT;
