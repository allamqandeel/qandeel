-- =====================================================================================================================
-- 0252 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.6: the HELD SEMANTICS of the Product Owner's DEC-10 / DEC-03,
--        and DEC-08 (technical data recorded during a pause never becomes cognitive analysis).
--
-- Authority: the ARC 1 Stage 1 Completion Decisions (2026-12-15), binding over the contract and the annex:
--   DEC-10  on ACTIVE -> HELD: the faulty knowledge writer stops; THE LEGACY WRITER DOES NOT RESUME AUTOMATICALLY; reading
--           correct, permitted knowledge continues; corrections, deletions and consents are kept; OWED WORK IS NOT LOST;
--           the conversation continues without unnecessary disruption.
--   DEC-03  automatic HELD after 3 failures within 1 hour per responsibility, configurable, with safe recovery.
--   DEC-08  hearing confidence within consent and privacy controls; technical data recorded during a pause never becomes
--           unauthorised cognitive analysis.
-- and the contract §9.3 (ACTIVE: "new writer; present judges for that responsibility stop"; HELD: "no writer for that
-- responsibility; evidence keeps being committed; the work is recorded as owed") and §9.4 (owed work "bounded; oldest
-- first; never dropped"), the approval annex §4 (the fences sit outside the modes) and §4.3 (a paused conversation is never
-- analysed later).
--
-- WHAT WAS PROVEN TRUE ALREADY (0235 / 0238 / 0241; re-proven by verify-migration-0252.mjs on this migration): the faulty
-- writer stops (0238's writer records HELD_OWED and writes nothing); DEC-03's rule (0241: three FAILED_OWED within one hour
-- per person and responsibility, operator-configurable, the count restarting at each mode change; recovery is the operator
-- act); the present readers read no mode (0241 C1), so reading continues; the person's commands (consent, suppression,
-- erasure) are outside the modes.
--
-- WHAT WAS NOT TRUE, AND IS MADE TRUE HERE (each a declared, counted edit of a live definition, or a new object):
--   1. THE LEGACY WRITER DOES NOT RESUME. The present architecture's knowledge writers read no mode (0241 C1): under ACTIVE
--      they kept writing beside the new writer, and under HELD they simply went on - a HELD responsibility had its legacy
--      writer running. Now the present writer of a responsibility writes only while that responsibility is LEGACY or
--      SHADOW (where §9.3 keeps the present writers): under ACTIVE and HELD it is stopped, by the same mechanism that
--      already stops a late result - 0236's write fence (knowledge_write_fence_v1, BEFORE INSERT on the present path's
--      knowledge tables) and the thread-understanding writer's inline fence (thread_understanding_fence_v1). A stopped
--      write is refused with 0236's identity (55000 COGNITION_KNOWLEDGE_DISCARDED, DETAIL DISCARD_LEGACY_WRITER_STOPPED;
--      the inline writer answers DISCARDED), which the API already treats as TERMINAL and completes provider-free: the units
--      commit with the explicit "uncertain" outcome that the fence exempts, the reply is untouched, nothing is retried.
--      The map from a present table to the responsibility that replaces it (cognition_private.legacy_writer_responsibility_v1)
--      follows the contract's §6.2 / §7.1 "Replaced" column and names ONLY what the contract names:
--        INTERPRETATION     (WP2.1 replaces conversational-focus/, thread-lifecycle/, thread-establishment/): the unit focus
--                           semantics, attention events, unit results, emerging focuses, reference handles / resolutions /
--                           candidates, claim attributions, threads, Homes, focus bindings, establishment events and evidence,
--                           identity evidence, lifecycle events, live-focus transitions; and QANDEEL's names (inline fence);
--        RECONCILIATION     (WP2.3 replaces live-attention/*): the live call's attention SET / WITHDRAW events;
--        READING_FORMATION  (WP4.2 replaces hypothesis/*): analysis-generated Readings, their updates, confidence
--                           evaluations, topic bindings, relationships and subject groundings.
--      NOT mapped (flagged in the record): Memory capture (WP4.1 retires the regex writer and the separate capture only
--      "after stage 4", while CONSOLIDATION may be switched in stage 2), information gaps (WP4.3), and the indexes
--      (retrieval keys and terms, Reading embeddings), which index knowledge that exists rather than judge.
--      The person's own acts are never stopped (the fence's CONTEXT_ONLY exemption is reached first), nor is anything of a
--      LEGACY or SHADOW person: for every person today (all LEGACY) nothing changes.
--   2. OWED WORK IS RECORDED WHEN EVIDENCE COMMITS DURING HELD. Nothing recorded the work a HELD responsibility skipped
--      unless its new writer was asked (0238) - and the present path never asks. An AFTER INSERT trigger on the person's
--      turns (cognition_private.record_held_evidence_owed_v1; USER turns: an exchange's or a call half's analysis is begun
--      by the person's turn) records, for each responsibility of the person that is HELD, one content-free decision record
--      EVIDENCE_OWED / HELD_OWED (subject = the turn, session, consent epoch), so 0241's owed list offers it oldest first
--      after a safe recovery. Never for evidence whose analysis is not permitted at its commit (a pause, a withdrawal, no
--      consent where it binds: §4.3, DEC-08) - such a turn is never analysed later, so nothing is owed. A LEGACY person (no
--      mode row) costs one index probe and writes nothing; the turn's own transaction is the only one touched (no lock is
--      taken: the reply path's commit never waits on a command). Re-doing the work is the re-processor's: it settles an
--      entry by recording its outcome under the same kind with the turn as first subject, and passes the same fences.
--   3. OWED WORK IS NEVER PRUNED WHILE OWED. 0235's 90-day decision-record retention deleted every older record, owed or
--      not: a HELD lasting past 90 days would lose its owed work. The prune now keeps a HELD_OWED / FAILED_OWED record until
--      a later settling decision of its kind and item exists (0241's settlement rule); then it ages out as before. Every
--      other record is pruned exactly as before. (DEC-10 binds over OD-7's 90 days for this one class; flagged.)
--   4. DEC-08. 0239's reader of hearing confidence supplied, after a pause ended, the summaries of units committed DURING the
--      pause (evidence, kept as such): they could become interpretation input. The reader now never supplies a unit whose
--      turn was stamped "analysis not permitted" (0236's evidence epoch stamp). The summaries stay recorded as evidence.
--
-- WHAT IS NOT CHANGED: the modes, their history, the operator act, the explicit hold, 0241's rule, policy and owed reader;
-- 0238's writer; every reader of the present path (none reads a mode); the consent states and the suppression marks; every
-- earlier counted edit (each anchor below is chosen so that the earlier edits stay byte-identical, and the deploy guard
-- checks they are still present).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE LEGACY WRITER STOP
-- ---------------------------------------------------------------------------------------------------------------------
-- The responsibility whose new writer replaces the present writer of a knowledge table (schema-qualified), or NULL.
CREATE FUNCTION cognition_private.legacy_writer_responsibility_v1(p_relation text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN p_relation IN ('public.conversation_unit_focus_semantics', 'public.conversation_emerging_focus_attention_events',
                        'public.conversation_thread_semantic_unit_results', 'public.conversation_emerging_focuses',
                        'public.conversation_reference_handles', 'public.conversation_reference_resolutions',
                        'public.conversation_reference_resolution_candidates', 'public.conversation_claim_attributions',
                        'public.conversation_threads', 'public.conversation_thread_homes', 'public.conversation_thread_focus_bindings',
                        'public.conversation_thread_establishment_events', 'public.conversation_thread_establishment_evidence',
                        'public.conversation_thread_identity_evidence', 'public.conversation_thread_lifecycle_events',
                        'public.conversation_live_focus_transitions', 'public.conversation_thread_semantic_names')
      THEN 'INTERPRETATION'
    WHEN p_relation = 'voice_private.call_attention_events' THEN 'RECONCILIATION'
    WHEN p_relation IN ('public.hypotheses', 'public.hypothesis_updates', 'public.confidence_evaluations', 'public.thread_reading_bindings',
                        'public.hypothesis_reading_relationships', 'public.hypothesis_subject_groundings')
      THEN 'READING_FORMATION'
    ELSE NULL END
$$;

-- Whether the present writer of `p_relation` is stopped for this person: its responsibility is ACTIVE (the new writer
-- writes) or HELD (no writer writes; the work is owed). LEGACY (no row) and SHADOW keep the present writer (§9.3).
-- Read inside the writer's committing transaction, after 0236's fence took the person's lock SHARED: a mode change takes
-- it EXCLUSIVE (0235 change_mode_v1), so a write and a mode change are serialised.
CREATE FUNCTION cognition_private.legacy_writer_stopped_v1(p_user_id uuid, p_relation text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.activation_modes m
                  WHERE m.user_id = p_user_id
                    AND m.responsibility = cognition_private.legacy_writer_responsibility_v1(p_relation)
                    AND m.mode IN ('ACTIVE', 'HELD'))
$$;

CREATE FUNCTION pg_temp.isr01_0252_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0252: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 1a. 0236's write fence: after a PROCEED (consent, epoch and marks permit), the present writer of a responsibility that is
--     ACTIVE or HELD is stopped. The person's own acts returned earlier (CONTEXT_ONLY) and are never reached.
SELECT pg_temp.isr01_0252_edit('cognition_private.knowledge_write_fence_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  IF v_outcome <> 'PROCEED' THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = '55000', DETAIL = v_outcome;
  END IF;
  RETURN NEW;$e$,
    'to', $e$  IF v_outcome <> 'PROCEED' THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = '55000', DETAIL = v_outcome;
  END IF;
  -- ISR-01 (0252, DEC-10): the present writer of a responsibility that is ACTIVE or HELD writes nothing (§9.3); the
  -- legacy writer never resumes because its responsibility was held.
  IF cognition_private.legacy_writer_stopped_v1((v_row ->> 'user_id')::uuid, TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = '55000', DETAIL = 'DISCARD_LEGACY_WRITER_STOPPED';
  END IF;
  RETURN NEW;$e$)));

-- 1b. The thread-understanding writer's inline fence (QANDEEL's names and relations, server_record_thread_semantic_knowledge_v1
--     answers DISCARDED on anything but PROCEED).
SELECT pg_temp.isr01_0252_edit('cognition_private.thread_understanding_fence_v1(uuid,uuid,uuid,integer,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  v_subjects jsonb;
$e$,
    'to', $e$  v_subjects jsonb;
  v_outcome text;
$e$),
  jsonb_build_object('count', 1,
    'from', $e$  RETURN cognition_private.evidence_fence_v1(p_user_id, v_sources, '{}'::uuid[], v_subjects, true);$e$,
    'to', $e$  v_outcome := cognition_private.evidence_fence_v1(p_user_id, v_sources, '{}'::uuid[], v_subjects, true);
  -- ISR-01 (0252, DEC-10): after the fence (which took the person's lock), the present writer of INTERPRETATION is
  -- stopped while INTERPRETATION is ACTIVE or HELD.
  IF v_outcome = 'PROCEED' AND cognition_private.legacy_writer_stopped_v1(p_user_id, 'public.conversation_thread_semantic_names') THEN
    RETURN 'DISCARD_LEGACY_WRITER_STOPPED';
  END IF;
  RETURN v_outcome;$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. OWED WORK RECORDED WHEN EVIDENCE COMMITS DURING HELD
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.record_held_evidence_owed_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
BEGIN
  -- A LEGACY person (no mode row) and a person with nothing HELD: one index probe, nothing written.
  IF NOT EXISTS (SELECT 1 FROM cognition_private.activation_modes m WHERE m.user_id = NEW.user_id AND m.mode = 'HELD') THEN
    RETURN NULL;
  END IF;
  -- Evidence whose analysis is not permitted at its commit is never analysed later (§4.3, DEC-08): nothing is owed. The
  -- same reading as 0236's stamp (read without a lock: a command in flight can only make it stricter later, at the fence).
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = NEW.user_id;
  v_head := cognition_private.head_or_default_v1(NEW.user_id, v_head);
  IF NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN RETURN NULL; END IF;
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id,
      consent_epoch)
  SELECT NEW.user_id, m.responsibility, 'HELD', 'EVIDENCE_OWED', 'HELD_OWED', 'RESPONSIBILITY_HELD', ARRAY[NEW.id], NEW.session_id, v_head.epoch
    FROM cognition_private.activation_modes m
   WHERE m.user_id = NEW.user_id AND m.mode = 'HELD'
   ORDER BY m.responsibility;
  RETURN NULL;
END$$;
CREATE TRIGGER conversation_turns_cognition_owed_when_held AFTER INSERT ON public.conversation_turns
    FOR EACH ROW WHEN (NEW.role = 'USER') EXECUTE FUNCTION cognition_private.record_held_evidence_owed_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE RETENTION PRUNE KEEPS OWED WORK WHILE IT IS OWED (0241's settlement rule)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0252_edit('public.server_prune_cognitive_decisions_v1(integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    SELECT x.id FROM cognition_private.decision_records x WHERE x.recorded_at < clock_timestamp() - interval '90 days'
$e$,
    'to', $e$    SELECT x.id FROM cognition_private.decision_records x WHERE x.recorded_at < clock_timestamp() - interval '90 days'
       -- ISR-01 (0252, DEC-10): owed work is never lost - an owed record stays until a later decision settles its item.
       AND (x.outcome NOT IN ('HELD_OWED', 'FAILED_OWED') OR cardinality(x.subject_ids) = 0 OR EXISTS (
             SELECT 1 FROM cognition_private.decision_records s
              WHERE s.user_id = x.user_id AND s.responsibility = x.responsibility AND s.decision_kind = x.decision_kind
                AND s.subject_ids[1] = x.subject_ids[1] AND s.outcome NOT IN ('HELD_OWED', 'FAILED_OWED') AND s.recorded_at > x.recorded_at))
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. DEC-08: hearing confidence of evidence committed during a pause is never supplied for interpretation
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0252_edit('public.server_read_unit_hearing_v1(uuid,uuid[])', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$       AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', h.session_id)
$e$,
    'to', $e$       AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', h.session_id)
       -- ISR-01 (0252, DEC-08): a unit whose turn was committed while analysis was not permitted (a pause, a withdrawal)
       -- is evidence only: its hearing never becomes analysis input, before or after the pause ends.
       AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs ee WHERE ee.evidence_id = h.source_turn_id AND NOT ee.analysis_permitted)
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES: the internals belong to no application role
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.legacy_writer_responsibility_v1(text)', 'cognition_private.legacy_writer_stopped_v1(uuid,text)',
      'cognition_private.record_held_evidence_owed_v1()'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD: this migration's edits are in place and every earlier counted edit of the functions it touched is kept
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0252: an application role executes a cognition_private internal';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0252, DEC-10)%' OR v_src NOT LIKE '%v_outcome := cognition_private.evidence_fence_v1(%'
     OR v_src NOT LIKE '%IF v_person_act_possible AND cardinality(v_sources) = 0 AND cardinality(v_lineage) = 0 THEN RETURN NEW; END IF;%' THEN
    RAISE EXCEPTION 'ISR-01 0252: the write fence does not carry the legacy stop after its person-act exemption and its fence';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.thread_understanding_fence_v1(uuid,uuid,uuid,integer,jsonb)'::regprocedure)
       NOT LIKE '%ISR-01 (0252, DEC-10)%' THEN
    RAISE EXCEPTION 'ISR-01 0252: the inline thread-understanding fence does not carry the legacy stop';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)'::regprocedure)
       NOT LIKE '%ISR-01 (0236)%cognition_private.thread_understanding_fence_v1(%' THEN
    RAISE EXCEPTION 'ISR-01 0252: 0236''s inline fence of the thread-understanding writer is missing';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_read_unit_hearing_v1(uuid,uuid[])'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0252, DEC-08)%' OR v_src NOT LIKE '%cognition_private.heard_recording_gone_v1(vs.recording_id)%'
     OR v_src NOT LIKE '%IF v_mode NOT IN (''SHADOW'', ''ACTIVE'') THEN RETURN; END IF;%' THEN
    RAISE EXCEPTION 'ISR-01 0252: the hearing reader lost its 0239 fences or lacks the DEC-08 exclusion';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_prune_cognitive_decisions_v1(integer)'::regprocedure)
       NOT LIKE '%ISR-01 (0252, DEC-10)%' THEN
    RAISE EXCEPTION 'ISR-01 0252: the retention prune does not keep owed work';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgrelid = 'public.conversation_turns'::regclass
        AND t.tgfoid = 'cognition_private.record_held_evidence_owed_v1()'::regprocedure) <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0252: the owed-evidence trigger is not installed';
  END IF;
  -- Every mapped relation exists and carries 0236's fence (or is the inline writer's table): the stop is reachable.
  IF EXISTS (SELECT 1 FROM unnest(ARRAY['public.conversation_unit_focus_semantics', 'public.conversation_emerging_focus_attention_events',
        'public.conversation_thread_semantic_unit_results', 'public.conversation_emerging_focuses', 'public.conversation_reference_handles',
        'public.conversation_reference_resolutions', 'public.conversation_reference_resolution_candidates', 'public.conversation_claim_attributions',
        'public.conversation_threads', 'public.conversation_thread_homes', 'public.conversation_thread_focus_bindings',
        'public.conversation_thread_establishment_events', 'public.conversation_thread_establishment_evidence',
        'public.conversation_thread_identity_evidence', 'public.conversation_thread_lifecycle_events', 'public.conversation_live_focus_transitions',
        'voice_private.call_attention_events', 'public.hypotheses', 'public.hypothesis_updates', 'public.confidence_evaluations',
        'public.thread_reading_bindings', 'public.hypothesis_reading_relationships', 'public.hypothesis_subject_groundings']) r
     WHERE NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgrelid = to_regclass(r)
                         AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0252: a mapped legacy table carries no write fence';
  END IF;
END$$;
