// ANDEEL — FULL IDENTITY MIGRATION-01: assertions that pin HISTORICAL text (an applied migration, a recorded
// evidence file, a frozen historical record) and therefore keep the former identity (plan §4.1 refinement 1;
// PO addendum C). Each entry names the file, the line test and why. The apply step never changes a pinned line.
//
// A second class (rehearsal 2026-12-19): code that names the FORMER brand on purpose — the mapping from the historical
// Copy Gate records to today's words, the former-name constants, the planted "reverts to the former name" defect, and
// the recognition of a person who still addresses the assistant by its former name. Renaming these inverts them.
const everyLine = () => true;

export const HISTORICAL_PINS = [
  // The brand test proves the FORMER name is gone from the guidance: its negative assertions must keep naming it.
  { path: 'apps/api/src/capabilities/brand-identity.spec.ts', test: (line) => /\.not\.toContain\(|FORMER_BRAND_NAME_EN\)\.toBe|it\.each\(\[.*'qandeel'\]/u.test(line),
    why: 'former-name assertions and recognition cases (rehearsal 2026-12-19)' },
  { path: 'apps/api/src/capabilities/brand-identity.ts', test: (line) => /FORMER_BRAND_NAME_EN = /u.test(line),
    why: 'the former name, held on purpose for continuity guidance (rehearsal 2026-12-19)' },
  { path: 'apps/mobile/src/brand/rebrand-historical-copy.ts', test: everyLine,
    why: 'maps the historical Copy Gate records (former name) to today\'s words; renaming it makes it the identity (rehearsal 2026-12-19)' },
  // The generators read KEPT design artifacts (docs/design/canonical-artifacts/...) whose top-level key is "qandeel".
  { path: 'apps/mobile/scripts/generate-conversation-visual.mjs', test: (line) => /JSON\.parse\(readFileSync\([A-Z0-9_]+, 'utf8'\)\)\.qandeel\./u.test(line),
    why: 'reads a kept design artifact by its recorded key (rehearsal r7)' },
  { path: 'tests/brand-identity-migration.mjs', test: everyLine,
    why: 'the root contracts\' former-to-new brand mapper for historical approved copy (rehearsal r7)' },
  { path: 'apps/mobile/scripts/verify-launch-identity-native.mjs', test: (line) => /reverts to the former name|>QANDEEL</u.test(line),
    why: 'planted defect: the launcher label reverting to the former name (rehearsal 2026-12-19)' },
  // The model is told a message's writer is "a speaker token, or QANDEEL": the ROLE VALUE as the model reads it in the
  // JSON. It moves with M-18 (DB layer), and the verbatim copy in CA-S2 then needs a successor amendment.
  { path: 'apps/api/src/shared-world/shared-attribution-reading.ts', test: (line) => /a speaker token, or QANDEEL/u.test(line),
    why: 'role value inside a model instruction recorded verbatim by CA-S2: moves with M-18, never in L1 (rehearsal 2026-12-19)' },
  // The S8A-02 CP2 evidence-linked protocol names the role value as a speaker token: the constant, the speaker regex,
  // the model-visible protocol text and the test's model outputs move together, with M-18, never in L1 (rehearsal r5).
  { path: 'apps/api/src/shared-world/shared-conversation-evidence-linked.prototype.ts', test: (line) => /(?<![A-Za-z])QANDEEL(?![A-Za-z_])/u.test(line) && !/Qandeel|qandeel/u.test(line),
    why: 'role value as the evidence protocol\'s speaker token: moves with M-18 (rehearsal r5)' },
  { path: 'apps/api/src/connected-worlds/material-commit/shared-qandeel-reply.evidence-linked-prototype.spec.ts',
    test: (line) => /CLAIM |CONFLICT |holder: |source: 'QANDEEL'/u.test(line),
    why: 'model outputs in the evidence protocol carry the role value as a speaker token (rehearsal r5)' },
  // The Brain Bake-off suite is frozen and SHA-256 pinned by brain-eval.golden.spec.ts (ACE-01 WP3).
  { path: 'apps/api/src/brain-eval/brain-eval.suite.ts', test: everyLine,
    why: 'frozen evaluation suite, SHA-256 pinned (rehearsal 2026-12-19)' },
];
