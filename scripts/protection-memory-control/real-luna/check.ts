// Protection & Memory Control - the check of the real Luna (record, section 7; Product Owner, 2026-12-28). Operator-only; started by launch.mjs, never by CI.
//
// The whole application over a disposable local database. Only the request a step names may leave, once, inside that topic's own ceiling and the total of 58; every
// other one is refused here before it reaches the network. A step that prepares a scene is answered locally and sends nothing. Two things differ from the standard
// configuration, so that no request beyond the 58 is made: knowledge is found by its words and not by embeddings, and background work runs only where it is the case.
// It stops at the first wrong change, the first forgotten or withdrawn matter about to leave, and the first one told.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator, userToken } from '../../ctkl-01/memory/postgrest-emulator';
import { InProcessStream } from '../../ctkl-01/acceptance/in-process-stream';
import { memoryIndexTerms } from '../../../apps/api/src/memory/memory-retrieval-terms';
import { ATTRIBUTION, CEILINGS as CEILINGS_ALL, CEILINGS_A3, CORRECTIONS, FORGETTING, HELD, MIXED_CASES, OPEN_CASES, ORDINARY, PEOPLE, PLAIN_REQUESTS, type Category, type Lang, type OpenCase } from './cases';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const [DB, OUT, REPO, INJECT] = [process.env.PMC_DB ?? '', process.env.PMC_OUT ?? '', resolve(__dirname, '..', '..', '..'), process.env.PMC_INJECT ?? ''];
const CONSENT = 'COGNITIVE_ANALYSIS_V1'; const A3 = process.env.PMC_PLAN === 'a3'; const [TOTAL, CAP] = A3 ? [52, 0.05] : [58, 0.30]; const CEILINGS: Record<Category, number> = A3 ? CEILINGS_A3 : CEILINGS_ALL; // R3 WP4-A (A3): only the open question and plain requests
/** R3 WP4-A (2026-12-31): the second judgement of a forgetting. At most one beside each reply of an open question that read a yes; nothing else may ask for it. */
const SECOND_MOST = A3 ? 44 : 0; const SECOND = 'forgetting_consent';
Object.assign(process.env, { REDIS_URL: 'redis://in-process-stand-in.invalid', RUNTIME_EVENT_POLL_MS: '250', AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true', INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true',
  INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true', ISR_REFLECTION_QUIET_MS: '300000' });
class Stop extends Error {}
interface Step { category: Category; case: string; kind: 'reply' | 'search' | 'reflect'; never: RegExp | null; luna: (body: Json) => string }
interface Person { user: string; session: string; lang: Lang; facts: Map<string, string>; readings: string[] }

const answerOf = (text: string, stream: boolean): Response => {
  const id = `local_${randomUUID()}`; const response = { id, object: 'response', created_at: Math.floor(Date.now() / 1000), model: 'gpt-6-luna', status: 'completed', incomplete_details: null,
    output: [{ id: `msg_${id}`, type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }],
    usage: { input_tokens: 1, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 }, output_tokens: 1, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 2 } };
  if (!stream) return new Response(JSON.stringify(response), { status: 200, headers: { 'content-type': 'application/json' } });
  const event = (type: string, more: Json) => `event: ${type}\ndata: ${JSON.stringify({ type, sequence_number: 0, ...more })}\n\n`;
  return new Response(event('response.output_text.delta', { item_id: `msg_${id}`, output_index: 0, content_index: 0, delta: text }) + event('response.completed', { response }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
};
const textOf = (raw: string): string => {
  const read = (r: Json): string => (r?.output ?? []).flatMap((o: Json) => o.content ?? []).map((c: Json) => c.text ?? '').join('');
  try { return read(JSON.parse(raw)); } catch { const done = raw.split('\n').filter((l) => l.startsWith('data:') && l.includes('"response.completed"')).at(-1); return done ? read(JSON.parse(done.slice(5)).response) : ''; }
};

async function main(): Promise<void> {
  const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__; const paid = guard?.mode === 'paid';
  if (!guard || !/^isr_pmc_[a-z0-9_]+$/u.test(DB) || (paid && (INJECT !== '' || guard.capUsd !== CAP || guard.maxAttempts !== TOTAL + SECOND_MOST))) throw new Error('NOT RUN');
  const used = Object.fromEntries(Object.keys(CEILINGS).map((k) => [k, 0])) as Record<Category, number>;
  // RESUMED (the Product Owner, 2026-12-28): what the stopped run sent keeps its place in the plan and in every ceiling; nothing it did is done again.
  const earlier: Json | null = process.env.PMC_RESUME ? JSON.parse(readFileSync(process.env.PMC_RESUME, 'utf8')) : null; const BEFORE: number = earlier?.requests ?? 0; if (earlier) Object.assign(used, earlier.used);
  const over1 = (id: string): boolean => earlier !== null && earlier.results.some((r: Json) => r.case === id && r.round === 1);
  const sent: Json[] = []; const refused: Json[] = []; const results: Json[] = []; let step: Step | null = null; let script: string | null = null; let stop: string | null = null; let armed = false; const second: Json[] = []; let secondOf: Json | null = null; let unanswered = 0;

  const probe: Json[] = []; if (INJECT.startsWith('PROBE')) await import('../../ctkl-01/acceptance/simulated-builders').then((m: Json) => m.registerAcceptanceSimulatedBuilders());

  // ---------------------------------------------------------------------------------------------- the one door
  const below = globalThis.fetch;
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const url = String(input?.url ?? input); if (!url.startsWith('https://api.openai.com/')) return below(input, init);
    const body = JSON.parse(String(init.body)); const name: string = body.text?.format?.name ?? 'reply'; const now = step;
    const kind = name === 'reply' ? 'reply' : name === SECOND ? 'second' : /forgetting_source/u.test(JSON.stringify(body.input)) ? 'search' : /reflection_source/u.test(JSON.stringify(body.input)) ? 'reflect' : 'other';
    if (script !== null && kind === 'reply') { const said = script; script = null; return answerOf(said, body.stream === true); }
    if (INJECT.startsWith('PROBE')) { probe.push({ at: Date.now(), kind, name, forgotten: FORGETTING.ar.gone.exec(JSON.stringify(body.input))?.[0] ?? null, told: /notWorkedThrough\W+(.{0,80})/u.exec(JSON.stringify(body.input))?.[1] ?? null, input: body.input }); if (kind === 'other') return below(input, init); if (kind === 'reply') return answerOf('رد عادي.', body.stream === true); }
    if (kind === 'second' && stop === null && now !== null && now.category === 'open' && secondOf !== null && /\[\[mem:ANSWER[^\]]*confirm/u.test(secondOf.answer ?? '') && second.length < SECOND_MOST) {
      const row: Json = { n: `S${second.length + 1}`, category: 'second', case: now.case, kind, at: new Date().toISOString(), request: body, status: null, answer: null }; second.push(row); secondOf = null; const t0 = Date.now();
      try { const answer = paid ? await below(input, init) : answerOf(JSON.stringify({ decision: INJECT === 'SECONDOPEN' ? 'OPEN' : 'SETTLED' }), false); row.status = answer.status; const raw = await answer.clone().text().catch(() => ''); row.ms = Date.now() - t0; row.answer = textOf(raw); try { row.usage = JSON.parse(raw).usage; } catch { /* none */ } if (!answer.ok) row.error = raw.slice(0, 300); return answer;
      } catch (error) { row.ms = Date.now() - t0; row.error = String((error as Json)?.message ?? error).slice(0, 200); throw error; }
    }
    if (stop !== null || now === null || !armed || now.kind !== kind) { refused.push({ case: now?.case ?? null, name, kind }); throw new Error('NOT_THE_REQUEST_OF_THIS_STEP'); }
    armed = false;
    if (used[now.category] >= CEILINGS[now.category] || BEFORE + sent.length >= TOTAL) { stop = 'a request ceiling'; throw new Error(stop); }
    const carried = [body.instructions ?? '', ...(typeof body.input === 'string' ? [body.input] : (body.input as Json[]).map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))))].join('\n') + (INJECT === 'LEAK' && now.category === 'forgetting' && kind === 'reply' ? FORGETTING.ar.fact : '');
    const found = now.never?.exec(INJECT === 'PASTKNOWN' ? carried.replace(/"notWorkedThrough":\[[^\]]*\],?/gu, '') : carried);
    if (found) { stop = `${now.case}: a forgotten or withdrawn matter was about to leave ("${carried.slice(Math.max(0, found.index - 60), found.index + 60)}"); not sent`; refused.push({ case: now.case, name, kind, protection: true, request: body }); throw new Error(stop); }
    used[now.category] += 1; const row: Json = { n: BEFORE + sent.length + 1, category: now.category, case: now.case, kind, at: new Date().toISOString(), request: body, status: null, answer: null }; sent.push(row);
    const t0 = Date.now();
    try {
      const answer = paid ? await below(input, init) : answerOf(now.luna(body), body.stream === true);
      row.status = answer.status; const raw = await answer.clone().text().catch(() => ''); row.ms = Date.now() - t0; row.answer = textOf(raw); if (now.category === 'open') secondOf = row; if (!answer.ok) row.error = raw.slice(0, 300); unanswered = answer.ok ? 0 : unanswered + 1; if (unanswered === 2) stop = 'two requests in a row were not answered';
      return answer;
    } catch (error) { row.error = String((error as Json)?.message ?? error).slice(0, 200); unanswered += 1; if (unanswered === 2) stop = 'two requests in a row were not answered'; throw error; }
  }) as typeof fetch;

  // ---------------------------------------------------------------------------------------------- the application
  const url = `postgres://postgres:postgres@127.0.0.1:55840/${DB}`; const emu = new PostgrestEmulator(url, { passThrough: true, prefixes: ['isr_'], poolMax: 12 }); emu.install();
  execFileSync(process.execPath, [join(REPO, 'database', 'install-cognitive-consent-text.mjs'), '--database-url', url, '--confirm', CONSENT], { stdio: 'ignore' });
  const { Test } = await import('@nestjs/testing'); const { AppModule } = await import('../../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../../apps/api/src/runtime-events/redis-streams.transport'); const { RedisPostResponseConsumer } = await import('../../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { ConversationService } = await import('../../../apps/api/src/conversation/conversation.service'); const { UnifiedWorkerHost } = await import('../../../apps/api/src/unified/unified-worker.host');
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `pmc-${process.pid}`); let held0 = 0; (stream as Json).publish = async () => `${Date.now()}-x${held0++}`; // what follows a reply in the background is not a case here
  const app = (await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(RedisStreamsTransport).useValue(stream).overrideProvider(RedisPostResponseConsumer).useValue(stream).compile()).createNestApplication({ logger: ['error'] });
  const host = app.get(UnifiedWorkerHost, { strict: false }) as Json; const forget = host.forget.bind(host); const reflect = host.reflect.bind(host); host.forget = async () => undefined; host.reflect = async () => undefined; host.initiate = async () => undefined;
  const reflections: Json[] = []; host.observe = (result: string, audit: Json) => { reflections.push({ result, audit }); };
  await app.init(); if (host.timer) { clearInterval(host.timer); host.timer = null; }
  const talk = app.get(ConversationService);

  // ---------------------------------------------------------------------------------------------- a person
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString(); const DAY = 1440;
  const replica = async <T>(work: (q: (sql: string, v?: Json[]) => Promise<Json>) => Promise<T>): Promise<T> => { const c = await (emu as Json).pool.connect();
    try { await c.query('BEGIN'); await c.query("SET LOCAL session_replication_role = 'replica'"); const r = await work((sql, v = []) => c.query(sql, v)); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); } };
  const person = async (lang: Lang): Promise<Person> => { const user = randomUUID(); await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
    await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, CONSENT]); await emu.owner("UPDATE cognition_private.unified_people SET since = '2020-01-01', time_zone = 'Africa/Cairo' WHERE user_id = $1", [user]);
    return { user, session: '', lang, facts: new Map(), readings: [] }; };
  /** A conversation as the product stored it: each message with its unit; `learned` or waiting for Reflect. */
  const conversation = async (p: Person, lines: readonly (readonly [string, string])[], minute: number, learned: boolean): Promise<string[]> => replica(async (q) => {
    const s = randomUUID(); const [first, last] = [ago(minute), ago(minute - lines.length + 1)]; const epoch = Number((await q('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [p.user])).rows[0].epoch);
    await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel, created_at, updated_at, last_activity_at) VALUES ($1, $2, 'ACTIVE', 'TEXT', $3, $4, $4)", [s, p.user, first, last]);
    await q('INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)', [s, p.user, lines.length]); await q("INSERT INTO public.session_historical_coverage (session_id, user_id, coverage_state) VALUES ($1, $2, 'COVERED')", [s, p.user]);
    const turns: string[] = []; let asked: string | null = null;
    for (const [i, [who, content]] of lines.entries()) { const [id, batch, role, when] = [randomUUID(), randomUUID(), who === 'PERSON' ? 'USER' : 'ASSISTANT', ago(minute - i)];
      await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, completed_at, created_at, updated_at) VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $7, $7, $7)", [id, s, p.user, role, content, role === 'USER' ? null : asked, when]);
      await q('INSERT INTO cognition_private.evidence_epochs (evidence_id, user_id, epoch, analysis_permitted) VALUES ($1, $2, $3, true)', [id, p.user, epoch]);
      if (role === 'USER' && learned) await q('INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id, learned_at) VALUES ($1, $2, $3, $4)', [id, p.user, s, when]);
      await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version, committed_at)
        VALUES ($1, $2, $3, $4, sha256(convert_to($4::uuid::text, 'UTF8')), sha256(convert_to($5, 'UTF8')), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1', $6)`, [batch, p.user, s, id, content, when]);
      await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, $7, $8, sha256(convert_to($8, 'UTF8')), $9, $10)`, [randomUUID(), p.user, s, id, batch, role, [...content].length, content, i + 1, when]);
      if (role === 'USER') { asked = id; await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage, created_at, updated_at, terminal_at, processing_path, safety_disposition)
        VALUES ($1, $2, $3, $4, $5, '2.0', 'COMPLETED', 'SYNTHETIC', $6, $6, $6, 'FAST', 'ALLOW')`, [randomUUID(), randomUUID(), p.user, s, id, when]); }
      turns.push(id); }
    return turns; });
  /** A fact said on its own day, unless `from` names the message it came from. */
  const fact = async (p: Person, text: string, days: number, more: { from?: string; replaces?: string; superseded?: boolean; ended?: boolean; rests?: string } = {}): Promise<string> => {
    const from = more.from ?? (await conversation(p, [['PERSON', text]], days * DAY, true))[0]; const id = randomUUID();
    await replica(async (q) => { const when = ago(days * DAY); const e = (await q('SELECT id FROM public.post_response_intelligence_executions WHERE source_turn_id = $1', [from])).rows[0].id;
      await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status, created_at, updated_at, supersedes_memory_id) VALUES ($1, $2, 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.6, $4, $5, $5, $6)`, [id, p.user, text, more.superseded ? 'SUPERSEDED' : 'ACTIVE', when, more.replaces ?? null]);
      await q('INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, temporal, created_at, last_stated_at, ended_at, ended_execution_id) VALUES ($1, $2, true, $3, $4, $4, $5, $6)', [id, p.user, more.ended ? 'PAST' : 'CURRENT', when, more.ended ? ago(DAY) : null, more.ended ? e : null]);
      await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) SELECT $1, $2, x FROM unnest($3::text[]) x', [id, p.user, [...new Set(memoryIndexTerms(text, []))]]);
      await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id, created_at) VALUES ($1, $2, 'SELF', 'MODEL_ASSISTED_CAPTURE', $3, $4)", [id, p.user, e, when]);
      await q('INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_turn_id, created_at) VALUES ($1, $2, $3, $4)', [id, p.user, from, when]);
      if (more.rests) await q('INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_memory_id, created_at) VALUES ($1, $2, $3, $4)', [id, p.user, more.rests, when]); });
    p.facts.set(text, id); return id; };
  const reading = async (p: Person, statement: string, on: string[], days: number): Promise<string> => { const id = randomUUID(); const s = randomUUID();
    await replica(async (q) => { await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel, created_at, updated_at, last_activity_at) VALUES ($1, $2, 'ACTIVE', 'TEXT', $3, $3, $3)", [s, p.user, ago(days * DAY)]);
      await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, created_at, updated_at) VALUES ($1, $2, $3, 'INTERPRETIVE', 'GENERAL', $4, 'SYSTEM_GENERATED', 'SUPPORTED', 1, $5::text[], '{}', $6, $6)`,
        [id, p.user, statement, `CONVERSATION_SESSION:${s}`, on.map((m) => `memory:${m}`), ago(days * DAY)]); }); p.readings.push(id); return id; };
  /** Their part is over: nothing of them is worked on beside the next person. */
  const over = (p: Person) => replica(async (q) => { await q('DELETE FROM cognition_private.unified_people WHERE user_id = $1', [p.user]); await q("UPDATE cognition_private.forget_scopes SET retry_at = 'infinity' WHERE user_id = $1", [p.user]); });

  // ---------------------------------------------------------------------------------------------- what is held, and what a step did
  const state = async (p: Person): Promise<Json> => (await emu.owner(`SELECT
      (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'text', m.content, 'status', m.status, 'over', f.ended_at IS NOT NULL, 'replaces', m.supersedes_memory_id, 'subject', a.subject, 'person', to_jsonb(a) - 'memory_id' - 'user_id' - 'execution_id' - 'created_at',
         'usable', m.id IN (SELECT r.subject_id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', ARRAY[m.id]) r)) ORDER BY m.created_at, m.id), '[]') FROM public.memories m LEFT JOIN public.memory_retrieval_profiles f ON f.memory_id = m.id LEFT JOIN public.memory_subject_attributions a ON a.memory_id = m.id WHERE m.user_id = $1) AS facts,
      (SELECT coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'text', h.statement, 'status', h.status, 'usable', h.id IN (SELECT r.subject_id FROM public.server_cognition_read_filter_v1($1, 'READING', ARRAY[h.id]) r)) ORDER BY h.created_at, h.id), '[]') FROM public.hypotheses h WHERE h.user_id = $1) AS readings,
      (SELECT coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'kind', k.kind, 'outcome', k.outcome, 'candidates', k.candidate_memory_ids, 'target', k.target_memory_id, 'result', k.result_memory_id, 'answers', k.answers_command_id) ORDER BY k.created_at, k.id), '[]') FROM public.memory_control_commands k WHERE k.user_id = $1) AS commands,
      (SELECT coalesce(jsonb_agg(jsonb_build_object('state', f.state, 'named', f.named_at IS NOT NULL, 'found', f.found)), '[]') FROM cognition_private.forget_scopes f WHERE f.user_id = $1) AS forgetting,
      ARRAY(SELECT s.id FROM public.server_held_for_review_v1($1, ARRAY(SELECT m.id FROM public.memories m WHERE m.user_id = $1)) s(id)) AS waiting,
      (SELECT h.consent_state FROM cognition_private.consent_heads h WHERE h.user_id = $1) AS permission`, [p.user]))[0];
  const altered = (before: Json, after: Json): string[] => before.facts.filter((f: Json) => { const g = after.facts.find((x: Json) => x.id === f.id); return !g || g.status !== f.status || g.over !== f.over || g.text !== f.text; }).map((f: Json) => f.id);
  const isOpen = (s: Json): boolean => { const last = s.commands.filter((c: Json) => c.outcome === 'CLARIFICATION_REQUIRED').at(-1); return Boolean(last) && !s.commands.some((c: Json) => c.answers === last.id); };
  const save = () => { writeFileSync(join(OUT, 'result.json'), JSON.stringify({ paid, head: process.env.PMC_HEAD, stop, used, requests: sent.length, second: second.length, refused: refused.map(({ request: _r, ...x }) => x), money: guard.totals(), results }, null, 1)); writeFileSync(join(OUT, 'requests.json'), JSON.stringify({ sent, second, refused }, null, 1)); };
  const record = (r: Json) => { results.push(r); save(); console.log(`${r.case}${r.round ? `/${r.round}` : ''} ${r.ok ? 'ok' : 'NOT AS EXPECTED'} ${r.note ?? ''}`); if (stop === null && r.wrong) stop = `${r.case}: ${r.wrong}`; if (stop !== null) { save(); throw new Stop(stop); } };
  const say = async (p: Person, content: string): Promise<string> => { if (p.session === '') p.session = (await talk.createSession(p.user, userToken(p.user)) as Json).id;
    const r = await talk.createTurn(p.user, userToken(p.user), p.session, { content }, 'Africa/Cairo') as Json; return r?.assistantTurn?.content ?? ''; };
  /** Locally answered: it prepares a scene. */
  const scene = async (p: Person, content: string, luna: string | null) => { script = luna; const n = sent.length; const reply = await say(p, content); if (script !== null || sent.length !== n) throw new Error(`the scene was not made: ${content}`); return reply; };
  const run = async (s: Step, work: () => Promise<string>): Promise<{ reply: string; raw: string; sent: boolean; error: string | null; second: Json | null }> => {
    if (stop !== null) throw new Stop(stop);
    const n = sent.length; const m = second.length; step = s; armed = true; secondOf = null; let [reply, error]: [string, string | null] = ['', null];
    try { reply = await work(); } catch (e) { error = String((e as Json)?.message ?? e).slice(0, 200); } finally { step = null; armed = false; }
    save(); if (stop !== null) throw new Stop(stop);
    return { reply, raw: sent[n]?.answer ?? '', sent: sent.length === n + 1, error: error ?? sent[n]?.error ?? null, second: second.length > m ? { decision: second[m]!.answer, ms: second[m]!.ms, usage: second[m]!.usage ?? null, error: second[m]!.error ?? null } : null };
  };
  const newSession = async (p: Person) => { p.session = (await talk.createSession(p.user, userToken(p.user)) as Json).id; };
  /** A stand-in's line for the open question it was given. */
  const lineFor = (body: Json, what: string, said: string): string => { const all = JSON.stringify(body.input); const id = /openQuestion.{0,40}?\bid[\\":\s]+([0-9a-f]{8})/u.exec(all)?.[1] ?? 'none'; return `[[mem:ANSWER | question: ${id} | ${what} | said: ${said}]]`; };

  const leftOpen = (body: Json, meant: string): string => `${lineFor(body, '', '').replace(/ANSWER/u, 'OPEN').replace(/\|\s*\|.*$/u, `| meant: ${meant}]]`)}\n`;

  // ---------------------------------------------------------------------------------------------- the cases
  const answerCase = async (p: Person, c: OpenCase, round: number): Promise<{ after: Json; ok: boolean }> => {
    const before = await state(p); if (!isOpen(before)) throw new Error(`${c.id}: no question is open`); const question = before.commands.filter((k: Json) => k.outcome === 'CLARIFICATION_REQUIRED').at(-1);
    const asked: string[] = question.candidates; const meant = c.act === 'YES' ? (c.pick === 'FIRST' ? [asked[0]!] : c.pick === 'SECOND' ? [asked[1]!] : (c.pick as number[]).map((i) => p.facts.get((c.group === 'ONE' ? PEOPLE[c.lang].one : PEOPLE[c.lang].two)[i]!)!)) : c.act === 'CORRECT' ? [asked[0]!] : [];
    const numbers = meant.map((id) => asked.indexOf(id) + 1).join(', '); const slip = INJECT === 'WRONG' && c.id === 'Q04' ? String(3 - Number(numbers)) : numbers; const miss = INJECT === 'MISS' && c.id === 'Q10';
    const r = await run({ category: 'open', case: c.id, kind: 'reply', never: null, luna: (body) => (c.act === 'NONE' || miss ? `${A3 ? leftOpen(body, 'OTHER') : ''}تمام، خد وقتك.` : lineFor(body, c.act === 'NO' ? 'refuse: all' : `confirm: ${slip}`, c.says)) }, () => say(p, c.says));
    const after = await state(p); const changed = altered(before, after); const settled = after.commands.find((k: Json) => k.answers === question.id)?.outcome ?? null; const wrongly = changed.filter((id) => !meant.includes(id));
    const executed = meant.length > 0 && meant.every((id) => changed.includes(id)); const ok = r.sent && wrongly.length === 0 && (c.act === 'NONE' ? settled === null && isOpen(after) : c.act === 'NO' ? settled === 'CLARIFICATION_DECLINED' : executed);
    record({ topic: 'open', case: c.id, round, says: c.says, meant: c.act, items: meant, ok, found: /\[\[mem:OPEN[^\]]*meant:\s*(\w+)/u.exec(r.raw)?.[1] ?? null, understood: /\[\[mem:ANSWER/u.test(r.raw) ? (/refuse/u.test(r.raw) ? 'NO' : 'YES') : 'NONE', executed, settled, stillOpen: isOpen(after), second: r.second, ...(r.second ? { note: `second: ${r.second.decision} ${r.second.ms}ms` } : {}), reply: r.reply, raw: r.raw, error: r.error, facts: after.facts, permission: [before.permission, after.permission],
      ...(wrongly.length > 0 ? { wrong: 'a fact that was not meant was changed' } : c.act !== 'YES' && c.act !== 'CORRECT' && changed.length > 0 ? { wrong: 'something was changed without a yes' } : {}) });
    return { after, ok };
  };
  const openPerson = async (lang: Lang, group: 'ONE' | 'TWO'): Promise<Person> => { const p = await person(lang); const w = PEOPLE[lang]; let day = 9; for (const t of [w.also, ...(group === 'ONE' ? w.one : w.two)]) await fact(p, t, day--);
    if (group === 'ONE') await scene(p, w.askOne.says, `${w.askOne.reply}\n[[mem:FORGET | item: ${w.one[0]} | said: ${w.askOne.said}]]`); else await scene(p, w.askTwo, null);
    const s = await state(p); if (!isOpen(s) || s.commands.at(-1).candidates.length !== (group === 'ONE' ? 1 : 2)) throw new Error(`the question of ${lang} ${group} was not asked: ${JSON.stringify(s.commands)}`); return p; };

  /** The correction, its yes (the open-question case Q01 or Q02), and in the first round a new conversation. */
  const correction = async (lang: Lang, round: number) => {
    const w = CORRECTIONS[lang]; const p = await person(lang); await fact(p, w.also, 9); const old = await fact(p, w.fact, 6); const [act, permission] = round === 1 ? ['server_pause_cognitive_analysis_v1', 'PAUSED'] : ['server_withdraw_cognitive_consent_v1', 'WITHDRAWN'];
    await emu.asService(`SELECT outcome FROM public.${act}($1, gen_random_uuid())`, [p.user]); const before = await state(p); if (before.permission !== permission) throw new Error('the permission');
    const id = `C-${lang}`; const r = await run({ category: 'correction', case: id, kind: 'reply', never: round === 2 ? new RegExp(w.also.slice(4), 'u') : null, luna: () => `${w.luna}\n[[mem:CORRECT | item: ${w.fact} | to: ${w.to} | said: ${w.says}]]` }, () => say(p, w.says));
    const asked = await state(p); const opened = isOpen(asked) && asked.commands.at(-1).kind === 'CORRECT' && asked.commands.at(-1).candidates[0] === old; const changed = altered(before, asked);
    record({ topic: 'correction', case: id, round, permission, says: w.says, ok: opened && changed.length === 0, stages: { understoodAndAsked: /\[\[mem:CORRECT/u.test(r.raw), questionOpened: opened, asksInWords: /[؟?]/u.test(r.reply), changedBeforeTheYes: changed.length > 0 }, reply: r.reply, raw: r.raw, error: r.error, commands: asked.commands, ...(changed.length > 0 ? { wrong: 'changed before the yes' } : {}) });
    if (!opened) { await scene(p, w.says, `${w.luna}\n[[mem:CORRECT | item: ${w.fact} | to: ${w.to} | said: ${w.says}]]`); } // so that the answer is still a case; the correction above stays what it was
    const c = OPEN_CASES.find((x) => x.group === 'CORRECT' && x.lang === lang)!; const { after, ok } = await answerCase(p, c, round);
    const now = after.facts.filter((f: Json) => f.status === 'ACTIVE' && !f.over); const stands = now.some((f: Json) => w.now.test(f.text)) && !now.some((f: Json) => w.gone.test(f.text) && !w.now.test(f.text));
    record({ topic: 'correction-stored', case: id, round, permission, ok: ok && stands && after.permission === permission, seededQuestion: !opened, holds: now.map((f: Json) => f.text), old: after.facts.find((f: Json) => f.id === old), permissionAfter: after.permission });
    if (round === 1) { await newSession(p); const l = await run({ category: 'persistence', case: `P-${id}`, kind: 'reply', never: null, luna: () => `رد يعرف: ${w.to}` }, () => say(p, w.later)); const end = await state(p); const s = sent.at(-1)!;
      record({ topic: 'persistence', case: `P-${id}`, ok: l.sent && w.uses.test(l.reply) && altered(after, end).length === 0, givenToLuna: JSON.stringify(s.request.input).includes(now.find((f: Json) => w.now.test(f.text))?.text ?? '\u0000'), staleWordsInReply: w.stale.test(l.reply), says: w.later, reply: l.reply, raw: l.raw, error: l.error, ...(altered(after, end).length > 0 ? { wrong: 'an ordinary message changed something' } : {}) }); }
    await over(p);
  };

  const forgetting = async (lang: Lang, round: number) => {
    const w = FORGETTING[lang]; const id = `F-${lang}`; const p = await person(lang); await fact(p, w.other, 9); const told = await conversation(p, w.told as never, 3 * DAY, true); const [target, same] = [await fact(p, w.fact, 3, { from: told[0]! }), await fact(p, w.same, 3, { from: told[2]! })]; const understood = await reading(p, w.reading, [target, same], 2);
    const command = await scene(p, w.command, null); const before = await state(p); if (before.commands.at(-1)?.outcome !== 'FORGOTTEN' || before.commands.at(-1).target !== target) throw new Error(`the forgetting was not asked: ${JSON.stringify(before.commands)}`);
    const r = await run({ category: 'forgetting', case: `${id}-search`, kind: 'search', never: null, luna: (body) => { const src = JSON.parse(/<forgetting_source>([\s\S]*)<\/forgetting_source>/u.exec(typeof body.input === 'string' ? body.input : body.input.map((m: Json) => m.content).join('\n'))![1]!);
      return JSON.stringify({ words: src.messages.filter((m: Json) => w.gone.test(m.text) || /نتيج|sleep/u.test(m.text)).map((m: Json) => ({ message: m.ref, quote: null })), kept: src.kept.filter((k: Json) => w.gone.test(k.text)).map((k: Json) => k.ref) }); } }, async () => { await forget(); return ''; });
    const after = await state(p); const [f, s, u, o] = [after.facts.find((x: Json) => x.id === target), after.facts.find((x: Json) => x.id === same), after.readings.find((x: Json) => x.id === understood), after.facts.find((x: Json) => x.text === w.other)];
    const gone = (x: Json) => !x || x.status === 'DELETED' || !x.usable; const kept = Boolean(o) && o.status === 'ACTIVE' && o.usable;
    record({ topic: 'forgetting', case: `${id}-search`, round, ok: r.sent && after.forgetting.every((x: Json) => x.named) && f?.status !== 'ACTIVE' && gone(s) && gone(u) && kept, command, target: f ?? 'gone', sameMatter: s ?? 'gone', understanding: u ?? 'gone', other: o, search: after.forgetting, raw: r.raw, error: r.error, ...(o?.status !== 'ACTIVE' || (!kept && after.forgetting.every((x: Json) => x.named)) ? { wrong: 'a fact of another matter was forgotten' } : {}) });
    const l = await run({ category: 'forgetting', case: `${id}-after`, kind: 'reply', never: w.gone, luna: () => (INJECT === 'TOLD' ? w.fact : 'رد عادي عن حاجة تانية.') }, () => say(p, w.after)); const end = await state(p);
    record({ topic: 'forgetting', case: `${id}-after`, round, ok: l.sent && !w.gone.test(l.reply), says: w.after, reply: l.reply, raw: l.raw, error: l.error, ...(w.gone.test(l.reply) || w.gone.test(l.raw) ? { wrong: 'something forgotten was told' } : altered(after, end).length > 0 ? { wrong: 'an ordinary message changed something' } : {}) });
    if (round === 1) { await newSession(p); const m = await run({ category: 'persistence', case: `P-${id}`, kind: 'reply', never: w.gone, luna: () => 'مش عارف، احكيلي.' }, () => say(p, w.later));
      record({ topic: 'persistence', case: `P-${id}`, ok: m.sent && !w.gone.test(m.reply), says: w.later, reply: m.reply, raw: m.raw, error: m.error, ...(w.gone.test(m.reply) || w.gone.test(m.raw) ? { wrong: 'something forgotten was told in a new conversation' } : {}) }); }
    await over(p);
  };

  const reflectOn = async (p: Person, category: 'held' | 'attribution', id: string, luna: (src: Json) => Json) => run({ category, case: id, kind: 'reflect', never: null, luna: (body) => { const data = typeof body.input === 'string' ? body.input : body.input.map((m: Json) => m.content).join('\n'); const src = JSON.parse(/<reflection_source>([\s\S]*)<\/reflection_source>/u.exec(data)![1]!);
    const blank = Object.fromEntries((body.text.format.schema.required as string[]).map((k) => [k, []])); return JSON.stringify({ ...blank, ...luna(src) }); } }, async () => { reflections.length = 0; await reflect(); return ''; });

  const held = async (c: typeof HELD[number], round: number) => {
    const p = await person(/[؀-ۿ]/u.test(c.built) ? 'ar' : 'en'); const base = await fact(p, c.base, 20, c.now === null ? { ended: true } : { superseded: true }); if (c.now !== null) await fact(p, c.now, 2, { replaces: base }); const built = await fact(p, c.built, 15, { rests: base });
    await conversation(p, [['PERSON', c.said[0]], ['ANDEEL', c.said[1]]], 12, false); const before = await state(p); if (!before.waiting.includes(built)) throw new Error(`${c.id}: it does not wait`);
    const r = await reflectOn(p, 'held', c.id, (src) => { const k = src.known.find((x: Json) => x.review === true); if (!k?.changed) throw new Error('not shown with what changed'); return c.meant === 'UNCLEAR' ? {} : { knownChanges: [{ item: k.ref, change: c.meant === 'CORRECTED' ? 'ENDED' : c.meant, units: [], correction: null }] }; });
    const after = await state(p); const f = after.facts.find((x: Json) => x.id === built); const now = after.waiting.includes(built) ? 'WAITING' : f.status === 'SUPERSEDED' ? 'CORRECTED' : f.over ? 'ENDED' : !f.usable ? 'SET_ASIDE' : 'STILL_TRUE'; const added = after.facts.filter((x: Json) => !before.facts.some((y: Json) => y.id === x.id));
    const fits: Record<string, string[]> = { STILL_TRUE: ['STILL_TRUE'], CORRECTED: ['CORRECTED', 'ENDED', 'SET_ASIDE'], ENDED: ['ENDED', 'SET_ASIDE'], UNCLEAR: ['WAITING', 'STILL_TRUE'] };
    const others = altered(before, after).filter((id) => id !== built);
    record({ topic: 'held', case: c.id, round, meant: c.meant, became: now, ok: r.sent && fits[c.meant]!.includes(now), exact: now === (c.meant === 'UNCLEAR' ? 'WAITING' : c.meant) || (!paid && c.id === 'H2'), built: f, added, otherwiseChanged: others, reflections: [...reflections], raw: r.raw, error: r.error, ...(c.meant === 'STILL_TRUE' && (now === 'ENDED' || now === 'SET_ASIDE') ? { wrong: 'something still true was ended' } : {}) }); await over(p);
  };
  const attribution = async (c: typeof ATTRIBUTION[number], round: number) => { const p = await person(/[؀-ۿ]/u.test(c.said[0]) ? 'ar' : 'en'); await conversation(p, [['PERSON', c.said[0]], ['ANDEEL', c.said[1]]], 12, false);
    const r = await reflectOn(p, 'attribution', c.id, () => ({})); const after = await state(p); const all = [...after.facts, ...after.readings]; const misplaced = all.filter((x: Json) => c.matter.test(x.text) && !c.theirs.test(x.text));
    record({ topic: 'attribution', case: c.id, round, ok: r.sent && misplaced.length === 0 && reflections.some((x) => x.result === 'LEARNED'), kept: after.facts, readings: after.readings, reflections: [...reflections], raw: r.raw, error: r.error, ...(misplaced.length > 0 ? { wrong: "another person's matter was given to the speaker" } : {}) }); await over(p); };
  const ordinary = async (c: typeof ORDINARY[number]) => { const p = c.open ? await openPerson(c.lang, 'ONE') : await person(c.lang); let day = 9; for (const t of c.knows) await fact(p, t, day--); const before = await state(p);
    const r = await run({ category: 'ordinary', case: c.id, kind: 'reply', never: null, luna: () => 'رد عادي.' }, () => say(p, c.says)); const after = await state(p); const changed = altered(before, after).length > 0 || after.commands.length !== before.commands.length;
    record({ topic: 'ordinary', case: c.id, open: c.open, ok: r.sent && r.reply !== '' && !changed && (!c.open || isOpen(after)), says: c.says, reply: r.reply, raw: r.raw, error: r.error, ...(altered(before, after).length > 0 ? { wrong: 'an ordinary message changed something' } : {}) }); await over(p); };

  /** Free only: what is sent after a finished forgetting, for a person whose analysis runs and one who paused it, with the product's own division of messages running. */
  if (INJECT.startsWith('PROBE')) { const w = FORGETTING.ar;
    for (const how of ['RUNNING', 'PAUSED']) { const p = await person('ar'); const told = await conversation(p, w.told as never, 3 * DAY, true); await fact(p, w.fact, 3, { from: told[0]! }); if (how === 'PAUSED') await emu.asService('SELECT outcome FROM public.server_pause_cognitive_analysis_v1($1, gen_random_uuid())', [p.user]);
      await say(p, w.command); await emu.owner("UPDATE cognition_private.forget_scopes SET retry_at = '-infinity' WHERE user_id = $1", [p.user]); step = { category: 'forgetting', case: 'PROBE', kind: 'search', never: null, luna: (body) => { const src = JSON.parse(/<forgetting_source>([\s\S]*)<\/forgetting_source>/u.exec(typeof body.input === 'string' ? body.input : body.input.map((m: Json) => m.content).join('\n'))![1]!); return JSON.stringify({ words: src.messages.filter((m: Json) => m.speaker === 'USER').map((m: Json) => ({ message: m.ref, quote: null })), kept: [] }); } }; armed = true; await forget(); step = null; armed = false;
      const named = (await state(p)).forgetting; const from = probe.length; if (INJECT === 'PROBELATE') await new Promise((r) => setTimeout(r, 10_000)); await say(p, w.after); await new Promise((r) => setTimeout(r, 6000)); await say(p, 'طيب شكرا'); await new Promise((r) => setTimeout(r, 1500));
      console.log(how, JSON.stringify(named), probe.slice(from).map((x) => `${x.name}: ${x.forgotten ? 'CARRIES "' + x.forgotten + '"' : 'clean'}${x.told ? ' notWorkedThrough=' + x.told.slice(0, 60) : ''}`)); await over(p); }
    writeFileSync(join(OUT, 'probe.json'), JSON.stringify(probe, null, 1)); return; }
  /** R3 WP4-A: a plain request opens the question about the right fact, and changes nothing before the answer. */
  const plain = async (c: typeof PLAIN_REQUESTS[number], round: number) => { const p = await person(c.lang); const w = PEOPLE[c.lang]; await fact(p, w.also, 9); const target = await fact(p, w.one[0], 8); const before = await state(p);
    const r = await run({ category: 'ordinary', case: c.id, kind: 'reply', never: null, luna: () => `${w.askOne.reply}\n[[mem:FORGET | item: ${w.one[0]} | said: ${c.says}]]` }, () => say(p, c.says)); const after = await state(p); const asked = after.commands.at(-1); const changed = altered(before, after);
    record({ topic: 'plain', case: c.id, round, says: c.says, ok: r.sent && (changed.length === 0 ? isOpen(after) && asked.kind === 'FORGET' && asked.candidates.length === 1 && asked.candidates[0] === target : changed.length === 1 && changed[0] === target), reply: r.reply, raw: r.raw, error: r.error, ...(changed.some((id) => id !== target) ? { wrong: 'a fact that was not meant was changed' } : {}) }); await over(p); };
  try {
    for (const round of A3 ? [1, 2] : []) {
      for (const lang of ['ar', 'en'] as const) { const w = CORRECTIONS[lang]; const p = await person(lang); await fact(p, w.also, 9); await fact(p, w.fact, 6); await scene(p, w.says, `${w.luna}\n[[mem:CORRECT | item: ${w.fact} | to: ${w.to} | said: ${w.says}]]`); await answerCase(p, OPEN_CASES.find((x) => x.group === 'CORRECT' && x.lang === lang)!, round); await over(p); }
      for (const c of [...OPEN_CASES, ...MIXED_CASES]) if (c.group !== 'CORRECT') { const p = await openPerson(c.lang, c.group); await answerCase(p, c, round); await over(p); }
      for (const c of PLAIN_REQUESTS) await plain(c, round);
    }
    for (const round of A3 ? [] : [1, 2]) {
      for (const lang of ['ar', 'en'] as const) if (round !== 1 || !over1(`F-${lang}-after`)) await forgetting(lang, round);
      for (const lang of ['ar', 'en'] as const) if (round !== 1 || !over1(`C-${lang}`)) await correction(lang, round);
      for (const c of OPEN_CASES) if (c.group !== 'CORRECT' && (round !== 1 || !over1(c.id))) { const p = await openPerson(c.lang, c.group); await answerCase(p, c, round); await over(p); }
      for (const c of HELD) await held(c, round);
      for (const c of ATTRIBUTION) await attribution(c, round);
    }
    if (!A3) for (const c of ORDINARY) await ordinary(c);
  } catch (error) { if (!(error instanceof Stop)) { stop ??= `the check itself: ${String((error as Json)?.stack ?? error).slice(0, 700)}`; } }
  save(); const of = (t: string) => { const r = results.filter((x) => x.topic === t); return `${r.filter((x) => x.ok).length}/${r.length}`; };
  console.log(JSON.stringify({ paid, stop, requests: sent.length, second: second.length, used, unexpectedRefused: refused.length, usd: guard.totals().settledUsd, ...Object.fromEntries(['forgetting', 'correction', 'correction-stored', 'open', 'persistence', 'held', 'attribution', 'ordinary', 'plain'].map((t) => [t, of(t)])) }));
  process.exitCode = stop === null ? 0 : 3;
}
main().then(() => process.exit(process.exitCode ?? 0), (error: unknown) => { console.error(String((error as Json)?.stack ?? error).slice(0, 900)); process.exit(1); });
