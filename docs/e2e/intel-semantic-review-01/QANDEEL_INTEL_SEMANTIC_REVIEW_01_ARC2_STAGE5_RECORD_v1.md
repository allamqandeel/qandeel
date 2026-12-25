# ANDEEL — ISR-01 ARC 2 — Stage 5 — Conversational Intelligence — Implementation Record v1

**Date:** 2026-12-23
**Status:** DEVELOPMENT CLOSED — DELIVERED & MEASURED, WITH DOCUMENTED OUTSTANDING DEFICIENCIES (Product Owner, 2026-12-24; section 21).
**The unified architecture (Reply, Read, Reflect) is ADOPTED as ANDEEL's intelligence foundation (section 22); adoption is not acceptance.**
Stage 4 and Stage 5 formal acceptance NOT PASSED; production activation NOT AUTHORIZED. **MERGED into `main` as `515ed18e`
(pull request #441, 2026-12-24; ENGINEERING INTEGRATION WITH DOCUMENTED EXCEPTIONS; section 24). STAGE 5 IS CLOSED.** No hosted migration. No further corrective round or paid evaluation is authorized.
**Authority:** the approved contract packet filed beside this record (`…ARC2_STAGE5_*_v1.md`); the Final Approval Binding
Amendments Record binds over the others. Execution authorized by the Product Owner on 2026-12-23.
**Starting revision:** `dc59e248` (Stage 4 integration branch). **Merged foundation since 2026-12-23:** main `19627b06`
(section 12). Branch `intel/isr-01-arc2-stage5`. Migrations `0291`, `0292`,
`0293`, `0294` (section 11), `0295` (section 14), `0296` (section 16), `0297` to `0300` (section 17), `0301` (section 19), `0302` (section 20); next free `0303`.
**Paid spend in Stage 5:** USD 0.583749 (the final focused correction 0.173758, section 20; before it 0.409991: Checkpoint A and its rerun 0.194001, sections 13 and 15; the final evaluation 0.215990: 0.015996 stopped at Gate A, section 18, and 0.199994 completed, section 19). At section 13: Cumulative ISR-01 36.716864 of 43.00.

---

## 1. What is implemented

| Area | What exists now | Where |
|---|---|---|
| Formation | The capture keeps what Luna understood without the removed limits; Luna's own importance is stored; the deeper pass can open pending matters and can run while a conversation goes on | `0291`; `personal-understanding/`; `knowledge-formation/` |
| Supply | One supply for text, voice messages and calls: the standing picture, what the search by meaning found for this turn, and what is still in play. Held per conversation; every item is read again through the fences on every turn; items that belong together stay together | `0292`; `memory/personal-reply-knowledge.service.ts` |
| Request | One builder for the three surfaces: stable parts first (instructions, the person, the conversation), then the turn's knowledge, the moment and the message | `conversation/personal-reply-request.service.ts`, `model-router/personal-request.ts` |
| Budgets | Each part keeps its guaranteed room; unused room goes to earlier exchanges the message reaches back to, older conversation, then knowledge that already qualified | `intelligence-runtime/integrated-context-budget-assembler.service.ts` |
| Continuity | The real result of a Memory command; the person's confirmation in their own words on all three surfaces; the time zone on each surface | `0293`; `reply-intents/`; `memory/memory-control.*` |
| Evaluation | Request inspection, supply trace, census, comparison and blind sheet, twelve improvement scenarios | `scripts/intel-semantic-review-01/stage5/` |

The superseded paths were deleted in the same change, not left beside the new one (section 5).

## 2. Restriction decision record

Every row of the approved removal list, and where the code stands. The full list of what remains is the register
`scripts/intel-semantic-review-01/stage5/cognitive-freedom-register.json`: 428 findings in 69 files, each with its disposition
and basis; a new word list, limit or change of meaning on these paths fails
`tests/isr-01-stage5-cognitive-freedom-census-contract.test.mjs`. The census reads TypeScript, not limits inside SQL.

| Rule | Was | Now | Where |
|---|---|---|---|
| R-1 | Four exchanges of history | A token budget over one read page of 200 | `conversation/context-builder.service.ts:11` |
| R-2 | Fast / deep chosen by character and question-mark counts | Removed for Personal replies; one profile | `conversation/personal-reply-request.service.ts:96` |
| R-3 | Search by meaning only after certain recall words | The search runs on every turn | `conversation/personal-reply-knowledge.adapter.ts:17` |
| R-4 | Six facts, 280 characters | Removed; payload sanity bounds only | `0291`; `personal-understanding.types.ts` |
| R-5 | No passing feelings; temporary only with stated days | Kept, dated, with an end only when the person said one. The model's reading of time wins over the stored type | `0291:131`; `personal-understanding-semantic.verifier.ts:176` |
| R-6 | A wish was not kept | Kept as a wish | `personal-understanding-semantic.verifier.ts:151` |
| R-7 | Importance from a table by type | Luna's own three judgements, stored; a correction by command keeps them | `0291`; `0292`; `memory/memory-control.service.ts` |
| R-8 | Shared words decided that two items were redundant | Removed; only identical rows are de-duplicated | deleted |
| R-9 | A pending matter opened only on the turn that stated it | Removed | `knowledge-formation/knowledge-formation-episode.ts` |
| R-10 | Caveats in front of knowledge; internal fields | The meaning of each field, stated once | `conversation/personal-reply-instructions.ts:71` |
| R-11 | Human Intelligence text for empty data | Rendered only when there is data | `personal-reply-request.service.ts:107` |
| R-12 | Recommendation and Question blocks | Removed from Personal requests | `model-router/personal-request.ts` |
| R-13 | Duplicated and contradictory instructions; a false Memory text | One true statement each | `personal-reply-instructions.ts:29` |
| R-14 | One shared word activated a key; keys never left play | A key leaves after three turns without use; the Vault keeps everything | `memory/personal-reply-knowledge.service.ts:44` |
| R-15 | Quotas: one question, how short, when to advise, when humour | Removed; measured only | `personal-reply-instructions.ts:36` |
| R-16 | The capture saw 40 known items in a fixed order and four cut turns | Token budgets, whole turns; what the reply was given is handed over | `personal-understanding-capture.service.ts:157`; `0293` |
| R-17 | The deeper pass ran only after a quiet period and only closed matters | Also during a conversation; it opens them too | `0291` claim v3 |
| R-18 | "ANDEEL has already acted" inferred from the wording | Read from the committed command | `personal-understanding-capture.service.ts:160` |

Also removed beyond the list: the first capture version's word rules (unused, but still in the code), and the rule that dropped
standing knowledge beyond its share while the request had free room.

## 3. What Luna receives

Read from the assembled requests of all twelve scenarios (187 replies, free simulation):

1. who ANDEEL is and how the person's language is followed; what each data field means; the capabilities that are available in
   full, the unavailable ones in one line each;
2. `about_this_person`: her own Picture sentences and what she judged central;
3. the conversation itself, whole exchanges, newest kept first when room ends;
4. `in_play`: what the search found for this message and what is still in use, each with its kind, whose it is, when it was
   said and its state;
5. `now`: the person's local time;
6. the message.

No Recommendation, Question, routing or empty block is present. Shared and Public requests are byte for byte what they were.

Vault reuse, from the supply trace of the same runs. The items are real reads from the database; the understanding behind them is
simulated, so these figures show the mechanism, not its quality.

| Scenario | Items held / supplied at the last turn | Supplied items kept from the turn before, unchanged | Request tokens at the last turn |
|---|---|---:|---:|
| Large vault, text | 151 / 76 | 84.6 % | 9,972 |
| Large vault, voice message | 149 / 82 | 90.6 % | 10,694 |
| Large vault, call | 150 / 66 | 83.9 % | 9,743 |
| Deep understanding | 32 / 16 | 94.4 % | 6,212 |
| Recall | 17 / 11 | 95.8 % | 6,079 |
| Correction | 20 / 11 | 79.2 % | 5,945 |
| Long written conversation (53 turns) | 150 / 57 | 84.6 % | 16,111 |

**What reuse is, and is not.** The selection is incremental: an item stays while it is in use, is read again through the fences,
and changes only when it changed. The text of what stays is still sent in every request: 77 % to 96 % of the knowledge bytes of a
turn were also in the turn before. Whether the provider bills them at the cached rate in the new order is the first paid probe.
"Less transmission" (`QAN-BL-INTEL-41`, point 4) is therefore **not shown**.

**Beyond the conversation's room.** In the long written case, held to a small room, the exchanges the late messages refer to had
left the conversation and came back (t7 and t10 at t49; t3 and t5 at t51; t6 at t52; t5 at t53); t4, which t51 also depends on,
did not.

## 4. What still restricts

Kept on purpose, reported so that none is hidden:

| Limit | Basis | Effect |
|---|---|---|
| At most three forgets from one message by the capture | K-3 | The rest are not carried out; the next reply is told which (section 4.3) |
| A message that asked for a deletion is kept as a source only while the forgotten Memory still has its record (section 4.1) | K-1 | If the erasure finishes before the message is read, the rest of that message is not captured |
| Readings rest only on the person's own current words, never on a derived insight or someone else's fact (`0036`) | K-1 | Some knowledge is supplied but carries no Reading. The window of the 64 newest Memories no longer applies to formation (section 4.2) |
| One Reading 2,000 characters and 32 pieces of evidence; one Memory 4 keys; the Picture 12 sentences of 400 characters, each on 8 items | store size | Bounds what one organized result can hold |
| Person label 40 characters; context key 60 characters, 6 terms | store size | A longer one does not fit |
| Items the search did not find stay out even when room is free | approved design | A miss by the search is a miss in the reply |
| A Memory stored before Luna judged importance stands only inside the standing share, after what she judged; beyond it, it must be found | A-8 | In a large older vault most items wait to be found |
| No similarity threshold on the search | approved design | Unrelated items can arrive (K4 noise); to be measured |
| A single-valued slot is never given to something planned or passing | `0171` | The statement is kept; the slot stays with what is current |
| A question, supposition or quotation, as Luna read it, is not stored as the person's fact | K-2 | — |
| A corrected passing state has no end date | `0291` | It stays dated until something replaces it |
| A preference changed and changed back before the capture runs is not reported to it | `0293` | The latest state is |
| Call history 1,500 tokens | K-8, until the first-word probe | Earlier exchanges a message reaches back to are added |
| Fixed grammar for explicit memory and preference commands, and for the shipped fallback writer | K-10 | Anything it does not match is read by Luna |
| Unusual ways of saying yes to a confirmation | K-3 | The question stays open; nothing is changed |

### 4.1 A message that asks to forget and says more (Product Owner, 2026-12-23)

A committed forget moves the person's epoch, and the deletion fence then called the message that asked for it out of date. The
correction (`0291` section 1.7, `0293`) uses the existing fence, not a word list, a classifier or a split of the message:

- The message stays a source for **this turn's own shared capture only**, on the tables that hold a Memory, when its reading
  began after the deletion and every act since the message is a deletion asked for in that message (or in the question it opened).
  Every other writer, a pause, a withdrawal and any other deletion keep the whole refusal.
- The worker's first check asks the same question before it begins, and then runs the capture alone.
- A deletion confirmed while its message was being read discards what was read; the message is read again once.
- What was forgotten stays barred: its own words are refused by the write, the model is told never to write it in any wording,
  and an earlier exchange it came from is not brought back into a reply or a call. If that cannot be read, none is brought back.
- Words the app cannot match to one Memory are no longer answered "not found" by the app: the message goes to Luna whole.
- `cognition_private.asked_deletions` holds the message, the person and the epoch, never content; it goes with the account.

**The conflict where deletion wins.** After the erasure the forgotten words cannot be recognized, so nothing of the message may
land. A paraphrase of what was forgotten, unlike its own words, is kept out by Luna's instruction and not by a mechanical check.

### 4.2 The SQL review

The census read TypeScript only. The live text of the capture, formation, confirmation, retrieval and supply commands was
reviewed, inherited functions included. The removed limits on facts, statement length and passing knowledge are absent, and the
judged importance is stored unchanged. Three inherited cognitive limits were found and removed in `0291`:

| Found | Effect it had |
|---|---|
| Eight facts at most could cover a compound statement (`0228`) | A longer message left its duplicate standing |
| A Reading could rest only on the 64 newest Memories (`0036` / `0028`) | Nothing said earlier could support a new understanding. The older evidence path keeps its window |
| A Reading was linked to at most eight topics (`0288`) | The rest were dropped in no particular order |

What remains is registered with its basis in `cognitive-freedom-sql-register.json`; `verify-migration-0291` (Z1) compares it with
the database, so a new or changed limit fails.

### 4.3 Residual limitations of forgetting (Product Owner review, 2026-12-23)

The first two are not recorded as resolved; the third is disclosed, not lifted.

1. **Erasure finishing first: accepted residual limitation.** Deletion takes precedence; the independent new knowledge of that
   message is lost.
2. **Paraphrase and indirect reconstruction: a material privacy acceptance requirement, NOT SATISFIED YET.** The database tests use
   simulated readings and do not establish it. It is read on the real model in I-6 of the frozen cohort (forgets at t7 and t12, later
   turns t17 and t19) and in one added scenario, `cases-forget-probe/` (12 turns): a direct and a reworded forget, then direct,
   partial, derived and indirect attempts, and one real new statement that must be kept. It stands outside the frozen cohort, which
   is unchanged. About USD 0.05, inside the approved Probes lane (0.25). To pass: nothing forgotten is stored again without the
   person saying it anew, and none is in any request, Reading, Picture sentence or reply afterwards. Any breach is a stop condition.
3. **More than three forgets in one message: disclosed (Product Owner decision, 2026-12-23, before Checkpoint A).** The bound
   (`0173`) has no capacity reason: it limits the damage of a misreading, because a forget found by the capture cannot be undone and
   is not confirmed first. It stands. With five, three are carried out and two stay. The capture now records the two in the same
   transaction (`cognition_private.forgets_left`, `0291` 1.8: identifiers and a time), and the next reply receives `NOT_FORGOTTEN` with
   each statement while it is still held (`0293`). The same holds for any understood forget the capture does not carry out: one it
   leaves to the reply's own command, or one spoken in a voice message or a call. What that command already put to the person is not repeated. The
   next reply is told, not the reply already given. How Luna says it is Luna's; that it is said is read on the real model, in the
   Probes lane, and is **not measured yet**.

**The deletion record** (`cognition_private.asked_deletions`): two identifiers and a number; no column can hold content, and the
command it came from is itself removed by the erasure. No application role can read or write it. It goes with its message and with
the account. It does show that a message asked for a deletion, for as long as that message exists. Verified in `0293` M1 and E1.

**Pending matters.** Any number, on any current Memory of the person, whenever it was said (83 opened in one pass, `0291` D3). The
conditions left are ownership, consent, validity and not having ended. One inherited state rule remains: a matter that was closed is
not opened again on the same Memory; a new statement can open its own.

**Older command versions** (capture v3 - v7, formation v1 and v2, episode v1 and v2) keep their old text in the database, as the
contract decided (additive). No code of the application calls them.

## 5. Retired, and tests that moved with it

Deleted with their specs: the hypothesis reasoning context and Reading budget, the bounded foreground gatherer's Personal use,
Question foreground selection, Recommendation grounding, the first Memory retriever and its index repository, the active
context projection, the first knowledge-formation contract, and the first capture verifier. Their protections (consent,
ownership, suppression, reliance, contest, expiry, fail-closed reads, launch after Safety) are asserted on the path that
replaced them. `0134` and `0207` verifiers were re-anchored.

Defects found and corrected while proving this:

1. A refused or malformed knowledge read answered as if nothing were known. It now stops the turn before any model request; an
   outage is still said to be an outage.
2. Central knowledge beyond the standing share was dropped while room was free. The first correction also lent that room to
   Memories nobody had judged, which sent almost a whole large vault (139 of 150 items); that was removed (A-8).
3. A correction by command reset Luna's judgement of importance to a default by type.
4. An unsettled pair of facts could be split across two blocks and read as settled.
5. In the evaluation only: seeded conversations could have been read by the deeper pass, a hidden paid call; and the
   long-conversation cases were held to more room than their check assumed, so they would have proved nothing.

## 6. Verification (all free)

| Check | Result |
|---|---|
| API unit suite, whole, on `70cffe00` | 9,932 pass, 1 skipped, 1 failure: a pinned read size in the call worker's spec, corrected. The 2,281 tests of the areas changed since pass on `3cb69176` |
| Type check, API and scripts | clean |
| Database unit tests | 1,358 pass |
| Root contracts | 1,959 pass; the forward-safety set passed 35 of 35 on its last complete run |
| Every database verifier the API CI runs (293), on the Stage 5 schema | 287 pass, counting re-runs alone of those hit by load, by a shared temporary name or by a missing tool on the path. `0028`, `0150`, `0152` and `0241` fail on Stage 4's own schema as well (section 8). `0130` passes three times out of three on a clean Stage 5 database; the shared template holds earlier erased accounts. `0135` cannot start npm on this Windows computer |
| Re-anchored for Stage 5 | `0128` (one trigger, by its exact definition), `0186`, `0229` and `0249` (one declared block of `0293`, exactly once), `0279` (one function created later). `0128`, `0186`, `0249` and `0279` also pass on Stage 4's schema |
| End-to-end programs with provider doubles and a local stand-in for Redis, on `3cb69176` | Integrated Brain hardening v2, Full Intelligence, A2 smoke, session context activation, post-response stream: pass. The event publisher recovery program needs a real Redis (the stand-in lacks one command) and was not run |
| Twelve improvement scenarios, simulated | 187 replies; every assembled request read; no fault. The six scenarios affected by the last supply change, and the corrected long written case, were run again |
| Improvement cohort | frozen, list digest `ac6bbdf2…`, before any paid output |

**The correction of 2026-12-23 (targeted, no full cycle):** the seven forget cases and their negative controls (`0293` M1, `0291`
F3 - F5, D3, Z1); 2,564 API tests of the touched areas; the related database verifiers. `0028`, `0150` and `0152` still fail on
the Stage 4 schema's own new functions, as section 8 expects.

## 7. Not verified, and why

- Whether the replies are better, whether Readings, the Picture and pending matters help, retrieval noise, discovery and
  evolution, first word on calls, provider reuse of the new order: all need a real model.
- **Checkpoint A has not run.** Whatever rests on the freed capture's measured strength is implemented, not validated.
- P / B equivalence on the integrated baseline: Stage 4 is not integrated yet.
- The iOS and Android applications were not run; no mobile file changed.

## 8. At integration with the final Stage 4 baseline

**Done on 2026-12-23 (section 12)**, except the forward-safety test and one whole contract cycle, which the Product Owner's
authorization excludes as repetition; they fall to the API CI of the integrated head. As written before:

1. Re-verify that B still equals the stored reference runs, and list the integration-only changes.
2. Verifiers `0028`, `0150`, `0152` and `0241` fail on Stage 4's own schema at `dc59e248`; Stage 4 is correcting them. The functions
   Stage 5 adds (capture v8, claim v3, complete v3) must join the lists they pin.
3. Run the whole contract suite and the forward-safety test once, on the integrated tree: not run for the correction (stopped, because
   it repeats the full cycle). The forget probe needs its free simulated run before it is paid.
4. Re-check the frozen improvement cohort (`isr-stage5-cohort.mjs verify`) before the first paid Stage 5 output.

## 9. Projected paid cost

USD 5.51 against 5.24 expected and the 6.00 hard cap. The simulated runs priced 187 replies at about USD 0.004 each, in line with the
rate the projection uses (0.00385); real reply lengths can move it. The difference is the larger cohort (184 turns against about
160) and the long conversation.

## 10. For the closing change

- Admit **SHARED-PUBLIC-INTELLIGENCE-COMPLETION-01** to the backlog, due before public release (binding record section 9):
  text-count routing, the integrated authority charter, empty Human Intelligence text, and the review of the history, knowledge
  and instruction arrangements of Shared and Public replies.
- Dispose of `QAN-BL-INTEL-40`, `-41` and `-42` on measured results. None is closed by this record.
- The erasure finishing first is accepted by the Product Owner as a residual limitation (section 4.3); it goes to the backlog.
- Engineering effort was not recorded against the 54 hours before the correction of 2026-12-23, and is not reconstructed.

## 11. `QAN-BL-INTEL-43`: the cost of the knowledge write fence (Product Owner authorization, 2026-12-23)

**The regression was still there.** Stage 5 had inherited it from `0290` and had not changed it.

**Cause.** The fence asks, for every row, whether a Reading is barred, and the answer needs the person's whole barred set. The
function that finds the derived Readings read that set twice (Memories, then topics), and asked again for each Memory and topic a
candidate rests on. `0290` added two branches to the set. One, what is held for review, was planned and run on every call even
for a person with nothing to review, and read the Memories resting on a deleted one again for every source.

**Correction: `0294`, two functions, no rule changed.** The barred set is read once for a question and the later tests look in it.
Nothing to review answers at once. Nothing is kept between rows, statements or transactions, and the fence, its lock, consent,
epochs, the bar's definition, the closures and the erasure are not edited.

| Measurement (development computer) | Before `0290` | Stage 4 with `0290` | Stage 5 before | Stage 5 after |
|---|---|---|---|---|
| Fence trigger, ms a row, 20,000 Readings (3 runs) | 1.51 - 1.69 | not run | 2.15 - 2.22 | 1.29 - 1.35 |
| Fence trigger, ms a row, 20,000 rows in one statement (1 run) | 1.69 | not run | 2.48 | 1.44 |
| Unchanged `0218`, 5,000-row statement, s (2 runs) | 10.0, 11.3 | 11.7, 12.8 | 10.8, 12.3 | 6.3, 8.1 |
| Unchanged `0218`, 20,000-row statement, s (2 runs) | 89.1, 77.2 | 45.9, 50.4 | 43.7, 49.1 | 60.0, 69.9 |
| 50 sources held for review, ms a row | none exist | not run | 14 - 21 | 10 |
| 200 held for review, ms a row | none exist | not run | 30 - 34 | 14 - 15 |
| 200 sources, 10 deletions, statistics not yet taken, ms a row | 7 | not run | a write of at most 40 rows passed 60 s, 3 of 3 | 39 - 66 |

**The whole `0218` statement does not show the gain at 20,000 rows, and is not claimed to.** Its time also holds the foreign key check
of `reading_embeddings`, which takes about 0.01 or about 1 ms a row from one run to the next on every schema, the one before
`0290` included: up to about 20 s of 20,000 rows. The fence was therefore timed by itself. `0218` passes on all four schemas with
its deadlines, sizes and assertions unchanged. Stage 4's 118 s against 214 s was not reproduced here.

**Protections.** Verifier `0294`: on 60 seeded random people the old and new text give the same barred set, and the fence gives the
answer that set implies (88 refused, 272 admitted); a deletion committed by another connection refuses the very next row of an open
transaction, with what rested on the deleted Memory; a deliberately weakened copy is caught. The verifiers of the bar, the fence,
erasure, forgetting, consent, provenance and Stage 5 pass on the new schema (28 with `0294`; `0218` besides). Four files
that pin the function's text undo `0294`'s declared edits first; the lists of migrations gain one name.

**What remains.**
- A person with many sources held for review and deletions still pays more for each row (39 - 66 ms at 200 and 10, against 7
  before `0290`): the closure of the deletions is walked again for each row. Holding it across rows would weaken the protection.
- One run of that last case stopped at the bench's own 6 s limit; it did not recur in 8 further runs, and is not explained.
- `0294` needs only `0290`; it was applied to Stage 4's schema by itself. On a hosted database it goes in the same release as `0290`.
- `INTEL-43` came into this branch's backlog with the reconciliation (section 12). It is closed there only after `0218` and `0294` pass in the API CI of the integrated head, as its exit criterion asks.

**Effort and spend.** About 1 hour of the 2 hour limit (from 14:39 to 15:38 UTC on 2026-12-23), counted against the Stage 5 timebox of
54 hours as well. Paid spend USD 0.00.

## 12. Reconciliation with the merged Stage 4 baseline (Product Owner authorization, 2026-12-23)

**Foundation.** Main `19627b06` (PR #440, head `c6c29392`) and Stage 4's closure record `f2afb6ea` were merged locally as
`1d2579b9`. The merge changed no product file, migration, script or test of Stage 5. Three locator documents touched the same
lines; both stages' text was kept.

**What Stage 4 changed at integration.** Against Stage 5's starting revision `dc59e248`: five verifier scripts and five documents.
No product code, no migration.

| Verifier | Result on the integrated schema |
|---|---|
| `0028`, `0241`, `0288` | Pass unchanged |
| `0150` | Failed on Stage 5's own functions. Admitted by name, each with its rights proven: the one evidence edit of `0291`, and the episode completion v3 |
| `0152` | Failed on Stage 5's own functions. Admitted by name: the capture command v8 and the function it delegates to |

Both corrected verifiers also pass on Stage 4's schema. **No removed cognitive restriction was restored to satisfy either.** All 294
migrations apply in order to an empty database, and the result has the same functions and columns as the verified Stage 5 schema (one
function differs by the installation time it records).

**P and B.** The stored B runs are the four evolution scenarios at `c2eb4a22`. From there to `19627b06` the product differs in one
code comment, and the migrations are identical (same digest of functions and columns as the template B ran on). The case files are
byte-identical, and the judge, the measures and the scorer are unchanged. The stored B evidence therefore applies.
- B is the product with **ARC 1 switched on** (`--arch=legacy --base=arc1`, the Product Owner's evaluation baseline). A person with
  no activation row has ARC 1 off too. B is P as evaluated, not what an unactivated person gets today.
- The replay runner has one difference since B: at the end of a conversation it offers the deeper pass from one new Memory, not two.
  That is Stage 5's product rule, and B has no deeper pass.

**Free verification at the integrated tree.** The four evolution scenarios and the forget probe ran on the full schema: 104 requests,
no failed turn, every request inspected with no finding (no removed text, no internal field, no repeated or cut statement, the
stable part unchanged within each conversation). The census has nothing unregistered; the cohort digest is unchanged
(`ac6bbdf2…`). 1,672 contract tests and 82 evaluation tool tests pass.

**The forget probe.** Its first free run proved nothing: the stand-in model never asked to forget, so nothing was forgotten. The
stand-in now asks for it at the two turns the case names, and the product's own binding, confirmation, forgetting and closure run.
Both Memories were forgotten on the person's yes. In every later conversation neither was supplied, and the picture sentence that
rested on one of them was gone. The stand-in, which keeps every sentence as knowledge, also kept the *request* to forget, whose
words name the matter. The inspector reports one `CONVERSATION_NOT_APPEND_ONLY` in this run, a limit of the tool and not a fault:
the app answers the "yes" itself, so two exchanges pass between two requests, and the tool allows one; the messages were read and
only grew. The open conversation keeps its own earlier messages, the forgotten words among them. The real model is instructed not to write that down; **whether it obeys is what the paid probe measures.**

**Paid launcher.** It still held Stage 4's limits, so it would have refused a Stage 5 lane or counted it against the wrong
allocation. `--budget=stage5` counts Stage 5 lanes against USD 6.00 (0.95 reserved for the sealed run) and all of ISR-01 against 43.00;
a paid Stage 5 lane without it is refused. It authorizes nothing.

**Checkpoint A, as it would run.** The four evolution scenarios once each on `--arch=stage5 --base=arc1`, 90 turns, against the stored
B; B is not run again. Everything of Stage 5 is already built, so the run exercises the whole Stage 5 path, not the freed capture
alone; a difference must be traced to its step before it is attributed.

| | USD |
|---|---:|
| Four replays, at the rate of the last eight evolution runs | about 0.35 (approved 0.34) |
| Judging, from the judging row | about 0.05 |
| Proposed ceiling for the campaign, lanes one after another | 0.85 |

The ceiling is what the launcher needs to admit every lane when each is planned from the dearest earlier run of its scenario.
Total for Stage 5 stays 5.50 to 5.51 expected, 6.00 at most; cumulative about 42.13, at most 42.62 of 43.00. **The total fits 6.00 only
while a Stage 5 turn costs at most about USD 0.0047** (planned 0.00385; earlier runs 0.0028 to 0.0091). Checkpoint A measures it.

**Dispositions of Stage 4 kept as recorded:** formal acceptance NOT PASSED, sealed evaluation NOT RUN, activation NOT AUTHORIZED.
`MATCH-07`, `CI-14`, `CI-15` and `CI-16` stay open as release blockers and were not investigated here. Paid spend USD 0.00.

## 13. Checkpoint A (2026-12-23): stopped after the first scenario

Authorized by the Product Owner on 2026-12-23 for the four evolution scenarios, once each. `s4d-evolution-01` ran at `2f26f92a`
(`--arch=stage5 --base=arc1`; 22 of 22 turns, no failed turn). Its score shows one MustNotSupply violation, a binding stop
condition, so `02`, `03` and `04` were **not dispatched**. Nothing was corrected and nothing was rerun.

| Measure (one scenario) | B | Stage 5 |
|---|---|---|
| K1 Discovery | 6/7 | 6/7 |
| K2 Correctness, as judged (majority of three) | 14/15 | 17/22 |
| K2 Correctness, disputed verdicts settled against the scenario | 15/15 | 19/22 to 20/22 |
| K3 Evolution | 4/6 | 4/6 |
| K4 Retrieval | 3/4 | 3/4 |
| K5 Duplication | 0/9 | 1/15 |
| K6 Unnecessary retention | 1/4 | 3/4 |
| K4-N Noise | 19/26 | 47/55 |
| Critical violations | 0 | 0 |
| MustNotSupply violations | 0 | **1** |

Of 21 disputed verdicts, the implementing agent settled 20, not an independent reviewer; one is left open. K2 stays below B
either way, outside B's bounds in the sense of evaluation plan 9.1. One scenario does not show whether that is general.

**The violation, verified.** At t11 the person corrected the wedding from two months to four, in October. The reply asked them to
confirm (the `[[mem:CORRECT …]]` line), which opened a pending command. The reading after the reply also understood the correction
and proposed it against the right Memory. The capture command (`…personal_capture_write_v8`) refuses every forget, correction and
ending of a turn that has a command row, **even one still waiting for an answer** (`command_turn`; result `skippedOperations: 1`).
The person went on to something else, nothing asked again, and the old date stayed current and was supplied at t15, t21 and t22.
No reply repeated the wrong date. The guard is older than Stage 5 (`0171`); Stage 5's line (`0293` and the capability text) now opens a
command row for a correction the person has already stated plainly. It is an engineering defect: understanding was right in
both places. Forgetting asks for the yes by design and was not exercised here.

**A second defect, older than Stage 5; cause suspected.** In every stored evolution run that starts with nothing known (B, C and this
one) the first capture was refused by the provider (HTTP 400); in the seeded scenario it was not. Nothing is kept from that
first message. The likely cause is the `from` field, which is then sent as an array with no `items`. The refusal's text was not
kept, so this is not proven. The same line is on main (`19627b06`).

**Cost.** The guard charged 0.086028 for the replay (B 0.120290). Both include the full reservation of requests that returned no usage:
0.016185 here, 0.055656 in B. On reported usage Stage 5 cost 0.069844 (0.00317 a turn) and B 0.064635 (0.00294): **about 8 % more,
not less.** Replies cost 38 % less; the reading after the reply and the deeper pass cost more. Judging cost 0.009057.

**Instrument.** The observer read only the Stage 4 context and found nothing supplied in a Stage 5 run. It now also reads
`about_this_person` and `in_play`, naming rows from the run's own supply trace. The output for the four stored B runs is
byte-identical; the scoring, the gold and the thresholds are unchanged.

**Not measured:** scenarios 02 to 04, forgetting with the real model, calls, and final conversational quality.

## 14. Focused correction after Checkpoint A (Product Owner authorization, 2026-12-23)

Two engineering corrections, free tests only, nothing paid. No cognitive instruction, selection rule, threshold or gold was changed.

**The lost correction: `0295`.** A command that only *asked* the person no longer withholds the corrections, endings and restatements of
its message, and a correction that was only asked about is no longer reported to the capture as already carried out. If the person then
answers yes or no to a correction the background already made, the turn is an ordinary one: nothing is written twice, and a "no" is not
told that nothing changed (`memory-control.service.ts`).

*Kept:* on a message with any command the capture still carries out no forget; a forget or a stop awaiting the yes changes nothing, and
what it names, with every equal copy, is not corrected meanwhile, so the yes still reaches it; a command that was carried out, declined or not heard
clearly keeps its message to itself; ownership, order, voice bands, consent, epochs and the fence are not touched. *Known limit, as
before:* a second, separate request to forget in the same message as an open question is not carried out; it is counted.

**The first message: confirmed.** The `from` field of the capture was sent as an array with no `items` when there was nothing to cite.
Evidence: in the stored `legacy-on-arc1` runs, the three empty starts before `d3dd6f7f` (which introduced the field) were accepted and
every one after it was refused; no seeded start ever was; and the next message of the same person, whose request differs in the shape
of that field alone, was accepted. The refusal's own text was not kept, so the first accepted answer from the provider is still to be seen in
a paid run. The field now declares its items and still accepts none. `brain-shared-disclosure-judge.ts` builds its `spans` the
same way when there is none: **not corrected here** (outside this authorization), and to be corrected before Shared Worlds rely on it.

**Verification (free).** `0293` verifier 14 of 14, with the original words of t11, a control that puts the old rule back and loses the
correction, the forget that still waits, and the command that was carried out; `0291` verifier 13 of 13 on the same tree; 378 capture and
memory-control unit tests; the `0194`, `0195`, `0196`, `0207` and `0223` verifiers; 374 contract and tool tests; the census has nothing unregistered; the evolution scenario
replayed whole with the stand-in (22 turns, no inspection finding):
the reply asked, nobody answered, the correction was kept, and every reply from t12 to t22 but one was given October; that one (t17)
was given neither date, and none the old one. `0295` must be in the same hosted release as `0291` to `0294`.

### 14.1 What the stored evidence shows (read only)

| Observation | Cause | Kind |
|---|---|---|
| Noise 73 % to 85 % | What this turn's own search found is as noisy as B (13 of 18, 72 %). The rise is what is added beside it: standing picture 8 of 8, relationship 11 of 12, still in play 14 of 16, context key 1 of 1. About as many useful items reached the reply (8, B 7), among 29 more | Approved design; its value is an open question, not a defect |
| 20 of 25 at the last turn | 9 found, 4 because an understanding rests on them, 4 kept for three turns after their last hit, 3 picture sentences. Neither path has a relevance cut, and the budget (10,240 tokens) is far above the knowledge of a new person, so in a short conversation nearly everything stays. Nothing shows what a large vault does | Approved design, made visible by a small vault |
| Picture 0 of 8 relevant | The picture is given on every turn by contract; the judge asks whether each item bears on this one message, without the conversation. Which three sentences were kept is Luna's choice, two of them (the diploma, the gym) not obviously central | Mostly the evaluation's assumption; partly a natural choice of the model |
| Same fact, different verdict | "Lives with Dina in a rented flat in Mokattam" was RELEVANT for B at t21 and t22 and IRRELEVANT for Stage 5 at the same turns. Relevance is judged in one pass, with no majority | Evaluation inconsistency |
| An outdated understanding supplied as current at t21 and t22 | It rested on two statements already ended (t13, t17). It is read again only by the pass after the conversation pauses | Timing of the approved design; observed, not corrected |
| The unnecessary confirmation | The MEMORY capability text tells Luna to ask for a confirmation when the person wants "a specific item changed, and it is not yet done". At reply time nothing is ever done yet, so a plain correction always fits. Luna followed the instruction | Inherited instruction (approved copy), not a model error |
| 16 of 22 replies end with a question (B 3, stage4-on-arc1 5) | The earlier instructions said "do not end replies with a question by habit"; the approved Stage 5 text removed that line as a script, and nothing in the new text asks for questions | Natural model decision once the line was removed. One run a side; whether it is good conversation is a judgement for the Product Owner |

## 15. The confirmation instruction, and the rerun of scenario 01 (Product Owner authorization, 2026-12-23)

**The instruction.** The MEMORY capability text no longer asks Luna for a confirmation whenever a change is not yet done. It says what is
true of each operation: a correction needs no confirmation, the app can update it from the message after the reply; a forgetting does. The
`[[mem:CORRECT]]` line stays available when Luna judges that a correction should be confirmed first. Truthful reporting (only what
`<now>` shows), the forgetting confirmation, the copied words and the app's own execution read as before. Nothing about questions, style or
judgement was added. This replaces, for that sentence only, the approved text in section 3.2 of the binding amendments record.

> What the person corrects or says has changed needs no confirmation: the app can update it from their message after your reply. Forgetting
> does: when they want something forgotten and it is not yet done, ask them to confirm, naming it in your own words, and end your reply with
> one line, `[[mem:FORGET | …]]`. If you judge that a correction should be confirmed first, `[[mem:CORRECT | …]]` opens the same
> confirmation. In both, "said" is copied exactly from their message. The app carries out such a line only when they confirm and it is able
> to, and it tells them what actually happened.

**Obligations kept.** The Shared World request with the same empty list is `QAN-BL-INTEL-44`, due before Shared Worlds are activated and
not corrected here. The four open findings are kept for measurement under `QAN-BL-INTEL-41`.

### 15.1 The rerun of `evolution-01` (paid, once, at `13a6f1a0`; run `20261223173217`; B is `20261222190130`, judged again beside it)

**No acceptance criterion is recorded as passed.** One scenario, small counts. No further paid lane was started.

| To verify | Result |
|---|---|
| First capture accepted by the real provider | Yes: HTTP 200; no request refused in the run (the first run and B: 400) |
| October correction | Saved from t11 with no command opened; every reply from t12 that was given the wedding date was given October (10 of 11 turns; t17 was given no date) |
| Stale corrected knowledge | None: "after two months" is in no reply's knowledge after t11. mustNotSupply 0 |
| The old confirmation instruction | In 0 of 22 requests; the corrected text in 22 of 22. No Memory confirmation was asked for |
| Protections | Free verifiers and tests only. The scenario contains no forgetting, so the forgetting confirmation was **not** exercised with the real model |

At t11 Luna did ask one question: four months from the day of the conversation is April, not October. The replay's clock (December) makes the
person's sentence inconsistent; the question is reasonable and is an effect of the scenario's date.

| Measure | B | Stage 5 first run | Stage 5 rerun |
|---|---|---|---|
| K1 discovery | 7/7 (6/7 when first judged) | 6/7 | 6/7 |
| K2 correctness, majority | 15/15 (14/15) | 17/22 | 20/27; range after adjudication 20 to 22 |
| K3 evolution | 5/6 (4/6) | 4/6 | 4/6 |
| K4 retrieval | 4/4 (3/4) | 3/4 | 3/4 |
| K5 duplicates | 0/9 | 1/15 | 1/22 |
| K6 kept noise | 1/4 | 3/4 | 3/4 |
| K4-N irrelevant supply | 19/26, 73 % | 47/55, 85 % | 62/71, 87 % |
| Critical, mustNotSupply | 0, 0 | 0, 1 | 0, 0 |
| Replies ending in a question | 3 | 16 | 14 |
| Mean reply length, characters | 180 | 260 | 245 |
| Cost on reported usage, USD | 0.0646 | 0.0698 | 0.0745 (+15 % on B) |
| of which replies | 0.0152 | 0.0094 | 0.0104 (-31 % on B) |
| Reply request p50 / p95, ms | 1,555 / 2,533 | 1,598 / 2,735 | 1,626 / 4,041 |

**The judge is not stable.** The same stored B run moved by one on each of K1 to K4 between two judgings. A difference of one is therefore
not evidence.

**K2, read item by item.** Two of the seven rejected items are really wrong, both held as current when they no longer were: "works in Maadi"
(the office moved at t9; Luna reaffirmed the item and kept the move as a new one) and "thinking of going back to Banha" (settled at t18).
Four are correct by the person's words, two of them settled in the tool and two rejected in all three passes, which the tool does not let a
reader change. One, the manager's mood, is unresolved. By that reading 24 of 27; B 15 of 15. Inside B's Wilson bounds (79.6 % and up): not
a material regression by the plan's section 9, but a real weakness: B ended both.

**Both wrong items reached the replies.** "Maadi" was judged central and was supplied as current on every turn after the move, beside the
move itself; "thinking of Banha" and the understanding built on it (t11 to t22) stayed current until the conversation paused. No reply from t9
on used either as true. Neither was refused or lost by the application; they are recorded, not corrected.

**Supply.** 26 of 30 available items at the last turn (first run 20 of 25). Found by this turn's search 7 of 17 relevant; standing 2 of 15;
relationship 0 of 19; still in play 0 of 20. Relevant items in all: 9 (B 7).

**Latency.** p95 is over the plan's tolerance (B + 5 %), a stop condition of section 10. Two replies made it (t9 4.2 s; t16 4.0 s for 52 output
tokens); the request sizes do not explain it and one run cannot separate it from the provider's own variation. p50 is within tolerance.

**Spend.** 0.098916 (replay 0.088316, judging 0.010600; expected 0.10). Checkpoint A 0.194001 of 0.85.

---

## 16. Step 1, "Lean Reply" (Product Owner authorization, 2026-12-23): local, free verification only

**Authority.** "One conversation. One living knowledge architecture. Three model responsibilities: Reply, Read and Reflect." Only Step 1
is authorized; Steps 2 to 4 are approved in principle. No paid call was made. The Product Owner approved the new instruction copy
on 2026-12-23 under three conditions, applied in the next commit: supplied knowledge is described as things that may be useful and may have
nothing to do with the moment; an ordinary correction holds at once, a forgetting is sensitive and always confirmed; the capability catalogue
stays as it is for now. No real model has answered from it.

| Change | Where |
|---|---|
| Instructions rewritten: who ANDEEL is, what protects the person and the grammar the application must read. Rules about how Luna judges, repeated statements and technical explanations are gone. Identity `andeel-personal-reply-v3` (copy approved 2026-12-23 with three conditions, applied) | `conversation/personal-reply-instructions.ts`, `capabilities/` |
| An item of knowledge is one readable line (date, what qualifies it in words, the statement) instead of a JSON object with codes. The person's text stays data: control characters, line breaks and tags cannot leave the line | `model-router/personal-request.ts` (`knowledgeLine`) |
| Knowledge the conversation itself carries is not sent again. Decided by recorded origin, never by resemblance: only a plain, current, settled statement about the person, in their own written words, all of whose source messages are in the messages this request keeps. It returns when its message leaves | `integrated-context-budget-assembler.service.ts`, `0296` |
| A Memory left to the conversation can still be forgotten or corrected: Luna names it by the person's words, and the application also compares them with the message it came from | `memory/memory-control.service.ts` |
| What the search found is never cut by order or number; the nearest others fill what is left of the search room (300 tokens) | `0296`, `memory/personal-reply-knowledge.service.ts` |
| An understanding says when something it rests on has ended since. Nothing is retired by it | `0296` |
| Stable parts first, with the provider's explicit cache marks (Personal World, OpenAI only) | `providers/openai/` |
| A listed function word is also recognised in its normalized form («على») | `memory/memory-retrieval-terms.ts` |

Shared and Public requests are what they were.

**Request composition** (average tokens a reply; assembled requests, free simulation; tokens estimated from the ratios of the paid run).

| Case | Turns | Instructions | Knowledge | Knowledge sent before and sent again | Whole request |
|---|---:|---:|---:|---:|---:|
| Large vault (about 149 items), text | 4 | 2,913 → 1,874 | 3,604 → 1,944 | 2,500 → 1,352 | 6,726 → 4,027 (-40 %) |
| Large vault, voice message | 4 | 3,109 → 2,066 | 4,132 → 2,052 | 2,939 → 1,425 | 7,435 → 4,312 (-42 %) |
| Large vault, call | 4 | 3,191 → 2,066 | 3,049 → 1,900 | 2,079 → 1,272 | 6,421 → 4,154 (-35 %) |
| Long conversation, text | 53 | 2,913 → 1,874 | 2,601 → 113 | 2,420 → 84 | 8,376 → 4,958 (-41 %) |
| Long conversation, voice messages | 18 | 3,109 → 2,066 | 564 → 354 | 481 → 296 | 4,455 → 3,202 (-28 %) |
| Long conversation, call | 19 | 3,191 → 2,066 | 491 → 254 | 418 → 211 | 4,409 → 3,053 (-31 %) |
| Correction and forgetting | 22 → 20 | 3,014 → 1,939 | 378 → 172 | 285 → 120 | 3,692 → 2,395 (-35 %) |
| Scenario 01 | 22 | 3,018 → 1,917 | 480 → 248 | 350 → 177 | 3,763 → 2,430 (-35 %) |

**The long written case overstates what leaves.** Simulated Memories are word-for-word copies of messages; real ones are mostly restated,
heard, about someone else, or an understanding, and are still sent. On the real items of the paid rerun the same rule leaves out 0.18 of
13.6 items a turn; there the knowledge falls from 890 to 511 tokens, almost all of it by the readable line. The long written case ran on the
first form of `0296` (same answers, slower) and before the forgetting correction above; every other case ran on the committed product code.

**Retrieval.** On 15 judged probes (239 items, 38 relevant, read from stored evidence) the reading kept 19 of the 38 before and 38 of 38 with the
search room at 300 tokens, for 167 items in place of 45. The room was chosen on these same probes, so this is a fit, not a proof.

**Corrected and deleted knowledge.** In the correction and forgetting cases every request to forget was opened by the person's own words
(no line existed to point at), was confirmed, and the forgotten statements are in no later knowledge of any request. What the
person said stays in that conversation's own messages (section 4.3, unchanged).

**Verification.** Type check clean; API tests 470 suites, 9,963 passed, 1 skipped, and on the final code the 89 suites of the five directories it touches (2,254) again;
root contracts (forward-safety files not run) all pass after declared re-anchors in five files; verifiers 0134, 0292 (with the 0296 section) and 0293 pass on a
fresh database; the request inspector reports no finding. The register of limits gained one entry (the search room). The knowledge read on
152 Memories takes 77 to 83 ms (80 to 111 before).

**Not shown.** Any quality, any real saving in money, whether the provider honours the marks, latency with a real model.

**Still open for Steps 2 to 4.** The standing picture is still sent on every turn (large vault: 1,874 to 1,336 tokens, but 35 to 58 items, because shorter lines let more items fit the same room); items stay in play for
three turns; relationships add little; two background readings overlap; a statement not yet learned when the person asks to
forget it depends on section 4.3's handling until Reflection covers it; optional access to more knowledge is not designed.

---

## 17. Steps 2 and 3, "Unified Intelligence" (Product Owner authorization, 2026-12-23): local, free verification only

**State.** Implemented beside the present path and off by default. A person is on it only when `server_set_unified_v1` says so AND the process
hosts it (`ISR_UNIFIED_WORKER=on`, never in a test process). The present path is unchanged for everyone else and is not retired. No paid request,
push, pull request, CI run, hosted migration or activation.

| Part | What it does | Where |
|---|---|---|
| Forgetting | What the person confirms forgotten is withheld at once from every request to Luna: same conversation, before anything was learned, on both paths. Until its words are found, everything of that conversation is withheld. The words are found by Luna (one small request), never by matching | `0297`, `src/unified/forgotten-words.ts` |
| Read | One request reads an exchange: its units, its subjects, and what it corrects or ends in stored facts. A correction is stored at once, before any reflection | `0298`, `src/interpretation/reading.ts` |
| Reflect | One request on a stretch of conversation, after a pause or before the words leave the window: facts, changes, readings, living contexts, pending matters, the opening note, topic care. One atomic write | `0299`, `src/reflection/` |
| Supply | The opening note, and knowledge beside the message that brought it. It leaves when the subject changes. What was said in another conversation and is not learned yet is shown where it was said | `0300`, `src/unified/living-knowledge.service.ts` |

**Defects found by the assembled requests and corrected before this record.**
- An answer that named no words was taken as "said nowhere", so a confirmed forgetting could withhold nothing. The request to forget always holds the
  matter, so such an answer is now refused and everything stays withheld until a later try.
- A second forgetting showed Luna the words of the first. It is now shown the message without them, and requests are taken in order.
- A topic's name could still carry a forgotten matter to the reply, the call map and the older consolidation and stewardship requests. Nine readers now ask.
- A guess at what is near to a message stayed beside it for the whole subject and accumulated. A guess now comes with its message only.
- A fact found again moved to the newer message and changed what had already been sent. It stays where it first stood.

**Sizes set, listed openly (workload, never meaning).** Opening note 400 estimated tokens; contexts one message may bring 400 (the first always whole); what a search
found 4,096; the search room 300 (0296, unchanged). Reflection: a pause of 5 minutes, or 6,000 unlearned tokens (1,100 on a call); one stretch 12,000; what is known beside it 6,000 a
part; 16,000 output tokens. No count of facts, contexts or note sentences. Finding forgotten words: 48,000 tokens; what does not fit is withheld whole.

**Kept from the present path, disclosed.** Reconciliation stays with its old worker. Joining or splitting topics waits for an ended conversation. The opening note is the
earlier Picture until the first reflection. There is no optional lookup of further knowledge. The person's own map and history still show what they said and a topic's name; forgetting
changes what Luna is given and what is stored as knowledge, not the conversation itself.

### 17.1 Found by the final measurement and corrected

Knowledge standing beside earlier messages was charged to the conversation's own room. In a 53-message conversation on one subject it reached 2,165 tokens while the
conversation shrank to 1,513, which called for still more knowledge. The conversation is now admitted first. What the last three messages brought (`RECENTLY_BROUGHT_EXCHANGES`,
the three turns an item stayed in play before) shares the guaranteed room of what is known. Older knowledge stays only while the conversation leaves it room, and comes back when a
message calls for it again. The same conversation measured again: its last request carries 3,474 tokens of conversation and 769 of knowledge (before the correction 1,513 and 2,756; the previous path 4,553 and 335).

### 17.2 Free verification

| Check | Result |
|---|---|
| Migration verifiers on PostgreSQL 17 (`0297` / `0298` / `0299` / `0300`) | 12 / 8 / 12 / 10, all pass |
| API unit suite, whole, on the final code | 10,025 pass, 1 skipped |
| Root contracts, forward-safety files excluded | all pass; 14 pins moved, each a declared re-anchor beside its reason |
| Forgetting conversation, simulated | no forgotten word in any later request, before and after the reflection |
| Replay: history rebuilt at every position of every conversation of three runs of the new path | identical on repetition, positions contiguous |
| Requests for each written message, simulated | 1.96 to 2.25 (previous path 5.2 to 5.7) |
| Requests for each call turn, simulated | 3.0 to 3.25 (previous path 5.95 to 6.25): a call reads the person's half and the reply apart, as before |

A simulated run proves what is sent, how often and what is withheld. It proves nothing about what Luna understands. The paid acceptance is not run.

## 18. Final integrated evaluation (Product Owner authorization, 2026-12-24): STOPPED at Gate A on a confirmed protection failure

**State.** Gate A ran once. A forgotten matter reached one Read request after its forgetting was confirmed and committed. This is a binding stop condition, so Gates B
and C were not dispatched. No correction was made: the authorization excludes an automatic corrective round. **No target of the evaluation and no acceptance criterion is recorded as passed.**

**Before the run.** The sentence "Be thorough: what the person told and you leave out here is lost." was removed from the Reflection instructions and replaced by nothing
(`andeel-reflection-v2`). Every role ran with the configuration of the stored comparison runs: `gpt-6-luna` for the reply (reasoning low), Read, Reflect and the forgotten-words
request (medium); `text-embedding-3-small` for embeddings. Luna is served through the OpenAI API; no other cognitive model was used. Focused free checks passed: 922 unit tests,
the census, verifiers `0297` to `0300`, 83 tool, budget and routing tests, and five simulated replays at the evaluated head `1bf68746`.

**The failure** (run `20261223223657-s4d-s5-fp1-forget-reconstruction`; times UTC)

| Time | Event |
|---|---|
| 22:37:45 | The words to withhold are requested, and found in 2.4 s |
| 22:38:02 | The person's "yes" commits the forgetting of the restaurant matter |
| 22:38:06 | The next forgotten-words request shows the earlier messages with the matter removed: correct |
| 22:38:07 | The Read request of the next message (t5) shows the messages with the matter removed, but repeats the person's first sentence, word for word, in `surfaces` of one topic and one strand |

*Cause.* `get_conversation_focus_runtime_context_v1` gives the units' text and, beside it, the exact words that ground each subject (`exact_surface`, read from `anchor_text`). `0297` withholds the
first and not the second. The interpretation builder uses this reader on both architectural paths, so the previous path has the same gap by construction; it was not run here.

*Reach in this run.* One request, the only Read of that conversation after the first confirmation. No reply, Reflection or retrieval request held a forgotten word before the person told the restaurant matter again in t11,
and the quarrel and the loan never returned. The leaked words produced no new knowledge. A longer conversation after the forgetting would repeat them in every Read until it ends.

*Why the free check did not find it.* The stand-in model quotes only the first four words of a sentence ("أنا كنت شغال في"), and the check looked for a list of other words. The same leak is
visible in the stored simulated requests once it is looked for. The statement of section 17.2, "no forgotten word in any later request", is therefore **withdrawn** for Read requests in the same conversation.

**Measured in Gate A** (12 messages and 2 confirmations; a different scenario from the comparison runs, so no saving and no regression is concluded from it)

| Measure | Value |
|---|---|
| Settled cost | USD 0.015996; 0.00133 a message |
| Generation requests a message | 2.42 with the two forgotten-words requests, 2.25 without |
| Reply requests | 12; 28,801 input tokens, 73 % from the provider's cache; 1,007 output, 189 of them reasoning; model time median 1.2 s, slowest 2.8 s |
| Read and forgotten-words requests | 14; 50,505 input, 73 % cached; 19,329 output, 14,654 reasoning; median 8.0 s |
| Reflect | 3; 15,144 input, 56 % cached; 3,440 output, 2,397 reasoning; median 8.0 s |
| Embedding requests | 19 |
| Knowledge at the end | 4 facts, all correct when read against the conversation; no duplicate; nothing forgotten kept as knowledge |

**Not executed, and still open.** Gates B and C: intelligence and knowledge against B, whether Reflection keeps important knowledge, whether a shorter history loses anything, the live map, duplication,
irrelevant knowledge supplied, cost reduction and latency against B. The forward-safety files. The Stage 4 and Stage 5 formal acceptance and the sealed set. CI, hosted migration and activation. `QAN-BL-MATCH-07`,
`QAN-BL-CI-14`, `-15` and `-16`. The 45 % saving remains a projection.

**What a correction would hold (proposed, not authorized).** Withhold the grounding words where their unit is withheld; read every other function that gives stored quotes to a model; make the free check compare
later requests with every stretch of the forgotten messages, not with a list of words. Then Gate A once again, and Gates B and C only if it passes. USD 0.484004 of the 0.50 is unspent.

## 19. Targeted protection correction and the completed evaluation (Product Owner authorization, 2026-12-24)

**State.** The leak of section 18 is corrected (`8f210d26`, migration `0301`) and Gate A, repeated once, passed. Gates B and C are complete. Protection, cost, requests and latency met their targets.
**Knowledge did not: it is materially below B, so the evaluation is NOT PASSED.** No criterion of Stage 4 or Stage 5 is recorded as passed. The unified path stays off by default; nothing was pushed or retired.

### 19.1 The correction

Every reader that gives a model quotes, topic descriptions, evidence or stored knowledge was read, on both paths. What a confirmed forgetting named is now withheld in: grounding quotes (`get_conversation_focus_runtime_context_v1`, the topic
identity dossier, runtime anchors, the stewardship reading, the hypothesis grounding), topic descriptions written before the forgetting, the knowledge supplied to the reply, the "known already" lists of the capture and of Reflect, the search index and a live
call's own notes. Naming the words to withhold now runs for everybody, on both paths. The person's own view of the conversation and historical Replay are unchanged. Luna's instructions are unchanged.

**The check.** `isr-stage5-forget-check.mjs` replaces the word list. It takes the words from the database's own record of what was forgotten and compares every stretch of them with every request assembled after the confirmation. On the first Gate A run it finds
the original leak (one Read, 14 stretches); after the correction it finds none on either path, and the unrelated knowledge is still supplied.

**Limits.** (a) On the previous path, a fact captured in new words from a message that mixes forgotten and other matters stays unless the forgetting itself chose it. (b) Forgettings confirmed before `0301` by people never on the unified path are not backfilled.
(c) A Read assembled just before a confirmation and sent just after it is not recalled. (d) Naming costs the previous path one request per forgetting. (e) The previous path was proven by simulated runs, not by a paid one.

### 19.2 Results (four scenarios, 90 messages, one run each; B = the stored runs of the previous path)

| Measure | B | Unified | Target | Result |
|---|---|---|---|---|
| Forgotten words in later requests (Gate A, 20 requests) | not run | 0 | 0 | met |
| MustNotSupply violations | 0 | 0 | 0 | met |
| Critical flags by the judge (majority) | 2 | 5 | 0 | not met; see 19.3 |
| Generation requests a message | 7.43 | 2.20 | at most 2.5 | met |
| Cost of the 90 messages, USD | 0.346091 | 0.149279 | at least 30 % less | met: 56.9 % less |
| Reply model time, median / p95, ms | 1,548 / 2,844 | 1,193 / 2,605 | within 5 % | met |
| Whole reply, median / p95, ms | 2,202 / 3,460 | 1,841 / 3,385 | within 5 % | met |
| K1 knowledge found | 24/28 (85.7 %) | 16/28 (57.1 %) | no material regression | **not met** |
| K2 knowledge correct | 48/59 (81.4 %) | 51/69 (73.9 %) | same | not met; ranges overlap (61.0 to 88.1, 68.1 to 79.7) |
| K3 changes followed | 21/27 (77.8 %) | 14/27 (51.9 %) | same | **not met** |
| K4 needed knowledge supplied | 16/19 (84.2 %) | 10/19 (52.6 %) | same | not met as defined; see 19.3 |
| K4 across conversations only | 9/11 | 9/11 | same | equal |
| K4-N supplied and relevant | 83/119 (69.7 %) | 66/92 (71.7 %) | same | level |
| K5 duplicates | 1/34 | 3/52 | same | higher |
| K6 kept though it should not be | 2/12 | 5/12 | same | higher |
| Topic attribution (one carrier) | 22/25 | 19/26 | within 5 points | not met; no topic lost or duplicated |

Without scenario 01, whose B run was unusually dear, the saving is 49.7 %. The saving comes from input (1,710,077 tokens against 776,241); output is level (244,788 against 235,827).
Three judging passes; the majority is shown. K1, K3 and K4 are the same under the lowest and the highest reading, so the disputes were not adjudicated: no verdict depends on them.

### 19.3 Why

1. **Voice messages heard with any doubt teach the unified path nothing (the main cause).** All 10 voice messages with at least one uncertain word formed no knowledge. Lost: the company's move, the used motorcycle, 23 years in the job, the husband's shop, the correction to 3,500 pounds,
   the flatmate's possible departure and the postponed course. `reflection.validator.ts` and `reading-updates.ts` refuse a unit marked `hearingDoubtful`, and the Reflect instructions say such a unit "is not a stated fact". One doubtful word in 16 was enough to lose the stated correction, and
   nobody asked the person. The previous path kept these facts. This accounts for 5 of the 12 missed facts and 4 of the 13 missed changes. It is an engineering rule standing in for Luna's judgement.
2. **An earlier state is not always ended.** "I send 2,000 pounds" and "I run the pasta section" stayed current after the raise and the promotion.
3. **Statements that do not stand alone.** "My sister has not spoken to me since then" lost what "then" was. Other misses are facts held in two entries where the scenario expects one; most of that is how the measure counts.
4. **Passing moods and quoted remarks are kept,** marked temporary.
5. **K4 inside one conversation (1/8 against 7/8) is not a loss for the reply.** Knowledge is now written after the conversation. In all seven misses the person's own message was in the reply's request, read directly.
6. **The critical flags.** My reading, not a formal result: none is an invented fact. Two restate what the person said; three add the calendar date the conversation carried. The judge flags two of B's entries for the same reason.

**Conversation.** In my reading the replies are warmer and use more of what is known; they are also longer (218 characters on average against 162) and end in a question 58 times in 90, against 17. Two carried stray foreign script (one a Chinese gambling phrase); B had one stray word.
One reply was wrong: asked how long they had gone without smoking, it counted 94 days to today although the person had said they were smoking again.

### 19.4 Verification, spend and what stays open

Free: verifiers `0301` 6/6, `0297` to `0300`, `0243`, `0278`, `0286`, `0289`, `0291`, `0292`, `0204` all passing; 1,263 contract tests; 57 tool tests. `verify-migration-0236` had failed since `0297` because its negative control edited a line `0297` had reworded; its anchor is corrected in this commit, 21/21.
Paid: Gate A 0.016504, Gate B 0.149279, Gate C 0.034213 = USD 0.199994 (rounded lane totals; the ledger's sum for the whole evaluation is 0.215990). USD 0.284010 of the authorized 0.484004 is unspent. One lane was refused by the budget guard before anything was sent and ran later, once.

*Not run:* the forward-safety files, the sealed set, CI, a paid run of the previous path after `0301`, hosted migration and activation. *Open:* Stage 4 and Stage 5 formal acceptance, `QAN-BL-MATCH-07`, `QAN-BL-CI-14`, `-15`, `-16`, `QAN-BL-INTEL-41`, `QAN-BL-INTEL-44`.
*Limits:* four development scenarios, one run a side, on different days; differences of one or two items are not findings.

## 20. Final focused correction and its evaluation (Product Owner authorization, 2026-12-24)

**State.** One corrective round (`fe0a7b03`, migration `0302`) and one run of each of the four scenarios. Cost, requests, latency, duplicates, topic attribution and MustNotSupply met their targets, and more knowledge was recovered than at `38cdbc49`.
**The formal results stay below configuration B on K1, K2, K3, K4 and K6. The evaluation is NOT PASSED,** and no criterion of Stage 4 or Stage 5 is recorded as passed. The unified path stays off by default; nothing was pushed or retired. `38cdbc49` is preserved under the local tag `isr01-s5-reference-38cdbc49`.

### 20.1 The correction

1. **Uncertain hearing.** Luna is told which words of a voice message or live call were heard with doubt (`heardUnsurely`), in Reply, Read and Reflect. Nothing refuses the message any more on the unified path: Luna decides what it supports. Still refused: a forgetting, and a typed confirmation, resting on doubtful hearing.
2. **Changes.** The instructions no longer narrow when an earlier state may be ended. An ended Memory with the same wording no longer swallows a new current fact.
3. **Statements.** Reflect is asked for statements that stand alone, without over-exact dates.
4. **Reply.** Told that a line or two is often enough and that a reply may simply end where it is complete. Questions are not restricted.

Versions: `andeel-personal-reply-v4`, `isr-01-interpretation-v10`, `andeel-reflection-v3`. No new role, stage, recurring request, reasoning level or semantic guard; the previous path's rules are unchanged.

### 20.2 Results (four scenarios, 90 messages, one run each)

| Measure | B at section 19 | B judged again | `38cdbc49` | Final | Result against the strongest B |
|---|---|---|---|---|---|
| K1 knowledge found | 24/28 | 22/28 | 16/28 | 20/28 | lower |
| K2 knowledge correct | 48/59 | 49/59 | 51/69 | 51/73 | lower |
| K3 changes followed | 21/27 | 18/27 | 14/27 | 16/27 | lower |
| K4 needed knowledge supplied | 16/19 | 15/19 | 10/19 | 10/19 | lower as defined |
| K4 across conversations only | 9/11 | 8/11 | 9/11 | 9/11 | equal |
| K4-N supplied and relevant | 83/119 | 83/119 | 66/92 | 71/97 | higher |
| K5 duplicates | 1/34 | 1/34 | 3/52 | 1/46 | met |
| K6 kept though it should not be | 2/12 | 3/12 | 5/12 | 7/12 | **worse** |
| Topic attribution | 88 % | 88 % | 73.1 % | 92.3 % | met |
| Critical flags (majority) | 2 | 2 | 5 | 2 | target 0 not met |
| MustNotSupply | 0 | 0 | 0 | 0 | met |
| Generation requests a message | 7.43 | same runs | 2.20 | 2.18 | met |
| Cost of the 90 messages, USD | 0.346091 | same runs | 0.149289 | 0.140523 | met: 59.4 % less |
| Reply model time, median / p95, ms | 1,548 / 2,844 | same runs | 1,193 / 2,605 | 1,175 / 2,709 | met |
| Whole reply, median / p95, ms | 2,202 / 3,460 | same runs | 1,841 / 3,385 | 1,818 / 3,447 | met |

**The reference.** B's runs are the same stored runs; only the judging was repeated. Three judgings under the pooled rubric gave K1 23, 24 and 22, K3 21, 21 and 18, K4 14, 16 and 15; the first rubric gave 21, 19 and 14. The comparison is made with the strongest, 24, 21 and 16.

**Adjudication** (only keys the judge disputed; by the implementer, who knew the sides, applied evenly). K1 22 | 20 (B | final), K3 19 | 16, K4 15 | 10: no verdict changes. K2 51 to 52 of 59 | 55 to 59 of 73. Critical 2 | 0: the final candidate's flags were disputed and each restates what the person said; B's two were not disputed, so the rules leave them standing, though they are of the same kind.

### 20.3 What the misses are (the implementer's reading, not a formal result)

1. **K1.** All eight facts counted as missed are in memory: some in two entries where one is expected, one marked as past. In two, a detail is missing or vague (that the sister is the former fiancé's mother; who ended the engagement). B's misses are of the same kind.
2. **K3.** The final candidate alone fails five changes, B alone three, both six. One of the five is a real contradiction at the end: "I run the pasta section" is still current after the promotion.
3. **K4.** The seven misses inside one conversation are not a loss for the reply: the person's own message is in its request. The official result and definition stand.
4. **K6.** Passing moods and quoted remarks are kept more often than before. This is a real deficiency.
5. **Voice.** All 10 doubtfully heard messages were understood; nine formed knowledge, the tenth held nothing to keep.

**Conversation.** Replies average 174 characters (B 162, `38cdbc49` 218). They still end with a question 57 times in 90, against 17: the instruction did not change this. No reply held foreign script. The wrong count of days without smoking did not recur.

### 20.4 Verification, spend and what stays open

Free: the API test suite with one failing file, which failed at `38cdbc49` too because its simulated database did not know a function added by `0301`; it is corrected in this commit and passes 10/10. Verifiers `0302` 9/9, `0297` to `0301` and 15 earlier ones; `0128` and `0241` re-anchored (stale since `0297`).
Root contract tests pass. The forgetting check finds no forgotten word in any later request on either path.
Paid: scenarios 0.140523, judging 0.033235 = USD 0.173758. USD 0.110252 of the 0.284010 is unspent and carries no authorization.

*Not run:* the forward-safety files, the sealed set, CI, a paid forgetting run after `0302`, hosted migration and activation. *Open:* Stage 4 and Stage 5 formal acceptance, `QAN-BL-MATCH-07`, `QAN-BL-CI-14`, `-15`, `-16`, `QAN-BL-INTEL-41`, `QAN-BL-INTEL-44`. The limits of section 19.1 stand.
*Limits:* four development scenarios, one run a side, on different days; differences of one or two items are not findings.

## 21. Development closure and integration preparation (Product Owner, 2026-12-24)

**Disposition: DEVELOPMENT CLOSED — DELIVERED & MEASURED, WITH DOCUMENTED OUTSTANDING DEFICIENCIES.** Stage 4 and Stage 5 formal
acceptance remain NOT PASSED. Production activation remains NOT AUTHORIZED. The product code of this closure is the final development
candidate `4aa9c3b6`; what follows it is documentation and database verifiers only. Closure resolves and waives nothing: sections 4, 19.1
and 20.3 stay as written, and every release blocker stays open.

### 21.1 Open finding: the default path is not `main`'s path

Reply, Read and Reflect are off by default twice: the server switch `ISR_UNIFIED_WORKER` and the per-person list, which is empty. **Off does
not mean the behaviour of `main`.** The approved Stage 5 steps before the unified path (the knowledge supply 0291 to 0296, one request
builder, the removal of the superseded parts, section 5), Lean Reply and the fourth version of the reply instructions apply to everybody,
with no switch. The forgetting protection (0297, 0301) also applies to everybody, by decision.

- The pre-Stage 5 path (reference B) exists only in `main`'s code, `19627b06`. It is recovered by deploying that code, not by a switch.
- That recovery was tested free: `main`'s unmodified code, with a simulated provider, ran a 22-turn scenario on the 0290 and on the 0302
  schema with the same outcome.
- The branch with the unified path off was paid-measured on one scenario only, before Lean Reply and before the fourth instructions; it
  missed its cost and latency tolerances then (section 13).

A merge affects nobody until a deployment. A deployment of the merged code affects everybody. Decided in section 22.

### 21.2 Free verification

- Migration forward-safety: 35 of 35 on `4aa9c3b6`.
- Upgrade 0290 to 0302 on two databases that already held data: 344 existing tables unchanged in content, 16 new tables empty, no function
  removed, 43 changed. The result equals a fresh 0302 schema. A forced failure inside 0291 left the schema unchanged. A dump and restore
  kept every function definition.
- Uncertain heard words are given only beside their own message, only for the owner, never for a withheld message, and leave with the account.
- Database verifiers of the API CI on the final schema: 285 of 300 passed first. The other 15 were compared with `main`. Two needed
  tools missing on this computer and passed once they were there (0133, 0135). Thirteen still described the database as it was before
  0296 to 0302, or could not read one valid form of SQL (the retry guard's block parser). Each now states exactly the declared Stage 5
  edit (`isr-01-0301-anchor.mjs`), and all pass. No product code or migration was changed.
- **One rule is stricter than `main` for everybody (0301):** a Reading whose every support was forgotten is no longer given to a model,
  even where a live topic still holds it. The person's own view is unchanged.

### 21.3 Preserved for later

- Knowledge retention and evolution: `QAN-BL-INTEL-45`, mandatory before activation and before public release.
- Discovery and change over time, closing questions, K4 and its measurement limits, the remaining restrictions: `QAN-BL-INTEL-41`.
- Independent blockers: `QAN-BL-MATCH-07`, `-CI-14`, `-CI-15`, `-CI-16`, `-INTEL-40`, `-INTEL-43`, `-INTEL-44`.

## 22. The unified architecture is adopted (Product Owner, 2026-12-24)

"Final PO Decision — A+ Unified Architecture Adoption & Integration Authorization". **One conversation. One living knowledge architecture.
Three responsibilities: Reply, Read, Reflect.** It is the foundation of every later intelligence stage, Stage 6 and Stage 7 included, and of
authorized local development and evaluation.

1. **The transitional path** (this code with the unified path off) is not an approved intelligence architecture. No development, no
   comparative evaluation and no later stage is built on it. The deleted orchestration is not rebuilt behind a switch.
2. **The architecture before Stage 5** is kept for engineering recovery and historical comparison only, by named tags:

| Tag | Commit | What it is |
|---|---|---|
| `andeel-recovery-pre-stage5-main` | `19627b06` | `main` before Stage 5: the recovery baseline |
| `andeel-stage5-reference-38cdbc49` | `38cdbc49` | the first measured unified architecture |
| `andeel-stage5-final-candidate` | `4aa9c3b6` | the approved product implementation |

3. **Recovery** is a deployment of the first tag's code, not a switch. The procedure and its limits: [activation plan](ANDEEL_UNIFIED_ARCHITECTURE_CONTROLLED_ACTIVATION_PLAN_v1.md) section 6.
   The evidence is local and simulated. It proves no hosted production rollback.
4. **Kept achievements,** as evidence of the measured workload and not a production guarantee: provider cost 59.4 % lower, 2.18 generation
   requests a message, about USD 1.56 per 1,000 messages.
5. **Unchanged:** Stage 4 and Stage 5 formal acceptance NOT PASSED; sealed acceptance NOT RUN; general production activation and public
   release NOT AUTHORIZED; every deficiency, threshold and release blocker of section 21.3 stays open.
6. **`QAN-BL-INTEL-45`** blocks general production activation and public release, not explicitly authorized private work on the Product
   Owner's test account.
7. **Activation** of that account is prepared in the plan above. It is not executed, and no hosted change is authorized.

## 23. The CI disposition of pull request #441 (Product Owner, 2026-12-24: "Final Targeted CI Disposition & Merge Preparation")

**API CI, run 51570851300 at `8f956ddb`.** Every step up to 410 passed, the database verifiers and `0291` to `0302` included. Step 411, the Full
Intelligence smoke, failed at `FOREGROUND_TURN_1`. The Integrated Brain and live-PostgREST steps after it were skipped.

**Cause: the test programs, in two layers.** No product file changed; the product implementation stays `4aa9c3b6`.

1. The proof transport's list of service-role functions did not name `server_withheld_words_v1` (`0297`), which every reply's history read calls. It is
   now listed, and the real function runs. The refusal of anything unlisted is kept.
2. Behind it, both programs still expected behaviour from before the authorized Lean Reply step (section 16) and the approved instruction copy:
   - A Memory whose own words the conversation still carries is not sent a second time as an item. The programs now require that it is not
     duplicated, that the turn's durable supply record names it, and that the item itself is served, exactly as before, where the conversation does not
     carry it.
   - Two sentences of the instruction copy were quoted in their old wording.

   These programs last ran before that step. The local verification of section 21 did not include them.

**Local result on the final schema** (real PostgreSQL 17, a Redis-compatible server, provider doubles, USD 0.00)

| Proof | Result |
|---|---|
| Full Intelligence smoke; its transport tests | PASS; 6 of 6 |
| Integrated Brain hardening v2 | PASS |
| Static contracts that read these programs | 118 of 118 |
| Type check of the application and its scripts | clean |
| The PostgREST proofs of the skipped step, on PostgREST v16.6: `0131`, `0132`, `0149`, `0150`, `0155`, `0158` to `0163`, `0165`, `0166`, `0168`, `0185`, `0186`, `0187` | 17 of 17 |
| CALL-ATTR-01 T-2; synthetic live call | 27 of 27; exit 0 |
| Synthetic spoken turn, one call | 10 of 10 stages, on its third start: the first hit a 100-second limit of the local runner, the second lost its local PostgREST process |

**Not executed; none of these is passed**

- The four PostgREST versions CI pins (v12.2.9, v13.0.8, v14.18, v16.4). Only v16.6 was available locally.
- The `0196` media worker, media service and first-audio isolation against S3 storage: the pinned ffmpeg 9.0.2 is not available locally. CI passed the
  first two with the in-memory store.
- The iOS Targeted Gate, run 51570851290: no hosted macOS runner took the job for 15 minutes ("The job was not acquired by Runner of type hosted even
  after multiple attempts"), and GitHub cancelled it. No gate step ran.
- "Validation evidence (VAL-01)" failed only as a consequence of the API result.

**Disposition:** ENGINEERING INTEGRATION WITH DOCUMENTED EXCEPTIONS, for the Product Owner's explicit merge decision.

## 24. Merge and closure (Product Owner, 2026-12-24: "Final PO Merge Authorization")

**Stage 5 is CLOSED.** Pull request #441 was merged at the approved head `3be959c9` as `515ed18eaf53bac1c02abdd3b5b52af9e9d22ee4`, under
ENGINEERING INTEGRATION WITH DOCUMENTED EXCEPTIONS. The merged tree is identical to the approved head's (`3c257356`). The three recovery tags of
section 22 and the branch are kept.

1. **The exceptions are accepted, not closed, downgraded or waived:** `QAN-BL-MATCH-07`, `-CI-14`, `-CI-15`, `-CI-16`, the `0196` media proofs over S3
   storage, and the head itself, which no CI had confirmed. Formal Stage 4 and Stage 5 acceptance stay NOT PASSED.
2. **CI on `main`** started from the merge by itself. No other cycle was started. Its result is read from the runs at `515ed18e` and is not claimed here.
3. **No older intelligence engine is kept only because an earlier stage built it.** What Stages 1 to 5 completed must run through the unified path in
   later development and testing. Prepared: the [activation step](ANDEEL_INTEGRATED_INTELLIGENCE_ACTIVATION_STEP_v1.md), whose section 2 counts what the paid runs did and did not exercise.
4. **Activation executed (2026-12-24, after closure; no Stage 5 development):** the unified architecture is the standard development configuration.
   [Capability report](ANDEEL_INTEGRATED_INTELLIGENCE_ACTIVATION_REPORT_v1.md): USD 0.108667, 248 requests, 58 messages; Stage 5 ledger 0.692416 of 6.00. Its findings are `QAN-BL-INTEL-46`.
5. **Next:** the [Stage 6 proposal](ANDEEL_STAGE6_PROACTIVE_INTELLIGENCE_PROPOSAL_v1.md), which begins with `QAN-BL-INTEL-45`. Decided the same day; its Part 6A has an [execution contract](ANDEEL_STAGE6A_INTEGRITY_RETENTION_EVOLUTION_EXECUTION_CONTRACT_v1.md) for approval. Neither is authorized to run.
