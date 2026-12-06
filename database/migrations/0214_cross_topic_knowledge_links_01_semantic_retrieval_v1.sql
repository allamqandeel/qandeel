-- =====================================================================================================================
-- 0214 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6): HYBRID READING RETRIEVAL - Reading Retrieval Keys and the
-- lifecycle-aware Reading embedding index (the Product Owner's "OpenAI Intelligence Adoption, Hybrid Retrieval, Adaptive
-- Knowledge Context & CP-2 Completion" directive, 2026-12-04).
--
-- The demonstrated limitation (SEMANTIC_RETRIEVAL_RECOMMENDATION_v1 §1): QANDEEL found an earlier Reading for the reply
-- by three doors only - the most recently revised, topic continuity, and EQUALITY of a word of the message with a word
-- its evidence Memory was indexed under. Readings themselves were indexed nowhere and no door opened on meaning. The
-- directive decides the extension: Reading Retrieval Keys written inside the EXISTING generation call, and OpenAI
-- text-embedding-3-small embeddings in PostgreSQL that RETRIEVE CANDIDATES ONLY (the model still decides relevance),
-- lifecycle-aware, versioned, user-isolated, erased with the account, degrading to the lexical doors on any failure.
--
--   1. THE COST LEDGER. The operation ('OPENAI', 'OPENAI_EMBEDDINGS_CREATE') is known; its COMPLETE usage is exactly
--      [INPUT_TOKEN] (an embedding has no output and no prompt cache); the family READING_RETRIEVAL_EMBEDDING is admitted.
--      Every existing (provider, operation) pair keeps its partition (the deploy guard proves it). No Price Card is
--      written here: a card is registered by the database owner (register_ai_price_card_v1), never by a migration.
--   2. READING RETRIEVAL KEYS (the recommendation's §3, now the directive's). When the generation proposes a Reading it
--      also writes up to 16 short keys for the situations the understanding may bear on (Egyptian Arabic, MSA, English).
--      The server records them while the candidate claim is open, with the Reading's index terms (its own words and its
--      keys through the ONE tokenizer of 0171), and the database persists them in the SAME transaction as the Reading -
--      the Option R pattern of 0213 §7d. Keys are model text: never knowledge, never shown, never a fact.
--   3. THE READING EMBEDDING INDEX. One vector per (Reading, model, dimensions, text format), of the Reading's exact
--      embedding text (its statement, then its keys). A Reading's statement is immutable after INSERT (0130) and its keys
--      are written once with it, so the text - and its sha256 - never changes: an unchanged Reading is never re-embedded,
--      a vector can never describe a different text (the writer recomputes the hash and refuses a mismatch), and a change
--      of model, dimensions or text format is a NEW configuration whose rows the reads never mix with another's. The
--      vector belongs to its Reading (composite FK, ON DELETE CASCADE): erasure removes it; a status change does not (a
--      REOPENED Reading needs no re-embedding), and every read filters on the Reading's present status.
--   4. THE HYBRID READ. get_my_reading_context_v2 = v1's rows and columns, plus two doors and one rank per door:
--      READING TERMS (the Reading's own index terms equal a term of the message; ranked by the number of matches) and
--      MEANING (the nearest Readings to the turn's embedding by cosine similarity, under the same bound; the similarity is
--      never returned). With no query embedding and no Reading terms its rows, columns and order are exactly v1's. v1 is
--      retired from every client role (one read path).
--   5. THE DISTANCE. reading_embedding_similarity_v1 is exact cosine similarity in plain SQL, so the lifecycle, the
--      isolation and the ranking are proven on every PostgreSQL this repository runs; 0215 replaces its body with
--      pgvector's distance operator (the Foundation's MemoryVectorIndex), the signature and the semantics unchanged.
--
-- Forward-only. Migrations 0001-0213 are byte-unchanged.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE COST LEDGER: the embedding operation, its partition and its family.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ai_provider_operation_is_known_v1(p_provider text, p_operation text) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT (p_provider, p_operation) IN (('OPENAI', 'OPENAI_RESPONSES_CREATE'),
                                       ('ANTHROPIC', 'ANTHROPIC_MESSAGES_CREATE'),
                                       ('GEMINI', 'GEMINI_GENERATE_CONTENT'),
                                       ('DEEPSEEK', 'DEEPSEEK_CHAT_COMPLETIONS_CREATE'),
                                       ('TEST_PROVIDER', 'TEST_OPERATION'),
                                       -- S8B-02 (0184): the voice operations.
                                       ('GEMINI', 'GEMINI_SPEECH_GENERATION'),
                                       ('SPEECHMATICS', 'SPEECHMATICS_REALTIME_TRANSCRIPTION'),
                                       ('SPEECHMATICS', 'SPEECHMATICS_BATCH_TRANSCRIPTION'),
                                       -- CTKL-01 (0214): the Reading embedding operation.
                                       ('OPENAI', 'OPENAI_EMBEDDINGS_CREATE'))
$$;

CREATE OR REPLACE FUNCTION public.ai_complete_usage_kinds_v2(p_provider text, p_operation text) RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT CASE
    WHEN p_provider = 'SPEECHMATICS'
         AND p_operation IN ('SPEECHMATICS_REALTIME_TRANSCRIPTION', 'SPEECHMATICS_BATCH_TRANSCRIPTION')
      THEN ARRAY['AUDIO_INPUT_MS']
    WHEN p_provider = 'GEMINI' AND p_operation = 'GEMINI_SPEECH_GENERATION'
      THEN ARRAY['AUDIO_OUTPUT_TOKEN', 'INPUT_TOKEN']
    -- CTKL-01 (0214): an embedding bills its input tokens only.
    WHEN p_provider = 'OPENAI' AND p_operation = 'OPENAI_EMBEDDINGS_CREATE'
      THEN ARRAY['INPUT_TOKEN']
    WHEN public.ai_provider_operation_is_known_v1(p_provider, p_operation)
      THEN public.ai_complete_usage_kinds_v1(p_provider)
    ELSE ARRAY[]::text[]
  END
$$;

ALTER TABLE public.ai_provider_calls DROP CONSTRAINT ai_provider_calls_feature_family_check;
ALTER TABLE public.ai_provider_calls ADD CONSTRAINT ai_provider_calls_feature_family_check CHECK (feature_family IN (
  'CONVERSATION_REPLY', 'CU_SEGMENTATION', 'FOCUS_RESOLUTION', 'THREAD_FORMATION', 'THREAD_CONTINUITY',
  'HYPOTHESIS_INTENT_EXTRACTION', 'HYPOTHESIS_EVIDENCE_ASSOCIATION', 'HYPOTHESIS_CANDIDATE_GENERATION',
  'PERSONAL_UNDERSTANDING_CAPTURE', 'SHARED_SEMANTIC_READING', 'SHARED_KNOWLEDGE_RECALL', 'SHARED_SPATIAL_PLACEMENT',
  'SHARED_DISCLOSURE_JUDGE', 'PUBLIC_SEMANTIC_INTERPRETATION', 'PUBLIC_QANDEEL_REPLY', 'LIVE_ATTENTION_EVALUATION',
  'VOICE_NOTE_TRANSCRIPTION', 'LIVE_CALL_TRANSCRIPTION', 'SPEECH_SYNTHESIS', 'SPEECH_RENDERING',
  'READING_RETRIEVAL_EMBEDDING'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. READING RETRIEVAL KEYS: the records, the proposal and its persistence with the Reading.
-- ---------------------------------------------------------------------------------------------------------------------
-- A Reading's keys: at most sixteen, each a trimmed single line of 1-48 characters, distinct (the 0171 Memory key law).
CREATE FUNCTION public.reading_retrieval_keys_valid_v1(p_keys text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_keys IS NOT NULL AND array_ndims(p_keys) = 1 AND cardinality(p_keys) BETWEEN 1 AND 16
     AND NOT EXISTS (SELECT 1 FROM unnest(p_keys) AS k(v)
                      WHERE k.v IS NULL OR k.v <> btrim(k.v) OR char_length(k.v) NOT BETWEEN 1 AND 48 OR k.v ~ '[[:cntrl:]]')
     AND (SELECT count(DISTINCT k.v) FROM unnest(p_keys) AS k(v)) = cardinality(p_keys)
$$;

-- An index term: the 0171 term law (the ONE tokenizer's output: no whitespace, 2-48 characters).
CREATE FUNCTION public.reading_retrieval_term_valid_v1(p_term text) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_term IS NOT NULL AND char_length(p_term) BETWEEN 2 AND 48 AND p_term ~ '^[^[:space:]]+$'
$$;

CREATE TABLE public.reading_retrieval_keys (
  hypothesis_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  retrieval_keys text[] NOT NULL,
  execution_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT reading_retrieval_keys_reading_fk FOREIGN KEY (hypothesis_id, user_id) REFERENCES public.hypotheses (id, user_id) ON DELETE CASCADE,
  CONSTRAINT reading_retrieval_keys_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT reading_retrieval_keys_execution_fk FOREIGN KEY (execution_id) REFERENCES public.post_response_intelligence_executions (id) ON DELETE CASCADE,
  CONSTRAINT reading_retrieval_keys_shape_check CHECK (public.reading_retrieval_keys_valid_v1(retrieval_keys))
);

CREATE TABLE public.reading_retrieval_terms (
  hypothesis_id uuid NOT NULL,
  user_id uuid NOT NULL,
  term text NOT NULL,
  PRIMARY KEY (hypothesis_id, term),
  CONSTRAINT reading_retrieval_terms_reading_fk FOREIGN KEY (hypothesis_id, user_id) REFERENCES public.hypotheses (id, user_id) ON DELETE CASCADE,
  CONSTRAINT reading_retrieval_terms_term_check CHECK (public.reading_retrieval_term_valid_v1(term))
);
CREATE INDEX reading_retrieval_terms_lookup_idx ON public.reading_retrieval_terms (user_id, term);

-- The generation's proposal (one per execution): recorded while the candidate claim is open, judged at persistence.
CREATE TABLE public.reading_retrieval_key_proposals (
  execution_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  proposal jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT reading_retrieval_key_proposals_execution_fk FOREIGN KEY (execution_id) REFERENCES public.post_response_intelligence_executions (id) ON DELETE CASCADE,
  CONSTRAINT reading_retrieval_key_proposals_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT reading_retrieval_key_proposals_shape_check CHECK (jsonb_typeof(proposal) = 'array' AND jsonb_array_length(proposal) <= 5)
);

-- The proposal: one entry per accepted candidate - its Hypothesis identity, its keys (possibly none) and its index terms
-- (its own words and its keys through the one tokenizer; possibly none). Shape only; persistence judges the set.
CREATE FUNCTION public.propose_post_response_reading_retrieval_keys_v1(p_execution_id uuid, p_proposal jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  execution_row public.post_response_intelligence_executions;
  entry jsonb;
  candidate_ids text[] := '{}';
  keys text[];
  terms text[];
BEGIN
  IF p_execution_id IS NULL OR p_proposal IS NULL OR jsonb_typeof(p_proposal) <> 'array' OR jsonb_array_length(p_proposal) > 5 THEN
    RAISE EXCEPTION 'INVALID_READING_RETRIEVAL_KEY_PROPOSAL' USING ERRCODE='22023',
      DETAIL='A proposal is a list of at most five entries, one per accepted candidate.';
  END IF;
  SELECT * INTO execution_row FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id AND e.state = 'RUNNING' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.post_response_intelligence_effects f
                  WHERE f.execution_id = p_execution_id AND f.effect_key = 'CANDIDATE_PROVIDER' AND f.state = 'CLAIMED') THEN
    RAISE EXCEPTION 'READING_RETRIEVAL_KEY_PROPOSAL_NOT_OPEN' USING ERRCODE='55000',
      DETAIL='Retrieval keys are recorded while the generation''s candidate claim is open, never after its candidate set became durable.';
  END IF;
  FOR entry IN SELECT e.value FROM jsonb_array_elements(p_proposal) AS e(value) LOOP
    IF jsonb_typeof(entry) <> 'object'
       OR (SELECT array_agg(k ORDER BY k COLLATE "C") FROM jsonb_object_keys(entry) k) IS DISTINCT FROM ARRAY['hypothesisId', 'retrievalKeys', 'retrievalTerms']
       OR jsonb_typeof(entry -> 'hypothesisId') <> 'string' OR (entry ->> 'hypothesisId') !~* uuid_pattern
       OR jsonb_typeof(entry -> 'retrievalKeys') <> 'array' OR jsonb_typeof(entry -> 'retrievalTerms') <> 'array'
       OR EXISTS (SELECT 1 FROM jsonb_array_elements(entry -> 'retrievalKeys') AS k(value) WHERE jsonb_typeof(k.value) <> 'string')
       OR EXISTS (SELECT 1 FROM jsonb_array_elements(entry -> 'retrievalTerms') AS t(value) WHERE jsonb_typeof(t.value) <> 'string') THEN
      RAISE EXCEPTION 'INVALID_READING_RETRIEVAL_KEY_PROPOSAL' USING ERRCODE='22023',
        DETAIL='An entry is exactly a candidate Hypothesis identity, its retrieval keys and its index terms, each a list of strings.';
    END IF;
    IF lower(entry ->> 'hypothesisId') = ANY (candidate_ids) THEN
      RAISE EXCEPTION 'INVALID_READING_RETRIEVAL_KEY_PROPOSAL' USING ERRCODE='22023', DETAIL='A candidate is keyed at most once.';
    END IF;
    candidate_ids := array_append(candidate_ids, lower(entry ->> 'hypothesisId'));
    SELECT coalesce(array_agg(k.value ORDER BY k.ord), '{}') INTO keys FROM jsonb_array_elements_text(entry -> 'retrievalKeys') WITH ORDINALITY AS k(value, ord);
    SELECT coalesce(array_agg(t.value ORDER BY t.ord), '{}') INTO terms FROM jsonb_array_elements_text(entry -> 'retrievalTerms') WITH ORDINALITY AS t(value, ord);
    IF (cardinality(keys) > 0 AND NOT public.reading_retrieval_keys_valid_v1(keys))
       OR cardinality(terms) > 64
       OR EXISTS (SELECT 1 FROM unnest(terms) AS t(v) WHERE NOT public.reading_retrieval_term_valid_v1(t.v))
       OR (SELECT count(DISTINCT t.v) FROM unnest(terms) AS t(v)) <> cardinality(terms) THEN
      RAISE EXCEPTION 'READING_RETRIEVAL_KEYS_INVALID' USING ERRCODE='22023',
        DETAIL='Keys: at most sixteen distinct trimmed lines of 1-48 characters. Terms: at most sixty-four distinct index terms.';
    END IF;
  END LOOP;
  INSERT INTO public.reading_retrieval_key_proposals (execution_id, user_id, proposal)
  VALUES (p_execution_id, execution_row.user_id, p_proposal)
  ON CONFLICT (execution_id) DO UPDATE SET proposal = EXCLUDED.proposal, created_at = CURRENT_TIMESTAMP;
  RETURN true;
END;$$;

-- Persisting the keys and terms of a generation, called by the persist wrapper below in the SAME transaction as the frozen
-- core that created the Readings. The proposal must name exactly the durable candidate set; identity is the Reading's
-- own; an identical replay writes nothing; the same identity with a different payload fails closed.
CREATE FUNCTION public.persist_authorized_reading_retrieval_keys_v1(p_execution_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  proposal_row public.reading_retrieval_key_proposals;
  execution_row public.post_response_intelligence_executions;
  candidate_effect public.post_response_intelligence_effects;
  candidate_ids text[];
  proposed_ids text[];
  entry jsonb;
  target uuid;
  keys text[];
  terms text[];
  stored_keys text[];
  stored_terms text[];
  written integer := 0;
BEGIN
  SELECT * INTO proposal_row FROM public.reading_retrieval_key_proposals p WHERE p.execution_id = p_execution_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;
  SELECT * INTO execution_row FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id;
  SELECT * INTO candidate_effect FROM public.post_response_intelligence_effects f
   WHERE f.execution_id = p_execution_id AND f.effect_key = 'CANDIDATE_PROVIDER' AND f.state = 'COMPLETED';
  IF NOT FOUND OR candidate_effect.result_code IS DISTINCT FROM 'VALIDATED_CANDIDATES' OR candidate_effect.result_payload IS NULL THEN
    RAISE EXCEPTION 'READING_RETRIEVAL_KEY_PROPOSAL_MISMATCH' USING ERRCODE='55000',
      DETAIL='Retrieval keys belong to the durable validated candidate set of their own generation.';
  END IF;
  SELECT coalesce(array_agg(lower(c.value ->> 'hypothesisId') ORDER BY lower(c.value ->> 'hypothesisId')), '{}') INTO candidate_ids
    FROM jsonb_array_elements(candidate_effect.result_payload) AS c(value);
  SELECT coalesce(array_agg(lower(e.value ->> 'hypothesisId') ORDER BY lower(e.value ->> 'hypothesisId')), '{}') INTO proposed_ids
    FROM jsonb_array_elements(proposal_row.proposal) AS e(value);
  IF proposed_ids IS DISTINCT FROM candidate_ids THEN
    RAISE EXCEPTION 'READING_RETRIEVAL_KEY_PROPOSAL_MISMATCH' USING ERRCODE='55000',
      DETAIL='Exactly one entry per accepted candidate of the durable set; empty lists are the explicit statement that it has none.';
  END IF;
  FOR entry IN SELECT e.value FROM jsonb_array_elements(proposal_row.proposal) AS e(value) LOOP
    target := (entry ->> 'hypothesisId')::uuid;
    SELECT coalesce(array_agg(k.value ORDER BY k.ord), '{}') INTO keys FROM jsonb_array_elements_text(entry -> 'retrievalKeys') WITH ORDINALITY AS k(value, ord);
    SELECT coalesce(array_agg(t.value ORDER BY t.value COLLATE "C"), '{}') INTO terms FROM jsonb_array_elements_text(entry -> 'retrievalTerms') AS t(value);
    IF cardinality(keys) = 0 AND cardinality(terms) = 0 THEN
      CONTINUE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = target AND h.user_id = execution_row.user_id) THEN
      RAISE EXCEPTION 'READING_RETRIEVAL_KEY_TARGET_MISSING' USING ERRCODE='55000',
        DETAIL='Keys are recorded only for a Reading this generation actually persisted for its owner.';
    END IF;
    SELECT r.retrieval_keys INTO stored_keys FROM public.reading_retrieval_keys r WHERE r.hypothesis_id = target;
    SELECT coalesce(array_agg(t.term ORDER BY t.term COLLATE "C"), '{}') INTO stored_terms
      FROM public.reading_retrieval_terms t WHERE t.hypothesis_id = target;
    IF stored_keys IS NOT NULL OR cardinality(stored_terms) > 0 THEN
      IF stored_keys IS DISTINCT FROM (CASE WHEN cardinality(keys) = 0 THEN NULL ELSE keys END) OR stored_terms IS DISTINCT FROM terms THEN
        RAISE EXCEPTION 'READING_RETRIEVAL_KEY_IDENTITY_CONFLICT' USING ERRCODE='22023',
          DETAIL='A Reading''s keys are set once, with the Reading; a different payload under the same identity is refused, never replaced.';
      END IF;
      CONTINUE;
    END IF;
    IF cardinality(keys) > 0 THEN
      INSERT INTO public.reading_retrieval_keys (hypothesis_id, user_id, retrieval_keys, execution_id)
      VALUES (target, execution_row.user_id, keys, p_execution_id);
    END IF;
    INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term)
    SELECT target, execution_row.user_id, t.v FROM unnest(terms) AS t(v);
    written := written + 1;
  END LOOP;
  RETURN written;
END;$$;

-- The 0213 persist wrapper, redefined in place (its text kept; ONE more PERFORM): the Reading's retrieval keys and terms
-- become canonical in the SAME transaction as the Reading, its groundings and its relationships.
CREATE OR REPLACE FUNCTION public.persist_post_response_hypothesis_generation_v1(p_execution_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  persisted boolean;
BEGIN
  PERFORM public.historical_capture_begin_for_execution_v1(p_execution_id);
  persisted := public.persist_post_response_hypothesis_generation_v1_core(p_execution_id);
  -- R2: the authorized subject groundings of this generation become canonical
  -- in the SAME transaction as the Hypotheses they ground (sections 5A / 11A),
  -- under the same execution association - a Hypothesis can never commit
  -- without the grounding it was authorized with, and a retry the frozen core
  -- answers as a bounded no-op persists nothing twice.
  IF persisted THEN
    PERFORM public.persist_authorized_subject_groundings_v1(p_execution_id);
    -- CTKL-01 (0213) D-CTKL-10: the authorized Reading relationships, judged and recorded here, with the Readings.
    PERFORM public.persist_authorized_reading_relationships_v1(p_execution_id);
    -- CTKL-01 (0214): the Readings' retrieval keys and index terms, recorded here, with the Readings.
    PERFORM public.persist_authorized_reading_retrieval_keys_v1(p_execution_id);
  END IF;
  RETURN persisted;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE READING EMBEDDING INDEX.
-- ---------------------------------------------------------------------------------------------------------------------
-- The embedding text of a Reading, text format 1: its statement, then its keys one per line. Immutable inputs only.
CREATE FUNCTION public.reading_embedding_text_v1(p_statement text, p_keys text[]) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT CASE WHEN p_keys IS NULL OR cardinality(p_keys) = 0 THEN p_statement
              ELSE p_statement || E'\n' || array_to_string(p_keys, E'\n') END
$$;

CREATE FUNCTION public.reading_embedding_sha256_v1(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT encode(sha256(convert_to(p_text, 'UTF8')), 'hex')
$$;

-- The one embedding model and the three dimensions the directive names (512 / 768 / 1536, evaluated on one fixture).
CREATE FUNCTION public.reading_embedding_configuration_valid_v1(p_model text, p_dimensions integer) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_model IS NOT NULL AND p_model = 'text-embedding-3-small' AND p_dimensions IS NOT NULL AND p_dimensions IN (512, 768, 1536)
$$;

-- A vector the index may hold or a turn may ask with: one dimension, the configured length, no NULL, finite, not zero.
CREATE FUNCTION public.reading_embedding_vector_valid_v1(p_vector real[], p_dimensions integer) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_vector IS NOT NULL AND array_ndims(p_vector) = 1 AND cardinality(p_vector) = p_dimensions
     AND NOT EXISTS (SELECT 1 FROM unnest(p_vector) AS x(v) WHERE x.v IS NULL OR x.v = 'NaN'::real OR abs(x.v) = 'Infinity'::real)
     AND EXISTS (SELECT 1 FROM unnest(p_vector) AS x(v) WHERE x.v <> 0)
$$;

-- Exact cosine similarity (0215 gives it pgvector's operator; the signature and the semantics stay).
CREATE FUNCTION public.reading_embedding_similarity_v1(p_a real[], p_b real[]) RETURNS double precision
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path = '' AS $$
  SELECT CASE WHEN s.na > 0 AND s.nb > 0 THEN s.dot / sqrt(s.na * s.nb) END
    FROM (SELECT sum(x.a::double precision * x.b::double precision) AS dot,
                 sum(x.a::double precision * x.a::double precision) AS na,
                 sum(x.b::double precision * x.b::double precision) AS nb
            FROM unnest(p_a, p_b) AS x(a, b)) s
$$;

CREATE TABLE public.reading_embeddings (
  hypothesis_id uuid NOT NULL,
  user_id uuid NOT NULL,
  embedding_model text NOT NULL,
  dimensions integer NOT NULL,
  text_format smallint NOT NULL,
  content_sha256 text NOT NULL,
  embedding real[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (hypothesis_id, embedding_model, dimensions, text_format),
  CONSTRAINT reading_embeddings_reading_fk FOREIGN KEY (hypothesis_id, user_id) REFERENCES public.hypotheses (id, user_id) ON DELETE CASCADE,
  CONSTRAINT reading_embeddings_configuration_check CHECK (public.reading_embedding_configuration_valid_v1(embedding_model, dimensions)),
  CONSTRAINT reading_embeddings_text_format_check CHECK (text_format = 1),
  CONSTRAINT reading_embeddings_sha_check CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT reading_embeddings_vector_check CHECK (public.reading_embedding_vector_valid_v1(embedding, dimensions))
);
CREATE INDEX reading_embeddings_owner_configuration_idx ON public.reading_embeddings (user_id, embedding_model, dimensions, text_format);

-- The work of the index: current Readings (any person) with no vector for this configuration, newest first, with their
-- exact embedding text and its hash. Server only; the text never leaves the server channel except to the configured
-- embedding provider, under the provider's qualification gate.
CREATE FUNCTION public.server_read_reading_embedding_work_v1(p_embedding_model text, p_dimensions integer, p_limit integer)
RETURNS TABLE (user_id uuid, hypothesis_id uuid, embedding_text text, content_sha256 text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  IF NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_dimensions) OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION 'READING_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
  SELECT w.user_id, w.id, w.embedding_text, public.reading_embedding_sha256_v1(w.embedding_text)
    FROM (SELECT h.user_id, h.id, h.created_at,
                 public.reading_embedding_text_v1(h.statement, k.retrieval_keys) AS embedding_text
            FROM public.hypotheses h
            LEFT JOIN public.reading_retrieval_keys k ON k.hypothesis_id = h.id AND k.user_id = h.user_id
           WHERE h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
             AND NOT EXISTS (SELECT 1 FROM public.reading_embeddings e
                              WHERE e.hypothesis_id = h.id AND e.embedding_model = p_embedding_model
                                AND e.dimensions = p_dimensions AND e.text_format = 1)
           ORDER BY h.created_at DESC, h.id
           LIMIT p_limit) w
   ORDER BY w.created_at DESC, w.id;
END$$;

-- The writer: one person's vectors for one configuration. Every entry names one of that person's Readings and the hash of
-- its CURRENT embedding text (recomputed here: a vector can only ever describe the text it was made of); an identical
-- replay writes nothing; a different vector under the same identity is refused, never replaced.
CREATE FUNCTION public.server_record_reading_embeddings_v1(p_user_id uuid, p_embedding_model text, p_dimensions integer, p_entries jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  entry jsonb;
  target uuid;
  seen uuid[] := '{}';
  current_sha text;
  vector real[];
  stored public.reading_embeddings;
  written integer := 0;
BEGIN
  IF p_user_id IS NULL OR NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_dimensions)
     OR p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' OR jsonb_array_length(p_entries) NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION 'READING_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  FOR entry IN SELECT e.value FROM jsonb_array_elements(p_entries) AS e(value) LOOP
    IF jsonb_typeof(entry) <> 'object'
       OR (SELECT array_agg(k ORDER BY k COLLATE "C") FROM jsonb_object_keys(entry) k) IS DISTINCT FROM ARRAY['contentSha256', 'embedding', 'hypothesisId']
       OR jsonb_typeof(entry -> 'hypothesisId') <> 'string' OR (entry ->> 'hypothesisId') !~* uuid_pattern
       OR jsonb_typeof(entry -> 'contentSha256') <> 'string' OR (entry ->> 'contentSha256') !~ '^[0-9a-f]{64}$'
       OR jsonb_typeof(entry -> 'embedding') <> 'array'
       OR EXISTS (SELECT 1 FROM jsonb_array_elements(entry -> 'embedding') AS v(value) WHERE jsonb_typeof(v.value) <> 'number') THEN
      RAISE EXCEPTION 'READING_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023',
        DETAIL = 'An entry is exactly a Reading identity, the hash of the text it embeds and the vector, a list of numbers.';
    END IF;
    target := (entry ->> 'hypothesisId')::uuid;
    IF target = ANY (seen) THEN
      RAISE EXCEPTION 'READING_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023', DETAIL = 'A Reading is embedded at most once per request.';
    END IF;
    seen := array_append(seen, target);
    SELECT public.reading_embedding_sha256_v1(public.reading_embedding_text_v1(h.statement, k.retrieval_keys)) INTO current_sha
      FROM public.hypotheses h
      LEFT JOIN public.reading_retrieval_keys k ON k.hypothesis_id = h.id AND k.user_id = h.user_id
     WHERE h.id = target AND h.user_id = p_user_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501', DETAIL = 'A vector is recorded only for a Reading of the named person.';
    END IF;
    IF current_sha <> (entry ->> 'contentSha256') THEN
      RAISE EXCEPTION 'READING_EMBEDDING_STALE' USING ERRCODE = '22023',
        DETAIL = 'The vector was made of a text that is not the Reading''s embedding text.';
    END IF;
    SELECT array_agg(v.value::real ORDER BY v.ord) INTO vector FROM jsonb_array_elements_text(entry -> 'embedding') WITH ORDINALITY AS v(value, ord);
    IF NOT public.reading_embedding_vector_valid_v1(vector, p_dimensions) THEN
      RAISE EXCEPTION 'READING_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023',
        DETAIL = 'A vector has exactly the configured dimensions, finite values and is not zero.';
    END IF;
    SELECT * INTO stored FROM public.reading_embeddings e
     WHERE e.hypothesis_id = target AND e.embedding_model = p_embedding_model AND e.dimensions = p_dimensions AND e.text_format = 1;
    IF FOUND THEN
      IF stored.content_sha256 <> current_sha OR stored.embedding <> vector THEN
        RAISE EXCEPTION 'READING_EMBEDDING_IDENTITY_CONFLICT' USING ERRCODE = '22023',
          DETAIL = 'A Reading has one vector per configuration; a different vector under the same identity is refused, never replaced.';
      END IF;
      CONTINUE;
    END IF;
    INSERT INTO public.reading_embeddings (hypothesis_id, user_id, embedding_model, dimensions, text_format, content_sha256, embedding)
    VALUES (target, p_user_id, p_embedding_model, p_dimensions, 1, current_sha, vector);
    written := written + 1;
  END LOOP;
  RETURN written;
END$$;

-- Retiring a configuration the index no longer serves (after a model / dimensions change): bounded deletes, server only.
CREATE FUNCTION public.server_retire_reading_embedding_configuration_v1(p_embedding_model text, p_dimensions integer, p_limit integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  removed integer;
BEGIN
  IF NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_dimensions) OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'READING_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  WITH doomed AS (
    SELECT e.hypothesis_id FROM public.reading_embeddings e
     WHERE e.embedding_model = p_embedding_model AND e.dimensions = p_dimensions AND e.text_format = 1
     LIMIT p_limit
  )
  DELETE FROM public.reading_embeddings e USING doomed d
   WHERE e.hypothesis_id = d.hypothesis_id AND e.embedding_model = p_embedding_model AND e.dimensions = p_dimensions AND e.text_format = 1;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE HYBRID READ: v1's rows and columns, plus the Reading-terms and meaning doors and one rank per door.
-- ---------------------------------------------------------------------------------------------------------------------
-- Ranks are 1-based within their door, NULL when the row did not come through it: recent (updated_at), topic continuity
-- and evidence terms (updated_at, among the returned rows that carry the facet, as v1 orders them), Reading terms (the
-- number of the message's terms the Reading is indexed under, then updated_at) and meaning (cosine similarity to the
-- turn's embedding). Each relevance door is bounded by the relevant limit. The similarity itself is never returned.
CREATE FUNCTION public.get_my_reading_context_v2(p_session_id uuid, p_terms text[], p_query_embedding real[], p_embedding_model text,
                                                  p_embedding_dimensions integer, p_recent_limit integer DEFAULT 32, p_relevant_limit integer DEFAULT 16)
RETURNS TABLE (id uuid, user_id uuid, statement text, type text, domain text, scope text, origin text, status text, version integer,
               supporting_evidence_ids text[], contradicting_evidence_ids text[], competing_hypothesis_ids uuid[],
               assumptions text[], disconfirming_conditions text[], created_at timestamptz, updated_at timestamptz,
               selection text, topic_thread_id uuid, topic_name text, conversation_started_on date,
               recent_rank integer, topic_rank integer, evidence_terms_rank integer, reading_terms_rank integer, meaning_rank integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF p_recent_limit IS NULL OR p_recent_limit NOT BETWEEN 1 AND 32 OR p_relevant_limit IS NULL OR p_relevant_limit NOT BETWEEN 0 AND 16
     OR (p_terms IS NOT NULL AND cardinality(p_terms) > 64)
     OR ((p_query_embedding IS NULL) <> (p_embedding_model IS NULL) OR (p_query_embedding IS NULL) <> (p_embedding_dimensions IS NULL))
     OR (p_query_embedding IS NOT NULL AND (NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_embedding_dimensions)
                                             OR NOT public.reading_embedding_vector_valid_v1(p_query_embedding, p_embedding_dimensions))) THEN
    RAISE EXCEPTION 'READING_CONTEXT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF p_session_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = caller) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH active AS MATERIALIZED (
    SELECT h.* FROM public.hypotheses h
     WHERE h.user_id = caller AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
  ), session_threads AS MATERIALIZED (
    SELECT s.thread_id FROM public.session_thread_ids_v1(caller, p_session_id) s WHERE p_session_id IS NOT NULL
  ), term_memories AS MATERIALIZED (
    SELECT DISTINCT 'memory:' || t.memory_id::text AS link
      FROM public.memory_retrieval_terms t
      JOIN public.memories m ON m.id = t.memory_id AND m.user_id = caller
     WHERE t.user_id = caller AND t.term = ANY (coalesce(p_terms, '{}'::text[]))
       AND m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
  ), topic_readings AS MATERIALIZED (
    SELECT DISTINCT b.hypothesis_id FROM public.thread_reading_bindings b
     WHERE b.user_id = caller AND b.unbound_sp IS NULL AND b.thread_id IN (SELECT st.thread_id FROM session_threads st)
  ), term_links AS MATERIALIZED (
    SELECT coalesce(array_agg(tm.link), '{}'::text[]) AS links FROM term_memories tm
  ), recent AS MATERIALIZED (
    SELECT a.id, (row_number() OVER (ORDER BY a.updated_at DESC, a.id))::integer AS rnk
      FROM active a ORDER BY a.updated_at DESC, a.id LIMIT p_recent_limit
  ), relevant AS (
    SELECT a.id FROM active a, term_links tl
     WHERE (a.id IN (SELECT tr.hypothesis_id FROM topic_readings tr) OR a.supporting_evidence_ids && tl.links OR a.contradicting_evidence_ids && tl.links)
       AND a.id NOT IN (SELECT rc.id FROM recent rc)
     ORDER BY a.updated_at DESC, a.id LIMIT p_relevant_limit
  ), reading_term_hits AS MATERIALIZED (
    -- CTKL-01 (0214) the Reading-terms door: the Readings indexed under a term of the message, by the number of matches.
    SELECT t.hypothesis_id, count(*) AS hits FROM public.reading_retrieval_terms t
     WHERE t.user_id = caller AND t.term = ANY (coalesce(p_terms, '{}'::text[]))
     GROUP BY t.hypothesis_id
  ), reading_termed AS MATERIALIZED (
    SELECT ranked.id, ranked.rnk FROM (
      SELECT a.id, (row_number() OVER (ORDER BY rh.hits DESC, a.updated_at DESC, a.id))::integer AS rnk
        FROM active a JOIN reading_term_hits rh ON rh.hypothesis_id = a.id) ranked
     WHERE ranked.rnk <= p_relevant_limit
  ), scored AS MATERIALIZED (
    -- CTKL-01 (0214) the meaning door, step 1: each of this person's vectors of the one configuration the turn was embedded
    -- with is scored EXACTLY ONCE (materialized: the planner cannot push the similarity into a per-Reading inner scan,
    -- which made the door quadratic - measured, MEANING_DOOR_PLAN_v1). Absent query, absent door (the lexical doors stand).
    SELECT e.hypothesis_id AS id, public.reading_embedding_similarity_v1(e.embedding, p_query_embedding) AS similarity
      FROM public.reading_embeddings e
     WHERE p_query_embedding IS NOT NULL AND e.user_id = caller AND e.embedding_model = p_embedding_model
       AND e.dimensions = p_embedding_dimensions AND e.text_format = 1
  ), meaning AS MATERIALIZED (
    -- Step 2: the nearest CURRENT Readings (a retired Reading's vector stays with it, and is never a candidate).
    SELECT ranked.id, ranked.rnk FROM (
      SELECT sc.id, (row_number() OVER (ORDER BY sc.similarity DESC, sc.id))::integer AS rnk
        FROM scored sc
       WHERE sc.similarity IS NOT NULL AND sc.id IN (SELECT a.id FROM active a)) ranked
     WHERE ranked.rnk <= p_relevant_limit
  ), chosen AS (
    SELECT rc.id FROM recent rc UNION SELECT rv.id FROM relevant rv
    UNION SELECT rt.id FROM reading_termed rt UNION SELECT mn.id FROM meaning mn
  ), relevance AS MATERIALIZED (
    SELECT h.id, h.updated_at,
           (h.id IN (SELECT tr.hypothesis_id FROM topic_readings tr)) AS by_topic,
           (h.supporting_evidence_ids && tl.links OR h.contradicting_evidence_ids && tl.links) AS by_terms
      FROM chosen c JOIN public.hypotheses h ON h.id = c.id AND h.user_id = caller, term_links tl
  ), facet_ranks AS (
    SELECT r.id,
           CASE WHEN r.by_topic THEN (row_number() OVER (PARTITION BY r.by_topic ORDER BY r.updated_at DESC, r.id))::integer END AS topic_rank,
           CASE WHEN r.by_terms THEN (row_number() OVER (PARTITION BY r.by_terms ORDER BY r.updated_at DESC, r.id))::integer END AS evidence_terms_rank
      FROM relevance r
  )
  SELECT a.id, a.user_id, a.statement, a.type, a.domain, a.scope, a.origin, a.status, a.version,
         a.supporting_evidence_ids, a.contradicting_evidence_ids, a.competing_hypothesis_ids, a.assumptions, a.disconfirming_conditions,
         a.created_at, a.updated_at,
         CASE WHEN r.by_topic AND r.by_terms THEN 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS'
              WHEN r.by_topic THEN 'TOPIC_CONTINUITY'
              WHEN r.by_terms THEN 'EVIDENCE_TERMS'
              WHEN rt.id IS NOT NULL THEN 'READING_TERMS'
              WHEN mn.id IS NOT NULL THEN 'MEANING'
              ELSE 'RECENT' END AS selection,
         tp.thread_id AS topic_thread_id,
         tp.name AS topic_name,
         (SELECT (s.created_at AT TIME ZONE 'UTC')::date FROM public.conversation_sessions s
           WHERE s.user_id = caller AND a.scope = 'CONVERSATION_SESSION:' || s.id::text) AS conversation_started_on,
         rc.rnk AS recent_rank, fr.topic_rank, fr.evidence_terms_rank, rt.rnk AS reading_terms_rank, mn.rnk AS meaning_rank
    FROM chosen c
    JOIN public.hypotheses a ON a.id = c.id AND a.user_id = caller
    JOIN relevance r ON r.id = a.id
    JOIN facet_ranks fr ON fr.id = a.id
    LEFT JOIN recent rc ON rc.id = a.id
    LEFT JOIN reading_termed rt ON rt.id = a.id
    LEFT JOIN meaning mn ON mn.id = a.id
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
       LIMIT 1) tp ON true
   -- v1's order, the two new doors joining the in-context group: the API fuses the doors' ranks itself.
   ORDER BY (r.by_topic OR r.by_terms OR rt.id IS NOT NULL OR mn.id IS NOT NULL) DESC, a.updated_at DESC, a.id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. RECORDS: Postgres-owned, row-level security on, reachable by no application role, erased with the account.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  r text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.reading_retrieval_keys', 'public.reading_retrieval_terms', 'public.reading_retrieval_key_proposals',
                           'public.reading_embeddings'] LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO postgres', t);
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC', t);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON TABLE %s FROM %I', t, r); END IF;
    END LOOP;
  END LOOP;
END$$;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('reading_retrieval_keys', 'ACCOUNT_CASCADE'),
    ('reading_retrieval_terms', 'ACCOUNT_CASCADE'),
    ('reading_retrieval_key_proposals', 'ACCOUNT_CASCADE'),
    ('reading_embeddings', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. OWNERSHIP AND GRANTS. The server commands reach service_role only; the read reaches authenticated only; the helpers
--    reach no role. v1 of the read is retired from every client role: v2 is the one read path.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.reading_retrieval_keys_valid_v1(text[])',
    'public.reading_retrieval_term_valid_v1(text)',
    'public.propose_post_response_reading_retrieval_keys_v1(uuid,jsonb)',
    'public.persist_authorized_reading_retrieval_keys_v1(uuid)',
    'public.reading_embedding_text_v1(text,text[])',
    'public.reading_embedding_sha256_v1(text)',
    'public.reading_embedding_configuration_valid_v1(text,integer)',
    'public.reading_embedding_vector_valid_v1(real[],integer)',
    'public.reading_embedding_similarity_v1(real[],real[])',
    'public.server_read_reading_embedding_work_v1(text,integer,integer)',
    'public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)',
    'public.server_retire_reading_embedding_configuration_v1(text,integer,integer)',
    'public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
  END LOOP;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.get_my_reading_context_v1(uuid,text[],integer,integer) FROM %I', r);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    FOREACH fn IN ARRAY ARRAY[
      'public.propose_post_response_reading_retrieval_keys_v1(uuid,jsonb)',
      'public.server_read_reading_embedding_work_v1(text,integer,integer)',
      'public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)',
      'public.server_retire_reading_embedding_configuration_v1(text,integer,integer)'] LOOP
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer) TO authenticated;
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  -- Every pair 0184 knew keeps exactly its partition; the embedding operation bills input only.
  IF EXISTS (SELECT 1 FROM (VALUES ('OPENAI', 'OPENAI_RESPONSES_CREATE'), ('ANTHROPIC', 'ANTHROPIC_MESSAGES_CREATE'),
                                   ('GEMINI', 'GEMINI_GENERATE_CONTENT'), ('DEEPSEEK', 'DEEPSEEK_CHAT_COMPLETIONS_CREATE'),
                                   ('TEST_PROVIDER', 'TEST_OPERATION')) AS p(provider, operation)
              WHERE public.ai_complete_usage_kinds_v2(p.provider, p.operation)
                    IS DISTINCT FROM public.ai_complete_usage_kinds_v1(p.provider))
     OR public.ai_complete_usage_kinds_v2('SPEECHMATICS', 'SPEECHMATICS_REALTIME_TRANSCRIPTION') IS DISTINCT FROM ARRAY['AUDIO_INPUT_MS']
     OR public.ai_complete_usage_kinds_v2('GEMINI', 'GEMINI_SPEECH_GENERATION') IS DISTINCT FROM ARRAY['AUDIO_OUTPUT_TOKEN', 'INPUT_TOKEN']
     OR public.ai_complete_usage_kinds_v2('OPENAI', 'OPENAI_EMBEDDINGS_CREATE') IS DISTINCT FROM ARRAY['INPUT_TOKEN']
     OR NOT public.ai_provider_operation_is_known_v1('OPENAI', 'OPENAI_EMBEDDINGS_CREATE')
     OR public.ai_provider_operation_is_known_v1('DEEPSEEK', 'OPENAI_EMBEDDINGS_CREATE') THEN
    RAISE EXCEPTION '0214: the ledger admits exactly the one embedding operation and changes no existing partition';
  END IF;
  IF EXISTS (SELECT 1 FROM public.ai_price_cards p WHERE p.operation = 'OPENAI_EMBEDDINGS_CREATE') THEN
    RAISE EXCEPTION '0214: no Price Card is written by a migration';
  END IF;
  IF position('persist_authorized_reading_retrieval_keys_v1' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.persist_post_response_hypothesis_generation_v1(uuid)'::regprocedure)) = 0
     OR position('persist_authorized_reading_relationships_v1' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.persist_post_response_hypothesis_generation_v1(uuid)'::regprocedure)) = 0
     OR position('persist_authorized_subject_groundings_v1' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.persist_post_response_hypothesis_generation_v1(uuid)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0214: the persist wrapper records groundings, relationships and retrieval keys with the Readings';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND (has_function_privilege('authenticated', 'public.get_my_reading_context_v1(uuid,text[],integer,integer)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_read_reading_embedding_work_v1(text,integer,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.propose_post_response_reading_retrieval_keys_v1(uuid,jsonb)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.reading_embedding_similarity_v1(real[],real[])', 'EXECUTE')
       OR has_table_privilege('authenticated', 'public.reading_embeddings', 'SELECT')
       OR has_table_privilege('authenticated', 'public.reading_retrieval_terms', 'SELECT')
       OR has_table_privilege('authenticated', 'public.reading_retrieval_keys', 'SELECT')) THEN
    RAISE EXCEPTION '0214: Readings reach a client only through the one authorized read';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND has_function_privilege('anon', 'public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION '0214: no anonymous read';
  END IF;
  IF (SELECT pg_get_function_result('public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer)'::regprocedure))
     <> regexp_replace((SELECT pg_get_function_result('public.get_my_reading_context_v1(uuid,text[],integer,integer)'::regprocedure)), '\)$',
                       ', recent_rank integer, topic_rank integer, evidence_terms_rank integer, reading_terms_rank integer, meaning_rank integer)') THEN
    RAISE EXCEPTION '0214: the read v2 is v1 plus the five door ranks';
  END IF;
END$$;

COMMIT;
