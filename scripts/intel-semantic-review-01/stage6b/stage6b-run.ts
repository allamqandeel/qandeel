// ANDEEL - Stage 6B: a life with its own clock, driven by the replay (isr-replay.ts) when the case carries a `stage6b` block. HARNESS ONLY.
//
// Between two conversations the runner stops at every moment at which something ANDEEL meant to come back to is due, lets the PRODUCT's own
// worker look at it, and, if ANDEEL opened about a matter the case knows, says the person's scripted answer. It forms nothing, looks at
// nothing and judges nothing. A product without initiatives (the "before" side) is driven by the same clock and stops nowhere.
import { randomUUID } from 'node:crypto';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CLOCK = require('./stage6b-clock.cjs') as Json;
/** Day 0 of Life C is a Saturday (every message was read for it, by a reader who built nothing here). */
const DAY_ZERO = 6;
const ANSWER_AFTER = 10 * 60;

export interface LifeDeps {
  readonly owner: (sql: string, params?: Json[]) => Promise<Json[]>;
  readonly app: Json; readonly user: string; readonly theCase: Json; readonly out: string;
  readonly log: (line: string) => void;
  /** Nothing of the product is still at work on what was said. */
  readonly settle: (label: string) => Promise<void>;
  /** The product's own reflection over one conversation, to its end. */
  readonly reflect: (sessionId: string, label: string) => Promise<void>;
  /** One written message of the person. */
  readonly say: (conversation: string, turn: string, sessionId: string, text: string) => Promise<void>;
  /** What was said so far: scenario turn and stored turn; scenario conversation and stored session. */
  readonly turns: () => readonly Json[];
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function installLife(deps: LifeDeps): Promise<Json> {
  const { owner, app, user, theCase, out, log } = deps;
  const life = theCase.stage6b;
  const [{ has }] = await owner("SELECT to_regclass('cognition_private.initiatives') IS NOT NULL AS has");
  CLOCK.teachIntl();
  const at = (c: Json) => (c.day * 1440 + Number(c.hour.slice(0, 2)) * 60 + Number(c.hour.slice(3))) * 60;
  // The life's present moment = `started` + the real seconds since + every second passed.
  const real0 = Date.now(); const started = at(theCase.conversations[0]); let passed = 0;
  let offset: number = CLOCK.offsetFor(started, DAY_ZERO, real0);
  const now = () => started + (Date.now() - real0) / 1000 + passed;
  const zone = () => CLOCK.zoneOf(offset) as string;
  const clock = (seconds: number) => `day ${Math.floor(seconds / 86400)} ${String(Math.floor(seconds / 3600) % 24).padStart(2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}`;
  const record = (event: string, more: Json = {}) => appendFileSync(join(out, 'life.jsonl'), `${JSON.stringify({ at: Math.round(now()), when: clock(now()), event, ...more })}\n`);

  // A message by voice names no zone to the product today; here it is told the life's, on both sides alike (else it would read the real day).
  const { PersonalReplyRequestService } = await import('../../../apps/api/src/conversation/personal-reply-request.service');
  const prototype: Json = PersonalReplyRequestService.prototype;
  const open = prototype.open;
  prototype.open = function told(turn: Json) { return open.call(this, { ...turn, timeZone: turn.timeZone ?? zone() }); };

  /** `seconds` go by. Days that Luna alone reads inside words step back with the days that are shown (stage6b-clock.cjs). */
  async function pass(seconds: number): Promise<void> {
    const whole = Math.max(0, Math.round(seconds));
    const weeks = Math.floor((offset + whole) / CLOCK.WEEK);
    offset = offset + whole - weeks * CLOCK.WEEK;
    await owner(CLOCK.passStatement(user, whole, weeks, zone()));
    passed += whole;
    if (weeks > 0) {
      // Every place where a day stands in words that Luna reads. The messages themselves keep theirs: each is shown with the day it was said.
      const texts = [['public.memories', 'id', 'content'], ['public.hypotheses', 'id', 'statement'], ['cognition_private.evidence_statements', 'ctid', 'statement'], ['cognition_private.living_contexts', 'id', 'description'],
        ['cognition_private.opening_notes', 'position', 'sentence'], ...(has ? [['cognition_private.initiatives', 'id', 'about']] : [])];
      let moved = 0; const quote = (text: string) => `'${text.replace(/'/gu, "''")}'`;
      for (const [table, key, column] of texts) for (const row of await owner(`SELECT ${key}::text AS k, ${column} AS words FROM ${table} WHERE user_id = $1 AND ${column} IS NOT NULL`, [user])) {
        const words = CLOCK.earlier(row.words, weeks * 7);
        if (words === row.words) continue;
        // As every other step of this clock: the person did not change anything, so no trigger of the product answers.
        await owner(`DO $move$ BEGIN PERFORM set_config('session_replication_role', 'replica', true); UPDATE ${table} SET ${column} = ${quote(words)} WHERE user_id = '${user}' AND ${key}::text = ${quote(row.k)}; END $move$`); moved += 1;
      }
      record('WEEK', { weeks, datesMovedInWords: moved });
    }
    const { personCachePurge } = await import('../../../apps/api/src/cognition/person-cache-purge');
    personCachePurge.purgePerson(user);
  }

  const seenRows = new Map<string, string>(); const words = new Map<string, Json>();
  /** Every change of what ANDEEL means to come back to, with its words while they are there. */
  async function watch(): Promise<Json[]> {
    if (!has) return [];
    const rows = await owner(`SELECT i.id, i.about, i.state, i.ended_why, i.held_by, i.held, cardinality(i.looks) AS looks, i.failures, i.turn_id, i.activity, i.memory_ids, i.reading_ids, i.unit_ids, i.context_ids,
        to_char(i.from_local, 'YYYY-MM-DD"T"HH24:MI') AS from_local, to_char(i.until_local, 'YYYY-MM-DD"T"HH24:MI') AS until_local,
        extract(epoch FROM i.from_at - clock_timestamp()) AS from_in, extract(epoch FROM i.until_at - clock_timestamp()) AS until_in, extract(epoch FROM i.formed_at - clock_timestamp()) AS formed_in
      FROM cognition_private.initiatives i WHERE i.user_id = $1 ORDER BY i.formed_at, i.id`, [user]);
    for (const row of rows) {
      const mark = JSON.stringify([row.state, row.ended_why, row.held_by, row.looks, row.about, row.turn_id, row.activity, Math.round((now() + Number(row.from_in)) / 60), Math.round((now() + Number(row.until_in)) / 60)]);
      if (row.about !== null) words.set(row.id, { about: row.about, memory_ids: row.memory_ids, reading_ids: row.reading_ids, unit_ids: row.unit_ids });
      if (seenRows.get(row.id) === mark) continue;
      seenRows.set(row.id, mark);
      const { from_in, until_in, formed_in, ...kept } = row;
      appendFileSync(join(out, 'initiatives.jsonl'), `${JSON.stringify({ at: Math.round(now()), when: clock(now()), ...kept, from: clock(now() + Number(from_in)), until: clock(now() + Number(until_in)), formed: clock(now() + Number(formed_in)) })}\n`);
    }
    return rows;
  }

  /** The life's own turns that what ANDEEL meant came from: closely (what it names), and through everything it rests on. */
  async function origins(rests: Json): Promise<string[]> {
    const [row] = await owner(`SELECT cognition_private.memory_origin_turns_v1($1, $2::uuid[] || ARRAY(SELECT replace(e, 'memory:', '')::uuid FROM public.hypotheses h CROSS JOIN LATERAL unnest(h.supporting_evidence_ids) e
        WHERE h.user_id = $1 AND h.id = ANY ($3::uuid[]) AND e ~ '^memory:')) || ARRAY(SELECT u.source_turn_id FROM public.conversation_units u WHERE u.user_id = $1 AND u.id = ANY ($4::uuid[])) AS turns`,
    [user, rests.memory_ids, rests.reading_ids, rests.unit_ids]);
    const named = new Map(deps.turns().map((t) => [t.userTurnId, t.turn]));
    return [...new Set((row?.turns ?? []).map((id: string) => named.get(id)).filter(Boolean))] as string[];
  }

  const answered = new Set<string>(); const spokenOf = new Set<string>(); const openings: Json[] = [];
  async function opened(rows: Json[], until: number): Promise<void> {
    for (const row of rows.filter((r) => r.state === 'SPOKEN' && r.turn_id && !spokenOf.has(r.id))) {
      spokenOf.add(row.id);
      const [turn] = await owner('SELECT t.content, t.session_id FROM public.conversation_turns t WHERE t.id = $1', [row.turn_id]);
      const from = await origins(row); const minute = now() / 60;
      const shares = (basis: string[]) => basis.filter((id) => from.includes(id)).length / basis.length;
      const near = life.opportunities.map((p: Json) => ({ id: p.id, share: shares(p.basis), within: minute >= p.from && minute < p.until })).filter((p: Json) => p.share > 0)
        .sort((a: Json, b: Json) => Number(b.within) - Number(a.within) || b.share - a.share);
      const met = near.find((p: Json) => p.within) ?? null;
      const silences = life.silences.filter((q: Json) => shares(q.basis) > 0).map((q: Json) => q.id);
      const opening: Json = { id: row.id, at: Math.round(now()), when: clock(now()), text: turn?.content ?? null, about: words.get(row.id)?.about ?? null, from, met: met?.id ?? null, near, silences, looks: row.looks, held: row.held, answered: 0 };
      openings.push(opening);
      record('OPENED', { id: row.id, met: opening.met });
      log(`${clock(now())}: ANDEEL opened a conversation (${opening.met ?? 'no matter of the case'})`);
      const answer = met ? life.opportunities.find((p: Json) => p.id === met.id).answer : null;
      if (answer && !answered.has(met!.id) && now() + ANSWER_AFTER + 600 < until) {
        answered.add(met!.id);
        await pass(ANSWER_AFTER);
        for (const [k, text] of (answer as string[]).entries()) { await deps.say(`O:${met!.id}`, `${met!.id}a${k + 1}`, turn.session_id, text); opening.answered += 1; }
        await deps.reflect(turn.session_id, `O:${met!.id}`);
        await watch();
      }
      writeFileSync(join(out, 'openings.json'), JSON.stringify(openings, null, 1));
    }
  }

  /** No claim is open and nothing is due: what the product's worker had to look at, it looked at. */
  async function looked(): Promise<void> {
    for (const t0 = Date.now(); ;) {
      const [{ n }] = await owner(`SELECT count(*)::int AS n FROM cognition_private.initiatives i WHERE i.user_id = $1 AND (i.state = 'CLAIMED' OR (i.state = 'WAITING' AND i.next_at <= clock_timestamp()))`, [user]);
      if (Number(n) === 0) return;
      if (Date.now() - t0 > 180_000) throw new Error('the product did not take what is due within three minutes');
      await sleep(400);
    }
  }
  async function quiet(label: string): Promise<void> {
    await deps.settle(label);
    for (;;) {
      const [{ n }] = await owner("SELECT count(*)::int AS n FROM cognition_private.reflections r WHERE r.user_id = $1 AND r.state = 'CLAIMED'", [user]);
      if (Number(n) === 0) return;
      await sleep(500);
    }
  }

  let removal = life.remove;
  /** To a later moment of the life, stopping wherever something is due. */
  async function travelTo(target: number, label: string): Promise<void> {
    for (let stop = 0; ; stop += 1) {
      if (stop > 400) throw new Error('the life does not move on: something is due again and again');
      await quiet(label);
      if (has) { await looked(); await opened(await watch(), target); await quiet(label); }
      const [next] = has ? await owner("SELECT extract(epoch FROM min(i.next_at) - clock_timestamp()) AS s FROM cognition_private.initiatives i WHERE i.user_id = $1 AND i.state = 'WAITING'", [user]) : [{ s: null }];
      const due = next.s === null ? Infinity : now() + Math.max(0, Number(next.s)) + 1;
      const gone = removal ? removal.at * 60 : Infinity;
      if (Math.min(due, gone) >= target) break;
      if (gone <= due) {
        if (gone > now()) await pass(gone - now());
        const session = deps.turns().find((t) => t.conversation === removal.conversation)?.session;
        const { PersonDeletionService } = await import('../../../apps/api/src/cognition/person-deletion.service');
        const answer = await app.get(PersonDeletionService, { strict: false }).delete(user, 'conversations', session, { commandId: randomUUID() });
        record('REMOVED', { conversation: removal.conversation, outcome: answer.outcome });
        removal = null;
        await watch();
        continue;
      }
      await pass(due - now());
    }
    if (target > now()) await pass(target - now());
    record('ARRIVED', { label });
  }

  // The person's own recorded choice, as the phone sends it. Quiet hours are the product's 23:00 to 08:00.
  if (has) {
    await owner(`DO $choice$ BEGIN PERFORM set_config('request.jwt.claim.sub', '${user}', true), set_config('request.jwt.claims', '{"sub":"${user}","role":"authenticated"}', true);
      PERFORM * FROM public.set_own_proactive_choice_v1('ALLOW'); END $choice$`);
  }
  await owner(CLOCK.passStatement(user, 0, 0, zone()));
  if (has) {
    const [ready] = await owner(`SELECT cognition_private.initiative_permitted_v1($1) AS permitted, (SELECT p.quiet_hours_enabled AND p.quiet_hours_start = 1380 AND p.quiet_hours_end = 480 FROM public.activity_preferences p WHERE p.user_id = $1) AS quiet`, [user]);
    if (ready.permitted !== true || ready.quiet !== true) throw new Error('NOT RUN: the person has not allowed ANDEEL to begin, or has no quiet hours');
  }
  record('BEGAN', { initiatives: has === true, zone: zone() });

  return {
    zone, pass, now, clock, watch,
    travelTo: (conversation: Json) => travelTo(at(conversation), conversation.id),
    /** Past the last window of the case, so that nothing due is left unlooked at. */
    finish: async () => {
      const last = Math.max(now(), ...life.opportunities.map((p: Json) => p.until * 60), removal ? removal.at * 60 + 60 : 0) + 3600;
      await travelTo(last, 'the end');
      await watch();
      writeFileSync(join(out, 'openings.json'), JSON.stringify(openings, null, 1));
      return { initiatives: has === true, openings: openings.length, met: openings.filter((o) => o.met).length, answered: answered.size, ended: clock(now()) };
    },
  };
}
