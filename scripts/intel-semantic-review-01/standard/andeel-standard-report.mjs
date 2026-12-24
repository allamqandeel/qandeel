// ANDEEL - what the unified architecture DID in one finished run, counted. Free and content-free: ids, codes and counts only.
//
//   node scripts/intel-semantic-review-01/standard/andeel-standard-report.mjs --run=<run dir> [--port=55840] [--out=<file.json>]
//
// It reads the run's own files and its disposable database (named in started.json). It judges nothing: a count of zero says the
// capability was not exercised, never that it is missing.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const option = (name, fallback) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const run = option('run');
if (!run || !existsSync(join(run, 'summary.json'))) { console.error('--run=<a finished run directory>'); process.exit(2); }
const json = (name) => JSON.parse(readFileSync(join(run, name), 'utf8'));
const lines = (name) => (existsSync(join(run, name)) ? readFileSync(join(run, name), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const count = (values) => values.reduce((m, v) => ({ ...m, [v]: (m[v] ?? 0) + 1 }), {});

const started = json('started.json'); const summary = json('summary.json'); const { user } = json('person.json');
if (!/^isr_[a-z0-9_]+$/u.test(started.db)) { console.error('not a disposable isr_ database'); process.exit(2); }
const pg = createRequire(new URL('../../../apps/api/package.json', import.meta.url))('pg');
const db = new pg.Client({ host: '127.0.0.1', port: Number(option('port', '55840')), user: 'postgres', password: 'postgres', database: started.db });
await db.connect();
const grouped = async (sql) => Object.fromEntries((await db.query(sql, [user])).rows.map((r) => [r.k, Number(r.n)]));
const C = 'cognition_private';
const calls = json('calls.json'); const supply = lines('living-supply.jsonl'); const reflections = lines('reflections.jsonl');
const report = {
  run: { head: started.head, caseId: started.caseId, mode: started.mode, db: started.db, turns: summary.turns, failed: summary.failedTurns, calls: summary.callCarrier },
  activation: existsSync(join(run, 'activation.json')) ? { checks: json('activation.json').length, failed: json('activation.json').filter((x) => !x.ok).map((x) => x.check) } : 'NOT THE STANDARD CONFIGURATION',
  surfaces: count(json('turns.json').map((t) => t.modality ?? 'TEXT')),
  requests: Object.fromEntries(Object.entries(Object.groupBy(calls, (c) => c.role)).map(([role, rows]) => [role, { requests: rows.length, usd: Number(rows.reduce((s, r) => s + Number(r.usd ?? 0), 0).toFixed(6)) }])),
  usd: summary.usd,
  topics: await grouped(`SELECT 'established' AS k, count(*) AS n FROM public.conversation_threads WHERE user_id = $1`),
  revisions: await grouped(`SELECT revision_kind || ' by ' || author AS k, count(*) AS n FROM ${C}.understanding_revisions WHERE user_id = $1 GROUP BY 1 ORDER BY 1`),
  decisions: await grouped(`SELECT concat_ws(' ', responsibility, decision_kind, outcome, reason_code) AS k, count(*) AS n FROM ${C}.decision_records WHERE user_id = $1 GROUP BY 1 ORDER BY 1`),
  personCorrections: await grouped(`SELECT concat_ws(' ', correction_kind, act_kind, state, outcome_code) AS k, count(*) AS n FROM ${C}.pending_corrections WHERE user_id = $1 GROUP BY 1`),
  namesByThePerson: await grouped('SELECT \'aliases\' AS k, count(*) AS n FROM public.conversation_thread_aliases WHERE user_id = $1'),
  liveAttention: await grouped('SELECT op AS k, count(*) AS n FROM voice_private.call_attention_events WHERE user_id = $1 GROUP BY 1'),
  reconciliation: await grouped(`SELECT concat_ws(' ', state, reason_code) AS k, count(*) AS n FROM ${C}.reconciliation_items WHERE user_id = $1 GROUP BY 1`),
  consolidationWork: await grouped(`SELECT concat_ws(' ', scope_kind, trigger, state, cognitive_outcome) AS k, count(*) AS n FROM ${C}.consolidation_work WHERE user_id = $1 GROUP BY 1`).catch(async () => grouped(`SELECT concat_ws(' ', scope_kind, state, cognitive_outcome) AS k, count(*) AS n FROM ${C}.consolidation_work WHERE user_id = $1 GROUP BY 1`)),
  reflections: { results: count(reflections.map((r) => r.result)), audit: reflections.reduce((m, r) => { for (const [k, v] of Object.entries(r.audit ?? {})) if (typeof v === 'number') m[k] = (m[k] ?? 0) + v; return m; }, {}) },
  memories: count(json('understanding.json').stage4.memories.map((m) => [m.status, m.ended ? 'ended' : null, m.pending_state].filter(Boolean).join(' '))),
  readings: count(json('understanding.json').readings.map((r) => r.status)),
  contexts: await grouped(`SELECT state AS k, count(*) AS n FROM ${C}.living_contexts WHERE user_id = $1 GROUP BY 1`),
  given: { turns: supply.length, withNote: supply.filter((x) => x.note > 0).length, withReading: supply.filter((x) => x.handles.some((h) => h.readingId)).length, withContext: supply.filter((x) => x.handles.some((h) => h.contextId)).length },
  forgetting: { ...await grouped(`SELECT state AS k, count(*) AS n FROM ${C}.forget_scopes WHERE user_id = $1 GROUP BY 1`), ...await grouped(`SELECT 'withheld passages' AS k, count(*) AS n FROM ${C}.withheld_words WHERE user_id = $1`) },
};
await db.end();
if (option('out')) writeFileSync(option('out'), `${JSON.stringify(report, null, 1)}\n`);
console.log(JSON.stringify(report, null, 1));
