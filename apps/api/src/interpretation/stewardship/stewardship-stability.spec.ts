import { reverses, stabilityVerdict } from './stewardship-stability';
import { NOW, OLD, RECENT, T, U, topic, unit, world } from './stewardship-world.fixture';
import type { StewardshipEvidenceRef, StewardshipProposal } from './stewardship.types';

const said = (cuId: string, committedAt = OLD, owner: StewardshipEvidenceRef['owner'] = 'STATED'): StewardshipEvidenceRef => ({ cuId, speaker: 'USER', owner, sessionId: 's', committedAt });
const A = topic(T(1), 'a', null, [unit(U(1), 'one'), unit(U(2), 'two')]);
const B = topic(T(2), 'b', null, [unit(U(3), 'three')]);
const MERGE: StewardshipProposal = { kind: 'MERGE', threadId: T(1), intoThreadId: T(2), evidence: [said(U(1))] };
const MOVE: StewardshipProposal = { kind: 'MOVE', cuIds: [U(1)], fromThreadId: T(1), toThreadId: T(2), evidence: [said(U(1))] };

describe('Stage 6A (D-2): no fixed limit stands between a judged change and the topics', () => {
  it('a topic or a unit revised a moment ago, in an episode still open, may be changed again', () => {
    const recent = { ...A, revisedAt: RECENT, revisingEpisodeOpen: true, units: [{ ...A.units[0], attributionRevisedAt: RECENT, attributionEpisodeOpen: true }, A.units[1]] };
    expect(stabilityVerdict(world([recent, { ...B, establishedAt: RECENT }]), MERGE)).toBeNull();
    expect(stabilityVerdict(world([recent, B]), MOVE)).toBeNull();
  });

  it('nothing counts how many changes a conversation has already made', () => {
    expect(stabilityVerdict(world([A, B], { actsThisEpisode: 40 }), MERGE)).toBeNull();
  });

  it.each(['PART_OF', 'CONTAINS', 'NOT_RELATED'] as const)('topics ANDEEL once classified %s may be found to be one', (relation) => {
    const w = world([A, B], { relations: [{ threadId: T(2), relatedThreadId: T(1), relation, author: 'CONSOLIDATION' }] });
    expect(stabilityVerdict(w, MERGE)).toBeNull();
  });

  it('what stays: a topic not in force, a unit of another topic', () => {
    expect(stabilityVerdict(world([A]), MERGE)).toBe('STEWARDSHIP_TOPIC_NOT_IN_FORCE');
    expect(stabilityVerdict(world([A, B]), { ...MOVE, cuIds: [U(3)] })).toBe('STEWARDSHIP_UNIT_NOT_OF_TOPIC');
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
    expect(stabilityVerdict(w, MERGE)).toBe('STEWARDSHIP_REVERSAL_WITHOUT_NEW_EVIDENCE');
    expect(stabilityVerdict(w, { ...MERGE, evidence: [said(U(1)), said(U(2), '2026-12-16T00:00:00.000Z')] })).toBeNull();
  });
});

describe('3. no merge from similarity alone', () => {
  it('a merge needs the person\'s own STATED / IMPLIED / CONFIRMED words', () => {
    expect(stabilityVerdict(world([A, B]), { ...MERGE, evidence: [said(U(1), OLD, 'REPORTED')] })).toBe('STEWARDSHIP_MERGE_WITHOUT_IDENTITY');
    expect(stabilityVerdict(world([A, B]), { ...MERGE, evidence: [{ ...said(U(1)), speaker: 'ASSISTANT', owner: 'PROPOSED' }] })).toBe('STEWARDSHIP_MERGE_WITHOUT_IDENTITY');
    expect(stabilityVerdict(world([A, B]), { ...MERGE, evidence: [said(U(1), OLD, 'IMPLIED')] })).toBeNull();
  });
});

describe('5. never against a PERSON revision in force', () => {
  const placed = { ...A, units: [{ ...A.units[0], attributionAuthor: 'PERSON' as const, attributionRevisedAt: OLD }, A.units[1]] };

  it('a unit the person placed is not moved; a topic holding one is not merged away or retired', () => {
    expect(stabilityVerdict(world([placed, B]), MOVE)).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(stabilityVerdict(world([placed, B]), MERGE)).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(stabilityVerdict(world([placed, B]), { kind: 'RETIRE', threadId: T(1), moves: [], evidence: [said(U(2))] })).toBe('STEWARDSHIP_OVERRULES_PERSON');
  });

  it('a topic the person reinstated is not merged; one the person named is not renamed; their relation is not changed', () => {
    expect(stabilityVerdict(world([{ ...A, personReinstated: true }, B]), MERGE)).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(stabilityVerdict(world([{ ...A, personNamed: true }, B]), { kind: 'RENAME', threadId: T(1), name: 'x', evidence: [said(U(1))] })).toBe('STEWARDSHIP_OVERRULES_PERSON');
    const w = world([A, B], { relations: [{ threadId: T(1), relatedThreadId: T(2), relation: 'RELATED', author: 'PERSON' }] });
    expect(stabilityVerdict(w, { kind: 'RELATE', threadId: T(1), relatedThreadId: T(2), relation: 'PART_OF', evidence: [said(U(1))] })).toBe('STEWARDSHIP_OVERRULES_PERSON');
    expect(stabilityVerdict(w, MERGE)).toBe('STEWARDSHIP_OVERRULES_PERSON');
  });

  it('what the person merged or retired is not reinstated', () => {
    const w = world([B], { acts: [{ actId: 'p', author: 'PERSON', kind: 'MERGE', committedAt: OLD, threadIds: [T(1), T(2)], cuIds: [] }] });
    expect(stabilityVerdict(w, { kind: 'REINSTATE', threadId: T(1), evidence: [said(U(1), NOW)] })).toBe('STEWARDSHIP_OVERRULES_PERSON');
  });
});
