// S8A-03 Open Understanding (Product Owner decision 2026-10-24, CP2 amendment §10).
//
// The unified check of capture schema v3 (Cognitive Freedom directive, PO 2026-12-22: Luna understands, engineering
// enables and protects). The model reads the meaning and writes the knowledge; this file never tries to understand the
// language again, with word lists or with text matching. KNOWLEDGE AND EVIDENCE ARE TWO THINGS:
//   * the knowledge is the model's `statement`: what the Memory holds. Its faithfulness is the model's responsibility and
//     is measured by evaluation; no string rule here claims to prove it;
//   * the evidence is what the person communicated: the current message (the Memory's source turn), the `span` of it the
//     model points at, and the earlier turns and known Memories it lists in `from`.
// What is verified here is only what the data itself can prove (Knowledge Integrity directive, PO 2026-12-22):
//   * evidence: every cited source is one this capture's request really held (the person's own conversation and
//     Memories, read under their gates). The Memory's evidence is its source turn - the whole current message - and the
//     sources it cites; the `span` is the model's pointer into the message and decides nothing: knowledge is never
//     refused because a pointer is not character for character;
//   * ownership: the model must say whose it is and where it found that. UNCLEAR or INFERRED is never stored; someone
//     else's fact is stored only as that person's (OTHER). WHO the person is, is the model's reading: its name and
//     relation are kept as given, never matched against the words of the evidence. When the model gives none, the label
//     of the known Memory it cites is used; engineering never invents one. The user's own knowledge may mention other
//     people: that is not an ownership conflict;
//   * statement: what the model reads as STATED is kept, and what it reads as a WISH is kept as a wish (its wording, type
//     GOAL). QUESTION, HYPOTHETICAL, QUOTED and JOKE_OR_EXAGGERATION are the model's own word that an item is not knowledge
//     about this person: it is not kept;
//   * storage (0291): a statement of any length, any number of them, holding no secret and not an exact repeat.
//     A passing state needs no end and may be anyone's; it expires by
//     itself only when the person said when. Type and slot are the model's labels; a slot goes only with the person's own
//     knowledge that holds now or held before;
// Endings, corrections and what may not rest on a forgotten item are Reflect's own (reflection/reflection.validator.ts); this file is the
// check of ONE fact, a new one or a correction's.
// A fuller statement never loses to a fragment, a fragment is never kept in place of a refused statement, and no text
// containment decides anything: what belongs together is the model's representation.
import { randomUUID } from 'node:crypto';
import { memoryStatementTerms } from '../memory/memory-retrieval-terms';
import { containsObviousSecret } from '../memory/memory-write-evaluator.service';
import type { MemoryRecord } from '../memory/memory.types';
import {
  MAX_CAPTURE_ENTRIES,
  MAX_CAPTURE_KEYS,
  MAX_CAPTURE_STATED_DAYS,
  MAX_CAPTURE_STATEMENT_CHARS,
  MAX_PERSON_LABEL_CHARS,
  MAX_UNDERSTANDING_KEY_LENGTH,
  LEARNED_MEMORY_IMPORTANCE,
  UNDERSTANDING_FACT_TYPES,
  UNDERSTANDING_MODALITIES_V3,
  UNDERSTANDING_OWNER_BASES,
  UNDERSTANDING_OWNERS,
  UNDERSTANDING_POLARITIES,
  UNDERSTANDING_SLOTS,
  UNDERSTANDING_TEMPORALS,
  recentTurnHandle,
  type UnderstandingEvidenceSources,
  type UnderstandingFactProposalV3,
  type UnderstandingKnownItem,
  type UnderstandingRecentTurn,
  type UnderstandingRejectionV3,
  type VerifiedUnderstandingItemV3,
} from './personal-understanding.types';

function clean(value: string): string { return value.normalize('NFKC').trim().replace(/\s+/gu, ' '); }
function trimSpan(value: string): string { return clean(value).replace(/[.!؟?،,;:]+$/gu, '').trim(); }
function enumValue<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function boundedKeys(keys: unknown): string[] | undefined {
  if (!Array.isArray(keys) || keys.length > MAX_CAPTURE_KEYS) return undefined;
  if (keys.some((key) => typeof key !== 'string' || key.trim().length === 0 || [...key].length > MAX_UNDERSTANDING_KEY_LENGTH)) return undefined;
  return keys as string[];
}

function label(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const v = clean(value);
  // A label the store cannot hold (0173: 40 characters) is no label; the fact is not refused for it.
  return v.length === 0 || [...v].length > MAX_PERSON_LABEL_CHARS ? null : v;
}

/** The kept words: the statement, one terminal full stop. */
export function asSaid(span: string): string { return `${trimSpan(span).replace(/^انا(?=\s)/u, 'أنا')}.`; }

export interface SemanticContext {
  readonly message: string;
  readonly recentTurns: readonly UnderstandingRecentTurn[];
  readonly known: readonly UnderstandingKnownItem[];
  /** Live Memories for the duplicate screen. */
  readonly current: ReadonlyArray<Pick<MemoryRecord, 'type' | 'content'> & Partial<Pick<MemoryRecord, 'id' | 'subject'>>>;
  readonly now: Date;
}

type FactVerdictV3 = { readonly kept: VerifiedUnderstandingItemV3 } | { readonly rejected: UnderstandingRejectionV3 };

/**
 * The other sources a statement cites: each must be a turn or a known Memory THIS request held. Existence only: what the
 * statement takes from them is the model's reading. Undefined when a handle names nothing.
 */
function citedSources(from: readonly string[], context: SemanticContext): UnderstandingEvidenceSources | undefined {
  const turnIds: string[] = [];
  const memoryIds: string[] = [];
  for (const handle of new Set(from)) {
    const turn = context.recentTurns.findIndex((_turn, index) => recentTurnHandle(index) === handle);
    const known = context.known.find((item) => item.handle === handle);
    if (turn < 0 && !known) return undefined;
    if (known) memoryIds.push(known.memoryId);
    else { const id = context.recentTurns[turn].turnId; if (id) turnIds.push(id); }
  }
  return { turnIds, memoryIds };
}

/**
 * The label of the known Memory a fact about someone else cites, when the model itself named nobody: the item its
 * `evidence` names, otherwise the ONE person its cited known items are about. Never a guess: undefined when the cited
 * items name nobody or more than one person.
 */
function citedPerson(evidence: string | null, from: readonly string[], context: SemanticContext): Pick<UnderstandingKnownItem, 'personName' | 'personRelation'> | undefined {
  const labelled = (handle: string) => context.known.find((item) => item.handle === handle && item.subject === 'OTHER' && (item.personName !== null || item.personRelation !== null));
  const named = typeof evidence === 'string' ? labelled(evidence) : undefined;
  if (named) return named;
  const cited = from.map(labelled).filter((item): item is UnderstandingKnownItem => item !== undefined);
  const people = new Set(cited.map((item) => `${item.personName ?? ''}\n${item.personRelation ?? ''}`));
  return people.size === 1 ? cited[0] : undefined;
}

/** Verifies ONE v3 fact proposal. A correction's replacement may be a passing state; the command holds no expiry for it. */
export function verifyFactV3(proposal: UnderstandingFactProposalV3, context: SemanticContext, replacement = false): FactVerdictV3 {
  const p = proposal as Partial<Record<keyof UnderstandingFactProposalV3, unknown>>;
  const keys = boundedKeys(p.keys);
  let personName = label(p.personName);
  let personRelation = label(p.personRelation);
  if (typeof p.statement !== 'string' || !Array.isArray(p.from) || p.from.length > MAX_CAPTURE_ENTRIES || p.from.some((h) => typeof h !== 'string') ||
      typeof p.span !== 'string' || !enumValue(p.owner, UNDERSTANDING_OWNERS) || !enumValue(p.ownerBasis, UNDERSTANDING_OWNER_BASES) ||
      !(p.evidence === null || typeof p.evidence === 'string') || personName === undefined || personRelation === undefined ||
      !enumValue(p.polarity, UNDERSTANDING_POLARITIES) || !enumValue(p.modality, UNDERSTANDING_MODALITIES_V3) ||
      !enumValue(p.temporal, UNDERSTANDING_TEMPORALS) || !(p.type === null || enumValue(p.type, UNDERSTANDING_FACT_TYPES)) ||
      !(p.slot === null || enumValue(p.slot, UNDERSTANDING_SLOTS)) ||
      !(p.days === null || (typeof p.days === 'number' && Number.isInteger(p.days))) || !keys) {
    return { rejected: 'MALFORMED' };
  }
  if (p.modality !== 'STATED' && p.modality !== 'WISH') return { rejected: 'NOT_A_STATEMENT' };
  if (p.owner === 'UNCLEAR') return { rejected: 'UNCERTAIN_OWNER' };
  if (p.ownerBasis === 'INFERRED') return { rejected: 'OWNER_INFERRED' };

  // The knowledge, never a secret. Its wording, its length and its faithfulness are the model's: it is stored whole.
  const statement = trimSpan(p.statement);
  if (statement.length === 0 || [...statement].length > MAX_CAPTURE_STATEMENT_CHARS - 1) return { rejected: 'TOO_SHORT_OR_LONG' };
  if (containsObviousSecret(statement)) return { rejected: 'SENSITIVE_DATA' };

  // The evidence: the Memory's source turn (the current message) and every other source the statement cites, each one
  // this request really held. The span is the model's pointer into the message; nothing is refused for its wording.
  const sources = citedSources(p.from as string[], context);
  if (!sources) return { rejected: 'EVIDENCE_UNKNOWN' };

  // Ownership. The user's own knowledge may name other people; a person label belongs to someone else's fact only. Who
  // the person is, is the model's reading, kept as given. With no label from the model, the cited known Memory's is used;
  // with none to use the knowledge is kept as someone else's with no label - a missing label is not doubt about whose
  // it is, and no person is invented or associated here.
  if (p.owner === 'OTHER' && personName === null && personRelation === null) {
    const person = citedPerson(p.evidence as string | null, p.from as string[], context);
    personName = person?.personName ?? null;
    personRelation = person?.personRelation ?? null;
  }

  // Time is the model's statement. A passing state is kept as TEMPORARY, the person's or someone else's, dated by the day it
  // was said; it also expires by itself when the person said how long it lasts.
  const temporal = p.temporal;
  const days = typeof p.days === 'number' && p.days >= 1 && p.days <= MAX_CAPTURE_STATED_DAYS ? p.days : null;
  const type = p.modality === 'WISH' ? 'GOAL' : p.type ?? (temporal === 'TEMPORARY' ? 'TEMPORARY_STATE' : 'PERSONAL_FACT');

  const content = asSaid(statement);
  return {
    kept: {
      memoryId: randomUUID(),
      type,
      content,
      importance: LEARNED_MEMORY_IMPORTANCE,
      expiresAt: !replacement && temporal === 'TEMPORARY' && days !== null ? new Date(context.now.getTime() + days * 86_400_000).toISOString() : null,
      // Someone else's fact, a wish, a plan and a passing state carry no slot: none of them says how things stand.
      slot: p.owner === 'SELF' && p.modality === 'STATED' && temporal !== 'PLANNED' && temporal !== 'TEMPORARY' ? p.slot : null,
      temporal,
      subject: p.owner,
      personName: p.owner === 'OTHER' ? personName : null,
      personRelation: p.owner === 'OTHER' ? personRelation : null,
      terms: memoryStatementTerms(content, keys),
      ...(sources.turnIds.length + sources.memoryIds.length > 0 ? { sources } : {}),
    },
  };
}
