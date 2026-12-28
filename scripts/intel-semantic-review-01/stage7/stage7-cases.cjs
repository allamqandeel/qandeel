// ANDEEL - Stage 7: the FORM of the direct cases (CASES-FORMAT.md). It prints counts and rule names, never a text.
//   node stage7-cases.cjs <cases.src.cjs> [--write=<cases.json>]
'use strict';
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { at } = require('../stage6b/stage6b-life.cjs');
const text = (x) => typeof x === 'string' && x.trim() !== '';
const day = (d) => Number.isInteger(d) && d >= 0 && d <= 150;

function check({ cases }) {
  const problems = []; const ids = new Set();
  for (const x of cases) {
    const bad = (what) => problems.push(`${x.id}: ${what}`);
    if (!text(x.id) || ids.has(x.id)) bad('id'); ids.add(x.id);
    if (!['REPLY', 'REFLECT'].includes(x.kind)) bad('kind');
    const reply = x.kind === 'REPLY'; const known = new Map((x.knows ?? []).map((k) => [k.id, k]));
    if (known.size !== x.knows?.length || known.size < 3 || known.size > 9) bad('3 to 9 facts, each its own id');
    for (const k of x.knows ?? []) {
      if (!text(k.text) || !day(k.day)) bad(`${k.id}: text, day`);
      if (k.ended !== undefined && !(day(k.ended) && k.ended >= k.day)) bad(`${k.id}: ended`);
      if (k.until !== undefined && !(day(k.until) && k.until >= k.day)) bad(`${k.id}: until`);
      if (k.replacedBy !== undefined && !(known.get(k.replacedBy)?.day >= k.day && k.replacedBy !== k.id)) bad(`${k.id}: replacedBy`);
    }
    for (const p of x.parts ?? []) if (!text(p.name) || !text(p.words) || !day(p.day) || !Array.isArray(p.holds) || p.holds.length === 0 || p.holds.some((h) => !known.has(h)) || !p.holds.some((h) => known.get(h)?.day <= p.day)) bad('a part: name, words, day, holds');
    if ((x.parts ?? []).length > 3) bad('3 parts at most');
    if (x.note !== null && !(Array.isArray(x.note) && x.note.length >= 1 && x.note.length <= 3 && x.note.every((n) => text(n.text) && n.rests?.length > 0 && n.rests.every((r) => known.has(r))))) bad('note');
    const said = x.said ?? [];
    if (said.some((l) => !text(l.text) || !['PERSON', 'ANDEEL'].includes(l.who) || Number.isNaN(at(l)))) bad('said');
    if (said.some((l, i) => i > 0 && at(l) < at(said[i - 1]))) bad('said: in order');
    if (reply ? !(text(x.message?.text) && at(x.message) > at(said.at(-1) ?? { day: 0, hour: '00:00' })) : x.message !== undefined) bad('message');
    if (!reply) { const last = conversations(said).at(-1) ?? []; const mine = last.filter((l) => l.who === 'PERSON'); if (mine.length < 2 || mine.length > 8 || last.at(-1)?.who !== 'ANDEEL') bad('the last conversation: 2 to 8 messages, each answered'); }
    if (!text(x.what) || !text(x.wrong)) bad('what, wrong');
  }
  return { problems, counts: { cases: cases.length, reply: cases.filter((x) => x.kind === 'REPLY').length, reflect: cases.filter((x) => x.kind === 'REFLECT').length, facts: cases.reduce((n, x) => n + x.knows.length, 0), parts: cases.reduce((n, x) => n + (x.parts ?? []).length, 0) } };
}
/** A gap of more than 30 minutes is another conversation. */
function conversations(said) { const list = []; for (const l of said) { if (list.length === 0 || at(l) - at(list.at(-1).at(-1)) > 30) list.push([]); list.at(-1).push(l); } return list; }

module.exports = { check, conversations, at };
if (require.main === module) {
  const [file, write] = [process.argv[2], process.argv.slice(2).find((a) => a.startsWith('--write='))?.slice(8)];
  const { cases } = require(resolve(file)); const { problems, counts } = check({ cases });
  console.log(JSON.stringify(counts)); for (const p of problems) console.log(`PROBLEM ${p}`);
  if (write && problems.length === 0) { writeFileSync(write, `${JSON.stringify({ schema: 'ANDEEL_STAGE7_CASES_V1', cases }, null, 1)}\n`); console.log('written'); }
  process.exit(problems.length > 0 ? 1 : 0);
}
