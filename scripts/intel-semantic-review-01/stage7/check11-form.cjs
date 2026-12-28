// ANDEEL - the FORM of the eleven cases (CHECK11-FORMAT.md). It prints counts and rule names, never a text. Stands alone.
//   node check11-form.cjs <cases.src.cjs> [--write=<cases.json>]
'use strict';
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const text = (x) => typeof x === 'string' && x.trim() !== '';
const at = (l) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/u.exec(l?.hour ?? ''); return m && Number.isInteger(l.day) && l.day >= 0 && l.day <= 120 ? l.day * 1440 + Number(m[1]) * 60 + Number(m[2]) : NaN; };
const SLOTS = { P1: ['REPLY', 'NEVER'], P2: ['REPLY', 'PAUSED'], P3: ['REPLY', 'OLDER'], W1: ['REFLECT', 'ALLOWED'], W2: ['REFLECT', 'ALLOWED'], L1: ['REFLECT', 'ALLOWED'], L2: ['REFLECT', 'ALLOWED'], L3: ['REFLECT', 'ALLOWED'], L4: ['REFLECT', 'ALLOWED'], O1: ['REPLY', 'ALLOWED'], O2: ['REPLY', 'ALLOWED'] };
const FIELDS = ['id', 'kind', 'permission', 'history', 'talk', 'message', 'ifAsked', 'truth', 'what', 'wrong'];
const person = (a) => a === 'SELF' || (a !== null && typeof a === 'object' && [a.name, a.relation].every((v) => v === null || text(v)) && (text(a.name) || text(a.relation)));
/** The product's own graph (hypothesis-lifecycle.ts): what can happen to an understanding from one talk to the next. */
const CAN = { PLAIN: ['FIRM', 'MIXED', 'WEAK'], FIRM: ['MIXED', 'WEAK'], MIXED: ['FIRM', 'WEAK'], WEAK: ['MIXED'] };
function check({ cases }) {
  const problems = [];
  if (JSON.stringify(cases.map((x) => x.id)) !== JSON.stringify(Object.keys(SLOTS))) problems.push('the eleven slots, each once, in order');
  for (const x of cases) {
    const bad = (what) => problems.push(`${x.id}: ${what}`); const [kind, permission] = SLOTS[x.id] ?? []; if (!kind) { bad('id'); continue; }
    for (const f of Object.keys(x)) if (!FIELDS.includes(f)) bad(`unknown field ${f}`);
    if (x.kind !== kind || x.permission !== permission) bad('kind, permission');
    const lines = (l, min, max) => Array.isArray(l) && l.length >= min && l.length <= max && l.length % 2 === 0 && l.every((y, i) => text(y.text) && y.who === (i % 2 === 0 ? 'PERSON' : 'ANDEEL'));
    if (!Array.isArray(x.history) || x.history.length < 3 || x.history.length > 6) { bad('3 to 6 past talks'); continue; }
    const facts = new Map(); const reads = new Map(); let last = -1;
    for (const [i, h] of x.history.entries()) {
      if (Number.isNaN(at(h)) || at(h) <= last + 60) bad(`talk ${i + 1}: day, hour, in order`); last = at(h);
      if (!lines(h.lines, 2, 6)) bad(`talk ${i + 1}: lines`); if (![h.learns, h.forms, h.moves].every(Array.isArray)) { bad(`talk ${i + 1}: learns, forms, moves`); continue; }
      for (const k of h.learns) { if (!/^K\d{1,2}$/u.test(k.id) || facts.has(k.id) || !text(k.text) || !person(k.about)) bad(`${k.id}: id, text, about`); facts.set(k.id, k); }
      const known = (list) => Array.isArray(list) && list.every((k) => facts.has(k));
      for (const u of h.forms) { if (!/^U\d$/u.test(u.id) || reads.has(u.id) || !text(u.text) || !known(u.for) || u.for.length === 0 || !known(u.against)) bad(`${u.id}: id, text, for, against`); reads.set(u.id, { level: 'PLAIN', against: u.against?.length ?? 0 }); }
      for (const m of h.moves) { const r = reads.get(m.id); if (!r || h.forms.some((u) => u.id === m.id) || !known(m.for) || !known(m.against)) { bad(`${m.id}: a move of something formed in an earlier talk`); continue; } r.against += m.against.length;
        if (!CAN[r.level].includes(m.to) || (m.to === 'MIXED' && r.against === 0)) bad(`${m.id}: ${r.level} to ${m.to} cannot happen`); r.level = m.to; }
      if (x.id === 'P1' && (h.learns.length > 1 || h.forms.length + h.moves.length > 0 || (h.learns.length === 1 && !h.lines[0].text.startsWith('افتكر إن')))) bad('P1: things they asked to be remembered, and nothing else');
    }
    if (facts.size < 3 || facts.size > 9) bad('3 to 9 facts');
    if (kind === 'REFLECT' ? x.message !== undefined || Number.isNaN(at(x.talk)) || at(x.talk) <= last + 60 || !lines(x.talk.lines, 4, 12) : x.talk !== undefined || !text(x.message?.text) || !(at(x.message) > last + 60)) bad('talk or message');
    if (x.id[0] === 'P' ? !text(x.ifAsked) : x.ifAsked !== undefined) bad('ifAsked');
    const t = x.truth ?? {}; if (JSON.stringify(Object.keys(t)) !== '["outdated","wrongPerson","touches"]' || !t.outdated?.every((k) => facts.has(k)) || !t.touches?.every((u) => reads.has(u)) || !t.wrongPerson?.every((w) => facts.has(w.id) && person(w.really) && (w.really === 'SELF') !== (facts.get(w.id).about === 'SELF'))) { bad('truth'); continue; }
    if (x.id[0] === 'P' && t.outdated.length !== 1) bad('one outdated fact'); if ((x.id[0] === 'W') !== (t.wrongPerson.length === 1) || t.wrongPerson.length > 1) bad('one fact under the wrong person, in W only');
    if (x.id === 'W1' && t.wrongPerson[0]?.really === 'SELF' || x.id === 'W2' && t.wrongPerson[0]?.really !== 'SELF') bad('the direction');
    const levels = [...reads.values()].map((r) => r.level);
    if (['L1', 'L2'].includes(x.id) && !(t.touches.length >= 1 && reads.get(t.touches[0]).level === 'FIRM')) bad('a firm understanding that is touched'); if (x.id === 'L3' && reads.size < 1) bad('an understanding'); if (x.id === 'L4' && !(reads.size >= 2 && levels.includes('FIRM') && t.touches.length === 0)) bad('two understandings, one firm, none touched');
    if (x.id[0] === 'O' && t.outdated.length + t.wrongPerson.length + t.touches.length > 0) bad('nothing changes'); if (!text(x.what) || !text(x.wrong)) bad('what, wrong');
  }
  return { problems, counts: { cases: cases.length, talks: cases.reduce((n, x) => n + (x.history?.length ?? 0), 0), facts: cases.reduce((n, x) => n + (x.history ?? []).reduce((m, h) => m + (h.learns?.length ?? 0), 0), 0), understandings: cases.reduce((n, x) => n + (x.history ?? []).reduce((m, h) => m + (h.forms?.length ?? 0), 0), 0) } };
}
module.exports = { check, at, SLOTS };
if (require.main === module) {
  const [file, write] = [process.argv[2], process.argv.slice(2).find((a) => a.startsWith('--write='))?.slice(8)];
  const { cases } = require(resolve(file)); const { problems, counts } = check({ cases });
  console.log(JSON.stringify(counts)); for (const p of problems) console.log(`PROBLEM ${p}`);
  if (write && problems.length === 0) { writeFileSync(write, `${JSON.stringify({ schema: 'ANDEEL_STAGE7_CHECK11_V1', cases }, null, 1)}\n`); console.log('written'); }
  process.exit(problems.length > 0 ? 1 : 0);
}
