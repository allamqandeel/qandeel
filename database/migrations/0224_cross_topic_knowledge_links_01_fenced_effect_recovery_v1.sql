-- =====================================================================================================================
-- 0224 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13): FENCED, BOUNDED RECOVERY OF AN INTERRUPTED POST-RESPONSE EFFECT
-- (record §18.11.7 criterion 7 and §18.11.8 Q2; the Product Owner's decision of 2026-12-05: knowledge loss from a
-- recoverable infrastructure failure is not accepted, and the bounded recovery principle is approved. Candidate controlled
-- amendment rule C-16; it binds only on merge).
--
-- THE DEFECT (the evidence, the dispatcher at 7d6b2f56):
--   A delivery that dies (or whose provider / database round trip fails) after a durable claim leaves the effect CLAIMED.
--   The next delivery of the SAME execution finds it and quarantines the whole execution INDETERMINATE_EFFECT
--   (`effects.some(effect=>effect.state==='CLAIMED')`), so every effect after it is never produced: about two turns of
--   knowledge per fault in the model (§18.11.7). The 0022 ledger has no notion of WHICH delivery holds a claim, so a
--   re-claim was impossible without letting a stale delivery complete after a newer one took over.
--
-- THE FENCE (mirrors 0221's claim token, on the 0022 ledger itself - no new identity is invented):
--   * The owner of a RUNNING execution is its LATEST acquirer. 0022 / 0220's acquire (unchanged) already numbers every
--     delivery that joins a RUNNING execution: attempt_count + 1, under the execution row lock. That number is the epoch.
--   * A fenced claim records the claiming attempt (post_response_intelligence_effect_claims.claim_attempt).
--   * Every fenced command takes the caller's attempt and, under the execution row lock (the same lock acquire takes, so a
--     take-over and a stale command serialize), proceeds only while the execution is RUNNING, its attempt_count equals the
--     caller's attempt, and - for an effect-bound command - the effect is CLAIMED by exactly that attempt. A stale delivery
--     therefore cannot claim, complete, settle, finish or write once a newer delivery joined: it reads false / NO_OP /
--     OWNER_FENCED, exactly the "lost race" answers the dispatcher already handles.
--   * The 0022 / 0024 / 0029 / 0031 / 0033 / 0034 / 0035 / 0038 / 0061 / 0072 / 0152 / 0186 / 0213 / 0214 / 0223 commands are
--     NOT rewritten (their bodies, grants and pinned md5s stay byte-identical; every earlier verifier keeps running them). Each
--     fenced command is a thin wrapper that checks the fence and then runs the existing command in the same transaction.
--   * No bypass: a claim made through the fence can be completed - and its knowledge written - only inside a fenced
--     wrapper. Three guard triggers refuse otherwise (55000 POST_RESPONSE_EFFECT_FENCED): the CLAIMED -> COMPLETED update of a
--     fenced effect, the post-response Memory writer's attribution row (the MEMORY_WRITE knowledge), and the Reading
--     proposals recorded while a fenced CANDIDATE_PROVIDER claim is open. A wrapper tells them it holds the fence through one
--     transaction-local setting it sets only after the check.
--
-- THE BOUNDED RECOVERY:
--   * reclaim_post_response_intelligence_effect_v1: the current owner may take over a CLAIMED effect left by an earlier
--     attempt ONCE (recovered_from_attempt records it; 0 names a pre-0224 claim). A second interruption of the same effect
--     answers RECOVERY_EXHAUSTED and the dispatcher ends the execution QUARANTINED / INDETERMINATE_EFFECT at the stage
--     <EFFECT>_RECOVERY_EXHAUSTED - durable and observable (the CLAIMED row and its claims row stay), never silent. The 0022
--     outcome domain is not widened (0220's verifier pins it; the PROVIDER_BUDGET precedent carries an identity in the stage).
--     The provider-backed effects re-run their ONE provider request through the unchanged QIR-005 budget (its recovery slot,
--     at most one per interrupted provider effect) and AI-COST accounting (a new attempt row); HYPOTHESIS_PERSISTENCE is one
--     atomic database command (CLAIMED means it did not commit), so its re-run is free. A re-claimed CANDIDATE_PROVIDER's
--     earlier Reading proposals (0213 / 0214) belonged to the interrupted plan and are removed with the re-claim.
--   * recover_post_response_memory_write_v1 (A2): MEMORY_WRITE is never blindly replayed. The 0152 writer commits the Memory
--     and its attribution row (execution_id, FIRST_PERSON_CAPTURE) in ONE transaction, so the durable state decides:
--       attribution absent            -> NOT_COMMITTED: "not started" and "started, not committed" are the same durable state
--                                        (nothing of an uncommitted write survives); the effect is re-claimed once and the
--                                        writer runs again, re-checking the person's current state at ITS commit (0152's
--                                        SUPERSEDED_BY_LATER_COMMAND, EQUIVALENT_EXISTS, the command turn).
--       attribution present           -> the write committed; the effect is completed NOW, in this transaction, from the
--                                        Memory's CURRENT state, never from the interrupted run:
--                                        CURRENT     (ACTIVE, not expired, not ended)      -> FRESH_EVIDENCE_CREATED memory:<id>
--                                        FORGOTTEN   (DELETED)                             -> NO_FRESH_EVIDENCE
--                                        WITHDRAWN   (DISABLED)                            -> NO_FRESH_EVIDENCE
--                                        CORRECTED   (SUPERSEDED by a correction)          -> NO_FRESH_EVIDENCE
--                                        SUPERSEDED  (SUPERSEDED otherwise: restated)      -> NO_FRESH_EVIDENCE
--                                        ENDED       (the person ended it, 0172)           -> NO_FRESH_EVIDENCE
--                                        EXPIRED     (EXPIRED, past expiry, or not current)-> NO_FRESH_EVIDENCE
--                                        GONE        (the Memory row no longer exists)     -> NO_FRESH_EVIDENCE
--                                        so a recovered effect can never hand forgotten, withdrawn, corrected, superseded or
--                                        ended knowledge to Association as fresh Evidence. The disposition is durable.
--     The authority this needs already exists (0152 records the execution on the written Memory's attribution, atomically
--     with the Memory); 0224 adds no column to the writer's rows.
--
-- WHAT IS UNCHANGED: 0022's tables and every earlier function body; 0220's acquire, readiness and outcome CHECK; 0221;
-- 0222; 0223; the per-execution provider budget of four (QIR-005 v2) - the recovery slot is a separate, bounded allowance;
-- F-7; Same-SP (every knowledge writer is the existing one, at its own commit). Forward-only; no data is rewritten.
-- =====================================================================================================================
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.post_response_intelligence_effect_claims') IS NOT NULL
     OR to_regproc('public.post_response_owner_fence_v1') IS NOT NULL
     OR to_regproc('public.reclaim_post_response_intelligence_effect_v1') IS NOT NULL
     OR to_regproc('public.recover_post_response_memory_write_v1') IS NOT NULL THEN
    RAISE EXCEPTION '0224: none of its objects may exist before this migration';
  END IF;
  IF to_regprocedure('public.acquire_post_response_intelligence_execution_v1(uuid,uuid,uuid,uuid,uuid,text,text,text)') IS NULL
     OR to_regprocedure('public.complete_post_response_personal_capture_v4(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[])') IS NULL
     OR to_regprocedure('public.background_record_memory_v1(uuid,uuid,text,text,double precision,double precision,timestamp with time zone)') IS NULL
     OR to_regprocedure('public.propose_post_response_reading_retrieval_keys_v1(uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION '0224: the ledger, capture, Memory writer and proposal commands it fences must exist';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE CLAIM FENCE: which attempt holds a fenced claim, and whether its one recovery was used.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE public.post_response_intelligence_effect_claims (
  execution_id uuid NOT NULL,
  effect_key text NOT NULL,
  claim_attempt integer NOT NULL,
  recovered_from_attempt integer,
  recovery_disposition text,
  claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  recovered_at timestamptz,
  CONSTRAINT post_response_intelligence_effect_claims_pk PRIMARY KEY (execution_id, effect_key),
  CONSTRAINT post_response_intelligence_effect_claims_effect_fk FOREIGN KEY (execution_id, effect_key)
    REFERENCES public.post_response_intelligence_effects (execution_id, effect_key) ON DELETE CASCADE,
  CONSTRAINT post_response_intelligence_effect_claims_key_check CHECK (effect_key IN
    ('MEMORY_WRITE','INTENT_PROVIDER','CANDIDATE_PROVIDER','ASSOCIATION_PROVIDER','HYPOTHESIS_PERSISTENCE','UNDERSTANDING_CAPTURE_PROVIDER')),
  CONSTRAINT post_response_intelligence_effect_claims_attempt_check CHECK (claim_attempt BETWEEN 1 AND 5),
  -- 0 names a claim made before 0224 (no recorded attempt); a recovery always moves to a LATER attempt.
  CONSTRAINT post_response_intelligence_effect_claims_recovery_check CHECK (
    (recovered_from_attempt IS NULL AND recovered_at IS NULL AND recovery_disposition IS NULL)
    OR (recovered_from_attempt BETWEEN 0 AND 4 AND recovered_from_attempt < claim_attempt AND recovered_at IS NOT NULL
        AND recovery_disposition IS NOT NULL)),
  CONSTRAINT post_response_intelligence_effect_claims_disposition_check CHECK (recovery_disposition IS NULL OR (
    (effect_key = 'MEMORY_WRITE' AND recovery_disposition IN
      ('NOT_COMMITTED','CURRENT','FORGOTTEN','WITHDRAWN','CORRECTED','SUPERSEDED','ENDED','EXPIRED','GONE'))
    OR (effect_key <> 'MEMORY_WRITE' AND recovery_disposition = 'RECLAIMED')))
);
ALTER TABLE public.post_response_intelligence_effect_claims OWNER TO postgres;
ALTER TABLE public.post_response_intelligence_effect_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.post_response_intelligence_effect_claims FROM PUBLIC, anon, authenticated, service_role;
-- The account erasure deletes the account's effects (0130), which cascades here.
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
  ('post_response_intelligence_effect_claims', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE FENCE CHECK (internal: no role executes it). Locks the execution row - the lock acquire takes - and answers whether
--    the caller's attempt is the current owner (and, with an effect, holds that effect's CLAIMED claim). The wrapper that
--    asked then ENTERS (sets the transaction-local owner setting the guards read), runs the existing command and LEAVES
--    (clears it), so the setting exists exactly for the duration of the one fenced command.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.post_response_owner_fence_v1(p_execution_id uuid, p_attempt integer, p_effect_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_state text; v_attempt integer;
BEGIN
  IF p_execution_id IS NULL OR p_attempt IS NULL THEN RETURN false; END IF;
  SELECT e.state, e.attempt_count INTO v_state, v_attempt FROM public.post_response_intelligence_executions e
   WHERE e.id = p_execution_id FOR UPDATE;
  IF NOT FOUND OR v_state <> 'RUNNING' OR v_attempt IS DISTINCT FROM p_attempt THEN RETURN false; END IF;
  IF p_effect_key IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.post_response_intelligence_effects f
         JOIN public.post_response_intelligence_effect_claims c ON c.execution_id = f.execution_id AND c.effect_key = f.effect_key
        WHERE f.execution_id = p_execution_id AND f.effect_key = p_effect_key AND f.state = 'CLAIMED' AND c.claim_attempt = p_attempt) THEN
    RETURN false;
  END IF;
  RETURN true;
END;$$;

-- The value a wrapper sets once its fence check passed; the guard triggers compare against it.
CREATE FUNCTION public.post_response_owner_token_v1(p_execution_id uuid, p_attempt integer)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT p_execution_id::text || ':' || p_attempt::text $$;
CREATE FUNCTION public.post_response_owner_enter_v1(p_execution_id uuid, p_attempt integer)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  SELECT set_config('qandeel.post_response_owner', public.post_response_owner_token_v1(p_execution_id, p_attempt), true) $$;
CREATE FUNCTION public.post_response_owner_leave_v1()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT set_config('qandeel.post_response_owner', '', true) $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE GUARDS: no completion, no MEMORY_WRITE knowledge and no Reading proposal of a FENCED claim outside a fenced wrapper.
--    A claim made without the fence (a pre-0224 claim, the managed commands' own transient claims) has no claims row and is
--    untouched.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.post_response_fenced_completion_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_attempt integer;
BEGIN
  SELECT c.claim_attempt INTO v_attempt FROM public.post_response_intelligence_effect_claims c
   WHERE c.execution_id = OLD.execution_id AND c.effect_key = OLD.effect_key;
  IF FOUND AND current_setting('qandeel.post_response_owner', true)
               IS DISTINCT FROM public.post_response_owner_token_v1(OLD.execution_id, v_attempt) THEN
    RAISE EXCEPTION 'POST_RESPONSE_EFFECT_FENCED' USING ERRCODE='55000',
      DETAIL='A fenced claim is completed only by the attempt that holds it, inside a fenced command.';
  END IF;
  RETURN NEW;
END;$$;
CREATE FUNCTION public.post_response_fenced_write_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_attempt integer;
BEGIN
  SELECT c.claim_attempt INTO v_attempt FROM public.post_response_intelligence_effect_claims c
   WHERE c.execution_id = NEW.execution_id AND c.effect_key = TG_ARGV[0];
  IF FOUND AND current_setting('qandeel.post_response_owner', true)
               IS DISTINCT FROM public.post_response_owner_token_v1(NEW.execution_id, v_attempt) THEN
    RAISE EXCEPTION 'POST_RESPONSE_EFFECT_FENCED' USING ERRCODE='55000',
      DETAIL='The knowledge of a fenced claim is written only by the attempt that holds it, inside a fenced command.';
  END IF;
  RETURN NEW;
END;$$;
CREATE TRIGGER post_response_intelligence_effects_fenced_completion
  BEFORE UPDATE ON public.post_response_intelligence_effects
  FOR EACH ROW WHEN (OLD.state = 'CLAIMED') EXECUTE FUNCTION public.post_response_fenced_completion_guard_v1();
CREATE TRIGGER memory_subject_attributions_fenced_memory_write
  BEFORE INSERT ON public.memory_subject_attributions
  FOR EACH ROW WHEN (NEW.basis = 'FIRST_PERSON_CAPTURE' AND NEW.execution_id IS NOT NULL)
  EXECUTE FUNCTION public.post_response_fenced_write_guard_v1('MEMORY_WRITE');
CREATE TRIGGER hypothesis_reading_relationship_proposals_fenced
  BEFORE INSERT OR UPDATE ON public.hypothesis_reading_relationship_proposals
  FOR EACH ROW EXECUTE FUNCTION public.post_response_fenced_write_guard_v1('CANDIDATE_PROVIDER');
CREATE TRIGGER reading_retrieval_key_proposals_fenced
  BEFORE INSERT OR UPDATE ON public.reading_retrieval_key_proposals
  FOR EACH ROW EXECUTE FUNCTION public.post_response_fenced_write_guard_v1('CANDIDATE_PROVIDER');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE FENCED CLAIM, THE BOUNDED RE-CLAIM AND THE MEMORY_WRITE RECOVERY.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.claim_post_response_intelligence_effect_v2(p_execution_id uuid, p_effect_key text, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF p_effect_key IS NULL OR p_effect_key NOT IN
     ('MEMORY_WRITE','INTENT_PROVIDER','CANDIDATE_PROVIDER','ASSOCIATION_PROVIDER','HYPOTHESIS_PERSISTENCE','UNDERSTANDING_CAPTURE_PROVIDER') THEN
    -- The managed effects keep 0034 / 0035 / 0061's refusals; anything else is not an effect.
    RETURN public.claim_post_response_intelligence_effect_v1(p_execution_id, p_effect_key);
  END IF;
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN false; END IF;
  IF NOT public.claim_post_response_intelligence_effect_v1(p_execution_id, p_effect_key) THEN RETURN false; END IF;
  INSERT INTO public.post_response_intelligence_effect_claims (execution_id, effect_key, claim_attempt)
  VALUES (p_execution_id, p_effect_key, p_attempt);
  RETURN true;
END;$$;

-- RECLAIMED: the caller now holds the effect (taken over once, or already its own). RECOVERY_EXHAUSTED: the one recovery
-- was used and the effect was interrupted again. NOT_CLAIMED: no CLAIMED effect to take over. FENCED: the caller is not the
-- current owner of a RUNNING execution.
CREATE FUNCTION public.reclaim_post_response_intelligence_effect_v1(p_execution_id uuid, p_effect_key text, p_attempt integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_state text; v_claim public.post_response_intelligence_effect_claims;
BEGIN
  IF p_effect_key IS NULL OR p_effect_key NOT IN
     ('INTENT_PROVIDER','CANDIDATE_PROVIDER','ASSOCIATION_PROVIDER','HYPOTHESIS_PERSISTENCE','UNDERSTANDING_CAPTURE_PROVIDER') THEN
    RAISE EXCEPTION 'EFFECT_NOT_RECLAIMABLE' USING ERRCODE='22023',
      DETAIL='MEMORY_WRITE is recovered from its durable outcome (recover_post_response_memory_write_v1); a managed effect never holds a claim.';
  END IF;
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN 'FENCED'; END IF;
  SELECT f.state INTO v_state FROM public.post_response_intelligence_effects f
   WHERE f.execution_id = p_execution_id AND f.effect_key = p_effect_key FOR UPDATE;
  IF NOT FOUND OR v_state <> 'CLAIMED' THEN RETURN 'NOT_CLAIMED'; END IF;
  SELECT * INTO v_claim FROM public.post_response_intelligence_effect_claims c
   WHERE c.execution_id = p_execution_id AND c.effect_key = p_effect_key FOR UPDATE;
  IF FOUND AND v_claim.claim_attempt = p_attempt THEN RETURN 'RECLAIMED'; END IF;
  IF FOUND AND v_claim.recovered_from_attempt IS NOT NULL THEN RETURN 'RECOVERY_EXHAUSTED'; END IF;
  INSERT INTO public.post_response_intelligence_effect_claims
    (execution_id, effect_key, claim_attempt, recovered_from_attempt, recovery_disposition, recovered_at)
  VALUES (p_execution_id, p_effect_key, p_attempt, COALESCE(v_claim.claim_attempt, 0), 'RECLAIMED', clock_timestamp())
  ON CONFLICT (execution_id, effect_key) DO UPDATE
    SET claim_attempt = EXCLUDED.claim_attempt, recovered_from_attempt = EXCLUDED.recovered_from_attempt,
        recovery_disposition = EXCLUDED.recovery_disposition, recovered_at = EXCLUDED.recovered_at;
  IF p_effect_key = 'CANDIDATE_PROVIDER' THEN
    -- The interrupted plan's proposals name candidates that will never be persisted; the re-run proposes its own.
    DELETE FROM public.hypothesis_reading_relationship_proposals p WHERE p.execution_id = p_execution_id;
    DELETE FROM public.reading_retrieval_key_proposals p WHERE p.execution_id = p_execution_id;
  END IF;
  RETURN 'RECLAIMED';
END;$$;

-- A committed post-response Memory's CURRENT standing (internal).
CREATE FUNCTION public.post_response_memory_recovery_disposition_v1(p_user_id uuid, p_memory_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.memories; v_ended timestamptz;
BEGIN
  SELECT * INTO m FROM public.memories x WHERE x.id = p_memory_id AND x.user_id = p_user_id;
  IF NOT FOUND THEN RETURN 'GONE'; END IF;
  IF m.status = 'DELETED' THEN RETURN 'FORGOTTEN'; END IF;
  IF m.status = 'DISABLED' THEN RETURN 'WITHDRAWN'; END IF;
  IF m.status = 'SUPERSEDED' THEN
    IF EXISTS (SELECT 1 FROM public.memory_equivalence_dispositions d
                WHERE d.memory_id = p_memory_id AND d.user_id = p_user_id AND d.disposition = 'CORRECTED')
       OR EXISTS (SELECT 1 FROM public.memory_control_commands c
                   WHERE c.user_id = p_user_id AND c.target_memory_id = p_memory_id AND c.outcome IN ('CORRECTED','CORRECTED_TO_EXISTING')) THEN
      RETURN 'CORRECTED';
    END IF;
    RETURN 'SUPERSEDED';
  END IF;
  SELECT r.ended_at INTO v_ended FROM public.memory_retrieval_profiles r WHERE r.memory_id = p_memory_id;
  IF v_ended IS NOT NULL THEN RETURN 'ENDED'; END IF;
  IF m.status <> 'ACTIVE' OR (m.expires_at IS NOT NULL AND m.expires_at <= CURRENT_TIMESTAMP) THEN RETURN 'EXPIRED'; END IF;
  RETURN 'CURRENT';
END;$$;

-- outcome: COMPLETED (the effect was completed here from the durable outcome; result_reference set only for CURRENT),
-- RECLAIMED (nothing committed: the caller holds the effect and runs the writer again), RECOVERY_EXHAUSTED, NOT_CLAIMED,
-- FENCED. disposition: the durable decision recorded on the claims row.
CREATE FUNCTION public.recover_post_response_memory_write_v1(p_execution_id uuid, p_attempt integer)
RETURNS TABLE(outcome text, result_reference text, disposition text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid; v_state text; v_claim public.post_response_intelligence_effect_claims; v_memory uuid; v_disposition text; v_found boolean; v_from integer;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN
    RETURN QUERY SELECT 'FENCED'::text, NULL::text, NULL::text; RETURN;
  END IF;
  SELECT e.user_id INTO v_user FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id;
  SELECT f.state INTO v_state FROM public.post_response_intelligence_effects f
   WHERE f.execution_id = p_execution_id AND f.effect_key = 'MEMORY_WRITE' FOR UPDATE;
  IF NOT FOUND OR v_state <> 'CLAIMED' THEN
    RETURN QUERY SELECT 'NOT_CLAIMED'::text, NULL::text, NULL::text; RETURN;
  END IF;
  SELECT * INTO v_claim FROM public.post_response_intelligence_effect_claims c
   WHERE c.execution_id = p_execution_id AND c.effect_key = 'MEMORY_WRITE' FOR UPDATE;
  v_found := FOUND;
  SELECT a.memory_id INTO v_memory FROM public.memory_subject_attributions a
   WHERE a.execution_id = p_execution_id AND a.user_id = v_user AND a.basis = 'FIRST_PERSON_CAPTURE';
  IF v_memory IS NULL THEN
    IF v_found AND v_claim.claim_attempt = p_attempt THEN
      RETURN QUERY SELECT 'RECLAIMED'::text, NULL::text, v_claim.recovery_disposition; RETURN;
    END IF;
    IF v_found AND v_claim.recovered_from_attempt IS NOT NULL THEN
      RETURN QUERY SELECT 'RECOVERY_EXHAUSTED'::text, NULL::text, v_claim.recovery_disposition; RETURN;
    END IF;
    v_disposition := 'NOT_COMMITTED';
  ELSE
    -- Committed: decided from durable state alone, so even a second interruption completes here (nothing re-runs).
    v_disposition := public.post_response_memory_recovery_disposition_v1(v_user, v_memory);
  END IF;
  -- The interrupted attempt (kept from an earlier recovery; 0 for a pre-0224 claim). The caller's own claim (an attempt
  -- reconciling its own committed write) is not a recovery and records none.
  v_from := CASE WHEN v_found AND v_claim.recovered_from_attempt IS NOT NULL THEN v_claim.recovered_from_attempt
                 WHEN v_found THEN v_claim.claim_attempt ELSE 0 END;
  IF NOT (v_found AND v_claim.claim_attempt = p_attempt AND v_claim.recovered_from_attempt IS NULL) THEN
    INSERT INTO public.post_response_intelligence_effect_claims
      (execution_id, effect_key, claim_attempt, recovered_from_attempt, recovery_disposition, recovered_at)
    VALUES (p_execution_id, 'MEMORY_WRITE', p_attempt, v_from, v_disposition, clock_timestamp())
    ON CONFLICT (execution_id, effect_key) DO UPDATE
      SET claim_attempt = EXCLUDED.claim_attempt, recovered_from_attempt = EXCLUDED.recovered_from_attempt,
          recovery_disposition = EXCLUDED.recovery_disposition, recovered_at = EXCLUDED.recovered_at;
  END IF;
  IF v_memory IS NULL THEN
    RETURN QUERY SELECT 'RECLAIMED'::text, NULL::text, v_disposition; RETURN;
  END IF;
  -- Only a CURRENT Memory is fresh Evidence; any other standing completes with none (0024's two typed results).
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  IF NOT public.complete_post_response_memory_write_effect_v1(p_execution_id,
       CASE WHEN v_disposition = 'CURRENT' THEN 'FRESH_EVIDENCE_CREATED' ELSE 'NO_FRESH_EVIDENCE' END,
       CASE WHEN v_disposition = 'CURRENT' THEN 'memory:' || v_memory::text END) THEN
    RAISE EXCEPTION 'MEMORY_WRITE_RECOVERY_INCONSISTENT' USING ERRCODE='55000';
  END IF;
  PERFORM public.post_response_owner_leave_v1();
  RETURN QUERY SELECT 'COMPLETED'::text, CASE WHEN v_disposition = 'CURRENT' THEN 'memory:' || v_memory::text END, v_disposition;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE FENCED COMMANDS: the existing command, run only by the current owner (and, for an effect-bound command, only by
--    the attempt holding the claim). A fenced-out caller gets the existing "lost" answer: false, NO_OP, OWNER_FENCED, or -
--    for the one command whose answer is a typed document - the exception POST_RESPONSE_OWNER_FENCED (55000).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.list_post_response_intelligence_effects_v2(p_execution_id uuid)
RETURNS TABLE(execution_id uuid, effect_key text, state text, claimed_at timestamptz, completed_at timestamptz, result_code text,
              result_reference text, result_payload jsonb, claim_attempt integer, recovered_from_attempt integer, recovery_disposition text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT f.execution_id, f.effect_key, f.state, f.claimed_at, f.completed_at, f.result_code, f.result_reference, f.result_payload,
         c.claim_attempt, c.recovered_from_attempt, c.recovery_disposition
    FROM public.post_response_intelligence_effects f
    LEFT JOIN public.post_response_intelligence_effect_claims c ON c.execution_id = f.execution_id AND c.effect_key = f.effect_key
   WHERE f.execution_id = p_execution_id ORDER BY f.effect_key
$$;

CREATE FUNCTION public.finish_post_response_intelligence_execution_v2(p_execution_id uuid, p_state text, p_outcome_code text, p_stage text, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN false; END IF;
  RETURN public.finish_post_response_intelligence_execution_v1(p_execution_id, p_state, p_outcome_code, p_stage);
END;$$;

CREATE FUNCTION public.complete_post_response_memory_write_effect_v2(p_execution_id uuid, p_result_code text, p_result_reference text, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'MEMORY_WRITE') THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.complete_post_response_memory_write_effect_v1(p_execution_id, p_result_code, p_result_reference);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.complete_post_response_intent_provider_effect_v2(p_execution_id uuid, p_result_code text, p_result_payload jsonb, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'INTENT_PROVIDER') THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.complete_post_response_intent_provider_effect_v1(p_execution_id, p_result_code, p_result_payload);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.complete_post_response_association_provider_effect_v2(p_execution_id uuid, p_result_code text, p_result_payload jsonb, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'ASSOCIATION_PROVIDER') THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.complete_post_response_association_provider_effect_v1(p_execution_id, p_result_code, p_result_payload);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.complete_post_response_candidate_provider_effect_v2(p_execution_id uuid, p_result_code text, p_result_payload jsonb, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'CANDIDATE_PROVIDER') THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.complete_post_response_candidate_provider_effect_v1(p_execution_id, p_result_code, p_result_payload);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.propose_post_response_reading_relationships_v2(p_execution_id uuid, p_relationships jsonb, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'CANDIDATE_PROVIDER') THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.propose_post_response_reading_relationships_v1(p_execution_id, p_relationships);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.propose_post_response_reading_retrieval_keys_v2(p_execution_id uuid, p_proposal jsonb, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'CANDIDATE_PROVIDER') THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.propose_post_response_reading_retrieval_keys_v1(p_execution_id, p_proposal);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.complete_post_response_grounded_candidates_v2(p_execution_id uuid, p_result_code text, p_result_payload jsonb, p_subject_grounding jsonb, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'CANDIDATE_PROVIDER') THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.complete_post_response_grounded_candidates_v1(p_execution_id, p_result_code, p_result_payload, p_subject_grounding);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.persist_post_response_hypothesis_generation_v2(p_execution_id uuid, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'HYPOTHESIS_PERSISTENCE') THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.persist_post_response_hypothesis_generation_v1(p_execution_id);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.complete_post_response_personal_capture_v5(
  p_execution_id uuid, p_memory_ids uuid[], p_types text[], p_contents text[], p_importances double precision[],
  p_expires_at timestamptz[], p_slots text[], p_temporals text[], p_subjects text[], p_person_names text[], p_person_relations text[],
  p_index_memory_ids uuid[], p_index_slots text[], p_index_temporals text[], p_term_memory_ids uuid[], p_terms text[],
  p_reaffirmed_memory_ids uuid[], p_ended_memory_ids uuid[], p_forget_memory_ids uuid[],
  p_correct_memory_ids uuid[], p_correct_new_ids uuid[], p_correct_types text[], p_correct_contents text[],
  p_correct_importances double precision[], p_correct_slots text[], p_correct_temporals text[], p_confirmed_memory_ids uuid[],
  p_attempt integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result text;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'UNDERSTANDING_CAPTURE_PROVIDER') THEN RETURN 'NO_OP'; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.complete_post_response_personal_capture_v4(p_execution_id, p_memory_ids, p_types, p_contents, p_importances,
    p_expires_at, p_slots, p_temporals, p_subjects, p_person_names, p_person_relations, p_index_memory_ids, p_index_slots,
    p_index_temporals, p_term_memory_ids, p_terms, p_reaffirmed_memory_ids, p_ended_memory_ids, p_forget_memory_ids,
    p_correct_memory_ids, p_correct_new_ids, p_correct_types, p_correct_contents, p_correct_importances, p_correct_slots,
    p_correct_temporals, p_confirmed_memory_ids);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

-- The managed commands hold no claim across transactions; only the execution-level owner check applies.
CREATE FUNCTION public.execute_post_response_hypothesis_update_batch_v2(p_execution_id uuid, p_invocation_ids jsonb, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.execute_post_response_hypothesis_update_batch_v1(p_execution_id, p_invocation_ids);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.execute_post_response_confidence_batch_v2(p_execution_id uuid, p_attempt integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result text;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN 'NO_OP'; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.execute_post_response_confidence_batch_v1(p_execution_id);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.complete_post_response_him_brain_context_materialization_v2(p_execution_id uuid, p_result_code text, p_result_payload jsonb, p_attempt integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result text;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN 'NO_OP'; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.complete_post_response_him_brain_context_materialization_v1(p_execution_id, p_result_code, p_result_payload);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

CREATE FUNCTION public.sync_post_response_information_gaps_v2(p_execution_id uuid, p_attempt integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result jsonb;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN
    RAISE EXCEPTION 'POST_RESPONSE_OWNER_FENCED' USING ERRCODE='55000';
  END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.sync_post_response_information_gaps_v1(p_execution_id);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

-- The post-response Memory writer, fenced: the RUNNING execution of the source turn, MEMORY_WRITE held by the caller's attempt.
CREATE FUNCTION public.background_record_memory_v2(
  p_source_turn_id uuid, p_memory_id uuid, p_type text, p_content text,
  p_confidence double precision, p_importance double precision, p_expires_at timestamptz, p_attempt integer
) RETURNS TABLE(outcome text, memory_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_execution uuid;
BEGIN
  SELECT e.id INTO v_execution FROM public.post_response_intelligence_executions e
   WHERE e.source_turn_id = p_source_turn_id AND e.state = 'RUNNING';
  IF NOT FOUND OR NOT public.post_response_owner_fence_v1(v_execution, p_attempt, 'MEMORY_WRITE') THEN
    RETURN QUERY SELECT 'OWNER_FENCED'::text, NULL::uuid; RETURN;
  END IF;
  PERFORM public.post_response_owner_enter_v1(v_execution, p_attempt);
  RETURN QUERY SELECT r.outcome, r.memory_id
    FROM public.background_record_memory_v1(p_source_turn_id, p_memory_id, p_type, p_content, p_confidence, p_importance, p_expires_at) r;
  PERFORM public.post_response_owner_leave_v1();
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. OWNERSHIP AND GRANTS: owner postgres; the fence internals execute for no role; the commands for service_role only.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.post_response_owner_fence_v1(uuid,integer,text)',
    'public.post_response_owner_token_v1(uuid,integer)',
    'public.post_response_owner_enter_v1(uuid,integer)',
    'public.post_response_owner_leave_v1()',
    'public.post_response_fenced_completion_guard_v1()',
    'public.post_response_fenced_write_guard_v1()',
    'public.post_response_memory_recovery_disposition_v1(uuid,uuid)',
    'public.claim_post_response_intelligence_effect_v2(uuid,text,integer)',
    'public.reclaim_post_response_intelligence_effect_v1(uuid,text,integer)',
    'public.recover_post_response_memory_write_v1(uuid,integer)',
    'public.list_post_response_intelligence_effects_v2(uuid)',
    'public.finish_post_response_intelligence_execution_v2(uuid,text,text,text,integer)',
    'public.complete_post_response_memory_write_effect_v2(uuid,text,text,integer)',
    'public.complete_post_response_intent_provider_effect_v2(uuid,text,jsonb,integer)',
    'public.complete_post_response_association_provider_effect_v2(uuid,text,jsonb,integer)',
    'public.complete_post_response_candidate_provider_effect_v2(uuid,text,jsonb,integer)',
    'public.propose_post_response_reading_relationships_v2(uuid,jsonb,integer)',
    'public.propose_post_response_reading_retrieval_keys_v2(uuid,jsonb,integer)',
    'public.complete_post_response_grounded_candidates_v2(uuid,text,jsonb,jsonb,integer)',
    'public.persist_post_response_hypothesis_generation_v2(uuid,integer)',
    'public.complete_post_response_personal_capture_v5(uuid,uuid[],text[],text[],double precision[],timestamptz[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[],integer)',
    'public.execute_post_response_hypothesis_update_batch_v2(uuid,jsonb,integer)',
    'public.execute_post_response_confidence_batch_v2(uuid,integer)',
    'public.complete_post_response_him_brain_context_materialization_v2(uuid,text,jsonb,integer)',
    'public.sync_post_response_information_gaps_v2(uuid,integer)',
    'public.background_record_memory_v2(uuid,uuid,text,text,double precision,double precision,timestamptz,integer)'
  ] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'public.claim_post_response_intelligence_effect_v2(uuid,text,integer)',
    'public.reclaim_post_response_intelligence_effect_v1(uuid,text,integer)',
    'public.recover_post_response_memory_write_v1(uuid,integer)',
    'public.list_post_response_intelligence_effects_v2(uuid)',
    'public.finish_post_response_intelligence_execution_v2(uuid,text,text,text,integer)',
    'public.complete_post_response_memory_write_effect_v2(uuid,text,text,integer)',
    'public.complete_post_response_intent_provider_effect_v2(uuid,text,jsonb,integer)',
    'public.complete_post_response_association_provider_effect_v2(uuid,text,jsonb,integer)',
    'public.complete_post_response_candidate_provider_effect_v2(uuid,text,jsonb,integer)',
    'public.propose_post_response_reading_relationships_v2(uuid,jsonb,integer)',
    'public.propose_post_response_reading_retrieval_keys_v2(uuid,jsonb,integer)',
    'public.complete_post_response_grounded_candidates_v2(uuid,text,jsonb,jsonb,integer)',
    'public.persist_post_response_hypothesis_generation_v2(uuid,integer)',
    'public.complete_post_response_personal_capture_v5(uuid,uuid[],text[],text[],double precision[],timestamptz[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[],integer)',
    'public.execute_post_response_hypothesis_update_batch_v2(uuid,jsonb,integer)',
    'public.execute_post_response_confidence_batch_v2(uuid,integer)',
    'public.complete_post_response_him_brain_context_materialization_v2(uuid,text,jsonb,integer)',
    'public.sync_post_response_information_gaps_v2(uuid,integer)',
    'public.background_record_memory_v2(uuid,uuid,text,text,double precision,double precision,timestamptz,integer)'
  ] LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END$$;

COMMIT;
