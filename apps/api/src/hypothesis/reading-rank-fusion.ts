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

/** The rows in fused order; ties keep the database's order. */
export function fusedOrder<T extends HypothesisReadingContextRow>(rows: readonly T[]): T[] {
  return rows.map((row, at) => ({ row, at, score: fusionScore(row) })).sort((x, y) => (y.score - x.score) || (x.at - y.at)).map(({ row }) => row);
}

/** Every door a row came through. */
export function readingDoorsOf(row: HypothesisReadingContextRow): HypothesisReadingDoor[] {
  return HYPOTHESIS_READING_DOORS.filter((_, i) => row[READING_RANK_COLUMNS[i]] !== null);
}
