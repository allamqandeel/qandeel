import { ServiceUnavailableException } from '@nestjs/common';
import type { OpenMemoryQuestion } from '../../memory/memory-control.types';

/**
 * 0320, for the route specs: the two lanes a message that answers an open question goes through - the reply request, given the question, and the model.
 * The model is a script: `readings` holds what Luna reads in a message (`confirm: 2`, `refuse: all`, `about: OTHER`), used only while a question is open.
 * Every other message goes to the lanes given, as before.
 */
export function lunaReadsAnswers(readings: Readonly<Record<string, string>>, ordinary: { personalReply: never; router: never; preferences: never }) {
  let written = '';
  let read = 0;
  let current = '';
  const lane = (name: keyof typeof ordinary, method: string) => (ordinary[name] as unknown as Record<string, (...args: unknown[]) => Promise<never>>)[method]!;
  return {
    /** The Human Intelligence snapshot is legitimately unavailable here; it is not under test. */
    himSnapshot: { getSnapshot: async () => { throw new ServiceUnavailableException(); } } as never,
    /** How many messages were read as an answer. */
    read: () => read,
    preferences: { readForTurn: async () => ({ preferences: [], version: 0 }) } as never,
    personalReply: {
      open: ({ content }: { content: string }) => {
        current = content;
        if (readings[content] === undefined) return lane('personalReply', 'open')();
        return {
          assemble: async ({ openQuestion }: { openQuestion?: OpenMemoryQuestion | null }) => {
            if (!openQuestion) return lane('personalReply', 'open')();
            read += 1;
            written = `[[mem:ANSWER | question: ${openQuestion.commandId.slice(0, 8)} | ${readings[current]} | said: ${current}]]`;
            return { request: { context: [] }, supplied: [], givenNothing: false, instructed: false };
          },
        };
      },
    } as never,
    router: { generate: async () => ({ content: written, routingMetadata: { path: 'FAST' }, usage: { inputTokens: 1, outputTokens: 1 } }) } as never,
  };
}
