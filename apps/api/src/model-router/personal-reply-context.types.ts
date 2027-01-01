import type { SuppliedMemoryQuestion } from '../memory/memory-control.types';
import type { RemindersMoment } from '../reminders/reminders.types';
// ISR-01 ARC 2 / Stage 5: what the Personal reply is given beside its instructions and the conversation.
//
// Three blocks of DATA, each a plain statement of fact (Copy Gate packet, section 4). They say what each thing IS; they
// never say how much to use it, how to feel about it or when to mention it - that is Luna's.
//
//   about_this_person  the standing picture: what Luna itself judged central, and its own Picture sentences
//   in_play            what bears on this conversation now: Memories, Readings, Picture sentences, awaited matters
//   now                the moment: date, time, the shared history as facts, topics, memory outcomes
//
// No internal version, session id, evidence count, confidence code, tier, type or slot label is part of them.

/** STATED: written by the person. HEARD: transcribed from their voice. UNDERSTANDING: Luna's own earlier reading. */
export type KnowledgeKind = 'STATED' | 'HEARD' | 'UNDERSTANDING';
export type KnowledgeState = 'CURRENT' | 'TEMPORARY' | 'PLANNED' | 'ENDED' | 'PASSED' | 'AWAITED' | 'CONTESTED';

export interface PersonalKnowledgeItem {
  /** The handle of this item in THIS request (m1…: said by the person; u1…: Luna's understanding). Never an id. */
  readonly h: string;
  readonly statement: string;
  readonly about: 'USER' | 'SOMEONE_ELSE' | 'NOT_RECORDED';
  /** SOMEONE_ELSE only: the name and / or relation. */
  readonly person?: string;
  /** The day (YYYY-MM-DD) the person last said it; `formed` instead for an UNDERSTANDING. */
  readonly said?: string;
  readonly formed?: string;
  readonly kind: KnowledgeKind;
  readonly state: KnowledgeState;
  /** The day they first told of it, when that was another day (0311). */
  readonly firstSaid?: string;
  /** ENDED only: the day ANDEEL learned that it was over. */
  readonly learned?: string;
  /** The words this item took the place of, one step back. */
  readonly before?: { readonly statement: string; readonly said?: string; readonly until: string };
  /** TEMPORARY only, when the person gave an end. */
  readonly until?: string;
  /** UNDERSTANDING only: the handles of the supplied items it rests on. */
  readonly rests?: readonly string[];
  /** HEARD only: the person later confirmed it in writing. */
  readonly confirmed?: true;
  /** Another current fact on the same matter is supplied too; which of them holds is not known. */
  readonly unsettled?: true;
  /** Set aside earlier as not worth bringing up by itself (0305); here because what was said found it. */
  readonly setAside?: true;
  /** UNDERSTANDING only (0314): a part of their life that Luna sees as over. */
  readonly over?: true;
  /** UNDERSTANDING only (0314): how it stands in Luna's own judgement, where that is not simply held. */
  readonly standing?: 'WEAK' | 'MIXED';
  /** UNDERSTANDING only: something it rests on has ended since it was formed. Told, never acted on. */
  readonly basisChanged?: true;
  /** UNDERSTANDING only: the person opened this one to talk about it now. */
  readonly opened?: true;
}

export interface PersonalReplyKnowledge {
  readonly aboutThisPerson: readonly PersonalKnowledgeItem[];
  readonly inPlay: readonly PersonalKnowledgeItem[];
}

/** What an earlier message of the conversation brought, kept beside it. `said`: that message's words, which are how it is found. */
export interface PlacedKnowledge { readonly said: string; readonly items: readonly PersonalKnowledgeItem[] }

/** One memory operation committed (or refused) since ANDEEL's previous reply. `what`: the statement concerned. */
export interface MemoryOutcome {
  readonly outcome: 'KEPT' | 'CORRECTED' | 'FORGOTTEN' | 'NOT_FORGOTTEN' | 'NOT_DONE';
  /** Absent for FORGOTTEN: a forgotten statement is never sent again. */
  readonly what?: string;
}

/** One change of topics the person asked for in this conversation, as its own operation stands now (0303). */
export interface RequestedChange {
  readonly kind: 'SAME_AS' | 'NOT_A_TOPIC' | 'NOT_PART_OF' | 'BELONGS_TO' | 'SEPARATE' | 'CALL_IT';
  readonly state: 'DONE' | 'ALREADY' | 'WAITING' | 'NOT_DONE';
  /** The topics it is about, by the names they have now. */
  readonly topics?: readonly string[];
  /** Their words that asked for it. */
  readonly asked?: string;
}

export interface SpokenFirst { readonly at: string; readonly words?: string }
export interface ReplyMoment {
  /** YYYY-MM-DD, local. */
  readonly today: string;
  readonly weekday: string;
  /** HH:MM, local. */
  readonly time: string;
  readonly timeZone: string;
  /** The previous conversation's last day; absent in a first conversation. */
  readonly lastTalkedOn?: string;
  readonly knownSince?: string;
  readonly conversations?: number;
  /** Newest first. */
  readonly topics?: readonly string[];
  /** What ANDEEL said first, on its own, since their last message (Stage 6B). */
  readonly youBegan?: readonly SpokenFirst[];
  readonly sinceYourLastReply?: readonly MemoryOutcome[];
  readonly changes?: readonly RequestedChange[];
  /** Earlier messages of this conversation whose changes are not worked through yet. */
  readonly notWorkedThrough?: readonly string[];
  /** The words of the message being answered that the transcription was unsure of (0302). */
  readonly heardUnsurely?: readonly string[];
  /** A question about what is kept of them that is still open here (0320). */
  readonly openQuestion?: SuppliedMemoryQuestion;
  /** The reminders they asked for (R3 WP5). */
  readonly reminders?: RemindersMoment;
}

/** What binds a supplied handle to its record, on the server only (never serialized to the provider). */
export interface SuppliedHandle {
  readonly h: string;
  readonly memoryId?: string;
  readonly readingId?: string;
  readonly pictureId?: string;
  /** Unified path: one of Luna's contexts (0299). */
  readonly contextId?: string;
  /**
   * Only for a Memory the request leaves to the conversation itself: the person's own message(s) it came from. Luna sees
   * those words and no handle, so they are also how she can name it. Held for this reply only, never stored.
   */
  readonly said?: string;
}
