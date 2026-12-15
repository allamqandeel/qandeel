-- =====================================================================================================================
-- 0251 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.7: UNIFIED RETRIEVAL completed - the KNOWLEDGE EMBEDDING INDEX
--        WORKER's claim, the stage's kinds and paused-lineage refusal, and the ONE CONSUMER (the reply's Reading context)
--        switched to the unified search under ACTIVE only.
--
-- Authority: the ISR-01 Phase C implementation contract v1 §6.2 WP1.7 ("One service: words, meaning, structure, time;
-- staged; relevance-cut; consumer-sized; explained; shared within a turn. Embeddings extended (PO-2) ... deletion by item";
-- "Extended; Reading retrieval becomes the general service"), PO-2 ("consent, deletion and privacy respected; embeddings find
-- candidates"), §4.2 (the consent gate at the entry of every analysing responsibility, embedding included), §4.3 (a paused
-- period is never analysed later), §4.9 ("only knowledge items and queries; re-embedding only on change"), §9.3 (activation
-- modes), §9.7 (one engine: a parallel path is never permanent); the approval annex v1 §4 (read fence, write fence, late
-- results); the Product Owner's Stage 1 decisions DEC-10 (HELD: the faulty writer stops, the legacy writer does not resume,
-- reading correct permitted knowledge continues, owed work is not lost); 0243 (the index, the writer, the work reader and
-- the staged hybrid search this migration completes).
--
-- INERT. Every person is LEGACY: nobody is claimed, nothing is embedded, the reply's Reading context is read exactly as
-- before (get_my_reading_context_v5, untouched; the API calls it unchanged). Nothing is activated here.
--
-- 1. THE RETRIEVAL CONSUMER'S RESPONSIBILITY - ONE place. The contract names no activation responsibility for retrieval
--    (§9.3 lists interpretation, reconciliation, consolidation, stewardship, Reading formation, picture, initiative). The
--    index and the reply's unified Reading context act for INTERPRETATION: the stage-2 responsibility whose "whole-world
--    candidates" (WP2.1) are this search's, so the reply and interpretation read ONE candidate view (T-3) and the switch is
--    proven with stage 2's (G3). cognition_private.reply_retrieval_responsibility_v1() is that choice (flagged for the
--    Product Owner); the API reads it through server_reply_retrieval_mode_v1 and never names it twice.
-- 2. THE STAGE'S KINDS. Stage 1 indexes TOPIC_NAME_GIST (the name), MEMORY_ITEM and READING; EPISODE_DIGEST is stage 2's
--    (WP2.2: no digest exists). cognition_private.knowledge_index_stage_kinds_v1() - read by the work reader (section 4) and
--    the API worker.
-- 3. NEVER A PAUSED-PERIOD TURN (§4.3; annex §4). An item whose LINEAGE - the turns it was made from - includes a turn stamped
--    "analysis not permitted" (0236's evidence_epochs: a pause, a withdrawal, not granted under an installed text) is never
--    embedded, before or after a resume: the work reader never offers it and the writer's fence refuses it
--    (DISCARDED_NOT_PERMITTED). Lineage (cognition_private.knowledge_item_lineage_v1): a Memory - the turns of the person's
--    command (memory_control_commands, background_memory_commands), its typed confirmation and the capture executions that
--    attributed it; a topic - the turn of the unit it was established on; a Reading - the executions that wrote its retrieval
--    keys (part of its embedded text). Derived knowledge cannot otherwise rest on such a turn (0236 refuses it at write); an
--    explicit Memory made during a pause can, and is the case this closes.
-- 4. THE WORK READER and THE WRITER of 0243 - two declared, counted edits (0243's file is not touched; each edit's anchor
--    occurs once and the deploy guard checks every 0243 line still stands): the work reader offers only the stage's kinds and
--    no paused-lineage item; the writer's fence receives the item's lineage.
-- 5. THE CLAIM (the worker's due work). cognition_private.knowledge_index_leases - one lease per (person, responsibility), no
--    content. server_claim_knowledge_index_work_v1 leases, for a bounded time, people whose responsibility is SHADOW or ACTIVE
--    (LEGACY and HELD are never claimed: DEC-10, the faulty writer stops; the work stays derivable - the work reader is the
--    difference between the person's current items and their vectors, so no owed work is lost) and who have due work now
--    (analysis permitted, at least one unbarred stage item without a vector of its current digest). Two claimers never hold
--    the same person (the lease row decides). server_release_knowledge_index_lease_v1 ends a lease early. The epoch the work
--    begins with is the API gate's (CognitionGateService.begin); the writer compares it at commit (0243).
-- 6. THE CONSUMER - public.get_my_unified_reading_context_v1 (authenticated, owner-scoped: the database derives the caller,
--    refuses another person's conversation): ONLY when the caller's retrieval responsibility is ACTIVE, the caller's Readings
--    for one turn chosen by the unified search (server_unified_retrieval_v1, kinds READING, the conversation as the
--    STRUCTURE anchor), in its rank order, with the explanation of each and the grounding columns the reply needs (the
--    topic's present name and the conversation's start, as v5 gives them). Otherwise NOTHING. Every read fence of the
--    search holds (consent, suppression marks, a Reading's conversation mark, deletion; the default-deny owner scope); Replay
--    as-of is not a reply concern. ONE ENGINE: under ACTIVE the API reads this INSTEAD of v5, never both (§9.7); under
--    LEGACY / SHADOW / HELD it reads v5 exactly as before (SHADOW additionally runs the unified search beside it for a
--    content-free comparison record only; HELD: reading correct, permitted knowledge continues through v5 - DEC-10).
--    server_reply_retrieval_mode_v1 is the API's one mode read for that choice.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1-2. THE CONSUMER'S RESPONSIBILITY AND THE STAGE'S KINDS
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.reply_retrieval_responsibility_v1() RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT 'INTERPRETATION'::text $$;

CREATE FUNCTION cognition_private.knowledge_index_stage_kinds_v1() RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT ARRAY['TOPIC_NAME_GIST', 'MEMORY_ITEM', 'READING']::text[] $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. LINEAGE AND THE PAUSED-PERIOD REFUSAL
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.knowledge_item_lineage_v1(p_user_id uuid, p_kind text, p_item_id uuid) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(DISTINCT x.turn_id) FILTER (WHERE x.turn_id IS NOT NULL), '{}'::uuid[]) FROM (
    SELECT c.source_turn_id AS turn_id FROM public.memory_control_commands c
     WHERE p_kind = 'MEMORY_ITEM' AND c.user_id = p_user_id AND c.result_memory_id = p_item_id
    UNION ALL
    SELECT b.source_turn_id FROM public.background_memory_commands b
     WHERE p_kind = 'MEMORY_ITEM' AND b.user_id = p_user_id AND b.new_memory_id = p_item_id
    UNION ALL
    SELECT t.source_turn_id FROM public.memory_typed_confirmations t
     WHERE p_kind = 'MEMORY_ITEM' AND t.user_id = p_user_id AND t.memory_id = p_item_id
    UNION ALL
    SELECT e.source_turn_id FROM public.memory_subject_attributions a JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id
     WHERE p_kind = 'MEMORY_ITEM' AND a.user_id = p_user_id AND a.memory_id = p_item_id
    UNION ALL
    SELECT u.source_turn_id FROM public.conversation_threads t JOIN public.conversation_units u ON u.id = t.established_cu_id
     WHERE p_kind = 'TOPIC_NAME_GIST' AND t.user_id = p_user_id AND t.id = p_item_id
    UNION ALL
    SELECT e.source_turn_id FROM public.reading_retrieval_keys k JOIN public.post_response_intelligence_executions e ON e.id = k.execution_id
     WHERE p_kind = 'READING' AND k.user_id = p_user_id AND k.hypothesis_id = p_item_id
  ) x
$$;

-- True when the item rests on a turn of a period in which analysis was not permitted (0236's stamp). The first test (the
-- person has such a stamp at all) keeps the common case to one index probe.
CREATE FUNCTION cognition_private.knowledge_item_paused_lineage_v1(p_user_id uuid, p_kind text, p_item_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.user_id = p_user_id AND NOT e.analysis_permitted)
     AND EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e
                  WHERE e.evidence_id = ANY (cognition_private.knowledge_item_lineage_v1(p_user_id, p_kind, p_item_id))
                    AND NOT e.analysis_permitted)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. TWO COUNTED EDITS OF 0243's WORK READER AND WRITER
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0251_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0251: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 4-1. The work reader: the stage's kinds only; never an item resting on a paused-period turn.
SELECT pg_temp.isr01_0251_edit('public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$   WHERE NOT cognition_private.knowledge_item_barred_v1(p_user_id, i.item_kind, i.item_id, i.session_id)
$e$,
    'to', $e$   WHERE NOT cognition_private.knowledge_item_barred_v1(p_user_id, i.item_kind, i.item_id, i.session_id)
     -- ISR-01 (0251): the stage's kinds only (no episode digest before WP2.2); never an item resting on a paused-period turn.
     AND i.item_kind = ANY (cognition_private.knowledge_index_stage_kinds_v1())
     AND NOT cognition_private.knowledge_item_paused_lineage_v1(p_user_id, i.item_kind, i.item_id)
$e$)));

-- 4-2. The writer: the fence receives the item's lineage (a paused-period turn is DISCARDED_NOT_PERMITTED).
SELECT pg_temp.isr01_0251_edit('public.server_record_knowledge_embedding_v1(uuid,text,bigint,text,uuid,text,integer,text,real[])', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  v_fence := cognition_private.evidence_fence_v1(p_user_id, '{}'::uuid[], '{}'::uuid[],$e$,
    'to', $e$  -- ISR-01 (0251): the item's lineage reaches the fence (never a paused-period turn).
  v_fence := cognition_private.evidence_fence_v1(p_user_id, '{}'::uuid[], cognition_private.knowledge_item_lineage_v1(p_user_id, p_item_kind, p_item_id),$e$)));
DROP FUNCTION pg_temp.isr01_0251_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE CLAIM
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.knowledge_index_leases (
    user_id uuid NOT NULL,
    responsibility text NOT NULL,
    lease_id uuid NOT NULL,
    leased_until timestamptz NOT NULL,
    claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_knowledge_index_leases_pk PRIMARY KEY (user_id, responsibility),
    CONSTRAINT cognition_knowledge_index_leases_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_knowledge_index_leases_responsibility_check CHECK (responsibility IN (
        'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE'))
);

CREATE FUNCTION public.server_claim_knowledge_index_work_v1(p_embedding_model text, p_dimensions integer, p_lease_seconds integer, p_limit integer)
RETURNS TABLE (user_id uuid, responsibility text, lease_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_responsibility text := cognition_private.reply_retrieval_responsibility_v1();
  v_user uuid;
  v_lease uuid;
  v_claimed integer := 0;
BEGIN
  IF NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_dimensions)
     OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 3600 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION 'KNOWLEDGE_INDEX_CLAIM_INVALID' USING ERRCODE = '22023';
  END IF;
  FOR v_user IN
    SELECT m.user_id FROM cognition_private.activation_modes m
      LEFT JOIN cognition_private.knowledge_index_leases l ON l.user_id = m.user_id AND l.responsibility = m.responsibility
     WHERE m.responsibility = v_responsibility AND m.mode IN ('SHADOW', 'ACTIVE')
       AND (l.user_id IS NULL OR l.leased_until <= clock_timestamp())
     ORDER BY l.leased_until NULLS FIRST, m.user_id
  LOOP
    EXIT WHEN v_claimed >= p_limit;
    -- Due work now (the work reader re-checks the mode, the gate, the bars, the stage's kinds and the paused lineage).
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.server_read_knowledge_embedding_work_v1(v_user, v_responsibility, p_embedding_model, p_dimensions, 1));
    v_lease := NULL;
    INSERT INTO cognition_private.knowledge_index_leases AS l (user_id, responsibility, lease_id, leased_until)
    VALUES (v_user, v_responsibility, gen_random_uuid(), clock_timestamp() + make_interval(secs => p_lease_seconds))
    ON CONFLICT (user_id, responsibility) DO UPDATE
       SET lease_id = EXCLUDED.lease_id, leased_until = EXCLUDED.leased_until, claimed_at = clock_timestamp()
     WHERE l.leased_until <= clock_timestamp()
    RETURNING l.lease_id INTO v_lease;
    IF v_lease IS NOT NULL THEN
      v_claimed := v_claimed + 1;
      RETURN QUERY SELECT v_user, v_responsibility, v_lease;
    END IF;
  END LOOP;
END$$;

CREATE FUNCTION public.server_release_knowledge_index_lease_v1(p_user_id uuid, p_lease_id uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer;
BEGIN
  IF p_user_id IS NULL OR p_lease_id IS NULL THEN RAISE EXCEPTION 'KNOWLEDGE_INDEX_CLAIM_INVALID' USING ERRCODE = '22023'; END IF;
  UPDATE cognition_private.knowledge_index_leases l SET leased_until = clock_timestamp()
   WHERE l.user_id = p_user_id AND l.lease_id = p_lease_id AND l.leased_until > clock_timestamp();
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n = 1;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE CONSUMER
-- ---------------------------------------------------------------------------------------------------------------------
-- The API's one mode read for the reply's retrieval choice (an unreadable mode is not ACTIVE: the present read is kept).
CREATE FUNCTION public.server_reply_retrieval_mode_v1(p_user_id uuid) RETURNS TABLE (responsibility text, mode text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT cognition_private.reply_retrieval_responsibility_v1(),
         coalesce(cognition_private.knowledge_mode_active_v1(p_user_id, cognition_private.reply_retrieval_responsibility_v1()), 'LEGACY')
$$;

CREATE FUNCTION public.get_my_unified_reading_context_v1(p_session_id uuid, p_terms text[], p_query_embedding real[], p_embedding_model text,
                                                         p_embedding_dimensions integer, p_limit integer)
RETURNS TABLE (id uuid, user_id uuid, statement text, type text, domain text, scope text, origin text, status text, version integer,
               supporting_evidence_ids text[], contradicting_evidence_ids text[], competing_hypothesis_ids uuid[],
               assumptions text[], disconfirming_conditions text[], created_at timestamptz, updated_at timestamptz,
               topic_thread_id uuid, topic_name text, conversation_started_at timestamptz,
               retrieval_rank integer, retrieval_stages text[], word_hits integer, similarity double precision, meaning_rank integer,
               meaning_margin double precision, meaning_offered boolean, structure_match boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  caller uuid := auth.uid();
  v_responsibility text := cognition_private.reply_retrieval_responsibility_v1();
  thread_ids uuid[];
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF p_session_id IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 32
     OR (p_terms IS NOT NULL AND cardinality(p_terms) > 32)
     OR ((p_query_embedding IS NULL) <> (p_embedding_model IS NULL) OR (p_query_embedding IS NULL) <> (p_embedding_dimensions IS NULL))
     OR (p_query_embedding IS NOT NULL AND (NOT public.reading_embedding_configuration_valid_v1(p_embedding_model, p_embedding_dimensions)
                                             OR NOT public.reading_embedding_vector_valid_v1(p_query_embedding, p_embedding_dimensions))) THEN
    RAISE EXCEPTION 'READING_CONTEXT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- Default-deny: the conversation must be the caller's.
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = caller) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  -- ACTIVE only: under LEGACY / SHADOW / HELD the reply reads v5, and this answers nothing.
  IF coalesce(cognition_private.knowledge_mode_active_v1(caller, v_responsibility), 'LEGACY') <> 'ACTIVE' THEN RETURN; END IF;
  SELECT coalesce(array_agg(s.thread_id), '{}'::uuid[]) INTO thread_ids FROM public.session_thread_ids_v1(caller, p_session_id) s;
  RETURN QUERY
  SELECT a.id, a.user_id, a.statement, a.type, a.domain, a.scope, a.origin, a.status, a.version,
         a.supporting_evidence_ids, a.contradicting_evidence_ids, a.competing_hypothesis_ids, a.assumptions, a.disconfirming_conditions,
         a.created_at, a.updated_at,
         tpn.thread_id, tpn.name,
         (SELECT s.created_at FROM public.conversation_sessions s
           WHERE s.user_id = caller AND a.scope = 'CONVERSATION_SESSION:' || s.id::text),
         r.rank, r.stages, r.word_hits, r.similarity, r.meaning_rank, r.meaning_margin, r.meaning_offered, r.structure_match
    FROM public.server_unified_retrieval_v1(caller, v_responsibility, p_terms, p_query_embedding, p_embedding_model, p_embedding_dimensions,
                                            ARRAY['READING'], NULL, p_session_id, NULL, p_limit) r
    CROSS JOIN LATERAL (SELECT h.* FROM public.hypotheses h WHERE h.id = r.item_id AND h.user_id = caller LIMIT 1) a
    -- The topic's present name, exactly as v5 resolves it (alias > QANDEEL's name > grounding wording); WP1.1 re-points it
    -- with v5's.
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
   ORDER BY r.rank;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  ALTER TABLE cognition_private.knowledge_index_leases ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON cognition_private.knowledge_index_leases FROM PUBLIC;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_claim_knowledge_index_work_v1(text,integer,integer,integer)',
      'public.server_release_knowledge_index_lease_v1(uuid,uuid)', 'public.server_reply_retrieval_mode_v1(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
  REVOKE ALL ON FUNCTION public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer) FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer) TO authenticated;
  END IF;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.knowledge_index_leases', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. DEPLOY GUARD: this migration's edits, and every earlier edit of the functions it touches or relies on, still stand
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_work text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)'::regprocedure);
  v_writer text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_record_knowledge_embedding_v1(uuid,text,bigint,text,uuid,text,integer,text,real[])'::regprocedure);
BEGIN
  -- 0251's own edits.
  IF v_work NOT LIKE '%AND i.item_kind = ANY (cognition_private.knowledge_index_stage_kinds_v1())%'
     OR v_work NOT LIKE '%AND NOT cognition_private.knowledge_item_paused_lineage_v1(p_user_id, i.item_kind, i.item_id)%'
     OR v_writer NOT LIKE '%cognition_private.evidence_fence_v1(p_user_id, ''{}''::uuid[], cognition_private.knowledge_item_lineage_v1(p_user_id, p_item_kind, p_item_id),%' THEN
    RAISE EXCEPTION 'ISR-01 0251: the work reader or the writer lacks its 0251 edit';
  END IF;
  -- 0243's lines, unchanged: the mode check, the analysis gate, the bars, the current-digest test, the epoch, the
  -- per-item serialisation, the digest dedupe.
  IF v_work NOT LIKE '%NOT IN (''SHADOW'', ''ACTIVE'') THEN RETURN; END IF;%'
     OR v_work NOT LIKE '%IF cognition_private.evidence_fence_v1(p_user_id, ''{}''::uuid[], ''{}''::uuid[], ''[]''::jsonb, false) <> ''PROCEED'' THEN RETURN; END IF;%'
     OR v_work NOT LIKE '%WHERE NOT cognition_private.knowledge_item_barred_v1(p_user_id, i.item_kind, i.item_id, i.session_id)%'
     OR v_work NOT LIKE '%AND e.content_sha256 = i.content_sha256)%'
     OR v_writer NOT LIKE '%IF v_fence = ''PROCEED'' AND coalesce(v_epoch, 1) <> p_epoch THEN v_fence := ''DISCARD_CONSENT_CHANGED''; END IF;%'
     OR v_writer NOT LIKE '%IF v_fence <> ''PROCEED'' THEN%'
     OR v_writer NOT LIKE '%IF v_item.content_sha256 <> p_content_sha256 THEN RETURN QUERY SELECT ''STALE''::text; RETURN; END IF;%'
     OR v_writer NOT LIKE '%pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(''knowledge-embedding:''%'
     OR v_writer NOT LIKE '%RETURN QUERY SELECT ''DUPLICATE''::text; RETURN;%' THEN
    RAISE EXCEPTION 'ISR-01 0251: an 0243 line of the work reader or the writer is missing';
  END IF;
  -- 0237's live erasure still carries every earlier counted edit (0238 / 0239 / 0240 / 0242 / 0243).
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erase_knowledge_embeddings_v1(%' OR p.prosrc LIKE '%cognition_private.erasure_embedding_targeted_v1(%')
            AND bool_and(p.prosrc LIKE '%cognition_private.erasure_understanding_revisions_v1(%'
                     AND p.prosrc LIKE '%cognition_private.erasure_episode_sessions_v1(%'
                     AND p.prosrc LIKE '%cognition_private.erasure_hearing_sessions_v1(%'
                     AND p.prosrc LIKE '%cognition_private.erasure_evidence_items_v1(%') FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0251: the 0237 erasure lost an earlier edit (0238 / 0239 / 0240 / 0242 / 0243)';
  END IF;
  -- 0236's write fence on the knowledge vectors, and the search STABLE (candidates only).
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgrelid = 'cognition_private.knowledge_embeddings'::regclass
        AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure) <> 1
     OR (SELECT p.provolatile FROM pg_proc p WHERE p.oid = 'public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'ISR-01 0251: the knowledge vectors lost their write fence, or the consumer is not STABLE';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0251: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0251: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass
               AND c.conrelid::regclass::text NOT IN (SELECT g.relation FROM account_erasure_private.coverage_registry g)) THEN
    RAISE EXCEPTION 'ISR-01 0251: a relation referencing the account is unregistered';
  END IF;
END$$;
