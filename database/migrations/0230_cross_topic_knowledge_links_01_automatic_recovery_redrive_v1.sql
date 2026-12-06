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

COMMIT;
