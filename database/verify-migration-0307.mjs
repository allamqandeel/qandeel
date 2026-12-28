// Real-PostgreSQL verifier for migration 0307 (ISR-01 ARC 2 / Stage 6A, closure): what rests on something forgotten is withheld at once
// (QAN-BL-INTEL-47); looking again is retired. Synthetic data only.
//   C0  catalogue: default-deny; nothing of looking again is left
//   R1  a Reading of a forgotten Memory and a kept one reaches neither Reply, nor Read's filter, nor Reflect, nor retrieval by meaning, nor what
//       a conversation still holds; before and after the erasure took the row; whether the forgotten one supported it, was weighed against
//       it, or was already taken off it. One resting on none of it is given everywhere as before.
//   M1  a Memory made from a message forgotten in full and another is withheld, and so is what was written from it; one the person said
//       again in a message that stays, and one whose message was forgotten in part, stay
//   K1  a context names no such Reading, and a note or a picture that rests on one is not given
//   F1  nothing forgotten is before Reflect, and a new Reading formed from what remains is given
//   P1  nothing of the person's own is changed: the Reading's row, its standing and its evidence
//   L1  a reflection's remaining room is given by what was said last
//   N1  NEGATIVE CONTROL: with the rule of 0301 (every support) R1 fails
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { askedOneByOne } from './isr-01-0301-anchor.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, count, erase, exchange, fact, finalize, newSession, one, q, replica, rows, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';
import { EMPTY, claim, command, complete, context, contextsOf, material, memory, noteOf, only, said } from './reflection-verifier-support.mjs';

const link = (m) => `memory:${m.id}`;
const whole = (turnId, content) => ({ turnId, start: 0, end: content.length });
async function reading(u, supports, contradicts = [], detached = null) {
  const id = randomUUID();
  await replica(async () => {
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
      VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', 'عام', 'SYSTEM_GENERATED', 'ACTIVE', $4::text[], $5::text[])`, [id, u, `قراءة اصطناعية ${id.slice(0, 8)}`, supports.map(link), contradicts.map(link)]);
    if (detached) await q(`INSERT INTO public.hypothesis_evidence_withdrawal_reevaluations (user_id, hypothesis_id, before_version, after_version, detached_supporting_evidence_ids, detached_contradicting_evidence_ids, confidence_evaluation_id)
      VALUES ($1, $2, 1, 2, $3::text[], '{}', $4)`, [u, id, detached.map(link), randomUUID()]);
  });
  return id;
}
/** The person asks for `target` to be forgotten; it is confirmed and the words are named. */
async function forget(u, s, target, words) {
  const asked = await turn(u, s, { content: 'انسى الموضوع ده', status: 'GENERATING' });
  await finalize(u, s, asked, { outcome: 'FORGOTTEN', target });
  const scope = (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 60000) AS r', [u]))[0].r;
  assert.ok(scope);
  await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb) AS r', [scope.scopeId, u, scope.originTurnIds, JSON.stringify([{ turnId: asked, start: null, end: null }, ...words])]);
}
const erased = (id) => replica(() => q('DELETE FROM public.memories WHERE id = $1', [id])); // the row, as the erasure run takes it
/** Every door a Reading reaches Luna through, and which of `ids` it opens to. */
async function doors(u, ids) {
  const mine = (list) => ids.filter((id) => list.includes(id));
  const reply = (await server("SELECT public.server_personal_reply_knowledge_v1($1, true, '{}', NULL, NULL, NULL, '{}', $2::uuid[], '{}', '{}', NULL) AS k", [u, ids]))[0].k;
  const t = await said(u, await newSession(u), 'كلام جديد', 600);
  await only(u);
  const c = await claim();
  const m = await material(c);
  const out = {
    reply: mine(reply.readings.map((r) => r.id)),
    filter: mine((await server("SELECT subject_id AS id FROM public.server_cognition_read_filter_v1($1, 'READING', $2::uuid[])", [u, ids])).map((r) => r.id)),
    reflect: mine(m.readings.map((r) => r.id)),
    meaning: mine((await rows("SELECT item_id AS id FROM cognition_private.unbarred_knowledge_items_v1($1) WHERE item_kind = 'READING'", [u])).map((r) => r.id)),
  };
  assert.equal(await complete(c, { learned: [{ turnId: t, command: command([]) }] }), 'COMPLETED');
  return out;
}
const all = (ids) => ({ reply: ids, filter: ids, reflect: ids, meaning: ids });

const SECRET = 'المطعم القديم وصاحبه';
async function world() {
  const u = await unifiedPerson(); await only(u);
  const s = await newSession(u);
  const [t1, t2] = [await exchange(u, s, SECRET), await exchange(u, s, 'هدى بتدرس صيدلة')];
  const [gone, kept, other] = [fact(), fact(), fact()];
  await capture(u, s, t1, [gone]);
  await capture(u, s, t2, [kept, other]);
  return { u, s, t1, t2, gone, kept, other };
}

async function mixed() {
  const x = await world();
  const [both, against, apart] = [await reading(x.u, [x.gone, x.kept]), await reading(x.u, [x.kept], [x.gone]), await reading(x.u, [x.kept, x.other])];
  const ids = [both, against, apart];
  assert.deepEqual(await doors(x.u, ids), all(ids), 'before the forgetting all three are given');
  await forget(x.u, x.s, x.gone.id, [whole(x.t1, SECRET)]);
  assert.deepEqual(await doors(x.u, ids), all([apart]), 'at once, and only the one that rests on none of it');
  await erased(x.gone.id);
  const taken = await reading(x.u, [x.kept], [], [x.gone]);
  assert.deepEqual(await doors(x.u, [...ids, taken]), all([apart]), 'the same once the row is gone, or was taken off it');
  // A Memory that went with the forgotten one and carries no mark of its own: its run still names it once its row is gone.
  const lost = randomUUID();
  const along = await reading(x.u, [{ id: lost }, x.kept]);
  const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = 'MEMORY' AND subject_id = $2", [x.u, x.gone.id])).id;
  await replica(() => q("INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, 'MEMORY', $3)", [run, x.u, lost]));
  assert.deepEqual(await doors(x.u, [along, apart]), all([apart]), 'and what went with it');
  // P1
  assert.deepEqual(await one('SELECT status, version, supporting_evidence_ids AS s FROM public.hypotheses WHERE id = $1', [both]), { status: 'ACTIVE', version: 1, s: [link(x.gone), link(x.kept)] }, 'the row is as it was');
  return { ...x, both, apart };
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.proname IN ('reading_withheld_v1', 'withheld_memories_v1', 'living_contexts_v1', 'opening_note_v1', 'personal_picture_valid_v1', 'apply_item_standing_v1') AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count("SELECT count(*) FROM information_schema.columns WHERE column_name IN ('look_again_at', 'shown_at') AND table_name = 'memory_retrieval_profiles'"), 0);
    assert.equal(await count("SELECT count(*) FROM pg_proc WHERE prosrc ~ 'look_again|lookedAgain|p_shown_ids'"), 0);
  });
  await section(report, 'R1 a Reading of something forgotten and something kept', async () => { await mixed(); });
  await section(report, 'M1 a Memory of several messages', async () => {
    const u = await unifiedPerson(); await only(u);
    const s = await newSession(u);
    const partly = `${SECRET} وكمان بحب البحر`;
    const [t1, t2, t3, t4] = [await exchange(u, s, SECRET), await exchange(u, s, 'كلام تاني خالص'), await exchange(u, s, partly), await exchange(u, s, 'هدى بتدرس صيدلة')];
    const [target, early, late, again, part, plain, built] = Array.from({ length: 7 }, fact);
    await capture(u, s, t1, [target, early, again]);
    await capture(u, s, t2, [late]);
    await capture(u, s, t3, [part]);
    await capture(u, s, t4, [plain, built]);
    await replica(async () => {
      await q('INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_turn_id) VALUES ($1, $3, $4), ($2, $3, $5)', [early.id, late.id, u, t2, t1]);
      await q('INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_memory_id) VALUES ($1, $2, $3)', [built.id, u, early.id]);
    });
    const restated = await exchange(u, s, 'أيوه الحكاية دي لسه زي ما هي');
    await replica(() => q('INSERT INTO public.memory_typed_confirmations (user_id, memory_id, source_turn_id, basis, command_id) VALUES ($1, $2, $3, \'EXPLICIT_MEMORY_COMMAND\', $4)', [u, again.id, restated, randomUUID()]));
    const served = async () => (await rows('SELECT v AS id FROM cognition_private.servable_memory_ids_v1($1, $2::uuid[]) v', [u, [early, late, again, part, plain, built].map((m) => m.id)])).map((r) => r.id).sort();
    assert.equal((await served()).length, 6);
    await forget(u, s, target.id, [whole(t1, SECRET), { turnId: t3, start: 0, end: SECRET.length }]);
    assert.deepEqual(await served(), [again.id, part.id, plain.id].sort());
  });
  await section(report, 'K1 contexts, the note and the picture', async () => {
    const x = await mixed();
    await replica(async () => {
      const c = randomUUID();
      await q("INSERT INTO cognition_private.living_contexts (id, user_id, name, description) VALUES ($1, $2, 'الشغل', 'وصف')", [c, x.u]);
      await q("INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id) VALUES ($1, $2, 'READING', $3), ($1, $2, 'READING', $4)", [c, x.u, x.both, x.apart]);
      await q("INSERT INTO cognition_private.opening_notes (user_id, position, sentence, reading_ids) VALUES ($1, 1, 'على المنسي', $2), ($1, 2, 'على الباقي', $3)", [x.u, [x.both], [x.apart]]);
      await q("INSERT INTO cognition_private.personal_picture (user_id, episode_id, sentence, reading_ids) VALUES ($1, $4, 'على المنسي', $2), ($1, $4, 'على الباقي', $3)", [x.u, [x.both], [x.apart], randomUUID()]);
    });
    assert.deepEqual((await contextsOf(x.u)).map((c) => c.reading_ids), [[x.apart]]);
    assert.deepEqual(await noteOf(x.u), ['على الباقي']);
    assert.deepEqual((await rows('SELECT sentence FROM cognition_private.personal_picture_valid_v1($1)', [x.u])).map((r) => r.sentence), ['على الباقي']);
  });
  await section(report, 'F1 understanding anew from what remains', async () => {
    const x = await mixed();
    const t = await said(x.u, await newSession(x.u), 'كلام عن اللي فاضل', 600);
    const c = await claim();
    const m = await material(c, ['اصطناعي']);
    assert.equal(JSON.stringify([m, c]).includes(x.gone.id) || JSON.stringify([m, c]).includes(x.gone.content) || JSON.stringify([m, c]).includes(SECRET), false, 'nothing forgotten is before her');
    assert.ok([x.kept.id, x.other.id].every((id) => m.known.some((k) => k.id === id)), 'what was not forgotten is');
    const before = await count('SELECT count(*) FROM public.hypotheses WHERE user_id = $1', [x.u]);
    assert.equal(await complete(c, { learned: [{ turnId: t, command: command([]) }], contexts: [context('البيت', [memory(x.kept.id)])],
      formation: { ...EMPTY, readings: [{ id: randomUUID(), statement: 'فهم جديد من اللي فاضل', type: 'INTERPRETIVE', domain: 'GENERAL', supporting: [x.kept.id, x.other.id], contradicting: [] }] } }), 'COMPLETED');
    assert.equal(await count('SELECT count(*) FROM public.hypotheses WHERE user_id = $1', [x.u]), before + 1);
    const fresh = await one("SELECT id FROM public.hypotheses WHERE user_id = $1 AND statement = 'فهم جديد من اللي فاضل'", [x.u]);
    assert.deepEqual(await doors(x.u, [x.both, fresh.id]), all([fresh.id]));
  });
  await section(report, 'L1 the room that is left', async () => {
    const x = await world();
    await q('DELETE FROM public.memory_retrieval_terms WHERE user_id = $1', [x.u]);
    await replica(async () => { for (const [m, d] of [[x.gone, 9], [x.kept, 1], [x.other, 5]]) await q("UPDATE public.memory_retrieval_profiles SET last_stated_at = clock_timestamp() - $2 * interval '1 day' WHERE memory_id = $1", [m.id, d]); });
    await said(x.u, await newSession(x.u), 'كلام', 600);
    assert.deepEqual((await material(await claim())).known.map((k) => k.id), [x.kept.id, x.other.id, x.gone.id]);
  });
  await section(report, 'N1 NEGATIVE CONTROL: with the rule of 0301 R1 fails', async () => {
    const def = (await one("SELECT pg_get_functiondef('cognition_private.reading_withheld_v1(uuid,uuid)'::regprocedure) AS d")).d;
    await q(`CREATE OR REPLACE FUNCTION cognition_private.reading_withheld_v1(p_user_id uuid, p_reading_id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
      SELECT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = p_reading_id AND h.user_id = p_user_id AND NOT EXISTS (SELECT 1 FROM unnest(h.supporting_evidence_ids) g(l)
        WHERE NOT public.personal_evidence_memory_id_v1(g.l) IN (SELECT s.subject_id FROM cognition_private.suppression_marks s WHERE s.user_id = p_user_id))) $$`);
    // RE-ANCHORED by ISR-01 Stage 7, the refinement (2026-12-26; declared): the readers ask for all at once (0314); the control reaches that question too.
    const all = (await rows("SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = 'withheld_readings_v1'"))[0]?.d; await askedOneByOne(rows);
    try { await assert.rejects(mixed(), /at once/u); } finally { await q(def); if (all) await q(all); }
  });
}

runVerifier('0307', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0307', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); assert.equal(await count('SELECT count(*) FROM cognition_private.forget_scopes'), 0); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
