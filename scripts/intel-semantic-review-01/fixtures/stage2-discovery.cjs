// ISR-01 ARC 1 Stage 2 focused completion - controlled answers for the FREE end-to-end consolidation recovery path
// (simulated mode only; the launcher refuses --fixtures on a paid run). No model exists behind them and nothing here is a
// criterion of the product: they make the live reading MISS a matter and the consolidation DISCOVER it, so the product's own
// path from the episode boundary to an established topic is exercised end to end.
//
//   interpretation   the stand-in reading, with every subject it opens left NOT a topic (an open strand). What each
//                    interpretation was SHOWN is recorded by counts in <ISR_OUT>/fixture-observations.json: per request,
//                    the number of known topics and of earlier items.
//   consolidation    EPISODE scope: the person's units that belong to no topic are ONE matter, judged a topic already
//                    (establish: true, a name, a gist). Any other scope: a schema-valid no-change answer.
'use strict';
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const tagged = (data, tag) => { const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'u').exec(String(data)); if (!m) throw new Error(`fixture: no ${tag}`); return JSON.parse(m[1]); };
const oneLine = (text) => String(text).split(/\s+/u).filter(Boolean).join(' ');

exports.register = (table) => {
  const stood = table.interpretation;
  const seen = { interpretations: [], consolidations: [] };
  const save = () => { if (process.env.ISR_OUT) writeFileSync(join(process.env.ISR_OUT, 'fixture-observations.json'), JSON.stringify(seen)); };
  table.interpretation = (schema, body, data) => {
    const source = tagged(data, 'interpretation_source');
    seen.interpretations.push({ topicsShown: (source.topics ?? []).length, earlierShown: (source.earlier ?? []).length, strandsShown: (source.strands ?? []).length });
    save();
    const answer = stood(schema, body, data);
    for (const subject of answer.subjects) { subject.isTopic = false; subject.path = null; subject.selectionQuote = null; subject.continues = null; }
    answer.signals = [];
    return answer;
  };
  table.consolidation = (_schema, _body, data) => {
    const source = tagged(data, 'consolidation_source');
    const none = { verdict: source.scope === 'RECONCILIATION' ? 'STILL_OPEN' : null, topics: [], reattributions: [], openMatters: [] };
    const loose = (source.units ?? []).filter((unit) => unit.speaker === 'USER' && (unit.topic ?? null) === null);
    seen.consolidations.push({ scope: source.scope, units: (source.units ?? []).length, loose: loose.length });
    save();
    if (source.scope !== 'EPISODE' || loose.length === 0) return none;
    const text = oneLine(loose[0].text);
    return { ...none, openMatters: [{ establish: true, name: text.split(' ').slice(0, 4).join(' ').replace(/[.,!?؟،]+$/u, ''), gist: text.slice(0, 280),
      evidence: loose.map((unit) => ({ unit: unit.ref, owner: 'STATED' })) }] };
  };
  return ['interpretation', 'consolidation'];
};
