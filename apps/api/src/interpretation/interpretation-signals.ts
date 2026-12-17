// ISR-01 Stage 2 (WP2.2, FIX-01 step 2) - the deterministic trigger that turns signals into scoped work.
//
// FIX-01: "A deterministic trigger turns signals into work. If a signal is present, an incremental consolidation is
// enqueued for the affected scope only [...]. If no signal is present, nothing runs."
//
// The signals are outputs of the interpretation that already ran - not a new judge. This file only groups them by the
// topic they concern. It decides no meaning and has no threshold. Pure.

import { KNOWLEDGE_SIGNALS, type KnowledgeSignal } from './interpretation.types';
import type { ValidatedInterpretation, ValidatedSignalSubject } from './interpretation-validator';

export interface ConsolidationTrigger {
  readonly scopeKind: 'TOPIC';
  /** The Thread id of the affected topic. */
  readonly scopeId: string;
  /** The signals that concern it, each once, in the frozen vocabulary order. */
  readonly signals: readonly KnowledgeSignal[];
}

export interface OwedItemTrigger {
  readonly scopeKind: 'ITEM';
  /** The analysed source turn whose understanding is owed (CA-07). */
  readonly scopeId: string;
  readonly signals: readonly [];
}

/**
 * One trigger per affected topic. `threadOfSubject` answers the Thread a signal's subject is, AFTER the commit (a new
 * subject that was established, a strand that was bound), or null when it is no topic: a signal about no topic has no
 * scope here and enqueues nothing. A signal that names no subject concerns the subject of its own unit.
 */
export function consolidationTriggers(
  validated: ValidatedInterpretation,
  threadOfSubject: (subject: ValidatedSignalSubject) => string | null,
): ConsolidationTrigger[] {
  if (validated.outcome !== 'VALID') return [];
  const subjectOfUnit = new Map<string, ValidatedSignalSubject>();
  for (const reading of validated.units) {
    const subject = reading.subject;
    if (subject.kind === 'TOPIC') subjectOfUnit.set(reading.cuId, { kind: 'TOPIC', threadId: subject.threadId });
    else if (subject.kind === 'NEW') subjectOfUnit.set(reading.cuId, { kind: 'NEW', subjectRef: subject.subjectRef });
    else if (subject.kind === 'STRAND') {
      subjectOfUnit.set(reading.cuId, subject.topicThreadId !== null
        ? { kind: 'TOPIC', threadId: subject.topicThreadId }
        : { kind: 'STRAND', focusCandidateId: subject.focusCandidateId });
    }
  }
  const byThread = new Map<string, Set<KnowledgeSignal>>();
  for (const signal of validated.signals) {
    const subject = signal.subject ?? subjectOfUnit.get(signal.cuId) ?? null;
    const threadId = subject === null ? null : subject.kind === 'TOPIC' ? subject.threadId : threadOfSubject(subject);
    if (threadId === null) continue;
    byThread.set(threadId, (byThread.get(threadId) ?? new Set<KnowledgeSignal>()).add(signal.kind));
  }
  return [...byThread.entries()]
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([scopeId, kinds]) => ({ scopeKind: 'TOPIC' as const, scopeId, signals: KNOWLEDGE_SIGNALS.filter((kind) => kinds.has(kind)) }));
}

/** The trigger of an owed outcome: the item itself is taken up by the next consolidation (CA-07). */
export function owedItemTrigger(sourceTurnId: string): OwedItemTrigger {
  return { scopeKind: 'ITEM', scopeId: sourceTurnId, signals: [] };
}
