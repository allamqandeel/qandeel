-- =====================================================================================================================
-- 0216 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6): PGVECTOR - the Reading embedding index in pgvector at the
-- ONE approved configuration (text-embedding-3-small, 768 dimensions). The Product Owner's decisions of 2026-12-05: 768
-- dimensions approved (applied to indexing, querying, the configuration identity and the lifecycle; mixed dimensions
-- impossible); pgvector approved and required, verified in CI (the local download was refused by the permission system;
-- CI-only verification is approved). The reply-context read that ranks by this distance - the rank-only meaning door, and a plan that does not
-- depend on row estimates (finding F-3) - is 0218's get_my_reading_context_v4, which this migration does not define.
--
--   1. THE EXTENSION. `vector` in the schema `extensions` (the Supabase convention of the Recommended Tech Stack; no
--      earlier migration installs an extension). It is NOT placed in `public`: its functions would then be public objects
--      with PUBLIC execute, which the 0133 grant census forbids, and a pgvector already installed in another schema is
--      refused by the deploy guard rather than silently used. Every reference is schema-qualified (search_path stays
--      empty in every function).
--   2. ONE CONFIGURATION. reading_embedding_configuration_valid_v1 admits text-embedding-3-small at 768 only. Stored
--      vectors of any other configuration (the 0214 index admitted 512 / 768 / 1536) are DELETED before the conversion:
--      a vector is derived data, re-derivable from its Reading's immutable embedding text, and the work read lists every
--      current Reading without a 768 vector, so the index rebuilds itself at 768 - nothing is converted across
--      dimensions and nothing of another dimension survives. The count removed is reported as a NOTICE.
--   3. THE STORAGE. reading_embeddings.embedding becomes extensions.vector(768) (real[] -> vector is exact: the same
--      float4 values). Three independent laws make another length unstorable: the column's typmod (pgvector refuses any
--      other length), the configuration CHECK (dimensions = 768) and the vector CHECK (vector_dims(embedding) =
--      dimensions, and a non-zero norm; pgvector itself refuses NaN and infinities). The table, its keys, its owner
--      filter index, its row-level security, its cascade from the Reading and the account, and its erasure registry entry
--      are unchanged.
--   4. THE DISTANCE. reading_embedding_similarity_v1(real[], real[]) keeps its signature and meaning (cosine similarity;
--      NULL without a direction) with pgvector's cosine distance as its body: similarity = 1 - (a <=> b). pgvector
--      accumulates in single precision and clamps to [-1, 1]; the exact SQL cosine of 0214 accumulated in double, so two
--      similarities closer than ~1e-6 may order differently than before - the only change of meaning, stated here and
--      measured in the verifier.
--   5. THE WRITER. server_record_reading_embeddings_v1 keeps its signature, its laws and its refusals; it stores the
--      validated real[] as a vector and compares a replay exactly (vector -> real[] is exact).
--   6. THE READS ARE NOT REDEFINED HERE. The bodies of the read v2 (0214, retired by 0215) and v3 (0215) are unchanged:
--      they pass the stored vector to reading_embedding_similarity_v1(real[], real[]), which pgvector's IMPLICIT
--      vector -> real[] cast keeps resolvable (asserted by the deploy guard). 0218 defines the one read path, v4, and
--      retires v3; 0218 is written against the similarity function alone, so it applies, unchanged, with or without
--      this migration.
--   7. NO APPROXIMATE INDEX. HNSW / IVFFlat are not added: the read is a per-owner exact scan (each person's vectors only,
--      through the owner filter index); an approximate index is global across people, returns results that may differ
--      from exact, and the exact cost at 5,000 and 20,000 Readings is measured by 0218's verifier on this storage. A
--      later index is a measured, stated decision, never a silent change of results.
--   8. STATISTICS. The rewritten table is ANALYZEd here (housekeeping after the type change); 0218's read does not
--      depend on it.
--
-- Forward-only. Migrations 0001-0215 are byte-unchanged.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE EXTENSION.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension x JOIN pg_namespace n ON n.oid = x.extnamespace
                  WHERE x.extname = 'vector' AND n.nspname = 'extensions') THEN
    RAISE EXCEPTION '0216: pgvector must be installed in the schema extensions (it is installed in %)',
      (SELECT n.nspname FROM pg_extension x JOIN pg_namespace n ON n.oid = x.extnamespace WHERE x.extname = 'vector');
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. ONE CONFIGURATION: text-embedding-3-small at 768 dimensions; vectors of any other configuration are removed.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  removed bigint;
BEGIN
  DELETE FROM public.reading_embeddings e WHERE e.embedding_model <> 'text-embedding-3-small' OR e.dimensions <> 768;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RAISE NOTICE '0216: % stored vector(s) of a configuration other than text-embedding-3-small / 768 removed (re-derived at 768 by the index)', removed;
END$$;

CREATE OR REPLACE FUNCTION public.reading_embedding_configuration_valid_v1(p_model text, p_dimensions integer) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_model IS NOT NULL AND p_model = 'text-embedding-3-small' AND p_dimensions IS NOT NULL AND p_dimensions = 768
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE STORAGE: vector(768), three independent laws.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.reading_embeddings DROP CONSTRAINT reading_embeddings_vector_check;
ALTER TABLE public.reading_embeddings DROP CONSTRAINT reading_embeddings_configuration_check;
ALTER TABLE public.reading_embeddings ALTER COLUMN embedding TYPE extensions.vector(768) USING embedding::extensions.vector(768);
ALTER TABLE public.reading_embeddings
  ADD CONSTRAINT reading_embeddings_configuration_check CHECK (public.reading_embedding_configuration_valid_v1(embedding_model, dimensions));
ALTER TABLE public.reading_embeddings
  ADD CONSTRAINT reading_embeddings_vector_check CHECK (extensions.vector_dims(embedding) = dimensions AND extensions.vector_norm(embedding) > 0);

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE DISTANCE: pgvector's cosine distance; the signature and the meaning of 0214 kept.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reading_embedding_similarity_v1(p_a real[], p_b real[]) RETURNS double precision
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path = '' AS $$
  SELECT CASE WHEN d.distance = 'NaN'::double precision THEN NULL ELSE 1 - d.distance END
    FROM (SELECT p_a::extensions.vector OPERATOR(extensions.<=>) p_b::extensions.vector AS distance) d
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE WRITER: 0214's laws, the vector stored as pgvector's type.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.server_record_reading_embeddings_v1(p_user_id uuid, p_embedding_model text, p_dimensions integer, p_entries jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  entry jsonb;
  target uuid;
  seen uuid[] := '{}';
  current_sha text;
  candidate real[];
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
    SELECT array_agg(v.value::real ORDER BY v.ord) INTO candidate FROM jsonb_array_elements_text(entry -> 'embedding') WITH ORDINALITY AS v(value, ord);
    IF NOT public.reading_embedding_vector_valid_v1(candidate, p_dimensions) THEN
      RAISE EXCEPTION 'READING_EMBEDDING_REQUEST_INVALID' USING ERRCODE = '22023',
        DETAIL = 'A vector has exactly the configured dimensions, finite values and is not zero.';
    END IF;
    SELECT * INTO stored FROM public.reading_embeddings e
     WHERE e.hypothesis_id = target AND e.embedding_model = p_embedding_model AND e.dimensions = p_dimensions AND e.text_format = 1;
    IF FOUND THEN
      -- CTKL-01 (0216): the stored vector read back as its exact float4 values.
      IF stored.content_sha256 <> current_sha OR stored.embedding::real[] <> candidate THEN
        RAISE EXCEPTION 'READING_EMBEDDING_IDENTITY_CONFLICT' USING ERRCODE = '22023',
          DETAIL = 'A Reading has one vector per configuration; a different vector under the same identity is refused, never replaced.';
      END IF;
      CONTINUE;
    END IF;
    INSERT INTO public.reading_embeddings (hypothesis_id, user_id, embedding_model, dimensions, text_format, content_sha256, embedding)
    VALUES (target, p_user_id, p_embedding_model, p_dimensions, 1, current_sha, candidate::extensions.vector);
    written := written + 1;
  END LOOP;
  RETURN written;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. STATISTICS of the rewritten table (housekeeping).
-- ---------------------------------------------------------------------------------------------------------------------
ANALYZE public.reading_embeddings;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  IF (SELECT a.atttypid FROM pg_attribute a WHERE a.attrelid = 'public.reading_embeddings'::regclass AND a.attname = 'embedding')
       IS DISTINCT FROM 'extensions.vector'::regtype
     OR (SELECT a.atttypmod FROM pg_attribute a WHERE a.attrelid = 'public.reading_embeddings'::regclass AND a.attname = 'embedding') <> 768 THEN
    RAISE EXCEPTION '0216: the stored embedding is extensions.vector(768)';
  END IF;
  IF EXISTS (SELECT 1 FROM public.reading_embeddings e WHERE e.dimensions <> 768 OR e.embedding_model <> 'text-embedding-3-small') THEN
    RAISE EXCEPTION '0216: no vector of another configuration survives';
  END IF;
  IF NOT public.reading_embedding_configuration_valid_v1('text-embedding-3-small', 768)
     OR public.reading_embedding_configuration_valid_v1('text-embedding-3-small', 512)
     OR public.reading_embedding_configuration_valid_v1('text-embedding-3-small', 1536)
     OR public.reading_embedding_configuration_valid_v1('text-embedding-3-large', 768) THEN
    RAISE EXCEPTION '0216: the one configuration is text-embedding-3-small at 768 dimensions';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conname = 'reading_embeddings_vector_check' AND c.conrelid = 'public.reading_embeddings'::regclass
                    AND pg_get_constraintdef(c.oid) ~ 'vector_dims' AND pg_get_constraintdef(c.oid) ~ 'vector_norm')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conname = 'reading_embeddings_configuration_check' AND c.conrelid = 'public.reading_embeddings'::regclass
                    AND c.convalidated) THEN
    RAISE EXCEPTION '0216: the configuration and vector laws hold on every row';
  END IF;
  IF public.reading_embedding_similarity_v1(ARRAY[1, 0, 0]::real[], ARRAY[1, 0, 0]::real[]) <> 1
     OR public.reading_embedding_similarity_v1(ARRAY[1, 0, 0]::real[], ARRAY[-2, 0, 0]::real[]) <> -1
     OR abs(public.reading_embedding_similarity_v1(ARRAY[1, 1, 0]::real[], ARRAY[1, 0, 0]::real[]) - sqrt(0.5::double precision)) > 1e-6
     OR public.reading_embedding_similarity_v1(ARRAY[0, 0, 0]::real[], ARRAY[1, 0, 0]::real[]) IS NOT NULL THEN
    RAISE EXCEPTION '0216: the similarity is cosine, NULL without a direction';
  END IF;
  -- The reads v2 (0214) and v3 (0215), and 0218's v4, pass the stored vector to the real[] similarity: pgvector's
  -- implicit vector -> real[] cast keeps their bodies resolvable.
  IF NOT EXISTS (SELECT 1 FROM pg_cast c WHERE c.castsource = 'extensions.vector'::regtype AND c.casttarget = 'real[]'::regtype AND c.castcontext = 'i') THEN
    RAISE EXCEPTION '0216: pgvector''s implicit vector -> real[] cast is required by the reads';
  END IF;
  FOREACH fn IN ARRAY ARRAY['public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)',
                            'public.reading_embedding_similarity_v1(real[],real[])',
                            'public.reading_embedding_configuration_valid_v1(text,integer)'] LOOP
    IF (SELECT pg_get_userbyid(p.proowner) FROM pg_proc p WHERE p.oid = fn::regprocedure) <> 'postgres'
       OR (SELECT p.proconfig FROM pg_proc p WHERE p.oid = fn::regprocedure) IS DISTINCT FROM ARRAY['search_path=""']
       OR has_function_privilege('public', fn, 'EXECUTE') THEN
      RAISE EXCEPTION '0216: % keeps its owner, its empty search_path and no PUBLIC execute', fn;
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND (has_function_privilege('authenticated', 'public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.reading_embedding_similarity_v1(real[],real[])', 'EXECUTE')
       OR has_table_privilege('authenticated', 'public.reading_embeddings', 'SELECT')) THEN
    RAISE EXCEPTION '0216: no client reaches the index, its writer or its distance';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role')
     AND NOT has_function_privilege('service_role', 'public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION '0216: the writer is the server channel''s';
  END IF;
END$$;

COMMIT;
