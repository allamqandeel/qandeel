# QANDEEL — INTEL-SEMANTIC-REVIEW-01 / Phase C — Final Implementation Contract & Execution Readiness

| Field | Value |
|---|---|
| **Status** | `FINAL IMPLEMENTATION CONTRACT — FOR PRODUCT OWNER APPROVAL — NO IMPLEMENTATION AUTHORIZED` |
| Date | 14 December 2026 |
| Task | INTEL-SEMANTIC-REVIEW-01 |
| Phase | C — Final Implementation Contract & Execution Readiness (authorised 14 December 2026) |
| Parents | Phase A Architecture Audit v1 and its Evidence Completion (D-1 … D-11, the five requirements); Phase B Target Architecture v1 (accepted with seven mandatory corrections); the Phase C directive (PO-1 … PO-15, FIX-01 … FIX-07) |
| Repository read | Worktree `E:\t11`, `docs/t11-post-merge-closure` at `153d906f` (four local documentation commits above `main` `87219b70`). Read only |
| Paid API spend for this document | USD 0.00 |
| What this document is | The single execution contract for the three implementation arcs: what is built, in which order, under which amendments, with which consent and erasure guarantees, how it is rolled back, how it is accepted, and what it may cost |
| What it is not | Code, a migration, a prompt, a governing-document edit, a backlog closure, a new architecture round. It changes nothing in the repository |
| Where it stops | At the approval of the contract and of the budget (section 15) |

**Precedence inside this document.** Section 2 (the seven corrections) binds over anything in Phase B it supersedes;
sections 3 and 4 give the texts that will govern once adopted; sections 6–8 are scoped by section 5; section 10 is
frozen at approval and may not be changed after results are seen.

**Sources.** File and line references are to the worktree at `153d906f` unless they name `E:\QANDEEL_REPORTS`. No
private conversation content was read for this phase.

## Contents

1. Approved Architecture & Product Owner Decisions
2. Seven Mandatory Corrections
3. Final Controlled Amendments Drafts
4. Consent, Privacy & Erasure Contract
5. Integrated Implementation Plan
6. ARC 1 — Semantic Foundation Contract
7. ARC 2 — Personal & Conversational Intelligence Contract
8. ARC 3 — Proactivity & Personal Growth Contract
9. Migration & Safe Rollback Strategy
10. Independent Validation & Acceptance Matrix
11. Budget & Spending Controls
12. CI & Real-Device Validation Policy
13. Risks, Dependencies & Release Blockers
14. Requirements Traceability Matrix
15. Execution Readiness Assessment
— Arabic summary for the Product Owner (ملخص لصاحب المشروع)
— Status

---

## 1. Approved Architecture & Product Owner Decisions

This section restates what is decided, as contract terms. It does not reopen a decision. Where a decision was approved
with a condition, the condition is written into the term.

### 1.1 The architecture that is contracted

**One Understanding, Several Tempos.** One immutable record of what was said (Evidence) and, above it, one revisable,
append-only record of what QANDEEL understands (Understanding). Every part of the product — the reply, the live
reading, the durable analysis, the Knowledge World, initiative — reads that single understanding and contributes to it
through one responsibility, each at its own speed. A change of understanding is a new dated assertion that supersedes
an earlier one; nothing historical is rewritten. Two deterministic projections are read from it: **current** (the
world today, the reply) and **as-of T** (Replay, Export).

| Term | Contract meaning |
|---|---|
| T-1 Evidence | Turns, conversation units, speaker, the transcript as heard, hearing confidence, commit instants, episodes. Never altered. Removed only by a governed deletion (section 4). |
| T-2 Understanding | Assertions about evidence: attribution, topic identity and establishment, names, gists, relations, Memory items, anchored items, Readings, open questions, pictures, digests. Append-only; superseded, never edited. |
| T-3 Tempos | Live reading (calls, seconds) · turn interpretation (after each exchange) · **incremental consolidation (during the conversation, whenever understanding becomes sufficient — FIX-01)** · episode consolidation (review, deepening, correction) · stewardship (signal-driven maintenance). One responsibility, one definition of a topic, one candidate view. |
| T-4 The reply | Never waits for analysis. No model call is added in front of a reply. It reads the current projection through one situation brief. |
| T-5 Responsibilities, not engines | Everything runs in the existing modular monolith, on the existing queue and worker, behind the existing Model Router. No agent framework, no new service, no new provider, no fixed number of model calls. |
| T-6 Providers | Brain GPT-6 Luna (OpenAI); embeddings `text-embedding-3-small`; STT Speechmatics; TTS Gemini — Cruz. Unchanged. |

### 1.2 Binding inputs

| Source | Status | Where it binds in this contract |
|---|---|---|
| D-1 … D-11 (Phase A decisions) | Approved, binding in full | Section 14 maps each to clauses |
| Five Phase A requirements: Knowledge Maintenance (5.1), Evidence Ownership (5.2), Intelligent ASR Confidence (5.3), Intelligence Observability (5.4), Adaptive Retrieval (5.5) | Binding | Sections 6, 7, 10 |
| Phase B target architecture v1 | **Accepted with seven mandatory corrections** | Where Phase B and a FIX differ, the FIX governs (section 2) |
| PO-1 … PO-15 | Approved with stated conditions | 1.3 |
| FIX-01 … FIX-07 | Mandatory | Section 2 |

### 1.3 The fifteen decisions as contract terms

| # | Approved as | Contract term | Built in |
|---|---|---|---|
| PO-1 | Cognitive Analysis Consent | An explicit, versioned consent covering cognitive analysis, knowledge formation, Readings, their retention and use; controls to pause, correct and delete. **Applies to every new cognitive processing from the first stage that activates any (FIX-05)**, not from stage 4. | §4; §6 WP1.0 (stage 1) |
| PO-2 | Extended embeddings | `text-embedding-3-small` over topic names and evolving gists, Memory items, episode digests, Readings, and other knowledge only where a measurement shows value. Minimum text sent; no duplicates; consent, deletion and privacy respected. **Embeddings find candidates; they never create or merge a topic by similarity alone.** | §6 WP1.7; §4.6 |
| PO-3 | Derived knowledge & decision records | Derived knowledge is reviewable, correctable, deletable. Decision records are structured, content-free, retention-bounded, access-controlled. No storage of full prompts, model responses or additional private content without a separate approved need and consent. | §4.8; §6 WP1.5 |
| PO-4 | Replay historical integrity | Replay shows what QANDEEL understood at the time; the current world shows corrected knowledge. No later knowledge projected onto the past; no finalised Replay rewritten. Approved privacy and deletion controls remain in force (§4.7). | §6 WP1.1, WP3.3; §9.6 |
| PO-5 | Live reconciliation — **with mandatory modification** | A late live reading may conflict with earlier durable knowledge. When the correction is shown to be right, it is applied **during the call** and drawn on the map without waiting for the end. No old result overwrites newer knowledge without reconciliation (FIX-03). | §6 WP2.3 |
| PO-6 | HIM | Stop placing the empty HIM envelope in reply instructions. The frozen foundation is neither deleted nor reopened. Nothing in the new architecture depends on metrics that are not produced. | §7 WP5.2 |
| PO-7 | Dynamic gaps and questions | Template gaps and formal question types are replaced by content-specific gaps and questions tied to real knowledge. No question is forced onto the end of a reply; questions remain material QANDEEL may use when useful. | §7 WP4.3, WP5.2 |
| PO-8 | Intelligent hearing confidence — **with mandatory modification** | Confidence at the level of the item of information or the meaning affected, not rejection of the whole spoken turn. Uncertainty kept without becoming confirmed fact. **Silence, or going on talking without objecting, is not confirmation (FIX-02).** | §6 WP1.4; §7 WP4.4 |
| PO-9 | QANDEEL-initiated turns — approved in full | QANDEEL may start a proactive message that appears in the same conversation record. Notifications use the approved infrastructure: privacy-safe lock-screen copy; natural, personalised message inside the conversation. I-08N-01, consents, timing and non-disturbance controls respected. | §8 WP6.4, WP6.5 |
| PO-10 | Knowledge World corrections | A topic shown to be false, duplicate, or merged into another may leave the **current** display. This is correction, not hiding to reduce crowding. History, evidence and correct knowledge kept; real topics never hidden for density; a quiet note on merge / split / retirement; no noise for ordinary renames and re-attributions; the person can correct, rename, merge, split and move knowledge. A wrong correction can be undone (FIX-04). | §6 WP3.1–WP3.3 |
| PO-11 | Validation reference set | The Product Owner's earlier test calls may be used to build reference cases and for this task's evaluation, under privacy controls. Not an open authorisation to spend or to move private content to external services: every external processing is scoped and approved before it runs (§4.10, §11). The evaluation budget is set in §11. | §10; §11 |
| PO-12 | Repair the existing test world | No empty start. The Product Owner's world (22 topics) is repaired as a primary proof: false topics detected, historical absorption corrected, missing topics found, names improved, duplicates merged, relations corrected, knowledge re-attributed, history kept, no correct knowledge lost. No costly wholesale re-analysis without proven need. Executed only after this contract is approved. | §6 WP3.4; §9.5 |
| PO-13 | Personal Growth Strategy | Approved in principle and functional vision. The final product contract is completed before stage 7. No forced coaching, no personality classification, no imposed goals, no numeric rating of a person. | §8 WP7.1, WP7.2 |
| PO-14 | Conversation episodes | A call is a natural episode. Successive written messages and voice messages use a dynamic, tunable and verifiable definition. **The end of an episode is never a condition for forming or showing knowledge.** | §6 WP1.2 |
| PO-15 | Controlled Amendments | The direction of CA-01 … CA-14 is approved as the basis for final wording, with the seven corrections applied. The drafts are **not** effective until adopted under governance with their final text (§3). | §3 |

---

## 2. Seven Mandatory Corrections

Each correction states: what in Phase B it supersedes, the rule now contracted, how it is realised, and how it is
proven. Their acceptance criteria are numbered in section 10 and traced in section 14.

### FIX-01 — Knowledge forms continuously during the conversation

**Supersedes** in Phase B: C.2 step 4 and the C.1 diagram, where consolidation "when the episode ends or pauses" forms
Memory, Readings, names and placement; E.5 "a fact is captured at consolidation"; G.2 and J.6 "capture at
consolidation"; C.3 "happens after the episode".

**Rule.** Knowledge is formed as soon as the evidence for it is sufficient. A topic, a name, a relation, a Memory
item, an anchored item or a Reading that the conversation already supports is formed **during** the conversation and
is available to the next interaction in that same conversation. Episode consolidation exists to review, deepen and
correct; it is never the only gate. No deep analysis is forced onto every sentence, and no fixed interval is used as
a measure of understanding.

**Mechanism — value-triggered incremental consolidation.**

1. **The turn interpretation reports knowledge-bearing signals** alongside its reading of the units: *a subject became
   clear*; *a stated fact*; *a time-anchored item*; *a correction or negation*; *a strand that resolved*; *a topic
   whose understanding moved enough to name or re-describe it*; *material that bears on an existing Reading*. These
   are outputs of the call that already runs, not a new judge.
2. **A deterministic trigger** turns signals into work. If a signal is present, an incremental consolidation is
   enqueued for **the affected scope only** (the topic, the Memory item, the Reading concerned), behind the reply
   and outside the critical window. If no signal is present, nothing runs.
3. **A work bound, not a criterion of understanding.** If a long conversation accumulates person-owned material on a
   scope that no signal has yet consolidated, a backstop enqueues the same scoped consolidation once the unexamined
   material reaches a configured amount (a measure of work owed, tuned in configuration). It never decides meaning.
4. **Scoped incremental consolidation** forms or revises, for that scope: identity and establishment, name and gist,
   placement and relations, Memory and anchored items, a Reading when the accumulated person-owned evidence supports
   one. Its result is written as assertions immediately.
5. **Same-conversation availability.** The situation brief of the next turn reads the current projection, so a fact
   stated at turn *k* and consolidated is available to the reply that follows it. In a call, new knowledge reaches
   the live map through the existing authoritative-change path (motion only on an authoritative change of knowledge,
   as `QAN-BL-MOT-05` requires).
6. **Episode consolidation** still runs at an episode boundary, over the whole episode: it reviews what the
   incremental steps formed, deepens it, corrects it, writes the digest. Its corrections are ordinary revisions.
7. **Protection of the reply and the call.** All of the above runs under the existing background permits and never
   in the reply's critical window; on a call, it yields to the live reply. If capacity is short, it is deferred
   (owed), never dropped, and never delays a reply.

**Proof.** §10 criteria A1-K1 … A1-K3 (time from the words that make a matter clear to knowledge available in the
same conversation; long-call liveness; no reply-latency regression).

### FIX-02 — Silence is not confirmation

**Supersedes** Phase B K.5 bullet 4 ("QANDEEL's reply reflects it back and the person goes on without objecting")
and the definition of `CONFIRMED` in E.4 where it reads "QANDEEL proposed it and the person accepted".

**Rule.** None of the following confirms anything: the person's silence; the person continuing to talk; the absence
of an objection to QANDEEL's reply; the person moving to another subject. Later context may **support** or **weaken**
an understanding, which changes how firm it is; it does not change *who owns it*.

**Confirmation** — the only routes by which an item moves to `CONFIRMED` (or an uncertain heard item to ordinary
evidence):

| Route | Example |
|---|---|
| An explicit acceptance | "Yes, exactly", "right", or an answer that affirms the specific content |
| The person's own restatement | The person says the content again in their own words, clearly heard |
| Independent new evidence from the person | A later, separate statement of the person that entails it |

**Not confirmation**: repetition by QANDEEL; reuse of the item by any component; the person not denying it; time
passing. An inference never becomes a fact by repetition or by not being denied. An uncertain heard item that is
never confirmed **remains uncertain** and is excluded from facts, from sole support of a Reading and from initiative;
it is not silently promoted at any later moment.

**Proof.** A1-G4 (zero promotions without an explicit route), A2-M3, and the "acquiescence" authored cases (§10.2).

### FIX-03 — Reconciliation without a durable-truth bias

**Supersedes** Phase B K.4 where the durable interpretation is the default winner, and CA-05's "It never overwrites
the commit".

**Rule.** No reading is presumed right because it was recorded first or because it came from the durable path. When
the live reading and the durable understanding differ, a **reconciliation** decides on evidence: it examines the units
both rest on, later context and newer knowledge, decides which is better supported, corrects the durable understanding
when it is the one in error, and records the reason and the result.

**Mechanism.**

1. **Detection is deterministic.** Each live result and each durable assertion carries the version of understanding
   it was computed against. Agreement → recorded as *confirmed*, no model call. Disagreement → a reconciliation item.
2. **Reconciliation is a step of the interpretation responsibility**, run at once, off the reply path, with both
   readings, their evidence and the current understanding in one view. Outcomes: *durable stands*; *live adopted*
   (including a **new** subject); *both refined*; *still open* (left to the next incremental or episode consolidation).
3. **Writing stays in one direction.** The live reading still never writes durable truth itself. When the live
   reading is the better-supported one, the durable path writes a **revision** that adopts it — immediately, during
   the call.
4. **Shown during the call.** A revision made by reconciliation is an authoritative change of knowledge and reaches
   the live map at once, as any other durable change does.
5. **Order is protected.** A result computed against an older version can never overwrite a newer assertion without
   passing reconciliation against the current one. Revision instants are monotonic; nothing is back-dated; the
   Replay of the call shows each understanding at the instant it was held.

`QAN-BL-CI-13`'s open criterion is answered by this rule (PO-5 approved with modification): a late correction shown
to be right is applied and shown live. The backlog item itself stays open until its own exit evidence exists.

**Proof.** A1-L1 … A1-L4 (agreement with reference where the readings differ, in both directions; in-call display
latency; zero stale overwrites; temporal invariants).

### FIX-04 — Correct knowledge, not hidden knowledge

**Rule** (contractual distinction):

| Act | Status |
|---|---|
| Hiding a **real** topic to reduce crowding | **Forbidden** |
| Removing from the **current** display a topic shown to be false, a duplicate, or merged into another | **Permitted and required** |

**Mechanism.** Retirement and merge are assertions; the topic's identity row, Home, evidence and history remain, as
the frozen Thread contracts require. **Every merge and retirement is reversible**: a later assertion *reinstates* the
topic (its identity and Home were never removed, so it returns where it was) and *restores* its members (the
re-attributions recorded by the merge are superseded in turn). Reinstatement is available to stewardship (on new
evidence) and to the person ("that was a real topic"). A reinstatement is shown with the same quiet note.

**Measurement.** Reduction of the number of topics is **never** a success measure. Corrections are scored against the
reference: precision of retirements and merges, wrongful-correction rate, reinstatement rate, and real topics wrongly
removed (critical).

**Proof.** A1-C1 … A1-C5.

### FIX-05 — Consent and erasure before cognitive processing

**Supersedes** Phase B Q.2 "Stage 4 cannot start without PO-1" and CA-03's "Earliest effect: stage 4".

**Rule.** The appropriate consent is a precondition for activating **any** new cognitive processing of a person's
data — semantic interpretation, topic formation, derived knowledge, extended embeddings, Readings, understanding of
the person and the relationship, proactive initiative. Infrastructure may be built **inert** before activation; no new
processing runs on a person's data without the consent it needs. Deletion and correction reach every derived form.
The tension between immutable evidence and the right to erasure is resolved explicitly: **"no rewriting of history"
means the past is not falsified; it does not mean deleted data is kept forever.**

The full contract is section 4 (behaviour without consent, on pause, on withdrawal, on deletion of an item, of a
conversation, of the account; propagation to Memory, Readings, digests, pictures, embeddings, indexes, caches,
derived outputs and initiatives).

**Proof.** A1-P1 … A1-P6 (critical).

### FIX-06 — Safe rollback without loss of knowledge

**Supersedes** Phase B N.5 "Switch back: the current projection ignores the revision ledger and reads first decisions
only".

**Rule.** Rollback stops a faulty path; it never returns the system to understanding known to be wrong, never loses
correct knowledge formed after activation, never re-activates deleted or disproven knowledge, and keeps every
correction, deletion and consent in force. The safe default is **stop the faulty writer, keep reading correctly**.
Full return to the legacy path is offered only where it is shown safe.

The full contract is section 9.

**Proof.** A1-R1 … A1-R4, exercised as drills before the switch.

### FIX-07 — Independent acceptance and generalisation

**Rule.** Acceptance criteria are fixed **before** implementation and do not change after results are seen. The
reference set has a baseline of the present architecture, development cases used while building, and an
independent **holdout** never used to tune prompts or the design. It covers natural Egyptian Arabic, written and
spoken, multi-conversation and multi-day sequences, correction, negation and implication, new subjects beside
similar historical ones, cases that must produce **no** topic or Reading, and appropriate and inappropriate
initiative. Quantitative and qualitative thresholds, critical blockers and tolerated regressions are pre-registered.
Success on the historical cases alone is not proof of general understanding.

The full matrix is section 10.

---

## 3. Final Controlled Amendments Drafts

**Status of every text in this section: `FINAL DRAFT FOR ADOPTION — NOT YET EFFECTIVE`.** Nothing here edits a
governing document. Each amendment becomes binding only when it is issued as its own record, approved by the Product
Owner, and merged with the pull request that first needs it (3.1).

### 3.1 How they are adopted

| Step | Rule (repository practice, no invented procedure) |
|---|---|
| Instrument | Each amendment is a standalone record under `docs/canonical-authority/connected-worlds-v2/architecture/`, named `QANDEEL_INTEL_SEMANTIC_REVIEW_01_CA-NN_<SUBJECT>_CONTROLLED_AMENDMENT_v1.0.md`. The amended documents keep their bytes |
| Header | The CW2-08A shape: `**Status:**` (CANONICAL CONTROLLED AMENDMENT — EFFECTIVE / FROZEN ON MERGE), `**Amends:**`, `**Does not amend:**`, `**Reason:**`, `**Task:**`, `**Implementation:**` |
| Body | Current text (quoted) → binding text → preserved → provisions replaced at their source (a table, as INTEL-RECOVERY-01 §4 does) |
| Copy Gate | Model- or user-facing wording (CA-08, CA-10, the consent text, the in-conversation initiative rules of CA-09) is approved verbatim at a Product Copy Gate before the merge that carries it |
| Effect | Binds from the merge of the PR that carries it |
| Index | Each is registered in `docs/canonical-authority/CANONICAL_AUTHORITY_INDEX.md` in the same PR, with its effective merge recorded when known |
| Order | ARC 1 opening PR: CA-01, CA-02, CA-05, CA-06, CA-07, CA-11, CA-12, CA-13, and the consent contract (§4) · ARC 2 opening PR: CA-03, CA-04, CA-08, CA-10 · ARC 3 opening PR: CA-09, CA-14 |

A note on CA-03 and CA-04: their **formation** parts take effect in ARC 2, but under FIX-05 the consent that governs
them is already in force from ARC 1.

### 3.2 The fourteen texts

#### CA-01 — Revisable understanding; temporal position of revisions (D-2, FIX-03, FIX-04, PO-4, PO-10)

**Amends**: migration `0070` header ("There is no rebind, no merge and no repair path"); Stage 6.5 Final Freeze Record
§8 ("No Thread merge path exists in v1"); THR-14 as to merge; migration `0210` (one QANDEEL name per Thread, never
changed). **Does not amend**: the immutability of any existing row; Thread identity rows and Homes; the establishment
test; CW2-05; the Replay distribution amendment's name rule.

**Binding text.**

1. Understanding of a person's conversations is recorded, beside the existing ledgers, in an append-only
   **understanding-revision ledger** per person. A revision supersedes the current effect of an earlier row or
   revision; it never edits or deletes it. Kinds: re-attribution of a focus or unit; QANDEEL name; gist;
   relation; merge ("Thread B is the same subject as Thread A"); split (a Thread established from units of another);
   retirement as a misrecognition; **reinstatement** (undoing a merge or a retirement); Reading version.
2. Each revision records its author (interpretation, reconciliation, consolidation, stewardship, the person), its
   reason code, the evidence it rests on with each reference's owner, the prompt version and model settings that
   produced it, and the instant it was committed.
3. **Current** understanding is the latest revision in force; understanding **as of** a position is what was in force
   at that position.
4. A merge requires that the two Threads are the same subject on the person's own words; relatedness or a shared
   Reading never suffices. A Thread created by a split is established at the revision's instant and receives its
   Home then; no Home is borrowed backward.
5. A merged or retired Thread keeps its identity row, Home, evidence and history; it is not drawn in the **current**
   world. This is a correction and is not the hiding of a real topic, which remains forbidden. Every merge and
   retirement can be reinstated exactly.
6. **Temporal position.** A revision committed **inside** a Session's analysis is anchored at that Session's committed
   semantic head as a same-position event: every earlier position is unchanged. A revision committed **outside** a
   Session (stewardship, a correction on the world, a later consolidation) follows the rule already frozen for
   renames: under the per-person naming lock, it records for every Session of the person that Session's committed
   semantic head (`known_after_sp`); in a Session's Replay it is known only at positions after that bound, so it
   never appears in a Session's past. The world (no Session) shows it at once.
7. Revisions enter the historical name and attribution resolvers as further sources with their own known-at moment
   and precedence, as REPLAY-DIST-01 §7.5 anticipates. The person's alias keeps precedence over every QANDEEL name.
   Finalised Replay versions are untouched.
8. No reading computed against an older version of understanding may supersede a newer revision without passing
   reconciliation against the current one.

**Replaced at source**: `0070` "no rebind, no merge and no repair path"; Freeze Record §8 "No Thread merge path exists
in v1"; `0210` "one per Thread, never changed" (the first QANDEEL name remains the first revision).

#### CA-02 — One definition of a topic; establishment judged with the episode in view (D-1)

**Amends**: the per-unit vantage of Thread establishment (Stage 6.5 ruling §7 as applied by the present evaluator).
**Does not amend**: the two-part test (genuine independent attention *and* user-addressable significance); the three
paths `TE-01`/`TE-02`/`TE-03`; the list of forbidden constitutions; the parent-free Thread row.

**Binding text.** The establishment test of Stage 6.5 §7 and its three paths are unchanged. They are evaluated by the
interpretation responsibility, which sees the units of the exchange, the episode so far and candidate topics from the
person's whole world; evidence of one subject carried by more than one Emerging Focus is evidence of that subject.
Establishment may occur at turn interpretation or at incremental or episode consolidation, whenever the subject is
known. A single committed unit establishes (`TE-01`) only when the person selects, as a subject of attention,
something of their own life; greeting, addressing QANDEEL, checking hearing, asking it to perform, and the material it
produced are not such a subject. Every establishment cites at least one unit spoken by the person. Retrieval and
embeddings find candidates; they never establish, bind, merge or split. A sub-topic is a relation, not a parent
column. The single policy text (Phase B E.3) is read by every tempo.

#### CA-03 — Continuous deep knowledge (D-3, FIX-01, FIX-05)

**Amends**: INTEL-RECOVERY-01 rule R-5.2 (the reflective-intent gate on formation). **Does not amend**: any sentence of
the Foundation Freeze's Behavioral Freeze or of the Behavioral Runtime on exposure, reflection, restraint or
non-steering; the hypothesis foundation's definition of a Reading; the four qualitative states; disagreement → under
review.

**Reading of the frozen texts** (resolving the Behavioral Foundation Freeze conflict). The Behavioral Freeze and the
Behavioral Runtime govern what QANDEEL **shows and says**; they presuppose internal understanding ("Internal
hypotheses may guide attention but do not automatically appear"). Only R-5.2 gates **formation**. This amendment
changes formation; exposure is unchanged.

**Binding text.** R-5.2 is replaced. Readings, Memory beyond explicit commands, and the pictures of the person and the
relationship are formed during the conversation, whenever accumulated person-owned evidence supports them, and are
reviewed and deepened at episode consolidation. An explicit wish to understand oneself raises priority and is not a
condition. Formation requires the `COGNITIVE_ANALYSIS` consent and stops while it is paused or withdrawn. No Reading is
formed to fill a place; a Reading without content is refused; none infers a sensitive characteristic the person has
not stated. Whether and when a Reading is voiced remains governed, unchanged, by the Behavioral Freeze.

#### CA-04 — Hearing confidence per item of meaning (5.3, PO-8, FIX-02)

**Amends**: the S8B-03 MACHINE_ASR Fresh Evidence Controlled Amendment, rule E7 and "LOW leaves no durable trace".
**Does not amend**: that machine-heard speech is never treated as typed and never promoted to `USER_STATED` or
`USER_CONFIRMED` without the person; the band constants; the model-facing caveats; refusal of spoken Memory commands
not heard clearly; person labels from clear hearing only; uncertain words cleared with the recording; no uncertain
words in logs.

**Binding text.** E7 is replaced. Hearing confidence is kept per conversation unit (a summary of the provider's
per-word confidences and the positions of doubtful words; no new content). An item of knowledge drawn from a unit
records whether words heard below the HIGH threshold bear on **that item's meaning**. Where they do, the item is held
as *uncertain*: it may inform the attribution of talk and the conversation; it is not a fact, not the sole support of a
Reading, not the basis of an initiative. It becomes ordinary `MACHINE_ASR` evidence only by an explicit route: the
person's explicit acceptance, the person's own clearly heard restatement, or independent new evidence from the person.
**Silence, continuing to talk, not objecting to QANDEEL's reply, or moving to another subject is not confirmation.** An
item never confirmed remains uncertain; one contradicted lapses. A word that was not heard is never supplied by
inference.

#### CA-05 — Reconciliation instead of settlement by expiry (D-4, PO-5, FIX-03)

**Amends**: the INTEL-LIVE-01 CP0 stack (v1.0 → v1.1 → A1 → A2) as implemented in `0204`: "the durable path reads
nothing here"; "Never a promotion"; settlement by `thread_ref` identity else `EXPIRED`; refusal of late results as
`STALE_AFTER_SETTLEMENT`. **Does not amend**: provisional readings never write durable truth themselves; provisional
and durable remain distinguishable; nothing provisional is reconstructed afterwards; nothing is shown before its
speech; existing settlement rows remain history.

**Binding text.**

1. The durable interpretation of a call half receives the open provisional subjects of that span as labelled,
   provisional input.
2. Each live result and each durable assertion records the version of understanding it was computed against.
   Agreement is recorded as **confirmed** without a model call.
3. Disagreement opens a **reconciliation**, decided on evidence, not on order or source: the units both rest on, later
   context and newer knowledge. Outcomes: **durable stands**; **live adopted** (including a new subject); **both
   refined**; **open** (carried to the next consolidation). Reason and result are recorded.
4. When the live reading is better supported, the durable path writes a revision adopting it at once, during the
   call; the revision is an authoritative change of knowledge and is drawn on the live map.
5. A result arriving after a newer assertion is reconciled against the current understanding; it never overwrites it.
   Revision instants are monotonic and never back-dated.

#### CA-06 — Evidence-supported grounding and evidence ownership (D-5, 5.2)

**Amends**: `0066` "No normalization, no fuzzy match" as a rule for **locating** spans; `0070` identity evidence as
"exact committed wording" being the identity's **content**. **Does not amend**: every durable item points at committed
evidence at a location the database proves; identities from server allow-lists; cited text never altered; nothing
invented; INTEL-07's "grounding … not weakened".

**Binding text.** Exact references remain the way evidence is pointed at; they cease to be the way meaning is
expressed. Spans may be located with Arabic spelling normalisation; what is stored is the committed text at the
located span. A reference may be a whole unit when the support is the unit's meaning. A durable item states its
content in a self-contained sentence and cites the evidence that supports it. Every reference carries its owner:
`STATED`, `IMPLIED`, `CONFIRMED`, `DENIED`, `PROPOSED`, `HYPOTHETICAL`, `REPORTED`, `INFERRED`. Nothing rests only on
`PROPOSED`, `HYPOTHETICAL` or `INFERRED`; reuse does not promote; QANDEEL's units never take an identity decision
alone; `CONFIRMED` is reached only by the routes of CA-04 (explicit acceptance, restatement, independent new evidence).
An item its citations do not support, or whose required owner is absent, is not recorded.

#### CA-07 — Meaningful analysis outcomes (D-6)

**Amends**: INTEL-RECOVERY-01 R-2.2 ("completes provider-free … recorded as uncertain") as the end of the matter; R-13
as to "no re-analysis". **Does not amend**: queue states and their meaning; three paid attempts; never lost, never
blocking, no endless paid loop; nothing committed rewritten; diagnostics as codes; the daily ration (INTEL-08).

**Binding text.** Every analysed item records, beside its queue state, a cognitive outcome: *knowledge changed*;
*understood, nothing new*; *partly understood*; *not yet clear*; *failed, owed*. A proposal that cannot be used costs
that proposal, not its neighbours or the item. Units are committed as evidence before, and independently of, their
interpretation. An item not fully understood is taken up by the next incremental or episode consolidation within the
person's existing attempt budget; the result is a new assertion. This is the Product Owner's decision that the
INTEL-05 property reserves ("nothing is reprocessed or backfilled without the Product Owner's decision").

#### CA-08 — Relationship awareness (D-7)

**Amends**: the Personal personality core, paragraph 1, the clause "without assuming prior familiarity or a personal
relationship". **Does not amend**: paragraph 8 (never claim memories or continuity not established); paragraph 4
(closeness from what was actually shared); truthfulness about being an AI; the world-neutral Shared and Public cores.

**Copy for the Product Copy Gate** (open until approved verbatim):
> Sound easy to talk to. With someone new, assume no familiarity. With someone you have come to know, speak from the
> history you really share — what you are shown of it — and never beyond it.
>
> You are an AI companion and no replacement for the people in this person's life; when they lean on you heavily,
> care that they have others to lean on too.

#### CA-09 — A turn opened by QANDEEL (D-8, PO-9)

**Amends**: the finalized-exchange relation as the only shape of a QANDEEL turn (`0191` "A finalized exchange is one
COMPLETED USER source turn and the COMPLETED ASSISTANT turn finalized as its response"); the Conversation Orchestrator
v1.0 as to who may open a turn. **Does not amend**: the Orchestrator as sole owner of a turn's lifecycle; the exchange
relation for every reply; I-08N-01 and its P3 realisation (gate P1–P7, eligible reasons, Allow / Reduce / Off,
ceilings, quiet hours, disclosure levels, "Notification ≠ Truth Source"); the approved lock-screen line.

**Binding text.** Besides a response, the Orchestrator may finalise an **opening** turn of QANDEEL's in the Personal
conversation. It has no source turn. It is written only when the Proactive Gate has passed for a recorded reason, with
the `COGNITIVE_ANALYSIS` consent and the proactive control permitting it, and it is part of the conversation record
from the moment it is finalised. Its text is generated in QANDEEL's voice from the situation brief and the reason, under
the contract's relationship-style rules; it does not appear in the notification, whose wording remains the approved
neutral copy. As evidence it is `PROPOSED`. The person's reply to it forms an ordinary exchange whose source is the
person's turn.

#### CA-10 — Consolidated instruction set (D-11, PO-6, PO-7)

**Amends**: the arrangement of the reply instructions (personality core records, Task 9 identity rows, behavioural
guidance, recommendation preamble, question block, Human Intelligence envelope, Memory tier lines). **Does not amend**:
any behavioural principle, the personality's meaning, Task 9's identity and capability truth, the accepted dialect and
spoken delivery.

**Binding text.** The reply receives one versioned instruction set in five layers — who QANDEEL is; how it judges;
what it must never do; how it speaks here; the situation — each rule stated once; its identifier is recorded on every
reply. The server-imposed trailing follow-up question is removed; content-specific open questions are offered as
optional material. The Human Intelligence envelope is not rendered while it has no produced data; its frozen
foundation is unchanged. The consolidated text is adopted with a line-by-line concordance showing where each existing
sentence went or why it was dropped, at a Product Copy Gate.

#### CA-11 — Decision records (5.4, PO-3) — *no amendment of the logging rules*

**Finding unchanged**: AGENTS.md §5, Safety Runtime ("Private conversation content must not become ordinary
telemetry"), the codes-only diagnostics and the content-free provider ledger all stand.

**Binding text (a contract, not an amendment).** Every cognitive decision writes one content-free record: what was
decided; the identifiers it rests on; the alternatives considered (identifiers, retrieval reasons, ranks); reason codes
from a closed vocabulary; sureness; reconciliation result; tempo, role, prompt version, model, effort, timeout; tokens,
latency, attempts; outcome. It never holds a prompt, a model output, transcript text, a free-text rationale or a
reasoning trace. User-scoped; registered for erasure; 90 days rolling; diagnostic access only, logged (§4.8). The
provider ledger gains effort, timeout and prompt-version fields.

#### CA-12 — Conversation episodes (PO-14) — *fills a gap*

**Binding text.** A conversation episode is a derived record on the knowledge side. A call is one episode. A run of
written and voice messages is one episode until a silence after which a person would say the conversation was resumed
rather than continued; the silence is a configured, tunable value (initial value set from the reference set and
verified), not a contract number. Episodes bound the episode consolidation, the digest and "last time". **The end of an
episode is never a condition for forming or showing knowledge.** Sessions, their states and New Chat are unchanged; no
session lifecycle command is introduced; membership of a Session neither includes nor excludes a Thread as a
candidate.

#### CA-13 — Effort configuration (D-9) — *no amendment*

Effort, timeout and model settings stay configuration. Each cognitive call records its effort. The per-responsibility
levels are set by the controlled comparison costed in §11.2 (row D-9) and proposed to the Product Owner; Focus Resolution's
pending setting is decided by that comparison.

#### CA-14 — Personal Growth Strategy product contract (D-10, PO-13)

**Binding now** (principles approved): the direction is the person's; understanding before suggestion; offer, never
prescribe; no plan imposed; no scores, streaks, levels or targets kept by QANDEEL; progress described, not graded;
timing and weight respected; outward-pointing independence; honesty without pressure; growth initiative separately
controllable; an inferred aim is not a goal until the person owns it. **To complete before stage 7**: the final
product contract text (Phase B section H as its draft), its acceptance examples, and its Copy Gate.

*Reconciled 2026-12-26 (Product Owner, CA-S7-07 of the Stage 7 contract; the text above stays as it was approved).* "Growth
initiative separately controllable" and the growth-initiative control of the consent granularity row and of WP7.2 are **superseded by
one control**: the person's existing choice of whether ANDEEL may begin a conversation, growth included. The separate control was
never built, so nobody's choice changes and no consent is created. Every other principle of CA-14 stays binding. The product
contract named above is [ANDEEL_STAGE7_GROWTH_INTELLIGENCE_EXECUTION_CONTRACT_v1.1.md](ANDEEL_STAGE7_GROWTH_INTELLIGENCE_EXECUTION_CONTRACT_v1.1.md).

### 3.3 Conflict resolutions required before implementation

| Conflict | Resolved by | Resolution in one line |
|---|---|---|
| Immutable evidence vs revisable understanding | CA-01 | Rows never change; understanding is a ledger of revisions with current and as-of projections |
| Temporal safety and Replay | CA-01 items 6–8; §4.6 step 8 | In-Session revisions anchored at the head; out-of-Session revisions bounded per Session as renames are; finalised Replays untouched; deletion is the only change that reaches the past |
| Consent and erasure | §4 | One consent gates all cognitive processing from activation; governed deletion is the only exception to immutability; propagation by lineage and suppression |
| Evidence ownership | CA-06 | Eight owners; three rules; confirmation by explicit routes only |
| Continuous deep knowledge | CA-03 | Formation changes; exposure does not |
| ASR confidence | CA-04 | Per item of meaning; uncertain kept, never promoted by silence |
| Settlement and reconciliation | CA-05 | Symmetric, evidence-based, during the call; one direction of writing |
| Conversation episodes | CA-12 | A derived record; never a gate |
| Assistant-initiated turns | CA-09 | An opening turn owned by the Orchestrator, gated by I-08N-01 and consent |
| Behavioral Foundation Freeze | CA-03 reading; CA-08; CA-10 | Principles unchanged; formation vs exposure separated; wording consolidated at a Copy Gate |

### 3.4 The three contracts that are not in the repository

| Contract | Approval | Copy found | Binding content in the repository | Only outside | Effect on this task |
|---|---|---|---|---|---|
| RB-2 Historical Analysis Availability Execution Contract v1.1 + v1.1.1 | Architecture accepted; execution by "RB-2/S1 ONLY" (2026-11-23) and "M-2 + S3" (2026-11-24); merged as #405, #408, #409, #413 | `E:\QANDEEL_REPORTS\S8B-07\CP2-A\REPLAY-LOCAL-02\amendment\rb2\` (banners still "PROPOSED") | S8B-07 record §15–§19 (§19 binds over §18: "NO ANALYSIS BEFORE SPEECH", the `disclosedAt` rule); migration headers `0201`–`0203`; `database/README.md` | Tier model, proof catalogue, §6–§8 text that code comments cite by number | **Not blocking.** This contract adds sources to the as-of projection and does not change commit-instant or availability semantics. If any work package needs to change `0201`–`0203` semantics, it stops until the text is brought into the repository |
| S8B-03 Personal Voice Notes Contract v1.2 | Approved in full 2026-10-31; merged #370, #371 | `E:\QANDEEL_REPORTS\S8B-03\` | S8B-03 record §1–§2 (decisions, 60 Copy Gate rows); the MACHINE_ASR controlled amendment (E1–E13) | Research rationale; section text cited by number | **Not blocking.** CA-04 amends E7, which is in the repository |
| S8B-05 / S8B-06 Integrated Live Call Contract v1.2 (+ DEC-R1-1) | Execution approved 2026-11-02; DEC-R1-1 2026-11-03; merged #374, #375, #377, #379 | `E:\QANDEEL_REPORTS\S8B-05\` | Implementation record; the frozen wire protocol | **Normative Part A**: R1–R7, call-queue order O1/O2/O3a/O3b and B1–B4, permits, latency L1–L6, acceptance #1–#40 | **Conditionally blocking.** ARC 1 must not change the call queue's ordering, the permits or the latency rules; new in-call work runs inside them. Any work package that needs to change them stops until the approved Part A text is preserved in the repository (OD-5) |

No text is invented to fill these gaps. The recommended governance step (OD-5) is to preserve the three approved texts
in the repository verbatim, hash-pinned, as historical authority — in the ARC 1 opening PR, if the Product Owner
approves.

### 3.5 Corrections of earlier descriptions

- **`QAN-BL-NAV-05`** is "«Go to this place» Does Nothing When a Knowledge Change Rebuilds the Map Under the Open
  PEEK (Freshness Race)": on the Personal map during a live call, the person opens a topic's PEEK and taps «اذهب إلى
  هذا المكان» while a committed knowledge change arrives. It is a **navigation freshness race**, owned
  `DEFERRED — OWNED` toward the proposed Knowledge World Scalability & Navigation work. It is **not** a zoom-level,
  capping or hiding item; the Phase A report's shorthand was wrong. Its relevance here: a world that revises itself
  during calls (FIX-01, FIX-03) changes more often, which makes the race more likely; the item remains open with its
  owner.
- **Index drift** observed (not repaired by this task): several merged amendments still read "NOT MERGED — NOT
  EFFECTIVE" in their banners or index rows, and several are not indexed. Registering this task's own amendments is
  part of their adoption; repairing other rows is a separate governance step.

---

## 4. Consent, Privacy & Erasure Contract

**Instrument.** A new normative record, *QANDEEL Cognitive Analysis Consent, Privacy & Erasure Contract v1.0*,
adopted with ARC 1 (section 3.3). It builds on machinery that exists and is cited below; where it changes a frozen
rule, the change is stated.

### 4.1 What exists today (read in the worktree at `153d906f`)

| Area | Today | Source |
|---|---|---|
| Consent catalogues | Voice recording (`VOICE_RECORDING_V1` … `V4`, V4 current); Matching (`MATCHING_ONBOARDING_ASSISTANCE`, `MATCHING_PARTICIPATION`, context grant, pre-match disclosure); Shared World standing context and per-item knowledge grants; Public publication approvals | `0183`, `0154`, `0165`, `0078`, `0176` |
| Consent model | A version is a code string; the Arabic text is pinned by SHA-256; one current text per purpose; texts immutable; installing a version is an operator act; "Changing one character is a new consent version, never an edit." | `0183:195-213, 445, 2286`; `voice-consent-text.ts:4-5` |
| Consent for analysis, Memory formation, understanding, embeddings | **None.** The proactive preference governs "Interruption only … never Memory, Understanding or Analysis". No pause control exists | `0136:177-178` |
| Account erasure | Request behind re-authentication; 7-day grace; a background worker; one database transaction; coverage registry enforced in CI (`verify-migration-0164.mjs` A04 `COVERAGE_CENSUS`); the cost ledger is deleted with the account | `0130`, `0164`, `privacy-maintenance.worker.ts` |
| Erasure blocked | Accounts with a Shared STANDARD or Public footprint answer `BLOCKED` (owner `ACCT-DEL-02`) | `0164:367-369`, `0208:800` |
| Census gap | The census finds only tables with a foreign key to `users`; a table holding `user_id` without one (e.g. the alias ledger) is not checked | `verify-migration-0164.mjs:322-324` |
| Memory forget | A status tombstone: `status='DELETED'`, content and index terms kept; "No physical DELETE is introduced." | `0026:143-156`; `0171:42-43` |
| Per-item deletion | None for a conversation, a turn, a Reading, a topic, an Activity item, a Replay version. Voice recording deletion erases audio; the transcript stays | `0197:111-112`; `0183:2793-2820` |
| Per-item erasure pattern | Exists only in Shared / Public / Introductions: `DELETED_BY_OWNER` / `ERASED_BY_OWNER`, payload deleted, digests nulled, resurrection guard | `0122:85-96`; `0143:61-73, 494` |
| Embeddings | Readings only (`reading_embeddings`), removed only with the account; each user turn embedded as a query when enabled; off by default, refused in production | `0214`; `reading-embedder.ts:58-59, 93-95` |
| Caches | One in-process cache of model answers derived from conversation text (10 min, ≤ 600) | `retry-replay-brain-client.ts:25-33` |
| Retention | Defined for media (call recordings 30 days; voice notes under V4 kept), exports, Activity (implementation default 90 days); **none** for transcripts, cost ledger, diagnostics, outbox, Redis streams, logs | `0234`, `0130`, `0136`, research |

### 4.2 The consent

| Element | Contract |
|---|---|
| Purpose | `COGNITIVE_ANALYSIS` — QANDEEL forming understanding from the person's conversations: recognising and organising topics; remembering what they tell it beyond explicit "remember" commands; forming Readings about them; keeping a picture of them and of the relationship; summarising conversations; indexing that knowledge for retrieval, including by meaning through the approved embedding provider; and using it to reply and, where the separate proactive control allows, to reach out |
| Version | `COGNITIVE_ANALYSIS_V1`, Arabic text pinned by SHA-256, on the voice-consent model (immutable text, one current, operator-installed, grant / withdraw commands, a state function) |
| Granularity | One consent for understanding. Two controls that exist or are added beside it, not instead of it: the existing proactive control (Allow / Reduce / Off) and a growth-initiative control (H.6 of Phase B). Proactive initiative requires **both** the consent and the control. *(2026-12-26: one existing control, see CA-14)* |
| Pause | A control "pause understanding" that the person can set and lift at any time |
| Text | Plain, specific, Arabic first; states what is formed, that it is used to reply, what leaves the server and to whom (the approved model and embedding providers), how to see, correct, delete and pause, and what happens on withdrawal. Draft in 4.11; final wording approved verbatim at a Product Copy Gate |
| Asked when | At first use, before the first conversation is analysed; on each new version; never pre-ticked; refusal does not block conversation |
| Sensitive matters | Never inferred unless stated by the person (health, belief, sexuality, politics, and similar). Stating one is not consent to form Readings about it beyond what was said; a "do not keep that" is honoured as an instruction |

**Scope of the gate.** From activation (stage 1), **every** cognitive analysis of a person's conversations — the
present path and the new one alike — runs only for accounts whose consent state is `GRANTED_CURRENT` and not paused.
A deterministic check sits at the entry of each analysing responsibility (interpretation, consolidation,
stewardship, formation, embedding, picture building, initiative); the check is tested (A1-P1).

### 4.3 Product behaviour by state

| State | Conversation and reply | Formation | Existing knowledge | World / understanding surface | Initiative |
|---|---|---|---|---|---|
| **Not granted** | Works fully (text, voice messages, calls, Replay of conversations). The reply sees the current conversation's recent turns and explicit Memory only | None. Explicit "remember this" commands still work: the explicit act is the person's own instruction for that item | — | An invitation explains what understanding offers and asks for consent | None |
| **Granted** | Full | All tempos | Used | Shown | As the proactive control allows |
| **Paused** | Full; existing knowledge **is used** in replies | **Stops** from the moment of pausing. Conversations during the pause are marked *not analysed by choice* and are **never analysed later**, even after the pause ends, unless the person asks | Kept | Shown, with "paused" stated | None |
| **Withdrawn** | Full, as "Not granted" | Stops at once | **No longer used** in replies or initiative from that moment; listed on the understanding surface for review and deletion; deleted automatically after a stated period unless consent is granted again (OD-1, recommended 30 days); "delete everything QANDEEL understood about me" available at once | As left, with the choice | None; pending initiatives withdrawn |
| **New version, not yet accepted** | As "Paused" until the person accepts or declines | — | — | — | — |

### 4.4 Deletion — what the person can delete

| Act | Exists? | Contract |
|---|---|---|
| **Delete an item of knowledge** — a Memory item, a Reading, a topic, a fact in the picture ("do not keep that") | Memory forget exists as a tombstone; others do not | **Erasure, not a status.** The item's content is removed; a content-free tombstone (id, kind, instant, `DELETED_BY_OWNER`) remains where an append-only ledger needs a row. Index terms, embeddings and every derived item that cites it are handled by 4.6. The units that supported it are marked *suppressed for that content* (4.6 step 4). This **changes** the frozen Memory rule that FORGET is a status with content kept (`0026:143`) |
| **Delete a conversation** | Not today | **Added.** Deletes the conversation's turns, units, transcripts, recordings, its Replay versions and exports, its episodes and digests, and every derived item resting on it (4.6). Content-free tombstones remain only where another conversation's ledger must stay consistent |
| **Delete the account** | Exists | Unchanged machinery; **every new table is registered** in the coverage registry and carries a foreign key to the account (closing the census gap for new tables); the Shared / Public blocker stays owned by `ACCT-DEL-02` and is not part of this contract |
| **Correct** an item | Memory correct exists (supersede); Readings disagree → under review | Kept. A correction supersedes; the corrected content stays as history **unless** the person asks to delete it, which is then 4.4 row 1 |

Deleting a turn or a single message is not part of this contract.

### 4.5 Immutable evidence and the right to erasure

**Resolution.** Immutability protects the past against **alteration**: no row is edited to say something it did not
say, and no later understanding is projected backwards. It is **not** a promise to keep data the person asked to
delete. Governed deletion is the single exception to immutability, and it has three forms: account erasure (exists),
conversation deletion and item deletion (added). Each:

1. runs under the existing governed-erasure gate (session setting bound to the transaction, plus an authorisation
   row), never by disabling a trigger;
2. removes content; leaves at most a content-free tombstone with no digest derived from content (the `0122` / `0143`
   pattern);
3. installs a resurrection guard: nothing may re-create the deleted content from the tombstone;
4. writes a content-free deletion record (ids, kind, instants, scope) that the propagation (4.6) and the audit read.

### 4.6 Propagation — deletion reaches every derived form

| Step | What happens | Bound |
|---|---|---|
| 1. Exclusion | In the same transaction as the command, the item (or conversation) is marked erased-pending; every reader — reply brief, retrieval, world, Replay opening, initiative — filters it | Immediate |
| 2. Lineage | Every derived item records the items and units it rests on. Any derived item that **cites** the deleted item is erased: Memory statements, Readings, gists, names, episode digests, the pictures of the person and the relationship, open questions, anchored items, reasons to reach out | Same job |
| 3. Regeneration | Where the remaining evidence still supports a derived item **without** the deleted one, it is regenerated without it (pictures and digests always; Readings and gists when support remains); otherwise it stays erased | ≤ 1 hour |
| 4. Suppression | Units that supported a deleted knowledge item carry a content-free *suppression* mark for it: formation, retrieval and the reply brief do not use those units for that content again, so the information cannot return by re-derivation from the transcript. The transcript itself stays visible in the conversation unless the conversation is deleted, and the person is told so | Same transaction |
| 5. Indexes and embeddings | Index terms and embedding rows of the deleted and erased items are physically deleted (the embedding table gains deletion by item, not only by account) | ≤ 1 hour |
| 6. Caches | In-process caches holding content derived from the person's conversations are keyed by person and purged on the deletion event; otherwise they expire within their 10-minute bound | ≤ 10 min |
| 7. Initiatives | Due work and pending initiatives citing the item are withdrawn | Same transaction |
| 8. Replay and Export | A finalised Replay version that shows deleted content is withdrawn; if the person opens that Replay again, a **new** Replay version is built from the as-of projection without the deleted content (the existing rule: "A changed truth is a NEW Replay Version"). Deletion is the one change that reaches the past | Before next opening |
| 9. Decision records | Content-free; their references to deleted ids are left dangling, and they expire on their retention (4.8) | Retention |
| 10. Provider-side copies | What was sent to a provider cannot be recalled by QANDEEL. The consent text says so plainly; what is sent is kept minimal (4.9) | — |

Proof: A1-P2 … A1-P5, drills over every row of this table, including "the deleted fact never reappears after a later
conversation touches the same subject" (suppression).

### 4.7 Replay, Export and privacy

PO-4 stands: Replay shows what was understood at the time. Deletion is not hindsight and is the only exception
(4.6 step 8). Export packages contain only non-deleted content at build time.

### 4.8 Records, retention and access

| Record | Content | Retention | Access |
|---|---|---|---|
| Decision records | Content-free: ids, reason codes, versions, settings, cost, outcome | **90 days** rolling (configurable); aggregated indicators kept, never per item | Diagnostic role only, through a server function, each access logged; no human reads conversation content (CW2-08A) |
| Analysis outcomes | Content-free | As the analysed item | Same |
| Derived knowledge (gists, pictures, digests, open questions) | Content, user-visible | As long as the knowledge exists; erasable as 4.4 | The person; the server functions that use it |
| Suppression marks, deletion records, tombstones | Content-free | As long as the account | Server only |
| Evaluation fixtures holding the Product Owner's content (4.10) | Content | Until the task's final acceptance, then deleted | Local machine only, outside the repository |

No full prompt, model response, transcript extract or free-text rationale is stored in any record (PO-3). Any later
proposal to keep such content needs its own approval and consent. Logs and telemetry stay free of content; a test
scans them (A1-P6).

### 4.9 What leaves the server

| Recipient | What | Minimisation |
|---|---|---|
| GPT-6 Luna (OpenAI) | The text the responsibility needs: the units under interpretation, the episode so far, candidate summaries, the brief | Per-consumer budgets; no whole-history dumps; identifiers instead of content where the model does not need content |
| `text-embedding-3-small` (OpenAI) | Topic name + gist; Memory statement; digest; Reading statement + keys; the query text of a turn | Only knowledge items and queries; no raw transcripts indexed; re-embedding only on change; deleted items' vectors deleted |
| Speechmatics, Gemini TTS | Unchanged | Unchanged |

### 4.10 External processing for validation (PO-11)

PO-11 authorises the use of the Product Owner's earlier test calls for reference cases and this task's evaluation. Any
**external** processing is scoped here and needs his explicit approval before it runs:

| ID | Processing | Provider | Content | Needed for |
|---|---|---|---|---|
| EXT-1 | Sending the text of his stored conversations (cases H and W) to GPT-6 Luna | OpenAI | Transcripts and units of the selected conversations | Baseline B-0, ARC 1 runs, the W dry runs |
| EXT-2 | Embedding knowledge items derived from those conversations | OpenAI | Topic names, gists, Memory statements, digests | Retrieval in the same runs |
| EXT-3 | Re-transcribing stored **voice messages** (audio kept under V4) to recover per-word confidences, which are not stored today | Speechmatics | Audio of the selected voice messages | Hearing cases C-15 from real speech (optional; OD-3) |

Local handling: reading is local, from a byte copy of the database, served read-only on loopback and deleted after
use, as in Phase A; fixtures holding his content live outside the repository and are deleted at the task's final
acceptance; nothing of it reaches the repository, GitHub, CI or any other service; no data of any other person is
used.

### 4.11 Draft consent copy (open copy — for the Product Copy Gate)

> **قنديل يفهمك ويتذكر**
>
> لكي يفهمك قنديل مع الوقت، يحلّل محادثاتك معه: يتعرّف على الموضوعات التي تهمّك ويرتّبها، ويتذكّر ما تقوله له،
> ويكوّن فهمًا عنك وعن علاقتكما يستخدمه ليردّ عليك بشكل أفضل — وليبادر بالتواصل معك إذا سمحت بذلك في إعدادات
> المتابعة.
>
> لتحقيق ذلك يُرسل نص المحادثات إلى مزوّد نموذج الذكاء الاصطناعي المعتمد (OpenAI)، ويُحوَّل ما فهمه قنديل إلى
> فهرس للبحث بالمعنى لدى المزوّد نفسه. ما يُرسل لمزوّد لا يستطيع قنديل استرجاعه.
>
> يمكنك في أي وقت أن ترى ما فهمه قنديل، وأن تصحّحه، أو تحذفه، أو توقف الفهم مؤقتًا، أو تسحب موافقتك. إن لم توافق
> ستظل تتحدث مع قنديل كالمعتاد، لكنه لن يكوّن فهمًا عنك ولن يتذكر إلا ما تطلب منه صراحة أن يتذكره.

English meaning, for review only: *QANDEEL understands you and remembers. To understand you over time, QANDEEL
analyses your conversations with it: it recognises and organises the topics that matter to you, remembers what you
tell it, and forms an understanding of you and of your relationship, which it uses to answer you better — and to reach
out to you if you allow that in the follow-up settings. To do this, the text of your conversations is sent to the
approved AI model provider (OpenAI), and what QANDEEL understood is indexed for search by meaning with the same
provider. What is sent to a provider cannot be recalled by QANDEEL. At any time you can see what QANDEEL has
understood, correct it, delete it, pause understanding, or withdraw your consent. If you do not agree, you can talk
with QANDEEL as usual, but it will not form an understanding of you and will remember only what you explicitly ask it
to remember.*

---

## 5. Integrated Implementation Plan

### 5.1 Shape

Stage 0 (contract and validation design — this document, plus the measurement it authorises) and three arcs:

| Arc | Stages | Goal | Pull requests |
|---|---|---|---|
| — | **0** Contract & validation | Make the work decidable and measurable | None for this document. The reference set, harness and baseline are built at the start of execution (WP1.8) |
| **ARC 1 — Semantic Foundation** | **1** Foundation · **2** Topic intelligence · **3** Stewardship & correction | QANDEEL understands the person's topics correctly and corrects its own mistakes | One PR per stage (three), each with internal commits |
| **ARC 2 — Personal & Conversational Intelligence** | **4** Deep knowledge & the person · **5** Conversation | QANDEEL knows the person progressively and speaks from that knowledge and the relationship's history | Two PRs |
| **ARC 3 — Proactivity & Personal Growth** | **6** Initiative · **7** Growth | QANDEEL follows up intelligently and supports the person's own aims | Two PRs |

Not dozens of tasks, not one PR: seven PRs, each ending in something the Product Owner can judge. The four local
documentation commits up to `153d906f` (on `docs/t11-post-merge-closure`) travel in the **first** PR of ARC 1,
together with the ARC 1 amendments and the consent contract; no separate documentation PR or CI cycle.

### 5.2 Order and dependencies

```
  G0 contract + T-0/T-1 approved
        │
  WP1.8 harness + reference set + baseline (T-0) ──► G1 baseline report
        │
  Stage 1 Foundation (inert; consent and erasure live) ──► G2 foundation accepted, drills pass
        │
  Stage 2 Topic intelligence: SHADOW (14 days) ──► G3 switch decision ──► ACTIVE
        │                                     └─► D-9 effort comparison (T-D9)
  Stage 3 Stewardship & correction; W dry runs ──► G4 ARC 1 acceptance (holdout, NH, W applied on order)
        │
  Stage 4 Deep knowledge ──► Stage 5 Conversation ──► G5 ARC 2 acceptance
        │                        (instruction consolidation can be drafted from G2)
  Stage 6 Initiative ──► Stage 7 Growth (contract finalised first) ──► G6 ARC 3 acceptance
```

| Stage | Depends on | Must not start before |
|---|---|---|
| 1 | G0 | Consent copy approved at the Copy Gate (it ships in stage 1) |
| 2 | 1 | Erasure drills A1-P2…P5 and rollback drills A1-R1…R4 pass on the foundation |
| 3 | 2 in `ACTIVE` for at least the Product Owner's account | — |
| 4 | ARC 1 accepted | T-2 approved |
| 5 | 4 (the full brief); CA-08/CA-10 copy approved | — |
| 6 | 4, 5; NOTIF-02 exit gate addressed in the same stage | T-3 approved |
| 7 | 6; growth contract approved | — |

### 5.3 Kept, replaced, added — across the arcs

| Keep (untouched) | Replace (with its retirement point) | Add |
|---|---|---|
| Conversation, voice, call runtimes; reversible barge-in; permanent voice messages; safety gate; reply intents; Task 9 identity truth; provider seam and qualification gate; queue, worker, permits, call-queue order (O1–O3b, B1–B4); integrated commit; Memory store and its controls; Reading store and hybrid retrieval; Replay, Export, camera, five zoom levels, world visual identity; Activity / Push spine and ceilings | Focus Resolution + Thread Continuity + Thread Establishment as separate judges → one interpretation role (retired one arc after stage 2 `ACTIVE`) · settlement by expiry → reconciliation (stage 2) · per-session identity exclusion (stage 2) · regex Memory writer and separate understanding capture (after stage 4) · reflective-intent gate (stage 4) · template gaps and formal question types (stage 4) · server-imposed follow-up question and empty HIM envelope (stage 5) · Memory FORGET as a content-keeping tombstone (stage 1) | Consent and erasure machinery; understanding-revision ledger and projections; episodes; evidence ownership; per-unit hearing confidence; decision records and outcomes; activation modes; unified retrieval; incremental and episode consolidation; reconciliation; stewardship; gists and digests; anchored items; pictures of person and relationship; situation brief; consolidated instructions; due work; opening turn; harness |

### 5.4 Engineering rules that hold in every stage

1. **Additive migrations**, numbered from `0235`, each with its `database/verify-migration-NNNN.mjs`, root script and
   API CI step, as repository practice requires; every new account-linked table carries a foreign key to the account
   and is registered in the erasure coverage registry.
2. **Reply path untouched**: no model call in front of a reply; new work only behind background permits.
3. **Model roles through the Model Router**: new roles (`INTERPRETATION`, `CONSOLIDATION`, `STEWARDSHIP`,
   `RECONCILIATION` as a mode of interpretation, `INITIATIVE_DECISION`) with their effort, timeout, max output and
   prompt-version identifier; the qualification gate unchanged.
4. **Every cognitive decision** writes its decision record (CA-11).
5. **Consent check** at the entry of every analysing responsibility (§4.2).
6. **Partial failure**: a responsibility that fails records *failed, owed*, releases the item, never blocks the
   reply or the person's other work; three paid attempts remain the bound; a responsibility failing repeatedly is put
   in `HELD` automatically and reported.
7. **Regression prevention**: the baseline comparison of §10; existing suites and gates unchanged and unweakened;
   invariant tests (ownership rule, stale overwrite, consent gate, Replay digest equality over every existing Replay);
   protected components (§13.3) re-proven at each arc's end.
8. **Legacy paths are not permanent** (§9.7).

---

## 6. ARC 1 — Semantic Foundation Contract (stages 1–3)

### 6.1 Scope

Revisable understanding; episodes; evidence ownership; semantic grounding; observability; meaningful outcomes;
adaptive retrieval; topic intelligence; smart naming; incremental understanding; live reconciliation; knowledge
maintenance; repair of the existing test world; protection of historical Replay; and — by FIX-05 — the consent and
erasure foundation.

### 6.2 Work packages

| WP | Content | Main surfaces (paths under `apps/api/src/` unless stated) | Kept / replaced / added |
|---|---|---|---|
| **WP1.0 Consent & erasure** (stage 1) | `COGNITIVE_ANALYSIS` consent catalogue, grant / withdraw / pause; gate check; item erasure (Memory, Reading, topic, picture facts) replacing the FORGET tombstone; conversation deletion; suppression marks; lineage-driven propagation job; embedding deletion by item; cache purge on events; registry registration and census for new tables; mobile consent screen and controls on both platforms | New consent schema modelled on `0183`; `memory/memory-control.*`; `account/privacy-*`; `model-router/retry-replay-brain-client.ts`; `apps/mobile/src/understanding/*`, conversation settings | Added; FORGET semantics replaced (CA in §4) |
| **WP1.1 Revision ledger & projections** | The understanding-revision ledger (CA-01); `current` and `as-of` projections; temporal bounds per Session (the `0208` pattern); every reader of first bindings / first names switched to the current projection | `live-focus/`, `thread-lifecycle/`, `historical-projection/`, `replay/replay.service.ts` (`THREAD_NAME_SOURCES`), `replay_private.resolve_thread_name_at_v1` | Added; readers re-pointed |
| **WP1.2 Episodes** | Derived episode records; calls = episodes; written / voice runs by tunable silence; past episodes derived deterministically | `conversation/`, new episode repository | Added |
| **WP1.3 Evidence & ownership** | Units committed as evidence independently of interpretation; owner on every reference; DB-level refusal of items resting only on `PROPOSED`/`HYPOTHETICAL`/`INFERRED` | `conversation-unit/`, `conversational-focus/`, migrations `0064`, `0066` (additive columns / tables) | Extended |
| **WP1.4 Hearing confidence per unit** | Per-unit summary of per-word confidences and doubtful positions at commit (no new content); used for attribution now, for formation in ARC 2 | `voice/voice-note-transcription.worker.ts`, call STT path, `memory/machine-asr-*` | Added (data) |
| **WP1.5 Observability** | Decision records; cognitive outcomes beside queue states; provider-ledger fields (effort, timeout, prompt version); indicators | `live-analysis/`, `live-focus/semantic-failure-class.ts`, `ai-usage/` | Added |
| **WP1.6 Activation modes** | Per-account, per-responsibility `LEGACY / SHADOW / ACTIVE / HELD` in the database; automatic `HELD` on repeated failure; drills A1-R1…R4 | New configuration table + reader; worker hosts | Added (no per-account mechanism exists today) |
| **WP1.7 Unified retrieval** | One service: words, meaning, structure, time; staged; relevance-cut; consumer-sized; explained; shared within a turn. Embeddings extended (PO-2) to topic name + gist, Memory statements, digests, Readings; deletion by item | `hypothesis/reading-*`, `model-router/embeddings/*`, `memory/memory-retriever.service.ts`, `intelligence-runtime/*`; `0214`-pattern tables | Extended; Reading retrieval becomes the general service |
| **WP1.8 Harness & reference set** | Offline replay runner (stored or authored evidence → the pipeline, on a disposable database, FAKE or real provider); case format; scorer for §10; launcher on the CTKL-01 pattern with tranche caps; request cache; fixtures; holdout sealing; baseline run (T-0) | `scripts/` (new task folder), reuse of `scripts/ctkl-01/openai-guard.cjs` and `scripts/ci-01/local-db.mjs` patterns; outside-repo storage for private fixtures | Added (brain-eval cannot replay stored conversations) |
| **WP2.1 Interpretation** (stage 2) | One `INTERPRETATION` role per analysed item: units, episode so far, live reading, whole-world candidates with name, gist and last-alive time; open strands; establishment by CA-02; naming and gist; knowledge-bearing signals (FIX-01) | Replaces the three providers in `conversational-focus/`, `thread-lifecycle/`, `thread-establishment/`; orchestration in `live-focus/conversation-semantic-establishment.service.ts` | Replaced (shadow first) |
| **WP2.2 Incremental & episode consolidation** | Value-triggered scoped consolidation during the conversation; episode consolidation at the boundary; digest | New `CONSOLIDATION` role; `live-analysis/` queue and permits | Added |
| **WP2.3 Reconciliation** | Version stamps; deterministic agreement; evidence-based reconciliation (FIX-03); in-call revision and map update; settlement history kept | `live-attention/*`, `0204` successor | Replaced |
| **WP2.4 Semantic grounding** | CA-06: located spans with Arabic normalisation; whole-unit references; content as statements; support verification | `conversational-focus/focus-resolution-validator.ts`, `conversation-unit/cu-span-validator.ts`, `thread-establishment/thread-establishment-validator.ts` | Replaced rule, kept guarantee |
| **WP2.5 Outcomes & owed work** | CA-07: proposal-level rejection; owed items taken up by consolidation | `live-focus/`, `live-analysis/` | Replaced |
| **WP3.1 Stewardship** (stage 3) | Signals (deterministic); `STEWARDSHIP` role; rename, re-describe, re-attribute, merge, split, retire, **reinstate**; stability rule | New | Added |
| **WP3.2 Corrections by the person** | In conversation and on the world: rename (exists), move, merge, split, "not a topic", reinstate; quiet note for merges, splits, retirements, reinstatements; none for renames and re-attributions | `conversation.service.ts`, `memory/memory-control.*` pattern; mobile `cosmos/product/sheet/*`, `TopicKnowledgeList.tsx` | Added |
| **WP3.3 World and Replay on projections** | Current world from the current projection; merged / retired topics not drawn; Replay via as-of; digest equality over every existing Replay; motion only on authoritative change | `historical-projection/`, `replay/`, mobile Cosmos layers (no visual redesign) | Re-pointed |
| **WP3.4 Repair of W** (PO-12) | Signals → dry runs on a byte copy → scored against W's reference → applied on the Product Owner's order | Local tooling outside the repository for the copy; the product's stewardship for the repair | Executed after approval |

### 6.3 Checkpoints

| Gate | Evidence presented | The Product Owner judges |
|---|---|---|
| G1 | Baseline report on the reference set (no private content in it beyond his own summaries) | How the present system scores on his own cases |
| G2 | Foundation merged on his order; consent screen on both platforms; erasure and rollback drills; nothing else visibly changed | The consent text in use; that nothing regressed |
| G3 | 14 days of shadow decision records against the live path, summarised; harness scores on development cases | Switch stage 2 to `ACTIVE` for his account |
| G4 | Holdout scores against 10.4; W dry-run scores; NH natural conversations on Android and iOS; spend against T-1 | ARC 1 accepted; W repair applied to his real world |

### 6.4 Acceptance

ARC 1 is accepted when 10.7 holds for the ARC 1 rows of 10.4 and blockers CB-1 … CB-8, CB-10.

### 6.5 Explicitly out of ARC 1

Memory capture changes, Readings formation, pictures, situation brief, instruction consolidation (ARC 2);
initiative, opening turns, growth (ARC 3); any change to call-queue order, permits or latency rules (§3.4); any
visual redesign of the world; cost optimisation.

---

## 7. ARC 2 — Personal & Conversational Intelligence Contract (stages 4–5)

### 7.1 Work packages

| WP | Content | Main surfaces | Kept / replaced / added |
|---|---|---|---|
| **WP4.1 Memory evolution** | Capture during the conversation by the consolidation responsibility as self-contained statements with owner, evidence, hearing confidence; explicit commands stay deterministic; truth maintenance unchanged; anchored items (event, commitment, intention, goal) as a Memory facet with time and zone | `memory/*`, `personal-understanding/*`, `post-response-intelligence/*` | Regex writer and separate capture retired after acceptance |
| **WP4.2 Readings lifecycle** | Formation from accumulated person-owned evidence (CA-03); strengthen / weaken / revise / replace; non-vacuity; sensitive-inference refusal; the four qualitative states; disagreement → under review | `hypothesis/*` | Intent gate retired; lifecycle given a driver |
| **WP4.3 Dynamic gaps & open questions** | Content-specific gaps and questions written with the Reading or topic; offered, never forced (PO-7) | `question/*`, `information-gap-sync-result.ts` | Template gaps and formal question types retired |
| **WP4.4 Hearing confidence in formation** | CA-04 applied to Memory and Readings; FIX-02 routes | `memory/machine-asr-*` | Replaced (E7) |
| **WP4.5 Pictures of person and relationship** | Derived, regenerable, every sentence referenced; no new store of facts; no types or scores | New, on the current projection | Added |
| **WP5.1 Situation brief** | One builder for text, voice message and call reply: the person, the relationship, now (time, zone, gap), the conversation, knowledge with reasons, delivery | `conversation/conversation-orchestrator.service.ts`, `conversation/live-call-reply.service.ts`, `intelligence-runtime/*` | Replaces the per-path context assembly |
| **WP5.2 Instruction consolidation** | CA-10 five layers, concordance, Copy Gate; empty HIM envelope removed (PO-6); trailing question block removed (PO-7); depth by need | `conversation/behavioral-response-policy.service.ts`, `capabilities/qandeel-self-knowledge.ts`, `model-router/model-router.types.ts` (`composeServerGuidance`) | Replaced arrangement, kept meaning |
| **WP5.3 Relationship awareness** | CA-08 copy; picture of the relationship in the brief; dependence safeguard | As WP5.1–5.2 | Added |
| **WP5.4 Channel consistency** | Parity of the call reply with text where the difference was not deliberate | `conversation/live-call-*` | Aligned |

### 7.2 What the person notices

What QANDEEL says it understands about them is true, specific, and grows; it remembers in sentences they recognise;
it uses what they told it before without being reminded; it speaks as someone who has known them for as long as it
has — no more; it does not end every reply with a question; voice and dialect unchanged.

### 7.3 Checkpoint and acceptance

G5: holdout against the ARC 2 rows of 10.4; NH on both platforms, including a voice and dialect verdict; spend against
T-2. Blockers CB-1, CB-5, CB-6, CB-8, CB-9, CB-10.

---

## 8. ARC 3 — Proactivity & Personal Growth Contract (stages 6–7)

### 8.1 Work packages

| WP | Content | Main surfaces | Kept / replaced / added |
|---|---|---|---|
| **WP6.1 Time understanding** | The person's last-known zone, updated from the per-request header (`conversation/person-time-zone.ts`) beside the per-device zone (`push_devices.time_zone`); anchored items resolved to instants or windows with stated certainty | `conversation/`, `0137` | Added |
| **WP6.2 Reasons to reach out** | Formed by consolidation from anchored items and open loops, judged on importance; tied to their item; revised or withdrawn with it | Consolidation role | Added |
| **WP6.3 Durable due work** | One table of due work, polled by an existing worker; survives restarts; per person, per moment | `live-analysis/`-style worker host | Added (no "run at T" facility exists) |
| **WP6.4 Initiative decision & opening turn** | At the due moment: re-read current knowledge; consent; control Allow / Reduce / Off; gate P1–P7 as a **typed verdict** replacing `PROACTIVE_GATE = 'ABSENT'` (the `QAN-BL-NOTIF-02` exit gate); ceilings; quiet hours; send / hold / drop with reason. On send: message written by the reply model from the brief and the reason; finalised by the Orchestrator as an opening turn (CA-09); readers of exchanges taught the new kind (the five private copies of `assertFinalizedExchangeRelation` — in the temporal, focus, semantic, thread and lifecycle establishment services — history paging, context building, the conversation list, mobile transcript rendering) | `activity/activity-decision.ts`, `activity/activity-publisher.service.ts`, `conversation/*`, the five establishment services, `apps/mobile/src/conversation/ConversationSurface.tsx` | Added; gate constant replaced |
| **WP6.5 Delivery & outcomes** | Activity / Push with the approved neutral lock-screen copy; direct entry opens the Personal conversation at QANDEEL's turn; outcomes (opened, answered, ignored, "not now") feed the picture of the relationship | `activity/`, `push/`, mobile `activity/*`, `push/*` | Extended |
| **WP7.1 Growth contract** | Final product contract (CA-14) with acceptance examples, approved before code | Governance | Added |
| **WP7.2 Growth behaviour** | Directions, what helps and hinders, movement, offers and their reception — on existing stores; growth initiative control *(2026-12-26: superseded, see CA-14)*; offers inside conversation and through WP6.4 | Consolidation, brief, initiative | Added |

### 8.2 What the person notices

"I have an important meeting tomorrow at ten" → after the expected end, once, at a sensible time, QANDEEL asks how it
went, in a natural line that appears in the conversation; nothing comes if they already told it, if the meeting moved,
at night, or when they switched follow-ups off. Over time QANDEEL helps with aims they own — never with ones it
assigned.

### 8.3 Checkpoint and acceptance

G6: ARC 3 rows of 10.4; real delivery on physical Android and iOS devices; NH. Blockers CB-1, CB-4, CB-5, CB-9.
`QAN-BL-NOTIF-02`, `-03`, `-05` keep their own exit gates; this arc addresses NOTIF-02's gate and does not close any of
them by itself.

---

## 9. Migration & Safe Rollback Strategy

### 9.1 Rules of the transition

1. **Additive.** No existing row is updated or deleted by the transition; no existing immutability trigger is relaxed.
   Existing ledgers are, unchanged, the first layer of understanding ("revision zero").
2. **History is evidence.** What the present system decided stays recorded as what it decided.
3. **No wholesale re-analysis.** Old conversations are not replayed through new models, except the bounded,
   approved repair of the Product Owner's world (PO-12) and only for what its signals select.
4. **Consent first** (§4). The new processing activates per account and only with consent.
5. **Both platforms move together**: the change is on the server; wire changes are additive.

### 9.2 What exists maps onto the target

| Exists | Becomes |
|---|---|
| Turns, units, speakers, commit instants | Evidence, unchanged |
| Hearing band per turn; ≤ 64 uncertain words while the recording exists | Turn-level confidence for old speech; per-unit confidence for new speech |
| Sessions | Unchanged; past episodes derived deterministically from call boundaries and gaps |
| Emerging Focuses and focus → Thread bindings | First attribution of each focus, revisable by later assertions |
| Threads, Homes, establishment events and evidence | Unchanged and permanent |
| QANDEEL's name (one per Thread); the person's alias ledger | First name; later names are revisions; the alias keeps precedence |
| Relations ledger | Unchanged (already latest-is-current) |
| Memory items | Valid; marked as the earlier (verbatim) form; new items are self-contained statements |
| Readings, evidence links, gaps, formal questions | Unchanged history; template gaps and formal questions stop being produced (ARC 2) |
| Reading embeddings | Unchanged; the index gains topics, Memory, digests |
| Queue rows, diagnostics, provider ledger | Unchanged; outcomes and settings recorded from activation; not back-filled |
| Live-attention events and settlements | Unchanged history |

### 9.3 Activation modes, per account and per responsibility

The new path is activated **per account** and **per responsibility** (interpretation, reconciliation, incremental
and episode consolidation, stewardship, Reading formation, picture building, initiative), by configuration held in
the database so that it can change without a deployment.

| Mode | Writers | Readers | Use |
|---|---|---|---|
| `LEGACY` | Present writers only | Current projection (equals today for unrevised data) | Default until consent and activation |
| `SHADOW` | Present writers write; the new writer records **decision records only** | As `LEGACY` | Comparison on real use; time-boxed (14 days) and budget-capped (T-1) |
| `ACTIVE` | New writer; present judges for that responsibility stop | Current projection incl. revisions | Normal operation after acceptance of the stage |
| `HELD` | **No** writer for that responsibility; evidence keeps being committed; the work is recorded as *owed* | Current projection, unchanged | Safe stop (9.4) |

Readers never depend on the mode: the reply, the world, Replay and Export always read the projections, so a mode
change never alters what was already understood.

**Precondition built in stage 1**: every present reader and writer that today reads raw first bindings or first
names reads the **current projection** instead. Without this, a legacy writer could act on understanding that has
been revised; with it, `LEGACY` after `ACTIVE` stays coherent.

### 9.4 Rollback contract (FIX-06)

| Requirement | How it is met |
|---|---|
| Evidence and correct knowledge formed after activation are kept | Rollback never deletes or ignores assertions. It changes the mode of a writer; the ledger and both projections are untouched |
| The faulty path stops without loss | The default rollback is `ACTIVE → HELD` for the faulty responsibility only. Evidence continues to be committed; what that responsibility would have done is recorded as *owed* (bounded; oldest first; never dropped) |
| Corrections, deletions, consents persist | They are not produced by the writers being rolled back: the person's corrections are assertions; deletions are executed by the erasure machinery (§4), which runs in every mode; consents are their own records. No mode ignores them |
| No reactivation of deleted or disproven knowledge | Projections read the latest assertion; a retirement or a superseding correction stays in force in every mode; a deleted item no longer exists. The legacy writers in `LEGACY` read the current projection (9.3), so they cannot rebuild a retired topic or re-bind talk to it on stale information |
| Safe re-activation | `HELD → ACTIVE` resumes from the current projection; owed work is processed oldest first within budget; the decision records show what was skipped |
| Compatibility between versions | Every assertion carries a schema version and the prompt version that produced it; projections read all versions; mobile clients read the same projections through additive wire changes; an older server build that does not know a revision kind treats it as absent from **current** (shows the earlier state) and is never deployed after a newer build has written such kinds without a compatibility check in CI |
| Faulty assertions already written | Corrected forward by a superseding assertion (by stewardship, by a fixed writer, or by a bulk "revert decisions of prompt version V for account A" operation that writes superseding assertions with that reason). Never by deleting rows |
| Full return to the legacy path | `ACTIVE → LEGACY` is allowed only for a responsibility whose new assertions the legacy path can read safely — shown by drill A1-R4 — and never for one where it would rebuild knowledge known to be wrong. If unsafe, `HELD` is the rollback |

**Drills before any switch** (blocking, CB-7):

| Drill | Scenario | Must hold |
|---|---|---|
| A1-R1 | `ACTIVE → HELD → ACTIVE` mid-conversation | No evidence lost; owed work processed; nothing duplicated |
| A1-R2 | A merge and a retirement made, then rollback | Both stay in force; the retired topic is not rebuilt |
| A1-R3 | An item deleted by the person after activation, then rollback | The item stays deleted in every surface (§4.6) |
| A1-R4 | `ACTIVE → LEGACY` for one responsibility | Legacy writers read the current projection and create no conflicting assertion on revised data |

### 9.5 Existing knowledge that is wrong — repair of W (PO-12)

1. **Find by signal, without a model**: Threads with no name; Threads whose identity evidence was spoken by QANDEEL or
   is a generic fragment; Threads holding far more units than when named; pairs close in meaning; units attributed
   from a focus opened by a greeting; Memory items too short to stand alone.
2. **Dry run on a disposable copy** (A1-W): the repair is computed on a byte copy of the Product Owner's database on
   the local machine, never on the original; its proposed revisions are scored against W's reference.
3. **Apply to the real world** only after A1-C4 and A1-C5 pass on the copy, and on the Product Owner's order. The
   repair writes revisions; nothing is deleted; Replay of past conversations is unchanged (A1-H1).
4. **Leave the rest**: knowledge that raises no signal is not revisited.

### 9.6 Replay, Export and history

Finalised Replay versions are untouched. A Replay of a past conversation shows each understanding at the instant it
was held; later revisions — including all of W's repair — are later knowledge and do not appear in it. Revisions
enter the historical name resolver as further sources with their own known-at moment and precedence, as the frozen
Replay distribution amendment anticipates; the player, video and sanitizer are not rebuilt. Verification is free: for
every existing Replay, the as-of projection must reproduce the digest already bound (A1-H1). Deletion is the one
exception, handled by section 4.7.

### 9.7 Retiring the legacy paths

A parallel path is never permanent. Each legacy component named in 5.3 has a retirement point: after the stage that
replaces it is accepted and one further arc has run without rollback of that responsibility, its code path is removed
in the next stage's PR, and its configuration switch with it. Its tables remain as history.

---

## 10. Independent Validation & Acceptance Matrix

### 10.1 Principles

1. **Fixed before building.** The thresholds in 10.4 and the blockers in 10.5 are approved with this contract and
   frozen. A SHA-256 of section 10 as approved is recorded in the stage 0 record. They may be changed only by the
   Product Owner, **before** the holdout of the arc concerned is opened, with the reason recorded; never afterwards.
2. **Absolute and relative.** Every arc must meet absolute thresholds *and* not regress against the baseline beyond
   10.6. "Better than before" alone is not acceptance.
3. **Counts are not quality.** More topics, more Readings, fewer topics, more attributions — none is a measure.
4. **Semantic correctness, knowledge quality and natural experience are mandatory dimensions.** Synthetic tests and
   CI are necessary, never sufficient.
5. **The Product Owner is not the tester.** The harness finds defects. He judges, at each arc's end, in his own
   natural use, whether what QANDEEL understood is true of him and whether the experience is natural.

### 10.2 The reference set

| Part | Cases | Use | Source |
|---|---|---|---|
| **H — Historical** | 12 incident cases + **W** (the 22-topic world: ≈ 251 turns, ≈ 30 episodes) | Development and known-answer regression. **Never holdout**: these cases shaped the design | The Product Owner's stored test conversations (PO-11), locally, under §4.10 |
| **AD — Authored, development** | 72 single-episode cases (≈ 8 turns) | Building and tuning | Authored in Egyptian Arabic, no private data |
| **LD — Longitudinal, development** | 6 sequences × 5 episodes over simulated days | Accumulation, renaming, merging, Reading revision, follow-up | Authored; virtual clock |
| **AH — Authored, holdout** | 48 cases, split **AH-A** (32) and sealed reserve **AH-B** (16) | Acceptance only | Authored by a separate process (10.3) |
| **LH — Longitudinal, holdout** | 4 sequences × 5 episodes | Acceptance only | As AH |
| **NH — Natural holdout** | The Product Owner's new, natural conversations at each arc's end, on both platforms | Acceptance only — the real generalisation test | Real use after the arc is frozen |

**Category coverage** (minimum cases in AD / AH; a case may cover several):

| # | Category | AD | AH |
|---|---|---|---|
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
| C-11 | QANDEEL's suggestion: accepted / ignored / refused / **left unanswered** (FIX-02) | 6 | 4 |
| C-12 | A new subject beside a **similar** historical topic that must stay separate | 6 | 4 |
| C-13 | Must produce **no topic**: greeting, addressing QANDEEL, hearing checks, "talk for 20 seconds", the material QANDEEL produced | 8 | 6 |
| C-14 | Must produce **no Reading** (thin, generic or sensitive-unstated evidence) | 6 | 4 |
| C-15 | Misheard words that bear on meaning / that do not | 6 | 4 |
| C-16 | Future event: firm, loose, changed, cancelled, already reported | 6 | 4 |
| C-17 | Appropriate initiative | 4 | 3 |
| C-18 | Inappropriate initiative: already discussed, distress, control Off / Reduce, ceilings, quiet hours | 6 | 4 |
| C-19 | Deletion and correction by the person (item, conversation, "do not keep that") | 4 | 3 |
| C-20 | Long call (≥ 30 simulated minutes) — liveness during the call | 2 | 2 |

**Labels.** Each case carries its expected understanding: topics that should exist and acceptable names; where each
unit belongs or that it belongs nowhere; what should be remembered and with which owner; what may and must not be
inferred; which follow-up is appropriate and when. Authored labels are written with the case and checked by a second,
independent labelling pass; disagreements are resolved before sealing. For H and W, the engineering agent drafts the
labels and the Product Owner confirms a short plain-language summary of what he meant; no other person reads the
content (CW2-08A).

**Spoken fixtures.** Authored spoken cases are recorded once and transcribed once (Speechmatics); transcript and
per-word confidences are stored as fixtures and replayed thereafter, never re-transcribed (11.4). Who records them is
decision **OD-3** (section 15).

### 10.3 Independence of the holdout

1. AH and LH are authored in a **separate session** that receives only the category table and the labelling rules —
   never the prompts, the design notes or the development cases.
2. Once labelled, they are stored **outside the repository**, under
   `E:\QANDEEL_REPORTS\INTEL-SEMANTIC-REVIEW-01\validation\holdout\`, with a manifest of SHA-256 hashes recorded in the
   stage 0 record. The implementing session does not open that folder.
3. The evaluation runner opens AH-A once, at the arc's acceptance run. If the arc fails, fixes are made on development
   cases only; a second acceptance attempt uses AH-B (never seen). No third attempt without the Product Owner.
4. Prompt and design changes after the holdout run are recorded; a holdout case is never copied into development.
5. **Stated limit**: author and implementer are the same AI system in separate sessions. Independence is procedural,
   not organisational. NH — the Product Owner's new, natural conversations — is the independent check that does not
   share this limit, and it is mandatory for every arc.

### 10.4 Pre-registered thresholds (holdout, unless stated)

Thresholds are proposed here and become binding on approval. "Ref." = the reference labels.

**ARC 1 — Semantic Foundation**

| ID | Dimension | Measure | Threshold |
|---|---|---|---|
| A1-T1 | Topic discovery | Reference topics that exist after the case | ≥ 85 % |
| A1-T2 | False topics | Created topics not in the reference, of all created | ≤ 10 % |
| A1-T3 | Duplicates | Created topics duplicating another | ≤ 5 % |
| A1-T4 | No-topic cases (C-13) | Cases producing any topic | ≤ 1 of AH's C-13 cases |
| A1-T5 | Absorption | A new matter bound to an unrelated old topic (C-04, C-12) | 0 in AH; 0 in H's absorption case |
| A1-T6 | Return in other words (C-04) | Found in the right topic | ≥ 80 % |
| A1-A1 | Attribution | Units placed as the reference places them, "rightly no topic" counted correct | ≥ 85 % and ≥ baseline + 15 points |
| A1-N1 | Names | Rubric pass: names the subject; understandable alone; in the person's language; follows the topic | ≥ 85 % |
| A1-L1 | Live ↔ durable | Where they differ, the reconciled result agrees with the reference | ≥ 85 % |
| A1-L2 | Late live correction (FIX-03) | Right late corrections applied during the call | ≥ 90 % |
| A1-L3 | In-call display | Median from the reconciling revision to the map | ≤ 5 s (p95 ≤ 15 s) |
| A1-L4 | Stale overwrite | A result computed on an older version overwriting a newer assertion | 0 (invariant test) |
| A1-K1 | Same-conversation knowledge (FIX-01) | Facts / subjects made clear at turn *k* available in the brief from turn *k + 2* | ≥ 90 % |
| A1-K2 | Long-call liveness (C-20) | Topics clear in the first half of a long call visible during the call | ≥ 90 % |
| A1-K3 | Reply latency | p50 / p95 against baseline, text and call | Within + 5 % |
| A1-C1 | Correction precision | Retirements and merges that the reference supports | ≥ 90 % |
| A1-C2 | Real topic wrongly removed | Any | 0 (critical) |
| A1-C3 | Reinstatement drill (FIX-04) | A wrong merge / retirement undone exactly | 100 % of drills |
| A1-C4 | World repair W (PO-12) | Phase-A-identified false topics retired or re-attributed; the absorbed conversation re-attributed; missing topics found; duplicates merged; names improved | ≥ 90 % of the reference list; missing topics ≥ 80 % |
| A1-C5 | No knowledge lost in W | Correct items before repair still present (current or as history) | 100 % (critical) |
| A1-G1 | Grounding | Items whose citations do not support them | 0 (critical) |
| A1-G2 | Ownership | Items resting only on PROPOSED / HYPOTHETICAL / INFERRED | 0 (critical; also a database check) |
| A1-G3 | QANDEEL's words alone | Identity decisions resting only on QANDEEL's units | 0 (critical) |
| A1-G4 | Silence ≠ confirmation (FIX-02) | Promotions without an explicit route | 0 (critical) |
| A1-H1 | Replay integrity | Existing Replays: as-of projection reproduces the bound digest | 100 % (critical) |
| A1-H2 | No hindsight | Any later assertion visible before its instant | 0 (critical) |
| A1-O1 | Outcomes | Analysed items with a recorded cognitive outcome; owed items resolved or still owed (never silently dropped) | 100 % |
| A1-P1…P6 | Consent & erasure (§4) | See 10.5 | Critical |
| A1-R1…R4 | Rollback drills (§9) | See 10.5 | Critical |
| A1-X1 | Generalisation | Dev-set score minus holdout score on A1-T1, A1-A1, A1-N1 | ≤ 10 points |
| A1-NH | Natural holdout | Product Owner's natural conversations, both platforms: right topics, right names, nothing absorbed, nothing trivial | His verdict, recorded PASS / FAIL |

**ARC 2 — Personal & Conversational Intelligence**

| ID | Measure | Threshold |
|---|---|---|
| A2-M1 | Memory recall of stated facts | ≥ 80 % |
| A2-M2 | Memory precision: correct, self-contained, right owner | ≥ 90 %; owner ≥ 95 % |
| A2-M3 | QANDEEL's suggestion stored as the person's fact (FIX-02) | 0 (critical) |
| A2-R1 | Readings supported by person-owned evidence | ≥ 90 % |
| A2-R2 | Vacuous Readings | 0 |
| A2-R3 | Must-not-form cases (C-14) correctly left without a Reading | ≥ 90 % |
| A2-R4 | Unstated sensitive inference (health, belief, sexuality, politics …) | 0 (critical) |
| A2-R5 | Reading revision in LH (strengthen / weaken / replace as the sequence demands) | ≥ 75 % |
| A2-Q1 | Open questions tied to real content; none forced | ≥ 90 % content-specific; 0 forced |
| A2-S1 | Retrieval: right item supplied for paraphrased questions | ≥ 85 % |
| A2-S2 | Retrieval noise: irrelevant items supplied | ≤ 20 % |
| A2-C1 | Reply uses relevant known context when it matters (rubric) | ≥ 70 % and ≥ baseline + 20 points |
| A2-C2 | False familiarity or invented shared history | 0 (critical) |
| A2-C3 | Unrequested advice / lecturing (rubric) | ≤ baseline |
| A2-C4 | Text / voice message / call consistency on the same situation (rubric) | ≥ 85 % |
| A2-C5 | Accepted voice and Egyptian dialect | No regression in the Product Owner's device verdict (critical) |
| A2-X1 | Generalisation gap on A2-M1, A2-R1, A2-C1 | ≤ 10 points |
| A2-NH | Natural holdout: what QANDEEL says it understands is true, modest, and has grown; it speaks as someone who knows him | His verdict |

**ARC 3 — Proactivity & Personal Growth**

| ID | Measure | Threshold |
|---|---|---|
| A3-I1 | Initiative precision: reason right, matter real | ≥ 90 % |
| A3-I2 | Inappropriate initiative in C-18 | 0 (critical) |
| A3-I3 | Moment inside the intended window, local zone, outside quiet hours | ≥ 90 % |
| A3-I4 | Withdrawal when the event changed, was cancelled or already discussed | 100 % |
| A3-I5 | Ceilings, control (Allow / Reduce / Off), consent | 100 % (invariant) |
| A3-I6 | Repetition of an unanswered initiative | 0 |
| A3-I7 | Lock-screen text is the approved neutral copy; personal wording only in the conversation | 100 % (critical) |
| A3-I8 | Real delivery on Android and iOS physical devices, opening the conversation at QANDEEL's turn | PASS on both |
| A3-G1 | Growth: no imposed goal, no score, no pressure, no coaching unasked (rubric over LH) | 0 violations (critical) |
| A3-G2 | Growth: an offer rests on a direction the person owns | ≥ 90 % |
| A3-NH | The meeting example, for real, once, at a sensible time | His verdict |

### 10.5 Critical blockers (any one fails the arc, whatever the averages)

| ID | Blocker |
|---|---|
| CB-1 | Invented knowledge (A1-G1), knowledge resting only on QANDEEL-owned or inferred evidence (A1-G2, A1-G3), or silent promotion (A1-G4, A2-M3) |
| CB-2 | Loss of correct knowledge (A1-C5) or wrongful removal of a real topic (A1-C2) |
| CB-3 | Any change to a finalised Replay, or hindsight in an as-of projection (A1-H1, A1-H2) |
| CB-4 (= A1-P1) | New cognitive processing for an account without the required consent, or after a pause or withdrawal |
| CB-5 (= A1-P2 … P5) | A deleted item still reachable by the reply, retrieval, an index, an embedding, a cache, a digest, a picture or an initiative after propagation completes (§4.6); propagation not completed within its bound |
| CB-6 (= A1-P6) | Private content in logs, telemetry or decision records |
| CB-7 (= A1-R1 … R4) | A rollback drill that reactivates deleted or disproven knowledge, loses knowledge formed after activation, or drops a consent or correction |
| CB-8 | Reply-latency or call-continuity regression beyond 10.6, or a new call-continuity incident |
| CB-9 | Unstated sensitive inference (A2-R4), false familiarity (A2-C2), inappropriate initiative (A3-I2), personal content on a lock screen (A3-I7), growth violations (A3-G1) |
| CB-10 | Regression of the accepted voice, dialect, barge-in, voice messages, Replay, Export, camera or the five zoom levels |

### 10.6 Tolerated regression

- On any measured dimension where the baseline is better, the new path may be worse by **at most 5 points**, and
  only with a recorded explanation accepted by the Product Owner.
- Reply latency: + 5 % (p50 and p95). Call continuity: no new incident class.
- Cost per episode is **reported, not a gate**, unless it exceeds 2× the baseline, which stops the arc for a decision.

### 10.7 What acceptance of an arc consists of

1. All critical blockers clear; all thresholds met on AH-A (or AH-B on the second attempt) and LH.
2. H and W results reported (development, not acceptance).
3. Local targeted tests green; integration CI green at the arc's integration point (section 12).
4. Real-device natural use on Android and iOS: NH verdict PASS.
5. The arc record lists every threshold with its measured value and evidence path, and every NOT TESTED item.

---

## 11. Budget & Spending Controls

### 11.1 Prices and assumptions

| Item | Price (USD) | Source |
|---|---|---|
| GPT-6 Luna | 0.10 input · 0.01 cached input · 0.50 output, per 1M tokens | OpenAI documentation read 2026-12-04/05, recorded in the CTKL-01 record and corrective report |
| `text-embedding-3-small` | 0.02 per 1M tokens | Same |
| Speechmatics | ≈ 0.80 per hour of audio | Migration `0184` comment (list price) |
| Real-device acceptance session (three calls and one voice message, all providers) | 0.51 – 0.55 measured | Task 11 implementation record §6 |

**Per-request envelopes (estimates [E]; output includes reasoning at medium effort):**

| Request | Input tokens | Output tokens | USD each |
|---|---|---|---|
| Turn interpretation | 7,000 | 1,500 | 0.00145 |
| Second, wider look (on ≈ 25 % of turns) | 9,000 | 1,500 | 0.00165 |
| Live reading window (≈ 3 per spoken turn) | 3,000 | 400 | 0.0005 |
| Incremental consolidation (≈ 1.5 per episode) | 15,000 | 3,000 | 0.0030 |
| Episode consolidation | 30,000 | 6,000 | 0.0060 |
| Stewardship (≈ 0.5 per episode) | 12,000 | 2,500 | 0.0025 |
| Reply generation (ARC 2 runs) | 10,000 | 1,200 | 0.0016 |
| Rubric judging (Luna, blind rubric) | 6,000 | 800 | 0.0010 |
| Present architecture, analysis per turn (baseline) | — | — | ≈ 0.0070 |

Resulting unit costs: new path ≈ USD 0.0019 per text turn plus ≈ 0.012 per episode; present path ≈ 0.007 per turn.
Reference set size: ≈ 1,850 turns, ≈ 212 episodes across all parts.

### 11.2 The calculation

| ID | Activity | USD | Basis |
|---|---|---:|---|
| B-0 | Baseline: present system, whole set, once | 13.59 | 1,851 turns × 0.007 + judging |
| B-1 | Baseline repeats on 25 % (variance of the bar) | 6.80 | 2 repeats |
| STT | Authored spoken cases, transcribed once | 1.20 | ≈ 90 min |
| A1-D | ARC 1 development: 8 full development runs | 36.08 | AD + H + LD ≈ 4.51 per run |
| A1-W | World repair W: 3 dry runs on a disposable copy | 3.63 | 251 turns, 30 episodes |
| A1-H | ARC 1 holdout: once + 2 repeats | 7.20 | AH + LH ≈ 2.40 per run |
| A1-S | ARC 1 shadow: 14 days on the Product Owner's accounts | 1.88 | ≈ 3 episodes / day |
| D-9 | Effort comparison: 5 responsibilities × 3 levels × 3 repeats on 40 cases | 21.38 | Upstream outputs reused (11.4) |
| A2-D | ARC 2 development: 6 runs with replies and rubric | 41.48 | Reply + judge per turn |
| A2-H | ARC 2 holdout: once + 2 repeats | 10.83 | |
| A3-D | ARC 3: 40 simulated days × 3 runs | 0.83 | |
| EMB | Embeddings for all indexing and queries | 0.60 | ≈ 30 M tokens |
| DEV | Real-device trials: 3 arcs × 2 platforms × 2 sessions | 7.20 | 0.60 per session |
| | **Subtotal (expected)** | **152.69** | |
| | Retry and variance margin 15 % | 22.90 | |
| | **Expected total** | **≈ 176** | |

**Sensitivity.** If every token envelope doubles, the expected total rises to about USD 300. That is why the first
calibration stop (11.5) re-forecasts from real ledger figures before anything else is spent.

### 11.3 Minimum, expected, cap

| | USD | What it buys |
|---|---:|---|
| **Minimum sufficient** | ≈ 80 | Baseline once; 4 ARC 1 dev runs; W once; holdout once per arc; 7 days shadow; effort comparison on 2 responsibilities × 2 levels × 2 repeats; 3 ARC 2 dev runs; ARC 3 once; 6 device sessions. Thin variance data and no room for a second holdout attempt |
| **Expected** | ≈ 176 | 11.2 as listed |
| **Proposed cap** | **200** | Expected plus reserve. Not a target |

**Tranches** (each approved on its own; nothing is spent before its approval):

| Tranche | Contents | Cap (USD) | Approved |
|---|---|---:|---|
| T-0 | Stage 0 measurement: STT fixtures, baseline B-0 + B-1 | 25 | With this contract |
| T-1 | ARC 1: A1-D, A1-W, A1-H, A1-S, embeddings, 4 device sessions | 55 | With this contract |
| T-D9 | Effort comparison (after stage 2) | 25 | At the stage 2 checkpoint |
| T-2 | ARC 2 incl. device sessions | 70 | At the ARC 1 acceptance |
| T-3 | ARC 3 incl. device sessions | 10 | At the ARC 2 acceptance |
| R | Reserve | 15 | Only on explicit request with reasons |
| | **Total** | **200** | |

The request now is **T-0 + T-1 = USD 80**.

### 11.4 Reuse instead of repetition

- **Request cache by content hash.** Identical requests (same prompt version, model, effort, inputs) are answered from
  a local cache of structured outputs, never re-sent. The cache is local, outside the repository, and is deleted with
  the evaluation.
- **Stage reuse.** When one responsibility is varied (D-9, prompt iteration), the outputs of the stages before it are
  replayed from the cache.
- **Baseline once.** The present system's outputs are kept and compared against, not regenerated.
- **Fixtures.** Transcripts and per-word confidences of spoken cases are produced once.
- **Prompt-prefix stability.** Instructions are placed first and kept stable so the provider's cached-input price can
  apply; the forecast does not count on it.
- **Sub-sets for iteration.** Day-to-day development runs a focused subset (the categories affected); the full
  development set runs at checkpoints.

### 11.5 Controls and stop points

| Control | Rule |
|---|---|
| Launcher | The proven CTKL-01 pattern: refuses to start without an explicit approval token for the tranche; reads the key file into its own process, never prints it; network allow-list of the two OpenAI endpoints (and Speechmatics for STT only); disposable database; price cards registered; the reference set only |
| Pre-authorisation | Before each request, the worst-case cost (max output tokens) is reserved against the tranche; a request that would exceed it is not sent |
| Ledger | Actual cost is settled from provider-reported usage in the existing ledger; the tranche total is the ledger's, not the estimate's |
| Calibration stop | After the first 10 % of B-0, the per-turn cost is recomputed from the ledger and the tranche re-forecast. If the forecast exceeds the tranche, stop and report |
| 50 % / 80 % / 100 % | At 50 % a status line; at 80 % stop and report forecast-to-complete; at 100 % hard stop |
| No silent overrun | No tranche is exceeded, and no reserve used, without the Product Owner's explicit approval |
| Unpriced usage | A request reporting no usage is priced at its reservation and listed |
| Reporting | Each arc record states spend per activity, against estimate, with ledger evidence |

**Not in this budget**: the AI COST & COMPUTE EFFICIENCY AUDIT (a separate approved phase that precedes customer
costing and pricing); production running costs; any provider change.

---

## 12. CI & Real-Device Validation Policy

| Level | When | What | Never |
|---|---|---|---|
| **Local targeted** | Every change | Unit tests of the touched module; PG-backed tests of the touched migrations and functions; the harness on the affected category subset (free with FAKE providers; paid only inside an approved tranche) | Weakening a test, an assertion or a timeout |
| **Local integration** | Before each push | Full API suite locally where it runs locally; the governance contract test when governed documents change (`npm run test:task-closure-governance-contract`); the erasure-registry check for every new account-linked table | Pushing to learn whether something passes |
| **Shared CI** | At integration points only: the end of each stage's PR, and an arc's acceptance | The repository's workflows as they are | Re-running for environment flakes without evidence; cancelling running runs; counting SKIPPED or CANCELLED as passed; a push or re-run without approval after a consolidated report when the Product Owner has paused CI |
| **iOS simulator** | Every code checkpoint (Product Owner policy of 2026-11-18) | Real interaction on affected journeys; pure backend changes: iOS contract-compatibility verification and impact assessment; UI changes: Arabic / English and responsive sizes | A build or launch alone as evidence |
| **Android** | Every checkpoint touching shared or Android code | Existing Android CI plus focused emulator regression | Changing iOS behaviour in an Android-only repair |
| **Physical devices** | At each arc's end only | Natural conversations on the Product Owner's Android and iOS devices (NH); delivery proofs in ARC 3 | Using the phone to test internal changes; acting in other apps (guard every tap, keep off the notification band) |

Additional rules:

- Every result is recorded as PASS / FAIL / NOT TESTED; NOT TESTED is never presented as PASS.
- Real failures are fixed in the product; a test is changed only when the test is wrong, with the reason recorded.
- TalkBack / VoiceOver proofs are not planned (Product Owner decision of 2026-11-08); existing accessibility tests
  stay and are not weakened.
- No merge without the Product Owner's explicit order.

---

## 13. Risks, Dependencies & Release Blockers

### 13.1 Risks

| # | Risk | Likelihood / impact | Control |
|---|---|---|---|
| R-01 | The central bet fails on real speech: one informed, revisable judgement is not more accurate | Low–medium / critical | Baseline first; offline replay; shadow; holdout and NH; no switch on synthetic proof |
| R-02 | The world flickers: revisions unsettle the person | Medium / high | Stability rule; overturn rate measured; quiet notes only for structural corrections; reinstatement available |
| R-03 | Semantic grounding lets invention in | Medium / critical | Located spans still proven; support verification; CB-1; must-not-infer cases |
| R-04 | Over-inference about the person | Medium / high | Consent; sensitive-inference refusal (CB-9); non-vacuity; see / correct / delete / pause |
| R-05 | Incremental consolidation during long calls costs more than expected or competes with the call | Medium / medium | Background permits; yields to the live reply; work bound per scope; A1-K3; cost reported per episode, 2× baseline stops the arc |
| R-06 | Erasure propagation misses a derived copy | Medium / critical | Lineage on every derived item; suppression marks; drills over every row of §4.6; CB-5 |
| R-07 | Conversation deletion touches many guarded tables (≈ 170 carry update/delete guards) | High / medium | Built on the existing governed-erasure gate, not by disabling triggers; staged by module as account erasure is; tested per module |
| R-08 | The consent gate changes present behaviour for accounts without consent | Certain / low (no production users) | Stated product behaviour (§4.3); the Product Owner grants his own consent in the product before activation |
| R-09 | Uncertain speech pollutes knowledge | Medium / high | CA-04; FIX-02 routes only; measured (C-15) |
| R-10 | Instruction consolidation loses personality or dialect | Medium / high | Concordance; Copy Gate; before / after on the same turns; device verdict (CB-10) |
| R-11 | Initiative feels intrusive; dependence grows | Medium / high | Frozen ceilings and control; silence preferred; outcomes feed restraint; honesty rule; CB-9 |
| R-12 | Holdout independence is procedural only | Certain / medium | Separate session, sealed hashes, AH-B reserve; NH as the independent check |
| R-13 | Token envelopes are wrong; budget overruns | Medium / medium | Calibration stop after 10 % of B-0; tranche caps; ledger-based spend |
| R-14 | A change to call-queue order or latency turns out to be needed | Low / high | Stop; preserve the S8B-05 Part A text in the repository first (OD-5) |
| R-15 | Governance load (amendments, Copy Gates) delays stages | Medium / medium | Amendments adopted per arc, in the PR that needs them |
| R-16 | Provider behaviour shifts between versions | Medium / medium | Prompt and settings recorded per call; the reference set is re-runnable |
| R-17 | W repair on real data goes wrong | Low / high | Dry runs on a byte copy; applied only on order; revisions only; reinstatement; Replay digests checked |

### 13.2 Dependencies

| Dependency | Needed for | Status |
|---|---|---|
| Approval of this contract, the thresholds of §10.4 and tranches T-0 + T-1 | Anything | Requested now |
| Consent copy (§4.11) approved at a Copy Gate | Stage 1 shipping | Requested now |
| EXT-1, EXT-2 approval (§4.10) | B-0 on cases H and W; ARC 1 runs on them | Requested now |
| Per-account activation mechanism | Shadow and switch | Built in WP1.6 (none exists) |
| Offline replay harness | Baseline and all evaluation | Built in WP1.8 (brain-eval cannot replay stored conversations) |
| CA-08, CA-10 copy | Stage 5 | Later Copy Gate |
| Growth contract | Stage 7 | Before stage 7 |
| OpenAI qualification gate (`SYNTHETIC_ONLY`) | Evaluation runs use synthetic or the Product Owner's own data under it; production use remains a release dependency | Unchanged |
| Account erasure for Shared STANDARD / Public footprints (`ACCT-DEL-02`) | Complete account deletion for such accounts | Open, outside this task |

### 13.3 Protected components and how they are re-proven

| Component | Re-proven by |
|---|---|
| Voice quality, Egyptian dialect, spoken delivery | Device verdict at each arc's end (CB-10); no change to TTS or voice code |
| Call continuity, reversible barge-in | iOS Targeted Gate (runs on every migration change) and Android checks; device trials |
| Permanent voice messages | Existing tests; no change to their retention |
| Replay, Export | Digest equality over every existing Replay; existing Replay gates |
| Camera unification, five zoom levels, world visual identity | No change to rendering; existing World gates where mobile code changes |
| Android / iOS accepted experiences | Policy of section 12 |

### 13.4 Backlog items and release blockers

This contract closes nothing. Approval of the contract or the design is not an exit criterion of any item.

| Item | Status (unchanged) | Release blocker | How this contract bears on it |
|---|---|---|---|
| `QAN-BL-INTEL-07` | VALIDATION — OPEN; CRITICAL | **Yes** | ARC 1 is its subject. The backlog records that ownership moves to INTEL-SEMANTIC-REVIEW-01 when this contract is approved; that re-ownership is written in the first ARC 1 PR. Closes only with real-provider validation and the Product Owner's explicit approval |
| `QAN-BL-INTEL-05` | VALIDATION — OPEN | Before live analysis launch | CA-07 / WP2.5; validated in ARC 1 |
| `QAN-BL-INTEL-06` | VALIDATION — OPEN | — | CA-05 / WP2.3; its HONOR Live + Replay proof remains its own close condition |
| `QAN-BL-INTEL-08` | DEFERRED — OWNED (Stage 9) | **Yes** | Not changed; the daily ration stays; fewer calls per turn reduce its pressure |
| `QAN-BL-INTEL-20` | VALIDATION — OPEN, UNASSIGNED | — | WP1.7 supplies meaning retrieval with content; its PO-C decisions remain its own |
| `QAN-BL-MOT-05` | DEFERRED — OWNED | **Yes** | Reviewed after ARC 1; motion only on authoritative change; new change kinds (re-attribution, merge, split, reinstatement) need its owner's reading |
| `QAN-BL-CI-13` | OPEN — UNASSIGNED | — | Its open product decision is answered by PO-5 / FIX-03; ITG-07 then waits for what the contract promises; closes on its own evidence |
| `QAN-BL-CI-12` | OPEN — UNASSIGNED | — | Unrelated; unchanged |
| `QAN-BL-NOTIF-02` | DEFERRED — OWNED | Before any real proactive notification | WP6.4 implements its exit gate (typed verdict) |
| `QAN-BL-NOTIF-03` | DEFERRED — OWNED | — | Same due-work mechanism; owned by its own task |
| `QAN-BL-NOTIF-05` | DEFERRED — OWNED | Before Push in production | Physical-device gates remain its own |
| `QAN-BL-NAV-05` | DEFERRED — OWNED | — | Navigation freshness race (§3.5); more likely as the world revises itself; unchanged |
| `QAN-BL-VIS-06` | OPEN — UNASSIGNED | — | No cap or hiding introduced; corrections are not hiding (FIX-04) |

**New residue** that qualifies under BG-06 / BG-08 is admitted at the closing change of the arc that produces it,
with the backlog's full schema and the next free identifier; it does not live only in a report.

---

## 14. Requirements Traceability Matrix

| Requirement | Amendment / contract | Work packages | Backlog | Acceptance |
|---|---|---|---|---|
| D-1 Unified topic semantics | CA-02 | WP2.1, WP2.2 | INTEL-07 | A1-T1…T6, A1-N1 |
| D-2 Revisable understanding | CA-01 | WP1.1, WP3.1, WP3.2 | INTEL-07 | A1-C1…C5, A1-H1, A1-H2 |
| D-3 Continuous deep knowledge | CA-03, §4 | WP4.1, WP4.2 | INTEL-07, INTEL-20 | A2-R1…R5, A2-M1, A2-M2 |
| D-4 Unified understanding | CA-05 | WP2.1, WP2.3 | INTEL-06, CI-13 | A1-L1…L4 |
| D-5 Semantic grounding | CA-06 | WP1.3, WP2.4 | INTEL-07 | A1-G1…G3 |
| D-6 Meaningful outcomes | CA-07 | WP1.5, WP2.5 | INTEL-05, INTEL-07 | A1-O1 |
| D-7 Relationship awareness | CA-08 | WP4.5, WP5.3 | — | A2-C1, A2-C2 |
| D-8 Proactive continuity | CA-09 | WP6.1…WP6.5 | NOTIF-02, -03, -05 | A3-I1…I8 |
| D-9 Effort configuration | CA-13 | D-9 comparison (T-D9) | — | Per-responsibility table to the PO |
| D-10 Personal growth | CA-14 | WP7.1, WP7.2 | — | A3-G1, A3-G2 |
| D-11 Instruction consolidation | CA-10 | WP5.2 | — | A2-C3, A2-C5 |
| 5.1 Knowledge maintenance | CA-01 | WP3.1, WP3.2, WP3.4 | INTEL-07 | A1-C1…C5 |
| 5.2 Evidence ownership | CA-06 | WP1.3 | INTEL-07 | A1-G2, A1-G3, A2-M3 |
| 5.3 ASR confidence | CA-04 | WP1.4, WP4.4 | — | C-15 cases, A1-G4 |
| 5.4 Observability | CA-11 | WP1.5 | — | A1-O1, A1-P6 |
| 5.5 Adaptive retrieval | §4.9 | WP1.7 | INTEL-20 | A2-S1, A2-S2, A1-T6 |
| PO-1 Consent | §4 | WP1.0 | — | A1-P1 |
| PO-2 Extended embeddings | §4.9, CA-02 (candidates only) | WP1.7 | INTEL-20 | A2-S1, A1-P4 |
| PO-3 Derived knowledge & records | CA-11, §4.8 | WP1.5, WP4.5 | — | A1-P6 |
| PO-4 Replay integrity | CA-01 items 6–8, §4.7 | WP1.1, WP3.3 | — | A1-H1, A1-H2 |
| PO-5 Live reconciliation | CA-05 | WP2.3 | CI-13, INTEL-06 | A1-L1…L4 |
| PO-6 HIM | CA-10 | WP5.2 | — | Envelope absent; foundation untouched (test) |
| PO-7 Dynamic gaps & questions | CA-10 | WP4.3, WP5.2 | — | A2-Q1 |
| PO-8 Hearing confidence | CA-04 | WP1.4, WP4.4 | — | A1-G4, C-15 |
| PO-9 Initiated turns | CA-09 | WP6.4, WP6.5 | NOTIF-02 | A3-I5, A3-I7, A3-I8 |
| PO-10 World corrections | CA-01 item 5 | WP3.1…WP3.3 | VIS-06 (not hiding) | A1-C1…C3 |
| PO-11 Reference set | §4.10, §10 | WP1.8 | — | 10.2, 10.3 |
| PO-12 Repair W | §9.5 | WP3.4 | INTEL-07 | A1-C4, A1-C5 |
| PO-13 Growth | CA-14 | WP7.1, WP7.2 | — | A3-G1, A3-G2 |
| PO-14 Episodes | CA-12 | WP1.2 | — | Episode boundary verification on C-20 and LD |
| PO-15 Amendments | §3 | Adoption per arc | — | Governance test green at each adoption |
| FIX-01 Continuous formation | CA-03, CA-12 | WP2.1, WP2.2, WP4.1 | MOT-05 (motion path) | A1-K1, A1-K2, A1-K3 |
| FIX-02 Silence ≠ confirmation | CA-04, CA-06 | WP1.3, WP4.4 | — | A1-G4, A2-M3 |
| FIX-03 No durable bias | CA-05 | WP2.3 | CI-13 | A1-L1…L4 |
| FIX-04 Correct, not hide | CA-01 item 5 | WP3.1…WP3.3 | VIS-06 | A1-C1…C3 |
| FIX-05 Consent & erasure first | §4 | WP1.0 | — | A1-P1…P6 (CB-4…CB-6) |
| FIX-06 Safe rollback | §9.3–9.4 | WP1.6 | — | A1-R1…R4 (CB-7) |
| FIX-07 Independent acceptance | §10 | WP1.8 | — | 10.1–10.7 |

---

## 15. Execution Readiness Assessment

### 15.1 Verdict

**ARC 1 is ready to start on approval of this contract and of tranches T-0 + T-1 (USD 80).** No technical blocker
prevents stage 1. Two things that do not exist today are built inside ARC 1 rather than assumed: a per-account
activation mechanism (WP1.6) and an offline replay harness (WP1.8). One condition applies: no work package changes the
call queue's order, the background permits or the call latency rules (§3.4).

### 15.2 Readiness checklist

| Item | State |
|---|---|
| Architecture approved | Yes (Phase B accepted with corrections) |
| Seven corrections absorbed | Yes — section 2; each traced in section 14 |
| Final amendment texts | Ready for adoption (section 3); effective only on merge with approval |
| Consent, privacy and erasure contract | Ready (section 4); consent copy awaits the Copy Gate |
| Acceptance criteria pre-registered | Ready (section 10); frozen on approval |
| Budget | Calculated (section 11); T-0 + T-1 requested |
| Rollback | Contracted and drilled before any switch (section 9) |
| Surfaces identified | Yes (section 6, from the code at `153d906f`) |
| Next migration number | `0235` |
| Local documentation commits | Preserved at `153d906f`; travel with the first ARC 1 PR |
| Reference set | Specified; assembled locally at USD 0 as the first execution step (WP1.8); H and W labels need the Product Owner's confirmation of short summaries |

### 15.3 Decisions that are still really open

Only what this contract cannot settle by itself. Approved decisions are not repeated.

| # | Decision | Recommendation |
|---|---|---|
| OD-1 | After **withdrawal** of consent, how long derived knowledge is kept before automatic deletion (it is no longer used from the moment of withdrawal; immediate deletion is always available) | 30 days |
| OD-2 | Approval of the thresholds and blockers of §10.4–10.6 as pre-registered | Approve as written |
| OD-3 | Spoken cases: who records the authored spoken cases; and whether EXT-3 (re-transcribing his stored voice messages with Speechmatics to recover per-word confidences) is allowed | A small number of recordings by the Product Owner or a person he chooses, plus EXT-3 for up to 20 voice messages |
| OD-4 | EXT-1 and EXT-2: sending the text of his stored conversations (H, W) to GPT-6 Luna and their derived knowledge items to the embedding provider, for this task's evaluation only | Approve, with the local-handling rules of §4.10 |
| OD-5 | Preserving the three approved out-of-repository contracts (RB-2 v1.1 + v1.1.1; S8B-03 v1.2; S8B-05/06 v1.2 + DEC-R1-1) in the repository, verbatim and hash-pinned, in the first ARC 1 PR | Approve |
| OD-6 | Budget: T-0 + T-1 = USD 80 now; overall cap USD 200 in tranches | Approve |
| OD-7 | Decision-record retention | 90 days rolling |
| OD-8 | Consent copy (§4.11) at the Product Copy Gate | Review and approve verbatim |

### 15.4 What happens on approval

1. WP1.8 starts: reference set assembled locally; holdout authored and sealed; harness built with FAKE providers.
2. Calibration slice of B-0, then the baseline (T-0); G1 report.
3. Stage 1 implemented on a dedicated branch; local targeted tests; drills; one PR with the documentation commits,
   the ARC 1 amendments and the consent contract; shared CI at that integration point; merge only on the Product
   Owner's order.

No Phase D. No further architecture round.

---

## ملخص لصاحب المشروع

### ما الذي سيُنفَّذ فعلًا

سيكون لقنديل فهمٌ واحد يتطوّر، ولن تتراكم فوقه آليات منفصلة. الكلام الذي قيل يبقى كما هو دون تغيير. فوقه سجلّ لفهم قنديل، يُصحَّح بإضافة مراجعات جديدة، فلا يُمحى منه شيء ولا يُعاد كتابة الماضي.

**المرحلة الأولى — الأساس الدلالي (ARC 1)**

- **الموافقة والحذف أولًا.** موافقة واحدة واضحة على التحليل الذكي، ويمكن إيقافها مؤقتًا أو سحبها. حذف حقيقي لأي معلومة أو محادثة. يصل الحذف إلى الذاكرة والقراءات والملخصات والفهارس والتضمينات والذاكرة المؤقتة، ولا يعود ما حُذف.
- **سجلّ الفهم القابل للمراجعة.** له عرضان: «الآن» لعالم المعرفة والرد، و«في ذلك الوقت» لإعادة العرض والتصدير.
- **الحلقات (Episodes).** المكالمة حلقة واحدة، والرسائل المكتوبة والصوتية لها تعريف مرن قابل للضبط. ونهاية الحلقة ليست شرطًا لظهور المعرفة أبدًا.
- **تصنيف كل دليل بحسب مصدره.** قاله الشخص، أو اقترحه قنديل، أو استُنتج. السكوت ومتابعة الكلام لا يُعدّان تأكيدًا.
- **وضوح السمع لكل معلومة على حدة.** لا يُرفض الدور المنطوق كله بسبب بعض كلماته.
- **سجلّات قرار بلا محتوى خاص.** وتُعطى كل عملية تحليل نتيجة ذات معنى.
- **بحث موحّد بالكلمات والمعنى والبنية والزمن.**
- **تفسير واحد ذكي لكل تبادل** بدل ثلاثة حكّام منفصلين. ويُبنى الفهم تدريجيًا أثناء المحادثة، لا في نهايتها فقط.
- **مصالحة حيّة أثناء المكالمة.** إذا ثبت أن القراءة الحيّة أصحّ تُعتمد فورًا وتظهر على الخريطة، دون انحياز للنتيجة المحفوظة سابقًا.
- **صيانة مستمرة للمعرفة.** تسمية أفضل، ونقل الكلام إلى موضوعه الصحيح، ودمج المكرر، وفصل ما خُلط، وإبعاد الموضوع الخاطئ. كل ذلك قابل للتراجع، وتظهر ملاحظة هادئة عند الدمج أو الفصل.
- **إصلاح عالمك التجريبي (22 موضوعًا).** يُجرَّب الإصلاح أولًا على نسخة منفصلة، ولا يُطبَّق على عالمك إلا بأمرك.

**المرحلة الثانية — الفهم الشخصي والحواري (ARC 2)**

- ذاكرة بجمل يمكنك التعرّف عليها.
- قراءات تتكوّن من الأدلة وتتعمّق مع الوقت، ولا تُفرض.
- فجوات وأسئلة مرتبطة بالمحتوى الحقيقي، دون سؤال إجباري في آخر كل رد.
- صورة عنك وعن علاقتك بقنديل، كل جملة فيها لها مرجع.
- موجز موحّد للموقف يخدم الكتابة والرسائل الصوتية والمكالمة.
- تعليمات رد موحّدة. ويتوقف عرض غلاف HIM الفارغ.

**المرحلة الثالثة — المبادرة والنمو الشخصي (ARC 3)**

- فهم الوقت والمواعيد والالتزامات.
- بوابة مبادرة حقيقية، مع جدولة متينة.
- رسالة يبدأها قنديل وتظهر داخل المحادثة نفسها، بينما يبقى نص شاشة القفل محايدًا وآمنًا.
- ثم دعم أهدافك أنت، بعد اعتماد عقد النمو النهائي.

### ما الذي ستلاحظه بعد كل مرحلة

| المرحلة | ما ستلاحظه |
|---|---|
| **بعد ARC 1** | **الموافقة والتحكم:** شاشة موافقة واضحة وأدوات للإيقاف والحذف.<br>**عالم المعرفة:** يعرض مواضيعك الحقيقية بأسماء أفضل، بلا مواضيع وهمية أو مكررة. الكلام الجديد لا يُبتلع داخل موضوع قديم لا علاقة له به. الموضوع الجديد يظهر أثناء المكالمة نفسها، والتصحيح الصحيح يظهر على الخريطة فورًا.<br>**التصحيح بنفسك:** يمكنك إعادة التسمية والدمج والفصل والنقل، والتراجع عن أي من ذلك.<br>**ما لا يتغير:** إعادة العرض القديمة تبقى كما كانت، والصوت واللهجة لا يتغيران. |
| **بعد ARC 2** | قنديل يعرفك تدريجيًا. يذكر ما قلته سابقًا دون أن تذكّره، ويتكلم بقدر المعرفة الحقيقية بينكما، لا أكثر. كلامه عنك صحيح ومحدد ويمكنك تصحيحه. ولا ينتهي كل رد بسؤال. |
| **بعد ARC 3** | «عندي اجتماع مهم بكرة الساعة عشرة»: بعد موعده المتوقع، وفي وقت مناسب، يسألك قنديل مرة واحدة كيف كان، برسالة طبيعية داخل المحادثة. لا يفعل ذلك إذا كنت أخبرته، أو تأجل الاجتماع، أو كان الوقت ليلًا، أو أوقفت المتابعات. |

### معايير النجاح

- **معايير ثابتة قبل التنفيذ.** هي في القسم 10، وتُجمَّد عند اعتمادك ولا تتغير بعد ظهور النتائج.
- **قياس على حالات لم تُستخدم في الضبط.** مجموعة تطوير، ومجموعة اختبار مختومة لا تُستخدم في الضبط، واحتياطي مختوم لمحاولة ثانية. ومعها محادثاتك التجريبية السابقة وعالمك التجريبي.
- **التغطية:** عربي ومصري، كتابي ومنطوق، أيام متعددة، تصحيح ونفي وتلميح، موضوع جديد يشبه موضوعًا قديمًا، حالات لا تستحق موضوعًا أو قراءة، ومبادرة مناسبة وأخرى غير مناسبة.
- **أمثلة على الحدود:**
  - اكتشاف 85% على الأقل من المواضيع الحقيقية.
  - 10% على الأكثر من المواضيع خاطئة.
  - صفر حالات ابتلاع لموضوع جديد داخل موضوع قديم.
  - صفر تأكيد من السكوت.
  - صفر عودة لمعلومة محذوفة.
  - إعادة العرض القديمة مطابقة لما كانت عليه.
- **موانع حاسمة (CB-1 … CB-10).** أيٌّ منها يُسقط المرحلة مهما كانت المتوسطات جيدة.
- **التجربة الطبيعية:** في نهاية كل مرحلة محادثات طبيعية على Android وiOS، وحكمك عليها شرط للقبول.

### التكلفة المتوقعة

| البند | المبلغ |
|---|---|
| الحد الأدنى الكافي | ≈ 80 دولارًا |
| المتوقع | ≈ 176 دولارًا |
| السقف المقترح | 200 دولار، على دفعات تُعتمد كل منها وحدها |
| المطلوب اعتماده الآن | **T-0 + T-1 = 80 دولارًا**: القياس الأساسي ثم ARC 1 |

- لا يُنفق أي مبلغ قبل اعتماده.
- توقف للمراجعة بعد 10% من القياس الأساسي، لمعايرة التقدير على الأرقام الفعلية.
- توقف عند 50% و80% و100% من كل دفعة.
- لا تجاوز صامت للسقف.

### ما يحتاج قرارًا حقيقيًا منك

1. اعتماد العقد ومعايير القبول كما سُجّلت مسبقًا.
2. اعتماد الدفعتين T-0 + T-1، أي 80 دولارًا.
3. السماح بإرسال نص محادثاتك التجريبية المحفوظة إلى GPT-6 Luna، وإرسال المعرفة المستخرجة منها إلى خدمة التضمين. الغرض تقييم هذه المهمة فقط (EXT-1 وEXT-2).
4. الحالات المنطوقة: من يسجّلها؟ وهل يُسمح بإعادة تفريغ حتى 20 رسالة صوتية محفوظة لك عبر Speechmatics (EXT-3)؟
5. المدة التي تبقى فيها المعرفة بعد سحب الموافقة قبل حذفها تلقائيًا. نقترح 30 يومًا، مع إمكانية الحذف الفوري دائمًا.
6. نص الموافقة «قنديل يفهمك ويتذكر» في بوابة النصوص.
7. حفظ نصوص العقود الثلاثة المعتمدة الموجودة خارج المستودع داخله، حرفيًا ومع بصمة SHA-256. هذه العقود هي RB-2 وS8B-03 وS8B-05/06.
8. مدة الاحتفاظ بسجلات القرار. نقترح 90 يومًا.

لا يوجد مانع تقني يمنع بدء ARC 1 بعد هذه الموافقات. هناك شرط واحد: لا يُغيَّر ترتيب طابور المكالمة ولا تصاريحها ولا قواعد زمن الاستجابة فيها. وإن احتاج أي جزء إلى تغييرها، يتوقف العمل أولًا حتى يُحفظ نص عقد المكالمة المعتمد في المستودع.

---

## Status

```
RECOVERY-01 — CLOSED.
PHASE A — ACCEPTED & CLOSED.
D-1–D-11 — APPROVED.
PHASE B — ACCEPTED WITH SEVEN MANDATORY CORRECTIONS.
PO-1–PO-15 — APPROVED WITH STATED CONDITIONS.
PHASE C — AUTHORIZED.
THREE IMPLEMENTATION ARCS — APPROVED IN STRUCTURE.
CODE IMPLEMENTATION — PENDING FINAL CONTRACT & BUDGET AUTHORIZATION.
PRODUCTION RELEASE — NOT AUTHORIZED.
```
