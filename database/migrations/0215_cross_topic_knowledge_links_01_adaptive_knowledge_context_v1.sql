-- =====================================================================================================================
-- 0215 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6): ADAPTIVE KNOWLEDGE CONTEXT - candidate acquisition by
-- relevance, not by a fixed count (the Product Owner's "Overnight Review, Corrective Execution & Completion Directive",
-- 2026-12-05, §3).
--
-- The demonstrated limitation (record §16.4; the directive §3): the reply received at most eight Readings whatever the
-- conversation needed, and the read that supplied them bounded each door by a count - the newest 32 Readings whatever
-- their relevance, topic continuity and evidence terms SHARING one bound of 16 ordered by recency (so a topic with many
-- Readings evicted every term-matched one), and the meaning door returning its nearest 16 however unrelated. The
-- directive: the amount of knowledge must follow the conversation's need - relevance decides what is a candidate, an
-- explicit token budget decides how much reaches the model (the API's half: reading-context-budget.ts), no fixed final
-- count, no per-turn model call, no second engine.
--
--   1. THE READ v3. get_my_reading_context_v3 has SIX doors, each with its own rank and its own technical bound (the
--      caller's door limit, at most 64 - a transport and latency bound, measured in the verifier's evidence; a door that
--      fills it is visible to the caller as saturated, never silent):
--        RECENT          the Readings revised since the person's PREVIOUS conversation began (or this one, for a first
--                        conversation) - "what is new since we last spoke", a window the person's own rhythm defines,
--                        not a count;
--        TOPIC           the Readings bound to a topic of this conversation (its own bound - no longer shared);
--        EVIDENCE_TERMS  the Readings whose evidence a Memory indexed under the message's own terms (its own bound);
--        READING_TERMS   the Readings indexed under the message's terms (0214), by the number of matches;
--        MEANING         the Readings nearest to the turn's embedding whose cosine similarity reaches the caller's floor -
--                        the floor is a CALIBRATED value of the embedding configuration (measured on labelled synthetic
--                        data, carried by the API's configuration), required whenever a query embedding is given, so the
--                        door never returns its nearest Readings merely because they are nearest;
--        RELATED         the Readings related, by Option R (0213 §7d; the model's own judgement, recorded with the
--                        Reading), to a Reading of the four relevance doors - one hop, either direction, current only.
--      Without a query embedding the meaning door is closed; a Reading's rank is NULL for a door it did not come through.
--      The API fuses the ranks (reciprocal rank fusion, 0214) and applies the token budget; nothing here weighs a door.
--   2. THE SUPPLY v2. What a reply actually received is recorded as before (0213 §7e: the open turn's own person and
--      Session, the first record is the record), now for one to 384 Readings (six doors at the 64 bound) - the context is
--      no longer eight. Option R's relationship bound (eight referenced Readings) is a different law and is unchanged.
--   3. RETIREMENT. v2 of the read and v1 of the supply leave every role: one read path, one supply path.
--
-- The exact SQL cosine of 0214 is kept here; 0216 replaces it with pgvector (CI-verified).
-- Forward-only. Migrations 0001-0214 are byte-unchanged.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE SUPPLY: the bound follows the context's acquisition bound (six doors x 64), not the retired eight.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.conversation_turn_reading_supplies DROP CONSTRAINT conversation_turn_reading_supplies_bound_check;
ALTER TABLE public.conversation_turn_reading_supplies
  ADD CONSTRAINT conversation_turn_reading_supplies_bound_check CHECK (cardinality(hypothesis_ids) BETWEEN 1 AND 384);

-- The same law as v1 (0213 §7e), for one to 384 distinct Readings. service_role only.
CREATE FUNCTION public.record_turn_reading_supply_v2(p_source_turn_id uuid, p_hypothesis_ids uuid[])
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  turn public.conversation_turns;
  stored uuid[];
BEGIN
  IF p_source_turn_id IS NULL OR p_hypothesis_ids IS NULL OR cardinality(p_hypothesis_ids) NOT BETWEEN 1 AND 384
     OR EXISTS (SELECT 1 FROM unnest(p_hypothesis_ids) x WHERE x IS NULL)
     OR (SELECT count(DISTINCT x) FROM unnest(p_hypothesis_ids) x) <> cardinality(p_hypothesis_ids) THEN
    RAISE EXCEPTION 'INVALID_READING_SUPPLY' USING ERRCODE = '22023',
      DETAIL = 'A supply names one to 384 distinct Readings.';
  END IF;
  SELECT t.* INTO turn FROM public.conversation_turns t
   WHERE t.id = p_source_turn_id AND t.role = 'USER' AND t.status = 'GENERATING' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_hypothesis_ids) x
              WHERE NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = x AND h.user_id = turn.user_id)) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.conversation_turn_reading_supplies (source_turn_id, user_id, session_id, hypothesis_ids)
  VALUES (turn.id, turn.user_id, turn.session_id, p_hypothesis_ids)
  ON CONFLICT (source_turn_id) DO NOTHING;
  IF NOT FOUND THEN
    SELECT s.hypothesis_ids INTO stored FROM public.conversation_turn_reading_supplies s WHERE s.source_turn_id = turn.id;
    IF stored IS DISTINCT FROM p_hypothesis_ids THEN
      RAISE EXCEPTION 'READING_SUPPLY_CONFLICT' USING ERRCODE = '22023',
        DETAIL = 'The first record of what a turn''s reply received is the record; a different one is refused, not merged.';
    END IF;
  END IF;
  RETURN true;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE READ v3: six doors, each its own rank and bound; relevance decides candidacy.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.get_my_reading_context_v3(p_session_id uuid, p_terms text[], p_query_embedding real[], p_embedding_model text,
                                                  p_embedding_dimensions integer, p_meaning_min_similarity real, p_door_limit integer)
RETURNS TABLE (id uuid, user_id uuid, statement text, type text, domain text, scope text, origin text, status text, version integer,
               supporting_evidence_ids text[], contradicting_evidence_ids text[], competing_hypothesis_ids uuid[],
               assumptions text[], disconfirming_conditions text[], created_at timestamptz, updated_at timestamptz,
               selection text, topic_thread_id uuid, topic_name text, conversation_started_on date,
               recent_rank integer, topic_rank integer, evidence_terms_rank integer, reading_terms_rank integer, meaning_rank integer,
               related_rank integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  caller uuid := auth.uid();
  window_start timestamptz;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF p_session_id IS NULL OR p_door_limit IS NULL OR p_door_limit NOT BETWEEN 1 AND 64
     OR (p_terms IS NOT NULL AND cardinality(p_terms) > 64)
     OR ((p_query_embedding IS NULL) <> (p_embedding_model IS NULL) OR (p_query_embedding IS NULL) <> (p_embedding_dimensions IS NULL)
         OR (p_query_embedding IS NULL) <> (p_meaning_min_similarity IS NULL))
     OR (p_meaning_min_similarity IS NOT NULL AND (p_meaning_min_similarity = 'NaN'::real OR p_meaning_min_similarity NOT BETWEEN -1 AND 1))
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
  RETURN QUERY
  WITH active AS MATERIALIZED (
    SELECT h.* FROM public.hypotheses h
     WHERE h.user_id = caller AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
  ), session_threads AS MATERIALIZED (
    SELECT s.thread_id FROM public.session_thread_ids_v1(caller, p_session_id) s
  ), term_memories AS MATERIALIZED (
    SELECT DISTINCT 'memory:' || t.memory_id::text AS link
      FROM public.memory_retrieval_terms t
      JOIN public.memories m ON m.id = t.memory_id AND m.user_id = caller
     WHERE t.user_id = caller AND t.term = ANY (coalesce(p_terms, '{}'::text[]))
       AND m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
  ), term_links AS MATERIALIZED (
    SELECT coalesce(array_agg(tm.link), '{}'::text[]) AS links FROM term_memories tm
  ), recent AS MATERIALIZED (
    SELECT ranked.id, ranked.rnk FROM (
      SELECT a.id, (row_number() OVER (ORDER BY a.updated_at DESC, a.id))::integer AS rnk
        FROM active a WHERE a.updated_at >= window_start) ranked
     WHERE ranked.rnk <= p_door_limit
  ), topic AS MATERIALIZED (
    -- Driven from the topic's own bindings and joined to the Reading by its key (never a scan of every Reading per
    -- binding: the verifier's accumulation evidence showed a nested rescan once a person holds thousands of Readings).
    SELECT ranked.id, ranked.rnk FROM (
      SELECT h.id, (row_number() OVER (ORDER BY h.updated_at DESC, h.id))::integer AS rnk
        FROM (SELECT DISTINCT b.hypothesis_id FROM public.thread_reading_bindings b
               WHERE b.user_id = caller AND b.unbound_sp IS NULL AND b.thread_id IN (SELECT st.thread_id FROM session_threads st)) bound
        JOIN public.hypotheses h ON h.id = bound.hypothesis_id AND h.user_id = caller
                                AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')) ranked
     WHERE ranked.rnk <= p_door_limit
  ), evidence_termed AS MATERIALIZED (
    SELECT ranked.id, ranked.rnk FROM (
      SELECT a.id, (row_number() OVER (ORDER BY a.updated_at DESC, a.id))::integer AS rnk
        FROM active a, term_links tl
       WHERE cardinality(tl.links) > 0 AND (a.supporting_evidence_ids && tl.links OR a.contradicting_evidence_ids && tl.links)) ranked
     WHERE ranked.rnk <= p_door_limit
  ), reading_termed AS MATERIALIZED (
    -- Driven from the matching index terms and joined to the Reading by its key (as the topic door).
    SELECT ranked.id, ranked.rnk FROM (
      SELECT h.id, (row_number() OVER (ORDER BY rh.hits DESC, h.updated_at DESC, h.id))::integer AS rnk
        FROM (SELECT t.hypothesis_id, count(*) AS hits FROM public.reading_retrieval_terms t
               WHERE t.user_id = caller AND t.term = ANY (coalesce(p_terms, '{}'::text[]))
               GROUP BY t.hypothesis_id) rh
        JOIN public.hypotheses h ON h.id = rh.hypothesis_id AND h.user_id = caller
                                AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')) ranked
     WHERE ranked.rnk <= p_door_limit
  ), scored AS MATERIALIZED (
    -- Each of the person's vectors of the turn's configuration is scored exactly once (0214's materialized step).
    SELECT e.hypothesis_id AS id, public.reading_embedding_similarity_v1(e.embedding, p_query_embedding) AS similarity
      FROM public.reading_embeddings e
     WHERE p_query_embedding IS NOT NULL AND e.user_id = caller AND e.embedding_model = p_embedding_model
       AND e.dimensions = p_embedding_dimensions AND e.text_format = 1
  ), meaning AS MATERIALIZED (
    SELECT ranked.id, ranked.rnk FROM (
      SELECT sc.id, (row_number() OVER (ORDER BY sc.similarity DESC, sc.id))::integer AS rnk
        FROM scored sc
       WHERE sc.similarity IS NOT NULL AND sc.similarity >= p_meaning_min_similarity AND sc.id IN (SELECT a.id FROM active a)) ranked
     WHERE ranked.rnk <= p_door_limit
  ), seeds AS MATERIALIZED (
    SELECT tp.id FROM topic tp UNION SELECT et.id FROM evidence_termed et
    UNION SELECT rt.id FROM reading_termed rt UNION SELECT mn.id FROM meaning mn
  ), related AS MATERIALIZED (
    -- Option R, one hop: what a seed relates to, and what relates to a seed; current Readings only; never a seed itself.
    SELECT ranked.id, ranked.rnk FROM (
      SELECT a.id, (row_number() OVER (ORDER BY a.updated_at DESC, a.id))::integer AS rnk
        FROM active a
       WHERE a.id NOT IN (SELECT sd.id FROM seeds sd)
         AND (a.id IN (SELECT unnest(r.related_hypothesis_ids) FROM public.hypothesis_reading_relationships r
                        WHERE r.user_id = caller AND r.hypothesis_id IN (SELECT sd.id FROM seeds sd))
              OR a.id IN (SELECT r.hypothesis_id FROM public.hypothesis_reading_relationships r
                           WHERE r.user_id = caller AND r.related_hypothesis_ids && ARRAY(SELECT sd.id FROM seeds sd)))) ranked
     WHERE ranked.rnk <= p_door_limit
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
         (SELECT (s.created_at AT TIME ZONE 'UTC')::date FROM public.conversation_sessions s
           WHERE s.user_id = caller AND a.scope = 'CONVERSATION_SESSION:' || s.id::text) AS conversation_started_on,
         rc.rnk AS recent_rank, tp.rnk AS topic_rank, et.rnk AS evidence_terms_rank, rt.rnk AS reading_terms_rank, mn.rnk AS meaning_rank,
         rl.rnk AS related_rank
    FROM chosen c
    JOIN public.hypotheses a ON a.id = c.id AND a.user_id = caller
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
       ORDER BY (b.thread_id IN (SELECT st.thread_id FROM session_threads st)) DESC, b.created_at, b.binding_id
       LIMIT 1) tpn ON true
   -- A deterministic order; the API fuses the doors' ranks itself (ties keep this order).
   ORDER BY a.updated_at DESC, a.id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. OWNERSHIP, GRANTS AND RETIREMENT: v3 reaches authenticated only, the supply v2 service_role only; v2 of the read and
--    v1 of the supply leave every role.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.record_turn_reading_supply_v2(uuid,uuid[])',
    'public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
  END LOOP;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer) FROM %I', r);
      EXECUTE format('REVOKE ALL ON FUNCTION public.record_turn_reading_supply_v1(uuid,uuid[]) FROM %I', r);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.record_turn_reading_supply_v2(uuid,uuid[]) TO service_role;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer) TO authenticated;
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT pg_get_function_result('public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer)'::regprocedure))
     <> regexp_replace((SELECT pg_get_function_result('public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer)'::regprocedure)),
                       '\)$', ', related_rank integer)') THEN
    RAISE EXCEPTION '0215: the read v3 is v2 plus the related rank';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND (has_function_privilege('authenticated', 'public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.record_turn_reading_supply_v2(uuid,uuid[])', 'EXECUTE')) THEN
    RAISE EXCEPTION '0215: Readings reach a client only through the one authorized read';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role')
     AND (has_function_privilege('service_role', 'public.record_turn_reading_supply_v1(uuid,uuid[])', 'EXECUTE')
       OR NOT has_function_privilege('service_role', 'public.record_turn_reading_supply_v2(uuid,uuid[])', 'EXECUTE')
       OR has_function_privilege('service_role', 'public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0215: the supply v2 is the one supply path';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND has_function_privilege('anon', 'public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION '0215: no anonymous read';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conname = 'conversation_turn_reading_supplies_bound_check'
                  AND pg_get_constraintdef(c.oid) ~ '384') THEN
    RAISE EXCEPTION '0215: a supply names one to 384 Readings';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conname = 'hypothesis_reading_relationships_bound_check'
                  AND pg_get_constraintdef(c.oid) ~ '\m8\M') THEN
    RAISE EXCEPTION '0215: Option R''s relationship bound is unchanged';
  END IF;
END$$;

COMMIT;
