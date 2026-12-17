// Real-PostgreSQL verifier for migration 0238 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.3: evidence & ownership).
// Synthetic data only: no provider is called and no text of any real conversation exists in this file.
//
//   C0  catalogue: the two evidence tables default-deny, postgres-owned, RLS on, no application-role privilege, registered
//       ACCOUNT_CASCADE with a cascading key to the account and to the cited unit; the writer a definer, service_role's only;
//       the cognition_private internals no role's; the 0236 write fence on both tables with its declared lineage; the item
//       refusal and the shadow comparison DEFERRED constraint triggers; appending the only write
//   O1  OWNER ON EVERY REFERENCE: each stored reference carries its owner, and its speaker is the cited unit's (a writer
//       cannot claim it); an absent owner, a span outside the unit, another person's unit: nothing recorded
//   G2  A1-G2: an item resting only on PROPOSED, only HYPOTHETICAL, only INFERRED, or on those three together is REFUSED
//       (nothing recorded, the decision record REJECTED with its reason); with one person-owned reference it is recorded
//   D1  the refusal is the DATABASE's: an item written directly by the table owner (no writer) resting only on INFERRED is
//       refused at its commit; a person-owned one commits; a reference added to a recorded item later is refused (sealed)
//   G3  A1-G3: an IDENTITY decision resting only on QANDEEL's units is refused; with the person's stated words it stands
//   G5  A1-G5 (annex): an item whose only support is QANDEEL's own earlier reply is refused, whatever owner it claims
//   M3  A2-M3 / FIX-02: QANDEEL's words never carry a person's owner; CONFIRMED only by a named route, in a LATER turn of
//       the person, of an earlier reference that is not itself a confirmation or a denial; an owner is never rewritten
//   S1  the ACTIVATION MODES: LEGACY writes nothing at all (NOT_ACTIVE); HELD records the work as owed and nothing else;
//       SHADOW computes the full verdict and keeps only the decision record; ACTIVE records; a replay answers the same; an
//       item id of another person is refused
//   U1  units are evidence independently of interpretation: a unit the present chain committed with the provider-free
//       uncertain outcome is citable; a refused item leaves the units it cites untouched
//   F1  the 0236 fences cover the new tables: a cited unit of a barred conversation discards the item (ACTIVE and SHADOW);
//       an item begun before a consent act is discarded (consent changed)
//   L1  THE LEGACY PATH UNCHANGED: under LEGACY the present exchange chain and the present identity decisions write
//       exactly the rows they wrote before and nothing of 0238; under SHADOW the same rows, plus one content-free comparison
//       per identity decision (A1-G3 on real use: REJECTED when it rests on QANDEEL's units only); none under ACTIVE, where
//       (with 0252, DEC-10 / §9.3) the present writer of INTERPRETATION is stopped: the units commit uncertain, nothing more
//   R1  a TOPIC erasure (0237) erases the topic's identity decision and the item about it, whole, with their references;
//       an item citing only the units the erasure suppresses, and an unrelated item, are kept; the units are kept
//   R2  a CONVERSATION erasure (0237) erases every item begun in it or citing only its units, whole; one ALSO citing another
//       conversation is kept on that evidence (DEC-05, 0247); the other conversation's item and units are kept
//   R3  the 30-DAY erasure after a withdrawal (0237, OD-1) erases every evidence item of the person; units and the
//       content-free decision records are kept
//   N1  NEGATIVE CONTROL: the item refusal without its A1-G2 rule records an item resting only on INFERRED
//   N2  NEGATIVE CONTROL: without the owner/speaker rule QANDEEL's words could be stored as the person's (A2-M3) - and the
//       identity decision on QANDEEL's units only is STILL refused by A1-G3's own check
//   N3  NEGATIVE CONTROL: 0237's erasure without 0238's two edits reports a topic ERASED and leaves the topic's items
//   E1  the account erasure removes every evidence item, reference and decision record of the account; nothing remains
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const TABLES = ['evidence_items', 'evidence_references'];
const WRITER = 'public.server_record_evidence_item_v1(uuid,jsonb)';
const FENCES = {
  'cognition_private.evidence_items': ['CU:source_cu_id', 'SESSION:session_id'],
  'cognition_private.evidence_references': ['LINEAGE_CU:cu_id'],
};
const ONLY_PHI = 'EVIDENCE_ITEM_RESTS_ONLY_ON_PROPOSED_HYPOTHETICAL_INFERRED';
const IDENTITY_ON_QANDEEL = 'EVIDENCE_IDENTITY_ON_QANDEEL_UNITS_ONLY';

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = [], c = a) {
  await c.query('SET ROLE service_role');
  try { return (await c.query(sql, v)).rows; } finally { await c.query('RESET ROLE').catch(() => undefined); }
}
async function asPerson(u, sql, v = []) {
  await q('SET ROLE authenticated');
  await q("SELECT set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: u, role: 'authenticated' })]);
  try { return await rows(sql, v); } finally {
    await q('RESET ROLE').catch(() => undefined);
    await q("SELECT set_config('request.jwt.claims', '', false)").catch(() => undefined);
  }
}
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** Committed units of the session (the owner's fixture write, as verify-migration-0236.mjs): one turn per entry, in order. */
async function units(u, s, specs) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (const spec of specs) {
    const [role, text] = typeof spec === 'string' ? [spec, 'synthetic words'] : spec;
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, $4, 'COMPLETED', $5)", [turn, s, u, role, text]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256(convert_to($6, 'UTF8')), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
    [batch, u, s, turn, Buffer.from(`${s}:${turn}`), text]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, $7, $8, sha256(convert_to($8, 'UTF8')), $9)`,
    [unit, u, s, turn, batch, role, Array.from(text).length, text, sp]);
    out.push({ id: unit, sp, turn, role, length: Array.from(text).length });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
const setMode = (u, responsibility, mode) =>
  q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0238']);
/** One item through the writer (service_role), each call its own transaction (the deferred refusal runs at its commit). */
async function record(u, item, c = a) {
  const [r] = await server('SELECT outcome, reason_code, item_id FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(item)], c);
  return r;
}
const ref = (unit, owner, extra = {}) => ({ cuId: unit.id, owner, ...extra });
const item = (references, extra = {}) => ({ itemId: randomUUID(), responsibility: 'INTERPRETATION', itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_FACT',
  promptVersion: 'verify-0238-v1', references, ...extra });
const stored = async (id) => rows(`SELECT reference_ordinal AS n, speaker, owner, span_start, span_end, confirmation_route AS route, confirms_ordinal AS confirms
                                     FROM cognition_private.evidence_references WHERE item_id = $1 ORDER BY reference_ordinal`, [id]);
const itemCount = async (u) => Number((await one('SELECT count(*) n FROM cognition_private.evidence_items WHERE user_id = $1', [u])).n);
const refCount = async (u) => Number((await one('SELECT count(*) n FROM cognition_private.evidence_references WHERE user_id = $1', [u])).n);
const decisions = async (u) => rows(`SELECT responsibility, mode, decision_kind AS kind, outcome, reason_code AS reason
                                       FROM cognition_private.decision_records WHERE user_id = $1 ORDER BY recorded_at, id`, [u]);
async function expectRefused(u, it, reason) {
  const before = [await itemCount(u), await refCount(u)];
  const r = await record(u, it);
  assert.deepEqual([r.outcome, r.reason_code, r.item_id], ['REJECTED', reason, null], `refused: ${reason}`);
  assert.deepEqual([await itemCount(u), await refCount(u)], before, `${reason}: nothing of the item is recorded`);
}
async function expectApplied(u, it) {
  const r = await record(u, it);
  assert.deepEqual([r.outcome, r.reason_code, r.item_id], ['APPLIED', null, it.itemId], 'recorded');
  return r;
}
/** An ACTIVE person with a session and units [USER, ASSISTANT, USER, ASSISTANT]. */
async function activePerson(specs = ['USER', 'ASSISTANT', 'USER', 'ASSISTANT']) {
  const u = await person();
  const s = await newSession(u);
  await setMode(u, 'INTERPRETATION', 'ACTIVE');
  return { u, s, us: await units(u, s, specs) };
}

// ------------------------------------------------------------------------- the present chain (verify-migration-0236.mjs's path)
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
async function exchange(u, s) {
  await q("UPDATE public.conversation_turns SET created_at = created_at - interval '2 days' WHERE user_id = $1", [u]);
  const userTurn = randomUUID();
  const assistantTurn = randomUUID();
  await asPerson(u, 'SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, s, 'fixture: a written message', null]);
  await server('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [s, u, userTurn, ...ROUTE]);
  await server('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [s, u, userTurn, assistantTurn, 'fixture: a reply', 'ALLOW', randomUUID(), null, null, null]);
  await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = ANY($1::uuid[])', [[userTurn, assistantTurn]]);
  return { u, s, userTurn, assistantTurn, content: 'fixture: a written message', reply: 'fixture: a reply' };
}
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const EXCHANGE_SQL = (() => {
  const jsonb = new Set([6, 7, 8, 9, 10, 13, 14, 15, 16, 17]);
  return `SELECT * FROM public.server_commit_finalized_exchange_v1(${Array.from({ length: 44 }, (_, i) => (jsonb.has(i + 1) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',')})`;
})();
function payload(content, unitId, uncertain) {
  return {
    units: [{ unit_id: unitId, span_start: 0, span_end: Array.from(content).length }],
    bundles: [{ unit_id: unitId, functions: [uncertain ? 'FUNCTION_UNRESOLVED' : 'INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [],
      claim_attributions: [], attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: uncertain ? 'UNRESOLVED_ATTENTION' : 'INCIDENTAL_OR_SUBORDINATE',
        emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: unitId, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: unitId, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: unitId, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
async function commitExchange(e, { uncertain = false } = {}) {
  const u = payload(e.content, randomUUID(), uncertain);
  const r = payload(e.reply, randomUUID(), uncertain);
  const clock = await one('SELECT (SELECT nullif(current_sp, 0) FROM public.session_semantic_clocks WHERE session_id = $1) AS sp', [e.s]);
  const world = await one('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [e.u]);
  return (await server(EXCHANGE_SQL, [null, e.s, e.u, e.userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, randomUUID(), JSON.stringify(r.units), JSON.stringify(r.bundles),
    JSON.stringify(r.threads), JSON.stringify(r.lifecycles), JSON.stringify(r.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, 'live-focus-reducer-v1', clock.sp, world.v]))[0];
}
/** Everything the present chain left for the exchange, without ids or instants (what LEGACY and SHADOW must write alike). */
async function chainShape(e) {
  return rows(`SELECT u.source_role, u.committed_text, u.session_position, f.functions, f.sequence_position,
                      (SELECT count(*)::int FROM public.conversation_thread_semantic_unit_results t WHERE t.cu_id = u.id) AS thread_rows
                 FROM public.conversation_units u LEFT JOIN public.conversation_unit_focus_semantics f ON f.cu_id = u.id
                WHERE u.source_turn_id IN ($1, $2) ORDER BY u.session_position`, [e.userTurn, e.assistantTurn]);
}

// -------------------------------------------------------- a present identity decision (0070's identity evidence rows)
/** The present path's supporting rows of one topic (written around their triggers, committed): focus semantics and a
 *  reference resolution per cited unit, the topic itself. Returns the topic id. */
async function legacyTopic(u, s, cited) {
  const [thread, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  for (const unit of cited) {
    await q(`INSERT INTO public.conversation_unit_focus_semantics (cu_id, focus_commit_batch_id, user_id, session_id, session_position, same_sp_event_sequence,
               functions, sequence_position) VALUES ($1, gen_random_uuid(), $2, $3, $4, 1, ARRAY['INFORM_REPORT'], 'UNMARKED')`, [unit.id, u, s, unit.sp]);
    await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position, same_sp_event_sequence,
               anchor_text, anchor_occurrence, span_start, span_end, state) VALUES ($1, 0, $2, $3, $4, 1, 'synthetic', 1, 0, 9, 'UNRESOLVED')`, [unit.id, u, s, unit.sp]);
  }
  await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
           VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, cited[0].id, cited[0].sp]);
  await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
             established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [thread, u, focus, s, cited[0].id, cited[0].sp]);
  await q('COMMIT');
  return thread;
}
/** The identity decision itself: its identity evidence rows, written with every trigger on, in one committed transaction. */
async function legacyIdentityDecision(u, s, thread, cited, kind = 'ESTABLISHMENT') {
  await q('BEGIN');
  try {
    // As 0070's writer: the decision's rows continue the topic's evidence ordinals.
    const next = Number((await one('SELECT coalesce(max(evidence_ordinal) + 1, 0) AS n FROM public.conversation_thread_identity_evidence WHERE thread_id = $1', [thread])).n);
    for (const [i, unit] of cited.entries()) {
      await q(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface, source_kind)
               VALUES ($1, $2, $3, $4, $5, 0, 'synthetic', $6)`, [thread, next + i, u, s, unit.id, kind]);
    }
    await q('COMMIT');
  } catch (e) { await q('ROLLBACK'); throw e; }
}
const identityShape = async (thread) => rows(`SELECT evidence_ordinal, reference_index, exact_surface, source_kind
                                                FROM public.conversation_thread_identity_evidence WHERE thread_id = $1 ORDER BY evidence_ordinal`, [thread]);

// ------------------------------------------------------------------------------------------------------------ catalogue
async function catalogue(report) {
  await report.section('C0 catalogue: default-deny, registered, cascading, the writer, the fences, the deferred refusals, append-only', async () => {
    for (const t of TABLES) {
      assert.deepEqual(await one('SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = $1::regclass', [`cognition_private.${t}`]),
        { rls: true, owner: 'postgres' }, `${t} default-deny`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await one("SELECT has_table_privilege($1, $2, 'SELECT,INSERT,UPDATE,DELETE') p", [role, `cognition_private.${t}`])).p, false, `${role} on ${t}`);
      }
      assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [`cognition_private.${t}`]))?.coverage,
        'ACCOUNT_CASCADE', `${t} registered for the account erasure`);
      const keys = await rows(`SELECT confrelid::regclass::text target, confdeltype d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY 1`,
        [`cognition_private.${t}`]);
      assert.ok(keys.length >= 2 && keys.every((k) => k.d === 'c'), `${t}: every key cascades (${JSON.stringify(keys)})`);
      assert.ok(keys.some((k) => k.target === 'users'), `${t} references the account`);
    }
    assert.ok((await rows("SELECT 1 FROM pg_constraint WHERE conrelid = 'cognition_private.evidence_references'::regclass AND confrelid = 'public.conversation_units'::regclass AND confdeltype = 'c'")).length === 1,
      'a reference cites a committed unit and leaves with it');
    const w = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
      array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [WRITER]);
    assert.deepEqual(w, { d: true, o: 'postgres', s: true, au: false, an: false, cfg: 'search_path=""' }, 'the writer is service_role\'s only');
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal');
    const fences = await rows(`SELECT n.nspname || '.' || c.relname AS rel, t.tgtype, t.tgenabled, encode(t.tgargs, 'escape') AS args
                                 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
                                WHERE NOT t.tgisinternal AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure
                                  AND n.nspname = 'cognition_private'
                                  -- DECLARED (ISR-01 WP1.1, 0242): the ledger is fenced likewise, proven by verify-migration-0242.mjs.
                                  -- DECLARED (ISR-01 WP1.7, 0243): its knowledge vectors, proven by verify-migration-0243.mjs.
                                  AND c.relname NOT IN ('understanding_revisions', 'knowledge_embeddings') ORDER BY 1`);
    assert.deepEqual(fences.map((f) => f.rel), Object.keys(FENCES).sort(), 'the 0236 write fence covers both new knowledge tables');
    for (const f of fences) {
      assert.equal(f.tgtype, 7, `${f.rel}: BEFORE INSERT FOR EACH ROW`);
      assert.equal(f.tgenabled, 'O', `${f.rel}: enabled`);
      assert.deepEqual(f.args.split('\\000').filter(Boolean), FENCES[f.rel], `${f.rel}: its declared lineage`);
    }
    const deferred = await rows(`SELECT tgrelid::regclass::text rel, tgname, tgdeferrable d, tginitdeferred i, tgenabled e FROM pg_trigger
      WHERE NOT tgisinternal AND tgfoid IN ('cognition_private.assert_evidence_item_supported_v1()'::regprocedure,
                                            'cognition_private.shadow_legacy_identity_ownership_v1()'::regprocedure) ORDER BY 2`);
    assert.deepEqual(deferred, [
      { rel: 'conversation_thread_identity_evidence', tgname: 'conversation_thread_identity_evidence_shadow_ownership', d: true, i: true, e: 'O' },
      { rel: 'cognition_private.evidence_items', tgname: 'evidence_items_supported', d: true, i: true, e: 'O' }], 'the refusal and the comparison run at commit');
    for (const t of TABLES) {
      assert.equal(Number((await one(`SELECT count(*) n FROM pg_trigger WHERE NOT tgisinternal AND tgrelid = $1::regclass
        AND tgfoid = 'cognition_private.guard_append_only_v1()'::regprocedure AND (tgtype & 24) = 24`, [`cognition_private.${t}`])).n), 1, `${t} append-only`);
    }
  });
}

// ----------------------------------------------------------------------------------------------------------- behaviour
async function behaviour(report) {
  await report.section('O1 owner on every reference; the speaker is the unit\'s; absent owner / span outside / another person\'s unit refused', async () => {
    const { u, us } = await activePerson([['USER', 'my sister moved to Alexandria'], 'ASSISTANT']);
    const it = item([ref(us[0], 'STATED', { spanStart: 3, spanEnd: 9 }), ref(us[1], 'PROPOSED')]);
    await expectApplied(u, it);
    assert.deepEqual(await stored(it.itemId), [
      { n: 0, speaker: 'USER', owner: 'STATED', span_start: 3, span_end: 9, route: null, confirms: null },
      { n: 1, speaker: 'ASSISTANT', owner: 'PROPOSED', span_start: null, span_end: null, route: null, confirms: null }], 'each reference with its owner');
    assert.equal(Number((await one(`SELECT count(*) n FROM cognition_private.evidence_references r WHERE r.user_id = $1 AND r.owner IS NULL`, [u])).n), 0);
    assert.deepEqual((await decisions(u)).at(-1), { responsibility: 'INTERPRETATION', mode: 'ACTIVE', kind: 'EVIDENCE_ITEM', outcome: 'APPLIED', reason: null });
    await expectRefused(u, item([{ cuId: us[0].id }]), 'EVIDENCE_OWNER_ABSENT');
    await expectRefused(u, item([ref(us[0], 'SAID_SO')]), 'EVIDENCE_OWNER_ABSENT');
    await expectRefused(u, item([ref(us[0], 'STATED', { spanStart: 20, spanEnd: 40 })]), 'EVIDENCE_SPAN_OUTSIDE_UNIT');
    await expectRefused(u, item([ref(us[0], 'STATED', { spanStart: 4 })]), 'EVIDENCE_SPAN_OUTSIDE_UNIT');
    const other = await activePerson(['USER']);
    await expectRefused(u, item([ref(other.us[0], 'STATED')]), 'EVIDENCE_UNIT_NOT_THE_PERSONS');
    await expectRefused(u, item([]), 'EVIDENCE_ITEM_WITHOUT_REFERENCE');
    assert.deepEqual((await decisions(u)).at(-1), { responsibility: 'INTERPRETATION', mode: 'ACTIVE', kind: 'EVIDENCE_ITEM', outcome: 'REJECTED',
      reason: 'EVIDENCE_ITEM_WITHOUT_REFERENCE' }, 'a refusal is recorded as a decision, content-free');
  });

  await report.section('G2 A1-G2: only PROPOSED / HYPOTHETICAL / INFERRED is refused; one person-owned reference is recorded', async () => {
    const { u, us } = await activePerson();
    const [said, replied, saidAgain] = us;
    await expectRefused(u, item([ref(replied, 'PROPOSED')]), ONLY_PHI);
    await expectRefused(u, item([ref(said, 'HYPOTHETICAL')]), ONLY_PHI);
    await expectRefused(u, item([ref(said, 'INFERRED')]), ONLY_PHI);
    await expectRefused(u, item([ref(replied, 'INFERRED')]), ONLY_PHI);
    await expectRefused(u, item([ref(replied, 'PROPOSED'), ref(said, 'HYPOTHETICAL'), ref(saidAgain, 'INFERRED')]), ONLY_PHI);
    for (const owner of ['STATED', 'IMPLIED', 'REPORTED', 'DENIED']) {
      await expectApplied(u, item([ref(replied, 'PROPOSED'), ref(said, 'HYPOTHETICAL'), ref(saidAgain, owner)]));
    }
    const recorded = await rows(`SELECT i.id FROM cognition_private.evidence_items i WHERE i.user_id = $1
      AND cognition_private.evidence_item_refusal_v1(i.id) IS NOT NULL`, [u]);
    assert.deepEqual(recorded, [], 'no recorded item rests only on PROPOSED / HYPOTHETICAL / INFERRED (the A1-G2 database check)');
  });

  await report.section('D1 the refusal is the database\'s: a direct owner write resting only on INFERRED fails at commit; sealed after commit', async () => {
    const { u, us } = await activePerson(['USER', 'ASSISTANT']);
    const direct = async (id, owner) => {
      await q('BEGIN');
      try {
        await q(`INSERT INTO cognition_private.evidence_items (id, user_id, responsibility, item_class, item_kind) VALUES ($1, $2, 'CONSOLIDATION', 'KNOWLEDGE', 'MEMORY_FACT')`, [id, u]);
        await q(`INSERT INTO cognition_private.evidence_references (item_id, reference_ordinal, user_id, cu_id, speaker, owner) VALUES ($1, 0, $2, $3, 'USER', $4)`,
          [id, u, us[0].id, owner]);
        await q('COMMIT');
        return null;
      } catch (e) { await q('ROLLBACK').catch(() => undefined); return e; }
    };
    const refusedAtCommit = await direct(randomUUID(), 'INFERRED');
    assert.ok(refusedAtCommit, 'the commit is refused');
    assert.deepEqual([refusedAtCommit.code, refusedAtCommit.message], ['23514', ONLY_PHI]);
    const kept = randomUUID();
    assert.equal(await direct(kept, 'STATED'), null, 'a person-owned item commits');
    await q('BEGIN');
    let late = null;
    try { await q(`INSERT INTO cognition_private.evidence_references (item_id, reference_ordinal, user_id, cu_id, speaker, owner) VALUES ($1, 1, $2, $3, 'USER', 'STATED')`, [kept, u, us[0].id]); } catch (e) { late = e; }
    await q('ROLLBACK');
    assert.deepEqual([late?.code, late?.message], ['23514', 'EVIDENCE_ITEM_IS_SEALED'], 'the cited set of a recorded item is closed');
    await q('BEGIN');
    let claimed = null;
    try {
      const id = randomUUID();
      await q(`INSERT INTO cognition_private.evidence_items (id, user_id, responsibility, item_class, item_kind) VALUES ($1, $2, 'CONSOLIDATION', 'KNOWLEDGE', 'MEMORY_FACT')`, [id, u]);
      await q(`INSERT INTO cognition_private.evidence_references (item_id, reference_ordinal, user_id, cu_id, speaker, owner) VALUES ($1, 0, $2, $3, 'USER', 'STATED')`, [id, u, us[1].id]);
    } catch (e) { claimed = e; }
    await q('ROLLBACK');
    assert.deepEqual([claimed?.code, claimed?.message], ['23514', 'EVIDENCE_OWNER_NOT_THE_SPEAKERS'], 'a written speaker "USER" on QANDEEL\'s unit is replaced by the unit\'s own, and refused');
  });

  await report.section('G3 A1-G3: an identity decision on QANDEEL\'s units only is refused; with the person\'s words it stands', async () => {
    const { u, us } = await activePerson();
    const [said, replied, , repliedAgain] = us;
    const identity = (references) => item(references, { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY', subjectId: randomUUID() });
    await expectRefused(u, identity([ref(replied, 'PROPOSED')]), IDENTITY_ON_QANDEEL);
    await expectRefused(u, identity([ref(replied, 'PROPOSED'), ref(repliedAgain, 'INFERRED')]), IDENTITY_ON_QANDEEL);
    await expectRefused(u, identity([ref(replied, 'PROPOSED'), ref(said, 'INFERRED')]), ONLY_PHI);
    await expectApplied(u, identity([ref(replied, 'PROPOSED'), ref(said, 'STATED')]));
    assert.deepEqual((await decisions(u)).map((d) => d.reason), [IDENTITY_ON_QANDEEL, IDENTITY_ON_QANDEEL, ONLY_PHI, null]);
  });

  await report.section('G5 A1-G5: an item whose only support is QANDEEL\'s own earlier reply is refused, whatever owner it claims', async () => {
    const { u, us } = await activePerson(['USER', ['ASSISTANT', 'an earlier reply of QANDEEL']]);
    await expectRefused(u, item([ref(us[1], 'INFERRED')]), ONLY_PHI);
    await expectRefused(u, item([ref(us[1], 'STATED')]), 'EVIDENCE_OWNER_NOT_THE_SPEAKERS');
    await expectRefused(u, item([ref(us[1], 'CONFIRMED', { confirmationRoute: 'RESTATEMENT', confirms: 0 })]), 'EVIDENCE_OWNER_NOT_THE_SPEAKERS');
    await expectRefused(u, item([ref(us[1], 'REPORTED'), ref(us[1], 'PROPOSED')]), 'EVIDENCE_OWNER_NOT_THE_SPEAKERS');
  });

  await report.section('M3 A2-M3 / FIX-02: CONFIRMED only by a named route in a LATER turn of the person; an owner is never rewritten', async () => {
    const { u, us } = await activePerson(['USER', 'ASSISTANT', 'USER', 'ASSISTANT', 'USER']);
    const [first, proposal, acceptance, , later] = us;
    const confirmed = (unit, confirms, route = 'EXPLICIT_ACCEPTANCE') => ref(unit, 'CONFIRMED', { confirmationRoute: route, confirms });
    await expectRefused(u, item([ref(proposal, 'PROPOSED'), ref(acceptance, 'CONFIRMED', { confirms: 0 })]), 'EVIDENCE_CONFIRMATION_WITHOUT_ROUTE');
    await expectRefused(u, item([ref(proposal, 'PROPOSED'), ref(acceptance, 'STATED', { confirmationRoute: 'EXPLICIT_ACCEPTANCE' })]), 'EVIDENCE_ROUTE_WITHOUT_CONFIRMATION');
    await expectRefused(u, item([ref(proposal, 'PROPOSED'), confirmed(first, 0)]), 'EVIDENCE_CONFIRMATION_NOT_LATER');
    await expectRefused(u, item([ref(first, 'INFERRED'), confirmed(first, 0, 'RESTATEMENT')]), 'EVIDENCE_CONFIRMATION_NOT_LATER');
    await expectRefused(u, item([ref(first, 'DENIED'), confirmed(later, 0)]), 'EVIDENCE_CONFIRMATION_WITHOUT_CONFIRMED_REFERENCE');
    await expectRefused(u, item([ref(proposal, 'PROPOSED'), confirmed(acceptance, 5)]), 'EVIDENCE_CONFIRMATION_WITHOUT_CONFIRMED_REFERENCE');
    await expectRefused(u, item([ref(proposal, 'PROPOSED'), confirmed(proposal, 0)]), 'EVIDENCE_OWNER_NOT_THE_SPEAKERS');
    const accepted = item([ref(proposal, 'PROPOSED'), confirmed(acceptance, 0)]);
    await expectApplied(u, accepted);
    await expectApplied(u, item([ref(first, 'INFERRED'), confirmed(later, 0, 'INDEPENDENT_EVIDENCE')]));
    assert.deepEqual((await stored(accepted.itemId)).map((r) => [r.speaker, r.owner, r.route, r.confirms]),
      [['ASSISTANT', 'PROPOSED', null, null], ['USER', 'CONFIRMED', 'EXPLICIT_ACCEPTANCE', 0]]);
    for (const sql of ["UPDATE cognition_private.evidence_references SET owner = 'STATED' WHERE item_id = $1 AND reference_ordinal = 0",
      'DELETE FROM cognition_private.evidence_references WHERE item_id = $1', "UPDATE cognition_private.evidence_items SET item_class = 'IDENTITY' WHERE id = $1"]) {
      let error = null;
      try { await q(sql, [accepted.itemId]); } catch (e) { error = e; }
      assert.deepEqual([error?.code, error?.message], ['55000', 'COGNITION_RECORD_IS_APPEND_ONLY'], `refused: ${sql}`);
    }
  });

  await report.section('S1 the activation modes: LEGACY nothing, HELD owed, SHADOW the verdict only, ACTIVE recorded; replay; another person\'s id', async () => {
    const u = await person();
    const s = await newSession(u);
    const [said, replied] = await units(u, s, ['USER', 'ASSISTANT']);
    const good = () => item([ref(said, 'STATED')], { responsibility: 'CONSOLIDATION', itemKind: 'MEMORY_FACT' });
    const bad = () => item([ref(replied, 'PROPOSED')], { responsibility: 'CONSOLIDATION', itemKind: 'MEMORY_FACT' });
    const legacy = await record(u, good());
    assert.deepEqual([legacy.outcome, legacy.reason_code, legacy.item_id], ['NOT_ACTIVE', null, null]);
    assert.deepEqual([await itemCount(u), await refCount(u), (await decisions(u)).length], [0, 0, 0], 'LEGACY: nothing at all, not even a record');
    await setMode(u, 'CONSOLIDATION', 'HELD');
    assert.equal((await record(u, good())).outcome, 'HELD_OWED');
    assert.deepEqual([await itemCount(u), await refCount(u)], [0, 0]);
    assert.deepEqual((await decisions(u)).map((d) => [d.mode, d.outcome]), [['HELD', 'HELD_OWED']], 'HELD: the work is recorded as owed');
    await setMode(u, 'CONSOLIDATION', 'SHADOW');
    assert.deepEqual(Object.values(await record(u, good())), ['SHADOW_ONLY', null, null]);
    assert.deepEqual(Object.values(await record(u, bad())), ['REJECTED', ONLY_PHI, null]);
    assert.deepEqual([await itemCount(u), await refCount(u)], [0, 0], 'SHADOW: no item and no reference remain');
    assert.deepEqual((await decisions(u)).slice(1).map((d) => [d.mode, d.outcome, d.reason]), [['SHADOW', 'SHADOW_ONLY', null], ['SHADOW', 'REJECTED', ONLY_PHI]]);
    await setMode(u, 'CONSOLIDATION', 'ACTIVE');
    const it = good();
    await expectApplied(u, it);
    assert.deepEqual(Object.values(await record(u, it)), ['APPLIED', null, it.itemId], 'a replay answers as recorded');
    assert.deepEqual([await itemCount(u), await refCount(u)], [1, 1], 'once');
    const other = await person();
    await setMode(other, 'CONSOLIDATION', 'ACTIVE');
    assert.deepEqual(Object.values(await record(other, it)), ['ITEM_CONFLICT', null, null], 'another person\'s item id');
    let invalid = null;
    try { await record(u, { ...good(), statement: 'free text' }); } catch (e) { invalid = e; }
    assert.equal(invalid?.code, '22023', 'no field can carry text');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.activation_modes WHERE user_id = $1 AND responsibility <> $2', [u, 'CONSOLIDATION'])).n), 0,
      'one responsibility\'s mode is that responsibility\'s only');
  });

  await report.section('U1 units are evidence independently of interpretation: a unit kept whole and uncertain is citable; a refusal leaves units', async () => {
    const u = await person();
    const s = await newSession(u);
    const e = await exchange(u, s);
    await commitExchange(e, { uncertain: true });
    const cited = await rows(`SELECT u.id, u.source_role, f.functions FROM public.conversation_units u JOIN public.conversation_unit_focus_semantics f ON f.cu_id = u.id
                               WHERE u.source_turn_id IN ($1, $2) ORDER BY u.session_position`, [e.userTurn, e.assistantTurn]);
    assert.deepEqual(cited.map((r) => [r.source_role, r.functions]), [['USER', ['FUNCTION_UNRESOLVED']], ['ASSISTANT', ['FUNCTION_UNRESOLVED']]],
      'the present chain committed both units with the explicit uncertain outcome (no interpretation)');
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const unitsBefore = await chainShape(e);
    await expectRefused(u, item([ref(cited[1], 'PROPOSED')], { sessionId: s, sourceCuId: cited[0].id }), ONLY_PHI);
    assert.deepEqual(await chainShape(e), unitsBefore, 'a refused item touches none of the units it cites');
    await expectApplied(u, item([ref(cited[0], 'STATED'), ref(cited[1], 'PROPOSED')], { sessionId: s, sourceCuId: cited[0].id }));
  });

  await report.section('F1 the 0236 fences cover the new tables: a barred conversation discards (ACTIVE, SHADOW); a consent act since the work began', async () => {
    const { u, s, us } = await activePerson(['USER', 'ASSISTANT']);
    const other = await newSession(u);
    const [elsewhere] = await units(u, other, ['USER']);
    const work = item([ref(us[0], 'STATED')], { sessionId: s, sourceCuId: us[0].id });
    const { rows: [sup] } = await b.query('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, randomUUID(), 'SESSION', [s]]);
    assert.equal(sup.outcome, 'SUPPRESSED');
    assert.deepEqual(Object.values(await record(u, work)), ['DISCARDED_CONSENT_CHANGED', null, null], 'begun before the deletion: its epoch changed');
    assert.deepEqual(Object.values(await record(u, item([ref(elsewhere, 'STATED'), ref(us[0], 'STATED')]))), ['DISCARDED_SUPPRESSED', null, null],
      'a cited unit of the barred conversation');
    await setMode(u, 'INTERPRETATION', 'SHADOW');
    assert.deepEqual(Object.values(await record(u, item([ref(us[0], 'STATED')]))), ['DISCARDED_SUPPRESSED', null, null], 'the same verdict in SHADOW');
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    await expectApplied(u, item([ref(elsewhere, 'STATED')]));
    assert.deepEqual([await itemCount(u), await refCount(u)], [1, 1], 'nothing of the barred conversation was recorded');
    assert.deepEqual((await decisions(u)).map((d) => d.outcome), ['DISCARDED_CONSENT_CHANGED', 'DISCARDED_SUPPRESSED', 'DISCARDED_SUPPRESSED', 'APPLIED']);
  });
}

// ------------------------------------------------------------------------------------------------------- the legacy path
async function legacy(report) {
  await report.section('L1 LEGACY unchanged; SHADOW: the same rows plus one comparison per identity decision (A1-G3 on real use); ACTIVE: none', async () => {
    // ISR-01 0252 (DEC-10; §9.3 "ACTIVE: ... present judges for that responsibility stop"): once 0252 is installed the present
    // writer of INTERPRETATION writes nothing under ACTIVE - the exchange chain commits its units with the provider-free
    // uncertain outcome and a present identity decision is refused (verify-migration-0252.mjs proves the rule in full).
    const legacyStopped = async (mode) => mode === 'ACTIVE'
      && (await one("SELECT to_regprocedure('cognition_private.legacy_writer_stopped_v1(uuid,text)') IS NOT NULL AS x")).x;
    const stoppedNow = async (work) => {
      let error = null;
      try { await work(); } catch (e) { error = e; }
      assert.deepEqual([error?.code, error?.message, error?.detail], ['PT409', 'COGNITION_KNOWLEDGE_DISCARDED', 'DISCARD_LEGACY_WRITER_STOPPED'],
        'ACTIVE: the present writer is stopped (0252)');
    };
    const run = async (mode) => {
      const u = await person();
      const s = await newSession(u);
      if (mode !== 'LEGACY') await setMode(u, 'INTERPRETATION', mode);
      const stopped = await legacyStopped(mode);
      const e = await exchange(u, s);
      if (stopped) {
        await stoppedNow(() => commitExchange(e));
        await commitExchange(e, { uncertain: true });
      } else await commitExchange(e);
      const chain = await chainShape(e);
      const [said, replied, repliedAgain] = await units(u, s, ['USER', 'ASSISTANT', 'ASSISTANT']);
      const onQandeel = await legacyTopic(u, s, [replied, repliedAgain]);
      if (stopped) await stoppedNow(() => legacyIdentityDecision(u, s, onQandeel, [replied, repliedAgain]));
      else await legacyIdentityDecision(u, s, onQandeel, [replied, repliedAgain]);
      const onPerson = await legacyTopic(u, s, [said]);
      if (stopped) await stoppedNow(() => legacyIdentityDecision(u, s, onPerson, [said]));
      else await legacyIdentityDecision(u, s, onPerson, [said]);
      return { u, s, chain, stopped, identities: [await identityShape(onQandeel), await identityShape(onPerson)], threads: [onQandeel, onPerson],
        mine: [await itemCount(u), await refCount(u)], records: await rows(`SELECT mode, decision_kind AS kind, outcome, reason_code AS reason, subject_ids
          FROM cognition_private.decision_records WHERE user_id = $1 ORDER BY recorded_at`, [u]) };
    };
    const legacyRun = await run('LEGACY');
    const shadowRun = await run('SHADOW');
    const activeRun = await run('ACTIVE');
    assert.deepEqual(legacyRun.mine, [0, 0], 'LEGACY: no evidence item, no reference');
    assert.deepEqual(legacyRun.records, [], 'LEGACY: no decision record');
    assert.equal(legacyRun.identities[0].length, 2, 'the present identity decision is written as before');
    for (const other of [shadowRun, activeRun]) {
      if (other.stopped) {
        const shape = (chain, functions) => chain.map((r) => [r.source_role, r.committed_text, r.session_position, functions ?? r.functions, r.thread_rows]);
        assert.deepEqual(shape(other.chain), shape(legacyRun.chain, ['FUNCTION_UNRESOLVED']), 'ACTIVE (0252): the units commit; the present interpretation does not');
        assert.deepEqual(other.identities, [[], []], 'ACTIVE (0252): the present identity decisions are not written');
      } else {
        assert.deepEqual(other.chain, legacyRun.chain, 'the present exchange chain writes the same rows in every mode');
        assert.deepEqual(other.identities, legacyRun.identities, 'the present identity decisions are written exactly as under LEGACY');
      }
      assert.deepEqual(other.mine, [0, 0], 'the comparison writes no evidence item');
    }
    assert.deepEqual(shadowRun.records, [
      { mode: 'SHADOW', kind: 'LEGACY_IDENTITY_ESTABLISHMENT', outcome: 'REJECTED', reason: 'IDENTITY_ON_QANDEEL_UNITS_ONLY', subject_ids: [shadowRun.threads[0]] },
      { mode: 'SHADOW', kind: 'LEGACY_IDENTITY_ESTABLISHMENT', outcome: 'SHADOW_ONLY', reason: null, subject_ids: [shadowRun.threads[1]] }],
    'SHADOW: one content-free comparison per decision, A1-G3 refused where only QANDEEL\'s units carry the identity');
    assert.deepEqual(activeRun.records, [], 'ACTIVE: no comparison of the present path');
    // A session binding of the SHADOW person's topic in a later Session: its own decision, its own comparison.
    const s2 = await newSession(shadowRun.u);
    const [, repliedLater] = await units(shadowRun.u, s2, ['USER', 'ASSISTANT']);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q(`INSERT INTO public.conversation_unit_focus_semantics (cu_id, focus_commit_batch_id, user_id, session_id, session_position, same_sp_event_sequence,
               functions, sequence_position) VALUES ($1, gen_random_uuid(), $2, $3, $4, 1, ARRAY['INFORM_REPORT'], 'UNMARKED')`, [repliedLater.id, shadowRun.u, s2, repliedLater.sp]);
    await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position, same_sp_event_sequence,
               anchor_text, anchor_occurrence, span_start, span_end, state) VALUES ($1, 0, $2, $3, $4, 1, 'synthetic', 1, 0, 9, 'UNRESOLVED')`, [repliedLater.id, shadowRun.u, s2, repliedLater.sp]);
    await q('COMMIT');
    await legacyIdentityDecision(shadowRun.u, s2, shadowRun.threads[1], [repliedLater], 'SESSION_BINDING');
    const last = (await rows(`SELECT decision_kind AS kind, outcome, reason_code AS reason, session_id FROM cognition_private.decision_records
      WHERE user_id = $1 ORDER BY recorded_at DESC LIMIT 1`, [shadowRun.u]))[0];
    assert.deepEqual(last, { kind: 'LEGACY_IDENTITY_SESSION_BINDING', outcome: 'REJECTED', reason: 'IDENTITY_ON_QANDEEL_UNITS_ONLY', session_id: s2 });
  });
}

// ------------------------------------------------------------------------------------------- the 0237 erasure of the items
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9238';
let textInstalled = false;
const command = (fn, u, extra = []) => b.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
async function granted() {
  if (!textInstalled) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
    textInstalled = true;
  }
  const u = await person();
  assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  await setMode(u, 'INTERPRETATION', 'ACTIVE');
  return u;
}
async function removeText() {
  if (!textInstalled) return;
  // Test-only cleanup: a consent text is immutable for every role; the synthetic one is removed around its guard.
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
  await q('COMMIT');
  textInstalled = false;
}
const runOf = async (u, kind, id) => (await one('SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]))?.id;
async function toEnd(run) {
  for (let i = 1; i <= 60; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (r.outcome !== 'IN_PROGRESS') return r;
  }
  throw new Error('the erasure did not finish in 60 passes');
}
async function deleteAndErase(u, kind, id) {
  assert.equal((await command('server_suppress_cognitive_subjects_v1', u, [kind, [id]])).rows[0].outcome, 'SUPPRESSED');
  const run = await runOf(u, kind, id);
  assert.ok(run, `the deletion of a ${kind} recorded its erasure`);
  return { run, ...(await toEnd(run)) };
}
const present = async (ids) => (await rows('SELECT id FROM cognition_private.evidence_items WHERE id = ANY ($1::uuid[]) ORDER BY id', [ids])).map((r) => r.id);
const refsOf = async (ids) => Number((await one('SELECT count(*) n FROM cognition_private.evidence_references WHERE item_id = ANY ($1::uuid[])', [ids])).n);
const unitCount = async (ids) => Number((await one('SELECT count(*) n FROM public.conversation_units WHERE id = ANY ($1::uuid[])', [ids])).n);

async function erasures(report) {
  await report.section('R1 a TOPIC erasure (0237) erases the items derived from the topic, whole; an item only citing its suppressed units is kept', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [said, replied, other] = await units(u, s, ['USER', 'ASSISTANT', 'USER']);
    const thread = await legacyTopic(u, s, [said]);
    const identity = item([ref(replied, 'PROPOSED'), ref(said, 'STATED')], { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY', subjectId: thread });
    const about = item([ref(other, 'STATED')], { itemKind: 'TOPIC_FACT', subjectId: thread });
    const onItsUnit = item([ref(said, 'STATED')], { itemKind: 'MEMORY_FACT' });
    const elsewhere = item([ref(other, 'REPORTED')], { itemKind: 'MEMORY_FACT', sessionId: s });
    for (const it of [identity, about, onItsUnit, elsewhere]) await expectApplied(u, it);
    const r = await deleteAndErase(u, 'THREAD', thread);
    assert.equal(r.outcome, 'ERASED', 'the topic erasure completes (its residue check counts the items)');
    assert.deepEqual(await present([identity.itemId, about.itemId]), [], 'the identity decision of the topic and the item about it are erased');
    assert.equal(await refsOf([identity.itemId, about.itemId]), 0, 'with every reference');
    assert.deepEqual(await present([onItsUnit.itemId, elsewhere.itemId]), [onItsUnit.itemId, elsewhere.itemId].sort(), 'the other items are kept (0237 keeps what cites only the suppressed units)');
    assert.equal(await unitCount([said.id, replied.id, other.id]), 3, 'the units - the evidence - are kept');
    assert.equal(Number((await one("SELECT count(*) n FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'UNIT' AND subject_id = $2", [u, said.id])).n), 1,
      'the unit the topic was established from is suppressed (0237 §4.6 step 4)');
  });

  await report.section('R2 a CONVERSATION erasure (0237) erases every item begun in it or citing only it, whole; one also citing another is kept (DEC-05); another conversation\'s kept', async () => {
    const u = await granted();
    const [s1, s2] = [await newSession(u), await newSession(u)];
    const [said1, replied1] = await units(u, s1, ['USER', 'ASSISTANT']);
    const [said2, replied2] = await units(u, s2, ['USER', 'ASSISTANT']);
    const inIt = item([ref(replied1, 'PROPOSED'), ref(said1, 'STATED')], { sessionId: s1, sourceCuId: said1.id });
    const across = item([ref(said1, 'STATED'), ref(said2, 'STATED')]);
    const begunThere = item([ref(said2, 'IMPLIED')], { sessionId: s1 });
    const other = item([ref(replied2, 'PROPOSED'), ref(said2, 'STATED')], { sessionId: s2, sourceCuId: said2.id });
    for (const it of [inIt, across, begunThere, other]) await expectApplied(u, it);
    const r = await deleteAndErase(u, 'SESSION', s1);
    assert.equal(r.outcome, 'ERASED', 'a written conversation is erased with its evidence');
    assert.deepEqual(await present([inIt.itemId, begunThere.itemId]), [], 'begun in it, citing only it, whole');
    assert.equal(await refsOf([inIt.itemId, begunThere.itemId]), 0);
    // ISR-01 (0247), the PO's DEC-05: an item ALSO resting on another conversation's valid evidence is kept without the
    // deleted conversation's references and re-evaluated by this migration's rule (verify-migration-0247 K1 / K2 / N2).
    assert.deepEqual(await present([across.itemId]), [across.itemId], 'citing it and another conversation: kept on the other (DEC-05)');
    assert.deepEqual((await rows('SELECT cu_id FROM cognition_private.evidence_references WHERE item_id = $1', [across.itemId])).map((x) => x.cu_id), [said2.id],
      'only the other conversation\'s reference remains');
    assert.equal((await one('SELECT cognition_private.evidence_item_refusal_v1($1) r', [across.itemId])).r, null, 'and it passes this migration\'s rule');
    assert.deepEqual(await present([other.itemId]), [other.itemId], 'the other conversation\'s item is kept');
    assert.equal(await refsOf([other.itemId]), 2);
    assert.deepEqual([await unitCount([said1.id, replied1.id]), await unitCount([said2.id, replied2.id])], [0, 2], 'its units are erased, the other\'s kept');
  });

  await report.section('R3 the 30-DAY erasure (0237, OD-1) erases every evidence item of the withdrawn person; units and decision records kept', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [said, replied, restated] = await units(u, s, ['USER', 'ASSISTANT', 'USER']);
    const items = [item([ref(said, 'STATED')]), item([ref(replied, 'PROPOSED'), ref(restated, 'CONFIRMED', { confirmationRoute: 'RESTATEMENT', confirms: 0 })]),
      item([ref(said, 'STATED')], { responsibility: 'CONSOLIDATION', itemKind: 'MEMORY_FACT' })];
    await setMode(u, 'CONSOLIDATION', 'ACTIVE');
    for (const it of items) await expectApplied(u, it);
    const recordsBefore = (await decisions(u)).length;
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q("UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - interval '31 days', erase_due_at = withdrawn_at - interval '1 day' WHERE user_id = $1", [u]);
    await q('COMMIT');
    await server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
    const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [u]))?.id;
    assert.ok(run, 'the due withdrawal is scheduled');
    assert.equal((await toEnd(run)).outcome, 'ERASED');
    assert.deepEqual([await itemCount(u), await refCount(u)], [0, 0], 'every evidence item and reference of the person is erased');
    assert.equal(await unitCount([said.id, replied.id, restated.id]), 3, 'the conversation\'s evidence (the units) is kept');
    assert.ok((await decisions(u)).length > recordsBefore, 'the content-free decision records are kept (and the erasure\'s own added)');
  });
}
// --------------------------------------------------------------------------------------------------- negative controls
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the weakened text is present exactly once`);
  await q(body.replace(from, to));
}
async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: the item refusal without its A1-G2 rule records an item resting only on INFERRED', async () => {
    const { u, us } = await activePerson(['USER']);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.evidence_item_refusal_v1(uuid)', 'WHEN NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references r\n                      WHERE r.item_id = i.id AND cognition_private.evidence_owner_supports_v1(r.owner))',
        'WHEN false');
      const it = item([ref(us[0], 'INFERRED')]);
      const [r] = (await q('SELECT outcome, reason_code FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(it)])).rows;
      assert.deepEqual([r.outcome, r.reason_code], ['APPLIED', null], `without the rule the item resting only on INFERRED would be recorded (${JSON.stringify(r)})`);
    } finally { await q('ROLLBACK'); }
    await expectRefused(u, item([ref(us[0], 'INFERRED')]), ONLY_PHI);
  });
  await report.section('N2 NEGATIVE CONTROL: without the owner/speaker rule QANDEEL\'s words pass as the person\'s; A1-G3 still refuses the identity', async () => {
    const { u, us } = await activePerson(['USER', 'ASSISTANT']);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.evidence_owner_fits_speaker_v1(text,text)', "WHEN 'ASSISTANT' THEN p_owner IN ('PROPOSED', 'INFERRED')",
        "WHEN 'ASSISTANT' THEN true");
      const call = async (it) => (await q('SELECT outcome, reason_code FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(it)])).rows[0];
      assert.deepEqual(Object.values(await call(item([ref(us[1], 'STATED')]))), ['APPLIED', null], 'A2-M3 would be violated without the rule');
      assert.deepEqual(Object.values(await call(item([ref(us[1], 'STATED')], { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY' }))),
        ['REJECTED', IDENTITY_ON_QANDEEL], 'the identity decision on QANDEEL\'s units only is refused by A1-G3\'s own check');
      assert.deepEqual(Object.values(await call(item([ref(us[0], 'INFERRED'), ref(us[1], 'STATED')], { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY' }))),
        ['REJECTED', IDENTITY_ON_QANDEEL], 'and so is one whose only person-owned support is on QANDEEL\'s units');
    } finally { await q('ROLLBACK'); }
    await expectRefused(u, item([ref(us[1], 'STATED')]), 'EVIDENCE_OWNER_NOT_THE_SPEAKERS');
  });
  await report.section('N3 NEGATIVE CONTROL: 0237\'s erasure without 0238\'s two edits completes a topic erasure and leaves the topic\'s items', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [said] = await units(u, s, ['USER']);
    const thread = await legacyTopic(u, s, [said]);
    const it = item([ref(said, 'STATED')], { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY', subjectId: thread });
    await expectApplied(u, it);
    assert.equal((await command('server_suppress_cognitive_subjects_v1', u, ['THREAD', [thread]])).rows[0].outcome, 'SUPPRESSED');
    const run = await runOf(u, 'THREAD', thread);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)',
        "n := cognition_private.erase_where_v1('cognition_private.evidence_items',\n           format('id = ANY (%L::uuid[])', ARRAY(SELECT cognition_private.erasure_evidence_items_v1(r))))\n       + cognition_private.erase_where_v1('public.hypothesis_updates'",
        "n := cognition_private.erase_where_v1('public.hypothesis_updates'");
      await rewrite('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)',
        '\n      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))', '');
      const [r] = await q('SELECT * FROM cognition_private.erase_run_v1($1, 64)', [run]).then((x) => x.rows);
      assert.equal(r.outcome, 'ERASED', 'without the edits the run reports the topic erased');
      assert.deepEqual(await present([it.itemId]), [it.itemId], 'and the identity decision of the erased topic would remain');
    } finally { await q('ROLLBACK'); }
    assert.equal((await toEnd(run)).outcome, 'ERASED');
    assert.deepEqual(await present([it.itemId]), [], 'with the edits it is erased');
  });
}

// ------------------------------------------------------------------------------------------------------------ erasure
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [{ n }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.evidence_references WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1) AS n`, [u]);
    assert.equal(Number(n), 0, `${label}: evidence items, references, decision records and modes erased with the account`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}

runVerifier('0238', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  await b.query('SET ROLE service_role'); await b.query("SET lock_timeout = '20s'");
  const report = createScenarioReport('0238', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('behaviour'); await behaviour(report);
  setStage('legacy'); await legacy(report);
  setStage('controls'); await controls(report);
  // After the controls: the erasure scenarios install a consent text, and from then on a person without consent is not permitted.
  setStage('erasures'); await erasures(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes every evidence item, reference and decision record of the account; nothing remains', async () => {
    const withItems = await rows('SELECT DISTINCT user_id FROM cognition_private.evidence_items');
    assert.ok(withItems.length >= 5, 'the run left committed items to erase');
    await erase();
    const [{ residue }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.evidence_items) + (SELECT count(*) FROM cognition_private.evidence_references)
      + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = ANY($1)) AS residue`, [withItems.map((r) => r.user_id)]);
    assert.equal(Number(residue), 0, 'the run leaves nothing behind');
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined);
  }
});
