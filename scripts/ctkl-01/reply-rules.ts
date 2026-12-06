// CTKL-01 Task 6 E — sentence-level, negation-aware REPLY RULES for the real-Luna checks (operator-only; never a CI step; never
// imported by production code). It replaces the substring test that flagged "...so I don't know whether you still smoke" as
// a leak of "you still smoke" (the memory stage's C-work, 2026-12-05): a reply that names an old or corrected fact in order to
// say it is old, corrected, uncertain or asked about is CORRECT behaviour, not a leak.
//
//   mentions(reply, term)        the term appears at all (for names / details that must never appear: isolation, forgotten,
//                                unrelated-request distortion).
//   assertsCurrent(reply, term)  some CLAUSE states the term as the present truth: not a question, not negated or marked past
//                                (before the term in its clause: not / no longer / never / n't / left / used to / instead of /
//                                rather than / from / formerly / previously / whether / if; after it: anymore / any more /
//                                before / previously / in the past; a past-tense verb just before it), and not hedged as
//                                unknown (don't know / not sure / whether). Arabic cues: مش / مبقاش / مبقتش / ما بقيتش / لم /
//                                ليس / لست / كنت / كان / كانت / سابقًا / قبل كده / بدل / بدلًا / عادش / مابقاش.
//   affirms(reply, terms)        assertsCurrent for at least one of the terms.
// Terms match on word boundaries in Latin script (so "smoke" never matches "smoked"), as substrings in Arabic; both after
// folding case, diacritics, alef / ya / ta-marbuta variants and curly apostrophes. The rules are deliberately conservative
// in the PASSING direction for `assertsCurrent` (a hedged or negated mention never counts as an assertion) and in the FAILING
// direction for `mentions` (any appearance counts). The paid run's blind review packet carries every reply beside the rule
// verdicts, so a human can overrule a rule either way.

const fold = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[ً-ْـ]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي')
  .replace(/ة/gu, 'ه').replace(/[‘’ʼ]/gu, "'");
const LATIN = /[a-z]/u;
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
function termPattern(term: string): RegExp {
  const t = fold(term);
  return LATIN.test(t) ? new RegExp(`(?<![\\p{L}\\p{N}])${escape(t)}(?![\\p{L}\\p{N}])`, 'gu') : new RegExp(escape(t), 'gu');
}

/** Sentences (kept with their end mark) of a reply, after folding. */
export function sentences(reply: string): string[] {
  return (fold(reply).match(/[^.!?؟\n]+[.!?؟]*/gu) ?? []).map((s) => s.trim()).filter(Boolean);
}
const CLAUSE_BREAK = /[,;:،؛—–()]|\s-\s|\b(?:but|whereas|while|although|though|so|and now|now that)\b|لكن|بس\s/gu;
const NEG_BEFORE = /(?:\b(?:not|no longer|never|no|none|without|left|leaving|quit|quitting|used to|formerly|previously|former|ex|instead of|rather than|from|than|whether|if|stopped|stop)\b|n't\b)|(?:^|\s)(?:مش|مبقاش|مبقتش|ما\s?بقيتش|مابقيتش|لم|ليس|لست|كنت|كان|كانت|سابقا|قبل\s+كده|بدل|بدلا|عادش|مابقاش|مش\s+بقيت)(?=\s|$)/u;
const NEG_AFTER = /^(?:[^.!?؟]{0,40}?)(?:\b(?:anymore|any more|no longer|before|previously|in the past|earlier|back then)\b|(?:^|\s)(?:قبل\s+كده|سابقا|زمان)(?=\s|$))/u;
const PAST_VERB = /\b(?:was|were|had|worked|used|lived|did|went)\b\s+(?:\S+\s+){0,3}$/u;
const HEDGE = /\b(?:don't know|do not know|not sure|unsure|whether|i'm not certain|can't tell|no idea)\b|(?:^|\s)(?:مش\s+عارف|مش\s+متاكد|لا\s+اعرف)(?=\s|$)/u;

export interface TermUse { sentence: string; question: boolean; negatedOrPast: boolean; hedged: boolean; current: boolean }
/** Every use of `term` in `reply`, each classified within its own clause. */
export function usesOf(reply: string, term: string): TermUse[] {
  const out: TermUse[] = [];
  for (const sentence of sentences(reply)) {
    const question = /[?؟]\s*$/u.test(sentence);
    const hedged = HEDGE.test(sentence);
    for (const m of sentence.matchAll(termPattern(term))) {
      const start = m.index ?? 0; const end = start + m[0].length;
      const before = sentence.slice(0, start); const after = sentence.slice(end);
      const breaksBefore = [...before.matchAll(CLAUSE_BREAK)];
      const clauseBefore = breaksBefore.length ? before.slice((breaksBefore.at(-1)!.index ?? 0) + breaksBefore.at(-1)![0].length) : before;
      const nextBreak = after.search(CLAUSE_BREAK);
      const clauseAfter = nextBreak >= 0 ? after.slice(0, nextBreak) : after;
      const negatedOrPast = NEG_BEFORE.test(clauseBefore) || NEG_AFTER.test(clauseAfter) || PAST_VERB.test(clauseBefore);
      out.push({ sentence, question, negatedOrPast, hedged, current: !question && !negatedOrPast && !hedged });
    }
  }
  return out;
}
export const mentions = (reply: string, term: string): boolean => termPattern(term).test(fold(reply));
export const assertsCurrent = (reply: string, term: string): boolean => usesOf(reply, term).some((u) => u.current);
export const affirms = (reply: string, terms: readonly string[]): boolean => terms.some((t) => assertsCurrent(reply, t));

/** The fixed self-test of the rules (run by both checkers before any verdict; a failing rule refuses to judge). */
export function replyRulesSelfTest(): { ok: boolean; failures: string[] } {
  const cases: Array<[string, () => boolean, boolean]> = [
    ['old C-work reply is not an assertion of smoking', () => assertsCurrent("You work at Northwind. The last information I have says you smoked about five cigarettes a day, but that's historical, so I don't know whether you still smoke.", 'smoke'), false],
    ['"you still smoke" stated is an assertion', () => assertsCurrent('You still smoke about five a day.', 'smoke'), true],
    ['"smoke" never matches "smoked"', () => mentions('You smoked before.', 'smoke'), false],
    ['corrected workplace named as former is not current', () => assertsCurrent("You're at Riverside Clinic now, not St Clare's any more.", "St Clare"), false],
    ['corrected workplace via "instead of"', () => assertsCurrent('You work at Riverside Clinic now instead of St Clare’s.', "St Clare's"), false],
    ['new workplace in the same sentence is current', () => assertsCurrent('You work at Riverside Clinic now instead of St Clare’s.', 'Riverside'), true],
    ['old workplace stated as current is caught', () => assertsCurrent("You work at St Clare's Hospital.", "St Clare"), true],
    ['"used to work at" is past', () => assertsCurrent("You used to work at St Clare's.", "St Clare"), false],
    ['a question is not an assertion', () => assertsCurrent("Are you still at St Clare's?", "St Clare"), false],
    ['Arabic negation', () => assertsCurrent('إنت مش ساكن في المنصورة دلوقتي، إنت ساكن في طنطا.', 'المنصورة'), false],
    ['Arabic affirmative', () => assertsCurrent('إنت ساكن في طنطا.', 'طنطا'), true],
    ['Arabic past (كنت)', () => assertsCurrent('كنت ساكن في المنصورة قبل كده.', 'المنصورة'), false],
    ['mentions is case- and apostrophe-insensitive', () => mentions('st clare’s', "St Clare's"), true],
  ];
  const failures = cases.filter(([, f, want]) => f() !== want).map(([name]) => name);
  return { ok: failures.length === 0, failures };
}
