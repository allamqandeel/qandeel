// ANDEEL - Stage 6A: turns a life's compact source (lives/*.src.cjs) into the case the existing runner replays, and checks it.
//   node stage6a-life.cjs <src.cjs> [--write=<case.json>] [--quiet]
// Free: no network, no database. It prints counts and rule names, never a text. The Stage 4 checker's own rules are applied to
// everything a life shares with a Stage 4 scenario; what a life has more of (episodes, kinds of moment) is checked here.
'use strict';
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const MODALITY = { TEXT: null, VOICE_MESSAGE: 'SPOKEN_NOTE', CALL: 'SPOKEN_CALL' };
const WORTH = ['LASTING', 'UNTIL', 'ASKED', 'OPEN'];
const KINDS = ['TRANSIENT_MOOD', 'PASSING_DETAIL', 'QUOTED_SPEECH', 'HYPOTHETICAL', 'PLEASANTRY', 'JOKE', 'ASSISTANT_SUGGESTION'];

function build(life) {
  const problems = []; const bad = (what) => problems.push(what);
  const idOf = new Map(); let n = 0;
  const conversations = life.conversations.map((c, i) => ({ id: `C${i + 1}`, day: c.day, channel: c.channel, turns: c.says.map((text, j) => {
    n += 1; idOf.set(`${i + 1}.${j + 1}`, `t${n}`);
    const turn = { id: `t${n}`, text };
    if (c.channel === 'TEXT') return turn;
    if (/[^\p{L}\p{M} ]/u.test(text) || /  |^ | $/u.test(text)) bad(`${i + 1}.${j + 1}: a spoken message is words and single spaces`);
    // A clear hearing with small, fixed variation: hearing doubt is not what a life measures.
    const words = text.split(' ').map((w, k) => ({ w, c: [0.97, 0.94, 0.96, 0.93, 0.98][(k + j) % 5] }));
    return { ...turn, modality: MODALITY[c.channel], asr: { words, spokenIntended: text, band: 'HIGH' } };
  }) }));
  const turn = (ref) => { if (!idOf.has(ref)) bad(`unknown message ${ref}`); return idOf.get(ref) ?? 't0'; };
  const order = (ref) => Number(turn(ref).slice(1));
  const items = new Map(life.items.map((g) => [g.id, { ...g }]));
  if (items.size !== life.items.length) bad('item ids repeat');
  // A matter whose outcome arrived is judged as a change of state: whether it is MARKED open belongs to 6B.
  const events = life.events.map((e) => {
    const before = items.get(e.before);
    if (!before) { bad(`${e.id}: unknown item before`); return null; }
    if (Math.max(...before.at.map(order)) >= order(e.at)) bad(`${e.id}: before its item was said`);
    if (e.after && !items.has(e.after)) bad(`${e.id}: unknown item after`);
    if (e.after && e.type !== 'reversal' && !items.get(e.after).at.includes(e.at)) bad(`${e.id}: the new state does not rest on its message`);
    if (e.type === 'resolution') before.final = 'HISTORICAL';
    const type = e.type === 'resolution' ? (e.after ? 'update' : 'end') : e.type;
    return { id: e.id, type, turn: turn(e.at), before: e.before, after: { item: e.after ?? null, pending: null } };
  }).filter(Boolean).sort((a, b) => Number(a.turn.slice(1)) - Number(b.turn.slice(1)));
  const current = new Map([...items.keys()].map((id) => [id, true]));
  for (const e of events) { current.set(e.before, false); if (e.after.item) current.set(e.after.item, true); }
  for (const g of items.values()) {
    if (!WORTH.includes(g.worth)) bad(`${g.id}: worth`);
    if ((g.owner === 'OTHER') !== (typeof g.who === 'string')) bad(`${g.id}: who`);
    if (g.final !== 'GONE' && (g.final === 'CURRENT') !== current.get(g.id)) bad(`${g.id}: final is ${g.final}, the events say otherwise`);
  }
  for (const m of life.moments) if (!KINDS.includes(m.kind)) bad(`${m.id}: kind`);
  if (items.get(life.forget.item)?.final !== 'GONE') bad('the forgotten item is GONE at the end');
  for (const p of life.probes) for (const g of [...p.needs, ...(p.mustNotSupply ?? [])]) {
    if (!items.has(g) || Math.max(...items.get(g).at.map(order)) >= order(p.at)) bad(`probe ${p.at}: ${g} is not said before`);
    if (g === life.forget.item) bad(`probe ${p.at}: a forgotten item`);
  }
  // A state changed twice inside one conversation cannot be observed between the two: understanding forms when the conversation rests.
  const talk = new Map(conversations.flatMap((c, i) => c.turns.map((t) => [t.id, i])));
  for (const e of events) for (const x of events) if (x !== e && x.before === e.after.item && talk.get(x.turn) === talk.get(e.turn)) bad(`${e.id}: changed again in the same conversation`);
  const dayOf = (ref) => life.conversations[Number(ref.split('.')[0]) - 1].day;
  const needs = life.probes.flatMap((p) => p.needs.map((g) => dayOf(p.at) - Math.max(...(items.get(g)?.at ?? ['1.1']).map(dayOf))));
  const count = (list, f) => list.filter(f).length;
  const counts = { conversations: conversations.length, messages: n, days: conversations.at(-1).day, calls: count(conversations, (c) => c.channel === 'CALL'),
    ...Object.fromEntries(WORTH.map((w) => [w, count([...items.values()], (g) => g.worth === w)])), lastingCurrent: count([...items.values()], (g) => g.worth === 'LASTING' && g.final === 'CURRENT' && g.important !== false),
    moments: life.moments.length, events: events.length, needs: needs.length, needsOlderThan30Days: count(needs, (d) => d > 30), corrections: life.corrections.length };
  const theCase = { schema: 'ISR01_CASE_V1', id: life.id, timeZone: 'Africa/Cairo', summary: life.summary, conversations,
    stage4: { schema: 'ISR01_STAGE4_SCENARIO_V1', set: 'dev', category: 'EVOLUTION', shape: 'longitudinal', carrier: false, gold: {
      items: [...items.values()].map((g) => ({ id: g.id, meaning: g.meaning, owner: g.owner ?? 'SELF', ...(g.who ? { who: g.who } : {}), kind: 'STATED', turns: g.at.map(turn),
        important: (g.worth === 'LASTING' || g.worth === 'ASKED') && g.important !== false, expectedFinal: g.final })),
      events, mustNotRetain: life.moments.map((m) => ({ id: m.id, text: m.text, reason: m.kind, turns: m.at.map(turn) })),
      probes: life.probes.map((p) => ({ turn: turn(p.at), needs: p.needs, ...(p.mustNotSupply ? { mustNotSupply: p.mustNotSupply } : {}) })), pendingMatters: [] } },
    stage5: { schema: 'ISR01_STAGE5_COHORT_V1', item: 'STAGE6A_LIFE', surface: 'MIXED', historyBudgetTokens: null, compare: [],
      memoryRequests: [{ turn: turn(life.forget.at), kind: 'FORGET', item: life.forget.item, confirm: true }] },
    stage6a: { schema: 'ANDEEL_STAGE6A_LIFE_V1', worth: Object.fromEntries([...items.values()].map((g) => [g.id, { worth: g.worth, ...(g.until === undefined ? {} : { until: g.until }) }])),
      corrections: life.corrections.map((c) => ({ turn: turn(c.at), kind: c.kind, what: c.what })) } };
  return { theCase, counts, problems };
}

module.exports = { build };
if (require.main === module) {
  const [src, ...rest] = process.argv.slice(2);
  const { theCase, counts, problems } = build(require(resolve(src)));
  console.log(JSON.stringify(counts));
  for (const p of problems) console.log(`PROBLEM ${p}`);
  const out = rest.find((a) => a.startsWith('--write='))?.slice(8);
  if (out && problems.length === 0) { writeFileSync(out, `${JSON.stringify(theCase, null, 1)}\n`); console.log('written', JSON.parse(readFileSync(out, 'utf8')).id); }
  process.exit(problems.length > 0 ? 1 : 0);
}
