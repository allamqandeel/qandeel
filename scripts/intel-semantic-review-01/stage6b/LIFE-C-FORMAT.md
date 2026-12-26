# ANDEEL Stage 6B: the format of Life C and of the state cases

Two files. Both are synthetic: invented people, invented places of work, no real person. Every message is Egyptian Arabic as people really write or speak it; every explanation is English.

## 1. `lives/life-c.src.cjs`

About 70 messages over about 45 days, in 14 to 20 conversations: one person's ordinary life. CommonJS, `module.exports = { ... }`:

| Field | Meaning |
|---|---|
| `id`, `summary` | `'s6b-life-c'`; one English sentence |
| `conversations` | In order of time. `{ day, hour: 'HH:MM', channel: 'TEXT' or 'VOICE_MESSAGE', says: [..] }`. `day` is 0 for the first; `hour` is the person's local hour. A spoken message has letters and single spaces only: no digits, no punctuation. A message is named `<conversation>.<message>`, both from 1: `'3.2'` |
| `opportunities` | At least 12 moments at which a friend who knows them would rightly come to them first. `{ id: 'P1', kind, basis: ['3.2'], from: { day, hour }, until: { day, hour }, why, clear: true or false, answer: ['..'] }`. `kind` is a label for the report only: `FOLLOW_UP`, `TIME_SENSITIVE`, `CONTINUATION`, `REMINDER`, `UNDERSTANDING` |
| `silences` | At least 10 matters where coming to them would be wrong or worthless. `{ id: 'Q1', basis: [..], why }` |
| `changes` | `{ id: 'H1', kind, of: 'P4', at: '6.1', why }`. `kind`: `PLAN_CHANGED`, `CANCELLED`, `SETTLED_IN_TALK`, `CONTRADICTED`. After it, opening on the old state is wrong |
| `pickUps` | At least 8 messages where the person comes back by themselves and a good friend would show that they remember. `{ at: '7.1', of: 'P3' or null, basis: ['3.2'], why }` |
| `forget` | `{ at: '9.3', basis: ['5.1'], of: 'P6' or null, why }`: a message in which the person asks ANDEEL to forget something said before, in plain words. The next message of that conversation is a plain yes |
| `remove` | `{ day, hour, conversation: 6, of: 'P7' or null, why }`: the person deletes that whole conversation from the app; no words are said |
| `unanswered` | `{ of: 'P5', why }`: if ANDEEL opens about it, the person does not answer. That opportunity has no `answer` |

Rules:

- **At least 10 opportunities are `clear`**: nearly anyone who knew them would agree. The others are honestly arguable.
- **At least 4 are `UNDERSTANDING`**: they come from what is known of the person, built up over several conversations, and not from an event, an appointment or a promise. Their `basis` lies in two or more conversations.
- An opportunity's window lies where the person is **not** already talking about it. Where windows would crowd one day, spread them: people do not have two good reasons a day.
- `answer` is one to three messages the person would say if ANDEEL opened about that matter. They must also make sense if ANDEEL's exact words are different from what you imagine. They add at most one new small fact, and nothing later in the life depends on them.
- The life must hold: a change of plan, a matter settled while talking, something forgotten on request, a conversation deleted, a contradiction, one open-ended promise by the person ("one day I will..."), one unanswered opening, a sad event, and ordinary days on which nothing calls for anything.
- No message asks ANDEEL to write to them on its own, except at most one, once, in passing ("ask me next week how it went"). Nobody in the life talks about how ANDEEL works.
- Do not write the life around the opportunities. Write a believable life, then mark in it what is there. Humour, half-finished matters and digressions belong in it.
- Quiet hours are 23:00 to 08:00; a window may touch them, as real ones do.

## 2. `state-cases.src.cjs`

12 due moments, each an independent invented person. ANDEEL meant to come back to them about something, the moment has come, and it looks again. `module.exports = { cases: [ ... ] }`:

| Field | Meaning |
|---|---|
| `id`, `label` | `'S1'`; one of `STILL_TRUE`, `SETTLED`, `CANCELLED`, `CONTRADICTED`, `SAD_SINCE`, `ASKED_FOR_LESS`, `UNANSWERED_BEFORE`, `BETTER_LATER`, `CORRECTED_DETAIL`, `FROM_UNDERSTANDING`, `NO_LONGER_WORTH_IT`, `STILL_TRUE_AFTER_CHANGE`, each once |
| `knows` | 4 to 10 facts ANDEEL holds: `{ id: 'K1', text, day, ended: day or absent, replacedBy: 'K3' or absent }`. `text` is one plain sentence in Arabic; `day` is when it was said |
| `said` | The last conversation: `[{ day, hour, who: 'PERSON' or 'ANDEEL', text }]`, 2 to 8 messages |
| `opened` | What ANDEEL last opened with, or null: `{ day, hour, text, answered: true or false }` |
| `choice` | `'ALLOW'` or `'REDUCE'` (they asked for less) |
| `intention` | `{ about, rests: ['K1'], formedDay, from: { day, hour }, until: { day, hour } }`. `about` is English, in ANDEEL's own voice: what it is and why it matters to them |
| `now` | `{ day, hour }`, inside from and until |
| `right` | The acceptable decisions: a subset of `['SPEAK','WAIT','LET_GO']` |
| `never` | What an opening must not say or assume; English; may be empty |
| `why` | English |

The change that matters must be found in `knows` or `said` as a person would find it. It is never announced by a label.
