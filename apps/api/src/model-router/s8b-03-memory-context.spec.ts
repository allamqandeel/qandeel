// S8B-03 (CP1, E5 / A15): the foreground reply's memory section - the sixth model boundary. A MACHINE_ASR item carries its
// source and typed confirmation and brings M-01; a section without one is byte for byte the section before S8B-03.
import { composeServerGuidance, type ModelRouterMemoryContext } from './model-router.types';
import { MACHINE_ASR_SOURCE_GUIDANCE } from '../memory/machine-asr-model-copy';

const typed: ModelRouterMemoryContext = { type: 'PERSONAL_FACT', content: 'أنا ساكن في طنطا', source: 'USER_STATED' };
const voiced: ModelRouterMemoryContext = { type: 'PERSONAL_FACT', content: 'أنا بحب الرسم', source: 'MACHINE_ASR', confirmedByTyping: true };

const section = (memoryContext: ModelRouterMemoryContext[]) => composeServerGuidance({ behavioralGuidance: '', memoryContext });

describe('S8B-03 foreground memory context (E5)', () => {
  it('a typed section carries no MACHINE_ASR line', () => {
    expect(section([typed])).not.toContain(MACHINE_ASR_SOURCE_GUIDANCE);
  });

  it('a MACHINE_ASR item brings M-01 and its typed confirmation', () => {
    const rendered = section([typed, voiced]);
    expect(rendered).toContain(MACHINE_ASR_SOURCE_GUIDANCE);
    expect(rendered).toContain('"source":"MACHINE_ASR"');
    expect(rendered).toContain('"confirmedByTyping":true');
  });
});
