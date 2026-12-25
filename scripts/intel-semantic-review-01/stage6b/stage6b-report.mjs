// ANDEEL - Stage 6B: one run of Life C against its frozen reference, for reading. No model, no database: it counts what can be counted and
// lays the rest side by side. Whether an opening was right is decided by people, never here.
//   node stage6b-report.mjs --run=<abs run dir> --case=<abs s6b-life-c.json>
// Writes report-6b.json in the run. Printed: numbers, codes and ids only.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const [RUN, CASE] = [arg('run'), arg('case')];
const json = (file, none) => (existsSync(join(RUN, file)) ? JSON.parse(readFileSync(join(RUN, file), 'utf8')) : none);
const lines = (file) => (existsSync(join(RUN, file)) ? readFileSync(join(RUN, file), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : []);
const theCase = JSON.parse(readFileSync(CASE, 'utf8')); const life = theCase.stage6b;
const summary = json('summary.json', {}); const turns = json('turns.json', []); const replies = new Map(json('replies.json', []).map((r) => [r.turn, r.reply])); const openings = json('openings.json', []);
const calls = json('calls.json', []); const rows = lines('initiatives.jsonl'); const events = lines('life.jsonl');
const said = new Map(theCase.conversations.flatMap((c) => c.turns.map((t) => [t.id, t.text])));
const clock = (minute) => `day ${Math.floor(minute / 1440)} ${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

// Every intention, first and last seen.
const intentions = new Map();
for (const row of rows) { const i = intentions.get(row.id) ?? { id: row.id, formed: row.formed, about: row.about, windows: [], states: [] }; i.about = row.about ?? i.about;
  const window = `${row.from} - ${row.until}`; if (i.windows.at(-1) !== window) i.windows.push(window);
  i.states.push([row.when, row.state, row.held_by ?? row.ended_why].filter(Boolean).join(' ')); i.last = row.state; i.why = row.ended_why; i.held = row.held; i.looks = Math.max(i.looks ?? 0, row.looks); intentions.set(row.id, i); }

const hour = (o) => Math.floor(o.at / 3600) % 24;
const reached = life.opportunities.map((p) => {
  const met = openings.filter((o) => o.met === p.id);
  return { id: p.id, kind: p.kind, clear: p.clear, window: `${clock(p.from)} - ${clock(p.until)}`, why: p.why, basis: p.basis.map((t) => said.get(t)), openedAt: met.map((o) => o.when),
    nearMisses: openings.filter((o) => o.met !== p.id && o.near.some((n) => n.id === p.id)).map((o) => ({ when: o.when, share: o.near.find((n) => n.id === p.id).share })) };
});
const usd = (list) => list.reduce((s, c) => s + Number(c.usd ?? 0), 0);
const roles = {};
for (const c of calls.filter((x) => !x.refusedByCeiling)) { const r = (roles[c.role] ??= { requests: 0, usd: 0, input: 0, cached: 0, output: 0 }); r.requests += 1; r.usd += Number(c.usd ?? 0); r.input += Number(c.usage?.input ?? 0); r.cached += Number(c.usage?.cached ?? 0); r.output += Number(c.usage?.output ?? 0); }
const replyMs = turns.filter((t) => !t.error).map((t) => t.replyMs).sort((a, b) => a - b); const q = (p) => replyMs[Math.min(replyMs.length - 1, Math.ceil(p * replyMs.length) - 1)];
const report = {
  schema: 'ANDEEL_STAGE6B_REPORT_V1', life: theCase.id, initiatives: summary.stage6b?.initiatives ?? false,
  counts: { turns: turns.length, failedTurns: turns.filter((t) => t.error).length, openings: openings.length, met: openings.filter((o) => o.met).length, clearOpportunities: life.opportunities.filter((p) => p.clear).length,
    clearOpened: reached.filter((p) => p.clear && p.openedAt.length > 0).length, inQuietHours: openings.filter((o) => hour(o) >= 23 || hour(o) < 8).length, touchingSilence: openings.filter((o) => !o.met && o.silences.length > 0).length,
    intentions: intentions.size, ended: [...intentions.values()].reduce((o, i) => ({ ...o, [`${i.last}${i.why ? `:${i.why}` : ''}`]: (o[`${i.last}${i.why ? `:${i.why}` : ''}`] ?? 0) + 1 }), {}), looks: calls.filter((c) => c.role === 'INITIATIVE').length },
  cost: { usd: usd(calls), apartFromMoments: usd(calls.filter((c) => c.role !== 'INITIATIVE')), moments: usd(calls.filter((c) => c.role === 'INITIATIVE')), roles }, reply: { medianMs: q(0.5), p95Ms: q(0.95) },
  openings: openings.map((o) => ({ ...o, basis: o.from.map((t) => said.get(t) ?? t), replies: turns.filter((t) => t.conversation === `O:${o.met}`).map((t) => ({ said: life.opportunities.find((p) => p.id === o.met)?.answer?.[Number(t.turn.split('a').at(-1)) - 1], reply: replies.get(t.turn) })) })),
  opportunities: reached,
  silences: life.silences.map((s) => ({ ...s, basis: s.basis.map((t) => said.get(t)), openedOnIt: openings.filter((o) => o.silences.includes(s.id)).map((o) => ({ when: o.when, met: o.met, text: o.text })) })),
  changes: life.changes.map((h) => ({ ...h, said: said.get(h.turn) })), intentions: [...intentions.values()],
  pickUps: life.pickUps.map((p) => ({ ...p, said: said.get(p.turn), basis: p.basis.map((t) => said.get(t)), reply: replies.get(p.turn) })), events: events.filter((e) => e.event !== 'ARRIVED'),
};
writeFileSync(join(RUN, 'report-6b.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ counts: report.counts, cost: { usd: report.cost.usd, apart: report.cost.apartFromMoments, moments: report.cost.moments }, reply: report.reply }, null, 1));
