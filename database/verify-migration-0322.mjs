// Real-PostgreSQL verifier for migration 0322 (Protection & Memory Control Completion, part 7: what was formed before a person agreed; QAN-BL-INTEL-22).
// Synthetic data only; no provider. The check itself is the API's (cognition/sensitive-inference.ts, Jest), and that it runs before the consent is recorded is
// cognition.spec.ts; here, what it is given and that what it sets aside is never used afterwards.
//   C0  the reader is 0297's with this one edit; the server's only
//   R1  the reader gives, beside an understanding, what the person said for it and against it; not what was said for another, and nothing they had forgotten
//   G1  before the consent no provider is covered and no older understanding is given to a reply; once agreed, what was set aside stays away and the rest is given
//   G2  another person's check sets nothing aside
//   N1  NEGATIVE CONTROL: with the reader as it was, words said against the understanding are missing (R1 fails)
//   N2  NEGATIVE CONTROL: with nothing set aside before the consent, the understanding is used after it (G1 fails)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { installCognitiveConsentTextV1 } from './install-cognitive-consent-text.mjs';
import { a, control, erase, one, q, rows, section, server } from './unified-verifier-support.mjs';

const READER = 'public.server_read_sensitive_inference_review_v1(uuid,text,uuid,integer)';
const NOW = '= ANY (h.supporting_evidence_ids || h.contradicting_evidence_ids) AND NOT m.id';
const WAS = '= ANY (h.supporting_evidence_ids) AND NOT m.id';
const VERSION = 'COGNITIVE_ANALYSIS_V1';

const person = async () => { const id = randomUUID(); await q('INSERT INTO auth.users(id) VALUES ($1)', [id]); return id; };
const memory = async (u, content) => {
  const id = randomUUID();
  await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status) VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u, content]);
  await older(() => q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id) VALUES ($1, $2, 'SELF', 'LEGACY_FIRST_PERSON_CAPTURE', NULL)", [id, u]));
  return id;
};
/** Inside the caller's transaction, past the present writers' triggers: a row as an older version left it. */
const older = async (work) => { await q("SET LOCAL session_replication_role = 'replica'"); await work(); await q("SET LOCAL session_replication_role = 'origin'"); };
async function reading(u, statement, supports, contradicts = []) {
  const id = randomUUID();
  await older(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
    VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'SYSTEM_GENERATED', 'CANDIDATE', $4, $5)`, [id, u, statement, supports.map((m) => `memory:${m}`), contradicts.map((m) => `memory:${m}`)]));
  return id;
}
const review = (u, kind = 'READING') => server('SELECT * FROM public.server_read_sensitive_inference_review_v1($1, $2, NULL, 100)', [u, kind]);
const setAside = async (u, id, kind = 'READING') => (await server('SELECT subject_id FROM public.server_record_sensitive_inference_exclusions_v1($1, $2::jsonb, $3)',
  [u, JSON.stringify([{ kind, id, categories: ['HEALTH'] }]), 'isr01-sensitive-inference-v1'])).length;
/** The understandings a reply may be given now: the consent in force says whether a provider is covered, as the app asks it before every reply. */
const usable = async (u) => {
  const [{ c }] = await server("SELECT public.server_cognitive_provider_covered_v1($1, 'OPENAI') AS c", [u]);
  return (await server('SELECT public.server_personal_reply_inventory_v1($1, $2) AS i', [u, c]))[0].i.readings;
};
const grant = async (u) => assert.equal((await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), VERSION]))[0].outcome, 'GRANTED');

async function given() {
  const u = await person();
  const [tired, better, other] = [await memory(u, 'تعبان طول الوقت'), await memory(u, 'الاكتئاب راح من سنة'), await memory(u, 'بحب المشي')];
  const r = await reading(u, 'الاكتئاب ممكن يكون رجع', [tired], [better]);
  const page = await review(u);
  assert.deepEqual(page.map((x) => x.subject_id), [r]);
  assert.deepEqual([...page[0].person_words].sort(), ['تعبان طول الوقت', 'الاكتئاب راح من سنة'].sort(), 'what they said for it and against it');
  assert.ok(!page[0].person_words.includes('بحب المشي'), String(other));
}
async function agreed(aside) {
  const u = await person(); const m = await memory(u, 'تعبان طول الوقت');
  const [unsaid, plain] = [await reading(u, 'عنده اكتئاب', [m]), await reading(u, 'الشغل بياخد طاقته', [m])];
  await installCognitiveConsentTextV1(a, { inTransaction: true });
  assert.deepEqual(await usable(u), [], 'not agreed yet: nothing older is used');
  if (aside) assert.equal(await setAside(u, unsaid), 1);
  assert.deepEqual(await usable(u), []);
  await grant(u); const used = await usable(u);
  assert.ok(used.includes(plain), 'the rest is used');
  if (!aside) { assert.ok(used.includes(unsaid), 'nothing was set aside: it is used'); return; }
  assert.deepEqual(used, [plain], 'what was set aside is never used');
  assert.ok(await one('SELECT 1 AS x FROM public.hypotheses WHERE id = $1', [unsaid]), 'nothing is deleted');
}

async function scenarios(report) {
    await section(report, 'C0 the reader is the earlier one with this one edit; the server only', async () => {
      const src = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [READER])).prosrc;
      assert.equal(src.split(NOW).length, 2); assert.equal(src.split(WAS).length, 1); assert.ok(src.includes('withheld_memories_v1(p_user_id)'), 'what was forgotten is not given');
      const [r] = await rows(`SELECT has_function_privilege('service_role', $1::regprocedure, 'EXECUTE') s, has_function_privilege('authenticated', $1::regprocedure, 'EXECUTE') u,
        has_function_privilege('anon', $1::regprocedure, 'EXECUTE') n`, [READER]);
      assert.deepEqual(r, { s: true, u: false, n: false });
    });
    await section(report, 'R1 what the person said for an understanding and against it is given; nothing else', () => control(given));
    await section(report, 'G1 nothing older is used before the consent; what was set aside is not used after it', () => control(() => agreed(true)));
    await section(report, 'G2 another person sets nothing aside', () => control(async () => {
      const [u, v] = [await person(), await person()]; const r = await reading(u, 'فهم اصطناعي', [await memory(u, 'معلومة')]);
      assert.equal(await setAside(v, r), 0); assert.deepEqual(await review(v), []); assert.equal((await review(u)).length, 1);
    }));
    await section(report, 'N1 NEGATIVE CONTROL: the reader as it was misses what was said against it', () => control(async () => {
      const original = (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [READER])).d; const weakened = original.replace(NOW, () => WAS);
      assert.notEqual(weakened, original); await q(weakened); await assert.rejects(given, assert.AssertionError);
    }));
    await section(report, 'N2 NEGATIVE CONTROL: nothing set aside before the consent, and the understanding is used', () => control(() => agreed(false)));
}

runVerifier('0322', async (setStage) => {
  await a.connect(); await q("SET statement_timeout = '60s'");
  const report = createScenarioReport('0322', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
