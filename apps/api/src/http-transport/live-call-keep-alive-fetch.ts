import { Agent, request as httpsRequest, type RequestOptions } from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import type { Socket } from 'node:net';
import { Readable } from 'node:stream';
import { currentDeparture, leaveInTime } from '../ai-usage/provider-departure';

/**
 * S8B-05 CP2 (contract §5, L1) — the live call's OWN keep-alive HTTPS transport: one dedicated agent whose warm
 * connections serve only the call's reply generation and the call's reply synthesis. Background work (post-response
 * intelligence, structured adapters, voice notes) keeps the process default and never queues in front of a spoken reply,
 * and a call reply never waits behind it.
 *
 * It is a `fetch` because the two callers already take one (the DeepSeek SDK client and the Vertex speech adapter). It
 * implements only what they send: a URL or a string, a method, headers, a string or byte body and an AbortSignal. It never
 * follows a redirect (a 3xx is returned as itself, so `redirect: 'error'` callers still refuse it) and it asks for an
 * identity encoding, so the body is the provider's bytes. Nothing here reads, keeps or logs a body.
 */
export const LIVE_CALL_KEEP_ALIVE = { maxSockets: 8, maxFreeSockets: 4, keepAliveMsecs: 15_000, freeSocketTimeoutMs: 30_000 } as const;

type HttpsRequest = (url: URL, options: RequestOptions, callback: (response: IncomingMessage) => void) => ClientRequest;

export function liveCallKeepAliveAgent(): Agent {
  return new Agent({
    keepAlive: true,
    keepAliveMsecs: LIVE_CALL_KEEP_ALIVE.keepAliveMsecs,
    maxSockets: LIVE_CALL_KEEP_ALIVE.maxSockets,
    maxFreeSockets: LIVE_CALL_KEEP_ALIVE.maxFreeSockets,
    timeout: LIVE_CALL_KEEP_ALIVE.freeSocketTimeoutMs,
    scheduling: 'lifo',
  });
}

const abortError = (): Error => Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' });
const NO_BODY_STATUS = new Set([101, 204, 205, 304]);

function bodyBytes(body: unknown): Buffer | null {
  if (body === undefined || body === null) return null;
  if (typeof body === 'string') return Buffer.from(body, 'utf8');
  if (body instanceof Uint8Array) return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  throw new TypeError('LIVE_CALL_FETCH_BODY_UNSUPPORTED');
}

export function liveCallKeepAliveFetch(agent: Agent = liveCallKeepAliveAgent(), requestImpl: HttpsRequest = httpsRequest): typeof fetch {
  const keepAliveFetch = (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    if (input instanceof Request) return Promise.reject(new TypeError('LIVE_CALL_FETCH_REQUEST_UNSUPPORTED'));
    const url = new URL(String(input));
    if (url.protocol !== 'https:') return Promise.reject(new TypeError('LIVE_CALL_FETCH_HTTPS_ONLY'));
    const signal = init.signal ?? undefined;
    if (signal?.aborted) return Promise.reject(abortError());
    let body: Buffer | null;
    try {
      body = bodyBytes(init.body);
    } catch (error) {
      return Promise.reject(error);
    }
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, name) => { headers[name] = value; });
    headers['accept-encoding'] = 'identity';
    if (body) headers['content-length'] = String(body.byteLength);
    const departure = currentDeparture();

    return new Promise<Response>((resolve, reject) => {
      let settled = false;
      const request = requestImpl(url, { method: init.method ?? 'GET', headers, agent }, (response) => {
        settled = true;
        const responseHeaders = new Headers();
        for (const [name, value] of Object.entries(response.headers)) {
          if (Array.isArray(value)) value.forEach((item) => responseHeaders.append(name, item));
          else if (value !== undefined) responseHeaders.set(name, value);
        }
        const status = response.statusCode ?? 502;
        const onAbort = (): void => { response.destroy(abortError()); };
        signal?.addEventListener('abort', onAbort, { once: true });
        response.once('close', () => signal?.removeEventListener('abort', onAbort));
        if (NO_BODY_STATUS.has(status)) {
          response.resume();
          resolve(new Response(null, { status, headers: responseHeaders }));
          return;
        }
        resolve(new Response(Readable.toWeb(response) as ReadableStream<Uint8Array>, { status, headers: responseHeaders }));
      });
      const onAbort = (): void => {
        request.destroy(abortError());
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      request.once('close', () => signal?.removeEventListener('abort', onAbort));
      request.once('error', (error) => {
        if (!settled) {
          settled = true;
          reject(signal?.aborted ? abortError() : error);
        }
      });
      if (!departure) {
        request.end(body ?? undefined);
        return;
      }
      // 0323: written only once the connection is there, and only inside the time it was let go for.
      const leave = (): void => {
        void leaveInTime(departure, () => { if (!request.destroyed) request.end(body ?? undefined); }, (reason) => { request.destroy(reason); });
      };
      request.once('socket', (socket: Socket & { secureConnecting?: boolean; encrypted?: boolean }) => {
        if (socket.connecting || socket.secureConnecting) socket.once(socket.encrypted ? 'secureConnect' : 'connect', leave);
        else leave();
      });
    });
  };
  return keepAliveFetch as typeof fetch;
}

let processLiveCallFetch: typeof fetch | undefined;

/** The ONE process-wide live call transport: the call's reply generation and its reply synthesis share its warm pool. */
export function liveCallFetch(): typeof fetch {
  processLiveCallFetch ??= liveCallKeepAliveFetch();
  return processLiveCallFetch;
}

/**
 * RECOVERY-01 Task 9.1, Directive v1.4 §5 — the call's provider connections are opened when the call starts, so its first
 * reply and its first synthesis do not pay the connection setup. Evidence (2026-12-08, this host, unauthenticated HEAD,
 * six cold and six warm each): the speech host's cold setup took 775 – 798 ms against 147 – 156 ms warm; the brain's
 * 152 – 207 ms against 49 – 53 ms. v1.3's only two first-token stalls (2 of 273) were the process's very first request.
 *
 * What it is: one unauthenticated `HEAD /` per origin over the call's own keep-alive agent. No credential, no body, no
 * model, nothing the provider can bill; the response is read and dropped so the socket returns to the pool warm. Never
 * awaited by the call (it adds no delay), bounded by `timeoutMs`, at most once per origin per `minIntervalMs` (below the
 * pool's idle timeout, so a warm socket is not re-warmed), https origins only; every failure is ignored.
 */
export const LIVE_CALL_WARM_UP = Object.freeze({ timeoutMs: 3_000, minIntervalMs: 20_000 });

const lastWarmUp = new Map<string, number>();

/** Starts the warm-up of each origin not warmed recently; returns the origins it started (evidence, tests). */
export function liveCallWarmUp(origins: readonly string[], fetchImpl: typeof fetch = liveCallFetch(), now: () => number = Date.now): string[] {
  const started: string[] = [];
  for (const origin of new Set(origins)) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      continue;
    }
    if (url.protocol !== 'https:' || url.origin !== origin) continue;
    const at = now();
    const last = lastWarmUp.get(origin);
    if (last !== undefined && at - last < LIVE_CALL_WARM_UP.minIntervalMs) continue;
    lastWarmUp.set(origin, at);
    started.push(origin);
    void fetchImpl(`${origin}/`, { method: 'HEAD', signal: AbortSignal.timeout(LIVE_CALL_WARM_UP.timeoutMs) })
      .then((response) => response.arrayBuffer())
      .catch(() => undefined);
  }
  return started;
}

/** Tests only: forget when each origin was last warmed. */
export function resetLiveCallWarmUpForTests(): void {
  lastWarmUp.clear();
}
