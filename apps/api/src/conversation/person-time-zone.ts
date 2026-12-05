import { validTimeZone } from '../activity/activity.service';

/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (D-CTKL-05): the person's IANA time zone, as their phone sends it - additively, in this
 * header of a typed turn's request and of a live call's upgrade. A phone that sends none, and a server that ignores it,
 * behave exactly as before. It only sets the clock the turn's grounded reading context is read in.
 */
export const PERSON_TIME_ZONE_HEADER = 'x-qandeel-time-zone';

/**
 * The header's value when it is a valid IANA zone (the runtime resolves it; 1-64 characters of [A-Za-z0-9_+-/]), else
 * undefined - never a refusal of the turn or the call: the context then states UTC. Never logged.
 */
export function personTimeZone(value: unknown): string | undefined {
  return validTimeZone(value) ?? undefined;
}
