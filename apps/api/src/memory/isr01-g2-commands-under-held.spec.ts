// ISR-01 ARC 1 G2 Closure (§6B) — the person's CLEAR forget / correct commands, direct or in natural phrasing, are read by
// the ONE deterministic Memory-control interpreter and planned by the real Memory-control boundary (only the owner-scoped
// reads are fakes), a path no cognitive hold reaches: HELD stops the analysis (the dispatcher's capture, proven in
// post-response-intelligence-dispatcher.service.spec.ts "CONSOLIDATION stopped"), never the person's own command. A hedge,
// a possibility, a question, or someone else's words is not a command: it stays conversation, read (when not HELD) only by
// the analysis, which infers and never executes under HELD. The database half (FORGET / CORRECT through
// server_finalize_memory_control_turn_v2 with every responsibility HELD) is database/verify-migration-0262.mjs B1.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FORGET_REQUEST_FRAMES, interpretMemoryControl } from './memory-control.interpreter';
import { MemoryControlService } from './memory-control.service';
import type { MemoryControlRepository } from './memory-control.repository';
import { MemoryWriteEvaluatorService } from './memory-write-evaluator.service';
import type { MemoryRecord } from './memory.types';
import { capturableMessage } from '../personal-understanding/personal-understanding-capture.service';

const USER = 'aaaaaaaa-0000-4000-8000-000000000001';
const OCTOBER: MemoryRecord = {
  id: '3e3e3e3e-0000-4000-8000-000000000003', user_id: USER, scope: 'USER', type: 'PERSONAL_FACT', content: 'أنا ساكن في أكتوبر', source: 'USER_STATED',
  confidence: 0.95, importance: 0.65, status: 'ACTIVE', version: 1, created_at: '2026-10-01T00:00:00.000Z', updated_at: '2026-10-01T00:00:00.000Z',
  expires_at: null, supersedes_memory_id: null, subject: 'SELF',
};
const SMOKING: MemoryRecord = { ...OCTOBER, id: '3e3e3e3e-0000-4000-8000-000000000004', content: 'I smoke' };

function service(rows: MemoryRecord[]) {
  const repository = {
    listControllable: jest.fn().mockResolvedValue(rows),
    findOwned: jest.fn().mockImplementation(async (_t: string, _u: string, ids: readonly string[]) => rows.filter((row) => ids.includes(row.id))),
    findPendingClarification: jest.fn().mockResolvedValue(undefined),
    findPendingSubjectClarification: jest.fn().mockResolvedValue(undefined),
    findPendingCorrectionSubjectClarification: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<MemoryControlRepository>;
  return new MemoryControlService(repository, new MemoryWriteEvaluatorService());
}
const plan = (rows: MemoryRecord[], content: string) => service(rows).plan({
  accessToken: 'token', userId: USER, sessionId: '5e55a000-0000-4000-8000-000000000001', sourceTurnId: 'cccccccc-0000-4000-8000-000000000001', content,
});

const DIRECT_AND_NATURAL_FORGET: ReadonlyArray<readonly [string, string]> = [
  ['انسى إني ساكن في أكتوبر', 'إني ساكن في أكتوبر'],
  ['انسَ أنني أسكن في أكتوبر', 'أنني أسكن في أكتوبر'],
  ['لا تتذكر أنني أسكن في أكتوبر', 'أنني أسكن في أكتوبر'],
  ['عايزك تنسى إني ساكن في أكتوبر', 'إني ساكن في أكتوبر'],
  ['أنا عاوزاك تنسي إني ساكن في أكتوبر', 'إني ساكن في أكتوبر'],
  ['أريدك أن تنسى أنني أسكن في أكتوبر', 'أنني أسكن في أكتوبر'],
  ['قنديل، أرجوك انسى إني ساكن في أكتوبر', 'إني ساكن في أكتوبر'],
  ['خلاص انسى إني ساكن في أكتوبر', 'إني ساكن في أكتوبر'],
  ['عايزك تمسح من ذاكرتك إني ساكن في أكتوبر', 'إني ساكن في أكتوبر'],
  ['I want you to forget that I smoke', 'that I smoke'],
  ["I'd like you to forget that I smoke", 'that I smoke'],
  ["I don't want you to remember that I smoke", 'that I smoke'],
  ['Go ahead and delete that I smoke', 'that I smoke'],
];
const NOT_A_COMMAND = [
  'ممكن تنسى إني ساكن في أكتوبر',          // "you might forget" / a hedge
  'يمكن لازم تنسى إني ساكن في أكتوبر',     // a possibility
  'عايزك تنسى إني ساكن في أكتوبر؟',         // a question
  'عايزك تنسى الموضوع ده',                   // "drop it" (never mind), not Memory
  'هو عايزك تنسى إنه ساكن في أكتوبر',        // someone else's request
  'قالي انسى إني ساكن في أكتوبر',            // reported speech
  'ياريت تنسى إني ساكن في أكتوبر',           // a wish, not a request
  'maybe forget that I smoke',
  'could you forget that I smoke?',
  'I might want you to forget that I smoke',
  'I think you should forget that I smoke',
  'يمكن أنا مش ساكن في أكتوبر، أنا ساكن في طنطا',
  "maybe I don't live in October anymore, I live in Tanta",
];

describe('ISR-01 G2 §6B: clear forget / correct commands in natural phrasing are the person\'s own commands', () => {
  it.each(DIRECT_AND_NATURAL_FORGET)('FORGET: %s', (content, target) => {
    expect(interpretMemoryControl(content)).toMatchObject({ kind: 'FORGET', target });
    // The command path's to execute. The analysis reads the message too (PO 2026-12-22, constraint 4); that it was acted on
    // is read from the executed command's own record (ISR-01 Stage 5, 0291), never from these words.
    expect(capturableMessage(content)).not.toBeNull();
  });

  it.each([
    ['غلط، أنا مش ساكن في أكتوبر، أنا ساكن في طنطا', 'ساكن في أكتوبر', 'أنا ساكن في طنطا'],
    ['ده غلط، أنا مش ساكن في أكتوبر، أنا ساكن في طنطا', 'ساكن في أكتوبر', 'أنا ساكن في طنطا'],
    ["That's wrong, I don't live in October anymore, I live in Tanta", 'live in October', 'I live in Tanta'],
    ["Correction: I'm not a student anymore, I'm an engineer", 'a student', "I'm an engineer"],
  ])('CORRECT: %s', (content, previous, replacement) => {
    expect(interpretMemoryControl(content)).toMatchObject({ kind: 'CORRECT', previous, replacement });
    expect(capturableMessage(content)).not.toBeNull();
  });

  it.each(NOT_A_COMMAND)('a hedge, a question or someone else\'s words is not a command: %s', (content) => {
    expect(interpretMemoryControl(content)).toBeNull();
  });

  it('ISR-01 Stage 5: a corrected fact keeps the weight the model gave it, never its type\'s default', async () => {
    const planned = await plan([{ ...OCTOBER, importance: 0.9 }], 'غلط، أنا مش ساكن في أكتوبر، أنا ساكن في طنطا');
    expect(planned).toMatchObject({ kind: 'CORRECT', outcome: 'CORRECTED', newMemory: { importance: 0.9 } });
  });

  it('the natural phrasing executes through the real Memory-control boundary exactly like the direct command', async () => {
    await expect(plan([OCTOBER], 'انسى إني ساكن في أكتوبر')).resolves.toMatchObject({ kind: 'FORGET', outcome: 'FORGOTTEN', targetMemoryId: OCTOBER.id });
    await expect(plan([OCTOBER], 'عايزك تنسى إني ساكن في أكتوبر')).resolves.toMatchObject({ kind: 'FORGET', outcome: 'FORGOTTEN', targetMemoryId: OCTOBER.id });
    await expect(plan([SMOKING], 'I want you to forget that I smoke')).resolves.toMatchObject({ kind: 'FORGET', outcome: 'FORGOTTEN', targetMemoryId: SMOKING.id });
    await expect(plan([OCTOBER], 'غلط، أنا مش ساكن في أكتوبر، أنا ساكن في طنطا'))
      .resolves.toMatchObject({ kind: 'CORRECT', outcome: 'CORRECTED', targetMemoryId: OCTOBER.id });
  });

  it('a hedge plans nothing (ordinary conversation, no Memory touched)', async () => {
    await expect(plan([OCTOBER], 'ممكن تنسى إني ساكن في أكتوبر')).resolves.toBeNull();
    await expect(plan([SMOKING], 'maybe forget that I smoke')).resolves.toBeNull();
  });

  it('the command path reads no cognitive mode: no hold can stop it (one engine, the person\'s own act)', () => {
    for (const file of ['memory-control.service.ts', 'memory-control.interpreter.ts', 'memory-control.resolution.ts']) {
      expect(readFileSync(join(__dirname, file), 'utf8')).not.toMatch(/cognition|legacyWriterStops|activation_mode|HELD/u);
    }
    const orchestrator = readFileSync(join(__dirname, '..', 'conversation', 'conversation-orchestrator.service.ts'), 'utf8');
    expect(orchestrator).not.toMatch(/legacyWriterStops|activationMode/u);
  });

  it('NEGATIVE CONTROL: without the request frames the natural phrasing is not a command - it falls to the analysis, which HELD stops', async () => {
    const frames = FORGET_REQUEST_FRAMES as Array<(typeof FORGET_REQUEST_FRAMES)[number]>;
    const saved = frames.splice(0, frames.length);
    try {
      expect(interpretMemoryControl('عايزك تنسى إني ساكن في أكتوبر')).toBeNull();
      expect(interpretMemoryControl('I want you to forget that I smoke')).toBeNull();
      expect(capturableMessage('عايزك تنسى إني ساكن في أكتوبر')).not.toBeNull();
      await expect(plan([OCTOBER], 'عايزك تنسى إني ساكن في أكتوبر')).resolves.toBeNull();
      // The direct command does not depend on the frames.
      expect(interpretMemoryControl('انسى إني ساكن في أكتوبر')).toMatchObject({ kind: 'FORGET' });
    } finally {
      frames.push(...saved);
    }
    expect(interpretMemoryControl('عايزك تنسى إني ساكن في أكتوبر')).toMatchObject({ kind: 'FORGET' });
  });
});
