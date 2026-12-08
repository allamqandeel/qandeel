/**
 * RECOVERY-01 Task 9.1, Directive v1.4 §2 / §6 — the LOCAL SSE replay of the truncation stage (operator-only; never a CI
 * step; no network beyond 127.0.0.1, run under scripts/t9-1/deny-network-guard.cjs).
 *
 * Each recorded real-provider stream (stage truncation: a v1.3 request body answered at the v1.4 provider bound, every SSE
 * event with its time) is streamed again, with its own timing, by the loopback OpenAI endpoint into the PRODUCTION live-call
 * router (`OpenAIModelRouter.forLiveCall`: the real SDK, its SSE parser, the speech bound, the stall bound, the ceiling, the
 * message end and the release guard). What the router decides is compared with what v1.3 decided for the same turn.
 *
 *   node --require scripts/t9-1/deny-network-guard.cjs node_modules/ts-node/dist/bin.js --transpile-only \
 *     --project apps/api/tsconfig.json scripts/t9-1/paid/t91-truncation-replay.ts <truncation-sse.jsonl> <v1.3 luna dir> <out dir>
 *
 * Writes <out>/truncation-replay.json (outcomes, counts, timings; no words) and <out>/truncation-replay-texts.jsonl (the
 * synthetic replies, before and after, for the meaning review; outside the repository).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AiProviderCallAccounting, type AiProviderCallSettleRecord } from '../../../apps/api/src/ai-usage/ai-provider-call-accounting';
import { runWithAiUsageAttribution } from '../../../apps/api/src/ai-usage/ai-usage-attribution';
import { CALL_CONTEXT_POLICY } from '../../../apps/api/src/conversation/live-call-reply.service';
import { ModelRouterProviderError, type ModelRouterRequest, type ModelRouterStreamResult } from '../../../apps/api/src/model-router/model-router.types';
import { OpenAIModelRouter } from '../../../apps/api/src/model-router/providers/openai/openai-model-router';
import { OPENAI_LIVE_CALL } from '../../../apps/api/src/model-router/providers/openai/openai-model-router.config';
import { LoopbackOpenAIResponses, type LoopbackStep } from '../../../apps/api/src/model-router/providers/openai/testing/loopback-openai-responses.server';
import { CorrelationService } from '../../../apps/api/src/observability/correlation.service';
import { TelemetryService } from '../../../apps/api/src/observability/telemetry.service';

const [sseFile, v13Dir, outDir] = process.argv.slice(2);
if (!sseFile || !v13Dir || !outDir) throw new Error('usage: <truncation-sse.jsonl> <v1.3 luna dir> <out dir>');
mkdirSync(outDir, { recursive: true });
process.env.OPENAI_QUALIFICATION_MODE = 'SYNTHETIC_ONLY';
process.env.OPENAI_API_KEY = 'loopback-replay-only';

interface Recorded {
  source: string; skipped?: string; n: number | null; headersMs: number | null; totalMs: number; deltaCount: number; outputTokens: number | null;
  status: string | null; incomplete: string | null; maxGapMs: number; firstDeltaMs: number | null; error: string | null;
  events: Array<{ t: number; event: Record<string, unknown> }>;
}
const recorded = readFileSync(sseFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Recorded);
const v13Turns = new Map<string, Record<string, unknown>>();
for (const line of readFileSync(join(v13Dir, 'luna-turns.jsonl'), 'utf8').split('\n').filter(Boolean)) {
  const row = JSON.parse(line) as Record<string, unknown>;
  v13Turns.set(`${String(row.conv)}#${String(row.k)}`, row);
}
const v13Texts = new Map<string, Record<string, unknown>>();
for (const line of readFileSync(join(v13Dir, 'luna-texts.jsonl'), 'utf8').split('\n').filter(Boolean)) {
  const row = JSON.parse(line) as Record<string, unknown>;
  v13Texts.set(`${String(row.conv)}#${String(row.k)}`, row);
}

/** v1.3's warm first-text p95 was 0.79 s; a stream slower than this to its first event is replayed from here. */
const FIRST_TEXT_NORMAL_MS = 500;

const request: ModelRouterRequest = {
  task: 'CONVERSATIONAL_RESPONSE', path: 'FAST', complexity: 'LOW', behavioralGuidance: 'replay', context: [{ role: 'USER', content: 'replay' }],
  locale: 'ar', modality: 'TEXT', latencyBudgetMs: CALL_CONTEXT_POLICY.latencyBudgetMs, costBudget: 'LOW', safetyLevel: 'STANDARD',
};

async function main(): Promise<void> {
  const server = new LoopbackOpenAIResponses();
  await server.start();
  const rows: unknown[] = [];
  const texts: string[] = [];
  try {
    for (const r of recorded) {
      if (r.skipped || r.events.length === 0) { rows.push({ source: r.source, skipped: r.skipped ?? 'no-events', error: r.error }); continue; }
      // The recorded stream, with its own timing: headers when the provider sent them, then each event at its own time. The
      // CONTENT decision (speech bound, stall, message end, release guard) is what this replay judges; a stream whose first
      // text came later than FIRST_TEXT_NORMAL_MS (the process's cold first requests) has only that first wait shifted to it
      // - every later gap is kept as recorded - and its real first-text time is reported beside the outcome, not hidden.
      const recordedFirst = r.events[0]!.t;
      const shift = recordedFirst > FIRST_TEXT_NORMAL_MS ? recordedFirst - FIRST_TEXT_NORMAL_MS : 0;
      const headersAfterMs = Math.max(0, Math.min(r.headersMs ?? recordedFirst, recordedFirst) - shift);
      const steps: LoopbackStep[] = [];
      let at = headersAfterMs;
      for (const { t: recordedT, event } of r.events) {
        const t = recordedT - shift;
        if (t > at) steps.push({ waitMs: t - at });
        at = Math.max(at, t);
        steps.push({ event });
      }
      server.reset();
      server.next({ kind: 'stream', headersAfterMs, steps });
      // A second request (a retry) has no recording: it is refused, never answered by the loopback's default reply.
      server.next({ kind: 'status', status: 503 }, { kind: 'status', status: 503 });
      const settled: AiProviderCallSettleRecord[] = [];
      const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async (record) => { settled.push(record); } });
      const router = OpenAIModelRouter.forLiveCall(new TelemetryService(new CorrelationService()), accounting, server.fetch);
      const released: string[] = [];
      server.mark();
      const started = Date.now();
      let result: ModelRouterStreamResult | null = null;
      let failure: string | null = null;
      try {
        result = await runWithAiUsageAttribution({ userId: '11111111-1111-4111-8111-111111111111' }, () => router.stream!(request, {
          safetyGuided: false, onRelease: (piece) => { released.push(piece); },
        }));
      } catch (caught) {
        failure = caught instanceof ModelRouterProviderError ? caught.failure : String(caught);
      }
      const endedMs = Date.now() - started;
      const heard = released.join('') + (result?.kind === 'COMPLETE' ? result.tail : '');
      const v14 = {
        outcome: result ? (result.kind === 'COMPLETE' ? 'COMPLETE' : `WITHHELD_TAIL/${result.reason}`) : `FAILED/${failure}`,
        heardChars: [...heard].length, endedMs,
        action: result?.kind === 'COMPLETE' ? (result.intents.action?.kind ?? null) : null,
        rejectedActions: result?.kind === 'COMPLETE' ? result.intents.rejectedActions : null,
        ledger: settled.map((s) => `${s.outcome}/${s.end?.termination ?? '-'}`), requests: server.requests.length,
      };
      const before = v13Turns.get(r.source);
      const beforeText = v13Texts.get(r.source);
      const v13 = before ? { outcome: before.outcome, failure: before.failure, heardChars: before.heardChars, intent: before.intent ?? null } : null;
      rows.push({
        source: r.source, firstEventShiftedMs: shift, v13MaxOutput: 160, v14MaxOutput: OPENAI_LIVE_CALL.maxOutputTokens, provider: { status: r.status, incomplete: r.incomplete, outputTokens: r.outputTokens, deltaCount: r.deltaCount, maxGapMs: r.maxGapMs, firstDeltaMs: r.firstDeltaMs, totalMs: r.totalMs },
        v13, v14,
      });
      texts.push(JSON.stringify({ source: r.source, v13Heard: beforeText?.heard ?? null, v13Intent: beforeText?.intent ?? null, v14Heard: heard, v14Action: result?.kind === 'COMPLETE' ? result.intents.action ?? null : null }));
    }
  } finally {
    await server.stop();
  }
  writeFileSync(join(outDir, 'truncation-replay.json'), `${JSON.stringify({ replayedAt: new Date().toISOString(), bound: OPENAI_LIVE_CALL, rows }, null, 2)}\n`);
  writeFileSync(join(outDir, 'truncation-replay-texts.jsonl'), `${texts.join('\n')}\n`);
  console.log(JSON.stringify(rows.map((row) => {
    const x = row as { source: string; v13?: { outcome?: unknown } | null; v14?: { outcome: string; action: unknown; heardChars: number; endedMs: number }; skipped?: string };
    return x.skipped ? `${x.source}: skipped ${x.skipped}` : `${x.source}: v1.3 ${String(x.v13?.outcome)} -> v1.4 ${x.v14!.outcome} action ${String(x.v14!.action)} heard ${x.v14!.heardChars} ended ${x.v14!.endedMs} ms`;
  }), null, 1));
}

void main().then(() => process.exit(0), (error: unknown) => {
  console.error(error instanceof Error ? `${error.name}: ${error.message}` : 'replay failed');
  process.exit(1);
});
