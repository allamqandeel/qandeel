// ISR-01 ARC 1 Stage 2 corrective (9.8) - controlled answers for the FREE end-to-end ACTIVE run (simulated mode only; the
// launcher refuses --fixtures on a paid run). No model exists behind them and nothing here is a criterion of the product:
// they make the stand-in consolidation SAY something, so the grounded writers, the detachment and the worker are exercised.
//
//   interpretation               the stand-in reading unchanged, plus ONE signal (STATED_FACT) for each unit of the person
//                                that belongs to a subject and has none - so the topic is consolidated after every turn, not
//                                only when it is established. What each interpretation was SHOWN is counted (units, and the
//                                units marked as doubtfully heard) in <ISR_OUT>/fixture-observations.json: counts only.
//   consolidation, TOPIC scope   a rename and a gist of the topic under consolidation, each resting on the person's first
//                                unit on it; when the topic holds four or more of the person's units, the LAST one is
//                                moved to NO topic (9.3), resting on itself. (In cases/stage2-active-path.json that is the
//                                last turn of the first conversation, so the run itself never depends on what a session
//                                can still do after a detachment; isr-stage2-active-path.mjs asks that question apart.)
//   consolidation, ITEM scope   nothing with hindsight (a schema-valid no-change answer).
//   reconciliation               STILL_OPEN (decides nothing).
'use strict';
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const tagged = (data, tag) => { const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'u').exec(String(data)); if (!m) throw new Error(`fixture: no ${tag}`); return JSON.parse(m[1]); };
const oneLine = (text) => String(text).split(/\s+/u).filter(Boolean).join(' ');

exports.register = (table) => {
  const stood = table.interpretation;
  const seen = { interpretations: 0, unitsShown: 0, personUnitsShown: 0, doubtfulShown: 0 };
  table.interpretation = (schema, body, data) => {
    const units = tagged(data, 'interpretation_source').units ?? [];
    seen.interpretations += 1;
    seen.unitsShown += units.length;
    seen.personUnitsShown += units.filter((unit) => unit.speaker === 'USER').length;
    seen.doubtfulShown += units.filter((unit) => unit.hearingDoubtful === true).length;
    if (process.env.ISR_OUT) writeFileSync(join(process.env.ISR_OUT, 'fixture-observations.json'), JSON.stringify(seen));
    const answer = stood(schema, body, data);
    for (const unit of answer.units) {
      if (unit.subject.kind !== 'NONE' && !answer.signals.some((signal) => signal.unit === unit.unit)) answer.signals.push({ kind: 'STATED_FACT', unit: unit.unit, subject: unit.subject.ref });
    }
    return answer;
  };
  table.consolidation = (_schema, _body, data) => {
    const source = tagged(data, 'consolidation_source');
    if (source.scope === 'RECONCILIATION') return { verdict: 'STILL_OPEN', topics: [], reattributions: [] };
    const focus = (source.topics ?? []).find((topic) => topic.underConsolidation);
    if (source.scope !== 'TOPIC' || !focus) return { verdict: null, topics: [], reattributions: [] };
    const own = (source.units ?? []).filter((unit) => unit.speaker === 'USER' && unit.topic === focus.ref);
    if (own.length === 0) return { verdict: null, topics: [], reattributions: [] };
    const first = own[0];
    const words = oneLine(first.text).split(' ');
    const last = own.length >= 4 ? own[own.length - 1] : null;
    return { verdict: null,
      topics: [{ topic: focus.ref, name: words.slice(0, 3).join(' ').replace(/[.,!?؟،]+$/u, ''), gist: `${oneLine(first.text).slice(0, 280)} [${own.length}]`, relations: [],
        evidence: [{ unit: first.ref, owner: 'STATED' }] }],
      reattributions: last ? [{ unit: last.ref, to: 'NONE', evidence: [{ unit: last.ref, owner: 'STATED' }] }] : [] };
  };
  return ['interpretation', 'consolidation'];
};
