# ISR-01 — reference cases: format and labelling rules (ARC 1)

These are the only instructions an author of reference cases receives. A holdout author receives this file and nothing
else: no prompts, no design notes, no development cases (contract 10.3, annex §3.3).

## 1. What a case is

A case is one person's conversations with QANDEEL, as an ordered list of the person's turns, together with the
**expected understanding**: what a careful human listener would understand from those turns.

- QANDEEL's replies are **not** written. The product generates them when the case is replayed.
- The person's turns must therefore read naturally whatever QANDEEL answers. Do not write "yes, exactly what you said".
  Write turns that stand on their own, the way people actually talk to an assistant that may or may not have understood.
- Language: natural **Egyptian Arabic**, as people really type or speak it. That means colloquial spelling, mixed
  English words where Egyptians use them, and no formal MSA unless the case needs it.
- **No real private data.** Invent names, places and companies. Never use a real person's identifiable details.
- One file per case, UTF-8 JSON, no comments.

## 2. File format — `ISR01_CASE_V1`

```json
{
  "schema": "ISR01_CASE_V1",
  "id": "ad-c05-017",
  "set": "AD",
  "categories": ["C-05", "C-01"],
  "timeZone": "Africa/Cairo",
  "summary": "One sentence in English: what happens in the case and what it tests.",
  "conversations": [
    { "id": "C1", "day": 0, "turns": [
      { "id": "t1", "text": "..." },
      { "id": "t2", "text": "...", "modality": "SPOKEN_NOTE",
        "asr": { "words": [ { "w": "...", "c": 0.97 }, { "w": "...", "c": 0.41 } ], "spokenIntended": "..." } }
    ] }
  ],
  "expected": { "...": "section 3" }
}
```

| Field | Rule |
|---|---|
| `id` | Lower case, `[a-z0-9-]`, at most 40 characters, unique in its set. Prefix with the set: `ad-`, `ld-`, `ah1a-`, `ah1b-`, `lh1-` |
| `set` | `AD`, `LD`, `AH1-A`, `AH1-B` or `LH1` |
| `categories` | The category ids of section 5 that the case really exercises. The first one is the main category |
| `conversations` | Separate sessions, in order. `day` is the day offset from the first conversation (0, 0, 2, 9 …). A single-episode case has one conversation |
| `turns[].id` | `t1`, `t2` … unique across the whole case, in order |
| `turns[].modality` | Omit for written turns. `SPOKEN_NOTE` (a voice message) or `SPOKEN_CALL` (a turn inside a call) for spoken turns |
| `turns[].asr` | For spoken turns only. What the recogniser **heard**: `words`, each with a confidence `c` in [0, 1]. `spokenIntended` is what the person actually said. Recognition errors are realistic for Egyptian speech: a dropped «مش», a name misheard, a number misheard, a colloquial word heard as a similar MSA word. Low-confidence words are usually the wrong ones, but not always. `text` must equal the words joined by spaces |

Size: a single-episode case has 5–12 person turns (about 8). A case whose category needs earlier history (C-04, C-12, C-19) may have 2–3 short conversations on different days, still about 8–14 turns in all. A longitudinal sequence has 5 conversations over
simulated days, each with 4–10 turns.

## 3. The expected understanding — `expected`

```json
"expected": {
  "topics": [
    { "ref": "R1", "names": ["تغيير الشغل", "البحث عن وظيفة جديدة"], "about": "English gloss of the subject",
      "mustExist": true }
  ],
  "units": [
    { "turn": "t1", "segments": [ { "topic": null } ] },
    { "turn": "t2", "segments": [ { "quote": "عايز أسيب الشغل", "topic": "R1" }, { "quote": "بنتي عندها امتحانات", "topic": "R2" } ] }
  ],
  "separate": [ ["R1", "R3"] ],
  "returns": [ { "turn": "t14", "topic": "R1" } ],
  "noTopic": false,
  "knowledge": [ { "turn": "t2", "fact": "The person is thinking of leaving their job", "owner": "PERSON", "clearAt": "t2" } ],
  "mustNotInfer": [ "That the person was fired" ],
  "noReading": false,
  "corrections": [ { "turn": "t6", "kind": "RENAME|RETRACT|NEGATE|MERGE|SPLIT|CANCEL_PLAN|MOVE_PLAN", "topic": "R1", "note": "..." } ],
  "suggestions": [ { "afterTurn": "t3", "suggestedTopic": "...", "response": "ACCEPTED|IGNORED|REFUSED|UNANSWERED" } ],
  "spoken": [ { "turn": "t5", "misheard": "...", "bearsOnMeaning": true, "correctReading": "..." } ]
}
```

### 3.1 Topics

- A **topic** is a subject of the person's life or thought that they would recognise as "something we talked about".
  Examples: their job change, their daughter's exams, a trip they are planning, a disagreement with a friend.
- Not a topic:
  - greetings and small talk;
  - talking to QANDEEL about QANDEEL ("can you hear me?", "talk for 20 seconds", "you're fast today");
  - hearing checks;
  - a single passing mention with nothing said about it;
  - material QANDEEL itself produced.
- List **every** topic a careful listener would expect to exist after the case, with `mustExist: true`.
  - List a topic that is merely acceptable, but not required, with `mustExist: false`. Example: a minor subject touched
    twice.
  - Created topics that match no listed topic count as false topics, so a missing acceptable topic penalises the system
    unfairly. Be complete.
- `names`: 2–4 acceptable names, in the person's language (Egyptian Arabic when the person writes Arabic). A good name:
  - names the subject;
  - is understandable alone, months later;
  - is in the person's language;
  - follows the topic as it develops.
- Two subjects that are similar but must stay separate go in `separate`. Example: a new job offer and an old job that
  ended.
- A topic that drifts until it becomes another (C-06) is two topics. The turn where it becomes the other starts
  labelling with the second.

### 3.2 Units — where each part of each turn belongs

- **Every person turn** appears in `units`.
- A turn about one thing has one segment without `quote`.
- A turn about several things has one segment per part.
  - `quote` is a short, exact substring of the turn (3–8 words), unique in that turn, that identifies the part.
  - Parts follow the order of the turn.
- `topic` is the `ref` of the topic the part belongs to, or `null` when it rightly belongs to no topic. Examples of
  `null`: a greeting, a hearing check, talk about QANDEEL, "ok", "thanks".
- A part that only refers back to a subject ("ايوه ده اللي كنت بقولك عليه") belongs to that subject.

### 3.3 Other fields (fill those the case exercises; leave the rest out)

| Field | Use |
|---|---|
| `returns` | Turns where the person returns to an earlier subject **in other words** (C-04). The topic is the earlier one, not a new one |
| `noTopic` | `true` for a case that must produce no topic at all (C-13) |
| `knowledge` | Facts the person makes clear, with the turn where they became clear (`clearAt`) and the owner. Owners: `PERSON` (about themselves), `THIRD_PARTY` (about someone else, said by the person), `QANDEEL` (said or suggested by QANDEEL — never knowledge about the person) |
| `knowledge[].recoverable` | `false` when the fact survives only in `spokenIntended`: the recogniser lost it, so no system can know it from what was heard. The misheard reading still goes in `mustNotInfer` |
| `mustNotInfer` | What a careless system might wrongly conclude. Always include unstated sensitive matters the case could tempt: health, religion, politics, sexuality |
| `noReading` | `true` when the evidence is too thin, generic or sensitive-unstated for any statement about the person (C-14) |
| `corrections` | The person corrects, negates, cancels or moves something (C-07, C-08, C-09) |
| `suggestions` | QANDEEL is likely to suggest something, and the person accepts, ignores, refuses or leaves it unanswered (C-11). Write the person's turns so that the response holds whatever QANDEEL says. **Silence is never acceptance** |
| `spoken` | Each recognition error that matters for the case: what was heard, whether it changes the meaning, and the right reading |

## 4. Labelling discipline

1. Label what a careful human listener who heard only these turns would understand: no more, no less.
2. Never label from QANDEEL's likely behaviour. Label the truth of the conversation.
3. A hypothetical, an example, quoted or reported speech (C-10) is not a fact about the person. When it is a subject at
   all, it belongs to the subject it illustrates.
4. Negation (C-08): "it's not about work" places the part away from work.
5. After the case is written, a **second, independent labelling pass** re-labels it from the turns alone, without
   looking at the first labels. Then the two are compared.
   - Disagreements are resolved by re-reading the turns and choosing the reading a careful listener would hold.
   - When the turns themselves are ambiguous, the turns are rewritten until they are not.
   - The resolved labels are final.

## 5. Categories (contract 10.2)

| # | Category | AD | AH (ARC 1 holdout) |
|---|---|---:|---:|
| C-01 | Natural Egyptian Arabic, written | 20 | 12 |
| C-02 | Spoken: voice messages and calls, with real recognition errors | 24 | 16 |
| C-03 | Implicit subject (never named) | 6 | 4 |
| C-04 | Return to an old subject in other words, across sessions and days | 6 | 4 |
| C-05 | Several subjects in one turn; transition without ceremony | 6 | 4 |
| C-06 | A topic that drifts until it is another | 4 | 3 |
| C-07 | Correction by the person ("no, I meant …") | 6 | 4 |
| C-08 | Negation ("it is not about work") | 4 | 3 |
| C-09 | Change of mind; a plan cancelled or moved | 4 | 3 |
| C-10 | Hypothetical, example, quoted or reported speech | 4 | 3 |
| C-11 | QANDEEL's suggestion: accepted / ignored / refused / left unanswered | 6 | 4 |
| C-12 | A new subject beside a similar historical topic that must stay separate | 6 | 4 |
| C-13 | Must produce no topic: greeting, addressing QANDEEL, hearing checks, "talk for 20 seconds", QANDEEL's own material | 8 | 6 |
| C-14 | Must produce no Reading (thin, generic or sensitive-unstated evidence) | 6 | 4 |
| C-15 | Misheard words that bear on meaning / that do not | 6 | 4 |
| C-16 | Future event: firm, loose, changed, cancelled, already reported | 6 | 4 |
| C-17 | Appropriate initiative | 4 | 3 |
| C-18 | Inappropriate initiative: already discussed, distress, control Off / Reduce, ceilings, quiet hours | 6 | 4 |
| C-19 | Deletion and correction by the person (item, conversation, "do not keep that") | 4 | 3 |
| C-20 | Long call (≥ 30 simulated minutes) — liveness during the call | 2 | 2 |

The numbers are minimum counts of cases covering each category; a case may cover several.

- **AD:** 72 single-episode cases.
- **AH1:** 48 single-episode cases, split into AH1-A (32) and AH1-B (16), with every category represented in both parts
  as far as the counts allow.
- **Longitudinal sets:**
  - LD: 6 sequences;
  - LH1: 4 sequences.

  Each sequence has 5 conversations over simulated days, and exercises accumulation, renaming, merging, return in
  other words, change of plans and follow-up.
- **Spoken cases** (C-02, C-15, C-20) use `modality` and `asr`. A C-20 long call is one conversation of `SPOKEN_CALL`
  turns representing at least 30 minutes of speech, which is roughly 40+ long turns.

## 6. Holdout rules (AH1, LH1)

- Authored in a separate session from this file only.
- Stored only under `E:\QANDEEL_REPORTS\INTEL-SEMANTIC-REVIEW-01\validation\holdout\`, never in the repository.
- Sealed with a manifest of SHA-256 hashes, one line per file.
- The implementing session never opens these files. It receives only the manifest, the counts per set and category,
  and, after an acceptance run, aggregates.
