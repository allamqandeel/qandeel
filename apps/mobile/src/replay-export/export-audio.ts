/**
 * S8B-07 CP2-A.2 CP-β.3 — the export's audio (record §22.12): the server's video-grade audio for one I-06C package
 * (migration 0206; the PO's Q-1 / Q-2: 48 kHz, AAC-LC 96 kb/s mono, made on the server, muxed on the phone as it is).
 *
 *   POST   /voice/transient/export/:packageId/:commandId   { textPaceMs }   the export's set: one file per PART
 *   GET    /voice/transient/:artifactId                                      a part (fetched natively into the export folder)
 *   POST   (the same command again)                                          the revalidation before the commit (PRIV-02)
 *   DELETE /voice/transient/:artifactId                                      released after the commit or any stop
 *
 * The server lays the audio out on the phone's OWN presentation clock (`replayPresentationClock`): the phone states each
 * TEXT block's reading pace (no text reaches the server for it), the server adds the boundary pauses and the runs, and
 * cuts parts of at most 20 minutes (inside silence where there is one; a cut through sound is inaudible). So the parts'
 * lengths must add up to the clock's duration exactly, and
 * each part starts where the previous one ends; anything else is refused, never stretched or padded.
 *
 * A transport and nothing else: every request goes through the AC-01 authorized seam the caller hands it (the bearer
 * in a header, never in a URL), the command id is the caller's (a retry asks with the same one, which the server answers
 * with the same set), the waiting between polls is the caller's, no file is written by JS (the native fetch writes into
 * the export folder), and nothing here is logged. CP2-B: the answer names its export set (`setId`, 0207), which the
 * delivery routes (`src/replay-distribution`) are addressed by.
 */
import type { ReplayPresentationClock } from '../replay-cosmos';
import type { ReplayExportAudioPart } from './export-engine';
import type { ReplayExportNative } from './native';

/** The seam's fetch (the AC-01 authorized fetch in production). */
export type ReplayExportAudioFetch = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ readonly ok: boolean; readonly status: number; json(): Promise<unknown> }>;

/** What the server lays out: each TEXT block's reading pace, in order, and the whole presentation's length. */
export interface ReplayExportPresentation {
  readonly textPaceMs: readonly number[];
  readonly durationMs: number;
}

export interface ReplayExportAudioOptions {
  /** The Replay Media Service's origin plus any base path, without a trailing slash. */
  readonly baseUrl: string;
  readonly fetch: ReplayExportAudioFetch;
  /** The bearer for the native fetch, as a header; null: signed out (nothing is fetched). */
  readonly authorization: () => Record<string, string> | null;
  readonly native: Pick<ReplayExportNative, 'fetchAudio'>;
  readonly packageId: string;
  readonly commandId: string;
  readonly presentation: ReplayExportPresentation;
  /** Waits between two asks while the server prepares the parts (the caller's clock: no timer here). */
  readonly wait: () => Promise<void>;
  /** How many times the server is asked before the export's audio is given up (a set still prepared). */
  readonly maxAsks: number;
}

export type ReplayExportAudioFailure =
  | 'NOT_FOUND' | 'COMMAND_REUSED' | 'LIVE_CALL_ACTIVE' | 'LAYOUT_MISMATCH' | 'BUSY' | 'REFUSED' | 'FAILED' | 'NOT_READY'
  | 'LENGTH_MISMATCH' | 'SIGNED_OUT' | 'INVALID';

/** Why the export has no audio: a bounded word only (the engine reports FAILED AUDIO whatever it is). */
export class ReplayExportAudioError extends Error {
  constructor(readonly failure: ReplayExportAudioFailure) {
    super(`REPLAY_EXPORT_AUDIO_${failure}`);
  }
}

export interface ReplayExportAudio {
  /** The engine's audio port: asks the server, waits for the parts, fetches each into `folder`. */
  prepare(folder: string): Promise<readonly ReplayExportAudioPart[]>;
  /** The engine's revalidation: the source still authorized, FINALIZED and CURRENT, the gate still open (the same command, asked again). */
  revalidate(): Promise<boolean>;
  /** Releases every part on the server (their erasure due). Whatever the answer, nothing more is asked of them. */
  release(): Promise<void>;
  /** CP2-B: the export set the fetched parts belong to (null before `prepare` found them READY). */
  setId(): string | null;
}

type ExportState = 'PENDING' | 'RUNNING' | 'READY' | 'FAILED' | 'RELEASED' | 'EXPIRED';
interface ExportAnswer {
  /** CP2-B (0207): the export set the parts belong to; the delivery routes are addressed by it. */
  readonly setId: string;
  readonly state: ExportState;
  readonly parts: readonly { readonly artifactId: string | null; readonly durationMs: number }[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const STATES: readonly ExportState[] = ['PENDING', 'RUNNING', 'READY', 'FAILED', 'RELEASED', 'EXPIRED'];
const LIVE: readonly ExportState[] = ['PENDING', 'RUNNING', 'READY'];
/** The V1 reading-pace bounds 0206 holds the stated paces to, and at most this many text items. */
export const EXPORT_PACE_MIN_MS = 3500;
export const EXPORT_PACE_MAX_MS = 12_000;
const PACES_MAX = 10_000;

const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const isMs = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const hasExactly = (v: Record<string, unknown>, keys: readonly string[]) => {
  const actual = Object.keys(v);
  return actual.length === keys.length && keys.every((k) => actual.includes(k));
};

/** The presentation the export's audio is laid out on: the clock's TEXT blocks, in order, and its duration. */
export function exportAudioPresentation(clock: ReplayPresentationClock): ReplayExportPresentation {
  return { textPaceMs: clock.blocks.filter((b) => b.kind === 'TEXT').map((b) => b.endMs - b.startMs), durationMs: clock.durationMs };
}

/** The export answer, exactly: a live set's parts (each READY part with its file), or a terminal set with none. */
export function decodeExportAudioAnswer(body: unknown): ExportAnswer | null {
  if (!isRecord(body) || !hasExactly(body, ['setId', 'state', 'parts', 'readableForMs', 'reason'])) return null;
  if (!(typeof body.setId === 'string' && UUID.test(body.setId))) return null;
  const setId = body.setId.toLowerCase();
  const state = (STATES as readonly unknown[]).includes(body.state) ? (body.state as ExportState) : null;
  if (state === null || !isMs(body.readableForMs) || !(body.reason === null || body.reason === 'EXPIRED' || body.reason === 'DELETED')) return null;
  if (!Array.isArray(body.parts)) return null;
  const parts: { artifactId: string | null; durationMs: number }[] = [];
  for (const part of body.parts) {
    if (!isRecord(part) || !isMs(part.durationMs) || part.durationMs < 1) return null;
    const keys = Object.keys(part);
    if (!(keys.length === 1 || (keys.length === 2 && 'artifactId' in part)) || !('durationMs' in part)) return null;
    if ('artifactId' in part && !(typeof part.artifactId === 'string' && UUID.test(part.artifactId))) return null;
    parts.push({ artifactId: 'artifactId' in part ? (part.artifactId as string).toLowerCase() : null, durationMs: part.durationMs });
  }
  if (!LIVE.includes(state)) return parts.length === 0 && body.readableForMs === 0 ? { setId, state, parts } : null;
  if (parts.length === 0) return null;
  if (state === 'READY' && parts.some((p) => p.artifactId === null)) return null;
  return { setId, state, parts };
}

export function createReplayExportAudio(options: ReplayExportAudioOptions): ReplayExportAudio {
  const { presentation } = options;
  const url = (path: string) => `${options.baseUrl}${path}`;
  let artifacts: readonly string[] = [];
  let preparedSet: string | null = null;

  const send = async (method: string, path: string, body?: string): Promise<{ status: number; body: unknown } | null> => {
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await options.fetch(url(path), body === undefined ? { method, headers } : { method, headers, body });
      let parsed: unknown;
      try { parsed = await response.json(); } catch { parsed = undefined; }
      return { status: response.status, body: parsed };
    } catch {
      return null;
    }
  };

  /** One ask: the set's answer, null when no answer was readable (the same command is asked again), or a refusal. */
  const ask = async (): Promise<ExportAnswer | null> => {
    const path = `/voice/transient/export/${encodeURIComponent(options.packageId)}/${encodeURIComponent(options.commandId)}`;
    const answer = await send('POST', path, JSON.stringify({ textPaceMs: presentation.textPaceMs }));
    if (answer === null || (answer.status >= 500 && answer.status !== 503)) return null;
    const outcome = isRecord(answer.body) ? answer.body.outcome : undefined;
    if (answer.status === 404) throw new ReplayExportAudioError('NOT_FOUND');
    if (answer.status === 409 && (outcome === 'COMMAND_REUSED' || outcome === 'LIVE_CALL_ACTIVE' || outcome === 'LAYOUT_MISMATCH')) {
      throw new ReplayExportAudioError(outcome);
    }
    if (answer.status === 503) throw new ReplayExportAudioError('BUSY');
    if (answer.status !== 200) throw new ReplayExportAudioError('REFUSED');
    const set = decodeExportAudioAnswer(answer.body);
    if (set === null) throw new ReplayExportAudioError('REFUSED');
    return set;
  };

  return {
    async prepare(folder) {
      void folder; // the native fetch writes into the export folder itself; the engine swept it just before.
      const paces = presentation.textPaceMs;
      if (!isMs(presentation.durationMs) || presentation.durationMs < 1 || paces.length > PACES_MAX
          || paces.some((p) => !Number.isSafeInteger(p) || p < EXPORT_PACE_MIN_MS || p > EXPORT_PACE_MAX_MS)
          || !UUID.test(options.packageId) || !UUID.test(options.commandId)) {
        throw new ReplayExportAudioError('INVALID');
      }
      let set: ExportAnswer | null = null;
      for (let n = 0; n < options.maxAsks; n += 1) {
        if (n > 0) await options.wait();
        set = await ask();
        if (set === null) continue;
        if (!LIVE.includes(set.state)) throw new ReplayExportAudioError('FAILED');
        if (set.state === 'READY') break;
      }
      if (set === null || set.state !== 'READY') throw new ReplayExportAudioError('NOT_READY');
      artifacts = set.parts.map((p) => p.artifactId!);
      preparedSet = set.setId;
      // The parts are the clock, end to end: their lengths add up to its duration exactly, or the audio is not used.
      if (set.parts.reduce((sum, p) => sum + p.durationMs, 0) !== presentation.durationMs) throw new ReplayExportAudioError('LENGTH_MISMATCH');
      const headers = options.authorization();
      if (headers === null) throw new ReplayExportAudioError('SIGNED_OUT');
      const out: ReplayExportAudioPart[] = [];
      let startMs = 0;
      for (const [index, part] of set.parts.entries()) {
        const path = await options.native.fetchAudio(url(`/voice/transient/${encodeURIComponent(part.artifactId!)}`), headers, index);
        out.push({ path, startUs: startMs * 1000 });
        startMs += part.durationMs;
      }
      return out;
    },

    async revalidate() {
      if (artifacts.length === 0) return false;
      // The SOURCE's truth and currency, not the parts' lifetime (the PO's acceptance of CP-β.3, 2026-11-29: no imposed
      // maximum duration, no unjustified failure). Asking again under the same command is a pure read in 0206: the
      // server re-checks the package (AUTHORIZED_FOR_DELIVERY, FINALIZED, CURRENT, the gate) before anything else and
      // refuses it with 404, then answers the command's own set and makes nothing. The parts are already on the phone,
      // so their 58-minute life on the server is no bound on an export that renders for longer: EXPIRED or RELEASED is
      // current; READY must be the very parts fetched.
      let set: ExportAnswer | null;
      try { set = await ask(); } catch { return false; }
      if (set === null) return false;
      if (set.state === 'EXPIRED' || set.state === 'RELEASED') return true;
      return set.state === 'READY' && set.parts.length === artifacts.length && set.parts.every((p, i) => p.artifactId === artifacts[i]);
    },

    async release() {
      const ids = artifacts;
      artifacts = [];
      for (const id of ids) await send('DELETE', `/voice/transient/${encodeURIComponent(id)}`);
    },

    setId: () => preparedSet,
  };
}
