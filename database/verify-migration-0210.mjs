// INTEL-RECOVERY-01 - verification of migration 0210 on a real PostgreSQL (the whole chain applied).
//
//   T0  catalogue: the focus writer is exactly its origin statement plus the declared edit (re-derived here); the two new
//       server commands are postgres-owned, service_role only; the diagnostics table is RLS-enabled, granted to no role,
//       registered for the account erasure and cascades from the user, the session and the turn
//   T1  one analysis order for written and spoken messages (P16): a written exchange completed while a call's halves
//       are still open joins the END of the order (after every turn of that call), is idempotent, and the head of the
//       order is still the earliest open half; nothing is deferred when nothing is open; a call in progress refuses; a
//       turn of another person, an uncompleted or unpaired exchange is refused
//   T2  diagnostics are codes, never words: the writer proves the turn is the caller's (the failure-class read too); a word, a sentence, a lower-case
//       code, too many codes, a FAILED row without its class or a class on an ESTABLISHED row are refused
//   The completion round (2026-12-02):
//   T0d the four name readers are their origin statements plus the declared edits (re-derived here), deployed verbatim
//   T0e ANDEEL's understanding ledgers: RLS, no grant, no policy, append-only, removed with their Threads
//   T4  the understanding writer: the caller's own Threads and session only, at a committed position, never before a
//       topic exists, normalised (a name: the first record wins), an unusable name or relation refused whole
//   T5  the name of a topic: the person's alias, then QANDEEL's name, then the grounding wording - in COSMOS, in the
//       evaluator's Threads and in Replay (never before the Thread is established; a rename still wins)
//   T6  the unanalysed written exchanges of a session, oldest first; one before a later analysed turn marked stranded (D2)
//   T7  the failure history of a turn: paid / internal failures counted, an unreachable provider never
//   The Product Owner's final decisions (2026-12-02):
//   T8  evolving relations (D1): two existing topics related later, a relation corrected, withdrawn, an unrelated pair
//       left independent, an equivalent judgement writing nothing, the understanding at every past position as it was
//       known then (also from another session), and the existing projections byte-identical
//   The focus-continuity behaviour (an identity-free return to an earlier focus stored, contradictory grounding refused)
//   is proved by verify-migration-0066 against the deployed body (its RE-ANCHORED E. assertions).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { VOICE_CONSENT_V3, grantableVoiceConsent } from './andeel-voice-0188-anchor.mjs';
import { readFileSync } from 'node:fs';
import { SUBSTITUTIONS, TAG, substitutedBody, substitutedStatement } from './intel-recovery-0210-substitutions.mjs';
import { fences0236Applied, reanchored0236 } from './isr-01-0236-anchor.mjs';
import { readers0253Applied, reanchored0253 } from './isr-01-0253-anchor.mjs';
import { knowledgeIdentity0256Applied, reanchored0256 } from './isr-01-0256-anchor.mjs';
import { reanchored0263, topicBar0263Applied } from './isr-01-0263-anchor.mjs';
import { before0326 } from './r3-0326-anchor.mjs';
import { before0328, holder0328 } from './r3-0328-anchor.mjs'; // R3 WP2 (0328, declared: V1's and V2's text lives in a private core)
import { reanchored0266, sessionRefusal0266Applied } from './isr-01-0266-anchor.mjs';
import { forgottenEvidence0301Applied, withholding } from './isr-01-0301-anchor.mjs';
import { before0318 } from './pmc-0318-anchor.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const rejected = (operation, codes, message) => rt.rejected(operation, codes, message);

const DEFER = 'public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)';
const RECORD = 'public.server_record_semantic_analysis_diagnostics_v1(uuid,uuid,uuid,text,text,text,text[],integer)';
const READ_CLASS = 'public.server_read_semantic_failure_class_v1(uuid,uuid)';
const READ_COMMAND = 'public.server_read_turn_is_memory_command_v1(uuid,uuid)';
const UNDERSTAND = 'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)';
const RELATIONS_READ = 'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)';
const UNANALYSED = 'public.server_read_unanalysed_written_exchanges_v1(uuid,uuid,uuid)';
const HISTORY = 'public.server_read_semantic_failure_history_v1(uuid,uuid)';
const NAMES = 'public.conversation_thread_semantic_names';
const RELATIONS = 'public.conversation_thread_semantic_relations';
const PERSIST = 'public.persist_conversation_unit_focus_semantics_v1(public.conversation_units,uuid,jsonb,bigint)';
const DIAGNOSTICS = 'voice_private.semantic_analysis_diagnostics';
const LIVE = 'PERSONAL_LIVE_CALL';
const MIGRATION = readFileSync(new URL('./migrations/0210_intel_recovery_01_v1.sql', import.meta.url), 'utf8');

// ------------------------------------------------------------------ helpers (the 0192 fixtures)
async function server(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}
const one = async (sql, values = []) => (await server(sql, values))[0];
async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
async function newSession(user) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, user]);
  return id;
}
async function setGate(flag = 'ENABLED', requirements = 'SATISFIED') {
  await owner();
  await rows("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, $2, $3, 'verify-0210', 'real-PostgreSQL proof')",
    [LIVE, flag, requirements]);
}
async function activeCall() {
  const user = await human();
  const session = await newSession(user);
  await setGate();
  assert.equal((await one('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [user, randomUUID(), await grantableVoiceConsent(one)])).outcome, 'GRANTED');
  const call = randomUUID();
  assert.equal((await one('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [user, session, call, randomUUID()])).outcome, 'BEGUN');
  const a = await one('SELECT * FROM public.server_activate_call_v1($1, $2, 1)', [user, call]);
  assert.equal(a.outcome, 'ACTIVE');
  return { user, session, call, recording: a.recording_id, epoch: 1, next: 0, end: 0 };
}
/** A spoken turn committed with Safety stored: its USER half is queued. */
async function spokenTurn(x) {
  const r0 = await one('SELECT * FROM public.server_add_call_segment_v2($1, $2, $3, $4, $5, $6, $7, 4096, 20)',
    [x.user, x.recording, x.epoch, 'USER', x.next, x.end, x.end + 1000]);
  assert.equal(r0.outcome, 'ADDED');
  x.next += 1;
  x.end += 1000;
  const r = await one('SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
    [x.user, x.call, x.epoch, randomUUID(), randomUUID(), 'SPEECH', 'كنت بفكر أفتح كافيه', 'HIGH', x.end - 1000, x.end, [], randomUUID(), randomUUID()]);
  assert.equal(r.outcome, 'COMMITTED');
  assert.equal((await one('SELECT * FROM public.server_store_call_turn_safety_v1($1, $2, $3, $4)', [x.user, x.call, r.call_turn_index, 'ALLOW'])).outcome, 'STORED');
  return { idx: r.call_turn_index, turn: r.turn_id };
}
const endCall = async (x) => (await one('SELECT * FROM public.server_end_call_v1($1, $2, $3, $4)', [x.user, x.call, x.epoch, 'USER_ENDED'])).outcome;
/** A completed written exchange of the session (as the REST path leaves it). */
async function writtenExchange(user, session, status = 'COMPLETED') {
  const [u, a] = [randomUUID(), randomUUID()];
  await owner();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
           VALUES ($1, $3, $4, 'USER', 'COMPLETED', 'المكان ده محتاج إيه؟', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp()),
                  ($2, $3, $4, 'ASSISTANT', $5, 'رد مكتوب', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', CASE WHEN $5 = 'COMPLETED' THEN clock_timestamp() END)`,
  [u, a, session, user, status]);
  await q('UPDATE public.conversation_turns SET source_turn_id = $1 WHERE id = $2', [u, a]);
  return { u, a };
}
const defer = async (user, session, e) => (await one(`SELECT ${DEFER.replace(/\(uuid.*$/u, '')}($1, $2, $3, $4) AS outcome`, [user, session, e.u, e.a])).outcome;
const record = (user, session, turn, path, outcome, cls, codes, attempt = null) =>
  server(`SELECT ${RECORD.replace(/\(uuid.*$/u, '')}($1, $2, $3, $4, $5, $6, $7, $8)`, [user, session, turn, path, outcome, cls, codes, attempt]);
/** Units of the session (the 0208 fixture): one turn per entry, its units numbered on from the Session's clock. */
async function units(user, session, roles) {
  await owner();
  let sp = Number((await rows('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [session]))[0].sp);
  const out = [];
  for (const role of roles) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, $4, 'COMPLETED', 'x')", [turn, session, user, role]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint,
               source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model,
               segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
    [batch, user, session, turn, Buffer.from(`${session}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state,
               source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $7)`,
    [unit, user, session, turn, batch, role, sp]);
    out.push({ id: unit, sp });
  }
  await q('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [session, sp]);
  return out;
}
/** A Thread established at `unit` with its grounding wording and a Home (the 0208 fixture, placed by its position), written around the triggers. */
async function thread(user, session, unit, wording) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
  try {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
               started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, user, session, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
               established_sp, established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`,
    [id, user, focus, session, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
               same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
             VALUES ($1, 0, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [unit.id, user, session, unit.sp, wording, [...wording].length, handle]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id,
               established_cu_id, established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $6, 9, 0, $6, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                     'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [id, user, session, unit.id, unit.sp, unit.sp]);
  } finally {
    await q("SET LOCAL session_replication_role = 'origin'");
  }
  return id;
}
const understand = async (user, threadId, name, relations, at, version = 'probe-establishment-prompt-v1') =>
  (await one(`SELECT ${UNDERSTAND.replace(/\(uuid.*$/u, '')}($1, $2, $3, $4::jsonb, $5, $6, $7) AS outcome`,
    [user, threadId, name, JSON.stringify(relations), version, at.session, at.sp])).outcome;
/** D1: the pairs' understanding now (no position) or as known at a past position, in the stored orientation. */
const relationsOf = async (user, threads, at = null) => (await server(`SELECT thread_id, related_thread_id, relation FROM ${RELATIONS_READ.replace(/\(uuid.*$/u, '')}($1, $2, $3, $4)`,
  [user, threads, at?.session ?? null, at?.sp ?? null])).map((r) => [r.thread_id, r.related_thread_id, r.relation]);
const pair = (a, b, relation) => (a < b ? [a, b, relation] : [b, a, relation === 'PART_OF' ? 'CONTAINS' : relation === 'CONTAINS' ? 'PART_OF' : relation]);
const nameAt = async (user, threadId, session, sp) => {
  await owner();
  return Object.values((await rows('SELECT * FROM replay_private.resolve_thread_name_at_v1($1, $2, $3, $4)', [user, threadId, session, sp]))[0]);
};
const worldNames = async (user) => {
  const [world] = await rt.call(user, 'public.get_user_current_personal_world_v1()', []);
  await owner();
  return Object.fromEntries(world.threads.map((t) => [t.id, [t.name.text, t.name.source]]));
};
const alias = async (user, threadId, text) => { await rt.call(user, 'public.set_conversation_thread_alias_v1(uuid,text)', [threadId, text]); await owner(); };
const head = async (session) => (await rows('SELECT call_id, call_turn_index, half FROM voice_private.call_analysis_head_v1($1)', [session]))[0];

// ------------------------------------------------------------------ T0 catalogue
async function verifyCatalogue(report) {
  await report.section('T0a the focus writer is its origin statement plus the declared edit; the withdrawn rule is gone', async () => {
    const [substitution] = SUBSTITUTIONS;
    assert.ok(MIGRATION.includes(substitutedStatement(substitution)), '0210 writes the re-derived statement verbatim');
    const [{ src }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [PERSIST]);
    assert.equal(src, substitutedBody(substitution), 'the deployed body is the derived body');
    assert.ok(src.includes(TAG));
    assert.ok(!src.includes('Identity-free continuation is legitimate only for the current focus'));
    assert.ok(src.includes('Identity-specific continuity needs a RESOLVED reference'), 'contradictory grounding stays refused');
    assert.ok(src.includes("'UNKNOWN_FOCUS_CANDIDATE'"), 'an unknown focus stays refused');
  });
  await report.section('T0b the server commands: postgres-owned, SECURITY DEFINER with an empty search_path, service_role only', async () => {
    for (const fn of [DEFER, RECORD, READ_CLASS, READ_COMMAND]) {
      const [p] = await rows(`SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config FROM pg_proc WHERE oid = $1::regprocedure`, [fn]);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', true, ['search_path=""']], fn);
      for (const role of ['anon', 'authenticated']) {
        const [{ ok }] = await rows('SELECT has_function_privilege($1, $2, \'EXECUTE\') AS ok', [role, fn]);
        assert.equal(ok, false, `${role} cannot execute ${fn}`);
      }
      const [{ ok }] = await rows('SELECT has_function_privilege(\'service_role\', $1, \'EXECUTE\') AS ok', [fn]);
      assert.equal(ok, true, `service_role executes ${fn}`);
    }
  });
  await report.section('T0c the diagnostics: RLS, no grant, no policy, ACCOUNT_CASCADE, codes-only shape', async () => {
    const [t] = await rows(`SELECT pg_get_userbyid(c.relowner) AS owner, c.relrowsecurity AS rls,
        (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies FROM pg_class c WHERE c.oid = $1::regclass`, [DIAGNOSTICS]);
    assert.deepEqual([t.owner, t.rls, t.policies], ['postgres', true, 0]);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
        const [{ ok }] = await rows('SELECT has_table_privilege($1, $2, $3) AS ok', [role, DIAGNOSTICS, privilege]);
        assert.equal(ok, false, `${role} ${privilege}`);
      }
    }
    const [{ coverage }] = await rows('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [DIAGNOSTICS]);
    assert.equal(coverage, 'ACCOUNT_CASCADE');
    const fks = await rows("SELECT confrelid::regclass::text AS target, confdeltype AS del FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY 1", [DIAGNOSTICS]);
    assert.deepEqual(fks, [{ target: 'conversation_sessions', del: 'c' }, { target: 'conversation_turns', del: 'c' }, { target: 'users', del: 'c' }]);
    const columns = (await rows("SELECT attname FROM pg_attribute WHERE attrelid = $1::regclass AND attnum > 0 AND NOT attisdropped ORDER BY attnum", [DIAGNOSTICS])).map((r) => r.attname);
    assert.deepEqual(columns, ['id', 'user_id', 'session_id', 'source_turn_id', 'analysis_path', 'outcome', 'failure_class', 'codes', 'attempt', 'recorded_at'], 'no column can hold content');
  });
  await report.section('T0d the four name readers are their origin statements plus the declared edits, deployed verbatim', async () => {
    const readers = SUBSTITUTIONS.slice(1);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 WP1.0 (migration 0236, 2026-12-15; a declared re-anchor): once 0236 is applied a
    // reader it fences (the personal world: no barred topic, no name from a barred conversation) is the derived body plus
    // exactly 0236's counted edits, read from 0236's own text (isr-01-0236-anchor.mjs); a reader 0236 does not edit is unchanged.
    const fenced = await fences0236Applied(rows);
    const repointed = await readers0253Applied(rows);
    const identityApplied = await knowledgeIdentity0256Applied(rows);
    const topicBarApplied = await topicBar0263Applied(rows);
    const sessionRefusalApplied = await sessionRefusal0266Applied(rows);
    assert.deepEqual(readers.map((r) => r.key), ['name-current-personal-world', 'name-historical-projection', 'name-call-attention-threads', 'name-replay-resolver']);
    for (const substitution of readers) {
      assert.ok(MIGRATION.includes(substitutedStatement(substitution)), `0210 writes ${substitution.key} verbatim`);
      const name = substitution.header.replace(/^FUNCTION /u, '').replace(/\($/u, '');
      const deployed = await rows("SELECT p.prosrc AS src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname || '.' || p.proname = $1", [name]);
      assert.equal(deployed.length, 1, name);
      const fencedBody = fenced ? reanchored0236(substitutedBody(substitution), name) : substitutedBody(substitution);
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 WP1.1 (migration 0253; a declared re-anchor): once 0253 is applied the four
      // readers read the current / as-of projections - the body above plus exactly 0253's counted edits (isr-01-0253-anchor.mjs).
      const repointedBody = repointed ? reanchored0253(fencedBody, name) : fencedBody;
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, migration 0256, 2026-12-15; a
      // declared re-anchor): once 0256 is applied a kept topic's origin may be erased, so a reader 0256 edits reports a
      // NULL origin as JSON null - the body above plus exactly 0256's counted edits (isr-01-0256-anchor.mjs).
      const identityBody = identityApplied ? reanchored0256(repointedBody, name) : repointedBody;
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (QAN-BL-INTEL-25 / DEC-11, migration 0263, 2026-12-15; a declared
      // re-anchor): once 0263 is applied a barred topic (an open erasure run's kept topic included) is in no attention context and
      // is unnamed on the session map, whose barred Readings are withheld - the body above plus exactly 0263's counted edits
      // (isr-01-0263-anchor.mjs); a reader 0263 does not edit (the personal world, the Replay resolver) is unchanged.
      const topicBody = topicBarApplied ? reanchored0263(identityBody, name) : identityBody;
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (G2 Final Acceptance Directions INTEL-25, migration 0266,
      // 2026-12-15; a declared re-anchor): once 0266 is applied the session map refuses a deleted conversation (its SESSION
      // mark) like another person's - the body above plus exactly 0266's counted edits (isr-01-0266-anchor.mjs); a reader
      // 0266 does not edit is unchanged.
      const refusedBody = sessionRefusalApplied ? reanchored0266(topicBody, name) : topicBody;
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0297 / 0301; declared): a topic named with forgotten words is not in the call's attention context - the
      // body above plus exactly the declared withholding edits; a reader they do not edit is unchanged.
      const derived = (await forgottenEvidence0301Applied(rows)) ? withholding(refusedBody, name) : refusedBody;
      // RE-ANCHORED by 0318 (Protection & Memory Control, declared): what the person asked to forget is not shown in the world - the body with exactly 0318's edits undone.
      // RE-ANCHORED by R3 WP4-A (0326, declared): the session map also gives what is held from other conversations and the person's words - exactly 0326's edits undone.
      // RE-ANCHORED by R3 WP2 (0328, declared): the world is read set by set and the map's text moved to its core - the text 0328 replaced, whole.
      assert.equal(before0326(name, before0318(`${name}()`, before0328(name, deployed[0].src))), derived, `the deployed ${name} is the derived body`);
      const holder = (await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [await holder0328(rows, name.endsWith('projection_v2') ? `${name}(uuid,integer)` : (await rows('SELECT to_regproc($1)::regprocedure::text AS f', [name]))[0].f)]))[0].src;
      assert.ok(holder.includes('QANDEEL_NAME') || holder.includes('qn.name_text'), name);
      assert.ok(holder.includes(TAG), name);
    }
    for (const fn of [UNDERSTAND, RELATIONS_READ, UNANALYSED, HISTORY]) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', true, ['search_path=""']], fn);
      for (const role of ['anon', 'authenticated']) {
        assert.equal((await rows("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]))[0].ok, false, `${role} ${fn}`);
      }
      assert.equal((await rows("SELECT has_function_privilege('service_role', $1, 'EXECUTE') AS ok", [fn]))[0].ok, true, fn);
    }
  });
  await report.section('T0e the understanding ledgers: RLS, no grant, no policy, append-only, removed with their Threads, never on the Thread', async () => {
    for (const table of [NAMES, RELATIONS]) {
      const [t] = await rows(`SELECT pg_get_userbyid(c.relowner) AS owner, c.relrowsecurity AS rls,
          (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies FROM pg_class c WHERE c.oid = $1::regclass`, [table]);
      assert.deepEqual([t.owner, t.rls, t.policies], ['postgres', true, 0], table);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
          assert.equal((await rows('SELECT has_table_privilege($1, $2, $3) AS ok', [role, table, privilege]))[0].ok, false, `${role} ${privilege} ${table}`);
        }
      }
      const fks = await rows("SELECT confrelid::regclass::text AS target, confdeltype AS del FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY 1", [table]);
      // D1: a relation also goes with the session whose judgement understood it.
      const allowed = table === RELATIONS ? ['conversation_sessions', 'conversation_threads'] : ['conversation_threads'];
      assert.ok(fks.length > 0 && fks.every((f) => allowed.includes(f.target) && f.del === 'c'), `${table} cascades from its Threads (and session) only`);
      const [{ n }] = await rows("SELECT count(*)::int AS n FROM pg_trigger WHERE tgrelid = $1::regclass AND tgname LIKE '%append_only' AND NOT tgisinternal", [table]);
      assert.equal(n, 1, `${table} is append-only`);
    }
    const threadColumns = (await rows("SELECT attname FROM pg_attribute WHERE attrelid = 'public.conversation_threads'::regclass AND attnum > 0 AND NOT attisdropped")).map((r) => r.attname);
    assert.ok(!threadColumns.some((c) => /label|title|name|parent/u.test(c)), 'conversation_threads stays label- and parent-free (0068)');
  });
}

// ------------------------------------------------------------------ T1 / T2 behaviour (one rolled-back transaction)
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('T1a a written exchange after a call with open halves joins the END of the order, once', async () => {
      const x = await activeCall();
      const t1 = await spokenTurn(x);
      const t2 = await spokenTurn(x);
      assert.equal(await endCall(x), 'ENDED');
      const before = await head(x.session);
      assert.equal(before.call_id, x.call);
      const e = await writtenExchange(x.user, x.session);
      assert.equal(await defer(x.user, x.session, e), 'DEFERRED');
      const [item] = await rows("SELECT call_turn_index, half, assistant_turn_id, queue_state FROM voice_private.call_analysis_queue WHERE turn_id = $1", [e.u]);
      assert.equal(item.half, 'EXCHANGE');
      assert.equal(item.assistant_turn_id, e.a);
      assert.equal(item.queue_state, 'PENDING');
      const [{ last }] = await rows('SELECT max(call_turn_index)::int AS last FROM voice_private.call_analysis_queue WHERE call_id = $1 AND turn_id <> $2', [x.call, e.u]);
      assert.ok(item.call_turn_index > last && item.call_turn_index > t2.idx && t2.idx > t1.idx, 'after every turn of the call');
      assert.deepEqual(await head(x.session), before, 'the head is still the earliest open half, never the written exchange');
      assert.equal(await defer(x.user, x.session, e), 'ALREADY_QUEUED');
      const e2 = await writtenExchange(x.user, x.session);
      assert.equal(await defer(x.user, x.session, e2), 'DEFERRED');
      const [second] = await rows('SELECT call_turn_index FROM voice_private.call_analysis_queue WHERE turn_id = $1', [e2.u]);
      assert.equal(second.call_turn_index, item.call_turn_index + 1, 'written exchanges keep their own order');
    });
    await report.isolated('T1b nothing open: NOT_DEFERRED (the written path establishes now); nothing queued', async () => {
      const user = await human();
      const session = await newSession(user);
      const e = await writtenExchange(user, session);
      assert.equal(await defer(user, session, e), 'NOT_DEFERRED');
      const [{ n }] = await rows('SELECT count(*)::int AS n FROM voice_private.call_analysis_queue WHERE session_id = $1', [session]);
      assert.equal(n, 0);
    });
    await report.isolated('T1c every open item settled: NOT_DEFERRED', async () => {
      const x = await activeCall();
      await spokenTurn(x);
      assert.equal(await endCall(x), 'ENDED');
      await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'COMPLETE', settled_at = clock_timestamp() WHERE call_id = $1", [x.call]);
      assert.equal(await defer(x.user, x.session, await writtenExchange(x.user, x.session)), 'NOT_DEFERRED');
    });
    await report.isolated('T1d a call in progress refuses (a written turn is not admitted during a call); nothing written', async () => {
      const x = await activeCall();
      await spokenTurn(x);
      // A written exchange inserted by the owner around the admission guard (the guard is 0192's; this proves 0210 alone).
      await q('ALTER TABLE public.conversation_turns DISABLE TRIGGER USER');
      const e = await writtenExchange(x.user, x.session);
      await q('ALTER TABLE public.conversation_turns ENABLE TRIGGER USER');
      await rejected(() => defer(x.user, x.session, e), ['55000'], /LIVE_CALL_IN_PROGRESS/u);
      const [{ n }] = await rows('SELECT count(*)::int AS n FROM voice_private.call_analysis_queue WHERE turn_id = $1', [e.u]);
      assert.equal(n, 0);
    });
    await report.isolated('T1e another person, an uncompleted reply, an unpaired turn: TEXT_EXCHANGE_NOT_DEFERRABLE', async () => {
      const x = await activeCall();
      await spokenTurn(x);
      assert.equal(await endCall(x), 'ENDED');
      const mine = await writtenExchange(x.user, x.session);
      const stranger = await human();
      await rejected(() => defer(stranger, x.session, mine), ['22023'], /TEXT_EXCHANGE_NOT_DEFERRABLE/u);
      const pending = await writtenExchange(x.user, x.session, 'GENERATING');
      await rejected(() => defer(x.user, x.session, pending), ['22023'], /TEXT_EXCHANGE_NOT_DEFERRABLE/u);
      await rejected(() => defer(x.user, x.session, { u: mine.u, a: pending.a }), ['22023'], /TEXT_EXCHANGE_NOT_DEFERRABLE/u);
      await rejected(() => defer(x.user, x.session, { u: mine.u, a: null }), ['22023'], /VOICE_REQUEST_INVALID/u);
    });

    await report.isolated('T2a diagnostics: codes recorded for the caller\'s own turn; a foreign turn refused', async () => {
      const user = await human();
      const session = await newSession(user);
      const e = await writtenExchange(user, session);
      await record(user, session, e.u, 'TEXT', 'ESTABLISHED', null, ['FOCUS_GROUNDING_PROMOTED', 'THREAD_CONTINUITY_HELD_INVALID_PROVIDER_PAYLOAD'], 1);
      await record(user, session, e.u, 'CALL_HALF', 'FAILED', 'PROVIDER_TIMEOUT', [], 2);
      await record(user, session, e.u, 'TEXT', 'DEFERRED', null, [], null);
      const stored = await rows('SELECT analysis_path, outcome, failure_class, codes FROM voice_private.semantic_analysis_diagnostics WHERE source_turn_id = $1 ORDER BY id', [e.u]);
      assert.equal(stored.length, 3);
      assert.deepEqual(stored[0].codes, ['FOCUS_GROUNDING_PROMOTED', 'THREAD_CONTINUITY_HELD_INVALID_PROVIDER_PAYLOAD']);
      const stranger = await human();
      const strangerSession = await newSession(stranger);
      const latest = async (who) => (await one('SELECT public.server_read_semantic_failure_class_v1($1, $2) AS c', [who, e.u])).c;
      assert.equal(await latest(user), 'PROVIDER_TIMEOUT', 'the latest FAILED class of the turn');
      assert.equal(await latest(stranger), null, 'nothing of another person');
      await rejected(() => record(stranger, strangerSession, e.u, 'TEXT', 'ESTABLISHED', null, []), ['42501'], /DIAGNOSTICS_SOURCE_NOT_OWNED/u);
      await rejected(() => record(user, strangerSession, e.u, 'TEXT', 'ESTABLISHED', null, []), ['42501'], /DIAGNOSTICS_SOURCE_NOT_OWNED/u);
    });
    await report.isolated('T2b diagnostics hold no words: content-shaped codes, too many codes and an incoherent class are refused', async () => {
      const user = await human();
      const session = await newSession(user);
      const e = await writtenExchange(user, session);
      for (const codes of [['كافيه'], ['opening a cafe'], ['lower_case'], ['A B'], ['A', null], [''], Array.from({ length: 65 }, () => 'X'), ['X'.repeat(65)]]) {
        await rejected(() => record(user, session, e.u, 'TEXT', 'ESTABLISHED', null, codes), ['23514'], /semantic_analysis_diagnostics_codes_check/u);
      }
      await rejected(() => record(user, session, e.u, 'TEXT', 'FAILED', null, []), ['23514'], /semantic_analysis_diagnostics_class_check/u);
      await rejected(() => record(user, session, e.u, 'TEXT', 'ESTABLISHED', 'PROVIDER_TIMEOUT', []), ['23514'], /semantic_analysis_diagnostics_class_check/u);
      await rejected(() => record(user, session, e.u, 'TEXT', 'FAILED', 'SOMETHING_ELSE', []), ['23514'], /semantic_analysis_diagnostics_class_check/u);
      await rejected(() => record(user, session, e.u, 'VOICE', 'ESTABLISHED', null, []), ['23514'], /semantic_analysis_diagnostics_path_check/u);
    });
    await report.isolated('T3 a Memory command turn is read structurally and content-free, and only for its owner', async () => {
      const user = await human();
      const session = await newSession(user);
      const command = await writtenExchange(user, session);
      const ordinary = await writtenExchange(user, session);
      await owner();
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome)
               VALUES ($1, $2, $3, $4, 'INSPECT', 'NOTHING_REMEMBERED')`, [randomUUID(), user, session, command.u]);
      const isCommand = async (who, turn) => (await one('SELECT public.server_read_turn_is_memory_command_v1($1, $2) AS c', [who, turn])).c;
      assert.equal(await isCommand(user, command.u), true, 'the turn that issued a Memory command');
      assert.equal(await isCommand(user, ordinary.u), false, 'an ordinary turn');
      assert.equal(await isCommand(await human(), command.u), false, 'nothing of another person');
    });
    await report.isolated('T4 the understanding writer: own Threads only, at a committed position, normalised, a name\'s first record wins, refused whole when unusable', async () => {
      const user = await human();
      const session = await newSession(user);
      const [u1, u2] = await units(user, session, ['USER', 'USER']);
      const cafe = await thread(user, session, u1, 'الكافيه');
      const menu = await thread(user, session, u2, 'المنيو');
      const at = { session, sp: u2.sp };
      assert.equal(await understand(user, menu, '  منيو   الكافيه ', [{ relatedThreadId: cafe, relation: 'PART_OF' }], at), 'RECORDED');
      await owner();
      assert.deepEqual(await rows(`SELECT name_text, prompt_version FROM ${NAMES} WHERE thread_id = $1`, [menu]),
        [{ name_text: 'منيو الكافيه', prompt_version: 'probe-establishment-prompt-v1' }]);
      assert.deepEqual(await relationsOf(user, [menu, cafe]), [pair(menu, cafe, 'PART_OF')], 'stored once, in one orientation');
      assert.equal(await understand(user, menu, 'اسم تاني', [], at), 'ALREADY_RECORDED', 'a name: the first record wins');
      await owner();
      assert.equal((await rows(`SELECT name_text FROM ${NAMES} WHERE thread_id = $1`, [menu]))[0].name_text, 'منيو الكافيه');
      assert.equal(await understand(user, cafe, null, [], at), 'ALREADY_RECORDED', 'no name and no relation: nothing is written');
      await owner();
      assert.equal((await rows(`SELECT count(*)::int AS n FROM ${NAMES} WHERE thread_id = $1`, [cafe]))[0].n, 0, 'an unnamed topic keeps the person\'s wording');
      const stranger = await human();
      const strangerSession = await newSession(stranger);
      const [s1] = await units(stranger, strangerSession, ['USER']);
      const theirs = await thread(stranger, strangerSession, s1, 'حاجة تانية');
      await rejected(() => understand(stranger, menu, 'x', [], { session: strangerSession, sp: s1.sp }), ['42501'], /THREAD_UNDERSTANDING_NOT_OWNED/u);
      await rejected(() => understand(user, cafe, 'x', [{ relatedThreadId: theirs, relation: 'RELATED' }], at), ['42501'], /THREAD_UNDERSTANDING_NOT_OWNED/u);
      await rejected(() => understand(user, cafe, 'x', [], { session: strangerSession, sp: s1.sp }), ['42501'], /THREAD_UNDERSTANDING_NOT_OWNED/u, 'another person\'s session');
      await rejected(() => understand(user, cafe, 'x', [], { session, sp: u2.sp + 1 }), ['22023'], /THREAD_UNDERSTANDING_INVALID/u, 'a position not yet committed');
      await rejected(() => understand(user, cafe, null, [{ relatedThreadId: menu, relation: 'RELATED' }], { session, sp: u1.sp }), ['22023'], /THREAD_UNDERSTANDING_INVALID/u,
        'never related before the topic exists (no hindsight)');
      for (const [name, relations] of [['x'.repeat(61), []], ['   ', []], ['x', [{ relatedThreadId: cafe, relation: 'PARENT' }]],
        ['x', [{ relatedThreadId: cafe, relation: 'RELATED' }].map((r) => ({ ...r, relatedThreadId: 'not-a-uuid' }))], ['x', [{ relatedThreadId: cafe }]],
        ['x', ['RELATED']]]) {
        await rejected(() => understand(user, cafe, name, relations, at), ['22023'], /THREAD_UNDERSTANDING_INVALID/u);
      }
      await rejected(() => understand(user, cafe, 'x', [{ relatedThreadId: cafe, relation: 'RELATED' }], at), ['22023'], /THREAD_UNDERSTANDING_INVALID/u);
      await owner();
      assert.equal((await rows(`SELECT count(*)::int AS n FROM ${NAMES} WHERE thread_id = $1`, [cafe]))[0].n, 0, 'a refusal writes nothing');
      await rejected(() => q(`UPDATE ${NAMES} SET name_text = 'changed' WHERE thread_id = $1`, [menu]), ['55000'], /append-only/u);
      await rejected(() => q(`UPDATE ${RELATIONS} SET relation = 'RELATED' WHERE user_id = $1`, [user]), ['55000'], /append-only/u);
    });
    await report.isolated('T5 the name of a topic: alias, then ANDEEL\'s name, then the grounding wording - COSMOS, the evaluator and Replay', async () => {
      const x = await activeCall();
      const [u1, u2, u3] = await units(x.user, x.session, ['USER', 'USER', 'USER']);
      const named = await thread(x.user, x.session, u2, 'المكان ده');
      const unnamed = await thread(x.user, x.session, u1, 'الشغل');
      assert.equal(await understand(x.user, named, 'فكرة فتح الكافيه', [], { session: x.session, sp: u2.sp }), 'RECORDED');
      // COSMOS: ANDEEL's name over the wording; the wording where ANDEEL named nothing.
      let names = await worldNames(x.user);
      assert.deepEqual(names[named], ['فكرة فتح الكافيه', 'QANDEEL_NAME']);
      assert.deepEqual(names[unnamed], ['الشغل', 'GROUNDING_WORDING']);
      // The evaluator's Threads are matched by the same name COSMOS shows.
      const attention = async () => Object.fromEntries((await one('SELECT json_agg(r) AS a FROM public.server_read_call_attention_threads_v1($1, $2, 64) r', [x.user, x.call])).a
        .map((r) => [r.thread_id, r.name]));
      assert.equal((await attention())[named], 'فكرة فتح الكافيه');
      assert.equal((await attention())[unnamed], 'الشغل');
      // Replay: never before the Thread is established; from its establishing position, ANDEEL's name.
      assert.deepEqual(await nameAt(x.user, named, x.session, u1.sp), [null, 'NONE', 'NONE'], 'no name before the Thread exists');
      assert.deepEqual(await nameAt(x.user, named, x.session, u2.sp), ['فكرة فتح الكافيه', 'QANDEEL_NAME', 'ESTABLISHMENT_JUDGEMENT']);
      assert.deepEqual(await nameAt(x.user, unnamed, x.session, u1.sp), ['الشغل', 'GROUNDING_WORDING', 'GROUNDING_RESOLUTION']);
      // The person renames it: their name wins everywhere from then on; Replay's past keeps ANDEEL's.
      await alias(x.user, named, 'الكافيه بتاعي');
      names = await worldNames(x.user);
      assert.deepEqual(names[named], ['الكافيه بتاعي', 'USER_ALIAS'], 'a rename always wins');
      assert.equal((await attention())[named], 'الكافيه بتاعي');
      assert.deepEqual(await nameAt(x.user, named, x.session, u3.sp), ['فكرة فتح الكافيه', 'QANDEEL_NAME', 'ESTABLISHMENT_JUDGEMENT'], 'the past is not rewritten');
      await units(x.user, x.session, ['USER']);
      assert.equal((await nameAt(x.user, named, x.session, u3.sp + 1))[1], 'USER_ALIAS', 'shown from the position after the rename');
      // Isolation: another person sees nothing.
      assert.deepEqual(await nameAt(await human(), named, x.session, u3.sp), [null, 'NONE', 'NONE']);
    });
    await report.isolated('T6 the unanalysed written exchanges: oldest first, a stranded one marked (D2), never another person\'s', async () => {
      const user = await human();
      const session = await newSession(user);
      const exchange = async (analysed) => {
        const e = await writtenExchange(user, session);
        // MAP-RECOVERY-01 (CI on 3654274e): the person's turn, THEN the reply, each in its own statement - one UPDATE over
        // both rows visits them in no guaranteed order (an index scan goes by id), which could stamp the reply first.
        for (const id of [e.u, e.a]) await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = $1', [id]);
        if (analysed) {
          await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint,
                     source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model,
                     segmentation_prompt_version)
                   VALUES (gen_random_uuid(), $1, $2, $3, sha256($4::bytea), sha256($4::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
          [user, session, e.u, Buffer.from(e.u)]);
        }
        return e;
      };
      const marked = async (who, before) => (await server(`SELECT id, stranded FROM ${UNANALYSED.replace(/\(uuid.*$/u, '')}($1, $2, $3)`, [who, session, before]))
        .map((r) => [r.id, r.stranded]);
      const read = async (who, before) => (await marked(who, before)).map(([id]) => id);
      const stranded = await exchange(false);
      await exchange(true);
      const e1 = await exchange(false);
      const e2 = await exchange(false);
      const now = await exchange(false);
      // RE-ANCHORED (D2, the Product Owner, 2026-12-02): an exchange before a later analysed turn is no longer withheld;
      // it is offered, marked stranded, so its knowledge can still be acquired - at the current position, never its own.
      assert.deepEqual(await marked(user, now.u), [[stranded.u, true], [stranded.a, true], [e1.u, false], [e1.a, false], [e2.u, false], [e2.a, false]],
        'every unanalysed exchange, oldest first; the one before an analysed turn marked stranded');
      assert.deepEqual(await marked(user, e1.u), [[stranded.u, true], [stranded.a, true]], 'only what precedes the given turn');
      assert.deepEqual(await read(await human(), now.u), [], 'nothing of another person');
      await owner();
      await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint,
                 source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model,
                 segmentation_prompt_version)
               VALUES (gen_random_uuid(), $1, $2, $3, sha256($4::bytea), sha256($4::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
      [user, session, e1.u, Buffer.from(e1.u)]);
      assert.deepEqual(await read(user, now.u), [stranded.u, stranded.a, e2.u, e2.a], 'an analysed exchange is never offered again');
      await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint,
                 source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model,
                 segmentation_prompt_version)
               VALUES (gen_random_uuid(), $1, $2, $3, sha256($4::bytea), sha256($4::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
      [user, session, stranded.u, Buffer.from(stranded.u)]);
      assert.deepEqual(await read(user, now.u), [e2.u, e2.a], 'a stranded exchange, once kept, is never offered again');
      await rejected(() => read(user, null), ['22023'], /VOICE_REQUEST_INVALID/u);
    });
    await report.isolated('T7 the failure history: paid and internal failures counted, an unreachable provider never; codes only', async () => {
      const user = await human();
      const session = await newSession(user);
      const e = await writtenExchange(user, session);
      const history = async (who) => (await server(`SELECT * FROM ${HISTORY.replace(/\(uuid.*$/u, '')}($1, $2)`, [who, e.u]))[0];
      assert.deepEqual(await history(user), { paid_failures: 0, latest_class: null });
      for (const cls of ['PROVIDER_UNREACHABLE', 'PROVIDER_TIMEOUT', 'PROVIDER_UNREACHABLE', 'PROVIDER_REJECTED', 'DEFERRED', 'STALE']) {
        await record(user, session, e.u, 'TEXT', 'FAILED', cls, []);
      }
      await record(user, session, e.u, 'TEXT', 'ESTABLISHED', null, []);
      assert.deepEqual(await history(user), { paid_failures: 3, latest_class: 'STALE' });
      assert.deepEqual(await history(await human()), { paid_failures: 0, latest_class: null }, 'nothing of another person');
    });
    await report.isolated('T8 evolving relations (D1): discovered later, corrected, withdrawn, never duplicated, the past kept as it was known', async () => {
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0213, D-CTKL-02 / S2): a relation record now carries the
      // disclosure anchor of its own transaction (the Session's Live Head, or the world alone), and "as known at a
      // position" follows 0072's law over that anchor. The understanding is therefore recorded as the conversation
      // advances - one transaction per record, as the server's RPC runs - and a record made at a later Live Head about an
      // earlier position is the negative control: known from where it was made, never from where it was understood.
      const user = await human();
      const session = await newSession(user);
      const [u1, u2, u3] = await units(user, session, ['USER', 'USER', 'USER']);
      const work = await thread(user, session, u1, 'الشغل');
      const sleep = await thread(user, session, u2, 'النوم');
      const travel = await thread(user, session, u3, 'السفر');
      const all = [work, sleep, travel];
      const FOCUS = 'focus-resolution-anchored-v4';
      /** The one thing COMMIT does to the capture context: a new transaction starts with none (0072). */
      const fresh = async () => { await owner(); await q("SELECT set_config('qandeel.historical_capture_context', '', true)"); };
      const understood = async (...args) => { await fresh(); return understand(...args); };
      // The projections these fixtures support: Replay's topic at positions 1..6, and the current Personal World.
      const projection = async () => {
        const replay = [];
        for (const sp of [1, 2, 3, 4, 5, 6]) for (const t of all) replay.push(await nameAt(user, t, session, sp));
        return JSON.stringify([replay, await worldNames(user)]);
      };
      const before = await projection();
      await owner();
      // 1. Two topics established independently, unrelated until the conversation says otherwise.
      assert.deepEqual(await relationsOf(user, all), [], 'independent at establishment');
      const [u4] = await units(user, session, ['USER']);
      assert.equal(await understood(user, sleep, null, [{ relatedThreadId: work, relation: 'RELATED' }], { session, sp: u4.sp }, FOCUS), 'RECORDED');
      assert.deepEqual(await relationsOf(user, all), [pair(sleep, work, 'RELATED')], 'related later, between two existing topics');
      // 5. An equivalent judgement - repeated, or stated from the other side - writes nothing.
      assert.equal(await understood(user, sleep, null, [{ relatedThreadId: work, relation: 'RELATED' }], { session, sp: u4.sp }, FOCUS), 'ALREADY_RECORDED');
      const [u5] = await units(user, session, ['USER']);
      assert.equal(await understood(user, work, null, [{ relatedThreadId: sleep, relation: 'RELATED' }], { session, sp: u5.sp }, FOCUS), 'ALREADY_RECORDED');
      // 2. A correction: the sleep problem is part of the work topic.
      assert.equal(await understood(user, sleep, null, [{ relatedThreadId: work, relation: 'PART_OF' }], { session, sp: u5.sp }, FOCUS), 'RECORDED');
      assert.equal(await understood(user, work, null, [{ relatedThreadId: sleep, relation: 'CONTAINS' }], { session, sp: u5.sp }, FOCUS), 'ALREADY_RECORDED',
        'the same understanding from the broader side');
      assert.deepEqual(await relationsOf(user, all), [pair(sleep, work, 'PART_OF')], 'the latest understanding is the current one');
      // 3. The person corrects it: they are not connected after all.
      const [u6] = await units(user, session, ['USER']);
      assert.equal(await understood(user, work, null, [{ relatedThreadId: sleep, relation: 'NOT_RELATED' }], { session, sp: u6.sp }, FOCUS), 'RECORDED');
      assert.deepEqual(await relationsOf(user, all), [], 'withdrawn');
      // 4. A pair never related stays independent: NOT_RELATED there writes nothing.
      assert.equal(await understood(user, travel, null, [{ relatedThreadId: work, relation: 'NOT_RELATED' }], { session, sp: u6.sp }, FOCUS), 'ALREADY_RECORDED');
      await owner();
      const history = async () => (await rows(`SELECT relation, understood_sp, anchor_session_id, anchor_session_position, anchor_world_version
                                                 FROM ${RELATIONS} WHERE user_id = $1 ORDER BY id`, [user]))
        .map((r) => [r.relation, r.understood_sp, r.anchor_session_id, r.anchor_session_position]);
      assert.deepEqual(await history(),
        [[pair(sleep, work, 'RELATED')[2], u4.sp, session, u4.sp], [pair(sleep, work, 'PART_OF')[2], u5.sp, session, u5.sp], ['NOT_RELATED', u6.sp, session, u6.sp]],
        'one record per change, each at the position it was understood and anchored where it was made; none rewritten');
      const versions = (await rows(`SELECT anchor_world_version AS v FROM ${RELATIONS} WHERE user_id = $1 ORDER BY id`, [user])).map((r) => Number(r.v));
      assert.ok(versions.every((v, i) => v >= 1 && (i === 0 || v > versions[i - 1])), 'each record advanced the World Semantic Clock once');
      // 6. The past as it was known: nothing before it was understood, and each position keeps its own understanding.
      assert.deepEqual(await relationsOf(user, all, { session, sp: u3.sp }), [], 'no hindsight before the discovery');
      assert.deepEqual(await relationsOf(user, all, { session, sp: u4.sp }), [pair(sleep, work, 'RELATED')]);
      assert.deepEqual(await relationsOf(user, all, { session, sp: u5.sp }), [pair(sleep, work, 'PART_OF')]);
      assert.deepEqual(await relationsOf(user, all, { session, sp: u6.sp }), []);
      // 7. The negative control (QAN-BL-INTEL-10): understood ABOUT position 4 but recorded now, at Live Head 6. It is known
      // from 6 on - where it was made - and positions 4 and 5 keep exactly what they knew; the understood position is kept.
      assert.equal(await understood(user, travel, null, [{ relatedThreadId: sleep, relation: 'RELATED' }], { session, sp: u4.sp }, FOCUS), 'RECORDED');
      assert.deepEqual(await relationsOf(user, all, { session, sp: u4.sp }), [pair(sleep, work, 'RELATED')], 'position 4 does not learn it');
      assert.deepEqual(await relationsOf(user, all, { session, sp: u5.sp }), [pair(sleep, work, 'PART_OF')], 'nor position 5');
      assert.deepEqual(await relationsOf(user, all, { session, sp: u6.sp }), [pair(travel, sleep, 'RELATED')], 'known from the Live Head it was made at');
      assert.deepEqual((await history()).at(-1), [pair(travel, sleep, 'RELATED')[2], u4.sp, session, u6.sp], 'understood at 4, anchored at 6');
      // 8. Another session, begun afterwards, knows the world as it stood when it began (its baseline): the withdrawal and
      // the late record alike; its own first position discloses them.
      const later = await newSession(user);
      const [l1] = await units(user, later, ['USER']);
      assert.deepEqual(await relationsOf(user, all, { session: later, sp: l1.sp }), [pair(travel, sleep, 'RELATED')], 'known by its baseline');
      // The existing projections are untouched by any of it.
      assert.equal(await projection(), before, 'Replay\'s topics at every position and the Personal World are byte-identical');
      await owner();
      // Isolation.
      assert.deepEqual(await relationsOf(await human(), all), [], 'nothing of another person');
      await rejected(() => relationsOf(user, all, { session, sp: null }), ['22023'], /VOICE_REQUEST_INVALID/u);
    });
    await report.isolated('T2c the account erasure removes the person\'s diagnostics with the person', async () => {
      const user = await human();
      const session = await newSession(user);
      const e = await writtenExchange(user, session);
      await record(user, session, e.u, 'TEXT', 'ESTABLISHED', null, []);
      const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
          VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
      assert.equal((await one('SELECT public.server_erase_account_v1($1) AS outcome', [del.id])).outcome, 'ERASED');
      const [{ n }] = await rows('SELECT count(*)::int AS n FROM voice_private.semantic_analysis_diagnostics WHERE user_id = $1', [user]);
      assert.equal(n, 0);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
  const [left] = await rows("SELECT count(*)::int AS n FROM voice_private.voice_launch_capability_states WHERE feature_flag_state <> 'DISABLED' OR launch_requirements_state <> 'UNSATISFIED'");
  assert.equal(left.n, 0, 'every scope DISABLED / UNSATISFIED again');
}

runVerifier('0210', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0210', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
