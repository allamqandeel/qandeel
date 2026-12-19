-- =====================================================================================================================
-- 0272 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 2 (Topic Intelligence), CORRECTIVE COMPLETION: the database half
--        of QAN-BL-INTEL-29 points 2, 3, 5, 6, 7 and 9a. 0270 and 0271 are not edited.
--
-- Authority: the Phase C implementation contract v1 §5.4 (additive migrations; every cognitive decision writes its
-- record; three attempts remain the bound; a responsibility failing repeatedly is HELD automatically), §6.2 WP2.1 - WP2.5,
-- §9.3 / §9.4 (the modes; owed work is bounded, oldest first, never dropped), CA-01 items 1 - 8 (revisable understanding;
-- the temporal position of a revision), CA-06 (evidence ownership), CA-07 (a proposal that cannot be used costs that
-- proposal), A1-L4 (a result computed on an older version never overwrites a newer assertion), PO-4 (Replay historical
-- integrity); the approval annex §4 (the write fence, the read fence); the Product Owner's corrective directive of
-- 2026-12-18 on QAN-BL-INTEL-29.
--
-- WHAT THIS MIGRATION MAKES TRUE (every change is a new object or a declared, counted edit of a live definition):
--
--   1. PROVENANCE (INTEL-29 #2). The interpretation's identity - the prompt version isr-01-interpretation-v1 - is written
--      on the frozen chain's provenance columns (the focus, thread and continuity commit batches; QANDEEL's first names
--      and relations) ONLY by the marked interpretation writer of 0270 (its transaction's marker) for a person whose
--      INTERPRETATION is ACTIVE. Any other writer naming that identity is refused
--      (23514 COGNITION_INTERPRETATION_IDENTITY_WITHOUT_WRITER). Until now those columns were pinned by nothing but a
--      length: a present-writer row could have claimed the interpretation's identity. The provider and the model are the
--      binding's own and are not pinned here.
--   2. HEARING AT INTERPRETATION TIME (INTEL-29 #3). cognition_private.hearing_span_summary_v1(map, start, end) is THE
--      computation of rule UNIT_HEARING_V1; 0239's summarise_unit_hearing_v1 now calls it (one counted edit: the same
--      aggregate, moved), and public.server_preview_unit_hearing_v1(person, units) answers it for spans of a turn whose
--      units are not committed yet - behind the read fence of 0239 / 0252's server_read_unit_hearing_v1 (the mode, usable
--      knowledge, and - a preview being analysis input - analysis permitted now; the conversation not barred, the turn not committed while analysis was not permitted, the recording
--      not gone, the map the person's and of this very text). It writes nothing.
--   3. A UNIT MOVED TO NO TOPIC (INTEL-29 #5). understanding_revisions.detached: a REATTRIBUTION of ONE UNIT, recorded in
--      the ledger of the topic the unit LEAVES (thread_id stays NOT NULL), accepted only while the unit is currently
--      attributed to that topic (REVISION_DETACH_NOT_ATTRIBUTED otherwise). The projection of unit results
--      (projected_unit_results_v1) and understanding_attribution_at_v1 read such a unit as belonging to no topic wherever
--      that revision is in view - from its instant on, never earlier (0242's Session bounds and 0253's revision_in_view_v1,
--      unchanged). Every reader of a unit's topic reads that projection (0253), 0271's consolidation_units_v1 included.
--      A later re-attribution of the unit is the newest revision and wins, as always.
--   4. NO ORPHAN STATEMENT (INTEL-29 #6). public.server_record_grounded_revision_v1(person, item, statement, revision):
--      the evidence item (0238's writer), its statement (0270's store, optional) and the revision resting on it (0242's
--      writer) in ONE subtransaction under the person's lock. When any of the three is refused NOTHING of the three
--      remains; the refusal is answered, never raised, and one content-free decision record says it.
--      public.server_decide_reconciliation_v1 accepts the same triple as an element of its revisions and applies it inside
--      the decision's own all-or-none subtransaction.
--   5. RECONCILIATION STALENESS, COMPLETE (INTEL-29 #7). The decision is refused STALE (the item stays STILL_OPEN, nothing
--      written) when the person's world thread identity version moved since the item's detection AND a topic the decision
--      names (thread or related thread of ANY revision kind) has a ledger revision committed since then - a rename, a
--      gist, a relation, a merge, a retirement, a reinstatement, a (de)attribution. 0271's rule for a re-attributed unit
--      or strand is kept exactly.
--   6. AUTOMATIC HELD (INTEL-29 #9a). The failure records 0271 writes drive 0241's rule unchanged (proven by the
--      verifier). What did not hold is fixed: work refused under HELD is recorded as owed ONCE per scope (not at every
--      offer); when a scope is taken up again its owed record is settled (CONSOLIDATION_OWED / NO_CHANGE /
--      OWED_TAKEN_UP); and leaving HELD (the operator's act, 0235) puts the scopes HELD displaced back in the queue -
--      bounded, oldest first, only what may still be processed lawfully.
--
-- WHAT IS NOT CHANGED: every person today is LEGACY for every responsibility. For them: no row carries the interpretation
-- identity; the summary of a unit's hearing is the same aggregate; the ledger is empty, so the projections answer the
-- stored rows; both writers answer NOT_ACTIVE before any edited statement; nothing is enqueued, claimed or held. 0270 and
-- 0271 (files); 0236's fence; 0242's bounds, basis rule and resurrection guard; 0241's rule; the consent states and the
-- suppression marks. No table is added: nothing new to register for erasure (a revision's new column leaves with its row).
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0272_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0272: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count',
        left(v_edit ->> 'from', 60);
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. PROVENANCE: the interpretation's identity is the interpretation writer's alone
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.interpretation_identity_v1() RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT 'isr-01-interpretation-v1'::text
$$;

-- BEFORE INSERT OR UPDATE on a table of the frozen chain that carries a prompt version (TG_ARGV[0]: the column).
CREATE FUNCTION cognition_private.guard_interpretation_identity_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (pg_catalog.to_jsonb(NEW) ->> TG_ARGV[0]) = cognition_private.interpretation_identity_v1()
     AND (NOT cognition_private.interpretation_writer_v1()
          OR (SELECT m.mode FROM public.server_activation_mode_v1(NEW.user_id, 'INTERPRETATION') m) IS DISTINCT FROM 'ACTIVE') THEN
    RAISE EXCEPTION 'COGNITION_INTERPRETATION_IDENTITY_WITHOUT_WRITER' USING ERRCODE = '23514',
      DETAIL = 'ISR-01 (0272): the interpretation''s prompt identity is written by the marked interpretation writer of an ACTIVE person only.';
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER conversation_focus_commit_batches_interp_identity BEFORE INSERT OR UPDATE ON public.conversation_focus_commit_batches
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_interpretation_identity_v1('focus_prompt_version');
CREATE TRIGGER conversation_thread_commit_batches_interp_identity BEFORE INSERT OR UPDATE ON public.conversation_thread_commit_batches
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_interpretation_identity_v1('thread_prompt_version');
CREATE TRIGGER conversation_thread_semantic_commit_batches_interp_identity BEFORE INSERT OR UPDATE ON public.conversation_thread_semantic_commit_batches
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_interpretation_identity_v1('continuity_prompt_version');
CREATE TRIGGER conversation_thread_semantic_names_interp_identity BEFORE INSERT OR UPDATE ON public.conversation_thread_semantic_names
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_interpretation_identity_v1('prompt_version');
CREATE TRIGGER conversation_thread_semantic_relations_interp_identity BEFORE INSERT OR UPDATE ON public.conversation_thread_semantic_relations
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_interpretation_identity_v1('prompt_version');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. HEARING: one computation of UNIT_HEARING_V1, for the committed summary and for the preview
-- ---------------------------------------------------------------------------------------------------------------------
-- The words of the map overlapping [p_span_start, p_span_end) of the heard text; offsets of the doubtful ones are
-- relative to the span's start. Always exactly one row (a span no word overlaps: zero counts, empty arrays).
CREATE FUNCTION cognition_private.hearing_span_summary_v1(p_map cognition_private.heard_word_maps, p_span_start integer, p_span_end integer)
RETURNS TABLE (word_count integer, scored_word_count integer, min_confidence double precision, doubtful_count integer,
               high_impact_doubtful_count integer, boundary_word_count integer, doubtful_starts integer[], doubtful_ends integer[],
               doubtful_confidences double precision[], doubtful_high_impact boolean[])
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT count(*)::integer,
         count(w.c)::integer,
         min(w.c),
         count(*) FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high)::integer,
         count(*) FILTER (WHERE (w.c IS NULL OR w.c < p_map.threshold_high) AND w.hi)::integer,
         count(*) FILTER (WHERE w.s < p_span_start OR w.e > p_span_end)::integer,
         coalesce(array_agg(greatest(w.s, p_span_start) - p_span_start ORDER BY w.i)
                  FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::integer[]),
         coalesce(array_agg(least(w.e, p_span_end) - p_span_start ORDER BY w.i)
                  FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::integer[]),
         coalesce(array_agg(w.c ORDER BY w.i) FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::double precision[]),
         coalesce(array_agg(w.hi ORDER BY w.i) FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::boolean[])
    FROM unnest(p_map.word_starts, p_map.word_ends, p_map.word_confidences, p_map.word_high_impact) WITH ORDINALITY AS w(s, e, c, hi, i)
   WHERE w.s < p_span_end AND w.e > p_span_start
$$;

-- 0239's committed summary: the same aggregate, now the shared function's (nothing else of the function changes).
SELECT pg_temp.isr01_0272_edit('cognition_private.summarise_unit_hearing_v1(public.conversation_units,cognition_private.heard_word_maps)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$         p_map.threshold_high,
         count(*)::integer,
         count(w.c)::integer,
         min(w.c),
         count(*) FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high)::integer,
         count(*) FILTER (WHERE (w.c IS NULL OR w.c < p_map.threshold_high) AND w.hi)::integer,
         count(*) FILTER (WHERE w.s < p_unit.source_span_start OR w.e > p_unit.source_span_end)::integer,
         coalesce(array_agg(greatest(w.s, p_unit.source_span_start) - p_unit.source_span_start ORDER BY w.i)
                  FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::integer[]),
         coalesce(array_agg(least(w.e, p_unit.source_span_end) - p_unit.source_span_start ORDER BY w.i)
                  FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::integer[]),
         coalesce(array_agg(w.c ORDER BY w.i) FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::double precision[]),
         coalesce(array_agg(w.hi ORDER BY w.i) FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::boolean[])
    FROM unnest(p_map.word_starts, p_map.word_ends, p_map.word_confidences, p_map.word_high_impact) WITH ORDINALITY AS w(s, e, c, hi, i)
   WHERE w.s < p_unit.source_span_end AND w.e > p_unit.source_span_start
$e$,
    'to', $e$         p_map.threshold_high,
         -- ISR-01 (0272): rule UNIT_HEARING_V1 is computed in one place, shared with the preview at interpretation time.
         h.word_count, h.scored_word_count, h.min_confidence, h.doubtful_count, h.high_impact_doubtful_count, h.boundary_word_count,
         h.doubtful_starts, h.doubtful_ends, h.doubtful_confidences, h.doubtful_high_impact
    FROM cognition_private.hearing_span_summary_v1(p_map, p_unit.source_span_start, p_unit.source_span_end) h
$e$)));

-- THE PREVIEW (service_role): the hearing of spans of a turn BEFORE its units commit. p_units: [{ref, turnId, spanStart,
-- spanEnd}] (code-point offsets into the turn's text, as a unit's own span). One row per span that has a usable map; a
-- span with none (a written turn, no map yet, a refused read) has no row - the caller reads that as "not doubtful".
-- doubtful: at least one word of the span is below the map's threshold or carries no confidence (doubtful_count > 0 of
-- the committed summary). The counts are the committed summary's own columns.
CREATE FUNCTION public.server_preview_unit_hearing_v1(p_user_id uuid, p_units jsonb)
RETURNS TABLE (ref text, doubtful boolean, source_modality text, word_count integer, doubtful_count integer, high_impact_doubtful_count integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_mode text;
  v_unit jsonb;
  v_turn public.conversation_turns;
  v_source public.conversation_turn_voice_sources;
  v_map cognition_private.heard_word_maps;
  v_start integer;
  v_end integer;
BEGIN
  IF p_user_id IS NULL OR p_units IS NULL OR jsonb_typeof(p_units) <> 'array' OR jsonb_array_length(p_units) > 64
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_units) e
                 WHERE jsonb_typeof(e) <> 'object'
                    OR EXISTS (SELECT 1 FROM jsonb_object_keys(e) k WHERE k NOT IN ('ref', 'turnId', 'spanStart', 'spanEnd'))
                    OR coalesce(e ->> 'ref', '') !~ '^[A-Za-z0-9_.:-]{1,32}$'
                    OR coalesce(e ->> 'turnId', '') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
                    OR jsonb_typeof(e -> 'spanStart') IS DISTINCT FROM 'number' OR jsonb_typeof(e -> 'spanEnd') IS DISTINCT FROM 'number'
                    OR (e ->> 'spanStart')::numeric <> trunc((e ->> 'spanStart')::numeric) OR (e ->> 'spanEnd')::numeric <> trunc((e ->> 'spanEnd')::numeric)
                    OR (e ->> 'spanStart')::numeric < 0 OR (e ->> 'spanEnd')::numeric > 20000 OR (e ->> 'spanEnd')::numeric <= (e ->> 'spanStart')::numeric)
     OR (SELECT count(DISTINCT e ->> 'ref') FROM jsonb_array_elements(p_units) e) <> jsonb_array_length(p_units) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'INTERPRETATION') m;
  -- LEGACY (the default) and HELD: no interpretation runs; nothing is supplied to it (0239's reader's own gate).
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  -- A preview is analysis input by definition: nothing while analysis is not permitted now (a pause, a withdrawal).
  IF EXISTS (SELECT 1 FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id
              AND NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(h))) THEN RETURN; END IF;
  FOR v_unit IN SELECT e FROM jsonb_array_elements(p_units) WITH ORDINALITY x(e, n) ORDER BY n LOOP
    v_start := (v_unit ->> 'spanStart')::integer;
    v_end := (v_unit ->> 'spanEnd')::integer;
    SELECT * INTO v_turn FROM public.conversation_turns t WHERE t.id = (v_unit ->> 'turnId')::uuid AND t.user_id = p_user_id AND t.role = 'USER';
    CONTINUE WHEN NOT FOUND OR v_end > char_length(v_turn.content);
    SELECT * INTO v_source FROM public.conversation_turn_voice_sources vs
     WHERE vs.turn_id = v_turn.id AND vs.user_id = p_user_id AND vs.source_role = 'USER' AND vs.source_modality IN ('VOICE_NOTE', 'LIVE_CALL_SPEECH');
    CONTINUE WHEN NOT FOUND;
    -- THE READ FENCE (annex §4; server_read_unit_hearing_v1's own clauses, on the turn the units will belong to).
    CONTINUE WHEN cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_turn.session_id)
      OR EXISTS (SELECT 1 FROM cognition_private.evidence_epochs ee WHERE ee.evidence_id = v_turn.id AND NOT ee.analysis_permitted)
      OR (v_source.source_modality = 'VOICE_NOTE' AND cognition_private.heard_recording_gone_v1(v_source.recording_id));
    v_map := cognition_private.heard_map_for_turn_v1(v_turn.id);
    -- The map is the person's and of THIS text (the committed summary's own two tests, 0239).
    CONTINUE WHEN v_map.id IS NULL OR v_map.user_id <> p_user_id
      OR v_map.text_sha256 <> pg_catalog.sha256(pg_catalog.convert_to(v_turn.content, 'UTF8'));
    RETURN QUERY SELECT v_unit ->> 'ref', h.doubtful_count > 0, v_source.source_modality, h.word_count, h.doubtful_count, h.high_impact_doubtful_count
                   FROM cognition_private.hearing_span_summary_v1(v_map, v_start, v_end) h;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. A UNIT MOVED TO NO TOPIC: the detached re-attribution
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.understanding_revisions ADD COLUMN detached boolean NOT NULL DEFAULT false;
ALTER TABLE cognition_private.understanding_revisions ADD CONSTRAINT cognition_understanding_revisions_detached_check
    CHECK (NOT detached OR (revision_kind = 'REATTRIBUTION' AND subject_cu_id IS NOT NULL));

-- 3a. The validation (any writer, under the topic's lock): a unit leaves only the topic it is currently attributed to.
SELECT pg_temp.isr01_0272_edit('cognition_private.validate_understanding_revision_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  -- CA-01 item 6: an in-Session revision is anchored at the Session's committed semantic head (the committing
$e$,
    'to', $e$  -- ISR-01 (0272): a DETACHED re-attribution moves one unit to no topic; it is recorded in the ledger of the topic the
  -- unit leaves, and only while the current projection attributes the unit to that topic.
  IF NEW.detached AND (SELECT x.thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
                        WHERE x.cu_id = NEW.subject_cu_id AND x.user_id = NEW.user_id LIMIT 1) IS DISTINCT FROM NEW.thread_id THEN
    PERFORM cognition_private.revision_refuse_v1('REVISION_DETACH_NOT_ATTRIBUTED');
  END IF;
  -- CA-01 item 6: an in-Session revision is anchored at the Session's committed semantic head (the committing
$e$)));

-- 3b. The writer accepts the field (a boolean; absent = false). The table's CHECK and the validation decide the rest.
SELECT pg_temp.isr01_0272_edit('public.server_record_understanding_revision_v1(uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$       'evidenceItemId', 'sessionId', 'sourceCuId', 'promptVersion', 'model', 'reasoningEffort')) THEN
    RAISE EXCEPTION 'COGNITION_REVISION_FIELD_NOT_ALLOWED' USING ERRCODE = '22023';
  END IF;$e$,
    'to', $e$       'evidenceItemId', 'sessionId', 'sourceCuId', 'promptVersion', 'model', 'reasoningEffort',
       'detached' /* ISR-01 (0272): a unit moved to no topic */))
     OR (p_revision ? 'detached' AND jsonb_typeof(p_revision -> 'detached') <> 'boolean')
     OR (p_revision -> 'detached' = 'true'::jsonb AND (p_revision ->> 'kind' IS DISTINCT FROM 'REATTRIBUTION' OR p_revision ->> 'subjectCuId' IS NULL)) THEN
    RAISE EXCEPTION 'COGNITION_REVISION_FIELD_NOT_ALLOWED' USING ERRCODE = '22023';
  END IF;$e$),
  jsonb_build_object('count', 1,
    'from', $e$          anchor_session_id, anchor_sp, source_cu_id, prompt_version, model, reasoning_effort)
      VALUES (v_id, p_user_id, p_revision ->> 'kind', v_author,$e$,
    'to', $e$          anchor_session_id, anchor_sp, source_cu_id, prompt_version, model, reasoning_effort, detached)
      VALUES (v_id, p_user_id, p_revision ->> 'kind', v_author,$e$),
  jsonb_build_object('count', 1,
    'from', $e$          (p_revision ->> 'sourceCuId')::uuid, p_revision ->> 'promptVersion', p_revision ->> 'model', p_revision ->> 'reasoningEffort');$e$,
    'to', $e$          (p_revision ->> 'sourceCuId')::uuid, p_revision ->> 'promptVersion', p_revision ->> 'model', p_revision ->> 'reasoningEffort',
          COALESCE(p_revision -> 'detached' = 'true'::jsonb, false));$e$)));

-- 3c. The projections: wherever the newest re-attribution of a unit in view is detached, the unit belongs to no topic.
SELECT pg_temp.isr01_0272_edit('cognition_private.projected_unit_results_v1(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT u.cu_id, u.commit_batch_id, u.user_id, u.session_id, u.session_position, u.outcome, u.emerging_focus_id, r.thread_id,
         u.candidate_thread_ids, u.thread_layer_event_sequence, u.created_at
    FROM cognition_private.understanding_revisions r
    JOIN public.conversation_thread_semantic_unit_results u ON u.cu_id = r.subject_cu_id AND u.user_id = r.user_id$e$,
    'to', $e$  SELECT u.cu_id, u.commit_batch_id, u.user_id, u.session_id, u.session_position, u.outcome, u.emerging_focus_id,
         CASE WHEN r.detached THEN NULL ELSE r.thread_id END /* ISR-01 (0272): a detached unit belongs to no topic */,
         u.candidate_thread_ids, u.thread_layer_event_sequence, u.created_at
    FROM cognition_private.understanding_revisions r
    JOIN public.conversation_thread_semantic_unit_results u ON u.cu_id = r.subject_cu_id AND u.user_id = r.user_id$e$)));

SELECT pg_temp.isr01_0272_edit('cognition_private.understanding_attribution_at_v1(uuid,text,uuid,uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT r.thread_id, r.id FROM cognition_private.understanding_revisions r$e$,
    'to', $e$  SELECT CASE WHEN r.detached THEN NULL ELSE r.thread_id END /* ISR-01 (0272): detached = no topic */, r.id
    FROM cognition_private.understanding_revisions r$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. NO ORPHAN STATEMENT: the item, its statement and the revision, all or none
-- ---------------------------------------------------------------------------------------------------------------------
-- The caller holds (or this takes) the person's lock. Outcomes: the revision writer's (NOT_ACTIVE | HELD_OWED | APPLIED |
-- SHADOW_ONLY | REJECTED | DISCARDED_CONSENT_CHANGED | DISCARDED_SUPPRESSED | SKIPPED_NOT_PERMITTED | REVISION_CONFLICT)
-- and the item writer's ITEM_CONFLICT. Reasons: the two writers' own, and for the statement
-- EVIDENCE_STATEMENT_IMMUTABLE (REJECTED: the item already has a different one).
--   the item is not APPLIED    its own writer already left nothing of it but its decision record: answered as it answered
--                              (HELD_OWED: the revision is then owed too, by its own writer; SHADOW_ONLY: the item's
--                              verdict only - a revision cannot be judged on an item that was not kept)
--   the statement is refused   the item goes with it; one UNDERSTANDING_REVISION record says the refusal
--   the revision is not APPLIED  the item and the statement go with it; one UNDERSTANDING_REVISION record says the refusal
CREATE FUNCTION cognition_private.record_grounded_revision_v1(p_user_id uuid, p_item jsonb, p_statement text, p_revision jsonb)
RETURNS TABLE (outcome text, reason_code text, revision_id uuid)
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_item record;
  v_rev record;
  v_existing text;
  v_outcome text;
  v_reason text;
  v_message text;
  v_detail text;
  v_resp text;
  v_mode text;
  v_session uuid;
BEGIN
  IF p_user_id IS NULL OR p_item IS NULL OR jsonb_typeof(p_item) <> 'object' OR p_revision IS NULL OR jsonb_typeof(p_revision) <> 'object'
     OR p_item ->> 'itemId' IS NULL OR p_revision ->> 'revisionId' IS NULL OR p_revision ->> 'threadId' IS NULL
     OR (p_revision ->> 'evidenceItemId') IS DISTINCT FROM (p_item ->> 'itemId')
     OR (p_statement IS NOT NULL AND (char_length(p_statement) NOT BETWEEN 1 AND 400 OR p_statement ~ '[\n\r]' OR p_statement <> btrim(p_statement))) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  PERFORM cognition_private.lock_person_v1(p_user_id, false);
  BEGIN
    SELECT a.outcome AS o, a.reason_code AS r INTO v_item FROM public.server_record_evidence_item_v1(p_user_id, p_item) a;
    IF v_item.o = 'HELD_OWED' THEN
      -- The item is owed (its record stands); the revision is its own writer's to answer (owed under HELD as well).
      SELECT a.outcome AS o, a.reason_code AS r INTO v_rev FROM public.server_record_understanding_revision_v1(p_user_id, p_revision) a;
      RETURN QUERY SELECT v_rev.o, v_rev.r, NULL::uuid;
      RETURN;
    ELSIF v_item.o IS DISTINCT FROM 'APPLIED' THEN
      RETURN QUERY SELECT v_item.o, v_item.r, NULL::uuid;
      RETURN;
    END IF;
    IF p_statement IS NOT NULL THEN
      SELECT s.statement INTO v_existing FROM cognition_private.evidence_statements s WHERE s.item_id = (p_item ->> 'itemId')::uuid;
      IF FOUND THEN
        IF v_existing <> p_statement THEN
          RAISE EXCEPTION 'GROUNDED_REVISION_REFUSED' USING ERRCODE = 'P0001', DETAIL = 'REJECTED', HINT = 'EVIDENCE_STATEMENT_IMMUTABLE';
        END IF;
      ELSE
        BEGIN
          INSERT INTO cognition_private.evidence_statements (item_id, user_id, statement, reference_count)
          VALUES ((p_item ->> 'itemId')::uuid, p_user_id, p_statement, 1 /* replaced by the item's own count in the BEFORE trigger */);
        EXCEPTION WHEN SQLSTATE 'PT409' THEN
          GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_detail = PG_EXCEPTION_DETAIL;
          IF v_message <> 'COGNITION_KNOWLEDGE_DISCARDED' THEN RAISE; END IF;
          RAISE EXCEPTION 'GROUNDED_REVISION_REFUSED' USING ERRCODE = 'P0001',
            DETAIL = CASE v_detail WHEN 'DISCARD_CONSENT_CHANGED' THEN 'DISCARDED_CONSENT_CHANGED'
                                   WHEN 'DISCARD_SUPPRESSED' THEN 'DISCARDED_SUPPRESSED' ELSE 'SKIPPED_NOT_PERMITTED' END;
        END;
      END IF;
    END IF;
    SELECT a.outcome AS o, a.reason_code AS r INTO v_rev FROM public.server_record_understanding_revision_v1(p_user_id, p_revision) a;
    IF v_rev.o IS DISTINCT FROM 'APPLIED' THEN
      RAISE EXCEPTION 'GROUNDED_REVISION_REFUSED' USING ERRCODE = 'P0001', DETAIL = COALESCE(v_rev.o, 'REJECTED'), HINT = COALESCE(v_rev.r, '');
    END IF;
    RETURN QUERY SELECT 'APPLIED'::text, NULL::text, (p_revision ->> 'revisionId')::uuid;
    RETURN;
  EXCEPTION WHEN raise_exception THEN
    -- Left by its rollback: the item, its references, its statement, the revision and their records are gone.
    GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_outcome = PG_EXCEPTION_DETAIL, v_reason = PG_EXCEPTION_HINT;
    IF v_message <> 'GROUNDED_REVISION_REFUSED' THEN RAISE; END IF;
  END;
  v_reason := CASE WHEN v_reason ~ '^[A-Z][A-Z0-9_]{2,63}$' THEN v_reason END;
  IF v_outcome IN ('REVISION_CONFLICT', 'NOT_ACTIVE') THEN
    -- Another person's revision id, or the revision's responsibility is LEGACY: its writer records nothing; neither does this.
    RETURN QUERY SELECT v_outcome, v_reason, NULL::uuid;
    RETURN;
  END IF;
  -- One content-free record of the refusal (CA-11), written after the rollback: what the revision's own writer records.
  v_resp := CASE WHEN p_revision ->> 'author' IN ('PERSON', 'OPERATOR') THEN 'STEWARDSHIP' ELSE p_revision ->> 'author' END;
  v_mode := (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, v_resp) m);
  v_session := (p_revision ->> 'sessionId')::uuid;
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id,
      prompt_version, model, reasoning_effort)
  VALUES (p_user_id, v_resp, v_mode, 'UNDERSTANDING_REVISION', v_outcome, v_reason,
      ARRAY[(p_revision ->> 'revisionId')::uuid, (p_revision ->> 'threadId')::uuid],
      CASE WHEN EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = v_session AND s.user_id = p_user_id) THEN v_session END,
      CASE WHEN p_revision ->> 'promptVersion' ~ '^[A-Za-z0-9_.:-]{1,64}$' THEN p_revision ->> 'promptVersion' END,
      CASE WHEN p_revision ->> 'model' ~ '^[A-Za-z0-9_.:-]{1,64}$' THEN p_revision ->> 'model' END,
      CASE WHEN p_revision ->> 'reasoningEffort' IN ('none', 'minimal', 'low', 'medium', 'high', 'xhigh') THEN p_revision ->> 'reasoningEffort' END);
  RETURN QUERY SELECT v_outcome, v_reason, NULL::uuid;
END$$;

-- THE SERVER CHANNEL (service_role): one grounded revision, all or none.
CREATE FUNCTION public.server_record_grounded_revision_v1(p_user_id uuid, p_item jsonb, p_statement text, p_revision jsonb)
RETURNS TABLE (outcome text, reason_code text)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
  SELECT g.outcome, g.reason_code FROM cognition_private.record_grounded_revision_v1(p_user_id, p_item, p_statement, p_revision) g
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE RECONCILIATION DECISION: grounded revisions in its own all-or-none, and the complete stale rule
-- ---------------------------------------------------------------------------------------------------------------------
-- p_decision.revisions[]: each element is a revision as 0242's writer takes it (as before), OR
-- {"item": <0238 item>, "statement": <text | null>, "revision": <0242 revision resting on that item>}.
SELECT pg_temp.isr01_0272_edit('public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  v_message text;
BEGIN
$e$,
    'to', $e$  v_message text;
  v_plain jsonb;     -- ISR-01 (0272): each element's revision itself (a grounded element's "revision")
  v_version bigint;  -- ISR-01 (0272): the person's world thread identity version now
BEGIN
$e$),
  jsonb_build_object('count', 1,
    'from', $e$     OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_revisions) r WHERE jsonb_typeof(r) <> 'object' OR r ->> 'author' IS DISTINCT FROM 'RECONCILIATION') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
$e$,
    'to', $e$     -- ISR-01 (0272): an element is a revision, or {item, statement, revision} (written with it, all or none).
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_revisions) r
                 WHERE jsonb_typeof(r) <> 'object'
                    OR (r ? 'revision' AND (jsonb_typeof(r -> 'revision') <> 'object' OR jsonb_typeof(r -> 'item') IS DISTINCT FROM 'object'
                                            OR jsonb_typeof(r -> 'statement') NOT IN ('string', 'null')
                                            OR EXISTS (SELECT 1 FROM jsonb_object_keys(r) k WHERE k NOT IN ('item', 'statement', 'revision'))))
                    OR (CASE WHEN r ? 'revision' THEN r -> 'revision' ELSE r END) ->> 'author' IS DISTINCT FROM 'RECONCILIATION') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_plain := COALESCE((SELECT jsonb_agg(CASE WHEN x.r ? 'revision' THEN x.r -> 'revision' ELSE x.r END ORDER BY x.n)
                         FROM jsonb_array_elements(v_revisions) WITH ORDINALITY x(r, n)), '[]'::jsonb);
$e$),
  jsonb_build_object('count', 1,
    'from', $e$  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_revisions) r
              WHERE r ->> 'kind' = 'REATTRIBUTION'
$e$,
    'to', $e$  v_version := COALESCE((SELECT c.current_version FROM public.conversation_world_thread_identity_clocks c WHERE c.user_id = p_user_id), 0);
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_plain) r
              WHERE r ->> 'kind' = 'REATTRIBUTION'
$e$),
  jsonb_build_object('count', 1,
    'from', $e$                                   AND n.emerging_focus_id = (r ->> 'subjectFocusId')::uuid))) THEN
$e$,
    'to', $e$                                   AND n.emerging_focus_id = (r ->> 'subjectFocusId')::uuid)))
     -- ISR-01 (0272, A1-L4 complete): the person's identity version moved since the detection AND a topic this decision
     -- names - by ANY revision kind - was revised since then (a name, a gist, a relation, a merge, a retirement, a
     -- reinstatement, an attribution): the decision was computed against an older understanding of that topic.
     OR (v_version <> v_item.basis_identity_version
         AND EXISTS (SELECT 1 FROM jsonb_array_elements(v_plain) r
                       JOIN cognition_private.understanding_revisions n
                         ON n.user_id = p_user_id AND n.committed_at > v_item.detected_at
                        AND (n.thread_id IN ((r ->> 'threadId')::uuid, (r ->> 'relatedThreadId')::uuid)
                             OR n.related_thread_id IN ((r ->> 'threadId')::uuid, (r ->> 'relatedThreadId')::uuid)))) THEN
$e$),
  jsonb_build_object('count', 1,
    'from', $e$        SELECT a.outcome AS o, a.reason_code AS r, a.revision_id AS id INTO v_answer FROM public.server_record_understanding_revision_v1(p_user_id, v_rev) a;
$e$,
    'to', $e$        IF v_rev ? 'revision' THEN
          -- ISR-01 (0272): the item, its statement and the revision, inside this decision's all-or-none.
          SELECT a.outcome AS o, a.reason_code AS r, a.revision_id AS id INTO v_answer
            FROM cognition_private.record_grounded_revision_v1(p_user_id, v_rev -> 'item', v_rev ->> 'statement', v_rev -> 'revision') a;
        ELSE
        SELECT a.outcome AS o, a.reason_code AS r, a.revision_id AS id INTO v_answer FROM public.server_record_understanding_revision_v1(p_user_id, v_rev) a;
        END IF;
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. AUTOMATIC HELD: owed once per scope, settled when taken up, resumed when the hold is left
-- ---------------------------------------------------------------------------------------------------------------------
-- An unsettled CONSOLIDATION_OWED record of the scope (0241's own rule of "unsettled").
CREATE FUNCTION cognition_private.consolidation_owed_open_v1(p_user_id uuid, p_responsibility text, p_scope_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.decision_records d
                  WHERE d.user_id = p_user_id AND d.responsibility = p_responsibility AND d.decision_kind = 'CONSOLIDATION_OWED'
                    AND d.outcome = 'HELD_OWED' AND d.subject_ids[1] = p_scope_id AND cognition_private.owed_unsettled_v1(d))
$$;

-- 6a. Enqueue under HELD (a TOPIC or an ITEM): owed once, not at every offer.
SELECT pg_temp.isr01_0272_edit('public.server_enqueue_consolidation_v1(uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
    VALUES (p_user_id, 'CONSOLIDATION', 'HELD', 'CONSOLIDATION_OWED', 'HELD_OWED', 'RESPONSIBILITY_HELD', ARRAY[v_scope], v_session, v_head.epoch);
    RETURN QUERY SELECT 'HELD_OWED'::text, NULL::uuid; RETURN;$e$,
    'to', $e$    -- ISR-01 (0272): owed ONCE per scope while it is owed (0241's "unsettled"), not at every offer.
    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
    SELECT p_user_id, 'CONSOLIDATION', 'HELD', 'CONSOLIDATION_OWED', 'HELD_OWED', 'RESPONSIBILITY_HELD', ARRAY[v_scope], v_session, v_head.epoch
     WHERE NOT cognition_private.consolidation_owed_open_v1(p_user_id, 'CONSOLIDATION', v_scope);
    RETURN QUERY SELECT 'HELD_OWED'::text, NULL::uuid; RETURN;$e$)));

-- 6b. A queued row met under HELD by the claim: owed once as well.
SELECT pg_temp.isr01_0272_edit('public.server_claim_consolidation_work_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
      VALUES (v_w.user_id, v_resp, 'HELD', 'CONSOLIDATION_OWED', 'HELD_OWED', 'RESPONSIBILITY_HELD', ARRAY[v_w.scope_id], v_w.session_id, v_w.consent_epoch);$e$,
    'to', $e$      -- ISR-01 (0272): owed ONCE per scope while it is owed.
      INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
      SELECT v_w.user_id, v_resp, 'HELD', 'CONSOLIDATION_OWED', 'HELD_OWED', 'RESPONSIBILITY_HELD',
             CASE WHEN v_w.scope_kind = 'EPISODE' AND v_w.last_turn_id IS NOT NULL THEN ARRAY[v_w.scope_id, v_w.last_turn_id] ELSE ARRAY[v_w.scope_id] END,
             v_w.session_id, v_w.consent_epoch
       WHERE NOT cognition_private.consolidation_owed_open_v1(v_w.user_id, v_resp, v_w.scope_id);$e$)));

-- 6c. A scope taken up again (a new work row) settles its owed record: the owed list never offers work that is queued.
SELECT pg_temp.isr01_0272_edit('cognition_private.enqueue_consolidation_work_v1(uuid,uuid,text,uuid,text,text[],uuid,uuid,text,bigint)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  RETURNING id INTO v_id;
  RETURN QUERY SELECT 'ENQUEUED'::text, v_id;$e$,
    'to', $e$  RETURNING id INTO v_id;
  -- ISR-01 (0272): the scope is queued again - what HELD left owed for it is settled (0241: a later record of its kind).
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
  SELECT p_user_id, cognition_private.consolidation_work_responsibility_v1(p_scope_kind), p_mode, 'CONSOLIDATION_OWED', 'NO_CHANGE', 'OWED_TAKEN_UP',
         ARRAY[p_scope_id], p_session_id, p_epoch
   WHERE cognition_private.consolidation_owed_open_v1(p_user_id, cognition_private.consolidation_work_responsibility_v1(p_scope_kind), p_scope_id);
  RETURN QUERY SELECT 'ENQUEUED'::text, v_id;$e$)));

-- 6d. Leaving HELD (0235's operator act; nothing else moves a responsibility out of HELD) resumes what HELD displaced:
--     every scope still owed (an unsettled CONSOLIDATION_OWED record) that may still be processed lawfully - the same
--     consent epoch, no withdrawal, the conversation neither gone nor deleted (0258's owed_work_void_v1), analysis
--     permitted now, the topic not deleted - is queued again, oldest first, at most 200 per release (a TOPIC, an ITEM,
--     a reconciliation item; an EPISODE is offered again by its conversation's next commit, 0271). A reconciliation
--     item is queued again only while it is still OPEN. Runs in the operator's transaction, under the person's lock the
--     mode change holds exclusively. What is not resumed stays in the owed list (0241), never dropped.
CREATE FUNCTION cognition_private.resume_owed_consolidation_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_d cognition_private.decision_records;
  v_scope uuid;
  v_last uuid;
BEGIN
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = NEW.user_id;
  IF NOT FOUND OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN RETURN NULL; END IF;
  FOR v_d IN
    SELECT d.* FROM cognition_private.decision_records d
     WHERE d.user_id = NEW.user_id AND d.responsibility = NEW.responsibility AND d.decision_kind = 'CONSOLIDATION_OWED' AND d.outcome = 'HELD_OWED'
       AND cognition_private.owed_unsettled_v1(d) AND NOT cognition_private.owed_work_void_v1(d)
     ORDER BY d.recorded_at, d.id LIMIT 200
  LOOP
    v_scope := v_d.subject_ids[1];
    v_last := v_d.subject_ids[2];
    CONTINUE WHEN NOT cognition_private.consolidation_owed_open_v1(NEW.user_id, NEW.responsibility, v_scope)   -- settled by an earlier turn of this loop
      OR EXISTS (SELECT 1 FROM cognition_private.consolidation_work w
                  WHERE w.user_id = NEW.user_id AND w.scope_id = v_scope AND w.state IN ('PENDING', 'CLAIMED'));
    IF NEW.responsibility = 'RECONCILIATION' THEN
      IF EXISTS (SELECT 1 FROM cognition_private.reconciliation_items i WHERE i.id = v_scope AND i.user_id = NEW.user_id AND i.state = 'OPEN'
                    AND NOT cognition_private.subject_barred_v1(NEW.user_id, 'SESSION', i.session_id)) THEN
        PERFORM cognition_private.enqueue_consolidation_work_v1(NEW.user_id, (SELECT i.session_id FROM cognition_private.reconciliation_items i WHERE i.id = v_scope),
          'RECONCILIATION', v_scope, 'DISAGREEMENT', '{}', NULL, NULL, NEW.mode, v_head.epoch);
      END IF;
    ELSIF v_last IS NOT NULL THEN
      -- An EPISODE (its record names the scope and the last turn): its bounds are the conversation's own derivation, and
      -- a closed episode is offered again after every later commit of its conversation (0271) - taken up there.
      NULL;
    ELSIF EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = v_scope AND t.user_id = NEW.user_id) THEN
      IF NOT cognition_private.subject_barred_v1(NEW.user_id, 'THREAD', v_scope) THEN
        PERFORM cognition_private.enqueue_consolidation_work_v1(NEW.user_id, v_d.session_id, 'TOPIC', v_scope, 'OWED', '{}', NULL, NULL, NEW.mode, v_head.epoch);
      END IF;
    ELSIF EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.id = v_scope AND t.user_id = NEW.user_id) THEN
      PERFORM cognition_private.enqueue_consolidation_work_v1(NEW.user_id, v_d.session_id, 'ITEM', v_scope, 'OWED', '{}', NULL, NULL, NEW.mode, v_head.epoch);
    END IF;
  END LOOP;
  RETURN NULL;
END$$;
CREATE TRIGGER cognition_activation_modes_resume_owed_consolidation AFTER UPDATE OF mode ON cognition_private.activation_modes
    FOR EACH ROW WHEN (OLD.mode = 'HELD' AND NEW.mode IN ('SHADOW', 'ACTIVE') AND NEW.responsibility IN ('CONSOLIDATION', 'RECONCILIATION'))
    EXECUTE FUNCTION cognition_private.resume_owed_consolidation_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 6b. A LATER REVISION NEVER MAKES AN EARLIER BATCH INCOMPLETE: a committed batch is judged on what it committed
-- ---------------------------------------------------------------------------------------------------------------------
-- THE DEFECT (found by the ACTIVE end-to-end run; present since 0253 for a plain re-attribution, reached at once by a
-- detach). public.conversation_full_semantic_batch_state_v1 re-derives each unit's effective Live Focus and compares it
-- with the recorded transition. Since 0253 that derivation reads the CURRENT projection of the revision ledger
-- (projected_unit_results_v1 / projected_focus_bindings_v1 with no view). A re-attribution recorded AFTER the batch was
-- committed therefore changed the derivation of an EARLIER unit; it no longer matched the transition the batch recorded;
-- the batch answered PARTIAL, and every later commit of that conversation was refused (INCOMPLETE_PRIOR_SEMANTIC_HISTORY).
--
-- THE FIX, at the check, not at the readers. The completeness of a committed batch is judged first on what it COMMITTED:
-- the same derivation over the committed rows themselves (public.conversation_thread_semantic_unit_results and
-- public.conversation_thread_focus_bindings, which no revision ever rewrites) against the recorded transition. Only if
-- that does not answer COMPLETE is the 0253 judgment (the current projection) asked, unchanged - so no batch that
-- answered COMPLETE before answers anything else now, and a person without revisions (every LEGACY person) gets the
-- identical answer from the identical rows. Nothing committed is rewritten. The readers that show CURRENT understanding,
-- and the derivation a NEW unit is validated with at its own commit, keep reading the projection: neither function is
-- edited.
--
-- The two as-committed functions are GENERATED from the live definitions by counted exact-text replacement (no body is
-- restated): the derivation with its two projected reads replaced by the committed tables, and the check with its one
-- derivation call replaced by that one.
DO $committed$
DECLARE
  v_def text;
  v_pair text[];
  v_found integer;
BEGIN
  v_def := pg_catalog.pg_get_functiondef('public.derive_conversation_effective_live_focus_v1(public.conversation_units)'::regprocedure);
  FOREACH v_pair SLICE 1 IN ARRAY ARRAY[
    ['CREATE OR REPLACE FUNCTION public.derive_conversation_effective_live_focus_v1(', 'CREATE FUNCTION cognition_private.committed_effective_live_focus_v1('],
    ['FROM cognition_private.projected_unit_results_v1(NULL, NULL) r WHERE', 'FROM public.conversation_thread_semantic_unit_results r WHERE'],
    ['FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b', 'FROM public.conversation_thread_focus_bindings b']]
  LOOP
    v_found := (length(v_def) - length(replace(v_def, v_pair[1], ''))) / length(v_pair[1]);
    IF v_found <> 1 THEN
      RAISE EXCEPTION 'ISR-01 0272: the Live Focus derivation carries % occurrence(s) of a declared replacement, expected 1 (%)', v_found, v_pair[1];
    END IF;
    v_def := replace(v_def, v_pair[1], v_pair[2]);
  END LOOP;
  IF v_def LIKE '%projected_%' THEN
    RAISE EXCEPTION 'ISR-01 0272: the as-committed Live Focus derivation still reads a projection';
  END IF;
  EXECUTE v_def;

  v_def := pg_catalog.pg_get_functiondef('public.conversation_full_semantic_batch_state_v1(uuid,uuid,uuid,uuid)'::regprocedure);
  FOREACH v_pair SLICE 1 IN ARRAY ARRAY[
    ['CREATE OR REPLACE FUNCTION public.conversation_full_semantic_batch_state_v1(', 'CREATE FUNCTION cognition_private.full_semantic_batch_state_as_committed_v1('],
    ['FROM public.derive_conversation_effective_live_focus_v1(cu);', 'FROM cognition_private.committed_effective_live_focus_v1(cu);']]
  LOOP
    v_found := (length(v_def) - length(replace(v_def, v_pair[1], ''))) / length(v_pair[1]);
    IF v_found <> 1 THEN
      RAISE EXCEPTION 'ISR-01 0272: the full-chain batch state carries % occurrence(s) of a declared replacement, expected 1 (%)', v_found, v_pair[1];
    END IF;
    v_def := replace(v_def, v_pair[1], v_pair[2]);
  END LOOP;
  EXECUTE v_def;
END
$committed$;

COMMENT ON FUNCTION cognition_private.committed_effective_live_focus_v1(public.conversation_units) IS
  'ISR-01 0272: the effective Live Focus of a committed unit derived from the committed rows themselves (no revision projected). Generated from public.derive_conversation_effective_live_focus_v1; read only by the as-committed batch state.';
COMMENT ON FUNCTION cognition_private.full_semantic_batch_state_as_committed_v1(uuid, uuid, uuid, uuid) IS
  'ISR-01 0272: the full-chain batch state judged on what the batch committed. Generated from public.conversation_full_semantic_batch_state_v1; asked first by it.';

SELECT pg_temp.isr01_0272_edit('public.conversation_full_semantic_batch_state_v1(uuid,uuid,uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  base_state := public.conversation_thread_semantic_batch_state_v1(p_session_id, p_user_id, p_source_turn_id, p_batch_id);$e$,
    'to', $e$  -- ISR-01 (0272): a committed batch is judged first on what it committed; a later revision never makes it incomplete.
  IF cognition_private.full_semantic_batch_state_as_committed_v1(p_session_id, p_user_id, p_source_turn_id, p_batch_id) = 'COMPLETE' THEN
    RETURN 'COMPLETE';
  END IF;
  base_state := public.conversation_thread_semantic_batch_state_v1(p_session_id, p_user_id, p_source_turn_id, p_batch_id);$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6c. MEMORY CAPTURE KEEPS ITS PRESENT WRITER UNDER CONSOLIDATION = ACTIVE (it is retired only after stage 4)
-- ---------------------------------------------------------------------------------------------------------------------
-- THE DEFECT (found by the ACTIVE end-to-end run). 0258 (B-6.2) mapped the present Memory capture's five relations
-- (public.memories, memory_subject_attributions, memory_retrieval_terms, memory_person_labels, memory_compound_coverages)
-- to CONSOLIDATION, so that HELD stops it - right for HELD. But 0252's stop also stops a mapped writer under ACTIVE, and
-- 0271 exempted only RECONCILIATION. Stage 2's consolidation writes topic names, gists, relations and unit attributions
-- only (revisions and statements); it writes no Memory. A person ACTIVE for CONSOLIDATION therefore formed no Memories at
-- all (and, downstream, no Readings). The contract retires the present Memory capture only when stage 4 replaces it
-- (0252's header; §7.1 WP4.1).
--
-- THE FIX: the ACTIVE stop exempts CONSOLIDATION as it exempts RECONCILIATION - one counted edit in each of the stop's two
-- definitions. HELD still stops Memory capture and owes it (0252 / 0258 unchanged). The exemption is per responsibility
-- because EVERY relation 0258 maps to CONSOLIDATION is a row of the present Memory capture (the five above, read from the
-- map itself and checked by the deploy guard); none is something Stage 2's consolidation replaces. LEGACY and SHADOW were
-- never stopped. The present Memory writer and the consolidation cannot write the same knowledge: the first writes
-- public.memories and its four companion tables, the second writes cognition_private revisions / statements of topics.
SELECT pg_temp.isr01_0272_edit(f, jsonb_build_array(jsonb_build_object('count', 1,
    'from', $e$AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility <> 'RECONCILIATION'))$e$,
    'to', $e$AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility NOT IN ('RECONCILIATION', 'CONSOLIDATION')))$e$)))
  FROM unnest(ARRAY['cognition_private.legacy_writer_stopped_v1(uuid,text)'::regprocedure,
                    'cognition_private.legacy_stopped_responsibilities_v1(uuid)'::regprocedure]) f;

DROP FUNCTION pg_temp.isr01_0272_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Privileges
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
             AND p.proname IN ('interpretation_identity_v1', 'guard_interpretation_identity_v1', 'hearing_span_summary_v1', 'record_grounded_revision_v1',
                               'consolidation_owed_open_v1', 'resume_owed_consolidation_v1',
                               'committed_effective_live_focus_v1', 'full_semantic_batch_state_as_committed_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
             AND p.proname IN ('server_preview_unit_hearing_v1', 'server_record_grounded_revision_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Deploy guard
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  IF (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('server_preview_unit_hearing_v1', 'server_record_grounded_revision_v1')
        AND p.prosecdef AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""']
        AND has_function_privilege('service_role', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND NOT EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0)) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0272: a public function of this migration is not a postgres-owned definer for the server channel only';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0272: an application role executes a cognition_private internal';
  END IF;
  -- Every edited writer keeps its definer identity and its grants (CREATE OR REPLACE keeps both; asserted, not assumed).
  IF (SELECT count(*) FROM pg_proc p WHERE p.oid IN ('public.server_record_understanding_revision_v1(uuid,jsonb)'::regprocedure,
          'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'::regprocedure, 'public.server_enqueue_consolidation_v1(uuid,jsonb)'::regprocedure,
          'public.server_claim_consolidation_work_v1(uuid)'::regprocedure)
        AND p.prosecdef AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""']
        AND has_function_privilege('service_role', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')) <> 4 THEN
    RAISE EXCEPTION 'ISR-01 0272: an edited server function lost its definer identity or its grants';
  END IF;
  -- 1. The identity guard on the five tables of the frozen chain.
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgfoid = (SELECT p.oid FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace AND p.proname = 'guard_interpretation_identity_v1')
        AND t.tgrelid IN ('public.conversation_focus_commit_batches'::regclass, 'public.conversation_thread_commit_batches'::regclass,
                          'public.conversation_thread_semantic_commit_batches'::regclass, 'public.conversation_thread_semantic_names'::regclass,
                          'public.conversation_thread_semantic_relations'::regclass)) <> 5 THEN
    RAISE EXCEPTION 'ISR-01 0272: the interpretation identity guard is not on the five provenance tables';
  END IF;
  -- 2. One computation of the hearing rule.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.summarise_unit_hearing_v1(public.conversation_units,cognition_private.heard_word_maps)'::regprocedure);
  IF v_src NOT LIKE '%p_map.text_sha256 <> p_unit.source_content_sha256%''UNIT_HEARING_V1''%cognition_private.hearing_span_summary_v1(p_map, p_unit.source_span_start, p_unit.source_span_end)%ON CONFLICT (unit_id) DO NOTHING%'
     OR v_src LIKE '%unnest(%' THEN
    RAISE EXCEPTION 'ISR-01 0272: the committed hearing summary does not use the shared computation';
  END IF;
  -- 3. The detached re-attribution: the column, its CHECK, the validation, the writer, the two projections.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid = 'cognition_private.understanding_revisions'::regclass
                   AND c.conname = 'cognition_understanding_revisions_detached_check' AND c.convalidated)
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.validate_understanding_revision_v1()'::regprocedure)
          NOT LIKE '%REVISION_BASIS_STALE%REVISION_DETACH_NOT_ATTRIBUTED%REVISION_ANCHOR_WITHOUT_POSITION%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_record_understanding_revision_v1(uuid,jsonb)'::regprocedure)
          NOT LIKE '%''detached''%ISR-01 (0258, B-6.4)%reasoning_effort, detached)%COALESCE(p_revision -> ''detached'' = ''true''::jsonb, false));%SQLSTATE ''PT409''%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.projected_unit_results_v1(uuid,integer)'::regprocedure)
          NOT LIKE '%CASE WHEN r.detached THEN NULL ELSE r.thread_id END%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.understanding_attribution_at_v1(uuid,text,uuid,uuid,integer)'::regprocedure)
          NOT LIKE '%CASE WHEN r.detached THEN NULL ELSE r.thread_id END%revision_known_at_v1%revision_readable_v1%' THEN
    RAISE EXCEPTION 'ISR-01 0272: the detached re-attribution is not written, validated and projected as declared';
  END IF;
  -- The unit-results relation stays inlinable (0253: LANGUAGE sql, STABLE, no SET, not a definer).
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'cognition_private.projected_unit_results_v1(uuid,integer)'::regprocedure
              AND (p.prosecdef OR p.proconfig IS NOT NULL OR p.provolatile <> 's' OR p.prolang <> (SELECT l.oid FROM pg_language l WHERE l.lanname = 'sql'))) THEN
    RAISE EXCEPTION 'ISR-01 0272: the unit-results relation is no longer inlinable';
  END IF;
  -- 5. The decision: 0271's rule kept, the complete rule and the grounded element added.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'::regprocedure);
  IF v_src NOT LIKE '%v_plain := %lock_person_v1(p_user_id, false)%WHERE r ->> ''kind'' = ''REATTRIBUTION''%ISR-01 (0272, A1-L4 complete)%v_version <> v_item.basis_identity_version%SET state = ''STILL_OPEN'', reason_code = ''STALE''%record_grounded_revision_v1(%RECONCILIATION_REVISION_NOT_APPLIED%' THEN
    RAISE EXCEPTION 'ISR-01 0272: the reconciliation decision is not the declared one';
  END IF;
  -- 6. Owed once; settled when taken up; resumed when HELD is left.
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_enqueue_consolidation_v1(uuid,jsonb)'::regprocedure)
       NOT LIKE '%WHERE NOT cognition_private.consolidation_owed_open_v1(p_user_id, ''CONSOLIDATION'', v_scope)%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_claim_consolidation_work_v1(uuid)'::regprocedure)
       NOT LIKE '%WHERE NOT cognition_private.consolidation_owed_open_v1(v_w.user_id, v_resp, v_w.scope_id)%FAILED_OWED%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace AND p.proname = 'enqueue_consolidation_work_v1')
       NOT LIKE '%''MERGED''%OWED_TAKEN_UP%''ENQUEUED''%'
     OR (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgrelid = 'cognition_private.activation_modes'::regclass
           AND t.tgname = 'cognition_activation_modes_resume_owed_consolidation') <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0272: owed consolidation work is not recorded once, settled and resumed as declared';
  END IF;
  -- 6b. A committed batch is judged first on what it committed; the as-committed pair reads no projection and is no
  --     application role's; the derivation a new unit is validated with still reads the projection (0253, unedited).
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.conversation_full_semantic_batch_state_v1(uuid,uuid,uuid,uuid)'::regprocedure)
       NOT LIKE '%full_semantic_batch_state_as_committed_v1(p_session_id, p_user_id, p_source_turn_id, p_batch_id) = ''COMPLETE''%RETURN ''COMPLETE''%base_state := public.conversation_thread_semantic_batch_state_v1(%public.derive_conversation_effective_live_focus_v1(cu)%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.full_semantic_batch_state_as_committed_v1(uuid,uuid,uuid,uuid)'::regprocedure)
       NOT LIKE '%cognition_private.committed_effective_live_focus_v1(cu)%'
     OR EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN ('cognition_private.full_semantic_batch_state_as_committed_v1(uuid,uuid,uuid,uuid)'::regprocedure,
                                                         'cognition_private.committed_effective_live_focus_v1(public.conversation_units)'::regprocedure)
                 AND (p.prosrc LIKE '%projected_%' OR p.prosrc LIKE '%derive_conversation_effective_live_focus_v1%' OR p.provolatile <> 's'
                      OR has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
                      OR has_function_privilege('service_role', p.oid, 'EXECUTE')))
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.derive_conversation_effective_live_focus_v1(public.conversation_units)'::regprocedure)
       NOT LIKE '%projected_unit_results_v1(NULL, NULL)%projected_focus_bindings_v1(NULL, NULL)%' THEN
    RAISE EXCEPTION 'ISR-01 0272: a committed batch is not judged on what it committed as declared';
  END IF;
  -- 6c. The ACTIVE stop exempts CONSOLIDATION in both definitions; what the map gives CONSOLIDATION is the present Memory
  --     capture's five relations and nothing else (the reason the exemption is per responsibility).
  IF (SELECT count(*) FROM pg_proc p WHERE p.oid IN ('cognition_private.legacy_writer_stopped_v1(uuid,text)'::regprocedure,
                                                      'cognition_private.legacy_stopped_responsibilities_v1(uuid)'::regprocedure)
         AND p.prosrc LIKE '%(m.mode = ''HELD'' OR (m.mode = ''ACTIVE'' AND m.responsibility NOT IN (''RECONCILIATION'', ''CONSOLIDATION'')))%') <> 2
     OR EXISTS (SELECT 1 FROM unnest(ARRAY['public.memories', 'public.memory_subject_attributions', 'public.memory_retrieval_terms',
                                           'public.memory_person_labels', 'public.memory_compound_coverages']) r
                 WHERE cognition_private.legacy_writer_responsibility_v1(r) IS DISTINCT FROM 'CONSOLIDATION')
     OR EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                 WHERE c.relkind IN ('r', 'p') AND n.nspname IN ('public', 'voice_private', 'cognition_private')
                   AND cognition_private.legacy_writer_responsibility_v1(n.nspname || '.' || c.relname) = 'CONSOLIDATION'
                   AND n.nspname || '.' || c.relname NOT IN ('public.memories', 'public.memory_subject_attributions', 'public.memory_retrieval_terms',
                                                             'public.memory_person_labels', 'public.memory_compound_coverages')) THEN
    RAISE EXCEPTION 'ISR-01 0272: the present Memory capture is not exempt from the ACTIVE stop as declared';
  END IF;
  -- Nothing is activated by this migration.
  IF EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r WHERE r.detached) THEN
    RAISE EXCEPTION 'ISR-01 0272: a detached revision exists before any writer could record one';
  END IF;
END$$;
