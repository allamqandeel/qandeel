import { BadRequestException, Injectable } from '@nestjs/common';
import { SupabaseDataApiService } from '../conversation/supabase-data-api.service';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { memoryControlLanguage } from '../memory/memory-control.interpreter';
import { TelemetryService } from '../observability/telemetry.service';
import type { RawActionIntent, ReplyIntents } from '../reply-intents/reply-intent-markup';
import { plainPerformance, type SpeechPerformance } from '../speech-rendering/speech-performance';
import type { SpeechHintCandidate } from '../speech-rendering/speech-markup';
import { reminderLine } from './reminders.copy';
import type { MyReminder, ReminderOutcome, ReminderTurn, RemindersMoment, ReplyReminders, ReplyRemindersReader, WaitingReminder } from './reminders.types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u;
const MAX_WORDS = 200;
/** Of one message. More than this is no request a person makes at once; none of it is done, and that is said. */
export const MAX_REMINDER_REQUESTS = 10;
const OUTCOMES: readonly ReminderOutcome[] = ['APPLIED', 'PAST', 'NOT_FOUND', 'FULL', 'NOT_NOW'];

type Request = { readonly act: 'SET'; readonly at: string; readonly what: string }
  | { readonly act: 'CHANGE'; readonly id: string; readonly version: number; readonly at?: string; readonly what?: string }
  | { readonly act: 'CANCEL'; readonly id: string; readonly version: number };

/** A whole reply as a spoken path has it: what was heard of it already is its beginning. */
interface SpokenReply {
  readonly text: string;
  readonly tail: string;
  readonly performance: SpeechPerformance;
  readonly hints: readonly SpeechHintCandidate[];
  readonly intents: ReplyIntents;
}

/**
 * R3 WP5 (QAN-BL-NOTIF-03) — the reminders the person asked for, in conversation and in their own list. Luna reads what they mean and when; the database
 * says whether it was done (0340), and no word that claims it is shown or spoken before that. No model is asked for any of it.
 */
@Injectable()
export class RemindersService implements ReplyRemindersReader {
  constructor(
    private readonly server: SupabaseServiceRoleApiService,
    private readonly dataApi: SupabaseDataApiService,
    private readonly telemetry: TelemetryService,
  ) {}

  async read(userId: string, timeZone: string): Promise<ReplyReminders> {
    const answer = await this.server.rpc<Record<string, unknown>>('server_reply_reminders_v1', { p_user_id: userId, p_time_zone: timeZone });
    const list = (value: unknown): Record<string, unknown>[] => {
      if (!Array.isArray(value)) throw new Error('REMINDERS_ANSWER_INVALID');
      return value as Record<string, unknown>[];
    };
    return {
      waiting: list(answer?.waiting).map((row, index): WaitingReminder => ({ item: `T${index + 1}`, id: String(row.id), version: Number(row.version), at: String(row.at), what: row.what === null ? null : String(row.what) })),
      more: Number(answer?.more ?? 0),
      arrived: list(answer?.arrived).map((row) => ({ at: String(row.at), what: String(row.what) })),
      phone: answer?.phone === true,
    };
  }

  /** A written reply: what may be said, now that what it asked for was done or was not. */
  async settle(turn: ReminderTurn, supplied: ReplyReminders | undefined, intents: ReplyIntents, text: string): Promise<string> {
    if (!intents.reminders) return text;
    const outcome = await this.carryOut(turn, supplied, intents.reminders);
    return outcome === 'APPLIED' && text.trim() !== '' ? text : reminderLine(outcome, memoryControlLanguage(turn.content));
  }

  /** The same for a reply that is spoken. Words heard already stay; the truth is then said after them, in place of the rest. */
  async settleSpoken<T extends SpokenReply>(turn: ReminderTurn, supplied: ReplyReminders | undefined, reply: T): Promise<T> {
    if (!reply.intents.reminders) return reply;
    const said = await this.settle(turn, supplied, reply.intents, reply.text);
    if (said === reply.text) return reply;
    const heard = reply.text.slice(0, reply.text.length - reply.tail.length);
    if (heard.trim() === '') return { ...reply, text: said, tail: said, performance: plainPerformance(false), hints: [] };
    const tail = `${/\s$/u.test(heard) ? '' : '\n'}${said}`;
    const { performance } = reply;
    return { ...reply, text: heard + tail, tail, performance: { ...performance, directions: performance.directions.filter(({ at }) => at < heard.length) }, hints: reply.hints.filter(({ at }) => at <= heard.length) };
  }

  private async carryOut(turn: ReminderTurn, supplied: ReplyReminders | undefined, asked: NonNullable<ReplyIntents['reminders']>): Promise<ReminderOutcome> {
    const outcome = await this.ask(turn, supplied, asked);
    this.telemetry.recordOperationalOutcome('REMINDERS', 'carry_out', outcome === 'APPLIED' ? 'success' : outcome === 'FAILED' ? 'transport_failure' : 'rejected');
    return outcome;
  }

  private async ask(turn: ReminderTurn, supplied: ReplyReminders | undefined, asked: NonNullable<ReplyIntents['reminders']>): Promise<ReminderOutcome> {
    // The time was worked out on the clock the reply was shown; without the person's own, it would be another hour.
    if (turn.timeZone === undefined || asked.unreadable > 0 || asked.requests.length === 0 || asked.requests.length > MAX_REMINDER_REQUESTS) return 'FAILED';
    const waiting = supplied === undefined || supplied === 'UNREAD' ? [] : supplied.waiting;
    const requests = asked.requests.map((raw) => readRequest(raw, waiting));
    if (requests.includes('NOT_FOUND')) return supplied === 'UNREAD' ? 'FAILED' : 'NOT_FOUND';
    if (requests.includes(null)) return 'FAILED';
    try {
      const outcome = await this.server.rpc<unknown>('server_apply_reminders_v1', { p_user_id: turn.userId, p_source_turn_id: turn.sourceTurnId, p_time_zone: turn.timeZone, p_requests: requests });
      return OUTCOMES.find((known) => known === outcome) ?? 'FAILED';
    } catch {
      return this.askAgain(turn, requests);
    }
  }

  /** No answer came: it may have been done all the same. Sent once more, the database answers what the message came to and does nothing twice. */
  private async askAgain(turn: ReminderTurn, requests: readonly unknown[]): Promise<ReminderOutcome> {
    try {
      const outcome = await this.server.rpc<unknown>('server_apply_reminders_v1', { p_user_id: turn.userId, p_source_turn_id: turn.sourceTurnId, p_time_zone: turn.timeZone, p_requests: requests });
      return OUTCOMES.find((known) => known === outcome) ?? 'FAILED';
    } catch {
      return 'FAILED';
    }
  }

  async list(accessToken: string): Promise<{ readonly reminders: readonly MyReminder[] }> {
    const rows = await this.dataApi.request<{ id: string; what: string | null; due_at: string; version: number; forgotten: boolean }[]>(accessToken, 'rpc/list_my_reminders_v1', { method: 'POST', body: '{}' });
    return { reminders: rows.map((row) => ({ id: row.id, what: row.what, dueAt: new Date(row.due_at).toISOString(), version: row.version, forgotten: row.forgotten })) };
  }

  async cancel(accessToken: string, id: string, body: unknown): Promise<{ readonly outcome: 'CANCELLED' | 'CHANGED' | 'GONE' }> {
    const version = (body as { version?: unknown } | null)?.version;
    if (!UUID.test(id) || !Number.isSafeInteger(version) || (version as number) < 1) throw new BadRequestException('Invalid reminder.');
    const outcome = await this.dataApi.request<unknown>(accessToken, 'rpc/cancel_my_reminder_v1', { method: 'POST', body: JSON.stringify({ p_reminder_id: id, p_version: version }) });
    if (outcome !== 'CANCELLED' && outcome !== 'CHANGED' && outcome !== 'GONE') throw new Error('REMINDERS_ANSWER_INVALID');
    return { outcome };
  }
}

/** A line Luna wrote as the database reads it; null: not readable; NOT_FOUND: it names none that waits. */
function readRequest({ kind, fields }: RawActionIntent, waiting: readonly WaitingReminder[]): Request | null | 'NOT_FOUND' {
  const at = fields.at?.replace(/^(\d{4}-\d{2}-\d{2}) +/u, '$1T');
  const what = fields.what?.replace(/\s+/gu, ' ').trim();
  if ((at !== undefined && !LOCAL.test(at)) || (what !== undefined && (what === '' || [...what].length > MAX_WORDS))) return null;
  if (kind === 'SET') return at === undefined || what === undefined ? null : { act: 'SET', at, what };
  if (kind !== 'CHANGE' && kind !== 'CANCEL') return null;
  const named = waiting.find((one) => one.item === fields.item);
  if (named === undefined) return 'NOT_FOUND';
  if (kind === 'CANCEL') return { act: 'CANCEL', id: named.id, version: named.version };
  return at === undefined && what === undefined ? null : { act: 'CHANGE', id: named.id, version: named.version, ...(at === undefined ? {} : { at }), ...(what === undefined ? {} : { what }) };
}

/** What `<now>` tells of them; undefined: nothing to tell. */
export function remindersMoment(supplied: ReplyReminders | undefined): RemindersMoment | undefined {
  if (supplied === undefined || supplied === 'UNREAD') return supplied;
  const moment = {
    ...(supplied.waiting.length > 0 ? { waiting: supplied.waiting.map(({ item, at, what }) => ({ item, at, what })) } : {}),
    ...(supplied.more > 0 ? { more: supplied.more } : {}),
    ...(supplied.arrived.length > 0 ? { arrived: supplied.arrived } : {}),
    ...(supplied.phone ? {} : { phoneNotifications: 'OFF' as const }),
  };
  return Object.keys(moment).length > 0 ? moment : undefined;
}
