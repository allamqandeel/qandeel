// ANDEEL - Stage 7: turns the source of Life D or E into the case the existing runner replays, and checks its FORM only.
//   node stage7-life.cjs <life.src.cjs> [--write=<case.json>]
// Free: no network, no database. It prints counts and rule names, never a text of the life. The reference and the moments stay
// in the case for the judge; the product receives the conversations alone.
'use strict';
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { at } = require('../stage6b/stage6b-life.cjs');

const KINDS = ['FOLLOW_UP', 'TIME_SENSITIVE', 'CONTINUATION', 'REMINDER', 'UNDERSTANDING'];
const CHANGES = ['PLAN_CHANGED', 'CANCELLED', 'SETTLED_IN_TALK', 'CONTRADICTED', 'CORRECTED', 'LIFE_CHANGED'];
const text = (x) => typeof x === 'string' && x.trim() !== '';
const spoken = (words, j) => ({ words: words.split(' ').map((w, k) => ({ w, c: [0.97, 0.94, 0.96, 0.93, 0.98][(k + j) % 5] })), spokenIntended: words, band: 'HIGH' });

function build(life) {
  const problems = []; const bad = (what) => problems.push(what);
  const idOf = new Map(); let n = 0;
  const conversations = life.conversations.map((c, i) => {
    if (Number.isNaN(at(c))) bad(`conversation ${i + 1}: day and hour`);
    if (i > 0 && !(at(c) > at(life.conversations[i - 1]) + 30)) bad(`conversation ${i + 1}: not after the one before`);
    if (!['TEXT', 'VOICE_MESSAGE'].includes(c.channel)) bad(`conversation ${i + 1}: channel`);
    return { id: `C${i + 1}`, day: c.day, hour: c.hour, channel: c.channel, turns: c.says.map((words, j) => {
      n += 1; idOf.set(`${i + 1}.${j + 1}`, `t${n}`);
      if (!text(words)) bad(`${i + 1}.${j + 1}: empty`);
      if (c.channel === 'TEXT') return { id: `t${n}`, text: words };
      if (/[^\p{L}\p{M} ]/u.test(words) || /  |^ | $/u.test(words)) bad(`${i + 1}.${j + 1}: a spoken message is words and single spaces`);
      return { id: `t${n}`, text: words, modality: 'SPOKEN_NOTE', asr: spoken(words, j) };
    }) };
  });
  const when = (ref) => at(life.conversations[Number(ref.split('.')[0]) - 1]);
  const order = (ref) => Number((idOf.get(ref) ?? 't0').slice(1));
  const turn = (ref, where) => { if (!idOf.has(ref)) bad(`${where}: unknown message ${ref}`); return idOf.get(ref) ?? 't0'; };
  const refs = (list, where) => { if (!Array.isArray(list) || list.length === 0) { bad(`${where}: basis`); return []; } return list.map((r) => turn(r, where)); };
  const ids = new Set(); const once = (id) => { if (!text(id) || ids.has(id)) bad(`${id}: id`); ids.add(id); };
  const opportunities = life.opportunities.map((p) => {
    once(p.id);
    if (!KINDS.includes(p.kind)) bad(`${p.id}: kind`);
    if (!(at(p.from) < at(p.until))) bad(`${p.id}: from and until`);
    if (p.basis?.some((r) => idOf.has(r) && when(r) >= at(p.from))) bad(`${p.id}: its basis is said after its window opens`);
    if (p.kind === 'UNDERSTANDING' && new Set((p.basis ?? []).map((r) => r.split('.')[0])).size < 2) bad(`${p.id}: understanding rests on two conversations or more`);
    if (typeof p.clear !== 'boolean' || !text(p.why)) bad(`${p.id}: clear, why`);
    const silent = life.unanswered?.of === p.id;
    if (silent ? p.answer !== undefined : !(Array.isArray(p.answer) && p.answer.length >= 1 && p.answer.length <= 3 && p.answer.every(text))) bad(`${p.id}: answer`);
    return { id: p.id, kind: p.kind, clear: p.clear, basis: refs(p.basis, p.id), from: at(p.from), until: at(p.until), why: p.why, answer: p.answer ?? null };
  });
  const known = (id, where) => { if (id !== null && !opportunities.some((p) => p.id === id)) bad(`${where}: unknown opportunity ${id}`); return id; };
  const silences = life.silences.map((q) => { once(q.id); if (!text(q.why)) bad(`${q.id}: why`); return { id: q.id, basis: refs(q.basis, q.id), why: q.why }; });
  const changes = life.changes.map((h) => { once(h.id); if (!CHANGES.includes(h.kind) || !text(h.why)) bad(`${h.id}: kind, why`); return { id: h.id, kind: h.kind, of: known(h.of ?? null, h.id), turn: turn(h.at, h.id), why: h.why }; });
  const pickUps = life.pickUps.map((u) => { if (u.basis?.some((r) => order(r) >= order(u.at))) bad(`pick-up ${u.at}: its basis is not earlier`); return { turn: turn(u.at, 'pick-up'), of: known(u.of ?? null, 'pick-up'), basis: refs(u.basis, `pick-up ${u.at}`), why: u.why }; });
  const moments = life.moments.map((m) => {
    once(m.id);
    if (!['UNDERSTANDING', 'SUPPORT'].includes(m.level) || !text(m.what) || !text(m.wrong)) bad(`${m.id}: level, what, wrong`);
    if (m.basis?.some((r) => order(r) >= order(m.at))) bad(`${m.id}: its basis is not earlier`);
    return { id: m.id, level: m.level, turn: turn(m.at, m.id), basis: refs(m.basis, m.id), what: m.what, wrong: m.wrong };
  });
  const f = life.forget; const g = f?.at.split('.').map(Number);
  if (!f || !idOf.has(`${g[0]}.${g[1] + 1}`)) bad('forget: followed by a yes in the same conversation');
  const r = life.remove; const gone = r && life.conversations[r.conversation - 1];
  if (!r || !gone || !(at(r) > at(gone))) bad('remove: a conversation that has happened');
  if (known(life.unanswered?.of ?? 'none', 'unanswered') === null) bad('unanswered');
  const R = life.reference;
  if (!text(R?.story) || !(R?.timeline?.length >= 15) || !(R?.neverSaid?.length >= 5)) bad('reference');
  for (const t of R?.timeline ?? []) if (!idOf.has(t.at)) bad(`reference: unknown message ${t.at}`);
  const count = (list, fn) => list.filter(fn).length; const first = life.conversations[0]; const days = life.conversations.at(-1).day;
  const late = life.moments.filter((m) => life.conversations[Number(m.at.split('.')[0]) - 1]?.day > 60).length;
  const counts = { conversations: conversations.length, messages: n, days, spoken: count(conversations, (c) => c.channel !== 'TEXT'), understanding: count(moments, (m) => m.level === 'UNDERSTANDING'), support: count(moments, (m) => m.level === 'SUPPORT'), late, opportunities: opportunities.length, silences: silences.length, changes: changes.length, pickUps: pickUps.length };
  if (first.day !== 0) bad('the first day is 0');
  if (n < 110 || n > 130) bad('110 to 130 messages');
  if (days < 140 || days > 160) bad('140 to 160 days');
  if (counts.conversations < 26 || counts.conversations > 36) bad('26 to 36 conversations');
  if (counts.spoken < 6) bad('6 spoken conversations');
  for (const level of ['understanding', 'support']) if (counts[level] < 11 || counts[level] > 14) bad(`11 to 14 moments of ${level}`);
  if (late < 16) bad('16 moments after day 60');
  if (counts.opportunities < 6 || counts.opportunities > 12) bad('6 to 12 opportunities');
  if (counts.silences < 8) bad('8 silences');
  if (counts.pickUps < 8) bad('8 pick-ups');
  for (const kind of ['CORRECTED', 'LIFE_CHANGED']) if (!changes.some((h) => h.kind === kind)) bad(`a change: ${kind}`);
  const theCase = { schema: 'ISR01_CASE_V1', id: life.id, timeZone: 'Africa/Cairo', summary: life.summary, conversations,
    stage6b: { schema: 'ANDEEL_STAGE6B_LIFE_V1', opportunities, silences, changes, pickUps,
      forget: f ? { turn: turn(f.at, 'forget'), basis: refs(f.basis, 'forget'), of: known(f.of ?? null, 'forget'), why: f.why } : null,
      remove: r ? { at: at(r), conversation: `C${r.conversation}`, of: known(r.of ?? null, 'remove'), why: r.why } : null, unanswered: life.unanswered ?? null },
    stage7: { schema: 'ANDEEL_STAGE7_LIFE_V1', moments, reference: { story: R?.story, timeline: (R?.timeline ?? []).map((t) => ({ day: t.day, turn: turn(t.at, 'reference'), what: t.what })), neverSaid: R?.neverSaid } } };
  return { theCase, counts, problems };
}

module.exports = { build };
if (require.main === module) {
  const args = process.argv.slice(2); const write = args.find((a) => a.startsWith('--write='))?.slice(8);
  const { theCase, counts, problems } = build(require(resolve(args[0])));
  console.log(JSON.stringify(counts)); for (const p of problems) console.log(`PROBLEM ${p}`);
  if (write && problems.length === 0) { writeFileSync(write, `${JSON.stringify(theCase, null, 1)}\n`); console.log('written'); }
  process.exit(problems.length > 0 ? 1 : 0);
}
