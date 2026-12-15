-- =====================================================================================================================
-- 0247 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.0: the PERSON'S OWN DELETION of a topic, a Reading and a
--        conversation (the deletion surfaces of the Stage 1 completion scope), with the Product Owner's DEC-05 (knowledge
--        derived from a deleted conversation), DEC-06 (bookkeeping never rebuilds deleted knowledge) and DEC-11 (no gap
--        between confirming a deletion and preventing use, derived knowledge included).
--
-- Authority: the ISR-01 Phase C implementation contract v1 §4.4 (rows 1 and 2), §4.5, §4.6 steps 1-4 and 8, §4.7, §9.6;
-- the approval annex v1 §4 (immediate knowledge exclusion); the Stage 1 completion decisions DEC-05, DEC-06, DEC-11 (binding
-- over the contract). 0235 installed the person's suppression command, 0236 the fences, 0237 the governed erasure and its
-- lineage closure, 0238 the evidence items, 0244 the Memory FORGET's command. Nothing person-facing could delete a topic,
-- a Reading or a conversation (contract §4.1).
--
-- 1. THE PERSON'S COMMAND public.server_delete_my_cognitive_subject_v1(person, command, kind, id), kind THREAD | READING |
--    SESSION, in ONE transaction:
--      a. the person's lock FIRST (0236's order: the advisory lock, then the head; nothing else is locked - every read of a
--         data row below is a plain MVCC read that takes no row lock);
--      b. idempotence: the subject's mark already recorded by this command answers DELETED again; by another command, or the
--         subject already barred as part of another deletion's closure, ALREADY_DELETED;
--      c. default-deny: the subject must be the person's own row; otherwise NOT_FOUND (another person's id and an unknown id
--         are the same answer: no existence leak);
--      d. the 0235 suppression command (the mark, the EPOCH advanced: every in-flight analysis of the person meets the write
--         fence and is discarded) - whose 0237 trigger opens the OWNER_DELETION erasure run in the same transaction;
--      e. the run's LINEAGE CLOSURE is computed NOW (0237's expand_erasure_v1, unchanged, under the same lock) and the run
--         is EXPANDED: from this commit every derived item the erasure will remove (the topics established in a deleted
--         conversation, its Memories, the Readings resting only on it, originated topics, ...) is barred on every read and
--         write (section 2). Physical erasure follows by the CognitiveErasureWorker; prevention never waits for it (DEC-04,
--         DEC-11).
--    Outcomes: DELETED | ALREADY_DELETED | NOT_FOUND | COMMAND_CONFLICT. A contended person lock waits at most 2 s and fails
--    whole (55P03, nothing recorded): the client retries with the same command.
-- 2. THE CLOSURE BARS AT ONCE (DEC-11 "including derived knowledge"). cognition_private.subject_barred_v1 and barred_ids_v1
--    - through which every read filter (0236, 0242, 0243) and the write fence decide - also answer "barred" for an id in the
--    closure of an EXPANDED or finished OWNER_DELETION run (kinds THREAD, READING, MEMORY, EMERGING_FOCUS; READING_KEPT -
--    a Reading kept because independent support remains - is NOT barred). Two declared, counted edits. A consent erasure's
--    closure is not consulted (its knowledge is already unusable by the consent state). An erased id never returns (0237's
--    resurrection guard), so a closure id is barred for ever.
-- 3. DEC-05 - CONVERSATION DELETION AND KNOWLEDGE THAT RESTS ON OTHER EVIDENCE. Applied with the existing rules only:
--    a. 0238 EVIDENCE ITEMS. An item tied to the deleted conversation ONLY by references to its units (its subject is not
--       in the closure, it was not begun in the conversation) and citing at least one unit outside it is NOT erased whole:
--       its references to the deleted conversation are removed (and, transitively, every CONFIRMED reference whose
--       confirmed reference is gone: a confirmation of deleted words is not independent evidence), then the item is
--       RE-EVALUATED by 0238's own rule cognition_private.evidence_item_refusal_v1 (A1-G2 / A1-G3 / CA-06) plus "valid,
--       undeleted": at least one remaining person-owned supporting reference on a unit neither suppressed nor in a barred
--       conversation. Supported: KEPT (decision record EVIDENCE_ITEM_REEVALUATION APPLIED / KEPT_ON_INDEPENDENT_EVIDENCE);
--       otherwise ERASED whole (REJECTED / the refusal code). Everything else follows 0238 (erased whole). One declared,
--       counted edit of the live erasure_step_v1 step 1, before 0238's whole-item erasure.
--    b. READINGS. 0237's multi-source rule already keeps a Reading whose support remains outside the closure (READING_KEPT)
--       and erases its link rows to the erased subjects. DEC-05 adds the re-evaluation: after the conversation's Memories
--       are erased (step 7), each kept Reading gets an exact-version Confidence evaluation by the EXISTING confidence core
--       public.background_create_confidence_evaluation_v1 (canonical eligible evidence only: the erased Memories are no
--       longer part of it). Once per Reading and run; a refusal by the write fence (e.g. analysis paused) records the
--       refusal and erases nothing more. Its reliance (0151 hypothesis_evidence_change_core_v1) reads the erased links as
--       not current, unchanged. One declared, counted edit of step 7.
--    c. TOPICS AND MEMORIES FORMED IN THE DELETED CONVERSATION rest on it: a topic's establishment is anchored on the
--       conversation's unit (RESTRICT foreign keys of 0070 / 0071) and a Memory is the person's statement in it. They are
--       erased with it, as 0237 decides; keeping a topic established there would need its re-establishment on other evidence
--       (§4.6 step 3 regeneration, not part of stage 1) - reported to the Product Owner, not filled here.
-- 4. DEC-06. Nothing here rebuilds anything from bookkeeping: decision records, erasure records, epochs and the closure
--    itself are ids only; a re-insert of an erased id is refused by 0237's resurrection guard and a write naming a closure
--    item by the write fence (section 2). Proven by the verifier.
-- 5. THE OWNER'S VIEW OF CONVERSATIONS. The conversation catalog (list_conversation_sessions_v1, 0197) omits a deleted
--    conversation from the command's commit (one declared, counted edit); the API's resume / history / new-turn paths ask
--    server_cognition_suppression_filter_v1 (0236) for the one conversation they open.
-- 6. REPLAY (§4.7, §9.6). This migration edits no Replay reader and no recording: the command only marks and queues. A
--    conversation that a recording or a Replay holds ends BLOCKED with that residue named (0237); withdrawing / rebuilding a
--    Replay version and erasing recordings is the recording-deletion work package's (s1f).
-- No new table: every row written here is a cognition_private row already registered for account erasure.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0247_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0247: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE CLOSURE BARS AT ONCE
-- ---------------------------------------------------------------------------------------------------------------------
-- Whether an id is in the closure of an expanded (or finished) owner deletion of this person, for one mark kind.
CREATE FUNCTION cognition_private.in_deletion_closure_v1(p_user_id uuid, p_kind text, p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')
     AND EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
                   JOIN cognition_private.erasure_runs r ON r.id = s.run_id AND r.origin = 'OWNER_DELETION'
                  WHERE s.id = p_id AND s.kind = p_kind AND s.user_id = p_user_id)
$$;

SELECT pg_temp.isr01_0247_edit('cognition_private.subject_barred_v1(uuid,text,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$WHERE m.user_id = p_user_id AND m.subject_kind = p_kind AND m.subject_id = p_subject_id)$e$,
    'to', $e$WHERE m.user_id = p_user_id AND m.subject_kind = p_kind AND m.subject_id = p_subject_id)
      -- ISR-01 (0247): an item in an owner deletion's lineage closure is barred from the command's commit (DEC-11).
      OR cognition_private.in_deletion_closure_v1(p_user_id, p_kind, p_subject_id)$e$)));

SELECT pg_temp.isr01_0247_edit('cognition_private.barred_ids_v1(uuid,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$     WHERE p_kind = 'READING' AND m.user_id = p_user_id AND m.subject_kind = 'SESSION') x$e$,
    'to', $e$     WHERE p_kind = 'READING' AND m.user_id = p_user_id AND m.subject_kind = 'SESSION'
    UNION ALL
    -- ISR-01 (0247): the items of the person's owner deletions' lineage closures (DEC-11).
    SELECT s.id FROM cognition_private.erasure_run_subjects s
      JOIN cognition_private.erasure_runs r ON r.id = s.run_id AND r.origin = 'OWNER_DELETION'
     WHERE s.user_id = p_user_id AND s.kind = p_kind AND p_kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')) x$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3a. DEC-05: THE EVIDENCE ITEMS RESTING ALSO ON OTHER EVIDENCE ARE RE-EVALUATED, NOT ERASED WHOLE
-- ---------------------------------------------------------------------------------------------------------------------
-- The candidates of a conversation deletion's run: tied to the erased conversations only by references to their units.
CREATE FUNCTION cognition_private.erasure_reevaluation_candidates_v1(p_run uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH r AS (SELECT x.* FROM cognition_private.erasure_runs x
              WHERE x.id = p_run AND x.origin = 'OWNER_DELETION' AND x.subject_kind = 'SESSION'),
       s AS (SELECT x.kind, x.id FROM cognition_private.erasure_run_subjects x WHERE x.run_id = p_run),
       sl AS (SELECT s.id FROM s WHERE s.kind = 'SESSION_LAYERS')
  SELECT i.id FROM cognition_private.evidence_items i JOIN r ON r.user_id = i.user_id
   WHERE EXISTS (SELECT 1 FROM cognition_private.evidence_references e JOIN public.conversation_units cu ON cu.id = e.cu_id
                  WHERE e.item_id = i.id AND cu.session_id IN (SELECT sl.id FROM sl))
     AND EXISTS (SELECT 1 FROM cognition_private.evidence_references e JOIN public.conversation_units cu ON cu.id = e.cu_id
                  WHERE e.item_id = i.id AND cu.session_id NOT IN (SELECT sl.id FROM sl))
     AND (i.subject_id IS NULL OR i.subject_id NOT IN (SELECT s.id FROM s WHERE s.kind IN
            ('THREAD', 'READING', 'MEMORY', 'INFORMATION_GAP', 'EMERGING_FOCUS', 'SESSION_LAYERS')))
     AND (i.session_id IS NULL OR i.session_id NOT IN (SELECT sl.id FROM sl))
     AND NOT EXISTS (SELECT 1 FROM public.conversation_units cu WHERE cu.id = i.source_cu_id AND cu.session_id IN (SELECT sl.id FROM sl))
$$;

-- Removes the deleted conversation's references of each candidate and re-evaluates it by 0238's rule; erases what no
-- longer stands. Runs inside 0237's gate (guard_append_only_v1 yields there). Returns the rows removed.
CREATE FUNCTION cognition_private.erasure_reevaluate_evidence_items_v1(p_run cognition_private.erasure_runs) RETURNS bigint
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_sl uuid[] := cognition_private.erasure_ids_v1(p_run.id, 'SESSION_LAYERS');
  v_item uuid;
  v_refusal text;
  v_n bigint := 0;
  k bigint;
BEGIN
  FOR v_item IN SELECT c FROM cognition_private.erasure_reevaluation_candidates_v1(p_run.id) c ORDER BY c LOOP
    DELETE FROM cognition_private.evidence_references e USING public.conversation_units cu
     WHERE e.item_id = v_item AND cu.id = e.cu_id AND cu.session_id = ANY (v_sl);
    GET DIAGNOSTICS k = ROW_COUNT; v_n := v_n + k;
    LOOP  -- a confirmation of words that are gone confirms nothing (transitively)
      DELETE FROM cognition_private.evidence_references e
       WHERE e.item_id = v_item AND e.owner = 'CONFIRMED'
         AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references t
                          WHERE t.item_id = e.item_id AND t.reference_ordinal = e.confirms_ordinal);
      GET DIAGNOSTICS k = ROW_COUNT; v_n := v_n + k;
      EXIT WHEN k = 0;
    END LOOP;
    v_refusal := cognition_private.evidence_item_refusal_v1(v_item);
    IF v_refusal IS NULL AND NOT EXISTS (
         SELECT 1 FROM cognition_private.evidence_references e JOIN public.conversation_units cu ON cu.id = e.cu_id
          WHERE e.item_id = v_item AND cognition_private.evidence_owner_supports_v1(e.owner)
            AND NOT cognition_private.subject_barred_v1(p_run.user_id, 'UNIT', cu.id)
            AND NOT cognition_private.subject_barred_v1(p_run.user_id, 'SESSION', cu.session_id)) THEN
      v_refusal := 'EVIDENCE_REMAINING_SUPPORT_BARRED';
    END IF;
    IF v_refusal IS NOT NULL THEN
      v_n := v_n + cognition_private.erase_where_v1('cognition_private.evidence_items', format('id = %L::uuid', v_item));
    END IF;
    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids)
    VALUES (p_run.user_id, 'ERASURE', 'ACTIVE', 'EVIDENCE_ITEM_REEVALUATION',
            CASE WHEN v_refusal IS NULL THEN 'APPLIED' ELSE 'REJECTED' END,
            coalesce(v_refusal, 'KEPT_ON_INDEPENDENT_EVIDENCE'), ARRAY[v_item, p_run.id]);
  END LOOP;
  RETURN v_n;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3b. DEC-05: THE KEPT READINGS ARE RE-EVALUATED BY THE EXISTING CONFIDENCE CORE
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.erasure_reevaluate_kept_readings_v1(p_run cognition_private.erasure_runs) RETURNS bigint
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  h record;
  v_n bigint := 0;
  v_msg text;
  v_detail text;
BEGIN
  IF p_run.origin <> 'OWNER_DELETION' OR p_run.subject_kind IS DISTINCT FROM 'SESSION' THEN RETURN 0; END IF;
  FOR h IN SELECT x.id, x.version FROM public.hypotheses x
            WHERE x.user_id = p_run.user_id AND x.id = ANY (cognition_private.erasure_ids_v1(p_run.id, 'READING_KEPT'))
              AND NOT EXISTS (SELECT 1 FROM cognition_private.decision_records d
                               WHERE d.user_id = p_run.user_id AND d.decision_kind = 'READING_REEVALUATION'
                                 AND d.subject_ids = ARRAY[x.id, p_run.id])
            ORDER BY x.id LOOP
    BEGIN
      PERFORM 1 FROM public.background_create_confidence_evaluation_v1(p_run.user_id, gen_random_uuid(), h.id, h.version);
      INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids)
      VALUES (p_run.user_id, 'ERASURE', 'ACTIVE', 'READING_REEVALUATION', 'APPLIED', 'CONFIDENCE_REEVALUATED', ARRAY[h.id, p_run.id]);
      v_n := v_n + 1;
    EXCEPTION WHEN SQLSTATE '55000' THEN
      GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT, v_detail = PG_EXCEPTION_DETAIL;
      IF v_msg <> 'COGNITION_KNOWLEDGE_DISCARDED' THEN RAISE; END IF;
      INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids)
      VALUES (p_run.user_id, 'ERASURE', 'ACTIVE', 'READING_REEVALUATION',
              CASE WHEN v_detail = 'DISCARD_SUPPRESSED' THEN 'DISCARDED_SUPPRESSED' ELSE 'SKIPPED_NOT_PERMITTED' END,
              CASE WHEN v_detail ~ '^[A-Z][A-Z0-9_]{2,63}$' THEN v_detail ELSE 'COGNITION_KNOWLEDGE_DISCARDED' END, ARRAY[h.id, p_run.id]);
    END;
  END LOOP;
  RETURN v_n;
END$$;

-- The counted edits of the live erasure_step_v1 (0237 as edited by 0238 / 0239 / 0240 / 0242 / 0243 / 0246): step 1 re-evaluates
-- before 0238's whole-item erasure; step 7 re-evaluates the kept Readings after the Memories are erased.
SELECT pg_temp.isr01_0247_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    -- ISR-01 (0238): the evidence items derived from the erased subjects, whole, with their references.
$e$,
    'to', $e$    -- ISR-01 (0247) DEC-05: an item also resting on other, valid evidence loses the deleted references and is re-evaluated.
    k := cognition_private.erasure_reevaluate_evidence_items_v1(p_run);
    -- ISR-01 (0238): the evidence items derived from the erased subjects, whole, with their references.
$e$),
  jsonb_build_object('count', 1,
    'from', $e$    -- ISR-01 (0242): the understanding revisions resting on the erased subjects$e$,
    'to', $e$    n := n + k;  -- ISR-01 (0247): the re-evaluated items (0238's whole-item erasure above stays byte-identical)
    -- ISR-01 (0242): the understanding revisions resting on the erased subjects$e$),
  jsonb_build_object('count', 1,
    'from', $e$    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  WHEN 8 THEN$e$,
    'to', $e$    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
    -- ISR-01 (0247) DEC-05: the Readings kept on independent support, re-evaluated by the existing confidence core.
    PERFORM cognition_private.erasure_reevaluate_kept_readings_v1(p_run);
  WHEN 8 THEN$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE CONVERSATION CATALOG OMITS A DELETED CONVERSATION
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0247_edit('public.list_conversation_sessions_v1(integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$     WHERE s.user_id = u
     ORDER BY coalesce(a.last_turn_at, s.created_at) DESC, s.id DESC$e$,
    'to', $e$     WHERE s.user_id = u
       AND NOT cognition_private.subject_barred_v1(u, 'SESSION', s.id)  -- ISR-01 (0247): a deleted conversation is gone at once
     ORDER BY coalesce(a.last_turn_at, s.created_at) DESC, s.id DESC$e$)));

DROP FUNCTION pg_temp.isr01_0247_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE PERSON'S COMMAND
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_delete_my_cognitive_subject_v1(p_user_id uuid, p_command_id uuid, p_subject_kind text, p_subject_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' SET lock_timeout = '2s' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_mark cognition_private.suppression_marks;
  v_run cognition_private.erasure_runs;
  v_suppressed text;
  v_residue text[];
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL OR p_subject_id IS NULL
     OR p_subject_kind IS NULL OR p_subject_kind NOT IN ('THREAD', 'READING', 'SESSION') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- a. The person's lock FIRST (0236's order); nothing below takes a row lock on a data row.
  v_head := cognition_private.lock_person_v1(p_user_id, true);
  IF v_head.user_id IS NULL THEN RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN; END IF;
  -- b. Idempotence.
  SELECT * INTO v_mark FROM cognition_private.suppression_marks m
   WHERE m.user_id = p_user_id AND m.subject_kind = p_subject_kind AND m.subject_id = p_subject_id;
  IF FOUND THEN
    RETURN QUERY SELECT CASE WHEN v_mark.command_id = p_command_id THEN 'DELETED' ELSE 'ALREADY_DELETED' END; RETURN;
  END IF;
  IF cognition_private.subject_barred_v1(p_user_id, p_subject_kind, p_subject_id)
     OR (p_subject_kind = 'READING' AND cognition_private.reading_barred_v1(p_user_id, p_subject_id)) THEN
    RETURN QUERY SELECT 'ALREADY_DELETED'::text; RETURN;
  END IF;
  -- c. Default-deny: the person's own row, or NOT_FOUND (the same answer for another person's id and an unknown one).
  IF NOT (CASE p_subject_kind
       WHEN 'THREAD' THEN EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = p_subject_id AND t.user_id = p_user_id)
       WHEN 'READING' THEN EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = p_subject_id AND h.user_id = p_user_id)
       ELSE EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_subject_id AND s.user_id = p_user_id) END) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN;
  END IF;
  -- d. The 0235 command: the mark, the epoch, and (0237's trigger) the erasure run - one transaction.
  SELECT s.outcome INTO v_suppressed
    FROM public.server_suppress_cognitive_subjects_v1(p_user_id, p_command_id, p_subject_kind, ARRAY[p_subject_id]) s;
  IF v_suppressed IS DISTINCT FROM 'SUPPRESSED' OR NOT EXISTS (
       SELECT 1 FROM cognition_private.suppression_marks m WHERE m.user_id = p_user_id AND m.subject_kind = p_subject_kind
          AND m.subject_id = p_subject_id AND m.command_id = p_command_id) THEN
    -- The command id names another act (another subject, another person, or a consent act).
    RAISE EXCEPTION 'COGNITION_DELETION_COMMAND_CONFLICT' USING ERRCODE = 'P0001';
  END IF;
  -- e. The lineage closure, now: derived knowledge is barred from this commit (DEC-11).
  SELECT * INTO v_run FROM cognition_private.erasure_runs r
   WHERE r.user_id = p_user_id AND r.origin = 'OWNER_DELETION' AND r.subject_kind = p_subject_kind AND r.subject_id = p_subject_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ISR-01 0247: the erasure run was not opened' USING ERRCODE = '55000'; END IF;
  IF v_run.state = 'PENDING' THEN
    PERFORM pg_catalog.set_config('cognition.erasure', pg_catalog.txid_current()::text, true);
    v_residue := cognition_private.expand_erasure_v1(v_run);
    UPDATE cognition_private.erasure_runs r SET state = 'EXPANDED', expanded_at = pg_catalog.clock_timestamp(),
           residue_classes = CASE WHEN cardinality(v_residue) = 0 THEN NULL ELSE v_residue END,
           updated_at = pg_catalog.clock_timestamp()
     WHERE r.id = v_run.id;
    PERFORM pg_catalog.set_config('cognition.erasure', '', true);
  END IF;
  RETURN QUERY SELECT 'DELETED'::text;
EXCEPTION WHEN SQLSTATE 'P0001' THEN
  IF SQLERRM <> 'COGNITION_DELETION_COMMAND_CONFLICT' THEN RAISE; END IF;
  RETURN QUERY SELECT 'COMMAND_CONFLICT'::text;
END$$;

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.in_deletion_closure_v1(uuid,text,uuid)',
      'cognition_private.erasure_reevaluation_candidates_v1(uuid)',
      'cognition_private.erasure_reevaluate_evidence_items_v1(cognition_private.erasure_runs)',
      'cognition_private.erasure_reevaluate_kept_readings_v1(cognition_private.erasure_runs)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  fn := 'public.server_delete_my_cognitive_subject_v1(uuid,uuid,text,uuid)';
  EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn); END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn); END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- DEPLOY GUARD: this migration's edits AND every earlier counted edit of the same live functions are present
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_step text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure);
  v_remaining text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure);
  v_needle text;
BEGIN
  FOREACH v_needle IN ARRAY ARRAY[
      'cognition_private.erasure_reevaluate_evidence_items_v1(p_run)',      -- 0247
      'cognition_private.erasure_reevaluate_kept_readings_v1(p_run)',       -- 0247
      'cognition_private.erasure_evidence_items_v1(r)',                     -- 0238
      'cognition_private.erasure_understanding_revisions_v1(r)',            -- 0242
      'cognition_private.erase_knowledge_embeddings_v1(p_run)',             -- 0243
      'cognition_private.erasure_hearing_sessions_v1(r)',                   -- 0239
      'cognition_private.erasure_episode_sessions_v1(r)',                   -- 0240
      'cognition_private.erasure_withdraw_replays_v1(p_run)',               -- 0246
      'cognition_private.erase_session_replays_and_voice_v1(p_run)'] LOOP   -- 0246
    IF position(v_needle IN v_step) = 0 THEN RAISE EXCEPTION 'ISR-01 0247: erasure_step_v1 lost the counted edit %', v_needle; END IF;
  END LOOP;
  FOREACH v_needle IN ARRAY ARRAY['cognition_private.erasure_evidence_items_v1(p_run.id)', 'cognition_private.erasure_understanding_revisions_v1(p_run.id)',
      'cognition_private.knowledge_embeddings', 'cognition_private.conversation_episodes', 'cognition_private.unit_hearing_confidences'] LOOP
    IF position(v_needle IN v_remaining) = 0 THEN RAISE EXCEPTION 'ISR-01 0247: erasure_remaining_v1 lost the counted edit %', v_needle; END IF;
  END LOOP;
  IF position('cognition_private.in_deletion_closure_v1(' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.subject_barred_v1(uuid,text,uuid)'::regprocedure)) = 0
     OR position('erasure_run_subjects' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.barred_ids_v1(uuid,text)'::regprocedure)) = 0
     OR position('subject_barred_v1(u, ''SESSION'', s.id)' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.list_conversation_sessions_v1(integer)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'ISR-01 0247: a read-filter edit is missing';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0247: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated')
              AND has_function_privilege(r.rolname, 'public.server_delete_my_cognitive_subject_v1(uuid,uuid,text,uuid)', 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0247: the person command is reachable by a person''s role (the API derives the person)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
                  AND t.tgrelid = 'cognition_private.suppression_marks'::regclass
                  AND t.tgfoid = 'cognition_private.record_owner_deletion_v1()'::regprocedure) THEN
    RAISE EXCEPTION 'ISR-01 0247: the 0237 erasure-run trigger on the marks is missing';
  END IF;
END$$;
