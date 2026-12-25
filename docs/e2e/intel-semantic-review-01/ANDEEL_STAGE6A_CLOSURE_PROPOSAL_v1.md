# ANDEEL — Stage 6A final closure proposal

> **DECIDED 2026-12-25: engineering acceptance APPROVED; formal acceptance NOT MET; integration preparation authorized, merge separate.** [Record](ANDEEL_STAGE6A_RECORD.md) section 12. The text below is the proposal as it was decided on.

For the Product Owner's separate decision. Under "Checkpoint B — PO Decision & Final Targeted Closure Authorization" (2026-12-24). Evidence: [Stage 6A record](ANDEEL_STAGE6A_RECORD.md), section 11.

## Proposed disposition

**DEVELOPMENT COMPLETED — DELIVERED & MEASURED**
**FORMAL ACCEPTANCE — NOT MET**
**ENGINEERING ACCEPTANCE — SUBJECT TO FINAL PO DECISION**

No acceptance measure was changed or read again to say otherwise. My recommendation is to accept the engineering: it corrects protection and integrity faults that are in `main` today, and leaves nothing hidden that it did not solve.

## 1. Final candidate

Code head `31e154fd`, on the local branch `docs/isr01-stage5-post-merge-closure`. Database through `0307`; next free `0308`. Reply `andeel-personal-reply-v5`, Read `isr-01-interpretation-v11`, Reflect `andeel-reflection-v4` (never released).
Not pushed; no pull request, CI, merge or hosted change.

## 2. What changed after Checkpoint B

Checkpoint B's code was `76c1e216`. Since then:

1. **`0307`**, forgetting: two rules corrected, three readers made to ask the same question.
2. **`0307` and the reflection request**, looking again: removed.
3. **Verifiers.** New: `verify-migration-0307`. Moved to the approved rule, each with a declared note: `0249`, `0301`. `0262` is unchanged. `0259` proves another rule, the bar, and holds `0301`'s supply rule still inside its own scenarios. `0305` lost its two scenarios of looking again. The lists that count migrations name `0307`.

**The figures of Checkpoint B were measured before these changes.** No paid run has seen the final candidate. The one change Luna can read is a sentence and a field less in Reflect's request, and old items no longer take the room left in it.

## 3. `QAN-BL-INTEL-47`: the protection

**The fault was wider than reported.** After the erasure takes the forgotten row away, the link that still names it counted as an ordinary support. That is how the Reading of Life B came back.

| Asked | Result | Shown by `verify-migration-0307` |
|---|---|---|
| A Reading of something forgotten and something kept | withheld at once, also when the row is erased, was already taken off the Reading, or was weighed against it | R1 |
| Reply, Read, Reflect | none of the three is given it | R1, each path asked by itself |
| Retrieval and what a conversation still holds | not found by meaning; not kept from an earlier turn | R1 |
| Other text made from several sources | a Memory made from a message forgotten in full, or written from a withheld one, is withheld; contexts, the note and the earlier picture name no such Reading | M1, K1 |
| No forming again from the forgotten | nothing forgotten is before Reflect | F1 |
| Luna may understand anew | a new Reading formed from what remains is stored and given | F1 |
| Unrelated knowledge | stays everywhere, including what the person said again in a message that stays | R1, M1 |
| Existing forgetting, deletion and Replay | their verifiers pass; the Reading's row, status and evidence are untouched | P1; section 7 |
| Would the test notice the fault? | with the old rule it fails | N1 |

On a copy of the stored Life B case, the Reading that had been given to Reply 6 times is now withheld, and the other two Readings stay as they were.

**Limits.**

- **Deleting a whole conversation keeps its own, earlier rule.** Under DEC-14 (`0247`, `0262`), a Reading that also rests on something outside the deleted conversation is barred while the erasure runs, then re-evaluated without the deleted
  part and read again. My first version of `0307` overrode that rule; `verify-migration-0262` caught it and I put the rule back, since your decision speaks of what the person asked to be forgotten and also asks that existing deletion guarantees stay.
  The words of such a Reading were still formed partly from the deleted conversation. Whether it should follow the new rule is yours to decide.
- The person's own screens and map read as before, so the person can still see such a Reading there. Your decision covers what Luna is given; whether the person's own view should follow is a separate question.
- Withholding whole Readings loses some that were still partly true, until Luna forms them again.
- No paid conversation was run.

## 4. The review of older knowledge: retired

Removed: the date to look again, the record of what was last shown, the place kept for old items in Reflect's material, the question about it in the request, and its two columns. In 320 candidate messages it was used once and changed nothing.
The room left in Reflect's material is given as before `0305`: what was said last comes first. No engine, request or restriction replaces it.

## 5. Preserved

- Luna reconsiders what the conversation touches; says a thing still holds, ended or was wrong; revises or drops a Reading; sets an item aside and brings it back; finds historical knowledge by search when the person speaks of it.
- A conversation is still read after its topics are joined.
- The person's corrections of topics are carried out and truthfully told.
- The withdrawn restrictions stay withdrawn, the earlier passes stay retired, and a call's disagreements are judged together.
- What the person asked to be remembered stays marked, through corrections too.
- Measured at Checkpoint B, not again: Life B moments 15 → 8 of 27, lasting knowledge 21 → 24 of 29, supplied items 1,369 → 1,044, whole reply 2,104 → 1,727 ms.

## 6. Outstanding

`QAN-BL-INTEL-45` and `-46` stay open, and so do the eleven findings you named, each with its owner in the [continuation record](ANDEEL_INTELLIGENCE_CONTINUATION_RECORD_v1.md). `QAN-BL-INTEL-47` stays open in the backlog until its correction is merged and you decide on the person's own view and on the deletion of a whole conversation.

Not met: K6 (7 of 12, 1 allowed), L1a, L1b, L6, K4-N, the economy of the four scenarios. Not decided: L2 to L5, L7 and L8 over both lives, L9, L10. Life A was never measured after the corrective round; the judge is not fully reliable; the call work of Stage 5 and 6A is not matched.

**Independent blockers, unchanged:** `QAN-BL-MATCH-07`, `-CI-14`, `-CI-15`, `-CI-16`, `-INTEL-22`, `-INTEL-26`, `-INTEL-29`, `-INTEL-32`, `-INTEL-39` to `-47`, `-AI-01`, `-NOTIF-*`. Stage 4 and Stage 5 formal acceptance stay NOT PASSED; the sealed set was not opened.

## 7. Free verification of the final candidate

| Check | Result |
|---|---|
| Database verifiers, all 306 | every one passes on `0307`, but in more than one run: see below |
| `verify-migration-0307` | 8 of 8, with its negative control |
| Unit tests of reflection, memory, cognition, post-response, interpretation, conversation | 2,974 of 2,974 |
| Root contracts | 137 files of 137, after the last correction; the slow forward-safety test passed before it and was not repeated |
| Types | no error |
| One free conversation of two sessions and 16 messages, with stand-in answers | 16 of 16 turns completed; the standard configuration holds (19 of 19). It shows that the path runs, not what Luna understands |

**How the 306 were run.** All ran on the first version of `0307`. Four failed: `0249` and `0259` had pinned the old rule, `0262` had found a real fault in my migration, and `0203` measures the write-ahead log of the whole server, so what runs beside it changes its figure
(it failed and passed the same way before `0307`). After the correction, which touches the body of one function, the 44 that concern Readings or forgetting were run again on the final version and passed, `0218`, `0259` and `0262` among them. The others were not repeated.
`0203` passed alone on the final version. A first attempt at the free conversation was cut by my own time limit and repeated whole.

The verifiers ran against databases on this PC. No CI has seen this work.

## 8. Money

| | USD |
|---|---|
| Settled, all of Stage 6A | **2.354662** of 3.00 |
| Held by the ledger | 2.617258 |
| of which a lane stopped before it closed; nothing was sent | 0.13 |
| of which reserved for a trial that died after 8 requests | 0.1326 |
| Spent since Checkpoint B | **0** |

**Uncertain:** what the provider billed for those 8 requests is not known. It cannot exceed the 0.1326 reserved; by the cost of the other trials it is about 0.024.

## 9. Recovery

- Code and database go back together. `0307` removes two columns that `0305` had added; the code of Checkpoint B was not verified on it, nor the final code on `0306`.
- `andeel-recovery-pre-stage5-main` (`0291`) and `andeel-recovery-unified-pre-6a1` (`0303`) serve their own database point only.
- Restoring any earlier database means **repeating every forgetting made since**, or not restoring. Any point before `0307` also brings back the fault of section 3.
- `0307` alters no row of the person's. The dates it drops exist only in local synthetic databases: `0305` was never merged or hosted.

## 10. Readiness for integration

**Ready to be prepared, not ready to be merged.** On your decision: a branch from `main` with this work and the post-merge documents of Stage 5, the full local gate, one push, one CI run, and your merge. `QAN-BL-INTEL-47` is in `main` now, so until `0307` is merged
no real person's data should be used on the unified path. Hosted migration and activation are separate decisions. Stage 6B is not begun.
