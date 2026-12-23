-- 0292 - ISR-01 ARC 2 / Stage 5 (Integrated Completion & Conversational Intelligence): the Personal reply's ONE fenced
--        read of what ANDEEL holds about the person (contract sections 3.3 and 3.4; R-3, R-7, R-8, R-10, R-14; A-11).
--
-- WHY. Until now the reply's knowledge came from several reads joined by rules in the application: a keyword list decided
-- whether anything was searched for, a table of types decided what is central, and the caller of 0289's read always passed
-- "what the conversation still holds" and "which keys are loaded" as empty, so nothing was ever reused.
--
-- WHAT THIS ADDS (additive: no existing row, table or function is changed)
--   public.server_personal_reply_knowledge_v1      the read, once a turn, for a text reply, a voice reply and a live call.
--   public.server_personal_reply_inventory_v1      ids and reason codes only, for the evaluation's supply trace. No
--                                                  product path calls it.
--
-- WHAT THE READ ANSWERS, all of it from one snapshot:
--   standing   what the model itself judged CORE (0291 stores its judgement as importance 0.9 / 0.6 / 0.3), and the valid
--              Picture sentences. `unjudged`: rows no judgement of the model's was ever stored for - written before 0291, or
--              by the person's own explicit command - whose importance is a constant of their TYPE. That number is not read
--              as a judgement: they are offered after the judged ones, in the order of the person's own emphasis (how often
--              and how lately they said it), never by type or slot.
--   found      what this turn's search found, in the search's own rank order (0243's hybrid search where the person's
--              retrieval is ACTIVE; otherwise the word index alone). No similarity threshold is added here.
--   readings   the understanding found for this turn, the one the person opened to talk about, and those still in play;
--              each with the Memories it rests on. The Readings of the present conversation are not added merely for being
--              of it.
--   keys       a key comes into play when the MEANING of this turn found a Memory that carries it. One word shared with the
--              message does not bring it (R-14), and a key that is only still in play is reported apart from one hit now
--              (`hit`), so the caller can let it retire.
--   retained   the Memories the conversation still holds, returned as CURRENT content through the same fences. One that was
--              corrected is answered by what replaced it (`replaced`); one that may no longer be served is simply absent.
--   items      every Memory named above, once, with what the reply needs to know of it. Two or more current facts of the
--              person in one single-valued slot name each other (`mates`, K-11): the caller serves them together or not at all.
--
-- FENCES, on every call, before anything is returned: consent (knowledge_usable_for_v1), the person's own rows only, live,
-- unexpired, not barred (a deletion, what rests on it, a hold for review), the Picture's validity, a Reading's reliance
-- (0151). `p_covered` is the caller's answer on whether the reply provider is named by the cognitive-analysis consent: when
-- it is false nothing analysis produced is answered (0260's rule) - no Reading, no Picture, no key. STABLE: it writes nothing.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHAT MAY BE SUPPLIED NOW
-- ---------------------------------------------------------------------------------------------------------------------
-- An Interaction Preference has its own canonical record and a Derived Insight is not a statement: neither is knowledge here
-- (0172's rule, unchanged).
CREATE FUNCTION cognition_private.reply_memory_ids_v1(p_user_id uuid, p_covered boolean) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(pg_catalog.array_agg(m.id), '{}'::uuid[])
    FROM public.memories m
   WHERE m.user_id = p_user_id AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT')
     AND m.id IN (SELECT cognition_private.servable_memory_ids_v1(p_user_id, ARRAY(SELECT x.id FROM public.memories x WHERE x.user_id = p_user_id AND x.status = 'ACTIVE')))
     AND (p_covered OR NOT cognition_private.analysis_memory_chain_v1(p_user_id, cognition_private.memory_chains_v1(p_user_id, ARRAY[m.id])))
$$;

-- Of these Readings, those that may be supplied: the person's, in a standing that still holds, not barred, and nothing known
-- against relying on them (0151's verdict: NONE).
CREATE FUNCTION cognition_private.reply_reading_ids_v1(p_user_id uuid, p_ids uuid[]) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT h.id FROM public.hypotheses h
   WHERE h.user_id = p_user_id AND h.id = ANY (p_ids) AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
     AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = 'READING' AND b.id = h.id)
     AND public.hypothesis_evidence_change_core_v1(h.user_id, h.id, h.supporting_evidence_ids, h.contradicting_evidence_ids, CURRENT_TIMESTAMP) = 'NONE'
$$;

-- The importance the model's own judgement is stored as (0291). Any other number is a constant of the row's type.
CREATE FUNCTION cognition_private.judged_importance_v1(p_importance double precision) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE pg_catalog.round(p_importance::numeric, 2) WHEN 0.90 THEN 'CORE' WHEN 0.60 THEN 'USEFUL' WHEN 0.30 THEN 'MINOR' END
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE READ
-- ---------------------------------------------------------------------------------------------------------------------
-- p_covered              whether analysed knowledge may reach this reply's provider
-- p_terms                this turn's words, as the retriever normalises them (the search's bound: 32)
-- p_query_embedding ...  this turn's one query vector, or NULLs
-- p_retained_ids         the Memories the conversation still holds in play
-- p_retained_reading_ids the Readings it still holds in play
-- p_loaded_keys          the keys all of whose Memories it already holds
-- p_wanted_keys          the keys still in play from the last few turns
-- p_known_version        the knowledge version it last saw (NULL: none)
-- A loaded key is not expanded again while the person's knowledge has not moved: its Memories come back as `retained`.
CREATE FUNCTION public.server_personal_reply_knowledge_v1(p_user_id uuid, p_covered boolean, p_terms text[], p_query_embedding real[], p_embedding_model text,
  p_dimensions integer, p_retained_ids uuid[], p_retained_reading_ids uuid[], p_loaded_keys text[], p_wanted_keys text[], p_known_version text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_memories uuid[];
  v_organized boolean;
  v_hybrid boolean;
  v_version text;
  v_changed boolean;
  v_found uuid[] := '{}';
  v_meant uuid[] := '{}';
  v_found_readings uuid[] := '{}';
  v_opened uuid;
  v_readings uuid[];
  v_replaced jsonb;
  v_retained uuid[];
  v_core uuid[];
  v_unjudged uuid[];
  v_hit_keys text[] := '{}';
  v_keys text[] := '{}';
  v_bundles jsonb := '[]';
  v_reading_rows jsonb;
  v_named uuid[];
BEGIN
  IF p_user_id IS NULL OR p_covered IS NULL OR p_terms IS NULL OR p_retained_ids IS NULL OR p_retained_reading_ids IS NULL OR p_loaded_keys IS NULL
     OR p_wanted_keys IS NULL OR pg_catalog.cardinality(p_terms) > 32 OR pg_catalog.cardinality(p_retained_ids) > 512
     OR pg_catalog.cardinality(p_retained_reading_ids) > 128 OR pg_catalog.cardinality(p_loaded_keys) > 64 OR pg_catalog.cardinality(p_wanted_keys) > 16
     OR (p_query_embedding IS NULL) <> (p_embedding_model IS NULL) OR (p_query_embedding IS NULL) <> (p_dimensions IS NULL) THEN
    RAISE EXCEPTION 'PERSONAL_REPLY_KNOWLEDGE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN pg_catalog.jsonb_build_object('state', 'UNUSABLE'); END IF;

  v_memories := cognition_private.reply_memory_ids_v1(p_user_id, p_covered);
  v_organized := p_covered AND cognition_private.organization_active_v1(p_user_id);
  v_hybrid := p_covered AND coalesce(cognition_private.knowledge_mode_active_v1(p_user_id, cognition_private.reply_retrieval_responsibility_v1()), 'LEGACY') = 'ACTIVE';

  -- The version 0289 defines: anything that can change what may be served moves it.
  v_version := pg_catalog.md5(pg_catalog.concat_ws('|', p_covered::text,
    (SELECT h.epoch::text FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id),
    (SELECT pg_catalog.concat(count(*), ':', max(m.updated_at)) FROM public.memories m WHERE m.user_id = p_user_id),
    (SELECT pg_catalog.concat(count(*), ':', max(greatest(p.created_at, p.last_stated_at, p.ended_at, p.pending_since, p.pending_closed_at)))
       FROM public.memory_retrieval_profiles p WHERE p.user_id = p_user_id),
    pg_catalog.cardinality(v_memories)::text,
    (SELECT pg_catalog.concat(count(*), ':', max(k.created_at)) FROM cognition_private.memory_context_keys k WHERE k.user_id = p_user_id)));
  v_changed := p_known_version IS DISTINCT FROM v_version;

  -- THE SEARCH, every turn.
  IF v_hybrid THEN
    SELECT coalesce(pg_catalog.array_agg(r.item_id ORDER BY r.rank), '{}'::uuid[]),
           coalesce(pg_catalog.array_agg(r.item_id ORDER BY r.rank) FILTER (WHERE r.meaning_offered), '{}'::uuid[])
      INTO v_found, v_meant
      FROM public.server_unified_retrieval_v1(p_user_id, cognition_private.reply_retrieval_responsibility_v1(), p_terms, p_query_embedding, p_embedding_model,
                                              p_dimensions, ARRAY['MEMORY_ITEM'], NULL, NULL, NULL, 32) r
     WHERE r.item_id = ANY (v_memories);
    SELECT coalesce(pg_catalog.array_agg(r.item_id ORDER BY r.rank), '{}'::uuid[]) INTO v_found_readings
      FROM public.server_unified_retrieval_v1(p_user_id, cognition_private.reply_retrieval_responsibility_v1(), p_terms, p_query_embedding, p_embedding_model,
                                              p_dimensions, ARRAY['READING'], NULL, NULL, NULL, 32) r;
  ELSE
    SELECT coalesce(pg_catalog.array_agg(w.id ORDER BY w.hits DESC, w.stated DESC, w.id), '{}'::uuid[]) INTO v_found
      FROM (SELECT t.memory_id AS id, count(*) AS hits, max(coalesce(p.last_stated_at, m.created_at)) AS stated
              FROM public.memory_retrieval_terms t
              JOIN public.memories m ON m.id = t.memory_id AND m.user_id = t.user_id
              LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
             WHERE t.user_id = p_user_id AND t.term = ANY (p_terms) AND t.memory_id = ANY (v_memories)
             GROUP BY t.memory_id ORDER BY 2 DESC, 3 DESC, 1 LIMIT 32) w;
    IF p_covered THEN
      SELECT coalesce(pg_catalog.array_agg(w.id ORDER BY w.hits DESC, w.at DESC, w.id), '{}'::uuid[]) INTO v_found_readings
        FROM (SELECT t.hypothesis_id AS id, count(*) AS hits, max(h.updated_at) AS at
                FROM public.reading_retrieval_terms t JOIN public.hypotheses h ON h.id = t.hypothesis_id AND h.user_id = t.user_id
               WHERE t.user_id = p_user_id AND t.term = ANY (p_terms)
                 AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
               GROUP BY t.hypothesis_id ORDER BY 2 DESC, 3 DESC, 1 LIMIT 32) w;
    END IF;
  END IF;

  -- UNDERSTANDING: the one the person opened (0126: open, recent, the exact version they saw), what was found, what is held.
  IF p_covered THEN
    SELECT f.hypothesis_id INTO v_opened
      FROM public.understanding_discussion_focus f JOIN public.hypotheses h ON h.id = f.hypothesis_id AND h.user_id = f.user_id AND h.version = f.hypothesis_version
     WHERE f.user_id = p_user_id AND f.closed_at IS NULL AND f.opened_at >= CURRENT_TIMESTAMP - interval '30 minutes'
     ORDER BY f.opened_at DESC LIMIT 1;
    v_readings := ARRAY(SELECT cognition_private.reply_reading_ids_v1(p_user_id,
                          pg_catalog.array_remove(v_found_readings || p_retained_reading_ids || v_opened, NULL)));
  ELSE
    v_readings := '{}';
  END IF;
  v_found_readings := ARRAY(SELECT r FROM pg_catalog.unnest(v_found_readings) WITH ORDINALITY x(r, o) WHERE r = ANY (v_readings) ORDER BY o);
  SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', h.id, 'v', h.version::text, 'statement', h.statement, 'formedAt', h.created_at,
           'opened', h.id IS NOT DISTINCT FROM v_opened,
           'contested', EXISTS (SELECT 1 FROM public.understanding_contests c WHERE c.user_id = p_user_id AND c.hypothesis_id = h.id AND c.lifecycle = 'UNDER_REVIEW'),
           'rests', (SELECT coalesce(pg_catalog.jsonb_agg(e.id ORDER BY e.o), '[]'::jsonb)
                       FROM (SELECT public.personal_evidence_memory_id_v1(l.link) AS id, min(l.o) AS o
                               FROM pg_catalog.unnest(h.supporting_evidence_ids) WITH ORDINALITY l(link, o) GROUP BY 1) e
                      WHERE e.id = ANY (v_memories))) ORDER BY h.created_at, h.id), '[]'::jsonb)
    INTO v_reading_rows FROM public.hypotheses h WHERE h.user_id = p_user_id AND h.id = ANY (v_readings);

  -- WHAT THE CONVERSATION STILL HOLDS: still servable, or what replaced it (a correction's successor, 0152 / 0290).
  WITH RECURSIVE step(origin, id, depth) AS (
    SELECT r, r, 0 FROM pg_catalog.unnest(p_retained_ids) r WHERE NOT r = ANY (v_memories)
    UNION
    SELECT s.origin, n.id, s.depth + 1 FROM step s
      JOIN LATERAL (SELECT m.id FROM public.memories m WHERE m.user_id = p_user_id AND m.supersedes_memory_id = s.id
                    UNION SELECT d.primary_memory_id FROM public.memory_equivalence_dispositions d WHERE d.user_id = p_user_id AND d.memory_id = s.id) n ON true
     WHERE s.depth < 32 AND NOT s.id = ANY (v_memories))
  SELECT coalesce(pg_catalog.jsonb_agg(DISTINCT pg_catalog.jsonb_build_object('from', s.origin, 'to', s.id)), '[]'::jsonb) INTO v_replaced
    FROM step s WHERE s.id = ANY (v_memories);
  v_retained := ARRAY(SELECT r FROM pg_catalog.unnest(p_retained_ids) r WHERE r = ANY (v_memories)
                      UNION SELECT (x ->> 'to')::uuid FROM pg_catalog.jsonb_array_elements(v_replaced) x);

  -- THE CONTEXT KEYS IN PLAY, hit now before merely still in play, within the active context's key cap (K-12).
  IF v_organized THEN
    v_hit_keys := ARRAY(SELECT k.context_key FROM cognition_private.servable_context_keys_v1(p_user_id) k
                          JOIN pg_catalog.unnest(v_meant) WITH ORDINALITY x(id, o) ON x.id = k.memory_id
                         GROUP BY k.context_key ORDER BY min(x.o), k.context_key LIMIT 16);
    v_keys := ARRAY(SELECT u.key FROM (SELECT h.key, 0 AS late, h.o FROM pg_catalog.unnest(v_hit_keys) WITH ORDINALITY h(key, o)
                                       UNION ALL SELECT w.key, 1, w.o FROM pg_catalog.unnest(p_wanted_keys) WITH ORDINALITY w(key, o)
                                                  WHERE NOT w.key = ANY (v_hit_keys)
                                                    AND w.key IN (SELECT k.context_key FROM cognition_private.servable_context_keys_v1(p_user_id) k)) u
                     ORDER BY u.late, u.o LIMIT 16);
    -- A key brings the CURRENT knowledge under it; what ended is history and arrives when a search finds it (0289's S2).
    SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('key', g.key, 'ids', b.ids) ORDER BY g.o), '[]'::jsonb) INTO v_bundles
      FROM pg_catalog.unnest(v_keys) WITH ORDINALITY g(key, o)
      CROSS JOIN LATERAL (SELECT coalesce(pg_catalog.jsonb_agg(z.id ORDER BY z.closed, z.stated DESC, z.id), '[]'::jsonb) AS ids
                            FROM (SELECT k.memory_id AS id, (p.pending_state IS DISTINCT FROM 'OPEN') AS closed, coalesce(p.last_stated_at, k.created_at) AS stated
                                    FROM cognition_private.memory_context_keys k
                                    LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = k.memory_id AND p.user_id = k.user_id
                                   WHERE k.user_id = p_user_id AND k.context_key = g.key AND k.memory_id = ANY (v_memories)
                                     AND p.ended_at IS NULL AND p.temporal IS DISTINCT FROM 'PAST'
                                   ORDER BY 2, 3 DESC, 1 LIMIT 64) z) b
     WHERE v_changed OR NOT g.key = ANY (p_loaded_keys);
  END IF;

  -- THE STANDING PICTURE. A judgement made of something that has since ENDED was made of what was true then: it no longer
  -- places it here. Something judged central while already past (a loss, a childhood) keeps its place.
  v_core := ARRAY(SELECT m.id FROM public.memories m LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
                   WHERE m.user_id = p_user_id AND m.id = ANY (v_memories) AND cognition_private.judged_importance_v1(m.importance) = 'CORE' AND p.ended_at IS NULL
                   ORDER BY coalesce(p.last_stated_at, m.created_at) DESC, m.id LIMIT 128);
  v_unjudged := ARRAY(SELECT m.id FROM public.memories m LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
                       WHERE m.user_id = p_user_id AND m.id = ANY (v_memories) AND cognition_private.judged_importance_v1(m.importance) IS NULL
                         AND p.ended_at IS NULL AND p.temporal IS DISTINCT FROM 'PAST'
                       ORDER BY coalesce(p.restated_count, 0) DESC, coalesce(p.last_stated_at, m.created_at) DESC, m.id LIMIT 128);

  v_named := ARRAY(SELECT DISTINCT i FROM pg_catalog.unnest(v_core || v_unjudged || v_found || v_retained
                       || ARRAY(SELECT (e #>> '{}')::uuid FROM pg_catalog.jsonb_array_elements(v_bundles) b, pg_catalog.jsonb_array_elements(b -> 'ids') e)
                       || ARRAY(SELECT (e #>> '{}')::uuid FROM pg_catalog.jsonb_array_elements(v_reading_rows) r, pg_catalog.jsonb_array_elements(r -> 'rests') e)) i);

  RETURN pg_catalog.jsonb_build_object('state', 'ANSWERED', 'organized', v_organized, 'search', CASE WHEN v_hybrid THEN 'HYBRID' ELSE 'WORDS' END,
    'version', v_version, 'changed', v_changed,
    'picture', CASE WHEN v_organized THEN (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', s.id, 'sentence', s.sentence, 'formedAt', s.formed_at,
                                                             'rests', pg_catalog.to_jsonb(s.memory_ids)) ORDER BY s.formed_at, s.id), '[]'::jsonb)
                                             FROM cognition_private.personal_picture_valid_v1(p_user_id) s) ELSE '[]'::jsonb END,
    'core', pg_catalog.to_jsonb(v_core), 'unjudged', pg_catalog.to_jsonb(v_unjudged), 'found', pg_catalog.to_jsonb(v_found),
    'retained', pg_catalog.to_jsonb(v_retained), 'replaced', v_replaced,
    'readings', v_reading_rows, 'foundReadings', pg_catalog.to_jsonb(v_found_readings),
    'keys', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('key', k.key, 'hit', k.key = ANY (v_hit_keys)) ORDER BY k.o), '[]'::jsonb)
               FROM pg_catalog.unnest(v_keys) WITH ORDINALITY k(key, o)),
    'bundles', v_bundles,
    'items', (
      WITH known AS MATERIALIZED (
        SELECT m.id, m.content, m.source, m.created_at, m.updated_at, m.expires_at, m.version, a.subject, p.slot, p.temporal, p.ended_at, p.pending_state, p.pending_since,
               p.pending_closed_at, coalesce(p.last_stated_at, m.created_at) AS stated
          FROM public.memories m
          LEFT JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
          LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
         WHERE m.user_id = p_user_id AND m.id = ANY (v_memories)
      ), slots AS MATERIALIZED (
        -- 0171 / 0172's same-slot rule: two or more CURRENT facts of the person in one single-valued slot.
        SELECT k.slot, pg_catalog.array_agg(k.id ORDER BY k.id) AS ids FROM known k
         WHERE k.slot IS NOT NULL AND k.subject = 'SELF' AND k.temporal = 'CURRENT' AND k.ended_at IS NULL GROUP BY k.slot HAVING count(*) > 1
      ), wanted AS (
        SELECT n AS id FROM pg_catalog.unnest(v_named) n
        UNION SELECT i FROM slots s, pg_catalog.unnest(s.ids) i WHERE s.ids && v_named
      )
      SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', k.id,
               'v', pg_catalog.md5(pg_catalog.concat_ws('|', k.version, k.updated_at, k.temporal, k.stated, k.ended_at, k.pending_state, k.pending_since, k.pending_closed_at, k.expires_at)),
               'content', k.content, 'source', k.source, 'subject', k.subject, 'temporal', k.temporal, 'ended', k.ended_at IS NOT NULL,
               'awaited', k.pending_state IS NOT DISTINCT FROM 'OPEN', 'lastStatedAt', k.stated, 'createdAt', k.created_at, 'expiresAt', k.expires_at,
               'personName', l.person_name, 'personRelation', l.person_relation,
               'confirmed', EXISTS (SELECT 1 FROM public.memory_typed_confirmations c WHERE c.memory_id = k.id AND c.user_id = p_user_id),
               'mates', coalesce((SELECT pg_catalog.to_jsonb(pg_catalog.array_remove(s.ids, k.id)) FROM slots s WHERE k.id = ANY (s.ids)), '[]'::jsonb)) ORDER BY k.created_at, k.id), '[]'::jsonb)
        FROM known k JOIN wanted w ON w.id = k.id
        LEFT JOIN public.memory_person_labels l ON l.memory_id = k.id AND l.user_id = p_user_id));
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE INVENTORY (evaluation only: identifiers and codes, no statement)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_personal_reply_inventory_v1(p_user_id uuid, p_covered boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_usable boolean;
  v_memories uuid[] := '{}';
  v_readings uuid[] := '{}';
BEGIN
  IF p_user_id IS NULL OR p_covered IS NULL THEN RAISE EXCEPTION 'PERSONAL_REPLY_INVENTORY_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  v_usable := cognition_private.knowledge_usable_for_v1(p_user_id);
  IF v_usable THEN
    v_memories := cognition_private.reply_memory_ids_v1(p_user_id, p_covered);
    IF p_covered THEN v_readings := ARRAY(SELECT cognition_private.reply_reading_ids_v1(p_user_id, ARRAY(SELECT h.id FROM public.hypotheses h WHERE h.user_id = p_user_id))); END IF;
  END IF;
  RETURN pg_catalog.jsonb_build_object(
    'memories', pg_catalog.to_jsonb(v_memories), 'readings', pg_catalog.to_jsonb(v_readings),
    'withheld', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('kind', x.kind, 'id', x.id, 'reason', x.reason) ORDER BY x.kind, x.id), '[]'::jsonb) FROM (
        SELECT 'MEMORY' AS kind, m.id, CASE WHEN NOT v_usable THEN 'CONSENT' WHEN m.expires_at IS NOT NULL AND m.expires_at <= CURRENT_TIMESTAMP THEN 'EXPIRED'
                 WHEN m.id IN (SELECT cognition_private.memories_pending_review_v1(p_user_id)) THEN 'UNDER_REVIEW'
                 WHEN m.id IN (SELECT cognition_private.servable_memory_ids_v1(p_user_id, ARRAY[m.id])) THEN 'NOT_COVERED' ELSE 'FENCE' END AS reason
          FROM public.memories m WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT') AND NOT m.id = ANY (v_memories)
        UNION ALL
        SELECT 'READING', h.id, CASE WHEN NOT v_usable THEN 'CONSENT' WHEN NOT p_covered THEN 'NOT_COVERED' ELSE 'FENCE' END
          FROM public.hypotheses h WHERE h.user_id = p_user_id AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED') AND NOT h.id = ANY (v_readings)) x));
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. PRIVILEGES AND DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.reply_memory_ids_v1(uuid,boolean)', 'cognition_private.reply_reading_ids_v1(uuid,uuid[])',
      'cognition_private.judged_importance_v1(double precision)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_catalog.pg_proc p WHERE p.pronamespace = 'public'::regnamespace
              AND p.proname IN ('server_personal_reply_knowledge_v1', 'server_personal_reply_inventory_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  END LOOP;
  IF (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.provolatile = 's' AND p.prosecdef
        AND p.proname IN ('server_personal_reply_knowledge_v1', 'server_personal_reply_inventory_v1')) <> 2 THEN
    RAISE EXCEPTION 'ISR01_0292_GUARD the reply''s reads must be STABLE definers';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated') AND p.pronamespace = 'public'::regnamespace
               AND p.proname IN ('server_personal_reply_knowledge_v1', 'server_personal_reply_inventory_v1') AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0292_GUARD a client role executes the reply''s knowledge read';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
               AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0292_GUARD an application role executes a cognition_private internal';
  END IF;
END$$;
