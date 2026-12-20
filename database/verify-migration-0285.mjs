// Real-PostgreSQL verifier for migration 0285 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 3, lane G): THE STEWARDSHIP WORLD
// READ WITHHOLDS EVERY BARRED SUBJECT. 0281's public.server_read_stewardship_world_v1 released a suppressed unit (and the
// units of a suppressed strand) with its id and committed text, listed evidence items about barred subjects, counted them,
// and named withheld topics and units in its acts; 0285 withholds each, and keeps 0284's TOPIC TEXT FORMAT 1 equal to the
// gist the world releases. Synthetic data only: no provider is called, every text is a placeholder token. Every scenario
// runs inside one transaction that is ROLLED BACK.
//
//   C1  catalogue: the world read SECURITY DEFINER, STABLE, owned by postgres, executable by service_role only (PUBLIC,
//       anon, authenticated: none); the topic text helper executed by no application role; the topic vector read's grants
//       unchanged; both readers carry 0285's edits and 0281's own bars
//   For each bar, the barred subject's id AND text are absent from the world read while an unbarred neighbour is present
//   (each row first shows the subject present before its bar - a positive control):
//   B1  UNIT            a suppressed unit attributed to a live topic: id and text absent; its neighbour unit present
//   B2  EMERGING_FOCUS  the units of a suppressed strand (their unit results' focus) absent; the topic's other units present
//   B3  SESSION         (0281, regression) the units of a suppressed conversation absent; the other conversation's present
//   B4  EVIDENCE        a released unit's evidence: an item about a suppressed topic (its id, its subjectThreadId) and an item
//                       resting on a suppressed unit absent; an item about the live topic present; personEvidenceItems
//                       counts only the released items
//   B5  GIST            a gist whose statement rests on a unit of a suppressed strand: absent from the world read AND from
//                       0284's TOPIC TEXT FORMAT 1 (the topic vector read's digest is of the name alone); the name present
//   B6  ACTS            an act's cuIds without a unit of a suppressed strand, its threadIds without a topic founded in a
//                       suppressed conversation; the act and its live topic present
//   B7  PAUSE           (DEC-08) a unit told while analysis was paused absent (id and text); a permitted one present
//   B8  WITHDRAW        (0283's lineage rule, PO finding F-1) a unit told before a withdrawal absent after the re-grant;
//                       a unit told after the re-grant present
//   F1  THE ACT FENCE (regression): a STEWARDSHIP act citing a suppressed unit is still DISCARDED_SUPPRESSED, nothing written
//   F2  THE STRAND FENCE (0285 section 3): a STEWARDSHIP act citing a unit of a released, unbarred strand is APPLIED (positive
//       control); once the strand is suppressed, an act citing that unit as its item's source, and one citing it as a reference,
//       are each DISCARDED_SUPPRESSED with nothing written; an act citing a neighbour unit of the same conversation is APPLIED
//   NC  NEGATIVE CONTROL: with 0285's predicates removed from the live world read and the helper (inside a rolled-back
//       transaction) B1, B2 and B4 - B8 leak again - the rows above fail without the fix
//   NC-F2  NEGATIVE CONTROL: with 0285's strand edit reverted in the live lineage fence (rolled back) F2 fails
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v).catch((e) => { if (process.env.VERIFY_DEBUG) console.error('SQLERR', e.code, e.message, e.detail ?? '', String(sql).slice(0, 110)); throw e; });
const rows = async (sql, v = []) => (await q(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9285';
const ACT = 'public.server_record_understanding_act_v1';
const WORLD = 'public.server_read_stewardship_world_v1(uuid,uuid,uuid)';
const TEXTS = 'cognition_private.stewardship_topic_texts_v1(uuid,uuid[])';
const VECTORS = 'public.server_read_stewardship_topic_vectors_v1(uuid,uuid[],text,integer)';
const FENCE = 'cognition_private.historical_lineage_fence_v1(uuid,uuid,uuid[],jsonb)';
const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return await rows(sql, v); } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function rolledBack(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
async function replica(work) {
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); } finally { await q("SET LOCAL session_replication_role = 'origin'"); }
}

// ----------------------------------------------------------------------------------------------------------- fixtures
const setMode = (u, responsibility, mode) => q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0285']);
async function person(modes = { STEWARDSHIP: 'ACTIVE' }) {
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
/** n USER turns, one unit each; every unit's committed text is its own placeholder token (`ph-` and 8 hex digits). */
async function units(u, s, n) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    const text = `ph-${unit.slice(0, 8)}`;
    sp += 1;
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at)
             VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4, clock_timestamp() + make_interval(secs => $5))`, [turn, s, u, text, sp]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, length($6::text), $6, sha256(convert_to($6, 'UTF8')), $7)`, [unit, u, s, turn, batch, text, sp]);
    out.push({ id: unit, sp, turn, s, batch, text });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
const unitResult = (u, unit, outcome, focus = null, thread = null) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '{}'::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, focus, thread]));
/** A strand (emerging focus) started at `unit`, with no topic of its own. */
async function strand(u, unit) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
           VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [id, u, unit.s, unit.id, unit.sp]));
  return id;
}
let placement = 0;
/** A topic established at `unit` (written around the triggers), 0281 / 0283's own shape. */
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
/**
 * The person and one conversation s of six units: topic A at x0, attended at x1 and (from a strand F of its own, the shape
 * of a strand an erased topic left behind) at x4; topic B at x2, attended at x3; x5 analysed, no topic.
 */
async function world() {
  const u = await person();
  const s = await newSession(u);
  const x = await units(u, s, 6);
  const A = await establishedTopic(u, x[0], 'اسم أ');
  await unitResult(u, x[1], 'ATTEND_EXISTING', A.focus, A.id);
  const B = await establishedTopic(u, x[2], 'اسم ب');
  await unitResult(u, x[3], 'ATTEND_EXISTING', B.focus, B.id);
  const F = await strand(u, x[4]);
  await unitResult(u, x[4], 'ATTEND_EXISTING', F, A.id);
  await unitResult(u, x[5], 'NO_THREAD_ACTION');
  return { u, s, x, A, B, F };
}
const EPISODE_SQL = `INSERT INTO cognition_private.conversation_episodes (id, user_id, session_id, episode_kind, call_id, ordinal, first_turn_id,
    last_turn_id, turn_count, user_turn_count, written_count, voice_note_count, started_at, last_activity_at, boundary_at, boundary_kind, silence_ms, rule_version)
    VALUES ($1, $2, $3, 'MESSAGE_RUN', NULL, 1, $1, $1, 1, 1, 1, 0, now() - interval '2 hours', now() - interval '90 minutes',
            now() - interval '80 minutes', 'SILENCE', 300000, 'EPISODE_V1')`;
/** An ended episode of the person NOW: one turn in a conversation of its own. */
async function episodeOf(u) {
  const s = await newSession(u);
  const [unit] = await units(u, s, 1);
  await q(EPISODE_SQL, [unit.turn, u, s]);
  return { id: unit.turn, s };
}
const pause = async (u) => (await server('SELECT * FROM public.server_pause_cognitive_analysis_v1($1, $2)', [u, randomUUID()]))[0].outcome;
const resume = async (u) => (await server('SELECT * FROM public.server_resume_cognitive_analysis_v1($1, $2)', [u, randomUUID()]))[0].outcome;
const withdraw = async (u) => (await server('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [u, randomUUID()]))[0].outcome;
const grant = async (u) => (await server('SELECT * FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), TEXT_VERSION]))[0].outcome;
const suppress = async (u, kind, ids) => (await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, randomUUID(), kind, ids]))[0].outcome;
const readWorld = async (u, ep) => (await server(`SELECT ${WORLD.replace(/\(.*/u, '')}($1, $2, $3) AS w`, [u, ep.s, ep.id]))[0].w;
const head = async (t) => (await one('SELECT cognition_private.revision_head_v1($1) h', [t])).h;
const basis = async (...ts) => Object.fromEntries(await Promise.all(ts.map(async (t) => [t, await head(t)])));
async function act(u, body) {
  const [r] = await server(`SELECT outcome, reason_code, revision_ids, established_thread_id FROM ${ACT}($1, $2::jsonb)`,
    [u, JSON.stringify({ actId: randomUUID(), reasonCode: 'VERIFY_0285', promptVersion: 'verify-0285', model: 'verify-0285', reasoningEffort: 'none', ...body })]);
  return r;
}
/** A STEWARDSHIP evidence item about `subject`, first told at `source`, citing `refs` (the person's words: STATED). */
const ev = (subject, source, { kind = 'TOPIC_NAME', cls = 'KNOWLEDGE', refs = [source], statement = null } = {}) => ({
  item: { itemId: randomUUID(), responsibility: 'STEWARDSHIP', itemClass: cls, itemKind: kind, subjectId: subject, sessionId: source.s, sourceCuId: source.id,
          promptVersion: 'verify-0285', references: refs.map((r) => ({ cuId: r.id, owner: 'STATED' })) },
  ...(statement === null ? {} : { statement }) });
/** An evidence item about `subject` citing `refs` (USER, STATED), written around the fences: the material a reader is given. */
async function item(u, subject, refs) {
  const id = randomUUID();
  await replica(async () => {
    await q(`INSERT INTO cognition_private.evidence_items (id, user_id, responsibility, item_class, item_kind, subject_id, session_id, source_cu_id, prompt_version,
               schema_version, recorded_xact, recorded_at)
             VALUES ($1, $2, 'INTERPRETATION', 'KNOWLEDGE', 'UNIT_ATTRIBUTION', $3, $4, $5, 'verify-0285', 1, txid_current(), clock_timestamp())`,
    [id, u, subject, refs[0].s, refs[0].id]);
    for (const [n, r] of refs.entries()) {
      await q(`INSERT INTO cognition_private.evidence_references (item_id, reference_ordinal, user_id, cu_id, span_start, span_end, speaker, owner, recorded_at)
               VALUES ($1, $2, $3, $4, 0, 1, 'USER', 'STATED', clock_timestamp())`, [id, n, u, r.id]);
    }
  });
  return id;
}
const topicOf = (world, id) => world.topics.find((t) => t.threadId === id);
const unitIds = (world, id) => (topicOf(world, id)?.units ?? []).map((x) => x.cuId).sort();
/** The id and the text of a unit are both absent from (or both present in) the whole world read. */
const released = (world, unit) => {
  const json = JSON.stringify(world);
  return [json.includes(unit.id), json.includes(unit.text)];
};

// ---------------------------------------------------------------------------------------------------------- scenarios
/**
 * F2's acts, a function of the world so that NC-F2 can run them again with the strand edit reverted: an act citing x4 while
 * its strand F is unbarred; F suppressed; an act citing x4 as its item's source; one citing it only as a reference; one
 * citing x1, a neighbour of the same conversation. Each outcome and how much of the act was written.
 */
async function strandFence(w) {
  const count = async () => (await one(`SELECT (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = $1)::int
      + (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1)::int AS n`, [w.u])).n;
  const rename = async (name, evidence) => {
    const before = await count();
    const r = await act(w.u, { kind: 'RENAME', author: 'STEWARDSHIP', episodeId: (await episodeOf(w.u)).id, threadId: w.A.id, name,
      basis: await basis(w.A.id), evidence });
    return [r, (await count()) - before];
  };
  const [applied] = await rename('اسم أول', ev(w.A.id, w.x[4]));
  assert.equal(await suppress(w.u, 'EMERGING_FOCUS', [w.F]), 'SUPPRESSED');
  const [asSource, writtenBySource] = await rename('اسم ثان', ev(w.A.id, w.x[4]));
  const [asReference, writtenByReference] = await rename('اسم ثالث', ev(w.A.id, w.x[0], { refs: [w.x[0], w.x[4]] }));
  const [neighbour, writtenByNeighbour] = await rename('اسم رابع', ev(w.A.id, w.x[1]));
  return { applied, asSource, writtenBySource, asReference, writtenByReference, neighbour, writtenByNeighbour };
}
// Each leak row is a function of (w, ep) so that NC can run it again with 0285's predicates removed.
const LEAK_ROWS = {
  async B1(w, ep) {
    assert.deepEqual(released(await readWorld(w.u, ep), w.x[1]), [true, true], 'before: the unit is released');
    assert.equal(await suppress(w.u, 'UNIT', [w.x[1].id]), 'SUPPRESSED');
    const after = await readWorld(w.u, ep);
    assert.deepEqual(released(after, w.x[1]), [false, false], 'a suppressed unit: neither its id nor its text');
    assert.deepEqual(released(after, w.x[0]), [true, true], 'its unbarred neighbour is released');
    assert.ok(unitIds(after, w.A.id).includes(w.x[0].id) && !unitIds(after, w.A.id).includes(w.x[1].id));
  },
  async B2(w, ep) {
    assert.deepEqual(released(await readWorld(w.u, ep), w.x[4]), [true, true], 'before: the strand’s unit is released');
    assert.equal(await suppress(w.u, 'EMERGING_FOCUS', [w.F]), 'SUPPRESSED');
    const after = await readWorld(w.u, ep);
    assert.deepEqual(released(after, w.x[4]), [false, false], 'a unit of a suppressed strand: neither its id nor its text');
    assert.deepEqual(unitIds(after, w.A.id), [w.x[0].id, w.x[1].id].sort(), 'the topic’s other units are released');
  },
  async B4(w, ep) {
    const C = await establishedTopic(w.u, (await units(w.u, w.s, 1))[0], 'اسم ج');
    const onLive = await item(w.u, w.A.id, [w.x[0]]);
    const onBarredTopic = await item(w.u, C.id, [w.x[0]]);
    const onBarredUnit = await item(w.u, w.A.id, [w.x[0], w.x[1]]);
    const evidenceOf = (world) => topicOf(world, w.A.id).units.find((x) => x.cuId === w.x[0].id).evidence.map((e) => e.itemId).sort();
    const before = await readWorld(w.u, ep);
    assert.deepEqual(evidenceOf(before), [onLive, onBarredTopic, onBarredUnit].sort(), 'before: every item listed');
    assert.equal(topicOf(before, w.A.id).personEvidenceItems, 2, 'before: two USER items about A');
    assert.equal(await suppress(w.u, 'THREAD', [C.id]), 'SUPPRESSED');
    assert.equal(await suppress(w.u, 'UNIT', [w.x[1].id]), 'SUPPRESSED');
    const after = await readWorld(w.u, ep);
    assert.deepEqual(evidenceOf(after), [onLive], 'an item about a suppressed topic or resting on a suppressed unit is not listed');
    const json = JSON.stringify(after);
    assert.ok(!json.includes(C.id) && !json.includes(onBarredTopic) && !json.includes(onBarredUnit), 'neither item nor the suppressed topic is named');
    assert.equal(topicOf(after, w.A.id).personEvidenceItems, 1, 'only the released item is counted');
  },
  async B5(w, ep) {
    const r = await act(w.u, { kind: 'REDESCRIBE', author: 'STEWARDSHIP', episodeId: (await episodeOf(w.u)).id, threadId: w.A.id, basis: await basis(w.A.id),
      evidence: ev(w.A.id, w.x[4], { kind: 'TOPIC_GIST', refs: [w.x[4], w.x[0]], statement: 'وصف اصطناعي' }) });
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    const digest = async () => (await server(`SELECT content_sha256 FROM ${VECTORS.replace(/\(.*/u, '')}($1, $2, 'text-embedding-3-small', 768)`, [w.u, [w.A.id]]))[0].content_sha256;
    const text = async () => (await one(`SELECT embedding_text t FROM ${TEXTS.replace(/\(.*/u, '')}($1, $2)`, [w.u, [w.A.id]])).t;
    assert.deepEqual([topicOf(await readWorld(w.u, ep), w.A.id).gist, await text(), await digest()],
      ['وصف اصطناعي', 'اسم أ\nوصف اصطناعي', sha('اسم أ\nوصف اصطناعي')], 'before: the gist is released and embedded');
    assert.equal(await suppress(w.u, 'EMERGING_FOCUS', [w.F]), 'SUPPRESSED');
    const after = topicOf(await readWorld(w.u, ep), w.A.id);
    assert.deepEqual([after.name, after.gist, await text(), await digest()], ['اسم أ', null, 'اسم أ', sha('اسم أ')],
      'a gist resting on a suppressed strand’s unit: absent from the world and from TOPIC TEXT FORMAT 1; the name released');
  },
  async B7(w, ep) {
    await pause(w.u);
    const [during] = await units(w.u, w.s, 1);
    await resume(w.u);
    await unitResult(w.u, during, 'ATTEND_EXISTING', w.A.focus, w.A.id);
    assert.equal((await one('SELECT analysis_permitted p FROM cognition_private.evidence_epochs WHERE evidence_id = $1', [during.turn])).p, false, 'told during the pause');
    const after = await readWorld(w.u, ep);
    assert.deepEqual(released(after, during), [false, false], 'a unit told while analysis was paused: neither its id nor its text');
    assert.deepEqual(released(after, w.x[0]), [true, true], 'a unit told while permitted is released');
  },
  async B8(w) {
    assert.deepEqual(released(await readWorld(w.u, await episodeOf(w.u)), w.x[0]), [true, true], 'before: released');
    assert.equal(await withdraw(w.u), 'WITHDRAWN');
    assert.equal(await grant(w.u), 'GRANTED');
    const [later] = await units(w.u, w.s, 1);
    await unitResult(w.u, later, 'ATTEND_EXISTING', w.A.focus, w.A.id);
    const after = await readWorld(w.u, await episodeOf(w.u));
    assert.ok(after, 'the world is read again after the re-grant');
    assert.deepEqual(released(after, w.x[0]), [false, false], 'a unit told before a withdrawal: neither its id nor its text, a re-grant notwithstanding');
    assert.deepEqual(released(after, later), [true, true], 'a unit told after the re-grant is released');
  },
  async B6(w, ep) {
    const s2 = await newSession(w.u);
    const [y] = await units(w.u, s2, 1);
    const D = await establishedTopic(w.u, y, 'اسم د');
    const relate = await act(w.u, { kind: 'RELATE', author: 'STEWARDSHIP', episodeId: (await episodeOf(w.u)).id, threadId: w.A.id, relatedThreadId: D.id,
      relation: 'RELATED', basis: await basis(w.A.id), evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_RELATION' }) });
    assert.equal(relate.outcome, 'APPLIED', JSON.stringify(relate));
    const move = await act(w.u, { kind: 'MOVE', author: 'STEWARDSHIP', episodeId: (await episodeOf(w.u)).id, toThreadId: w.B.id, subjects: [{ cuId: w.x[4].id }],
      basis: await basis(w.B.id), evidence: ev(w.A.id, w.x[0], { kind: 'UNIT_ATTRIBUTION' }) });
    assert.equal(move.outcome, 'APPLIED', JSON.stringify(move));
    const named = (world) => ({ threads: world.acts.flatMap((x) => x.threadIds), units: world.acts.flatMap((x) => x.cuIds), kinds: world.acts.map((x) => x.kind).sort() });
    const before = named(await readWorld(w.u, ep));
    assert.ok(before.threads.includes(D.id) && before.units.includes(w.x[4].id), 'before: the acts name D and x4');
    assert.equal(await suppress(w.u, 'SESSION', [s2]), 'SUPPRESSED');
    assert.equal(await suppress(w.u, 'EMERGING_FOCUS', [w.F]), 'SUPPRESSED');
    const after = await readWorld(w.u, ep);
    const n = named(after);
    assert.ok(!n.threads.includes(D.id), 'a topic founded in a suppressed conversation is not named by an act');
    assert.ok(!n.units.includes(w.x[4].id), 'a unit of a suppressed strand is not named by an act');
    assert.ok(!JSON.stringify(after).includes(D.id) && !JSON.stringify(after).includes(w.x[4].id), 'nowhere in the world');
    assert.deepEqual(n.kinds, ['MOVE', 'RELATE'], 'the acts themselves are still recorded');
    assert.ok(n.threads.includes(w.A.id) && n.threads.includes(w.B.id), 'their live topics are named');
  },
};

async function main() {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0285', { restore: () => q('RESET ROLE').catch(() => undefined) });
  const inner = report.section.bind(report);
  report.section = (name, body) => inner(name, async () => {
    try { return await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
  });

  await report.section('C1 catalogue: the world read service_role only, SECURITY DEFINER, STABLE; the helper of no application role; the vector read unchanged; both edited, 0281’s bars kept', async () => {
    for (const fn of [WORLD, VECTORS]) {
      const p = await one('SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, p.provolatile v FROM pg_proc p WHERE p.oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.d, p.o, p.v], [true, 'postgres', 's'], fn);
      assert.equal((await one("SELECT has_function_privilege('service_role', $1, 'EXECUTE') x", [fn])).x, true, `service_role ${fn}`);
      for (const role of ['anon', 'authenticated']) assert.equal((await one("SELECT has_function_privilege($1, $2, 'EXECUTE') x", [role, fn])).x, false, `${role} ${fn}`);
      assert.equal((await one(`SELECT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
          WHERE p.oid = $1::regprocedure AND x.grantee = 0) e`, [fn])).e, false, `PUBLIC ${fn}`);
    }
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one("SELECT has_function_privilege($1, $2, 'EXECUTE') x", [role, TEXTS])).x, false, `${role} ${TEXTS}`);
    }
    const world = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [WORLD])).s;
    const texts = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [TEXTS])).s;
    for (const marker of ['the units */', 'the gist */', 'the count */', 'the evidence */', "the acts' topics */", "the acts' units */"]) {
      assert.equal(world.split(`/* ISR-01 (0285): ${marker}`).length - 1, 1, `the world read carries "${marker}" once`);
    }
    assert.equal(world.split('withheld_unit AS MATERIALIZED').length - 1, 1);
    assert.equal(texts.split('withheld_unit AS MATERIALIZED').length - 1, 1);
    assert.equal(texts.split('/* ISR-01 (0285): the gist */').length - 1, 1);
    for (const bar of ["AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)",
      "AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = t.established_session_id)",
      "AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = u.session_id)"]) {
      assert.ok(world.includes(bar), `0281's bar kept: ${bar}`);
    }
  });

  await report.section('B1 UNIT: a suppressed unit’s id and text are absent from the world read; its unbarred neighbour present', () => rolledBack(async () => {
    const w = await world(); await LEAK_ROWS.B1(w, await episodeOf(w.u));
  }));
  await report.section('B2 EMERGING_FOCUS: the units of a suppressed strand are absent (id and text); the topic’s other units present', () => rolledBack(async () => {
    const w = await world(); await LEAK_ROWS.B2(w, await episodeOf(w.u));
  }));
  await report.section('B3 SESSION (0281, regression): the units of a suppressed conversation are absent; the other conversation’s present', () => rolledBack(async () => {
    const w = await world();
    const ep = await episodeOf(w.u);
    const s2 = await newSession(w.u);
    const [y] = await units(w.u, s2, 1);
    await unitResult(w.u, y, 'ATTEND_EXISTING', w.A.focus, w.A.id);
    assert.deepEqual(released(await readWorld(w.u, ep), y), [true, true], 'before: released');
    assert.equal(await suppress(w.u, 'SESSION', [s2]), 'SUPPRESSED');
    const after = await readWorld(w.u, ep);
    assert.deepEqual(released(after, y), [false, false], 'a suppressed conversation’s unit: neither id nor text');
    assert.deepEqual(released(after, w.x[0]), [true, true], 'the other conversation’s unit is released');
  }));
  await report.section('B4 EVIDENCE: an item about a suppressed topic or resting on a suppressed unit is neither listed nor counted; the live item listed', () => rolledBack(async () => {
    const w = await world(); await LEAK_ROWS.B4(w, await episodeOf(w.u));
  }));
  await report.section('B5 GIST: a gist resting on a suppressed strand’s unit is absent from the world read and from TOPIC TEXT FORMAT 1; the name present', () => rolledBack(async () => {
    const w = await world(); await LEAK_ROWS.B5(w, await episodeOf(w.u));
  }));
  await report.section('B6 ACTS: no act names a unit of a suppressed strand or a topic founded in a suppressed conversation; the acts and their live topics present', () => rolledBack(async () => {
    const w = await world(); await LEAK_ROWS.B6(w, await episodeOf(w.u));
  }));

  await report.section('B7 PAUSE (DEC-08): a unit told while analysis was paused is absent (id and text); a unit told while permitted present', () => rolledBack(async () => {
    const w = await world(); await LEAK_ROWS.B7(w, await episodeOf(w.u));
  }));
  await report.section('B8 WITHDRAW (0283’s lineage rule): a unit told before a withdrawal is absent after the re-grant; a unit told after it present', () => rolledBack(async () => {
    const w = await world(); await LEAK_ROWS.B8(w);
  }));

  await report.section('F1 the act fence (regression): a STEWARDSHIP act citing a suppressed unit is DISCARDED_SUPPRESSED, nothing written', () => rolledBack(async () => {
    const w = await world();
    assert.equal(await suppress(w.u, 'UNIT', [w.x[1].id]), 'SUPPRESSED');
    const count = async () => (await one(`SELECT (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = $1)::int
        + (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1)::int AS n`, [w.u])).n;
    const before = await count();
    const r = await act(w.u, { kind: 'RENAME', author: 'STEWARDSHIP', episodeId: (await episodeOf(w.u)).id, threadId: w.A.id, name: 'اسم أدق',
      basis: await basis(w.A.id), evidence: ev(w.A.id, w.x[1]) });
    assert.deepEqual([r.outcome, r.reason_code], ['DISCARDED_SUPPRESSED', 'ACT_EVIDENCE_REFUSED'], JSON.stringify(r));
    assert.equal(await count(), before, 'nothing of the act written');
  }));

  await report.section('F2 the strand fence: an act citing a unit of an unbarred strand APPLIED; of a suppressed strand (source or reference) DISCARDED_SUPPRESSED, nothing written; a neighbour of the same conversation APPLIED', () => rolledBack(async () => {
    const fence = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [FENCE])).s;
    assert.equal(fence.split("/* ISR-01 (0285): the unit's strand */").length - 1, 1, 'the lineage fence carries the strand edit once');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one("SELECT has_function_privilege($1, $2, 'EXECUTE') x", [role, FENCE])).x, false, `${role} ${FENCE}`);
    }
    for (const fn of ['cognition_private.knowledge_write_fence_v1()', 'cognition_private.evidence_fence_v1(uuid,uuid[],uuid[],jsonb,boolean)',
      'cognition_private.evidence_statement_fence_v1()']) {
      assert.ok(!(await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s.includes('ISR-01 (0285)'), `${fn} untouched`);
    }
    const f = await strandFence(await world());
    assert.equal(f.applied.outcome, 'APPLIED', `positive control: a unit of an unbarred strand may be cited ${JSON.stringify(f.applied)}`);
    assert.deepEqual([f.asSource.outcome, f.asSource.reason_code], ['DISCARDED_SUPPRESSED', 'ACT_EVIDENCE_REFUSED'], `source: ${JSON.stringify(f.asSource)}`);
    assert.equal(f.writtenBySource, 0, 'source: nothing of the act written');
    assert.deepEqual([f.asReference.outcome, f.asReference.reason_code], ['DISCARDED_SUPPRESSED', 'ACT_EVIDENCE_REFUSED'], `reference: ${JSON.stringify(f.asReference)}`);
    assert.equal(f.writtenByReference, 0, 'reference: nothing of the act written');
    assert.equal(f.neighbour.outcome, 'APPLIED', `a neighbour unit of the same conversation is still accepted ${JSON.stringify(f.neighbour)}`);
    assert.ok(f.writtenByNeighbour > 0, 'the neighbour act is written');
  }));

  await report.section('NC negative control: without 0285’s predicates (live world read and helper, rolled back) B1, B2, B4 - B8 leak again', () => rolledBack(async () => {
    const strip = (def) => def.replace(/\n\s*AND NOT EXISTS \(SELECT 1 FROM withheld_\w+ \w+ WHERE \w+\.id = [\w.]+\) \/\* ISR-01 \(0285\): [^*]*\*\//gu, '');
    for (const fn of [WORLD, TEXTS]) {
      const def = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
      const weakened = strip(def);
      assert.notEqual(weakened, def, `the control removes something from ${fn}`);
      assert.doesNotMatch(weakened, /\/\* ISR-01 \(0285\)/u, `every 0285 predicate removed from ${fn}`);
      await q(weakened);
    }
    for (const [name, row] of Object.entries(LEAK_ROWS)) {
      await q('SAVEPOINT nc');
      const w = await world();
      const e = await row(w, await episodeOf(w.u)).then(() => null, (err) => err);
      await q('ROLLBACK TO SAVEPOINT nc');
      await q('RESET ROLE');
      assert.ok(e instanceof assert.AssertionError, `${name} fails without 0285 (${e?.message ?? 'it passed'})`);
      console.log(`0285 NC ${name} fails without the fix: ${String(e.message).split('\n')[0]}`);
    }
  }));

  await report.section('NC-F2 negative control: with the strand edit reverted in the live lineage fence (rolled back) F2 fails', () => rolledBack(async () => {
    const def = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [FENCE])).d;
    const reverted = def.replace(/\n\s*\/\* ISR-01 \(0285\): the unit's strand \*\/\n[^;]*;/u, '');
    assert.notEqual(reverted, def, 'the control removes the strand edit');
    assert.doesNotMatch(reverted, /ISR-01 \(0285\)|EMERGING_FOCUS/u, 'nothing of the edit is left');
    await q(reverted);
    const f = await strandFence(await world());
    assert.equal(f.applied.outcome, 'APPLIED', 'the positive control holds without the edit too');
    assert.deepEqual([f.asSource.outcome, f.asReference.outcome], ['APPLIED', 'APPLIED'],
      `without the edit the source citation and the reference citation of a suppressed strand's unit are each applied (${JSON.stringify([f.asSource, f.asReference])})`);
    assert.ok(f.writtenBySource > 0 && f.writtenByReference > 0, 'and each written');
    console.log('0285 NC F2 fails without the fix: the source act and the reference act are each APPLIED and written');
  }));

  const summary = report.print();
  await a.end();
  if (summary.failed > 0) {
    console.error(`verify-migration-0285 FAILED: ${summary.failed} of ${summary.total}`);
    process.exitCode = 1;
  } else {
    console.log(`verify-migration-0285: every check passed (${summary.total})`);
  }
}

main().catch(async (error) => {
  console.error('verify-migration-0285 FAILED');
  console.error(error);
  await a.end().catch(() => undefined);
  process.exitCode = 1;
});
