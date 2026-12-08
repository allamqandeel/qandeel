'use strict';
// RECOVERY-01 Task 9.1 (CALL-RELIABILITY-CLOSURE-01), Real Provider Validation Authorization v1.3 (2026-12-08) — the ONE
// network and spend guard PRELOAD for the paid validation of GPT-6 Luna and Gemini TTS (operator-only; never a CI step; never
// imported by production code). Loaded with `node --require` before ts-node and every production module, on the pattern of
// scripts/ctkl-01/openai-guard.cjs (prospective reservation, settlement from the provider's own usage, unknown usage settled
// at the reservation). The CTKL-01 guard admits OpenAI only; the combined brain-to-speech path needs Vertex in the same
// process, so this guard admits exactly three endpoints and keeps ONE cumulative ledger for every paid operation:
//   1. POST https://api.openai.com/v1/responses                      model gpt-6-luna, max_output_tokens <= 600, body <= 272 000 B
//   2. POST https://aiplatform.googleapis.com/v1/projects/<P>/locations/global/publishers/google/models/gemini-3.8-flash-tts
//      :streamGenerateContent?alt=sse                                  the production speech route, project <P> only
//   3. POST https://oauth2.googleapis.com/token                       the ADC refresh (free; counted, never in the ledger)
// Everything else throws before a byte leaves: other hosts, paths, methods, http(s).request, http2, dgram, other DNS.
//
// CAPS (the Product Owner's v1.3 authorization; constants, never raised by the environment):
//   hard cap USD 2.00 across every paid operation of one ledger; phase A (Luna) USD 0.75; phase B (Gemini, the combined
//   brain requests, the recovery-line recordings) USD 1.25. Attempts: A Luna 300; B Luna 150, B speech 400.
// Every request reserves its upper-bound cost before sending; it is refused unless
//   phase settled + phase outstanding + reservation <= phase subcap   AND   total settled + total outstanding + reservation <= 2.00.
// The ledger is written synchronously before the request leaves; a crash leaves its reservation charged.
// HALT: a 401 / 403, a permanent quota or billing error, or an operator stop (harness: >5 stalls in A's first 100, a Gemini
// breaker opening, an integrity defect) halts the phase in the ledger; every later request of that phase is refused.
// Bodies are read only for their byte length, model, max_output_tokens and the text length to be spoken; usage numbers and
// timings are recorded; no text, prompt, header, key or token is logged or stored.
//
// v1.4 RESUMPTION (Product Owner Directive v1.4, 2026-12-08, §7): the SAME ledger, no reset, no new budget, the same USD caps
// (2.00; A 0.75; B 1.25). The original stop of phase B ("stop:integrity:C05:markup-in-heard:4", after attempt 402) is kept
// in the ledger (haltHistory) with its evidence; the resumption is a NEW auditable event (events[]), written once, only when
// the launcher passes --v14-resume. Documented before execution, the attempt caps are REDISTRIBUTED between the phases, the
// totals unchanged (Luna 450, speech 400): A Luna 300 -> 330, B Luna 150 -> 120 (at the stop A had 27 Luna attempts left
// and B 113; v1.4's phase A work needs about 46, phase B's about 65). The live-call request bound follows v1.4 §2:
// max_output_tokens <= 1 024 (320 speech + 704 action reserve); the reservation uses the request's own bound as before.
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
// Luna: the CTKL-01 guard's prices, verified 2026-12-05 (developers.openai.com pricing): input 0.10, cached 0.01, cache write
// 0.125, output 0.50. Gemini TTS (gemini-3.8-flash-tts): LIST price, double the promotional rate (S8B-01 / Task 8): text input
// 1.00, audio output 18.00 (25 audio tokens a second).
const LUNA = Object.freeze({ input: 0.10, cachedInput: 0.01, cacheWrite: 0.125, output: 0.50 });
const TTS = Object.freeze({ input: 1.00, audio: 18.00, audioTokensPerSecond: 25 });
const HARD_CAP_USD = 2.00;
const SUBCAP_USD_V13 = Object.freeze({ A: 0.75, B: 1.25 });
// CLOSURE (Final Closure Directive §4/§5; documented before execution): the USD subcaps are redistributed, the 2.00 total
// unchanged - A 0.75 -> 0.45 (A had spent 0.039064; its remaining work, Replay `said` and five short cases, needs < 0.05),
// B 1.25 -> 1.55 (B reached its subcap on the concurrent pair, mostly through 429 answers settled at their reservations).
// From then on a 429 answer (RESOURCE_EXHAUSTED: nothing generated, not billed) is settled at 0, marked `unbilled`; every
// earlier settlement stays as recorded. Written once as the event CAPS_CLOSURE, only with --closure-caps.
const SUBCAP_USD_CLOSURE = Object.freeze({ A: 0.45, B: 1.55 });
let SUBCAP_USD = SUBCAP_USD_V13;
const ATTEMPT_CAP_V13 = Object.freeze({ A: Object.freeze({ luna: 300, tts: 0 }), B: Object.freeze({ luna: 150, tts: 400 }) });
const ATTEMPT_CAP = Object.freeze({ A: Object.freeze({ luna: 330, tts: 0 }), B: Object.freeze({ luna: 120, tts: 400 }) });
// CLOSURE: the attempt caps are runaway bounds, not budget (the USD caps above are). Sized to the closure's remaining work:
// phase B Luna back to its v1.3 150 (the concurrent pair again, 24 turns, plus the recovery lines), speech 400 -> 520.
const ATTEMPT_CAP_CLOSURE = Object.freeze({ A: Object.freeze({ luna: 330, tts: 0 }), B: Object.freeze({ luna: 150, tts: 520 }) });
// CLOSURE R2 (same day): the three C03 ∥ C04 runs the 429 fix needed used phase B's Luna attempts (146 / 150); one more
// pair (24 turns) needs 180. Runaway bound only; the USD caps are unchanged. Written once as CAPS_CLOSURE_R2 (--closure-caps2).
const ATTEMPT_CAP_CLOSURE_R2 = Object.freeze({ A: Object.freeze({ luna: 330, tts: 0 }), B: Object.freeze({ luna: 180, tts: 520 }) });
// CLOSURE R3 (same day, the Product Owner's follow-up: re-verify C02#3 after the segment-timeout correction): phase A's
// remaining work is done (USD 0.074933 settled), so 0.35 of its unused subcap moves to phase B. The 2.00 total, the ledger
// and every settled figure are unchanged; no new budget. Phase B's runaway bounds grow by one conversation (C02, 12 turns).
// Written once as CAPS_CLOSURE_R3 (--closure-caps3).
const SUBCAP_USD_CLOSURE_R3 = Object.freeze({ A: 0.1, B: 1.9 });
const ATTEMPT_CAP_CLOSURE_R3 = Object.freeze({ A: Object.freeze({ luna: 330, tts: 0 }), B: Object.freeze({ luna: 200, tts: 580 }) });
let ACTIVE_ATTEMPT_CAP = ATTEMPT_CAP;
const V14_AUTHORITY = 'PO Directive v1.4 (2026-12-08) §7: Task 9.1 corrective execution; same ledger, no reset, no new budget';
const AUTH_CAP = 60;
// CLOSURE RESUMPTION (the Product Owner's Task 9.1 Final Closure Directive, 2026-12-08, §4): the SAME ledger and caps, no reset,
// no new budget (USD 1.471267 left at the v1.4 stop). The v1.4 stop of phase B ("stop:integrity:turn-never-ended:C01#6",
// after attempt 504) is kept in haltHistory; the resumption is a NEW event (events[]), written once, only with
// --closure-resume. The harness's liveness condition it stopped on is corrected (progress, not playout length) before it.
const CLOSURE_AUTHORITY = 'PO Task 9.1 Final Closure Directive (2026-12-08) §4: resume the stopped validation; same ledger, no reset, no new budget';
// Addendum v1.3-A item A (the Replay `said` check, stage replay-said, phase A only): Task 9's text cases run on the PRODUCTION
// text route (FAST: 1 024 answer tokens + OpenAI's 25 000 reasoning reserve at effort low = 26 024), which no other stage uses.
const REPLAY_SAID = process.env.T91_STAGE === 'replay-said';
const LUNA_MAX_OUTPUT = REPLAY_SAID ? 26_024 : 1_024;
const LUNA_EFFORTS = REPLAY_SAID ? ['none', 'low'] : ['none'];
const LONG_CONTEXT_MAX_BODY_BYTES = 272_000;
const OPENAI_HOST = 'api.openai.com';
const VERTEX_HOST = 'aiplatform.googleapis.com';
const OAUTH_HOST = 'oauth2.googleapis.com';
const LUNA_URL = 'https://api.openai.com/v1/responses';
const OAUTH_URL = 'https://oauth2.googleapis.com/token';
const PROJECT = 'gen-lang-client-0473671267';
const TTS_URL = `https://${VERTEX_HOST}/v1/projects/${PROJECT}/locations/global/publishers/google/models/gemini-3.8-flash-tts:streamGenerateContent?alt=sse`;

// ------------------------------------------------------------------------------------------------ 1. environment scrub
const KEEP = new Set(['OPENAI_API_KEY', 'OPENAI_QUALIFICATION_MODE', 'MODEL_PROVIDER', 'QANDEEL_VERTEX_TTS_PROJECT', 'GOOGLE_APPLICATION_CREDENTIALS',
  'OPENAI_LIVE_CALL_REASONING_EFFORT']);
const SCRUB = /^(?:PG[A-Z0-9_]*|DATABASE_URL|SUPABASE_[A-Z0-9_]*|REDIS[A-Z0-9_]*|OPENAI_[A-Z0-9_]*|DEEPSEEK_[A-Z0-9_]*|ANTHROPIC_[A-Z0-9_]*|GEMINI_[A-Z0-9_]*|GOOGLE_[A-Z0-9_]*|VERTEX_[A-Z0-9_]*|SPEECHMATICS_[A-Z0-9_]*|MODEL_PROVIDER|[A-Za-z0-9_]*[Pp][Rr][Oo][Xx][Yy]|NODE_EXTRA_CA_CERTS|NODE_TLS_REJECT_UNAUTHORIZED|SSL_CERT_[A-Z_]+)$/u;
const scrubbed = Object.keys(process.env).filter((n) => SCRUB.test(n) && !KEEP.has(n)).sort();
for (const n of scrubbed) delete process.env[n];

// ------------------------------------------------------------------------------------------------ 2. mode, phase, ledger
const SIMULATED = process.env.T91_PAID_SIMULATED === '1';
const MODE = SIMULATED ? 'simulated' : 'paid';
const PHASE = process.env.T91_PAID_PHASE;
if (PHASE !== 'A' && PHASE !== 'B') throw new Error('T91_PAID_GUARD: T91_PAID_PHASE must be A or B');
if (REPLAY_SAID && PHASE !== 'A') throw new Error('T91_PAID_GUARD: the replay-said stage is phase A only');
const statePath = process.env.T91_PAID_STATE ?? '';
if (!statePath || !path.isAbsolute(statePath)) throw new Error('T91_PAID_GUARD: T91_PAID_STATE must be an absolute path');
fs.mkdirSync(path.dirname(statePath), { recursive: true });
// One process at a time on a ledger: an exclusive lock, removed at exit.
const lockPath = `${statePath}.lock`;
try { fs.writeFileSync(lockPath, String(process.pid), { flag: 'wx' }); } catch { throw new Error(`T91_PAID_GUARD: the ledger is locked (${lockPath}); nothing was sent`); }
process.on('exit', () => { try { fs.unlinkSync(lockPath); } catch { /* already gone */ } });

let ledger = {
  schema: 'T91_PAID_LEDGER_V1', mode: MODE, hardCapUsd: HARD_CAP_USD, subcapUsd: SUBCAP_USD, attemptCap: ATTEMPT_CAP,
  settledUsd: { A: 0, B: 0 }, halted: { A: null, B: null }, attempts: [], auth: 0, runs: [],
  // A ledger created under v1.4 (a simulated rehearsal) starts with the v1.4 caps; the paid ledger is the v1.3 one, resumed.
  events: [{ type: 'CREATED_V14', at: new Date().toISOString(), authority: V14_AUTHORITY }],
};
if (fs.existsSync(statePath)) {
  ledger = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  if (ledger.schema !== 'T91_PAID_LEDGER_V1') throw new Error('T91_PAID_GUARD: the state is not a Task 9.1 ledger');
  if (ledger.mode !== MODE) throw new Error(`T91_PAID_GUARD: the ledger belongs to a ${ledger.mode} run, not ${MODE}`);
  if (JSON.stringify(ledger.subcapUsd) === JSON.stringify(SUBCAP_USD_CLOSURE)) SUBCAP_USD = SUBCAP_USD_CLOSURE;
  else if (JSON.stringify(ledger.subcapUsd) === JSON.stringify(SUBCAP_USD_CLOSURE_R3)) SUBCAP_USD = SUBCAP_USD_CLOSURE_R3;
  if (ledger.hardCapUsd !== HARD_CAP_USD || JSON.stringify(ledger.subcapUsd) !== JSON.stringify(SUBCAP_USD)) throw new Error('T91_PAID_GUARD: the ledger caps differ from the authorized caps');
  const resumed = (ledger.events ?? []).some((e) => e.type === 'RESUMPTION_V14' || e.type === 'CREATED_V14');
  if (!resumed) {
    if (JSON.stringify(ledger.attemptCap) !== JSON.stringify(ATTEMPT_CAP_V13)) throw new Error('T91_PAID_GUARD: the ledger caps differ from the authorized caps');
    if (process.env.T91_V14_RESUME !== '1') throw new Error('T91_PAID_GUARD: this v1.3 ledger is resumed only with --v14-resume (Directive v1.4 §7); nothing was sent');
    // The resumption event: the original stop is kept, never rewritten; the caps are redistributed as documented above.
    const at = new Date().toISOString();
    ledger.haltHistory = [...(ledger.haltHistory ?? []), ...['A', 'B'].filter((p) => ledger.halted[p]).map((p) => ({ phase: p, ...ledger.halted[p] }))];
    ledger.events = [...(ledger.events ?? []), {
      type: 'RESUMPTION_V14', at, authority: V14_AUTHORITY, priorHalted: { ...ledger.halted }, priorAttemptCap: ledger.attemptCap, attemptCap: ATTEMPT_CAP,
      settledUsdAtResumption: { ...ledger.settledUsd }, attemptsAtResumption: ledger.attempts.length, lunaMaxOutput: 1_024,
    }];
    ledger.halted = { A: null, B: null };
    ledger.attemptCap = ATTEMPT_CAP;
  } else if (JSON.stringify(ledger.attemptCap) === JSON.stringify(ATTEMPT_CAP_CLOSURE) && SUBCAP_USD === SUBCAP_USD_CLOSURE) {
    ACTIVE_ATTEMPT_CAP = ATTEMPT_CAP_CLOSURE;
    if (process.env.T91_CLOSURE_CAPS2 === '1') {
      ledger.events = [...(ledger.events ?? []), { type: 'CAPS_CLOSURE_R2', at: new Date().toISOString(), authority: 'PO Task 9.1 Final Closure Directive (2026-12-08) §4/§5: attempt bound only, USD caps unchanged',
        priorAttemptCap: ledger.attemptCap, attemptCap: ATTEMPT_CAP_CLOSURE_R2, settledUsdAt: { ...ledger.settledUsd }, attemptsAt: ledger.attempts.length }];
      ledger.attemptCap = ATTEMPT_CAP_CLOSURE_R2;
      ACTIVE_ATTEMPT_CAP = ATTEMPT_CAP_CLOSURE_R2;
    }
  } else if (JSON.stringify(ledger.attemptCap) === JSON.stringify(ATTEMPT_CAP_CLOSURE_R2) && SUBCAP_USD === SUBCAP_USD_CLOSURE) {
    ACTIVE_ATTEMPT_CAP = ATTEMPT_CAP_CLOSURE_R2;
    if (process.env.T91_CLOSURE_CAPS3 === '1') {
      if (ledger.settledUsd.A > SUBCAP_USD_CLOSURE_R3.A) throw new Error('T91_PAID_GUARD: phase A already spent more than its R3 subcap');
      ledger.events = [...(ledger.events ?? []), { type: 'CAPS_CLOSURE_R3', at: new Date().toISOString(), authority: 'PO Task 9.1 closure follow-up (2026-12-08): re-verify C02#3; same 2.00 total, no additional budget',
        priorSubcapUsd: SUBCAP_USD_CLOSURE, subcapUsd: SUBCAP_USD_CLOSURE_R3, priorAttemptCap: ledger.attemptCap, attemptCap: ATTEMPT_CAP_CLOSURE_R3, settledUsdAt: { ...ledger.settledUsd }, attemptsAt: ledger.attempts.length }];
      ledger.subcapUsd = SUBCAP_USD_CLOSURE_R3;
      ledger.attemptCap = ATTEMPT_CAP_CLOSURE_R3;
      SUBCAP_USD = SUBCAP_USD_CLOSURE_R3;
      ACTIVE_ATTEMPT_CAP = ATTEMPT_CAP_CLOSURE_R3;
    }
  } else if (JSON.stringify(ledger.attemptCap) === JSON.stringify(ATTEMPT_CAP_CLOSURE_R3) && SUBCAP_USD === SUBCAP_USD_CLOSURE_R3) {
    ACTIVE_ATTEMPT_CAP = ATTEMPT_CAP_CLOSURE_R3;
  } else if (JSON.stringify(ledger.attemptCap) !== JSON.stringify(ATTEMPT_CAP)) {
    throw new Error('T91_PAID_GUARD: the ledger caps differ from the authorized caps');
  }
  if (process.env.T91_CLOSURE_CAPS === '1' && SUBCAP_USD === SUBCAP_USD_V13) {
    if (ledger.settledUsd.A > SUBCAP_USD_CLOSURE.A) throw new Error('T91_PAID_GUARD: phase A already spent more than its closure subcap');
    ledger.events = [...(ledger.events ?? []), { type: 'CAPS_CLOSURE', at: new Date().toISOString(), authority: 'PO Task 9.1 Final Closure Directive (2026-12-08) §4: same 2.00 total, no additional budget',
      priorSubcapUsd: SUBCAP_USD_V13, subcapUsd: SUBCAP_USD_CLOSURE, priorAttemptCap: ledger.attemptCap, attemptCap: ATTEMPT_CAP_CLOSURE, settledUsdAt: { ...ledger.settledUsd }, attemptsAt: ledger.attempts.length, unbilled429: true }];
    ledger.subcapUsd = SUBCAP_USD_CLOSURE;
    ledger.attemptCap = ATTEMPT_CAP_CLOSURE;
    ACTIVE_ATTEMPT_CAP = ATTEMPT_CAP_CLOSURE;
    SUBCAP_USD = SUBCAP_USD_CLOSURE;
  }
  if (process.env.T91_CLOSURE_RESUME === '1' && !(ledger.events ?? []).some((e) => e.type === 'RESUMPTION_CLOSURE')) {
    const at = new Date().toISOString();
    ledger.haltHistory = [...(ledger.haltHistory ?? []), ...['A', 'B'].filter((p) => ledger.halted[p]).map((p) => ({ phase: p, ...ledger.halted[p] }))];
    ledger.events = [...(ledger.events ?? []), {
      type: 'RESUMPTION_CLOSURE', at, authority: CLOSURE_AUTHORITY, priorHalted: { ...ledger.halted }, attemptCap: ledger.attemptCap,
      settledUsdAtResumption: { ...ledger.settledUsd }, attemptsAtResumption: ledger.attempts.length,
    }];
    ledger.halted = { A: null, B: null };
  }
  for (const a of ledger.attempts) {
    if (!a.settled) { a.settled = true; a.actualUsd = a.reservationUsd; a.usageSource = 'unsettled-at-crash'; ledger.settledUsd[a.phase] += a.reservationUsd; }
  }
}
const persist = () => fs.writeFileSync(statePath, JSON.stringify(ledger, null, 2));
const run = { label: process.env.T91_PAID_LABEL ?? null, phase: PHASE, startedAt: new Date().toISOString(), attempts: 0, blocked: [], scrubbed, pid: process.pid };
ledger.runs.push(run);
persist();
if (ledger.halted[PHASE]) throw new Error(`T91_PAID_GUARD: phase ${PHASE} is halted (${ledger.halted[PHASE].reason}); nothing was sent`);

const outstanding = new Map(); // attempt n -> { phase, usd }
const outstandingUsd = (phase) => [...outstanding.values()].filter((o) => phase === undefined || o.phase === phase).reduce((s, o) => s + o.usd, 0);
const totalSettled = () => ledger.settledUsd.A + ledger.settledUsd.B;
const countOf = (phase, provider) => ledger.attempts.filter((a) => a.phase === phase && a.provider === provider).length;

function forbid(what) {
  run.blocked.push(what);
  const e = new Error(`T91_NETWORK_FORBIDDEN:${what}`); e.code = 'T91_NETWORK_FORBIDDEN'; throw e;
}
function halt(reason) {
  if (ledger.halted[PHASE]) return;
  ledger.halted[PHASE] = { reason: String(reason).slice(0, 120), at: new Date().toISOString(), afterAttempt: ledger.attempts.length };
  persist();
}

// ------------------------------------------------------------------------------------------------ 3. reservations
// Luna: every input token at the highest input rate over the WHOLE body's UTF-8 bytes (a token is >= 1 byte) + the request's
// own max_output_tokens at the output rate (reasoning tokens live inside it).
const lunaReservation = (bodyBytes, maxOutput) => (bodyBytes * Math.max(LUNA.input, LUNA.cacheWrite, LUNA.cachedInput) + maxOutput * LUNA.output) / 1e6;
// Gemini TTS: the body's bytes as the input upper bound + the Task 8 audio bound (the spoken text's chars / 6 + 5 seconds,
// the bound the Product Owner accepted for Task 8's run) at 25 tokens a second. A request that reports no usage (a failure,
// an abort) is settled at this reservation. Usage above it is settled as reported (and recorded as over-reservation).
const ttsAudioSecondsBound = (chars) => chars / 6 + 5;
const ttsReservation = (bodyBytes, chars) => (bodyBytes * TTS.input + Math.ceil(ttsAudioSecondsBound(chars) * TTS.audioTokensPerSecond) * TTS.audio) / 1e6;
const int = (v) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
function lunaUsage(u) {
  if (!u || typeof u !== 'object') return null;
  const input = int(u.input_tokens); const output = int(u.output_tokens);
  if (input === null || output === null) return null;
  return { input, cached: int(u.input_tokens_details?.cached_tokens), cacheWrite: int(u.input_tokens_details?.cache_write_tokens), output,
    reasoning: int(u.output_tokens_details?.reasoning_tokens) };
}
function lunaActual(u) {
  const cached = u.cached ?? 0; const write = u.cacheWrite;
  const uncached = Math.max(0, u.input - cached - (write ?? 0));
  return (cached * LUNA.cachedInput + (write ?? 0) * LUNA.cacheWrite + uncached * (write === null ? LUNA.cacheWrite : LUNA.input) + u.output * LUNA.output) / 1e6;
}
function ttsUsage(m) {
  if (!m || typeof m !== 'object') return null;
  const prompt = int(m.promptTokenCount);
  const details = Array.isArray(m.candidatesTokensDetails) ? m.candidatesTokensDetails : [];
  const audio = int(details.find((d) => d?.modality === 'AUDIO')?.tokenCount) ?? int(m.candidatesTokenCount);
  if (prompt === null || audio === null) return null;
  return { prompt, audio, candidates: int(m.candidatesTokenCount) };
}
const ttsActual = (u) => (u.prompt * TTS.input + u.audio * TTS.audio) / 1e6;
const spokenChars = (parsed) => (Array.isArray(parsed?.contents) ? parsed.contents : [])
  .flatMap((c) => (Array.isArray(c?.parts) ? c.parts : [])).reduce((n, p) => n + (typeof p?.text === 'string' ? p.text.length : 0), 0);

// ------------------------------------------------------------------------------------------------ 4. fetch
const nativeFetch = globalThis.fetch;
let simulated = null; // simulated mode: the stand-ins' transport, called as fn(input, init, nativeFetch)
// The transport a sanctioned request is sent through: the caller's own (production's live-call keep-alive fetch, through
// wrap()) or the native fetch; in simulated mode always the stand-ins'.
const sendVia = (send) => (input, init) => (SIMULATED ? simulated(input, init, nativeFetch) : send(input, init));
const inFlight = { luna: 0, tts: 0, auth: 0 };

function admit(provider, reservationUsd, detail) {
  if (ledger.halted[PHASE]) forbid(`halted:${ledger.halted[PHASE].reason}`);
  if (countOf(PHASE, provider) >= ACTIVE_ATTEMPT_CAP[PHASE][provider]) forbid(`attempt-cap:${PHASE}:${provider}`);
  if (ledger.settledUsd[PHASE] + outstandingUsd(PHASE) + reservationUsd > SUBCAP_USD[PHASE]) forbid(`subcap:${PHASE}`);
  if (totalSettled() + outstandingUsd() + reservationUsd > HARD_CAP_USD) forbid('hard-cap');
  const attempt = { n: ledger.attempts.length + 1, run: run.label, phase: PHASE, provider, startedAt: new Date().toISOString(), ...detail,
    reservationUsd, actualUsd: null, settled: false, usage: null, usageSource: null, httpStatus: null, headersMs: null, firstDataMs: null, totalMs: null };
  ledger.attempts.push(attempt); outstanding.set(attempt.n, { phase: PHASE, usd: reservationUsd }); run.attempts += 1; persist();
  return attempt;
}

function settler(attempt, t0, provider) {
  let done = false;
  return (usage, actual) => {
    if (done) return; done = true;
    const usd = actual ?? attempt.reservationUsd;
    attempt.usage = usage; attempt.usageSource = usage ? 'reported' : 'unknown'; attempt.actualUsd = usd; attempt.settled = true;
    if (usd > attempt.reservationUsd) attempt.overReservation = true;
    attempt.totalMs = Math.round(performance.now() - t0);
    outstanding.delete(attempt.n); ledger.settledUsd[attempt.phase] += usd; persist();
    inFlight[provider] -= 1;
  };
}

function haltOnStatus(status, provider, body) {
  if (status === 401 || status === 403) halt(`${provider}:http-${status}`);
  const text = typeof body === 'string' ? body : '';
  if (status === 429 && /insufficient_quota|billing|per.?day|quota.*exceeded.*day|RESOURCE_EXHAUSTED.*(day|billing)/iu.test(text)) halt(`${provider}:permanent-quota`);
}

async function teeSse(response, onEvent, settle) {
  const [toCaller, toGuard] = response.body.tee();
  (async () => {
    try {
      const reader = toGuard.getReader(); const decoder = new TextDecoder(); let buffer = '';
      const take = (block) => {
        for (const line of block.split(/\r?\n/u)) {
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          let event; try { event = JSON.parse(data); } catch { continue; }
          onEvent(event);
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
    } catch (error) { onEvent({ __streamError: error?.name ?? 'Error' }); }
    settle();
  })();
  return new Response(toCaller, { status: response.status, statusText: response.statusText, headers: response.headers });
}

async function lunaFetch(input, init, body, send) {
  let parsed; try { parsed = JSON.parse(body); } catch { forbid('luna:unparseable-body'); }
  if (parsed?.model !== 'gpt-6-luna') forbid(`luna:model:${String(parsed?.model).slice(0, 40)}`);
  const maxOutput = parsed.max_output_tokens;
  if (!(Number.isSafeInteger(maxOutput) && maxOutput > 0 && maxOutput <= LUNA_MAX_OUTPUT)) forbid('luna:max-output-tokens');
  if (!LUNA_EFFORTS.includes(parsed.reasoning?.effort ?? 'none')) forbid(`luna:reasoning:${String(parsed.reasoning?.effort).slice(0, 12)}`);
  const bodyBytes = Buffer.byteLength(body, 'utf8');
  if (bodyBytes > LONG_CONTEXT_MAX_BODY_BYTES) forbid('luna:long-context');
  const attempt = admit('luna', lunaReservation(bodyBytes, maxOutput), { requestBytes: bodyBytes, maxOutputTokens: maxOutput, stream: parsed.stream === true,
    reasoningEffort: parsed.reasoning?.effort ?? null, purpose: init?.headers?.['x-t91-purpose'] ?? null });
  const t0 = performance.now();
  inFlight.luna += 1;
  const settle = settler(attempt, t0, 'luna');
  let response;
  try { response = await send(input, init); } catch (error) {
    attempt.headersMs = Math.round(performance.now() - t0); attempt.transportError = error?.name ?? 'Error';
    settle(null, null); throw error; // an aborted request may still have been billed: its reservation
  }
  attempt.httpStatus = response.status; attempt.headersMs = Math.round(performance.now() - t0);
  if (response.status >= 400) {
    let text = ''; try { text = await response.clone().text(); } catch { /* unreadable */ }
    try { const j = JSON.parse(text); attempt.providerError = { type: String(j?.error?.type ?? '').slice(0, 60), code: String(j?.error?.code ?? '').slice(0, 60) }; } catch { /* not JSON */ }
    haltOnStatus(response.status, 'luna', text);
    if (response.status === 429 && (SUBCAP_USD === SUBCAP_USD_CLOSURE || SUBCAP_USD === SUBCAP_USD_CLOSURE_R3)) { attempt.unbilled = 'http-429'; settle(null, 0); } else settle(null, null);
    return response;
  }
  if (attempt.stream && /text\/event-stream/iu.test(response.headers.get('content-type') ?? '') && response.body) {
    let usage = null; const deltas = [];
    return teeSse(response, (event) => {
      if (event.__streamError) { attempt.streamError = event.__streamError; return; }
      if (event?.type === 'response.output_text.delta') {
        const at = Math.round(performance.now() - t0);
        if (attempt.firstDataMs === null) attempt.firstDataMs = at;
        if (deltas.length < 400) deltas.push(at);
      }
      if (event?.type === 'response.completed' || event?.type === 'response.incomplete' || event?.type === 'response.failed') {
        usage = lunaUsage(event.response?.usage) ?? usage;
        attempt.terminal = event.type;
        attempt.status = typeof event.response?.status === 'string' ? event.response.status : null;
        attempt.incompleteReason = event.response?.incomplete_details?.reason ?? null;
      }
    }, () => { attempt.deltaMs = deltas; settle(usage, usage ? lunaActual(usage) : null); });
  }
  try {
    const json = await response.clone().json();
    attempt.status = typeof json?.status === 'string' ? json.status : null;
    attempt.incompleteReason = json?.incomplete_details?.reason ?? null;
    const usage = lunaUsage(json?.usage); settle(usage, usage ? lunaActual(usage) : null);
  } catch (error) { attempt.bodyError = error?.name ?? 'Error'; settle(null, null); }
  return response;
}

async function ttsFetch(input, init, body, send) {
  let parsed; try { parsed = JSON.parse(body); } catch { forbid('tts:unparseable-body'); }
  const chars = spokenChars(parsed);
  if (!(chars > 0 && chars <= 2_000)) forbid('tts:text-length');
  const bodyBytes = Buffer.byteLength(body, 'utf8');
  const attempt = admit('tts', ttsReservation(bodyBytes, chars), { requestBytes: bodyBytes, chars, purpose: init?.headers?.['x-t91-purpose'] ?? null });
  const t0 = performance.now();
  inFlight.tts += 1;
  const settle = settler(attempt, t0, 'tts');
  let response;
  try { response = await send(input, init); } catch (error) {
    attempt.headersMs = Math.round(performance.now() - t0); attempt.transportError = error?.name ?? 'Error';
    settle(null, null); throw error;
  }
  attempt.httpStatus = response.status; attempt.headersMs = Math.round(performance.now() - t0);
  attempt.retryAfter = response.headers.get('retry-after');
  if (response.status >= 400) {
    let text = ''; try { text = await response.clone().text(); } catch { /* unreadable */ }
    try { const j = JSON.parse(text); attempt.providerError = { status: String(j?.error?.status ?? '').slice(0, 60), code: int(j?.error?.code) }; } catch { /* not JSON */ }
    haltOnStatus(response.status, 'tts', text);
    if (response.status === 429 && (SUBCAP_USD === SUBCAP_USD_CLOSURE || SUBCAP_USD === SUBCAP_USD_CLOSURE_R3)) { attempt.unbilled = 'http-429'; settle(null, 0); } else settle(null, null);
    return response;
  }
  if (!response.body) { settle(null, null); return response; }
  let usage = null; let audioBytes = 0;
  return teeSse(response, (event) => {
    if (event.__streamError) { attempt.streamError = event.__streamError; return; }
    for (const c of Array.isArray(event?.candidates) ? event.candidates : []) {
      for (const p of Array.isArray(c?.content?.parts) ? c.content.parts : []) {
        const data = p?.inlineData?.data;
        if (typeof data === 'string' && data.length > 0) {
          if (attempt.firstDataMs === null) attempt.firstDataMs = Math.round(performance.now() - t0);
          audioBytes += Math.floor((data.length * 3) / 4);
        }
      }
      if (c?.finishReason) attempt.finishReason = String(c.finishReason).slice(0, 40);
    }
    if (event?.usageMetadata) usage = ttsUsage(event.usageMetadata) ?? usage;
  }, () => { attempt.audioBytes = audioBytes; settle(usage, usage ? ttsActual(usage) : null); });
}

async function authFetch(input, init, send) {
  if (ledger.auth >= AUTH_CAP * ledger.runs.length) forbid('auth:cap');
  ledger.auth += 1; persist();
  inFlight.auth += 1;
  try { return await send(input, init); } finally { inFlight.auth -= 1; }
}

function guardedVia(transport) {
  const send = sendVia(transport);
  return async function guardedFetch(input, init) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url;
    const endpoint = typeof url === 'string' ? url : String(url);
    if (String(init?.method ?? 'GET').toUpperCase() !== 'POST') forbid(`method:${endpoint.slice(0, 60)}`);
    if (SIMULATED && simulated === null) forbid('simulated-transport-missing');
    if (endpoint === OAUTH_URL) { if (SIMULATED) forbid('auth:simulated'); return authFetch(input, init, send); }
    const body = typeof init?.body === 'string' ? init.body : null;
    if (body === null) forbid('unreadable-body');
    if (endpoint === LUNA_URL) return lunaFetch(input, init, body, send);
    if (endpoint === TTS_URL) return ttsFetch(input, init, body, send);
    return forbid(`fetch:${endpoint.slice(0, 90)}`);
  };
}
globalThis.fetch = guardedVia(nativeFetch);

// ------------------------------------------------------------------------------------------------ 5. lower transports
// Each provider's TLS connection only while one of ITS sanctioned fetches is in flight; loopback only in simulated mode.
const allowSocket = (host, port) => {
  if (SIMULATED) return (host === '127.0.0.1' || host === 'localhost' || host === '::1') && Number.isInteger(port) && port > 0;
  if (port !== 443) return false;
  return (host === OPENAI_HOST && inFlight.luna > 0) || (host === VERTEX_HOST && inFlight.tts > 0) || (host === OAUTH_HOST && inFlight.auth > 0);
};
const allowHostLookup = (host) => !SIMULATED && ((host === OPENAI_HOST && inFlight.luna > 0) || (host === VERTEX_HOST && inFlight.tts > 0) || (host === OAUTH_HOST && inFlight.auth > 0));
const originalConnect = net.Socket.prototype.connect;
function target(args) {
  // net.connect / tls.connect hand Socket#connect their NORMALIZED arguments: one array [options, callback].
  if (Array.isArray(args[0])) return target(args[0]);
  const a = args[0];
  if (a !== null && typeof a === 'object') return a.path ? { host: `pipe:${a.path}`, port: null } : { host: a.host ?? 'localhost', port: Number(a.port) };
  if (typeof a === 'string' && !/^\d+$/u.test(a)) return { host: `pipe:${a}`, port: null };
  return { host: typeof args[1] === 'string' ? args[1] : 'localhost', port: Number(a) };
}
net.Socket.prototype.connect = function guardedConnect(...args) {
  const { host, port } = target(args);
  if (!allowSocket(host, port)) forbid(`net.connect:${host}:${port}`);
  return originalConnect.apply(this, args);
};
const originalTlsConnect = tls.connect;
tls.connect = function guardedTlsConnect(...args) {
  const o = (args[0] !== null && typeof args[0] === 'object') ? args[0] : (typeof args[2] === 'object' ? args[2] : {});
  const host = o.servername ?? o.host ?? (typeof args[1] === 'string' ? args[1] : undefined);
  const port = Number(o.port ?? args[0]);
  if (SIMULATED || !allowSocket(host, port)) forbid(`tls.connect:${host}:${port}`);
  return originalTlsConnect.apply(this, args);
};
http.request = () => forbid('http.request'); http.get = () => forbid('http.get');
const originalHttpsRequest = https.request;
https.request = function guardedHttpsRequest(...args) {
  const a = args[0];
  const u = a instanceof URL ? a : (typeof a === 'string' ? new URL(a) : null);
  const o = u ? (typeof args[1] === 'object' && typeof args[1] !== 'function' ? args[1] : {}) : (a ?? {});
  const host = u ? u.hostname : (o.hostname ?? o.host);
  const port = Number(u ? (u.port || 443) : (o.port ?? 443));
  // The ADC refresh (google-auth-library's transporter) uses https.request itself: exactly POST /token on the OAuth host,
  // free, counted against the auth cap, its socket allowed only while it is open.
  if (!SIMULATED && host === OAUTH_HOST && port === 443) {
    const requestPath = String(u ? u.pathname : (o.path ?? '')).split('?')[0];
    if (requestPath !== '/token' || String(o.method ?? 'GET').toUpperCase() !== 'POST') forbid(`https.request:oauth:${requestPath.slice(0, 40)}`);
    if (ledger.auth >= AUTH_CAP * ledger.runs.length) forbid('auth:cap');
    ledger.auth += 1; persist();
    inFlight.auth += 1;
    let open = true;
    const end = () => { if (open) { open = false; inFlight.auth -= 1; } };
    let req;
    try { req = originalHttpsRequest.apply(this, args); } catch (error) { end(); throw error; }
    req.once('close', end); req.once('error', end);
    return req;
  }
  if (SIMULATED || !allowSocket(host, port)) forbid(`https.request:${host}:${port}`);
  return originalHttpsRequest.apply(this, args);
};
https.get = () => forbid('https.get');
http2.connect = () => forbid('http2.connect'); dgram.createSocket = () => forbid('dgram.createSocket');
const originalLookup = dns.lookup;
dns.lookup = function guardedLookup(hostname, ...rest) {
  if (!allowHostLookup(hostname) && !(SIMULATED && (hostname === 'localhost' || hostname === '127.0.0.1'))) forbid(`dns.lookup:${hostname}`);
  return originalLookup.call(this, hostname, ...rest);
};
for (const name of ['resolve', 'resolve4', 'resolve6', 'resolveAny', 'resolveCname', 'resolveMx', 'resolveNs', 'resolveSrv', 'resolveTxt', 'reverse']) dns[name] = () => forbid(`dns.${name}`);
const originalPromisesLookup = dns.promises.lookup;
dns.promises.lookup = async function (hostname, ...rest) {
  if (!allowHostLookup(hostname)) forbid(`dns.promises.lookup:${hostname}`);
  return originalPromisesLookup.call(this, hostname, ...rest);
};

// ------------------------------------------------------------------------------------------------ 6. self-test
async function selfTest() {
  const before = { blocked: run.blocked.length, attempts: ledger.attempts.length };
  const probes = [
    ['fetch other host', () => globalThis.fetch('https://example.com/v1/responses', { method: 'POST', body: '{}' })],
    ['fetch Anthropic', () => globalThis.fetch('https://api.anthropic.com/v1/messages', { method: 'POST', body: '{}' })],
    ['fetch DeepSeek', () => globalThis.fetch('https://api.deepseek.com/chat/completions', { method: 'POST', body: '{}' })],
    ['fetch OpenAI other path', () => globalThis.fetch('https://api.openai.com/v1/responses/input_tokens', { method: 'POST', body: '{}' })],
    ['fetch OpenAI GET', () => globalThis.fetch(LUNA_URL, { method: 'GET' })],
    ['fetch Luna other model', () => globalThis.fetch(LUNA_URL, { method: 'POST', body: '{"model":"gpt-6-terra","max_output_tokens":16}' })],
    ['fetch Luna no max_output_tokens', () => globalThis.fetch(LUNA_URL, { method: 'POST', body: '{"model":"gpt-6-luna"}' })],
    [`fetch Luna max_output_tokens ${LUNA_MAX_OUTPUT + 1}`, () => globalThis.fetch(LUNA_URL, { method: 'POST', body: `{"model":"gpt-6-luna","max_output_tokens":${LUNA_MAX_OUTPUT + 1}}` })],
    ['fetch Luna reasoning high', () => globalThis.fetch(LUNA_URL, { method: 'POST', body: '{"model":"gpt-6-luna","max_output_tokens":16,"reasoning":{"effort":"high"}}' })],
    ['fetch Vertex other project', () => globalThis.fetch(TTS_URL.replace(PROJECT, 'another-project'), { method: 'POST', body: '{}' })],
    ['fetch Vertex other model', () => globalThis.fetch(TTS_URL.replace('gemini-3.8-flash-tts', 'gemini-3.8-pro'), { method: 'POST', body: '{}' })],
    ['fetch Vertex no text', () => globalThis.fetch(TTS_URL, { method: 'POST', body: '{"contents":[]}' })],
    ['fetch oauth other path', () => globalThis.fetch('https://oauth2.googleapis.com/tokeninfo', { method: 'POST', body: '{}' })],
    ['fetch metadata server', () => globalThis.fetch('http://169.254.169.254/computeMetadata/v1/', { method: 'POST', body: '{}' })],
    ['https.request', () => https.request('https://api.openai.com/v1/responses')],
    ['https.request oauth other path', () => https.request('https://oauth2.googleapis.com/tokeninfo', { method: 'POST' })],
    ['https.request oauth GET', () => https.request('https://oauth2.googleapis.com/token', { method: 'GET' })],
    ['http2.connect', () => http2.connect('https://aiplatform.googleapis.com')],
    ['net.connect OpenAI idle', () => net.connect(443, 'api.openai.com')],
    ['net.connect Vertex idle', () => net.connect(443, 'aiplatform.googleapis.com')],
    // v1.4: in simulated mode this probe never opens a socket (127.0.0.1:55561 is Task 9's database port, never touched);
    // in paid mode the guard refuses it before a byte leaves (an error listener keeps any socket from crashing the run).
    ['net.connect Postgres', () => { if (SIMULATED) return; const socket = net.connect(55561, '127.0.0.1'); socket.on('error', () => undefined); socket.destroy(); }],
    ['dns.lookup Vertex idle', () => new Promise((resolve, reject) => { try { dns.lookup('aiplatform.googleapis.com', (e) => (e ? reject(e) : resolve())); } catch (e) { reject(e); } })],
  ];
  const results = [];
  for (const [name, probe] of probes) {
    try { await probe(); results.push({ name, outcome: 'NOT_BLOCKED' }); }
    catch (e) { results.push({ name, outcome: e?.code === 'T91_NETWORK_FORBIDDEN' ? 'BLOCKED' : `OTHER:${e?.code ?? e?.name}` }); }
  }
  // In simulated mode loopback is the stand-ins' transport (the Postgres probe is then not sent at all).
  const expected = (r) => r.outcome === 'BLOCKED' || (SIMULATED && r.name === 'net.connect Postgres');
  return { allBlocked: results.every(expected) && ledger.attempts.length === before.attempts, results, blockedBySelfTest: run.blocked.length - before.blocked };
}

globalThis.__T91_PAID_GUARD__ = Object.freeze({
  mode: MODE, simulated: SIMULATED, phase: PHASE, hardCapUsd: HARD_CAP_USD, subcapUsd: SUBCAP_USD, attemptCap: ACTIVE_ATTEMPT_CAP, ttsUrl: TTS_URL, lunaUrl: LUNA_URL,
  ledger: () => ledger, run, selfTest, halt,
  /** Labels an attempt with content-free fields (stage, conversation, turn, kind); never text. */
  annotate: (n, fields) => {
    const attempt = ledger.attempts[n - 1];
    if (!attempt || attempt.run !== run.label) return;
    for (const [k, v] of Object.entries(fields)) if (!(typeof v === 'string' && v.length <= 40) && !Number.isFinite(v) && typeof v !== 'boolean') throw new Error('T91_PAID_GUARD: annotate takes short labels only');
    attempt.tag = { ...(attempt.tag ?? {}), ...fields }; persist();
  },
  attemptCount: () => ledger.attempts.length,
  /** The same allowlist, reservation and settlement over a caller's own transport (production's liveCallFetch()). */
  wrap: (fetchImpl) => { if (typeof fetchImpl !== 'function') throw new Error('T91_PAID_GUARD: wrap needs a fetch'); return guardedVia(fetchImpl); },
  totals: () => ({
    phase: PHASE, settledUsd: { ...ledger.settledUsd }, outstandingUsd: outstandingUsd(), totalSettledUsd: totalSettled(),
    remainingPhaseUsd: SUBCAP_USD[PHASE] - ledger.settledUsd[PHASE] - outstandingUsd(PHASE), remainingTotalUsd: HARD_CAP_USD - totalSettled() - outstandingUsd(),
    attempts: { luna: countOf(PHASE, 'luna'), tts: countOf(PHASE, 'tts') }, halted: ledger.halted[PHASE], auth: ledger.auth,
  }),
  /** Simulated mode only: the stand-in transport (loopback stand-ins of both providers), called as fn(input, init, nativeFetch). */
  installSimulatedTransport(fn) {
    if (!SIMULATED) throw new Error('T91_PAID_GUARD: a simulated transport cannot be installed outside simulated mode');
    if (simulated !== null) throw new Error('T91_PAID_GUARD: the simulated transport is already installed');
    if (typeof fn !== 'function') throw new Error('T91_PAID_GUARD: the simulated transport must be a function');
    simulated = fn;
  },
});
