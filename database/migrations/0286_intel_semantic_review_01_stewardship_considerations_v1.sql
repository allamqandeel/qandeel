-- =====================================================================================================================
-- 0286 - INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 3, lane F3: STEWARDSHIP'S CONSIDERATION MEMORY
--
-- Authority: the Stage 3 contract (docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_CONTRACT_v1.md)
-- §7 amendment 7, "The consideration memory (migration 0286)": stewardship remembered nothing it had asked. A signal answered
-- "no change" was asked again after every later episode while its topics stood unchanged, and each repetition was a fresh
-- chance of a wrong merge or retirement (amendment C: "a reversal needs new evidence"). Each answered signal is now recorded
-- CONTENT-FREE; a signal whose kind and subjects match a record at the same heads is not asked again
-- (STEWARDSHIP_ALREADY_CONSIDERED, decided by the API on what this read returns); any revision of one of its topics re-opens
-- it. Records are erased with the person, the consent and the topics they name. This applies to every signal kind,
-- GROUNDING_REVIEW (amendment 7's new kind) included. 0285 is another lane's; nothing here depends on it.
--
-- WHAT IT ADDS (nothing earlier is replaced; two counted, anchored edits of the erasure step and its residue check):
--   1. THE TABLE cognition_private.stewardship_considerations: person, signal kind, subject ids (the signal's topics, in the
--      signal's order, and its pointed units, sorted), the ledger head of each of those topics as the run read it (NULL: no
--      revision yet), the outcome ('NONE' or a content-free code), the episode whose run asked and its conversation, the
--      instant. No text, no name, no gist, no answer: ids and codes only. RLS on, no application grant, ACCOUNT_CASCADE.
--   2. THE WRITER public.server_record_stewardship_consideration_v1 (service_role), fenced as 0284's topic-vector writer:
--      STEWARDSHIP's mode (SHADOW / ACTIVE, else NOT_ACTIVE); the evidence fence under the person's lock SHARED (analysis
--      permitted now; none of the topics, units or the episode's conversation barred; no topic's founding turn of a paused
--      period - 0251's lineage); the run's consent EPOCH; the episode the person's; every topic the person's and in force and
--      every unit the person's (NOT_FOUND); every head still the topic's head (STALE: the record would describe a world that
--      no longer is, so none is written); once per (kind, subjects, heads, outcome) (DUPLICATE).
--   3. THE READ public.server_read_stewardship_considerations_v1 (service_role, STABLE): the person's records whose topics
--      are all among the given ones (the run's world) and whose heads are ALL STILL the topics' heads - newest first, at most
--      1000. Gated like 0284's read (STEWARDSHIP SHADOW / ACTIVE, knowledge usable).
--   4. ERASURE: an erasure run deletes, in its step 0, every record of the person under a CONSENT erasure; otherwise every
--      record naming a deleted (THREAD) or kept (THREAD_KEPT, 0256) topic of its closure, asked in a conversation whose
--      layers it erases (SESSION_LAYERS), or naming a unit of such a conversation or a unit that no longer exists. Its
--      residue check counts one still standing. The account's erasure and the conversation's deletion cascade by foreign key.
--
-- MODES (STEWARDSHIP's for the person): LEGACY and HELD - nothing read, nothing written. Nothing here calls a provider.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE TABLE (content-free)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.stewardship_considerations (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    signal_kind text NOT NULL,
    -- The signal's topics in the signal's order; head_revision_ids[i] is thread_ids[i]'s ledger head (NULL: none yet).
    thread_ids uuid[] NOT NULL,
    head_revision_ids uuid[] NOT NULL,
    -- The units the signal points at, sorted (empty for a signal about whole topics).
    cu_ids uuid[] NOT NULL,
    outcome text NOT NULL,
    episode_id uuid NOT NULL,
    session_id uuid NOT NULL,
    considered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_stewardship_considerations_pk PRIMARY KEY (id),
    CONSTRAINT cognition_stewardship_considerations_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_stewardship_considerations_session_fk FOREIGN KEY (session_id, user_id)
        REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
    CONSTRAINT cognition_stewardship_considerations_kind_check CHECK (signal_kind IN ('LIKELY_DUPLICATE', 'THIN_TOPIC', 'NAME_DRIFT',
        'TWO_MATTERS', 'MISATTRIBUTED_UNIT', 'UNNAMED_TOPIC', 'GROUNDING_REVIEW')),
    CONSTRAINT cognition_stewardship_considerations_ids_check CHECK (
        cardinality(thread_ids) BETWEEN 1 AND 16 AND array_position(thread_ids, NULL) IS NULL
        AND array_length(head_revision_ids, 1) = cardinality(thread_ids)
        AND cardinality(cu_ids) <= 64 AND array_position(cu_ids, NULL) IS NULL),
    CONSTRAINT cognition_stewardship_considerations_outcome_check CHECK (outcome ~ '^[A-Z][A-Z0-9_]{2,63}$')
);
CREATE INDEX cognition_stewardship_considerations_user_idx ON cognition_private.stewardship_considerations (user_id, considered_at DESC);
CREATE INDEX cognition_stewardship_considerations_threads_idx ON cognition_private.stewardship_considerations USING gin (thread_ids);
CREATE INDEX cognition_stewardship_considerations_session_idx ON cognition_private.stewardship_considerations (session_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE WRITER (service_role): one answered signal, fenced
-- ---------------------------------------------------------------------------------------------------------------------
-- RECORDED | DUPLICATE | NOT_ACTIVE | NOT_FOUND | STALE | DISCARDED_CONSENT_CHANGED | DISCARDED_NOT_PERMITTED
-- | DISCARDED_SUPPRESSED. A malformed request raises STEWARDSHIP_CONSIDERATION_REQUEST_INVALID (22023).
CREATE FUNCTION public.server_record_stewardship_consideration_v1(p_user_id uuid, p_epoch bigint, p_episode_id uuid, p_signal_kind text,
                                                                  p_thread_ids uuid[], p_head_revision_ids uuid[], p_cu_ids uuid[], p_outcome text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
  v_session uuid;
  v_fence text;
  v_epoch bigint;
  v_lineage uuid[];
  v_cu uuid[];
BEGIN
  IF p_user_id IS NULL OR p_epoch IS NULL OR p_episode_id IS NULL OR p_signal_kind IS NULL OR p_outcome IS NULL
     OR p_thread_ids IS NULL OR p_head_revision_ids IS NULL OR p_cu_ids IS NULL
     OR p_signal_kind NOT IN ('LIKELY_DUPLICATE', 'THIN_TOPIC', 'NAME_DRIFT', 'TWO_MATTERS', 'MISATTRIBUTED_UNIT', 'UNNAMED_TOPIC', 'GROUNDING_REVIEW')
     OR p_outcome !~ '^[A-Z][A-Z0-9_]{2,63}$'
     OR cardinality(p_thread_ids) NOT BETWEEN 1 AND 16 OR array_position(p_thread_ids, NULL) IS NOT NULL
     OR (SELECT count(DISTINCT x) FROM unnest(p_thread_ids) x) <> cardinality(p_thread_ids)
     OR array_ndims(p_head_revision_ids) IS DISTINCT FROM 1 OR array_length(p_head_revision_ids, 1) <> cardinality(p_thread_ids)
     OR cardinality(p_cu_ids) > 64 OR array_position(p_cu_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'STEWARDSHIP_CONSIDERATION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_cu := ARRAY(SELECT DISTINCT x FROM unnest(p_cu_ids) x ORDER BY x);
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'STEWARDSHIP') m;
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN QUERY SELECT 'NOT_ACTIVE'::text; RETURN; END IF;
  SELECT e.session_id INTO v_session FROM cognition_private.conversation_episodes e WHERE e.id = p_episode_id AND e.user_id = p_user_id;
  IF v_session IS NULL THEN RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN; END IF;
  -- THE FENCE (the person's lock SHARED, then the head FOR SHARE): analysis permitted now; none of the topics, the units or
  -- the episode's conversation barred; no topic founded in a paused period (0251's lineage of each topic) ...
  v_lineage := ARRAY(SELECT DISTINCT l FROM unnest(p_thread_ids) t,
                       LATERAL unnest(cognition_private.knowledge_item_lineage_v1(p_user_id, 'TOPIC_NAME_GIST', t)) l WHERE l IS NOT NULL);
  v_fence := cognition_private.evidence_fence_v1(p_user_id, '{}'::uuid[], v_lineage,
    (SELECT jsonb_agg(s) FROM (SELECT jsonb_build_object('kind', 'THREAD', 'id', t) s FROM unnest(p_thread_ids) t
                               UNION ALL SELECT jsonb_build_object('kind', 'UNIT', 'id', c) FROM unnest(v_cu) c
                               UNION ALL SELECT jsonb_build_object('kind', 'SESSION', 'id', v_session)) x), true);
  -- ... and the consent epoch the run began with is still the person's.
  SELECT h.epoch INTO v_epoch FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  IF v_fence = 'PROCEED' AND coalesce(v_epoch, 1) <> p_epoch THEN v_fence := 'DISCARD_CONSENT_CHANGED'; END IF;
  IF v_fence <> 'PROCEED' THEN
    RETURN QUERY SELECT ('DISCARDED_' || substr(v_fence, length('DISCARD_') + 1))::text; RETURN;
  END IF;
  -- Every topic the person's and in force; every unit the person's.
  IF EXISTS (SELECT 1 FROM unnest(p_thread_ids) t
              WHERE NOT EXISTS (SELECT 1 FROM public.conversation_threads x WHERE x.id = t AND x.user_id = p_user_id)
                 OR (SELECT s.status FROM cognition_private.understanding_status_at_v1(p_user_id, t, NULL, NULL) s) IS DISTINCT FROM 'ACTIVE')
     OR EXISTS (SELECT 1 FROM unnest(v_cu) c
                 WHERE NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = c AND u.user_id = p_user_id)) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN;
  END IF;
  -- Every head still the topic's head: a record describes the world as it now stands, or it is not written.
  IF EXISTS (SELECT 1 FROM unnest(p_thread_ids, p_head_revision_ids) z(t, h)
              WHERE z.h IS DISTINCT FROM cognition_private.revision_head_v1(z.t)) THEN
    RETURN QUERY SELECT 'STALE'::text; RETURN;
  END IF;
  -- Serialise the writers of one person's records (a concurrent duplicate becomes DUPLICATE, never a second row).
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stewardship-consideration:' || p_user_id::text, 0));
  IF EXISTS (SELECT 1 FROM cognition_private.stewardship_considerations c
              WHERE c.user_id = p_user_id AND c.signal_kind = p_signal_kind AND c.thread_ids = p_thread_ids
                AND c.head_revision_ids IS NOT DISTINCT FROM p_head_revision_ids AND c.cu_ids = v_cu AND c.outcome = p_outcome) THEN
    RETURN QUERY SELECT 'DUPLICATE'::text; RETURN;
  END IF;
  INSERT INTO cognition_private.stewardship_considerations (user_id, signal_kind, thread_ids, head_revision_ids, cu_ids, outcome, episode_id, session_id)
  VALUES (p_user_id, p_signal_kind, p_thread_ids, p_head_revision_ids, v_cu, p_outcome, p_episode_id, v_session);
  RETURN QUERY SELECT 'RECORDED'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE READ (service_role): the person's records about the given topics, at the topics' present heads
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_read_stewardship_considerations_v1(p_user_id uuid, p_thread_ids uuid[])
RETURNS TABLE (signal_kind text, thread_ids uuid[], head_revision_ids uuid[], cu_ids uuid[], outcome text, considered_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL OR cardinality(p_thread_ids) > 200 OR array_position(p_thread_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'STEWARDSHIP_CONSIDERATION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'STEWARDSHIP') m;
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
  SELECT c.signal_kind, c.thread_ids, c.head_revision_ids, c.cu_ids, c.outcome, c.considered_at
    FROM cognition_private.stewardship_considerations c
   WHERE c.user_id = p_user_id AND c.thread_ids <@ p_thread_ids
     AND NOT EXISTS (SELECT 1 FROM unnest(c.thread_ids, c.head_revision_ids) z(t, h)
                      WHERE z.h IS DISTINCT FROM cognition_private.revision_head_v1(z.t))
   ORDER BY c.considered_at DESC, c.id
   LIMIT 1000;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. ERASURE: the records of the person (consent erasure), of the closure's deleted and kept topics, of its conversations
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.erasure_consideration_targeted_v1(p_run cognition_private.erasure_runs, p_thread_ids uuid[], p_cu_ids uuid[],
                                                                    p_session_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_run.origin = 'CONSENT_ERASURE'
      OR EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
                  WHERE s.run_id = p_run.id
                    AND ((s.kind IN ('THREAD', 'THREAD_KEPT') AND s.id = ANY (p_thread_ids)) OR (s.kind = 'SESSION_LAYERS' AND s.id = p_session_id)))
      OR EXISTS (SELECT 1 FROM unnest(p_cu_ids) c(id) LEFT JOIN public.conversation_units u ON u.id = c.id
                  WHERE u.id IS NULL
                     OR EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
                                 WHERE s.run_id = p_run.id AND s.kind = 'SESSION_LAYERS' AND s.id = u.session_id))
$$;

CREATE FUNCTION cognition_private.erase_stewardship_considerations_v1(p_run cognition_private.erasure_runs)
RETURNS bigint
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_n bigint;
BEGIN
  DELETE FROM cognition_private.stewardship_considerations c
   WHERE c.user_id = p_run.user_id
     AND cognition_private.erasure_consideration_targeted_v1(p_run, c.thread_ids, c.cu_ids, c.session_id);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END$$;

CREATE FUNCTION pg_temp.isr01_0286_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0286: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 4-1. erasure_step_v1, step 0 (after the knowledge vectors and 0246's Replay withdrawal, which stay adjacent as their
-- verifiers require): the consideration records of the closure.
SELECT pg_temp.isr01_0286_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    n := n + cognition_private.erasure_withdraw_replays_v1(p_run);
  WHEN 1 THEN$e$,
    'to', $e$    n := n + cognition_private.erasure_withdraw_replays_v1(p_run);
    -- ISR-01 (0286): stewardship's consideration records of the closure; every one under a consent erasure.
    n := n + cognition_private.erase_stewardship_considerations_v1(p_run);
  WHEN 1 THEN$e$)));

-- 4-2. erasure_remaining_v1: a consideration record of the closure still standing is residue.
SELECT pg_temp.isr01_0286_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_understanding_revisions_v1(p_run.id))$e$,
    'to', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_understanding_revisions_v1(p_run.id))
      OR EXISTS (SELECT 1 FROM cognition_private.stewardship_considerations x WHERE x.user_id = p_run.user_id
                    AND cognition_private.erasure_consideration_targeted_v1(p_run, x.thread_ids, x.cu_ids, x.session_id))$e$)));

DROP FUNCTION pg_temp.isr01_0286_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.stewardship_considerations OWNER TO postgres;
ALTER TABLE cognition_private.stewardship_considerations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.stewardship_considerations FROM PUBLIC;
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.erasure_consideration_targeted_v1(cognition_private.erasure_runs,uuid[],uuid[],uuid)',
      'cognition_private.erase_stewardship_considerations_v1(cognition_private.erasure_runs)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_record_stewardship_consideration_v1(uuid,bigint,uuid,text,uuid[],uuid[],uuid[],text)',
      'public.server_read_stewardship_considerations_v1(uuid,uuid[])'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', fn);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.stewardship_considerations', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.oid = 'cognition_private.stewardship_considerations'::regclass
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0286: the consideration records are not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
                AND has_table_privilege(r.rolname, 'cognition_private.stewardship_considerations'::regclass, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0286: an application role holds a direct privilege on the consideration records';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid = 'cognition_private.stewardship_considerations'::regclass AND c.contype = 'f'
                  AND c.confrelid = 'public.users'::regclass AND c.confdeltype = 'c')
     OR NOT EXISTS (SELECT 1 FROM account_erasure_private.coverage_registry g
                     WHERE g.relation = 'cognition_private.stewardship_considerations' AND g.coverage = 'ACCOUNT_CASCADE') THEN
    RAISE EXCEPTION 'ISR-01 0286: the consideration records do not go with the account';
  END IF;
  IF position('cognition_private.erase_stewardship_considerations_v1(p_run)' IN
              (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure)) = 0
     OR position('cognition_private.erase_knowledge_embeddings_v1(p_run)' IN
              (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'ISR-01 0286: erasure_step_v1 lacks this migration''s edit or lost an earlier one';
  END IF;
  IF position('cognition_private.erasure_consideration_targeted_v1(' IN
              (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) = 0
     OR position('cognition_private.erasure_understanding_revisions_v1(p_run.id)' IN
              (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'ISR-01 0286: erasure_remaining_v1 lacks this migration''s edit or lost an earlier one';
  END IF;
  IF (SELECT p.provolatile FROM pg_proc p WHERE p.oid = 'public.server_read_stewardship_considerations_v1(uuid,uuid[])'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'ISR-01 0286: the consideration read must be STABLE (it cannot write)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0286: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN unnest(ARRAY['public.server_record_stewardship_consideration_v1(uuid,bigint,uuid,text,uuid[],uuid[],uuid[],text)',
                'public.server_read_stewardship_considerations_v1(uuid,uuid[])']::regprocedure[]) f(oid)
              WHERE r.rolname IN ('anon', 'authenticated') AND has_function_privilege(r.rolname, f.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0286: a client role executes a consideration function';
  END IF;
END$$;
