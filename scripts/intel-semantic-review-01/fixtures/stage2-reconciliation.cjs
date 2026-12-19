// ISR-01 ARC 1 Stage 2 - controlled CONSOLIDATION answers for the non-vacuous reconciliation proof (simulated mode only; the
// launcher refuses --fixtures on a paid run). No model exists behind them and nothing here is a criterion of the product:
// they make the stand-in SAY each reconciliation verdict in turn, so the application's own consolidation worker carries
// every one of them through the real decision (server_decide_reconciliation_v1).
//
// The reconciliation items come from isr-call-harness.ts --stage2=reconcile: each scenario's live subject carries its own
// synthetic label, and the verdict is chosen by that label alone (the answer never reads an identifier: refs only).
//
//   RECONCILIATION scope, by the live subject's label
//     المشي على النيل       LIVE_ADOPTED    the unit is moved to the topic the live reading pointed at, resting on itself
//     مشي الصبح             DURABLE_STANDS  nothing
//     راحة الدماغ           BOTH_REFINED    the unit is moved to the live topic, which gets a new name and a new gist
//     موضوع لسه مش واضح     STILL_OPEN      nothing
//     المشي على الكورنيش    LIVE_ADOPTED    as the first - decided on a world that moved since the detection (see TOPIC)
//   TOPIC scope   nothing, except the topic whose own units speak of the corniche: it is RENAMED (the newer knowledge
//                 that lands between that call's detection and its decision: the work row is older than the item's).
//   every other scope   nothing.
// What each answer was SHOWN is counted in <ISR_OUT>/fixture-observations.json (counts and verdicts only).
'use strict';
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const tagged = (data, tag) => { const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'u').exec(String(data)); if (!m) throw new Error(`fixture: no ${tag}`); return JSON.parse(m[1]); };
const NOTHING = { verdict: null, topics: [], reattributions: [] };
const VERDICT_OF = Object.freeze({
  'المشي على النيل': 'LIVE_ADOPTED', 'مشي الصبح': 'DURABLE_STANDS', 'راحة الدماغ': 'BOTH_REFINED', 'موضوع لسه مش واضح': 'STILL_OPEN', 'المشي على الكورنيش': 'LIVE_ADOPTED',
  // 0275: the same item RECONSIDERED after its STALE refusal - re-based on the current world, where topic 1 carries the
  // name the consolidation gave it in between. Decided again, on that world.
  'مشي الكورنيش بالليل': 'LIVE_ADOPTED',
});

exports.register = (table) => {
  const seen = { reconciliations: 0, verdicts: {}, liveTopicShown: 0, unitsShown: 0, topicScopes: 0, renames: 0, otherScopes: 0 };
  const note = () => { if (process.env.ISR_OUT) writeFileSync(join(process.env.ISR_OUT, 'fixture-observations.json'), JSON.stringify(seen)); };
  table.consolidation = (_schema, _body, data) => {
    const source = tagged(data, 'consolidation_source');
    const units = source.units ?? [];
    if (source.scope === 'TOPIC') {
      seen.topicScopes += 1;
      const focus = (source.topics ?? []).find((topic) => topic.underConsolidation);
      const own = focus ? units.filter((unit) => unit.speaker === 'USER' && unit.topic === focus.ref) : [];
      const corniche = own.find((unit) => String(unit.text).includes('الكورنيش'));
      if (!corniche) { note(); return NOTHING; }
      seen.renames += 1; note();
      return { verdict: null, reattributions: [], topics: [{ topic: focus.ref, name: 'مشي الكورنيش بالليل', gist: null, relations: [], evidence: [{ unit: corniche.ref, owner: 'STATED' }] }] };
    }
    if (source.scope !== 'RECONCILIATION') { seen.otherScopes += 1; note(); return NOTHING; }
    const verdict = VERDICT_OF[source.live?.label] ?? 'STILL_OPEN';
    // The disputed unit: on a reconsidered item (0275) the units committed since are shown too, marked later.
    const unit = units.find((u) => u.speaker === 'USER' && u.later !== true);
    const live = source.live?.topic ?? null;
    seen.reconciliations += 1; seen.verdicts[verdict] = (seen.verdicts[verdict] ?? 0) + 1; seen.unitsShown += units.length; seen.liveTopicShown += live ? 1 : 0; note();
    if (verdict === 'DURABLE_STANDS' || verdict === 'STILL_OPEN' || !unit || !live) return { verdict: unit && live ? verdict : 'STILL_OPEN', topics: [], reattributions: [] };
    const evidence = [{ unit: unit.ref, owner: 'STATED' }];
    return { verdict, reattributions: [{ unit: unit.ref, to: live, evidence }],
      topics: verdict === 'BOTH_REFINED' ? [{ topic: live, name: 'المشي وراحة الدماغ', gist: 'المشي على النيل بيريح دماغه من ضغط الشغل', relations: [], evidence }] : [] };
  };
  return ['consolidation'];
};
