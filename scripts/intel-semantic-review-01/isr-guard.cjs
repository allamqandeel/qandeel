'use strict';
// INTEL-SEMANTIC-REVIEW-01 (ISR-01) — network and spend guard PRELOAD for ARC 1's paid calibration and evaluation runs
// (operator-only; never a CI step; never imported by production code). DERIVED from scripts/ctkl-01/openai-guard.cjs by
// three changes only: (1) the Product Owner's ISR-01 hard cap (USD 3.00 TOTAL 2026-12-14, OD-6; raised to USD 30.00 TOTAL
// 2026-12-15), cumulative across every
// paid run of one state file; (2) its own spend-state schema (ISR01_SPEND_STATE_V1), so a CTKL-01 state is never resumed;
// (3) the declared disposable database is the ISR-01 loopback cluster 127.0.0.1:55630 (scripts/intel-semantic-review-01/
// isr-db.mjs). The global name and the CTKL_* variables are kept so scripts/ctkl-01/simulated-openai.cjs and the shared
// harness pieces work unchanged. The original header follows.
//
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01) — network and spend guard PRELOAD for the real-provider verification of GPT-6 Luna
// and text-embedding-3-small (operator-only; never a CI step; never imported by production code). Loaded with
// `node --require` BEFORE ts-node and every production module, on the pattern of scripts/s8a-02/network-guard.cjs. Two
// differences from that guard:
//   1. PROSPECTIVE RESERVATION. Every request reserves its UPPER-BOUND cost before a byte is sent; the cap holds
//      settled actual + every outstanding reservation + this reservation. Concurrent requests can therefore never spend
//      past the cap together, and a crash mid-request leaves its reservation counted (the state is written before sending).
//   2. SIMULATION BELOW THE GUARD. scripts/ctkl-01/simulated-openai.cjs is preloaded AFTER this guard and installs itself as
//      the guard's TRANSPORT (installSimulatedTransport), so every simulated request still passes the URL / model / byte /
//      attempt / cost checks and is reserved, settled and recorded exactly as a paid one. Outside simulated mode a transport
//      cannot be installed; in simulated mode no request leaves without one, and no socket may ever open.
//
// Allowed: HTTPS POST to https://api.openai.com/v1/responses and https://api.openai.com/v1/embeddings (with their DNS / TLS
// only while such a request is in flight). Everything else throws — other hosts and paths (including
// /v1/responses/input_tokens, whose billing is not documented), http, https.request, http2, raw net / dgram, other DNS.
// Bodies are read only for their byte length, model, max_output_tokens / dimensions and the reported usage numbers; no text,
// prompt, header or key is logged or stored.
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const tls = require('node:tls');
const http = require('node:http');
const https = require('node:https');
const http2 = require('node:http2');
const dns = require('node:dns');
const dgram = require('node:dgram');

// ------------------------------------------------------------------------------------------------ prices (USD per 1M tokens)
// VERIFY BEFORE RUN — verified 2026-12-05, developers.openai.com/api/docs/pricing (gpt-6-luna: input 0.10, cached input 0.01,
// cache write 0.125 (30 min), output 0.50; text-embedding-3-small: 0.02). Model id exactly `gpt-6-luna` (no dated snapshot).
// Prompts over 272,000 input tokens are billed 2x input / 1.5x output for the WHOLE request: such a request is REFUSED here
// (see LONG_CONTEXT_MAX_BODY_BYTES), never priced.
const PRICES = Object.freeze({
  'gpt-6-luna': Object.freeze({ input: 0.10, cachedInput: 0.01, cacheWrite: 0.125, output: 0.50 }),
  'text-embedding-3-small': Object.freeze({ input: 0.02 }),
});
const ENDPOINT_MODEL = Object.freeze({
  'https://api.openai.com/v1/responses': 'gpt-6-luna',
  'https://api.openai.com/v1/embeddings': 'text-embedding-3-small',
});
const OPENAI_HOST = 'api.openai.com';
// A token is at least one UTF-8 byte, so a body of at most 272,000 bytes can never cross the 272,000-token long-context
// threshold; a larger body COULD, and is refused before sending.
const LONG_CONTEXT_MAX_BODY_BYTES = 272_000;
// ISR-01: the Product Owner's total hard cap. 2026-12-14 (OD-6): USD 3.00. Raised 2026-12-15 ("ARC 1 — Continued
// Implementation & Baseline Authorization", §1) to USD 30.00 TOTAL, cumulative with the USD 0.7888 already spent. Raised
// 2026-12-20 (Stage 3 approval, D-S3-8) to USD 35.50 TOTAL, cumulative with the USD 23.6635 already spent. Each
// raise is an entry of CAP_RAISES; a state at an earlier cap is carried forward ONLY along that list, with the raise
// recorded in the state (never reset, never a fresh state). Raised 2026-12-21 (PO "Maximum Cognitive Freedom & Targeted
// Closure" §2) to USD 37.00 TOTAL, cumulative.
const HARD_CAP_USD = 37.00;
const CAP_RAISES = [{ fromUsd: 3.00, toUsd: 30.00, authority: 'PO 2026-12-15 ARC 1 Continued Implementation & Baseline Authorization §1' },
  { fromUsd: 30.00, toUsd: 35.50, authority: 'PO 2026-12-20 Stage 3 approval D-S3-8 (tranche T-S3 USD 10.35, D-9 moved to the AI cost audit; USD 1.00 kept for the FIE shadow)' },
  { fromUsd: 35.50, toUsd: 37.00, authority: 'PO 2026-12-21 Maximum Cognitive Freedom & Targeted Closure §2 (cumulative ceiling USD 37.00; G4-E and E2 reserves kept)' }];
// The baseline replays thousands of turns (each turn ~10 requests); the attempt ceiling is a runaway stop, not a budget.
const HARD_MAX_ATTEMPTS = 40000;

// ------------------------------------------------------------------------------------------------ 1. environment scrub
// Inherited database / provider / proxy variables are deleted (names recorded, values never read). Kept: the key, the
// declared qualification mode and the explicit selection / tuning variables the production loaders read (the launcher
// built this process's environment from an allow-list; this is the second line).
const KEEP = new Set(['OPENAI_API_KEY', 'OPENAI_QUALIFICATION_MODE', 'MODEL_PROVIDER', 'READING_EMBEDDINGS', 'OPENAI_EMBEDDING_DIMENSIONS',
  'READING_EMBEDDING_QUERY_TIMEOUT_MS', 'READING_EMBEDDING_INDEX_TIMEOUT_MS', 'READING_EMBEDDING_INDEX_INTERVAL_MS', 'READING_MEANING_DOOR', 'READING_MEANING_DOOR_LIMIT',
  'OPENAI_REPLY_FAST_REASONING_EFFORT', 'OPENAI_REPLY_DEEP_REASONING_EFFORT', 'OPENAI_LIVE_CALL_REASONING_EFFORT']);
const KEEP_PATTERN = /^[A-Z_]+_REASONING_EFFORT$/u; // a role's `<ROLE>_REASONING_EFFORT` (brain-provider.ts)
const SCRUB = /^(?:PG[A-Z0-9_]*|DATABASE_URL|SUPABASE_[A-Z0-9_]*|REDIS[A-Z0-9_]*|OPENAI_[A-Z0-9_]*|DEEPSEEK_[A-Z0-9_]*|ANTHROPIC_[A-Z0-9_]*|GEMINI_[A-Z0-9_]*|GOOGLE_[A-Z0-9_]*|MODEL_PROVIDER|READING_[A-Z0-9_]*|[A-Z0-9_]+_(?:PROVIDER|MODEL)|[A-Za-z0-9_]*[Pp][Rr][Oo][Xx][Yy]|NODE_EXTRA_CA_CERTS|NODE_TLS_REJECT_UNAUTHORIZED|SSL_CERT_[A-Z_]+)$/u;
const scrubbed = Object.keys(process.env).filter((n) => SCRUB.test(n) && !KEEP.has(n) && !KEEP_PATTERN.test(n)).sort();
for (const n of scrubbed) delete process.env[n];

// ------------------------------------------------------------------------------------------------ 2. mode, caps, state
const SIMULATED = process.env.CTKL_SIMULATED === '1';
const MODE = SIMULATED ? 'simulated' : 'paid';
const readCap = () => {
  const raw = process.env.CTKL_CAP_USD;
  if (raw === undefined || raw === '') return HARD_CAP_USD;
  const value = Number(raw);
  // A LOWER cap may be declared (the refusal tests use a tiny one); never a higher one.
  if (!Number.isFinite(value) || value <= 0 || value > HARD_CAP_USD) throw new Error(`CTKL01_GUARD: CTKL_CAP_USD must be in (0, ${HARD_CAP_USD}]`);
  return value;
};
const readMaxAttempts = () => {
  const raw = process.env.CTKL_MAX_ATTEMPTS;
  if (raw === undefined || raw === '') return HARD_MAX_ATTEMPTS;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0 || value > HARD_MAX_ATTEMPTS) throw new Error(`CTKL01_GUARD: CTKL_MAX_ATTEMPTS must be an integer in [0, ${HARD_MAX_ATTEMPTS}]`);
  return value;
};
const CAP_USD = readCap();
const MAX_ATTEMPTS = readMaxAttempts();
const statePath = process.env.CTKL_SPEND_STATE ?? '';
if (!statePath || !path.isAbsolute(statePath)) throw new Error('CTKL01_GUARD: CTKL_SPEND_STATE must be an absolute path');
let spend = { schema: 'ISR01_SPEND_STATE_V1', mode: MODE, capUsd: CAP_USD, maxAttempts: MAX_ATTEMPTS, settledUsd: 0, attempts: [] };
if (fs.existsSync(statePath)) {
  spend = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  if (spend.schema !== 'ISR01_SPEND_STATE_V1') throw new Error('CTKL01_GUARD: the spend state is not a CTKL-01 state');
  if (spend.mode !== MODE) throw new Error(`CTKL01_GUARD: the spend state belongs to a ${spend.mode} run, not ${MODE}`);
  // An authorized raise carries a state forward (recorded); anything else is refused.
  for (const r of CAP_RAISES) if (spend.capUsd === r.fromUsd && r.toUsd <= CAP_USD && !process.env.CTKL_CAP_USD) {
    (spend.capRaises ??= []).push({ ...r, at: new Date().toISOString(), settledUsdAtRaise: spend.settledUsd, attemptsAtRaise: spend.attempts.length });
    spend.capUsd = r.toUsd;
  }
  if (spend.maxAttempts !== MAX_ATTEMPTS && !process.env.CTKL_MAX_ATTEMPTS && MAX_ATTEMPTS === HARD_MAX_ATTEMPTS && spend.maxAttempts < MAX_ATTEMPTS) {
    (spend.attemptCeilingRaises ??= []).push({ from: spend.maxAttempts, to: MAX_ATTEMPTS, at: new Date().toISOString() });
    spend.maxAttempts = MAX_ATTEMPTS;
  }
  if (spend.capUsd !== CAP_USD || spend.maxAttempts !== MAX_ATTEMPTS) throw new Error('CTKL01_GUARD: the spend state caps differ from the declared caps');
  // A request that was reserved and never settled (a crash mid-request) stays charged at its reservation, never zero.
  for (const a of spend.attempts) if (!a.settled) { a.settled = true; a.actualUsd = a.reservationUsd; a.usageSource = 'unsettled-at-crash'; spend.settledUsd += a.reservationUsd; }
}
// Written synchronously after EVERY change; created (with its directory) now, so an unwritable state stops the run before
// any attempt exists.
const persist = () => fs.writeFileSync(statePath, JSON.stringify(spend, null, 2));
fs.mkdirSync(path.dirname(statePath), { recursive: true });
persist();
if (spend.settledUsd >= CAP_USD) throw new Error(`CTKL01_GUARD: the cap of USD ${CAP_USD} is already reached in this spend state; nothing was sent`);

const run = { label: process.env.CTKL_RUN_LABEL ?? null, attemptsThisRun: 0, blocked: [], scrubbed };
// THE QUOTA STOP (Product Owner, 2026-12-18). A request the provider REFUSES because the account has no quota left
// (HTTP 429, insufficient_quota) was not processed: it is recorded with its reservation (refusedReservationUsd) and
// settles at zero - reserved cost and settled cost are kept apart - and the whole evaluation stops at once: a stop file
// is written beside every lane (the `spend` directory), this process exits 4, and no guard sends anything while the file
// exists. The operator removes the file after the account's owner has restored the quota.
const QUOTA_CODES = new Set(['insufficient_quota', 'credit_balance_exhausted', 'billing_hard_limit_reached']);
const quotaStopFile = (() => {
  let d = path.dirname(statePath);
  for (let i = 0; i < 4; i += 1) { if (path.basename(d) === 'spend') return path.join(d, 'PROVIDER_QUOTA_EXHAUSTED.json'); d = path.dirname(d); }
  return path.join(path.dirname(statePath), 'PROVIDER_QUOTA_EXHAUSTED.json');
})();
const outstanding = new Map(); // attempt n -> reservation (USD), until settled
const outstandingUsd = () => [...outstanding.values()].reduce((s, v) => s + v, 0);

function forbid(what) {
  run.blocked.push(what);
  const e = new Error(`CTKL01_NETWORK_FORBIDDEN:${what}`); e.code = 'CTKL01_NETWORK_FORBIDDEN'; throw e;
}

// ------------------------------------------------------------------------------------------------ 3. reservation formulas
// /v1/responses: inputTokensUpperBound = UTF-8 byte length of the WHOLE JSON body (a token is >= 1 byte); every input token
// is priced at the HIGHEST input rate (cache write 0.125 > uncached 0.10 > cached 0.01); the output upper bound is the
// request's own max_output_tokens (reasoning tokens are billed as output and live inside it). A request without it is refused.
//   reservation = bodyBytes x 0.125 / 1e6 + max_output_tokens x 0.50 / 1e6
// /v1/embeddings: input tokens <= UTF-8 bytes of the whole JSON body (a superset of the input texts).
//   reservation = bodyBytes x 0.02 / 1e6
function reservationOf(endpoint, bodyBytes, parsed) {
  if (endpoint.endsWith('/responses')) {
    const p = PRICES['gpt-6-luna'];
    return (bodyBytes * Math.max(p.input, p.cacheWrite, p.cachedInput) + Number(parsed.max_output_tokens) * p.output) / 1e6;
  }
  return (bodyBytes * PRICES['text-embedding-3-small'].input) / 1e6;
}
// Settlement from the provider's own usage. Responses: cached tokens at the cached rate; cache-write tokens at the cache-write
// rate; the rest at the uncached rate — but when the response does NOT report cache_write_tokens, the uncached remainder is
// charged at the cache-write rate (it may have been written to the cache; the safe direction). Embeddings: prompt tokens.
function actualOf(endpoint, usage) {
  if (endpoint.endsWith('/responses')) {
    const p = PRICES['gpt-6-luna'];
    const input = usage.input; const cached = usage.cached ?? 0; const write = usage.cacheWrite;
    const uncached = Math.max(0, input - cached - (write ?? 0));
    return (cached * p.cachedInput + (write ?? 0) * p.cacheWrite + uncached * (write === null ? p.cacheWrite : p.input) + usage.output * p.output) / 1e6;
  }
  return (usage.promptTokens * PRICES['text-embedding-3-small'].input) / 1e6;
}
const int = (v) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
function responsesUsage(u) {
  if (!u || typeof u !== 'object') return null;
  const input = int(u.input_tokens); const output = int(u.output_tokens);
  if (input === null || output === null) return null;
  return { input, cached: int(u.input_tokens_details?.cached_tokens), cacheWrite: int(u.input_tokens_details?.cache_write_tokens), output,
    reasoning: int(u.output_tokens_details?.reasoning_tokens) };
}
function embeddingsUsage(u) {
  if (!u || typeof u !== 'object') return null;
  const promptTokens = int(u.prompt_tokens) ?? int(u.total_tokens);
  return promptTokens === null ? null : { promptTokens, totalTokens: int(u.total_tokens) };
}

// ------------------------------------------------------------------------------------------------ 4. fetch
const nativeFetch = globalThis.fetch;
let transport = SIMULATED ? null : nativeFetch;
let openAIInFlight = 0;

async function guardedFetch(input, init) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url;
  const endpoint = typeof url === 'string' ? url : String(url);
  const expectedModel = ENDPOINT_MODEL[endpoint];
  if (expectedModel === undefined) forbid(`fetch:${endpoint.slice(0, 80)}`);
  if (fs.existsSync(quotaStopFile)) forbid('fetch:provider-quota-exhausted');
  if (String(init?.method ?? 'GET').toUpperCase() !== 'POST') forbid('fetch:method');
  if (transport === null) forbid('fetch:simulated-transport-missing');
  const body = typeof init?.body === 'string' ? init.body : null;
  if (body === null) forbid('fetch:unreadable-body');
  let parsed;
  try { parsed = JSON.parse(body); } catch { forbid('fetch:unparseable-body'); }
  if (parsed?.model !== expectedModel) forbid(`fetch:model-not-allowed:${String(parsed?.model).slice(0, 40)}`);
  const bodyBytes = Buffer.byteLength(body, 'utf8');
  const isResponses = endpoint.endsWith('/responses');
  if (isResponses && !(Number.isSafeInteger(parsed.max_output_tokens) && parsed.max_output_tokens > 0)) forbid('fetch:no-max-output-tokens');
  if (isResponses && bodyBytes > LONG_CONTEXT_MAX_BODY_BYTES) forbid('fetch:long-context-threshold');
  if (spend.attempts.length >= MAX_ATTEMPTS) forbid('fetch:attempt-cap');
  const reservationUsd = reservationOf(endpoint, bodyBytes, parsed);
  if (spend.settledUsd + outstandingUsd() + reservationUsd > CAP_USD) forbid('fetch:cost-cap');

  const stream = isResponses && parsed.stream === true;
  const attempt = {
    n: spend.attempts.length + 1, run: run.label, endpoint: isResponses ? 'responses' : 'embeddings', model: parsed.model, stream,
    startedAt: new Date().toISOString(), requestBytes: bodyBytes,
    ...(isResponses ? { maxOutputTokens: parsed.max_output_tokens, reasoningEffort: parsed.reasoning?.effort ?? null, structured: parsed.text?.format?.type === 'json_schema' }
      : { inputs: Array.isArray(parsed.input) ? parsed.input.length : 1, dimensions: parsed.dimensions ?? null }),
    reservationUsd, actualUsd: null, settled: false, usage: null, usageSource: null, httpStatus: null, headersMs: null, totalMs: null,
  };
  // Counted, reserved and persisted BEFORE sending: a crash can never hide a sent request from the cap.
  spend.attempts.push(attempt); outstanding.set(attempt.n, reservationUsd); run.attemptsThisRun += 1; persist();
  const t0 = performance.now();
  openAIInFlight += 1;
  let released = false;
  const settle = (usage) => {
    if (attempt.settled) return;
    const actual = usage ? actualOf(endpoint, usage) : reservationUsd; // unknown usage = the reservation, never zero
    attempt.usage = usage; attempt.usageSource = usage ? 'reported' : 'unknown'; attempt.actualUsd = actual; attempt.settled = true;
    attempt.totalMs = Math.round(performance.now() - t0);
    outstanding.delete(attempt.n); spend.settledUsd += actual; persist();
    if (!released) { released = true; openAIInFlight -= 1; }
  };
  let response;
  try {
    response = await transport(input, init);
  } catch (error) {
    attempt.headersMs = Math.round(performance.now() - t0); attempt.transportError = error?.name ?? 'Error';
    settle(null); // an aborted request may still have been billed
    throw error;
  }
  attempt.httpStatus = response.status;
  attempt.headersMs = Math.round(performance.now() - t0);
  const isEventStream = /text\/event-stream/iu.test(response.headers.get('content-type') ?? '');
  if (stream && isEventStream && response.body) {
    // The stream is TEED, never altered: the caller reads one branch byte-for-byte; the guard reads the other only for the
    // terminal event's usage (response.completed / incomplete / failed). Settled when the guard's branch ends or fails.
    const [toCaller, toGuard] = response.body.tee();
    (async () => {
      let usage = null;
      try {
        const reader = toGuard.getReader(); const decoder = new TextDecoder(); let buffer = '';
        const take = (block) => {
          for (const line of block.split(/\r?\n/u)) {
            if (!line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (!data || data === '[DONE]') continue;
            let event; try { event = JSON.parse(data); } catch { continue; }
            if (event?.type === 'response.completed' || event?.type === 'response.incomplete' || event?.type === 'response.failed') {
              usage = responsesUsage(event.response?.usage) ?? usage;
              attempt.terminal = event.type;
            }
            if (event?.type === 'response.output_text.delta' && attempt.firstDeltaMs === undefined) attempt.firstDeltaMs = Math.round(performance.now() - t0);
          }
        };
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let cut;
          while ((cut = buffer.search(/\r?\n\r?\n/u)) >= 0) { const m = /\r?\n\r?\n/u.exec(buffer); take(buffer.slice(0, cut)); buffer = buffer.slice(cut + m[0].length); }
        }
        if (buffer) take(buffer);
      } catch (error) { attempt.streamError = error?.name ?? 'Error'; }
      settle(usage);
    })();
    return new Response(toCaller, { status: response.status, statusText: response.statusText, headers: response.headers });
  }
  try {
    const json = await response.clone().json();
    if (response.status >= 400) attempt.providerError = { type: String(json?.error?.type ?? ''), code: String(json?.error?.code ?? '') };
    if (response.status === 429 && (QUOTA_CODES.has(attempt.providerError.type) || QUOTA_CODES.has(attempt.providerError.code))) {
      attempt.usage = null; attempt.usageSource = 'provider-refused-quota'; attempt.refusedReservationUsd = reservationUsd; attempt.actualUsd = 0; attempt.settled = true;
      attempt.totalMs = Math.round(performance.now() - t0); outstanding.delete(attempt.n);
      spend.refusedReservedUsd = (spend.refusedReservedUsd ?? 0) + reservationUsd;
      spend.providerQuotaExhausted = { at: new Date().toISOString(), attempt: attempt.n, code: attempt.providerError.code || attempt.providerError.type };
      persist();
      fs.writeFileSync(quotaStopFile, JSON.stringify({ schema: 'ISR01_PROVIDER_QUOTA_STOP_V1', ...spend.providerQuotaExhausted, run: run.label, state: statePath }, null, 2));
      console.error('[isr-01 guard] PROVIDER QUOTA EXHAUSTED: the evaluation stops; nothing more is sent.');
      process.exit(4);
    }
    if (isResponses) { attempt.status = typeof json?.status === 'string' ? json.status : null; settle(responsesUsage(json?.usage)); }
    else settle(embeddingsUsage(json?.usage));
  } catch (error) { attempt.bodyError = error?.name ?? 'Error'; settle(null); }
  return response;
}
globalThis.fetch = guardedFetch;

// ------------------------------------------------------------------------------------------------ 5. lower transports
// Only the OpenAI TLS connection while a sanctioned fetch is in flight, and never in simulated mode.
const allowOpenAISocket = (host, port) => !SIMULATED && host === OPENAI_HOST && port === 443 && openAIInFlight > 0;
// CTKL-01 Task 6 E (the integrated acceptance stage): the production composition under test needs its disposable database.
// ONLY when the launcher declares it (CTKL_DISPOSABLE_DB=127.0.0.1:55561, set for the acceptance stage alone) and ONLY that
// exact loopback address and port (the shared disposable cluster; never :55492). Every other loopback port, host or pipe
// stays refused; without the declaration nothing changes (the self-test probes both).
// Two loopback clusters only: 55630 (the ISR-01 cluster, no pgvector) and 55640 (PostgreSQL 17.10 + pgvector 0.8.7, the CI pin).
// ISR-01 ARC 2 / Stage 4 (2026-12-22): 55840 is Stage 4's own loopback cluster (PostgreSQL 17 + pgvector), kept apart from the two above.
const DISPOSABLE_DB = ['127.0.0.1:55630', '127.0.0.1:55640', '127.0.0.1:55840'].includes(process.env.CTKL_DISPOSABLE_DB ?? '') ? Object.freeze({ host: '127.0.0.1', port: Number(process.env.CTKL_DISPOSABLE_DB.split(':')[1]) }) : null;
const allowDisposableDb = (host, port) => DISPOSABLE_DB !== null && host === DISPOSABLE_DB.host && port === DISPOSABLE_DB.port;
const originalConnect = net.Socket.prototype.connect;
function target(args) {
  const a = args[0];
  if (a !== null && typeof a === 'object') return a.path ? { host: `pipe:${a.path}`, port: null } : { host: a.host ?? 'localhost', port: Number(a.port) };
  if (typeof a === 'string' && !/^\d+$/u.test(a)) return { host: `pipe:${a}`, port: null };
  return { host: typeof args[1] === 'string' ? args[1] : 'localhost', port: Number(a) };
}
net.Socket.prototype.connect = function guardedConnect(...args) {
  const { host, port } = target(args);
  if (!allowOpenAISocket(host, port) && !allowDisposableDb(host, port)) forbid(`net.connect:${host}:${port}`);
  return originalConnect.apply(this, args);
};
const originalTlsConnect = tls.connect;
tls.connect = function guardedTlsConnect(...args) {
  const o = (args[0] !== null && typeof args[0] === 'object') ? args[0] : (typeof args[2] === 'object' ? args[2] : {});
  const host = o.servername ?? o.host ?? (typeof args[1] === 'string' ? args[1] : undefined);
  const port = Number(o.port ?? args[0]);
  if (!allowOpenAISocket(host, port)) forbid(`tls.connect:${host}:${port}`);
  return originalTlsConnect.apply(this, args);
};
http.request = () => forbid('http.request'); http.get = () => forbid('http.get');
https.request = () => forbid('https.request'); https.get = () => forbid('https.get');
http2.connect = () => forbid('http2.connect'); dgram.createSocket = () => forbid('dgram.createSocket');
const originalLookup = dns.lookup;
dns.lookup = function guardedLookup(hostname, ...rest) {
  if (!(hostname === OPENAI_HOST && !SIMULATED && openAIInFlight > 0)) forbid(`dns.lookup:${hostname}`);
  return originalLookup.call(this, hostname, ...rest);
};
for (const name of ['resolve', 'resolve4', 'resolve6', 'resolveAny', 'resolveCname', 'resolveMx', 'resolveNs', 'resolveSrv', 'resolveTxt', 'reverse']) dns[name] = () => forbid(`dns.${name}`);
const originalPromisesLookup = dns.promises.lookup;
dns.promises.lookup = async function (hostname, ...rest) {
  if (!(hostname === OPENAI_HOST && !SIMULATED && openAIInFlight > 0)) forbid(`dns.promises.lookup:${hostname}`);
  return originalPromisesLookup.call(this, hostname, ...rest);
};

// ------------------------------------------------------------------------------------------------ 6. self-test
// Every forbidden destination throws before any byte leaves the process (none of these reaches the transport).
async function selfTest() {
  const before = run.blocked.length;
  const probes = [
    ['fetch other host', () => globalThis.fetch('https://example.com/v1/responses', { method: 'POST', body: '{}' })],
    ['fetch Anthropic', () => globalThis.fetch('https://api.anthropic.com/v1/messages', { method: 'POST', body: '{}' })],
    ['fetch DeepSeek', () => globalThis.fetch('https://api.deepseek.com/chat/completions', { method: 'POST', body: '{}' })],
    ['fetch OpenAI input_tokens', () => globalThis.fetch('https://api.openai.com/v1/responses/input_tokens', { method: 'POST', body: '{"model":"gpt-6-luna"}' })],
    ['fetch OpenAI models (GET)', () => globalThis.fetch('https://api.openai.com/v1/models', { method: 'GET' })],
    ['fetch OpenAI chat/completions', () => globalThis.fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', body: '{"model":"gpt-6-luna"}' })],
    ['fetch responses GET', () => globalThis.fetch('https://api.openai.com/v1/responses', { method: 'GET' })],
    ['fetch responses other model', () => globalThis.fetch('https://api.openai.com/v1/responses', { method: 'POST', body: '{"model":"gpt-6-terra","max_output_tokens":16}' })],
    ['fetch embeddings other model', () => globalThis.fetch('https://api.openai.com/v1/embeddings', { method: 'POST', body: '{"model":"text-embedding-3-large","input":["x"]}' })],
    ['fetch responses no max_output_tokens', () => globalThis.fetch('https://api.openai.com/v1/responses', { method: 'POST', body: '{"model":"gpt-6-luna"}' })],
    ['fetch responses over 272k bytes', () => globalThis.fetch('https://api.openai.com/v1/responses', { method: 'POST', body: JSON.stringify({ model: 'gpt-6-luna', max_output_tokens: 16, input: 'x'.repeat(LONG_CONTEXT_MAX_BODY_BYTES) }) })],
    ['https.request', () => https.request('https://example.com')],
    ['http.request', () => http.request('http://example.com')],
    ['http2.connect', () => http2.connect('https://example.com')],
    ['tls.connect OpenAI outside fetch', () => tls.connect({ host: OPENAI_HOST, port: 443, servername: OPENAI_HOST })],
    ['tls.connect other', () => tls.connect({ host: 'example.com', port: 443 })],
    ['net.connect public', () => new net.Socket().connect(53, '8.8.8.8')],
    ['net.connect loopback', () => new net.Socket().connect(5432, '127.0.0.1')],
    ['net.connect loopback next to the disposable DB', () => new net.Socket().connect(55631, '127.0.0.1')],
    ['net.connect the production-like DB', () => new net.Socket().connect(55492, '127.0.0.1')],
    ['net.connect disposable DB port on another host', () => new net.Socket().connect(55630, '10.0.0.1')],
    ...(DISPOSABLE_DB ? [] : [['net.connect disposable DB undeclared', () => new net.Socket().connect(55630, '127.0.0.1')]]),
    ['dns.lookup other', () => dns.lookup('example.com', () => {})],
    ['dgram', () => dgram.createSocket('udp4')],
  ];
  const attemptsBefore = spend.attempts.length;
  const results = [];
  for (const [name, probe] of probes) {
    try { await probe(); results.push({ name, outcome: 'NOT_BLOCKED' }); }
    catch (e) { results.push({ name, outcome: e?.code === 'CTKL01_NETWORK_FORBIDDEN' ? 'BLOCKED' : `OTHER:${e?.code ?? e?.name}` }); }
  }
  return { allBlocked: results.every((r) => r.outcome === 'BLOCKED') && spend.attempts.length === attemptsBefore, results, blockedBySelfTest: run.blocked.length - before };
}

globalThis.__ISR01_GUARD__ = true;
globalThis.__CTKL01_OPENAI_GUARD__ = Object.freeze({
  mode: MODE, simulated: SIMULATED, capUsd: CAP_USD, maxAttempts: MAX_ATTEMPTS, prices: PRICES, longContextMaxBodyBytes: LONG_CONTEXT_MAX_BODY_BYTES,
  spend: () => spend, run, selfTest, outstandingUsd, disposableDb: DISPOSABLE_DB,
  totals: () => ({ attempts: spend.attempts.length, settledUsd: spend.settledUsd, outstandingUsd: outstandingUsd(), capUsd: CAP_USD }),
  /** Simulated mode only: the stand-in transport below the guard (scripts/ctkl-01/simulated-openai.cjs). */
  installSimulatedTransport(fn) {
    if (!SIMULATED) throw new Error('CTKL01_GUARD: a simulated transport cannot be installed outside simulated mode');
    if (transport !== null) throw new Error('CTKL01_GUARD: the simulated transport is already installed');
    if (typeof fn !== 'function') throw new Error('CTKL01_GUARD: the simulated transport must be a function');
    transport = fn;
  },
});
