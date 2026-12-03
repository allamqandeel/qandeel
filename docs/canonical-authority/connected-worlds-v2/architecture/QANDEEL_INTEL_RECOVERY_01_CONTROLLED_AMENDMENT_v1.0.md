# QANDEEL INTEL-RECOVERY-01 — Intelligence Recovery: Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (INTEL-RECOVERY-01, 2026-12-02; extended by the
Product Owner's Approved Completion Round, 2026-12-02: R-8 – R-11, and by the Product Owner's Final Decisions,
2026-12-02: R-12 – R-13, the copy decision) — IMPLEMENTED (`0210`, the API, the mobile wire) — NOT
MERGED — NOT EFFECTIVE`. It binds only when the INTEL-RECOVERY-01 pull request merges on the
Product Owner's explicit authorization. Until then the provisions it names stay in force as written.

**Task:** `INTEL-RECOVERY-01 — QANDEEL Intelligence Recovery` (the second task of the Product Owner's `RECOVERY-01`
roadmap). It consolidates RP-1, RP-6, the intelligence parts of RP-5 and `INTEL-SEMANTIC-REVIEW-01`, with the
`QANDEEL-REAL-EXPERIENCE-01` evidence (H-3, O-2, P1, P9, P10, P16 and the knowledge-formation causes of P14).
**Implementation and evidence:** the [INTEL-RECOVERY-01 record](../../../e2e/QANDEEL_INTEL_RECOVERY_01_RECORD_v1.md).

---

## 1. Principle

QANDEEL's understanding is the model's judgement, in context, in the person's own language and dialect. Code keeps only
what protects people and data: Safety, privacy, authorization, user isolation, data integrity, evidence grounding
(exact excerpts, server-allowlisted identities) and the chronology of the conversation. A rule that decided **meaning**
by keyword, regular expression, threshold or a model's marking convention is withdrawn and is **not** replaced by a new
restrictive rule. An answer that cannot be used is repaired or recorded as uncertain; it never silently removes a
person's words from the analysis and never blocks the session.

## 2. Rules

### R-1 — Element-level repair, not whole-unit refusal (QRE-01 P1, H-3)

1. A focus proposal is read provider-neutrally. Element-level problems are repaired with content-free repair codes; only
   a non-proposal envelope is refused.
2. A new focus no longer needs a reference the model marked `RESOLVED`. Its grounding excerpt (exact text of the unit)
   becomes the unit's new reference, unless it would duplicate a known or ambiguous identity.
3. An identity-free continuation of **any** focus of the Session is stored (`0210` forward-replaces `0066`'s writer).
   Contradictory grounding, an unknown focus and a second focus for one identity stay refused.
4. An unusable segmentation answer keeps the whole turn as one unit (the person's own words). An unusable Thread
   establishment or continuity proposal is **held**: no Thread action now, asked again later. It is never a refusal of
   the exchange and never a guessed `DISTINCT_NEW`.

### R-2 — Provider-neutral failure classes and a terminal state (QRE-01 P1; `QAN-BL-INTEL-05`)

1. Every failed analysis is classified as one of `PROVIDER_UNREACHABLE`, `PROVIDER_TIMEOUT`, `PROVIDER_REJECTED`,
   `INTERNAL`, `STALE`, `STRUCTURAL`, `DEFERRED` or `TRANSPORT`. The class is decided by the provider port's neutral
   code, never by which provider answered.
2. A call item has at most three paid attempts. After them, a paid or internal failure (`PROVIDER_TIMEOUT`,
   `PROVIDER_REJECTED`, `INTERNAL`, `STALE`) completes **provider-free**: the turn is kept whole and recorded as
   uncertain, with no provider call. An unreachable provider (unpaid) is waited for. Integrity failures are abandoned,
   as before.
3. On the written path, `INTERNAL` and `STALE` complete provider-free at once. A provider failure is surfaced to the
   person and persisted as a diagnostic; it is never silent.
4. No refusal loop is bounded by limiting the person's use. The bound is the terminal state above.

### R-3 — One analysis order for written and spoken messages (QRE-01 P16)

A written exchange that completes while earlier items of its session are still open joins the end of that order
(`server_defer_text_exchange_to_analysis_order_v1`). It is analysed after them, never ahead of them and never with their
hindsight. A written turn is never appended to a call in progress.

### R-4 — Content-free persistent diagnostics

`voice_private.semantic_analysis_diagnostics` records, per established, deferred or failed analysis of one turn, its
path, outcome, failure class, attempt and content-free codes (repairs, uncertainty, whole-turn segmentation, held Thread
decisions). Codes only: the database refuses anything that is not an upper-case code. No words, transcript or memory
content. RLS on, no client grant, account-erasure cascade.

### R-5 — Reflective intent is judged by the model (QRE-01 P9, P14)

1. Hypothesis generation eligibility is structural only: Safety `ALLOW`, a bounded non-empty message, eligible Evidence.
   The keyword trigger classifier
   ([Hypothesis Generation Trigger Classification v1](../../../hypothesis-generation-trigger-classification-v1.md)) is
   retired.
2. The Intent model first judges, in any language or dialect, whether the person is trying to understand something
   about themselves. It may answer that they are not (`NO_REFLECTIVE_INTENT`), a normal outcome. Knowledge is never
   forced from every message.
3. A turn that issued or answered a Memory command is excluded structurally, from the committed command rows
   (`server_read_turn_is_memory_command_v1`), as background capture already does.
4. Every skip records its sub-reason (`ELIGIBILITY_<reason>`, `ELIGIBILITY_COMMAND_TURN`, `ELIGIBILITY_ASR_LOW`).

### R-6 — Current intent versus historical context (O-2)

In a live call, words left unanswered before the call (typed, or an earlier call) are not merged into the call's words
as the current intent. They stay in the model's context, in place, in a block labelled as earlier unanswered context,
followed by the words of now. Same-call folding, Safety equivalence (every word reaches the Safety gate) and retrieval
are unchanged.

### R-7 — Efficiency by layout and reuse, not by limits (QRE-01 P10)

1. A structured provider request keeps everything that varies per evaluation out of its system message, so the provider
   can reuse the stable prefix (the live-attention schema and the focus prompt are static).
2. A failure class, once recorded, is reused by the call analysis worker instead of asking the provider again.
3. No arbitrary per-user, per-call or daily limit is added to legitimate funded use. The `0191` daily attempt budget
   stays only as the safety net recorded in `QAN-BL-INTEL-08` (owner Stage 9); the per-call emergency spend guard keeps
   its current unset default.

### R-8 — QANDEEL names a topic from what it understood (C1; supersedes COSMOS E-2 D-3's "never an AI title" and N4's "not built")

1. The ONE judgement that decides whether a new Thread exists (the Thread-establishment call) also proposes the topic's
   name: what the subject IS, understood from the whole committed conversation, in the person's language and dialect
   (Egyptian Arabic stays Egyptian Arabic). No extra provider call, no second naming engine.
2. The model may answer no name (`null`) when the subject is not yet clear: the person's own grounding wording then names
   the topic, as before. A name is never required, never a keyword, never a cut of the person's sentence by rule.
3. The name is stored beside the Thread, never on it (`conversation_thread_semantic_names`, append-only, first record
   wins, removed with the Thread); `conversation_threads` stays label-free (`0068`).
4. Precedence everywhere a topic is named (the Personal world, the historical projection, the live evaluator's Threads,
   Replay): the person's alias, then QANDEEL's name, then the grounding wording, then `NONE`. A rename always wins and
   stays the person's authority.
5. Replay shows QANDEEL's name only from the position the topic was established at (evidence
   `ESTABLISHMENT_JUDGEMENT`); before that there is no name. Replay is not rebuilt: its resolver gains one branch
   (REPLAY-DIST-01 §7.5 anticipated it).
6. The bound (1..60 characters) is the alias's presentation bound, not a semantic rule. An unusable name is dropped with
   a content-free code, never refused.

### R-9 — Topics relate without a forced hierarchy (C2)

1. The same judgement may relate the new topic to topics the person already has — `PART_OF` (a sub-topic of a broader
   one), `CONTAINS` (the broader one), `RELATED` — or to none (the normal answer). The model sees those topics as
   opaque refs with the person's own words; it never sees or writes a Thread id.
2. A relation never merges, splits, moves or re-identifies a topic; continuity (continue an existing topic vs. a new
   one) stays the continuity judgement's, unchanged. No fixed hierarchy, no count, no similarity threshold.
3. Relations are stored in their own ledger (`conversation_thread_semantic_relations`), owner-only, never a parent
   column on the Thread (`0068` unchanged). Rendering them is `MAP-RECOVERY`'s, not this task's. Since the final
   decisions the ledger is position-stamped and relations also evolve after establishment (R-12).
4. Implicit references, corrections, negations and intent changes are understood by the focus and continuity judgements
   (R-1, R-6), and a unit kept without being understood can be understood later from a later unit (R-10.4).

### R-10 — No lost knowledge, no endless paid retry, no blocked session (C3)

1. The three paid attempts are the ONE bound for the call queue and the written path alike (`PAID_SEMANTIC_ATTEMPTS`).
2. Call queue: when the last paid attempt fails for a paid or internal reason, the item completes provider-free in the
   SAME claim. Before, it first parked for 300 s while every later item of the session waited behind it. An unreachable
   provider is never counted and is waited for, unpaid: once it is reachable the item resumes within the existing
   retry delay (at most the 300 s park), never later.
3. Written path: a written exchange a failure left unanalysed is found again
   (`server_read_unanalysed_written_exchanges_v1`) and analysed FIRST, in order, when the person sends their next
   message. Nothing is analysed out of order or with hindsight; there is no timer and no periodic retry. After three paid
   failures of that exchange (read from its own content-free diagnostics), it completes provider-free.
4. Provider-free content is kept whole, in the person's words, recorded as uncertain — never deleted and never
   fabricated. Later units carry it as prior context, and the focus judgement may understand it from a later unit
   (prompt `focus-resolution-anchored-v3`) without rewriting the earlier unit or its history.
5. ~~A written exchange left unanalysed BEFORE a later analysed turn of the same session cannot be analysed in order and
   is not offered (a recorded residual, never a silent rewrite of history).~~ **SUPERSEDED by R-13** (the Product
   Owner's final decision D2): such an exchange is now offered, flagged as stranded, and kept at the current position.

### R-11 — Live attention reuses what it sent (C4)

The prior-text window keeps its bound (600 words) but, past the bound, steps by a quarter of it instead of sliding by
exactly the overflow. Between steps each request begins as the previous one did, so the provider can reuse it. Nothing
is evaluated less often, and no throttle, daily limit, fixed evaluation count or provider-specific rule is added.

### R-12 — Relations evolve after a topic is established (the Product Owner's final decision D1)

1. The focus judgement that already runs for every committed unit may also say how two topics known before that unit
   relate, when the unit's own words make it clear: it may discover a relation (`PART_OF`, `CONTAINS`, `RELATED`),
   correct one, or withdraw one (`NOT_RELATED`). It may equally say nothing, or stay unsure, and that is the normal
   answer. The answer is optional; nothing makes the model produce a relation (prompt `focus-resolution-anchored-v4`).
2. The judgement sees the relations currently understood among the session's topics (read from the ledger, mapped to
   its own focus candidates). No extra provider call, no separate relation engine, no hierarchy, no keyword classifier,
   no similarity threshold.
3. The ledger is append-only and position-stamped: each record carries the committed session position of the unit whose
   words made it clear and the prompt identity of the judgement. A record is written only when it changes the pair's
   understanding: an equivalent judgement (repeated, or stated from the other side) writes nothing. The current
   understanding of a pair is its latest record; `NOT_RELATED` leaves it with none.
4. No hindsight: a relation is recorded after the canonical commit, never earlier than its unit's position, never
   before both topics exist. The historical view (`server_read_thread_relations_v1` with a position) answers what was
   understood AT that position; the current view answers what is understood now. Projections of names are unchanged.
   *Wording amended by `CROSS-TOPIC-KNOWLEDGE-LINKS-01` (D-CTKL-02, S2; migration `0213`; binds only when its pull request
   merges; [amendment](QANDEEL_CROSS_TOPIC_KNOWLEDGE_LINKS_01_CONTROLLED_AMENDMENT_v1.0.md) C-2 and §3): the historical view
   answers what QANDEEL HELD at that position - a record understood at `understood_sp` is known in Session S from its
   disclosure anchor onward, `(anchor_session_id = S AND anchor_session_position <= TC) OR anchor_world_version <= baseline(S)`;
   a legacy record keeps the commit-instant law. "Never earlier than its unit's position" stands.*
5. Only identity and vocabulary are mechanical (two different supplied focus candidates, the four values); anything else
   is dropped with a content-free code (`TOPIC_RELATION_DROPPED`, `TOPIC_RELATION_UNBOUND`, `TOPIC_RELATIONS_NOT_READ`).

### R-13 — Knowledge from earlier written messages is acquired now, never back-dated (the Product Owner's final decision D2)

1. An unanalysed written exchange that precedes an already analysed one (stranded) is offered by
   `server_read_unanalysed_written_exchanges_v1` with `stranded = true`.
2. It is kept now, provider-free: whole, in the person's words, uncertain, at the CURRENT semantic position. No provider
   call, no paid retry loop, no re-analysis of the session, and nothing already committed is rewritten. The turns, their
   words and their order are untouched.
3. Its knowledge is acquired when later conversation makes it relevant: later judgements see its units as kept but not
   understood, and may understand them from their own words, at their own position, with the earlier units as evidence
   (R-10.4, R-12). The model decides relevance; an exchange that nothing returns to stays unresolved.

### The Product Owner's copy decision (final decisions D3, 2026-12-02)

`topicNameByQandeel`: Arabic «اسم اقترحه قنديل», English "Suggested by QANDEEL". Shown only while the current name is
QANDEEL's; the person's own name replaces it. Precedence unchanged (R-8.4). `INTEL_TOPIC_NAME_COPY_GATE` is CLOSED.

### The Product Owner's budget decision (completion round, 2026-12-02)

The `0191` budget of 2,000 attempts per person per UTC day stays, temporarily, until Stage 9. `QAN-BL-INTEL-08` remains
an owned production-release blocker. No other consumption cap is introduced and legitimate funded use is not restricted.

## 3. Unchanged

The owner and user isolation of every command; the Session Semantic Clock; the half coordinator's order gate; integrity
abandonment; evidence grounding (exact excerpts, allowlisted identities, CU-10 cardinality); the SQL Thread-promotion
rules (`0068` / `0070`); Safety; the account erasure; the provider abstraction (no provider migration is made);
Replay (not reopened: one name branch is added to its resolver, R-8.5). `0068`'s label- and parent-free Thread shape.
The continuity judgement and its screening.

## 4. Provisions replaced at their source, once effective

- `0066`'s focus continuity rule ("identity-free continuation only for the current focus, every mention RESOLVED").
- The focus validator's whole-unit refusal rules and the DeepSeek focus adapter's exact-key parser (INTEL-04 / INTEL-LIVE-01
  focus contract as implemented).
- `0191`'s EXCHANGE half CHECK (now also admits a trailing written exchange) and the worker's classification of every
  rejection as `PROVIDER_UNAVAILABLE` with an endless PARK (S8B-05 CP3).
- [Hypothesis Generation Trigger Classification v1](../../../hypothesis-generation-trigger-classification-v1.md) as an
  eligibility authority.
- S8B-05 contract §3 (empty heard reply) as applied to words from before the call: their folding into the current
  message.
- INTEL-LIVE-01's attention schema layout (prompt v5 → v6; the instructions are unchanged).
- COSMOS E-2 D-3 / D-12–D-13 (`docs/historical-projection-v1.md`): "never an AI-crafted title" and "N4 remains unbuilt"
  — QANDEEL's own name joins the closed name-source set (`QANDEEL_NAME`), below the alias (R-8).
- The Thread-establishment prompt and schema (`thread-establishment-evidence-path-deepseek-v1` → `-v2`): the topic's name
  and relations are added; the decision, paths, evidence and anchor rules are unchanged.
- The focus prompt (`focus-resolution-anchored-v2` → `-v3` → `-v4`): one instruction added for R-10.4, then one for
  R-12, with the optional `topicRelations` answer and envelope field.
- R-9.3's establishment-only relation ledger with the first record winning: now position-stamped and evolving (R-12).
- R-10.5's residual (a stranded written exchange never offered): withdrawn (R-13).
- The call queue's park after the last paid attempt (S8B-05 CP3 / R-2.2's "after them"): now the same claim (R-10.2).
- The live-attention window's per-evaluation slide (INTEL-LIVE-01 CP1): now stepped (R-11).
