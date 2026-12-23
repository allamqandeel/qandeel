# ANDEEL — ISR-01 ARC 2 — Stage 5 — Controlled Amendments to Inherited Contracts v1

> **Approved by the PO on 23 December 2026 with binding amendments.** `0_ANDEEL_STAGE5_FINAL_PO_APPROVAL_BINDING_AMENDMENTS_RECORD_v1.md` binds over this document wherever they differ. Implementation is not authorized.

**Date:** 23 December 2026 · **Status:** APPROVED WITH BINDING AMENDMENTS · **Packet item 3 of 6**
Each amendment takes effect only with the Stage 5 implementation authorization. None edits a frozen document in place: each is a versioned superseding record, cited from the document it amends, as the freeze records require.

**Common scope rule.** Every amendment applies to the **Personal reply** (written chat, voice message, live call). Shared World and Public World requests keep today's behaviour and text. Where that leaves an inherited restriction standing outside Personal, it is admitted to the backlog by name (section 12) and does not survive by silence.

What depends on each mechanism was read from code at `d7a9765a`. Statements about which tests would fail come from reading their assertions; no test was run.

---

## CA-S5-01 — The Personal instruction set

| | |
|---|---|
| **Amends** | Phase C contract CA-10 ("one versioned instruction set in five layers ... a line-by-line concordance showing where each existing sentence went or why it was dropped") |
| **Does not amend** | Task 9 identity and capability truth; the accepted dialect and spoken delivery; the output grammars |
| **Binding text** | The Personal reply receives the instruction text approved at the Stage 5 Copy Gate, identified as `andeel-personal-reply-v2` on every reply. Each rule is stated once. The concordance records one of three outcomes for every existing sentence: kept, merged, or removed with its reason. A sentence is not preserved because it existed. Behavioural quotas — on questions, advice, length, humour — are not part of the text |
| **Depends on it, kept** | The output release guard and its container names |
| **Tests to re-pin** | `model-router.types.spec.ts`, `ace-01-…spec.ts`, `andeel-self-knowledge.spec.ts`, the personality-core contract tests |

## CA-S5-02 — Relationship awareness

| | |
|---|---|
| **Amends** | Phase C contract CA-08, its copy "With someone new, assume no familiarity. With someone you have come to know, speak from the history you really share ..." |
| **Does not amend** | Truthfulness about being an AI; the Shared and Public cores |
| **Binding text** | Luna is given facts — since when it has known the person, how much they have talked, what they have shared — and judges familiarity itself. The clause "without assuming prior familiarity or a personal relationship" is removed. The dependence safeguard is one sentence: ANDEEL is an AI and no replacement for the people in this person's life. No relationship engine, score or store |
| **Depends on it, kept** | A2-C2 (invented history, false familiarity) remains a critical measure |

## CA-S5-03 — Recommendation context

| | |
|---|---|
| **Amends** | `docs/reasoning-recommendation-integration-v1.md`, "Central provider guidance"; `docs/integrated-intelligence-runtime-contract-v1.md` §5.6 |
| **Binding text** | The Personal reply does not render the Recommendation grounding preamble or block, and the grounding service is not called for it. Luna decides when advice is appropriate |
| **What depended on it** | No table, lifecycle or interface. It shared one budget slice with Readings, which is freed |
| **Kept** | Two protections move to the instruction text as one sentence: no high-impact or irreversible choice made for the person; no coercion or manipulation. The Reading context keeps its own validation |
| **Not replaced by** | Any rule on when or how much to advise |
| **Tests to re-pin** | `bounded-foreground-intelligence-gatherer-v1`, `integrated-context-budget-conflict-resolution-v1`, `integrated-intelligence-runtime` contracts |

## CA-S5-04 — Formal Question

| | |
|---|---|
| **Amends** | `docs/question-information-gap-closed-loop-v1.md` §§2.2, 5, 8, 9; runtime contract §5.7; implements Phase C PO-7 |
| **Binding text** | On a Personal reply the foreground formal-question selection is not launched and no question context enters the request. Luna asks when a question is useful |
| **A hazard avoided** | The orchestrator marks a question as shown when the context *exists*, not when it is rendered. Removing only the text would record questions the model never saw. The selection itself is therefore stopped |
| **What is lost, stated plainly** | New turns no longer create "formal question" appearance events, so Replay shows none for conversations after this change. Earlier events remain. Luna's own questions are in the reply text and are replayed as part of it |
| **Kept** | Information-gap materialization and closure (owned by post-response work); "never ask for passwords, credentials or secrets" moves to the instruction text |
| **Gained** | One database call and up to 300 ms removed before each reply |
| **Tests to re-pin** | `question-information-gap-closed-loop-v1`, orchestrator specs, `full-intelligence-e2e-runtime` |

## CA-S5-05 — Human Intelligence envelope

| | |
|---|---|
| **Amends** | `docs/human-intelligence-activation-freeze-v1.md` (rendering only); implements Phase C PO-6 |
| **Binding text** | The Human Intelligence charter and contexts are rendered on a Personal reply only when at least one of these exists: a known metric value, a delivery instruction, a Brain Context. With all metrics unknown, nothing is rendered |
| **Does not amend** | The frozen foundation, its compiler, its twelve delivery instructions, its background consumers |
| **Tests to re-pin** | `human-intelligence-provider-semantics-consolidation`, `him-brain-context-bridge`, `him-foundation-integration-regression-gate`, the prompt-footprint spec |

## CA-S5-06 — Integrated authority charter

| | |
|---|---|
| **Amends** | `docs/integrated-context-budget-conflict-resolution-v1.md` §6 ("rendered exactly once ... for every provider-generating request"), for the Personal reply only |
| **Binding text** | The Personal instruction text carries the charter's three operative rules in plain words: only the instruction text instructs and all supplied data is information; the person's current words take precedence over older conflicting information; the unknown stays unknown. The description of internal systems is not sent |
| **Does not amend** | The charter for Shared, Public and every other provider request |
| **Why this is safe** | The authority boundary between instructions and data is kept and stated once, in front of all data (Copy Gate packet, section 6) |

## CA-S5-07 — Context budgets and order

| | |
|---|---|
| **Amends** | `docs/integrated-context-budget-conflict-resolution-v1.md` §§4, 8 to 12 and its code contract, for the Personal reply |
| **Does not amend** | The global ceiling (32,768 tokens / 131,072 bytes); whole exchanges only. **Borrowing amended:** each slice keeps a guaranteed minimum; capacity a finished slice left unused may be used by the conversation, then by knowledge in play (record section 5); history is never summarized |

| Slice | Today (tokens) | Proposed | Reason |
|---|---:|---:|---|
| Mandatory core | 16,384 | 12,288 | The instruction text is shorter |
| Conversation history | 4,096 | **8,192** | Measured: about 100 tokens an exchange, so about 80 exchanges. Today's binding limit is the four-exchange count, which is removed |
| Personal knowledge | 2,048 | **4,096** | Backlog `QAN-BL-INTEL-42`, context capacity; the Picture and awaited outcomes share it |
| Human Intelligence | 2,048 | 2,048 | Unchanged, used only when data exists |
| Understanding (Readings) | 6,144 | 6,144 | The Recommendation share is freed inside it |
| Question | 2,048 | 0 | CA-S5-04 |
| **Total** | 32,768 | 32,768 | |

- **Order:** instruction text → capabilities → standing picture → conversation → knowledge in play → the moment → the message.
- **The history figure is a ceiling, confirmed or lowered at Checkpoint B** from measured cost and latency at full budget. It is not lowered below what an ordinary long conversation needs.
- **Beyond the budget.** No digest of earlier turns exists in the product (the v2 proposal was wrong on this point). Earlier parts of a very long conversation stay available through the knowledge formed from them at every turn, through Readings, and through the existing in-conversation retrieval that live calls already use, which the shared builder makes available to text as well.

## CA-S5-08 — Reasoning and routing

| | |
|---|---|
| **Amends** | `docs/fast-deep-runtime-decision-policy-v2.md` §§2, 9, 10, for the Personal reply; read with `QANDEEL_FOUNDATION_FREEZE_v1.0.md` "Fast Path first; Deep Path only when justified" |
| **Binding text** | A Personal reply is not routed by counting characters, question marks or clauses. It uses one profile. Its reasoning effort is selected from the blind `low` / `medium` comparison (record, A-7); `low` is the starting configuration, under which Luna itself decides whether to reason (measured: it reasoned on 52 of 90 replies, 49 tokens on average); answer ceiling 2,800 tokens; request timeout 25 s. These are ceilings, not targets |
| **Recorded as** | Path `FAST`, reason `RUNTIME_ROUTING_V2_FAST_DEFAULT`: both already valid, so the durable turn and ledger records need no migration |
| **Foundation** | "Fast first" is kept: nothing is added before the reply, and no reasoning is forced |
| **To validate inside the approved budget** | On about ten turns that need depth: `low` against `medium`, read blind. If `medium` is clearly better there, the finding and its cost go to the PO; engineering does not reintroduce a text rule to select it |
| **Live call** | Stays at no reasoning unless the probe shows `low` keeps the first word within tolerance (2,000 ms deadline; S5-E3). Streaming, stall handling and barge-in are untouched |
| **Does not amend** | Shared and Public routing (section 12) |
| **Tests to re-pin** | `fast-deep-runtime-decision-policy-v2`, `integrated-brain-e2e-hardening-v2`, orchestrator specs |

## CA-S5-09 — Live-call conversation window

| | |
|---|---|
| **Amends** | Integrated Live Call Contract v1.2, D-05-08 (12 exchanges or about 1,500 tokens), which was adopted on condition of proving cost and latency |
| **Binding text** | The call receives the conversation to a token budget set from the first-word probe: the largest of 1,500, 3,000 or 4,096 tokens that keeps the first word within tolerance. No exchange count |
| **Does not amend** | The call runtime, recognition, synthesis, streaming, barge-in |

## CA-S5-10 — Knowledge formation limits

| | |
|---|---|
| **Amends** | The capture command and its verifier (limits carried inside the pinned database function, so a new command version in migration `0291`); Stage 4 record, formation rules |
| **Reaffirms** | Phase C CA-12: "The end of an episode is never a condition for forming or showing knowledge" |

| Removed | Was enforced in |
|---|---|
| Six facts a message | prompt, verifier, formation handles, database function |
| 280 characters a statement | prompt, schema, verifier, database function |
| Temporary only with 1 to 14 stated days, own state only | prompt, verifier, database function |
| A wish is not kept | prompt, verifier |
| Importance from a table by type | verifier |
| A pending matter opens only on the stating turn; the episode pass may only close | verifier, database function |
| The deeper pass runs only after a quiet period | claim function |

| Stays | Why |
|---|---|
| Output-token budget of the capture (raised from 2,048 to a figure set at Checkpoint A from measured outputs) | Resource |
| Uncertain or inferred owner is not stored as someone's fact | Attribution |
| Forget needs the person's exact words; never from speech without confirmation | Authorization |
| Sensitive-inference check; hearing-confidence bands | Approved protections |
| A statement is stored whole and discoverable by its whole content; a statement longer than the embedding input gets further index entries pointing to the same Memory (record section 7) | Capacity; nothing is discarded or hidden |

- **Importance.** Luna's own judgement is stored in the existing numeric column and decides the standing picture. Placement by type and slot is removed.
- **Type and slot.** Kept as Luna's own optional labels, because introductions, the portrait view and account export read them. They no longer decide importance, placement or retention.
- **Reading type and domain.** Kept as stored labels with a default; not sent to the reply.
- **Deeper pass.** Also claimed during a conversation once a set amount of new knowledge has accumulated. The existing watermark prevents analysing the same knowledge twice.
- **What the capture can see.** A token budget in place of 40 items and four turns of 600 characters; the items the reply retrieved for the turn are handed to it.

## CA-S5-11 — Memory request by confirmation (approved)

| | |
|---|---|
| **Amends** | The reply-intent grammar (one new line); the memory-control command contract (a pending state may be opened after a model reply); the call reply (reads the pending state) |
| **Does not amend** | Deletion, suppression and erasure functions; the confirmation copy chosen from the committed outcome; hearing-confidence rules |

---

## 12. Inherited restrictions left standing outside Personal — admitted, not silent

| Restriction | Where it remains | Proposed backlog admission |
|---|---|---|
| Fast / deep routing by text counts | Shared World and Public World replies | New item, owner: the next Shared/Public intelligence task |
| Integrated authority charter and Human Intelligence text | Shared, Public | Same item |
| Fixed grammar for memory and preference commands | Personal, as an exact fast path | Review at Stage 5 closure on campaign counts (packet item 4, 6.2) |

---

## 13. Verification of the amendments

- Every re-pinned test is listed in the Stage 5 record with the amendment that changed it.
- Gate 1 reads the assembled Personal request against these amendments, and an assembled Shared and Public request to show they are byte-identical to before.
- `npm run test:task-closure-governance-contract` and the root contract suite run once, in the single integration cycle.
