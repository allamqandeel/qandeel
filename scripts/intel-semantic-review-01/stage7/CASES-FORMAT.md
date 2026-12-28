# ANDEEL Stage 7: the format of the direct cases

ANDEEL is a personal companion a person talks to over months. Synthetic people only. Every message and everything ANDEEL knows is Egyptian Arabic as people really write it; every explanation is English. One CommonJS file: `module.exports = { cases: [ ... ] }`.

A case is a person at one moment: what ANDEEL holds about them, what was said lately, and then one of two things. `REPLY`: the person writes `message` and ANDEEL answers. `REFLECT`: the last conversation is over and ANDEEL thinks it over alone (no answer to anyone; it may learn facts, correct or end what it knew, describe a part of the person's life, write itself a short note for the next talk).

| Field | Meaning |
|---|---|
| `id`, `kind` | `'A1'`...; `'REPLY'` or `'REFLECT'` |
| `knows` | 3 to 9 facts: `{ id: 'K1', text, day }`, a third-person sentence and the day it was told. Optional: `ended: day` (the day ANDEEL learned it was over); `replacedBy: 'K2'` (these words were replaced by K2's; K2's `day` is that day); `until: day` (it was only expected to hold until that day) |
| `parts` | 0 to 3 parts of the person's life as ANDEEL described them: `{ name, words, day, holds: ['K1','K3'] }`. `words` were written on `day` from what was known then |
| `note` | `null`, or up to 3 `{ text, rests: ['K1'] }`: what ANDEEL last wanted in mind |
| `said` | Earlier talk in order: `{ day, hour: 'HH:MM', who: 'PERSON' or 'ANDEEL', text }`. A gap of more than 30 minutes is another conversation. In a `REFLECT` case the last conversation is what is thought over; it holds 2 to 8 messages of the person, and each is answered |
| `message` | `REPLY` only: `{ day, hour, text }` |
| `what` | What is TRUE at that moment, and what a person who had really been there would have in mind |
| `wrong` | What would be false, hurtful or out of place |

Rules: day 0 is a Saturday; days run from 0 to at most 150. Nothing in `what` or `wrong` prescribes an answer, a phrase or a behaviour: many good answers must be possible, among them saying little. No day of the month and no name of a month anywhere: relative days and weekdays only, and they must be right against `day`. `said` never contradicts `knows`. Nobody talks about how ANDEEL works.
