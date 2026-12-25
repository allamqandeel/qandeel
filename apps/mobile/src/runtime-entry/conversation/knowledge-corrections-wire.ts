/**
 * ISR-01 Stage 3 (contract §2.5) — the person's corrections of their topics, on the wire (INTEL-48:
 * no server switch; for a person who has not agreed `active` is false and the app shows no act):
 *
 *   GET  /understanding/corrections/notes                        → {active, notes}
 *   POST /understanding/corrections/notes/:noteId/seen
 *   POST /understanding/corrections/topics/:threadId/merge        {commandId, intoThreadId}
 *   GET  /understanding/corrections/topics/:threadId/parts        → {parts: [{cuId, text, clipped}]} (amendment 4)
 *   POST /understanding/corrections/topics/:threadId/split        {commandId, subjects, name?} (no name: established unnamed)
 *   POST /understanding/corrections/topics/:threadId/not-a-topic  {commandId, moves?}
 *   POST /understanding/corrections/topics/:threadId/reinstate    {commandId}
 *   POST /understanding/corrections/units/move                    {commandId, subjects, toThreadId | null}
 *
 * Owner-scoped on the server; nothing here names the person. ONE request per call; the caller keeps the command id of an
 * act that did not settle and sends the SAME one again (the server is idempotent by it). Read strictly: only a 200 that
 * says APPLIED is a change; a 409 is "not now" with the server's own outcome (nothing changed); a 404 counts as «gone»
 * only when the server says NOT_FOUND.
 */
import type { RuntimeHttpFetch } from './conversation-session-api';

export interface KnowledgeCorrectionsWireConfig {
  readonly baseUrl: string;
  readonly fetch: RuntimeHttpFetch;
}

export type TopicCorrectionAct =
  | { readonly kind: 'MERGE'; readonly intoThreadId: string }
  /** Stage 3 amendment 4: `name` null - the person kept the parts apart without naming them; ANDEEL names the topic later. */
  | { readonly kind: 'SPLIT'; readonly subjects: readonly ({ readonly cuId: string } | { readonly focusId: string })[]; readonly name: string | null }
  | { readonly kind: 'NOT_A_TOPIC'; readonly moves?: readonly ({ readonly cuId?: string; readonly focusId?: string; readonly toThreadId: string | null })[] }
  | { readonly kind: 'REINSTATE' };

export type KnowledgeCorrectionOutcome =
  | { readonly kind: 'APPLIED'; readonly establishedThreadId: string | null }
  /** The server answered, and nothing changed (NOT_ACTIVE, SHADOW_ONLY, STALE, NOT_NOW, REFUSED): its own outcome. */
  | { readonly kind: 'NOT_NOW'; readonly outcome: string }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'UNAUTHENTICATED' }
  | { readonly kind: 'UNAVAILABLE'; readonly detail: string };

export interface UnderstandingNote {
  readonly id: string;
  readonly kind: 'MERGE' | 'SPLIT' | 'RETIREMENT' | 'REINSTATEMENT';
  readonly threadId: string;
  readonly threadName: string | null;
  readonly relatedThreadId: string | null;
  readonly relatedThreadName: string | null;
  readonly createdAt: string;
  readonly seen: boolean;
}

/**
 * Stage 3 contract §7 amendment 4 (World correction controls): one selectable part of a topic - one of the person's own
 * units attributed to it now, by its id and its existing displayed text (excerpted; `clipped` says so).
 */
export interface TopicPart {
  readonly cuId: string;
  readonly text: string;
  readonly clipped: boolean;
}

/** The parts of one topic, or why there are none to show (OFF: the flag is off or the corrections are not active). */
export type TopicPartsOutcome =
  | { readonly kind: 'READ'; readonly parts: readonly TopicPart[] }
  | { readonly kind: 'OFF' }
  | { readonly kind: 'UNAVAILABLE'; readonly detail: string };

/** OFF: the flag is off, the route is not served, or the person's corrections are not active - no act is shown. */
export type UnderstandingNotesOutcome =
  | { readonly kind: 'READ'; readonly notes: readonly UnderstandingNote[] }
  | { readonly kind: 'OFF' }
  | { readonly kind: 'UNAVAILABLE'; readonly detail: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const NOTE_KINDS = ['MERGE', 'SPLIT', 'RETIREMENT', 'REINSTATEMENT'];
const detailOf = (cause: unknown, fallback: string): string => (cause instanceof Error && cause.message !== '' ? cause.message : fallback);

async function bodyOf(response: { json(): Promise<unknown> }): Promise<Record<string, unknown> | null> {
  try {
    const body = await response.json();
    return body !== null && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function pathOf(threadId: string, act: TopicCorrectionAct): string {
  const verb = act.kind === 'MERGE' ? 'merge' : act.kind === 'SPLIT' ? 'split' : act.kind === 'NOT_A_TOPIC' ? 'not-a-topic' : 'reinstate';
  return `/understanding/corrections/topics/${encodeURIComponent(threadId)}/${verb}`;
}

function bodyFor(act: TopicCorrectionAct, commandId: string): Record<string, unknown> {
  switch (act.kind) {
    case 'MERGE': return { commandId, intoThreadId: act.intoThreadId };
    case 'SPLIT': return act.name === null ? { commandId, subjects: act.subjects } : { commandId, subjects: act.subjects, name: act.name };
    case 'NOT_A_TOPIC': return act.moves === undefined ? { commandId } : { commandId, moves: act.moves };
    case 'REINSTATE': return { commandId };
  }
}

async function send(config: KnowledgeCorrectionsWireConfig, path: string, body: Record<string, unknown>): Promise<KnowledgeCorrectionOutcome> {
  let response: Awaited<ReturnType<RuntimeHttpFetch>>;
  try {
    response = await config.fetch(`${config.baseUrl}${path}`, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  } catch (cause) {
    return { kind: 'UNAVAILABLE', detail: detailOf(cause, 'the request did not complete') };
  }
  if (response.status === 401 || response.status === 403) return { kind: 'UNAUTHENTICATED' };
  const answer = await bodyOf(response);
  const outcome = typeof answer?.outcome === 'string' ? answer.outcome : null;
  if (response.status === 200 && outcome === 'APPLIED') {
    const established = answer?.establishedThreadId;
    return { kind: 'APPLIED', establishedThreadId: typeof established === 'string' && UUID.test(established) ? established : null };
  }
  if (response.status === 409 && outcome !== null) return { kind: 'NOT_NOW', outcome };
  if (response.status === 404 && outcome === 'NOT_FOUND') return { kind: 'NOT_FOUND' };
  if (response.status === 400 && outcome === 'INVALID_REQUEST') return { kind: 'INVALID' };
  return { kind: 'UNAVAILABLE', detail: `server responded ${response.status}${outcome === null ? '' : ` ${outcome}`}` };
}

/** One correction of one of the person's topics. */
export function requestTopicCorrection(config: KnowledgeCorrectionsWireConfig, threadId: string, act: TopicCorrectionAct, commandId: string): Promise<KnowledgeCorrectionOutcome> {
  return send(config, pathOf(threadId, act), bodyFor(act, commandId));
}

/** Units (or focuses) to another topic, or - `toThreadId: null` - to no topic. */
export function requestUnitsMove(config: KnowledgeCorrectionsWireConfig, subjects: readonly ({ readonly cuId: string } | { readonly focusId: string })[],
  toThreadId: string | null, commandId: string): Promise<KnowledgeCorrectionOutcome> {
  return send(config, '/understanding/corrections/units/move', { commandId, subjects, toThreadId });
}

function noteOf(value: unknown): UnderstandingNote | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const note = value as Record<string, unknown>;
  const optionalId = (v: unknown) => (v === null ? null : typeof v === 'string' && UUID.test(v) ? v : undefined);
  const optionalText = (v: unknown) => (v === null ? null : typeof v === 'string' ? v : undefined);
  const related = optionalId(note.relatedThreadId);
  const threadName = optionalText(note.threadName);
  const relatedName = optionalText(note.relatedThreadName);
  if (typeof note.id !== 'string' || !UUID.test(note.id) || !NOTE_KINDS.includes(note.kind as string) || typeof note.threadId !== 'string'
    || !UUID.test(note.threadId) || related === undefined || threadName === undefined || relatedName === undefined
    || typeof note.createdAt !== 'string' || Number.isNaN(Date.parse(note.createdAt)) || typeof note.seen !== 'boolean') return null;
  return { id: note.id, kind: note.kind as UnderstandingNote['kind'], threadId: note.threadId, threadName, relatedThreadId: related,
    relatedThreadName: relatedName, createdAt: note.createdAt, seen: note.seen };
}

/** The quiet notes - and whether the corrections exist for this person at all (OFF: show no act). */
export async function requestUnderstandingNotes(config: KnowledgeCorrectionsWireConfig): Promise<UnderstandingNotesOutcome> {
  let response: Awaited<ReturnType<RuntimeHttpFetch>>;
  try {
    response = await config.fetch(`${config.baseUrl}/understanding/corrections/notes`, { method: 'GET', headers: { Accept: 'application/json' } });
  } catch (cause) {
    return { kind: 'UNAVAILABLE', detail: detailOf(cause, 'the request did not complete') };
  }
  if (response.status === 404) return { kind: 'OFF' };
  if (response.status !== 200) return { kind: 'UNAVAILABLE', detail: `server responded ${response.status}` };
  const body = await bodyOf(response);
  if (body === null || typeof body.active !== 'boolean' || !Array.isArray(body.notes)) return { kind: 'UNAVAILABLE', detail: 'the notes answer is malformed' };
  if (!body.active) return { kind: 'OFF' };
  const notes = body.notes.map(noteOf);
  if (notes.some((note) => note === null)) return { kind: 'UNAVAILABLE', detail: 'a note is malformed' };
  return { kind: 'READ', notes: notes as UnderstandingNote[] };
}

/** Amendment 4: the parts of one of the person's topics they may split off or move. Read strictly: a malformed part fails the read. */
export async function requestTopicParts(config: KnowledgeCorrectionsWireConfig, threadId: string): Promise<TopicPartsOutcome> {
  let response: Awaited<ReturnType<RuntimeHttpFetch>>;
  try {
    response = await config.fetch(`${config.baseUrl}/understanding/corrections/topics/${encodeURIComponent(threadId)}/parts`, { method: 'GET', headers: { Accept: 'application/json' } });
  } catch (cause) {
    return { kind: 'UNAVAILABLE', detail: detailOf(cause, 'the request did not complete') };
  }
  if (response.status === 404 || response.status === 409) return { kind: 'OFF' };
  if (response.status !== 200) return { kind: 'UNAVAILABLE', detail: `server responded ${response.status}` };
  const body = await bodyOf(response);
  if (body === null || !Array.isArray(body.parts)) return { kind: 'UNAVAILABLE', detail: 'the parts answer is malformed' };
  const parts: TopicPart[] = [];
  for (const value of body.parts) {
    const part = value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
    if (part === null || typeof part.cuId !== 'string' || !UUID.test(part.cuId) || typeof part.text !== 'string' || typeof part.clipped !== 'boolean') {
      return { kind: 'UNAVAILABLE', detail: 'a part is malformed' };
    }
    parts.push({ cuId: part.cuId, text: part.text, clipped: part.clipped });
  }
  return { kind: 'READ', parts };
}

/** The person saw a note («تم»). */
export async function requestUnderstandingNoteSeen(config: KnowledgeCorrectionsWireConfig, noteId: string): Promise<boolean> {
  try {
    const response = await config.fetch(`${config.baseUrl}/understanding/corrections/notes/${encodeURIComponent(noteId)}/seen`, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: '{}',
    });
    const outcome = (await bodyOf(response))?.outcome;
    return response.status === 200 && (outcome === 'SEEN' || outcome === 'ALREADY_SEEN');
  } catch {
    return false;
  }
}
