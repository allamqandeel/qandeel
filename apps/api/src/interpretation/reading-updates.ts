// ISR-01 ARC 2 / Stage 5, Step 2 - what a reading changes in the stored knowledge (0298 server_apply_read_updates_v1).
//
// ANDEEL decides that a fact was put right, or is over; this file only resolves refs to what the request really showed and
// holds the protections the capture holds: the person's own unit says it; no secret is written. Words
// heard uncertainly were told to Luna, who weighed them (0302).
import { randomUUID } from 'node:crypto';
import { memoryStatementTerms } from '../memory/memory-retrieval-terms';
import { containsObviousSecret, normalizeMemoryContent } from '../memory/memory-write-evaluator.service';
import { asSaid } from '../personal-understanding/personal-understanding-semantic.verifier';
import { MAX_CAPTURE_STATEMENT_CHARS } from '../personal-understanding/personal-understanding.types';
import type { InterpretationRequest } from './interpretation.types';
import { READING_TEMPORALS, type ReadingProposal } from './reading';

export interface ReadUpdates {
  readonly corrected: readonly { readonly memoryId: string; readonly newId: string; readonly statement: string; readonly temporal: string;
    /** 0303: a fact that was over is so again now; otherwise a corrected fact that was over stays over. */
    readonly holdsAgain?: true; readonly terms: readonly string[]; readonly alsoIds: readonly string[] }[];
  readonly ended: readonly string[];
}

export function readUpdates(proposal: ReadingProposal, request: InterpretationRequest): ReadUpdates {
  const corrected = new Map<string, { memoryId: string; newId: string; statement: string; temporal: string; holdsAgain?: true; terms: string[]; alsoIds: string[] }>();
  const ended: string[] = [];
  const seen = new Set<string>();
  for (const update of Array.isArray(proposal.knownUpdates) ? proposal.knownUpdates : []) {
    const memory = (request.earlier ?? []).find((item) => item.kind === 'MEMORY' && item.ref === update?.item);
    const unit = request.units.find((candidate) => candidate.ref === update?.unit);
    if (memory === undefined || unit === undefined || unit.speaker !== 'USER' || seen.has(memory.itemId)) continue;
    if (update.change === 'ENDED') { seen.add(memory.itemId); ended.push(memory.itemId); continue; }
    if (update.change !== 'CORRECTED' || typeof update.statement !== 'string') continue;
    const statement = asSaid(update.statement);
    const key = normalizeMemoryContent(statement);
    if (statement.length < 2 || [...statement].length > MAX_CAPTURE_STATEMENT_CHARS || containsObviousSecret(statement) || key === normalizeMemoryContent(memory.text)) continue;
    seen.add(memory.itemId);
    const same = corrected.get(key);
    // Of several records one of which was not over, or that hold again, the right one is not over either.
    if (same !== undefined) { same.alsoIds.push(memory.itemId); if (memory.ended !== true || update.holdsAgain === true) same.holdsAgain = true; continue; }
    corrected.set(key, { memoryId: memory.itemId, newId: randomUUID(), statement, terms: memoryStatementTerms(statement, []), alsoIds: [], ...(update.holdsAgain === true ? { holdsAgain: true as const } : {}),
      temporal: update.temporal !== null && READING_TEMPORALS.includes(update.temporal) ? update.temporal : 'CURRENT' });
  }
  return { corrected: [...corrected.values()], ended };
}

export const changesNothing = (updates: ReadUpdates): boolean => updates.corrected.length === 0 && updates.ended.length === 0;
