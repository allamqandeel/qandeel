// Real-PostgreSQL verifier for migration 0282 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 3, WP3.2, lane B): the quiet note, the
// pending correction, the API's server-channel functions and the natural CALL_IT alias route. Synthetic data only: no
// provider is called, every text is placeholder text. Every scenario runs inside one transaction that is ROLLED BACK.
//
//   C1  catalogue: two content-free cognition tables, RLS on, owner postgres, no grant to anon / authenticated / service_role;
//       the server-channel functions are service_role only; both tables registered ACCOUNT_CASCADE; the triggers installed
//   M1  THE MODE (D-S3-5): LEGACY answers NOT_ACTIVE / nothing for every function and writes nothing; SHADOW judges a
//       proposal and writes nothing (SHADOW_ONLY), and the alias route writes nothing
//   P1  PROPOSE: default-deny (another person's topic or unit: NOT_FOUND), the person's own USER unit only, content-free act
//       only (a name or any other key: REFUSED), a topic not in force refused, replay ALREADY_RECORDED, another person's id
//       REQUEST_CONFLICT, a newer proposal supersedes the open one
//   P2  ASK AND ANSWER: only a unit of a turn AFTER the asking reply answers (NOT_ASKED otherwise); DECLINE, IGNORE, the
//       episode's silence (EXPIRED), and ALREADY_RESOLVED
//   P3  APPEND-ONLY: no column of a pending correction or a note is edited, nothing deleted, outside their functions
//   P4  CONFIRM: without the act writer (0281 absent), UNAVAILABLE and nothing changes; with it (run on 0001 ... 0282):
//       X1 a confirmed SAME_AS / NOT_A_TOPIC is ONE PERSON act (APPLIED), anchored in the Session at the confirming unit,
//          its revisions the pending id's act rows (0281 §7 item 2), resolved once; no note for a PERSON act
//       X3 the act writer's refusal passes through (REFUSED, its reason code), nothing written
//       X4 a fence refusal is NOT_NOW, never a silent success (a SPLIT while INTERPRETATION is HELD)
//   E1  the conversation's deletion command erases its pending corrections at once
//   E2  a consent withdrawal erases every pending correction of the person
//   E3  a topic's deletion: the governed erasure erases the pending corrections and the notes naming it, nothing remains
//   N1  NOTES: only STEWARDSHIP / OPERATOR MERGE / SPLIT / RETIREMENT / REINSTATEMENT; idempotent by act; read, seen once,
//       default-deny; a note never describes another act's revision
//   A1  CALL_IT: the alias route, exactly the person's own (the alias ledger row), default-deny, bounds
//   H1  the ledger heads reader: the person's own topics, the current head and status
//   D1  WORLD CORRECTION CONTROLS (lane D, contract §7 amendment 4; section 13): the topic parts read - service_role only, the
//       gates (SHADOW / ACTIVE, knowledge usable), the shape (the person's own units of the topic: id, existing text excerpted to
//       120, clipped), the bound (newest 64), another person nothing, a moved part follows, a merged / retired / barred topic none
//
// STAGE 3 AMENDMENT 4 (natural separation, GAP-B1 - naming the new topic is ANDEEL's job):
//   G1  the one bounded content column: proposed_name (SPLIT only, 1..60 characters, one line) with name_source
//       (PERSON | ANDEEL), both or neither; the table's check is the last word; never edited while open
//   G2  the name is NULL once the correction closes, whatever the outcome (confirmed, declined, expired x4, refused, not now)
//   G3  a bare "yes" completes it with the held name (ANDEEL: SPLIT_NAME_PROPOSED; PERSON: SPLIT_NAME) or unnamed (no NAME
//       revision); a name the person gives in the answer replaces ANDEEL's; the answer may supply the units; still unclear
//       is declined (PENDING_SPLIT_UNCLEAR), nothing guessed; a foreign unit in the answer is NOT_FOUND; the completion is bounded
//   G4  a held name leaves on every erasure path: the conversation's deletion, the consent withdrawal, the topic's governed
//       erasure, the account's erasure; the episode's silence leaves a content-free row
//
// INTEGRATED (0282 section 10-3, the integration owner's counted edit of 0281's act writer):
//   X2  a STEWARDSHIP / OPERATOR MERGE, SPLIT, RETIREMENT, REINSTATEMENT act writes exactly one note (the act writer calls
//       cognition_private.record_understanding_note_v1 with its principal revision); a PERSON act, a RENAME, MOVE, DETACH none.
//       N1 proves the note writer itself.
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v).catch((e) => { if (process.env.VERIFY_DEBUG) console.error('SQLERR', e.code, e.message, e.detail ?? '', String(sql).slice(0, 110)); throw e; });
const rows = async (sql, v = []) => (await q(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9282';

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return await rows(sql, v); } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function rolledBack(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
async function errorOf(work) {
  await q('SAVEPOINT probe');
  try { await work(); await q('RELEASE SAVEPOINT probe'); return null; } catch (e) { await q('ROLLBACK TO SAVEPOINT probe'); await q('RESET ROLE').catch(() => undefined); return e; }
}
async function replica(work) {
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); } finally { await q("SET LOCAL session_replication_role = 'origin'"); }
}

// ----------------------------------------------------------------------------------------------------------- fixtures
const setMode = (u, responsibility, mode) => q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0282']);
async function person(modes = {}) {
  const u = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  if ((await one('SELECT count(*)::int n FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION])).n === 0) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  }
  assert.equal((await rows('SELECT * FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(u, r, m);
  return u;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** One turn per role, each with one unit; turns are spaced one second apart so "a later turn" is a fact of the data. */
async function units(u, s, roles) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (const role of roles) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at)
             VALUES ($1, $2, $3, $4, 'COMPLETED', 'x', clock_timestamp() + make_interval(secs => $5))`, [turn, s, u, role, sp]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $7)`, [unit, u, s, turn, batch, role, sp]);
    out.push({ id: unit, sp, turn, s, role, batch });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
// DECLARED RE-ANCHOR (ISR-01 Stage 3, F-1, migration 0283): a STEWARDSHIP act is an episode's - it carries the person's
// episode whose end began its run (else REJECTED STEWARDSHIP_ACT_WITHOUT_EPISODE), and that episode's last turn must be of
// the current consent epoch. X2's STEWARDSHIP acts therefore carry a real ended episode of the person (one turn, in a
// conversation of its own, said now); before 0283 they carried none. The rule itself is proven by verify-migration-0283.mjs.
async function episodeOf(u) {
  const s = await newSession(u);
  const [unit] = await units(u, s, ['USER']);
  await q(`INSERT INTO cognition_private.conversation_episodes (id, user_id, session_id, episode_kind, call_id, ordinal, first_turn_id, last_turn_id,
      turn_count, user_turn_count, written_count, voice_note_count, started_at, last_activity_at, boundary_at, boundary_kind, silence_ms, rule_version)
      VALUES ($1, $2, $3, 'MESSAGE_RUN', NULL, 1, $1, $1, 1, 1, 1, 0, now() - interval '2 hours', now() - interval '90 minutes',
              now() - interval '80 minutes', 'SILENCE', 300000, 'EPISODE_V1')`, [unit.turn, u, s]);
  return unit.turn;
}
/** A topic established at `unit` (written around the triggers: an earlier understanding). */
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, s, unit.id, unit.sp]);
  });
  return id;
}
// Stage 3 amendment 4 (natural separation): a world a SPLIT can really be applied in - 0281's own fixture shape (a topic with
// its focus, Home, availability, identity dossier and first name; the source topic's second unit names a reference no
// dossier holds), so a confirmed separation reaches the act writer's establishment and is APPLIED.
let placement = 0;
const unitResult = (u, unit, outcome, focus = null, thread = null) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '{}'::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, focus, thread]));
async function establishedTopic(u, unit, firstName) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  placement += 1;
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, unit.s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, unit.s, unit.id, unit.sp]);
    await q("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme, created_at) VALUES ($1, 'QANDEEL_OSDAP_V1', now()) ON CONFLICT DO NOTHING", [u]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $3, 0, 0, $3, 0, sha256('w'::bytea), sha256('o'::bytea), 'canonical-home-placement-engine-v1',
               $4, $5, $6, 2)`, [id, u, placement * 1000, unit.s, unit.id, unit.sp]);
    await q('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, 1000000)', [id, u]);
    await q(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface,
               source_kind, created_at) VALUES ($1, 0, $2, $3, $4, 0, 'x', 'ESTABLISHMENT', now())`, [id, u, unit.s, unit.id]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, firstName]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, unit.s, unit.id, unit.sp]);
  });
  await unitResult(u, unit, 'ESTABLISH_NEW', focus, id);
  return { id, focus, handle };
}
/** Four of the person's units: A at x0 (attended at x1), B at x2 (attended at x3, which names a matter of its own). */
async function separationWorld(modes = { STEWARDSHIP: 'ACTIVE' }) {
  const u = await person(modes);
  const s = await newSession(u);
  const x = await units(u, s, ['USER', 'USER', 'USER', 'USER']);
  const A = await establishedTopic(u, x[0], 'اسم أ');
  await unitResult(u, x[1], 'ATTEND_EXISTING', A.focus, A.id);
  const B = await establishedTopic(u, x[2], 'اسم ب');
  await unitResult(u, x[3], 'ATTEND_EXISTING', B.focus, B.id);
  await replica(() => q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
      same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
      VALUES ($1, 0, $2, $3, $4, 1, 'موضوع جانبي', 1, 0, 11, 'RESOLVED', $5)`, [x[3].id, u, s, x[3].sp, B.handle]));
  return { u, s, x, A, B };
}
/** A SEPARATE correction held as a pending SPLIT of B (units: x3, unless given), asked by the next reply; the answering unit. */
async function heldSeparation(w, { name = null, nameSource = null, subjects = [{ cuId: w.x[3].id }] } = {}) {
  const p = { pendingId: randomUUID(), sessionId: w.s, sourceCuId: w.x[3].id, correctionKind: 'SEPARATE', certainty: 'EXPLICIT',
    act: { kind: 'SPLIT', fromThreadId: w.B.id, ...(subjects === null ? {} : { subjects }) },
    ...(name === null ? {} : { proposedName: name, nameSource }) };
  assert.deepEqual(await propose(w.u, p), { outcome: 'PROPOSED', reason_code: null, pending_id: p.pendingId });
  const [asking] = await units(w.u, w.s, ['USER']);
  assert.equal(await ask(w.u, p.pendingId, asking.turn), 'ASKED');
  const [answer] = await units(w.u, w.s, ['USER']);
  return { p, answer };
}
/** The revisions of one act, in its order (the pending id is the act id). */
const actRevisions = (actId) => rows(`SELECT r.revision_kind AS kind, r.reason_code AS reason, r.thread_id AS thread, r.author FROM cognition_private.understanding_act_revisions ar
    JOIN cognition_private.understanding_revisions r ON r.id = ar.revision_id WHERE ar.act_id = $1 ORDER BY ar.revision_ordinal`, [actId]);
const nameAt = async (u, t) => (await one('SELECT name_text FROM cognition_private.understanding_name_at_v1($1, $2, NULL, NULL)', [u, t]))?.name_text ?? null;
const topicOfUnit = async (cu) => (await one('SELECT (SELECT x.thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) x WHERE x.cu_id = $1) AS t', [cu])).t;
const nameColumns = async (id) => { const r = await pendingRow(id); return r === undefined ? undefined : [r.state, r.proposed_name, r.name_source]; };

const ACTIVE = { STEWARDSHIP: 'ACTIVE' };
/** A person in `modes` with one conversation: a USER unit, ANDEEL's unit, two topics. */
async function world(modes = ACTIVE) {
  const u = await person(modes);
  const s = await newSession(u);
  const [ua, qa, ub] = await units(u, s, ['USER', 'ASSISTANT', 'USER']);
  const t1 = await topic(u, s, ua);
  const t2 = await topic(u, s, ub);
  return { u, s, ua, qa, ub, t1, t2 };
}
const propose = async (u, proposal) => (await server('SELECT * FROM public.server_propose_pending_correction_v1($1, $2)', [u, JSON.stringify(proposal)]))[0];
const sameAs = (w, extra = {}) => ({ pendingId: randomUUID(), sessionId: w.s, sourceCuId: w.ub.id, correctionKind: 'SAME_AS', certainty: 'EXPLICIT',
  act: { kind: 'MERGE', threadId: w.t1, intoThreadId: w.t2 }, ...extra });
const readPending = async (u, s) => server('SELECT * FROM public.server_read_pending_correction_v1($1, $2)', [u, s]);
const ask = async (u, id, turn) => (await server('SELECT * FROM public.server_mark_pending_correction_asked_v1($1, $2, $3)', [u, id, turn]))[0].outcome;
const resolve = async (u, id, resolution, cu, completion = null) =>
  (await server('SELECT * FROM public.server_resolve_pending_correction_v1($1, $2, $3, $4, $5)', [u, id, resolution, cu, completion === null ? null : JSON.stringify(completion)]))[0];
const pendingRow = (id) => one('SELECT * FROM cognition_private.pending_corrections WHERE id = $1', [id]);
const del = async (u, kind, id) => (await rows('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id]))[0].outcome;
const runOf = async (u, kind, id) => one('SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]);
/** An OPERATOR revision of one kind on a topic, through the 0242 writer (author OPERATOR rests on the act itself). */
async function operatorRevision(u, thread, kind, extra = {}) {
  const head = (await one('SELECT cognition_private.revision_head_v1($1) h', [thread])).h;
  const revisionId = randomUUID();
  const [answer] = await server('SELECT * FROM public.server_record_understanding_revision_v1($1, $2)', [u, JSON.stringify({
    revisionId, kind, author: 'OPERATOR', reasonCode: 'VERIFY_0282', threadId: thread, basisRevisionId: head, ...extra })]);
  assert.equal(answer.outcome, 'APPLIED', `operator ${kind}: ${answer.reason_code}`);
  return revisionId;
}
const note = (u, act, revision, kind, author, thread, related = null) =>
  one('SELECT cognition_private.record_understanding_note_v1($1, $2, $3, $4, $5, $6, $7) id', [u, act, revision, kind, author, thread, related]);
const SERVER_FUNCTIONS = ['public.server_read_understanding_notes_v1(uuid,integer)', 'public.server_acknowledge_understanding_note_v1(uuid,uuid)',
  'public.server_read_understanding_heads_v1(uuid,uuid[])', 'public.server_propose_pending_correction_v1(uuid,jsonb)',
  'public.server_read_pending_correction_v1(uuid,uuid)', 'public.server_mark_pending_correction_asked_v1(uuid,uuid,uuid)',
  'public.server_resolve_pending_correction_v1(uuid,uuid,text,uuid,jsonb)', 'public.server_expire_pending_corrections_v1(uuid)',
  'public.server_set_person_thread_alias_v1(uuid,uuid,text)'];

async function main() {
  await a.connect();
  const report = createScenarioReport('0282', { restore: () => q('RESET ROLE').catch(() => undefined) });
  const actWriter = (await one("SELECT to_regprocedure('public.server_record_understanding_act_v1(uuid,jsonb)') IS NOT NULL AS present")).present;

  await report.section('C1 catalogue: content-free default-deny tables, service_role-only functions, registered, triggers installed', async () => {
    for (const rel of ['cognition_private.understanding_notes', 'cognition_private.pending_corrections']) {
      const c = await one("SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = $1::regclass", [rel]);
      assert.deepEqual(c, { rls: true, owner: 'postgres' }, rel);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await one('SELECT has_table_privilege($1, $2, \'SELECT,INSERT,UPDATE,DELETE\') p', [role, rel])).p, false, `${role} ${rel}`);
      }
      assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [rel]))?.coverage, 'ACCOUNT_CASCADE', rel);
    }
    // Content-free: no text column but the codes - and, by declaration, exactly ONE bounded content column.
    // DECLARED RE-ANCHOR (ISR-01 Stage 3 contract §7 amendment 4, natural separation GAP-B1): the census gains
    // `pending_corrections.proposed_name` (the one content column: <= 60 characters, SPLIT only, NULL once closed - G1 proves
    // its bounds and its nulling) and `pending_corrections.name_source` (a code: PERSON | ANDEEL). Previous pin: the seven
    // code columns act_kind, certainty, correction_kind, outcome_code, state (pending_corrections), author, note_kind
    // (understanding_notes), and nothing else.
    const textColumns = (await rows(`SELECT table_name || '.' || column_name c FROM information_schema.columns WHERE table_schema = 'cognition_private'
        AND table_name IN ('understanding_notes', 'pending_corrections') AND data_type IN ('text', 'character varying') ORDER BY 1`)).map((r) => r.c);
    assert.deepEqual(textColumns, ['pending_corrections.act_kind', 'pending_corrections.certainty', 'pending_corrections.correction_kind',
      'pending_corrections.name_source', 'pending_corrections.outcome_code', 'pending_corrections.proposed_name', 'pending_corrections.state',
      'understanding_notes.author', 'understanding_notes.note_kind']);
    // No other carrier of content: the only json is the content-free act, the only arrays are ids.
    assert.deepEqual((await rows(`SELECT column_name || ':' || udt_name c FROM information_schema.columns WHERE table_schema = 'cognition_private'
        AND table_name IN ('understanding_notes', 'pending_corrections') AND data_type IN ('jsonb', 'json', 'ARRAY') ORDER BY 1`)).map((r) => r.c),
      ['act:jsonb', 'subject_cu_ids:_uuid', 'thread_ids:_uuid']);
    for (const fn of SERVER_FUNCTIONS) {
      const p = await one(`SELECT has_function_privilege('service_role', $1, 'EXECUTE') s, has_function_privilege('authenticated', $1, 'EXECUTE') au,
          has_function_privilege('anon', $1, 'EXECUTE') an`, [fn]);
      assert.deepEqual(p, { s: true, au: false, an: false }, fn);
    }
    assert.equal((await one("SELECT has_function_privilege('service_role', 'cognition_private.record_understanding_note_v1(uuid,uuid,uuid,text,text,uuid,uuid)', 'EXECUTE') p")).p, false);
    assert.equal((await one(`SELECT count(*)::int n FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgfoid IN ('cognition_private.guard_person_correction_record_v1()'::regprocedure,
          'cognition_private.erase_pending_corrections_of_deleted_conversation_v1()'::regprocedure,
          'cognition_private.erase_pending_corrections_at_withdrawal_v1()'::regprocedure)`)).n, 4);
  });


  await report.section('X2 the act writer writes the quiet note: one per STEWARDSHIP / OPERATOR merge, retirement, reinstatement; none for a PERSON act, a rename or a SHADOW verdict', () => rolledBack(async () => {
    assert.ok(actWriter, '0281 precedes 0282');
    const act = async (u, body) => (await server('SELECT * FROM public.server_record_understanding_act_v1($1, $2::jsonb)',
      [u, JSON.stringify({ actId: randomUUID(), reasonCode: 'VERIFY_0282',
        ...(body.author === 'STEWARDSHIP' ? { episodeId: await episodeOf(u) } : {}), ...body })]))[0]; // 0283: the declared re-anchor
    const head = async (t) => (await one('SELECT cognition_private.revision_head_v1($1) h', [t])).h;
    const basis = async (...ts) => Object.fromEntries(await Promise.all(ts.map(async (t) => [t, await head(t)])));
    const ev = (w, itemKind, itemClass = 'KNOWLEDGE') => ({ item: { itemId: randomUUID(), responsibility: 'STEWARDSHIP', itemClass, itemKind,
      references: [{ cuId: w.ub.id, owner: 'STATED' }] } });
    const notes = (u) => rows(`SELECT note_kind, author, thread_id, related_thread_id, act_id FROM cognition_private.understanding_notes
                                WHERE user_id = $1 ORDER BY created_at, id`, [u]);
    const w = await world();
    const rename = await act(w.u, { kind: 'RENAME', author: 'STEWARDSHIP', threadId: w.t2, name: 'اسم جديد', basis: await basis(w.t2), evidence: ev(w, 'TOPIC_NAME') });
    assert.equal(rename.outcome, 'APPLIED', JSON.stringify(rename));
    assert.deepEqual(await notes(w.u), [], 'a rename writes no note');
    const mergeId = randomUUID();
    const merge = await act(w.u, { actId: mergeId, kind: 'MERGE', author: 'STEWARDSHIP', threadId: w.t2, intoThreadId: w.t1, basis: await basis(w.t2, w.t1),
      evidence: ev(w, 'TOPIC_IDENTITY_MERGE', 'IDENTITY') });
    assert.equal(merge.outcome, 'APPLIED', JSON.stringify(merge));
    assert.deepEqual(await notes(w.u), [{ note_kind: 'MERGE', author: 'STEWARDSHIP', thread_id: w.t2, related_thread_id: w.t1, act_id: mergeId }]);
    const replay = await act(w.u, { actId: mergeId, kind: 'MERGE', author: 'STEWARDSHIP', threadId: w.t2, intoThreadId: w.t1, basis: await basis(w.t2, w.t1),
      evidence: ev(w, 'TOPIC_IDENTITY_MERGE', 'IDENTITY') });
    assert.equal(replay.outcome, 'APPLIED');
    assert.equal((await notes(w.u)).length, 1, 'a replayed act writes no second note');
    const person = await act(w.u, { kind: 'REINSTATE', author: 'PERSON', threadId: w.t2, basis: await basis(w.t2), sessionId: w.s, sourceCuId: w.ub.id });
    assert.equal(person.outcome, 'APPLIED', JSON.stringify(person));
    assert.equal((await notes(w.u)).length, 1, 'a PERSON act writes no note');

    const v = await world();
    const retireId = randomUUID();
    const retire = await act(v.u, { actId: retireId, kind: 'RETIRE', author: 'STEWARDSHIP', threadId: v.t2, moves: [], basis: await basis(v.t2), evidence: ev(v, 'TOPIC_RETIREMENT') });
    assert.equal(retire.outcome, 'APPLIED', JSON.stringify(retire));
    const back = await act(v.u, { kind: 'REINSTATE', author: 'STEWARDSHIP', threadId: v.t2, basis: await basis(v.t2), evidence: ev(v, 'TOPIC_REINSTATEMENT') });
    assert.equal(back.outcome, 'APPLIED', JSON.stringify(back));
    assert.deepEqual((await notes(v.u)).map((n) => [n.note_kind, n.author, n.thread_id, n.related_thread_id]),
      [['RETIREMENT', 'STEWARDSHIP', v.t2, null], ['REINSTATEMENT', 'STEWARDSHIP', v.t2, null]]);
    assert.equal((await notes(v.u))[0].act_id, retireId);

    const sh = await world({ STEWARDSHIP: 'SHADOW' });
    const shadow = await act(sh.u, { kind: 'MERGE', author: 'STEWARDSHIP', threadId: sh.t2, intoThreadId: sh.t1, basis: await basis(sh.t2, sh.t1),
      evidence: ev(sh, 'TOPIC_IDENTITY_MERGE', 'IDENTITY') });
    assert.equal(shadow.outcome, 'SHADOW_ONLY', JSON.stringify(shadow));
    assert.deepEqual(await notes(sh.u), [], 'a SHADOW verdict writes no note');
  }));

  await report.section('M1 the mode: LEGACY answers NOT_ACTIVE / nothing and writes nothing; SHADOW judges and writes nothing', async () => {
    await rolledBack(async () => {
      const w = await world({});
      assert.deepEqual(await propose(w.u, sameAs(w)), { outcome: 'NOT_ACTIVE', reason_code: null, pending_id: null });
      assert.equal((await readPending(w.u, w.s)).length, 0);
      assert.equal((await server('SELECT * FROM public.server_read_understanding_notes_v1($1, 50)', [w.u])).length, 0);
      assert.equal((await server('SELECT * FROM public.server_acknowledge_understanding_note_v1($1, $2)', [w.u, randomUUID()]))[0].outcome, 'NOT_ACTIVE');
      assert.equal((await server('SELECT * FROM public.server_read_understanding_heads_v1($1, $2)', [w.u, [w.t1]])).length, 0);
      assert.equal(await ask(w.u, randomUUID(), w.ub.turn), 'NOT_ACTIVE');
      assert.equal((await resolve(w.u, randomUUID(), 'DECLINE', w.ub.id)).outcome, 'NOT_ACTIVE');
      assert.equal((await server('SELECT * FROM public.server_set_person_thread_alias_v1($1, $2, $3)', [w.u, w.t1, 'اسم']))[0].outcome, 'NOT_ACTIVE');
      // A note is never written for a LEGACY person (the act writer answers NOT_ACTIVE before anything anyway).
      assert.equal((await note(w.u, randomUUID(), randomUUID(), 'MERGE', 'STEWARDSHIP', w.t1, w.t2)).id, null);
      assert.equal((await one('SELECT count(*)::int n FROM cognition_private.pending_corrections WHERE user_id = $1', [w.u])).n, 0);
      assert.equal((await one('SELECT count(*)::int n FROM public.conversation_thread_aliases WHERE user_id = $1', [w.u])).n, 0);
    });
    await rolledBack(async () => {
      const w = await world({ STEWARDSHIP: 'SHADOW' });
      assert.equal((await propose(w.u, sameAs(w))).outcome, 'SHADOW_ONLY');
      assert.equal((await server('SELECT * FROM public.server_set_person_thread_alias_v1($1, $2, $3)', [w.u, w.t1, 'اسم']))[0].outcome, 'SHADOW_ONLY');
      assert.equal((await one('SELECT count(*)::int n FROM cognition_private.pending_corrections WHERE user_id = $1', [w.u])).n, 0);
      assert.equal((await one('SELECT count(*)::int n FROM public.conversation_thread_aliases WHERE user_id = $1', [w.u])).n, 0);
    });
  });

  await report.section('P1 propose: default-deny, the person\'s own unit, content-free act, topics in force, replay, supersession', async () => {
    await rolledBack(async () => {
      const w = await world();
      const other = await world();
      const first = sameAs(w);
      assert.equal((await propose(w.u, first)).outcome, 'PROPOSED');
      assert.equal((await propose(w.u, first)).outcome, 'ALREADY_RECORDED', 'a replay answers as recorded');
      assert.equal((await propose(other.u, { ...sameAs(other), pendingId: first.pendingId })).outcome, 'REQUEST_CONFLICT');
      assert.equal((await propose(w.u, sameAs(w, { act: { kind: 'MERGE', threadId: w.t1, intoThreadId: other.t1 } }))).outcome, 'NOT_FOUND', 'another person\'s topic');
      assert.equal((await propose(w.u, sameAs(w, { sessionId: other.s }))).outcome, 'NOT_FOUND', 'another person\'s conversation');
      assert.equal((await propose(w.u, { ...sameAs(w), correctionKind: 'NOT_PART_OF', act: { kind: 'DETACH', subjects: [{ cuId: other.ua.id }] } })).outcome, 'NOT_FOUND', 'another person\'s unit');
      assert.deepEqual(await propose(w.u, sameAs(w, { sourceCuId: w.qa.id })), { outcome: 'REFUSED', reason_code: 'PENDING_SOURCE_NOT_THE_PERSONS_UNIT', pending_id: null });
      for (const act of [{ kind: 'MERGE', threadId: w.t1, intoThreadId: w.t2, name: 'نص' }, { kind: 'SPLIT', fromThreadId: w.t1, subjects: [{ cuId: w.ub.id }], name: 'x' },
        { kind: 'MERGE', threadId: w.t1, intoThreadId: w.t1 }, { kind: 'MOVE', subjects: [{ focusId: w.ub.id }], toThreadId: w.t2 }, { kind: 'RENAME', threadId: w.t1 }]) {
        assert.deepEqual(await propose(w.u, sameAs(w, { act })), { outcome: 'REFUSED', reason_code: 'PENDING_ACT_MALFORMED', pending_id: null }, JSON.stringify(Object.keys(act)));
      }
      assert.ok(await errorOf(() => propose(w.u, { ...sameAs(w), note: 'x' })), 'an unknown key is an invalid request');
      // One open question per conversation: the newer supersedes.
      const second = { ...sameAs(w), correctionKind: 'NOT_A_TOPIC', certainty: 'TENTATIVE', act: { kind: 'RETIRE', threadId: w.t2 } };
      assert.equal((await propose(w.u, second)).outcome, 'PROPOSED');
      assert.deepEqual([(await pendingRow(first.pendingId)).state, (await pendingRow(first.pendingId)).outcome_code], ['EXPIRED', 'SUPERSEDED']);
      const open = await readPending(w.u, w.s);
      assert.deepEqual(open.map((r) => [r.pending_id, r.act_kind, r.certainty, r.asked]), [[second.pendingId, 'RETIRE', 'TENTATIVE', false]]);
      assert.deepEqual(open[0].thread_ids, [w.t2]);
      // A retired topic is not in force: a correction naming it is refused (operator retirement written through 0242).
      await operatorRevision(w.u, w.t2, 'RETIREMENT');
      assert.deepEqual(await propose(w.u, sameAs(w)), { outcome: 'REFUSED', reason_code: 'PENDING_TOPIC_NOT_IN_FORCE', pending_id: null });
      assert.equal((await propose(w.u, { ...sameAs(w), correctionKind: 'SEPARATE', act: { kind: 'REINSTATE', threadId: w.t2 } })).outcome, 'PROPOSED', 'a reinstatement names the retired topic');
    });
  });

  await report.section('P2 ask and answer: a later turn only; decline, ignore, the episode\'s silence, resolved once', async () => {
    await rolledBack(async () => {
      const w = await world();
      const p = sameAs(w);
      assert.equal((await propose(w.u, p)).outcome, 'PROPOSED');
      // RE-ANCHORED by 0303 (declared): yes or no counts from any message after the proposing one, asked or not (its own scenario, A1, proves
      // it); here only that going on about something else still answers nothing that was never asked.
      const early = (await one("SELECT to_regclass('cognition_private.topic_changes_asked') IS NOT NULL AS yes")).yes ? 'IGNORE' : 'DECLINE';
      assert.equal((await resolve(w.u, p.pendingId, early, w.ub.id)).outcome, 'NOT_ASKED', 'not asked yet: no answer');
      const [uc] = await units(w.u, w.s, ['USER']);
      assert.equal(await ask(w.u, p.pendingId, uc.turn), 'ASKED', 'the reply to uc asked');
      assert.equal(await ask(w.u, p.pendingId, uc.turn), 'ALREADY_ASKED');
      assert.equal((await resolve(w.u, p.pendingId, early, uc.id)).outcome, 'NOT_ASKED', 'the unit the asking reply answered is no answer');
      assert.equal((await resolve(w.u, p.pendingId, 'DECLINE', w.qa.id)).outcome, 'NOT_FOUND', 'ANDEEL\'s unit is no answer');
      const [ud] = await units(w.u, w.s, ['USER']);
      assert.deepEqual(await resolve(w.u, p.pendingId, 'DECLINE', ud.id), { outcome: 'DECLINED', state: 'DECLINED', reason_code: 'PERSON_DECLINED' });
      assert.deepEqual(await resolve(w.u, p.pendingId, 'CONFIRM', ud.id), { outcome: 'ALREADY_RESOLVED', state: 'DECLINED', reason_code: 'PERSON_DECLINED' });
      assert.equal((await readPending(w.u, w.s)).length, 0);
      // IGNORE: the person moved on.
      const p2 = sameAs(w);
      assert.equal((await propose(w.u, p2)).outcome, 'PROPOSED');
      const [ue] = await units(w.u, w.s, ['USER']);
      assert.equal(await ask(w.u, p2.pendingId, ue.turn), 'ASKED');
      const [uf] = await units(w.u, w.s, ['USER']);
      assert.deepEqual(await resolve(w.u, p2.pendingId, 'IGNORE', uf.id), { outcome: 'EXPIRED', state: 'EXPIRED', reason_code: 'PERSON_MOVED_ON' });
      // The episode's silence: an answer after it finds the question gone; the read expires it too.
      const p3 = sameAs(w);
      assert.equal((await propose(w.u, p3)).outcome, 'PROPOSED');
      const [ug] = await units(w.u, w.s, ['USER']);
      assert.equal(await ask(w.u, p3.pendingId, ug.turn), 'ASKED');
      const [uh] = await units(w.u, w.s, ['USER']);
      await replica(() => q("UPDATE public.conversation_turns SET created_at = created_at + interval '6 minutes' WHERE id = $1", [uh.turn]));
      assert.deepEqual(await resolve(w.u, p3.pendingId, 'CONFIRM', uh.id), { outcome: 'EXPIRED', state: 'EXPIRED', reason_code: 'EPISODE_ENDED' });
      const p4 = sameAs(w);
      assert.equal((await propose(w.u, p4)).outcome, 'PROPOSED');
      await replica(() => q("UPDATE cognition_private.pending_corrections SET last_activity_at = last_activity_at - interval '6 minutes' WHERE id = $1", [p4.pendingId]));
      assert.equal((await readPending(w.u, w.s)).length, 0, 'an elapsed question is not read');
      assert.deepEqual([(await pendingRow(p4.pendingId)).state, (await pendingRow(p4.pendingId)).outcome_code], ['EXPIRED', 'EPISODE_ENDED']);
      assert.equal(await ask(w.u, p4.pendingId, uh.turn), 'EXPIRED');
      // The sweep.
      const p5 = sameAs(w);
      assert.equal((await propose(w.u, p5)).outcome, 'PROPOSED');
      await replica(() => q("UPDATE cognition_private.pending_corrections SET last_activity_at = last_activity_at - interval '6 minutes' WHERE id = $1", [p5.pendingId]));
      assert.equal((await server('SELECT * FROM public.server_expire_pending_corrections_v1($1)', [w.u]))[0].expired, 1);
      // Stage 3 amendment 4 (it replaces the GAP-B1 refusal PENDING_SPLIT_NAME_REQUIRED, which no longer exists): a SPLIT
      // whose units never became clear is declined at a bare "yes" - nothing is guessed. G1 proves the rest.
      const p6 = { ...sameAs(w), correctionKind: 'SEPARATE', act: { kind: 'SPLIT', fromThreadId: w.t1 } };
      assert.equal((await propose(w.u, p6)).outcome, 'PROPOSED');
      const [ui] = await units(w.u, w.s, ['USER']);
      assert.equal(await ask(w.u, p6.pendingId, ui.turn), 'ASKED');
      const [uj] = await units(w.u, w.s, ['USER']);
      assert.deepEqual(await resolve(w.u, p6.pendingId, 'CONFIRM', uj.id), { outcome: 'DECLINED', state: 'DECLINED', reason_code: 'PENDING_SPLIT_UNCLEAR' });
    });
  });

  await report.section('P3 append-only: nothing is edited or deleted outside the functions', async () => {
    await rolledBack(async () => {
      const w = await world();
      const p = sameAs(w);
      await propose(w.u, p);
      for (const sql of ["UPDATE cognition_private.pending_corrections SET certainty = 'TENTATIVE' WHERE id = $1",
        "UPDATE cognition_private.pending_corrections SET state = 'CONFIRMED', resolved_at = now(), resolved_cu_id = source_cu_id WHERE id = $1",
        'DELETE FROM cognition_private.pending_corrections WHERE id = $1']) {
        const e = await errorOf(() => q(sql, [p.pendingId]));
        assert.match(String(e?.message), /COGNITION_PERSON_CORRECTION_RECORD_IS_APPEND_ONLY/u, sql);
      }
    });
  });

  await report.section(`P4 confirm (${actWriter ? 'act writer installed: X1, X3, X4' : 'no act writer yet: UNAVAILABLE, nothing changes'})`, async () => {
    await rolledBack(async () => {
      const w = await world();
      const p = sameAs(w);
      await propose(w.u, p);
      const [uc] = await units(w.u, w.s, ['USER']);
      await ask(w.u, p.pendingId, uc.turn);
      const [ud] = await units(w.u, w.s, ['USER']);
      if (!actWriter) {
        assert.deepEqual(await resolve(w.u, p.pendingId, 'CONFIRM', ud.id), { outcome: 'UNAVAILABLE', state: 'PENDING', reason_code: 'ACT_WRITER_NOT_INSTALLED' });
        assert.equal((await pendingRow(p.pendingId)).state, 'PENDING');
        assert.ok(await errorOf(() => resolve(w.u, p.pendingId, 'CONFIRM', ud.id, { evidence: 'x' })), 'only name / statement complete an act');
        return;
      }
      // X1: a confirmed SAME_AS is the person's MERGE, anchored in the Session at the confirming unit.
      const answer = await resolve(w.u, p.pendingId, 'CONFIRM', ud.id);
      assert.deepEqual(answer, { outcome: 'CONFIRMED', state: 'CONFIRMED', reason_code: 'APPLIED' });
      const merged = await one("SELECT id, author, anchor_session_id, source_cu_id FROM cognition_private.understanding_revisions WHERE thread_id = $1 AND revision_kind = 'MERGE'", [w.t1]);
      assert.deepEqual({ ...merged, id: undefined }, { id: undefined, author: 'PERSON', anchor_session_id: w.s, source_cu_id: ud.id });
      assert.equal((await one('SELECT act_id FROM cognition_private.understanding_act_revisions WHERE revision_id = $1', [merged.id])).act_id, p.pendingId);
      assert.deepEqual(await resolve(w.u, p.pendingId, 'CONFIRM', ud.id), { outcome: 'ALREADY_RESOLVED', state: 'CONFIRMED', reason_code: 'APPLIED' });
      assert.equal((await one('SELECT count(*)::int n FROM cognition_private.understanding_notes WHERE user_id = $1', [w.u])).n, 0, 'no note for a PERSON act');
      // X3: the writer's refusal passes through - a SAME_AS whose surviving topic was retired before the answer.
      const v = await world();
      const q3 = sameAs(v);
      await propose(v.u, q3);
      const [vc] = await units(v.u, v.s, ['USER']);
      await ask(v.u, q3.pendingId, vc.turn);
      await operatorRevision(v.u, v.t2, 'RETIREMENT');
      const [vd] = await units(v.u, v.s, ['USER']);
      const refused = await resolve(v.u, q3.pendingId, 'CONFIRM', vd.id);
      assert.equal(refused.outcome, 'REFUSED', JSON.stringify(refused));
      assert.match(refused.reason_code, /^(ACT|REVISION)_[A-Z_]+$/u);
      assert.equal((await one("SELECT count(*)::int n FROM cognition_private.understanding_revisions WHERE thread_id = $1 AND revision_kind = 'MERGE'", [v.t1])).n, 0);
      // X1 (NOT_A_TOPIC): the person's RETIRE.
      const r = await world();
      const q4 = { ...sameAs(r), correctionKind: 'NOT_A_TOPIC', act: { kind: 'RETIRE', threadId: r.t1 } };
      await propose(r.u, q4);
      const [rc] = await units(r.u, r.s, ['USER']);
      await ask(r.u, q4.pendingId, rc.turn);
      const [rd] = await units(r.u, r.s, ['USER']);
      assert.deepEqual(await resolve(r.u, q4.pendingId, 'CONFIRM', rd.id), { outcome: 'CONFIRMED', state: 'CONFIRMED', reason_code: 'APPLIED' });
      assert.equal((await one("SELECT author FROM cognition_private.understanding_revisions WHERE thread_id = $1 AND revision_kind = 'RETIREMENT'", [r.t1])).author, 'PERSON');
      // X4: a fence refusal is "not now" (a SPLIT while INTERPRETATION is HELD), never a silent success.
      const h = await world({ STEWARDSHIP: 'ACTIVE', INTERPRETATION: 'HELD' });
      const q5 = { ...sameAs(h), correctionKind: 'SEPARATE', act: { kind: 'SPLIT', fromThreadId: h.t1, subjects: [{ cuId: h.ua.id }] } };
      assert.equal((await propose(h.u, q5)).outcome, 'PROPOSED');
      const [hc] = await units(h.u, h.s, ['USER']);
      await ask(h.u, q5.pendingId, hc.turn);
      const [hd] = await units(h.u, h.s, ['USER']);
      const notNow = await resolve(h.u, q5.pendingId, 'CONFIRM', hd.id, { name: 'موضوع منفصل' });
      if (notNow.outcome === 'NOT_NOW') {
        assert.deepEqual(notNow, { outcome: 'NOT_NOW', state: 'EXPIRED', reason_code: 'DISCARD_LEGACY_WRITER_STOPPED' });
      } else {
        // The writer refused the split on its own rules before the fence (this fixture's topic has no focus results).
        assert.equal(notNow.outcome, 'REFUSED', JSON.stringify(notNow));
        console.log(`0282 P4 X4 note: the SPLIT was refused before the fence (${notNow.reason_code}); NOT_NOW mapping proven by code only`);
      }
    });
  });

  await report.section('E1 the conversation\'s deletion command erases its pending corrections at once', async () => {
    await rolledBack(async () => {
      const w = await world();
      const p = sameAs(w);
      await propose(w.u, p);
      assert.equal(await del(w.u, 'SESSION', w.s), 'DELETED');
      assert.equal(await pendingRow(p.pendingId), undefined);
    });
  });

  await report.section('E2 a consent withdrawal erases every pending correction of the person', async () => {
    await rolledBack(async () => {
      const w = await world();
      const p = sameAs(w);
      await propose(w.u, p);
      const [answer] = await server('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [w.u, randomUUID()]);
      assert.equal(answer.outcome, 'WITHDRAWN');
      assert.equal(await pendingRow(p.pendingId), undefined);
      assert.deepEqual(await propose(w.u, sameAs(w)), { outcome: 'NOT_PERMITTED', reason_code: null, pending_id: null }, 'nothing new while withdrawn');
    });
  });

  await report.section('E3 a topic\'s governed erasure takes the pending corrections and notes naming it; nothing remains', async () => {
    await rolledBack(async () => {
      const w = await world();
      const p = sameAs(w);
      await propose(w.u, p);
      const retirement = await operatorRevision(w.u, w.t2, 'RETIREMENT');
      const act = randomUUID();
      const noteId = (await note(w.u, act, retirement, 'RETIREMENT', 'OPERATOR', w.t2)).id;
      assert.ok(noteId);
      assert.equal(await del(w.u, 'THREAD', w.t2), 'DELETED');
      const run = await runOf(w.u, 'THREAD', w.t2);
      for (let pass = 0; pass < 4; pass += 1) {
        const [r] = await rows('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run.id]);
        if (r.run_state === 'ERASED' || r.outcome === 'ALREADY_FINISHED') break;
      }
      assert.equal((await runOf(w.u, 'THREAD', w.t2)).state, 'ERASED');
      assert.equal(await pendingRow(p.pendingId), undefined, 'the pending correction naming the topic');
      assert.equal((await one('SELECT count(*)::int n FROM cognition_private.understanding_notes WHERE id = $1', [noteId])).n, 0, 'the note of its act');
    });
  });

  await report.section('N1 notes: the four act kinds of stewardship / operator only, once per act, read, seen once, default-deny', async () => {
    await rolledBack(async () => {
      const w = await world();
      const other = await world();
      const retirement = await operatorRevision(w.u, w.t1, 'RETIREMENT');
      const act = randomUUID();
      assert.equal((await note(w.u, act, retirement, 'RETIREMENT', 'PERSON', w.t1)).id, null, 'a PERSON act has no note');
      assert.equal((await note(w.u, act, retirement, 'NAME', 'OPERATOR', w.t1)).id, null, 'a rename has no note');
      assert.equal((await note(w.u, act, retirement, 'REATTRIBUTION', 'STEWARDSHIP', w.t1)).id, null, 'a re-attribution has no note');
      const e = await errorOf(() => note(w.u, act, retirement, 'RETIREMENT', 'OPERATOR', w.t2));
      assert.match(String(e?.message), /COGNITION_NOTE_NOT_OF_THE_ACT/u, 'a note never describes another act');
      const id = (await note(w.u, act, retirement, 'RETIREMENT', 'OPERATOR', w.t1)).id;
      assert.equal((await note(w.u, act, retirement, 'RETIREMENT', 'OPERATOR', w.t1)).id, id, 'once per act');
      const reinstatement = await operatorRevision(w.u, w.t1, 'REINSTATEMENT', { reinstatesRevisionId: retirement });
      await note(w.u, randomUUID(), reinstatement, 'REINSTATEMENT', 'OPERATOR', w.t1);
      const read = await server('SELECT * FROM public.server_read_understanding_notes_v1($1, 50)', [w.u]);
      assert.deepEqual(read.map((n) => [n.note_kind, n.thread_id, n.seen_at]), [['REINSTATEMENT', w.t1, null], ['RETIREMENT', w.t1, null]]);
      const ack = async (u, n) => (await server('SELECT * FROM public.server_acknowledge_understanding_note_v1($1, $2)', [u, n]))[0].outcome;
      assert.equal(await ack(other.u, id), 'NOT_FOUND', 'another person\'s note');
      assert.equal(await ack(w.u, id), 'SEEN');
      assert.equal(await ack(w.u, id), 'ALREADY_SEEN');
      assert.ok((await one('SELECT seen_at FROM cognition_private.understanding_notes WHERE id = $1', [id])).seen_at);
      const edit = await errorOf(() => q("UPDATE cognition_private.understanding_notes SET note_kind = 'MERGE' WHERE id = $1", [id]));
      assert.match(String(edit?.message), /APPEND_ONLY/u);
      assert.equal((await server('SELECT * FROM public.server_read_understanding_notes_v1($1, 50)', [other.u])).length, 0);
    });
  });

  await report.section('A1 CALL_IT: the person\'s own alias route, default-deny and bounded', async () => {
    await rolledBack(async () => {
      const w = await world();
      const other = await world();
      const alias = async (u, t, text) => (await server('SELECT * FROM public.server_set_person_thread_alias_v1($1, $2, $3)', [u, t, text]))[0];
      assert.deepEqual(await alias(w.u, w.t1, '  رحلة   الصيف '), { outcome: 'APPLIED', thread_id: w.t1 });
      assert.deepEqual((await rows('SELECT alias FROM public.conversation_thread_aliases WHERE thread_id = $1', [w.t1])).map((r) => r.alias), ['رحلة الصيف']);
      assert.equal((await alias(w.u, other.t1, 'x')).outcome, 'NOT_FOUND');
      assert.equal((await alias(w.u, w.t1, 'x'.repeat(61))).outcome, 'INVALID_ALIAS');
      assert.equal((await one("SELECT nullif(current_setting('request.jwt.claims', true), '') c")).c, null, 'the claims are restored');
    });
  });

  await report.section('H1 the heads reader: the person\'s own topics, head and status', async () => {
    await rolledBack(async () => {
      const w = await world();
      const other = await world();
      const heads = async () => server('SELECT * FROM public.server_read_understanding_heads_v1($1, $2)', [w.u, [w.t1, other.t1]]);
      assert.deepEqual((await heads()).map((r) => [r.thread_id, r.head_revision_id, r.status]), [[w.t1, null, 'ACTIVE']]);
      const retirement = await operatorRevision(w.u, w.t1, 'RETIREMENT');
      assert.deepEqual((await heads()).map((r) => [r.head_revision_id, r.status]), [[retirement, 'RETIRED']]);
    });
  });

  // ---------------------------------------------------------------- Stage 3 amendment 4: natural separation (GAP-B1)
  await report.section('G1 natural separation: the one bounded name column - SPLIT only, 1..60 characters, one line, with its source', async () => {
    await rolledBack(async () => {
      const w = await world();
      const split = (extra) => ({ ...sameAs(w), correctionKind: 'SEPARATE', act: { kind: 'SPLIT', fromThreadId: w.t1, subjects: [{ cuId: w.ub.id }] }, ...extra });
      const MALFORMED = { outcome: 'REFUSED', reason_code: 'PENDING_NAME_MALFORMED', pending_id: null };
      assert.deepEqual(await propose(w.u, split({ proposedName: 'ن'.repeat(61), nameSource: 'ANDEEL' })), MALFORMED, '61 characters');
      assert.deepEqual(await propose(w.u, split({ proposedName: '   ', nameSource: 'ANDEEL' })), MALFORMED, 'blank');
      assert.deepEqual(await propose(w.u, split({ proposedName: 'اسم\u0007', nameSource: 'ANDEEL' })), MALFORMED, 'a control character');
      assert.deepEqual(await propose(w.u, split({ proposedName: 7, nameSource: 'ANDEEL' })), MALFORMED, 'not a string');
      assert.deepEqual(await propose(w.u, split({ proposedName: 'اسم' })), MALFORMED, 'a name without its source');
      assert.deepEqual(await propose(w.u, split({ nameSource: 'ANDEEL' })), MALFORMED, 'a source without a name');
      assert.deepEqual(await propose(w.u, split({ proposedName: 'اسم', nameSource: 'SOMEONE' })), MALFORMED, 'an unknown source');
      assert.deepEqual(await propose(w.u, sameAs(w, { proposedName: 'اسم', nameSource: 'ANDEEL' })), MALFORMED, 'a name on a MERGE');
      assert.equal((await one('SELECT count(*)::int n FROM cognition_private.pending_corrections WHERE user_id = $1', [w.u])).n, 0, 'nothing was written');
      // 60 characters, whitespace collapsed; the read releases it (the reply names both matters).
      const ok = split({ proposedName: `  ${'ن'.repeat(30)}   ${'م'.repeat(29)} `, nameSource: 'ANDEEL' });
      assert.equal((await propose(w.u, ok)).outcome, 'PROPOSED');
      const [held] = await readPending(w.u, w.s);
      assert.deepEqual([held.proposed_name, held.name_source], [`${'ن'.repeat(30)} ${'م'.repeat(29)}`, 'ANDEEL']);
      assert.equal([...held.proposed_name].length, 60);
      // The table's check is the last word, whoever writes (the owner, around the functions).
      const SPLIT_ACT = JSON.stringify({ kind: 'SPLIT', fromThreadId: w.t1 });
      const MERGE_ACT = JSON.stringify({ kind: 'MERGE', threadId: w.t1, intoThreadId: w.t2 });
      for (const [label, kind, act, name, source] of [['61 characters', 'SPLIT', SPLIT_ACT, 'x'.repeat(61), 'ANDEEL'], ['a name on a MERGE', 'MERGE', MERGE_ACT, 'x', 'ANDEEL'],
        ['a name without its source', 'SPLIT', SPLIT_ACT, 'x', null], ['a source without a name', 'SPLIT', SPLIT_ACT, null, 'PERSON'],
        ['an unknown source', 'SPLIT', SPLIT_ACT, 'x', 'SOMEONE'], ['untrimmed', 'SPLIT', SPLIT_ACT, ' x', 'ANDEEL'], ['two lines', 'SPLIT', SPLIT_ACT, 'x\ny', 'ANDEEL']]) {
        // A fresh conversation per probe (one open correction per conversation).
        const s2 = await newSession(w.u);
        const e = await errorOf(() => q(`INSERT INTO cognition_private.pending_corrections (id, user_id, session_id, source_cu_id, correction_kind, certainty, act,
            act_kind, thread_ids, subject_cu_ids, proposed_name, name_source)
          VALUES (gen_random_uuid(), $1, $2, $3, $4, 'EXPLICIT', $5::jsonb, $6, ARRAY[$7::uuid], '{}', $8, $9)`,
        [w.u, s2, w.ub.id, kind === 'SPLIT' ? 'SEPARATE' : 'SAME_AS', act, kind, w.t1, name, source]));
        assert.equal(e?.code, '23514', `${label}: ${e?.message}`);
      }
      // A closed row never keeps a name (the check), and an open one's name is never edited outside the functions (the guard).
      // (As the closing function itself, which the guard lets close the row: the check still refuses a close that keeps the name.)
      await q("SELECT set_config('cognition.person_correction_definer', txid_current()::text, true)");
      const closed = await errorOf(() => q("UPDATE cognition_private.pending_corrections SET state = 'DECLINED', resolved_at = now() WHERE id = $1", [ok.pendingId]));
      await q("SELECT set_config('cognition.person_correction_definer', '', true)");
      assert.equal(closed?.code, '23514', String(closed?.message));
      const edited = await errorOf(() => q("UPDATE cognition_private.pending_corrections SET proposed_name = 'غيره' WHERE id = $1", [ok.pendingId]));
      assert.match(String(edited?.message), /COGNITION_PERSON_CORRECTION_RECORD_IS_APPEND_ONLY/u);
    });
  });

  await report.section('G2 natural separation: the proposed name is NULL once the correction closes, whatever the outcome', async () => {
    await rolledBack(async () => {
      const outcomes = [];
      // CONFIRMED (a bare "yes" applies it).
      const c = await separationWorld();
      const confirmed = await heldSeparation(c, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      assert.deepEqual(await resolve(c.u, confirmed.p.pendingId, 'CONFIRM', confirmed.answer.id), { outcome: 'CONFIRMED', state: 'CONFIRMED', reason_code: 'APPLIED' });
      outcomes.push(await nameColumns(confirmed.p.pendingId));
      // DECLINED.
      const d = await separationWorld();
      const declined = await heldSeparation(d, { name: 'موضوع جانبي', nameSource: 'PERSON' });
      assert.equal((await resolve(d.u, declined.p.pendingId, 'DECLINE', declined.answer.id)).outcome, 'DECLINED');
      outcomes.push(await nameColumns(declined.p.pendingId));
      // EXPIRED: the person moved on; the episode's silence (read); the sweep; superseded by a newer correction.
      const e = await separationWorld();
      const ignored = await heldSeparation(e, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      assert.equal((await resolve(e.u, ignored.p.pendingId, 'IGNORE', ignored.answer.id)).reason_code, 'PERSON_MOVED_ON');
      outcomes.push(await nameColumns(ignored.p.pendingId));
      const silent = await heldSeparation(e, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      await replica(() => q("UPDATE cognition_private.pending_corrections SET last_activity_at = last_activity_at - interval '6 minutes' WHERE id = $1", [silent.p.pendingId]));
      assert.equal((await readPending(e.u, e.s)).length, 0);
      outcomes.push(await nameColumns(silent.p.pendingId));
      const swept = await heldSeparation(e, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      await replica(() => q("UPDATE cognition_private.pending_corrections SET last_activity_at = last_activity_at - interval '6 minutes' WHERE id = $1", [swept.p.pendingId]));
      assert.equal((await server('SELECT * FROM public.server_expire_pending_corrections_v1($1)', [e.u]))[0].expired, 1);
      outcomes.push(await nameColumns(swept.p.pendingId));
      const older = await heldSeparation(e, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      assert.equal((await propose(e.u, { ...sameAs({ s: e.s, ub: e.x[3], t1: e.A.id, t2: e.B.id }) })).outcome, 'PROPOSED');
      outcomes.push(await nameColumns(older.p.pendingId));
      // REFUSED (the act writer refuses: the source topic left the world before the answer).
      const r = await separationWorld();
      const refused = await heldSeparation(r, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      await operatorRevision(r.u, r.B.id, 'RETIREMENT');
      assert.equal((await resolve(r.u, refused.p.pendingId, 'CONFIRM', refused.answer.id)).outcome, 'REFUSED');
      outcomes.push(await nameColumns(refused.p.pendingId));
      // NOT_NOW (a fence: INTERPRETATION is HELD), closed EXPIRED.
      const h = await separationWorld({ STEWARDSHIP: 'ACTIVE', INTERPRETATION: 'HELD' });
      const fenced = await heldSeparation(h, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      assert.equal((await resolve(h.u, fenced.p.pendingId, 'CONFIRM', fenced.answer.id)).outcome, 'NOT_NOW');
      outcomes.push(await nameColumns(fenced.p.pendingId));
      assert.deepEqual(outcomes, [['CONFIRMED', null, null], ['DECLINED', null, null], ['EXPIRED', null, null], ['EXPIRED', null, null],
        ['EXPIRED', null, null], ['EXPIRED', null, null], ['REFUSED', null, null], ['EXPIRED', null, null]]);
      assert.equal((await one("SELECT count(*)::int n FROM cognition_private.pending_corrections WHERE state <> 'PENDING' AND (proposed_name IS NOT NULL OR name_source IS NOT NULL)")).n, 0);
    });
  });

  await report.section('G3 natural separation: a bare "yes" completes it - with the proposed name, or unnamed; the person\'s own name replaces ANDEEL\'s; still unclear is declined', async () => {
    await rolledBack(async () => {
      const splitOf = async (actId) => { const revs = await actRevisions(actId); return { revs, topic: revs.find((x) => x.kind === 'SPLIT')?.thread }; };
      // A bare "yes" with ANDEEL's proposed name: the act carries it, refinable (SPLIT_NAME_PROPOSED).
      const a = await separationWorld();
      const proposed = await heldSeparation(a, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      assert.deepEqual(await resolve(a.u, proposed.p.pendingId, 'CONFIRM', proposed.answer.id), { outcome: 'CONFIRMED', state: 'CONFIRMED', reason_code: 'APPLIED' });
      const ap = await splitOf(proposed.p.pendingId);
      assert.ok(ap.topic, JSON.stringify(ap.revs));
      assert.deepEqual(ap.revs.filter((x) => x.kind === 'NAME').map((x) => [x.reason, x.author]), [['SPLIT_NAME_PROPOSED', 'PERSON']]);
      assert.equal(await nameAt(a.u, ap.topic), 'موضوع جانبي');
      assert.deepEqual([await topicOfUnit(a.x[3].id), await topicOfUnit(a.x[2].id)], [ap.topic, a.B.id], 'the matter left; the source kept the rest');
      // The person's own name, held: theirs (SPLIT_NAME).
      const b = await separationWorld();
      const given = await heldSeparation(b, { name: 'موضوع جانبي', nameSource: 'PERSON' });
      assert.equal((await resolve(b.u, given.p.pendingId, 'CONFIRM', given.answer.id)).outcome, 'CONFIRMED');
      assert.deepEqual((await splitOf(given.p.pendingId)).revs.filter((x) => x.kind === 'NAME').map((x) => x.reason), ['SPLIT_NAME']);
      // Clear units, no grounded name: a bare "yes" establishes it unnamed - no NAME revision, no invented name.
      const c = await separationWorld();
      const unnamed = await heldSeparation(c);
      assert.deepEqual(await resolve(c.u, unnamed.p.pendingId, 'CONFIRM', unnamed.answer.id), { outcome: 'CONFIRMED', state: 'CONFIRMED', reason_code: 'APPLIED' });
      const cu = await splitOf(unnamed.p.pendingId);
      assert.ok(cu.topic, JSON.stringify(cu.revs));
      assert.deepEqual(cu.revs.filter((x) => x.kind === 'NAME'), [], 'no NAME revision');
      assert.equal(await nameAt(c.u, cu.topic), null, 'unnamed');
      assert.equal(await topicOfUnit(c.x[3].id), cu.topic);
      // A name the person gives in the answer replaces ANDEEL's (nameSource PERSON).
      const d = await separationWorld();
      const override = await heldSeparation(d, { name: 'اسم مقترح', nameSource: 'ANDEEL' });
      assert.equal((await resolve(d.u, override.p.pendingId, 'CONFIRM', override.answer.id, { name: '  شغل   البيت ' })).outcome, 'CONFIRMED');
      const dn = await splitOf(override.p.pendingId);
      assert.deepEqual(dn.revs.filter((x) => x.kind === 'NAME').map((x) => x.reason), ['SPLIT_NAME']);
      assert.equal(await nameAt(d.u, dn.topic), 'شغل البيت');
      // Units unclear when held: the answer supplies them ...
      const e = await separationWorld();
      const clarified = await heldSeparation(e, { subjects: null });
      assert.deepEqual((await readPending(e.u, e.s))[0].subject_cu_ids, []);
      assert.equal((await resolve(e.u, clarified.p.pendingId, 'CONFIRM', clarified.answer.id, { subjects: [{ cuId: e.x[3].id }] })).outcome, 'CONFIRMED');
      assert.equal(await topicOfUnit(e.x[3].id), (await splitOf(clarified.p.pendingId)).topic);
      // ... or, still unclear after the one clarification (a name alone does not make the units clear), it is declined.
      const f = await separationWorld();
      const unclear = await heldSeparation(f, { subjects: null });
      assert.deepEqual(await resolve(f.u, unclear.p.pendingId, 'CONFIRM', unclear.answer.id, { name: 'شيء' }),
        { outcome: 'DECLINED', state: 'DECLINED', reason_code: 'PENDING_SPLIT_UNCLEAR' });
      assert.deepEqual(await actRevisions(unclear.p.pendingId), [], 'nothing guessed, nothing written');
      // Default-deny: a unit of another person in the answer is no answer (nothing changes).
      const g = await separationWorld();
      const other = await separationWorld();
      const foreign = await heldSeparation(g, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      assert.deepEqual(await resolve(g.u, foreign.p.pendingId, 'CONFIRM', foreign.answer.id, { subjects: [{ cuId: other.x[3].id }] }),
        { outcome: 'NOT_FOUND', state: null, reason_code: null });
      assert.deepEqual(await nameColumns(foreign.p.pendingId), ['PENDING', 'موضوع جانبي', 'ANDEEL']);
      // Only `name` and `subjects` complete a SPLIT, each bounded.
      for (const completion of [{ statement: 'x' }, { nameSource: 'PERSON' }, { name: 'x'.repeat(61) }, { name: 3 }, { subjects: [] }, { subjects: [{ focusId: randomUUID() }] }]) {
        const err = await errorOf(() => resolve(g.u, foreign.p.pendingId, 'CONFIRM', foreign.answer.id, completion));
        assert.equal(err?.code, '22023', JSON.stringify(completion));
      }
    });
  });

  await report.section('G4 natural separation: a held proposed name leaves on every erasure path (conversation, withdrawal, topic, account; silence nulls it)', async () => {
    const heldNames = (u) => one('SELECT count(*)::int n FROM cognition_private.pending_corrections WHERE user_id = $1 AND proposed_name IS NOT NULL', [u]);
    await rolledBack(async () => {
      const w = await separationWorld();
      const { p } = await heldSeparation(w, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      assert.equal(await del(w.u, 'SESSION', w.s), 'DELETED');
      assert.equal(await pendingRow(p.pendingId), undefined, 'the conversation\'s deletion');
    });
    await rolledBack(async () => {
      const w = await separationWorld();
      const { p } = await heldSeparation(w, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      assert.equal((await server('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [w.u, randomUUID()]))[0].outcome, 'WITHDRAWN');
      assert.equal(await pendingRow(p.pendingId), undefined, 'the consent withdrawal');
    });
    await rolledBack(async () => {
      const w = await separationWorld();
      const { p } = await heldSeparation(w, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      assert.equal(await del(w.u, 'THREAD', w.B.id), 'DELETED');
      const run = await runOf(w.u, 'THREAD', w.B.id);
      for (let pass = 0; pass < 4; pass += 1) {
        const [r] = await rows('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run.id]);
        if (r.run_state === 'ERASED' || r.outcome === 'ALREADY_FINISHED') break;
      }
      assert.equal((await runOf(w.u, 'THREAD', w.B.id)).state, 'ERASED');
      assert.equal(await pendingRow(p.pendingId), undefined, 'the topic\'s governed erasure');
    });
    await rolledBack(async () => {
      const w = await separationWorld();
      const { p } = await heldSeparation(w, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      const [deletion] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
          VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [w.u]);
      assert.equal((await server('SELECT public.server_erase_account_v1($1) AS outcome', [deletion.id]))[0].outcome, 'ERASED');
      assert.equal(await pendingRow(p.pendingId), undefined, 'the account\'s erasure (ACCOUNT_CASCADE)');
      assert.equal((await heldNames(w.u)).n, 0);
    });
    await rolledBack(async () => {
      const w = await separationWorld();
      const { p } = await heldSeparation(w, { name: 'موضوع جانبي', nameSource: 'ANDEEL' });
      await replica(() => q("UPDATE cognition_private.pending_corrections SET last_activity_at = last_activity_at - interval '6 minutes' WHERE id = $1", [p.pendingId]));
      assert.equal((await server('SELECT * FROM public.server_expire_pending_corrections_v1($1)', [w.u]))[0].expired, 1);
      assert.deepEqual(await nameColumns(p.pendingId), ['EXPIRED', null, null], 'the episode\'s silence keeps a content-free row only');
      assert.equal((await heldNames(w.u)).n, 0);
    });
  });

  // ------------------------------------------------------------------------------------------------------------------
  // D1 WORLD CORRECTION CONTROLS (lane D, Stage 3 contract §7 amendment 4; 0282 section 13): the topic parts read.
  // ------------------------------------------------------------------------------------------------------------------
  await report.section('D1 the topic parts read (amendment 4): gates, shape, bounds, another person nothing, a moved / merged / retired topic', async () => {
    const PARTS = 'public.server_read_topic_parts_v1(uuid,uuid)';
    const parts = async (u, t) => server('SELECT * FROM public.server_read_topic_parts_v1($1, $2)', [u, t]);
    /** The unit is attributed to `thread` now (an analysed result, written around the triggers like the topics above). */
    const attribute = (u, unit, thread) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id,
        session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
        VALUES ($1, gen_random_uuid(), $2, $3, $4, 'ATTEND_EXISTING', (SELECT grounding_emerging_focus_id FROM public.conversation_threads WHERE id = $5),
          $5, ARRAY[]::uuid[], 2)`, [unit.id, u, unit.s, unit.sp, thread]));
    const say = (unit, text) => replica(() => q('UPDATE public.conversation_units SET committed_text = $2, source_span_end = char_length($2) WHERE id = $1', [unit.id, text]));
    const act = async (u, body) => (await server('SELECT * FROM public.server_record_understanding_act_v1($1, $2::jsonb)',
      [u, JSON.stringify({ actId: randomUUID(), author: 'PERSON', reasonCode: 'VERIFY_0282', ...body })]))[0];
    const head = async (t) => (await one('SELECT cognition_private.revision_head_v1($1) h', [t])).h;
    /** A world whose t1 holds the person's ua, uc, ud and ANDEEL's qa; t2 holds ub. */
    async function partsWorld(modes = ACTIVE) {
      const w = await world(modes);
      const [uc, ud] = await units(w.u, w.s, ['USER', 'USER']);
      for (const unit of [w.ua, w.qa, uc, ud]) await attribute(w.u, unit, w.t1);
      await attribute(w.u, w.ub, w.t2);
      await say(w.ua, 'نص اصطناعي أول');
      await say(uc, 'ب'.repeat(130));
      return { ...w, uc, ud };
    }

    // The catalogue: service_role only; STABLE SECURITY DEFINER of postgres, empty search_path.
    const p = await one(`SELECT has_function_privilege('service_role', $1, 'EXECUTE') s, has_function_privilege('authenticated', $1, 'EXECUTE') au,
        has_function_privilege('anon', $1, 'EXECUTE') an, pg_get_userbyid(proowner) owner, prosecdef d, provolatile v, proconfig c FROM pg_proc WHERE oid = $1::regprocedure`, [PARTS]);
    assert.deepEqual(p, { s: true, au: false, an: false, owner: 'postgres', d: true, v: 's', c: ['search_path=""'] });

    await rolledBack(async () => {
      const w = await partsWorld();
      const other = await partsWorld();
      // SHAPE: the person's own units of the topic, ids and their existing text only, oldest first; ANDEEL's unit is no part.
      const read = await parts(w.u, w.t1);
      assert.deepEqual(read.map((r) => Object.keys(r).sort()), [0, 1, 2].map(() => ['clipped', 'cu_id', 'part_text']));
      assert.deepEqual(read.map((r) => r.cu_id), [w.ua.id, w.uc.id, w.ud.id]);
      assert.deepEqual(read.map((r) => [r.part_text, r.clipped]), [['نص اصطناعي أول', false], ['ب'.repeat(120), true], ['x', false]]);
      assert.deepEqual((await parts(w.u, w.t2)).map((r) => r.cu_id), [w.ub.id]);
      // ANOTHER PERSON: nothing, either way (one answer: no existence oracle).
      assert.deepEqual(await parts(other.u, w.t1), []);
      assert.deepEqual(await parts(w.u, other.t1), []);
      assert.deepEqual(await parts(w.u, randomUUID()), []);
      assert.ok(await errorOf(() => parts(w.u, null)), 'a missing topic is an invalid request');
      // A MOVE (the person's act) takes a part to the other topic: the read follows the current attribution.
      const moved = await act(w.u, { kind: 'MOVE', subjects: [{ cuId: w.ud.id }], toThreadId: w.t2, basis: { [w.t2]: await head(w.t2) } });
      assert.equal(moved.outcome, 'APPLIED', JSON.stringify(moved));
      assert.deepEqual((await parts(w.u, w.t1)).map((r) => r.cu_id), [w.ua.id, w.uc.id]);
      assert.deepEqual((await parts(w.u, w.t2)).map((r) => r.cu_id), [w.ub.id, w.ud.id]);
      // MERGED: the absorbed topic has no parts; the survivor holds them all (its members were re-attributed by the merge).
      const merged = await act(w.u, { kind: 'MERGE', threadId: w.t1, intoThreadId: w.t2, basis: { [w.t1]: await head(w.t1), [w.t2]: await head(w.t2) } });
      assert.equal(merged.outcome, 'APPLIED', JSON.stringify(merged));
      assert.deepEqual(await parts(w.u, w.t1), []);
      assert.deepEqual((await parts(w.u, w.t2)).map((r) => r.cu_id).sort(), [w.ua.id, w.ub.id, w.uc.id, w.ud.id].sort());
      // RETIRED: nothing.
      await operatorRevision(other.u, other.t1, 'RETIREMENT');
      assert.deepEqual(await parts(other.u, other.t1), []);
      assert.equal((await parts(other.u, other.t2)).length, 1, 'the other topic keeps its part');
    });

    await rolledBack(async () => {
      // THE GATES: LEGACY and HELD nothing; SHADOW reads; knowledge not usable (a withdrawal) nothing.
      for (const [modes, want] of [[{}, 0], [{ STEWARDSHIP: 'HELD' }, 0], [{ STEWARDSHIP: 'SHADOW' }, 3], [ACTIVE, 3]]) {
        const w = await partsWorld(modes);
        assert.equal((await parts(w.u, w.t1)).length, want, JSON.stringify(modes));
      }
      const w = await partsWorld();
      const [answer] = await server('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [w.u, randomUUID()]);
      assert.equal(answer.outcome, 'WITHDRAWN');
      assert.deepEqual(await parts(w.u, w.t1), []);
    });

    await rolledBack(async () => {
      // BARRED: a deleted conversation's units are no part (and its topic, barred, has none).
      const w = await partsWorld();
      const s2 = await newSession(w.u);
      const [elsewhere] = await units(w.u, s2, ['USER']);
      await attribute(w.u, elsewhere, w.t1);
      assert.equal((await parts(w.u, w.t1)).length, 4);
      assert.equal(await del(w.u, 'SESSION', s2), 'DELETED');
      assert.deepEqual((await parts(w.u, w.t1)).map((r) => r.cu_id), [w.ua.id, w.uc.id, w.ud.id]);
      assert.equal(await del(w.u, 'THREAD', w.t2), 'DELETED');
      assert.deepEqual(await parts(w.u, w.t2), []);
    });

    await rolledBack(async () => {
      // BOUNDS: the newest 64 parts, oldest first.
      const w = await world();
      const many = await units(w.u, w.s, Array.from({ length: 70 }, () => 'USER'));
      for (const unit of many) await attribute(w.u, unit, w.t1);
      const read = await parts(w.u, w.t1);
      assert.equal(read.length, 64);
      assert.deepEqual(read.map((r) => r.cu_id), many.slice(6).map((unit) => unit.id));
    });
  });

  const summary = report.print();
  if (!actWriter) {
    console.log('0282 PENDING-0281: X1, X3, X4 (a confirmed correction through the act writer) need 0281: run again on 0001 ... 0282.');
  }
  await a.end();
  if (summary.failed > 0) {
    console.error(`verify-migration-0282 FAILED: ${summary.failed} of ${summary.total}`);
    process.exitCode = 1;
  } else {
    console.log(`verify-migration-0282: every check passed (${summary.total})${actWriter ? '' : ' - PENDING-0281 items not run'}`);
  }
}

main().catch(async (error) => {
  console.error('verify-migration-0282 FAILED');
  console.error(error);
  await a.end().catch(() => undefined);
  process.exitCode = 1;
});
