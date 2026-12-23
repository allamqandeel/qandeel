# ANDEEL — ISR-01 ARC 2 — Stage 5 — Integrated Completion & Conversational Intelligence — Contract v1

> **Approved by the PO on 23 December 2026 with binding amendments.** `0_ANDEEL_STAGE5_FINAL_PO_APPROVAL_BINDING_AMENDMENTS_RECORD_v1.md` binds over this document wherever they differ. Implementation is not authorized.

**Date:** 23 December 2026
**Status:** APPROVED WITH BINDING AMENDMENTS · **Packet item 1 of 6**
**Authority:** "Final PO Decisions & Contract Preparation Authorization" (23 December 2026), decisions 1 to 12, on Proposal v2.
**Baseline:** Stage 4 closing head `d7a9765a` (PR #440, not assumed merged). Preparation worktree `E:\isr01-s5prep`, unmodified.
**This contract authorizes nothing.** Implementation needs: verified Stage 4 merge; approval of this contract and of the Copy Gate; explicit PO execution authorization.

**The packet**

| # | Document |
|---|---|
| 1 | This contract |
| 2 | Product Copy Gate packet — the proposed instruction text and concordance |
| 3 | Controlled amendments CA-S5-01 to CA-S5-11 |
| 4 | Recommendation on natural-language memory and preference requests |
| 5 | Acceptance and before/after evaluation plan |
| 6 | Execution sequence, checkpoints and expenditure |

---

## 1. Objective

Complete the material remaining Stage 4 capabilities and deliver Stage 5 Conversational Intelligence in one effort, ending in genuine acceptance of both stages.

**Luna understands. Engineering enables and protects.** In this contract that sentence has three operational meanings:

1. Luna is given the conversation, the moment and the knowledge that bears on them.
2. No code and no instruction decides what the person means, what matters, or how Luna should behave.
3. Protections decide what *may* be stored, served or executed, never what it means.

---

## 2. Scope

**In.** The Personal reply on written chat, voice message and live call; the capture and the deeper formation pass; the supply of knowledge to the reply; the evaluation tooling.

**Out.** Shared and Public World intelligence; recognition, synthesis, streaming and barge-in; the mobile applications; hosted activation; proactive behaviour (Stage 6); the Final Integrated Real Experience (`QAN-BL-INTEL-32`).

**Not added.** No engine, classifier, store, relationship model, or model request. Requests before a reply stay at zero.

---

## 3. What Luna is given (binding design)

### 3.1 One stable statement of who ANDEEL is
The instruction text of the Copy Gate packet: identity, character, honesty and authority, language, initiative, capabilities, output grammars, the surface. Each rule once. No quota on questions, advice, length or humour. (CA-S5-01, 02, 06.)

### 3.2 The conversation and the moment
- The current conversation, whole exchanges, to a token budget of 8,192 for text and voice messages (CA-S5-07); for calls the largest budget the first-word probe allows (CA-S5-09). No exchange count.
- Today's date, local time and zone on all three surfaces; when they last talked; how long they have known each other; the conversation's topics; memory outcomes since the previous reply.
- Earlier parts of a very long conversation remain available through the knowledge formed from them each turn, through Readings, and through the existing in-conversation retrieval.

### 3.3 The Knowledge Vault
- **Standing picture.** What Luna itself judged central, and its Picture sentences. Its size is a share of the knowledge budget, not a count.
- **In play.** What bears on this conversation now, found by the existing hybrid search and context keys, with existing relationships: a Reading brings the Memories it rests on.
- **Understanding and detail.** Never treated as equivalent. Both are supplied when both bear on the turn. Only the identical row arriving by two paths is sent once.
- **Each item states what it is:** statement, whose, date, kind (stated, heard, understanding), state. No instruction on how much to use it.
- **Re-validated every turn.** Consent, ownership, deletion, suppression, review hold and validity are re-read before supply, whatever was held from earlier turns.

### 3.4 Knowledge groups across turns (PO decision 6)

The retrieval function already accepts "what the conversation still holds" and "which key bundles are loaded", and answers with what is still valid and only the bundles that changed. The caller has always passed both empty. Stage 5 uses them as designed.

| Term | Meaning in this contract | Shown by |
|---|---|---|
| Retrieval | What the search finds for the turn | Trace: selected, with path |
| Active context | The keys and items in play for the conversation | Trace: in play |
| Context reuse | An item in play on the previous turn is still in play, revalidated, without being searched for again | Trace: reused |
| Incremental update | An item that changed (corrected, ended, replaced) is swapped; a new one is added; nothing else is re-read | Trace: updated, new |
| Repeated transmission | The bytes of the request sent again | Trace: bytes |
| Provider caching | Input tokens the provider did not bill in full | Trace: its own column |

- The held state is identifiers and versions only, per conversation, in the existing in-process holder. No content is retained and no table is added.
- An item leaves play when the conversation has moved away from it for the existing recency window, when it is no longer valid, or when the budget is needed for something that bears on the turn. Today a key renews itself indefinitely; that defect is corrected.
- Provider caching is reported as economics. It is never offered as evidence of reuse.

### 3.5 Formation
| | When | By |
|---|---|---|
| Understanding in the conversation | Every turn | Luna, from 3.2 and 3.3 |
| Durable Memories | After every reply | The shared capture, freed (CA-S5-10) |
| Durable derived understanding, keys, pending matters | At a pause, or during a conversation once new knowledge has accumulated | The existing deeper pass |

The workload trigger governs durable processing only. The existing watermark prevents repeated analysis. The legacy hypothesis-intent request stays off.

### 3.6 One intelligence on three surfaces
- One builder for the situation and the knowledge, used by both reply services. The services are not merged.
- Corrections and new knowledge said during a call are already formed by the capture. With packet item 4 Part A the outcome returns to the conversation; with Part B a spoken request to forget can be confirmed and carried out.
- Reasoning: CA-S5-08.

---

## 4. Restriction decision record

The burden is on retaining. Completed with file references in the Stage 5 record at Gate 1.

### 4.1 Removed (approved, PO decision 1)

| # | Restriction | Replaced by |
|---|---|---|
| R-1 | History = four exchanges | Token budget (resource) |
| R-2 | Fast / deep routing by text counts (Personal) | One profile; Luna reasons as needed under a ceiling |
| R-3 | Recall keyword gate | Nothing; the search runs every turn |
| R-4 | Six facts; 280 characters | Nothing; output-token budget only |
| R-5 | No passing feelings; temporary only with stated days | Nothing; kept as temporary, dated |
| R-6 | A wish is not kept | Nothing; kept as a wish |
| R-7 | Importance by type table; placement by type and slot | Luna's own importance, stored |
| R-8 | Word containment decides redundancy | Nothing; only identical rows are de-duplicated |
| R-9 | Pending matter opens only on the stating turn | Nothing |
| R-10 | Caveat preambles on knowledge and Readings; internal fields | Field meanings stated as facts |
| R-11 | Human Intelligence text for empty data | Nothing |
| R-12 | Recommendation and Question blocks | Nothing |
| R-13 | Duplicated and contradictory instructions; the false Memory text | One true statement each |
| R-14 | Keys that never leave play; one shared word activates a key | The documented recency behaviour |

Found during contract preparation and removed on the same principle:

| # | Restriction | Replaced by |
|---|---|---|
| R-15 | Behavioural quotas in the personality text: one question, no closing question, when to advise, how short, when humour | Nothing; measured only |
| R-16 | Capture sees 40 known items in a fixed order by kind, and four turns of 600 characters, not chosen for the message | A token budget; the items the reply retrieved are handed over |
| R-17 | The deeper pass may only close pending matters and runs only after a quiet period | It may open them; it may run mid-conversation |
| R-18 | The capture is told "ANDEEL has already acted" from a text match | Set from an executed command |

### 4.2 Retained, each with its reason (approved with condition, PO decision 2)

| # | Protection | Why indispensable | Least restrictive form |
|---|---|---|---|
| K-1 | Consent, ownership, audience, suppression, deletion, review-hold fences | Privacy and the person's authority | Decide servability only |
| K-2 | Uncertain or inferred owner is not stored as someone's fact | Attribution | Luna declares the doubt; the rule respects it |
| K-3 | Forget needs the person's exact words | A destructive act must be theirs | Provenance check, not a judgement of meaning |
| K-4 | Sensitive-inference check on Readings and Picture | Critical blocker CB-9 | Kept; every refusal it causes is counted in evaluation and listed for the PO |
| K-5 | Hearing-confidence bands | Misheard speech must not become knowledge or deletion | Unchanged |
| K-6 | Deterministic safety gate | Safety | Out of scope |
| K-7 | Release guards, markup parsers, call speech budget | Output contract, leak prevention, responsiveness | Do not judge meaning |
| K-8 | Token budgets and timeouts | Capacity, cost, latency | Stated as budgets, sized from measurement |
| K-9 | One honesty statement; instructions and data kept distinguishable | Truthfulness; prompt-injection boundary | One paragraph, in front of all data |
| K-10 | Fixed grammar for explicit memory and preference commands | Reliable same-turn execution on a shipped path | Kept as an exact fast path; **reviewed at closure on campaign counts** |
| K-11 | Two current facts in one single-valued slot are served together or not at all | Prevents asserting one of two contradictory facts | Applies only where Luna itself gave the slot |
| K-12 | Recency window and key cap of the active context | The active context must be bounded | Recency of use, not a topic rule |

### 4.3 Enums resolved

| Enum | Resolution |
|---|---|
| Fact `type` | Luna's optional descriptive label within the existing set. Read by introductions, the portrait view and export. Decides nothing about importance, placement or retention |
| Fact `slot` | Optional. Used only by K-11 |
| `temporal` | Luna's own statement; TEMPORARY no longer requires an end date |
| Reading `type`, `domain` | Stored with a default; not sent to the reply; no behaviour depends on their values |

**New or replacement cognitive restrictions introduced by this contract: none.**

---

## 5. Explicit requests about memory and preferences

Packet item 4. Part A (truth and outcomes) is in scope. Part B (confirmation line for forget and explicit correction on all surfaces) needs the PO's decision; it is the only item that changes the timebox.

---

## 6. Cognitive Freedom Verification

| Instrument | What it is | When |
|---|---|---|
| Decision record | Section 4 with file references and the PO's dispositions | Gate 1, Gate 2 |
| Assembled-request inspection | For fixed turns on each surface: the component breakdown and the **full text Luna receives** — instructions, knowledge, conversation — produced by the free preflight. Delivered to the PO to read. Checked: every component approved; every removed text absent; no empty block; the stable part identical across turns; Shared and Public requests unchanged | Gate 1, Gate 2 |
| Formation-request inspection | The same for the capture and deeper-pass requests | Gate 1 |
| Census test | A contract test listing every place on the affected paths where code decides on the meaning of words: pattern matches, word lists, counts of semantic items, enum coercions. Pinned to the record; a new one fails until recorded with a PO authorization. It also fails if runtime code references an acceptance threshold | Continuous |
| Supply trace | Packet item 5, section 8. Evaluation environments only | Every evaluated turn |

**Gate 1** precedes any campaign spending. **Gate 2** precedes closure. A mismatch between record, code and assembled request stops the stage. The census test supports the gates; it does not replace reading the requests.

---

## 7. Acceptance

Packet item 5 is part of this contract. In summary:

- Stage 4 targets unchanged, including K4-N ≤ 20 % over all supplied items; development set, then the sealed set once (denominators confirmed by counts: 88 / 45 / 46 / 36).
- Blind human adjudication of disputed and inconsistent verdicts.
- Stage 5 criteria A2-C1 to C5, S5-P1 (≥ 70 % genuine preference for S5 over P; ties count against), S5-P2, S5-V1 to V3, S5-R1, S5-L1, S5-E1 to E4, S5-F1.
- Four sides: P, B, C, S5. Full transcripts with supply traces. The PO's personal before/after on three surfaces.
- Acceptance measures are never referenced by runtime code.

---

## 8. Economics

| | B today | Contract bound |
|---|---|---|
| Requests before the reply | 0 | 0 |
| Model requests a turn | 7.4 | ≤ B |
| Database calls before the reply | includes formal-question selection (up to 300 ms) | one fewer |
| Reply latency p50 / p95 | 1,549 / 2,844 ms | ≤ B + 5 % |
| Cost a turn | USD 0.00385 | Reported; an increase needs a demonstrated gain |

Known cost pressure, stated in advance: a longer conversation history is real input. At the full 8,192-token budget and with no provider reuse it would add about USD 0.0008 to a reply that costs 0.0007 today. It is append-only, so reuse is expected, but the provider's behaviour on the new order is unverified. It is the first paid probe. If reuse does not appear, the finding and the cost at realistic conversation lengths go to the PO before the campaign.

---

## 9. Database

One migration, `0291`: a new capture command version without the removed limits; temporary knowledge without an end date; pending matters opened by the deeper pass; the mid-conversation claim; the wider known-items read; and, with Part B, the pending-state opener. Additive; earlier command versions and their verifiers stay pinned. Replayed on PostgreSQL 17 from zero before any push. No change to deletion, suppression or erasure functions.

---

## 10. Boundaries

| | Ceiling |
|---|---|
| Stage 5 expenditure | USD 6.00 (expected 5.15) |
| Cumulative ISR-01 | USD 43.00 |
| Sealed reserve, usable for nothing else | USD 0.95 |
| Engineering | 48 hours (54 with Part B — PO decision) |
| Corrective rounds | One, on affected cases |

Ceilings, not targets. Detail in packet item 6.

---

## 11. Closure

- **Stage 4 (`QAN-BL-INTEL-40`)**: accepted when section 7's Stage 4 targets are met on both sets with no critical violation and the PO records the activation decision. Otherwise it stays `NOT PASSED` with its measured values.
- **Stage 5 (`QAN-BL-INTEL-41`)**: each of its nine obligations closes on a measured result the PO accepts.
- **`QAN-BL-INTEL-42`**: each of its six findings is corrected and shown on a matched measurement, or carries the PO's recorded disposition on evidence.
- Both stages close in one change under AGENTS.md section 10, with every inherited item reconciled, the new admissions of packet item 3 section 12 recorded, and the governance contract passing.
- Nothing is deferred automatically, closed administratively, or adjusted by engineering. If a material capability cannot be completed within the boundaries, the evidence goes to the PO for an explicit decision.

---

## 12. Decisions returned to the PO

Everything else was resolved from existing evidence.

| # | Decision | Recommendation |
|---|---|---|
| 1 | **The instruction text** (packet item 2, section 3) and the removals listed in its section 5.4 | Approve, with any edits to the wording |
| 2 | **Part B**: a spoken or unclear request to forget, confirmed by the person and carried out by the app, on all three surfaces. Raises engineering from 48 to 54 hours; no additional expenditure | Approve. Without it, forget stays unavailable on calls and voice messages |
| 3 | **Formal Question removal and Replay**: conversations after this change show no "formal question" events in Replay; earlier ones are unaffected | Confirm |
| 4 | **Reasoning effort**: one profile at `low` for every Personal reply. Long or multi-part messages that use `medium` today would use `low` unless the blind comparison shows `medium` is clearly better, in which case the PO decides | Confirm the approach |

---

## 13. Not verified in preparation

- Provider reuse of the request in the new order.
- The effect of `low` reasoning on call first-word time.
- That the freed capture keeps B's measured strength (Checkpoint A).
- That the key-decay defect occurs in a real run (code reading).
- The sealed set's content (not opened; counts only).
- Every hour and cost figure is an estimate.
