// Real-PostgreSQL verifier for migration 0259 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 1 Final Corrective Round): B-1 THE
// SET-BASED READ BAR and DEC-16 THE RETRIEVAL RESPONSIBILITY. Synthetic data only: no provider is called, every text is
// placeholder text. Every scenario but the races runs inside one transaction that is ROLLED BACK; the races commit a
// synthetic person over three connections and remove it through the governed account erasure.
//
// The OLD bar is not remembered, it is RE-DERIVED: every function 0259 edits is reversed through its declared counted edits
// (isr-01-0259-anchor.mjs) and installed beside the live one in a scratch schema (isr0259_old, inside the rolled-back
// transaction), its calls to the other bar functions re-pointed there, so the old per-item chain is compared, whole, with the
// new set-based one on the same rows.
//
//   C0  catalogue: the relations postgres-owned, private, INLINABLE and inlined (no Function Scan of them; one anti-join);
//       the declared edits exactly the migration's, each carried by the live body and reversing to a body that names no
//       relation; the supporting indexes; DEC-16 declared everywhere the seven are; nobody activated
//   E1  EXHAUSTIVE EQUIVALENCE on a fixture world carrying EVERY bar reason - Reading / Memory (FORGET) / topic / conversation
//       / unit / focus / knowledge-item marks of both reasons (owner deletion, consent erasure), owner-deletion lineage
//       closures (and a consent-erasure run that must NOT bar), Readings of a deleted conversation, Readings resting only
//       on forgotten or closure Memories (derived: through contradicting evidence too; a Reading bound to a live topic or
//       keeping a live support stays), statuses that are not knowledge, lineage through all six paths with permitted and
//       not-permitted evidence epochs, a second person's marks on the first person's ids: old and new agree on every
//       (person, kind, id) - subject_barred, in_deletion_closure, reading_barred, barred_ids, knowledge_item_barred (every
//       item kind, every session), the lineage, the paused lineage, the unbarred item set, the paused item set, both filters.
//       0255 (B-4): a Reading excluded as an unstated sensitive inference (barred by the old chain too, so identical), and a
//       topic whose ANDEEL name is excluded: its topic-name item (whose text IS that name) is barred by the new bar only -
//       the REFERENCE is the old chain plus exactly that one declared rule, and the delta against the pure old chain is
//       counted and must be exactly the excluded names' topic-name items. 0256 (DEC-14 K5): kept topics / Memories of an
//       OPEN run barred (a Reading resting only on such a Memory is not: 0249 derives from FORGET marks, old and new
//       alike), those of an ERASED run read again. The reply's topic
//       names (newly bar-aware): exactly the old names minus the barred topics
//   K1  DEC-17 (0257): a never-granted person's erase-now - its request run (CONSENT_ERASURE, no withdrawal) bars nothing by
//       itself; 0257's marks (its INSERT, verbatim) bar every subject at once; old and new identical before and after
//   E2  RANDOMIZED EQUIVALENCE: 24 seeded random worlds (every reason drawn at random, two people), the same comparisons
//   R1  READERS, old body vs new body on the world, under every consent state (gate not installed, GRANTED, PAUSED,
//       WITHDRAWN) and mode: the hybrid search, the index work reader, both filters, the topic page - byte for byte; the
//       barred items are absent and the unbarred present
//   M1  MERGE / RETIREMENT through the 0253 projections: a synthetic ledger revision merging a topic and retiring another,
//       and one resting on a deleted conversation (0253's read fence through subject_barred_v1): the projections answer the
//       same through the old and the new bar
//   P1  NULL inputs: knowledge_item_barred_v1 fails CLOSED on a missing id; subject_barred_v1 / reading_barred_v1 on NULL
//       never bar a real item (the readers never pass NULL)
//   D1..D5  DEC-16: LEGACY (the legacy read path, nothing of the unified path); HELD (reads continue on the current
//       projection, nothing written: no vector claimed or written, no owed record for RETRIEVAL while another HELD
//       responsibility still owes); the automatic hold after three retrieval failures (nothing listed as owed); holding
//       INTERPRETATION does not stop retrieval and holding RETRIEVAL does; RETRIEVAL decision records accepted
//   RACE1..RACE4  two connections (and a third, the owner): an owner deletion of a Reading, of a conversation, a Memory
//       FORGET (a derived Reading) and a consent WITHDRAWAL each COMMIT while a retrieval loop runs: every read STARTED after
//       the commit was acknowledged excludes the item (search, filter, relation); a transaction whose snapshot predates the
//       commit is the only reader that may still see it (the snapshot model; a new transaction never does)
//   X15 / X16 NEGATIVE CONTROLS (0256): the open-run kept items dropped from the closure relation; the open-run condition
//       dropped (a detached kept item stays barred); X17: the reply's topic names without the bar
//   X18 NEGATIVE CONTROL: 0249's derived Readings with the Memory probe broken (no Memory found by id: a Reading with a
//       live support would be derived-barred) - the probe 0259 adds must find exactly the Memories the text join found
//   X13 / X14 NEGATIVE CONTROLS (0255): the excluded-Reading branch dropped from the relation; the excluded-name rule dropped
//       from the unbarred items - each caught by the equivalence
//   X1..X12 NEGATIVE CONTROLS (each an in-place weakening, rolled back): each bar reason dropped from the relation (marks,
//       closure, the closure's origin, a conversation's Readings, derived Readings), the kind map weakened, the missing-id
//       fail-closed removed, a lineage path dropped - each caught by the equivalence; a STALE CACHED bar caught by the race
//       check; the RETRIEVAL owed exclusion removed, the responsibility mapped back to INTERPRETATION, the automatic hold
//       without RETRIEVAL - each caught by its DEC-16 scenario
//
// THE ORACLE'S RUN TIME (QAN-BL-INTEL-27). equivalence() compares the SAME universe of (person, kind, id, session) tuples
// against the SAME re-derived old chain; what changed is only how often each side is evaluated:
//   - each side is evaluated ONCE per argument tuple into a comparison table (cmp_subject, cmp_reading, cmp_ids, cmp_item,
//     cmp_lineage, in the scratch schema, rolled back with it) and every count is read from those tables - the earlier
//     single statement evaluated the old item bar three times and the pure one twice per tuple;
//   - the OLD chain's derived Readings (readings_resting_on_barred_memories_v1: STABLE, a function of the person alone,
//     asserted so at install) are computed once per person per oracle call into resting_memo, which the old
//     reading_barred_v1 / barred_ids_v1 read INSTEAD OF calling the same function again on every row; the memo is filled
//     by calling that very function and is emptied when the oracle returns, so every other caller of the old chain (the
//     old readers, the revision fence) computes it directly. The LIVE functions are called per tuple, untouched.
// Every oracle call asserts that its tables hold the whole cross product and adds its tuple counts to the scenario's
// coverage line ("0259 coverage ..."), so what was compared is visible in the log. VERIFY_0259_ORACLE=legacy runs the
// earlier single-statement oracle against the un-memoized old chain (the same counts, the same coverage line); it is kept
// so that the two can be compared, tuple for tuple, on the same world.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { EDITED_0259, RELATIONS_0259, RESPONSIBILITIES_0259, before0291, declaredEdits0259, reverse0259 } from './isr-01-0259-anchor.mjs';
import { RESTING_0262, derivedBar0262Applied, referenceHeld0262, reverse0262 } from './isr-01-0262-anchor.mjs';
import { referenceTopics0263, reverse0263, topicBar0263Applied } from './isr-01-0263-anchor.mjs';

const LABEL = '0259';
let derived0262 = false;   // 0262 (§6A) applied: read once at the start
let topics0263 = false;    // 0263 (QAN-BL-INTEL-25) applied: read once at the start
const URL_ = process.env.DATABASE_URL;
if (!URL_) throw new Error('DATABASE_URL is required. Add it to the ignored local .env file.');
const owner = new pg.Client({ connectionString: URL_ });
const readerB = new pg.Client({ connectionString: URL_ });
const writerA = new pg.Client({ connectionString: URL_ });
const q = (s, v = []) => owner.query(s, v);
const rows = async (s, v = []) => (await q(s, v)).rows;
const one = async (s, v = []) => (await rows(s, v))[0];
const asOwner = async () => { await q('RESET ROLE'); await q("SELECT set_config('request.jwt.claims', '', false)"); };
const SCRATCH = 'isr0259_old';
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9257';
const SUBJECT_KINDS = ['MEMORY', 'READING', 'THREAD', 'SESSION', 'UNIT', 'EMERGING_FOCUS', 'KNOWLEDGE_ITEM'];
const ITEM_KINDS = ['READING', 'MEMORY_ITEM', 'TOPIC_NAME_GIST', 'EPISODE_DIGEST', 'OTHER_KIND'];
const SEARCH = 'server_unified_retrieval_v1';
const ORACLES = ['set', 'legacy'];
let oracle = process.env.VERIFY_0259_ORACLE ?? 'set';
if (!ORACLES.includes(oracle)) throw new Error(`VERIFY_0259_ORACLE must be one of ${ORACLES.join(' / ')}`);
const EXPECTED_EDITED = [
  'cognition_private.in_deletion_closure_v1(uuid,text,uuid)', 'cognition_private.subject_barred_v1(uuid,text,uuid)',
  'cognition_private.reading_barred_v1(uuid,uuid)', 'cognition_private.barred_ids_v1(uuid,text)',
  'cognition_private.knowledge_item_barred_v1(uuid,text,uuid,uuid)', 'cognition_private.knowledge_item_lineage_v1(uuid,text,uuid)',
  'cognition_private.knowledge_item_paused_lineage_v1(uuid,text,uuid)',
  'public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamp with time zone,integer)',
  'public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)', 'public.server_cognition_read_filter_v1(uuid,text,uuid[])',
  'public.server_cognition_suppression_filter_v1(uuid,text,uuid[])', 'andeel_reply_intent_private.topic_names_v1(uuid)',
  'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', 'cognition_private.reply_retrieval_responsibility_v1()', 'public.server_record_cognitive_failure_v1(uuid,jsonb)',
  'public.server_owed_cognitive_work_v1(uuid,text,integer)', 'cognition_private.record_held_evidence_owed_v1()',
  'cognition_private.readings_resting_on_barred_memories_v1(uuid)',
];
// The old chain re-derived beside the live one: the B-1 functions 0259 edits, and 0249's derived Readings (which call
// subject_barred_v1, and whose Memory probe 0259 adds - reversed too), so the OLD chain is old end to end.
const OLD_CHAIN = [...EXPECTED_EDITED.slice(0, 13), 'cognition_private.readings_resting_on_barred_memories_v1(uuid)'];
const TOPIC_NAMES = 'andeel_reply_intent_private.topic_names_v1(uuid)';
const nameOf = (sig) => sig.replace(/\(.*$/u, '').replace(/^[a-z_]+\./u, '');

// ------------------------------------------------------------------------------------------------------------ the old bar
async function installOld() {
  await asOwner();
  await q(`CREATE SCHEMA ${SCRATCH}`);
  await q('SET LOCAL check_function_bodies = off');   // the chain refers to itself; it is complete before any call
  const names = OLD_CHAIN.map(nameOf);
  for (const fn of OLD_CHAIN) {
    const live = before0291((await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d, fn);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (§6A, 2026-12-15; a declared re-anchor): once 0262 is applied the
    // derived Readings start from every barred Memory (not only the FORGET marks). The old chain undoes 0262's counted edits and
    // then 0259's, and its derived Readings are the REFERENCE: the old body plus exactly 0262's rule written out from the
    // tables (referenceHeld0262: the marked Memories, owner-deletion closure Memories, and an open run's kept Memories).
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (QAN-BL-INTEL-25 / DEC-11, 2026-12-15; a declared re-anchor): once
    // 0263 is applied the derived Readings also start from every barred TOPIC. Its counted edits are undone first, and the
    // reference then carries exactly 0263's rule written out from the tables (referenceTopics0263: the topic marks, owner-
    // deletion closure topics, and an open run's kept topics) - the old chain stays old, the reference stays the tables.
    const pre0263 = fn === RESTING_0262 && topics0263 ? reverse0263(live, fn) : live;
    const pre0262 = fn === RESTING_0262 && derived0262 ? reverse0262(pre0263, fn) : pre0263;
    let body = EXPECTED_EDITED.includes(fn) ? reverse0259(pre0262, fn) : pre0262;
    if (fn === RESTING_0262 && derived0262) body = referenceHeld0262(body);
    if (fn === RESTING_0262 && topics0263) body = referenceTopics0263(body);
    assert.ok(!/barred_set_v1|barred_subjects_v1|owner_deletion_closure_v1|unbarred_knowledge_items_v1|knowledge_lineage_v1|paused_lineage_items_v1|ISR-01 \(0259/u.test(body),
      `${fn}: the re-derived body is the pre-0259 body`);
    for (const n of names) body = body.replace(new RegExp(`\\b(?:cognition_private|public|andeel_reply_intent_private)\\.${n}\\(`, 'gu'), `${SCRATCH}.${n}(`);
    if (oracle === 'set' && MEMO_READERS.includes(fn)) {
      // The one hoist (QAN-BL-INTEL-27): this old body reads the person's derived Readings from the memo when the oracle
      // has filled it for that person, and calls the old function exactly as before when it has not.
      assert.equal(body.split(RESTING_CALL).length - 1, 1, `${fn}: the old body calls the derived Readings once`);
      body = body.replace(RESTING_CALL, () => RESTING_MEMO);
    }
    await q(body);
    if (fn === ITEM_BARRED) {
      // The pure old item bar, kept for the delta; the reference item bar = the old one plus exactly 0259's declared rule for
      // a topic-name item of an ANDEEL name 0255 excluded (0243's text format 1 is that name). Nothing else differs.
      await q(body.replace(`FUNCTION ${SCRATCH}.knowledge_item_barred_v1(`, `FUNCTION ${SCRATCH}.knowledge_item_barred_pure_v1(`));
      assert.equal(body.split(OLD_ITEM_BAR_END).length - 1, 1, 'the old item bar ends once');
      await q(body.replace(OLD_ITEM_BAR_END, `${OLD_ITEM_BAR_END}      OR (p_kind = 'TOPIC_NAME_GIST' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', p_item_id))\n`));
    }
  }
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 6A (0307, QAN-BL-INTEL-47; declared): this verifier proves the BAR. What is withheld from the
  // supply beside it (one forgotten support is enough) is 0307's own rule and has its own verifier; inside these scenarios it is 0301's, as before.
  const rule0301 = readFileSync('database/migrations/0301_intel_semantic_review_01_forgotten_evidence_v1.sql', 'utf8').match(/CREATE FUNCTION (cognition_private\.reading_withheld_v1[\s\S]*?\n\$\$;)/u);
  if ((await one("SELECT to_regprocedure('cognition_private.reading_withheld_v1(uuid,uuid)') IS NOT NULL AS live")).live) await q(`CREATE OR REPLACE FUNCTION ${rule0301[1]}`);
  if (oracle === 'set') {
    const resting = await one(`SELECT p.provolatile v, p.pronargs n FROM pg_proc p WHERE p.oid = '${SCRATCH}.readings_resting_on_barred_memories_v1(uuid)'::regprocedure`);
    assert.deepEqual([resting.v === 'v', resting.n], [false, 1], 'the old derived Readings are not volatile and depend on the person alone: one value per person per statement');
    await q(`CREATE TABLE ${SCRATCH}.resting_memo (user_id uuid PRIMARY KEY, ids uuid[])`);
  }
}
const MEMO_READERS = ['cognition_private.reading_barred_v1(uuid,uuid)', 'cognition_private.barred_ids_v1(uuid,text)'];
const RESTING_CALL = `${SCRATCH}.readings_resting_on_barred_memories_v1(p_user_id)`;
const RESTING_MEMO = `(CASE WHEN EXISTS (SELECT 1 FROM ${SCRATCH}.resting_memo c WHERE c.user_id = p_user_id)
                         THEN (SELECT c.ids FROM ${SCRATCH}.resting_memo c WHERE c.user_id = p_user_id) ELSE ${RESTING_CALL} END)`;
const ITEM_BARRED = 'cognition_private.knowledge_item_barred_v1(uuid,text,uuid,uuid)';
const OLD_ITEM_BAR_END = '    ELSE true END\n';
/** Replaces exactly one occurrence of `from` in the live definition of `fn` and installs it (inside the scenario). */
async function rewrite(fn, from, to) {
  await asOwner();
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's weakening matches once`);
  await q(body.replace(from, () => to));
}

// ------------------------------------------------------------------------------------------------------------ fixtures
const sha = (s) => `sha256(convert_to(${s}, 'UTF8'))`;
async function replica(work) {
  await asOwner();
  await q("SET LOCAL session_replication_role = 'replica'");
  const out = await work();
  await q("SET LOCAL session_replication_role = 'origin'");
  return out;
}
async function human() {
  const id = randomUUID();
  await asOwner();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  return id;
}

/**
 * Builds a world for person `u` from a plan (entities by name; every row synthetic, written with the triggers standing aside:
 * the bar reasons are the rows themselves, not the commands that write them, which the races exercise). Returns name -> id.
 */
async function buildWorld(u, plan) {
  const id = {};
  const ref = (n) => (n in id ? id[n] : (id[n] = randomUUID()));
  for (const n of [...plan.sessions, ...plan.memories.map((m) => m.name), ...plan.threads.map((t) => t.name), ...plan.readings.map((r) => r.name)]) ref(n);
  await replica(async () => {
    for (const s of plan.sessions) {
      await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id[s], u]);
    }
    for (const m of plan.memories) {
      await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
               VALUES ($1, $2, 'PERSONAL_FACT', 'ذكرى اصطناعية w', 'USER_STATED', 0.9, 0.5, $3)`, [id[m.name], u, m.active === false ? 'SUPERSEDED' : 'ACTIVE']);
      await q("INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, 'ww')", [id[m.name], u]);
    }
    let x = 0;
    for (const t of plan.threads) {
      x += 1;
      const [unit, turn, focus] = [ref(`${t.name}:unit`), ref(`${t.name}:turn`), ref(`${t.name}:focus`)];
      const s = id[plan.sessions[0]];
      await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
                 ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
               VALUES ($1, $2, $3, $4, gen_random_uuid(), 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', ${sha("'x'")}, $5)`, [unit, u, s, turn, x]);
      await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
                 established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id[t.name], u, focus, s, unit, x]);
      if (t.named !== false) {
        await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'v1')",
          [id[t.name], u, `موضوع ww ${x}`]);
      }
      await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
                 placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id,
                 established_cu_id, established_sp, established_event_sequence)
               VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $3::integer, 0, 0, 0, 0, ${sha('$4::text')}, ${sha('$4::text')}, 'canonical-home-placement-engine-v1',
                       $5, $6, $3::integer, 2)`, [id[t.name], u, x, `${id[t.name]}`, s, unit]);
    }
    for (const r of plan.readings) {
      const mem = (xs) => (xs ?? []).map((n) => `memory:${ref(n)}`);
      await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
               VALUES ($1, $2, 'قراءة اصطناعية', 'BEHAVIORAL', 'GENERAL', $3, 'SYSTEM_GENERATED', $4, $5, $6)`,
      [id[r.name], u, r.scope ? `CONVERSATION_SESSION:${id[r.scope]}` : 'PERSONAL', r.status ?? 'CANDIDATE', mem(r.support), mem(r.contra)]);
      await q("INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, 'ww')", [id[r.name], u]);
      for (const b of r.bind ?? []) {
        await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
                 VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, 1, 1)`, [u, id[b.session ?? plan.sessions[0]], id[b.thread], id[r.name]]);
      }
    }
    for (const m of plan.marks) {
      await q('INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, $2, $3, $4, gen_random_uuid())',
        [u, m.kind, ref(m.ref), m.reason ?? 'OWNER_DELETION']);
    }
    if (plan.closure.length > 0) {
      const run = randomUUID();
      await q(`INSERT INTO cognition_private.erasure_runs (id, user_id, origin, subject_kind, subject_id, command_id, state, expanded_at)
               VALUES ($1, $2, 'OWNER_DELETION', 'READING', gen_random_uuid(), gen_random_uuid(), 'EXPANDED', clock_timestamp())`, [run, u]);
      for (const c of plan.closure) {
        await q('INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, $3, $4)', [run, u, c.kind, ref(c.ref)]);
      }
    }
    if ((plan.closedRun ?? []).length > 0) {
      // 0256 (DEC-14 K5): a run that has passed its detach (ERASED): its kept topics / Memories are read again.
      const run = randomUUID();
      await q(`INSERT INTO cognition_private.erasure_runs (id, user_id, origin, subject_kind, subject_id, command_id, state, expanded_at, finished_at)
               VALUES ($1, $2, 'OWNER_DELETION', 'SESSION', gen_random_uuid(), gen_random_uuid(), 'ERASED', clock_timestamp(), clock_timestamp())`, [run, u]);
      for (const c of plan.closedRun) {
        await q('INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, $3, $4)', [run, u, c.kind, ref(c.ref)]);
      }
    }
    if (plan.consentRun.length > 0) {
      const run = randomUUID();
      await q(`INSERT INTO cognition_private.erasure_runs (id, user_id, origin, withdrawn_at, state, expanded_at)
               VALUES ($1, $2, 'CONSENT_ERASURE', clock_timestamp(), 'EXPANDED', clock_timestamp())`, [run, u]);
      for (const c of plan.consentRun) {
        await q('INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, $3, $4)', [run, u, c.kind, ref(c.ref)]);
      }
    }
    const execs = {};   // one execution per turn (its source turn is unique)
    for (const l of plan.lineage) {
      const [turn, s] = [ref(l.turn), id[plan.sessions[0]]];
      const needs = ['background', 'attribution', 'keys'].includes(l.via);
      const fresh = needs && !(l.turn in execs);
      const exec = needs ? (execs[l.turn] ?? (execs[l.turn] = randomUUID())) : null;
      if (fresh) {
        await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage, terminal_at)
                 VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'COMPLETED', 'DONE', clock_timestamp())`, [exec, u, s, turn]);
      }
      if (l.via === 'control') {
        await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
                 VALUES (gen_random_uuid(), $1, $2, $3, 'REMEMBER', 'REMEMBERED', $4)`, [u, s, turn, ref(l.item)]);
      } else if (l.via === 'background') {
        await q(`INSERT INTO public.background_memory_commands (id, user_id, source_turn_id, execution_id, kind, target_memory_id, new_memory_id)
                 VALUES (gen_random_uuid(), $1, $2, $3, 'CORRECT', gen_random_uuid(), $4)`, [u, turn, exec, ref(l.item)]);
      } else if (l.via === 'typed') {
        await q(`INSERT INTO public.memory_typed_confirmations (memory_id, user_id, source_turn_id, basis, command_id)
                 VALUES ($1, $2, $3, 'EXPLICIT_MEMORY_COMMAND', gen_random_uuid())`, [ref(l.item), u, turn]);
      } else if (l.via === 'attribution') {
        await q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id)
                 VALUES ($1, $2, 'SELF', 'FIRST_PERSON_CAPTURE', $3)`, [ref(l.item), u, exec]);
      } else if (l.via === 'keys') {
        await q('INSERT INTO public.reading_retrieval_keys (hypothesis_id, user_id, retrieval_keys, execution_id) VALUES ($1, $2, ARRAY[$4], $3)',
          [ref(l.item), u, exec, `مفتاح ${l.item}`]);
      }
    }
    for (const x of plan.exclusions ?? []) {
      await q(`INSERT INTO cognition_private.sensitive_inference_exclusions (user_id, subject_kind, subject_id, hypothesis_id, thread_id, rule_version, categories)
               VALUES ($1, $2, $3, $4, $5, 'verify-0259', ARRAY['HEALTH'])`,
      [u, x.kind, id[x.ref], x.kind === 'READING' ? id[x.ref] : null, x.kind === 'THREAD_NAME' ? id[x.ref] : null]);
    }
    for (const e of plan.epochs) {
      await q('INSERT INTO cognition_private.evidence_epochs (evidence_id, user_id, epoch, analysis_permitted) VALUES ($1, $2, 1, $3) ON CONFLICT DO NOTHING',
        [ref(e.turn), u, e.permitted]);
    }
  });
  return id;
}

/** The deterministic world: every bar reason, every lineage path, statuses that are not knowledge. */
function fixedPlan() {
  return {
    sessions: ['S1', 'S2', 'S3'],
    memories: [{ name: 'M1' }, { name: 'M2' }, { name: 'M3' }, { name: 'M4' }, { name: 'M5' }, { name: 'M6', active: false }, { name: 'M7' }],
    threads: [{ name: 'T1' }, { name: 'T2' }, { name: 'T3' }, { name: 'T4', named: false }, { name: 'T5' }, { name: 'T6' }, { name: 'T7' }],
    readings: [
      { name: 'R1', bind: [{ thread: 'T1' }] },                         // plain
      { name: 'R2', bind: [{ thread: 'T1' }] },                         // its own mark
      { name: 'R3', scope: 'S2', bind: [{ thread: 'T1', session: 'S2' }] }, // formed in a deleted conversation
      { name: 'R4', support: ['M1'] },                                  // resting only on a forgotten Memory (derived)
      { name: 'R5', support: ['M1', 'M4'] },                            // keeps a live support
      { name: 'R6' },                                                   // in an owner deletion's closure
      { name: 'R7', support: ['M1'], bind: [{ thread: 'T2' }] },        // derived, bound only to a barred topic
      { name: 'R8', support: ['M1'], bind: [{ thread: 'T1' }] },        // bound to a live topic: kept
      { name: 'R9', scope: 'S1', bind: [{ thread: 'T1' }] },            // a live conversation's
      { name: 'R10', support: ['M1', 'M2'] },                           // its other support in a closure
      { name: 'R11', support: ['M3'] },                                 // resting on a consent-erased Memory
      { name: 'R12', contra: ['M1'] },                                  // only contradicting evidence on a forgotten Memory
      { name: 'R13', status: 'REJECTED' },                              // not knowledge, marked
      { name: 'R14', scope: 'S3' },                                     // a consent-erased conversation's
      { name: 'R15', status: 'RETIRED', support: ['M1'] },              // not knowledge
      { name: 'R16', support: ['M5'] },                                 // a Memory in the consent run only: kept
      { name: 'R17', bind: [{ thread: 'T1' }] },                        // excluded as an unstated sensitive inference (0255)
      { name: 'R18', support: ['M4'], bind: [{ thread: 'T5' }] },       // bound to a topic whose NAME is excluded: kept
      { name: 'R19', support: ['M7'] },                                 // resting only on a KEPT Memory of an open run (0256): not derived-barred
    ],
    exclusions: [{ kind: 'READING', ref: 'R17' }, { kind: 'THREAD_NAME', ref: 'T5' }, { kind: 'THREAD_NAME', ref: 'T3' } /* also in a closure */],
    marks: [
      { kind: 'READING', ref: 'R2' }, { kind: 'READING', ref: 'R13' }, { kind: 'SESSION', ref: 'S2' },
      { kind: 'SESSION', ref: 'S3', reason: 'CONSENT_ERASURE' }, { kind: 'MEMORY', ref: 'M1' }, { kind: 'MEMORY', ref: 'M3', reason: 'CONSENT_ERASURE' },
      { kind: 'THREAD', ref: 'T2' }, { kind: 'UNIT', ref: 'T1:unit' }, { kind: 'EMERGING_FOCUS', ref: 'F-marked' }, { kind: 'KNOWLEDGE_ITEM', ref: 'K-marked' },
    ],
    closure: [{ kind: 'READING', ref: 'R6' }, { kind: 'MEMORY', ref: 'M2' }, { kind: 'THREAD', ref: 'T3' }, { kind: 'EMERGING_FOCUS', ref: 'F-closure' },
      { kind: 'SESSION_LAYERS', ref: 'S1' }, { kind: 'READING_KEPT', ref: 'R9' } /* closure classes that never bar (0247's four kinds) */,
      { kind: 'THREAD_KEPT', ref: 'T7' }, { kind: 'MEMORY_KEPT', ref: 'M7' } /* 0256 K5: kept, barred while the run is open */],
    closedRun: [{ kind: 'THREAD_KEPT', ref: 'T6' }, { kind: 'MEMORY_KEPT', ref: 'M4' }] /* read again after the detach */,
    consentRun: [{ kind: 'MEMORY', ref: 'M5' }, { kind: 'READING', ref: 'R1' }],
    lineage: [
      { item: 'M4', via: 'control', turn: 'tA' }, { item: 'M5', via: 'background', turn: 'tB' }, { item: 'M4', via: 'typed', turn: 'tC' },
      { item: 'M2', via: 'attribution', turn: 'tA' }, { item: 'R1', via: 'keys', turn: 'tD' }, { item: 'R8', via: 'keys', turn: 'tB' },
      { item: 'R9', via: 'keys', turn: 'tE' },
    ],
    epochs: [{ turn: 'tA', permitted: false }, { turn: 'tB', permitted: true }, { turn: 'tD', permitted: false }, { turn: 'T4:turn', permitted: false },
      { turn: 'tE', permitted: true }],
  };
}

/** A seeded random world (mulberry32): every reason drawn at random. */
function randomPlan(seed) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const some = (xs, p) => xs.filter(() => rnd() < p);
  const sessions = Array.from({ length: 2 + Math.floor(rnd() * 3) }, (_, i) => `S${i}`);
  const memories = Array.from({ length: 3 + Math.floor(rnd() * 7) }, (_, i) => ({ name: `M${i}`, active: rnd() > 0.15 }));
  const threads = Array.from({ length: 1 + Math.floor(rnd() * 3) }, (_, i) => ({ name: `T${i}`, named: rnd() > 0.2 }));
  const mnames = memories.map((m) => m.name);
  const readings = Array.from({ length: 6 + Math.floor(rnd() * 14) }, (_, i) => {
    const support = some(mnames, 0.25);
    return {
      name: `R${i}`, scope: rnd() < 0.35 ? pick(sessions) : null, status: rnd() < 0.15 ? pick(['REJECTED', 'RETIRED']) : pick(['CANDIDATE', 'ACTIVE', 'SUPPORTED', 'WEAK']),
      support, contra: some(mnames.filter((m) => !support.includes(m)), 0.1),
      bind: some(threads.map((t) => t.name), 0.3).map((t) => ({ thread: t, session: pick(sessions) })),
    };
  });
  const entity = { MEMORY: mnames, READING: readings.map((r) => r.name), THREAD: threads.map((t) => t.name), SESSION: sessions,
    UNIT: threads.map((t) => `${t.name}:unit`), EMERGING_FOCUS: ['F0', 'F1'], KNOWLEDGE_ITEM: ['K0'] };
  const marks = [];
  const closure = [];
  const consentRun = [];
  const closedRun = [];
  // An erasure run's subject classes (0237): the four that bar, and others that never do.
  const runKind = { MEMORY: 'MEMORY', READING: 'READING', THREAD: 'THREAD', EMERGING_FOCUS: 'EMERGING_FOCUS', SESSION: 'SESSION_EVIDENCE', UNIT: 'UNIT_MARK',
    KNOWLEDGE_ITEM: 'READING_KEPT' };
  for (const [kind, xs] of Object.entries(entity)) {
    for (const x of xs) {
      if (rnd() < 0.2) marks.push({ kind, ref: x, reason: rnd() < 0.3 ? 'CONSENT_ERASURE' : 'OWNER_DELETION' });
      if (rnd() < 0.15) closure.push({ kind: rnd() < 0.1 ? 'READING_KEPT' : runKind[kind], ref: x });
      if ((kind === 'THREAD' || kind === 'MEMORY') && rnd() < 0.15) (rnd() < 0.5 ? closure : closedRun).push({ kind: `${kind}_KEPT`, ref: x });
      if (rnd() < 0.1) consentRun.push({ kind: runKind[kind], ref: x });
    }
  }
  const lineage = [];
  let n = 0;
  for (const m of mnames) for (const via of ['control', 'background', 'typed', 'attribution']) if (rnd() < 0.2) lineage.push({ item: m, via, turn: `l${n += 1}` });
  for (const r of readings) if (rnd() < 0.4) lineage.push({ item: r.name, via: 'keys', turn: `l${n += 1}` });
  const turns = [...lineage.map((l) => l.turn), ...threads.map((t) => `${t.name}:turn`)];
  const epochs = some(turns, 0.6).map((t) => ({ turn: t, permitted: rnd() < 0.5 }));
  const exclusions = [...some(readings.map((r) => r.name), 0.1).map((ref) => ({ kind: 'READING', ref })),
    ...some(threads.map((t) => t.name), 0.25).map((ref) => ({ kind: 'THREAD_NAME', ref }))];
  return { sessions, memories, threads, readings, marks, closure, consentRun, closedRun, lineage, epochs, exclusions };
}

// ------------------------------------------------------------------------------------------------------------ equivalence
const ARGS = `WITH u AS (SELECT unnest($1::uuid[]) u), i AS (SELECT unnest($2::uuid[]) i), k AS (SELECT unnest($4::text[]) k),
         ik AS (SELECT unnest($5::text[]) ik), s AS (SELECT unnest($3::uuid[]) s UNION ALL SELECT NULL::uuid)`;
const sorted = (array) => `(SELECT array_agg(x ORDER BY x) FROM unnest(${array}) x)`;
/** The comparison tables: every argument tuple of the oracle's cross products, each side evaluated once on it (arrays as returned). */
const COMPARED = {
  cmp_subject: `SELECT u, k, i, cognition_private.subject_barred_v1(u, k, i) live, ${SCRATCH}.subject_barred_v1(u, k, i) old,
                        cognition_private.in_deletion_closure_v1(u, k, i) live_closure, ${SCRATCH}.in_deletion_closure_v1(u, k, i) old_closure FROM u, k, i`,
  cmp_reading: `SELECT u, i, cognition_private.reading_barred_v1(u, i) live, ${SCRATCH}.reading_barred_v1(u, i) old,
                        cognition_private.sensitive_inference_excluded_v1(u, 'READING', i) excluded FROM u, i`,
  cmp_ids: `SELECT u, k, cognition_private.barred_ids_v1(u, k) live, ${SCRATCH}.barred_ids_v1(u, k) old FROM u, k`,
  cmp_item: `SELECT u, ik, i, s, cognition_private.knowledge_item_barred_v1(u, ik, i, s) live, ${SCRATCH}.knowledge_item_barred_v1(u, ik, i, s) old,
                     ${SCRATCH}.knowledge_item_barred_pure_v1(u, ik, i, s) pure FROM u, ik, i, s`,
  cmp_lineage: `SELECT u, ik, i, cognition_private.knowledge_item_lineage_v1(u, ik, i) live, ${SCRATCH}.knowledge_item_lineage_v1(u, ik, i) old,
                        cognition_private.knowledge_item_paused_lineage_v1(u, ik, i) live_paused, ${SCRATCH}.knowledge_item_paused_lineage_v1(u, ik, i) old_paused FROM u, ik, i`,
};
/** What one oracle call compared: the size of each cross product (the same numbers from either oracle). */
const TUPLES = ['n_subject', 'n_reading', 'n_ids', 'n_item', 'n_lineage', 'n_person'];
const coverage = new Map();
let covering = null;
function covered(e) {
  if (covering === null) return;
  const c = coverage.get(covering) ?? coverage.set(covering, Object.fromEntries([['calls', 0], ...TUPLES.map((t) => [t, 0])])).get(covering);
  c.calls += 1;
  for (const t of TUPLES) c[t] += e[t];
}
const coverageLine = (name, c) => `${LABEL} coverage ${name}: oracle=${oracle} calls=${c.calls} ${TUPLES.map((t) => `${t.slice(2)}=${c[t]}`).join(' ')}`;

/**
 * Every comparison of the old and the new bar over (person, kind, id); each `*_diff` must be 0. Each side is evaluated once
 * per tuple into the comparison tables, and the counts are read from them (see the header: QAN-BL-INTEL-27).
 */
async function equivalence(users, ids, sessions) {
  await asOwner();
  if (oracle === 'legacy') return equivalenceLegacy(users, ids, sessions);
  const args = [users, ids, sessions, SUBJECT_KINDS, ITEM_KINDS];
  await q(`DELETE FROM ${SCRATCH}.resting_memo`);
  await q(`INSERT INTO ${SCRATCH}.resting_memo (user_id, ids) SELECT u, ${SCRATCH}.readings_resting_on_barred_memories_v1(u) FROM unnest($1::uuid[]) u`, [users]);
  for (const [table, select] of Object.entries(COMPARED)) {
    await q(`DROP TABLE IF EXISTS ${SCRATCH}.${table}`);
    await q(`CREATE TABLE ${SCRATCH}.${table} AS ${ARGS} ${select}`, args);
  }
  const r = await one(`${ARGS}
    SELECT
      (SELECT count(*) FROM ${SCRATCH}.cmp_subject) n_subject,
      (SELECT count(*) FROM ${SCRATCH}.cmp_reading) n_reading,
      (SELECT count(*) FROM ${SCRATCH}.cmp_ids) n_ids,
      (SELECT count(*) FROM ${SCRATCH}.cmp_item) n_item,
      (SELECT count(*) FROM ${SCRATCH}.cmp_lineage) n_lineage,
      (SELECT count(*) FROM u) n_person,
      (SELECT count(*) FROM ${SCRATCH}.cmp_subject c WHERE c.live IS DISTINCT FROM c.old) subject_barred_diff,
      (SELECT count(*) FROM ${SCRATCH}.cmp_subject c WHERE c.live) subject_barred_true,
      (SELECT count(*) FROM ${SCRATCH}.cmp_subject c WHERE c.live_closure IS DISTINCT FROM c.old_closure) closure_diff,
      (SELECT count(*) FROM ${SCRATCH}.cmp_reading c WHERE c.live IS DISTINCT FROM c.old) reading_barred_diff,
      (SELECT count(*) FROM ${SCRATCH}.cmp_reading c WHERE c.live) reading_barred_true,
      (SELECT count(*) FROM ${SCRATCH}.cmp_ids c WHERE ${sorted('c.live')} IS DISTINCT FROM ${sorted('c.old')}) barred_ids_diff,
      (SELECT count(*) FROM ${SCRATCH}.cmp_item c WHERE c.live IS DISTINCT FROM c.old) item_barred_diff,
      (SELECT count(*) FROM ${SCRATCH}.cmp_item c WHERE c.old IS DISTINCT FROM c.pure) name_rule_delta,
      (SELECT count(*) FROM ${SCRATCH}.cmp_item c WHERE c.old IS DISTINCT FROM c.pure
         AND NOT (c.ik = 'TOPIC_NAME_GIST' AND EXISTS (SELECT 1 FROM cognition_private.sensitive_inference_exclusions x
                                                         WHERE x.user_id = c.u AND x.subject_kind = 'THREAD_NAME' AND x.subject_id = c.i))) name_rule_stray,
      (SELECT count(*) FROM ${SCRATCH}.cmp_reading c WHERE c.excluded) excluded_readings,
      (SELECT count(*) FROM u, LATERAL (
         (SELECT n.* FROM andeel_reply_intent_private.topic_names_v1(u) n
          EXCEPT ALL SELECT o.* FROM ${SCRATCH}.topic_names_v1(u) o WHERE NOT ${SCRATCH}.subject_barred_v1(u, 'THREAD', o.thread_id))
         UNION ALL
         (SELECT o.* FROM ${SCRATCH}.topic_names_v1(u) o WHERE NOT ${SCRATCH}.subject_barred_v1(u, 'THREAD', o.thread_id)
          EXCEPT ALL SELECT n.* FROM andeel_reply_intent_private.topic_names_v1(u) n)) d) topic_names_diff,
      (SELECT count(*) FROM u, ${SCRATCH}.topic_names_v1(u) o WHERE ${SCRATCH}.subject_barred_v1(u, 'THREAD', o.thread_id)) topic_names_barred,
      (SELECT count(*) FROM ${SCRATCH}.cmp_subject c WHERE c.k = 'THREAD' AND c.live AND EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
         WHERE s.user_id = c.u AND s.id = c.i AND s.kind = 'THREAD_KEPT')) kept_barred,
      (SELECT count(*) FROM ${SCRATCH}.cmp_lineage c WHERE ${sorted('c.live')} IS DISTINCT FROM ${sorted('c.old')}) lineage_diff,
      (SELECT count(*) FROM ${SCRATCH}.cmp_lineage c WHERE cardinality(c.live) > 0) lineage_nonempty,
      (SELECT count(*) FROM ${SCRATCH}.cmp_lineage c WHERE c.live_paused IS DISTINCT FROM c.old_paused) paused_diff,
      (SELECT count(*) FROM ${SCRATCH}.cmp_lineage c WHERE c.live_paused) paused_true,
      (SELECT count(*) FROM u, LATERAL (
         (SELECT x.item_kind, x.item_id FROM cognition_private.unbarred_knowledge_items_v1(u) x
          EXCEPT ALL SELECT i.item_kind, i.item_id FROM cognition_private.knowledge_items_v1(u, NULL, NULL) i
                      WHERE NOT ${SCRATCH}.knowledge_item_barred_v1(u, i.item_kind, i.item_id, i.session_id))
         UNION ALL
         (SELECT i.item_kind, i.item_id FROM cognition_private.knowledge_items_v1(u, NULL, NULL) i
           WHERE NOT ${SCRATCH}.knowledge_item_barred_v1(u, i.item_kind, i.item_id, i.session_id)
          EXCEPT ALL SELECT x.item_kind, x.item_id FROM cognition_private.unbarred_knowledge_items_v1(u) x)) d) unbarred_set_diff,
      (SELECT count(*) FROM u, cognition_private.unbarred_knowledge_items_v1(u)) unbarred_items,
      (SELECT count(*) FROM u, cognition_private.knowledge_items_v1(u, NULL, NULL) i) all_items,
      (SELECT count(*) FROM u, cognition_private.knowledge_items_v1(u, NULL, NULL) i
        WHERE EXISTS (SELECT 1 FROM cognition_private.paused_lineage_items_v1(u) p WHERE p.item_kind = i.item_kind AND p.item_id = i.item_id)
              IS DISTINCT FROM ${SCRATCH}.knowledge_item_paused_lineage_v1(u, i.item_kind, i.item_id)) paused_set_diff,
      (SELECT count(*) FROM u, k WHERE ARRAY(SELECT f.subject_id FROM public.server_cognition_read_filter_v1(u, k, $2) f ORDER BY 1)
                                    IS DISTINCT FROM ARRAY(SELECT f.subject_id FROM ${SCRATCH}.server_cognition_read_filter_v1(u, k, $2) f ORDER BY 1)) read_filter_diff,
      (SELECT count(*) FROM u, k WHERE ARRAY(SELECT f.subject_id FROM public.server_cognition_suppression_filter_v1(u, k, $2) f ORDER BY 1)
                                    IS DISTINCT FROM ARRAY(SELECT f.subject_id FROM ${SCRATCH}.server_cognition_suppression_filter_v1(u, k, $2) f ORDER BY 1)) suppression_filter_diff`,
  args);
  await q(`DELETE FROM ${SCRATCH}.resting_memo`);
  const e = Object.fromEntries(Object.entries(r).map(([key, v]) => [key, Number(v)]));
  // The tables hold the WHOLE cross products: nothing was sampled, skipped or deduplicated away.
  const [people, things, places] = [users.length, ids.length, sessions.length + 1];
  assert.deepEqual(TUPLES.map((t) => e[t]), [people * SUBJECT_KINDS.length * things, people * things, people * SUBJECT_KINDS.length,
    people * ITEM_KINDS.length * things * places, people * ITEM_KINDS.length * things, people], 'the oracle compared every (person, kind, id, session) tuple');
  covered(e);
  return e;
}

/** The earlier oracle, unchanged: one statement, every function called per row wherever it is named (VERIFY_0259_ORACLE=legacy). */
async function equivalenceLegacy(users, ids, sessions) {
  const n = await one(`${ARGS}
    SELECT (SELECT count(*) FROM u, k, i) n_subject, (SELECT count(*) FROM u, i) n_reading, (SELECT count(*) FROM u, k) n_ids,
           (SELECT count(*) FROM u, ik, i, s) n_item, (SELECT count(*) FROM u, ik, i) n_lineage, (SELECT count(*) FROM u) n_person`,
  [users, ids, sessions, SUBJECT_KINDS, ITEM_KINDS]);
  const r = await one(`
    WITH u AS (SELECT unnest($1::uuid[]) u), i AS (SELECT unnest($2::uuid[]) i), k AS (SELECT unnest($4::text[]) k),
         ik AS (SELECT unnest($5::text[]) ik), s AS (SELECT unnest($3::uuid[]) s UNION ALL SELECT NULL::uuid)
    SELECT
      (SELECT count(*) FROM u, k, i WHERE cognition_private.subject_barred_v1(u, k, i) IS DISTINCT FROM ${SCRATCH}.subject_barred_v1(u, k, i)) subject_barred_diff,
      (SELECT count(*) FROM u, k, i WHERE cognition_private.subject_barred_v1(u, k, i)) subject_barred_true,
      (SELECT count(*) FROM u, k, i WHERE cognition_private.in_deletion_closure_v1(u, k, i) IS DISTINCT FROM ${SCRATCH}.in_deletion_closure_v1(u, k, i)) closure_diff,
      (SELECT count(*) FROM u, i WHERE cognition_private.reading_barred_v1(u, i) IS DISTINCT FROM ${SCRATCH}.reading_barred_v1(u, i)) reading_barred_diff,
      (SELECT count(*) FROM u, i WHERE cognition_private.reading_barred_v1(u, i)) reading_barred_true,
      (SELECT count(*) FROM u, k WHERE (SELECT array_agg(x ORDER BY x) FROM unnest(cognition_private.barred_ids_v1(u, k)) x)
                                    IS DISTINCT FROM (SELECT array_agg(x ORDER BY x) FROM unnest(${SCRATCH}.barred_ids_v1(u, k)) x)) barred_ids_diff,
      (SELECT count(*) FROM u, ik, i, s WHERE cognition_private.knowledge_item_barred_v1(u, ik, i, s) IS DISTINCT FROM ${SCRATCH}.knowledge_item_barred_v1(u, ik, i, s)) item_barred_diff,
      (SELECT count(*) FROM u, ik, i, s WHERE ${SCRATCH}.knowledge_item_barred_v1(u, ik, i, s) IS DISTINCT FROM ${SCRATCH}.knowledge_item_barred_pure_v1(u, ik, i, s)) name_rule_delta,
      (SELECT count(*) FROM u, ik, i, s WHERE ${SCRATCH}.knowledge_item_barred_v1(u, ik, i, s) IS DISTINCT FROM ${SCRATCH}.knowledge_item_barred_pure_v1(u, ik, i, s)
         AND NOT (ik = 'TOPIC_NAME_GIST' AND EXISTS (SELECT 1 FROM cognition_private.sensitive_inference_exclusions x
                                                       WHERE x.user_id = u AND x.subject_kind = 'THREAD_NAME' AND x.subject_id = i))) name_rule_stray,
      (SELECT count(*) FROM u, i WHERE cognition_private.sensitive_inference_excluded_v1(u, 'READING', i)) excluded_readings,
      (SELECT count(*) FROM u, LATERAL (
         (SELECT n.* FROM andeel_reply_intent_private.topic_names_v1(u) n
          EXCEPT ALL SELECT o.* FROM ${SCRATCH}.topic_names_v1(u) o WHERE NOT ${SCRATCH}.subject_barred_v1(u, 'THREAD', o.thread_id))
         UNION ALL
         (SELECT o.* FROM ${SCRATCH}.topic_names_v1(u) o WHERE NOT ${SCRATCH}.subject_barred_v1(u, 'THREAD', o.thread_id)
          EXCEPT ALL SELECT n.* FROM andeel_reply_intent_private.topic_names_v1(u) n)) d) topic_names_diff,
      (SELECT count(*) FROM u, ${SCRATCH}.topic_names_v1(u) o WHERE ${SCRATCH}.subject_barred_v1(u, 'THREAD', o.thread_id)) topic_names_barred,
      (SELECT count(*) FROM u, i WHERE cognition_private.subject_barred_v1(u, 'THREAD', i) AND EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
         WHERE s.user_id = u AND s.id = i AND s.kind = 'THREAD_KEPT')) kept_barred,
      (SELECT count(*) FROM u, ik, i WHERE (SELECT array_agg(x ORDER BY x) FROM unnest(cognition_private.knowledge_item_lineage_v1(u, ik, i)) x)
                                       IS DISTINCT FROM (SELECT array_agg(x ORDER BY x) FROM unnest(${SCRATCH}.knowledge_item_lineage_v1(u, ik, i)) x)) lineage_diff,
      (SELECT count(*) FROM u, ik, i WHERE cardinality(cognition_private.knowledge_item_lineage_v1(u, ik, i)) > 0) lineage_nonempty,
      (SELECT count(*) FROM u, ik, i WHERE cognition_private.knowledge_item_paused_lineage_v1(u, ik, i) IS DISTINCT FROM ${SCRATCH}.knowledge_item_paused_lineage_v1(u, ik, i)) paused_diff,
      (SELECT count(*) FROM u, ik, i WHERE cognition_private.knowledge_item_paused_lineage_v1(u, ik, i)) paused_true,
      (SELECT count(*) FROM u, LATERAL (
         (SELECT x.item_kind, x.item_id FROM cognition_private.unbarred_knowledge_items_v1(u) x
          EXCEPT ALL SELECT i.item_kind, i.item_id FROM cognition_private.knowledge_items_v1(u, NULL, NULL) i
                      WHERE NOT ${SCRATCH}.knowledge_item_barred_v1(u, i.item_kind, i.item_id, i.session_id))
         UNION ALL
         (SELECT i.item_kind, i.item_id FROM cognition_private.knowledge_items_v1(u, NULL, NULL) i
           WHERE NOT ${SCRATCH}.knowledge_item_barred_v1(u, i.item_kind, i.item_id, i.session_id)
          EXCEPT ALL SELECT x.item_kind, x.item_id FROM cognition_private.unbarred_knowledge_items_v1(u) x)) d) unbarred_set_diff,
      (SELECT count(*) FROM u, cognition_private.unbarred_knowledge_items_v1(u)) unbarred_items,
      (SELECT count(*) FROM u, cognition_private.knowledge_items_v1(u, NULL, NULL) i) all_items,
      (SELECT count(*) FROM u, cognition_private.knowledge_items_v1(u, NULL, NULL) i
        WHERE EXISTS (SELECT 1 FROM cognition_private.paused_lineage_items_v1(u) p WHERE p.item_kind = i.item_kind AND p.item_id = i.item_id)
              IS DISTINCT FROM ${SCRATCH}.knowledge_item_paused_lineage_v1(u, i.item_kind, i.item_id)) paused_set_diff,
      (SELECT count(*) FROM u, k WHERE ARRAY(SELECT f.subject_id FROM public.server_cognition_read_filter_v1(u, k, $2) f ORDER BY 1)
                                    IS DISTINCT FROM ARRAY(SELECT f.subject_id FROM ${SCRATCH}.server_cognition_read_filter_v1(u, k, $2) f ORDER BY 1)) read_filter_diff,
      (SELECT count(*) FROM u, k WHERE ARRAY(SELECT f.subject_id FROM public.server_cognition_suppression_filter_v1(u, k, $2) f ORDER BY 1)
                                    IS DISTINCT FROM ARRAY(SELECT f.subject_id FROM ${SCRATCH}.server_cognition_suppression_filter_v1(u, k, $2) f ORDER BY 1)) suppression_filter_diff`,
  [users, ids, sessions, SUBJECT_KINDS, ITEM_KINDS]);
  const e = Object.fromEntries(Object.entries({ ...n, ...r }).map(([key, v]) => [key, Number(v)]));
  covered(e);
  return e;
}
const DIFFS = ['name_rule_stray', 'topic_names_diff', 'subject_barred_diff', 'closure_diff', 'reading_barred_diff', 'barred_ids_diff', 'item_barred_diff', 'lineage_diff', 'paused_diff',
  'unbarred_set_diff', 'paused_set_diff', 'read_filter_diff', 'suppression_filter_diff'];
const assertEquivalent = (e, label) => {
  for (const d of DIFFS) assert.equal(e[d], 0, `${label}: ${d} = ${e[d]} (old and new bar disagree)`);
};
const anyDiff = (e) => DIFFS.reduce((n, d) => n + e[d], 0);

/** The fixed world for U, a second person V whose own small world marks U's ids too; the universe of ids. */
async function fixedWorld() {
  const [u, v] = [await human(), await human()];
  const w = await buildWorld(u, fixedPlan());
  const other = await buildWorld(v, randomPlan(7));
  // V's own marks on U's ids (a mark belongs to its person only).
  await replica(() => q(`INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
      VALUES ($1, 'READING', $2, 'OWNER_DELETION', gen_random_uuid()), ($1, 'MEMORY', $3, 'OWNER_DELETION', gen_random_uuid()),
             ($1, 'SESSION', $4, 'OWNER_DELETION', gen_random_uuid()), ($1, 'THREAD', $5, 'OWNER_DELETION', gen_random_uuid())`, [v, w.R1, w.M4, w.S1, w.T1]));
  const ids = [...new Set([...Object.values(w), ...Object.values(other), randomUUID(), randomUUID()])];
  const sessions = [w.S1, w.S2, w.S3, other.S0];
  return { u, v, w, other, ids, sessions };
}

// ------------------------------------------------------------------------------------------------------------ readers
async function setMode(u, resp, mode) {
  await asOwner();
  const [r] = await rows("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'ISR_0259_VERIFIER')", [u, resp, mode]);
  assert.ok(r, `mode ${resp} -> ${mode}`);
}
async function installText() {
  await asOwner();
  if ((await rows('SELECT 1 FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION])).length === 0) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للتحقق', 'synthetic verifier consent text')", [TEXT_VERSION]);
  }
}
const searchArgs = (u, w) => [u, 'RETRIEVAL', ['ww'], null, null, null, null, w.T1, w.S1, null, 32];
const searchSql = (schema) => `SELECT item_kind, item_id, rank, stages, word_hits, structure_match FROM ${schema}.${SEARCH}($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`;
const workSql = (schema) => `SELECT * FROM ${schema}.server_read_knowledge_embedding_work_v1($1, 'RETRIEVAL', 'text-embedding-3-small', 768, 64) ORDER BY item_kind, item_id`;
async function asPersonRows(u, sql, v) {
  await q("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: u, role: 'authenticated' })]);
  try { return await rows(sql, v); } finally { await q("SELECT set_config('request.jwt.claims', '', true)"); }
}
async function readersAgree(u, w, label) {
  const neu = await rows(searchSql('public'), searchArgs(u, w));
  const old = await rows(searchSql(SCRATCH), searchArgs(u, w));
  assert.deepEqual(neu, old, `${label}: the hybrid search answers as the old body`);
  assert.deepEqual(await rows(workSql('public'), [u]), await rows(workSql(SCRATCH), [u]), `${label}: the index work reader answers as the old body`);
  for (const t of ['T1', 'T4']) {
    const sql = (schema) => `SELECT thread, sessions, reading_count, readings, next_after FROM ${schema}.get_my_thread_knowledge_v2($1, 32, NULL, NULL)`;
    assert.deepEqual(await asPersonRows(u, sql('public'), [w[t]]), await asPersonRows(u, sql(SCRATCH), [w[t]]), `${label}: the topic page ${t} answers as the old body`);
  }
  return neu;
}

// ------------------------------------------------------------------------------------------------------------ races
const persons = [];
const now = () => process.hrtime.bigint();
/** A committed synthetic person: Readings (two resting only on one Memory), a second conversation, RETRIEVAL ACTIVE. */
async function racePerson(n) {
  const u = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  persons.push(u);
  const [s1, s2, m] = [randomUUID(), randomUUID(), randomUUID()];
  await q('BEGIN');
  try {
    await q("SET LOCAL session_replication_role = 'replica'");
    await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $3, 'ACTIVE', 'TEXT'), ($2, $3, 'ACTIVE', 'TEXT')", [s1, s2, u]);
    await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'PERSONAL_FACT', 'ذكرى اصطناعية', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [m, u]);
    const readings = Array.from({ length: n }, () => randomUUID());
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids)
             SELECT r, $2, 'قراءة اصطناعية', 'BEHAVIORAL', 'GENERAL',
                    CASE WHEN o % 5 = 1 THEN 'CONVERSATION_SESSION:' || $3::text ELSE 'PERSONAL' END, 'SYSTEM_GENERATED', 'CANDIDATE',
                    CASE WHEN o % 5 = 2 THEN ARRAY['memory:' || $4::text] ELSE '{}'::text[] END
               FROM unnest($1::uuid[]) WITH ORDINALITY x(r, o)`, [readings, u, s2, m]);
    await q("INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) SELECT r, $2, 'ww' FROM unnest($1::uuid[]) r", [readings, u]);
    await q('COMMIT');
    const byOrd = (k) => readings.filter((_, i) => (i + 1) % 5 === k);
    await q("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, 'RETRIEVAL', 'ACTIVE', 'ISR_0259_VERIFIER')", [u]);
    return { u, s1, s2, m, readings, inS2: byOrd(1), onM: byOrd(2), plain: byOrd(0) };
  } catch (e) { await q('ROLLBACK'); throw e; }
}
const RACE_READS = {
  search: async (c, p) => (await c.query(`SELECT item_id FROM public.${SEARCH}($1, 'RETRIEVAL', ARRAY['ww'], NULL, NULL, NULL, ARRAY['READING'], NULL, NULL, NULL, 32)`, [p.u])).rows.map((r) => r.item_id),
  filter: async (c, p) => (await c.query("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'READING', $2)", [p.u, p.readings])).rows.map((r) => r.subject_id),
  relation: async (c, p) => (await c.query('SELECT item_id FROM cognition_private.unbarred_knowledge_items_v1($1)', [p.u])).rows.map((r) => r.item_id),
};
/**
 * Runs `commit` on the writer while the reader loops `read`; returns every read sample (start / end against the moment the
 * commit was acknowledged) and the items it contained.
 */
async function race(p, commit, read, { warmup = 3, after = 4 } = {}) {
  const samples = [];
  let ack = null;
  let stop = false;
  const loop = (async () => {
    let afterAck = 0;
    while (!stop) {
      const start = now();
      const got = await read(readerB, p);
      samples.push({ start, end: now(), got: new Set(got) });
      if (ack !== null && start > ack && (afterAck += 1) >= after) stop = true;
    }
  })();
  while (samples.length < warmup) await new Promise((r) => setTimeout(r, 1));
  await commit(writerA);
  ack = now();
  await loop;
  return { samples, ack };
}
/** The race property: every read started after the acknowledgement contains none of `barred`. */
function stale(result, barred) {
  const post = result.samples.filter((s) => s.start > result.ack);
  assert.ok(post.length > 0, 'reads ran after the commit');
  return post.filter((s) => barred.some((x) => s.got.has(x))).length;
}
const sawBefore = (result, barred) => result.samples.some((s) => s.end < result.ack && barred.some((x) => s.got.has(x)));

async function erasePersons() {
  for (const user of persons.splice(0)) {
    await q('BEGIN');
    try {
      const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
          VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
      await q('SET LOCAL ROLE service_role');
      const [r] = await rows('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
      assert.equal(r.outcome, 'ERASED');
      await q('COMMIT');
    } catch (error) {
      await q('ROLLBACK');
      throw error;
    }
  }
  // The synthetic consent text of RACE4 leaves the catalogue (the catalogue stays EMPTY: no real text is ever installed).
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
  await q('COMMIT');
}

// ------------------------------------------------------------------------------------------------------------ scenarios
async function verifyCatalogue(report) {
  await report.section('C0 catalogue: private inlinable relations inlined; the declared edits exactly; indexes; DEC-16 declared; nobody activated', async () => {
    await asOwner();
    assert.deepEqual([...EDITED_0259].sort(), [...EXPECTED_EDITED].sort(), 'the migration edits exactly the declared functions');
    for (const fn of RELATIONS_0259) {
      const p = await one(`SELECT pg_get_userbyid(p.proowner) o, p.prosecdef, p.proconfig, p.provolatile, p.proisstrict, l.lanname
          FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([p.o, p.prosecdef, p.proconfig, p.proisstrict, p.lanname], ['postgres', false, null, false, 'sql'], `${fn}: postgres-owned, inlinable`);
      assert.notEqual(p.provolatile, 'v', `${fn}: not volatile`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await one("SELECT has_function_privilege($1, $2::regprocedure, 'EXECUTE') x", [role, fn])).x, false, `${fn}: ${role} cannot execute it`);
      }
    }
    const plan = (await rows('EXPLAIN SELECT * FROM cognition_private.unbarred_knowledge_items_v1($1::uuid)', [randomUUID()])).map((r) => r['QUERY PLAN']).join('\n');
    assert.ok(!/Function Scan on (unbarred_knowledge_items_v1|barred_set_v1|barred_subjects_v1|owner_deletion_closure_v1)/u.test(plan), `the relations are inlined:\n${plan}`);
    assert.match(plan, /Anti Join/u, 'the bar is one anti-join');
    const paused = (await rows('EXPLAIN SELECT * FROM cognition_private.paused_lineage_items_v1($1::uuid)', [randomUUID()])).map((r) => r['QUERY PLAN']).join('\n');
    assert.ok(!/Function Scan on (paused_lineage_items_v1|knowledge_lineage_v1)/u.test(paused), 'the lineage relations are inlined');
    // A single id asked of the relation is pushed into every branch (index probes, no scan of the person's set).
    const probe = (await rows("EXPLAIN SELECT EXISTS (SELECT 1 FROM cognition_private.barred_subjects_v1($1::uuid) b WHERE b.kind = 'MEMORY' AND b.id = $2::uuid)",
      [randomUUID(), randomUUID()])).map((r) => r['QUERY PLAN']).join('\n');
    assert.ok(!/Function Scan on barred_subjects_v1/u.test(probe) && /subject_id = /u.test(probe) && /\(id = /u.test(probe),
      `a single id is pushed into every branch:\n${probe}`);
    for (const fn of EXPECTED_EDITED) {
      const live = before0291((await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d, fn);
      const edits = declaredEdits0259(fn);
      assert.ok(edits.length > 0, `${fn}: declared edits`);
      for (const e of edits) assert.equal(live.split(e.to).length - 1, e.count, `${fn}: carries 0259's edit ${e.count} time(s)`);
      assert.ok(!reverse0259(live, fn).includes('0259'), `${fn}: reverses to the pre-0259 body`);
    }
    for (const idx of ['isr01_hypotheses_user_scope_idx', 'isr01_reading_retrieval_keys_user_idx']) {
      assert.equal(Number((await one('SELECT count(*) n FROM pg_indexes WHERE indexname = $1', [idx])).n), 1, idx);
    }
    // DEC-16.
    assert.equal((await one('SELECT cognition_private.reply_retrieval_responsibility_v1() r')).r, 'RETRIEVAL', 'the one consumer acts for RETRIEVAL');
    for (const [table, con] of [['cognition_private.activation_modes', 'cognition_activation_modes_responsibility_check'],
      ['cognition_private.activation_hold_policy', 'cognition_activation_hold_policy_responsibility_check'],
      ['cognition_private.knowledge_index_leases', 'cognition_knowledge_index_leases_responsibility_check']]) {
      const def = (await one('SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid = $1::regclass AND conname = $2', [table, con])).d;
      for (const r of RESPONSIBILITIES_0259) assert.ok(def.includes(`'${r}'`), `${table} accepts ${r}`);
    }
    assert.deepEqual((await rows('SELECT responsibility, failure_threshold, window_seconds FROM cognition_private.activation_hold_policy ORDER BY 1')).map((r) => r.responsibility),
      [...RESPONSIBILITIES_0259].sort(), 'a hold policy for each responsibility');
    assert.deepEqual(await one("SELECT failure_threshold, window_seconds, reason FROM cognition_private.activation_hold_policy WHERE responsibility = 'RETRIEVAL'"),
      { failure_threshold: 3, window_seconds: 3600, reason: 'CONSERVATIVE_DEFAULT' }, 'the conservative default');
    const trig = (await one(`SELECT pg_get_triggerdef(t.oid) d FROM pg_trigger t WHERE t.tgrelid = 'cognition_private.decision_records'::regclass
        AND t.tgname = 'cognition_decision_records_hold_on_repeated_failure'`)).d;
    for (const r of RESPONSIBILITIES_0259) assert.ok(trig.includes(`'${r}'`), `the automatic hold evaluates ${r}`);
    // The legacy-stop map (0252, completed by 0258 / B-6.2) names no RETRIEVAL writer literally: its one retrieval writer, the
    // Reading meaning index, follows reply_retrieval_responsibility_v1() - RETRIEVAL once 0259 re-points that function.
    const mapSrc = (await one("SELECT prosrc s FROM pg_proc WHERE oid = 'cognition_private.legacy_writer_responsibility_v1(text)'::regprocedure")).s;
    assert.ok(!mapSrc.includes("'RETRIEVAL'"), "0252's legacy-stop map names no RETRIEVAL writer literally");
    if (mapSrc.includes("WHEN p_relation = 'public.reading_embeddings' THEN cognition_private.reply_retrieval_responsibility_v1()")) {
      assert.equal((await one("SELECT cognition_private.legacy_writer_responsibility_v1('public.reading_embeddings') r")).r, 'RETRIEVAL',
        "0258's Reading meaning index is stopped by RETRIEVAL's mode");
    }
    assert.equal(Number((await one("SELECT count(*) n FROM cognition_private.activation_modes WHERE mode <> 'LEGACY'")).n), 0, 'every person stays LEGACY');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.consent_texts')).n), 0, 'the consent catalogue is empty');
  });
}

async function verifyBehaviour(report) {
  const scenario = async (name, body) => {
    await asOwner();
    await q('BEGIN');
    covering = name.split(' ')[0];
    try {
      await report.isolated(name, async () => { await installOld(); await body(); });
    } finally {
      await q('ROLLBACK').catch(() => undefined);
      if (coverage.has(covering)) console.log(coverageLine(covering, coverage.get(covering)));
      covering = null;
    }
  };

  await scenario('E1 EXHAUSTIVE EQUIVALENCE: every bar reason, every (person, kind, id): old and new bar identical', async () => {
    const f = await fixedWorld();
    const e = await equivalence([f.u, f.v], f.ids, f.sessions);
    assertEquivalent(e, 'fixed world');
    // The world is not trivial: things are barred, things are not, lineage and paused lineage exist.
    assert.ok(e.subject_barred_true >= 12 && e.reading_barred_true >= 9 && e.unbarred_items > 0 && e.unbarred_items < e.all_items
      && e.lineage_nonempty > 0 && e.paused_true > 0, `a world with every reason: ${JSON.stringify(e)}`);
    // The expected verdicts, by name (the new bar).
    const barred = async (n) => (await one('SELECT cognition_private.reading_barred_v1($1, $2) b', [f.u, f.w[n]])).b;
    for (const n of ['R2', 'R3', 'R4', 'R6', 'R7', 'R10', 'R11', 'R12', 'R13', 'R14']) assert.equal(await barred(n), true, `${n} is barred`);
    for (const n of ['R1', 'R5', 'R8', 'R9', 'R16', 'R18']) assert.equal(await barred(n), false, `${n} is not barred`);
    // 0255 (B-4): the excluded Reading is barred alike by old and new; the excluded NAME's topic-name item by the new bar
    // (and the reference) only: T5 (live) and T3 (already in a closure: no delta); name_rule_stray = 0 proves nothing else differs.
    assert.equal(await barred('R17'), true, 'R17 (an excluded sensitive inference) is barred');
    assert.ok(e.excluded_readings >= 1, 'excluded Readings exist');
    assert.ok(e.name_rule_delta >= f.sessions.length + 1, `the name rule bars exactly T5's topic-name item (every session argument): ${e.name_rule_delta}`);
    const gist = async (n) => (await one("SELECT cognition_private.knowledge_item_barred_v1($1, 'TOPIC_NAME_GIST', $2, NULL) b", [f.u, f.w[n]])).b;
    assert.deepEqual([await gist('T1'), await gist('T5'), await gist('T6')], [false, true, false], 'only the excluded name\'s topic-name item');
    assert.equal((await one("SELECT cognition_private.subject_barred_v1($1, 'THREAD', $2) b", [f.u, f.w.T5])).b, false, 'the topic itself stays');
    // 0256 (DEC-14 K5): a kept topic / Memory of an open run is barred; after the detach (an ERASED run) it is read again.
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (§6A, 2026-12-15; a declared re-anchor): before 0262 a Reading
    // resting only on such a Memory was NOT barred (0249 derived from the FORGET marks); once 0262 is applied it IS (the
    // derived Readings start from every barred Memory) - old reference and new agree either way.
    const sb = async (k, n) => (await one('SELECT cognition_private.subject_barred_v1($1, $2, $3) b', [f.u, k, f.w[n]])).b;
    assert.deepEqual([await sb('THREAD', 'T7'), await sb('MEMORY', 'M7'), await barred('R19'), await sb('THREAD', 'T6'), await sb('MEMORY', 'M4')],
      [true, true, derived0262, false, false], 'open-run kept items barred (a Reading resting only on such a Memory too once 0262 is applied), closed-run kept items read');
    assert.ok(e.kept_barred >= 1 && e.topic_names_barred >= 3, `kept items and barred topic names exist: ${JSON.stringify(e)}`);
    const named = new Set((await rows('SELECT thread_id FROM andeel_reply_intent_private.topic_names_v1($1)', [f.u])).map((r) => r.thread_id));
    assert.deepEqual(['T1', 'T2', 'T3', 'T5', 'T6', 'T7'].map((n) => named.has(f.w[n])), [true, false, false, true, true, false],
      'the reply names no barred topic (T2 marked, T3 in a closure, T7 kept in an open run)');
    assert.equal((await one("SELECT cognition_private.subject_barred_v1($1, 'SESSION', $2) b", [f.u, f.w.S1])).b, false, 'a closure SESSION subject never bars');
    assert.equal((await one("SELECT cognition_private.subject_barred_v1($1, 'READING', $2) b", [f.v, f.w.R1])).b, true, "V's own mark bars for V");
  });

  await scenario('K1 DEC-17 (0257) erase-now of a never-granted person: its request run never bars by itself, its marks bar at once, old and new alike', async () => {
    const f = await fixedWorld();
    // 0257's request run (CONSENT_ERASURE, no withdrawal, the command) with its expanded closure: by itself it bars nothing
    // (0247's closure is owner deletion only), then 0257's step c) - its marks, verbatim - bar every subject at the commit.
    const command = randomUUID();
    const run = (await one(`INSERT INTO cognition_private.erasure_runs (user_id, origin, command_id, state, expanded_at)
      VALUES ($1, 'CONSENT_ERASURE', $2, 'EXPANDED', clock_timestamp()) RETURNING id`, [f.u, command])).id;
    const subjects = [['THREAD', 'T1'], ['READING', 'R1'], ['MEMORY', 'M5']];
    for (const [k, n] of subjects) await q('INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, $3, $4)', [run, f.u, k, f.w[n]]);
    const verdicts = async () => Promise.all(subjects.map(async ([k, n]) => (await one('SELECT cognition_private.subject_barred_v1($1, $2, $3) b', [f.u, k, f.w[n]])).b));
    assert.deepEqual(await verdicts(), [false, false, false], 'the request run alone bars nothing');
    assertEquivalent(await equivalence([f.u, f.v], f.ids, f.sessions), 'the request run expanded');
    await q(`INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
      SELECT $1, s.kind, s.id, 'CONSENT_ERASURE', $2 FROM cognition_private.erasure_run_subjects s
       WHERE s.run_id = $3 AND s.kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')
      ON CONFLICT (user_id, subject_kind, subject_id) DO NOTHING`, [f.u, command, run]);
    assert.deepEqual(await verdicts(), [true, true, true], 'barred at the commit, through the marks');
    const named = (await rows('SELECT thread_id FROM andeel_reply_intent_private.topic_names_v1($1)', [f.u])).map((r) => r.thread_id);
    assert.ok(!named.includes(f.w.T1), 'the reply no longer names the erased topic');
    assertEquivalent(await equivalence([f.u, f.v], f.ids, f.sessions), 'the erase-now marks');
  });

  await scenario('E2 RANDOMIZED EQUIVALENCE: 24 seeded random worlds of two people, old and new bar identical', async () => {
    let [barred, delta, excluded] = [0, 0, 0];
    for (let seed = 1; seed <= 24; seed += 1) {
      await q('SAVEPOINT world');
      const [u, v] = [await human(), await human()];
      const a = await buildWorld(u, randomPlan(seed * 7919));
      const b = await buildWorld(v, randomPlan(seed * 104729));
      const e = await equivalence([u, v], [...new Set([...Object.values(a), ...Object.values(b), randomUUID()])], [a.S0, a.S1, b.S0]);
      assertEquivalent(e, `seed ${seed}`);
      barred += e.subject_barred_true + e.reading_barred_true;
      delta += e.name_rule_delta;
      excluded += e.excluded_readings;
      await q('ROLLBACK TO SAVEPOINT world');
    }
    assert.ok(barred > 100, 'the random worlds bar things');
    assert.ok(delta > 0 && excluded > 0, `the random worlds carry 0255's reasons: ${delta} name-rule items, ${excluded} excluded Readings`);
  });

  await scenario('R1 READERS: search, index work reader, filters, topic page answer as their old bodies under every consent state and mode', async () => {
    const f = await fixedWorld();
    for (const mode of ['ACTIVE', 'SHADOW']) {
      await setMode(f.u, 'RETRIEVAL', mode);
      const found = await readersAgree(f.u, f.w, `${mode} / gate not installed`);
      const ids = new Set(found.map((r) => r.item_id));
      for (const n of ['R1', 'R5', 'R8', 'R9', 'M4', 'T1']) assert.ok(ids.has(f.w[n]), `${mode}: ${n} is found`);
      for (const n of ['R2', 'R3', 'R4', 'R6', 'R7', 'R10', 'R11', 'R12', 'R14', 'R17', 'M1', 'M2', 'M3', 'M7', 'T2', 'T3', 'T5', 'T7']) assert.ok(!ids.has(f.w[n]), `${mode}: ${n} is not found`);
      assert.ok(ids.has(f.w.T6) && ids.has(f.w.R18), `${mode}: a named topic and a Reading of the excluded-name topic are found`);
    }
    await installText();
    assert.equal((await one('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [f.u, TEXT_VERSION])).outcome, 'GRANTED');
    assert.ok((await readersAgree(f.u, f.w, 'GRANTED')).length > 0, 'GRANTED reads');
    assert.equal((await one('SELECT outcome FROM public.server_pause_cognitive_analysis_v1($1, gen_random_uuid())', [f.u])).outcome, 'PAUSED');
    assert.ok((await readersAgree(f.u, f.w, 'PAUSED')).length > 0, 'PAUSED: existing knowledge stays in use');
    assert.equal((await one('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, gen_random_uuid())', [f.u])).outcome, 'WITHDRAWN');
    assert.equal((await readersAgree(f.u, f.w, 'WITHDRAWN')).length, 0, 'WITHDRAWN: nothing is read');
    assertEquivalent(await equivalence([f.u, f.v], f.ids, f.sessions), 'after the consent acts');
  });

  await scenario('M1 MERGE / RETIREMENT / NAME / READING_VERSION revisions through the 0253 projections: every revision readable alike through the old and the new bar', async () => {
    const f = await fixedWorld();
    const revise = async (r) => {
      const head = (await one('SELECT cognition_private.revision_head_v1($1) h', [r.thread])).h;
      await replica(() => q(`INSERT INTO cognition_private.understanding_revisions (id, user_id, revision_kind, author, reason_code, thread_id, related_thread_id,
          subject_cu_id, reading_id, name_text, supersedes_revision_id, evidence_item_id, anchor_session_id, anchor_sp)
        VALUES (gen_random_uuid(), $1, $2, $3, 'VERIFY_0259', $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [f.u, r.kind, r.author ?? 'OPERATOR', r.thread, r.related ?? null, r.cu ?? null, r.reading ?? null, r.name ?? null, head, r.evidence ?? null,
        r.session ?? null, r.session ? 1 : null]));
    };
    await revise({ kind: 'MERGE', author: 'RECONCILIATION', thread: f.w.T4, related: f.w.T1, evidence: randomUUID() });
    await revise({ kind: 'RETIREMENT', thread: f.w.T3 });                          // a topic in an owner deletion's closure
    await revise({ kind: 'RETIREMENT', thread: f.w.T1 });
    await revise({ kind: 'NAME', thread: f.w.T1, name: 'اسم مصحح', session: f.w.S2 }); // resting on a deleted conversation
    await revise({ kind: 'NAME', thread: f.w.T4, name: 'اسم آخر', session: f.w.S1 });
    await revise({ kind: 'READING_VERSION', thread: f.w.T1, reading: f.w.R4 });   // a derived-barred Reading
    await revise({ kind: 'READING_VERSION', thread: f.w.T1, reading: f.w.R1 });
    await revise({ kind: 'REATTRIBUTION', thread: f.w.T1, cu: f.w['T1:unit'] });  // a marked unit
    const readable = (await one("SELECT pg_get_functiondef('cognition_private.revision_readable_v1(uuid)'::regprocedure) d")).d;
    assert.match(readable, /subject_barred_v1/u, 'the 0253 read fence reads the one bar');
    await q(readable.replace(/cognition_private\.(subject_barred_v1|reading_barred_v1)\(/gu, `${SCRATCH}.$1(`)
      .replace('FUNCTION cognition_private.revision_readable_v1', `FUNCTION ${SCRATCH}.revision_readable_v1`));
    const verdicts = await rows(`SELECT r.revision_kind k, cognition_private.revision_readable_v1(r.id) n, ${SCRATCH}.revision_readable_v1(r.id) o
        FROM cognition_private.understanding_revisions r WHERE r.user_id = $1`, [f.u]);
    assert.equal(verdicts.length, 8);
    for (const v of verdicts) assert.equal(v.n, v.o, `${v.k}: readable alike through both bars`);
    assert.ok(verdicts.some((v) => v.n === false) && verdicts.some((v) => v.n === true), 'some revisions are barred, some are not');
    // The projections read through the one fence: the readable correction is current, the barred one is not.
    const names = Object.fromEntries((await rows('SELECT thread_id, name_text FROM cognition_private.current_thread_names_v1() WHERE user_id = $1', [f.u]))
      .map((r) => [r.thread_id, r.name_text]));
    assert.equal(names[f.w.T4], 'اسم آخر', 'the readable NAME is current');
    assert.notEqual(names[f.w.T1], 'اسم مصحح', 'the NAME resting on a deleted conversation is not read');
    assertEquivalent(await equivalence([f.u, f.v], f.ids, f.sessions), 'with revisions in the ledger');
  });

  await scenario('P1 NULL inputs: knowledge_item_barred_v1 fails CLOSED on a missing id; NULL never bars a real item', async () => {
    const f = await fixedWorld();
    for (const k of ITEM_KINDS) {
      assert.equal((await one('SELECT cognition_private.knowledge_item_barred_v1($1, $2, NULL, NULL) b', [f.u, k])).b, true, `${k}: a missing id is barred`);
      // The old bar answered false (admitted) for a missing Memory / topic id and NULL for a missing Reading id: where the two
      // differ on NULL the new bar is the stricter one - it never admits what the old one barred.
      const old = (await one(`SELECT ${SCRATCH}.knowledge_item_barred_v1($1, $2, NULL, NULL) b`, [f.u, k])).b;
      assert.ok(old === null || typeof old === 'boolean', `${k}: the old answer is read`);
    }
    assert.equal((await one("SELECT cognition_private.knowledge_item_barred_v1($1, 'EPISODE_DIGEST', $2, NULL) b", [f.u, randomUUID()])).b, true, 'a digest without its conversation');
    for (const k of SUBJECT_KINDS) assert.equal((await one('SELECT cognition_private.subject_barred_v1($1, $2, NULL) b', [f.u, k])).b, false);
    assert.equal((await one('SELECT cognition_private.reading_barred_v1($1, NULL) b', [f.u])).b, false);
    assert.deepEqual((await rows("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'READING', ARRAY[NULL, $2]::uuid[])", [f.u, f.w.R1])).map((r) => r.subject_id), [f.w.R1]);
  });

  // ------------------------------------------------------------------------------------------------------------ DEC-16
  const turn = async (u, s) => {
    await asOwner();
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES (gen_random_uuid(), $1, $2, 'USER', 'COMPLETED', 'نص اصطناعي')", [s, u]);
  };
  const owed = async (u, resp) => Number((await one("SELECT count(*) n FROM cognition_private.decision_records WHERE user_id = $1 AND responsibility = $2 AND outcome = 'HELD_OWED'", [u, resp])).n);
  const claimFor = async (u) => (await rows("SELECT * FROM public.server_claim_knowledge_index_work_v1('text-embedding-3-small', 768, 60, 64)")).filter((r) => r.user_id === u);
  const search = async (u, w) => rows(searchSql('public'), searchArgs(u, w));
  const fail = (u, mode) => one('SELECT * FROM public.server_record_cognitive_failure_v1($1, $2::jsonb)', [u, JSON.stringify({ responsibility: 'RETRIEVAL', mode, decisionKind: 'REPLY_READING_RETRIEVAL', reasonCode: 'RETRIEVAL_FAILED', subjectIds: [] })]);

  await scenario('D1 LEGACY: no mode row = LEGACY; the unified path answers nothing; the legacy read path (v5) reads', async () => {
    const f = await fixedWorld();
    assert.deepEqual(await one('SELECT * FROM public.server_reply_retrieval_mode_v1($1)', [f.u]), { responsibility: 'RETRIEVAL', mode: 'LEGACY' });
    assert.equal((await search(f.u, f.w)).length, 0, 'LEGACY: the unified search answers nothing');
    assert.equal((await rows(workSql('public'), [f.u])).length, 0, 'LEGACY: no index work');
    assert.equal((await claimFor(f.u)).length, 0, 'LEGACY: never claimed');
    const v5 = await asPersonRows(f.u, 'SELECT id FROM public.get_my_reading_context_v5($1, ARRAY[\'ww\'], NULL, NULL, NULL, 8)', [f.w.S1]);
    for (const r of v5) assert.equal((await one('SELECT cognition_private.reading_barred_v1($1, $2) b', [f.u, r.id])).b, false, 'v5 offers no barred Reading');
  });

  await scenario('D2 HELD: reads continue on the current projection, nothing is written (no claim, no vector, no owed record for RETRIEVAL)', async () => {
    const f = await fixedWorld();
    await setMode(f.u, 'RETRIEVAL', 'ACTIVE');
    assert.ok((await search(f.u, f.w)).length > 0, 'ACTIVE reads');
    assert.equal((await claimFor(f.u)).length > 0, true, 'ACTIVE: the index work is claimed for RETRIEVAL');
    await setMode(f.u, 'RETRIEVAL', 'HELD');
    await setMode(f.u, 'INTERPRETATION', 'ACTIVE');
    await setMode(f.u, 'INTERPRETATION', 'HELD');
    assert.deepEqual(await one('SELECT * FROM public.server_reply_retrieval_mode_v1($1)', [f.u]), { responsibility: 'RETRIEVAL', mode: 'HELD' });
    if (await one("SELECT to_regprocedure('public.server_legacy_writer_stops_v1(uuid)') IS NOT NULL AS x").then((r) => r.x)) {
      // 0258 (B-6.1): the Reading meaning index's present writer is stopped for a person whose RETRIEVAL is HELD.
      assert.ok((await rows('SELECT responsibility FROM public.server_legacy_writer_stops_v1($1)', [f.u])).some((r) => r.responsibility === 'RETRIEVAL'),
        'HELD: the legacy Reading index writer is stopped under RETRIEVAL');
    }
    assert.equal((await search(f.u, f.w)).length, 0, 'HELD: the unified search answers nothing (the consumer reads v5)');
    assert.equal((await claimFor(f.u)).length, 0, 'HELD: never claimed');
    const [item] = await rows("SELECT item_id, content_sha256 FROM cognition_private.knowledge_items_v1($1, 'READING', $2)", [f.u, f.w.R1]);
    const vec = `{${Array.from({ length: 768 }, (_, i) => ((i % 7) + 1) / 10).join(',')}}`;
    assert.equal((await one(`SELECT outcome FROM public.server_record_knowledge_embedding_v1($1, 'RETRIEVAL', 1, 'READING', $2, 'text-embedding-3-small', 768, $3, $4::real[])`,
      [f.u, item.item_id, item.content_sha256, vec])).outcome, 'NOT_ACTIVE', 'HELD: no vector is written');
    const v5 = await asPersonRows(f.u, 'SELECT id FROM public.get_my_reading_context_v5($1, ARRAY[\'ww\'], NULL, NULL, NULL, 8)', [f.w.S1]);
    assert.ok(Array.isArray(v5), 'HELD: the current projection is still read');
    await turn(f.u, f.w.S1);
    assert.equal(await owed(f.u, 'RETRIEVAL'), 0, 'HELD retrieval owes nothing');
    assert.equal(await owed(f.u, 'INTERPRETATION'), 1, 'a HELD judging responsibility still owes the turn');
  });

  await scenario('D3 the automatic hold: three retrieval failures within the hour put RETRIEVAL in HELD; nothing is listed as owed', async () => {
    const f = await fixedWorld();
    await setMode(f.u, 'RETRIEVAL', 'SHADOW');
    assert.equal((await fail(f.u, 'SHADOW')).held, false);
    assert.equal((await fail(f.u, 'SHADOW')).held, false);
    const third = await fail(f.u, 'SHADOW');
    assert.deepEqual([third.mode, third.held], ['HELD', true], 'held on the third failure');
    assert.equal((await rows("SELECT * FROM public.server_owed_cognitive_work_v1($1, 'RETRIEVAL', 50)", [f.u])).length, 0, 'retrieval failures owe nothing');
  });

  await scenario('D4 separation: holding INTERPRETATION does not stop retrieval; holding RETRIEVAL does', async () => {
    const f = await fixedWorld();
    await setMode(f.u, 'RETRIEVAL', 'ACTIVE');
    await setMode(f.u, 'INTERPRETATION', 'ACTIVE');
    await setMode(f.u, 'INTERPRETATION', 'HELD');
    assert.ok((await search(f.u, f.w)).length > 0, 'INTERPRETATION HELD: retrieval reads');
    const claimed = await claimFor(f.u);
    assert.ok(claimed.length > 0 && claimed.every((r) => r.responsibility === 'RETRIEVAL'), 'the index is claimed for RETRIEVAL');
    await setMode(f.u, 'INTERPRETATION', 'ACTIVE');
    await setMode(f.u, 'RETRIEVAL', 'HELD');
    assert.equal((await search(f.u, f.w)).length, 0, 'RETRIEVAL HELD: retrieval stops');
  });

  await scenario('D5 decision records: a RETRIEVAL decision is recorded content-free', async () => {
    const f = await fixedWorld();
    await setMode(f.u, 'RETRIEVAL', 'ACTIVE');
    const id = (await one('SELECT public.server_record_cognitive_decision_v1($1, $2::jsonb) id', [f.u, JSON.stringify({
      responsibility: 'RETRIEVAL', mode: 'ACTIVE', decisionKind: 'REPLY_READING_RETRIEVAL', outcome: 'APPLIED', subjectIds: [f.w.R1] })])).id;
    assert.ok(id);
    assert.equal(Number((await one("SELECT count(*) n FROM cognition_private.decision_records WHERE id = $1 AND responsibility = 'RETRIEVAL'", [id])).n), 1);
  });

  // ------------------------------------------------------------------------------------------------ negative controls
  const control = (name, fn, from, to) => scenario(name, async () => {
    const f = await fixedWorld();
    assertEquivalent(await equivalence([f.u, f.v], f.ids, f.sessions), 'before the weakening');
    await rewrite(fn, from, to);
    assert.ok(anyDiff(await equivalence([f.u, f.v], f.ids, f.sessions)) > 0, 'weakened: the equivalence fails');
  });
  await control('X1 NEGATIVE CONTROL: the marks dropped from the relation', 'cognition_private.barred_subjects_v1(uuid)',
    'FROM cognition_private.suppression_marks m WHERE m.user_id = p_user_id', 'FROM cognition_private.suppression_marks m WHERE false');
  await control('X2 NEGATIVE CONTROL: the owner-deletion closure dropped', 'cognition_private.owner_deletion_closure_v1(uuid)',
    "WHERE s.user_id = p_user_id AND s.kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')", 'WHERE false');
  await control("X3 NEGATIVE CONTROL: the closure's origin ignored (a consent-erasure run would bar)", 'cognition_private.owner_deletion_closure_v1(uuid)',
    "AND r.origin = 'OWNER_DELETION'\n   WHERE", '\n   WHERE');
  await control("X4 NEGATIVE CONTROL: a deleted conversation's Readings dropped", 'cognition_private.barred_set_v1(uuid)',
    "WHERE m.user_id = p_user_id AND m.subject_kind = 'SESSION'", 'WHERE false');
  await control('X5 NEGATIVE CONTROL: the derived Readings (0249) dropped', 'cognition_private.barred_set_v1(uuid)',
    'unnest(cognition_private.readings_resting_on_barred_memories_v1(p_user_id))', "unnest('{}'::uuid[])");
  await control('X6 NEGATIVE CONTROL: the kind map weakened (a Memory item barred through the Reading kind)', 'cognition_private.knowledge_item_bar_kind_v1(text)',
    "WHEN 'MEMORY_ITEM' THEN 'MEMORY'", "WHEN 'MEMORY_ITEM' THEN 'READING'");
  await control('X7 NEGATIVE CONTROL: the missing-id fail-closed removed', 'cognition_private.knowledge_item_barred_v1(uuid,text,uuid,uuid)',
    'SELECT cognition_private.knowledge_item_bar_id_v1(p_kind, p_item_id, p_session_id) IS NULL\n      OR EXISTS', 'SELECT EXISTS');
  await control('X8 NEGATIVE CONTROL: a lineage path dropped (the Reading keys)', 'cognition_private.knowledge_lineage_v1(uuid)',
    'WHERE k.user_id = p_user_id', 'WHERE false');
  await control('X13 NEGATIVE CONTROL: the excluded-Reading branch (0255) dropped from the relation', 'cognition_private.barred_set_v1(uuid)',
    "x.user_id = p_user_id AND x.subject_kind = 'READING' UNION ALL", "false AND x.subject_kind = 'READING' UNION ALL");
  await control('X15 NEGATIVE CONTROL: the open-run kept items (0256) dropped from the closure relation', 'cognition_private.owner_deletion_closure_v1(uuid)',
    "AND r.state IN ('PENDING', 'EXPANDED')", "AND false");
  await control('X16 NEGATIVE CONTROL: the open-run condition (0256) dropped - a detached kept item would stay barred', 'cognition_private.owner_deletion_closure_v1(uuid)',
    "AND r.state IN ('PENDING', 'EXPANDED')", '');
  await control("X17 NEGATIVE CONTROL: the reply's topic names without the bar", 'andeel_reply_intent_private.topic_names_v1(uuid)',
    "WHERE NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = 'THREAD' AND b.id = t.id)", 'WHERE true');
  await control("X18 NEGATIVE CONTROL: the derived Readings' Memory probe (0259) broken", 'cognition_private.readings_resting_on_barred_memories_v1(uuid)',
    'THEN substr(e, 8)::uuid END', 'THEN NULL::uuid END');
  await control('X14 NEGATIVE CONTROL: the excluded-name rule (0255) dropped from the unbarred items', 'cognition_private.unbarred_knowledge_items_v1(uuid)',
    "WHERE i.item_kind = 'TOPIC_NAME_GIST' AND x.user_id = p_user_id", "WHERE false AND x.user_id = p_user_id");

  await scenario('X9 NEGATIVE CONTROL: the RETRIEVAL owed exclusion removed - a held retrieval owes the turn', async () => {
    const f = await fixedWorld();
    await setMode(f.u, 'RETRIEVAL', 'ACTIVE');
    await setMode(f.u, 'RETRIEVAL', 'HELD');
    await turn(f.u, f.w.S1);
    assert.equal(await owed(f.u, 'RETRIEVAL'), 0);
    await rewrite('cognition_private.record_held_evidence_owed_v1()', "     AND m.responsibility <> 'RETRIEVAL'", '     AND true');
    await turn(f.u, f.w.S1);
    assert.equal(await owed(f.u, 'RETRIEVAL'), 1, 'weakened: an owed record nobody settles is written');
  });

  await scenario('X10 NEGATIVE CONTROL: retrieval mapped back to INTERPRETATION - holding INTERPRETATION stops retrieval', async () => {
    const f = await fixedWorld();
    await rewrite('cognition_private.reply_retrieval_responsibility_v1()', "'RETRIEVAL'::text", "'INTERPRETATION'::text");
    await setMode(f.u, 'RETRIEVAL', 'ACTIVE');
    await setMode(f.u, 'INTERPRETATION', 'ACTIVE');
    await setMode(f.u, 'INTERPRETATION', 'HELD');
    assert.equal((await claimFor(f.u)).length, 0, 'weakened: the index stops with INTERPRETATION');
  });

  await scenario('X11 NEGATIVE CONTROL: the automatic hold without RETRIEVAL - three failures leave it running', async () => {
    const f = await fixedWorld();
    await setMode(f.u, 'RETRIEVAL', 'SHADOW');
    await q('DROP TRIGGER cognition_decision_records_hold_on_repeated_failure ON cognition_private.decision_records');
    await q(`CREATE TRIGGER cognition_decision_records_hold_on_repeated_failure AFTER INSERT ON cognition_private.decision_records FOR EACH ROW
             WHEN (NEW.outcome = 'FAILED_OWED' AND NEW.mode IN ('SHADOW', 'ACTIVE') AND NEW.responsibility IN ('INTERPRETATION', 'RECONCILIATION',
                   'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE'))
             EXECUTE FUNCTION cognition_private.decision_hold_on_failure_v1()`);
    for (let i = 0; i < 3; i += 1) await fail(f.u, 'SHADOW');
    assert.equal((await one("SELECT mode FROM public.server_activation_mode_v1($1, 'RETRIEVAL')", [f.u])).mode, 'SHADOW', 'weakened: never held');
  });
}

async function verifyRaces(report) {
  const section = (name, body) => report.section(name, async () => { await asOwner(); await body(); });

  await section('RACE1 an owner deletion of a Reading commits during retrieval: every read started after the commit excludes it', async () => {
    for (let k = 0; k < 6; k += 1) {
      const p = await racePerson(30);
      const target = p.plain[k];
      for (const [label, read] of Object.entries(RACE_READS)) {
        const before = await read(readerB, p);
        assert.ok(before.includes(target), `${label}: found before`);
      }
      const [name, read] = Object.entries(RACE_READS)[k % 3];
      const r = await race(p, (c) => c.query("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, gen_random_uuid(), 'READING', $2)", [p.u, target])
        .then((x) => assert.equal(x.rows[0].outcome, 'DELETED')), read);
      assert.equal(stale(r, [target]), 0, `${name}: no read after the commit contains it`);
      assert.ok(sawBefore(r, [target]), `${name}: reads before the commit did contain it (the race is real)`);
      for (const [label, again] of Object.entries(RACE_READS)) assert.ok(!(await again(readerB, p)).includes(target), `${label}: gone`);
    }
  });

  await section('RACE2 an owner deletion of a conversation commits during retrieval: its Readings are excluded from every later read', async () => {
    const p = await racePerson(30);
    const r = await race(p, (c) => c.query("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, gen_random_uuid(), 'SESSION', $2)", [p.u, p.s2])
      .then((x) => assert.equal(x.rows[0].outcome, 'DELETED')), RACE_READS.search);
    assert.equal(stale(r, p.inS2), 0);
    assert.ok(sawBefore(r, p.inS2));
  });

  await section('RACE3 a Memory FORGET commits during retrieval: the Readings resting only on it are excluded from every later read', async () => {
    const p = await racePerson(30);
    const r = await race(p, (c) => c.query("SELECT outcome FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), 'MEMORY', ARRAY[$2]::uuid[])", [p.u, p.m])
      .then((x) => assert.equal(x.rows[0].outcome, 'SUPPRESSED')), RACE_READS.relation);
    assert.equal(stale(r, p.onM), 0);
    assert.ok(sawBefore(r, p.onM));
  });

  await section('RACE4 a consent WITHDRAWAL commits during retrieval: no later read returns anything; an older snapshot is the only one that may', async () => {
    await installText();
    const p = await racePerson(30);
    assert.equal((await one('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [p.u, TEXT_VERSION])).outcome, 'GRANTED');
    // A transaction whose snapshot predates the commit (the snapshot model: it began before the commit).
    await readerB.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    assert.ok((await RACE_READS.search(readerB, p)).length > 0, 'the old snapshot reads');
    await writerA.query('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, gen_random_uuid())', [p.u]);
    assert.ok((await RACE_READS.search(readerB, p)).length > 0, 'a snapshot taken before the commit still sees its own past');
    await readerB.query('COMMIT');
    assert.equal((await RACE_READS.search(readerB, p)).length, 0, 'a new transaction never does');
    const p2 = await racePerson(30);
    assert.equal((await one('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [p2.u, TEXT_VERSION])).outcome, 'GRANTED');
    const r = await race(p2, (c) => c.query('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, gen_random_uuid())', [p2.u]), RACE_READS.search);
    assert.equal(stale(r, p2.readings), 0, 'nothing after the withdrawal');
    assert.ok(sawBefore(r, p2.readings));
  });

  await section('X12 NEGATIVE CONTROL: a STALE CACHED bar (computed once before the commit and reused) is caught by the race check', async () => {
    const p = await racePerson(30);
    const target = p.plain[0];
    await readerB.query('CREATE TEMP TABLE bar_cache AS SELECT * FROM cognition_private.barred_set_v1($1)', [p.u]);
    const cached = async (c) => (await c.query(`SELECT i.item_id FROM cognition_private.knowledge_items_v1($1, NULL, NULL) i
        WHERE NOT EXISTS (SELECT 1 FROM pg_temp.bar_cache b WHERE b.kind = cognition_private.knowledge_item_bar_kind_v1(i.item_kind)
                            AND b.id = cognition_private.knowledge_item_bar_id_v1(i.item_kind, i.item_id, i.session_id))`, [p.u])).rows.map((x) => x.item_id);
    const r = await race(p, (c) => c.query("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, gen_random_uuid(), 'READING', $2)", [p.u, target]), cached);
    await readerB.query('DROP TABLE pg_temp.bar_cache');
    assert.ok(stale(r, [target]) > 0, 'weakened: the stale bar returns the deleted Reading after the commit');
  });
}

runVerifier(LABEL, async (setStage) => {
  for (const c of [owner, readerB, writerA]) {
    await c.connect();
    await c.query("SET lock_timeout = '20s'");
    await c.query("SET statement_timeout = '300s'");
  }
  derived0262 = await derivedBar0262Applied(rows);
  topics0263 = await topicBar0263Applied(rows);
  const report = createScenarioReport(LABEL, { query: q, restore: () => asOwner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('races');
  try {
    await verifyRaces(report);
  } finally {
    setStage('erasure');
    await report.section('Z1 erasure: the race persons leave through the governed account erasure; nobody activated; the catalogue empty', async () => {
      await asOwner();
      const ids = [...persons];
      await erasePersons();
      assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.activation_modes WHERE user_id = ANY ($1::uuid[])', [ids])).n), 0);
      assert.equal(Number((await one('SELECT count(*) n FROM public.hypotheses WHERE user_id = ANY ($1::uuid[])', [ids])).n), 0);
      assert.equal(Number((await one("SELECT count(*) n FROM cognition_private.activation_modes WHERE mode <> 'LEGACY'")).n), 0, 'every person LEGACY');
      assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.consent_texts')).n), 0, 'the catalogue is empty');
    });
  }
  const total = Object.fromEntries([['calls', 0], ...TUPLES.map((t) => [t, 0])]);
  for (const c of coverage.values()) for (const key of Object.keys(total)) total[key] += c[key];
  console.log(coverageLine(`TOTAL (${coverage.size} scenarios)`, total));
  report.print();
  report.assertAllPassed();
}, async () => { for (const c of [owner, readerB, writerA]) await c.end().catch(() => undefined); });
