-- =====================================================================================================================
-- 0252 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1: what the CONSENT SCREEN and its SETTINGS MANAGEMENT read and
--        command (the Product Owner's DEC-01, "ARC 1 — Stage 1 Completion Authorization" §3: "the consent screen and its
--        settings management").
--
-- Authority: the ISR-01 Phase C implementation contract v1 §4.2 ("asked at first use, before the first conversation is
-- analysed; on each new version; never pre-ticked; refusal does not block conversation"), §4.3 (product behaviour by
-- state: Withdrawn - "delete everything QANDEEL understood about me" available at once), §4.11 and the approved text
-- (docs/e2e/intel-semantic-review-01/consent/, DEC-01: "the screen must show exactly the installed catalogue text");
-- the approval annex v1 OD-1 (use stops at once on withdrawal; automatic erasure after 30 days unless renewed; IMMEDIATE
-- ERASURE ALWAYS AVAILABLE ON REQUEST) and DEC-04 (immediate prevention of use never relies on the worker's cycle).
--
-- 0235 serves the person's STATE (server_cognitive_consent_state_v1) but not the TEXT: the catalogue is default-deny and
-- no server function returned its words, so the screen could not show "exactly the installed text". 0237 erases a
-- withdrawn person's understanding only when the 30-day due time has passed: there was no "now". This migration adds
-- exactly those two, and the one record the presentation rule needs:
--
--   1. cognition_private.consent_deferrals   the person's "Not now" («لا أوافق الآن»), per version, content-free. The
--                                             approved presentation rule: "the person is asked again only on a new version,
--                                             or when they open the understanding surface". A deferral is NOT a consent act:
--                                             it changes no state, no epoch and no gate (a person who did not agree is
--                                             NOT_GRANTED either way); it only stops the screen from asking again for the
--                                             same version. Kept on the server so a reinstall or a second device does not
--                                             ask again.
--   2. server_cognitive_consent_view_v1(person)
--                                             0235's state (that function, unchanged, is the one truth) + the CURRENT
--                                             text exactly as installed (both languages and their SHA-256 as the catalogue
--                                             stores them) + the deferral + ask_now + the state of the erasure of the
--                                             person's current withdrawal. ask_now = a text is installed AND the person has
--                                             no decision on it (NOT_GRANTED, or GRANTED under an earlier version) AND has
--                                             not deferred this version. With an empty catalogue it is never true: the
--                                             transition state, in which the screen is never shown.
--   3. server_defer_cognitive_consent_v1(person, version)
--                                             records "Not now" for the CURRENT version only.
--   4. server_erase_cognitive_understanding_now_v1(person, command)
--                                             "delete everything QANDEEL understood about me", now (OD-1), over 0237's
--                                             OWN consent erasure - the scope 0237 defines for a withdrawal (every topic,
--                                             Reading, gap, analysis Memory, interpretation layer; KEPT: the account, the
--                                             conversations' evidence, the person's explicit "remember" Memories, the
--                                             consent record). One transaction, under the person's lock (0236's order:
--                                             the person's lock first, then nothing else but this person's cognition rows,
--                                             then 0237's pass, which takes the same lock re-entrantly):
--                                               a) GRANTED / PAUSED: 0235's WITHDRAW act, recorded under THIS command id
--                                                  (the epoch advances: use stops at the commit, DEC-04); WITHDRAWN: the
--                                                  withdrawal stands; NOT_GRANTED: nothing (see GAP below);
--                                               b) the withdrawal's erasure becomes due NOW (erase_due_at = withdrawn_at +
--                                                  1 microsecond: 0235's CHECK erase_due_at > withdrawn_at holds);
--                                               c) 0237's CONSENT_ERASURE run for that withdrawal is recorded (one per
--                                                  withdrawal - an existing one is reused) with this command id;
--                                               d) its first pass runs in this same transaction (0237's erase_run_v1,
--                                                  unchanged): the closure is EXPANDED here, so a renewal can no longer
--                                                  cancel what the person asked to delete (0237 rule 5: an expanded run is
--                                                  completed), and with 0237's budget a pass normally erases everything.
--                                                  A pass that needs another (0237's residue re-check) or meets a
--                                                  contended row (RETRY) leaves the run to the CognitiveErasureWorker -
--                                                  the knowledge is already out of use from the commit (WITHDRAWN).
--                                             ERASED | ERASING | BLOCKED | NOT_GRANTED | COMMAND_CONFLICT | UNAVAILABLE.
--                                             A repeat of the same command reports the same run; a command id spent on
--                                             another act is COMMAND_CONFLICT.
--
-- GAP (reported, not filled): a person who never granted (NOT_GRANTED) may still hold understanding formed under the
-- transition (GATE_NOT_INSTALLED analysis). 0235 / 0237 key the consent erasure to a WITHDRAWAL, and the contract defines
-- no withdrawal of a consent never given; this command therefore answers NOT_GRANTED for them, changes nothing, and the
-- question is the Product Owner's (the knowledge is already out of use: knowledge_usable_v1('NOT_GRANTED') is false).
--
-- Nothing here installs a text: the catalogue stays EMPTY (DEC-01; the deploy guard refuses otherwise). The text is
-- installed only by database/install-cognitive-consent-text.mjs, an operator act forbidden outside proof databases until
-- every promise of the text is proven. Nothing here reads or writes conversation content.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE DEFERRAL ("Not now"): one row per person, the latest version deferred
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.consent_deferrals (
    user_id uuid NOT NULL,
    consent_version text NOT NULL,
    deferred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_consent_deferrals_pk PRIMARY KEY (user_id),
    CONSTRAINT cognition_consent_deferrals_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_consent_deferrals_version_check CHECK (consent_version ~ '^COGNITIVE_ANALYSIS_V[1-9][0-9]{0,3}$')
);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE VIEW the screen and the understanding surface read
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_cognitive_consent_view_v1(p_user_id uuid)
RETURNS TABLE (consent_state text, consent_version text, current_version text, analysis_permitted boolean, knowledge_usable boolean,
               withdrawn_at timestamptz, erase_due_at timestamptz, text_ar text, text_en text, text_ar_sha256 text, text_en_sha256 text,
               deferred_version text, ask_now boolean, erasure_state text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_state record;
  v_text cognition_private.consent_texts;
  v_deferred text;
  v_erasure text;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  -- 0235's state, unchanged: the one truth of the person's consent.
  SELECT * INTO v_state FROM public.server_cognitive_consent_state_v1(p_user_id);
  SELECT * INTO v_text FROM cognition_private.consent_texts t WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.is_current;
  SELECT d.consent_version INTO v_deferred FROM cognition_private.consent_deferrals d WHERE d.user_id = p_user_id;
  IF v_state.consent_state = 'WITHDRAWN' THEN
    SELECT r.state INTO v_erasure FROM cognition_private.erasure_runs r
     WHERE r.user_id = p_user_id AND r.origin = 'CONSENT_ERASURE' AND r.withdrawn_at = v_state.withdrawn_at;
  END IF;
  RETURN QUERY SELECT v_state.consent_state, v_state.consent_version, v_state.current_version, v_state.analysis_permitted,
    v_state.knowledge_usable, v_state.withdrawn_at, v_state.erase_due_at, v_text.text_ar, v_text.text_en, v_text.text_ar_sha256,
    v_text.text_en_sha256, v_deferred,
    (v_text.version IS NOT NULL AND v_state.consent_state IN ('NOT_GRANTED', 'VERSION_NOT_CURRENT')
       AND v_deferred IS DISTINCT FROM v_text.version),
    v_erasure;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. "NOT NOW" for the current version: DEFERRED | VERSION_NOT_CURRENT | NOT_ASKED | UNAVAILABLE. Not a consent act.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_defer_cognitive_consent_v1(p_user_id uuid, p_consent_version text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_state text;
BEGIN
  IF p_user_id IS NULL OR p_consent_version IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user_id) THEN RETURN QUERY SELECT 'UNAVAILABLE'::text; RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM cognition_private.consent_texts t
                  WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.version = p_consent_version AND t.is_current) THEN
    RETURN QUERY SELECT 'VERSION_NOT_CURRENT'::text; RETURN;
  END IF;
  SELECT s.consent_state INTO v_state FROM public.server_cognitive_consent_state_v1(p_user_id) s;
  IF v_state NOT IN ('NOT_GRANTED', 'VERSION_NOT_CURRENT') THEN RETURN QUERY SELECT 'NOT_ASKED'::text; RETURN; END IF;
  INSERT INTO cognition_private.consent_deferrals (user_id, consent_version) VALUES (p_user_id, p_consent_version)
  ON CONFLICT (user_id) DO UPDATE SET consent_version = excluded.consent_version, deferred_at = excluded.deferred_at;
  RETURN QUERY SELECT 'DEFERRED'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. "DELETE EVERYTHING QANDEEL UNDERSTOOD ABOUT ME", NOW (OD-1): withdraw, make the withdrawal's erasure due now, erase
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_erase_cognitive_understanding_now_v1(p_user_id uuid, p_command_id uuid)
RETURNS TABLE (outcome text, run_state text, withdrawn_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' SET lock_timeout = '2s' AS $$
#variable_conflict use_column
DECLARE
  v_head cognition_private.consent_heads;
  v_run cognition_private.erasure_runs;
  v_replayed text;
  v_pass text;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, true);
  IF v_head.user_id IS NULL THEN RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::text, NULL::timestamptz; RETURN; END IF;
  -- The same command again: the run it recorded. A command id spent on any other act (a consent act, a deletion's mark,
  -- another person's command) is a conflict, and nothing happens.
  SELECT * INTO v_run FROM cognition_private.erasure_runs r WHERE r.command_id = p_command_id;
  IF FOUND THEN
    IF v_run.user_id <> p_user_id OR v_run.origin <> 'CONSENT_ERASURE' THEN
      RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::text, NULL::timestamptz; RETURN;
    END IF;
    RETURN QUERY SELECT CASE v_run.state WHEN 'ERASED' THEN 'ERASED' WHEN 'BLOCKED' THEN 'BLOCKED' ELSE 'ERASING' END,
      v_run.state, v_run.withdrawn_at;
    RETURN;
  END IF;
  v_replayed := cognition_private.replayed_command_v1(p_user_id, p_command_id, 'WITHDRAW');
  IF v_replayed IS NOT NULL OR EXISTS (SELECT 1 FROM cognition_private.suppression_marks m WHERE m.command_id = p_command_id) THEN
    RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::text, NULL::timestamptz; RETURN;
  END IF;
  -- a) the withdrawal (0235's act, under this command id): use stops at this transaction's commit.
  IF v_head.consent_state IN ('GRANTED', 'PAUSED') THEN
    v_head := cognition_private.advance_v1(p_user_id, p_command_id, 'WITHDRAW', 'WITHDRAWN', NULL);
  ELSIF v_head.consent_state <> 'WITHDRAWN' THEN
    RETURN QUERY SELECT 'NOT_GRANTED'::text, NULL::text, NULL::timestamptz; RETURN;
  END IF;
  -- b) its erasure is due now (the head changes only under its commands' marker, as 0235's advance_v1 sets it).
  IF v_head.erase_due_at > v_head.withdrawn_at + interval '1 microsecond' THEN
    PERFORM pg_catalog.set_config('cognition.definer', pg_catalog.txid_current()::text, true);
    UPDATE cognition_private.consent_heads h SET erase_due_at = h.withdrawn_at + interval '1 microsecond'
     WHERE h.user_id = p_user_id RETURNING * INTO v_head;
    PERFORM pg_catalog.set_config('cognition.definer', '', true);
    WHILE pg_catalog.clock_timestamp() < v_head.erase_due_at LOOP   -- a microsecond at most: 0237 re-judges "due" by the clock
      PERFORM pg_catalog.pg_sleep(0.001);
    END LOOP;
  END IF;
  -- c) 0237's consent erasure of THIS withdrawal (one per withdrawal: an existing run is reused, never doubled).
  INSERT INTO cognition_private.erasure_runs (user_id, origin, withdrawn_at, command_id)
  VALUES (p_user_id, 'CONSENT_ERASURE', v_head.withdrawn_at, p_command_id)
  ON CONFLICT (user_id, withdrawn_at) WHERE origin = 'CONSENT_ERASURE' DO NOTHING;
  SELECT * INTO v_run FROM cognition_private.erasure_runs r
   WHERE r.user_id = p_user_id AND r.origin = 'CONSENT_ERASURE' AND r.withdrawn_at = v_head.withdrawn_at;
  -- d) its first pass, here: the closure is fixed in this transaction; the worker completes anything a pass left.
  SELECT e.outcome, e.run_state INTO v_pass, v_run.state FROM cognition_private.erase_run_v1(v_run.id, 64) e;
  RETURN QUERY SELECT CASE v_run.state WHEN 'ERASED' THEN 'ERASED' WHEN 'BLOCKED' THEN 'BLOCKED' ELSE 'ERASING' END,
    v_run.state, v_head.withdrawn_at;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES: default-deny; the server functions are service_role's only
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  ALTER TABLE cognition_private.consent_deferrals ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON cognition_private.consent_deferrals FROM PUBLIC;
  FOREACH fn IN ARRAY ARRAY['public.server_cognitive_consent_view_v1(uuid)', 'public.server_defer_cognitive_consent_v1(uuid,text)',
      'public.server_erase_cognitive_understanding_now_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  END LOOP;
END$$;

-- Every new account-linked table carries a foreign key to the account and is registered (contract §5.4 rule 1).
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.consent_deferrals', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cognition_private.consent_texts) THEN
    RAISE EXCEPTION 'ISR-01 0252: the cognitive consent catalogue must stay empty (installing the text is a separate, forbidden-until-proven act)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0252: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0252: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0252: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated')
              AND (has_function_privilege(r.rolname, 'public.server_cognitive_consent_view_v1(uuid)', 'EXECUTE')
                OR has_function_privilege(r.rolname, 'public.server_defer_cognitive_consent_v1(uuid,text)', 'EXECUTE')
                OR has_function_privilege(r.rolname, 'public.server_erase_cognitive_understanding_now_v1(uuid,uuid)', 'EXECUTE'))) THEN
    RAISE EXCEPTION 'ISR-01 0252: a consent-surface function is reachable by a person''s role';
  END IF;
  -- What this migration composes, as the earlier migrations left it.
  IF to_regprocedure('public.server_cognitive_consent_state_v1(uuid)') IS NULL
     OR to_regprocedure('cognition_private.erase_run_v1(uuid,integer)') IS NULL
     OR to_regprocedure('cognition_private.advance_v1(uuid,uuid,text,text,text)') IS NULL
     OR to_regprocedure('cognition_private.lock_person_v1(uuid,boolean)') IS NULL
     OR to_regprocedure('cognition_private.install_consent_text_v1(text,text,text)') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'cognition_private' AND indexname = 'cognition_erasure_runs_withdrawal_idx')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgname = 'cognition_consent_heads_guarded') THEN
    RAISE EXCEPTION 'ISR-01 0252: a 0235 / 0237 piece this migration composes is missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.consent_deferrals') THEN
    RAISE EXCEPTION 'ISR-01 0252: the deferral table is not registered for the account erasure';
  END IF;
END$$;
