// SEMANTIC-ZOOM-RICHNESS-01 CP-1 (the Product Owner's R1 approval and CP-1 / CP-2 execution authorization, 2026-12-03;
// controlled amendment H-1 – H-8 and §4): the WORDS a Personal scene may carry beside its marks — a Reading's statement,
// the evidence that supports or challenges it, and the person's own words that grounded it.
//
// Pure and deterministic: authorised disclosure in, words out. No LLM, no classifier, no rewording: every word shown is the
// authority's own text, whole, or cut only at a clause boundary whose dropped clause qualifies nothing (§4: a qualifier,
// comparison, attribution, negation or uncertainty is never dropped). A Material is ANDEEL's summary of what was said and
// is never shown as a quote; only a committed USER moment's text is quoted.
//
// Which statements may be shown is decided by the authority, never here:
//  - the present (the Personal map, P-5 / H-6): the 0200 gate — a Reading's words only while `evidenceChange` is NONE;
//  - a Replay moment (P-1 / H-2): its reliance AT TC — words when relied on, or when the record is unavailable (then with
//    the records-unavailable qualification); a mark only when not relied on or when the person withdrew its support.

export type WordsLanguage = 'ar' | 'en';

/** The Copy Gate rows these words use (amendment H-8 / directive §4). */
export interface ReadingWordsCopy {
  readonly supportsIt: string;
  readonly challengesIt: string;
  readonly notYetClear: string;
  readonly fromYourWords: string;
  readonly noLongerCurrent: string;
  /** R3 WP4-B (0330): it was not wrong; its meaning now lives in a fuller one. */
  readonly inFullerOne: string;
  readonly recordsUnavailable: string;
  /** «سأل قنديل» / "ANDEEL asked": the SESSION Formal Question line (Copy Gate, 2026-12-04). */
  readonly andeelAsked: string;
}

export type ReadingWordsState = 'SHOWN' | 'SHOWN_RECORDS_UNAVAILABLE' | 'WITHHELD';

export interface ReadingWords {
  readonly state: ReadingWordsState;
  /** The authority's own statement, whole; null when withheld. */
  readonly statement: string | null;
  /** A line shown under the statement (records unavailable, or no longer current); null when none applies. */
  readonly qualifier: string | null;
}

export interface EvidenceWords {
  readonly materialId: string;
  readonly role: 'SUPPORTING' | 'CONTRADICTING';
  /** The role's word and ANDEEL's summary of the Material, never quoted («يدعمه · …»). */
  readonly text: string;
}

export interface SceneWords {
  /** By Reading id. */
  readonly readings: ReadonlyMap<string, ReadingWords>;
  /** By Reading id: its evidence at this position, supporting first, each in the authority's order. */
  readonly evidence: ReadonlyMap<string, readonly EvidenceWords[]>;
  /** By Reading id: the person's own words that grounded it («من كلامك: «…»»), quoted from a committed USER moment. */
  readonly groundings: ReadonlyMap<string, string>;
  /**
   * By Reading id: that something about it is not yet clear (an open Gap), «لم يتّضح بعد». Only the approved words: a Gap's
   * `informationNeeded` is ANDEEL's own planning text (the automatic sync writes it as fixed English diagnostics), never
   * addressed to the person (continuation round, HONOR c17).
   */
  readonly unclear: ReadonlyMap<string, string>;
  /**
   * By Reading id: the Formal Question ANDEEL asked about it IN THIS CONVERSATION («سأل قنديل: …», the question's own
   * text, whole) - a question that targets the Reading and whose appearance the Session rung records. Never generated.
   */
  readonly questions: ReadonlyMap<string, string>;
}

export const NO_SCENE_WORDS: SceneWords = Object.freeze({ readings: new Map(), evidence: new Map(), groundings: new Map(), unclear: new Map(), questions: new Map() });

/** The Reading fields the words read (the live V2 Reading and the Replay V4 Reading both carry them). */
export interface WordsReading {
  readonly id: string;
  readonly statement: string | null;
  readonly statusAtTc: string;
  readonly evidenceChange: string | null;
  readonly historicalEvidence?: { readonly relianceAtTc: string; readonly evidenceRecordAtTc: string; readonly presentRestriction: string };
  readonly subjectGroundings: readonly { readonly emergingFocusId: string; readonly groundedAtSp: number }[];
}
export interface WordsMaterial { readonly id: string; readonly content: string }
export interface WordsParticipation { readonly readingId: string; readonly materialId: string; readonly role: 'SUPPORTING' | 'CONTRADICTING' }
export interface WordsMoment { readonly sp: number; readonly sourceRole: 'USER' | 'ASSISTANT'; readonly committedText: string }
export interface WordsGap { readonly informationNeeded: string; readonly readingIds: readonly string[]; readonly statusAtTc: string }
export interface WordsQuestion { readonly gapId: string; readonly questionText: string; readonly targetReadingIds: readonly string[] }
export interface WordsQuestionAppearance { readonly gapId: string; readonly readingId: string; readonly appearedAtSp: number }
type Rung<T> = { readonly status: 'DISCLOSED'; readonly value: T } | { readonly status: string };

/** The rungs of one disclosure the words are taken from (a live HistoricalDisclosure or a Replay moment's analysis). */
export interface WordsDisclosure {
  /** A Replay moment's Session rung carries no moments (its messages are the Replay's own): no grounding words are drawn. */
  readonly session: Rung<{ readonly moments?: readonly WordsMoment[]; readonly questionAppearances?: readonly WordsQuestionAppearance[] }>;
  readonly analyticalObject: Rung<{ readonly readings: readonly WordsReading[]; readonly materials: readonly WordsMaterial[]; readonly gaps: readonly WordsGap[]; readonly questions?: readonly WordsQuestion[] }>;
  readonly sourceProvenance: Rung<{ readonly evidenceParticipations: readonly WordsParticipation[] }>;
}

const disclosed = <T>(rung: Rung<T>): T | null => (rung.status === 'DISCLOSED' ? (rung as { readonly value: T }).value : null);

/** A Reading status (0005) that no longer stands: «لم تعد قائمة». */
const NOT_CURRENT = new Set(['REJECTED', 'RETIRED']);

/** H-2 (Replay) and the 0200 gate (present): whether a Reading's words may be shown, and with which qualification. */
export function readingWordsOf(reading: WordsReading, copy: ReadingWordsCopy): ReadingWords {
  const stale = NOT_CURRENT.has(reading.statusAtTc) ? copy.noLongerCurrent : reading.statusAtTc === 'ABSORBED' ? copy.inFullerOne : null;
  const evidence = reading.historicalEvidence;
  if (evidence !== undefined) {
    const shown = (evidence.relianceAtTc === 'RELIED' || evidence.relianceAtTc === 'UNKNOWN') && evidence.presentRestriction === 'NONE';
    if (!shown || reading.statement === null) return { state: 'WITHHELD', statement: null, qualifier: null };
    if (evidence.relianceAtTc === 'UNKNOWN') return { state: 'SHOWN_RECORDS_UNAVAILABLE', statement: reading.statement, qualifier: copy.recordsUnavailable };
    return { state: 'SHOWN', statement: reading.statement, qualifier: stale };
  }
  if (reading.evidenceChange !== 'NONE' || reading.statement === null) return { state: 'WITHHELD', statement: null, qualifier: null };
  return { state: 'SHOWN', statement: reading.statement, qualifier: stale };
}

/** The words of one disclosure. Every family is read only where its own rung is disclosed. */
export function sceneWordsOf(disclosure: WordsDisclosure, copy: ReadingWordsCopy, language: WordsLanguage): SceneWords {
  const ao = disclosed(disclosure.analyticalObject);
  if (ao === null) return NO_SCENE_WORDS;
  const readings = new Map(ao.readings.map((reading) => [reading.id, readingWordsOf(reading, copy)] as const));
  const shown = (id: string) => readings.get(id)?.state !== 'WITHHELD';

  const evidence = new Map<string, EvidenceWords[]>();
  const sp = disclosed(disclosure.sourceProvenance);
  if (sp !== null) {
    const materials = new Map(ao.materials.map((material) => [material.id, material] as const));
    for (const role of ['SUPPORTING', 'CONTRADICTING'] as const) {
      for (const p of sp.evidenceParticipations) {
        const material = materials.get(p.materialId);
        // A Material the disclosure does not carry (the owner withdrew it, or it is not known at this position) is never named.
        if (p.role !== role || material === undefined || !readings.has(p.readingId) || !shown(p.readingId)) continue;
        const list = evidence.get(p.readingId) ?? [];
        if (list.some((e) => e.materialId === material.id && e.role === role)) continue;
        list.push({ materialId: material.id, role, text: `${role === 'SUPPORTING' ? copy.supportsIt : copy.challengesIt} · ${material.content}` });
        evidence.set(p.readingId, list);
      }
    }
  }

  const groundings = new Map<string, string>();
  const questions = new Map<string, string>();
  const session = disclosed(disclosure.session);
  if (session !== null) {
    for (const reading of ao.readings) {
      if (!shown(reading.id) || reading.subjectGroundings.length === 0) continue;
      const at = reading.subjectGroundings[0].groundedAtSp;
      const moment = (session.moments ?? []).find((m) => m.sp === at && m.sourceRole === 'USER');
      if (moment !== undefined && moment.committedText.trim().length > 0) groundings.set(reading.id, `${copy.fromYourWords}: ${quoteOf(moment.committedText.trim(), language)}`);
    }
    // The Formal Question ANDEEL asked about a Reading in this conversation: its first recorded appearance (by position) whose
    // question targets that Reading. A withheld Reading carries none (R-5); a question never asked here is never shown.
    const asked = [...(session.questionAppearances ?? [])].sort((a, b) => a.appearedAtSp - b.appearedAtSp);
    for (const appearance of asked) {
      if (questions.has(appearance.readingId) || !readings.has(appearance.readingId) || !shown(appearance.readingId)) continue;
      const question = (ao.questions ?? []).find((q) => q.gapId === appearance.gapId && q.targetReadingIds.includes(appearance.readingId));
      if (question !== undefined && question.questionText.trim().length > 0) questions.set(appearance.readingId, `${copy.andeelAsked}: ${question.questionText.trim()}`);
    }
  }

  const unclear = new Map<string, string>();
  for (const gap of ao.gaps) {
    if (gap.statusAtTc !== 'OPEN') continue;
    for (const id of gap.readingIds) if (readings.has(id) && shown(id) && !unclear.has(id)) unclear.set(id, copy.notYetClear);
  }
  return { readings, evidence, groundings, unclear, questions };
}

/** The person's own words, quoted in the language's own marks. Only a committed USER moment is ever quoted. */
export const quoteOf = (text: string, language: WordsLanguage): string => (language === 'ar' ? `«${text}»` : `“${text}”`);

// ── faithful shortening (§4) ─────────────────────────────────────────────────────────────────────────────────────────

/** Words that may qualify what is kept: hedge, negation, contrast, condition, scope, time, comparison, attribution. */
const QUALIFIERS: Readonly<Record<WordsLanguage, ReadonlySet<string>>> = {
  ar: new Set(['لا', 'لم', 'ليس', 'لن', 'ما', 'غير', 'ربما', 'ربّما', 'قد', 'يبدو', 'لكن', 'لكنّ', 'بل', 'مؤكد', 'إذا', 'إن', 'لو', 'عندما', 'حين', 'لما',
    'فقط', 'إلا', 'أحيانًا', 'أحيانا', 'دائمًا', 'دائما', 'أبدًا', 'أبدا', 'بعد', 'قبل', 'حتى', 'قلت', 'قال', 'قالت', 'حسب', 'أكثر', 'أقل', 'مثل', 'كما', 'بينما', 'رغم']),
  en: new Set(['not', 'no', 'never', 'may', 'might', 'seems', 'seem', 'perhaps', 'but', 'certain', 'uncertain', "doesn't", "don't", "isn't", "wasn't", 'does',
    'if', 'unless', 'when', 'only', 'except', 'sometimes', 'always', 'yet', 'after', 'before', 'until', 'said', 'says', 'according', 'though', 'although',
    'more', 'less', 'than', 'like', 'while', 'whereas', 'despite', 'probably', 'possibly', 'maybe']),
};
const bareOf = (word: string, language: WordsLanguage): string => {
  const x = word.toLowerCase().replace(/[.,،؛;:!?؟«»“”"()]/gu, '');
  // An Arabic conjunction prefix (و / ف) does not hide a qualifier: «ولكن», «فلا».
  return language === 'ar' && x.length > 2 && (x.startsWith('و') || x.startsWith('ف')) && QUALIFIERS.ar.has(x.slice(1)) ? x.slice(1) : x;
};

export type FaithfulKind = 'WHOLE' | 'EXCERPT' | 'NONE';
export interface FaithfulText { readonly text: string; readonly kind: FaithfulKind }

/**
 * A statement within `maxChars`: WHOLE; or an EXCERPT cut at a clause boundary whose dropped clauses carry no qualifier
 * (marked by an ellipsis); otherwise NONE — no label at all (the mark stays, and the whole statement is one tap away).
 * Never a family word in place of meaning, never a cut mid-clause.
 */
export function faithfulText(text: string, language: WordsLanguage, maxChars: number): FaithfulText {
  const whole = text.trim();
  if (whole.length <= maxChars) return { text: whole, kind: 'WHOLE' };
  const cuts = [...whole.matchAll(/[،,؛;]\s+/gu)].map((m) => m.index ?? 0).reverse();
  for (const at of cuts) {
    const kept = whole.slice(0, at).trim();
    const dropped = whole.slice(at + 1).split(/\s+/u).map((w) => bareOf(w, language));
    if (dropped.some((w) => QUALIFIERS[language].has(w))) continue;
    if (kept.length + 1 <= maxChars && kept.length > 0) return { text: `${kept}…`, kind: 'EXCERPT' };
  }
  return { text: '', kind: 'NONE' };
}
