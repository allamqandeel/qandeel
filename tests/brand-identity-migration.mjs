// ANDEEL — OFFICIAL BRAND IDENTITY MIGRATION-01 (Product Owner, 2026-12-19) — the ONE re-anchoring rule for repository
// contract tests that pin today's words to a HISTORICAL approved registry or Copy Gate record.
//
// Those records keep the former name «قنديل» / QANDEEL / Qandeel as written (they are evidence). The words the product
// shows today are the approved words with the official identity substituted and nothing else changed, so a test
// compares against rebrandHistoricalCopy(record). The same rule as apps/mobile/src/brand/rebrand-historical-copy.ts and as
// docs/brand/ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md §4. A consent or disclosure text the database versions keeps its
// installed words: its rebranded words are a NEW version (0280, decision D-1), which a test compares with this rule applied to
// the predecessor's rows.
export function rebrandHistoricalCopy(text) {
  return text
    .replace(/قنديل/gu, 'أنديل')
    .replace(/(?<![-_/.@A-Za-z0-9])\b(a|A) (QANDEEL|Qandeel)(?![-_A-Za-z0-9])/gu, (_, article) => `${article}n ANDEEL`)
    .replace(/(?<![-_/.@A-Za-z0-9[])QANDEEL(?![-_A-Za-z0-9\]])/gu, 'ANDEEL')
    .replace(/(?<![-_/.@A-Za-z0-9])Qandeel(?![-_A-Za-z0-9])/gu, 'ANDEEL');
}

// The same rule over a historical approved-string table (strings, arrays and plain objects, recursively).
export function rebrandApproved(value) {
  if (typeof value === 'string') return rebrandHistoricalCopy(value);
  if (Array.isArray(value)) return value.map(rebrandApproved);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rebrandApproved(v)]));
  return value;
}
