import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { capabilityStates, renderCapabilityKnowledge } from '../capabilities/andeel-capability-catalogue';
import { OPEN_MEMORY_QUESTION_GUIDANCE } from '../conversation/open-memory-question';
import { FORGETTING_CONSENT_INSTRUCTIONS } from '../memory/forgetting-consent.service';
import { REFLECTION_INSTRUCTIONS, REFLECTION_INSTRUCTIONS_COME_BACK } from '../reflection/reflection.request';
import { SENSITIVE_INFERENCE_INSTRUCTION } from './sensitive-inference';

// Protection & Memory Control: what Luna is told is the Product Owner's wording, word for word (2026-12-28), read from the approved document and never from the code.
const document = readFileSync(join(__dirname, '../../../../docs/protection-memory-control/ANDEEL_LUNA_WORDING_FOR_APPROVAL_v1.md'), 'utf8').replace(/\r\n/gu, '\n');
const [w1, w2, w3, w4, w5, ...more] = [...document.matchAll(/^> (.+)$/gmu)].map((match) => match[1]!);

it('W1 to W5 reach Luna exactly as approved, and what they replaced is gone', () => {
  expect(more).toEqual([]);
  for (const text of [REFLECTION_INSTRUCTIONS, REFLECTION_INSTRUCTIONS_COME_BACK]) {
    expect(text.split(w1!)).toHaveLength(2);
    expect(text).not.toContain('or leave it out when it still holds');
  }
  expect(w1).toContain('changed tells you what changed beneath the item: was and now are its authorized words before and after, and over means that it no longer holds; where changed is missing, what changed cannot be told.');
  expect(OPEN_MEMORY_QUESTION_GUIDANCE).toBe(w2);
  expect(FORGETTING_CONSENT_INSTRUCTIONS).toBe(w5);
  expect(w3).toBe("What they tell you about someone else belongs to that person's story. It may help you understand their relationship and life together, but do not attribute it to the person speaking without independent evidence.");
  expect(SENSITIVE_INFERENCE_INSTRUCTION.split(w3!)).toHaveLength(2);
  const capabilities = renderCapabilityKnowledge(capabilityStates({ sharedInvitation: false, sharedBirth: false, replayCreation: false, voiceNotes: false, liveCall: false, introductions: false, publicEntry: false }));
  expect(capabilities.split(w4!)).toHaveLength(2);
  expect(capabilities).not.toContain('There is no page for editing it.');
});
