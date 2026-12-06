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
--   * The fenced execution (review F2): the application acquires through acquire_post_response_intelligence_execution_v2,
--     which runs 0022 / 0220's acquire unchanged and marks the execution FENCED. From then on NOTHING changes the execution's
--     state / stage / outcome, inserts or updates one of its effects, writes its MEMORY_WRITE attribution or its Reading
--     proposals unless the current owner (attempt = attempt_count) holds the fence inside a fenced command: the unchanged v1
--     surface (claim, completions, finish, managed commands, the Memory writer) answers 55000 POST_RESPONSE_EXECUTION_FENCED /
--     POST_RESPONSE_EFFECT_FENCED for a fenced execution. The v1 grants are deliberately KEPT: an execution acquired through
--     v1 (every earlier verifier, and an old-code instance during a rolling deploy) is unfenced and behaves exactly as before
--     0224, except that a claim made through claim_v2 keeps its own claim-holder guard. A wrapper tells the guards it holds the
--     fence through one transaction-local setting it sets only after the check. Rolling deploy: once a new-code instance has
--     acquired an execution, an old-code instance that joins it is fenced out of every write (its v1 calls raise 55000, its
--     delivery is not acknowledged and is redelivered); it can consume a delivery attempt but cannot complete, finish or
--     write anything. Before that, old code works on its own unfenced executions with the pre-0224 semantics.
--   * Scope of the guards: they stop honest stale code. The owner token is a custom GUC; a hostile service_role session on a
--     direct SQL connection can set it (one PostgREST request is one transaction and cannot). The epoch saturates with
--     0022's attempt cap (LEAST(attempt_count + 1, 5)): deliveries at and beyond the fifth share attempt 5, so the fence
--     cannot tell them apart and the dispatcher ends an interrupted execution at attempt 5 instead of recovering (C-16).
--   * Deliberately unfenced (review F9; each is idempotent, re-derives its rows only from committed facts, and writes no
--     effect row and no execution state, so a stale caller produces exactly what the owner would): the 0220 withdrawn-
--     evidence maintenance (background_reevaluate_withdrawn_hypothesis_evidence_v2, run once per ALLOW execution before any
--     effect), the 0072 subject-grounding universe build, and the body of the Information Gap synchronization (0038's "ONE
--     idempotent" command, entered through QIR-006's stable v1 entry point - 0063 made v1 a pure delegation to the
--     one implementation and fixed the application entry point; it writes Information Gaps and Questions only, none of
--     the rows the fence guards, so it is called unchanged on a fenced execution).
--
-- THE BOUNDED RECOVERY:
--   * Only a GENUINE interruption reaches it (review F1): the process died or stalled, the provider timed out or was
--     unavailable, the database round trip was lost. A typed deterministic failure (a provider's INVALID_STRUCTURED_OUTPUT or
--     PROVIDER_ERROR, a 22023 refusal, any non-transient database answer) quarantines the execution at once at the effect's
--     own stage, with no second request - the dispatcher decides it from the typed errors alone, never from message text.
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
--                                        Memory's CURRENT standing as the ONE canonical engine states it
--                                        (personal_evidence_standing_v1, 0151 / 0152 / 0186 / 0213 - review F6: no second
--                                        standing engine), never from the interrupted run:
--                                        CURRENT, not ended                               -> FRESH_EVIDENCE_CREATED memory:<id>
--                                        CURRENT but ENDED (see below)                    -> NO_FRESH_EVIDENCE (disposition ENDED)
--                                        WITHDRAWN / CORRECTED / LAPSED / NOT_SELF /
--                                        UNATTRIBUTED / OTHER                             -> NO_FRESH_EVIDENCE
--                                        so a recovered effect can never hand forgotten, withdrawn, corrected, superseded,
--                                        lapsed or ended knowledge to Association as fresh Evidence. ENDED (review R2-PO1):
--                                        the Product Owner's requirement lists "ended" among what a recovery must never
--                                        resurrect, so the recovery applies ONE conservative rule on top of the one engine -
--                                        fresh only when the standing is CURRENT AND the Memory is not ended, the ended state
--                                        read from its canonical source (0172's memory_retrieval_profiles.ended_at, set only by
--                                        the person's explicit ending). The standing engine is not re-implemented and still
--                                        calls an ended fact CURRENT for every other reader; relaxing the recovery to that
--                                        (ENDED as fresh evidence) is a Product Owner question. The disposition is durable.
--   * redrive_post_response_recovery_v1 (review F3, the PO's "observable AND recoverable"): an execution that ended at
--     <EFFECT>_RECOVERY_EXHAUSTED is not silent terminal loss. A service_role operator command, idempotent by its command id
--     and audited (post_response_intelligence_recovery_redrives), grants exactly ONE further bounded recovery of that effect
--     per call. The command itself changes NO execution state (review R2-M1, liveness): it records a durable re-drive
--     request and re-arms the turn's outbox event so the existing publisher redelivers it. The request is honoured ONLY by
--     the fenced acquire of that redelivery: under the execution row lock it clears that effect's used recovery (the audit
--     row keeps it), reopens the execution (RUNNING, stage RECOVERY_REDRIVEN) and then runs 0022 / 0220's acquire, which
--     bumps the epoch exactly as for any joining delivery (so the attempt that ended the execution can never act in the
--     reopened window - review R2-N3). Until then the execution stays QUARANTINED, i.e. terminal for 0220's predecessor
--     rule, so a re-drive whose event is never delivered (the publisher quarantines it at its MAX_ATTEMPTS, or Redis stays
--     down) can never stall the person's later turns; the un-honoured request stays visible (honoured_at IS NULL) beside the
--     QUARANTINED outbox row. Every guarantee stays: the fence (the honouring delivery is a new attempt), the standing
--     re-check (MEMORY_WRITE), the QIR-005 recovery slot and AI-COST row of the one re-run request, and the epoch ceiling
--     (refused when the honouring delivery would reach attempt 5). One request is pending per execution at a time.
--     A re-driven turn runs after any later turn of the person that completed meanwhile (an operator's decision); its
--     knowledge writes stay ordered by the writers' own guards (0152's SUPERSEDED_BY_LATER_COMMAND, the standing re-check). Each re-drive
--     costs one delivery attempt and is refused at attempt 4, and an exhaustion happens at attempt 2 at the earliest, so one
--     execution is re-driven at most twice in its life; its provider-request ceiling is the four slots + the four automatic
--     recovery slots + one per audited re-drive. There is no automatic re-drive (on provider health or otherwise): that is
--     a Product Owner question.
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
      -- NOT_COMMITTED, or the canonical standing of the committed Memory (personal_evidence_standing_v1's vocabulary), or
      -- ENDED: standing CURRENT but ended by the person, which the recovery never hands out as fresh (review R2-PO1).
      ('NOT_COMMITTED','CURRENT','WITHDRAWN','CORRECTED','LAPSED','NOT_SELF','UNATTRIBUTED','OTHER','ENDED'))
    OR (effect_key <> 'MEMORY_WRITE' AND recovery_disposition = 'RECLAIMED')))
);
ALTER TABLE public.post_response_intelligence_effect_claims OWNER TO postgres;
ALTER TABLE public.post_response_intelligence_effect_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.post_response_intelligence_effect_claims FROM PUBLIC, anon, authenticated, service_role;
-- The account erasure deletes the account's effects (0130), which cascades here.
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
  ('post_response_intelligence_effect_claims', 'ACCOUNT_CASCADE');

-- An execution the application acquired through the fenced acquire (acquire_post_response_intelligence_execution_v2):
-- from then on only the current owner, inside a fenced command, changes it, its effects or their knowledge (section 3).
CREATE TABLE public.post_response_intelligence_fenced_executions (
  execution_id uuid PRIMARY KEY REFERENCES public.post_response_intelligence_executions (id) ON DELETE CASCADE,
  fenced_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.post_response_intelligence_fenced_executions OWNER TO postgres;
ALTER TABLE public.post_response_intelligence_fenced_executions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.post_response_intelligence_fenced_executions FROM PUBLIC, anon, authenticated, service_role;

-- The audit of every operator re-drive of an exhausted recovery (section 4b): content-free, one row per command.
CREATE TABLE public.post_response_intelligence_recovery_redrives (
  command_id uuid PRIMARY KEY,
  execution_id uuid NOT NULL REFERENCES public.post_response_intelligence_executions (id) ON DELETE CASCADE,
  effect_key text NOT NULL,
  exhausted_at_attempt integer NOT NULL,
  interrupted_attempt integer NOT NULL,
  redriven_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  -- NULL while the request waits for the redelivery's fenced acquire; then when, and at which attempt, it reopened.
  honoured_at timestamptz,
  honoured_attempt integer,
  CONSTRAINT post_response_intelligence_recovery_redrives_key_check CHECK (effect_key IN
    ('MEMORY_WRITE','INTENT_PROVIDER','CANDIDATE_PROVIDER','ASSOCIATION_PROVIDER','HYPOTHESIS_PERSISTENCE','UNDERSTANDING_CAPTURE_PROVIDER')),
  CONSTRAINT post_response_intelligence_recovery_redrives_attempt_check CHECK (
    exhausted_at_attempt BETWEEN 1 AND 5 AND interrupted_attempt BETWEEN 0 AND 4),
  CONSTRAINT post_response_intelligence_recovery_redrives_honoured_check CHECK (
    (honoured_at IS NULL AND honoured_attempt IS NULL)
    OR (honoured_at IS NOT NULL AND honoured_attempt BETWEEN 2 AND 5 AND honoured_attempt > exhausted_at_attempt))
);
-- At most one pending re-drive request per execution.
CREATE UNIQUE INDEX post_response_intelligence_recovery_redrives_pending
  ON public.post_response_intelligence_recovery_redrives (execution_id) WHERE honoured_at IS NULL;
CREATE INDEX post_response_intelligence_recovery_redrives_execution_idx
  ON public.post_response_intelligence_recovery_redrives (execution_id);
ALTER TABLE public.post_response_intelligence_recovery_redrives OWNER TO postgres;
ALTER TABLE public.post_response_intelligence_recovery_redrives ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.post_response_intelligence_recovery_redrives FROM PUBLIC, anon, authenticated, service_role;
-- The account erasure deletes the account's executions (0130), which cascades to both.
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
  ('post_response_intelligence_fenced_executions', 'ACCOUNT_CASCADE'),
  ('post_response_intelligence_recovery_redrives', 'ACCOUNT_CASCADE');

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
-- 3. THE GUARDS. A FENCED execution (acquired through the fenced acquire) is changed - its state / stage / outcome, its
--    effects (claim, completion), its MEMORY_WRITE attribution, its Reading proposals - only by its current owner inside a
--    fenced command (the owner token names attempt_count). On an UNFENCED execution (acquired through 0022's acquire: the
--    earlier verifiers, an old-code instance) a claim made through claim_v2 keeps its claim-holder guard (the token names
--    the claiming attempt) and everything else behaves exactly as before 0224. 55000 refuses a write that is not the owner's.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.post_response_owner_token_ok_v1(p_execution_id uuid, p_effect_key text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_attempt integer; v_token text := current_setting('qandeel.post_response_owner', true);
BEGIN
  IF EXISTS (SELECT 1 FROM public.post_response_intelligence_fenced_executions f WHERE f.execution_id = p_execution_id) THEN
    SELECT e.attempt_count INTO v_attempt FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id;
    RETURN v_token IS NOT DISTINCT FROM public.post_response_owner_token_v1(p_execution_id, v_attempt);
  END IF;
  IF p_effect_key IS NOT NULL THEN
    SELECT c.claim_attempt INTO v_attempt FROM public.post_response_intelligence_effect_claims c
     WHERE c.execution_id = p_execution_id AND c.effect_key = p_effect_key;
    IF FOUND THEN RETURN v_token IS NOT DISTINCT FROM public.post_response_owner_token_v1(p_execution_id, v_attempt); END IF;
  END IF;
  RETURN true;
END;$$;
CREATE FUNCTION public.post_response_fenced_execution_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  -- OLD.attempt_count: the epoch this change is made under (0022's acquire changes only attempt_count / updated_at and is
  -- not guarded).
  IF EXISTS (SELECT 1 FROM public.post_response_intelligence_fenced_executions f WHERE f.execution_id = OLD.id)
     AND current_setting('qandeel.post_response_owner', true)
         IS DISTINCT FROM public.post_response_owner_token_v1(OLD.id, OLD.attempt_count) THEN
    RAISE EXCEPTION 'POST_RESPONSE_EXECUTION_FENCED' USING ERRCODE='55000',
      DETAIL='A fenced execution is settled only by its current owner, inside a fenced command.';
  END IF;
  RETURN NEW;
END;$$;
CREATE FUNCTION public.post_response_fenced_completion_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  -- Unfenced execution: only a claims-row claim still CLAIMED is guarded (the pre-0224 surface is otherwise untouched).
  IF NOT public.post_response_owner_token_ok_v1(
       CASE WHEN TG_OP = 'INSERT' THEN NEW.execution_id ELSE OLD.execution_id END,
       CASE WHEN TG_OP = 'UPDATE' AND OLD.state = 'CLAIMED' THEN OLD.effect_key END) THEN
    RAISE EXCEPTION 'POST_RESPONSE_EFFECT_FENCED' USING ERRCODE='55000',
      DETAIL='An effect of a fenced execution, or a fenced claim, changes only inside a fenced command of its owner.';
  END IF;
  RETURN NEW;
END;$$;
CREATE FUNCTION public.post_response_fenced_write_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NOT public.post_response_owner_token_ok_v1(NEW.execution_id, TG_ARGV[0]) THEN
    RAISE EXCEPTION 'POST_RESPONSE_EFFECT_FENCED' USING ERRCODE='55000',
      DETAIL='The knowledge of a fenced claim is written only by the attempt that holds it, inside a fenced command.';
  END IF;
  RETURN NEW;
END;$$;
CREATE TRIGGER post_response_intelligence_executions_fenced_settlement
  BEFORE UPDATE ON public.post_response_intelligence_executions
  FOR EACH ROW WHEN (OLD.state IS DISTINCT FROM NEW.state OR OLD.current_stage IS DISTINCT FROM NEW.current_stage
                     OR OLD.outcome_code IS DISTINCT FROM NEW.outcome_code)
  EXECUTE FUNCTION public.post_response_fenced_execution_guard_v1();
CREATE TRIGGER post_response_intelligence_effects_fenced_completion
  BEFORE INSERT OR UPDATE ON public.post_response_intelligence_effects
  FOR EACH ROW EXECUTE FUNCTION public.post_response_fenced_completion_guard_v1();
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
-- 4. THE FENCED ACQUIRE, THE FENCED CLAIM, THE BOUNDED RE-CLAIM, THE MEMORY_WRITE RECOVERY AND THE RE-DRIVE.
-- ---------------------------------------------------------------------------------------------------------------------
-- 0022 / 0220's acquire, unchanged, then the execution is marked FENCED (once; idempotent for every later delivery).
CREATE FUNCTION public.acquire_post_response_intelligence_execution_v2(p_id uuid, p_event_id uuid, p_user_id uuid, p_session_id uuid,
  p_source_turn_id uuid, p_event_version text, p_processing_path text, p_safety_disposition text)
RETURNS SETOF public.post_response_intelligence_executions LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE current public.post_response_intelligence_executions; e public.post_response_intelligence_executions;
  r public.post_response_intelligence_recovery_redrives;
BEGIN
  -- C-16 re-drive (review R2-M1): a pending audited re-drive request is honoured HERE, by the delivery it re-armed, and
  -- nowhere else - so an execution is never RUNNING without a delivery that reached it. Under the execution row lock:
  -- the request names this execution, its effect is still CLAIMED with its recovery used, and the joining delivery stays
  -- under the epoch ceiling; then the used recovery is cleared, the execution reopens, and 0022 / 0220's acquire below
  -- joins it as a NEW attempt (the epoch is bumped, review R2-N3).
  SELECT * INTO e FROM public.post_response_intelligence_executions x WHERE x.source_turn_id = p_source_turn_id FOR UPDATE;
  IF FOUND AND e.state = 'QUARANTINED' AND e.event_id = p_event_id AND e.user_id = p_user_id AND e.session_id = p_session_id
     AND e.id <> p_id AND e.attempt_count + 1 < 5 THEN
    SELECT * INTO r FROM public.post_response_intelligence_recovery_redrives d
     WHERE d.execution_id = e.id AND d.honoured_at IS NULL FOR UPDATE;
    IF FOUND AND EXISTS (SELECT 1 FROM public.post_response_intelligence_effects f
                          JOIN public.post_response_intelligence_effect_claims c ON c.execution_id = f.execution_id AND c.effect_key = f.effect_key
                         WHERE f.execution_id = e.id AND f.effect_key = r.effect_key AND f.state = 'CLAIMED'
                           AND c.recovered_from_attempt IS NOT NULL) THEN
      UPDATE public.post_response_intelligence_effect_claims c
         SET recovered_from_attempt = NULL, recovery_disposition = NULL, recovered_at = NULL
       WHERE c.execution_id = e.id AND c.effect_key = r.effect_key;
      PERFORM public.post_response_owner_enter_v1(e.id, e.attempt_count);
      UPDATE public.post_response_intelligence_executions x
         SET state = 'RUNNING', outcome_code = NULL, current_stage = 'RECOVERY_REDRIVEN', terminal_at = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE x.id = e.id;
      PERFORM public.post_response_owner_leave_v1();
    ELSE
      r := NULL;
    END IF;
  END IF;
  SELECT * INTO current FROM public.acquire_post_response_intelligence_execution_v1(p_id, p_event_id, p_user_id, p_session_id,
    p_source_turn_id, p_event_version, p_processing_path, p_safety_disposition);
  INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES (current.id) ON CONFLICT DO NOTHING;
  IF r.command_id IS NOT NULL THEN
    UPDATE public.post_response_intelligence_recovery_redrives d
       SET honoured_at = clock_timestamp(), honoured_attempt = current.attempt_count
     WHERE d.command_id = r.command_id;
  END IF;
  RETURN NEXT current;
END;$$;

CREATE FUNCTION public.claim_post_response_intelligence_effect_v2(p_execution_id uuid, p_effect_key text, p_attempt integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF p_effect_key IS NULL OR p_effect_key NOT IN
     ('MEMORY_WRITE','INTENT_PROVIDER','CANDIDATE_PROVIDER','ASSOCIATION_PROVIDER','HYPOTHESIS_PERSISTENCE','UNDERSTANDING_CAPTURE_PROVIDER') THEN
    -- The managed effects keep 0034 / 0035 / 0061's refusals; anything else is not an effect.
    RETURN public.claim_post_response_intelligence_effect_v1(p_execution_id, p_effect_key);
  END IF;
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  IF NOT public.claim_post_response_intelligence_effect_v1(p_execution_id, p_effect_key) THEN
    PERFORM public.post_response_owner_leave_v1();
    RETURN false;
  END IF;
  PERFORM public.post_response_owner_leave_v1();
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
    -- Committed: decided from durable state alone, so even a second interruption completes here (nothing re-runs), by the
    -- ONE canonical standing engine every evidence reader uses (review F6) - never a second implementation of it.
    v_disposition := public.personal_evidence_standing_v1(v_user, 'memory:' || v_memory::text, CURRENT_TIMESTAMP);
    -- The PO's conservative recovery rule on top of the one engine (review R2-PO1): a Memory the person ENDED is never
    -- handed out by a recovery as fresh Evidence. The ended state is read from its canonical source (0172).
    IF v_disposition = 'CURRENT' AND EXISTS (SELECT 1 FROM public.memory_retrieval_profiles p
         WHERE p.memory_id = v_memory AND p.user_id = v_user AND p.ended_at IS NOT NULL) THEN
      v_disposition := 'ENDED';
    END IF;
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
  -- Only a CURRENT, not ended, Memory is fresh Evidence; any other disposition completes with none (0024's two typed results).
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  IF NOT public.complete_post_response_memory_write_effect_v1(p_execution_id,
       CASE WHEN v_disposition = 'CURRENT' THEN 'FRESH_EVIDENCE_CREATED' ELSE 'NO_FRESH_EVIDENCE' END,
       CASE WHEN v_disposition = 'CURRENT' THEN 'memory:' || v_memory::text END) THEN
    RAISE EXCEPTION 'MEMORY_WRITE_RECOVERY_INCONSISTENT' USING ERRCODE='55000';
  END IF;
  PERFORM public.post_response_owner_leave_v1();
  RETURN QUERY SELECT 'COMPLETED'::text, CASE WHEN v_disposition = 'CURRENT' THEN 'memory:' || v_memory::text END, v_disposition;
END;$$;

-- 4b. THE RE-DRIVE (review F3: the quarantine is observable AND recoverable). An operator command, service_role only, never
--     called by the application and never automatic. It grants exactly ONE further bounded recovery of the ONE effect whose
--     recovery was exhausted, per call:
--       REDRIVEN                 a durable re-drive request is recorded (the audit row) and the turn's outbox event is
--                                re-armed (PUBLISHED -> RETRY, due now) so the existing publisher redelivers it. NOTHING
--                                else changes here: the execution stays QUARANTINED (terminal for 0220's predecessor rule)
--                                until the redelivery's fenced acquire honours the request - clears the effect's used
--                                recovery, reopens the execution and joins it as a NEW attempt that recovers the effect once,
--                                through every ordinary guard (the fence, the canonical standing for MEMORY_WRITE, the
--                                QIR-005 recovery slot and its AI-COST row).
--       REDRIVE_PENDING          an earlier request for this execution is still waiting for its delivery.
--       ALREADY_REDRIVEN         this command id was applied to this execution already (idempotent; nothing changes).
--       NOT_EXHAUSTED            the execution did not end at <EFFECT>_RECOVERY_EXHAUSTED with that effect still CLAIMED
--                                and its recovery used (any other terminal, a RUNNING execution, an unknown execution).
--       DELIVERY_CEILING         the next delivery would reach 0022's attempt cap (5), where nothing is recovered.
--       EVENT_NOT_REDELIVERABLE  the turn's outbox event is missing or QUARANTINED.
--     A command id reused for another execution is refused (22023). Re-drives are bounded by the epoch ceiling: each one
--     costs a delivery attempt and is refused at attempt 4, so one execution can be re-driven at most twice in its life.
CREATE FUNCTION public.redrive_post_response_recovery_v1(p_execution_id uuid, p_command_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  e public.post_response_intelligence_executions;
  v_prior uuid;
  v_effect text;
  v_claim public.post_response_intelligence_effect_claims;
  v_outbox text;
BEGIN
  IF p_execution_id IS NULL OR p_command_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_RECOVERY_REDRIVE' USING ERRCODE='22023';
  END IF;
  SELECT * INTO e FROM public.post_response_intelligence_executions x WHERE x.id = p_execution_id FOR UPDATE;
  SELECT r.execution_id INTO v_prior FROM public.post_response_intelligence_recovery_redrives r WHERE r.command_id = p_command_id;
  IF FOUND THEN
    IF v_prior IS DISTINCT FROM p_execution_id THEN
      RAISE EXCEPTION 'RECOVERY_REDRIVE_COMMAND_REUSED' USING ERRCODE='22023',
        DETAIL='A re-drive command id names exactly one execution.';
    END IF;
    RETURN 'ALREADY_REDRIVEN';
  END IF;
  IF e.id IS NULL OR e.state <> 'QUARANTINED' OR e.outcome_code IS DISTINCT FROM 'INDETERMINATE_EFFECT' THEN RETURN 'NOT_EXHAUSTED'; END IF;
  v_effect := CASE e.current_stage
    WHEN 'MEMORY_WRITE_RECOVERY_EXHAUSTED' THEN 'MEMORY_WRITE'
    WHEN 'INTENT_PROVIDER_RECOVERY_EXHAUSTED' THEN 'INTENT_PROVIDER'
    WHEN 'CANDIDATE_PROVIDER_RECOVERY_EXHAUSTED' THEN 'CANDIDATE_PROVIDER'
    WHEN 'ASSOCIATION_PROVIDER_RECOVERY_EXHAUSTED' THEN 'ASSOCIATION_PROVIDER'
    WHEN 'HYPOTHESIS_PERSISTENCE_RECOVERY_EXHAUSTED' THEN 'HYPOTHESIS_PERSISTENCE'
    WHEN 'UNDERSTANDING_CAPTURE_PROVIDER_RECOVERY_EXHAUSTED' THEN 'UNDERSTANDING_CAPTURE_PROVIDER' END;
  IF v_effect IS NULL OR NOT EXISTS (SELECT 1 FROM public.post_response_intelligence_effects f
       WHERE f.execution_id = p_execution_id AND f.effect_key = v_effect AND f.state = 'CLAIMED') THEN
    RETURN 'NOT_EXHAUSTED';
  END IF;
  SELECT * INTO v_claim FROM public.post_response_intelligence_effect_claims c
   WHERE c.execution_id = p_execution_id AND c.effect_key = v_effect FOR UPDATE;
  IF NOT FOUND OR v_claim.recovered_from_attempt IS NULL THEN RETURN 'NOT_EXHAUSTED'; END IF;
  IF e.attempt_count + 1 >= 5 THEN RETURN 'DELIVERY_CEILING'; END IF;
  SELECT o.status INTO v_outbox FROM public.runtime_event_outbox o WHERE o.event_id = e.event_id FOR UPDATE;
  IF NOT FOUND OR v_outbox = 'QUARANTINED' THEN RETURN 'EVENT_NOT_REDELIVERABLE'; END IF;
  IF EXISTS (SELECT 1 FROM public.post_response_intelligence_recovery_redrives d
              WHERE d.execution_id = p_execution_id AND d.honoured_at IS NULL) THEN
    RETURN 'REDRIVE_PENDING';
  END IF;
  INSERT INTO public.post_response_intelligence_recovery_redrives
    (command_id, execution_id, effect_key, exhausted_at_attempt, interrupted_attempt)
  VALUES (p_command_id, p_execution_id, v_effect, e.attempt_count, v_claim.recovered_from_attempt);
  -- The execution stays terminal until the re-armed delivery's fenced acquire honours the request (review R2-M1).
  IF v_outbox = 'PUBLISHED' THEN
    UPDATE public.runtime_event_outbox o
       SET status = 'RETRY', next_attempt_at = CURRENT_TIMESTAMP, published_at = NULL, transport_message_id = NULL,
           updated_at = CURRENT_TIMESTAMP
     WHERE o.event_id = e.event_id;
  END IF;
  RETURN 'REDRIVEN';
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
DECLARE v_result boolean;
BEGIN
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN false; END IF;
  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.finish_post_response_intelligence_execution_v1(p_execution_id, p_state, p_outcome_code, p_stage);
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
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
    'public.post_response_owner_token_ok_v1(uuid,text)',
    'public.post_response_fenced_execution_guard_v1()',
    'public.acquire_post_response_intelligence_execution_v2(uuid,uuid,uuid,uuid,uuid,text,text,text)',
    'public.redrive_post_response_recovery_v1(uuid,uuid)',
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
    'public.background_record_memory_v2(uuid,uuid,text,text,double precision,double precision,timestamptz,integer)'
  ] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'public.acquire_post_response_intelligence_execution_v2(uuid,uuid,uuid,uuid,uuid,text,text,text)',
    'public.redrive_post_response_recovery_v1(uuid,uuid)',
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
    'public.background_record_memory_v2(uuid,uuid,text,text,double precision,double precision,timestamptz,integer)'
  ] LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END$$;

COMMIT;
