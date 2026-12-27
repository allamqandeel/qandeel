// QAN-BL-INTEL-52 (i) — a new fact that rests on another new fact of the same reflection: kept with its link, or refused. Operator-only and FREE:
// a disposable local database (127.0.0.1:55840, i52_*), the REAL reflection (its claim, material, validator, worker and one commit) over the
// PostgREST stand-in of CTKL-01, and a scripted answer where the model would be. It proves what engineering does with such an answer; it says
// nothing about what the real Luna would answer.
//
//   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55840/i52_x ts-node scripts/intel-semantic-review-01/intel-52/what-rests-on-what.ts [scene]
//
// Every scene is one person. The process ends with 1 if any failed. On the code from before the correction the first scenes fail: that is the
// negative control. The same file runs on the final Stage 6 and the final Stage 7.
import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { PostgrestEmulator, userToken } from '../../ctkl-01/memory/postgrest-emulator';
import { CognitionGateService } from '../../../apps/api/src/cognition/cognition-gate.service';
import { SupabaseServiceRoleApiService } from '../../../apps/api/src/conversation/supabase-service-role-api.service';
import { reflectOnce, REFLECTION_POLICY, type ReflectionDeps } from '../../../apps/api/src/reflection/reflection.worker';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const emu = new PostgrestEmulator(process.env.DATABASE_URL ?? '', { prefixes: ['i52_'] });
emu.install();
const api = new SupabaseServiceRoleApiService();
const gate = new CognitionGateService(api);
const q = (sql: string, v: unknown[] = []): Promise<Json[]> => emu.owner(sql, v);
const TEXT = 'COGNITIVE_ANALYSIS_V9352';
const NOTHING = { passing: [], facts: [], knownChanges: [], labels: [], readings: [], readingMoves: [], matters: [], contexts: [], note: null, comeBack: [], topics: [], reattributions: [], openMatters: [], topicActs: [] };
const command = async (name: string, ...values: unknown[]) => (await emu.asService(`SELECT * FROM public.${name}(${values.map((_, i) => `$${i + 1}`).join(', ')})`, values))[0] as Json;

interface Person { user: string; session: string; said: string[] }
async function person(): Promise<Person> {
  const [user, session] = [randomUUID(), randomUUID()];
  await q('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  assert.equal((await command('server_grant_cognitive_consent_v1', user, randomUUID(), TEXT)).outcome, 'GRANTED');
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [session, user]);
  return { user, session, said: [] };
}
/** Their messages, read and recorded as the product records them; `ago` in seconds. Fixture only. */
async function says(p: Person, lines: string[], from = 2_000, step = 60): Promise<void> {
  await q("UPDATE cognition_private.unified_people SET since = CASE WHEN user_id = $1 THEN clock_timestamp() - interval '5 days' ELSE 'infinity' END", [p.user]);
  const c = await emu.pool.connect();
  try {
    await c.query('BEGIN'); await c.query("SET LOCAL session_replication_role = 'replica'");
    let asked = '';
    let [{ at }] = (await c.query('SELECT coalesce(max(session_position), 0)::int AS at FROM public.conversation_units WHERE session_id = $1', [p.session])).rows as Json[];
    for (const [i, line] of lines.flatMap((text) => [text, `رد على ${text}`]).entries()) {
      const [id, batch, role, when] = [randomUUID(), randomUUID(), i % 2 === 0 ? 'USER' : 'ASSISTANT', new Date(Date.now() - (from - Math.floor(i / 2) * step - (i % 2)) * 1000).toISOString()];
      await c.query("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, source_turn_id, completed_at, created_at, updated_at) VALUES ($1, $2, $3, $4, 'COMPLETED', $5, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', $6, $7, $7, $7)", [id, p.session, p.user, role, line, role === 'USER' ? null : asked, when]);
      await c.query('INSERT INTO cognition_private.evidence_epochs (evidence_id, user_id, epoch, analysis_permitted) SELECT $1, $2, h.epoch, true FROM cognition_private.consent_heads h WHERE h.user_id = $2 ON CONFLICT DO NOTHING', [id, p.user]);
      at += 1;
      await c.query(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
        VALUES ($1, $2, $3, $4, sha256(convert_to($4::uuid::text, 'UTF8')), sha256(convert_to($5, 'UTF8')), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, p.user, p.session, id, line]);
      await c.query(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
        VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, char_length($7), $7, sha256(convert_to($7, 'UTF8')), $8)`, [randomUUID(), p.user, p.session, id, batch, role, line, at]);
      if (role === 'USER') {
        asked = id; p.said.push(id);
        await c.query(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage, outcome_code, terminal_at, processing_path, safety_disposition)
          VALUES ($1, $2, $3, $4, $5, '2.0', 'COMPLETED', 'INTEL52_CASE', 'COMPLETED', $6, 'FAST', 'ALLOW')`, [randomUUID(), randomUUID(), p.user, p.session, id, when]);
      }
    }
    await c.query('INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3) ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp', [p.session, p.user, at]);
    await c.query("INSERT INTO public.session_historical_coverage (session_id, user_id, coverage_state) VALUES ($1, $2, 'COVERED') ON CONFLICT DO NOTHING", [p.session, p.user]);
    await c.query('INSERT INTO public.session_historical_baselines (session_id, user_id, baseline_world_version) VALUES ($1, $2, 0) ON CONFLICT DO NOTHING', [p.session, p.user]);
    await c.query('COMMIT');
  } catch (error) { await c.query('ROLLBACK'); throw error; } finally { c.release(); }
}

/** Everything the database holds of one person, table by table: what a save that failed must leave as it was. */
let owned: string[] = [];
async function everything(user: string): Promise<Record<string, string>> {
  if (owned.length === 0) owned = (await q(`SELECT format('%I.%I', n.nspname, c.relname) AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'user_id' AND NOT a.attisdropped
    WHERE c.relkind = 'r' AND n.nspname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1`)).map((row) => row.t);
  const [row] = await q(`SELECT ${[...owned.map((t, i) => `(SELECT count(*) || ':' || md5(coalesce(string_agg(md5(x::text), '' ORDER BY md5(x::text)), '')) FROM ${t} x WHERE x.user_id = $1) AS t${i}`),
    '(SELECT count(*) || \':\' || md5(coalesce(string_agg(md5(x::text), \'\' ORDER BY md5(x::text)), \'\')) FROM cognition_private.memory_evidence_sources x JOIN public.memories m ON m.id = x.memory_id WHERE m.user_id = $1) AS sources'].join(', ')}`, [user]);
  return row;
}

interface Run { result: string; audit: Json; requests: number; saves: { ok: boolean; before: Record<string, string>; after: Record<string, string> }[]; source: Json }
interface More { hide?: string[]; between?: () => Promise<unknown>; beforeSave?: () => Promise<unknown> }
/** One reflection on what is due, answered by `answer`; `hide`: known items the request is not given; `between`: what happens after Luna answered. */
async function think(p: Person, answer: (source: Json) => object, more: More = {}): Promise<Run> {
  const run: Run = { result: '', audit: {}, requests: 0, saves: [], source: null };
  const deps = {
    rpc: async (name: string, body: Record<string, unknown>) => {
      if (name !== 'server_complete_reflection_v1') {
        const value = await api.rpc<Json>(name, body);
        return name === 'server_reflection_material_v1' && more.hide ? { ...value, known: value.known.filter((fact: Json) => !more.hide?.includes(fact.id)) } : value;
      }
      const before = await everything(p.user);
      try { const value = await api.rpc(name, body); run.saves.push({ ok: true, before, after: await everything(p.user) }); return value; } catch (error) { run.saves.push({ ok: false, before, after: await everything(p.user) }); throw error; }
    },
    gate, permits: { acquire: async () => ({ release: async () => undefined }) }, topics: {},
    client: () => ({ complete: async (request: Json) => { run.requests += 1; run.source = JSON.parse(/<reflection_source>([\s\S]*?)<\/reflection_source>/u.exec(String(request.data))?.[1] as string);
      const content = JSON.stringify({ ...NOTHING, ...answer(run.source) }); await more.between?.(); return { content }; } }),
    observe: (result: string, audit: Json) => { run.audit = audit; run.result = result; if (process.env.DBG) console.log(result, JSON.stringify(audit), JSON.stringify(run.source?.units)); },
  } as unknown as ReflectionDeps;
  await reflectOnce(deps, { ...REFLECTION_POLICY, quietMs: 300_000 });
  return run;
}
const fact = (ref: string, units: string[], statement: string, from: string[] = [], more: object = {}) => ({ ref, units, from, statement, owner: 'SELF', personName: null, personRelation: null, modality: 'STATED', temporal: 'CURRENT', days: null, asked: false, type: 'PERSONAL_FACT', slot: null, keys: ['اصطناعي'], ...more });
const reading = (ref: string, statement: string, supports: string[]) => ({ ref, statement, supports, contradicts: [], grewFrom: [] });
/** U# of the person's messages, in order. */
const mine = (source: Json): string[] => source.units.filter((unit: Json) => unit.speaker === 'USER').map((unit: Json) => unit.ref);
const knownRef = (source: Json, says: string): string => { const found = source.known.find((entry: Json) => entry.content === says); assert.ok(found, `given: ${says}`); return found.ref; };

interface Held { id: string; status: string; memories: string[]; turns: string[]; learnedFrom: string; day: string; world: number; sp: number | null }
const held = async (p: Person): Promise<Map<string, Held>> => new Map((await q(`SELECT m.content, m.id, m.status,
    ARRAY(SELECT s.source_memory_id FROM cognition_private.memory_evidence_sources s WHERE s.memory_id = m.id AND s.source_memory_id IS NOT NULL ORDER BY 1) AS memories,
    ARRAY(SELECT s.source_turn_id FROM cognition_private.memory_evidence_sources s WHERE s.memory_id = m.id AND s.source_turn_id IS NOT NULL ORDER BY 1) AS turns,
    (SELECT o.origin_turn_id FROM public.memory_source_origin_v1(m.user_id, m.id) o) AS learned_from, coalesce(f.last_stated_at, m.created_at) AS said,
    e.world_version::int AS world, e.session_position AS sp
  FROM public.memories m LEFT JOIN public.memory_retrieval_profiles f ON f.memory_id = m.id LEFT JOIN public.historical_material_events e ON e.memory_id = m.id AND e.event_kind = 'CREATED' WHERE m.user_id = $1`, [p.user]))
  .map((row) => [row.content, { id: row.id, status: row.status, memories: row.memories, turns: row.turns, learnedFrom: row.learned_from, day: new Date(row.said).toISOString(), world: row.world, sp: row.sp }]));
const servable = async (p: Person, id: string): Promise<boolean> => (await q('SELECT s FROM cognition_private.servable_memory_ids_v1($1, $2::uuid[]) s', [p.user, [id]])).length === 1;
const forget = async (p: Person, id: string) => { await q('SELECT 1 FROM public.server_mark_memory_deleted_v1($1, $2)', [p.user, id]); await emu.asService('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4::uuid[])', [p.user, randomUUID(), 'MEMORY', [id]]); };
const readings = (p: Person) => q('SELECT h.id, h.statement, h.supporting_evidence_ids AS supports, e.world_version::int AS world FROM public.hypotheses h LEFT JOIN public.historical_reading_events e ON e.hypothesis_id = h.id AND e.event_kind = \'CREATED\' WHERE h.user_id = $1', [p.user]);
const evidenceIds = (value: string[]) => value.map((id) => String(id).replace(/^memory:/u, '')).sort();
/** The person removes what one of their messages said. */
const removeWords = async (p: Person, turnId: string) => { const units = (await q('SELECT id FROM public.conversation_units WHERE source_turn_id = $1', [turnId])).map((row) => row.id); assert.equal((await emu.asService('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4::uuid[])', [p.user, randomUUID(), 'UNIT', units]))[0].outcome, 'SUPPRESSED'); };
/** What Replay is made from: the conversation as it stood at one of its moments (0072), read as its owner. */
const moment = async (p: Person, tc: number): Promise<Json> => { const c = await emu.pool.connect(); try { await c.query('BEGIN'); await c.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: p.user, role: 'authenticated' })]); return (await c.query('SELECT to_jsonb(x) AS v FROM public.get_session_historical_projection_v1($1, $2) x', [p.session, tc])).rows[0].v; } finally { await c.query('ROLLBACK'); c.release(); } };
const learnt = async (p: Person) => Number((await q('SELECT count(*)::int AS n FROM cognition_private.learned_turns WHERE user_id = $1', [p.user]))[0].n);

// A loan, a shame, a return: the shape of the answer that lost four of its six facts and three of its five supports.
const LIFE = ['أبويا سلفني فلوس للمشروع', 'المشروع خسر', 'بعدت عن أبويا', 'مكسوف أقوله', 'روحتله النهارده', 'واتفقنا أسدد على مهلي'];
const SIX = (u: string[]) => [fact('N1', [u[0], u[1]], 'أبويا سلفني فلوس لمشروع والمشروع خسر'), fact('N2', [u[2], u[3]], 'بعدت عن أبويا عشان مكسوف من الفلوس', ['N1']), fact('N3', [u[3]], 'ما قلتلوش إن الفلوس راحت', ['N1', 'N2']),
  fact('N4', [u[4]], 'روحت لأبويا وحكيتله', ['N3']), fact('N5', [u[5]], 'هسدد لأبويا على مهلي', ['N1', 'N4']), fact('N6', [u[2]], 'بحب الطبيخ')];
const FIVE = [reading('Q1', 'اللي باعده عن أبوه الكسوف مش الزعل', ['N1', 'N2', 'N3', 'N4', 'N5'])];

const scenes: [string, () => Promise<void>][] = [
  ['01 02 04 the six facts, their links step by step, and the five supports', async () => {
    const p = await person(); await says(p, LIFE); const run = await think(p, (s) => ({ facts: SIX(mine(s)), readings: FIVE }));
    assert.equal(run.result, 'LEARNED', JSON.stringify(run.audit)); const at = await held(p); assert.equal(at.size, 6);
    const [n1, n2, n3, n4, n5, n6] = SIX(['', '', '', '', '', '']).map((entry) => at.get(`${entry.statement}.`) as Held);
    assert.deepEqual([n2.memories, n3.memories, n4.memories, n5.memories, n6.memories], [[n1.id], [n1.id, n2.id].sort(), [n3.id], [n1.id, n4.id].sort(), []]);
    const [r] = await readings(p); assert.deepEqual(evidenceIds(r.supports), [n1, n2, n3, n4, n5].map((entry) => entry.id).sort());
    assert.deepEqual([run.requests, run.saves.length, await learnt(p)], [1, 1, 6], 'one request, one save, every message thought over');
  }],
  ['03 seven kinds of nothing to rest on are refused; the rest is kept', async () => {
    const p = await person(); await says(p, LIFE);
    const run = await think(p, (s) => { const u = mine(s); return { facts: [fact('N1', [u[0]], 'معلومة سليمة'), fact('N2', [u[1]], 'على مجهول', ['N99']), fact('N3', [u[1]], 'على نفسها', ['N3']), fact('N4', [u[1]], 'دايرة أولى', ['N5']), fact('N5', [u[1]], 'دايرة تانية', ['N4']),
      fact('N6', [u[1]], 'على اللي بعدها', ['N8']), fact('N7', [], 'من غير كلام منه', ['N1']), fact('N8', [u[2]], 'معلومة سليمة تانية'), fact('N9', [u[2]], 'على مرفوض', ['N7']), fact('N10', [u[2]], 'على معروف مش موجود', ['K77'])], readings: [reading('Q1', 'فهم على السليم', ['N1', 'N2', 'N7', 'N8', 'N9'])] }; });
    const at = await held(p); assert.deepEqual([...at.keys()].sort(), ['معلومة سليمة.', 'معلومة سليمة تانية.'].sort(), JSON.stringify(run.audit));
    assert.deepEqual([run.audit['fact:EVIDENCE_UNKNOWN'], run.audit['fact:NOT_FROM_THE_PERSON'], evidenceIds((await readings(p))[0].supports)], [7, 1, [...at.values()].map((entry) => entry.id).sort()]);
  }],
  ['03b words that were forgotten reach nothing through a chain', async () => {
    const p = await person(); await says(p, LIFE.slice(0, 3));
    await removeWords(p, p.said[0]);
    const run = await think(p, (s) => { const open = mine(s); assert.equal(open.length, 2, 'the words are not even given');
      return { facts: [fact('N1', ['U6'], 'من كلام اتنسى'), fact('N2', [open[0]], 'مبنية عليه', ['N1']), fact('N3', [open[0]], 'سليمة')] }; });
    assert.deepEqual([...(await held(p)).keys()], ['سليمة.'], JSON.stringify(run.audit));
  }],
  ['05 06 13 the database holds no such source: all of it undone, then saved once without that link, with no other request', async () => {
    const p = await person(); await says(p, ['ساكن في طنطا']); await think(p, (s) => ({ facts: [fact('N1', mine(s), 'ساكن في طنطا')] })); const [old] = [...(await held(p)).values()];
    await says(p, ['لسه في طنطا', 'الشغل بعيد', 'بدور على شقة'], 900);
    const run = await think(p, (s) => { const u = mine(s); return { facts: [fact('N1', [u[0]], 'ساكن في طنطا'), fact('N2', [u[1]], 'الشغل بعيد عن طنطا', ['N1']), fact('N3', [u[2]], 'بيدور على شقة')], readings: [reading('Q1', 'المشوار تاعبه', ['N1', 'N2', 'N3'])] }; }, { hide: [old.id] });
    assert.equal(run.result, 'LEARNED', JSON.stringify(run.audit)); assert.deepEqual(run.saves.map((save) => save.ok), [false, true]);
    assert.deepEqual(run.saves[0].after, run.saves[0].before, 'the save that failed left nothing, in any table'); assert.deepEqual(run.saves[1].before, run.saves[0].before);
    const at = await held(p); assert.deepEqual([...at.keys()].sort(), ['ساكن في طنطا.', 'بيدور على شقة.'].sort()); assert.equal(at.get('ساكن في طنطا.')?.id, old.id, 'nothing twice');
    assert.equal(run.requests, 1); assert.equal(await learnt(p), 4);
    assert.deepEqual([run.audit['partly:SAVED_WITHOUT_NEW_SOURCES'], run.audit['partly:FACTS_LOST'], run.audit['partly:SUPPORTS_LOST']], [1, 1, 1], 'what was not kept is said');
  }],
  ['05b what was known before and is deleted while Luna answers: nothing resting on it is saved, and nothing of the answer', async () => {
    // Forgotten: the product's own way (the mark and the deletion are one, 0249). Deleted without a mark is no way of the product: the second line of defence.
    for (const [how, cites, expected] of [['forgotten', 'N1', ['DISCARDED', 1]], ['deleted', 'N1', ['LEFT_FOR_RETRY', 2]], ['deleted', 'N2', ['LEFT_FOR_RETRY', 1]]] as const) {
      const p = await person(); await says(p, ['عندي أخ', 'اسمه كريم']); await think(p, (s) => ({ facts: [fact('N1', [mine(s)[0]], 'عنده أخ')] })); const old = (await held(p)).get('عنده أخ.') as Held;
      await says(p, ['كريم مسافر', 'وحشني'], 900);
      const run = await think(p, (s) => { const u = mine(s); const k = knownRef(s, 'عنده أخ.'); return { facts: [fact('N1', [u[0]], 'أخوه مسافر', cites === 'N1' ? [k] : []), fact('N2', [u[1]], 'واحشه أخوه', cites === 'N2' ? ['N1', k] : ['N1']), fact('N3', [u[1]], 'سليمة')] }; },
        { between: () => (how === 'forgotten' ? forget(p, old.id) : q('SELECT 1 FROM public.server_mark_memory_deleted_v1($1, $2)', [p.user, old.id])) });
      assert.deepEqual([run.result, run.saves.length, run.requests], [...expected, 1], `${how} ${cites}: ${JSON.stringify(run.audit)}`);
      for (const save of run.saves.filter((entry) => !entry.ok)) assert.deepEqual(save.after, save.before);
      assert.deepEqual([...(await held(p)).values()].filter((entry) => entry.status === 'ACTIVE'), []);
    }
  }],
  ['07 written twice, or repeating what is known: one item, and what rests on it is kept', async () => {
    const p = await person(); await says(p, LIFE.slice(0, 2)); await think(p, (s) => ({ facts: [fact('N1', [mine(s)[0]], 'أبوه سلفه')] })); await says(p, LIFE.slice(2, 5), 900);
    const run = await think(p, (s) => { const u = mine(s); return { facts: [fact('N1', [u[0]], 'أبوه سلفه'), fact('N2', [u[1]], 'مكسوف من أبوه', ['N1']), fact('N3', [u[2]], 'مكسوف من أبوه', ['N1']), fact('N4', [u[2]], 'عايز يصالحه', ['N3'])], readings: [reading('Q1', 'الدين واقف بينهم', ['N1', 'N3', 'N4'])] }; });
    const at = await held(p); assert.equal(at.size, 3, JSON.stringify(run.audit)); const [a, b, c] = ['أبوه سلفه.', 'مكسوف من أبوه.', 'عايز يصالحه.'].map((says_) => at.get(says_) as Held);
    assert.deepEqual([b.memories, c.memories, evidenceIds((await readings(p))[0].supports)], [[a.id], [b.id], [a.id, b.id, c.id].sort()]); assert.equal(run.saves.length, 1);
  }],
  ['08 forgetting the first one reaches the whole chain', async () => {
    const p = await person(); await says(p, LIFE); await think(p, (s) => ({ facts: SIX(mine(s)), readings: FIVE })); const at = await held(p); const ids = SIX(['', '', '', '', '', '']).map((entry) => (at.get(`${entry.statement}.`) as Held).id);
    assert.deepEqual(await Promise.all(ids.map((id) => servable(p, id))), [true, true, true, true, true, true]);
    await forget(p, ids[0]); assert.deepEqual(await Promise.all(ids.map((id) => servable(p, id))), [false, false, false, false, false, true], 'only what rested on nothing of it is still given');
    await says(p, ['كلام جديد'], 900); const later = await think(p, () => ({})); assert.deepEqual(later.source.known.map((entry: Json) => entry.content), ['بحب الطبيخ.'], 'and Luna is not given it again');
  }],
  ['09 correcting the first one holds what rests on it for review', async () => {
    const p = await person(); await says(p, LIFE); await think(p, (s) => ({ facts: SIX(mine(s)) })); await says(p, ['لا ده عمي اللي سلفني'], 900);
    const run = await think(p, (s) => { const { ref: _ref, ...right } = fact('', mine(s), 'عمي سلفني فلوس لمشروع والمشروع خسر'); return { knownChanges: [{ item: knownRef(s, 'أبويا سلفني فلوس لمشروع والمشروع خسر.'), change: 'CORRECTED', units: mine(s), correction: right }] }; });
    assert.equal(run.audit['known:CORRECTED'], 1, JSON.stringify(run.audit)); await says(p, ['كلام'], 800); const later = await think(p, () => ({}));
    const pending = (await q('SELECT m.content FROM public.memories m WHERE m.user_id = $1 AND m.id IN (SELECT r FROM cognition_private.memories_pending_review_v1($1) r)', [p.user])).map((row) => row.content).sort();
    assert.deepEqual(pending, ['بعدت عن أبويا عشان مكسوف من الفلوس.', 'ما قلتلوش إن الفلوس راحت.', 'هسدد لأبويا على مهلي.'].sort(), 'what rested on it is held until it is looked at again');
    const at = await held(p); for (const content of pending) assert.equal(await servable(p, (at.get(content) as Held).id), false, 'and is given to no reply meanwhile');
    process.stdout.write(`     of the ${pending.length} held for review, the next reflection was given ${later.source.known.filter((entry: Json) => pending.includes(entry.content)).length}\n`);
  }],
  ['10 a message deleted between Luna\'s answer and the saving leaves nothing of itself', async () => {
    const p = await person(); await says(p, LIFE);
    const run = await think(p, (s) => ({ facts: SIX(mine(s)), readings: FIVE }), { between: () => removeWords(p, p.said[0]) });
    assert.equal(run.result, 'DISCARDED', JSON.stringify(run.audit)); assert.deepEqual([(await held(p)).size, (await readings(p)).length, run.requests, run.saves.length], [0, 0, 1, 1]);
  }],
  ['11 no agreement, no saving; and nothing of anybody else', async () => {
    const p = await person(); await says(p, LIFE); const run = await think(p, (s) => ({ facts: SIX(mine(s)) }), { between: () => command('server_withdraw_cognitive_consent_v1', p.user, randomUUID()) });
    assert.notEqual(run.result, 'LEARNED'); assert.equal((await held(p)).size, 0); assert.equal(run.saves.length, 1, 'never tried again');
    const [other, me] = [await person(), await person()]; await says(other, ['سري']); await think(other, (s) => ({ facts: [fact('N1', mine(s), 'سر حد تاني')] })); const theirs = (await held(other)).get('سر حد تاني.') as Held;
    await says(me, ['كلامي']); const own = await think(me, (s) => ({ facts: [fact('N1', mine(s), 'كلامي'), fact('N2', mine(s), 'مبنية على حد تاني', [theirs.id])] }));
    assert.deepEqual([...(await held(me)).keys()], ['كلامي.'], JSON.stringify(own.audit)); assert.ok(!JSON.stringify(own.source).includes('سر حد تاني'));
    assert.equal((await emu.asUser(me.user, 'SELECT id FROM public.memories WHERE id = $1', [theirs.id])).length, 0); assert.ok(userToken(me.user));
  }],
  ['12 the past: its own message and day are kept, and nothing is there before what it rests on', async () => {
    const p = await person(); await says(p, LIFE);
    // The first listed is said last: what rests on it was said before it.
    await think(p, (s) => { const u = mine(s); return { facts: [fact('N1', [u[5]], 'هيسدد على مهله'), fact('N2', [u[0]], 'أبوه سلفه', ['N1'])], readings: [reading('Q1', 'الدين أهدى دلوقتي', ['N1', 'N2'])] }; });
    const at = await held(p); const [support, dependent] = [at.get('هيسدد على مهله.') as Held, at.get('أبوه سلفه.') as Held];
    assert.deepEqual([dependent.memories, dependent.turns, dependent.learnedFrom], [[support.id], [p.said[0]], p.said[5]], 'the message it was said in is among its sources');
    const [{ day }] = await q('SELECT created_at AS day FROM public.conversation_turns WHERE id = $1', [p.said[0]]); assert.equal(dependent.day.slice(0, 10), new Date(day).toISOString().slice(0, 10));
    const [r] = await readings(p); assert.ok(support.world <= dependent.world && dependent.world <= r.world, 'the record of when each could be shown');
    const last = (await q('SELECT current_sp AS sp FROM public.session_semantic_clocks WHERE session_id = $1', [p.session]))[0].sp as number; const seen: Json[] = [];
    for (let tc = 1; tc <= last; tc += 1) { const v = await moment(p, tc); seen.push([tc, JSON.stringify(v).includes(support.id), JSON.stringify(v).includes(dependent.id), JSON.stringify(v).includes(r.id)]); }
    assert.ok(seen.some((entry) => entry[1] && entry[2] && entry[3]), 'they are shown at some moment');
    for (const [tc, first, second, understood] of seen) { assert.ok(!second || first, `moment ${tc}: the dependent without its support`); assert.ok(!understood || (first && second), `moment ${tc}: the understanding without its evidence`); }
    process.stdout.write(`     moments showing support / dependent / understanding: ${[1, 2, 3].map((i) => seen.filter((entry) => entry[i]).length).join(' / ')} of ${seen.length}\n`);
    await forget(p, support.id); assert.equal(await servable(p, dependent.id), false);
  }],
  ['12b another day is never given: what was said on one day and rests on a later one is refused, and said so', async () => {
    const p = await person(); await says(p, ['يوم أول'], 2 * 86_400 + 600); await says(p, ['يوم تاني'], 600);
    const run = await think(p, (s) => { const u = mine(s); if (u.length < 2) return {}; return { facts: [fact('N1', [u[1]], 'من التاني'), fact('N2', [u[0]], 'من الأول', ['N1']), fact('N3', [u[0]], 'من الأول لوحدها')] }; });
    if (mine(run.source).length < 2) { process.stdout.write('     the two days were two stretches: such a pair cannot meet here\n'); return; }
    assert.deepEqual([...(await held(p)).keys()].sort(), ['من التاني.', 'من الأول لوحدها.'].sort()); assert.equal(run.audit['fact:RESTS_ON_A_LATER_MESSAGE'], 1);
  }],
];

(async () => {
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT]);
  const only = process.argv[2];
  let failed = 0;
  for (const [name, scene] of scenes) {
    if (only && !name.includes(only)) continue;
    try { await scene(); process.stdout.write(`PASS ${name}\n`); } catch (error) {
      failed += 1;
      const e = error as Json;
      process.stdout.write(`FAIL ${name}\n     ${String(e?.message ?? e).split('\n').slice(0, 14).join(' | ').slice(0, 900)}\n     ${String(e?.stack ?? '').split('\n').filter((line) => line.includes('what-rests')).slice(0, 2).join(' ').trim()}\n`);
    }
  }
  if (emu.errors.length) process.stdout.write(`database refusals: ${[...new Set(emu.errors)].slice(0, 8).join(' ; ')}\n`);
  process.stdout.write(`${failed === 0 ? 'ALL PASSED' : `${failed} FAILED`}\n`);
  await emu.close();
  process.exit(failed === 0 ? 0 : 1);
})().catch((error) => { process.stderr.write(`${String((error as Json)?.stack ?? error)}\n`); process.exit(1); });
