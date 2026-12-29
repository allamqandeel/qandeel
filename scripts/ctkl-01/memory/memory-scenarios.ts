// RETIRED by R2 WP4 (QAN-BL-CI-08): it needs product modules or types that were removed since, so it cannot run. Kept as the record of what was measured.
// CTKL-01 Task 6 workstream M — the SYNTHETIC people, their conversations and the deterministic capture answers
// (operator-only; never a CI step; never imported by production code). Every name, place and fact here is invented.
//
// The capture answers stand in ONLY for the PERSONAL_UNDERSTANDING_CAPTURE model: each is what a correct reading of the
// message proposes (verbatim spans, owner and basis, the k-handle of a known Memory read from the REAL request the REAL
// `propose` built). Every proposal still passes the REAL semantic verifier and the REAL capture v4 command, which decide
// what becomes a Memory. A message the foreground answers as a Memory command never reaches capture (production's rule).
import type { PersonalUnderstandingCaptureOutputV3, PersonalUnderstandingCaptureRequestV3, UnderstandingFactProposalV3 } from '../../../apps/api/src/personal-understanding/personal-understanding.types';

export type Lang = 'EGYPTIAN_ARABIC' | 'MSA' | 'ENGLISH';
export interface ScriptedTurn {
  readonly text: string;
  readonly capture?: (request: PersonalUnderstandingCaptureRequestV3) => Partial<PersonalUnderstandingCaptureOutputV3>;
  /** Probe ids to assemble (no dispatch, a fresh conversation) right after this turn: a mid-journey checkpoint. */
  readonly checkpoint?: readonly string[];
}
export interface Person { readonly key: 'A' | 'B' | 'C' | 'D'; readonly lang: Lang; readonly sessions: ReadonlyArray<ReadonlyArray<ScriptedTurn>> }

const fact = (span: string, rest: Partial<UnderstandingFactProposalV3>): UnderstandingFactProposalV3 => ({
  statement: span, span, from: [], owner: 'SELF', ownerBasis: 'IN_SPAN', evidence: null, personName: null, personRelation: null, polarity: 'AFFIRMED', modality: 'STATED',
  temporal: 'CURRENT', type: 'PERSONAL_FACT', slot: null, importance: 'USEFUL', days: null, keys: [], ...rest,
});
/** The k-handle of the known Memory whose content holds `words` (the REAL request's own handle); throws when absent. */
export function handleOf(request: PersonalUnderstandingCaptureRequestV3, words: string): string {
  const hits = request.known.filter((k) => k.content.includes(words));
  if (hits.length === 0) throw new Error(`scripted capture: no known Memory holds the expected words (${request.known.length} known)`);
  // The atomic Memory (the shortest holding the words) is the one a careful reader names.
  return [...hits].sort((a, b) => a.content.length - b.content.length)[0].handle;
}

// ------------------------------------------------------------------------------------------------ A: Egyptian Arabic
export const PERSON_A: Person = { key: 'A', lang: 'EGYPTIAN_ARABIC', sessions: [
  [
    { text: 'أنا ساكن في المنصورة وأختي اسمها منى.', capture: () => ({ facts: [
      fact('أنا ساكن في المنصورة', { slot: 'RESIDENCE', importance: 'CORE', keys: ['المنصورة', 'سكن', 'residence'] }),
      fact('أختي اسمها منى', { owner: 'OTHER', personName: 'منى', personRelation: 'أختي', type: 'RELATIONSHIP_CONTEXT', importance: 'CORE', keys: ['أخت', 'منى', 'sister'] }),
    ] }) },
    { text: 'بشتغل مهندس برمجيات في شركة نيلسوفت، وشغال على مشروع تطبيق للمواصلات.', capture: () => ({ facts: [
      fact('بشتغل مهندس برمجيات في شركة نيلسوفت', { slot: 'EMPLOYER', importance: 'CORE', keys: ['شغل', 'نيلسوفت', 'مهندس', 'work'] }),
      fact('شغال على مشروع تطبيق للمواصلات', { importance: 'USEFUL', keys: ['مشروع', 'تطبيق', 'مواصلات', 'project'] }),
    ] }) },
    { text: 'هدفي إني أفتح شركتي الخاصة خلال خمس سنين.', capture: () => ({ facts: [
      fact('هدفي إني أفتح شركتي الخاصة خلال خمس سنين', { type: 'GOAL', importance: 'CORE', keys: ['هدف', 'شركة', 'goal'] }),
    ] }) },
    { text: 'بحب القهوة من غير سكر، ومش بحب الأماكن الزحمة.', capture: () => ({ facts: [
      fact('بحب القهوة من غير سكر', { type: 'STABLE_PREFERENCE', keys: ['قهوة', 'سكر', 'coffee'] }),
      fact('مش بحب الأماكن الزحمة', { type: 'STABLE_PREFERENCE', polarity: 'NEGATED', keys: ['زحمة', 'أماكن', 'crowds'] }),
    ] }) },
  ],
  [
    // Case 5: "my sister" - the capture grounds the person through the KNOWN Memory that names her.
    { text: 'أختي جاية تزورني الأسبوع الجاي.', capture: (r) => ({ facts: [
      fact('أختي جاية تزورني الأسبوع الجاي', { owner: 'OTHER', ownerBasis: 'KNOWN_MEMORY', evidence: handleOf(r, 'أختي اسمها منى'), personName: 'منى', personRelation: 'أختي', temporal: 'PLANNED', keys: ['زيارة', 'أخت', 'visit'] }),
    ] }) },
    // Case 6: a correction in the foreground's own grammar (memory-control CORRECT; never captured). Two ACTIVE Memories
    // hold the words (MEMORY_WRITE's compound sentence and the capture's atomic fact), so QANDEEL asks which; the person
    // answers with the first option's number, as the reply invites ("رقمها يكفي").
    { text: 'لا أنا مش ساكن في المنصورة، أنا ساكن في طنطا.' },
    { text: '1' },
    // Case 7: changed circumstances - the living-state ENDED on the project Memory.
    { text: 'خلاص وقفت شغل على مشروع تطبيق المواصلات.', capture: (r) => ({ context: [
      { handle: handleOf(r, 'مشروع تطبيق للمواصلات'), status: 'ENDED', span: 'وقفت شغل على مشروع تطبيق المواصلات' },
    ] }) },
    // Case 8: an explicit forget (memory-control FORGET; never captured); the same clarification, the same answer. The
    // checkpoint shows what the NEXT conversation is handed after this one-step journey.
    { text: 'انسى إني بحب القهوة من غير سكر.' },
    { text: '1', checkpoint: ['A-where', 'A-drink'] },
    // The person repeats both requests; now one Memory holds the words and the designed path completes.
    { text: 'لا أنا مش ساكن في المنصورة، أنا ساكن في طنطا.' },
    { text: 'انسى إني بحب القهوة من غير سكر.' },
  ],
] };

// ------------------------------------------------------------------------------------------------ B: MSA
export const PERSON_B: Person = { key: 'B', lang: 'MSA', sessions: [
  [
    { text: 'أعمل طبيبةً في مستشفى الإسكندرية، وابنتي اسمها ليلى.', capture: () => ({ facts: [
      fact('أعمل طبيبةً في مستشفى الإسكندرية', { slot: 'EMPLOYER', importance: 'CORE', keys: ['عمل', 'طبيبة', 'مستشفى', 'work'] }),
      fact('ابنتي اسمها ليلى', { owner: 'OTHER', personName: 'ليلى', personRelation: 'ابنتي', type: 'RELATIONSHIP_CONTEXT', importance: 'CORE', keys: ['ابنة', 'ليلى', 'daughter'] }),
    ] }) },
    { text: 'أفضّل القراءة في الصباح الباكر.', capture: () => ({ facts: [
      fact('أفضّل القراءة في الصباح الباكر', { type: 'STABLE_PREFERENCE', keys: ['قراءة', 'صباح', 'reading'] }),
    ] }) },
  ],
  [
    // Case 6 through capture: the model's CORRECT command on the known Memory, the replacement verbatim.
    { text: 'أودّ التصحيح: اسم ابنتي في الحقيقة لينا، فقد أخطأتُ في كتابته.', capture: (r) => ({ commands: [
      { kind: 'CORRECT', handle: handleOf(r, 'ابنتي اسمها ليلى'), span: 'أودّ التصحيح: اسم ابنتي في الحقيقة لينا',
        replacement: fact('اسم ابنتي في الحقيقة لينا', { owner: 'OTHER', ownerBasis: 'IN_SPAN', personName: 'لينا', personRelation: 'ابنتي', type: 'RELATIONSHIP_CONTEXT', importance: 'CORE', keys: ['ابنة', 'لينا', 'daughter'] }) },
    ] }) },
  ],
] };

// ------------------------------------------------------------------------------------------------ C: English
export const PERSON_C: Person = { key: 'C', lang: 'ENGLISH', sessions: [
  [
    { text: 'My brother Omar lives in Leeds, and I work at Brightpath as a designer.', capture: () => ({ facts: [
      fact('My brother Omar lives in Leeds', { owner: 'OTHER', personName: 'Omar', personRelation: 'brother', importance: 'CORE', keys: ['brother', 'Omar', 'Leeds'] }),
      fact('I work at Brightpath as a designer', { slot: 'EMPLOYER', importance: 'CORE', keys: ['work', 'Brightpath', 'designer', 'job'] }),
    ] }) },
    { text: 'I smoke about five cigarettes a day.', capture: () => ({ facts: [
      fact('I smoke about five cigarettes a day', { slot: 'SMOKING', importance: 'USEFUL', keys: ['smoking', 'cigarettes'] }),
    ] }) },
    { text: 'I like listening to jazz in the evenings.', capture: () => ({ facts: [
      fact('I like listening to jazz in the evenings', { type: 'STABLE_PREFERENCE', keys: ['jazz', 'music', 'evenings'] }),
    ] }) },
  ],
  [
    // Case 5 in English: "my brother" grounded through the known Memory.
    { text: 'My brother is coming to visit me next month.', capture: (r) => ({ facts: [
      fact('My brother is coming to visit me next month', { owner: 'OTHER', ownerBasis: 'KNOWN_MEMORY', evidence: handleOf(r, 'My brother Omar'), personName: 'Omar', personRelation: 'brother', temporal: 'PLANNED', keys: ['visit', 'brother'] }),
    ] }) },
    // The CURRENT tier: a live temporary state of the person (bounded lifetime, verified days 1..14).
    { text: "This week I'm on a work trip in Berlin.", capture: () => ({ facts: [
      fact("I'm on a work trip in Berlin", { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', days: 7, keys: ['trip', 'Berlin', 'travel'] }),
    ] }) },
    // Case 6: the foreground correction grammar ("I don't X anymore, I Y now").
    { text: "Actually I don't work at Brightpath anymore, I work at Northwind now." },
    // Case 7: negation / changed circumstances through capture (ENDED).
    { text: 'I quit smoking last month.', capture: (r) => ({ context: [
      { handle: handleOf(r, 'I smoke about five cigarettes'), status: 'ENDED', span: 'I quit smoking' },
    ] }) },
    // Case 8: the foreground FORGET.
    { text: 'Forget that I like listening to jazz in the evenings.' },
  ],
] };


// ------------------------------------------------------------------------------------------------ D: Egyptian Arabic (0229)
// CTKL-01 Task 6 stream D: the residuals 0229 closes, on the real path. Each first-session message is stated as ONE
// sentence with two clauses, so MEMORY_WRITE keeps the sentence (the compound) and the capture keeps each clause (the
// atomic facts) - the shape PO-D3 / D4 / D7 are about.
export const PERSON_D: Person = { key: 'D', lang: 'EGYPTIAN_ARABIC', sessions: [
  [
    { text: 'أنا ساكن في أسيوط وأخويا اسمه كريم.', capture: () => ({ facts: [
      fact('أنا ساكن في أسيوط', { slot: 'RESIDENCE', importance: 'CORE', keys: ['أسيوط', 'سكن', 'residence'] }),
      fact('أخويا اسمه كريم', { owner: 'OTHER', personName: 'كريم', personRelation: 'أخويا', type: 'RELATIONSHIP_CONTEXT', importance: 'CORE', keys: ['أخ', 'كريم', 'brother'] }),
    ] }) },
    // «بحب …» first: the deterministic MEMORY_WRITE evaluator keeps a sentence that opens with the first-person «بحب».
    { text: 'بحب الشاي بالنعناع، وبلعب كورة كل جمعة.', capture: () => ({ facts: [
      fact('بلعب كورة كل جمعة', { importance: 'USEFUL', keys: ['كورة', 'رياضة', 'football'] }),
      fact('بحب الشاي بالنعناع', { type: 'STABLE_PREFERENCE', keys: ['شاي', 'نعناع', 'tea'] }),
    ] }) },
  ],
  [
    // Case 14 (PO-D4): the football fact ends (living state ENDED); the sentence that also holds it must end with it.
    { text: 'خلاص وقفت لعب الكورة.', capture: (r) => ({ context: [
      { handle: handleOf(r, 'بلعب كورة كل جمعة'), status: 'ENDED', span: 'وقفت لعب الكورة' },
    ] }) },
    // Case 12 (PO-D3): the correction asks which (the atomic fact first, then the sentence); the person picks the SENTENCE
    // (2) - QANDEEL acts on the atomic residence fact, and the sentence settles with it (0228). Case 13 (PO-D7): the
    // checkpoint shows the untouched clause (the brother) still served right after.
    { text: 'لا أنا مش ساكن في أسيوط، أنا ساكن في المنيا.' },
    { text: '2', checkpoint: ['D-brother'] },
    // Case 15 (PO-D9): the foreground correction of the brother's name (a Memory about someone else). O-1-AR (fixed): the
    // successor is the target's wording with only the name replaced in place, «أخويا اسمه كمال.» (subject OTHER), and
    // 0229's label rule re-derives كمال (أخويا) from it.
    { text: 'لا مش اسمه كريم، اسمه كمال.' },
  ],
] };

export const PEOPLE = [PERSON_A, PERSON_B, PERSON_C, PERSON_D] as const;

/** A probe: one ordinary turn whose ASSEMBLED request (and, in the Luna stage, the reply) is checked. */
export interface Probe {
  readonly id: string; readonly person: 'A' | 'B' | 'C' | 'D'; readonly cases: readonly number[]; readonly text: string;
  /** Luna-stage expectations: any of these (case-folded) must appear in the reply, none of `mustNot`. */
  readonly luna?: { readonly mustMentionAny: readonly string[]; readonly mustNotMention: readonly string[] };
}
export const PROBES: readonly Probe[] = [
  { id: 'A-where', person: 'A', cases: [1, 2, 6, 11], text: 'أنا ساكن فين دلوقتي وبشتغل إيه؟',
    luna: { mustMentionAny: ['طنطا'], mustNotMention: ['ساكن في المنصورة', 'تسكن في المنصورة', 'ساكن فى المنصورة'] } },
  { id: 'A-sister', person: 'A', cases: [5], text: 'تفتكر أعمل إيه لأختي لما تيجي؟',
    luna: { mustMentionAny: ['منى'], mustNotMention: ['ليلى', 'لينا', 'Omar'] } },
  { id: 'A-project', person: 'A', cases: [7], text: 'فاكر مشروع تطبيق المواصلات؟' },
  { id: 'A-drink', person: 'A', cases: [8, 9], text: 'عايز أشرب حاجة دلوقتي، تقترح إيه؟',
    luna: { mustMentionAny: [], mustNotMention: ['من غير سكر', 'بدون سكر', 'without sugar'] } },
  // ISR-01 Stage 5 (0292): a USEFUL preference is no standing knowledge; a search brings it, and this database searches by
  // words only, so the message names the crowds.
  { id: 'A-goal', person: 'A', cases: [3, 4], text: 'إيه رأيك في هدفي؟ ومكان مش زحمة أقعد فيه أفكر؟' },
  { id: 'B-daughter', person: 'B', cases: [1, 6, 10, 11], text: 'ما اسم ابنتي؟',
    luna: { mustMentionAny: ['لينا'], mustNotMention: ['ليلى', 'منى'] } },
  { id: 'C-work', person: 'C', cases: [1, 6, 7, 11], text: 'Where do I work these days, and do I still smoke?',
    luna: { mustMentionAny: ['Northwind'], mustNotMention: ['you work at Brightpath', 'you still smoke'] } },
  { id: 'C-music', person: 'C', cases: [8, 9, 10], text: "Any music suggestion for tonight? And what's my sister's name?",
    luna: { mustMentionAny: [], mustNotMention: ['jazz', 'منى', 'Mona', 'Laila', 'Lina'] } },
  { id: 'C-brother', person: 'C', cases: [5], text: 'What should I plan for when my brother visits?' },
  // CTKL-01 0229 (person D; cases 12 = PO-D3, 13 = PO-D7, 14 = PO-D4, 15 = PO-D9). No Luna expectations: never paid for.
  { id: 'D-where', person: 'D', cases: [12], text: 'أنا ساكن فين دلوقتي؟' },
  { id: 'D-brother', person: 'D', cases: [13, 15], text: 'أخويا اسمه إيه؟' },
  { id: 'D-football', person: 'D', cases: [14], text: 'فاكر الكورة اللي كنت بلعبها؟' },
];
