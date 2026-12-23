import {
  buildPersonalInstructions, PERSONAL_ALWAYS_TRUE, PERSONAL_CHARACTER, PERSONAL_DATA_FIELDS, PERSONAL_IDENTITY, PERSONAL_INITIATIVE, PERSONAL_LANGUAGE,
  type PersonalInstructionInput,
} from '../conversation/personal-reply-instructions';
import { renderAboutThisPerson } from '../model-router/personal-request';
import { SAFETY_HUMOUR_SUSPENSION_LINE } from '../interaction-preferences/interaction-preference-guidance';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import { serverAuthoredSentences } from '../model-router/model-output-release-guard';
import {
  ANDEEL_ACTION_SPECS, ANDEEL_ACTION_KINDS, ANDEEL_CAPABILITY_IDS, CAPABILITY_CONTAINER, capabilityStates, MAX_TOPICS_NAMED, namedTopics,
  renderCapabilityKnowledge, unknownCapabilityStates,
} from './andeel-capability-catalogue';
import {
  ANDEEL_CALL_ACTION_GUIDANCE, ANDEEL_CAPABILITY_TRUTH_GUIDANCE, ANDEEL_GUIDED_INITIATIVE_GUIDANCE, ANDEEL_PREPARED_ACTION_GUIDANCE,
  ANDEEL_STANDING_PREFERENCE_GUIDANCE,
} from './andeel-self-knowledge';

/** RECOVERY-01 Task 9, as ISR-01 Stage 5 (CA-S5-01) carries it: ANDEEL's self-knowledge and the ONE capability catalogue. */
describe('ANDEEL self-knowledge', () => {
  const closed = { sharedInvitation: false, sharedBirth: false, replayCreation: false, voiceNotes: false, liveCall: false, introductions: false, publicEntry: false };
  const open = Object.fromEntries(Object.keys(closed).map((name) => [name, true])) as typeof closed;
  const instructions = (more: Partial<PersonalInstructionInput> = {}) => buildPersonalInstructions({
    preferences: DEFAULT_INTERACTION_PREFERENCES, safetyGuided: false, surface: 'TEXT', capabilities: capabilityStates(closed), ...more,
  });
  const entry = (text: string, id: string) => text.split('\n').find((line) => line.startsWith(`${id} — `) || line.startsWith(`${id}: `))!;

  describe('the catalogue is rendered by this person\'s availability', () => {
    it('one line per capability in catalogue order, then this person\'s availability, inside the container', () => {
      const lines = renderCapabilityKnowledge(capabilityStates({ ...closed, replayCreation: true })).split('\n');
      expect(lines[0]).toBe(`<${CAPABILITY_CONTAINER}>`);
      expect(lines.at(-1)).toBe(`</${CAPABILITY_CONTAINER}>`);
      expect(lines.slice(1, -2).map((line) => /^([A-Z_]+)(?: — |: )/u.exec(line)?.[1])).toEqual([...ANDEEL_CAPABILITY_IDS]);
      // v1.2: never the Human Intelligence instruction bullet (the hardening v2 C8 counts those across the guidance).
      expect(lines.filter((line) => line.startsWith('- '))).toEqual([]);
      expect(lines.at(-2)).toBe('For this person now — AVAILABLE: CONVERSATION, MY_WORLD, UNDERSTANDING, MEMORY, PREFERENCES, REPLAY, VIDEO_EXPORT; '
        + 'NOT_AVAILABLE: VOICE_NOTES, LIVE_CALL, SHARED_WORLD, PUBLIC_WORLD, INTRODUCTIONS; NOT_RELEASED: publishing on PUBLIC_WORLD.');
    });

    it('an available capability carries its full knowledge and its actions; any other its short line and no action grammar', () => {
      const all = renderCapabilityKnowledge(capabilityStates(open));
      for (const kind of ANDEEL_ACTION_KINDS) {
        const capability = ANDEEL_ACTION_SPECS[kind].capability;
        const line = entry(all, capability);
        expect([kind, line.includes(' Actions: '), line.split(' Actions: ')[1]?.includes(kind)]).toEqual([kind, true, true]);
      }
      const none = renderCapabilityKnowledge(Object.fromEntries(ANDEEL_CAPABILITY_IDS.map((id) => [id, 'NOT_AVAILABLE'])) as never);
      for (const id of ANDEEL_CAPABILITY_IDS) {
        expect(entry(all, id).startsWith(`${id} — `)).toBe(true);
        expect(entry(none, id).startsWith(`${id}: `)).toBe(true); // it still exists for ANDEEL, who can say it is not available
        expect(entry(none, id).length).toBeLessThan(entry(all, id).length);
      }
      expect(none).not.toContain('Actions:');
      expect(none).not.toMatch(/OPEN_|SHARED_WORLD_INVITE|PUBLIC_DRAFT|\[\[/u);
    });

    it('UNKNOWN is never read as available, in the line or in the knowledge', () => {
      const states = unknownCapabilityStates();
      const ungated = new Set(['CONVERSATION', 'MY_WORLD', 'UNDERSTANDING', 'MEMORY', 'PREFERENCES']);
      const text = renderCapabilityKnowledge(states);
      for (const id of ANDEEL_CAPABILITY_IDS) {
        expect(states[id]).toBe(ungated.has(id) ? 'AVAILABLE' : 'UNKNOWN');
        expect(entry(text, id).startsWith(ungated.has(id) ? `${id} — ` : `${id}: `)).toBe(true);
      }
      expect(text).toContain('UNKNOWN: VOICE_NOTES, LIVE_CALL, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS;');
      const shut = capabilityStates(closed);
      for (const id of ANDEEL_CAPABILITY_IDS) expect(shut[id] === 'AVAILABLE').toBe(ungated.has(id));
    });

    it('changes only when the availability does (part of the cacheable prefix): it names no topic', () => {
      expect(renderCapabilityKnowledge(capabilityStates(closed))).toBe(renderCapabilityKnowledge(capabilityStates(closed)));
      expect(renderCapabilityKnowledge(capabilityStates(closed))).not.toContain('Topics of this conversation');
    });

    // Closure (FIX-4): the original false success ("I forgot it") — a reply never claims a Memory change that did not happen.
    it('MEMORY: only <now> shows what was saved, corrected or forgotten; a forgetting is confirmed, a correction needs no confirmation', () => {
      const line = entry(renderCapabilityKnowledge(capabilityStates(closed)), 'MEMORY');
      expect(line).toContain('Say that something was saved, corrected or forgotten only when <now> shows it');
      expect(line).toContain('when they want something forgotten and it is not yet done, ask them to confirm');
      expect(line).toContain('What the person corrects or says has changed needs no confirmation: the app can update it from their message after your reply');
      expect(line).not.toContain('or a specific item changed');
      expect(line).toContain('[[mem:FORGET | item: its handle or their words | said: their words]]');
      expect(line).toContain('[[mem:CORRECT | item: its handle or their words | to: the statement as it should now read | said: their words]]');
      expect(line).toContain('The app carries out such a line only when they confirm and it is able to, and it tells them what actually happened');
      const withheld = renderCapabilityKnowledge({ ...capabilityStates(closed), MEMORY: 'NOT_AVAILABLE' });
      expect(entry(withheld, 'MEMORY')).toBe('MEMORY: what you carry forward for this person, when they have allowed it; it is not available to them now.');
      expect(withheld).not.toContain('[[mem:');
    });
  });

  it('names only well-formed topics, at most eight, newest first', () => {
    const topics = ['واحد', 'with <tag>', '[[act:X]]', 'ا'.repeat(61), 'اتنين', ...Array.from({ length: 10 }, (_, i) => `t${i}`)];
    expect(MAX_TOPICS_NAMED).toBe(8);
    expect(namedTopics(topics)).toEqual(['واحد', 'اتنين', 't0', 't1', 't2', 't3', 't4', 't5']);
  });

  it('the Personal instructions carry them once each, in the fixed order; the call line only on a call', () => {
    const order = [PERSONAL_IDENTITY, PERSONAL_INITIATIVE, ANDEEL_CAPABILITY_TRUTH_GUIDANCE, ANDEEL_PREPARED_ACTION_GUIDANCE, ANDEEL_STANDING_PREFERENCE_GUIDANCE,
      renderCapabilityKnowledge(capabilityStates(closed))];
    for (const surface of ['TEXT', 'VOICE_NOTE', 'CALL'] as const) {
      const text = instructions({ surface });
      const at = order.map((part) => text.indexOf(part));
      expect(at).not.toContain(-1);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
      for (const part of order) expect(text.split(part)).toHaveLength(2);
      expect(text.includes(ANDEEL_CALL_ACTION_GUIDANCE)).toBe(surface === 'CALL');
      expect(text).not.toContain(ANDEEL_GUIDED_INITIATIVE_GUIDANCE);
    }
  });

  it('a Safety GUIDED turn: identity, attention without suggestion, capability truth; the humour suspension stays last', () => {
    for (const surface of ['TEXT', 'VOICE_NOTE', 'CALL'] as const) {
      const text = instructions({ surface, safetyGuided: true });
      for (const kept of [PERSONAL_IDENTITY, ANDEEL_GUIDED_INITIATIVE_GUIDANCE, ANDEEL_CAPABILITY_TRUTH_GUIDANCE]) expect(text).toContain(kept);
      for (const gone of [PERSONAL_INITIATIVE, ANDEEL_PREPARED_ACTION_GUIDANCE, ANDEEL_STANDING_PREFERENCE_GUIDANCE, ANDEEL_CALL_ACTION_GUIDANCE]) expect(text).not.toContain(gone);
      expect(text).not.toContain('[[act:');
      expect(text).not.toContain('[[pref:');
      expect(text.endsWith(`\n\n${SAFETY_HUMOUR_SUSPENSION_LINE}`)).toBe(true);
      expect(text.split(SAFETY_HUMOUR_SUSPENSION_LINE)).toHaveLength(2);
    }
  });

  it('the capability knowledge is data, not instruction: a reply may repeat it without being withheld as an echo', () => {
    const sentences = serverAuthoredSentences(instructions({ capabilities: capabilityStates(open) }));
    expect(sentences.some((sentence) => /watching a conversation again/iu.test(sentence))).toBe(false);
    // The instructions themselves stay checked for verbatim echo.
    expect(sentences.some((sentence) => sentence.startsWith('You are ANDEEL (أنديل), the intelligence'))).toBe(true);
  });

  // The instructions NAME the containers in prose; a container named is not a container opened.
  it('every instruction paragraph stays protected from verbatim echo, though the text names the containers it describes', () => {
    const sentences = serverAuthoredSentences(`${instructions()}\n\nSafety guidance for this turn:\nThis is a server-authored safety sentence that must never be repeated.${renderAboutThisPerson([{ h: 'm1', statement: 'x', about: 'USER', kind: 'STATED', state: 'CURRENT' }])}`);
    const own = (part: string) => serverAuthoredSentences(part);
    for (const [name, part] of Object.entries({
      PERSONAL_IDENTITY, PERSONAL_CHARACTER, PERSONAL_ALWAYS_TRUE, PERSONAL_LANGUAGE, PERSONAL_INITIATIVE, ANDEEL_CAPABILITY_TRUTH_GUIDANCE,
      ANDEEL_PREPARED_ACTION_GUIDANCE, ANDEEL_STANDING_PREFERENCE_GUIDANCE, PERSONAL_DATA_FIELDS,
      SAFETY: 'This is a server-authored safety sentence that must never be repeated.',
    })) expect([name, own(part).filter((sentence) => !sentences.includes(sentence))]).toEqual([name, []]);
  });

  it('initiative has no quota; prepared actions tell creative wording from invented identifiers; preferences cite the person', () => {
    expect(PERSONAL_INITIATIVE).not.toMatch(/\b(most|rarely|seldom|at most \d|once every)\b/iu);
    expect(ANDEEL_PREPARED_ACTION_GUIDANCE).toContain('freely and creatively');
    expect(ANDEEL_PREPARED_ACTION_GUIDANCE).toContain('never invent a person, a fact about someone, contact details or any identifier');
    expect(ANDEEL_STANDING_PREFERENCE_GUIDANCE).toContain('[[pref:FIELD=VALUE | said: their words]]');
    expect(ANDEEL_CALL_ACTION_GUIDANCE).toContain('appears quietly on the call screen once your reply has been heard to the end');
  });

  it('scripts no reply and names no trigger word', () => {
    for (const line of [PERSONAL_IDENTITY, PERSONAL_INITIATIVE, ANDEEL_PREPARED_ACTION_GUIDANCE, ANDEEL_STANDING_PREFERENCE_GUIDANCE, ANDEEL_GUIDED_INITIATIVE_GUIDANCE]) {
      expect(line).not.toMatch(/\b(say|reply|respond) ["“']/iu);
      expect(line).not.toMatch(/when (the person|they) (says|writes|types) ["“']/iu);
    }
  });
});
