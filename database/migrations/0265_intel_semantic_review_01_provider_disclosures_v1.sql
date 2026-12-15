-- =====================================================================================================================
-- 0265 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 G2 Final Acceptance, package d7: the PROVIDER DISCLOSURES of the reply, the
--        Shared World and the Public World (QAN-BL-AI-01), and their binding before any data is sent. Provisional number
--        (the integrator may renumber it).
--
-- Authority: the Product Owner's "ARC 1 — G2 Final Acceptance Directions" (2026-12-15), item AI-01: "Provide the short
-- disclosure texts about the providers for reply processing, the Shared World and the Public World, for approval. Bind each
-- path to the appropriate consent before data is sent." With the round's rules: previously approved texts are not reopened;
-- no consent is activated before every capability and right its text promises is complete; each service's consent is
-- independent (refusing cognitive analysis never blocks authorized ordinary conversation); a refusal for missing consent is
-- PROVIDER_NOT_COVERED (0260's class), apart from technical faults, and never counts toward HELD; the live call's queue
-- order, permits and latency rules are unchanged. The Final PO Decisions §3 (coverage is checked BEFORE data is sent).
--
-- THE THREE SERVICES (apps/api/src/model-router/brain-provider.ts and the reply router census):
--   REPLY         the Personal reply: the written reply, the voice-note reply and the live call's reply (MODEL_PROVIDER:
--                 OpenAI or DeepSeek; reply-router.factory.ts fromEnvironment / forLiveCall).
--   SHARED_WORLD  QANDEEL in a Shared World: its reply (the application router), and the SHARED_* structured roles
--                 (semantic reading, knowledge recall, spatial placement, disclosure judge).
--   PUBLIC_WORLD  QANDEEL in the Public World: the Public QANDEEL reply (forPublicQandeel) and the
--                 PUBLIC_SEMANTIC_INTERPRETATION role.
-- The cognitive-analysis consent (0235 / 0257) and the voice consent (0183 / 0261) are untouched and independent of these.
--
-- 1. THE CATALOGUE. One versioned disclosure text per service, naming the providers it discloses:
--      disclosure_private.approved_texts   the APPROVAL register: a version's digests (Arabic, English) and providers, as the
--                                          Product Owner approved them, with the approval's reference. Append-only.
--      disclosure_private.texts            the INSTALLED texts: words, digests, providers; at most one current per service.
--                                          A text is never rewritten (its only change is its retirement as current).
--    THE DEPLOY GUARD OF INSTALLATION: a text is installed only when an approval of exactly its version, its service, the
--    SHA-256 of both its languages and its providers is registered, and when each provider it names is named in both its
--    languages and it names no other known provider (disclosure_private.guard_text_install_v1, BEFORE INSERT, for every role
--    including the owner). Installing a text without its approved digest is refused. The two operator acts
--    (disclosure_private.record_approval_v1, disclosure_private.install_text_v1) belong to no application role.
--
-- 2. THE PERSON'S AGREEMENT. disclosure_private.decisions: append-only, one row per act (AGREED / DECLINED), each for one
--    service and the version the person was shown, idempotent per command identity. Removed only with the account.
--
-- 3. THE ONE SERVER CHECK PER SERVICE.
--      public.server_provider_disclosure_covered_v1(person, service, provider, world) -> boolean
--    Does the disclosure IN FORCE for this service - the current text, which the person agreed to - name this provider?
--      no text installed for the service     true: the transition, behaviour unchanged (nothing to agree to yet);
--      a text installed                      true only when the person's latest act for the service is AGREED on the
--                                            CURRENT version (a newer version re-asks, as VOICE_RECORDING_V5 did) and the
--                                            provider is one it names;
--      SHARED_WORLD                          and, because every member's words reach the provider, every CURRENT member of
--                                            the World agreed too (the requester a current member: an unknown World is refused). PROPOSED rule, reported for
--                                            the Product Owner's decision;
--      an unknown person or provider         false.
--    The API asks it BEFORE every send of these services (model-router/provider-disclosure-binding.ts): not covered, no
--    request is sent, the outcome is PROVIDER_NOT_COVERED, and nothing is recorded as a cognitive failure (so nothing can
--    count toward HELD, 0241 / 0260).
--      public.server_provider_disclosure_view_v1(person)                       the person's state per service and the current
--                                                                              text exactly as installed (null while none);
--      public.server_decide_provider_disclosure_v1(person, command, service, version, decision)   AGREED | DECLINED |
--                                                                              VERSION_NOT_CURRENT | COMMAND_CONFLICT.
--
-- 4. NOTHING IS APPROVED OR INSTALLED HERE. The texts are PROPOSED (apps/api/src/model-router/provider-disclosure-text.ts,
--    apps/mobile/src/understanding/provider-disclosure-copy.ts): both registers stay EMPTY, so every service stays in the
--    transition and behaviour is unchanged. Enforcement starts per service when a later small install migration, written
--    after the Product Owner's approval (as 0261 did for VOICE_RECORDING_V5), records the approval and installs the text.
--
-- Nothing here reads or writes conversation content, changes an earlier function, activates a mode or calls a provider.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRECONDITIONS
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regnamespace('disclosure_private') IS NOT NULL THEN
    RAISE EXCEPTION 'ISR-01 0265: the disclosure schema already exists';
  END IF;
  IF to_regprocedure('public.server_cognitive_provider_covered_v1(uuid,text)') IS NULL
     OR to_regprocedure('cognition_private.account_erasure_v1()') IS NULL
     OR to_regclass('public.shared_world_membership_episodes') IS NULL
     OR to_regclass('public.users') IS NULL THEN
    RAISE EXCEPTION 'ISR-01 0265: a 0140 / 0235 / 0257 piece this migration composes is missing';
  END IF;
END$$;

CREATE SCHEMA disclosure_private;
REVOKE ALL ON SCHEMA disclosure_private FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE CATALOGUE: the approval register and the installed texts
-- ---------------------------------------------------------------------------------------------------------------------
-- The providers a version names, in one canonical form (distinct, sorted), so that equality is exact.
CREATE FUNCTION disclosure_private.normalized_providers_v1(p_providers text[]) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT ARRAY(SELECT DISTINCT x FROM pg_catalog.unnest(p_providers) AS x WHERE x IS NOT NULL ORDER BY 1)
$$;

-- How each known provider is written in a text (the API's BrainProvider names).
CREATE FUNCTION disclosure_private.provider_display_name_v1(p_provider text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE p_provider WHEN 'OPENAI' THEN 'OpenAI' WHEN 'DEEPSEEK' THEN 'DeepSeek' END
$$;

CREATE TABLE disclosure_private.approved_texts (
    service text NOT NULL,
    version text NOT NULL,
    text_ar_sha256 text NOT NULL,
    text_en_sha256 text NOT NULL,
    providers text[] NOT NULL,
    approval_reference text NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT disclosure_approved_texts_pk PRIMARY KEY (version),
    CONSTRAINT disclosure_approved_texts_service_version_key UNIQUE (service, version),
    CONSTRAINT disclosure_approved_texts_service_check CHECK (service IN ('REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD')),
    CONSTRAINT disclosure_approved_texts_version_check CHECK (version ~ ('^PROVIDER_DISCLOSURE_' || service || '_V[1-9][0-9]{0,3}$')),
    CONSTRAINT disclosure_approved_texts_digest_check CHECK (text_ar_sha256 ~ '^[0-9a-f]{64}$' AND text_en_sha256 ~ '^[0-9a-f]{64}$'),
    CONSTRAINT disclosure_approved_texts_providers_check CHECK (
        cardinality(providers) BETWEEN 1 AND 2 AND providers <@ ARRAY['OPENAI', 'DEEPSEEK']::text[]
        AND providers = disclosure_private.normalized_providers_v1(providers)),
    CONSTRAINT disclosure_approved_texts_reference_check CHECK (length(btrim(approval_reference)) BETWEEN 1 AND 200)
);

CREATE TABLE disclosure_private.texts (
    service text NOT NULL,
    version text NOT NULL,
    text_ar text NOT NULL,
    text_en text NOT NULL,
    text_ar_sha256 text NOT NULL,
    text_en_sha256 text NOT NULL,
    providers text[] NOT NULL,
    is_current boolean NOT NULL DEFAULT false,
    installed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT disclosure_texts_pk PRIMARY KEY (version),
    CONSTRAINT disclosure_texts_service_version_key UNIQUE (service, version),
    CONSTRAINT disclosure_texts_approval_fk FOREIGN KEY (service, version) REFERENCES disclosure_private.approved_texts (service, version),
    CONSTRAINT disclosure_texts_text_check CHECK (length(btrim(text_ar)) > 0 AND length(btrim(text_en)) > 0
        AND length(text_ar) <= 8000 AND length(text_en) <= 8000),
    CONSTRAINT disclosure_texts_ar_digest_check CHECK (text_ar_sha256 = encode(sha256(convert_to(text_ar, 'UTF8')), 'hex')),
    CONSTRAINT disclosure_texts_en_digest_check CHECK (text_en_sha256 = encode(sha256(convert_to(text_en, 'UTF8')), 'hex'))
);
CREATE UNIQUE INDEX disclosure_texts_one_current_idx ON disclosure_private.texts (service) WHERE is_current;

-- An approval is a record of a decision: never changed, never removed.
CREATE FUNCTION disclosure_private.guard_immutable_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'PROVIDER_DISCLOSURE_RECORD_IS_IMMUTABLE' USING ERRCODE = '55000';
END$$;
CREATE TRIGGER disclosure_approved_texts_immutable BEFORE UPDATE OR DELETE ON disclosure_private.approved_texts
    FOR EACH ROW EXECUTE FUNCTION disclosure_private.guard_immutable_v1();

-- THE DEPLOY GUARD OF INSTALLATION: exactly an approved version, digests and providers; each provider named in both languages,
-- and no other known provider named. For every role, the owner included.
CREATE FUNCTION disclosure_private.guard_text_install_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_known text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM disclosure_private.approved_texts a
                  WHERE a.service = NEW.service AND a.version = NEW.version
                    AND a.text_ar_sha256 = encode(sha256(convert_to(NEW.text_ar, 'UTF8')), 'hex')
                    AND a.text_en_sha256 = encode(sha256(convert_to(NEW.text_en, 'UTF8')), 'hex')
                    AND a.providers = NEW.providers) THEN
    RAISE EXCEPTION 'PROVIDER_DISCLOSURE_TEXT_NOT_APPROVED' USING ERRCODE = '55000';
  END IF;
  FOREACH v_known IN ARRAY ARRAY['OPENAI', 'DEEPSEEK'] LOOP
    IF (v_known = ANY (NEW.providers))
         <> (strpos(NEW.text_ar, disclosure_private.provider_display_name_v1(v_known)) > 0
             AND strpos(NEW.text_en, disclosure_private.provider_display_name_v1(v_known)) > 0)
       OR (NOT v_known = ANY (NEW.providers)
           AND (strpos(NEW.text_ar, disclosure_private.provider_display_name_v1(v_known)) > 0
                OR strpos(NEW.text_en, disclosure_private.provider_display_name_v1(v_known)) > 0)) THEN
      RAISE EXCEPTION 'PROVIDER_DISCLOSURE_TEXT_PROVIDERS_MISMATCH' USING ERRCODE = '55000';
    END IF;
  END LOOP;
  RETURN NEW;
END$$;
CREATE TRIGGER disclosure_texts_install_guarded BEFORE INSERT ON disclosure_private.texts
    FOR EACH ROW EXECUTE FUNCTION disclosure_private.guard_text_install_v1();

-- An installed text is never rewritten; the only change is its retirement as current when a later version is installed.
CREATE FUNCTION disclosure_private.guard_text_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.service = OLD.service AND NEW.version = OLD.version AND NEW.text_ar = OLD.text_ar
     AND NEW.text_en = OLD.text_en AND NEW.text_ar_sha256 = OLD.text_ar_sha256 AND NEW.text_en_sha256 = OLD.text_en_sha256
     AND NEW.providers = OLD.providers AND NEW.installed_at = OLD.installed_at AND OLD.is_current AND NOT NEW.is_current THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'PROVIDER_DISCLOSURE_TEXT_IS_IMMUTABLE' USING ERRCODE = '55000';
END$$;
CREATE TRIGGER disclosure_texts_immutable BEFORE UPDATE OR DELETE ON disclosure_private.texts
    FOR EACH ROW EXECUTE FUNCTION disclosure_private.guard_text_v1();

-- The operator acts (no application role): register the Product Owner's approval; install an approved text as current.
CREATE FUNCTION disclosure_private.record_approval_v1(p_service text, p_version text, p_text_ar_sha256 text, p_text_en_sha256 text,
  p_providers text[], p_approval_reference text)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO disclosure_private.approved_texts (service, version, text_ar_sha256, text_en_sha256, providers, approval_reference)
  VALUES (p_service, p_version, p_text_ar_sha256, p_text_en_sha256, disclosure_private.normalized_providers_v1(p_providers), p_approval_reference);
  RETURN 'RECORDED';
END$$;

CREATE FUNCTION disclosure_private.install_text_v1(p_service text, p_version text, p_text_ar text, p_text_en text, p_providers text[])
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_providers IS NULL THEN RAISE EXCEPTION 'PROVIDER_DISCLOSURE_PROVIDERS_REQUIRED' USING ERRCODE = '22023'; END IF;
  UPDATE disclosure_private.texts t SET is_current = false WHERE t.service = p_service AND t.is_current;
  INSERT INTO disclosure_private.texts (service, version, text_ar, text_en, text_ar_sha256, text_en_sha256, providers, is_current)
  VALUES (p_service, p_version, p_text_ar, p_text_en, encode(sha256(convert_to(p_text_ar, 'UTF8')), 'hex'),
          encode(sha256(convert_to(p_text_en, 'UTF8')), 'hex'), disclosure_private.normalized_providers_v1(p_providers), true);
  RETURN 'INSTALLED';
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PERSON'S AGREEMENT: append-only acts, one service and one shown version each, idempotent per command
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE disclosure_private.decisions (
    seq bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid NOT NULL,
    command_id uuid NOT NULL,
    service text NOT NULL,
    version text NOT NULL,
    decision text NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT disclosure_decisions_pk PRIMARY KEY (seq),
    CONSTRAINT disclosure_decisions_command_key UNIQUE (user_id, command_id),
    CONSTRAINT disclosure_decisions_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT disclosure_decisions_text_fk FOREIGN KEY (service, version) REFERENCES disclosure_private.texts (service, version),
    CONSTRAINT disclosure_decisions_decision_check CHECK (decision IN ('AGREED', 'DECLINED'))
);
CREATE INDEX disclosure_decisions_latest_idx ON disclosure_private.decisions (user_id, service, seq DESC);

-- Append-only for every role; removed only with the person's account (the one account-erasure predicate, 0235).
CREATE FUNCTION disclosure_private.guard_decision_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' AND cognition_private.account_erasure_v1() THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'PROVIDER_DISCLOSURE_RECORD_IS_IMMUTABLE' USING ERRCODE = '55000';
END$$;
CREATE TRIGGER disclosure_decisions_append_only BEFORE UPDATE OR DELETE ON disclosure_private.decisions
    FOR EACH ROW EXECUTE FUNCTION disclosure_private.guard_decision_v1();

-- The person's state for a service: NOT_INSTALLED (the transition) | NOT_ASKED | AGREED | DECLINED (on the current text) |
-- VERSION_NOT_CURRENT (their latest act was on an earlier text: asked again).
CREATE FUNCTION disclosure_private.state_v1(p_user_id uuid, p_service text)
RETURNS TABLE (state text, decided_version text, current_version text, current_providers text[])
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_current disclosure_private.texts;
  v_latest disclosure_private.decisions;
BEGIN
  SELECT * INTO v_current FROM disclosure_private.texts t WHERE t.service = p_service AND t.is_current;
  SELECT * INTO v_latest FROM disclosure_private.decisions d WHERE d.user_id = p_user_id AND d.service = p_service ORDER BY d.seq DESC LIMIT 1;
  IF v_current.version IS NULL THEN
    RETURN QUERY SELECT 'NOT_INSTALLED'::text, v_latest.version, NULL::text, NULL::text[]; RETURN;
  END IF;
  RETURN QUERY SELECT CASE WHEN v_latest.version IS NULL THEN 'NOT_ASKED'
                           WHEN v_latest.version <> v_current.version THEN 'VERSION_NOT_CURRENT'
                           WHEN v_latest.decision = 'AGREED' THEN 'AGREED'
                           ELSE 'DECLINED' END,
                      v_latest.version, v_current.version, v_current.providers;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE ONE SERVER CHECK PER SERVICE, the person's view and the person's act (service_role only)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_provider_disclosure_covered_v1(p_user_id uuid, p_service text, p_provider text, p_world_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_state record;
BEGIN
  IF p_user_id IS NULL OR p_service IS NULL OR p_provider IS NULL OR p_service NOT IN ('REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD')
     OR (p_world_id IS NOT NULL AND p_service <> 'SHARED_WORLD') THEN
    RAISE EXCEPTION 'PROVIDER_DISCLOSURE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF p_provider NOT IN ('OPENAI', 'DEEPSEEK') OR NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user_id) THEN RETURN false; END IF;
  SELECT * INTO v_state FROM disclosure_private.state_v1(p_user_id, p_service);
  -- The transition: no text is installed for this service - behaviour unchanged, nothing to agree to yet.
  IF v_state.state = 'NOT_INSTALLED' THEN RETURN true; END IF;
  IF v_state.state <> 'AGREED' OR NOT p_provider = ANY (v_state.current_providers) THEN RETURN false; END IF;
  IF p_service = 'SHARED_WORLD' THEN
    -- Every member's words reach the provider: every CURRENT member of the World agreed to the current text (PROPOSED rule).
    -- The requester must be a current member of the World (an unknown World, or a World they left: refused).
    IF p_world_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.shared_world_membership_episodes m
                                          WHERE m.world_id = p_world_id AND m.user_id = p_user_id AND m.ended_at IS NULL) THEN
      RETURN false;
    END IF;
    IF EXISTS (SELECT 1 FROM public.shared_world_membership_episodes e
                WHERE e.world_id = p_world_id AND e.ended_at IS NULL
                  AND (SELECT s.state FROM disclosure_private.state_v1(e.user_id, 'SHARED_WORLD') s) <> 'AGREED') THEN
      RETURN false;
    END IF;
  END IF;
  RETURN true;
END$$;

CREATE FUNCTION public.server_provider_disclosure_view_v1(p_user_id uuid)
RETURNS TABLE (service text, state text, decided_version text, current_version text, providers text[], text_ar text, text_en text,
               text_ar_sha256 text, text_en_sha256 text, ask_now boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'PROVIDER_DISCLOSURE_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  RETURN QUERY
    SELECT v.service, s.state, s.decided_version, s.current_version, s.current_providers, t.text_ar, t.text_en, t.text_ar_sha256,
           t.text_en_sha256, s.state IN ('NOT_ASKED', 'VERSION_NOT_CURRENT')
      FROM (VALUES (1, 'REPLY'), (2, 'SHARED_WORLD'), (3, 'PUBLIC_WORLD')) AS v(ord, service)
      CROSS JOIN LATERAL disclosure_private.state_v1(p_user_id, v.service) s
      LEFT JOIN disclosure_private.texts t ON t.service = v.service AND t.is_current
     ORDER BY v.ord;
END$$;

CREATE FUNCTION public.server_decide_provider_disclosure_v1(p_user_id uuid, p_command_id uuid, p_service text, p_version text, p_decision text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_prior disclosure_private.decisions;
  v_current text;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL OR p_version IS NULL OR p_service NOT IN ('REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD')
     OR p_decision NOT IN ('AGREED', 'DECLINED') OR NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user_id) THEN
    RAISE EXCEPTION 'PROVIDER_DISCLOSURE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- One act of this person at a time (a repeated command answers what it did; a reused one for something else conflicts).
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('disclosure_private.decisions'), pg_catalog.hashtext(p_user_id::text));
  SELECT * INTO v_prior FROM disclosure_private.decisions d WHERE d.user_id = p_user_id AND d.command_id = p_command_id;
  IF FOUND THEN
    IF v_prior.service = p_service AND v_prior.version = p_version AND v_prior.decision = p_decision THEN
      RETURN QUERY SELECT v_prior.decision; RETURN;
    END IF;
    RETURN QUERY SELECT 'COMMAND_CONFLICT'::text; RETURN;
  END IF;
  SELECT t.version INTO v_current FROM disclosure_private.texts t WHERE t.service = p_service AND t.is_current;
  IF v_current IS NULL OR v_current <> p_version THEN RETURN QUERY SELECT 'VERSION_NOT_CURRENT'::text; RETURN; END IF;
  INSERT INTO disclosure_private.decisions (user_id, command_id, service, version, decision)
  VALUES (p_user_id, p_command_id, p_service, p_version, p_decision);
  RETURN QUERY SELECT p_decision;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. PRIVILEGES: default-deny; the internals and the operator acts belong to no application role; the server functions are
--    service_role's only
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  REVOKE ALL ON ALL TABLES IN SCHEMA disclosure_private FROM PUBLIC;
  FOREACH fn IN ARRAY ARRAY['disclosure_private.normalized_providers_v1(text[])', 'disclosure_private.provider_display_name_v1(text)',
      'disclosure_private.guard_immutable_v1()', 'disclosure_private.guard_text_install_v1()', 'disclosure_private.guard_text_v1()',
      'disclosure_private.guard_decision_v1()', 'disclosure_private.state_v1(uuid,text)',
      'disclosure_private.record_approval_v1(text,text,text,text,text[],text)', 'disclosure_private.install_text_v1(text,text,text,text,text[])'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_provider_disclosure_covered_v1(uuid,text,text,uuid)', 'public.server_provider_disclosure_view_v1(uuid)',
      'public.server_decide_provider_disclosure_v1(uuid,uuid,text,text,text)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. DEPLOY GUARD: nothing approved or installed (the texts are PROPOSED); installing without the approved digest is refused
--    (proved here, in a rolled-back sub-transaction); nothing reachable by a person's role; the other consents untouched
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_unapproved text := 'NOT_REFUSED';
  v_wrong_digest text := 'NOT_REFUSED';
  v_wrong_providers text := 'NOT_REFUSED';
  v_unnamed_provider text := 'NOT_REFUSED';
  v_approved text := 'NOT_INSTALLED';
BEGIN
  IF EXISTS (SELECT 1 FROM disclosure_private.approved_texts) OR EXISTS (SELECT 1 FROM disclosure_private.texts)
     OR EXISTS (SELECT 1 FROM disclosure_private.decisions) THEN
    RAISE EXCEPTION 'ISR-01 0265: the disclosure catalogue must stay EMPTY (the texts are PROPOSED; installation is a later migration)';
  END IF;
  -- The self-test of the installation guard, rolled back whatever happens.
  BEGIN
    BEGIN
      PERFORM disclosure_private.install_text_v1('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V9999', 'نص OpenAI', 'Text OpenAI', ARRAY['OPENAI']);
    EXCEPTION WHEN OTHERS THEN v_unapproved := SQLERRM;
    END;
    PERFORM disclosure_private.record_approval_v1('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V9999',
      encode(sha256(convert_to('نص OpenAI', 'UTF8')), 'hex'), encode(sha256(convert_to('Text OpenAI', 'UTF8')), 'hex'), ARRAY['OPENAI'],
      'ISR-01 0265 deploy-guard self-test (rolled back)');
    BEGIN
      PERFORM disclosure_private.install_text_v1('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V9999', 'نص OpenAI', 'Text OpenAI.', ARRAY['OPENAI']);
    EXCEPTION WHEN OTHERS THEN v_wrong_digest := SQLERRM;
    END;
    BEGIN
      PERFORM disclosure_private.install_text_v1('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V9999', 'نص OpenAI', 'Text OpenAI', ARRAY['OPENAI', 'DEEPSEEK']);
    EXCEPTION WHEN OTHERS THEN v_wrong_providers := SQLERRM;
    END;
    PERFORM disclosure_private.record_approval_v1('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V9999',
      encode(sha256(convert_to('نص', 'UTF8')), 'hex'), encode(sha256(convert_to('Text', 'UTF8')), 'hex'), ARRAY['OPENAI'],
      'ISR-01 0265 deploy-guard self-test (rolled back)');
    BEGIN
      PERFORM disclosure_private.install_text_v1('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V9999', 'نص', 'Text', ARRAY['OPENAI']);
    EXCEPTION WHEN OTHERS THEN v_unnamed_provider := SQLERRM;
    END;
    v_approved := disclosure_private.install_text_v1('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V9999', 'نص OpenAI', 'Text OpenAI', ARRAY['OPENAI']);
    RAISE EXCEPTION 'ISR01_0265_SELF_TEST_ROLLBACK';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'ISR01_0265_SELF_TEST_ROLLBACK' THEN RAISE; END IF;
  END;
  IF v_unapproved <> 'PROVIDER_DISCLOSURE_TEXT_NOT_APPROVED' OR v_wrong_digest <> 'PROVIDER_DISCLOSURE_TEXT_NOT_APPROVED'
     OR v_wrong_providers <> 'PROVIDER_DISCLOSURE_TEXT_NOT_APPROVED' OR v_unnamed_provider <> 'PROVIDER_DISCLOSURE_TEXT_PROVIDERS_MISMATCH'
     OR v_approved <> 'INSTALLED' THEN
    RAISE EXCEPTION 'ISR-01 0265: the installation guard does not refuse a text without its approved digest and providers (%, %, %, %, %)',
      v_unapproved, v_wrong_digest, v_wrong_providers, v_unnamed_provider, v_approved;
  END IF;
  IF EXISTS (SELECT 1 FROM disclosure_private.approved_texts) OR EXISTS (SELECT 1 FROM disclosure_private.texts) THEN
    RAISE EXCEPTION 'ISR-01 0265: the self-test left a row';
  END IF;
  -- Nothing here is a person's role's.
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'disclosure_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE'))
     OR EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'disclosure_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE'))
     OR EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated')
              AND (has_function_privilege(r.rolname, 'public.server_provider_disclosure_covered_v1(uuid,text,text,uuid)', 'EXECUTE')
                OR has_function_privilege(r.rolname, 'public.server_provider_disclosure_view_v1(uuid)', 'EXECUTE')
                OR has_function_privilege(r.rolname, 'public.server_decide_provider_disclosure_v1(uuid,uuid,text,text,text)', 'EXECUTE'))) THEN
    RAISE EXCEPTION 'ISR-01 0265: a disclosure internal or server function is reachable by an application role it must not be';
  END IF;
  -- The other consents stay as they are: COGNITIVE_ANALYSIS_V1 NOT installed (the cognition catalogue empty), 0257's coverage
  -- answer unchanged in form.
  IF EXISTS (SELECT 1 FROM cognition_private.consent_texts) THEN
    RAISE EXCEPTION 'ISR-01 0265: the cognition consent catalogue must stay empty';
  END IF;
END$$;
