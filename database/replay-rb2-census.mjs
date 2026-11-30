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
