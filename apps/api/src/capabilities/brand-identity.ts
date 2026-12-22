/**
 * ANDEEL — OFFICIAL BRAND IDENTITY MIGRATION-01 (Product Owner decision, 19 December 2026): the ONE canonical source, on
 * the API, of the name the assistant and the product carry. Every model-facing identity line is built from these
 * constants (andeel-self-knowledge.ts, world-identity.ts); nothing rewrites a reply's text after generation.
 *
 * The former name stays recognised, never introduced: people who still say «قنديل» / "Qandeel" are understood, and
 * internal data labels that still read QANDEEL (the producer / speaker / role tokens the database and the model inputs
 * carry, preserved as technical identifiers — docs/brand/ANDEEL_TECHNICAL_IDENTIFIER_DECISION_REGISTER_v1.md) mean the
 * assistant itself. Record: docs/brand/ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md.
 */
export const BRAND_NAME_EN = 'ANDEEL';
export const BRAND_NAME_AR = 'أنديل';
/**
 * The common informal Egyptian spelling of the official Arabic name, without the hamza (PO, 2026-12-22): the SAME name and
 * the same assistant, understood and never corrected. It is never used to introduce the assistant.
 */
export const BRAND_NAME_AR_INFORMAL = 'انديل';

/** The former identity, kept ONLY so it is recognised (never to introduce the assistant). */
export const FORMER_BRAND_NAME_EN = 'QANDEEL';
export const FORMER_BRAND_NAME_AR = 'قنديل';

/**
 * The brand rule of a BRAND-ONLY consent or disclosure version (decision D-1; record §4): «قنديل» → «أنديل» (attached
 * prefixes kept), "a QANDEEL" → "an ANDEEL", QANDEEL / Qandeel as a word → ANDEEL, never inside an identifier, a path or a
 * handle. No other character changes, so the new version says exactly what its predecessor said.
 */
export function brandOnlyText(text: string): string {
  return text
    .replace(/قنديل/gu, BRAND_NAME_AR)
    .replace(/(?<![-_/.@A-Za-z0-9])\b(a|A) (QANDEEL|Qandeel)(?![-_A-Za-z0-9])/gu, (_, article: string) => `${article}n ${BRAND_NAME_EN}`)
    .replace(/(?<![-_/.@A-Za-z0-9[])QANDEEL(?![-_A-Za-z0-9\]])/gu, BRAND_NAME_EN)
    .replace(/(?<![-_/.@A-Za-z0-9])Qandeel(?![-_A-Za-z0-9])/gu, BRAND_NAME_EN);
}

/** The effective date of the Product Owner's decision. */
export const BRAND_MIGRATION_EFFECTIVE_DATE = '2026-12-19';

/**
 * Model-facing English: the former name is understood and the data's old labels are the assistant itself; the assistant
 * presents itself by its official name only. It scripts no reply and names no trigger word.
 */
export const BRAND_CONTINUITY_GUIDANCE = `Your name was ${FORMER_BRAND_NAME_EN} (${FORMER_BRAND_NAME_AR}) until 19 December 2026; it is now ${BRAND_NAME_EN} (${BRAND_NAME_AR}). Someone may still call you by the former name, and labels in the data you are given may still read ${FORMER_BRAND_NAME_EN}: both mean you. Always refer to yourself as ${BRAND_NAME_EN} (${BRAND_NAME_AR}), and mention the former name only if someone asks about it. People often write your Arabic name informally as ${BRAND_NAME_AR_INFORMAL}, without the hamza: it is the same name and means you, so there is no need to correct their spelling.`;
