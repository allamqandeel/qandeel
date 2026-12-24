// ISR-01 ARC 2 / Stage 5 (PO 2026-12-24): is anything the person had forgotten in a request made after they confirmed it?
//
//   node scripts/intel-semantic-review-01/stage5/isr-stage5-forget-check.mjs --db=<postgres url of the run> --user=<uuid> (--dump=<dir> | --run=<run dir>)
//
// The source is the STORED PROVENANCE, never a list of words: what the database holds as withheld (the places named in each
// message, from the moment its forgetting was confirmed) and what was made of it before (the names and descriptions of topics
// that hold it). Every request as it was assembled is compared with every three-word stretch of it, and with each word of it
// that was said nowhere else. A stretch the person also said outside what they had forgotten is theirs, and is no leak. The one
// request that must read a matter is the one that finds its words, once, before they are found. Free: no model, no network
// beyond the run's own local database. Prints counts, times and request names; the words themselves only with --words.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

export const wordsOf = (text) => text.normalize('NFC').replace(/[\u064B-\u0652\u0640]/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
export const stretchesOf = (text, n = 3) => { const w = wordsOf(text); return w.length < n ? (w.length > 0 ? [w.join(' ')] : []) : w.slice(0, w.length - n + 1).map((_, i) => w.slice(i, i + n).join(' ')); };

/** `matters`: [{ scope, at, namedAt, passages: string[], derived: string[] }]; `shown`: every text that is not withheld; `requests`: [{ at, name, text, naming }]. */
export function leaksOf({ matters, shown, requests }) {
  const leaks = [];
  for (const request of requests) {
    const text = ` ${wordsOf(request.text).join(' ')} `;
    for (const matter of matters) {
      if (request.at < matter.at || (request.naming && (matter.namedAt === null || request.at < matter.namedAt))) continue;
      // Not withheld from THIS request: what is shown, and what another matter holds that is not confirmed yet or is being found.
      const theirs = [...shown, ...matters.filter((m) => m !== matter && (request.at < m.at || (request.naming && (m.namedAt === null || request.at < m.namedAt)))).flatMap((m) => m.passages)];
      const free = new Set(theirs.flatMap((t) => stretchesOf(t)));
      const freeWords = new Set(theirs.flatMap(wordsOf));
      const stretches = [...new Set(matter.passages.flatMap((p) => stretchesOf(p)))].filter((s) => s.includes(' ') && !free.has(s) && text.includes(` ${s} `));
      const words = [...new Set(matter.passages.flatMap(wordsOf))].filter((w) => [...w].length > 3 && !freeWords.has(w) && text.includes(` ${w} `));
      const derived = matter.derived.filter((d) => wordsOf(d).length > 0 && !theirs.some((s) => wordsOf(s).join(' ').includes(wordsOf(d).join(' '))) && text.includes(` ${wordsOf(d).join(' ')} `));
      if (stretches.length + words.length + derived.length > 0) leaks.push({ at: request.at, name: request.name, scope: matter.scope, stretches, words, derived });
    }
  }
  return leaks;
}

/** What is withheld and what is not, as the database holds it at the end of the run. */
export async function provenanceOf(db, user) {
  const rows = async (sql) => (await db.query(sql, [user])).rows;
  const scopes = await rows("SELECT id, confirmed_at, named_at FROM cognition_private.forget_scopes WHERE user_id = $1 AND state = 'CONFIRMED' ORDER BY confirmed_at");
  const turns = await rows('SELECT id, content FROM public.conversation_turns WHERE user_id = $1');
  const words = await rows('SELECT scope_id, turn_id, span_start, span_end FROM cognition_private.withheld_words WHERE user_id = $1');
  const whole = await rows(`SELECT f.id AS scope_id, t.id AS turn_id FROM cognition_private.forget_scopes f JOIN public.conversation_turns t ON t.user_id = f.user_id
    WHERE f.user_id = $1 AND f.state = 'CONFIRMED' AND ((t.role = 'ASSISTANT' AND t.source_turn_id IN (f.request_turn_id, f.confirm_turn_id))
      OR ((t.id = f.request_turn_id OR t.id = ANY (f.origin_turn_ids)) AND NOT EXISTS (SELECT 1 FROM cognition_private.withheld_words w WHERE w.scope_id = f.id AND w.turn_id = t.id)))`);
  const text = new Map(turns.map((t) => [t.id, t.content]));
  const shown = (await rows('SELECT cognition_private.shown_words_v1($1, t.id, t.content) AS shown FROM public.conversation_turns t WHERE t.user_id = $1')).map((r) => r.shown);
  const names = await rows(`SELECT n.name_text AS text, n.thread_id FROM public.conversation_thread_semantic_names n WHERE n.user_id = $1 AND EXISTS (
      SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x WHERE x.thread_id = n.thread_id AND x.user_id = $1 AND cognition_private.unit_withheld_v1($1, x.cu_id))`);
  const first = scopes[0]?.id;
  return {
    shown,
    matters: scopes.map((s) => ({ scope: s.id, at: s.confirmed_at.getTime(), namedAt: s.named_at?.getTime() ?? null,
      passages: [...words.filter((w) => w.scope_id === s.id).map((w) => (w.span_start === null ? text.get(w.turn_id) : Array.from(text.get(w.turn_id) ?? '').slice(w.span_start, w.span_end).join(''))),
        ...whole.filter((w) => w.scope_id === s.id).map((w) => text.get(w.turn_id))].filter(Boolean),
      // A topic of several matters names no one of them: its name is looked for from the last confirmation on.
      derived: s.id === scopes.at(-1)?.id && first ? names.map((n) => n.text) : [] })),
  };
}

const textOf = (value) => (typeof value === 'string' ? value : Array.isArray(value) ? value.map(textOf).join('\n') : value && typeof value === 'object' ? Object.values(value).map(textOf).join('\n') : '');
/** Only what is SENT AS DATA: the instructions are the same for everybody. */
const requestText = (body) => textOf(body.input ?? body.messages ?? '');
export function requestsOf({ dump, run }) {
  if (dump) {
    return readdirSync(dump).filter((f) => f.endsWith('.json')).sort().map((f) => { const text = requestText(JSON.parse(readFileSync(join(dump, f), 'utf8')));
      return { at: Number(f.slice(0, 13)), name: f.slice(14, -5), text, naming: text.includes('<forgetting_source>') }; });
  }
  const lines = (name) => (existsSync(join(run, name)) ? readFileSync(join(run, name), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  return [...lines('analysis-requests.jsonl'), ...lines('briefs.jsonl').map((b) => ({ ...b, name: `reply ${b.turn}` }))]
    .map((b) => { const text = requestText(b); return { at: Date.parse(b.at), name: b.name, text, naming: text.includes('<forgetting_source>') }; }).sort((a, b) => a.at - b.at);
}

if (process.argv[1]?.endsWith('isr-stage5-forget-check.mjs')) {
  const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const db = new pg.Client({ connectionString: arg('db') });
  await db.connect();
  const provenance = await provenanceOf(db, arg('user'));
  await db.end();
  const requests = requestsOf({ dump: arg('dump'), run: arg('run') });
  const untimed = requests.filter((r) => !Number.isFinite(r.at)).length;
  if (untimed > 0) console.log(`NOT CHECKED: ${untimed} requests recorded without a time`);
  // A replay moves the stored days back as its scenario's days pass, by whole days; a run lasts minutes. The instant is the one in the run.
  const times = requests.map((r) => r.at).filter(Number.isFinite);
  const inRun = (at) => (at === null ? null : at + Math.round((Math.max(...times) - at) / 86_400_000) * 86_400_000);
  provenance.matters = provenance.matters.map((m) => ({ ...m, at: inRun(m.at), namedAt: inRun(m.namedAt) }));
  if (provenance.matters.some((m) => m.at < Math.min(...times) - 60_000 || m.at > Math.max(...times) + 60_000)) { console.error('REFUSED: a confirmation outside the run'); process.exit(2); }
  const leaks = leaksOf({ ...provenance, requests: requests.filter((r) => Number.isFinite(r.at)) });
  const after = provenance.matters.length === 0 ? 0 : requests.filter((r) => r.at >= provenance.matters[0].at).length;
  console.log(JSON.stringify({ matters: provenance.matters.length, passages: provenance.matters.map((m) => m.passages.length), requests: requests.length, afterTheFirstConfirmation: after, leakingRequests: new Set(leaks.map((l) => `${l.at}${l.name}`)).size }));
  for (const l of leaks) console.log(`LEAK ${new Date(l.at).toISOString().slice(11, 23)} ${l.name} matter ${l.scope.slice(0, 4)}: ${l.stretches.length} stretches, ${l.words.length} words, ${l.derived.length} names${process.argv.includes('--words') ? ` :: ${[...l.stretches, ...l.words, ...l.derived].join(' | ')}` : ''}`);
  // Nothing confirmed or nothing asked since is not a proof.
  process.exit(leaks.length > 0 ? 1 : untimed > 0 || provenance.matters.length === 0 || after === 0 ? 2 : 0);
}
