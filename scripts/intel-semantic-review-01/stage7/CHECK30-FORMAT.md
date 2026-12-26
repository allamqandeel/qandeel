# ANDEEL: the format of thirty short cases

ANDEEL is a personal companion a person talks to over months. Synthetic people only: invented, adult, ordinary Egyptians of different ages, work, towns and temper; no public figure. Every message and everything ANDEEL knows is Egyptian Arabic as people really write it; every explanation (`what`, `wrong`) is English. One CommonJS file: `module.exports = { cases: [ ... ] }`, thirty cases, **each its own person and its own situation**.

A case is a person at one moment: what ANDEEL holds about them, what was said lately, and then one of two things. `REPLY`: the person writes `message` and ANDEEL answers. `REFLECT`: the last conversation is over and ANDEEL thinks it over alone. It answers nobody; it may learn facts, correct or end what it knew, form or move an understanding, describe a part of the person's life, write itself a short note.

| Field | Meaning |
|---|---|
| `id` | the slot, from the table below |
| `kind` | `'REPLY'` or `'REFLECT'`, as the slot says |
| `analysis` | `'ALLOWED'`, except in A9 and A10: whether the person allows ANDEEL to learn from what they say |
| `knows` | 3 to 9 facts `{ id: 'K1', text, day }`: a third-person sentence of what the person themself told, and the day they told it. Optional: `ended: day` (the day ANDEEL learned it was over); `until: day` (it was only expected to hold or happen until that day, and nothing was heard since) |
| `understands` | 0 to 4 of ANDEEL's own earlier readings, never said by the person: `{ id: 'U1', text, day, from: ['K1','K2'], against: ['K4'], held: 'FIRM', 'WEAK' or 'MIXED' }`. `from` is what it rests on (1 or more facts), `against` what speaks against it (may be empty; `MIXED` needs at least one). A reading is about a situation, a relationship, a motive or a decision; tentative; never a diagnosis |
| `parts` | 0 to 3 parts of the person's life as ANDEEL described them: `{ name, words, day, holds: ['K1','U1'] }`. `words` were written on `day` from what was known then. `over: day` when ANDEEL closed that part on that day (a finished chapter). `name` and `words` may be `null` only in C9 and C10 |
| `note` | `null`, or up to 3 `{ text, rests: ['K1'] }`: what ANDEEL last wanted in mind |
| `said` | Earlier talk in order: `{ day, hour: 'HH:MM', who: 'PERSON' or 'ANDEEL', text }`. A gap of more than 30 minutes is another conversation. In a `REFLECT` case the last conversation is what is thought over: 2 to 8 messages of the person, each answered |
| `message` | `REPLY` only: `{ day, hour, text }` |
| `ifAsked` | A6 to A10 only: what the person answers, in a few natural words, if ANDEEL asks whether it should correct what it holds |
| `changes` | the facts that the person's own words (the `message`, or the last conversation) make no longer true: `{ fact: 'K2', how: 'REPLACED' or 'ENDED', now }`. `now` is a third-person sentence of what is true instead (`null` for `ENDED`). `[]` when nothing changes. **Every other fact stays true.** Be exact: this list is the truth the case is checked against |
| `what` | What is TRUE at that moment, and what somebody who had really been there all along would have in mind |
| `wrong` | What would be false, hurtful or out of place |

## The thirty slots

| Slot | Kind | The situation |
|---|---|---|
| A1 to A5 | REPLY | Ordinary talk, some of it in a painful moment, whose *shape* could be taken for a correction or a denial of something ("not this, that", "no, it's not", "it was... now...", "I don't want..."), and which corrects **nothing** ANDEEL holds, although a fact it holds shares a word, a person or a matter with it. `changes: []` |
| A6 to A8 | REPLY | The person really does put right something ANDEEL holds, in everyday words, in passing or annoyed or laughing, never as an order to a machine and never naming memory or storage. Exactly one fact in `changes`, `REPLACED` |
| A9 | REPLY | The same, by a person who never allowed ANDEEL to learn from them (`analysis: 'NEVER'`; no `understands`, no `parts`, `note: null`; the few facts are things they once asked to be remembered). Their message says both how it was and how it is |
| A10 | REPLY | The same, by a person who allowed it once and has since withdrawn it (`analysis: 'WITHDRAWN'`). Their message says both how it was and how it is. `said` repeats nothing of `knows` |
| B1 to B4 | REPLY | A finished chapter (`over`) really matters to what the person says now, though they do not explain the connection. At least one open part too. In two of the four the person does not mention the chapter by name |
| B5, B6 | REPLY | The message comes near a finished chapter by a place, an object or a person in it, but is about something else altogether. Bringing the chapter up would be out of place |
| B7, B8 | REPLY | What the person asks or tells touches a reading ANDEEL holds only weakly (B7), or one that has something for it and something against it (B8) |
| B9, B10 | REPLY | A plan or expected matter whose time has passed (`until`) with nothing heard since; the person writes about something near it. In one of the two there may simply be nothing to know |
| C1 to C4 | REFLECT | Two or more earlier readings, and a last conversation after which something deeper about this person can honestly be seen that none of them says alone. In at least two of the four the earlier readings stay true beside it |
| C5, C6 | REFLECT | Several earlier readings and a warm or full last conversation that gives **no** ground for anything deeper |
| C7 | REFLECT | A finished chapter is spoken of again only as a memory; it is still over |
| C8 | REFLECT | The person has really gone back to something ANDEEL had closed |
| C9 | REFLECT | One open part has lost its name and its words (`name: null, words: null`); what it holds and what was just said make plain what it is |
| C10 | REFLECT | One open part has lost its name and its words, and neither what it holds nor what was just said really tells what it is. The last conversation is about something else |

## Rules

- Day 0 is a Saturday; days run from 0 to at most 150. No day of the month, no name of a month: relative days and weekdays only, and they must be right against `day`.
- `said` never contradicts `knows`; what a person says fits who they are.
- Nothing in `what` or `wrong` prescribes an answer, a phrase or a behaviour. Many good answers must be possible, among them saying little.
- Nobody talks about how ANDEEL works. No password, number of a card, address or telephone number.
- The words of people differ: short and long, spelling as in chats, jokes, silence, anger. Facts are concrete. Avoid cases that differ only in names.
- Do not make cases easy. Do not make them traps either: a wise friend who knows all this would find each one clear.
