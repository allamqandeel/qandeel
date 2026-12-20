// ANDEEL — FULL IDENTITY MIGRATION-01: the ONE rule table of the technical rename
// (docs/brand/ANDEEL_FULL_IDENTITY_MIGRATION_PLAN_v1.md §3–§4).
//
// Every occurrence of the former identity (qandeel / Qandeel / QANDEEL / «قنديل») in a tracked file is classified by
// exactly one rule. A KEEP rule names its justification (history, evidence, a stable decision ID, a pinned consent
// text). A MIGRATE rule names its mapping row. The program never changes an occurrence that no rule classifies.

/** Paths whose every occurrence is KEPT, and why. Checked first, in order. */
export const KEEP_PATHS = [
  { id: 'K-MIGRATION', why: 'applied migration file: history; a new migration performs the rename (M-20)', test: (p) => /^database\/migrations\/\d{4}_/u.test(p) },
  { id: 'K-RESULTS', why: 'recorded evidence / measurement results', test: (p) => /(^|\/)results\/|(^|\/)evidence\/|\.evidence\.|-evidence\.json$/u.test(p) },
  { id: 'K-HISTORY-DOC', why: 'historical document: evidence, cited by path (M-23)', test: (p) => p.startsWith('docs/') && !p.startsWith('docs/brand/') && !ACTIVE_DOCS.has(p) },
  { id: 'K-BRAND-RECORD', why: 'the identity-transition records themselves name the former identity', test: (p) => p.startsWith('docs/brand/') || p.startsWith('scripts/andeel-identity/') },
];

/** Active governance documents: migrated editorially (M-22), never mechanically. */
export const ACTIVE_DOCS = new Set([
  'AGENTS.md', 'README.md', 'QANDEEL_CURRENT_STATE.md', 'QANDEEL_PROJECT_MAP.md', 'QANDEEL_PRODUCT_ROADMAP.md',
  'docs/qandeel-canonical-backlog-v1.md', 'apps/mobile/README.md', 'apps/api/README.md', 'database/README.md',
]);

/** Files that hold database-versioned consent / disclosure texts: occurrences in them are reviewed one by one (M-24). */
export const CONSENT_SOURCES = new Set([
  'apps/api/src/voice-media/voice-consent-text.ts',
  'apps/mobile/src/voice-note/voice-note-copy.ts',
  'apps/mobile/src/introductions/copy.ts',
]);

/**
 * Token rules, in priority order: the first whose pattern matches the occurrence's token classifies it.
 * `token` is the maximal identifier-ish run around the occurrence ([A-Za-z0-9_@./:-] and the Arabic word).
 */
export const TOKEN_RULES = [
  { id: 'K-IDENTITY-SEED', keep: true, why: 'persisted identity seed: a UUIDv5 namespace URI, digest domain, Redis stream / consumer group or codec vendor tag; existing rows, digests and consumer groups were derived from it, so renaming it would silently change identity (rehearsal 2026-12-19)', re: /qandeel\.app\/[a-z0-9/-]+\/v\d+|qandeel(?:[-:.][a-z0-9-]+)*[-:.]v\d+(?![A-Za-z0-9])|qandeel[a-z0-9_.:-]*namespace/u }, // also a versioned format ID a user's export already carries (qandeel.personal-data-export.photos.v1)
  { id: 'K-CONTRACT-ID', keep: true, why: 'stable historical decision / contract version ID (M-19); new versions use ANDEEL_', re: /(?:^|[^A-Za-z0-9_])(?:[A-Z0-9_]*_)?QANDEEL_[A-Z0-9_]*_V\d+(?![A-Za-z0-9_])/u },
  { id: 'M-1/2-APP-ID', layer: 'L1', row: 'M-1, M-2', re: /com\.qandeel\.mobile/u },
  { id: 'M-3-SCHEME', layer: 'L1', row: 'M-3', re: /qandeel:\/\//u },
  { id: 'M-4-PACKAGE', layer: 'L1', row: 'M-4', re: /@qandeel\/|^qandeel@|"name": "qandeel"/u },
  { id: 'M-10-HANDLE', layer: 'DB', row: 'M-10', re: /(?:^|[^A-Za-z0-9_/])@(?:qandeel|Qandeel|QANDEEL)(?![A-Za-z0-9_/-])/u }, // the handle in any case (the invocation is case-insensitive; rehearsal r5)
  { id: 'M-5-NATIVE', layer: 'L1', row: 'M-5', re: /expo\.modules\.qandeel|Qandeel[A-Za-z]*(?:Module|Opus|Export|VoiceCall|Appearance|BackupExclusion)\b|modules\/qandeel-|qandeel-(?:voice-call|replay-export|app-appearance|backup-exclusion)/u },
  { id: 'M-6-PLUGIN', layer: 'L1', row: 'M-6', re: /with-qandeel-/u },
  { id: 'M-7-ENV', layer: 'L1', row: 'M-7', re: /(?:^|[^A-Za-z0-9_])(?:EXPO_PUBLIC_)?QANDEEL_[A-Z0-9_]+/u },
  { id: 'M-8-HEADER', layer: 'L1', row: 'M-8', re: /[Xx]-[Qq]andeel-/u },
  { id: 'M-9-ROUTE', layer: 'L1', row: 'M-9', re: /qandeel-actions|\/qandeel(?:['`/]|$)/u },
  { id: 'M-11-TESTID', layer: 'L1', row: 'M-11', re: /(?:^|[^A-Za-z0-9_.])qandeel-[a-z0-9$]/u },
  { id: 'M-12/13-KEY', layer: 'L1', row: 'M-12, M-13', re: /(?:^|[^A-Za-z0-9_])qandeel\.[a-z]/u },
  { id: 'M-15..17-DB-OBJECT', layer: 'DB', row: 'M-15, M-16, M-17', re: /[a-z0-9_]*_qandeel|qandeel_[a-z0-9_]+/u },
  { id: 'M-18-ROLE-VALUE', layer: 'DB', row: 'M-18', re: /['"`]QANDEEL['"`]|(?:^|[\s{,(])QANDEEL\??:\s|\.QANDEEL(?![A-Za-z0-9_])|\[QANDEEL\]|(?<![A-Za-z0-9_])QANDEEL(?=:[A-Za-z0-9_#$])/u }, // every syntactic form of the role value moves as ONE unit, a composite key ("1:QANDEEL:plan", focus=QANDEEL:…) included
  { id: 'M-14-SYMBOL', layer: 'L1', row: 'M-14', re: /[A-Za-z0-9_]Qandeel|Qandeel[A-Za-z0-9_]|[A-Za-z0-9_]QANDEEL|QANDEEL[A-Za-z0-9]|qandeel[A-Za-z0-9]|[A-Za-z0-9]qandeel/u },
  { id: 'R-ARABIC-REVIEW', keep: true, why: 'Arabic former name after the brand pass: a consent text or a historical pin, reviewed separately', re: /قنديل/u },
  { id: 'M-PROSE', layer: 'L1', row: 'brand (prose in comments, strings and scripts)', re: /QANDEEL|Qandeel|qandeel|قنديل/u },
];

/** One occurrence: the former identity in any case, or the Arabic name. */
export const OCCURRENCE = /qandeel|قنديل/giu;
