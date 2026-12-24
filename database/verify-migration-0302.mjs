// Real-PostgreSQL verifier for migration 0302 (ISR-01 ARC 2 / Stage 5): what was heard uncertainly is told word by word and refuses nothing.
// Synthetic data only.
//   C0  catalogue: default-deny; the server's own preview only
//   W1  the words themselves: a unit of a reflection, a text about to be read, the message being answered - a Voice Note and a call alike;
//       none of a written message, of another person, or of withheld words
//   L1  every band learns, corrects, ends and names a person; the provenance and the score stay; a forget or a typed confirmation by voice is still refused
//   U1  what a voice message put right is right at once, whatever its band
//   B1  what ended and is true again is a current fact beside its history; what still holds is not stored twice
//   P1  the previous path keeps its own voice rules
//   N1  NEGATIVE CONTROL: the write as it was refuses the LOW band, and L1 sees it
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, activate, call, continuity, count, erase, fact, half, newSession, one, person, q, replica, rows, section, server, statusOf, turn, unifiedPerson } from './unified-verifier-support.mjs';
import { claim, command, complete, only, read, record, said } from './reflection-verifier-support.mjs';

const WORDS = 'عايز أصحح حاجة ببعت تلات آلاف ونص';
const DOUBTFUL = ['ونص'];
/** The hearing map of a text: every word at its place, the doubtful ones below the threshold. */
async function heard(u, s, turnId, text, doubtful, { recording = null } = {}) {
  let at = 0;
  const w = text.split(' ').map((word) => { const start = at; at += word.length + 1; return { start, end: start + word.length, c: doubtful.includes(word) ? 0.6 : 0.95 }; });
  await replica(() => q(`INSERT INTO cognition_private.heard_word_maps (user_id, session_id, source_kind, recording_id, turn_id, text_sha256, text_length, threshold_high, word_starts, word_ends, word_confidences, word_high_impact)
    VALUES ($1, $2, $3, $4, $5, $6, $7, 0.85, $8::integer[], $9::integer[], $10::double precision[], $11::boolean[])`,
  [u, s, recording ? 'VOICE_NOTE' : 'LIVE_CALL_TURN', recording, recording ? null : turnId, createHash('sha256').update(text, 'utf8').digest(), [...text].length,
    w.map((x) => x.start), w.map((x) => x.end), w.map((x) => x.c), w.map(() => false)]));
}
/** The voice source of a written fixture turn. */
const voice = (u, s, t, band, modality = 'LIVE_CALL_SPEECH') => replica(() => q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band, recording_id, anchor_start_ms, anchor_end_ms)
  VALUES ($1, $2, $3, 'USER', $4, 'MACHINE_ASR', $5, $6, 0, 1000)`, [t, u, s, modality, band, randomUUID()]));
const summarise = (t) => replica(async () => {
  await q("UPDATE public.conversation_units SET source_modality = 'LIVE_CALL_SPEECH' WHERE source_turn_id = $1 AND source_role = 'USER'", [t]);
  await q('SELECT cognition_private.summarise_unit_hearing_v1(u, cognition_private.heard_map_for_turn_v1(u.source_turn_id)) FROM public.conversation_units u WHERE u.source_turn_id = $1', [t]);
});
const preview = async (u, t, start, end) => (await server('SELECT * FROM public.server_preview_heard_unsurely_v1($1, $2::jsonb)', [u, JSON.stringify([{ ref: 'S1', turnId: t, spanStart: start, spanEnd: end }])]));
const memoryRow = (id) => one(`SELECT m.status, m.source, m.confidence::text, p.ended_at IS NOT NULL AS ended, l.person_name AS name FROM public.memories m
  LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id WHERE m.id = $1`, [id]);

async function spoken(band, doubtful = DOUBTFUL) {
  const u = await unifiedPerson();
  await only(u);
  const s = await newSession(u);
  const old = [fact(), fact()];
  const t0 = await said(u, s, 'كلام مكتوب', 900);
  const c0 = await claim();
  assert.equal(await complete(c0, { learned: [{ turnId: t0, command: command(old) }] }), 'COMPLETED');
  const t = await said(u, s, WORDS, 700);
  await voice(u, s, t, band);
  await heard(u, s, t, WORDS, doubtful);
  await summarise(t);
  return { u, s, t, old, c: await claim() };
}
/** One stretch said by voice: a new fact about somebody else, a correction and an ending. */
async function learns(band) {
  const x = await spoken(band);
  const [other, right] = [fact(), { ...fact(), old: x.old[0].id }];
  const learned = { ...command([other], { correct: [right] }), p_subjects: ['OTHER'], p_person_names: ['ونص'], p_person_relations: [null], p_ended_memory_ids: [x.old[1].id] };
  assert.equal(await complete(x.c, { learned: [{ turnId: x.t, command: learned }] }), 'COMPLETED');
  const score = { HIGH: '0.9', MEDIUM: '0.75', LOW: '0.6' }[band];
  assert.deepEqual({ ...await memoryRow(other.id) }, { status: 'ACTIVE', source: 'MACHINE_ASR', confidence: score, ended: false, name: 'ونص' }, `${band}: somebody else's fact, named`);
  assert.deepEqual([await statusOf(x.old[0].id), { ...await memoryRow(right.id) }], ['SUPERSEDED', { status: 'ACTIVE', source: 'MACHINE_ASR', confidence: score, ended: false, name: null }], `${band}: the correction`);
  assert.equal((await memoryRow(x.old[1].id)).ended, true, `${band}: the ending`);
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.deepEqual({ ...await one(`SELECT has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS person, has_function_privilege('service_role', p.oid, 'EXECUTE') AS server
      FROM pg_proc p WHERE p.proname = 'server_preview_heard_unsurely_v1'`) }, { anon: false, person: false, server: true });
  });
  await section(report, 'W1 the words are told', async () => {
    const x = await spoken('HIGH');
    const units = x.c.units.filter((e) => e.turnId === x.t);
    assert.deepEqual([units[0].heardUnsurely, 'hearingDoubtful' in units[0], x.c.before.every((e) => e.heardUnsurely.length === 0)], [DOUBTFUL, false, true], 'a call unit; a written one has none');
    assert.deepEqual((await preview(x.u, x.t, 0, [...WORDS].length)).map((r) => [r.ref, r.words]), [['S1', DOUBTFUL]]);
    assert.deepEqual(await preview(x.u, x.t, 0, 9), [], 'a part heard clearly has none');
    assert.deepEqual(await preview(await unifiedPerson(), x.t, 0, 9), [], 'never another person\'s');
    assert.deepEqual((await continuity(x.u, x.s)).heardUnsurely, DOUBTFUL, 'the message being answered');
    await turn(x.u, x.s, { content: 'رد مكتوب' });
    assert.equal('heardUnsurely' in await continuity(x.u, x.s), false, 'a written message has nothing to tell');
    // a Voice Note's map stands with its recording
    const [s, recording] = [await newSession(x.u), randomUUID()];
    const note = await turn(x.u, s, { content: WORDS });
    await replica(() => q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band, recording_id, anchor_start_ms, anchor_end_ms)
      VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [note, x.u, s, recording]));
    await heard(x.u, s, note, WORDS, DOUBTFUL, { recording });
    const told = async () => [(await preview(x.u, note, 0, [...WORDS].length)).map((r) => r.words), (await continuity(x.u, s)).heardUnsurely ?? null];
    assert.deepEqual(await told(), [[DOUBTFUL], DOUBTFUL], 'a Voice Note is told as a call is');
    const args = (await one("SELECT pg_get_function_arguments('cognition_private.heard_recording_gone_v1(uuid)'::regprocedure) AS d")).d;
    await q('BEGIN');
    await q(`CREATE OR REPLACE FUNCTION cognition_private.heard_recording_gone_v1(${args}) RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS 'SELECT true'`);
    const gone = await told();
    await q('ROLLBACK');
    assert.deepEqual(gone, [[], null], 'nothing of a recording that is gone');
    // withheld words are never given
    await q('BEGIN');
    await q(`CREATE OR REPLACE FUNCTION cognition_private.unit_withheld_v1(p_user_id uuid, p_unit_id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS 'SELECT true'`);
    const withheld = (await one('SELECT cognition_private.reflection_units_v1($1, ARRAY[$2::uuid]) AS u', [x.u, x.t])).u;
    await q('ROLLBACK');
    assert.deepEqual([withheld[0].heardUnsurely, JSON.stringify(withheld).includes('ونص')], [[], false]);
  });
  await section(report, 'L1 every band learns, corrects, ends and names', async () => { for (const band of ['HIGH', 'MEDIUM', 'LOW']) await learns(band); });
  await section(report, 'L2 a voice message never forgets by itself and is no typed confirmation', async () => {
    const x = await spoken('HIGH');
    await assert.rejects(complete(x.c, { learned: [{ turnId: x.t, command: { ...command([]), p_confirmed_memory_ids: [x.old[0].id] } }] }), /INVALID_UNDERSTANDING_CAPTURE/u);
    assert.equal(await complete(x.c, { learned: [{ turnId: x.t, command: { ...command([]), p_forget_memory_ids: [x.old[0].id] } }] }), 'COMPLETED');
    assert.equal(await statusOf(x.old[0].id), 'ACTIVE', 'a forget is never a reflection\'s to make');
  });
  await section(report, 'U1 put right at once, whatever the band', async () => {
    const u = await unifiedPerson();
    await only(u);
    const s = await newSession(u);
    const f = [fact(), fact(), fact()];
    const t0 = await said(u, s, 'كلام', 900);
    assert.equal(await complete(await claim(), { learned: [{ turnId: t0, command: command(f) }] }), 'COMPLETED');
    const line = await call(u, s);
    for (const [i, band] of ['HIGH', 'MEDIUM', 'LOW'].entries()) {
      const t = await half(u, s, line, i, WORDS, band);
      await q("UPDATE public.conversation_turns SET status = 'COMPLETED', completed_at = clock_timestamp() WHERE id = $1", [t]);
      await server('SELECT public.server_read_begin_v1($1, $2::uuid[])', [u, [t]]);
      await record(u, s, t);
      const newId = randomUUID();
      assert.equal((await server('SELECT public.server_apply_read_updates_v1($1, $2, $3::jsonb) AS r', [u, t, JSON.stringify({ corrected: [{ memoryId: f[i].id, newId, statement: `الحقيقة الصحيحة ${i}.`, temporal: 'CURRENT', terms: ['اصطناعي'], alsoIds: [] }], ended: [] })]))[0].r, 'APPLIED', band);
      assert.deepEqual([await statusOf(f[i].id), await statusOf(newId)], ['SUPERSEDED', 'ACTIVE'], band);
    }
  });
  await section(report, 'B1 what came back', async () => {
    const u = await unifiedPerson();
    await only(u);
    const s = await newSession(u);
    const [f, still] = [fact(), fact()];
    await said(u, s, 'بمشي كل يوم', 900).then(async (t) => assert.equal(await complete(await claim(), { learned: [{ turnId: t, command: command([f, still]) }] }), 'COMPLETED'));
    await said(u, s, 'بطلت', 800).then(async (t) => assert.equal(await complete(await claim(), { learned: [{ turnId: t, command: { ...command([]), p_ended_memory_ids: [f.id] } }] }), 'COMPLETED'));
    const [again, twice] = [{ id: randomUUID(), content: f.content }, { id: randomUUID(), content: still.content }];
    await said(u, s, 'رجعت أمشي', 700).then(async (t) => assert.equal(await complete(await claim(), { learned: [{ turnId: t, command: command([again, twice]) }] }), 'COMPLETED'));
    assert.deepEqual([(await memoryRow(f.id)).ended, (await memoryRow(again.id)).ended, await memoryRow(twice.id)], [true, false, undefined], 'history stays, what holds now is known, nothing twice');
  });
  await section(report, 'P1 the previous path keeps its own voice rules', async () => {
    const old = await person();
    await activate(old);
    const names = (await rows(`SELECT p.proname AS n FROM pg_proc p WHERE p.proname IN ('complete_post_response_personal_capture_write_v8', 'complete_post_response_personal_capture_v4') AND p.prosrc LIKE '%v_band = ''MEDIUM''%' ORDER BY 1`)).map((r) => r.n);
    assert.deepEqual(names, ['complete_post_response_personal_capture_v4', 'complete_post_response_personal_capture_write_v8']);
    const s = await newSession(old);
    const t = await turn(old, s, { content: WORDS });
    assert.equal((await server('SELECT public.server_apply_read_updates_v1($1, $2, $3::jsonb) AS r', [old, t, JSON.stringify({ corrected: [], ended: [] })]))[0].r, 'NO_OP');
  });
  await section(report, 'N1 NEGATIVE CONTROL: the write as it was refuses the band', async () => {
    const f = (await one("SELECT p.oid::regprocedure::text AS f, pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = 'learn_write_v1'"));
    const was = f.d.replace('v_confidence := coalesce(voice_private.machine_asr_memory_confidence_v1(v_band), 0.60);', "v_confidence := voice_private.machine_asr_memory_confidence_v1(v_band); IF v_band = 'LOW' THEN RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023'; END IF;");
    assert.notEqual(was, f.d);
    await q(was);
    try { await assert.rejects(learns('LOW'), /INVALID_UNDERSTANDING_CAPTURE/u); } finally { await q('ROLLBACK').catch(() => undefined); await q(f.d); }
    await learns('LOW');
  });
}

runVerifier('0302', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0302', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
