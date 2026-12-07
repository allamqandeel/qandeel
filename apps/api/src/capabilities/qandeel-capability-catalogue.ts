/**
 * RECOVERY-01 Task 9 (WP-B, WP-D; v1.1 corrective round) — the ONE catalogue of what QANDEEL can do for the person.
 *
 * It is the single source two consumers read, so they can never disagree:
 *   - the model-facing capability knowledge (`renderCapabilityKnowledge`, inside `<qandeel_capabilities>`), and
 *   - the validator of the actions the brain prepares in its reply (`validateActionProposal`, reply-intents/reply-intents.ts).
 *
 * A capability is described in the person's terms (what it is for, how it works, how to reach it, its limits) and names
 * the action kinds the brain may prepare for it. Whether it is available to THIS person NOW is never written here: it is
 * read per turn from the existing launch authorities (`CapabilityAvailability`, migration 0233's composition of the
 * existing gates). A future service becomes known to QANDEEL by adding one entry here — no personality change.
 *
 * Two renderings of the same entries (D-T9-4B): FULL (Copy Gate rows CAP-01 … CAP-12) and COMPACT (rows CAP-C01 … CAP-C12
 * and CAP-C-VOCAB). Both are separated the same way: first what never changes for a person (what each capability is and
 * the action vocabulary), then what may change from turn to turn (this person's availability now and this conversation's
 * topics), so the stable part is a cacheable prefix. Neither selects capabilities per turn: every turn carries all of them
 * (no keyword selection, no second model call). The texts are model-facing English; nothing here is shown to the person.
 */

/** Every capability id; the order is the order the model reads them in. */
export const QANDEEL_CAPABILITY_IDS = [
  'CONVERSATION', 'VOICE_NOTES', 'LIVE_CALL', 'MY_WORLD', 'UNDERSTANDING', 'MEMORY', 'PREFERENCES',
  'SHARED_WORLD', 'PUBLIC_WORLD', 'REPLAY', 'VIDEO_EXPORT', 'INTRODUCTIONS',
] as const;
export type QandeelCapabilityId = typeof QANDEEL_CAPABILITY_IDS[number];

/**
 * The truth about one capability for this person now (directive §6 "capability truth"):
 *   AVAILABLE       implemented, enabled and open to this person;
 *   NOT_AVAILABLE   implemented, but its launch gate is closed for this person now (temporarily or until launch);
 *   NOT_RELEASED    not released to anyone yet (a closed Product decision, e.g. Public publishing before Stage 9);
 *   UNKNOWN         its authority could not be read this turn — never treated as available.
 */
export type CapabilityState = 'AVAILABLE' | 'NOT_AVAILABLE' | 'NOT_RELEASED' | 'UNKNOWN';

/** The per-turn availability read (0233 `read_my_qandeel_capability_availability_v1`), one boolean per existing gate. */
export interface CapabilityGateReading {
  readonly sharedInvitation: boolean;
  readonly sharedBirth: boolean;
  readonly replayCreation: boolean;
  readonly voiceNotes: boolean;
  readonly liveCall: boolean;
  readonly introductions: boolean;
  readonly publicEntry: boolean;
}

/** The action kinds the brain may prepare. Navigation opens a place; preparation carries drafted, reviewable content. */
export const QANDEEL_ACTION_KINDS = [
  'OPEN_CONVERSATIONS', 'OPEN_CONVERSATION', 'OPEN_MY_WORLD', 'OPEN_TOPIC', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES',
  'SHARED_WORLD_INVITE', 'PUBLIC_DRAFT', 'REPLAY', 'VIDEO_EXPORT', 'OPEN_INTRODUCTIONS',
] as const;
export type QandeelActionKind = typeof QANDEEL_ACTION_KINDS[number];

export interface ActionFieldSpec {
  /** Free text in the person's language, trimmed, 1..max characters, no control characters. */
  readonly kind: 'TEXT';
  readonly max: number;
  readonly required: boolean;
  /** v1.2 (FIX-2): paragraphs allowed — line breaks (LF), and no other control character. */
  readonly multiline?: boolean;
}
export interface ActionChoiceSpec {
  readonly kind: 'CHOICE';
  readonly values: readonly string[];
  readonly required: boolean;
}
export interface ActionCountSpec {
  readonly kind: 'COUNT';
  readonly min: number;
  readonly max: number;
  readonly required: boolean;
}
export type ActionParamSpec = ActionFieldSpec | ActionChoiceSpec | ActionCountSpec;

export interface QandeelActionSpec {
  readonly kind: QandeelActionKind;
  readonly capability: QandeelCapabilityId;
  /** NAVIGATION opens a place (no content); PREPARATION carries drafted content the person reviews before anything happens. */
  readonly class: 'NAVIGATION' | 'PREPARATION';
  readonly params: Readonly<Record<string, ActionParamSpec>>;
}

/**
 * A topic is named, never identified: the brain writes the name the person uses (or one of this conversation's topics as
 * listed), and the server resolves it against the person's own topics (0233 `resolve_topic_v1`). The bound is the topic
 * name's own (0198 / 0210: 1..60).
 */
const TOPIC_PARAMS = { topic: { kind: 'TEXT', max: 60, required: true } } as const;
const REPLAY_PARAMS = {
  // v1.2 (FIX-3): `choose` — the person's reference does not say which part; the person chooses it themselves.
  part: { kind: 'CHOICE', values: ['whole', 'recent', 'topic', 'choose'], required: true },
  exchanges: { kind: 'COUNT', min: 1, max: 20, required: false },
  topic: { kind: 'TEXT', max: 60, required: false },
  // Closure (R3a): the person's own words in this message that point to a recent or topic part (contextual references
  // allowed); the 0233 writer resolves the part only when they are in the message, and does not keep them.
  said: { kind: 'TEXT', max: 200, required: false },
} as const;

export const QANDEEL_ACTION_SPECS: Readonly<Record<QandeelActionKind, QandeelActionSpec>> = {
  OPEN_CONVERSATIONS: { kind: 'OPEN_CONVERSATIONS', capability: 'CONVERSATION', class: 'NAVIGATION', params: {} },
  OPEN_CONVERSATION: { kind: 'OPEN_CONVERSATION', capability: 'CONVERSATION', class: 'NAVIGATION', params: TOPIC_PARAMS },
  OPEN_MY_WORLD: { kind: 'OPEN_MY_WORLD', capability: 'MY_WORLD', class: 'NAVIGATION', params: {} },
  OPEN_TOPIC: { kind: 'OPEN_TOPIC', capability: 'MY_WORLD', class: 'NAVIGATION', params: TOPIC_PARAMS },
  OPEN_UNDERSTANDING: { kind: 'OPEN_UNDERSTANDING', capability: 'UNDERSTANDING', class: 'NAVIGATION', params: {} },
  OPEN_REPLY_PREFERENCES: { kind: 'OPEN_REPLY_PREFERENCES', capability: 'PREFERENCES', class: 'NAVIGATION', params: {} },
  OPEN_INTRODUCTIONS: { kind: 'OPEN_INTRODUCTIONS', capability: 'INTRODUCTIONS', class: 'NAVIGATION', params: {} },
  SHARED_WORLD_INVITE: {
    kind: 'SHARED_WORLD_INVITE', capability: 'SHARED_WORLD', class: 'PREPARATION',
    // The bounds of the World's own settings (0140: name ≤ 80, description ≤ 500), so the draft can become its settings.
    params: { name: { kind: 'TEXT', max: 80, required: false }, purpose: { kind: 'TEXT', max: 500, required: false } },
  },
  PUBLIC_DRAFT: {
    kind: 'PUBLIC_DRAFT', capability: 'PUBLIC_WORLD', class: 'PREPARATION',
    // Within the Public compose draft's own bounds (title ≤ 100, text ≤ 5000). v1.2 (FIX-2): the 2000-character draft
    // with paragraphs restored — the marker carries up to 2400 characters across lines (reply-intent-markup.ts).
    params: { title: { kind: 'TEXT', max: 100, required: true }, text: { kind: 'TEXT', max: 2000, required: true, multiline: true } },
  },
  REPLAY: { kind: 'REPLAY', capability: 'REPLAY', class: 'NAVIGATION', params: REPLAY_PARAMS },
  VIDEO_EXPORT: { kind: 'VIDEO_EXPORT', capability: 'VIDEO_EXPORT', class: 'NAVIGATION', params: REPLAY_PARAMS },
};

interface CapabilityEntry {
  readonly id: QandeelCapabilityId;
  /** FULL: one model-facing line — what it is, what it does for the person, how it works and how to reach it, its limits. */
  readonly knowledge: string;
  /** FULL: the model-facing description of the actions it offers ('' when none). */
  readonly actions: string;
  /** COMPACT: the same capability in as few words as keep it true (its actions live in the shared vocabulary). */
  readonly compact: string;
  readonly state: (gates: CapabilityGateReading) => CapabilityState;
}

const always = (): CapabilityState => 'AVAILABLE';
const gate = (open: boolean): CapabilityState => (open ? 'AVAILABLE' : 'NOT_AVAILABLE');

const CATALOGUE: readonly CapabilityEntry[] = [
  {
    id: 'CONVERSATION', state: always,
    knowledge: 'This conversation, in writing or by voice note. It is the person\'s own: no one else can join it or write in it (talking together with someone else and you is a Shared World). Earlier conversations stay in the conversation list and can be continued at any time.',
    actions: 'OPEN_CONVERSATIONS opens the conversation list. OPEN_CONVERSATION, field topic (a topic\'s name, as the person calls it or as this conversation\'s topics are listed below, up to 60 characters), opens the conversation in which that topic was discussed, at that point.',
    compact: 'this conversation, typed or by voice note, theirs alone (no one else can join it); earlier ones stay in the conversation list.',
  },
  {
    id: 'VOICE_NOTES', state: (g) => gate(g.voiceNotes),
    knowledge: 'The person can speak instead of typing and hear your reply in your own voice; Listen plays any written reply aloud. It needs their one-time consent to record.',
    actions: '',
    compact: 'speaking instead of typing and hearing your reply in your voice (one-time consent to record).',
  },
  {
    id: 'LIVE_CALL', state: (g) => gate(g.liveCall),
    knowledge: 'A live voice call with you, started from this conversation. What is said keeps forming their map during the call, and the call can be watched again later.',
    actions: '',
    compact: 'a live voice call with you from this conversation; it keeps forming their map and can be watched again.',
  },
  {
    id: 'MY_WORLD', state: always,
    knowledge: 'Their World (عالمي): the map of their whole Personal World across all their conversations. It zooms through five levels — the whole World, a topic, a conversation, an idea inside it, and the exact words it came from — so they can go from the big picture to the evidence. Separately, each conversation has its own analysis map that forms as they talk and covers that conversation only.',
    actions: 'OPEN_MY_WORLD opens their World. OPEN_TOPIC, field topic (as for OPEN_CONVERSATION), opens that topic in their World with its analysis and evidence.',
    compact: 'their World (عالمي), the map of all their conversations, zooming through five levels: the whole World, a topic, a conversation, an idea, the exact words; each conversation also has its own analysis map, of that conversation only.',
  },
  {
    id: 'UNDERSTANDING', state: always,
    knowledge: 'QANDEEL Understanding (فهم قنديل): your current understanding of the person — themes, important relationships, goals and decisions — each with why you see it that way, the evidence, alternatives and open points. They can talk to you about any item or say they see it differently, which puts it under review.',
    actions: 'OPEN_UNDERSTANDING opens it.',
    compact: 'QANDEEL Understanding (فهم قنديل), your current understanding of them, each item with its reasons and evidence; they can discuss or dispute any item.',
  },
  {
    id: 'MEMORY', state: always,
    knowledge: 'What you carry forward from what they told you. When they ask in conversation what you remember, or ask to correct or forget something, the app itself carries it out and answers them with what actually happened; so whenever you are the one replying, nothing was remembered, corrected or forgotten in this turn. Never say that something is forgotten, corrected or saved, and never promise that it will be: if they want that, tell them they can ask you directly to forget or correct that specific thing, and the app will say what it did. There is no page for editing it.',
    actions: '',
    compact: 'what you carry forward; when they ask what you remember, or to correct or forget something, the app does it and answers; when you are replying, nothing was changed this turn, so never say it was.',
  },
  {
    id: 'PREFERENCES', state: always,
    knowledge: 'Their standing reply preferences — language or dialect, reply length, humour, explanation style — set by asking you or in Settings.',
    actions: 'OPEN_REPLY_PREFERENCES opens them in Settings.',
    compact: 'their standing reply preferences (language, length, humour, explanation style), by asking you or in Settings.',
  },
  {
    id: 'SHARED_WORLD', state: (g) => gate(g.sharedInvitation && g.sharedBirth),
    knowledge: 'A private space the person shares with people they choose, such as a partner, a family member or a colleague, where they talk together with you and you help each of them be heard. Nothing from this private conversation enters it unless they share it there. It begins when the other person accepts an invitation sent to their Shared ID (each person finds their own in Settings and gives it to the other); the World\'s name and purpose are agreed by its members.',
    actions: 'SHARED_WORLD_INVITE, optional fields name (up to 80 characters) and purpose (up to 500), prepares it: the person reviews and edits your suggested name and purpose, enters the other person\'s Shared ID and sends the invitation themselves. The invitation carries only the Shared ID; their prepared name and purpose wait with them, and once the other person accepts they are offered to them as the World\'s settings proposal, for the members to agree on.',
    compact: 'a private space shared with people they choose, begun when the other person accepts an invitation to their Shared ID; nothing from this conversation enters it unless they share it; its name and purpose are agreed by its members.',
  },
  {
    // Public publishing is closed until the Stage 9 launch decision (PUBLICATION_NOT_OPEN); discussions follow the entry gate.
    id: 'PUBLIC_WORLD', state: (g) => gate(g.publicEntry),
    knowledge: 'Public discussions around topics people publish. Publishing their own topic is not released yet; they can already write a private draft of it.',
    actions: 'PUBLIC_DRAFT, fields title (up to 100 characters) and text (up to 2000; paragraphs allowed; never a | or a bracket in it; the opening the person continues), prepares a private draft they review and edit; nothing is published.',
    compact: 'public discussions around published topics; publishing their own is not released yet, a private draft is possible.',
  },
  {
    id: 'REPLAY', state: (g) => gate(g.replayCreation),
    knowledge: 'Watching a conversation again as it unfolded, with its map forming moment by moment: a whole conversation, one call, or a chosen part.',
    actions: 'REPLAY, field part: whole (this conversation); or part: recent with exchanges: N (the last N exchanges before this one, 1 to 20, never more than you have had); or part: topic with topic: that topic\'s name, as they say it or as listed (where that topic was discussed, in this conversation or another, found by the app in their own conversations). With recent or topic, add said: the person\'s own words in this message that point to that part, exactly as they wrote them, such as "the last three messages", "what we just said" or "the money part"; the app prepares the part only when those words are in their message. Use part: choose when their words could mean more than one part or you cannot tell which, so they choose it themselves. Never write an id, a time or a turn number, and never pick a part their words do not point to. When the app cannot find exactly that part, the person chooses it themselves, and you can say so.',
    compact: 'watching a conversation again with its map forming moment by moment: the whole, its recent exchanges, or the part about one topic.',
  },
  {
    id: 'VIDEO_EXPORT', state: (g) => gate(g.replayCreation),
    knowledge: 'Turning a Replay into a video to keep or share. The person starts the video themselves from that Replay; it is made on their phone, and they then choose whether to save it, share it or do nothing with it.',
    actions: 'VIDEO_EXPORT, the same fields as REPLAY, opens that Replay ready for them to start the video; nothing is made, saved or shared until they do.',
    compact: 'turning a Replay into a video the person starts themselves, made on their phone, then saved or shared only if they choose.',
  },
  {
    id: 'INTRODUCTIONS', state: (g) => gate(g.introductions),
    knowledge: 'Meeting new people through QANDEEL\'s introductions, private until both sides agree.',
    actions: 'OPEN_INTRODUCTIONS opens it.',
    compact: 'meeting new people through QANDEEL\'s introductions, private until both sides agree.',
  },
];

/**
 * The COMPACT rendering's action vocabulary (Copy Gate row CAP-C-VOCAB): every kind once, its fields and its effect, with
 * the rules that matter only when an action is prepared (grounded targets, the Shared continuity, nothing published).
 */
export const COMPACT_ACTION_VOCABULARY = [
  'Actions (KIND fields → what opens):',
  'OPEN_CONVERSATIONS → the conversation list. OPEN_CONVERSATION topic → the conversation where that topic was discussed. OPEN_MY_WORLD → their World. OPEN_TOPIC topic → that topic in their World. OPEN_UNDERSTANDING. OPEN_REPLY_PREFERENCES → Settings. OPEN_INTRODUCTIONS.',
  'SHARED_WORLD_INVITE name? (≤80) purpose? (≤500) → they edit your suggestion, enter the other person\'s Shared ID and send it themselves; the invitation carries only the Shared ID; the name and purpose wait with them and become the World\'s settings proposal once it is accepted.',
  'PUBLIC_DRAFT title (≤100) text (≤2000, paragraphs allowed, no | or brackets) → a private draft they continue; nothing is published.',
  'REPLAY part: whole | part: recent exchanges: 1-20 (before this one) | part: topic topic, each with said: the person\'s own words that point to it | part: choose (when their words could mean more than one part; they pick it) → ready to watch; VIDEO_EXPORT, the same → that Replay, where they start the video themselves. A topic is a name (≤60) as the person says it or as listed below, never an id, a time or a turn number; if the app cannot find exactly that part, the person chooses it.',
].join('\n');

/**
 * The availability every capability has when the gates could not be read this turn: a gated capability is UNKNOWN (never
 * AVAILABLE by default); one with no gate at all (the conversation, the map, Understanding, Memory, Preferences) stays
 * AVAILABLE, because no unread gate stands in front of it.
 */
export function unknownCapabilityStates(): Readonly<Record<QandeelCapabilityId, CapabilityState>> {
  return Object.fromEntries(CATALOGUE.map((entry) => [entry.id, entry.state === always ? 'AVAILABLE' : 'UNKNOWN'])) as Record<QandeelCapabilityId, CapabilityState>;
}

export function capabilityStates(gates: CapabilityGateReading): Readonly<Record<QandeelCapabilityId, CapabilityState>> {
  return Object.fromEntries(CATALOGUE.map((entry) => [entry.id, entry.state(gates)])) as Record<QandeelCapabilityId, CapabilityState>;
}

/** The data container the knowledge travels in (an internal container: never echoed, never released, never stored). */
export const CAPABILITY_CONTAINER = 'qandeel_capabilities';

export type CapabilityRendering = 'FULL' | 'COMPACT';
/** D-T9-4B: the rendering production uses, set by the full-versus-compact comparison recorded in the Task 9 record. */
export const SELECTED_CAPABILITY_RENDERING: CapabilityRendering = 'FULL';

/** At most this many of this conversation's topics are named (the 0233 availability read returns ≤ 8). */
export const MAX_TOPICS_NAMED = 8;
const TOPIC_TEXT = /^[^\u0000-\u001F\u007F-\u009F<>[\]{}«»]{1,60}$/u;

/**
 * The turn-varying tail, after everything stable: this person's availability now, grouped by state in catalogue order,
 * and the names of this conversation's topics (the person's own data, quoted as data; only well-formed names).
 */
function renderTurnState(states: Readonly<Record<QandeelCapabilityId, CapabilityState>>, topics: readonly string[]): string {
  const ids = (state: CapabilityState): string[] => QANDEEL_CAPABILITY_IDS.filter((id) => (states[id] ?? 'UNKNOWN') === state);
  const groups = (['AVAILABLE', 'NOT_AVAILABLE', 'UNKNOWN'] as const)
    .map((state) => [state, ids(state)] as const).filter(([, list]) => list.length > 0)
    .map(([state, list]) => `${state}: ${list.join(', ')}`);
  const named = topics.filter((topic) => TOPIC_TEXT.test(topic)).slice(0, MAX_TOPICS_NAMED);
  return [
    `For this person now — ${groups.join('; ')}; NOT_RELEASED: publishing on PUBLIC_WORLD.`,
    named.length === 0 ? 'Topics of this conversation: none yet.' : `Topics of this conversation, newest first: ${named.map((t) => `«${t}»`).join(' · ')}`,
  ].join('\n');
}

/**
 * The model-facing capability knowledge with this person's current availability and this conversation's topics.
 *   FULL     one line per capability, `ID — knowledge Actions: …`, then the turn's state.
 *   COMPACT  one short line per capability, `ID: …`, the shared action vocabulary, then the turn's state.
 * v1.2 (CI, the Integrated Brain hardening v2 C8): no capability line starts with "- " — that prefix is the Human
 * Intelligence instruction bullet, counted one per authorized instruction across the server guidance.
 */
export function renderCapabilityKnowledge(
  states: Readonly<Record<QandeelCapabilityId, CapabilityState>>,
  options: { readonly topics?: readonly string[]; readonly rendering?: CapabilityRendering } = {},
): string {
  const rendering = options.rendering ?? SELECTED_CAPABILITY_RENDERING;
  const stable = rendering === 'FULL'
    ? CATALOGUE.map((entry) => `${entry.id} — ${entry.knowledge}${entry.actions === '' ? '' : ` Actions: ${entry.actions}`}`).join('\n')
    : `${CATALOGUE.map((entry) => `${entry.id}: ${entry.compact}`).join('\n')}\n${COMPACT_ACTION_VOCABULARY}`;
  return `<${CAPABILITY_CONTAINER}>\n${stable}\n${renderTurnState(states, options.topics ?? [])}\n</${CAPABILITY_CONTAINER}>`;
}
