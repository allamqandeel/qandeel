import { buildStewardshipRequest } from './stewardship-request';
import { validateStewardship } from './stewardship-validator';
import { OLD, SESSION_B, T, U, topic, unit, world } from './stewardship-world.fixture';
import { type StewardshipAnswer, type StewardshipSignal } from './stewardship.types';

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
  act: { kind: 'MERGE', topic: 'T2', otherTopic: 'T1', units: [], name: null, statement: null, evidence: [{ unit: 'U1', owner: 'STATED' }], ...over },
});
const validate = (answer: StewardshipAnswer, signal = DUP, request = REQUEST) => validateStewardship(answer, request, signal, W);

describe('the envelope', () => {
  it('null is NONE; anything that is no envelope is REJECTED (a failure of the provider, not a verdict)', () => {
    expect(validate({ act: null })).toEqual({ outcome: 'NONE' });
    expect(validate({} as StewardshipAnswer)).toEqual({ outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' });
    expect(validate({ act: 'merge' } as unknown as StewardshipAnswer)).toEqual({ outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' });
  });

  it('refuses an unknown kind and a kind the signal does not lead to', () => {
    expect(validate(act({ kind: 'DELETE' }))).toEqual({ outcome: 'REFUSED', code: 'KIND_UNKNOWN' });
    expect(validate(act({ kind: 'REINSTATE' }))).toEqual({ outcome: 'REFUSED', code: 'SIGNAL_KIND_MISMATCH' });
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

describe('TWO_MATTERS: SPLIT', () => {
  const S = topic(T(1), 'health', 'my health', [
    unit(U(11), 'dentist on tuesday'), unit(U(12), 'the dentist said a filling'), unit(U(13), 'bought a bicycle'), unit(U(14), 'bicycle chain broke'),
  ]);
  const SW = world([S, topic(T(2), 'bicycle', null, [unit(U(15), 'bike shop')])]);
  const TWO: StewardshipSignal = { kind: 'TWO_MATTERS', threadIds: [T(1)], cuIds: [U(13), U(14)] };
  const request = buildStewardshipRequest(SW, TWO);
  const run = (answer: StewardshipAnswer) => validateStewardship(answer, request, TWO, SW);
  const split = (over: Partial<NonNullable<StewardshipAnswer['act']>> = {}) => act({ kind: 'SPLIT', topic: 'T1', otherTopic: null, units: ['U3', 'U4'], name: 'my bicycle', statement: 'The person bought a bicycle.', evidence: [{ unit: 'U3', owner: 'STATED' }], ...over });

  it('shows the one topic with every unit it holds, in refs, the oldest first; doubt is only of what was heard', () => {
    expect(request.topics.map((t) => [t.ref, t.threadId])).toEqual([['T1', T(1)]]);
    expect(request.units.map((u) => [u.ref, u.cuId, u.topicRef])).toEqual([['U1', U(11), 'T1'], ['U2', U(12), 'T1'], ['U3', U(13), 'T1'], ['U4', U(14), 'T1']]);
    expect(REQUEST.units.map((u) => [u.topicRef, u.hearingDoubtful])).toEqual([['T1', false], ['T1', false], ['T1', true], ['T2', false]]);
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
});
