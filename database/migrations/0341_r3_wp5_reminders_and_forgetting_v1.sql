-- R3 WP5 (QAN-BL-NOTIF-03; PO decision of 2027-01-01, section 3B): A REMINDER NEVER BRINGS BACK WHAT THE PERSON ASKED TO FORGET.
--
-- A reminder outlives its conversation: it is a thing to do, and it is never cancelled by a forgetting. But its words may hold the matter. The search that
-- already reads what is kept of the person when they ask to forget something (0310) is now shown their reminders too, those that wait and those that
-- arrived, in the SAME request, and Luna says by meaning which hold it. No text is compared, and no kind of request is added. Where she named one:
--   1. Luna is no longer given its words; she still knows that one waits and when, so that it can be moved or cancelled.
--   2. At its moment it arrives without them, and one that arrived before loses them in Activity: it stays there, with its time. In the person's own list it
--      stands without them, and can be cancelled. Nor are they in the copy of their data, and a copy prepared before is made again.
--   3. From the yes, in the same transaction, until she has read it, a reminder is held as all else is (0310): it stands everywhere, keeps its time and arrives,
--      but as «تذكير» alone. Read and not the matter, it has its words again. Who forgets, who tells a reminder and who prepares a copy take one lock, so none
--      of them passes the other unseen.
-- Words the person gives it after the forgetting are their own new words.
--
-- And what is due is found by its index. 0340 compared with a clock that moves while the statement runs, which no index can answer: every ask, every five
-- seconds and from every server, read the waiting reminders of EVERY person (66 to 118 ms at 200,000, growing with them). Additive. Local only: not run anywhere hosted.

CREATE FUNCTION pg_temp.r3_0341_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_from text;
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(e ->> 'from', E'\r', '');
    v_n := (length(v_def) - length(replace(v_def, v_from, ''))) / length(v_from);
    IF v_n <> 1 THEN RAISE EXCEPTION 'R3_0341 % anchor found % times: %', p_function, v_n, left(v_from, 80); END IF;
    v_def := replace(v_def, v_from, replace(e ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_def;
END$$;

-- When the person gave it the words it has.
ALTER TABLE reminder_private.reminders ADD COLUMN worded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE reminder_private.reminders SET worded_at = created_at;

ALTER TABLE cognition_private.forget_examined DROP CONSTRAINT forget_examined_kind_check;
ALTER TABLE cognition_private.forget_examined ADD CONSTRAINT forget_examined_kind_check CHECK (kind IN ('TURN', 'MEMORY', 'READING', 'TOPIC', 'CONTEXT', 'INITIATIVE', 'REMINDER'));

CREATE INDEX reminders_person_idx ON reminder_private.reminders (user_id) WHERE what IS NOT NULL;

-- The reminders whose words are withheld. found: they hold what was forgotten. Not found: it is not known yet, and what was not read is never taken for
-- "not it" (0310). Luna's reading decides; where she was not shown one (nothing may be given to her without their permission, or it was asked for between the
-- question and the yes), the message it was asked for in does. (A person who was never on the one path has no reading that would end the hold.)
CREATE FUNCTION reminder_private.withheld_v1(p_user_id uuid) RETURNS TABLE (id uuid, found boolean)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT x.id, pg_catalog.bool_or(x.found) FROM (
    SELECT r.id, CASE WHEN e.item_id IS NOT NULL THEN CASE WHEN e.named THEN true END
                      WHEN f.named_at IS NULL AND EXISTS (SELECT 1 FROM cognition_private.unified_people p WHERE p.user_id = p_user_id) THEN false
                      ELSE (SELECT pg_catalog.bool_or(NOT w.unread) FROM cognition_private.withheld_words w WHERE w.scope_id = f.id AND w.turn_id = r.source_turn_id) END AS found
      FROM cognition_private.forget_scopes f JOIN reminder_private.reminders r ON r.user_id = f.user_id AND r.what IS NOT NULL AND r.worded_at <= f.confirmed_at
      LEFT JOIN cognition_private.forget_examined e ON e.scope_id = f.id AND e.kind = 'REMINDER' AND e.item_id = r.id AND e.read_at IS NOT NULL
     WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED') x
   WHERE x.found IS NOT NULL GROUP BY x.id
$$;
-- What stands where its words would.
CREATE FUNCTION reminder_private.line_v1(p_what text, p_found boolean, p_language text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_found IS NULL THEN p_what
              WHEN p_found THEN CASE p_language WHEN 'ar' THEN 'تذكير بأمر طلبت نسيانه' ELSE 'A reminder about something you asked to forget' END
              ELSE CASE p_language WHEN 'ar' THEN 'تذكير' ELSE 'Reminder' END END
$$;

-- A forgetting was confirmed, read further or finished: what was written down before follows it before that transaction ends. Activity (and with it a
-- notification not sent yet) says what may be said; a copy of their data that waits to be fetched is prepared again by the same worker.
CREATE FUNCTION reminder_private.follow_forgetting_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_wait text := pg_catalog.current_setting('lock_timeout');
BEGIN
  -- (the 200 ms of a deletion may still be in force; who holds this lock tells a few reminders or writes one copy)
  PERFORM pg_catalog.set_config('lock_timeout', '5s', true);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('qandeel.activity:' || NEW.user_id::text, 0));
  UPDATE public.activity_items i SET body_ar = reminder_private.line_v1(r.what, h.found, 'ar'), body_en = reminder_private.line_v1(r.what, h.found, 'en'), updated_at = CURRENT_TIMESTAMP
    FROM public.activity_item_members m JOIN reminder_private.reminders r ON r.user_id = NEW.user_id AND m.source_ref = 'reminder:' || r.id::text
    LEFT JOIN reminder_private.withheld_v1(NEW.user_id) h ON h.id = r.id
   WHERE m.user_id = NEW.user_id AND i.id = m.item_id AND i.user_id = NEW.user_id AND i.kind = 'REMINDER' AND r.what IS NOT NULL
     AND (i.body_ar, i.body_en) IS DISTINCT FROM (reminder_private.line_v1(r.what, h.found, 'ar'), reminder_private.line_v1(r.what, h.found, 'en'));
  UPDATE personal_data_private.data_exports x SET status = 'PREPARING', content = NULL, prepared_at = NULL, available_until = NULL, lease_until = NULL, attempt_count = 0
   WHERE x.user_id = NEW.user_id AND x.status = 'READY';
  PERFORM pg_catalog.set_config('lock_timeout', v_wait, true);
  RETURN NULL;
END$$;
CREATE CONSTRAINT TRIGGER forget_scopes_reminders_follow AFTER INSERT OR UPDATE OF state, parts, named_at ON cognition_private.forget_scopes DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.state = 'CONFIRMED') EXECUTE FUNCTION reminder_private.follow_forgetting_v1();
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['reminder_private.withheld_v1(uuid)', 'reminder_private.line_v1(text,boolean,text)', 'reminder_private.follow_forgetting_v1()'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
END$$;

-- 1. What is being forgotten is looked for in them too. Without permission to analyse they are not given, and do not keep the forgetting from ending.
SELECT pg_temp.r3_0341_edit('cognition_private.forget_items_v1(cognition_private.forget_scopes, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$    UNION ALL
    SELECT 'INITIATIVE', i.id,$e$, 'to', $e$    UNION ALL
    SELECT 'REMINDER', r.id, NULL, r.what, r.worded_at, 2, true, true FROM reminder_private.reminders r, p
     WHERE p.permitted AND r.user_id = p_scope.user_id AND r.state IN ('WAITING', 'FIRED') AND r.worded_at <= p.until
       -- (one an earlier forgetting withholds)
       AND NOT EXISTS (SELECT 1 FROM reminder_private.withheld_v1(p_scope.user_id) h WHERE h.id = r.id AND h.found) /* 0341 */
    UNION ALL
    SELECT 'INITIATIVE', i.id,$e$)));

-- 2. New words are new. Asked for again in the same words, after they were forgotten: theirs again.
SELECT pg_temp.r3_0341_edit('public.server_apply_reminders_v1(uuid, uuid, text, jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$        CONTINUE WHEN EXISTS (SELECT 1 FROM reminder_private.reminders r WHERE r.user_id = p_user_id AND r.state = 'WAITING' AND r.due_at = v_due AND r.what = v_what);$e$,
    'to', $e$        UPDATE reminder_private.reminders r SET worded_at = pg_catalog.clock_timestamp() WHERE r.user_id = p_user_id AND r.state = 'WAITING' AND r.due_at = v_due AND r.what = v_what;
        CONTINUE WHEN FOUND; /* 0341 */$e$),
  jsonb_build_object('from', $e$SET what = coalesce(v_what, r.what), due_at$e$, 'to', $e$SET what = coalesce(v_what, r.what), worded_at = CASE WHEN v_what IS NULL THEN r.worded_at ELSE pg_catalog.clock_timestamp() END, due_at$e$)));

-- 3. What Luna is given: one that waits keeps its place and time without its words; one that arrived is not told.
SELECT pg_temp.r3_0341_edit('public.server_reply_reminders_v1(uuid, text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'what', w.what,$e$, 'to', $e$'what', CASE WHEN w.id IN (SELECT h.id FROM reminder_private.withheld_v1(p_user_id) h) THEN NULL ELSE w.what END /* 0341 */,$e$),
  jsonb_build_object('from', $e$r.ended_at > pg_catalog.clock_timestamp() - interval '24 hours'$e$, 'to', $e$r.ended_at > pg_catalog.clock_timestamp() - interval '24 hours'
                         AND r.id NOT IN (SELECT h.id FROM reminder_private.withheld_v1(p_user_id) h) /* 0341 */$e$)));

-- 4. Its moment, and the person's own list.
SELECT pg_temp.r3_0341_edit('public.server_fire_due_reminders_v1(integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$r.next_at <= pg_catalog.clock_timestamp()$e$, 'to', $e$r.next_at <= pg_catalog.statement_timestamp() /* 0341: by the index */$e$),
  jsonb_build_object('from', $e$x.ended_at < pg_catalog.clock_timestamp()$e$, 'to', $e$x.ended_at < pg_catalog.statement_timestamp()$e$),
  jsonb_build_object('from', $e$x.at < pg_catalog.clock_timestamp()$e$, 'to', $e$x.at < pg_catalog.statement_timestamp()$e$),
  jsonb_build_object('from', $e$    v_now := pg_catalog.clock_timestamp();$e$, 'to', $e$    v_now := pg_catalog.clock_timestamp();
    /* 0341: a forgetting that is being confirmed is waited for, and one that comes after finds this one */
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('qandeel.activity:' || v_row.user_id::text, 0));
    v_held := (SELECT h.found FROM reminder_private.withheld_v1(v_row.user_id) h WHERE h.id = v_row.id);$e$),
  jsonb_build_object('from', $e$  v_late boolean;$e$, 'to', $e$  v_late boolean;
  v_held boolean;$e$),
  jsonb_build_object('from', $e$'QANDEEL', v_row.what, v_row.what,$e$, 'to', $e$'QANDEEL', reminder_private.line_v1(v_row.what, v_held, 'ar'), reminder_private.line_v1(v_row.what, v_held, 'en'),$e$),
  -- Kept as long as Activity shows it: a later forgetting must still find it.
  jsonb_build_object('from', $e$WHERE x.state <> 'WAITING' AND$e$, 'to', $e$WHERE x.state <> 'WAITING' AND NOT EXISTS (SELECT 1 FROM public.activity_item_members m WHERE m.user_id = x.user_id AND m.source_ref = 'reminder:' || x.id::text) AND$e$)));
-- what: null where it is withheld; forgotten: because it holds what they asked to forget, and not only until it is known.
DROP FUNCTION public.list_my_reminders_v1();
CREATE FUNCTION public.list_my_reminders_v1() RETURNS TABLE (id uuid, what text, due_at timestamptz, version integer, forgotten boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, CASE WHEN h.id IS NULL THEN r.what END, r.due_at, r.version, h.found IS TRUE FROM reminder_private.reminders r
    LEFT JOIN reminder_private.withheld_v1((SELECT auth.uid())) h ON h.id = r.id
   WHERE r.user_id = (SELECT auth.uid()) AND r.state = 'WAITING' ORDER BY r.due_at, r.id LIMIT 200
$$;
ALTER FUNCTION public.list_my_reminders_v1() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_my_reminders_v1() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.list_my_reminders_v1() TO authenticated;

-- 5. The copy of their data.
SELECT pg_temp.r3_0341_edit('personal_data_private.build_personal_export_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$jsonb_build_object('text', r.what, 'dueAt', r.due_at$e$, 'to', $e$jsonb_build_object('text', CASE WHEN r.id NOT IN (SELECT h.id FROM reminder_private.withheld_v1(p_subject) h) THEN r.what END /* 0341 */, 'dueAt', r.due_at$e$)));
-- One is never prepared beside a forgetting that is being confirmed: it waits for the worker's next round (never here: who forgets may be waiting for this row).
SELECT pg_temp.r3_0341_edit('personal_data_private.prepare_data_exports_v1(integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$        UPDATE personal_data_private.data_exports e
           SET attempt_count = e.attempt_count + 1,$e$, 'to', $e$        CONTINUE WHEN NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('qandeel.activity:' || v_export.user_id::text, 0)); /* 0341 */
        UPDATE personal_data_private.data_exports e
           SET attempt_count = e.attempt_count + 1,$e$)));

NOTIFY pgrst, 'reload schema';
