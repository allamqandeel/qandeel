// CROSS-TOPIC-KNOWLEDGE-LINKS-01 Task 6, FINAL PRODUCT OUTCOME CORRECTION (stream D) - verification of migration 0229 on a
// real PostgreSQL (the whole chain applied). Synthetic data only: no provider is called and no text of any real
// conversation exists in this file. Every behaviour scenario runs inside one transaction that is rolled back.
//
//   C0  catalogue: the five internals owner-only; the coverage read the authenticated owner read only; capture v5 retired
//       from every role and v6 the server channel; the three triggers; L1 = 0213 §7c's body plus exactly one marked PO-D7
//       line (posture unchanged); 0228's pinned bodies untouched; 0229's own deploy guard passes live
//   C1  the re-derivation rule (in-place replacement of the old name by 1..3 of the person's own words, nothing else)
//   D7-A one clause corrected: the compound reads OTHER (never support, never taint); the corrected atomic fact CORRECTED;
//        the untouched atomic fact CURRENT, eligible, ACTIVE
//   D7-B a Reading citing the compound and the untouched atomic fact is relied on (NONE); before 0229 it was tainted
//   D7-C a Reading resting on the compound alone is withheld (NO_REMAINING_SUPPORT) and not tainted; a Reading citing the
//        corrected atomic fact is withheld as before
//   D7-D privacy: a forgotten or withdrawn clause keeps the compound WITHDRAWN (the Reading resting on it stays tainted)
//   D4-A ENDED propagates: ending a covering fact ends the compound (same instant and execution, temporal PAST), the other
//        clause's fact stays current, the compound's status and Evidence standing are unchanged
//   D4-B a fact still held by an ACTIVE, un-ended equivalent copy ends nothing; an uncovered Memory never follows
//   D4-C once ended, always ended: a later end of the other clause does not move the compound's instant
//   D9-A the foreground correction of an OTHER Memory renaming the person: the name is re-derived from the person's words
//   D9-B the name untouched: the label is kept exactly, with the verifying execution as its provenance
//   D9-C the name removed: the relation is kept, no name; D9-D the relation replaced: the name kept, no relation
//   D9-E no label on a SELF successor, none without an old label
//   D3  the coverage read: the caller's own compounds only, identifiers only, bounded, authenticated only
//   D8-A a compound written before 0228 (capture v4, no coverage) whose fact was corrected: the backfill covers it and
//        settles it CORRECTED (standing OTHER); D8-B forgotten -> FORGOTTEN (privacy first when both happened); D8-C an
//        ended fact ends it; D8-D nothing happened: covered and ACTIVE, and it follows the next change; D8-E idempotent,
//        an uncovered tiling stays uncovered, another person untouched
//   D6  capture v5 cannot be executed by the server channel; v6 can
//   O4  the standing read the degraded Memory retrieval uses: the owner's living state under RLS, nobody else's
//   N1-N7 NEGATIVE CONTROLS (each installs a weakened function from its live definition and requires the scenario to FAIL)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const evidence = {};
const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const rejected = (operation, codes, message) => rt.rejected(operation, codes, message);
const normalize = (text) => text.replace(/\r\n/gu, '\n');
const M0229 = normalize(readFileSync(new URL('./migrations/0229_cross_topic_knowledge_links_01_memory_integrity_residuals_v1.sql', import.meta.url), 'utf8'));

const ARGS_V4 = 'uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[]';
const CAPTURE_V4 = `public.complete_post_response_personal_capture_v4(${ARGS_V4})`;
const CAPTURE_V5 = `public.complete_post_response_personal_capture_v5(${ARGS_V4},integer)`;
const CAPTURE_V6 = 'public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer)';
const L1 = 'public.personal_evidence_standing_v1(uuid,text,timestamp with time zone)';
const PROPAGATE = 'public.memory_propagate_compound_ended_v1(uuid,uuid,timestamp with time zone,uuid)';
const FOLLOW = 'public.memory_compound_follow_ended_v1()';
const REDERIVE = 'public.memory_label_rederive_name_v1(text,text,text)';
const CARRY = 'public.memory_carry_correction_label_v1()';
const COVERAGE_READ = 'public.get_my_memory_compound_coverage_v1(uuid[])';
const BACKFILL = 'public.memory_backfill_compound_coverage_v1(uuid)';
const INTERNALS = [PROPAGATE, FOLLOW, REDERIVE, CARRY, BACKFILL];
const PINS = [
  ['public.memory_settle_covered_compound_v1()', '6bde0463b309aabb35caa8cc39e541dd'],
  ['public.memory_label_stale_v1(text,text,text,text)', '9bdd61644e5e3cd83301fcbb053d3902'],
  [CAPTURE_V6, '0f3c48086968952cc8934118321970ab'],
  [CAPTURE_V4, '44884620d4aabc4886057c8477c1a4d2'],
  [CAPTURE_V5, '1cac6eefd5e7251a3c1736d119892078'],
];
const L1_0213 = '96eec10df53a3358e268c14af45cf014';
const MARK = '-- CTKL-01 0229 PO-D7';

// ------------------------------------------------------------------ fixtures (verify-migration-0228's)
async function server(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}
const one = async (sql, values = []) => (await server(sql, values))[0];
let tick = 0;
const nextInstant = () => new Date(Date.now() - 3 * 86_400_000 + 1000 * tick++).toISOString();

async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
async function newSession(user) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, user]);
  return id;
}
async function turn(user, session, { status = 'COMPLETED', content = 'رسالة عادية', at = nextInstant(), id = randomUUID() } = {}) {
  await owner();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, created_at, updated_at, completed_at)
           VALUES ($1, $2, $3, 'USER', $4, $5, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', $6, $6, CASE WHEN $4 = 'COMPLETED' THEN $6::timestamptz END)`,
  [id, session, user, status, content, at]);
  const [r] = await rows('SELECT id, created_at FROM public.conversation_turns WHERE id = $1', [id]);
  return r;
}
/** A RUNNING, FENCED execution of the turn at attempt 1 with MEMORY_WRITE and the capture claimed (0224's fenced v2). */
async function execution(user, session, turnId) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0229', 1)`,
  [id, randomUUID(), user, session, turnId]);
  await q('INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES ($1)', [id]);
  assert.equal((await one("SELECT public.claim_post_response_intelligence_effect_v2($1, 'MEMORY_WRITE', 1) AS ok", [id])).ok, true, 'the fenced MEMORY_WRITE claim');
  assert.equal((await one("SELECT public.claim_post_response_intelligence_effect_v2($1, 'UNDERSTANDING_CAPTURE_PROVIDER', 1) AS ok", [id])).ok, true, 'the fenced capture claim');
  return id;
}
async function memoryWrite(turnId, content, type = 'PERSONAL_FACT') {
  await owner();
  const [r] = await rows('SELECT outcome, memory_id FROM public.background_record_memory_v2($1, $2, $3, $4, 0.9, 0.65, NULL, 1)', [turnId, randomUUID(), type, content]);
  assert.equal(r.outcome, 'CREATED', 'the MEMORY_WRITE compound is recorded');
  return r.memory_id;
}
const V6 = `SELECT public.complete_post_response_personal_capture_v6($1, $2::uuid[], $3::text[], $4::text[], $5::double precision[], $6::timestamptz[],
  $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::uuid[], $13::text[], $14::text[], $15::uuid[], $16::text[], $17::uuid[], $18::uuid[],
  $19::uuid[], $20::uuid[], $21::uuid[], $22::text[], $23::text[], $24::double precision[], $25::text[], $26::text[], $27::text[], $28::text[], $29::uuid[],
  $30::integer) AS answer`;
const V5 = `SELECT public.complete_post_response_personal_capture_v5($1, $2::uuid[], $3::text[], $4::text[], $5::double precision[], $6::timestamptz[],
  $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::uuid[], $13::text[], $14::text[], $15::uuid[], $16::text[], $17::uuid[], $18::uuid[],
  $19::uuid[], $20::uuid[], $21::uuid[], $22::text[], $23::text[], $24::double precision[], $25::text[], $26::text[], $27::uuid[], $28::integer) AS answer`;
/** items: {id, content, type?, subject?, name?, relation?}; corrections: {target, newId, content, type?, name?, relation?}. */
function v6Args(executionId, { items = [], ended = [], forget = [], corrections = [], attempt = 1 }) {
  return [executionId,
    items.map((i) => i.id), items.map((i) => i.type ?? 'PERSONAL_FACT'), items.map((i) => i.content), items.map(() => 0.65),
    items.map(() => null), items.map(() => null), items.map(() => 'CURRENT'), items.map((i) => i.subject ?? 'SELF'),
    items.map((i) => i.name ?? null), items.map((i) => i.relation ?? null),
    [], [], [], [], [], [], ended, forget,
    corrections.map((c) => c.target), corrections.map((c) => c.newId), corrections.map((c) => c.type ?? 'PERSONAL_FACT'), corrections.map((c) => c.content),
    corrections.map(() => 0.65), corrections.map(() => null), corrections.map(() => 'CURRENT'),
    corrections.map((c) => c.name ?? null), corrections.map((c) => c.relation ?? null), [], attempt];
}
/** v5's arguments: v6's without the correction label arrays. */
const v5Args = (executionId, command) => { const a = v6Args(executionId, command); return [...a.slice(0, 26), a[28], a[29]]; };
const capture = async (executionId, command) => (await one(V6, v6Args(executionId, command))).answer;
/**
 * The pre-0228 capture exactly as production ran it before 0229: v5 (v4 under 0224's fence), which records no coverage.
 * 0229 retired it from every role, so it runs here as its owner - the body is unchanged (md5-pinned in C0).
 */
const legacyCapture = async (executionId, command) => {
  await owner();
  return (await rows(V5, v5Args(executionId, command)))[0].answer;
};
const V2 = 'SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)';
/** A request-path Memory command (0152 / 0186 v2) on a new GENERATING turn whose content is the person's message. */
async function command(user, session, { kind, outcome, target, content = null, type = 'PERSONAL_FACT', message = 'أمر ذاكرة' }) {
  const t = await turn(user, session, { status: 'GENERATING', content: message });
  const writes = outcome === 'CORRECTED';
  const newId = writes ? randomUUID() : null;
  const out = await server(V2, [session, user, t.id, randomUUID(), kind, outcome, target, newId, writes ? type : null, content,
    writes ? 0.98 : null, writes ? 0.65 : null, null, [], null, null, null,
    `reply:${outcome}`, 'reply:TARGET_CHANGED', writes ? 'reply:EXISTING' : null, randomUUID(), null, null]);
  assert.deepEqual(out.map((r) => r.outcome), [outcome], `the Memory command ${kind} answered ${outcome}`);
  return newId;
}
const statusOf = async (id) => {
  await owner();
  return (await rows('SELECT status FROM public.memories WHERE id = $1', [id]))[0]?.status;
};
const coverageOf = async (id) => {
  await owner();
  return (await rows('SELECT covering_memory_ids AS ids, execution_id FROM public.memory_compound_coverages WHERE compound_memory_id = $1', [id]))[0];
};
const dispositionsOf = async (id) => {
  await owner();
  return (await rows('SELECT cause_memory_id AS cause, disposition FROM public.memory_compound_dispositions WHERE compound_memory_id = $1 ORDER BY disposition', [id]));
};
const labelOf = async (id) => {
  await owner();
  const r = (await rows('SELECT person_name AS name, person_relation AS relation, execution_id FROM public.memory_person_labels WHERE memory_id = $1', [id]))[0];
  return r ? { name: r.name, relation: r.relation, execution: r.execution_id } : null;
};
const livingOf = async (id) => {
  await owner();
  const r = (await rows('SELECT temporal, ended_at, ended_execution_id FROM public.memory_retrieval_profiles WHERE memory_id = $1', [id]))[0];
  return r ? { temporal: r.temporal, endedAt: r.ended_at?.toISOString() ?? null, execution: r.ended_execution_id } : null;
};
const standing = async (user, id) => {
  await owner();
  return (await rows('SELECT public.personal_evidence_standing_v1($1, $2, CURRENT_TIMESTAMP) AS s', [user, `memory:${id}`]))[0].s;
};
const eligible = async (user, id) => {
  await owner();
  return (await rows('SELECT $2::uuid = ANY (ARRAY(SELECT x.memory_id FROM public.canonical_eligible_memory_ids_v1($1, CURRENT_TIMESTAMP) x)) AS e', [user, id]))[0].e;
};
/** INTEL-TM-01's L3 for a Reading with these supporting Memories (a fresh Reading: no withdrawal record). */
const reliance = async (user, supporting) => {
  await owner();
  return (await rows('SELECT public.hypothesis_evidence_change_core_v1($1, $2, $3::text[], $4::text[], CURRENT_TIMESTAMP) AS c',
    [user, randomUUID(), supporting.map((id) => `memory:${id}`), []]))[0].c;
};
const backfill = async (user) => {
  await owner();
  return (await rows('SELECT public.memory_backfill_compound_coverage_v1($1) AS n', [user]))[0].n;
};

/** One turn: MEMORY_WRITE's compound and the capture's atomic facts (v6, or the pre-0228 v4 that records no coverage). */
async function compoundTurn(P, s, compoundText, facts, { legacy = false, type = 'PERSONAL_FACT' } = {}) {
  const t = await turn(P, s, { content: compoundText });
  const x = await execution(P, s, t.id);
  const compound = await memoryWrite(t.id, compoundText, type);
  const items = facts.map((f) => ({ id: randomUUID(), type, ...f }));
  assert.equal(legacy ? await legacyCapture(x, { items }) : await capture(x, { items }), 'COMPLETED');
  return { x, compound, facts: items.map((i) => i.id) };
}
/** A person with the residence + work compound (case D7 / D4): «أنا ساكن في المنصورة وبشتغل مدرس.» */
async function residenceAndWork({ legacy = false } = {}) {
  const P = await human();
  const s = await newSession(P);
  const { x, compound, facts: [residence, work] } = await compoundTurn(P, s, 'أنا ساكن في المنصورة وبشتغل مدرس.',
    [{ content: 'أنا ساكن في المنصورة.' }, { content: 'بشتغل مدرس.' }], { legacy });
  return { P, s, x, compound, residence, work };
}
/** A later turn whose capture ends these Memories (0172 / 0223's living state). */
async function endFacts(P, s, ids) {
  const t = await turn(P, s, { content: 'دي حاجة خلصت.' });
  const x = await execution(P, s, t.id);
  assert.equal(await capture(x, { ended: ids }), 'COMPLETED');
  return x;
}

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 internals owner-only; the coverage read authenticated only; v5 retired; triggers; L1 = 0213 + one line; 0228 pinned; deploy guard live', async () => {
    await owner();
    const posture = async (fn) => (await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config, p.provolatile AS volatility,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
        p.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0) AS public
      FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]))[0];
    for (const fn of INTERNALS) {
      const p = await posture(fn);
      assert.deepEqual([p.owner, p.config], ['postgres', ['search_path=""']], `${fn}: owner, search_path`);
      assert.deepEqual([p.anon, p.auth, p.service, p.public], [false, false, false, false], `${fn}: no role executes it`);
    }
    assert.equal((await posture(REDERIVE)).volatility, 'i', 'the re-derivation is IMMUTABLE');
    const read = await posture(COVERAGE_READ);
    assert.deepEqual([read.owner, read.definer, read.config, read.volatility], ['postgres', true, ['search_path=""'], 's'], 'the coverage read posture');
    assert.deepEqual([read.anon, read.auth, read.service, read.public], [false, true, false, false], 'the coverage read: authenticated only');
    const v5 = await posture(CAPTURE_V5);
    assert.deepEqual([v5.anon, v5.auth, v5.service, v5.public], [false, false, false, false], 'D6 capture v5 is retired from every role');
    const v6 = await posture(CAPTURE_V6);
    assert.deepEqual([v6.anon, v6.auth, v6.service, v6.public], [false, false, true, false], 'D6 v6 is the one server channel');
    const l1 = await posture(L1);
    assert.deepEqual([l1.owner, l1.definer, l1.config, l1.volatility, l1.anon, l1.auth, l1.service, l1.public],
      ['postgres', false, ['search_path=""'], 's', false, false, false, false], 'L1 posture unchanged (internal, invoker, STABLE)');
    const [{ src }] = await rows("SELECT replace(prosrc, E'\\r', '') AS src FROM pg_proc WHERE oid = $1::regprocedure", [L1]);
    const lines = src.split('\n');
    assert.equal(lines.filter((line) => line.includes(MARK)).length, 1, 'L1 carries exactly one marked PO-D7 line');
    const [{ h }] = await rows('SELECT md5($1) AS h', [lines.filter((line) => !line.includes(MARK)).join('\n')]);
    assert.equal(h, L1_0213, 'L1 without the marked line is 0213 §7c byte for byte');
    for (const [fn, pin] of PINS) {
      const [{ h: body }] = await rows("SELECT md5(replace(prosrc, E'\\r', '')) AS h FROM pg_proc WHERE oid = $1::regprocedure", [fn]);
      assert.equal(body, pin, `${fn}: its pinned body (0229 rewrites none of 0228's)`);
    }
    const triggers = await rows(`SELECT tgname, pg_get_triggerdef(oid) AS def FROM pg_trigger
      WHERE tgname IN ('memory_retrieval_profiles_compound_follows_ended', 'memory_control_commands_carry_correction_label') ORDER BY tgname`);
    assert.deepEqual(triggers.map((t) => t.def), [
      "CREATE TRIGGER memory_control_commands_carry_correction_label AFTER INSERT ON public.memory_control_commands FOR EACH ROW WHEN (((new.kind = 'CORRECT'::text) AND (new.outcome = 'CORRECTED'::text))) EXECUTE FUNCTION memory_carry_correction_label_v1()",
      'CREATE TRIGGER memory_retrieval_profiles_compound_follows_ended AFTER INSERT OR UPDATE OF ended_at ON public.memory_retrieval_profiles FOR EACH ROW WHEN ((new.ended_at IS NOT NULL)) EXECUTE FUNCTION memory_compound_follow_ended_v1()',
    ], 'the two 0229 triggers');
    assert.equal((M0229.match(/CREATE OR REPLACE FUNCTION/gu) ?? []).length, 1, '0229 replaces exactly one function (L1)');
    assert.match(M0229, /CREATE OR REPLACE FUNCTION public\.personal_evidence_standing_v1\(/u, 'the one replacement is L1');
    const start = M0229.indexOf('DO $$', M0229.indexOf('-- 8. DEPLOY GUARD.'));
    const end = M0229.indexOf('END$$;', start);
    assert.ok(start > 0 && end > start, 'the deploy guard of 0229');
    await q(M0229.slice(start, end + 'END$$;'.length));
  });

  await report.section('C1 the re-derivation: the run of words that replaced the old name in place, in the person\'s own spelling', async () => {
    await owner();
    const rederive = async (oldContent, newContent, name) => (await rows('SELECT public.memory_label_rederive_name_v1($1, $2, $3) AS n', [oldContent, newContent, name]))[0].n;
    assert.equal(await rederive('أختي اسمها ليلى.', 'أختي اسمها لينا.', 'ليلى'), 'لينا', 'one word replaced in place');
    assert.equal(await rederive('My brother is Omar.', 'My brother is Amr Khaled.', 'Omar'), 'Amr Khaled', 'two words, the person\'s own spelling');
    assert.equal(await rederive('أختي اسمها ليلى.', 'أختي مسافرة.', 'ليلى'), null, 'the words around the name changed: nothing re-derived');
    assert.equal(await rederive('أختي اسمها ليلى.', 'أختي اسمها مش ليلى.', 'ليلى'), null, 'a negator where the name stood');
    assert.equal(await rederive('أختي اسمها ليلى.', 'أختي اسمها ليلى.', 'ليلى'), null, 'the same name: nothing to re-derive');
    assert.equal(await rederive('ليلى صاحبة ليلى.', 'لينا صاحبة ليلى.', 'ليلى'), null, 'the old name twice: ambiguous');
    assert.equal(await rederive('أختي اسمها ليلى.', 'أختي اسمها نور الهدى محمد علي.', 'ليلى'), null, 'more than three words');
    assert.equal(await rederive('بكلم لليلى كل يوم.', 'بكلم للينا كل يوم.', 'ليلى'), null, 'not a whole-word run (a proclitic): nothing');
  });
}

// ------------------------------------------------------------------ behaviour
async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    const clauseCorrected = async () => {
      const a = await residenceAndWork();
      assert.ok(await coverageOf(a.compound), 'the compound is covered (0228)');
      const tanta = await command(a.P, a.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: a.residence, content: 'أنا ساكن في طنطا.' });
      assert.deepEqual([await statusOf(a.compound), (await dispositionsOf(a.compound)).map((d) => d.disposition)], ['SUPERSEDED', ['CORRECTED']], '0228 settles the compound CORRECTED');
      return { ...a, tanta };
    };
    await report.isolated('D7-A one clause corrected: the compound reads OTHER; the corrected fact CORRECTED; the untouched fact CURRENT and served', async () => {
      const a = await clauseCorrected();
      assert.equal(await standing(a.P, a.compound), 'OTHER', 'D7-A the compound is neutral Evidence: never support, never taint');
      assert.equal(await standing(a.P, a.residence), 'CORRECTED', 'D7-A the corrected clause\'s own fact is CORRECTED, as before');
      assert.deepEqual([await standing(a.P, a.work), await eligible(a.P, a.work), await statusOf(a.work)], ['CURRENT', true, 'ACTIVE'], 'D7-A the untouched clause is current');
      assert.deepEqual([await eligible(a.P, a.compound), await eligible(a.P, a.residence)], [false, false], 'D7-A neither stale Memory is eligible');
    });
    const untouchedRelied = async () => {
      const a = await clauseCorrected();
      assert.equal(await reliance(a.P, [a.compound, a.work]), 'NONE', 'D7-B a Reading citing the compound and the untouched fact is relied on');
    };
    await report.isolated('D7-B a Reading citing the compound and the untouched fact stays relied on (NONE), never tainted for ever', untouchedRelied);
    await report.isolated('D7-C a Reading resting on the compound alone is withheld, not tainted; one citing the corrected fact is withheld as before', async () => {
      const a = await clauseCorrected();
      assert.equal(await reliance(a.P, [a.compound]), 'NO_REMAINING_SUPPORT', 'D7-C compound alone: no current support, withheld');
      assert.equal(await reliance(a.P, [a.compound, a.tanta]), 'NONE', 'D7-C fresh Evidence can support it again (no permanent taint)');
      assert.notEqual(await reliance(a.P, [a.residence, a.work]), 'NONE', 'D7-C citing the corrected fact is never relied on');
      assert.notEqual(await reliance(a.P, [a.compound, a.residence, a.work]), 'NONE', 'D7-C nor with the compound');
    });
    await report.isolated('D7-D privacy: a forgotten or withdrawn clause keeps the compound WITHDRAWN and the Reading tainted', async () => {
      const a = await residenceAndWork();
      await command(a.P, a.s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: a.residence });
      assert.deepEqual([await statusOf(a.compound), await standing(a.P, a.compound)], ['DELETED', 'WITHDRAWN'], 'D7-D forgotten: WITHDRAWN');
      assert.equal(await reliance(a.P, [a.compound, a.work]), 'REVIEW_PENDING', 'D7-D a Reading resting on forgotten words is never revived');
      const b = await residenceAndWork();
      await command(b.P, b.s, { kind: 'DISABLE', outcome: 'DISABLED', target: b.work });
      assert.deepEqual([await statusOf(b.compound), await standing(b.P, b.compound)], ['DISABLED', 'WITHDRAWN'], 'D7-D withdrawn: WITHDRAWN');
    });

    const endedFollows = async () => {
      const a = await residenceAndWork();
      const x = await endFacts(a.P, a.s, [a.work]);
      const work = await livingOf(a.work);
      assert.ok(work?.endedAt, 'the work fact is ended');
      assert.deepEqual(await livingOf(a.compound), { temporal: 'PAST', endedAt: work.endedAt, execution: x }, 'D4-A the compound is ended with its fact');
      assert.equal((await livingOf(a.residence))?.endedAt ?? null, null, 'D4-A the other clause stays current');
      assert.deepEqual([await statusOf(a.compound), await standing(a.P, a.compound)], ['ACTIVE', 'CURRENT'], 'D4-A ended is history, not a correction');
      return { ...a, x, work };
    };
    await report.isolated('D4-A ENDED propagates: the compound covering an ended fact is ended with it (same instant and execution)', endedFollows);
    await report.isolated('D4-B a fact still held by a live equivalent copy ends nothing; an uncovered Memory never follows', async () => {
      const a = await residenceAndWork();
      await owner();
      const copy = randomUUID();
      await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
               VALUES ($1, $2, 'PERSONAL_FACT', 'بشتغل مدرس', 'USER_STATED', 0.95, 0.65, 'ACTIVE')`, [copy, a.P]);
      await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis) VALUES ($1, $2, 'SELF', 'LEGACY_FIRST_PERSON_CAPTURE')", [copy, a.P]);
      await endFacts(a.P, a.s, [a.work]);
      assert.ok((await livingOf(a.work))?.endedAt, 'the work fact is ended');
      assert.equal((await livingOf(a.compound))?.endedAt ?? null, null, 'D4-B still held by an un-ended copy: the compound is not ended');
      const s2 = await newSession(a.P);
      const t = await turn(a.P, s2, { content: 'أنا ساكن في أسوان وبحب البحر.' });
      const x = await execution(a.P, s2, t.id);
      const lone = await memoryWrite(t.id, 'أنا ساكن في أسوان وبحب البحر.');
      const aswan = randomUUID();
      assert.equal(await capture(x, { items: [{ id: aswan, content: 'أنا ساكن في أسوان.' }] }), 'COMPLETED');
      assert.equal(await coverageOf(lone), undefined, 'one fact: not covered');
      await endFacts(a.P, s2, [aswan]);
      assert.equal((await livingOf(lone))?.endedAt ?? null, null, 'D4-B an uncovered Memory never follows');
    });
    await report.isolated('D4-C once ended, always ended: a later end of the other clause leaves the compound\'s instant', async () => {
      const a = await endedFollows();
      await endFacts(a.P, a.s, [a.residence]);
      assert.deepEqual(await livingOf(a.compound), { temporal: 'PAST', endedAt: a.work.endedAt, execution: a.x }, 'D4-C unchanged');
    });

    /** An OTHER Memory with a verified label, through capture v6 (0173 / 0228). */
    const sister = async ({ content = 'أختي اسمها ليلى.', name = 'ليلى', relation = 'أختي' } = {}) => {
      const P = await human();
      const s = await newSession(P);
      const t = await turn(P, s, { content: `${content} وبتحب الرسم.` });
      const x = await execution(P, s, t.id);
      const id = randomUUID();
      assert.equal(await capture(x, { items: [{ id, content, type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', name, relation }] }), 'COMPLETED');
      return { P, s, x, id };
    };
    const renamed = async () => {
      const d = await sister();
      const next = await command(d.P, d.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: d.id, type: 'RELATIONSHIP_CONTEXT',
        content: 'أختي اسمها لينا.', message: 'لا، أختي اسمها لينا مش ليلى' });
      assert.deepEqual([await statusOf(d.id), await statusOf(next)], ['SUPERSEDED', 'ACTIVE'], 'the foreground correction applied');
      assert.deepEqual(await labelOf(next), { name: 'لينا', relation: 'أختي', execution: d.x }, 'D9-A the re-derived name, the relation, the verifying provenance');
    };
    await report.isolated('D9-A a foreground correction renaming the person re-derives the verified name from the person\'s own words', renamed);
    await report.isolated('D9-B the name untouched: the label is kept exactly', async () => {
      const d = await sister({ content: 'أختي ليلى بتشتغل دكتورة.' });
      const next = await command(d.P, d.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: d.id, type: 'RELATIONSHIP_CONTEXT',
        content: 'أختي ليلى بتشتغل مهندسة.', message: 'لا، أختي ليلى بتشتغل مهندسة' });
      assert.deepEqual(await labelOf(next), { name: 'ليلى', relation: 'أختي', execution: d.x }, 'D9-B kept');
    });
    await report.isolated('D9-C the name removed: the relation stays; D9-D the relation replaced: the name stays', async () => {
      const d = await sister();
      const next = await command(d.P, d.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: d.id, type: 'RELATIONSHIP_CONTEXT', content: 'أختي مسافرة.', message: 'أختي مسافرة' });
      assert.deepEqual(await labelOf(next), { name: null, relation: 'أختي', execution: d.x }, 'D9-C the stale name is never copied');
      const e = await sister({ content: 'أختي ليلى بتحب الرسم.' });
      const next2 = await command(e.P, e.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: e.id, type: 'RELATIONSHIP_CONTEXT',
        content: 'صاحبتي ليلى بتحب الرسم.', message: 'قصدي صاحبتي ليلى مش أختي' });
      assert.deepEqual(await labelOf(next2), { name: 'ليلى', relation: null, execution: e.x }, 'D9-D the stale relation is never copied');
    });
    await report.isolated('D9-E no label on a SELF successor, none without an old label', async () => {
      const a = await residenceAndWork();
      const tanta = await command(a.P, a.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: a.residence, content: 'أنا ساكن في طنطا.' });
      assert.equal(await labelOf(tanta), null, 'D9-E SELF: no label');
      // A legacy OTHER Memory that never had a label.
      const d = { P: a.P, s: a.s, id: randomUUID() };
      await owner();
      await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
               VALUES ($1, $2, 'RELATIONSHIP_CONTEXT', 'أختي اسمها ليلى.', 'USER_STATED', 0.95, 0.65, 'ACTIVE')`, [d.id, d.P]);
      await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis) VALUES ($1, $2, 'OTHER', 'EXPLICIT_STATEMENT')", [d.id, d.P]);
      const next = await command(d.P, d.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: d.id, type: 'RELATIONSHIP_CONTEXT', content: 'أختي اسمها لينا.' });
      assert.equal(await labelOf(next), null, 'D9-E nothing to carry');
    });

    await report.isolated('D3 the coverage read: the caller\'s own compounds only, identifiers only, bounded, authenticated only', async () => {
      const a = await residenceAndWork();
      const b = await residenceAndWork();
      await asRole('authenticated', a.P);
      const mine = await rows(`SELECT compound_memory_id AS c, covering_memory_ids AS ids FROM ${COVERAGE_READ.replace('(uuid[])', '')}($1::uuid[])`, [[a.compound, a.work, b.compound]]);
      assert.deepEqual(mine.map((r) => [r.c, new Set(r.ids)]), [[a.compound, new Set([a.residence, a.work])]], 'D3 own compound only; a fact or a foreign id has no row');
      await rejected(() => rows(`SELECT * FROM ${COVERAGE_READ.replace('(uuid[])', '')}($1::uuid[])`, [Array.from({ length: 9 }, () => randomUUID())]), ['22023'], /INVALID_MEMORY_COVERAGE_REQUEST/u);
      await rejected(() => rows(`SELECT * FROM ${COVERAGE_READ.replace('(uuid[])', '')}(ARRAY[NULL]::uuid[])`), ['22023'], /INVALID_MEMORY_COVERAGE_REQUEST/u);
      await asRole('authenticated');
      await rejected(() => rows(`SELECT * FROM ${COVERAGE_READ.replace('(uuid[])', '')}($1::uuid[])`, [[a.compound]]), ['42501'], /FORBIDDEN/u);
      await asRole('service_role');
      await rejected(() => rows(`SELECT * FROM ${COVERAGE_READ.replace('(uuid[])', '')}($1::uuid[])`, [[a.compound]]), ['42501'], /permission denied/u);
      await owner();
    });

    const preCorrected = async () => {
      const a = await residenceAndWork({ legacy: true });
      assert.equal(await coverageOf(a.compound), undefined, 'D8 the pre-0228 capture recorded no coverage');
      await command(a.P, a.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: a.residence, content: 'أنا ساكن في طنطا.' });
      assert.equal(await statusOf(a.compound), 'ACTIVE', 'D8 uncovered, the compound kept the old city (the pre-0228 defect)');
      assert.equal(await backfill(a.P), 1, 'D8-A the backfill covers it');
      assert.deepEqual(new Set((await coverageOf(a.compound)).ids), new Set([a.residence, a.work]), 'D8-A by the same rule as 0228');
      assert.deepEqual([await statusOf(a.compound), (await dispositionsOf(a.compound)).map((d) => [d.cause, d.disposition])],
        ['SUPERSEDED', [[a.residence, 'CORRECTED']]], 'D8-A what already happened is settled');
      assert.equal(await standing(a.P, a.compound), 'OTHER', 'D8-A and it reads like a post-0228 compound (PO-D7)');
      return a;
    };
    await report.isolated('D8-A a pre-0228 compound whose fact was corrected: covered, settled CORRECTED', preCorrected);
    await report.isolated('D8-B forgotten -> FORGOTTEN; corrected and forgotten -> FORGOTTEN (withdrawal first)', async () => {
      const a = await residenceAndWork({ legacy: true });
      await command(a.P, a.s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: a.work });
      assert.equal(await backfill(a.P), 1);
      assert.deepEqual([await statusOf(a.compound), (await dispositionsOf(a.compound)).map((d) => d.disposition)], ['DELETED', ['FORGOTTEN']], 'D8-B forgotten');
      const b = await residenceAndWork({ legacy: true });
      await command(b.P, b.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: b.residence, content: 'أنا ساكن في طنطا.' });
      await command(b.P, b.s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: b.work });
      assert.equal(await backfill(b.P), 1);
      assert.deepEqual([await statusOf(b.compound), (await dispositionsOf(b.compound)).map((d) => [d.cause, d.disposition])], ['DELETED', [[b.work, 'FORGOTTEN']]],
        'D8-B privacy first');
    });
    await report.isolated('D8-C an already-ended fact ends the pre-0228 compound', async () => {
      const a = await residenceAndWork({ legacy: true });
      const x = await endFacts(a.P, a.s, [a.work]);
      assert.equal((await livingOf(a.compound))?.endedAt ?? null, null, 'uncovered: the compound did not follow (pre-0229 state)');
      assert.equal(await backfill(a.P), 1);
      assert.deepEqual(await livingOf(a.compound), { temporal: 'PAST', endedAt: (await livingOf(a.work)).endedAt, execution: x }, 'D8-C ended with its fact');
      assert.equal(await statusOf(a.compound), 'ACTIVE');
    });
    await report.isolated('D8-D nothing happened: covered and ACTIVE, and the next change moves it', async () => {
      const a = await residenceAndWork({ legacy: true });
      assert.equal(await backfill(a.P), 1);
      assert.deepEqual([await statusOf(a.compound), await dispositionsOf(a.compound)], ['ACTIVE', []], 'D8-D nothing to settle');
      await command(a.P, a.s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: a.residence });
      assert.equal(await statusOf(a.compound), 'DELETED', 'D8-D now it follows (0228)');
    });
    await report.isolated('D8-E idempotent; an uncovered tiling stays uncovered; another person untouched', async () => {
      const a = await preCorrected();
      assert.equal(await backfill(a.P), 0, 'D8-E a second run covers nothing more');
      assert.equal((await dispositionsOf(a.compound)).length, 1, 'D8-E nothing settled twice');
      const P = await human();
      const s = await newSession(P);
      const loose = await compoundTurn(P, s, 'أنا ساكن في المنصورة وبشتغل مدرس وبحب الكورة.', [{ content: 'أنا ساكن في المنصورة.' }, { content: 'بشتغل مدرس.' }], { legacy: true });
      const other = await residenceAndWork({ legacy: true });
      assert.equal(await backfill(P), 0, 'D8-E a compound with content no fact holds is never covered');
      assert.equal(await coverageOf(loose.compound), undefined);
      assert.equal(await coverageOf(other.compound), undefined, 'D8-E another person\'s compound is not touched by this person\'s backfill');
    });

    await report.isolated('D6 capture v5 cannot be executed by the server channel; v6 can', async () => {
      const a = await residenceAndWork();
      const t = await turn(a.P, a.s, { content: 'x' });
      const x = await execution(a.P, a.s, t.id);
      const args = v6Args(x, { items: [{ id: randomUUID(), content: 'بحب البحر.' }] });
      await asRole('service_role');
      await rejected(() => rows(`SELECT ${CAPTURE_V5.replace(/\(.*$/u, '')}($1, $2::uuid[], $3::text[], $4::text[], $5::double precision[], $6::timestamptz[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::uuid[], $13::text[], $14::text[], $15::uuid[], $16::text[], $17::uuid[], $18::uuid[], $19::uuid[], $20::uuid[], $21::uuid[], $22::text[], $23::text[], $24::double precision[], $25::text[], $26::text[], $27::uuid[], $28::integer)`,
        [...args.slice(0, 26), args[28], 1]), ['42501'], /permission denied/u);
      await owner();
      assert.equal(await capture(x, { items: [{ id: randomUUID(), content: 'بحب البحر.' }] }), 'COMPLETED', 'D6 v6 serves');
    });

    await report.isolated('O4 the standing read of the degraded retrieval: the owner\'s living state under RLS, nobody else\'s', async () => {
      const a = await residenceAndWork();
      await endFacts(a.P, a.s, [a.work]);
      const b = await human();
      const read = 'SELECT memory_id, temporal, ended_at IS NOT NULL AS ended FROM public.memory_retrieval_profiles WHERE memory_id = ANY ($1::uuid[]) ORDER BY memory_id';
      await asRole('authenticated', a.P);
      const own = await rows(read, [[a.work, a.compound, a.residence]]);
      assert.deepEqual(new Set(own.filter((r) => r.ended).map((r) => r.memory_id)), new Set([a.work, a.compound]), 'O4 the owner sees which of their Memories are ended');
      await asRole('authenticated', b);
      assert.deepEqual(await rows(read, [[a.work, a.compound, a.residence]]), [], 'O4 another person sees none of it');
      await owner();
    });

    // The negative controls install a weakened function (from its own live definition) and require the scenario to FAIL.
    const defective = async (fn, mutate) => {
      await owner();
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [fn]);
      const weakened = mutate(normalize(def));
      assert.notEqual(weakened, normalize(def), 'the weakening matched nothing, so nothing was proven');
      await q(weakened);
    };
    const mustFail = async (scenario, pattern) => {
      await q('SAVEPOINT control');
      let error = null;
      try { await scenario(); } catch (caught) { error = caught; } finally {
        await q('ROLLBACK TO SAVEPOINT control');
        await q('RELEASE SAVEPOINT control');
        await owner();
      }
      assert.ok(error, 'the scenario PASSED against the defective function: it proves nothing');
      assert.match(String(error.message), pattern, `the scenario failed for the right reason (${error.message})`);
    };
    await report.isolated('N1 NEGATIVE CONTROL: L1 without the PO-D7 line - the untouched clause\'s Reading is tainted', async () => {
      await defective(L1, (def) => def.split('\n').filter((line) => !line.includes(MARK)).join('\n'));
      await mustFail(untouchedRelied, /D7-B a Reading citing the compound and the untouched fact is relied on/u);
    });
    await report.isolated('N2 NEGATIVE CONTROL: the ended trigger a no-op - the compound keeps serving as current', async () => {
      await defective(FOLLOW, (def) => def.replace('BEGIN\n  IF TG_OP', 'BEGIN\n  RETURN NULL;\n  IF TG_OP'));
      await mustFail(endedFollows, /D4-A the compound is ended with its fact/u);
    });
    await report.isolated('N3 NEGATIVE CONTROL: propagation without the "still held" test - a held fact ends the compound', async () => {
      await defective(PROPAGATE, (def) => def.replace('CONTINUE WHEN EXISTS (SELECT 1 FROM public.memories x', 'CONTINUE WHEN false AND EXISTS (SELECT 1 FROM public.memories x'));
      await mustFail(async () => {
        const a = await residenceAndWork();
        await owner();
        const copy = randomUUID();
        await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
                 VALUES ($1, $2, 'PERSONAL_FACT', 'بشتغل مدرس', 'USER_STATED', 0.95, 0.65, 'ACTIVE')`, [copy, a.P]);
        await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis) VALUES ($1, $2, 'SELF', 'LEGACY_FIRST_PERSON_CAPTURE')", [copy, a.P]);
        await endFacts(a.P, a.s, [a.work]);
        assert.equal((await livingOf(a.compound))?.endedAt ?? null, null, 'D4-B still held by an un-ended copy: the compound is not ended');
      }, /D4-B still held/u);
    });
    await report.isolated('N4 NEGATIVE CONTROL: the label carry a no-op - the corrected sister has no name', async () => {
      await defective(CARRY, (def) => def.replace('BEGIN\n  IF NEW.target_memory_id IS NULL', 'BEGIN\n  RETURN NULL;\n  IF NEW.target_memory_id IS NULL'));
      await mustFail(renamed, /D9-A the re-derived name/u);
    });
    await report.isolated('N5 NEGATIVE CONTROL: no re-derivation - the renamed sister keeps no name', async () => {
      await defective(REDERIVE, (def) => def.replace('BEGIN\n  n := coalesce', 'BEGIN\n  RETURN NULL;\n  n := coalesce'));
      await mustFail(renamed, /D9-A the re-derived name/u);
    });
    await report.isolated('N6 NEGATIVE CONTROL: the backfill without the settle - the pre-0228 compound keeps the old city', async () => {
      await defective(BACKFILL, (def) => def.replace('IF v_disposition IS NOT NULL THEN', 'IF false AND v_disposition IS NOT NULL THEN'));
      await mustFail(preCorrected, /D8-A what already happened is settled/u);
    });
    await report.isolated('N7 NEGATIVE CONTROL: the coverage read without the owner filter - another person\'s coverage leaks', async () => {
      await defective(COVERAGE_READ, (def) => def.replace('WHERE c.user_id = caller AND', 'WHERE'));
      await mustFail(async () => {
        const a = await residenceAndWork();
        const b = await residenceAndWork();
        await asRole('authenticated', a.P);
        const seen = await rows(`SELECT compound_memory_id AS c FROM ${COVERAGE_READ.replace('(uuid[])', '')}($1::uuid[])`, [[a.compound, b.compound]]);
        await owner();
        assert.deepEqual(seen.map((r) => r.c), [a.compound], 'D3 own compound only');
      }, /D3 own compound only/u);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0229', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0229', { query: q, restore: () => owner() });
  setStage('catalogue');
  await q('BEGIN');
  try { await verifyCatalogue(report); } finally { await q('ROLLBACK'); await owner(); }
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  console.log(`0229 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
