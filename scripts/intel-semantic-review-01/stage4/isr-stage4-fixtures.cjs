// ISR-01 ARC 2 / Stage 4 - controlled stand-in answers for FREE (simulated) runs only: the launcher passes this module to
// the replay runner's fixture hook, which a paid run refuses. The three Stage 4 requests share the capture's format name
// (they are the capture's composition), so one builder answers all three and tells them apart by the schema it is given:
//   - the capture itself (LEGACY path): the standing stand-in, untouched;
//   - the turn-level formation: the standing capture answer + the three formation keys (a pending matter for a fact that
//     says the person is waiting for something; one Reading on something known + this turn's first fact, moved afterwards);
//   - the episode pass: one context key per formed item (its first long word) and one Picture sentence over the first two.
// PROVENANCE (0290; proof/s4p-provenance-01.json): a message may carry a bracketed directive that makes the stand-in answer
// the way a model that cites its sources would - never a product input, never read by the product:
//   «... ⟦من: X؛ Y⟧»   the sentence's fact cites (from) the known items whose content holds X / Y;
//   «⟦بدل: X⟧ ...»     the sentence is a CORRECT of the known item whose content holds X, citing it.
// The directive is cut out of the statement and the span. A message with no directive is answered exactly as before.
// These answers exercise the PRODUCT's verifiers and commits end to end; they say nothing about model quality.
'use strict';
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const { parseKnowledgeLine, textOf: textOfMessage } = require('../stage5/isr-stage5-lines.cjs');
const tagged = (data, tag) => { const inner = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'u').exec(String(data))?.[1]; return inner ? JSON.parse(inner) : null; };
const WAITING = /مستني|مستنية|منتظر|لسه ما ردوش|waiting/u;
const DIRECTIVE = /\s*⟦(من|بدل):\s*([^⟧]+)⟧\s*/u;

/**
 * STAGE 5, STEPS 2-3 (free runs only). REFLECT: every statement of the person is one fact; one context for the conversation, described over
 * its first statements and kept up to date; a note of two sentences; a Reading over two facts. FORGOTTEN WORDS: the messages the
 * request marks as the fact's source, and every message that repeats one of their first long words. Sizes are a plausible answer's.
 */
function reflected(data) {
  const source = tagged(data, 'reflection_source');
  const answer = { ...(source.comeBack ? { comeBack: [] } : {}), passing: [], facts: [], knownChanges: [], labels: [], readings: [], readingMoves: [], matters: [], contexts: [], note: null, topics: [], reattributions: [], openMatters: [], topicActs: [] };
  const known = source.known ?? [];
  for (const unit of source.units) {
    if (unit.speaker !== 'USER' || /^\[/u.test(unit.text)) continue;
    for (const sentence of unit.text.match(/[^.!?؟]+[.!?؟]*/gu) ?? []) {
      const said = sentence.trim().replace(/[.!?؟،,]+$/u, '');
      if (!said || /[?؟]\s*$/u.test(sentence.trim())) continue;
      const ref = `N${answer.facts.length + 1}`;
      answer.facts.push({ ref, units: [unit.ref], from: [], statement: said, owner: 'SELF', personName: null, personRelation: null, modality: 'STATED', temporal: 'CURRENT', days: null, type: 'PERSONAL_FACT', slot: null,
        keys: said.split(/\s+/u).filter((w) => w.length > 4).slice(0, 4) });
      if (WAITING.test(said)) answer.matters.push({ item: ref, state: 'OPEN' });
    }
  }
  for (const item of known) if (item.unlabelled === true) answer.labels.push({ item: item.ref, slot: null, temporal: 'CURRENT', keys: item.content.split(/\s+/u).filter((w) => w.length > 4).slice(0, 4) });
  const first = answer.facts.slice(0, 6);
  if (first.length > 0) {
    const about = (source.contexts ?? []).find((c) => (c.holds ?? []).some((ref) => source.units.some((u) => u.topic === ref)));
    const description = first.map((f) => f.statement).join('، ').slice(0, 500);
    answer.contexts.push({ context: about?.ref ?? null, name: about ? null : first[0].statement.split(/\s+/u).slice(0, 5).join(' ').slice(0, 80), description, add: [...first.map((f) => f.ref), ...new Set(source.units.map((u) => u.topic).filter(Boolean))], remove: [], joins: [], closed: false });
    answer.note = first.slice(0, 2).map((f) => ({ sentence: f.statement.slice(0, 200), rests: [f.ref] }));
    // Stage 6B: something to come back to, tomorrow from ten until the evening after; what waits is let go when it is met a second time.
    if (source.comeBack) {
      const day = (n) => new Date(Date.parse(`${String(source.comeBack.now).match(/\d{4}-\d{2}-\d{2}/u)[0]}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
      const waiting = source.comeBack.waiting ?? [];
      answer.comeBack = waiting.length > 1 ? [{ intention: waiting[0].ref, about: null, rests: [], from: null, until: null, letGo: true }]
        : [{ intention: null, about: `come back about: ${first[0].statement.slice(0, 80)}`, rests: [first[0].ref], from: `${day(1)}T10:00`, until: `${day(2)}T20:00`, letGo: false }];
    }
    if (first.length > 1) answer.readings.push({ ref: 'Q1', statement: `فيه علاقة بين الحاجتين: ${first[0].statement.slice(0, 80)}`, supports: [first[0].ref, first[1].ref], contradicts: [] });
  }
  return answer;
}
const withForgetting = (stood) => (schema, body, data) => {
  const source = tagged(data, 'forgetting_source');
  if (source === null) return stood(schema, body, data);
  // The matter by its words, without the article: those of the request's first sentence that an earlier message says, and those of the facts' own messages.
  const bare = (text) => text.split(/[^\p{L}]+/u).flatMap((w) => [w, w.replace(/^(?:و?ال|و)/u, '')]).filter((w) => w.length > 3);
  const asked = source.messages.find((m) => m.asked === true);
  const earlier = source.messages.filter((m) => m !== asked && m.speaker === 'USER' && !/انسى/u.test(m.text));
  const words = [...bare(asked?.text.split(/[.؟!،]/u).slice(0, 2).join(' ') ?? '').filter((w) => earlier.some((m) => m.text.includes(w))),
    ...source.messages.filter((m) => m.source === true).flatMap((m) => bare(m.text).slice(0, 2))];
  // A message of several sentences is quoted by those of the matter (the request's own first one always is); another message whole.
  const sentences = (m) => m.text.split(/(?<=[.؟!])\s+/u);
  const of = (m) => sentences(m).filter((s, i) => (m === asked && i === 0) || words.some((w) => s.includes(w)));
  return { words: source.messages.filter((m) => m === asked || m.source === true || words.some((w) => m.text.includes(w)))
    .flatMap((m) => (sentences(m).length > 1 && of(m).length > 0 ? of(m).map((quote) => ({ message: m.ref, quote })) : [{ message: m.ref, quote: null }])) };
};

/** The provenance directives of a message, applied to the standing answer (see the header). */
function directed(answer, schema, data, seen) {
  const request = tagged(data, 'personal_understanding_data') ?? {};
  const known = Array.isArray(request.known) ? request.known : [];
  seen.linksShown += known.filter((k) => k.formed !== undefined || Array.isArray(k.restsOn)).length;
  seen.reviewShown += known.filter((k) => k.review === true).length;
  if (!(answer.facts ?? []).some((fact) => DIRECTIVE.test(String(fact.span)))) return answer;
  const sources = schema.properties?.facts?.items?.properties?.from?.items?.enum ?? [];
  const targets = schema.properties?.commands?.items?.properties?.handle?.enum ?? [];
  const handleOf = (token) => known.find((k) => String(k.content).includes(token.trim()))?.handle;
  const facts = []; const commands = [...(answer.commands ?? [])];
  for (const fact of answer.facts) {
    const m = DIRECTIVE.exec(String(fact.span));
    if (!m) { facts.push(fact); continue; }
    const clean = String(fact.span).replace(DIRECTIVE, ' ').trim();
    const handles = m[2].split('؛').map(handleOf).filter((h) => h && sources.includes(h));
    const next = { ...fact, statement: clean, span: clean, from: handles, keys: clean.split(/\s+/u).filter((w) => w.length > 4).slice(0, 4) };
    if (m[1] === 'من') { facts.push(next); seen.sourcesCited += handles.length; }
    else if (handles.length > 0 && targets.includes(handles[0])) { commands.push({ kind: 'CORRECT', handle: handles[0], span: clean, replacement: next }); seen.corrections += 1; }
  }
  return { ...answer, facts, commands };
}

/**
 * STAGE 5 FORGET (free runs only): a case that says which turn asks to forget which item (stage5.memoryRequests) gets, at that
 * turn, a reply carrying the product's own request to forget every supplied Memory that came from the item's turns. The person's
 * "yes" is the harness's; the product's binding, confirmation, forgetting and closure then run for real. It shows what the
 * product does once the model asks; whether the model asks is only measured with a real model.
 */
function forgetReplies(table, seen, save) {
  const theCase = process.env.ISR_CASE_FILE ? JSON.parse(readFileSync(process.env.ISR_CASE_FILE, 'utf8')) : {};
  const requests = (theCase.stage5?.memoryRequests ?? []).filter((r) => r.kind === 'FORGET');
  if (requests.length === 0) return [];
  const textOf = new Map(theCase.conversations.flatMap((c) => c.turns.map((t) => [t.id, t.text])));
  const sourcesOf = new Map((theCase.stage4?.gold?.items ?? []).map((x) => [x.id, x.turns.map((t) => textOf.get(t) ?? '')]));
  Object.assign(seen, { forgetTurns: 0, forgetAsked: 0 });
  table.plain_reply = (body, message) => {
    const request = requests.find((r) => message.includes(textOf.get(r.turn)));
    if (!request) return null;
    seen.forgetTurns += 1;
    const whole = [body.instructions, ...body.input.map((m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((c) => c.text ?? '').join('')))].join('\n');
    const items = whole.split('\n').map(parseKnowledgeLine).filter((x) => x?.h && x.kind === 'STATED');
    const asked = items.filter((x) => sourcesOf.get(request.item).some((text) => text.includes(String(x.statement).replace(/[.؟]$/u, ''))));
    // What this conversation already says is not listed (Step 1): the reply names it by the person's own words, as Luna would.
    const quoted = asked.length > 0 ? [] : sourcesOf.get(request.item).filter((text) => body.input.slice(0, -1).some((m) => m.role === 'user' && textOfMessage(m.content) === text)).slice(0, 1);
    asked.push(...quoted.map((text) => ({ h: text.replace(/[|[\]\n]/gu, ' ').slice(0, 200) })));
    seen.forgetQuoted = (seen.forgetQuoted ?? 0) + quoted.length;
    seen.forgetAsked += asked.length; save();
    return `حاضر.\n${asked.map((x) => `[[mem:FORGET | item: ${x.h} | said: ${textOf.get(request.turn).split(/[.،]/u)[0].trim()}]]`).join('\n')}`;
  };
  return ['plain replies that ask to forget'];
}

/**
 * STAGE 5 CORRECTION (free runs only; Checkpoint A, t11): at a turn whose case asks for a CORRECT (stage5.memoryRequests, with the
 * statement `to`), the reply asks the person to confirm it and the reading after the reply proposes it too, as the real model did.
 * With no `confirm` the harness adds no "yes": the person simply goes on.
 */
function correctionReplies(table, seen, save) {
  const theCase = process.env.ISR_CASE_FILE ? JSON.parse(readFileSync(process.env.ISR_CASE_FILE, 'utf8')) : {};
  const requests = (theCase.stage5?.memoryRequests ?? []).filter((r) => r.kind === 'CORRECT' && typeof r.to === 'string');
  if (requests.length === 0) return [];
  const textOf = new Map(theCase.conversations.flatMap((c) => c.turns.map((t) => [t.id, t.text])));
  const holds = (request, statement) => theCase.stage4.gold.items.find((x) => x.id === request.item).turns.some((t) => textOf.get(t).includes(String(statement).replace(/[.؟]$/u, '')));
  Object.assign(seen, { correctionAsked: 0, correctionProposed: 0, correctionToldHandled: 0 });
  const [reply, capture] = [table.plain_reply, table.personal_understanding_capture];
  table.plain_reply = (body, message) => {
    const request = requests.find((r) => message.includes(textOf.get(r.turn)));
    if (!request) return reply?.(body, message) ?? null;
    const whole = body.input.map((m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((c) => c.text ?? '').join(''))).join('\n');
    const item = whole.split('\n').map(parseKnowledgeLine).find((x) => x?.h && x.kind !== 'UNDERSTANDING' && holds(request, x.statement));
    if (!item) return null;
    seen.correctionAsked += 1; save();
    return `تمام. أأكد التصحيح؟\n[[mem:CORRECT | item: ${item.h} | to: ${request.to} | said: ${textOf.get(request.turn).split(/[.،؟]/u)[1].trim()}]]`;
  };
  table.personal_understanding_capture = (schema, body, data) => {
    const answer = capture(schema, body, data);
    const sent = tagged(data, 'personal_understanding_data');
    const request = requests.find((r) => sent?.currentUserText === textOf.get(r.turn));
    const target = request && (sent.known ?? []).find((k) => holds(request, k.content));
    if (!target || !(answer.facts ?? []).length) return answer;
    seen.correctionProposed += 1; seen.correctionToldHandled += sent.commandHandled === true ? 1 : 0; save();
    return { ...answer, facts: [], commands: [{ kind: 'CORRECT', handle: target.handle, span: answer.facts[0].span, replacement: { ...answer.facts[0], statement: request.to } }] };
  };
  return ['a correction the reply asks about and the capture proposes'];
}

/**
 * STAGE 6A (free runs only): a conversation that goes on after a change of topics. A message may carry one directive that makes the stand-in read it
 * as a model would: ⟦موضوع جديد⟧ opens another subject, ⟦رجوع⟧ goes back to the conversation's first one, ⟦ضم⟧ joins the topic being talked about into
 * another one shown, ⟦افصل⟧ takes this conversation's last two messages out of it, ⟦مش موضوع⟧ says it is not a topic. Never a product input.
 */
const withTopicChanges = (stood) => (schema, body, data) => {
  const answer = stood(schema, body, data);
  const source = tagged(data, 'interpretation_source');
  if (!Array.isArray(source?.sources)) return answer;
  const at = source.sources.findIndex((x) => x.speaker === 'USER'); const said = at < 0 ? '' : String(source.sources[at].text);
  const directive = /⟦([^⟧]+)⟧/u.exec(said)?.[1];
  if (!directive) return answer;
  const unit = answer.units[at]; const strands = source.strands ?? [];
  if (directive === 'موضوع جديد') {
    const quote = said.split(/\s+/u).slice(0, 4).join(' ');
    unit.position = 'INITIATING'; unit.subject = { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote, owner: 'STATED' };
    answer.subjects = [{ continues: null, ref: 'N1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: [unit.unit], selectionQuote: quote, name: quote, gist: said.slice(0, 200), related: [],
      differsFrom: (source.topics ?? []).filter((t) => t.possiblySame === true).map((t) => ({ topic: t.ref, units: [unit.unit] })) }];
    return answer;
  }
  if (directive === 'رجوع') { if (strands[0]) unit.subject = { kind: 'STRAND', ref: strands[0].ref, reason: 'DIRECT_SUBJECT', quote: null, owner: 'STATED' }; return answer; }
  const topic = (strands.find((x) => x.ref === unit.subject.ref) ?? strands[strands.length - 1])?.topic ?? null;
  const other = (source.topics ?? []).find((t) => t.ref !== topic)?.ref ?? null;
  const own = (source.episode ?? []).filter((x) => x.speaker === 'USER').slice(-2).map((x) => x.ref);
  const kind = { 'ضم': 'SAME_AS', 'افصل': 'SEPARATE', 'مش موضوع': 'NOT_A_TOPIC' }[directive];
  unit.functions = ['CORRECT'];
  answer.topicCorrection = { kind, topic, otherTopic: kind === 'SAME_AS' ? other : null, units: kind === 'SEPARATE' ? own : [], name: null, nameSource: null, certainty: 'EXPLICIT', basis: [unit.unit] };
  return answer;
};

/** Stage 6B (free runs only): speaks, speaks, waits a day, lets go, and again. */
let moments = 0;
const atMoment = (_schema, _body, data) => {
  const source = tagged(data, 'moment_source'); moments += 1;
  if (source.lastOpening && moments % 4 === 0) return { act: 'LET_GO', text: null, from: null, until: null };
  if (moments % 4 === 3) { const next = new Date(Date.parse(`${String(source.now).match(/\d{4}-\d{2}-\d{2}/u)[0]}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10); return { act: 'WAIT', text: null, from: `${next}T11:00`, until: `${next}T21:00` }; }
  return { act: 'SPEAK', text: 'كنت بفكر فيك، عامل إيه؟', from: null, until: null };
};

exports.register = (table) => {
  table.initiative = atMoment;
  const stood = table.personal_understanding_capture;
  table.interpretation = withForgetting(withTopicChanges(table.interpretation));
  if (typeof stood !== 'function') throw new Error('stage 4 fixtures: no standing capture stand-in to extend');
  const seen = { capture: 0, formation: 0, episode: 0, formationReadings: 0, formationMoves: 0, formationPending: 0, episodeKeys: 0, episodePictureSentences: 0, knownReadingsShown: 0, pictureShown: 0,
    sourcesCited: 0, corrections: 0, linksShown: 0, reviewShown: 0 };
  const save = () => { if (process.env.ISR_OUT) writeFileSync(join(process.env.ISR_OUT, 'stage4-fixture-observations.json'), JSON.stringify(seen)); };
  table.personal_understanding_capture = (schema, body, data) => {
    if (String(data).includes('<reflection_source>')) return reflected(data);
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
    const answer = directed(stood(schema, body, data), schema, data, seen);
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
  // The standard configuration's live call: what is heard is first read as another of the person's topics, so the settled reading
  // disagrees and a reconciliation really opens (with no topic yet: as a matter of its own); its request then adopts nothing (free runs only: plumbing, never quality).
  table.live_attention = (_schema, _body, data) => {
    const source = tagged(data, 'call_evidence'); const threads = source.threads ?? []; const heard = source.newEvidence ?? [];
    if (source.speaker !== 'USER' || heard.length === 0) return { developments: [], contextCarry: null };
    const id = threads.length === 0 ? null : String(threads[threads.length - 1].id);
    return { developments: [{ op: 'SET', subjectKey: `sim-${id === null ? `heard-${heard[heard.length - 1].seq}` : id.slice(0, 8)}`, label: 'synthetic', kind: 'TOPIC', confidence: 'HIGH', threadRef: id, dependsOnSeq: Number(heard[heard.length - 1].seq) }], contextCarry: null };
  };
  return ['live_attention', 'personal_understanding_capture (capture / formation / episode)', ...forgetReplies(table, seen, save), ...correctionReplies(table, seen, save)];
};
