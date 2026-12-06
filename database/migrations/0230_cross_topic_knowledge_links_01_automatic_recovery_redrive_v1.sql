-- =====================================================================================================================
-- 0230 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13), Task 6 Final Product Outcome Correction, outcome 2: the BOUNDED
-- AUTOMATIC RE-DRIVE of an exhausted post-response recovery (the Product Owner's directive of 2026-12-06: "complete BOUNDED
-- AUTOMATIC recovery of recoverable interrupted knowledge work, incl. safe reconciliation after instance failure. No
-- unlimited paid retries, no duplicate knowledge, no resurrection of forgotten facts". C-16 / 0224 is ADOPTED; it binds on
-- merge, like this migration).
--
-- THE DEFECT (LOCAL REAL, scripts/ctkl-01/recovery/ctkl-recovery-kill.ts on 27d60a1d, real processes and real SIGKILL):
--   0224 recovers an interrupted effect ONCE. When that one recovery is itself interrupted - a second instance dies, or a
--   second typed TIMEOUT / UNAVAILABLE arrives - the next delivery reads RECOVERY_EXHAUSTED and ends the execution
--   QUARANTINED / INDETERMINATE_EFFECT at <EFFECT>_RECOVERY_EXHAUSTED, with every later effect of the turn unproduced. Only
--   the audited operator command redrive_post_response_recovery_v1 brings it back. Cases K2 - K5, K11: the turn's Memory,
--   understanding, Association and Reading are lost until a human acts, although every interruption was recoverable by
--   definition (0224 reaches RECOVERY_EXHAUSTED only through a genuine interruption: a deterministic failure quarantines at
--   once at its own stage and never reaches it).
--
-- THE MECHANISM (no new engine; one more caller of the re-drive ledger 0224 already owns):
--   redrive_post_response_recovery_automatically_v1(execution, effect, attempt) is called by the dispatcher - the existing
--   delivery loop, never a new scheduler - when the CURRENT owner finds its interrupted effect exhausted. Under the
--   execution row lock (0224's fence check: RUNNING, attempt = attempt_count) it records an AUTOMATIC re-drive in 0224's
--   audit table, honoured at once by this very delivery, and clears the effect's used recovery exactly as the operator
--   re-drive's honouring acquire does (0224 section 4). The dispatcher then recovers the effect through the UNCHANGED 0224
--   commands: reclaim_post_response_intelligence_effect_v1 (a provider effect re-runs its ONE request through QIR-005's
--   recovery slot, reconstructed from durable state alone, and an ordinary AI-COST attempt row), or
--   recover_post_response_memory_write_v1 (MEMORY_WRITE is decided from its durable outcome and the canonical standing,
--   never replayed blindly; a re-run writer re-checks the person's state at its own commit - 0152's
--   SUPERSEDED_BY_LATER_COMMAND, EQUIVALENT_EXISTS - so nothing forgotten or corrected comes back and nothing duplicates).
--   The execution is never QUARANTINED in between, so the person's later turns keep waiting behind it (0220's predecessor
--   rule) exactly as behind any recovering turn: knowledge stays in turn order.
--
-- THE BOUNDS (each one an existing contract's, none new):
--   * One automatic re-drive per delivery attempt, only at attempts 3 and 4: exhaustion needs a recovery made by an EARLIER
--     attempt (>= 2), so the earliest automatic re-drive is at attempt 3; at attempt 5 - 0022's attempt cap, where the epoch
--     saturates (0224 W F8) - nothing is recovered (DELIVERY_CEILING). Hence at most TWO automatic re-drives in an
--     execution's life: exactly 0224's existing re-drive bound ("re-driven at most twice in its life"), derived from the
--     same 0022 ceiling, enforced by a unique index (one AUTOMATIC row per execution and honouring attempt).
--   * Provider requests: one per delivery for the one interrupted effect (QIR-005's recovery slot per execution run,
--     reconstructed from 0224's recovered_from_attempt, which this re-drive clears exactly as the operator re-drive does),
--     so at most four requests per provider effect in an execution's life (deliveries 1 - 4) - inside 0224's stated
--     per-execution ceiling (the four slots + the recovery slots + one per re-drive, at most two re-drives). Every request is
--     an ordinary AI-COST attempt row; 0191's daily budget is untouched (PO-A4).
--   * Time: none of its own. The re-drive happens on the next delivery, whose spacing is the existing delivery cadence
--     (the consumer's fixed 30 s retry after a typed interruption, the 30 s XAUTOCLAIM window after a death).
--   * The operator re-drive stays as it was (an override for an execution that ended exhausted - before 0230, or at attempt
--     4 where no automatic delivery remains); both kinds share the audit table and the 0022 ceiling.
--   * Not re-driven, by construction: a deterministic failure (quarantined at its own stage, never exhausted), a committed
--     MEMORY_WRITE (completed from its durable outcome, nothing re-runs: NOT_EXHAUSTED), a stale or terminal caller (FENCED).
--
-- WHAT IS UNCHANGED: every 0224 function body, grant and guard; 0022 / 0220 / 0221 / 0222 / 0223 / 0225 / 0226; the operator
-- re-drive. One column and one constraint are added to 0224's audit table (existing rows are OPERATOR). Forward-only.
--
-- SECTION 2 (Task 6 OC stream A, P1, the coordinator's decision of 2026-12-06): THE AUDITED RE-ARM OF AN OUTBOX EVENT
-- QUARANTINED FOR A TRANSPORT-CLASS PUBLISH FAILURE. 0019 quarantines an event for one of exactly two durable reasons:
--   INVALID_EVENT          the envelope failed the publisher's validation (poison, before any publish; since this change the
--                          publisher also quarantines an envelope it cannot serialize here) - NEVER re-armed;
--   MAX_ATTEMPTS_EXCEEDED  every one of its attempts failed at the publish or at the outbox ack, and each failure was
--                          recorded by retry_runtime_event, whose 0019 guard accepts only the transport codes
--                          (TRANSPORT_UNAVAILABLE / TRANSPORT_TIMEOUT / CLAIM_CONFLICT): the transport class - re-armable.
-- So the two classes ARE distinguishable from durable state. Before this section a MAX_ATTEMPTS_EXCEEDED event stayed
-- quarantined forever: its turn's background understanding never ran, although Redis came back.
--   rearm_quarantined_runtime_event_v1(event, command)   the audited operator command (idempotent per command id);
--   rearm_transport_quarantined_runtime_events_v1(batch) the automatic re-arm, called by the existing publisher supervision
--                          cycle only when publishing works again (the transport is ready and the cycle's batch published
--                          with no failure) - never a new scheduler.
-- THE BOUNDS (reused, none new): each re-arm resets the event's attempts to zero, so it gets exactly the publisher's existing
-- ceiling (MAX_ATTEMPTS = 5, runtime-event.publisher.ts) before it can quarantine again; an event is re-armed AUTOMATICALLY
-- at most that same 5 times (automatic_number 1 - 5, a CHECK and a unique index), hence at most 30 publish attempts in its
-- life without a human; the batch is clamped exactly as 0019's claim_runtime_events clamps it (1 - 100); only events
-- created at or after 0220's ORDERING EPOCH are re-armed automatically (older rows predate the ordering ledger and "never
-- block anyone" - 0220 A-1; the operator command can still re-arm one). Publishing is unpaid; whatever the re-published event
-- causes downstream is bounded exactly as any delivery is (0022's ceiling, QIR-005, 0224 / 0230 and 0191's budget), and a
-- duplicate delivery (an event whose publish succeeded but whose ack failed) is absorbed by 0022's one execution per event.
-- A re-armed ConversationTurnCompleted row counts again as a predecessor under 0220 (absent execution, not QUARANTINED), so
-- the person's later turns still waiting keep turn order behind it.
-- =====================================================================================================================
BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.redrive_post_response_recovery_v1(uuid,uuid)') IS NULL
     OR to_regprocedure('public.reclaim_post_response_intelligence_effect_v1(uuid,text,integer)') IS NULL
     OR to_regprocedure('public.post_response_owner_fence_v1(uuid,integer,text)') IS NULL THEN
    RAISE EXCEPTION '0230: 0224''s fenced recovery must be in place';
  END IF;
  IF to_regproc('public.redrive_post_response_recovery_automatically_v1') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = 'public.post_response_intelligence_recovery_redrives'::regclass
                  AND a.attname = 'origin' AND NOT a.attisdropped) THEN
    RAISE EXCEPTION '0230: none of its objects may exist before this migration';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHO RE-DROVE: 0224's audit table names the origin of every re-drive. An AUTOMATIC re-drive is honoured by the delivery
--    that recorded it (it has no pending state); at most one per execution and honouring attempt.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.post_response_intelligence_recovery_redrives
  ADD COLUMN origin text NOT NULL DEFAULT 'OPERATOR',
  ADD CONSTRAINT post_response_intelligence_recovery_redrives_origin_check CHECK (origin IN ('OPERATOR', 'AUTOMATIC')),
  ADD CONSTRAINT post_response_intelligence_recovery_redrives_automatic_check CHECK (
    origin = 'OPERATOR' OR (honoured_at IS NOT NULL AND honoured_attempt BETWEEN 3 AND 4));
CREATE UNIQUE INDEX post_response_intelligence_recovery_redrives_automatic
  ON public.post_response_intelligence_recovery_redrives (execution_id, honoured_attempt) WHERE origin = 'AUTOMATIC';

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE AUTOMATIC RE-DRIVE. Answers:
--      REDRIVEN          the effect's used recovery is cleared under the fence and the re-drive is audited; this delivery
--                        now recovers the effect once through the unchanged 0224 commands.
--      FENCED            the caller is not the current owner of a RUNNING execution (a stale delivery; a terminal one).
--      DELIVERY_CEILING  the caller is 0022's last attempt (5): nothing is recovered there.
--      NOT_EXHAUSTED     the effect is not CLAIMED by an earlier attempt with its recovery used - or it is a committed
--                        MEMORY_WRITE, which completes from its durable outcome with no re-run.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.redrive_post_response_recovery_automatically_v1(p_execution_id uuid, p_effect_key text, p_attempt integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_state text; v_claim public.post_response_intelligence_effect_claims; v_user uuid;
BEGIN
  IF p_effect_key IS NULL OR p_effect_key NOT IN
     ('MEMORY_WRITE','INTENT_PROVIDER','CANDIDATE_PROVIDER','ASSOCIATION_PROVIDER','HYPOTHESIS_PERSISTENCE','UNDERSTANDING_CAPTURE_PROVIDER') THEN
    RAISE EXCEPTION 'EFFECT_NOT_RECOVERABLE' USING ERRCODE='22023',
      DETAIL='Only an effect 0224 recovers can be re-driven; a managed effect never holds a claim.';
  END IF;
  -- 0224's fence check: locks the execution row (the lock every acquire and fenced command takes) and answers whether the
  -- caller is the current owner of a RUNNING execution.
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN 'FENCED'; END IF;
  IF p_attempt >= 5 THEN RETURN 'DELIVERY_CEILING'; END IF;
  SELECT f.state INTO v_state FROM public.post_response_intelligence_effects f
   WHERE f.execution_id = p_execution_id AND f.effect_key = p_effect_key FOR UPDATE;
  IF NOT FOUND OR v_state <> 'CLAIMED' THEN RETURN 'NOT_EXHAUSTED'; END IF;
  SELECT * INTO v_claim FROM public.post_response_intelligence_effect_claims c
   WHERE c.execution_id = p_execution_id AND c.effect_key = p_effect_key FOR UPDATE;
  IF NOT FOUND OR v_claim.recovered_from_attempt IS NULL OR v_claim.claim_attempt >= p_attempt THEN RETURN 'NOT_EXHAUSTED'; END IF;
  IF p_effect_key = 'MEMORY_WRITE' THEN
    SELECT e.user_id INTO v_user FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id;
    IF EXISTS (SELECT 1 FROM public.memory_subject_attributions a
                WHERE a.execution_id = p_execution_id AND a.user_id = v_user AND a.basis = 'FIRST_PERSON_CAPTURE') THEN
      RETURN 'NOT_EXHAUSTED';
    END IF;
  END IF;
  INSERT INTO public.post_response_intelligence_recovery_redrives
    (command_id, execution_id, effect_key, exhausted_at_attempt, interrupted_attempt, honoured_at, honoured_attempt, origin)
  VALUES (pg_catalog.gen_random_uuid(), p_execution_id, p_effect_key, v_claim.claim_attempt, v_claim.recovered_from_attempt,
          clock_timestamp(), p_attempt, 'AUTOMATIC');
  -- Exactly what the operator re-drive's honouring acquire does (0224 section 4): the used recovery is cleared (the audit row
  -- keeps it), so the unchanged re-claim takes the effect over once more from the attempt that held it.
  UPDATE public.post_response_intelligence_effect_claims c
     SET recovered_from_attempt = NULL, recovery_disposition = NULL, recovered_at = NULL
   WHERE c.execution_id = p_execution_id AND c.effect_key = p_effect_key;
  RETURN 'REDRIVEN';
END;$$;

ALTER FUNCTION public.redrive_post_response_recovery_automatically_v1(uuid,text,integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.redrive_post_response_recovery_automatically_v1(uuid,text,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.redrive_post_response_recovery_automatically_v1(uuid,text,integer) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- SECTION 2. THE AUDITED RE-ARM OF A TRANSPORT-QUARANTINED OUTBOX EVENT (see the header).
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.claim_runtime_events(integer,integer,uuid)') IS NULL
     OR to_regprocedure('voice_private.post_response_ordering_epoch_v1()') IS NULL THEN
    RAISE EXCEPTION '0230: 0019''s outbox and 0220''s ordering epoch must be in place';
  END IF;
END$$;

CREATE TABLE public.runtime_event_outbox_rearms (
  event_id uuid NOT NULL REFERENCES public.runtime_event_outbox (event_id) ON DELETE CASCADE,
  rearm_number integer NOT NULL CHECK (rearm_number >= 1),
  origin text NOT NULL CHECK (origin IN ('OPERATOR', 'AUTOMATIC')),
  automatic_number integer,
  command_id uuid UNIQUE,
  quarantined_attempts integer NOT NULL CHECK (quarantined_attempts >= 0),
  rearmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (event_id, rearm_number),
  -- An operator re-arm carries its command id; an automatic one its number, 1 - 5: the publisher's MAX_ATTEMPTS, reused.
  CONSTRAINT runtime_event_outbox_rearms_origin_shape_check CHECK (
    (origin = 'OPERATOR' AND command_id IS NOT NULL AND automatic_number IS NULL)
    OR (origin = 'AUTOMATIC' AND command_id IS NULL AND automatic_number BETWEEN 1 AND 5))
);
CREATE UNIQUE INDEX runtime_event_outbox_rearms_automatic ON public.runtime_event_outbox_rearms (event_id, automatic_number) WHERE origin = 'AUTOMATIC';
ALTER TABLE public.runtime_event_outbox_rearms OWNER TO postgres;
ALTER TABLE public.runtime_event_outbox_rearms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.runtime_event_outbox_rearms FROM PUBLIC, anon, authenticated, service_role;

-- The operator command. REARMED / ALREADY_REARMED (this command id already re-armed this event) / NOT_QUARANTINED /
-- NOT_TRANSPORT (an INVALID_EVENT poison: never re-armed); a command id reused for another event is refused (22023).
CREATE FUNCTION public.rearm_quarantined_runtime_event_v1(p_event_id uuid, p_command_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  o public.runtime_event_outbox;
  v_prior uuid;
  v_number integer;
BEGIN
  IF p_event_id IS NULL OR p_command_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_RUNTIME_EVENT_REARM' USING ERRCODE='22023';
  END IF;
  SELECT * INTO o FROM public.runtime_event_outbox x WHERE x.event_id = p_event_id FOR UPDATE;
  SELECT r.event_id INTO v_prior FROM public.runtime_event_outbox_rearms r WHERE r.command_id = p_command_id;
  IF FOUND THEN
    IF v_prior IS DISTINCT FROM p_event_id THEN
      RAISE EXCEPTION 'RUNTIME_EVENT_REARM_COMMAND_REUSED' USING ERRCODE='22023',
        DETAIL='A re-arm command id names exactly one event.';
    END IF;
    RETURN 'ALREADY_REARMED';
  END IF;
  IF o.event_id IS NULL OR o.status <> 'QUARANTINED' THEN RETURN 'NOT_QUARANTINED'; END IF;
  IF o.last_error_code IS DISTINCT FROM 'MAX_ATTEMPTS_EXCEEDED' THEN RETURN 'NOT_TRANSPORT'; END IF;
  SELECT COALESCE(max(r.rearm_number), 0) + 1 INTO v_number FROM public.runtime_event_outbox_rearms r WHERE r.event_id = p_event_id;
  INSERT INTO public.runtime_event_outbox_rearms (event_id, rearm_number, origin, command_id, quarantined_attempts)
  VALUES (p_event_id, v_number, 'OPERATOR', p_command_id, o.attempt_count);
  UPDATE public.runtime_event_outbox x
     SET status = 'RETRY', attempt_count = 0, next_attempt_at = CURRENT_TIMESTAMP, last_error_code = 'TRANSPORT_UNAVAILABLE',
         updated_at = CURRENT_TIMESTAMP
   WHERE x.event_id = p_event_id;
  RETURN 'REARMED';
END;$$;

-- The automatic re-arm: at most one batch (clamped like claim_runtime_events) of transport-quarantined events created since
-- 0220's ordering epoch, each below its 5th automatic re-arm, oldest first, skipping rows another caller holds. Returns
-- how many it re-armed.
CREATE FUNCTION public.rearm_transport_quarantined_runtime_events_v1(p_batch_size integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v record;
  v_number integer;
  v_automatic integer;
  v_rearmed integer := 0;
BEGIN
  FOR v IN
    SELECT o.event_id, o.attempt_count FROM public.runtime_event_outbox o
     WHERE o.status = 'QUARANTINED' AND o.last_error_code = 'MAX_ATTEMPTS_EXCEEDED'
       AND o.created_at >= voice_private.post_response_ordering_epoch_v1()
       AND NOT EXISTS (SELECT 1 FROM public.runtime_event_outbox_rearms r
                        WHERE r.event_id = o.event_id AND r.origin = 'AUTOMATIC' AND r.automatic_number >= 5)
     ORDER BY o.created_at, o.event_id
     FOR UPDATE OF o SKIP LOCKED
     LIMIT LEAST(GREATEST(COALESCE(p_batch_size, 1), 1), 100)
  LOOP
    SELECT COALESCE(max(r.rearm_number), 0) + 1, COALESCE(max(r.automatic_number) FILTER (WHERE r.origin = 'AUTOMATIC'), 0) + 1
      INTO v_number, v_automatic FROM public.runtime_event_outbox_rearms r WHERE r.event_id = v.event_id;
    IF v_automatic > 5 THEN CONTINUE; END IF;
    INSERT INTO public.runtime_event_outbox_rearms (event_id, rearm_number, origin, automatic_number, quarantined_attempts)
    VALUES (v.event_id, v_number, 'AUTOMATIC', v_automatic, v.attempt_count);
    UPDATE public.runtime_event_outbox x
       SET status = 'RETRY', attempt_count = 0, next_attempt_at = CURRENT_TIMESTAMP, last_error_code = 'TRANSPORT_UNAVAILABLE',
           updated_at = CURRENT_TIMESTAMP
     WHERE x.event_id = v.event_id;
    v_rearmed := v_rearmed + 1;
  END LOOP;
  RETURN v_rearmed;
END;$$;

ALTER FUNCTION public.rearm_quarantined_runtime_event_v1(uuid,uuid) OWNER TO postgres;
ALTER FUNCTION public.rearm_transport_quarantined_runtime_events_v1(integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.rearm_quarantined_runtime_event_v1(uuid,uuid), public.rearm_transport_quarantined_runtime_events_v1(integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rearm_quarantined_runtime_event_v1(uuid,uuid), public.rearm_transport_quarantined_runtime_events_v1(integer) TO service_role;

COMMIT;
