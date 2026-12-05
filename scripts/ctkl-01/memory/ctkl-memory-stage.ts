// CTKL-01 Task 6 workstream M — the `memory` stage of scripts/ctkl-01/ctkl-eval.ts (operator-only; never a CI step; never
// imported by production code). It sends, unchanged, the EXACT ModelRouterRequests that the production orchestrator assembled
// for the memory probe turns (written by `ctkl-memory-e2e.ts --step=assemble-luna` to `memory-requests.json` BESIDE the
// result file) through the REAL OpenAIModelRouter (Luna primary, the production configuration, no override), and writes the
// replies to `memory-results.json` beside it for the key-free `--step=check-luna`. SYNTHETIC people only.
//
// It runs only inside ctkl-eval.ts, under scripts/ctkl-01/openai-guard.cjs (and, at zero cost, simulated-openai.cjs): every
// request is reserved, capped and settled by the guard. One request per probe; no retry of a reply; a stage ceiling.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ModelRouterRequest, ModelRouterResult } from '../../../apps/api/src/model-router/model-router.types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;
interface Attempt { reservationUsd: number; actualUsd: number | null; usage: Json; totalMs: number | null; status?: string | null; httpStatus: number | null }

// The ceiling for THIS stage: USD 0.15 guard-settled, inside the cumulative cap the guard holds.
export const MEMORY_STAGE_MAX_USD = 0.15;
// One request's worst reservation before the first is seen (bodyBytes x 0.125 + max_output x 0.50 per 1M tokens, the guard's
// formula): ~USD 0.016 for a 22 KB body at 26,024 output tokens; afterwards the largest reservation seen, if larger.
const MEMORY_FIRST_RESERVATION_BOUND_USD = 0.02;

export interface MemoryStageDeps {
  resultPath: string;
  mode: string;
  generate: (request: ModelRouterRequest) => Promise<ModelRouterResult>;
  withAttempts: <T>(work: () => Promise<T>) => Promise<{ value?: T; error?: unknown; attempts: Attempt[]; ms: number }>;
  failureOf: (error: unknown) => string;
  log: (line: string) => void;
}

const round = (x: number | null, d = 6) => (x === null || !Number.isFinite(x) ? x : Number(x.toFixed(d)));
const sumUsd = (as: Attempt[]) => as.reduce((s, a) => s + (a.actualUsd ?? a.reservationUsd), 0);

export async function stageMemory(deps: MemoryStageDeps): Promise<Json> {
  const dir = dirname(deps.resultPath);
  const requestsPath = join(dir, 'memory-requests.json');
  const raw = readFileSync(requestsPath, 'utf8');
  const file = JSON.parse(raw);
  if (file.schema !== 'CTKL01_MEMORY_REQUESTS_V1' || !Array.isArray(file.requests)) throw new Error('memory: the requests file is not a CTKL-01 memory file');
  const resultsPath = join(dir, 'memory-results.json');
  if (existsSync(resultsPath)) throw new Error('memory: results already exist; nothing is re-sent');
  const rows: Json[] = [];
  let spentUsd = 0; let worstReservation = MEMORY_FIRST_RESERVATION_BOUND_USD; let stopped: string | null = null;
  for (const item of file.requests) {
    if (spentUsd + worstReservation > MEMORY_STAGE_MAX_USD) { stopped = `stage ceiling USD ${MEMORY_STAGE_MAX_USD}: stopped before ${item.id}`; break; }
    const r = await deps.withAttempts(() => deps.generate(item.request as ModelRouterRequest));
    spentUsd += sumUsd(r.attempts);
    worstReservation = Math.max(worstReservation, ...r.attempts.map((a) => a.reservationUsd));
    const last = r.attempts.at(-1);
    const failure = r.error ? deps.failureOf(r.error) : null;
    rows.push({ id: item.id, lang: item.lang, outcome: r.error ? 'FAILED' : 'RESULT', failure, reply: r.value?.content ?? null, latencyMs: round(r.ms, 0),
      attempts: r.attempts.length, usage: last?.usage ?? null, httpStatus: last?.httpStatus ?? null, responseStatus: last?.status ?? null,
      costUsd: round(sumUsd(r.attempts)), reservationUsd: round(last?.reservationUsd ?? null) });
    deps.log(`memory ${item.id}: ${r.error ? `FAILED ${failure}` : 'RESULT'} ${round(r.ms, 0)} ms, USD ${round(sumUsd(r.attempts))} (stage ${round(spentUsd)})`);
    if (failure === 'GUARD_REFUSED') { stopped = `${item.id}: guard refused`; break; }
  }
  const requestsSha256 = createHash('sha256').update(raw, 'utf8').digest('hex');
  const results = { schema: 'CTKL01_MEMORY_RESULTS_V1', mode: deps.mode, requestsSha256, note: 'SYNTHETIC people only: the replies, for the key-free check-luna step.', rows,
    stageSettledUsd: round(spentUsd), stageCeilingUsd: MEMORY_STAGE_MAX_USD, ...(stopped ? { incomplete: stopped } : {}) };
  // A stopped stage writes nothing for the check: its results would be partial.
  if (!stopped) writeFileSync(resultsPath, JSON.stringify(results, null, 1));
  return { requestsFile: 'memory-requests.json', resultsFile: stopped ? null : 'memory-results.json', requestsSha256, sent: rows.length,
    results: rows.filter((x) => x.outcome === 'RESULT').length, rows: rows.map(({ reply: _reply, ...rest }) => rest),
    stageSettledUsd: results.stageSettledUsd, stageCeilingUsd: MEMORY_STAGE_MAX_USD, ...(stopped ? { incomplete: stopped } : {}) };
}
