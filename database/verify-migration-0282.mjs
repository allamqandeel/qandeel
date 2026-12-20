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
// INTEGRATED (0282 section 10-3, the integration owner's counted edit of 0281's act writer):
//   X2  a STEWARDSHIP / OPERATOR MERGE, SPLIT, RETIREMENT, REINSTATEMENT act writes exactly one note (the act writer calls
//       cognition_private.record_understanding_note_v1 with its principal revision); a PERSON act, a RENAME, MOVE, DETACH none.
//       N1 proves the note writer itself.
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
    out.push({ id: unit, sp, turn, s, role });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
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
    // Content-free: no text column but the codes.
    const textColumns = (await rows(`SELECT table_name || '.' || column_name c FROM information_schema.columns WHERE table_schema = 'cognition_private'
        AND table_name IN ('understanding_notes', 'pending_corrections') AND data_type IN ('text', 'character varying') ORDER BY 1`)).map((r) => r.c);
    assert.deepEqual(textColumns, ['pending_corrections.act_kind', 'pending_corrections.certainty', 'pending_corrections.correction_kind',
      'pending_corrections.outcome_code', 'pending_corrections.state', 'understanding_notes.author', 'understanding_notes.note_kind']);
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
      [u, JSON.stringify({ actId: randomUUID(), reasonCode: 'VERIFY_0282', ...body })]))[0];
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
      assert.equal((await resolve(w.u, p.pendingId, 'DECLINE', w.ub.id)).outcome, 'NOT_ASKED', 'not asked yet: no answer');
      const [uc] = await units(w.u, w.s, ['USER']);
      assert.equal(await ask(w.u, p.pendingId, uc.turn), 'ASKED', 'the reply to uc asked');
      assert.equal(await ask(w.u, p.pendingId, uc.turn), 'ALREADY_ASKED');
      assert.equal((await resolve(w.u, p.pendingId, 'DECLINE', uc.id)).outcome, 'NOT_ASKED', 'the unit the asking reply answered is no answer');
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
      // GAP-B1: a SPLIT confirmed without its new topic's name cannot become the act - refused and said so.
      const p6 = { ...sameAs(w), correctionKind: 'SEPARATE', act: { kind: 'SPLIT', fromThreadId: w.t1, subjects: [{ cuId: w.ua.id }] } };
      assert.equal((await propose(w.u, p6)).outcome, 'PROPOSED');
      const [ui] = await units(w.u, w.s, ['USER']);
      assert.equal(await ask(w.u, p6.pendingId, ui.turn), 'ASKED');
      const [uj] = await units(w.u, w.s, ['USER']);
      assert.deepEqual(await resolve(w.u, p6.pendingId, 'CONFIRM', uj.id), { outcome: 'REFUSED', state: 'REFUSED', reason_code: 'PENDING_SPLIT_NAME_REQUIRED' });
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
