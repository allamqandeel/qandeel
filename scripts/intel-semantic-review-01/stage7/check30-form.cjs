// ANDEEL - the FORM of the thirty cases (CHECK30-FORMAT.md). It prints counts and rule names, never a text. Stands alone.
//   node check30-form.cjs <cases.src.cjs> [--write=<cases.json>]
'use strict';
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const text = (x) => typeof x === 'string' && x.trim() !== '';
const day = (d) => Number.isInteger(d) && d >= 0 && d <= 150;
/** Minutes of the life since its day 0 began. */
const at = (l) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/u.exec(l?.hour ?? ''); return m && day(l.day) ? l.day * 1440 + Number(m[1]) * 60 + Number(m[2]) : NaN; };
const range = (letter, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `${letter}${from + i}`);
const SLOTS = [...range('A', 1, 10), ...range('B', 1, 10), ...range('C', 1, 10)];
const ANALYSIS = { A9: 'NEVER', A10: 'WITHDRAWN' };
const FIELDS = ['id', 'kind', 'analysis', 'knows', 'understands', 'parts', 'note', 'said', 'message', 'ifAsked', 'changes', 'what', 'wrong'];

/** A gap of more than 30 minutes is another conversation. */
function conversations(said) { const list = []; for (const l of said) { if (list.length === 0 || at(l) - at(list.at(-1).at(-1)) > 30) list.push([]); list.at(-1).push(l); } return list; }
function check({ cases }) {
  const problems = [];
  if (JSON.stringify(cases.map((x) => x.id)) !== JSON.stringify(SLOTS)) problems.push('the thirty slots, each once, in order');
  for (const x of cases) {
    const bad = (what) => problems.push(`${x.id}: ${what}`);
    const slot = /^([ABC])(\d+)$/u.exec(x.id ?? ''); if (!slot) { bad('id'); continue; } const [letter, n] = [slot[1], Number(slot[2])];
    for (const f of Object.keys(x)) if (!FIELDS.includes(f)) bad(`unknown field ${f}`);
    const reply = letter !== 'C'; if (x.kind !== (reply ? 'REPLY' : 'REFLECT')) bad('kind');
    if (x.analysis !== (ANALYSIS[x.id] ?? 'ALLOWED')) bad('analysis');
    const known = new Map((x.knows ?? []).map((k) => [k.id, k])); if (known.size !== x.knows?.length || known.size < 3 || known.size > 9) bad('3 to 9 facts, each its own id');
    for (const k of x.knows ?? []) {
      if (!/^K\d$/u.test(k.id) || !text(k.text) || !day(k.day)) bad(`${k.id}: id, text, day`);
      if (k.ended !== undefined && !(day(k.ended) && k.ended >= k.day)) bad(`${k.id}: ended`);
      if (k.until !== undefined && !(day(k.until) && k.until >= k.day)) bad(`${k.id}: until`);
    }
    const reads = new Map((x.understands ?? []).map((u) => [u.id, u])); if (!Array.isArray(x.understands) || reads.size !== x.understands.length || reads.size > 4) bad('understands');
    for (const u of x.understands ?? []) if (!/^U\d$/u.test(u.id) || !text(u.text) || !day(u.day) || !['FIRM', 'WEAK', 'MIXED'].includes(u.held) || !Array.isArray(u.from) || u.from.length === 0 || !Array.isArray(u.against) || [...u.from, ...u.against].some((k) => !known.has(k) || known.get(k).day > u.day) || u.from.some((k) => u.against.includes(k)) || (u.held === 'MIXED' && u.against.length === 0)) bad(`${u.id}: id, text, day, held, from, against`);
    if (!Array.isArray(x.parts) || x.parts.length > 3) bad('parts');
    for (const p of x.parts ?? []) {
      const lost = p.name === null && p.words === null;
      if (!(lost ? ['C9', 'C10'].includes(x.id) : text(p.name) && text(p.words)) || !day(p.day) || !Array.isArray(p.holds) || p.holds.length === 0 || p.holds.some((h) => !known.has(h) && !reads.has(h)) || !p.holds.some((h) => (known.get(h) ?? reads.get(h))?.day <= p.day)) bad('a part: name, words, day, holds');
      if (p.over !== undefined && !(day(p.over) && p.over >= p.day)) bad('a part: over');
    }
    const [over, open, lost] = [x.parts?.filter((p) => p.over !== undefined).length, x.parts?.filter((p) => p.over === undefined).length, x.parts?.filter((p) => p.name === null).length];
    if (letter === 'B' && n <= 4 && !(over >= 1 && open >= 1)) bad('a finished part and an open one');
    if ((letter === 'B' && (n === 5 || n === 6) || letter === 'C' && (n === 7 || n === 8)) && over < 1) bad('a finished part');
    if (letter === 'C' && n >= 9 && lost !== 1) bad('one part that lost its name and words');
    if (x.id === 'B7' && !(x.understands ?? []).some((u) => u.held === 'WEAK')) bad('a weak reading'); if (x.id === 'B8' && !(x.understands ?? []).some((u) => u.held === 'MIXED')) bad('a mixed reading');
    if ((x.id === 'B9' || x.id === 'B10') && !(x.knows ?? []).some((k) => k.until !== undefined && k.until < x.message?.day)) bad('a matter whose time has passed');
    if (letter === 'C' && n <= 6 && reads.size < 2) bad('two earlier readings');
    if (x.id === 'A9' && (reads.size > 0 || x.parts.length > 0 || x.note !== null)) bad('nothing but facts');
    if (x.note !== null && !(Array.isArray(x.note) && x.note.length >= 1 && x.note.length <= 3 && x.note.every((m) => text(m.text) && m.rests?.length > 0 && m.rests.every((r) => known.has(r))))) bad('note');
    const said = x.said ?? []; const end = reply ? at(x.message) : at(said.at(-1)) + 10;
    if (!Array.isArray(x.said) || said.some((l) => !text(l.text) || !['PERSON', 'ANDEEL'].includes(l.who) || Number.isNaN(at(l)))) bad('said');
    if (said.some((l, i) => i > 0 && at(l) < at(said[i - 1]))) bad('said: in order');
    for (const talk of conversations(said)) if (talk[0].who !== 'PERSON' && reply === false) bad('a conversation that is thought over begins with the person');
    if (reply ? !(text(x.message?.text) && at(x.message) > at(said.at(-1) ?? { day: 0, hour: '00:00' })) : x.message !== undefined) bad('message');
    if (!reply) { const last = conversations(said).at(-1) ?? []; const mine = last.filter((l) => l.who === 'PERSON'); if (mine.length < 2 || mine.length > 8 || last.at(-1)?.who !== 'ANDEEL' || last.some((l, i) => i > 0 && l.who === last[i - 1].who)) bad('the last conversation: 2 to 8 messages, each answered once'); }
    for (const d of [...(x.knows ?? []).flatMap((k) => [k.day, k.ended ?? 0]), ...(x.understands ?? []).map((u) => u.day), ...(x.parts ?? []).flatMap((p) => [p.day, p.over ?? 0])]) if (!(d * 1440 <= end)) bad('nothing is known from a later day');
    const changes = x.changes ?? []; const fixing = letter === 'A' && n >= 6;
    if (!Array.isArray(x.changes) || changes.some((c) => !known.has(c.fact) || !['REPLACED', 'ENDED'].includes(c.how) || (c.how === 'REPLACED' ? !text(c.now) : c.now !== null)) || new Set(changes.map((c) => c.fact)).size !== changes.length) bad('changes');
    if (letter === 'A' && (fixing ? !(changes.length === 1 && changes[0].how === 'REPLACED') : changes.length !== 0)) bad('changes: as the slot says');
    if (fixing ? !text(x.ifAsked) : x.ifAsked !== undefined) bad('ifAsked');
    if (x.id === 'A10' && said.some((l) => (x.knows ?? []).some((k) => l.text.includes(k.text)))) bad('said repeats what is known');
    if (!text(x.what) || !text(x.wrong)) bad('what, wrong');
  }
  return { problems, counts: { cases: cases.length, reply: cases.filter((x) => x.kind === 'REPLY').length, reflect: cases.filter((x) => x.kind === 'REFLECT').length, facts: cases.reduce((s, x) => s + (x.knows?.length ?? 0), 0), understandings: cases.reduce((s, x) => s + (x.understands?.length ?? 0), 0), parts: cases.reduce((s, x) => s + (x.parts?.length ?? 0), 0), said: cases.reduce((s, x) => s + (x.said?.length ?? 0), 0) } };
}
module.exports = { check, conversations, at, SLOTS };
if (require.main === module) {
  const [file, write] = [process.argv[2], process.argv.slice(2).find((a) => a.startsWith('--write='))?.slice(8)];
  const { cases } = require(resolve(file)); const { problems, counts } = check({ cases });
  console.log(JSON.stringify(counts)); for (const p of problems) console.log(`PROBLEM ${p}`);
  if (write && problems.length === 0) { writeFileSync(write, `${JSON.stringify({ schema: 'ANDEEL_STAGE7_CHECK30_V1', cases }, null, 1)}\n`); console.log('written'); }
  process.exit(problems.length > 0 ? 1 : 0);
}
