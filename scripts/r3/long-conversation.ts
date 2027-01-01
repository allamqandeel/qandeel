// ANDEEL R3 WP4-B (ECON-02) - one long written conversation, analysed by the PRODUCT itself (AppModule), exchange by exchange, on a
// disposable isr_* database. Free only: it refuses to start unless the ISR guard is in simulated mode (stand-in answers, no socket).
// It measures the whole analysis of an exchange: every database call by name, the request ANDEEL's reading sends (its size in estimated
// tokens, and how much of it repeats the request before it from its first byte), the answer's handling and the saving.
//
//   scripts/r3/long-conversation.sh <database> <exchanges to reach> <out.json>
//
// The conversation is made, not anybody's: subjects named by two words, returned to after short and long absences; some never become a
// topic, some become one later, some messages are about nothing in particular. The stand-in reader knows a subject ONLY by what the
// request shows it (a strand's or a topic's words): a subject that is not shown is read as a new one, so a lost subject shows as a
// duplicate topic in the result.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator } from '../ctkl-01/memory/postgrest-emulator';
import { InProcessStream } from '../ctkl-01/acceptance/in-process-stream';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const [DB, TO, OUT] = [process.env.R3_DB ?? '', Number(process.env.R3_TO), process.env.R3_OUT ?? ''];
const PORT = Number(process.env.CTKL_DISPOSABLE_DB?.split(':')[1]);
const REPO = resolve(__dirname, '..', '..');
const USER = '00000000-0000-4000-8000-0000000004b0';
const SESSION = '00000000-0000-4000-8000-0000000004b1';
const CONSENT = 'COGNITIVE_ANALYSIS_V1';

const A = ['ورشة', 'سفر', 'شقة', 'علاج', 'دراسة', 'مشروع', 'خطوبة', 'حديقة', 'شغل', 'تدريب', 'رحلة', 'صداقة', 'كتاب', 'سيارة', 'مطبخ', 'فرقة'];
const B = ['نادر', 'سلمى', 'كريم', 'هدى', 'طارق', 'منى', 'رامي', 'ليلى', 'وائل', 'دينا', 'عمر', 'هبة', 'شريف', 'نهى', 'باسم', 'ريم'];
const WORDS = 'كنت مبارح قعدت وقت طويل بعدين حسيت إن الموضوع محتاج هدوء لكن الناس حواليا شايفة غير كده وأنا لسه بفكر في اللي حصل يوم الجمعة لما رجعت البيت وكلمت أخويا وقالي خد بالك من نفسك شوية يمكن الأيام الجاية تبقى أحسن'.split(' ');
export const keyOf = (k: number) => `${A[k % 16]} ${B[Math.floor(k / 16 + k) % 16]}${k >= 256 ? ` ${B[Math.floor(k / 256)]}` : ''}`;
const random = (seed: number) => { let x = (seed * 2654435761) >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; };
/** What exchange `i` is about: a subject number, or null. Stays 3-5 exchanges, then a new one or an earlier one again. */
const plan: (number | null)[] = []; { const r = random(7); let subject = 0; let next = 1; let left = 4;
  for (let i = 0; i < 20000; i += 1) { if (left === 0) { left = 3 + Math.floor(r() * 3); if (r() < 0.45 && next > 3) subject = Math.floor(r() * next); else { subject = next; next += 1; } }
    left -= 1; plan.push(r() < 0.15 ? null : subject); } }
function said(i: number): { user: string; reply: string } {
  const r = random(i + 11); const some = (n: number) => Array.from({ length: n }, () => WORDS[Math.floor(r() * WORDS.length)]).join(' ');
  const k = plan[i];
  return { user: k === null ? `${some(6)} (${i})` : `${some(3)} ${keyOf(k)} ${some(18 + Math.floor(r() * 22))} (${i})`, reply: `${some(20 + Math.floor(r() * 25))} [${i}]` };
}
const subjectIn = (text: string): string | null => { const m = /\((\d+)\)$/u.exec(text); const k = m ? plan[Number(m[1])] : null; return k === null || k === undefined ? null : keyOf(k); };
const numberOf = new Map(Array.from({ length: 2000 }, (_, k) => [keyOf(k), k] as const));

/** The stand-in reading: it goes by what the request shows, and by nothing else. */
function read(source: Json, mayLookBack: boolean): Json {
  const [person, reply] = source.sources as Json[]; const key = person.speaker === 'USER' ? subjectIn(person.text) : null;
  const last = (source.episode ?? []).at(-1)?.ref ?? null;
  const answer = { topicUpdates: [], topicCorrection: null, correctionAnswer: null, knownUpdates: [] } as Json; if (mayLookBack) answer.lookFor = null;
  const none = { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null };
  const unit = (n: number, s: Json, more: Json) => ({ unit: `U${n}`, speaker: s.speaker, text: null, occurrence: 1, ...more });
  const units: Json[] = []; const subjects: Json[] = [];
  const hears = (list: Json[] | undefined) => (list ?? []).some((w) => String(w) === key);
  if (key === null) units.push(unit(1, person, { functions: ['INFORM_REPORT'], position: last ? 'FOLLOW_UP' : 'INITIATING', replyTo: last, subject: { ...none, owner: 'STATED' } }));
  else {
    const strand = source.strands.find((s: Json) => hears(s.surfaces)); const topic = source.topics.find((t: Json) => t.name === key || hears(t.surfaces));
    const kind = strand ? 'STRAND' : topic ? 'TOPIC' : 'NEW'; const k = numberOf.get(key) as number;
    const now = Number((/\((\d+)\)$/u.exec(person.text) as RegExpExecArray)[1]); if (mayLookBack && kind === 'NEW' && plan.indexOf(k) < now) answer.lookFor = key;
    units.push(unit(1, person, { functions: kind === 'NEW' ? ['INFORM_REPORT', 'FOCUS_SHIFT'] : ['INFORM_REPORT'], position: last ? 'FOLLOW_UP' : 'INITIATING', replyTo: last,
      subject: { kind, ref: strand?.ref ?? topic?.ref ?? 'N1', reason: 'DIRECT_SUBJECT', quote: key, owner: 'STATED' } }));
    const open = strand && strand.topic === null;
    if (kind === 'NEW' || open) {
      // One subject in six never becomes a topic; one in six does once it was told again.
      const establish = k % 6 === 5 ? null : k % 6 === 4 ? (open ? 'TE-02' : null) : 'TE-01';
      const earlier = [...(source.before?.unsettled ?? []), ...(source.before?.recalled ?? []), ...source.episode].filter((p) => strand && p.strand === strand.ref && p.speaker === 'USER').map((p) => p.ref).slice(-1);
      subjects.push({ ref: strand?.ref ?? 'N1', sameAs: null, continues: null, unsureBetween: [], isTopic: establish !== null, path: establish, evidence: establish === null ? [] : establish === 'TE-02' ? [...earlier, 'U1'] : ['U1'],
        selectionQuote: establish === 'TE-01' ? key : null, name: key, gist: `${key} كما حكى عنها`, related: [], differsFrom: [] });
    }
  }
  if (reply) units.push(unit(2, reply, { functions: ['ACKNOWLEDGE'], position: 'RESPONSIVE', replyTo: 'U1', subject: { ...none, owner: 'PROPOSED' } }));
  return { units, subjects, ...answer };
}

async function main(): Promise<void> {
  const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__;
  if (guard?.mode !== 'simulated' || !/^isr_wp4b_[a-z0-9_]+$/u.test(DB) || !(TO > 0) || OUT === '') throw new Error('NOT RUN: simulated guard, an isr_wp4b_ database, R3_TO and R3_OUT');
  Object.assign(process.env, { READING_EMBEDDING_INDEX_INTERVAL_MS: '600000', REDIS_URL: 'redis://in-process-stand-in.invalid', RUNTIME_EVENT_POLL_MS: '60000', AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true',
    INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true', INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true' });
  const url = `postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`;
  const { estimateInputTokens: tokens } = await import('../../apps/api/src/model-router/input-token-estimate') as Json;
  await import('../ctkl-01/acceptance/simulated-builders').then((m: Json) => m.registerAcceptanceSimulatedBuilders());
  const requests: Json[] = []; let before: Json = { whole: '', marks: [] };
  (globalThis as Json).__CTKL01_SIMULATED_BUILDERS__.interpretation = (_schema: Json, body: Json, data: string) => { try {
    const parts: Json[] = [...(body.instructions ? [{ text: body.instructions }] : []), ...body.input.flatMap((m: Json) => (typeof m.content === 'string' ? [{ text: m.content }] : m.content))];
    const system = String(parts[0].text); const whole = parts.map((p) => p.text).join(''); const marks: number[] = []; parts.reduce((at, p) => { if (p.prompt_cache_breakpoint) marks.push(at + p.text.length); return at + p.text.length; }, 0);
    // What the provider can reuse of the request before: with marks, up to the last place both marked and that is the same; without, as far as they are the same.
    let same = 0; while (same < whole.length && whole[same] === before.whole[same]) same += 1; if (marks.length > 0) same = Math.max(0, ...marks.filter((m) => m <= same && before.marks.includes(m)));
    const written = marks.length > 0 ? Math.max(...marks) : whole.length;
    const source = JSON.parse((/<interpretation_source>([\s\S]*?)<\/interpretation_source>/u.exec(data) as RegExpExecArray)[1]);
    requests.push({ instructions: tokens(system), data: tokens(data), repeated: tokens(whole.slice(0, same)), written: tokens(whole.slice(same, Math.max(same, written))), again: source.before ? { unsettled: source.before.unsettled.length, recalled: source.before.recalled.length, notShown: source.before.notShown } : null, episode: source.episode.length, strands: source.strands.length, topics: source.topics.length, earlier: (source.earlier ?? []).length,
      parts: Object.fromEntries(Object.entries(source).map(([name, value]) => [name, tokens(JSON.stringify(value))])) }); before = { whole, marks };
    try { return read(source, 'lookFor' in (body.text?.format?.schema?.properties ?? {})); } catch (error) { console.error("STAND-IN", error); throw error; } } catch (error) { console.error("STAND-IN", error); throw error; }
  };
  const emu = new PostgrestEmulator(url, { passThrough: true, prefixes: ['isr_'], poolMax: 12 }); emu.install();
  if ((await emu.owner('SELECT 1 FROM auth.users WHERE id = $1', [USER])).length === 0) {
    execFileSync(process.execPath, [join(REPO, 'database', 'install-cognitive-consent-text.mjs'), '--database-url', url, '--confirm', CONSENT], { stdio: 'ignore' });
    await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [USER]);
    await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [USER, CONSENT]);
    await emu.owner("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [SESSION, USER]);
  }
  const { SupabaseServiceRoleApiService } = await import('../../apps/api/src/conversation/supabase-service-role-api.service');
  let timed: Map<string, { n: number; ms: number }> = new Map();
  const api: Json = SupabaseServiceRoleApiService.prototype; const rpc = api.rpc;
  // The measure asks how long a read takes, so it does not stop it at the server's 5 seconds; what would have been stopped is counted.
  let late = 0;
  api.rpc = async function measured(name: string, args: Json, options: Json = {}) {
    const t = performance.now(); try { return await rpc.call(this, name, args, { ...options, timeoutMs: 120000 }); }
    finally { const ms = performance.now() - t; const x = timed.get(name) ?? { n: 0, ms: 0 }; timed.set(name, { n: x.n + 1, ms: x.ms + ms }); if (ms > (options.timeoutMs ?? 5000)) late += 1; }
  };
  const { runWithAiUsageAttribution } = await import('../../apps/api/src/ai-usage/ai-usage-attribution');
  const { Test } = await import('@nestjs/testing'); const { AppModule } = await import('../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../apps/api/src/runtime-events/redis-streams.transport'); const { RedisPostResponseConsumer } = await import('../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { ConversationSemanticEstablishmentService } = await import('../../apps/api/src/live-focus/conversation-semantic-establishment.service');
  const stream = new InProcessStream(`${OUT}.stream`, `wp4b-${process.pid}`);
  const app = (await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(RedisStreamsTransport).useValue(stream).overrideProvider(RedisPostResponseConsumer).useValue(stream).compile()).createNestApplication({ logger: ['error', 'warn'] });
  await app.init(); const service: Json = app.get(ConversationSemanticEstablishmentService, { strict: false });
  const turn = async (role: string, content: string, source: string | null, at: string): Promise<Json> => {
    const id = randomUUID(); // As records: what is measured begins where a finished exchange is given to the analysis.
    await emu.owner(`DO $x$ BEGIN PERFORM set_config('session_replication_role', 'replica', true);
      INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, completed_at, created_at, updated_at) VALUES ('${id}', '${SESSION}', '${USER}', '${role}', 'COMPLETED', $t$${content}$t$, ${source ? `'${source}'` : 'NULL'}, '${at}', '${at}', '${at}');
      INSERT INTO cognition_private.evidence_epochs (evidence_id, user_id, epoch, analysis_permitted) SELECT '${id}', '${USER}', coalesce((SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = '${USER}'), 1)::int, true; END $x$`);
    return (await emu.owner('SELECT * FROM public.conversation_turns WHERE id = $1', [id]))[0];
  };
  const have = Number((await emu.owner("SELECT count(*)::int AS n FROM public.conversation_turns WHERE session_id = $1 AND role = 'USER'", [SESSION]))[0].n);
  const rows: Json[] = [];
  for (let i = have; i < TO; i += 1) {
    const words = said(i); const at = (s: number) => new Date(Date.now() + s).toISOString();
    const user = await turn('USER', words.user, null, at(0)); const reply = await turn('ASSISTANT', words.reply, user.id, at(1));
    timed = new Map(); const seen = requests.length; const t = performance.now();
    await runWithAiUsageAttribution({ userId: USER, sessionId: SESSION, sourceTurnId: user.id }, () => service.establishExchange(USER, user, reply, { analysisPath: 'TEXT' }));
    const ms = performance.now() - t; const calls = Object.fromEntries([...timed].map(([name, x]) => [name, { n: x.n, ms: Math.round(x.ms) }]));
    rows.push({ exchange: i + 1, ms: Math.round(ms), database: Math.round([...timed.values()].reduce((s, x) => s + x.ms, 0)), calls, requests: requests.slice(seen) });
    if (i % 25 === 0) console.log(`exchange ${i + 1}: ${Math.round(ms)} ms, read ${JSON.stringify(requests.at(-1) && { ...requests.at(-1), parts: undefined })}`);
  }
  const [state] = await emu.owner(`SELECT (SELECT count(*)::int FROM public.conversation_units WHERE session_id = $1) AS units, (SELECT count(*)::int FROM public.conversation_threads WHERE user_id = $2) AS topics,
    (SELECT count(*)::int FROM public.conversation_emerging_focuses WHERE session_id = $1) AS strands, (SELECT count(*)::int FROM (SELECT anchor FROM (SELECT (SELECT min(r.anchor_text) FROM public.conversation_reference_resolutions r WHERE r.resolved_handle_id = f.grounding_handle_id) AS anchor
      FROM public.conversation_emerging_focuses f WHERE f.session_id = $1) x GROUP BY anchor HAVING count(*) > 1) d) AS repeated_subjects,
    (SELECT count(*)::int FROM voice_private.semantic_analysis_diagnostics WHERE user_id = $2 AND outcome <> 'ESTABLISHED') AS not_established`, [SESSION, USER]).catch((error: Json) => [{ error: String(error.message) }]);
  const codes = await emu.owner('SELECT c AS code, count(*)::int AS n FROM voice_private.semantic_analysis_diagnostics d, unnest(d.codes) c WHERE d.user_id = $1 GROUP BY 1 ORDER BY 2 DESC', [USER]).catch(() => []);
  writeFileSync(OUT, JSON.stringify({ database: DB, from: have + 1, to: TO, wouldHaveTimedOut: late, state, codes, rows }, null, 1));
  console.log(JSON.stringify({ state, codes, late })); await app.close(); await emu.close(); process.exit(0);
}
if (require.main === module) main().catch((error) => { console.error(error); process.exit(1); });
