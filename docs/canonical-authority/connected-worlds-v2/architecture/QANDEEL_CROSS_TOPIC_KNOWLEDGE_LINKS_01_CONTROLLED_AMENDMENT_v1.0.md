# QANDEEL CROSS-TOPIC-KNOWLEDGE-LINKS-01 — Knowledge Across Conversations: Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (the Final PO Decisions, Controlled Contract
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
0223, verified locally; QAN-BL-INTEL-13, ITS MEASUREMENT IN THE RECORD §18.11, THE ACTIVE CLOSURE BLOCKER) — CP-2 DELIVERED LOCALLY IN PART, ITS HONOR DEVICE EVIDENCE PENDING — THE COMMITS AFTER THE REMOTE HEAD bc8c0be1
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

## 3. Amendments to earlier authority (each binds only on merge)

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
