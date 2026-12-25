-- 0304 - ISR-01 ARC 2 / Stage 6A, WP6A.1 (execution contract 4.2; amendments A3 and A4): one path for everyone who agreed, and the
--        disagreements of a call judged together.
--
-- WHY. Reply, Read and Reflect are the standard architecture. A list still chose, person by person, who had it; the passes they replaced
-- still waited behind that list; and every disagreement of a call was a request of its own.
--
-- WHAT THIS CHANGES
--   1. Agreeing to the analysis IS the path. When consent is given, the seven responsibilities are ACTIVE (one that is HELD stays held:
--      a hold is a protection, not a choice of path) and learning starts there. Nobody is chosen any more: the setter is gone.
--      People who agreed before this migration start at its moment; older conversations are not read again. `unified_people` keeps
--      its rows and now says one thing: since when a person's words are learned.
--   2. The previous passes receive no work: what still waited for them is closed. Every table, row and writer stays, because Reflect and
--      the reconciliation write through them, and because the recovery references read them.
--   3. A call's disagreements are claimed, read, decided and settled together, once Read has finished with the call. Each keeps its own
--      row, its own decision, its own bound and its own later chance. A decision is compared with the world it was read in, so
--      two decisions of one request do not make each other stale; anything newer from elsewhere still does.
--
-- Without consent nothing changes for a person here: no responsibility becomes active, nothing is learned.

CREATE FUNCTION pg_temp.isr01_0304_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> coalesce((e ->> 'times')::integer, 1) THEN RAISE EXCEPTION 'ISR01_0304 % anchor found % times: %', p_function, v_n, left(e ->> 'from', 80); END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. AGREEING IS THE PATH
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.activation_mode_events DROP CONSTRAINT cognition_activation_mode_events_actor_check;
ALTER TABLE cognition_private.activation_mode_events ADD CONSTRAINT cognition_activation_mode_events_actor_check CHECK (actor IN ('OPERATOR', 'AUTOMATIC_HOLD', 'CONSENT'));

CREATE FUNCTION cognition_private.start_learning_v1(p_user_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_responsibility text;
BEGIN
  FOREACH v_responsibility IN ARRAY ARRAY['CONSOLIDATION', 'INTERPRETATION', 'PICTURE', 'READING_FORMATION', 'RECONCILIATION', 'RETRIEVAL', 'STEWARDSHIP'] LOOP
    IF NOT EXISTS (SELECT 1 FROM cognition_private.activation_modes m WHERE m.user_id = p_user_id AND m.responsibility = v_responsibility AND m.mode IN ('ACTIVE', 'HELD')) THEN
      PERFORM cognition_private.change_mode_v1(p_user_id, v_responsibility, 'ACTIVE', 'CONSENT_GIVEN', 'CONSENT');
    END IF;
  END LOOP;
  -- The first agreement is the start, and stays it: words said while the analysis was not permitted are kept out by their own stamp.
  INSERT INTO cognition_private.unified_people (user_id, enabled) VALUES (p_user_id, true) ON CONFLICT (user_id) DO NOTHING;
END$$;

CREATE FUNCTION cognition_private.start_learning_at_consent_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  PERFORM cognition_private.start_learning_v1(NEW.user_id);
  RETURN NULL;
END$$;
CREATE TRIGGER consent_heads_start_learning AFTER UPDATE ON cognition_private.consent_heads FOR EACH ROW
  WHEN (NEW.consent_state = 'GRANTED' AND OLD.consent_state IS DISTINCT FROM 'GRANTED')
  EXECUTE FUNCTION cognition_private.start_learning_at_consent_v1();

DROP FUNCTION public.server_set_unified_v1(uuid, boolean);
CREATE OR REPLACE FUNCTION cognition_private.unified_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.unified_people u WHERE u.user_id = p_user_id)
$$;
COMMENT ON TABLE cognition_private.unified_people IS 'Since when a person''s words are learned (from their agreement, 0304). `enabled` is read by nothing since 0304.';
SELECT pg_temp.isr01_0304_edit('public.server_claim_reflection_v1(integer,integer,integer,integer,integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'WHERE p.enabled AND x.ready_n > 0', 'to', 'WHERE x.ready_n > 0')));

DO $$
DECLARE v_user uuid;
BEGIN
  FOR v_user IN SELECT h.user_id FROM cognition_private.consent_heads h WHERE h.consent_state = 'GRANTED' ORDER BY h.user_id LOOP
    PERFORM cognition_private.start_learning_v1(v_user);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PREVIOUS PASSES RECEIVE NO WORK
-- ---------------------------------------------------------------------------------------------------------------------
UPDATE cognition_private.consolidation_work w SET state = 'DISCARDED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp()
 WHERE w.scope_kind <> 'RECONCILIATION' AND w.state IN ('PENDING', 'CLAIMED');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE DISAGREEMENTS OF A CALL, TOGETHER (A4)
-- ---------------------------------------------------------------------------------------------------------------------
-- When the world an item is judged on was read. What a decision may not overwrite is what came after that.
ALTER TABLE cognition_private.reconciliation_items ADD COLUMN read_at timestamptz;

-- Read has finished with a call: it ended, and nothing of it is still being read. A half that cannot be read for half an hour does not keep
-- the others waiting; what it brings later is a disagreement of its own.
CREATE FUNCTION cognition_private.call_read_v1(p_call_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM voice_private.calls c WHERE c.id = p_call_id AND c.state = 'ENDED'
    AND (c.ended_at < pg_catalog.clock_timestamp() - interval '30 minutes'
         OR (c.ended_at < pg_catalog.clock_timestamp() - interval '10 seconds'
             AND NOT EXISTS (SELECT 1 FROM voice_private.call_analysis_queue q WHERE q.call_id = c.id AND q.queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')))))
$$;

-- Every waiting disagreement of one call, the oldest call first. The guards and the bounds are each row's own, as they were.
CREATE FUNCTION public.server_claim_call_reconciliations_v1(p_claim_token uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_policy cognition_private.consolidation_policy;
  v_first record;
  v_w cognition_private.consolidation_work;
  v_head cognition_private.consent_heads;
  v_mode text;
  v_items jsonb;
  v_try integer;
BEGIN
  IF p_claim_token IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_policy FROM cognition_private.consolidation_policy p WHERE p.policy_key = 'CONSOLIDATION_V1';
  FOR v_try IN 1..32 LOOP
    SELECT w.user_id, w.session_id, i.call_id INTO v_first
      FROM cognition_private.consolidation_work w JOIN cognition_private.reconciliation_items i ON i.id = w.scope_id
     WHERE w.scope_kind = 'RECONCILIATION' AND (w.state = 'PENDING' OR (w.state = 'CLAIMED' AND w.lease_until < clock_timestamp()))
       AND cognition_private.call_read_v1(i.call_id)
     ORDER BY w.created_at, w.id LIMIT 1 FOR UPDATE OF w SKIP LOCKED;
    IF NOT FOUND THEN RETURN NULL; END IF;
    -- One worker for one call: another instance that holds it takes them all.
    IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('isr01-reconcile:' || v_first.call_id::text, 0)) THEN RETURN NULL; END IF;
    v_head := cognition_private.lock_person_v1(v_first.user_id, false);
    SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(v_first.user_id, 'RECONCILIATION') m;
    v_items := '[]'::jsonb;
    FOR v_w IN
      SELECT w.* FROM cognition_private.consolidation_work w JOIN cognition_private.reconciliation_items i ON i.id = w.scope_id
       WHERE w.user_id = v_first.user_id AND i.call_id = v_first.call_id AND w.scope_kind = 'RECONCILIATION'
         AND (w.state = 'PENDING' OR (w.state = 'CLAIMED' AND w.lease_until < clock_timestamp()))
       ORDER BY i.call_turn_index, i.live_event_seq, i.id FOR UPDATE OF w
    LOOP
      IF v_mode = 'HELD' AND v_head.user_id IS NOT NULL AND v_head.epoch = v_w.consent_epoch
         AND cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN
        INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
        SELECT v_w.user_id, 'RECONCILIATION', 'HELD', 'CONSOLIDATION_OWED', 'HELD_OWED', 'RESPONSIBILITY_HELD', ARRAY[v_w.scope_id], v_w.session_id, v_w.consent_epoch
         WHERE NOT cognition_private.consolidation_owed_open_v1(v_w.user_id, 'RECONCILIATION', v_w.scope_id);
      END IF;
      IF v_mode IS DISTINCT FROM 'ACTIVE' OR v_head.user_id IS NULL OR v_head.epoch <> v_w.consent_epoch
         OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head))
         OR cognition_private.subject_barred_v1(v_w.user_id, 'SESSION', v_w.session_id) THEN
        UPDATE cognition_private.consolidation_work w SET state = 'DISCARDED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp() WHERE w.id = v_w.id;
      ELSIF v_w.attempts >= v_policy.max_attempts THEN
        UPDATE cognition_private.consolidation_work w SET state = 'FAILED_OWED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp(),
               cognitive_outcome = 'FAILED_OWED' WHERE w.id = v_w.id;
        INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id, consent_epoch)
        VALUES (v_w.user_id, 'RECONCILIATION', v_mode, 'CONSOLIDATION_OUTCOME', 'FAILED_OWED', 'FAILED_OWED', ARRAY[v_w.scope_id], v_w.session_id, v_w.consent_epoch);
      ELSE
        UPDATE cognition_private.consolidation_work w SET state = 'CLAIMED', attempts = w.attempts + 1, claim_token = p_claim_token, claimed_at = clock_timestamp(),
               lease_until = clock_timestamp() + make_interval(secs => v_policy.lease_seconds) WHERE w.id = v_w.id;
        v_items := v_items || jsonb_build_object('workId', v_w.id, 'itemId', v_w.scope_id);
      END IF;
    END LOOP;
    IF jsonb_array_length(v_items) > 0 THEN
      RETURN jsonb_build_object('userId', v_first.user_id, 'sessionId', v_first.session_id, 'callId', v_first.call_id, 'epoch', v_head.epoch, 'items', v_items);
    END IF;
  END LOOP;
  RETURN NULL;
END$$;

-- What they are judged on, read once: each live reading, the words of its turn, what was said after the first of them (and what was said
-- elsewhere about the topics they name), and the person's topics. The items are based on the world as it stands here.
CREATE FUNCTION public.server_read_call_reconciliations_v1(p_user_id uuid, p_claim_token uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_ids uuid[];
  v_turns uuid[];
  v_named uuid[];
  v_session uuid;
  v_from integer;
  v_bound integer;
  v_units uuid[];
  v_items jsonb;
BEGIN
  IF p_user_id IS NULL OR p_claim_token IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, false);
  SELECT array_agg(i.id), array_agg(DISTINCT i.turn_id), min(i.session_id::text)::uuid,
         array_agg(DISTINCT n.id) FILTER (WHERE n.id IS NOT NULL)
    INTO v_ids, v_turns, v_session, v_named
    FROM cognition_private.consolidation_work w
    JOIN cognition_private.reconciliation_items i ON i.id = w.scope_id AND i.user_id = w.user_id
    LEFT JOIN LATERAL unnest(array_append(i.durable_thread_ids, i.live_thread_ref)) n(id) ON true
   WHERE w.user_id = p_user_id AND w.scope_kind = 'RECONCILIATION' AND w.state = 'CLAIMED' AND w.claim_token = p_claim_token AND w.consent_epoch = v_head.epoch;
  IF v_ids IS NULL OR NOT cognition_private.knowledge_usable_for_v1(p_user_id) OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head))
     OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_session) THEN
    RETURN NULL;
  END IF;
  SELECT p.backstop_units INTO v_bound FROM cognition_private.consolidation_policy p WHERE p.policy_key = 'CONSOLIDATION_V1';
  v_from := COALESCE((SELECT min(u.session_position) FROM public.conversation_units u WHERE u.source_turn_id = ANY (v_turns)), 0);
  v_units := ARRAY(SELECT u.id FROM public.conversation_units u WHERE u.source_turn_id = ANY (v_turns) AND u.user_id = p_user_id)
    || ARRAY(SELECT u.id FROM public.conversation_units u
              WHERE u.user_id = p_user_id AND NOT u.source_turn_id = ANY (v_turns)
                AND ((u.session_id = v_session AND u.session_position > v_from)
                     OR u.id IN (SELECT r.cu_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) r
                                  WHERE r.user_id = p_user_id AND r.thread_id = ANY (v_named) AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', r.thread_id)))
              ORDER BY u.created_at DESC, u.id LIMIT v_bound * 4);
  UPDATE cognition_private.reconciliation_items i
     SET read_at = clock_timestamp(), evidence_seen = GREATEST(i.evidence_seen, cognition_private.reconciliation_evidence_v1(i)),
         basis_identity_version = COALESCE((SELECT c.current_version FROM public.conversation_world_thread_identity_clocks c WHERE c.user_id = p_user_id), 0)
   WHERE i.id = ANY (v_ids);
  SELECT jsonb_agg(jsonb_build_object('itemId', i.id, 'turnId', i.turn_id, 'sessionId', i.session_id, 'track', i.track, 'reconsiderations', i.reconsiderations,
           'live', CASE WHEN e.call_id IS NULL OR EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.session_id = e.session_id
                                                            AND f.state = 'CONFIRMED' AND f.confirmed_at >= e.recorded_at)
                        THEN NULL ELSE jsonb_build_object('label', e.label, 'kind', e.kind, 'confidence', e.confidence,
                          'threadRef', CASE WHEN e.thread_ref IS NOT NULL AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', e.thread_ref) THEN e.thread_ref END) END)
         ORDER BY i.call_turn_index, i.live_event_seq, i.id) INTO v_items
    FROM cognition_private.reconciliation_items i
    LEFT JOIN voice_private.call_attention_events e ON e.call_id = i.call_id AND e.event_seq = i.live_event_seq AND e.user_id = p_user_id
   WHERE i.id = ANY (v_ids);
  RETURN jsonb_build_object('items', v_items, 'units', cognition_private.consolidation_units_v1(p_user_id, v_units),
    'others', (SELECT COALESCE(jsonb_agg(jsonb_build_object('threadId', o.thread_id, 'name', o.name_text, 'gist', o.gist, 'headRevisionId', o.head_revision_id) ORDER BY o.thread_id), '[]'::jsonb)
                 FROM (SELECT c.* FROM cognition_private.consolidation_topics_v1(p_user_id) c ORDER BY c.thread_id = ANY (v_named) DESC NULLS LAST, c.thread_id LIMIT 200) o));
END$$;

-- The decision of ONE disagreement, as it was, with two differences: what it is compared with (the world it was read in; the
-- decisions of its own request are not news to it), and that it may rest on the change another decision of the same call already made.
SELECT pg_temp.isr01_0304_edit('public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $q$  v_establish jsonb; -- ISR-01 (0287)$q$, 'to', $q$  v_together uuid[];  -- ISR-01 (0304): the revisions of the decisions made on the same reading of the world
  v_establish jsonb; -- ISR-01 (0287)$q$),
  jsonb_build_object('from', $q$NOT IN ('verdict', 'reasonCode', 'revisions', 'establish'))$q$, 'to', $q$NOT IN ('verdict', 'reasonCode', 'revisions', 'establish', 'settledWith'))$q$),
  jsonb_build_object('from', $q$     OR (v_verdict IN ('DURABLE_STANDS', 'STILL_OPEN')) <> (jsonb_array_length(v_revisions) + jsonb_array_length(v_establish) = 0)$q$,
    'to', $q$     -- ISR-01 (0304): or names the decision that already made its change.
     OR (v_verdict IN ('DURABLE_STANDS', 'STILL_OPEN') OR p_decision ? 'settledWith') <> (jsonb_array_length(v_revisions) + jsonb_array_length(v_establish) = 0)
     OR (p_decision ? 'settledWith' AND v_verdict IN ('DURABLE_STANDS', 'STILL_OPEN'))$q$),
  jsonb_build_object('from', $q$COALESCE(v_item.rebased_at, v_item.detected_at) /* ISR-01 (0275): the instant the item was last based on */$q$, 'times', 4,
    'to', $q$GREATEST(v_item.read_at, v_item.rebased_at, v_item.detected_at) /* ISR-01 (0275, 0304): the instant the item was last based on */$q$),
  jsonb_build_object('from', $q$                              WHERE n.user_id = p_user_id AND n.revision_kind = 'REATTRIBUTION' AND$q$,
    'to', $q$                              WHERE n.user_id = p_user_id AND n.revision_kind = 'REATTRIBUTION' AND NOT n.id = ANY (v_together) AND$q$),
  jsonb_build_object('from', $q$                         ON n.user_id = p_user_id AND n.committed_at$q$, 'to', $q$                         ON n.user_id = p_user_id AND NOT n.id = ANY (v_together) AND n.committed_at$q$),
  jsonb_build_object('from', $q$  v_version := COALESCE((SELECT c.current_version$q$, 'to', $q$  v_together := ARRAY(SELECT r FROM cognition_private.reconciliation_items o, unnest(o.revision_ids) r
                       WHERE o.user_id = p_user_id AND o.call_id = v_item.call_id AND o.id <> v_item.id AND o.decided_at >= v_item.read_at);
  v_version := COALESCE((SELECT c.current_version$q$),
  jsonb_build_object('from', $q$  v_refused := NULL;
  IF jsonb_array_length(v_revisions)$q$, 'to', $q$  v_refused := NULL;
  IF p_decision ? 'settledWith' THEN
    SELECT o.revision_ids INTO v_ids FROM cognition_private.reconciliation_items o
     WHERE o.id = (p_decision ->> 'settledWith')::uuid AND o.id <> v_item.id AND o.user_id = p_user_id AND o.call_id = v_item.call_id
       AND o.state IN ('LIVE_ADOPTED', 'BOTH_REFINED') AND o.decided_at >= v_item.read_at;
    IF NOT FOUND THEN v_refused := 'SETTLED_WITH_NOT_DECIDED'; v_ids := '{}'; END IF;
  END IF;
  IF jsonb_array_length(v_revisions)$q$)));

-- Every decision made, the claimed rows are settled together. What the request itself changed is not new evidence for a disagreement it left
-- open; everything after it is.
CREATE FUNCTION public.server_settle_call_reconciliations_v1(p_user_id uuid, p_claim_token uuid, p_outcomes jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  e jsonb;
  v_out jsonb := '{}'::jsonb;
BEGIN
  IF p_user_id IS NULL OR p_claim_token IS NULL OR jsonb_typeof(p_outcomes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_outcomes) NOT BETWEEN 1 AND 256 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  PERFORM cognition_private.lock_person_v1(p_user_id, false);
  UPDATE cognition_private.reconciliation_items i SET evidence_seen = GREATEST(i.evidence_seen, i.evidence_seen + (
           SELECT count(*) FROM cognition_private.reconciliation_items o, unnest(o.revision_ids) r JOIN cognition_private.understanding_revisions n ON n.id = r
            WHERE o.user_id = p_user_id AND o.call_id = i.call_id AND o.id <> i.id AND o.decided_at >= i.read_at
              AND (n.thread_id = ANY (array_append(i.durable_thread_ids, i.live_thread_ref)) OR n.related_thread_id = ANY (array_append(i.durable_thread_ids, i.live_thread_ref))))::integer)
    FROM cognition_private.consolidation_work w
   WHERE w.user_id = p_user_id AND w.scope_kind = 'RECONCILIATION' AND w.scope_id = i.id AND w.state = 'CLAIMED' AND w.claim_token = p_claim_token AND i.state = 'STILL_OPEN';
  FOR e IN SELECT x FROM jsonb_array_elements(p_outcomes) x LOOP
    v_out := v_out || jsonb_build_object(e ->> 'workId', public.server_settle_consolidation_work_v1(p_user_id, (e ->> 'workId')::uuid, p_claim_token, e ->> 'outcome', e ->> 'cognitiveOutcome'));
  END LOOP;
  RETURN v_out;
END$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.start_learning_v1(uuid)', 'cognition_private.start_learning_at_consent_v1()', 'cognition_private.call_read_v1(uuid)',
      'public.server_claim_call_reconciliations_v1(uuid)', 'public.server_read_call_reconciliations_v1(uuid,uuid)', 'public.server_settle_call_reconciliations_v1(uuid,uuid,jsonb)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
    IF f LIKE 'public.%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f); END IF;
  END LOOP;
END$$;
