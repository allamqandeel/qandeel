// CROSS-TOPIC-KNOWLEDGE-LINKS-01 Task 6 (workstream D, CANDIDATE for a Product Owner decision) - verification of migration
// 0228 on a real PostgreSQL (the whole chain applied). Synthetic data only: no provider is called and no text of any real
// conversation exists in this file. Every behaviour scenario runs inside one transaction that is rolled back.
//
//   C0  catalogue: capture v6 is the server channel only, SECURITY DEFINER, empty search_path; the three rules and the
//       trigger function are owner-only; the two provenance tables have RLS on, no policy and no grant, and are immutable;
//       the settling trigger is in place; v4 and v5 keep their pinned bodies; 0228's own deploy guard passes live
//   C1  the verbatim rules: cover (two parts, the «و» proclitic, a standalone و / and, an uncovered word, one part, a part
//       as long as the compound, a و-initial place name) and label grounding (proclitics, a replaced name)
//   D1-A THE RESIDENCE COMPOUND (M's person A, case 6): MEMORY_WRITE's compound and the capture's two atomic facts of the same
//       turn; the capture records the coverage and the compound stays ACTIVE (its Evidence CURRENT and eligible); the
//       foreground correction of the atomic residence then supersedes the compound in the same transaction (CORRECTED), no
//       ACTIVE Memory holds the old city, the sister's fact stays ACTIVE
//   D1-B THE PREFERENCE COMPOUND (case 8): the foreground forget of the atomic coffee fact deletes the compound (FORGOTTEN); no
//       ACTIVE Memory holds the forgotten words; the crowds fact stays ACTIVE
//   D1-C a capture forget of an atomic fact settles the compound too
//   D1-D CONSERVATIVE: a compound with a clause no atomic fact holds, or covered by one fact only, is never covered and never
//       moves (today's behaviour)
//   D1-E a fact still held by an ACTIVE equivalent copy moves nothing; the compound follows when the last copy goes; a
//       withdrawn (DISABLED) fact withdraws the compound
//   D1-F WHY NOT AT CAPTURE TIME: retiring the compound when it is recorded would make the turn's fresh Evidence CORRECTED and
//       drop it from the canonical Evidence projection - with 0228 it stays CURRENT and eligible until a fact really changes
//   D1-G isolation: another person's identical facts and commands never move this person's compound
//   D1-H under 0224's recovery law: MEMORY_WRITE committed then interrupted is recovered at attempt 2 from the canonical
//       standing (CURRENT); the interrupted capture is re-claimed once; the stale attempt 1 is fenced (NO_OP, no coverage);
//       attempt 2's v6 records the coverage, and the compound still follows its corrected fact
//   D2-A THE CORRECTED NAME (M's person B): the verified name and relation become the successor's label
//   D2-B no name given and the correction replaced the name: the stale name is not copied, the relation is
//   D2-C no name given and the name untouched: the label is copied exactly (today's behaviour)
//   D2-D a verified relation only: the name is kept, the relation replaced; a name-only label whose name was replaced: none
//   D2-E refusals: a label on a SELF correction, malformed label arrays; a label word heard below T_HIGH (0186 E11) is not
//       accepted while the correction applies; the 0224 fence: a stale attempt writes nothing
//   D1-I forget after disable: a DISABLED compound is FORGOTTEN when its fact is forgotten (also when another fact withdrew it)
//   D1-J a restated fact covers: a later turn's compound repeating a known fact is covered by that Memory and follows it
//   D1-K the fact and its covered compound corrected in ONE capture: the same result in either order (the compound follows)
//   D2-F a name the message negates («لينا مش ليلى») is never the label, given or copied
//   D2-G a given name found only in the corrected Memory's old words is not the label
//   N1  NEGATIVE CONTROL: the settling trigger made a no-op - D1-A FAILS (the compound keeps the old city ACTIVE)
//   N2  NEGATIVE CONTROL: capture v6 ignores the verified name - D2-A FAILS (the stale label)
//   N3  NEGATIVE CONTROL: cover accepts an uncovered word - D1-D FAILS (a compound with content no fact holds is covered)
//   N4  NEGATIVE CONTROL: the settle ignores a DISABLED compound - D1-I FAILS
//   N5  NEGATIVE CONTROL: v6 offers no restated Memory as a part - D1-J FAILS
//   N6  NEGATIVE CONTROL: cover without the negation scope - a negated fragment covers (C1 case)
//   N7  NEGATIVE CONTROL: cover without the run-boundary rule - «وليد» covers (C1 case)
//   N8  NEGATIVE CONTROL: v6 takes a given name without the stale test - D2-G FAILS
//   N9  NEGATIVE CONTROL: v6 without the subsumption of a covered compound's correction - D1-K FAILS
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { before0321 } from './pmc-0321-anchor.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { bodyHolderOf, CAPTURE_CORE_V6, forgetAtomicityApplied } from './isr-01-0249-anchors.mjs';

const evidence = {};
const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const rejected = (operation, codes, message) => rt.rejected(operation, codes, message);
const normalize = (text) => text.replace(/\r\n/gu, '\n');
const MIGRATION_0228 = '0228_cross_topic_knowledge_links_01_memory_compound_and_correction_label_v1.sql';
const M0228 = normalize(readFileSync(new URL(`./migrations/${MIGRATION_0228}`, import.meta.url), 'utf8'));

const ARGS_V4 = 'uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[]';
const CAPTURE_V4 = `public.complete_post_response_personal_capture_v4(${ARGS_V4})`;
const CAPTURE_V5 = `public.complete_post_response_personal_capture_v5(${ARGS_V4},integer)`;
const CAPTURE_V6 = 'public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer)';
const WORDS = 'public.memory_clause_words_v1(text)';
const COVER = 'public.memory_compound_cover_v1(text,text[])';
const NEGATOR = 'public.memory_clause_negator_v1(text)';
const OCCURRENCE = 'public.memory_label_occurrence_v1(text,text)';
const STALE = 'public.memory_label_stale_v1(text,text,text,text)';
const SETTLE = 'public.memory_settle_covered_compound_v1()';
const INTERNALS = [WORDS, NEGATOR, COVER, OCCURRENCE, STALE, SETTLE];
const PIN_V4 = '44884620d4aabc4886057c8477c1a4d2';
const PIN_V5 = '1cac6eefd5e7251a3c1736d119892078';

// ------------------------------------------------------------------ fixtures (verify-migration-0223's, plus MEMORY_WRITE)
async function server(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}
const one = async (sql, values = []) => (await server(sql, values))[0];
const sha256 = (value) => createHash('sha256').update(value, 'utf8').digest('hex');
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
/** A HIGH voice-note turn (0186) whose committed transcription marks `uncertain` words as heard below T_HIGH. */
async function voiceTurn(user, session, content, uncertain) {
  const recording = randomUUID();
  await owner();
  await q(`WITH n AS (SELECT clock_timestamp() AS t)
           INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
           SELECT $1, $2, $3, 'VOICE_NOTE', $4, n.t, n.t + interval '30 days', 'STORED' FROM n`, [recording, user, session, randomUUID()]);
  await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state, content_type, byte_size, upload_deadline, stored_at)
           VALUES ($1, 'NOTE', 0, $2, 'STORED', 'audio/mp4', 2048, clock_timestamp(), clock_timestamp())`, [recording, `voice-note/${randomUUID()}`]);
  const t = await turn(user, session, { content });
  await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin,
             asr_confidence_band, recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'HIGH', $4, 0, 4200)`,
  [t.id, user, session, recording]);
  await q(`INSERT INTO voice_private.note_transcriptions (recording_id, user_id, session_id, state, attempts_auto, attempts_total, duration_ms,
             transcript_sha256, asr_confidence_band, uncertain_tokens, committed_turn_id)
           VALUES ($1, $2, $3, 'COMMITTED', 1, 1, 4200, $4, 'HIGH', $5::text[], $6)`, [recording, user, session, sha256(content), uncertain, t.id]);
  return t;
}
/**
 * A RUNNING, FENCED execution of the turn at attempt 1 (what 0224's fenced acquire v2 leaves: the execution row and its
 * fenced mark), MEMORY_WRITE and the capture effect both claimed through the 0224 fence by attempt 1 (claim v2) - exactly
 * what the dispatcher holds when it calls the capture.
 */
async function execution(user, session, turnId) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0228', 1)`,
  [id, randomUUID(), user, session, turnId]);
  await q('INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES ($1)', [id]);
  assert.equal((await one("SELECT public.claim_post_response_intelligence_effect_v2($1, 'MEMORY_WRITE', 1) AS ok", [id])).ok, true, 'the fenced MEMORY_WRITE claim');
  assert.equal((await one("SELECT public.claim_post_response_intelligence_effect_v2($1, 'UNDERSTANDING_CAPTURE_PROVIDER', 1) AS ok", [id])).ok, true, 'the fenced capture claim');
  return id;
}
/** The deterministic MEMORY_WRITE of the turn (0152's writer through 0224's fenced v2, as the dispatcher's first effect). */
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
/** items: {id, content, type?, subject?, name?, relation?}; corrections: {target, newId, content, type?, name?, relation?}. */
function v6Args(executionId, { items = [], forget = [], corrections = [], attempt = 1 }) {
  return [executionId,
    items.map((i) => i.id), items.map((i) => i.type ?? 'PERSONAL_FACT'), items.map((i) => i.content), items.map(() => 0.65),
    items.map(() => null), items.map(() => null), items.map(() => 'CURRENT'), items.map((i) => i.subject ?? 'SELF'),
    items.map((i) => i.name ?? null), items.map((i) => i.relation ?? null),
    [], [], [], [], [], [], [], forget,
    corrections.map((c) => c.target), corrections.map((c) => c.newId), corrections.map((c) => c.type ?? 'PERSONAL_FACT'), corrections.map((c) => c.content),
    corrections.map(() => 0.65), corrections.map(() => null), corrections.map(() => 'CURRENT'),
    corrections.map((c) => c.name ?? null), corrections.map((c) => c.relation ?? null), [], attempt];
}
const capture = async (executionId, command) => (await one(V6, v6Args(executionId, command))).answer;
const V2 = 'SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)';
/** A request-path Memory command (0152 v2) on a new GENERATING turn: CORRECTED (with its successor) or FORGOTTEN / DISABLED. */
async function command(user, session, { kind, outcome, target, content = null }) {
  const t = await turn(user, session, { status: 'GENERATING', content: 'أمر ذاكرة' });
  const writes = outcome === 'CORRECTED';
  const newId = writes ? randomUUID() : null;
  const out = await server(V2, [session, user, t.id, randomUUID(), kind, outcome, target, newId, writes ? 'PERSONAL_FACT' : null, content,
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
  return (await rows('SELECT covering_memory_ids AS ids, covering_keys AS keys, execution_id FROM public.memory_compound_coverages WHERE compound_memory_id = $1', [id]))[0];
};
const dispositionOf = async (id) => {
  await owner();
  return (await rows('SELECT cause_memory_id AS cause, disposition FROM public.memory_compound_dispositions WHERE compound_memory_id = $1', [id]))[0];
};
const labelOf = async (id) => {
  await owner();
  const r = (await rows('SELECT person_name AS name, person_relation AS relation FROM public.memory_person_labels WHERE memory_id = $1', [id]))[0];
  return r ? { name: r.name, relation: r.relation } : null;
};
const activeHolding = async (user, words) => {
  await owner();
  return (await rows("SELECT id FROM public.memories WHERE user_id = $1 AND status = 'ACTIVE' AND position($2 IN content) > 0", [user, words])).map((r) => r.id);
};
const standing = async (user, id) => {
  await owner();
  return (await rows('SELECT public.personal_evidence_standing_v1($1, $2, CURRENT_TIMESTAMP) AS s', [user, `memory:${id}`]))[0].s;
};
/** Whether 0229 (the residuals of 0228, PO-D7) is applied: it creates get_my_memory_compound_coverage_v1. */
const residualsApplied = async () => {
  await owner();
  return (await rows("SELECT to_regproc('public.get_my_memory_compound_coverage_v1') IS NOT NULL AS present"))[0].present;
};
const eligible = async (user, id) => {
  await owner();
  return (await rows('SELECT $2::uuid = ANY (ARRAY(SELECT x.memory_id FROM public.canonical_eligible_memory_ids_v1($1, CURRENT_TIMESTAMP) x)) AS e', [user, id]))[0].e;
};

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 v6 the server channel; the rules and the trigger owner-only; the records owner-only and immutable; v4 / v5 pinned; the deploy guard passes live', async () => {
    await owner();
    const posture = async (fn) => (await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config, p.provolatile AS volatility,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
        p.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0) AS public
      FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]))[0];
    const v6 = await posture(CAPTURE_V6);
    assert.deepEqual([v6.owner, v6.definer, v6.config, v6.volatility], ['postgres', true, ['search_path=""'], 'v'], 'v6 posture');
    assert.deepEqual([v6.anon, v6.auth, v6.service, v6.public], [false, false, true, false], 'v6: the server channel only');
    for (const fn of INTERNALS) {
      const p = await posture(fn);
      assert.deepEqual([p.owner, p.config], ['postgres', ['search_path=""']], `${fn}: owner, search_path`);
      assert.deepEqual([p.anon, p.auth, p.service, p.public], [false, false, false, false], `${fn}: no role executes it`);
    }
    for (const fn of [WORDS, NEGATOR, COVER, OCCURRENCE, STALE]) assert.equal((await posture(fn)).volatility, 'i', `${fn} IMMUTABLE`);
    for (const table of ['public.memory_compound_coverages', 'public.memory_compound_dispositions']) {
      const [t] = await rows(`SELECT c.relrowsecurity AS rls, (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies,
          has_table_privilege('anon', c.oid, 'SELECT') OR has_table_privilege('authenticated', c.oid, 'SELECT') OR has_table_privilege('service_role', c.oid, 'SELECT')
          OR has_table_privilege('service_role', c.oid, 'INSERT') AS reachable FROM pg_class c WHERE c.oid = $1::regclass`, [table]);
      assert.deepEqual(t, { rls: true, policies: 0, reachable: false }, `${table}: RLS on, no policy, no role reaches it`);
      const [{ n }] = await rows("SELECT count(*)::int n FROM pg_trigger WHERE tgrelid = $1::regclass AND tgname LIKE '%immutable' AND tgenabled = 'O'", [table]);
      assert.equal(n, 1, `${table}: immutable`);
    }
    const [trigger] = await rows("SELECT pg_get_triggerdef(oid) AS def FROM pg_trigger WHERE tgrelid = 'public.memories'::regclass AND tgname = 'memories_settle_covered_compound'");
    assert.equal(trigger.def, "CREATE TRIGGER memories_settle_covered_compound AFTER UPDATE OF status ON public.memories FOR EACH ROW WHEN ((((old.status = ANY (ARRAY['ACTIVE'::text, 'DISABLED'::text])) AND (new.status = 'DELETED'::text)) OR ((old.status = 'ACTIVE'::text) AND (new.status = ANY (ARRAY['DISABLED'::text, 'SUPERSEDED'::text]))))) EXECUTE FUNCTION memory_settle_covered_compound_v1()",
      'the settle fires when a fact is forgotten (from ACTIVE or DISABLED), withdrawn or corrected');
    for (const [fn, pin] of [[CAPTURE_V4, PIN_V4], [CAPTURE_V5, PIN_V5]]) {
      // RE-ANCHORED by 0321 (Protection & Memory Control, declared): a correction made on the screen counts by its own time - the body with exactly 0321's edits undone.
      const [{ src }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      const [{ h }] = await rows('SELECT md5($1) AS h', [before0321(fn.split('(')[0], src.replace(/\r/gu, ''))]);
      assert.equal(h, pin, `${fn}: its pinned body (0228 rewrites no earlier function)`);
    }
    assert.ok(!/CREATE OR REPLACE/u.test(M0228), '0228 is forward-only: no CREATE OR REPLACE');
    const start = M0228.indexOf('DO $$', M0228.indexOf('-- 6. DEPLOY GUARD.'));
    const end = M0228.indexOf('END$$;', start);
    assert.ok(start > 0 && end > start, 'the deploy guard of 0228');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 0249 (DEC-11; database/isr-01-0249-anchors.mjs): once 0249 is applied v6 is the
    // retrying entry point and its body (the 0228 body plus one marked line) lives in its owner-only core; the guard's body
    // rule ("v6 runs v4 and v4 alone") is read there, its posture rules on v6 itself. verify-migration-0249 proves the wrapper.
    const guard = M0228.slice(start, end + 'END$$;'.length);
    const atomicity = await forgetAtomicityApplied((t) => rows(t));
    assert.equal(guard.split('(SELECT prosrc FROM pg_proc WHERE oid = v6)').length - 1, 3, 'the guard reads v6\'s body three times');
    // (0321, declared: the guard is asked of v4 as 0228 found it - exactly 0321's edits undone, then put back)
    const [{ def: liveV4 }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [CAPTURE_V4]);
    const foundV4 = before0321(CAPTURE_V4.split('(')[0], liveV4.replace(/\r/gu, ''));
    try {
      await q(foundV4);
      await q(atomicity ? guard.replaceAll('(SELECT prosrc FROM pg_proc WHERE oid = v6)', `(SELECT prosrc FROM pg_proc WHERE oid = '${CAPTURE_CORE_V6}'::regprocedure)`) : guard);
    } finally { await q(liveV4); }
  });

  await report.section('C1 the verbatim rules: cover (in-order tiling, run boundaries, negation scope) and the label occurrence', async () => {
    await owner();
    const cover = async (compound, parts) => (await rows(`SELECT ${COVER.replace('(text,text[])', '')}($1, $2::text[]) AS c`, [compound, parts]))[0].c;
    const occurrence = async (content, label) => (await rows(`SELECT ${OCCURRENCE.replace('(text,text)', '')}($1, $2) AS o`, [content, label]))[0].o;
    assert.deepEqual(await cover('أنا ساكن في المنصورة وأختي اسمها منى.', ['أنا ساكن في المنصورة.', 'أختي اسمها منى.']), [1, 2], 'two parts, the و proclitic');
    assert.deepEqual(await cover('بحب القهوة من غير سكر، ومش بحب الأماكن الزحمة.', ['بحب القهوة من غير سكر.', 'مش بحب الأماكن الزحمة.']), [1, 2], 'the comma and the و proclitic');
    assert.deepEqual(await cover('I live in Leeds and my brother is Omar.', ['I live in Leeds.', 'My brother is Omar.']), [1, 2], 'a standalone "and"');
    assert.deepEqual(await cover('أنا ساكن في وادي النطرون وأختي اسمها منى.', ['أنا ساكن في وادي النطرون.', 'أختي اسمها منى.']), [1, 2], 'a و-initial place name is a word, not a joint');
    assert.deepEqual(await cover('أنا ساكن في المنصورة وأختي اسمها منى.', ['شيء آخر تماما.', 'أنا ساكن في المنصورة.', 'أختي اسمها منى.']), [2, 3], 'a part that does not occur is not counted');
    assert.equal(await cover('أنا ساكن في المنصورة وأختي اسمها منى وبحب الكورة.', ['أنا ساكن في المنصورة.', 'أختي اسمها منى.']), null, 'an uncovered clause: never covered');
    assert.equal(await cover('أنا ساكن في المنصورة وأختي اسمها منى.', ['أنا ساكن في المنصورة.']), null, 'one part: not a compound');
    assert.equal(await cover('أنا ساكن في المنصورة.', ['أنا ساكن في المنصورة.', 'أنا ساكن في المنصورة']), null, 'a part as long as the whole is not a part');
    assert.equal(await cover('أنا ساكن في المنصورة وأختي اسمها منى.', ['ساكن في المنصورة.', 'أختي اسمها منى.']), null, 'a word outside every part (أنا): not covered');
    assert.deepEqual(await cover('أنا ساكن في المنصورة وبشتغل مدرس.', ['أنا ساكن في المنصورة.', 'بشتغل مدرس.']), [1, 2], 'a two-word part');
    assert.deepEqual(await cover('أختي اسمها منى وأنا ساكن في المنصورة.', ['أنا ساكن في المنصورة.', 'أختي اسمها منى.']), [2, 1], 'the parts in the compound order');
    // Review V4 F4: no over-claim. «و» is a joint only at a run boundary, a part is at least two words, a run after the first
    // holds no further «و»-initial word, and a run holding a negator ends the compound.
    assert.equal(await cover('أنا وزير الصحة وأختي اسمها منى.', ['أنا', 'زير الصحة', 'أختي اسمها منى']), null, '«وزير» is not و + «زير»');
    assert.equal(await cover('ابني اسمه وليد وبنتي اسمها منى.', ['ابني اسمه', 'ليد وبنتي اسمها منى']), null, '«وليد» is not و + «ليد»');
    assert.equal(await cover('مش بحب القهوة و الشاي الأخضر.', ['مش بحب القهوة', 'الشاي الأخضر']), null, 'the negation scopes over the standalone «و» tail');
    assert.equal(await cover('مش بحب القهوة والشاي الأخضر.', ['مش بحب القهوة', 'الشاي الأخضر']), null, 'the negation scopes over the «و»-joined tail');
    assert.equal(await cover("I don't like coffee and green tea.", ["I don't like coffee.", 'green tea']), null, 'the English negation likewise');
    assert.equal(await cover('أختي اسمها منى وأختي اسمها منى.', ['أختي اسمها منى.', 'أنا ساكن في المنصورة.']), null, 'a part used twice is not two parts');
    assert.equal(await occurrence('ابنتي اسمها ليلى.', 'ليلى'), 'AFFIRMED');
    assert.equal(await occurrence('اسم ابنتي في الحقيقة لينا.', 'ليلى'), 'ABSENT', 'a replaced name does not occur');
    assert.equal(await occurrence('أنا بكلم لليلى كل يوم.', 'ليلى'), 'AFFIRMED', 'a one-letter proclitic');
    assert.equal(await occurrence('My brother Omar lives in Leeds.', 'omar'), 'AFFIRMED', 'folded case');
    assert.equal(await occurrence('Omari lives in Leeds.', 'Omar'), 'ABSENT', 'whole words only');
    assert.equal(await occurrence('اسم ابنتي لينا مش ليلى.', 'ليلى'), 'NEGATED', 'a negated name');
    assert.equal(await occurrence('اسم ابنتي لينا مش ليلى.', 'لينا'), 'AFFIRMED');
    assert.equal(await occurrence('لا، اسمها ليلى.', 'ليلى'), 'AFFIRMED', 'a negator that does not precede the name');
  });
}

// ------------------------------------------------------------------ behaviour
/** M's person A, first conversation: the residence compound and the coffee compound, each with the capture's two facts. */
async function personA() {
  const P = await human();
  const s = await newSession(P);
  const t1 = await turn(P, s, { content: 'أنا ساكن في المنصورة وأختي اسمها منى.' });
  const x1 = await execution(P, s, t1.id);
  const home = await memoryWrite(t1.id, 'أنا ساكن في المنصورة وأختي اسمها منى.');
  const residence = randomUUID();
  const sister = randomUUID();
  assert.equal(await capture(x1, { items: [{ id: residence, content: 'أنا ساكن في المنصورة.' },
    { id: sister, content: 'أختي اسمها منى.', type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', name: 'منى', relation: 'أختي' }] }), 'COMPLETED');
  const t2 = await turn(P, s, { content: 'بحب القهوة من غير سكر، ومش بحب الأماكن الزحمة.' });
  const x2 = await execution(P, s, t2.id);
  const drinks = await memoryWrite(t2.id, 'بحب القهوة من غير سكر، ومش بحب الأماكن الزحمة.', 'STABLE_PREFERENCE');
  const coffee = randomUUID();
  const crowds = randomUUID();
  assert.equal(await capture(x2, { items: [{ id: coffee, content: 'بحب القهوة من غير سكر.', type: 'STABLE_PREFERENCE' },
    { id: crowds, content: 'مش بحب الأماكن الزحمة.', type: 'STABLE_PREFERENCE' }] }), 'COMPLETED');
  return { P, s, x1, x2, ids: { home, residence, sister, drinks, coffee, crowds } };
}
async function residenceCorrection(a) {
  const { P, s, x1, ids: { home, residence, sister } } = a;
  const coverage = await coverageOf(home);
  assert.deepEqual(coverage && [new Set(coverage.ids), coverage.execution_id], [new Set([residence, sister]), x1], 'D1-A the capture records the coverage');
  assert.equal(await statusOf(home), 'ACTIVE', 'D1-A the compound stays ACTIVE when covered');
  assert.deepEqual([await standing(P, home), await eligible(P, home)], ['CURRENT', true], 'D1-A the compound is still the turn\'s CURRENT, eligible Evidence');
  const tantaId = await command(P, s, { kind: 'CORRECT', outcome: 'CORRECTED', target: residence, content: 'أنا ساكن في طنطا.' });
  assert.equal(await statusOf(residence), 'SUPERSEDED', 'D1-A the atomic residence is corrected');
  assert.equal(await statusOf(home), 'SUPERSEDED', 'D1-A the compound follows the corrected fact');
  assert.deepEqual(await dispositionOf(home), { cause: residence, disposition: 'CORRECTED' }, 'D1-A the disposition names its cause');
  assert.deepEqual(await activeHolding(P, 'المنصورة'), [], 'D1-A no ACTIVE Memory holds the old city');
  assert.deepEqual([await statusOf(sister), await statusOf(tantaId)], ['ACTIVE', 'ACTIVE'], 'D1-A the sister\'s fact and the new city stay ACTIVE');
  // RE-ANCHORED by CTKL-01 Task 6 FINAL PRODUCT OUTCOME CORRECTION (0229, PO-D7): once 0229 is applied, a compound that
  // left ACTIVE only by following a CORRECTED fact reads OTHER - never support, never taint - so a Reading's reliance is
  // decided by its own atomic links (verify-migration-0229 D7). 0229 creates get_my_memory_compound_coverage_v1.
  assert.equal(await standing(P, home), (await residualsApplied()) ? 'OTHER' : 'CORRECTED',
    'D1-A Readings citing the compound now see it CORRECTED, as the person corrected it (0229 PO-D7: OTHER, neutral)');
}
async function coffeeForget(a) {
  const { P, s, ids: { drinks, coffee, crowds } } = a;
  assert.ok(await coverageOf(drinks), 'D1-B the preference compound is covered');
  await command(P, s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: coffee });
  assert.equal(await statusOf(coffee), 'DELETED');
  assert.equal(await statusOf(drinks), 'DELETED', 'D1-B the compound is forgotten with the fact');
  assert.deepEqual(await dispositionOf(drinks), { cause: coffee, disposition: 'FORGOTTEN' });
  assert.deepEqual(await activeHolding(P, 'القهوة'), [], 'D1-B no ACTIVE Memory holds the forgotten words');
  assert.equal(await statusOf(crowds), 'ACTIVE', 'D1-B the crowds fact stays');
}

async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('D1-A the residence compound follows the corrected fact (case 6), its Evidence intact until then', async () => {
      await residenceCorrection(await personA());
    });
    await report.isolated('D1-B the preference compound follows the forgotten fact (case 8)', async () => {
      await coffeeForget(await personA());
    });
    await report.isolated('D1-C a capture forget of an atomic fact settles the compound too', async () => {
      const a = await personA();
      const t3 = await turn(a.P, a.s, { content: 'انسى موضوع القهوة.' });
      const x3 = await execution(a.P, a.s, t3.id);
      assert.equal(await capture(x3, { forget: [a.ids.coffee] }), 'COMPLETED');
      assert.deepEqual([await statusOf(a.ids.coffee), await statusOf(a.ids.drinks), await statusOf(a.ids.crowds)], ['DELETED', 'DELETED', 'ACTIVE']);
      assert.deepEqual(await dispositionOf(a.ids.drinks), { cause: a.ids.coffee, disposition: 'FORGOTTEN' });
    });
    await report.isolated('D1-D conservative: an uncovered clause, or one covering fact, records nothing and moves nothing', async () => {
      const P = await human();
      const s = await newSession(P);
      const t1 = await turn(P, s, { content: 'أنا ساكن في المنصورة وأختي اسمها منى وبحب الكورة.' });
      const x1 = await execution(P, s, t1.id);
      const compound = await memoryWrite(t1.id, 'أنا ساكن في المنصورة وأختي اسمها منى وبحب الكورة.');
      const residence = randomUUID();
      assert.equal(await capture(x1, { items: [{ id: residence, content: 'أنا ساكن في المنصورة.' },
        { id: randomUUID(), content: 'أختي اسمها منى.', type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', relation: 'أختي' }] }), 'COMPLETED');
      assert.equal(await coverageOf(compound), undefined, 'D1-D a compound with content no fact holds is never covered');
      const t2 = await turn(P, s, { content: 'أنا ساكن في طنطا.' });
      const x2 = await execution(P, s, t2.id);
      const single = await memoryWrite(t2.id, 'أنا ساكن في طنطا وبحب البحر.');
      assert.equal(await capture(x2, { items: [{ id: randomUUID(), content: 'أنا ساكن في طنطا.' }] }), 'COMPLETED');
      assert.equal(await coverageOf(single), undefined, 'D1-D one covering fact: not covered');
      await command(P, s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: residence });
      assert.equal(await statusOf(compound), 'ACTIVE', 'D1-D an uncovered compound never moves (today\'s behaviour)');
    });
    await report.isolated('D1-E a fact still held moves nothing; the last copy settles; a withdrawn fact withdraws the compound', async () => {
      const a = await personA();
      await owner();
      // An equivalent ACTIVE copy of the residence (a legacy row): the fact is still held while either copy is ACTIVE.
      const copy = randomUUID();
      await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
               VALUES ($1, $2, 'PERSONAL_FACT', 'انا ساكن في المنصورة', 'USER_STATED', 0.95, 0.65, 'ACTIVE')`, [copy, a.P]);
      assert.equal((await rows('SELECT public.memory_status_only_supersede_v1($1, $2) AS ok', [a.P, a.ids.residence]))[0].ok, true);
      assert.equal(await statusOf(a.ids.home), 'ACTIVE', 'D1-E the fact is still held by an equivalent copy: the compound stays');
      assert.equal((await rows('SELECT public.memory_status_only_supersede_v1($1, $2) AS ok', [a.P, copy]))[0].ok, true);
      assert.deepEqual([await statusOf(a.ids.home), (await dispositionOf(a.ids.home)).cause], ['SUPERSEDED', copy], 'D1-E the last copy settles the compound');
      await command(a.P, a.s, { kind: 'DISABLE', outcome: 'DISABLED', target: a.ids.crowds });
      assert.deepEqual([await statusOf(a.ids.crowds), await statusOf(a.ids.drinks), (await dispositionOf(a.ids.drinks)).disposition], ['DISABLED', 'DISABLED', 'DISABLED'],
        'D1-E a withdrawn fact withdraws the compound');
    });
    await report.isolated('D1-F why not at capture time: retiring the compound would make the turn\'s fresh Evidence CORRECTED and ineligible', async () => {
      const a = await personA();
      assert.deepEqual([await standing(a.P, a.ids.home), await eligible(a.P, a.ids.home)], ['CURRENT', true], 'D1-F with 0228: CURRENT and eligible');
      await q('SAVEPOINT retire_at_capture');
      await owner();
      assert.equal((await rows('SELECT public.memory_status_only_supersede_v1($1, $2) AS ok', [a.P, a.ids.home]))[0].ok, true);
      const retired = [await standing(a.P, a.ids.home), await eligible(a.P, a.ids.home)];
      await q('ROLLBACK TO SAVEPOINT retire_at_capture');
      assert.deepEqual(retired, ['CORRECTED', false], 'D1-F the alternative: the Evidence reads CORRECTED and leaves the canonical projection');
      evidence.D1F = { with0228: ['CURRENT', true], retireAtCapture: retired };
    });
    await report.isolated('D1-G isolation: another person\'s identical facts and commands never move this person\'s compound', async () => {
      const a = await personA();
      const b = await personA();
      await command(b.P, b.s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: b.ids.coffee });
      await command(b.P, b.s, { kind: 'CORRECT', outcome: 'CORRECTED', target: b.ids.residence, content: 'أنا ساكن في طنطا.' });
      assert.deepEqual([await statusOf(b.ids.drinks), await statusOf(b.ids.home)], ['DELETED', 'SUPERSEDED']);
      assert.deepEqual([await statusOf(a.ids.drinks), await statusOf(a.ids.home), await statusOf(a.ids.coffee)], ['ACTIVE', 'ACTIVE', 'ACTIVE'], 'D1-G A untouched');
    });

    /** M's person B: the daughter's name, then its correction through capture v6. */
    await report.isolated('D1-H under the 0224 recovery law: recovered MEMORY_WRITE, re-claimed capture, the stale attempt fenced', async () => {
      const P = await human();
      const s = await newSession(P);
      const t1 = await turn(P, s, { content: 'أنا ساكن في المنصورة وأختي اسمها منى.' });
      const x1 = await execution(P, s, t1.id);
      const home = await memoryWrite(t1.id, 'أنا ساكن في المنصورة وأختي اسمها منى.');
      // Attempt 1 dies here: the Memory committed, its effect is still CLAIMED, the capture never committed.
      await owner();
      await q('UPDATE public.post_response_intelligence_executions SET attempt_count = 2 WHERE id = $1', [x1]);
      const [recovered] = await rows('SELECT * FROM public.recover_post_response_memory_write_v1($1, 2)', [x1]);
      assert.deepEqual([recovered.outcome, recovered.result_reference, recovered.disposition], ['COMPLETED', `memory:${home}`, 'CURRENT'],
        'D1-H MEMORY_WRITE is completed from the canonical standing, never re-run');
      assert.equal((await one("SELECT public.reclaim_post_response_intelligence_effect_v1($1, 'UNDERSTANDING_CAPTURE_PROVIDER', 2) AS r", [x1])).r, 'RECLAIMED');
      const residence = randomUUID();
      const sister = randomUUID();
      const items = [{ id: residence, content: 'أنا ساكن في المنصورة.' },
        { id: sister, content: 'أختي اسمها منى.', type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', name: 'منى', relation: 'أختي' }];
      assert.equal(await capture(x1, { items, attempt: 1 }), 'NO_OP', 'D1-H the stale attempt 1 is fenced');
      assert.equal(await coverageOf(home), undefined, 'D1-H the fenced attempt recorded nothing');
      assert.equal(await capture(x1, { items, attempt: 2 }), 'COMPLETED', 'D1-H the owner (attempt 2) captures');
      const coverage = await coverageOf(home);
      assert.deepEqual(coverage && [new Set(coverage.ids), coverage.execution_id], [new Set([residence, sister]), x1], 'D1-H the coverage of the recovered run');
      assert.deepEqual([await standing(P, home), await eligible(P, home)], ['CURRENT', true], 'D1-H the recovered Evidence stays CURRENT');
      await command(P, s, { kind: 'CORRECT', outcome: 'CORRECTED', target: residence, content: 'أنا ساكن في طنطا.' });
      assert.deepEqual([await statusOf(home), await standing(P, home)], ['SUPERSEDED', (await residualsApplied()) ? 'OTHER' : 'CORRECTED'], 'D1-H the compound follows its corrected fact (0229 PO-D7: it reads OTHER)');
    });
    const dispositionsOf = async (id) => {
      await owner();
      return (await rows('SELECT cause_memory_id AS cause, disposition FROM public.memory_compound_dispositions WHERE compound_memory_id = $1 ORDER BY disposition', [id]));
    };
    const keptHolding = async (user, words) => {
      await owner();
      return (await rows("SELECT id FROM public.memories WHERE user_id = $1 AND status IN ('ACTIVE','DISABLED') AND position($2 IN content) > 0", [user, words])).map((r) => r.id);
    };
    await report.isolated('D1-I forget after disable: the DISABLED compound is FORGOTTEN with its fact; a compound one fact withdrew is forgotten by another', async () => {
      const a = await personA();
      await command(a.P, a.s, { kind: 'DISABLE', outcome: 'DISABLED', target: a.ids.residence });
      assert.deepEqual([await statusOf(a.ids.residence), await statusOf(a.ids.home)], ['DISABLED', 'DISABLED'], 'D1-I the compound follows the withdrawn fact');
      await command(a.P, a.s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: a.ids.residence });
      assert.deepEqual([await statusOf(a.ids.residence), await statusOf(a.ids.home)], ['DELETED', 'DELETED'], 'D1-I the withdrawn compound is forgotten with its fact');
      assert.deepEqual(await dispositionsOf(a.ids.home), [{ cause: a.ids.residence, disposition: 'DISABLED' }, { cause: a.ids.residence, disposition: 'FORGOTTEN' }],
        'D1-I both dispositions are recorded');
      assert.deepEqual(await keptHolding(a.P, 'المنصورة'), [], 'D1-I no kept Memory holds the forgotten words');
      const b = await personA();
      await command(b.P, b.s, { kind: 'DISABLE', outcome: 'DISABLED', target: b.ids.sister });
      assert.equal(await statusOf(b.ids.home), 'DISABLED');
      await command(b.P, b.s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: b.ids.residence });
      assert.equal(await statusOf(b.ids.home), 'DELETED', 'D1-I a compound one fact withdrew is forgotten by another');
      assert.deepEqual(await keptHolding(b.P, 'المنصورة'), [], 'D1-I no kept Memory holds the forgotten words');
    });
    const restatedResidence = async () => {
      const P = await human();
      const s = await newSession(P);
      const t1 = await turn(P, s, { content: 'أنا ساكن في المنصورة.' });
      const x1 = await execution(P, s, t1.id);
      const residence = randomUUID();
      assert.equal(await capture(x1, { items: [{ id: residence, content: 'أنا ساكن في المنصورة.' }] }), 'COMPLETED');
      const t2 = await turn(P, s, { content: 'أنا ساكن في المنصورة وبشتغل مدرس.' });
      const x2 = await execution(P, s, t2.id);
      const compound = await memoryWrite(t2.id, 'أنا ساكن في المنصورة وبشتغل مدرس.');
      const job = randomUUID();
      const restated = randomUUID();
      assert.equal(await capture(x2, { items: [{ id: restated, content: 'أنا ساكن في المنصورة.' }, { id: job, content: 'بشتغل مدرس.' }] }), 'COMPLETED');
      assert.equal(await statusOf(restated), undefined, 'D1-J the restated fact is not a new Memory');
      const coverage = await coverageOf(compound);
      assert.deepEqual(coverage && new Set(coverage.ids), new Set([residence, job]), 'D1-J the restated Memory and the new fact cover the compound');
      await command(P, s, { kind: 'CORRECT', outcome: 'CORRECTED', target: residence, content: 'أنا ساكن في طنطا.' });
      assert.equal(await statusOf(compound), 'SUPERSEDED', 'D1-J the later compound follows the corrected fact');
      assert.deepEqual(await activeHolding(P, 'المنصورة'), [], 'D1-J no ACTIVE Memory holds the old city');
      assert.equal(await statusOf(job), 'ACTIVE', 'D1-J the job fact stays');
    };
    await report.isolated('D1-J a restated fact covers: «أنا ساكن في المنصورة وبشتغل مدرس» follows the corrected residence', restatedResidence);
    const bothCorrected = async () => {
      const shapes = [];
      for (const compoundFirst of [false, true]) {
        const a = await personA();
        const t3 = await turn(a.P, a.s, { content: 'لا، أنا ساكن في طنطا وأختي اسمها منى.' });
        const x3 = await execution(a.P, a.s, t3.id);
        const factNew = randomUUID();
        const wholeNew = randomUUID();
        const fact = { target: a.ids.residence, newId: factNew, content: 'أنا ساكن في طنطا.' };
        const whole = { target: a.ids.home, newId: wholeNew, content: 'أنا ساكن في طنطا وأختي اسمها منى.' };
        assert.equal(await capture(x3, { corrections: compoundFirst ? [whole, fact] : [fact, whole] }), 'COMPLETED');
        const d = await dispositionsOf(a.ids.home);
        shapes.push([await statusOf(a.ids.residence), await statusOf(factNew), await statusOf(a.ids.home), (await statusOf(wholeNew)) ?? 'NOT_CREATED',
          d.map((r) => `${r.disposition}:${r.cause === a.ids.residence ? 'FACT' : 'OTHER'}`).join(','), await statusOf(a.ids.sister)]);
      }
      assert.deepEqual(shapes[0], shapes[1], 'D1-K the same result in either order');
      assert.deepEqual(shapes[0], ['SUPERSEDED', 'ACTIVE', 'SUPERSEDED', 'NOT_CREATED', 'CORRECTED:FACT', 'ACTIVE'], 'D1-K the compound follows its corrected fact');
    };
    await report.isolated('D1-K the fact and its covered compound corrected in one capture: one result in either order', bothCorrected);
    const daughter = async ({ content = 'ابنتي اسمها ليلى.', name = 'ليلى', relation = 'ابنتي' } = {}) => {
      const P = await human();
      const s = await newSession(P);
      const t1 = await turn(P, s, { content: `${content} وأعمل طبيبة.` });
      const x1 = await execution(P, s, t1.id);
      const id = randomUUID();
      assert.equal(await capture(x1, { items: [{ id, content, type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', name, relation }] }), 'COMPLETED');
      return { P, s, id };
    };
    const correct = async (d, correction, message = 'أودّ التصحيح.') => {
      const t2 = await turn(d.P, d.s, { content: message });
      const x2 = await execution(d.P, d.s, t2.id);
      const newId = randomUUID();
      assert.equal(await capture(x2, { corrections: [{ target: d.id, newId, type: 'RELATIONSHIP_CONTEXT', ...correction }] }), 'COMPLETED');
      assert.deepEqual([await statusOf(d.id), await statusOf(newId)], ['SUPERSEDED', 'ACTIVE'], 'the correction applied');
      return newId;
    };
    const correctedName = async () => {
      const d = await daughter();
      const newId = await correct(d, { content: 'اسم ابنتي في الحقيقة لينا.', name: 'لينا', relation: 'ابنتي' });
      assert.deepEqual(await labelOf(newId), { name: 'لينا', relation: 'ابنتي' }, 'D2-A the successor carries the verified label');
    };
    await report.isolated('D2-A the corrected name: the verified name and relation become the successor\'s label', correctedName);
    await report.isolated('D2-B no name given and the correction replaced the name: the stale name is not copied, the relation is', async () => {
      const d = await daughter();
      const newId = await correct(d, { content: 'اسم ابنتي في الحقيقة لينا.' });
      assert.deepEqual(await labelOf(newId), { name: null, relation: 'ابنتي' });
    });
    await report.isolated('D2-C no name given and the name untouched: the label is copied exactly', async () => {
      const d = await daughter({ content: 'ليلى بتشتغل مدرسة.' });
      const newId = await correct(d, { content: 'ليلى بتشتغل دكتورة.' });
      assert.deepEqual(await labelOf(newId), { name: 'ليلى', relation: 'ابنتي' });
      const e = await daughter({ content: 'هي بتحب الرسم.' });
      const other = await correct(e, { content: 'هي بتحب المزيكا.' });
      assert.deepEqual(await labelOf(other), { name: 'ليلى', relation: 'ابنتي' }, 'D2-C a name the old words never wrote is never judged stale');
    });
    await report.isolated('D2-D a verified relation only keeps the name; a name-only label whose name was replaced leaves no label', async () => {
      const d = await daughter({ content: 'منى أختي.', name: 'منى', relation: 'أختي' });
      const newId = await correct(d, { content: 'منى بنت خالتي.', relation: 'بنت خالتي' });
      assert.deepEqual(await labelOf(newId), { name: 'منى', relation: 'بنت خالتي' });
      const e = await daughter({ content: 'صاحبي اسمه كريم.', name: 'كريم', relation: null });
      const other = await correct(e, { content: 'صاحبي اسمه كمال.' });
      assert.equal(await labelOf(other), null, 'D2-D no stale name and nothing else: no label');
    });
    await report.isolated('D2-F a name the message or the corrected words negate is never the label, given or copied', async () => {
      const d = await daughter();
      const copied = await correct(d, { content: 'اسم ابنتي لينا مش ليلى.' }, 'اسم بنتي لينا مش ليلى.');
      assert.deepEqual(await labelOf(copied), { name: null, relation: 'ابنتي' }, 'D2-F the negated old name is not copied');
      const e = await daughter();
      const given = await correct(e, { content: 'اسم ابنتي في الحقيقة لينا.', name: 'ليلى' }, 'اسم بنتي لينا مش ليلى.');
      assert.deepEqual(await labelOf(given), { name: null, relation: 'ابنتي' }, 'D2-F a negated name is not taken when given');
      const f = await daughter();
      const right = await correct(f, { content: 'اسم ابنتي لينا مش ليلى.', name: 'لينا' }, 'اسم بنتي لينا مش ليلى.');
      assert.deepEqual(await labelOf(right), { name: 'لينا', relation: 'ابنتي' }, 'D2-F the affirmed name is taken');
    });
    const staleGiven = async () => {
      const d = await daughter();
      const newId = await correct(d, { content: 'اسم ابنتي في الحقيقة لينا.', name: 'ليلى', relation: 'ابنتي' });
      assert.deepEqual(await labelOf(newId), { name: null, relation: 'ابنتي' }, 'D2-G a given name only the old words wrote is not the label');
    };
    await report.isolated('D2-G a given name found only in the old words of the corrected Memory is not the label', staleGiven);
    await report.isolated('D2-E refusals: a label on a SELF correction, malformed label arrays; a voice label below T_HIGH is not accepted; the fence', async () => {
      const P = await human();
      const s = await newSession(P);
      const t1 = await turn(P, s, { content: 'أنا ساكن في المنصورة.' });
      const x1 = await execution(P, s, t1.id);
      const self = randomUUID();
      assert.equal(await capture(x1, { items: [{ id: self, content: 'أنا ساكن في المنصورة.' }] }), 'COMPLETED');
      const t2 = await turn(P, s, { content: 'تصحيح' });
      const x2 = await execution(P, s, t2.id);
      await rejected(() => capture(x2, { corrections: [{ target: self, newId: randomUUID(), content: 'أنا ساكن في طنطا.', name: 'منى' }] }), ['22023'], /INVALID_UNDERSTANDING_CAPTURE/u);
      assert.equal(await statusOf(self), 'ACTIVE', 'D2-E nothing applied');
      const args = v6Args(x2, { corrections: [{ target: self, newId: randomUUID(), content: 'أنا ساكن في طنطا.' }] });
      await rejected(() => one(V6, args.map((v, i) => (i === 26 ? [] : v))), ['22023'], /INVALID_UNDERSTANDING_CAPTURE/u);
      await rejected(() => one(V6, args.map((v, i) => (i === 27 ? ['x'.repeat(41)] : v))), ['22023'], /INVALID_UNDERSTANDING_CAPTURE/u);
      await rejected(() => one(V6, args.map((v, i) => (i === 26 ? ['   '] : v))), ['22023'], /INVALID_UNDERSTANDING_CAPTURE/u);
      // A voice note whose name was heard below T_HIGH: the given label is NOT ACCEPTED (0186 E11, v4's test), but the
      // correction itself applies and the successor's label follows the no-label rule: the replaced name is not copied, the
      // relation is. (A refusal would interrupt the capture, and the dispatcher's voice retry strips only OTHER items.)
      const d = await daughter();
      const tv = await voiceTurn(d.P, d.s, 'اسم ابنتي في الحقيقة لينا.', ['لينا']);
      const xv = await execution(d.P, d.s, tv.id);
      const vId = randomUUID();
      assert.equal(await capture(xv, { corrections: [{ target: d.id, newId: vId, type: 'RELATIONSHIP_CONTEXT', content: 'اسم ابنتي في الحقيقة لينا.', name: 'لينا', relation: 'ابنتي' }] }), 'COMPLETED');
      assert.deepEqual([await statusOf(d.id), await statusOf(vId)], ['SUPERSEDED', 'ACTIVE'], 'D2-E the voice correction applied');
      assert.deepEqual(await labelOf(vId), { name: null, relation: 'ابنتي' }, 'D2-E the uncertain name is not accepted, the stale one not copied');
      // The 0224 fence: a newer delivery joined (attempt 2); the stale attempt 1 writes nothing.
      await owner();
      await q('UPDATE public.post_response_intelligence_executions SET attempt_count = 2 WHERE id = $1', [x2]);
      assert.equal(await capture(x2, { corrections: [{ target: self, newId: randomUUID(), content: 'أنا ساكن في طنطا.' }] }), 'NO_OP');
      assert.equal(await statusOf(self), 'ACTIVE', 'D2-E the stale attempt wrote nothing');
    });

    // The negative controls install a defective function (from its own live definition) and require the scenario to FAIL.
    const defective = async (fn, mutate) => {
      await owner();
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 0249 (DEC-11; database/isr-01-0249-anchors.mjs): v6's body lives in its
      // owner-only core once 0249 is applied (v6 runs it whole), so the weakening is installed there.
      const holder = bodyHolderOf(fn, await forgetAtomicityApplied((t) => rows(t)));
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [holder]);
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
    await report.isolated('N1 NEGATIVE CONTROL: the settling trigger made a no-op - the compound keeps the old city ACTIVE', async () => {
      await defective(SETTLE, (def) => def.replace(/BEGIN\n  IF NOT EXISTS/u, 'BEGIN\n  RETURN NULL;\n  IF NOT EXISTS'));
      await mustFail(async () => residenceCorrection(await personA()), /D1-A the compound follows the corrected fact/u);
    });
    await report.isolated('N2 NEGATIVE CONTROL: v6 ignores the verified name - the stale label', async () => {
      await defective(CAPTURE_V6, (def) => def.replace('WHEN given_name IS NOT NULL AND NOT public.memory_label_stale_v1(c_contents[i], old_content, v_message, given_name) THEN given_name', 'WHEN false THEN given_name')
        .replace('AND NOT public.memory_label_stale_v1(c_contents[i], old_content, v_message, old_label.person_name) THEN', 'THEN'));
      await mustFail(correctedName, /D2-A the successor carries the verified label/u);
    });
    await report.isolated('N3 NEGATIVE CONTROL: cover accepts an uncovered word - a compound with content no fact holds is covered', async () => {
      await defective(COVER, (def) => def.replace('IF NOT reached[n + 1] THEN RETURN NULL; END IF;', 'FOR k IN REVERSE n..1 LOOP EXIT WHEN reached[n + 1]; reached[n + 1] := reached[k]; from_pos[n + 1] := from_pos[k]; via[n + 1] := via[k]; END LOOP;'));
      await mustFail(async () => {
        const P = await human();
        const s = await newSession(P);
        const t1 = await turn(P, s, { content: 'x' });
        const x1 = await execution(P, s, t1.id);
        const compound = await memoryWrite(t1.id, 'أنا ساكن في المنصورة وأختي اسمها منى وبحب الكورة.');
        assert.equal(await capture(x1, { items: [{ id: randomUUID(), content: 'أنا ساكن في المنصورة.' },
          { id: randomUUID(), content: 'أختي اسمها منى.', type: 'RELATIONSHIP_CONTEXT', subject: 'OTHER', relation: 'أختي' }] }), 'COMPLETED');
        assert.equal(await coverageOf(compound), undefined, 'D1-D a compound with content no fact holds is never covered');
      }, /D1-D a compound with content no fact holds is never covered/u);
    });
    await report.isolated('N4 NEGATIVE CONTROL: the settle ignores a DISABLED compound - forget after disable keeps the forgotten words', async () => {
      await defective(SETTLE, (def) => def.replace("OR (v_disposition = 'FORGOTTEN' AND m.status = 'DISABLED')", 'OR false'));
      await mustFail(async () => {
        const a = await personA();
        await command(a.P, a.s, { kind: 'DISABLE', outcome: 'DISABLED', target: a.ids.residence });
        await command(a.P, a.s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: a.ids.residence });
        assert.deepEqual([await statusOf(a.ids.residence), await statusOf(a.ids.home)], ['DELETED', 'DELETED'], 'D1-I the withdrawn compound is forgotten with its fact');
      }, /D1-I the withdrawn compound is forgotten with its fact/u);
    });
    await report.isolated('N5 NEGATIVE CONTROL: v6 offers no restated Memory as a part - the later compound keeps the old city', async () => {
      await defective(CAPTURE_V6, (def) => def.replace('AND m.id IN (SELECT r.id::uuid', 'AND false AND m.id IN (SELECT r.id::uuid'));
      await mustFail(restatedResidence, /D1-J the restated Memory and the new fact cover the compound/u);
    });
    const coverOf = async (compound, parts) => (await rows(`SELECT ${COVER.replace('(text,text[])', '')}($1, $2::text[]) AS c`, [compound, parts]))[0].c;
    await report.isolated('N6 NEGATIVE CONTROL: cover without the negation scope - a negated fragment covers', async () => {
      await defective(COVER, (def) => def.replace('CONTINUE WHEN negated AND e <= n;', 'NULL;'));
      await mustFail(async () => assert.equal(await coverOf('مش بحب القهوة و الشاي الأخضر.', ['مش بحب القهوة', 'الشاي الأخضر']), null, 'C1 the negation scopes over the tail'),
        /C1 the negation scopes over the tail/u);
    });
    await report.isolated('N7 NEGATIVE CONTROL: cover without the run-boundary rule - «وليد» covers', async () => {
      await defective(COVER, (def) => def.replace('CONTINUE WHEN p > 1 AND EXISTS (SELECT 1 FROM unnest(part[2:m])', 'CONTINUE WHEN false AND EXISTS (SELECT 1 FROM unnest(part[2:m])'));
      await mustFail(async () => assert.equal(await coverOf('ابني اسمه وليد وبنتي اسمها منى.', ['ابني اسمه', 'ليد وبنتي اسمها منى']), null, 'C1 the run-boundary rule'),
        /C1 the run-boundary rule/u);
    });
    await report.isolated('N8 NEGATIVE CONTROL: v6 takes a given name without the stale test - the old name comes back', async () => {
      await defective(CAPTURE_V6, (def) => def.replace(' AND NOT public.memory_label_stale_v1(c_contents[i], old_content, v_message, given_name) THEN given_name', ' THEN given_name'));
      await mustFail(staleGiven, /D2-G a given name only the old words wrote is not the label/u);
    });
    await report.isolated('N9 NEGATIVE CONTROL: v6 without the subsumption of a covered compound correction - the order decides', async () => {
      await defective(CAPTURE_V6, (def) => def.replace('AND c.covering_memory_ids && (', 'AND false AND c.covering_memory_ids && ('));
      await mustFail(bothCorrected, /D1-K/u);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0228', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0228', { query: q, restore: () => owner() });
  setStage('catalogue');
  await q('BEGIN');
  try { await verifyCatalogue(report); } finally { await q('ROLLBACK'); await owner(); }
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  console.log(`0228 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
