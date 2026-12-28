-- 0323 - Protection & Memory Control Completion, the leaving boundary (PO authorization of 2026-12-28, "Focused Protection Correction"; local; QAN-BL-INTEL-52 o).
--
-- Until now a permission check answered for a moment that was over when the request left: a change another server committed in between did not stop it.
--
-- 1. A request is let go for a short time only, and the time is written down under the person's lock (one row per person). The API writes the request to the
--    network inside that time or not at all (ai-usage/provider-departure.ts); past it, it asks again.
-- 2. What takes something back (a pause, a withdrawal, a deletion, a confirmed forgetting, an erasure) holds the person's lock, waits until the last time given has
--    passed, and only then commits. So once it has committed no request that was let go before it can still leave, on any server, and none is let go after it.
--    It waits at most the length of that time, and only when a request was let go within it. What only gives (a grant, a resumption) waits for nothing.
-- 3. The voice a reply is spoken with is asked under the same boundary, sentence by sentence, with the number the sentence was written under. A forgetting the
--    reply's own message confirmed does not take back the reply that tells it.
--
-- No content, no text judged, no request to a model, no recurring work. Local only.

CREATE FUNCTION pg_temp.pmc_0323_edit(p_function regprocedure, p_from text, p_to text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
BEGIN
  p_from := replace(p_from, E'\r', '');
  IF (length(v_definition) - length(replace(v_definition, p_from, ''))) / length(p_from) <> 1 THEN
    RAISE EXCEPTION '0323: % is not the text this migration edits: %', p_function, left(p_from, 80);
  END IF;
  EXECUTE replace(v_definition, p_from, replace(p_to, E'\r', ''));
END$$;

-- 1. THE TIME A REQUEST WAS LET GO FOR
CREATE TABLE cognition_private.request_leaves (
  user_id uuid NOT NULL PRIMARY KEY REFERENCES public.users (id) ON DELETE CASCADE,
  leaves_before timestamptz NOT NULL);
ALTER TABLE cognition_private.request_leaves OWNER TO postgres;
ALTER TABLE cognition_private.request_leaves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.request_leaves FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.request_leaves', 'ACCOUNT_CASCADE');

-- Longer than the API's own bound (KNOWLEDGE_CHECK_FRESH_MS, 1 000 ms, counted there from before the question).
CREATE FUNCTION cognition_private.leaving_time_v1() RETURNS interval LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT interval '1250 milliseconds' $$;

-- Written while the person's lock is held, shared (lock_knowledge_epoch_v1): a change commits before it, or waits for it.
CREATE FUNCTION cognition_private.let_leave_v1(p_user_id uuid) RETURNS void LANGUAGE sql VOLATILE SET search_path = '' AS $$
  INSERT INTO cognition_private.request_leaves AS l (user_id, leaves_before) VALUES (p_user_id, pg_catalog.clock_timestamp() + cognition_private.leaving_time_v1())
  ON CONFLICT (user_id) DO UPDATE SET leaves_before = greatest(l.leaves_before, pg_catalog.clock_timestamp() + cognition_private.leaving_time_v1())
$$;

-- 2. A CHANGE WAITS FOR WHAT WAS LET GO
CREATE FUNCTION cognition_private.wait_for_leaving_v1(p_user_id uuid) RETURNS void LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE v_left double precision;
BEGIN
  -- (every caller holds it already; asked here so that nothing can be let go while this waits)
  PERFORM pg_catalog.pg_advisory_xact_lock(cognition_private.person_lock_key_v1(p_user_id));
  LOOP
    SELECT extract(epoch FROM l.leaves_before - pg_catalog.clock_timestamp()) INTO v_left FROM cognition_private.request_leaves l WHERE l.user_id = p_user_id;
    EXIT WHEN v_left IS NULL OR v_left <= 0;
    PERFORM pg_catalog.pg_sleep(least(v_left + 0.001, extract(epoch FROM cognition_private.leaving_time_v1())));
  END LOOP;
END$$;

SELECT pg_temp.pmc_0323_edit('cognition_private.advance_v1(uuid, uuid, text, text, text)'::regprocedure, $e$BEGIN
  PERFORM pg_catalog.set_config('cognition.definer', pg_catalog.txid_current()::text, true);$e$, $e$BEGIN
  IF p_act NOT IN ('GRANT', 'RESUME') THEN PERFORM cognition_private.wait_for_leaving_v1(p_user_id); END IF; /* 0323 */
  PERFORM pg_catalog.set_config('cognition.definer', pg_catalog.txid_current()::text, true);$e$);

SELECT pg_temp.pmc_0323_edit('public.begin_ai_provider_call_v4(uuid, uuid, uuid, uuid, text, text, text, text, text, bigint)'::regprocedure, $e$  RETURN QUERY SELECT b.begin_outcome,$e$,
  $e$  PERFORM cognition_private.let_leave_v1(p_user_id); /* 0323 */
  RETURN QUERY SELECT b.begin_outcome,$e$);

-- 3. THE VOICE OF A REPLY
-- May a sentence written under p_epoch (none: under the number its message was stamped with) still be given to the voice? If so it is let go.
CREATE FUNCTION cognition_private.speech_may_leave_v1(p_user_id uuid, p_turn_id uuid, p_epoch bigint) RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_head bigint := cognition_private.lock_knowledge_epoch_v1(p_user_id);
  v_given bigint := coalesce(p_epoch, (SELECT e.epoch FROM cognition_private.evidence_epochs e WHERE e.evidence_id = p_turn_id AND e.user_id = p_user_id), 1);
BEGIN
  IF NOT cognition_private.knowledge_stands_v1(p_user_id, p_epoch, p_turn_id, v_head)
     AND EXISTS (SELECT 1 FROM cognition_private.consent_events v WHERE v.user_id = p_user_id AND v.epoch_after > v_given AND v.act NOT IN ('GRANT', 'RESUME')
                  AND NOT EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.id = v.command_id AND c.user_id = p_user_id AND c.source_turn_id = p_turn_id)) THEN RETURN false; END IF;
  PERFORM cognition_private.let_leave_v1(p_user_id);
  RETURN true;
END$$;

CREATE FUNCTION public.server_begin_call_reply_speech_v2(p_user_id uuid, p_call_id uuid, p_connection_epoch bigint, p_call_turn_index integer, p_provider_call_id uuid,
  p_requested_model text, p_knowledge_epoch bigint) RETURNS TABLE (outcome text) LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_turn uuid;
BEGIN
  IF p_user_id IS NULL OR p_knowledge_epoch < 1 THEN RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT e.user_turn_id INTO v_turn FROM voice_private.call_exchanges e WHERE e.call_id = p_call_id AND e.call_turn_index = p_call_turn_index AND e.user_id = p_user_id;
  IF FOUND AND NOT cognition_private.speech_may_leave_v1(p_user_id, v_turn, p_knowledge_epoch) THEN RETURN QUERY SELECT 'KNOWLEDGE_CHANGED'::text; RETURN; END IF;
  RETURN QUERY SELECT b.outcome FROM public.server_begin_call_reply_speech_v1(p_user_id, p_call_id, p_connection_epoch, p_call_turn_index, p_provider_call_id, p_requested_model) b;
END$$;

CREATE FUNCTION public.server_admit_live_reply_segment_v2(p_user_id uuid, p_reply_id uuid, p_segment_index integer, p_call_id uuid, p_requested_model text, p_spoken_chars integer,
  p_lease_seconds integer, p_knowledge_epoch bigint) RETURNS TABLE (outcome text) LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_turn uuid;
BEGIN
  IF p_user_id IS NULL OR p_knowledge_epoch < 1 THEN RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT s.source_turn_id INTO v_turn FROM voice_private.live_reply_streams s WHERE s.reply_id = p_reply_id AND s.user_id = p_user_id;
  IF FOUND AND NOT cognition_private.speech_may_leave_v1(p_user_id, v_turn, p_knowledge_epoch) THEN RETURN QUERY SELECT 'KNOWLEDGE_CHANGED'::text; RETURN; END IF;
  RETURN QUERY SELECT a.outcome FROM public.server_admit_live_reply_segment_v1(p_user_id, p_reply_id, p_segment_index, p_call_id, p_requested_model, p_spoken_chars, p_lease_seconds) a;
END$$;

CREATE FUNCTION public.server_retry_live_reply_segment_v2(p_user_id uuid, p_reply_id uuid, p_segment_index integer, p_previous_call_id uuid, p_call_id uuid, p_requested_model text,
  p_lease_seconds integer, p_knowledge_epoch bigint) RETURNS TABLE (outcome text) LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_turn uuid;
BEGIN
  IF p_user_id IS NULL OR p_knowledge_epoch < 1 THEN RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT s.source_turn_id INTO v_turn FROM voice_private.live_reply_streams s WHERE s.reply_id = p_reply_id AND s.user_id = p_user_id;
  IF FOUND AND NOT cognition_private.speech_may_leave_v1(p_user_id, v_turn, p_knowledge_epoch) THEN RETURN QUERY SELECT 'KNOWLEDGE_CHANGED'::text; RETURN; END IF;
  RETURN QUERY SELECT r.outcome FROM public.server_retry_live_reply_segment_v1(p_user_id, p_reply_id, p_segment_index, p_previous_call_id, p_call_id, p_requested_model, p_lease_seconds) r;
END$$;

-- The same question once more, for a sentence whose connection opened too late: its attempt is on record already.
CREATE FUNCTION public.server_speech_may_still_leave_v1(p_user_id uuid, p_provider_call_id uuid, p_knowledge_epoch bigint) RETURNS TABLE (may_leave boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_turn uuid;
BEGIN
  IF p_user_id IS NULL OR p_provider_call_id IS NULL OR p_knowledge_epoch < 1 THEN RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT c.source_turn_id INTO v_turn FROM public.ai_provider_calls c
   WHERE c.id = p_provider_call_id AND c.user_id = p_user_id AND c.call_state = 'PENDING' AND c.feature_family = 'SPEECH_SYNTHESIS';
  RETURN QUERY SELECT FOUND AND cognition_private.speech_may_leave_v1(p_user_id, v_turn, p_knowledge_epoch);
END$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.leaving_time_v1()', 'cognition_private.let_leave_v1(uuid)', 'cognition_private.wait_for_leaving_v1(uuid)', 'cognition_private.speech_may_leave_v1(uuid,uuid,bigint)',
    'public.server_speech_may_still_leave_v1(uuid,uuid,bigint)', 'public.server_begin_call_reply_speech_v2(uuid,uuid,bigint,integer,uuid,text,bigint)', 'public.server_admit_live_reply_segment_v2(uuid,uuid,integer,uuid,text,integer,integer,bigint)',
    'public.server_retry_live_reply_segment_v2(uuid,uuid,integer,uuid,uuid,text,integer,bigint)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
    IF f LIKE 'public.%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f); END IF;
  END LOOP;
END$$;
