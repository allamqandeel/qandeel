// Real-PostgreSQL verifier for migration 0332 (R3 WP4-B): a message that answers the open question and asks for something else is two requests. Synthetic data only; no provider.
//   C0  a message holds one answer and one request of its own, and no more
//   R1  a refusal and a new request: both stand; what was refused is kept; the later yes is to the new one alone, and what it forgets is given nowhere
//   R2  a yes and a new request: the first is carried out, the second waits for its own yes; the history takes its place from what was done
//   R3  consent to one is never consent to the other, and no yes means nothing is forgotten
//   R4  one question at a time: none is opened beside one that is still asked, nor twice from one message
//   R5  a correction asked beside a refusal is asked and carried out the same way; the background reading finds one command, the one carried out
//   N1-N3  NEGATIVE CONTROLS
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, continuity, control, erase, exchange, fact, newSession, one, open, q, reading, replyKnowledge, rows, section, server, statusOf, turn, unifiedPerson } from './unified-verifier-support.mjs';

const question = async (u, s, t) => (await server('SELECT public.server_open_memory_question_v1($1, $2, $3) AS r', [u, s, t]))[0].r;
const say = (u, s, content) => turn(u, s, { content, status: 'GENERATING' });
const answered = async (u, s, t, { kind = 'FORGET', outcome, target = null, answers, made = null }) => (await server(
  'SELECT * FROM public.server_finalize_memory_control_turn_v3($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)',
  [s, u, t, randomUUID(), kind, outcome, target, made?.id ?? null, made ? 'PERSONAL_FACT' : null, made?.content ?? null, made ? 0.98 : null, made ? 0.6 : null, null, [], answers,
    null, null, `reply:${outcome}`, 'reply:TARGET_CHANGED', made ? 'reply:EXISTING' : null, randomUUID(), null, null, null, false]))[0];
const refused = (work, code) => assert.rejects(work, (e) => { assert.equal(e.code, code, e.message); return true; });
const commands = (t) => rows('SELECT id, kind, outcome, answers_command_id AS answers, candidate_memory_ids AS candidates FROM public.memory_control_commands WHERE source_turn_id = $1 ORDER BY (answers_command_id IS NULL)', [t]);
const shown = async (u) => (await server('SELECT memory_id AS id FROM public.server_owner_facts_v2($1, NULL, 500)', [u])).map((r) => r.id);
const scopes = (u) => rows('SELECT state FROM cognition_private.forget_scopes WHERE user_id = $1 ORDER BY created_at', [u]).then((r) => r.map((x) => x.state));
const BOTH = 'لا مش دول، انسى السلفة';

/** Three facts and the loan; ANDEEL asked about the three, and nobody has answered. */
async function world() {
  const u = await unifiedPerson(); const s = await newSession(u); const facts = [fact(), fact(), fact()]; const loan = fact();
  await capture(u, s, await exchange(u, s, 'كلام عن الحقائق'), facts); await capture(u, s, await exchange(u, s, 'كلام عن السلفة'), [loan]);
  const asked = await exchange(u, s, 'انسى الحاجات دي');
  assert.equal(await open(u, asked, 'FORGET', 'انسى الحاجات دي', facts.map((f) => f.id)), 'OPENED');
  return { u, s, facts, loan, first: (await commands(asked))[0].id };
}
/** Their message: no to the three, and the loan is to be forgotten. */
async function both(x, { said = BOTH, answer = { outcome: 'CLARIFICATION_DECLINED' }, want = 'OPENED' } = {}) {
  const t = await say(x.u, x.s, said);
  assert.equal((await answered(x.u, x.s, t, { ...answer, answers: x.first })).outcome, answer.outcome);
  assert.equal(await open(x.u, t, 'FORGET', 'انسى السلفة', [x.loan.id]), want);
  return t;
}
const statuses = (x) => Promise.all([...x.facts, x.loan].map((f) => statusOf(f.id)));
/** Luna's search for the matter in what was said, to its end; she names nothing more. */
async function searched(u) {
  for (let n = 0; n < 20; n += 1) {
    const x = (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [u]))[0].s; if (!x) return;
    await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [x.scopeId, x.userId, x.originTurnIds, '[]', [], x.attempt]);
  }
  throw new Error('never finished');
}
const stub = async (signature, from, to) => {
  const { d } = await one("SELECT replace(pg_get_functiondef($1::regprocedure), E'\\r', '') AS d", [signature]);
  assert.equal(d.split(from).length, 2, 'the control edits one place');
  const weakened = d.replace(from, () => to); assert.notEqual(weakened, d, 'the control changed the text'); await q(weakened);
};

async function scenarios(report) {
  await section(report, 'C0 one answer and one request of its own, and no more', async () => {
    const keys = (await rows("SELECT indexname AS n, indexdef AS d FROM pg_indexes WHERE tablename = 'memory_control_commands' AND indexname LIKE '%source_turn%' ORDER BY 1")).map((r) => [r.n, r.d.replace(/^.*\(source_turn_id\)/u, '')]);
    assert.deepEqual(keys, [['memory_control_commands_source_turn_answer_key', ' WHERE (answers_command_id IS NOT NULL)'], ['memory_control_commands_source_turn_request_key', ' WHERE (answers_command_id IS NULL)']]);
    const x = await world(); const t = await both(x);
    await refused(() => q("INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, candidate_memory_ids) VALUES (gen_random_uuid(), $1, $2, $3, 'FORGET', 'CLARIFICATION_REQUIRED', $4)", [x.u, x.s, t, [x.loan.id]]), '23505');
  });
  await section(report, 'R1 a refusal and a new request in one message: both stand, and the later yes is to the new one', async () => {
    const x = await world(); const t = await both(x); const [no, ask] = await commands(t);
    assert.deepEqual([no.outcome, no.answers, ask.outcome, ask.answers, ask.candidates], ['CLARIFICATION_DECLINED', x.first, 'CLARIFICATION_REQUIRED', null, [x.loan.id]]);
    assert.deepEqual(await statuses(x), ['ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE']); assert.deepEqual(await scopes(x.u), ['DECLINED', 'REQUESTED']);
    const yes = await say(x.u, x.s, 'أيوه انساه كله'); const now = await question(x.u, x.s, yes);
    assert.deepEqual([now.commandId, now.kind, now.asked, now.options.map((o) => o.memoryId)], [ask.id, 'FORGET', BOTH, [x.loan.id]]);
    assert.equal((await answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: x.loan.id, answers: ask.id })).outcome, 'FORGOTTEN');
    assert.deepEqual(await statuses(x), ['ACTIVE', 'ACTIVE', 'ACTIVE', 'DELETED']); assert.deepEqual(await scopes(x.u), ['DECLINED', 'CONFIRMED']);
    const all = [...x.facts, x.loan].map((f) => f.id); assert.ok(!(await replyKnowledge(x.u, all)).includes(x.loan.content), 'at once'); await searched(x.u);
    const given = await replyKnowledge(x.u, all); assert.ok(!given.includes(x.loan.content)); for (const f of x.facts) assert.ok(given.includes(f.content), 'what was refused is still given');
    assert.deepEqual((await shown(x.u)).sort(), x.facts.map((f) => f.id).sort());
    for (const s of [x.s, await newSession(x.u)]) assert.ok(!JSON.stringify(await continuity(x.u, s)).includes(x.loan.content));
    const later = await reading(x.u, x.s, await exchange(x.u, x.s, 'كلام بعدها')); assert.ok(!JSON.stringify(await later.read()).includes(x.loan.content));
    assert.equal(await question(x.u, x.s, await say(x.u, x.s, 'كلام')), null, 'nothing is left open');
  });
  await section(report, 'R2 a yes and a new request: the first is done, the second waits for its own', async () => {
    const x = await world(); const t = await both(x, { said: 'أيوه الأولى، وكمان انسى السلفة', answer: { outcome: 'FORGOTTEN', target: x.facts[0].id } });
    assert.deepEqual(await statuses(x), ['DELETED', 'ACTIVE', 'ACTIVE', 'ACTIVE']);
    const [done, ask] = await commands(t); assert.deepEqual([done.outcome, ask.outcome], ['FORGOTTEN', 'CLARIFICATION_REQUIRED']);
    const [batch, unit] = [randomUUID(), randomUUID()];
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256, unit_count, evaluator_version, policy_version,
               segmentation_provider, segmentation_model, segmentation_prompt_version) VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, x.u, x.s, t, Buffer.from(t)]);
    await q("SET session_replication_role = 'replica'");
    try {
      await q('ALTER TABLE public.conversation_units ENABLE ALWAYS TRIGGER conversation_units_memory_command_history'); await q('BEGIN');
      await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality, ordinal_within_turn, source_span_start, source_span_end,
                 committed_text, source_content_sha256, session_position) VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), 7)`, [unit, x.u, x.s, t, batch]);
      await q('COMMIT');
    } finally { await q('ROLLBACK').catch(() => undefined); await q('ALTER TABLE public.conversation_units ENABLE TRIGGER conversation_units_memory_command_history'); await q("SET session_replication_role = 'origin'"); }
    assert.deepEqual(await rows('SELECT memory_id, session_position FROM public.historical_material_events WHERE user_id = $1 AND session_id = $2 AND session_position = 7', [x.u, x.s]), [{ memory_id: x.facts[0].id, session_position: 7 }]);
    // While the first matter is still being looked for, the loan may be part of it (0310): it is not named, and its question waits; it is not lost.
    const yes = await say(x.u, x.s, 'اه'); assert.equal(await question(x.u, x.s, yes), null); await searched(x.u); assert.equal((await question(x.u, x.s, yes)).commandId, ask.id);
    await answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: x.loan.id, answers: ask.id }); assert.deepEqual(await statuses(x), ['DELETED', 'ACTIVE', 'ACTIVE', 'DELETED']);
  });
  await section(report, 'R3 consent to one is never consent to the other; without a yes nothing is forgotten', async () => {
    const x = await world(); const t = await both(x); const ask = (await commands(t))[1]; const yes = await say(x.u, x.s, 'أيوه');
    await refused(() => answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: x.facts[0].id, answers: ask.id }), '42501');
    await refused(() => answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: x.loan.id, answers: x.first }), '42501');
    await refused(() => answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: x.facts[0].id, answers: x.first }), '42501');
    assert.deepEqual(await statuses(x), ['ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE']);
    await answered(x.u, x.s, yes, { outcome: 'CLARIFICATION_DECLINED', answers: ask.id }); assert.deepEqual(await statuses(x), ['ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE']); assert.deepEqual(await scopes(x.u), ['DECLINED', 'DECLINED']);
    const other = await unifiedPerson(); const theirs = await newSession(other); const said = await exchange(other, theirs, BOTH); await refused(() => open(other, said, 'FORGET', 'انسى السلفة', [x.loan.id]), '42501');
  });
  await section(report, 'R4 one question at a time, and once from a message', async () => {
    const x = await world(); const again = await say(x.u, x.s, `5، و${BOTH}`);
    const list = x.facts.map((f) => f.id);
    await server('SELECT * FROM public.server_finalize_memory_control_turn_v3($1,$2,$3,$4,$5,$6,NULL,NULL,NULL,NULL,NULL,NULL,NULL,$7::uuid[],$8,NULL,NULL,$9,$10,NULL,$11,NULL,NULL,NULL,false)',
      [x.s, x.u, again, randomUUID(), 'FORGET', 'CLARIFICATION_REQUIRED', list, x.first, 'reply:AGAIN', 'reply:TARGET_CHANGED', randomUUID()]);
    assert.equal(await open(x.u, again, 'FORGET', 'انسى السلفة', [x.loan.id]), 'ALREADY_RECORDED');
    assert.deepEqual((await question(x.u, x.s, await say(x.u, x.s, 'اه'))).options.map((o) => o.memoryId), list, 'the one that is still asked is the one that is open');
    const y = await world(); const t = await both(y); assert.equal(await open(y.u, t, 'FORGET', 'انسى السلفة', [y.loan.id]), 'ALREADY_RECORDED');
    const z = await world(); const made = await say(z.u, z.s, 'لا'); await answered(z.u, z.s, made, { outcome: 'CLARIFICATION_DECLINED', answers: z.first });
    assert.equal(await open(z.u, made, 'FORGET', 'انسى السلفة', [z.loan.id]), 'UNGROUNDED', 'only what they said');
  });
  await section(report, 'R5 a correction beside a refusal; the background reading finds the command that was carried out', async () => {
    const x = await world(); const t = await say(x.u, x.s, 'لا، بس السلفة اتسددت'); await answered(x.u, x.s, t, { outcome: 'CLARIFICATION_DECLINED', answers: x.first });
    assert.equal(await open(x.u, t, 'CORRECT', 'السلفة اتسددت', [x.loan.id], 'السلفة اتسددت كلها.'), 'OPENED');
    const yes = await say(x.u, x.s, 'اه'); const now = await question(x.u, x.s, yes); assert.deepEqual([now.kind, now.wording], ['CORRECT', 'السلفة اتسددت كلها.']);
    const made = { id: randomUUID(), content: 'السلفة اتسددت كلها.' };
    assert.equal((await answered(x.u, x.s, yes, { kind: 'CORRECT', outcome: 'CORRECTED', target: x.loan.id, answers: now.commandId, made })).outcome, 'CORRECTED');
    assert.deepEqual([await statusOf(x.loan.id), await statusOf(made.id)], ['SUPERSEDED', 'ACTIVE']);
    const y = await world(); const two = await both(y); await reading(y.u, y.s, two);
    assert.equal((await server('SELECT memory_command AS c FROM public.background_turn_commands_v1($1)', [two]))[0].c, 'FORGET');
  });
  await section(report, 'N1 NEGATIVE CONTROL: as it was, the new request is dropped', async () => control(async () => {
    await stub('public.server_open_memory_confirmation_v1(uuid,uuid,text,text,uuid[],text)', "AND (c.answers_command_id IS NULL OR c.outcome IN ('CLARIFICATION_REQUIRED', 'SUBJECT_CLARIFICATION_REQUIRED', 'NOT_HEARD_CLEARLY'))", '');
    const x = await world(); await both(x, { want: 'ALREADY_RECORDED' }); assert.equal(await question(x.u, x.s, await say(x.u, x.s, 'أيوه انساه كله')), null);
  }));
  await section(report, 'N2 NEGATIVE CONTROL: with one command to a message, the new request cannot be kept', async () => control(async () => {
    const x = await world(); const t = await both(x); await q('SAVEPOINT s'); await refused(() => q('CREATE UNIQUE INDEX one_to_a_message ON public.memory_control_commands (source_turn_id)'), '23505'); await q('ROLLBACK TO SAVEPOINT s'); assert.equal((await commands(t)).length, 2);
  }));
  await section(report, 'N3 NEGATIVE CONTROL: a reading that expects one command fails on two', async () => control(async () => {
    await stub('public.background_turn_commands_v1(uuid)', 'ORDER BY (c.answers_command_id IS NULL) LIMIT 1', '');
    const x = await world(); const t = await both(x); await reading(x.u, x.s, t).then(() => undefined);
    await q('SAVEPOINT s'); await refused(() => server('SELECT * FROM public.background_turn_commands_v1($1)', [t]), '21000'); await q('ROLLBACK TO SAVEPOINT s');
  }));
}

runVerifier('0332', async (setStage) => {
  await a.connect(); await q("SET statement_timeout = '60s'");
  const report = createScenarioReport('0332', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
