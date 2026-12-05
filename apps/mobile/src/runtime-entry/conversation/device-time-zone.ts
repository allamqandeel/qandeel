/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 (D-CTKL-05) — the phone's IANA time zone, sent additively with a typed turn and with a
 * live call's upgrade so the server can read "today" (and the days of what QANDEEL knows) in the person's own zone.
 *
 * It travels in one header. A server that predates it ignores it; when the runtime cannot name a zone the header is simply
 * not sent, and the server reads the context in UTC, stated. The server validates it; this side only reports it.
 */
export const TIME_ZONE_HEADER = 'X-Qandeel-Time-Zone';

/** The device's IANA zone, or null when the runtime cannot say (never a guessed default). */
export function deviceTimeZone(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone === 'string' && zone.length > 0 ? zone : null;
  } catch {
    return null;
  }
}

/** The header carrying the zone, or no header at all. */
export function timeZoneHeader(zone: string | null): Record<string, string> {
  return zone === null ? {} : { [TIME_ZONE_HEADER]: zone };
}
