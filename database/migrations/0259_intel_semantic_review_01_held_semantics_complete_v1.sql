-- =====================================================================================================================
-- 0259 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 1 Final Corrective Round, blocker B-6: COMPLETE HELD SEMANTICS.
--        The seven items 0252 left open (its final integration number, confirmed 2026-12-15).
--
-- Authority (binding order): the Final Corrective Decisions (2026-12-15) B-6 and its three rules ("under HELD the legacy
-- writer does not resume automatically; the person's correction and deletion commands are never disabled because a
-- cognitive responsibility is stopped; owed cognitive work is kept without bypassing the consent and deletion rules or the
-- approved retention periods"); the Stage 1 Completion Decisions DEC-10 (on ACTIVE -> HELD the faulty writer stops, the
-- legacy writer does not resume, reads continue, corrections / deletions / consents are kept, owed work is not lost, the
-- conversation is not disrupted), DEC-03, DEC-06 (technical bookkeeping kept within retention, never used to rebuild
-- deleted knowledge), DEC-08, DEC-11; the Phase C contract §4.8 ("Analysis outcomes: content-free; retention: as the
-- analysed item"; decision records 90 days, OD-7), §5.4, §6.2 / §7.1 (the "Replaced" column), §9.3, §9.4 ("Corrections,
-- deletions, consents persist: they are not produced by the writers being rolled back; no mode ignores them"); the approval
-- annex §4 (the person's commands and consent states are outside the modes) and OD-1 ("no cognitive processing that
-- depends on a withdrawn consent continues").
--
-- WHAT THIS MIGRATION MAKES TRUE (every change is a new object or a declared, counted CREATE OR REPLACE edit of a live
-- definition; every earlier counted edit is kept byte-identical and the deploy guard checks it):
--
-- B-6.1 THE LEGACY WRITER'S PRE-CHECK IS MODE-AWARE. 0236's precheck (server_cognition_evidence_v1) read consent, epoch and
--       marks, not the mode: under ACTIVE / HELD a present writer could pay its provider and only then meet 0252's stop at
--       the commit. Now, BEFORE any provider request:
--         * public.server_cognition_legacy_evidence_v1(person, responsibility, evidence) - 0236's precheck, then 0252's
--           stop for that responsibility (DISCARD_LEGACY_WRITER_STOPPED). The text and call interpretation (INTERPRETATION)
--           asks it instead of the plain precheck, so a stopped person completes provider-free at once;
--         * public.server_legacy_writer_stops_v1(person) - the responsibilities whose present writer is stopped now (one
--           read). The post-response execution asks it once: Memory capture (CONSOLIDATION) and Reading formation with its
--           gaps (READING_FORMATION) are each skipped before their provider effects; the live call's provisional attention
--           (RECONCILIATION) asks it when it starts and on every committed turn, before any evaluation;
--         * the Reading meaning index (0214) never offers a stopped person's Reading to its embedder (a counted edit of
--           its work reader): no embedding request is made for it.
--       A LEGACY person (no mode row) is unchanged: one index probe answers "nothing stopped".
-- B-6.2 MEMORY CAPTURE, INFORMATION GAPS AND THE INDEXES ARE MAPPED (a counted edit of 0252's map, by the contract's
--       "Replaced" column and the CURRENT responsibility set):
--         CONSOLIDATION      Memory capture (§7.1 WP4.1: "capture during the conversation by the consolidation
--                            responsibility"; the regex writer and the separate capture are what it replaces) - the
--                            Memories it writes and the rows written with them in the same command: subject
--                            attributions, retrieval terms, person labels, compound coverages;
--         READING_FORMATION  information gaps (§7.1 WP4.3: gaps "written with the Reading"; the present gap writer is driven
--                            by the Reading lifecycle's confidence receipts) and the Reading retrieval keys and terms (the
--                            formation's own output, persisted with the generated Reading by the same execution);
--         the RETRIEVAL      the Reading meaning index (reading_embeddings, 0214): an indexer of knowledge that exists, whose
--         responsibility  successor is the unified index (§6.2 WP1.7 "Reading retrieval becomes the general service").
--                            It follows cognition_private.reply_retrieval_responsibility_v1() (0251: INTERPRETATION today;
--                            the DEC-16 RETRIEVAL responsibility, package c1, re-points that one function and this map
--                            follows it with no further edit).
--       The person's own acts stay exempt BEFORE the stop (0236's CONTEXT_ONLY: an explicit "remember", a correction, a
--       FORGET write no post-response owner token), so a held responsibility never stops a command of the person.
--       NOT MAPPED, deliberately: B-4's sensitive-inference exclusions (0255, cognition_private.sensitive_inference_exclusions,
--       and its SENSITIVE_INFERENCE_CHECK / _REEVALUATION decision records) - a protection that only REMOVES use of an
--       inference, like a deletion; HELD never keeps a sensitive inference in use, so it keeps running (verify-0259 C0 / K2).
-- B-6.3 LIVE ATTENTION SETTLEMENT STOPS. 0204's settlement (also the sweep) confirmed an open attention subject to its
--       topic whenever 0236's fence proceeded - the legacy reconciliation writing topic knowledge under HELD. Now, while
--       RECONCILIATION is ACTIVE or HELD, an open subject is EXPIRED (the knowledge-free outcome 0236 already uses for a
--       refusal), never CONFIRMED; the settlement still completes, so the sweep never fails and nothing loops. The work is
--       owed through 0252's EVIDENCE_OWED of the call's turns. The call's queue order, permits and latency rules are not
--       touched: the settlement runs after the half settled, off the voice path, and gains one boolean.
-- B-6.4 PERSON REVISIONS. Decision (§9.4, DEC-10 d, annex §4, the PO rule): a correction BY THE PERSON is governed by no
--       cognitive responsibility's HELD - it is the person's command, not the writer being rolled back. STEWARDSHIP's mode
--       still says whether the ledger's correction route is in use for the person (WP3.2 is stage 3, beside WP3.1: LEGACY
--       NOT_ACTIVE, SHADOW verdict only, ACTIVE applied), but HELD never stops it: under HELD a PERSON revision is applied
--       exactly as under ACTIVE (never owed, never delayed). STEWARDSHIP's own writer and OPERATOR acts stay STEWARDSHIP's:
--       HELD stops them (HELD_OWED). (A counted edit of 0242's writer.)
-- B-6.5 OWED WORK IS KEPT WITHIN THE CONSENT, DELETION AND RETENTION RULES (DEC-10 binds over OD-7's 90 days for owed work;
--       §4.8 gives an analysis outcome the retention "as the analysed item"). An owed record (HELD_OWED / FAILED_OWED, not
--       settled) is held while its evidence stands and is processed on return to ACTIVE (0241's reader, unchanged). It is
--       ERASED:
--         * when its evidence is deleted - at the conversation's deletion command (a trigger on the SESSION mark, in the
--           command's transaction under the person's lock; DEC-11: no wait for the worker), every unsettled owed record of
--           that conversation (its session, or a turn / unit / call of it among its subjects);
--         * when consent is withdrawn - at the withdrawal (a trigger on the person's head entering WITHDRAWN): every
--           unsettled owed record of the person (OD-1: no processing that depends on a withdrawn consent continues);
--         * when its retention expires - the 90-day prune keeps an unsettled owed record past 90 days only while it can
--           still be processed lawfully: its conversation exists and is not deleted, its consent epoch is still the
--           person's (0236 would discard work of an earlier epoch), and the person has not withdrawn (this also closes the
--           race of a turn committed while the withdrawal commits). Settled, it ages out at 90 days as before.
--       A deleted topic, Reading or Memory does NOT erase owed work about it: that work is evidence-backed and is processed
--       to its discarded outcome by the fences (0241 A1-R3 unchanged). The append-only guard admits exactly these deletions
--       (unsettled owed outcomes, under this migration's transaction-bound setting; a counted edit).
-- B-6.6 REPLAY ANALYSIS: WRITE-SIDE PROTECTION. Replay's moment analysis is computed at read time (0236 7i, behind 0246's
--       availability), but its STORED analytical projection (replay_analytical_projection_versions / _points) and semantic
--       cut assessments had only that read filter: a build racing a conversation's deletion could still write them. Now a
--       BEFORE INSERT fence on both refuses a Replay of a deleted conversation (under the person's lock SHARED, 0246's
--       posture and its existing REPLAY_NOT_AVAILABLE). Their writers are a census (verify-migration-0259): a new writer
--       fails it.
-- B-6.7 (the call harness running the analysis worker) is in scripts/intel-semantic-review-01/isr-call-harness.ts.
--
-- WHAT IS NOT CHANGED: the modes, the operator act, DEC-03's rule and policy, 0241's owed reader, every present reader (no
-- reader reads a mode), the consent states, the suppression marks, the call queue's order / permits / latency, the
-- provider seams and prompts. Every person today is LEGACY: nothing here changes what they see or what is written for them.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0259_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0259: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- B-6.2 THE MAP: Memory capture, information gaps and the indexes (a counted edit of 0252's map)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0259_edit('cognition_private.legacy_writer_responsibility_v1(text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      THEN 'READING_FORMATION'
    ELSE NULL END$e$,
    'to', $e$      THEN 'READING_FORMATION'
    -- ISR-01 (0259, B-6.2): Memory capture is CONSOLIDATION's (§7.1 WP4.1), with the rows its command writes with the Memory.
    WHEN p_relation IN ('public.memories', 'public.memory_subject_attributions', 'public.memory_retrieval_terms', 'public.memory_person_labels',
                        'public.memory_compound_coverages')
      THEN 'CONSOLIDATION'
    -- Information gaps (§7.1 WP4.3, written with the Reading) and the Reading's retrieval keys and terms (its formation's output).
    WHEN p_relation IN ('public.information_gaps', 'public.reading_retrieval_keys', 'public.reading_retrieval_terms')
      THEN 'READING_FORMATION'
    -- The Reading meaning index: the unified retrieval's responsibility (0251; DEC-16's RETRIEVAL re-points that one function).
    WHEN p_relation = 'public.reading_embeddings' THEN cognition_private.reply_retrieval_responsibility_v1()
    ELSE NULL END$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- B-6.1 THE MODE-AWARE PRE-CHECKS (service_role; read only; no lock: the commit's own fence decides)
-- ---------------------------------------------------------------------------------------------------------------------
-- The responsibilities that replace a present writer (the map's values) whose present writer is stopped for this person now.
CREATE FUNCTION cognition_private.legacy_stopped_responsibilities_v1(p_user_id uuid) RETURNS SETOF text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT m.responsibility FROM cognition_private.activation_modes m
   WHERE m.user_id = p_user_id AND m.mode IN ('ACTIVE', 'HELD')
     AND m.responsibility IN ('INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'READING_FORMATION',
                              cognition_private.reply_retrieval_responsibility_v1())
   ORDER BY m.responsibility
$$;

CREATE FUNCTION public.server_legacy_writer_stops_v1(p_user_id uuid) RETURNS TABLE (responsibility text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  RETURN QUERY SELECT r FROM cognition_private.legacy_stopped_responsibilities_v1(p_user_id) r;
END$$;

-- 0236's precheck, then the stop of this responsibility's present writer. The answer the commit would meet, asked before
-- any provider request: PROCEED, 0236's refusal, or DISCARD_LEGACY_WRITER_STOPPED.
CREATE FUNCTION public.server_cognition_legacy_evidence_v1(p_user_id uuid, p_responsibility text, p_evidence_ids uuid[])
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_outcome text;
BEGIN
  IF p_responsibility IS NULL OR p_responsibility NOT IN ('INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'READING_FORMATION') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_outcome := public.server_cognition_evidence_v1(p_user_id, p_evidence_ids);
  IF v_outcome = 'PROCEED' AND p_responsibility IN (SELECT r FROM cognition_private.legacy_stopped_responsibilities_v1(p_user_id) r) THEN
    RETURN 'DISCARD_LEGACY_WRITER_STOPPED';
  END IF;
  RETURN v_outcome;
END$$;

-- The Reading meaning index (0214) never offers a Reading whose present indexer is stopped for its person: no embedding
-- request is made for it (the record writer's 0252 stop stays the commit's decision).
SELECT pg_temp.isr01_0259_edit('public.server_read_reading_embedding_work_v1(text,integer,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$             AND NOT EXISTS (SELECT 1 FROM public.reading_embeddings e
$e$,
    'to', $e$             -- ISR-01 (0259, B-6.1): never offered to the embedder while the indexer is stopped for the person.
             AND NOT cognition_private.legacy_writer_stopped_v1(h.user_id, 'public.reading_embeddings')
             AND NOT EXISTS (SELECT 1 FROM public.reading_embeddings e
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- B-6.3 LIVE ATTENTION SETTLEMENT: never CONFIRMED while RECONCILIATION's present writer is stopped
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0259_edit('voice_private.settle_call_attention_half_v1(uuid,integer,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$                                           jsonb_build_object('kind', 'THREAD', 'id', v_open.thread_ref)), true) = 'PROCEED';
$e$,
    'to', $e$                                           jsonb_build_object('kind', 'THREAD', 'id', v_open.thread_ref)), true) = 'PROCEED'
                   -- ISR-01 (0259, B-6.3 / DEC-10): the legacy settlement confirms nothing while RECONCILIATION is ACTIVE or
                   -- HELD; the subject expires (no topic knowledge) and the work is owed through the call's turns.
                   AND NOT cognition_private.legacy_writer_stopped_v1(v_q.user_id, 'voice_private.call_attention_events');
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- B-6.4 PERSON REVISIONS: never stopped by a HELD responsibility (a counted edit of 0242's writer)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0259_edit('public.server_record_understanding_revision_v1(uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  IF v_mode = 'HELD' THEN
    v_outcome := 'HELD_OWED';$e$,
    'to', $e$  -- ISR-01 (0259, B-6.4): HELD stops QANDEEL's stewardship writer and the operator's acts, never the person's own
  -- correction (§9.4, DEC-10 d): under HELD a PERSON revision is applied as under ACTIVE.
  IF v_mode = 'HELD' AND v_author <> 'PERSON' THEN
    v_outcome := 'HELD_OWED';$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- B-6.5 OWED WORK: erased with its evidence, at withdrawal, and when its retention expires
-- ---------------------------------------------------------------------------------------------------------------------
-- The append-only guard admits the deletion of an owed outcome inside this migration's erasure (its transaction-bound
-- setting), and nothing else new. The account erasure and the 90-day prune before it are left exactly as they are.
SELECT pg_temp.isr01_0259_edit('cognition_private.guard_append_only_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  RAISE EXCEPTION 'COGNITION_RECORD_IS_APPEND_ONLY'$e$,
    'to', $e$  -- ISR-01 (0259, B-6.5): owed work erased with its evidence or at withdrawal - the owed outcomes only.
  IF TG_OP = 'DELETE' AND TG_TABLE_NAME = 'decision_records'
     AND pg_catalog.current_setting('cognition.owed_erasure', true) = pg_catalog.txid_current()::text THEN
    IF OLD.outcome IN ('HELD_OWED', 'FAILED_OWED') THEN RETURN OLD; END IF;
  END IF;
  RAISE EXCEPTION 'COGNITION_RECORD_IS_APPEND_ONLY'$e$)));

-- An owed record not settled by a later decision of its kind and item (0241's settlement rule).
CREATE FUNCTION cognition_private.owed_unsettled_v1(p_record cognition_private.decision_records) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_record.outcome IN ('HELD_OWED', 'FAILED_OWED') AND cardinality(p_record.subject_ids) >= 1
     AND NOT EXISTS (SELECT 1 FROM cognition_private.decision_records s
                      WHERE s.user_id = p_record.user_id AND s.responsibility = p_record.responsibility
                        AND s.decision_kind = p_record.decision_kind AND s.subject_ids[1] = p_record.subject_ids[1]
                        AND s.outcome NOT IN ('HELD_OWED', 'FAILED_OWED') AND s.recorded_at > p_record.recorded_at)
$$;

-- An owed record that can no longer be processed lawfully: its conversation is gone or deleted, its consent epoch is no
-- longer the person's (0236 discards work of an earlier epoch), or the person has withdrawn.
CREATE FUNCTION cognition_private.owed_work_void_v1(p_record cognition_private.decision_records) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT (p_record.session_id IS NOT NULL
          AND (NOT EXISTS (SELECT 1 FROM public.conversation_sessions cs WHERE cs.id = p_record.session_id)
               OR cognition_private.subject_barred_v1(p_record.user_id, 'SESSION', p_record.session_id)))
      OR (SELECT (h.v).consent_state = 'WITHDRAWN' OR (p_record.consent_epoch IS NOT NULL AND (h.v).epoch <> p_record.consent_epoch)
            FROM (SELECT cognition_private.head_or_default_v1(p_record.user_id,
                           (SELECT hd FROM cognition_private.consent_heads hd WHERE hd.user_id = p_record.user_id)) AS v) h)
$$;

-- Erases the person's UNSETTLED owed records: all of them (p_session_id NULL), or those of one conversation - its session,
-- or a turn, unit or call of it among the record's subjects. Answers how many.
CREATE FUNCTION cognition_private.erase_owed_work_v1(p_user_id uuid, p_session_id uuid) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer;
BEGIN
  PERFORM pg_catalog.set_config('cognition.owed_erasure', pg_catalog.txid_current()::text, true);
  DELETE FROM cognition_private.decision_records d
   WHERE d.user_id = p_user_id AND d.outcome IN ('HELD_OWED', 'FAILED_OWED') AND cognition_private.owed_unsettled_v1(d)
     AND (p_session_id IS NULL OR d.session_id = p_session_id
          OR EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.id = ANY (d.subject_ids) AND t.session_id = p_session_id)
          OR EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = ANY (d.subject_ids) AND u.session_id = p_session_id)
          OR EXISTS (SELECT 1 FROM voice_private.calls c WHERE c.id = ANY (d.subject_ids) AND c.session_id = p_session_id));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  PERFORM pg_catalog.set_config('cognition.owed_erasure', '', true);
  RETURN v_n;
END$$;

-- The conversation's deletion (its SESSION mark, written by the person's command under their lock): its owed work goes.
CREATE FUNCTION cognition_private.erase_owed_work_of_deleted_conversation_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM cognition_private.erase_owed_work_v1(NEW.user_id, NEW.subject_id);
  RETURN NULL;
END$$;
CREATE TRIGGER suppression_marks_erase_owed_work AFTER INSERT ON cognition_private.suppression_marks
    FOR EACH ROW WHEN (NEW.subject_kind = 'SESSION') EXECUTE FUNCTION cognition_private.erase_owed_work_of_deleted_conversation_v1();

-- The withdrawal (the head entering WITHDRAWN, in the command's transaction under the person's lock): all owed work goes.
CREATE FUNCTION cognition_private.erase_owed_work_at_withdrawal_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM cognition_private.erase_owed_work_v1(NEW.user_id, NULL);
  RETURN NULL;
END$$;
CREATE TRIGGER consent_heads_erase_owed_work_at_withdrawal AFTER UPDATE ON cognition_private.consent_heads
    FOR EACH ROW WHEN (NEW.consent_state = 'WITHDRAWN' AND OLD.consent_state IS DISTINCT FROM 'WITHDRAWN')
    EXECUTE FUNCTION cognition_private.erase_owed_work_at_withdrawal_v1();

-- The retention prune: an unsettled owed record outlives 90 days only while it can still be processed lawfully.
SELECT pg_temp.isr01_0259_edit('public.server_prune_cognitive_decisions_v1(integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$                AND s.subject_ids[1] = x.subject_ids[1] AND s.outcome NOT IN ('HELD_OWED', 'FAILED_OWED') AND s.recorded_at > x.recorded_at))
$e$,
    'to', $e$                AND s.subject_ids[1] = x.subject_ids[1] AND s.outcome NOT IN ('HELD_OWED', 'FAILED_OWED') AND s.recorded_at > x.recorded_at)
       -- ISR-01 (0259, B-6.5): ... and only while its evidence and consent still allow it (§4.8: "as the analysed item").
       OR cognition_private.owed_work_void_v1(x))
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- B-6.6 REPLAY ANALYSIS: the write fence on its stored projection and its semantic cut assessments
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.refuse_barred_replay_analysis_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_replay uuid;
  v_owner uuid;
  v_session uuid;
BEGIN
  IF TG_TABLE_NAME = 'replay_analytical_projection_versions' THEN
    v_replay := (to_jsonb(NEW) ->> 'replay_id')::uuid;
  ELSE
    SELECT s.replay_id INTO v_replay FROM public.replay_selection_spec_versions s WHERE s.id = (to_jsonb(NEW) ->> 'selection_spec_version_id')::uuid;
  END IF;
  SELECT m.personal_session_id, coalesce(m.personal_owner_user_id, r.created_by_user_id) INTO v_session, v_owner
    FROM public.replay_source_manifest_versions m JOIN public.replays r ON r.id = m.replay_id
   WHERE m.replay_id = v_replay AND m.personal_session_id IS NOT NULL
   ORDER BY m.manifest_revision DESC LIMIT 1;
  IF v_session IS NOT NULL AND v_owner IS NOT NULL THEN
    -- Under the person's lock SHARED: serialised with the deletion command, which holds it exclusively (0246's posture).
    PERFORM pg_catalog.pg_advisory_xact_lock_shared(cognition_private.person_lock_key_v1(v_owner));
    IF cognition_private.replay_of_barred_conversation_v1(v_replay) THEN
      RAISE EXCEPTION 'REPLAY_NOT_AVAILABLE' USING ERRCODE = 'P0002';
    END IF;
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER replay_analytical_projection_versions_isr_fence BEFORE INSERT ON public.replay_analytical_projection_versions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_barred_replay_analysis_v1();
CREATE TRIGGER replay_semantic_cut_assessments_isr_fence BEFORE INSERT ON public.replay_semantic_cut_assessments
    FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_barred_replay_analysis_v1();

DROP FUNCTION pg_temp.isr01_0259_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- PRIVILEGES: the internals belong to no application role; the two prechecks are service_role's only
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.legacy_stopped_responsibilities_v1(uuid)',
      'cognition_private.owed_unsettled_v1(cognition_private.decision_records)', 'cognition_private.owed_work_void_v1(cognition_private.decision_records)',
      'cognition_private.erase_owed_work_v1(uuid,uuid)', 'cognition_private.erase_owed_work_of_deleted_conversation_v1()',
      'cognition_private.erase_owed_work_at_withdrawal_v1()', 'cognition_private.refuse_barred_replay_analysis_v1()'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_legacy_writer_stops_v1(uuid)', 'public.server_cognition_legacy_evidence_v1(uuid,text,uuid[])'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- DEPLOY GUARD: this migration's edits are in place, and every earlier counted edit of the functions it touched is kept
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0259: an application role executes a cognition_private internal';
  END IF;
  -- B-6.2: the map, with 0252's own entries kept; every mapped relation carries 0236's fence (or is the inline writer's).
  IF cognition_private.legacy_writer_responsibility_v1('public.conversation_unit_focus_semantics') <> 'INTERPRETATION'
     OR cognition_private.legacy_writer_responsibility_v1('voice_private.call_attention_events') <> 'RECONCILIATION'
     OR cognition_private.legacy_writer_responsibility_v1('public.hypotheses') <> 'READING_FORMATION'
     OR cognition_private.legacy_writer_responsibility_v1('public.memories') <> 'CONSOLIDATION'
     OR cognition_private.legacy_writer_responsibility_v1('public.information_gaps') <> 'READING_FORMATION'
     OR cognition_private.legacy_writer_responsibility_v1('public.reading_embeddings') IS DISTINCT FROM cognition_private.reply_retrieval_responsibility_v1()
     OR cognition_private.legacy_writer_responsibility_v1('cognition_private.evidence_items') IS NOT NULL THEN
    RAISE EXCEPTION 'ISR-01 0259: the legacy writer map is not the declared one';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(ARRAY['public.memories', 'public.memory_subject_attributions', 'public.memory_retrieval_terms', 'public.memory_person_labels',
        'public.memory_compound_coverages', 'public.information_gaps', 'public.reading_retrieval_keys', 'public.reading_retrieval_terms',
        'public.reading_embeddings']) r
     WHERE NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgrelid = to_regclass(r)
                         AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0259: a newly mapped legacy table carries no write fence';
  END IF;
  -- 0252's stop is still in the write fence after the person-act exemption, and in the inline fence.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0252, DEC-10)%' OR v_src NOT LIKE '%IF v_person_act_possible AND cardinality(v_sources) = 0 AND cardinality(v_lineage) = 0 THEN RETURN NEW; END IF;%' THEN
    RAISE EXCEPTION 'ISR-01 0259: the write fence lost 0252''s stop or 0236''s person-act exemption';
  END IF;
  -- B-6.1: the embedding work reader keeps 0236's consent and bar, gains the stop.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_read_reading_embedding_work_v1(text,integer,integer)'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0259, B-6.1)%' OR v_src NOT LIKE '%ISR-01 (0236)%' OR v_src NOT LIKE '%cognition_private.analysis_permitted_v1(%' THEN
    RAISE EXCEPTION 'ISR-01 0259: the Reading embedding work reader lost 0236''s fence or lacks the stop';
  END IF;
  -- B-6.3: the settlement keeps 0236's fence and gains the stop.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'voice_private.settle_call_attention_half_v1(uuid,integer,text)'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0236)%cognition_private.evidence_fence_v1(%ISR-01 (0259, B-6.3 / DEC-10)%' THEN
    RAISE EXCEPTION 'ISR-01 0259: the attention settlement lost 0236''s fence or lacks the stop';
  END IF;
  -- B-6.4
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_record_understanding_revision_v1(uuid,jsonb)'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0259, B-6.4)%' OR v_src NOT LIKE '%v_resp := CASE WHEN v_author IN (''PERSON'', ''OPERATOR'') THEN ''STEWARDSHIP'' ELSE v_author END;%' THEN
    RAISE EXCEPTION 'ISR-01 0259: the revision writer does not carry the PERSON rule';
  END IF;
  -- B-6.5: the guard keeps the account erasure and the 90-day prune; the prune keeps 0252's settlement rule.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.guard_append_only_v1()'::regprocedure);
  IF v_src NOT LIKE '%cognition_private.account_erasure_v1()%' OR v_src NOT LIKE '%cognition.retention_prune%' OR v_src NOT LIKE '%ISR-01 (0259, B-6.5)%' THEN
    RAISE EXCEPTION 'ISR-01 0259: the append-only guard lost an earlier admission or lacks the owed erasure';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_prune_cognitive_decisions_v1(integer)'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0252, DEC-10)%' OR v_src NOT LIKE '%ISR-01 (0259, B-6.5)%' THEN
    RAISE EXCEPTION 'ISR-01 0259: the prune lost 0252''s exemption or lacks the retention bound';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND (
        (t.tgrelid = 'cognition_private.suppression_marks'::regclass AND t.tgfoid = 'cognition_private.erase_owed_work_of_deleted_conversation_v1()'::regprocedure)
     OR (t.tgrelid = 'cognition_private.consent_heads'::regclass AND t.tgfoid = 'cognition_private.erase_owed_work_at_withdrawal_v1()'::regprocedure)
     OR (t.tgrelid IN ('public.replay_analytical_projection_versions'::regclass, 'public.replay_semantic_cut_assessments'::regclass)
         AND t.tgfoid = 'cognition_private.refuse_barred_replay_analysis_v1()'::regprocedure))) <> 4 THEN
    RAISE EXCEPTION 'ISR-01 0259: a trigger of this migration is not installed';
  END IF;
  -- 0252's owed-evidence trigger is still in place (owed work keeps being recorded while HELD).
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgrelid = 'public.conversation_turns'::regclass
                  AND t.tgfoid = 'cognition_private.record_held_evidence_owed_v1()'::regprocedure) THEN
    RAISE EXCEPTION 'ISR-01 0259: 0252''s owed-evidence trigger is missing';
  END IF;
END$$;
