import type { SuppliedMemoryQuestion } from '../memory/memory-control.types';
import type { MemoryOutcome, ReplyMoment, RequestedChange, SpokenFirst } from '../model-router/personal-reply-context.types';
import type { RemindersMoment } from '../reminders/reminders.types';
import { namedTopics } from '../capabilities/andeel-capability-catalogue';

/** What the record says about the conversations with this person and what the app did since the last reply. */
export interface ReplyContinuity {
  /** Days in the person's own zone, YYYY-MM-DD. */
  readonly lastTalkedOn?: string;
  readonly knownSince?: string;
  readonly conversations?: number;
  readonly outcomes: readonly MemoryOutcome[];
  /** The changes of topics asked for here, each as its own operation stands, and the earlier messages not read yet (0303). */
  readonly changes?: readonly RequestedChange[];
  readonly notWorkedThrough?: readonly string[];
  /** What ANDEEL began with since their last message (0309): when, on their clock, and its words when nothing of ANDEEL stands before it here. */
  readonly opened?: readonly SpokenFirst[];
  /** The words of the message being answered that were heard uncertainly (0302). */
  readonly heardUnsurely?: readonly string[];
  /** Digests of this conversation's messages that something since forgotten was formed from; null: unknown. Never sent to a model. */
  readonly forgottenFrom?: readonly string[] | null;
}
export const NO_CONTINUITY: ReplyContinuity = Object.freeze({ outcomes: Object.freeze([]) as readonly MemoryOutcome[] });

/**
 * The turn's moment (`<now>`, CA-S5-02 / CA-S5-07): the date and time where the person is, and the shared history as plain
 * facts. What could not be read is left out, never defaulted. Without a zone from the phone the clock is UTC, and says so.
 */
export function replyMoment(input: { readonly now: Date; readonly timeZone?: string; readonly continuity: ReplyContinuity; readonly topics: readonly string[]; readonly openQuestion?: SuppliedMemoryQuestion; readonly reminders?: RemindersMoment }): ReplyMoment {
  const timeZone = input.timeZone ?? 'UTC';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(input.now).map(({ type, value }) => [type, value]));
  const { lastTalkedOn, knownSince, conversations, outcomes, changes = [], notWorkedThrough = [], heardUnsurely = [], opened = [] } = input.continuity;
  const topics = namedTopics(input.topics);
  return {
    today: `${parts.year}-${parts.month}-${parts.day}`, weekday: parts.weekday, time: `${parts.hour}:${parts.minute}`, timeZone,
    ...(lastTalkedOn !== undefined ? { lastTalkedOn } : {}),
    ...(knownSince !== undefined ? { knownSince } : {}),
    ...(conversations !== undefined ? { conversations } : {}),
    ...(topics.length > 0 ? { topics } : {}),
    ...(opened.length > 0 ? { youBegan: opened } : {}),
    ...(outcomes.length > 0 ? { sinceYourLastReply: outcomes } : {}),
    ...(changes.length > 0 ? { changes } : {}),
    ...(notWorkedThrough.length > 0 ? { notWorkedThrough } : {}),
    ...(heardUnsurely.length > 0 ? { heardUnsurely } : {}),
    ...(input.openQuestion ? { openQuestion: input.openQuestion } : {}),
    ...(input.reminders ? { reminders: input.reminders } : {}),
  };
}
