-- R3 WP5 (QAN-BL-NOTIF-03; PO decision of 2027-01-01, section 3B): A REMINDER NEVER BRINGS BACK WHAT THE PERSON ASKED TO FORGET.
--
-- A reminder outlives its conversation: it is a thing to do, and it is never cancelled by a forgetting. But its words may hold the matter. The search that
-- already reads what is kept of the person when they ask to forget something (0310) is now shown their waiting reminders too, in the SAME request, and
-- Luna says by meaning which hold it. No text is compared, and no request is added. Where she named one:
--   1. Luna is no longer given its words; she still knows that one waits and when, so that it can be moved or cancelled.
--   2. At its moment it arrives without them. In the person's own list it stands without them, and can be cancelled. Nor are they in the copy of their data,
--      whether it waits or arrived.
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

-- The reminders whose words hold what was forgotten. Luna's reading decides; where she was not shown one (nothing may be given to her without their permission,
-- or it was asked for between the question and the yes), the message it was asked for in does. p_unfinished: also while a confirmed forgetting is still looked for.
CREATE FUNCTION reminder_private.withheld_v1(p_user_id uuid, p_unfinished boolean) RETURNS TABLE (id uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT DISTINCT r.id FROM cognition_private.forget_scopes f JOIN reminder_private.reminders r ON r.user_id = f.user_id AND r.what IS NOT NULL AND r.worded_at <= f.confirmed_at
    LEFT JOIN cognition_private.forget_examined e ON e.scope_id = f.id AND e.kind = 'REMINDER' AND e.item_id = r.id AND e.read_at IS NOT NULL
   WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED'
     AND CASE WHEN e.item_id IS NOT NULL THEN e.named
              WHEN f.named_at IS NULL THEN p_unfinished
              ELSE EXISTS (SELECT 1 FROM cognition_private.withheld_words w WHERE w.scope_id = f.id AND w.turn_id = r.source_turn_id AND NOT w.unread) END
$$;
ALTER FUNCTION reminder_private.withheld_v1(uuid, boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION reminder_private.withheld_v1(uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;

-- 1. What is being forgotten is looked for in them too. Without permission to analyse they are not given, and do not keep the forgetting from ending.
SELECT pg_temp.r3_0341_edit('cognition_private.forget_items_v1(cognition_private.forget_scopes, uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$    UNION ALL
    SELECT 'INITIATIVE', i.id,$e$, 'to', $e$    UNION ALL
    SELECT 'REMINDER', r.id, NULL, r.what, r.worded_at, 2, true, true FROM reminder_private.reminders r, p
     WHERE p.permitted AND r.user_id = p_scope.user_id AND r.state = 'WAITING' AND r.worded_at <= p.until
       -- (one an earlier forgetting withholds)
       AND NOT EXISTS (SELECT 1 FROM reminder_private.withheld_v1(p_scope.user_id, false) h WHERE h.id = r.id) /* 0341 */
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
  jsonb_build_object('from', $e$'what', w.what,$e$, 'to', $e$'what', CASE WHEN w.id IN (SELECT h.id FROM reminder_private.withheld_v1(p_user_id, true) h) THEN NULL ELSE w.what END /* 0341 */,$e$),
  jsonb_build_object('from', $e$r.ended_at > pg_catalog.clock_timestamp() - interval '24 hours'$e$, 'to', $e$r.ended_at > pg_catalog.clock_timestamp() - interval '24 hours'
                         AND r.id NOT IN (SELECT h.id FROM reminder_private.withheld_v1(p_user_id, true) h) /* 0341 */$e$)));

-- 4. Its moment, and the person's own list.
SELECT pg_temp.r3_0341_edit('public.server_fire_due_reminders_v1(integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$r.next_at <= pg_catalog.clock_timestamp()$e$, 'to', $e$r.next_at <= pg_catalog.statement_timestamp() /* 0341: by the index */$e$),
  jsonb_build_object('from', $e$x.ended_at < pg_catalog.clock_timestamp()$e$, 'to', $e$x.ended_at < pg_catalog.statement_timestamp()$e$),
  jsonb_build_object('from', $e$x.at < pg_catalog.clock_timestamp()$e$, 'to', $e$x.at < pg_catalog.statement_timestamp()$e$),
  jsonb_build_object('from', $e$    v_now := pg_catalog.clock_timestamp();$e$, 'to', $e$    v_now := pg_catalog.clock_timestamp();
    v_held := EXISTS (SELECT 1 FROM reminder_private.withheld_v1(v_row.user_id, false) h WHERE h.id = v_row.id); /* 0341 */$e$),
  jsonb_build_object('from', $e$  v_late boolean;$e$, 'to', $e$  v_late boolean;
  v_held boolean;$e$),
  jsonb_build_object('from', $e$'QANDEEL', v_row.what, v_row.what,$e$, 'to', $e$'QANDEEL', CASE WHEN v_held THEN 'تذكير بأمر طلبت نسيانه' ELSE v_row.what END, CASE WHEN v_held THEN 'A reminder about something you asked to forget' ELSE v_row.what END,$e$)));
SELECT pg_temp.r3_0341_edit('public.list_my_reminders_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$SELECT r.id, r.what,$e$, 'to', $e$SELECT r.id, CASE WHEN r.id IN (SELECT h.id FROM reminder_private.withheld_v1((SELECT auth.uid()), false) h) THEN NULL ELSE r.what END /* 0341 */,$e$)));

-- 5. The copy of their data.
SELECT pg_temp.r3_0341_edit('personal_data_private.build_personal_export_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$jsonb_build_object('text', r.what, 'dueAt', r.due_at$e$, 'to', $e$jsonb_build_object('text', CASE WHEN r.id NOT IN (SELECT h.id FROM reminder_private.withheld_v1(p_subject, false) h) THEN r.what END /* 0341 */, 'dueAt', r.due_at$e$)));

NOTIFY pgrst, 'reload schema';
