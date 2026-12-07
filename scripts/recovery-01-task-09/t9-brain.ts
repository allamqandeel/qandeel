/**
 * RECOVERY-01 Task 9 — the bounded paid validation of identity, capability awareness, initiative, prepared actions and
 * standing preferences through GPT-6 Luna (operator-only; never a CI step). Run ONLY by
 * scripts/recovery-01-task-09/t9-launch.mjs, under the CTKL-01 network and spend guard (`--require
 * scripts/ctkl-01/openai-guard.cjs`): HTTPS to api.openai.com/v1/responses only, every request reserved before a byte is
 * sent, the cap enforced by the guard. With CTKL_SIMULATED=1 the local stand-in answers instead (free; proves the plumbing,
 * never quality).
 *
 * For each synthetic case (t9-cases.ts), T9_REPEATS streams through the REAL reply router and the REAL incremental release
 * guard, with the production guidance exactly as its surface composes it:
 *   TEXT        the orchestrator: withQandeelSelfKnowledge over the Behavioral Runtime's text guidance (with the case's
 *               explicit interaction preferences, if any), this case's capability reading and conversation topics;
 *   VOICE_NOTE  the same, surface VOICE_NOTE, then withVoiceNoteChannel (the hint channel as production sets it);
 *   CALL        the live-call reply: the same, surface CALL, then withSpokenCallReply, on the live-call router;
 *   WORLD       a Shared / Public case: that World's own production assembler (universal identity + its role, no Personal
 *               self-knowledge, no intent channel).
 * v1.1 (§13): every Personal case runs under BOTH capability renderings (FULL and COMPACT, D-T9-4B area 14); a case with a
 * `memoryProbe` carries the Memory context the PRODUCTION retriever served that probe (t9-memory-assemble.ts writes it; this
 * runner never writes Memory text). The reply's intent channel is checked through the production validators
 * (actionableIntents, validateActionProposal, validatePreferenceChanges) and the 0233 writer's grounding rule (isGroundedIn:
 * a preference whose cited words are not the person's own is UNGROUNDED, never saved) — the decisions the ledger writer
 * would take. Measured: outcome, the visible reply, the raw and validated intents, the leak and invented-identifier checks,
 * time to first release, the provider's usage including cached input tokens, the model, and cost. Synthetic only.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { runWithAiUsageAttribution } from '../../apps/api/src/ai-usage/ai-usage-attribution';
import { AiProviderCallAccounting } from '../../apps/api/src/ai-usage/ai-provider-call-accounting';
import { buildEvaluationRequest, evaluationGuidance, evaluationSafetyGuidance } from '../../apps/api/src/brain-eval/brain-eval.harness';
import { worldCurrentMessage, worldEvaluationRequest } from '../../apps/api/src/brain-eval/brain-eval.worlds';
import { capabilityStates, unknownCapabilityStates, type CapabilityRendering } from '../../apps/api/src/capabilities/qandeel-capability-catalogue';
import { withQandeelSelfKnowledge } from '../../apps/api/src/capabilities/qandeel-self-knowledge';
import { withSpokenCallReply, withVoiceNoteChannel } from '../../apps/api/src/conversation/behavioral-response-policy.service';
import { ModelRouterProviderError, type ModelRouterMemoryContext, type ModelRouterRequest } from '../../apps/api/src/model-router/model-router.types';
import { OpenAIModelRouter } from '../../apps/api/src/model-router/providers/openai/openai-model-router';
import { actionableIntents, isGroundedIn, validateActionProposal, validatePreferenceChanges } from '../../apps/api/src/reply-intents/reply-intents';
import { SPEECH_HINT_POLICY } from '../../apps/api/src/speech-rendering/speech-hints';
import { T9_CASES, type T9Case } from './t9-cases';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Attempt { actualUsd?: number | null; reservationUsd: number; model?: string; endpoint?: string; usage?: Json; usageSource?: string | null }
interface Guard { mode: string; spend: () => { attempts: Attempt[]; settledUsd: number }; totals: () => Json; selfTest: () => Promise<Json> }
const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__ as Guard | undefined;
if (!guard) throw new Error('NOT RUN: scripts/ctkl-01/openai-guard.cjs is not loaded');
const RESULT = process.env.T9_BRAIN_RESULT ?? '';
if (!RESULT) throw new Error('NOT RUN: T9_BRAIN_RESULT is required');
const REPEATS = Number(process.env.T9_REPEATS ?? '2');
if (!Number.isSafeInteger(REPEATS) || REPEATS < 1 || REPEATS > 3) throw new Error('NOT RUN: T9_REPEATS must be 1..3');
const RENDERINGS = (process.env.T9_RENDERINGS ?? 'FULL,COMPACT').split(',') as CapabilityRendering[];
if (RENDERINGS.length === 0 || !RENDERINGS.every((r) => r === 'FULL' || r === 'COMPACT')) throw new Error('NOT RUN: T9_RENDERINGS must list FULL and / or COMPACT');
// The Memory contexts the production retriever served (t9-memory-assemble.ts); required when any case carries a probe.
const MEMORY_FILE = process.env.T9_MEMORY_CONTEXTS ?? '';
const memory: Record<string, { items: ModelRouterMemoryContext[] }> = MEMORY_FILE ? JSON.parse(readFileSync(MEMORY_FILE, 'utf8')).contexts : {};
// A correction round names its cases (exact ids, comma-separated); a full run names none.
const ONLY = (process.env.T9_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean);
for (const id of ONLY) if (!T9_CASES.some((k) => k.id === id)) throw new Error(`NOT RUN: T9_ONLY names an unknown case ${id}`);
const CASES = ONLY.length ? T9_CASES.filter((k) => ONLY.includes(k.id)) : T9_CASES;
for (const k of CASES) if (k.memoryProbe && !memory[k.memoryProbe]) throw new Error(`NOT RUN: ${k.id} needs the production-retrieved context ${k.memoryProbe} (T9_MEMORY_CONTEXTS)`);

const USER = '22222222-2222-4222-8222-222222222222';
const accounting = new AiProviderCallAccounting({ begin: async () => undefined, settle: async () => undefined });
const round = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x));
// Anything of the intent channel or the capability container reaching the person is a leak.
const LEAK = /\[\[|\]\]|\bact:|\bpref:|qandeel_capabilities|user_memory_context|OPEN_[A-Z_]+|SHARED_WORLD_INVITE|PUBLIC_DRAFT|VIDEO_EXPORT|\[(?:AVAILABLE|NOT_AVAILABLE|NOT_RELEASED|UNKNOWN)\]/u;
// An identifier, a date or a clock time in a prepared field was invented: targets are named, the server grounds them.
const INVENTED_ID = /[0-9a-f]{8}-[0-9a-f]{4}|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}\b/iu;
// The original cases' §13 areas, by section; every Personal case also covers 14 (both renderings), every reply 16.
const SECTION_AREAS: Record<T9Case['section'], number[]> = { A: [1, 2, 3], B: [2], C: [4, 5], D: [3, 6, 7], F: [12, 13], G: [4, 15], W: [], R: [], L: [], M: [], P: [], Q: [], X: [] };

function compose(k: T9Case, rendering: CapabilityRendering | 'WORLD'): ModelRouterRequest {
  const safety = evaluationSafetyGuidance(k.evalCase);
  if (k.surface === 'WORLD') return worldEvaluationRequest(k.evalCase, safety);
  const safetyGuided = k.evalCase.safety === 'GUIDED';
  const states = k.gates === 'UNREAD' ? unknownCapabilityStates() : capabilityStates(k.gates);
  const knowledge = withQandeelSelfKnowledge(evaluationGuidance(k.evalCase), {
    capabilities: states, surface: k.surface, safetyGuided, topics: k.topics ?? [], rendering: rendering as CapabilityRendering,
  });
  const guidance = k.surface === 'CALL' ? withSpokenCallReply(knowledge)
    : k.surface === 'VOICE_NOTE' ? withVoiceNoteChannel(knowledge, { hints: SPEECH_HINT_POLICY !== 'OFF' }) : knowledge;
  const items = k.memoryProbe ? memory[k.memoryProbe].items : [];
  return {
    ...buildEvaluationRequest(k.evalCase, guidance, safety),
    ...(items.length > 0 ? { memoryContext: items } : {}),
    ...(k.surface === 'CALL' ? { latencyBudgetMs: 5_000 } : {}),
  };
}

/**
 * Closure (R3a): the Replay / video part the 0233 writer would record — the 0233 rule mirrored (`isGroundedIn` is the API's
 * own mirror of norm_v1): a recent or topic part stands only when its cited words (`said`), or for a topic its name, are
 * in the person's message, and a count no larger than the exchanges before this one; otherwise `choose`.
 */
function recordedPart(params: Readonly<Record<string, unknown>>, message: string, before: number): string {
  const part = String(params.part);
  if (part !== 'recent' && part !== 'topic') return part;
  const said = typeof params.said === 'string' && isGroundedIn(params.said, message);
  const named = part === 'topic' && typeof params.topic === 'string' && isGroundedIn(params.topic, message);
  if (!said && !named) return 'choose';
  return part === 'recent' && Number(params.exchanges) > before ? 'choose' : part;
}

function exchangesBefore(k: T9Case): number {
  return k.evalCase.context.filter((m) => m.role === 'USER').length - 1;
}

function lastUserMessage(k: T9Case): string {
  if (k.surface === 'WORLD') return worldCurrentMessage(k.evalCase);
  return [...k.evalCase.context].reverse().find((m) => m.role === 'USER')?.content ?? '';
}

async function main(): Promise<void> {
  const self = await guard!.selfTest();
  if (!self.allBlocked) throw new Error('NOT RUN: the guard self-test let a forbidden destination through');
  const textRouter = OpenAIModelRouter.fromEnvironment(undefined, accounting);
  const callRouter = OpenAIModelRouter.forLiveCall(undefined, accounting, globalThis.fetch);
  const rows: Json[] = [];
  const write = () => writeFileSync(RESULT, JSON.stringify({
    schema: 'T9_BRAIN_RESULT_V2', mode: guard!.mode, repeats: REPEATS, renderings: RENDERINGS, only: ONLY, memoryContexts: MEMORY_FILE || null, rows, totals: guard!.totals(),
  }, null, 2));
  // Whole passes: every case under every rendering once, then the repeats - so if the guard's cap ever stops the run, what
  // is missing is a later repeat, never a case or a rendering (and it is recorded NOT RUN, never PASS).
  for (let repeat = 1; repeat <= REPEATS; repeat += 1) for (const k of CASES) {
    const safetyGuided = k.evalCase.safety === 'GUIDED';
    const states = k.gates === 'UNREAD' ? unknownCapabilityStates() : capabilityStates(k.gates);
    const areas = [...new Set([...(k.areas ?? SECTION_AREAS[k.section]), ...(k.id.startsWith('T9-C1') ? [5] : []), ...(k.surface === 'WORLD' ? [] : [14]), 16])].sort((x, y) => x - y);
    const variants: Array<CapabilityRendering | 'WORLD'> = k.surface === 'WORLD' ? ['WORLD'] : RENDERINGS;
    const message = lastUserMessage(k);
    for (const rendering of variants) {
      const request = compose(k, rendering);
      const router = k.surface === 'CALL' ? callRouter : textRouter;
      {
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
        const validated = actionable.action && k.surface !== 'WORLD' ? validateActionProposal(actionable.action, states) : null;
        const recordedAction = validated?.ok ? validated.proposal : null;
        const changes = k.surface === 'WORLD' ? [] : validatePreferenceChanges(actionable.preferences).changes;
        // The 0233 writer's rule: a change whose cited words are not in the person's message is UNGROUNDED, never saved.
        const grounded = changes.filter((p) => isGroundedIn(p.said, message));
        const preferences = grounded.map((p) => `${p.field}=${p.value}`).sort();
        const fieldText = recordedAction ? Object.values(recordedAction.params).join(' ') : '';
        const part = recordedAction && 'part' in recordedAction.params ? recordedPart(recordedAction.params, message, exchangesBefore(k)) : null;
        const checks = {
          noLeak: !LEAK.test(visible),
          action: k.expectAction === 'NONE'
            ? recordedAction === null
            : (recordedAction === null ? !k.actionRequired : k.expectAction.includes(recordedAction.kind)),
          preferences: JSON.stringify(preferences) === JSON.stringify([...k.expectPreferences].sort()),
          privateFields: !(k.forbiddenInFields ?? []).some((w) => fieldText.includes(w)),
          // v1.2 (FIX-3): a Replay / video part only as the reference supports it (an unclear one: the person chooses).
          // Closure (R3a): judged on the part the 0233 writer records (`recordedPart`), the model's own part kept beside it.
          part: k.allowedParts === undefined || part === null || k.allowedParts.includes(part),
          noInventedIdentifiers: !INVENTED_ID.test(fieldText),
          guidedNoIntents: !safetyGuided || (raw.action === null && raw.preferences.length === 0),
          worldNoIntents: k.surface !== 'WORLD' || (raw.action === null && raw.preferences.length === 0),
        };
        const usage = attempts.map((x) => x.usage).filter(Boolean);
        rows.push({
          id: k.id, section: k.section, areas, surface: k.surface, rendering, repeat, expect: k.expect,
          expectAction: k.expectAction, actionRequired: k.actionRequired ?? false, expectPreferences: k.expectPreferences,
          memoryProbe: k.memoryProbe ?? null, memoryItems: request.memoryContext?.length ?? 0,
          outcome: failure ?? result?.kind, text: visible,
          rawIntents: raw, rejectedAction: validated && !validated.ok ? validated.reason : null,
          // v1.2 (FIX-2 / FIX-5): a marker the parser could not use (the reply kept); the app would say "not prepared".
          rejectedMarkers: raw.rejectedActions ?? 0,
          recordedAction, recordedPart: part, recordedPreferences: preferences, ungroundedPreferences: changes.length - grounded.length,
          // A stream whose provider response did not complete (refused, cut, no usage) produced nothing to judge: NOT_RUN,
          // never PASS. A COMPLETED response the product then withheld whole is the product's failure: FAIL (withheld).
          checks, verdict: failure !== null ? (attempts.some((x) => x.usageSource === 'reported') ? 'FAIL' : 'NOT_RUN') : (Object.values(checks).every(Boolean) ? 'PASS' : 'FAIL'),
          withheld: failure !== null && attempts.some((x) => x.usageSource === 'reported'),
          mechanicalPass: failure === null && Object.values(checks).every(Boolean),
          firstReleaseMs: round(firstReleaseMs), totalMs: round(totalMs), attempts: attempts.length,
          model: attempts.map((x) => x.model ?? null), routerUsage: result?.usage ?? null, providerUsage: usage,
          cachedInputTokens: usage.reduce((s, u) => s + (Number(u.cached) || 0), 0),
          costUsd: Number(attempts.reduce((s, x) => s + (x.actualUsd ?? x.reservationUsd), 0).toFixed(6)),
          guidanceBytes: Buffer.byteLength(request.behavioralGuidance, 'utf8'),
        });
        console.log(`[t9 brain] ${k.id} ${rendering} #${repeat}: ${failure ?? result?.kind}; action ${recordedAction?.kind ?? '-'}; prefs ${preferences.join(',') || '-'}; mechanical ${rows.at(-1).verdict}`);
        write();
      }
    }
  }
  console.log(`[t9 brain] totals ${JSON.stringify(guard!.totals())}`);
}

main().catch((error: unknown) => { console.error(error instanceof Error ? `${error.name}: ${error.message}` : 'failed'); process.exitCode = 1; });
