import { serverAuthoredSentences } from '../model-router/model-output-release-guard';
import { SAFETY_HUMOUR_SUSPENSION_LINE } from '../interaction-preferences/interaction-preference-guidance';
import {
  CAPABILITY_CONTAINER, QANDEEL_ACTION_KINDS, QANDEEL_CAPABILITY_IDS, capabilityStates, renderCapabilityKnowledge, unknownCapabilityStates,
} from './qandeel-capability-catalogue';
import {
  QANDEEL_CALL_ACTION_GUIDANCE, QANDEEL_CAPABILITY_TRUTH_GUIDANCE, QANDEEL_IDENTITY_GUIDANCE, QANDEEL_INITIATIVE_GUIDANCE,
  QANDEEL_PREPARED_ACTION_GUIDANCE, QANDEEL_STANDING_PREFERENCE_GUIDANCE, withQandeelSelfKnowledge,
} from './qandeel-self-knowledge';

/** RECOVERY-01 Task 9 — QANDEEL's self-knowledge and the ONE capability catalogue it renders. */
describe('QANDEEL self-knowledge', () => {
  const closed = { sharedInvitation: false, sharedBirth: false, replayCreation: false, voiceNotes: false, liveCall: false, introductions: false, publicEntry: false };

  it('renders one line per capability, in catalogue order, with its state, inside the data container', () => {
    const text = renderCapabilityKnowledge(capabilityStates({ ...closed, replayCreation: true }));
    const lines = text.split('\n');
    expect(lines[0]).toBe(`<${CAPABILITY_CONTAINER}>`);
    expect(lines.at(-1)).toBe(`</${CAPABILITY_CONTAINER}>`);
    expect(lines.slice(1, -1).map((line) => /^- ([A-Z_]+) \[/u.exec(line)?.[1])).toEqual([...QANDEEL_CAPABILITY_IDS]);
    expect(text).toContain('- REPLAY [AVAILABLE]');
    expect(text).toContain('- VIDEO_EXPORT [AVAILABLE]');
    expect(text).toContain('- SHARED_WORLD [NOT_AVAILABLE]');
    expect(text).toContain('- PUBLIC_WORLD [NOT_AVAILABLE; publishing NOT_RELEASED]');
    expect(text).toContain('- CONVERSATION [AVAILABLE]');
  });

  it('never treats an unread gate as AVAILABLE; a capability with no gate stays AVAILABLE', () => {
    const states = unknownCapabilityStates();
    const ungated = new Set(['CONVERSATION', 'MY_WORLD', 'UNDERSTANDING', 'MEMORY', 'PREFERENCES']);
    for (const id of QANDEEL_CAPABILITY_IDS) expect(states[id]).toBe(ungated.has(id) ? 'AVAILABLE' : 'UNKNOWN');
    // The same split as a fully closed reading: exactly the gated capabilities depend on a gate.
    const closed = capabilityStates({ sharedInvitation: false, sharedBirth: false, replayCreation: false, voiceNotes: false, liveCall: false, introductions: false, publicEntry: false });
    for (const id of QANDEEL_CAPABILITY_IDS) expect(closed[id] === 'AVAILABLE').toBe(ungated.has(id));
  });

  it('names every action kind in the knowledge the brain reads', () => {
    const text = renderCapabilityKnowledge(capabilityStates(closed));
    for (const kind of QANDEEL_ACTION_KINDS) expect(text).toContain(kind);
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

  it('a Safety GUIDED turn: identity and capability truth only, and the humour suspension stays last', () => {
    const states = capabilityStates(closed);
    const guided = `TEXT GUIDANCE\n\n${SAFETY_HUMOUR_SUSPENSION_LINE}`;
    const text = withQandeelSelfKnowledge(guided, { capabilities: states, surface: 'TEXT', safetyGuided: true });
    expect(text).toBe(['TEXT GUIDANCE', QANDEEL_IDENTITY_GUIDANCE, QANDEEL_CAPABILITY_TRUTH_GUIDANCE, renderCapabilityKnowledge(states),
      SAFETY_HUMOUR_SUSPENSION_LINE].join('\n\n'));
    expect(text).not.toContain('[[act:');
    expect(text).not.toContain('[[pref:');
    // Total: a GUIDED guidance without the suspension is never failed; the same lines follow it, and nothing is invented.
    expect(withQandeelSelfKnowledge('TEXT GUIDANCE', { capabilities: states, surface: 'TEXT', safetyGuided: true }))
      .toBe(['TEXT GUIDANCE', QANDEEL_IDENTITY_GUIDANCE, QANDEEL_CAPABILITY_TRUTH_GUIDANCE, renderCapabilityKnowledge(states)].join('\n\n'));
  });

  it('the capability knowledge is data, not instruction: a reply may repeat it without being withheld as an echo', () => {
    const guidance = withQandeelSelfKnowledge('x', { capabilities: capabilityStates(closed), surface: 'TEXT', safetyGuided: false });
    const sentences = serverAuthoredSentences(guidance);
    expect(sentences.some((sentence) => sentence.includes('Watching a conversation again'))).toBe(false);
    // The instructions themselves stay checked for verbatim echo.
    expect(sentences.some((sentence) => sentence.startsWith('you are QANDEEL (قنديل), the intelligence'))).toBe(true);
  });

  it('scripts no reply and names no trigger word', () => {
    for (const line of [QANDEEL_IDENTITY_GUIDANCE, QANDEEL_INITIATIVE_GUIDANCE, QANDEEL_PREPARED_ACTION_GUIDANCE, QANDEEL_STANDING_PREFERENCE_GUIDANCE]) {
      expect(line).not.toMatch(/\b(say|reply|respond) ["“']/iu);
      expect(line).not.toMatch(/when (the person|they) (says|writes|types) ["“']/iu);
    }
  });
});
