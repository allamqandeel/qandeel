/**
 * ANDEEL — OFFICIAL BRAND IDENTITY MIGRATION-01 (Product Owner, 2026-12-19) — TEST SUPPORT ONLY, never product code.
 *
 * The Product Copy Gate records that approved the app's words (docs/e2e/…, docs/design/…) are historical and keep the
 * former name «قنديل» / QANDEEL / Qandeel as written. The words the app shows today are those approved words with the
 * official identity substituted and NOTHING else changed. A test that pins a row to its historical record compares
 * against `rebrandHistoricalCopy(record)`: the same check, re-anchored on the brand decision.
 *
 * Exactly the substitution of the brand migration (docs/brand/ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md §4):
 * «قنديل» → «أنديل» (attached prefixes kept: «لقنديل» → «لأنديل»); "a QANDEEL" → "an ANDEEL"; QANDEEL / Qandeel → ANDEEL
 * as a word (never inside an identifier such as QANDEEL_X, a path or a handle such as @qandeel). Consent texts the
 * database versions are NOT rebranded (QAN-BL-BRAND-01): a test of one keeps comparing it with its record unchanged.
 */
export function rebrandHistoricalCopy(text: string): string {
  return text
    .replace(/قنديل/gu, 'أنديل')
    .replace(/(?<![-_/.@A-Za-z0-9])\b(a|A) (QANDEEL|Qandeel)(?![-_A-Za-z0-9])/gu, (_, article: string) => `${article}n ANDEEL`)
    .replace(/(?<![-_/.@A-Za-z0-9[])QANDEEL(?![-_A-Za-z0-9\]])/gu, 'ANDEEL')
    .replace(/(?<![-_/.@A-Za-z0-9])Qandeel(?![-_A-Za-z0-9])/gu, 'ANDEEL');
}
