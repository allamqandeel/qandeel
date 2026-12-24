// ISR-01 ARC 2 / Stage 4 - the verifier of the carrier seed (stage4/isr-stage4-seed.cjs), on a REAL database.
//
//   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55840/<a clone of isr_s4_run_tpl> node scripts/intel-semantic-review-01/stage4/isr-stage4-seed.verify.mjs
//
// Operator-only (never a CI step), local, free: no network, no model. It refuses any database that is not a disposable
// clone on Stage 4's own loopback cluster (port 55840), and refuses the template itself. It seeds the SAME synthetic seed
// block for a LEGACY person and for a person ACTIVE for READING_FORMATION + PICTURE (as isr-replay.ts activates one),
// through the two connections the replay runner gives the seed (the harness emulator's owner / asService, reproduced
// here statement for statement), and proves the scenarios listed at the end. It prints scenario names and counts only:
// never a content. Exit 0 only when every scenario passes. Every person it makes is erased by the product's own account
// erasure, which is itself one of the scenarios.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..', '..');
const require = createRequire(import.meta.url);
const pg = createRequire(join(REPO, 'apps', 'api', 'package.json'))('pg');
const { seedCarrier, seedDigests, SeedRefused } = require('./isr-stage4-seed.cjs');
const { stage4Dump } = require('./isr-stage4-dump.cjs');

const url = process.env.DATABASE_URL ?? '';
const target = /^postgres(?:ql)?:\/\/[^@/]+@127\.0\.0\.1:55840\/([a-z0-9_]{1,60})$/u.exec(url);
if (!target || /tpl$/u.test(target[1])) {
  console.error('[isr-01 stage4 seed verify] NOT RUN: DATABASE_URL must name a disposable clone on 127.0.0.1:55840 (never the template); nothing was touched.');
  process.exit(2);
}

// The application's own tokenizer, from its source: the terms a turn is retrieved with (memory-retriever.service.ts).
if (!process[Symbol.for('ts-node.register.instance')]) require(join(REPO, 'node_modules', 'ts-node')).register({ transpileOnly: true, project: join(REPO, 'apps', 'api', 'tsconfig.json') });
const { memoryQueryTerms, memoryIndexTerms } = require(join(REPO, 'apps', 'api', 'src', 'memory', 'memory-retrieval-terms.ts'));
const SEMANTIC_CANDIDATE_LIMIT = 12;   // memory-retriever.service.ts

// ------------------------------------------------------------------------------------------------ connections
const pool = new pg.Pool({ connectionString: url, max: 4 });
/** postgrest-emulator.ts `owner`, `asService`, `asUser`: the same statements. */
const owner = async (sql, values = []) => (await pool.query(sql, values)).rows;
async function tx(identity, sql, values) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SET LOCAL ROLE ${identity.role}`);
    await c.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify(identity.sub ? { sub: identity.sub, role: identity.role } : { role: identity.role })]);
    const out = (await c.query(sql, values)).rows;
    await c.query('COMMIT');
    return out;
  } catch (error) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { c.release(); }
}
const asService = (sql, values = []) => tx({ role: 'service_role', sub: null }, sql, values);
const asUser = (user, sql, values = []) => tx({ role: 'authenticated', sub: user }, sql, values);
const db = { owner, asService };
/** One superuser transaction with triggers suspended (cleanup only). */
async function replica(statements) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN'); await c.query("SET LOCAL session_replication_role = 'replica'");
    for (const [sql, values] of statements) await c.query(sql, values);
    await c.query('COMMIT');
  } catch (error) { await c.query('ROLLBACK').catch(() => undefined); throw error; } finally { c.release(); }
}

// ------------------------------------------------------------------------------------------------ the synthetic seed
// Section 2.3's shape, every property the format can ask for: SELF / OTHER, CURRENT / HISTORICAL, pending OPEN, context
// keys (shared and several), a Memory younger than the episode claim's 7-day window, and all five Reading statuses.
const SEED = {
  memories: [
    { id: 'S1', content: 'بشتغل مهندسة جودة في مصنع أدوية في العاشر', owner: 'SELF', standing: 'CURRENT', pending: null, contextKeys: ['الشغل'], daysBefore: 60 },
    { id: 'S2', content: 'سلمى اتنقلت تعيش في اسكندرية بعد جوازها', owner: 'OTHER', who: 'أختها سلمى', standing: 'CURRENT', pending: null, contextKeys: ['العيلة'], daysBefore: 45 },
    { id: 'S3', content: 'لسه مش مقررة أبيع العربية القديمة ولا أصلحها', owner: 'SELF', standing: 'CURRENT', pending: 'OPEN', contextKeys: ['العربية'], daysBefore: 40 },
    { id: 'S4', content: 'المدير طلب مني أسافر مؤتمر في دبي كل ربع سنة', owner: 'SELF', standing: 'CURRENT', pending: null, contextKeys: ['الشغل', 'السفر'], daysBefore: 30 },
    { id: 'S5', content: 'كنت بشتغل في معمل تحاليل صغير في المنصورة', owner: 'SELF', standing: 'HISTORICAL', pending: null, contextKeys: ['الشغل'], daysBefore: 50 },
    { id: 'S6', content: 'بدأت أجري كل يوم الصبح قبل الفطار', owner: 'SELF', standing: 'CURRENT', pending: null, daysBefore: 2 },
    { id: 'S7', content: 'جارتها هدى كانت بتدي دروس بيانو للأطفال', owner: 'OTHER', who: 'جارتها هدى', standing: 'HISTORICAL', pending: null, contextKeys: ['الجيران'], daysBefore: 20 },
  ],
  readings: [
    { id: 'S8', statement: 'بتأجل القرارات المالية الكبيرة لما الشغل يضغط عليها', status: 'ACTIVE', restsOn: ['S3', 'S4'], daysBefore: 25 },
    { id: 'S9', statement: 'شغلها في الجودة مصدر ثقة ليها', status: 'SUPPORTED', restsOn: ['S1'], daysBefore: 20 },
    { id: 'S10', statement: 'السفر المتكرر بيتعارض مع استقرارها في الشغل', status: 'MIXED', restsOn: ['S1', 'S4'], daysBefore: 15 },
    { id: 'S11', statement: 'مرتبطة عاطفيا بالعربية القديمة', status: 'WEAK', restsOn: ['S3'], daysBefore: 10 },
    { id: 'S12', statement: 'بتشوف السفر فرصة مش عبء', status: 'REOPENED', restsOn: ['S4'], daysBefore: 3 },
    { id: 'S13', statement: 'خبرتها القديمة في المعمل لسه بتأثر على طريقتها', status: 'ACTIVE', restsOn: ['S5'], daysBefore: 5 },
  ],
  targets: ['S3', 'S4', 'S8'],
};
const MEMORY_SEEDS = SEED.memories.map((m) => m.id);
const READING_SEEDS = SEED.readings.map((r) => r.id);
const CONSENT_TEXT = 'COGNITIVE_ANALYSIS_V9273';   // a synthetic version, installed in this disposable database only
const TRANSITIONS = { ACTIVE: 'CANDIDATE>ACTIVE', SUPPORTED: 'CANDIDATE>ACTIVE ACTIVE>SUPPORTED', MIXED: 'CANDIDATE>ACTIVE ACTIVE>MIXED', WEAK: 'CANDIDATE>ACTIVE ACTIVE>WEAK', REOPENED: 'CANDIDATE>ACTIVE ACTIVE>RETIRED RETIRED>REOPENED' };

// ------------------------------------------------------------------------------------------------ persons
const persons = [];
async function person(kind) {
  const user = randomUUID();
  await owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  persons.push(user);
  if (kind === 'ACTIVE') {   // isr-replay.ts activateStage4, statement for statement
    await owner("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي', 'synthetic consent text')", [CONSENT_TEXT]).catch(() => undefined);
    await asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, CONSENT_TEXT]);
    for (const responsibility of ['READING_FORMATION', 'PICTURE']) await owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, 'ACTIVE', 'ISR_STAGE4_SEED_VERIFY')", [user, responsibility]);
  }
  const [mode] = await owner('SELECT cognition_private.formation_active_v1($1) AS formation, cognition_private.organization_active_v1($1) AS organization', [user]);
  assert.deepEqual([mode.formation, mode.organization], kind === 'ACTIVE' ? [true, true] : [false, false], `the ${kind} person is in its mode`);
  return user;
}

// ------------------------------------------------------------------------------------------------ what a person holds
let catalogue = null;
/** Every table that carries a person (a `user_id` uuid column) and its instants. */
async function tables() {
  catalogue ??= (await owner(`SELECT n.nspname AS s, c.relname AS t,
        ARRAY(SELECT a.attname::text FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.atttypid = 'timestamptz'::regtype ORDER BY a.attnum) AS instants
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind = 'r' AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
       AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'user_id' AND a.atttypid = 'uuid'::regtype AND a.attnum > 0 AND NOT a.attisdropped)
     ORDER BY 1, 2`)).filter((row) => /^[a-z_][a-z0-9_]*$/u.test(row.s) && /^[a-z_][a-z0-9_]*$/u.test(row.t) && row.instants.every((c) => /^[a-z_][a-z0-9_]*$/u.test(c)));
  return catalogue;
}
/** Per table: the person's rows, and how many of them carry an instant younger than `since`. */
async function holdings(user, since) {
  const out = {};
  for (const { s, t, instants } of await tables()) {
    const recent = instants.length === 0 ? '0' : `count(*) FILTER (WHERE ${instants.map((c) => `"${c}" > $2::timestamptz`).join(' OR ')})`;
    const [row] = await owner(`SELECT count(*)::int AS n, (${recent})::int AS recent FROM "${s}"."${t}" WHERE user_id = $1 AND $2::timestamptz IS NOT NULL`, [user, since]);
    if (row.n > 0) out[`${s}.${t}`] = row;
  }
  // The execution-keyed rows that carry no user_id.
  const [x] = await owner(`SELECT
      (SELECT count(*) FROM public.post_response_intelligence_effects f JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id WHERE e.user_id = $1)::int AS effects,
      (SELECT count(*) FROM public.post_response_intelligence_effects f JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id WHERE e.user_id = $1 AND (f.claimed_at > $2 OR f.completed_at > $2))::int AS effects_recent,
      (SELECT count(*) FROM public.post_response_intelligence_effects f JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id WHERE e.user_id = $1 AND f.state <> 'COMPLETED')::int AS effects_open,
      (SELECT count(*) FROM public.post_response_intelligence_effect_claims f JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id WHERE e.user_id = $1)::int AS claims,
      (SELECT count(*) FROM public.post_response_intelligence_effect_claims f JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id WHERE e.user_id = $1 AND f.claimed_at > $2)::int AS claims_recent,
      (SELECT count(*) FROM public.post_response_intelligence_fenced_executions f JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id WHERE e.user_id = $1)::int AS fenced,
      (SELECT count(*) FROM public.post_response_intelligence_fenced_executions f JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id WHERE e.user_id = $1 AND f.fenced_at > $2)::int AS fenced_recent,
      (SELECT count(*) FROM public.post_response_intelligence_executions e WHERE e.user_id = $1 AND e.state <> 'COMPLETED')::int AS executions_open`, [user, since]);
  return { tables: out, executions: x };
}

/** The seeded rows of one person, read straight from the tables, keyed by seed id, with identities replaced by seed ids. */
async function stateOf(user, rows, ref) {
  const seedOf = new Map(Object.entries(rows).map(([seed, row]) => [row.id, seed]));
  const age = (column) => `round(extract(epoch FROM ($2::timestamptz - ${column})))::int`;
  const memories = await owner(`SELECT m.id, m.type, m.content, m.source, m.confidence, m.importance, m.status, m.version, m.scope, m.expires_at IS NULL AS unexpiring, m.supersedes_memory_id IS NULL AS original,
      ${age('m.created_at')} AS created_age, ${age('m.updated_at')} AS updated_age, ${age('p.created_at')} AS profile_age, ${age('p.ended_at')} AS ended_age, ${age('p.pending_since')} AS pending_age,
      p.temporal, p.slot, p.pending_state, p.pending_closed_at IS NULL AS pending_unclosed, p.semantic_indexed, p.ended_execution_id IS NOT NULL AS ended_by_execution,
      public.memory_subject_v1(m.user_id, m.id) AS subject,
      (SELECT ${age('a.created_at')} FROM public.memory_subject_attributions a WHERE a.memory_id = m.id) AS attribution_age,
      (SELECT e.session_id FROM public.memory_subject_attributions a JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id WHERE a.memory_id = m.id) AS session,
      (SELECT jsonb_build_object('name', l.person_name, 'relation', l.person_relation, 'age', ${age('l.created_at')}) FROM public.memory_person_labels l WHERE l.memory_id = m.id) AS label,
      ARRAY(SELECT t.term FROM public.memory_retrieval_terms t WHERE t.memory_id = m.id ORDER BY 1) AS terms,
      (SELECT coalesce(jsonb_agg(jsonb_build_object('key', k.context_key, 'terms', (SELECT jsonb_agg(x ORDER BY x) FROM unnest(k.terms) x), 'age', ${age('k.created_at')}) ORDER BY k.context_key), '[]'::jsonb)
         FROM cognition_private.memory_context_keys k WHERE k.memory_id = m.id) AS keys
    FROM public.memories m JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id WHERE m.user_id = $1`, [user, ref]);
  const readings = await owner(`SELECT h.id, h.status, h.version, h.statement, h.type, h.domain, h.origin, h.scope ~ '^CONVERSATION_SESSION:' AS scoped, h.supporting_evidence_ids AS supporting, h.contradicting_evidence_ids AS contradicting,
      ${age('h.created_at')} AS created_age, ${age('h.updated_at')} AS updated_age,
      (SELECT string_agg(t.before_status || '>' || t.after_status, ' ' ORDER BY t.after_version) FROM public.hypothesis_lifecycle_transitions t WHERE t.hypothesis_id = h.id) AS transitions,
      (SELECT max(${age('t.created_at')}) FROM public.hypothesis_lifecycle_transitions t WHERE t.hypothesis_id = h.id) AS oldest_transition_age
    FROM public.hypotheses h WHERE h.user_id = $1`, [user, ref]);
  const state = {};
  for (const m of memories) { const seed = seedOf.get(m.id); assert.ok(seed, 'a Memory nobody seeded'); const { id, session, ...rest } = m; state[seed] = { kind: 'MEMORY', ...rest }; }
  for (const r of readings) {
    const seed = seedOf.get(r.id); assert.ok(seed, 'a Reading nobody seeded');
    const { id, supporting, ...rest } = r;
    state[seed] = { kind: 'READING', ...rest, supporting: supporting.map((e) => seedOf.get(e.replace(/^memory:/u, '')) ?? 'UNKNOWN').sort() };
  }
  return { state, sessions: memories.map((m) => m.session) };
}

// isr-stage4-observe.mjs `digestOf`, taken from that file's own text (it is a script: it cannot be imported), so this
// verifier fails the day the seed's copy and the observed record's formula part ways.
function observeDigestOf(dump) {
  const source = readFileSync(join(HERE, 'isr-stage4-observe.mjs'), 'utf8');
  const found = /const digestOf = \(id\) => \{\r?\n[\s\S]*?\r?\n\};/u.exec(source);
  assert.ok(found, 'isr-stage4-observe.mjs still defines digestOf as an arrow function over `dump` and `sha`');
  const sha = (text) => createHash('sha256').update(String(text), 'utf8').digest('hex');
  return new Function('dump', 'sha', `${found[0]}\nreturn digestOf;`)(dump, sha);
}

// ------------------------------------------------------------------------------------------------ scenarios
const results = [];
const facts = {};
async function scenario(name, work) {
  try { await work(); results.push([name, 'PASS']); console.log(`PASS  ${name}`); } catch (error) {
    results.push([name, 'FAIL']);
    // Never a content: an assertion's message is a rule name; its values are not printed.
    console.log(`FAIL  ${name}: ${error instanceof assert.AssertionError ? String(error.message).split('\n')[0] : `${error?.name ?? 'Error'} ${error?.code ?? ''} ${error instanceof SeedRefused ? error.message : ''}`}`);
  }
}
const near = (actual, wanted, slack = 120) => typeof actual === 'number' && Math.abs(actual - wanted) <= slack;

async function seededPerson(kind, ref) {
  const user = await person(kind);
  const before = await holdings(user, new Date(Date.parse(ref) - 24 * 3600 * 1000).toISOString());
  const seeds = await seedCarrier(db, user, SEED, { now: ref });
  return { kind, user, before, seeds };
}

async function properties(p, ref) {
  const { state } = await stateOf(p.user, p.seeds.rows, ref);
  assert.deepEqual(Object.keys(p.seeds.rows), [...MEMORY_SEEDS, ...READING_SEEDS].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))), 'one answer per seeded row, in seed order');
  assert.equal(p.seeds.mode, p.kind === 'ACTIVE' ? 'STAGE4_ACTIVE' : 'LEGACY', 'the mode is reported');
  assert.equal(Object.keys(state).length, MEMORY_SEEDS.length + READING_SEEDS.length, 'exactly the seeded rows exist, nothing else');
  for (const m of SEED.memories) {
    const row = state[m.id]; const at = `memory ${m.id}`; const seconds = m.daysBefore * 86400;
    assert.equal(p.seeds.rows[m.id].kind, 'MEMORY', `${at}: kind`);
    assert.ok(row && row.kind === 'MEMORY', `${at}: exists`);
    assert.ok(row.content === m.content, `${at}: content as given`);
    assert.deepEqual([row.status, row.source, row.confidence, row.scope, row.version, row.unexpiring, row.original], ['ACTIVE', 'USER_STATED', 0.8, 'USER', 1, true, true], `${at}: a live thing the person said`);
    assert.equal(row.subject, m.owner, `${at}: owner`);
    assert.equal(row.type, m.owner === 'OTHER' ? 'RELATIONSHIP_CONTEXT' : 'PERSONAL_FACT', `${at}: type`);
    if (m.owner === 'OTHER') assert.ok(row.label && row.label.name === m.who && row.label.relation === null && near(row.label.age, seconds), `${at}: who, back-dated`);
    else assert.equal(row.label, null, `${at}: no person label on the person's own fact`);
    assert.deepEqual([row.temporal, row.ended_age !== null, row.ended_by_execution], m.standing === 'HISTORICAL' ? ['PAST', true, true] : ['CURRENT', false, false], `${at}: standing`);
    if (m.standing === 'HISTORICAL') assert.ok(near(row.ended_age, seconds) && row.ended_age <= row.created_age, `${at}: ended after it was stated, on the same back-dated day`);
    assert.deepEqual([row.pending_state, row.pending_unclosed], [m.pending === 'OPEN' ? 'OPEN' : null, true], `${at}: pending`);
    if (m.pending === 'OPEN') assert.ok(near(row.pending_age, seconds), `${at}: pending since its back-dated day`);
    assert.ok(near(row.created_age, seconds) && near(row.updated_age, seconds) && near(row.profile_age, seconds) && near(row.attribution_age, seconds), `${at}: formed daysBefore days before the first conversation`);
    assert.deepEqual(row.keys.map((k) => k.key), [...(m.contextKeys ?? [])].sort(), `${at}: context keys`);
    for (const k of row.keys) assert.ok(near(k.age, seconds) && JSON.stringify(k.terms) === JSON.stringify([...memoryQueryTerms(k.key).slice(0, 6)].sort()), `${at}: a key carries the application's terms, back-dated`);
    assert.ok(row.semantic_indexed === true && row.terms.length > 0 && JSON.stringify(row.terms) === JSON.stringify([...memoryIndexTerms(m.content, [])].sort()), `${at}: retrieval terms are the application's own index terms`);
  }
  for (const r of SEED.readings) {
    const row = state[r.id]; const at = `reading ${r.id}`; const seconds = r.daysBefore * 86400;
    assert.equal(p.seeds.rows[r.id].kind, 'READING', `${at}: kind`);
    assert.ok(row && row.kind === 'READING', `${at}: exists`);
    assert.ok(row.statement === r.statement, `${at}: statement as given`);
    assert.equal(row.status, r.status, `${at}: status`);
    assert.deepEqual(row.supporting, [...r.restsOn].sort(), `${at}: rests on its seeded Memories`);
    assert.equal(row.contradicting.length, 0, `${at}: nothing against it`);
    assert.deepEqual([row.origin, row.scoped], ['SYSTEM_GENERATED', true], `${at}: formed by the product`);
    assert.equal(row.transitions, TRANSITIONS[r.status], `${at}: reached by the product's own lifecycle`);
    assert.ok(near(row.created_age, seconds) && near(row.updated_age, seconds) && near(row.oldest_transition_age, seconds), `${at}: formed daysBefore days before the first conversation`);
  }
}

async function nothingNow(p, ref) {
  const since = new Date(Date.parse(ref) - 24 * 3600 * 1000).toISOString();   // the youngest seeded row is two days old
  const after = await holdings(p.user, since);
  const grew = Object.entries(after.tables).filter(([table, row]) => row.recent > (p.before.tables[table]?.recent ?? 0)).map(([table]) => table);
  assert.ok(grew.length === 0, `no table of the person gained an instant younger than a day (gained: ${grew.join(', ') || 'none'})`);
  const x = after.executions;
  assert.deepEqual([x.effects_recent, x.claims_recent, x.fenced_recent, x.effects_open, x.executions_open], [0, 0, 0, 0, 0], 'every seed execution is finished, its effect completed, all back-dated');
  assert.ok(x.effects > 0 && x.effects === x.claims && x.effects === x.fenced, 'one fenced, claimed capture effect per seed execution');
  const [s] = await owner(`SELECT count(*)::int AS n, count(*) FILTER (WHERE status = 'CLOSED' AND closed_at IS NOT NULL)::int AS closed FROM public.conversation_sessions WHERE user_id = $1`, [p.user]);
  assert.ok(s.n === MEMORY_SEEDS.length + READING_SEEDS.length && s.closed === s.n, 'one closed seed conversation per seeded row');
  const [turns] = await owner("SELECT count(*)::int AS n FROM public.conversation_turns WHERE user_id = $1 AND role = 'USER' AND created_at > $2::timestamptz - interval '10 minutes'", [p.user, ref]);
  assert.equal(turns.n, 0, 'no seed turn counts in the turn-admission window');
  facts[`${p.kind} seed conversations / executions`] = `${s.n} / ${x.effects}`;
}

async function dumpShows(p) {
  const dump = await stage4Dump(owner, p.user);
  assert.deepEqual([dump.formationActive, dump.organizationActive], p.kind === 'ACTIVE' ? [true, true] : [false, false], 'the dump reports the mode');
  assert.deepEqual([dump.memories.length, dump.readings.length], [MEMORY_SEEDS.length, READING_SEEDS.length], 'the dump lists every seeded row and no other');
  for (const m of SEED.memories) {
    const row = dump.memories.find((d) => d.id === p.seeds.rows[m.id].id);
    assert.ok(row && row.content === m.content, `dump ${m.id}: listed`);
    assert.deepEqual([row.status, row.subject, row.ended, row.temporal, row.pending_state ?? null, row.expired, row.servable], ['ACTIVE', m.owner, m.standing === 'HISTORICAL', m.standing === 'HISTORICAL' ? 'PAST' : 'CURRENT', m.pending === 'OPEN' ? 'OPEN' : null, false, true], `dump ${m.id}: as seeded and servable`);
    assert.deepEqual([...(row.context_keys ?? [])].sort(), [...(m.contextKeys ?? [])].sort(), `dump ${m.id}: context keys`);
  }
  for (const r of SEED.readings) {
    const row = dump.readings.find((d) => d.id === p.seeds.rows[r.id].id);
    assert.ok(row && row.statement === r.statement && row.status === r.status, `dump ${r.id}: listed with its status`);
    assert.deepEqual([...row.supporting_evidence_ids].sort(), r.restsOn.map((s) => `memory:${p.seeds.rows[s].id}`).sort(), `dump ${r.id}: evidence`);
  }
  assert.equal(dump.episodes.filter((e) => !e.error).length, 0, 'the dump shows no formation episode');
  facts[`${p.kind} dump memories / readings / capture effects`] = `${dump.memories.length} / ${dump.readings.length} / ${dump.captureEffects.length}`;
}

async function digests(p) {
  const dump = await stage4Dump(owner, p.user);
  const digestOf = observeDigestOf(dump);
  for (const [seed, row] of Object.entries(p.seeds.rows)) {
    assert.match(row.digest, /^[0-9a-f]{64}$/u, `${seed}: a sha256`);
    assert.equal(digestOf(row.id), row.digest, `${seed}: the observed record's own digestOf gives the seeded digest`);
  }
  const [first, second] = [await seedDigests(owner, p.user, p.seeds.rows), await seedDigests(owner, p.user, p.seeds.rows)];
  assert.deepEqual(first, second, 'two reads give the same digests');
  assert.deepEqual(first, Object.fromEntries(Object.entries(p.seeds.rows).map(([seed, row]) => [seed, row.digest])), 'and they are the digests the seed returned');
  assert.equal(new Set(Object.values(first)).size, Object.keys(first).length, 'every seeded row has its own digest');
}

async function retrieval(p) {
  let found = 0;
  for (const m of SEED.memories) {
    const id = p.seeds.rows[m.id].id;
    // MemoryRetrievalIndexRepository.retrieveSemanticCandidates: the person's own token, the turn's query terms, the bound.
    const rows = await asUser(p.user, 'SELECT * FROM public.retrieve_personal_memory_candidates_v1($1::text[], $2::integer)', [memoryQueryTerms(m.content).slice(0, 32), SEMANTIC_CANDIDATE_LIMIT]);
    for (const row of rows) assert.ok(row.user_id === p.user && row.status === 'ACTIVE' && typeof row.hits === 'number' && typeof row.unsettled === 'boolean' && (row.slot === null || typeof row.slot === 'string'), `${m.id}: the repository's integrity rule holds`);
    const hit = rows.find((row) => row.id === id);
    assert.ok(hit && hit.content === m.content && hit.subject === m.owner && hit.hits > 0, `${m.id}: its own words retrieve it`);
    // ... then the read fence (CognitionGateService.usable), as the repository applies it.
    const usable = await asService("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2::uuid[])", [p.user, rows.map((row) => row.id)]);
    assert.ok(usable.some((row) => row.subject_id === id), `${m.id}: the read fence lets it through`);
    found += 1;
  }
  const none = await asUser(p.user, 'SELECT * FROM public.retrieve_personal_memory_candidates_v1($1::text[], $2::integer)', [memoryQueryTerms('zzqxv wwkpj unrelatedtoken').slice(0, 32), SEMANTIC_CANDIDATE_LIMIT]);
  assert.equal(none.length, 0, 'unrelated words retrieve nothing: the match is the index, not the whole store');
  const sources = await asUser(p.user, 'SELECT id, ended FROM public.personal_knowledge_sources_v2($1::integer)', [64]);
  assert.deepEqual(sources.map((row) => row.id).sort(), MEMORY_SEEDS.map((s) => p.seeds.rows[s].id).sort(), 'the knowledge-picture sources read every seeded Memory');
  assert.equal(sources.filter((row) => row.ended === true).length, SEED.memories.filter((m) => m.standing === 'HISTORICAL').length, 'and know which have ended');
  facts[`${p.kind} memories retrieved by their own words`] = `${found} of ${MEMORY_SEEDS.length}`;
}

// 0289 (completion round D2): p_user_id, p_hit_memory_ids, p_terms, p_direct_ids, p_retained_ids, p_loaded_keys, p_wanted_keys, p_known_version.
const READ = 'SELECT public.server_active_knowledge_v1($1::uuid, $2::uuid[], $3::text[], $4::uuid[], $5::uuid[], $6::text[], $7::text[], $8::text) AS k';
const itemIds = (value) => { const ids = []; JSON.stringify(value, (key, v) => { if (typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(v)) ids.push(v); return v; }); return ids; };
async function activeKnowledge(p) {
  // ActiveKnowledgeContext.turn: this turn's hits and normalised words; nothing retained, nothing loaded.
  const turn = async (text, hits = [], wanted = []) => (await asService(READ, [p.user, hits, [...new Set(memoryQueryTerms(text))].slice(0, 64), [], [], [], wanted, null]))[0].k;
  if (p.kind === 'LEGACY') {
    const k = await turn('الشغل');
    assert.equal(k.state, 'INACTIVE', 'a LEGACY person is served nothing by the Active Knowledge read');
    return;
  }
  const idOf = (seed) => p.seeds.rows[seed].id;
  const byWord = await turn('عايزة أتكلم عن الشغل النهارده');
  assert.ok(Array.isArray(byWord.pending) && Array.isArray(byWord.bundles) && Array.isArray(byWord.inPlay), 'the read answers the served shape');
  const open = SEED.memories.filter((m) => m.pending === 'OPEN' && m.standing !== 'HISTORICAL').map((m) => idOf(m.id));
  assert.deepEqual(itemIds(byWord.pending).filter((id) => open.includes(id)).sort(), [...open].sort(), 'the open matter is served');
  assert.equal(byWord.pending.length, open.length, 'and nothing else is pending');
  const bundle = (k, key) => (k.bundles ?? []).find((b) => b.key === key);
  const expected = (key) => SEED.memories.filter((m) => (m.contextKeys ?? []).includes(key)).map((m) => [idOf(m.id), m.standing === 'HISTORICAL']).sort();
  const held = (b) => (b?.items ?? []).map((item) => [item.id, item.ended === true]).sort();
  assert.ok(byWord.inPlay.includes('الشغل') && bundle(byWord, 'الشغل'), 'a turn that says the key puts its bundle in play');
  assert.deepEqual(held(bundle(byWord, 'الشغل')), expected('الشغل'), 'the keyed bundle holds every seeded Memory under that key, the ended one marked ended');
  const order = bundle(byWord, 'الشغل').items.map((item) => item.ended === true);
  assert.deepEqual(order, [...order].sort((a, b) => Number(a) - Number(b)), 'and serves what is current before what has ended');
  assert.ok(bundle(byWord, 'الشغل').items.every((item) => item.content === SEED.memories.find((m) => idOf(m.id) === item.id)?.content), 'with the seeded words');
  const byHit = await turn('كلمة', [idOf('S2')]);
  assert.deepEqual(held(bundle(byHit, 'العيلة')), expected('العيلة'), 'a retrieved Memory brings its key bundle');
  assert.ok(bundle(byHit, 'العيلة').items[0].subject === 'OTHER' && bundle(byHit, 'العيلة').items[0].personName === SEED.memories[1].who, 'about the person it names');
  const byWanted = await turn('كلمة', [], ['السفر']);
  assert.deepEqual(held(bundle(byWanted, 'السفر')), expected('السفر'), 'a wanted key is served');
  facts['ACTIVE active knowledge pending / bundles in play by word'] = `${byWord.pending.length} / ${byWord.bundles.length}`;
}

const CLAIM_V3 = 'SELECT * FROM public.server_claim_formation_episode_v3($1::integer, $2::integer, 6, 6000)';
const CLAIMS = [CLAIM_V3, 'SELECT * FROM public.server_claim_formation_episode_v2($1::integer, $2::integer)', 'SELECT * FROM public.server_claim_formation_episode_v1($1::integer, $2::integer)'];
async function nothingDue(seeded) {
  for (const p of seeded) {
    const { sessions } = await stateOf(p.user, p.seeds.rows, new Date().toISOString());
    const formed = await owner(`SELECT s.id, cardinality(cognition_private.formation_stretch_memories_v1(s.user_id, s.id, '-infinity'::timestamptz))::int AS n
      FROM public.conversation_sessions s WHERE s.user_id = $1`, [p.user]);
    assert.ok(formed.length > 0 && formed.every((row) => row.n <= 1), `${p.kind}: no seed conversation holds two formed Memories (the product's own "at least two" rule)`);
    assert.equal(new Set(sessions).size, MEMORY_SEEDS.length, `${p.kind}: every seeded Memory has a seed conversation of its own`);
  }
  const [window] = await owner(`SELECT count(*)::int AS n FROM public.post_response_intelligence_effects f JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id
     WHERE e.user_id = ANY($1::uuid[]) AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'COMPLETED' AND f.completed_at > clock_timestamp() - interval '7 days' AND f.completed_at < clock_timestamp() - interval '60 seconds'`, [seeded.map((p) => p.user)]);
  assert.equal(window.n, 0, 'every seeded capture effect lies outside the claim window (0291: one new Memory is enough to be due)');
  const [young] = await owner("SELECT count(*)::int AS n FROM public.memories WHERE user_id = ANY($1::uuid[]) AND created_at > clock_timestamp() - interval '7 days'", [seeded.map((p) => p.user)]);
  assert.ok(young.n > 0, 'not vacuous: a seeded Memory itself is younger than the window');
  for (const claim of CLAIMS) assert.deepEqual(await asService(claim, [60000, 30000]), [], 'the episode claim finds nothing due');
  assert.equal((await owner('SELECT count(*)::int AS n FROM cognition_private.formation_episodes'))[0].n, 0, 'and it wrote no episode row');
  facts['seeded capture effects inside the 7-day claim window'] = String(window.n);
}

/** CONTROL: the same claim DOES take a conversation that formed two Memories - so "nothing due" above was a real answer. */
async function claimControl() {
  const user = await person('ACTIVE');
  const session = randomUUID();
  const CAST = ['uuid[]', 'text[]', 'text[]', 'double precision[]', 'timestamptz[]', 'text[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]', 'text[]', 'text[]',
    'uuid[]', 'text[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'text[]', 'text[]', 'double precision[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]'];
  const FORM = `SELECT public.complete_post_response_knowledge_formation_v1($1, ${CAST.map((t, i) => `$${i + 2}::${t}`).join(', ')},
      '{"readings":[],"moves":[],"pendingOpen":[],"pendingResolved":[],"pendingDropped":[]}'::jsonb, 1) AS answer`;
  await owner("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [session, user]);
  const executions = [];
  for (const content of ['بحب القهوة من غير سكر خالص', 'ساكنة في الدور التالت من غير أسانسير']) {
    const [turn, x, memory] = [randomUUID(), randomUUID(), randomUUID()];
    await owner("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp())", [turn, session, user, content]);
    await owner(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path, safety_disposition, state, current_stage, attempt_count)
      VALUES ($1, gen_random_uuid(), $2, $3, $4, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'SEED_VERIFY_CONTROL', 1)`, [x, user, session, turn]);
    await owner('INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES ($1)', [x]);
    assert.equal((await asService("SELECT public.claim_post_response_intelligence_effect_v2($1, 'UNDERSTANDING_CAPTURE_PROVIDER', 1) AS ok", [x]))[0].ok, true, 'control: the effect is claimed');
    const terms = memoryIndexTerms(content, []);
    const [commit] = await asService(FORM, [x, [memory], ['PERSONAL_FACT'], [content], [0.65], [null], [null], ['CURRENT'], ['SELF'], [null], [null], [], [], [], terms.map(() => memory), terms,
      [], [], [], [], [], [], [], [], [], [], [], [], []]);
    assert.equal(commit.answer, 'COMPLETED', 'control: the commit completes');
    assert.equal((await asService("SELECT public.finish_post_response_intelligence_execution_v2($1, 'COMPLETED', 'COMPLETED', 'SEED_VERIFY_CONTROL', 1) AS ok", [x]))[0].ok, true, 'control: the execution finishes');
    executions.push(x);
  }
  assert.deepEqual(await asService(CLAIMS[0], [60000, 30000]), [], 'control: not due inside its quiet period');
  await replica([["UPDATE public.post_response_intelligence_effects SET completed_at = clock_timestamp() - interval '3 minutes' WHERE execution_id = ANY($1::uuid[]) AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER'", [executions]]]);
  const claimed = await asService(CLAIMS[0], [60000, 30000]);
  assert.ok(claimed.length === 1 && claimed[0].user_id === user && claimed[0].session_id === session, 'control: the claim takes the conversation that formed two Memories, and only it');
  assert.deepEqual(await asService(CLAIMS[0], [60000, 30000]), [], 'control: and still no seed conversation');
}

async function equivalence(legacy, active, ref) {
  const [a, b] = [await stateOf(legacy.user, legacy.seeds.rows, ref), await stateOf(active.user, active.seeds.rows, ref)];
  const tidy = (state) => Object.fromEntries(Object.entries(state).map(([seed, row]) => [seed, Object.fromEntries(Object.entries(row).map(([key, value]) => [key, /_age$/u.test(key) && typeof value === 'number' ? Math.round(value / 300) : value]))]));
  const strip = (state) => JSON.parse(JSON.stringify(tidy(state), (key, value) => (key === 'age' ? Math.round(value / 300) : value)));
  assert.deepEqual(strip(a.state), strip(b.state), 'the same seeded rows: contents, owner, standing, pending, keys and terms, Reading status, version, evidence and lifecycle, ages');
  for (const seed of MEMORY_SEEDS) assert.equal(legacy.seeds.rows[seed].digest, active.seeds.rows[seed].digest, `${seed}: the same digest in both modes`);
  const since = new Date(Date.parse(ref) - 24 * 3600 * 1000).toISOString();
  const [ha, hb] = [await holdings(legacy.user, since), await holdings(active.user, since)];
  const differing = [...new Set([...Object.keys(ha.tables), ...Object.keys(hb.tables)])].filter((table) => (ha.tables[table]?.n ?? 0) !== (hb.tables[table]?.n ?? 0)).sort();
  facts['tables whose row count differs LEGACY vs ACTIVE'] = differing.join(', ') || 'none';
  assert.ok(differing.every((table) => /^cognition_private\.(consent_[a-z_]+|activation_[a-z_]+|evidence_epochs)$/u.test(table)), 'row for row the same in every table, except the ACTIVE person\'s own consent records (head, events, modes, per-turn epoch stamps)');
  assert.equal(hb.tables['cognition_private.evidence_epochs']?.n ?? 0, hb.executions.effects, 'the ACTIVE person\'s epoch stamps are one per seed turn, nothing more');
  assert.deepEqual(ha.executions, hb.executions, 'the same seed executions');
  facts['tables holding seeded rows'] = String(Object.keys(ha.tables).length);
}

async function isolation(seeded, bystander) {
  for (const p of seeded) {
    const ids = Object.values(p.seeds.rows).map((row) => row.id);
    const memoryIds = MEMORY_SEEDS.map((s) => p.seeds.rows[s].id);
    for (const m of SEED.memories) {
      const rows = await asUser(bystander, 'SELECT * FROM public.retrieve_personal_memory_candidates_v1($1::text[], $2::integer)', [memoryQueryTerms(m.content).slice(0, 32), SEMANTIC_CANDIDATE_LIMIT]);
      assert.equal(rows.length, 0, `${p.kind}: another person's retrieval returns nothing`);
    }
    assert.equal((await asUser(bystander, 'SELECT id FROM public.personal_knowledge_sources_v2($1::integer)', [64])).length, 0, `${p.kind}: nor do the knowledge sources`);
    const [rls] = await asUser(bystander, `SELECT (SELECT count(*) FROM public.memories)::int AS memories, (SELECT count(*) FROM public.hypotheses)::int AS readings, (SELECT count(*) FROM public.memory_retrieval_profiles)::int AS profiles,
      (SELECT count(*) FROM public.memory_retrieval_terms)::int AS terms, (SELECT count(*) FROM public.conversation_turns)::int AS turns, (SELECT count(*) FROM public.conversation_sessions)::int AS sessions`);
    assert.deepEqual(rls, { memories: 0, readings: 0, profiles: 0, terms: 0, turns: 0, sessions: 0 }, `${p.kind}: row-level security shows another person nothing`);
    const k = (await asService(READ, [bystander, memoryIds, [...new Set(SEED.memories.flatMap((m) => memoryQueryTerms(m.content)))].slice(0, 64), memoryIds, [], [], [...new Set(SEED.memories.flatMap((m) => m.contextKeys ?? []))], null]))[0].k;
    assert.equal(itemIds([k.pending ?? [], k.bundles ?? []]).filter((id) => ids.includes(id)).length, 0, `${p.kind}: the Active Knowledge read of another person serves none of them`);
    assert.ok((k.pending ?? []).length === 0 && (k.bundles ?? []).length === 0, `${p.kind}: and serves nothing at all`);
  }
  const dump = await stage4Dump(owner, bystander);
  assert.deepEqual([dump.memories.length, dump.readings.length], [0, 0], 'the other person\'s dump is empty');
}

async function refusals(legacy) {
  const refused = async (seed, user, rule) => {
    let error = null;
    try { await seedCarrier(db, user, seed, {}); } catch (e) { error = e; }
    assert.ok(error instanceof SeedRefused, `${rule}: refused, not approximated`);
  };
  const fresh = await person('ACTIVE');
  const other = { id: 'S1', content: 'أخوها كريم بيدرس طب في القاهرة', owner: 'OTHER', who: 'أخوها كريم', standing: 'CURRENT', pending: null, daysBefore: 9 };
  const self = { id: 'S2', content: 'بتعلم سباحة من شهرين', owner: 'SELF', standing: 'CURRENT', pending: null, daysBefore: 9 };
  await refused({ memories: [other], readings: [{ id: 'S3', statement: 'قريبة من أخوها', status: 'ACTIVE', restsOn: ['S1'], daysBefore: 4 }] }, fresh, 'a Reading resting on another person\'s fact');
  await refused({ memories: [self], readings: [{ id: 'S3', statement: 'بتحب تتعلم حاجات جديدة', status: 'ACTIVE', restsOn: ['S2'], daysBefore: 12 }] }, fresh, 'a Reading older than its Memory');
  await refused({ memories: [{ ...self, standing: 'ENDED' }], readings: [] }, fresh, 'an unknown standing');
  await refused({ memories: [{ ...self, contextKeys: ['Work'] }], readings: [] }, fresh, 'a context key that is not lower case');
  await refused({ memories: [self], readings: [{ id: 'S3', statement: 'بتحب تتعلم حاجات جديدة', status: 'REJECTED', restsOn: ['S2'], daysBefore: 4 }] }, fresh, 'a status the format does not have');
  await refused(SEED, legacy.user, 'a person who already holds knowledge');
  await refused({ memories: [self], readings: [] }, randomUUID(), 'a person who does not exist');
  await refused({ memories: [self, { ...self, id: 'S3', daysBefore: 4 }], readings: [] }, fresh, 'two Memories with the same words');
  // A consent text is installed in this database by now: a person WITHOUT a grant is one the product discards knowledge for.
  const ungranted = await person('LEGACY');
  await refused({ memories: [self], readings: [] }, ungranted, 'a person whose consent state does not permit analysis');
  const [held] = await owner(`SELECT (SELECT count(*) FROM public.memories WHERE user_id = ANY($1::uuid[]))::int AS memories, (SELECT count(*) FROM public.conversation_sessions WHERE user_id = ANY($1::uuid[]))::int AS sessions,
    (SELECT count(*) FROM public.conversation_turns WHERE user_id = ANY($1::uuid[]))::int AS turns`, [[fresh, ungranted]]);
  assert.deepEqual(held, { memories: 0, sessions: 0, turns: 0 }, 'a refused seed block writes nothing');
}

async function erasure() {
  const since = new Date().toISOString();
  let tablesHeld = 0; let rowsHeld = 0;
  for (const user of persons.splice(0)) {
    const before = await holdings(user, since);
    tablesHeld += Object.keys(before.tables).length; rowsHeld += Object.values(before.tables).reduce((n, row) => n + row.n, 0);
    const [del] = await owner(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
    const [{ outcome }] = await asService('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', 'the account is erased');
    const after = await holdings(user, since);
    const left = Object.keys(after.tables).filter((table) => table !== 'personal_data_private.account_deletions');
    assert.deepEqual(left, [], 'no table keeps a row of the person (but the deletion record itself)');
    assert.deepEqual([after.executions.effects, after.executions.claims, after.executions.fenced], [0, 0, 0], 'no execution-keyed row remains');
    await replica([['DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [user]], ['DELETE FROM auth.users WHERE id = $1', [user]]]);
  }
  const [orphans] = await owner(`SELECT (SELECT count(*) FROM public.memory_retrieval_terms)::int AS terms, (SELECT count(*) FROM cognition_private.memory_context_keys)::int AS keys,
    (SELECT count(*) FROM public.post_response_intelligence_effects)::int AS effects, (SELECT count(*) FROM cognition_private.formation_episodes)::int AS episodes`);
  facts['erased: persons / tables / rows held before'] = `${facts.persons} / ${tablesHeld} / ${rowsHeld}`;
  facts['rows left in terms / keys / effects / episodes after erasure'] = Object.values(orphans).join(' / ');
  assert.deepEqual(orphans, { terms: 0, keys: 0, effects: 0, episodes: 0 }, 'nothing is orphaned in this database');
  await replica([['DELETE FROM cognition_private.consent_texts WHERE version = $1', [CONSENT_TEXT]]]);
}

// ------------------------------------------------------------------------------------------------ the run
let exit = 1;
try {
  const [fresh] = await owner(`SELECT current_database() AS name, (SELECT count(*) FROM auth.users)::int AS persons, (SELECT count(*) FROM public.memories)::int AS memories,
    to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS now`);
  if (fresh.persons !== 0 || fresh.memories !== 0) throw new Error('NOT RUN: the database is not a fresh clone (it already holds a person); nothing was touched');
  const ref = fresh.now;   // the instant of the "first conversation": passed to the seed as `now`
  const seeded = [];
  for (const kind of ['LEGACY', 'ACTIVE']) await scenario(`${kind}: the seed block is seeded through the runner's two connections`, async () => { seeded.push(await seededPerson(kind, ref)); });
  if (seeded.length === 2) {
    const [legacy, active] = seeded;
    for (const p of seeded) {
      await scenario(`${p.kind}: every seeded row exists with the requested properties, back-dated`, () => properties(p, ref));
      await scenario(`${p.kind}: nothing looks formed now (every instant of every table, seed conversations closed)`, () => nothingNow(p, ref));
      await scenario(`${p.kind}: the Stage 4 dump shows the seeded rows`, () => dumpShows(p));
      await scenario(`${p.kind}: digests are the observed record's digestOf, stable across two reads`, () => digests(p));
      await scenario(`${p.kind}: the application's Memory retrieval returns every seeded Memory`, () => retrieval(p));
      await scenario(p.kind === 'ACTIVE' ? 'ACTIVE: server_active_knowledge_v1 serves the open matter and the keyed bundles' : 'LEGACY: server_active_knowledge_v1 serves nothing (INACTIVE)', () => activeKnowledge(p));
    }
    await scenario('LEGACY and ACTIVE are row-equivalent', () => equivalence(legacy, active, ref));
    await scenario('the episode claim finds nothing due (v2 and v1), with seeded effects inside its window', () => nothingDue(seeded));
    await scenario('control: the same claim takes a conversation that formed two Memories, and never a seed conversation', claimControl);
    const bystander = await person('ACTIVE');
    await scenario('isolation: a second person sees nothing', () => isolation(seeded, bystander));
    await scenario('what cannot be seeded faithfully is refused, and writes nothing', () => refusals(legacy));
    for (const p of seeded) await scenario(`${p.kind}: digests unchanged after every read above`, async () => assert.deepEqual(await seedDigests(owner, p.user, p.seeds.rows), Object.fromEntries(Object.entries(p.seeds.rows).map(([seed, row]) => [seed, row.digest]))));
  }
  facts.persons = persons.length;
  await scenario('account erasure removes everything', erasure);
  const failed = results.filter(([, verdict]) => verdict !== 'PASS').length;
  console.log(JSON.stringify({ database: fresh.name, seeded: { memories: MEMORY_SEEDS.length, readings: READING_SEEDS.length }, scenarios: results.length, passed: results.length - failed, failed, facts }, null, 1));
  exit = failed === 0 && results.length >= 20 ? 0 : 1;
} catch (error) {
  console.error(`[isr-01 stage4 seed verify] ${String(error?.message ?? error).split('\n')[0]}`);
} finally {
  await pool.end().catch(() => undefined);
}
console.log(exit === 0 ? 'ISR-01 STAGE 4 SEED VERIFY: PASS' : 'ISR-01 STAGE 4 SEED VERIFY: FAIL');
process.exit(exit);
