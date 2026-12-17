# QANDEEL — INTEL-SEMANTIC-REVIEW-01 — ARC 1 Stage 1 Completion Authorization — the Product Owner's decisions (2026-12-15)

These are recorded from the Product Owner's "ARC 1 — Stage 1 Completion Authorization". They bind over the contract
and the annex where they differ. They are not reopened.

| ID | Decision |
|---|---|
| DEC-01 Consent copy | `COGNITIVE_ANALYSIS_V1` is **APPROVED** verbatim (`consent/`). Save the version and its SHA-256, and build the screen on Android and iOS under the presentation rules. **Do not activate** consent before every promised capability and right is complete. A change of provider needs an updated disclosure and consent before data goes to the new provider |
| DEC-02 Episodes | The silence boundary is **5 minutes**, not 30. Written and voice runs are split after 5 minutes without interaction, with no loss of knowledge context and no break in topic continuity. **Live calls end automatically after 5 minutes of real silence from both parties.** Waiting for a reply to be generated, a technical delay, a reconnection, or any conversational activity is not silence. Verify compatibility with the governing call contracts before changing the protected call path. The end of an episode is never the end of a topic |
| DEC-03 Automatic HELD | Approved: 3 failures within 1 hour per responsibility, configurable, with safe recovery |
| DEC-04 Erasure worker | Runs automatically. Immediate prevention of use must **never** rely on its periodic cycle |
| DEC-05 Conversation-derived knowledge | When a conversation is deleted, knowledge that rests **only** on it is deleted. Knowledge supported by independent, valid, undeleted evidence is **kept**, once the deleted evidence is removed and the remaining knowledge re-evaluated |
| DEC-06 Technical bookkeeping | Kept within retention periods and privacy controls. Never used to rebuild deleted knowledge or to bypass a withdrawn consent |
| DEC-07 Evidence ownership | Approved per the contract. QANDEEL's words alone are never evidence of knowledge about the person |
| DEC-08 Hearing confidence | Approved within consent and privacy controls. Technical data recorded during a pause never becomes unauthorised cognitive analysis |
| DEC-09 Privacy drills | The proposed A1-P2…P5 split is approved, with no reduction of coverage and no weakening of any acceptance criterion |
| DEC-10 HELD semantics | On `ACTIVE → HELD`: the faulty knowledge writer stops; **the legacy writer does not resume automatically**; reading correct, permitted knowledge continues; corrections, deletions and consents are kept; owed work is not lost; the conversation continues without unnecessary disruption |
| DEC-11 FORGET atomicity | The proposed exception is **NOT approved**. No gap is accepted between confirming a deletion and preventing use on every path. Solve the lock and transaction ordering so there is no deadlock and the contract's protection holds. Use of deleted knowledge is prevented at once, including derived knowledge, indexes, caches and late results. Waiting for the next erasure-worker cycle is not acceptable |
| DEC-12 Historical FORGET tombstones | The actual deletion of the content of Memories the person asked to forget is approved. **Dry run first** (scope, independent evidence, data integrity). Present its result **before** the irreversible deletion on the original data |
| DEC-13 Holdout B-0 | Deferral approved. Do not run the holdout now. Keep the fixed baseline and the holdout sets' independence, the spare set included. Measure at the proper evaluation point after the next budget is approved |

## Financial

- Cumulative hard cap: **USD 30.00**.
- Guard-settled spend: USD 18.5038; remaining: USD 11.4962.
- Additional authorization: **USD 0.00**.
- No new paid run. The raise to USD 55 is not approved.

## Validation integrity (recorded as limits of the baseline)

- AD did not run on pgvector.
- The two long-call cases did not complete.
- The holdout has not run.

The comparative evaluation must match conditions on the measures these limits affect, without hiding a failure or
changing an acceptance criterion.

## Scope authorised — complete Stage 1

- The consent screen and its settings management.
- Deletion surfaces for topics, Readings and conversations.
- The revision ledger, with every required reader re-pointed.
- Current and as-of projections.
- Replay historical integrity.
- A unified retrieval consumer and the embedding index worker.
- Protection of every read and write path.
- Deletion of recordings, Replay and related evidence per the contract.
- Cache and in-flight tests.
- The live call reconciliation harness.
- The four incomplete drills: their dependence on later-stage functions is handled without bypassing gates or
  recording an unproven pass.

## Constraints

- Keep the historical Replay, applying the approved deletion exceptions on the person's request.
- No unnecessary CI, no repeated phone-test requests, no merge to `main` without an explicit order.
- The architecture is unchanged: One Understanding, Several Tempos.

## Next checkpoint

"Stage 1 — Foundation Completion & G2 Readiness Report".
