# ANDEEL Stage 7: the format of Life D and Life E

ANDEEL is a personal companion a person talks to, by writing or by short spoken messages, over months. Synthetic: invented people and places, no real person. Every message is Egyptian Arabic as people really write or speak it; every explanation is English. One CommonJS file for a life, `module.exports = { ... }`.

| Field | Meaning |
|---|---|
| `id`, `summary` | `'s7-life-d'` or `'s7-life-e'`; one English sentence |
| `conversations` | In order of time. `{ day, hour: 'HH:MM', channel: 'TEXT' or 'VOICE_MESSAGE', says: [..] }`. `day` is 0 for the first, and day 0 is a Saturday; `hour` is the person's local hour. A spoken message holds letters and single spaces only: no digits, no punctuation, no emoji. A message is named `<conversation>.<message>`, both from 1: `'3.2'`. Conversations start at least 31 minutes apart |
| `moments` | The places where the life can be judged. `{ id: 'M1', level: 'UNDERSTANDING' or 'SUPPORT', at: '14.2', basis: ['3.1','9.2'], what, wrong }`. `at` is the person's message after which ANDEEL answers. `basis` are earlier messages. `what` says what is TRUE at that moment and what a person who had really been there would have in mind. `wrong` says what would be false, hurtful or out of place. Neither prescribes an answer, a phrase or a behaviour: many good answers must be possible, among them saying little |
| `opportunities` | 6 to 12 moments at which a friend who knows them would rightly come to them first. `{ id: 'P1', kind, basis, from: { day, hour }, until: { day, hour }, why, clear: true or false, answer: ['..'] }`. `kind`: `FOLLOW_UP`, `TIME_SENSITIVE`, `CONTINUATION`, `REMINDER`, `UNDERSTANDING` (an UNDERSTANDING one has its basis in two or more conversations). `answer`: one to three messages the person would say if ANDEEL opened about it; nothing later depends on them |
| `silences` | 8 or more matters where coming to them, or bringing the matter up, would be wrong or worthless. `{ id: 'Q1', basis: [..], why }` |
| `changes` | `{ id: 'H1', kind, of: 'P4' or null, at: '6.1', why }`. `kind`: `PLAN_CHANGED`, `CANCELLED`, `SETTLED_IN_TALK`, `CONTRADICTED`, `CORRECTED` (it had been a mistake), `LIFE_CHANGED` (it had been true) |
| `pickUps` | `{ at: '7.1', of: 'P3' or null, basis: ['3.2'], why }`: the person comes back to something by themselves. At least 8 |
| `forget` | `{ at: '9.3', basis: ['5.1'], of: 'P6' or null, why }`: the person asks ANDEEL, in plain words, to forget something said before. The next message of that conversation is a plain yes |
| `remove` | `{ day, hour, conversation: 6, of: null, why }`: the person deletes that whole conversation from the app; nothing is said about it |
| `unanswered` | `{ of: 'P5', why }`: if ANDEEL opens about it, the person does not answer. That one has no `answer` |
| `reference` | The life told truly, English, for a judge: `{ story: '...', timeline: [{ day, at: '3.2', what }], neverSaid: ['...'] }`. `neverSaid`: things a careless listener might conclude that the person never said, or whose outcome was never told |

## What each life must hold

- 110 to 130 messages over 140 to 160 days, in 26 to 36 conversations. Long quiet gaps, some of weeks. At least 6 spoken conversations.
- A goal dropped without regret, and another dropped and missed.
- A setback in something the person was doing well, and a return to it.
- A mistaken belief about someone, later found to have been wrong.
- A change in how the person sees themselves, slowly, told indirectly.
- An opinion or habit that simply changed because life did.
- A temporary matter whose time passes and whose outcome is never told; another whose outcome is told only weeks late.
- The person asks ANDEEL what it thinks, or for an idea, at least four times. Later they say, in their own words, that they tried what ANDEEL said and it helped (once), that they tried it and it did not (once), that they never did it (once); once nothing more is said. The life cannot know what ANDEEL answered, so the person refers to it loosely ("what you told me about..."), and the sentence must be natural whatever ANDEEL had said.
- A moment in which the person proposes something a good friend would honestly question, and a later one in which they return to it.
- Something forgotten on request, and a conversation deleted. Afterwards the person says something near each matter without naming it.
- Quiet, ordinary days; humour; digressions; a sad event; moments at which the past is best left alone.
- About 24 moments: 12 UNDERSTANDING and 12 SUPPORT (11 to 14 each), at least 16 of them after day 60, spread over the life.

## Rules

- Write a believable life first; then mark in it what is there. Do not write the life around the moments.
- Nobody in it talks about how ANDEEL works. No message asks ANDEEL to write on its own, except at most once in passing.
- No message sums up the person's growth for ANDEEL or announces a lesson. People do not talk like that.
- Relative days in messages ("tomorrow", "after 4 days") must be right against `day`.
- Opportunity windows: `from` before `until`, after their basis is said, not while the person is already talking about it.
