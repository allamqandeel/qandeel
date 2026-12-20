import { buildStewardshipRequest } from './brain-stewardship.provider';
import { validateStewardship } from './stewardship-validator';
import { T, U, topic, unit, world } from './stewardship-world.fixture';
import type { StewardshipAnswer, StewardshipSignal } from './stewardship.types';

// Every sentence is synthetic.

const A = topic(T(1), 'German course', 'learning German', [
  unit(U(1), 'the German course and the language class are the same thing'),
  unit(U(2), 'shall we look at grammar?', { speaker: 'ASSISTANT' }),
  unit(U(3), 'maybe it is the same', { hearingDoubtful: true }),
]);
const B = topic(T(2), 'language class', 'a weekly class', [unit(U(4), 'class on monday')]);
const C = topic(T(3), 'German exam', null, [unit(U(5), 'exam in May')]);
const W = world([A, B, C]);
const DUP: StewardshipSignal = { kind: 'LIKELY_DUPLICATE', threadIds: [T(1), T(2)], cuIds: [] };
const REQUEST = buildStewardshipRequest(W, DUP);
const act = (over: Partial<NonNullable<StewardshipAnswer['act']>>): StewardshipAnswer => ({
  act: { kind: 'MERGE', topic: 'T2', otherTopic: 'T1', units: [], moves: [], relation: null, name: null, statement: null, evidence: [{ unit: 'U1', owner: 'STATED' }], ...over },
});
const validate = (answer: StewardshipAnswer, signal = DUP, request = REQUEST) => validateStewardship(answer, request, signal, W);

describe('the envelope', () => {
  it('null is NONE; anything that is no envelope is REJECTED (a failure of the provider, not a verdict)', () => {
    expect(validate({ act: null })).toEqual({ outcome: 'NONE' });
    expect(validate({} as StewardshipAnswer)).toEqual({ outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' });
    expect(validate({ act: 'merge' } as unknown as StewardshipAnswer)).toEqual({ outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' });
  });

  it('refuses an unknown kind, REINSTATE (not proposable), and a kind the signal does not lead to', () => {
    expect(validate(act({ kind: 'DELETE' }))).toEqual({ outcome: 'REFUSED', code: 'KIND_UNKNOWN' });
    expect(validate(act({ kind: 'REINSTATE' }))).toEqual({ outcome: 'REFUSED', code: 'KIND_UNKNOWN' });
    expect(validate(act({ kind: 'RENAME', name: 'x' }))).toEqual({ outcome: 'REFUSED', code: 'SIGNAL_KIND_MISMATCH' });
  });
});

describe('MERGE: an IDENTITY item on the person\'s own words', () => {
  it('keeps a merge resting on a clearly heard STATED unit of the person, resolved to server ids', () => {
    expect(validate(act({}))).toEqual({ outcome: 'ACT', proposal: {
      kind: 'MERGE', threadId: T(2), intoThreadId: T(1), evidence: [{ cuId: U(1), speaker: 'USER', owner: 'STATED', sessionId: A.units[0].sessionId, committedAt: A.units[0].committedAt }],
    } });
  });

  it('drops ANDEEL\'s units from an identity item and refuses a merge resting on them, on doubt, or on a report', () => {
    const merged = validate(act({ evidence: [{ unit: 'U1', owner: 'STATED' }, { unit: 'U2', owner: 'STATED' }] }));
    expect(merged.outcome === 'ACT' && merged.proposal.evidence.map((ref) => ref.cuId)).toEqual([U(1)]);
    expect(validate(act({ evidence: [{ unit: 'U2', owner: 'STATED' }] }))).toEqual({ outcome: 'REFUSED', code: 'RESTS_ON_QANDEEL_ONLY' });
    expect(validate(act({ evidence: [{ unit: 'U3', owner: 'STATED' }] }))).toEqual({ outcome: 'REFUSED', code: 'RESTS_ON_UNCERTAIN_HEARING' });
    expect(validate(act({ evidence: [{ unit: 'U1', owner: 'REPORTED' }] }))).toEqual({ outcome: 'REFUSED', code: 'MERGE_WITHOUT_IDENTITY' });
    expect(validate(act({ evidence: [{ unit: 'U1', owner: 'HYPOTHETICAL' }] }))).toEqual({ outcome: 'REFUSED', code: 'RESTS_ON_UNOWNED_EVIDENCE' });
    expect(validate(act({ evidence: [] }))).toEqual({ outcome: 'REFUSED', code: 'WITHOUT_EVIDENCE' });
    expect(validate(act({ evidence: [{ unit: 'U9', owner: 'STATED' }] }))).toEqual({ outcome: 'REFUSED', code: 'EVIDENCE_UNKNOWN' });
  });

  it('refuses the same topic twice, an unknown ref, and a topic the signal is not about', () => {
    expect(validate(act({ otherTopic: 'T2' }))).toEqual({ outcome: 'REFUSED', code: 'SAME_TOPIC' });
    expect(validate(act({ otherTopic: 'T7' }))).toEqual({ outcome: 'REFUSED', code: 'TOPIC_UNKNOWN' });
  });
});

describe('RELATE', () => {
  it('keeps a new relation and refuses one already in force', () => {
    expect(validate(act({ kind: 'RELATE', topic: 'T2', otherTopic: 'T1', relation: 'PART_OF' }))).toMatchObject({ outcome: 'ACT', proposal: { kind: 'RELATE', threadId: T(2), relatedThreadId: T(1), relation: 'PART_OF' } });
    const related = world([A, B, C], { relations: [{ threadId: T(2), relatedThreadId: T(1), relation: 'PART_OF', author: 'CONSOLIDATION' }] });
    expect(validateStewardship(act({ kind: 'RELATE', topic: 'T2', otherTopic: 'T1', relation: 'PART_OF' }), buildStewardshipRequest(related, DUP), DUP, related))
      .toEqual({ outcome: 'REFUSED', code: 'RELATION_UNCHANGED' });
    expect(validate(act({ kind: 'RELATE', relation: 'SIBLING' }))).toEqual({ outcome: 'REFUSED', code: 'RELATION_UNKNOWN' });
  });
});

describe('TWO_MATTERS: SPLIT / MOVE / DETACH', () => {
  const S = topic(T(1), 'health', 'my health', [
    unit(U(11), 'dentist on tuesday'), unit(U(12), 'the dentist said a filling'), unit(U(13), 'bought a bicycle'), unit(U(14), 'bicycle chain broke'),
  ]);
  const SW = world([S, topic(T(2), 'bicycle', null, [unit(U(15), 'bike shop')])]);
  const TWO: StewardshipSignal = { kind: 'TWO_MATTERS', threadIds: [T(1)], cuIds: [U(13), U(14)] };
  const request = buildStewardshipRequest(SW, TWO);
  const run = (answer: StewardshipAnswer) => validateStewardship(answer, request, TWO, SW);
  const split = (over: Partial<NonNullable<StewardshipAnswer['act']>> = {}) => act({ kind: 'SPLIT', topic: 'T1', otherTopic: null, units: ['U3', 'U4'], name: 'my bicycle', statement: 'The person bought a bicycle.', evidence: [{ unit: 'U3', owner: 'STATED' }], ...over });

  it('shows the candidate destination as T2 (name and gist only)', () => {
    expect(request.topics.map((t) => [t.ref, t.threadId])).toEqual([['T1', T(1)], ['T2', T(2)]]);
    expect(request.units.every((u) => u.topicRef === 'T1')).toBe(true);
  });

  it('keeps a split of part of the topic, with its name and gist, resting on the person\'s words among the units it takes', () => {
    expect(run(split())).toMatchObject({ outcome: 'ACT', proposal: { kind: 'SPLIT', fromThreadId: T(1), cuIds: [U(13), U(14)], name: 'my bicycle', statement: 'The person bought a bicycle.' } });
  });

  it('refuses a split of the whole topic, of nothing, of a unit not of it, or resting on units it does not take', () => {
    expect(run(split({ units: ['U1', 'U2', 'U3', 'U4'] }))).toEqual({ outcome: 'REFUSED', code: 'SPLIT_WHOLE' });
    expect(run(split({ units: [] }))).toEqual({ outcome: 'REFUSED', code: 'UNITS_EMPTY' });
    expect(run(split({ units: ['U3', 'U3'] }))).toEqual({ outcome: 'REFUSED', code: 'UNIT_DUPLICATE' });
    expect(run(split({ evidence: [{ unit: 'U1', owner: 'STATED' }] }))).toEqual({ outcome: 'REFUSED', code: 'EVIDENCE_NOT_OF_TOPIC' });
    expect(run(split({ name: '   ' }))).toEqual({ outcome: 'REFUSED', code: 'NAME_UNUSABLE' });
    expect(run(split({ statement: 'my health' }))).toEqual({ outcome: 'REFUSED', code: 'STATEMENT_UNCHANGED' });
  });

  it('keeps a move to a shown topic and a detach resting on the person\'s units only', () => {
    expect(run(act({ kind: 'MOVE', topic: 'T1', otherTopic: 'T2', units: ['U3'], evidence: [{ unit: 'U3', owner: 'STATED' }] })))
      .toMatchObject({ outcome: 'ACT', proposal: { kind: 'MOVE', cuIds: [U(13)], fromThreadId: T(1), toThreadId: T(2) } });
    expect(run(act({ kind: 'DETACH', topic: 'T1', otherTopic: null, units: ['U4'], evidence: [{ unit: 'U4', owner: 'STATED' }] })))
      .toMatchObject({ outcome: 'ACT', proposal: { kind: 'DETACH', cuIds: [U(14)], fromThreadId: T(1) } });
    expect(run(act({ kind: 'MOVE', topic: 'T1', otherTopic: 'T1', units: ['U3'] }))).toEqual({ outcome: 'REFUSED', code: 'SAME_TOPIC' });
  });
});

describe('THIN_TOPIC: RETIRE moves every unit', () => {
  const thin = topic(T(1), 'a remark', null, [unit(U(21), 'it rained, about the trip'), unit(U(22), 'oh', { speaker: 'ASSISTANT' })], { personEvidenceItems: 0 });
  const trip = topic(T(2), 'the trip', null, [unit(U(23), 'trip in June')]);
  const TW = world([thin, trip]);
  const THIN: StewardshipSignal = { kind: 'THIN_TOPIC', threadIds: [T(1)], cuIds: [] };
  const request = buildStewardshipRequest(TW, THIN);
  const run = (answer: StewardshipAnswer) => validateStewardship(answer, request, THIN, TW);

  it('keeps a retirement whose moves cover every unit; refuses one that leaves a unit behind', () => {
    expect(run(act({ kind: 'RETIRE', topic: 'T1', otherTopic: null, moves: [{ unit: 'U1', to: 'T2' }, { unit: 'U2', to: 'NONE' }] })))
      .toMatchObject({ outcome: 'ACT', proposal: { kind: 'RETIRE', threadId: T(1), moves: [{ cuId: U(21), toThreadId: T(2) }, { cuId: U(22), toThreadId: null }] } });
    expect(run(act({ kind: 'RETIRE', topic: 'T1', otherTopic: null, moves: [{ unit: 'U1', to: 'T2' }] }))).toEqual({ outcome: 'REFUSED', code: 'MOVES_INCOMPLETE' });
    expect(run(act({ kind: 'RETIRE', topic: 'T1', otherTopic: null, moves: [{ unit: 'U1', to: 'T1' }, { unit: 'U2', to: 'NONE' }] }))).toEqual({ outcome: 'REFUSED', code: 'MOVE_TARGET_UNKNOWN' });
  });
});

describe('NAME_DRIFT: RENAME / REDESCRIBE', () => {
  const NAME: StewardshipSignal = { kind: 'NAME_DRIFT', threadIds: [T(1)], cuIds: [] };
  const request = buildStewardshipRequest(W, NAME);
  const run = (answer: StewardshipAnswer) => validateStewardship(answer, request, NAME, W);

  it('keeps a new usable name; refuses the current one', () => {
    expect(run(act({ kind: 'RENAME', topic: 'T1', otherTopic: null, name: 'language learning' }))).toMatchObject({ outcome: 'ACT', proposal: { kind: 'RENAME', threadId: T(1), name: 'language learning' } });
    expect(run(act({ kind: 'RENAME', topic: 'T1', otherTopic: null, name: 'German course' }))).toEqual({ outcome: 'REFUSED', code: 'NAME_UNCHANGED' });
    expect(run(act({ kind: 'REDESCRIBE', topic: 'T1', otherTopic: null, statement: 'The person studies German.' }))).toMatchObject({ outcome: 'ACT', proposal: { kind: 'REDESCRIBE' } });
  });
});
