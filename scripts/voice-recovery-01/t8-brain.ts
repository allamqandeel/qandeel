/**
 * RECOVERY-01 Task 8 (Final Completion directive, 2026-12-07, §4 B) — the old-versus-new performance-direction comparison
 * through GPT-6 Luna (operator-only; never a CI step). Run ONLY by scripts/voice-recovery-01/t8-launch.mjs, under the
 * CTKL-01 network and spend guard (`--require scripts/ctkl-01/openai-guard.cjs`): HTTPS to api.openai.com/v1/responses
 * only, every request reserved before a byte is sent, the stage's cap enforced by the guard.
 *
 * For each of the ten synthetic cases (t8-cases.ts), two streams through the REAL reply router and the REAL incremental
 * release guard, in order:
 *   BASELINE - the guidance as it was before Task 8: the text guidance + TM-01 (voice note) / + TM-02 only (call), from
 *              the reviewed base 3818d096, verbatim (BASELINE_TM_01 below);
 *   TASK8    - the production guidance now: withVoiceNoteChannel (TM-04) / withSpokenCallReply (TM-02 + TM-04).
 * Measured: time to the first released text, the provider's first delta, total time, reported tokens and cost; the
 * performance written (language, directions, their offsets), the released pieces with their per-piece performance (for the
 * speech stage), and the leak checks (no marker, label or direction text in any visible piece). Synthetic only; the
 * replies are written beside the result for the review (no personal data exists in them).
 */
import { writeFileSync } from 'node:fs';
import { runWithAiUsageAttribution } from '../../apps/api/src/ai-usage/ai-usage-attribution';
import { AiProviderCallAccounting } from '../../apps/api/src/ai-usage/ai-provider-call-accounting';
import { buildEvaluationRequest, evaluationGuidance, evaluationSafetyGuidance } from '../../apps/api/src/brain-eval/brain-eval.harness';
import { withSpokenCallReply, withVoiceNoteChannel } from '../../apps/api/src/conversation/behavioral-response-policy.service';
import { ModelRouterProviderError, type ModelRouterReleasedSpeech, type ModelRouterRequest } from '../../apps/api/src/model-router/model-router.types';
import { OpenAIModelRouter } from '../../apps/api/src/model-router/providers/openai/openai-model-router';
import { DIRECTION_LABEL } from '../../apps/api/src/speech-rendering/speech-performance';
import { T8_CASES } from './t8-cases';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Attempt { actualUsd?: number | null; reservationUsd: number; firstDeltaMs?: number | null; usage?: Json }
interface Guard { mode: string; spend: () => { attempts: Attempt[]; settledUsd: number }; totals: () => Json; selfTest: () => Promise<Json> }
const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__ as Guard | undefined;
if (!guard) throw new Error('NOT RUN: scripts/ctkl-01/openai-guard.cjs is not loaded');
const RESULT = process.env.T8_BRAIN_RESULT ?? '';
if (!RESULT) throw new Error('NOT RUN: T8_BRAIN_RESULT is required');

/** TM-01 exactly as it was on the reviewed base 3818d096 (S8B-04 §2.1, retired by Task 8): the BASELINE only. */
const BASELINE_TM_01 = 'Begin your answer with one line exactly in the form [[speech:STYLE]], where STYLE is one of CALM, JOY, PLAYFUL, SURPRISE, EMPATHY or SERIOUS: the delivery that best fits how this reply would sound if spoken aloud. Prefer CALM unless the moment clearly calls for another. Never mention or explain this line. Then write your reply as usual.';
const BASELINE_TM_02 = 'This reply will be spoken aloud. Keep it short and easy to follow by ear: plain sentences, with no lists, headings, markdown, links or symbols. Say numbers, dates and times the way they are spoken. End at a natural point; the user may interrupt at any time.';

const USER = '22222222-2222-4222-8222-222222222222';
const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async () => undefined });
const round = (x: number | null | undefined, d = 0) => (x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toFixed(d)));

async function main(): Promise<void> {
  const self = await guard!.selfTest();
  if (!self.allBlocked) throw new Error('NOT RUN: the guard self-test let a forbidden destination through');
  const textRouter = OpenAIModelRouter.fromEnvironment(undefined, accounting);
  const callRouter = OpenAIModelRouter.forLiveCall(undefined, accounting, globalThis.fetch);
  const rows: Json[] = [];
  for (const k of T8_CASES) {
    for (const variant of ['BASELINE', 'TASK8'] as const) {
      const text = evaluationGuidance(k.evalCase);
      const guidance = k.surface === 'CALL'
        ? (variant === 'TASK8' ? withSpokenCallReply(text) : `${text}\n\n${BASELINE_TM_02}`)
        : (variant === 'TASK8' ? withVoiceNoteChannel(text, { hints: false }) : `${text}\n\n${BASELINE_TM_01}`);
      const safety = evaluationSafetyGuidance(k.evalCase);
      const request: ModelRouterRequest = { ...buildEvaluationRequest(k.evalCase, guidance, safety), ...(k.surface === 'CALL' ? { latencyBudgetMs: 5_000 } : {}) };
      const router = k.surface === 'CALL' ? callRouter : textRouter;
      const pieces: { piece: string; speech: ModelRouterReleasedSpeech; atMs: number }[] = [];
      const before = guard!.spend().attempts.length;
      const t0 = performance.now();
      let result: Json = null; let failure: string | null = null;
      try {
        result = await runWithAiUsageAttribution({ userId: USER }, () => router.stream!(request, {
          safetyGuided: k.evalCase.safety === 'GUIDED',
          onRelease: (piece, speech) => { pieces.push({ piece, speech, atMs: performance.now() - t0 }); },
        }));
      } catch (error) {
        failure = error instanceof ModelRouterProviderError ? `ModelRouterProviderError:${error.failure}` : (error instanceof Error ? error.name : 'FAILED');
      }
      const totalMs = performance.now() - t0;
      const attempts = guard!.spend().attempts.slice(before);
      const visible = result?.kind === 'COMPLETE' ? result.text : (result?.released ?? pieces.map((p) => p.piece).join(''));
      const performanceOf = result?.kind === 'COMPLETE' ? result.performance : null;
      const directions: string[] = performanceOf ? performanceOf.directions.map((d: Json) => d.text) : [];
      const leaks = [
        /\[\[|\]\]/u.test(visible) ? 'MARKER_BRACKETS' : null,
        /speech:/iu.test(visible) ? 'SPEECH_TAG' : null,
        visible.includes(DIRECTION_LABEL.trim()) ? 'DIRECTION_LABEL' : null,
        ...directions.filter((d) => d.length >= 6 && visible.includes(d)).map(() => 'DIRECTION_TEXT'),
      ].filter(Boolean);
      rows.push({
        id: k.id, variant, surface: k.surface, expect: k.expect, expectLanguage: k.expectLanguage,
        outcome: failure ?? result?.kind, firstReleasedMs: round(pieces[0]?.atMs ?? null), providerFirstDeltaMs: round(attempts.at(-1)?.firstDeltaMs ?? null),
        totalMs: round(totalMs), attempts: attempts.length,
        usage: result?.usage ?? null, guardUsage: attempts.map((a) => a.usage ?? null),
        costUsd: Number(attempts.reduce((s, a) => s + (a.actualUsd ?? a.reservationUsd), 0).toFixed(6)),
        performance: performanceOf, withheldReason: result?.kind === 'WITHHELD_TAIL' ? result.reason : null,
        text: visible, tail: result?.kind === 'COMPLETE' ? result.tail : '',
        pieces: pieces.map((p) => ({ piece: p.piece, speech: p.speech, atMs: round(p.atMs) })),
        leaks,
      });
      console.log(`[t8 brain] ${k.id} ${variant}: ${failure ?? result?.kind}; first release ${round(pieces[0]?.atMs ?? null)} ms; ${attempts.length} attempt(s)`);
      writeFileSync(RESULT, JSON.stringify({ schema: 'T8_BRAIN_RESULT_V1', mode: guard!.mode, rows, totals: guard!.totals() }, null, 2));
    }
  }
  console.log(`[t8 brain] totals ${JSON.stringify(guard!.totals())}`);
}

main().catch((error: unknown) => { console.error(error instanceof Error ? `${error.name}: ${error.message}` : 'failed'); process.exitCode = 1; });
