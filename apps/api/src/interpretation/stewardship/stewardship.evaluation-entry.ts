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
import type { StewardshipActOutcome, StewardshipResult } from './stewardship.types';
import { StewardshipWorker } from './stewardship.worker';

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
  const runs: Record<string, number> = {};
  const acts: StewardshipActOutcome[] = [];
  const refused: string[] = [];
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
    if (result.ran === 'FAILED' || result.ran === 'NOT_ACTIVE' || result.ran === 'HELD' || result.ran === 'DISCARDED') break;
  }
  await worker.stop();
  return { episodes: Array.isArray(episodes) ? episodes.length : 0, runs: runs as StewardshipEvaluationResult['runs'], signals, proposals, acts, refused };
}
