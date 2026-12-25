// ISR-01 ARC 2 / Stage 4 - scenario DAYS as controlled timestamps (PO 2026-12-22, evaluation fidelity).
//
// A longitudinal scenario's conversations carry a `day` offset. Real days are never waited for. Instead, when the next
// conversation is N days later, EVERYTHING the person already has is moved N days into the past, uniformly: every instant
// and every date on every row that belongs to them. To the product the earlier conversations then happened N days ago,
// by the database's own clock - what it shows the reply as the day something was said, what has lapsed, what counts as
// recent, which windows have passed - while every interval BETWEEN two of the person's rows is exactly what it was.
//
// HARNESS ONLY. Never imported by the application. It runs as the database owner on a DISPOSABLE isr_* database, with
// triggers suspended for its one transaction (the append-only and history guards refuse an UPDATE by design; nothing but
// the instants is touched, and they all move together, so no ordering, lease, window or CHECK between rows changes).
// What it cannot move: the application process's own memory. The runner therefore also drops the person's in-process
// key names (the product's own purge), as an idle period of days would have.
//
// Rows are found by their owner column: `user_id`; rows of the post-response pipeline that carry only `execution_id`
// are reached through their execution. Tables that belong to no single person are not touched.
'use strict';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const MAX_DAYS = 400;

/** One statement (a DO block: one transaction). Refuses anything but a UUID and a whole number of days. */
function ageStatement(user, days, unit = 'days') {
  if (typeof user !== 'string' || !UUID.test(user)) throw new Error('isr-stage4-clock: unreadable person');
  if (!Number.isInteger(days) || days < 1 || (unit === 'days' && days > MAX_DAYS)) throw new Error(`isr-stage4-clock: days must be a whole number 1..${MAX_DAYS}`);
  if (!['days', 'seconds'].includes(unit) || (unit === 'seconds' && days > 3600)) throw new Error('isr-stage4-clock: days, or at most an hour of seconds');
  return `DO $age$
DECLARE
  r record;
BEGIN
  IF current_database() !~ '^isr_' THEN RAISE EXCEPTION 'isr-stage4-clock: not a disposable isr_ database'; END IF;
  PERFORM set_config('session_replication_role', 'replica', true);
  FOR r IN
    SELECT c.table_schema AS s, c.table_name AS n,
           bool_or(c.column_name = 'user_id') AS by_user, bool_or(c.column_name = 'execution_id') AS by_execution,
           string_agg(CASE WHEN c.udt_name = '_timestamptz' THEN format('%I = ARRAY(SELECT x - interval ''${days} ${unit}'' FROM unnest(%I) WITH ORDINALITY u(x, o) ORDER BY o)', c.column_name, c.column_name)
                           WHEN c.data_type = 'date' THEN format('%I = %I - ${unit === 'days' ? days : 0}', c.column_name, c.column_name)
                           ELSE format('%I = %I - interval ''${days} ${unit}''', c.column_name, c.column_name) END, ', ')
             FILTER (WHERE (c.data_type IN ('timestamp with time zone', 'timestamp without time zone', 'date') OR c.udt_name = '_timestamptz')
                       AND c.is_generated = 'NEVER' AND c.is_updatable = 'YES') AS sets
      FROM information_schema.columns c
      JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
     WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema', 'extensions', 'pg_toast')
     GROUP BY c.table_schema, c.table_name
  LOOP
    CONTINUE WHEN r.sets IS NULL;
    IF r.by_user THEN
      EXECUTE format('UPDATE %I.%I SET %s WHERE user_id::text = %L', r.s, r.n, r.sets, '${user}');
    ELSIF r.by_execution THEN
      EXECUTE format('UPDATE %I.%I SET %s WHERE execution_id IN (SELECT e.id FROM public.post_response_intelligence_executions e WHERE e.user_id = %L)', r.s, r.n, r.sets, '${user}');
    END IF;
  END LOOP;
END $age$`;
}

/** What the runner records of one shift (content-free): how old the person's newest Memory and turn are, in days. */
const AGE_PROBE = `SELECT
  (SELECT round((extract(epoch FROM clock_timestamp() - max(m.created_at)) / 86400)::numeric, 3) FROM public.memories m WHERE m.user_id = $1) AS "newestMemoryDays",
  (SELECT round((extract(epoch FROM clock_timestamp() - max(t.created_at)) / 86400)::numeric, 3) FROM public.conversation_turns t WHERE t.user_id = $1) AS "newestTurnDays"`;

module.exports = { ageStatement, AGE_PROBE, MAX_DAYS };
