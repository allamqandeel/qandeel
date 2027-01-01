// Real-PostgreSQL verifier for migration 0150 - PROD-RETRY-01: Data API stale-state refusals answered with a SQLSTATE
// PostgREST never re-runs (QAN-BL-PROD-06).
//
// Runs against a FULLY migrated database and proves, from live catalogs and real role-switched sessions:
//
//   BODY_EXACT            each of the twelve bodies is its defining migration's body with exactly the approved
//                         substitution (23 x ERRCODE 40001 -> PT409; one batch handler that also accepts PT409), and the
//                         0150 statement is the defining statement with exactly that substitution
//   POSTURE               owner, SECURITY DEFINER / INVOKER, search_path and who may EXECUTE are the frozen ones
//   PT409_CENSUS          PT409 is raised by exactly the eleven and 0135's two AI-usage conflicts, nothing else
//                         (re-anchored: 0175 / 0184 ledger begins and settles, 0187's one, 0188's two and 0190's two
//                         identity conflicts)
//   SELF_CHECK p0..p6     the migration's own pre-condition and terminal self-check, re-run over the restored 0149
//                         bodies: the honest file applies, and six weakened files are refused
//   GUARD                 the cross-schema analysis of data-api-retry-hazard-guard.mjs: the twelve entry points let no
//                         40001 / 40P01 escape (and do let the exact PT409 refusal escape); every entry point that still
//                         lets a 40001 escape is one of the three classified in C1 and is discharged by a proof below;
//                         every absorbing handler is named; nothing raises 40P01; nothing raises the isolation level;
//                         every finding of the analysis is discharged or fails the run
//   GUARD g1..g5          the guard refuses five weakenings: a deterministic body restored to 40001, the batch catcher
//                         restored to 40001-only (CATCH_TRAP), a new client wrapper around a 40001 raiser, a handler that
//                         re-raises, and a raised isolation level
//                         (RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1, 0237, declared: the ISR-01 erasure's three
//                         dynamic-SQL helpers are discharged by proof - see proveIsr01ErasureDynamicSql - and g6 / g7 refuse
//                         a further dynamic statement in a helper and a trigger that lets a 40001 escape)
//   RACE_CONVERGING       ensure_public_identity_v1's first-creation race: structurally the only 40001 is the
//                         unique_violation answer behind a locked lookup; live, the loser's re-run (what PostgREST < v16
//                         does) answers ALREADY_PRESENT after exactly one re-run
//   REPLAY_GUARDED        commit_own_public_experience_ready_v1's replay branch reaches the core only for a committed
//                         command, and the core answers ALREADY_COMMITTED before any stale check: structurally and live
//   DYNAMIC_SQL           historical_event_identity_conflict_v1's one EXECUTE is a read-only SELECT of an ordinary table
//                         named by a literal at every call site
//   STALE_NO_WRITE        through Data-API-shaped sessions: Hypothesis (authenticated and service_role), the Thread
//                         identity dossier, both retained Matching reducers and the sealed Shared ID rotation answer
//                         PT409 with the exact message and DETAIL, and a stale request commits nothing - including the
//                         Matching lock row a command writes before it compares
//   SHARED_ID_RACES       two rotations from the same epoch: one ROTATED, one PT409, one current state; the same command
//                         twice at once: both answer the one committed epoch
//
// Compare-and-swap, idempotent replay and the remaining stale paths of the changed functions (Standing Context, the
// FINAL coordinator, the Matching revocations, the core credential races) are proven by the verifiers re-anchored to
// PT409 by this task (0027 / 0028 / 0032 / 0036 / 0070 / 0071 / 0078 / 0081 / 0109 / 0138 / 0149), and the batch's
// all-or-nothing UPDATES_REJECTED by verify-migration-0034.mjs, unchanged. Every scenario reports INDEPENDENTLY and the
// run fails ONCE at the end. Every committed fixture is removed; every probe rolls back.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { analyseRetryHazard, entryPoints, isWord, raiseCensus } from './data-api-retry-hazard-guard.mjs';
import { createRuntime, runVerifier } from './public-runtime-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { liveCallHalvesApplied, substitutedBody as liveCallHalfBody } from './live-call-0191-substitutions.mjs';
import { RETIRED_V1_NAMES, V2_NAMES, exactInputRevalidationApplied } from './ctkl-01-0222-anchor.mjs';
import { readers0253Applied, reanchored0253 } from './isr-01-0253-anchor.mjs';
import { forgottenEvidence0301Applied, withholding } from './isr-01-0301-anchor.mjs';

const rt = createRuntime(process.env.DATABASE_URL);
const { q, rows, actAs } = rt;

// ------------------------------------------------------------------ the frozen change set
const MIGRATIONS = new URL('./migrations/', import.meta.url);
const migrationText = (prefix) => {
  const file = readdirSync(MIGRATIONS).find((name) => name.startsWith(prefix) && name.endsWith('.sql'));
  assert.ok(file, `migration ${prefix} exists`);
  return readFileSync(new URL(file, MIGRATIONS), 'utf8').replace(/\r\n/gu, '\n');
};
const M0150 = migrationText('0150_');
const OLD_HANDLER = "WHEN SQLSTATE '40001' OR SQLSTATE '22023' THEN";
const NEW_HANDLER = "WHEN SQLSTATE '40001' OR SQLSTATE 'PT409' OR SQLSTATE '22023' THEN";
const STALE_DETAIL = 'The user/world Thread identity dossiers changed after the runtime context was read; re-read the context and screen again.';

/** The twelve bodies: [live name, name in its defining migration, defining migration, sites | 'CATCHER', SECURITY DEFINER]. */
const TARGETS = [
  ['transition_hypothesis_core_v1', 'transition_hypothesis_core_v1', '0036', 2, true],
  ['apply_hypothesis_evidence_update_core_v1', 'apply_hypothesis_evidence_update_core_v1', '0032', 2, false],
  ['execute_post_response_hypothesis_update_batch_v1_core', 'execute_post_response_hypothesis_update_batch_v1', '0034', 'CATCHER', true],
  ['commit_finalized_exchange_with_full_semantic_chain_v1', 'commit_finalized_exchange_with_full_semantic_chain_v1', '0071', 2, true],
  ['get_conversation_thread_identity_dossier_page_v1', 'get_conversation_thread_identity_dossier_page_v1', '0070', 1, true],
  ['grant_shared_world_standing_context_v1', 'grant_shared_world_standing_context_v1', '0078', 2, true],
  ['revoke_shared_world_standing_context_v1', 'revoke_shared_world_standing_context_v1', '0078', 2, true],
  ['rotate_shared_world_invite_credential_v1', 'rotate_shared_world_invite_credential_v1', '0081', 4, true],
  ['pause_matching_participation_v1', 'pause_matching_participation_v1', '0109', 2, true],
  ['turn_off_matching_participation_v1', 'turn_off_matching_participation_v1', '0109', 2, true],
  ['revoke_matching_context_v1', 'revoke_matching_context_v1', '0109', 2, true],
  ['revoke_pre_match_disclosure_authority_v1', 'revoke_pre_match_disclosure_authority_v1', '0109', 2, true],
].map(([live, origin, migration, sites, secdef]) => ({ live, origin, migration, sites, secdef }));

/** The CREATE [OR REPLACE] FUNCTION statement of public.<name> in a migration text, through its closing `$$;`. */
function statementOf(text, name) {
  const start = Math.max(text.indexOf(`CREATE FUNCTION public.${name}(`), text.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`));
  assert.ok(start >= 0, `public.${name} is created`);
  const open = text.indexOf('AS $$', start) + 'AS $$'.length;
  const close = text.indexOf('$$;', open);
  return { statement: text.slice(start, close + '$$;'.length), body: text.slice(open, close) };
}
const transform = (t, text) => (t.sites === 'CATCHER' ? text.replace(OLD_HANDLER, NEW_HANDLER) : text.replaceAll("ERRCODE='40001'", "ERRCODE='PT409'"));
/** The defining statement, re-pointed at the live name as CREATE OR REPLACE: the exact pre-0150 definition. */
function originalStatement(t) {
  const { statement } = statementOf(migrationText(t.migration), t.origin);
  return statement.replace(/^CREATE (OR REPLACE )?FUNCTION public\.\w+\(/u, `CREATE OR REPLACE FUNCTION public.${t.live}(`);
}

/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 re-anchor (migration 0213, D-CTKL-04 / cross-session Reading evolution): the batch core is
 * live as 0213's declared re-statement of this 0150 body - the one pre-lock predicate widened from the Session's own
 * Readings to those AND the Readings in the Session's context, and nothing else. 0213 is in place when its helper exists.
 */
const CTKL_SCOPE_PREDICATE = "      AND h.scope='CONVERSATION_SESSION:'||execution_row.session_id::text";
const CTKL_CONTEXT_PREDICATE = "      -- CTKL-01 (0213): the Session's own Readings AND the Readings in its context (bound to one of its topics).\n"
  + "      AND (h.scope='CONVERSATION_SESSION:'||execution_row.session_id::text\n"
  + '           OR public.reading_in_session_context_v1(execution_row.user_id, execution_row.session_id, h.id))';
async function ctklContextApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('public.reading_in_session_context_v1(uuid,uuid,uuid)') IS NOT NULL AS applied");
  return applied;
}

/** The twelve deterministic entry points and the exact stale messages each lets escape as PT409. */
const DETERMINISTIC = {
  transition_hypothesis_v2: ['Stale hypothesis version.'],
  apply_hypothesis_evidence_update: ['Stale hypothesis version.'],
  background_apply_hypothesis_evidence_update_v1: ['Stale hypothesis version.'],
  commit_finalized_exchange_with_full_semantic_chain_v1: ['STALE_CONVERSATIONAL_FOCUS_CONTEXT', 'STALE_THREAD_IDENTITY_CONTEXT'],
  get_conversation_thread_identity_dossier_page_v1: ['STALE_THREAD_IDENTITY_CONTEXT'],
  grant_shared_world_standing_context_v1: ['STANDING_CONTEXT_STALE_STATE'],
  revoke_shared_world_standing_context_v1: ['STANDING_CONTEXT_STALE_STATE'],
  pause_matching_participation_v1: ['MATCHING_STALE_STATE'],
  turn_off_matching_participation_v1: ['MATCHING_STALE_STATE'],
  revoke_matching_context_v1: ['MATCHING_STALE_STATE'],
  revoke_pre_match_disclosure_authority_v1: ['MATCHING_STALE_STATE'],
  rotate_own_sealed_shared_id_v1: ['SHARED_INVITE_CREDENTIAL_STALE_STATE'],
};
/** The entry points that still let a 40001 escape, each with the ONE raise it reaches and the proof that discharges it. */
const RETAINED = {
  start_own_public_experience_draft_v1: ['40001|PUBLIC_EXPERIENCE_STALE|public.ensure_public_identity_v1(uuid,uuid,text,text)', 'RACE_CONVERGING'],
  post_own_public_discussion_v1: ['40001|PUBLIC_EXPERIENCE_STALE|public.ensure_public_identity_v1(uuid,uuid,text,text)', 'RACE_CONVERGING'],
  // RE-ANCHORED by S8A-05 CP4 (migration 0182, Controlled Amendment A-5, 2026-10-27): the v2 post wrapper calls the
  // unchanged 0147 v1 command first, so it reaches exactly v1's classified first-identity race raise and nothing else; it
  // records the exact reply target in the same transaction, after v1 commits the post, so the re-run converges like v1's
  // (a retry records nothing twice). It is v1's C1 classification reached through its wrapper, not a fourth hazard.
  post_own_public_discussion_v2: ['40001|PUBLIC_EXPERIENCE_STALE|public.ensure_public_identity_v1(uuid,uuid,text,text)', 'RACE_CONVERGING'],
  commit_own_public_experience_ready_v1: ['40001|PUBLIC_EXPERIENCE_STALE|public.commit_public_experience_ready_for_review_v1(uuid,uuid,uuid)', 'REPLAY_GUARDED'],
};
/**
 * The entry points that reach a 40001 raise and absorb every one of them in a handler.
 *
 * S6-04 (migration 0158): the three proposal decision boundaries reach the frozen I-07B / I-07C cores' 40001 stale-view,
 * stale-state and no-longer-valid refusals and answer each with the fixed word CHANGED from a handler that names PT409
 * too, so none of them reaches PostgREST. Named here exactly; the analysis still proves the absorption from the catalog.
 *
 * S6-05 (migration 0159): the one acceptance boundary reaches the frozen 0114 Mutual Match core's 40001 refusals (stale
 * view, stale state, not committable) and answers each with a fixed word from a handler that names PT409 too.
 *
 * S6-06 (migration 0163): the approval and withdrawal boundaries reach the frozen 0116 approval core's 40001 stale-state
 * refusal, and the reactivation boundary reaches the frozen 0117 core's; each answers CHANGED from a handler that names
 * PT409 too. The SUCCESS completion reaches no 40001 raise of its own and is not listed.
 */
const ABSORBED = [
  'complete_shared_world_andeel_reply_v1', 'approve_shared_world_proposal_v1', 'accept_shared_membership_request_v1',
  'approve_shared_world_history_share_v1', 'complete_shared_semantic_place_v1', 'approve_own_public_package_v1',
  // RE-ANCHORED by S8A-04 CP2 (migration 0175, 2026-10-24): the V2 place writer reaches the same frozen chain the v1 writer
  // did and absorbs its 40001 refusals into the bounded STALE answer from a handler that names PT409 too, exactly as v1.
  // 0175 revokes the v1 writer from service_role, so where 0175 is applied v1 is no entry point and v2 stands in its place.
  'complete_shared_semantic_place_v2',
  // RE-ANCHORED by S8A-04 CP3 (migration 0176, 2026-10-25): the reply commit with consent calls the frozen
  // shared_private reply commit unchanged, whose own handler absorbs its 40001 into STALE (naming PT409 too); v2 raises
  // neither itself. Where 0176 is not applied it is no entry point.
  'complete_shared_world_andeel_reply_v2',
  // RE-ANCHORED by S8A-05 CP1 (migration 0179, 2026-10-26): the topic freeze reaches the frozen authoring cores
  // (ensure_public_identity_v1 through the start, and the ready commit), whose 40001 refusals its one block handler
  // absorbs into the bounded NOT_PREPARED answer, naming PT409 too and rolling back every write of the block; it raises
  // neither itself.
  'freeze_own_topic_draft_v1',
  'approve_my_matching_proposal_forward_v1', 'decline_my_matching_proposal_v1', 'withdraw_my_matching_proposal_v1',
  'accept_my_matching_proposal_v1',
  'approve_my_introduction_success_v1', 'withdraw_my_introduction_success_v1', 'reactivate_my_introductions_v1',
  // RE-ANCHORED by S6-07 CP1 (migration 0165): the ONE governed enrollment boundary reaches the frozen 0109 commands, the
  // 0156 writer and its two internal cores, all of which answer a stale state with 40001; it absorbs every one into the
  // bounded CHANGED answer, naming PT409 too, and raises neither itself.
  'enroll_my_matching_setup_v1',
  // RE-ANCHORED by S6-07 CP2 (migration 0166, CA-SYS-02): the ONE service_role forward dispatcher reaches the frozen
  // forward core's 40001 no-longer-valid and stale refusals; it absorbs every one into the bounded SKIPPED_STALE answer,
  // naming PT409 too, and raises neither itself.
  'server_forward_approved_matching_proposals_v1',
  // RE-ANCHORED by S7-01 (migration 0169): the five Personal Replay commands reach the frozen I-06A / I-06B
  // primitives' 40001 refusals (stale draft, stale source, stale version, open Live Head, stale projection or render
  // contract); each answers one bounded word from a handler that names PT409 too, and raises neither itself.
  'create_my_replay_draft_v1', 'revise_my_replay_draft_v1', 'prepare_my_replay_preview_v1',
  'finalize_my_replay_version_v1', 'reopen_my_replay_for_revision_v1',
  // RE-ANCHORED by S8B-07 CP2-B G-1 (migration 0207, 2026-11-30): the creator's package preparation and publication reach
  // the frozen I-06C / S5-02 / Public primitives' 40001 refusals (stale source, stale experience); each answers the bounded
  // SOURCE_CHANGED from a handler that names PT409 too, and raises neither itself. Where 0207 is not applied they are no
  // entry point. The availability hint and «إلغاء النشر» reach no 40001 raise and are not listed.
  'prepare_my_replay_video_package_v1', 'publish_my_replay_video_v1',
  // RE-ANCHORED by REPLAY-RECOVERY-01 (migration 0209, 2026-12-01): the one-act open reaches the same frozen I-06A /
  // I-06B primitives' 40001 refusals (a stale source or draft while the conversation moves); its one block handler
  // answers the bounded SOURCE_CHANGED / CHANGED, naming PT409 too and rolling back every write of the act; it raises
  // neither itself. Where 0209 is not applied it is no entry point.
  'open_my_replay_selection_v1',
  // R3 WP6 (0342, `QAN-BL-REPLAY-SEL-01`, 2027-01-01; a declared re-anchor): V1 with several parts, the same body and the same one handler.
  'open_my_replay_selection_v2',
];
/**
 * RE-ANCHORED by REPLAY-RECOVERY-01 (migration 0209 section 7b; the Product Owner's architectural clarification,
 * 2026-12-01: one engine, no competing path). The five S7-01 step-by-step commands are RETIRED where 0209 is applied: no
 * application role may execute them, so they are no Data API entry point. Where the one-act open exists they must NOT
 * be entries - one still reachable and absorbing a 40001 is reported as unexpected - and where 0209 is not applied they
 * are classified exactly as before.
 */
const RETIRED_REPLAY_STEPS = ['create_my_replay_draft_v1', 'revise_my_replay_draft_v1', 'prepare_my_replay_preview_v1',
  'finalize_my_replay_version_v1', 'reopen_my_replay_for_revision_v1'];
/** PT409 before 0150: 0135's AI-usage ledger conflicts. */
const PRIOR_PT409 = ['public.begin_ai_provider_call_v1', 'public.settle_ai_provider_call_v1',
  // RE-ANCHORED by S8A-04 CP2 (migration 0175, 2026-10-24): the Shared begin raises the same 0135 ledger conflict, PT409.
  'public.begin_ai_provider_call_v2',
  // RE-ANCHORED by S8B-02 CP1 (migration 0184, 2026-10-30): the voice begin and the voice-aware settle raise the same
  // 0135 ledger conflicts, PT409.
  'public.begin_ai_provider_call_v3', 'public.settle_ai_provider_call_v2',
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0217, the provider call termination; found while re-anchoring
  // 0222): the v3 settle raises the same 0135 ledger settlement conflict, PT409 - not a stale-state site (the 23 stay 23).
  'public.settle_ai_provider_call_v3'];
/**
 * RE-ANCHORED by S8B-04 CP1 (migration 0187, 2026-11-01): a Listen segment's one paid admission refuses a provider call
 * id already in the ledger with the same 0135 AI-usage identity conflict - ONE site, that exact message, nothing else.
 * It is not a stale-state site (the 23 stay 23); verify-migration-0187 V-A proves it writes no cost row.
 */
const VOICE_PT409 = { name: 'public.server_admit_reply_speech_synthesis_v1', message: 'AI_PROVIDER_CALL_IDENTITY_CONFLICT' };
/**
 * RE-ANCHORED by S8B-04 CP2 (migration 0188, 2026-11-02): the live note's open and a live reply segment's admission refuse
 * a provider call id already in the ledger with the same 0135 identity conflict - TWO sites, one each, that exact message.
 * Neither is a stale-state site (the 23 stay 23); verify-migration-0188 proves they write no cost row.
 */
const FAST_VOICE_PT409 = ['public.server_open_live_voice_note_v1', 'public.server_admit_live_reply_segment_v1'];
/**
 * RE-ANCHORED by S8B-05 CP2 (migration 0190, 2026-11-02): the call's recognition ledger begin and a call reply's synthesis
 * attempt begin refuse a provider call id already in the ledger with the same 0135 identity conflict - TWO sites, one
 * each, that exact message. Neither is a stale-state site (the 23 stay 23); verify-migration-0190 proves the refusal.
 */
const LIVE_CALL_PT409 = ['public.server_begin_call_reply_speech_v1', 'public.server_begin_call_transcription_v1'];
/**
 * RE-ANCHORED by S8B-05 CP3 (migration 0191, 2026-11-02): the half coordinator of a numbered call turn checks the same two
 * stale tokens as the coordinator, with the same two non-retryable PT409 refusals (0150's rule, from its first statement):
 * TWO stale-state sites of its own, those exact messages, counted apart (the 23 stay 23). 0191 also re-states the
 * coordinator with exactly its declared O3a edit; verify-migration-0191 proves both.
 */
const HALF_PT409 = { name: 'public.commit_conversation_units_call_half_v1', messages: ['STALE_CONVERSATIONAL_FOCUS_CONTEXT', 'STALE_THREAD_IDENTITY_CONTEXT'] };
/**
 * RE-ANCHORED by CTKL-01 Addendum D (migration 0222): the v2 FINAL and half coordinators are their v1 without the Same-SP
 * sequence argument, with the same two non-retryable PT409 refusals each (exactly those messages), counted apart like the
 * half coordinator (the 23 stay 23). service_role executes v2; v1 is executable by no role. verify-migration-0222 proves it.
 */
const V2_PT409 = { names: V2_NAMES.map((name) => `public.${name}`), messages: ['STALE_CONVERSATIONAL_FOCUS_CONTEXT', 'STALE_THREAD_IDENTITY_CONTEXT'] };
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 (migration 0268, the G2 device round, 2026-12-17; a declared re-anchor): 0236's
 * write fence refused a late write after a pause, a withdrawal or a deletion with 55000 (HTTP 500 on the Data API); 0268
 * gives that one refusal the controlled PT409 (HTTP 409), same message and DETAIL, still terminal. Its TWO sites (the
 * consent / epoch / marks refusal and 0252's stopped writer) carry exactly that message and are counted apart: not
 * stale-state sites (the 23 stay 23). Where the refusal can reach the ISR-01 erasure step, it reached it before 0268 as
 * 55000 (untracked here) and erase_run_v1 re-raised it, as it still does; the guard now sees it, and it is the one
 * tracked SQLSTATE the step may let escape. 0268 is applied when an absorber of the refusal catches PT409 too.
 * verify-migration-0268 proves the text and the outcome.
 */
const FENCE_PT409 = { name: 'cognition_private.knowledge_write_fence_v1', message: 'COGNITION_KNOWLEDGE_DISCARDED' };
const FENCE_ESCAPE = { code: 'PT409', message: FENCE_PT409.message, origin: `${FENCE_PT409.name}()` };
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (migration 0270, the interpretation writer, 2026-12-17; a declared
 * re-anchor): 0270 raises the SAME controlled refusal - PT409, COGNITION_KNOWLEDGE_DISCARDED, terminal, never retried - at
 * three further origins, and no other PT409: the write fence of the statements of evidence items (two sites: 0236's
 * fence's own verdict, and a responsibility that is not ACTIVE) and the two interpreted commit wrappers (one site each:
 * the INTERPRETATION responsibility is not ACTIVE for the person). They are fence refusals, counted apart exactly as
 * 0268's two are: not stale-state sites (the 23 stay 23). verify-migration-0270 proves the text and the outcomes.
 */
const WRITER_PT409 = { sites: { 'cognition_private.evidence_statement_fence_v1': 2, 'public.server_commit_interpreted_call_half_v1': 1,
  'public.server_commit_interpreted_exchange_v1': 1 } };
const WRITER_PT409_NAMES = Object.keys(WRITER_PT409.sites);
const interpretationWriterApplied = async () => (await rows("SELECT to_regprocedure('cognition_private.interpretation_writer_v1()') IS NOT NULL AS applied"))[0].applied;
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (migration 0283, STEWARDSHIP's consent lineage, Product Owner finding
 * F-1, 2026-12-20; a declared re-anchor): 0283 fences the evidence a STEWARDSHIP act writes with three trigger functions of
 * its own (the item, its references, its statement) that raise the SAME controlled refusal - PT409,
 * COGNITION_KNOWLEDGE_DISCARDED, DETAIL the fence's outcome, terminal, never retried - and no other PT409: one site in the
 * item fence, one in the reference fence, two in the statement fence (the lineage verdict; a responsibility that is not
 * ACTIVE, as 0270's statement fence). They are fence refusals, counted apart exactly as 0268's and 0270's are: not
 * stale-state sites (the 23 stay 23). verify-migration-0283 proves the outcomes.
 */
const LINEAGE_PT409 = { sites: { 'cognition_private.stewardship_item_fence_v1': 1, 'cognition_private.stewardship_reference_fence_v1': 1,
  'cognition_private.stewardship_statement_fence_v1': 2 } };
const LINEAGE_PT409_NAMES = Object.keys(LINEAGE_PT409.sites);
const stewardshipLineageApplied = async () => (await rows("SELECT to_regprocedure('cognition_private.historical_lineage_fence_v1(uuid,uuid,uuid[],jsonb)') IS NOT NULL AS applied"))[0].applied;
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 / Stage 4 (migration 0288, Personal Knowledge Formation; the Product Owner's
 * integration authorization of 2026-12-23; a declared re-anchor, record section 5B.14). Two things, each by name AND by proof:
 *  (a) 0288 re-states transition_hypothesis_core_v1 with ONE counted edit: 'KNOWLEDGE_FORMATION' joins the closed p_source
 *      vocabulary, so the standing a formation move gives a Reading is audited under its own source. BODY_EXACT requires the
 *      live body to be the approved substitution with exactly that edit, read from 0288's own text; no other byte may differ.
 *      The PT409 site, its message and its count are untouched (the 23 stay 23).
 *  (b) cognition_private.apply_knowledge_formation_v1 CALLS the two canonical cores that answer a stale version with PT409
 *      (the Update Loop core and the transition core), each inside a block whose handler names PT409: a stale move is
 *      skipped whole and the rest stands. The ISR-01 erasure proof forbids a cognition_private function to NAME a function
 *      that lets a tracked SQLSTATE escape, because a name inside a predicate string could be run by the erasure's dynamic
 *      DELETE. The formation core is discharged from that scan for exactly those two names, and only while
 *      proveFormationCore holds: it executes no dynamic SQL, the two names occur in it only as calls inside a handler that
 *      names PT409 and never inside a string, it lets no tracked SQLSTATE escape, it is no trigger and no view reads it,
 *      and the only functions that name it are its two commands. Any other pair still fails, and so do these two the
 *      moment one of those facts stops being true.
 */
const FORMATION_CORE = 'cognition_private.apply_knowledge_formation_v1(uuid,uuid,jsonb,uuid[])';
const FORMATION_CORE_CALLEES = Object.freeze(['public.apply_hypothesis_evidence_update_core_v1(uuid,uuid,uuid,integer,text,text)',
  'public.transition_hypothesis_core_v1(uuid,uuid,integer,text,text)']);
const FORMATION_CORE_CALLERS = Object.freeze(['public.complete_post_response_knowledge_formation_v1', 'public.server_complete_formation_episode_v1']);
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 / Stage 5 (migration 0291; the Product Owner's baseline reconciliation
 * authorization of 2026-12-23; a declared re-anchor, Stage 5 record section 12). Two things, each by name AND by proof:
 *  (a) 0291 gives the Update Loop core ONE counted edit: while the formation writer is writing, evidence older than the 64
 *      newest Memories is admitted too. BODY_EXACT requires the live body to be the approved one with exactly that edit, read
 *      from 0291's own text. The stale-version check, its PT409 and its message are untouched.
 *  (b) server_complete_formation_episode_v3 is the episode completion the server runs from Stage 5 on: a third command that
 *      names the formation core. The list stays exact, and the command is admitted only as a definer of postgres that the
 *      server role alone may execute.
 */
const STAGE5_FORMATION_CALLER = 'public.server_complete_formation_episode_v3';
const stage5FormationApplied = async () => (await rows(`SELECT to_regprocedure('${STAGE5_FORMATION_CALLER}(uuid,integer,jsonb,jsonb)') IS NOT NULL AS applied`))[0].applied;
const FORMATION_EVIDENCE = Object.freeze({
  from: '    WHERE canonical.memory_id=candidate_memory_id\n  )\n',
  to: '    WHERE canonical.memory_id=candidate_memory_id\n  ) AND NOT cognition_private.formation_evidence_admitted_v1(p_user_id, candidate_memory_id)  -- ISR-01 (0291, 4.1b)\n',
});
const FORMATION_SOURCE = Object.freeze({
  from: "p_source NOT IN ('AUTHENTICATED_TRANSITION','SYSTEM_GENERATION_ACTIVATION')",
  to: "p_source NOT IN ('AUTHENTICATED_TRANSITION','SYSTEM_GENERATION_ACTIVATION','KNOWLEDGE_FORMATION')",
});
const knowledgeFormationApplied = async () => (await rows(`SELECT to_regprocedure('${FORMATION_CORE}') IS NOT NULL AS applied`))[0].applied;
/** The origin of a fence refusal: 0268's write fence, or (0270 applied) one of 0270's three, or (0283 applied) one of 0283's three. */
const isFenceOrigin = (origin, writer, lineage = false) => origin === FENCE_ESCAPE.origin || (writer && WRITER_PT409_NAMES.some((name) => origin.startsWith(`${name}(`)))
  || (lineage && LINEAGE_PT409_NAMES.some((name) => origin.startsWith(`${name}(`)));
const discardControlledOutcomeApplied = async () => (await rows(`SELECT EXISTS (SELECT 1 FROM pg_proc p
  WHERE p.oid = to_regprocedure('public.server_record_evidence_item_v1(uuid,jsonb)')
    AND p.prosrc LIKE '%WHEN object_not_in_prerequisite_state OR SQLSTATE ''PT409'' THEN%') AS applied`))[0].applied;

// ------------------------------------------------------------------ session helpers
/** A Data-API-shaped session inside the caller's transaction: the role PostgREST switches to, with its claims. */
async function asClient(role, uid = null, on = q) {
  await on('RESET ROLE');
  await on("SELECT set_config('request.jwt.claims', $1, true)", [uid ? JSON.stringify({ sub: uid, role }) : '']);
  if (role !== 'postgres') await on(`SET LOCAL ROLE ${role}`);
}
/** The refusal of `operation`, inside a savepoint so the caller's transaction survives it. */
async function refusal(operation) {
  await q('SAVEPOINT r');
  let error = null;
  try { await operation(); } catch (caught) { error = caught; } finally {
    await q('ROLLBACK TO SAVEPOINT r');
    await q('RELEASE SAVEPOINT r');
  }
  assert.ok(error, 'the operation was refused');
  return error;
}
const assertStale = (error, message, detail = undefined) => {
  assert.equal(error.code, 'PT409', `${message} is answered with PT409 (got ${error.code}: ${error.message})`);
  assert.equal(error.message, message, 'the semantic message is byte-identical');
  assert.equal(error.detail, detail, 'the DETAIL is the frozen one');
  assert.equal(error.hint, undefined, 'no HINT is disclosed');
};
/** Applies migration text inside the caller's transaction (its own BEGIN / COMMIT removed). */
const applyInline = (text) => {
  const inline = text.replace(/^BEGIN;$/mu, '').replace(/^COMMIT;$/mu, '');
  assert.equal(text.length - inline.length, 'BEGIN;'.length + 'COMMIT;'.length, 'exactly one BEGIN; and one COMMIT;');
  return q(inline);
};
/** A transform that must change the text, so a probe can never pass by matching nothing. */
const mutated = (text, from, to) => {
  assert.ok(text.includes(from), `the probe's anchor exists: ${from.slice(0, 60)}`);
  const out = text.replace(from, () => to);
  assert.notEqual(out, text, 'the probe changed the text');
  return out;
};
/** Requires `operation` to be refused with a message matching `pattern`. */
async function refusedWith(operation, pattern) {
  const error = await refusal(operation);
  assert.match(error.message, pattern, `refused for the right reason (got ${error.code}: ${error.message})`);
}

// ------------------------------------------------------------------ 1. catalog
async function verifyCatalog(report) {
  await report.section('BODY_EXACT each body is its defining body with exactly the approved substitution, and so is 0150', async () => {
    for (const t of TARGETS) {
      const origin = statementOf(migrationText(t.migration), t.origin);
      const [live] = await rows(`SELECT prosrc FROM pg_proc WHERE proname = $1 AND pronamespace = 'public'::regnamespace`, [t.live]);
      if (t.sites === 'CATCHER') {
        assert.equal(origin.body.split(OLD_HANDLER).length - 1, 1, `${t.live}: the defining body holds the one batch handler`);
      } else {
        assert.equal(origin.body.split("ERRCODE='40001'").length - 1, t.sites, `${t.live}: the defining body holds ${t.sites} sites`);
        assert.equal(origin.body.split('40001').length - 1, t.sites, `${t.live}: and no other 40001`);
      }
      // S8B-05 CP3 re-anchor (migration 0191): the coordinator is live as 0191's declared re-statement of this 0150 body.
      const successor = t.live === 'commit_finalized_exchange_with_full_semantic_chain_v1' && await liveCallHalvesApplied(rows);
      // CTKL-01 (0213): the batch core's declared re-statement, itself exactly this body with the one context widening.
      const widened = t.live === 'execute_post_response_hypothesis_update_batch_v1_core' && await ctklContextApplied(rows);
      let expected = successor ? liveCallHalfBody('full-coordinator-o3a') : transform(t, origin.body);
      if (widened) {
        expected = statementOf(migrationText('0213_'), t.live).body;
        assert.equal(expected, mutated(transform(t, origin.body), CTKL_SCOPE_PREDICATE, CTKL_CONTEXT_PREDICATE),
          `${t.live}: 0213 re-states the 0150 body with exactly the one context widening`);
      }
      // INTEL-SEMANTIC-REVIEW-01 WP1.1 re-anchor (migration 0253): the dossier page's counted edit re-points its one
      // status read to the ledger projection; every other byte is this approved substitution.
      const repointed = await readers0253Applied(rows);
      if (repointed) expected = reanchored0253(expected, `public.${t.live}`);
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0297 / 0301; declared): the dossier page shows a forgotten word as the mark, by exactly 0301's counted edits.
      if (await forgottenEvidence0301Applied(rows)) expected = withholding(expected, t.live);
      // RE-ANCHORED by ISR-01 Stage 4 0288 (see FORMATION_SOURCE; declared): the transition core's one counted vocabulary edit.
      const sourced = t.live === 'transition_hypothesis_core_v1' && await knowledgeFormationApplied();
      if (sourced) {
        const m0288 = migrationText('0288_');
        assert.ok(m0288.includes(`v_from text := $e$${FORMATION_SOURCE.from}$e$;`) && m0288.includes(`v_to text := $e$${FORMATION_SOURCE.to}$e$;`),
          `${t.live}: the widening is 0288's own declared edit, byte for byte`);
        assert.equal(expected.split(FORMATION_SOURCE.from).length - 1, 1, `${t.live}: the approved body states the source vocabulary exactly once`);
        expected = mutated(expected, FORMATION_SOURCE.from, FORMATION_SOURCE.to);
      }
      // RE-ANCHORED by ISR-01 Stage 5 0291 (see FORMATION_EVIDENCE; declared): the Update Loop core's one counted evidence edit.
      const admitted = t.live === 'apply_hypothesis_evidence_update_core_v1' && await stage5FormationApplied();
      if (admitted) {
        const m0291 = migrationText('0291_');
        for (const text of [FORMATION_EVIDENCE.from, FORMATION_EVIDENCE.to]) assert.ok(m0291.includes(`${text.replaceAll('\n', '\\n')}'`), `${t.live}: the edit is 0291's own declared one`);
        assert.equal(expected.split(FORMATION_EVIDENCE.from).length - 1, 1, `${t.live}: the approved body asks the primitive exactly once`);
        expected = mutated(expected, FORMATION_EVIDENCE.from, FORMATION_EVIDENCE.to);
      }
      assert.equal(live.prosrc.replace(/\r\n/gu, '\n'), expected,
        `${t.live}: the live body is the approved substitution${successor ? ' (and its declared 0191 successor)' : widened ? ' (and its declared 0213 successor)' : ''}${repointed ? ' (with its declared 0253 re-point)' : ''}${sourced ? ' (and its declared 0288 source)' : ''}`);
      if (t.sites !== 'CATCHER') assert.equal(live.prosrc.includes("ERRCODE='40001'"), false, `${t.live}: no 40001 refusal remains`);
      assert.equal(statementOf(M0150, t.live).statement, transform(t, originalStatement(t)), `${t.live}: 0150 is the defining statement, substituted`);
    }
  });
  await report.section('POSTURE owners, security mode, search_path and EXECUTE are the frozen ones', async () => {
    const entryRoles = {
      transition_hypothesis_v2: 'authenticated', apply_hypothesis_evidence_update: 'authenticated',
      grant_shared_world_standing_context_v1: 'authenticated', revoke_shared_world_standing_context_v1: 'authenticated',
      pause_matching_participation_v1: 'authenticated', turn_off_matching_participation_v1: 'authenticated',
      revoke_matching_context_v1: 'authenticated', revoke_pre_match_disclosure_authority_v1: 'authenticated',
      rotate_own_sealed_shared_id_v1: 'authenticated', background_apply_hypothesis_evidence_update_v1: 'service_role',
      get_conversation_thread_identity_dossier_page_v1: 'service_role', commit_finalized_exchange_with_full_semantic_chain_v1: 'service_role',
    };
    for (const t of TARGETS) {
      const [p] = await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef, p.proconfig::text AS config
                                FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                               WHERE n.nspname = 'public' AND p.proname = $1`, [t.live]);
      assert.equal(p.owner, 'postgres', `${t.live} is postgres-owned`);
      assert.equal(p.prosecdef, t.secdef, `${t.live} keeps its security mode`);
      assert.equal(p.config, '{"search_path=\\"\\""}', `${t.live} keeps search_path=''`);
      assert.equal(await executes('anon', t.live), false, `anon cannot execute ${t.live}`);
    }
    for (const core of ['transition_hypothesis_core_v1', 'apply_hypothesis_evidence_update_core_v1',
      'execute_post_response_hypothesis_update_batch_v1_core', 'rotate_shared_world_invite_credential_v1']) {
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal(await executes(role, core), false, `${role} cannot execute the core ${core}`);
    }
    // RE-ANCHORED by CTKL-01 Addendum D (0222): service_role executes the v2 coordinators; v1 is executable by no role.
    if (await exactInputRevalidationApplied(rows)) {
      delete entryRoles[RETIRED_V1_NAMES[1]];
      for (const name of V2_NAMES) entryRoles[name] = 'service_role';
      for (const name of RETIRED_V1_NAMES) {
        for (const role of ['anon', 'authenticated', 'service_role']) assert.equal(await executes(role, name), false, `${role} cannot execute the retired ${name}`);
      }
    }
    for (const [entry, role] of Object.entries(entryRoles)) {
      assert.equal(await executes(role, entry), true, `${role} still executes ${entry}`);
      assert.equal(await executes('anon', entry), false, `anon cannot execute ${entry}`);
      if (role === 'service_role') assert.equal(await executes('authenticated', entry), false, `authenticated cannot execute ${entry}`);
    }
  });
  await report.section('PT409_CENSUS PT409 is raised by exactly the eleven and the two 0135 AI-usage conflicts', async () => {
    const analysis = await analyse();
    const raisers = [...new Set(raiseCensus(analysis).filter((r) => r.code === 'PT409').map((r) => r.signature.slice(0, r.signature.indexOf('('))))].sort();
    const [{ shared }] = await rows("SELECT to_regprocedure('public.begin_ai_provider_call_v2(uuid, uuid, uuid, uuid, text, text, text, text, text)') IS NOT NULL AS shared");
    const [{ settleV3 }] = await rows("SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'settle_ai_provider_call_v3' AND pronamespace = 'public'::regnamespace) AS \"settleV3\"");
    const prior = PRIOR_PT409.filter((name) => shared || name !== 'public.begin_ai_provider_call_v2').filter((name) => settleV3 || name !== 'public.settle_ai_provider_call_v3');
    const [{ voice }] = await rows("SELECT to_regclass('voice_private.reply_speech_segments') IS NOT NULL AS voice");
    const [{ fast }] = await rows("SELECT to_regclass('voice_private.live_reply_streams') IS NOT NULL AS fast");
    const [{ liveCall }] = await rows("SELECT to_regclass('public.conversation_call_turns') IS NOT NULL AS \"liveCall\"");
    const halves = await liveCallHalvesApplied(rows);
    const revalidation = await exactInputRevalidationApplied(rows);
    const fence = await discardControlledOutcomeApplied();
    const writer = await interpretationWriterApplied();
    const lineage = await stewardshipLineageApplied(); // RE-ANCHORED by ISR-01 0283 (see LINEAGE_PT409; declared)
    const expected = [...prior, ...(voice ? [VOICE_PT409.name] : []), ...(fast ? FAST_VOICE_PT409 : []), ...(liveCall ? LIVE_CALL_PT409 : []),
      ...(halves ? [HALF_PT409.name] : []), ...(revalidation ? V2_PT409.names : []), ...(fence ? [FENCE_PT409.name] : []), ...(writer ? WRITER_PT409_NAMES : []),
      ...(lineage ? LINEAGE_PT409_NAMES : []),
      ...TARGETS.filter((t) => t.sites !== 'CATCHER').map((t) => `public.${t.live}`)].sort();
    assert.deepEqual(raisers, expected);
    const voiceSites = raiseCensus(analysis).filter((r) => r.code === 'PT409' && r.signature.startsWith(`${VOICE_PT409.name}(`));
    assert.deepEqual(voiceSites.map((r) => r.message), voice ? [VOICE_PT409.message] : [], '0187: exactly one identity-conflict site');
    for (const name of FAST_VOICE_PT409) {
      const sites = raiseCensus(analysis).filter((r) => r.code === 'PT409' && r.signature.startsWith(`${name}(`));
      assert.deepEqual(sites.map((r) => r.message), fast ? [VOICE_PT409.message] : [], `0188: exactly one identity-conflict site in ${name}`);
    }
    for (const name of LIVE_CALL_PT409) {
      const sites = raiseCensus(analysis).filter((r) => r.code === 'PT409' && r.signature.startsWith(`${name}(`));
      assert.deepEqual(sites.map((r) => r.message), liveCall ? [VOICE_PT409.message] : [], `0190: exactly one identity-conflict site in ${name}`);
    }
    const halfSites = raiseCensus(analysis).filter((r) => r.code === 'PT409' && r.signature.startsWith(`${HALF_PT409.name}(`));
    assert.deepEqual(halfSites.map((r) => r.message).sort(), halves ? HALF_PT409.messages : [], '0191: exactly the two stale-token sites of the half coordinator');
    for (const name of V2_PT409.names) {
      const sites = raiseCensus(analysis).filter((r) => r.code === 'PT409' && r.signature.startsWith(`${name}(`));
      assert.deepEqual(sites.map((r) => r.message).sort(), revalidation ? V2_PT409.messages : [], `0222: exactly the two stale-token sites of ${name}`);
    }
    const fenceSites = raiseCensus(analysis).filter((r) => r.code === 'PT409' && r.signature.startsWith(`${FENCE_PT409.name}(`));
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (migration 0271, 2026-12-17; a declared re-anchor): 0271 adds ONE
    // site of the SAME controlled refusal to the same fence (a marked interpretation write of a person who is not ACTIVE:
    // DISCARD_INTERPRETATION_NOT_ACTIVE). Still the fence's one message, still counted apart; the 23 stay 23.
    const fence0271 = (await rows("SELECT to_regclass('cognition_private.reconciliation_items') IS NOT NULL AS applied"))[0].applied;
    assert.deepEqual(fenceSites.map((r) => r.message), fence ? Array.from({ length: fence0271 ? 3 : 2 }, () => FENCE_PT409.message) : [],
      '0268: exactly the two fence sites (three once 0271 is applied)');
    for (const [name, sites] of Object.entries(WRITER_PT409.sites)) {
      const found = raiseCensus(analysis).filter((r) => r.code === 'PT409' && r.signature.startsWith(`${name}(`));
      assert.deepEqual(found.map((r) => r.message), writer ? Array.from({ length: sites }, () => FENCE_PT409.message) : [], `0270: exactly the fence refusal in ${name}`);
    }
    for (const [name, sites] of Object.entries(LINEAGE_PT409.sites)) {
      const found = raiseCensus(analysis).filter((r) => r.code === 'PT409' && r.signature.startsWith(`${name}(`));
      assert.deepEqual(found.map((r) => r.message), lineage ? Array.from({ length: sites }, () => FENCE_PT409.message) : [], `0283: exactly the fence refusal in ${name}`);
    }
    const ledgerOrVoice = [...PRIOR_PT409, VOICE_PT409.name, ...FAST_VOICE_PT409, ...LIVE_CALL_PT409, HALF_PT409.name, ...V2_PT409.names, FENCE_PT409.name, ...WRITER_PT409_NAMES,
      ...LINEAGE_PT409_NAMES];
    assert.equal(raiseCensus(analysis).filter((r) => r.code === 'PT409' && !ledgerOrVoice.some((p) => r.signature.startsWith(`${p}(`))).length, 23, '23 stale-state sites');
  });
}
const executes = async (role, name) => (await rows(`SELECT bool_or(has_function_privilege($1, p.oid, 'EXECUTE')) AS x
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = $2`, [role, name]))[0].x;

// ------------------------------------------------------------------ 2. the migration's own self-check
async function verifySelfCheck(report) {
  const restore = async () => { for (const t of TARGETS) await q(originalStatement(t)); };
  const transition = TARGETS.find((t) => t.live === 'transition_hypothesis_core_v1');
  await q('BEGIN');
  try {
    const probe = async (name, body) => {
      await report.section(name, async () => {
        await q('SAVEPOINT probe');
        try { await body(); } finally { await q('ROLLBACK TO SAVEPOINT probe'); await q('RELEASE SAVEPOINT probe'); }
      });
    };
    await probe('SELF_CHECK p0 over the restored 0149 bodies the honest 0150 applies and lands exactly the approved bodies', async () => {
      await restore();
      const [{ prosrc }] = await rows(`SELECT prosrc FROM pg_proc WHERE proname = 'transition_hypothesis_core_v1'`);
      assert.equal(prosrc.split("ERRCODE='40001'").length - 1, 2, 'the restoration really is the pre-0150 body');
      await applyInline(M0150);
      for (const t of TARGETS) {
        const [live] = await rows(`SELECT prosrc FROM pg_proc WHERE proname = $1 AND pronamespace = 'public'::regnamespace`, [t.live]);
        assert.equal(live.prosrc, transform(t, statementOf(migrationText(t.migration), t.origin).body), `${t.live} lands exactly`);
      }
    });
    await probe('SELF_CHECK p1 a body that changes anything beyond the SQLSTATE is refused', async () => {
      await restore();
      await refusedWith(() => applyInline(mutated(M0150, "RAISE EXCEPTION 'MATCHING_STALE_STATE' USING ERRCODE='PT409'; END IF;",
        "RAISE EXCEPTION 'MATCHING_STALE_STATE ' USING ERRCODE='PT409'; END IF;")), /PROD_RETRY_01_0150_SELF_CHECK: the body of/u);
    });
    await probe('SELF_CHECK p2 a grant hidden in the migration is refused', async () => {
      await restore();
      await refusedWith(() => applyInline(mutated(M0150, '-- 4. Terminal self-check, from the catalog.',
        'GRANT EXECUTE ON FUNCTION public.transition_hypothesis_core_v1(uuid,uuid,integer,text,text) TO authenticated;\n-- 4. Terminal self-check, from the catalog.')),
      /PROD_RETRY_01_0150_SELF_CHECK: the posture of public\.transition_hypothesis_core_v1/u);
    });
    await probe('SELF_CHECK p3 a change to any other application function is refused', async () => {
      await restore();
      await refusedWith(() => applyInline(mutated(M0150, '-- 4. Terminal self-check, from the catalog.',
        "COMMENT ON FUNCTION public.ensure_public_identity_v1(uuid,uuid,text,text) IS 'probe';\n-- 4. Terminal self-check, from the catalog.")),
      /outside the approved twelve changed/u);
    });
    await probe('SELF_CHECK p4 a lost SECURITY DEFINER is refused', async () => {
      await restore();
      const statement = transform(transition, originalStatement(transition));
      await refusedWith(() => applyInline(mutated(M0150, statement, statement.replace('LANGUAGE plpgsql SECURITY DEFINER', 'LANGUAGE plpgsql'))),
        /PROD_RETRY_01_0150_SELF_CHECK: the posture of public\.transition_hypothesis_core_v1/u);
    });
    await probe('SELF_CHECK p5 re-applying 0150 to a migrated database is refused before anything changes', async () => {
      await refusedWith(() => applyInline(M0150), /PROD_RETRY_01_0150_PRECONDITION: .* already mentions PT409/u);
    });
    await probe('SELF_CHECK p6 a drifted pre-0150 body (one site missing) is refused before anything changes', async () => {
      await restore();
      const pause = TARGETS.find((t) => t.live === 'pause_matching_participation_v1');
      await q(mutated(originalStatement(pause), "ERRCODE='40001'", "ERRCODE='40002'"));
      await refusedWith(() => applyInline(M0150), /PROD_RETRY_01_0150_PRECONDITION: public\.pause_matching_participation_v1\(uuid,uuid\) holds 1 stale-state sites, expected 2/u);
    });
  } finally {
    await q('ROLLBACK');
  }
}

// ------------------------------------------------------------------ 3. the guard
const analyse = () => analyseRetryHazard((text, values) => rows(text, values));
const fnOf = (analysis, signature) => {
  const f = analysis.fns.find((x) => x.signature === signature);
  assert.ok(f, `${signature} exists`);
  return f;
};
/** The tokens of a function as one normalized string (literals quoted), for exact structural proofs. */
const codeOf = (tokens) => tokens.map((t) => (t.t === 'str' ? `'${t.v}'` : t.v)).join(' ');

/** DYNAMIC_SQL: the one EXECUTE reads an ordinary table named by a literal at every call site; it can reach no function. */
function proveDynamicSql(analysis) {
  const f = fnOf(analysis, 'public.historical_event_identity_conflict_v1(text,uuid,jsonb)');
  const at = f.tokens.flatMap((t, i) => (isWord(t, 'EXECUTE') ? [i] : []));
  assert.equal(at.length, 1, 'exactly one EXECUTE');
  const [format, open, template] = f.tokens.slice(at[0] + 1, at[0] + 4);
  assert.ok(isWord(format, 'FORMAT') && open.v === '(' && template.t === 'str', 'EXECUTE format(<literal template>, ...)');
  assert.match(template.v, /^SELECT to_jsonb\(t\) - 'created_at' FROM public\.%I t WHERE t\.event_id = \$1$/u, 'a single read-only SELECT of one relation');
  const callers = analysis.fns.filter((x) => x.calls.some((c) => c.callee === f.oid));
  assert.ok(callers.length > 0, 'it is called');
  return Promise.all(callers.flatMap((caller) => caller.tokens.flatMap((t, i) => (
    t.t === 'word' && t.v === 'historical_event_identity_conflict_v1' && caller.tokens[i + 1]?.v === '(' ? [caller.tokens[i + 2]] : []))
    .map(async (arg) => {
      assert.equal(arg.t, 'str', `${caller.signature} names the relation with a literal`);
      const [{ kind }] = await rows("SELECT (SELECT relkind FROM pg_class WHERE oid = to_regclass('public.' || quote_ident($1)))::text AS kind", [arg.v]);
      assert.equal(kind, 'r', `${arg.v} is an ordinary table: a SELECT of it calls no function`);
    })));
}

/** RACE_CONVERGING, structurally: the ONE 40001 answers only the per-user unique key, behind a locked lookup that returns. */
function proveRaceConvergingStructure(analysis) {
  const f = fnOf(analysis, 'public.ensure_public_identity_v1(uuid,uuid,text,text)');
  const tracked = f.raises.filter((r) => ['40001', '40P01', 'PT409'].includes(r.code));
  assert.equal(tracked.length, 1, 'exactly one tracked raise');
  assert.equal(tracked[0].message, 'PUBLIC_EXPERIENCE_STALE');
  const frame = f.blocks.frames.find((fr) => fr.clauses.some((c) => tracked[0].at > c.start && tracked[0].at < c.end));
  const clause = frame.clauses.find((c) => tracked[0].at > c.start && tracked[0].at < c.end);
  assert.deepEqual(clause.conditions, ['unique_violation'], 'the raise answers a unique violation only');
  assert.match(codeOf(f.tokens.slice(clause.start, tracked[0].at)), /IF conflict = 'public_identities_user_key' THEN$/u,
    'and only the per-user key of public_identities');
  assert.match(codeOf(f.tokens.slice(frame.start, frame.exceptionAt)), /^BEGIN INSERT INTO public \. public_identities /u,
    'the protected statement is the one identity insert');
  assert.match(codeOf(f.tokens.slice(0, frame.start)),
    /SELECT \* INTO existing FROM public \. public_identities i WHERE i \. user_id = u FOR UPDATE ; .*IF FOUND THEN .*RETURN ; END IF ;$/u,
    'a re-run first finds the winner\'s committed identity, under lock, and returns');
}

/** REPLAY_GUARDED, structurally: the unprotected call is the committed-command branch, and the core answers it first. */
function proveReplayGuardedStructure(analysis) {
  const caller = fnOf(analysis, 'public_authoring_private.commit_own_public_experience_ready_v1(uuid,uuid)');
  const core = fnOf(analysis, 'public.commit_public_experience_ready_for_review_v1(uuid,uuid,uuid)');
  const sites = caller.calls.filter((c) => c.callee === core.oid);
  assert.equal(sites.length, 2, 'the wrapper calls the core twice');
  const unprotected = sites.filter((c) => caller.blocks.protectors(c.at).length === 0);
  assert.equal(unprotected.length, 1, 'exactly one call is outside the classifying handler');
  const before = codeOf(caller.tokens.slice(0, unprotected[0].at));
  const branch = /IF EXISTS \( SELECT 1 FROM public \. public_experience_review_ready_commands c WHERE c \. id = p_command_id \) THEN SELECT d \. outcome , d \. current_lifecycle INTO r FROM$/u;
  assert.match(before, branch, 'it is the branch taken only when this exact command is already committed');
  assert.match(codeOf(caller.tokens.slice(unprotected[0].at, unprotected[0].at + 6)), /^public \. commit_public_experience_ready_for_review_v1 \( p_command_id ,/u,
    'and it passes that same command id');
  const firstRaise = Math.min(...core.raises.filter((r) => r.code === '40001').map((r) => r.at));
  assert.match(codeOf(core.tokens.slice(0, firstRaise)),
    /SELECT \* INTO committed FROM public \. public_experience_review_ready_commands c WHERE c \. id = p_command_id ; IF FOUND THEN IF committed \. request_ref <> request THEN RAISE EXCEPTION 'PUBLIC_EXPERIENCE_COMMAND_ID_CONFLICT' USING ERRCODE = '23505' ; END IF ; .*RETURN ; END IF ;/u,
    'the core answers a committed command (ALREADY_COMMITTED or 23505) before any stale comparison');
  const deleters = analysis.fns.filter((x) => /DELETE FROM public \. public_experience_review_ready_commands/u.test(codeOf(x.tokens)));
  // RE-ANCHORED by S8B-07 CP2-B REPLAY-DIST-01 (0208 M-4, Product Owner Q-4 / N-3-B), declared: the ONE exception is the
  // governed account erasure of the person's own Replay bridge rows - after it nobody exists to retry the command. It
  // deletes only the commands of the experiences the bridge itself drafted for that person, and nothing else does.
  const ERASURE = 'account_erasure_private.erase_replay_distribution_v1(uuid,uuid)';
  const erasureApplied = analysis.fns.some((x) => x.signature === ERASURE);
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-5, 0254, 2026-12-15; a declared re-anchor): the
  // second governed erasure of the SAME bridge rows is a conversation's deletion (REPLAY-DIST-01 §10): it erases the commands
  // of exactly the experiences the bridge drafted for that Replay, passed in by the erasure (`experience_id = ANY`), and
  // nothing else. Any other remover still fails.
  const BRIDGE = 'cognition_private.erase_replay_public_bridge_v1(uuid,uuid[],uuid)';
  const bridgeApplied = analysis.fns.some((x) => x.signature === BRIDGE);
  if (bridgeApplied) {
    assert.match(codeOf(analysis.fns.find((x) => x.signature === BRIDGE).tokens),
      /DELETE FROM public \. public_experience_review_ready_commands x WHERE x \. experience_id = ANY \( p_experiences \) ;/u,
      'the bridge erasure removes only the commands of the experiences it was given');
  }
  assert.deepEqual(deleters.map((x) => x.signature).sort(),
    [...(erasureApplied ? [ERASURE] : []), ...(bridgeApplied ? [BRIDGE] : [])].sort(), 'no function removes a committed command');
  if (erasureApplied) {
    const erasure = codeOf(deleters.find((x) => x.signature === ERASURE).tokens);
    assert.match(erasure, /v_experiences := account_erasure_private \. replay_bridge_experiences_v1 \( p_user \) ;/u,
      'the erasure removes only the experiences the Replay bridge drafted for the erased person');
    assert.match(erasure, /DELETE FROM public \. public_experience_review_ready_commands x WHERE x \. experience_id = ANY \( v_experiences \) ;/u,
      'and only their own ready commands');
  }
}

// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migration 0237, the governed cognition erasure, contract §4.5, and the
// counted CREATE OR REPLACE edits of 0238 / 0239 / 0240 / 0242 / 0243 / 0246 / 0247 / 0248 / 0249 / 0252 / 0253, 2026-12-15;
// a declared re-anchor). The erasure walks the foreign keys of the relations it erases, so three of its helpers delete by
// EXECUTE, which hides their statements from the guard (DYNAMIC_SQL). They are discharged by NAME and by PROOF, never by name
// alone (proveIsr01ErasureDynamicSql): every EXECUTE of each is `EXECUTE format(<literal template>, ...)` whose template is
// exactly one of the declared read-or-delete shapes below (each counted), and a statement of those shapes can reach only the
// relations' triggers and the predicates' table reads - so, live: no trigger function of the database lets a 40001 / 40P01 /
// PT409 escape, no cognition_private function names (even inside a string) a function that lets one escape, no view does,
// and the three helpers let none escape themselves. The relation (%s) is a regclass or a literal list; every value is %L.
const ISR01_ERASURE_DYNAMIC_SQL = Object.freeze({
  'cognition_private.erase_where_v1(regclass,text,integer)': ['SELECT EXISTS (SELECT 1 FROM %s WHERE %s)', 'DELETE FROM %s WHERE %s'],
  'cognition_private.erase_module_rows_v1(regclass,text,integer)': ['SELECT EXISTS (SELECT 1 FROM %s WHERE %s)', 'DELETE FROM %s WHERE %s'],
  'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)': ['DELETE FROM voice_private.call_attention_events WHERE thread_ref IN %s',
    'DELETE FROM shared_knowledge_private.uses WHERE memory_id IN %s', 'DELETE FROM %s WHERE call_id IN %s'],
});
const isr01ErasureDynamic = (x) => x.kind === 'DYNAMIC_SQL' && Object.hasOwn(ISR01_ERASURE_DYNAMIC_SQL, x.signature);
/** R3 WP4-B (0330; declared): its two steps for an understanding inside a fuller one, held to the same proof. Nothing but the core names them. */
const ABSORB_HELPERS = Object.freeze(['cognition_private.absorb_reading_v1(uuid,uuid,uuid)', 'cognition_private.return_absorbed_readings_v1(uuid,uuid)']);
const ABSORB_CALLEES = Object.freeze([FORMATION_CORE_CALLEES.find((c) => c.includes('transition_hypothesis_core_v1'))]);
const absorbHelpers = (analysis) => ABSORB_HELPERS.filter((signature) => analysis.fns.some((f) => f.signature === signature));
function proveProtectedCalls(analysis, holder, callees) {
  const f = fnOf(analysis, holder);
  assert.ok(!f.tokens.some((t) => isWord(t, 'EXECUTE')), `${holder} executes no dynamic SQL`);
  assert.ok(!analysis.findings.some((x) => x.signature === holder), `${holder} raises no finding of the analysis`);
  for (const signature of callees) {
    const callee = fnOf(analysis, signature);
    const sites = f.calls.filter((c) => c.callee === callee.oid && !c.trigger);
    assert.ok(sites.length > 0, `${holder} calls ${callee.name}`);
    for (const site of sites) {
      const [innermost] = f.blocks.protectors(site.at);
      assert.ok(innermost && innermost.clauses.some((c) => c.conditions.includes('PT409')), `${holder}: every call of ${callee.name} is inside a block whose handler names PT409`);
    }
    assert.equal(f.tokens.filter((t) => t.t === 'word' && t.v.toLowerCase() === callee.name).length, sites.length, `${holder} names ${callee.name} only where it calls it`);
    assert.ok(!f.tokens.some((t) => t.t === 'str' && t.v.toLowerCase().includes(callee.name)), `${holder} never names ${callee.name} inside a string`);
  }
}
/** The structural proof behind FORMATION_CORE's discharge (0288): see the constant. Its own escape is asserted by verifyGuard, last. */
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 Stage 6B (0308; declared): the same command took one argument more. Whichever stands is held to the same posture.
let REFLECTION_CALLER = 'public.server_complete_reflection_v1(uuid,integer,jsonb,jsonb,jsonb,jsonb,jsonb)';
const REFLECTION_CALLER_0308 = 'public.server_complete_reflection_v1(uuid,integer,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb)';
const bareCaller = (signature) => signature.slice(0, signature.indexOf('('));
async function proveFormationCore(analysis) {
  proveProtectedCalls(analysis, FORMATION_CORE, FORMATION_CORE_CALLEES);
  for (const helper of absorbHelpers(analysis)) {
    proveProtectedCalls(analysis, helper, ABSORB_CALLEES);
    const name = helper.slice(helper.indexOf('.') + 1, helper.indexOf('('));
    assert.deepEqual((await rows("SELECT p.oid::regprocedure::text AS f FROM pg_proc p WHERE p.prosrc ~* ('\\m' || $1 || '\\M')", [name])).map((r) => r.f), [FORMATION_CORE], `${helper}: only the formation core names it`);
  }
  const namers = (await rows(`SELECT n.nspname || '.' || p.proname AS f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                               WHERE p.prosrc ~* '\\mapply_knowledge_formation_v1\\M' AND p.oid <> $1::regprocedure ORDER BY 1`, [FORMATION_CORE])).map((r) => r.f);
  const stage5 = await stage5FormationApplied();
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0299; declared): Reflect's completion is the fourth command, held to exactly the same posture.
  if ((await rows(`SELECT to_regprocedure('${REFLECTION_CALLER_0308}') IS NOT NULL AS ok`))[0].ok) REFLECTION_CALLER = REFLECTION_CALLER_0308;
  const [{ reflects }] = await rows(`SELECT to_regprocedure('${REFLECTION_CALLER}') IS NOT NULL AS reflects`);
  for (const caller of [...(stage5 ? [`${STAGE5_FORMATION_CALLER}(uuid,integer,jsonb,jsonb)`] : []), ...(reflects ? [REFLECTION_CALLER] : [])]) {
    const [{ definer, owner, config, holders }] = await rows(`SELECT p.prosecdef AS definer, pg_get_userbyid(p.proowner) AS owner, p.proconfig AS config,
        (SELECT array_agg((CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee)::text END) ORDER BY 1)
           FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.privilege_type = 'EXECUTE') AS holders
      FROM pg_proc p WHERE p.oid = $1::regprocedure`, [caller]);
    assert.deepEqual([definer, owner, config, holders], [true, 'postgres', ['search_path=""'], ['postgres', 'service_role']],
      `${caller}: a definer of postgres, search_path pinned, executable by the server role and nobody else`);
  }
  assert.deepEqual(namers, [...FORMATION_CORE_CALLERS, ...(reflects ? [bareCaller(REFLECTION_CALLER)] : []), ...(stage5 ? [STAGE5_FORMATION_CALLER] : [])].sort(), 'only its two commands (and 0291\'s third, 0299\'s fourth) name the formation core: no erasure helper, no predicate builder, nothing else');
  const [{ triggers, views }] = await rows(`SELECT (SELECT count(*)::int FROM pg_trigger t WHERE t.tgfoid = $1::regprocedure) AS triggers,
    (SELECT count(*)::int FROM pg_class c WHERE c.relkind IN ('v', 'm') AND pg_get_viewdef(c.oid) ~* '\\mapply_knowledge_formation_v1\\M') AS views`, [FORMATION_CORE]);
  assert.deepEqual([triggers, views], [0, 0], `${FORMATION_CORE} is no trigger and no view reads it`);
}
async function proveIsr01ErasureDynamicSql(analysis) {
  const present = Object.keys(ISR01_ERASURE_DYNAMIC_SQL).filter((signature) => analysis.fns.some((f) => f.signature === signature));
  if (present.length === 0) return;
  assert.deepEqual(present, Object.keys(ISR01_ERASURE_DYNAMIC_SQL), 'the ISR-01 erasure helpers are applied together');
  // RE-ANCHORED by ISR-01 0268 (see FENCE_PT409; a declared re-anchor): the fence's own terminal refusal - exactly that code,
  // message and origin - stays outside this proof of retry hazards, as it did before 0268 when it was untracked 55000.
  // Every other tracked escape (40001, 40P01, any other PT409) is checked exactly as before.
  const fence = await discardControlledOutcomeApplied();
  // RE-ANCHORED by ISR-01 0270 (see WRITER_PT409; declared): the same refusal from 0270's statement fence, set apart the same way.
  const writer = await interpretationWriterApplied();
  const lineage = await stewardshipLineageApplied(); // RE-ANCHORED by ISR-01 0283 (see LINEAGE_PT409; declared): 0283's fences, set apart the same way.
  const isFenceRefusal = (e) => fence && e.code === FENCE_ESCAPE.code && e.message === FENCE_ESCAPE.message && isFenceOrigin(e.origin, writer, lineage);
  const hazards = (oid) => [...(analysis.escapes.get(oid)?.values() ?? [])].filter((e) => !isFenceRefusal(e));
  for (const signature of present) {
    const f = fnOf(analysis, signature);
    const at = f.tokens.flatMap((t, i) => (isWord(t, 'EXECUTE') && !['ON', 'GRANT', 'REVOKE', 'FUNCTION', 'PROCEDURE'].some((w) => isWord(f.tokens[i - 1], w)) ? [i] : []));
    const templates = at.map((i) => {
      const [format, open, template] = f.tokens.slice(i + 1, i + 4);
      assert.ok(isWord(format, 'FORMAT') && open.v === '(' && template.t === 'str', `${signature}: EXECUTE format(<literal template>, ...)`);
      assert.match(template.v, /^(?:SELECT EXISTS \(SELECT 1 FROM %s WHERE %s\)|DELETE FROM [\w.%]+ WHERE [\w ]*%s)$/u, `${signature}: a read or a delete, naming no function`);
      return template.v;
    });
    assert.deepEqual(templates, ISR01_ERASURE_DYNAMIC_SQL[signature], `${signature}: exactly its declared dynamic statements`);
    assert.deepEqual(hazards(f.oid), [], `${signature} lets no tracked SQLSTATE escape`);
  }
  const escaping = analysis.fns.filter((f) => hazards(f.oid).length > 0);
  const names = (text) => escaping.filter((r) => new RegExp(`\\b${r.name}\\b`, 'iu').test(text)).map((r) => r.signature);
  const triggers = await rows("SELECT DISTINCT t.tgfoid::int AS fn FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled <> 'D'");
  assert.deepEqual(triggers.filter(({ fn }) => hazards(fn).length > 0).map(({ fn }) => analysis.byOid.get(fn)?.signature ?? fn), [],
    'no trigger function a dynamic DELETE can reach lets a 40001 / 40P01 / PT409 escape');
  // RE-ANCHORED by ISR-01 Stage 4 0288 (see FORMATION_CORE; declared): the formation core's two protected calls are the one
  // discharged pair set, by proof; the list below stays exact - every other pair fails, and a missing proof fails.
  const formation = await knowledgeFormationApplied();
  if (formation) await proveFormationCore(analysis);
  const discharged = formation ? [...FORMATION_CORE_CALLEES.map((callee) => `${FORMATION_CORE} -> ${callee}`), ...absorbHelpers(analysis).flatMap((helper) => [`${FORMATION_CORE} -> ${helper}`, ...ABSORB_CALLEES.map((callee) => `${helper} -> ${callee}`)])] : [];
  assert.deepEqual(analysis.fns.filter((f) => f.schema === 'cognition_private').flatMap((f) => names(f.prosrc).map((r) => `${f.signature} -> ${r}`))
    .filter((pair) => !discharged.includes(pair)), [],
  'no cognition_private function names (even in a predicate string) a function that lets a tracked SQLSTATE escape');
  const views = await rows(`SELECT c.oid::regclass::text AS v, pg_get_viewdef(c.oid) AS d FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                             WHERE c.relkind IN ('v', 'm') AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'`);
  assert.deepEqual(views.flatMap(({ v, d }) => names(d).map((r) => `${v} -> ${r}`)), [], 'no view a predicate could read calls such a function');
  return hazards;
}

/** The canonical guard check: every claim of the C1 classification, from the live catalog. */
async function verifyGuard(analysis = null) {
  const a = analysis ?? await analyse();
  const entries = new Map(entryPoints(a).map((e) => [e.name, e]));
  const erasureHazards = await proveIsr01ErasureDynamicSql(a);
  const findings = a.findings.filter((x) => !(x.kind === 'DYNAMIC_SQL' && x.signature === 'public.historical_event_identity_conflict_v1(text,uuid,jsonb)'))
    .filter((x) => !isr01ErasureDynamic(x));
  // RE-ANCHORED by ISR-01 0268 (see FENCE_PT409; a declared re-anchor): account erasure's handler names
  // serialization_failure and not PT409, over a call that can now meet the fence's PT409. Its WHEN OTHERS branch catches
  // that refusal and records the INTEGRITY outcome, as it did when the refusal was 55000 (only the recorded SQLSTATE text
  // changes): nothing is silently turned into a failed transaction. Discharged for exactly that message, with the
  // handler proved from the live body.
  const fence = await discardControlledOutcomeApplied();
  const writer = await interpretationWriterApplied(); // RE-ANCHORED by ISR-01 0270 (see WRITER_PT409; declared)
  const lineage = await stewardshipLineageApplied(); // RE-ANCHORED by ISR-01 0283 (see LINEAGE_PT409; declared)
  const ACCOUNT_ERASURE = 'account_erasure_private.erase_account_v1(uuid)';
  const isFenceTrap = (x) => fence && x.kind === 'CATCH_TRAP' && x.signature === ACCOUNT_ERASURE && x.message === FENCE_PT409.message;
  if (a.findings.some(isFenceTrap)) {
    const [{ def }] = await rows(`SELECT pg_get_functiondef('${ACCOUNT_ERASURE}'::regprocedure) AS def`);
    assert.match(def.replace(/\s+/gu, ' '), / WHEN OTHERS THEN IF SQLERRM = 'ACCOUNT_ERASURE_PERSONAL_REFUSED' THEN v_outcome := 'RETRY'; v_reason := 'UNEXPLAINED_REFERENCE'; ELSE v_outcome := 'INTEGRITY'; v_failure := SQLSTATE; END IF; END;/u,
      `${ACCOUNT_ERASURE}: WHEN OTHERS records the fence's refusal as INTEGRITY`);
  }
  const undischarged = findings.filter((x) => !isFenceTrap(x));
  assert.deepEqual(undischarged, [], `every finding of the analysis is discharged: ${JSON.stringify(undischarged)}`);
  // RE-ANCHORED by CTKL-01 Addendum D (0222): the FINAL coordinator's Data API entry point is v2 once 0222 is applied (v1 is
  // executable by no role, so it is no entry point); v2 answers exactly v1's two stale refusals with PT409.
  const deterministic = entries.has(V2_NAMES[1])
    ? Object.fromEntries(Object.entries(DETERMINISTIC).map(([name, messages]) => [name === RETIRED_V1_NAMES[1] ? V2_NAMES[1] : name, messages]))
    : DETERMINISTIC;
  for (const [name, messages] of Object.entries(deterministic)) {
    const e = entries.get(name);
    assert.ok(e, `${name} is a Data API entry point`);
    assert.deepEqual(e.retryable, [], `${name} lets no 40001 / 40P01 escape`);
    // RE-ANCHORED by ISR-01 0268: an entry point that writes knowledge may also answer the fence's own terminal refusal
    // (the purpose of 0268: HTTP 409, not 500); it is not a stale refusal and is set apart by its exact message and origin.
    const stale = e.stale.filter((s) => !(fence && s.message === FENCE_ESCAPE.message && isFenceOrigin(s.origin, writer, lineage)));
    assert.deepEqual([...new Set(stale.map((s) => s.message))].sort(), [...messages].sort(), `${name} answers exactly its stale refusal with PT409`);
  }
  const retained = [...entries.values()].filter((e) => e.retryable.length > 0);
  assert.deepEqual(retained.map((e) => e.name).sort(), Object.keys(RETAINED).sort(), 'only the three classified entry points still let a 40001 escape');
  for (const e of retained) {
    assert.deepEqual(e.retryable.map((x) => `${x.code}|${x.message}|${x.origin}`), [RETAINED[e.name][0]], `${e.name} lets exactly its classified raise escape`);
  }
  const absorbed = [...entries.values()].filter((e) => e.reachesRetryableRaise && e.retryable.length === 0 && !(e.name in deterministic));
  const writerV2 = entries.has('complete_shared_semantic_place_v2');
  const recovered = entries.has('open_my_replay_selection_v1');
  const expectedAbsorbed = ABSORBED.filter((name) => name !== (writerV2 ? 'complete_shared_semantic_place_v1' : 'complete_shared_semantic_place_v2'))
    .filter((name) => name !== 'complete_shared_world_andeel_reply_v2' || entries.has(name))
    .filter((name) => !['prepare_my_replay_video_package_v1', 'publish_my_replay_video_v1', 'open_my_replay_selection_v1', 'open_my_replay_selection_v2'].includes(name) || entries.has(name))
    .filter((name) => !(recovered && RETIRED_REPLAY_STEPS.includes(name)));
  if (recovered) for (const name of RETIRED_REPLAY_STEPS) assert.ok(!entries.has(name), `${name} is retired (0209 section 7b): no Data API entry point`);
  assert.deepEqual(absorbed.map((e) => e.name).sort(), [...expectedAbsorbed].sort(), 'every other entry point that reaches a 40001 absorbs it');
  for (const e of absorbed) assert.ok(e.absorbed.length > 0, `${e.name} names its handler`);
  assert.deepEqual(raiseCensus(a).filter((r) => r.code === '40P01'), [], 'nothing raises 40P01');
  // ISR-01 Stage 4 0288 (see FORMATION_CORE): the discharged formation core itself lets no tracked SQLSTATE escape. Asserted
  // last, so that a core weakened back to 40001 is first refused for its own canonical reason (probe g1) and then here.
  if (await knowledgeFormationApplied()) {
    assert.ok(erasureHazards, 'the ISR-01 erasure proof ran (0288 is applied only on top of it)');
    assert.deepEqual(erasureHazards(fnOf(a, FORMATION_CORE).oid), [], `${FORMATION_CORE} lets no tracked SQLSTATE escape`);
    for (const helper of absorbHelpers(a)) assert.deepEqual(erasureHazards(fnOf(a, helper).oid), [], `${helper} lets no tracked SQLSTATE escape`);
  }
  return a;
}

async function verifyGuardSection(report) {
  let analysis = null;
  await report.section('GUARD the twelve let only PT409 escape; the three retained, the absorbed and the findings are exactly classified', async () => {
    analysis = await verifyGuard();
  });
  await report.section('DYNAMIC_SQL the one EXECUTE is a read-only SELECT of an ordinary table at every call site', async () => {
    await proveDynamicSql(analysis ?? await analyse());
  });
  await report.section('RACE_CONVERGING structure: the only 40001 answers the per-user key behind a locked lookup that returns', async () => {
    proveRaceConvergingStructure(analysis ?? await analyse());
  });
  await report.section('REPLAY_GUARDED structure: the unprotected call is the committed-command branch, answered before any stale check', async () => {
    proveReplayGuardedStructure(analysis ?? await analyse());
  });

  const wrapper = (name, body) => `CREATE FUNCTION public.${name}() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
${body}
END$$;
GRANT EXECUTE ON FUNCTION public.${name}() TO authenticated;`;
  const refusedByGuard = async (setup, pattern) => {
    await setup();
    let error = null;
    try { await verifyGuard(); } catch (caught) { error = caught; }
    assert.ok(error, 'the guard refused the weakening');
    assert.match(String(error.message), pattern, `refused for the right reason (got: ${String(error.message).slice(0, 200)})`);
  };
  const probes = [
    ['GUARD g1 a deterministic body restored to 40001 is refused', async () => {
      await q(originalStatement(TARGETS.find((t) => t.live === 'transition_hypothesis_core_v1')));
    }, /transition_hypothesis_v2 lets no 40001/u],
    ['GUARD g2 the batch catcher restored to 40001-only is a CATCH_TRAP', async () => {
      await q(originalStatement(TARGETS.find((t) => t.live === 'execute_post_response_hypothesis_update_batch_v1_core')));
    }, /every finding of the analysis is discharged[\s\S]*CATCH_TRAP/u],
    ['GUARD g3 a new client wrapper around a 40001 raiser is refused', async () => {
      await q(wrapper('prod_retry_01_probe_escape_v1',
        '  PERFORM 1 FROM public.commit_public_experience_ready_for_review_v1(NULL::uuid, NULL::uuid, NULL::uuid);'));
    }, /only the three classified entry points/u],
    ['GUARD g4 a handler that re-raises absorbs nothing', async () => {
      await q(wrapper('prod_retry_01_probe_reraise_v1', `  BEGIN
    PERFORM 1 FROM public.commit_public_experience_ready_for_review_v1(NULL::uuid, NULL::uuid, NULL::uuid);
  EXCEPTION WHEN serialization_failure THEN
    RAISE;
  END;`));
    }, /only the three classified entry points/u],
    ['GUARD g5 a raised isolation level is refused', async () => {
      await q("ALTER FUNCTION public.ensure_public_identity_v1(uuid,uuid,text,text) SET default_transaction_isolation = 'serializable'");
    }, /every finding of the analysis is discharged[\s\S]*ISOLATION/u],
  ];
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (0237, 2026-12-15; declared): the ISR-01 erasure's dynamic SQL is discharged
  // by proof, so the proof has its own negative controls - a further dynamic statement in a helper, and a trigger that lets a
  // 40001 escape (which a dynamic DELETE could reach unseen), are each refused.
  const [{ applied: isrErasureApplied }] = await rows("SELECT to_regprocedure('cognition_private.erase_where_v1(regclass,text,integer)') IS NOT NULL AS applied");
  if (isrErasureApplied) {
    probes.push(['GUARD g6 a further dynamic statement in an ISR-01 erasure helper is refused', async () => {
      const [{ def }] = await rows("SELECT pg_get_functiondef('cognition_private.erase_where_v1(regclass,text,integer)'::regprocedure) AS def");
      const anchor = '  GET DIAGNOSTICS v_k = ROW_COUNT;';
      assert.equal(def.split(anchor).length - 1, 1, 'the probe anchor is present once');
      await q(def.replace(anchor, `  EXECUTE format('UPDATE %s SET user_id = user_id WHERE %s', p_rel, p_pred);\n${anchor}`));
    }, /exactly its declared dynamic statements|a read or a delete, naming no function/u]);
    probes.push(['GUARD g7 a trigger that lets a 40001 escape is refused beneath the ISR-01 erasure\'s dynamic DELETE', async () => {
      await q(`CREATE TABLE cognition_private.isr01_g7_probe (x integer);
CREATE FUNCTION cognition_private.isr01_g7_probe_raise_v1() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'ISR01_G7_PROBE' USING ERRCODE = '40001';
END$$;
CREATE TRIGGER isr01_g7_probe BEFORE DELETE ON cognition_private.isr01_g7_probe FOR EACH ROW EXECUTE FUNCTION cognition_private.isr01_g7_probe_raise_v1();`);
    }, /no trigger function a dynamic DELETE can reach lets a 40001/u]);
  }
  await q('BEGIN');
  try {
    for (const [name, setup, pattern] of probes) {
      await report.section(name, async () => {
        await q('SAVEPOINT probe');
        try { await refusedByGuard(setup, pattern); } finally { await q('ROLLBACK TO SAVEPOINT probe'); await q('RELEASE SAVEPOINT probe'); }
      });
    }
    await report.section('GUARD the canonical check passes again once every probe is rolled back', () => verifyGuard());
  } finally {
    await q('ROLLBACK');
  }
}

// ------------------------------------------------------------------ 4. live behaviour
const humans = [];
async function newHuman() {
  const id = randomUUID();
  humans.push(id);
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  return id;
}
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function drawSharedId() {
  let out = '';
  for (let i = 0; i < 12; i += 1) { out += ALPHABET[randomInt(32)]; if (i === 3 || i === 7) out += '-'; }
  return out;
}
const lookupRef = (canonical) => `sid1:${createHash('sha256').update(canonical, 'utf8').digest('hex')}`;
const ROTATE_SEALED = 'SELECT * FROM public.rotate_own_sealed_shared_id_v1($1, $2, $3, 1, $4, $5, $6)';
const sealArgs = () => [randomBytes(12), randomBytes(14), randomBytes(16)];
const sharedIdState = async (human) => (await rows(`SELECT
    (SELECT jsonb_agg(to_jsonb(s)) FROM public.shared_world_invite_credential_state s WHERE s.user_id = $1) AS credential,
    (SELECT jsonb_agg(v.credential_epoch ORDER BY v.credential_epoch) FROM shared_private.shared_id_sealed_values v WHERE v.user_id = $1) AS sealed,
    (SELECT jsonb_agg(c.resulting_credential_epoch ORDER BY c.resulting_credential_epoch) FROM public.shared_world_invitation_commands c
      WHERE c.actor_user_id = $1) AS commands`, [human]))[0];

async function verifyStaleNoWrite(report) {
  await report.section('STALE_NO_WRITE Hypothesis: authenticated and service_role stale versions are PT409 and write nothing', async () => {
    await q('BEGIN');
    try {
      const owner = await newHuman();
      const session = randomUUID();
      const id = randomUUID();
      await q(`INSERT INTO public.hypotheses(id,user_id,statement,type,domain,scope,origin,status,assumptions)
               VALUES($1,$2,'prod-retry-01 probe','CAUSAL','GENERAL',$3,'HUMAN_REVIEWED','ACTIVE','{}')`, [id, owner, `CONVERSATION_SESSION:${session}`]);
      const snapshot = async () => (await rows(`SELECT to_jsonb(h) AS h,
          (SELECT count(*) FROM public.hypothesis_lifecycle_transitions t WHERE t.hypothesis_id = h.id)::int AS transitions,
          (SELECT count(*) FROM public.hypothesis_updates u WHERE u.hypothesis_id = h.id)::int AS updates
        FROM public.hypotheses h WHERE h.id = $1`, [id]))[0];
      const before = await snapshot();
      await asClient('authenticated', owner);
      assertStale(await refusal(() => q('SELECT * FROM public.transition_hypothesis_v2($1,$2,$3)', [id, 2, 'SUPPORTED'])), 'Stale hypothesis version.');
      assertStale(await refusal(() => q('SELECT * FROM public.apply_hypothesis_evidence_update($1,$2,$3,$4,$5)',
        [randomUUID(), id, 2, `memory:${randomUUID()}`, 'SUPPORTING'])), 'Stale hypothesis version.');
      await asClient('service_role');
      assertStale(await refusal(() => q('SELECT * FROM public.background_apply_hypothesis_evidence_update_v1($1,$2,$3,$4,$5,$6,$7)',
        [owner, session, randomUUID(), id, 2, `memory:${randomUUID()}`, 'SUPPORTING'])), 'Stale hypothesis version.');
      await asClient('postgres');
      assert.deepEqual(await snapshot(), before, 'the hypothesis, its lifecycle audit and its update audit are untouched');
    } finally {
      await q('ROLLBACK');
    }
  });
  await report.section('STALE_NO_WRITE the Thread identity dossier: PT409 with the exact message and DETAIL', async () => {
    await q('BEGIN');
    try {
      await asClient('service_role');
      assertStale(await refusal(() => q('SELECT * FROM public.get_conversation_thread_identity_dossier_page_v1($1,$2,$3,$4)', [randomUUID(), 1, null, 8])),
        'STALE_THREAD_IDENTITY_CONTEXT', STALE_DETAIL);
    } finally {
      await q('ROLLBACK');
    }
  });
  await report.section('STALE_NO_WRITE retained Matching reducers: a stale request in its own transaction commits not even its lock row', async () => {
    const human = await newHuman();
    const { q2, close } = await rt.openSecondary();
    try {
      for (const fn of ['pause_matching_participation_v1', 'turn_off_matching_participation_v1']) {
        await q2('BEGIN');
        await q2("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: human, role: 'authenticated' })]);
        await q2('SET LOCAL ROLE authenticated');
        let error = null;
        try { await q2(`SELECT * FROM public.${fn}($1, $2)`, [randomUUID(), randomUUID()]); } catch (caught) { error = caught; }
        await q2('ROLLBACK');
        assert.ok(error, `${fn} refused`);
        assertStale(error, 'MATCHING_STALE_STATE');
      }
      const [{ n }] = await rows(`SELECT (SELECT count(*) FROM public.matching_setup_locks WHERE user_id = $1)
        + (SELECT count(*) FROM public.matching_participation_events WHERE participant_user_id = $1) AS n`, [human]);
      assert.equal(Number(n), 0, 'no lock row and no participation event exist for the human');
    } finally {
      await close();
    }
  });
}

async function verifySharedId(report) {
  const human = await newHuman();
  // The existing credential state, as the owner with the human's claims (a FIRST Shared ID is launch-gated).
  await q('BEGIN');
  await asClient('postgres', human);
  const first = drawSharedId();
  await q('SELECT * FROM public.rotate_shared_world_invite_credential_v1($1, $2, NULL)', [randomUUID(), lookupRef(first)]);
  await q('COMMIT');
  await report.section('STALE_NO_WRITE Shared ID: a stale sealed rotation is PT409 with the bounded message only, and writes nothing', async () => {
    const before = await sharedIdState(human);
    await q('BEGIN');
    try {
      await asClient('authenticated', human);
      const error = await refusal(() => q(ROTATE_SEALED, [randomUUID(), 7, drawSharedId(), ...sealArgs()]));
      assertStale(error, 'SHARED_INVITE_CREDENTIAL_STALE_STATE');
      assert.doesNotMatch(JSON.stringify({ m: error.message, d: error.detail, h: error.hint, w: error.where }), /sid1:|[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}/u,
        'no credential reference or Shared ID is disclosed');
    } finally {
      await q('ROLLBACK');
    }
    assert.deepEqual(await sharedIdState(human), before, 'credential state, sealed value and command history are untouched');
  });
  const { q2, close } = await rt.openSecondary();
  const asHumanOn = async (run) => {
    await run('BEGIN');
    await run("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: human, role: 'authenticated' })]);
    await run('SET LOCAL ROLE authenticated');
  };
  try {
    await report.section('SHARED_ID_RACES two rotations from the same epoch: one ROTATED, the loser PT409, one current state', async () => {
      await asHumanOn(q);
      const [won] = (await q(ROTATE_SEALED, [randomUUID(), 1, drawSharedId(), ...sealArgs()])).rows;
      assert.deepEqual({ ...won }, { outcome: 'ROTATED', credential_epoch: '2' });
      await asHumanOn(q2);
      const loser = q2(ROTATE_SEALED, [randomUUID(), 1, drawSharedId(), ...sealArgs()]);
      assert.equal(await rt.stillPending(loser), true, 'the second rotation queues on the credential row');
      await q('COMMIT');
      let error = null;
      try { await loser; } catch (caught) { error = caught; }
      await q2('ROLLBACK');
      assert.ok(error, 'the loser is refused');
      assertStale(error, 'SHARED_INVITE_CREDENTIAL_STALE_STATE');
      const state = await sharedIdState(human);
      assert.equal(state.credential.length, 1);
      assert.equal(Number(state.credential[0].epoch), 2, 'one current state, at epoch 2');
      assert.deepEqual(state.sealed, [2], 'one sealed value, at epoch 2');
    });
    await report.section('SHARED_ID_RACES the same rotation twice at once: both answer the one committed epoch', async () => {
      const command = randomUUID();
      const value = drawSharedId();
      const seal = sealArgs();
      await asHumanOn(q);
      const [one] = (await q(ROTATE_SEALED, [command, 2, value, ...seal])).rows;
      await asHumanOn(q2);
      const twin = q2(ROTATE_SEALED, [command, 2, value, ...seal]);
      assert.equal(await rt.stillPending(twin), true, 'the twin queues on the credential row');
      await q('COMMIT');
      const [two] = (await twin).rows;
      await q2('COMMIT');
      assert.deepEqual({ ...one }, { outcome: 'ROTATED', credential_epoch: '3' });
      assert.deepEqual({ ...two }, { outcome: 'ROTATED', credential_epoch: '3' }, 'the equivalent retry answers the committed epoch');
      const [{ n }] = await rows('SELECT count(*)::int AS n FROM public.shared_world_invitation_commands WHERE id = $1', [command]);
      assert.equal(n, 1, 'one command history row');
    });
  } finally {
    await q('ROLLBACK').catch(() => undefined);
    await close();
  }
}

async function verifyRaceConverging(report) {
  await report.section('RACE_CONVERGING live: the loser of a first-identity race is 40001, and its re-run answers ALREADY_PRESENT', async () => {
    const human = await newHuman();
    const ref = randomUUID();
    const { q2, actAs2, close } = await rt.openSecondary();
    try {
      await q('BEGIN');
      await actAs(human);
      const [created] = await rows('SELECT * FROM public.ensure_public_identity_v1($1, $2, $3, $4)', [randomUUID(), ref, 'PSEUDONYM', 'first']);
      assert.equal(created.outcome, 'CREATED');
      await actAs2(human);
      await q2('BEGIN');
      const command = randomUUID();
      const call = () => q2('SELECT * FROM public.ensure_public_identity_v1($1, $2, $3, $4)', [command, randomUUID(), 'PSEUDONYM', 'second']);
      const loser = call();
      assert.equal(await rt.stillPending(loser), true, 'the second creation waits on the per-user key');
      await q('COMMIT');
      let error = null;
      try { await loser; } catch (caught) { error = caught; }
      await q2('ROLLBACK');
      assert.ok(error, 'the loser is refused');
      assert.equal(error.code, '40001', 'the race answer stays 40001 by design');
      assert.equal(error.message, 'PUBLIC_EXPERIENCE_STALE');
      // Exactly what PostgREST < v16 does with a 40001: the same request, again, in a new transaction.
      await q2('BEGIN');
      const [rerun] = (await call()).rows;
      await q2('COMMIT');
      assert.equal(rerun.outcome, 'ALREADY_PRESENT', 'one re-run converges on the winner\'s identity');
      assert.equal(rerun.public_identity_ref, ref);
    } finally {
      await q('ROLLBACK').catch(() => undefined);
      await close();
    }
  });
}

async function verifyReplayGuarded(report) {
  await report.section('REPLAY_GUARDED live: a committed READY command is answered before any stale comparison', async () => {
    await q('BEGIN');
    try {
      const f = rt.newFixture();
      await rt.asRole('postgres');
      await rt.provision(f);
      await rt.provisionIdentities(f);
      const ready = await rt.bringToReady(f, { experience: f.experience, manifest: f.manifest, version: f.version });
      const [{ id: command }] = await rows('SELECT id FROM public.public_experience_review_ready_commands WHERE experience_id = $1', [ready.experience]);
      // Make the core's stale comparison TRUE for anything that reaches it: the Experience back in DRAFT, its current
      // version no longer the committed one.
      await q('RESET ROLE');
      await q('UPDATE public.public_experiences SET current_lifecycle = $2, current_experience_version_id = NULL WHERE id = $1', [ready.experience, 'DRAFT']);
      await actAs(f.mohamed);
      const fresh = await refusal(() => q('SELECT * FROM public.commit_public_experience_ready_for_review_v1($1, $2, $3)', [randomUUID(), ready.experience, ready.version]));
      assert.equal(fresh.code, '40001', 'a NEW command does reach the stale comparison');
      assert.equal(fresh.message, 'PUBLIC_EXPERIENCE_STALE');
      const [replay] = await rows('SELECT * FROM public.commit_public_experience_ready_for_review_v1($1, $2, $3)', [command, ready.experience, ready.version]);
      assert.equal(replay.outcome, 'ALREADY_COMMITTED', 'the committed command is answered from its history first');
    } finally {
      await q('ROLLBACK');
    }
  });
}

async function removeHumans() {
  if (humans.length === 0) return;
  await q('RESET ROLE');
  await q('BEGIN');
  try {
    await q('ALTER TABLE public.public_identity_commands DISABLE TRIGGER public_identity_commands_immutable');
    await q('DELETE FROM public.public_identity_commands WHERE actor_user_id = ANY($1::uuid[])', [humans]);
    await q('DELETE FROM public.public_identity_display_state WHERE public_identity_ref IN (SELECT public_identity_ref FROM public.public_identities WHERE user_id = ANY($1::uuid[]))', [humans]);
    await q('DELETE FROM public.public_identities WHERE user_id = ANY($1::uuid[])', [humans]);
    await q('ALTER TABLE public.public_identity_commands ENABLE TRIGGER public_identity_commands_immutable');
    await q('DELETE FROM public.shared_world_invitation_commands WHERE actor_user_id = ANY($1::uuid[])', [humans]);
    await q('DELETE FROM public.shared_world_direct_invitations WHERE inviter_user_id = ANY($1::uuid[]) OR target_user_id = ANY($1::uuid[])', [humans]);
    await q('DELETE FROM shared_private.shared_id_sealed_values WHERE user_id = ANY($1::uuid[])', [humans]);
    await q('DELETE FROM public.shared_world_invite_credential_state WHERE user_id = ANY($1::uuid[])', [humans]);
    await q('DELETE FROM public.users WHERE id = ANY($1::uuid[])', [humans]);
    await q('DELETE FROM auth.users WHERE id = ANY($1::uuid[])', [humans]);
    await q('COMMIT');
  } catch (error) {
    await q('ROLLBACK');
    throw error;
  }
}

// ---------------------------------------------------------------------- main
await runVerifier('0150', async (stage) => {
  await rt.client.connect();
  const report = createScenarioReport('0150', { query: q, restore: async () => { await q('RESET ROLE'); } });
  try {
    stage('catalog');
    await verifyCatalog(report);
    stage('self-check');
    await verifySelfCheck(report);
    stage('guard');
    await verifyGuardSection(report);
    stage('stale and no-write');
    await verifyStaleNoWrite(report);
    stage('shared id');
    await verifySharedId(report);
    stage('race-converging');
    await verifyRaceConverging(report);
    stage('replay-guarded');
    await verifyReplayGuarded(report);
  } finally {
    stage('fixture removal');
    await q('ROLLBACK').catch(() => undefined);
    await removeHumans();
  }
  stage('report');
  report.print();
  report.assertAllPassed();
  const [{ residue }] = await rows(`SELECT (SELECT count(*) FROM auth.users WHERE id = ANY($1::uuid[]))
    + (SELECT count(*) FROM public.public_identities WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM public.shared_world_invite_credential_state WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM pg_proc WHERE proname LIKE 'prod\\_retry\\_01\\_probe%') AS residue`, [humans]);
  assert.equal(Number(residue), 0, 'every fixture and probe this verifier created was rolled back or removed');
  console.log('Verified migration 0150: the twelve bodies are exactly their defining bodies with only the approved SQLSTATE change, '
    + 'their posture is unchanged, the self-check refuses every weakening, no Data API entry point lets a deterministic 40001 '
    + 'escape, every retained 40001 is proven race-converging or replay-guarded, and every stale refusal is PT409 with no write.');
}, () => rt.client.end().catch(() => undefined));
