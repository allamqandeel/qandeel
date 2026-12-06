import { HYPOTHESIS_READING_DOORS, type HypothesisReadingContextRow, type HypothesisReadingDoor } from './hypothesis.types';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214; the Product Owner's hybrid-retrieval directive, 2026-12-04) - the ONE
// place the doors of the reply-context read are combined. The database selects each door and ranks within it (recent,
// topic continuity, evidence terms, the Reading's own terms, meaning); this module only fuses those ranks, by reciprocal
// rank fusion (Cormack, Clarke and Buettcher, SIGIR 2009): a Reading's score is the sum, over the doors it came through,
// of 1 / (k + its rank in that door), with the method's published constant k = 60 - a property of the method, not a value
// tuned on QANDEEL's data. There are no door weights, no reserved share for any door, no similarity value (the database
// never returns one) and no model judgement. Ties keep the database's order. The reasoning context then applies its own
// unchanged priorities (the discussed item, then contested items, then this order) and its token budget (0215: the
// related door - Option R, one hop - is a sixth door like the others).

export const READING_FUSION_K = 60;

/** Each door's rank column, in the order of HYPOTHESIS_READING_DOORS. */
export const READING_RANK_COLUMNS = ['recent_rank', 'topic_rank', 'evidence_terms_rank', 'reading_terms_rank', 'meaning_rank', 'related_rank'] as const satisfies ReadonlyArray<keyof HypothesisReadingContextRow>;

const fusionScore = (row: HypothesisReadingContextRow): number =>
  READING_RANK_COLUMNS.reduce((sum, column) => (row[column] === null ? sum : sum + 1 / (READING_FUSION_K + (row[column] as number))), 0);

/**
 * TASK 6 product-outcome correction (stream C): the meaning door takes part in the fusion with what it OFFERS (0227 / C-18:
 * the person's own evidence head for this turn, else the nearest alone), never with what it merely CONSIDERED. A considered
 * Reading that another door brought keeps its meaning rank, margin and offered flag on the row (the diagnostics and the
 * saturation report read them), but carries no meaning rank into the fusion: below the person's own bar, a meaning rank is
 * not evidence of relevance (record §19.4: offered 0.759 gold against 0.0145 below the bar, a chance level of about 0.008),
 * and counting it as a second door ranked the turn's evidence head below lexical rows it had not found - the turn's best
 * placed gold Reading sank in 21 of 118 calibration turns and rose in 4 (from 2nd to 25th of 26 in one), while the visible set
 * did not change (LOCAL REAL, the real service and assembly over the calibration corpus).
 * One criterion now decides both what the door offers and what it corroborates.
 */
const fusionRanks = <T extends HypothesisReadingContextRow>(row: T): T => (row.meaning_offered === false ? { ...row, meaning_rank: null } : row);

/** The rows in fused order; ties keep the database's order. */
export function fusedOrder<T extends HypothesisReadingContextRow>(rows: readonly T[]): T[] {
  return rows.map((row, at) => ({ row, at, score: fusionScore(fusionRanks(row)) })).sort((x, y) => (y.score - x.score) || (x.at - y.at)).map(({ row }) => row);
}

/** Every door a row came through. */
export function readingDoorsOf(row: HypothesisReadingContextRow): HypothesisReadingDoor[] {
  return HYPOTHESIS_READING_DOORS.filter((_, i) => row[READING_RANK_COLUMNS[i]] !== null);
}
