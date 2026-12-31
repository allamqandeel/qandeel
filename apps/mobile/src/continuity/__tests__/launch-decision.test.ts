/** R3 WP3 (`QAN-BL-CONV-02`, contract V2 §5.1) — what a new opening opens, from what the phone holds. */
import { EMPTY_CONTINUITY } from '../continuity-store';
import { decideLaunch, type LaunchFacts } from '../launch-decision';

const decide = (facts: Partial<LaunchFacts>) => decideLaunch({ held: EMPTY_CONTINUITY, stillRunning: null, voiceWork: new Set(), newId: () => 'new', ...facts });
const last = { ...EMPTY_CONTINUITY, lastOpen: 'last', previous: 'last' };

it('a recording not sent, or not answered yet, brings its own conversation back; one of another conversation does not', () => {
  expect(decide({ held: last, voiceWork: new Set(['last']) })).toEqual({ kind: 'OPEN', sessionId: 'last' });
  expect(decide({ held: last, voiceWork: new Set(['older']) })).toEqual({ kind: 'EMPTY', sessionId: 'new' });
});

it('a recording made in a conversation whose record was only asked for finishes that start, under the same id', () => {
  const held = { ...EMPTY_CONTINUITY, lastOpen: 'begun', notStarted: { sessionId: 'begun', requested: true } };
  expect(decide({ held, voiceWork: new Set(['begun']) })).toEqual({ kind: 'FINISH_START', sessionId: 'begun' });
  expect(decide({ held })).toEqual({ kind: 'EMPTY', sessionId: 'new' });
});

it('nothing unfinished is a new conversation; the app still running is the same one, a call in it included', () => {
  expect(decide({ held: last })).toEqual({ kind: 'EMPTY', sessionId: 'new' });
  expect(decide({ held: last, stillRunning: { sessionId: 'last', started: true } })).toEqual({ kind: 'OPEN', sessionId: 'last' });
});
