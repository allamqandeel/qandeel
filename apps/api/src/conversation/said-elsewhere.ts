// ISR-01 ARC 2 / Stage 5, Steps 2 and 3 (contract section 4): what the person said in another conversation and no reflection has learned
// yet is given as the recent conversation it is, at the place in time where it was said. Nothing is judged here.
import type { ModelRouterContextMessage } from '../model-router/model-router.types';
import { NOW_LABEL } from './earlier-words';
import type { SaidElsewhere } from './personal-reply-request.types';

/** Words nobody answered cannot stand as an exchange: they lead the next message, set apart from it. */
export const ELSEWHERE_UNANSWERED_LABEL = '[Earlier, in another conversation, left unanswered - context only, not the current request]';

/** The conversation with those exchanges in it; the last message is the person's current one, as before. */
export function withSaidElsewhere(messages: ReadonlyArray<ModelRouterContextMessage>, elsewhere: readonly SaidElsewhere[]): ReadonlyArray<ModelRouterContextMessage> {
  if (elsewhere.length === 0 || messages.length === 0) return messages;
  const pairs = messages.slice(0, -1);
  // The place of each, newest first: after the newest message, not newer than the one before it, that holds the words it followed.
  const after = new Map<number, SaidElsewhere[]>();
  let limit = pairs.length / 2 - 1;
  for (const one of [...elsewhere].reverse()) {
    let at = one.after === null ? -1 : limit;
    while (at >= 0 && !`\n${pairs[at * 2]!.content}\n`.includes(`\n${one.after}\n`)) at -= 1;
    limit = at;
    after.set(at, [one, ...(after.get(at) ?? [])]);
  }
  const result: ModelRouterContextMessage[] = [];
  let unanswered: string[] = [];
  const say = (user: string): ModelRouterContextMessage => {
    const content = unanswered.length === 0 ? user : [ELSEWHERE_UNANSWERED_LABEL, ...unanswered, NOW_LABEL, user].join('\n');
    unanswered = [];
    return { role: 'USER', content };
  };
  const insert = (at: number) => {
    for (const { user, reply } of after.get(at) ?? []) {
      if (reply.trim() === '') unanswered.push(user);
      else result.push(say(user), { role: 'ASSISTANT', content: reply });
    }
  };
  insert(-1);
  for (let at = 0; at * 2 < pairs.length; at += 1) {
    result.push(say(pairs[at * 2]!.content), pairs[at * 2 + 1]!);
    insert(at);
  }
  result.push(say(messages[messages.length - 1]!.content));
  return result;
}
