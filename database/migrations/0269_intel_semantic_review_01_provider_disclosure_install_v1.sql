-- =====================================================================================================================
-- 0269 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 1 closure: the APPROVED provider disclosures (QAN-BL-AI-01) are
--        recorded and INSTALLED, and their ENFORCEMENT is a separate act that stays OFF.
--
-- Authority: the Product Owner's "QANDEEL — AI-01 Disclosure Approval & Stage 1 Closure" (2026-12-17): A-01 … A-10 approved
-- verbatim in Arabic and English (A-02 without «عند توفرها» / "once they are available": calls are available), the buttons
-- «أوافق» / "I agree" and «لا أوافق الآن» / "Not now" (DEC-01, reused); and the binding product decisions:
--   - a Shared World needs the agreement of every CURRENT member before QANDEEL processes its content, and the processing
--     stops when a member who has not agreed joins, or when a member withdraws (declines) - APPROVED (0265's members' rule,
--     unchanged: it is evaluated at every send);
--   - the reply, cognitive-analysis, Shared World and Public World agreements stay independent; agreeing to the replies never
--     lets analytical knowledge reach a provider the cognitive-analysis consent does not cover (0257 / 0260, unchanged);
--   - the texts are installed HERE, and installing them is separated from requiring people to agree: no new agreement is
--     activated, and no current conversation is interrupted by the installation.
--
-- 1. ENFORCEMENT, separate from installation. disclosure_private.enforcement holds one row per service whose agreement is
--    REQUIRED; it starts EMPTY and only the operator act disclosure_private.start_enforcement_v1 (no application role) adds a
--    row, and only for a service with a current installed text. A row is never changed or removed.
--    A service's text is IN FORCE when it is installed as current AND its enforcement has started. While it is not in force
--    the person is in the transition exactly as before any installation: 0265's state is NOT_INSTALLED, the view serves no
--    text and asks nothing, an act answers VERSION_NOT_CURRENT, and server_provider_disclosure_covered_v1 answers covered.
--    Redefined for that (signatures, owners and grants unchanged; every other line as 0265 wrote it):
--      disclosure_private.state_v1                      the current text counts only when in force;
--      public.server_provider_disclosure_view_v1        serves the text of the in-force version only;
--      public.server_decide_provider_disclosure_v1      an act needs an in-force version.
--    server_provider_disclosure_covered_v1 is NOT redefined: it reads state_v1.
-- 2. THE APPROVAL AND THE INSTALLATION: the three approved texts (their SHA-256 and providers {DEEPSEEK, OPENAI}) are recorded
--    in the approval register and installed as current through 0265's guarded operator acts.
-- 3. POSTCONDITION: exactly these three approvals and current texts, byte-exact; NO enforcement row; no person's act; nothing
--    reachable by an application role. The cognitive-analysis consent (0235) is not touched.
--
-- Nothing here reads or writes conversation content, activates a consent or a mode, or calls a provider.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRECONDITIONS: 0265 is installed and its catalogue is still empty
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('disclosure_private.state_v1(uuid,text)') IS NULL
     OR to_regprocedure('public.server_provider_disclosure_covered_v1(uuid,text,text,uuid)') IS NULL
     OR to_regprocedure('disclosure_private.install_text_v1(text,text,text,text,text[])') IS NULL THEN
    RAISE EXCEPTION 'ISR-01 0269: 0265 is missing';
  END IF;
  IF to_regclass('disclosure_private.enforcement') IS NOT NULL THEN
    RAISE EXCEPTION 'ISR-01 0269: the enforcement register already exists';
  END IF;
  IF EXISTS (SELECT 1 FROM disclosure_private.approved_texts) OR EXISTS (SELECT 1 FROM disclosure_private.texts)
     OR EXISTS (SELECT 1 FROM disclosure_private.decisions) THEN
    RAISE EXCEPTION 'ISR-01 0269: the disclosure catalogue is not empty';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. ENFORCEMENT: a separate, append-only operator register, EMPTY
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE disclosure_private.enforcement (
    service text NOT NULL,
    started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    reference text NOT NULL,
    CONSTRAINT disclosure_enforcement_pk PRIMARY KEY (service),
    CONSTRAINT disclosure_enforcement_service_check CHECK (service IN ('REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD')),
    CONSTRAINT disclosure_enforcement_reference_check CHECK (length(btrim(reference)) BETWEEN 1 AND 200)
);
CREATE TRIGGER disclosure_enforcement_immutable BEFORE UPDATE OR DELETE ON disclosure_private.enforcement
    FOR EACH ROW EXECUTE FUNCTION disclosure_private.guard_immutable_v1();

-- Is the service's current text in force (installed as current AND its enforcement started)?
CREATE FUNCTION disclosure_private.in_force_v1(p_service text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $f$
  SELECT EXISTS (SELECT 1 FROM disclosure_private.enforcement e WHERE e.service = p_service)
     AND EXISTS (SELECT 1 FROM disclosure_private.texts t WHERE t.service = p_service AND t.is_current)
$f$;

-- The operator act (no application role): start requiring agreement for one service. A later, separate decision.
CREATE FUNCTION disclosure_private.start_enforcement_v1(p_service text, p_reference text)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM disclosure_private.texts t WHERE t.service = p_service AND t.is_current) THEN
    RAISE EXCEPTION 'PROVIDER_DISCLOSURE_NOT_INSTALLED' USING ERRCODE = '55000';
  END IF;
  INSERT INTO disclosure_private.enforcement (service, reference) VALUES (p_service, p_reference);
  RETURN 'ENFORCED';
END$f$;

-- 0265's state, with the current text counted only when in force (every other line unchanged).
CREATE OR REPLACE FUNCTION disclosure_private.state_v1(p_user_id uuid, p_service text)
RETURNS TABLE (state text, decided_version text, current_version text, current_providers text[])
LANGUAGE plpgsql STABLE SET search_path = '' AS $f$
#variable_conflict use_column
DECLARE
  v_current disclosure_private.texts;
  v_latest disclosure_private.decisions;
BEGIN
  SELECT * INTO v_current FROM disclosure_private.texts t
   WHERE t.service = p_service AND t.is_current AND disclosure_private.in_force_v1(p_service);
  SELECT * INTO v_latest FROM disclosure_private.decisions d WHERE d.user_id = p_user_id AND d.service = p_service ORDER BY d.seq DESC LIMIT 1;
  IF v_current.version IS NULL THEN
    RETURN QUERY SELECT 'NOT_INSTALLED'::text, v_latest.version, NULL::text, NULL::text[]; RETURN;
  END IF;
  RETURN QUERY SELECT CASE WHEN v_latest.version IS NULL THEN 'NOT_ASKED'
                           WHEN v_latest.version <> v_current.version THEN 'VERSION_NOT_CURRENT'
                           WHEN v_latest.decision = 'AGREED' THEN 'AGREED'
                           ELSE 'DECLINED' END,
                      v_latest.version, v_current.version, v_current.providers;
END$f$;

-- 0265's view, serving the text of the in-force version only.
CREATE OR REPLACE FUNCTION public.server_provider_disclosure_view_v1(p_user_id uuid)
RETURNS TABLE (service text, state text, decided_version text, current_version text, providers text[], text_ar text, text_en text,
               text_ar_sha256 text, text_en_sha256 text, ask_now boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
#variable_conflict use_column
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'PROVIDER_DISCLOSURE_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  RETURN QUERY
    SELECT v.service, s.state, s.decided_version, s.current_version, s.current_providers, t.text_ar, t.text_en, t.text_ar_sha256,
           t.text_en_sha256, s.state IN ('NOT_ASKED', 'VERSION_NOT_CURRENT')
      FROM (VALUES (1, 'REPLY'), (2, 'SHARED_WORLD'), (3, 'PUBLIC_WORLD')) AS v(ord, service)
      CROSS JOIN LATERAL disclosure_private.state_v1(p_user_id, v.service) s
      LEFT JOIN disclosure_private.texts t ON t.service = v.service AND t.is_current AND t.version = s.current_version
     ORDER BY v.ord;
END$f$;

-- 0265's act, needing an in-force version (every other line unchanged).
CREATE OR REPLACE FUNCTION public.server_decide_provider_disclosure_v1(p_user_id uuid, p_command_id uuid, p_service text, p_version text, p_decision text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $f$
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
  SELECT t.version INTO v_current FROM disclosure_private.texts t
   WHERE t.service = p_service AND t.is_current AND disclosure_private.in_force_v1(p_service);
  IF v_current IS NULL OR v_current <> p_version THEN RETURN QUERY SELECT 'VERSION_NOT_CURRENT'::text; RETURN; END IF;
  INSERT INTO disclosure_private.decisions (user_id, command_id, service, version, decision)
  VALUES (p_user_id, p_command_id, p_service, p_version, p_decision);
  RETURN QUERY SELECT p_decision;
END$f$;

DO $$
DECLARE
  fn text;
BEGIN
  REVOKE ALL ON TABLE disclosure_private.enforcement FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE disclosure_private.enforcement FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE disclosure_private.enforcement FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN REVOKE ALL ON TABLE disclosure_private.enforcement FROM service_role; END IF;
  FOREACH fn IN ARRAY ARRAY['disclosure_private.in_force_v1(text)', 'disclosure_private.start_enforcement_v1(text,text)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE APPROVAL AND THE INSTALLATION (0265's guarded operator acts; the guard refuses anything but these exact bytes)
-- ---------------------------------------------------------------------------------------------------------------------
-- REPLY (A-01, A-02, A-03, A-04)
SELECT disclosure_private.record_approval_v1('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V1',
  'a2b37dcc66951bd6e8a40c801a057b7bb89d3b8f410d3cac7980029271291ead',
  '3c7ed5b97e27f0ec82c05c710bebeb4093a3f2251554ffaab2c9415a82e0d664',
  ARRAY['DEEPSEEK', 'OPENAI'], 'Product Owner, "QANDEEL - AI-01 Disclosure Approval & Stage 1 Closure", 2026-12-17 (AI-01 COPY APPROVED)');
SELECT disclosure_private.install_text_v1('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V1',
  E'ردود قنديل\n\nلكي يكتب قنديل ردوده في المحادثات المكتوبة والصوتية، وفي المكالمات، تُرسل رسالتك، أو كلامك بعد تحويله إلى نص، مع جزء من المحادثة وما يعرفه قنديل عنك مما يساعده على الرد، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.\n\nلا يستطيع قنديل حذف ما سبق إرساله إليها مباشرةً.\n\nدون موافقتك، لا يستطيع قنديل كتابة ردوده.',
  E'QANDEEL''s replies\n\nSo that QANDEEL can write its replies in written and voice conversations, and in calls, your message, or your speech once turned into text, is sent to OpenAI or DeepSeek, depending on the model in use, together with part of the conversation and what QANDEEL knows about you that helps it reply.\n\nQANDEEL cannot directly delete what has already been sent there.\n\nWithout your consent, QANDEEL cannot write its replies.',
  ARRAY['DEEPSEEK', 'OPENAI']);

-- SHARED_WORLD (A-05, A-06, A-07)
SELECT disclosure_private.record_approval_v1('SHARED_WORLD', 'PROVIDER_DISCLOSURE_SHARED_WORLD_V1',
  'dba13d6606ac96e52decdca6ef46d92872247113d10df01b834ad02c03944095',
  'f798c93277234ac89aaa6293dda413fbe4324e9605b1dba2c4c76e53744441ae',
  ARRAY['DEEPSEEK', 'OPENAI'], 'Product Owner, "QANDEEL - AI-01 Disclosure Approval & Stage 1 Closure", 2026-12-17 (AI-01 COPY APPROVED)');
SELECT disclosure_private.install_text_v1('SHARED_WORLD', 'PROVIDER_DISCLOSURE_SHARED_WORLD_V1',
  E'قنديل في العالم المشترك\n\nلكي يفهم قنديل ما يُكتب في العالم المشترك وينظمه ويرد فيه، تُرسل رسائل أعضائه وأسماؤهم، وما يعرفه قنديل عن هذا العالم، وما سمح أعضاؤه بمشاركته فيه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.\n\nلا يستطيع قنديل حذف ما سبق إرساله إليها مباشرةً.',
  E'QANDEEL in Shared World\n\nSo that QANDEEL can understand, organise and reply to what is written in a Shared World, its members'' messages and names, what QANDEEL knows about that World and what its members allowed to be shared there are sent to OpenAI or DeepSeek, depending on the model in use.\n\nQANDEEL cannot directly delete what has already been sent there.',
  ARRAY['DEEPSEEK', 'OPENAI']);

-- PUBLIC_WORLD (A-08, A-09, A-10)
SELECT disclosure_private.record_approval_v1('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V1',
  '18303d26280fd9551d0b01cc7be62683d075f7e8973aefcc76cc849816751a54',
  '34fa07aae5bc8b065d1a0134876cc69145278e6880c7e108c2cdaa9b22167e84',
  ARRAY['DEEPSEEK', 'OPENAI'], 'Product Owner, "QANDEEL - AI-01 Disclosure Approval & Stage 1 Closure", 2026-12-17 (AI-01 COPY APPROVED)');
SELECT disclosure_private.install_text_v1('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V1',
  E'قنديل في العالم العام\n\nلكي يفهم قنديل ما يُنشر في العالم العام ويرد في نقاشاته عندما يُطلب منه ذلك، يُرسل نص ما تنشره فيه وما تكتبه عنه، والنقاش الذي يُطلب منه الرد فيه مع موضوعه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.\n\nلا يستطيع قنديل حذف ما سبق إرساله إليها مباشرةً.',
  E'QANDEEL in Public World\n\nSo that QANDEEL can understand what is published in Public World and reply in its discussions when asked, the text of what you publish there and what you write about it, and the discussion it is asked to reply in, with its topic, are sent to OpenAI or DeepSeek, depending on the model in use.\n\nQANDEEL cannot directly delete what has already been sent there.',
  ARRAY['DEEPSEEK', 'OPENAI']);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. POSTCONDITION
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT count(*) FROM disclosure_private.approved_texts) <> 3
     OR (SELECT count(*) FROM disclosure_private.texts) <> 3
     OR EXISTS (
       SELECT 1 FROM (VALUES
        ('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V1', 'a2b37dcc66951bd6e8a40c801a057b7bb89d3b8f410d3cac7980029271291ead', '3c7ed5b97e27f0ec82c05c710bebeb4093a3f2251554ffaab2c9415a82e0d664'),
        ('SHARED_WORLD', 'PROVIDER_DISCLOSURE_SHARED_WORLD_V1', 'dba13d6606ac96e52decdca6ef46d92872247113d10df01b834ad02c03944095', 'f798c93277234ac89aaa6293dda413fbe4324e9605b1dba2c4c76e53744441ae'),
        ('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V1', '18303d26280fd9551d0b01cc7be62683d075f7e8973aefcc76cc849816751a54', '34fa07aae5bc8b065d1a0134876cc69145278e6880c7e108c2cdaa9b22167e84')) AS x(service, version, ar, en)
        WHERE NOT EXISTS (SELECT 1 FROM disclosure_private.texts t JOIN disclosure_private.approved_texts a USING (service, version)
                           WHERE t.service = x.service AND t.version = x.version AND t.is_current
                             AND t.text_ar_sha256 = x.ar AND t.text_en_sha256 = x.en AND a.text_ar_sha256 = x.ar AND a.text_en_sha256 = x.en
                             AND t.providers = ARRAY['DEEPSEEK', 'OPENAI'] AND a.providers = ARRAY['DEEPSEEK', 'OPENAI'])) THEN
    RAISE EXCEPTION 'ISR-01 0269: the approved texts are not installed byte-exact';
  END IF;
  -- Installation is not enforcement: nothing is required of anyone, and nobody has acted.
  IF EXISTS (SELECT 1 FROM disclosure_private.enforcement) OR EXISTS (SELECT 1 FROM disclosure_private.decisions)
     OR disclosure_private.in_force_v1('REPLY') OR disclosure_private.in_force_v1('SHARED_WORLD') OR disclosure_private.in_force_v1('PUBLIC_WORLD') THEN
    RAISE EXCEPTION 'ISR-01 0269: a disclosure is in force; installation must not start enforcement';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'disclosure_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE'))
     OR EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'disclosure_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0269: a disclosure internal is reachable by an application role';
  END IF;
END$$;
