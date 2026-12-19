// ANDEEL — FULL IDENTITY MIGRATION-01: assertions that pin HISTORICAL text (an applied migration, a recorded
// evidence file, a frozen historical record) and therefore keep the former identity (plan §4.1 refinement 1;
// PO addendum C). Each entry names the file, the line test and why. The apply step never changes a pinned line.
const everyLine = () => true;

export const HISTORICAL_PINS = [
  // The brand test proves the FORMER name is gone from the guidance: its negative assertions must keep naming it.
  { path: 'apps/api/src/capabilities/brand-identity.spec.ts', test: (line) => /\.not\.toContain\(/u.test(line),
    why: 'negative assertion on the former name (rehearsal 2026-12-19)' },
  // The Brain Bake-off suite is frozen and SHA-256 pinned by brain-eval.golden.spec.ts (ACE-01 WP3).
  { path: 'apps/api/src/brain-eval/brain-eval.suite.ts', test: everyLine,
    why: 'frozen evaluation suite, SHA-256 pinned (rehearsal 2026-12-19)' },
];
