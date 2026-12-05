// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01, Task 6 workstream C) - RETRIEVAL USEFULNESS, PHASE 2: the `usefulness` stage of
// ctkl-eval.ts (operator-only; never a CI step; never imported by production code). It runs ONLY inside ctkl-eval.ts, under
// the unchanged scripts/ctkl-01/openai-guard.cjs (and simulated-openai.cjs below it for the zero-cost proof), launched by
// ctkl-launch.mjs --stages=usefulness.
//
// It sends to GPT-6 Luna EXACTLY the reply requests that phase 1 (scripts/ctkl-01/ctkl-usefulness-assemble.ts: the database,
// the real HypothesisReasoningContextService over get_my_reading_context_v5 and the QIR-004 assembly) wrote to the `send`
// list of `usefulness-requests.json` BESIDE the result file, through `OpenAIModelRouter.fromEnvironment(...).generate` as the
// e2e stage does, sequentially, ONE attempt each (no retry: a failure is reported, not repaid). No embedding is requested:
// the query and Reading vectors are the already-paid calibration vectors.
// The stage holds its OWN ceiling (USEFULNESS_STAGE_MAX_USD, USD 0.06): before each request, settled-in-stage + one request's
// worst reservation must stay within it, else the stage stops (whole turns first: K1 then ADAPTIVE of a turn are adjacent).
// No reply, prompt, key or header is written to the result: replies go ONLY to the review packet (synthetic data only).
// RE-SEND AND INTEGRITY GUARDS (review C-6, as the aea / memory stages): the stage refuses unless the requests file hashes to
// the sha256 that phase 1 wrote beside it (usefulness-requests.json.sha256), and refuses when usefulness-results.json
// already exists beside it - written after every run, complete or stopped, so nothing is ever paid for twice. A stopped run
// is resumed only by an operator who deliberately moves that file aside.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ModelRouterRequest } from '../../apps/api/src/model-router/model-router.types';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export const USEFULNESS_STAGE_MAX_USD = 0.06;
// One request's worst reservation before the first is seen (as the e2e stage: ~USD 0.016 for a 22 KB FAST body); afterwards
// the largest reservation seen, if larger.
const FIRST_RESERVATION_BOUND_USD = 0.02;

interface Attempt { reservationUsd: number; actualUsd: number | null; usage: Json; status?: string | null }
export interface UsefulnessStageDeps {
  resultPath: string;
  review: Json[];
  router: { generate(request: ModelRouterRequest): Promise<Json> };
  /** Runs one provider call attributed and returns the guard's attempts for exactly that call. */
  run: <T>(work: () => Promise<T>) => Promise<{ value?: T; error?: unknown; attempts: Attempt[]; ms: number }>;
  failureOf: (error: unknown) => string;
  log: (line: string) => void;
}

const round = (x: number | null, d = 6) => (x === null || !Number.isFinite(x) ? x : Number(x.toFixed(d)));
const sumUsd = (as: Attempt[]) => as.reduce((s, a) => s + (a.actualUsd ?? a.reservationUsd), 0);
const p = (values: number[], q: number) => { if (!values.length) return null; const s = [...values].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.ceil((q / 100) * s.length) - 1))]; };

export async function stageUsefulness(deps: UsefulnessStageDeps): Promise<Json> {
  const dir = dirname(deps.resultPath);
  const requestsPath = join(dir, 'usefulness-requests.json');
  const resultsPath = join(dir, 'usefulness-results.json');
  if (existsSync(resultsPath)) throw new Error('usefulness: usefulness-results.json already exists beside the requests; nothing is re-sent');
  const raw = readFileSync(requestsPath, 'utf8');
  const requestsSha256 = createHash('sha256').update(raw, 'utf8').digest('hex');
  const expected = existsSync(`${requestsPath}.sha256`) ? readFileSync(`${requestsPath}.sha256`, 'utf8').trim().split(/\s+/u)[0] : null;
  if (expected !== requestsSha256) throw new Error(`usefulness: the requests file does not match its recorded sha256 (${expected === null ? 'no usefulness-requests.json.sha256' : 'mismatch'}); nothing is sent`);
  const file = JSON.parse(raw);
  if (file.schema !== 'CTKL01_USEFULNESS_REQUESTS_V1' || !Array.isArray(file.send)) throw new Error('usefulness: the requests file is not a CTKL-01 usefulness phase-1 file');
  if (file.oracle?.mismatches?.length !== 0) throw new Error('usefulness: phase 1 did not prove the database equal to the oracle');
  const record = (outcome: Json) => { writeFileSync(resultsPath, JSON.stringify({ schema: 'CTKL01_USEFULNESS_RESULTS_V1', requestsSha256, note: 'numbers only; replies are in the review packet', ...outcome }, null, 1)); return outcome; };
  const rows: Json[] = [];
  let spentUsd = 0; let worstReservation = FIRST_RESERVATION_BOUND_USD;
  for (const item of file.send as Array<{ id: string; mode: string; request: ModelRouterRequest }>) {
    if (spentUsd + worstReservation > USEFULNESS_STAGE_MAX_USD) {
      return record({ requestsFile: 'usefulness-requests.json', requestsSha256, rows, stageSettledUsd: round(spentUsd), stageCeilingUsd: USEFULNESS_STAGE_MAX_USD,
        incomplete: `stage ceiling USD ${USEFULNESS_STAGE_MAX_USD}: stopped before ${item.id} ${item.mode}` });
    }
    const r = await deps.run(() => deps.router.generate(item.request));
    spentUsd += sumUsd(r.attempts);
    worstReservation = Math.max(worstReservation, ...r.attempts.map((a) => a.reservationUsd));
    const last = r.attempts.at(-1);
    rows.push({ id: item.id, mode: item.mode, outcome: r.error ? 'FAILED' : 'RESULT', failure: r.error ? deps.failureOf(r.error) : null, totalMs: Math.round(r.ms), attempts: r.attempts.length,
      usage: (r.value as Json)?.usage ?? null, providerUsage: last?.usage ?? null, providerStatus: last?.status ?? null, costUsd: round(sumUsd(r.attempts)), reservationUsd: round(last?.reservationUsd ?? null) });
    deps.review.push({ stage: 'usefulness', id: item.id, mode: item.mode, reply: (r.value as Json)?.content ?? null });
    deps.log(`usefulness ${item.id} ${item.mode}: ${r.error ? `FAILED ${deps.failureOf(r.error)}` : 'RESULT'} ${Math.round(r.ms)} ms, USD ${round(sumUsd(r.attempts))} (stage ${round(spentUsd)})`);
    if (r.error && deps.failureOf(r.error) === 'GUARD_REFUSED') return record({ requestsFile: 'usefulness-requests.json', requestsSha256, rows, stageSettledUsd: round(spentUsd), incomplete: `${item.id} ${item.mode}: guard refused` });
  }
  const ok = rows.filter((x) => x.outcome === 'RESULT');
  const ms = ok.map((x) => x.totalMs);
  return record({ requestsFile: 'usefulness-requests.json', requestsSha256, sent: rows.length, results: ok.length, failed: rows.length - ok.length,
    latencyMs: { n: ms.length, p50: p(ms, 50), p95: p(ms, 95), max: ms.length ? Math.max(...ms) : null }, stageSettledUsd: round(spentUsd), stageCeilingUsd: USEFULNESS_STAGE_MAX_USD, rows });
}
