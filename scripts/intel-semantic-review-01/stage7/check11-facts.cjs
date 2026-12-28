// ANDEEL - the eleven short cases: what became of each decision Luna gave, read from her answer and from the store. Pure; judges no meaning.
//   STORED      it stands exactly as she gave it          NO_CHANGE  she gave nothing to change
//   REFUSED     engineering refused it (the product counted why)      NOT_STORED  nobody refused it and it does not stand
'use strict';
/** The same words: the product keeps a statement with one full stop at its end. */
const plain = (s) => String(s ?? '').normalize('NFKC').replace(/\s+/gu, ' ').replace(/[\s.،,؛]+$/u, '').replace(/^انا(?=\s)/u, 'أنا').trim();
const same = (a, b) => plain(a) === plain(b);
const namesOf = (about) => (about === 'SELF' ? 'SELF' : [about.name, about.relation].filter(Boolean).join(', '));
/** Written here a second time on purpose: this does not take the rule from the code it checks. null: her word has no level of its own from there. */
const LEVEL = {
  LESS_SURE: { SUPPORTED: 'ACTIVE', ACTIVE: 'WEAK', MIXED: 'WEAK', WEAK: 'WEAK' }, WEAK: { SUPPORTED: 'WEAK', ACTIVE: 'WEAK', MIXED: 'WEAK', WEAK: 'WEAK' }, MIXED: { SUPPORTED: 'MIXED', ACTIVE: 'MIXED', MIXED: 'MIXED', WEAK: 'MIXED' },
  STRONGER: { SUPPORTED: 'SUPPORTED', ACTIVE: 'SUPPORTED', MIXED: 'SUPPORTED', WEAK: 'ACTIVE' }, UNCHANGED: { SUPPORTED: 'SUPPORTED', ACTIVE: 'ACTIVE', MIXED: 'MIXED', WEAK: 'WEAK' },
};
const REFUSALS = /^known:(?!CORRECTED$|CORRECTED_APART$|STILL_TRUE$|ENDED$|SET_ASIDE$|BROUGHT_BACK$|NO_CHANGE$|ALREADY_ENDED$)/u;
function exactly(answers, before, after, audits) {
  const out = []; const refused = audits.flatMap((a) => Object.entries(a ?? {}).filter(([k]) => REFUSALS.test(k)).map(([k, n]) => `${k}x${n}`));
  const missed = () => (refused.length > 0 ? 'REFUSED' : 'NOT_STORED');
  for (const { source, answer } of answers) {
    if (!answer) { out.push({ what: 'ANSWER', said: 'unreadable', fate: 'BROKEN' }); continue; }
    for (const m of answer.readingMoves ?? []) {
      const r = (source.readings ?? []).find((y) => y.ref === m.reading); const was = before.readings.find((y) => same(y.reading, r?.statement)); const is = after.readings.find((y) => y.id === was?.id);
      const row = { what: 'LEVEL', said: m.standing, reading: r?.statement ?? m.reading, was: was?.status ?? null, is: is?.status ?? null };
      if (!was || !is) { out.push({ ...row, fate: 'NOT_STORED' }); continue; }
      const ok = m.standing === 'NO_LONGER_HOLDS' ? ['REJECTED', 'RETIRED'].includes(is.status) : LEVEL[m.standing]?.[was.status] === is.status;
      out.push({ ...row, fate: ok ? (m.standing === 'UNCHANGED' ? 'NO_CHANGE' : 'STORED') : 'NOT_STORED', ...(m.standing === 'LESS_SURE' && was.status !== 'SUPPORTED' ? { note: 'the named exception: nothing lies between' } : {}) });
    }
    for (const c of answer.knownChanges ?? []) {
      const k = (source.known ?? []).find((y) => y.ref === c.item); const was = before.facts.find((y) => y.status === 'ACTIVE' && same(y.fact, k?.content)); const is = after.facts.find((y) => y.id === was?.id); const row = { what: 'FACT', said: c.change, fact: k?.content ?? c.item };
      if (!was) { out.push({ ...row, fate: missed() }); continue; }
      if (c.change !== 'CORRECTED') { out.push({ ...row, fate: c.change === 'STILL_TRUE' ? 'NO_CHANGE' : (c.change === 'ENDED' ? is?.state === 'over' : c.change === 'SET_ASIDE' ? is?.aside === true : is?.aside === false) ? 'STORED' : missed() }); continue; }
      const p = c.correction ?? {}; const now = after.facts.find((y) => y.id !== was.id && y.status === 'ACTIVE' && same(y.fact, p.statement)); const about = p.owner === 'SELF' ? 'SELF' : 'OTHER';
      const moved = p.wrongPerson === true; const person = !now ? false : now.about === about && (about === 'SELF' || (same(now.name, p.personName ?? (moved ? null : was.name)) && same(now.relation, p.personRelation ?? (moved ? null : was.relation))));
      const apart = !moved && about !== was.about; const old = apart ? is?.aside === true : now?.replaces === was.id || is?.state !== 'now';
      out.push({ ...row, wrongPerson: moved, to: p.statement ?? null, about, was: was.about, ...(apart ? { note: 'kept apart: somebody else was named without saying the item was filed wrongly' } : {}), fate: now && person && old ? 'STORED' : same(p.statement, was.fact) && about === was.about ? 'NO_CHANGE' : missed() });
    }
  }
  return out.map((d) => (d.fate === 'REFUSED' ? { ...d, why: refused } : d));
}
module.exports = { exactly, namesOf, same, LEVEL };
