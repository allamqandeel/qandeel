# QANDEEL CROSS-TOPIC-KNOWLEDGE-LINKS-01 — Knowledge Across Conversations: Controlled Amendment v1.0

**Status:** `CONTROLLED AMENDMENT — FINAL — TASK 6 CLOSED / READY FOR PO MERGE DECISION (the Final Product Outcome
Correction, 2026-12-06: C-16, C-17 and C-19 ADOPTED, C-18 RETAINED, C-20 ADDED; §5.13) — DRAFT PULL REQUEST #427 — NOT
MERGED — NOT EFFECTIVE`. It binds only when the CROSS-TOPIC-KNOWLEDGE-LINKS-01 pull request merges on the Product Owner's
explicit authorization; the Product Owner's merge is the acceptance. Until then every provision it amends stays in force
as written. Where the lifecycle history below says CANDIDATE or "conditional on CP-2's integrated evidence", C-20 and §5.13
record how that was settled.

**Lifecycle history (kept as written):** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (the Final PO Decisions, Controlled Contract
Amendment & Parallel Execution Authorization, 2026-12-03: D-CTKL-01 option B, D-CTKL-02 option S2 as the sub-work
package CTKL-01/SRS, D-CTKL-03, D-CTKL-04 expanded, the mandatory cross-session Reading evolution) — CP-1 IMPLEMENTED
LOCALLY (migration 0213, the API; checkpoint cebb5575) — CP-1 CONDITIONALLY ACCEPTED (ENGINEERING ONLY) BY THE PRODUCT
OWNER'S CP-1 Conditional Acceptance — Final PO Decisions & Targeted Completion Authorization (2026-12-03), WHICH ADDS
D-CTKL-05 (time zone, a CP-2 obligation), D-CTKL-09 (selectedBy internal) AND THE OWNERSHIP CORRECTIONS OF §5 — STEP B
IMPLEMENTED LOCALLY 2026-12-04 UNDER THE PRODUCT OWNER'S "Final PO Decisions, Semantic Retrieval Completion & Scalable
Knowledge Delivery" (D-CTKL-10 option R as C-7, D-CTKL-11 and the §12 admission as C-8, D-CTKL-13 measured and unchanged,
D-CTKL-15 done, D-CTKL-16 routed; §5.8) — HYBRID RETRIEVAL IMPLEMENTED LOCALLY 2026-12-05 UNDER THE PRODUCT OWNER'S
"OpenAI Intelligence Adoption, Hybrid Retrieval, Adaptive Knowledge Context & CP-2 Completion" (2026-12-04; C-9, migration
0214; §5.9) — THE "Overnight Review, Corrective Execution & Completion Directive" (2026-12-05; the Adaptive Knowledge
Context as C-10, migration 0215; QAN-BL-INTEL-11 and QAN-BL-INTEL-12 admitted) — THE "Final Corrective Execution & CP-2
Completion" DIRECTIVE (2026-12-05; 768 dimensions, pgvector 0216 verified in CI only, the rank-only meaning door 0218 with
k = 1 PROVISIONAL by the Product Owner's clarification, the E-C keyset cursor 0219 as C-11; D-CTKL-05 as C-12; F-5, migration
0217, as C-13; QIR-004 Amendment A3; F-01; §5.10) — THE "PO Decision: F-7 & Analysis Backlog" (2026-12-05; §5.11) — THE
"Live Intelligence & Analysis Execution Recovery" DECISION AND ITS "Durable Semantic Recovery" CLARIFICATION (2026-12-05;
the Analysis Execution Architecture as C-14, migrations 0220 – 0222, and the capture source order as C-15, migration
0223, verified locally; QAN-BL-INTEL-13, ITS MEASUREMENT IN THE RECORD §18.11, THE ACTIVE CLOSURE BLOCKER) — CP-2 DELIVERED LOCALLY IN PART, HONOR SESSION 2 RUN IN PART (record §19.6) — THE TASK 6
FINAL CONSOLIDATED COMPLETION (2026-12-06; C-16 migration 0224, C-17 migrations 0225 / 0226 and C-18 migration 0227
verified locally; C-19, migration 0228, A CANDIDATE THAT BINDS ONLY IF THE PRODUCT OWNER APPROVES IT AT MERGE; §5.12;
QAN-BL-INTEL-13 STILL THE ACTIVE CLOSURE BLOCKER) — THE COMMITS AFTER THE REMOTE HEAD 4ce17a7b
NOT PUSHED — NOT MERGED — NOT EFFECTIVE`. It binds only when the CROSS-TOPIC-KNOWLEDGE-LINKS-01 pull request
merges on the Product Owner's explicit authorization. Until then every provision it amends stays in force as written.
Every statement below that a limit is removed, an item resolved or an observer unchanged is **conditional on CP-2's
integrated evidence** (§5.4); none is claimed by this text alone.

**Task:** `CROSS-TOPIC-KNOWLEDGE-LINKS-01 — Knowledge Across Conversations, Topics and Time` (`RECOVERY-01` Task 6; it
receives `QAN-BL-INTEL-09` and admits `QAN-BL-INTEL-10`). **Discovery:** `CTKL-01_DISCOVERY_REPORT_v1` (outside the
repository, 2026-12-03; 34/34 executable checks on the production SQL path). **Implementation and evidence:** the
[CROSS-TOPIC-KNOWLEDGE-LINKS-01 record](../../../e2e/QANDEEL_CROSS_TOPIC_KNOWLEDGE_LINKS_01_RECORD_v1.md).

---

## 1. Principle

QANDEEL understands the person continuously — across conversations, across topics and across time — under the ONE
historical law that already governs every disclosed fact (migration `0072`): a fact is known in a Session from the
position at which it became QANDEEL's in that Session, or from the Session's baseline, and never earlier. This amendment
adds no second law, no second clock, no second intelligence engine, no relation kind, no threshold and no ranking. It
makes three writers use the anchor the law already offered them, gives every actual semantic mutation its own
commit-ordered revision, widens the universe the existing association authority may choose from, and adds two reads over
existing authority. The model still decides whether anything relates, what a topic is called and what a Reading says.

## 2. Rules

### C-1 — The person's own correction is their Session's event (D-CTKL-01, option B; `QAN-BL-INTEL-09`)

1. A Reading change made from inside an open Session is anchored at that Session's current Live Head as a same-SP event
   (`0072` §7.2, the `0065` seam), so the open Session discloses it from there, its Replay shows it at that moment, every
   earlier position is unchanged, and other Sessions learn it only by their baseline.
2. The connection between the act and its anchor is validated, never claimed: `record_understanding_disagreement_v2`
   requires the caller to own the Session, the Session to be open, and the Reading to be known to that Session (one of its
   events, or one at or below its baseline). Anything else is refused with `UNDERSTANDING_SESSION_ANCHOR_INVALID`
   (HTTP 400); nothing is guessed and nothing falls back to a world-only write.
3. A correction with no Session (the CURRENT world, an older client, a background job with no owning execution) stays
   world-only, exactly as `0072` always said; `record_understanding_disagreement_v1` is kept for it. A correction is never
   anchored to every open Session of the person.
4. PG-02 (`0151`) re-evaluation that runs inside a Session's own durable post-response execution is that Session's
   event (`background_reevaluate_withdrawn_hypothesis_evidence_v2`, captured for the execution that owns the source
   turn); without such an execution it is world-only. The resolution («I agree now») changes no Hypothesis row and so has
   nothing to anchor.
5. `transition_hypothesis_v2` (`0036`) has no API route today and is not given a Session parameter; when a route exists
   it inherits this rule.

### C-2 — Relations enter the historical law; every semantic mutation has its revision (D-CTKL-02, option S2; CTKL-01/SRS)

1. Each new record of the relation ledger (`0210`) carries a **disclosure anchor**: the Session, Session Position, same-SP
   sequence and World Semantic Clock version of the capture its own transaction began. The understood position
   (`understood_session_id`, `understood_sp`: the unit whose words made it clear) and the disclosure position (the Live
   Head at record time) are two facts. Replay names the first; availability follows the second.
2. **The relation law.** NOW: the latest record of a pair by commit order (`anchor_world_version`, then `id`). AT
   `(S, TC)`: an anchored record is known exactly as every other `0072` family —
   `(anchor_session_id = S AND anchor_session_position <= TC) OR anchor_world_version <= baseline(S)`. A legacy record
   (no anchor: written before `0213`) keeps `0210`'s commit-instant law unchanged; no anchor is invented for it and no
   history is rewritten.
3. Consequences, stated so no one has to infer them: a relation recorded after the Live Head moved on is first known at
   the Live Head of its record, never at a sealed position (`QAN-BL-INTEL-10`'s database half; the item stays open until CP-2's integrated evidence, §5.4); a Session that was already
   open when another Session recorded a relation does not learn it by commit instant — it learns it only through its own
   events, while a Session begun afterwards knows it by baseline (the `0072` rule, now applied to relations); the Replay
   moment read v3 (`0211`) shows relations from the moment QANDEEL actually held them.
4. **The revision.** A capturing transaction advances the person's World Semantic Clock by exactly one, held until
   commit. The `0210` writer captures only when it is about to write a name or a relation (`ALREADY_RECORDED` writes
   nothing and advances nothing); the `0198` alias writer captures world-only before its insert, after its own locks
   (its `lock_timeout`, naming lock, clock `FOR SHARE` and per-Session bounds are kept verbatim). Lock order in every
   capturing transaction: the Session Semantic Clock, the World Semantic Clock, then the writer's own locks.
5. **The signal.** `get_session_live_state_v2` = v1's columns + `world_version`; the additive route
   `GET /conversation/sessions/:sessionId/temporal/v2` answers `SessionTemporalSnapshotV2 = SessionTemporalSnapshot &
   { worldVersion }`. v1 (the RPC, the route, the wire type) is untouched for installed builds. A client that compares the
   revision re-reads the open head when it advances (CP-2; this task owns the temporal v2 mobile delivery and the knowledge-revision
   refresh, on Task 5's shared renderer and map components - §5.1).

### C-3 — One topic's knowledge across conversations (D-CTKL-03, E-C)

1. `get_my_thread_knowledge_v1(thread, limit, offset)` — `GET /conversation/threads/:threadId/knowledge` — answers the
   caller's accumulated, present-tense knowledge of ONE owned topic in one read: the topic (the `0210` name law), the
   Sessions it grew in, its current relations, and every Reading currently bound to it anywhere, each with its present
   status and version, the present reliance gate exactly as projection v2 applies it, its first-formed and last-revised
   instants, its appearances, its historical lineage, its evidence links with their present standing, the reader's
   contests, its latest exact-version Confidence, its open gaps and its competing Readings.
2. Reused authority only: no new table, no derived meaning, no reordering by the API. Bounded pages (`limit` 1..64,
   default 32; `offset >= 0`) with a total count; an unowned or unknown topic is not found; another person reads
   nothing. This task owns E-C's authority, server read and client integration and completes it in CP-2, after Task 5
   merges, on Task 5's components (§5.1); this amendment adds no screen. CP-2 verifies the page read for completeness under
   changing knowledge - the offset form is incomplete when a Reading forms between two pages (record §7 item 9) - and
   introduces no permanent cap.

### C-4 — The reply is grounded in time and topic (D-CTKL-04, mandatory and expanded)

1. The reply context of a turn (`<hypothesis_reasoning_context>`) is built from `get_my_reading_context_v1(session,
   terms, 32, 16)`: the caller's most recently revised Readings AND the Readings in the turn's context — bound, in any
   conversation, to a topic of this Session (topic continuity), or linked as evidence to a Memory the `0171` semantic
   index returns for the turn's own terms (the ONE Memory tokenizer, `memoryRetrievalTerms`). The database orders the
   in-context Readings first; the API keeps that order and its frozen bounds (8 items, 24 000 characters, focus first,
   contests next). Recency stays one signal; it is no longer the only one. No embedding, similarity, score or rank is
   introduced; `QAN-BL-CTX-01` is not reopened. The present reliance gate is read for every candidate, paged at the
   database's bound of 32 ids (§5.5).
2. Each item carries `formedOn` and `lastRevisedOn` (the days QANDEEL formed and last revised it, UTC), `topic` (its
   topic's present name, or null), `fromConversationOn` (the day its conversation began, in UTC, or null). Why an item is present (`RECENT`,
   `TOPIC_CONTINUITY`, `EVIDENCE_TERMS`, both) is an internal diagnostic the service returns beside the context and never
   puts on the wire to the model (D-CTKL-09, §5.2). The envelope carries `today` and `timeZone: 'UTC'`. The model is told,
   in the same preamble, that these are the dates of QANDEEL's own knowledge and never the dates of anything a Reading
   describes, and that `today` is the one date to reason from. `hypotheses.created_at` is never treated as an event date.
3. A caller that names no Session (the W3-CORR-U compiled proof, any Session-less caller) gets the unchanged current list
   with no grounding facets. Until CP-2 delivers D-CTKL-05 (§5.3) the person's time zone is not known server-side; `UTC`
   is stated explicitly and every day the context carries is computed on that one clock.

### C-5 — A Reading grows in the conversation where its topic continues (the mandatory cross-session evolution)

1. A Reading bound to a topic of this Session, formed in another conversation, is an association target in this one:
   the per-target wrapper (`0032`), the batch core's pre-lock predicate (`0150`, re-stated by `0213` with exactly this one
   widening) and the API authority (`prepareFromCanonicalState` / `authorizeFromCanonicalState`) admit a target that is
   in the Session's context — its own scope, or bound to one of the Session's topics — and nothing else. The API reads
   the admissible set from the database (`background_session_context_reading_ids_v1`, service_role, bounded) so the
   provider is offered exactly what the database will admit; a batch naming anything else is rejected whole, as before.
2. A cross-conversation evidence commit records the Reading's appearance in THIS Session at the execution's capture
   position, so this conversation's map shows the developed Reading from here on, while the earlier conversation's history
   (its own Session's events only, or its baseline) never gains what was learned later. Identity, lineage, evidence
   attribution (the execution's own fresh Memory) and ownership are unchanged. The model still decides whether anything
   relates; only the universe it may choose from is wider.

### C-6 — What this amendment does not do

No relationship kind taxonomy, no Reading↔Reading link ledger (option L), no auto-linking by similarity or
co-occurrence, no second intelligence engine (Step B implemented option R only — C-7: a relationship is a Reading's own
fact); no visible event for mere retrieval (D-CTKL-11; C-8 is internal admission); no change to a bound, an ordering
clause, a share, a score or a threshold of the reply context (D-CTKL-13: measured, the decision stays the Product
Owner's); no embedding dependency (D-CTKL-12: a recommendation only); no dialect dictionary (D-CTKL-16: routed to the
tokenizer's owner); no prompt restriction; no relevance ranking; no voice remediation; no Replay
restriction; no second projection or notification mechanism; no polling; no backfill of legacy relation records; no
change to Motion's observer (`knowledge-motion.ts`) is made: under C-2 its `later()` branch is expected to see formation,
revision and withdrawal, and its `same()` branch to become unreachable for relations, without a line changed - an
expectation confirmed only by CP-2's integrated evidence (§5.4).

### C-7 — A relationship between Readings is a Reading's own fact (D-CTKL-10, option R, the minimum; Step B)

1. A Reading may name the Readings it stands in relation to: a nullable array of at most eight distinct Reading ids,
   never itself, each the person's own, not retired, and in the Session's context (the C-5 universe, as widened by C-8)
   at the instant the Readings are persisted. The relation has no kind; the Reading's statement says in words how they
   stand (`0213` §7d: `hypothesis_reading_relationships`).
2. It is formed only by the generation that forms the Reading: proposed while the candidate claim is open (the
   generation may re-propose until then; `propose_post_response_reading_relationships_v1`, service role) and judged
   against the durable candidate set and canonical truth in the same transaction that persists the Readings
   (`persist_authorized_reading_relationships_v1`, inside the `0072` generation persistence). A proposal that does not
   match the durable set, a target that does not exist, a related Reading that is no longer admissible, or an identity
   conflict fails the persistence closed: no Reading is written without the relations it was authorized with; an identical
   replay writes nothing. The API offers the model exactly the reliable active Readings it is shown as the relatable
   universe, and its authority rejects — never silently un-relates — a candidate whose list is malformed, over the bound,
   duplicated or outside that universe.
3. Everything a Reading has, the relation inherits by being the Reading's own fact: lifecycle, contest, exact-version
   Confidence, reliance, events under the `0072` law, appearance, E-C (`relatedReadingIds`, null when none), Replay and
   Motion. A related Reading's later retirement is read where its standing always was; nothing cascades. The account
   erasure removes the rows. The map's rendering of a relation, if any, is CP-2's integration on Task 5's components.

### C-8 — The reply's supply is internal admission, not an event (D-CTKL-11; the directive's §12; Step B)

1. Retrieval is not knowledge formation: a Reading the reply consulted leaves no visible event, no appearance and no
   Replay moment (the consultation disclosure of record §7 item 6 stays undecided).
2. The Readings a reply actually received are recorded for the person's open turn
   (`conversation_turn_reading_supplies`; `record_turn_reading_supply_v1`, service role; the turn's own person and
   Session; one to eight of the person's Readings; the first record is the record, an identical replay a no-op, a
   different one refused; fail-soft for the turn). Once that turn COMPLETED — never while it generates, never from a
   failed turn — they are in the Session's context (`reading_in_session_context_v1`'s third disjunct), so the Session's
   own execution may develop them exactly as C-5.2 develops a topic-bound Reading: as that Session's event at its capture
   position, attributed to its own fresh Memory, authorized by the same batch core; the model still decides whether
   anything relates. The live-call path is CP-2.

### C-9 — Reading Retrieval Keys, the Reading embedding index and the hybrid read (the Product Owner's directive of 2026-12-04; `0214`)

1. **Retrieval Keys are lookup aids, never knowledge.** The generation that forms a Reading may propose up to sixteen
   short keys for it in the same call; no second call is made for them. The server keeps only lawful keys and derives the
   Reading's index terms from its own words and its keys through the one `0171` tokenizer. Keys and terms are written in
   the transaction that persists the Readings (the C-7 pattern), are erased with the Reading and the account, and are
   never Evidence, never a fact about the person, never shown and never a Replay moment.
2. **The embedding index is lifecycle-aware.** One vector per (Reading, model, dimensions, text format), bound to the
   sha256 of the exact text it embeds. A changed text is new work, an unchanged one is never re-embedded, configurations
   never mix in a read, and a retired or erased Reading leaves the index with it. Each person's texts are embedded under
   that person's own attribution and settled in the provider-neutral ledger (`READING_RETRIEVAL_EMBEDDING`).
3. **The hybrid read.** `get_my_reading_context_v2` replaces `v1` for every client role. It returns `v1`'s rows plus two
   doors (the Reading's index terms; meaning) and one rank per door; without a query embedding and without Reading terms
   it is exactly `v1`. Embeddings retrieve candidates only: they never form, revise, admit or rank knowledge on their own
   and never decide what is true.
4. **One fused order, no reserved shares.** The reply's grounded candidates are ordered by reciprocal rank fusion of the
   doors (k = 60, no weights). This is the first relevance ordering of the reply context and is the directive's
   Adaptive Knowledge Context; it amends C-4's "not a relevance ranking" for the order of grounded candidates only. The
   priorities and bounds of C-4 are unchanged (the discussed item, then contested items, then this order; 8 items;
   24,000 characters). No per-turn model call selects context.
5. **Degradation is the lexical path.** A missing, failed or timed-out query embedding leaves the read's lexical doors
   exactly as they were; nothing throws and no model is substituted. `READING_EMBEDDINGS` is `off` by default and stays
   off in any foreground path at scale until pgvector (`0215`) replaces the exact SQL cosine (record §16.5).
6. Every statement of C-9 binds only on merge. Its real-provider evidence (semantic recall, the 512 / 768 / 1536
   comparison, rated cost) is the approved verification of record §16.8 and is not claimed here.

### C-10 — The Adaptive Knowledge Context: relevance decides candidacy, a measured budget decides how much (the Product Owner's Overnight Review directive §3, 2026-12-05; `0215`, commit `10d73c04`; QIR-004 Amendment A3, commit `f466bdd8`)

1. **No fixed count.** C-4.1's eight items and 24 000 characters, and C-9.4's restatement of them, are retired; no new
   count takes their place. What reaches the model is decided by an explicit budget per role (`REPLY`, `LIVE_CALL`;
   `READING_CONTEXT_TOKEN_BUDGET_REPLY` / `_LIVE_CALL`), spent on the rendered package exactly as the real builder renders
   it: the fixed part first, then each item's own rendered cost, in priority order (the discussed item, then contested
   items, then ordinary items; each group in C-9.4's fused order). The first item that does not fit ends the list; a
   redundant statement (NFKC, case and whitespace folded) is skipped; nothing fitting is an empty context, never a
   fabricated one. Why an item is present or absent (`INCLUDED` / `BUDGET` / `REDUNDANT` / `WITHHELD`) stays in the
   diagnostics beside the context, never inside it (D-CTKL-09).
2. **The budget lives inside QIR-004's slice.** A role may lower its budget, never raise it past QIR-004's atomic
   Hypothesis + Recommendation slice; the default is the whole slice. Under QIR-004 Amendment A3 (`QAN-BL-INTEL-11`; §3)
   the unit is estimated input tokens: the budget is capped at `HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS` (6,144), the
   fixed part is held under the 24 576-byte resource ceiling as well, and a package the Adaptive Knowledge Context builds
   is therefore never omitted whole by the assembler. The live call's history and retrieval budgets use the same
   estimate. A3's declared residual stands: Latin-letter-heavy content can still meet the byte ceiling first, at exactly
   its v1 capacity (A3.5). Raising the slice is a controlled change for the Product Owner, not this task's.
3. **Six doors (`get_my_reading_context_v3`, `0215`; its successor `v4`, C-11.2).** `RECENT` (the Readings revised since
   the person's previous conversation began, or since this one began for a first conversation — a window of the person's
   own rhythm, not a count), `TOPIC`, `EVIDENCE_TERMS`, `READING_TERMS` (`0214`), `MEANING` (C-11.2) and `RELATED`
   (Option R, C-7: one hop, either direction, current only). Each door has its own rank and its own technical bound (at
   most 64: a transport and latency bound; a door that fills it is reported to the caller as saturated, never silently),
   and the doors are unioned (at most 384), so no door evicts another door's Reading. C-8's supply becomes
   `record_turn_reading_supply_v2` for one to 384 Readings; Option R's bound of eight referenced Readings is a different
   law and is unchanged. `get_my_reading_context_v2` and supply `v1` leave every role (one read path, one supply path).
   No per-turn model call selects context and no second engine is added.
4. Verified with FAKE providers on synthetic data: the `0215` verifier 8 / 8 on a fresh chain (record §17.2, §17.10);
   A3's four cases (record §18.7; `docs/integrated-context-budget-conflict-resolution-v1.md` A3.6).

### C-11 — Semantic retrieval at scale: pgvector at one configuration, a rank-only meaning door and a complete topic walk (the Product Owner's "Final Corrective Execution & CP-2 Completion" directive §2 – §4 and §10, 2026-12-05; `0216`, `0218`, `0219`; commits `14c4dcad`, `081aa342`, `b8f66f74`, `61602a66`, `22fcacde`)

1. **pgvector at the one approved configuration (`0216`).** `text-embedding-3-small` at **768** dimensions is the only
   configuration for indexing, querying, the configuration identity and the lifecycle. Stored vectors of any other
   configuration are deleted (derived data, re-derived at 768 by the existing work read) and made unstorable by three
   independent laws: the column's typmod, the configuration CHECK and the vector CHECK. `vector` lives in the schema
   `extensions`, never in `public`. `reading_embedding_similarity_v1` keeps its signature and meaning, with pgvector's
   cosine distance as its body; single-precision accumulation is the only change of meaning, stated in `0216`. No
   approximate index: the read is an exact per-owner scan, and any later index is a measured, stated decision. This
   supersedes C-9.5's "`0215` (pgvector)" (pgvector arrived as `0216`) and, by the Product Owner's approval, C-6's "no
   embedding dependency". **Verification is CI's:** the local download was refused by the permission system and the
   Product Owner approved CI-only verification; locally, against a shim, `verify-migration-0216` passes 5 / 7 and its
   P0 / P1 scenarios are NOT RUN (record §18.8). The CI evidence is read once after the push; none is claimed here.
2. **The meaning door is rank-only (`0218`, `get_my_reading_context_v4`).** It returns the `k` nearest current Readings by
   cosine (ties by id); `p_meaning_limit` is 1..64, carried by `READING_MEANING_DOOR_LIMIT`; unset, the door is closed and
   retrieval is exactly the lexical path. There is **no similarity floor**: the 768-dimension calibration found none that
   separates a related Reading from an unrelated one (record §18.3), and the Product Owner forbids a universal threshold;
   `0215`'s `READING_MEANING_MIN_SIMILARITY` is retired and the API refuses to start with it. The door returns `k`
   Readings even when none is related; C-9.4's fusion and C-10's budget decide what reaches the reply, so a larger `k`
   adds candidates and never bypasses the budget, and Luna judges what it is offered — no second model, no second engine.
   **`k = 1` is a PROVISIONAL development calibration result, not the semantic candidate acquisition policy** (the
   Product Owner's clarification, 2026-12-05): the objective that selected it priced noise as if Luna could not judge it,
   and `k = 1` never offers every relevant Reading of a turn that has two. The larger-`k` evidence (offline, record §18.3;
   end to end through the database, the real context assembly and real Luna at `k` = 1 / 8 / 16, record §18.3b) informs
   that decision; the acquisition policy is not decided here. Degradation stays C-9.5's: a missing, failed or timed-out
   query embedding leaves the lexical doors exactly as they were. `0218` also removes the read's dependence on row
   estimates (finding F-3: each door driven from its own bounded source, one primary-key probe per row) and applies
   unchanged with or without `0216`. `v3` leaves every role; `v4` reaches `authenticated` only.
3. **`v4` returns `conversation_started_at`**, the conversation's start instant (`timestamptz`), where `v1` – `v3`
   returned its UTC day, so the API reads it on C-12's clock (commit `081aa342`). `0218`'s deploy guard and verifier pin
   exactly that one column change.
4. **A complete topic walk (`0219`, `get_my_thread_knowledge_v2`; D-CTKL-14).** This closes the CP-2 obligation of C-3.2
   and §5.1 (the offset form is incomplete under changing knowledge). Beside the offset form, a keyset cursor
   `next_after` = `k1.<revision>.<uuid>` over a formation-stable key: the World Semantic Clock revision at which the
   Reading was first bound to the topic, then its id. The two forms are never combined (22023). Both walk the formation
   order, oldest first. Anything that enters the topic after a page was read lands after the cursor, so a keyset walk has
   no duplicate and no miss; the offset form remains incomplete under unbinding. Ownership, bounds and row shape are
   `v1`'s plus `next_after`; there is no permanent cap; `v1` leaves every role. The mobile walk follows `next_after` when
   served, else the offset, never both (commit `d463dd10`).
5. Verified on a fresh disposable chain without `0216`: `0218` 8 / 8, `0219` 7 / 7 (record §18.8).

### C-12 — The person's time zone: one clock for every date the context carries (D-CTKL-05; commits `14c4dcad`, `081aa342`)

1. **The carrier.** One additive header, `X-Qandeel-Time-Zone`, on the typed turn's request and on the live call's
   WebSocket upgrade (the turn body and every `HELLO` version reject unknown keys, so a header is the only carrier safe in
   both deploy orders). It is validated (1 – 64 characters of `[A-Za-z0-9_+-/]`, then the runtime's `Intl`); an absent or
   invalid zone never refuses a turn or a call, and the context then states `timeZone: 'UTC'`. The zone is never logged;
   it sets only the clock the turn's grounded reading context is read in. Instants stay UTC in storage.
2. **The five dates.** `today` is server time read in the zone; `formedOn` and `lastRevisedOn` are the Reading's UTC
   instants read in the zone; `fromConversationOn` is the conversation's start instant (C-11.3) read in the zone; the
   fifth — whatever a Reading describes — is untouched and stays distinct. Four dates, one clock. This replaces C-4.2's
   "UTC" for those three facets and the envelope's fixed `timeZone: 'UTC'`, and C-4.3's "until CP-2 delivers D-CTKL-05";
   it fulfils §5.3.
3. **Not covered, stated.** A Voice Note's turn runs from the transcription worker, which carries no request header, so
   Voice Notes stay on UTC.
4. Verified (record §18.9): reasoning-service specs at 2026-12-03T22:30Z (Cairo 2026-12-04, Los Angeles 2026-12-03,
   UTC); absent and six invalid zones → UTC; controller, gateway (a real WebSocket), engine, connection and mobile specs
   (the header sent, omitted when unavailable, re-sent on reconnect). Negative controls: the zone ignored fails 2 / 5; the
   conversation's day taken as the instant's UTC date fails the Cairo case (1 / 45).

### C-13 — A provider attempt is a success only when the provider said it completed (F-5; the directive's §7; `0217`, commit `ae7084a9`)

1. The settlement follows the provider's own terminal signal. `COMPLETED` and `REFUSED` (completed, the answer being the
   model's own refusal) settle `SUCCEEDED`; `INCOMPLETE`, `PROVIDER_FAILED`, `UNTERMINATED` (the stream ended with no
   terminal event), `CANCELLED`, `TIMED_OUT` and `TRANSPORT_FAILED` settle `FAILED`. `ai_provider_calls` records which
   end it was (`termination`, those eight labels) and whether any answer text reached the caller before it
   (`output_received`; a `FAILED` attempt with output is a partially delivered answer — what was released stands,
   nothing is replayed). Both are content-free and are written through `settle_ai_provider_call_v3` (v2's settlement in
   the one permitted settlement UPDATE, its digest extended, so a replay that disagrees about the end is `PT409`;
   service_role only).
2. The money law is unchanged: usage the provider reported is rated whatever the end, so consumed usage is never
   discarded and a failure is never recorded as a success. `CANCELLED_BEFORE_PROVIDER` carries no termination. A call
   settled before `0217`, or through settle `v1` / `v2` (the historical verifiers, the voice gateway), keeps `NULL`: "not
   recorded", never a guess.
3. This settles record §17.7 F-5 (a stream ended without its terminal event was `SUCCEEDED`). Verified:
   `verify-migration-0217` 6 / 6 on the disposable chain (record §18.1).

### C-14 — The Analysis Execution Architecture: concurrent intelligence execution, ordered and causally safe persistence (`QAN-BL-INTEL-13`; the Product Owner's "Live Intelligence & Analysis Execution Recovery" decision and "Durable Semantic Recovery" clarification, 2026-12-05; `0220`, `0221`, `0222`; commits `78322b63`, `5129a4f7`)

1. **Why.** The analysis-backlog investigation (record §18.6, commit `ea84938d`) found that a long live call diverged
   whatever the instance count, the dominant cause being the post-response work held under the `0191` session lease (its
   M1 question). The Product Owner's approved direction: "never hold an exclusive session lease throughout a provider
   request; revalidate before applying". After `0220`'s first form a modelled 30-minute call still diverged (25 of 151
   turns never completed, p50 lag 912 s: every clock-advancing post-response write waited behind the call-analysis
   worker's whole-item lease); exact-input revalidation (item 3) removed that cause.
2. **Post-response holds only the shared permit.** One post-response delivery takes ONE shared background permit (L2,
   A1 §3, unchanged) and NO session semantic lease — neither for the delivery nor for a write — so no session lease is
   held across its provider computation. A permit not granted leaves the delivery unstarted and it is retried in-process:
   delayed, never cancelled, never dropped. The short session write lease that `0220` first carried, the API module
   `session-write-lease.ts` and its seven wrappers were retired before ever shipping (commit `5129a4f7`). Post-response
   captures and analysis commits still serialize on the Session clock row lock, in today's lock order: the short right to
   modify.
3. **An analysis commit revalidates exactly its inputs (`0222`).** `commit_conversation_units_call_half_v2` and
   `commit_finalized_exchange_with_full_semantic_chain_v2` compare `current_sp` and the world Thread identity version,
   never the Same-SP event sequence; every other refusal (identity, head of order, `SEMANTIC_ITEM_ABANDONED`, `PARTIAL`,
   `REPLAY`, the predecessor and relation refusals), the lock order (the Session clock row first) and the returned row
   are `v1`'s byte for byte. The evidence: the worker's analysis reads only turns, prior units, focus candidates, prior
   meanings and attention history, Thread focus bindings and lifecycle history and the current Live Focus (versioned by
   `current_sp`), Thread identity dossiers and known Threads (versioned by the identity version), and topic relations
   (written only by `server_record_thread_semantic_knowledge_v1` on the live-focus path); it never reads Memories,
   Readings, Hypotheses, Confidence, information gaps or Retrieval Keys. The seven post-response write RPCs reserve a
   Same-SP slot at the open head and move only `same_sp_event_sequence`, which orders events inside the open SP and is
   never a Moment (`0065`); a unit commit allocates its SPs from the locked clock at commit time. A STALE refusal caused
   only by post-response events was therefore a **false conflict** — a paid re-evaluation of an unchanged context; a
   second one a counted provider failure; three a `PROVIDER_FREE` unit, lost live knowledge — inherited from the
   pre-`0072` focus-token design. The text path gains the same fix: a written exchange's final commit is no longer
   refused by post-response advances. **The writer census is the guard:** `0222`'s deploy guard derives, from the
   catalogue, every function that writes an analysis-context table and every function that reaches one, and requires
   both to equal the declared lists, which contain no post-response function. **The constraint on every future change:**
   any knowledge that ever enters a segmentation, focus, Thread or continuity prompt must carry its own version, checked
   by these commits at commit time; a new writer fails the guard (and `verify-migration-0222`) until its version is added.
   The `v1` coordinators are revoked from every role and kept only for the pinned provenance verifiers (supersession
   discipline).
4. **The worker keeps its claim-time lease.** The call-analysis worker still holds the `0191` session lease from its
   claim, one worker per session, serial by contract: it is now only the session's analysis-order right to compute, and
   no knowledge writer waits on it. It is kept so that a second instance's worker cannot read the next item before the
   previous item's topic relations land. The stale-refusal policy (a second stale is a provider failure, three make the
   unit `PROVIDER_FREE`) is unchanged and now counts only genuine staleness.
5. **Readiness before acquire (`0220`, `server_post_response_readiness_v1`, service_role only).** Before the `0022`
   ledger acquire the consumer asks for the source exchange's frontier, in four states: `ESTABLISHED` (the `0072` causal
   frontier predicate holds); `PENDING` (it does not, and a call-analysis queue item of the exchange is alive —
   `PENDING`, `CLAIMED`, `RETRY_WAIT` or `PARKED` — durable work that resolves to `ESTABLISHED` or `NEVER`: wait, no
   ceiling); `NOT_ESTABLISHED` (nothing durable pending: wait, recovered at the ceiling, item 7); `NEVER` (no item alive and
   one `ABANDONED_INTEGRITY`). It also asks for the **per-user predecessor**: the earliest earlier turn of the same
   person, in any Session, in the durable turn order `conversation_turns (created_at, id)`, that has a
   `ConversationTurnCompleted` outbox row created at or after `0220`'s **ordering epoch** (an immutable constant recorded
   once at migration time, not a time threshold) and whose execution is `RUNNING` (whatever its outbox status) or absent
   while its row is not `QUARANTINED`; a terminal execution never counts. This is the cross-instance order of one
   person's executions. A delivery that is not ready acquires nothing and **consumes no attempt**: it stays held and
   refreshed (F-7, §5.11) and is re-checked with a bounded backoff (500 ms doubling to 8 s), at once when a local dispatch
   of the same person finishes. On `NEVER` the execution runs every frontier-independent stage as today and candidate
   generation ends `SKIPPED` with the new outcome `FRONTIER_NOT_ESTABLISHED` (stage `FRONTIER_NEVER`) instead of a
   `MAX_ATTEMPTS` quarantine. Stated, not hidden: across two concurrent Sessions of one person, a later turn whose reply
   completes first may be analysed first, at its real acquisition time.
6. **Bounded, fair concurrency.** The consumer runs up to `POST_RESPONSE_CONCURRENCY` dispatches at once (default 4,
   bounded 1..16), at most one per person per process (the person's lane), serving the ready lanes round-robin and
   holding at most `POST_RESPONSE_HOLD_LIMIT` entries (default 64, bounded 8..256; it replaced a hold of twice the
   concurrency, commit `cfa84703`), at most `POST_RESPONSE_USER_HOLD_LIMIT` of them for one person (default 4, bounded
   1..32: over it, the person's newest entry that no other held entry of theirs waits on is let go, not acknowledged, and
   returns through the 30 s reclaim); a lane runs its first ready entry, so an event published out of order never
   waits behind its own successor. When a dispatch's owner has acknowledged it, it publishes the person's id on
   `qandeel:post-response:lane-done:v1` (best effort, a user UUID only), which wakes that person's successor on any
   instance; the backoff stays the fallback. The heartbeat refreshes every held entry in one fenced round trip. The deadlock valve: when the hold is full and every held entry waits, the newest held
   entry whose pending predecessor is not held by this process is let go (not acknowledged; reclaimed after the 30 s
   window); an entry waiting on its frontier, or on a predecessor held here, is never let go. A non-terminal dispatch or a failure is retried in-process after a fixed 30 s, so a genuine failure still
   quarantines at its fifth attempt after today's 120 s window, never sooner. The shared permits still bound real
   provider work across instances.
7. **Durable semantic recovery (`0221`).** A typed exchange whose in-request establishment fails becomes a call-less
   `EXCHANGE` item of the existing `voice_private.call_analysis_queue`, run by the existing call-analysis worker through
   the same `establishExchange` the written path uses (no second engine), so it is recovered even when the person sends no
   further message or closes the app. `server_enqueue_text_exchange_recovery_v1` answers `ENQUEUED`, `ALREADY_QUEUED`,
   `ALREADY_ESTABLISHED` (nothing queued, nothing paid again) or `IN_PROGRESS` (another live work lease of the Session
   exists); it is called by the request whose establishment failed and by the consumer when a `NOT_ESTABLISHED` wait
   crosses `POST_RESPONSE_FRONTIER_WAIT_CEILING_MS` (default 150 000 ms, today's give-up point), which asks once per
   crossing and **keeps waiting** — the ceiling ends nothing. Each item's attempt count is seeded from its own paid-failure
   history, so the request and the worker share **one bound of three paid attempts**; an exchange that precedes the
   Session's latest analysed turn (`0210`'s STRANDED rule) is queued provider-free. An integrity failure confirmed twice
   ends `ABANDONED_INTEGRITY`, which readiness reports as `NEVER`; the head skips abandoned items, so a permanently blocked
   exchange never blocks later knowledge. `PARKED` (an unreachable provider, the daily budget) counts as `PENDING`:
   dependency waiting, retried unpaid (a stated residual: during a long outage a person's post-response chain waits). A
   request whose establishment failed but was durably queued answers like the existing deferral (200, the reply, no
   temporal) instead of 503 — a user-visible change, stated. A recovered exchange commits at its real, later instant at
   the clock's current position: no backdating; Replay shows when the understanding happened. A call in progress is never
   appended to. Stated residuals: with Redis disabled the consumer's safety net is absent (the request's own enqueue
   remains); a rare enqueue-instant race can cost at most one extra paid request, and batch ids prevent duplicate
   knowledge.
8. **A governance constraint on retention.** No migration and no API path purges `runtime_event_outbox` today. A future
   outbox retention purge must keep every `ConversationTurnCompleted` row whose execution is absent or `RUNNING`; were
   such a row purged, its turn would silently stop counting as a predecessor.
9. **A defect fixed at its source.** `0220` forward-replaces `background_reevaluate_withdrawn_hypothesis_evidence_v2` (same
   signature, owner and grants) so that it begins the Session capture only when its core is about to write, as `0213`'s
   own rule says; since `0213` it had advanced the clock on every dispatch, text Sessions included.
10. **What C-14 does not change.** GPT-6 Luna; `medium` effort and the 10 s timeout of candidate generation;
    `LIVE_ATTENTION`; the Adaptive Knowledge Context (C-10); hybrid retrieval (C-9, C-11); the `0022` ledger's semantics
    beyond one outcome code and its pairing (§3); the immutable causal frontier; Same-SP anchoring at the live head at
    commit; the live reply path (no call is added to it); `0191`'s policy constants and queue order beyond `0221`'s
    call-less items. No automatic DeepSeek fallback, no caps, no dropped turns.
    Concurrency inside one execution (the design's M2) is not implemented.
11. **Evidence.** Recorded in the commit messages: fresh-chain verifiers `0220` 10 / 10, `0221` 13 / 13 and
    `verify-migration-0222` 11 / 11 with its embedded negative controls; after `0222`, fresh-chain verifiers 211 / 213
    (`0133` needs `psql`; `0216` needs pgvector, CI only), database tests 1358 / 1358, the root contract suite
    1968 / 1968, API Jest 376 suites (8461 passed, 1 skipped), the type check clean. Modelled before → after `0222`
    (deterministic model; the production consumer class, FAKE providers): the 30-minute live call (151 turns) from 25
    never completed and p50 912 s to 151 / 151 completed, p50 42.9 s, at most 7 outstanding, 0 stale refusals and 0 paid
    re-evaluations; a 229-turn live session from 82 not completed to 229 / 229 (p50 45.8 s); the counterfactual without a
    lease under the `v1` rule left 50 not completed with 186 false stale refusals. **The measurement that decides
    `QAN-BL-INTEL-13` is recorded in the record §18.11**; no device or real-provider proof of C-14 is claimed here.

### C-15 — A later message may act on a Memory by source order, not by acquisition time (`QAN-BL-INTEL-13`, AEA-DESIGN-v1 Addendum E; `0223`, commit `8be1a675`)

1. **The defect.** `complete_post_response_personal_capture_v4` (`0186`) lets a capture forget, correct, end, confirm or
   restate only a Memory whose ACQUISITION time is earlier than the capture's SOURCE TURN time
   (`m.created_at < source_row.created_at`) and skips every other proposed operation silently, while
   `background_known_memories_v2` shows those Memories to the provider. Under C-14's ordered backlog the next message
   routinely exists before the earlier turn's Memory is acquired, so a negation is shown, proposed and silently lost: the
   integrity scenario "intention then negation" left the first Memory `ACTIVE` with the capture recording no
   understanding, where the same conversation without a backlog superseded or corrected it. Latent since `0173` for fast
   typists; the backlog makes it routine. Request-path commands and `background_record_memory_v1` (turn order) are
   unaffected.
2. **The rule (`0223_cross_topic_knowledge_links_01_capture_source_order_v1.sql`).** A capture may act on a Memory whose
   ORIGIN precedes the capture's source turn in source-event order — turn order for a turn origin, the origin's source
   instant otherwise — never by when QANDEEL acquired it: the directive's distinction between source-event time and
   knowledge-acquisition time, applied to corrections. One internal rule is shared by the known-memories read and the
   write, so what the provider is shown is exactly what it may act on; a proposed operation that is skipped becomes
   visible (content-free). It restores correctness with no trade-off.
3. **Verified locally (commit `8be1a675`).** `verify-migration-0223` 9 / 9 with its negative controls N1 / N2, and the
   integrity verifier's S1 / S1c (intention then negation, both orders reach the same outcome), on a fresh chain; recorded
   in the record §18.11. Not yet verified in CI.

### C-16 — A genuinely interrupted post-response effect is recovered once, by its current owner, never blindly (`QAN-BL-INTEL-13`; record §18.11.7 criterion 7, §18.11.8 Q2; the Product Owner's TASK 6 Final Consolidated Completion directive, 2026-12-05/06; `0224`, commits `26150af8` – `ca76cccf`)

1. **Why.** A delivery that died, stalled past the reclaim window or lost its provider or database round trip after a
   durable claim left the effect `CLAIMED`, and the next delivery quarantined the whole execution `INDETERMINATE_EFFECT`,
   so every later effect of that turn was never produced (about two turns of knowledge per fault, MODELLED, record
   §18.11.7). The `0022` ledger did not know which delivery held a claim, so a re-claim could have let a stale delivery
   complete after a newer one took over.
2. **Only a genuine interruption is recovered.** Recoverable: the process died or stalled (the next delivery finds the
   effect `CLAIMED`); the provider's typed `TIMEOUT` or `UNAVAILABLE` (the adapters' own transient classification, never a
   refused credential or an exhausted balance); the AI-COST accounting unavailable before any request; a lost Data API
   round trip (`PostResponseDatabaseError` `UNAVAILABLE`: the fetch threw, HTTP 408 / 429 / 502 / 503 / 504, a 5xx with no
   code, SQLSTATE class `08` / `53` / `57P`, `57014`, `55P03`, `40001`, `40P01`, `PGRST000` – `PGRST003`). Terminal at
   once, at the effect's own stage, with **no second request**: a provider's `INVALID_STRUCTURED_OUTPUT` or
   `PROVIDER_ERROR`; any database refusal (`22023`, `55000`, any 4xx); a malformed answer; a validation failure; any
   untyped error — for Intent, Association, Candidate, Hypothesis persistence, Understanding capture and `MEMORY_WRITE`
   alike. The decision is made from the typed errors the providers and the Data API boundary already produce
   (`isRecoverableInterruption`), never from message text. Intent extraction already maps every provider failure to a
   durable `NOT_AUTHORIZED`, so what can interrupt Intent is its own lost round trip.
3. **The fence (an owner guard, not a revocation).** The owner of a `RUNNING` execution is its latest acquirer, numbered by
   `0022` / `0220`'s unchanged acquire (`attempt_count`); that number is the epoch, and no new identity is invented. The
   application acquires through `acquire_post_response_intelligence_execution_v2`, which runs the unchanged acquire and
   marks the execution **fenced**. On a fenced execution nothing changes the execution's state, stage or outcome, writes
   one of its effects, its `MEMORY_WRITE` attribution or its Reading proposals unless the current owner holds the fence
   inside a fenced command; the unchanged `v1` surface (claim, completions, finish, managed commands, the Memory writer)
   answers `55000 POST_RESPONSE_EXECUTION_FENCED` / `POST_RESPONSE_EFFECT_FENCED`. Every fenced command is a thin `v2`
   wrapper (capture `v5`) that takes the caller's attempt and proceeds, under the execution row lock, only while the
   execution is `RUNNING`, the attempt is current and, for an effect, the effect is `CLAIMED` by that attempt; a stale
   delivery gets the existing lost-race answer (`false`, `NO_OP` or `OWNER_FENCED`). Every earlier body, grant and md5 pin is
   unchanged.
   - **Rolling deploy.** An execution acquired through `v1` stays unfenced with the pre-`0224` semantics, so old code on
     its own executions works unchanged. Once new code has acquired an execution, an old-code instance that joins it is
     shut out of every write (`55000`, its delivery not acknowledged and redelivered): it can consume one delivery attempt,
     never complete, finish or write. New code never acquires through `v1`. The `v1` grants are kept because the earlier
     verifiers run those bodies and because revoking them would strand an old instance mid-deploy; their retirement is
     `QAN-BL-INTEL-16`.
   - **Limits, stated.** The owner token is a transaction-local setting: the guards stop honest stale code, not a hostile
     `service_role` session on a direct SQL connection (one PostgREST request is one transaction and cannot forge it). The
     epoch saturates with `0022`'s cap (`LEAST(attempt_count + 1, 5)`), so an interrupted execution at its fifth delivery
     ends `EFFECT_RECOVERY` instead of recovering.
   - **Deliberately unfenced.** Each is idempotent, re-derives its rows from committed facts only and writes no effect row
     and no execution state, so a stale caller produces exactly what the owner would: the `0220` withdrawn-evidence
     maintenance (`background_reevaluate_withdrawn_hypothesis_evidence_v2`), the `0072` subject-grounding universe build,
     and the Information Gap synchronization, whose application entry point stays QIR-006's
     `sync_post_response_information_gaps_v1` (an earlier draft's fenced overload was retired: one engine).
4. **The bound.** The current owner may take over a `CLAIMED` effect left by an earlier attempt **once**. A provider effect
   re-runs its ONE request through QIR-005's recovery slot and the AI-COST accounting (a new attempt row);
   `HYPOTHESIS_PERSISTENCE`, one atomic command, re-runs free. The recovery budget is the size of the v2 provider registry,
   derived, never a literal. The slot is spent when the durable re-claim succeeds, whether or not a request then leaves
   (the records cannot tell durably whether a request left before a crash), so the bound is one re-claim per effect: at
   most two requests per effect per execution, and the AI-COST rows record exactly what was emitted. A second interruption
   of the same effect answers `RECOVERY_EXHAUSTED`, and the execution ends `QUARANTINED / INDETERMINATE_EFFECT` at
   `<EFFECT>_RECOVERY_EXHAUSTED`. A claim that cannot be attributed to exactly one earlier attempt keeps the
   `EFFECT_RECOVERY` quarantine. A `CANDIDATE_PROVIDER` re-claim removes the interrupted plan's `0213` / `0214` Reading
   proposals; the re-run proposes its own.
5. **`MEMORY_WRITE` is never replayed blindly; the canonical standing decides.** `0152` commits the Memory and its
   attribution in one transaction. With no attribution the effect did not commit: it is re-claimed once and the writer
   re-runs, re-checking the person's state at its own commit (`SUPERSEDED_BY_LATER_COMMAND`, `EQUIVALENT_EXISTS`, the
   command turn). With an attribution it completes now from the Memory's standing as the one canonical engine states it,
   `personal_evidence_standing_v1`: `CURRENT` → `FRESH_EVIDENCE_CREATED`; `WITHDRAWN`, `CORRECTED`, `LAPSED`, `NOT_SELF`,
   `UNATTRIBUTED` or another value → `NO_FRESH_EVIDENCE`, the engine's own value recorded. A forgotten Memory is therefore
   never handed out as fresh Evidence; an `ENDED` Memory stays `CURRENT`, as on the fresh path and for every evidence
   reader.
6. **Exhaustion is observable and recoverable.** At the terminal one content-free operational counter (domain
   `POST_RESPONSE_EFFECT_RECOVERY`, the effect key, outcome `exhausted`; `reclaimed` on each recovery) stands beside the
   durable stage; no user, turn or content field. `redrive_post_response_recovery_v1(execution_id, command_id)`
   (`service_role` only, audited in `post_response_intelligence_recovery_redrives`, idempotent by command id) grants exactly
   one further bounded recovery: it reopens the execution (`RUNNING`, stage `RECOVERY_REDRIVEN`) under the same epoch and
   re-arms its outbox event, and the next delivery re-claims under the fence as any recovery does. It answers `REDRIVEN`,
   `ALREADY_REDRIVEN`, `NOT_EXHAUSTED`, `DELIVERY_CEILING` (the next delivery would reach the fifth attempt) or
   `EVENT_NOT_REDELIVERABLE`; a command id reused for another execution raises `22023`; at most two re-drives per
   execution. **There is no automatic re-drive**; adding one is a Product Owner question (record §19.12).
7. **What C-16 does not change.** GPT-6 Luna, the 10 s HCG, `LIVE_ATTENTION`, the AKC, hybrid retrieval, Option R and the
   knowledge writers; Same-SP (every write is the existing writer's, at its own commit); Replay, F-5, F-7, `0220`, `0221`,
   `0222`, `0223`; QIR-006's synchronization entry point; QIR-005's per-execution budget, its per-effect central law (gate →
   durable claim → spend → one transport, inline at each effect), the no-refund rule and the no-M2 rule. The `0022`
   tables, CHECKs and outcome domain are unchanged.
8. **Verified locally (record §19.2).** `verify-migration-0224` 39 / 39 with N1 – N7 (LOCAL REAL; re-run by the independent
   reviewer); the AEA integrity verifier 24 / 24 with S9a – S9e and N5 – N7 (LOCAL REAL); the dispatcher spec 252 / 252 and
   the consecutive-turns proof 10 / 10 (MODELLED), with in-place negative controls. Not yet verified in CI.

### C-17 — The analysis claim is fenced, renewed and ordered; an unpaid parked item resumes at the first probe after an outage (`QAN-BL-INTEL-13`; record §18.11.8 Q3 – Q5 and Q7; the Product Owner's TASK 6 Final Consolidated Completion directive; `0225`, `0226`, commits `11cb5a54` – `cad79f92`)

1. **Why.** The directive's bar for a narrow execution-claim lease: it prevents duplicates, preserves causal order, does
   not block independent writes, supports fencing, heartbeat and transfer, and cannot let a stale worker commit. Round 1
   (LOCAL REAL, two connections) found the claim short of it: a worker whose claim had lapsed and moved could still commit
   once when its inputs were current (the settlement was token-fenced, the commit only by its inputs); the 120 s item lease
   was never renewed; and a written exchange could commit while an earlier item of its session held the head of the order
   (REACHABLE: the request's deferral releases its lock before the provider calls, and the S3 sweep of an ended call can
   queue an earlier item first). C-14.4's reading of D-3 is corrected here, not left to the Product Owner.
2. **The fenced commits (`0226`).** `server_commit_call_analysis_half_v1` and `server_commit_finalized_exchange_v1` wrap
   `0222`'s `v2` coordinators, which are never edited (C-14.3 stands byte for byte). Each takes the Session clock row first
   (the lock order is unchanged), then runs `voice_private.call_analysis_commit_fence_v1` (no role executes it), then calls
   `v2` in the same transaction. The fence refuses `CALL_ANALYSIS_NOT_HOLDER` (`55000`, nothing written) unless the item is
   settled (`COMPLETE` or `ABANDONED`: `v2` replays or refuses on its own terms) or the caller holds its live claim
   (`CLAIMED`, the same token, `lease_until` in the future). A written request, which holds no token, may commit only an
   exchange the order does not hold. The application calls only the wrappers; the worker carries its claim token from the
   claim to the commit (half, exchange and replay).
3. **The heartbeat.** `server_renew_call_analysis_claim_v1` extends the item lease, and the session lease it holds, to now
   + 120 s, never accumulating, and only while the caller holds a live claim (`RENEWED`; otherwise `LOST` — a lapsed claim is
   never revived and stays transferable — or `NOT_FOUND`). The worker beats every 30 s while it processes an item: one
   short statement, no lock or transaction held between beats; it stops at the first `LOST` and at the claim bound, after
   which the claim lapses into transfer. The bound is derived from the configured timeouts of one item's whole provider
   chain (no literal; 6,164 s with the defaults). The worker stops, and awaits, the heartbeat before it settles, and
   `0225`'s settlement locks the lease before the item, so renewal and settlement take the same order (no deadlock). A
   `NOT_HOLDER` after a provider attempt is counted as that attempt's failure (`CALL_ANALYSIS_CLAIM_LOST` recorded), never
   refunded; a `NOT_HOLDER` before any provider attempt is still released uncounted. No session lease or lock spans the provider call.
4. **The head of order for a written exchange.** When the exchange would be written, the wrapper refuses
   `EXCHANGE_OUT_OF_ORDER` (`55000`, nothing written) if the session's head is another open item (items without a call
   are ordered by their user turn); a replay is never
   refused. On the worker path a refusal is an order refusal, released uncounted; on the request path it is handed to the
   durable order (`0221`), which answers `PENDING`.
5. **The written answer (B5; supersedes C-14.7's "answers like the existing deferral (200, the reply, no temporal)").**
   Every completed typed pair states `semanticEstablishment` `COMPLETED` or `PENDING`. It is a success (201, the route's
   existing status) only when the analysis is durably owned — established, deferred or queued; otherwise 503. The phone
   reads it, shows the reply, re-sends nothing and reports the pending analysis to its catch-up; the idempotent replay
   answers by the queued item's real state with zero provider calls: `COMPLETE` replays the stored analysis (`COMPLETED`),
   `ABANDONED_INTEGRITY` answers `ABANDONED` (final; the phone waits for nothing), and only a genuinely open item answers
   `PENDING` (`0226`'s `server_read_text_exchange_analysis_state_v1`, `service_role` only).
6. **The unpaid parked backoff (`0225`; C-14.7's `PARKED`).** An item parked for an unpaid class (`PROVIDER_UNREACHABLE`,
   `DEFERRED`, `TRANSPORT`) keeps the bounded retries' own doubling, capped at `0191`'s 300 s parked delay, instead of
   `0221`'s fixed 300 s; a paid class still parks the fixed 300 s. Waiting before the next attempt is `WAITING`; each probe
   is a claim inside `0191`'s existing daily attempt budget (charged to it, not exempted: a probe cannot be proven unpaid
   at settlement); nothing is added to the paid bound. After a provider commit the worker wakes parked unpaid items
   (`0225`'s `server_wake_recovered_call_analysis_v1`): each item at most once in its life, at most one signal per scan
   interval, bounded by the scan limit, no new number. No ceiling is added: a ceiling would drop or coalesce analysis. `PARKED` stays `PENDING` for readiness.
7. **Visible waiting.** The consumer counts each readiness wait when it starts (`wait_started_<reason>`); the worker host
   counts every settlement by the queue state it left (`CALL_ANALYSIS settle <state>`, `parked` among them) and every
   stopped heartbeat (`claim_heartbeat lost | bound_reached`), content-free.
8. **The consumer (refines C-14.6).** The per-person share of the hold (`POST_RESPONSE_USER_HOLD_LIMIT`) applies only when
   the hold is full; below capacity no entry is let go to the 30 s reclaim. The defaults (hold 64, share 4) are derived by
   the measured sweep (record §19.3). When a worker-owned item settles `COMPLETE` or `ABANDONED_INTEGRITY`, the worker host
   publishes the person's id on `qandeel:post-response:lane-done:v1` (best effort; the readiness backoff stays the
   fallback).
9. **What C-17 does not change.** `0222`'s exact-input revalidation and its writer census (restated by `0226`'s post-guard
   with exactly the two wrappers added); `0191`'s queue order, daily budget, L5 and `RELEASE` refunds; `0221`'s one bound of
   three paid attempts; the reply path; Luna and every intelligence setting. M2 is not implemented (QIR-005 §5.2 binds).
10. **Verified locally (record §19.3).** `verify-migration-0226` 8 / 8 with N1 – N3 and `verify-migration-0225` 7 / 7 with
    its negative control (LOCAL REAL); the two-connection lease proof (LOCAL REAL); the measurement report v2 (MODELLED).
    The independent review's findings and their round-3 state are the record's §19.3 table: round 3 settles the
    lease before the item and stops the heartbeat before settlement (no `40P01`), orders call-less exchanges by their user
    turn, answers a queued exchange by its real state (`ABANDONED` added), derives the claim bound from the configured
    timeouts and counts a `NOT_HOLDER` after a paid attempt, and adds `0225`'s one-time recovery wake of a parked unpaid
    item after a provider commit (no new quota; unpaid probes stay inside `0191`'s daily budget). Stated residuals:
    `0222`'s `v2` stays `service_role`-executable for the pinned verifiers (`QAN-BL-INTEL-16`); T7 at LIVE-60
    (`QAN-BL-INTEL-14`). Not yet verified in CI.

### C-18 — The meaning door separates breadth from supply and has no `k`; it stays closed unless an operator opens it (record §18.11.8 Q6; the Product Owner's TASK 6 Final Consolidated Completion directive: no universal fixed `k`; `0227`, `get_my_reading_context_v5`, commits `2531d534` – `1e2257cb`)

*Retained by the Product Owner (2026-12-06). C-20.7 amends its door default (C-18.1, C-18.5) and its fusion (C-18.2); the text
below is kept as written.*

1. **Supersedes C-11.2's rank-only door with a limit.** C-11.2 read: "It returns the `k` nearest current Readings by
   cosine (ties by id); `p_meaning_limit` is 1..64, carried by `READING_MEANING_DOOR_LIMIT`; unset, the door is closed".
   From `0227` the door has no `k`, and it is **closed unless an operator opens it**: `READING_MEANING_DOOR=open|closed`,
   unset meaning closed, any other value stopping the API. Closed, no turn is embedded and retrieval is exactly the lexical
   path (state `UNCALIBRATED`), as `0218` was with `READING_MEANING_DOOR_LIMIT` unset. `READING_MEANING_DOOR_LIMIT` and
   `READING_MEANING_MIN_SIMILARITY` are retired: the API refuses to start with either. In one line: from "a limit set =
   open, `k` = the limit" to "the gate open = open; no `k`".
2. **Open, the turn's words are embedded once and the door:**
   - **considers** the person's nearest current Readings up to the door bound every door shares (64; the breadth);
   - **offers** on its own only those whose margin over the person's own similarity distribution for the turn,
     `(s − mean) / population sd` over all the person's scored current Readings, reaches `sqrt(2 ln n)`; when none does,
     the single nearest (the supply). "No spread" is decided exactly (`max = min`), so identical vectors offer only the
     smallest id;
   - lets a considered Reading that is not offered reach the reply only when another door brings it, where it carries its
     meaning rank as rank-fusion corroboration; the API refuses a meaning-only, not-offered row. Only offered Readings seed
     Option R;
   - reports its saturation (`meaning_scored`, n) when the person has more scored Readings than the bound.
   C-9.4's fusion and C-10's budget still decide what reaches the reply; there is no similarity floor; Luna judges what it is
   offered; C-9.5's degradation stands.
3. **The statistic, stated exactly.** `sqrt(2 ln n)` is the universal threshold, the asymptotic upper envelope of the
   maximum of n Gaussian background draws (not their expected maximum). It is a heuristic for similarities that are not
   Gaussian and whose background contains the relevant Readings (masking, a known limitation). It was chosen because at
   the corpus's n = 170 it coincides with the TRAIN-fitted Z(3.25); its scaling with n is not validated. In practice the
   rule behaves like `k ≈ 1.2`: HELD-OUT gold recall 0.714 against 0.690 for `k = 1` (within noise), 1.34 Readings offered
   per turn, 1.33 against 1.00 on unrelated turns (record §19.4). The multi-gold, no-lexical-overlap depth that `k = 8 / 16`
   reached is not obtained by similarity: corroboration from a topic-sibling door or Retrieval Keys is an open design
   question (`QAN-BL-INTEL-20`).
4. **Grants and deploy.** `v5` reaches `authenticated` only; `v4` is revoked from every role in the same migration, the
   pattern of `0214` / `0215` / `0218` / `0219`: an API process still on `v4` fails closed (`42501`) until it is redeployed
   and never reads another person's data.
5. **Cost (AI-COST-01, §3).** Open, every reply turn with words makes one accounted `text-embedding-3-small` call (family
   `READING_RETRIEVAL_EMBEDDING`, under the reply's attribution, bounded by `READING_EMBEDDING_QUERY_TIMEOUT_MS`, about 10 –
   40 input tokens); closed, none. `0227` adds no LLM call (about +25 A3 tokens per turn against `k = 1`, LOCAL REAL).
6. **Evidence (record §19.4).** `verify-migration-0227` 16 / 16 with N1 – N4; the database equals the oracle on 140 / 140
   queries; `0214`, `0215`, `0218` (re-anchored) and `0219` pass (LOCAL REAL). The paid usefulness run (REAL PROVIDER, n = 19
   changed turns, one run, a blind rubric): no measurable change in usefulness to Luna and no false association (USD
   0.017601). Whether to keep this rule, measure a stricter variant offline first, or revert to the nearest alone is the
   Product Owner's (PO-C6). Not yet verified in CI; `0216`'s pgvector parts are CI's.

### C-19 — CANDIDATE — binds only if the Product Owner approves it at merge: a compound Memory follows its atomic facts, and a corrected name carries its verified label (record §19.5; PO-D1 – PO-D9; `0228`, capture `v6`; integrated as a candidate, review Y applied in D's round 3, `e5645d3c`)

*ADOPTED by the Product Owner (2026-12-06, "adopt 0228 and fix its residuals"; C-20.1). The candidate wording below is
historical: C-19 binds on merge, and its residuals of item 4 are answered by `0229` (C-20.2, C-20.5) or accepted (record
§20.5).*

**This rule is a candidate. It is not part of what this amendment binds on merge unless the Product Owner approves it
explicitly at merge; until then S8A-03 CP2 :650, :656, :719 and :797 – :798 stand as written and the defects D-1 / D-2 stay
open (`QAN-BL-INTEL-17`).**

1. **Why.** Task 6's memory proof (record §19.5) showed two defects reaching Luna. D-1: the deterministic Memory Write
   Evaluator's clause-joined compound Memory survives a confirmed forget or correct of the capture's atomic copy (the
   S8A-03 CP2 residual recorded there as "a finding only"). D-2: a capture CORRECT copies the old person label beside the
   corrected name (S8A-03 CP2 :656, "keeps its owner and person label").
2. **D-1, coverage + follow (not retirement at capture).** Retiring the compound when the capture records its facts is
   unsafe: the compound is MEMORY_WRITE's fresh Evidence for the turn and the capture runs before Association, so a
   retired compound reads `CORRECTED` and is canonically ineligible (proved LOCAL REAL, D1-F). Instead:
   - **cover (verbatim, conservative):** the capture command records that the same execution's deterministic Memory is
     covered when its equivalence-key words (`0151`, edge punctuation stripped) are exactly an in-order tiling by at least
     two distinct contiguous whole-word parts of at least two words each, each equal to the words of one `ACTIVE` atomic
     fact the capture recorded in the same execution or an earlier Memory the capture restated or confirmed (its durable
     `updatedMemoryIds`); «و» joins only at a part boundary (as a standalone «و» / "and" or the first word's prefix); a
     negated part only ends the compound; no part is as long as the compound. No paraphrase, synonym, stemming or threshold;
   - **follow:** when a covering fact is forgotten (from `ACTIVE` or `DISABLED`), disabled or corrected by the person's own
     act, the compound follows in the same transaction with the same meaning (`DELETED` → `FORGOTTEN`, `DISABLED` →
     `DISABLED`, `SUPERSEDED` → `CORRECTED`, status only; a `DISABLED` compound is forgotten with its fact); dispositions
     are keyed by (compound, disposition); nothing moves while another `ACTIVE` Memory of the person holds the same fact. A
     correction of the compound and of its covering fact in one capture gives one result in either order: the compound's
     own correction is subsumed and the disposition records the cause. A database rule on the
     status change, so it holds for every writer;
   - records `memory_compound_coverages` and `memory_compound_dispositions` (owner-only, immutable, no client grant,
     cascading on governed erasure).
3. **D-2, the verified label.** A correction may carry a `personName` / `personRelation` verified by the same rule as a new
   item's label (grounded in the person's words; a SELF fact never carries one; on a voice turn `0186`'s E11 rule — a label
   that fails it is not accepted and the correction still applies). Given, the successor's label is that name / relation;
   not given, the old label is copied except a stale name (the relation is). A name is stale, and never the label whether
   given or copied, when the new words do not affirm it and the old words held it, or when the new words or the message
   only negate it («لينا مش ليلى»); nothing left, no label. Capture `v6`
   (`complete_post_response_personal_capture_v6`, `p_correct_person_names`, `p_correct_person_relations`) is C-16's fenced
   wrapper of `v4` (it keeps `0223`'s source order by calling `v4`); `v5` is retired in the adopting change.
4. **What stays a finding if adopted.** A compound the person picks directly in a memory-control clarification is settled
   alone (the clarification should prefer the atomic fact); `ENDED` is not propagated to a compound; a paraphrased clause,
   or an OTHER fact `v4` skips as already known, covers nothing; one clause's change withdraws the whole compound Evidence,
   untouched clauses included (PO-D7); compounds written before `0228` are not backfilled (PO-D8); a foreground correction of
   an OTHER Memory still leaves no label (PO-D9); the evaluator's patterns are unchanged. Provider, prompt and schema: unchanged.
5. **Evidence (LOCAL REAL, on the integrated head).** `0228` only creates (it replaces no function and no `0224` object).
   `verify-migration-0228` 29 / 29 with negative controls N1 – N9 and two in-place reverts failing exactly the expected
   scenarios; `verify-0224` 42 / 42, `verify-0223` 9 / 9, the AEA integrity verifier and the truth-maintenance contract
   pass; Jest (type-checked) 41 / 41 suites; M's proof run 154 / 154, restart 157 / 157.

### C-20 — The Final Product Outcome Correction and Task 6 closure: C-16, C-17 and C-19 adopted; `0229`, `0230`, `0231`; bounded automatic recovery; the contracts that blocked the outcomes amended (the Product Owner's "TASK 6 — Final Product Outcome Correction", "Final Scope Freeze" and latest direction, 2026-12-06; record §20)

The Product Owner set three outcomes: Qandeel knows its user; it recovers and does not wait unnecessarily; integrated
acceptance with real Luna. A reasonable margin of non-critical error is accepted (the Final Scope Freeze). This rule records
what binds on merge. The evidence is record §20.

1. **Adopted.** These are no longer candidate wording; each binds on merge.
   - **C-16 (`0224`) and C-17 (`0225`, `0226`)**, by the Product Owner's "adopt C-16 and C-17". PO-A0 is decided by that
     adoption and PO-A1 by C-20.4. PO-A2 – PO-A5 stand as implemented.
   - **C-19 (`0228`)**, by "adopt 0228 and fix its residuals". Its CANDIDATE banner and the two CANDIDATE rows of §3 bind
     on merge. Capture `v5` is retired by `0229` (PO-D6).
   - **C-18 (`0227`)** is retained ("retain 0227"), as corrected by C-20.7.
2. **`0229` (`0229_cross_topic_knowledge_links_01_memory_integrity_residuals_v1.sql`): the residuals of `0228`.**
   `0228`'s bodies are untouched.
   - **The residuals** (commits `2f0e28fb`, `fb45863d`):
     - PO-D3: the owner's coverage read `get_my_memory_compound_coverage_v1`, so the clarification acts on the atomic fact
       when the person picks a covered compound.
     - PO-D4: `ENDED` propagates from a covering fact to its compound, unless an un-ended equivalent copy still holds the
       fact.
     - PO-D6: capture `v5` is retired from every role; `v6` is the one server channel.
     - PO-D7: C-20.5.
     - PO-D8: `memory_backfill_compound_coverage_v1` and one run of it. Compounds written before `0228` are covered by the
       same rule and settled (FORGOTTEN > DISABLED > CORRECTED, or ended).
     - PO-D9 / O-1: a foreground correction of an OTHER Memory keeps, or re-derives in place, its verified label by
       `0228`'s stale-name rule.
   - **O-1-AR** (`7843e9dc`): a correction of someone else's Memory keeps the target's wording and replaces only the
     corrected words in place. If the negated words do not occur exactly once in the target's text, nothing is written.
   - **§6b, the foreground Memory command in its own conversation's history** (`088449d5`).
     `server_finalize_memory_control_turn_v2` opens no historical capture. Its world-only material events are therefore
     restated once in the Session where the command was made, at the command turn's last user position, with their own
     world version. The originals stay, and nothing is rewritten.
   - **Temporal authority** (`c889d4e4`; found by the real-provider acceptance, checks 4d / 7c).
     - *The defect.* `0072` cuts a Session's baseline when its SP(1) unit commits. A slow establishment let a correction
       made 55 ms after the previous reply enter that baseline, so K(TC) showed it from tc 1, before it was said.
     - *The fix.* `history_session_baseline_before_own_commands_v1` (BEFORE INSERT on `session_historical_baselines`)
       lowers the cut below the earliest world-only event of the Session's own Memory commands. A correction is never
       known in its own conversation before it was said.
     - *The §6b trigger.* It is an ordinary AFTER INSERT row trigger acting on the last unit of the commit batch, not
       `DEFERRABLE INITIALLY DEFERRED`. A transaction that inserts a USER unit and then ALTERs `conversation_units` no
       longer fails `55006`.
     - *Stated residual, accepted.* Other Sessions' events committed between a conversation's first message and its
       SP(1) commit still enter its baseline. That is older speech, never analysis before speech.
3. **`0230` (`0230_cross_topic_knowledge_links_01_automatic_recovery_redrive_v1.sql`): bounded automatic recovery.**
   - **§1, the automatic re-drive** (`d5237153`, `2b783b40`). C-16 left an interrupted recovery quarantined at
     `<EFFECT>_RECOVERY_EXHAUSTED` until an operator acted. Now `redrive_post_response_recovery_automatically_v1` lets the
     current owner (C-16's fence) clear the used recovery and audit it, with origin `AUTOMATIC` in `0224`'s re-drive
     table. `0224`'s unchanged re-claim then runs.
     - When: once per delivery, only at attempts 3 and 4, never at `0022`'s ceiling of 5.
     - How many: at most two per execution. That is `0224`'s existing re-drive bound, now shared by operator and
       automatic re-drives.
     - At the ceiling: a durable end.
     - A committed `MEMORY_WRITE` is never re-driven, and a forgotten one is never resurrected.
     - There is no unlimited paid retry and no duplicate.
   - **§2, the outbox re-arm** (`1696075a`). An event quarantined `MAX_ATTEMPTS_EXCEEDED` for a transport-class publish
     failure is re-armed in two ways:
     - by the audited operator command `rearm_quarantined_runtime_event_v1`;
     - automatically, by `rearm_transport_quarantined_runtime_events_v1`, inside the publisher's existing supervision
       cycle once publishing works again. At most `MAX_ATTEMPTS` automatic re-arms per event, and only rows since `0220`'s
       ordering epoch.

     `INVALID_EVENT` (poison) is never re-armed, and an unserializable envelope is `INVALID_EVENT`. Stated residual: a
     deterministic Redis XADD error stays re-armable within that bound (accepted).
   - **The proven-dead takeover** (`3fd1beb4`; no migration). Every consumer connection carries its consumer name.
     - *When it applies.* This consumer saw a consumer live during its own unbroken connection, and that consumer's named
       connection is now gone. The consumer is then proven dead, and ONE of its pending entries moves here at once, by
       an atomic owner-checked script.
     - *Otherwise* the contract-frozen 30 s `XAUTOCLAIM` window applies unchanged.
     - *Stated residual, accepted.* The fast path needs a surviving instance.
4. **A typed `TIMEOUT` / `UNAVAILABLE` is a recoverable interruption (PO-A1; `649ebca0`).** This covers the Personal
   Understanding capture and the Intent extraction.
   - They no longer settle the adapter's own typed `TIMEOUT` or `UNAVAILABLE` (AI-COST accounting unavailable included)
     as `NO_UNDERSTANDING_RECORDED` / `NOT_AUTHORIZED`. They re-throw it unchanged, so C-16 recovers it once and `0230`
     re-drives it within the bounds above.
   - Refusals, schema or validation failures and untyped errors keep their settle / `NOT_AUTHORIZED` semantics.
   - The Intent reasons `PROVIDER_TIMEOUT` and `PROVIDER_UNAVAILABLE` are retired. No durable store held them.
5. **The L1 controlled change for PO-D7 (`0229`; INTEL-TM-01).**
   - *The predicate.* `personal_evidence_standing_v1` (L1, frozen body `0213` §7c, md5 `96eec10df53a3358e268c14af45cf014`)
     is re-created once, byte for byte, plus ONE line marked `-- CTKL-01 0229 PO-D7` immediately before the SUPERSEDED
     line.
   - *What the line does.* A compound `SUPERSEDED` only because `0228` recorded a `CORRECTED` disposition reads `OTHER`:
     neutral evidence that never supports and never taints. A Reading's reliance is then decided by its own atomic links.
     The corrected fact stays `CORRECTED`, and the untouched fact stays `CURRENT`.
   - *What does not change.* Every other standing, condition and order. A compound settled FORGOTTEN or WITHDRAWN keeps
     `WITHDRAWN`. The L3 core is not named. L1 stays internal, `SECURITY INVOKER`, `STABLE`.
   - *How it is held.* The INTEL-TM-01 contract test checks exactly one re-creation equal to `0213`'s body without the
     marked line, with four planted controls. `verify-migration-0229` checks C0 (the md5 without the line), D7-A – D7-D,
     and N1 (without the line, the untouched clause's Reading is tainted). `verify-migration-0152` / `0186` are declared
     re-anchors.
   - *Stated residual, accepted.* `OTHER` never supports, so a Reading supported only by the compound keeps no support
     from it. It is not tainted.
6. **`0231` (`0231_cross_topic_knowledge_links_01_unpaid_probe_attempt_refund_v1.sql`) and the recovery signal (stream
   B; `7b5192ca`, `b7c6a9c1`, `d8742cb7`).**
   - **The recovery signal** (amends C-17.6). `server_wake_recovered_call_analysis_v1` is sent when the selected brain
     provider answered in this instance: a `SUCCEEDED` settlement at the AI-COST-01 accounting boundary, for any family.
     It was sent only on this worker's own provider commit, which one person whose only session is parked never has.
     - Unchanged: one signal per instance per scan interval, at most `scanLimit` items, once in each item's life.
       `TRANSPORT` and `DAILY_BUDGET_EXHAUSTED` items are never woken.
     - The evidence is process-local; another provider's answer is never the selected provider's evidence.
     - Worst case: one unpaid probe and the item's once-per-life wake.
   - **The proven-unpaid refund.** A probe whose claim began no analysis-family `ai_provider_calls` row for the person
     since the claim instant, other than `CANCELLED_BEFORE_PROVIDER`, gives its daily attempt back. This rests on
     AI-COST-01's begin-before-request invariant. It is conservative: any analysis row of the person in the window keeps
     the attempt counted. An emitted unreachable request stays counted. This amends C-17.6's "charged to it, not
     exempted".
   - **The locked item decides.** After the item lock, an item not yet due, or held by another live claim, answers
     `WAITING`. This closes a double claim.
   - **First attempts are not rationed.** An item's first attempt no longer counts against `0191`'s daily budget. Retries,
     probes and takeovers still count against the unchanged 2,000 per person per UTC day. At that limit an item parks
     `DAILY_BUDGET_EXHAUSTED`: a durable deferral, now observed, and nothing is dropped. This answers "no daily ceiling
     silently discarding knowledge". `0191`'s policy row is unchanged, and the ration itself stays `QAN-BL-INTEL-08`'s
     (Stage 9).
   - Also: the recovery wake's partial index.
7. **C-18, as retained** (stream C; `7eeae8f6`, `3a700d62`, `8edbc997`; no migration).
   - **The door's default** (amends C-18.1 and C-18.5). Wherever the embedder is configured
     (`READING_EMBEDDINGS=openai`), unset `READING_MEANING_DOOR` means **open**, and `closed` is the operational safety
     switch. Any other value stops the API.
     - Production is unchanged: `READING_EMBEDDINGS` defaults to `off`, and a production process refuses OpenAI.
       Production retrieval is the lexical path until `QAN-BL-CTX-01` limb (b) is re-evaluated.
     - `.env.example` and every evaluation child set `READING_EMBEDDINGS=openai` and `READING_MEANING_DOOR=open`.
     - With the door open, each reply turn with words makes one accounted `text-embedding-3-small` call; `closed` or `off`
       makes none. This amends AI-COST-01 §8's C-18 row.
   - **Fusion** (amends C-18.2's third bullet). A considered Reading that is not offered carries no meaning rank into the
     rank fusion. Only offered rows corroborate and seed Option R.
     - LOCAL REAL: gold reciprocal rank 0.693 → 0.747 on ALL and 0.679 → 0.755 on HELD-OUT. It is lower in no category, and
       the visible set is unchanged.
     - Five principled variants were evaluated offline; none meets the adoption rule, so `0227`'s offered set is kept.
8. **Earlier authority amended (binds on merge; part of §3).** The applied files and frozen records are not rewritten;
   where a record carries the amended sentence, an amendment note points here.

| Authority | Provision | Amended wording |
| --- | --- | --- |
| S8A-03 CP2 amendment ([`QANDEEL_S8A-03_CP2_PERSONAL_UNDERSTANDING_CONTROLLED_AMENDMENT_v1.0.md`](QANDEEL_S8A-03_CP2_PERSONAL_UNDERSTANDING_CONTROLLED_AMENDMENT_v1.0.md)) §9.3, last bullet (O-4; `QAN-BL-INTEL-18`) | "**Failure:** if the picture cannot be read, it fails soft to the CP2 selection, byte-for-byte as before." | "**Failure:** if the picture cannot be read, it fails soft to the CP2 selection, with no tier, as before, with one exception, so that §9.2's HISTORICAL rule also holds in degraded mode: the living state of every Memory that selection would serve is read on its own (the owner's `memory_retrieval_profiles` rows, under RLS). A Memory that was explicitly ended or is `PAST`, or whose own words say it is over, is served `standing: "HISTORICAL"`, never as current. If that standing read also fails, the degraded selection serves no Memory. The caps, the order, the RLS eligibility and the slice are as before." (commit `9121b9d1`; `verify-migration-0229` O4; the degraded step 88 / 88, LOCAL REAL) |
| The same amendment §7.4 R3 and its capture-service case "never sent, and still settled on a provider failure" (PO-A1) | a provider failure of the capture call settles the turn (`PROVIDER_FAILED`, nothing recorded) | A deterministic failure (a malformed answer, a refusal) still settles. A typed `TIMEOUT` / `UNAVAILABLE` is a recoverable interruption: it is re-thrown, recovered once (C-16) and re-driven within `0230`'s bounds (C-20.4). |
| [`docs/model-assisted-hypothesis-intent-extraction-v1.md`](../../../model-assisted-hypothesis-intent-extraction-v1.md), "Failure isolation and telemetry" (line 21; "intent contract §21" in commit `649ebca0`) | "Provider errors map to bounded internal reasons: unavailable, timeout, invalid provider output, or generic provider failure." … "every failure fails closed" | Invalid provider output and generic provider failure map to bounded reasons and fail closed, as before. The adapter's typed timeout and unavailable are recoverable interruptions of the post-response execution (C-20.4), not reasons; they are never surfaced and never persisted. |
| INTEL-TM-01 L1 `personal_evidence_standing_v1` (`0213` §7c) | the frozen body | Plus the one PO-D7 line of C-20.5. |
| C-17.6 (`0225`'s recovery wake and the probe budget) | "After a provider commit the worker wakes parked unpaid items"; each probe "charged to it, not exempted: a probe cannot be proven unpaid at settlement" | The wake follows the selected provider's `SUCCEEDED` settlement in this instance. A probe the ledger proves unpaid is refunded, and a first attempt is not counted (C-20.6). |
| `0191` header, the daily attempt budget (L5) | one attempt per claim, every claim counted | Retries, unproven probes and takeovers count; a first attempt and a proven-unpaid probe do not (`0231`). The policy row is unchanged. |
| QIR-005 §3.5 / §8 (this table, C-16 rows) | "plus one per audited re-drive (at most two)" | The at-most-two re-drives per execution are operator or `AUTOMATIC` (`0230`), each audited. The bound is unchanged. |
| C-18.1, C-18.2 (third bullet), C-18.5; AI-COST-01 §8 (the C-18 row) | "closed unless an operator opens it"; a considered meaning rank enters the fusion; "closed (the default), none" | C-20.7. |

9. **What C-20 does not do.** No new architecture, no broad calibration, no M2, no new quota and no new number:
   - `0230` reuses `0224`'s re-drive bound and the publisher's `MAX_ATTEMPTS`;
   - `0231` reuses `0191`'s budget;
   - the takeover keeps the 30 s window as its fallback.

   No device or HONOR testing was run for this change, by the Product Owner's direction.

## 3. Amendments to earlier authority (each binds only on merge)

C-20.8's table is part of this section. The two rows below marked CANDIDATE (C-19) bind on merge, since C-19 is adopted
(C-20.1).

| Authority | Provision | Amended wording |
| --- | --- | --- |
| INTEL-RECOVERY-01 amendment, R-12.4 | "The historical view (`server_read_thread_relations_v1` with a position) answers what was understood AT that position" | The historical view answers what QANDEEL **held** at that position: a relation understood at `understood_sp` is known in Session S from its disclosure anchor onward — `(anchor_session_id = S AND anchor_session_position <= TC) OR anchor_world_version <= baseline(S)` — and a legacy record (no anchor) by `0210`'s commit-instant law. "Never earlier than its unit's position" stands; "known at that position" now also means "recorded before that position sealed". |
| `0211` (header authority: "0210's law: a record of that session at or before it, or a record written before the unit at that position was committed") | the relation law the authorized reads wrap | Superseded for anchored records by C-2.2; `0211`'s reads (`thread_relations_known_v1`, `get_my_thread_relations_v1`, the Replay moment read v3) are unchanged in shape and wrap `0213`'s redefined reader. The applied migration file is historical text and is not edited; the authoritative statement is `0213`'s header and this table. |
| `0072` wording (the availability law; [`historical-projection-v1.md`](../../../historical-projection-v1.md)) | "Availability of an event in Session S at TC is exactly: `(session_id = S AND session_position <= TC) OR world_version <= baseline(S)`" | One sentence added: a World Semantic Clock version may carry no event row (a name, alias or relation revision); membership is by event version ≤ baseline, so such a version is harmless. The relation ledger's anchored records are a family under the law. |
| LIVE-KNOWLEDGE-MOTION-01 amendment, K-1.4 | "The minimum authoritative distinction … is for the Product Owner" | Decided (D-CTKL-02, S2): the `0210` writer advances the World Semantic Clock and anchors each record; the four residual limits of K-1.4 are expected to fall, their withdrawal confirmed only by CP-2's integrated evidence (§5.4) (a relation written between two reads of one revision is seen at its own later revision and animates; a withdrawal is stated at its own revision; another Session's relation is known by this Session's events or baseline, never by position alone; nothing plays "one commit late" for want of a revision). K-1.4's same-revision rule stays as written — it is simply never reached for relations. |
| S8B-05 / S8B-06 Integrated Live Call Contract v1.2 FINAL (outside the repository: `S8B-05_S8B-06_INTEGRATED_LIVE_CALL_CONTRACT_v1.2_FINAL_FOR_PO_EXECUTION_APPROVAL.md`), Part B, v1.1 §1.6 and §4.2 L3 (Arabic in the source, quoted verbatim) | §1.6: «قفل جلسة مشترك يمنع تشغيل الحفظ اللاحق لجلسة في مكالمة بالتوازي مع نصف تحليلي لنفس الجلسة. الحفظ اللاحق يتأخر قليلًا ولا يُلغى.» L3, third bullet: «الحفظ اللاحق لجلسة في مكالمة لا يعمل بالتوازي مع نصفها التحليلي (قفل الجلسة المشترك، §1.6).» | Post-response work of a Session in a call runs alongside the Session's analysis halves and takes no session lease (C-14.2). The token staleness the shared lock prevented by scheduling is removed at its cause: an analysis commit revalidates exactly its inputs, `current_sp` and the world Thread identity version, which no post-response write moves (C-14.3, `0222`). The session lock remains one lease per session, held only by the call-analysis worker, as the session's analysis-order right to compute (C-14.4). L3's other bullets (one analysis worker per session; the shared background permits that replaced the per-instance cap, A4) are unchanged. |
| The same contract, Part B, risk register R16 (and the v1.1 §1.4 scenario row on token staleness from later Memory or Hypothesis writes) | R16: «تقادم الرمز يرفع إعادات التقييم المدفوعة», mitigation «قفل الجلسة المشترك (§1.6) + قياس العدد في Synthetic». The §1.4 row: «يُمنع بالجدولة: لا يعمل الحفظ اللاحق لجلسة مكالمة بالتوازي مع نصف تحليلي لنفس الجلسة (§1.6)» | The mitigation is exact-input revalidation (`0222`, C-14.3): a post-response write no longer makes an analysis commit stale, so it is neither scheduled away nor re-evaluated. L5's stale re-evaluation per attempt (D-07) and the stale policy `0222` names "R16" (a second stale a provider failure, three `PROVIDER_FREE`) are unchanged and count only genuine staleness. The modelled counts are C-14.11's; the measurement is the record's §18.11. |
| `0191` header item E (the shared session lock) | "The shared session lock (v1.1 §1.6, L3): one lease per session, held by the call analysis worker for one item or by one post-response execution of a session with call analysis work; a waiting post-response execution reserves the next turn of the lease, so the drain never starves it." | One lease per session, held by the call-analysis worker for one item; no post-response execution acquires, waits on or reserves it (C-14.2, C-14.4). `0191`'s acquire, release, take and drop are unchanged (`0220` header item 1). The applied migration file is historical text and is not edited; the authoritative statement is `0222`'s header and this table. |
| `0191` header item C and the stale check of both coordinators (`commit_conversation_units_call_half_v1`; `commit_finalized_exchange_with_full_semantic_chain_v1` as `0191` re-states it) | "checks the same two stale tokens as the full coordinator (PT409, 0150)"; the first authority: `clock_row.current_sp IS DISTINCT FROM p_expected_current_sp OR clock_row.same_sp_event_sequence IS DISTINCT FROM p_expected_same_sp_event_sequence` → `STALE_CONVERSATIONAL_FOCUS_CONTEXT` (PT409) | `commit_conversation_units_call_half_v2` and `commit_finalized_exchange_with_full_semantic_chain_v2` (`0222`) drop `p_expected_same_sp_event_sequence` and its validation; the first authority compares `current_sp` only; the second authority (the world Thread identity version, `STALE_THREAD_IDENTITY_CONTEXT`) and every other refusal are `v1`'s byte for byte. The `v1` functions are revoked from every role and kept for the pinned provenance verifiers. Any knowledge that later enters a segmentation, focus, Thread or continuity prompt must carry its own version checked here (C-14.3). |
| `0191` header item B (the ordered analysis queue) | "A third kind of item, EXCHANGE, is a pre-call exchange adopted at the head of the call (O3b), numbered below 1. The ONE order of a session's items: earlier calls first, then (call_turn_index, USER before ASSISTANT)." | An `EXCHANGE` item may also be call-less (`0221`: `call_id` nullable for `EXCHANGE` only; numbered per Session; `provider_free` for a STRANDED exchange). The one order: the Session's call-less items first, then each call's items exactly as `0191` orders them. The claim and the settlement name an item NULL-safely; `0210`'s deferral, which refused a Session with no call, appends call-less items to such a Session. Every `0191` rule — the session lease, the daily budget, L5, B3, `RELEASE` refunds — is kept (C-14.7). |
| `0022` (the post-response ledger), `post_response_intelligence_executions.outcome_code` | `outcome_code text CHECK(outcome_code IS NULL OR outcome_code IN('COMPLETED','SAFETY_SKIPPED','NOT_ELIGIBLE','INTENT_NOT_AUTHORIZED','ASSEMBLY_NOT_READY','AUTHORITY_REJECTED','CANONICAL_MISMATCH','LEGACY_UNSUPPORTED','POISON_EVENT','MAX_ATTEMPTS','INDETERMINATE_EFFECT','EXECUTION_FAILED'))` | Every `0022` code kept and exactly one added, `FRONTIER_NOT_ESTABLISHED` (`0220`, the CHECK replaced under its own name), with its pairing in a CHECK of its own (`post_response_intelligence_executions_frontier_outcome_check`): `FRONTIER_NOT_ESTABLISHED` only with state `SKIPPED` and `current_stage` `FRONTIER_NEVER` (C-14.5). Reaching the wait ceiling is not final (C-14.7) and has no ledger outcome. Nothing else of the ledger changes. |
| `0022` (the post-response ledger), `acquire_post_response_intelligence_execution_v1` | `INSERT ... ON CONFLICT(source_turn_id)DO NOTHING;` then the execution read by `source_turn_id`; the ledger is also unique on `event_id` and `id` | Forward-replaced under its own signature (`0220` item 6): the conflict is untargeted, so two instances acquiring one event at the same instant both resolve to the ONE execution (the second as its next attempt) instead of the second failing `23505` on the `event_id` key (measured: 92 of 400 simultaneous pairs under the `0022` body, 0 under `0220`'s, `verify-migration-0220` E7e). An `event_id` or `id` reused for a different source turn, which the untargeted conflict would otherwise swallow, is refused `EXECUTION_IDENTITY_MISMATCH` (22023). The identity check, the attempt counting, owner and grants are `0022`'s. |
| QIR-004 (`docs/integrated-context-budget-conflict-resolution-v1.md`), §4.1 and §11 | §4.1: "The unit is UTF-8 BYTES, never JavaScript `.length` UTF-16 code units." §11: "Hypothesis and Recommendation share ONE package slice of exactly `24576` rendered provider-guidance UTF-8 bytes." | Superseded as the admission unit by that document's own Amendment A3 (`QAN-BL-INTEL-11`, commit `f466bdd8`), whose A3.1 reads: "The admission unit is estimated input tokens of the full serialized request; UTF-8 bytes no longer decide admission." The slice admits by `HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS = 6144`; 24 576 bytes stays its resource ceiling; atomicity is kept. A3 is the authoritative text; this row only locates it for C-10.2. |
| `0186` (`complete_post_response_personal_capture_v4`, the capture's targets: `0186`:1890, :1910, :2039, :2052, :2064; the read `background_known_memories_v2`, :2096) | The same predicate at each of the five sites: `m.created_at < source_row.created_at` (a target Memory acquired before the capture's source turn was created); a target that fails it is skipped silently | A target is admitted when the Memory's ORIGIN precedes the capture's source turn in source-event order (turn order for a turn origin; the origin's source instant otherwise), by one internal rule shared with `background_known_memories_v2`, so the read shows exactly what the write may act on; a skipped proposed operation is recorded, content-free (`0223`, C-15). Verified locally (record §18.11). The applied migration file is historical text and is not edited. |
| INTEL-RECOVERY-01 amendment, R-10.3 | "Written path: a written exchange a failure left unanalysed is found again (`server_read_unanalysed_written_exchanges_v1`) and analysed FIRST, in order, when the person sends their next message. Nothing is analysed out of order or with hindsight; there is no timer and no periodic retry." | The next-message path stays. In addition, the request whose establishment failed enqueues the exchange durably on the existing call-analysis queue and the existing worker establishes it without a next message (`0221`, C-14.7), within the same one bound of three paid attempts (R-10.1). There is no new timer: the recovery runs on the existing worker's queue. Nothing is analysed out of order or with hindsight; a recovered exchange commits at its real, later instant. |
| QIR-005 ([`docs/post-response-intelligence-scheduler-provider-budget-v1.md`](../../../post-response-intelligence-scheduler-provider-budget-v1.md)), §3.3 and §3.4 | §3.4: "A pre-existing `CLAIMED` effect remains an indeterminate state and follows the canonical indeterminate-effect quarantine behaviour. **It is never replayed and its slot is never refunded.**" | §3.4 reads: "A provider effect that an earlier delivery attempt of the same execution left `CLAIMED` is recovered once through §3.5. It is never replayed blindly, and its original slot is never refunded. A `CLAIMED` effect that cannot be attributed to exactly one earlier attempt keeps the canonical indeterminate-effect quarantine (`EFFECT_RECOVERY`): more than one `CLAIMED` effect, a managed effect, or a claim recorded at or after the current attempt." §3.3 gains: "The C-16 recovery (§3.5) is not a refund. The interrupted slot stays spent. A recovery consumes a separate recovery slot." (C-16.4) |
| QIR-005, a new §3.5 (the bounded recovery allowance) | — (QIR-005 had no recovery of a `CLAIMED` effect) | `POST_RESPONSE_PROVIDER_RECOVERY_BUDGET_V1 = POST_RESPONSE_PROVIDER_EFFECTS_V2.length` (derived; today 4): one recovery slot per registered provider effect, per execution, for its whole lifecycle. Only a genuine interruption reaches it (C-16.2); a typed deterministic failure quarantines at once with no second request. The order: the current owner (fenced by the database) → recovery authorization (the original slot spent, the recovery slot unused, fewer recoveries spent than the budget) → the durable one-time re-claim (`RECLAIMED`, recorded as `recovered_from_attempt`) → the recovery slot permanently spent → at most ONE external provider transport → the typed durable completion, fenced to the attempt holding the claim. Spent recovery slots are rebuilt from the durable ledger, never from process state. The slot is spent at the re-claim whether or not a request follows, so a provider effect makes at most two requests per execution, plus one per audited re-drive (at most two). `HYPOTHESIS_PERSISTENCE` re-runs free. A stale owner's provider answer is discarded, never recorded. |
| QIR-005 §8 (at-most-once external provider transport) and §9 first bullet | §8: "For each authorized provider-backed effect slot, the maximum number of external provider transport attempts is: 1 … a second call after timeout, or a second call after invalid output." §9: "any pre-existing `CLAIMED` effect at execution recovery → canonical indeterminate-effect quarantine" | §8: at most ONE transport per durable claim; across the whole execution at most TWO per effect — the original and the one C-16 recovery, the second only when the first was genuinely interrupted after its durable claim — and one more per audited operator re-drive. Within one delivery there is still no retry, SDK retry, fallback model or vendor, fan-out, race, second call after timeout or second call after invalid output; a typed invalid output or a definitive provider error is never an interruption. §9: "a pre-existing `CLAIMED` effect at execution recovery → one fenced, bounded C-16 recovery (§3.5); the canonical indeterminate-effect quarantine when the claim cannot be attributed to exactly one earlier attempt, or at the fifth delivery (`0022`'s `MAX_ATTEMPTS` cap)". The per-execution budget, the registry, the central law, the no-refund rule and §5.2 (no M2) are unchanged. QIR-005's document text is not edited by this change; this row is the authoritative statement on merge. |
| AI-COST-01 ([implementation record](../../../e2e/QANDEEL_AI_COST_01_PROVIDER_NEUTRAL_COST_CREDIT_LEDGER_IMPLEMENTATION_RECORD_v1.md)), §5 census — the four post-response provider rows (intent extraction, evidence association, candidate generation, personal understanding capture), columns "Retries" and "Several billable attempts per logical request?" | "`maxRetries: 0`; QIR-005 allows one slot per durable execution" / "no (one durable slot)" | Each adds: no retry within a delivery; at most one C-16 recovery request per genuinely interrupted durable claim, made by a later delivery after a fenced re-claim, as its own `ai_provider_calls` row numbered by the database like any other attempt; a typed invalid output or definitive provider error is never re-requested. A logical request has at most 2 billable attempts, plus one per audited re-drive. No schema, vocabulary or `track` change. |
| AI-COST-01, §8 (the API boundary), after "Settlement" | — | **C-16 recovery (post-response).** The interrupted attempt's row keeps the state it reached (`FAILED` with its `0217` termination, or `PENDING` when the process died before settlement — the existing stale-PENDING observable, never rewritten, never refunded). The recovery request goes through `track` exactly as a fresh call; QIR-005 §3.5 authorizes and spends the recovery slot BEFORE the transport. There is no automatic re-drive. **C-18 query embedding.** With `READING_MEANING_DOOR=open`, each reply turn with words makes one accounted `text-embedding-3-small` call (`READING_RETRIEVAL_EMBEDDING`, under the reply's attribution, bounded by `READING_EMBEDDING_QUERY_TIMEOUT_MS`); closed (the default), none. The index worker's per-Reading embedding is governed by `READING_EMBEDDINGS` alone and is unchanged. |
| `0022` (the post-response ledger): the dispatcher's recovery rule and the acquire the application calls | `effects.some(effect => effect.state === 'CLAIMED')` → `QUARANTINED / INDETERMINATE_EFFECT / EFFECT_RECOVERY`; the application acquires through `acquire_post_response_intelligence_execution_v1` | `interruptedEffect`: recover once (C-16), `<EFFECT>_RECOVERY_EXHAUSTED` on the second interruption. The application acquires through `acquire_post_response_intelligence_execution_v2` (runs `v1`, marks the execution fenced) and calls the fenced `v2` wrappers (capture `v5`) of the `0024` / `0029` / `0031` / `0033` / `0034` / `0035` / `0061` / `0152` / `0186` / `0213` / `0214` / `0223` commands; on a fenced execution the `v1` surface refuses `55000`. Every `v1` body, grant and md5 pin, the `0022` tables, CHECKs and outcome domain are unchanged. QIR-006's synchronization keeps its `v1` entry point (C-16.3). |
| `0152` W-1 (the writer census of `verify-migration-0152`) | "{v2, background_record_memory_v1, the 0171, 0172, 0173 (and 0186) capture commands, governed erasure}" | Plus `background_record_memory_v2` and `complete_post_response_personal_capture_v5`, C-16's fenced wrappers (a declared re-anchor; capture `v6` only if C-19 is adopted). |
| `0221` (`server_settle_call_analysis_item_v1`, the settlement of a parked item) | an item parked for any class waits a fixed `0191` parked delay of 300 s before its next attempt | An unpaid class (`PROVIDER_UNREACHABLE`, `DEFERRED`, `TRANSPORT`) keeps the bounded retries' doubling, capped at 300 s (`0225`, forward-replaced under its own signature, C-17.6); a paid class keeps the fixed 300 s. `0221`'s one bound of three paid attempts, `RELEASE` and `BUDGET_EXHAUSTED` are unchanged. |
| `0222` (`commit_conversation_units_call_half_v2`, `commit_finalized_exchange_with_full_semantic_chain_v2`) as the application's commit | the worker and the written request commit through `v2` directly, fenced by their inputs only | The application commits only through `0226`'s wrappers (`server_commit_call_analysis_half_v1`, `server_commit_finalized_exchange_v1`): the clock row, then the claim-token fence, then `v2` in the same transaction; a written exchange only at the head of its session's order (C-17.2 – C-17.4). `v2`'s body and its writer census are unchanged; `v2` stays `service_role`-executable for the pinned verifiers (`QAN-BL-INTEL-16`). |
| This amendment's C-11.2 (`0218`) | "It returns the `k` nearest current Readings by cosine (ties by id); `p_meaning_limit` is 1..64, carried by `READING_MEANING_DOOR_LIMIT`; unset, the door is closed and retrieval is exactly the lexical path." | Superseded by C-18 (`0227`, `get_my_reading_context_v5`): no `k`; breadth = the door bound 64, supply = the offered set (margin ≥ `sqrt(2 ln n)`, else the nearest alone); the door is closed unless `READING_MEANING_DOOR=open`; `READING_MEANING_DOOR_LIMIT` is retired and stops the API. "`k = 1` is a PROVISIONAL development calibration result" is answered by C-18; the acquisition policy (keep, a stricter variant, or the nearest alone) stays the Product Owner's (PO-C6). |
| **CANDIDATE (C-19; binds only if the Product Owner approves it at merge):** S8A-03 CP2 amendment ([`QANDEEL_S8A-03_CP2_PERSONAL_UNDERSTANDING_CONTROLLED_AMENDMENT_v1.0.md`](QANDEEL_S8A-03_CP2_PERSONAL_UNDERSTANDING_CONTROLLED_AMENDMENT_v1.0.md)) :650 and :797 – :798 | :650 "atomic facts win over an overlapping compound one;" :797 – :798 "The deterministic writer's compound Memory. … It is recorded as a finding only." | :650 gains: within one model's answer a choice of facts; across the two writers of one turn a COVERAGE recorded by the capture command and enforced on change, never by retiring the compound at capture time (C-19.2). :797 – :798: resolved by the coverage rule; what stays a finding is C-19.4. Until approved, both stand as written. |
| **CANDIDATE (C-19; binds only if the Product Owner approves it at merge):** the same amendment :656 and :719 | :656 "a correction's new fact passes the same checks and keeps its owner and person label." :719 "correct (supersede; the successor keeps its subject, its basis and its label)." | :656: "… keeps its owner; its person label by the rule of C-19.3 (a verified name / relation given with the correction; otherwise the old label, except a stale name)." :719: "correct (supersede; the successor keeps its subject and its basis; its label by that rule)"; from `0228` the one capture command is `complete_post_response_personal_capture_v6`. Until approved, both stand as written. |

## 4. Reconciled with

- `QAN-BL-INTEL-09`: resolved in authority by C-1 (CP-1); its exit criterion (live disclosure proven on a physical
  device) is CP-2's.
- `QAN-BL-INTEL-10` (admitted by this task): its database half resolved by C-2.3; open until CP-2's integrated evidence
  (§5.4), tombstoned only then.
- `QAN-BL-VIS-05`: owned by `SEMANTIC-ZOOM-RICHNESS-01` while Task 5 is open; re-owned to `CTKL-01/SRS` at Task 5's
  closure, as Task 5 proposed; its exit criterion is CP-2's HONOR proof.
- `QAN-BL-CTX-01`: not reopened; C-4 is additive provenance and database-side selection by two existing authorities, not
  a relevance ranking; its owner stays `QAN-CTX-01`. The targeted completion recorded in it the cross-conversation
  retrieval portion CP-1 addresses, what still needs proof and the residual that stays with its owner (§5.6; record §11.3).
  Step B appended the abundance measurement (D-CTKL-13; no bound, order or ranking changed), C-8 and the D-CTKL-12
  recommendation (§5.8). The hybrid-retrieval directive (2026-12-04) introduced the first relevance order of grounded
  candidates (C-9.4, `0214`); the abundance measurement and the CP-2 tracking table are appended to it (record §16).
- `QAN-BL-INTEL-07`, `QAN-BL-MOT-05`, `QAN-BL-VOICE-10/11`, `QAN-BL-INTEL-08`, `QAN-BL-CI-07`: unchanged;
  `HONOR-CORR-01` stays suspended.
- `QAN-BL-INTEL-11` (admitted by this task, record §17.7 F-1): resolved in authority by QIR-004 Amendment A3 (C-10.2;
  §3; commit `f466bdd8`): a maximal canonical Arabic Reading now fits the 6,144-token slice. Its backlog row is re-owned to
  this task (`DEFERRED — OWNED`, 2026-12-05, the Product Owner's A3 decision); its tombstone is the closing change's.
- `QAN-BL-INTEL-12` (admitted by this task, owner this task): corrected (commit `dc370c36`: the OpenAI request carries the
  strict form of each role's own schema and the answer is mapped back before the role's decoder; the role schemas, the
  decoders and the DeepSeek path are unchanged) and re-verified with the provider, 16 / 16 schema-valid (record §17.8);
  the per-role effort sweep answered 47 / 48 schema-valid, the one failure the `medium` live-attention timeout (record
  §18.4). Its disposition is the closing change's.
- `QAN-BL-INTEL-13` (the Analysis Execution Architecture, C-14; `CRITICAL`, the active closure blocker of this task, owned
  by this task): it carries the analysis-backlog investigation's finding that a long live call diverged (record §18.6, the
  M1 question). It was admitted to the backlog on 2026-12-05, before closure; its disposition is decided at closure from the
  measurement recorded in the record §18.11 — tombstoned only if that measurement meets its acceptance, otherwise it stays
  the active blocker.
- `QAN-BL-VOICE-10`: the entry above ("unchanged") stands as of Step B. F-01 recovery was then delivered inside this task
  (§5.10; commit `324f2b9c`; record §18.2, with HONOR device evidence of four injected failures); its disposition is the
  closing change's. `VOICE-RECOVERY` is a separate later task, and Listen's own F-01 set stays `NOT_INSTALLED`.
- `QAN-BL-CTX-01`: the reopen condition was not triggered (record §17.6). The rank-only meaning door (C-11.2) selects
  Readings by embedding similarity only for the reply's internal context, behind `READING_EMBEDDINGS` and
  `READING_MEANING_DOOR_LIMIT`, never exposed to a client and never driving the World; limb (b) must be re-evaluated
  before `READING_EMBEDDINGS` is enabled for production.
- `QAN-BL-INTEL-09`, `QAN-BL-INTEL-10`, `QAN-BL-VIS-05`: CP-2's mobile half is delivered locally (commit `d463dd10`: E-C
  on Task 5's PEEK, related Readings, temporal v2 and the knowledge re-read; record §18.10); their device evidence (HONOR
  session 2) is pending, so they stay open as §5.4 states.
- **The Task 6 Final Consolidated Completion (2026-12-06; record §19; local, not the closing change).** `QAN-BL-INTEL-13`
  stays ACTIVE, `CRITICAL`, the closure blocker: C-16, C-17 and C-18 answer its criteria 1, 2, 4 – 7 locally and criterion 3
  only in part (T7 at LIVE-60 unmet for one person alone, `QAN-BL-INTEL-14`); its evidence pointer names record §19. `QAN-BL-INTEL-07`
  (`INTEL-SEMANTIC-REVIEW-01`) is untouched. Admitted with an owner and a disposition (BG-06 / BG-08): `QAN-BL-INTEL-14`
  (T7 at LIVE-60), `QAN-BL-INTEL-15` (the deferred AEA optimizations, M2 among them; QIR-005 §5.2 stays binding),
  `QAN-BL-INTEL-16` (the superseded versions C-16 / C-17 leave executable), `QAN-BL-INTEL-17` (D-1 / D-2 and the residuals of
  the C-19 candidate), `QAN-BL-INTEL-18` (O-4: the CP2 §9.3 degraded read against §9.2), `QAN-BL-INTEL-19` (O-2, O-3),
  `QAN-BL-INTEL-20` (the adaptive-supply follow-ups), `QAN-BL-PROD-13` (the capacity sizing rule), `QAN-BL-CI-08`,
  `QAN-BL-CI-09` and `QAN-BL-CI-10` (record §19.13). Nothing is tombstoned.
- `QAN-BL-CTX-01`: still not reopened. Limb (b) is now behind two operator switches: the query embedding exists only with
  `READING_EMBEDDINGS=openai` AND `READING_MEANING_DOOR=open` (C-18.1, C-18.2; the door's default is closed); it must be
  re-evaluated before both are enabled for production. Selection stays the reply's internal context, never exposed to a
  client and never driving the World.
- `QAN-BL-INTEL-09`, `QAN-BL-INTEL-10`, `QAN-BL-VIS-05`: HONOR session 2 ran in part (record §19.6; DEVICE, FAKE
  providers, on production code `7d6b2f56`, so no device evidence of `0224` – `0228`): E-C on the current PEEK, the
  temporal / knowledge re-read on a revision advance, never at a sealed position, the session-less disclosure and the
  Motion observer passed; Option R live, cross-session, refinement, historical, the live-call supply path and the AEA on a
  device were NOT RUN, with their reasons. They stay open; their dispositions are the closing change's.
- **The closing change (2026-12-06; the Final Product Outcome Correction; record §20.8; the backlog's §7 entry).**
  - *Tombstoned:* `QAN-BL-INTEL-09` – `QAN-BL-INTEL-14` and `QAN-BL-INTEL-17` – `QAN-BL-INTEL-19`.
  - *Re-owned:* `QAN-BL-INTEL-16` to Stage 9; `QAN-BL-INTEL-20` and `QAN-BL-VIS-05` to `UNASSIGNED` (`VALIDATION — OPEN`).
  - *Still open:* `QAN-BL-INTEL-15` (`OPEN — UNASSIGNED`; M2 not necessary).
  - *Progress only:* `QAN-BL-INTEL-08`, `QAN-BL-VOICE-10`, `QAN-BL-CTX-01`.
  - *Untouched:* `QAN-BL-INTEL-07` (`INTEL-SEMANTIC-REVIEW-01`), a separate open release blocker.
  - *Admitted:* none.

## 5. The CP-1 Conditional Acceptance (2026-12-03) and the targeted completion (2026-12-04)

The Product Owner's "CP-1 Conditional Acceptance — Final PO Decisions & Targeted Completion Authorization" granted
**conditional engineering acceptance** of CP-1 — not knowledge acceptance, not temporal-authority acceptance, not
real-intelligence acceptance — and corrected this amendment as follows. Evidence: the
[record](../../../e2e/QANDEEL_CROSS_TOPIC_KNOWLEDGE_LINKS_01_RECORD_v1.md) §11 – §14.

1. **Ownership (the directive's §11).** Task 5 (`SEMANTIC-ZOOM-RICHNESS-01`) owns the shared renderer, the five-depth
   presentation, the R1 visual direction, PEEK, E-A / E-B and its own Replay / Export presentation contract. This task
   owns E-C's authority, server read and client integration; the temporal v2 mobile delivery and the knowledge-revision
   refresh; the correction transport; the reuse of Task 5's components; the integrated acceptance. E-C is completed in
   this task's CP-2, after Task 5 merges, on Task 5's components. CP-2 verifies E-C's offset pagination for completeness
   under changing knowledge (the targeted completion found it incomplete: a formation between two pages shifts every
   later offset — record §7 item 9); the correction introduces no permanent cap.
2. **D-CTKL-09.** `selectedBy` is internal only: not on the wire to the model, not in the preamble. The selection is a
   diagnostic the reasoning-context service returns beside the context.
3. **D-CTKL-05 (a CP-2 obligation of this task, not deferred).** The mobile client sends its IANA time zone as an
   additive, backward-compatible field; the server validates it; the person's local date is derived from server time in
   that zone; instants are persisted in UTC; an absent or invalid zone falls back to UTC, stated; `formedOn`,
   `lastRevisedOn`, `fromConversationOn`, `today` and the dates a Reading describes stay five distinct things. The server
   half is already in `0213`: every day the context carries is computed on the one UTC clock (the conversation's day was
   evaluated in the database session's zone — a CP-1 defect, fixed with a negative control).
4. **What stays conditional until CP-2's integrated evidence.** "All four residual limits of K-1.4 removed" (§3), "no
   change to Motion's observer" (C-6), "every formation, revision and withdrawal is seen at its own revision" (C-2.3,
   C-6) and "`QAN-BL-INTEL-10` resolved by the migration alone" (§4) are expectations the database half supports; none
   is confirmed by this text. `QAN-BL-INTEL-09`, `QAN-BL-INTEL-10` and `QAN-BL-VIS-05` stay open until that evidence.
5. **A CP-1 defect in C-4's path, fixed.** The reliance read behind C-4.1 sent up to 48 candidate ids in one call and the
   database refuses more than 32, so every grounded context larger than the recent window — the cross-topic case —
   was dropped whole before the model saw it. The read is now paged at the database's bound, each page judged against
   its own items; the contract pins are untouched.
6. **Reading relationships, consultation events and the retrieval cut.** Nothing new is designed here. The record
   proposes the smallest legitimate extension for deep Reading relationships (§13: a relationship is itself a Reading),
   names the consultation gap (§7 item 6) and the abundance cut (§7 item 7) and asks for decisions; no ledger, protocol,
   taxonomy, ranking or threshold enters authority without them.
7. **`CTKL-01 REAL-INTELLIGENCE ACCEPTANCE`** replaces the name `QRE-02` for the real-provider plan (record §8); before
   any paid run the task returns the synthetic conversations, questions, provider / model, call counts, cost, evidence
   and acceptance method, including the implicit cross-topic scenario.
8. **Step B (2026-12-04, the Product Owner's "Final PO Decisions, Semantic Retrieval Completion & Scalable Knowledge
   Delivery").** D-CTKL-10: option R, the minimum, implemented as C-7 (no kind taxonomy, no ledger, no second engine).
   D-CTKL-11 with the directive's §12: C-8 (retrieval is not formation; the reply's supply is internal admission; the
   smallest model-owned path, attribution / authorization / capture preserved). D-CTKL-12: one compact recommendation
   (`SEMANTIC_RETRIEVAL_RECOMMENDATION_v1`) before any new dependency; nothing built. D-CTKL-13: the bounds (32 / 16 / 48;
   32 terms; 8 / 24,000) measured under abundance and kept; `selectedBy` internal; the failure handling (whole-context
   omission) kept as the safe degradation; the §7 item 7 decision stays the Product Owner's with the numbers. D-CTKL-14:
   the keyset cursor is CP-2. D-CTKL-15: done (`0213` §7b). D-CTKL-16: routed to the tokenizer's owner with exact inputs;
   no dialect dictionary. The directive's §10: the reliance leaf parse-once and the reply-context read's one correction
   with identical semantics proven (record §15.4). Every statement of C-7 / C-8 binds only on merge; the same-SP and
   Replay proofs of a relationship Reading and of a supplied Reading's development are CP-2's integrated evidence.
9. **Hybrid retrieval (2026-12-05, the Product Owner's "OpenAI Intelligence Adoption, Hybrid Retrieval, Adaptive
   Knowledge Context & CP-2 Completion", 2026-12-04).** GPT-6 Luna is the primary brain, DeepSeek retained and not the
   default, no fallback. C-9 adds Reading Retrieval Keys, the lifecycle-aware embedding index and the hybrid read v2
   (`0214`; `v1` retired). Delivered locally with FAKE providers only; no paid call was made. `0215` (pgvector) and the
   real-provider verification wait for the Product Owner's permission and approval (record §16.6, §16.8). Every
   untested CP-2 requirement is tracked in record §16.7.
10. **The Final Corrective Execution & CP-2 Completion (2026-12-05) and the Product Owner's decisions of that day.** 768
    dimensions approved; pgvector required, CI-only verification accepted (C-11.1); semantic retrieval calibrated with no
    universal threshold and Luna judging, `k = 1` provisional (C-11.2); QIR-004 Amendment A3 (C-10.2; §3); F-5 (C-13);
    D-CTKL-05 (C-12) and D-CTKL-14 (C-11.4). Delivered as evidence, not as new rules: **F-01 / `QAN-BL-VOICE-10`** — a
    call reply is never silent: three approved Arabic lines and F-01's English line, pre-recorded once and pinned by
    SHA-256, are played only when nothing of the reply was spoken, never after an interruption and never while the person
    speaks (commit `324f2b9c`; record §18.2); **the per-role effort and timeout calibration** — candidate generation keeps
    `medium` and its default timeout rises from 5 s to 10 s, no other effort changes, `LIVE_ATTENTION`'s `none` is
    confirmed (commits `1801bb81`, `68192bb4`; record §18.4); **CP-2 mobile** (commit `d463dd10`; record §18.10), whose
    E-C headings, cross-topic related rows, drawn relations, developed marker and «المزيد» for the walk stay open for the
    Product Owner. The real-Luna end-to-end of semantic retrieval is record §18.3b (commit `22fcacde`).
11. **F-7 and the analysis backlog (the Product Owner's "PO Decision: F-7 & Analysis Backlog", 2026-12-05).** F-7 was
    fixed inside this task, never deferred (commit `fe7e3260`; record §18.5), keeping `medium` effort and the 10 s timeout:
    the consumer reads and reclaims one entry at a time; while an entry is dispatched its idle time is renewed every
    `POST_RESPONSE_HEARTBEAT_MS` (10 s) only after an ownership check, and its acknowledgement is fenced by the same check;
    consumer names are unique per process; the 30 s reclaim window is unchanged, so abandoned work stays recoverable and
    the `0022` ledger decides its turn as before. Not claimed: the fencing scripts did not run against a real Redis locally
    (CI runs the real consumer). The backlog investigation (commit `ea84938d`; record §18.6) changed nothing in production;
    its M1 finding is C-14 (`QAN-BL-INTEL-13`).
12. **The Task 6 Final Consolidated Completion (the Product Owner's directive, 2026-12-06).** Six workstreams in separate
    worktrees, each integrated by the coordinator after an independent review (record §19.1). Delivered as rules: C-16
    (`0224`, the fenced bounded recovery of a genuinely interrupted post-response effect; QIR-005 §3.3 / §3.4 / §3.5 / §8 /
    §9 and AI-COST-01 §5 / §8 amended in §3), C-17 (`0225`, `0226`: the claim-token fenced commit, the heartbeat, the head of
    order, the unpaid backoff, `semanticEstablishment`) and C-18 (`0227`: the adaptive meaning supply with the operator gate
    kept, replacing C-11.2), each verified locally. C-19 (`0228`, the D-1 / D-2 memory fix) is a CANDIDATE that binds only if
    the Product Owner approves it at merge (integrated as a candidate; review Y applied). Not claimed: CI on any of these (the consolidated push's runs, pull request #427); the integrated head's
    full regression is LOCAL REAL only (record §19.7); no device evidence of `0224` – `0228`. Paid spend under
    the USD 1.00 cap: the `usefulness` stage USD 0.017601 (REAL PROVIDER, 36 requests), and the `memory` stage USD 0.001906 (6 requests), cumulative 0.148781 (plus Vertex
    0.003275). `QAN-BL-INTEL-13` stays the active closure blocker; the Product Owner's decisions
    are listed in record §19.12. Task 7 does not begin.
13. **The Final Product Outcome Correction and Task 6 closure (the Product Owner's directions of 2026-12-06).** Three
    outcomes, each PASS with its evidence, the third with the accepted margin (record §20.1):
    - Qandeel knows its user;
    - it recovers and does not wait unnecessarily;
    - the integrated acceptance with real Luna.

    Rules: C-16, C-17 and C-19 adopted, C-18 retained, and C-20 (`0229`, `0230`, `0231`; the O-4, PO-A1 and PO-D7
    amendments). The one critical defect found by the real-provider acceptance, the temporal authority of a correction,
    is fixed in `0229` (C-20.2), together with the `0229` regression. The Final Scope Freeze accepts a reasonable margin of
    non-critical error; the accepted imperfections are record §20.5. No device testing was run for closure, by the Product
    Owner's direction. CI evidence is in the final report and on pull request #427. `CLOSED / READY FOR PO MERGE
    DECISION`; not merged.
