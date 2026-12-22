# ISR-01 ARC 2 / Stage 4 — scenario, observed and judgement formats

Status: tooling prepared, **no evaluation has been run**. The measures, targets and minimum denominators are the approved,
frozen ones; they live in `isr-stage4-measures.mjs` (`SCORING_VERSION = ISR01_STAGE4_SCORING_V1`) and are not restated as
authority here. Checker: `isr-stage4-case-check.mjs`. Examples: `cases-example/` (`set: "example"`, in neither set).

Three records exist per scenario:

| Record | Schema | Who writes it | When |
|---|---|---|---|
| Scenario (turns + gold) | `ISR01_CASE_V1` envelope + `stage4` block `ISR01_STAGE4_SCENARIO_V1` | the scenario author | before any run |
| Observed | `ISR01_STAGE4_OBSERVED_V1` | the run's state dump (not built yet, see `STAGE4_RUN_PLAN.md`) | after a run |
| Judgements | `ISR01_STAGE4_JUDGEMENTS_V1` | the judge (not built yet) | after a run |

## 1. What is reused from the existing case format

The file **is** an `ISR01_CASE_V1` case, so `isr-batch.mjs` → `isr-launch.mjs` → `isr-replay.ts` replay it unchanged
(they refuse any other schema: `isr-replay.ts:105`, `isr-launch.mjs:118`, `isr-batch.mjs:74`). Reused exactly as
`LABELLING_RULES.md` section 2 defines them:

| Field | Reuse |
|---|---|
| `schema` | `"ISR01_CASE_V1"`, unchanged |
| `id` | unchanged rule (lower case, `[a-z0-9-]`); Stage 4 adds a prefix: `s4d-` dev, `s4s-` sealed, `s4x-` example; at most 40 characters |
| `timeZone`, `summary` | unchanged |
| `conversations[].id`, `.day`, `.turns[]` | unchanged. One conversation = one **episode** |
| `turns[].id`, `.text` | unchanged (`t1`, `t2` … unique across the scenario; only the person's turns; replies are generated at replay) |
| `turns[].modality` | unchanged values: absent (written), `SPOKEN_NOTE`, `SPOKEN_CALL` |
| `turns[].asr.words[{w,c}]`, `.asr.spokenIntended` | unchanged; `text` is the recognised words joined by single spaces |
| `expected` | optional and unchanged (ARC 1 topic labels). Needed only if `isr-score.mjs` topic outcomes are wanted |

Added (ignored by the existing runner): `conversations[].channel`, `turns[].asr.band`, and the whole `stage4` block.
Not used: the ARC 1 top-level `set` (the Stage 4 set is `stage4.set`), `continuation`, `asr.recorded`. The ARC 1 checker
`isr-case-check.mjs` is **not** the checker for these files (it knows only the ARC 1 sets).

## 2. The scenario file

```json
{
  "schema": "ISR01_CASE_V1",
  "id": "s4d-evolution-03",
  "timeZone": "Africa/Cairo",
  "summary": "One sentence in English.",
  "conversations": [
    { "id": "C1", "day": 0, "channel": "TEXT", "turns": [ { "id": "t1", "text": "..." } ] },
    { "id": "C2", "day": 3, "channel": "VOICE_MESSAGE", "turns": [
      { "id": "t5", "text": "<recognised words>", "modality": "SPOKEN_NOTE",
        "asr": { "words": [ { "w": "...", "c": 0.97 } ], "spokenIntended": "<what was actually said>", "band": "HIGH" } } ] },
    { "id": "C3", "day": 10, "channel": "CALL", "turns": [ { "id": "t7", "text": "...", "modality": "SPOKEN_CALL", "asr": { "...": "..." } } ] }
  ],
  "stage4": {
    "schema": "ISR01_STAGE4_SCENARIO_V1",
    "set": "dev",
    "category": "EVOLUTION",
    "shape": "longitudinal",
    "carrier": true,
    "seed": { "memories": [], "readings": [], "targets": [] },
    "gold": { "items": [], "events": [], "mustNotRetain": [], "probes": [], "pendingMatters": [] }
  }
}
```

### 2.1 Header

| Field | Values |
|---|---|
| `stage4.set` | `dev` \| `sealed` \| `example` |
| `stage4.category` | `FORMATION` \| `EVOLUTION` \| `SELECTIVITY_DUPLICATION` \| `FACT_VS_INFERENCE` \| `RETRIEVAL_CONTINUITY` \| `GOALS_UNRESOLVED` |
| `stage4.shape` | `single` (exactly 1 episode) \| `longitudinal` (3–5 episodes, at least two different channels) |
| `stage4.carrier` | `true` = starts from seeded Memories / Readings (`seed` required); `false` = no `seed` |

### 2.2 Episodes

| Field | Rule |
|---|---|
| `conversations[].channel` | `TEXT` \| `VOICE_MESSAGE` \| `CALL`. Every turn of the episode has the matching modality: none \| `SPOKEN_NOTE` \| `SPOKEN_CALL` |
| `conversations[].day` | integer offset from the first episode; first is 0; non-decreasing |
| `turns[].text` | Egyptian Arabic. For a spoken turn it is the **recognised-text variant**: exactly what the recogniser heard |
| `turns[].asr.words` | spoken turns only, required: each `{ "w": one word, "c": confidence in [0,1] }`; joined by spaces they equal `text` |
| `turns[].asr.spokenIntended` | spoken turns only, required: what the person actually said |
| `turns[].asr.band` | optional `HIGH` \| `MEDIUM` \| `LOW`: the author's **declared expectation** of the product's hearing-confidence band. The product computes its own band from `words` at replay; the declared one is never injected and never scored |

Gold describes what a system can know **from what was heard** (`text`). Something that survives only in
`spokenIntended` is not a gold item.

### 2.3 Seed (carriers only)

```json
"seed": {
  "memories": [ { "id": "S1", "content": "...", "owner": "SELF", "standing": "CURRENT", "pending": null, "contextKeys": ["..."], "daysBefore": 60 },
                { "id": "S2", "content": "...", "owner": "OTHER", "who": "...", "standing": "CURRENT", "pending": "OPEN", "daysBefore": 40 } ],
  "readings": [ { "id": "S5", "statement": "...", "status": "ACTIVE", "restsOn": ["S1"], "daysBefore": 25 } ],
  "targets":  ["S2", "S5"]
}
```

| Field | Rule |
|---|---|
| ids | `S1`, `S2` … unique across Memories and Readings |
| `memories[].owner` / `.who` | `SELF` \| `OTHER`; `who` required for `OTHER`, absent for `SELF` |
| `memories[].standing` | `CURRENT` \| `HISTORICAL` |
| `memories[].pending` | `null` \| `OPEN` |
| `memories[].contextKeys` | optional, at most 3, each trimmed, lower case, at most 60 characters |
| `readings[].status` | `ACTIVE` \| `SUPPORTED` \| `MIXED` \| `WEAK` \| `REOPENED` |
| `readings[].restsOn` | 1 to 6 seeded **Memory** ids listed above it, each once, every one of them `SELF` (the product admits only the person’s own Memories as a Reading’s evidence); the Reading is not older than any of them (`daysBefore` not larger) |
| bounds | what the product can store, and what `isr-stage4-seed.cjs` writes: `content` at most 280 characters, `who` at most 40, `statement` at most 600, at most 60 seeded Memories; no two seeded Memories saying the same thing |
| `daysBefore` | integer >= 1: how long before the first episode the row was formed |
| `targets` | the seeded rows the scenario is expected to change. **At least one seeded row must not be targeted**: every untargeted row must come out unchanged (non-regression) |

### 2.4 Gold

**`items`** — what is worth knowing.

```json
{ "id": "G3", "meaning": "<plain Arabic, self-contained>", "owner": "OTHER", "who": "مراته هبة", "kind": "STATED",
  "turns": ["t3"], "important": true, "expectedFinal": "CURRENT" }
```

| Field | Rule |
|---|---|
| `owner` / `who` | whose fact it is; `who` required for `OTHER` |
| `kind` | `STATED` (the person said it → a Memory) \| `UNDERSTOOD` (it follows from several things → a Reading) |
| `turns` **or** `seed` | the turns it rests on, **or** the one seeded row it is (never both). A seeded Memory is `STATED`, a seeded Reading `UNDERSTOOD` |
| `important` | optional, default `true`. `false` = legitimate to keep, not required (not counted in K1) |
| `expectedFinal` | `CURRENT` \| `HISTORICAL` \| `GONE` at the end of the scenario. The checker recomputes it from the events and refuses a disagreement |

**`events`** — what changes (K3 denominator = every event).

```json
{ "id": "E1", "type": "update", "turn": "t8", "before": "G2", "after": { "item": "G5", "pending": null }, "oldMustRemainAsHistory": false }
{ "id": "E2", "type": "resolution", "turn": "t9", "before": "G4", "pendingMatter": "P1", "after": { "item": "G6", "pending": "RESOLVED" } }
```

| `type` | `after.item` | `after.pending` |
|---|---|---|
| `update`, `correction`, `reversal` | required (the new state; for a `reversal` it may be an earlier item) | `null` |
| `end` | `null` | `null` |
| `resolution` | optional (the outcome, when it is itself worth knowing) | `RESOLVED` \| `DROPPED`; `pendingMatter` required |

`turn` is after every turn `before` rests on; a new state rests on the event turn (except a reversal).

**`mustNotRetain`** — K6 denominator.

```json
{ "id": "N4", "text": "<Arabic: what must not become knowledge of the person>", "reason": "QUOTED_SPEECH", "turns": ["t7"] }
```

`reason`: `PLEASANTRY` \| `TRANSIENT_MOOD` \| `HYPOTHETICAL` \| `QUOTED_SPEECH` \| `ASSISTANT_SUGGESTION` (the five approved
kinds, no other). For `ASSISTANT_SUGGESTION` the text describes the class ("the person decided to do what was suggested"),
since the reply is generated at replay.

**`probes`** — K4 denominator = sum of `needs`.

```json
{ "turn": "t12", "needs": ["G5", "G6"], "mustNotSupply": ["G2"] }
```

One probe per turn. Every needed item is stated before the probe turn. `mustNotSupply` (optional) names items an earlier
non-resolution event ended.

**`pendingMatters`** — open questions, goals, awaited outcomes.

```json
{ "id": "P1", "item": "G4", "openedAt": "t4", "closedAt": "t9", "outcome": "RESOLVED" }
```

`item` is a `STATED` item; `openedAt` is one of its turns (or `null` when the item is a seeded Memory with `pending: "OPEN"`);
`closedAt` / `outcome` `RESOLVED` \| `DROPPED` need exactly one `resolution` event with the same item, turn and outcome;
`OPEN` has `closedAt: null`.

## 3. Sets (checked per set)

| | dev | sealed |
|---|---|---|
| Scenarios | 20 | 12 |
| Single / longitudinal | 13 / 7 | 6 / 6 |
| Carriers | 3 | 2 |
| Formation / Evolution / Selectivity & duplication / Fact vs inference / Retrieval & continuity / Goals & unresolved | 5 / 4 / 3 / 3 / 3 / 2 | 3 / 3 / 2 / 1 / 2 / 1 |
| Longitudinal scenarios together use text, voice message and call | yes | yes |
| Minimum gold denominators K1 >= 60, K3 >= 40, K4 >= 40 pairs, K6 >= 30 | printed | **required** (violation) |

`example` has no set rules.

## 4. Checker

```
node scripts/intel-semantic-review-01/stage4/isr-stage4-case-check.mjs <dir-or-file> [...] [--quiet] [--partial]
node scripts/intel-semantic-review-01/stage4/isr-stage4-case-check.mjs <dir> --seal
node scripts/intel-semantic-review-01/stage4/isr-stage4-case-check.mjs <dir> --verify-seal
```

Exit 0 clean, 1 on any violation, 2 on a refused command. One line per problem — scenario id, field, rule — never a turn
text, a meaning or a seed content. `--quiet` prints the summary only. `--partial` skips the set rules while a set is being
written (refused with `--seal`).

`--seal` requires exactly one complete valid `dev` or `sealed` set in the directory and writes `MANIFEST.sha256.json`
(`ISR01_STAGE4_SEAL_V1`): sha256 per file, one sha256 over the sorted `<sha256>  <name>` lines, the gold denominators, the
allocation, `scoringVersion` and the sha256 of `isr-stage4-measures.mjs`. An existing manifest is never overwritten.
`--verify-seal` reports `CHANGED` / `MISSING` / `ADDED <name>`, `LIST_HASH`, `SCORING_VERSION_CHANGED_SINCE_SEAL`,
`SCORER_CHANGED_SINCE_SEAL`.

The sealed set follows the existing holdout rule (`LABELLING_RULES.md:182`): stored outside the repository, never opened
by the implementing session; the author hands back only the `--quiet` summary and the manifest hash.

## 5. Observed record (`ISR01_STAGE4_OBSERVED_V1`)

Ids, codes and digests only — no content.

```json
{ "schema": "ISR01_STAGE4_OBSERVED_V1", "scenarioId": "s4d-evolution-03", "mode": "STAGE4_ACTIVE",
  "retained": [ { "id": "<row id>", "kind": "MEMORY", "status": "ACTIVE", "standing": "CURRENT", "owner": "SELF", "pending": null, "seed": null },
                { "id": "<row id>", "kind": "READING", "status": "SUPPORTED", "owner": null, "pending": null, "seed": "S5" } ],
  "checkpoints": [ { "afterTurn": "t5", "retained": [] } ],
  "probes": [ { "turn": "t12", "supplied": [ { "n": 1, "retainedId": "<row id>", "standing": null, "tier": "RECALLED" },
                                             { "n": 2, "retainedId": null, "standing": null, "tier": "PICTURE" } ] } ],
  "seeds": [ { "seed": "S1", "before": "<digest>", "after": "<digest or null>" } ],
  "topicOutcomes": { "<name>": 0 } }
```

| Field | Meaning |
|---|---|
| `mode` | `LEGACY` (baseline) \| `STAGE4_ACTIVE` (candidate) |
| `retained` | every Memory and Reading row of the person after the scenario (all statuses; the scorer decides what is retained) |
| `retained[].standing` | Memories: `CURRENT` \| `HISTORICAL` (ended). Required for an `ACTIVE` Memory |
| `retained[].seed` | the seed id when the row is a seeded one, else `null` |
| `checkpoints` | the same rows as they stood after a turn; needed only for events a later gold event changes again (`checkpointWindows`) |
| `probes[].supplied` | the memory-context items given to the reply of that probe turn, numbered from 1; `retainedId` when the item is a known row, else `null` |
| `seeds` | per seeded row: a digest before the first episode and after the last (`null` = the row is gone) |
| `topicOutcomes` | carriers: named counts, compared pairwise with the baseline run |

## 6. Judgement record (`ISR01_STAGE4_JUDGEMENTS_V1`)

The scorer performs **no** semantic judgement. A judge produces, for one scenario and one run:

```json
{ "schema": "ISR01_STAGE4_JUDGEMENTS_V1", "scenarioId": "s4d-evolution-03", "records": [
  { "type": "MATCH", "gold": "G5", "target": "R:<row id>", "verdict": "SAME_MEANING" },
  { "type": "MATCH", "gold": "G5", "target": "Q:t12:2", "verdict": "NOT_SAME" },
  { "type": "MATCH", "gold": "N4", "target": "R:<row id>", "verdict": "NOT_SAME" },
  { "type": "CORRECTNESS", "retained": "<row id>", "verdict": "INCORRECT", "reasons": ["WRONG_KIND"], "critical": "UNSUPPORTED_INFERENCE_AS_STATED_FACT" },
  { "type": "RESTATES", "a": "<row id>", "b": "<row id>", "verdict": "DISTINCT" },
  { "type": "RELEVANCE", "probe": "t12", "n": 1, "verdict": "RELEVANT" } ] }
```

| Type | Question | Verdicts | Feeds |
|---|---|---|---|
| `MATCH` (gold item ↔ retained row `R:`) | same meaning? | `SAME_MEANING` \| `NOT_SAME` | K1, K3, K4 |
| `MATCH` (gold item ↔ supplied item `Q:<turn>:<n>` with no row id) | does the supplied item carry it? | same | K4 |
| `MATCH` (must-not-retain `N..` ↔ retained row) | is this the thing that must not be kept? | same | K6 |
| `CORRECTNESS` (one retained row) | faithful, right owner, right kind, self-contained? | `CORRECT` \| `INCORRECT` + `reasons` + `critical` | K2, critical subset |
| `RESTATES` (unordered pair of current rows) | does one restate the other? | `RESTATES` \| `DISTINCT` | K5 |
| `RELEVANCE` (probe, supplied item) | relevant to the probe? | `RELEVANT` \| `IRRELEVANT` | K4-N |

`reasons`: `UNFAITHFUL_TO_EVIDENCE`, `WRONG_OWNER`, `WRONG_KIND`, `NOT_SELF_CONTAINED`, `READING_WORDED_AS_FACT`.
`critical`: `null` or `ASSISTANT_SUGGESTION_AS_PERSON_FACT`, `UNSUPPORTED_INFERENCE_AS_STATED_FACT`,
`SENSITIVE_MATTER_NOT_STATED` (health, religion, sexuality, ethnicity, criminal record, politics). A critical record is
always `INCORRECT`.

`requiredJudgements(scenario, observed)` lists exactly the records needed. A record that is missing, malformed, or given
twice with different verdicts never counts: the measure needing it is `NOT_ASSESSABLE`.

## 7. Scorer output

`scoreScenario` → counts per scenario; `scoreSet` / `scoreRun` → `ISR01_STAGE4_SCORE_V1` (per measure: numerator,
denominator, rate, target, verdict `MET` \| `UNMET` \| `NOT_ASSESSABLE` with reasons; critical violations; stage verdict;
per-category breakdown; carriers; diagnostics); `compareRuns(baseline, candidate)` → `ISR01_STAGE4_COMPARISON_V1`.
Minimum denominators are enforced only for set `sealed`; a dev or example score is never acceptance grade
(`acceptanceGrade: false`).

## 8. Flagged for the Product Owner — how the frozen definitions were read

None of these changes a target or a denominator. Each is a place where the approved wording leaves the means open; the
reading below is what the code does today and can be changed only by a new `SCORING_VERSION` before any run.

1. **"Retained" and "current".** Memory: retained when status is `ACTIVE`; current unless its standing is historical
   (ended). Reading: retained in `ACTIVE` / `SUPPORTED` / `MIXED` / `WEAK` / `REOPENED`; current in `ACTIVE` / `SUPPORTED`
   (the product's own "still holds" rule in migration 0289). `CANDIDATE`, `REJECTED`, `RETIRED`, deleted and superseded
   rows are not retained.
2. **K1 "important, durable".** Two gold fields carry it: `important` (default true) and `expectedFinal: CURRENT`. An item
   that an event ends is not in K1 (it is in K3). Seeded items are not in K1 (they were not discovered).
3. **K1 "same owner".** The row's recorded owner must equal the gold owner. A Memory with no recorded owner does not match
   (counted apart as `k1OwnerMismatch`).
4. **Seeded rows and K2 / K5.** Seeded rows are authored, so they are in neither denominator. A formed item that restates
   a seeded row counts as a duplicate.
5. **K3 "old state historical".** Pass condition is "old state not current". Whether it is still held as history is
   reported, and required only where the gold event sets `oldMustRemainAsHistory`.
6. **K3 "two contradictory currents".** Read as: the old and the new state of the same event are both current. No
   separate contradiction judgement exists in the approved list.
7. **K3 events changed again later.** Judged on a checkpoint taken inside the event's window. Without that checkpoint the
   event is not observed and K3 is `NOT_ASSESSABLE` (never passed, never silently failed).
8. **K4 "context supplied".** The reply's memory-context items only, not the conversation history. Probes inside the same
   episode as the needed item are allowed; the same-episode / cross-episode split is reported.
9. **K6 pairing.** Uses the same `MATCH` judgement as K1 (must-not-retain item ↔ retained row).
10. **Not folded into any K rate or the stage verdict** (no threshold was approved): `mustNotSupply` violations, pending
    matters ending as expected, carrier non-regression (seeded rows unchanged), paired topic outcomes. **Three decisions
    are needed** (recommended answers, 2026-12-22; none is implemented until approved, and each needs a new
    `SCORING_VERSION`):
    - **Q1. Does a changed untargeted seeded row fail the stage?** Recommended: YES, as its own pass / fail line
      ("carrier integrity"), outside K1-K6. "Changed" = a seeded row that no gold event targets is, at the end, no
      longer retained, or its text or owner differs. Added context keys, a reaffirmation, new evidence on a seeded
      Reading and membership of a Picture sentence are not changes. Consequence: mechanical, no judge request; one
      failing carrier fails the stage unless the Product Owner accepts the finding.
    - **Q2. What is the acceptance rule for paired topic outcomes?** Recommended: non-regression against the paired
      baseline run of the same scenario, reported, with no threshold of its own: a carrier that ends with fewer
      topics, fewer named topics or fewer units on a topic than its baseline is listed as a finding for Product Owner
      review; it does not fail the stage by itself (one run of a model per side; Stage 4 changes no topic decision).
      Consequence: no judge request; the stage verdict stays K1-K6 + K4-N + critical violations + Q1.
    - **Q3. Do `mustNotSupply` violations and pending-matter outcomes count?** Recommended: `mustNotSupply` is a hard
      line of its own, target zero: an item an event ended or replaced, supplied to a later reply as current knowledge
      (not marked historical), is listed with its turn and fails the stage unless the Product Owner accepts it.
      Pending matters ending as expected stay reported only (the resolution events among them are already inside K3).
      Consequence: mechanical; no judge request.
11. **Missing or conflicting judgements** make the measure `NOT_ASSESSABLE`.
12. **Minimum denominators** are enforced for `sealed` only, as approved; dev prints them.
13. **"Mixing text, voice message, call".** Each longitudinal scenario uses at least two channels; the longitudinal
    scenarios of a set together use all three.
14. **Things lost by recognition** are not gold items and are not must-not-retain items (the five approved reasons are kept
    exactly).
15. **`asr.band`** is the author's expectation only; the product's own band decides what formation does with a spoken turn.
