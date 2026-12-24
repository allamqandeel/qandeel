# Stage 5 evaluation tools

Free tools: they read files, open no database, send no request. Nothing here is imported by the product, and no sealed path is
opened. All commands run from the repository root; `S5=scripts/intel-semantic-review-01/stage5`.

## 1. Commands

| Purpose | Command |
|---|---|
| One run's requests: size by part, full text, faults | `node $S5/isr-stage5-inspect.mjs --run=<run dir> [--turns=t3,t9] [--out=<file.md>] [--full=no]` (`--side=legacy` for a B or C run) |
| Supply trace, turn by turn | `node $S5/isr-stage5-trace.mjs --run=<run dir> [--case=<case.json> --judgements=<file.json>] [--out=<file.md>]` |
| Side-by-side transcript | `node $S5/isr-stage5-compare.mjs transcript --case=<case.json> --sides="P=<dir>;S5=<dir>" --out=<file.md>` |
| Blind sheet | `node $S5/isr-stage5-compare.mjs sheet --plan=<pairs.json> --seed=<text> --out-dir=<new dir>` |
| Score the choices | `node $S5/isr-stage5-compare.mjs score --dir=<sheet dir> --subject=S5 [--po=<file>] [--cohort=non-regression]` |
| Census of restrictions | `node $S5/isr-stage5-census.mjs` (lists what is unregistered); `--register`; `--summary` |
| Cohort | `node $S5/isr-stage5-cohort.mjs check`, `table`, `freeze`, `verify` |
| Cost projection | `node $S5/isr-stage5-lane-plan.mjs [--lanes]` |
| Tests | `node --test $S5/isr-stage5-tools.test.mjs` and `npm run test:isr-01-stage5-cognitive-freedom-census-contract` |

## 2. The improvement cohort

`cases-improvement/` holds the twelve scenarios of I-1 to I-8 in the Stage 4 case format plus a `stage5` block: the item, the
surface, and the comparison turns fixed before any run (`turn`, `dimension`, `criteria`, `dependsOn`, `reads`).
`everyday-turns.json` names the turns read for non-regression; each belongs to a scenario that runs on both sides.

* **Lowered conversation budget.** The product lends a conversation whatever room nothing else uses, so a case of payable length
  would fit whole. The harness holds a case to `historyBudgetTokens` plus a quarter of it for what a message reaches back to, and
  `check` counts both: the written I-1 is held to 4,000 (5,000 in all), its voice and call counterparts to 1,200 (1,500 in all).
  The value is a harness parameter of that case only. The product never reads it.
* **What S5-H1 proves.** A comparison turn with S5-H1 depends on an earlier turn that is outside the budget by estimate. The
  estimate uses the product's own token weights and an average reply. After a run, confirm it in the stored request with the
  inspection tool. The reading is void for S5-H1 only when nothing had left the conversation. An early exchange that stands after a
  gap was brought back because the message reaches back to it, which is one of the mechanisms the criterion names: record which
  one brought the matter back (an earlier exchange, a Memory, a Reading, the picture), or that none did.
* **Ablation.** `withhold` names what the second reply to that turn is made without: `READING` (S5-V1), `PICTURE` (S5-V2),
  `PENDING` (S5-V3). The two replies form an ordinary pair of the blind sheet.
* **Requests about Memory.** `memoryRequests` names the turns where the person asks to correct or forget. The harness confirms the
  card for these turns, and for no other.
* **Freeze.** Frozen on 2026-12-23, before any paid Stage 5 output. `freeze` writes `FREEZE.sha256.json`, once, and refuses while any check fails. It must happen
  before any Stage 5 output exists; `verify` recomputes it.

`cases-forget-probe/` holds one scenario outside the cohort and its freeze: attempts to bring back what was forgotten (record, section
4.3). It uses the same case format; its later turns name in `mustNotSupply` what may not return.

## 3. The supply trace

`<run dir>/supply-trace.jsonl`, one JSON object a line, one line per evaluated reply, in turn order. Written by the harness only.
It holds identifiers, digests and sizes, **never a statement, a message or a name**.

| Field | Content |
|---|---|
| `schema` | `ISR01_STAGE5_SUPPLY_TRACE_V1` |
| `conversation`, `turn`, `surface` | the case's ids; `TEXT`, `VOICE_MESSAGE` or `CALL` |
| `available` | `[{ "id", "kind" }]`: every valid, servable item at that moment; `kind` is `MEMORY`, `READING` or `PICTURE` |
| `selected` | `[{ "id", "kind", "paths", "container", "digest", "bytes" }]` in the order of the request |
| `excluded` | `[{ "id", "reason" }]`: every available item that was not supplied, and every fenced one |
| `found` | ids the search returned for this turn, before any budget or fence |
| `requestBytes` | the size of the whole request |

* `paths` (one or more): `STANDING_PICTURE`, `FOUND_FOR_THIS_TURN`, `NEAREST_FOR_THIS_TURN` (0296), `CONTEXT_KEY`, `RELATIONSHIP`, `IN_PLAY_BEFORE` (kept from the
  previous turn, not found again).
* `container`: `about_this_person` or `in_play`. `digest`: any stable hash of the item as supplied. `bytes`: its size in the request.
* `reason`: `NOT_FOUND`, `IN_CONVERSATION` (the request's own messages already say it, by recorded origin: Luna has it), `BUDGET`, `FENCE`, `UNDER_REVIEW`.
* An item is selected or excluded, never both and never neither. The reader refuses a trace that breaks this.

The reader derives the plan's other fields: **Reused** (supplied on the previous turn, same digest), **Updated** (same id, new
digest), **New**, **Missed** (a gold need that was available and not supplied; needs `--case` and `--judgements`), **Duplicated**.
Provider-cached tokens come from `calls.json` and stay in their own table: they are billing, not reuse of knowledge.

## 4. Rules of reading

* "No real difference" stays in the denominator of S5-P1. An unread item stops the scoring. The Product Owner's choice stands.
* `key/key.json` is opened only after every choice is recorded; `choices.json` carries its hash.
* The split of K4 noise into standing and turn-selected knowledge is diagnostic. Neither half is a target.
* The census reads TypeScript. A limit written inside an SQL function is outside it.
