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
//
// THE HISTORY OF A FOREGROUND MEMORY COMMAND IN ITS OWN CONVERSATION (section 6b). These scenarios need what production
// has: the command's transaction and the establishment of its turn are SEPARATE, committed transactions (the restatement
// runs at the establishment's COMMIT and identifies the command's events by their transaction). They therefore commit, on
// fresh synthetic people, and remove every row of those people at the end (replica mode, as the fixture cleanups do).
//   H-A CORRECT: K(TC) of the conversation shows the old fact ACTIVE (and no new one) at every position before the command
//       turn's last user position - also after the command and while its message is only partly committed - and the old
//       fact SUPERSEDED, the new one ACTIVE and the settled compound SUPERSEDED from that position on; a conversation
//       that began before the command is unchanged, one that begins after it shows the correction at K(1)
//   H-B FORGET and DISABLE are restated the same way (DELETED / DISABLED from the command turn's position on)
//   H-C once: a later batch of the same turn neither adds nor moves anything; a command that changed nothing restates nothing
//   H-N1 NEGATIVE CONTROL: the restatement a no-op - the conversation keeps the corrected fact ACTIVE after the correction
//   H-N2 COUNTERFACTUAL: beginning the historical capture inside the finalize (the open head) shows the correction BEFORE
//        the person said it - the reason 0229 positions it at the establishment instead
//   H-D THE REAL-PROVIDER ORDER (acceptance finding 4d / 7c): the command of a conversation's SECOND message is finalized
//       before its FIRST exchange is established (the baseline is cut after the command) - K(TC) still shows nothing of
//       the correction before the command turn's last user position, and it never enters the conversation's baseline
//   H-N3 NEGATIVE CONTROL: the baseline trigger a no-op - the same order shows the correction from K(1) (the observed defect)
//   H-E NO PENDING TRIGGER EVENTS: a transaction that commits a USER unit and then ALTERs conversation_units succeeds
//       (verify-migration-0093 / 0098 do this); COUNTERFACTUAL: the restatement as a DEFERRED constraint trigger fails 55006
import assert from 'node:assert/strict';
import { before0315Standing } from './isr-01-0315-anchor.mjs'; // ISR-01, the final focused package (0315; declared)
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { bodyHolderOf, forgetAtomicityApplied, withoutForgetAtomicityLine } from './isr-01-0249-anchors.mjs';
import { before0321 } from './pmc-0321-anchor.mjs'; // (0321, declared: a correction made on the screen counts by its own time)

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
const HISTORY = 'public.history_material_in_session_v1()';
const BASELINE = 'public.history_session_baseline_before_own_commands_v1()';
const INTERNALS = [PROPAGATE, FOLLOW, REDERIVE, CARRY, BACKFILL, HISTORY, BASELINE];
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
    const lines = before0315Standing(src).split('\n');
    assert.equal(lines.filter((line) => line.includes(MARK)).length, 1, 'L1 carries exactly one marked PO-D7 line');
    const [{ h }] = await rows('SELECT md5($1) AS h', [lines.filter((line) => !line.includes(MARK)).join('\n')]);
    assert.equal(h, L1_0213, 'L1 without the marked line is 0213 §7c byte for byte');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 0249 (DEC-11; database/isr-01-0249-anchors.mjs): once 0249 is applied v6 is the
    // retrying entry point; the pinned v6 body lives in its owner-only core with exactly ONE added marked line, removed here.
    const atomicity = await forgetAtomicityApplied((t) => rows(t));
    for (const [fn, pin] of PINS) {
      const holder = bodyHolderOf(fn, atomicity);
      const [{ src }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [holder]);
      const [{ h: body }] = await rows("SELECT md5(replace($1, E'\\r', '')) AS h", [holder === fn ? before0321(fn.split('(')[0], src.replace(/\r\n/gu, '\n')) : withoutForgetAtomicityLine(src)]);
      assert.equal(body, pin, `${fn}: its pinned body (0229 rewrites none of 0228's)`);
    }
    const triggers = await rows(`SELECT tgname, pg_get_triggerdef(oid) AS def FROM pg_trigger
      WHERE tgname IN ('memory_retrieval_profiles_compound_follows_ended', 'memory_control_commands_carry_correction_label',
                       'conversation_units_memory_command_history', 'session_historical_baselines_before_own_commands') ORDER BY tgname`);
    assert.deepEqual(triggers.map((t) => t.def), [
      "CREATE TRIGGER conversation_units_memory_command_history AFTER INSERT ON public.conversation_units FOR EACH ROW WHEN ((new.source_role = 'USER'::text)) EXECUTE FUNCTION history_material_in_session_v1()",
      "CREATE TRIGGER memory_control_commands_carry_correction_label AFTER INSERT ON public.memory_control_commands FOR EACH ROW WHEN (((new.kind = 'CORRECT'::text) AND (new.outcome = 'CORRECTED'::text))) EXECUTE FUNCTION memory_carry_correction_label_v1()",
      'CREATE TRIGGER memory_retrieval_profiles_compound_follows_ended AFTER INSERT OR UPDATE OF ended_at ON public.memory_retrieval_profiles FOR EACH ROW WHEN ((new.ended_at IS NOT NULL)) EXECUTE FUNCTION memory_compound_follow_ended_v1()',
      'CREATE TRIGGER session_historical_baselines_before_own_commands BEFORE INSERT ON public.session_historical_baselines FOR EACH ROW EXECUTE FUNCTION history_session_baseline_before_own_commands_v1()',
    ], 'the four 0229 triggers (none deferred)');
    assert.equal((M0229.match(/CREATE OR REPLACE FUNCTION/gu) ?? []).length, 1, '0229 replaces exactly one function (L1)');
    assert.match(M0229, /CREATE OR REPLACE FUNCTION public\.personal_evidence_standing_v1\(/u, 'the one replacement is L1');
    const start = M0229.indexOf('DO $$', M0229.indexOf('-- 8. DEPLOY GUARD.'));
    const end = M0229.indexOf('END$$;', start);
    assert.ok(start > 0 && end > start, 'the deploy guard of 0229');
    // RE-ANCHORED by ISR-01, the final focused package (0315, 2026-12-27; declared): the guard is asked of L1 as 0229 left it (0315's two counted edits undone, then put back).
    const [{ def }] = await rows("SELECT replace(pg_get_functiondef($1::regprocedure), E'\\r', '') AS def", [L1]);
    try { await q(before0315Standing(def)); await q(M0229.slice(start, end + 'END$$;'.length)); } finally { await q(def); }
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
    // RE-ANCHORED by ISR-01 Stage 4 (0290, PO "Final Cognitive Freedom & Knowledge Integrity Completion", 2026-12-22,
    // constraint 2; a declared re-anchor): whether a label still names the person of a replacement is no longer decided
    // by which words occur in the old text, the new text or the message. The request path has no model reading to
    // follow, so its trigger writes NO label: the replacement stays someone else's, and no unjudged name stands beside
    // it. D9-A..D9-D below are that rule; public.memory_label_rederive_name_v1 / memory_label_stale_v1 stay defined
    // (their own assertions above still hold) and are called by nothing.
    const subjectOf = async (u, id) => (await rows('SELECT public.memory_subject_v1($1, $2) AS s', [u, id]))[0].s;
    const renamed = async () => {
      const d = await sister();
      const next = await command(d.P, d.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: d.id, type: 'RELATIONSHIP_CONTEXT',
        content: 'أختي اسمها لينا.', message: 'لا، أختي اسمها لينا مش ليلى' });
      assert.deepEqual([await statusOf(d.id), await statusOf(next)], ['SUPERSEDED', 'ACTIVE'], 'the foreground correction applied');
      assert.equal(await labelOf(next), null, 'D9-A no unjudged label');
      assert.equal(await subjectOf(d.P, next), 'OTHER', 'D9-A the replacement stays someone else\'s');
    };
    await report.isolated('D9-A a foreground correction renaming the person writes no label: the stale name never stands beside the correction', renamed);
    await report.isolated('D9-B the name untouched: no label is copied unjudged either (no test of the words decides)', async () => {
      const d = await sister({ content: 'أختي ليلى بتشتغل دكتورة.' });
      const next = await command(d.P, d.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: d.id, type: 'RELATIONSHIP_CONTEXT',
        content: 'أختي ليلى بتشتغل مهندسة.', message: 'لا، أختي ليلى بتشتغل مهندسة' });
      assert.equal(await labelOf(next), null, 'D9-B no unjudged label');
      assert.equal(await subjectOf(d.P, next), 'OTHER', 'D9-B someone else\'s');
    });
    await report.isolated('D9-C the name removed, D9-D the relation replaced: no part of the old label is copied', async () => {
      const d = await sister();
      const next = await command(d.P, d.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: d.id, type: 'RELATIONSHIP_CONTEXT', content: 'أختي مسافرة.', message: 'أختي مسافرة' });
      assert.equal(await labelOf(next), null, 'D9-C the stale name is never copied');
      const e = await sister({ content: 'أختي ليلى بتحب الرسم.' });
      const next2 = await command(e.P, e.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: e.id, type: 'RELATIONSHIP_CONTEXT',
        content: 'صاحبتي ليلى بتحب الرسم.', message: 'قصدي صاحبتي ليلى مش أختي' });
      assert.equal(await labelOf(next2), null, 'D9-D the stale relation is never copied');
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
    // RE-ANCHORED by ISR-01 Stage 4 (0290): the control of the re-anchored D9-A - a trigger that copies the corrected
    // Memory's label unjudged leaves the old name beside the renamed sister, and D9-A sees it.
    await report.isolated('N4 NEGATIVE CONTROL: a label carry that copies the old label unjudged - the renamed sister keeps the stale name', async () => {
      await defective(CARRY, (def) => def.replace('BEGIN\n', `BEGIN
  INSERT INTO public.memory_person_labels (memory_id, user_id, person_name, person_relation, execution_id)
    SELECT NEW.result_memory_id, l.user_id, l.person_name, l.person_relation, l.execution_id
      FROM public.memory_person_labels l WHERE l.memory_id = NEW.target_memory_id AND l.user_id = NEW.user_id;
`));
      await mustFail(renamed, /D9-A no unjudged label/u);
    });
    // N5 (the re-derivation off) controlled a path the request no longer takes; the function's own assertions stand above.
    await report.isolated('N5 the re-derivation is called by nothing: no function of the database names it', async () => {
      await owner();
      assert.deepEqual(await rows(`SELECT p.proname AS f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND p.prosrc ~ 'memory_label_rederive_name_v1' ORDER BY 1`), [], 'no caller');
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

// ------------------------------------------------------------------ the history of a foreground Memory command (6b)
const committedPeople = [];
/** One committed transaction; a failure rolls it back and rethrows. */
async function committed(work) {
  await owner();
  await q('BEGIN');
  try {
    const out = await work();
    await owner();
    await q('COMMIT');
    return out;
  } catch (error) {
    await q('ROLLBACK').catch(() => undefined);
    await owner();
    throw error;
  }
}
/** The person's K(TC) of a conversation as id -> status, through the read the product uses (projection v2). Inside a transaction. */
async function knownNow(P, session, tc) {
  await asRole('authenticated', P);
  const [{ materials }] = await rows('SELECT materials FROM public.get_session_historical_projection_v2($1, $2)', [session, tc]);
  await owner();
  return new Map(materials.map((m) => [m.id, m.statusAtTc]));
}
/** The same, in its own read-only transaction. */
async function known(P, session, tc) {
  await q('BEGIN');
  try {
    return await knownNow(P, session, tc);
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}
async function inSessionEvents(session) {
  await owner();
  return rows(`SELECT memory_id, to_status, session_position, same_sp_event_sequence::int AS seq, world_version::text AS wv
                 FROM public.historical_material_events WHERE session_id = $1 ORDER BY memory_id, world_version`, [session]);
}
/** A covered conversation of one USER and one ASSISTANT message (SP 1, 2), begun now. */
async function conversation(P) {
  return committed(() => rt.provisionConversation(P, { turns: 2, unitsPerTurn: 1 }));
}
/** The person: the residence + work compound captured (committed), then a conversation that knows it at its baseline. */
async function historyFixture() {
  const a = await committed(() => residenceAndWork());
  committedPeople.push(a.P);
  const c = await conversation(a.P);
  return { ...a, c };
}
/** The command's own transaction (the request path), committed: the finalize v2 with the person's message as its turn. */
async function commandTurn(fx, spec) {
  return committed(async () => {
    const newId = await command(fx.P, fx.c.session, spec);
    await owner();
    const [t] = await rows(`SELECT c.source_turn_id AS user_turn,
        (SELECT a.id FROM public.conversation_turns a WHERE a.session_id = c.session_id AND a.role = 'ASSISTANT'
          ORDER BY a.created_at DESC, a.id LIMIT 1) AS assistant_turn
      FROM public.memory_control_commands c WHERE c.session_id = $1 ORDER BY c.created_at DESC LIMIT 1`, [fx.c.session]);
    return { newId, userTurn: t.user_turn, assistantTurn: t.assistant_turn };
  });
}
/** The establishment of a turn: `count` committed units of `role` at the next Session Positions (no commit here). */
async function establish(fx, turnId, role, count) {
  await owner();
  const batch = randomUUID();
  await q(`INSERT INTO public.conversation_unit_commit_batches
             (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
              unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
           VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), $6, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
  [batch, fx.P, fx.c.session, turnId, Buffer.from(batch, 'utf8'), count]);
  const [{ next }] = await rows('SELECT COALESCE(max(ordinal_within_turn) + 1, 0)::int AS next FROM public.conversation_units WHERE source_turn_id = $1', [turnId]);
  const positions = [];
  for (let u = 0; u < count; u += 1) {
    const sp = fx.c.liveHead + 1;
    const body = `unit ${u + 1} of a synthetic message`;
    await q(`INSERT INTO public.conversation_units
               (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality, ordinal_within_turn,
                source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', $7, 0, $8, $9, sha256(convert_to($9, 'UTF8')), $10)`,
    [randomUUID(), fx.P, fx.c.session, turnId, batch, role, next + u, [...body].length, body, sp]);
    await q('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [fx.c.session, sp]);
    fx.c.liveHead = sp;
    positions.push(sp);
  }
  return positions;
}
/** The command turn's exchange (two USER units, one ASSISTANT unit) - committed, or left open for the caller. */
async function establishExchangeNow(fx, turn) {
  const user = await establish(fx, turn.userTurn, 'USER', 2);
  const assistant = await establish(fx, turn.assistantTurn, 'ASSISTANT', 1);
  return { user, assistant };
}
const establishExchange = (fx, turn) => committed(() => establishExchangeNow(fx, turn));
const statusIn = (k, id) => k.get(id) ?? 'UNKNOWN';

async function verifyHistory(report) {
  // The correction case, shared by H-A, H-C and the negative control.
  const corrected = async () => {
    const fx = await historyFixture();
    const before = await conversation(fx.P);
    const lhBefore = fx.c.liveHead;
    const turn = await commandTurn(fx, { kind: 'CORRECT', outcome: 'CORRECTED', target: fx.work, content: 'بشتغل في المستشفى.',
      message: 'أنا مبقتش بشتغل مدرس، بشتغل في المستشفى.' });
    return { fx, before, lhBefore, turn };
  };
  /** `read` is known (own transaction) or knownNow (inside the caller's open transaction). */
  const correctionVisibleOnlyFromItsSpeech = async ({ fx, lhBefore, turn }, positions, read = known) => {
    const last = positions.user.at(-1);
    assert.ok(lhBefore < positions.user[0], 'the command was finalized before its units existed');
    for (let tc = 1; tc < last; tc += 1) {
      const k = await read(fx.P, fx.c.session, tc);
      assert.deepEqual([statusIn(k, fx.work), statusIn(k, turn.newId), statusIn(k, fx.compound)], ['ACTIVE', 'UNKNOWN', 'ACTIVE'],
        `H-A K(${tc}) before the end of the correcting message (SP ${last}): the old fact ACTIVE, no new fact`);
    }
    for (let tc = last; tc <= fx.c.liveHead; tc += 1) {
      const k = await read(fx.P, fx.c.session, tc);
      assert.deepEqual([statusIn(k, fx.work), statusIn(k, turn.newId), statusIn(k, fx.compound), statusIn(k, fx.residence)],
        ['SUPERSEDED', 'ACTIVE', 'SUPERSEDED', 'ACTIVE'],
        `H-A K(${tc}) from the end of the correcting message on: the old fact SUPERSEDED, the new one ACTIVE, the settled compound SUPERSEDED, the untouched fact ACTIVE`);
    }
  };

  await report.section('H-A CORRECT: K(TC) of its own conversation changes at the correcting message, never before; other conversations as before', async () => {
    const run = await corrected();
    const { fx, before, lhBefore, turn } = run;
    const k0 = await known(fx.P, fx.c.session, lhBefore);
    assert.deepEqual([statusIn(k0, fx.work), statusIn(k0, turn.newId)], ['ACTIVE', 'UNKNOWN'], 'H-A after the command, before its establishment: nothing moved in this conversation');
    assert.deepEqual(await inSessionEvents(fx.c.session), [], 'H-A no in-session material event before the speech is committed');
    const positions = await establishExchange(fx, turn);
    await correctionVisibleOnlyFromItsSpeech(run, positions);
    const events = await inSessionEvents(fx.c.session);
    assert.ok(events.length >= 3 && events.every((e) => e.session_position === positions.user.at(-1) && e.seq === 0),
      'H-A every restated event at the last user position of the command turn, same-SP order 0');
    assert.equal(new Set(events.map((e) => e.wv)).size, 1, 'H-A one world version: the command\'s own transaction');
    await owner();
    const [{ n }] = await rows('SELECT count(*)::int AS n FROM public.historical_material_events WHERE user_id = $1 AND session_id IS NULL AND world_version = $2',
      [fx.P, events[0].wv]);
    assert.equal(n, events.length, 'H-A the world-only originals are kept, one restatement each');
    const kb = await known(fx.P, before.session, before.liveHead);
    assert.deepEqual([statusIn(kb, fx.work), statusIn(kb, turn.newId)], ['ACTIVE', 'UNKNOWN'], 'H-A a conversation begun before the command is unchanged');
    assert.deepEqual(await inSessionEvents(before.session), [], 'H-A nothing is restated in another conversation');
    const after = await conversation(fx.P);
    const ka = await known(fx.P, after.session, 1);
    assert.deepEqual([statusIn(ka, fx.work), statusIn(ka, turn.newId)], ['SUPERSEDED', 'ACTIVE'], 'H-A the next conversation knows the correction from K(1)');
    evidence.history = { lhBefore, positions, restated: events.length };
  });

  await report.section('H-B FORGET and DISABLE are restated the same way, at the command turn\'s position', async () => {
    for (const [kind, outcome, status] of [['FORGET', 'FORGOTTEN', 'DELETED'], ['DISABLE', 'DISABLED', 'DISABLED']]) {
      const fx = await historyFixture();
      const lh = fx.c.liveHead;
      const turn = await commandTurn(fx, { kind, outcome, target: fx.residence, message: 'انسى موضوع السكن ده.' });
      // RE-ANCHORED by R3 WP2 (0328 / AM-03, declared): what the person asked to forget leaves their map at once, at every position; what is only no longer used stays.
      const forgotten = kind === 'FORGET'; const shown = (was) => (forgotten ? 'UNKNOWN' : was);
      assert.equal(statusIn(await known(fx.P, fx.c.session, lh), fx.residence), shown('ACTIVE'), `H-B ${kind}: before the establishment, ACTIVE`);
      const positions = await establishExchange(fx, turn);
      const last = positions.user.at(-1);
      assert.equal(statusIn(await known(fx.P, fx.c.session, last - 1), fx.residence), shown('ACTIVE'), `H-B ${kind}: before the end of the message, ACTIVE`);
      const k = await known(fx.P, fx.c.session, last);
      assert.deepEqual([statusIn(k, fx.residence), statusIn(k, fx.work)], [shown(status), 'ACTIVE'], `H-B ${kind}: ${status} from the command turn's position, the other fact untouched`);
    }
  });

  await report.section('H-C once: a later batch of the same turn changes nothing; a command that changed nothing restates nothing', async () => {
    const run = await corrected();
    const positions = await establishExchange(run.fx, run.turn);
    const first = await inSessionEvents(run.fx.c.session);
    await committed(() => establish(run.fx, run.turn.userTurn, 'USER', 1));
    assert.deepEqual(await inSessionEvents(run.fx.c.session), first, 'H-C the later batch neither adds nor moves a restatement');
    await correctionVisibleOnlyFromItsSpeech(run, positions);
    const fx = await historyFixture();
    const turn = await commandTurn(fx, { kind: 'FORGET', outcome: 'TARGET_NOT_FOUND', target: null, message: 'انسى حاجة مش موجودة.' });
    await establishExchange(fx, turn);
    assert.deepEqual(await inSessionEvents(fx.c.session), [], 'H-C nothing changed, nothing restated');
  });

  await report.section('H-N1 NEGATIVE CONTROL: the restatement a no-op - the conversation keeps the corrected fact ACTIVE after the correction', async () => {
    const run = await corrected();
    await owner();
    const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [HISTORY]);
    const weakened = normalize(def).replace('BEGIN\n  SELECT * INTO cmd', 'BEGIN\n  RETURN NULL;\n  SELECT * INTO cmd');
    assert.notEqual(weakened, normalize(def), 'the weakening matched nothing, so nothing was proven');
    const attempt = async (install) => {
      await q('BEGIN');
      try {
        if (install) await q(weakened);
        const positions = await establishExchangeNow(run.fx, run.turn);
        await q('SET CONSTRAINTS ALL IMMEDIATE');
        await correctionVisibleOnlyFromItsSpeech(run, positions, knownNow);
        return null;
      } catch (caught) {
        return caught;
      } finally {
        await q('ROLLBACK');
        await owner();
        run.fx.c.liveHead = run.lhBefore;
      }
    };
    const error = await attempt(true);
    assert.ok(error, 'the scenario PASSED without the restatement: it proves nothing');
    assert.match(String(error.message), /H-A K\(\d+\) from the end of the correcting message on/u, `failed for the right reason (${error.message})`);
    const control = await attempt(false);
    assert.equal(control, null, `the same fixture with the real function restates it (${control?.message ?? ''})`);
  });

  await report.section('H-N2 COUNTERFACTUAL: a capture begun inside the finalize shows the correction before the person said it', async () => {
    const fx = await historyFixture();
    const lh = fx.c.liveHead;
    await q('BEGIN');
    try {
      await owner();
      await rows('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [fx.P, fx.c.session]);
      const newId = await command(fx.P, fx.c.session, { kind: 'CORRECT', outcome: 'CORRECTED', target: fx.work, content: 'بشتغل في المستشفى.' });
      const k = await knownNow(fx.P, fx.c.session, lh);
      assert.deepEqual([statusIn(k, fx.work), statusIn(k, newId)], ['SUPERSEDED', 'ACTIVE'],
        'H-N2 the open-head capture places the correction at the PREVIOUS exchange\'s position (before its speech)');
    } finally {
      await q('ROLLBACK');
      await owner();
    }
  });
}

/**
 * The real-provider order: the conversation's FIRST message is spoken and answered but its exchange is not yet
 * established (no SP, no baseline) when the person's SECOND message - a correction - is finalized; the first exchange is
 * established only afterwards (its SP(1) cuts the baseline, after the command), then the command turn's own exchange.
 */
async function lateFirstExchange() {
  const a = await committed(() => residenceAndWork());
  committedPeople.push(a.P);
  const c = await committed(async () => {
    const session = await newSession(a.P);
    const first = await turn(a.P, session, { content: 'رسالة أولى عادية' });
    const reply = randomUUID();
    await owner();
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at, updated_at, completed_at)
             VALUES ($1, $2, $3, 'ASSISTANT', 'COMPLETED', 'رد عادي', $4, $4, $4)`, [reply, session, a.P, nextInstant()]);
    return { session, liveHead: 0, first: { userTurn: first.id, assistantTurn: reply } };
  });
  const fx = { ...a, c };
  const correction = await commandTurn(fx, { kind: 'CORRECT', outcome: 'CORRECTED', target: fx.work, content: 'بشتغل في المستشفى.',
    message: 'أنا مبقتش بشتغل مدرس، بشتغل في المستشفى.' });
  await owner();
  assert.equal((await rows('SELECT count(*)::int AS n FROM public.session_historical_baselines WHERE session_id = $1', [c.session]))[0].n, 0,
    'H-D the command was finalized before the conversation had a baseline');
  return { fx, turn: correction };
}
/** Inside the caller's transaction: the first exchange established now (SP 1, 2 - the baseline is cut), then the command turn's. */
async function establishLate(run) {
  const first = { user: await establish(run.fx, run.fx.c.first.userTurn, 'USER', 1), assistant: await establish(run.fx, run.fx.c.first.assistantTurn, 'ASSISTANT', 1) };
  const lhBefore = run.fx.c.liveHead;
  const positions = await establishExchangeNow(run.fx, run.turn);
  return { first, lhBefore, positions };
}

async function verifyLateBaseline(report) {
  // The H-A expectations, read inside the caller's transaction.
  const visibleOnlyFromItsSpeech = async (run, { lhBefore, positions }) => {
    const last = positions.user.at(-1);
    assert.ok(lhBefore < positions.user[0], 'the first exchange precedes the command turn');
    for (let tc = 1; tc < last; tc += 1) {
      const k = await knownNow(run.fx.P, run.fx.c.session, tc);
      assert.deepEqual([statusIn(k, run.fx.work), statusIn(k, run.turn.newId), statusIn(k, run.fx.compound)], ['ACTIVE', 'UNKNOWN', 'ACTIVE'],
        `H-D K(${tc}) before the end of the correcting message (SP ${last}): the old fact ACTIVE, no new fact`);
    }
    for (let tc = last; tc <= run.fx.c.liveHead; tc += 1) {
      const k = await knownNow(run.fx.P, run.fx.c.session, tc);
      assert.deepEqual([statusIn(k, run.fx.work), statusIn(k, run.turn.newId), statusIn(k, run.fx.compound), statusIn(k, run.fx.residence)],
        ['SUPERSEDED', 'ACTIVE', 'SUPERSEDED', 'ACTIVE'], `H-D K(${tc}) from the end of the correcting message on: the correction`);
    }
  };
  const attempt = async (run, weakened) => {
    const reset = run.fx.c.liveHead;
    await q('BEGIN');
    try {
      await owner();
      if (weakened) await q(weakened);
      const late = await establishLate(run);
      await visibleOnlyFromItsSpeech(run, late);
      await owner();
      const [{ baseline }] = await rows('SELECT baseline_world_version::text AS baseline FROM public.session_historical_baselines WHERE session_id = $1', [run.fx.c.session]);
      const [{ wv }] = await rows(`SELECT min(world_version)::text AS wv FROM public.historical_material_events
                                    WHERE user_id = $1 AND session_id IS NULL AND memory_id = $2`, [run.fx.P, run.turn.newId]);
      assert.ok(BigInt(baseline) < BigInt(wv), `H-D the baseline (${baseline}) is below the command's world version (${wv})`);
      return { late, baseline, wv };
    } finally {
      await q('ROLLBACK');
      await owner();
      run.fx.c.liveHead = reset;
    }
  };

  await report.section('H-D the real-provider order: a correction finalized before the first exchange is established is still shown only from its own message', async () => {
    const run = await lateFirstExchange();
    const out = await attempt(run, null);
    evidence.lateBaseline = { first: out.late.first, positions: out.late.positions, baseline: out.baseline, commandWorldVersion: out.wv };
  });

  await report.section('H-N3 NEGATIVE CONTROL: the baseline trigger a no-op - the correction appears from K(1), before the person said it', async () => {
    const run = await lateFirstExchange();
    await owner();
    const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [BASELINE]);
    const weakened = normalize(def).replace('BEGIN\n  SELECT min(m.world_version)', 'BEGIN\n  RETURN NEW;\n  SELECT min(m.world_version)');
    assert.notEqual(weakened, normalize(def), 'the weakening matched nothing, so nothing was proven');
    let error = null;
    try { await attempt(run, weakened); } catch (caught) { error = caught; }
    assert.ok(error, 'the scenario PASSED without the baseline rule: it proves nothing');
    assert.match(String(error.message), /H-D K\(1\) before the end of the correcting message/u, `failed for the right reason (${error.message})`);
    await attempt(run, null);
  });

  await report.section('H-E no pending trigger events: a USER unit then ALTER TABLE conversation_units succeeds; a deferred restatement would fail 55006', async () => {
    const fx = await historyFixture();
    const alterAfterUnit = async (deferred) => {
      const reset = fx.c.liveHead;
      await q('BEGIN');
      try {
        await owner();
        if (deferred) {
          await q('DROP TRIGGER conversation_units_memory_command_history ON public.conversation_units');
          await q(`CREATE CONSTRAINT TRIGGER conversation_units_memory_command_history AFTER INSERT ON public.conversation_units
                   DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.source_role = 'USER') EXECUTE FUNCTION public.history_material_in_session_v1()`);
        }
        const t = await turn(fx.P, fx.c.session, { content: 'رسالة' });
        await establish(fx, t.id, 'USER', 1);
        await q('ALTER TABLE public.conversation_units DISABLE TRIGGER conversation_units_memory_command_history');
        await q('ALTER TABLE public.conversation_units ENABLE TRIGGER conversation_units_memory_command_history');
        return null;
      } catch (caught) {
        return caught;
      } finally {
        await q('ROLLBACK');
        await owner();
        fx.c.liveHead = reset;
      }
    };
    const live = await alterAfterUnit(false);
    assert.equal(live, null, `H-E the live trigger leaves no pending event (${live?.message ?? ''})`);
    const counterfactual = await alterAfterUnit(true);
    assert.ok(counterfactual && counterfactual.code === '55006', `H-E COUNTERFACTUAL: a deferred restatement makes the ALTER fail 55006 (${counterfactual?.code} ${counterfactual?.message ?? ''})`);
  });
}

async function removeCommittedPeople() {
  if (committedPeople.length === 0) return;
  await owner();
  await q('BEGIN');
  try {
    await q("SET LOCAL session_replication_role = 'replica'");
    // The execution-keyed rows (no user_id of their own) first, while their executions still name the people.
    const executions = 'SELECT id FROM public.post_response_intelligence_executions WHERE user_id = ANY($1::uuid[])';
    for (const table of ['post_response_intelligence_effect_claims', 'post_response_intelligence_effects', 'post_response_intelligence_fenced_executions']) {
      await q(`DELETE FROM public.${table} WHERE execution_id IN (${executions})`, [committedPeople]);
    }
    await q('DELETE FROM public.runtime_event_outbox WHERE subject_user_id = ANY($1::uuid[])', [committedPeople]);
    const tables = await rows(`SELECT c.table_schema AS s, c.table_name AS t FROM information_schema.columns c
      JOIN information_schema.tables b ON b.table_schema = c.table_schema AND b.table_name = c.table_name AND b.table_type = 'BASE TABLE'
      WHERE c.column_name = 'user_id' AND c.table_schema NOT IN ('auth', 'pg_catalog', 'information_schema')`);
    for (const { s: schema, t: table } of tables) await q(`DELETE FROM "${schema}"."${table}" WHERE user_id = ANY($1::uuid[])`, [committedPeople]);
    await q('DELETE FROM public.users WHERE id = ANY($1::uuid[])', [committedPeople]);
    await q('DELETE FROM auth.users WHERE id = ANY($1::uuid[])', [committedPeople]);
    await q("SET LOCAL session_replication_role = 'origin'");
    await q('COMMIT');
  } catch (error) {
    await q('ROLLBACK').catch(() => undefined);
    throw error;
  }
  committedPeople.length = 0;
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
  setStage('history');
  try { await verifyHistory(report); await verifyLateBaseline(report); } finally { await removeCommittedPeople(); }
  report.print();
  console.log(`0229 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
