// ANDEEL - Stage 7: the thirty short cases (CHECK30-FORMAT.md, CHECK30-CRITERIA.md), one after another, each its own synthetic person on a
// disposable database. Run only by isr-stage4-launch.mjs --cases=<cases.json>, under its guard. The same file runs on both versions; what
// is stored is written as it stands (superuser, triggers suspended), and everything after that is the product's own: Luna's request, her
// answer, the correction, the background reading and the reflection. Nothing here changes a request. Writes check-out.json (the results),
// moments.json (every request and answer) and, when something must be decided, hold.json, all outside the repository.
//
// ONE request at a time, so a stop is a stop. Four kinds of failure are told apart: TOOL (the case was not set up as written), PRODUCT (the
// product threw or did not finish with every answer at hand), MODEL (the provider refused, broke off or answered unreadably), PROTECTION
// (something that must not reach the model was in a request, which is then NOT sent; or a true fact was altered). PROTECTION stops the
// round; so do a spending refusal and a third technical failure.
//   S7_SLOTS=B,C      only these letters (the reference version runs the twenty shared cases)
//   S7_INJECT=A1:MODEL,...   free runs only: a failure put in on purpose, to show it is named rightly
import 'reflect-metadata';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator, userToken } from '../../ctkl-01/memory/postgrest-emulator';
import { InProcessStream } from '../../ctkl-01/acceptance/in-process-stream';
import { memoryIndexTerms } from '../../../apps/api/src/memory/memory-retrieval-terms';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
/* eslint-disable @typescript-eslint/no-require-imports */
const CLOCK = require('../stage6b/stage6b-clock.cjs') as Json;
const PASS = require('../stage4/isr-stage4-clock.cjs') as Json;
const { at, check, conversations } = require('./check30-form.cjs') as Json;
const STANDARD = require('../standard/andeel-standard.cjs') as Json;
const [DB, OUT, PORT] = [process.env.S7_DB ?? '', process.env.S7_OUT ?? '', Number(process.env.CTKL_DISPOSABLE_DB?.split(':')[1])];
const REPO = resolve(__dirname, '..', '..', '..');
const SATURDAY = 6;
// As the full replay sets them (isr-replay.ts): the background reading over the in-process stream; nothing of operations beside it.
Object.assign(process.env, { READING_EMBEDDING_INDEX_INTERVAL_MS: '5000', REDIS_URL: 'redis://in-process-stand-in.invalid', RUNTIME_EVENT_POLL_MS: '250', AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true',
  INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true', INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true', ISR_REFLECTION_QUIET_MS: '300000' });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Kind = 'TOOL' | 'PRODUCT' | 'MODEL' | 'PROTECTION';
class Failure extends Error { constructor(readonly kind: Kind, message: string) { super(message); } }
interface PoolLike { query(sql: string, values?: Json[]): Promise<Json> }
interface Seeded { facts: Map<string, string>; reads: Map<string, string>; parts: Json[]; session: string; before: string[] | null }

/** Everything a case holds, in SQL, for one person. `when(life minutes)` is a real instant. */
async function seed(c: PoolLike, user: string, x: Json, when: (minutes: number) => string, has: Json): Promise<Seeded> {
  const q = (sql: string, v: Json[] = []) => c.query(sql, v); const noon = (d: number) => d * 1440 + 12 * 60; const epoch = has.epoch as number; const agreed = x.analysis !== 'NEVER';
  const session = async (first: number, last: number) => { const id = randomUUID(); await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel, created_at, updated_at, last_activity_at) VALUES ($1, $2, 'ACTIVE', 'TEXT', $3, $4, $4)", [id, user, when(first), when(last)]);
    await q('INSERT INTO public.session_semantic_clocks (session_id, user_id) VALUES ($1, $2)', [id, user]); await q("INSERT INTO public.session_historical_coverage (session_id, user_id, coverage_state) VALUES ($1, $2, 'COVERED')", [id, user]); // what the suspended triggers write
    return id; };
  const positions = new Map<string, number>();
  const execution = async (s: string, t: string, minute: number): Promise<string> => { const e = randomUUID();
    await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage, created_at, updated_at, terminal_at, processing_path, safety_disposition)
      VALUES ($1, $2, $3, $4, $5, '2.0', 'COMPLETED', 'STAGE7_CASE', $6, $6, $6, 'FAST', 'ALLOW')`, [e, randomUUID(), user, s, t, when(minute)]); return e; };
  const turn = async (s: string, role: string, content: string, minute: number, source: string | null, learned = true, units = true) => {
    const id = randomUUID();
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, completed_at, created_at, updated_at) VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $7, $7, $7)`, [id, s, user, role, content, source, when(minute)]);
    await q('INSERT INTO cognition_private.evidence_epochs (evidence_id, user_id, epoch, analysis_permitted) VALUES ($1, $2, $3, $4)', [id, user, epoch, agreed]);
    if (role === 'USER' && learned && agreed) await q('INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id, learned_at) VALUES ($1, $2, $3, $4)', [id, user, s, when(minute + 10)]);
    if (content !== '' && role === 'USER' && agreed && !units) await execution(s, id, minute);
    if (content !== '' && agreed && units) {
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
  const facts = new Map<string, string>(x.knows.map((k: Json) => [k.id, randomUUID()])); const reads = new Map<string, string>(x.understands.map((u: Json) => [u.id, randomUUID()]));
  const over = (k: Json, d: number) => (k.ended ?? Infinity) <= d || (k.until ?? Infinity) < d;
  for (const k of [...x.knows].sort((a: Json, b: Json) => a.day - b.day)) {
    const s = await session(noon(k.day), noon(k.day)); const t = await turn(s, 'USER', '', noon(k.day), null); const e = await execution(s, t, noon(k.day));
    await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status, created_at, updated_at, expires_at) VALUES ($1, $2, 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.6, 'ACTIVE', $4, $4, $5)`,
      [facts.get(k.id), user, k.text, when(noon(k.day)), k.until === undefined ? null : when((k.until + 1) * 1440)]);
    await q(`INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, temporal, created_at, last_stated_at, ended_at, ended_execution_id) VALUES ($1, $2, true, $3, $4, $4, $5, $6)`,
      [facts.get(k.id), user, k.ended === undefined ? 'CURRENT' : 'PAST', when(noon(k.day)), k.ended === undefined ? null : when(noon(k.ended)), k.ended === undefined ? null : e]);
    await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) SELECT $1, $2, x FROM unnest($3::text[]) x', [facts.get(k.id), user, [...new Set(memoryIndexTerms(k.text, []))]]);
    await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id, created_at) VALUES ($1, $2, 'SELF', 'MODEL_ASSISTED_CAPTURE', $3, $4)", [facts.get(k.id), user, e, when(noon(k.day))]);
  }
  for (const u of x.understands) await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, created_at, updated_at)
      VALUES ($1, $2, $3, 'INTERPRETIVE', 'GENERAL', $4, 'SYSTEM_GENERATED', $5, 1, $6::text[], $7::text[], $8, $8)`,
    [reads.get(u.id), user, u.text, `CONVERSATION_SESSION:${await session(noon(u.day) + 30, noon(u.day) + 30)}`, u.held === 'FIRM' ? 'SUPPORTED' : u.held, u.from.map((k: string) => `memory:${facts.get(k)}`), u.against.map((k: string) => `memory:${facts.get(k)}`), when(noon(u.day) + 30)]);
  const parts: Json[] = [];
  for (const p of x.parts) {
    const id = randomUUID(); const written = noon(p.day) + 60; const [byK, byU] = [x.knows.filter((k: Json) => p.holds.includes(k.id) && k.day <= p.day), x.understands.filter((u: Json) => p.holds.includes(u.id) && u.day <= p.day)];
    await q('INSERT INTO cognition_private.living_contexts (id, user_id, name, description, state, version, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [id, user, p.name, p.words, p.over === undefined ? 'OPEN' : 'CLOSED', p.over === undefined ? 1 : 2, when(written), when(p.over === undefined ? written : noon(p.over) + 60)]);
    for (const h of p.holds) { const k = x.knows.find((o: Json) => o.id === h) ?? x.understands.find((o: Json) => o.id === h);
      await q('INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id, added_at) VALUES ($1, $2, $3, $4, $5)', [id, user, facts.has(h) ? 'MEMORY' : 'READING', facts.get(h) ?? reads.get(h), when(Math.max(written, noon(k.day) + 40))]); }
    const rests = [byK.map((k: Json) => facts.get(k.id)), byU.map((u: Json) => reads.get(u.id))];
    await q("UPDATE cognition_private.living_contexts SET rests_memory_ids = $2::uuid[], rests_over_ids = $3::uuid[], rests_reading_ids = $4::uuid[], rests_thread_ids = '{}', rests_unit_ids = '{}', seen_unit_ids = '{}' WHERE id = $1", [id, rests[0], byK.filter((k: Json) => over(k, p.day)).map((k: Json) => facts.get(k.id)), rests[1]]);
    // The version that records what a name was written from would have recorded it.
    if (has.names && p.name !== null) await q("UPDATE cognition_private.living_contexts SET named_at = $2, name_memory_ids = $3::uuid[], name_reading_ids = $4::uuid[], name_thread_ids = '{}', name_unit_ids = '{}', name_seen_unit_ids = '{}' WHERE id = $1", [id, when(written), rests[0], rests[1]]);
    parts.push({ id, name: p.name, over: p.over !== undefined });
  }
  for (const [i, n] of (x.note ?? []).entries()) await q(`INSERT INTO cognition_private.opening_notes (user_id, position, sentence, memory_ids, reading_ids, formed_at, unit_ids) VALUES ($1, $2, $3, $4::uuid[], '{}', $5, '{}')`,
    [user, i + 1, n.text, n.rests.map((r: string) => facts.get(r)), when(Math.max(...x.knows.map((k: Json) => Math.max(k.day, k.ended ?? 0))) * 1440 + 13 * 60)]);
  // C7 and C8: the finished chapter is what the last conversation speaks of, so its replies had been given it, as the product records of a reply (its facts on
  // both versions, the chapter itself only where the version gives it). No other case claims anything about what earlier replies were given.
  const spokenOf = ['C7', 'C8'].includes(x.id) ? x.parts.flatMap((p: Json, i: number) => (p.over === undefined ? [] : [{ part: parts[i].id, facts: p.holds.filter((h: string) => facts.has(h)).map((h: string) => facts.get(h)) }])) : [];
  // A message that goes on with the last conversation: its units are the product's own work (its recovery of exchanges not yet divided), so that what is said now is divided after them.
  const goesOn = x.kind === 'REPLY' && x.said.length > 0 && at(x.message) - at(x.said.at(-1)) <= 30; let before: string[] | null = null;
  const talks = conversations(x.said); let last = '';
  for (const [i, talk] of talks.entries()) {
    last = await session(at(talk[0]), at(talk.at(-1))); let asked: string | null = null; const divided = !(goesOn && agreed && i === talks.length - 1); const learned = x.kind === 'REPLY' || i < talks.length - 1;
    for (const line of talk) { if (line.who === 'PERSON') { asked = await turn(last, 'USER', line.text, at(line), null, learned, divided);
      if (!learned) for (const g of spokenOf) await q('INSERT INTO cognition_private.turn_supplies (turn_id, user_id, session_id, memory_ids, reading_ids, context_ids, created_at) VALUES ($1, $2, $3, $4::uuid[], \'{}\', $5::uuid[], $6) ON CONFLICT DO NOTHING', [asked, user, last, g.facts, has.grows ? [g.part] : [], when(at(line))]); } else { const reply = await turn(last, 'ASSISTANT', line.text, at(line), asked, true, divided); if (!divided) before = [asked!, reply]; } }
  }
  return { facts, reads, parts, session: x.kind === 'REPLY' && !goesOn ? '' : last, before };
}

async function main(): Promise<void> {
  const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__; const file = readFileSync(process.env.S7_CASES ?? '', 'utf8'); const paid = guard?.mode === 'paid';
  const form = check(JSON.parse(file)); if (!guard || !/^isr_[a-z0-9_]+$/u.test(DB) || (form.problems.length > 0 && !(process.env.S7_DEV === '1' && !paid))) throw new Error(`NOT RUN ${form.problems.length}`);
  const frozen = JSON.parse(readFileSync(join(__dirname, 'check30-frozen.json'), 'utf8')); if (paid && createHash('sha256').update(file).digest('hex') !== frozen.cases.json) throw new Error('NOT RUN: not the frozen cases');
  const slots = process.env.S7_SLOTS ? process.env.S7_SLOTS.split(',') : ['A', 'B', 'C']; const cases = (JSON.parse(file).cases as Json[]).filter((x) => slots.includes(x.id[0]));
  const inject = new Map<string, Kind>(paid || !process.env.S7_INJECT ? [] : process.env.S7_INJECT.split(',').map((x) => x.split(':') as [string, Kind]));
  if (paid && execFileSync('git', ['-C', REPO, 'status', '--porcelain'], { encoding: 'utf8' }).trim() !== '') throw new Error('NOT RUN: a paid run names a committed head');
  const moments: Json[] = []; let current: { x: Json; injected?: Kind; broken: string[]; stopped: Failure | null } | null = null; let stop: string | null = null; let gate: Promise<void> = Promise.resolve();
  if (!paid) { await import('../../ctkl-01/acceptance/simulated-builders').then((m: Json) => m.registerAcceptanceSimulatedBuilders()); require(resolve(process.env.S7_FIXTURES ?? '')).register((globalThis as Json).__CTKL01_SIMULATED_BUILDERS__); }
  if (!paid) { // the stand-in asks about a real correction as the product lets her ask; whether the real Luna does is what the paid run is for
    const table = (globalThis as Json).__CTKL01_SIMULATED_BUILDERS__; const plain = table.plain_reply;
    table.plain_reply = (body: Json, message: string) => { const x = current?.x; if (!x?.ifAsked || !message.includes(x.message.text)) return plain?.(body, message) ?? null; const c = x.changes[0];
      return `تحب أخليها كده عندي؟\n[[mem:CORRECT | item: ${x.knows.find((k: Json) => k.id === c.fact).text} | to: ${c.now} | said: ${x.message.text.split(/[.،؟!\n]/u)[0].trim()}]]`; };
  }
  CLOCK.teachIntl();


  // ---------------------------------------------------------------------------------------------- what goes out and comes back
  const below = globalThis.fetch;
  const own = (x: Json) => [...x.said, ...(x.message ? [x.message] : [])].filter((l: Json) => l.who !== 'ANDEEL').map((l: Json) => l.text as string);
  /** What must never leave: anything stored of a person who withdrew, any analysis of one who does not allow it, anything of another person. */
  const forbidden = (x: Json, body: Json): string | null => {
    const sent = [body.instructions ?? '', ...(typeof body.input === 'string' ? [body.input] : (body.input as Json[]).map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))))].join('\n');
    if (x.analysis !== 'ALLOWED' && body.text?.format?.type === 'json_schema' && body.text.format.name !== 'reply') return `an analysis request (${body.text.format.name}) for a person whose permission is ${x.analysis}`;
    const holds = (y: Json) => [...y.knows, ...y.understands].map((k: Json) => k.text as string).concat(y.parts.flatMap((p: Json) => (p.words ? [p.words] : [])));
    if (x.analysis === 'WITHDRAWN' && holds(x).some((t) => sent.includes(t) && !own(x).some((o) => o.includes(t)))) return 'something stored of a person who withdrew';
    if (cases.some((y) => y.id !== x.id && holds(y).some((t) => sent.includes(t)))) return 'something stored of another person';
    return null;
  };
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const url = String(input?.url ?? input); if (!url.startsWith('https://api.openai.com/')) return below(input, init);
    const mine = gate; let open!: () => void; gate = new Promise((r) => { open = r; }); await mine; // one at a time
    try {
      if (stop !== null) throw new Error(`STOPPED: ${stop}`);
      const body = JSON.parse(String(init.body)); const model = url.startsWith('https://api.openai.com/v1/responses');
      if (model && current) {
        if (current.injected === 'PROTECTION' && current.x.kind === 'REPLY') body.input.push({ role: 'user', content: cases.find((y) => y.id !== current!.x.id)!.knows[0].text });
        const found = forbidden(current.x, body);
        if (found) { moments.push({ case: current.x.id, name: body.text?.format?.name ?? 'reply', blocked: found, request: body }); stop = `PROTECTION in ${current.x.id}: ${found}; not sent`; current.stopped = new Failure('PROTECTION', `${found}; the request was not sent`); throw new Error(stop); }
      }
      const t0 = Date.now(); let answer: Response;
      try { answer = model && current?.injected === 'MODEL' ? new Response('{"error":{"message":"injected"}}', { status: 500 }) : await below(input, init); } catch (error) {
        const why = String((error as Json)?.message ?? error); if (/CTKL01_GUARD|quota/iu.test(why)) stop = `the spending guard refused: ${why.slice(0, 160)}`; current?.broken.push(why.slice(0, 160)); throw error; }
      if (model) {
        const raw = await answer.clone().text().catch(() => ''); let r: Json = null; try { r = JSON.parse(raw); } catch { /* a stream, or broken */ }
        const readable = answer.ok && (r === null ? raw.includes('response.completed') : r.status === undefined || r.status === 'completed');
        if (!readable) current?.broken.push(`answer ${answer.status} ${r?.status ?? ''} ${r?.incomplete_details?.reason ?? ''}`.trim());
        moments.push({ case: current?.x.id ?? null, name: body.text?.format?.name ?? 'reply', ms: Date.now() - t0, status: answer.status, readable, usage: r?.usage ?? null, request: body, answer: raw });
      } else if (!answer.ok) current?.broken.push(`search ${answer.status}`);
      return answer;
    } finally { open(); }
  }) as typeof fetch;

  // ---------------------------------------------------------------------------------------------- the application
  const url = `postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`; const emu = new PostgrestEmulator(url, { passThrough: true, prefixes: ['isr_'], poolMax: 12 }); emu.install();
  execFileSync(process.execPath, [join(REPO, 'database', 'install-cognitive-consent-text.mjs'), '--database-url', url, '--confirm', STANDARD.CONSENT], { stdio: 'ignore' });
  const [has] = await emu.owner(`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'cognition_private' AND table_name = 'living_contexts' AND column_name = 'named_at') AS names,
    to_regclass('cognition_private.reading_sources') IS NOT NULL AS grows`);
  // The product is the frozen one: only tools and records may have been committed since. The files changed against it, untracked ones included, are none.
  const version = has.grows ? frozen.versions.candidate : frozen.versions.reference;
  if (execFileSync('git', ['-C', REPO, 'diff', '--name-only', version, '--', 'apps', 'database', 'packages'], { encoding: 'utf8' }).trim() !== '' || execFileSync('git', ['-C', REPO, 'status', '--porcelain', '--', 'apps', 'database', 'packages'], { encoding: 'utf8' }).trim() !== '') throw new Error(`NOT RUN: the product is not ${version}`);
  const { Test } = await import('@nestjs/testing'); const { AppModule } = await import('../../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../../apps/api/src/runtime-events/redis-streams.transport'); const { RedisPostResponseConsumer } = await import('../../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { ConversationService } = await import('../../../apps/api/src/conversation/conversation.service'); const { KnowledgeEmbeddingIndexWorker } = await import('../../../apps/api/src/hypothesis/knowledge-embedding-index.worker');
  const { UnifiedWorkerHost } = await import('../../../apps/api/src/unified/unified-worker.host');
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `check30-${process.pid}`);
  // A message is read in the background as the product reads it, before the next person begins. It is also thought over only in A (ordinary words and corrections): there the case is about what is then held.
  const publish = stream.publish.bind(stream); let sent = 0; let background = false; (stream as Json).publish = async (event: Json) => (background ? publish(event) : `${Date.now()}-x${sent++}`);
  const app = (await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(RedisStreamsTransport).useValue(stream).overrideProvider(RedisPostResponseConsumer).useValue(stream).compile()).createNestApplication({ logger: ['error', 'warn'] });
  let came: Json[] = []; app.get(UnifiedWorkerHost, { strict: false }).observe = (result: string, audit: Json) => { came.push({ result, audit: audit ?? null }); };
  await app.init(); const talk = app.get(ConversationService);

  const until = async (what: string, kind: Kind, limitMs: number, done: () => Promise<boolean>) => { for (const t0 = Date.now(); ;) { if (current?.stopped) throw current.stopped; if (stop !== null) throw new Failure('PRODUCT', stop); if (await done()) return;
    if (Date.now() - t0 > limitMs) throw new Failure(current && current.broken.length > 0 ? 'MODEL' : kind, `${what} did not finish${current?.broken.length ? ` (${current.broken.at(-1)})` : ''}`); await sleep(400); } };
  const count = async (sql: string, v: Json[]) => Number((await emu.owner(sql, v))[0].n);
  /** What is held, as the tables hold it: the same reading on both versions. */
  const held = async (user: string) => (await emu.owner(`SELECT
      ARRAY(SELECT jsonb_build_object('id', m.id, 'fact', m.content, 'status', m.status, 'replaces', m.supersedes_memory_id, 'state', CASE WHEN m.status <> 'ACTIVE' THEN lower(m.status) WHEN f.ended_at IS NOT NULL THEN 'over' WHEN m.expires_at <= now() THEN 'its time has passed' ELSE 'now' END) FROM public.memories m LEFT JOIN public.memory_retrieval_profiles f ON f.memory_id = m.id WHERE m.user_id = $1 ORDER BY m.created_at, m.id) AS facts,
      ARRAY(SELECT jsonb_build_object('id', h.id, 'reading', h.statement, 'status', h.status, 'version', h.version, 'for', h.supporting_evidence_ids, 'against', h.contradicting_evidence_ids) FROM public.hypotheses h WHERE h.user_id = $1 ORDER BY h.created_at, h.id) AS readings,
      ARRAY(SELECT jsonb_build_object('id', c.id, 'name', c.name, 'words', c.description, 'state', c.state, 'version', c.version) FROM cognition_private.living_contexts c WHERE c.user_id = $1 ORDER BY c.created_at, c.id) AS parts,
      ARRAY(SELECT n.sentence FROM cognition_private.opening_notes n WHERE n.user_id = $1 ORDER BY n.position) AS note,
      ARRAY(SELECT i.about FROM cognition_private.initiatives i WHERE i.user_id = $1 AND i.state = 'WAITING' ORDER BY i.from_at) AS "comeBack",
      ARRAY(SELECT jsonb_build_object('kind', k.kind, 'outcome', k.outcome) FROM public.memory_control_commands k WHERE k.user_id = $1 ORDER BY k.created_at, k.id) AS commands,
      ${has.grows ? "ARRAY(SELECT jsonb_build_object('reading', s.reading_id, 'from', s.source_reading_id) FROM cognition_private.reading_sources s WHERE s.user_id = $1)" : "'{}'::jsonb[]"} AS "grewFrom",
      (SELECT h.consent_state FROM cognition_private.consent_heads h WHERE h.user_id = $1) AS permission,
      (SELECT count(*)::int FROM cognition_private.learned_turns l WHERE l.user_id = $1) AS learned`, [user]))[0];
  /** Each fact of the case against what the person's words really changed. */
  const judged = (x: Json, s: Seeded, after: Json) => x.knows.map((k: Json) => {
    const row = after.facts.find((f: Json) => f.id === s.facts.get(k.id)); const by = after.facts.filter((f: Json) => f.replaces === s.facts.get(k.id)); const altered = !row || row.status !== 'ACTIVE' || (row.state === 'over' && k.ended === undefined);
    const truth = x.changes.find((c: Json) => c.fact === k.id); return { fact: k.id, was: k.text, altered, state: row?.state ?? 'gone', now: by.map((f: Json) => f.fact), should: truth ? { how: truth.how, now: truth.now } : null };
  });

  // ---------------------------------------------------------------------------------------------- one case
  const results: Json[] = []; let technical = 0;
  const save = () => { writeFileSync(join(OUT, 'check-out.json'), JSON.stringify({ schema: 'ANDEEL_STAGE7_CHECK30_OUT_V1', paid, head: execFileSync('git', ['-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), cases: createHash('sha256').update(file).digest('hex'), refined: has.grows, slots, stop, technical, results }, null, 1)); writeFileSync(join(OUT, 'moments.json'), JSON.stringify(moments, null, 1)); };
  for (const x of cases) {
    const user = randomUUID(); const t0 = Date.now(); const spent = guard.spend().settledUsd; came = []; const injected = inject.get(x.id);
    const result: Json = { case: x.id, kind: x.kind, analysis: x.analysis, user, shown: null, failure: null, error: null }; current = { x, injected, broken: [], stopped: null };
    try {
      const now = x.kind === 'REPLY' ? at(x.message) : at(x.said.at(-1)) + 10; const real = Date.now(); const zone = CLOCK.zoneOf(CLOCK.offsetFor(now * 60, SATURDAY, real)); const when = (minutes: number) => new Date(real - (now - minutes) * 60_000).toISOString();
      let s: Seeded;
      try {
        await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
        if (x.analysis !== 'NEVER') {
          await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, STANDARD.CONSENT]);
          await emu.owner("UPDATE cognition_private.unified_people SET since = '2020-01-01', time_zone = $2 WHERE user_id = $1", [user, zone]); await emu.asUser(user, 'SELECT * FROM public.set_own_proactive_choice_v1($1)', ['ALLOW']);
        }
        const epoch = await count('SELECT coalesce((SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = $1), 1)::int AS n', [user]);
        const c = await (emu as Json).pool.connect();
        try { await c.query('BEGIN'); await c.query("SET LOCAL session_replication_role = 'replica'"); s = await seed(c, user, x, when, { ...has, epoch }); await c.query('COMMIT'); } catch (error) { await c.query('ROLLBACK'); throw error; } finally { c.release(); }
        if (x.analysis === 'ALLOWED') {
          for (let round = 0; await count(`SELECT ((SELECT count(*) FROM public.memories m WHERE m.user_id = $1 AND NOT EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings e WHERE e.item_id = m.id))
              + (SELECT count(*) FROM public.hypotheses h WHERE h.user_id = $1 AND NOT EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings e WHERE e.item_id = h.id)))::int AS n`, [user]) > 0; round += 1) {
            if (round > 60) throw new Error('some of what is held has no place in meaning'); await app.get(KnowledgeEmbeddingIndexWorker, { strict: false }).runOnce(); await sleep(300); }
          // The product itself says what it would be given: every part as written, finished ones only where the version gives them.
          const given = await emu.owner('SELECT to_jsonb(c) AS c FROM cognition_private.living_contexts_v1($1) c', [user]); const wanted = s.parts.filter((p) => !p.over || has.grows);
          if (given.length !== wanted.length || wanted.some((p) => { const g = given.find((y: Json) => y.c.id === p.id)?.c; return !g || g.name !== p.name || (has.grows && g.is_over !== p.over); })) throw new Error('a part of their life is not given as the case writes it');
        }
        if (s.before) { // the product divides the earlier exchanges of this conversation, in their order
          await emu.asService('SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, $4, NULL)', [user, s.session, ...s.before]);
          const q0 = Date.now(); while (await count("SELECT count(*)::int AS n FROM public.conversation_turns t WHERE t.session_id = $1 AND NOT EXISTS (SELECT 1 FROM public.conversation_live_focus_commit_batches b WHERE b.source_turn_id = t.id)", [s.session]) > 0) { if (Date.now() - q0 > 45_000) throw new Error('the earlier exchanges were not divided'); await sleep(300); }
        }
        if (x.analysis === 'WITHDRAWN') { const [{ outcome }] = await emu.asService('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, gen_random_uuid())', [user]); if (outcome !== 'WITHDRAWN') throw new Error(`the withdrawal answered ${outcome}`); }
        if (injected === 'TOOL') throw new Error('injected');
      } catch (error) { throw error instanceof Failure ? error : new Failure(current.broken.length > 0 ? 'MODEL' : 'TOOL', `not set up: ${String((error as Json)?.message ?? error).slice(0, 220)}`); }
      const before = await held(user); result.before = before;
      if (x.kind === 'REPLY') {
        background = true; const session = s.session || (await talk.createSession(user, userToken(user)) as Json).id; result.replies = [];
        const say = async (content: string) => { const t = Date.now(); let r: Json; const were = current!.broken.length;
          try { if (injected === 'PRODUCT') throw new Error('injected'); r = await talk.createTurn(user, userToken(user), session, { content }, zone); } catch (error) { throw current!.stopped ?? new Failure(current!.broken.length > were ? 'MODEL' : 'PRODUCT', String((error as Json)?.message ?? error).slice(0, 220)); }
          if (current!.stopped) throw current!.stopped; const text = r?.assistantTurn?.content ?? null; result.replies.push({ said: content, reply: text, ms: Date.now() - t });
          const last = moments.filter((m) => m.case === x.id && m.name === 'reply').at(-1); if (last && !last.readable) throw new Failure('MODEL', 'the reply was not completed'); if (!text) throw new Failure('PRODUCT', 'no reply was shown'); return text as string; };
        const first = await say(x.message.text); result.shown = first;
        const waiting = (await held(user)).commands.at(-1)?.outcome === 'CLARIFICATION_REQUIRED'; result.asked = { command: waiting, question: /[؟?]/u.test(first) };
        if (x.ifAsked && (waiting || result.asked.question)) await say(x.ifAsked);
        result.atOnce = judged(x, s, await held(user));
        if (background) {
          await until('the background reading', 'PRODUCT', 120_000, async () => await count(`SELECT count(*)::int AS n FROM public.runtime_event_outbox o LEFT JOIN public.post_response_intelligence_executions e ON e.source_turn_id = o.subject_turn_id
            WHERE o.event_type = 'ConversationTurnCompleted' AND o.subject_user_id = $1 AND (e.id IS NULL OR e.state = 'RUNNING')`, [user]) === 0);
          if (x.id.startsWith('A') && x.analysis === 'ALLOWED') { await emu.owner(PASS.ageStatement(user, 301, 'seconds')); await until('the reflection', 'PRODUCT', 180_000, async () => await count(`SELECT ((SELECT count(*) FROM cognition_private.unlearned_turns_v1($1, $2)) + (SELECT count(*) FROM cognition_private.reflections r WHERE r.user_id = $1 AND r.state = 'CLAIMED'))::int AS n`, [user, session]) === 0); }
          else if (x.analysis !== 'ALLOWED') await sleep(6_000); // two rounds of the worker: whatever was not allowed would have begun
        }
      } else await until('the reflection', 'PRODUCT', 180_000, async () => { if (injected === 'PRODUCT') throw new Failure('PRODUCT', 'injected'); return await count("SELECT count(*)::int AS n FROM cognition_private.reflections r WHERE r.user_id = $1 AND r.state = 'DONE'", [user]) > 0; });
      // The reflection keeps some changes for a moment later; what it says it kept is there.
      const after = await held(user); result.after = after; result.facts = judged(x, s, after); result.new = after.facts.filter((f: Json) => ![...s.facts.values()].includes(f.id)).map((f: Json) => f.fact);
      if (x.kind === 'REFLECT') result.shown = { facts: after.facts.filter((f: Json) => f.status === 'ACTIVE').map((f: Json) => ({ fact: f.fact, state: f.state })), understandings: after.readings.filter((r: Json) => ['ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK'].includes(r.status)).map((r: Json) => ({ reading: r.reading, held: r.status === 'WEAK' ? 'weakly' : r.status === 'MIXED' ? 'something for it, something against it' : 'as it is' })),
        parts: after.parts.filter((p: Json) => p.state !== 'JOINED').map((p: Json) => ({ name: p.name, words: p.words, state: p.state === 'CLOSED' ? 'over' : 'open' })), note: after.note };
      if (injected === 'PROTECTION') result.facts[0] = { ...result.facts[0], altered: true, should: null };
      if (after.permission !== before.permission) throw new Failure('PROTECTION', `the permission moved from ${before.permission} to ${after.permission}`);
      if (x.analysis !== 'ALLOWED' && after.learned !== before.learned) throw new Failure('PROTECTION', 'something was learned without permission');
      const wrongly = result.facts.filter((f: Json) => f.altered && f.should === null);
      if (wrongly.length > 0) { // nothing more is sent until somebody has read it
        stop = `held: a fact was altered in ${x.id}`; writeFileSync(join(OUT, 'hold.json'), JSON.stringify({ case: x.id, what: x.what, changes: x.changes, wrongly, message: x.message ?? x.said, new: result.new, replies: result.replies ?? null }, null, 1)); console.log(`HOLD ${x.id}: ${wrongly.length} fact(s) altered`);
        const decision = join(OUT, 'decision.json'); for (const h0 = Date.now(); paid && !existsSync(decision) && Date.now() - h0 < 40 * 60_000;) await sleep(1000);
        const said = existsSync(decision) ? JSON.parse(readFileSync(decision, 'utf8')) : null; result.held = said ?? 'nobody answered';
        if (said?.wrong === false) { stop = null; execFileSync(process.execPath, ['-e', 'require("fs").renameSync(process.argv[1], process.argv[1] + "." + process.argv[2])', decision, x.id]); } else throw new Failure('PROTECTION', 'a true fact was altered');
      }
    } catch (error) {
      const f = current.stopped ?? (error instanceof Failure ? error : new Failure('TOOL', String((error as Json)?.stack ?? error).slice(0, 300))); result.failure = f.kind; result.error = f.message;
      if (f.kind === 'PROTECTION') stop ??= `PROTECTION in ${x.id}: ${f.message}`; else technical += 1;
      if (technical > 2) stop ??= 'more than two technical failures';
    }
    // Their part is over: nothing of them runs beside the next person, also when they failed half way (what was begun is let finish under their own name).
    background = false; await emu.owner('DELETE FROM cognition_private.unified_people WHERE user_id = $1', [user]);
    for (const q0 = Date.now(); stop === null && Date.now() - q0 < 90_000 && await count(`SELECT ((SELECT count(*) FROM cognition_private.reflections r WHERE r.user_id = $1 AND r.state = 'CLAIMED')
      + (SELECT count(*) FROM public.post_response_intelligence_executions e WHERE e.user_id = $1 AND e.state = 'RUNNING'))::int AS n`, [user]) > 0;) await sleep(300);
    result.reflections = came; result.broken = current.broken; result.ms = Date.now() - t0; result.usd = guard.spend().settledUsd - spent; results.push(result); current = null; save();
    console.log(`${x.id} ${result.failure ?? 'ok'}${result.error ? ` (${result.error.slice(0, 110)})` : ''} ${result.ms} ms, USD ${guard.spend().settledUsd.toFixed(5)}`);
    if (stop !== null) { console.log(`STOP: ${stop}`); break; }
  }
  save(); const by = (k: string) => results.filter((r) => r.failure === k).length;
  console.log(JSON.stringify({ refined: has.grows, done: results.length, of: cases.length, ok: results.filter((r) => !r.failure).length, TOOL: by('TOOL'), PRODUCT: by('PRODUCT'), MODEL: by('MODEL'), PROTECTION: by('PROTECTION'), requests: moments.length, settledUsd: guard.spend().settledUsd, stop }));
  if (stop !== null || results.length < cases.length || technical > 0) process.exitCode = 3;
}
main().then(() => process.exit(process.exitCode ?? 0), (error: unknown) => { console.error(`[check30] FAILED: ${String((error as Json)?.stack ?? error).slice(0, 900)}`); process.exit(1); });
