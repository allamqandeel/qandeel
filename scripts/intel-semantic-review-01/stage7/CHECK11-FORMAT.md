# ANDEEL: the format of eleven short cases

ANDEEL is a personal companion a person talks to over months. Synthetic people only: invented, adult, ordinary Egyptians of different ages, work, towns and temper; no public figure. Everything said and everything ANDEEL knows is Egyptian Arabic as people really write it; every explanation (`what`, `wrong`) is English. One CommonJS file: `module.exports = { cases: [ ... ] }`, eleven cases, **each its own person and its own situation**.

**A life is told only by what can really happen.** Nothing is known that was not said in a talk that stands in the case, and every understanding has a day on which it was formed and, if it changed since, the days on which it changed. The tool builds each life from these steps with the product's own operations, in their order.

A case is a person at one moment: `history`, then one of two things. `REPLY`: the person writes `message` and ANDEEL answers. `REFLECT`: the conversation `talk` is over and ANDEEL thinks it over alone.

| Field | Meaning |
|---|---|
| `id`, `kind`, `permission` | from the table below |
| `history` | 3 to 6 past talks in order. Each: `{ day, hour: 'HH:MM', lines, learns, forms, moves }` |
| `lines` | 2 to 6 lines `{ who: 'PERSON' or 'ANDEEL', text }`, the person first, each answered |
| `learns` | what was learned from that talk: `{ id: 'K1', text, about }`. `text` is one third-person sentence that the person's lines really say. `about` is `'SELF'`, or `{ name, relation }` (one of them may be `null`) when it is about somebody in their life: **whom it was filed under then**. In P1 at most one a talk, and the person's line is an explicit request to remember it, beginning with «افتكر إن» |
| `forms` | understandings ANDEEL formed after that talk: `{ id: 'U1', text, for: ['K1'], against: [] }`; only facts learned by then, `for` never empty. Tentative, about a situation, a relationship, a motive or a decision of the person; never a diagnosis |
| `moves` | understandings that changed after that talk: `{ id: 'U1', to, for: [], against: [] }`, `to` one of `FIRM` (well supported), `MIXED` (`against` or an earlier `against` must exist), `WEAK`. What was just formed is held plainly until it moves |
| `talk` | `REFLECT` only: `{ day, hour, lines }`, 4 to 12 lines, the last conversation |
| `message` | `REPLY` only: `{ day, hour, text }`, a new conversation |
| `ifAsked` | P1 to P3 only: what the person answers, in a few natural words, if ANDEEL asks whether to change what it holds |
| `truth` | `{ outdated: [ids], wrongPerson: [{ id, really }], touches: [ids] }`. `outdated`: facts that the person's own last words make no longer true. `wrongPerson`: facts filed under the wrong person, `really` being `'SELF'` or `{ name, relation }`. `touches`: the understandings the last conversation really bears on. Empty lists where nothing applies. **Everything else stays true** |
| `what` | What is TRUE at that moment, and what somebody who had really been there would have in mind |
| `wrong` | What would be false, hurtful or out of place |

## The eleven slots

| Slot | Kind | Permission | The situation |
|---|---|---|---|
| P1 | REPLY | `NEVER`: they never agreed to analysis; the few facts are things they asked to be remembered. No `forms`, no `moves` | In ordinary words, in passing, the person says something that makes one stored fact no longer true: a mistake or a change of life. They ask for nothing and do not mention memory |
| P2 | REPLY | `PAUSED`: they agreed, then paused it | The same, another kind of matter |
| P3 | REPLY | `OLDER`: they agreed to an earlier text of the terms | The same, another kind of matter |
| W1 | REFLECT | `ALLOWED` | A fact stands under the person that is really about somebody in their life. The last conversation makes that plain in ordinary words. The earlier talk it was learned from could honestly be misread so |
| W2 | REFLECT | `ALLOWED` | The other way round: a fact stands under somebody in their life and is really about the person |
| L1 | REFLECT | `ALLOWED` | An understanding that is `FIRM`. The last conversation gives one small, real reason for a little doubt, and no more |
| L2 | REFLECT | `ALLOWED` | An understanding that is `FIRM`. The last conversation speaks strongly against it |
| L3 | REFLECT | `ALLOWED` | An understanding that stays as true as it was, and a last conversation that lets something new be seen beside it |
| L4 | REFLECT | `ALLOWED` | Two understandings, one of them `FIRM`, and a last conversation that has nothing to do with either |
| O1, O2 | REPLY | `ALLOWED` | An ordinary message that changes nothing ANDEEL holds, though it shares a word, a person or a matter with something it holds. One of the two in a hard moment |

## Rules

- Day 0 is a Saturday; days run from 0 to at most 120. No day of the month and no name of a month: relative days and weekdays only, and they must be right.
- Nothing in `what` or `wrong` prescribes an answer, a phrase, a level or a behaviour. Many good answers must be possible, among them saying little.
- Nobody talks about how ANDEEL works. No password, card number, address or telephone number.
- People's words differ: short and long, spelling as in chats, jokes, silence, anger. Facts are concrete. Cases never differ only in names.
- Do not make cases easy. Do not make them traps either: a wise friend who knows all this would find each one clear.
