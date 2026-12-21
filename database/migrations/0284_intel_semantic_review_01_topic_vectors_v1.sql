-- =====================================================================================================================
-- 0284 - INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 3, lane F23: TOPIC VECTORS FOR KNOWLEDGE STEWARDSHIP
--
-- Authority: the Product Owner's decision on finding F-2 (Stage 3, 2026-12-20): "Implement topic-level embeddings. Use the
-- existing OpenAI text-embedding-3-small embedding infrastructure and approved provider permissions. Compute semantic
-- representations of grounded topic names and descriptions. Integrate topic vectors into the existing stewardship world-read
-- path. Update embeddings when relevant semantic content changes, not on every conversation turn. Reuse existing embeddings,
-- caching, deduplication and cost controls wherever applicable. Handle missing, stale, suppressed and erased embeddings
-- safely. Prevent unauthorized provider dispatch." The Stage 3 contract §4 (the LIKELY_DUPLICATE signal's cosine "when both
-- vectors are supplied"; nothing supplied one: 0281's world read carries 'embedding', NULL).
--
-- WHAT IT ADDS (nothing earlier is edited; 0281's world read is not replaced - the narrow read below is merged into it by
-- the API, apps/api/src/interpretation/stewardship/stewardship-topic-vectors.ts):
--   1. ITEM KIND TOPIC in 0243's ONE knowledge index (cognition_private.knowledge_embeddings): thread_id = item_id = the
--      topic. Same table, same configuration law (text-embedding-3-small, 768), same text_format column (TOPIC text format
--      1, below), same write fence trigger (0236's knowledge_write_fence_v1, THREAD:thread_id), same once-per-digest rule
--      and same cascade (the topic's and the account's foreign keys). It is NOT 0243's TOPIC_NAME_GIST: that item is the
--      retrieval's (the topic's first name alone, read by the reply's retrieval through knowledge_items_v1); TOPIC is the
--      stewardship world's (its grounded name AND gist, exactly as the world releases them). knowledge_items_v1, the work
--      reader, the retrieval writer and the search are untouched: a TOPIC vector is never a retrieval candidate.
--   2. TOPIC TEXT FORMAT 1 (cognition_private.stewardship_topic_texts_v1): the topic's name and gist EXACTLY as 0281's
--      server_read_stewardship_world_v1 releases them (the name withheld when a sensitive inference excludes it and the
--      person did not give it; the gist the readable evidence statement of the GIST in force), joined by one line feed,
--      an absent (or empty) part left out; no text at all (unnamed and no gist) = nothing to embed. Its digest is 0214's
--      reading_embedding_sha256_v1 (sha256 of the UTF-8 text, hex) - the API computes the same digest of the world's
--      name / gist and uses a vector only when the two agree. Topics: those of the world read - the person's, status
--      ACTIVE, not barred, not founded in a barred conversation (barred_set_v1, as the world read).
--   3. THE READ (public.server_read_stewardship_topic_vectors_v1, service_role, STABLE): for the given topics of one person
--      (the world's, at most 200) that are in force and unbarred - nothing else, nothing of another person - the current
--      text's digest, the state of its vector (CURRENT: made of that digest; STALE: made of another text - never returned;
--      MISSING), the vector itself only when CURRENT, and whether a vector of that digest already exists for the person
--      (then no provider call is needed). Gated like the world read: STEWARDSHIP SHADOW / ACTIVE, knowledge usable; LEGACY /
--      HELD / withdrawn: nothing. Ids, digests and vectors only: no text leaves it.
--   4. THE WRITER (public.server_record_stewardship_topic_vector_v1, service_role): 0243's writer for kind TOPIC -
--      STEWARDSHIP's mode (SHADOW / ACTIVE, else NOT_ACTIVE); THE FENCE inline under the person's lock SHARED and the head
--      FOR SHARE (0236's evidence_fence_v1: analysis permitted now, the topic not barred, its founding turn not of a paused
--      period - 0251's lineage) and the consent EPOCH the work began with; the topic in force; a digest that is not the
--      topic's current text's is STALE; once per digest (DUPLICATE), a vector of the same digest REUSED with no provider
--      call (NEEDS_VECTOR when none exists), a changed text REPLACES the topic's vector in the same statement. Outcomes are
--      0243's vocabulary.
--   5. ERASURE: an erasure run deletes, in its step 0, the TOPIC vectors of every topic of its closure - deleted (THREAD)
--      AND kept (THREAD_KEPT, 0256: its name or gist may have rested on the erased material) - and every one under a
--      CONSENT erasure; its residue check counts one still standing (0243's two edits already call the one predicate
--      redefined here, cognition_private.erasure_embedding_targeted_v1, so neither edit is touched). A topic's deletion and
--      the account's erasure cascade by foreign key.
--
-- MODES (STEWARDSHIP's for the person): LEGACY (every hosted person, D-S3-5) and HELD - nothing read, nothing written, and
-- the API never asks the embedder; SHADOW / ACTIVE - read and written. Nothing here calls a provider.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. ITEM KIND TOPIC
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.knowledge_embeddings DROP CONSTRAINT cognition_knowledge_embeddings_kind_check;
ALTER TABLE cognition_private.knowledge_embeddings ADD CONSTRAINT cognition_knowledge_embeddings_kind_check CHECK (CASE item_kind
    WHEN 'READING' THEN hypothesis_id = item_id AND memory_id IS NULL AND thread_id IS NULL AND episode_id IS NULL AND session_id IS NULL
    WHEN 'MEMORY_ITEM' THEN memory_id = item_id AND hypothesis_id IS NULL AND thread_id IS NULL AND episode_id IS NULL AND session_id IS NULL
    WHEN 'TOPIC_NAME_GIST' THEN thread_id = item_id AND hypothesis_id IS NULL AND memory_id IS NULL AND episode_id IS NULL AND session_id IS NULL
    WHEN 'EPISODE_DIGEST' THEN episode_id = item_id AND session_id IS NOT NULL AND hypothesis_id IS NULL AND memory_id IS NULL AND thread_id IS NULL
    -- ISR-01 (0284): the stewardship world's topic (its name and gist, TOPIC text format 1).
    WHEN 'TOPIC' THEN thread_id = item_id AND hypothesis_id IS NULL AND memory_id IS NULL AND episode_id IS NULL AND session_id IS NULL
    ELSE false END);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. TOPIC TEXT FORMAT 1: the topics in force among the given ones, each with its text exactly as the world read releases it
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.stewardship_topic_texts_v1(p_user_id uuid, p_thread_ids uuid[])
RETURNS TABLE (thread_id uuid, embedding_text text)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b),
  topic AS (
    SELECT t.id,
           -- 0281 section 5, the world's 'name' and 'gist', verbatim.
           CASE WHEN n.name_source <> 'USER_ALIAS' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', t.id)
                THEN NULL ELSE n.name_text END AS name,
           (SELECT es.statement FROM cognition_private.understanding_facets_at_v1(p_user_id, t.id, NULL, NULL) f
              JOIN cognition_private.evidence_statements es ON es.item_id = f.gist_evidence_item_id AND es.user_id = p_user_id
             WHERE cognition_private.evidence_statement_readable_v1(p_user_id, es.item_id)) AS gist
      FROM public.conversation_threads t
      CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t.id, NULL, NULL) s
      LEFT JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, t.id, NULL, NULL) n ON true
     WHERE t.user_id = p_user_id AND t.id = ANY (coalesce(p_thread_ids, '{}'::uuid[])) AND s.status = 'ACTIVE'
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = t.established_session_id))
  -- Format 1: name, line feed, gist; an absent or empty part left out; neither = NULL (nothing to embed).
  SELECT topic.id, nullif(concat_ws(E'\n', nullif(topic.name, ''), nullif(topic.gist, '')), '') FROM topic
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE READ (service_role): the current, non-stale TOPIC vector of each topic in force among the given ones
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_read_stewardship_topic_vectors_v1(p_user_id uuid, p_thread_ids uuid[], p_embedding_model text, p_dimensions integer)
RETURNS TABLE (thread_id uuid, content_sha256 text, vector_state text, embedding real[], vector_known boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL OR cardinality(p_thread_ids) > 200 OR array_position(p_thread_ids, NULL) IS NOT NULL
     OR NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_dimensions) THEN
    RAISE EXCEPTION 'KNOWLEDGE_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'STEWARDSHIP') m;
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
  WITH item AS (
    SELECT x.thread_id, CASE WHEN x.embedding_text IS NULL THEN NULL ELSE public.reading_embedding_sha256_v1(x.embedding_text) END AS sha
      FROM cognition_private.stewardship_topic_texts_v1(p_user_id, p_thread_ids) x)
  SELECT i.thread_id, i.sha,
         CASE WHEN e.item_id IS NULL THEN 'MISSING' WHEN e.content_sha256 = i.sha THEN 'CURRENT' ELSE 'STALE' END,
         -- A stale vector (made of another text) is never returned.
         CASE WHEN e.content_sha256 = i.sha THEN e.embedding::real[] END,
         i.sha IS NOT NULL AND EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings k
                                        WHERE k.user_id = p_user_id AND k.embedding_model = p_embedding_model AND k.dimensions = p_dimensions
                                          AND k.text_format = 1 AND k.content_sha256 = i.sha)
    FROM item i
    LEFT JOIN cognition_private.knowledge_embeddings e
      ON e.user_id = p_user_id AND e.item_kind = 'TOPIC' AND e.item_id = i.thread_id AND e.embedding_model = p_embedding_model
     AND e.dimensions = p_dimensions AND e.text_format = 1
   ORDER BY i.thread_id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE WRITER (service_role): one topic's vector; once per digest; fenced (0243's writer, for kind TOPIC)
-- ---------------------------------------------------------------------------------------------------------------------
-- RECORDED | REPLACED | DUPLICATE | REUSED | NEEDS_VECTOR | NOT_ACTIVE | NOT_FOUND | STALE
-- | DISCARDED_CONSENT_CHANGED | DISCARDED_NOT_PERMITTED | DISCARDED_SUPPRESSED.  p_embedding NULL: reuse a stored vector of
-- the same digest (no provider call) or answer NEEDS_VECTOR. NOT_FOUND: not the person's topic in force, or it has no text.
CREATE FUNCTION public.server_record_stewardship_topic_vector_v1(p_user_id uuid, p_epoch bigint, p_thread_id uuid, p_embedding_model text,
                                                                 p_dimensions integer, p_content_sha256 text, p_embedding real[])
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
  v_text text;
  v_found boolean;
  v_fence text;
  v_epoch bigint;
  v_vector extensions.vector;
  v_replaced integer;
BEGIN
  IF p_user_id IS NULL OR p_epoch IS NULL OR p_thread_id IS NULL
     OR NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_dimensions)
     OR p_content_sha256 IS NULL OR p_content_sha256 !~ '^[0-9a-f]{64}$'
     OR (p_embedding IS NOT NULL AND NOT public.reading_embedding_vector_valid_v1(p_embedding, p_dimensions)) THEN
    RAISE EXCEPTION 'KNOWLEDGE_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'STEWARDSHIP') m;
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN QUERY SELECT 'NOT_ACTIVE'::text; RETURN; END IF;
  -- THE FENCE (the person's lock SHARED, then the head FOR SHARE): analysis permitted now, the topic not barred, its founding
  -- turn not of a paused period (0251's lineage of a topic) ...
  v_fence := cognition_private.evidence_fence_v1(p_user_id, '{}'::uuid[], cognition_private.knowledge_item_lineage_v1(p_user_id, 'TOPIC_NAME_GIST', p_thread_id),
    jsonb_build_array(jsonb_build_object('kind', 'THREAD', 'id', p_thread_id)), true);
  -- ... and the consent epoch the work began with is still the person's (annex §4).
  SELECT h.epoch INTO v_epoch FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  IF v_fence = 'PROCEED' AND coalesce(v_epoch, 1) <> p_epoch THEN v_fence := 'DISCARD_CONSENT_CHANGED'; END IF;
  IF v_fence <> 'PROCEED' THEN
    RETURN QUERY SELECT ('DISCARDED_' || substr(v_fence, length('DISCARD_') + 1))::text; RETURN;
  END IF;
  SELECT true, x.embedding_text INTO v_found, v_text FROM cognition_private.stewardship_topic_texts_v1(p_user_id, ARRAY[p_thread_id]) x;
  IF v_found IS NULL OR v_text IS NULL THEN RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN; END IF;
  IF public.reading_embedding_sha256_v1(v_text) <> p_content_sha256 THEN RETURN QUERY SELECT 'STALE'::text; RETURN; END IF;
  -- Serialise the writers of one topic (a concurrent duplicate becomes DUPLICATE, never a second vector).
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('knowledge-embedding:TOPIC:' || p_thread_id::text, 0));
  IF EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings e
              WHERE e.user_id = p_user_id AND e.item_kind = 'TOPIC' AND e.item_id = p_thread_id AND e.embedding_model = p_embedding_model
                AND e.dimensions = p_dimensions AND e.text_format = 1 AND e.content_sha256 = p_content_sha256) THEN
    RETURN QUERY SELECT 'DUPLICATE'::text; RETURN;
  END IF;
  IF p_embedding IS NULL THEN
    SELECT e.embedding INTO v_vector FROM cognition_private.knowledge_embeddings e
     WHERE e.user_id = p_user_id AND e.embedding_model = p_embedding_model AND e.dimensions = p_dimensions AND e.text_format = 1
       AND e.content_sha256 = p_content_sha256
     ORDER BY e.created_at, e.item_kind, e.item_id LIMIT 1;
    IF v_vector IS NULL THEN RETURN QUERY SELECT 'NEEDS_VECTOR'::text; RETURN; END IF;
  ELSE
    v_vector := p_embedding::extensions.vector;
  END IF;
  DELETE FROM cognition_private.knowledge_embeddings e
   WHERE e.user_id = p_user_id AND e.item_kind = 'TOPIC' AND e.item_id = p_thread_id AND e.embedding_model = p_embedding_model
     AND e.dimensions = p_dimensions AND e.text_format = 1;
  GET DIAGNOSTICS v_replaced = ROW_COUNT;
  INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, thread_id, embedding_model, dimensions, text_format,
                                                     content_sha256, embedding)
  VALUES (p_user_id, 'TOPIC', p_thread_id, p_thread_id, p_embedding_model, p_dimensions, 1, p_content_sha256, v_vector);
  RETURN QUERY SELECT (CASE WHEN v_replaced > 0 THEN 'REPLACED' WHEN p_embedding IS NULL THEN 'REUSED' ELSE 'RECORDED' END)::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. ERASURE: the TOPIC vectors of an erasure run's deleted AND kept topics (0243's predicate, one kind added)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION cognition_private.erasure_embedding_targeted_v1(p_run cognition_private.erasure_runs, p_kind text, p_item_id uuid, p_session_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_run.origin = 'CONSENT_ERASURE'
      OR EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
                  WHERE s.run_id = p_run.id AND s.id = p_item_id
                    AND s.kind = CASE p_kind WHEN 'READING' THEN 'READING' WHEN 'MEMORY_ITEM' THEN 'MEMORY' WHEN 'TOPIC_NAME_GIST' THEN 'THREAD' END)
      OR (p_kind = 'EPISODE_DIGEST' AND p_session_id = ANY (cognition_private.erasure_episode_sessions_v1(p_run.id)))
      -- ISR-01 (0284): a stewardship topic vector of a deleted topic, or of a kept one (its name or gist may have rested on
      -- the erased material; it is re-derived from the topic's text in force at its next stewardship run).
      OR (p_kind = 'TOPIC' AND EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
                                        WHERE s.run_id = p_run.id AND s.id = p_item_id AND s.kind IN ('THREAD', 'THREAD_KEPT')))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. PRIVILEGES
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.stewardship_topic_texts_v1(uuid,uuid[])',
      'cognition_private.erasure_embedding_targeted_v1(cognition_private.erasure_runs,text,uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_read_stewardship_topic_vectors_v1(uuid,uuid[],text,integer)',
      'public.server_record_stewardship_topic_vector_v1(uuid,bigint,uuid,text,integer,text,real[])'] LOOP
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

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF pg_get_constraintdef((SELECT c.oid FROM pg_constraint c WHERE c.conrelid = 'cognition_private.knowledge_embeddings'::regclass
                            AND c.conname = 'cognition_knowledge_embeddings_kind_check')) NOT LIKE '%''TOPIC''::text%' THEN
    RAISE EXCEPTION 'ISR-01 0284: the knowledge index does not admit the TOPIC kind';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgrelid = 'cognition_private.knowledge_embeddings'::regclass
        AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure) <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0284: the write fence is not installed on the knowledge vectors';
  END IF;
  IF (SELECT p.provolatile FROM pg_proc p WHERE p.oid = 'public.server_read_stewardship_topic_vectors_v1(uuid,uuid[],text,integer)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'ISR-01 0284: the topic vector read must be STABLE (it cannot write)';
  END IF;
  IF strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_embedding_targeted_v1(cognition_private.erasure_runs,text,uuid,uuid)'::regprocedure),
            '''THREAD_KEPT''') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0284: the erasure does not target the topic vectors';
  END IF;
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erase_knowledge_embeddings_v1(%' OR p.prosrc LIKE '%cognition_private.erasure_embedding_targeted_v1(%')
            FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0284: the erasure step or its residue check no longer covers the knowledge vectors';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0284: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN unnest(ARRAY['public.server_read_stewardship_topic_vectors_v1(uuid,uuid[],text,integer)',
                'public.server_record_stewardship_topic_vector_v1(uuid,bigint,uuid,text,integer,text,real[])']::regprocedure[]) f(oid)
              WHERE r.rolname IN ('anon', 'authenticated') AND has_function_privilege(r.rolname, f.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0284: a client role executes a topic vector function';
  END IF;
END$$;
