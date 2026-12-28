// ANDEEL - Stage 7, WP1: Defects A and B replayed through the product's own functions on a disposable copy of the merged Stage 6 database.
// Free: synthetic people, no provider. DATABASE_URL names the copy. It prints what the database did; it asserts nothing about what is right.
import { randomUUID } from 'node:crypto';
import { a, count, erase, fact, newSession, one, q, rows, server, statusOf, unifiedPerson } from '../../../database/unified-verifier-support.mjs';
import { claim, command, complete, context, contextsOf, memory, noteOf, only, said } from '../../../database/reflection-verifier-support.mjs';

await a.connect();
if (!/^isr_/u.test((await one('SELECT current_database() AS d')).d)) throw new Error('not a disposable copy');
const learn = (u, t, c) => q('SELECT cognition_private.learn_turn_v1($1, $2, $3::jsonb)', [u, t, JSON.stringify(c)]);
const line = (sentence, ids) => ({ sentence, memoryIds: ids, readingIds: [], unitIds: [] });

for (const kind of ['SAME MESSAGE', 'EARLIER MESSAGE (control)']) {
  const u = await unifiedPerson(); await only(u); const s = await newSession(u);
  const [t0, t] = [await said(u, s, 'كلام قبلها', 700), await said(u, s, 'ماما هتعمل العملية بعد أربع أيام', 600)];
  const wrong = fact(); const right = { ...fact(), id: randomUUID() };
  await learn(u, kind === 'SAME MESSAGE' ? t : t0, command([wrong])); // what Read understood at once
  const c = await claim();
  const r = await complete(c, { learned: [{ turnId: t, command: command([], { correct: [{ old: wrong.id, id: right.id, content: right.content }] }) }],
    contexts: [context('العملية', [memory(right.id)])], note: [line('العملية يوم ٣١.', [right.id])] });
  console.log('A', kind, { reflection: r, wrong: await statusOf(wrong.id), right: await count('SELECT count(*) FROM public.memories WHERE id = $1', [right.id]), note: (await noteOf(u)).length, contexts: (await contextsOf(u)).length });
}
{
  // The same message, and a note that rests on nothing the lost correction touched: is it the lost correction that takes a note away?
  const u = await unifiedPerson(); await only(u); const s = await newSession(u);
  const t = await said(u, s, 'العملية بعد أربع أيام وأنا بدأت شغل جديد', 600); const [wrong, other, right] = [fact(), fact(), fact()];
  await learn(u, t, command([wrong, other]));
  await complete(await claim(), { learned: [{ turnId: t, command: command([], { correct: [{ old: wrong.id, id: right.id, content: right.content }] }) }], note: [line('على المصحح.', [right.id]), line('على التاني.', [other.id]), line('على الاتنين.', [right.id, other.id])] });
  console.log('A which sentences stay', await noteOf(u));
}
{
  const u = await unifiedPerson(); await only(u); const s = await newSession(u);
  const [t1, t2] = [await said(u, s, 'حكاية تتنسي', 900), await said(u, s, 'حاجة تفضل', 800)]; const [m1, m2] = [fact(), fact()];
  await complete(await claim(), { learned: [{ turnId: t1, command: command([m1]) }, { turnId: t2, command: command([m2]) }], contexts: [context('اللي يفضل', [memory(m2.id)])], note: [line('ملحوظة قديمة.', [m2.id])] });
  await q('SELECT 1 FROM public.server_mark_memory_deleted_v1($1, $2)', [u, m1.id]);
  await server("SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, 'MEMORY', $3::uuid[])", [u, randomUUID(), [m1.id]]);
  const at = async (when) => console.log('B', when, { note: await noteOf(u), described: (await contextsOf(u)).map((c) => c.description !== null), marks: (await rows('SELECT subject_kind AS k, count(*)::int AS n FROM cognition_private.suppression_marks WHERE user_id = $1 GROUP BY 1 ORDER BY 1', [u])).map((r) => `${r.k}:${r.n}`), run: (await rows('SELECT state FROM cognition_private.erasure_runs WHERE user_id = $1', [u])).map((r) => r.state) });
  await at('after the forgetting');
  const s2 = await newSession(u); const t3 = await said(u, s2, 'كلام جديد نضيف', 500); const m3 = fact();
  const old = (await contextsOf(u))[0];
  await complete(await claim(), { learned: [{ turnId: t3, command: command([m3]) }], contexts: [{ ...context(null, [memory(m3.id)]), id: old.id, created: false, description: 'وصف نضيف جديد' }], note: [line('ملحوظة نضيفة.', [m3.id])] });
  await at('after clean words were written');
  const run = (await rows("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1", [u]))[0].id;
  for (let n = 0; n < 60; n += 1) if ((await server("SELECT * FROM public.server_erase_cognitive_run_v1($1, 50)", [run]))[0].outcome !== "IN_PROGRESS") break; // as cognitive-erasure.worker.ts
  await at('after the physical erasure ran');
}
await erase();
await a.end();
