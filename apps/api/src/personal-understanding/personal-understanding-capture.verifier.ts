// The backfill index of Memories already kept: the model's reading of when each holds, its slot and its keys, checked for shape
// only. It names no word and drops no Memory: one the model said nothing usable about is indexed under its own words.
// (The first version's word rules, which decided from closed lists what a person could be understood to have said, are
// retired: ISR-01 Stage 5. What a message may change is `personal-understanding-semantic.verifier.ts`.)
import { memoryStatementTerms } from '../memory/memory-retrieval-terms';
import type { MemoryType } from '../memory/memory.types';
import {
  MAX_CAPTURE_KEYS,
  MAX_UNDERSTANDING_KEY_LENGTH,
  UNDERSTANDING_SLOTS,
  UNDERSTANDING_TEMPORALS,
  type UnderstandingMemoryProposal,
  type UnderstandingSlot,
  type UnderstandingTemporal,
  type VerifiedUnderstandingIndex,
} from './personal-understanding.types';

function enumValue<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function boundedKeys(keys: unknown, max: number): string[] | undefined {
  if (!Array.isArray(keys) || keys.length > max) return undefined;
  if (keys.some((key) => typeof key !== 'string' || key.trim().length === 0 || [...key].length > MAX_UNDERSTANDING_KEY_LENGTH)) return undefined;
  return keys as string[];
}

export function verifyMemoryProposals(
  proposals: readonly UnderstandingMemoryProposal[],
  memories: ReadonlyArray<{ readonly handle: string; readonly memoryId: string; readonly type: MemoryType; readonly content: string }>,
): VerifiedUnderstandingIndex[] {
  const byHandle = new Map<string, UnderstandingMemoryProposal>();
  for (const proposal of proposals) {
    const p = proposal as Partial<Record<keyof UnderstandingMemoryProposal, unknown>>;
    if (typeof p.handle !== 'string' || byHandle.has(p.handle) || !boundedKeys(p.keys, MAX_CAPTURE_KEYS) || !enumValue(p.temporal, UNDERSTANDING_TEMPORALS) ||
        !(p.slot === null || enumValue(p.slot, UNDERSTANDING_SLOTS))) continue;
    byHandle.set(p.handle, proposal);
  }
  return memories.map((memory) => {
    const proposal = byHandle.get(memory.handle);
    // The model's own reading of the time decides, not a past-tense word (PO 2026-12-22, §7D) and not the stored type, which
    // only stands in when the model gave none.
    const temporal: UnderstandingTemporal = proposal?.temporal ?? (memory.type === 'TEMPORARY_STATE' ? 'TEMPORARY' : 'CURRENT');
    // PLANNED and TEMPORARY hold no single-valued slot (0171): what is not settled yet never contradicts what is.
    let slot: UnderstandingSlot | null = proposal?.slot ?? null;
    if (temporal === 'PLANNED' || temporal === 'TEMPORARY') slot = null;
    return { memoryId: memory.memoryId, slot, temporal, terms: memoryStatementTerms(memory.content, proposal?.keys ?? []) };
  });
}
