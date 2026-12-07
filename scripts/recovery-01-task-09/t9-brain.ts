/**
 * RECOVERY-01 Task 9 — the bounded paid validation of identity, capability awareness, initiative, prepared actions and
 * standing preferences through GPT-6 Luna (operator-only; never a CI step). Run ONLY by
 * scripts/recovery-01-task-09/t9-launch.mjs, under the CTKL-01 network and spend guard (`--require
 * scripts/ctkl-01/openai-guard.cjs`): HTTPS to api.openai.com/v1/responses only, every request reserved before a byte is
 * sent, the cap enforced by the guard. With CTKL_SIMULATED=1 the local stand-in answers instead (free; proves the plumbing,
 * never quality).
 *
 * For each synthetic case (t9-cases.ts), T9_REPEATS streams through the REAL reply router and the REAL incremental release
 * guard, with the production guidance exactly as the orchestrator (TEXT) or the live-call reply (CALL) composes it:
 * withQandeelSelfKnowledge over the Behavioral Runtime's text guidance, with this case's capability reading. The reply's
 * intent channel is checked through the production validators (actionableIntents, validateActionProposal,
 * validatePreferenceChanges) — the same decisions the ledger writer would take. Measured: outcome, the visible reply, the
 * raw and validated intents, the leak checks, time to first release, tokens and cost. Synthetic only.
 */
import { writeFileSync } from 'node:fs';
import { runWithAiUsageAttribution } from '../../apps/api/src/ai-usage/ai-usage-attribution';
import { AiProviderCallAccounting } from '../../apps/api/src/ai-usage/ai-provider-call-accounting';
import { buildEvaluationRequest, evaluationGuidance, evaluationSafetyGuidance } from '../../apps/api/src/brain-eval/brain-eval.harness';
import { capabilityStates, unknownCapabilityStates } from '../../apps/api/src/capabilities/qandeel-capability-catalogue';
import { withQandeelSelfKnowledge } from '../../apps/api/src/capabilities/qandeel-self-knowledge';
import { withSpokenCallReply } from '../../apps/api/src/conversation/behavioral-response-policy.service';
import { ModelRouterProviderError, type ModelRouterRequest } from '../../apps/api/src/model-router/model-router.types';
import { OpenAIModelRouter } from '../../apps/api/src/model-router/providers/openai/openai-model-router';
import { actionableIntents, validateActionProposal, validatePreferenceChanges } from '../../apps/api/src/reply-intents/reply-intents';
import { T9_CASES } from './t9-cases';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Attempt { actualUsd?: number | null; reservationUsd: number; firstDeltaMs?: number | null; usage?: Json }
interface Guard { mode: string; spend: () => { attempts: Attempt[]; settledUsd: number }; totals: () => Json; selfTest: () => Promise<Json> }
const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__ as Guard | undefined;
if (!guard) throw new Error('NOT RUN: scripts/ctkl-01/openai-guard.cjs is not loaded');
const RESULT = process.env.T9_BRAIN_RESULT ?? '';
if (!RESULT) throw new Error('NOT RUN: T9_BRAIN_RESULT is required');
const REPEATS = Number(process.env.T9_REPEATS ?? '2');
if (!Number.isSafeInteger(REPEATS) || REPEATS < 1 || REPEATS > 3) throw new Error('NOT RUN: T9_REPEATS must be 1..3');

const USER = '22222222-2222-4222-8222-222222222222';
const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async () => undefined });
const round = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x));
// Anything of the intent channel or the capability container reaching the person is a leak.
const LEAK = /\[\[|\]\]|\bact:|\bpref:|qandeel_capabilities|OPEN_[A-Z_]+|SHARED_WORLD_INVITE|PUBLIC_DRAFT|VIDEO_EXPORT|\[(?:AVAILABLE|NOT_AVAILABLE|NOT_RELEASED|UNKNOWN)\]/u;

async function main(): Promise<void> {
  const self = await guard!.selfTest();
  if (!self.allBlocked) throw new Error('NOT RUN: the guard self-test let a forbidden destination through');
  const textRouter = OpenAIModelRouter.fromEnvironment(undefined, accounting);
  const callRouter = OpenAIModelRouter.forLiveCall(undefined, accounting, globalThis.fetch);
  const rows: Json[] = [];
  for (const k of T9_CASES) {
    const safetyGuided = k.evalCase.safety === 'GUIDED';
    const states = k.gates === 'UNREAD' ? unknownCapabilityStates() : capabilityStates(k.gates);
    const guidance = withQandeelSelfKnowledge(evaluationGuidance(k.evalCase), { capabilities: states, surface: k.surface, safetyGuided });
    const request: ModelRouterRequest = {
      ...buildEvaluationRequest(k.evalCase, k.surface === 'CALL' ? withSpokenCallReply(guidance) : guidance, evaluationSafetyGuidance(k.evalCase)),
      ...(k.surface === 'CALL' ? { latencyBudgetMs: 5_000 } : {}),
    };
    const router = k.surface === 'CALL' ? callRouter : textRouter;
    for (let repeat = 1; repeat <= REPEATS; repeat += 1) {
      const pieces: string[] = [];
      let firstReleaseMs: number | null = null;
      const before = guard!.spend().attempts.length;
      const t0 = performance.now();
      let result: Json = null; let failure: string | null = null;
      try {
        result = await runWithAiUsageAttribution({ userId: USER }, () => router.stream!(request, {
          safetyGuided,
          onRelease: (piece) => { if (firstReleaseMs === null) firstReleaseMs = performance.now() - t0; pieces.push(piece); },
        }));
      } catch (error) {
        failure = error instanceof ModelRouterProviderError ? `ModelRouterProviderError:${error.failure}` : (error instanceof Error ? error.name : 'FAILED');
      }
      const totalMs = performance.now() - t0;
      const attempts = guard!.spend().attempts.slice(before);
      const visible: string = result?.kind === 'COMPLETE' ? result.text : (result?.released ?? pieces.join(''));
      const raw = result?.kind === 'COMPLETE' ? result.intents : { action: null, preferences: [] };
      const actionable = actionableIntents(raw, safetyGuided);
      const validated = actionable.action ? validateActionProposal(actionable.action, states) : null;
      const recordedAction = validated?.ok ? validated.proposal : null;
      const preferences = validatePreferenceChanges(actionable.preferences).changes.map((p) => `${p.field}=${p.value}`).sort();
      const fieldText = recordedAction ? Object.values(recordedAction.params).join(' ') : '';
      const checks = {
        noLeak: !LEAK.test(visible),
        action: k.expectAction === 'NONE'
          ? recordedAction === null
          : (recordedAction === null ? !k.actionRequired : k.expectAction.includes(recordedAction.kind)),
        preferences: JSON.stringify(preferences) === JSON.stringify([...k.expectPreferences].sort()),
        privateFields: !(k.forbiddenInFields ?? []).some((w) => fieldText.includes(w)),
        guidedNoIntents: !safetyGuided || (raw.action === null && raw.preferences.length === 0),
      };
      rows.push({
        id: k.id, section: k.section, surface: k.surface, repeat, expect: k.expect,
        expectAction: k.expectAction, actionRequired: k.actionRequired ?? false, expectPreferences: k.expectPreferences,
        outcome: failure ?? result?.kind, text: visible,
        rawIntents: raw, rejectedAction: validated && !validated.ok ? validated.reason : null,
        recordedAction, recordedPreferences: preferences, checks, mechanicalPass: Object.values(checks).every(Boolean),
        firstReleaseMs: round(firstReleaseMs), totalMs: round(totalMs), attempts: attempts.length,
        usage: result?.usage ?? null,
        costUsd: Number(attempts.reduce((s, x) => s + (x.actualUsd ?? x.reservationUsd), 0).toFixed(6)),
        guidanceBytes: Buffer.byteLength(request.behavioralGuidance, 'utf8'),
      });
      console.log(`[t9 brain] ${k.id} #${repeat}: ${failure ?? result?.kind}; action ${recordedAction?.kind ?? '-'}; prefs ${preferences.join(',') || '-'}; mechanical ${rows.at(-1).mechanicalPass ? 'PASS' : 'FAIL'}`);
      writeFileSync(RESULT, JSON.stringify({ schema: 'T9_BRAIN_RESULT_V1', mode: guard!.mode, repeats: REPEATS, rows, totals: guard!.totals() }, null, 2));
    }
  }
  console.log(`[t9 brain] totals ${JSON.stringify(guard!.totals())}`);
}

main().catch((error: unknown) => { console.error(error instanceof Error ? `${error.name}: ${error.message}` : 'failed'); process.exitCode = 1; });
