import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { OPENAI_API_BASE_URL } from '../openai-client';

/**
 * RECOVERY-01 Task 9.1 (T91-X1 evidence review) — a FAKE OpenAI Responses endpoint on 127.0.0.1, for tests only (never
 * composed by a module). The real OpenAI SDK reaches it through the live call's own `fetchImpl` seam
 * (`OpenAIModelRouter.forLiveCall(..., fetch)`), so a reply runs through the real SDK, its real SSE parser and a real socket:
 * the transport the live call uses, with the provider replaced. Each request takes the next scripted behaviour. It keeps,
 * per request, when it arrived, when its headers were sent and when the client closed it (the proof that an abort reached
 * the transport) - times and counts only; the request body is parsed for its model, stream flag and token bound only.
 */
export type LoopbackStep =
  | { readonly waitMs: number }
  | { readonly event: Record<string, unknown> }
  /** Keeps the stream open, sending nothing, until the client closes it. */
  | { readonly hang: true };

export type LoopbackBehaviour =
  /** Headers after `headersAfterMs` (default 0), then the steps; the response ends after the last step. */
  | { readonly kind: 'stream'; readonly headersAfterMs?: number; readonly steps: readonly LoopbackStep[] }
  /** No status line, no headers, ever: the request waits until the client gives up. */
  | { readonly kind: 'silent' }
  /** An HTTP error with the provider's JSON error body. */
  | { readonly kind: 'status'; readonly status: number; readonly afterMs?: number; readonly headers?: Record<string, string>; readonly code?: string };

export interface LoopbackRequest {
  readonly arrivedMs: number;
  headersMs: number | null;
  closedMs: number | null;
  readonly model: unknown;
  readonly stream: unknown;
  readonly maxOutputTokens: unknown;
}

export const loopbackTextDelta = (delta: string) => ({ type: 'response.output_text.delta', delta });
export const loopbackRefusalDelta = (delta: string) => ({ type: 'response.refusal.delta', delta });
const USAGE = { input_tokens: 9, input_tokens_details: { cached_tokens: 0 }, output_tokens: 4, output_tokens_details: { reasoning_tokens: 0 } };
export const loopbackCompleted = { type: 'response.completed', response: { status: 'completed', usage: USAGE } };
export const loopbackIncomplete = (reason: string) => ({ type: 'response.incomplete', response: { status: 'incomplete', incomplete_details: { reason }, usage: USAGE } });

export class LoopbackOpenAIResponses {
  readonly requests: LoopbackRequest[] = [];
  private readonly script: LoopbackBehaviour[] = [];
  private readonly open = new Set<ServerResponse>();
  private server: Server | null = null;
  private base = '';
  private epoch = Date.now();

  /** Queues behaviours for the next requests, in order; when the queue is empty a request gets a normal answer. */
  next(...behaviours: LoopbackBehaviour[]): this {
    this.script.push(...behaviours);
    return this;
  }

  /** Forgets the requests and any behaviour a test queued but did not use. */
  reset(): void {
    this.requests.length = 0;
    this.script.length = 0;
  }

  /** Request times are measured from here (a test calls it when its reply starts). */
  mark(): void {
    this.epoch = Date.now();
  }

  async start(): Promise<void> {
    this.server = createServer((request, response) => void this.handle(request, response));
    await new Promise<void>((resolve) => this.server!.listen(0, '127.0.0.1', resolve));
    this.base = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/v1`;
  }

  async stop(): Promise<void> {
    for (const response of this.open) response.destroy();
    this.open.clear();
    if (this.server) await new Promise<void>((resolve) => this.server!.close(() => resolve()));
    this.server = null;
  }

  /** The live call's fetch seam: the SDK's own request, sent to this server instead of OpenAI (never anywhere else). */
  readonly fetch: typeof fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(OPENAI_API_BASE_URL)) throw new Error('LOOPBACK_UNEXPECTED_URL');
    return globalThis.fetch(this.base + url.slice(OPENAI_API_BASE_URL.length), init);
  };

  private now(): number {
    return Date.now() - this.epoch;
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    this.open.add(response);
    let chunks = '';
    for await (const chunk of request) chunks += String(chunk);
    let body: Record<string, unknown> = {};
    try { body = JSON.parse(chunks) as Record<string, unknown>; } catch { /* kept empty */ }
    const record: LoopbackRequest = { arrivedMs: this.now(), headersMs: null, closedMs: null, model: body.model, stream: body.stream, maxOutputTokens: body.max_output_tokens };
    this.requests.push(record);
    let closed = false;
    response.on('close', () => {
      closed = true;
      record.closedMs = this.now();
      this.open.delete(response);
    });
    const wait = (ms: number) => new Promise<void>((resolve) => {
      if (closed) return resolve();
      const timer = setTimeout(resolve, ms);
      response.once('close', () => { clearTimeout(timer); resolve(); });
    });
    const behaviour: LoopbackBehaviour = this.script.shift() ?? { kind: 'stream', steps: [{ event: loopbackTextDelta('Hello there.') }, { event: loopbackCompleted }] };

    if (behaviour.kind === 'silent') return;
    if (behaviour.kind === 'status') {
      await wait(behaviour.afterMs ?? 0);
      if (closed) return;
      record.headersMs = this.now();
      response.writeHead(behaviour.status, { 'content-type': 'application/json', ...(behaviour.headers ?? {}) });
      response.end(JSON.stringify({ error: { message: 'injected', type: 'injected', code: behaviour.code ?? null } }));
      return;
    }
    await wait(behaviour.headersAfterMs ?? 0);
    if (closed) return;
    record.headersMs = this.now();
    response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    response.flushHeaders();
    let sequence = 0;
    for (const step of behaviour.steps) {
      if (closed) return;
      if ('waitMs' in step) await wait(step.waitMs);
      else if ('hang' in step) await wait(2 ** 31 - 1);
      else {
        response.write(`event: ${String(step.event.type)}\ndata: ${JSON.stringify({ ...step.event, sequence_number: sequence })}\n\n`);
        sequence += 1;
      }
    }
    if (!closed) response.end();
  }
}
