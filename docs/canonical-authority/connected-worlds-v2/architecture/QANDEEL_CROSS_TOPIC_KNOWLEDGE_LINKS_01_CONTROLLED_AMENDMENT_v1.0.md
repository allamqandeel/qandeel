# QANDEEL CROSS-TOPIC-KNOWLEDGE-LINKS-01 — Knowledge Across Conversations: Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT OWNER AUTHORIZED (the Final PO Decisions, Controlled Contract
Amendment & Parallel Execution Authorization, 2026-12-03: D-CTKL-01 option B, D-CTKL-02 option S2 as the sub-work
package CTKL-01/SRS, D-CTKL-03, D-CTKL-04 expanded, the mandatory cross-session Reading evolution) — CP-1 IMPLEMENTED
LOCALLY (migration 0213, the API; checkpoint cebb5575) — CP-1 CONDITIONALLY ACCEPTED (ENGINEERING ONLY) BY THE PRODUCT
OWNER'S CP-1 Conditional Acceptance — Final PO Decisions & Targeted Completion Authorization (2026-12-03), WHICH ADDS
D-CTKL-05 (time zone, a CP-2 obligation), D-CTKL-09 (selectedBy internal) AND THE OWNERSHIP CORRECTIONS OF §5 — STEP B
IMPLEMENTED LOCALLY 2026-12-04 UNDER THE PRODUCT OWNER'S "Final PO Decisions, Semantic Retrieval Completion & Scalable
Knowledge Delivery" (D-CTKL-10 option R as C-7, D-CTKL-11 and the §12 admission as C-8, D-CTKL-13 measured and unchanged,
D-CTKL-15 done, D-CTKL-16 routed; §5.8) — CP-2 PENDING — NOT PUSHED — NOT MERGED — NOT EFFECTIVE`. It binds only when the CROSS-TOPIC-KNOWLEDGE-LINKS-01 pull request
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

## 3. Amendments to earlier authority (each binds only on merge)

| Authority | Provision | Amended wording |
| --- | --- | --- |
| INTEL-RECOVERY-01 amendment, R-12.4 | "The historical view (`server_read_thread_relations_v1` with a position) answers what was understood AT that position" | The historical view answers what QANDEEL **held** at that position: a relation understood at `understood_sp` is known in Session S from its disclosure anchor onward — `(anchor_session_id = S AND anchor_session_position <= TC) OR anchor_world_version <= baseline(S)` — and a legacy record (no anchor) by `0210`'s commit-instant law. "Never earlier than its unit's position" stands; "known at that position" now also means "recorded before that position sealed". |
| `0211` (header authority: "0210's law: a record of that session at or before it, or a record written before the unit at that position was committed") | the relation law the authorized reads wrap | Superseded for anchored records by C-2.2; `0211`'s reads (`thread_relations_known_v1`, `get_my_thread_relations_v1`, the Replay moment read v3) are unchanged in shape and wrap `0213`'s redefined reader. The applied migration file is historical text and is not edited; the authoritative statement is `0213`'s header and this table. |
| `0072` wording (the availability law; [`historical-projection-v1.md`](../../../historical-projection-v1.md)) | "Availability of an event in Session S at TC is exactly: `(session_id = S AND session_position <= TC) OR world_version <= baseline(S)`" | One sentence added: a World Semantic Clock version may carry no event row (a name, alias or relation revision); membership is by event version ≤ baseline, so such a version is harmless. The relation ledger's anchored records are a family under the law. |
| LIVE-KNOWLEDGE-MOTION-01 amendment, K-1.4 | "The minimum authoritative distinction … is for the Product Owner" | Decided (D-CTKL-02, S2): the `0210` writer advances the World Semantic Clock and anchors each record; the four residual limits of K-1.4 are expected to fall, their withdrawal confirmed only by CP-2's integrated evidence (§5.4) (a relation written between two reads of one revision is seen at its own later revision and animates; a withdrawal is stated at its own revision; another Session's relation is known by this Session's events or baseline, never by position alone; nothing plays "one commit late" for want of a revision). K-1.4's same-revision rule stays as written — it is simply never reached for relations. |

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
