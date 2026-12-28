// Real-PostgreSQL verifier for migration 0315 (ISR-01, the final focused package; the same file on corrected Stage 6 and on Stage 7). Synthetic data only.
//   C0  catalogue: one of each function, given to nobody
//   L1  how sure she is, is stored as she says it: less sure of something well supported is not the lowest level; the graph has no other new edge
//   L2  what an understanding rests on comes with it, for and against, as facts, within its room; what was corrected reads as it does now; nothing deleted
//   W1  a fact filed under the wrong person, in both directions and to another person: subject, label, history; the person's own supply says it right
//   W2  only when she says so: a correction without it stays about the same person, with the label it had; an unknown subject stays protected; a wrong value is refused
//   W3  what was built on the fact is looked at again as after any correction; two records of one mistake become one right fact
//   W4  whole or not at all; an older reflection that lost its place writes nothing; two at once leave one right fact
//   W5  deleted or forgotten afterwards, neither the right fact nor the wrong one is given anywhere
//   P1  a correction that names somebody else without saying so: a fact of its own, the old one set aside, not over, and back when she says so
//   O1  what they told of someone in their life supports an understanding of them; withdrawn, it stops, and the fact of an unknown subject never does
//   R1  Replay: a moment before a correction shows the understanding as it stood then, one after it does not rely on the replaced fact; somebody else's fact counts, an unknown subject never
//   I1  nobody else's fact can be corrected, moved, or made support
//   N1  NEGATIVE CONTROLS: with the rules as they were, less sure is refused, the subject does not change, and somebody else's fact supports nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, control, count, erase, fact, newSession, one, q, replica, rows, section, server, unifiedPerson } from './unified-verifier-support.mjs';
import { claim, command, complete, EMPTY, material, only, said } from './reflection-verifier-support.mjs';

const SARA = ['سارة', 'أختي'];
/** A command whose corrections and facts may say whom they are about: {old, id, content, subject, name, relation}. */
const say = (list = [], correct = [], more = {}) => {
  const base = command(list, { correct });
  return { ...base, p_subjects: list.map((m) => m.subject ?? 'SELF'), p_person_names: list.map((m) => m.name ?? null), p_person_relations: list.map((m) => m.relation ?? null),
    p_correct_person_names: correct.map((k) => k.name ?? null), p_correct_person_relations: correct.map((k) => k.relation ?? null),
    ...(correct.some((k) => k.subject) ? { p_correct_subjects: correct.map((k) => k.subject ?? null) } : {}), ...more };
};
async function think(u, content, give, terms = [], left = false) {
  const s = await newSession(u); const t = await said(u, s, content, 600); await only(u);
  const c = await claim(); assert.ok(c, 'the stretch is claimed');
  const m = await material(c, terms); const { learn, formation = EMPTY } = await give(t, c, m);
  assert.equal(await complete(c, { learned: [{ turnId: t, command: learn ?? say() }], formation }).then((r) => (left && r === 'COMPLETED_CORRECTION_LEFT' ? 'COMPLETED' : r)), 'COMPLETED'); // (Stage 7 names a correction that found nothing, 0311)
  return { s, t, m, c };
}
const learnt = (u, ...list) => think(u, 'حكاية', () => ({ learn: say(list) }));
const other = (more = {}) => ({ ...fact(), subject: 'OTHER', name: SARA[0], relation: SARA[1], ...more });
const correction = (old, more = {}) => ({ ...fact(), old: old.id, ...more });
const reading = (supporting, contradicting = []) => ({ id: randomUUID(), statement: `فهم ${randomUUID()}`, type: 'INTERPRETIVE', domain: 'GENERAL', supporting, contradicting });
const form = (u, ...readings) => think(u, 'كلام فيه فهم', () => ({ formation: { ...EMPTY, readings } }));
const held = (id) => one('SELECT status, version, supporting_evidence_ids AS supporting, contradicting_evidence_ids AS contradicting FROM public.hypotheses WHERE id = $1', [id]);
const move = async (u, id, standing, more = {}) => { const version = (await held(id)).version; return think(u, 'كلام تاني', () => ({ formation: { ...EMPTY, moves: [{ readingId: id, expectedVersion: version, supporting: [], contradicting: [], standing, ...more }] } })); };
const how = async (id) => {
  const r = await one(`SELECT m.status, m.content, s.subject, l.person_name AS name, l.person_relation AS relation, p.ended_at IS NOT NULL AS ended, p.set_aside_at IS NOT NULL AS aside
    FROM public.memories m LEFT JOIN public.memory_subject_attributions s ON s.memory_id = m.id LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id
    LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id WHERE m.id = $1`, [id]);
  return r && { ...r };
};
const brief = (r) => [r.status, r.subject, r.name, r.relation];
/** Everything a model could be given now: the reply's supply over these facts, and Reflect's material. */
async function everywhere(u, ids) {
  const reply = (await server("SELECT public.server_personal_reply_knowledge_v1($1, true, '{}', NULL, NULL, NULL, $2::uuid[], '{}', '{}', '{}', NULL) AS k", [u, ids]))[0].k;
  const s = await newSession(u); const t = await said(u, s, 'كلام عام', 600); await only(u);
  const c = await claim(); const m = c ? await material(c) : null;
  if (c) await complete(c, { learned: [{ turnId: t, command: say() }] });
  return JSON.stringify([reply, m]);
}
const forget = async (u, id) => { await q('SELECT 1 FROM public.server_mark_memory_deleted_v1($1, $2)', [u, id]); await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4::uuid[])', [u, randomUUID(), 'MEMORY', [id]]); };
const usable = async (u, id) => (await rows('SELECT * FROM cognition_private.reply_reading_ids_v1($1, $2::uuid[])', [u, [id]])).length === 1;
const admitted = async (u, id) => (await rows('SELECT memory_id FROM cognition_private.formation_evidence_ids_v1($1, clock_timestamp()) WHERE memory_id = $2', [u, id])).length === 1;
const standingOf = async (u, id) => (await one('SELECT public.personal_evidence_standing_v1($1, $2, clock_timestamp()) AS s', [u, `memory:${id}`])).s;

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    const names = ['learn_write_v1', 'learn_core_v1', 'learn_turn_v1', 'evidence_now_v1', 'formation_evidence_ids_v1', 'personal_evidence_standing_v1', 'reading_evidence_at_v1', 'server_reflection_material_v1', 'hypothesis_lifecycle_transition_allowed_v1', 'apply_capture_lineage_v1'];
    assert.deepEqual((await rows('SELECT proname, count(*)::int AS n FROM pg_proc WHERE proname = ANY ($1) GROUP BY 1', [names])).map((r) => r.n), names.map(() => 1), 'one of each: nothing superseded is left behind');
    for (const role of ['anon', 'authenticated', 'service_role']) assert.equal(await count("SELECT count(*) FROM pg_proc p WHERE p.proname = ANY ($1) AND p.proname <> 'server_reflection_material_v1' AND has_function_privilege($2, p.oid, 'EXECUTE')", [names, role]), 0, role);
    for (const role of ['anon', 'authenticated']) assert.equal(await count("SELECT count(*) FROM pg_proc p WHERE p.proname = 'server_reflection_material_v1' AND has_function_privilege($1, p.oid, 'EXECUTE')", [role]), 0, role);
  });

  await section(report, 'L1 how sure she is', async () => {
    const all = ['CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REJECTED', 'RETIRED', 'REOPENED'];
    const edges = (await rows('SELECT f, t FROM unnest($1::text[]) f, unnest($1::text[]) t WHERE public.hypothesis_lifecycle_transition_allowed_v1(f, t) ORDER BY 1, 2', [all])).map((r) => `${r.f}>${r.t}`);
    assert.equal(edges.length, 22, 'one edge more than the twenty-one there were'); assert.ok(edges.includes('SUPPORTED>ACTIVE'));
    const u = await unifiedPerson(); const [m, m2] = [fact(), fact()]; await learnt(u, m, m2);
    const r = reading([m.id]); await form(u, r);
    await move(u, r.id, 'SUPPORTED'); assert.equal((await held(r.id)).status, 'SUPPORTED');
    await move(u, r.id, 'ACTIVE', { contradicting: [m2.id] });
    assert.deepEqual([(await held(r.id)).status, (await held(r.id)).contradicting], ['ACTIVE', [`memory:${m2.id}`]], 'still held, with less certainty, and what weighed against it is kept');
    await move(u, r.id, 'WEAK'); assert.equal((await held(r.id)).status, 'WEAK');
    assert.deepEqual((await rows('SELECT after_status FROM public.hypothesis_lifecycle_transitions WHERE hypothesis_id = $1 ORDER BY created_at, id', [r.id])).map((x) => x.after_status).slice(-3), ['SUPPORTED', 'ACTIVE', 'WEAK'], 'each step stays in the history');
  });

  await section(report, 'L2 what it rests on', async () => {
    const u = await unifiedPerson(); const [m1, m2, m3] = [fact(), fact(), fact()]; await learnt(u, m1, m2, m3);
    const r = reading([m1.id, m3.id], [m2.id]); await form(u, r);
    const shown = async () => { const { m } = await think(u, 'كلام', () => ({}), ['مالوشعلاقة']); return { r: m.readings.find((x) => x.id === r.id), known: new Map(m.known.map((k) => [k.id, k.content])), m }; };
    const before = await shown();
    assert.deepEqual([before.r.for, before.r.against, before.r.corrected], [[m1.id, m3.id], [m2.id], []]);
    for (const m of [m1, m2, m3]) assert.equal(before.known.get(m.id), m.content, 'the words, not a number');
    assert.deepEqual(before.r.evidence, [m1, m3, m2].map((m) => `memory:${m.id}`), 'what the binding uses is as it was');
    const right = correction(m1); await think(u, 'لا مش كده', () => ({ learn: say([], [right]) }));
    const after = await shown();
    if (after.r) { assert.ok(after.r.for.includes(right.id) && after.r.corrected.includes(right.id)); assert.equal(after.known.get(right.id), right.content); }
    assert.ok(!JSON.stringify(after.m).includes(m1.content), 'never the words that were wrong');
    await forget(u, m2.id); const gone = await shown();
    assert.ok(!JSON.stringify(gone.m).includes(m2.content)); if (gone.r) assert.deepEqual(gone.r.against, []);
    // The room: many understandings over long facts take a quarter of it at the most.
    const v = await unifiedPerson(); const long = Array.from({ length: 24 }, () => ({ ...fact(), content: `${randomUUID()} ${'كلام طويل عن حاجة '.repeat(30)}`.trim() }));
    for (let n = 0; n < 24; n += 8) await learnt(v, ...long.slice(n, n + 8));
    await form(v, ...long.slice(0, 12).map((m) => reading([m.id])));
    const { m } = await think(v, 'كلام', () => ({}), ['مالوشعلاقة']);
    const cost = async (list) => Number((await one('SELECT coalesce(sum(cognition_private.estimated_item_tokens_v1(t)), 0) AS n FROM unnest($1::text[]) t', [list.map((k) => k.content)])).n);
    assert.ok(await cost(m.known) <= 6000 * 1.25 + 40, `the room is kept (${await cost(m.known)})`);
  });

  await section(report, 'W1 filed under the wrong person', async () => {
    const u = await unifiedPerson(); const [mine, hers, hers2] = [fact(), other(), other()]; await learnt(u, mine, hers, hers2);
    const [toHer, toMe, toMona] = [correction(mine, { subject: 'OTHER', name: SARA[0], relation: SARA[1] }), correction(hers, { subject: 'SELF' }), correction(hers2, { subject: 'OTHER', name: 'منى' })];
    await think(u, 'دي أختي مش أنا', () => ({ learn: say([], [toHer, toMe, toMona]) }));
    assert.deepEqual(brief(await how(toHer.id)), ['ACTIVE', 'OTHER', ...SARA]);
    assert.deepEqual(brief(await how(toMe.id)), ['ACTIVE', 'SELF', null, null], 'the person\'s own fact carries nobody\'s name');
    assert.deepEqual(brief(await how(toMona.id)), ['ACTIVE', 'OTHER', 'منى', null], 'what was the sister\'s relation is not hers');
    for (const [m, subject] of [[mine, 'SELF'], [hers, 'OTHER'], [hers2, 'OTHER']]) assert.deepEqual(brief(await how(m.id)).slice(0, 2), ['SUPERSEDED', subject], 'what was recorded stays as it was recorded');
    assert.equal(await count("SELECT count(*) FROM public.background_memory_commands WHERE user_id = $1 AND kind = 'CORRECT'", [u]), 3);
    const now = await everywhere(u, [toHer.id, toMe.id, toMona.id, mine.id, hers.id, hers2.id]);
    for (const m of [toHer, toMe, toMona]) assert.ok(now.includes(m.content)); for (const m of [mine, hers, hers2]) assert.ok(!now.includes(m.content), 'the wrong record is given nowhere');
    // The same words, only the person was wrong; and somebody not named: no name is carried over.
    const same = { ...correction(toMona, { subject: 'OTHER', name: 'هدى' }), content: toMona.content }; await think(u, 'دي هدى', () => ({ learn: say([], [same]) }));
    assert.deepEqual([...brief(await how(same.id)), (await how(same.id)).content], ['ACTIVE', 'OTHER', 'هدى', null, toMona.content]);
    const unnamed = correction(same, { subject: 'OTHER' }); await think(u, 'مش هدى', () => ({ learn: say([], [unnamed]) }));
    assert.deepEqual(brief(await how(unnamed.id)), ['ACTIVE', 'OTHER', null, null]);
    // The account it belongs to never changed.
    assert.equal(await count('SELECT count(*) FROM public.memories WHERE id = ANY ($1::uuid[]) AND user_id <> $2', [[toHer, toMe, toMona, same, unnamed].map((m) => m.id), u]), 0);
  });

  await section(report, 'W2 only when she says so', async () => {
    const u = await unifiedPerson(); const [mine, hers, unknown] = [fact(), other(), fact()]; await learnt(u, mine, hers, unknown);
    const [own, her] = [correction(mine), correction(hers)]; await think(u, 'مش كده', () => ({ learn: say([], [own, her]) }));
    assert.deepEqual([brief(await how(own.id)), brief(await how(her.id))], [['ACTIVE', 'SELF', null, null], ['ACTIVE', 'OTHER', ...SARA]]);
    const [m1, m2] = [correction(own, { subject: 'OTHER', name: 'منى' }), correction(her)]; await think(u, 'واحدة منهم', () => ({ learn: say([], [m1, m2]) }));
    assert.deepEqual([brief(await how(m1.id)), brief(await how(m2.id))], [['ACTIVE', 'OTHER', 'منى', null], ['ACTIVE', 'OTHER', ...SARA]], 'each correction says it for itself');
    await replica(() => q('DELETE FROM public.memory_subject_attributions WHERE memory_id = $1', [unknown.id]));
    const guess = correction(unknown, { subject: 'SELF' }); await think(u, 'دي أنا', () => ({ learn: say([], [guess]) }), [], true);
    assert.deepEqual([(await how(unknown.id)).status, await how(guess.id)], ['ACTIVE', undefined], 'whose it is was never established: it stays protected');
    const bad = correction(m2, { subject: 'ANYONE' }); await assert.rejects(think(u, 'كلام', () => ({ learn: say([], [bad]) })));
    await q('ROLLBACK').catch(() => undefined); assert.equal((await how(m2.id)).status, 'ACTIVE');
  });

  await section(report, 'W3 what was built on it', async () => {
    const u = await unifiedPerson(); const [mine, copy, free] = [fact(), fact(), fact()]; await learnt(u, mine, copy, free);
    const [r, beside] = [reading([mine.id]), reading([free.id])]; await form(u, r, beside); assert.ok(await usable(u, r.id));
    const right = correction(mine, { subject: 'OTHER', name: SARA[0] });
    await think(u, 'دي أختي', () => ({ learn: say([], [right], { p_ended_memory_ids: [copy.id], p_lineage: { sources: [], supersedes: [{ memoryId: right.id, targetIds: [copy.id] }] } }) }));
    assert.deepEqual([(await how(mine.id)).status, (await how(copy.id)).status], ['SUPERSEDED', 'SUPERSEDED'], 'two records of one mistake, one right fact');
    const v = await unifiedPerson(); const plain = fact(); await learnt(v, plain); const words = await one("SELECT to_regprocedure('cognition_private.words_before_v1(uuid, uuid, text)') IS NOT NULL AS ok"); const rv = reading([plain.id]); await form(v, rv);
    const fixed = correction(plain); await think(v, 'مش كده', () => ({ learn: say([], [fixed]) }));
    if (words.ok) for (const [w, now, given] of [[v, fixed, true], [u, right, false]]) assert.equal((await one("SELECT cognition_private.words_before_v1($1, $2, 'UTC') AS b", [w, now.id])).b !== null, given, 'what was somebody else\'s is not the words it had before');
    assert.equal(await usable(u, r.id), await usable(v, rv.id), 'as after any correction');
    assert.equal(await standingOf(u, mine.id), await standingOf(v, plain.id)); assert.ok(await usable(u, beside.id), 'what does not rest on it stands');
  });

  await section(report, 'W4 whole or not at all', async () => {
    const u = await unifiedPerson(); const mine = fact(); await learnt(u, mine);
    const s = await newSession(u); const t = await said(u, s, 'دي أختي', 600); await only(u); const c = await claim();
    const right = correction(mine, { subject: 'OTHER', name: SARA[0] }); const good = { turnId: t, command: say([], [right]) };
    await assert.rejects(complete(c, { learned: [good, { turnId: randomUUID(), command: say([fact()]) }] })); await q('ROLLBACK').catch(() => undefined);
    assert.deepEqual([(await how(mine.id)).status, await how(right.id)], ['ACTIVE', undefined], 'nothing of a failed completion stays');
    const late = await complete({ ...c, attempt: c.attempt + 1 }, { learned: [good] }).catch(() => 'REFUSED'); assert.notEqual(late, 'COMPLETED');
    assert.equal((await how(mine.id)).status, 'ACTIVE');
    assert.equal(await complete(c, { learned: [good] }), 'COMPLETED');
    assert.notEqual(await complete(c, { learned: [good] }).catch(() => 'REFUSED'), 'COMPLETED', 'not twice');
    // A correction of the fact that was already put right finds it gone: one right fact, whatever came second.
    const second = correction(mine, { subject: 'SELF' }); await think(u, 'لا أنا', () => ({ learn: say([], [second]) }), [], true);
    assert.deepEqual([await how(second.id), brief(await how(right.id))], [undefined, ['ACTIVE', 'OTHER', SARA[0], null]]);
  });

  await section(report, 'W5 deleted afterwards', async () => {
    const u = await unifiedPerson(); const mine = fact(); await learnt(u, mine); const right = correction(mine, { subject: 'OTHER', name: SARA[0], relation: SARA[1] });
    await think(u, 'دي أختي', () => ({ learn: say([], [right]) })); const r = reading([right.id]); await form(u, r); assert.ok(await usable(u, r.id));
    assert.ok((await everywhere(u, [right.id])).includes(right.content));
    await forget(u, right.id); const now = await everywhere(u, [mine.id, right.id]);
    for (const w of [mine.content, right.content, r.statement]) assert.ok(!now.includes(w), 'given nowhere'); assert.ok(!(await usable(u, r.id)));
  });

  await section(report, 'P1 somebody else, not said to be a mistake of person', async () => {
    const u = await unifiedPerson(); const mine = fact(); await learnt(u, mine); const own = other();
    await think(u, 'أختي', () => ({ learn: say([own], [], { p_set_aside_ids: [mine.id], p_lineage: { sources: [{ memoryId: own.id, turnIds: [], memoryIds: [mine.id] }], supersedes: [] } }) }));
    const [kept, old] = [await how(own.id), await how(mine.id)];
    assert.deepEqual([...brief(kept), kept.aside], ['ACTIVE', 'OTHER', ...SARA, false], 'the correction is not lost');
    assert.deepEqual([old.status, old.subject, old.ended, old.aside], ['ACTIVE', 'SELF', false, true], 'not said to be over, and not said to be true of anyone else');
    await think(u, 'لا دي أنا كمان', () => ({ learn: say([], [], { p_brought_back_ids: [mine.id] }) })); assert.equal((await how(mine.id)).aside, false, 'and it is hers to bring back');
  });

  await section(report, 'O1 what they told of someone in their life', async () => {
    const u = await unifiedPerson(); const [hers, mine, unknown] = [other(), fact(), fact()]; await learnt(u, hers, mine, unknown);
    await replica(() => q('DELETE FROM public.memory_subject_attributions WHERE memory_id = $1', [unknown.id]));
    assert.deepEqual([await standingOf(u, hers.id), await standingOf(u, mine.id), await standingOf(u, unknown.id)], ['CURRENT', 'CURRENT', 'UNATTRIBUTED']);
    assert.deepEqual([await admitted(u, hers.id), await admitted(u, mine.id), await admitted(u, unknown.id)], [true, true, false]);
    const r = reading([hers.id], [mine.id]); await form(u, r); assert.deepEqual([(await held(r.id)).supporting, await usable(u, r.id)], [[`memory:${hers.id}`], true]);
    assert.deepEqual(brief(await how(hers.id)), ['ACTIVE', 'OTHER', ...SARA], 'the fact itself is still what they told of her');
    await forget(u, hers.id); assert.equal(await usable(u, r.id), false, 'withdrawn like any other');
  });

  await section(report, 'R1 Replay', async () => {
    const u = await unifiedPerson(); const s = await newSession(u); const [hers, mine, unknown, wrong] = [other(), fact(), fact(), other()]; await learnt(u, hers, mine, unknown, wrong);
    await replica(() => q('DELETE FROM public.memory_subject_attributions WHERE memory_id = $1', [unknown.id])); const h = randomUUID();
    const at = async (id, status) => { const r = await one('SELECT * FROM replay_private.reading_evidence_at_v1($1, $2, 1, $3, $4::jsonb, $5::jsonb)', [u, s, h, JSON.stringify([{ id, statusAtTc: status, source: 'USER_STATED', type: 'PERSONAL_FACT' }]), JSON.stringify([{ hypothesisId: h, memoryId: id, role: 'SUPPORTING' }])]); return [r.reliance, r.record]; };
    assert.deepEqual([await at(mine.id, 'ACTIVE'), await at(hers.id, 'ACTIVE')], [['RELIED', 'RECORDED'], ['RELIED', 'RECORDED']]); assert.equal((await at(unknown.id, 'ACTIVE'))[0], 'NOT_RELIED_NO_REMAINING_SUPPORT');
    const right = correction(wrong, { subject: 'SELF', name: null, relation: null }); const [asItWas] = [await how(wrong.id)]; await think(u, 'لا دي عني انا', () => ({ learn: say([], [right]) }));
    assert.deepEqual([(await how(right.id)).subject, (await how(wrong.id)).subject, (await how(wrong.id)).name], ['SELF', 'OTHER', asItWas.name], 'the record of what was held then is not rewritten');
    assert.deepEqual([(await at(wrong.id, 'ACTIVE'))[0], (await at(wrong.id, 'SUPERSEDED'))[0], (await at(right.id, 'ACTIVE'))[0], (await at(wrong.id, 'DELETED'))[0]], ['RELIED', 'NOT_RELIED_NO_REMAINING_SUPPORT', 'RELIED', 'NOT_RELIED_NO_REMAINING_SUPPORT'], 'then, after it, the right one, withdrawn');
  });

  await section(report, 'I1 nobody else\'s', async () => {
    const [u, w] = [await unifiedPerson(), await unifiedPerson()]; const [mine, theirs] = [fact(), other()]; await learnt(u, mine); await learnt(w, theirs);
    const steal = correction(theirs, { subject: 'SELF' }); await think(u, 'كلام', () => ({ learn: say([], [steal]) })).catch(() => undefined); await q('ROLLBACK').catch(() => undefined);
    assert.deepEqual([(await how(theirs.id)).status, await how(steal.id)], ['ACTIVE', undefined]); assert.equal(await admitted(u, theirs.id), false);
    assert.equal((await rows('SELECT * FROM cognition_private.evidence_now_v1($1, $2)', [u, [`memory:${theirs.id}`]])).length, 0);
  });

  await section(report, 'N1 NEGATIVE CONTROLS: the rules as they were', async () => {
    const u = await unifiedPerson(); const [mine, hers] = [fact(), other()]; await learnt(u, mine, hers);
    const back = async (name, from, to) => { const { d } = await one('SELECT pg_get_functiondef(oid) AS d FROM pg_proc WHERE proname = $1', [name]); const text = d.replace(/\r/g, ''); assert.equal(text.split(from).length, 2, name); await q(text.replace(from, () => to)); };
    await control(async () => {
      await back('hypothesis_lifecycle_transition_allowed_v1', "('ACTIVE','MIXED','WEAK','REJECTED','RETIRED')", "('MIXED','WEAK','REJECTED','RETIRED')");
      assert.equal((await one("SELECT public.hypothesis_lifecycle_transition_allowed_v1('SUPPORTED', 'ACTIVE') AS ok")).ok, false);
      await back('formation_evidence_ids_v1', "attribution.subject IN ('SELF','OTHER')", "attribution.subject='SELF'"); assert.equal(await admitted(u, hers.id), false);
    });
    assert.equal(await admitted(u, hers.id), true);
  });
}

runVerifier('0315', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0315', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
