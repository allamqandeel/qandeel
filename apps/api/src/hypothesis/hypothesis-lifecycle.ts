import type { HypothesisStatus } from './hypothesis.types';
const TRANSITIONS: Readonly<Record<HypothesisStatus, ReadonlyArray<HypothesisStatus>>> = {
  CANDIDATE: ['ACTIVE'], ACTIVE: ['SUPPORTED', 'MIXED', 'WEAK', 'REJECTED', 'RETIRED', 'ABSORBED'],
  SUPPORTED: ['ACTIVE', 'MIXED', 'WEAK', 'REJECTED', 'RETIRED', 'ABSORBED'], MIXED: ['SUPPORTED', 'WEAK', 'REJECTED', 'RETIRED', 'ABSORBED'],
  WEAK: ['ACTIVE', 'MIXED', 'REJECTED', 'RETIRED', 'ABSORBED'], REJECTED: ['REOPENED'], RETIRED: ['REOPENED'], REOPENED: ['ACTIVE'],
  // R3 WP4-B (0330): it entered a fuller understanding, and stands again as it stood when none holds it.
  ABSORBED: ['ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK'],
};
export function canTransitionHypothesis(from: HypothesisStatus, to: HypothesisStatus): boolean {
  return TRANSITIONS[from].includes(to);
}
