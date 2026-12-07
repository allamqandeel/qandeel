import { IncrementalReleaseGuard } from '../model-router/incremental-release-guard';
import { capabilityStates } from '../capabilities/qandeel-capability-catalogue';
import { MAX_MARKER_CONTENT, REPLY_INTENT_HOLD_LIMIT, assertNoReplyIntentMarkup, stripReplyIntentMarkup } from './reply-intent-markup';
import { validateActionProposal, validatePreferenceChanges } from './reply-intents';

// RECOVERY-01 Task 9 v1.2 (FIX-2, the Product Owner's directive §5): conversational delivery and internal action
// execution are independently recoverable. An invalid action or preference marker is never acted on and never shown,
// spoken or stored; it no longer withholds the valid reply in front of it. Where the boundary is uncertain (an opener
// inside a word), the existing protection stands.

const OPEN = capabilityStates({ sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: true, liveCall: true, introductions: true, publicEntry: true });
const SPEECH = '[[speech:ar-EG | warm]]\n';
const REPLY = 'تمام، فكرة حلوة. كتبتلك بداية تقدر تكمّلها وتعدّلها براحتك قبل أي خطوة.';
const DRAFT_TEXT = `${'فقرة أولى عن الموضوع، '.repeat(40)}\n\n${'فقرة تانية فيها التفاصيل، '.repeat(30)}`.trim();

function* chunks(text: string, size: number): Generator<string> {
  for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size);
}
function stream(raw: string, size: number) {
  const guard = new IncrementalReleaseGuard({ serverGuidance: '', safetyGuided: false });
  const pieces: string[] = [];
  for (const chunk of chunks(raw, size)) {
    const piece = guard.push(chunk);
    if (piece) pieces.push(piece);
  }
  return { pieces, outcome: guard.end() };
}
const ok = (raw: string) => {
  const result = stripReplyIntentMarkup(raw);
  if (result.kind !== 'OK') throw new Error(`expected OK, got ${result.reason}`);
  return result;
};
const SIZES = [1, 2, 3, 7, 16, 64, 4096];

describe('reply intent recovery (RECOVERY-01 Task 9 v1.2, FIX-2)', () => {
  it('a valid reply with a valid action: the reply stands and the action is used', () => {
    const raw = `${SPEECH}${REPLY}\n[[act:OPEN_MY_WORLD]]`;
    for (const size of SIZES) {
      const { pieces, outcome } = stream(raw, size);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind !== 'COMPLETE') continue;
      expect(outcome.text).toBe(REPLY);
      expect(pieces.join('') + outcome.tail).toBe(REPLY);
      expect(outcome.intents).toEqual({ action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [] });
    }
  });

  it('a valid reply with an invalid action (unknown kind, foreign field): the reply stands, the action is never used', () => {
    for (const marker of ['[[act:DELETE_MEMORIES]]', '[[act:OPEN_MY_WORLD | url: https://example.test]]', '[[act:REPLAY | part: everything]]']) {
      const { outcome } = stream(`${REPLY}\n${marker}`, 5);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind !== 'COMPLETE') continue;
      expect(outcome.text).toBe(REPLY);
      expect(outcome.intents.action).not.toBeNull();
      expect(validateActionProposal(outcome.intents.action!, OPEN).ok).toBe(false);
    }
  });

  it('a valid reply with malformed preference metadata: the reply stands, nothing is changed', () => {
    for (const marker of ['[[pref:HUMOUR]]', '[[pref:HUMOUR=DECLINED]]', '[[pref:VOLUME=LOUD | said: علّي صوتك]]', '[[pref:HUMOUR=DECLINED | said: من غير\nهزار']) {
      const { outcome } = stream(`${REPLY}\n${marker}`, 3);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind !== 'COMPLETE') continue;
      expect(outcome.text).toBe(REPLY);
      expect(validatePreferenceChanges(outcome.intents.preferences).changes).toEqual([]);
    }
  });

  it('an oversized internal marker is dropped whole; the reply before it stands', () => {
    const marker = `[[act:PUBLIC_DRAFT | title: عنوان | text: ${'ا'.repeat(MAX_MARKER_CONTENT)}]]`;
    for (const size of [7, 64, 4096]) {
      const { pieces, outcome } = stream(`${REPLY}\n${marker}`, size);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind !== 'COMPLETE') continue;
      expect(outcome.text).toBe(REPLY);
      expect(pieces.join('')).not.toMatch(/\[\[|act:|ااااا/u);
      expect(outcome.intents).toEqual({ action: null, preferences: [], rejectedActions: 1 });
    }
  });

  it('a multi-paragraph Public draft travels as one marker (the 2000-character draft restored)', () => {
    const marker = `[[act:PUBLIC_DRAFT | title: هل التعلم الذاتي يكفي؟ | text: ${DRAFT_TEXT}]]`;
    expect(DRAFT_TEXT.length).toBeGreaterThan(700);
    expect(DRAFT_TEXT).toContain('\n');
    for (const size of SIZES) {
      const { pieces, outcome } = stream(`${SPEECH}${REPLY}\n${marker}`, size);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind !== 'COMPLETE') continue;
      expect(outcome.text).toBe(REPLY);
      expect(pieces.join('')).not.toMatch(/\[\[|فقرة/u);
      expect(outcome.intents.action?.fields.text).toBe(DRAFT_TEXT);
      const validated = validateActionProposal(outcome.intents.action!, OPEN);
      expect(validated.ok && validated.proposal.params.text).toBe(DRAFT_TEXT);
    }
  });

  it('an incomplete marker at stream termination is dropped, the reply kept, the lost action counted', () => {
    for (const cut of ['[[act:', '[[act:PUBLIC_DRAFT | title: x | text: بداية', '[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: خليك']) {
      for (const size of [1, 5, 64]) {
        const { outcome } = stream(`${REPLY}\n${cut}`, size);
        expect(outcome).toEqual(expect.objectContaining({ kind: 'COMPLETE', text: REPLY }));
        if (outcome.kind === 'COMPLETE') expect(outcome.intents.action).toBeNull();
      }
    }
  });

  it('a marker split across stream chunks at every position is never released and is decided as a whole', () => {
    const raw = `${REPLY}\n[[act:REPLAY | part: recent | exchanges: 3]]`;
    for (let split = 1; split < raw.length; split += 1) {
      const guard = new IncrementalReleaseGuard({ serverGuidance: '', safetyGuided: false });
      const pieces = [guard.push(raw.slice(0, split)), guard.push(raw.slice(split))].filter(Boolean);
      const outcome = guard.end();
      expect(pieces.join('')).not.toMatch(/\[|act:|REPLAY/u);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind === 'COMPLETE') expect(outcome.intents.action).toEqual({ kind: 'REPLAY', fields: { part: 'recent', exchanges: '3' } });
    }
  });

  it('an invalid marker after already released speech: what was released stands, nothing of the marker is released', () => {
    const spoken = 'الجملة الأولى خلصت هنا. والتانية كمان خلصت هنا. والتالتة كمان.';
    const raw = `${spoken}\n[[act:PUBLIC_DRAFT | title: x | text: سطر\n${'كلام '.repeat(600)}`;
    for (const size of [3, 16]) {
      const { pieces, outcome } = stream(raw, size);
      expect(pieces.length).toBeGreaterThan(0);
      expect(pieces.join('')).not.toMatch(/\[|كلام/u);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind !== 'COMPLETE') continue;
      expect(outcome.text).toBe(spoken);
      expect(pieces.join('') + outcome.tail).toBe(spoken);
      expect(outcome.intents.rejectedActions).toBe(1);
    }
  });

  it('attempted leakage: words after an unproven opener are never released, shown or stored; an opener inside a word still withholds', () => {
    const raw = `${REPLY}\n[[act:OPEN_MY_WORLD | note: secret line\nsecond line`;
    const { pieces, outcome } = stream(raw, 4);
    expect(outcome.kind).toBe('COMPLETE');
    if (outcome.kind === 'COMPLETE') {
      expect(outcome.text).toBe(REPLY);
      expect(() => assertNoReplyIntentMarkup(outcome.text)).not.toThrow();
    }
    expect(pieces.join('')).not.toMatch(/secret|second|\[\[/u);
    const inWord = stream(`${REPLY} كلمة[[act:OPEN_MY_WORLD\nذيل`, 4).outcome;
    expect(inWord.kind === 'WITHHELD' || inWord.kind === 'WITHHELD_TAIL').toBe(true);
    // The internal container is still the whole-candidate guard's, on the WHOLE raw reply: an echo anywhere — in the
    // text or inside a broken marker — withholds as before (the recovery never weakens it).
    for (const echo of [`<qandeel_capabilities>\n${REPLY}`, `${REPLY}\n[[act:OPEN_MY_WORLD | note: <qandeel_capabilities> x\ny`]) {
      const container = stream(echo, 4).outcome;
      expect(container.kind === 'WITHHELD' || container.kind === 'WITHHELD_TAIL').toBe(true);
    }
  });

  it('with Task 8 speech markup: the performance direction is kept, the broken intent tail is dropped', () => {
    const raw = `${SPEECH}${REPLY}\n[[speech:calm]]\nوجملة أخيرة.\n[[act:SHARED_WORLD_INVITE | name: بيتنا\n| purpose: اتنين`;
    for (const size of [2, 9, 64]) {
      const { outcome } = stream(raw, size);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind !== 'COMPLETE') continue;
      expect(outcome.text).toBe(`${REPLY}\nوجملة أخيرة.`);
      expect(outcome.performance.language).toBe('ar-EG');
      expect(outcome.performance.directions.length).toBeGreaterThan(0);
      expect(outcome.intents).toEqual({ action: null, preferences: [], rejectedActions: 1 });
    }
  });

  it('normal streaming and early audio: sentences before a marker are released while it streams', () => {
    const raw = `${REPLY} وجملة تانية كاملة كمان.\n[[act:PUBLIC_DRAFT | title: عنوان | text: ${DRAFT_TEXT}]]`;
    const guard = new IncrementalReleaseGuard({ serverGuidance: '', safetyGuided: false });
    const firstSentenceEnd = raw.indexOf('.') + 3;
    const released = guard.push(raw.slice(0, firstSentenceEnd));
    expect(released.length).toBeGreaterThan(0);
    // The whole draft (longer than the old 720 hold) does not stop early release: it is held, then decided.
    expect(DRAFT_TEXT.length + 60).toBeLessThan(REPLY_INTENT_HOLD_LIMIT);
    guard.push(raw.slice(firstSentenceEnd));
    expect(guard.earlyReleaseStop).toBeNull();
    const outcome = guard.end();
    expect(outcome.kind).toBe('COMPLETE');
    if (outcome.kind === 'COMPLETE') expect(released + guard.releasedText.slice(released.length) + outcome.tail).toBe(outcome.text);
  });

  it('the non-streaming path decides exactly as the stream does', () => {
    for (const raw of [`${REPLY}\n[[act:OPEN_MY_WORLD`, `${REPLY}\n[[act:PUBLIC_DRAFT | title: x | text: ${DRAFT_TEXT}]]`, `${REPLY} [[pref:HUMOUR=DECLINED | said: لا]]`]) {
      const whole = ok(raw);
      const { outcome } = stream(raw, 6);
      expect(outcome.kind).toBe('COMPLETE');
      if (outcome.kind === 'COMPLETE') {
        expect(outcome.text).toBe(whole.text);
        expect(outcome.intents).toEqual(whole.intents);
      }
    }
  });
});
