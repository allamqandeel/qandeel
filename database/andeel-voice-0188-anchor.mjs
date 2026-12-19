// S8B-04 CP2 (migration 0188): what the earlier voice verifiers (0183, 0185, 0186, 0187) re-anchor on once 0188 is applied.
//
// 0188 adds four voice_private internals (each named by its own ACL block; no role executes them; verify-migration-0188
// proves their shape) and installs VOICE_RECORDING_V3 (K-01 ... K-15, V2 with K-07, K-08 and K-13 replaced) as the one
// current consent version, in the same transaction as the Fast Voice Path. VOICE_RECORDING_V1 and V2 stay installed as
// history, unchanged and no longer current. Nothing else of 0183 / 0185 / 0186 / 0187 changes.
import { readFileSync } from 'node:fs';
import { andeelVoiceApplied, VOICE_CONSENT_V1, VOICE_CONSENT_V2 } from './andeel-voice-0187-anchor.mjs';
import { permanentVoiceApplied } from './recovery-01-task-11-0234-substitutions.mjs';

// RE-ANCHORED by RECOVERY-01 Task 11 (migration 0234, 2026-12-12; a declared re-anchor): 0234 installs VOICE_RECORDING_V4
// as the one current text and keeps V3 as history, unchanged; a fixture grants V4 once 0234 is applied.
export const VOICE_CONSENT_V4 = 'VOICE_RECORDING_V4';

// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (migration 0261, 2026-12-15, the PO's Final Decisions & G2 Closure
// Directions §1; a declared re-anchor): 0261 installs VOICE_RECORDING_V5 (V4 + K-16, the Speechmatics disclosure of calls)
// as the one current text and keeps V4 as history, unchanged; a fixture grants V5 once 0261 is applied.
export const VOICE_CONSENT_V5 = 'VOICE_RECORDING_V5';
export const VOICE_CONSENT_V5_AR_SHA256 = '5fc8677ecb56fad9f3548c24a5fc5c5207cf1dfcb84bb7ae170b9432958434d2';
export const VOICE_CONSENT_V5_EN_SHA256 = '09d0abfe18dc0d583e1eb4ec9ac77be601dcc6558e394041bdbd32f48019df5a';
/**
 * 0261 is applied: VOICE_RECORDING_V5 is the current text. Read through the service_role reader (0186), so a verifier may
 * ask as the owner or as service_role. `rows(sql)` returns the rows.
 */
export async function voiceConsentV5Applied(rows) {
  // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0280, declared): V5 stays installed as history once 0280 makes V6 current.
  const [{ applied }] = await rows("SELECT EXISTS (SELECT 1 FROM public.server_read_voice_consent_text_v1() t WHERE t.consent_version IN ('VOICE_RECORDING_V5', 'VOICE_RECORDING_V6')) AS applied");
  return applied;
}

// RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19; a declared re-anchor, the Product Owner's D-1):
// 0280 installs VOICE_RECORDING_V6, V5 with the product name alone changed (QANDEEL -> ANDEEL, «قنديل» -> «أنديل»), as the one
// current text and keeps V5 as history, unchanged; a consent to V5 is asked again. A fixture grants V6 once 0280 is applied.
export const VOICE_CONSENT_V6 = 'VOICE_RECORDING_V6';
export const VOICE_CONSENT_V6_AR_SHA256 = '8d5d32031239a09e181fca1d73ec98c2c9d8458ed9274e3febd8c418be50ae17';
export const VOICE_CONSENT_V6_EN_SHA256 = 'b73da40bd05bc5842d25575aa166e9732b062cc714a2181027bebe5549c19c1e';
/** 0280 is applied: VOICE_RECORDING_V6 is the current text (read as voiceConsentV5Applied reads). */
export async function voiceConsentV6Applied(rows) {
  const [{ applied }] = await rows("SELECT EXISTS (SELECT 1 FROM public.server_read_voice_consent_text_v1() t WHERE t.consent_version = 'VOICE_RECORDING_V6') AS applied");
  return applied;
}

export const MIGRATION_0188 = '0188_s8b_04_fast_voice_path_v1.sql';
export const VOICE_CONSENT_V3 = 'VOICE_RECORDING_V3';
export const VOICE_CONSENT_V3_AR_SHA256 = '2550241d69c0cf2fc510c3b09e9fa857012ad4fe0360e3febb2b0d7452e0226b';
export const VOICE_CONSENT_V3_EN_SHA256 = 'b593945f15f8e0858e35befeef191d89273ab3149cdee28cd5fbcda3e080bec9';

export async function fastVoiceApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regclass('voice_private.live_reply_streams') IS NOT NULL AS applied");
  return applied;
}

/** The voice_private functions 0188's ACL block names (four). */
export function voiceInternals0188() {
  const text = readFileSync(new URL(`./migrations/${MIGRATION_0188}`, import.meta.url), 'utf8');
  const acl = text.indexOf('  FOREACH fn IN ARRAY ARRAY[');
  return [...text.slice(acl, text.indexOf('] LOOP', acl)).matchAll(/'(voice_private\.[a-z_0-9]+\([^']*\))'/gu)].map((m) => m[1]);
}

/** The consent version a fixture grants: the current one (V3 once 0188 is applied, V2 once 0187 is, V1 before). */
export async function currentVoiceConsentVersion(rows) {
  if (await voiceConsentV6Applied(rows)) return VOICE_CONSENT_V6;
  if (await voiceConsentV5Applied(rows)) return VOICE_CONSENT_V5;
  if (await permanentVoiceApplied(rows)) return VOICE_CONSENT_V4;
  if (await fastVoiceApplied(rows)) return VOICE_CONSENT_V3;
  return await andeelVoiceApplied(rows) ? VOICE_CONSENT_V2 : VOICE_CONSENT_V1;
}

/** The approved versions kept as history beside the current one (unchanged, never current again). */
export function historicalVoiceConsentVersions(current) {
  return {
    [VOICE_CONSENT_V6]: [VOICE_CONSENT_V1, VOICE_CONSENT_V2, VOICE_CONSENT_V3, VOICE_CONSENT_V4, VOICE_CONSENT_V5],
    [VOICE_CONSENT_V5]: [VOICE_CONSENT_V1, VOICE_CONSENT_V2, VOICE_CONSENT_V3, VOICE_CONSENT_V4],
    [VOICE_CONSENT_V4]: [VOICE_CONSENT_V1, VOICE_CONSENT_V2, VOICE_CONSENT_V3],
    [VOICE_CONSENT_V3]: [VOICE_CONSENT_V1, VOICE_CONSENT_V2],
    [VOICE_CONSENT_V2]: [VOICE_CONSENT_V1],
  }[current] ?? [];
}

/**
 * RE-ANCHORED by RECOVERY-01 Task 11 (migration 0234, a declared re-anchor): the version a verifier's fixture grants - the
 * one current approved text, VOICE_RECORDING_V4 once 0234 is applied (V3 before). `one(sql)` returns the first row.
 */
export async function grantableVoiceConsent(one) {
  // RE-ANCHORED by ISR-01 ARC 1 G2 Closure (0261): VOICE_RECORDING_V5 once 0261 is applied.
  // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0280): VOICE_RECORDING_V6 once 0280 is applied.
  if (await voiceConsentV6Applied(async (sql) => [await one(sql)])) return VOICE_CONSENT_V6;
  if (await voiceConsentV5Applied(async (sql) => [await one(sql)])) return VOICE_CONSENT_V5;
  return await permanentVoiceApplied(async (sql) => [await one(sql)]) ? VOICE_CONSENT_V4 : VOICE_CONSENT_V3;
}

// RECOVERY-01 Task 11 (0234): the digests of VOICE_RECORDING_V4 (K-01 ... K-15), pinned by 0234's deploy guard too.
export const VOICE_CONSENT_V4_AR_SHA256 = 'acb1f064ac8a53b90a0e081ad98b7b70508ac565db57a6835f3ec941ff4a64f6';
export const VOICE_CONSENT_V4_EN_SHA256 = '6941d721e1c53e03bfa8c7bbbac1cdb6da8d3548e5e77b63489241c85f50c731';
export { permanentVoiceApplied };
