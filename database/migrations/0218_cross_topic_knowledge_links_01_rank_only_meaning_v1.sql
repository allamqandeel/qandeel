-- =====================================================================================================================
-- 0218 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6): THE RANK-ONLY MEANING DOOR - get_my_reading_context_v4, the
-- one reply-context read, whose meaning door returns the caller's k nearest current Readings by cosine, with NO
-- similarity floor; and a plan that does not depend on row estimates (finding F-3).
--
-- Why rank-only. The semantic calibration of text-embedding-3-small at 768 dimensions (record §17) found that no absolute
-- similarity separates a related Reading from an unrelated one (the best gold match's 25th percentile, 0.36, lies below
-- the best unrelated match's 75th percentile, 0.37). The Product Owner forbids a universal threshold: v3's
-- p_meaning_min_similarity is therefore REPLACED by p_meaning_limit - how many of the nearest current Readings the door
-- returns (1..64), a configuration value carried by the API (READING_MEANING_DOOR_LIMIT; this migration fixes no value
-- of k - the development value is a provisional calibration result, not the acquisition policy). The door returns k
-- Readings even when none is related; the API's fusion and token budget decide what reaches the reply, as for every
-- other door, so a larger k adds candidates and never bypasses the budget.
--
--   1. THE READ v4. v3's contract exactly (0215; the same six doors, the same columns, the same validation, the same
--      isolation and grants) except the meaning door:
--        MEANING  the current Readings ranked by cosine similarity to the turn's embedding (= by cosine distance,
--                 ascending), ties by id, the first p_meaning_limit kept. The similarity is reading_embedding_similarity_v1
--                 (real[], real[]) - the one function both index storages answer: the exact SQL cosine of 0214, or
--                 pgvector's cosine distance when 0216 is applied (the stored vector reaches it through pgvector's implicit
--                 vector -> real[] cast). This migration therefore applies, unchanged, with or without 0216, and ranks
--                 identically on both (to the precision of each storage: 0216 accumulates in single precision).
--                 The measured cost of calling the function per scored vector, against pgvector's operator written
--                 directly, is printed by database/verify-migration-0218.mjs on the pgvector chain.
--      p_meaning_limit is required (1..64) exactly when a query embedding is given and NULL otherwise.
--   2. F-3 (record §17.7: a 1-row estimate on a fresh table produced a quadratic plan, 865 ms at 5,000 Readings). No set
--      whose size grows with the person's Readings is joined to another such set. Each door is driven from its own
--      bounded source (an index range, the matching terms, the topic's bindings, the person's vectors, the seeds'
--      relationships) and reaches the Reading through a LATERAL probe on the primary key ALONE, with LIMIT 1: PostgreSQL
--      can neither flatten nor reorder it, and with no owner or status condition inside the probe no other index can
--      serve it - so it is one primary-key lookup per row whatever the statistics say; the owner and the current status
--      are checked on the probe's row. The per-call sets (the conversation's topics, the evidence links) are computed once
--      into variables; the recency and evidence doors read the person's current Readings in index order and stop at the
--      door bound. Equal results to v3 on every lexical door are proven by the verifier.
--   3. RETIREMENT. v3 leaves every role (its body is unchanged; the historical verifiers call it as its owner). v4 reaches
--      authenticated only. One read path.
--
-- No table is created, altered or written. Forward-only. Migrations 0001-0217 are byte-unchanged.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE READ v4.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.get_my_reading_context_v4(p_session_id uuid, p_terms text[], p_query_embedding real[], p_embedding_model text,
                                                 p_embedding_dimensions integer, p_meaning_limit integer, p_door_limit integer)
RETURNS TABLE (id uuid, user_id uuid, statement text, type text, domain text, scope text, origin text, status text, version integer,
               supporting_evidence_ids text[], contradicting_evidence_ids text[], competing_hypothesis_ids uuid[],
               assumptions text[], disconfirming_conditions text[], created_at timestamptz, updated_at timestamptz,
               selection text, topic_thread_id uuid, topic_name text, conversation_started_at timestamptz,
               recent_rank integer, topic_rank integer, evidence_terms_rank integer, reading_terms_rank integer, meaning_rank integer,
               related_rank integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  caller uuid := auth.uid();
  window_start timestamptz;
  thread_ids uuid[];
  links text[];
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF p_session_id IS NULL OR p_door_limit IS NULL OR p_door_limit NOT BETWEEN 1 AND 64
     OR (p_terms IS NOT NULL AND cardinality(p_terms) > 64)
     OR ((p_query_embedding IS NULL) <> (p_embedding_model IS NULL) OR (p_query_embedding IS NULL) <> (p_embedding_dimensions IS NULL)
         OR (p_query_embedding IS NULL) <> (p_meaning_limit IS NULL))
     OR (p_meaning_limit IS NOT NULL AND p_meaning_limit NOT BETWEEN 1 AND 64)
     OR (p_query_embedding IS NOT NULL AND (NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_embedding_dimensions)
                                             OR NOT public.reading_embedding_vector_valid_v1(p_query_embedding, p_embedding_dimensions))) THEN
    RAISE EXCEPTION 'READING_CONTEXT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- The conversation must be the caller's; the recency window opens when the caller's previous conversation began.
  SELECT coalesce((SELECT max(p.created_at) FROM public.conversation_sessions p
                    WHERE p.user_id = caller AND p.created_at < s.created_at), s.created_at)
    INTO window_start
    FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = caller;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  -- Per-call sets, computed once (F-3: never re-derived inside a join).
  SELECT coalesce(array_agg(s.thread_id), '{}'::uuid[]) INTO thread_ids FROM public.session_thread_ids_v1(caller, p_session_id) s;
  SELECT coalesce(array_agg(DISTINCT 'memory:' || t.memory_id::text), '{}'::text[]) INTO links
    FROM public.memory_retrieval_terms t
    CROSS JOIN LATERAL (SELECT m.user_id, m.status, m.expires_at FROM public.memories m WHERE m.id = t.memory_id LIMIT 1) live
   WHERE t.user_id = caller AND t.term = ANY (coalesce(p_terms, '{}'::text[]))
     AND live.user_id = caller AND live.status = 'ACTIVE' AND (live.expires_at IS NULL OR live.expires_at > CURRENT_TIMESTAMP);
  RETURN QUERY
  WITH recent AS MATERIALIZED (
    -- The person's current Readings revised since the window opened, newest first, read in index order up to the bound.
    SELECT d.id, (row_number() OVER (ORDER BY d.updated_at DESC, d.id))::integer AS rnk FROM (
      SELECT h.id, h.updated_at FROM public.hypotheses h
       WHERE h.user_id = caller AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
         AND h.updated_at >= window_start
       ORDER BY h.updated_at DESC, h.id LIMIT p_door_limit) d
  ), topic AS MATERIALIZED (
    -- Driven from the topic's own bindings; each Reading reached by a primary-key probe (LIMIT 1: never flattened).
    SELECT d.id, (row_number() OVER (ORDER BY d.updated_at DESC, d.id))::integer AS rnk FROM (
      SELECT cur.id, cur.updated_at
        FROM (SELECT DISTINCT b.hypothesis_id FROM public.thread_reading_bindings b
               WHERE b.user_id = caller AND b.unbound_sp IS NULL AND b.thread_id = ANY (thread_ids)) bound
        CROSS JOIN LATERAL (SELECT h.id, h.user_id, h.status, h.updated_at FROM public.hypotheses h WHERE h.id = bound.hypothesis_id LIMIT 1) cur
       WHERE cur.user_id = caller AND cur.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
       ORDER BY cur.updated_at DESC, cur.id LIMIT p_door_limit) d
  ), evidence_termed AS MATERIALIZED (
    SELECT d.id, (row_number() OVER (ORDER BY d.updated_at DESC, d.id))::integer AS rnk FROM (
      SELECT h.id, h.updated_at FROM public.hypotheses h
       WHERE cardinality(links) > 0 AND h.user_id = caller AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
         AND (h.supporting_evidence_ids && links OR h.contradicting_evidence_ids && links)
       ORDER BY h.updated_at DESC, h.id LIMIT p_door_limit) d
  ), reading_termed AS MATERIALIZED (
    -- Driven from the matching index terms; each Reading reached by a primary-key probe.
    SELECT d.id, (row_number() OVER (ORDER BY d.hits DESC, d.updated_at DESC, d.id))::integer AS rnk FROM (
      SELECT cur.id, cur.updated_at, rh.hits
        FROM (SELECT t.hypothesis_id, count(*) AS hits FROM public.reading_retrieval_terms t
               WHERE t.user_id = caller AND t.term = ANY (coalesce(p_terms, '{}'::text[]))
               GROUP BY t.hypothesis_id) rh
        CROSS JOIN LATERAL (SELECT h.id, h.user_id, h.status, h.updated_at FROM public.hypotheses h WHERE h.id = rh.hypothesis_id LIMIT 1) cur
       WHERE cur.user_id = caller AND cur.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
       ORDER BY rh.hits DESC, cur.updated_at DESC, cur.id LIMIT p_door_limit) d
  ), meaning AS MATERIALIZED (
    -- RANK-ONLY: each of the person's vectors of the turn's configuration scored once (exact, per owner); the current
    -- Readings among them ranked by similarity, ties by id; the first p_meaning_limit kept. No floor.
    SELECT d.id, (row_number() OVER (ORDER BY d.similarity DESC, d.id))::integer AS rnk FROM (
      SELECT cur.id, sc.similarity
        FROM (SELECT e.hypothesis_id, public.reading_embedding_similarity_v1(e.embedding, p_query_embedding) AS similarity
                FROM public.reading_embeddings e
               WHERE p_query_embedding IS NOT NULL AND e.user_id = caller AND e.embedding_model = p_embedding_model
                 AND e.dimensions = p_embedding_dimensions AND e.text_format = 1
              OFFSET 0) sc
        CROSS JOIN LATERAL (SELECT h.id, h.user_id, h.status FROM public.hypotheses h WHERE h.id = sc.hypothesis_id LIMIT 1) cur
       WHERE cur.user_id = caller AND cur.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
         AND sc.similarity IS NOT NULL
       ORDER BY sc.similarity DESC, cur.id LIMIT p_meaning_limit) d
  ), seeds AS MATERIALIZED (
    SELECT tp.id FROM topic tp UNION SELECT et.id FROM evidence_termed et
    UNION SELECT rt.id FROM reading_termed rt UNION SELECT mn.id FROM meaning mn
  ), related_ids AS MATERIALIZED (
    -- Option R, one hop: what a seed relates to, and what relates to a seed (driven from the seeds' relationships).
    SELECT x.id FROM public.hypothesis_reading_relationships r, unnest(r.related_hypothesis_ids) AS x(id)
     WHERE r.user_id = caller AND r.hypothesis_id IN (SELECT sd.id FROM seeds sd)
    UNION
    SELECT r.hypothesis_id FROM public.hypothesis_reading_relationships r
     WHERE r.user_id = caller AND r.related_hypothesis_ids && ARRAY(SELECT sd.id FROM seeds sd)
  ), related AS MATERIALIZED (
    -- Current Readings only (a primary-key probe); never a seed itself.
    SELECT d.id, (row_number() OVER (ORDER BY d.updated_at DESC, d.id))::integer AS rnk FROM (
      SELECT cur.id, cur.updated_at FROM related_ids ri
        CROSS JOIN LATERAL (SELECT h.id, h.user_id, h.status, h.updated_at FROM public.hypotheses h WHERE h.id = ri.id LIMIT 1) cur
       WHERE cur.user_id = caller AND cur.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
         AND ri.id NOT IN (SELECT sd.id FROM seeds sd)
       ORDER BY cur.updated_at DESC, cur.id LIMIT p_door_limit) d
  ), chosen AS (
    SELECT rc.id FROM recent rc UNION SELECT sd.id FROM seeds sd UNION SELECT rl.id FROM related rl
  )
  SELECT a.id, a.user_id, a.statement, a.type, a.domain, a.scope, a.origin, a.status, a.version,
         a.supporting_evidence_ids, a.contradicting_evidence_ids, a.competing_hypothesis_ids, a.assumptions, a.disconfirming_conditions,
         a.created_at, a.updated_at,
         CASE WHEN tp.id IS NOT NULL AND et.id IS NOT NULL THEN 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS'
              WHEN tp.id IS NOT NULL THEN 'TOPIC_CONTINUITY'
              WHEN et.id IS NOT NULL THEN 'EVIDENCE_TERMS'
              WHEN rt.id IS NOT NULL THEN 'READING_TERMS'
              WHEN mn.id IS NOT NULL THEN 'MEANING'
              WHEN rl.id IS NOT NULL THEN 'RELATED'
              ELSE 'RECENT' END AS selection,
         tpn.thread_id AS topic_thread_id,
         tpn.name AS topic_name,
         -- D-CTKL-05: the conversation's start INSTANT (v1 - v3 returned its UTC day): the API reads it in the person's zone,
         -- on the same clock as `today`, `formedOn` and `lastRevisedOn` - one clock per context, whatever the zone.
         (SELECT s.created_at FROM public.conversation_sessions s
           WHERE s.user_id = caller AND a.scope = 'CONVERSATION_SESSION:' || s.id::text) AS conversation_started_at,
         rc.rnk AS recent_rank, tp.rnk AS topic_rank, et.rnk AS evidence_terms_rank, rt.rnk AS reading_terms_rank, mn.rnk AS meaning_rank,
         rl.rnk AS related_rank
    FROM chosen c
    CROSS JOIN LATERAL (SELECT h.* FROM public.hypotheses h WHERE h.id = c.id LIMIT 1) a
    LEFT JOIN recent rc ON rc.id = a.id
    LEFT JOIN topic tp ON tp.id = a.id
    LEFT JOIN evidence_termed et ON et.id = a.id
    LEFT JOIN reading_termed rt ON rt.id = a.id
    LEFT JOIN meaning mn ON mn.id = a.id
    LEFT JOIN related rl ON rl.id = a.id
    LEFT JOIN LATERAL (
      SELECT t.id AS thread_id, coalesce(al.alias, qn.name_text, gw.wording) AS name
        FROM public.thread_reading_bindings b
        JOIN public.conversation_threads t ON t.id = b.thread_id AND t.user_id = caller
        LEFT JOIN LATERAL (SELECT x.alias FROM public.conversation_thread_aliases x WHERE x.thread_id = t.id AND x.user_id = caller ORDER BY x.id DESC LIMIT 1) al ON true
        LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = caller
        LEFT JOIN LATERAL (
          SELECT left(btrim(regexp_replace(rr.anchor_text, '\s+', ' ', 'g')), 80) AS wording
            FROM public.conversation_emerging_focuses f
            JOIN public.conversation_reference_resolutions rr ON rr.resolved_handle_id = f.grounding_handle_id AND rr.session_id = f.session_id
           WHERE f.id = t.grounding_emerging_focus_id AND rr.session_position <= t.established_sp AND btrim(rr.anchor_text) <> ''
           ORDER BY rr.session_position, rr.same_sp_event_sequence, rr.reference_index LIMIT 1) gw ON true
       WHERE b.hypothesis_id = a.id AND b.user_id = caller AND b.unbound_sp IS NULL
       ORDER BY (b.thread_id = ANY (thread_ids)) DESC, b.created_at, b.binding_id
       LIMIT 1) tpn ON true
   WHERE a.user_id = caller
   -- A deterministic order; the API fuses the doors' ranks itself (ties keep this order).
   ORDER BY a.updated_at DESC, a.id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. OWNERSHIP, GRANTS AND RETIREMENT: v4 reaches authenticated only; v3 leaves every role.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  r text;
BEGIN
  ALTER FUNCTION public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer) OWNER TO postgres;
  REVOKE ALL ON FUNCTION public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer) FROM PUBLIC;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer) FROM %I', r);
      EXECUTE format('REVOKE ALL ON FUNCTION public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer) FROM %I', r);
    END IF;
  END LOOP;
  REVOKE ALL ON FUNCTION public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer) FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer) TO authenticated;
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v4 constant regprocedure := 'public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer)'::regprocedure;
  v3 constant regprocedure := 'public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer)'::regprocedure;
  body text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = v4);
  r text;
BEGIN
  -- v4 keeps v3's columns exactly, except the conversation's day becomes its start instant (D-CTKL-05).
  IF pg_get_function_result(v4) <> replace(pg_get_function_result(v3), 'conversation_started_on date', 'conversation_started_at timestamp with time zone')
     OR position('conversation_started_on date' IN pg_get_function_result(v3)) = 0 THEN
    RAISE EXCEPTION '0218: the read v4 keeps v3''s columns (the conversation day as its start instant)';
  END IF;
  IF (SELECT pg_get_userbyid(p.proowner) FROM pg_proc p WHERE p.oid = v4) <> 'postgres'
     OR (SELECT p.proconfig FROM pg_proc p WHERE p.oid = v4) IS DISTINCT FROM ARRAY['search_path=""']
     OR NOT (SELECT p.prosecdef FROM pg_proc p WHERE p.oid = v4)
     OR (SELECT p.provolatile FROM pg_proc p WHERE p.oid = v4) <> 's' THEN
    RAISE EXCEPTION '0218: v4 is owned by postgres, SECURITY DEFINER, STABLE, with an empty search_path';
  END IF;
  -- Rank-only and storage-agnostic: no floor, the one similarity function, no storage-specific operator or type.
  IF position('reading_embedding_similarity_v1(e.embedding, p_query_embedding)' IN body) = 0
     OR position('LIMIT p_meaning_limit' IN body) = 0
     OR body ~* 'min_similarity|extensions\.|<=>' THEN
    RAISE EXCEPTION '0218: the meaning door ranks by the similarity function and keeps the first p_meaning_limit, with no floor';
  END IF;
  IF has_function_privilege('public', v4, 'EXECUTE') OR has_function_privilege('public', v3, 'EXECUTE') THEN
    RAISE EXCEPTION '0218: no PUBLIC execute on a read';
  END IF;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)
       AND (has_function_privilege(r, v3, 'EXECUTE') OR (has_function_privilege(r, v4, 'EXECUTE') <> (r = 'authenticated'))) THEN
      RAISE EXCEPTION '0218: v4 reaches authenticated only and v3 reaches no role (%)', r;
    END IF;
  END LOOP;
END$$;

COMMIT;
