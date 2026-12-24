// CTKL-01 Task 6 E — deterministic SIMULATED answers for the acceptance stage's zero-cost proof (operator-only; simulated mode
// only; registered into scripts/ctkl-01/simulated-openai.cjs's builder table by ctkl-acceptance.ts when the guard is in
// simulated mode, never otherwise). The generic schema synthesiser answers every array empty, which would leave the
// downstream production steps (CU -> focus -> Thread, intent -> candidate generation -> Reading persistence with
// relationships and retrieval keys) unexercised and the request count of a real run under-counted. These stand-ins give each
// role ONE plausible, schema-valid answer built from the request's own data so the PRODUCTION validators, commands and reads
// run end to end. They are not models and prove nothing about quality; the paid run answers that.
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Builder = (schema: Json, body: Json, data: string) => Json;

const tagged = (data: string, tag: string): Json => {
  const inner = new RegExp(`<${tag}>([\\s\\S]*)</${tag}>`, 'u').exec(data)?.[1];
  if (!inner) throw new Error(`simulated: no <${tag}> in the request`);
  return JSON.parse(inner);
};
/** FNV-1a of a text (deterministic; the simulated transport's own hash). */
const fnv1a = (text: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
};

export const ACCEPTANCE_SIMULATED_BUILDERS: Record<string, Builder> = {
  // One unit: the whole source text (a turn is one Conversational Unit).
  cu_segmentation: (_schema, _body, data) => {
    const source = tagged(data, 'conversational_unit_source');
    return { units: [{ text: String(source.sourceText), occurrence: 1 }] };
  },
  // A person's CU starts a focus (grounded on its own first words) or, when the session already has one, attends it; QANDEEL's
  // reply acknowledges the person's last CU and starts nothing.
  focus_resolution: (_schema, _body, data) => {
    const source = tagged(data, 'conversational_focus_source');
    const cu = source.currentCu;
    const base = { references: [], claimAttributions: [], topicRelations: null };
    if (cu.sourceRole !== 'USER') {
      const target = [...(source.priorCus ?? [])].reverse().find((p: Json) => p.sourceRole === 'USER')?.cuId ?? null;
      return { ...base, functions: ['ACKNOWLEDGE'], sequencePosition: 'RESPONSIVE', targetCuId: target,
        attention: { kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, groundingAnchor: null, reason: 'INCIDENTAL_OR_SUBORDINATE' } };
    }
    const text = String(cu.committedText);
    const functions = [/[?؟]\s*$/u.test(text.trim()) ? 'ASK' : 'INFORM_REPORT'];
    const existing = source.currentFocusCandidateId ?? source.focusCandidates?.[0]?.focusCandidateId ?? source.focusCandidates?.[0]?.id ?? null;
    if (existing) return { ...base, functions, sequencePosition: 'FOLLOW_UP', targetCuId: null,
      attention: { kind: 'ATTEND_EXISTING_FOCUS', existingFocusCandidateId: existing, groundingAnchor: null, reason: 'DIRECT_SUBJECT' } };
    const anchor = text.split(/\s+/u).slice(0, 4).join(' ');
    return { ...base, functions, sequencePosition: 'INITIATING', targetCuId: null,
      attention: { kind: 'START_NEW_FOCUS', existingFocusCandidateId: null, groundingAnchor: { text: anchor, occurrence: 1 }, reason: 'DIRECT_SUBJECT' } };
  },
  // A person's unit that starts a focus establishes it as a Thread by explicit selection (TE-01, its own first words), named
  // by them, related to the first topic the request shows (a stand-in for a cross-topic judgement).
  thread_establishment: (_schema, _body, data) => {
    const source = tagged(data, 'thread_establishment_source');
    const cu = source.currentCu;
    if (cu.sourceRole !== 'USER') return { decision: 'NO_ESTABLISHMENT', path: null, evidenceCuIds: [], explicitSelectionAnchor: null, topicName: null, relatedTopics: [] };
    const words = String(cu.committedText).split(/\s+/u);
    const known = (source.knownTopics ?? []) as Json[];
    const ref = known[0]?.topicRef ?? known[0]?.ref ?? known[0]?.id;
    return { decision: 'ESTABLISH_THREAD', path: 'TE-01', evidenceCuIds: [cu.cuId], explicitSelectionAnchor: { text: words.slice(0, 4).join(' '), occurrence: 1 },
      topicName: words.slice(0, 5).join(' ').replace(/[.,!?؟،]+$/u, '').slice(0, 60), relatedTopics: ref ? [{ topicRef: String(ref), relation: 'RELATED' }] : [] };
  },
  // ISR-01 Stage 2 (WP2.1): the ONE interpretation, the same stand-in reading as the three judges above gave together: a
  // person's unit attends the conversation's latest strand when there is one, else it is a new subject established by
  // explicit selection (TE-01, its own first words), named by them, with the unit as its gist; QANDEEL's unit has no subject.
  interpretation: (_schema, _body, data) => {
    const source = tagged(data, 'interpretation_source');
    // ISR-01 Stage 5, Step 2: the unified reading - each source is one whole unit, read by the same stand-in rule.
    const reading = Array.isArray(source.sources);
    if (reading) source.units = source.sources.map((text: Json, index: number) => ({ ref: `U${index + 1}`, ...text }));
    const strands = (source.strands ?? []) as Json[];
    const latest = strands.length > 0 ? String(strands[strands.length - 1].ref) : null;
    const units: Json[] = [];
    const subjects: Json[] = [];
    const signals: Json[] = [];
    let opened: string | null = null;
    let lastUser: string | null = null;
    // ISR-01 Stage 3 (prompt v6, the creation-time duplicate guard). The topics the request marked possiblySame. By default the
    // stand-in reads as before and, when it establishes, states a difference from every marked topic on its unit (accepted).
    // ISR01_SIM_DUPLICATE_GUARD=1 (an operator's simulated exercise of the guard, never a default): the item's first person
    // unit, when topics are marked, opens a new subject in one case of two even beside a strand, and the stand-in then gives
    // one of the three answers the guard decides between, chosen by the unit's words (deterministic; no criterion): it
    // ATTACHES to the nearest marked topic (TOPIC), establishes with differsFrom for every marked topic (accepted), or
    // establishes with none (the validator refuses; the subject stays an open strand).
    const marked = ((source.topics ?? []) as Json[]).filter((topic) => topic.possiblySame === true).map((topic) => String(topic.ref));
    const exercise = process.env.ISR01_SIM_DUPLICATE_GUARD === '1' && marked.length > 0;
    for (const unit of (source.units ?? []) as Json[]) {
      const text = String(unit.text);
      if (unit.speaker !== 'USER') {
        units.push({ unit: unit.ref, functions: ['ACKNOWLEDGE'], position: 'RESPONSIVE', replyTo: lastUser,
          subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'PROPOSED' } });
        continue;
      }
      lastUser = String(unit.ref);
      const functions = [/[?؟]\s*$/u.test(text.trim()) ? 'ASK' : 'INFORM_REPORT'];
      const words = text.split(/\s+/u);
      const quote = words.slice(0, 4).join(' ');
      const challenge = exercise && opened === null && units.every((u) => u.subject.kind === 'NONE') && fnv1a(text) % 2 === 0;
      if ((latest !== null || opened !== null) && !challenge) {
        const ref = opened ?? latest;
        units.push({ unit: unit.ref, functions, position: 'FOLLOW_UP', replyTo: null,
          subject: { kind: opened !== null ? 'NEW' : 'STRAND', ref, reason: 'DIRECT_SUBJECT', quote: null, owner: 'STATED' } });
        continue;
      }
      const shape = !exercise ? 'DIFFERS' : (['ATTACH', 'DIFFERS', 'ESTABLISH'] as const)[Math.floor(fnv1a(text) / 2) % 3];
      if (shape === 'ATTACH') {
        units.push({ unit: unit.ref, functions, position: 'FOLLOW_UP', replyTo: null, subject: { kind: 'TOPIC', ref: marked[0], reason: 'DIRECT_SUBJECT', quote: null, owner: 'STATED' } });
        continue;
      }
      opened = 'N1';
      units.push({ unit: unit.ref, functions, position: 'INITIATING', replyTo: null, subject: { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote, owner: 'STATED' } });
      subjects.push({ ref: 'N1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: [unit.ref], selectionQuote: quote,
        name: words.slice(0, 5).join(' ').replace(/[.,!?؟،]+$/u, '').slice(0, 60), gist: text.replace(/\s+/gu, ' ').trim().slice(0, 400), related: [],
        differsFrom: shape === 'DIFFERS' ? marked.map((topic) => ({ topic, units: [unit.ref] })) : [] });
      signals.push({ kind: 'SUBJECT_CLEAR', unit: unit.ref, subject: 'N1' });
    }
    if (reading) return { units: units.map((unit, index) => ({ ...unit, speaker: source.units[index].speaker, text: null, occurrence: 1 })), subjects: subjects.map((subject) => ({ continues: null, ...subject })),
      topicUpdates: [], topicCorrection: null, correctionAnswer: null, knownUpdates: [] };
    return { units, subjects, topicUpdates: [], signals };
  },
  // ISR-01 Stage 6A (0304): the disagreements of one call, each with its own decision. The simulated brain has nothing to add with
  // hindsight: a schema-valid NO-CHANGE answer (no topic entry, no reattribution; a reconciliation is left STILL_OPEN, the
  // one verdict that changes nothing and decides nothing).
  consolidation: (_schema, _body, data) => {
    const source = tagged(data, 'reconciliation_source');
    return { decisions: (source.disagreements ?? []).map((entry: Json) => ({ disagreement: entry.ref, verdict: 'STILL_OPEN', settledWith: null, topics: [], reattributions: [], openMatters: [] })) };
  },
  // A "why ... ?" message is a reflective intent over every eligible evidence item; anything else is not.
  hypothesis_intent_extraction: (_schema, _body, data) => {
    const request = tagged(data, 'intent_extraction_data');
    const text = String(request.currentUserText ?? '');
    if (!/\bwhy\b|ليه|understand/iu.test(text) || !(request.eligibleEvidence ?? []).length) return { reflectiveIntent: false, problemText: null, domain: null, selectedEvidenceIds: null };
    const domain = /work|ward|nurs|job|teach|manager/iu.test(text) ? 'WORK' : 'GENERAL';
    return { reflectiveIntent: true, problemText: text, domain: request.allowedDomains?.includes(domain) ? domain : request.allowedDomains?.[0] ?? 'GENERAL',
      selectedEvidenceIds: (request.eligibleEvidence as Json[]).slice(0, request.maxSelectedEvidence ?? 8).map((e) => e.evidenceId) };
  },
  // ONE Reading about the problem, supported by the first two evidence items, grounded on every offered subject, with three
  // retrieval keys, and - where the schema offers relatable Readings (Option R) - related to every one of them.
  hypothesis_candidate_generation: (schema, _body, data) => {
    const request = tagged(data, 'hypothesis_generation_data');
    const item = schema.properties.candidates.items;
    const enumOf = (p: string): string[] => item.properties?.[p]?.items?.enum ?? [];
    const problem = String(request.problem ?? '').replace(/[?؟]/gu, '').trim();
    const candidate: Json = {
      statement: `A recurring pattern may sit behind this: ${problem.slice(0, 140).trim()}`, type: 'INTERPRETIVE',
      domain: item.properties.domain.enum[0], scope: item.properties.scope.enum[0],
      supportingEvidenceIds: enumOf('supportingEvidenceIds').slice(0, 2), contradictingEvidenceIds: [], assumptions: [], disconfirmingConditions: [],
      retrievalKeys: problem.split(/\s+/u).filter((w) => w.length > 5).slice(0, 3), subjectGroundingHandles: enumOf('subjectGroundingHandles').slice(0, 8),
    };
    for (const key of item.required as string[]) if (!(key in candidate)) candidate[key] = enumOf(key).slice(0, 8);
    return { candidates: [candidate] };
  },
  // Each statement SENTENCE of the message is one current first-person fact (its own words; a question is none), as a real
  // capture keeps separate facts separate; a sentence naming a workplace is the EMPLOYER slot. Nothing known is ended (the
  // acceptance correction goes through the production Memory-command grammar instead).
  personal_understanding_capture: (schema, _body, data) => {
    const request = tagged(data, 'personal_understanding_data');
    const out: Json = { facts: [], context: [], commands: [], memories: [] };
    if (schema.required?.includes('confirmedKnown')) out.confirmedKnown = [];
    for (const sentence of String(request.currentUserText ?? '').match(/[^.!?؟]+[.!?؟]*/gu) ?? []) {
      const span = sentence.trim().replace(/[.!?؟،,]+$/u, '');
      if (!span || /[?؟]\s*$/u.test(sentence.trim())) continue;
      out.facts.push({ statement: span, span, from: [], owner: 'SELF', ownerBasis: 'IN_SPAN', evidence: null, personName: null, personRelation: null, polarity: 'AFFIRMED', modality: 'STATED',
        temporal: 'CURRENT', type: 'PERSONAL_FACT', slot: /\bwork (?:as|at)\b/iu.test(span) ? 'EMPLOYER' : null, importance: 'USEFUL', days: null,
        keys: span.split(/\s+/u).filter((w) => w.length > 4).slice(0, 4) });
    }
    return out;
  },
};

export function registerAcceptanceSimulatedBuilders(): string[] {
  const table = (globalThis as Json).__CTKL01_SIMULATED_BUILDERS__ as Record<string, Builder> | undefined;
  if (!table) throw new Error('simulated: scripts/ctkl-01/simulated-openai.cjs is not loaded');
  for (const [name, builder] of Object.entries(ACCEPTANCE_SIMULATED_BUILDERS)) table[name] = builder;
  return Object.keys(ACCEPTANCE_SIMULATED_BUILDERS);
}
