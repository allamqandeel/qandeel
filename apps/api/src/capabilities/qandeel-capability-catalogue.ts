/**
 * RECOVERY-01 Task 9 (WP-B, WP-D) — the ONE catalogue of what QANDEEL can do for the person.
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
 * The texts are model-facing English (Copy Gate rows CAP-01 … CAP-12 of the Task 9 implementation record). Nothing here
 * is shown to the person; the action labels the person sees are mobile copy.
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
  'OPEN_CONVERSATIONS', 'OPEN_MY_WORLD', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES',
  'SHARED_WORLD_INVITE', 'PUBLIC_DRAFT', 'REPLAY', 'VIDEO_EXPORT', 'OPEN_INTRODUCTIONS',
] as const;
export type QandeelActionKind = typeof QANDEEL_ACTION_KINDS[number];

export interface ActionFieldSpec {
  /** Free text in the person's language, trimmed, 1..max characters, no control characters. */
  readonly kind: 'TEXT';
  readonly max: number;
  readonly required: boolean;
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

export const QANDEEL_ACTION_SPECS: Readonly<Record<QandeelActionKind, QandeelActionSpec>> = {
  OPEN_CONVERSATIONS: { kind: 'OPEN_CONVERSATIONS', capability: 'CONVERSATION', class: 'NAVIGATION', params: {} },
  OPEN_MY_WORLD: { kind: 'OPEN_MY_WORLD', capability: 'MY_WORLD', class: 'NAVIGATION', params: {} },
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
    // Within the Public compose draft's own bounds (title ≤ 100, text ≤ 5000); the reply line keeps the text shorter.
    params: { title: { kind: 'TEXT', max: 100, required: true }, text: { kind: 'TEXT', max: 2000, required: true } },
  },
  REPLAY: {
    kind: 'REPLAY', capability: 'REPLAY', class: 'NAVIGATION',
    params: { part: { kind: 'CHOICE', values: ['whole', 'recent'], required: true }, exchanges: { kind: 'COUNT', min: 1, max: 20, required: false } },
  },
  VIDEO_EXPORT: {
    kind: 'VIDEO_EXPORT', capability: 'VIDEO_EXPORT', class: 'NAVIGATION',
    params: { part: { kind: 'CHOICE', values: ['whole', 'recent'], required: true }, exchanges: { kind: 'COUNT', min: 1, max: 20, required: false } },
  },
};

interface CapabilityEntry {
  readonly id: QandeelCapabilityId;
  /** One model-facing line: what it is, what it does for the person, how it works and how to reach it, its limits. */
  readonly knowledge: string;
  /** The model-facing description of the actions it offers ('' when none). */
  readonly actions: string;
  readonly state: (gates: CapabilityGateReading) => CapabilityState;
}

const always = (): CapabilityState => 'AVAILABLE';
const gate = (open: boolean): CapabilityState => (open ? 'AVAILABLE' : 'NOT_AVAILABLE');

const CATALOGUE: readonly CapabilityEntry[] = [
  {
    id: 'CONVERSATION', state: always,
    knowledge: 'This conversation, in writing or by voice note. Earlier conversations stay in the conversation list and can be continued at any time.',
    actions: 'OPEN_CONVERSATIONS opens the conversation list.',
  },
  {
    id: 'VOICE_NOTES', state: (g) => gate(g.voiceNotes),
    knowledge: 'The person can speak instead of typing and hear your reply in your own voice; Listen plays any written reply aloud. It needs their one-time consent to record.',
    actions: '',
  },
  {
    id: 'LIVE_CALL', state: (g) => gate(g.liveCall),
    knowledge: 'A live voice call with you, started from this conversation. What is said keeps forming their map during the call, and the call can be watched again later.',
    actions: '',
  },
  {
    id: 'MY_WORLD', state: always,
    knowledge: 'Their living map: the topics you have understood from their conversations, how they connect and develop over time, at five zoom levels; tapping a topic opens its analysis and evidence.',
    actions: 'OPEN_MY_WORLD opens their map.',
  },
  {
    id: 'UNDERSTANDING', state: always,
    knowledge: 'QANDEEL Understanding (فهم قنديل): your current understanding of the person — themes, important relationships, goals and decisions — each with why you see it that way, the evidence, alternatives and open points. They can talk to you about any item or say they see it differently, which puts it under review.',
    actions: 'OPEN_UNDERSTANDING opens it.',
  },
  {
    id: 'MEMORY', state: always,
    knowledge: 'What you carry forward from what they told you. They can ask you in conversation what you remember, correct something or ask you to forget it; there is no page for editing it.',
    actions: '',
  },
  {
    id: 'PREFERENCES', state: always,
    knowledge: 'Their standing reply preferences — language or dialect, reply length, humour, explanation style — set by asking you or in Settings.',
    actions: 'OPEN_REPLY_PREFERENCES opens them in Settings.',
  },
  {
    id: 'SHARED_WORLD', state: (g) => gate(g.sharedInvitation && g.sharedBirth),
    knowledge: 'A private space the person shares with people they choose, such as a partner, a family member or a colleague, where they talk together with you and you help each of them be heard. Nothing from this private conversation enters it unless they share it there. It begins when the other person accepts an invitation sent to their Shared ID (each person finds their own in Settings and gives it to the other); the World\'s name and purpose are agreed by its members.',
    actions: 'SHARED_WORLD_INVITE, optional fields name (up to 80 characters) and purpose (up to 500), opens the invitation with your suggested name and purpose beside it for them to edit and keep; the invitation itself carries only the other person\'s Shared ID, which they enter and send themselves, and the name and purpose are proposed inside the World once it begins.',
  },
  {
    // Public publishing is closed until the Stage 9 launch decision (PUBLICATION_NOT_OPEN); discussions follow the entry gate.
    id: 'PUBLIC_WORLD', state: (g) => gate(g.publicEntry),
    knowledge: 'Public discussions around topics people publish. Publishing their own topic is not released yet; they can already write a private draft of it.',
    actions: 'PUBLIC_DRAFT, fields title (up to 100 characters) and text (up to 2000), prepares a private draft they review and edit; nothing is published.',
  },
  {
    id: 'REPLAY', state: (g) => gate(g.replayCreation),
    knowledge: 'Watching a conversation again as it unfolded, with the map forming moment by moment: the whole conversation, one call, or a chosen part.',
    actions: 'REPLAY, field part: whole, or part: recent with exchanges: N (the last N exchanges before this one, 1 to 20), opens it ready to watch.',
  },
  {
    id: 'VIDEO_EXPORT', state: (g) => gate(g.replayCreation),
    knowledge: 'Turning a Replay into a video to keep or share.',
    actions: 'VIDEO_EXPORT, the same fields as REPLAY, opens that Replay with its video ready to create.',
  },
  {
    id: 'INTRODUCTIONS', state: (g) => gate(g.introductions),
    knowledge: 'Meeting new people through QANDEEL\'s introductions, private until both sides agree.',
    actions: 'OPEN_INTRODUCTIONS opens it.',
  },
];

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

/**
 * The model-facing capability knowledge with this person's current availability, one line per capability:
 *   `ID [STATE] — knowledge Actions: …` (Public adds that publishing is NOT_RELEASED).
 */
export function renderCapabilityKnowledge(states: Readonly<Record<QandeelCapabilityId, CapabilityState>>): string {
  const lines = CATALOGUE.map((entry) => {
    const state = states[entry.id] ?? 'UNKNOWN';
    const stateText = entry.id === 'PUBLIC_WORLD' ? `${state}; publishing NOT_RELEASED` : state;
    return `- ${entry.id} [${stateText}] — ${entry.knowledge}${entry.actions === '' ? '' : ` Actions: ${entry.actions}`}`;
  });
  return `<${CAPABILITY_CONTAINER}>\n${lines.join('\n')}\n</${CAPABILITY_CONTAINER}>`;
}
