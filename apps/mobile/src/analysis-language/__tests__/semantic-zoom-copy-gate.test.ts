// SEMANTIC-ZOOM-RICHNESS-01 CP-1 / CP-2 Product Copy Gate — OPEN. The six `readingWords` rows and CP-2's `conversationsMore`, held byte-exact in both languages
// (Arabic authoritative), all PROPOSED and none APPROVED until the Product Owner's Copy Gate decision. A row whose wording
// changes here changes on purpose: the gate is the one place it is pinned.
import { SEMANTIC_ZOOM_COPY_GATE, analysisCopy } from '../analysis-copy';

const ROWS = {
  supportsIt: ['يدعمه', 'Supports it'],
  challengesIt: ['يعارضه', 'Challenges it'],
  notYetClear: ['لم يتّضح بعد', 'Not yet clear'],
  fromYourWords: ['من كلامك', 'From your words'],
  noLongerCurrent: ['لم تعد قائمة', 'No longer current'],
  recordsUnavailable: ['لا تتوفّر سجلات الأدلة لتلك اللحظة', "Evidence records for that moment aren't available"],
} as const;

const CP2 = { conversationsMore: ['المزيد', 'More'] } as const;

describe('SEMANTIC-ZOOM-RICHNESS-01 Product Copy Gate (CP-1 / CP-2) — OPEN', () => {
  it('every row is PROPOSED, none APPROVED, each byte-exact in Arabic and English', () => {
    expect(SEMANTIC_ZOOM_COPY_GATE.status).toMatch(/OPEN - 7 rows PROPOSED, pending the Product Owner/u);
    expect(SEMANTIC_ZOOM_COPY_GATE.approved).toEqual([]);
    expect([...SEMANTIC_ZOOM_COPY_GATE.proposed].sort()).toEqual([...Object.keys(ROWS).map((key) => `readingWords.${key}`), ...Object.keys(CP2)].sort());
    for (const [index, language] of (['ar', 'en'] as const).entries()) {
      const words = analysisCopy(language).readingWords;
      expect(Object.keys(words).sort()).toEqual(Object.keys(ROWS).sort());
      for (const [key, pair] of Object.entries(ROWS)) expect(words[key as keyof typeof ROWS]).toBe(pair[index]);
      expect(analysisCopy(language).conversationsMore).toBe(CP2.conversationsMore[index]);
    }
  });

  it('a challenging observation only weakens a Reading: its word never says the Reading is false, wrong or refuted', () => {
    for (const language of ['ar', 'en'] as const) {
      expect(analysisCopy(language).readingWords.challengesIt).not.toMatch(/ينفي|يبطل|يدحض|خطأ|خاطئ|false|wrong|refute|disprove/iu);
    }
  });

  it('the records-unavailable line qualifies the statement; it never claims the evidence did not exist or was deleted', () => {
    for (const language of ['ar', 'en'] as const) {
      expect(analysisCopy(language).readingWords.recordsUnavailable).not.toMatch(/حُذف|حذف|محذوف|لم يوجد|لا يوجد|deleted|removed|never existed|no evidence/iu);
    }
  });

  it('the role words are short labels, never sentences', () => {
    for (const language of ['ar', 'en'] as const) {
      const w = analysisCopy(language).readingWords;
      for (const word of [w.supportsIt, w.challengesIt, w.notYetClear, w.fromYourWords, w.noLongerCurrent]) {
        expect(word).not.toMatch(/[.،,؛;:\n]/u);
        expect(word.length).toBeLessThanOrEqual(18);
      }
    }
  });
});
