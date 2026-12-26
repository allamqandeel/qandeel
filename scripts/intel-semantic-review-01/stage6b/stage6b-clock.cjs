// ANDEEL - Stage 6B: a life's own clock, for a DISPOSABLE isr_ database and the harness process only (never imported by the product).
//
// A life has days, hours and weekdays, and now also moments at which something is due. Two things together make that true without waiting:
//   1. what the person already has moves into the past by exactly the time that passes (as isr-stage4-clock.cjs does by whole days);
//   2. the person's zone is a fixed distance from real time, 'SIM-<h>:<mm>:<ss>' (PostgreSQL reads it as any POSIX zone; Intl is taught it
//      here), so that the product's own reading of "now, where they are" is the life's weekday and hour.
// So a day once shown stays the day that is shown. A zone reaches less than a week, so after each whole week every shown day steps back
// seven days together: weekdays, hours and all distances hold; days written inside words that only Luna reads are moved with them.
'use strict';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const WEEK = 7 * 86_400;
const SIM = /^SIM([-+])(\d{1,3}):([0-5]\d):([0-5]\d)$/u;
/** 'SIM-' lies ahead of real time and 'SIM+' behind it, as POSIX writes a zone. */
const zoneOf = (offset) => { const n = Math.abs(offset); return `SIM${offset < 0 ? '+' : '-'}${Math.floor(n / 3600)}:${String(Math.floor(n / 60) % 60).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
const offsetOf = (zone) => { const m = SIM.exec(zone ?? ''); return m ? (m[1] === '+' ? -1 : 1) * (Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4])) : null; };

/** The distance from real time at which a moment of the life (seconds since its day 0 began; day 0 a weekday, 0 = Sunday) is now. */
function offsetFor(lifeSeconds, dayZero, realMs) {
  const real = Math.floor(realMs / 1000) + 4 * 86_400; // 1970-01-01 was a Thursday
  return (((dayZero * 86_400 + lifeSeconds - real) % WEEK) + WEEK) % WEEK;
}

/** Everything the person has, `seconds` further in the past; the days their own clock shows, `weeks` whole weeks back. One transaction. */
function passStatement(user, seconds, weeks, zone) {
  if (typeof user !== 'string' || !UUID.test(user)) throw new Error('stage6b-clock: unreadable person');
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 400 * 86_400 || !Number.isInteger(weeks) || weeks < 0 || weeks > 60 || offsetOf(zone) === null) throw new Error('stage6b-clock: unreadable time');
  return `DO $pass$
DECLARE r record;
BEGIN
  IF current_database() !~ '^isr_' THEN RAISE EXCEPTION 'stage6b-clock: not a disposable isr_ database'; END IF;
  PERFORM set_config('session_replication_role', 'replica', true);
  FOR r IN
    SELECT c.table_schema AS s, c.table_name AS n, bool_or(c.column_name = 'user_id') AS by_user, bool_or(c.column_name = 'execution_id') AS by_execution,
           string_agg(CASE WHEN c.udt_name = '_timestamptz' THEN format('%I = ARRAY(SELECT x - interval ''${seconds} seconds'' FROM unnest(%I) WITH ORDINALITY u(x, o) ORDER BY o)', c.column_name, c.column_name)
                           WHEN c.data_type = 'timestamp with time zone' THEN format('%I = %I - interval ''${seconds} seconds''', c.column_name, c.column_name)
                           ELSE format('%I = %I - ${weeks * 7} * interval ''1 day''', c.column_name, c.column_name) END, ', ')
             FILTER (WHERE c.data_type IN ('timestamp with time zone', 'timestamp without time zone', 'date') OR c.udt_name = '_timestamptz') AS sets
      FROM information_schema.columns c
      JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
     WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema', 'extensions', 'pg_toast') AND c.is_generated = 'NEVER' AND c.is_updatable = 'YES'
       AND (c.data_type IN ('timestamp with time zone', 'timestamp without time zone', 'date') OR c.udt_name = '_timestamptz' OR c.column_name IN ('user_id', 'execution_id'))
     GROUP BY c.table_schema, c.table_name
    HAVING bool_or(c.data_type IN ('timestamp with time zone', 'timestamp without time zone', 'date') OR c.udt_name = '_timestamptz')
  LOOP
    IF r.by_user THEN
      EXECUTE format('UPDATE %I.%I SET %s WHERE user_id::text = %L', r.s, r.n, r.sets, '${user}');
    ELSIF r.by_execution THEN
      EXECUTE format('UPDATE %I.%I SET %s WHERE execution_id IN (SELECT e.id FROM public.post_response_intelligence_executions e WHERE e.user_id = %L)', r.s, r.n, r.sets, '${user}');
    END IF;
  END LOOP;
  -- The product before Stage 6B keeps no zone.
  IF EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'cognition_private' AND c.table_name = 'unified_people' AND c.column_name = 'time_zone') THEN
    EXECUTE format('UPDATE cognition_private.unified_people SET time_zone = %L WHERE user_id = %L', '${zone}', '${user}');
  END IF;
END $pass$`;
}
/** Intl learns the life's zone; every other zone is answered as before. */
function teachIntl() {
  const Real = Intl.DateTimeFormat;
  if (Real.stage6b === true) return;
  const Taught = function DateTimeFormat(locales, options) {
    const offset = offsetOf(options?.timeZone);
    if (offset === null) return new Real(locales, options);
    const inner = new Real(locales, { ...options, timeZone: 'UTC' });
    const there = (at) => (at === undefined ? Date.now() : Number(at)) + offset * 1000;
    return { format: (at) => inner.format(there(at)), formatToParts: (at) => inner.formatToParts(there(at)), resolvedOptions: () => ({ ...inner.resolvedOptions(), timeZone: options.timeZone }) };
  };
  Taught.prototype = Real.prototype; Taught.supportedLocalesOf = Real.supportedLocalesOf.bind(Real); Taught.stage6b = true;
  Intl.DateTimeFormat = Taught;
}
const MONTHS = [['يناير', 'January'], ['فبراير', 'February'], ['مارس', 'March'], ['أبريل', 'ابريل', 'إبريل', 'April'], ['مايو', 'May'], ['يونيو', 'يونيه', 'June'], ['يوليو', 'يوليه', 'July'], ['أغسطس', 'اغسطس', 'August'],
  ['سبتمبر', 'September'], ['أكتوبر', 'اكتوبر', 'October'], ['نوفمبر', 'November'], ['ديسمبر', 'December']];
const DAY_IN_WORDS = new RegExp(`(?<![0-9٠-٩])([0-9]{1,2}|[٠-٩]{1,2})(\\s+)(${MONTHS.flat().join('|')})(?![\\p{L}])(?:(\\s+)([0-9]{4}|[٠-٩]{4})(?![0-9٠-٩]))?`, 'gu');
const digits = (text) => Number(text.replace(/[٠-٩]/gu, (d) => String(d.charCodeAt(0) - 0x660)));
const like = (n, sample) => (/[٠-٩]/u.test(sample) ? String(n).replace(/\d/gu, (d) => String.fromCharCode(0x660 + Number(d))) : String(n));
/** The days written in `text` ('2026-12-31', '٣١ ديسمبر ٢٠٢٦', '31 December'), `days` earlier; a day more than a year from `today` (a birth, a memory) is no day of this life and stays. */
function earlier(text, days, today = Date.now()) {
  const near = (at) => Math.abs(at - today) <= 366 * 86_400_000;
  const iso = text.replace(/\b(\d{4})-(\d{2})-(\d{2})(?!\d)/gu, (whole, y, m, d) => { const at = Date.UTC(Number(y), Number(m) - 1, Number(d)); return Number.isNaN(at) || !near(at) ? whole : new Date(at - days * 86_400_000).toISOString().slice(0, 10); });
  return iso.replace(DAY_IN_WORDS, (whole, d, gap, name, gap2, y) => {
    const month = MONTHS.findIndex((names) => names.includes(name)); const day = digits(d);
    const thisYear = new Date(today).getUTCFullYear();
    // Without a year it is the nearest such day.
    const at = y !== undefined ? Date.UTC(digits(y), month, day) : [thisYear - 1, thisYear, thisYear + 1].map((year) => Date.UTC(year, month, day)).sort((a, b) => Math.abs(a - today) - Math.abs(b - today))[0];
    if (new Date(at).getUTCDate() !== day || !near(at)) return whole;
    const then = new Date(at - days * 86_400_000); const names = MONTHS[then.getUTCMonth()];
    return `${like(then.getUTCDate(), d)}${gap}${/[A-Za-z]/u.test(name) ? names.at(-1) : names[0]}${y === undefined ? '' : `${gap2}${like(then.getUTCFullYear(), y)}`}`;
  });
}

module.exports = { teachIntl, earlier, zoneOf, offsetOf, offsetFor, passStatement, WEEK };
