import { pairDiagnostics, topicDiagnostics } from './stewardship.evaluation-entry';
import { NOW, OLD, SESSION_A, SESSION_B, T, U, topic, unit, world } from './stewardship-world.fixture';

// Every sentence is synthetic. The diagnostics are pure: ids, counts, booleans and numbers - never a word of the world.

const DAY = 24 * 60 * 60 * 1000;
const iso = (msBeforeNow: number): string => new Date(Date.parse(NOW) - msBeforeNow).toISOString();
const at = (c: number): number[] => [c, Math.sqrt(1 - c * c)];

describe('evaluation diagnostics (F-2)', () => {
  const item = (subject: string) => ({ itemId: `item-${subject}`, itemKind: 'TOPIC_GIST', subjectThreadId: subject, owner: 'STATED' as const });
  const A = topic(T(1), 'moving abroad', 'leaving for a new country', [
    unit(U(1), 'a', { sessionId: SESSION_A, ordinal: 1, committedAt: iso(20 * DAY), hearingDoubtful: true }),
    unit(U(2), 'b', { sessionId: SESSION_A, ordinal: 2, committedAt: iso(20 * DAY), speaker: 'ASSISTANT' }),
    unit(U(3), 'c', { sessionId: SESSION_B, ordinal: 1, committedAt: iso(2 * DAY), attributionAuthor: 'PERSON', attributionRevisedAt: iso(2 * DAY) }),
  ], { embedding: [1, 0], personEvidenceItems: 2 });
  const B = topic(T(2), 'relocation plan', null, [unit(U(4), 'd', { sessionId: SESSION_B, ordinal: 9_000, committedAt: iso(1 * DAY) })], { embedding: at(0.42) }); // RE-ANCHORED by amendment 9 (declared)
  const C = topic(T(3), null, null, [unit(U(5), 'e', { sessionId: SESSION_A, ordinal: 9_000, committedAt: OLD, evidence: [item(T(1))] })], { unnamed: true });
  const W = world([C, B, A]);

  it('each pair gains its cosine, longitudinal continuity and the candidate rule at the current policy', () => {
    const pairs = pairDiagnostics(W);
    expect(pairs.map((p) => [p.a, p.b])).toEqual([[T(1), T(2)], [T(1), T(3)], [T(2), T(3)]]);
    expect(pairs[0]).toMatchObject({ cosine: 0.42, longitudinal: true, sharedOrAdjacent: false, candidateRule: 'b', relatedAsDistinct: false });
    expect(pairs[1]).toMatchObject({ cosine: null, candidateRule: null });
    expect(pairs[2]).toMatchObject({ cosine: null, longitudinal: true, candidateRule: null }); // nine days apart, but no vector
    const related = pairDiagnostics(world([A, B], { relations: [{ threadId: T(1), relatedThreadId: T(2), relation: 'NOT_RELATED', author: 'PERSON' }] }));
    expect(related[0]).toMatchObject({ relatedAsDistinct: true, candidateRule: null, cosine: 0.42 });
  });

  it('each topic in force gets its features, ids and numbers only', () => {
    const topics = topicDiagnostics(W);
    expect(topics.map((t) => t.threadId)).toEqual([T(1), T(2), T(3)]);
    expect(topics[0]).toEqual({
      threadId: T(1), personUnits: 2, assistantUnits: 1, personEvidenceItems: 2, hearingDoubtfulPersonUnits: 1, sessions: 2, spanMs: 18 * DAY,
      unnamed: false, personNamed: false, personPlacedUnits: 1, unitsWhoseOwnEvidenceIsAboutAnotherTopic: 0,
      maxCosineToOtherTopic: 0.42, nearestOtherTopicSharesEvidence: false, gistPresent: true, ageMs: Date.parse(NOW) - Date.parse(OLD),
      signals: ['LIKELY_DUPLICATE', 'MISATTRIBUTED_UNIT'], // the second: named as where T(3)'s unit's evidence points
      grounding: { nominated: false, failing: 'PERSON_PLACED_UNIT' }, // amendment 7: the person placed U(3) in it
    });
    expect(topics[2]).toMatchObject({ unnamed: true, gistPresent: false, maxCosineToOtherTopic: null, nearestOtherTopicSharesEvidence: null,
      unitsWhoseOwnEvidenceIsAboutAnotherTopic: 1, spanMs: 0 });
    expect(topics[2].signals).toEqual(expect.arrayContaining(['MISATTRIBUTED_UNIT', 'UNNAMED_TOPIC']));
    // No text of the world in any diagnostic.
    const serialised = JSON.stringify({ topics, pairs: pairDiagnostics(W) });
    for (const word of ['moving', 'relocation', 'leaving']) expect(serialised).not.toContain(word);
  });

  it('amendment 7: each topic says whether GROUNDING_REVIEW nominates it, and if not the first condition it fails', () => {
    const topics = topicDiagnostics(W);
    expect(topics.map((t) => t.grounding)).toEqual([
      { nominated: false, failing: 'PERSON_PLACED_UNIT' }, // T(1): the person placed U(3)
      { nominated: true, failing: null }, // T(2): one conversation, nothing of the person confirms it
      { nominated: true, failing: null }, // T(3): likewise (a STATED item is no confirmation)
    ]);
    expect(topicDiagnostics(world([{ ...B, revisedAt: new Date(Date.parse(NOW) - 60_000).toISOString() }]))[0].grounding).toEqual({ nominated: false, failing: 'UNSTABLE' });
    const remembered = world([C, B, A], { considerations: [{ signal: 'GROUNDING_REVIEW', threadIds: [T(3)], heads: [null], cuIds: [], outcome: 'NONE', consideredAt: NOW }] });
    expect(topicDiagnostics(remembered)[2].grounding).toEqual({ nominated: false, failing: 'ALREADY_CONSIDERED' });
  });
});
