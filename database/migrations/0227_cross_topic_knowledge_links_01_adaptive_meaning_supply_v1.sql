-- =====================================================================================================================
-- 0227 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (Task 6, workstream C): THE MEANING DOOR SEPARATES CANDIDATE BREADTH FROM WHAT IT
-- OFFERS - get_my_reading_context_v5, the one reply-context read, whose meaning door CONSIDERS the person's nearest current
-- Readings up to the door bound shared by every door, and OFFERS on its own only those whose similarity stands out from the
-- person's own similarity distribution for THIS turn (the evidence head), else the single nearest. No fixed k, no
-- absolute similarity floor, no reserved share, no model call.
--
-- Why. 0218's door returned the k nearest current Readings, k = READING_MEANING_DOOR_LIMIT, and every one of them was a
-- candidate of the reply. The Product Owner accepted k = 1 only as a PROVISIONAL development calibration result (record
-- §18.3), and k = 16 is not a policy either: it offers sixteen Readings to "what is the capital of Australia". A fixed k
-- couples two different things - how many Readings the door CONSIDERS (breadth: a transport and latency bound) and how
-- many it OFFERS to the reply (supply: a question of relevance evidence, then the Adaptive Knowledge Context budget).
--
-- The evidence the door already computes. The door scores EVERY one of the person's current vectors exactly (an exact
-- per-owner scan, 0218 / 0216: no approximate index), so the turn's whole similarity distribution over the person's own
-- Readings is in hand at no extra scan. Its centre and spread (population mean and standard deviation over the n scored
-- current Readings) turn each similarity into a MARGIN: how many of the person's own standard deviations it stands above
-- their own centre, for this turn. The margin is relative to the person and the turn - never an absolute similarity, so no
-- universal threshold exists anywhere in this read (record §18.3: no absolute floor separates related from unrelated).
--
-- The evidence head. A Reading is offered by the meaning door on its own when its margin reaches sqrt(2 ln n): the
-- UNIVERSAL THRESHOLD of Donoho and Johnstone (Biometrika 1994, "Ideal spatial adaptation by wavelet shrinkage") - the
-- asymptotic upper envelope of the maximum of n Gaussian background draws (the probability that the largest of n unrelated
-- draws exceeds it tends to 0). It is NOT their expected maximum, which is lower (about 2.7 standard deviations at
-- n = 170, against sqrt(2 ln 170) = 3.205). Here it is a HEURISTIC: cosine similarities are not Gaussian, and the person's
-- background contains the relevant Readings themselves (several strong ones widen the spread and can mask each other).
-- It needs no tuning and grows with the person's own n; it is not a fixed similarity. Its provenance is declared: it was
-- CHOSEN because, at the calibration corpus's n = 170 (record §18.3, real text-embedding-3-small vectors), it coincides
-- with the per-turn margin rule Z(3.25) that was fitted on the corpus's TRAIN split - so its all-query figures are
-- partly in-sample, and its scaling with n is unvalidated (n = 170 is the only real n measured). When NO Reading stands
-- out, the door offers its single nearest Reading - the provisional behaviour (k = 1) that the real-Luna check found steers
-- no unrelated reply (record §18.3b) - so the door never offers less than it did, and Luna still judges what it is offered.
-- Measured on the same corpus (offline, real vectors; workstream C report), the head plus the nearest offers 1 - 3
-- Readings (in practice k ~ 1.2): on the HELD-OUT split, gold recall 0.714 against 0.690 for k = 1 (1.34 offered per
-- turn; 1.33 against 1.00 on unrelated turns) - a gain within noise; on all 140 queries 0.657 against 0.616. Recall is
-- greater than k = 1 on NEGATION, CORRECTION, LEXICAL_DISTRACTOR, PEOPLE and CROSS_TOPIC turns, and EQUAL to it on
-- PARAPHRASE, IMPLICIT and HISTORICAL turns; never lower.
--
-- What the breadth is for. The door CONSIDERS the nearest p_door_limit current Readings (the technical bound every door
-- has: 64, MAX_READING_CONTEXT_DOOR). A considered Reading the door does not offer reaches the reply only when another door
-- brings it (topic, the turn's terms, the Reading's own terms, recency, Option R); it then carries its meaning rank and
-- margin, so the API's rank fusion sees two doors agreeing (hybrid retrieval: meaning corroborates the lexical doors far
-- deeper than k = 1 could). A considered Reading the door does not offer and no other door brings is NOT a row of the read:
-- an unrelated turn is not handed sixty-four irrelevant Readings because space remains (C-10.1: relevance decides
-- candidacy, the budget decides how much). Option R's one hop (the RELATED door) is seeded by the OFFERED meaning Readings
-- only, never by the merely considered ones.
--
--   1. THE READ v5. v4's contract exactly (0218: the same six doors, the same validation of every lexical argument, the
--      same isolation, the same probes - F-3 is unchanged) except the meaning door:
--        - p_meaning_limit is GONE (the signature has six arguments): the breadth is p_door_limit, like every door;
--        - the door scores every current vector of the configuration once (scored), takes its centre, spread and count
--          (background), ranks the nearest p_door_limit (meaning, ties by id) and computes each one's margin and whether
--          it is OFFERED (margin >= sqrt(2 ln n); else the nearest alone when none is);
--        - seeds and the union take the OFFERED meaning Readings only; every row with a meaning rank carries three more
--          columns: meaning_margin (double precision; NULL when the person has fewer than two scored Readings or no
--          spread - "no spread" is decided exactly, max(similarity) = min(similarity), never by a rounding-sensitive
--          stddev > 0 test, so bit-identical similarities offer the nearest alone and never all considered Readings),
--          meaning_offered (boolean) and meaning_scored (integer: n, the person's scored current Readings - when it
--          exceeds p_door_limit the door's breadth was saturated, which the API reports, never silent); all three NULL on a
--          row without a meaning rank;
--        - a row's selection is 'MEANING' only when the meaning door offered it.
--      Without a query embedding the meaning door is closed and the read is v4's exactly (proven by the verifier).
--   2. RETIREMENT. v4 leaves every role (its body is unchanged; the historical verifiers call it as its owner under the
--      person's claims). v5 reaches authenticated only. One read path.
--
-- No table is created, altered or written. Forward-only. Migrations 0001-0226 are byte-unchanged.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE READ v5.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.get_my_reading_context_v5(p_session_id uuid, p_terms text[], p_query_embedding real[], p_embedding_model text,
                                                 p_embedding_dimensions integer, p_door_limit integer)
RETURNS TABLE (id uuid, user_id uuid, statement text, type text, domain text, scope text, origin text, status text, version integer,
               supporting_evidence_ids text[], contradicting_evidence_ids text[], competing_hypothesis_ids uuid[],
               assumptions text[], disconfirming_conditions text[], created_at timestamptz, updated_at timestamptz,
               selection text, topic_thread_id uuid, topic_name text, conversation_started_at timestamptz,
               recent_rank integer, topic_rank integer, evidence_terms_rank integer, reading_terms_rank integer, meaning_rank integer,
               related_rank integer, meaning_margin double precision, meaning_offered boolean, meaning_scored integer)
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
     OR ((p_query_embedding IS NULL) <> (p_embedding_model IS NULL) OR (p_query_embedding IS NULL) <> (p_embedding_dimensions IS NULL))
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
  ), scored AS MATERIALIZED (
    -- Each of the person's vectors of the turn's configuration scored ONCE (exact, per owner, through the one similarity
    -- function both storages answer); the current Readings among them kept. This is the turn's whole distribution over
    -- the person's own current Readings - the background every margin below is measured against.
    SELECT cur.id, sc.similarity
      FROM (SELECT e.hypothesis_id, public.reading_embedding_similarity_v1(e.embedding, p_query_embedding) AS similarity
              FROM public.reading_embeddings e
             WHERE p_query_embedding IS NOT NULL AND e.user_id = caller AND e.embedding_model = p_embedding_model
               AND e.dimensions = p_embedding_dimensions AND e.text_format = 1
            OFFSET 0) sc
      CROSS JOIN LATERAL (SELECT h.id, h.user_id, h.status FROM public.hypotheses h WHERE h.id = sc.hypothesis_id LIMIT 1) cur
     WHERE cur.user_id = caller AND cur.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
       AND sc.similarity IS NOT NULL
  ), background AS MATERIALIZED (
    -- The person's own centre and spread for THIS turn, and n; the evidence bar is the universal threshold sqrt(2 ln n)
    -- standard deviations above the centre (the asymptotic upper envelope of the maximum of n background draws; a
    -- heuristic here). No spread is decided exactly (max = min, n = 1 included): bit-identical similarities have no margin,
    -- whatever rounding noise stddev_pop would report.
    SELECT count(*)::integer AS n, avg(s.similarity) AS centre,
           CASE WHEN max(s.similarity) > min(s.similarity) THEN stddev_pop(s.similarity) END AS spread,
           CASE WHEN count(*) >= 2 THEN sqrt(2 * ln(count(*)::double precision)) END AS bar
      FROM scored s
  ), considered AS MATERIALIZED (
    -- BREADTH: the nearest p_door_limit current Readings (the door bound every door has), ties by id, each with its margin.
    SELECT d.id, (row_number() OVER (ORDER BY d.similarity DESC, d.id))::integer AS rnk,
           CASE WHEN b.spread > 0 THEN (d.similarity - b.centre) / b.spread END AS margin, b.bar, b.n
      FROM (SELECT s.id, s.similarity FROM scored s ORDER BY s.similarity DESC, s.id LIMIT p_door_limit) d
     CROSS JOIN background b
  ), meaning AS MATERIALIZED (
    -- SUPPLY: offered on its own when the margin reaches the bar (the evidence head); when none does, the nearest alone.
    SELECT c.id, c.rnk, c.margin, c.n,
           (coalesce(c.margin >= c.bar, false)
            OR (c.rnk = 1 AND NOT EXISTS (SELECT 1 FROM considered x WHERE coalesce(x.margin >= x.bar, false)))) AS offered
      FROM considered c
  ), seeds AS MATERIALIZED (
    SELECT tp.id FROM topic tp UNION SELECT et.id FROM evidence_termed et
    UNION SELECT rt.id FROM reading_termed rt UNION SELECT mn.id FROM meaning mn WHERE mn.offered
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
    -- A considered meaning Reading that is not offered is a row only when another door brings it.
    SELECT rc.id FROM recent rc UNION SELECT sd.id FROM seeds sd UNION SELECT rl.id FROM related rl
  )
  SELECT a.id, a.user_id, a.statement, a.type, a.domain, a.scope, a.origin, a.status, a.version,
         a.supporting_evidence_ids, a.contradicting_evidence_ids, a.competing_hypothesis_ids, a.assumptions, a.disconfirming_conditions,
         a.created_at, a.updated_at,
         CASE WHEN tp.id IS NOT NULL AND et.id IS NOT NULL THEN 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS'
              WHEN tp.id IS NOT NULL THEN 'TOPIC_CONTINUITY'
              WHEN et.id IS NOT NULL THEN 'EVIDENCE_TERMS'
              WHEN rt.id IS NOT NULL THEN 'READING_TERMS'
              WHEN mn.offered THEN 'MEANING'
              WHEN rl.id IS NOT NULL THEN 'RELATED'
              ELSE 'RECENT' END AS selection,
         tpn.thread_id AS topic_thread_id,
         tpn.name AS topic_name,
         -- D-CTKL-05: the conversation's start INSTANT: the API reads it in the person's zone (unchanged from v4).
         (SELECT s.created_at FROM public.conversation_sessions s
           WHERE s.user_id = caller AND a.scope = 'CONVERSATION_SESSION:' || s.id::text) AS conversation_started_at,
         rc.rnk AS recent_rank, tp.rnk AS topic_rank, et.rnk AS evidence_terms_rank, rt.rnk AS reading_terms_rank, mn.rnk AS meaning_rank,
         rl.rnk AS related_rank, mn.margin AS meaning_margin, mn.offered AS meaning_offered, mn.n AS meaning_scored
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
-- 2. OWNERSHIP, GRANTS AND RETIREMENT: v5 reaches authenticated only; v4 leaves every role.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  r text;
BEGIN
  ALTER FUNCTION public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer) OWNER TO postgres;
  REVOKE ALL ON FUNCTION public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer) FROM PUBLIC;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer) FROM %I', r);
      EXECUTE format('REVOKE ALL ON FUNCTION public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer) FROM %I', r);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer) TO authenticated;
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v5 constant regprocedure := 'public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)'::regprocedure;
  v4 constant regprocedure := 'public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer)'::regprocedure;
  body text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = v5);
  r text;
BEGIN
  -- v5 keeps v4's columns exactly and adds the meaning door's three evidence columns at the end.
  IF pg_get_function_result(v5) <> left(pg_get_function_result(v4), -1) || ', meaning_margin double precision, meaning_offered boolean, meaning_scored integer)'
     OR right(pg_get_function_result(v4), 1) <> ')' THEN
    RAISE EXCEPTION '0227: the read v5 keeps v4''s columns and adds meaning_margin, meaning_offered and meaning_scored';
  END IF;
  IF (SELECT pg_get_userbyid(p.proowner) FROM pg_proc p WHERE p.oid = v5) <> 'postgres'
     OR (SELECT p.proconfig FROM pg_proc p WHERE p.oid = v5) IS DISTINCT FROM ARRAY['search_path=""']
     OR NOT (SELECT p.prosecdef FROM pg_proc p WHERE p.oid = v5)
     OR (SELECT p.provolatile FROM pg_proc p WHERE p.oid = v5) <> 's' THEN
    RAISE EXCEPTION '0227: v5 is owned by postgres, SECURITY DEFINER, STABLE, with an empty search_path';
  END IF;
  -- No fixed k, no absolute floor, storage-agnostic: the one similarity function, breadth = the door bound, the bar is
  -- the person's own sqrt(2 ln n), only offered Readings seed Option R and enter the union.
  IF position('reading_embedding_similarity_v1(e.embedding, p_query_embedding)' IN body) = 0
     OR position('LIMIT p_door_limit) d' IN body) = 0
     OR position('sqrt(2 * ln(count(*)::double precision))' IN body) = 0
     OR position('UNION SELECT mn.id FROM meaning mn WHERE mn.offered' IN body) = 0
     OR position('CASE WHEN max(s.similarity) > min(s.similarity) THEN stddev_pop(s.similarity) END AS spread' IN body) = 0
     OR body ~* 'p_meaning_limit|min_similarity|extensions\.|<=>' THEN
    RAISE EXCEPTION '0227: the meaning door considers the door bound, offers its evidence head (else the nearest), with no k and no floor';
  END IF;
  IF has_function_privilege('public', v5, 'EXECUTE') OR has_function_privilege('public', v4, 'EXECUTE') THEN
    RAISE EXCEPTION '0227: no PUBLIC execute on a read';
  END IF;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)
       AND (has_function_privilege(r, v4, 'EXECUTE') OR (has_function_privilege(r, v5, 'EXECUTE') <> (r = 'authenticated'))) THEN
      RAISE EXCEPTION '0227: v5 reaches authenticated only and v4 reaches no role (%)', r;
    END IF;
  END LOOP;
END$$;

COMMIT;
