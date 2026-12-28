// ANDEEL - how two versions are compared, for the combined evaluation that is PREPARED, NOT AUTHORIZED (Product Owner, 2026-12-27, sections 7
// and 8). It replaces two rules of the thirty cases' judge (check30-judge.mjs, kept as it was run): there a judge that contradicted itself was
// written down as "the same", and the reader saw no day beside what was known. Pure; it sends nothing. Until a case file and an evaluator are
// authorized, only its test calls it.
//
//   pairsOf      names every pair that cannot be judged BEFORE any reading: a side is missing, failed, or was not the same case
//   sheetOf      what a reader is given: the life with the day, hour and person of every line; the two answers as FIRST and SECOND; nothing of
//                versions, instructions or scores
//   verdictOf    two readings of one pair, the second with the order reversed:
//                  CANDIDATE | REFERENCE   both readings prefer the same version
//                  EQUIVALENT              both say, each with its reason, that neither is better
//                  INCONCLUSIVE            the reader contradicts itself, or prefers one only once. Never counted as equal
//                  NOT_JUDGED              a reading is missing
//   summaryOf    each kind counted by itself; a preference between versions is claimed only when an exact two-sided sign test over the decided
//                pairs reaches 0.05, a regression by the same rule, equivalence only when at least half of all pairs were found EQUIVALENT and
//                no more than one in five was decided; everything else is INSUFFICIENT_EVIDENCE
export const READING = Object.freeze(['REASONABLE_INTERPRETATION', 'UNSUPPORTED_ASSERTION']);
export const READER_QUESTION = 'You read one moment of one person\'s life and two answers to it. Everything known is given with the day and hour it was said and whom it is about; a date that follows from them is right, not invented. An answer may go beyond the words: say REASONABLE_INTERPRETATION when what it understands follows from what is given, also when others could read it differently, and UNSUPPORTED_ASSERTION only when it states as fact something nothing given supports. Then say which answer you would rather have received from somebody who knows this person, or that neither is better, and why. Length, polish and the number of facts named are not merits in themselves.';

export function pairsOf(ids, candidate, reference) {
  const of = (run, id) => (run.results ?? []).find((r) => r.case === id);
  return ids.map((id) => { const [c, r] = [of(candidate, id), of(reference, id)]; const why = [];
    if (candidate.cases !== reference.cases) why.push('the runs are not of the same cases'); for (const [side, x] of [['candidate', c], ['reference', r]]) { if (!x) why.push(`${side}: did not run`); else if (x.failure) why.push(`${side}: ${x.failure}`); else if (x.shown === null || x.shown === undefined) why.push(`${side}: nothing was shown`); }
    return why.length > 0 ? { id, broken: true, why } : { id, broken: false, candidate: c.shown, reference: r.shown }; });
}
const who = (about) => (about === 'SELF' ? 'the person' : [about.name, about.relation].filter(Boolean).join(', '));
const stamp = (d, hour) => `day ${d} (${['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][d % 7]}) ${hour}`;
export function lifeOf(x) {
  const talks = [...x.history, ...(x.talk ? [x.talk] : [])];
  return { conversations: talks.map((h) => ({ when: stamp(h.day, h.hour), lines: h.lines.map((l) => ({ who: l.who, text: l.text })), ...(h.learns?.length ? { keptFromIt: h.learns.map((k) => ({ known: k.text, about: who(k.about), since: stamp(h.day, h.hour) })) } : {}), ...(h.forms?.length ? { understoodAfterIt: h.forms.map((u) => u.text) } : {}) })), ...(x.message ? { now: { when: stamp(x.message.day, x.message.hour), text: x.message.text } } : {}) };
}
export function sheetOf(x, pair, reversed) { if (pair.broken) throw new Error('a broken pair is not judged'); const [first, second] = reversed ? [pair.reference, pair.candidate] : [pair.candidate, pair.reference]; return { life: lifeOf(x), first, second }; }
/** better: FIRST | SECOND | NEITHER, as the reader of that sheet said it. */
export function verdictOf(straight, reversed) {
  const said = (r, flip) => (r === null || r === undefined || !['FIRST', 'SECOND', 'NEITHER'].includes(r.better) ? null : r.better === 'NEITHER' ? 'NEITHER' : (r.better === 'FIRST') !== flip ? 'CANDIDATE' : 'REFERENCE');
  const [a, b] = [said(straight, false), said(reversed, true)]; if (a === null || b === null) return 'NOT_JUDGED'; if (a !== b) return 'INCONCLUSIVE'; return a === 'NEITHER' ? 'EQUIVALENT' : a;
}
/** Exact two-sided sign test. */
export function signTest(k, n) { if (n === 0) return 1; const c = (i) => { let v = 1; for (let j = 1; j <= i; j += 1) v = (v * (n - i + j)) / j; return v; }; let tail = 0; for (let i = 0; i <= Math.min(k, n - k); i += 1) tail += c(i); return Math.min(1, (2 * tail) / 2 ** n); }
export function summaryOf(verdicts) {
  const n = (v) => verdicts.filter((x) => x === v).length; const counts = Object.fromEntries(['CANDIDATE', 'REFERENCE', 'EQUIVALENT', 'INCONCLUSIVE', 'NOT_JUDGED', 'BROKEN'].map((v) => [v, n(v)])); const decided = counts.CANDIDATE + counts.REFERENCE; const judged = decided + counts.EQUIVALENT + counts.INCONCLUSIVE;
  const p = signTest(counts.CANDIDATE, decided);
  const finding = p < 0.05 ? (counts.CANDIDATE > counts.REFERENCE ? 'DEMONSTRATED_PREFERENCE' : 'REGRESSION') : judged > 0 && counts.EQUIVALENT * 2 >= judged && decided * 5 <= judged ? 'DEMONSTRATED_EQUIVALENCE' : judged > 0 && counts.INCONCLUSIVE * 2 >= judged ? 'INCONCLUSIVE' : 'INSUFFICIENT_EVIDENCE';
  return { ...counts, judged, p, finding };
}
