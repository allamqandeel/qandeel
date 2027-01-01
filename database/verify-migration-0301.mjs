// Real-PostgreSQL verifier for migration 0301 (ISR-01 ARC 2 / Stage 5): what was forgotten is withheld in every form it is stored in.
// Synthetic data only.
//   C0  catalogue: default-deny; the server's own call reader only
//   Q1  a strand's and a topic's grounding words are given as their unit is shown; the unrelated ones stay; the mark is cited as the mark
//   M1  a Memory whose every message was named in full, or that is a copy of the very words named, is served nowhere; one with other words in its message, or another message, stays
//   R1  a Reading resting only on such Memories is not given; one with another support too since 0307; one resting on none of it stays
//   P1  the previous path: a person who was never on the unified one has their words withheld the same way, and a message holding them is not read
//   L1  a call's own understanding: nothing before a forgetting; after it, its instant and the subjects heard before it only
//   N1  NEGATIVE CONTROL: the evidence reader as it was gives the forgotten words, and Q1 sees it
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, activate, call, capture, erase, exchange, fact, finalize, newSession, one, person, q, replica, rows, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';
import { holder0329 } from './r3-0329-anchor.mjs'; // R3 WP4-B (0329, declared: one shared body for one message or many)

const MARK = '[removed at their request]';
const NEW = ['cognition_private.withheld_memories_v1(uuid)', 'cognition_private.reading_withheld_v1(uuid,uuid)', 'public.server_call_attention_withheld_v1(uuid,uuid)'];
let position = 0;
/** A committed unit of one message, a reference in it (its first word), its strand and its topic. */
async function grounded(u, s, turnId, content) {
  const [batch, cu, handle, focus, thread] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const word = content.split(' ')[0];
  position += 1;
  await replica(async () => {
    await q('INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp, same_sp_event_sequence) VALUES ($1, $2, 1, 1) ON CONFLICT DO NOTHING', [s, u]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turnId, Buffer.from(turnId)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, $6, $7, sha256(convert_to($7, 'UTF8')), $8)`, [cu, u, s, turnId, batch, content.length, content, position]);
    await q('INSERT INTO public.conversation_reference_handles (id, user_id, session_id, first_cu_id, first_sp, first_event_sequence) VALUES ($1, $2, $3, $4, $5, 1)', [handle, u, s, cu, position]);
    await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position, same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
             VALUES ($1, 0, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [cu, u, s, position, word, word.length, handle]);
    await q('INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)', [focus, u, s, handle, cu, position]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp, established_event_sequence, establishment_path)
             VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [thread, u, focus, s, cu, position]);
    await q('INSERT INTO public.conversation_world_thread_identity_clocks (user_id, current_version) VALUES ($1, 1) ON CONFLICT (user_id) DO UPDATE SET current_version = public.conversation_world_thread_identity_clocks.current_version + 1', [u]);
    await q("INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface, source_kind) VALUES ($1, 0, $2, $3, $4, 0, $5, 'ESTABLISHMENT')", [thread, u, s, cu, word]);
  });
  return { cu, handle, thread, word };
}
const surfaces = async (u, s) => (await rows('SELECT reference_handles AS h FROM public.get_conversation_focus_runtime_context_v1($1, $2)', [s, u]))[0].h.flatMap((h) => h.grounding.map((g) => g.exact_surface));
/** The matter in `matter` (all of it) is asked to be forgotten, confirmed and named. */
async function forget(u, s, memoryId, words) {
  const asked = await turn(u, s, { content: 'انسى الموضوع ده', status: 'GENERATING' });
  await finalize(u, s, asked, { outcome: 'FORGOTTEN', target: memoryId });
  const scope = (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 60000) AS r', [u]))[0].r;
  assert.ok(scope, 'a forgetting waits for its words whoever the person is');
  assert.equal((await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb) AS r', [scope.scopeId, u, scope.originTurnIds,
    JSON.stringify([{ turnId: asked, start: null, end: null }, ...words])]))[0].r === 'READ_AGAIN', false);
  return asked;
}
const span = (turnId, content, part = content) => ({ turnId, start: content.indexOf(part), end: content.indexOf(part) + part.length });
const servable = async (u, ids) => (await rows('SELECT unnest AS id FROM unnest(ARRAY(SELECT cognition_private.servable_memory_ids_v1($1, $2::uuid[])))', [u, ids])).map((r) => r.id).sort();

async function catalogue(report) {
  await section(report, 'C0 catalogue', async () => {
    for (const f of NEW) {
      const acl = await one("SELECT pg_get_userbyid(p.proowner) AS owner, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS person, has_function_privilege('service_role', p.oid, 'EXECUTE') AS server FROM pg_proc p WHERE p.oid = $1::regprocedure", [f]);
      assert.deepEqual(acl, { owner: 'postgres', anon: false, person: false, server: f.startsWith('public.') }, f);
    }
  });
}

const SECRET = 'المطعم القديم وصاحبه';
const PLAIN = 'هدى بتدرس صيدلة';
async function story(u) {
  const s = await newSession(u);
  const [t1, t2, t3] = [await exchange(u, s, SECRET), await exchange(u, s, PLAIN), await exchange(u, s, `${SECRET} وكمان بحب البحر`)];
  const [alone, other, mixed, told] = [fact(), fact(), fact(), fact()];
  await capture(u, s, t1, [alone, told]);
  await capture(u, s, t2, [other]);
  const copy = { id: randomUUID(), content: `${SECRET}.` };
  await capture(u, s, t3, [mixed, copy]);
  const [g1, g2] = [await grounded(u, s, t1, SECRET), await grounded(u, s, t2, PLAIN)];
  return { u, s, t1, t2, t3, alone, other, mixed, copy, told, g1, g2 };
}

async function quotes(report, who, name) {
  await section(report, name, async () => {
    const x = await story(await who());
    assert.deepEqual((await surfaces(x.u, x.s)).sort(), [x.g1.word, x.g2.word].sort());
    await forget(x.u, x.s, x.told.id, [span(x.t1, SECRET), span(x.t3, `${SECRET} وكمان بحب البحر`, SECRET)]);
    assert.deepEqual((await surfaces(x.u, x.s)).sort(), [MARK, x.g2.word].sort(), 'its quote is withheld; the unrelated one stays');
    const topics = JSON.stringify(await rows('SELECT * FROM public.get_conversation_thread_identity_dossier_page_v1($1, (SELECT c.current_version FROM public.conversation_world_thread_identity_clocks c WHERE c.user_id = $1), NULL, 64)', [x.u]));
    assert.equal(topics.includes(x.g1.word) || topics.includes(SECRET), false, "a topic's own evidence");
    assert.ok(topics.includes(MARK) && topics.includes(PLAIN), 'the unrelated topic is whole');
    // M1 / R1
    assert.deepEqual(await servable(x.u, [x.alone.id, x.other.id, x.mixed.id, x.copy.id, x.told.id]), [x.other.id, x.mixed.id].sort(), 'only what rests wholly on forgotten words is gone');
    const supplied = (await server("SELECT subject_id AS id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2::uuid[])", [x.u, [x.alone.id, x.other.id, x.mixed.id]])).map((r) => r.id).sort();
    assert.deepEqual(supplied, [x.other.id, x.mixed.id].sort(), 'the one supply filter, whichever path asks');
    const own = (await server("SELECT subject_id AS id FROM public.server_cognition_suppression_filter_v1($1, 'MEMORY', $2::uuid[])", [x.u, [x.alone.id]])).map((r) => r.id);
    // RE-ANCHORED by Protection & Memory Control (0318, 2026-12-28; declared, the Product Owner's decision 3): what rests wholly on forgotten words is not shown to
    // the person either (0301 left their own list as it was).
    assert.deepEqual(own, [], "the person's own list does not show it");
    assert.equal((await one('SELECT status FROM public.memories WHERE id = $1', [x.alone.id])).status, 'ACTIVE', 'nothing is deleted');
    const reading = async (memories) => {
      const id = randomUUID();
      await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids)
        VALUES ($1, $2, 'قراءة اصطناعية', 'BEHAVIORAL', 'GENERAL', 'عام', 'SYSTEM_GENERATED', 'ACTIVE', $3::text[])`, [id, x.u, memories.map((m) => `memory:${m.id}`)]));
      return (await one('SELECT cognition_private.reading_withheld_v1($1, $2) AS w', [x.u, id])).w;
    };
    assert.equal(await reading([x.alone, x.told]), true, 'a Reading resting only on what was forgotten');
    assert.equal(await reading([x.alone, x.other]), true, 'and one with another support: since 0307 one forgotten support is enough');
    assert.equal(await reading([x.other, x.mixed]), false, 'a Reading resting on none of it stays');
    // the person's own words are as they were
    assert.equal((await one('SELECT content FROM public.conversation_turns WHERE id = $1', [x.t1])).content, SECRET);
    const begun = (await server('SELECT public.server_read_begin_v1($1, $2::uuid[]) AS r', [x.u, [x.t1]]))[0].r;
    assert.equal(begun.withheld, true, 'a message holding forgotten words is not read');
    assert.equal((await server('SELECT public.server_read_begin_v1($1, $2::uuid[]) AS r', [x.u, [x.t2]]))[0].r.withheld, false);
  });
}

async function live(report) {
  await section(report, "L1 a call's own understanding", async () => {
    const u = await unifiedPerson();
    const s = await newSession(u);
    const c = await call(u, s);
    const read = async (who = u) => (await server('SELECT public.server_call_attention_withheld_v1($1, $2) AS r', [who, c]))[0].r;
    assert.deepEqual(await read(), { at: null, subjects: [] });
    const t = await exchange(u, s, SECRET);
    const m = fact();
    await capture(u, s, t, [m]);
    await forget(u, s, m.id, [span(t, SECRET)]);
    const after = await read();
    assert.match(after.at, /^\d{4}-\d\d-\d\dT/u);
    assert.deepEqual(after.subjects, []);
    assert.equal((await read(await person())).at, null, 'another person is told nothing');
  });
}

async function control(report) {
  await section(report, 'N1 NEGATIVE CONTROL: the reader as it was gives the forgotten words', async () => {
    const x = await story(await unifiedPerson());
    await forget(x.u, x.s, x.told.id, [span(x.t1, SECRET)]);
    await q('BEGIN');
    const now = (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [await holder0329(rows, 'public.get_conversation_focus_runtime_context_v1(uuid,uuid)')])).d;
    const was = now.replace('CASE WHEN w.id IS NOT NULL THEN cognition_private.withheld_mark_v1() ELSE r.anchor_text END', 'r.anchor_text').replace('cognition_private.shown_unit_v1(p_user_id, r.cu_id, r.anchor_text)', 'r.anchor_text');
    assert.notEqual(was, now);
    await q(was);
    const given = (await rows('SELECT reference_handles AS h FROM public.get_conversation_focus_runtime_context_v1($1, $2)', [x.s, x.u]))[0].h;
    await q('ROLLBACK');
    assert.ok(JSON.stringify(given).includes(x.g1.word), 'the defect is seen');
    assert.ok(!(await surfaces(x.u, x.s)).includes(x.g1.word));
  });
}

runVerifier('0301', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0301', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('catalogue'); await catalogue(report);
  setStage('unified'); await quotes(report, unifiedPerson, 'Q1 / M1 the unified path');
  setStage('previous'); await quotes(report, async () => { const u = await person(); await activate(u); return u; }, 'P1 the previous path: never on the unified one');
  setStage('live'); await live(report);
  setStage('control'); await control(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
