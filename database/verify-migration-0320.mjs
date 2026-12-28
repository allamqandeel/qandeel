// Real-PostgreSQL verifier for migration 0320 (Protection & Memory Control Completion, part 5: Luna reads the answer to an open question). Synthetic data only; no provider.
//   C0  catalogue: default-deny; the two new doors for the server only
//   Q1  the open question as a message finds it: right after, and after unrelated messages; no other conversation or person sees it
//   Q2  a withdrawal: the question stays the person's to answer, and no model is given what it holds
//   Q3  an option that is gone is absent and the others keep their numbers; all gone, settled, or replaced: nothing is open
//   A1  the answer is accepted whenever it is said, once, and to the open question alone
//   A2  one yes to several options: all of them or none; only what was asked about; only with an answer
//   A3  the confirmed wording stays while its question is open, and goes with it
//   A4  words that rest on knowledge that has changed since are not saved, and nothing of the turn is
//   A5  "forgotten" is saved only when it is; what was said since the search is searched
//   N1-N4  NEGATIVE CONTROLS
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, commandOf, control, count, erase, exchange, fact, newSession, one, open, q, rows, section, server, statusOf, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';

const question = async (u, s, t) => (await server('SELECT public.server_open_memory_question_v1($1, $2, $3) AS r', [u, s, t]))[0].r;
const say = (u, s, content = 'كلام عادي') => turn(u, s, { content, status: 'GENERATING' });
const epoch = async (u) => Number((await one('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u])).epoch);
const answered = async (u, s, t, { kind = 'FORGET', outcome, target = null, answers = null, further = [], made = null, at = null, forgotten = false }) => (await server(
  'SELECT * FROM public.server_finalize_memory_control_turn_v3($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)',
  [s, u, t, randomUUID(), kind, outcome, target, made?.id ?? null, made ? 'PERSONAL_FACT' : null, made?.content ?? null, made ? 0.98 : null, made ? 0.6 : null, null, further, answers,
    null, null, `reply:${outcome}`, 'reply:TARGET_CHANGED', made ? 'reply:EXISTING' : null, randomUUID(), null, null, at, forgotten]))[0];
const refused = (work, code) => assert.rejects(work, (e) => { assert.equal(e.code, code); return true; });
const settle = (t) => q("UPDATE public.conversation_turns SET status = 'COMPLETED', completed_at = clock_timestamp() WHERE id = $1", [t]);
const untouched = async (t) => assert.deepEqual([(await one('SELECT status FROM public.conversation_turns WHERE id = $1', [t])).status, await commandOf(t),
  await count('SELECT count(*) FROM public.conversation_turns WHERE source_turn_id = $1', [t])], ['GENERATING', undefined, 0], 'nothing of the turn is written');
const search = async (u) => (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [u]))[0].s;
/** Luna's search for the matter, to its end; she names nothing. */
async function searched(u) {
  for (let n = 0; n < 20; n += 1) {
    const x = await search(u); if (!x) return;
    await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [x.scopeId, x.userId, x.originTurnIds, '[]', [], x.attempt]);
  }
  throw new Error('never finished');
}
/** Three facts, and one question about them that nobody has answered. */
async function world({ kind = 'FORGET', wording = null, n = 3 } = {}) {
  const u = await unifiedPerson(); const s = await newSession(u);
  const facts = Array.from({ length: n }, fact);
  await capture(u, s, await exchange(u, s, 'كلام عن الحقائق'), facts);
  const asked = await exchange(u, s, 'انسى الحاجات دي');
  assert.equal(await open(u, asked, kind, 'انسى الحاجات دي', facts.map((f) => f.id), wording), 'OPENED');
  return { u, s, facts, asked, command: (await commandOf(asked)).id };
}
const stub = async (signature, from, to) => {
  const { d } = await one("SELECT replace(pg_get_functiondef($1::regprocedure), E'\\r', '') AS d", [signature]);
  assert.equal(d.split(from).length, 2, 'the control edits one place'); 
  const weakened = d.replace(from, () => to); assert.notEqual(weakened, d); await q(weakened);
};

async function scenarios(report) {
  await section(report, 'C0 catalogue: default-deny', async () => {
    const f = await rows(`SELECT p.proname AS name, p.prosecdef AS definer, pg_get_userbyid(p.proowner) AS owner, ARRAY(SELECT r FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) r WHERE has_function_privilege(r, p.oid, 'EXECUTE')) AS may
      FROM pg_proc p WHERE p.proname IN ('open_memory_question_v1', 'server_open_memory_question_v1', 'said_since_named_v1', 'server_finalize_memory_control_turn_v3') ORDER BY 1`);
    assert.deepEqual(f, [{ name: 'open_memory_question_v1', definer: false, owner: 'postgres', may: [] }, { name: 'said_since_named_v1', definer: false, owner: 'postgres', may: [] },
      { name: 'server_finalize_memory_control_turn_v3', definer: true, owner: 'postgres', may: ['service_role'] }, { name: 'server_open_memory_question_v1', definer: true, owner: 'postgres', may: ['service_role'] }]);
  });
  await section(report, 'Q1 the open question, right after it and after unrelated messages; no other conversation or person sees it', async () => {
    const x = await world({ kind: 'CORRECT', wording: 'كما يجب أن تُقرأ' });
    const told = { commandId: x.command, kind: 'CORRECT', asked: 'انسى الحاجات دي', given: true, options: x.facts.map((f, i) => ({ number: i + 1, memoryId: f.id, text: f.content })), wording: 'كما يجب أن تُقرأ' };
    const next = await say(x.u, x.s); assert.deepEqual(await question(x.u, x.s, next), told); await settle(next);
    for (let i = 0; i < 3; i += 1) await exchange(x.u, x.s, 'كلام في موضوع تاني');
    const later = await say(x.u, x.s); assert.deepEqual(await question(x.u, x.s, later), told);
    const s2 = await newSession(x.u); assert.equal(await question(x.u, s2, await say(x.u, s2)), null);
    const y = await unifiedPerson(); assert.equal(await question(y, x.s, later), null);
    assert.equal(await question(x.u, x.s, x.asked), null, 'the message that asked is not its answer');
  });
  await section(report, 'Q2 after a withdrawal the question is still there, and nothing it holds is for a model', async () => {
    const x = await world(); await withdraw(x.u);
    const seen = await question(x.u, x.s, await say(x.u, x.s));
    assert.equal(seen.given, false); assert.deepEqual(seen.options.map((o) => [o.number, o.memoryId, o.text]), x.facts.map((f, i) => [i + 1, f.id, null]));
  });
  await section(report, 'Q3 what is gone is absent; settled, replaced or empty: nothing is open', async () => {
    const x = await world(); const s2 = await newSession(x.u);
    const del = async (f) => { const t = await say(x.u, s2, 'انسى دي'); assert.equal((await answered(x.u, s2, t, { outcome: 'FORGOTTEN', target: f.id })).outcome, 'FORGOTTEN'); };
    // (what came with it in one message is held until the search is over: 0318)
    await del(x.facts[1]); await searched(x.u);
    const t = await say(x.u, x.s); assert.deepEqual((await question(x.u, x.s, t)).options.map((o) => [o.number, o.memoryId]), [[1, x.facts[0].id], [3, x.facts[2].id]]);
    await del(x.facts[0]); await del(x.facts[2]); assert.equal(await question(x.u, x.s, t), null);
    const y = await world(); const no = await say(y.u, y.s, 'لا');
    await answered(y.u, y.s, no, { outcome: 'CLARIFICATION_DECLINED', answers: y.command });
    assert.equal(await question(y.u, y.s, await say(y.u, y.s)), null, 'settled');
    const z = await world(); const again = await exchange(z.u, z.s, 'لا، انسى التانية');
    assert.equal(await open(z.u, again, 'FORGET', 'انسى التانية', [z.facts[1].id]), 'OPENED');
    const now = await say(z.u, z.s); assert.equal((await question(z.u, z.s, now)).commandId, (await commandOf(again)).id, 'the new question took its place');
    await refused(() => answered(z.u, z.s, now, { outcome: 'FORGOTTEN', target: z.facts[0].id, answers: z.command }), '42501');
    assert.equal(await statusOf(z.facts[0].id), 'ACTIVE');
  });
  await section(report, 'A1 an answer is accepted whenever it is said, once, by its own person', async () => {
    const x = await world({ n: 1 });
    for (let i = 0; i < 3; i += 1) await exchange(x.u, x.s, 'كلام في موضوع تاني');
    const yes = await say(x.u, x.s, 'اه امسحها');
    const y = await unifiedPerson(); const ys = await newSession(y);
    await refused(async () => answered(y, ys, await say(y, ys, 'اه'), { outcome: 'FORGOTTEN', target: x.facts[0].id, answers: x.command }), '42501');
    const done = await answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: x.facts[0].id, answers: x.command, at: await epoch(x.u) });
    assert.deepEqual([done.outcome, done.changed_epoch, done.assistant_turn.content], ['FORGOTTEN', null, 'reply:FORGOTTEN']);
    assert.equal(await statusOf(x.facts[0].id), 'DELETED');
    await refused(async () => answered(x.u, x.s, await say(x.u, x.s, 'اه'), { outcome: 'FORGOTTEN', target: x.facts[0].id, answers: x.command }), '42501');
  });
  await section(report, 'A2 one yes to several options takes all of them or none, and nothing that was not asked about', async () => {
    const x = await world(); const other = fact(); const s2 = await newSession(x.u); await capture(x.u, s2, await exchange(x.u, s2, 'حاجة تانية'), [other]);
    const [f1, f2, f3] = x.facts.map((f) => f.id);
    const yes = await say(x.u, x.s, 'الأولى والتالتة');
    await refused(() => answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: f1, further: [other.id], answers: x.command }), '42501');
    await refused(() => answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: f1, further: [f1], answers: x.command }), '22023');
    await refused(() => answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: f1, further: [f3] }), '22023');
    assert.deepEqual(await Promise.all([f1, f2, f3, other.id].map(statusOf)), ['ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE']);
    assert.equal((await answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: f1, further: [f3], answers: x.command })).outcome, 'FORGOTTEN');
    assert.deepEqual([await statusOf(f1), await statusOf(f2), await statusOf(f3), await statusOf(other.id)], ['DELETED', 'ACTIVE', 'DELETED', 'ACTIVE']);
    assert.deepEqual((await commandOf(yes)).candidates, []);
    await searched(x.u); assert.deepEqual(await hidden(x.u, [f1, f2, f3]), [f1, f3].sort(), 'each of them is under the person\'s deletion');
  });
  await section(report, 'A3 the confirmed wording stays while its question is open, and goes with it', async () => {
    const x = await world({ kind: 'CORRECT', wording: 'الصياغة الصحيحة', n: 1 });
    const seen = await say(x.u, x.s, 'فاكر عني إيه؟'); await answered(x.u, x.s, seen, { kind: 'INSPECT', outcome: 'INSPECTED' });
    const yes = await say(x.u, x.s, 'اه صح كده'); assert.equal((await question(x.u, x.s, yes)).wording, 'الصياغة الصحيحة');
    const made = { id: randomUUID(), content: 'الصياغة الصحيحة' };
    assert.equal((await answered(x.u, x.s, yes, { kind: 'CORRECT', outcome: 'CORRECTED', target: x.facts[0].id, answers: x.command, made })).outcome, 'CORRECTED');
    assert.equal(await count('SELECT count(*) FROM cognition_private.memory_correction_wordings WHERE user_id = $1', [x.u]), 0);
  });
  await section(report, 'A4 words resting on knowledge that has changed since are not saved, and nothing of the turn is', async () => {
    const x = await world({ n: 2 }); const yes = await say(x.u, x.s, 'اه الأولى'); const at = await epoch(x.u);
    const s2 = await newSession(x.u); await answered(x.u, s2, await say(x.u, s2, 'انسى دي'), { outcome: 'FORGOTTEN', target: x.facts[1].id });
    const now = await epoch(x.u); assert.ok(now > at);
    const late = await answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: x.facts[0].id, answers: x.command, at });
    assert.deepEqual([late.outcome, late.assistant_turn, Number(late.changed_epoch)], [null, null, now]);
    await untouched(yes); assert.equal(await statusOf(x.facts[0].id), 'ACTIVE');
    assert.equal((await answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: x.facts[0].id, answers: x.command, at: now })).outcome, 'FORGOTTEN', 'read again, it is carried out');
  });
  await section(report, 'A5 "forgotten" is saved only when it is; what was said since the search is searched', async () => {
    const x = await matter(); const yes = await say(x.u, x.s, 'اه انساها');
    const says = await answered(x.u, x.s, yes, { outcome: 'TARGET_NOT_FOUND', answers: x.command, forgotten: true });
    assert.equal(says.outcome, null); await untouched(yes);
    assert.equal((await answered(x.u, x.s, yes, { outcome: 'TARGET_NOT_FOUND', answers: x.command })).outcome, 'TARGET_NOT_FOUND', 'and it may say that it is not complete');
    const y = await matter(); await searched(y.u);
    assert.equal(await standing(y), 'NOT_FOUND');
    await exchange(y.u, y.s, 'وبالمناسبة، نفس الموضوع حصل تاني');
    const now = await say(y.u, y.s, 'اه انساها'); assert.equal(await standing(y), 'UNFINISHED', 'said since: not read yet');
    await answered(y.u, y.s, now, { outcome: 'TARGET_NOT_FOUND', answers: y.command });
    assert.ok(await search(y.u), 'and it is searched again');
  });

  await section(report, 'N1 NEGATIVE CONTROL: without the knowledge check the stale words are saved', async () => control(async () => {
    await stub(V3, 'IF p_knowledge_epoch IS NOT NULL AND', 'IF false AND p_knowledge_epoch IS NOT NULL AND');
    const x = await world({ n: 2 }); const yes = await say(x.u, x.s, 'اه'); const at = await epoch(x.u); await withdraw(x.u);
    assert.equal((await answered(x.u, x.s, yes, { outcome: 'FORGOTTEN', target: x.facts[0].id, answers: x.command, at })).outcome, 'FORGOTTEN');
  }));
  await section(report, 'N2 NEGATIVE CONTROL: without the truth check "forgotten" is said of what is not', async () => control(async () => {
    await stub(V3, 'IF p_says_forgotten AND', 'IF false AND p_says_forgotten AND');
    const x = await matter(); assert.equal((await answered(x.u, x.s, await say(x.u, x.s, 'اه'), { outcome: 'TARGET_NOT_FOUND', answers: x.command, forgotten: true })).outcome, 'TARGET_NOT_FOUND');
  }));
  await section(report, 'N3 NEGATIVE CONTROL: without the mark on each of them, a further option is deleted and not under the person\'s deletion', async () => control(async () => {
    await stub('cognition_private.bind_person_deletion_v1()', 'AND d.disposition = \'FORGOTTEN\')', 'AND false)');
    const x = await world(); const [f1, , f3] = x.facts.map((f) => f.id);
    await answered(x.u, x.s, await say(x.u, x.s, 'اه'), { outcome: 'FORGOTTEN', target: f1, further: [f3], answers: x.command }); await q('SET CONSTRAINTS ALL IMMEDIATE'); await searched(x.u);
    assert.deepEqual(await hidden(x.u, [f1, f3]), [f1]);
  }));
  await section(report, 'N4 NEGATIVE CONTROL: a question that is not asked whether it is settled is answered twice', async () => control(async () => {
    const x = await world({ n: 1 }); await answered(x.u, x.s, await say(x.u, x.s, 'لا'), { outcome: 'CLARIFICATION_DECLINED', answers: x.command });
    await stub('cognition_private.open_memory_question_v1(uuid,uuid,uuid)', 'a.answers_command_id = q.id', 'false');
    assert.equal((await question(x.u, x.s, await say(x.u, x.s))).commandId, x.command);
  }));
}
const V3 = 'public.server_finalize_memory_control_turn_v3(uuid,uuid,uuid,uuid,text,text,uuid,uuid,text,text,double precision,double precision,timestamptz,uuid[],uuid,text,uuid,text,text,text,uuid,uuid,uuid,bigint,boolean)';
/** The facts the person's own deletion covers. */
const hidden = async (u, ids) => (await one('SELECT ARRAY(SELECT x FROM unnest($2::uuid[]) x WHERE x = ANY (cognition_private.owner_hidden_v1($1, \'MEMORY\')) ORDER BY 1) AS r', [u, ids])).r;
/** A matter no stored fact stands behind, and the question whether to forget it. */
async function matter() {
  const u = await unifiedPerson(); const s = await newSession(u); await exchange(u, s, 'حكاية صغيرة');
  const asked = await exchange(u, s, 'انسى الحكاية');
  assert.equal(await open(u, asked, 'FORGET', 'انسى الحكاية', []), 'OPENED');
  return { u, s, command: (await commandOf(asked)).id };
}
const standing = async (x) => (await server('SELECT public.server_forgetting_state_v1($1, $2) AS r', [x.u, x.command]))[0].r;

runVerifier('0320', async (setStage) => {
  await a.connect(); await q("SET statement_timeout = '60s'");
  const report = createScenarioReport('0320', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
