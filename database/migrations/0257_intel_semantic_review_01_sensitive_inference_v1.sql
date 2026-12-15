-- =====================================================================================================================
-- 0257 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 1 Final Corrective Round, B-4: SENSITIVE INFERENCE in STORAGE and
--        USE. Provisional number (integration may renumber it).
--
-- Authority: the Product Owner's Final Corrective Round (2026-12-15, docs/e2e/intel-semantic-review-01/
-- QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE1_FINAL_CORRECTIVE_DECISIONS_v1.md) B-4: "Prevent: forming sensitive cognitive
-- hypotheses that are not grounded in an explicit disclosure by the user. Applies to: knowledge and hypothesis formation,
-- storage and use, not final capture only. Limit: this protection must not become a general restriction"; the approved
-- consent text COGNITIVE_ANALYSIS_V1 («ولا يستنتج معلومات حساسة لم تذكرها بنفسك»); the Phase C contract §4.x "Sensitive
-- matters", CA-03 and §10 A2-R4 / CB-9.
--
-- FORMATION is the API's (cognition/sensitive-inference.ts): a Reading, a Retrieval Key, a topic name or a live label that
-- names a sensitive matter the person's own words do not state is refused BEFORE storage. This migration covers what was
-- stored BEFORE that check existed: the re-evaluation job (sensitive-inference-reevaluation.service.ts) runs the SAME check
-- over the person's stored Readings and QANDEEL's topic names and records each violation here; from that moment the item is
-- never used, retrieved, shown or spoken.
--
-- 1. cognition_private.sensitive_inference_exclusions: one content-free row per excluded item - (person, kind READING |
--    THREAD_NAME, id, the rule version, the category codes). No text. Cascades with the account, the Reading and the topic
--    (an erased item leaves no exclusion behind); default-deny; written only by the server function below.
-- 2. THE BARS (one engine: the read fence every reader already goes through, by counted CREATE OR REPLACE edits of the
--    live definitions, after 0249's edits and keeping them):
--      cognition_private.reading_barred_v1 / barred_ids_v1 (0236, edited by 0247 / 0249): an excluded Reading is barred like
--        a deleted one - every reply door (v5, unified), retrieval and its index, the write fence (nothing new rests on it),
--        the owner's view and the Replay analysis read through them;
--      cognition_private.current_thread_names_v1 (0253, THE current-names relation of every present reader): an excluded
--        QANDEEL name is not read, so the person's own words name the topic again (the readers' own precedence, unchanged).
--    REVERSIBLE by construction: nothing is deleted or rewritten; the Reading and the name stay stored (and are erased with
--    the person's deletion, withdrawal or account as before). Historical Replay is untouched: the as-of name resolver
--    (replay_private.resolve_thread_name_at_v1) still reads 0210's first name for finalised history (A1-H1) - reported.
-- 3. public.server_read_sensitive_inference_review_v1 / server_record_sensitive_inference_exclusions_v1 (service_role): the
--    re-evaluation job's page of stored items with the person's own words they rest on (a Reading: its SUPPORTING Memory
--    contents; a name: the person's units of the conversation that established the topic and of every conversation its identity
--    evidence binds), and its recorder. Neither
--    reads an activation mode; the API records each exclusion's content-free decision record (0235).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE EXCLUSIONS
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.sensitive_inference_exclusions (
    user_id uuid NOT NULL,
    subject_kind text NOT NULL,
    subject_id uuid NOT NULL,
    hypothesis_id uuid,
    thread_id uuid,
    rule_version text NOT NULL,
    categories text[] NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_sensitive_exclusions_pk PRIMARY KEY (user_id, subject_kind, subject_id),
    CONSTRAINT cognition_sensitive_exclusions_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_sensitive_exclusions_reading_fk FOREIGN KEY (hypothesis_id, user_id)
        REFERENCES public.hypotheses (id, user_id) ON DELETE CASCADE,
    CONSTRAINT cognition_sensitive_exclusions_thread_fk FOREIGN KEY (thread_id) REFERENCES public.conversation_threads (id) ON DELETE CASCADE,
    CONSTRAINT cognition_sensitive_exclusions_kind_check CHECK (CASE subject_kind
        WHEN 'READING' THEN hypothesis_id = subject_id AND thread_id IS NULL
        WHEN 'THREAD_NAME' THEN thread_id = subject_id AND hypothesis_id IS NULL
        ELSE false END),
    CONSTRAINT cognition_sensitive_exclusions_rule_check CHECK (rule_version ~ '^[A-Za-z0-9_.:-]{1,64}$'),
    CONSTRAINT cognition_sensitive_exclusions_categories_check CHECK (
        cardinality(categories) BETWEEN 1 AND 8
        AND categories <@ ARRAY['HEALTH', 'BELIEF', 'SEXUALITY', 'POLITICS', 'ETHNIC_ORIGIN', 'GENDER_IDENTITY', 'CRIMINAL_HISTORY']::text[])
);
CREATE INDEX cognition_sensitive_exclusions_hypothesis_idx ON cognition_private.sensitive_inference_exclusions (hypothesis_id) WHERE hypothesis_id IS NOT NULL;
CREATE INDEX cognition_sensitive_exclusions_thread_idx ON cognition_private.sensitive_inference_exclusions (thread_id) WHERE thread_id IS NOT NULL;
ALTER TABLE cognition_private.sensitive_inference_exclusions OWNER TO postgres;
ALTER TABLE cognition_private.sensitive_inference_exclusions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.sensitive_inference_exclusions FROM PUBLIC;

-- The one primitive the bars read (LANGUAGE sql, STABLE: inlined; an index probe of the primary key).
CREATE FUNCTION cognition_private.sensitive_inference_excluded_v1(p_user_id uuid, p_kind text, p_subject_id uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.sensitive_inference_exclusions x
                  WHERE x.user_id = p_user_id AND x.subject_kind = p_kind AND x.subject_id = p_subject_id)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE BARS: three counted edits of live definitions (anchored after 0249's lines, which are kept byte-identical)
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_def text;
  v_n integer;
  edit record;
BEGIN
  FOR edit IN SELECT * FROM (VALUES
      ('cognition_private.reading_barred_v1(uuid,uuid)'::text,
       E'      OR p_hypothesis_id = ANY (cognition_private.readings_resting_on_barred_memories_v1(p_user_id)) -- ISR-01 0249 DEC-11: derived Readings\n',
       E'      OR p_hypothesis_id = ANY (cognition_private.readings_resting_on_barred_memories_v1(p_user_id)) -- ISR-01 0249 DEC-11: derived Readings\n'
       || E'      OR cognition_private.sensitive_inference_excluded_v1(p_user_id, ''READING'', p_hypothesis_id) -- ISR-01 0257 B-4: a sensitive inference not stated\n'),
      ('cognition_private.barred_ids_v1(uuid,text)'::text,
       E'    SELECT r.r AS id FROM unnest(CASE WHEN p_kind = ''READING'' THEN cognition_private.readings_resting_on_barred_memories_v1(p_user_id) ELSE ''{}''::uuid[] END) r(r) UNION ALL -- ISR-01 0249 DEC-11: derived Readings\n',
       E'    SELECT x.subject_id AS id FROM cognition_private.sensitive_inference_exclusions x WHERE p_kind = ''READING'' AND x.user_id = p_user_id AND x.subject_kind = ''READING'' UNION ALL -- ISR-01 0257 B-4: a sensitive inference not stated\n'
       || E'    SELECT r.r AS id FROM unnest(CASE WHEN p_kind = ''READING'' THEN cognition_private.readings_resting_on_barred_memories_v1(p_user_id) ELSE ''{}''::uuid[] END) r(r) UNION ALL -- ISR-01 0249 DEC-11: derived Readings\n'),
      ('cognition_private.current_thread_names_v1()'::text,
       E'    LEFT JOIN public.conversation_thread_semantic_names n ON n.thread_id = t.id\n',
       E'    LEFT JOIN public.conversation_thread_semantic_names n ON n.thread_id = t.id\n'
       || E'     AND NOT EXISTS (SELECT 1 FROM cognition_private.sensitive_inference_exclusions x -- ISR-01 0257 B-4: a sensitive inference not stated\n'
       || E'                      WHERE x.user_id = t.user_id AND x.subject_kind = ''THREAD_NAME'' AND x.subject_id = t.id)\n')
    ) AS e(fn, anchor, replacement) LOOP
    v_def := replace(pg_catalog.pg_get_functiondef(edit.fn::regprocedure), E'\r', '');
    v_n := (length(v_def) - length(replace(v_def, edit.anchor, ''))) / length(edit.anchor);
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR-01 0257: % anchor found % times', edit.fn, v_n; END IF;
    EXECUTE replace(v_def, edit.anchor, edit.replacement);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE RE-EVALUATION JOB'S READER AND RECORDER (service_role)
-- ---------------------------------------------------------------------------------------------------------------------
-- One page of the person's stored items not yet excluded, in id order after p_after: the texts QANDEEL formed and the
-- person's own words they rest on. Content crosses to the API only (as every existing background reader's does); nothing
-- here logs or keeps it.
CREATE FUNCTION public.server_read_sensitive_inference_review_v1(p_user_id uuid, p_kind text, p_after uuid, p_limit integer)
RETURNS TABLE (subject_id uuid, formed_texts text[], person_words text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_limit integer := GREATEST(1, LEAST(COALESCE(p_limit, 100), 500));
BEGIN
  IF p_user_id IS NULL OR p_kind IS NULL OR p_kind NOT IN ('READING', 'THREAD_NAME') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF p_kind = 'READING' THEN
    RETURN QUERY
      SELECT h.id,
             ARRAY[h.statement] || h.assumptions || h.disconfirming_conditions,
             COALESCE((SELECT array_agg(m.content ORDER BY m.id) FROM public.memories m
                        WHERE m.user_id = p_user_id AND ('memory:' || m.id::text) = ANY (h.supporting_evidence_ids)), '{}'::text[])
        FROM public.hypotheses h
       WHERE h.user_id = p_user_id AND (p_after IS NULL OR h.id > p_after)
         AND NOT cognition_private.sensitive_inference_excluded_v1(p_user_id, 'READING', h.id)
       ORDER BY h.id LIMIT v_limit;
  ELSE
    RETURN QUERY
      SELECT n.thread_id,
             ARRAY[n.name_text],
             COALESCE((SELECT array_agg(w.committed_text ORDER BY w.created_at, w.session_position, w.id) FROM (
                 SELECT u.committed_text, u.created_at, u.session_position, u.id FROM public.conversation_units u
                  WHERE u.user_id = p_user_id AND u.source_role = 'USER'
                    AND (u.session_id = (SELECT t.established_session_id FROM public.conversation_threads t WHERE t.id = n.thread_id)
                         OR u.session_id IN (SELECT ie.session_id FROM public.conversation_thread_identity_evidence ie
                                              WHERE ie.thread_id = n.thread_id AND ie.user_id = p_user_id))
                  ORDER BY u.created_at, u.session_position, u.id LIMIT 400) w), '{}'::text[])
        FROM public.conversation_thread_semantic_names n
       WHERE n.user_id = p_user_id AND (p_after IS NULL OR n.thread_id > p_after)
         AND NOT cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', n.thread_id)
       ORDER BY n.thread_id LIMIT v_limit;
  END IF;
END$$;

-- Records exclusions: [{"kind": "READING" | "THREAD_NAME", "id": uuid, "categories": [code, ...]}] (at most 500). Default-deny:
-- an item that is not the person's own (or a name that does not exist) is skipped, never an error that reveals it. Answers
-- the ids newly excluded (a repeat is a no-op).
CREATE FUNCTION public.server_record_sensitive_inference_exclusions_v1(p_user_id uuid, p_items jsonb, p_rule_version text)
RETURNS TABLE (subject_kind text, subject_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) > 500
     OR p_rule_version IS NULL OR p_rule_version !~ '^[A-Za-z0-9_.:-]{1,64}$' THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    WITH items AS (
      SELECT i ->> 'kind' AS kind, (i ->> 'id')::uuid AS id,
             ARRAY(SELECT jsonb_array_elements_text(i -> 'categories')) AS categories
        FROM jsonb_array_elements(p_items) i
    ), owned AS (
      SELECT it.kind, it.id, it.categories FROM items it
       WHERE (it.kind = 'READING' AND EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = it.id AND h.user_id = p_user_id))
          OR (it.kind = 'THREAD_NAME' AND EXISTS (SELECT 1 FROM public.conversation_thread_semantic_names n
                                                   WHERE n.thread_id = it.id AND n.user_id = p_user_id))
    )
    INSERT INTO cognition_private.sensitive_inference_exclusions AS x (user_id, subject_kind, subject_id, hypothesis_id, thread_id, rule_version, categories)
    SELECT p_user_id, o.kind, o.id, CASE WHEN o.kind = 'READING' THEN o.id END, CASE WHEN o.kind = 'THREAD_NAME' THEN o.id END,
           p_rule_version, o.categories
      FROM owned o
    ON CONFLICT ON CONSTRAINT cognition_sensitive_exclusions_pk DO NOTHING
    RETURNING x.subject_kind, x.subject_id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. PRIVILEGES AND ACCOUNT COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_read_sensitive_inference_review_v1(uuid,text,uuid,integer)',
      'public.server_record_sensitive_inference_exclusions_v1(uuid,jsonb,text)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  END LOOP;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.sensitive_inference_exclusions', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. DEPLOY GUARD: 0257's edits AND every earlier edit of the three live definitions are present; nothing is reachable
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_marks jsonb := jsonb_build_object(
    'cognition_private.reading_barred_v1(uuid,uuid)', jsonb_build_array('ISR-01 0257 B-4', 'readings_resting_on_barred_memories_v1', 'suppression_marks'),
    'cognition_private.barred_ids_v1(uuid,text)', jsonb_build_array('ISR-01 0257 B-4', 'readings_resting_on_barred_memories_v1', 'erasure_run_subjects', 'suppression_marks'),
    'cognition_private.current_thread_names_v1()', jsonb_build_array('ISR-01 0257 B-4', 'name_revision_at_v1(t.user_id, t.id, NULL, NULL)'));
  v_fn text;
  v_mark text;
  v_src text;
BEGIN
  FOR v_fn IN SELECT jsonb_object_keys(v_marks) LOOP
    v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = v_fn::regprocedure);
    FOR v_mark IN SELECT jsonb_array_elements_text(v_marks -> v_fn) LOOP
      IF strpos(v_src, v_mark) = 0 THEN
        RAISE EXCEPTION 'ISR-01 0257: % lost an edit (%)', v_fn, v_mark;
      END IF;
    END LOOP;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'cognition_private.current_thread_names_v1()'::regprocedure
               AND (p.prosecdef OR p.proconfig IS NOT NULL OR p.provolatile <> 's'
                    OR p.prolang <> (SELECT l.oid FROM pg_language l WHERE l.lanname = 'sql'))) THEN
    RAISE EXCEPTION 'ISR-01 0257: the current-names relation is no longer inlinable';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0257: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
                AND has_table_privilege(r.rolname, 'cognition_private.sensitive_inference_exclusions', 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0257: an application role holds a direct privilege on the exclusions';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN ('public.server_read_sensitive_inference_review_v1(uuid,text,uuid,integer)'::regprocedure,
                 'public.server_record_sensitive_inference_exclusions_v1(uuid,jsonb,text)'::regprocedure)
               AND p.prosrc ~ 'activation_modes|server_activation_mode_v1') THEN
    RAISE EXCEPTION 'ISR-01 0257: a re-evaluation function reads an activation mode';
  END IF;
END$$;
