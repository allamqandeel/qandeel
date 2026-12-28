import { AsyncLocalStorage } from 'node:async_hooks';
import type { AiProcessingPath } from './ai-usage.types';

// AI-COST-01 - the request-scoped answer to "whose work is this provider call?".
//
// A provider adapter knows its provider and model; it does not know whose turn it is spending on, and the frozen
// adapters must not learn. So the two production entries that start provider work open ONE attribution scope with the
// account they already authenticated or authorized:
//
//   * `ConversationService.createTurn` - the reader's own authenticated request (reply + semantic establishment);
//   * the post-response dispatcher - an execution whose owner the canonical authority has just verified.
//
// The scope carries internal identifiers only. The accounting boundary refuses a provider call that has no scope at
// all (an unattributed production call would be untracked spend), so a new entry point cannot silently bypass the
// ledger: it must open a scope, and a static contract names every place that does.

export interface AiUsageAttribution {
  readonly userId: string;
  /** Canonical correlation, when the entry already holds it; the request correlation fills a gap at call time. */
  readonly sessionId?: string;
  readonly sourceTurnId?: string;
  readonly processingPath?: AiProcessingPath;
  /**
   * S8A-04 CP2 (migration 0175): Shared World work is correlated by its World and the HUMAN_TEXT message that caused it,
   * both or neither, and never together with a Personal session or turn. The begin command verifies the payer wrote it.
   */
  readonly sourceWorldId?: string;
  readonly sourceSharedMaterialId?: string;
  /**
   * Protection & Memory Control (0317): the person's permission number (consent_heads.epoch) BEFORE the first read of what the
   * request carries, for work that no one message began. A scope of a message needs none: the message carries its own stamp.
   */
  readonly knowledgeEpoch?: number;
}

/**
 * What the requests of one scope rest on. `epoch` null: the stamp of the scope's message. Once a request, or its answer, was refused
 * because the permission changed, `changed` stays true until the work has read everything again (`renewKnowledge`).
 */
interface KnowledgeStanding { epoch: number | null; latest: number | null; changed: boolean }
const standings = new AsyncLocalStorage<KnowledgeStanding>();

const attributions = new AsyncLocalStorage<AiUsageAttribution>();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * Runs `work` with the account its provider calls are charged to. An attribution that is not made of internal UUIDs
 * opens NO scope: the work itself runs unchanged, and any provider attempt inside it is refused by the accounting
 * boundary before it starts (fail-closed, never an unattributed or mis-attributed call).
 */
export function runWithAiUsageAttribution<T>(attribution: AiUsageAttribution, work: () => T): T {
  const shared = [attribution.sourceWorldId, attribution.sourceSharedMaterialId];
  const valid = UUID.test(attribution.userId)
    && [attribution.sessionId, attribution.sourceTurnId, ...shared].every((value) => value === undefined || UUID.test(value))
    && (shared[0] === undefined) === (shared[1] === undefined)
    && (shared[0] === undefined || (attribution.sessionId === undefined && attribution.sourceTurnId === undefined));
  if (!valid) return attributions.exit(() => standings.exit(work));
  // A narrower scope of the same person's work rests on what the wider one read, unless it says otherwise.
  const outer = attributions.getStore()?.userId === attribution.userId && attribution.knowledgeEpoch === undefined ? standings.getStore() : undefined;
  return standings.run(outer ?? { epoch: attribution.knowledgeEpoch ?? null, latest: null, changed: false },
    () => attributions.run(Object.freeze({ ...attribution }), work));
}

/** Narrows the open scope to one processing path (the Model Router knows FAST / DEEP per request). */
export function runWithAiUsageProcessingPath<T>(processingPath: AiProcessingPath, work: () => T): T {
  const current = attributions.getStore();
  if (!current) return work();
  return attributions.run(Object.freeze({ ...current, processingPath }), work);
}

export function currentAiUsageAttribution(): AiUsageAttribution | undefined {
  return attributions.getStore();
}

/** The permission number the open scope's material was read under (null: its message's own stamp). */
export function currentKnowledgeEpoch(): number | null {
  return standings.getStore()?.epoch ?? null;
}

/** The person withdrew, deleted or forgot something since the open scope read what it holds: nothing of it may be sent, kept or used. */
export function markKnowledgeChanged(latest: number | null): void {
  const standing = standings.getStore();
  if (standing) { standing.changed = true; standing.latest = latest; }
}

export function knowledgeChanged(): boolean {
  return standings.getStore()?.changed === true;
}

/** Asked BEFORE everything is read again: what is read from here on is read under the number the refusal gave. False: nothing changed, or it is not known what to read under. */
export function renewKnowledge(): boolean {
  const standing = standings.getStore();
  if (!standing?.changed || standing.latest === null) return false;
  standing.epoch = standing.latest;
  standing.changed = false;
  return true;
}
