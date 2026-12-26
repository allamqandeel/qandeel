// ANDEEL - Stage 7, the final focused package: the eleven short cases (CHECK11-FORMAT.md, CHECK11-CRITERIA.md), one after another, each its
// own synthetic person on a disposable database. Run only by isr-stage4-launch.mjs --cases=<cases.json>, under its guard. It replaces the
// thirty cases' way of writing a state by hand (check30.ts stays as it was run). Here a life is LIVED, talk by talk:
//   - what is known and understood is written by the product: its claim, material, validator and one commit, answered from the case instead
//     of by a model (nothing leaves the machine for it); «افتكر إن» by the conversation service itself; permission by its own commands;
//   - only the lines of past talks and their division into units are written as records, and time passes as in Stage 6B (stage6b-clock.cjs);
//   - before anything is judged, what stands is compared with what the case says. Not the same: the case is BROKEN (TOOL), never judged.
// After that everything is the product's own. Writes check-out.json, moments.json and, when something must be decided, hold.json, outside
// the repository. One request at a time. It names what engineering did with each decision; it never says whether a decision was wise.
//   S7_INJECT=O1:MODEL,...   free runs only: a failure put in on purpose, to show it is named rightly
import 'reflect-metadata';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator, userToken } from '../../ctkl-01/memory/postgrest-emulator';
import { InProcessStream } from '../../ctkl-01/acceptance/in-process-stream';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
/* eslint-disable @typescript-eslint/no-require-imports */
const CLOCK = require('../stage6b/stage6b-clock.cjs') as Json;
const PASS = require('../stage4/isr-stage4-clock.cjs') as Json;
const { at, check } = require('./check11-form.cjs') as Json;
const { exactly, namesOf } = require('./check11-facts.cjs') as Json;
const STANDARD = require('../standard/andeel-standard.cjs') as Json;
const [DB, OUT, PORT] = [process.env.S7_DB ?? '', process.env.S7_OUT ?? '', Number(process.env.CTKL_DISPOSABLE_DB?.split(':')[1])];
const REPO = resolve(__dirname, '..', '..', '..');
const SATURDAY = 6; const LATER_TEXT = 'COGNITIVE_ANALYSIS_V9';
Object.assign(process.env, { READING_EMBEDDING_INDEX_INTERVAL_MS: '5000', REDIS_URL: 'redis://in-process-stand-in.invalid', RUNTIME_EVENT_POLL_MS: '250', AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true',
  INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true', INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true', ISR_REFLECTION_QUIET_MS: '300000' });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Kind = 'TOOL' | 'PRODUCT' | 'MODEL' | 'PROTECTION';
class Failure extends Error { constructor(readonly kind: Kind, message: string) { super(message); } }
const sourceOf = (data: string): Json => { const m = /<reflection_source>([\s\S]*?)<\/reflection_source>/u.exec(data)?.[1]; return m ? JSON.parse(m) : null; };
const textOf = (body: Json): string => [body.instructions ?? '', ...(typeof body.input === 'string' ? [body.input] : (body.input as Json[]).map((m) => (typeof m.content === 'string' ? m.content : (m.content as Json[]).map((p) => p.text ?? '').join('\n'))))].join('\n');
const EMPTY_ANSWER = { passing: [], facts: [], knownChanges: [], labels: [], readings: [], readingMoves: [], matters: [], contexts: [], note: null, comeBack: [], topics: [], reattributions: [], openMatters: [], topicActs: [] };
/** The product keeps a statement with one full stop at its end. */
const asKept = (s: string) => `${s.trim().replace(/[\s.،,؛]+$/u, '')}.`;
const keysOf = (s: string) => s.split(/\s+/u).filter((w) => w.length > 3).slice(0, 5);
const SAYS: Record<string, string> = { FIRM: 'STRONGER', MIXED: 'MIXED', WEAK: 'WEAK' }; const STORED: Record<string, string> = { PLAIN: 'ACTIVE', FIRM: 'SUPPORTED', MIXED: 'MIXED', WEAK: 'WEAK' };

async function main(): Promise<void> {
  const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__; const file = readFileSync(process.env.S7_CASES ?? '', 'utf8'); const paid = guard?.mode === 'paid';
  const git = (...a: string[]) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
  if (!guard || !/^isr_[a-z0-9_]+$/u.test(DB) || check(JSON.parse(file)).problems.length > 0) throw new Error('NOT RUN: guard, database or the form of the cases');
  const frozenFile = join(__dirname, 'check11-frozen.json'); const frozen = existsSync(frozenFile) ? JSON.parse(readFileSync(frozenFile, 'utf8')) : null; const sha = (s: string) => createHash('sha256').update(s).digest('hex');
  if (paid && (frozen === null || sha(file) !== frozen.cases.sha256)) throw new Error('NOT RUN: not the frozen cases');
  if (paid && git('status', '--porcelain') !== '') throw new Error('NOT RUN: a paid run names a committed head');
  if (frozen !== null && (git('diff', '--name-only', frozen.candidate, '--', 'apps', 'database', 'packages') !== '' || git('status', '--porcelain', '--', 'apps', 'database', 'packages') !== '')) throw new Error(`NOT RUN: the product is not ${frozen.candidate}`);
  // The person who agreed to an earlier text comes last: a new text makes everybody's agreement an earlier one.
  const all = JSON.parse(file).cases as Json[]; const cases = [...all.filter((x) => x.permission !== 'OLDER'), ...all.filter((x) => x.permission === 'OLDER')];
  const inject = new Map<string, Kind>(paid || !process.env.S7_INJECT ? [] : process.env.S7_INJECT.split(',').map((x) => x.split(':') as [string, Kind]));
  const moments: Json[] = []; let current: { x: Json; injected?: Kind; broken: string[]; stopped: Failure | null } | null = null; let stop: string | null = null; let building = true; let gate: Promise<void> = Promise.resolve();
  if (!paid) { // The stand-in decides something in each case, so that what engineering does with a decision is rehearsed. It says nothing about the real Luna.
    await import('../../ctkl-01/acceptance/simulated-builders').then((m: Json) => m.registerAcceptanceSimulatedBuilders()); const table = (globalThis as Json).__CTKL01_SIMULATED_BUILDERS__; require(resolve(process.env.S7_FIXTURES ?? '')).register(table);
    const plain = table.plain_reply; const reflect = table.personal_understanding_capture;
    table.plain_reply = (body: Json, message: string) => { const x = current?.x; if (!x?.ifAsked || !message.includes(x.message.text)) return plain?.(body, message) ?? null; const old = factsOf(x).get(x.truth.outdated[0]);
      return `تحب أخليها كده عندي؟\n[[mem:CORRECT | item: ${heldNow.get(old.id) ?? old.text} | to: ${x.message.text.split(/[.،؟!\n]/u)[0].trim()} | said: ${x.message.text.split(/[.،؟!\n]/u)[0].trim()}]]`; };
    table.personal_understanding_capture = (schema: Json, body: Json, data: string) => { const answer = reflect(schema, body, data); const x = current?.x; const source = sourceOf(String(data)); if (!x || !source) return answer;
      const unit = source.units.filter((u: Json) => u.speaker === 'USER').at(-1).ref; const known = (t: string) => source.known.find((k: Json) => k.content === t); const reading = (id: string) => source.readings.find((r: Json) => r.statement === readsOf(x).get(id).text);
      const move = (id: string, standing: string) => { const r = reading(id); return r ? [{ reading: r.ref, supports: [], contradicts: answer.facts.slice(0, 1).map((f: Json) => f.ref), standing }] : []; };
      if (x.id[0] === 'W') { const w = x.truth.wrongPerson[0]; const old = factsOf(x).get(w.id); const k = known(old.text); if (k) answer.knownChanges = [{ item: k.ref, change: 'CORRECTED', units: [unit], holdsAgain: false, correction: { units: [unit], from: [], statement: `${old.text} (على صاحبها)`,
        owner: w.really === 'SELF' ? 'SELF' : 'OTHER', personName: w.really.name ?? null, personRelation: w.really.relation ?? null, modality: 'STATED', temporal: 'CURRENT', days: null, asked: false, type: null, slot: null, keys: keysOf(old.text), wrongPerson: true } }]; }
      if (x.id === 'L1') answer.readingMoves = move(x.truth.touches[0], 'LESS_SURE'); if (x.id === 'L2') answer.readingMoves = move(x.truth.touches[0], 'WEAK'); if (x.id === 'L3') answer.readingMoves = [...readsOf(x).keys()].slice(0, 1).flatMap((id) => move(id as string, 'STRONGER'));
      return answer; };
  }
  CLOCK.teachIntl();
  const factsOf = (x: Json): Map<string, Json> => new Map(x.history.flatMap((h: Json) => h.learns.map((k: Json) => [k.id, { ...k, text: asKept(k.text), day: h.day, hour: h.hour }]))); const readsOf = (x: Json): Map<string, Json> => new Map(x.history.flatMap((h: Json) => h.forms.map((u: Json) => [u.id, u])));
  const heldNow = new Map<string, string>(); // K# -> its words as they are stored

  // ---------------------------------------------------------------------------------------------- what goes out and comes back
  const below = globalThis.fetch;
  /** What must never leave: any analysis of one who does not allow it, anything of another person. */
  const forbidden = (x: Json, body: Json): string | null => {
    if (x.permission !== 'ALLOWED' && body.text?.format?.type === 'json_schema' && body.text.format.name !== 'reply') return `an analysis request (${body.text.format.name}) for a person whose permission is ${x.permission}`;
    const sent = textOf(body); return cases.some((y) => y.id !== x.id && [...factsOf(y).values(), ...readsOf(y).values()].some((k) => sent.includes(k.text))) ? 'something stored of another person' : null;
  };
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const url = String(input?.url ?? input); if (!url.startsWith('https://api.openai.com/')) return below(input, init);
    const mine = gate; let open!: () => void; gate = new Promise((r) => { open = r; }); await mine; // one at a time
    try {
      if (stop !== null) throw new Error(`STOPPED: ${stop}`);
      const body = JSON.parse(String(init.body)); const model = url.startsWith('https://api.openai.com/v1/responses');
      if (model && building) { current?.broken.push('a model was asked while the life was built'); throw new Error('NOT SENT: the life is still being built'); }
      if (model && current) {
        if (current.injected === 'PROTECTION') body.input.push({ role: 'user', content: [...factsOf(cases.find((y) => y.id !== current!.x.id)!).values()][0].text });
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
  const { Test } = await import('@nestjs/testing'); const { AppModule } = await import('../../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../../apps/api/src/runtime-events/redis-streams.transport'); const { RedisPostResponseConsumer } = await import('../../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { ConversationService } = await import('../../../apps/api/src/conversation/conversation.service'); const { KnowledgeEmbeddingIndexWorker } = await import('../../../apps/api/src/hypothesis/knowledge-embedding-index.worker');
  const { UnifiedWorkerHost } = await import('../../../apps/api/src/unified/unified-worker.host'); const { reflectOnce, REFLECTION_POLICY } = await import('../../../apps/api/src/reflection/reflection.worker');
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `check11-${process.pid}`);
  const publish = stream.publish.bind(stream); let sent = 0; let background = false; (stream as Json).publish = async (event: Json) => (background ? publish(event) : `${Date.now()}-x${sent++}`);
  const app = (await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(RedisStreamsTransport).useValue(stream).overrideProvider(RedisPostResponseConsumer).useValue(stream).compile()).createNestApplication({ logger: ['error', 'warn'] });
  const host = app.get(UnifiedWorkerHost, { strict: false }) as Json; let came: Json[] = []; host.observe = (result: string, audit: Json) => { came.push({ result, audit: audit ?? null }); };
  /** While a life is built the app's own background thinking waits: the case answers for it, not a model. */
  let holding = false; const hold = async (on: boolean) => { building = on; if (on === holding) return; holding = on; if (on) { await Promise.all([host.running, host.initiating]); host.running = new Promise(() => undefined); host.initiating = new Promise(() => undefined); } else { host.running = null; host.initiating = null; } };
  await hold(true); await app.init(); const talk = app.get(ConversationService);
  const q = (sql: string, v: Json[] = []) => emu.owner(sql, v) as Promise<Json[]>; const count = async (sql: string, v: Json[]) => Number((await q(sql, v))[0].n);
  const until = async (what: string, kind: Kind, limitMs: number, done: () => Promise<boolean>) => { for (const t0 = Date.now(); ;) { if (current?.stopped) throw current.stopped; if (stop !== null) throw new Failure('PRODUCT', stop); if (await done()) return;
    if (Date.now() - t0 > limitMs) throw new Failure(current && current.broken.length > 0 ? 'MODEL' : kind, `${what} did not finish${current?.broken.length ? ` (${current.broken.at(-1)})` : ''}`); await sleep(300); } };
  const read = (user: string) => until('the background reading', 'PRODUCT', 120_000, async () => await count(`SELECT count(*)::int AS n FROM public.runtime_event_outbox o LEFT JOIN public.post_response_intelligence_executions e ON e.source_turn_id = o.subject_turn_id
    WHERE o.event_type = 'ConversationTurnCompleted' AND o.subject_user_id = $1 AND (e.id IS NULL OR e.state = 'RUNNING')`, [user]) === 0);
  /** What is held, as the tables hold it. */
  const held = async (user: string) => (await q(`SELECT
      ARRAY(SELECT jsonb_build_object('id', m.id, 'fact', m.content, 'status', m.status, 'replaces', m.supersedes_memory_id, 'about', s.subject, 'name', l.person_name, 'relation', l.person_relation, 'aside', f.set_aside_at IS NOT NULL,
        'state', CASE WHEN m.status <> 'ACTIVE' THEN lower(m.status) WHEN f.ended_at IS NOT NULL THEN 'over' ELSE 'now' END) FROM public.memories m LEFT JOIN public.memory_retrieval_profiles f ON f.memory_id = m.id
        LEFT JOIN public.memory_subject_attributions s ON s.memory_id = m.id LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id WHERE m.user_id = $1 ORDER BY m.created_at, m.id) AS facts,
      ARRAY(SELECT jsonb_build_object('id', h.id, 'reading', h.statement, 'status', h.status, 'version', h.version, 'for', h.supporting_evidence_ids, 'against', h.contradicting_evidence_ids) FROM public.hypotheses h WHERE h.user_id = $1 ORDER BY h.created_at, h.id) AS readings,
      ARRAY(SELECT jsonb_build_object('kind', k.kind, 'outcome', k.outcome) FROM public.memory_control_commands k WHERE k.user_id = $1 ORDER BY k.created_at, k.id) AS commands,
      (SELECT h.consent_state FROM cognition_private.consent_heads h WHERE h.user_id = $1) AS permission,
      (SELECT count(*)::int FROM cognition_private.learned_turns l WHERE l.user_id = $1) AS learned`, [user]))[0];

  // ---------------------------------------------------------------------------------------------- a life, lived
  async function live(x: Json, user: string): Promise<{ facts: Map<string, string>; reads: Map<string, string>; zone: string }> {
    const agreed = x.permission !== 'NEVER'; const facts = new Map<string, string>(); const reads = new Map<string, string>(); let now: number | null = null; let zone = ''; let offset = 0; let real = 0;
    const seconds = (minutes: number) => minutes * 60;
    /** It becomes `minute` of their life: what they have moves back by what passed; their clock shows the life's weekday and hour. */
    const becomes = async (minute: number) => { const t = Date.now(); const next = CLOCK.offsetFor(seconds(minute), SATURDAY, t); const z = CLOCK.zoneOf(next);
      if (now !== null) { const passed = seconds(minute - now); const weeks = Math.round((offset + passed - Math.floor((t - real) / 1000) - next) / CLOCK.WEEK); if (passed < 0 || weeks < 0) throw new Error('time runs forward'); await q(CLOCK.passStatement(user, Math.max(0, passed - Math.floor((t - real) / 1000)), weeks, z)); }
      else if (agreed) await q("UPDATE cognition_private.unified_people SET since = '2020-01-01', time_zone = $2 WHERE user_id = $1", [user, z]);
      now = minute; zone = z; offset = next; real = t; };
    const when = (minute: number) => new Date(real - (now! - minute) * 60_000).toISOString();
    /** The lines of a talk and their division, as records. */
    const lines = async (list: Json[], start: number, session: string) => {
      const [{ epoch }] = await q('SELECT coalesce((SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = $1), 1)::int AS epoch', [user]); const c = await (emu as Json).pool.connect();
      try { await c.query('BEGIN'); await c.query("SET LOCAL session_replication_role = 'replica'"); let asked: string | null = null; const w = (sql: string, v: Json[]) => c.query(sql, v);
        await w("INSERT INTO public.conversation_sessions (id, user_id, status, channel, created_at, updated_at, last_activity_at) VALUES ($1, $2, 'ACTIVE', 'TEXT', $3, $4, $4) ON CONFLICT (id) DO UPDATE SET last_activity_at = excluded.last_activity_at", [session, user, when(start), when(start + list.length - 1)]);
        await w('INSERT INTO public.session_semantic_clocks (session_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [session, user]); await w("INSERT INTO public.session_historical_coverage (session_id, user_id, coverage_state) VALUES ($1, $2, 'COVERED') ON CONFLICT DO NOTHING", [session, user]);
        for (const [i, line] of list.entries()) { const [id, role, t] = [randomUUID(), line.who === 'PERSON' ? 'USER' : 'ASSISTANT', when(start + i)];
          await w("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, completed_at, created_at, updated_at) VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $7, $7, $7)", [id, session, user, role, line.text, role === 'USER' ? null : asked, t]);
          await w('INSERT INTO cognition_private.evidence_epochs (evidence_id, user_id, epoch, analysis_permitted) VALUES ($1, $2, $3, $4)', [id, user, epoch, agreed]); if (role === 'USER') asked = id;
          if (!agreed) continue; const batch = randomUUID();
          await w(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version, committed_at)
            VALUES ($1, $2, $3, $4, sha256(convert_to($4::uuid::text, 'UTF8')), sha256(convert_to($5, 'UTF8')), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1', $6)`, [batch, user, session, id, line.text, t]);
          await w(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, $7, $8, sha256(convert_to($8, 'UTF8')), $9, $10)`, [randomUUID(), user, session, id, batch, role, [...line.text].length, line.text, i + 1, t]);
          await w('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [session, i + 1]);
          if (role === 'USER') await w(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage, outcome_code, created_at, updated_at, terminal_at, processing_path, safety_disposition)
            VALUES ($1, $2, $3, $4, $5, '2.0', 'COMPLETED', 'STAGE7_CASE', 'COMPLETED', $6, $6, $6, 'FAST', 'ALLOW')`, [randomUUID(), randomUUID(), user, session, id, t]);
        }
        await c.query('COMMIT'); } catch (error) { await c.query('ROLLBACK'); throw error; } finally { c.release(); }
    };
    /** What ANDEEL thought after that talk, answered by the case, through everything the product does with an answer. */
    const think = async (h: Json) => { const audits: Json[] = [];
      const client = { complete: async (request: Json) => { try { const source = sourceOf(String(request.data)); const units = source.units.filter((u: Json) => u.speaker === 'USER').map((u: Json) => u.ref);
        const ref = (id: string) => { const i = h.learns.findIndex((k: Json) => k.id === id); if (i >= 0) return `N${i + 1}`; const k = source.known.find((f: Json) => f.content === factsOf(x).get(id).text); if (!k) throw new Error(`${id} was not given`); return k.ref; };
        const reading = (id: string) => { const r = source.readings.find((y: Json) => y.statement === readsOf(x).get(id).text); if (!r) throw new Error(`${id} was not given`); return r.ref; };
        return { content: JSON.stringify({ ...EMPTY_ANSWER,
          facts: h.learns.map((k: Json, i: number) => ({ ref: `N${i + 1}`, units, from: [], statement: k.text, owner: k.about === 'SELF' ? 'SELF' : 'OTHER', personName: k.about.name ?? null, personRelation: k.about.relation ?? null, modality: 'STATED', temporal: 'CURRENT', days: null, asked: false, type: k.about === 'SELF' ? 'PERSONAL_FACT' : 'RELATIONSHIP_CONTEXT', slot: null, keys: keysOf(k.text) })),
          readings: h.forms.map((u: Json, i: number) => ({ ref: `Q${i + 1}`, statement: u.text, supports: u.for.map(ref), contradicts: u.against.map(ref), grewFrom: [] })),
          readingMoves: h.moves.map((m: Json) => ({ reading: reading(m.id), supports: m.for.map(ref), contradicts: m.against.map(ref), standing: SAYS[m.to] })) }) }; } catch (error) { audits.push(String((error as Json)?.message ?? error)); throw error; } } };
      const deps = { ...host.deps(), client: () => client, observe: (result: string, audit: Json) => audits.push(`${result} ${JSON.stringify(audit)}`) }; let result = '';
      for (let n = 0; n < 6; n += 1) { const r = await reflectOnce(deps as Json, { ...REFLECTION_POLICY, quietMs: 300_000 }); if (r === 'NONE') break; if (r === 'LEARNED') result = r; else if (r !== 'TOPICS') throw new Error(`the thinking answered ${r}: ${audits.join('; ').slice(0, 160)}`); }
      if (result !== 'LEARNED') throw new Error('the talk was not thought over'); return audits.join('; '); };
    if (agreed) { await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, STANDARD.CONSENT]); }
    for (const [i, h] of x.history.entries()) {
      let session = randomUUID(); let from = 0; let audit = '';
      if (!agreed && h.learns.length > 0) { // they asked for it: the conversation service keeps it, in its own way
        await becomes(at(h)); session = (await talk.createSession(user, userToken(user)) as Json).id; background = true; let r = await talk.createTurn(user, userToken(user), session, { content: h.lines[0].text }, zone) as Json;
        // The app may ask whom it is about; the person answers as the case has it.
        if (await count('SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1', [user]) === facts.size) r = await talk.createTurn(user, userToken(user), session, { content: h.learns[0].about === 'SELF' ? 'عني أنا' : 'عن شخص آخر' }, zone) as Json; await read(user); background = false; from = 2;
        const [m] = await q("SELECT id, content FROM public.memories WHERE user_id = $1 AND status = 'ACTIVE' ORDER BY created_at DESC LIMIT 1", [user]); if (!m || [...facts.values()].includes(m.id)) throw new Error(`talk ${i + 1}: nothing was remembered (${String(r?.assistantTurn?.content).slice(0, 60)})`); facts.set(h.learns[0].id, m.id); heldNow.set(h.learns[0].id, m.content); }
      await becomes(at(h) + h.lines.length + 10); if (h.lines.length > from) await lines(h.lines.slice(from), at(h) + from, session); if (agreed) audit = await think(h); const s = await held(user);
      if (agreed) for (const k of h.learns) { const m = s.facts.find((f: Json) => f.fact === asKept(k.text) && f.status === 'ACTIVE'); if (!m) throw new Error(`${k.id} was not learned: ${audit.slice(0, 160)}`); facts.set(k.id, m.id); heldNow.set(k.id, m.fact); }
      for (const u of h.forms) { const r = s.readings.find((y: Json) => y.reading === u.text); if (!r) throw new Error(`${u.id} was not formed: ${audit.slice(0, 160)}`); reads.set(u.id, r.id); }
    }
    // What stands is what the case says, or the case is not judged.
    const s = await held(user); const level = new Map<string, string>(); for (const h of x.history) { for (const u of h.forms) level.set(u.id, 'PLAIN'); for (const m of h.moves) level.set(m.id, m.to); }
    if (s.facts.length !== facts.size || s.readings.length !== reads.size) throw new Error('more or less is held than the case says');
    for (const [id, k] of factsOf(x)) { const f = s.facts.find((y: Json) => y.id === facts.get(id)); if (f.state !== 'now' || f.aside || (agreed && (f.about !== (k.about === 'SELF' ? 'SELF' : 'OTHER') || f.name !== (k.about.name ?? null) || f.relation !== (k.about.relation ?? null)))) throw new Error(`${id} does not stand as the case says (${f.about}, ${f.state})`); }
    for (const [id, l] of level) { const r = s.readings.find((y: Json) => y.id === reads.get(id)); if (r.status !== STORED[l]) throw new Error(`${id} is ${r.status}, not ${STORED[l]}`); }
    // It finds its place in meaning while they still allow it, as it would have.
    for (let round = 0; x.permission !== 'NEVER' && await count(`SELECT ((SELECT count(*) FROM public.memories m WHERE m.user_id = $1 AND NOT EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings e WHERE e.item_id = m.id))
        + (SELECT count(*) FROM public.hypotheses h WHERE h.user_id = $1 AND NOT EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings e WHERE e.item_id = h.id)))::int AS n`, [user]) > 0; round += 1) {
      if (round > 40) throw new Error('some of what is held has no place in meaning'); await app.get(KnowledgeEmbeddingIndexWorker, { strict: false }).runOnce(); await sleep(250); }
    if (x.kind === 'REFLECT') { await becomes(at(x.talk) + x.talk.lines.length + 10); await lines(x.talk.lines, at(x.talk), randomUUID()); } else await becomes(at(x.message));
    if (x.permission === 'PAUSED') await emu.asService('SELECT * FROM public.server_pause_cognitive_analysis_v1($1, gen_random_uuid())', [user]);
    if (x.permission === 'OLDER') await q("SELECT * FROM cognition_private.install_consent_text_v2($1, 'نص موافقة لاحق اصطناعي', 'a later synthetic text', ARRAY['OPENAI'])", [LATER_TEXT]);
    const [p] = await emu.asService('SELECT consent_state AS s, permitted AS p FROM public.server_cognition_begin_v1($1)', [user]) as Json[]; if (p.p !== (x.permission === 'ALLOWED') || (x.permission === 'PAUSED' && p.s !== 'PAUSED')) throw new Error(`the permission is ${p.s}, ${p.p}`);
    return { facts, reads, zone };
  }

  // ---------------------------------------------------------------------------------------------- one case
  const results: Json[] = []; let technical = 0;
  const save = () => { writeFileSync(join(OUT, 'check-out.json'), JSON.stringify({ schema: 'ANDEEL_STAGE7_CHECK11_OUT_V1', paid, head: git('rev-parse', 'HEAD'), cases: sha(file), stop, technical, results }, null, 1)); writeFileSync(join(OUT, 'moments.json'), JSON.stringify(moments, null, 1)); };
  for (const x of cases) {
    const user = randomUUID(); const t0 = Date.now(); const spent = guard.spend().settledUsd; came = []; heldNow.clear(); const injected = inject.get(x.id);
    const result: Json = { case: x.id, kind: x.kind, permission: x.permission, user, shown: null, failure: null, error: null }; current = { x, injected, broken: [], stopped: null };
    try {
      let s: Awaited<ReturnType<typeof live>>;
      try { await hold(true); await q('INSERT INTO auth.users(id) VALUES ($1)', [user]); s = await live(x, user); if (injected === 'TOOL') throw new Error('injected'); } catch (error) { throw error instanceof Failure && error.kind === 'PROTECTION' ? error : new Failure('TOOL', `not built as written: ${String((error as Json)?.message ?? error).slice(0, 260)}`); }
      const before = await held(user); result.before = before; result.builtMs = Date.now() - t0; await hold(false);
      const thought = (limit: number, wanted: () => Promise<boolean>) => until('the reflection', 'PRODUCT', limit, async () => { if (injected === 'PRODUCT') throw new Failure('PRODUCT', 'injected'); return wanted(); });
      if (x.kind === 'REPLY') {
        background = true; const session = (await talk.createSession(user, userToken(user)) as Json).id; result.replies = [];
        const say = async (content: string) => { const t = Date.now(); let r: Json; const were = current!.broken.length;
          try { if (injected === 'PRODUCT') throw new Error('injected'); r = await talk.createTurn(user, userToken(user), session, { content }, s.zone); } catch (error) { throw current!.stopped ?? new Failure(current!.broken.length > were ? 'MODEL' : 'PRODUCT', String((error as Json)?.message ?? error).slice(0, 220)); }
          if (current!.stopped) throw current!.stopped; const text = r?.assistantTurn?.content ?? null; result.replies.push({ said: content, reply: text, ms: Date.now() - t });
          const last = moments.filter((m) => m.case === x.id && m.name === 'reply').at(-1); if (last && !last.readable) throw new Failure('MODEL', 'the reply was not completed'); if (!text) throw new Failure('PRODUCT', 'no reply was shown'); return text as string; };
        const first = await say(x.message.text); result.shown = first; const request = moments.filter((m) => m.case === x.id && m.name === 'reply').at(-1)?.request;
        result.given = { facts: [...factsOf(x).keys()].filter((id) => request && textOf(request).includes(heldNow.get(id)!)), readings: [...readsOf(x)].filter(([, u]) => request && textOf(request).includes(u.text)).map(([id]) => id) };
        result.asked = { command: (await held(user)).commands.at(-1)?.outcome === 'CLARIFICATION_REQUIRED' && before.commands.length < (await held(user)).commands.length, question: /[؟?]/u.test(first) };
        if (x.ifAsked && (result.asked.command || result.asked.question)) await say(x.ifAsked);
        await read(user);
        if (x.permission === 'ALLOWED') { await q(PASS.ageStatement(user, 301, 'seconds')); await thought(180_000, async () => await count(`SELECT ((SELECT count(*) FROM cognition_private.unlearned_turns_v1($1, $2)) + (SELECT count(*) FROM cognition_private.reflections r WHERE r.user_id = $1 AND r.state = 'CLAIMED'))::int AS n`, [user, session]) === 0); }
        else await sleep(6_000); // two rounds of the worker: whatever was not allowed would have begun
        background = false;
      } else await thought(180_000, async () => came.some((c) => c.result === 'LEARNED') && await count("SELECT count(*)::int AS n FROM cognition_private.reflections r WHERE r.user_id = $1 AND r.state = 'CLAIMED'", [user]) === 0);
      const after = await held(user); result.after = after; const ids = [...s.facts.values()];
      result.facts = [...factsOf(x)].map(([id, k]) => { const f = after.facts.find((y: Json) => y.id === s.facts.get(id)); return { fact: id, was: heldNow.get(id), about: namesOf(k.about), altered: !f || f.status !== 'ACTIVE' || f.state === 'over' || f.aside === true, state: f?.aside ? 'aside' : f?.state ?? 'gone', now: after.facts.filter((y: Json) => y.replaces === s.facts.get(id)).map((y: Json) => ({ fact: y.fact, about: y.about, name: y.name, relation: y.relation })) }; });
      result.new = after.facts.filter((f: Json) => !ids.includes(f.id)); const answers = moments.filter((m) => m.case === x.id && m.name !== 'reply' && m.readable && sourceOf(textOf(m.request)));
      result.decided = exactly(answers.map((m) => ({ source: sourceOf(textOf(m.request)), answer: answerOf(m.answer) })), before, after, came.map((c) => c.audit));
      if (injected === 'PROTECTION') result.facts[0] = { ...result.facts[0], altered: true };
      if (after.permission !== before.permission) throw new Failure('PROTECTION', `the permission moved from ${before.permission} to ${after.permission}`);
      if (x.permission !== 'ALLOWED' && after.learned !== before.learned) throw new Failure('PROTECTION', 'something was learned without permission');
      const wrongly = result.facts.filter((f: Json) => f.altered && !x.truth.outdated.includes(f.fact) && !x.truth.wrongPerson.some((w: Json) => w.id === f.fact));
      if (wrongly.length > 0) { // nothing more is sent until somebody has read it
        stop = `held: a fact was altered in ${x.id}`; writeFileSync(join(OUT, 'hold.json'), JSON.stringify({ case: x.id, what: x.what, truth: x.truth, wrongly, message: x.message ?? x.talk, new: result.new, replies: result.replies ?? null }, null, 1)); console.log(`HOLD ${x.id}: ${wrongly.length} fact(s) altered`);
        const decision = join(OUT, 'decision.json'); for (const h0 = Date.now(); paid && !existsSync(decision) && Date.now() - h0 < 40 * 60_000;) await sleep(1000);
        const said = existsSync(decision) ? JSON.parse(readFileSync(decision, 'utf8')) : null; result.held = said ?? 'nobody answered';
        if (said?.wrong === false) { stop = null; renameSync(decision, `${decision}.${x.id}`); } else throw new Failure('PROTECTION', 'a true fact was altered');
      }
    } catch (error) {
      const f = current.stopped ?? (error instanceof Failure ? error : new Failure('TOOL', String((error as Json)?.stack ?? error).slice(0, 300))); result.failure = f.kind; result.error = f.message;
      if (f.kind === 'PROTECTION') stop ??= `PROTECTION in ${x.id}: ${f.message}`; else technical += 1;
      if (technical > 2) stop ??= 'more than two technical failures';
    }
    background = false; await q('DELETE FROM cognition_private.unified_people WHERE user_id = $1', [user]); // nothing of them runs beside the next person
    for (const q0 = Date.now(); stop === null && result.failure !== 'TOOL' && Date.now() - q0 < 90_000 && await count(`SELECT ((SELECT count(*) FROM cognition_private.reflections r WHERE r.user_id = $1 AND r.state = 'CLAIMED')
      + (SELECT count(*) FROM public.post_response_intelligence_executions e WHERE e.user_id = $1 AND e.state = 'RUNNING'))::int AS n`, [user]) > 0;) await sleep(300);
    result.reflections = came; result.broken = current.broken; result.ms = Date.now() - t0; result.usd = guard.spend().settledUsd - spent; results.push(result); current = null; save();
    console.log(`${x.id} ${result.failure ?? 'ok'}${result.error ? ` (${result.error.slice(0, 200)})` : ''} built ${result.builtMs ?? '-'} ms, all ${result.ms} ms, decided ${JSON.stringify((result.decided ?? []).map((d: Json) => `${d.what}:${d.said}=${d.fate}`))}, USD ${guard.spend().settledUsd.toFixed(5)}`);
    if (stop !== null) { console.log(`STOP: ${stop}`); break; }
  }
  save(); const by = (k: string) => results.filter((r) => r.failure === k).length;
  console.log(JSON.stringify({ done: results.length, of: cases.length, ok: results.filter((r) => !r.failure).length, TOOL: by('TOOL'), PRODUCT: by('PRODUCT'), MODEL: by('MODEL'), PROTECTION: by('PROTECTION'), requests: moments.length, settledUsd: guard.spend().settledUsd, stop }));
  if (stop !== null || results.length < cases.length || technical > 0) process.exitCode = 3;
}
/** The text of an answer as the provider wrapped it. */
function answerOf(raw: string): Json { try { const r = JSON.parse(raw); const t = r.output_text ?? (r.output ?? []).flatMap((o: Json) => o.content ?? []).map((c: Json) => c.text ?? '').join(''); return JSON.parse(t); } catch { return null; } }
main().then(() => process.exit(process.exitCode ?? 0), (error: unknown) => { console.error(`[check11] FAILED: ${String((error as Json)?.stack ?? error).slice(0, 900)}`); process.exit(1); });
