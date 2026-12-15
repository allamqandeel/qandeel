-- =====================================================================================================================
-- 0256 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 1 Final Corrective Round: the PROVIDER BINDING of the cognitive-
--        analysis consent (B-3 / DEC-18), ERASE-NOW WITHOUT PRIOR CONSENT (DEC-17) and the RESUME rule of the consent
--        presentation (DEC-19). Provisional number (the integrator may renumber it).
--
-- Authority: the Product Owner's "ARC 1 — Stage 1 Final Corrective Round" decisions (2026-12-15), binding over the Phase C
-- contract, its approval annex and DEC-01 … DEC-13:
--   DEC-18  the approved COGNITIVE_ANALYSIS_V1 text stays byte-exact; cognitive analysis is bound to OpenAI, the provider
--           the consent names; sending analysis data to any other provider without the matching consent is prevented
--           (B-3: refused BEFORE any data is sent); the text is never changed without the Product Copy Gate.
--   DEC-17  a person who never granted cognitive-analysis consent can erase their existing knowledge at once, including the
--           knowledge left from the transition period.
--   DEC-19  if analysis resumes while a newer consent version exists, the required consent is obtained BEFORE resuming; a
--           failed recording of a decline is never implied consent.
-- and the contract T-6 (the brain is GPT-6 Luna (OpenAI), embeddings text-embedding-3-small (OpenAI); unchanged), §4.2
-- (the text states "what leaves the server and to whom"), §4.9 (what leaves the server), §4.6 step 1 (exclusion in the
-- command's own transaction), DEC-04 (immediate prevention never relies on the erasure worker's cycle). The consent folder's
-- README: "a future change of data-processing provider requires an updated disclosure (a new version) and consent before
-- any data goes to the new provider".
--
-- 1. THE PROVIDERS OF A CONSENT VERSION (DEC-18). 0235's catalogue recorded the words of a version, not to whom they disclose
--    the processing. Each version now carries `analysis_providers` (text[], at least one, each a brain / embedding provider
--    the API knows: OPENAI, DEEPSEEK), as immutable as its words (a counted edit of 0235's guard: the retirement of a
--    version as current may change nothing else). The column is added while the catalogue is EMPTY (the deploy guard
--    refuses otherwise), so no installed row is ever back-filled.
--      cognition_private.install_consent_text_v2(version, ar, en, providers)   the operator act, providers named.
--      cognition_private.install_consent_text_v1(version, ar, en)              0235's act, kept (the verifiers' synthetic
--                                       texts use it): a counted edit makes it install through v2 with the contract's
--                                       providers (T-6: OpenAI). A version naming another provider can only be installed
--                                       through v2, by naming it.
--    The operator installer (database/install-cognitive-consent-text.mjs) installs COGNITIVE_ANALYSIS_V1 through v2 with
--    {OPENAI} and refuses unless the approved text itself names that provider in both languages. NOTHING IS INSTALLED HERE:
--    the catalogue stays EMPTY (DEC-01; the deploy guard).
--
-- 2. THE CONSENT IN FORCE COVERS A PROVIDER, OR IT DOES NOT (DEC-18 / B-3).
--      public.server_cognitive_provider_covered_v1(person, provider) -> boolean
--    whether the consent this person has IN FORCE names this provider:
--      GRANTED_CURRENT, PAUSED, VERSION_NOT_CURRENT   the person's own version (the head keeps it): its providers;
--      GATE_NOT_INSTALLED (the transition)            the contract's providers (T-6: OpenAI) - the binding holds before
--                                                     any text is installed, so no provider change can slip in through
--                                                     the transition;
--      NOT_GRANTED, WITHDRAWN                         no consent in force: no provider.
--    The API calls it BEFORE every cognitive-analysis provider call (model-router/cognitive-provider-binding.ts, at the one
--    composition seam of the structured brain and of the embedder): a provider the consent in force does not name is
--    refused before any data is sent. Whether analysis may run at all stays the 0235 / 0236 gates' (begin, evidence and
--    write fences); this answers only "to whom". A FUTURE PROVIDER CHANGE is therefore mechanical: switching MODEL_PROVIDER
--    to a provider the current version does not name refuses every analysis call, for every person, until a new version
--    naming it is installed (through v2) AND the person grants it (a person still on the older version is
--    VERSION_NOT_CURRENT: their version does not name the new provider).
--
-- 3. DEC-19: RESUME NEEDS THE CURRENT VERSION. 0235's resume returned a paused person to GRANTED under the version they had
--    paused, even when a newer version was current - a "resumed" person then sat VERSION_NOT_CURRENT, analysed by nobody,
--    told they had resumed. A counted edit of server_resume_cognitive_analysis_v1: when a current version exists and it is
--    not the person's, nothing is recorded and the answer is the typed VERSION_NOT_CURRENT; the person grants the current
--    version (0235's grant from PAUSED records GRANT and returns them to GRANTED_CURRENT: the consent is obtained BEFORE
--    analysis resumes). A refused resume changes no state, no epoch, no event.
--
-- 4. DEC-17: ERASE NOW WITHOUT PRIOR CONSENT. 0250's "delete everything QANDEEL understood about me, now" answered
--    NOT_GRANTED for a person who never granted (its reported gap), because 0237's consent erasure is keyed to a
--    withdrawal. A counted edit of server_erase_cognitive_understanding_now_v1 routes that person (head NOT_GRANTED: the
--    transition's GATE_NOT_INSTALLED and the post-installation NOT_GRANTED alike) to
--    cognition_private.erase_understanding_never_granted_v1, which REUSES 0237's machinery - its CONSENT_ERASURE scope
--    (every topic, Reading, information gap, analysis Memory chain and interpretation layer; KEPT: the account, the
--    conversations' evidence, the explicit "remember" Memories), its expansion, its gate, its steps, its resurrection guard
--    and its worker - in ONE transaction under the person's lock (0250 took it first):
--      a) the person's act ERASE (0235's advance: the EPOCH advances, the state stays NOT_GRANTED; no withdrawal is invented
--         for a consent never given). In-flight work is discarded at its commit, and evidence stamped before this act can
--         never found knowledge again (0236's evidence fence: its stamp's epoch is not the head's);
--      b) a CONSENT_ERASURE run with NO withdrawal (withdrawn_at NULL, command_id this command; 0237's CHECK is widened to
--         admit exactly that), EXPANDED here by 0237's own expansion - an expanded run is never re-judged, so nothing can
--         cancel the person's request (as 0250 fixes a withdrawal's closure);
--      c) IMMEDIATE EXCLUSION (DEC-04): every topic, Reading, Memory and emerging focus of the closure is barred at once by
--         0235's suppression mark (reason CONSENT_ERASURE, this command) - every read filter and write fence honours it from
--         the commit, whatever the passes still to come;
--      d) 0237's first pass, here (erase_run_v1, unchanged); a pass that needs another, or meets a contended row, leaves the
--         run to the CognitiveErasureWorker (DEC-04: automatic) - already out of use since (c).
--    Analysis is not stopped by it: in the transition the person's NEW conversations are analysed as before (DEC-17 erases
--    existing knowledge; it does not withdraw a consent that was never given).
--      public.server_cognitive_consent_view_v2(person)   0250's view (unchanged, the one truth) + the state of the person's
--                                                       latest DEC-17 erasure when they are not WITHDRAWN + whether any
--                                                       understanding is held (the Settings entry is offered only then).
--
-- Nothing here reads or writes conversation content, installs a text, activates a mode or calls a provider.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRECONDITIONS: what this migration composes, as the earlier migrations left it; the catalogue is empty
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cognition_private.consent_texts) THEN
    RAISE EXCEPTION 'ISR-01 0256: the cognitive consent catalogue must be EMPTY (its providers are added before any text exists)';
  END IF;
  IF to_regprocedure('public.server_erase_cognitive_understanding_now_v1(uuid,uuid)') IS NULL
     OR to_regprocedure('public.server_cognitive_consent_view_v1(uuid)') IS NULL
     OR to_regprocedure('public.server_resume_cognitive_analysis_v1(uuid,uuid)') IS NULL
     OR to_regprocedure('cognition_private.install_consent_text_v1(text,text,text)') IS NULL
     OR to_regprocedure('cognition_private.guard_consent_text_v1()') IS NULL
     OR to_regprocedure('cognition_private.expand_erasure_v1(cognition_private.erasure_runs)') IS NULL
     OR to_regprocedure('cognition_private.erase_run_v1(uuid,integer)') IS NULL
     OR to_regprocedure('cognition_private.advance_v1(uuid,uuid,text,text,text)') IS NULL
     OR to_regprocedure('cognition_private.analysis_memory_chain_v1(uuid,uuid[])') IS NULL
     OR to_regprocedure('cognition_private.memory_chains_v1(uuid,uuid[])') IS NULL THEN
    RAISE EXCEPTION 'ISR-01 0256: a 0235 / 0237 / 0250 piece this migration composes is missing';
  END IF;
END$$;

CREATE FUNCTION pg_temp.isr01_0256_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0256: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE PROVIDERS OF A CONSENT VERSION (DEC-18)
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.consent_texts ADD COLUMN analysis_providers text[] NOT NULL;
ALTER TABLE cognition_private.consent_texts ADD CONSTRAINT cognition_consent_texts_providers_check CHECK (
    cardinality(analysis_providers) BETWEEN 1 AND 4 AND array_position(analysis_providers, NULL) IS NULL
    AND analysis_providers <@ ARRAY['OPENAI', 'DEEPSEEK']::text[]);

-- 1a. 0235's immutability guard: a version's providers are as immutable as its words.
SELECT pg_temp.isr01_0256_edit('cognition_private.guard_consent_text_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$     AND NEW.text_en = OLD.text_en AND NEW.installed_at = OLD.installed_at AND OLD.is_current AND NOT NEW.is_current THEN$e$,
    'to', $e$     AND NEW.text_en = OLD.text_en AND NEW.installed_at = OLD.installed_at AND OLD.is_current AND NOT NEW.is_current
     -- ISR-01 (0256, DEC-18): the providers a version discloses are part of it.
     AND NEW.analysis_providers = OLD.analysis_providers THEN$e$)));

-- 1b. The operator act with the providers named.
CREATE FUNCTION cognition_private.install_consent_text_v2(p_version text, p_text_ar text, p_text_en text, p_analysis_providers text[])
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_analysis_providers IS NULL THEN RAISE EXCEPTION 'COGNITIVE_CONSENT_PROVIDERS_REQUIRED' USING ERRCODE = '22023'; END IF;
  UPDATE cognition_private.consent_texts t SET is_current = false WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.is_current;
  INSERT INTO cognition_private.consent_texts (purpose, version, text_ar, text_en, text_ar_sha256, text_en_sha256, is_current, analysis_providers)
  VALUES ('COGNITIVE_ANALYSIS', p_version, p_text_ar, p_text_en, encode(sha256(convert_to(p_text_ar, 'UTF8')), 'hex'),
          encode(sha256(convert_to(p_text_en, 'UTF8')), 'hex'), true,
          ARRAY(SELECT DISTINCT x FROM unnest(p_analysis_providers) x ORDER BY 1));
  RETURN QUERY SELECT 'INSTALLED'::text;
END$$;

-- 1c. 0235's act installs through v2 with the contract's providers (T-6: the brain and the embeddings are OpenAI's).
SELECT pg_temp.isr01_0256_edit('cognition_private.install_consent_text_v1(text,text,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  UPDATE cognition_private.consent_texts t SET is_current = false WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.is_current;
  INSERT INTO cognition_private.consent_texts (purpose, version, text_ar, text_en, text_ar_sha256, text_en_sha256, is_current)
  VALUES ('COGNITIVE_ANALYSIS', p_version, p_text_ar, p_text_en, encode(sha256(convert_to(p_text_ar, 'UTF8')), 'hex'),
          encode(sha256(convert_to(p_text_en, 'UTF8')), 'hex'), true);
  RETURN QUERY SELECT 'INSTALLED'::text;$e$,
    'to', $e$  -- ISR-01 (0256, DEC-18): through v2, with the contract's providers (T-6). Another provider is named only through v2.
  RETURN QUERY SELECT * FROM cognition_private.install_consent_text_v2(p_version, p_text_ar, p_text_en,
    cognition_private.contract_analysis_providers_v1());$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE CONSENT IN FORCE COVERS A PROVIDER (DEC-18 / B-3)
-- ---------------------------------------------------------------------------------------------------------------------
-- The contract's providers (T-6: GPT-6 Luna and text-embedding-3-small, both OpenAI): what the transition discloses and what
-- 0235's three-argument install names.
CREATE FUNCTION cognition_private.contract_analysis_providers_v1() RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT ARRAY['OPENAI']::text[] $$;

-- The providers the person's consent in force names (empty: none in force).
CREATE FUNCTION cognition_private.providers_in_force_v1(p_head cognition_private.consent_heads) RETURNS text[]
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_state text := cognition_private.state_of_v1(p_head);
BEGIN
  IF v_state = 'GATE_NOT_INSTALLED' THEN RETURN cognition_private.contract_analysis_providers_v1(); END IF;
  IF v_state IN ('GRANTED_CURRENT', 'PAUSED', 'VERSION_NOT_CURRENT') THEN
    RETURN coalesce((SELECT t.analysis_providers FROM cognition_private.consent_texts t
                      WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.version = p_head.consent_version), '{}'::text[]);
  END IF;
  RETURN '{}'::text[];
END$$;

CREATE FUNCTION public.server_cognitive_provider_covered_v1(p_user_id uuid, p_provider text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
BEGIN
  IF p_user_id IS NULL OR p_provider IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  IF NOT FOUND THEN
    -- no head yet: a person who never acted (0235 creates the head at their first command), as 0235's defaults state them
    IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user_id) THEN RETURN false; END IF;
    v_head.user_id := p_user_id; v_head.consent_state := 'NOT_GRANTED'; v_head.epoch := 1;
  END IF;
  RETURN p_provider = ANY (cognition_private.providers_in_force_v1(v_head));
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. DEC-19: RESUME NEEDS THE CURRENT VERSION
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0256_edit('public.server_resume_cognitive_analysis_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  IF v_head.consent_state <> 'PAUSED' THEN RETURN QUERY SELECT 'NOT_PAUSED'::text, v_head.epoch; RETURN; END IF;$e$,
    'to', $e$  IF v_head.consent_state <> 'PAUSED' THEN RETURN QUERY SELECT 'NOT_PAUSED'::text, v_head.epoch; RETURN; END IF;
  -- ISR-01 (0256, DEC-19): a newer version is current - its consent is obtained BEFORE analysis resumes (the person grants it);
  -- nothing is recorded here.
  IF EXISTS (SELECT 1 FROM cognition_private.consent_texts t
              WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.is_current AND t.version IS DISTINCT FROM v_head.consent_version) THEN
    RETURN QUERY SELECT 'VERSION_NOT_CURRENT'::text, v_head.epoch; RETURN;
  END IF;$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. DEC-17: ERASE NOW WITHOUT PRIOR CONSENT
-- ---------------------------------------------------------------------------------------------------------------------
-- 0235: the person's act ERASE (the epoch advances; the state is kept).
ALTER TABLE cognition_private.consent_events DROP CONSTRAINT cognition_consent_events_act_check;
ALTER TABLE cognition_private.consent_events ADD CONSTRAINT cognition_consent_events_act_check
    CHECK (act IN ('GRANT', 'PAUSE', 'RESUME', 'WITHDRAW', 'SUPPRESS', 'ERASE'));

-- 0237: a CONSENT_ERASURE run is a withdrawal's (withdrawn_at) OR the request of a person who never granted (DEC-17: no
-- withdrawal, the command that asked for it).
ALTER TABLE cognition_private.erasure_runs DROP CONSTRAINT cognition_erasure_runs_origin_check;
ALTER TABLE cognition_private.erasure_runs ADD CONSTRAINT cognition_erasure_runs_origin_check CHECK (
    (origin = 'OWNER_DELETION' AND subject_kind IN ('MEMORY', 'READING', 'THREAD', 'SESSION') AND subject_id IS NOT NULL
        AND command_id IS NOT NULL AND withdrawn_at IS NULL)
 OR (origin = 'CONSENT_ERASURE' AND subject_kind IS NULL AND subject_id IS NULL AND withdrawn_at IS NOT NULL)
 OR (origin = 'CONSENT_ERASURE' AND subject_kind IS NULL AND subject_id IS NULL AND withdrawn_at IS NULL AND command_id IS NOT NULL));
CREATE UNIQUE INDEX cognition_erasure_runs_request_command_idx ON cognition_private.erasure_runs (command_id)
    WHERE origin = 'CONSENT_ERASURE' AND withdrawn_at IS NULL;

-- 0237's re-judgement of a PENDING consent erasure (is the withdrawal still in force and due?) concerns a withdrawal's run
-- only: a request run has no withdrawal to re-judge and is never cancelled (it is expanded in its own command anyway).
SELECT pg_temp.isr01_0256_edit('cognition_private.erase_run_v1(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      IF v_run.state = 'PENDING' AND v_run.origin = 'CONSENT_ERASURE'
         AND NOT (v_head.consent_state = 'WITHDRAWN'$e$,
    'to', $e$      IF v_run.state = 'PENDING' AND v_run.origin = 'CONSENT_ERASURE'
         AND v_run.withdrawn_at IS NOT NULL   -- ISR-01 (0256, DEC-17): a request run (no withdrawal) is never re-judged
         AND NOT (v_head.consent_state = 'WITHDRAWN'$e$)));

-- The person's request, never granted (called by 0250's command, which holds the person's lock EXCLUSIVE and has already
-- answered a repeated or conflicting command id).
CREATE FUNCTION cognition_private.erase_understanding_never_granted_v1(p_user_id uuid, p_command_id uuid)
RETURNS TABLE (outcome text, run_state text, withdrawn_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_head cognition_private.consent_heads;
  v_run cognition_private.erasure_runs;
  v_residue text[];
  v_state text;
BEGIN
  v_head := cognition_private.lock_person_v1(p_user_id, true);              -- re-entrant: the caller's lock
  IF v_head.user_id IS NULL OR v_head.consent_state <> 'NOT_GRANTED' THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- a) the person's act: the epoch advances (in-flight work discarded; earlier evidence never founds knowledge again).
  v_head := cognition_private.advance_v1(p_user_id, p_command_id, 'ERASE', 'NOT_GRANTED', NULL);
  -- b) 0237's consent-erasure scope, for this request; its closure fixed here (0237's expansion, exactly as erase_run_v1
  --    runs it on a PENDING run): an expanded run is completed, never cancelled.
  INSERT INTO cognition_private.erasure_runs (user_id, origin, command_id) VALUES (p_user_id, 'CONSENT_ERASURE', p_command_id)
  RETURNING * INTO v_run;
  PERFORM pg_catalog.set_config('cognition.erasure', pg_catalog.txid_current()::text, true);
  v_residue := cognition_private.expand_erasure_v1(v_run);
  UPDATE cognition_private.erasure_runs r SET state = 'EXPANDED', expanded_at = pg_catalog.clock_timestamp(),
         residue_classes = CASE WHEN cardinality(v_residue) = 0 THEN NULL ELSE v_residue END, updated_at = pg_catalog.clock_timestamp()
   WHERE r.id = v_run.id RETURNING * INTO v_run;
  PERFORM pg_catalog.set_config('cognition.erasure', '', true);
  -- c) DEC-04: the closure's knowledge is out of use from this commit, whatever the passes still to come.
  INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
  SELECT p_user_id, s.kind, s.id, 'CONSENT_ERASURE', p_command_id FROM cognition_private.erasure_run_subjects s
   WHERE s.run_id = v_run.id AND s.kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')
  ON CONFLICT (user_id, subject_kind, subject_id) DO NOTHING;
  -- d) 0237's first pass, here; the worker completes anything a pass left.
  SELECT e.run_state INTO v_state FROM cognition_private.erase_run_v1(v_run.id, 64) e;
  RETURN QUERY SELECT CASE v_state WHEN 'ERASED' THEN 'ERASED' WHEN 'BLOCKED' THEN 'BLOCKED' ELSE 'ERASING' END, v_state, NULL::timestamptz;
END$$;

SELECT pg_temp.isr01_0256_edit('public.server_erase_cognitive_understanding_now_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  ELSIF v_head.consent_state <> 'WITHDRAWN' THEN
    RETURN QUERY SELECT 'NOT_GRANTED'::text, NULL::text, NULL::timestamptz; RETURN;
  END IF;$e$,
    'to', $e$  ELSIF v_head.consent_state <> 'WITHDRAWN' THEN
    -- ISR-01 (0256, DEC-17): never granted - the existing knowledge is erased now, without inventing a withdrawal.
    RETURN QUERY SELECT * FROM cognition_private.erase_understanding_never_granted_v1(p_user_id, p_command_id); RETURN;
  END IF;$e$)));

-- Whether QANDEEL holds any understanding of the person now (the Settings entry is offered only then): a topic's ground
-- (an emerging focus) or a unit's interpretation in any of their conversations, a Reading, or an analysis Memory chain.
CREATE FUNCTION cognition_private.understanding_held_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversation_sessions s
                  WHERE s.user_id = p_user_id
                    AND (EXISTS (SELECT 1 FROM public.conversation_emerging_focuses f WHERE f.session_id = s.id AND f.user_id = p_user_id)
                      OR EXISTS (SELECT 1 FROM public.conversation_unit_focus_semantics fs WHERE fs.session_id = s.id AND fs.user_id = p_user_id)))
      OR EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.user_id = p_user_id)
      OR EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.user_id = p_user_id)
      OR EXISTS (SELECT 1 FROM public.memories m WHERE m.user_id = p_user_id
                    AND cognition_private.analysis_memory_chain_v1(p_user_id, cognition_private.memory_chains_v1(p_user_id, ARRAY[m.id])))
$$;

CREATE FUNCTION public.server_cognitive_consent_view_v2(p_user_id uuid)
RETURNS TABLE (consent_state text, consent_version text, current_version text, analysis_permitted boolean, knowledge_usable boolean,
               withdrawn_at timestamptz, erase_due_at timestamptz, text_ar text, text_en text, text_ar_sha256 text, text_en_sha256 text,
               deferred_version text, ask_now boolean, erasure_state text, understanding_held boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v record;
  v_erasure text;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v FROM public.server_cognitive_consent_view_v1(p_user_id);
  v_erasure := v.erasure_state;
  IF v.consent_state IN ('NOT_GRANTED', 'GATE_NOT_INSTALLED') THEN
    SELECT r.state INTO v_erasure FROM cognition_private.erasure_runs r
     WHERE r.user_id = p_user_id AND r.origin = 'CONSENT_ERASURE' AND r.withdrawn_at IS NULL
     ORDER BY r.requested_at DESC, r.id LIMIT 1;
  END IF;
  RETURN QUERY SELECT v.consent_state, v.consent_version, v.current_version, v.analysis_permitted, v.knowledge_usable, v.withdrawn_at,
    v.erase_due_at, v.text_ar, v.text_en, v.text_ar_sha256, v.text_en_sha256, v.deferred_version, v.ask_now, v_erasure,
    cognition_private.understanding_held_v1(p_user_id);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES: default-deny; the internals belong to no application role; the server functions are service_role's only
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.install_consent_text_v2(text,text,text,text[])',
      'cognition_private.contract_analysis_providers_v1()', 'cognition_private.providers_in_force_v1(cognition_private.consent_heads)',
      'cognition_private.erase_understanding_never_granted_v1(uuid,uuid)', 'cognition_private.understanding_held_v1(uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_cognitive_provider_covered_v1(uuid,text)', 'public.server_cognitive_consent_view_v2(uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD: the catalogue is still empty; this migration's edits are in place; nothing is reachable by a person's role
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  IF EXISTS (SELECT 1 FROM cognition_private.consent_texts) THEN
    RAISE EXCEPTION 'ISR-01 0256: the cognitive consent catalogue must stay empty (installing the text is a separate, forbidden-until-proven act)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0256: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated')
              AND (has_function_privilege(r.rolname, 'public.server_cognitive_provider_covered_v1(uuid,text)', 'EXECUTE')
                OR has_function_privilege(r.rolname, 'public.server_cognitive_consent_view_v2(uuid)', 'EXECUTE'))) THEN
    RAISE EXCEPTION 'ISR-01 0256: a server function is reachable by a person''s role';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.guard_consent_text_v1()'::regprocedure)
       NOT LIKE '%ISR-01 (0256, DEC-18)%AND NEW.analysis_providers = OLD.analysis_providers THEN%' THEN
    RAISE EXCEPTION 'ISR-01 0256: the consent text guard does not keep the providers immutable';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.install_consent_text_v1(text,text,text)'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0256, DEC-18)%cognition_private.install_consent_text_v2(%' OR v_src LIKE '%INSERT INTO%' THEN
    RAISE EXCEPTION 'ISR-01 0256: 0235''s install act does not install through v2';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_resume_cognitive_analysis_v1(uuid,uuid)'::regprocedure)
       NOT LIKE '%ISR-01 (0256, DEC-19)%''VERSION_NOT_CURRENT''%' THEN
    RAISE EXCEPTION 'ISR-01 0256: the resume does not require the current version';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_erase_cognitive_understanding_now_v1(uuid,uuid)'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0256, DEC-17)%cognition_private.erase_understanding_never_granted_v1(p_user_id, p_command_id)%'
     OR v_src NOT LIKE '%v_head := cognition_private.advance_v1(p_user_id, p_command_id, ''WITHDRAW'', ''WITHDRAWN'', NULL);%'
     OR v_src NOT LIKE '%cognition_private.erase_run_v1(v_run.id, 64)%' THEN
    RAISE EXCEPTION 'ISR-01 0256: the erase-now command lost 0250''s withdrawal path or lacks the DEC-17 route';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erase_run_v1(uuid,integer)'::regprocedure)
       NOT LIKE '%v_run.withdrawn_at IS NOT NULL   -- ISR-01 (0256, DEC-17)%' THEN
    RAISE EXCEPTION 'ISR-01 0256: a request run could be re-judged and cancelled';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conname = 'cognition_consent_texts_providers_check'
                  AND c.conrelid = 'cognition_private.consent_texts'::regclass)
     OR (SELECT a.attnotnull FROM pg_attribute a WHERE a.attrelid = 'cognition_private.consent_texts'::regclass
           AND a.attname = 'analysis_providers') IS NOT TRUE THEN
    RAISE EXCEPTION 'ISR-01 0256: a consent version does not carry its providers';
  END IF;
END$$;
