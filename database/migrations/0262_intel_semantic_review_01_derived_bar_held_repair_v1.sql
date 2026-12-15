-- =====================================================================================================================
-- 0262 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 G2 CLOSURE ROUND, package d4: THE EXACT DERIVED-KNOWLEDGE BAR (§6A) and
--        THE REVIEWED OPERATOR REPAIR PATH UNDER HELD (§4). Provisional number (integration may renumber it).
--
-- Authority (binding order): the Product Owner's Final Decisions & G2 Closure Directions (2026-12-15,
-- docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_FINAL_PO_DECISIONS_G2_CLOSURE_v1.md) §4 and §6A; the
-- Final Corrective Decisions DEC-14 (independent knowledge identity: "keep knowledge that is supported by independent, valid
-- evidence; remove deleted evidence and re-evaluate the knowledge; prevent deleted content from returning through the
-- identity or through derived evidence; delete knowledge that no longer has valid evidence") and B-6 (HELD); DEC-10 / DEC-11;
-- the Phase C contract §9.3 / §9.4 ("Faulty assertions already written: corrected forward by a superseding assertion ... or
-- by a bulk revert ... operation"; "No reactivation of deleted or disproven knowledge").
--
-- §6A. THE GAP (pre-existing since 0249, reported by package c1 with 0259): 0249's derived Readings
-- (readings_resting_on_barred_memories_v1, one branch of 0259's one relation barred_set_v1) started from the FORGET MARKS
-- only. A Reading whose only supporting Memory is barred for another reason - a Memory KEPT by an open owner-deletion run
-- (0256, DEC-14 K5: barred while the run is PENDING / EXPANDED) or a Memory in an owner deletion's closure - was not barred:
-- it stayed readable through the hybrid search, the index work reader, both API filters, the topic page and every write
-- fence while the evidence it rests on was barred.
--   THE FIX (one counted edit of the ONE definition, so every reader inherits it): the derived Readings start from EVERY
--   Memory the person's bar holds (0259's barred_subjects_v1: the marks of both reasons, the owner-deletion closures, the
--   open-run kept Memories). The rest of 0249's rule is unchanged: a Reading citing such a Memory (supporting or
--   contradicting) is barred when no supporting Memory of it is alive (existing, outside a FORGET's chain closure, unbarred)
--   and it is bound to no unbarred topic. The FORGET chain closure stays computed from the marks only, as before.
--   Nothing that was barred is un-barred (the starting set only grows); a person with no barred Memory is unchanged.
-- DEC-14 AFTER THE RUN. When the run completes, its kept Memory is read again (K5), so a Reading resting on it is read again
--   too - correctly: the kept Memory IS independent valid evidence (DEC-14: "keep knowledge that is supported by
--   independent, valid evidence"). A Reading that ALSO rested on the deleted evidence (0247's READING_KEPT, kept by the
--   multi-source rule) is RE-EVALUATED. That re-evaluation ran at step 7, while the run was still open - now that such a
--   Reading is barred during the run, 0236's write fence would refuse its re-evaluation (DISCARDED_SUPPRESSED) and the
--   Reading would come back un-evaluated. So the re-evaluation moves to the run's COMPLETION, in the transaction that ends
--   the run (two counted edits: erasure_step_v1 step 7 loses the call, erase_run_v1 makes it when the run is ERASED /
--   BLOCKED): a kept Reading is never revived without its re-evaluation. A Reading resting only on deleted evidence is in
--   the closure and erased (unchanged); a deleted Memory stays barred for good through its closure rows, so deleted content
--   never returns through a Reading that cites it.
--
-- §4. HELD AND THE OPERATOR REPAIR PATH. Default (kept): under HELD STEWARDSHIP an OPERATOR revision (a bulk revert) is
-- HELD_OWED (0242 / 0258: a content-free decision record; the revision itself is not written). Added: an independent,
-- authorized administrative repair path, public.server_apply_reviewed_operator_repair_v1 (service_role only, the 0235 /
-- 0242 decision-record pattern):
--   - REVIEW: refused without an explicit review naming the operator and a DISTINCT reviewer (ids only) with a reason code
--     (REPAIR_REVIEW_REQUIRED / REPAIR_REVIEWER_NOT_DISTINCT); the review is recorded, append-only, in
--     cognition_private.operator_repair_reviews (ids and codes only), whose own CHECK refuses operator = reviewer too.
--   - SCOPE: only while STEWARDSHIP is HELD for the person (REPAIR_STEWARDSHIP_NOT_HELD otherwise), only OPERATOR revisions,
--     and only one that IS held: an unsettled HELD_OWED record of that revision and topic (REPAIR_NOT_HELD_OWED otherwise).
--   - EVIDENCE INTEGRITY: a revision resting on an evidence item applies only while that item is still valid - the
--     person's, passing 0238's rule, no reference on a barred unit or conversation (REPAIR_EVIDENCE_NOT_VALID); the ledger
--     row is written through 0236's knowledge write fence (consent, epochs, every subject unbarred) and 0242's validation
--     and resurrection guard (no subject of any erasure closure), so deleted or barred knowledge is never revived.
--   - NO RESTART: it changes no mode and calls no writer: STEWARDSHIP stays HELD, the stewardship writer and the ordinary
--     revision writer keep answering HELD_OWED, and 0252 / 0258's legacy stops are untouched.
--   - RECORDS: one content-free decision record per revision (STEWARDSHIP, HELD, UNDERSTANDING_REVISION, its outcome,
--     subject_ids [revision, topic, review]); it settles the held record (0241's settlement rule). PRIVACY: codes and ids
--     only - nothing is logged, no text leaves the function.
--
-- NOTHING IS ACTIVATED: every person stays LEGACY, the consent catalogue stays empty, no provider is called.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0262_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0262: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. §6A: THE DERIVED READINGS START FROM EVERY BARRED MEMORY (0249's function, one branch of 0259's barred_set_v1)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0262_edit('cognition_private.readings_resting_on_barred_memories_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  v_links text[];
$e$,
    'to', $e$  v_links text[];
  -- ISR-01 (0262, §6A): every Memory the person's bar holds - the marks, the owner-deletion closures and the open-run kept
  -- Memories (0256 K5) - not only the marked ones (barred_subjects_v1, the one definition).
  v_held uuid[] := ARRAY(SELECT b.id FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = 'MEMORY');
$e$),
  jsonb_build_object('count', 1,
    'from', $e$  IF p_user_id IS NULL OR cardinality(v_barred) = 0 THEN RETURN '{}'::uuid[]; END IF;
$e$,
    'to', $e$  IF p_user_id IS NULL OR cardinality(v_held) = 0 THEN RETURN '{}'::uuid[]; END IF;   -- ISR-01 (0262, §6A): v_held holds v_barred
$e$),
  jsonb_build_object('count', 1,
    'from', $e$  v_links := ARRAY(SELECT 'memory:' || x::text FROM unnest(v_barred) x);
$e$,
    'to', $e$  v_links := ARRAY(SELECT 'memory:' || x::text FROM unnest(v_held) x);   -- ISR-01 (0262, §6A): resting on any barred Memory
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. DEC-14: A KEPT READING IS RE-EVALUATED WHEN THE RUN ENDS (its kept Memories read again), never refused and revived
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0262_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    -- ISR-01 (0247) DEC-05: the Readings kept on independent support, re-evaluated by the existing confidence core.
    PERFORM cognition_private.erasure_reevaluate_kept_readings_v1(p_run);
$e$,
    'to', $e$    -- ISR-01 (0247) DEC-05: the Readings kept on independent support, re-evaluated by the existing confidence core -
    -- ISR-01 (0262, §6A / DEC-14): at the run's completion (erase_run_v1), once its kept Memories are read again; while the
    -- run is open such a Reading may be barred (derived), and 0236's fence would refuse its re-evaluation.
$e$)));

SELECT pg_temp.isr01_0262_edit('cognition_private.erase_run_v1(uuid,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$        IF v_state <> 'EXPANDED' THEN
          INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code,
$e$,
    'to', $e$        IF v_state <> 'EXPANDED' THEN
          -- ISR-01 (0262, §6A / DEC-14): the Readings kept on independent support (READING_KEPT) are re-evaluated by the
          -- existing confidence core in the transaction that ends the run - its kept Memories are read again from here on,
          -- so no kept Reading is revived without its re-evaluation (idempotent: one decision record per Reading and run).
          PERFORM cognition_private.erasure_reevaluate_kept_readings_v1(v_run);
          INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code,
$e$)));

DROP FUNCTION pg_temp.isr01_0262_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. §4: THE REVIEW RECORD (append-only; ids and codes only)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.operator_repair_reviews (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    responsibility text NOT NULL DEFAULT 'STEWARDSHIP',
    operator_id uuid NOT NULL,
    reviewer_id uuid NOT NULL,
    reason_code text NOT NULL,
    revision_ids uuid[] NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_operator_repair_reviews_pk PRIMARY KEY (id),
    CONSTRAINT cognition_operator_repair_reviews_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_operator_repair_reviews_responsibility_check CHECK (responsibility = 'STEWARDSHIP'),
    CONSTRAINT cognition_operator_repair_reviews_distinct_check CHECK (operator_id <> reviewer_id),
    CONSTRAINT cognition_operator_repair_reviews_reason_check CHECK (reason_code ~ '^[A-Z][A-Z0-9_]{2,63}$'),
    CONSTRAINT cognition_operator_repair_reviews_bounds_check CHECK (cardinality(revision_ids) BETWEEN 1 AND 64)
);
CREATE INDEX cognition_operator_repair_reviews_user_idx ON cognition_private.operator_repair_reviews (user_id, recorded_at);
ALTER TABLE cognition_private.operator_repair_reviews OWNER TO postgres;
ALTER TABLE cognition_private.operator_repair_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.operator_repair_reviews FROM PUBLIC;
-- Append-only for every role (0235's guard; the account erasure alone deletes, through its cascade).
CREATE TRIGGER cognition_operator_repair_reviews_append_only BEFORE UPDATE OR DELETE ON cognition_private.operator_repair_reviews
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.operator_repair_reviews', 'ACCOUNT_CASCADE');

-- An evidence item still valid for a repair: the person's, passing 0238's rule, no reference on a barred unit or conversation.
CREATE FUNCTION cognition_private.operator_repair_evidence_valid_v1(p_user_id uuid, p_item_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.evidence_items i WHERE i.id = p_item_id AND i.user_id = p_user_id)
     AND cognition_private.evidence_item_refusal_v1(p_item_id) IS NULL
     AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references r
                       LEFT JOIN public.conversation_units cu ON cu.id = r.cu_id
                      WHERE r.item_id = p_item_id
                        AND (cu.id IS NULL
                             OR cognition_private.subject_barred_v1(p_user_id, 'UNIT', cu.id)
                             OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', cu.session_id)))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. §4: THE REVIEWED REPAIR OF HELD OPERATOR REVERTS (service_role)
-- ---------------------------------------------------------------------------------------------------------------------
-- Outcomes per revision: APPLIED | REJECTED | DISCARDED_SUPPRESSED | DISCARDED_CONSENT_CHANGED | SKIPPED_NOT_PERMITTED (the
-- ledger's own verdicts, as 0242's writer maps them) | REFUSED (not a held operator revert: nothing written). A refused
-- review answers one REFUSED row with no revision and writes nothing.
CREATE FUNCTION public.server_apply_reviewed_operator_repair_v1(p_user_id uuid, p_review jsonb, p_revisions jsonb)
RETURNS TABLE (outcome text, reason_code text, revision_id uuid, review_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_operator uuid;
  v_reviewer uuid;
  v_reason text;
  v_review uuid;
  v_rev jsonb;
  v_id uuid;
  v_thread uuid;
  v_session uuid;
  v_outcome text;
  v_code text;
  v_message text;
  v_detail text;
  v_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
  IF p_user_id IS NULL OR p_revisions IS NULL OR jsonb_typeof(p_revisions) <> 'array'
     OR jsonb_array_length(p_revisions) NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  FOR v_rev IN SELECT x FROM jsonb_array_elements(p_revisions) x LOOP
    IF jsonb_typeof(v_rev) <> 'object' OR NOT (v_rev ? 'basisRevisionId') OR coalesce(v_rev ->> 'revisionId', '') !~ v_uuid
       OR coalesce(v_rev ->> 'threadId', '') !~ v_uuid
       OR EXISTS (SELECT 1 FROM jsonb_object_keys(v_rev) k WHERE k NOT IN ('revisionId', 'kind', 'author', 'reasonCode', 'threadId',
            'relatedThreadId', 'relation', 'subjectCuId', 'subjectFocusId', 'readingId', 'nameText', 'reinstatesRevisionId',
            'basisRevisionId', 'evidenceItemId', 'sessionId', 'sourceCuId', 'promptVersion', 'model', 'reasoningEffort')) THEN
      RAISE EXCEPTION 'COGNITION_REVISION_FIELD_NOT_ALLOWED' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  -- THE REVIEW: an explicit record naming the operator and a distinct reviewer, with a reason code. Ids and codes only.
  IF p_review IS NULL OR jsonb_typeof(p_review) <> 'object'
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_review) k WHERE k NOT IN ('operatorId', 'reviewerId', 'reasonCode'))
     OR coalesce(p_review ->> 'operatorId', '') !~ v_uuid OR coalesce(p_review ->> 'reviewerId', '') !~ v_uuid
     OR coalesce(p_review ->> 'reasonCode', '') !~ '^[A-Z][A-Z0-9_]{2,63}$' THEN
    RETURN QUERY SELECT 'REFUSED'::text, 'REPAIR_REVIEW_REQUIRED'::text, NULL::uuid, NULL::uuid;
    RETURN;
  END IF;
  v_operator := (p_review ->> 'operatorId')::uuid;
  v_reviewer := (p_review ->> 'reviewerId')::uuid;
  v_reason := p_review ->> 'reasonCode';
  IF v_operator = v_reviewer THEN
    RETURN QUERY SELECT 'REFUSED'::text, 'REPAIR_REVIEWER_NOT_DISTINCT'::text, NULL::uuid, NULL::uuid;
    RETURN;
  END IF;
  -- THE SCOPE: STEWARDSHIP HELD for the person (ACTIVE uses the ordinary writer; LEGACY writes nothing). No mode changes.
  IF (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, 'STEWARDSHIP') m) IS DISTINCT FROM 'HELD' THEN
    RETURN QUERY SELECT 'REFUSED'::text, 'REPAIR_STEWARDSHIP_NOT_HELD'::text, NULL::uuid, NULL::uuid;
    RETURN;
  END IF;
  INSERT INTO cognition_private.operator_repair_reviews (user_id, operator_id, reviewer_id, reason_code, revision_ids)
  VALUES (p_user_id, v_operator, v_reviewer, v_reason,
          ARRAY(SELECT (x ->> 'revisionId')::uuid FROM jsonb_array_elements(p_revisions) x))
  RETURNING id INTO v_review;

  FOR v_rev IN SELECT x FROM jsonb_array_elements(p_revisions) x LOOP
    v_id := (v_rev ->> 'revisionId')::uuid;
    v_thread := (v_rev ->> 'threadId')::uuid;
    v_session := (v_rev ->> 'sessionId')::uuid;
    v_code := NULL;
    -- An operator revert only, and one that IS held: an unsettled HELD_OWED record of this revision and topic.
    IF v_rev ->> 'author' IS DISTINCT FROM 'OPERATOR' THEN
      RETURN QUERY SELECT 'REFUSED'::text, 'REPAIR_NOT_AN_OPERATOR_REVISION'::text, v_id, v_review;
      CONTINUE;
    END IF;
    IF EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r WHERE r.id = v_id) THEN
      -- A replay answers as recorded (the ledger is append-only); another person's id is refused.
      IF EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r WHERE r.id = v_id AND r.user_id = p_user_id) THEN
        RETURN QUERY SELECT 'APPLIED'::text, 'REPAIR_ALREADY_APPLIED'::text, v_id, v_review;
      ELSE
        RETURN QUERY SELECT 'REFUSED'::text, 'REVISION_CONFLICT'::text, v_id, v_review;
      END IF;
      CONTINUE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM cognition_private.decision_records d
                    WHERE d.user_id = p_user_id AND d.responsibility = 'STEWARDSHIP' AND d.decision_kind = 'UNDERSTANDING_REVISION'
                      AND d.outcome = 'HELD_OWED' AND d.subject_ids[1] = v_id AND d.subject_ids[2] = v_thread
                      AND cognition_private.owed_unsettled_v1(d)) THEN
      RETURN QUERY SELECT 'REFUSED'::text, 'REPAIR_NOT_HELD_OWED'::text, v_id, v_review;
      CONTINUE;
    END IF;
    -- EVIDENCE INTEGRITY: the evidence item it rests on must still be valid.
    IF v_rev ->> 'evidenceItemId' IS NOT NULL
       AND NOT cognition_private.operator_repair_evidence_valid_v1(p_user_id, (v_rev ->> 'evidenceItemId')::uuid) THEN
      v_outcome := 'REJECTED';
      v_code := 'REPAIR_EVIDENCE_NOT_VALID';
    ELSE
      -- The ledger row, through 0236's knowledge write fence and 0242's validation and resurrection guard.
      BEGIN
        INSERT INTO cognition_private.understanding_revisions (id, user_id, revision_kind, author, reason_code, thread_id, related_thread_id,
            relation, subject_cu_id, subject_focus_id, reading_id, name_text, reinstates_revision_id, supersedes_revision_id, evidence_item_id,
            anchor_session_id, anchor_sp, source_cu_id, prompt_version, model, reasoning_effort)
        VALUES (v_id, p_user_id, v_rev ->> 'kind', 'OPERATOR', v_rev ->> 'reasonCode', v_thread,
            (v_rev ->> 'relatedThreadId')::uuid, v_rev ->> 'relation', (v_rev ->> 'subjectCuId')::uuid,
            (v_rev ->> 'subjectFocusId')::uuid, (v_rev ->> 'readingId')::uuid, v_rev ->> 'nameText',
            (v_rev ->> 'reinstatesRevisionId')::uuid, (v_rev ->> 'basisRevisionId')::uuid, (v_rev ->> 'evidenceItemId')::uuid,
            v_session, CASE WHEN v_session IS NOT NULL THEN 1 END /* replaced by the Session's head in the BEFORE trigger */,
            (v_rev ->> 'sourceCuId')::uuid, v_rev ->> 'promptVersion', v_rev ->> 'model', v_rev ->> 'reasoningEffort');
        v_outcome := 'APPLIED';
        v_code := 'OPERATOR_REPAIR_REVIEWED';
      EXCEPTION
        WHEN check_violation OR not_null_violation OR foreign_key_violation THEN
          GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
          v_outcome := 'REJECTED';
          v_code := CASE WHEN v_message ~ '^REVISION_[A-Z_]{3,55}$' THEN v_message ELSE 'REVISION_MALFORMED' END;
        WHEN object_not_in_prerequisite_state THEN
          GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_detail = PG_EXCEPTION_DETAIL;
          IF v_message = 'COGNITION_ERASED_SUBJECT_CANNOT_RETURN' THEN
            v_outcome := 'DISCARDED_SUPPRESSED';
          ELSIF v_message = 'COGNITION_KNOWLEDGE_DISCARDED' THEN
            v_outcome := CASE v_detail WHEN 'DISCARD_CONSENT_CHANGED' THEN 'DISCARDED_CONSENT_CHANGED'
                                       WHEN 'DISCARD_SUPPRESSED' THEN 'DISCARDED_SUPPRESSED' ELSE 'SKIPPED_NOT_PERMITTED' END;
          ELSE
            RAISE;
          END IF;
          v_code := NULL;
      END;
    END IF;
    -- One content-free record per revision; it settles the held record (0241's rule: a later record of its kind and item).
    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id)
    VALUES (p_user_id, 'STEWARDSHIP', 'HELD', 'UNDERSTANDING_REVISION', v_outcome, v_code, ARRAY[v_id, v_thread, v_review],
            CASE WHEN EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = v_session AND s.user_id = p_user_id) THEN v_session END);
    RETURN QUERY SELECT v_outcome, v_code, v_id, v_review;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PRIVILEGES: the repair is service_role's alone; the internals and the review table no application role's
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION cognition_private.operator_repair_evidence_valid_v1(uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION cognition_private.operator_repair_evidence_valid_v1(uuid,uuid) FROM PUBLIC;
ALTER FUNCTION public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb) FROM anon;
    REVOKE ALL ON FUNCTION cognition_private.operator_repair_evidence_valid_v1(uuid,uuid) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb) FROM authenticated;
    REVOKE ALL ON FUNCTION cognition_private.operator_repair_evidence_valid_v1(uuid,uuid) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb) TO service_role;
    REVOKE ALL ON FUNCTION cognition_private.operator_repair_evidence_valid_v1(uuid,uuid) FROM service_role;
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD: this migration's edits present; every earlier marked line kept; nothing reachable that should not be
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  -- §6A: the derived Readings start from the one definition's barred Memories; 0259's probe and the text join kept.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.readings_resting_on_barred_memories_v1(uuid)'::regprocedure);
  IF strpos(v_src, 'cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = ''MEMORY''') = 0
     OR strpos(v_src, 'FROM unnest(v_held) x);   -- ISR-01 (0262, §6A)') = 0
     OR strpos(v_src, 'cardinality(v_held) = 0') = 0
     OR strpos(v_src, 'v_closure := v_barred || cognition_private.memory_deletion_closure_v1(p_user_id, v_barred);') = 0
     OR strpos(v_src, 'THEN substr(e, 8)::uuid END') = 0
     OR strpos(v_src, 'AND e = ''memory:'' || m.id::text') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0262: the derived Readings lost an edit';
  END IF;
  -- The one relation keeps 0249's marked line verbatim (0259's guard), and the relations stay inlinable.
  IF strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.barred_set_v1(uuid)'::regprocedure),
            'cognition_private.readings_resting_on_barred_memories_v1(p_user_id)) r(id) UNION ALL -- ISR-01 0249 DEC-11: derived Readings') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.owner_deletion_closure_v1(uuid)'::regprocedure),
               '-- ISR-01 (0256) DEC-14 (K5): a kept topic / Memory, until the run has detached its deleted origin.') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0262: the one relation lost a marked line';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN ('cognition_private.barred_subjects_v1(uuid)'::regprocedure,
                 'cognition_private.barred_set_v1(uuid)'::regprocedure, 'cognition_private.unbarred_knowledge_items_v1(uuid)'::regprocedure)
               AND (p.prosecdef OR p.proconfig IS NOT NULL OR p.provolatile = 'v' OR p.proisstrict)) THEN
    RAISE EXCEPTION 'ISR-01 0262: a bar relation is not inlinable';
  END IF;
  -- DEC-14: the kept-Reading re-evaluation is made once, at the run's completion; every earlier edit of the step is kept.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure);
  IF strpos(v_src, 'erasure_reevaluate_kept_readings_v1(') > 0
     OR strpos(v_src, 'erasure_detach_kept_origins_v1(p_run)') = 0 OR strpos(v_src, 'erasure_reevaluate_evidence_items_v1(p_run)') = 0
     OR strpos(v_src, 'erasure_withdraw_replays_v1(p_run)') = 0 OR strpos(v_src, 'erase_session_replays_and_voice_v1(p_run)') = 0
     OR strpos(v_src, 'erase_knowledge_embeddings_v1(p_run)') = 0 OR strpos(v_src, 'erasure_understanding_revisions_v1(r)') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0262: the erasure step lost an edit, or still re-evaluates while the run is open';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erase_run_v1(uuid,integer)'::regprocedure);
  IF (length(v_src) - length(replace(v_src, 'erasure_reevaluate_kept_readings_v1(v_run)', ''))) / length('erasure_reevaluate_kept_readings_v1(v_run)') <> 1
     OR strpos(v_src, 'AND v_run.withdrawn_at IS NOT NULL   -- ISR-01 (0257, DEC-17)') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0262: the run completion does not re-evaluate the kept Readings once, or lost 0257''s edit';
  END IF;
  -- §4: the default stays: under HELD the ordinary writer holds the operator (0258's line, unedited).
  IF strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_record_understanding_revision_v1(uuid,jsonb)'::regprocedure),
            'IF v_mode = ''HELD'' AND v_author <> ''PERSON'' THEN') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0262: the revision writer no longer holds OPERATOR acts under HELD';
  END IF;
  -- The repair changes no mode and calls no writer.
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)'::regprocedure)
       ~ 'change_mode_v1|operator_set_activation_mode_v1|activation_modes|server_record_understanding_revision_v1|set_config' THEN
    RAISE EXCEPTION 'ISR-01 0262: the repair path must not change a mode or call a writer';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0262: the repair is service_role''s alone';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0262: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
               AND has_table_privilege(r.rolname, 'cognition_private.operator_repair_reviews', 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0262: an application role holds a direct privilege on the review records';
  END IF;
END$$;
