import { serverAuthoredSentences } from '../model-router/model-output-release-guard';
import { SAFETY_HUMOUR_SUSPENSION_LINE } from '../interaction-preferences/interaction-preference-guidance';
import {
  CAPABILITY_CONTAINER, COMPACT_ACTION_VOCABULARY, QANDEEL_ACTION_KINDS, QANDEEL_CAPABILITY_IDS, capabilityStates, renderCapabilityKnowledge,
  unknownCapabilityStates, type CapabilityRendering,
} from './qandeel-capability-catalogue';
import {
  QANDEEL_CALL_ACTION_GUIDANCE, QANDEEL_CAPABILITY_TRUTH_GUIDANCE, QANDEEL_GUIDED_INITIATIVE_GUIDANCE, QANDEEL_IDENTITY_GUIDANCE,
  QANDEEL_INITIATIVE_GUIDANCE, QANDEEL_PREPARED_ACTION_GUIDANCE, QANDEEL_STANDING_PREFERENCE_GUIDANCE, withQandeelSelfKnowledge,
} from './qandeel-self-knowledge';

/** RECOVERY-01 Task 9 — QANDEEL's self-knowledge and the ONE capability catalogue it renders. */
describe('QANDEEL self-knowledge', () => {
  const closed = { sharedInvitation: false, sharedBirth: false, replayCreation: false, voiceNotes: false, liveCall: false, introductions: false, publicEntry: false };
  const RENDERINGS: readonly CapabilityRendering[] = ['FULL', 'COMPACT'];
  const stateLine = /^For this person now — /u;

  it('FULL: one line per capability in catalogue order, then this person\'s availability and this conversation\'s topics, inside the container', () => {
    const text = renderCapabilityKnowledge(capabilityStates({ ...closed, replayCreation: true }), { rendering: 'FULL', topics: ['مشروع التطبيق', 'التكلفة'] });
    const lines = text.split('\n');
    expect(lines[0]).toBe(`<${CAPABILITY_CONTAINER}>`);
    expect(lines.at(-1)).toBe(`</${CAPABILITY_CONTAINER}>`);
    expect(lines.slice(1, -3).map((line) => /^([A-Z_]+) — /u.exec(line)?.[1])).toEqual([...QANDEEL_CAPABILITY_IDS]);
    // v1.2: never the Human Intelligence instruction bullet (the hardening v2 C8 counts those across the guidance).
    expect(lines.filter((line) => line.startsWith('- '))).toEqual([]);
    expect(lines.at(-3)).toBe('For this person now — AVAILABLE: CONVERSATION, MY_WORLD, UNDERSTANDING, MEMORY, PREFERENCES, REPLAY, VIDEO_EXPORT; '
      + 'NOT_AVAILABLE: VOICE_NOTES, LIVE_CALL, SHARED_WORLD, PUBLIC_WORLD, INTRODUCTIONS; NOT_RELEASED: publishing on PUBLIC_WORLD.');
    expect(lines.at(-2)).toBe('Topics of this conversation, newest first: «مشروع التطبيق» · «التكلفة»');
  });

  it('COMPACT: one short line per capability, the shared action vocabulary, then the same turn state', () => {
    const states = capabilityStates({ ...closed, replayCreation: true });
    const text = renderCapabilityKnowledge(states, { rendering: 'COMPACT' });
    const lines = text.split('\n');
    expect(lines.slice(1, 1 + QANDEEL_CAPABILITY_IDS.length).map((line) => /^([A-Z_]+): /u.exec(line)?.[1])).toEqual([...QANDEEL_CAPABILITY_IDS]);
    expect(lines.filter((line) => line.startsWith('- '))).toEqual([]);
    expect(text).toContain(`\n${COMPACT_ACTION_VOCABULARY}\n`);
    expect(lines.at(-2)).toBe('Topics of this conversation: none yet.');
    expect(lines.at(-3)).toBe(renderCapabilityKnowledge(states, { rendering: 'FULL' }).split('\n').at(-3));
    // Genuinely smaller.
    expect(Buffer.byteLength(text)).toBeLessThan(Buffer.byteLength(renderCapabilityKnowledge(states, { rendering: 'FULL' })) * 0.75);
  });

  it('never treats an unread gate as AVAILABLE; a capability with no gate stays AVAILABLE', () => {
    const states = unknownCapabilityStates();
    const ungated = new Set(['CONVERSATION', 'MY_WORLD', 'UNDERSTANDING', 'MEMORY', 'PREFERENCES']);
    for (const id of QANDEEL_CAPABILITY_IDS) expect(states[id]).toBe(ungated.has(id) ? 'AVAILABLE' : 'UNKNOWN');
    expect(renderCapabilityKnowledge(states)).toContain('UNKNOWN: VOICE_NOTES, LIVE_CALL, SHARED_WORLD, PUBLIC_WORLD, REPLAY, VIDEO_EXPORT, INTRODUCTIONS;');
    const shut = capabilityStates(closed);
    for (const id of QANDEEL_CAPABILITY_IDS) expect(shut[id] === 'AVAILABLE').toBe(ungated.has(id));
  });

  // Closure (FIX-4): the original false success ("I forgot it") — a reply never claims or promises a Memory mutation; the
  // app's own command (0128) carries it out and answers with what actually happened.
  it('MEMORY: the reply never says or promises that something is forgotten, corrected or saved', () => {
    const line = renderCapabilityKnowledge(capabilityStates(closed), { rendering: 'FULL' }).split('\n').find((l) => l.startsWith('MEMORY — '));
    expect(line).toContain('the app itself carries it out and answers them with what actually happened');
    expect(line).toContain('whenever you are the one replying, nothing was remembered, corrected or forgotten in this turn');
    expect(line).toContain('Never say that something is forgotten, corrected or saved, and never promise that it will be');
  });

  it('names every action kind in the knowledge the brain reads, in both renderings', () => {
    for (const rendering of RENDERINGS) {
      const text = renderCapabilityKnowledge(capabilityStates(closed), { rendering });
      for (const kind of QANDEEL_ACTION_KINDS) expect([rendering, kind, text.includes(kind)]).toEqual([rendering, kind, true]);
    }
  });

  it('names only well-formed topics, at most eight, quoted as data', () => {
    const topics = ['واحد', 'with <tag>', '[[act:X]]', 'ا'.repeat(61), 'اتنين', ...Array.from({ length: 10 }, (_, i) => `t${i}`)];
    const line = renderCapabilityKnowledge(capabilityStates(closed), { topics }).split('\n').at(-2)!;
    expect(line).toBe('Topics of this conversation, newest first: «واحد» · «اتنين» · «t0» · «t1» · «t2» · «t3» · «t4» · «t5»');
  });

  it('everything before the turn state is the same from turn to turn (a cacheable prefix)', () => {
    for (const rendering of RENDERINGS) {
      const a = withQandeelSelfKnowledge('TEXT GUIDANCE', { capabilities: capabilityStates(closed), surface: 'TEXT', safetyGuided: false, rendering, topics: [] });
      const b = withQandeelSelfKnowledge('TEXT GUIDANCE', { capabilities: unknownCapabilityStates(), surface: 'TEXT', safetyGuided: false, rendering, topics: ['مشروع'] });
      const cut = (text: string) => text.slice(0, text.search(/\nFor this person now — /u));
      expect(cut(a)).toBe(cut(b));
      expect(a).not.toBe(b);
      expect(cut(a).length).toBeGreaterThan(a.length * 0.8);
    }
  });

  it('follows the text guidance unchanged, in the fixed order; the call line only on a call', () => {
    const states = capabilityStates(closed);
    const base = 'TEXT GUIDANCE';
    const text = withQandeelSelfKnowledge(base, { capabilities: states, surface: 'TEXT', safetyGuided: false });
    expect(text).toBe([base, QANDEEL_IDENTITY_GUIDANCE, QANDEEL_INITIATIVE_GUIDANCE, QANDEEL_CAPABILITY_TRUTH_GUIDANCE,
      QANDEEL_PREPARED_ACTION_GUIDANCE, QANDEEL_STANDING_PREFERENCE_GUIDANCE, renderCapabilityKnowledge(states)].join('\n\n'));
    expect(withQandeelSelfKnowledge(base, { capabilities: states, surface: 'VOICE_NOTE', safetyGuided: false })).toBe(text);
    const call = withQandeelSelfKnowledge(base, { capabilities: states, surface: 'CALL', safetyGuided: false });
    expect(call).toBe(text.replace(`\n\n<${CAPABILITY_CONTAINER}>\n`, `\n\n${QANDEEL_CALL_ACTION_GUIDANCE}\n\n<${CAPABILITY_CONTAINER}>\n`));
  });

  it('a Safety GUIDED turn: identity, attention without suggestion, capability truth; the humour suspension stays last', () => {
    const states = capabilityStates(closed);
    const guided = `TEXT GUIDANCE\n\n${SAFETY_HUMOUR_SUSPENSION_LINE}`;
    const text = withQandeelSelfKnowledge(guided, { capabilities: states, surface: 'TEXT', safetyGuided: true });
    expect(text).toBe(['TEXT GUIDANCE', QANDEEL_IDENTITY_GUIDANCE, QANDEEL_GUIDED_INITIATIVE_GUIDANCE, QANDEEL_CAPABILITY_TRUTH_GUIDANCE,
      renderCapabilityKnowledge(states), SAFETY_HUMOUR_SUSPENSION_LINE].join('\n\n'));
    expect(text).not.toContain('[[act:');
    expect(text).not.toContain('[[pref:');
    // Total: a GUIDED guidance without the suspension is never failed; the same lines follow it, and nothing is invented.
    expect(withQandeelSelfKnowledge('TEXT GUIDANCE', { capabilities: states, surface: 'TEXT', safetyGuided: true }))
      .toBe(['TEXT GUIDANCE', QANDEEL_IDENTITY_GUIDANCE, QANDEEL_GUIDED_INITIATIVE_GUIDANCE, QANDEEL_CAPABILITY_TRUTH_GUIDANCE, renderCapabilityKnowledge(states)].join('\n\n'));
  });

  it('the capability knowledge is data, not instruction: a reply may repeat it without being withheld as an echo', () => {
    for (const rendering of RENDERINGS) {
      const guidance = withQandeelSelfKnowledge('x', { capabilities: capabilityStates(closed), surface: 'TEXT', safetyGuided: false, rendering, topics: ['مشروع التطبيق'] });
      const sentences = serverAuthoredSentences(guidance);
      expect(sentences.some((sentence) => sentence.includes('watching a conversation again') || sentence.includes('Watching a conversation again'))).toBe(false);
      expect(sentences.some((sentence) => sentence.includes('مشروع التطبيق'))).toBe(false);
      // The instructions themselves stay checked for verbatim echo.
      expect(sentences.some((sentence) => sentence.startsWith('you are QANDEEL (قنديل), the intelligence'))).toBe(true);
    }
  });

  it('v1.1 copy: initiative has no quota; prepared actions tell creative wording from invented identifiers; preferences cite the person', () => {
    expect(QANDEEL_INITIATIVE_GUIDANCE).not.toContain('Most replies need no initiative');
    expect(QANDEEL_INITIATIVE_GUIDANCE).not.toMatch(/\b(most|rarely|seldom|at most \d|once every)\b/iu);
    expect(QANDEEL_PREPARED_ACTION_GUIDANCE).toContain('freely and creatively');
    expect(QANDEEL_PREPARED_ACTION_GUIDANCE).toContain('never invent a person, a fact about someone, contact details or any identifier');
    expect(QANDEEL_STANDING_PREFERENCE_GUIDANCE).toContain('[[pref:FIELD=VALUE | said: their words]]');
    expect(QANDEEL_CALL_ACTION_GUIDANCE).toContain('appears quietly on the call screen once your reply has been heard to the end');
  });

  it('scripts no reply and names no trigger word', () => {
    for (const line of [QANDEEL_IDENTITY_GUIDANCE, QANDEEL_INITIATIVE_GUIDANCE, QANDEEL_PREPARED_ACTION_GUIDANCE, QANDEEL_STANDING_PREFERENCE_GUIDANCE,
      QANDEEL_GUIDED_INITIATIVE_GUIDANCE]) {
      expect(line).not.toMatch(/\b(say|reply|respond) ["“']/iu);
      expect(line).not.toMatch(/when (the person|they) (says|writes|types) ["“']/iu);
    }
  });
});
