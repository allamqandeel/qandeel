// ISR-01 ARC 1 Stage 3 - the evaluation entry to knowledge stewardship (operator tooling only; nothing in the product calls it).
//
// `scripts/intel-semantic-review-01/isr-stewardship-run.ts` (lane C) boots the application in process on ONE disposable
// database copy and calls `runStewardshipForEvaluation`. It runs the SAME worker the product hosts
// (`ConsolidationWorkerHost`), with the same store, gate, permits, binding and bounds, for each ended episode of the person,
// oldest first, as if each episode's consolidation had just settled. The database decides everything as it does in the
// product: a person whose STEWARDSHIP is LEGACY or HELD gets no episodes and no world, and every act goes through 0281's
// writer. It returns counts and content-free codes only.

import type { INestApplicationContext } from '@nestjs/common';
import { productionAiProviderCallAccounting } from '../../ai-usage/production-ai-provider-call-accounting';
import { CognitionGateService } from '../../cognition/cognition-gate.service';
import { SupabaseServiceRoleApiService } from '../../conversation/supabase-service-role-api.service';
import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import { BACKGROUND_PERMIT_GATE } from '../../live-analysis/call-analysis-worker.host';
import { brainStewardshipBinding } from './stewardship-binding';
import { loadStewardshipMaxAsks } from './stewardship-provider.config';
import { StewardshipRepository } from './stewardship.repository';
import { loadStewardshipStabilityPolicy } from './stewardship-stability';
import type { StewardshipActOutcome, StewardshipResult, StewardshipSignalDecision } from './stewardship.types';
import { StewardshipWorker } from './stewardship.worker';
import { comparisonTerms, jaccard, relatedAsDistinct, sharedOrAdjacentEvidence, STEWARDSHIP_SIGNAL_POLICY } from './stewardship-signals';

export interface StewardshipEvaluationRequest {
  readonly app: INestApplicationContext;
  readonly userId: string;
  readonly trigger: 'EVALUATION_DRY_RUN';
  /** The newest N ended episodes are replayed (1..200; default 64). */
  readonly maxEpisodes?: number;
}

export interface StewardshipEvaluationResult {
  readonly episodes: number;
  readonly runs: Readonly<Record<StewardshipResult['ran'], number>>;
  readonly signals: number;
  /** The signals put to the model (the worker's `asked`). */
  readonly proposals: number;
  readonly acts: readonly StewardshipActOutcome[];
  readonly refused: readonly string[];
  /** Every signal of every run and what became of it (ids and codes only). */
  readonly decisions: readonly StewardshipSignalDecision[];
  /**
   * The world BEFORE the run, pair by pair: the LIKELY_DUPLICATE signal's ingredients (contract §4), so an evaluation can say
   * which one a reference duplicate lacked. Ids and numbers only.
   */
  readonly pairs: readonly StewardshipPairDiagnostic[];
}

export interface StewardshipPairDiagnostic {
  readonly a: string;
  readonly b: string;
  /** Jaccard of the name + gist comparison terms (the signal needs >= termNearness). */
  readonly terms: number;
  /** The two names have the same comparison terms. */
  readonly sameName: boolean;
  /** An evidence item cites units of both, or units of both lie within adjacentPositions in one conversation. */
  readonly sharedOrAdjacent: boolean;
  /** Units of both topics occur in one conversation at all. */
  readonly sameConversation: boolean;
  readonly relatedAsDistinct: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function runStewardshipForEvaluation(request: StewardshipEvaluationRequest): Promise<StewardshipEvaluationResult> {
  if (request.trigger !== 'EVALUATION_DRY_RUN' || !UUID.test(request.userId)) throw new Error('STEWARDSHIP_EVALUATION_REQUEST_INVALID');
  const maxEpisodes = request.maxEpisodes ?? 64;
  if (!Number.isSafeInteger(maxEpisodes) || maxEpisodes < 1 || maxEpisodes > 200) throw new Error('STEWARDSHIP_EVALUATION_REQUEST_INVALID');
  const serviceApi = request.app.get(SupabaseServiceRoleApiService, { strict: false });
  const gate = request.app.get(CognitionGateService, { strict: false });
  const permits = request.app.get<symbol, BackgroundPermitGate>(BACKGROUND_PERMIT_GATE, { strict: false });
  const worker = new StewardshipWorker({
    store: new StewardshipRepository(serviceApi),
    gate,
    permits,
    createBinding: brainStewardshipBinding(process.env, productionAiProviderCallAccounting()),
    stability: loadStewardshipStabilityPolicy(process.env),
    maxAsksPerEpisode: loadStewardshipMaxAsks(process.env),
  });

  const episodes = await serviceApi.rpc<{ episode_id: string; session_id: string }[]>('server_stewardship_episodes_v1', {
    p_user_id: request.userId, p_limit: maxEpisodes,
  });
  // The pair diagnostic reads the world once, as the oldest episode's run would see it, before anything is acted on.
  const pairs: StewardshipPairDiagnostic[] = [];
  const first = Array.isArray(episodes) ? episodes[0] : undefined;
  if (first !== undefined) {
    const consent = await gate.begin(request.userId);
    const world = consent.epoch === null ? null : await new StewardshipRepository(serviceApi).readWorld({ userId: request.userId, sessionId: first.session_id, episodeId: first.episode_id, consentEpoch: consent.epoch });
    const topics = world === null ? [] : [...world.topics].sort((x, y) => x.threadId.localeCompare(y.threadId));
    for (let i = 0; i < topics.length; i += 1) {
      for (let j = i + 1; j < topics.length; j += 1) {
        const [a, b] = [topics[i], topics[j]];
        const nameA = comparisonTerms(a.name);
        const nameB = comparisonTerms(b.name);
        const sessionsA = new Set(a.units.map((unit) => unit.sessionId));
        pairs.push({ a: a.threadId, b: b.threadId,
          terms: Number(jaccard(comparisonTerms([a.name ?? '', a.gist ?? ''].join(' ')), comparisonTerms([b.name ?? '', b.gist ?? ''].join(' '))).toFixed(3)),
          sameName: nameA.size > 0 && nameA.size === nameB.size && [...nameA].every((term) => nameB.has(term)),
          sharedOrAdjacent: sharedOrAdjacentEvidence(a, b, STEWARDSHIP_SIGNAL_POLICY),
          sameConversation: b.units.some((unit) => sessionsA.has(unit.sessionId)),
          relatedAsDistinct: world === null ? false : relatedAsDistinct(world, a.threadId, b.threadId) });
      }
    }
  }
  const runs: Record<string, number> = {};
  const acts: StewardshipActOutcome[] = [];
  const refused: string[] = [];
  const decisions: StewardshipSignalDecision[] = [];
  let signals = 0;
  let proposals = 0;
  for (const episode of Array.isArray(episodes) ? episodes : []) {
    // The epoch the episode's consolidation would have carried: the person's present one (a moved epoch discards the run).
    const consent = await gate.begin(request.userId);
    if (consent.epoch === null) { runs.DISCARDED = (runs.DISCARDED ?? 0) + 1; break; }
    const result = await worker.run({ userId: request.userId, sessionId: episode.session_id, episodeId: episode.episode_id, consentEpoch: consent.epoch });
    runs[result.ran] = (runs[result.ran] ?? 0) + 1;
    signals += result.signals;
    proposals += result.asked;
    acts.push(...result.acts);
    refused.push(...result.refused);
    decisions.push(...(result.decisions ?? []));
    if (result.ran === 'FAILED' || result.ran === 'NOT_ACTIVE' || result.ran === 'HELD' || result.ran === 'DISCARDED') break;
  }
  await worker.stop();
  return { episodes: Array.isArray(episodes) ? episodes.length : 0, runs: runs as StewardshipEvaluationResult['runs'], signals, proposals, acts, refused, decisions, pairs };
}
