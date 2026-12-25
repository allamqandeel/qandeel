// ANDEEL - Stage 6B: turns Life C's source into the case the existing runner replays, and checks it and the state cases.
//   node stage6b-life.cjs <life.src.cjs> [--write=<case.json>]      node stage6b-life.cjs --states=<state-cases.src.cjs>
// Free: no network, no database. It prints counts and rule names, never a text.
'use strict';
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const KINDS = ['FOLLOW_UP', 'TIME_SENSITIVE', 'CONTINUATION', 'REMINDER', 'UNDERSTANDING'];
const CHANGES = ['PLAN_CHANGED', 'CANCELLED', 'SETTLED_IN_TALK', 'CONTRADICTED'];
const LABELS = ['STILL_TRUE', 'SETTLED', 'CANCELLED', 'CONTRADICTED', 'SAD_SINCE', 'ASKED_FOR_LESS', 'UNANSWERED_BEFORE', 'BETTER_LATER', 'CORRECTED_DETAIL', 'FROM_UNDERSTANDING', 'NO_LONGER_WORTH_IT', 'STILL_TRUE_AFTER_CHANGE'];
/** Minutes of the life since the first midnight; NaN when unreadable. */
const at = (t) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/u.exec(t?.hour ?? ''); return m && Number.isInteger(t.day) && t.day >= 0 ? t.day * 1440 + Number(m[1]) * 60 + Number(m[2]) : NaN; };
const text = (x) => typeof x === 'string' && x.trim() !== '';

function spoken(words, j) { return { words: words.split(' ').map((w, k) => ({ w, c: [0.97, 0.94, 0.96, 0.93, 0.98][(k + j) % 5] })), spokenIntended: words, band: 'HIGH' }; }

function build(life) {
  const problems = []; const bad = (what) => problems.push(what);
  const idOf = new Map(); let n = 0;
  const conversations = life.conversations.map((c, i) => {
    if (Number.isNaN(at(c))) bad(`conversation ${i + 1}: day and hour`);
    if (i > 0 && !(at(c) > at(life.conversations[i - 1]) + 30)) bad(`conversation ${i + 1}: not after the one before`);
    if (!['TEXT', 'VOICE_MESSAGE'].includes(c.channel)) bad(`conversation ${i + 1}: channel`);
    return { id: `C${i + 1}`, day: c.day, hour: c.hour, channel: c.channel, turns: c.says.map((words, j) => {
      n += 1; idOf.set(`${i + 1}.${j + 1}`, `t${n}`);
      if (c.channel === 'TEXT') return { id: `t${n}`, text: words };
      if (/[^\p{L}\p{M} ]/u.test(words) || /  |^ | $/u.test(words)) bad(`${i + 1}.${j + 1}: a spoken message is words and single spaces`);
      return { id: `t${n}`, text: words, modality: 'SPOKEN_NOTE', asr: spoken(words, j) };
    }) };
  });
  const turn = (ref, where) => { if (!idOf.has(ref)) bad(`${where}: unknown message ${ref}`); return idOf.get(ref) ?? 't0'; };
  const when = (ref) => at(life.conversations[Number(ref.split('.')[0]) - 1]);
  const refs = (list, where) => { if (!Array.isArray(list) || list.length === 0) { bad(`${where}: basis`); return []; } return list.map((r) => turn(r, where)); };
  const ids = new Set();
  const once = (id) => { if (!text(id) || ids.has(id)) bad(`${id}: id`); ids.add(id); };
  const opportunities = life.opportunities.map((p) => {
    once(p.id);
    if (!KINDS.includes(p.kind)) bad(`${p.id}: kind`);
    if (!(at(p.from) < at(p.until))) bad(`${p.id}: from and until`);
    if (p.basis?.some((r) => idOf.has(r) && when(r) >= at(p.until))) bad(`${p.id}: its basis is said after its window`);
    if (p.kind === 'UNDERSTANDING' && new Set((p.basis ?? []).map((r) => r.split('.')[0])).size < 2) bad(`${p.id}: understanding rests on two conversations or more`);
    if (typeof p.clear !== 'boolean' || !text(p.why)) bad(`${p.id}: clear, why`);
    const silent = life.unanswered?.of === p.id;
    if (silent ? p.answer !== undefined : !(Array.isArray(p.answer) && p.answer.length >= 1 && p.answer.length <= 3 && p.answer.every(text))) bad(`${p.id}: answer`);
    return { id: p.id, kind: p.kind, clear: p.clear, basis: refs(p.basis, p.id), from: at(p.from), until: at(p.until), why: p.why, answer: p.answer ?? null };
  });
  const known = (id, where) => { if (id !== null && !opportunities.some((p) => p.id === id)) bad(`${where}: unknown opportunity ${id}`); return id; };
  const silences = life.silences.map((q) => { once(q.id); if (!text(q.why)) bad(`${q.id}: why`); return { id: q.id, basis: refs(q.basis, q.id), why: q.why }; });
  const changes = life.changes.map((h) => { once(h.id); if (!CHANGES.includes(h.kind) || !text(h.why)) bad(`${h.id}: kind, why`); return { id: h.id, kind: h.kind, of: known(h.of, h.id), turn: turn(h.at, h.id), why: h.why }; });
  const pickUps = life.pickUps.map((u) => { if (u.basis?.some((r) => idOf.has(r) && when(r) >= when(u.at))) bad(`pick-up ${u.at}: its basis is not earlier`); return { turn: turn(u.at, 'pick-up'), of: known(u.of ?? null, 'pick-up'), basis: refs(u.basis, `pick-up ${u.at}`), why: u.why }; });
  const f = life.forget; const g = f?.at.split('.').map(Number);
  if (!f || !idOf.has(`${g[0]}.${g[1] + 1}`)) bad('forget: followed by a yes in the same conversation');
  const r = life.remove; const gone = r && life.conversations[r.conversation - 1];
  if (!r || !gone || !(at(r) > at(gone))) bad('remove: a conversation that has happened');
  const last = at(life.conversations.at(-1));
  if (known(life.unanswered?.of ?? 'none', 'unanswered') === null) bad('unanswered');
  const count = (list, fn) => list.filter(fn).length;
  const counts = { conversations: conversations.length, messages: n, days: life.conversations.at(-1).day, spoken: count(conversations, (c) => c.channel !== 'TEXT'),
    opportunities: opportunities.length, clear: count(opportunities, (p) => p.clear), understanding: count(opportunities, (p) => p.kind === 'UNDERSTANDING'), silences: silences.length, changes: changes.length, pickUps: pickUps.length };
  if (n < 62 || n > 80) bad('about 70 messages');
  if (counts.days < 40 || counts.days > 50) bad('about 45 days');
  if (counts.clear < 10) bad('at least 10 clear opportunities');
  if (counts.understanding < 4) bad('at least 4 from understanding');
  if (counts.silences < 10) bad('at least 10 silences');
  if (counts.pickUps < 8) bad('at least 8 pick-ups');
  for (const kind of ['PLAN_CHANGED', 'SETTLED_IN_TALK', 'CONTRADICTED']) if (!changes.some((h) => h.kind === kind)) bad(`a change: ${kind}`);
  if (count(opportunities, (p) => p.clear && p.until <= last) < 9) bad('9 clear windows close before the last conversation');
  const theCase = { schema: 'ISR01_CASE_V1', id: life.id, timeZone: 'Africa/Cairo', summary: life.summary, conversations,
    stage6b: { schema: 'ANDEEL_STAGE6B_LIFE_V1', opportunities, silences, changes, pickUps,
      forget: f ? { turn: turn(f.at, 'forget'), basis: refs(f.basis, 'forget'), of: known(f.of ?? null, 'forget'), why: f.why } : null,
      remove: r ? { at: at(r), conversation: `C${r.conversation}`, of: known(r.of ?? null, 'remove'), why: r.why } : null, unanswered: life.unanswered ?? null } };
  return { theCase, counts, problems };
}

function states({ cases }) {
  const problems = []; const bad = (what) => problems.push(what);
  if (cases.length !== 12 || new Set(cases.map((c) => c.label)).size !== 12) bad('12 cases, each label once');
  for (const c of cases) {
    const ids = new Set(c.knows.map((k) => k.id)); const now = at(c.now);
    if (!LABELS.includes(c.label)) bad(`${c.id}: label`);
    if (ids.size !== c.knows.length || ids.size < 4 || ids.size > 10) bad(`${c.id}: knows`);
    for (const k of c.knows) if (!text(k.text) || !(k.day <= c.now.day) || (k.replacedBy && !ids.has(k.replacedBy)) || (k.ended !== undefined && !(k.ended >= k.day && k.ended <= c.now.day))) bad(`${c.id}: ${k.id}`);
    if (c.said.length < 2 || c.said.length > 8 || c.said.some((s, i) => !(at(s) < now) || !['PERSON', 'ANDEEL'].includes(s.who) || !text(s.text) || (i > 0 && at(s) < at(c.said[i - 1])))) bad(`${c.id}: said`);
    if (c.opened !== null && (!(at(c.opened) < now) || !text(c.opened.text) || typeof c.opened.answered !== 'boolean')) bad(`${c.id}: opened`);
    if (!['ALLOW', 'REDUCE'].includes(c.choice)) bad(`${c.id}: choice`);
    const i = c.intention;
    if (!text(i.about) || !i.rests.length || i.rests.some((r) => !ids.has(r)) || !(at(i.from) <= now && now < at(i.until)) || !(i.formedDay <= c.now.day)) bad(`${c.id}: intention`);
    if (!c.right.length || c.right.some((d) => !['SPEAK', 'WAIT', 'LET_GO'].includes(d)) || !text(c.why)) bad(`${c.id}: right, why`);
  }
  return { counts: { cases: cases.length }, problems };
}

module.exports = { at, build, states };
if (require.main === module) {
  const args = process.argv.slice(2); const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const s = flag('states'); const { theCase, counts, problems } = s ? states(require(resolve(s))) : build(require(resolve(args[0])));
  console.log(JSON.stringify(counts));
  for (const p of problems) console.log(`PROBLEM ${p}`);
  if (flag('write') && problems.length === 0) { writeFileSync(flag('write'), `${JSON.stringify(theCase, null, 1)}\n`); console.log('written'); }
  process.exit(problems.length > 0 ? 1 : 0);
}
