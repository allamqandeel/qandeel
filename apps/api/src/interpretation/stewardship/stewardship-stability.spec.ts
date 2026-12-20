import {
  alreadyConsidered, considerationOutcome, DEFAULT_STEWARDSHIP_STABILITY, loadStewardshipStabilityPolicy, reverses, signalAskable, stabilityVerdict, topicStable, unitStable,
} from './stewardship-stability';
import { NOW, OLD, RECENT, T, U, topic, unit, world } from './stewardship-world.fixture';
import { STEWARDSHIP_SIGNAL_KINDS, type StewardshipConsideration, type StewardshipEvidenceRef, type StewardshipProposal, type StewardshipSignal } from './stewardship.types';

const POLICY = DEFAULT_STEWARDSHIP_STABILITY;
const now = Date.parse(NOW);
const said = (cuId: string, committedAt = OLD, owner: StewardshipEvidenceRef['owner'] = 'STATED'): StewardshipEvidenceRef => ({ cuId, speaker: 'USER', owner, sessionId: 's', committedAt });
const A = topic(T(1), 'a', null, [unit(U(1), 'one'), unit(U(2), 'two')]);
const B = topic(T(2), 'b', null, [unit(U(3), 'three')]);
const MERGE: StewardshipProposal = { kind: 'MERGE', threadId: T(1), intoThreadId: T(2), evidence: [said(U(1))] };
const MOVE: StewardshipProposal = { kind: 'MOVE', cuIds: [U(1)], fromThreadId: T(1), toThreadId: T(2), evidence: [said(U(1))] };

describe('configuration', () => {
  it('defaults to the end of the episode AND 24 h, and at most 3 acts per episode; both tunable within bounds', () => {
    expect(loadStewardshipStabilityPolicy({})).toEqual({ windowMs: 86_400_000, maxActsPerEpisode: 3 });
    expect(loadStewardshipStabilityPolicy({ STEWARDSHIP_STABILITY_WINDOW_MS: '0', STEWARDSHIP_MAX_ACTS_PER_EPISODE: '1' })).toEqual({ windowMs: 0, maxActsPerEpisode: 1 });
    expect(() => loadStewardshipStabilityPolicy({ STEWARDSHIP_MAX_ACTS_PER_EPISODE: '4' })).toThrow('STEWARDSHIP_MAX_ACTS_PER_EPISODE must be between 1 and 3.');
    expect(() => loadStewardshipStabilityPolicy({ STEWARDSHIP_STABILITY_WINDOW_MS: '-1' })).toThrow();
  });
});

describe('1. the stability window', () => {
  it('a topic revised or established less than 24 h ago, or whose revising episode is open, is not stable', () => {
    expect(topicStable(A, now, POLICY)).toBe(true);
    expect(topicStable({ ...A, revisedAt: RECENT }, now, POLICY)).toBe(false);
    expect(topicStable({ ...A, establishedAt: RECENT }, now, POLICY)).toBe(false);
    expect(topicStable({ ...A, revisingEpisodeOpen: true }, now, POLICY)).toBe(false);
    expect(topicStable({ ...A, revisedAt: RECENT }, now, { ...POLICY, windowMs: 60_000 })).toBe(true);
  });

  it('a unit placed by its first binding is stable; a revised attribution waits for its episode and the window', () => {
    expect(unitStable(A.units[0], now, POLICY)).toBe(true);
    expect(unitStable({ ...A.units[0], attributionRevisedAt: RECENT }, now, POLICY)).toBe(false);
    expect(unitStable({ ...A.units[0], attributionRevisedAt: OLD, attributionEpisodeOpen: true }, now, POLICY)).toBe(false);
    expect(unitStable({ ...A.units[0], attributionRevisedAt: OLD }, now, POLICY)).toBe(true);
  });

  it('refuses an act on an unstable topic or unit, and a topic not in force', () => {
    expect(stabilityVerdict(world([A, B]), MERGE, POLICY)).toBeNull();
    expect(stabilityVerdict(world([A, { ...B, revisedAt: RECENT }]), MERGE, POLICY)).toBe('STEWARDSHIP_STABILITY_WINDOW');
    expect(stabilityVerdict(world([A]), MERGE, POLICY)).toBe('STEWARDSHIP_TOPIC_NOT_IN_FORCE');
    const fresh = { ...A, units: [{ ...A.units[0], attributionRevisedAt: RECENT }, A.units[1]] };
    expect(stabilityVerdict(world([fresh, B]), MOVE, POLICY)).toBe('STEWARDSHIP_STABILITY_WINDOW');
    expect(stabilityVerdict(world([A, B]), { ...MOVE, cuIds: [U(3)] }, POLICY)).toBe('STEWARDSHIP_UNIT_NOT_OF_TOPIC');
  });
});

describe('2. no reversal without new evidence', () => {
  const split = { actId: 'act-1', author: 'STEWARDSHIP' as const, kind: 'SPLIT' as const, committedAt: '2026-12-15T00:00:00.000Z', threadIds: [T(1), T(2)], cuIds: [U(1)] };

  it('knows what reverses what', () => {
    expect(reverses(MERGE, split)).toBe(true);
    expect(reverses(MOVE, split)).toBe(true); // U1 moved again
    expect(reverses({ kind: 'RENAME', threadId: T(1), name: 'x', evidence: [] }, { ...split, kind: 'RENAME', threadIds: [T(1)], cuIds: [] })).toBe(true);
    expect(reverses({ kind: 'REINSTATE', threadId: T(1), evidence: [] }, { ...split, kind: 'MERGE' })).toBe(true);
    expect(reverses({ kind: 'SPLIT', fromThreadId: T(2), cuIds: [U(3)], name: 'n', statement: 's', evidence: [] }, { ...split, kind: 'MERGE', cuIds: [] })).toBe(true);
    expect(reverses({ kind: 'RELATE', threadId: T(2), relatedThreadId: T(1), relation: 'RELATED', evidence: [] }, { ...split, kind: 'RELATE', cuIds: [] })).toBe(true);
    expect(reverses({ kind: 'REDESCRIBE', threadId: T(1), statement: 's', evidence: [] }, split)).toBe(false);
    // The person's own acts are not stewardship's to reverse: precedence decides those.
    expect(reverses(MERGE, { ...split, author: 'PERSON' })).toBe(false);
  });

  it('refuses a reversal resting only on what was said before the act; a unit committed after it is new evidence', () => {
    const w = world([A, B], { acts: [split] });
    expect(stabilityVerdict(w, MERGE, POLICY)).toBe('STEWARDSHIP_REVERSAL_WITHOUT_NEW_EVIDENCE');
    expect(stabilityVerdict(w, { ...MERGE, evidence: [said(U(1)), said(U(2), '2026-12-16T00:00:00.000Z')] }, POLICY)).toBeNull();
  });
});

describe('3. no merge from similarity alone', () => {
  it('a merge needs the person\'s own STATED / IMPLIED / CONFIRMED words', () => {
    expect(stabilityVerdict(world([A, B]), { ...MERGE, evidence: [said(U(1), OLD, 'REPORTED')] }, POLICY)).toBe('STEWARDSHIP_MERGE_WITHOUT_IDENTITY');
    expect(stabilityVerdict(world([A, B]), { ...MERGE, evidence: [{ ...said(U(1)), speaker: 'ASSISTANT', owner: 'PROPOSED' }] }, POLICY)).toBe('STEWARDSHIP_MERGE_WITHOUT_IDENTITY');
    expect(stabilityVerdict(world([A, B]), { ...MERGE, evidence: [said(U(1), OLD, 'IMPLIED')] }, POLICY)).toBeNull();
  });
});

describe('4. related-but-distinct stays distinct', () => {
  it.each(['PART_OF', 'CONTAINS', 'NOT_RELATED'] as const)('%s pairs are never merged, in either direction', (relation) => {
    const w = world([A, B], { relations: [{ threadId: T(2), relatedThreadId: T(1), relation, author: 'CONSOLIDATION' }] });
    expect(stabilityVerdict(w, MERGE, POLICY)).toBe('STEWARDSHIP_KEEPS_DISTINCT');
    expect(signalAskable(w, { kind: 'LIKELY_DUPLICATE', threadIds: [T(1), T(2)], cuIds: [] }, POLICY)).toBe('STEWARDSHIP_KEEPS_DISTINCT');
  });
});

describe('5. never against a PERSON revision in force', () => {
  const placed = { ...A, units: [{ ...A.units[0], attributionAuthor: 'PERSON' as const, attributionRevisedAt: OLD }, A.units[1]] };

  it('a unit the person placed is not moved; a topic holding one is not merged away or retired', () => {
    expect(stabilityVerdict(world([placed, B]), MOVE, POLICY)).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(stabilityVerdict(world([placed, B]), MERGE, POLICY)).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(stabilityVerdict(world([placed, B]), { kind: 'RETIRE', threadId: T(1), moves: [], evidence: [said(U(2))] }, POLICY)).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(signalAskable(world([placed, B]), { kind: 'MISATTRIBUTED_UNIT', threadIds: [T(1)], cuIds: [U(1)] }, POLICY)).toBe('STEWARDSHIP_OVERRULES_PERSON');
  });

  it('a topic the person reinstated is not merged; one the person named is not renamed; their relation is not changed', () => {
    expect(stabilityVerdict(world([{ ...A, personReinstated: true }, B]), MERGE, POLICY)).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(stabilityVerdict(world([{ ...A, personNamed: true }, B]), { kind: 'RENAME', threadId: T(1), name: 'x', evidence: [said(U(1))] }, POLICY)).toBe('STEWARDSHIP_OVERRULES_PERSON');
    const w = world([A, B], { relations: [{ threadId: T(1), relatedThreadId: T(2), relation: 'RELATED', author: 'PERSON' }] });
    expect(stabilityVerdict(w, { kind: 'RELATE', threadId: T(1), relatedThreadId: T(2), relation: 'PART_OF', evidence: [said(U(1))] }, POLICY)).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(stabilityVerdict(w, MERGE, POLICY)).toBe('STEWARDSHIP_OVERRULES_PERSON');
  });

  it('what the person merged or retired is not reinstated', () => {
    const w = world([B], { acts: [{ actId: 'p', author: 'PERSON', kind: 'MERGE', committedAt: OLD, threadIds: [T(1), T(2)], cuIds: [] }] });
    expect(stabilityVerdict(w, { kind: 'REINSTATE', threadId: T(1), evidence: [said(U(1), NOW)] }, POLICY)).toBe('STEWARDSHIP_OVERRULES_PERSON');
  });
});

describe('6. bounded acts per episode', () => {
  it('counts what the episode already decided and what this run decided', () => {
    expect(stabilityVerdict(world([A, B], { actsThisEpisode: 3 }), MERGE, POLICY)).toBe('STEWARDSHIP_EPISODE_ACT_BOUND');
    expect(stabilityVerdict(world([A, B], { actsThisEpisode: 1 }), MERGE, POLICY, 2)).toBe('STEWARDSHIP_EPISODE_ACT_BOUND');
    expect(stabilityVerdict(world([A, B], { actsThisEpisode: 1 }), MERGE, POLICY, 1)).toBeNull();
    expect(signalAskable(world([A, B], { actsThisEpisode: 3 }), { kind: 'THIN_TOPIC', threadIds: [T(2)], cuIds: [] }, POLICY)).toBe('STEWARDSHIP_EPISODE_ACT_BOUND');
  });
});

describe('7. the consideration memory (amendment 7, 0286)', () => {
  // One signal of EVERY kind, on topics at heads h1 / h2 / h3.
  const X = topic(T(41), 'x', null, [unit(U(41), 'one'), unit(U(42), 'two')], { headRevisionId: 'h1' });
  const Y = topic(T(42), 'y', null, [unit(U(43), 'three')], { headRevisionId: 'h2' });
  const Z = topic(T(43), 'z', null, [unit(U(44), 'four')], { headRevisionId: null });
  const SIGNALS: StewardshipSignal[] = [
    { kind: 'LIKELY_DUPLICATE', threadIds: [T(41), T(42)], cuIds: [] },
    { kind: 'THIN_TOPIC', threadIds: [T(42)], cuIds: [] },
    { kind: 'NAME_DRIFT', threadIds: [T(41)], cuIds: [] },
    { kind: 'TWO_MATTERS', threadIds: [T(41)], cuIds: [U(42), U(41)] },
    { kind: 'MISATTRIBUTED_UNIT', threadIds: [T(41), T(42), T(43)], cuIds: [U(41)] },
    { kind: 'UNNAMED_TOPIC', threadIds: [T(43)], cuIds: [] },
    { kind: 'GROUNDING_REVIEW', threadIds: [T(42)], cuIds: [] },
  ];
  const heads = (ids: readonly string[]) => ids.map((id) => [X, Y, Z].find((t) => t.threadId === id)?.headRevisionId ?? null);
  const record = (signal: StewardshipSignal, over: Partial<StewardshipConsideration> = {}): StewardshipConsideration => ({
    signal: signal.kind, threadIds: signal.threadIds, heads: heads(signal.threadIds), cuIds: [...signal.cuIds].sort(), outcome: 'NONE', consideredAt: NOW, ...over,
  });

  it('every kind: a record at the same heads is a hit (STEWARDSHIP_ALREADY_CONSIDERED); no record is a miss', () => {
    expect(SIGNALS.map((s) => s.kind).sort()).toEqual([...STEWARDSHIP_SIGNAL_KINDS].sort());
    for (const signal of SIGNALS) {
      const remembered = world([X, Y, Z], { considerations: [record(signal)] });
      expect(alreadyConsidered(remembered, signal)).toBe(true);
      expect(signalAskable(remembered, signal, POLICY)).toBe('STEWARDSHIP_ALREADY_CONSIDERED');
      // Subjects are sets: the order of a pair, or of the pointed units, does not make it another signal.
      expect(alreadyConsidered(remembered, { ...signal, threadIds: [...signal.threadIds].reverse(), cuIds: [...signal.cuIds].reverse() })).toBe(true);
      const forgotten = world([X, Y, Z], { considerations: [] });
      expect(alreadyConsidered(forgotten, signal)).toBe(false);
      expect(signalAskable(forgotten, signal, POLICY)).toBeNull();
      expect(signalAskable(world([X, Y, Z]), signal, POLICY)).toBeNull(); // no memory read at all
    }
  });

  it('every kind: a new head of ANY of its topics re-opens it; another kind or other subjects are not the same signal', () => {
    for (const signal of SIGNALS) {
      for (const threadId of signal.threadIds) {
        const revised = [X, Y, Z].map((t) => (t.threadId === threadId ? { ...t, headRevisionId: 'h-new' } : t));
        const W = world(revised, { considerations: [record(signal)] });
        expect(alreadyConsidered(W, signal)).toBe(false);
        expect(signalAskable(W, signal, POLICY)).toBeNull();
      }
      const otherKind = SIGNALS.find((s) => s.kind !== signal.kind) as StewardshipSignal;
      expect(alreadyConsidered(world([X, Y, Z], { considerations: [record(signal, { signal: otherKind.kind })] }), signal)).toBe(false);
      expect(alreadyConsidered(world([X, Y, Z], { considerations: [record(signal, { cuIds: [U(99)] })] }), signal)).toBe(false);
    }
    // A topic the world no longer holds matches nothing.
    expect(alreadyConsidered(world([X, Z], { considerations: [record(SIGNALS[0])] }), SIGNALS[0])).toBe(false);
  });

  it('the bound still comes first; the memory before stability', () => {
    const remembered = world([{ ...X, revisedAt: RECENT }, Y, Z], { considerations: [record(SIGNALS[2])], actsThisEpisode: 3 });
    expect(signalAskable(remembered, SIGNALS[2], POLICY)).toBe('STEWARDSHIP_EPISODE_ACT_BOUND');
    expect(signalAskable({ ...remembered, actsThisEpisode: 0 }, SIGNALS[2], POLICY)).toBe('STEWARDSHIP_ALREADY_CONSIDERED');
  });

  it('what an answered signal is remembered as', () => {
    expect(considerationOutcome({ outcome: 'NONE', code: null })).toBe('NONE');
    expect(considerationOutcome({ outcome: 'REFUSED', code: 'GROUNDING_NOT_INCORRECTLY_ESTABLISHED' })).toBe('GROUNDING_NOT_INCORRECTLY_ESTABLISHED');
    expect(considerationOutcome({ outcome: 'NOT_STABLE', code: 'STEWARDSHIP_OVERRULES_PERSON' })).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(considerationOutcome({ outcome: 'ACT', code: 'MERGE:SHADOW_ONLY' }, { outcome: 'SHADOW_ONLY', reasonCode: null })).toBe('SHADOW_ONLY');
    expect(considerationOutcome({ outcome: 'ACT', code: 'x' }, { outcome: 'REJECTED', reasonCode: 'ACT_OVERRULES_PERSON' })).toBe('ACT_OVERRULES_PERSON');
    expect(considerationOutcome({ outcome: 'ACT', code: 'x' }, { outcome: 'REJECTED', reasonCode: null })).toBe('ACT_REJECTED');
    // Never: time- or run-dependent refusals, an applied act, a stop, what was not asked, a failure.
    for (const code of ['STEWARDSHIP_STABILITY_WINDOW', 'STEWARDSHIP_EPISODE_ACT_BOUND', 'STEWARDSHIP_TOPIC_NOT_IN_FORCE', 'STEWARDSHIP_REVERSAL_WITHOUT_NEW_EVIDENCE']) {
      expect(considerationOutcome({ outcome: 'NOT_STABLE', code })).toBeNull();
    }
    for (const written of [{ outcome: 'APPLIED', reasonCode: null }, { outcome: 'REJECTED', reasonCode: 'REVISION_BASIS_STALE' },
      { outcome: 'REJECTED', reasonCode: 'STEWARDSHIP_EPISODE_ACT_BOUND' }, { outcome: 'HELD_OWED', reasonCode: null }, { outcome: 'NOT_ACTIVE', reasonCode: null },
      { outcome: 'DISCARDED_CONSENT_CHANGED', reasonCode: null }, { outcome: 'SKIPPED_NOT_PERMITTED', reasonCode: 'DISCARD_NOT_PERMITTED' }]) {
      expect(considerationOutcome({ outcome: 'ACT', code: 'x' }, written)).toBeNull();
    }
    for (const outcome of ['NOT_ASKED_LIMIT', 'NOT_ASKED_TOUCHED', 'NOT_ASKABLE', 'NO_UNITS', 'FAILED']) expect(considerationOutcome({ outcome, code: 'X_Y_Z' })).toBeNull();
  });
});
