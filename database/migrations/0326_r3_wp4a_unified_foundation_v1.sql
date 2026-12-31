-- R3 WP4-A: the unified foundation. Approved by the Product Owner on 2026-12-31 with binding amendments (docs/final-roadmap/
-- ANDEEL_R3_WP4A_EXECUTION_CONTRACT_v1.md). No provider call is added, nothing already known is changed or deleted. Forward only.
--
-- 1. AM-01. With no consent text installed, analysis is refused exactly as for a person who has not agreed. The old behaviour (no text means
--    permitted) stays only for an isolated database whose OWNER says so in a row no role can write (recovery and synthetic comparisons).
-- 2. AM-02. Learning cannot stop, or be paid for and thrown away, without anybody knowing:
--    a. a person whose analysis may not run is not claimed (one paused person stopped everybody's learning);
--    b. words said while analysis was off, or before the person's agreement changed, are not claimed with the rest (they were refused only after
--       Luna had read them, and claimed again at once, for ever). 0236's rule for such words is unchanged: they are never learned;
--    c. a turn whose event was delivered and then lost by the transport is delivered again, at most five times, then set aside so the turns after it go on;
--    d. a stretch whose Readings could not be written is not recorded as learned; e. an operator can count, without content, what waits and why.
-- 3. A4 - A7. The live map (V2 only: V1, on which every Replay build, digest and share copy rests, is untouched):
--    a Reading known when this conversation began stands on the topic an earlier conversation placed it on; the person's own words under a Reading are derived
--    from its evidence when it is read; a Reading formed without a new fact is recorded in its conversation; the matters still open are readable by their owner.

-- 1. AM-01 -------------------------------------------------------------------------------------------------------------------------------------------------

-- One row at most, about the database and nobody in it. No role is granted anything on it: only the database's owner writes it (database/allow-synthetic-analysis.mjs).
CREATE TABLE cognition_private.synthetic_analysis_allowance (
  only_row boolean PRIMARY KEY DEFAULT true CHECK (only_row),
  installed_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE cognition_private.synthetic_analysis_allowance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.synthetic_analysis_allowance FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION cognition_private.analysis_permitted_v1(p_state text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $function$
  SELECT p_state = 'GRANTED_CURRENT'
      OR (p_state = 'GATE_NOT_INSTALLED' AND EXISTS (SELECT 1 FROM cognition_private.synthetic_analysis_allowance)) /* R3 WP4-A (0326) */
$function$;

CREATE FUNCTION cognition_private.analysis_permitted_for_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $function$
  SELECT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(cognition_private.head_or_default_v1(p_user_id,
    (SELECT h FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id))))
$function$;
REVOKE ALL ON FUNCTION cognition_private.analysis_permitted_for_v1(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- 2b. Whether evidence_fence_v1 would refuse any of these turns by consent once they are read again now (a deletion the person asked for between is no change of agreement).
CREATE FUNCTION cognition_private.outside_agreement_v1(p_user_id uuid, p_turn_ids uuid[])
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $function$
  SELECT EXISTS (
    SELECT 1 FROM unnest(p_turn_ids) i(id)
      LEFT JOIN cognition_private.evidence_epochs e ON e.evidence_id = i.id
      CROSS JOIN (SELECT coalesce((SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id), 1) AS epoch) now
     WHERE NOT coalesce(e.analysis_permitted, true)
        OR now.epoch - coalesce(e.epoch, 1) <> (SELECT count(*) FROM cognition_private.consent_events v
              WHERE v.user_id = p_user_id AND v.act = 'SUPPRESS' AND v.epoch_after > coalesce(e.epoch, 1) AND v.epoch_after <= now.epoch))
$function$;
REVOKE ALL ON FUNCTION cognition_private.outside_agreement_v1(uuid, uuid[]) FROM PUBLIC, anon, authenticated, service_role;

-- 2c. An event the transport accepted (PUBLISHED) and lost: no execution ever began, or one began and nobody has touched it since. Fifteen minutes after its delivery,
-- doubling with each time, only the person's earliest such turn (the later ones wait on it), at most five times; then QUARANTINED, which readiness (0230) does not
-- wait on and which an operator can re-arm. A copy that was not lost after all is absorbed by the execution's identity (0022).
CREATE FUNCTION public.rearm_lost_runtime_events_v1(p_batch_size integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
DECLARE
  v record;
  v_number integer;
  v_automatic integer;
  v_done integer := 0;
BEGIN
  FOR v IN
    SELECT o.event_id, o.attempt_count, o.published_at FROM public.runtime_event_outbox o
     WHERE o.event_type = 'ConversationTurnCompleted' AND o.status = 'PUBLISHED'
       AND o.published_at < pg_catalog.clock_timestamp() - interval '15 minutes'
       AND o.published_at > pg_catalog.clock_timestamp() - interval '7 days'
       AND o.created_at >= voice_private.post_response_ordering_epoch_v1()
       AND NOT EXISTS (SELECT 1 FROM public.post_response_intelligence_executions e WHERE e.source_turn_id = o.subject_turn_id
                        AND (e.state <> 'RUNNING' OR e.updated_at > pg_catalog.clock_timestamp() - interval '15 minutes'))
       AND NOT EXISTS (SELECT 1 FROM public.runtime_event_outbox p WHERE p.subject_user_id = o.subject_user_id AND p.event_type = o.event_type
                        AND p.status <> 'QUARANTINED' AND p.created_at >= voice_private.post_response_ordering_epoch_v1()
                        AND (p.created_at, p.event_id) < (o.created_at, o.event_id)
                        AND NOT EXISTS (SELECT 1 FROM public.post_response_intelligence_executions e WHERE e.source_turn_id = p.subject_turn_id AND e.state <> 'RUNNING'))
     ORDER BY o.published_at, o.event_id
     FOR UPDATE OF o SKIP LOCKED
     LIMIT LEAST(GREATEST(COALESCE(p_batch_size, 1), 1), 100)
  LOOP
    SELECT COALESCE(max(r.rearm_number), 0) + 1, COALESCE(max(r.automatic_number) FILTER (WHERE r.origin = 'AUTOMATIC'), 0) + 1
      INTO v_number, v_automatic FROM public.runtime_event_outbox_rearms r WHERE r.event_id = v.event_id;
    CONTINUE WHEN v.published_at > pg_catalog.clock_timestamp() - interval '15 minutes' * pg_catalog.power(2, LEAST(v_automatic, 6) - 1);
    IF v_automatic > 5 THEN
      UPDATE public.runtime_event_outbox x SET status = 'QUARANTINED', published_at = NULL, transport_message_id = NULL,
             last_error_code = 'MAX_ATTEMPTS_EXCEEDED', updated_at = CURRENT_TIMESTAMP WHERE x.event_id = v.event_id;
    ELSE
      INSERT INTO public.runtime_event_outbox_rearms (event_id, rearm_number, origin, automatic_number, quarantined_attempts)
      VALUES (v.event_id, v_number, 'AUTOMATIC', v_automatic, v.attempt_count);
      UPDATE public.runtime_event_outbox x SET status = 'RETRY', attempt_count = 0, next_attempt_at = CURRENT_TIMESTAMP, published_at = NULL,
             transport_message_id = NULL, last_error_code = 'TRANSPORT_UNAVAILABLE', updated_at = CURRENT_TIMESTAMP WHERE x.event_id = v.event_id;
    END IF;
    v_done := v_done + 1;
  END LOOP;
  RETURN v_done;
END$function$;
REVOKE ALL ON FUNCTION public.rearm_lost_runtime_events_v1(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rearm_lost_runtime_events_v1(integer) TO service_role;
CREATE INDEX runtime_event_outbox_published_turns_idx ON public.runtime_event_outbox (published_at)
  WHERE event_type = 'ConversationTurnCompleted' AND status = 'PUBLISHED';

-- 2e. What of the last seven days still waits to be learned although its conversation has been silent for half an hour, by cause. Counts and ages only: no person, no word.
CREATE FUNCTION public.server_learning_waiting_v1()
RETURNS TABLE(cause text, turns integer, people integer, oldest_seconds integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $function$
  WITH quiet AS MATERIALIZED (
    SELECT c.id, c.user_id FROM cognition_private.unified_people p JOIN public.conversation_sessions c ON c.user_id = p.user_id
     WHERE p.enabled AND cognition_private.analysis_permitted_for_v1(p.user_id) AND cognition_private.formation_active_v1(p.user_id)
       AND NOT cognition_private.subject_barred_v1(p.user_id, 'SESSION', c.id)
       AND EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.session_id = c.id AND t.created_at > pg_catalog.clock_timestamp() - interval '7 days')
       AND NOT EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.session_id = c.id AND t.created_at > pg_catalog.clock_timestamp() - interval '30 minutes')),
  waiting AS (
    SELECT q.user_id, u.said_at,
           CASE WHEN EXISTS (SELECT 1 FROM cognition_private.reflections r WHERE r.user_id = q.user_id AND r.state = 'CLAIMED' AND r.attempt > 1) THEN 'RETRYING'
                WHEN u.ready THEN 'READY_NOT_TAKEN'
                WHEN NOT EXISTS (SELECT 1 FROM public.post_response_intelligence_executions e WHERE e.source_turn_id = u.turn_id) THEN 'NOT_PROCESSED'
                WHEN EXISTS (SELECT 1 FROM public.post_response_intelligence_executions e WHERE e.source_turn_id = u.turn_id AND e.state = 'RUNNING') THEN 'RUNNING_LONG'
                ELSE 'NOT_ANALYSED' END AS cause
      FROM quiet q CROSS JOIN LATERAL cognition_private.unlearned_turns_v1(q.user_id, q.id) u
     WHERE NOT u.held AND u.said_at > pg_catalog.clock_timestamp() - interval '7 days'
       AND EXISTS (SELECT 1 FROM public.conversation_turns a WHERE a.source_turn_id = u.turn_id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED'))
  SELECT w.cause, count(*)::integer, count(DISTINCT w.user_id)::integer, extract(epoch FROM pg_catalog.clock_timestamp() - min(w.said_at))::integer
    FROM waiting w GROUP BY w.cause ORDER BY w.cause
$function$;
REVOKE ALL ON FUNCTION public.server_learning_waiting_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_learning_waiting_v1() TO service_role;

-- 3. A7: what is not clear yet - the matters still open, for their owner, on the topics they were said under. Nothing that ended, passed, was set aside or is being forgotten.
CREATE FUNCTION public.get_my_open_matters_v1()
RETURNS TABLE(memory_id uuid, content text, open_since timestamptz, thread_ids uuid[]) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $function$
DECLARE
  caller uuid := auth.uid();
  v_hidden uuid[];
  v_barred uuid[];
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(caller) THEN RETURN; END IF;
  v_hidden := cognition_private.owner_hidden_v1(caller, 'MEMORY');
  v_barred := cognition_private.barred_ids_v1(caller, 'THREAD');
  RETURN QUERY
  SELECT m.id, m.content, p.pending_since,
         ARRAY(SELECT DISTINCT t.id FROM unnest(cognition_private.memory_origin_turns_v1(caller, ARRAY[m.id])) o(turn_id)
                 CROSS JOIN LATERAL voice_private.call_attention_turn_threads_v1(o.turn_id) x(thread_id)
                 JOIN public.conversation_threads t ON t.id = x.thread_id AND t.user_id = caller WHERE NOT t.id = ANY (v_barred) ORDER BY t.id)
    FROM public.memory_retrieval_profiles p JOIN public.memories m ON m.id = p.memory_id AND m.user_id = caller
   WHERE p.user_id = caller AND p.pending_state = 'OPEN' AND p.ended_at IS NULL AND p.set_aside_at IS NULL
     AND cognition_private.passed_since_v1(m.expires_at, p.passed_at, p.last_stated_at) IS NULL
     AND NOT m.id = ANY (v_hidden) AND m.id IN (SELECT cognition_private.servable_memory_ids_v1(caller, ARRAY[m.id]))
   ORDER BY p.pending_since, m.id;
END$function$;
REVOKE ALL ON FUNCTION public.get_my_open_matters_v1() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_open_matters_v1() TO authenticated;

-- A5: the messages this very fact was learned from. Not those of a fact it replaced: words the person corrected are not quoted under what they said since.
CREATE FUNCTION cognition_private.memory_said_in_v1(p_user_id uuid, p_memory_id uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SET search_path = '' AS $function$
  SELECT e.source_turn_id FROM public.memory_subject_attributions a JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id AND e.user_id = a.user_id
   WHERE a.memory_id = p_memory_id AND a.user_id = p_user_id
  UNION SELECT s.source_turn_id FROM cognition_private.memory_evidence_sources s WHERE s.memory_id = p_memory_id AND s.user_id = p_user_id AND s.source_turn_id IS NOT NULL
  UNION SELECT k.source_turn_id FROM public.memory_control_commands k WHERE k.result_memory_id = p_memory_id AND k.user_id = p_user_id
$function$;
REVOKE ALL ON FUNCTION cognition_private.memory_said_in_v1(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- A5, from any conversation (the Product Owner's decision on the wording of forgetting, section 4c): the words a Reading rests on as their owner sees it at one moment of
-- one conversation, also those said in another. The map itself places a word only at a moment of its own conversation, so these are asked for when a Reading is opened.
-- What may be seen is the map's own answer: a Reading it does not show, or shows as waiting for review, gives nothing; nor does anything said after that moment, in a
-- conversation being deleted, or being forgotten. Replay never asks this: a saved or shared copy holds no words of another conversation.
CREATE FUNCTION public.get_my_reading_words_v1(p_session_id uuid, p_tc integer, p_reading_id uuid)
RETURNS TABLE(session_id uuid, session_position integer, said text, said_at timestamptz, this_conversation boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $function$
DECLARE
  caller uuid := auth.uid();
  v_facts uuid[];
  v_until timestamptz;
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF p_reading_id = ANY (cognition_private.owner_hidden_v1(caller, 'READING')) THEN RETURN; END IF;
  SELECT ARRAY(SELECT (e.value ->> 'memoryId')::uuid FROM jsonb_array_elements(m.evidence_participations) e
                WHERE (e.value ->> 'hypothesisId')::uuid = p_reading_id AND e.value ->> 'role' = 'SUPPORTING')
    INTO v_facts FROM public.get_session_historical_projection_v2(p_session_id, p_tc) m
   WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(m.readings) r WHERE (r.value ->> 'id')::uuid = p_reading_id AND r.value ->> 'evidenceChange' = 'NONE');
  IF v_facts IS NULL THEN RETURN; END IF;
  SELECT u.created_at INTO v_until FROM public.conversation_units u WHERE u.session_id = p_session_id AND u.user_id = caller AND u.session_position = p_tc;
  RETURN QUERY
  SELECT u.session_id, u.session_position, u.committed_text, t.created_at, u.session_id = p_session_id
    FROM (SELECT DISTINCT o.turn_id FROM unnest(v_facts) f(id) CROSS JOIN LATERAL cognition_private.memory_said_in_v1(caller, f.id) o(turn_id)) o
    JOIN public.conversation_turns t ON t.id = o.turn_id AND t.user_id = caller
    JOIN public.conversation_units u ON u.source_turn_id = t.id AND u.user_id = caller AND u.source_role = 'USER'
   WHERE CASE WHEN u.session_id = p_session_id THEN u.session_position <= p_tc ELSE u.created_at <= v_until END
     AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', u.session_id) AND NOT cognition_private.unit_withheld_v1(caller, u.id)
   ORDER BY t.created_at, u.session_id, u.session_position;
END$function$;
REVOKE ALL ON FUNCTION public.get_my_reading_words_v1(uuid, integer, uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_reading_words_v1(uuid, integer, uuid) TO authenticated;

-- The edits of what stands -----------------------------------------------------------------------------------------------------------------------------------
DO $migration$
DECLARE
  v_edit record;
  v_definition text;
BEGIN
  FOR v_edit IN SELECT * FROM (VALUES
    (1, 'cognition_private.providers_in_force_v1(cognition_private.consent_heads)',
     $e$  IF v_state = 'GATE_NOT_INSTALLED' THEN RETURN$e$,
     $e$  IF v_state = 'GATE_NOT_INSTALLED' AND cognition_private.analysis_permitted_v1(v_state) /* 0326 */ THEN RETURN$e$),
    (2, 'public.server_claim_reflection_v1(integer,integer,integer,integer,integer)',
     $e$AND NOT cognition_private.words_held_v1(r.user_id, r.completed_at)$e$,
     $e$AND NOT cognition_private.words_held_v1(r.user_id, r.completed_at) AND cognition_private.analysis_permitted_for_v1(r.user_id) /* 0326 */$e$),
    (3, 'public.server_claim_reflection_v1(integer,integer,integer,integer,integer)',
     $e$AND cognition_private.formation_active_v1(p.user_id) AND cognition_private.knowledge_usable_for_v1(p.user_id)$e$,
     $e$AND cognition_private.formation_active_v1(p.user_id) AND cognition_private.analysis_permitted_for_v1(p.user_id) /* 0326 */$e$),
    (4, 'cognition_private.unlearned_turns_v1(uuid,uuid)',
     $e$         EXISTS (SELECT 1 FROM awaited a JOIN cognition_private.forget_scopes f ON f.id = a.scope_id WHERE f.request_turn_id = t.id)$e$,
     $e$         cognition_private.outside_agreement_v1(p_user_id, t.id || ARRAY(SELECT y.id FROM public.conversation_turns y WHERE y.source_turn_id = t.id AND y.role = 'ASSISTANT')) /* 0326 */
           OR EXISTS (SELECT 1 FROM awaited a JOIN cognition_private.forget_scopes f ON f.id = a.scope_id WHERE f.request_turn_id = t.id)$e$),
    (5, 'public.server_complete_reflection_v1(uuid,integer,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb)',
     $e$    PERFORM public.post_response_owner_leave_v1();
  END IF;$e$,
     $e$    PERFORM public.post_response_owner_leave_v1();
  ELSE RAISE EXCEPTION 'REFLECTION_EXECUTION_MISSING' USING ERRCODE = '55000'; /* 0326: what she understood is not lost as if it were learned */
  END IF;$e$),
    (6, 'cognition_private.apply_knowledge_formation_v1(uuid,uuid,jsonb,uuid[])',
     $e$  PERFORM pg_catalog.set_config('qandeel.knowledge_formation_writer', 'FORMATION', true);$e$,
     $e$  PERFORM pg_catalog.set_config('qandeel.knowledge_formation_writer', 'FORMATION', true);
  -- 0326 (A6): what is formed or moved here belongs to this conversation, also when no new fact opened its place in time.
  IF jsonb_array_length(p_formation -> 'readings') + jsonb_array_length(p_formation -> 'moves') > 0 THEN
    PERFORM public.historical_capture_begin_v1(p_user_id, p_session_id, false);
  END IF;$e$),
    (7, 'public.get_session_historical_projection_v2(uuid,integer)',
     $e$  isr_barred_readings uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'READING');$e$,
     $e$  isr_barred_readings uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'READING');
  -- 0326: also what a forgetting that is not finished could still reach: neither placed from elsewhere nor given words.
  r3_hidden_readings uuid[] := cognition_private.owner_hidden_v1(auth.uid(), 'READING');$e$),
    (8, 'public.get_session_historical_projection_v2(uuid,integer)',
     $e$         v.thread_reading_appearances,$e$,
     $e$         -- 0326 (A4): a Reading already known when this conversation began stands on the topic an earlier conversation placed it on. Only what the baseline
         -- knew (nothing formed later), never from a deleted conversation, and this conversation's own appearance of the pair wins.
         v.thread_reading_appearances || (
           SELECT coalesce(jsonb_agg(jsonb_build_object('bindingId', x.binding_id, 'threadId', x.thread_id, 'hypothesisId', x.hypothesis_id, 'boundSp', 1, 'current', true)
                                     ORDER BY x.world_version, x.binding_id), '[]'::jsonb)
             FROM (SELECT DISTINCT ON (b.thread_id, b.hypothesis_id) b.binding_id, b.thread_id, b.hypothesis_id, b.world_version
                     FROM public.session_historical_baselines s
                     JOIN public.thread_reading_bindings b ON b.user_id = s.user_id AND b.world_version <= s.baseline_world_version AND b.session_id <> s.session_id
                    WHERE s.session_id = p_session_id AND s.user_id = caller AND b.unbound_sp IS NULL
                      AND NOT b.thread_id = ANY (isr_barred_threads) AND NOT b.hypothesis_id = ANY (r3_hidden_readings)
                      AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', b.session_id)
                      AND b.thread_id IN (SELECT (k.value ->> 'id')::uuid FROM jsonb_array_elements(v.threads) k)
                      AND b.hypothesis_id IN (SELECT (k.value ->> 'id')::uuid FROM jsonb_array_elements(v.readings) k)
                      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v.thread_reading_appearances) k
                                       WHERE (k.value ->> 'threadId')::uuid = b.thread_id AND (k.value ->> 'hypothesisId')::uuid = b.hypothesis_id)
                    ORDER BY b.thread_id, b.hypothesis_id, b.world_version DESC, b.binding_id) x),$e$),
    (9, 'public.get_session_historical_projection_v2(uuid,integer)',
     $e$                           AND NOT (h.id = ANY (isr_barred_readings))), 'REVIEW_PENDING') AS change   -- ISR-01 (0263): a barred Reading withheld
         FROM jsonb_array_elements(v.readings) AS e(value)
     )$e$,
     $e$                           AND NOT (h.id = ANY (isr_barred_readings))), 'REVIEW_PENDING') AS change   -- ISR-01 (0263): a barred Reading withheld
         FROM jsonb_array_elements(v.readings) AS e(value)
     ), said AS MATERIALIZED (
       -- 0326 (A5): the person's own words in this conversation that a Reading rests on: its supporting evidence, the message that evidence was learned from, that
       -- message's part. A part on one of the Reading's own topics comes first. Derived when read; stored nowhere; words being forgotten are not quoted.
       SELECT p.value ->> 'hypothesisId' AS reading_id, a.emerging_focus_id, u.session_position,
              EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(p_session_id, p_tc) c
                        JOIN public.thread_reading_bindings b ON b.thread_id = c.thread_id AND b.hypothesis_id = (p.value ->> 'hypothesisId')::uuid AND b.user_id = caller
                       WHERE c.cu_id = u.id) AS on_topic
         FROM jsonb_array_elements(v.evidence_participations) p
        CROSS JOIN LATERAL cognition_private.memory_said_in_v1(caller, (p.value ->> 'memoryId')::uuid) o(turn_id)
         JOIN public.conversation_units u ON u.source_turn_id = o.turn_id AND u.session_id = p_session_id AND u.user_id = caller
                                         AND u.source_role = 'USER' AND u.session_position <= p_tc
         JOIN public.conversation_emerging_focus_attention_events a ON a.cu_id = u.id AND a.emerging_focus_id IS NOT NULL
        WHERE p.value ->> 'role' = 'SUPPORTING' AND NOT (p.value ->> 'hypothesisId')::uuid = ANY (r3_hidden_readings)
          AND NOT cognition_private.unit_withheld_v1(caller, u.id)
     ), words AS MATERIALIZED (
       SELECT w.reading_id, jsonb_agg(jsonb_build_object('emergingFocusId', w.emerging_focus_id, 'groundedAtSp', w.session_position)
                                      ORDER BY w.on_topic DESC, w.session_position) AS groundings
         FROM (SELECT DISTINCT ON (s.reading_id, s.emerging_focus_id) s.* FROM said s
                ORDER BY s.reading_id, s.emerging_focus_id, s.on_topic DESC, s.session_position) w
        GROUP BY w.reading_id
     )$e$),
    (10, 'public.get_session_historical_projection_v2(uuid,integer)',
     $e$                      THEN e.value || jsonb_build_object('evidenceChange', 'NONE')$e$,
     $e$                      THEN e.value || jsonb_build_object('evidenceChange', 'NONE')
                           || CASE WHEN e.value -> 'subjectGroundings' = '[]'::jsonb AND w.groundings IS NOT NULL
                                   THEN jsonb_build_object('subjectGroundings', w.groundings) ELSE '{}'::jsonb END /* 0326 (A5) */$e$),
    (11, 'public.get_session_historical_projection_v2(uuid,integer)',
     $e$          JOIN reliance r ON r.reading_id = e.value ->> 'id') AS readings,$e$,
     $e$          JOIN reliance r ON r.reading_id = e.value ->> 'id'
          LEFT JOIN words w ON w.reading_id = e.value ->> 'id') AS readings,$e$)
  ) AS e(n, fn, was, becomes) ORDER BY n LOOP
    v_definition := replace(pg_get_functiondef(v_edit.fn::regprocedure), E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, replace(v_edit.was, E'\r', ''), ''))) / length(replace(v_edit.was, E'\r', '')) <> 1 THEN
      RAISE EXCEPTION '0326: % is not the text this migration edits (edit %)', v_edit.fn, v_edit.n;
    END IF;
    EXECUTE replace(v_definition, replace(v_edit.was, E'\r', ''), replace(v_edit.becomes, E'\r', ''));
  END LOOP;
END$migration$;
