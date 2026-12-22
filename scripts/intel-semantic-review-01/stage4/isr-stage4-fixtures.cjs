// ISR-01 ARC 2 / Stage 4 - controlled stand-in answers for FREE (simulated) runs only: the launcher passes this module to
// the replay runner's fixture hook, which a paid run refuses. The three Stage 4 requests share the capture's format name
// (they are the capture's composition), so one builder answers all three and tells them apart by the schema it is given:
//   - the capture itself (LEGACY path): the standing stand-in, untouched;
//   - the turn-level formation: the standing capture answer + the three formation keys (a pending matter for a fact that
//     says the person is waiting for something; one Reading on something known + this turn's first fact, moved afterwards);
//   - the episode pass: one context key per formed item (its first long word) and one Picture sentence over the first two.
// These answers exercise the PRODUCT's verifiers and commits end to end; they say nothing about model quality.
'use strict';
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const tagged = (data, tag) => { const inner = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'u').exec(String(data))?.[1]; return inner ? JSON.parse(inner) : null; };
const WAITING = /مستني|مستنية|منتظر|لسه ما ردوش|waiting/u;

exports.register = (table) => {
  const stood = table.personal_understanding_capture;
  if (typeof stood !== 'function') throw new Error('stage 4 fixtures: no standing capture stand-in to extend');
  const seen = { capture: 0, formation: 0, episode: 0, formationReadings: 0, formationMoves: 0, formationPending: 0, episodeKeys: 0, episodePictureSentences: 0, knownReadingsShown: 0, pictureShown: 0 };
  const save = () => { if (process.env.ISR_OUT) writeFileSync(join(process.env.ISR_OUT, 'stage4-fixture-observations.json'), JSON.stringify(seen)); };
  table.personal_understanding_capture = (schema, body, data) => {
    const required = schema.required ?? [];
    if (required.includes('contextKeys')) {
      const material = tagged(data, 'knowledge_formation_data') ?? {};
      const formed = Array.isArray(material.formed) ? material.formed : [];
      const props = schema.properties;
      const keyed = formed.slice(0, props.contextKeys.maxItems ?? formed.length).map((item) => ({ ref: item.handle,
        keys: [(String(item.content ?? '').split(/\s+/u).find((w) => w.length > 3) ?? 'عام').toLowerCase().slice(0, 40)] }));
      const add = formed.length >= 2 && (props.picture.properties.add.maxItems ?? 0) > 0
        ? [{ sentence: `ملخص تجريبي: ${String(formed[0].content).slice(0, 80)}؛ ${String(formed[1].content).slice(0, 80)}`, rests: [formed[0].handle, formed[1].handle] }] : [];
      seen.episode += 1; seen.episodeKeys += keyed.length; seen.episodePictureSentences += add.length;
      seen.pictureShown += Array.isArray(material.picture) ? material.picture.length : 0;
      save();
      return { contextKeys: keyed, picture: { drop: [], add }, readings: [], readingMoves: [], pending: [] };
    }
    const answer = stood(schema, body, data);
    if (!required.includes('readings')) { seen.capture += 1; save(); return answer; }
    const props = schema.properties;
    const cited = props.pending.items.properties.ref.enum ?? [];
    const facts = (answer.facts ?? []).map((fact, i) => ({ fact, handle: `f${i + 1}` })).filter((x) => cited.includes(x.handle));
    const pending = facts.filter((x) => WAITING.test(String(x.fact.span))).slice(0, props.pending.maxItems ?? 0).map((x) => ({ ref: x.handle, state: 'OPEN' }));
    const reading = props.readings.items.properties;
    const shown = tagged(data, 'knowledge_formation_data')?.knownReadings ?? [];
    const known = cited.filter((handle) => /^k[0-9]+$/u.test(handle));
    // No Reading yet: one, resting on something already known and on this turn's first fact. Afterwards: the first known
    // Reading is moved by this turn's first fact (so both the forming and the moving commit are exercised).
    const readings = shown.length === 0 && facts.length >= 1 && known.length >= 1 && (props.readings.maxItems ?? 0) > 0
      ? [{ statement: `قراءة تجريبية: يبدو أن في حياته ما يربط بين أمرين ذكرهما (${String(facts[0].fact.span).slice(0, 60)})`, type: reading.type.enum[0], domain: reading.domain.enum[0], supports: [known[0], facts[0].handle], contradicts: [] }] : [];
    const move = props.readingMoves.items.properties;
    const readingMoves = shown.length > 0 && facts.length >= 1 && (props.readingMoves.maxItems ?? 0) > 0 && (move.handle.enum ?? []).includes(shown[0].handle)
      ? [{ handle: shown[0].handle, supports: [facts[0].handle], contradicts: [], standing: move.standing.enum[0] }] : [];
    seen.formation += 1; seen.formationReadings += readings.length; seen.formationMoves += readingMoves.length; seen.formationPending += pending.length;
    seen.knownReadingsShown += shown.length;
    save();
    return { ...answer, readings, readingMoves, pending };
  };
  return ['personal_understanding_capture (capture / formation / episode)'];
};
