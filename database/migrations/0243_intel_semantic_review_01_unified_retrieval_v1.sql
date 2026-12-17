-- =====================================================================================================================
-- 0243 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1, WP1.7: UNIFIED RETRIEVAL - first, INERT slice (the general knowledge
--        embedding index on real pgvector and the staged hybrid search that returns CANDIDATES ONLY).
--
-- Authority: the ISR-01 Phase C implementation contract v1 - PO-2 (extended embeddings: topic names and evolving gists,
-- Memory items, episode digests, Readings; "Minimum text sent; no duplicates; consent, deletion and privacy respected.
-- Embeddings find candidates; they never create or merge a topic by similarity alone"), CA-02 ("embeddings find candidates;
-- they never establish, bind, merge or split"), §6 WP1.7 ("One service: words, meaning, structure, time; staged;
-- relevance-cut; consumer-sized; explained; shared within a turn ... deletion by item"; "0214-pattern tables"), §4.6 step 5
-- ("the embedding table gains deletion by item, not only by account"), §4.9 (what leaves the server: "Only knowledge items
-- and queries; no raw transcripts indexed; re-embedding only on change; deleted items' vectors deleted"), §9.2 ("Reading
-- embeddings: Unchanged; the index gains topics, Memory, digests"), §9.3 (activation modes); the approval annex v1 §4
-- (the read fence and the write fence); the Product Owner's directive of 2026-12-15 §3 B (unified hybrid retrieval is
-- accepted only on REAL pgvector with real embeddings).
--
-- INERT. Every person is LEGACY: under LEGACY (and HELD) the writer records nothing and the search answers nothing. No
-- present reader or writer is changed: the Reading index of 0214/0216 (public.reading_embeddings), its work reader, the
-- reply's get_my_reading_context_v5, the Memory retriever and every prompt, provider, queue order, permit and latency rule
-- are untouched. Nothing in the present architecture calls the functions below.
--
-- 1. THE INDEX - cognition_private.knowledge_embeddings, the 0214/0216 pattern generalised to the PO-2 kinds:
--      TOPIC_NAME_GIST  a topic (conversation_threads): its name (conversation_thread_semantic_names.name_text). The
--                       evolving gist does not exist before ARC 1 stage 2 (WP2.x); text format 1 is the name alone.
--      MEMORY_ITEM      an ACTIVE Memory: its statement (memories.content).
--      EPISODE_DIGEST   an episode (0240): its digest. No digest exists before WP2.2 - the kind is admitted by the schema,
--                       but the item source yields nothing, so nothing of it can be recorded yet.
--      READING          a current Reading: 0214's embedding text (statement + retrieval keys, reading_embedding_text_v1).
--    One CURRENT vector per (person, kind, item, configuration). THE ONE CONFIGURATION is 0216's: text-embedding-3-small at
--    768 dimensions (the Product Owner's decision of 2026-12-05; reading_embedding_configuration_valid_v1 is reused, so a
--    second length can never enter, and ONE query vector of a turn serves this index and the Reading index alike). The
--    vector is a REAL extensions.vector(768); three laws make another length unstorable (the typmod, the configuration
--    CHECK, vector_dims = dimensions) and a zero vector is refused.
-- 2. EMBED ONCE PER CONTENT DIGEST (the efficiency directive; §4.9 "re-embedding only on change"). The digest is the sha256
--    of the item's CURRENT embedding text, recomputed by the database at every write and at every read (a vector can only
--    ever describe the text it was made of). A request whose digest equals the stored one is a no-op (DUPLICATE); a vector
--    of this person and configuration already made of the same digest (another item with the same text) is REUSED by the
--    database without a provider call (NEEDS_VECTOR tells the caller none exists); a changed text REPLACES the item's
--    vector (the old one is deleted in the same statement: nothing stale is ever searched); a stale digest is refused.
-- 3. THE STAGED HYBRID SEARCH - public.server_unified_retrieval_v1, STABLE (it cannot write: candidates never create,
--    bind, merge or split anything). For one person, over the current, usable, unbarred items of the requested kinds:
--      WORDS      the turn's query terms (the API's one tokenizer, memoryQueryTerms) against the existing text search: the
--                 Readings' reading_retrieval_terms, the Memories' memory_retrieval_terms (0171/0214), and the topic
--                 name's own tokens; the hit count is the explanation.
--      MEANING    pgvector's REAL cosine distance (OPERATOR(extensions.<=>)) between the turn's query vector and each of
--                 the person's current vectors, EXACT (per owner; see 5); the RELEVANCE CUT is 0227's existing adaptive
--                 rule, not a new number: of the nearest 64 (the door bound every door has) a vector is offered when its
--                 margin over the person's own similarity distribution for this query reaches sqrt(2 ln n), else the
--                 nearest alone. No fixed k, no absolute similarity floor (retired by 0218 / 0227).
--      STRUCTURE  the consumer's anchor: the anchor topic itself and the Readings currently bound to it
--                 (thread_reading_bindings, unbound_sp IS NULL); the anchor conversation's Readings (scope) and episodes.
--      TIME       the item's own instant at or after the consumer's p_since.
--    A candidate passes the relevance cut when WORDS, MEANING (offered) or STRUCTURE matched; TIME alone never makes one.
--    Order: the number of those three that matched, then similarity, word hits, time, recency, id. CONSUMER-SIZED: the
--    caller states its limit (1..32; no default). EXPLAINED: every hit carries the stages that matched and their evidence
--    (word hits, similarity, meaning rank, margin, bar, structure, time). Ids and numbers only: no content is returned.
-- 4. THE FENCES (annex §4). WRITE: the writer fences inline under the person's lock SHARED and the head FOR SHARE (0236's
--    evidence_fence_v1: analysis permitted now, no barred subject) and compares the consent EPOCH its work began with
--    (server_cognition_begin_v1) - otherwise it records nothing and answers DISCARDED_*; and 0236's
--    knowledge_write_fence_v1 is installed on the table as a BEFORE INSERT trigger (subjects READING / MEMORY / THREAD /
--    SESSION), so no other path can record a vector of a barred item or under a consent that bars analysis. READ: at read
--    time nothing while the person's knowledge is not usable (withdrawn; a pause stops new analysis only), and never a
--    barred item (a Reading by its own mark or its conversation's, a Memory, a topic, an episode by its conversation).
-- 5. REAL PGVECTOR, NO SILENT APPROXIMATION. An HNSW index (vector_cosine_ops) is built on the vectors, as WP1.7 asks; the
--    search itself scores the owner's vectors EXACTLY through the owner index (0216 §7: an approximate index is global
--    across people and may return results that differ from exact - using it for the search is a later, measured, stated
--    decision). The HNSW index is valid, real and ready for that measurement; the operator is pgvector's own.
-- 6. DELETION BY ITEM (§4.6 step 5) AND ACCOUNT ERASURE. Every vector cascades from its item (Reading, Memory, topic,
--    episode) and from the account (registered ACCOUNT_CASCADE). With 0237 (section 8: two declared, counted edits of the
--    live erasure_step_v1 / erasure_remaining_v1, as 0238 / 0239 / 0240 / 0242 made theirs; their files are not touched): an
--    erasure run deletes, in its step 0, the vectors of every item of its closure (Readings, topics, Memories, the deleted
--    conversation's episodes) - and, for the 30-day CONSENT erasure (OD-1), every knowledge vector of the person (an index
--    built for cognitive analysis; re-derivable on renewal) - and its residue check counts one still standing.
-- 7. ACTIVATION MODES (§9.3). The caller names the responsibility it works for (the consumer's); the writer, the work
--    reader and the search act only when that responsibility is SHADOW or ACTIVE. LEGACY (the default) and HELD: nothing.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE INDEX
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.knowledge_embeddings (
    user_id uuid NOT NULL,
    item_kind text NOT NULL,
    item_id uuid NOT NULL,
    hypothesis_id uuid,
    memory_id uuid,
    thread_id uuid,
    episode_id uuid,
    session_id uuid,
    embedding_model text NOT NULL,
    dimensions integer NOT NULL,
    text_format smallint NOT NULL,
    content_sha256 text NOT NULL,
    embedding extensions.vector(768) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_knowledge_embeddings_pk PRIMARY KEY (user_id, item_kind, item_id, embedding_model, dimensions, text_format),
    CONSTRAINT cognition_knowledge_embeddings_digest_key UNIQUE (user_id, item_kind, item_id, content_sha256, embedding_model),
    CONSTRAINT cognition_knowledge_embeddings_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_knowledge_embeddings_reading_fk FOREIGN KEY (hypothesis_id, user_id)
        REFERENCES public.hypotheses (id, user_id) ON DELETE CASCADE,
    CONSTRAINT cognition_knowledge_embeddings_memory_fk FOREIGN KEY (memory_id, user_id)
        REFERENCES public.memories (id, user_id) ON DELETE CASCADE,
    CONSTRAINT cognition_knowledge_embeddings_thread_fk FOREIGN KEY (thread_id) REFERENCES public.conversation_threads (id) ON DELETE CASCADE,
    CONSTRAINT cognition_knowledge_embeddings_episode_fk FOREIGN KEY (episode_id)
        REFERENCES cognition_private.conversation_episodes (id) ON DELETE CASCADE,
    CONSTRAINT cognition_knowledge_embeddings_kind_check CHECK (CASE item_kind
        WHEN 'READING' THEN hypothesis_id = item_id AND memory_id IS NULL AND thread_id IS NULL AND episode_id IS NULL AND session_id IS NULL
        WHEN 'MEMORY_ITEM' THEN memory_id = item_id AND hypothesis_id IS NULL AND thread_id IS NULL AND episode_id IS NULL AND session_id IS NULL
        WHEN 'TOPIC_NAME_GIST' THEN thread_id = item_id AND hypothesis_id IS NULL AND memory_id IS NULL AND episode_id IS NULL AND session_id IS NULL
        WHEN 'EPISODE_DIGEST' THEN episode_id = item_id AND session_id IS NOT NULL AND hypothesis_id IS NULL AND memory_id IS NULL AND thread_id IS NULL
        ELSE false END),
    CONSTRAINT cognition_knowledge_embeddings_configuration_check CHECK (public.reading_embedding_configuration_valid_v1(embedding_model, dimensions)),
    CONSTRAINT cognition_knowledge_embeddings_text_format_check CHECK (text_format = 1),
    CONSTRAINT cognition_knowledge_embeddings_sha_check CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
    CONSTRAINT cognition_knowledge_embeddings_vector_check CHECK (
        extensions.vector_dims(embedding) = dimensions AND extensions.vector_norm(embedding) > 0)
);
CREATE INDEX cognition_knowledge_embeddings_owner_idx ON cognition_private.knowledge_embeddings (user_id, embedding_model, dimensions, text_format);
CREATE INDEX cognition_knowledge_embeddings_digest_idx ON cognition_private.knowledge_embeddings (user_id, embedding_model, dimensions, content_sha256);
CREATE INDEX cognition_knowledge_embeddings_hypothesis_idx ON cognition_private.knowledge_embeddings (hypothesis_id) WHERE hypothesis_id IS NOT NULL;
CREATE INDEX cognition_knowledge_embeddings_memory_idx ON cognition_private.knowledge_embeddings (memory_id) WHERE memory_id IS NOT NULL;
CREATE INDEX cognition_knowledge_embeddings_thread_idx ON cognition_private.knowledge_embeddings (thread_id) WHERE thread_id IS NOT NULL;
CREATE INDEX cognition_knowledge_embeddings_episode_idx ON cognition_private.knowledge_embeddings (episode_id) WHERE episode_id IS NOT NULL;
-- Header 5: real, valid, not used by the exact search until a measured decision.
CREATE INDEX cognition_knowledge_embeddings_hnsw_idx ON cognition_private.knowledge_embeddings
    USING hnsw (embedding extensions.vector_cosine_ops);

-- A vector is replaced by its writer (delete + insert), never edited.
CREATE FUNCTION cognition_private.guard_knowledge_embedding_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'COGNITION_KNOWLEDGE_EMBEDDING_IS_NOT_EDITED' USING ERRCODE = '55000',
    DETAIL = 'A knowledge vector is replaced by its writer when its item''s text changes; it is never updated.';
END$$;
CREATE TRIGGER cognition_knowledge_embeddings_not_edited BEFORE UPDATE ON cognition_private.knowledge_embeddings
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_knowledge_embedding_v1();

-- The write fence of 0236 (header 4): the row's subjects decide, under the person's lock shared and the head.
CREATE TRIGGER cognition_knowledge_embeddings_cognition_fence BEFORE INSERT ON cognition_private.knowledge_embeddings
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('READING:hypothesis_id', 'MEMORY:memory_id',
      'THREAD:thread_id', 'SESSION:session_id');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE ITEMS: the person's current items and the exact text each would be embedded from (minimum text; no transcript)
-- ---------------------------------------------------------------------------------------------------------------------
-- p_kind / p_item NULL = all. Current only (a Reading of a current status, an ACTIVE Memory, a named topic); bars are the
-- caller's (the writer fences; the search filters).
CREATE FUNCTION cognition_private.knowledge_items_v1(p_user_id uuid, p_kind text, p_item_id uuid)
RETURNS TABLE (item_kind text, item_id uuid, embedding_text text, content_sha256 text, item_at timestamptz, session_id uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT x.item_kind, x.item_id, x.embedding_text, public.reading_embedding_sha256_v1(x.embedding_text), x.item_at, x.session_id
    FROM (
      SELECT 'READING'::text AS item_kind, h.id AS item_id, public.reading_embedding_text_v1(h.statement, k.retrieval_keys) AS embedding_text,
             h.created_at AS item_at, NULL::uuid AS session_id
        FROM public.hypotheses h
        LEFT JOIN public.reading_retrieval_keys k ON k.hypothesis_id = h.id AND k.user_id = h.user_id
       WHERE h.user_id = p_user_id AND (p_kind IS NULL OR p_kind = 'READING') AND (p_item_id IS NULL OR h.id = p_item_id)
         AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
      UNION ALL
      SELECT 'MEMORY_ITEM', m.id, m.content, m.created_at, NULL::uuid
        FROM public.memories m
       WHERE m.user_id = p_user_id AND (p_kind IS NULL OR p_kind = 'MEMORY_ITEM') AND (p_item_id IS NULL OR m.id = p_item_id)
         AND m.status = 'ACTIVE' AND m.content IS NOT NULL AND btrim(m.content) <> ''
      UNION ALL
      -- TOPIC_NAME_GIST, text format 1: the name (the gist joins it in ARC 1 stage 2 under another text format).
      SELECT 'TOPIC_NAME_GIST', t.id, n.name_text, t.created_at, NULL::uuid
        FROM public.conversation_threads t JOIN public.conversation_thread_semantic_names n ON n.thread_id = t.id
       WHERE t.user_id = p_user_id AND (p_kind IS NULL OR p_kind = 'TOPIC_NAME_GIST') AND (p_item_id IS NULL OR t.id = p_item_id)
      -- EPISODE_DIGEST: no digest exists before WP2.2; nothing is yielded (header 1).
    ) x
$$;

-- The read bar of one item (header 4).
CREATE FUNCTION cognition_private.knowledge_item_barred_v1(p_user_id uuid, p_kind text, p_item_id uuid, p_session_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE p_kind
    WHEN 'READING' THEN cognition_private.reading_barred_v1(p_user_id, p_item_id)
    WHEN 'MEMORY_ITEM' THEN cognition_private.subject_barred_v1(p_user_id, 'MEMORY', p_item_id)
    WHEN 'TOPIC_NAME_GIST' THEN cognition_private.subject_barred_v1(p_user_id, 'THREAD', p_item_id)
    WHEN 'EPISODE_DIGEST' THEN p_session_id IS NULL OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', p_session_id)
    ELSE true END
$$;

CREATE FUNCTION cognition_private.knowledge_mode_active_v1(p_user_id uuid, p_responsibility text) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, p_responsibility) m
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE WORK READER (service_role): the person's items with no vector of their current digest, and whether a vector of
--    that digest already exists (then no provider call is needed: header 2)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_read_knowledge_embedding_work_v1(p_user_id uuid, p_responsibility text, p_embedding_model text,
                                                               p_dimensions integer, p_limit integer)
RETURNS TABLE (item_kind text, item_id uuid, embedding_text text, content_sha256 text, vector_known boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  IF p_user_id IS NULL OR p_responsibility IS NULL OR NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_dimensions)
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION 'KNOWLEDGE_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF coalesce(cognition_private.knowledge_mode_active_v1(p_user_id, p_responsibility), 'LEGACY') NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  -- Embedding is analysis: nothing is offered for embedding unless analysis is permitted now (the commit re-checks).
  IF cognition_private.evidence_fence_v1(p_user_id, '{}'::uuid[], '{}'::uuid[], '[]'::jsonb, false) <> 'PROCEED' THEN RETURN; END IF;
  RETURN QUERY
  SELECT i.item_kind, i.item_id, i.embedding_text, i.content_sha256,
         EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings k
                  WHERE k.user_id = p_user_id AND k.embedding_model = p_embedding_model AND k.dimensions = p_dimensions
                    AND k.text_format = 1 AND k.content_sha256 = i.content_sha256)
    FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i
   WHERE NOT cognition_private.knowledge_item_barred_v1(p_user_id, i.item_kind, i.item_id, i.session_id)
     AND NOT EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings e
                      WHERE e.user_id = p_user_id AND e.item_kind = i.item_kind AND e.item_id = i.item_id
                        AND e.embedding_model = p_embedding_model AND e.dimensions = p_dimensions AND e.text_format = 1
                        AND e.content_sha256 = i.content_sha256)
   ORDER BY i.item_at DESC, i.item_kind, i.item_id
   LIMIT p_limit;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE WRITER (service_role): one item's vector; once per digest; fenced (header 2, 4)
-- ---------------------------------------------------------------------------------------------------------------------
-- RECORDED | REPLACED | DUPLICATE | REUSED | NEEDS_VECTOR | NOT_ACTIVE | NOT_FOUND | STALE
-- | DISCARDED_CONSENT_CHANGED | DISCARDED_NOT_PERMITTED | DISCARDED_SUPPRESSED.  p_embedding NULL: reuse a stored vector of
-- the same digest (no provider call) or answer NEEDS_VECTOR.
CREATE FUNCTION public.server_record_knowledge_embedding_v1(p_user_id uuid, p_responsibility text, p_epoch bigint, p_item_kind text,
                                                            p_item_id uuid, p_embedding_model text, p_dimensions integer,
                                                            p_content_sha256 text, p_embedding real[])
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item record;
  v_fence text;
  v_epoch bigint;
  v_vector extensions.vector;
  v_replaced integer;
BEGIN
  IF p_user_id IS NULL OR p_responsibility IS NULL OR p_epoch IS NULL OR p_item_id IS NULL
     OR p_item_kind IS NULL OR p_item_kind NOT IN ('TOPIC_NAME_GIST', 'MEMORY_ITEM', 'EPISODE_DIGEST', 'READING')
     OR NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_dimensions)
     OR p_content_sha256 IS NULL OR p_content_sha256 !~ '^[0-9a-f]{64}$'
     OR (p_embedding IS NOT NULL AND NOT public.reading_embedding_vector_valid_v1(p_embedding, p_dimensions)) THEN
    RAISE EXCEPTION 'KNOWLEDGE_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF coalesce(cognition_private.knowledge_mode_active_v1(p_user_id, p_responsibility), 'LEGACY') NOT IN ('SHADOW', 'ACTIVE') THEN
    RETURN QUERY SELECT 'NOT_ACTIVE'::text; RETURN;
  END IF;
  SELECT * INTO v_item FROM cognition_private.knowledge_items_v1(p_user_id, p_item_kind, p_item_id) LIMIT 1;
  -- THE FENCE (the person's lock SHARED, then the head FOR SHARE): analysis permitted now and the item not barred...
  v_fence := cognition_private.evidence_fence_v1(p_user_id, '{}'::uuid[], '{}'::uuid[],
    jsonb_build_array(jsonb_build_object('kind', CASE p_item_kind WHEN 'READING' THEN 'READING' WHEN 'MEMORY_ITEM' THEN 'MEMORY'
                                                    WHEN 'TOPIC_NAME_GIST' THEN 'THREAD' ELSE 'SESSION' END,
                                         'id', CASE WHEN p_item_kind = 'EPISODE_DIGEST' THEN coalesce(v_item.session_id, p_item_id) ELSE p_item_id END)),
    true);
  -- ... and the consent epoch the work began with is still the person's (annex §4).
  SELECT h.epoch INTO v_epoch FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  IF v_fence = 'PROCEED' AND coalesce(v_epoch, 1) <> p_epoch THEN v_fence := 'DISCARD_CONSENT_CHANGED'; END IF;
  IF v_fence <> 'PROCEED' THEN
    RETURN QUERY SELECT ('DISCARDED_' || substr(v_fence, length('DISCARD_') + 1))::text; RETURN;
  END IF;
  IF v_item.item_id IS NULL THEN RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN; END IF;
  IF v_item.content_sha256 <> p_content_sha256 THEN RETURN QUERY SELECT 'STALE'::text; RETURN; END IF;
  -- Serialise the writers of one item (a concurrent duplicate becomes DUPLICATE, never a second vector).
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('knowledge-embedding:' || p_item_kind || ':' || p_item_id::text, 0));
  IF EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings e
              WHERE e.user_id = p_user_id AND e.item_kind = p_item_kind AND e.item_id = p_item_id AND e.embedding_model = p_embedding_model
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
   WHERE e.user_id = p_user_id AND e.item_kind = p_item_kind AND e.item_id = p_item_id AND e.embedding_model = p_embedding_model
     AND e.dimensions = p_dimensions AND e.text_format = 1;
  GET DIAGNOSTICS v_replaced = ROW_COUNT;
  INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, hypothesis_id, memory_id, thread_id, episode_id, session_id,
                                                     embedding_model, dimensions, text_format, content_sha256, embedding)
  VALUES (p_user_id, p_item_kind, p_item_id,
          CASE WHEN p_item_kind = 'READING' THEN p_item_id END, CASE WHEN p_item_kind = 'MEMORY_ITEM' THEN p_item_id END,
          CASE WHEN p_item_kind = 'TOPIC_NAME_GIST' THEN p_item_id END, CASE WHEN p_item_kind = 'EPISODE_DIGEST' THEN p_item_id END,
          CASE WHEN p_item_kind = 'EPISODE_DIGEST' THEN v_item.session_id END,
          p_embedding_model, p_dimensions, 1, p_content_sha256, v_vector);
  RETURN QUERY SELECT (CASE WHEN v_replaced > 0 THEN 'REPLACED' WHEN p_embedding IS NULL THEN 'REUSED' ELSE 'RECORDED' END)::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE STAGED HYBRID SEARCH (service_role): candidates only, explained, consumer-sized (header 3)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_unified_retrieval_v1(p_user_id uuid, p_responsibility text, p_terms text[], p_query_embedding real[],
                                                   p_embedding_model text, p_dimensions integer, p_kinds text[],
                                                   p_anchor_thread_id uuid, p_anchor_session_id uuid, p_since timestamptz, p_limit integer)
RETURNS TABLE (item_kind text, item_id uuid, rank integer, stages text[], word_hits integer, similarity double precision,
               meaning_rank integer, meaning_margin double precision, meaning_bar double precision, meaning_offered boolean,
               structure_match boolean, time_match boolean, item_at timestamptz, mode text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_mode text;
  v_query extensions.vector;
  v_kinds text[] := coalesce(p_kinds, ARRAY['TOPIC_NAME_GIST', 'MEMORY_ITEM', 'EPISODE_DIGEST', 'READING']);
BEGIN
  IF p_user_id IS NULL OR p_responsibility IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 32
     OR cardinality(v_kinds) = 0 OR NOT v_kinds <@ ARRAY['TOPIC_NAME_GIST', 'MEMORY_ITEM', 'EPISODE_DIGEST', 'READING']
     OR coalesce(cardinality(p_terms), 0) > 32
     OR (p_query_embedding IS NOT NULL AND (NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_dimensions)
                                            OR NOT public.reading_embedding_vector_valid_v1(p_query_embedding, p_dimensions))) THEN
    RAISE EXCEPTION 'UNIFIED_RETRIEVAL_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_mode := coalesce(cognition_private.knowledge_mode_active_v1(p_user_id, p_responsibility), 'LEGACY');
  -- LEGACY (the default) and HELD: the present retrieval is unchanged and this one answers nothing.
  IF v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  -- THE READ FENCE: nothing while the person's knowledge is not usable.
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  v_query := p_query_embedding::extensions.vector;
  RETURN QUERY
  WITH items AS MATERIALIZED (
    SELECT i.item_kind, i.item_id, i.content_sha256, i.item_at, i.session_id, i.embedding_text
      FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i
     WHERE i.item_kind = ANY (v_kinds)
       AND NOT cognition_private.knowledge_item_barred_v1(p_user_id, i.item_kind, i.item_id, i.session_id)
  ), words AS MATERIALIZED (
    -- WORDS: the existing text search (0171 / 0214 term tables); the topic name's own tokens.
    SELECT t.hypothesis_id AS id, 'READING'::text AS kind, count(*)::integer AS hits FROM public.reading_retrieval_terms t
     WHERE t.user_id = p_user_id AND t.term = ANY (coalesce(p_terms, '{}'::text[])) GROUP BY t.hypothesis_id
    UNION ALL
    SELECT t.memory_id, 'MEMORY_ITEM', count(*)::integer FROM public.memory_retrieval_terms t
     WHERE t.user_id = p_user_id AND t.term = ANY (coalesce(p_terms, '{}'::text[])) GROUP BY t.memory_id
    UNION ALL
    SELECT i.item_id, 'TOPIC_NAME_GIST',
           (SELECT count(DISTINCT w)::integer FROM unnest(regexp_split_to_array(lower(i.embedding_text), '[[:space:][:punct:]]+')) w
             WHERE w = ANY (coalesce(p_terms, '{}'::text[])))
      FROM items i WHERE i.item_kind = 'TOPIC_NAME_GIST'
  ), scored AS MATERIALIZED (
    -- MEANING: pgvector's own cosine distance, exact, over the person's CURRENT vectors (digest = the item's current text).
    SELECT i.item_kind AS kind, i.item_id AS id, 1 - (e.embedding OPERATOR(extensions.<=>) v_query) AS sim
      FROM items i JOIN cognition_private.knowledge_embeddings e
        ON e.user_id = p_user_id AND e.item_kind = i.item_kind AND e.item_id = i.item_id AND e.embedding_model = p_embedding_model
       AND e.dimensions = p_dimensions AND e.text_format = 1 AND e.content_sha256 = i.content_sha256
     WHERE v_query IS NOT NULL
  ), background AS MATERIALIZED (
    -- 0227's evidence bar over the person's own distribution for this query (no k, no floor).
    SELECT count(*)::integer AS n, avg(s.sim) AS centre,
           CASE WHEN max(s.sim) > min(s.sim) THEN stddev_pop(s.sim) END AS spread,
           CASE WHEN count(*) >= 2 THEN sqrt(2 * ln(count(*)::double precision)) END AS bar
      FROM scored s
  ), considered AS MATERIALIZED (
    SELECT d.kind, d.id, d.sim, (row_number() OVER (ORDER BY d.sim DESC, d.kind, d.id))::integer AS rnk,
           CASE WHEN b.spread > 0 THEN (d.sim - b.centre) / b.spread END AS margin, b.bar
      FROM (SELECT s.kind, s.id, s.sim FROM scored s ORDER BY s.sim DESC, s.kind, s.id LIMIT 64) d CROSS JOIN background b
  ), meaning AS MATERIALIZED (
    SELECT c.kind, c.id, c.sim, c.rnk, c.margin, c.bar,
           (coalesce(c.margin >= c.bar, false)
            OR (c.rnk = 1 AND NOT EXISTS (SELECT 1 FROM considered x WHERE coalesce(x.margin >= x.bar, false)))) AS offered
      FROM considered c
  ), staged AS (
    SELECT i.item_kind, i.item_id, i.item_at,
           coalesce(w.hits, 0) AS hits, m.sim, m.rnk, m.margin, m.bar, coalesce(m.offered, false) AS offered,
           -- STRUCTURE: the anchor topic itself, the Readings currently bound to it, the anchor conversation's Readings and episodes.
           ((p_anchor_thread_id IS NOT NULL AND i.item_kind = 'TOPIC_NAME_GIST' AND i.item_id = p_anchor_thread_id)
            OR (p_anchor_thread_id IS NOT NULL AND i.item_kind = 'READING' AND EXISTS (
                  SELECT 1 FROM public.thread_reading_bindings b WHERE b.user_id = p_user_id AND b.thread_id = p_anchor_thread_id
                     AND b.hypothesis_id = i.item_id AND b.unbound_sp IS NULL))
            OR (p_anchor_session_id IS NOT NULL AND i.item_kind = 'READING' AND EXISTS (
                  SELECT 1 FROM public.hypotheses h WHERE h.id = i.item_id AND h.scope = 'CONVERSATION_SESSION:' || p_anchor_session_id::text))
            OR (p_anchor_session_id IS NOT NULL AND i.item_kind = 'EPISODE_DIGEST' AND i.session_id = p_anchor_session_id)) AS structural,
           -- TIME: the item's own instant within the consumer's window.
           (p_since IS NOT NULL AND i.item_at >= p_since) AS timely
      FROM items i
      LEFT JOIN words w ON w.kind = i.item_kind AND w.id = i.item_id
      LEFT JOIN meaning m ON m.kind = i.item_kind AND m.id = i.item_id
  ), cut AS (
    -- THE RELEVANCE CUT: words, offered meaning or structure; time alone never makes a candidate.
    SELECT s.*, ((s.hits > 0)::integer + s.offered::integer + s.structural::integer) AS strength FROM staged s
     WHERE s.hits > 0 OR s.offered OR s.structural
  )
  SELECT c.item_kind, c.item_id,
         (row_number() OVER (ORDER BY c.strength DESC, c.sim DESC NULLS LAST, c.hits DESC, c.timely DESC, c.item_at DESC, c.item_kind, c.item_id))::integer,
         array_remove(ARRAY[CASE WHEN c.hits > 0 THEN 'WORDS' END, CASE WHEN c.offered THEN 'MEANING' END,
                            CASE WHEN c.structural THEN 'STRUCTURE' END, CASE WHEN c.timely THEN 'TIME' END], NULL),
         c.hits, c.sim, c.rnk, c.margin, c.bar, c.offered, c.structural, c.timely, c.item_at, v_mode
    FROM cut c
   ORDER BY c.strength DESC, c.sim DESC NULLS LAST, c.hits DESC, c.timely DESC, c.item_at DESC, c.item_kind, c.item_id
   LIMIT p_limit;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. (reserved: the per-turn sharing of the query vector is the API's, apps/api/src/hypothesis/unified-retrieval.service.ts)
-- ---------------------------------------------------------------------------------------------------------------------

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. COEXISTENCE WITH 0237: an erasure run deletes the vectors of its closure (deletion by item; §4.6 step 5)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.erasure_embedding_targeted_v1(p_run cognition_private.erasure_runs, p_kind text, p_item_id uuid, p_session_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_run.origin = 'CONSENT_ERASURE'
      OR EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
                  WHERE s.run_id = p_run.id AND s.id = p_item_id
                    AND s.kind = CASE p_kind WHEN 'READING' THEN 'READING' WHEN 'MEMORY_ITEM' THEN 'MEMORY' WHEN 'TOPIC_NAME_GIST' THEN 'THREAD' END)
      OR (p_kind = 'EPISODE_DIGEST' AND p_session_id = ANY (cognition_private.erasure_episode_sessions_v1(p_run.id)))
$$;

CREATE FUNCTION cognition_private.erase_knowledge_embeddings_v1(p_run cognition_private.erasure_runs) RETURNS bigint
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_n bigint;
BEGIN
  DELETE FROM cognition_private.knowledge_embeddings e
   WHERE e.user_id = p_run.user_id
     AND cognition_private.erasure_embedding_targeted_v1(p_run, e.item_kind, e.item_id, e.session_id);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END$$;

CREATE FUNCTION pg_temp.isr01_0243_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0243: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 7-1. erasure_step_v1, step 0 (the first step, with the suppression of the supporting units): the closure's vectors,
--      before any item they describe. The 0238 / 0239 / 0240 edits are left byte-identical.
SELECT pg_temp.isr01_0243_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    GET DIAGNOSTICS k = ROW_COUNT; n := k;$e$,
    'to', $e$    GET DIAGNOSTICS k = ROW_COUNT; n := k;
    -- ISR-01 (0243): the knowledge vectors of the closure's items (deletion by item); every one under a consent erasure.
    n := n + cognition_private.erase_knowledge_embeddings_v1(p_run);$e$)));

-- 7-2. erasure_remaining_v1: a vector of the closure still standing is residue (placed after 0242's revisions line).
SELECT pg_temp.isr01_0243_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_understanding_revisions_v1(p_run.id))$e$,
    'to', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_understanding_revisions_v1(p_run.id))
      OR EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings x WHERE x.user_id = p_run.user_id
                    AND cognition_private.erasure_embedding_targeted_v1(p_run, x.item_kind, x.item_id, x.session_id))$e$)));
DROP FUNCTION pg_temp.isr01_0243_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  ALTER TABLE cognition_private.knowledge_embeddings ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON cognition_private.knowledge_embeddings FROM PUBLIC;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)',
      'public.server_record_knowledge_embedding_v1(uuid,text,bigint,text,uuid,text,integer,text,real[])',
      'public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamptz,integer)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.knowledge_embeddings', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = 'cognition_private.knowledge_embeddings'::regclass AND a.attname = 'embedding') <> 'extensions.vector(768)' THEN
    RAISE EXCEPTION 'ISR-01 0243: the knowledge vectors are not pgvector vector(768)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_am m ON m.oid = c.relam
                  WHERE i.indrelid = 'cognition_private.knowledge_embeddings'::regclass AND m.amname = 'hnsw' AND i.indisvalid) THEN
    RAISE EXCEPTION 'ISR-01 0243: the HNSW index is missing or invalid';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0243: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0243: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0243: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass
               AND c.conrelid::regclass::text NOT IN (SELECT g.relation FROM account_erasure_private.coverage_registry g)) THEN
    RAISE EXCEPTION 'ISR-01 0243: a relation referencing the account is unregistered';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgrelid = 'cognition_private.knowledge_embeddings'::regclass
        AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure) <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0243: the write fence is not installed on the knowledge vectors';
  END IF;
  IF (SELECT p.provolatile FROM pg_proc p
       WHERE p.oid = 'public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamptz,integer)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'ISR-01 0243: the search must be STABLE (candidates only: it cannot write)';
  END IF;
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erase_knowledge_embeddings_v1(%' OR p.prosrc LIKE '%cognition_private.erasure_embedding_targeted_v1(%')
            AND bool_and(p.prosrc LIKE '%cognition_private.erasure_understanding_revisions_v1(%'
                     AND p.prosrc LIKE '%cognition_private.erasure_episode_sessions_v1(%'
                     AND p.prosrc LIKE '%cognition_private.erasure_hearing_sessions_v1(%'
                     AND p.prosrc LIKE '%cognition_private.erasure_evidence_items_v1(%') FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0243: the 0237 erasure does not cover the knowledge vectors (or lost 0238''s / 0239''s / 0240''s / 0242''s edits)';
  END IF;
END$$;
