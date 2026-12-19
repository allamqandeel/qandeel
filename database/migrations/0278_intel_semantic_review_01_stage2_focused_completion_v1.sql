-- =====================================================================================================================
-- 0278 - INTEL-SEMANTIC-REVIEW-01 / ARC 1 / Stage 2 - FOCUSED COMPLETION
--
-- The Product Owner's "Stage 2 Focused Completion" (2026-12-18), items 1 (P-5 / D-2 with D-3) and 5 (D-4).
--
--   1. CONSOLIDATION ESTABLISHES A TOPIC (D-2). `public.server_establish_consolidated_topic_v1` creates the topic of a
--      matter consolidation discovered, at the consolidation instant, without the person having to speak of it again.
--      It is built from the existing authorities only: the canonical identities (0068), the world spatial authority
--      and the one permanent-placement engine (0068), the evidence writers (0238 / 0270), the grounded revision writer
--      (0272) and the revision ledger with its per-conversation bounds (0242). All or none, idempotent.
--   2. NO HINDSIGHT (D-3). The topic is written in the origin-detached state 0256 made lawful (no founding
--      conversation, unit or position; no establishment event in any conversation's history). Its world version is the
--      one 0072's hook gives it now. Its name, gist and the attribution of its units are ledger revisions WITHOUT a
--      conversation anchor: 0242 bounds each of them, in every conversation, to positions after the one that
--      conversation had reached. The current world shows the topic; no earlier instant of any conversation does.
--   3. GOVERNED ERASURE (D-7). A topic without a founding conversation is now JUDGED when a conversation holding units
--      attributed to it is erased, by 0256's own rule (kept on independent valid evidence outside the closure, erased
--      otherwise). Before, such a topic was never a candidate.
--   4. THE EARLIER CONTEXT BY RELEVANCE (P-4). See section 3.
--   5. THE EPISODE BOUNDARY (D-4). See section 4.
--
-- WHAT IS NOT CHANGED: every person today is LEGACY for every responsibility; the function answers NOT_ACTIVE for them
-- before anything is read or written. No table is added. 0068's writer and validator are untouched: a topic born at a
-- unit being committed is still theirs alone.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0278_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0278: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count',
        left(v_edit ->> 'from', 60);
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE ESTABLISHMENT AT THE CONSOLIDATION INSTANT
-- ---------------------------------------------------------------------------------------------------------------------
-- p_item      the founding evidence item as 0238 takes it (responsibility CONSOLIDATION, itemKind TOPIC_ESTABLISHMENT,
--             no subjectId: the topic is derived here), resting on the units that tell the matter.
-- p_statement what the topic is for the person (the item's statement).
-- p_writes    [{item, statement, revision}] exactly as 0272's grounded writer takes each (the first name, the gist, the
--             attribution of each unit). Their topic is set here; none carries a conversation anchor.
-- Outcomes: APPLIED | NO_CHANGE (already established by this item) | NOT_ACTIVE | and, with nothing left behind, every
-- outcome of the writers it calls (HELD_OWED, SHADOW_ONLY, REJECTED, DISCARDED_*, SKIPPED_NOT_PERMITTED, ...).
CREATE FUNCTION public.server_establish_consolidated_topic_v1(p_user_id uuid, p_item jsonb, p_statement text, p_writes jsonb)
RETURNS TABLE (outcome text, reason_code text, thread_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_item_id uuid;
  v_thread uuid;
  v_home uuid;
  v_units uuid[];
  v_person integer;
  v_told integer;
  v_authority public.conversation_world_spatial_authorities;
  v_ids text[];
  v_x numeric[];
  v_y numeric[];
  v_place record;
  v_answer record;
  v_recorded text;
  v_write jsonb;
  v_outcome text;
  v_reason text;
  v_message text;
  v_detail text;
  v_mark text;
BEGIN
  IF p_user_id IS NULL OR p_item IS NULL OR jsonb_typeof(p_item) <> 'object' OR p_item ->> 'itemId' IS NULL
     OR p_item ->> 'responsibility' IS DISTINCT FROM 'CONSOLIDATION' OR p_item ->> 'itemKind' IS DISTINCT FROM 'TOPIC_ESTABLISHMENT'
     OR p_item ? 'subjectId' OR jsonb_typeof(p_item -> 'references') IS DISTINCT FROM 'array' OR jsonb_array_length(p_item -> 'references') = 0
     OR p_statement IS NULL OR char_length(p_statement) NOT BETWEEN 1 AND 400 OR p_statement ~ '[\n\r]' OR p_statement <> btrim(p_statement)
     OR p_writes IS NULL OR jsonb_typeof(p_writes) <> 'array' OR jsonb_array_length(p_writes) > 64
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_writes) w
                 WHERE jsonb_typeof(w) <> 'object' OR jsonb_typeof(w -> 'item') IS DISTINCT FROM 'object' OR jsonb_typeof(w -> 'revision') IS DISTINCT FROM 'object'
                    OR w -> 'revision' ->> 'author' IS DISTINCT FROM 'CONSOLIDATION'
                    -- D-3: nothing written here is anchored inside a conversation
                    OR (w -> 'revision') ? 'sessionId' OR (w -> 'revision') ? 'sourceCuId') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_item_id := (p_item ->> 'itemId')::uuid;
  IF (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, 'CONSOLIDATION') m) IS NOT DISTINCT FROM 'LEGACY' THEN
    RETURN QUERY SELECT 'NOT_ACTIVE'::text, NULL::text, NULL::uuid;
    RETURN;
  END IF;
  PERFORM cognition_private.lock_person_v1(p_user_id, false);
  -- The canonical identities (0068), from the founding item: the same item names the same topic, whenever it is replayed.
  SELECT c.thread_id, c.home_anchor_id INTO v_thread, v_home FROM public.canonical_thread_identities_v1(p_user_id, v_item_id) c;
  BEGIN
    -- SERIALISATION BEFORE ANY CHECK (the Product Owner's Stage 2 Final Concurrency Integrity Correction, 2026-12-19). The
    -- person's shared lock above does not serialise writers with one another, so every decision below is taken under the
    -- three locks the other writers of these rows hold, in the order they take them, all keyed by this person only:
    --   1. the person's Thread identity clock, created and locked as the live chain creates and locks it (its own order:
    --      the identity clock, then the world spatial authority). A person's first topic may be this one: without the row
    --      the version bump below changed nothing and an analysis in flight, screened at version 0, still matched;
    --   2. the world spatial authority (0068): the topic's placement, and another establishment of this person;
    --   3. the person's naming lock, which every understanding revision takes (0242's bounds, exclusive): a reattribution
    --      of these units in another transaction is either committed and seen below, or waits for this one.
    -- No writer takes the naming lock and then the clock or the authority, nor the authority and then the clock.
    INSERT INTO public.conversation_world_thread_identity_clocks (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
    PERFORM 1 FROM public.conversation_world_thread_identity_clocks c WHERE c.user_id = p_user_id FOR UPDATE;
    -- The world spatial authority, locked (the world as it stands is read under it, below).
    INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme) VALUES (p_user_id, 'QANDEEL_OSDAP_V1')
    ON CONFLICT (user_id) DO NOTHING;
    SELECT * INTO v_authority FROM public.conversation_world_spatial_authorities w WHERE w.user_id = p_user_id FOR UPDATE;
    IF NOT FOUND OR v_authority.address_scheme <> 'QANDEEL_OSDAP_V1' THEN
      RAISE EXCEPTION 'CANONICAL_WORLD_AUTHORITY_MISSING' USING ERRCODE = '55000';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(public.conversation_naming_lock_key_v1(p_user_id));
    -- Replayed (or established meanwhile by the same item): nothing to do. Read under the locks.
    IF EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = v_thread AND t.user_id = p_user_id) THEN
      RETURN QUERY SELECT 'NO_CHANGE'::text, 'TOPIC_ALREADY_ESTABLISHED'::text, v_thread;
      RETURN;
    END IF;
    -- The evidence: the person's own units, this person's, none of them of a topic now (read under the locks).
    v_units := ARRAY(SELECT DISTINCT (r ->> 'cuId')::uuid FROM jsonb_array_elements(p_item -> 'references') r);
    SELECT count(*) FILTER (WHERE cu.source_role = 'USER') INTO v_told
      FROM public.conversation_units cu WHERE cu.id = ANY (v_units) AND cu.user_id = p_user_id;
    IF v_told = 0 OR (SELECT count(*) FROM public.conversation_units cu WHERE cu.id = ANY (v_units) AND cu.user_id = p_user_id) <> cardinality(v_units) THEN
      RAISE EXCEPTION 'CONSOLIDATED_ESTABLISHMENT_REFUSED' USING ERRCODE = 'P0001', DETAIL = 'REJECTED', HINT = 'ESTABLISHMENT_WITHOUT_PERSON_EVIDENCE';
    END IF;
    IF EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
                WHERE x.user_id = p_user_id AND x.cu_id = ANY (v_units) AND x.thread_id IS NOT NULL) THEN
      RAISE EXCEPTION 'CONSOLIDATED_ESTABLISHMENT_REFUSED' USING ERRCODE = 'P0001', DETAIL = 'REJECTED', HINT = 'ESTABLISHMENT_EVIDENCE_OF_A_TOPIC';
    END IF;

    -- The world as it stands, under the authority's lock; the one placement engine (0068).
    SELECT COALESCE(array_agg(h.thread_id::text ORDER BY h.thread_id), ARRAY[]::text[]),
           COALESCE(array_agg(h.placement_x ORDER BY h.thread_id), ARRAY[]::numeric[]),
           COALESCE(array_agg(h.placement_y ORDER BY h.thread_id), ARRAY[]::numeric[])
      INTO v_ids, v_x, v_y
      FROM public.conversation_thread_homes h WHERE h.user_id = p_user_id AND h.address_scheme = v_authority.address_scheme;
    SELECT p.placement_x, p.placement_y, p.placement_attempt, p.base_x, p.base_y, p.world_fingerprint, p.origin_fingerprint INTO v_place
      FROM public.compute_canonical_home_placement_v1(p_user_id::text, v_thread::text, 'NONE', ARRAY[]::text[], v_ids, v_x, v_y) p;

    -- D-3: origin-detached (0256's lawful state). No founding conversation, no establishment event.
    -- The topic tables are the INTERPRETATION responsibility's (0252 / 0270): for a person whose INTERPRETATION is ACTIVE
    -- only the marked writer of the new chain writes them. This is that chain's establishment after the fact; for any
    -- other person 0236's fence answers and nothing is established.
    v_mark := pg_catalog.current_setting('qandeel.cognition_writer', true);
    BEGIN
    PERFORM pg_catalog.set_config('qandeel.cognition_writer', 'INTERPRETATION', true);
    INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
        established_sp, established_event_sequence, establishment_path)
    VALUES (v_thread, p_user_id, NULL, NULL, NULL, NULL, 2, CASE WHEN v_told >= 2 THEN 'TE-02' ELSE 'TE-01' END);
    INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme,
        placement_x, placement_y, placement_attempt, placement_base_x, placement_base_y,
        world_fingerprint, origin_fingerprint, placement_engine_version,
        established_session_id, established_cu_id, established_sp, established_event_sequence)
    VALUES (v_thread, v_home, p_user_id, 'QANDEEL_OSDAP_V1',
        v_place.placement_x, v_place.placement_y, v_place.placement_attempt, v_place.base_x, v_place.base_y,
        v_place.world_fingerprint, v_place.origin_fingerprint, 'canonical-home-placement-engine-v1', NULL, NULL, NULL, 2);
    -- 0070: every topic of the person carries an identity dossier (the surfaces by which a later conversation recognises
    -- it); the frozen chain refuses to analyse a person who has a topic without one. The dossier of this topic is the
    -- person's own references in the units that tell it (0067's resolutions, not yet the dossier of another topic).
    INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface, source_kind)
    SELECT v_thread, (row_number() OVER (ORDER BY cu.created_at, cu.session_position, cu.id, r.reference_index) - 1)::integer,
           p_user_id, cu.session_id, r.cu_id, r.reference_index, r.anchor_text, 'ESTABLISHMENT'
      FROM public.conversation_reference_resolutions r
      JOIN public.conversation_units cu ON cu.id = r.cu_id AND cu.user_id = p_user_id AND cu.source_role = 'USER'
     WHERE r.cu_id = ANY (v_units) AND length(r.anchor_text) > 0
       AND NOT EXISTS (SELECT 1 FROM public.conversation_thread_identity_evidence ie
                        WHERE ie.session_id = cu.session_id AND ie.cu_id = r.cu_id AND ie.reference_index = r.reference_index);
    GET DIAGNOSTICS v_person = ROW_COUNT;
    IF v_person = 0 THEN
      RAISE EXCEPTION 'CONSOLIDATED_ESTABLISHMENT_REFUSED' USING ERRCODE = 'P0001', DETAIL = 'REJECTED', HINT = 'ESTABLISHMENT_WITHOUT_IDENTITY_SURFACE';
    END IF;
    PERFORM pg_catalog.set_config('qandeel.cognition_writer', COALESCE(v_mark, ''), true);
    EXCEPTION WHEN SQLSTATE 'PT409' THEN
      GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_detail = PG_EXCEPTION_DETAIL;
      IF v_message <> 'COGNITION_KNOWLEDGE_DISCARDED' THEN RAISE; END IF;
      RAISE EXCEPTION 'CONSOLIDATED_ESTABLISHMENT_REFUSED' USING ERRCODE = 'P0001',
        DETAIL = CASE v_detail WHEN 'DISCARD_CONSENT_CHANGED' THEN 'DISCARDED_CONSENT_CHANGED'
                               WHEN 'DISCARD_SUPPRESSED' THEN 'DISCARDED_SUPPRESSED' ELSE 'SKIPPED_NOT_PERMITTED' END,
        HINT = COALESCE(v_detail, '');
    END;
    -- The person's topics changed: analyses in flight read again (0070's version; its row exists and is locked, above).
    UPDATE public.conversation_world_thread_identity_clocks c SET current_version = c.current_version + 1 WHERE c.user_id = p_user_id;

    -- The founding item and what the topic is.
    SELECT a.outcome AS o, a.reason_code AS r INTO v_answer
      FROM public.server_record_evidence_item_v1(p_user_id, p_item || jsonb_build_object('subjectId', v_thread)) a;
    IF v_answer.o IS DISTINCT FROM 'APPLIED' THEN
      RAISE EXCEPTION 'CONSOLIDATED_ESTABLISHMENT_REFUSED' USING ERRCODE = 'P0001', DETAIL = COALESCE(v_answer.o, 'REJECTED'), HINT = COALESCE(v_answer.r, '');
    END IF;
    v_recorded := public.server_record_evidence_statement_v1(p_user_id, v_item_id, p_statement);
    IF v_recorded IS DISTINCT FROM 'RECORDED' THEN
      RAISE EXCEPTION 'CONSOLIDATED_ESTABLISHMENT_REFUSED' USING ERRCODE = 'P0001',
        DETAIL = CASE WHEN v_recorded = 'DISCARDED' THEN 'DISCARDED_CONSENT_CHANGED' ELSE 'REJECTED' END, HINT = 'ESTABLISHMENT_STATEMENT_NOT_RECORDED';
    END IF;
    -- Its first name, its gist, its units: each a grounded revision of the new topic (0272), in order.
    FOR v_write IN SELECT w FROM jsonb_array_elements(p_writes) WITH ORDINALITY AS t(w, n) ORDER BY n LOOP
      SELECT g.outcome AS o, g.reason_code AS r INTO v_answer
        FROM cognition_private.record_grounded_revision_v1(p_user_id,
               (v_write -> 'item') || jsonb_build_object('subjectId', v_thread),
               v_write ->> 'statement',
               (v_write -> 'revision') || jsonb_build_object('threadId', v_thread, 'evidenceItemId', v_write -> 'item' -> 'itemId')) g;
      IF v_answer.o IS DISTINCT FROM 'APPLIED' THEN
        RAISE EXCEPTION 'CONSOLIDATED_ESTABLISHMENT_REFUSED' USING ERRCODE = 'P0001', DETAIL = COALESCE(v_answer.o, 'REJECTED'), HINT = COALESCE(v_answer.r, '');
      END IF;
    END LOOP;
    RETURN QUERY SELECT 'APPLIED'::text, NULL::text, v_thread;
    RETURN;
  EXCEPTION WHEN raise_exception THEN
    -- Left by its rollback: the topic, its Home, the item, its statement, the revisions and their records are gone.
    GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_outcome = PG_EXCEPTION_DETAIL, v_reason = PG_EXCEPTION_HINT;
    IF v_message <> 'CONSOLIDATED_ESTABLISHMENT_REFUSED' THEN RAISE; END IF;
  END;
  RETURN QUERY SELECT v_outcome, CASE WHEN v_reason ~ '^[A-Z][A-Z0-9_]{2,63}$' THEN v_reason END, NULL::uuid;
END$$;

ALTER FUNCTION public.server_establish_consolidated_topic_v1(uuid, jsonb, text, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_establish_consolidated_topic_v1(uuid, jsonb, text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_establish_consolidated_topic_v1(uuid, jsonb, text, jsonb) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1b. THE COMPLETENESS OF A LATER BINDING IN THE SAME CONVERSATION
-- ---------------------------------------------------------------------------------------------------------------------
-- 0070's completeness of a unit that binds an existing topic in its conversation (ACTIVATE_EXISTING_IN_SESSION) reads
-- "the identity evidence of this binding episode" as EVERY dossier row of the topic in the conversation, because before
-- 0278 a topic's only other rows there could not exist (a topic established in a conversation is never activated in it).
-- A topic established at consolidation may be told in the very conversation that later binds it: its ESTABLISHMENT rows
-- (section 1) are then in that conversation, at other units, grounded by no focus. Unedited, the binding unit's batch is
-- judged PARTIAL for ever and every later analysis of the person is refused (found by the paid run of 2026-12-18).
-- The two checks now read the rows OF THE EPISODE'S OWN KIND, as the count just above them always did. Nothing a state
-- lawful before 0278 could hold changes its answer: ESTABLISH_NEW has only ESTABLISHMENT rows in its conversation, and
-- an activation of a topic born at a unit has only SESSION_BINDING rows there.
SELECT pg_temp.isr01_0278_edit('public.conversation_thread_semantic_batch_state_v1(uuid,uuid,uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$AND (r.cu_id IS NULL OR r.state <> 'RESOLVED' OR r.resolved_handle_id IS DISTINCT FROM grounding_handle$e$,
    'to', $e$AND ie.source_kind = (CASE WHEN result_row.outcome = 'ESTABLISH_NEW' THEN 'ESTABLISHMENT' ELSE 'SESSION_BINDING' END) -- ISR-01 (0278)
                      AND (r.cu_id IS NULL OR r.state <> 'RESOLVED' OR r.resolved_handle_id IS DISTINCT FROM grounding_handle$e$),
  jsonb_build_object('count', 1,
    'from', $e$WHERE ie.thread_id = result_row.thread_id AND ie.session_id = p_session_id AND ie.cu_id <> result_row.cu_id) THEN$e$,
    'to', $e$WHERE ie.thread_id = result_row.thread_id AND ie.session_id = p_session_id AND ie.cu_id <> result_row.cu_id
             AND ie.source_kind = 'SESSION_BINDING') THEN -- ISR-01 (0278)$e$),
  -- A topic with no founding unit (0256's erasable origin; section 1) is "established at another unit" by definition:
  -- NULL <> unit is unknown, which read as "no such topic".
  jsonb_build_object('count', 1,
    'from', $e$WHERE t.id = result_row.thread_id AND t.user_id = p_user_id AND t.established_cu_id <> result_row.cu_id) THEN$e$,
    'to', $e$WHERE t.id = result_row.thread_id AND t.user_id = p_user_id AND t.established_cu_id IS DISTINCT FROM result_row.cu_id) THEN$e$)));
-- The same unknown in the validator of a unit's decision: a topic with no founding unit named as an ambiguity candidate
-- answered UNKNOWN_THREAD_IDENTITY_CANDIDATE. For a topic that has a founding unit the condition is the same one.
SELECT pg_temp.isr01_0278_edit('public.validate_conversation_thread_lifecycle_decision_v1(public.conversation_units,jsonb,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$AND NOT (t.established_session_id = p_cu.session_id AND t.established_sp >= p_cu.session_position)) THEN$e$,
    'to', $e$AND (t.established_session_id IS DISTINCT FROM p_cu.session_id OR t.established_sp < p_cu.session_position)) THEN -- ISR-01 (0278)$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. GOVERNED ERASURE: a topic without a founding conversation is judged where its units are erased
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0278_edit('cognition_private.expand_erasure_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$                        AND (t.established_session_id = ANY (v_sl) OR t.grounding_emerging_focus_id = ANY (v_ef)));$e$,
    'to', $e$                        AND (t.established_session_id = ANY (v_sl) OR t.grounding_emerging_focus_id = ANY (v_ef)
                          -- ISR-01 (0278): a topic with no founding conversation (established at consolidation, or kept
                          -- after its founding conversation was deleted) whose units an erased conversation holds.
                          -- Read from the stored rows and the ledger themselves: the conversation is already barred
                          -- here, so the projection no longer shows what it held.
                          OR (t.established_session_id IS NULL
                              AND (EXISTS (SELECT 1 FROM public.conversation_thread_semantic_unit_results x
                                            WHERE x.user_id = u AND x.thread_id = t.id AND x.session_id = ANY (v_sl))
                                OR EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r
                                             JOIN public.conversation_units cu ON cu.id = r.subject_cu_id AND cu.user_id = u
                                            WHERE r.user_id = u AND r.thread_id = t.id AND r.revision_kind = 'REATTRIBUTION'
                                              AND cu.session_id = ANY (v_sl))))));$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE EARLIER CONTEXT IS SUPPLIED BY RELEVANCE (P-4): no unbounded prompt, no age cutoff, no count
-- ---------------------------------------------------------------------------------------------------------------------
-- 0277 answered EVERY open matter of the person to every reading. An open matter is now supplied when it is of the
-- conversation being read, or when the unified retrieval (0243: words, meaning, structure, time; its own relevance
-- cut) FOUND, for the item's own words, a Memory that rests on a turn the matter was told in (0259's lineage). Nothing
-- is excluded by its age and nothing is counted: what is relevant to what the person is saying is what is shown.
SELECT pg_temp.isr01_0278_edit('public.server_read_interpretation_earlier_v1(uuid,uuid,uuid[])', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$                          WHERE r.item_id = i.id AND x.thread_id IS NOT NULL)
       ORDER BY COALESCE(f.focus_id, i.id), i.recorded_at DESC, i.id) o$e$,
    'to', $e$                          WHERE r.item_id = i.id AND x.thread_id IS NOT NULL)
         -- ISR-01 (0278, P-4): of this conversation, or found by retrieval through a Memory of the same turn
         AND (i.session_id = p_session_id
              OR EXISTS (SELECT 1 FROM cognition_private.evidence_references r
                           JOIN public.conversation_units cu ON cu.id = r.cu_id AND cu.user_id = p_user_id
                           JOIN cognition_private.knowledge_lineage_v1(p_user_id) l ON l.item_kind = 'MEMORY_ITEM' AND l.turn_id = cu.source_turn_id
                          WHERE r.item_id = i.id AND l.item_id = ANY (p_memory_ids)))
       ORDER BY COALESCE(f.focus_id, i.id), i.recorded_at DESC, i.id) o$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE EPISODE BOUNDARY WITHOUT ANOTHER MESSAGE (D-4; QAN-BL-INTEL-29 point (i))
-- ---------------------------------------------------------------------------------------------------------------------
-- THE DEFECT. A CLOSED episode is offered to consolidation only from inside a LATER analysis of the same conversation
--   (InterpretationRuntime.enqueueConsolidation -> enqueueClosedEpisodes). The LAST episode of a conversation therefore
--   waited for the person to write in it again; if they never did, it was never offered.
--
-- THE MECHANISM. ONE new server-channel READ. No table, no column, no trigger, no writer, no queue, no edit of an existing
--   function, and nothing of 0240's family is read here (0245's fence: only 0240's own family reads the conversation's
--   derived record or its policy - this function names none of them, and verify-migration-0245's catalogue check holds).
--
--   public.server_consolidation_ended_conversations_v1(p_quiet_ms, p_limit)  ->  (user_id, session_id)*
--
--   It answers the conversations whose TAIL has not been offered yet: ids only. It decides NOTHING about the boundary. The
--   consolidation worker's own scan (apps/api: ConsolidationWorker -> offerEndedEpisodes) takes each answer through the
--   EXISTING path, unchanged: public.server_read_conversation_episodes_v1 (0240: derives by the rule EPISODE_V1 under the
--   configured silence and says which are closed) and public.server_enqueue_consolidation_v1 (0271 / 0272: the person's
--   lock, mode, consent, the bar, HELD, and ONE piece of work per (episode, last turn) whatever became of it).
--
--   A conversation is answered when ALL of these hold:
--     1. the person's CONSOLIDATION responsibility is SHADOW or ACTIVE (LEGACY - everyone today - and HELD: nothing);
--     2. the person has a consent head, analysis is permitted now (not paused, not withdrawn) and knowledge is usable;
--     3. the conversation is not barred (a deleted conversation is never answered);
--     4. it holds a message of the person, and the LAST one was committed at or after the instant the responsibility took
--        its present mode (activation never backfills a person's past conversations by itself - see OPEN DECISION);
--     5. it can have ended: that last message is a call's and the call is ENDED (a call is one episode, closed by its end),
--        or the conversation's last turn is at least p_quiet_ms old. p_quiet_ms is a WORK BOUND of the scan (the caller
--        passes the lower bound of the silence, 60 000 ms: no run of messages can have closed sooner), never the
--        boundary: whether the episode HAS ended is the reader's answer alone. A tail still open is simply answered
--        again by a later scan, until the rule closes it;
--     6. NOT YET OFFERED: no EPISODE work row of the conversation - in ANY state (pending, claimed, done, failed owed,
--        discarded) - ends at or after the person's last message and its reply. That is the idempotency: once the tail's
--        episode has a work row it is never answered again (no duplicate, no loop); if the episode GROWS afterwards (a late
--        reply, a new message) it is answered again, and the enqueue treats the new last turn as new work (0271's rule).
--   Oldest last activity first, at most p_limit. Several workers may ask at once: the enqueue serialises on the person.
--
-- OPEN DECISION (flagged for the Product Owner; rule 4). Without rule 4 the first scan after a person is activated would
--   offer EVERY past conversation's episodes (paid consolidation calls over the whole history). Rule 4 is the conservative
--   reading; removing its one line turns activation into a backfill.

CREATE FUNCTION public.server_consolidation_ended_conversations_v1(p_quiet_ms integer, p_limit integer)
RETURNS TABLE (user_id uuid, session_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  IF p_quiet_ms IS NULL OR p_quiet_ms NOT BETWEEN 60000 AND 86400000 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    SELECT s.user_id, s.id
      FROM cognition_private.activation_modes m
      JOIN cognition_private.consent_heads h ON h.user_id = m.user_id
      JOIN public.conversation_sessions s ON s.user_id = m.user_id
      -- the person's last message in the conversation, and the conversation's last turn
      CROSS JOIN LATERAL (SELECT t.id, t.created_at FROM public.conversation_turns t
                           WHERE t.session_id = s.id AND t.user_id = s.user_id AND t.role = 'USER'
                           ORDER BY t.created_at DESC, t.id DESC LIMIT 1) u
      CROSS JOIN LATERAL (SELECT t.created_at FROM public.conversation_turns t
                           WHERE t.session_id = s.id AND t.user_id = s.user_id
                           ORDER BY t.created_at DESC, t.id DESC LIMIT 1) l
      LEFT JOIN LATERAL (SELECT t.created_at FROM public.conversation_turns t WHERE t.source_turn_id = u.id) r ON true
      LEFT JOIN LATERAL (SELECT c.state FROM public.conversation_call_turns ct JOIN voice_private.calls c ON c.id = ct.call_id
                          WHERE ct.turn_id = u.id LIMIT 1) c ON true
     WHERE m.responsibility = 'CONSOLIDATION' AND m.mode IN ('SHADOW', 'ACTIVE')                                   -- 1
       AND cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(h))                               -- 2
       AND cognition_private.knowledge_usable_v1(cognition_private.state_of_v1(h))
       AND NOT cognition_private.subject_barred_v1(s.user_id, 'SESSION', s.id)                                     -- 3
       AND u.created_at >= m.changed_at                                                                            -- 4
       AND CASE WHEN c.state IS NOT NULL THEN c.state = 'ENDED'                                                    -- 5
                ELSE l.created_at <= clock_timestamp() - p_quiet_ms * interval '1 millisecond' END
       AND NOT EXISTS (SELECT 1 FROM cognition_private.consolidation_work w                                        -- 6
                         JOIN public.conversation_turns x ON x.id = w.last_turn_id
                        WHERE w.user_id = s.user_id AND w.session_id = s.id AND w.scope_kind = 'EPISODE'
                          AND x.created_at >= greatest(u.created_at, COALESCE(r.created_at, u.created_at)))
     ORDER BY l.created_at, s.id
     LIMIT p_limit;
END$$;

-- Privileges
ALTER FUNCTION public.server_consolidation_ended_conversations_v1(integer, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_consolidation_ended_conversations_v1(integer, integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_consolidation_ended_conversations_v1(integer, integer) TO service_role;

-- Deploy guard
DO $guard$
DECLARE
  v_src text;
BEGIN
  IF has_function_privilege('anon', 'public.server_consolidation_ended_conversations_v1(integer, integer)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.server_consolidation_ended_conversations_v1(integer, integer)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.server_consolidation_ended_conversations_v1(integer, integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0278 (D-4): privileges of the ended-conversations read are not the governed ones';
  END IF;
  SELECT p.prosrc INTO v_src FROM pg_catalog.pg_proc p
   WHERE p.oid = 'public.server_consolidation_ended_conversations_v1(integer, integer)'::regprocedure
     AND p.provolatile = 's' AND p.prosecdef;
  IF v_src IS NULL THEN
    RAISE EXCEPTION 'ISR-01 0278 (D-4): the ended-conversations read is not a STABLE SECURITY DEFINER read';
  END IF;
  -- 0245's fence: nothing outside 0240's family reads the derived record or its policy; the boundary stays the reader's.
  IF v_src ~ '(conversation_episodes|episode_policy|derive_episodes_v1|materialise_episodes_v1)' THEN
    RAISE EXCEPTION 'ISR-01 0278 (D-4): the ended-conversations read reads the episodes (0245''s fence)';
  END IF;
  -- It writes nothing and enqueues nothing: the offer is the existing enqueue's alone.
  IF v_src ~* '(INSERT INTO|UPDATE |DELETE FROM|enqueue_consolidation)' THEN
    RAISE EXCEPTION 'ISR-01 0278 (D-4): the ended-conversations read writes';
  END IF;
  IF v_src NOT LIKE '%m.mode IN (''SHADOW'', ''ACTIVE'')%' OR v_src NOT LIKE '%analysis_permitted_v1%' OR v_src NOT LIKE '%knowledge_usable_v1%'
     OR v_src NOT LIKE '%subject_barred_v1(s.user_id, ''SESSION'', s.id)%' OR v_src NOT LIKE '%u.created_at >= m.changed_at%' THEN
    RAISE EXCEPTION 'ISR-01 0278 (D-4): the ended-conversations read lost a gate (mode, consent, bar, no backfill)';
  END IF;
END
$guard$;


DO $guard$
BEGIN
  IF has_function_privilege('anon', 'public.server_establish_consolidated_topic_v1(uuid, jsonb, text, jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.server_establish_consolidated_topic_v1(uuid, jsonb, text, jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.server_establish_consolidated_topic_v1(uuid, jsonb, text, jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0278: privileges are not the governed ones';
  END IF;
END
$guard$;
