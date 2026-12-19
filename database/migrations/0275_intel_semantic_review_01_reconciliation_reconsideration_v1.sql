-- =====================================================================================================================
-- 0275 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 2 (Topic Intelligence), CORRECTIVE COMPLETION: an open or stale
--        reconciliation item is reconsidered on NEW EVIDENCE, within a bound, to an explicit end; and the hearing of a
--        unit is available to the consolidation. No earlier migration file is edited.
--
-- Authority: the Phase C implementation contract v1 §2 FIX-03 / CA-05 (a live / durable disagreement is reconciled, never
-- settled by expiry alone), §5.4 (additive migrations; every cognitive decision writes its record; work is bounded, never
-- an endless loop), §9.3 / §9.4 (the modes; owed work is never dropped), CA-04 / CA-06 (hearing confidence; evidence
-- ownership), A1-L4 (a result computed on an older version never overwrites a newer assertion); the approval annex §4
-- (the write fence, the read fence); the Product Owner's corrective directive of 2026-12-18: "Provide an
-- evidence-triggered reconsideration mechanism for open and stale reconciliation items. No endless retries and no
-- silently abandoned work", and "make relevant hearing uncertainty available to consolidation".
--
-- THE DEFECT (A). 0271 / 0272: an item whose decision ended STILL_OPEN, or was refused as STALE, or whose work ended with
-- no decision at all, was never offered again. Nothing said so; nothing ended it.
--
-- WHAT THIS MIGRATION MAKES TRUE (every change is a new object or a declared, counted edit of a live definition):
--
--   1. THE EVIDENCE OF AN ITEM. cognition_private.reconciliation_evidence_v1(item): how much committed material bears on
--      the item NOW - the person's own units of the item's conversation, the person's own units (of any conversation)
--      currently attributed to a topic the item names (its durable topics, the live reading's topic), and the ledger
--      revisions of those topics (what a consolidation of them concluded) - behind the read fence (nothing barred, nothing
--      committed while analysis was not permitted). A number, never content. reconciliation_items.evidence_seen is that
--      number as the last judge saw it: set at the detection, at every offer and at every scope read of a reconsidered item. NEW EVIDENCE is
--      "more than was seen" - a count of visible rows, so no clock decides it.
--   2. THE RECONSIDERATION. cognition_private.reconsider_reconciliation_v1 looks at the person's items that are OPEN or
--      STILL_OPEN and have no work in the queue, and for each, under the person's lock:
--        the disagreement no longer exists (the live reading's topic is now among the turn's durable topics)
--                                          -> SUPERSEDED / DISAGREEMENT_GONE (terminal)
--        its reconsiderations are used up  -> UNRESOLVED / RECONSIDERATION_BOUND_REACHED (terminal)
--        new evidence, or its last decision was refused as STALE (the understanding of a topic it names moved)
--                                          -> RE-BASED on the current world (the turn's durable topics, the identity
--                                             version, the staleness instant: rebased_at) and offered ONCE: OPEN, one
--                                             work row, reconsiderations + 1 (RECONSIDERATION_OFFERED)
--        otherwise                         -> nothing, however often it is looked at
--      Each of the three writes ONE content-free decision record (RECONCILIATION / NO_CHANGE / the code above). The bound
--      is cognition_private.consolidation_policy.max_reconsiderations (default 3, 1..3; the operator's act). It is a
--      column of its own: max_attempts bounds the tries of ONE work row after a failure, this bounds how many times ONE
--      disagreement is looked at again - an item costs at most (1 + max_reconsiderations) x max_attempts requests.
--   3. WHAT TRIGGERS IT - evidence being committed, never a clock, never a scan:
--        a. the commit of unit results (every producer: the written exchange, a call half) - AFTER INSERT on
--           public.conversation_thread_semantic_unit_results, for the conversations and topics of the inserted rows.
--           It never fails the commit, and it skips an item a decision holds (that decision's settlement looks again);
--        b. the settlement of consolidation work (DONE or FAILED_OWED): a consolidation of the item's conversation or of
--           a topic it names has just concluded; and the item's own work has just ended (a STALE refusal is re-based and
--           offered here; an exhausted item ends here);
--        c. RECONCILIATION leaving HELD for ACTIVE (after 0272's resume): what arrived under the hold is looked at once.
--      HELD, a mode other than ACTIVE, a pause or a withdrawal: nothing is offered (the evidence stays unseen and counts
--      when the item is next looked at). A LEGACY person has no item: the first statement returns.
--   4. THE STALE RULE reads the re-based instant: public.server_decide_reconciliation_v1 compares with
--      COALESCE(rebased_at, detected_at) (four occurrences; nothing else of the function changes). A reconciliation
--      revision is written by 0242's writer exactly as before: its temporal anchoring is not touched.
--   5. A RECONSIDERED ITEM IS JUDGED ON WHAT IS NEW. For an item with reconsiderations > 0 the scope read adds to the
--      turn's units the newest units (backstop_units x 4 at most) said after it in its conversation or attributed to a
--      topic it names - through the same read fence. The first judgement reads exactly what it read before.
--   6. THE BACKLOG IS READABLE. public.server_reconciliation_backlog_v1(person): items by state and reason, with their
--      reconsiderations - content-free; nothing ends unseen.
--   7. HEARING (B). cognition_private.consolidation_units_v1 answers, per unit, turnId and hearingDoubtful: the committed
--      summary of 0239 says at least one word of the unit is doubtful (doubtful_count > 0 - the preview's own test,
--      0272), behind 0239 / 0252's read fence (the unit and its conversation not barred, not committed while analysis was
--      not permitted - both already the function's - and a Voice Note's recording not gone). A written unit, or a unit
--      with no usable summary, is not doubtful.
--
-- WHAT IS NOT CHANGED: every person today is LEGACY for every responsibility: no item, no work, no effect. 0204's
-- settlement and 0271's detection; the decision's verdicts, its all-or-none and its consent / epoch / suppression
-- refusals; the claim's bounds; 0241's automatic hold (the records written here are NO_CHANGE: they are not failures);
-- 0242's ledger, anchoring and basis rule; 0258's erasure (the new columns leave with their rows; no table is added).
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0275_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0275: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count',
        left(v_edit ->> 'from', 60);
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. The bound, and what an item carries
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.consolidation_policy ADD COLUMN max_reconsiderations integer NOT NULL DEFAULT 3;
ALTER TABLE cognition_private.consolidation_policy ADD CONSTRAINT cognition_consolidation_policy_reconsiderations_check
    CHECK (max_reconsiderations BETWEEN 1 AND 3);

-- The operator's act (no application role): a work bound tuned in configuration, never a criterion of understanding.
CREATE FUNCTION cognition_private.operator_set_reconsideration_bound_v1(p_max_reconsiderations integer)
RETURNS void LANGUAGE sql VOLATILE SET search_path = '' AS $$
  UPDATE cognition_private.consolidation_policy p
     SET max_reconsiderations = COALESCE(p_max_reconsiderations, p.max_reconsiderations), changed_at = clock_timestamp()
   WHERE p.policy_key = 'CONSOLIDATION_V1'
$$;

ALTER TABLE cognition_private.reconciliation_items ADD COLUMN reconsiderations integer NOT NULL DEFAULT 0;
ALTER TABLE cognition_private.reconciliation_items ADD COLUMN evidence_seen integer NOT NULL DEFAULT 0;
ALTER TABLE cognition_private.reconciliation_items ADD COLUMN rebased_at timestamptz;
ALTER TABLE cognition_private.reconciliation_items ADD CONSTRAINT cognition_reconciliation_items_reconsideration_check
    CHECK (reconsiderations BETWEEN 0 AND 3 AND evidence_seen >= 0 AND (rebased_at IS NULL) = (reconsiderations = 0));
-- Two terminal states more: the disagreement no longer exists; the reconsiderations are used up.
ALTER TABLE cognition_private.reconciliation_items DROP CONSTRAINT cognition_reconciliation_items_state_check;
ALTER TABLE cognition_private.reconciliation_items ADD CONSTRAINT cognition_reconciliation_items_state_check
    CHECK (state IN ('OPEN', 'DURABLE_STANDS', 'LIVE_ADOPTED', 'BOTH_REFINED', 'STILL_OPEN', 'DISCARDED', 'SUPERSEDED', 'UNRESOLVED'));
CREATE INDEX cognition_reconciliation_items_waiting_idx ON cognition_private.reconciliation_items (user_id) WHERE state IN ('OPEN', 'STILL_OPEN');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. The evidence of an item: a number
-- ---------------------------------------------------------------------------------------------------------------------
-- The person's own units that bear on the item (its conversation; any conversation, when currently attributed to a topic
-- the item names) as the read fence releases them, and the ledger revisions of those topics. Monotonic in what is
-- committed: a new unit, a unit moved to such a topic, a consolidation's revision of one - each makes it greater.
CREATE FUNCTION cognition_private.reconciliation_evidence_v1(p_item cognition_private.reconciliation_items) RETURNS integer
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_item.user_id) b),
       named AS MATERIALIZED (SELECT DISTINCT t.id FROM unnest(array_append(p_item.durable_thread_ids, p_item.live_thread_ref)) t(id)
                               WHERE t.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)),
       mine AS (SELECT u.id FROM public.conversation_units u
                 WHERE u.user_id = p_item.user_id AND u.session_id = p_item.session_id AND u.source_role = 'USER'
                UNION
                SELECT u.id FROM cognition_private.projected_unit_results_v1(NULL, NULL) r
                  JOIN public.conversation_units u ON u.id = r.cu_id
                 WHERE r.user_id = p_item.user_id AND r.thread_id IN (SELECT n.id FROM named n) AND u.user_id = p_item.user_id AND u.source_role = 'USER')
  SELECT ((SELECT count(*) FROM mine m JOIN public.conversation_units u ON u.id = m.id
            WHERE NOT EXISTS (SELECT 1 FROM bar WHERE (bar.kind = 'UNIT' AND bar.id = u.id) OR (bar.kind = 'SESSION' AND bar.id = u.session_id))
              AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs ee WHERE ee.evidence_id = u.source_turn_id AND NOT ee.analysis_permitted))
        + (SELECT count(*) FROM cognition_private.understanding_revisions n
            WHERE n.user_id = p_item.user_id
              AND (n.thread_id IN (SELECT x.id FROM named x) OR n.related_thread_id IN (SELECT x.id FROM named x))))::integer
$$;

-- At the detection (0271's insert, unedited): what the first judge will have seen at the least.
CREATE FUNCTION cognition_private.reconciliation_evidence_baseline_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.evidence_seen := cognition_private.reconciliation_evidence_v1(NEW);
  RETURN NEW;
END$$;
CREATE TRIGGER cognition_reconciliation_items_evidence_baseline BEFORE INSERT ON cognition_private.reconciliation_items
    FOR EACH ROW EXECUTE FUNCTION cognition_private.reconciliation_evidence_baseline_v1();
-- An item detected before this migration (none exists: every person is LEGACY) is given its baseline as well.
UPDATE cognition_private.reconciliation_items i SET evidence_seen = cognition_private.reconciliation_evidence_v1(i);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. The reconsideration
-- ---------------------------------------------------------------------------------------------------------------------
-- p_every: every waiting item of the person; else the items of conversation p_session_id and those naming a topic of
-- p_thread_ids. Answers how many items it offered again. An item a decision holds is skipped (never waited for).
CREATE FUNCTION cognition_private.reconsider_reconciliation_v1(p_user_id uuid, p_session_id uuid, p_thread_ids uuid[], p_every boolean)
RETURNS integer
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_mode text;
  v_head cognition_private.consent_heads;
  v_item cognition_private.reconciliation_items;
  v_bound integer;
  v_evidence integer;
  v_threads uuid[];
  v_state text;
  v_reason text;
  v_n integer := 0;
BEGIN
  -- A LEGACY person has no item: nothing is locked, nothing is read further.
  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM cognition_private.reconciliation_items i
                                       WHERE i.user_id = p_user_id AND i.state IN ('OPEN', 'STILL_OPEN')) THEN
    RETURN 0;
  END IF;
  -- HELD has no worker (§9.4); SHADOW and LEGACY decide nothing: nothing is offered. The evidence stays unseen.
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'RECONCILIATION') m;
  IF v_mode IS DISTINCT FROM 'ACTIVE' THEN RETURN 0; END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, false);
  IF v_head.user_id IS NULL OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN RETURN 0; END IF;
  -- The mode again, under the lock (a mode change takes it exclusively).
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'RECONCILIATION') m;
  IF v_mode IS DISTINCT FROM 'ACTIVE' THEN RETURN 0; END IF;
  SELECT p.max_reconsiderations INTO v_bound FROM cognition_private.consolidation_policy p WHERE p.policy_key = 'CONSOLIDATION_V1';
  FOR v_item IN
    SELECT i.* FROM cognition_private.reconciliation_items i
     WHERE i.user_id = p_user_id AND i.state IN ('OPEN', 'STILL_OPEN')
       AND (COALESCE(p_every, false) OR i.session_id = p_session_id
            OR array_append(i.durable_thread_ids, i.live_thread_ref) && COALESCE(p_thread_ids, '{}'::uuid[]))
       -- An item in the queue is being considered already.
       AND NOT EXISTS (SELECT 1 FROM cognition_private.consolidation_work w
                        WHERE w.user_id = p_user_id AND w.scope_kind = 'RECONCILIATION' AND w.scope_id = i.id AND w.state IN ('PENDING', 'CLAIMED'))
     ORDER BY i.detected_at, i.id LIMIT 64
       FOR UPDATE OF i SKIP LOCKED
  LOOP
    -- A deleted conversation's items leave with it (0258); one met here in between is not touched.
    CONTINUE WHEN cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_item.session_id);
    -- The world NOW: the durable topics of the item's turn (0204's own derivation, the current projection).
    v_threads := ARRAY(SELECT t FROM voice_private.call_attention_turn_threads_v1(v_item.turn_id) t ORDER BY t LIMIT 64);
    v_evidence := cognition_private.reconciliation_evidence_v1(v_item);
    v_state := NULL;
    IF v_item.live_thread_ref IS NOT NULL AND v_item.live_thread_ref = ANY (v_threads) THEN
      -- The durable reading came to name what the live reading named: there is nothing left to reconcile.
      v_state := 'SUPERSEDED'; v_reason := 'DISAGREEMENT_GONE';
    ELSIF v_item.reconsiderations >= v_bound THEN
      -- Never an endless loop, never dropped: an explicit end, with its record.
      v_state := 'UNRESOLVED'; v_reason := 'RECONSIDERATION_BOUND_REACHED';
    ELSIF v_evidence > v_item.evidence_seen OR v_item.reason_code IS NOT DISTINCT FROM 'STALE' THEN
      -- New evidence (or a decision refused because the understanding of a topic it names moved): the item is RE-BASED on
      -- the current world and offered once more.
      UPDATE cognition_private.reconciliation_items i
         SET state = 'OPEN', reason_code = NULL, reconsiderations = i.reconsiderations + 1, evidence_seen = GREATEST(i.evidence_seen, v_evidence),
             durable_thread_ids = v_threads, rebased_at = clock_timestamp(),
             basis_identity_version = COALESCE((SELECT c.current_version FROM public.conversation_world_thread_identity_clocks c WHERE c.user_id = p_user_id), 0)
       WHERE i.id = v_item.id;
      PERFORM cognition_private.enqueue_consolidation_work_v1(p_user_id, v_item.session_id, 'RECONCILIATION', v_item.id, 'DISAGREEMENT', '{}', NULL, NULL,
          'ACTIVE', v_head.epoch);
      INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
      VALUES (p_user_id, 'RECONCILIATION', 'ACTIVE', 'RECONCILIATION', 'NO_CHANGE', 'RECONSIDERATION_OFFERED', ARRAY[v_item.id], v_item.session_id, v_head.epoch);
      v_n := v_n + 1;
      CONTINUE;
    ELSE
      CONTINUE;   -- no new evidence: nothing, however often the item is looked at
    END IF;
    UPDATE cognition_private.reconciliation_items i SET state = v_state, reason_code = v_reason, decided_at = clock_timestamp() WHERE i.id = v_item.id;
    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
    VALUES (p_user_id, 'RECONCILIATION', 'ACTIVE', 'RECONCILIATION', 'NO_CHANGE', v_reason, ARRAY[v_item.id], v_item.session_id, v_head.epoch);
  END LOOP;
  RETURN v_n;
END$$;

-- 3a. Evidence committed: the unit results of a commit (every producer). Never fails the commit - units are evidence.
CREATE FUNCTION cognition_private.reconsider_on_unit_results_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v record;
BEGIN
  BEGIN
    FOR v IN SELECT n.user_id, n.session_id, COALESCE(array_agg(DISTINCT n.thread_id) FILTER (WHERE n.thread_id IS NOT NULL), '{}'::uuid[]) AS threads
               FROM inserted n GROUP BY n.user_id, n.session_id LOOP
      PERFORM cognition_private.reconsider_reconciliation_v1(v.user_id, v.session_id, v.threads, false);
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    -- Bookkeeping only: the commit stands; the evidence is still unseen and counts when the item is next looked at.
    NULL;
  END;
  RETURN NULL;
END$$;
CREATE TRIGGER conversation_thread_semantic_unit_results_reconsider AFTER INSERT ON public.conversation_thread_semantic_unit_results
    REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION cognition_private.reconsider_on_unit_results_v1();

-- 3b. Consolidation work settled (DONE or FAILED_OWED): a consolidation of the conversation or of the topic concluded, or
--     the item's own work ended. Never fails the settlement.
SELECT pg_temp.isr01_0275_edit('public.server_settle_consolidation_work_v1(uuid,uuid,uuid,text,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  RETURN CASE p_outcome WHEN 'DONE' THEN 'DONE' ELSE 'FAILED_OWED' END;
$e$,
    'to', $e$  -- ISR-01 (0275): what this work concluded may be new evidence for a waiting reconciliation item of the same
  -- conversation or topic; and an item whose own work just ended is looked at (STALE: re-based and offered; used up: ended).
  BEGIN
    PERFORM cognition_private.reconsider_reconciliation_v1(p_user_id, v_w.session_id,
        CASE WHEN v_w.scope_kind = 'TOPIC' THEN ARRAY[v_w.scope_id] ELSE '{}'::uuid[] END, false);
  EXCEPTION WHEN OTHERS THEN
    NULL;   -- bookkeeping only: the settlement stands
  END;
  RETURN CASE p_outcome WHEN 'DONE' THEN 'DONE' ELSE 'FAILED_OWED' END;
$e$)));

-- 3c. RECONCILIATION leaves HELD for ACTIVE (0235's operator act), after 0272's resume of what HELD displaced (the
--     trigger's name sorts after it): what arrived under the hold is looked at once.
CREATE FUNCTION cognition_private.reconsider_on_release_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM cognition_private.reconsider_reconciliation_v1(NEW.user_id, NULL, '{}'::uuid[], true);
  RETURN NULL;
END$$;
CREATE TRIGGER cognition_activation_modes_resume_reconciliation_evidence AFTER UPDATE OF mode ON cognition_private.activation_modes
    FOR EACH ROW WHEN (OLD.mode = 'HELD' AND NEW.mode = 'ACTIVE' AND NEW.responsibility = 'RECONCILIATION')
    EXECUTE FUNCTION cognition_private.reconsider_on_release_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. The stale rule reads the re-based instant (A1-L4, on the world the item was last based on)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0275_edit('public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 4,
    'from', $e$ > v_item.detected_at$e$,
    'to', $e$ > COALESCE(v_item.rebased_at, v_item.detected_at) /* ISR-01 (0275): the instant the item was last based on */$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. What the consolidation reads: a unit's turn and its hearing; a reconsidered item's new material
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0275_edit('cognition_private.consolidation_units_v1(uuid,uuid[])', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$'sp', x.session_position, 'committedAt', x.created_at, 'threadId', x.thread_id)$e$,
    'to', $e$'sp', x.session_position, 'committedAt', x.created_at, 'threadId', x.thread_id,
             'turnId', x.source_turn_id, 'hearingDoubtful', x.hearing_doubtful /* ISR-01 (0275) */)$e$),
  jsonb_build_object('count', 1,
    'from', $e$    FROM (SELECT u.id, u.source_role, u.committed_text, u.session_id, u.session_position, u.created_at, u.ordinal_within_turn,
$e$,
    'to', $e$    FROM (SELECT u.id, u.source_role, u.committed_text, u.session_id, u.session_position, u.created_at, u.ordinal_within_turn,
                 u.source_turn_id,
                 -- ISR-01 (0275): the unit's COMMITTED hearing is doubtful by rule UNIT_HEARING_V1 (0239's summary; the test
                 -- of 0272's preview: at least one doubtful word), behind 0239's read fence (a Voice Note's recording not
                 -- gone; the bar and DEC-08 are this function's own, below). No summary - a written unit - is not doubtful.
                 COALESCE((SELECT h.doubtful_count > 0 FROM cognition_private.unit_hearing_confidences h
                            WHERE h.unit_id = u.id AND h.user_id = p_user_id
                              AND NOT EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources vs
                                               WHERE vs.turn_id = h.source_turn_id AND vs.source_modality = 'VOICE_NOTE'
                                                 AND cognition_private.heard_recording_gone_v1(vs.recording_id))), false) AS hearing_doubtful,
$e$)));

SELECT pg_temp.isr01_0275_edit('public.server_read_consolidation_scope_v1(uuid,uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    v_units := ARRAY(SELECT u.id FROM public.conversation_units u WHERE u.source_turn_id = v_item.turn_id AND u.user_id = p_user_id);
$e$,
    'to', $e$    v_units := ARRAY(SELECT u.id FROM public.conversation_units u WHERE u.source_turn_id = v_item.turn_id AND u.user_id = p_user_id);
    -- ISR-01 (0275): a RECONSIDERED item is judged on what is new - the newest units said after its turn in its
    -- conversation, or attributed to a topic it names (the read fence is consolidation_units_v1's, as for every unit).
    IF v_item.reconsiderations > 0 THEN
      v_units := v_units || ARRAY(
        SELECT u.id FROM public.conversation_units u
         WHERE u.user_id = p_user_id AND u.source_turn_id <> v_item.turn_id
           AND ((u.session_id = v_item.session_id
                 AND u.session_position > COALESCE((SELECT max(t.session_position) FROM public.conversation_units t WHERE t.source_turn_id = v_item.turn_id), 0))
                OR u.id IN (SELECT r.cu_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) r
                             WHERE r.user_id = p_user_id AND r.thread_id = ANY (array_append(v_item.durable_thread_ids, v_item.live_thread_ref))
                               AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', r.thread_id)))
         ORDER BY u.created_at DESC, u.id LIMIT v_bound * 4);
      -- What this judge is shown is what was seen: evidence is new only beyond it. (The FIRST judgement is shown the
      -- turn alone, so what was committed since the detection stays unseen and is offered once that judgement ends.)
      UPDATE cognition_private.reconciliation_items i
         SET evidence_seen = GREATEST(i.evidence_seen, cognition_private.reconciliation_evidence_v1(v_item)) WHERE i.id = v_item.id;
    END IF;
$e$),
  jsonb_build_object('count', 1,
    'from', $e$    v_out := v_out || jsonb_build_object(
      'item', jsonb_build_object($e$,
    'to', $e$    v_out := v_out || jsonb_build_object(
      'reconsiderations', v_item.reconsiderations /* ISR-01 (0275): how many times the item was offered again; beside 'item', whose shape is 0271's */,
      'item', jsonb_build_object($e$)));

DROP FUNCTION pg_temp.isr01_0275_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. The backlog, readable (service_role): nothing ends unseen
-- ---------------------------------------------------------------------------------------------------------------------
-- The person's reconciliation items by state and reason: how many, and how many reconsiderations they took. Content-free.
CREATE FUNCTION public.server_reconciliation_backlog_v1(p_user_id uuid)
RETURNS TABLE (state text, reason_code text, items integer, reconsiderations integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  RETURN QUERY
    SELECT i.state, i.reason_code, count(*)::integer, COALESCE(sum(i.reconsiderations), 0)::integer
      FROM cognition_private.reconciliation_items i
     WHERE i.user_id = p_user_id
     GROUP BY i.state, i.reason_code
     ORDER BY i.state, i.reason_code NULLS FIRST;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Privileges
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
             AND p.proname IN ('operator_set_reconsideration_bound_v1', 'reconciliation_evidence_v1', 'reconciliation_evidence_baseline_v1',
                               'reconsider_reconciliation_v1', 'reconsider_on_unit_results_v1', 'reconsider_on_release_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  ALTER FUNCTION public.server_reconciliation_backlog_v1(uuid) OWNER TO postgres;
  REVOKE ALL ON FUNCTION public.server_reconciliation_backlog_v1(uuid) FROM PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.server_reconciliation_backlog_v1(uuid) TO service_role;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Deploy guard
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'public.server_reconciliation_backlog_v1(uuid)'::regprocedure
                   AND p.prosecdef AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""'] AND p.provolatile = 's'
                   AND has_function_privilege('service_role', p.oid, 'EXECUTE')
                   AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
                   AND NOT EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0)) THEN
    RAISE EXCEPTION 'ISR-01 0275: the backlog reader is not a postgres-owned definer for the server channel only';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0275: an application role executes a cognition_private internal';
  END IF;
  -- Every edited server function keeps its definer identity and its grants (CREATE OR REPLACE keeps both; asserted).
  IF (SELECT count(*) FROM pg_proc p WHERE p.oid IN ('public.server_settle_consolidation_work_v1(uuid,uuid,uuid,text,text)'::regprocedure,
          'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'::regprocedure, 'public.server_read_consolidation_scope_v1(uuid,uuid,uuid)'::regprocedure)
        AND p.prosecdef AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""']
        AND has_function_privilege('service_role', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')) <> 3 THEN
    RAISE EXCEPTION 'ISR-01 0275: an edited server function lost its definer identity or its grants';
  END IF;
  -- The three triggers of the mechanism, each once, enabled.
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND (t.tgrelid, t.tgname) IN (('cognition_private.reconciliation_items'::regclass, 'cognition_reconciliation_items_evidence_baseline'),
                                      ('public.conversation_thread_semantic_unit_results'::regclass, 'conversation_thread_semantic_unit_results_reconsider'),
                                      ('cognition_private.activation_modes'::regclass, 'cognition_activation_modes_resume_reconciliation_evidence'))) <> 3 THEN
    RAISE EXCEPTION 'ISR-01 0275: the reconsideration is not triggered as declared';
  END IF;
  -- The release looks at the evidence AFTER 0272 resumed what HELD displaced (triggers fire in name order).
  IF NOT ('cognition_activation_modes_resume_owed_consolidation' < 'cognition_activation_modes_resume_reconciliation_evidence' COLLATE "C") THEN
    RAISE EXCEPTION 'ISR-01 0275: the release would look at the evidence before the owed work is resumed';
  END IF;
  -- The reconsideration: no item -> returns first; ACTIVE only; the three ends in their order; never waits for a held item.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.reconsider_reconciliation_v1(uuid,uuid,uuid[],boolean)'::regprocedure);
  IF v_src NOT LIKE '%RETURN 0;%server_activation_mode_v1(p_user_id, ''RECONCILIATION'')%lock_person_v1(p_user_id, false)%FOR UPDATE OF i SKIP LOCKED%''DISAGREEMENT_GONE''%''RECONSIDERATION_BOUND_REACHED''%v_evidence > v_item.evidence_seen%rebased_at = clock_timestamp()%enqueue_consolidation_work_v1(%''RECONSIDERATION_OFFERED''%' THEN
    RAISE EXCEPTION 'ISR-01 0275: the reconsideration is not the declared one';
  END IF;
  -- The settlement hook, the stale rule on the re-based instant, the scope read, the units.
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_settle_consolidation_work_v1(uuid,uuid,uuid,text,text)'::regprocedure)
       NOT LIKE '%''CONSOLIDATION_OUTCOME''%reconsider_reconciliation_v1(p_user_id, v_w.session_id,%EXCEPTION WHEN OTHERS THEN%RETURN CASE p_outcome WHEN ''DONE'' THEN ''DONE'' ELSE ''FAILED_OWED'' END;%' THEN
    RAISE EXCEPTION 'ISR-01 0275: the settlement does not look at the waiting reconciliation items as declared';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'::regprocedure);
  IF v_src LIKE '%> v_item.detected_at%'
     OR (length(v_src) - length(replace(v_src, '> COALESCE(v_item.rebased_at, v_item.detected_at)', ''))) / length('> COALESCE(v_item.rebased_at, v_item.detected_at)') <> 4
     OR v_src NOT LIKE '%v_version <> v_item.basis_identity_version%SET state = ''STILL_OPEN'', reason_code = ''STALE''%' THEN
    RAISE EXCEPTION 'ISR-01 0275: the stale rule does not read the re-based instant as declared';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_read_consolidation_scope_v1(uuid,uuid,uuid)'::regprocedure);
  IF v_src NOT LIKE '%IF v_item.reconsiderations > 0 THEN%LIMIT v_bound * 4);%evidence_seen = GREATEST(i.evidence_seen, cognition_private.reconciliation_evidence_v1(v_item))%''reconsiderations'', v_item.reconsiderations%' THEN
    RAISE EXCEPTION 'ISR-01 0275: the scope read of a reconciliation is not the declared one';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.consolidation_units_v1(uuid,uuid[])'::regprocedure);
  IF v_src NOT LIKE '%''turnId'', x.source_turn_id, ''hearingDoubtful'', x.hearing_doubtful%h.doubtful_count > 0 FROM cognition_private.unit_hearing_confidences h%heard_recording_gone_v1(vs.recording_id)%evidence_epochs ee%'
     OR EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'cognition_private.consolidation_units_v1(uuid,uuid[])'::regprocedure AND (p.prosecdef OR p.provolatile <> 's')) THEN
    RAISE EXCEPTION 'ISR-01 0275: the units of a scope do not carry their hearing as declared';
  END IF;
  -- The bound is the policy's, within three; the two ends are states of an item.
  IF (SELECT p.max_reconsiderations FROM cognition_private.consolidation_policy p WHERE p.policy_key = 'CONSOLIDATION_V1') IS DISTINCT FROM 3
     OR NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid = 'cognition_private.reconciliation_items'::regclass
                     AND c.conname = 'cognition_reconciliation_items_state_check' AND c.convalidated
                     AND pg_get_constraintdef(c.oid) LIKE '%''SUPERSEDED''%''UNRESOLVED''%') THEN
    RAISE EXCEPTION 'ISR-01 0275: the bound or the terminal states are not the declared ones';
  END IF;
  -- Nothing is activated by this migration.
  IF EXISTS (SELECT 1 FROM cognition_private.reconciliation_items i WHERE i.reconsiderations > 0 OR i.state IN ('SUPERSEDED', 'UNRESOLVED')) THEN
    RAISE EXCEPTION 'ISR-01 0275: an item was reconsidered before any evidence could trigger it';
  END IF;
END$$;
