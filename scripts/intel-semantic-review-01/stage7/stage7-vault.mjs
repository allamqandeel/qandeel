// ISR-01 Stage 7, contract section 11.2 (CA-S7-09): the large vault. FREE: no provider, synthetic text only, a disposable database.
//   node stage7-vault.mjs <checkout> <items> <out.json>     DATABASE_URL = a disposable copy of that checkout's template
// The same life (same ids, words, days and vectors) is laid into either version, then the product's own code of that checkout answers and
// reflects over it: PersonalReplyKnowledgeService (Reply) and the claim, material, request and completion of Reflect.
// LIMITS, to be said wherever a number of it is quoted: the text is made from word lists; the vectors are made too (one direction for each matter,
// and noise), so nearness by meaning is exercised as work and as order, never as Luna's or the embedding model's judgement. No answer is judged.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [root, sizeText, outFile] = process.argv.slice(2); const N = Number(sizeText);
const require = createRequire(`${root}/apps/api/package.json`);
const src = (p) => require(`${root}/apps/api/dist/${p}`);
const S = await import(pathToFileURL(`${root}/database/unified-verifier-support.mjs`)); const R = await import(pathToFileURL(`${root}/database/reflection-verifier-support.mjs`));
const { knowledgeLine } = src('model-router/personal-request.js');
const { PersonalReplyKnowledgeService, knowledgeItemUnits } = src('memory/personal-reply-knowledge.service.js');
const { memoryIndexTerms, memoryQueryTerms } = src('memory/memory-retrieval-terms.js');
const { estimateInputTokens } = src('model-router/input-token-estimate.js');
const { reflectionMaterial, reflectionRequest } = src('reflection/reflection.request.js');
const { q, rows, one, replica, unifiedPerson, newSession } = S;

const uuid = (key) => { const h = createHash('md5').update(key).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20)}`; };
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
let state = 7; const rnd = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
const pick = (l) => l[Math.floor(rnd() * l.length)];
const DIM = 768; const norm = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const randomVector = () => norm(Array.from({ length: DIM }, gauss));
const near = (d) => { const n = randomVector(); return norm(d.map((x, i) => 0.6 * x + 0.8 * n[i])); };
const literal = (v) => `[${v.map((x) => x.toFixed(5)).join(',')}]`;

// ---------------------------------------------------------------------------------------------------------------- the life
const PEOPLE = ['محمود', 'سلمى', 'عم حسن', 'نادر', 'هدى', 'المدير', 'جاري', 'خالتي', 'طارق', 'دينا', 'أستاذ فتحي', 'يوسف', 'مروة', 'ابن عمي', 'زميلي وائل'];
const MATTERS = ['العربية', 'المطبخ', 'الجيم', 'العيادة', 'الفاتورة', 'الدرس', 'البلكونة', 'الكورس', 'المصيف', 'القطة', 'التليفون', 'الدولاب', 'الاجتماع', 'العزومة', 'السباكة', 'الجمعية', 'الرخصة', 'المكتبة', 'النضارة', 'اللاب توب',
  'التكييف', 'الحديقة', 'الفرح', 'الماتش', 'البنك', 'المدرسة', 'الغسالة', 'الرحلة', 'القهوة', 'الورشة'];
const DOES = ['اتفق مع', 'اتكلم مع', 'اختلف مع', 'بيرتب مع', 'سأل', 'مستني رد', 'راح مع', 'اشترى مع', 'خلص مع', 'أجل مع'];
const HOW = ['وكان متضايق شوية', 'وشايف إن الموضوع ماشي كويس', 'ومحتاج يفكر فيه تاني', 'وده فرق معاه', 'وقال إنه هيكمل', 'ومش متأكد من السعر', 'وعايز يخلصه بسرعة', 'والموضوع طول أكتر من اللازم'];
const YEAR = 365 * 86_400_000; const span = Math.max(50 * 86_400_000, (N / 2700) * YEAR); const NOW = Date.now(); const day = (f) => new Date(NOW - 3 * 86_400_000 - span * (1 - f));
const STORIES = [
  { k: 'oud', words: 'العود', ask: 'رجعت أمسك العود تاني النهاردة', other: 'نفسي في حاجة تروق بالي بالليل زي زمان', name: 'العزف' }, { k: 'mill', words: 'المطحنة', ask: 'فيه جديد في المطحنة بتاعة جدي', other: 'ورث العيلة لسه شاغلني', name: 'ورث الجد' },
  { k: 'samar', words: 'سمر', ask: 'سمر كلمتني امبارح', other: 'صاحبتي القديمة ظهرت بعد غياب', name: 'صاحبة قديمة' }, { k: 'asthma', words: 'الربو', ask: 'الربو تاعبني من الصبح', other: 'نفسي ضيق وأنا طالع السلم', name: 'التنفس' },
  { k: 'novel', words: 'الرواية', ask: 'كتبت صفحتين في الرواية', other: 'الكتابة واقفة معايا', name: 'الكتابة' }, { k: 'aswan', words: 'أسوان', ask: 'لسه بفكر أنقل أسوان', other: 'زهقت من القاهرة وعايز أبعد', name: 'النقل' }];
const memories = []; const contexts = [];
const add = (m) => { memories.push({ id: uuid(`m:${m.key}`), ended: null, expires: null, old: null, status: 'ACTIVE', ...m }); return memories.at(-1); };
const storyVectors = new Map(STORIES.map((s) => [s.k, randomVector()]));
for (const [i, s] of STORIES.entries()) {
  const at = (f) => day(Math.min(0.97, f + i * 0.01)); const v = storyVectors.get(s.k); const base = { story: s.k, dir: v, topic: s.k };
  const m = [add({ ...base, key: `${s.k}1`, part: 'NOW', content: `${s.words} بالنسبة له حاجة كبيرة من وهو صغير`, at: at(0.02) }),
    add({ ...base, key: `${s.k}2`, part: 'OLD', status: 'SUPERSEDED', content: `ناوي يكمل في موضوع ${s.words} لوحده`, at: at(0.15) }),
    add({ ...base, key: `${s.k}3`, part: 'NOW', content: `هيكمل في موضوع ${s.words} مع أخوه مش لوحده`, at: at(0.4) }),
    add({ ...base, key: `${s.k}4`, part: 'ENDED', content: `كان زعلان من أخوه بسبب ${s.words}`, at: at(0.25), ended: at(0.7) }),
    add({ ...base, key: `${s.k}5`, part: 'PASSED', content: `عنده ميعاد مهم يخص ${s.words} الأسبوع ده`, at: at(0.6), expires: at(0.6).getTime() + 7 * 86_400_000 }),
    add({ ...base, key: `${s.k}6`, part: 'NOW', content: `قرر ياخد خطوة جديدة في موضوع ${s.words} بعد تردد طويل`, at: at(0.85) })];
  m[2].old = m[1].id;
  contexts.push({ id: uuid(`c:${s.k}`), name: s.name, description: `${s.words} خيط قديم في حياته؛ بدأ لوحده وبعدين مع أخوه، وكان بينهم زعل بسببه.`, at: at(0.5), links: [m[0], m[2], m[3]].map((x) => x.id), story: s.k });
}
const topics = Math.max(8, Math.min(300, Math.round(10 + N / 30))); const fillers = Array.from({ length: topics }, (_, i) => ({ k: `t${i}`, dir: randomVector(), words: [MATTERS[i % MATTERS.length], pick(PEOPLE)] }));
for (let i = memories.length; i < N; i += 1) {
  const t = fillers[i % topics]; const f = rnd() * 0.98; const at = day(f); const r = rnd();
  const m = add({ key: `f${i}`, topic: t.k, dir: t.dir, content: `${pick(DOES)} ${rnd() < 0.6 ? t.words[1] : pick(PEOPLE)} في موضوع ${t.words[0]} ${pick(HOW)} (${100 + Math.floor(rnd() * 900)})`, at });
  if (r < 0.2) m.ended = day(f + (0.98 - f) * rnd()); else if (r < 0.26) m.expires = at.getTime() + (3 + Math.floor(rnd() * 20)) * 86_400_000; else if (r < 0.32) m.status = 'SUPERSEDED';
}
for (let i = 0; i < Math.round(N / 25); i += 1) {
  const t = fillers[i % topics]; const mine = memories.filter((m) => m.topic === t.k && m.status === 'ACTIVE' && m.expires === null).slice(i / topics | 0, (i / topics | 0) + 5);
  if (mine.length > 0) contexts.push({ id: uuid(`c:${i}`), name: `${t.words[0]} مع ${t.words[1]} ${i}`, description: `موضوع ${t.words[0]} مع ${t.words[1]} واخد من وقته، ${pick(HOW)}، ${pick(HOW)}، ${pick(HOW)}، ${pick(HOW)}.`, at: new Date(Math.max(...mine.map((m) => +(m.ended ?? m.at))) + 60_000), links: mine.map((m) => m.id) });
}

// --------------------------------------------------------------------------------------------------------------- laying it in
const say = (t) => process.stderr.write(`${t}\n`);
await S.a.connect();
const user = await unifiedPerson(); const json = (list) => JSON.stringify(list);
const growth = (await one("SELECT to_regprocedure('cognition_private.first_said_at_v1(uuid,uuid)') IS NOT NULL AS g")).g;
const each = 2; const turns = []; // about two things learned from a message: 74 items per 100 messages, half of them theirs
memories.sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1));
memories.forEach((m, i) => { const n = Math.floor(i / each); if (turns[n] === undefined) turns[n] = { id: uuid(`t:${n}`), x: uuid(`x:${n}`), s: uuid(`s:${Math.floor(n / 8)}`), at: m.at }; m.x = turns[n].x; });
await replica(async () => {
  await q(`INSERT INTO public.conversation_sessions (id, user_id, status, channel) SELECT DISTINCT s, $2::uuid, 'ACTIVE', 'TEXT' FROM jsonb_to_recordset($1) r(s uuid)`, [json(turns), user]);
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at, created_at)
           SELECT id, s, $2, 'USER', 'COMPLETED', 'كلام اصطناعي', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', at, at FROM jsonb_to_recordset($1) r(id uuid, s uuid, at timestamptz)`, [json(turns), user]);
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path, safety_disposition, state, current_stage, attempt_count, outcome_code, terminal_at)
           SELECT x, gen_random_uuid(), $2, s, id, '2.0', 'FAST', 'ALLOW', 'COMPLETED', 'VERIFIER_UNIFIED', 1, 'COMPLETED', at FROM jsonb_to_recordset($1) r(id uuid, x uuid, s uuid, at timestamptz)`, [json(turns), user]);
  await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status, version, created_at, updated_at, expires_at, supersedes_memory_id)
           SELECT id, $2, 'USER', 'PERSONAL_FACT', content, 'USER_STATED', 0.9, 0.6, status, 1, at, at, expires, old FROM jsonb_to_recordset($1) r(id uuid, content text, status text, at timestamptz, expires timestamptz, old uuid)`,
  [json(memories.map((m) => ({ ...m, dir: undefined, expires: m.expires === null ? null : new Date(m.expires) }))), user]);
  await q(`INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, temporal, key_version, created_at, last_stated_at, restated_count, ended_at, ended_execution_id)
           SELECT id, $2, true, CASE WHEN ended IS NULL THEN 'CURRENT' ELSE 'PAST' END, 1, at, at, 0, ended, CASE WHEN ended IS NOT NULL THEN x END FROM jsonb_to_recordset($1) r(id uuid, at timestamptz, ended timestamptz, x uuid)`, [json(memories.map((m) => ({ id: m.id, at: m.at, ended: m.ended, x: m.x }))), user]);
  await q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id, created_at) SELECT id, $2, 'SELF', 'FIRST_PERSON_CAPTURE', x, at FROM jsonb_to_recordset($1) r(id uuid, x uuid, at timestamptz)`,
    [json(memories.map((m) => ({ id: m.id, x: m.x, at: m.at }))), user]);
  await q(`INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) SELECT id, $2, term FROM jsonb_to_recordset($1) r(id uuid, term text)`,
    [json(memories.filter((m) => m.status === 'ACTIVE').flatMap((m) => [...new Set(memoryIndexTerms(m.content, []))].map((term) => ({ id: m.id, term })))), user]);
  const live = memories.filter((m) => m.status === 'ACTIVE');
  for (let i = 0; i < live.length; i += 500) {
    await q(`INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, memory_id, embedding_model, dimensions, text_format, content_sha256, embedding)
             SELECT $2, 'MEMORY_ITEM', id, id, 'text-embedding-3-small', 768, 1, h, v::extensions.vector FROM jsonb_to_recordset($1) r(id uuid, h text, v text)`, [json(live.slice(i, i + 500).map((m) => ({ id: m.id, h: sha(m.content), v: literal(near(m.dir)) }))), user]);
  }
  await q(`INSERT INTO cognition_private.living_contexts (id, user_id, name, description, state, version, created_at, updated_at) SELECT id, $2, name, description, 'OPEN', 1, at, at FROM jsonb_to_recordset($1) r(id uuid, name text, description text, at timestamptz)`, [json(contexts), user]);
  await q(`INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id, added_at) SELECT c, $2, 'MEMORY', m, at FROM jsonb_to_recordset($1) r(c uuid, m uuid, at timestamptz)`, [json(contexts.flatMap((c) => c.links.map((m) => ({ c: c.id, m, at: c.at })))), user]);
  if (growth) await q(`UPDATE cognition_private.living_contexts c SET rests_memory_ids = r.links, rests_over_ids = r.over, rests_reading_ids = '{}', rests_thread_ids = '{}', rests_unit_ids = '{}', seen_unit_ids = '{}'
                         FROM (SELECT x.id, ARRAY(SELECT jsonb_array_elements_text(x.links)::uuid) AS links, ARRAY(SELECT jsonb_array_elements_text(x.over)::uuid) AS over FROM jsonb_to_recordset($1) x(id uuid, links jsonb, over jsonb)) r WHERE c.id = r.id`,
    [json(contexts.map((c) => ({ id: c.id, links: c.links, over: c.links.filter((id) => { const m = memories.find((x) => x.id === id); return m.ended !== null && m.ended <= c.at; }) })))]);
});
await q('ANALYZE');
const sent = (sql, v = []) => S.server(sql, v);
const store = await one(`SELECT (SELECT count(*) FROM public.memories WHERE user_id = $1)::int AS stored, (SELECT count(*) FROM public.memories WHERE user_id = $1 AND status = 'ACTIVE' AND (expires_at IS NULL OR expires_at > now()))::int AS present,
  (SELECT count(*) FROM public.memories m JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id WHERE m.user_id = $1 AND m.status = 'ACTIVE' AND p.ended_at IS NOT NULL)::int AS ended,
  (SELECT count(*) FROM public.memories WHERE user_id = $1 AND status = 'ACTIVE' AND expires_at <= now())::int AS passed, (SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1)::int AS contexts`, [user]);
say(`laid in ${json(store)}`);

// -------------------------------------------------------------------------------------------------------------------- Reply
const types = new Map(); const open = new Set(); // what the service asked for and did not wait for ends before the next part
async function rpc(name, body) {
  if (!types.has(name)) types.set(name, new Map((await rows("SELECT unnest(p.proargnames) AS n, unnest(ARRAY(SELECT format_type(t, NULL) FROM unnest(p.proargtypes) t)) AS t FROM pg_proc p WHERE p.proname = $1 AND p.pronamespace = 'public'::regnamespace", [name])).filter((r) => r.t !== null).map((r) => [r.n, r.t])));
  const keys = Object.keys(body); const t = types.get(name);
  const work = sent(`SELECT public.${name}(${keys.map((k, i) => `${k} => $${i + 1}::${t.get(k)}`).join(', ')}) AS r`, keys.map((k) => (t.get(k) === 'jsonb' && body[k] !== null ? JSON.stringify(body[k]) : body[k])));
  open.add(work); try { return (await work)[0].r; } finally { open.delete(work); }
}
const byId = new Map(memories.map((m) => [m.id, m])); const REPS = N > 6000 ? 3 : 5;
const pct = (l, p) => { const s = [...l].sort((x, y) => x - y); return s.length === 0 ? null : Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]); };
const seen = []; const ask = async (kind, text, dir, own) => {
  const query = Promise.resolve({ state: 'QUERIED', query: { embedding: near(dir), model: 'text-embedding-3-small', dimensions: 768 } }); const ms = []; let supply; let trace;
  for (let i = 0; i < REPS; i += 1) {
    let inner = 0; const service = new PersonalReplyKnowledgeService({ rpc: async (n, b) => { const t0 = performance.now(); try { return await rpc(n, b); } finally { if (n === 'server_personal_reply_knowledge_v1') inner = performance.now() - t0; } } }, { record: (x) => { trace = x; } });
    supply = await service.supply({ userId: user, sessionId: uuid(`ask:${kind}:${text}:${i}`), turnText: text, query, covered: Promise.resolve(true), budgetTokens: 4096, understandingBudgetTokens: 6144, timeZone: 'Africa/Cairo' });
    ms.push(inner); await new Promise((r) => setTimeout(r, 5)); service.onModuleDestroy();
  }
  if (supply.outcome !== 'SUPPLIED') throw new Error(`the reply was given nothing: ${supply.outcome}`);
  if (process.env.VAULT_SEEN) seen.push({ kind, text, about: supply.knowledge.aboutThisPerson.map(knowledgeLine), inPlay: supply.knowledge.inPlay.map(knowledgeLine) }); // what Luna reads, for the audit
  const items = trace.selected.filter((s) => s.kind === 'MEMORY'); const mine = items.filter((s) => byId.get(s.id)?.topic === own); const parts = new Set(mine.map((s) => byId.get(s.id).part)); const all = [...supply.knowledge.aboutThisPerson, ...supply.knowledge.inPlay];
  return { kind, ms, tokens: all.reduce((n, i) => n + knowledgeItemUnits(i), 0) / 100, items: items.length, own: mine.length, irrelevant: items.length - mine.length, now: mine.filter((s) => byId.get(s.id).part === 'NOW').length, ended: parts.has('ENDED'), passed: parts.has('PASSED'),
    before: all.some((i) => i.before !== undefined && i.before !== null), irrelevantPast: items.filter((s) => { const m = byId.get(s.id); return m.topic !== own && (m.ended !== null || m.expires !== null); }).length, full: supply.overflow.length > 0 };
};
const replies = [];
for (const s of STORIES) { replies.push(await ask('STORY_WORDS', s.ask, storyVectors.get(s.k), s.k)); replies.push(await ask('STORY_MEANING', s.other, storyVectors.get(s.k), s.k)); }
for (let i = 0; i < 6; i += 1) { const t = fillers[(i * 7) % topics]; replies.push(await ask('OTHER_MATTER', `إيه أخبار موضوع ${t.words[0]} مع ${t.words[1]}`, t.dir, t.k)); }
for (const text of ['صباح الخير', 'عامل إيه النهاردة']) replies.push(await ask('GREETING', text, randomVector(), 'none'));
while (open.size > 0) await Promise.allSettled([...open]);
say('replied');

// ------------------------------------------------------------------------------------------------------------------ Reflect
const reflections = [];
for (const [i, s] of STORIES.entries()) {
  const session = await newSession(user); const turn = await R.said(user, session, s.ask, 600 - i); await R.only(user);
  const time = async (work) => { const t0 = performance.now(); const r = await work(); return [r, performance.now() - t0]; };
  const [claimed, claimMs] = await time(() => R.claim()); if (!claimed) throw new Error('nothing to think over');
  const terms = memoryQueryTerms(s.ask); const [raw, materialMs] = await time(() => R.material(claimed, terms));
  const material = await reflectionMaterial(claimed, raw, async (_, ids) => ids); const request = reflectionRequest(material); if (process.env.VAULT_SEEN && i < 2) seen.push({ reflect: s.k, instructions: request.instructions, data: request.data });
  const ids = raw.known.map((k) => k.id); const mine = ids.filter((id) => byId.get(id)?.story === s.k);
  const fresh = { id: uuid(`new:${i}`), content: `كلام جديد عن ${s.words} رقم ${i}` };
  const [done, writeMs] = await time(() => R.complete(claimed, { learned: [{ turnId: turn, command: R.command([fresh]) }], contexts: [{ id: uuid(`c:${s.k}`), created: false, name: null, description: null, closed: false, add: [{ kind: 'MEMORY', id: fresh.id }], remove: [], joins: [] }] }));
  if (done !== 'COMPLETED') throw new Error(`not kept: ${done}`);
  const c = raw.contexts.find((x) => x.id === uuid(`c:${s.k}`));
  reflections.push({ claimMs, materialMs, writeMs, tokens: estimateInputTokens(request.instructions) + estimateInputTokens(request.data), data: estimateInputTokens(request.data), known: ids.length, own: mine.length, now: mine.filter((id) => byId.get(id).part === 'NOW').length,
    ended: mine.some((id) => byId.get(id).part === 'ENDED'), passed: mine.some((id) => byId.get(id).part === 'PASSED'), before: raw.known.some((k) => k.before), irrelevantPast: ids.filter((id) => { const m = byId.get(id); return m !== undefined && m.story !== s.k && (m.ended !== null || m.expires !== null); }).length,
    contexts: raw.contexts.length, described: raw.contexts.filter((x) => x.description).length, storyDescription: Boolean(c?.description), earlier: Boolean(c?.earlier), full: raw.known.reduce((n, k) => n + estimateInputTokens(k.content), 0) > 5400 });
}
const sum = (l, f) => Math.round(l.reduce((n, x) => n + Number(f(x)), 0) / Math.max(1, l.length) * 10) / 10; const kinds = {};
for (const kind of [...new Set(replies.map((r) => r.kind))]) { const l = replies.filter((r) => r.kind === kind); const ms = l.flatMap((r) => r.ms);
  kinds[kind] = { n: l.length, msMedian: pct(ms, 0.5), msP95: pct(ms, 0.95), tokens: sum(l, (r) => r.tokens), items: sum(l, (r) => r.items), own: sum(l, (r) => r.own), nowOf3: sum(l, (r) => r.now), ended: l.filter((r) => r.ended).length, passed: l.filter((r) => r.passed).length, before: l.filter((r) => r.before).length,
    irrelevant: sum(l, (r) => r.irrelevant), irrelevantPast: sum(l, (r) => r.irrelevantPast), full: l.filter((r) => r.full).length }; }
const f = reflections; const reflect = { n: f.length, claimMs: pct(f.map((r) => r.claimMs), 0.5), materialMs: pct(f.map((r) => r.materialMs), 0.5), materialMax: pct(f.map((r) => r.materialMs), 1), writeMs: pct(f.map((r) => r.writeMs), 0.5), writeMax: pct(f.map((r) => r.writeMs), 1), tokens: sum(f, (r) => r.tokens), data: sum(f, (r) => r.data),
  known: sum(f, (r) => r.known), own: sum(f, (r) => r.own), nowOf3: sum(f, (r) => r.now), ended: f.filter((r) => r.ended).length, passed: f.filter((r) => r.passed).length, before: f.filter((r) => r.before).length, irrelevantPast: sum(f, (r) => r.irrelevantPast), contexts: sum(f, (r) => r.contexts), described: sum(f, (r) => r.described),
  storyDescription: f.filter((r) => r.storyDescription).length, earlier: f.filter((r) => r.earlier).length, full: f.filter((r) => r.full).length };
if (process.env.VAULT_SEEN) writeFileSync(process.env.VAULT_SEEN, JSON.stringify(seen, null, 1));
writeFileSync(outFile, JSON.stringify({ items: N, version: growth ? 'AFTER' : 'BEFORE', life: sha(JSON.stringify(memories.map((m) => [m.id, m.content, m.status]))).slice(0, 12), store, reply: kinds, reflect }, null, 1));
console.log(JSON.stringify({ items: N, version: growth ? 'AFTER' : 'BEFORE', store, reply: kinds, reflect }));
await S.a.end();
