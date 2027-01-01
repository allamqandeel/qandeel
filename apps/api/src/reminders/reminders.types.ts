/** R3 WP5 (QAN-BL-NOTIF-03, migration 0340): reminders the person asked for. Once only (contract v2, D9). */

/** One that waits, as the database gave it for this reply. `item` is the name Luna calls it by in this one reply. */
export interface WaitingReminder {
  readonly item: string;
  readonly id: string;
  readonly version: number;
  /** YYYY-MM-DDTHH:MM on the person's clock now. */
  readonly at: string;
  /** null: its words hold what the person asked to forget (0341). */
  readonly what: string | null;
}

/** What a reply was given about them; UNREAD when it could not be read (never told as "there are none"). */
export type ReplyReminders = 'UNREAD' | {
  readonly waiting: readonly WaitingReminder[];
  /** How many more wait, later than those. */
  readonly more: number;
  readonly arrived: readonly { readonly at: string; readonly what: string }[];
  /** A phone of theirs can be notified now. */
  readonly phone: boolean;
};

/** What `<now>` says of them. Absent: none waits, none just arrived, and the phone can be notified. */
export type RemindersMoment = 'UNREAD' | {
  readonly waiting?: readonly { readonly item: string; readonly at: string; readonly what: string | null }[];
  readonly more?: number;
  readonly arrived?: readonly { readonly at: string; readonly what: string }[];
  readonly phoneNotifications?: 'OFF';
};

/** The database's answer; FAILED: no answer came, or what was asked for could not be read. Only APPLIED changed anything. */
export type ReminderOutcome = 'APPLIED' | 'PAST' | 'NOT_FOUND' | 'FULL' | 'NOT_NOW' | 'FAILED';

/** One line of the person's own list. */
export interface MyReminder {
  readonly id: string;
  /** null: withheld (0341), because its words hold what they asked to forget (`forgotten`), or only until that is known. */
  readonly what: string | null;
  readonly dueAt: string;
  readonly version: number;
  readonly forgotten: boolean;
}

/** The person's message whose reply asks for them. */
export interface ReminderTurn {
  readonly userId: string;
  readonly sourceTurnId: string;
  readonly content: string;
  readonly timeZone?: string;
}

export const REPLY_REMINDERS = Symbol('REPLY_REMINDERS');
export interface ReplyRemindersReader {
  read(userId: string, timeZone: string): Promise<ReplyReminders>;
}
