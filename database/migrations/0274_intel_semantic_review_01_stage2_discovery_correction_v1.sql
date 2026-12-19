-- =====================================================================================================================
-- 0274 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 2 (Topic Intelligence), TARGETED SEMANTIC CORRECTION: the database
--        half of the discovery correction. 0270 - 0273 are not edited.
--
-- Authority: the Phase C implementation contract v1, CA-01 items 1, 3 and 6 (a re-attribution of a unit is a revision; it
-- is in force from its own instant on and never earlier), CA-02 (the establishment test is judged with the episode in
-- view; strands that turn out to be one subject count together), CA-06 (evidence ownership), CA-07 (nothing is refused
-- silently), §5.4 (additive migrations); the Product Owner's directive "Targeted Semantic Correction" of 2026-12-18.
--
-- WHAT THIS MIGRATION MAKES TRUE (every change is a new object or a declared, counted edit of a live definition):
--   1. THE INTERPRETATION'S IDENTITY IS A FAMILY. 0272 marked ONE prompt version (isr-01-interpretation-v1) as the
--      interpretation's identity. The interpretation's instructions are revised without a change of who it is, so the
--      guard now recognises every version of that one prompt (isr-01-interpretation-v<n>): a revised prompt is still
--      written by the marked interpretation writer of an ACTIVE person only, and a new prompt revision needs no migration.
--      cognition_private.interpretation_identity_v1() keeps answering the first version (0272's verifier reads it).
--   2. WHAT A UNIT BELONGS TO NOW, FOR THE INTERPRETATION WRITER. public.server_read_unit_attribution_v1 answers, for
--      units of the person, the topic each belongs to in the CURRENT understanding (0253's projection), or none. The
--      interpretation uses it for ONE decision: an earlier unit that its evidence cites for a subject that has now become
--      a topic is attributed to that topic only when the unit belongs to no topic. It fills in; it never takes a unit from
--      another topic (moving a unit stays consolidation's, with its own evidence).
--
-- WHAT IS NOT CHANGED: every person today is LEGACY for every responsibility; for them the guard never fires (no row
-- carries any version of the identity) and the reader answers nothing. No table, no column, no trigger is added; the
-- revision ledger (0242), its writer (0272), the read fence, the write fence and the temporal anchoring are untouched.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0274_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0274: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count',
        left(v_edit ->> 'from', 60);
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. The interpretation's identity: every version of the one interpretation prompt
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.is_interpretation_identity_v1(p_prompt_version text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p_prompt_version IS NOT NULL AND p_prompt_version ~ '^isr-01-interpretation-v[1-9][0-9]{0,3}$'
$$;

SELECT pg_temp.isr01_0274_edit('cognition_private.guard_interpretation_identity_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  IF (pg_catalog.to_jsonb(NEW) ->> TG_ARGV[0]) = cognition_private.interpretation_identity_v1()$e$,
    'to', $e$  IF cognition_private.is_interpretation_identity_v1(pg_catalog.to_jsonb(NEW) ->> TG_ARGV[0]) /* ISR-01 (0274): every version */$e$)));

DROP FUNCTION pg_temp.isr01_0274_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. The current attribution of units, for the interpretation writer
-- ---------------------------------------------------------------------------------------------------------------------
-- One row per unit of the person that has a committed unit result and is readable (not barred, its analysis permitted);
-- thread_id NULL = the unit belongs to no topic now. A barred topic is never named: a unit attributed to one is not
-- answered at all (it is neither "free" nor attributable here). Answers nothing unless INTERPRETATION is ACTIVE and the
-- person's analysis is permitted now.
CREATE FUNCTION public.server_read_unit_attribution_v1(p_user_id uuid, p_unit_ids uuid[])
RETURNS TABLE (cu_id uuid, thread_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_unit_ids IS NULL OR cardinality(p_unit_ids) > 256 OR array_position(p_unit_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'INTERPRETATION') m;
  IF v_mode IS DISTINCT FROM 'ACTIVE' THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  -- This read serves analysis: nothing while analysis is not permitted now (a pause, a withdrawal) - the preview's own rule.
  IF EXISTS (SELECT 1 FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id
              AND NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(h))) THEN RETURN; END IF;
  RETURN QUERY
    WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b)
    SELECT u.id, r.thread_id
      FROM public.conversation_units u
      JOIN LATERAL (SELECT x.thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
                     WHERE x.cu_id = u.id AND x.user_id = p_user_id LIMIT 1) r ON true
     WHERE u.id = ANY (p_unit_ids) AND u.user_id = p_user_id
       AND NOT EXISTS (SELECT 1 FROM bar WHERE (bar.kind = 'UNIT' AND bar.id = u.id) OR (bar.kind = 'SESSION' AND bar.id = u.session_id)
                                            OR (bar.kind = 'THREAD' AND bar.id = r.thread_id))
       AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs ee WHERE ee.evidence_id = u.source_turn_id AND NOT ee.analysis_permitted);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Privileges
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION cognition_private.is_interpretation_identity_v1(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION cognition_private.is_interpretation_identity_v1(text) FROM PUBLIC;
ALTER FUNCTION public.server_read_unit_attribution_v1(uuid, uuid[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_read_unit_attribution_v1(uuid, uuid[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_read_unit_attribution_v1(uuid, uuid[]) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Deploy guard
-- ---------------------------------------------------------------------------------------------------------------------
DO $guard$
DECLARE
  v_src text;
BEGIN
  SELECT pg_catalog.pg_get_functiondef('cognition_private.guard_interpretation_identity_v1()'::regprocedure) INTO v_src;
  IF v_src NOT LIKE '%is_interpretation_identity_v1(pg_catalog.to_jsonb(NEW) ->> TG_ARGV[0])%'
     OR v_src LIKE '%= cognition_private.interpretation_identity_v1()%'
     OR v_src NOT LIKE '%COGNITION_INTERPRETATION_IDENTITY_WITHOUT_WRITER%' THEN
    RAISE EXCEPTION 'ISR-01 0274: the identity guard does not read the identity family';
  END IF;
  IF NOT cognition_private.is_interpretation_identity_v1('isr-01-interpretation-v1')
     OR NOT cognition_private.is_interpretation_identity_v1('isr-01-interpretation-v2')
     OR cognition_private.is_interpretation_identity_v1('isr-01-consolidation-v1')
     OR cognition_private.is_interpretation_identity_v1('isr-01-interpretation-v')
     OR cognition_private.is_interpretation_identity_v1(NULL) THEN
    RAISE EXCEPTION 'ISR-01 0274: the identity family is not the interpretation prompt''s versions';
  END IF;
  IF has_function_privilege('anon', 'public.server_read_unit_attribution_v1(uuid, uuid[])', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.server_read_unit_attribution_v1(uuid, uuid[])', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.server_read_unit_attribution_v1(uuid, uuid[])', 'EXECUTE')
     OR has_function_privilege('authenticated', 'cognition_private.is_interpretation_identity_v1(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0274: privileges are not the governed ones';
  END IF;
END
$guard$;
