-- =====================================================================================================================
-- 0271 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 2 (Topic Intelligence), WP2.2 / WP2.3: CONSOLIDATION WORK,
--        RECONCILIATION, and the live hints of the interpretation. Closes 0270's declared residual.
--
-- Authority: the Phase C implementation contract v1 §5.4 (additive migrations; every account-linked table registered for
-- erasure; three attempts remain the bound; every cognitive decision writes its record), §6.2 WP2.1 ("provisional live
-- understanding"), WP2.2 (the CONSOLIDATION role: affected scope only, a work bound tuned in configuration and never a
-- criterion of understanding - FIX-01 step 3), WP2.3 (FIX-03 / CA-05: the live reading reconciled with the durable one,
-- never settled by expiry alone; A1-L4: a result computed on an older version never overwrites a newer assertion),
-- §9.3 / §9.4 (the modes), the approval annex §4 (the write fence, the read fence; consent states and suppression marks
-- are outside the activation modes).
--
-- WHAT THIS MIGRATION MAKES TRUE (every change is a new object or a declared, counted edit of a live definition):
--
--   1. 0270'S RESIDUAL IS CLOSED. 0270's wrappers test ACTIVE before the person's lock; a mode change ACTIVE -> LEGACY /
--      SHADOW committed between that test and the fence let the marked write proceed as a present-writer write. Two
--      counted edits: 0236's write fence and the thread-understanding writer's inline fence now refuse a MARKED write to an
--      INTERPRETATION table whenever 0252's stop does not apply to the person (the mode is not ACTIVE and not HELD) -
--      PT409 COGNITION_KNOWLEDGE_DISCARDED, DETAIL DISCARD_INTERPRETATION_NOT_ACTIVE. Both read the mode after the fence
--      proceeded, under the person's lock (a mode change takes it exclusively). 0270 itself is not edited. An unmarked
--      write, and every refusal of the fence itself, is exactly as before; HELD with the marker is still 0252's stop.
--   2. THE LIVE READING KEEPS RUNNING UNDER RECONCILIATION ACTIVE (7.3a). Reconciliation replaces settlement by expiry,
--      not the live reading: two counted edits make 0252's stop of voice_private.call_attention_events (the one table
--      mapped to RECONCILIATION) apply under HELD only, and server_legacy_writer_stops_v1 no longer reports RECONCILIATION
--      for an ACTIVE person. Every other responsibility is stopped under ACTIVE and HELD exactly as before.
--   3. CONSOLIDATION WORK (WP2.2). cognition_private.consolidation_policy (one row: backstop_units 12, max_attempts 3,
--      lease_seconds 120; an operator act, no application role) and cognition_private.consolidation_work - content-free
--      rows (ids, vocabulary, counters, instants), one OPEN row per (person, scope kind, scope id): a second trigger for
--      the same scope merges its signals. Rows leave with the account (cascade, registered), with their conversation's
--      deletion and with the withdrawal (0258's erase_owed_work_v1, one counted edit), and a TOPIC row with its topic's
--      deletion (a trigger on the mark).
--        public.server_enqueue_consolidation_v1(person, work)            NOT_ACTIVE | SKIPPED_NOT_PERMITTED | HELD_OWED |
--                                                                        DISCARDED_SUPPRESSED | NOT_FOUND | ENQUEUED | MERGED |
--                                                                        ALREADY_CONSOLIDATED (a closed EPISODE offered again)
--        public.server_consolidation_backstop_v1(person, session)        how many BACKSTOP rows it enqueued
--        public.server_claim_consolidation_work_v1(token)                one row or none; counts the attempt; bounded
--        public.server_read_consolidation_scope_v1(person, work, token)  what the consolidation judges on (read fence)
--        public.server_settle_consolidation_work_v1(...)                 DONE | RETRY | FAILED | FAILED_OWED | DISCARDED | NOT_HOLDER
--   4. RECONCILIATION (WP2.3). cognition_private.reconciliation_items (content-free: ids, 0204's subject key, a version,
--      a state; the label stays in 0204's table). ONE counted edit of voice_private.settle_call_attention_half_v1 calls
--      cognition_private.reconcile_settled_subject_v1 for each subject it closed: LEGACY and HELD - nothing (the function
--      returns before reading anything but the person's one mode row); SHADOW - one RECONCILIATION_SHADOW decision record
--      (AGREE / DIFFER); ACTIVE - a disagreement on a COMPLETE half whose turn has a unit of the person opens one item and
--      enqueues one RECONCILIATION work row, in the settlement's transaction. The subject is closed in the provisional
--      layer exactly as before in every mode.
--        public.server_decide_reconciliation_v1(person, item, token, decision)  APPLIED | NO_CHANGE | STALE | STILL_OPEN |
--                                                                               DISCARDED | HELD_OWED | NOT_HOLDER
--      A decision is one transaction under the person's lock; its revisions go through 0242's own writer (author
--      RECONCILIATION), all or none; a re-attribution of a unit or strand that has a NEWER revision or binding than the
--      item's detection is refused STALE and nothing is overwritten (A1-L4).
--   5. LIVE HINTS (7.4). public.server_read_call_attention_hints_v1(person, call, call turn, half): the subjects of the
--      call's live attention that were open within that numbered turn's half - never one opened after it.
--
-- WHAT IS NOT CHANGED: every person today is LEGACY for every responsibility - nothing is enqueued, claimed, reconciled
-- or hinted for them, and the settlement closes their subjects exactly as before. 0270; 0236's fence outcomes and their
-- order; 0252's stop for every unmarked writer of every other table; 0242's ledger and its writer (called, never
-- edited); 0204's tables and its settlement's own statements; the consent states and the suppression marks.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0271_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0271: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. 0270's residual: a marked write is the interpretation writer's, and only an ACTIVE person has one
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0271_edit('cognition_private.knowledge_write_fence_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  IF cognition_private.legacy_writer_stopped_v1((v_row ->> 'user_id')::uuid, TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) THEN
$e$,
    'to', $e$  -- ISR-01 (0271): a MARKED write is the interpretation writer's (0270). Where 0252's stop does not apply to the person
  -- (the mode is neither ACTIVE nor HELD: it changed after the wrapper's test), it has no writer - it never lands as the
  -- present writer's. Read here, after the fence proceeded, under the person's lock.
  IF cognition_private.interpretation_writer_v1()
     AND cognition_private.legacy_writer_responsibility_v1(TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) IS NOT DISTINCT FROM 'INTERPRETATION'
     AND NOT cognition_private.legacy_writer_stopped_v1((v_row ->> 'user_id')::uuid, TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) THEN
    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = 'DISCARD_INTERPRETATION_NOT_ACTIVE';
  END IF;
  IF cognition_private.legacy_writer_stopped_v1((v_row ->> 'user_id')::uuid, TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) THEN
$e$)));

SELECT pg_temp.isr01_0271_edit('cognition_private.thread_understanding_fence_v1(uuid,uuid,uuid,integer,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  IF v_outcome = 'PROCEED' AND cognition_private.legacy_writer_stopped_v1(p_user_id, 'public.conversation_thread_semantic_names')$e$,
    'to', $e$  -- ISR-01 (0271): the marked writer of a person whose INTERPRETATION is neither ACTIVE nor HELD has no writer.
  IF v_outcome = 'PROCEED' AND cognition_private.interpretation_writer_v1()
     AND NOT cognition_private.legacy_writer_stopped_v1(p_user_id, 'public.conversation_thread_semantic_names') THEN
    RETURN 'DISCARD_INTERPRETATION_NOT_ACTIVE';
  END IF;
  IF v_outcome = 'PROCEED' AND cognition_private.legacy_writer_stopped_v1(p_user_id, 'public.conversation_thread_semantic_names')$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. The live reading is stopped under RECONCILIATION HELD only (7.3a)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0271_edit('cognition_private.legacy_writer_stopped_v1(uuid,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$                    AND m.mode IN ('ACTIVE', 'HELD'))$e$,
    'to', $e$                    -- ISR-01 (0271, WP2.3): RECONCILIATION replaces settlement by expiry, not the live reading: its one
                    -- table (the call's live attention) is stopped under HELD only.
                    AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility <> 'RECONCILIATION')))$e$)));

SELECT pg_temp.isr01_0271_edit('cognition_private.legacy_stopped_responsibilities_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$   WHERE m.user_id = p_user_id AND m.mode IN ('ACTIVE', 'HELD')$e$,
    'to', $e$   WHERE m.user_id = p_user_id
     -- ISR-01 (0271, WP2.3): the live reading keeps running under RECONCILIATION ACTIVE (stopped under HELD only).
     AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility <> 'RECONCILIATION'))$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Consolidation work (WP2.2)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.consolidation_policy (
    policy_key text NOT NULL,
    backstop_units integer NOT NULL DEFAULT 12,
    max_attempts integer NOT NULL DEFAULT 3,
    lease_seconds integer NOT NULL DEFAULT 120,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_consolidation_policy_pk PRIMARY KEY (policy_key),
    CONSTRAINT cognition_consolidation_policy_singleton_check CHECK (policy_key = 'CONSOLIDATION_V1'),
    CONSTRAINT cognition_consolidation_policy_backstop_check CHECK (backstop_units BETWEEN 2 AND 500),
    CONSTRAINT cognition_consolidation_policy_attempts_check CHECK (max_attempts BETWEEN 1 AND 3),
    CONSTRAINT cognition_consolidation_policy_lease_check CHECK (lease_seconds BETWEEN 10 AND 3600)
);
INSERT INTO cognition_private.consolidation_policy (policy_key) VALUES ('CONSOLIDATION_V1');

-- The operator's act (no application role): a work bound tuned in configuration, never a criterion of understanding.
CREATE FUNCTION cognition_private.operator_set_consolidation_policy_v1(p_backstop_units integer, p_max_attempts integer, p_lease_seconds integer)
RETURNS void LANGUAGE sql VOLATILE SET search_path = '' AS $$
  UPDATE cognition_private.consolidation_policy p
     SET backstop_units = COALESCE(p_backstop_units, p.backstop_units), max_attempts = COALESCE(p_max_attempts, p.max_attempts),
         lease_seconds = COALESCE(p_lease_seconds, p.lease_seconds), changed_at = clock_timestamp()
   WHERE p.policy_key = 'CONSOLIDATION_V1'
$$;

CREATE TABLE cognition_private.consolidation_work (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    session_id uuid,
    scope_kind text NOT NULL,
    scope_id uuid NOT NULL,
    trigger text NOT NULL,
    signals text[] NOT NULL DEFAULT '{}',
    first_turn_id uuid,
    last_turn_id uuid,
    state text NOT NULL DEFAULT 'PENDING',
    attempts integer NOT NULL DEFAULT 0,
    consent_epoch bigint NOT NULL,
    mode_at_enqueue text NOT NULL,
    claim_token uuid,
    claimed_at timestamptz,
    lease_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    settled_at timestamptz,
    cognitive_outcome text,
    CONSTRAINT cognition_consolidation_work_pk PRIMARY KEY (id),
    CONSTRAINT cognition_consolidation_work_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_consolidation_work_session_fk FOREIGN KEY (session_id) REFERENCES public.conversation_sessions (id) ON DELETE CASCADE,
    CONSTRAINT cognition_consolidation_work_scope_check CHECK (scope_kind IN ('TOPIC', 'ITEM', 'EPISODE', 'RECONCILIATION')),
    CONSTRAINT cognition_consolidation_work_trigger_check CHECK (trigger IN ('SIGNAL', 'BACKSTOP', 'OWED', 'EPISODE_BOUNDARY', 'DISAGREEMENT')),
    CONSTRAINT cognition_consolidation_work_signals_check CHECK (cardinality(signals) <= 7 AND signals <@ ARRAY['SUBJECT_CLEAR', 'STATED_FACT',
        'TIME_ANCHORED', 'CORRECTION_OR_NEGATION', 'STRAND_RESOLVED', 'TOPIC_MOVED', 'BEARS_ON_READING']),
    CONSTRAINT cognition_consolidation_work_state_check CHECK (state IN ('PENDING', 'CLAIMED', 'DONE', 'FAILED_OWED', 'DISCARDED')),
    CONSTRAINT cognition_consolidation_work_attempts_check CHECK (attempts BETWEEN 0 AND 3),
    CONSTRAINT cognition_consolidation_work_mode_check CHECK (mode_at_enqueue IN ('SHADOW', 'ACTIVE')),
    CONSTRAINT cognition_consolidation_work_claim_check CHECK ((state = 'CLAIMED') = (claim_token IS NOT NULL AND lease_until IS NOT NULL)),
    CONSTRAINT cognition_consolidation_work_settled_check CHECK ((state IN ('DONE', 'FAILED_OWED', 'DISCARDED')) = (settled_at IS NOT NULL)),
    CONSTRAINT cognition_consolidation_work_outcome_check CHECK (cognitive_outcome IS NULL OR cognitive_outcome IN ('KNOWLEDGE_CHANGED',
        'UNDERSTOOD_NOTHING_NEW', 'PARTLY_UNDERSTOOD', 'NOT_YET_CLEAR', 'FAILED_OWED'))
);
-- Affected scope only, no duplicated analysis: one open row per scope of a person.
CREATE UNIQUE INDEX cognition_consolidation_work_open_scope_idx ON cognition_private.consolidation_work (user_id, scope_kind, scope_id)
    WHERE state IN ('PENDING', 'CLAIMED');
CREATE INDEX cognition_consolidation_work_claim_idx ON cognition_private.consolidation_work (created_at, id) WHERE state IN ('PENDING', 'CLAIMED');
CREATE INDEX cognition_consolidation_work_session_idx ON cognition_private.consolidation_work (session_id) WHERE session_id IS NOT NULL;
CREATE INDEX cognition_consolidation_work_done_idx ON cognition_private.consolidation_work (user_id, scope_kind, scope_id, settled_at) WHERE state = 'DONE';

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Reconciliation items (WP2.3)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.reconciliation_items (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    session_id uuid NOT NULL,
    call_id uuid NOT NULL,
    track text NOT NULL,
    call_turn_index integer NOT NULL,
    turn_id uuid NOT NULL,
    subject_key text NOT NULL,
    live_event_seq bigint NOT NULL,
    live_thread_ref uuid,
    durable_thread_ids uuid[] NOT NULL DEFAULT '{}',
    basis_identity_version bigint NOT NULL,
    state text NOT NULL DEFAULT 'OPEN',
    reason_code text,
    revision_ids uuid[] NOT NULL DEFAULT '{}',
    detected_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    decided_at timestamptz,
    CONSTRAINT cognition_reconciliation_items_pk PRIMARY KEY (id),
    CONSTRAINT cognition_reconciliation_items_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_reconciliation_items_session_fk FOREIGN KEY (session_id) REFERENCES public.conversation_sessions (id) ON DELETE CASCADE,
    CONSTRAINT cognition_reconciliation_items_subject_unique UNIQUE (call_id, track, live_event_seq),
    CONSTRAINT cognition_reconciliation_items_track_check CHECK (track IN ('USER', 'QANDEEL')),
    CONSTRAINT cognition_reconciliation_items_key_check CHECK (subject_key ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
    CONSTRAINT cognition_reconciliation_items_state_check CHECK (state IN ('OPEN', 'DURABLE_STANDS', 'LIVE_ADOPTED', 'BOTH_REFINED', 'STILL_OPEN', 'DISCARDED')),
    CONSTRAINT cognition_reconciliation_items_reason_check CHECK (reason_code IS NULL OR reason_code ~ '^[A-Z][A-Z0-9_]{2,63}$'),
    CONSTRAINT cognition_reconciliation_items_bounds_check CHECK (cardinality(durable_thread_ids) <= 64 AND cardinality(revision_ids) <= 16)
);
CREATE INDEX cognition_reconciliation_items_user_idx ON cognition_private.reconciliation_items (user_id);
CREATE INDEX cognition_reconciliation_items_session_idx ON cognition_private.reconciliation_items (session_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Internals
-- ---------------------------------------------------------------------------------------------------------------------
-- The responsibility whose mode governs a work row: a RECONCILIATION row is reconciliation's, every other consolidation's.
CREATE FUNCTION cognition_private.consolidation_work_responsibility_v1(p_scope_kind text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE p_scope_kind WHEN 'RECONCILIATION' THEN 'RECONCILIATION' ELSE 'CONSOLIDATION' END
$$;

-- One open row per scope: a new row, or the signals merged into the open one. The caller holds the person's lock and has
-- decided that the person's mode and consent admit the work.
CREATE FUNCTION cognition_private.enqueue_consolidation_work_v1(p_user_id uuid, p_session_id uuid, p_scope_kind text, p_scope_id uuid,
  p_trigger text, p_signals text[], p_first_turn_id uuid, p_last_turn_id uuid, p_mode text, p_epoch bigint)
RETURNS TABLE (outcome text, work_id uuid)
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  SELECT w.id INTO v_id FROM cognition_private.consolidation_work w
   WHERE w.user_id = p_user_id AND w.scope_kind = p_scope_kind AND w.scope_id = p_scope_id AND w.state IN ('PENDING', 'CLAIMED') FOR UPDATE;
  IF FOUND THEN
    UPDATE cognition_private.consolidation_work w
       SET signals = ARRAY(SELECT s FROM unnest(ARRAY['SUBJECT_CLEAR', 'STATED_FACT', 'TIME_ANCHORED', 'CORRECTION_OR_NEGATION', 'STRAND_RESOLVED',
                                                      'TOPIC_MOVED', 'BEARS_ON_READING']) WITH ORDINALITY v(s, n)
                            WHERE s = ANY (w.signals) OR s = ANY (p_signals) ORDER BY n)
     WHERE w.id = v_id;
    RETURN QUERY SELECT 'MERGED'::text, v_id;
    RETURN;
  END IF;
  INSERT INTO cognition_private.consolidation_work (user_id, session_id, scope_kind, scope_id, trigger, signals, first_turn_id, last_turn_id,
      consent_epoch, mode_at_enqueue)
  VALUES (p_user_id, p_session_id, p_scope_kind, p_scope_id, p_trigger,
      ARRAY(SELECT s FROM unnest(ARRAY['SUBJECT_CLEAR', 'STATED_FACT', 'TIME_ANCHORED', 'CORRECTION_OR_NEGATION', 'STRAND_RESOLVED', 'TOPIC_MOVED',
                                       'BEARS_ON_READING']) WITH ORDINALITY v(s, n) WHERE s = ANY (p_signals) ORDER BY n),
      p_first_turn_id, p_last_turn_id, p_epoch, p_mode)
  RETURNING id INTO v_id;
  RETURN QUERY SELECT 'ENQUEUED'::text, v_id;
END$$;

-- THE READ FENCE of a unit handed to a judge (annex §4): the person's, not barred (the unit, its conversation), and not
-- committed while analysis was not permitted (DEC-08). p_bar is the person's bar, read once by the caller.
CREATE FUNCTION cognition_private.consolidation_units_v1(p_user_id uuid, p_unit_ids uuid[])
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b)
  SELECT COALESCE(jsonb_agg(jsonb_build_object('cuId', x.id, 'speaker', x.source_role, 'text', x.committed_text, 'sessionId', x.session_id,
             'sp', x.session_position, 'committedAt', x.created_at, 'threadId', x.thread_id)
           ORDER BY x.created_at, x.session_id, x.session_position, x.ordinal_within_turn, x.id), '[]'::jsonb)
    FROM (SELECT u.id, u.source_role, u.committed_text, u.session_id, u.session_position, u.created_at, u.ordinal_within_turn,
                 -- the unit's CURRENT attribution (0253's projection: the unit result as re-attributed since); never a barred topic
                 (SELECT r.thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) r
                   WHERE r.cu_id = u.id AND r.thread_id IS NOT NULL
                     AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = r.thread_id) LIMIT 1) AS thread_id
            FROM public.conversation_units u
           WHERE u.id = ANY (p_unit_ids) AND u.user_id = p_user_id AND u.source_role IN ('USER', 'ASSISTANT')
             AND NOT EXISTS (SELECT 1 FROM bar WHERE (bar.kind = 'UNIT' AND bar.id = u.id) OR (bar.kind = 'SESSION' AND bar.id = u.session_id))
             AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs ee WHERE ee.evidence_id = u.source_turn_id AND NOT ee.analysis_permitted)) x
$$;

-- The person's current topics as a judge may see them (0270's reader's own rules, without its mode gate: the caller's
-- responsibility decides whether it runs): not merged, not retired, not barred, not established in a barred
-- conversation; a QANDEEL name excluded as a sensitive inference is not supplied; only a readable gist.
CREATE FUNCTION cognition_private.consolidation_topics_v1(p_user_id uuid)
RETURNS TABLE (thread_id uuid, name_text text, gist text, head_revision_id uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b)
  SELECT t.id,
         CASE WHEN n.name_source <> 'USER_ALIAS' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', t.id)
              THEN NULL ELSE n.name_text END,
         (SELECT es.statement FROM cognition_private.understanding_facets_at_v1(p_user_id, t.id, NULL, NULL) f
            JOIN cognition_private.evidence_statements es ON es.item_id = f.gist_evidence_item_id AND es.user_id = p_user_id
           WHERE cognition_private.evidence_statement_readable_v1(p_user_id, es.item_id)),
         cognition_private.revision_head_v1(t.id)
    FROM public.conversation_threads t
    CROSS JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, t.id, NULL, NULL) n
    CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t.id, NULL, NULL) s
   WHERE t.user_id = p_user_id AND s.status = 'ACTIVE'
     AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)
     AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = t.established_session_id)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. The server channel: enqueue, backstop, claim, read, settle
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_enqueue_consolidation_v1(p_user_id uuid, p_work jsonb)
RETURNS TABLE (outcome text, work_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_kind text;
  v_scope uuid;
  v_session uuid;
  v_trigger text;
  v_signals text[];
  v_first uuid;
  v_last uuid;
  v_mode text;
  v_head cognition_private.consent_heads;
  v_existing uuid;
  v_existing_state text;
BEGIN
  IF p_user_id IS NULL OR p_work IS NULL OR jsonb_typeof(p_work) <> 'object'
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_work) k WHERE k NOT IN ('scopeKind', 'scopeId', 'sessionId', 'trigger', 'signals', 'firstTurnId', 'lastTurnId'))
     OR (p_work ? 'signals' AND jsonb_typeof(p_work -> 'signals') NOT IN ('array', 'null')) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_kind := p_work ->> 'scopeKind';
  v_trigger := p_work ->> 'trigger';
  v_scope := (p_work ->> 'scopeId')::uuid;
  v_session := (p_work ->> 'sessionId')::uuid;
  v_first := (p_work ->> 'firstTurnId')::uuid;
  v_last := (p_work ->> 'lastTurnId')::uuid;
  v_signals := COALESCE(ARRAY(SELECT jsonb_array_elements_text(CASE WHEN jsonb_typeof(p_work -> 'signals') = 'array' THEN p_work -> 'signals' ELSE '[]'::jsonb END)), '{}');
  -- A RECONCILIATION row is opened by the settlement only (with its item), never by a caller.
  IF v_scope IS NULL OR v_kind IS NULL OR v_kind NOT IN ('TOPIC', 'ITEM', 'EPISODE')
     OR v_trigger IS NULL OR v_trigger NOT IN ('SIGNAL', 'BACKSTOP', 'OWED', 'EPISODE_BOUNDARY')
     OR cardinality(v_signals) > 16
     OR NOT v_signals <@ ARRAY['SUBJECT_CLEAR', 'STATED_FACT', 'TIME_ANCHORED', 'CORRECTION_OR_NEGATION', 'STRAND_RESOLVED', 'TOPIC_MOVED', 'BEARS_ON_READING']
     OR (v_kind = 'EPISODE') <> (v_first IS NOT NULL AND v_last IS NOT NULL) OR (v_kind = 'EPISODE' AND v_session IS NULL) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'CONSOLIDATION') m;
  IF v_mode IS NULL OR v_mode = 'LEGACY' THEN RETURN QUERY SELECT 'NOT_ACTIVE'::text, NULL::uuid; RETURN; END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, false);
  IF v_head.user_id IS NULL OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN
    RETURN QUERY SELECT 'SKIPPED_NOT_PERMITTED'::text, NULL::uuid; RETURN;
  END IF;
  -- The mode again, under the lock (a mode change takes it exclusively).
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'CONSOLIDATION') m;
  IF v_mode IS NULL OR v_mode = 'LEGACY' THEN RETURN QUERY SELECT 'NOT_ACTIVE'::text, NULL::uuid; RETURN; END IF;
  IF (v_session IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = v_session AND s.user_id = p_user_id))
     OR (v_kind = 'TOPIC' AND NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = v_scope AND t.user_id = p_user_id))
     OR (v_kind = 'ITEM' AND NOT EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.id = v_scope AND t.user_id = p_user_id
                                            AND (v_session IS NULL OR t.session_id = v_session)))
     OR (v_kind = 'EPISODE' AND (SELECT count(*) FROM public.conversation_turns t WHERE t.id IN (v_first, v_last) AND t.user_id = p_user_id
                                    AND t.session_id = v_session) <> CASE WHEN v_first = v_last THEN 1 ELSE 2 END) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text, NULL::uuid; RETURN;
  END IF;
  IF (v_session IS NOT NULL AND cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_session))
     OR (v_kind = 'TOPIC' AND cognition_private.subject_barred_v1(p_user_id, 'THREAD', v_scope)) THEN
    RETURN QUERY SELECT 'DISCARDED_SUPPRESSED'::text, NULL::uuid; RETURN;
  END IF;
  IF v_kind = 'EPISODE' THEN
    -- A CLOSED episode is offered again after every later commit of its conversation. The same episode (the same scope,
    -- the same last turn) is ONE piece of work whatever became of it: nothing is written for it again.
    SELECT w.id, w.state INTO v_existing, v_existing_state FROM cognition_private.consolidation_work w
     WHERE w.user_id = p_user_id AND w.scope_kind = 'EPISODE' AND w.scope_id = v_scope AND w.last_turn_id = v_last
     ORDER BY (w.state IN ('PENDING', 'CLAIMED')) DESC, w.created_at DESC, w.id LIMIT 1;
    IF FOUND THEN
      RETURN QUERY SELECT CASE WHEN v_existing_state IN ('PENDING', 'CLAIMED') THEN 'MERGED' ELSE 'ALREADY_CONSOLIDATED' END, v_existing;
      RETURN;
    END IF;
    -- A different last turn (the episode grew, or was derived again) is new work. An open row of the scope not yet
    -- claimed takes the new bounds; a claimed one is left to its holder (the next offer, once it settled, is new work).
    SELECT w.id, w.state INTO v_existing, v_existing_state FROM cognition_private.consolidation_work w
     WHERE w.user_id = p_user_id AND w.scope_kind = 'EPISODE' AND w.scope_id = v_scope AND w.state IN ('PENDING', 'CLAIMED') FOR UPDATE;
    IF FOUND THEN
      IF v_existing_state = 'PENDING' AND v_mode <> 'HELD' THEN
        UPDATE cognition_private.consolidation_work w SET first_turn_id = v_first, last_turn_id = v_last WHERE w.id = v_existing;
      END IF;
      RETURN QUERY SELECT 'MERGED'::text, v_existing;
      RETURN;
    END IF;
  END IF;
  IF v_mode = 'HELD' THEN
    -- §9.4: HELD has no worker; the work is owed, content-free, exactly as 0252 records owed evidence. An episode offered
    -- again is owed once (its record names the scope and the last turn).
    IF v_kind = 'EPISODE' THEN
      IF NOT EXISTS (SELECT 1 FROM cognition_private.decision_records d
                      WHERE d.user_id = p_user_id AND d.decision_kind = 'CONSOLIDATION_OWED' AND d.outcome = 'HELD_OWED'
                        AND d.subject_ids = ARRAY[v_scope, v_last]) THEN
        INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
        VALUES (p_user_id, 'CONSOLIDATION', 'HELD', 'CONSOLIDATION_OWED', 'HELD_OWED', 'RESPONSIBILITY_HELD', ARRAY[v_scope, v_last], v_session, v_head.epoch);
      END IF;
      RETURN QUERY SELECT 'HELD_OWED'::text, NULL::uuid; RETURN;
    END IF;
    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
    VALUES (p_user_id, 'CONSOLIDATION', 'HELD', 'CONSOLIDATION_OWED', 'HELD_OWED', 'RESPONSIBILITY_HELD', ARRAY[v_scope], v_session, v_head.epoch);
    RETURN QUERY SELECT 'HELD_OWED'::text, NULL::uuid; RETURN;
  END IF;
  RETURN QUERY SELECT e.outcome, e.work_id FROM cognition_private.enqueue_consolidation_work_v1(p_user_id, v_session, v_kind, v_scope, v_trigger,
      v_signals, v_first, v_last, v_mode, v_head.epoch) e;
END$$;

-- The backstop (a work bound, never a criterion of understanding): a topic bound in the conversation whose units of the
-- person attributed to it (current projection) since its last DONE consolidation number at least backstop_units.
CREATE FUNCTION public.server_consolidation_backstop_v1(p_user_id uuid, p_session_id uuid) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
  v_head cognition_private.consent_heads;
  v_bound integer;
  v_thread uuid;
  v_n integer := 0;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'CONSOLIDATION') m;
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN 0; END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, false);
  IF v_head.user_id IS NULL OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN RETURN 0; END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'CONSOLIDATION') m;
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN 0; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = p_user_id)
     OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', p_session_id) THEN RETURN 0; END IF;
  SELECT p.backstop_units INTO v_bound FROM cognition_private.consolidation_policy p WHERE p.policy_key = 'CONSOLIDATION_V1';
  FOR v_thread IN
    SELECT DISTINCT b.thread_id FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b
     WHERE b.user_id = p_user_id AND b.session_id = p_session_id
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', b.thread_id)
       AND NOT EXISTS (SELECT 1 FROM cognition_private.consolidation_work w
                        WHERE w.user_id = p_user_id AND w.scope_kind = 'TOPIC' AND w.scope_id = b.thread_id AND w.state IN ('PENDING', 'CLAIMED'))
       AND (SELECT count(*) FROM cognition_private.projected_unit_results_v1(NULL, NULL) r JOIN public.conversation_units u ON u.id = r.cu_id
             WHERE r.user_id = p_user_id AND r.thread_id = b.thread_id AND u.source_role = 'USER'
               AND r.created_at > COALESCE((SELECT max(d.settled_at) FROM cognition_private.consolidation_work d
                                             WHERE d.user_id = p_user_id AND d.scope_kind = 'TOPIC' AND d.scope_id = b.thread_id AND d.state = 'DONE'),
                                           '-infinity'::timestamptz)) >= v_bound
     ORDER BY b.thread_id
  LOOP
    PERFORM cognition_private.enqueue_consolidation_work_v1(p_user_id, p_session_id, 'TOPIC', v_thread, 'BACKSTOP', '{}', NULL, NULL, v_mode, v_head.epoch);
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END$$;

-- ONE row, the oldest that may run now, or none. The attempt is counted here; a row at the bound is terminal.
CREATE FUNCTION public.server_claim_consolidation_work_v1(p_claim_token uuid)
RETURNS TABLE (work_id uuid, user_id uuid, session_id uuid, scope_kind text, scope_id uuid, trigger text, signals text[], attempts integer,
               consent_epoch bigint, mode text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_policy cognition_private.consolidation_policy;
  v_w cognition_private.consolidation_work;
  v_head cognition_private.consent_heads;
  v_resp text;
  v_mode text;
  v_try integer;
BEGIN
  IF p_claim_token IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_policy FROM cognition_private.consolidation_policy p WHERE p.policy_key = 'CONSOLIDATION_V1';
  FOR v_try IN 1..32 LOOP
    SELECT * INTO v_w FROM cognition_private.consolidation_work w
     WHERE w.state = 'PENDING' OR (w.state = 'CLAIMED' AND w.lease_until < clock_timestamp())
     ORDER BY w.created_at, w.id LIMIT 1 FOR UPDATE SKIP LOCKED;
    IF NOT FOUND THEN RETURN; END IF;
    v_resp := cognition_private.consolidation_work_responsibility_v1(v_w.scope_kind);
    v_head := cognition_private.lock_person_v1(v_w.user_id, false);
    SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(v_w.user_id, v_resp) m;
    IF v_mode = 'HELD' AND v_head.user_id IS NOT NULL AND v_head.epoch = v_w.consent_epoch
       AND cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN
      -- §9.4: HELD has no worker; what was queued is owed, content-free (as an enqueue under HELD records it).
      INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
      VALUES (v_w.user_id, v_resp, 'HELD', 'CONSOLIDATION_OWED', 'HELD_OWED', 'RESPONSIBILITY_HELD', ARRAY[v_w.scope_id], v_w.session_id, v_w.consent_epoch);
    END IF;
    IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') OR v_head.user_id IS NULL OR v_head.epoch <> v_w.consent_epoch
       OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head))
       OR (v_w.session_id IS NOT NULL AND cognition_private.subject_barred_v1(v_w.user_id, 'SESSION', v_w.session_id))
       OR (v_w.scope_kind = 'TOPIC' AND cognition_private.subject_barred_v1(v_w.user_id, 'THREAD', v_w.scope_id)) THEN
      UPDATE cognition_private.consolidation_work w SET state = 'DISCARDED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp()
       WHERE w.id = v_w.id;
      CONTINUE;
    END IF;
    IF v_w.attempts >= v_policy.max_attempts THEN
      -- Never an endless loop: terminal, and a failure the automatic hold counts (0241).
      UPDATE cognition_private.consolidation_work w SET state = 'FAILED_OWED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp(),
             cognitive_outcome = 'FAILED_OWED'
       WHERE w.id = v_w.id;
      INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
      VALUES (v_w.user_id, v_resp, v_mode, CASE v_w.scope_kind WHEN 'ITEM' THEN 'ANALYSIS_OUTCOME' ELSE 'CONSOLIDATION_OUTCOME' END, 'FAILED_OWED',
              'FAILED_OWED', ARRAY[v_w.scope_id], v_w.session_id, v_w.consent_epoch);
      CONTINUE;
    END IF;
    UPDATE cognition_private.consolidation_work w
       SET state = 'CLAIMED', attempts = w.attempts + 1, claim_token = p_claim_token, claimed_at = clock_timestamp(),
           lease_until = clock_timestamp() + make_interval(secs => v_policy.lease_seconds)
     WHERE w.id = v_w.id;
    RETURN QUERY SELECT v_w.id, v_w.user_id, v_w.session_id, v_w.scope_kind, v_w.scope_id, v_w.trigger, v_w.signals, v_w.attempts + 1,
                        v_w.consent_epoch, v_mode;
    RETURN;
  END LOOP;
END$$;

-- What the consolidation judges on, as the read fence releases it. NULL: this worker does not hold the row, or the
-- person's knowledge is not usable now (nothing leaves).
CREATE FUNCTION public.server_read_consolidation_scope_v1(p_user_id uuid, p_work_id uuid, p_claim_token uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_w cognition_private.consolidation_work;
  v_head cognition_private.consent_heads;
  v_item cognition_private.reconciliation_items;
  v_live voice_private.call_attention_events;
  v_bound integer;
  v_units uuid[];
  v_topic jsonb := NULL;
  v_related jsonb := '[]'::jsonb;
  v_others jsonb;
  v_out jsonb;
BEGIN
  IF p_user_id IS NULL OR p_work_id IS NULL OR p_claim_token IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, false);
  SELECT * INTO v_w FROM cognition_private.consolidation_work w
   WHERE w.id = p_work_id AND w.user_id = p_user_id AND w.state = 'CLAIMED' AND w.claim_token = p_claim_token;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v_head.user_id IS NULL OR v_head.epoch <> v_w.consent_epoch OR NOT cognition_private.knowledge_usable_for_v1(p_user_id)
     OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head))
     OR (v_w.session_id IS NOT NULL AND cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_w.session_id)) THEN
    RETURN NULL;
  END IF;
  SELECT p.backstop_units INTO v_bound FROM cognition_private.consolidation_policy p WHERE p.policy_key = 'CONSOLIDATION_V1';
  IF v_w.scope_kind = 'TOPIC' THEN
    SELECT jsonb_build_object('threadId', t.thread_id, 'name', t.name_text, 'gist', t.gist, 'headRevisionId', t.head_revision_id) INTO v_topic
      FROM cognition_private.consolidation_topics_v1(p_user_id) t WHERE t.thread_id = v_w.scope_id;
    IF v_topic IS NOT NULL THEN
      -- The units currently attributed to the topic, the newest backstop_units x 4 at most (the gist summarises the older).
      v_units := ARRAY(SELECT r.cu_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) r
                        WHERE r.user_id = p_user_id AND r.thread_id = v_w.scope_id ORDER BY r.created_at DESC, r.cu_id LIMIT v_bound * 4);
      SELECT COALESCE(jsonb_agg(jsonb_build_object('threadId', o.thread_id, 'name', o.name_text, 'relation', rel.relation, 'headRevisionId', o.head_revision_id)
                                ORDER BY o.thread_id), '[]'::jsonb) INTO v_related
        FROM public.server_read_thread_relations_v1(p_user_id,
               ARRAY(SELECT x.thread_id FROM (SELECT v_w.scope_id AS thread_id UNION
                       SELECT c.thread_id FROM (SELECT c0.thread_id FROM cognition_private.consolidation_topics_v1(p_user_id) c0
                                                 WHERE c0.thread_id <> v_w.scope_id ORDER BY c0.thread_id LIMIT 255) c) x), NULL, NULL) rel
        JOIN cognition_private.consolidation_topics_v1(p_user_id) o ON o.thread_id = rel.related_thread_id
       WHERE rel.thread_id = v_w.scope_id;
    ELSE
      v_units := '{}';
    END IF;
  ELSIF v_w.scope_kind = 'ITEM' THEN
    v_units := ARRAY(SELECT u.id FROM public.conversation_units u WHERE u.source_turn_id = v_w.scope_id AND u.user_id = p_user_id);
  ELSIF v_w.scope_kind = 'EPISODE' THEN
    -- The episode's bounds are the caller's (0245: the episode tables are the 0240 family's alone): the turns of the
    -- conversation from the first to the last named, in their order.
    v_units := ARRAY(SELECT u.id FROM public.conversation_units u JOIN public.conversation_turns t ON t.id = u.source_turn_id
                      WHERE u.user_id = p_user_id AND u.session_id = v_w.session_id AND t.session_id = v_w.session_id
                        AND (t.created_at, t.id) >= (SELECT f.created_at, f.id FROM public.conversation_turns f WHERE f.id = v_w.first_turn_id AND f.session_id = v_w.session_id)
                        AND (t.created_at, t.id) <= (SELECT l.created_at, l.id FROM public.conversation_turns l WHERE l.id = v_w.last_turn_id AND l.session_id = v_w.session_id)
                      ORDER BY u.session_position DESC LIMIT 400);
  ELSE
    SELECT * INTO v_item FROM cognition_private.reconciliation_items i WHERE i.id = v_w.scope_id AND i.user_id = p_user_id;
    IF NOT FOUND OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_item.session_id) THEN RETURN NULL; END IF;
    SELECT * INTO v_live FROM voice_private.call_attention_events e WHERE e.call_id = v_item.call_id AND e.event_seq = v_item.live_event_seq AND e.user_id = p_user_id;
    v_units := ARRAY(SELECT u.id FROM public.conversation_units u WHERE u.source_turn_id = v_item.turn_id AND u.user_id = p_user_id);
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('threadId', o.thread_id, 'name', o.name_text, 'gist', o.gist, 'headRevisionId', o.head_revision_id)
                            ORDER BY o.thread_id), '[]'::jsonb) INTO v_others
    FROM (SELECT c.* FROM cognition_private.consolidation_topics_v1(p_user_id) c
           WHERE v_w.scope_kind <> 'TOPIC' OR c.thread_id <> v_w.scope_id ORDER BY c.thread_id LIMIT 200) o;
  v_out := jsonb_build_object('scopeKind', v_w.scope_kind, 'topic', v_topic, 'units', cognition_private.consolidation_units_v1(p_user_id, v_units),
                              'related', v_related, 'others', v_others);
  IF v_w.scope_kind = 'RECONCILIATION' THEN
    v_out := v_out || jsonb_build_object(
      'item', jsonb_build_object('itemId', v_item.id, 'sessionId', v_item.session_id, 'callId', v_item.call_id, 'track', v_item.track,
                                 'callTurnIndex', v_item.call_turn_index, 'turnId', v_item.turn_id, 'state', v_item.state,
                                 'durableThreadIds', to_jsonb(ARRAY(SELECT d FROM unnest(v_item.durable_thread_ids) d
                                                                     WHERE NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', d)))),
      'live', CASE WHEN v_live.call_id IS NULL THEN NULL ELSE jsonb_build_object('label', v_live.label, 'kind', v_live.kind, 'confidence', v_live.confidence,
                'threadRef', CASE WHEN v_live.thread_ref IS NOT NULL AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', v_live.thread_ref)
                                  THEN v_live.thread_ref END,
                'anchorClockMs', v_live.anchor_clock_ms, 'evidenceClockMs', v_live.evidence_clock_ms) END);
  END IF;
  RETURN v_out;
END$$;

CREATE FUNCTION public.server_settle_consolidation_work_v1(p_user_id uuid, p_work_id uuid, p_claim_token uuid, p_outcome text, p_cognitive_outcome text)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_w cognition_private.consolidation_work;
  v_max integer;
  v_resp text;
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_work_id IS NULL OR p_claim_token IS NULL OR p_outcome IS NULL OR p_outcome NOT IN ('DONE', 'RETRY', 'FAILED', 'DISCARDED')
     OR (p_cognitive_outcome IS NOT NULL AND p_cognitive_outcome NOT IN ('KNOWLEDGE_CHANGED', 'UNDERSTOOD_NOTHING_NEW', 'PARTLY_UNDERSTOOD', 'NOT_YET_CLEAR', 'FAILED_OWED'))
     OR (p_outcome = 'DONE' AND p_cognitive_outcome IS NULL) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_w FROM cognition_private.consolidation_work w
   WHERE w.id = p_work_id AND w.user_id = p_user_id AND w.state = 'CLAIMED' AND w.claim_token = p_claim_token FOR UPDATE;
  IF NOT FOUND THEN RETURN 'NOT_HOLDER'; END IF;
  SELECT p.max_attempts INTO v_max FROM cognition_private.consolidation_policy p WHERE p.policy_key = 'CONSOLIDATION_V1';
  v_resp := cognition_private.consolidation_work_responsibility_v1(v_w.scope_kind);
  v_mode := COALESCE((SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, v_resp) m), 'LEGACY');
  IF v_mode = 'LEGACY' THEN v_mode := v_w.mode_at_enqueue; END IF;
  IF p_outcome = 'RETRY' THEN
    -- No permit / no capacity is not an attempt: the claim's count is undone.
    UPDATE cognition_private.consolidation_work w SET state = 'PENDING', attempts = GREATEST(w.attempts - 1, 0), claim_token = NULL, lease_until = NULL
     WHERE w.id = v_w.id;
    RETURN 'RETRY';
  ELSIF p_outcome = 'DISCARDED' THEN
    UPDATE cognition_private.consolidation_work w SET state = 'DISCARDED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp()
     WHERE w.id = v_w.id;
    RETURN 'DISCARDED';
  ELSIF p_outcome = 'FAILED' AND v_w.attempts < v_max THEN
    UPDATE cognition_private.consolidation_work w SET state = 'PENDING', claim_token = NULL, lease_until = NULL WHERE w.id = v_w.id;
    RETURN 'FAILED';
  END IF;
  UPDATE cognition_private.consolidation_work w
     SET state = CASE p_outcome WHEN 'DONE' THEN 'DONE' ELSE 'FAILED_OWED' END, claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp(),
         cognitive_outcome = CASE p_outcome WHEN 'DONE' THEN p_cognitive_outcome ELSE 'FAILED_OWED' END
   WHERE w.id = v_w.id;
  -- The outcome is one content-free decision record. An ITEM's is the analysed turn's own ANALYSIS_OUTCOME (0270 counts it
  -- as a consolidation attempt of that turn); another scope's is kept apart, so a topic is never read as a turn.
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
  VALUES (p_user_id, v_resp, v_mode, CASE v_w.scope_kind WHEN 'ITEM' THEN 'ANALYSIS_OUTCOME' ELSE 'CONSOLIDATION_OUTCOME' END,
          CASE WHEN p_outcome <> 'DONE' OR p_cognitive_outcome = 'FAILED_OWED' THEN 'FAILED_OWED'
               WHEN p_cognitive_outcome IN ('KNOWLEDGE_CHANGED', 'PARTLY_UNDERSTOOD') THEN CASE v_mode WHEN 'SHADOW' THEN 'SHADOW_ONLY' ELSE 'APPLIED' END
               ELSE 'NO_CHANGE' END,
          CASE p_outcome WHEN 'DONE' THEN p_cognitive_outcome ELSE 'FAILED_OWED' END, ARRAY[v_w.scope_id], v_w.session_id, v_w.consent_epoch);
  RETURN CASE p_outcome WHEN 'DONE' THEN 'DONE' ELSE 'FAILED_OWED' END;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. Reconciliation: detection in the settlement, and the decision
-- ---------------------------------------------------------------------------------------------------------------------
-- Called by 0204's settlement for each subject it closed (p_confirmed: CONFIRMED, else EXPIRED), in its transaction.
-- LEGACY (no mode row) and HELD return at once: the settlement is exactly what it was.
CREATE FUNCTION cognition_private.reconcile_settled_subject_v1(p_q voice_private.call_analysis_queue, p_open voice_private.call_attention_events,
  p_confirmed boolean) RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_mode text;
  v_agree boolean;
  v_head cognition_private.consent_heads;
  v_item uuid;
BEGIN
  SELECT m.mode INTO v_mode FROM cognition_private.activation_modes m WHERE m.user_id = p_q.user_id AND m.responsibility = 'RECONCILIATION';
  IF NOT FOUND OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  v_agree := p_open.thread_ref IS NOT NULL AND p_open.thread_ref IN (SELECT voice_private.call_attention_turn_threads_v1(p_q.turn_id));
  IF v_mode = 'SHADOW' THEN
    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id)
    VALUES (p_q.user_id, 'RECONCILIATION', 'SHADOW', 'RECONCILIATION_SHADOW', 'SHADOW_ONLY', CASE WHEN v_agree THEN 'AGREE' ELSE 'DIFFER' END,
            ARRAY[p_q.call_id, p_q.turn_id], p_q.session_id);
    RETURN;
  END IF;
  -- ACTIVE: agreement was confirmed deterministically by the settlement (no model call). A disagreement on a COMPLETE half
  -- whose turn has a unit of the person is reconciled, never settled by expiry alone.
  IF p_confirmed OR v_agree OR p_q.queue_state <> 'COMPLETE'
     OR NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.source_turn_id = p_q.turn_id AND u.source_role = 'USER') THEN
    RETURN;
  END IF;
  -- The write fence of what the item rests on (consent, the same epoch, nothing suppressed), under the person's lock.
  IF cognition_private.evidence_fence_v1(p_q.user_id, ARRAY[p_q.call_id], '{}'::uuid[],
       jsonb_build_array(jsonb_build_object('kind', 'SESSION', 'id', p_open.session_id)), true) <> 'PROCEED' THEN
    RETURN;
  END IF;
  v_head := cognition_private.lock_person_v1(p_q.user_id, false);
  INSERT INTO cognition_private.reconciliation_items (user_id, session_id, call_id, track, call_turn_index, turn_id, subject_key, live_event_seq,
      live_thread_ref, durable_thread_ids, basis_identity_version)
  VALUES (p_q.user_id, p_open.session_id, p_q.call_id, p_open.track, p_q.call_turn_index, p_q.turn_id, p_open.subject_key, p_open.event_seq,
      p_open.thread_ref, ARRAY(SELECT t FROM voice_private.call_attention_turn_threads_v1(p_q.turn_id) t ORDER BY t LIMIT 64),
      COALESCE((SELECT c.current_version FROM public.conversation_world_thread_identity_clocks c WHERE c.user_id = p_q.user_id), 0))
  RETURNING id INTO v_item;
  PERFORM cognition_private.enqueue_consolidation_work_v1(p_q.user_id, p_open.session_id, 'RECONCILIATION', v_item, 'DISAGREEMENT', '{}', NULL, NULL,
      'ACTIVE', v_head.epoch);
END$$;

SELECT pg_temp.isr01_0271_edit('voice_private.settle_call_attention_half_v1(uuid,integer,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      IF v_confirm THEN confirmed := confirmed + 1; ELSE expired := expired + 1; END IF;
$e$,
    'to', $e$      IF v_confirm THEN confirmed := confirmed + 1; ELSE expired := expired + 1; END IF;
      -- ISR-01 (0271, WP2.3): a person whose RECONCILIATION is SHADOW or ACTIVE has the closed subject compared with the
      -- durable reading (nothing for anyone else: the function returns on the person's one mode row).
      PERFORM cognition_private.reconcile_settled_subject_v1(v_q, v_open, v_confirm);
$e$)));

CREATE FUNCTION public.server_decide_reconciliation_v1(p_user_id uuid, p_item_id uuid, p_claim_token uuid, p_decision jsonb)
RETURNS TABLE (outcome text, reason_code text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_verdict text;
  v_reason text;
  v_revisions jsonb;
  v_head cognition_private.consent_heads;
  v_w cognition_private.consolidation_work;
  v_item cognition_private.reconciliation_items;
  v_mode text;
  v_rev jsonb;
  v_answer record;
  v_ids uuid[] := '{}';
  v_refused text;
  v_message text;
BEGIN
  IF p_user_id IS NULL OR p_item_id IS NULL OR p_claim_token IS NULL OR p_decision IS NULL OR jsonb_typeof(p_decision) <> 'object'
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_decision) k WHERE k NOT IN ('verdict', 'reasonCode', 'revisions')) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_verdict := p_decision ->> 'verdict';
  v_reason := p_decision ->> 'reasonCode';
  v_revisions := CASE WHEN jsonb_typeof(p_decision -> 'revisions') = 'array' THEN p_decision -> 'revisions' ELSE '[]'::jsonb END;
  IF v_verdict IS NULL OR v_verdict NOT IN ('DURABLE_STANDS', 'LIVE_ADOPTED', 'BOTH_REFINED', 'STILL_OPEN')
     OR coalesce(v_reason, '') !~ '^[A-Z][A-Z0-9_]{2,63}$' OR jsonb_array_length(v_revisions) > 16
     -- DURABLE_STANDS and STILL_OPEN write no revision; a revising verdict writes at least one, each authored by RECONCILIATION.
     OR (v_verdict IN ('DURABLE_STANDS', 'STILL_OPEN')) <> (jsonb_array_length(v_revisions) = 0)
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_revisions) r WHERE jsonb_typeof(r) <> 'object' OR r ->> 'author' IS DISTINCT FROM 'RECONCILIATION') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, false);
  SELECT * INTO v_w FROM cognition_private.consolidation_work w
   WHERE w.user_id = p_user_id AND w.scope_kind = 'RECONCILIATION' AND w.scope_id = p_item_id AND w.state = 'CLAIMED' AND w.claim_token = p_claim_token;
  IF NOT FOUND THEN RETURN QUERY SELECT 'NOT_HOLDER'::text, NULL::text; RETURN; END IF;
  SELECT * INTO v_item FROM cognition_private.reconciliation_items i WHERE i.id = p_item_id AND i.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'DISCARDED'::text, 'ITEM_GONE'::text; RETURN; END IF;
  IF v_item.state NOT IN ('OPEN', 'STILL_OPEN') THEN RETURN QUERY SELECT 'NO_CHANGE'::text, 'ALREADY_DECIDED'::text; RETURN; END IF;
  -- Consent, the epoch and the marks, in this committing transaction under the person's lock (A1-P8): nothing is written.
  v_refused := CASE WHEN v_head.user_id IS NULL OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN 'NOT_PERMITTED'
                    WHEN v_head.epoch <> v_w.consent_epoch THEN 'CONSENT_CHANGED'
                    WHEN cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_item.session_id) THEN 'SUPPRESSED' END;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'RECONCILIATION') m;
  IF v_refused IS NULL AND v_mode = 'HELD' THEN RETURN QUERY SELECT 'HELD_OWED'::text, NULL::text; RETURN; END IF;
  IF v_refused IS NULL AND v_mode IS DISTINCT FROM 'ACTIVE' THEN v_refused := 'NOT_ACTIVE'; END IF;
  IF v_refused IS NOT NULL THEN
    UPDATE cognition_private.reconciliation_items i SET state = 'DISCARDED', reason_code = v_refused, decided_at = clock_timestamp() WHERE i.id = v_item.id;
    RETURN QUERY SELECT 'DISCARDED'::text, v_refused;
    RETURN;
  END IF;
  -- A1-L4: a result computed at the item's detection never overwrites a NEWER assertion. A re-attribution of a unit or a
  -- strand that has a newer revision, unit result or binding than the detection is refused; the newer one stands.
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_revisions) r
              WHERE r ->> 'kind' = 'REATTRIBUTION'
                AND (EXISTS (SELECT 1 FROM cognition_private.understanding_revisions n
                              WHERE n.user_id = p_user_id AND n.revision_kind = 'REATTRIBUTION' AND n.committed_at > v_item.detected_at
                                AND (n.subject_cu_id = (r ->> 'subjectCuId')::uuid OR n.subject_focus_id = (r ->> 'subjectFocusId')::uuid))
                     OR EXISTS (SELECT 1 FROM public.conversation_thread_semantic_unit_results n
                                 WHERE n.user_id = p_user_id AND n.created_at > v_item.detected_at
                                   AND (n.cu_id = (r ->> 'subjectCuId')::uuid OR n.emerging_focus_id = (r ->> 'subjectFocusId')::uuid))
                     OR EXISTS (SELECT 1 FROM public.conversation_thread_focus_bindings n
                                 WHERE n.user_id = p_user_id AND n.created_at > v_item.detected_at
                                   AND n.emerging_focus_id = (r ->> 'subjectFocusId')::uuid))) THEN
    UPDATE cognition_private.reconciliation_items i SET state = 'STILL_OPEN', reason_code = 'STALE', decided_at = clock_timestamp() WHERE i.id = v_item.id;
    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
    VALUES (p_user_id, 'RECONCILIATION', 'ACTIVE', 'RECONCILIATION', 'NO_CHANGE', 'STALE', ARRAY[v_item.id], v_item.session_id, v_head.epoch);
    RETURN QUERY SELECT 'STALE'::text, 'STALE'::text;
    RETURN;
  END IF;
  v_refused := NULL;
  IF jsonb_array_length(v_revisions) > 0 THEN
    BEGIN
      FOR v_rev IN SELECT r FROM jsonb_array_elements(v_revisions) r LOOP
        SELECT a.outcome AS o, a.reason_code AS r, a.revision_id AS id INTO v_answer FROM public.server_record_understanding_revision_v1(p_user_id, v_rev) a;
        IF v_answer.o IS DISTINCT FROM 'APPLIED' THEN
          -- All or none: leave the subtransaction by its rollback; every revision of this decision goes with it.
          RAISE EXCEPTION 'RECONCILIATION_REVISION_NOT_APPLIED' USING ERRCODE = 'P0001', DETAIL = COALESCE(v_answer.r, v_answer.o, 'REVISION_NOT_APPLIED');
        END IF;
        v_ids := v_ids || v_answer.id;
      END LOOP;
    EXCEPTION WHEN raise_exception THEN
      GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_refused = PG_EXCEPTION_DETAIL;
      IF v_message <> 'RECONCILIATION_REVISION_NOT_APPLIED' THEN RAISE; END IF;
      IF v_refused !~ '^[A-Z][A-Z0-9_]{2,63}$' THEN v_refused := 'REVISION_NOT_APPLIED'; END IF;
    END;
  END IF;
  IF v_refused IS NOT NULL THEN
    UPDATE cognition_private.reconciliation_items i SET state = 'STILL_OPEN', reason_code = v_refused, decided_at = clock_timestamp() WHERE i.id = v_item.id;
    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
    VALUES (p_user_id, 'RECONCILIATION', 'ACTIVE', 'RECONCILIATION', 'NO_CHANGE', v_refused, ARRAY[v_item.id], v_item.session_id, v_head.epoch);
    RETURN QUERY SELECT 'STILL_OPEN'::text, v_refused;
    RETURN;
  END IF;
  UPDATE cognition_private.reconciliation_items i SET state = v_verdict, reason_code = v_reason, revision_ids = v_ids, decided_at = clock_timestamp()
   WHERE i.id = v_item.id;
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
  VALUES (p_user_id, 'RECONCILIATION', 'ACTIVE', 'RECONCILIATION', CASE WHEN cardinality(v_ids) > 0 THEN 'APPLIED' ELSE 'NO_CHANGE' END, v_verdict,
          ARRAY[v_item.id], v_item.session_id, v_head.epoch);
  RETURN QUERY SELECT CASE WHEN cardinality(v_ids) > 0 THEN 'APPLIED' ELSE 'NO_CHANGE' END, v_verdict;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. Live hints for the interpretation (7.4): the provisional reading of THAT numbered call turn, never hindsight
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_read_call_attention_hints_v1(p_user_id uuid, p_call_id uuid, p_call_turn_index integer, p_half text)
RETURNS TABLE (label text, thread_ref uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_mode text;
  v_track text := CASE p_half WHEN 'USER' THEN 'USER' WHEN 'ASSISTANT' THEN 'QANDEEL' END;
  v_head cognition_private.consent_heads;
  v_q voice_private.call_analysis_queue;
  v_end bigint;
  v_through bigint;
BEGIN
  IF p_user_id IS NULL OR p_call_id IS NULL OR p_call_turn_index IS NULL OR v_track IS NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'INTERPRETATION') m;
  -- LEGACY (the default) and HELD: the interpretation does not run; nothing is supplied to it.
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  -- Supplied to an analysis: only while analysis is permitted (a pause supplies nothing) and the knowledge is usable.
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  v_head := cognition_private.head_or_default_v1(p_user_id, v_head);
  IF NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head))
     OR NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  SELECT * INTO v_q FROM voice_private.call_analysis_queue q
   WHERE q.call_id = p_call_id AND q.call_turn_index = p_call_turn_index AND q.half = p_half AND q.user_id = p_user_id;
  IF NOT FOUND OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_q.session_id) THEN RETURN; END IF;
  -- The settlement's own bound of what belongs to this half: the turn's spoken window on the call clock, plus its slack.
  SELECT v.anchor_end_ms INTO v_end FROM public.conversation_turn_voice_sources v
   WHERE v.turn_id = v_q.turn_id AND v.anchor_start_ms IS NOT NULL AND v.anchor_end_ms > v.anchor_start_ms;
  IF v_end IS NULL THEN RETURN; END IF;
  v_through := v_end + voice_private.call_attention_settlement_slack_ms_v1();
  RETURN QUERY
    SELECT s.label, CASE WHEN s.thread_ref IS NOT NULL AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', s.thread_ref) THEN s.thread_ref END
      FROM (SELECT DISTINCT ON (e.subject_key) e.*
              FROM voice_private.call_attention_events e
             WHERE e.call_id = p_call_id AND e.user_id = p_user_id AND e.track = v_track AND e.op = 'SET'
               -- never a subject opened after this turn's half
               AND e.anchor_clock_ms <= v_through
             ORDER BY e.subject_key, e.event_seq DESC) s
     WHERE NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', s.session_id)
       -- not one withdrawn within the bound, nor one an EARLIER turn's settlement already closed
       AND NOT EXISTS (SELECT 1 FROM voice_private.call_attention_events x
                        WHERE x.call_id = p_call_id AND x.track = v_track AND x.subject_key = s.subject_key AND x.event_seq > s.event_seq
                          AND ((x.op = 'WITHDRAW' AND x.anchor_clock_ms <= v_through)
                               OR (x.op IN ('CONFIRMED', 'EXPIRED') AND x.call_turn_index < p_call_turn_index)))
     ORDER BY s.event_seq
     LIMIT 16;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. Erasure: with the conversation's deletion and the withdrawal (0258), and a topic's work with the topic's deletion
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0271_edit('cognition_private.erase_owed_work_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  GET DIAGNOSTICS v_n = ROW_COUNT;
  PERFORM pg_catalog.set_config('cognition.owed_erasure', '', true);
$e$,
    'to', $e$  GET DIAGNOSTICS v_n = ROW_COUNT;
  PERFORM pg_catalog.set_config('cognition.owed_erasure', '', true);
  -- ISR-01 (0271): the consolidation work and the reconciliation items of the conversation (of every conversation, at a
  -- withdrawal) are owed work too and leave with it.
  DELETE FROM cognition_private.consolidation_work w
   WHERE w.user_id = p_user_id
     AND (p_session_id IS NULL OR w.session_id = p_session_id
          OR (w.scope_kind = 'RECONCILIATION' AND EXISTS (SELECT 1 FROM cognition_private.reconciliation_items i
                                                           WHERE i.id = w.scope_id AND i.session_id = p_session_id)));
  DELETE FROM cognition_private.reconciliation_items i WHERE i.user_id = p_user_id AND (p_session_id IS NULL OR i.session_id = p_session_id);
$e$)));

CREATE FUNCTION cognition_private.erase_consolidation_work_of_deleted_topic_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM cognition_private.consolidation_work w WHERE w.user_id = NEW.user_id AND w.scope_kind = 'TOPIC' AND w.scope_id = NEW.subject_id;
  RETURN NULL;
END$$;
CREATE TRIGGER suppression_marks_erase_topic_consolidation_work AFTER INSERT ON cognition_private.suppression_marks
    FOR EACH ROW WHEN (NEW.subject_kind = 'THREAD') EXECUTE FUNCTION cognition_private.erase_consolidation_work_of_deleted_topic_v1();

DROP FUNCTION pg_temp.isr01_0271_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. Privileges and erasure coverage (§5.4 rule 1)
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  rel text;
  fn text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['cognition_private.consolidation_policy', 'cognition_private.consolidation_work', 'cognition_private.reconciliation_items'] LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO postgres', rel);
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('REVOKE ALL ON %s FROM PUBLIC', rel);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
             AND p.proname IN ('operator_set_consolidation_policy_v1', 'consolidation_work_responsibility_v1', 'enqueue_consolidation_work_v1',
                               'consolidation_units_v1', 'consolidation_topics_v1', 'reconcile_settled_subject_v1',
                               'erase_consolidation_work_of_deleted_topic_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
             AND p.proname IN ('server_enqueue_consolidation_v1', 'server_consolidation_backstop_v1', 'server_claim_consolidation_work_v1',
                               'server_read_consolidation_scope_v1', 'server_settle_consolidation_work_v1', 'server_decide_reconciliation_v1',
                               'server_read_call_attention_hints_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
  END LOOP;
END$$;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.consolidation_work', 'ACCOUNT_CASCADE'),
    ('cognition_private.reconciliation_items', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 11. Deploy guard
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  IF (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('server_enqueue_consolidation_v1', 'server_consolidation_backstop_v1', 'server_claim_consolidation_work_v1',
                          'server_read_consolidation_scope_v1', 'server_settle_consolidation_work_v1', 'server_decide_reconciliation_v1',
                          'server_read_call_attention_hints_v1')
        AND p.prosecdef AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""']
        AND has_function_privilege('service_role', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND NOT EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0)) <> 7 THEN
    RAISE EXCEPTION 'ISR-01 0271: a public function of this migration is not a postgres-owned definer for the server channel only';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0271: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.oid IN ('cognition_private.consolidation_policy'::regclass, 'cognition_private.consolidation_work'::regclass,
                                                       'cognition_private.reconciliation_items'::regclass)
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres'))
     OR EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN (VALUES ('cognition_private.consolidation_policy'), ('cognition_private.consolidation_work'),
                                                            ('cognition_private.reconciliation_items')) t(rel)
                 WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_table_privilege(r.rolname, t.rel, 'SELECT,INSERT,UPDATE,DELETE'))
     OR (SELECT count(*) FROM account_erasure_private.coverage_registry r
          WHERE r.relation IN ('cognition_private.consolidation_work', 'cognition_private.reconciliation_items') AND r.coverage = 'ACCOUNT_CASCADE') <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0271: the work and the items are not default-deny and registered';
  END IF;
  -- The two fences: 0271's refusal sits before 0252's stop, after the fence's own refusal; 0270's admission is kept.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure);
  IF v_src NOT LIKE '%v_outcome := cognition_private.evidence_fence_v1(%IF v_outcome <> ''PROCEED'' THEN%DETAIL = v_outcome;%ISR-01 (0271)%DISCARD_INTERPRETATION_NOT_ACTIVE%ISR-01 (0270, WP2.1)%interpretation_writer_admitted_v1(%DISCARD_LEGACY_WRITER_STOPPED%'
     OR (length(v_src) - length(replace(v_src, 'ERRCODE = ''PT409''', ''))) / length('ERRCODE = ''PT409''') <> 3 THEN
    RAISE EXCEPTION 'ISR-01 0271: the write fence does not refuse a marked write of a person who is not ACTIVE, after its own refusal';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.thread_understanding_fence_v1(uuid,uuid,uuid,integer,jsonb)'::regprocedure);
  IF v_src NOT LIKE '%v_outcome := cognition_private.evidence_fence_v1(%ISR-01 (0271)%RETURN ''DISCARD_INTERPRETATION_NOT_ACTIVE'';%ISR-01 (0270, WP2.1)%RETURN ''DISCARD_LEGACY_WRITER_STOPPED'';%RETURN v_outcome;%' THEN
    RAISE EXCEPTION 'ISR-01 0271: the inline thread-understanding fence does not refuse a marked write of a person who is not ACTIVE';
  END IF;
  -- 0252's stop: RECONCILIATION under HELD only; every other responsibility as before (a catalogue-level truth table).
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.legacy_writer_stopped_v1(uuid,text)'::regprocedure)
       NOT LIKE '%legacy_writer_responsibility_v1(p_relation)%ISR-01 (0271, WP2.3)%m.mode = ''HELD'' OR (m.mode = ''ACTIVE'' AND m.responsibility <> ''RECONCILIATION'')%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.legacy_stopped_responsibilities_v1(uuid)'::regprocedure)
       NOT LIKE '%ISR-01 (0271, WP2.3)%m.mode = ''HELD'' OR (m.mode = ''ACTIVE'' AND m.responsibility <> ''RECONCILIATION'')%reply_retrieval_responsibility_v1()%' THEN
    RAISE EXCEPTION 'ISR-01 0271: 0252''s stop is not the declared one';
  END IF;
  -- The settlement: every earlier clause kept, one call added after the subject is counted.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'voice_private.settle_call_attention_half_v1(uuid,integer,text)'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0236)%ISR-01 (0258, B-6.3 / DEC-10)%INSERT INTO voice_private.call_attention_events%IF v_confirm THEN confirmed := confirmed + 1; ELSE expired := expired + 1; END IF;%ISR-01 (0271, WP2.3)%PERFORM cognition_private.reconcile_settled_subject_v1(v_q, v_open, v_confirm);%INSERT INTO voice_private.call_attention_settlements%' THEN
    RAISE EXCEPTION 'ISR-01 0271: the settlement lost an earlier clause or does not call the reconciliation';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = (SELECT p2.oid FROM pg_proc p2 WHERE p2.pronamespace = 'cognition_private'::regnamespace
                                                           AND p2.proname = 'reconcile_settled_subject_v1'));
  IF v_src NOT LIKE '%IF NOT FOUND OR v_mode NOT IN (''SHADOW'', ''ACTIVE'') THEN RETURN; END IF;%RECONCILIATION_SHADOW%evidence_fence_v1(%INSERT INTO cognition_private.reconciliation_items%' THEN
    RAISE EXCEPTION 'ISR-01 0271: the reconciliation does not return at once for a LEGACY or HELD person';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erase_owed_work_v1(uuid,uuid)'::regprocedure);
  IF v_src NOT LIKE '%cognition.owed_erasure%ISR-01 (0270, CA-07)%ISR-01 (0271)%DELETE FROM cognition_private.consolidation_work%DELETE FROM cognition_private.reconciliation_items%RETURN v_n;%' THEN
    RAISE EXCEPTION 'ISR-01 0271: the owed erasure does not remove the work and the items of the conversation';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgrelid = 'cognition_private.suppression_marks'::regclass
        AND t.tgname = 'suppression_marks_erase_topic_consolidation_work') <> 1
     OR (SELECT count(*) FROM cognition_private.consolidation_policy) <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0271: the topic trigger or the policy row is missing';
  END IF;
END$$;
