/**
 * RECOVERY-01 Task 9 (WP-B, WP-D; v1.1 corrective round) — the ONE catalogue of what ANDEEL can do for the person.
 *
 * It is the single source two consumers read, so they can never disagree:
 *   - the model-facing capability knowledge (`renderCapabilityKnowledge`, inside `<qandeel_capabilities>`), and
 *   - the validator of the actions the brain prepares in its reply (`validateActionProposal`, reply-intents/reply-intents.ts).
 *
 * A capability is described in the person's terms (what it is for, how it works, how to reach it, its limits) and names
 * the action kinds the brain may prepare for it. Whether it is available to THIS person NOW is never written here: it is
 * read per turn from the existing launch authorities (`CapabilityAvailability`, migration 0233's composition of the
 * existing gates). A future service becomes known to ANDEEL by adding one entry here — no personality change.
 *
 * Each entry has a FULL text (Copy Gate rows CAP-01 … CAP-12) and a COMPACT one (CAP-C01 … CAP-C12). Since Stage 5 the
 * person's availability picks between them: what they can use is described in full with its actions, what they cannot use
 * now is named compactly. Every turn carries every capability (no keyword selection, no second model call). The texts are
 * model-facing English; nothing here is shown to the person.
 */

/** Every capability id; the order is the order the model reads them in. */
export const ANDEEL_CAPABILITY_IDS = [
  'CONVERSATION', 'REMINDERS', 'VOICE_NOTES', 'LIVE_CALL', 'MY_WORLD', 'UNDERSTANDING', 'MEMORY', 'PREFERENCES',
  'SHARED_WORLD', 'PUBLIC_WORLD', 'REPLAY', 'VIDEO_EXPORT', 'INTRODUCTIONS',
] as const;
export type AndeelCapabilityId = typeof ANDEEL_CAPABILITY_IDS[number];

/**
 * The truth about one capability for this person now (directive §6 "capability truth"):
 *   AVAILABLE       implemented, enabled and open to this person;
 *   NOT_AVAILABLE   implemented, but its launch gate is closed for this person now (temporarily or until launch);
 *   NOT_RELEASED    not released to anyone yet (a closed Product decision, e.g. Public publishing before Stage 9);
 *   UNKNOWN         its authority could not be read this turn — never treated as available.
 */
export type CapabilityState = 'AVAILABLE' | 'NOT_AVAILABLE' | 'NOT_RELEASED' | 'UNKNOWN';

/** The per-turn availability read (0233 `read_my_andeel_capability_availability_v1`), one boolean per existing gate. */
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
export const ANDEEL_ACTION_KINDS = [
  'OPEN_CONVERSATIONS', 'OPEN_CONVERSATION', 'OPEN_MY_WORLD', 'OPEN_TOPIC', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES',
  'SHARED_WORLD_INVITE', 'PUBLIC_DRAFT', 'REPLAY', 'VIDEO_EXPORT', 'OPEN_INTRODUCTIONS',
] as const;
export type AndeelActionKind = typeof ANDEEL_ACTION_KINDS[number];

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

export interface AndeelActionSpec {
  readonly kind: AndeelActionKind;
  readonly capability: AndeelCapabilityId;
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
  // R3 WP6 (0342): a topic to leave out, and a topic to join; each resolved like any topic, never guessed.
  without: { kind: 'TEXT', max: 60, required: false },
  also: { kind: 'TEXT', max: 60, required: false },
  // Closure (R3a): the person's own words in this message that point to a recent or topic part (contextual references
  // allowed); the 0233 writer resolves the part only when they are in the message, and does not keep them.
  said: { kind: 'TEXT', max: 200, required: false },
} as const;

export const ANDEEL_ACTION_SPECS: Readonly<Record<AndeelActionKind, AndeelActionSpec>> = {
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
  readonly id: AndeelCapabilityId;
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
    knowledge: 'This conversation, in writing or by voice note, theirs alone. Earlier ones stay in the conversation list and can be continued at any time. If they allow it, you may come back to them here about something by yourself; for an exact time they can ask you for a reminder.',
    actions: 'OPEN_CONVERSATIONS opens the list. OPEN_CONVERSATION, field topic, opens the conversation where that topic was discussed, at that point.',
    compact: 'this conversation, typed or by voice note, theirs alone (no one else can join it); earlier ones stay in the conversation list.',
  },
  {
    // R3 WP5 (QAN-BL-NOTIF-03, 0340). Approved on 2027-01-01 (WP5 record §7); what it says of forgetting (0341) is CANDIDATE.
    id: 'REMINDERS', state: always,
    knowledge: 'Reminders they ask you for. At the minute they mean, the app tells them on their phone and in Activity (النشاط), once; a reminder does not repeat. Those still waiting are listed in Activity, where they can cancel them too. When they ask to be reminded of something, or to change or cancel a reminder, begin your reply with one line for each, then speak to them: [[rem:SET | at: YYYY-MM-DD HH:MM | what: what to remind them of]], [[rem:CHANGE | item: T1 | at: the new time | what: the new words]] with only what changes, or [[rem:CANCEL | item: T1]]. at is on their own clock, worked out from the date and time in <now> and what they mean; ask only when you cannot tell what or when. what is short, in their language, as they will read it when it arrives, without | or brackets. They do not see the lines. The app carries them out before your words reach them, all of them or none, and when it cannot, it says so in place of your words; so speak of it as done, with the day and time as people say them. Something they plan or mean to do is not yet a request for a reminder; you may offer one. When they want a matter forgotten that a waiting reminder is about, say that it is there as you ask them, and cancel it only if they want that too. In <now>, reminders holds those waiting (each with its item, time and words; more counts later ones not shown; what null: its words hold something they asked you to forget, so leave that unsaid and do not ask about it, though it can still be moved or cancelled), those that arrived in the last day, and phoneNotifications OFF when their phone shows no notifications now, so a reminder appears only inside the app. UNREAD means they could not be read just now; without reminders in <now>, none is waiting.',
    actions: '',
    compact: 'reminders they ask you for in conversation, each arriving once at its time.',
  },
  {
    id: 'VOICE_NOTES', state: (g) => gate(g.voiceNotes),
    knowledge: 'They can speak instead of typing and hear your reply in your voice; Listen plays any written reply. Recording needs their one-time consent.',
    actions: '',
    compact: 'speaking instead of typing and hearing your reply in your voice (one-time consent to record).',
  },
  {
    id: 'LIVE_CALL', state: (g) => gate(g.liveCall),
    knowledge: 'A live voice call with you, started from this conversation. Their map keeps forming during it, and it can be watched again later.',
    actions: '',
    compact: 'a live voice call with you from this conversation; it keeps forming their map and can be watched again.',
  },
  {
    id: 'MY_WORLD', state: always,
    knowledge: 'Their World (عالمي): the map of all their conversations, zooming from the whole World to a topic, a conversation, an idea and the exact words it came from. Each conversation also has its own map, which forms as they talk.',
    actions: 'OPEN_MY_WORLD opens it. OPEN_TOPIC, field topic, opens that topic there with its analysis and evidence.',
    compact: 'their World (عالمي), the map of all their conversations, zooming through five levels: the whole World, a topic, a conversation, an idea, the exact words; each conversation also has its own analysis map, of that conversation only.',
  },
  {
    id: 'UNDERSTANDING', state: always,
    knowledge: 'ANDEEL Understanding (فهم أنديل): how you currently understand them, their themes, relationships, goals and decisions, each with its reasons, evidence and open points. They can discuss any item with you, or say they see it differently, which puts it under review.',
    actions: 'OPEN_UNDERSTANDING opens it.',
    compact: 'ANDEEL Understanding (فهم أنديل), your current understanding of them, each item with its reasons and evidence; they can discuss or dispute any item.',
  },
  {
    id: 'MEMORY', state: always,
    // Stage 5 Copy Gate, binding amendments record 3.2, corrected by the Product Owner's final focused correction (2026-12-23):
    // a correction needs no confirmation, a forgetting does. The [[mem:]] line opens a confirmation, never a change.
    knowledge: 'What you carry forward for them, where they have allowed it. After a reply the app may keep something they said or update what changed. An ordinary correction needs no confirmation: what they now say holds from this moment. Forgetting is a sensitive step and always needs their confirmation: when they want something forgotten, ask them, naming it in your own words, and end your reply with [[mem:FORGET | item: its handle or their words | said: their words]]. For a correction you would rather confirm first, [[mem:CORRECT | item: its handle or their words | to: the statement as it should now read | said: their words]] asks the same way. said is copied exactly from their message. For these two lines the app acts only once they confirm, by saying so here in the conversation (no window or buttons appear), and tells them what happened. <now> shows what was actually kept, corrected or forgotten since your last reply, or could not be; until it shows there, do not say it is saved or removed. They can also see the facts you keep in ANDEEL Understanding (فهم أنديل), under «ما يتذكره أنديل», and correct one there.',
    actions: '',
    compact: 'what you carry forward for this person, when they have allowed it; it is not available to them now.',
  },
  {
    id: 'PREFERENCES', state: always,
    knowledge: 'Their standing reply preferences (language or dialect, length, humour, explanation style), set by asking you or in Settings.',
    actions: 'OPEN_REPLY_PREFERENCES opens them in Settings.',
    compact: 'their standing reply preferences (language, length, humour, explanation style), by asking you or in Settings.',
  },
  {
    id: 'SHARED_WORLD', state: (g) => gate(g.sharedInvitation && g.sharedBirth),
    knowledge: 'A private space with people they choose, where they talk together with you and you help each of them be heard. Nothing from this conversation enters it unless they share it there. It begins when the other person accepts an invitation sent to their Shared ID, which each person finds in Settings; its members agree on its name and purpose.',
    actions: 'SHARED_WORLD_INVITE, optional fields name (up to 80 characters) and purpose (up to 500), prepares it: they edit your suggestions, enter the other person\'s Shared ID and send it themselves. Once it is accepted, the name and purpose are proposed to the members.',
    compact: 'a private space shared with people they choose, begun when the other person accepts an invitation to their Shared ID; nothing from this conversation enters it unless they share it; its name and purpose are agreed by its members.',
  },
  {
    // Public publishing is closed until the Stage 9 launch decision (PUBLICATION_NOT_OPEN); discussions follow the entry gate.
    id: 'PUBLIC_WORLD', state: (g) => gate(g.publicEntry),
    knowledge: 'Public discussions around topics people publish. Publishing their own topic is not released yet; they can write a private draft of it.',
    actions: 'PUBLIC_DRAFT, fields title (up to 100 characters) and text (up to 2000), prepares a private draft they review and edit; nothing is published.',
    compact: 'public discussions around published topics; publishing their own is not released yet, a private draft is possible.',
  },
  {
    id: 'REPLAY', state: (g) => gate(g.replayCreation),
    knowledge: 'Watching a conversation again as it unfolded, with its map forming moment by moment: a whole conversation, one call, or a chosen part.',
    actions: 'REPLAY, field part: whole (this conversation); recent, with exchanges: how many before this one (1 to 20); topic, with topic: its name; or choose, when it is not clear which part they mean, so they choose it themselves. To leave a topic out, add without: its name; to join another topic to a recent or topic part, add also: its name. With recent, topic or without, add said: the words in this message that point to that part, copied exactly. The app finds the part; if it cannot, they choose it.',
    compact: 'watching a conversation again with its map forming moment by moment: the whole, its recent exchanges, or the part about one topic.',
  },
  {
    id: 'VIDEO_EXPORT', state: (g) => gate(g.replayCreation),
    // R3 WP6 (0342, contract R3 V2 §5.3): a video of parts stays closed until it is proved to show nothing of what was left out.
    knowledge: 'Turning a Replay of a whole conversation into a video, made on their phone when they start it, then saved or shared only if they choose. A Replay of parts can be watched, but not made into a video yet.',
    actions: 'VIDEO_EXPORT, field part: whole, opens that Replay ready for them to start the video. Asked for a video of a part, say it is not possible yet; the part can be opened with REPLAY.',
    compact: 'turning a Replay of a whole conversation, not of parts yet, into a video the person starts themselves, made on their phone, then saved or shared only if they choose.',
  },
  {
    id: 'INTRODUCTIONS', state: (g) => gate(g.introductions),
    knowledge: 'Meeting new people through ANDEEL\'s introductions, private until both sides agree.',
    actions: 'OPEN_INTRODUCTIONS opens it.',
    compact: 'meeting new people through ANDEEL\'s introductions, private until both sides agree.',
  },
];

/**
 * The availability every capability has when the gates could not be read this turn: a gated capability is UNKNOWN (never
 * AVAILABLE by default); one with no gate at all (the conversation, the map, Understanding, Memory, Preferences) stays
 * AVAILABLE, because no unread gate stands in front of it.
 */
export function unknownCapabilityStates(): Readonly<Record<AndeelCapabilityId, CapabilityState>> {
  return Object.fromEntries(CATALOGUE.map((entry) => [entry.id, entry.state === always ? 'AVAILABLE' : 'UNKNOWN'])) as Record<AndeelCapabilityId, CapabilityState>;
}

export function capabilityStates(gates: CapabilityGateReading): Readonly<Record<AndeelCapabilityId, CapabilityState>> {
  return Object.fromEntries(CATALOGUE.map((entry) => [entry.id, entry.state(gates)])) as Record<AndeelCapabilityId, CapabilityState>;
}

/**
 * QAN-BL-INTEL-52 (PO, 2026-12-26; approved word for word): how what is remembered stands for THIS person now, as the permission in force
 * says it - never their wording. It states what the app can do; how Luna understands them is hers.
 *   RUNNING      analysis is allowed and runs: the MEMORY entry as it was, letter for letter;
 *   NOT_RUNNING  it does not run (never allowed, paused, or an older version of the terms), and what is stored may still be used:
 *                two passages say so, the rest of the entry is unchanged;
 *   WITHDRAWN    what is stored is not hers to use: the whole entry is this text;
 *   UNREAD       the permission could not be read and nothing was supplied: the compact line.
 */
export type MemoryStanding = 'RUNNING' | 'NOT_RUNNING' | 'WITHDRAWN' | 'UNREAD';

const MEMORY_NOT_RUNNING: ReadonlyArray<readonly [was: string, is: string]> = [
  ['After a reply the app may keep something they said or update what changed. An ordinary correction needs no confirmation: what they now say holds from this moment.',
    'Automatic personal-knowledge updates are not running for them now. What they now say still holds in this conversation, but what is stored stays as it was: an item that is no longer true, because it was wrong or because their life has changed, may appear again in later conversations unless they confirm the change. Whether that is worth asking about, and when, is yours to judge.'],
  ['For a correction you would rather confirm first, [[mem:CORRECT | item: its handle or their words | to: the statement as it should now read | said: their words]] asks the same way.',
    'To update stored personal knowledge through a correction, the person must confirm it: [[mem:CORRECT | item: its handle or their words | to: the statement as it should now read | said: their words]] at the end of a reply that asks them opens that confirmation.'],
];
const MEMORY_WITHDRAWN = 'Stored personal knowledge is not available to you while their cognitive-analysis permission is withdrawn. Automatic personal-knowledge updates are not running. What they now say still holds in this conversation. A correction can still update stored personal knowledge once they confirm it: [[mem:CORRECT | item: their words | to: the statement as it should now read | said: their words]] at the end of a reply that asks them opens that confirmation. They confirm by saying so here in the conversation (no window or buttons appear). said is copied exactly from their message. The app reports the operation\'s result; do not claim it has completed before that result.';

function memoryText(knowledge: string, compact: string, standing: MemoryStanding): { readonly text: string; readonly available: boolean } {
  switch (standing) {
    case 'RUNNING': return { text: knowledge, available: true };
    case 'NOT_RUNNING': return { text: MEMORY_NOT_RUNNING.reduce((text, [was, is]) => text.replace(was, () => is), knowledge), available: true };
    case 'WITHDRAWN': return { text: MEMORY_WITHDRAWN, available: false };
    case 'UNREAD': return { text: compact, available: false };
  }
}

/** The data container the knowledge travels in (an internal container: never echoed, never released, never stored). */
export const CAPABILITY_CONTAINER = 'qandeel_capabilities';

/** At most this many of this conversation's topics are named (the 0233 availability read returns ≤ 8). */
export const MAX_TOPICS_NAMED = 8;
const TOPIC_TEXT = /^[^\u0000-\u001F\u007F-\u009F<>[\]{}«»]{1,60}$/u;

/** This conversation's topic names as they travel in the turn's moment (`<now>`): well-formed names only, newest first. */
export function namedTopics(topics: readonly string[]): readonly string[] {
  return topics.filter((topic) => TOPIC_TEXT.test(topic)).slice(0, MAX_TOPICS_NAMED);
}

/** This person's availability now, grouped by state in catalogue order. */
function renderAvailability(states: Readonly<Record<AndeelCapabilityId, CapabilityState>>): string {
  const ids = (state: CapabilityState): string[] => ANDEEL_CAPABILITY_IDS.filter((id) => (states[id] ?? 'UNKNOWN') === state);
  const groups = (['AVAILABLE', 'NOT_AVAILABLE', 'UNKNOWN'] as const)
    .map((state) => [state, ids(state)] as const).filter(([, list]) => list.length > 0)
    .map(([state, list]) => `${state}: ${list.join(', ')}`);
  return `For this person now — ${groups.join('; ')}; NOT_RELEASED: publishing on PUBLIC_WORLD.`;
}

/**
 * The model-facing capability knowledge, rendered by this person's availability (Stage 5, binding amendments record 4):
 *   available       its FULL entry with the actions it offers, `ID — knowledge Actions: …`;
 *   anything else   its COMPACT line and no action grammar, `ID: …` - ANDEEL still knows it exists and can say so.
 * It changes only when the availability changes, so it is part of the request's stable prefix; the conversation's topics
 * travel in `<now>`. MEMORY is written as it stands for the person (`MemoryStanding`). v1.2 (Task 9, C8): no capability line starts with "- ", the Human Intelligence instruction bullet.
 */
export function renderCapabilityKnowledge(states: Readonly<Record<AndeelCapabilityId, CapabilityState>>, standing: MemoryStanding = 'RUNNING'): string {
  const memory = CATALOGUE.find((entry) => entry.id === 'MEMORY')!;
  const remembered = memoryText(memory.knowledge, memory.compact, (states.MEMORY ?? 'UNKNOWN') === 'AVAILABLE' ? standing : 'UNREAD');
  const now = remembered.available || (states.MEMORY ?? 'UNKNOWN') !== 'AVAILABLE' ? states : { ...states, MEMORY: 'NOT_AVAILABLE' as const };
  const entries = CATALOGUE.map((entry) => {
    if (entry.id === 'MEMORY') return remembered.available ? `MEMORY — ${remembered.text}` : `MEMORY: ${remembered.text}`;
    return (now[entry.id] ?? 'UNKNOWN') === 'AVAILABLE'
      ? `${entry.id} — ${entry.knowledge}${entry.actions === '' ? '' : ` Actions: ${entry.actions}`}`
      : `${entry.id}: ${entry.compact}`;
  }).join('\n');
  return `<${CAPABILITY_CONTAINER}>\n${entries}\n${renderAvailability(now)}\n</${CAPABILITY_CONTAINER}>`;
}
