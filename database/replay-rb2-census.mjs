// S8B-07 RB-2 (migrations 0202 and later): what earlier verifiers that census voice_private count once RB-2 is applied.
//
// 0202 adds one voice_private internal (the certification seam `replay_call_certified_capture_ms_v1`, executable by no
// role), created there and named by its own ACL block; verify-migration-0202 proves its shape. Derived from the migration
// text, never copied, so an earlier census and RB-2 cannot drift.
import { readFileSync } from 'node:fs';

const MIGRATIONS = new URL('./migrations/', import.meta.url);

export const MIGRATION_0202 = '0202_s8b_07_replay_historical_availability_v1.sql';

/** The voice_private functions a migration CREATES (a CREATE OR REPLACE of an earlier one is not new). */
function created(file) {
  const text = readFileSync(new URL(file, MIGRATIONS), 'utf8');
  return [...text.matchAll(/^CREATE FUNCTION (voice_private\.[a-z_0-9]+)\(([^)]*)\)/gmu)].map((m) => m[1]);
}

/** The voice_private functions 0202 adds, as regprocedure text (named in its ACL block and created there). */
export function voiceInternals0202() {
  const text = readFileSync(new URL(MIGRATION_0202, MIGRATIONS), 'utf8');
  const names = created(MIGRATION_0202);
  const acl = text.indexOf('  FOREACH fn IN ARRAY ARRAY[');
  return [...text.slice(acl, text.indexOf('] LOOP', acl)).matchAll(/'(voice_private\.([a-z_0-9]+)\([^']*\))'/gu)]
    .filter((m) => names.includes(`voice_private.${m[2]}`)).map((m) => m[1]);
}

/** Whether migration 0202 is applied to the database `rows` reads. */
export async function historicalAvailabilityApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('public.server_read_replay_version_availability_v1(uuid,uuid,uuid)') IS NOT NULL AS applied");
  return applied;
}

// S8B-07 RB-2 / M-2 (migration 0203): three more voice_private internals (the held / visible prefixes and the
// compaction), created there and named by its function ACL block; 0203's CREATE OR REPLACE of 0202's seam is not new.
// verify-migration-0203 proves their shape.
export const MIGRATION_0203 = '0203_s8b_07_live_call_clock_marks_v1.sql';

/** The voice_private functions 0203 adds, as regprocedure text. */
export function voiceInternals0203() {
  const text = readFileSync(new URL(MIGRATION_0203, MIGRATIONS), 'utf8');
  const names = created(MIGRATION_0203);
  const acl = text.indexOf('  FOREACH fn IN ARRAY ARRAY[');
  return [...text.slice(acl, text.indexOf('] LOOP', acl)).matchAll(/'(voice_private\.([a-z_0-9]+)\([^']*\))'/gu)]
    .filter((m) => names.includes(`voice_private.${m[2]}`)).map((m) => m[1]);
}

/** Whether migration 0203 is applied to the database `rows` reads. */
export async function clockMarksApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('public.server_call_clock_slot_v1(uuid,uuid[],bigint[],integer[],bigint[],bigint[],uuid[])') IS NOT NULL AS applied");
  return applied;
}

// INTEL-LIVE-01 CP1 (migration 0204): the call's provisional attention adds seven voice_private internals (the slack, the
// lock, the accounting and settlement helpers), created there and named first in its function ACL block, executable by
// no role; its public server_* functions are not voice_private. verify-migration-0204 proves their shape.
export const MIGRATION_0204 = '0204_intel_live_01_call_attention_v1.sql';

/** The voice_private functions 0204 adds, as regprocedure text. */
export function voiceInternals0204() {
  const text = readFileSync(new URL(MIGRATION_0204, MIGRATIONS), 'utf8');
  const names = created(MIGRATION_0204);
  const acl = text.indexOf('  FOREACH fn IN ARRAY ARRAY[');
  return [...text.slice(acl, text.indexOf('] LOOP', acl)).matchAll(/'(voice_private\.([a-z_0-9]+)\([^']*\))'/gu)]
    .filter((m) => names.includes(`voice_private.${m[2]}`)).map((m) => m[1]);
}

/** Whether migration 0204 is applied to the database `rows` reads. */
export async function callAttentionApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('public.server_settle_due_call_attention_v1(integer)') IS NOT NULL AS applied");
  return applied;
}

// S8B-07 CP2-A.2 CP-β.3 (migration 0206, the PO's "CP-β CONTINUATION / Q-1 – Q-5", 2026-11-29): the export's audio adds two
// voice_private internals (the layout's guard and the layout rule), created there and named first in its function ACL
// block, executable by no role; it replaces four 0196 functions in place (CREATE OR REPLACE, not new). Its two public
// server_* functions are not voice_private. verify-migration-0206 proves their shape.
export const MIGRATION_0206 = '0206_s8b_07_replay_export_audio_v1.sql';

/** The voice_private functions 0206 adds, as regprocedure text. */
export function voiceInternals0206() {
  const text = readFileSync(new URL(MIGRATION_0206, MIGRATIONS), 'utf8');
  const names = created(MIGRATION_0206);
  const acl = text.indexOf('  FOREACH fn IN ARRAY ARRAY[');
  return [...text.slice(acl, text.indexOf('] LOOP', acl)).matchAll(/'(voice_private\.([a-z_0-9]+)\([^']*\))'/gu)]
    .filter((m) => names.includes(`voice_private.${m[2]}`)).map((m) => m[1]);
}

/** Whether migration 0206 is applied to the database `rows` reads. */
export async function exportAudioApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('public.server_request_transient_export_audio_v1(uuid,uuid,uuid,integer[])') IS NOT NULL AS applied");
  return applied;
}

// S8B-07 CP2-B (migration 0207, the PO's "FINAL EXECUTION AUTHORIZATION", 2026-11-30): the delivery of the finished video
// adds fifteen voice_private internals (guards, the set-end and removal triggers, the delivery and publication helpers),
// created there and named first in its function ACL block, executable by no role; it replaces two 0196 functions in place
// (CREATE OR REPLACE, not new). Its public server_* functions are not voice_private. verify-migration-0207 proves them.
export const MIGRATION_0207 = '0207_s8b_07_replay_distribution_delivery_v1.sql';

/** The voice_private functions 0207 adds, as regprocedure text. */
export function voiceInternals0207() {
  const text = readFileSync(new URL(MIGRATION_0207, MIGRATIONS), 'utf8');
  const names = created(MIGRATION_0207);
  const acl = text.indexOf('  FOREACH fn IN ARRAY ARRAY[');
  return [...text.slice(acl, text.indexOf('] LOOP', acl)).matchAll(/'(voice_private.([a-z_0-9]+)([^']*))'/gu)]
    .filter((m) => names.includes(`voice_private.${m[2]}`)).map((m) => m[1]);
}

/** Whether migration 0207 is applied to the database `rows` reads. */
export async function distributionDeliveryApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('public.server_commit_public_media_v1(uuid,uuid)') IS NOT NULL AS applied");
  return applied;
}

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migrations 0220 and 0221, QAN-BL-INTEL-13). RE-ANCHORED by CTKL-01 Addendum D: these
// internals were missing from the voice_private census. 0220 adds one (the post-response ordering epoch, an immutable
// constant created through EXECUTE format, executable by no role); 0221 adds two (the session's analysis order lock and
// its next index, executable by no role) and replaces 0191's head in place (not new). 0222 adds none. verify-migration-0220
// and -0221 prove their shape. Each name is checked against its migration's text, so the census cannot drift from it.
const CTKL01_INTERNALS = Object.freeze([
  ['0220_cross_topic_knowledge_links_01_analysis_execution_v1.sql', 'voice_private.post_response_ordering_epoch_v1()', 'CREATE FUNCTION voice_private.post_response_ordering_epoch_v1('],
  ['0221_cross_topic_knowledge_links_01_durable_semantic_recovery_v1.sql', 'voice_private.lock_session_analysis_order_v1(uuid,uuid)', 'CREATE FUNCTION voice_private.lock_session_analysis_order_v1('],
  ['0221_cross_topic_knowledge_links_01_durable_semantic_recovery_v1.sql', 'voice_private.next_session_analysis_index_v1(uuid,voice_private.calls)', 'CREATE FUNCTION voice_private.next_session_analysis_index_v1('],
  // RE-ANCHORED by CTKL-01 T6-B (migration 0226, the claim fence; coordinator-authorized census pin, 2026-12-06): 0226 adds
  // ONE voice_private internal (the commit fence, executable by no role) and replaces 0221's head in place (not new); 0224,
  // 0225 and 0227 add none. verify-migration-0226 proves its shape. This list feeds verify-0183 S0b and 0185 / 0186 C0 / C0b.
  ['0226_cross_topic_knowledge_links_01_analysis_claim_fence_v1.sql', 'voice_private.call_analysis_commit_fence_v1(uuid,uuid,uuid,integer,text,uuid,uuid)', 'CREATE FUNCTION voice_private.call_analysis_commit_fence_v1('],
]);

/** The voice_private functions CTKL-01's 0220, 0221 and 0226 add that are applied to the database `rows` reads, as regprocedure text. */
export async function voiceInternalsCtkl01(rows) {
  const out = [];
  for (const [file, sig, head] of CTKL01_INTERNALS) {
    if (!readFileSync(new URL(file, MIGRATIONS), 'utf8').includes(head)) throw new Error(`${file} no longer creates ${sig}`);
    const [{ applied }] = await rows('SELECT to_regprocedure($1) IS NOT NULL AS applied', [sig]);
    if (applied) out.push(sig);
  }
  return out;
}

// RECOVERY-01 Task 8 (migration 0232, Dynamic Vocal Performance; RE-ANCHORED after PR #430's verify-api run, where 0183 S0b
// found it unnamed): 0232 adds ONE voice_private internal, the performance validator (IMMUTABLE, search_path pinned,
// executable by no role; the table's CHECK calls it), and two public server_* definers (the v2 channel writer and the
// performance read, service_role only). It retires 0187's v1 writer to no role. verify-migration-0232 proves their shape;
// this list feeds verify-0183 S0b (all three, held to S0b's rules) and 0185 / 0186 C0 / C0b (the internal). Each name is
// checked against 0232's text and its ACL block, so the census cannot drift from the migration.
export const MIGRATION_0232 = '0232_voice_recovery_01_task_08_dynamic_vocal_performance_v1.sql';
const VOICE_RECOVERY_01_INTERNALS = Object.freeze(['voice_private.reply_speech_performance_valid_v1(jsonb)']);
const VOICE_RECOVERY_01_DEFINERS = Object.freeze([
  'public.server_record_reply_speech_channel_v2(uuid,uuid,jsonb,jsonb)',
  'public.server_read_reply_speech_performance_v1(uuid,uuid)',
]);

function aclNames0232() {
  const text = readFileSync(new URL(MIGRATION_0232, MIGRATIONS), 'utf8');
  const acl = text.indexOf('  FOREACH fn IN ARRAY ARRAY[');
  return [...text.slice(acl, text.indexOf('] LOOP', acl)).matchAll(/'([a-z_]+\.[a-z_0-9]+\([^']*\))'/gu)].map((m) => m[1]);
}

async function applied0232(rows, sigs) {
  const text = readFileSync(new URL(MIGRATION_0232, MIGRATIONS), 'utf8');
  const named = aclNames0232();
  const out = [];
  for (const sig of sigs) {
    const head = `CREATE FUNCTION ${sig.replace(/\(.*$/u, '')}(`;
    if (!text.includes(head) || !named.includes(sig)) throw new Error(`${MIGRATION_0232} no longer creates and names ${sig}`);
    const [{ applied }] = await rows('SELECT to_regprocedure($1) IS NOT NULL AS applied', [sig]);
    if (applied) out.push(sig);
  }
  return out;
}

/** The voice_private functions 0232 adds that are applied to the database `rows` reads, as regprocedure text. */
export async function voiceInternals0232(rows) {
  if (created(MIGRATION_0232).length !== VOICE_RECOVERY_01_INTERNALS.length) throw new Error(`${MIGRATION_0232} creates other voice_private functions`);
  return applied0232(rows, VOICE_RECOVERY_01_INTERNALS);
}

/** The public server_* definers 0232 adds that are applied, as regprocedure text (service_role only). */
export async function serverDefiners0232(rows) {
  return applied0232(rows, VOICE_RECOVERY_01_DEFINERS);
}
