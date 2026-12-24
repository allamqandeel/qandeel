// Verifies migration 0306 (ISR-01 ARC 2 / Stage 6A, the corrective round): a matter the person said is its own becomes its own.
//
//   M1  the message that asked had opened the matter's topic: what is taken apart joins it, and no second topic of the matter is made
//   M2  no such topic, and every reference of it already tells the other one: the new topic is known by the person's own request
//   M3  another person's topic, or one the message did not open, is never taken for it
//   N1  NEGATIVE CONTROL: without the message's own topic, M1 fails
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, count, erase, one, q, replica, rows, section, server } from './unified-verifier-support.mjs';
import { attributed, changes, openChange, propose, resolve, said, topic, topicOf, world } from './topic-changes-verifier-support.mjs';

/** The message already tells this topic with every reference it has. */
const tells = (w, unit, thread) => replica(() => q(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface, source_kind)
  SELECT $1, (SELECT count(*) FROM public.conversation_thread_identity_evidence e WHERE e.thread_id = $1), r.user_id, r.session_id, r.cu_id, r.reference_index, r.anchor_text, 'ESTABLISHMENT'
    FROM public.conversation_reference_resolutions r WHERE r.cu_id = $2`, [thread, unit.id]));
const topicsOf = (w) => count('SELECT count(*) FROM public.conversation_threads WHERE user_id = $1', [w.u]);

/** A quarrel read into the mother's topic, which it already tells; the person says it is a matter of its own. */
async function asked(ownTopic) {
  const w = await world(['تعب أمي', 'المحل']); const [care] = w.topics;
  const kept = await said(w.u, w.s, 'أمي تعبانة'); await attributed(w, kept, care);
  const quarrel = await said(w.u, w.s, 'اتخانقت مع سامح'); await attributed(w, quarrel, care); await tells(w, quarrel, care);
  const request = await said(w.u, w.s, 'موضوعي مع سامح حاجة لوحدها');
  const own = ownTopic ? await topic(w.u, request, 'الخلاف مع سامح') : null; await attributed(w, request, own ?? care);
  return { ...w, care, kept, quarrel, request, own };
}
async function confirmed(w) {
  const x = await openChange(w.u, w.s, w.request, 'SEPARATE', [w.care]);
  await propose(w, w.request, x.id, { kind: 'SPLIT', fromThreadId: w.care, subjects: [{ cuId: w.quarrel.id }] }, 'SEPARATE');
  const yes = await said(w.u, w.s, 'أيوه افصلهم');
  return resolve(w.u, x.id, 'CONFIRM', yes);
}
async function joinsItsOwnTopic() {
  const w = await asked(true); const before = await topicsOf(w);
  assert.equal(await confirmed(w), 'CONFIRMED');
  assert.equal(await topicOf(w.quarrel.id), w.own, 'the rest of the matter is where the person began it');
  assert.equal(await topicOf(w.kept.id), w.care, 'nothing else moved');
  assert.equal(await topicsOf(w), before, 'no second topic of the same matter');
  assert.deepEqual((await changes(w)).map((c) => c.state), ['DONE']);
}

async function scenarios(report) {
  await section(report, 'M1 the matter goes to the topic its message opened', joinsItsOwnTopic);
  await section(report, 'M2 a matter known by the request itself', async () => {
    const w = await asked(false); const before = await topicsOf(w);
    assert.equal(await confirmed(w), 'CONFIRMED');
    const own = await topicOf(w.quarrel.id);
    assert.ok(own !== null && !w.topics.includes(own)); assert.equal(await topicsOf(w), before + 1);
    assert.deepEqual((await rows('SELECT cu_id FROM public.conversation_thread_identity_evidence WHERE thread_id = $1', [own])).map((r) => r.cu_id), [w.request.id]);
    assert.deepEqual((await changes(w)).map((c) => c.state), ['DONE']);
  });
  await section(report, 'M3 no other topic is taken for it', async () => {
    const other = await asked(true); const w = await asked(false);
    const own = async (u, act, cu, from) => (await one('SELECT cognition_private.request_own_topic_v1($1, $2, $3, $4) AS t', [u, act, cu, from])).t;
    assert.equal(await own(w.u, w.request.id, other.request.id, w.care), null, "another person's");
    assert.equal(await own(w.u, w.request.id, w.request.id, w.care), null, 'none it opened');
    assert.equal(await own(other.u, other.request.id, other.request.id, other.own), null, 'not the one it is taken out of');
    await assert.rejects(server('SELECT cognition_private.request_own_topic_v1($1, $1, $1, $1)', [w.u]), /permission denied/u);
  });
  await section(report, "N1 NEGATIVE CONTROL: without the message's own topic, M1 fails", async () => {
    const def = (await one("SELECT pg_get_functiondef(oid) AS d FROM pg_proc WHERE proname = 'request_own_topic_v1'")).d;
    await q(def.replace('WHEN count(*) = 1', 'WHEN count(*) = -1'));
    try { await assert.rejects(joinsItsOwnTopic(), /the rest of the matter/u); } finally { await q(def); }
  });
}

runVerifier('0306', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0306', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); assert.equal(await count('SELECT count(*) FROM cognition_private.pending_corrections'), 0); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
