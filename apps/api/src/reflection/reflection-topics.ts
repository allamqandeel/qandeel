// ISR-01 ARC 2 / Stage 5 (contract section 3) - the topic changes of a finished reflection, offered to the writers topics have.
//
// Nothing is decided here and no provider is asked: the changes Luna proposed pass, one by one, through the consolidation's own
// validator, provenance and writers, and through the stewardship's validator, stability rules and act writer. A refused change costs
// only itself. Joining and splitting need the world of a conversation that has paused (the stewardship's own reading of it), so
// while there is none they are kept for later.
import type { CognitionWorkPermit } from '../cognition/cognition.types';
import type { FocusTopicRelationKind } from '../conversational-focus/conversational-focus.types';
import { buildConsolidationRequest } from '../interpretation/consolidation/brain-consolidation.provider';
import { ConsolidationWorker } from '../interpretation/consolidation/consolidation.worker';
import type { ConsolidationStore } from '../interpretation/consolidation/consolidation.repository';
import type { ConsolidationProposal, ConsolidationRequest, ConsolidationScope } from '../interpretation/consolidation/consolidation.types';
import { buildStewardshipRequest } from '../interpretation/stewardship/brain-stewardship.provider';
import { buildStewardshipAct } from '../interpretation/stewardship/stewardship-act-binding';
import { DEFAULT_STEWARDSHIP_STABILITY, stabilityVerdict } from '../interpretation/stewardship/stewardship-stability';
import type { StewardshipRepository } from '../interpretation/stewardship/stewardship.repository';
import type { StewardshipSignal } from '../interpretation/stewardship/stewardship.types';
import { validateStewardship } from '../interpretation/stewardship/stewardship-validator';
import { REFLECTION_PROMPT_VERSION, reflectionUnits } from './reflection.request';
import type { TopicProposal } from './reflection.validator';

export interface TopicWork { readonly reflectionId: string; readonly userId: string; readonly sessionId: string; readonly epoch: number; readonly proposal: TopicProposal; readonly units: unknown; readonly topics: unknown }
export interface TopicDeps {
  readonly store: ConsolidationStore;
  readonly stewardship: Pick<StewardshipRepository, 'readWorld' | 'recordAct'>;
  readonly gate: { begin(userId: string): Promise<CognitionWorkPermit> };
  /** The person's newest conversation episode that has ended in this conversation, or null while it goes on. */
  readonly endedEpisode: (userId: string, sessionId: string) => Promise<string | null>;
  readonly brain: { readonly providerName: string; readonly providerModel: string; readonly reasoningEffort: string };
}
export interface TopicOutcome { readonly applied: number; readonly refused: readonly string[]; readonly later: TopicProposal | null }

const NOTHING = { topics: [], reattributions: [], openMatters: [] } as const;
const ALWAYS = { acquire: async () => ({ release: async () => undefined }) as never };
const text = (value: unknown): string | null => (typeof value === 'string' && value.length > 0 ? value : null);

export async function applyTopicProposal(deps: TopicDeps, work: TopicWork): Promise<TopicOutcome> {
  const { proposal } = work;
  const refused: string[] = [];
  let applied = 0;
  if (proposal.topics.length + proposal.reattributions.length + proposal.openMatters.length > 0) {
    const topics = (Array.isArray(work.topics) ? work.topics as Record<string, unknown>[] : []).flatMap((topic) => { const threadId = text(topic.threadId);
      return threadId === null ? [] : [{ threadId, name: text(topic.name), gist: text(topic.gist), headRevisionId: text(topic.headRevisionId) }]; });
    const scope: ConsolidationScope = { scopeKind: 'EPISODE', topic: null, related: [], live: null, reconciliation: null, others: topics,
      units: reflectionUnits(work.units, 'U').filter((unit) => !unit.withheld)
        .map((unit) => ({ cuId: unit.cuId, speaker: unit.speaker, text: unit.text, sessionId: work.sessionId, threadId: unit.threadId, turnId: unit.turnId, hearingDoubtful: unit.hearingDoubtful })) };
    // The consolidation's own worker, over this scope and this answer: every check, write and order is its own.
    let offered = false;
    const store: ConsolidationStore = Object.assign(Object.create(deps.store) as ConsolidationStore, {
      claim: async () => { if (offered) return null; offered = true;
        return { workId: work.reflectionId, userId: work.userId, sessionId: work.sessionId, scopeKind: 'EPISODE', scopeId: work.reflectionId, trigger: 'EPISODE_BOUNDARY', signals: [], attempts: 1, consentEpoch: work.epoch, mode: 'ACTIVE' }; },
      readScope: async () => scope,
      settle: async (_work: unknown, _token: unknown, outcome: string) => outcome,
    });
    const result = await new ConsolidationWorker({ store, gate: deps.gate, permits: ALWAYS as never, createBinding: () => ({ ...deps.brain, promptVersion: REFLECTION_PROMPT_VERSION,
      provider: { consolidate: async (request: ConsolidationRequest) => asConsolidation(proposal, request) } }) }).processOne();
    applied += result?.applied ?? 0;
    refused.push(...(result?.refused ?? []));
    if (result?.settled === 'RETRY') return { applied, refused, later: proposal };
    if (result === null || result.settled !== 'DONE') return { applied, refused: [...refused, 'TOPICS_NOT_JUDGED'], later: null };
  }
  if (proposal.acts.length === 0) return { applied, refused, later: null };
  const episodeId = await deps.endedEpisode(work.userId, work.sessionId);
  const trigger = episodeId === null ? null : { userId: work.userId, sessionId: work.sessionId, episodeId, consentEpoch: work.epoch };
  let decided = 0;
  for (let at = 0; at < proposal.acts.length; at += 1) {
    // The world as it stands now: the changes above and each act before this one have moved it.
    const world = trigger === null ? null : await deps.stewardship.readWorld(trigger);
    if (world === null || trigger === null) return { applied, refused, later: { ...NOTHING, acts: proposal.acts.slice(at) } };
    const act = proposal.acts[at];
    const signal: StewardshipSignal | null = act.act === 'JOIN' && act.other !== null ? { kind: 'LIKELY_DUPLICATE', threadIds: [act.thread, act.other], cuIds: [] }
      : act.act === 'SPLIT' ? { kind: 'TWO_MATTERS', threadIds: [act.thread], cuIds: act.cus } : null;
    if (signal === null) { refused.push('KIND_UNKNOWN'); continue; }
    const request = buildStewardshipRequest(world, signal);
    const topicRef = new Map(request.topics.map((topic) => [topic.threadId, topic.ref]));
    const unitRef = new Map(request.units.map((unit) => [unit.cuId, unit.ref]));
    const validated = validateStewardship({ judgement: null, act: { kind: act.act === 'JOIN' ? 'MERGE' : 'SPLIT', topic: topicRef.get(act.thread) ?? null, otherTopic: act.other === null ? null : topicRef.get(act.other) ?? null,
      units: act.cus.map((cu) => unitRef.get(cu) ?? cu), moves: [], relation: null, name: act.name, statement: act.gist, evidence: act.evidence.flatMap((entry) => { const unit = unitRef.get(entry.cu); return unit === undefined ? [] : [{ unit, owner: entry.owner }]; }) } },
    request, signal, world, DEFAULT_STEWARDSHIP_STABILITY);
    if (validated.outcome !== 'ACT') { refused.push(validated.outcome === 'REFUSED' ? validated.code : 'ACT_UNUSABLE'); continue; }
    const verdict = stabilityVerdict(world, validated.proposal, DEFAULT_STEWARDSHIP_STABILITY, decided);
    if (verdict !== null) { refused.push(verdict); continue; }
    const written = await deps.stewardship.recordAct(work.userId, buildStewardshipAct({ proposal: validated.proposal, signal: signal.kind, heads: new Map(world.topics.map((topic) => [topic.threadId, topic.headRevisionId])),
      provenance: { promptVersion: REFLECTION_PROMPT_VERSION, model: deps.brain.providerModel, reasoningEffort: deps.brain.reasoningEffort }, episodeId: trigger.episodeId, episodeActBound: DEFAULT_STEWARDSHIP_STABILITY.maxActsPerEpisode }));
    if (written.outcome === 'APPLIED') { applied += 1; decided += 1; } else refused.push(written.reasonCode ?? written.outcome);
  }
  return { applied, refused, later: null };
}

/** The proposal in this request's own refs; an identity the scope no longer holds has none and its entry is refused by the validator. */
function asConsolidation(proposal: TopicProposal, request: ReturnType<typeof buildConsolidationRequest>): ConsolidationProposal {
  const topic = new Map(request.topics.map((entry) => [entry.threadId, entry.ref]));
  const unit = new Map(request.units.map((entry) => [entry.cuId, entry.ref]));
  const evidence = (entries: TopicProposal['topics'][number]['evidence']) => entries.flatMap((entry) => { const ref = unit.get(entry.cu); return ref === undefined ? [] : [{ unit: ref, owner: entry.owner as never }]; });
  return {
    verdict: null,
    topics: proposal.topics.map((entry) => ({ topic: topic.get(entry.thread) ?? '', name: entry.name, gist: entry.gist, evidence: evidence(entry.evidence),
      relations: entry.relations.flatMap((relation) => { const ref = topic.get(relation.thread); return ref === undefined ? [] : [{ topic: ref, relation: relation.relation as FocusTopicRelationKind }]; }) })),
    reattributions: proposal.reattributions.map((entry) => ({ unit: unit.get(entry.cu) ?? '', to: entry.to === null ? 'NONE' : topic.get(entry.to) ?? '', evidence: evidence(entry.evidence) })),
    openMatters: proposal.openMatters.map((entry) => ({ establish: entry.establish, name: entry.name, gist: entry.gist, evidence: evidence(entry.evidence) })),
  };
}
