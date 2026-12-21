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
import { alreadyConsidered, DEFAULT_STEWARDSHIP_STABILITY, loadStewardshipStabilityPolicy, type StewardshipStabilityPolicy } from './stewardship-stability';
import type { ConsiderationStats, StewardshipActOutcome, StewardshipResult, StewardshipSignalDecision, StewardshipSignalKind, StewardshipWorld } from './stewardship.types';
import { StewardshipWorker } from './stewardship.worker';
import {
  cosine, duplicatePairEvidence, groundingNomination, relatedAsDistinct, stewardshipSignals, STEWARDSHIP_SIGNAL_POLICY, type DuplicateCandidateRule,
  type GroundingCondition,
} from './stewardship-signals';
import { attachTopicVectors, stewardshipTopicVectorDeps, type TopicVectorStats } from './stewardship-topic-vectors';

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
  /** F-2: every topic in force before the run, with the features a false topic might be told apart by. Ids and numbers only. */
  readonly topics: readonly StewardshipTopicDiagnostic[];
  /** F-2: each run's topic-vector step (counts and codes only), in run order. */
  readonly topicVectors: readonly TopicVectorStats[];
  /** Amendment 7 (0286): each run's consideration memory (counts and codes only), in run order. */
  readonly considerations: readonly ConsiderationStats[];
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
  /** F-2: cosine of the two topic vectors the run computed (4 decimals); null when either is missing. */
  readonly cosine: number | null;
  /** F-2: units of the person in both, in different conversations at least longitudinalGapMs apart. */
  readonly longitudinal: boolean;
  /** F-2: the candidate rule that nominated the pair under the current policy ('a' | 'b' | 'c'); null: not a candidate. */
  readonly candidateRule: DuplicateCandidateRule | null;
}

/** F-2: one topic in force before the run. Ids, counts, booleans and numbers only. */
export interface StewardshipTopicDiagnostic {
  readonly threadId: string;
  readonly personUnits: number;
  readonly assistantUnits: number;
  readonly personEvidenceItems: number;
  readonly hearingDoubtfulPersonUnits: number;
  /** Distinct conversations its units come from. */
  readonly sessions: number;
  /** From its first to its last unit (ms); 0 with fewer than two units. */
  readonly spanMs: number;
  readonly unnamed: boolean;
  readonly personNamed: boolean;
  /** Units the person placed in it (attribution authored by the person). */
  readonly personPlacedUnits: number;
  /** Units of the person whose own supporting evidence is about another topic in force and none about this one. */
  readonly unitsWhoseOwnEvidenceIsAboutAnotherTopic: number;
  /** The highest cosine of its vector to any other topic's (4 decimals); null when it or every other has no vector. */
  readonly maxCosineToOtherTopic: number | null;
  /** The topic of that highest cosine shares or neighbours evidence with it; null when there is none. */
  readonly nearestOtherTopicSharesEvidence: boolean | null;
  readonly gistPresent: boolean;
  /** From its establishment to the world's instant (ms). */
  readonly ageMs: number;
  /** The signals of the world that name it (kinds, sorted, distinct). */
  readonly signals: readonly StewardshipSignalKind[];
  /**
   * Amendment 7: GROUNDING_REVIEW for this topic in the judged world - `nominated` when it meets every nomination condition
   * and was not already considered at its head; otherwise `failing` names the first condition it fails (ALREADY_CONSIDERED:
   * the consideration memory holds its review at the present head).
   */
  readonly grounding: { readonly nominated: boolean; readonly failing: GroundingCondition | 'ALREADY_CONSIDERED' | null };
}

const round = (value: number | null, digits: number): number | null => (value === null ? null : Number(value.toFixed(digits)));
const SUPPORTING = new Set(['STATED', 'IMPLIED', 'CONFIRMED', 'REPORTED']);

/** F-2: the LIKELY_DUPLICATE ingredients of every pair of the world (the candidate rule at `policy`). Pure. */
export function pairDiagnostics(world: StewardshipWorld, policy = STEWARDSHIP_SIGNAL_POLICY): StewardshipPairDiagnostic[] {
  const pairs: StewardshipPairDiagnostic[] = [];
  const topics = [...world.topics].sort((x, y) => x.threadId.localeCompare(y.threadId));
  for (let i = 0; i < topics.length; i += 1) {
    for (let j = i + 1; j < topics.length; j += 1) {
      const [a, b] = [topics[i], topics[j]];
      const evidence = duplicatePairEvidence(world, a, b, policy);
      const sessionsA = new Set(a.units.map((unit) => unit.sessionId));
      pairs.push({ a: a.threadId, b: b.threadId, terms: Number(evidence.terms.toFixed(3)), sameName: evidence.sameName,
        sharedOrAdjacent: evidence.sharedOrAdjacent, sameConversation: b.units.some((unit) => sessionsA.has(unit.sessionId)),
        relatedAsDistinct: relatedAsDistinct(world, a.threadId, b.threadId), cosine: round(evidence.cosine, 4),
        longitudinal: evidence.longitudinal, candidateRule: evidence.rule });
    }
  }
  return pairs;
}

/** F-2: the per-topic features of every topic of the world. Pure. */
export function topicDiagnostics(world: StewardshipWorld, policy = STEWARDSHIP_SIGNAL_POLICY,
  stability: StewardshipStabilityPolicy = DEFAULT_STEWARDSHIP_STABILITY): StewardshipTopicDiagnostic[] {
  const now = Date.parse(world.now);
  const inForce = new Set(world.topics.map((topic) => topic.threadId));
  const named = new Map<string, Set<StewardshipSignalKind>>();
  for (const signal of stewardshipSignals(world, policy, stability)) {
    for (const threadId of signal.threadIds) named.set(threadId, (named.get(threadId) ?? new Set()).add(signal.kind));
  }
  return [...world.topics].sort((x, y) => x.threadId.localeCompare(y.threadId)).map((topic) => {
    const person = topic.units.filter((unit) => unit.speaker === 'USER');
    const instants = topic.units.map((unit) => Date.parse(unit.committedAt)).filter(Number.isFinite);
    let nearest: { cosine: number; shares: boolean } | null = null;
    for (const other of world.topics) {
      if (other.threadId === topic.threadId) continue;
      const similarity = cosine(topic.embedding, other.embedding);
      if (similarity !== null && (nearest === null || similarity > nearest.cosine)) {
        nearest = { cosine: similarity, shares: duplicatePairEvidence(world, topic, other, policy).sharedOrAdjacent };
      }
    }
    const elsewhere = person.filter((unit) => {
      const supporting = unit.evidence.filter((item) => SUPPORTING.has(item.owner));
      return supporting.some((item) => item.subjectThreadId !== null && item.subjectThreadId !== topic.threadId && inForce.has(item.subjectThreadId))
        && !supporting.some((item) => item.subjectThreadId === topic.threadId);
    }).length;
    const established = Date.parse(topic.establishedAt);
    const failing: GroundingCondition | 'ALREADY_CONSIDERED' | null = groundingNomination(world, topic, stability)
      ?? (alreadyConsidered(world, { kind: 'GROUNDING_REVIEW', threadIds: [topic.threadId], cuIds: [] }) ? 'ALREADY_CONSIDERED' : null);
    return {
      threadId: topic.threadId,
      personUnits: person.length,
      assistantUnits: topic.units.length - person.length,
      personEvidenceItems: topic.personEvidenceItems,
      hearingDoubtfulPersonUnits: person.filter((unit) => unit.hearingDoubtful).length,
      sessions: new Set(topic.units.map((unit) => unit.sessionId)).size,
      spanMs: instants.length < 2 ? 0 : Math.max(...instants) - Math.min(...instants),
      unnamed: topic.unnamed,
      personNamed: topic.personNamed,
      personPlacedUnits: topic.units.filter((unit) => unit.attributionAuthor === 'PERSON').length,
      unitsWhoseOwnEvidenceIsAboutAnotherTopic: elsewhere,
      maxCosineToOtherTopic: nearest === null ? null : round(nearest.cosine, 4),
      nearestOtherTopicSharesEvidence: nearest === null ? null : nearest.shares,
      gistPresent: typeof topic.gist === 'string' && topic.gist.length > 0,
      ageMs: Number.isFinite(now) && Number.isFinite(established) ? Math.max(0, now - established) : 0,
      signals: [...(named.get(topic.threadId) ?? [])].sort(),
      grounding: { nominated: failing === null, failing },
    };
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function runStewardshipForEvaluation(request: StewardshipEvaluationRequest): Promise<StewardshipEvaluationResult> {
  if (request.trigger !== 'EVALUATION_DRY_RUN' || !UUID.test(request.userId)) throw new Error('STEWARDSHIP_EVALUATION_REQUEST_INVALID');
  const maxEpisodes = request.maxEpisodes ?? 64;
  if (!Number.isSafeInteger(maxEpisodes) || maxEpisodes < 1 || maxEpisodes > 200) throw new Error('STEWARDSHIP_EVALUATION_REQUEST_INVALID');
  const serviceApi = request.app.get(SupabaseServiceRoleApiService, { strict: false });
  const gate = request.app.get(CognitionGateService, { strict: false });
  const permits = request.app.get<symbol, BackgroundPermitGate>(BACKGROUND_PERMIT_GATE, { strict: false });
  const store = new StewardshipRepository(serviceApi);
  // F-2: the world the FIRST run judged - with the vectors that run just computed - before anything is acted on.
  let firstWorld: StewardshipWorld | null = null;
  const vectorDeps = stewardshipTopicVectorDeps(store, process.env, productionAiProviderCallAccounting());
  const worker = new StewardshipWorker({
    store,
    gate,
    permits,
    createBinding: brainStewardshipBinding(process.env, productionAiProviderCallAccounting()),
    stability: loadStewardshipStabilityPolicy(process.env),
    maxAsksPerEpisode: loadStewardshipMaxAsks(process.env),
    topicVectors: vectorDeps,
    observeWorld: (_trigger, world) => { firstWorld ??= world; },
  });

  const episodes = await serviceApi.rpc<{ episode_id: string; session_id: string }[]>('server_stewardship_episodes_v1', {
    p_user_id: request.userId, p_limit: maxEpisodes,
  });
  const runs: Record<string, number> = {};
  const acts: StewardshipActOutcome[] = [];
  const refused: string[] = [];
  const decisions: StewardshipSignalDecision[] = [];
  let signals = 0;
  let proposals = 0;
  const topicVectors: TopicVectorStats[] = [];
  const considerations: ConsiderationStats[] = [];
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
    if (result.topicVectors !== undefined) topicVectors.push(result.topicVectors);
    if (result.considerations !== undefined) considerations.push(result.considerations);
    if (result.ran === 'FAILED' || result.ran === 'NOT_ACTIVE' || result.ran === 'HELD' || result.ran === 'DISCARDED') break;
  }
  await worker.stop();
  // No run reached its world (none ran, or the first was refused a permit): the world as the oldest episode's run would
  // read it, with the vectors the database already holds (read only: nothing is embedded outside a run).
  let judged: StewardshipWorld | null = firstWorld;
  const first = Array.isArray(episodes) ? episodes[0] : undefined;
  if (judged === null && first !== undefined) {
    const consent = await gate.begin(request.userId);
    const world = consent.epoch === null ? null
      : await store.readWorld({ userId: request.userId, sessionId: first.session_id, episodeId: first.episode_id, consentEpoch: consent.epoch });
    if (world !== null) {
      const rows = await store.readTopicVectors(request.userId, world.topics.map((topic) => topic.threadId).slice(0, 200), vectorDeps.configuration).catch(() => null);
      judged = attachTopicVectors(world, rows ?? [], vectorDeps.configuration.dimensions);
    }
  }
  const pairs = judged === null ? [] : pairDiagnostics(judged);
  const topics = judged === null ? [] : topicDiagnostics(judged, STEWARDSHIP_SIGNAL_POLICY, loadStewardshipStabilityPolicy(process.env));
  return { episodes: Array.isArray(episodes) ? episodes.length : 0, runs: runs as StewardshipEvaluationResult['runs'], signals, proposals, acts, refused, decisions,
    pairs, topics, topicVectors, considerations };
}
