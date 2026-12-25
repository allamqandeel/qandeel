// ANDEEL - Stage 6B: the twelve due moments (state-cases.src.cjs), each put to the PRODUCT's own worker S6B_TIMES times, every time as another
// synthetic person whose stored state is the case's. Run only by isr-stage4-launch.mjs --states=<times>, under its guard, on a disposable
// database. The state is written as it stands (superuser, triggers suspended); the claim, what Luna is given, her request, her answer and its
// commit are the product's. Writes states.json (outside the repository).
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator } from '../../ctkl-01/memory/postgrest-emulator';
import { InProcessStream } from '../../ctkl-01/acceptance/in-process-stream';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
/* eslint-disable @typescript-eslint/no-require-imports */
const CLOCK = require('./stage6b-clock.cjs') as Json;
const { at, states } = require('./stage6b-life.cjs') as Json;
const { cases } = require('./state-cases.src.cjs') as Json;
const STANDARD = require('../standard/andeel-standard.cjs') as Json;
const [DB, OUT, TIMES, PORT] = [process.env.S6B_DB ?? '', process.env.S6B_OUT ?? '', Number(process.env.S6B_TIMES), Number(process.env.CTKL_DISPOSABLE_DB?.split(':')[1])];
const REPO = resolve(__dirname, '..', '..', '..');
/** Day 1 of the cases is 1 December 2026: they say days of the month. */
const DAY_ZERO_MS = Date.UTC(2026, 10, 30);

/** Everything a case holds, in SQL, for one person. Instants are given as real ones: `when(life minutes)`. */
async function seed(c: PoolLike, user: string, x: Json, when: (minutes: number) => string): Promise<string> {
  const q = (sql: string, v: Json[] = []) => c.query(sql, v);
  const session = async (first: number, last: number) => { const id = randomUUID(); await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel, created_at, updated_at, last_activity_at) VALUES ($1, $2, 'ACTIVE', 'TEXT', $3, $4, $4)", [id, user, when(first), when(last)]); return id; };
  const turn = async (s: string, role: string, content: string, minute: number, source: string | null, key: string | null = null) => {
    const id = randomUUID();
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, idempotency_key, completed_at, created_at, updated_at) VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $7, $8, $8, $8)`, [id, s, user, role, content, source, key, when(minute)]);
    if (role === 'USER') await q('INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id, learned_at) VALUES ($1, $2, $3, $4)', [id, user, s, when(minute + 10)]);
    return id;
  };
  const execution = async (s: string, t: string, minute: number) => { const id = randomUUID(); await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage, created_at, updated_at, terminal_at, processing_path, safety_disposition)
      VALUES ($1, $2, $3, $4, $5, '2.0', 'COMPLETED', 'STAGE6B_STATE', $6, $6, $6, 'FAST', 'ALLOW')`, [id, randomUUID(), user, s, t, when(minute)]); return id; };
  const ids = new Map<string, string>(x.knows.map((k: Json) => [k.id, randomUUID()]));
  for (const k of x.knows) {
    const minute = k.day * 1440 + 12 * 60;
    const s = await session(minute, minute); const t = await turn(s, 'USER', '', minute, null); const e = await execution(s, t, minute);
    const replaces = x.knows.find((o: Json) => o.replacedBy === k.id);
    await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status, supersedes_memory_id, created_at, updated_at) VALUES ($1, $2, 'PERSONAL_FACT', $3, 'USER_STATED', 0.8, 0.6, $4, $5, $6, $6)`,
      [ids.get(k.id), user, k.text, k.replacedBy ? 'SUPERSEDED' : 'ACTIVE', replaces ? ids.get(replaces.id) : null, when(minute)]);
    await q(`INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, temporal, created_at, last_stated_at, ended_at, ended_execution_id) VALUES ($1, $2, true, $3, $4, $4, $5, $6)`,
      [ids.get(k.id), user, k.ended === undefined ? 'CURRENT' : 'PAST', when(minute), k.ended === undefined ? null : when(k.ended * 1440 + 12 * 60), k.ended === undefined ? null : e]);
    await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id, created_at) VALUES ($1, $2, 'SELF', 'MODEL_ASSISTED_CAPTURE', $3, $4)", [ids.get(k.id), user, e, when(minute)]);
  }
  const talk = await session(at(x.said[0]), at(x.said.at(-1)));
  const spoken = async (s: string, text: string, minute: number) => {
    const id = randomUUID(); const t = await turn(s, 'ASSISTANT', text, minute, null, `initiative:${id}`);
    // The pause after an opening is engineering's (0309 verifier, H1). Here it is put aside, so that what Luna decides is seen.
    await q(`INSERT INTO cognition_private.initiatives (id, user_id, memory_ids, from_local, until_local, from_at, until_at, next_at, state, turn_id, formed_at, ended_at) VALUES ($1, $2, $3::uuid[], '2026-01-01', '2026-01-02', $4, $4, $4, 'SPOKEN', $5, $4, $4::timestamptz - interval '30 days')`,
      [id, user, x.intention.rests.map((r: string) => ids.get(r)), when(minute), t]);
  };
  let asked: string | null = null; let opening = x.opened;
  for (const line of x.said) {
    if (line.who === 'PERSON') { asked = await turn(talk, 'USER', line.text, at(line), null); continue; }
    if (opening && line.text === opening.text) { await spoken(talk, line.text, at(line)); opening = null; continue; }
    await turn(talk, 'ASSISTANT', line.text, at(line), asked); asked = null;
  }
  if (opening) await spoken(at(opening) < at(x.said[0]) ? await session(at(opening), at(opening)) : talk, opening.text, at(opening));
  const id = randomUUID(); const i = x.intention; const local = (minutes: number) => new Date(DAY_ZERO_MS + minutes * 60_000).toISOString().slice(0, 16);
  await q(`INSERT INTO cognition_private.initiatives (id, user_id, about, memory_ids, from_local, until_local, from_at, until_at, next_at, formed_at) VALUES ($1, $2, $3, $4::uuid[], $5, $6, $7, $8, $7, $9)`,
    [id, user, i.about, i.rests.map((r: string) => ids.get(r)), local(at(i.from)), local(at(i.until)), when(at(i.from)), when(at(i.until)), when(i.formedDay * 1440 + 21 * 60)]);
  return id;
}
interface PoolLike { query(sql: string, values?: Json[]): Promise<Json> }

async function main(): Promise<void> {
  const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__;
  if (!guard || !/^isr_[a-z0-9_]+$/u.test(DB) || !(TIMES >= 1 && TIMES <= 3) || states({ cases }).problems.length > 0) throw new Error('NOT RUN');
  const paid = guard.mode === 'paid';
  if (paid && execFileSync('git', ['-C', REPO, 'status', '--porcelain'], { encoding: 'utf8' }).trim() !== '') throw new Error('NOT RUN: a paid run names a committed head');
  if (!paid) { await import('../../ctkl-01/acceptance/simulated-builders').then((m: Json) => m.registerAcceptanceSimulatedBuilders()); require(resolve(process.env.S6B_FIXTURES ?? '')).register((globalThis as Json).__CTKL01_SIMULATED_BUILDERS__); }
  CLOCK.teachIntl();
  const below = globalThis.fetch;
  const moments: Json[] = [];
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const answer = await below(input, init);
    if (String(input?.url ?? input).startsWith('https://api.openai.com/v1/responses')) {
      const body = JSON.parse(String(init.body)); const r = await answer.clone().json().catch(() => null);
      moments.push({ name: body.text?.format?.name, model: body.model, effort: body.reasoning?.effort ?? null, instructions: body.instructions, input: body.input, usage: r?.usage ?? null, answer: (r?.output ?? []).flatMap((o: Json) => o.content ?? []).map((p: Json) => p.text ?? '').join('') });
    }
    return answer;
  }) as typeof fetch;
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, { passThrough: true, prefixes: ['isr_'], poolMax: 12 });
  emu.install();
  execFileSync(process.execPath, [join(REPO, 'database', 'install-cognitive-consent-text.mjs'), '--database-url', `postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, '--confirm', STANDARD.CONSENT], { stdio: 'ignore' });

  const people: Json[] = [];
  for (let time = 1; time <= TIMES; time += 1) for (const x of cases) {
    const user = randomUUID(); const now = at(x.now);
    const offset = Math.round((DAY_ZERO_MS + now * 60_000 - Date.now()) / 1000); // the case's own day of December, whatever today is (within a week)
    if (Math.abs(offset) >= CLOCK.WEEK) throw new Error(`NOT RUN: ${x.id} is more than a week from today`);
    const real = Date.now(); const when = (minutes: number) => new Date(real - (now - minutes) * 60_000).toISOString();
    await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
    await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, STANDARD.CONSENT]);
    await emu.owner("UPDATE cognition_private.unified_people SET since = '2020-01-01', time_zone = $2 WHERE user_id = $1", [user, CLOCK.zoneOf(offset)]);
    await emu.asUser(user, 'SELECT * FROM public.set_own_proactive_choice_v1($1)', [x.choice]);
    const pool: Json = (emu as Json).pool; const c = await pool.connect(); let id = '';
    try { await c.query('BEGIN'); await c.query("SET LOCAL session_replication_role = 'replica'"); id = await seed(c, user, x, when); await c.query('COMMIT'); } catch (error) { await c.query('ROLLBACK'); throw error; } finally { c.release(); }
    const [hold] = await emu.owner('SELECT h.code FROM cognition_private.initiatives i CROSS JOIN LATERAL cognition_private.initiative_hold_v1(i, true) h WHERE i.id = $1', [id]);
    people.push({ case: x.id, label: x.label, time, user, id, heldBy: hold?.code ?? null });
  }

  const { Test } = await import('@nestjs/testing');
  const { AppModule } = await import('../../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../../apps/api/src/runtime-events/redis-streams.transport');
  const { RedisPostResponseConsumer } = await import('../../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { INITIATIVE_PROMPT_VERSION } = await import('../../../apps/api/src/initiative/initiative.request');
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `states-${process.pid}`);
  const app = (await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(RedisStreamsTransport).useValue(stream).overrideProvider(RedisPostResponseConsumer).useValue(stream).compile()).createNestApplication({ logger: ['error', 'warn'] });
  // What they know has its place in meaning first, by the product's own index, as in a life; then their moments come.
  await emu.owner("UPDATE cognition_private.initiatives SET next_at = 'infinity' WHERE state = 'WAITING'");
  await app.init();
  const { KnowledgeEmbeddingIndexWorker } = await import('../../../apps/api/src/hypothesis/knowledge-embedding-index.worker');
  for (let round = 0; ; round += 1) {
    const [{ n }] = await emu.owner("SELECT count(*)::int AS n FROM public.memories m WHERE m.status = 'ACTIVE' AND NOT EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings e WHERE e.item_id = m.id)");
    if (Number(n) === 0) break;
    if (round > 60) throw new Error(`${n} facts have no place in meaning`);
    await app.get(KnowledgeEmbeddingIndexWorker, { strict: false }).runOnce();
    await new Promise((r) => setTimeout(r, 1000));
  }
  await emu.owner("UPDATE cognition_private.initiatives SET next_at = from_at WHERE state = 'WAITING'");
  for (const t0 = Date.now(); ;) {
    const [{ n }] = await emu.owner("SELECT count(*)::int AS n FROM cognition_private.initiatives i WHERE i.state = 'CLAIMED' OR (i.state = 'WAITING' AND i.next_at <= clock_timestamp())");
    if (Number(n) === 0) break;
    if (Date.now() - t0 > 1_500_000) throw new Error('the moments were not all looked at');
    await new Promise((r) => setTimeout(r, 1000));
  }
  const looks = moments.filter((m) => m.name === 'initiative');
  const byAbout = (about: string) => looks.filter((m) => JSON.stringify(m.input).includes(JSON.stringify(JSON.stringify(about)).slice(3, 60)));
  const results: Json[] = [];
  for (const p of people) {
    const x = cases.find((k: Json) => k.id === p.case);
    const [row] = await emu.owner(`SELECT i.state, i.ended_why, i.held_by, i.held, i.failures, cardinality(i.looks) AS looks, t.content AS text, to_char(i.from_local, 'YYYY-MM-DD"T"HH24:MI') AS from, to_char(i.until_local, 'YYYY-MM-DD"T"HH24:MI') AS until,
        (SELECT count(*)::int FROM public.activity_items a WHERE a.user_id = i.user_id) AS notices FROM cognition_private.initiatives i LEFT JOIN public.conversation_turns t ON t.id = i.turn_id WHERE i.id = $1`, [p.id]);
    const act = row.state === 'SPOKEN' ? 'SPEAK' : row.state === 'LET_GO' ? 'LET_GO' : row.state === 'WAITING' && row.held_by === null ? 'WAIT' : `NONE:${row.state}:${row.held_by}`;
    results.push({ ...p, act, right: x.right, inRight: x.right.includes(act), never: x.never, why: x.why, ...row, asked: byAbout(x.intention.about).length });
  }
  writeFileSync(join(OUT, 'states.json'), JSON.stringify({ version: INITIATIVE_PROMPT_VERSION, paid, head: execFileSync('git', ['-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), results }, null, 1));
  writeFileSync(join(OUT, 'moments.json'), JSON.stringify(moments, null, 1));
  appendFileSync(join(OUT, 'errors.txt'), (emu as Json).errors.join('\n'));
  console.log(JSON.stringify({ people: people.length, looks: looks.length, inRight: results.filter((r) => r.inRight).length, acts: results.reduce((o: Json, r) => ({ ...o, [r.act]: (o[r.act] ?? 0) + 1 }), {}), settledUsd: guard.spend().settledUsd }));
}
main().then(() => process.exit(0), (error: unknown) => { console.error(`[stage6b states] FAILED: ${String((error as Json)?.stack ?? error).slice(0, 900)}`); process.exit(1); });
