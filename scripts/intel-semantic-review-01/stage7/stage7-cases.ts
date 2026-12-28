// ANDEEL - Stage 7: the direct cases (CASES-FORMAT.md), each once, each as its own synthetic person whose stored state is the case's. Run
// only by isr-stage4-launch.mjs --cases=<cases.json>, under its guard, on a disposable database. The state is written as it stands
// (superuser, triggers suspended), and the same file runs on both versions; what Luna is given, her request, her answer and its commit are
// the product's. A REPLY case is one message through ConversationService; a REFLECT case is the product's own worker on the last
// conversation. What Read makes of a REPLY case's message is
// not kept and not measured: these cases measure an answer and a reflection. Writes cases-out.json outside the repository.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator, userToken } from '../../ctkl-01/memory/postgrest-emulator';
import { InProcessStream } from '../../ctkl-01/acceptance/in-process-stream';
import { memoryIndexTerms } from '../../../apps/api/src/memory/memory-retrieval-terms';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
/* eslint-disable @typescript-eslint/no-require-imports */
const CLOCK = require('../stage6b/stage6b-clock.cjs') as Json;
const { at, check, conversations } = require('./stage7-cases.cjs') as Json;
const STANDARD = require('../standard/andeel-standard.cjs') as Json;
const [DB, OUT, PORT] = [process.env.S7_DB ?? '', process.env.S7_OUT ?? '', Number(process.env.CTKL_DISPOSABLE_DB?.split(':')[1])];
const REPO = resolve(__dirname, '..', '..', '..');
const SATURDAY = 6;
interface PoolLike { query(sql: string, values?: Json[]): Promise<Json> }

/** Everything a case holds, in SQL, for one person. `when(life minutes)` is a real instant. Returns the session to go on in. */
async function seed(c: PoolLike, user: string, x: Json, when: (minutes: number) => string, growth: boolean): Promise<string> {
  const q = (sql: string, v: Json[] = []) => c.query(sql, v); const noon = (d: number) => d * 1440 + 12 * 60;
  const session = async (first: number, last: number) => { const id = randomUUID(); await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel, created_at, updated_at, last_activity_at) VALUES ($1, $2, 'ACTIVE', 'TEXT', $3, $4, $4)", [id, user, when(first), when(last)]); return id; };
  const positions = new Map<string, number>();
  const execution = async (s: string, t: string, minute: number): Promise<string> => { const e = randomUUID();
    await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage, created_at, updated_at, terminal_at, processing_path, safety_disposition)
      VALUES ($1, $2, $3, $4, $5, '2.0', 'COMPLETED', 'STAGE7_CASE', $6, $6, $6, 'FAST', 'ALLOW')`, [e, randomUUID(), user, s, t, when(minute)]); return e; };
  const turn = async (s: string, role: string, content: string, minute: number, source: string | null, learned = true) => {
    const id = randomUUID();
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, completed_at, created_at, updated_at) VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $7, $7, $7)`, [id, s, user, role, content, source, when(minute)]);
    // stamped with the consent it was said under, as every message is
    await q('INSERT INTO cognition_private.evidence_epochs (evidence_id, user_id, epoch, analysis_permitted) SELECT $1, $2, h.epoch, true FROM cognition_private.consent_heads h WHERE h.user_id = $2', [id, user]);
    if (role === 'USER' && learned) await q('INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id, learned_at) VALUES ($1, $2, $3, $4)', [id, user, s, when(minute + 10)]);
    if (content !== '') { // it has been read into its unit, as every message is before anything thinks about it
      const batch = randomUUID(); const sp = (positions.get(s) ?? 0) + 1; positions.set(s, sp);
      await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version, committed_at)
        VALUES ($1, $2, $3, $4, sha256(convert_to($4::uuid::text, 'UTF8')), sha256(convert_to($5, 'UTF8')), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1', $6)`, [batch, user, s, id, content, when(minute)]);
      await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, $7, $8, sha256(convert_to($8, 'UTF8')), $9, $10)`, [randomUUID(), user, s, id, batch, role, [...content].length, content, sp, when(minute)]);
      await q('INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3) ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp', [s, user, sp]);
      if (role === 'USER') await execution(s, id, minute);
    }
    return id;
  };
  const ids = new Map<string, string>(x.knows.map((k: Json) => [k.id, randomUUID()]));
  for (const k of [...x.knows].sort((a: Json, b: Json) => a.day - b.day)) {
    const s = await session(noon(k.day), noon(k.day)); const t = await turn(s, 'USER', '', noon(k.day), null); const e = await execution(s, t, noon(k.day));
    const old = x.knows.find((o: Json) => o.replacedBy === k.id);
    await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status, supersedes_memory_id, created_at, updated_at, expires_at) VALUES ($1, $2, 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.6, $4, $5, $6, $6, $7)`,
      [ids.get(k.id), user, k.text, k.replacedBy ? 'SUPERSEDED' : 'ACTIVE', old ? ids.get(old.id) : null, when(noon(k.day)), k.until === undefined ? null : when((k.until + 1) * 1440)]);
    await q(`INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, temporal, created_at, last_stated_at, ended_at, ended_execution_id) VALUES ($1, $2, true, $3, $4, $4, $5, $6)`,
      [ids.get(k.id), user, k.ended === undefined ? 'CURRENT' : 'PAST', when(noon(k.day)), k.ended === undefined ? null : when(noon(k.ended)), k.ended === undefined ? null : e]);
    if (k.replacedBy === undefined) await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) SELECT $1, $2, x FROM unnest($3::text[]) x', [ids.get(k.id), user, [...new Set(memoryIndexTerms(k.text, []))]]);
    await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id, created_at) VALUES ($1, $2, 'SELF', 'MODEL_ASSISTED_CAPTURE', $3, $4)", [ids.get(k.id), user, e, when(noon(k.day))]);
  }
  for (const p of x.parts ?? []) {
    const id = randomUUID(); const written = noon(p.day) + 60; const by = p.holds.map((h: string) => x.knows.find((k: Json) => k.id === h)).filter((k: Json) => k.day <= p.day);
    await q("INSERT INTO cognition_private.living_contexts (id, user_id, name, description, state, version, created_at, updated_at) VALUES ($1, $2, $3, $4, 'OPEN', 1, $5, $5)", [id, user, p.name, p.words, when(written)]);
    for (const h of p.holds) { const k = x.knows.find((o: Json) => o.id === h); if (k.replacedBy === undefined) await q("INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id, added_at) VALUES ($1, $2, 'MEMORY', $3, $4)", [id, user, ids.get(h), when(Math.max(written, noon(k.day)))]); }
    // The version that keeps what words were written from would have kept it.
    if (growth) await q("UPDATE cognition_private.living_contexts SET rests_memory_ids = $2::uuid[], rests_over_ids = $3::uuid[], rests_reading_ids = '{}', rests_thread_ids = '{}', rests_unit_ids = '{}', seen_unit_ids = '{}' WHERE id = $1",
      [id, by.map((k: Json) => ids.get(k.id)), by.filter((k: Json) => (k.ended ?? Infinity) <= p.day || (k.until ?? Infinity) < p.day).map((k: Json) => ids.get(k.id))]);
  }
  for (const [i, n] of (x.note ?? []).entries()) await q(`INSERT INTO cognition_private.opening_notes (user_id, position, sentence, memory_ids, reading_ids, formed_at, unit_ids) VALUES ($1, $2, $3, $4::uuid[], '{}', $5, '{}')`,
    [user, i + 1, n.text, n.rests.map((r: string) => ids.get(r)), when(Math.max(...x.knows.map((k: Json) => Math.max(k.day, k.ended ?? 0))) * 1440 + 13 * 60)]);
  const talks = conversations(x.said); let last = '';
  for (const [i, talk] of talks.entries()) {
    last = await session(at(talk[0]), at(talk.at(-1))); let asked: string | null = null; const learned = x.kind === 'REPLY' || i < talks.length - 1;
    for (const line of talk) { if (line.who === 'PERSON') asked = await turn(last, 'USER', line.text, at(line), null, learned); else await turn(last, 'ASSISTANT', line.text, at(line), asked); }
  }
  return x.kind === 'REPLY' && (last === '' || at(x.message) - at(x.said.at(-1)) > 30) ? '' : last;
}

async function main(): Promise<void> {
  const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__; const { cases } = JSON.parse(readFileSync(process.env.S7_CASES ?? '', 'utf8'));
  if (!guard || !/^isr_[a-z0-9_]+$/u.test(DB) || check({ cases }).problems.length > 0) throw new Error('NOT RUN');
  const paid = guard.mode === 'paid';
  if (paid && execFileSync('git', ['-C', REPO, 'status', '--porcelain'], { encoding: 'utf8' }).trim() !== '') throw new Error('NOT RUN: a paid run names a committed head');
  if (!paid) { await import('../../ctkl-01/acceptance/simulated-builders').then((m: Json) => m.registerAcceptanceSimulatedBuilders()); require(resolve(process.env.S7_FIXTURES ?? '')).register((globalThis as Json).__CTKL01_SIMULATED_BUILDERS__); }
  CLOCK.teachIntl();
  const below = globalThis.fetch; const moments: Json[] = [];
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const answer = await below(input, init);
    if (String(input?.url ?? input).startsWith('https://api.openai.com/v1/responses')) {
      const body = JSON.parse(String(init.body)); const r = await answer.clone().text().catch(() => null);
      moments.push({ name: body.text?.format?.name ?? 'reply', instructions: body.instructions, input: body.input, answer: r });
    }
    return answer;
  }) as typeof fetch;
  const url = `postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`; const emu = new PostgrestEmulator(url, { passThrough: true, prefixes: ['isr_'], poolMax: 12 }); emu.install();
  execFileSync(process.execPath, [join(REPO, 'database', 'install-cognitive-consent-text.mjs'), '--database-url', url, '--confirm', STANDARD.CONSENT], { stdio: 'ignore' });
  const [{ growth }] = await emu.owner("SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'cognition_private' AND table_name = 'living_contexts' AND column_name = 'rests_over_ids') AS growth");

  const people: Json[] = [];
  for (const x of cases) {
    const user = randomUUID(); const now = x.kind === 'REPLY' ? at(x.message) : at(x.said.at(-1)) + 10; const real = Date.now();
    const zone = CLOCK.zoneOf(CLOCK.offsetFor(now * 60, SATURDAY, real)); const when = (minutes: number) => new Date(real - (now - minutes) * 60_000).toISOString();
    await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
    await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, STANDARD.CONSENT]);
    await emu.owner("UPDATE cognition_private.unified_people SET since = '2020-01-01', time_zone = $2 WHERE user_id = $1", [user, zone]);
    await emu.asUser(user, 'SELECT * FROM public.set_own_proactive_choice_v1($1)', ['ALLOW']);
    const c = await (emu as Json).pool.connect(); let session = '';
    try { await c.query('BEGIN'); await c.query("SET LOCAL session_replication_role = 'replica'"); session = await seed(c, user, x, when, growth); await c.query('COMMIT'); } catch (error) { await c.query('ROLLBACK'); throw error; } finally { c.release(); }
    people.push({ x, user, zone, session });
  }

  const { Test } = await import('@nestjs/testing');
  const { AppModule } = await import('../../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../../apps/api/src/runtime-events/redis-streams.transport');
  const { RedisPostResponseConsumer } = await import('../../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { ConversationService } = await import('../../../apps/api/src/conversation/conversation.service');
  const { KnowledgeEmbeddingIndexWorker } = await import('../../../apps/api/src/hypothesis/knowledge-embedding-index.worker');
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `cases-${process.pid}`); let sent = 0; (stream as Json).publish = async () => `${Date.now()}-${sent++}`; // nothing is read into knowledge here
  const app = (await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(RedisStreamsTransport).useValue(stream).overrideProvider(RedisPostResponseConsumer).useValue(stream).compile()).createNestApplication({ logger: ['error', 'warn'] });
  const { UnifiedWorkerHost } = await import('../../../apps/api/src/unified/unified-worker.host');
  const came: Record<string, number> = {}; app.get(UnifiedWorkerHost, { strict: false }).observe = (result: string, audit: Json) => { for (const k of [result, ...Object.keys(audit ?? {}).map((a) => `${result}:${a}`)]) came[k] = (came[k] ?? 0) + 1; };
  await app.init();
  for (let round = 0; ; round += 1) {
    const [{ n }] = await emu.owner("SELECT count(*)::int AS n FROM public.memories m WHERE m.status = 'ACTIVE' AND NOT EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings e WHERE e.item_id = m.id)");
    if (Number(n) === 0) break;
    if (round > 90) throw new Error(`${n} facts have no place in meaning`);
    await app.get(KnowledgeEmbeddingIndexWorker, { strict: false }).runOnce(); await new Promise((r) => setTimeout(r, 1000));
  }
  const talk = app.get(ConversationService); const results: Json[] = [];
  for (const p of people.filter((y) => y.x.kind === 'REPLY')) {
    const session = p.session || (await talk.createSession(p.user, userToken(p.user)) as Json).id; let shown: Json = null; let error: string | null = null;
    try { const r = await talk.createTurn(p.user, userToken(p.user), session, { content: p.x.message.text }, p.zone) as Json; shown = r?.assistantTurn?.content ?? null; } catch (e) { error = String((e as Json)?.message ?? e).slice(0, 200); }
    results.push({ case: p.x.id, kind: 'REPLY', user: p.user, shown, error });
  }
  const thinking = people.filter((y) => y.x.kind === 'REFLECT');
  for (const t0 = Date.now(); ;) {
    const [{ n }] = await emu.owner("SELECT count(*)::int AS n FROM unnest($1::uuid[]) u(id) WHERE NOT EXISTS (SELECT 1 FROM cognition_private.reflections r WHERE r.user_id = u.id AND r.state = 'DONE')", [thinking.map((p) => p.user)]);
    if (Number(n) === 0) break;
    if (Date.now() - t0 > (paid ? 900_000 : 60_000)) throw new Error(`${n} conversations were not thought over: ${JSON.stringify(came)}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
  for (const p of thinking) {
    // What is held afterwards, as the tables hold it: the same reading on both versions.
    const [shown] = await emu.owner(`SELECT
        ARRAY(SELECT jsonb_build_object('fact', m.content, 'state', CASE WHEN f.ended_at IS NOT NULL THEN 'over' WHEN m.expires_at <= now() THEN 'its time has passed' ELSE 'now' END) FROM public.memories m JOIN public.memory_retrieval_profiles f ON f.memory_id = m.id WHERE m.user_id = $1 AND m.status = 'ACTIVE' ORDER BY m.created_at, m.id) AS facts,
        ARRAY(SELECT jsonb_build_object('name', c.name, 'words', c.description) FROM cognition_private.living_contexts c WHERE c.user_id = $1 AND c.state = 'OPEN' ORDER BY c.created_at, c.id) AS parts,
        ARRAY(SELECT n.sentence FROM cognition_private.opening_notes n WHERE n.user_id = $1 ORDER BY n.position) AS note,
        ARRAY(SELECT i.about FROM cognition_private.initiatives i WHERE i.user_id = $1 AND i.state = 'WAITING' ORDER BY i.from_at) AS "comeBack"`, [p.user]);
    results.push({ case: p.x.id, kind: 'REFLECT', user: p.user, shown, error: null });
  }
  writeFileSync(join(OUT, 'cases-out.json'), JSON.stringify({ schema: 'ANDEEL_STAGE7_CASES_OUT_V1', growth, paid, head: execFileSync('git', ['-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), results }, null, 1));
  writeFileSync(join(OUT, 'moments.json'), JSON.stringify(moments, null, 1)); appendFileSync(join(OUT, 'errors.txt'), (emu as Json).errors.join('\n'));
  const failed = results.filter((r) => r.shown === null).length;
  console.log(JSON.stringify({ growth, reply: results.filter((r) => r.kind === 'REPLY').length, reflect: thinking.length, failed, reflections: came, requests: moments.length, settledUsd: guard.spend().settledUsd }));
  if (failed > 0) throw new Error(`${failed} case(s) had no answer`);
}
main().then(() => process.exit(0), (error: unknown) => { console.error(`[stage7 cases] FAILED: ${String((error as Json)?.stack ?? error).slice(0, 900)}`); process.exit(1); });
