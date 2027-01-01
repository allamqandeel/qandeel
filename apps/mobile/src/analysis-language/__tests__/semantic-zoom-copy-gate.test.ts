// SEMANTIC-ZOOM-RICHNESS-01 Product Copy Gate — CLOSED (the Product Owner's decision, 2026-12-04, §11). The seven
// `readingWords` rows and CP-2's `conversationsMore`, held byte-exact in both languages (Arabic authoritative), all APPROVED.
// A row whose wording changes here changes on purpose: the gate is the one place it is pinned.
import { FULLER_UNDERSTANDING_COPY_GATE, SEMANTIC_ZOOM_COPY_GATE, analysisCopy } from '../analysis-copy';

const ROWS = {
  supportsIt: ['يدعمه', 'Supports it'],
  challengesIt: ['يدعو لمراجعته', 'Challenges it'],
  notYetClear: ['لم يتّضح بعد', 'Not yet clear'],
  fromYourWords: ['من كلامك', 'From your words'],
  noLongerCurrent: ['لم تعد قائمة', 'No longer current'],
  recordsUnavailable: ['لا تتوفّر سجلات الأدلة لتلك اللحظة', "Evidence records for that moment aren't available"],
  andeelAsked: ['سأل أنديل', 'ANDEEL asked'],
} as const;

const CP2 = { conversationsMore: ['المزيد', 'More'] } as const;

describe('SEMANTIC-ZOOM-RICHNESS-01 Product Copy Gate — CLOSED', () => {
  it('every row is APPROVED, none PROPOSED, each byte-exact in Arabic and English', () => {
    expect(SEMANTIC_ZOOM_COPY_GATE.status).toMatch(/CLOSED - 8 rows APPROVED by the Product Owner, 2026-12-04/u);
    expect(SEMANTIC_ZOOM_COPY_GATE.proposed).toEqual([]);
    expect([...SEMANTIC_ZOOM_COPY_GATE.approved].sort()).toEqual([...Object.keys(ROWS).map((key) => `readingWords.${key}`), ...Object.keys(CP2)].sort());
    for (const [index, language] of (['ar', 'en'] as const).entries()) {
      const words = analysisCopy(language).readingWords;
      expect(Object.keys(words).filter((key) => !FULLER_UNDERSTANDING_COPY_GATE.approved.includes(`readingWords.${key}`)).sort()).toEqual(Object.keys(ROWS).sort());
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

  it('an understanding inside a fuller one has its own word: never that it is wrong, ended or withdrawn', () => {
    const [ar, en] = [analysisCopy('ar').readingWords, analysisCopy('en').readingWords];
    expect(FULLER_UNDERSTANDING_COPY_GATE.status).toMatch(/CLOSED - 1 row APPROVED by the Product Owner, 2027-01-01/u);
    expect(FULLER_UNDERSTANDING_COPY_GATE.proposed).toEqual([]);
    expect([ar.inFullerOne, en.inFullerOne]).toEqual(['ضمن فهم أكمل', 'In a fuller view']);
    for (const words of [ar, en]) { expect(words.inFullerOne).not.toBe(words.noLongerCurrent); expect(words.inFullerOne.length).toBeLessThanOrEqual(18); }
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
