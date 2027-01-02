-- R3 WP5 (QAN-BL-NOTIF-03): REMINDERS THE PERSON ASKED FOR.
--
-- Once only, no recurrence (contract v2, D9). ANDEEL understands the request in its reply; the database alone says whether it happened, and the reply
-- claims nothing before that. At its moment a reminder joins Activity in the SAME transaction that ends its wait, so it arrives once however many
-- servers run and whatever stops in between; no model is asked. One that is late arrives all the same and names its own time.
--
-- A reminder is the person's explicit request: never knowledge about them, never an intention of Luna's (0308), and never made from either.
-- Numbered apart from WP4-B (0329 to 0332), which runs beside it; the order between them is free. Local only: not run anywhere hosted.

CREATE FUNCTION pg_temp.r3_0340_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> 1 THEN RAISE EXCEPTION 'R3_0340 % anchor found % times: %', p_function, v_n, left(e ->> 'from', 80); END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHAT IS STORED
-- ---------------------------------------------------------------------------------------------------------------------
CREATE SCHEMA reminder_private;
REVOKE ALL ON SCHEMA reminder_private FROM PUBLIC;

CREATE TABLE reminder_private.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  -- Where it was asked for. No key: the reminder outlives the message, and the message never outlives its own rules for it.
  session_id uuid NOT NULL,
  source_turn_id uuid NOT NULL,
  -- The words shown at its moment. Gone when it is cancelled.
  what text CHECK (pg_catalog.char_length(what) BETWEEN 1 AND 200 AND what = pg_catalog.btrim(what) AND what !~ '[[:cntrl:]]'),
  due_at timestamptz NOT NULL,
  -- The zone its time was said in: a late one names its time there.
  time_zone text NOT NULL CHECK (pg_catalog.char_length(time_zone) BETWEEN 1 AND 64),
  state text NOT NULL DEFAULT 'WAITING' CHECK (state IN ('WAITING', 'FIRED', 'CANCELLED')),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  -- When the server next has a reason to touch it: its moment, or after a failure a little later.
  next_at timestamptz NOT NULL,
  failures integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  changed_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at timestamptz,
  CHECK ((state = 'WAITING') = (ended_at IS NULL)),
  CHECK ((state = 'CANCELLED') = (what IS NULL))
);
CREATE INDEX reminders_due_idx ON reminder_private.reminders (next_at, id) WHERE state = 'WAITING';
CREATE INDEX reminders_owner_idx ON reminder_private.reminders (user_id, due_at, id) WHERE state = 'WAITING';
CREATE INDEX reminders_ended_idx ON reminder_private.reminders (ended_at) WHERE state <> 'WAITING';
CREATE INDEX reminders_recent_idx ON reminder_private.reminders (user_id, ended_at DESC) WHERE state = 'FIRED';

-- What one message of the person came to: sent again, it answers the same and does nothing twice.
CREATE TABLE reminder_private.applied_turns (
  source_turn_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  outcome text NOT NULL,
  at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX reminder_applied_turns_owner_idx ON reminder_private.applied_turns (user_id);
CREATE INDEX reminder_applied_turns_at_idx ON reminder_private.applied_turns (at);

ALTER TABLE reminder_private.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminder_private.applied_turns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON reminder_private.reminders, reminder_private.applied_turns FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
  ('reminder_private.reminders', 'ACCOUNT_CASCADE'), ('reminder_private.applied_turns', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. WHAT A MESSAGE ASKED FOR
-- ---------------------------------------------------------------------------------------------------------------------
-- All of it or none of it, so that one sentence tells the truth about all of it. `p_requests`, in order:
--   {"act": "SET", "at": "YYYY-MM-DDTHH:MM", "what": "..."}
--   {"act": "CHANGE", "id": "...", "version": 1, "at": "..."?, "what": "..."?}
--   {"act": "CANCEL", "id": "...", "version": 1}
-- APPLIED | PAST (that time went by) | NOT_FOUND (it arrived, was cancelled or changed meanwhile) | FULL | NOT_NOW (the message is no longer being answered).
CREATE FUNCTION public.server_apply_reminders_v1(p_user_id uuid, p_source_turn_id uuid, p_time_zone text, p_requests jsonb) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_session uuid;
  v_outcome text;
  v_due timestamptz;
  v_what text;
  v_row reminder_private.reminders;
  e jsonb;
BEGIN
  IF p_user_id IS NULL OR p_source_turn_id IS NULL OR p_time_zone IS NULL OR pg_catalog.jsonb_typeof(p_requests) IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_array_length(p_requests) NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'REMINDER_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('andeel.reminders:' || p_user_id::text, 0));
  SELECT a.outcome INTO v_outcome FROM reminder_private.applied_turns a WHERE a.source_turn_id = p_source_turn_id AND a.user_id = p_user_id;
  IF FOUND THEN RETURN v_outcome; END IF;
  -- Locked: a reply the person stopped is closed already, and nothing is done for it.
  SELECT t.session_id INTO v_session FROM public.conversation_turns t
   WHERE t.id = p_source_turn_id AND t.user_id = p_user_id AND t.role = 'USER' AND t.status = 'GENERATING' FOR UPDATE;
  IF NOT FOUND THEN RETURN 'NOT_NOW'; END IF;

  BEGIN
    FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_requests) x LOOP
      v_what := e ->> 'what';
      v_due := NULL;
      IF e ? 'at' THEN
        v_due := cognition_private.local_moment_v1(e ->> 'at', false) AT TIME ZONE p_time_zone;
        IF v_due IS NULL OR pg_catalog.char_length(e ->> 'at') <> 16 OR v_due > pg_catalog.clock_timestamp() + interval '10 years' THEN
          RAISE EXCEPTION 'REMINDER_REQUEST_INVALID' USING ERRCODE = '22023';
        END IF;
        IF v_due <= pg_catalog.clock_timestamp() THEN RAISE EXCEPTION 'PAST' USING ERRCODE = 'P0340'; END IF;
      END IF;
      IF e ->> 'act' = 'SET' THEN
        IF v_due IS NULL OR v_what IS NULL THEN RAISE EXCEPTION 'REMINDER_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
        -- The very same one waits already: asked for again, it stays one.
        CONTINUE WHEN EXISTS (SELECT 1 FROM reminder_private.reminders r WHERE r.user_id = p_user_id AND r.state = 'WAITING' AND r.due_at = v_due AND r.what = v_what);
        IF (SELECT count(*) FROM reminder_private.reminders r WHERE r.user_id = p_user_id AND r.state = 'WAITING') >= 200 THEN
          RAISE EXCEPTION 'FULL' USING ERRCODE = 'P0340';
        END IF;
        INSERT INTO reminder_private.reminders (user_id, session_id, source_turn_id, what, due_at, time_zone, next_at)
        VALUES (p_user_id, v_session, p_source_turn_id, v_what, v_due, p_time_zone, v_due);
      ELSIF e ->> 'act' IN ('CHANGE', 'CANCEL') THEN
        IF e ->> 'act' = 'CHANGE' AND v_due IS NULL AND v_what IS NULL THEN RAISE EXCEPTION 'REMINDER_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
        SELECT * INTO v_row FROM reminder_private.reminders r
         WHERE r.id = (e ->> 'id')::uuid AND r.user_id = p_user_id AND r.state = 'WAITING' AND r.version = (e ->> 'version')::integer FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0340'; END IF;
        IF e ->> 'act' = 'CANCEL' THEN
          UPDATE reminder_private.reminders r SET state = 'CANCELLED', what = NULL, version = r.version + 1, changed_at = pg_catalog.clock_timestamp(), ended_at = pg_catalog.clock_timestamp()
           WHERE r.id = v_row.id;
        ELSE
          UPDATE reminder_private.reminders r SET what = coalesce(v_what, r.what), due_at = coalesce(v_due, r.due_at), next_at = coalesce(v_due, r.next_at),
                 time_zone = CASE WHEN v_due IS NULL THEN r.time_zone ELSE p_time_zone END, failures = 0, version = r.version + 1, changed_at = pg_catalog.clock_timestamp()
           WHERE r.id = v_row.id;
        END IF;
      ELSE
        RAISE EXCEPTION 'REMINDER_REQUEST_INVALID' USING ERRCODE = '22023';
      END IF;
    END LOOP;
    v_outcome := 'APPLIED';
  EXCEPTION WHEN SQLSTATE 'P0340' THEN v_outcome := SQLERRM;
  END;
  INSERT INTO reminder_private.applied_turns (source_turn_id, user_id, outcome) VALUES (p_source_turn_id, p_user_id, v_outcome);
  RETURN v_outcome;
END$$;

-- What Luna knows of them while she answers: those that wait, soonest first, those that arrived in the last day, and whether a phone can be notified.
CREATE FUNCTION public.server_reply_reminders_v1(p_user_id uuid, p_time_zone text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT pg_catalog.jsonb_build_object(
    'waiting', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', w.id, 'version', w.version, 'what', w.what,
                         'at', pg_catalog.to_char(w.due_at AT TIME ZONE p_time_zone, 'YYYY-MM-DD"T"HH24:MI')) ORDER BY w.due_at, w.id), '[]'::jsonb)
                  FROM (SELECT * FROM reminder_private.reminders r WHERE r.user_id = p_user_id AND r.state = 'WAITING' ORDER BY r.due_at, r.id LIMIT 30) w),
    'more', (SELECT GREATEST(count(*) - 30, 0) FROM reminder_private.reminders r WHERE r.user_id = p_user_id AND r.state = 'WAITING'),
    'arrived', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('what', f.what,
                         'at', pg_catalog.to_char(f.due_at AT TIME ZONE p_time_zone, 'YYYY-MM-DD"T"HH24:MI')) ORDER BY f.ended_at DESC, f.id), '[]'::jsonb)
                  FROM (SELECT * FROM reminder_private.reminders r WHERE r.user_id = p_user_id AND r.state = 'FIRED' AND r.ended_at > pg_catalog.clock_timestamp() - interval '24 hours'
                         ORDER BY r.ended_at DESC, r.id LIMIT 5) f),
    'phone', EXISTS (SELECT 1 FROM public.push_devices d WHERE d.user_id = p_user_id AND d.status = 'ACTIVE' AND d.push_token IS NOT NULL AND d.os_permission = 'GRANTED'
                        AND d.last_synced_at > CURRENT_TIMESTAMP - interval '30 days'))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. ITS MOMENT
-- ---------------------------------------------------------------------------------------------------------------------
-- Every one whose time has come, each on its own: one that cannot be told now waits a little and holds back no other. What ended long ago is removed.
CREATE FUNCTION public.server_fire_due_reminders_v1(p_limit integer) RETURNS TABLE (fired integer, late integer, failed integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row reminder_private.reminders;
  v_now timestamptz;
  v_late boolean;
  v_local timestamp;
  v_day text;
BEGIN
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'REMINDER_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  fired := 0; late := 0; failed := 0;
  FOR v_row IN SELECT * FROM reminder_private.reminders r WHERE r.state = 'WAITING' AND r.next_at <= pg_catalog.clock_timestamp()
                ORDER BY r.next_at, r.id LIMIT p_limit FOR UPDATE SKIP LOCKED LOOP
    v_now := pg_catalog.clock_timestamp();
    v_late := v_row.due_at < v_now - interval '5 minutes';
    BEGIN
      v_local := v_row.due_at AT TIME ZONE v_row.time_zone;
      v_day := CASE WHEN v_local::date <> (v_now AT TIME ZONE v_row.time_zone)::date THEN pg_catalog.to_char(v_local, 'YYYY-MM-DD') END;
      PERFORM public.server_publish_activity_candidate_v1(v_row.user_id, 'reminder:' || v_row.id::text, 'reminder:' || v_row.id::text, 'QANDEEL', 'REMINDER', 2, false, true, 'PERSONAL', NULL, NULL, NULL,
        'PERSONAL_CONVERSATION', NULL, 'QANDEEL', v_row.what, v_row.what,
        CASE WHEN v_late THEN 'كان موعد هذا التذكير ' || coalesce('يوم ' || v_day || ' ', '') || 'الساعة ' || pg_catalog.to_char(v_local, 'HH24:MI') || '.' END,
        CASE WHEN v_late THEN 'This reminder was due ' || coalesce('on ' || v_day || ' ', '') || 'at ' || pg_catalog.to_char(v_local, 'HH24:MI') || '.' END,
        false, 'L3', v_now, v_now + interval '24 hours');
      UPDATE reminder_private.reminders r SET state = 'FIRED', ended_at = v_now WHERE r.id = v_row.id;
      fired := fired + 1;
      IF v_late THEN late := late + 1; END IF;
    EXCEPTION WHEN OTHERS THEN
      UPDATE reminder_private.reminders r SET failures = r.failures + 1, next_at = v_now + LEAST(interval '30 minutes', interval '30 seconds' * pg_catalog.power(2, LEAST(r.failures, 6))) WHERE r.id = v_row.id;
      failed := failed + 1;
    END;
  END LOOP;
  DELETE FROM reminder_private.reminders r WHERE r.id IN (SELECT x.id FROM reminder_private.reminders x WHERE x.state <> 'WAITING' AND x.ended_at < pg_catalog.clock_timestamp() - interval '90 days' LIMIT 100);
  DELETE FROM reminder_private.applied_turns a WHERE a.source_turn_id IN (SELECT x.source_turn_id FROM reminder_private.applied_turns x WHERE x.at < pg_catalog.clock_timestamp() - interval '90 days' LIMIT 100);
  RETURN NEXT;
END$$;

-- At an exact time there is no minute to wait: inside the app the phone already shows it in the app's own way and not twice.
SELECT pg_temp.r3_0340_edit('public.server_plan_push_attempts_v1(integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$i.created_at + interval '60 seconds'$e$, 'to', $e$i.created_at + CASE WHEN i.kind = 'REMINDER' AND i.requested THEN interval '0' ELSE interval '60 seconds' END /* 0340 */$e$)));

-- Opened, it leads to the conversation it was asked for in, when that conversation is still theirs to see.
CREATE OR REPLACE FUNCTION activity_private.own_opening_session_v1(p_item_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT x.session_id FROM (
    SELECT t.session_id FROM public.activity_item_members m
      JOIN cognition_private.initiatives i ON i.user_id = m.user_id AND m.source_ref = 'initiative:' || i.id::text
      JOIN public.conversation_turns t ON t.id = i.turn_id
     WHERE m.item_id = p_item_id AND m.user_id = (SELECT auth.uid())
    UNION ALL
    SELECT r.session_id FROM public.activity_item_members m
      JOIN reminder_private.reminders r ON r.user_id = m.user_id AND m.source_ref = 'reminder:' || r.id::text
      JOIN public.conversation_sessions s ON s.id = r.session_id AND s.user_id = r.user_id
     WHERE m.item_id = p_item_id AND m.user_id = (SELECT auth.uid()) AND NOT r.session_id = ANY (cognition_private.owner_hidden_v1(r.user_id, 'SESSION'))) x
   LIMIT 1
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE PERSON'S OWN LIST
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.list_my_reminders_v1() RETURNS TABLE (id uuid, what text, due_at timestamptz, version integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, r.what, r.due_at, r.version FROM reminder_private.reminders r
   WHERE r.user_id = (SELECT auth.uid()) AND r.state = 'WAITING' ORDER BY r.due_at, r.id LIMIT 200
$$;
-- CANCELLED | CHANGED (by a conversation meanwhile: the list is read again) | GONE (it arrived, or was never theirs).
CREATE FUNCTION public.cancel_my_reminder_v1(p_reminder_id uuid, p_version integer) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_row reminder_private.reminders;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_reminder_id IS NULL OR p_version IS NULL THEN RAISE EXCEPTION 'REMINDER_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_row FROM reminder_private.reminders r WHERE r.id = p_reminder_id AND r.user_id = v_user FOR UPDATE;
  IF NOT FOUND OR v_row.state = 'FIRED' THEN RETURN 'GONE'; END IF;
  IF v_row.state = 'CANCELLED' THEN RETURN 'CANCELLED'; END IF;
  IF v_row.version <> p_version THEN RETURN 'CHANGED'; END IF;
  UPDATE reminder_private.reminders r SET state = 'CANCELLED', what = NULL, version = r.version + 1, changed_at = pg_catalog.clock_timestamp(), ended_at = pg_catalog.clock_timestamp() WHERE r.id = v_row.id;
  RETURN 'CANCELLED';
END$$;

-- Their copy of their data: those that wait, and those that arrived as long as they are kept. A cancelled one holds no words.
SELECT pg_temp.r3_0340_edit('personal_data_private.build_personal_export_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$        'interactionPreferences', ($e$, 'to', $e$        'reminders', coalesce((
            SELECT jsonb_agg(jsonb_build_object('text', r.what, 'dueAt', r.due_at, 'timeZone', r.time_zone, 'askedAt', r.created_at,
                       'state', CASE r.state WHEN 'WAITING' THEN 'waiting' ELSE 'arrived' END) ORDER BY r.due_at, r.id)
              FROM reminder_private.reminders r WHERE r.user_id = p_subject AND r.state <> 'CANCELLED'), '[]'::jsonb), /* 0340 */
        'interactionPreferences', ($e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. WHO MAY CALL
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.server_apply_reminders_v1(uuid,uuid,text,jsonb)', 'public.server_reply_reminders_v1(uuid,text)', 'public.server_fire_due_reminders_v1(integer)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['public.list_my_reminders_v1()', 'public.cancel_my_reminder_v1(uuid,integer)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, service_role', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END$$;
