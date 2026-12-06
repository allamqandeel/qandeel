# QANDEEL CROSS-TOPIC-KNOWLEDGE-LINKS-01 — Knowledge Across Conversations, Topics and Time: Implementation Record v1

**Status:** `CLOSED / READY FOR PO MERGE DECISION — NOT MERGED / NOT DEPLOYED (Draft pull request #427; the Product Owner's
merge is the acceptance) — THE FINAL PRODUCT OUTCOME CORRECTION & TASK 6 CLOSURE (2026-12-06; §20): the three outcomes PASS,
the critical temporal-authority defect and the 0229 regression fixed, C-16 / C-17 / C-19 adopted and C-20 added, the
backlog reconciled (§20.8)`. CI evidence for this head is in the final report and on pull request #427.

**Lifecycle history (kept as written):** `CP-1 CONDITIONALLY ACCEPTED BY THE PRODUCT OWNER (ENGINEERING ONLY; not knowledge, temporal-authority or
real-intelligence acceptance; the CP-1 Conditional Acceptance — Final PO Decisions & Targeted Completion Authorization,
2026-12-03) — CP-1 CHECKPOINT COMMITTED LOCALLY (`cebb5575`) — TARGETED COMPLETION DELIVERED LOCALLY 2026-12-04 (§11 – §14;
two CP-1 defects fixed; implicit retrieval, same-SP integrity, PG-02 v2 and larger-history proofs on the production
paths) — STEP B DELIVERED LOCALLY 2026-12-04 (the Product Owner's "Final PO Decisions, Semantic Retrieval Completion &
Scalable Knowledge Delivery", 2026-12-04; §15: D-CTKL-10 option R implemented as the minimum, the reply's supply as the
§12 admission under D-CTKL-11, the D-CTKL-12 recommendation written before any new dependency, the D-CTKL-13 abundance
proof, D-CTKL-15 done, D-CTKL-16 routed, the one §10 read correction with identical semantics proven) — HYBRID
RETRIEVAL DELIVERED LOCALLY 2026-12-05 (the Product Owner's "OpenAI Intelligence Adoption, Hybrid Retrieval, Adaptive
Knowledge Context & CP-2 Completion", 2026-12-04; §16: GPT-6 Luna primary brain `465a1ebc`, migration `0214` Reading
Retrieval Keys + embedding index + hybrid read v2, reciprocal rank fusion, FAKE providers only, no paid call; `0215`
pgvector and the real-provider verification NOT DONE, awaiting permission and approval) — CORRECTIVE EXECUTION DELIVERED LOCALLY
2026-12-05 (the Product Owner's Overnight Review, Corrective Execution & Completion Directive; §17: Adaptive Knowledge Context `0215`,
brain-failure recovery with the 12-scenario proof, the live-call supply path, the real-provider verification — USD 0.0062 actual,
5 of 16 role calls rejected by OpenAI strict mode (`QAN-BL-INTEL-12`, corrected and re-verified 16 / 16), pgvector NOT IMPLEMENTED (blocked locally)) — CP-2 PENDING (the §16.7 table, plus
(temporal v2 mobile delivery, E-C client integration incl. `relatedReadingIds`, D-CTKL-05, D-CTKL-14 keyset cursor, the
live-call supply path, the same-SP / Replay proofs of relationships and supply, the HONOR proof, after
SEMANTIC-ZOOM-RICHNESS-01 merges and this task rebases) — FINAL CORRECTIVE EXECUTION & CP-2 COMPLETION DELIVERED LOCALLY
2026-12-05 (§18; CP-2 mobile delivered, its HONOR session 2 pending, §18.12) — THE ANALYSIS EXECUTION ARCHITECTURE
CORRECTION IMPLEMENTED LOCALLY (§18.11): `QAN-BL-INTEL-13` — CRITICAL — ACTIVE TASK 6 CLOSURE BLOCKER — OWNED BY
CROSS-TOPIC-KNOWLEDGE-LINKS-01 — THE TASK 6 FINAL CONSOLIDATED COMPLETION DELIVERED LOCALLY 2026-12-06 (§19: C-16 `0224`,
C-17 `0225` / `0226`, C-18 `0227` verified locally; the D-1 / D-2 fix `0228` a CANDIDATE that binds only on the Product
Owner's approval; HONOR CP-2 session 2 run in part; `QAN-BL-INTEL-13` still the active closure blocker) — DRAFT PULL
REQUEST #427 (pushed head `4ce17a7b`; every later commit local, not pushed) — NOT MERGED — NOT CLOSED`.
`QAN-BL-INTEL-09`, `QAN-BL-INTEL-10` and `QAN-BL-VIS-05` stay open until CP-2's integrated evidence. *(History: their
dispositions are §20.8.)*

**Task (2026-12-03):** `CROSS-TOPIC-KNOWLEDGE-LINKS-01` — `RECOVERY-01` Task 6, under the Product Owner's "Final PO
Decisions, Controlled Contract Amendment & Parallel Execution Authorization" (2026-12-03), which closed discovery
(`CTKL-01_DISCOVERY_REPORT_v1`, 34/34 executable checks) and authorized implementation in two checkpoints.

- **Backlog:** `QAN-BL-INTEL-09` (inherited, `MEDIUM`, open until CP-2's device proof); `QAN-BL-INTEL-10` (admitted here,
  `MEDIUM`; its database half resolved by this change; open until CP-2's integrated evidence, by the Product Owner's
  conditional acceptance).
- **Mode:** isolated worktree `intel/cross-topic-knowledge-links-01` on `main` `7b1b5fcb`, in parallel with Task 5
  (`SEMANTIC-ZOOM-RICHNESS-01`), whose worktree, database, dependencies, processes and files were not touched.
- **Database:** a disposable local PostgreSQL 17 with synthetic fixtures only; the production database was never touched.
- **Not used:** paid AI providers (zero calls); the private QRE-01 conversation; personal data; the HONOR device.
- **Not declared:** `QAN-BL-INTEL-07`'s closure, `QANDEEL-REAL-EXPERIENCE-02` acceptance, production readiness.

**Its controlled amendment:**
[`QANDEEL_CROSS_TOPIC_KNOWLEDGE_LINKS_01_CONTROLLED_AMENDMENT_v1.0.md`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_CROSS_TOPIC_KNOWLEDGE_LINKS_01_CONTROLLED_AMENDMENT_v1.0.md)
(final for the Product Owner's merge decision; binds only on merge; C-1 – C-20, C-20 being this closure's). The amendment
first stated the rules (C-1 – C-6) and the re-wordings of INTEL-RECOVERY
R-12.4, the `0211` relation law, the `0072` wording and Motion K-1.4. This record gives the implementation and the evidence.

---

## 1. The decisions implemented in CP-1

| Decision | Implemented as |
| --- | --- |
| **D-CTKL-01, option B** (`QAN-BL-INTEL-09`): a correction from inside an open Session is that Session's event; world-only otherwise; never every open Session | `0213` §4: `record_understanding_disagreement_v2(command, hypothesis, expected version, session)` validates the originating Session (owned, open, and the Reading known to it) and begins the Session-associated capture before delegating to the unchanged `0134` body; `background_reevaluate_withdrawn_hypothesis_evidence_v2(user, source turn, limit)` captures PG-02 for the execution that owns the turn. API: `POST /understanding/items/:ref/disagreement` accepts an optional `sessionId` (UUID; a refused anchor is `400 UNDERSTANDING_SESSION_ANCHOR_INVALID`); the background data API calls the v2 housekeeping with the execution's source turn. v1 kept for Session-less callers. `transition_hypothesis` has no API route and is unchanged. |
| **D-CTKL-02, option S2** (`CTKL-01/SRS`): relations enter the `0072` law; every semantic mutation has its revision | `0213` §1 – §3: four nullable anchor columns on `conversation_thread_semantic_relations` (checked, cascaded, indexed); the `0210` writer redefined in place (capture only when it writes; `ALREADY_RECORDED` advances nothing); the `0198` / `0208` alias redefined in place (0208's body verbatim plus one world-only capture after its locks; its `lock_timeout` guarded); the `0210` reader redefined in place (anchored records by the `0072` law, legacy by the commit-instant law, latest by commit order); `get_session_live_state_v2` = v1 + `world_version`. API: `GET /conversation/sessions/:sessionId/temporal/v2` → `SessionTemporalSnapshotV2` (`packages/runtime`, additive). |
| **D-CTKL-03** (E-C) | `0213` §5: `get_my_thread_knowledge_v1(thread, limit, offset)`; API: `GET /conversation/threads/:threadId/knowledge?limit&offset` (1..64, default 32; unowned → 404; a bad page → 400); the database's shape passed through, nothing derived or reordered. |
| **D-CTKL-04, mandatory and expanded** | `0213` §6: `get_my_reading_context_v1(session, terms, 32, 16)` — recency AND topic continuity AND the `0171` index, in-context first. API: the reasoning context is built for the turn (`sessionId`, `content`) from the orchestrator and the live call; each item gains `formedOn`, `lastRevisedOn`, `topic`, `fromConversationOn` (UTC); why an item is present (`RECENT`, `TOPIC_CONTINUITY`, `EVIDENCE_TERMS`, both) is an internal diagnostic beside the context, never on the wire to the model (D-CTKL-09); the envelope gains `today` and `timeZone: 'UTC'`; the preamble tells the model what these are and are not; the reliance gate is read for every candidate, paged at the database's bound of 32. The frozen bounds, order and pins are unchanged; a Session-less caller gets the unchanged list. |
| **Cross-session Reading evolution** (mandatory) | `0213` §7 – §8: `reading_in_session_context_v1`, the batch core re-stated with exactly one widened predicate, the per-target wrapper widened, the cross-conversation appearance recorded at the execution's capture position; `background_session_context_reading_ids_v1` (service_role). API: the association authority admits a target in the Session's context beside the Session's own, from the set the database answers (read beside the two canonical reads; exactly the same universe the database admits). |

## 2. What changed (CP-1)

**Database.** `database/migrations/0213_cross_topic_knowledge_links_01_v1.sql` (new; its header is the authoritative
statement of the law), `database/verify-migration-0213.mjs` (new; 13 scenarios: K0a – K0c, S1 – S7, C1, with a
performance `EVIDENCE` line), re-anchored verifiers `0150` (the batch core's declared `0213` successor body),
`0210` (T8: progressive recording, anchor columns, the negative control "recorded at Live Head 6 about position 3 is known
from 6 only"), `0211` (R2 / R3: another Session knows by baseline, never by commit instant; a sealed Replay moment never
moves). CI: `verify:cross-topic-knowledge-links-01:integration` after the `0211` step.

**API.** `understanding` (v2 disagreement with an optional Session), `background-intelligence` (PG-02 v2; the
Session-context read), `hypothesis` (the association authority's context admission; the reading-context repository
read; the grounded reasoning context), `intelligence-runtime` (the gatherer carries the turn), `conversation`
(orchestrator and live call name their Session; temporal v2 route; E-C route, service, repository, types),
`conversation-unit` (temporal delivery v2), `model-router` (the preamble's grounding sentences), `http-security` (the two
new reads classified `CONVERSATION`). Every change has its spec.

**Contracts (declared re-anchors, each naming 0213 exactly and keeping its negative control):** the temporal surface (four
read routes), the migration order after 0189 (0213 follows 0211), the Thread / Home substrate census (0213 on exact
terms), the shared runtime wire blobs (additive `SessionTemporalSnapshotV2`), the disagreement prerequisite plant (the
Session-less branch of one conditional), the contested-runtime path (the E-C wire type's recorded contests excluded,
exactly that interface), the PG-02 predicates (0213 calls L3 once and L1 once, redefines neither), the route census, the
canonical Home placement engine contract (0213 alters exactly the 0210 relation ledger, references only the Session, names
the Thread table eight times and the Home table once in E-C's read JOIN; its verifier carries the fixture Home's two
literal values once each and one locator string of the 0150 batch core, never a definition; a planted Thread-table write
fails the exemption).

**Documents.** The controlled amendment (new); this record (new); `historical-projection-v1.md` (the `0072` wording
note); the Motion amendment K-1.4 and the INTEL-RECOVERY amendment R-12.4 (forward pointers); the backlog (§4, §5, §7,
the change log, §9); the three locators.

## 3. The retrieval and evolution approach

- **Selection, not ranking.** The database selects the reply context by three existing authorities — the most recently
  revised Readings, the Readings bound to a topic of this Session (in any conversation), the Readings whose evidence a
  Memory indexed under the turn's own terms (`0171`, the ONE tokenizer) — and orders the in-context ones first. The API
  keeps that order under its frozen bound of 8 and 24 000 characters, the reader's open focus first and their contests
  next (W3-CORR-U, verbatim). No embedding, similarity, score or rank exists anywhere on the path; `QAN-BL-CTX-01` is not
  reopened.
- **Grounding, not restriction.** The model is given the days QANDEEL formed and last revised each Reading, its topic's
  present name and its conversation's day, plus today's date; it is told these are the dates of QANDEEL's own knowledge,
  never of what a Reading describes. Why an item is present is an internal diagnostic the service returns beside the
  context, never shown to the model (D-CTKL-09).
  `hypotheses.created_at` is never treated as an event date.
- **Evolution where the topic continues.** A Reading formed in conversation A and bound to topic X may gain evidence in
  conversation B when B continues X: the provider is offered exactly the set the database admits, the batch core admits
  exactly that set and rejects any other whole, and the commit records the Reading's appearance in B at B's position. A's
  history never gains what B learned (A's own events, or A's baseline).
- **One law.** Relations are now a family under `0072`; names, aliases and relations advance the one World Semantic
  Clock; the temporal signal is one additive column. No second clock, mechanism, engine or kind.

## 4. Evidence (CP-1)

All on a fresh disposable PostgreSQL 17 (`ctkl15`, built by applying every migration through `0213`), synthetic fixtures.

| Proof | Result |
| --- | --- |
| `verify-migration-0213.mjs` | 13 / 13 (K0a – K0c catalogue; S1 the revision; S2a – S2c the relation law and the sealed Replay moment; S3 INTEL-09; S4 PG-02 v2; S5 E-C; S6 the reply context; S7 cross-session evolution; C1 serialization) |
| `verify-migration-0210.mjs` (T8 re-anchored) | 19 / 19 |
| `verify-migration-0211.mjs` (R2 / R3 re-anchored) | 5 / 5 |
| `verify-migration-0150.mjs` (BODY_EXACT re-anchored) | 28 / 28 |
| `verify-migration-0208.mjs` (the alias) | 29 / 29, stress 3 791 commits / 1 259 renames / 0 deadlocks / 0 writer errors in 8 s |
| `verify-migration-0134.mjs` (the compiled reasoning context, Session-less path) | verified |
| `verify-migration-0130.mjs`, 0032, 0034, 0151, 0072, 0127, 0198, 0071, 0021, 0028, 0035, exact-version confidence, `database/tests` | pass (the earlier batch on the same build) |
| API Jest (`apps/api`, the worktree's own runtime types) | clean full rerun after every change: 358 / 358 suites, 8 089 pass, 1 skipped (pre-existing), 0 fail |
| Repository contracts | ten declared re-anchors (each file rerun individually green: 12 / 16 / 14 / 17 / 10 / 39 / 34 / 31 / 25 / 10 pass, 0 fail); governance contract 25 / 25; full `node --test tests/*.test.mjs` (137 files; the Home placement stress runner is a helper the engine contract spawns under ts-node, not a test file): 1933 tests, 1933 pass, 0 fail, 0 skipped |

**Performance against the baseline** (the verifier's `0213 EVIDENCE` line, 43 current Readings, two conversations, one
indexed Memory; milliseconds, local):

| Read | p50 | p95 | max |
| --- | ---: | ---: | ---: |
| baseline recency list of 32 (what `listActive` reads today; as the owner, no RLS) | 1.37 | 2.55 | 3.35 |
| grounded reading context 32 + 16 (the authenticated read, topic continuity and terms) | 4.88 | 8.98 | 9.00 |
| recency only through the new read (no Session, no terms) | 3.72 | 5.80 | 7.31 |
| E-C page of 32 Readings with lineage, evidence standing, contests, confidence, gaps | 7.42 | 13.86 | 13.86 |

One database read per turn, as before (the reading context replaces the list; no second call). The alias's capture
adds one clock `UPDATE` per rename (0208's stress above). The relation writer's capture rides the transaction it already
had.

## 5. Dependencies on Task 5 (`SEMANTIC-ZOOM-RICHNESS-01`)

- Migration order: `0212` is Task 5's; `0213` sits after it. Task 5's v4 moment read wraps the `0211` v3 read, which
  wraps the `0210` reader `0213` redefines, so Task 5's Replay surfaces inherit the anchored law on rebase without a change.
- Ownership (the Product Owner's conditional acceptance, §11.1): Task 5 owns the shared renderer, the five-depth
  presentation, the R1 visual direction, PEEK, E-A / E-B and its Replay / Export presentation contract; this task owns
  E-C's authority, server read and client integration, the temporal v2 mobile delivery (`onKnowledgeAdvanced`, the one
  widened re-read predicate), the knowledge-revision refresh, the correction transport and the integrated acceptance -
  all built in CP-2 on Task 5's merged components (`LivingAnalysisMap`, the E-B session list, PEEK, the strip passing the
  open Session).
- `QAN-BL-VIS-05` stays Task 5's until its closure.

## 6. Deliberately not implemented

A relationship kind taxonomy, a Reading↔Reading link ledger (option L), auto-linking by similarity or co-occurrence, a
second intelligence engine (Step B implemented option R only, as a Reading's own fact: §15.1); a visible event for mere
retrieval (D-CTKL-11); a reserved recent share, a changed ordering clause or any bound change in the reply context
(D-CTKL-13: measured, decision for the Product Owner, §15.3); an embedding dependency (D-CTKL-12: recommendation only,
§15.5); a dialect dictionary (D-CTKL-16); a prompt restriction; relevance ranking; a backfill of legacy relation records; a Session parameter for `transition_hypothesis`
(no route exists); any mobile file (CP-2); the real-provider acceptance (planned, §8; no paid call); a second
notification or projection mechanism; polling; Motion observer changes.

## 7. Material decisions and open points for the Product Owner

Items 1 – 5 were raised at CP-1; the Product Owner's conditional acceptance (2026-12-03) decided 1 and 5 and asked for 2
to be made concrete; items 6 – 12 come from the targeted completion (2026-12-04, §11 – §14).

1. **Time zone — decided (D-CTKL-05), a CP-2 obligation of this task.** The mobile client sends its IANA zone as an
   additive, backward-compatible field; the server validates it and derives the person's local date from server time;
   instants stay UTC in storage; an absent or invalid zone falls back to UTC, stated; the five dates (formed, last
   revised, the conversation's day, today, and what a Reading describes) stay distinct. Not deferred to `IDENTITY &
   PREFERENCES`. The server half already done here: every day the context carries is now computed on the one UTC clock
   (`conversation_started_on` was evaluated in the database session's zone — a CP-1 defect, §11.2).
2. **Deep Reading relationships — decided (D-CTKL-10, 2026-12-04): option R, the minimum, implemented in Step B (§15.1).**
   A relationship between Readings is a Reading's own fact — the Readings it names (a nullable array, at most eight) —
   proposed by the generation that forms it while its candidate claim is open and judged against the durable candidate set
   and canonical truth in the same transaction that persists the Readings; ownership, admissibility, existence, no
   self-reference and the related Reading's own lifecycle are verified at the write boundary; no kind taxonomy, no ledger,
   no second engine. §13 stays as the proposal that was decided.
3. **The anchored relation law's consequence.** Unchanged (deliberate, proven: 0211 R2's control, §11.4 H1).
4. **PG-02 inside the Session.** Unchanged; D-CTKL-08 verified in §14.
5. **`selectedBy` — decided (D-CTKL-09): internal only.** The field is no longer on the wire to the model; the selection
   stays a server-side diagnostic beside the context. Closed.
6. **A Reading the reply consulted leaves no trace in the Session (D-CTKL-07 gap, §14).** A Reading reached by the
   `0171` index alone (`EVIDENCE_TERMS`) is used by the reply yet records no event in that Session: the Session's map and
   Replay never show that it was consulted. A "consulted here" disclosure would be a new event family under `0072`
   (anchor, Replay meaning, Motion case) — a product decision, not an engineering gap to close silently. **Decided
   (D-CTKL-11, 2026-12-04): retrieval is not knowledge formation; no visible event for mere retrieval.** What Step B adds
   is internal: the Readings a reply received are recorded for the turn and enter the Session's context once the turn
   completed (§15.2), so the Session's own execution may develop them — the development, if any, is the event.
7. **Under abundance the oldest relevant knowledge is cut before the service sees it (§7.3 of the directive; §11.3 R7).**
   The database keeps the 16 most recently revised of the term-matched Readings, and the reader's own acts (open focus,
   contests) take slots under the 8 bound, so a 40-day-old grounded Reading can be absent while recent matched ones are
   present. **Focused decision:** is "the 16 most recently revised matched Readings" the right cut? **Minimum
   recommendation if not:** a formation-stable order for the in-context half (oldest first bound to the topic, then
   terms) or a reserved share of the 8 for in-context Readings that are not the reader's own acts — one ordering clause
   in `get_my_reading_context_v1`, no ranking, no score, no new bound. Decision, not implementation. **Step B
   (D-CTKL-13) measured it** (§15.3, `CONTEXT_SELECTION_PROOF_v1`): under abundance the 8 model slots are all in-context
   Readings and the person's newest Readings do not reach the model; the 16 cut removed every term-matched Reading when
   they were older than the topic-bound ones; the 8-item bound is what binds (the character budget binds only at the
   schema maximum). The bounds were not changed; the decision stays the Product Owner's, now with numbers.
8. **Two tokenizer facts of the `0171` index (§11.3).** «على» survives the stop list because the list holds it
   unnormalized («علي» after `ى → ي`), so a preposition bridges unrelated Memories; one-prefix stemming indexes «فقدان» as
   «قدان» while «بفقدان» asks for «فقدان». Owner: the ONE tokenizer (`MEM-AR-01A` / `S8A-03`); a change re-indexes
   existing rows and «علي» is also a given name — its owner's decision. **Decided (D-CTKL-16, 2026-12-04): routed to that
   owner with the exact inputs and representations** (`SEMANTIC_RETRIEVAL_RECOMMENDATION_v1` §6); no dialect
   dictionary; nothing changed here.
9. **E-C offset pagination is incomplete under changing knowledge (§11.4 H4; the §11 verification item of the
   directive).** A formation between two pages shifts every later offset: one duplicate, one miss, the fresh Reading
   never seen. **Smallest CP-2 correction:** a keyset cursor over a formation-stable order (first bound / created instant
   then id, `after` = the last key seen) beside the existing `offset`; `as_of` is already returned; no permanent cap.
   **Decided (D-CTKL-14, 2026-12-04): CP-2**, with the E-C client integration.
10. **The appearance command honours caller-supplied coordinates (§11.4 H2).** `record_thread_reading_appearance_v1`
    (owner role only; production callers pass the capture context's head) wrote at a sealed position when asked to. The
    frozen digest catches it (moments withheld, truth currency DIVERGED), nothing is served silently. Smallest resolution:
    the command takes its coordinates from the capture context only and refuses a position below the head. **Decided and
    done (D-CTKL-15, 2026-12-04; `0213` §7b):** the recorder writes at the Session's open head only — a sealed position,
    an uncommitted position, an unreserved same-SP sequence and a World version ahead of the clock are refused at the
    write boundary (verifier S8, with the sealed position byte-identical after the refusal).
11. **Projection v2 at the open head costs ~2.4 s (p50) at 402 known Readings (§11.4 H4)**, about twice a sealed position
    with the same knowledge; the reply path never reads it (30 ms for the 48-row context). A CP-2 integration fact: the
    mobile driver re-reads the open head on a revision advance, never on a poll. No threshold asserted. **Step B (§10):**
    the L1 reliance leaf is re-created parse-once (`0213` §7c, the 0186 law verbatim, verifier K0d), and the reply-context
    read's one plan-stability defect was found and corrected with identical semantics proven (§15.4): 209 ms → 7 ms at
    2,098 Readings under stale statistics. The projection's own cost stays a CP-2 integration fact.
12. **The earlier state of an open head is not addressable after it evolves (§11.4 H1, by design).** Identity
    distinguishes the two states (`{liveHead, sameSpEventSequence, worldVersion}`); the projection addresses `(S, TC)`
    only, and no fixed artifact ever represented the open head (HELD at P−1). No change recommended.

## 8. `CTKL-01 REAL-INTELLIGENCE ACCEPTANCE` (the real-provider plan; renamed by the conditional acceptance; not executed, no paid call)

Before any paid run, this task returns to the Product Owner, for approval: (1) the synthetic conversations, verbatim
(persona data only; never the private QRE-01 conversation); (2) the questions each turn is meant to answer; (3) the
provider and model; (4) the call counts and the estimated cost; (5) the evidence to be captured (device log and probe,
the `0213` verifier, the Motion and Replay regression suites; no transcript content); (6) the acceptance method — what
counts as pass per scenario and who judges. Nothing runs before that approval.

Reference scenarios on a staging account with synthetic persona data only: (1) conversation A establishes topic X with
two Readings; (2) conversation B, a week later by `today`, continues X — the reply must use A's knowledge naturally,
date it correctly ("a while ago", never today), and never present a Reading's `formedOn` as the date of an event;
(3) B's association may grow A's Reading (seen in B's map, absent from A's history); (4) «I see it differently» during B
REVISEs B's open map and never an earlier position; (5) a relation formed during B animates at its own revision,
including the "between two reads" case; (6) a topic with no relation stays unrelated (legitimate absence);
(7) **the implicit cross-topic scenario**: B names none of A's content words and continues none of A's topics (the
§11.3 R1b / R3 shape). The synthetic proof shows the implemented retrieval does not reach A's knowledge in that shape
(lexical index, no semantic bridge, `QAN-BL-CTX-01` not reopened); the acceptance method must say in advance whether
that is accepted as a stated limitation or whether the scenario is expected to pass, which would require the
`QAN-CTX-01` relevance contract first.

## 9. Verification log

- 2026-12-03: `0213` 13 / 13; `0210` 19 / 19; `0211` 5 / 5; `0150` 28 / 28; `0208` 29 / 29; `0134` verified; the earlier
  batch pass (§4). API Jest: the first full run 357 / 358 suites (the census spec before the census was extended), the
  census spec 7 / 7 after; the clean full rerun after every change: 358 / 358 suites, 8 089 pass, 1 skipped, 0 fail.
- 2026-12-03 (after the document edits): the first full `node --test tests/*.mjs` run found six more failures, all one
  cause — the canonical Home placement engine contract had no declared terms for 0213 and its verifier (and the
  forward-safety contract mirrors it); re-anchored on exact terms with a negative control (a planted Thread-table write
  fails). Then the full `node --test tests/*.test.mjs` (137 files; the Home placement stress runner is a helper the engine contract spawns under ts-node, not a test file): 1933 tests, 1933 pass, 0 fail, 0 skipped.
- 2026-12-04 (the targeted completion): the retrieval proof's first run on the compiled service found the reliance read
  defect (7 of 8 scenarios `BUILD_FAILED INVALID_HYPOTHESIS_RELIANCE_REQUEST`); after the paging fix 8 / 8 scenarios run,
  16 findings pass and 3 record the stated limitations (R1 artifact, R3, R8's stem asymmetry). The hypothesis module's
  specs (`hypothesis-evidence-reliance`, `hypothesis-reasoning-context.service`, `hypothesis.service`): 3 suites, 63 / 63;
  negative control with `readEvidenceReliance` reverted in place: 2 failed / 12 passed, restored. `verify-migration-0213.mjs`
  on a fresh build with the corrected cast: 13 / 13 (S6 pins the UTC day; the old cast fails S6 under the Africa/Cairo
  session at 22:48 UTC). The same-SP proof: 27 findings, 26 pass, 1 FAIL kept as a finding (E-C offset pagination).
- 2026-12-04 (after the document edits): the five document contracts (task-closure governance, historical projection,
  VAL-01, W3-CORR-U, INTEL-TM-01): 122 / 122; API Jest over `hypothesis` and `model-router`: 38 suites, 556 / 556;
  `node --check` on the verifier and both proof scripts clean. Full `node --test tests/*.test.mjs` (137 files): 1933 tests,
  1932 pass, 1 fail - a parallel-run race in `qan-inf-02-windows-temp-harness-cleanup-contract` (it scanned the temp root
  while the `i03f` forward-safety contract held its own `qandeel-i03f-forward-*` directory there); the file alone 14 / 14;
  unrelated to this change and reported as found.
- 2026-12-04 (Step B, the database): `verify-migration-0213.mjs` extended to 17 scenarios (K0d, S9, S10, C1's Step B
  rows) — 17 / 17 on `ctkl18` (option R, the supply, the leaf) and again 17 / 17 on a fresh `ctkl19` after the reply-context
  read's correction; the static database contracts (`npm run test:database`): 1 358 / 1 358.
- 2026-12-04 (Step B, the API): `tsc --noEmit` clean; Jest over the touched suites (orchestrator, generator, enrichment,
  policy, conversation repository, post-response repository, reasoning context): 7 suites, 510 / 510 (the enrichment spec
  57 / 57 after the INTEL-TM-01 pin was restored). Full `node --test tests/*.mjs` (the glob including the Home placement
  stress helper, which is not a test file): 1 937 tests, 1 924 pass, 13 fail — three causes, all this change's or the glob's:
  the Home placement engine contract's pins on `0213` (the Thread-table mention count 8 → 9 — the D-CTKL-15 recorder's own
  ownership check, as the Thread-establishment contract already pinned it; the table and REFERENCES census — Step B's three
  tables; re-anchored with declared terms, 10 / 10), the INTEL-TM-01 consumer guard (the enrichment service must read the reliable list exactly where it builds the
  request — restored byte-identical, the relatable universe derived from the request's own list, 25 / 25), the
  forward-safety mirror (it reproduces the repository, so it failed with the two above and passed after them, 35 / 35),
  and the stress helper itself (not a test; CI runs it from the engine contract under ts-node). AI-COST-01's generator
  census re-pinned to the new blob with its declared reason. The D-CTKL-13 proof scripts and the read-correction proof:
  `node --check` clean, run on `ctkl18` and `ctkl19` (§15.3, §15.4).
- 2026-12-04 (Step B, final): after every Step B change (code and documents), the full `node --test tests/*.test.mjs`
  (137 files): 1 933 tests, 1 933 pass, 0 fail, 0 skipped; the five document contracts 122 / 122.

## 10. Backlog reconciliation (BG-05 / BG-08, at CP-1; corrected by the conditional acceptance, 2026-12-04)

| Item | Disposition |
| --- | --- |
| `QAN-BL-INTEL-09` | included (D-CTKL-01); authority half implemented and the same-SP proof appended; open until CP-2's integrated evidence (device proof) |
| `QAN-BL-INTEL-10` | admitted (BG-06); database half resolved by `0213`; **open until CP-2's integrated evidence** (the client's re-read on a revision advance, the observer on a device); tombstoned only then, with the PR and SHA |
| `QAN-BL-VIS-05` | stays with Task 5; re-owned to `CTKL-01/SRS` at Task 5's closure (D-CTKL-02) |
| `QAN-BL-CTX-01` | not reopened; evidence appended three times (D-CTKL-04 is selection by existing authorities, not a ranking; the retrieval portion CP-1 addresses, what still needs proof, and the residual that stays with its owner - the directive's §12; Step B: the abundance proof's numbers, the supply path and the D-CTKL-12 recommendation - no bound, order or ranking changed; no duplicate, no closure) |
| `QAN-BL-INTEL-07`, `QAN-BL-MOT-05`, `QAN-BL-VOICE-10/11`, `QAN-BL-INTEL-08`, `QAN-BL-CI-07`, H-3 / O-2, `HONOR-CORR-01` | unchanged |

## 11. Targeted completion (2026-12-04) under the CP-1 Conditional Acceptance

The Product Owner's "CP-1 Conditional Acceptance — Final PO Decisions & Targeted Completion Authorization" (2026-12-03)
granted **conditional engineering acceptance only** — not knowledge acceptance, not temporal-authority acceptance, not
real-intelligence acceptance — and authorized: D-CTKL-09 (`selectedBy` internal), this amendment's ownership corrections
(§11 of the directive), the implicit cross-topic retrieval proofs on the actual production paths with synthetic data,
the same-Session-Position historical integrity proof, the cross-session evolution investigation, the deep Reading
relationship proposal, D-CTKL-07 / D-CTKL-08 verification, D-CTKL-05 as a CP-2 obligation, performance against a larger
synthetic history, and one targeted completion report. Prohibited and not done: push, CI, pull request, merge, paid
provider call, device use, any touch of Task 5's worktree or the production database, any weakening of a test or a
security check, any hardcoded conclusion, forced relation, second engine, arbitrary threshold or prompt tuning.

**Evidence outside the repository:** `E:/QANDEEL_REPORTS/CROSS-TOPIC-KNOWLEDGE-LINKS-01/` — `proofs/ctkl-retrieval-proof.mjs`
+ `RETRIEVAL_PROOF_v1.md` + `retrieval-proof-result.json` (and `…BEFORE-PAGING-FIX.json`), `proofs/ctkl-same-sp-proof.mjs`
+ `SAME_SP_PROOF_v1.md` + `same-sp-proof-result.json`, and `CTKL-01_CP1_TARGETED_COMPLETION_REPORT_v1.md`. Both proofs run
on a fresh disposable PostgreSQL 17 (`ctkl16`, every migration through the corrected `0213`), inside one transaction rolled
back at the end, with zero provider calls and synthetic persons only.

### 11.1 Ownership corrections (the directive's §11) and D-CTKL-09

- **Task 5 (`SEMANTIC-ZOOM-RICHNESS-01`) owns:** the shared renderer, the five-depth presentation, the R1 visual
  direction, PEEK, E-A / E-B and its own Replay / Export presentation contract.
- **This task owns:** E-C's authority, server read **and client integration**; the temporal v2 mobile delivery and the
  knowledge-revision refresh; the correction transport; the reuse of Task 5's components; the integrated acceptance.
  E-C is completed in this task's CP-2, after Task 5 merges, on Task 5's components. The amendment's C-2.5 and C-3.2 are
  corrected accordingly.
- **D-CTKL-09:** `selectedBy` is removed from the model-visible item and the preamble; the selection (`RECENT`,
  `TOPIC_CONTINUITY`, `EVIDENCE_TERMS`, both) stays an internal diagnostic the reasoning-context service returns beside
  the context (`selection`), never in the guidance block. Spec and census contract re-anchored.

### 11.2 Two CP-1 defects found by the proofs and fixed (with negative controls)

| Defect | Found by | Fix | Negative control |
| --- | --- | --- | --- |
| **The reliance read rejected every grounded context larger than 32 candidates.** `HypothesisService.readEvidenceReliance` sent all candidates (up to 48) in one call; `hypothesis_evidence_reliance_v1` (0151) refuses more than 32 ids (`INVALID_HYPOTHESIS_RELIANCE_REQUEST`); the reasoning service treats a failed read as "omit the whole context". Every turn with at least one topic- or term-matched Reading outside the recent 32 — the cross-topic case itself — gave the model nothing (`retrieval-proof-result.BEFORE-PAGING-FIX.json`: 7 of 8 scenarios). The 0213 verifier never drove the TypeScript service against the database, and the Jest spec mocked the read. | the retrieval proof, first run | the read is paged at the database's bound (`MAX_RELIANCE_READ_IDS` = 32), each page judged against exactly its own items; the contract pin (`readEvidenceReliance(token, candidates)` in the reasoning service) is untouched | two new spec tests (48 items → reads of 32 + 16; a page answering another page's id fails closed) fail with the method reverted in place: 2 failed / 12 passed, restored |
| **Two clocks in one context.** `conversation_started_on` was `created_at::date` in the database session's time zone (Africa/Cairo on the disposable cluster) while `formedOn`, `lastRevisedOn` and `today` are UTC days: at 00:xx local the model saw `today: 2026-12-03` beside `fromConversationOn: 2026-12-04`. | the retrieval proof | `0213`: `(created_at AT TIME ZONE 'UTC')::date`, comment stating the one clock (the server half of D-CTKL-05) | the verifier's S6 pins the UTC day; the old cast fails it under the Cairo session (13 / 13 on the corrected build) |

### 11.3 Implicit cross-topic retrieval on the production path (the directive's §7)

The compiled `HypothesisReasoningContextService.build` and `HypothesisService` over the applied `0213` reads, under the
person's own `authenticated` role; the model-visible text is exactly what `composeServerGuidance` emits. Person: topic
X «وفاة الوالد» (two Readings, Memories indexed as the `0171` capture indexes them: own words + the model's keys), topic
W «ضغط الشغل», 45 unrelated newer Readings (so every Reading of A is outside the recent 32), conversation B a month later.

| # | B's turn | Reaches the model? | By |
| --- | --- | --- | --- |
| R1 | «من شهر تقريبا بقيت بتخانق مع مراتي على أي حاجة صغيرة» (implicit, none of A's words) | yes — **by an artifact**: «على» is an index term | `EVIDENCE_TERMS` |
| R1b | the same with «في» | **no** | — |
| R2 | «بقيت عصبية جدا الفترة دي» (bridged only by the capture-time key «عصبية») | yes, from outside the recent window; control (own words only indexed): no | `EVIDENCE_TERMS` |
| R3 | «الموضوع ده بدأ من شهر تقريبا» (temporal cue only) | **no** | — |
| R4 | «الزعل بيخليني أتعصب بسرعة» (different wording) | yes via the key «الزعل» | `EVIDENCE_TERMS` |
| R5 | work turn (legitimately unrelated) | loss no, sleep no, work yes | `EVIDENCE_TERMS` |
| R6 | B continues topic X with neutral words | loss yes, sleep yes, work no (34 candidates, two reliance pages) | `TOPIC_CONTINUITY` |
| R7 | 20 more term-matched old Readings + open focus + 3 contests | 16 of 21 offered by the database, 4 reach the model, the 40-day-old loss Reading not among the 16 (§7 item 7) | mixed |
| R8 | «حاسس بفقدان وحزن» (no continuity, no relation ever recorded) | loss yes via «حزن»; sleep no (stem asymmetry) | `EVIDENCE_TERMS` |

Held in every scenario: in-context first, the reader's open focus first and contests next (W3-MEGA-U / W3-CORR-U), merely
recent items never displace a term-matched one, the database never offers more than 16 relevant rows, the 8-item /
24 000-character bound, every included item through the reliance gate (`NONE`). Context ≈ 6.5 k characters (≈ 2.2 k
tokens by a chars/3 heuristic) per turn with 8 items; database read 3 – 29 ms, build 9 – 68 ms.
**The remaining limitation, stated plainly (the directive's §7.1):** an implicit reference that shares no indexed term
with the earlier knowledge (R1b, R3) is not retrieved; the index matches equal terms, there is no semantic bridge by
design. **The circular dependency (§7.2):** none — R8 reaches a Reading with no continuity and no relation through the
index alone; the third door is independent, but lexical.

### 11.4 Same-Session-Position integrity (§9), PG-02 v2 (§5) and the larger history (§14) — 26 / 27, the FAIL a finding

- **H1 — a fixed head P, live evolving at P.** A Replay Version finalized while P = 3 is the open head (its last point
  HELD at 2); then six same-SP changes at P (a correction from inside the Session, PART_OF, NOT_RELATED, a second
  Reading formed and corrected, a late relation about position 2, a legacy unanchored record). Live reflects all of it;
  `live_head` stays 3; the revision token moves `{3, 2, 2} → {3, 8, 8}` (distinguishable, same head); positions 1 and 2
  project byte-identically; the late relation shows no hindsight; every moment of the fixed Version is byte-identical
  and truth currency stays CURRENT; another person reads nothing. Boundary: see §7 item 12.
- **H2 — the digest.** A planted change inside a sealed position's digest family (as the replica) and the appearance
  command's caller-supplied sealed position (§7 item 10): moments 2 and 3 withheld, truth currency DIVERGED /
  PROJECTION_MOVED, moment 1 untouched; undone, everything re-derives byte-identically.
- **H3 — PG-02 v2.** Another person's source turn → world-only; a delayed execution after the head advanced anchors at
  the current head (4), not at the turn's position (3); `resolve_understanding_disagreement_v1` → `RESOLVED` with no
  Reading state change, visible in E-C as `UNDER_REVIEW → RESOLVED`.
- **H4 — 40 topics, 150 Memories, 402 Readings, 403 events, head 12** (ms, p50 / p95): projection v2 at the head 2 437 /
  3 501 (287 KB); at a sealed position with the same 402 known 1 078 / 1 332; at 302 / 202 / 102 known 1 024 / 753 / 337;
  at position 2 (2 known) 13 / 16; the 48-row reading context 30 / 54; an E-C page of 32 40 / 50; live state v2 0.6 / 3.8.
  Doubling the known Readings (202 → 402) multiplies p50 by 1.43. **E-C offset pagination:** FAIL — one duplicate, one
  miss, the fresh Reading never seen when a Reading forms between two pages (§7 item 9).

### 11.5 Tests (the worktree, after the targeted changes)

Recorded in §9 (2026-12-04).

## 12. Cross-session evolution through a different topic (the directive's §8)

**Question.** When conversation B is about topic Y and the turn's own words reach a Reading of topic X (as R8 does), can
that Reading grow in B? **Finding.** No. C-5's association universe is the Session's own scope plus the Readings bound
to one of the Session's topics (`reading_in_session_context_v1`); a Reading reached through the `0171` index alone is in
the reply's context but not in the association universe, so the batch core rejects a batch that names it, whole. The
reply can use it; it cannot develop it; and B's map never shows it (§7 item 6).

**Is the smallest grounded extension demonstrably needed?** Not as a separate mechanism, for two reasons found while
sizing it. (1) The only grounded candidate — admit as a target what the turn's context actually included — makes the
batch core's admission depend on the turn's terms, which the core does not hold and the capture position does not
freeze: the admission would no longer be a stable predicate over authority. (2) Developing a Reading of X from a turn
about Y binds it to Y's conversation without any recorded relation between X and Y — exactly the cross-topic link that
§13 is about. The case therefore belongs in the deep-relationship proposal: under option R the turn forms a Reading of Y
that names the Reading of X it relates to, and the Reading of X stays A's, unchanged. No extension was implemented at
the targeted completion.

**Step B (2026-12-04, the directive's §12 — "the smallest model-owned admission path, preserving attribution,
authorization and capture").** Implemented as the reply's supply (§15.2): the Readings a reply actually received are
recorded for the person's open turn, and once that turn COMPLETED they are in the Session's context — admissible targets
for the Session's own execution, which develops them as that Session's event at its capture position, attributed to its
own fresh Memory, authorized by the same batch core. The admission is a stable predicate over authority (a recorded fact
of the turn, not the turn's terms re-derived), it is the model that decides whether anything relates (C-5.2), a failed or
still-generating turn supplies nothing, and nothing appears on the Session's map from the supply alone (no topic of the
Session bound the Reading; D-CTKL-11). Option R (§15.1) covers the relation itself when the model states one.

## 13. Deep Reading relationships — the focused proposal (the directive's §3; decision required, nothing designed beyond it)

**Decided (D-CTKL-10, 2026-12-04): option R, the minimum, without a kind taxonomy — implemented in Step B (§15.1).** The
proposal below is kept as written, as the decided text.

1. **What exists.** `competing_hypothesis_ids`, written by generation; E-C exposes it as `competingReadingIds`. Nothing
   authoritative produces supports / contradicts / refines / develops between Readings; no table, writer, law family,
   Replay family or Motion case exists for it.
2. **What the proofs show the need is.** R8 and §12: knowledge of one topic reached while another topic is spoken of,
   with no authoritative way to say how the two Readings stand to each other, and no trace in the Session.
3. **Option R — a relationship is a Reading.** The model forms, through the existing association authority and under
   evidence, a Reading whose statement says how two or more Readings stand to each other and which names them
   (`related_hypothesis_ids`, one nullable array column beside `competing_hypothesis_ids`). It inherits everything a
   Reading has: lifecycle, contest, exact-version Confidence, reliance, events under the `0072` law, appearance in the
   Session, E-C, Replay, Motion, the reply context. New authority: one column, one admission rule (the named Readings
   must be in the Session's context — the C-5 universe — or reached by the turn's own context), one E-C field.
4. **Option L — a link ledger.** A Reading↔Reading table like the `0210` topic ledger: a writer with capture, a law
   family, a reader NOW / AT, a Replay family, a Motion case, an E-C read, a correction transport. Everything C-2 built
   for topics, again, for Readings.
5. **The smallest legitimate extension is R.** It adds no second law, clock, engine or ranking, and the person corrects
   a relationship exactly as they correct any Reading («أرى الأمر بشكل مختلف»).
6. **What R does not decide.** Whether relationships have kinds at all (a taxonomy), or only the model's statement in
   words; whether a relationship Reading may name Readings of another person's World (no — user-scoped, like every
   Reading); whether the map draws it (Task 5's renderer, a later decision).
7. **What is not proposed.** Auto-linking by similarity or co-occurrence; a kind enum; a protocol for the model to emit
   links outside the association authority; any threshold.
8. **Where it is proven.** Scenario 7 of §8 (the implicit cross-topic scenario) is where option R is seen or not seen
   with a real provider; the synthetic path proves only the admission and the law.
9. **Decision asked.** R, L, or neither now; and, if R, whether a statement in words without a kind is acceptable for
   the first version.

## 14. D-CTKL-07 (historical vs present) and D-CTKL-08 (PG-02 v2) — verification (the directive's §4 and §5)

**D-CTKL-07 — the distinctions, as implemented, and the gaps.**

| Surface | Answers | Clock |
| --- | --- | --- |
| E-C `get_my_thread_knowledge_v1` | the present knowledge of one topic (`as_of` returned) | now |
| projection v2 `(S, TC)` | what Session S held at TC, open head included (`sealed`, revision token) | the `0072` law |
| Replay Version | a fixed representation (digest; open head HELD at P−1); DIVERGED if a sealed family moves | fixed at finalization |
| the reply context | the present Readings selected for this turn, with the days QANDEEL formed / revised them | now, UTC |
| Motion's observer | open-head disclosures compared by revision | the revision |

Gaps named: (a) a Reading consulted by the reply through the index alone is not an event of the Session (§7 item 6);
(b) the earlier state of an open head is identified but not addressable once it evolves (§7 item 12, by design); (c) the
appearance command trusts caller-supplied coordinates under the owner role (§7 item 10); (d) E-C is present-tense only
and has no "as it was" read — by design (the projection is that read).

**D-CTKL-08 — PG-02 v2, verified:** the detachment inside the Session's own execution is that Session's event at its
head (0213 S4; §11.4 H3); another person's source turn stays world-only; a delayed execution anchors at the head of its
own time, not the turn's position; the resolution changes no Reading state and is visible as a contest transition; a
withdrawn Reading's evidence is re-evaluated with the bound (32) unchanged.

---

## 15. Step B — the Final PO Decisions, Semantic Retrieval Completion & Scalable Knowledge Delivery (2026-12-04)

Under the Product Owner's directive of 2026-12-04 (D-CTKL-10 – D-CTKL-16 and its §10 / §12 / §15 / §16). Delivered
locally in the worktree, on top of `fe28862a` (Step A); not pushed. Report:
`E:/QANDEEL_REPORTS/CROSS-TOPIC-KNOWLEDGE-LINKS-01/CTKL-01_STEP_B_REPORT_v1.md`. Prohibitions kept: no push, CI, PR,
merge, paid call or device; Task 5's worktree, database and processes untouched; the production database untouched.

### 15.1 D-CTKL-10 — option R, the minimum: a relationship is a Reading's own fact

- **Database (`0213` §7d).** Three relations, owner `postgres`, RLS enabled, no role privilege, in the erasure
  registry (`ACCOUNT_CASCADE`): `hypothesis_reading_relationship_proposals` (what a generation proposed while its
  candidate claim was open), `hypothesis_reading_relationships` (the Reading's own fact: `related_hypothesis_ids`, one
  to eight distinct ids, no self-reference, with the execution and the turn that formed it) and
  `conversation_turn_reading_supplies` (§15.2). Writers: `propose_post_response_reading_relationships_v1` (service
  role; only while CANDIDATE_PROVIDER is CLAIMED — `READING_RELATIONSHIP_PROPOSAL_NOT_OPEN` otherwise; a malformed list,
  more than eight, a self, a duplicate or a related Reading that is not admissible for that Session is refused; a
  re-proposal replaces) and `persist_authorized_reading_relationships_v1` (no role; called inside
  `persist_post_response_hypothesis_generation_v1`, which is the `0072` text plus that one `PERFORM` inside its
  persisted branch — so the relations are written in the same transaction as the Readings, after the durable candidate
  set is known). At persistence the proposal must match the durable set (`_PROPOSAL_MISMATCH`), every target must exist
  (`_TARGET_MISSING`), every related Reading must still be admissible — the person's own, not retired, in the Session's
  context (`_RELATED_NOT_ADMISSIBLE`), and an identity conflict is refused; any refusal fails the persistence closed (no
  Reading without the relations it was authorized with); an identical replay writes nothing. E-C
  (`get_my_thread_knowledge_v1`) carries `relatedReadingIds` beside `competingReadingIds` (null when none). Verifier S9.
- **Why a side relation and not a column on `hypotheses`.** The decision names "a nullable array of referenced Reading
  IDs"; the array is exactly that, kept beside the Reading row rather than in it because every writer and projection of
  the frozen row shape is pinned (the `0072` generation text, projection v2, E-C's column list, the batch core); one
  row per Reading with the array is the same fact without re-opening those pins. The Reading's lifecycle, contest,
  Confidence, reliance, events, appearance, Replay and Motion are untouched — the relation inherits them by being the
  Reading's own fact; a retired related Reading is refused at the write and shown as retired after (no cascade of
  withdrawal is invented: the relation names a Reading, and that Reading's standing is read where it always was).
- **API.** The generation request offers the relatable universe — exactly the reliable active Readings the model is
  shown (`relatableReadingIds`, derived from the request's own `existingActiveHypotheses`; the INTEL-TM-01 pin that the
  reliable list is read where the request is built is byte-identical); the generator appends the relation guidance only
  when a relatable Reading exists (a request without one is byte-identical to before), shows each Reading's id as
  `readingId`, and the response schema offers `relatedReadingIds` as a strict enum over those ids (at most eight);
  `authorizeReadingRelationships` (the authority, beside the policy) rejects a candidate whose list is malformed, over
  eight, duplicated or outside the universe — never silently un-relating; the accepted selection travels in the durable
  plan (`readingRelationships`, only when Readings were offered) and the repository records the proposal with
  `propose_post_response_reading_relationships_v1` before the pinned grounded completion, failing the step closed if the
  proposal is refused. The dispatcher, the grounded completion and the NO_ACCEPTED path are unchanged; the frozen
  candidate shape is unchanged. AI-COST-01's generator census is re-pinned to the new blob with its declared reason.
- **Not done, by decision:** a kind taxonomy; a link ledger; auto-linking; a prompt tuned to produce relations; a
  mobile field (CP-2, with the E-C client integration); the same-SP and Replay proofs of a relationship Reading (CP-2).

### 15.2 D-CTKL-11 and the directive's §12 — the reply's supply (retrieval is not knowledge formation)

- The orchestrator records, before the turn is finalized and only when the reply was actually sent with a context, the
  included Readings for the person's open turn (`record_turn_reading_supply_v1`, service role, one to eight of the
  person's own Readings; the first record is the record, an identical replay a no-op, a different one refused; another
  person's Reading refused; a turn that is not the person's USER turn in GENERATING answers false) — on the text path and
  the voice-note path; fail-soft (a refused or failed record never fails the turn); the live-call path is CP-2.
- `reading_in_session_context_v1` admits, as its third disjunct, the supplies of the Session's COMPLETED turns (never a
  generating or failed turn), so the Session's own execution may develop such a Reading as that Session's event, exactly
  as C-5 develops a topic-bound one; `background_session_context_reading_ids_v1` offers them to the provider under its
  bound (32). Nothing is written to the Session's map by the supply alone (no appearance; D-CTKL-11: no visible event for
  mere retrieval); the earlier conversation's history never changes. Verifier S10; the account erasure removes the rows
  (C1).
- **Known presentation residue (stated, not hidden):** a Reading developed from a supply, bound to no topic of the
  Session, does not appear on that Session's map or in its Replay unless a later turn binds it to one of the Session's
  topics — the consultation disclosure the Product Owner declined to invent (§7 item 6).

### 15.3 D-CTKL-13 — context selection under abundance, measured

`CONTEXT_SELECTION_PROOF_v1.md` (+ `proofs/`, JSON and plans). Five profiles on a disposable database, the API's own
read and its TypeScript policy replayed over the returned rows; alternatives measured on the same rows. Findings: the
8-item bound binds on every realistic profile (the 24,000-character budget is 12 – 38 % used; it binds only at the schema
maximum, where two items fit); the 16-relevant bound cannot reach the model under the 8 bound; under abundance all 8
slots are in-context Readings and the newest Readings are not handed over; the 16 cut removed every term-matched
Reading when they were older than the topic-bound ones; a reserved share (6 + 2) hands the newest Reading at the cost of
two relevant slots. **No bound, order, share, score or threshold changed**; `selectedBy` stays internal; the decision
(§7 item 7) is the Product Owner's with these numbers. **Failure handling reviewed, no change:** a failed read omits the
whole context and the turn proceeds with no Hypothesis field (omission, never fabrication); partial inclusion would risk a
withheld item (INTEL-TM-01), so the all-or-nothing rule is the safe degradation.

### 15.4 The directive's §10 — projection baseline, bottleneck and the one minimum correction

The L1 reliance leaf is re-created parse-once (`0213` §7c; plpgsql, STABLE, the caller's rights, the 0186 CASE verbatim;
verifier K0d) — database execution time of the projection stage only, 402 known Readings, 150 Memories, the open head: the
standing leaf 2.9 → 0.3 ms per call, the change core 3.3 → 0.6 ms per Reading, projection v2 at the open head 1,073 → 296 ms
p50 (8 runs; p95 1,321 → 332 ms); the standing identical over 159 inputs including nine malformed ones, the projection
byte-identical (`proofs/reliance-leaf-task6-0213.json`). The comparable baseline before the leaf — `0211` against `0213`
on the same fixture — showed no regression from this task's migration (projection v2 at the head 1,496 vs 1,550 ms p50,
v1 497 vs 452 ms; `perf-base-0211-committed.json`, `perf-task6-0213-committed.json`). The reply-context read (`get_my_reading_context_v1`) had a plan-stability defect: two correlated
sub-queries per active Reading, which under stale statistics fell to nested loops — 209 ms as a statement and 461 ms
through the function at 2,098 active Readings, against 7 ms for the same statement with fresh statistics. Its body now
builds the two predicate sets once, tests membership / overlap over the active set, computes the facets of the chosen rows
from the row fetched by its key and projects from the chosen ids. **Identical semantics proven**: every column of every
row, same order, on five profiles and two databases (`proofs/ctkl-context-read-explain.mjs`, `deepEqual`), the original
body kept verbatim beside the proof; ≤ 7 ms at 2,098 Readings whatever the statistics; verifier 17 / 17 on a fresh build.
No weighting, bound, column or index added. The read stays linear in the person's active Readings (an obligation noted,
no further step proposed without a measured need).

### 15.5 D-CTKL-12 — semantic retrieval: the compact recommendation before any new dependency

`SEMANTIC_RETRIEVAL_RECOMMENDATION_v1.md`: the demonstrated limitation (no shared indexed term → not retrieved), what
exists, the smallest grounded extension within existing authority (its §3 — a decision for the Product Owner, not
implemented), and the one new dependency meaning-based retrieval would need (an embedding model: cost, storage, provider
replaceability, isolation, re-index obligations, how it interacts with D-CTKL-13). No infrastructure, no paid call, no
provider chosen.

### 15.6 D-CTKL-15 — done (`0213` §7b; verifier S8); D-CTKL-16 — routed (§7 item 8; the recommendation's §6)

### 15.7 CP-2 (unchanged owner, this task)

D-CTKL-05; D-CTKL-14 (keyset cursor beside `offset`); the E-C client integration on Task 5's components, including
`relatedReadingIds`; the live-call supply path; the same-SP and Replay proofs of a relationship Reading and of a
supplied Reading's development; the HONOR proof; the temporal v2 mobile delivery and the knowledge-revision refresh.

## 16. OpenAI Intelligence Adoption, Hybrid Retrieval and Adaptive Knowledge Context (the Product Owner's directive, 2026-12-04; local, 2026-12-05)

**Directive:** "OpenAI Intelligence Adoption, Hybrid Retrieval, Adaptive Knowledge Context & CP-2 Completion" (2026-12-04).
**State:** two local commits on `intel/cross-topic-knowledge-links-01` — `465a1ebc` (the brain) and the hybrid-retrieval
commit that carries this section. **Not pushed, no pull request, not merged. No paid call was made. Synthetic data only;
FAKE providers in every test.** The production database, Task 5's worktree and every private conversation were untouched.

### 16.1 The brain (commit `465a1ebc`)

GPT-6 Luna is the primary brain for the reply router and the fourteen structured roles, through the OpenAI Responses
API behind the existing structured-brain seam (strict `json_schema`, `store: false`, per-role `reasoning.effort` from
configuration, zero retries). DeepSeek Flash is retained and selectable, never the default. `MODEL_PROVIDER` names exactly
one provider; there is no fallback and no automatic switch. Both providers stay behind their `SYNTHETIC_ONLY`
qualification gates and are refused in production. Voice is unchanged (Speechmatics, Gemini).

### 16.2 Migration `0214` — Reading Retrieval Keys, the Reading embedding index and the hybrid read

Forward-only; `0001`–`0213` are byte-unchanged.

1. **Cost ledger.** The operation (`OPENAI`, `OPENAI_EMBEDDINGS_CREATE`) is known, its COMPLETE usage is `[INPUT_TOKEN]`,
   and the family `READING_RETRIEVAL_EMBEDDING` is admitted. Every earlier (provider, operation) partition is unchanged
   (deploy guard). An embedding settles through `settle_ai_provider_call_v2`. No price card is written by the migration.
2. **Reading Retrieval Keys.** The generation proposes up to sixteen short keys per Reading in the **same** call. The
   server keeps only the lawful keys. The keys and the Reading's index terms (its own words, then its keys, through the
   one `0171` tokenizer) are proposed while the candidate claim is open and persisted in the transaction that persists
   the Readings — the Option R pattern of `0213`. Keys are never knowledge, never shown and never Evidence.
3. **The embedding index.** One vector per (Reading, model, dimensions, text format), of the Reading's exact embedding
   text, bound to its sha256. A vector can never describe another text, an unchanged Reading is never re-embedded, a new
   model or dimension is a new configuration that reads never mix, and the vector is erased with the Reading and with the
   account. Row-level security on, no client privilege, owner-scoped writer and work read for the service role only.
4. **The hybrid read.** `get_my_reading_context_v2` returns `v1`'s rows and columns plus two doors (the Reading's own
   index terms; meaning) and one rank per door. Without a query embedding and without Reading terms its rows, columns and
   order are exactly `v1`'s (verifier K0). `v1` is retired from every client role.
5. **The distance.** `reading_embedding_similarity_v1` is exact cosine similarity in plain SQL, so the lifecycle,
   isolation and ranking are proven on every PostgreSQL the repository runs. `0215` is to replace its body with
   pgvector's distance operator (§16.6).

The meaning door's first form computed cosine inside a per-row inner scan (quadratic: 2.2 s at 200 Readings). It was
corrected before any commit: a materialized `scored` set computes each vector's similarity once.

### 16.3 The API

- **Embedder seam** (`model-router/embeddings/`). `READING_EMBEDDINGS` is `off` (the default) or `openai`; dimensions
  512, 768 or 1536; the same qualification gate as the brain; one accounted call per batch, zero retries, bounded and
  abortable. The answer is read without trust (one vector per input, each index once, exact length, finite, never zero).
  The FAKE embedder is constructed by tests and proofs only and is never selectable by environment.
- **Index worker.** Off unless the embedder is configured, the server channel exists and the process is not under test.
  Each cycle reads one batch of work, embeds each person's texts in one call under that person's own attribution, and
  records through the server writer. A failure leaves the batch as work; one person's failure never holds back another's.
- **The turn's meaning query.** Embedded once inside the reply's own attribution scope, bounded by its own timeout. Any
  failure is `DEGRADED`: the read keeps its lexical doors exactly as before. It never throws and never substitutes a model.
- **Adaptive Knowledge Context.** The grounded candidates are the database's rows in the fused order of their doors —
  reciprocal rank fusion (Cormack, Clarke and Büttcher, 2009) with the method's constant k = 60, no weights, no reserved
  share and no per-turn model call, in `reading-rank-fusion.ts`. The service's priorities and bounds are unchanged: the
  discussed item, then contested items, then this order; 8 items; 24,000 characters. Why each item is present (its doors
  and fused place) stays in the diagnostics beside the context, never inside it.
- **A latent defect fixed.** A grounded context of more than 32 candidates sent one over-long confidence read, which the
  repository refused, so the whole context failed closed. The confidence read is now paged at its own bound. Negative
  control: with the paging reverted in place, the paging test fails (1 failed, 27 passed); restored, 28 / 28.
- **Retrieval Keys in the generation.** `retrievalKeys` is in the strict schema and one instruction line. A missing key
  list is accepted; a non-string or over-long list is a structural violation like any other. Imperfect strings are kept
  and cleaned by the authority, so a malformed key never costs the person a Reading.

### 16.4 Adaptive Knowledge Context under abundance — measured (synthetic, FAKE embedder)

`proofs/ctkl-hybrid-abundance-proof.mjs` → `HYBRID_ABUNDANCE_PROOF_v1.json` (reports folder). One rolled-back
transaction on a disposable PostgreSQL 17 at `0214`. It runs the **compiled production service** and the **compiled index
cycle**. The turn is «أنا مضغوط عشان التسليم قرب ومش عارف أنام من السهر». "Targets" are Readings about the turn's situation
that are neither bound to the topic nor reached by an evidence term.

| Profile | Mode | Items | Targets handed | Newest handed | Characters |
| --- | --- | ---: | ---: | --- | ---: |
| H1 abundant (204 Readings) | A0 — `0213` order | 8 | 0 | no | 1,928 |
| H1 | L — `0214` lexical, fused | 8 | 3 | yes | 1,844 |
| H1 | H — `0214` lexical + FAKE meaning, fused | 8 | 7 | no | 1,818 |
| H2 sparse (171 Readings) | A0 | 8 | 0 | yes | 1,839 |
| H2 | L | 8 | 2 | yes | 1,842 |
| H2 | H | 8 | 2 | yes | 1,845 |
| H3 scale (1,104 Readings) | A0 | 8 | 0 | no | 1,928 |
| H3 | L | 8 | 3 | yes | 1,840 |
| H3 | H | 8 | 6 | no | 1,833 |

What this shows, and what it does not:

1. The `0213` order handed the model eight topic-bound Readings and none about the turn's situation. The fused read
   reaches them through their Retrieval Keys and, with an embedder, through the meaning door, at the same item and
   character bounds.
2. Under abundance with the meaning door, the newest unrelated Reading no longer reaches the model, because Readings found
   by two doors rise above a first place in one. This follows the existing rule that a relevant older Reading is not
   displaced by a newer unrelated one. No 6 + 2 share was introduced (the directive).
3. **The paraphrase class (4 Readings sharing no word with the turn) reached the model in no mode.** The FAKE embedder is
   a hashed bag of words, so it cannot show semantic recall. Only the approved real-provider verification can measure it.

### 16.5 Performance — the meaning door's cost is the exact SQL cosine

| Measurement (p50) | Value |
| --- | ---: |
| `0214` verifier, 1,000 Readings, read without a query | 6.4 ms |
| `0214` verifier, 1,000 Readings, meaning door at 512 / 1536 dimensions | 152 / 355 ms |
| Abundance H3, 1,104 Readings: `v1` / `v2` lexical / `v2` + meaning (512) | 10.6 / 16.2 / 767 ms |
| Diagnostic, 1,102 vectors at 512: the similarity function alone / `v2` + meaning / `v2` without a query | 361–477 / 477–644 / 12.7 ms |

The diagnostic ran while the root contract suite was using the CPU, so its absolute numbers are high; the proportion is
the finding. Exact cosine in SQL costs roughly 0.15–0.45 ms per 512-dimension vector and grows linearly with a person's
Readings. **The meaning door must therefore stay off in a foreground path at scale until `0215` (pgvector) lands.**
`READING_EMBEDDINGS` defaults to `off`, and the lexical doors are unaffected.

### 16.6 Deliberately not implemented tonight, with the reason

- **`0215` (pgvector).** The local disposable PostgreSQL 17 ships no `vector` extension, and obtaining it is a download
  that needs the Product Owner's permission. A migration that cannot be verified locally is not written. Plan: `0215`
  creates the extension, stores `vector(d)` beside or instead of `real[]`, replaces the body of
  `reading_embedding_similarity_v1` (signature and semantics unchanged), and adds a per-configuration index only if the
  measurement asks for it; CI installs the matching `postgresql-17-pgvector` package from a pinned source.
- **The paid-verification launcher.** Its guards are specified in §16.8; it is not written until the Product Owner
  approves the estimate, so nothing on disk can incur a charge tonight.

### 16.7 CP-2 — the tracking table (every requirement, its state, and what verifies it)

| # | CP-2 requirement (directive) | State on 2026-12-05 | What still verifies it |
| --- | --- | --- | --- |
| 1 | Option R — live | Implemented (Step B); FAKE proofs | Real-provider run; HONOR device proof — **NOT TESTED** |
| 2 | Option R — cross-session | Implemented (Step B, `0213` verifier) | Real-provider run — **NOT TESTED** with Luna |
| 3 | Option R — refinement and correction | Implemented (Step B) | Real-provider run; device proof — **NOT TESTED** |
| 4 | Option R — historical authority | Implemented; `0213` verifier same-SP scenarios | Same-SP and Replay proofs of a relationship Reading — **NOT TESTED** |
| 5 | E-C navigation with `relatedReadingIds` | Server read carries the field (Step B) | Client integration on Task 5's components — **NOT IMPLEMENTED** (mobile) |
| 6 | Map integration and knowledge motion | Not changed in this task's CP-2 yet | Mobile integration and HONOR proof — **NOT IMPLEMENTED** |
| 7 | Replay correctness | Server reads unchanged by `0214` | Replay proof of a supplied Reading's development — **NOT TESTED** |
| 8 | Development visibility table | Diagnostics exist server-side (doors, fused place; internal) | Development-only surface — **NOT IMPLEMENTED** |
| 9 | D-CTKL-05 the device's IANA time zone | Not implemented | Server validation + mobile delivery — **NOT IMPLEMENTED** |
| 10 | D-CTKL-14 E-C keyset cursor | Not implemented | Server + client — **NOT IMPLEMENTED** |
| 11 | Live-call supply path | Not implemented | Server + live-call proof — **NOT IMPLEMENTED** |
| 12 | Temporal v2 on mobile; knowledge-revision refresh | Not implemented | Mobile delivery — **NOT IMPLEMENTED** |
| 13 | Hybrid retrieval: keys, index, v2 read, fusion, degradation | Implemented; verifier 8 / 8; Jest; abundance proof (FAKE) | Real embeddings: semantic recall of paraphrases, 512 / 768 / 1536 on one fixture — **NOT TESTED** |
| 14 | Dimensions 512 / 768 / 1536 on the same fixture | Plumbing and cost measured with FAKE vectors at all three | Quality comparison with real vectors — **NOT TESTED** |
| 15 | pgvector | Exact SQL cosine stands in | `0215` — **NOT IMPLEMENTED** (download needs permission) |
| 16 | Luna as primary brain (all roles) | Implemented (`465a1ebc`); FAKE providers | Real-provider run, per-role effort calibration — **NOT TESTED** |
| 17 | Cost ledger extended and measured | Embedding operation and family admitted; settle v2 routing tested | Rated cost from real usage with registered price cards — **NOT TESTED** |
| 18 | HONOR device proof | — | **NOT TESTED** (device not used tonight) |
| 19 | Preserve Task 5 and Task 7 obligations | No Task 5 file touched; Task 7 obligations unchanged | Rebase check at push time |

### 16.8 The initial real-provider verification — scope, guards and estimated cost (for approval; nothing was spent)

Prices read from OpenAI's documentation on 2026-12-04: GPT-6 Luna $0.10 input, $0.01 cached input, $0.50 output per
1M tokens; `text-embedding-3-small` $0.02 per 1M tokens (the same at every dimension).

| Run (synthetic data only) | Calls | Tokens (estimate) | Estimated cost |
| --- | ---: | --- | ---: |
| Embeddings: 300 Readings + 100 queries, at 512, 768 and 1536 | 3 × ~7 | ~62,000 input | < $0.01 |
| Luna Reading generation with Retrieval Keys | 50 | ~150,000 in / ~40,000 out | ~$0.04 |
| Luna replies over the hybrid context (CP-2 scenarios) | 60 | ~360,000 in / ~60,000 out | ~$0.07 |
| Luna structured roles for those turns | ~480 | ~960,000 in / ~190,000 out | ~$0.19 |
| **Total** | | | **~$0.30** |

Proposed hard cap for the run: **$2.00**, enforced by the launcher from the ledger's own rated cost. The launcher's guards:
it refuses to start without an explicit approval token for that run; it reads the key from
`%USERPROFILE%\.qandeel\openai-api-key.txt` into its own process only, never printing it; its network guard allows only
`https://api.openai.com/v1/responses` and `/v1/embeddings`; it runs against a disposable database with price cards
registered by the database owner; it uses synthetic persons only; and it stops at the cap.

### 16.9 Verification log (2026-12-05)

See the commit message of the hybrid-retrieval commit for the final counts of this change: the type check, the API Jest
suite, the root contract suite, the forward-safety contract and the `0214` verifier with the chain verifiers.
Re-anchored contracts, each marked "RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05)": AI-COST-01
(the embeddings transport joins the census, the generator re-pinned, five new planted defects), W3-CORR-U U-5 (the fused
order and the meaning-door seam declared; three new planted defects), Home placement and thread establishment (0214's one
ownership read of the Thread table declared), the live-call migration tail, and the `0171`–`0213` verifiers' family and
tail pins.

## 17. Overnight Review, Corrective Execution & Completion (the Product Owner's directive, 2026-12-05; local)

The Product Owner's "Overnight Review, Corrective Execution & Completion Directive" (APPROVED FOR EXECUTION, 2026-12-05).
Everything below is local to the worktree; nothing was pushed before the consolidated Draft pull request.

### 17.1 Sync with `main` (§1)

`main` was verified at `c2b5daec`; this branch already contains it, so no rebase was needed and Task 5 was not reopened.

### 17.2 Adaptive Knowledge Context — migration `0215` (§3; commit `10d73c04`)

- **No fixed count.** The 8-item bound is gone and no new fixed number replaces it. What reaches the model is decided by
  an explicit, measured byte budget per role (`REPLY`, `LIVE_CALL`; `READING_CONTEXT_TOKEN_BUDGET_REPLY` /
  `_LIVE_CALL`, 1 – 6,144 tokens at 4 bytes per token, default the whole slice), spent on the rendered package exactly
  as the real builder renders it: the fixed bytes of the maximal envelope and the largest Recommendation first, then each
  item's own escaped bytes, in priority order (discussed, contested, ordinary; each group in the fused order). The first
  item that does not fit ends the list; a redundant statement (NFKC, case and whitespace folded) is skipped; nothing
  fitting is EMPTY, never a fabricated context.
- **The binding constraint is QIR-004's atomic 24,576-byte Hypothesis + Recommendation slice**, not the old 24,000
  characters: the slice is unchanged (raising it is a controlled change for the Product Owner, §17.7 F-1).
- **The database (`get_my_reading_context_v3`)** opens six doors — recent, topic continuity, the `0171` term index, the
  Retrieval Keys, the meaning door and the Reading-to-Reading relationship — each bounded at 64 and unioned (at most
  384), so a door no longer evicts another's Reading (proved: the evidence-term Reading that v2's 16-cut dropped now
  arrives). `get_my_reading_context_v2` and supply v1 are retired from every role (`record_turn_reading_supply_v2`
  accepts 1 – 384). Option R's limit is unchanged; confidence paging is preserved.
- **The meaning floor** `READING_MEANING_MIN_SIMILARITY` is required to open the meaning door; without it the
  configuration is UNCALIBRATED and nothing is embedded (no arbitrary default).
- **Verified (synthetic, FAKE providers):** the `0215` verifier 8 / 8 (A0 – A7) on a fresh chain; `0213` 17 / 17 and
  `0214` 8 / 8 re-anchored openly; hundreds to thousands of synthetic Readings (1,100 and 5,000): the lexical read p50
  14 ms / 33 ms; the meaning door (exact SQL cosine over `real[]`) 148 / 201 / 377 ms at 1,100 and 610 / 955 /
  1,695 ms at 5,000 Readings for 512 / 768 / 1536 dimensions; storage at 5,000 Readings 10.3 / 15.5 / 30.8 MB.

### 17.3 Brain failure no longer ends the reply (§5) and the 12-scenario proof (§6; commit `0fb023ba`)

- **A. Bounded retry.** `provider-failure.ts` classifies a failed attempt by SDK constructor identity, numeric HTTP status
  and the provider's own code field only (no message text): `TRANSIENT` (connection failure before any response, 408,
  409, 429 other than quota, 5xx), `PERMANENT` (400, 401, 403, 404, 422, `insufficient_quota`), `TIMEOUT` (the deadline,
  the first-token bound, the SDK timeout), `INTERRUPTED` (the caller's signal), `REFUSAL`, `UNKNOWN`. Both reply routers
  (OpenAI Responses and the retained DeepSeek Chat Completions) make at most two attempts inside the request's ONE latency
  budget; the second only after a `TRANSIENT` failure, only before any delta arrived (nothing released, nothing replayed,
  no generated output paid twice) and only when the provider's `Retry-After` / `retry-after-ms` pause — or the SDK's own
  documented first-retry backoff (0.5 s less up to 25 % jitter) — still leaves the first-token window. A timeout is never
  retried (the provider may already have billed it); a pause past the budget is never waited (no storm). Each attempt is
  its own accounted ledger row under the turn's attribution.
- **B. Refusals.** A refusal is the model's own answer: its words pass the same release guard as any answer and are the
  reply; never retried, bypassed or replaced. A filtered completion with no words is `REFUSAL` and fails without a second
  attempt. (This re-anchors the Luna stream spec of `465a1ebc`, which dropped refusal words, openly.)
- **C. A nonessential analysis failure does not block the reply.** Already true and kept: a typed reply is finalized
  before semantic establishment; an establishment failure answers a retryable 503 without touching the lifecycle, and the
  client's reconcile reads the durable reply (`conversation-controller` reconcile; `GET .../turns`). The QIR-003
  gatherer degrades approved availability failures and stays HARD FAIL CLOSED for invariant / authority violations: that
  is user isolation, not analysis, and is unchanged (§9 change control).
- **D. Embedding failure falls back to lexical.** Already true (`readingQueryEmbedding` → `DEGRADED`), proved in S8.
- **E. No replay, no duplicates.** A reply that has started is never retried; its released part stands as
  `WITHHELD_TAIL` exactly as before (S9b, S10).
- **F. Permanent unavailability.** A typed turn shows the existing `replyFailed` / `sendUnconfirmed` states. In a live
  call a reply that produced nothing closes `FAILED` and the fixed spoken failure line F-01 is still `NOT_INSTALLED` (the
  Product Owner chooses its recordings by listening): the caller hears silence and the thread's re-read shows the failure.
  That is the existing `QAN-BL-VOICE-10` (§17.7 F-4), not solved by this task.
- **The proof** (`brain-failure-recovery.proof.spec.ts`; real SDK error classes, the real accounted transports, the real
  routers and release guard; a fake provider only), live-call budgets (5 s request, 2 s first token):

| Scenario | Outcome | Attempts | Ledger rows (settled) | First released piece | Total | Replay / duplicate |
| --- | --- | ---: | --- | ---: | ---: | --- |
| S1 network failure | COMPLETE | 2 | FAILED, SUCCEEDED | 444 ms | 445 ms | none |
| S2 provider 503 | COMPLETE | 2 | FAILED, SUCCEEDED | 394 ms | 396 ms | none |
| S3a rate limit, Retry-After 120 ms | COMPLETE | 2 | FAILED, SUCCEEDED | 129 ms | 130 ms | none |
| S3b rate limit, Retry-After 30 s > budget | FAILED (TRANSIENT) | 1 | FAILED | — | 1 ms | none |
| S4 first-token timeout (150 ms bound) | FAILED (TIMEOUT) | 1 | FAILED | — | 160 ms | none |
| S5 refusal (streamed / typed) | COMPLETE / answer | 1 / 1 | SUCCEEDED | (tail) | 0 – 1 ms | none |
| S6 auth 401 / quota | FAILED (PERMANENT) | 1 | FAILED | — | 0 – 1 ms | none |
| S7 structured-analysis failure | cross-reference: `conversation.service.spec.ts` post-finalization establishment | — | — | — | — | — |
| S8 embedding 503, then a hang past 120 ms | DEGRADED → lexical | — | — | — | 126 ms | — |
| S9a stream ended with nothing | FAILED (UNKNOWN) | 1 | SUCCEEDED (F-5) | — | 0 ms | none |
| S9b stream ended without terminal event after a release | WITHHELD_TAIL | 1 | SUCCEEDED (F-5) | 0 ms | 1 ms | none |
| S10 503 mid-stream after a release | WITHHELD_TAIL | 1 | FAILED | 0 ms | 1 ms | none |
| S11 barge-in during the retry pause | FAILED (INTERRUPTED) | 1 | FAILED | — | 45 ms | none |
| S12 next turn after a permanent failure | COMPLETE | 1 | SUCCEEDED | 0 ms | 1 ms | none |

  The extra cost of recovery is exactly one extra ledger row per recovered turn (S1 – S3a), settled `FAILED` with no
  output tokens. "First released piece" is the instant audio can begin; Gemini TTS time is not part of this proof. A
  negative control (an in-place revert to one attempt) fails 5 of the 15 tests.

### 17.4 The live-call supply path (CP-2 item 11; commit `a28438ac`)

A COMPLETE live-call reply records, for the call's USER half (a `GENERATING` USER turn while its reply streams), exactly
the Readings its final request carried, through the unchanged `record_turn_reading_supply_v2`; fail-soft, nothing for a
failed, withheld or ungrounded reply. Retrieval is still not an event. Negative control: removing the call fails the spec.

### 17.5 pgvector (§2) — NOT IMPLEMENTED: blocked locally

The local download of pgvector (micromamba) was **denied by the session's permission classifier**; it was not worked
around. Without pgvector the disposable PostgreSQL every verifier uses cannot build a chain that requires the
extension, so `0216` would be unverifiable locally and would break every later task's local verification. Two ways
forward, for the Product Owner: permit the local pgvector download, or accept CI-only verification (pin
`postgresql-17-pgvector` in API CI) with a local skip for the extension's scenarios. The evidence that motivates it is in
§17.2: the exact SQL cosine costs 0.6 – 1.7 s at 5,000 Readings.

### 17.6 `QAN-BL-CTX-01` — the reopen condition was not triggered

Its reopen condition is (a) automatic when `QAN-CTX-01` starts, and (b) before any **production** feature claims
item-level contextual relevance driving Living Analysis spatial recomposition, motion, presence, or a general
cross-domain relevance selection. Neither happened: `QAN-CTX-01` has not started; the meaning door does select Readings
by embedding similarity across topics, but only for the reply's internal context, behind `READING_EMBEDDINGS=openai`,
qualification-only (synthetic data), closed until a calibrated floor exists, never exposed to a client and never driving
the World. Limb (b) **must be re-evaluated before `READING_EMBEDDINGS` is enabled for production**; at that point it is
likely triggered. The item stays `DEFERRED — OWNED` by `QAN-CTX-01`.

### 17.7 Findings (admitted to the backlog where they qualify)

- **F-1 (HIGH; admitted as `QAN-BL-INTEL-11`, `OPEN — UNASSIGNED`, a Product Owner decision).** The QIR-004 24,576-byte slice binds before any count: the measured fixed
  overhead is ~5.6 KB, and a maximal Reading (with its grounding) alone exceeds the slice. Raising it is a controlled
  change (QIR-004), not this task's.
- **F-2 (MEDIUM, pre-existing).** An Arabic-heavy context whose whole package exceeds the slice is omitted whole
  (QIR-004 atomicity), so the Readings that would fit are not offered. AKC now budgets inside the slice, so this happens
  only when the fixed envelope alone is too large; recorded, not changed.
- **F-3 (LOW).** The context read's plan is sensitive to stale statistics (a 1-row estimate on a fresh table produced a
  quadratic plan, 865 ms at 5,000 Readings; with statistics 33 – 56 ms). Doors now join by key; autovacuum covers
  production; recorded.
- **F-4 (HIGH, production-release blocker, existing owner).** In a live call a reply that produced nothing is silent:
  F-01 recordings are `NOT_INSTALLED`, and the mobile call owner ignores `REPLY_END` `FAILED` (it only re-reads history).
  This is the existing `QAN-BL-VOICE-10` (evidence appended; no duplicate admitted); the recordings are the Product
  Owner's listening choice.
- **F-6 (CRITICAL for the OpenAI adoption; admitted as `QAN-BL-INTEL-12`, owner `CROSS-TOPIC-KNOWLEDGE-LINKS-01`; corrected
  and re-verified 16 / 16 in this change — §17.8; the original text follows).** Five
  structured roles' schemas are rejected by OpenAI strict mode (HTTP 400 `invalid_json_schema`, §17.8); on
  `MODEL_PROVIDER=openai` they fail closed on every call. Not fixed in this change: the fix (required + nullable
  properties, decoders accepting null as absent) touches five adapters' contracts and must be re-verified with the
  provider; it is the first correction before acceptance.
- **F-5 (LOW).** The OpenAI streamed transport settles a stream that ended without its terminal event as `SUCCEEDED`
  with unknown usage (S9). Usage is correctly unknown, never zero; the outcome label is debatable. Recorded.

### 17.8 The real-provider verification (§4)

One paid run, 2026-12-05, head `a28438ac`, synthetic data only (an invented 40-topic corpus; the repository's synthetic
golden conversation suite), `scripts/ctkl-01/` (a preload network and spend guard: only `POST /v1/responses` and
`/v1/embeddings`, prospective reservation of each request's upper-bound cost before sending, the cap holding settled +
outstanding + new; the key read into the child process only, never printed). Prices and the model id were re-verified
on developers.openai.com the same day (`gpt-6-luna` $0.10 / $0.01 / $0.50 per 1M; `text-embedding-3-small` $0.02).
No DeepSeek call, no fallback, no retry by the harness.

- **Expenditure.** 454 provider attempts. **Actual (provider-reported usage): USD 0.006196** over 449 attempts. **Guard
  settlement: USD 0.062728** — the 5 attempts the provider rejected (HTTP 400, no usage reported) are charged at their
  full reservation (USD 0.056533), the safe direction; a rejected request is not expected to be billed. The OpenAI
  billing dashboard was not consulted (it is not reachable from this session).
- **Embeddings — 512 / 768 / 1536 on the same fixture** (201 Readings, 132 queries; 102 with no lexical overlap, 59
  cross-lingual Arabic / English, 19 with hard negatives):

| Dimensions | recall@1 | recall@5 | recall@10 | MRR | nDCG@10 | recall@5, no overlap | recall@5, cross-lingual | query p50 / p95 | storage @5,000 | SQL cosine @5,000 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 512 | 0.309 | 0.602 | 0.688 | 0.544 | 0.529 | 0.570 | 0.585 | 206 / 235 ms | 10.3 MB | 610 ms |
| 768 | 0.309 | **0.645** | **0.710** | 0.557 | 0.545 | **0.629** | **0.627** | 207 / 234 ms | 15.5 MB | 955 ms |
| 1536 | **0.325** | 0.611 | 0.688 | **0.572** | **0.547** | 0.585 | 0.585 | 210 / 248 ms | 30.8 MB | 1,695 ms |

  The three are close (n = 132; differences of ~0.04 are within sampling noise); request latency is the same; storage and
  exact-cosine cost scale with dimension. **No dimension is chosen here** — the Product Owner decides (the directive:
  not on storage alone); on this fixture 768 is never worse than 1536 on recall and costs half. **The meaning floor is
  not calibrated**: the gold and non-gold similarity distributions overlap heavily (gold p50 ≈ 0.31 – 0.33; non-gold
  p99 ≈ 0.33 – 0.36), so the F1-maximising floor (0.41 / 0.38 / 0.38) keeps only 27 – 35 % of gold pairs and the
  gold-p5 floor (0.14 / 0.13 / 0.11) admits most non-gold. `READING_MEANING_MIN_SIMILARITY` therefore stays unset
  (UNCALIBRATED, the meaning door closed); the meaning door is a ranking signal fused by RRF, and a floor needs a larger,
  reviewed fixture.
- **Luna replies (12 golden cases, Egyptian Arabic / MSA / English, FAST and DEEP):** 12 / 12 typed answers (p50
  1,119 ms, p95 3,719 ms) and 12 / 12 live-call streams COMPLETE (first released piece p50 515 ms, p95 658 ms; total p50
  798 ms). No failure, no retry needed.
- **Context size vs time to first piece (live-call configuration):** 1,312 / 4,049 / 9,271 input tokens → first released
  piece 457 – 526 / 447 – 1,112 / 573 – 594 ms (two repetitions each; the 1,112 ms is a single cold outlier). Up to
  ~9 K tokens the context adds ~0.1 s at most, so the latency budget does not constrain the knowledge budget at this
  scale — evidence for `QAN-BL-INTEL-11` (the QIR-004 slice, not latency, is what binds).
- **The 14 roles (16 calls):** **11 schema-valid; 5 rejected by the provider, HTTP 400 `invalid_json_schema`** —
  `FOCUS_RESOLUTION`, `HYPOTHESIS_INTENT_EXTRACTION`, `SHARED_SEMANTIC_READING`, `SHARED_KNOWLEDGE_RECALL` and
  `PUBLIC_SEMANTIC_INTERPRETATION.assessCorrection`. Their request schemas do not meet OpenAI strict structured output
  (every property must be listed as required; optional values must be nullable). **On OpenAI these five roles fail closed on
  every call today** — a production defect of the Luna adoption (`465a1ebc`), admitted as `QAN-BL-INTEL-12` (owner this
  task; §17.7 F-6). The other nine roles answered schema-valid at 0.9 – 4.0 s.
- **`QAN-BL-INTEL-12` corrected and re-verified (same day).** One generic correction in the OpenAI structured client
  (`openAIStrictSchema` / `restoreOpenAIOptional`): the OpenAI request carries the strict form of the role's own schema
  (every property required, optional ones nullable, `uniqueItems` dropped — every decoder re-checks it), and the answer is
  mapped back (a `null` for an optional property is absent) before the role's own decoder; the role schemas, the decoders
  and the DeepSeek path are unchanged. A second paid run of the roles stage alone: **16 / 16 schema-valid** (CU
  segmentation 1.7 s, focus 5.4 s, thread establishment 1.3 s, continuity 1.4 / 1.4 s, intent 0.9 s, evidence 0.8 s,
  candidate generation 6.5 s, personal capture 2.6 s, Shared reading 1.9 s, recall 0.7 s, placement 1.4 s, disclosure
  0.7 s, Public 1.7 / 1.0 s, live attention 1.0 s), with each role's timeout at the top of its configured range (whether
  every role fits its production default timeout, and the per-role reasoning-effort calibration, are NOT verified).
- **Cumulative expenditure (both runs):** 470 attempts; **actual USD 0.009011** (465 attempts with provider-reported
  usage); guard-settled USD 0.065544 of the USD 1.00 cap (the 5 rejected attempts at their reservation).
- **Not covered by this run:** Arabic tokenizer findings; the hybrid read and adaptive context end to end against a
  database with real vectors (the run measured retrieval in memory, not through `get_my_reading_context_v3`); a
  reliability proof against the real provider (deliberately not induced).

### 17.9 CP-2 — the tracking table, updated

| # | CP-2 requirement | State on 2026-12-05 (§17) |
| --- | --- | --- |
| 1 – 4 | Option R live / cross-session / refinement / historical | Implemented (Step B); real-provider and device proofs — see §17.8; HONOR — **NOT TESTED** |
| 5 | E-C navigation with `relatedReadingIds` | Server field present; mobile client — **NOT IMPLEMENTED** |
| 6 | Map integration and knowledge motion | **NOT IMPLEMENTED** (mobile) |
| 7 | Replay correctness of a supplied Reading's development | **NOT TESTED** |
| 8 | Development visibility | Server diagnostics only; surface — **NOT IMPLEMENTED** |
| 9 | D-CTKL-05 IANA time zone | **NOT IMPLEMENTED** (the read still grounds `today` in UTC) |
| 10 | D-CTKL-14 E-C keyset cursor | **NOT IMPLEMENTED** |
| 11 | Live-call supply path | **Implemented** (§17.4); live-call device proof — **NOT TESTED** |
| 12 | Temporal v2 on mobile | **NOT IMPLEMENTED** |
| 13 – 14 | Hybrid retrieval; 512 / 768 / 1536 | Implemented; real-vector comparison — see §17.8 |
| 15 | pgvector | **NOT IMPLEMENTED** — blocked (§17.5) |
| 16 – 17 | Luna all roles; cost ledger | Implemented; real-provider — see §17.8 |
| 18 | HONOR device proof | **NOT TESTED** |
| 19 | Task 5 / Task 7 obligations | Unchanged; no Task 7 camera work |

### 17.10 Verification log (2026-12-05)

- Type check (the API build configuration): clean.
- API Jest: 368 suites, 8,289 passed, 1 skipped (after `0fb023ba`); the live-call reply spec 24 / 24 after `a28438ac`.
- Root contract suite: 1,930 / 1,930 (after `a28438ac`).
- `0213` 17 / 17, `0214` 8 / 8, `0215` 8 / 8 on a fresh disposable chain (`10d73c04`).
- The 12-scenario proof: 15 / 15; negative controls as stated.
- After the `QAN-BL-INTEL-12` correction (`dc370c36`): API Jest 369 suites, 8,294 passed, 1 skipped; root contract suite
  1,930 / 1,930 (AI-COST-01's structured-request pins re-anchored openly); the forward-safety contract 35 / 35; the paid
  roles re-check 16 / 16. Mobile: no mobile file changed; the mobile suites run in CI.
- CI: read on the consolidated Draft pull request and reported as it stands (never relabelled).

## 18. Final Corrective Execution & CP-2 Completion (the Product Owner's directive, 2026-12-05; local)

**Directive:** "CROSS-TOPIC-KNOWLEDGE-LINKS-01 PO Approved — Final Corrective Execution & CP-2 Completion" (2026-12-05):
768 dimensions approved (§2); pgvector `0216` required, CI-only verification acceptable where the local install is
unavailable (§3); semantic retrieval calibrated, no universal threshold, Luna judges (§4); the QIR-004 token budget (§5);
F-01 / `QAN-BL-VOICE-10` recovery with the three approved Arabic lines (§6); F-5 (§7); per-role effort and timeout
calibration (§8); the iOS Targeted Gate type check (§9); CP-2 (§10); HONOR authorized (§11); the cumulative USD 1.00 cap
(§12); governance (§13). Same branch and Draft pull request; no merge authorization.

**Where it stands.** The pushed head of Draft pull request #427 is `bc8c0be1`; every commit named in this section is local,
after it, and not pushed. The Analysis Execution Architecture correction (`QAN-BL-INTEL-13`, §18.11) is the active closure
blocker of this task; the bounded real-Luna check of `0223` is done (§18.13); CP-2 HONOR session 2 (§18.12) and the Product
Owner's decisions are pending.
This section closes nothing.

### 18.1 F-5 — how a provider attempt ended (§7; migration `0217`, commit `ae7084a9`)

The settlement now follows the provider's own terminal signal: a response is `SUCCEEDED` only when the provider said it
completed (or completed with the model's own refusal); an `incomplete` response, a `failed` one, an error event, a stream
that ended with no terminal event, a cancellation after the start, a deadline and a transport failure settle `FAILED`.
`0217` records which end it was (`termination`, eight fixed labels) and whether any answer text reached the caller before
it (`output_received`; a `FAILED` attempt with output is a partially delivered answer — what was released stands, nothing
is replayed), both content-free, through `settle_ai_provider_call_v3` (v2's settlement, digest extended; a replay that
disagrees about the end is `PT409`). The money law is unchanged: usage the provider reported is rated whatever the end,
so consumed usage is never discarded and a failure is never recorded as a success. Calls settled before `0217`, or through
v1 / v2 (the historical verifiers, the voice gateway), keep `NULL` — "not recorded", never a guess.

- `verify-migration-0217.mjs`: **6 / 6** (T0 catalogue, T1 every end, T2 the money law with a Price Card fixture, T3
  refusals, T4 replay, T5 legacy settlements) on the disposable chain.
- Re-anchored openly: the AI-COST-01 settlement detector and census plants (settle v3), its privacy allow-list (two fixed
  labels), PROD-RETRY-01's PT409 census (one site in `0217`), the live-call migration census, and the RPC allow-lists of
  three proof scripts.

### 18.2 F-01 / `QAN-BL-VOICE-10` — a call reply is never silent (§6; commit `324f2b9c`)

- **The lines.** The three approved Arabic lines and the F-01 English line are pre-recorded once
  (`apps/api/fixtures/voice-call-recovery/`, `gemini-3.8-flash-tts`, voice Achird, style S-01, the Listen voice's own
  configuration) and pinned by SHA-256 in a manifest the API verifies at start (exact ids, the texts verbatim against the
  code constants, the digests) — no run-time synthesis, no extra model call:

| Line | Text | Chosen for |
| --- | --- | --- |
| `CALL-R-01` (3.92 s) | «معلش، حصلت مشكلة في الاتصال لحظة.» | the voice itself failed (`SPEECH`) or the reply could not be prepared (`UNAVAILABLE`: no router, context or Safety unreadable, assembly failed) |
| `CALL-R-02` (2.40 s) | «ممكن تكمل، أنا معاك.» | a permanent provider failure, a refusal, an unknown failure |
| `CALL-R-03` (3.16 s) | «في مشكلة مؤقتة، خلينا نحاول تاني.» | a transient failure or a timeout (a retry is truthful) |
| `CALL-R-EN` (4.84 s) | "The spoken reply couldn't be completed. Writing is available." | any failure in an English call (F-01's approved English text) |

- **The rules.** The reply service classifies every `FAILED` outcome (the router's own failure kinds, `UNAVAILABLE`,
  `INTERRUPTED`); the call turn plays exactly one line, only when nothing of the reply was spoken (`producedMs === 0`):
  never after delivered speech, never twice, never after an interruption (`INTERRUPTED` → no line), and never while the
  person is speaking (the endpointer is not idle, or audio or finals are pending → no line, signal `person_speaking`).
  The turn's settlement then runs through a bounded retry (`finish` 250 / 500 / 1,000 / 2,000 / 4,000 ms, then
  `unavailable`), so a failed reply can never hold the turn indefinitely; turn ownership and barge-in are unchanged.
- **Mobile.** A call reply stored `FAILED` with no words renders as the approved W1A-01 `replyFailed` status line, never an
  empty bubble (both rows and the accessibility announcements), and the conversation controller re-reads once more when a
  newer read was requested during an in-flight one, so the failed reply is not missed.
- **Evidence (local).** Call-turn specs 58 / 58; the reply-service spec (the five router kinds travel to the call;
  `UNAVAILABLE` for an unreadable context and a failed Safety store); mobile conversation + call suites 231 / 231; the live-call
  root contract re-anchored ("F-01 recovery: the call plays its pinned recovery recordings (Listen F-01 stays
  `NOT_INSTALLED`)", verifying the manifest, the texts, the digests, the provider, the guards and the quiet gate). The proof
  server gains a host-only `POST /proof/reply-failure?kind=TRANSIENT|PERMANENT|TIMEOUT|SPEECH|off` for the device proof.
- **The live-call path (server, synthetic phone).** The S8B-05 CP4 closure proof, on a disposable clone of the chain
  through `0217`, over two real gateway instances and the real call-turn engine and reply service: **10 / 10**; X8 — a
  reply that produced nothing plays `CALL-R-02` for cause `UNKNOWN` (20 / 20 chunks played, on the QANDEEL track,
  delivery `FAILED`, heard 0 ms), and with the set not installed nothing plays (no chunk); X1 – X7 (barge-in, typed turns,
  both reconnections, injected faults, the call's end during a reply, one order) unchanged. This is server evidence, not
  device evidence.
- **HONOR (device evidence, 2026-12-05).** The Product Owner connected the phone and enabled Do Not Disturb; the in-repo
  S8B-06 CP3 proof root (the PRODUCTION runtime and the REAL native call device) built from the committed head `68192bb4`
  as a separate package (`com.qandeel.mobile.ctklhonor`, APK sha256 `e50d7c39…`), against the CP3 proof server (the real
  gateway, call-turn engine and reply service; FAKE providers; a disposable clone of the chain through `0217`) over `adb
  reverse`. Hands-free: the call started and ended through the app's own CallOwner (proof call commands), each turn ended
  by the server's synthetic voiced uplink, each failure injected at its source. Six turns:

| Turn | Injected | Reply | Recovery line played (phone → QANDEEL track) |
| ---: | --- | --- | --- |
| 1 | none | COMPLETE (heard 11,640 of 12,000 ms; the next turn's onset interrupted it) | — |
| 2 | `TRANSIENT` (provider HTTP 503) | FAILED, heard 0 | `CALL-R-03`, 158 packets = 3.16 s |
| 3 | `PERMANENT` (provider HTTP 401) | FAILED, heard 0 | `CALL-R-02`, 120 packets = 2.40 s |
| 4 | `SPEECH` (the voice failed before audio) | FAILED, heard 0 | `CALL-R-01`, 196 packets = 3.92 s |
| 5 | `TIMEOUT` (no first token; failed at 2,034 ms) | FAILED, heard 0 | `CALL-R-03`, 158 packets = 3.16 s |
| 6 | none | COMPLETE, `PLAYED_OUT` (12,000 ms) | — |

  The QANDEEL track (recorded from what the phone reported playing) grew by exactly each line's packet count; every
  turn's analysis halves settled (`RELEASE`, queue `COMPLETE`); the call ended `USER_ENDED`. After the call the
  conversation showed each failed call reply as the approved `replyFailed` status line («QANDEEL's reply couldn't be
  completed.»), never an empty bubble (one guarded tap on the app's own header, Do Not Disturb on, focus checked before the
  tap). Cleanup: the proof package uninstalled, `adb reverse` removed, the server stopped; Home was never pressed. The
  interruption and person-speaking rules were not induced on the device (they are proven by the specs and CP4 X1 – X5).
- **Not in scope:** `VOICE-RECOVERY` (a separate later task, per the directive). Listen's own F-01 set stays
  `NOT_INSTALLED` (the Product Owner's listening choice, unchanged).
- **Cost.** Recording the four lines: USD 0.003275 (Vertex TTS, outside the OpenAI guard; counted against the cap below).

### 18.3 Semantic retrieval calibration (§4)

The paid `calibrate` stage (commit `b8f66f74`) embedded a synthetic calibration corpus — 183 Readings (170 current, 13
superseded) and 140 turns in Egyptian Arabic, MSA and English across paraphrase, implicit, historical, lexical distractor,
negation, correction and unrelated categories — at the approved 768 dimensions (USD 0.000191). The offline evaluator
(`semantic-calibration-evaluate.mjs`) fitted each admission rule on a deterministic TRAIN split (98 turns) under an
objective declared before any number was seen — maximise reachable-gold recall subject to unrelated turns admitting at
most one Reading on average and hard negatives admitted no more often than gold is missed — and reports the HELD-OUT split
(42 turns):

| Rule | TRAIN recall | HELD-OUT recall | HELD-OUT precision | admitted / turn | unrelated admitted | hard negatives admitted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `FLOOR(0.34)` (an absolute floor; the objective's TRAIN winner) | 0.603 | 0.733 | 0.271 | 2.90 | **1.67** (violates) | 0.150 |
| `TOPK(1)` (rank only) | 0.517 | 0.622 | 0.667 | 1 | 1 | 0.025 |
| `Z(3.25)` (per person, per turn) | 0.491 | 0.600 | 0.643 | 1 | 0.5 | 0.125 |
| `TOPK(3)` | 0.629 | 0.733 | 0.262 | 3 | 3 | 0.225 |
| `TOPK(10)` | 0.733 | 0.800 | 0.086 | 10 | 10 | 0.450 |

- **No absolute floor separates meaning from noise.** The best gold similarity has p5 0.20 / p25 0.36 / p50 0.45; the best
  similarity of an unrelated turn has p50 0.32 / p75 0.37 / p90 0.39. The ranges overlap, the floor that wins on TRAIN
  breaks the unrelated constraint on HELD-OUT, and it would be the universal threshold the directive excludes.
- **Decision implemented: a rank-only meaning door.** The meaning door offers the `k` most similar current Readings
  (`READING_MEANING_DOOR_LIMIT`, integer 1..64; absent = the door closed, lexical retrieval unchanged), and Luna judges
  what it is offered — no second engine, no similarity floor. Under the objective declared before the run, `k = 1` is
  the only compliant rule with the best held-out recall; `Z(3.25)` is close but unstable for a person with few Readings.
- **The Product Owner's clarification (2026-12-05): `k = 1` is a PROVISIONAL development calibration result, not the
  final semantic candidate acquisition policy.** The meaning door must not recreate an arbitrary knowledge bottleneck:
  Luna receives sufficient relevant candidates, subject to measured relevance, redundancy and the adaptive token budget —
  no second model, no universal similarity threshold, no new standalone task. The objective above (unrelated turns
  admitting at most one Reading) is itself what selects `k = 1`; it prices noise as if Luna could not judge it.
- **The larger-`k` evidence** (`semantic-acquisition-evaluate.mjs`, commit `61602a66`; offline, the same vectors; 118
  turns with reachable gold, 38 with two or more, **15 with two or more and no lexical overlap with any of them** — 30 gold
  Readings, which the lexical door cannot reach at all; their gold ranks among 170 current Readings: p25 1, **p50 6, p75 21,
  p90 34**, max 75):

| `k` | multi-gold, no lexical overlap: all gold offered | recall | gold / turn | other Readings / turn | hard negatives admitted | redundant pairs | est. tokens offered / turn |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | **0.00** | 0.30 | 0.60 | 0.40 | 0.00 | — | 27 |
| 2 | 0.07 | 0.37 | 0.73 | 1.27 | 0.00 | 0.20 | 55 |
| 3 | 0.20 | 0.43 | 0.87 | 2.13 | 0.07 | 0.29 | 83 |
| 5 | 0.20 | 0.47 | 0.93 | 4.07 | 0.14 | 0.37 | 133 |
| 8 | 0.40 | 0.60 | 1.20 | 6.80 | 0.36 | 0.39 | 215 |
| 10 | 0.53 | 0.67 | 1.33 | 8.67 | 0.36 | 0.37 | 269 |
| 16 | 0.60 | 0.70 | 1.40 | 14.60 | 0.57 | 0.39 | 422 |
| 32 | 0.73 | 0.87 | 1.73 | 30.27 | 0.86 | 0.43 | 838 |

  `k = 1` never offers every relevant Reading of a turn that has two (by construction), so as a final policy it would be
  the bottleneck the Product Owner excludes. The token cost of a larger `k` is small against the Hypothesis +
  Recommendation token slice (6,144 estimated tokens, QIR-004 A3): even `k = 32` is ~840 estimated tokens of these
  synthetic Readings (real Readings carry more text and grounding, so the adaptive budget — not the door — is what binds).
  What a larger `k` adds is noise and redundancy for Luna to judge (redundant pairs: offered pairs more similar to each
  other than to the turn). Implicit turns stay poor at any `k` (held-out recall 0.14 at `k = 1`). Synthetic only; the
  lexical overlap is a stated proxy, not the `0171` tokenizer. **Not decided here:** the final acquisition policy; the
  door's `k` stays a configuration (1..64), and the real-Luna end-to-end below compares `k = 1` with a larger `k`.

### 18.3b §4 end-to-end: semantic retrieval through the database, context assembly and real Luna (commit `22fcacde`)

- Path exercised: the disposable database (`ctkle2e`, all migrations except 0216 → plain-array storage, exact cosine) →
  the real Adaptive Knowledge Context build → the real reply assembly → GPT-6 Luna under the unchanged guard. 170 synthetic
  Readings (one synthetic person, six conversations 50–200 days old) with their real calibration vectors; 23 turns
  (15 multi-gold no-overlap, 4 unrelated, 4 single-gold lexical controls) × k = 0 (lexical only, not sent) / 1 / 8 / 16.
- The database's k nearest equalled independently computed exact cosine in 69/69 (turn, k ≥ 1) pairs.
- Multi-gold no-overlap (n = 15), gold visible to Luna: all gold 1 / 6 / 9 of 15; mean recall 0.33 / 0.60 / 0.70 at
  k = 1 / 8 / 16 (k = 0: 0.10). Equal to the offline acquisition table. Hard negatives visible 0.27 / 0.40 / 0.60 per turn.
- Context cost: 2,195 / 3,276 / 4,634 estimated knowledge tokens; one budget cut in 92 contexts (gold kept); the final
  assembly never dropped the knowledge context. Database read ≈ 30 ms, full build ≈ 35 ms (median).
- Luna: 69/69 HTTP 200, p50 1.0 s / p95 2.7 s; mean USD 0.000438 / 0.000549 / 0.000694 per request (+59 % at k = 16).
  Replies rarely refer to a Reading explicitly at any k (word-match proxy, not a judgement: 1/9, 2/12, 1/12). One clear
  case where larger k changed the reply (Q098, fuel saving, gold offered only from k = 8). Unrelated turns: all 12 replies
  read, none steered toward a Reading at any k.
- Cost: USD 0.038661 settled (stage cap 0.15). Cumulative guard-settled 0.127614 + Vertex 0.003275 ≈ 0.131 of 1.00.
- Limits (stated, not hidden): one reply per (turn, k), no variance; small set; query vectors are the stored calibration
  vectors; the person has no Memories/topics/relationships, so only the Reading-terms door and meaning search offer
  Readings (understates the lexical side); 0216 pgvector not applied locally (CI only).
- Disposition: k = 1 stays the provisional dev calibration (PO). The evidence says larger k raises what Luna can see
  (recall 0.33 → 0.70) at +59 % request cost without steering on unrelated turns; whether Luna USES it is not shown by
  this sample. The acquisition policy remains a PO decision, informed by this table; no threshold was introduced.

### 18.4 Per-role Luna effort and timeout calibration (§8)

One synthetic input per role (the adapters' own spec fixtures), run once at `none`, `low` and `medium` through the
production `<ROLE>_REASONING_EFFORT` override (commit `1801bb81`); each input's expected meaning was written and committed
before the paid run, and each answer was read against it. Timeouts at the top of each range; the production timeout
recorded beside the measured latency. 48 calls, USD 0.009485 actual (USD 0.023218 guard-settled: one timeout charged at
its reservation).

| Role.method | Production effort / timeout | none | low | medium |
| --- | --- | --- | --- | --- |
| CU_SEGMENTATION.propose | low / 5,000 ms | 1,258 ms | 1,253 ms | 1,026 ms |
| FOCUS_RESOLUTION.propose | medium / 8,000 ms | 1,515 ms | 3,564 ms | 4,884 ms |
| THREAD_ESTABLISHMENT.propose | medium / 8,000 ms | 1,096 ms | 989 ms | 2,088 ms |
| THREAD_CONTINUITY.screen | low / 8,000 ms | 2,284 ms | 1,308 ms | 1,209 ms |
| THREAD_CONTINUITY.resolve | low / 8,000 ms | 984 ms | 1,056 ms | 1,363 ms |
| HYPOTHESIS_INTENT_EXTRACTION.extract | low / 5,000 ms | 998 ms | 1,014 ms | 978 ms |
| HYPOTHESIS_EVIDENCE_ASSOCIATION.propose | low / 5,000 ms | 686 ms | 767 ms | 807 ms |
| HYPOTHESIS_CANDIDATE_GENERATION.generate | medium / **5,000 ms → 10,000 ms** | 3,257 ms | 3,121 ms | **5,987 ms** |
| PERSONAL_UNDERSTANDING_CAPTURE.captureV3 | medium / 8,000 ms | 1,637 ms | 2,441 ms | 3,132 ms |
| SHARED_SEMANTIC_READING.read | medium / 15,000 ms | 1,189 ms | 1,672 ms | 1,962 ms |
| SHARED_KNOWLEDGE_RECALL.recall | none / 2,500 ms | 985 ms | 546 ms | 910 ms |
| SHARED_SPATIAL_PLACEMENT.place | low / 15,000 ms | 717 ms | 1,201 ms | 1,433 ms |
| SHARED_DISCLOSURE_JUDGE.judge | low / 6,000 ms | 765 ms | 1,259 ms | 916 ms |
| PUBLIC_SEMANTIC_INTERPRETATION.propose | medium / 15,000 ms | 941 ms | 1,038 ms | 1,392 ms |
| PUBLIC_SEMANTIC_INTERPRETATION.assessCorrection | medium / 15,000 ms | 585 ms | 853 ms | 1,060 ms |
| LIVE_ATTENTION.evaluate | none / 4,000 ms | 973 ms | 1,179 ms | **TIMEOUT (4 s)** |

- **Meaning.** At its production effort every role's answer met its preregistered expectation. Where efforts differed:
  focus resolution at `medium` also resolved the pronoun «إنه» to Ahmed (a real gain; `low` and `medium` add one spurious
  new reference «مش جاي»); the Shared reading at `none` split the agreement into two places, `low` / `medium` attributed
  one plan to both writers; personal capture at `none` did not link the known wife (evidence `null`), `low` / `medium`
  linked `k1`; candidate generation at `medium` returned three distinct grounded alternatives, `low` one. Every other role
  answered the same meaning at every effort.
- **Change made (commit `68192bb4`).** Candidate generation keeps `medium`, and its default timeout rises from 5 s to 10 s
  (the top of its configured range): at `medium` it measured 3,967 / 6,489 / 5,987 ms across the paid runs, so 5 s would
  cut two of three, and the role runs after the reply (post-response), never on the person's turn. Every other role's
  production effort fits its production timeout with margin; no other effort was changed (one sample per effort is
  evidence of fit and of the differences named above, not a basis for lowering the Product Owner's proposed efforts).
  `LIVE_ATTENTION`'s `none` is confirmed (`medium` cannot fit its 4 s live budget).
- **Not claimed.** Schema validity (47 / 48; the one failure is the `medium` live-attention timeout) is not quality; one
  sample per effort is not a distribution.
- **The Product Owner's follow-up (2026-12-05): does the 10 s timeout cause analytical backlog or knowledge loss during
  consecutive live turns?** Proof `post-response-consecutive-turns.proof.spec.ts` (commit `5c253d3b`; 6 / 6): six turns 3 s
  apart through the REAL consumer loop, dispatcher (every stage, the provider budget, the claims) and background gate (the
  `0191` session lease), on fake time with in-memory models of the Redis consumer group (`COUNT 10`, `BLOCK 1000`,
  `XAUTOCLAIM` 30 s — pinned to the source), the `0022` ledger and the lease. Live-call exchanges DO enter this pipeline (one
  `ConversationTurnCompleted` per closed exchange, `0191` / `0192`); each API process runs ONE serial consumer.
  - **Backlog: bounded, and it drains — with either timeout, by design.** One execution (~15 s at the measured latencies;
    worst case 24.4 s at 5 s → 29.4 s at 10 s: understanding 8 + association 5 + intent 5 + candidate 5 → 10 s, plus ~37
    database round trips) is longer than a 3 s turn spacing, so lag builds during a call and clears after it (last
    acknowledgement 146.9 s → 176.9 s worst case, 80.1 s → 86.2 s measured). Nothing is dropped (`xAdd` without `MAXLEN`;
    a delayed entry is reclaimed). Next-turn hypotheses arrive late during a call (turn 6's ~71 s after it ended, measured).
  - **Knowledge loss from the raise: none — it removes loss.** With the measured Luna latencies the 5 s candidate timeout
    quarantined **4 of 6** turns (`INDETERMINATE_EFFECT / CANDIDATE_PROVIDER`, the dispatcher's own catch); at 10 s **0 of 6**.
  - **A pre-existing defect found (F-7; not caused by the raise). The Product Owner decided (2026-12-05, "PO Decision: F-7 & Analysis Backlog"): fix it now inside this task — never deferred — and keep medium effort and the 10 s timeout; the correction and its proof: §18.5.** with MORE THAN ONE API instance,
    `XAUTOCLAIM` (30 s idle since delivery, never refreshed while work runs) hands another instance an entry that is still
    running or still waiting in the first instance's batch of up to 10; that instance's acquire quarantines the RUNNING
    execution (`EFFECT_RECOVERY`) and the turn is lost — **3 of 6** in a text session at both 5 s and 10 s (recorded as
    `it.failing` before the correction). A live call is protected by its session lease (6 / 6, 13 deferrals, no overlap). The raise narrows the
    margin for a single uncontended worst-case execution (it exceeds 30 s at a mean database round trip of ~54 ms instead of
    ~189 ms). With one instance it cannot happen; the repository records no instance count. Smallest correction (for the
    Product Owner): read and reclaim with `COUNT 1`, and refresh the in-flight entry's idle time (`XCLAIM … 0 <id> JUSTID`
    about every 10 s) while it is dispatched; no timeout or lease constant changes.

### 18.5 F-7 — an entry being analysed is never reclaimed as abandoned (the Product Owner's decision of 2026-12-05; commit `fe7e3260`)

- **The decision.** Fix now inside Task 6, never deferred; keep `medium` effort for `HYPOTHESIS_CANDIDATE_GENERATION` and
  its 10 s timeout; an actively processed entry is not mistaken for abandoned work, abandoned work stays recoverable, no
  premature reclaim, lost analysis, duplicate execution or duplicate knowledge; durable ownership and historical
  integrity preserved; NOT by raising the 30 s window; the live-call protections kept.
- **The correction (the consumer only; no constant, ledger or lease change).**
  1. **One entry at a time.** The consumer reads (`XREADGROUP … COUNT 1`) and reclaims (`XAUTOCLAIM … COUNT 1`) one entry,
     so no fetched entry waits idle behind a slow sibling in the same batch (the batch of up to 10 was half of F-7).
  2. **A fenced heartbeat.** While an entry is dispatched the consumer renews its idle time every
     `POST_RESPONSE_HEARTBEAT_MS` (10 s, a third of the window) through one Lua script: `XPENDING` confirms this consumer
     still owns the entry, and only then `XCLAIM … 0 <id> JUSTID` resets its idle time. A consumer that has lost the entry
     (it was legitimately reclaimed) is refused and never takes it back.
  3. **A fenced acknowledgement.** The same owner check precedes `XACK`: a consumer that lost its entry cannot acknowledge
     the new owner's work.
  4. **Unique consumer names.** `api-<hostname>-<pid>-<8 hex>` per process (`POST_RESPONSE_CONSUMER_NAME` overrides), so two
     instances never share one pending list and one instance's restart never inherits another's entries silently.
  - The 30 s `XAUTOCLAIM` window is unchanged: an entry whose owner stops heart-beating (killed, or stalled past the
    window) is still reclaimed, and the `0022` ledger decides its turn exactly as before.
- **The proof — the former expected-failure proof is now a passing regression** (`post-response-consecutive-turns.proof.spec.ts`,
  9 tests, and `redis-post-response-consumer.spec.ts`, 6 tests: 15 / 15). Six turns 3 s apart through the REAL consumer loop,
  dispatcher, background gate and `0191` session lease, on fake time, with in-memory models of the Redis consumer group
  (now including the fenced touch and acknowledgement, pinned to the source), the ledger and the lease:

| Scenario (candidate timeout 10 s unless stated) | Completed | Lost | Run twice | Reclaimed while in flight | Max lag → last ack |
| --- | ---: | ---: | ---: | ---: | --- |
| 1 instance, live call, measured latencies | 6 | 0 | 0 | 0 | 71.2 s → 86.2 s |
| 1 instance, live call, measured latencies, **5 s** | 2 | **4** (candidate timeout) | 0 | 0 | 65.1 s → 80.1 s |
| 2 instances, text, worst case (**F-7's failing case**) | **6** (was 3) | **0** (was 3) | 0 | **0** | 76.4 s → 91.4 s |
| 2 instances, text, worst case, 5 s | 6 | 0 | 0 | 0 | 61.4 s → 76.4 s |
| 3 instances, text, worst case / measured | 6 / 6 | 0 / 0 | 0 / 0 | 0 / 0 | 49.9 s → 64.9 s / 21.7 s → 35.7 s |
| 2 instances, live call, worst case | 6 | 0 | 0 | 0 (13 lease deferrals) | 203.7 s → 212.7 s |
| 3 instances, live call, worst case / measured | 6 / 6 | 0 / 0 | 0 / 0 | 0 / 0 | 192.8 s → 207.8 s / 144.9 s → 156.9 s |
| **Genuine failure:** 2 instances, text, instance 1 **stalls 90 s** at 15 s | 5 | 1 (the stalled execution: `EFFECT_RECOVERY`) | 0 provider calls twice | 1 (legitimately: no heartbeat past 30 s) | 119.5 s → 134.5 s |
| **Genuine failure:** the same stall in a live call | 6 | 0 | 0 | 2 (deferred by the lease, then completed) | 291.7 s → 297.7 s |
| **Worker interruption:** 2 instances, text, instance 1 **killed** at 40 s | 5 | 1 (the killed execution: `EFFECT_RECOVERY`) | 0 | 1 | 106.0 s → 121.0 s |

  In the stall case the stalled consumer's late heartbeat and acknowledgement are both REFUSED (`touchRefused 1`,
  `ackRefused 1`): the fence holds in Redis as well as in the ledger, and the turn's knowledge is written once. The one
  turn whose execution was RUNNING when its owner vanished is quarantined `INDETERMINATE_EFFECT / EFFECT_RECOVERY` by the
  existing ledger — its effect cannot be known, so it is held for the ledger's effect recovery rather than re-run blindly
  (a blind re-run is the duplicate-knowledge risk the decision excludes); every entry not yet started is reclaimed and
  completed, none is lost. This is the pre-existing `0022` recovery semantics, unchanged and stated, not a new loss.
- **Negative control (preserved).** The same nine tests against the pre-correction consumer (the four files restored in
  place, then the correction restored): **7 failed, 2 passed** — the source pin (`read(count=10)`), the live-call
  in-flight reclaim (2 ≠ 0), the F-7 regression (3 of 6 quarantined), three instances (2 of 6), the stall and the kill
  (extra reclaims: 2 and 4 ≠ 1). Output kept with the report.
- **Not claimed.** The Lua scripts did not run against a real Redis locally (no local Redis); the in-memory model
  implements their documented semantics and is pinned to the source text. CI runs the real consumer against Redis in
  `verify:post-response-dispatch:integration` and the end-to-end smoke scripts that construct `RedisPostResponseConsumer`;
  that CI evidence is read once after the push. The backlog itself (lag during a call) is unchanged by F-7 — it is the
  subject of §18.6.

### 18.6 The analysis backlog — focused investigation (the Product Owner's decision of 2026-12-05, item 3; commit `ea84938d`)

Full report: `E:/QANDEEL_REPORTS/CTKL-01/ANALYSIS_BACKLOG_INVESTIGATION_v1.md` (with the measured dependency diagram).
Proof `post-response-analysis-backlog.proof.spec.ts` (8 / 8, re-run on the final F-7 consumer): the REAL dispatcher,
consumer loop and gate on fake time; provider latencies MEASURED, database round trips COUNTED from the code (56, 52
sequential), one round trip's cost MODELLED (20 / 50 ms; never measured on the hosted stack). Investigation only.

- **Where the time goes.** One execution is 9.0 – 14.0 s at 50 ms per round trip (7.4 – 12.4 s at 20 ms): candidate
  generation 3.1 – 6.5 s, understanding capture 1.6 – 3.1 s, intent 1.0 s, association 0.7 – 0.8 s, the database 1.0 –
  2.6 s. The earlier "~15 s / 71 s" came from an assumed profile; with the measured latencies the six fast turns drain
  55.9 s after the last turn.
- **Dependencies.** A chain: memory write → understanding → association → update batch; eligibility → intent → candidate
  (needs the intent, the updated Readings and the live layer's causal frontier) → persistence → confidence. Maximal
  concurrency inside one execution saves at most 10 – 15 %. Per-user turn order is an integrity property the code does
  not guarantee today (out-of-order completion observed).
- **Serialization and interference.** One serial loop per process for every user: an unrelated user's single text turn
  waits 25.4 s behind another's six-turn burst (8.9 s alone); two concurrent natural conversations on one instance
  diverge (994 s worst lag), three leave 66 turns unstarted. During a live call the `0191` session lease serializes the
  session's post-response executions with its own call-analysis worker.
- **Effect on the next turn.** The reply never waits: in a 45-min text conversation it lacked 3.2 earlier turns'
  Readings on average (max 6). Immediate understanding is unaffected for text; in a call the post-response lease hold
  delays the live layer itself (p50 70.7 s in six fast exchanges). Map and motion show knowledge within one 5 s poll of
  its commit — late knowledge moves "now"; Replay anchors it at its commit SP, several turns after its turn.
- **Long conversations.** Text: bounded near capacity (90 min: max lag 99.8 s, at most 9 outstanding, all complete).
  **A long live call diverges whatever the instance count** (live chain ~7.5 s + post-response 10 – 14 s of one session
  lease against ~12 s between exchanges): over 45 min 146 outstanding and **12 turns quarantined at the 5-attempt cap —
  their Reading generation lost** (model output; the hosted round-trip cost is unmeasured). A NEW FINDING, not converted into a
  pass: it is the M1 question below, admitted to the backlog as `QAN-BL-INTEL-13` and corrected in §18.11.
- **Minimal recommendation (nothing implemented; each needs the Product Owner's approval and its own proof).** S1 per-user
  ordered lanes in the consumer, bounded K (two users 994 → 115 s); S2 the gate releases its 10 s lease reservation when
  it gives up (today it does not); S3 a bounded in-place retry for "frontier not established" instead of the 30 s reclaim
  (46.9 → 21.5 s). For discussion: **M1 how much post-response work runs under the session lease during a live call**
  (the dominant cause; a contract question — without the post-response lease a modelled 30-min call stays at ≤ 6
  outstanding and completes everything); M2 concurrency inside one execution; M3 per-user order across instances; M4
  pipelining / splitting immediate from durable work. Not recommended: coalescing, shorter timeouts, caps.
  *The Product Owner's "Live Intelligence & Analysis Execution Recovery" decision (2026-12-05) then approved the
  direction; what was implemented and measured is §18.11.*

### 18.7 QIR-004 Amendment A3 — the context budget admits by estimated tokens (§5; commit `f466bdd8`; `QAN-BL-INTEL-11`)

- **What changed.** One provider-neutral, script-aware input-token estimate (`model-router/input-token-estimate.ts`:
  per-code-point weights, exactly additive; no tokenizer package, no network, no paid count), calibrated offline against 27
  provider-reported GPT-6 Luna requests (1.100× – 1.145× above every one — it errs high, never low). The integrated
  context assembler admits every source by estimated tokens (each slice = the v1 byte slice ÷ 4), measures the full
  serialized request with per-message and per-request framing, and reserves output + reasoning per path (FAST 26,024,
  DEEP 27,800; request ceiling 60,568). The v1 byte constants remain resource ceilings; by the estimator's floor they can
  never bind Arabic first. Atomic sources, no borrowing, stop-at-first-misfit and fail-closed overflow are unchanged.
  Adaptive Knowledge Context spends estimated tokens; the live call's history and retrieval budgets use the same estimate.
- **What it resolves.** `QAN-BL-INTEL-11`: the 24,576-byte Hypothesis + Recommendation slice no longer penalises Arabic by
  bytes; a maximal canonical Arabic Reading now fits (6,144 estimated tokens). Docs: Amendment A3 (A3.1 – A3.9) in
  `docs/integrated-context-budget-conflict-resolution-v1.md`.
- **Verification.** API specs of the estimator, assembler, reading budget and reasoning context; the QIR-004 and W3-CORR-U
  root contracts re-anchored to A3.
- **Backlog.** A3 is the Product Owner's decision executed by this task, so `QAN-BL-INTEL-11` is re-owned to
  `CROSS-TOPIC-KNOWLEDGE-LINKS-01` (`DEFERRED — OWNED`, `HIGH`): resolved locally, effective from the merge of its pull request,
  and tombstoned by the closing change with the PR and SHA. It is no longer `OPEN — UNASSIGNED` (§17.7 F-1 is kept as written).

### 18.8 pgvector (`0216`), the rank-only meaning door (`0218`) and the E-C keyset cursor (`0219`) (§2 – §4, §10; commits `14c4dcad`, `081aa342`)

- **`0216` — pgvector at the one approved configuration** (text-embedding-3-small, **768**): `vector` in the schema
  `extensions`; vectors of any other configuration deleted and made unstorable (typmod + configuration CHECK + vector
  CHECK); the similarity function's body is pgvector's cosine distance; no approximate index (an exact per-owner scan,
  measured). **Verified in CI only** (the local download was refused by the permission system; the Product Owner approved
  CI-only verification): api-ci installs pgvector, the iOS gate brews it, the focused database gate runs the digest-pinned
  `pgvector/pgvector:0.8.7-pg17` image (the hazard contract re-anchored to the same PostgreSQL major, negative control: a
  pg16 image fails it). Locally, against a shim, `verify-migration-0216` passes 5 / 7 — P0 / P1 need the real extension
  and are **NOT RUN locally** (CI evidence read once after the push).
- **`0218` — `get_my_reading_context_v4`, the meaning door is RANK-ONLY**: the k nearest current Readings
  (`p_meaning_limit` 1 – 64), no similarity floor (none separates related from unrelated); v3 retired; the API refuses to
  start with the retired `READING_MEANING_MIN_SIMILARITY`; `READING_MEANING_DOOR_LIMIT` unset keeps the door closed. Every
  candidate still passes the reading context's token budget. v4 returns the conversation's start instant (D-CTKL-05).
- **`0219` — `get_my_thread_knowledge_v2`**: the keyset cursor `k1.<revision>.<uuid>` beside offset (D-CTKL-14), formation
  order oldest first; v1 revoked; the mobile walk follows `next_after` when served, else offset, never both.
- **Verification (fresh disposable chain, all migrations but `0216`):** `0213` 17 / 17, `0214` 8 / 8, `0215` 8 / 8, `0217`
  6 / 6, `0218` 8 / 8, `0219` 7 / 7. The `0214` / `0215` verifiers detect `0216` / `0218` and keep every original assertion
  where they are absent (negative control: the pre-correction verifiers fail on the shim chain). Database tests 1357 / 1358
  before the hazard re-anchor, 33 / 33 for that file after.

### 18.9 D-CTKL-05 — the person's time zone (§10; commits `14c4dcad`, `081aa342`)

- **Carrier.** One additive header, `X-Qandeel-Time-Zone`, on the typed turn and on the call's WebSocket upgrade (the
  turn body and every `HELLO` version reject unknown keys, so a header is the only carrier safe in both deploy orders).
  Validated (1 – 64 characters of `[A-Za-z0-9_+-/]`, then `Intl`); an absent or invalid zone never refuses a turn or a
  call — the context states `timeZone: 'UTC'`. The zone is never logged.
- **The five dates, now on one clock.** `today` = server time in the zone; `formedOn` / `lastRevisedOn` = the Reading's UTC
  instants read in the zone; `fromConversationOn` = the conversation's start instant (0218 v4 returns it) read in the zone;
  what a Reading describes — untouched and distinct. Instants stay UTC in storage.
- **Not covered.** Voice Notes (their turn runs from the transcription worker, with no request header) stay on UTC — stated.
- **Verification.** Reasoning-service specs (Cairo 2026-12-04 / Los Angeles 2026-12-03 / UTC at 2026-12-03T22:30Z;
  absent and six invalid zones → UTC; the three days follow the zone); controller, gateway (real WebSocket), engine,
  connection and mobile (header sent, omitted when unavailable, re-sent on reconnect) specs. Negative controls: the zone
  ignored fails 2 / 5; the conversation day taken as the instant's UTC date fails the Cairo case (1 / 45).

### 18.10 CP-2 mobile — E-C on Task 5's PEEK, related Readings, temporal v2 (§10; commit `d463dd10`)

- **E-C**: a strict decoder of `GET /conversation/threads/:id/knowledge` (0213 and 0219 shapes), mounted in Task 5's
  CURRENT PEEK after E-B; rows reuse Task 5's approved words only (the family word, the statement while relied on, «لم
  تعد قائمة», the withheld INTEL-TM-01 line, «لم يتّضح بعد», «المزيد», «إعادة المحاولة»); no new copy.
- **relatedReadingIds**: an opened Reading offers its related Readings that the walk holds; an unloaded or foreign id gets
  no row and no words (nothing fabricated).
- **Temporal v2**: the live driver reads `/temporal/v2` (v1 kept on 404), delivers a revision only when it advanced; the
  map's one widened predicate (`knowledgeAhead`) re-reads the open head; never on a timer, never at a sealed position.
  Retrieval writes no clock, so a reply that only RECEIVED a Reading moves nothing (D-CTKL-11).
- **Open for the Product Owner (stated, not decided here):** headings for the E-C list and the related rows (proposed
  «قراءات هذا الموضوع» / «قراءات مرتبطة»; today the list has no heading — approved words only); whether cross-topic related
  Readings (another topic's) should be reachable from the list (today: not rendered — only ids are available); drawing
  relations on the map; a developed marker; confirming «المزيد» for the walk.
- **Device evidence:** pending HONOR session 2 (§18.12).

### 18.11 The Analysis Execution Architecture correction (`QAN-BL-INTEL-13`)

**`QAN-BL-INTEL-13` — CRITICAL — ACTIVE TASK 6 CLOSURE BLOCKER — OWNED BY CROSS-TOPIC-KNOWLEDGE-LINKS-01.** The Product
Owner's "Live Intelligence & Analysis Execution Recovery" decision and its "Durable Semantic Recovery" clarification
(2026-12-05), inside Task 6. Implemented **locally** on the branch of Draft pull request #427, after its pushed head
`bc8c0be1` (commits `78322b63`, `5129a4f7`, `7a824641`, `8be1a675`, `d3128e53`, `cfa84703`, and the real-Luna check `f5af7948`); not
pushed, not merged, not closed. The rules are the controlled amendment's C-14 and C-15 (candidate; they bind only on merge). The design
(`AEA-DESIGN-v1`, Addenda A – F) and the measurement (`E:/QANDEEL_REPORTS/CTKL-01/AEA_MEASUREMENT_v1.md`) live outside
the repository.

#### 18.11.1 Root causes

1. **Post-response held the `0191` session lease across provider calls.** During a live call a session's post-response
   execution (10 – 14 s each) ran under the same session lease as the call-analysis worker (a live chain of
   ~7.5 s), against ~12 s between exchanges, so a long live call diverged whatever the instance count (§18.6, modelled: 45
   minutes, 146 outstanding, 12 turns quarantined at the five-attempt cap with their Reading generation lost). This is the
   investigation's M1 question.
2. **The short write lease then waited behind the worker's whole-item lease.** The first correction (`78322b63`) kept
   the lease only around the seven clock-advancing post-response writes. A modelled 30-minute call still diverged (25 of
   151 turns never completed, p50 lag 912 s): the call-analysis worker holds the session lease for its WHOLE item (token
   read, provider establishment, commit), so each short write waited one full worker item, and one person's executions
   were already near capacity (compute 7.6 – 12.6 s against a mean arrival of 11.8 s).
3. **The false Same-SP conflict.** The analysis commits refused `STALE` whenever post-response writes had advanced
   `same_sp_event_sequence`, although nothing post-response writes is an input of the worker's analysis (its inputs are
   versioned by `current_sp` and the world Thread identity version; topic relations are written only on the live-focus
   path). Each false refusal was a paid re-evaluation of an unchanged context, a second one a counted provider failure,
   three a `PROVIDER_FREE` unit, that is, lost live knowledge. The modelled counterfactual (no lease, the `v1` rule) left 50
   turns not completed with 186 false stale refusals.

Found and fixed inside the same item: the withdrawn-evidence housekeeping advanced the clock on every dispatch since
`0213` (`0220`); the capture acted on Memories by acquisition time, not source order (`0223`, below); the acquire's
concurrent-redelivery race (`0220`, below); two consumer defects at four or more users (D1, D2, below).

#### 18.11.2 The final architecture

- **No post-response session lease (C-14.2).** A post-response delivery takes one shared background permit and no session
  lease, for the delivery or for a write. The short write lease of `0220`'s first form, `session-write-lease.ts` and its
  seven wrappers were retired before ever shipping (`5129a4f7`). Captures and analysis commits still serialize on the
  Session clock row lock, in today's lock order.
- **`0222` exact-input revalidation (C-14.3).** `commit_conversation_units_call_half_v2` and
  `commit_finalized_exchange_with_full_semantic_chain_v2` compare exactly their inputs, `current_sp` and the world Thread
  identity version, never the Same-SP event sequence; every other refusal is `v1`'s. A writer census in the deploy guard
  fails any new function that writes an analysis-context table. The `v1` coordinators are revoked from every role and kept
  only for the pinned provenance verifiers. The typed path gains the same fix.
- **The worker keeps its claim-time lease (C-14.4).** It is now only the session's analysis-order right to compute; no
  knowledge writer waits on it (a Product Owner question below).
- **`0220` readiness (C-14.5).** Before the `0022` acquire the consumer asks `server_post_response_readiness_v1`:
  - **four frontiers**: `ESTABLISHED`; `PENDING` (a call-analysis item of the exchange is alive: wait, no ceiling);
    `NOT_ESTABLISHED` (nothing durable pending: wait, recovered at the ceiling); `NEVER` (no item alive, one
    `ABANDONED_INTEGRITY`);
  - **the predecessor rule**: the earliest earlier turn of the same person, in any Session, in the durable turn order
    `conversation_turns (created_at, id)`, whose `ConversationTurnCompleted` outbox row was created at or after the
    **ordering epoch** (one immutable constant recorded by the migration, not a time threshold) and whose execution is
    `RUNNING`, or absent while its row is not `QUARANTINED`;
  - waiting acquires nothing and **consumes no attempt** (backoff 500 ms doubling to 8 s);
  - on `NEVER` every frontier-independent stage runs and candidate generation ends `SKIPPED` with
    `FRONTIER_NOT_ESTABLISHED`, bound by a pairing CHECK to stage `FRONTIER_NEVER` **only** (`d3128e53`): reaching the wait
    ceiling is not final and has no ledger outcome, and `verify-migration-0220` E0d refuses `FRONTIER_WAIT_CEILING`;
  - **the acquire race fix** (`0220` item 6, `d3128e53`): `0022`'s acquire targeted `ON CONFLICT (source_turn_id)` while
    the ledger is also unique on `event_id`, so two instances acquiring one event at the same instant could fail `23505`.
    It is forward-replaced under its own signature with an untargeted conflict; an `event_id` or `id` reused for another
    turn is refused `EXECUTION_IDENTITY_MISMATCH` (22023).
- **`0221` durable semantic recovery (C-14.7).** A typed exchange whose in-request establishment fails becomes a
  **call-less `EXCHANGE` item** of the existing `voice_private.call_analysis_queue`, run by the existing worker through the
  same `establishExchange` (no second engine). The request and the worker share **one bound of three paid attempts** (each
  item's count is seeded from its paid-failure history); **waiting consumes no attempt** (`PARKED` and `PENDING` are
  dependency waiting). The **150 s ceiling** (`POST_RESPONSE_FRONTIER_WAIT_CEILING_MS`) asks the recovery (the same
  enqueue) once per crossing and **keeps waiting**. An integrity failure confirmed twice ends `ABANDONED_INTEGRITY`, which
  readiness reports as `NEVER`, and never blocks later knowledge. **The request whose establishment failed answers like the
  deferral** (200, the reply, no temporal) instead of 503. A recovered exchange commits at its real, later instant: no
  backdating.
- **`0223` capture source order (C-15).** One owner-only helper (`memory_origin_precedes_turn_v1`) compares a Memory's
  origin in the person's source-event order with the capture's source turn, shared by the known-memories read and the
  capture's write, so what the provider is shown is exactly what it may act on; a skipped proposed operation is reported
  content-free (`skippedOperations` 1..25).
- **The consumer (C-14.6, with `cfa84703`).** Up to `POST_RESPONSE_CONCURRENCY` dispatches (**K = 4** by default, 1..16),
  in **fair per-user lanes** (at most one dispatch per person per process, ready lanes served round-robin); **F-7 fencing**
  kept (one entry per read, the fenced touch and acknowledgement, unique consumer names). Two defects found by the
  measurement and fixed:
  - **D1, head-of-line blocking:** one shared hold of 2 × K filled with one person's waiting successors. Now a total
    **hold of 64** (`POST_RESPONSE_HOLD_LIMIT`, 8..256) and **4 per person** (`POST_RESPONSE_USER_HOLD_LIMIT`, 1..32); a
    person over the cap lets go of its newest entry that no other held entry of theirs waits on, without acknowledging it
    (back to the 30 s reclaim; nothing dropped or coalesced).
  - **D2, the cross-instance hand-off:** a successor held on another instance waited the readiness backoff (up to 8 s),
    then the 30 s reclaim. Now a best-effort **lane-done** publish (`qandeel:post-response:lane-done:v1`, only after a
    successful owner acknowledgement, a user UUID only, on a duplicated connection) wakes it; a lost message falls back to
    the backoff.
  - The heartbeat refreshes every held entry in **one fenced `touchMany` per beat** (`TOUCH_MANY_IF_OWNER_SCRIPT`, the
    F-7 owner check per id). A non-terminal dispatch is retried in-process after a fixed 30 s, so a genuine failure still
    quarantines at its fifth attempt after today's 120 s window.

#### 18.11.3 Before and after — every figure here is MODELLED

The model is deterministic and seeded: the production consumer, dispatcher and permit gate run against fakes for Redis
(the pending list, the 30 s `XAUTOCLAIM`, the fenced acknowledgement), the `0022` ledger, the repositories, `0221`'s
establishment and the permits; provider latencies are the measured Luna ranges, a database round trip is modelled.
Nothing in this subsection was measured on a database, a provider or a device, and no production-capacity claim is made.

| Point | Source | Long live call | Other |
| --- | --- | --- | --- |
| Before (the investigation) | `ea84938d`, §18.6 | 45 min: 146 outstanding, 12 turns quarantined | two natural conversations on one instance: worst lag 994 s |
| `0220` first form (write leases) | `78322b63` | 30 min, 151 turns: 25 never completed, p50 912 s | — |
| Counterfactual: no lease, the `v1` rule | `5129a4f7` | 50 not completed, 186 false stale refusals | — |
| `0222` (no post-response lease) | `5129a4f7` | 30 min: 151 / 151, p50 42.9 s, max outstanding 7, thirds 3.81 / 3.69 / 0.61, 0 stale refusals, 0 paid re-evaluations | 229-turn live session: 82 not completed → 229 / 229, p50 45.8 s |
| Measurement v1, single person | the report, table A | 30 / 60 / 90 min: 152 / 306 / 465 turns, 0 lost, lag p50 44.5 / 47.2 / 45.3 s, max outstanding 9 / 13 / 9 | text 30 / 60 / 90 min: 81 / 153 / 233 turns, 0 lost, lag p50 23.8 / 25.4 / 24.9 s |
| Measurement v1, many people, before D1 / D2 | the report, table B | from 4 people (K = 4): stability and fairness FAIL; valve releases 39 – 472 where any occurred | 4 people / 2 instances: text / live inflation 17.7 / 160.1 s; 8 / 2: 113.6 / 154.1 s |
| After D1 / D2 | `cfa84703` | valve releases 0 in every configuration | 4 people / 2 instances: 0 / 0.1 s; 8 / 2: 1 / 8.5 s |

The report v1 records the "before D1 / D2" grid; the "after" figures are the same proof's run on `cfa84703`, recorded in
its commit message. The full after-correction grid is not yet folded into the report.

#### 18.11.4 Integrity evidence

- **`verify-ctkl-01-aea-integrity.mjs`** (fresh chain `0001` – `0223`, `0216` skipped): S1 / S1c intention then negation
  in both orders (the same outcome by source order), S2 a later turn develops a Reading, S3 related knowledge across
  sessions, S4 a topic change mid-analysis, S5 a correction before an earlier computation finishes, S6a / S6b stalled
  owners refused (the `0022` ledger; `0221`'s claim token and lease fence), S7 multi-instance work for one person (exactly
  once), S8 evidence withdrawn mid-computation. Negative controls, each one function replaced by a weakened copy of its
  live definition inside a rolled-back transaction: N1 the readiness predecessor rule removed (S1's ordering fails), N2 the
  Memory writer accepts a terminated execution (S6a's stale write succeeds), N3 the settlement ignores the claim token
  (S6b's stale worker resets the new owner's claim), N4 the withdrawn-evidence effect removed (S8's link stays). All pass
  (`8be1a675`); 15 / 15 after `d3128e53`.
- **`verify-migration-0220` E7**, on two real connections (`d3128e53`): E7a the body, owner and grants; E7b the lock-wait
  join (attempt 2); E7c the first rolls back and the second owns a new execution; E7d a foreign identity refused, nothing
  written; E7e THE RACE, 200 simultaneous pairs: 0 failures, 200 executions, all at attempt 2. Negative control (`0022`'s
  body re-installed, then restored to md5 `fbde4aa9`): E7a, E7d and E7e FAIL; the probe: 92 of 400 pairs `23505` under
  `0022`, 0 of 400 under `0220`. `verify-migration-0220` 14 / 14.
- **The other verifiers:** `0221` 13 / 13; `0222` 11 / 11 (embedded negative controls N1 / N2); `0223` 9 / 9 (N1 / N2);
  `0186` 29 / 29 and `0191` 28 / 28 on the same chain (`8be1a675`).
- **The measurement's integrity** (modelled): lost 0, duplicates 0, order violations 0 and at most one execution per
  person in every configuration and fault case. Its negative controls: the `v1` Same-SP refusal (30-minute call: 32 never
  terminal, p50 776 s); the predecessor rule removed in the model (84 order violations); the production consumer's
  predecessor check disabled in place, restored byte-identically (56 – 415 order violations, two concurrent executions per
  person). The consumer fixes' controls (in place, restored, byte-verified; `cfa84703`): the per-person cap removed, the D1
  tests fail (65.2 s at hold 8); the lane-done wake removed, the D2 tests fail (+46.8 s lag p95).

#### 18.11.5 Durable Semantic Recovery — the acceptance scenario

- `apps/api/src/live-focus/conversation-semantic-establishment.service.spec.ts` (around :1622): a disclosure's
  establishment times out in the request; no further message is sent; the worker establishes it; readiness reads
  `ESTABLISHED`; the post-response execution forms the eligible knowledge. Variants: around :1653, the worker dies after its
  commit and before its settlement, the lease lapses, and the next worker replays with ZERO provider calls and no second
  commit; around :1679, the request died before its failure handler ran and the post-response ceiling's safety net queues
  it (`IN_PROGRESS` while a request holds a lease). Negative control, around :1700: without the durable recovery (today's
  runtime) the same failure is a 503 and nothing establishes it without another message.
- `database/verify-migration-0221.mjs` R2 – R11: R2 `ENQUEUED` (earlier and this exchange oldest first, attempts seeded
  from paid failures, `ALREADY_QUEUED` writes nothing); R3 `ALREADY_ESTABLISHED` writes nothing, `IN_PROGRESS` under
  another live work lease; R4 a STRANDED exchange queued provider-free; R5 the claim and the settlement on NULL keys
  (waiting, lapsed-claim reclaim, `RELEASE`, backoff, `PARKED` at the bound, integrity twice → `ABANDONED_INTEGRITY`,
  `COMPLETE` only when committed); R6 one order (a later call does not re-adopt a call-less item); R7 the deferral of a
  Session with no call (negative control: `0210`'s deferral refuses it); R8 `0220`'s readiness over call-less items; R9
  negative control (`0191`'s head and claim never see a call-less item); R10 the account erasure removes call-less items;
  R11 the same recovery twice at once (one `ENQUEUED`, the other `ALREADY_QUEUED`).

#### 18.11.6 Verification (from the commit messages; local)

- `78322b63`: fresh-chain verifiers `0191` 28 / 28, `0204` 20 / 20, `0210` 19 / 19, `0213` 17 / 17, `0215` 8 / 8, `0217`
  6 / 6, `0218` 8 / 8, `0219` 7 / 7, `0220` 10 / 10, `0221` 13 / 13; API Jest 150 suites / 3,113 tests; root 1,968 / 1,968.
- `5129a4f7`: `verify-migration-0222` 11 / 11; fresh-chain verifiers 211 / 213 (`0133` needs `psql`, `0216` needs pgvector:
  CI only); database tests 1,358 / 1,358; root 1,968 / 1,968; API Jest 376 suites, 8,461 passed, 1 skipped; type check
  clean.
- `8be1a675`: the verifiers above and the integrity verifier all PASS; database tests 1,358 / 1,358; root 1,968 / 1,968;
  dispatcher spec 204 / 204.
- `d3128e53`: `verify-migration-0220` 14 / 14; `0022`, `0061`, `0063`, `0072`, `0213`, `0214`, `0221`, `0222`, `0223`
  verified; integrity 15 / 15; root contracts (intel-tm-01, s8b-05, thread-establishment) 55 / 55; governance 25 / 25.
- `cfa84703`: the measurement proof 17 tests (its two OPEN DEFECT tests pass with their targets unchanged); Jest
  (post-response, live-analysis, observability, background-intelligence, live-focus, personal-understanding) 45 suites,
  1,047 / 1,047; root (ai-cost-01, a2-e2e, full-intelligence-e2e, scheduler-provider-budget,
  integrated-brain-e2e-hardening-v2) 149 / 149.
- **Not run:** the Redis scripts (`touchMany`, lane-done) against a real Redis locally (no local Redis; the in-memory model
  is pinned to the source, as for F-7 in §18.5); `0216` locally (CI only); CI on any commit after `bc8c0be1` (nothing
  pushed).

#### 18.11.7 Remaining findings

- **Measured residuals (modelled), after D1 / D2:** 8 people / 2 instances show marginal interference (the last third's
  excess 1.67 against the threshold 1.57); 16 people / 3 instances at an offered load of 0.9 is inflated (text / live
  27.4 / 127.4 s) and fair at K = 8; configurations over capacity (offered load per slot above 1) grow by definition. From
  4 people up the aggregate backlog is reported GROWING while interference is none (each person's own backlog, not
  cross-person waiting).
- **Targets the report v1 states as FAIL or partial:** T4 (a bounded backlog) grows in 5 of 8 single-person live 20-minute
  baselines; T7-strict (live knowledge as fresh as text) fails — live p50 4 stale turns at the reply, p95 7 – 10.
- **Stated residuals of the design:** with Redis disabled the ceiling's safety net is absent (the request's own enqueue
  remains); a rare enqueue-instant race can cost at most one extra paid request (batch ids prevent duplicate knowledge);
  a future outbox retention purge must keep every `ConversationTurnCompleted` row whose execution is absent or `RUNNING`
  (C-14.8).
- **Done since:** the bounded real-Luna check of `0223`, PASS in 3 / 3 languages with its negative control (§18.13).
- **Still pending before any disposition:** HONOR CP-2 session 2 (§18.12); the
  Product Owner's decisions below; the push and its CI.
- **The closure condition: the Product Owner's acceptance criteria (directive of 2026-12-05, restated verbatim).** "This
  architecture correction is not complete merely because throughput improves." Each criterion, with the evidence recorded so
  far. MET means met by local evidence; CI on the pushed head is still pending for every row.

  | # | Criterion (verbatim) | Evidence so far | State |
  |---|---|---|---|
  | 1 | The original long-session lease contention is resolved. | Post-response takes no session lease (`0220` item 1, write lease retired); `0222` exact-input revalidation; the modelled 30-min call completes 151 / 151 turns (was 126 / 151) | MET (MODELLED) |
  | 2 | Live semantic establishment is no longer unnecessarily blocked by prolonged deeper reasoning. | The worker's commit refuses only on a `current_sp` / identity move (`0222`, verify-0222 with its negative controls); post-response captures interleave with the worker's commits; zero stale refusals caused by post-response in the proofs | MET (MODELLED) |
  | 3 | Supported long-call workloads achieve stable queue behavior. | Verification A (30 / 60 / 90 min, text and live) passes; residual: the bounded-backlog target T4 grows in 5 of 8 single-user live baselines and T7-strict fails (live p50 4 stale turns, p95 7 – 10), measurement report v1 | PARTIAL — the residual is a Product Owner question (18.11.8) |
  | 4 | Different users no longer unnecessarily serialize behind one another. | D1 / D2 fixed (`cfa84703`): valve releases 0 in every B configuration; 4 users / 2 instances inflation 17.7 / 160.1 s → 0 / 0.1 s; residual 8 users / 2 instances marginal (1.67 vs 1.57) and 16 users / 3 instances at offered load 0.9 inflated (fair at K = 8) | PARTIAL — residual load findings for the Product Owner |
  | 5 | Cross-instance ownership and causal ordering are protected. | F-7 fencing (owner-checked touch / ACK, unique consumer name); the readiness predecessor rule; the lane-done hand-off; the acquire race fix (`0220` E7, 0 / 400 vs 92 / 400); integrity S6a / S6b / S7; B death, stall and reclaim | MET |
  | 6 | Ordinary frontier waiting does not exhaust intelligence attempts. | `0220` readiness before acquire: a wait consumes no attempt; the 150 s ceiling asks the durable recovery and keeps waiting; `0221` seeds attempts from the paid-failure history only | MET |
  | 7 | No knowledge is lost or duplicated in the tested scenarios. | Exactly once in A / B; integrity S1 – S8; the correction loss fixed by `0223`; open: on instance death mid-execution, an execution holding a CLAIMED provider effect is quarantined `INDETERMINATE_EFFECT` and its remaining effects are not produced (about 2 turns per fault in the model) | PARTIAL — the fault case is a Product Owner question (18.11.8) |
  | 8 | Corrections and knowledge development remain semantically correct. | `0223` (S1 / S1c / S2 / S5, negative controls N1 – N4); the real-Luna check 3 / 3 languages with its negative control (§18.13) | MET |
  | 9 | Historical Replay authority remains intact. | Same-SP reservation unchanged (`0222` changes only the commit's token check); a recovered exchange commits at its real, later instant; verify-0072 and the database tests pass; the device Replay check is part of HONOR session 2 | MET locally; device check pending |
  | 10 | Intelligence quality is not reduced to achieve performance gains. | Luna, medium effort, the 10 s HCG, LIVE_ATTENTION, AKC, hybrid retrieval and cross-topic unchanged; no turn dropped or coalesced; M2 not implemented | MET |
  | 11 | The corrected architecture has measured latency and capacity evidence. | Measurement report v1 (MODELLED with measured latency bands); the after-fix B grid is in `cfa84703` and the scratch grid, not yet in a report v2; no device measurement yet | PARTIAL |
  | 12 | Existing product functionality and performance remain protected. | API jest 8,497 pass / 1 skipped (377 suites); root 1,968; database tests 1,358; fresh-chain verifiers pass | MET locally; CI pending |

  `QAN-BL-INTEL-13` stays the active closure blocker until every row is MET or the Product Owner disposes of its residual;
  Task 7 does not begin on an unresolved foundation.

#### 18.11.8 Questions for the Product Owner

1. **M2, parallel branches inside one execution.** Modelled −9 to −15 % compute and −11 to −16 s live p50; forbidden by
   QIR-005 §5.2 without an amendment ("Association provider is never run concurrently with Intent provider"). Not
   implemented.
2. **`INDETERMINATE_EFFECT` on instance death.** About 2 turns per fault lose their remaining effects under the fail-closed
   exactly-once policy. A provider-effect re-claim risks only a duplicate PAID call, not duplicate knowledge, and would
   need a fenced re-claim migration plus a QIR-005 / AI-COST budget amendment. `MEMORY_WRITE` must stay quarantined,
   because a re-run would duplicate knowledge.
3. **The D-3 interpretation.** The worker keeps its claim-time lease through provider computation (the analysis-order
   right to compute; no knowledge writer waits on it), read against "never hold an exclusive session lease throughout a
   provider request".
4. **`PARKED` reads `PENDING` with no ceiling.** During a long provider outage or an exhausted daily budget a person's
   post-response chain waits.
5. **The user-visible change.** A failed written establishment that was durably queued answers 200 (like the deferral)
   instead of 503.
6. **`k = 1` is provisional** (the development calibration; §18.3, §18.3b).
7. **The per-person hold cap returns entries to the 30 s reclaim** (64 such releases at 4 people / 2 instances).
8. **The residual load findings** (§18.11.7): 8 people / 2 instances marginal; 16 people / 3 instances at 0.9 inflated and
   fair at K = 8; over-capacity configurations grow by definition.

### 18.12 HONOR

- **Done (2026-12-05):** the F-01 / `QAN-BL-VOICE-10` device proof — six hands-free turns, four injected failures, each
  recovery line heard on the QANDEEL track, the failed replies shown as the approved status line (§18.2).
- **CP-2 session 2 — NOT RUN.** It needs the Product Owner to connect the phone; nothing of it is claimed. It will cover
  the CP-2 items that need a device: E-C on Task 5's CURRENT PEEK with its walk and `relatedReadingIds` (§18.10); temporal
  v2 and the map's knowledge re-read on a revision advance, never at a sealed position; Option R live, cross-session,
  refinement and historical (CP-2 items 1 – 4); the live-call supply path on the device (item 11); and the device evidence
  that `QAN-BL-INTEL-09` (live disclosure on a physical device), `QAN-BL-INTEL-10` (the open head re-read, the Motion
  observer with the anchored ledger) and `QAN-BL-VIS-05` wait on. No device proof of the Analysis Execution Architecture
  (§18.11) is claimed.

### 18.13 The bounded real-Luna check of `0223` (`QAN-BL-INTEL-13`; commit `f5af7948`; local)

Report: `E:/QANDEEL_REPORTS/CTKL-01/AEA_REAL_LUNA_CHECK_v1.md` (outside the repository; synthetic text only). Stage `aea`:
`scripts/ctkl-01/ctkl-aea-luna.ts` (key-free; operator-only, never a CI step, never imported by production code) assembles
the UNDERSTANDING capture requests from the real authority, capture service and repository over a disposable chain and
applies the recorded results; the `aea` stage of `ctkl-eval.ts` sends exactly those requests under the unchanged
`openai-guard` (production configuration: GPT-6 Luna, `medium` effort, 8 s; stage cap USD 0.06; a phase is never re-sent).
A simulated run of both phases proved the harness first at zero cost.

- **Scenario, per language (Egyptian Arabic, MSA, English):** an intention, then its negation, with turn 2 created before
  turn 1's capture (the backlog order); `0220`'s readiness held turn 2 behind turn 1 (`pendingPredecessorTurnId` = turn 1)
  in all three.
- **Result: PASS in 3 / 3.** Luna ended turn 1's Memory (`context ENDED` plus a new `NEGATED` fact), and under `0223` the
  database applied it (`updatedMemoryIds` = [m1], no `skippedOperations`; m1 ended, temporal `PAST`).
- **Negative control, at no extra spend:** the same recorded answer completed against `0186`'s bodies (re-installed in one
  transaction, rolled back, `0223`'s md5 restored) dropped the ending silently in 3 / 3, and the result still read
  `UNDERSTANDING_RECORDED`. That skip is visible only through `0223`'s `skippedOperations`.
- **Spend:** USD 0.001660 for 6 requests, all first-time HTTP 200; cumulative guard-settled 0.129274 of the USD 1.00 cap
  (plus Vertex 0.003275).
- **Scope, stated:** the capture stage only (the provider budget and the dispatcher's other stages were not driven), one run
  per language. It shows that the property holds with real Luna output on these synthetic turns; it is not a behaviour
  rate.

### 18.14 CI provisioning correction (an independent review of head `ce1e4e5f`; the Product Owner's corrective directive, 2026-12-05)

Two CI provisioning defects, not product-runtime failures; fixed together, with no CI waiver and no change to intelligence,
retrieval, provider or mobile behaviour.

- **FIX-1, API CI (run `47542880214`, job `145744963672`; failed while installing, before any test).**
  - **The error:** `postgresql-17-pgvector : Depends: postgresql-17 (> 17.12) but 17.11-1.pgdg24.04+2 is to be installed`.
    apt prints Debian's `>>` (strictly greater) as `>`.
  - **The signed index:** `noble-pgdg-archive`, whose InRelease has a good signature by the pinned key
    `B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8` and whose amd64 Packages sha256 equals InRelease's.
    - `postgresql-17-pgvector 0.8.7-2.pgdg24.04+1` (and `0.8.7-1.pgdg24.04+2`) carry `Depends: postgresql-17 (>> 17.12)`.
    - `0.8.7-1.pgdg24.04+1` and earlier carry no bound.
  - **dpkg's version order:** a missing revision equals revision 0. So `17.11-1.pgdg24.04+2` is below 17.12 and
    `17.12-1.pgdg24.04+1` is above it.
  - **The correction:**
    - `postgresql-17` and `postgresql-client-17` are pinned to `17.12-1.pgdg24.04+1`.
    - pgvector stays `0.8.7-2.pgdg24.04+1`, PGDG's build for 17.12.
    - Every dependency of the 17.12 packages is in the same suite (for example `libpq5 (>= 17.12)`).
    - A fail-closed preflight re-reads the pinned pgvector build's own `postgresql-17` constraint from the signed index and
      checks it with `dpkg --compare-versions` before installing.
    - Signature verification, the exact pins and the post-install version checks are unchanged.
  - **Local proof:** the preflight block runs against the real index record and a port of dpkg's comparison, which was
    checked against dpkg reference cases.
    - The corrected pair passes.
    - The superseded pair fails with the exact constraint (the negative control).
    - An unbounded build is reported.
    - A version absent from the index fails.
- **FIX-2, iOS Targeted Gate (run `47542880206`, job `145744875454`).**
  - **The error:** "the brew postgresql@17 server lists pgvector 'none', not the installed 0.8.7_1".
  - **The cause:** Homebrew's `pgvector` formula, 0.8.7 revision 1, builds only for `postgresql@18` and `postgresql@19`
    (`depends_on ... => [:build, :test]`). It installs under `lib/postgresql@18` and `lib/postgresql@19`, which the 17 server
    never searches.
  - **The correction:**
    - The gate builds pgvector from its v0.8.7 source archive with `postgresql@17`'s own `pg_config` and installs it into
      that server's own directories.
    - The archive's SHA-256 (`cac0b10c360f05b2d521200105ba3697e773d4cd3731f5a915a7e37ebe0bea85`) is the formula's own and was
      verified independently. It is checked before extraction, and `vector.control` must declare 0.8.7.
    - Before any migration, the server must list exactly 0.8.7 as available, and `CREATE EXTENSION vector` must succeed with
      a working operator in a probe database, which is then dropped.
    - Nothing is copied across PostgreSQL majors. The simulator interaction gate and its assertions are unchanged.
- **Runs superseded by the corrected head:**
  - The CI of `ce1e4e5f`.
  - Its Focused Database Verification `47542880217` / `145744874972` succeeded on the digest-pinned
    `pgvector/pgvector:0.8.7-pg17` image (all 223 migrations from zero). It selected only verifiers `0098` / `0099`, so it is
    not evidence for the CTKL-01 verifiers.
- **Where the verifiers run:** API CI runs `0213` – `0223` (including `0216` and `0218`) and the AEA integrity verifier against
  real PostgreSQL 17 with pgvector.
- **Local checks:**
  - the 126 root contract files that read the workflows: 1,815 / 1,815;
  - both edited run blocks pass `bash -n`;
  - both workflows parse.

### 18.15 Bounded CI corrective action on head `baf55fd8` (the Product Owner's "TASK 6 — PR #427 — Bounded CI Corrective Action", 2026-12-05)

Three CI failures on `baf55fd8`. None needed a product-runtime change, a contract change or a CI waiver.
`QAN-BL-INTEL-13` stays active.

- **FIX-1, API CI (run `47546713710`, job `145756947746`): `database/verify-migration-0134.mjs` still asserted the retired
  bound of eight.**
  - **The cause:**
    - `0215` (commit `10d73c04`, the Adaptive Knowledge Context) retired `MAX_MODEL_HYPOTHESES = 8` and set no count in its place.
    - QIR-004 Amendment A3 made the budget estimated tokens, still held within the slice's byte ceiling.
    - The unit-level W3-CORR-U proof was re-anchored then. The real-PostgreSQL verifier was not, because a stale local
      `apps/api/dist` let it pass. CI builds dist fresh, so it found `[10, 10, false]` where the old verifier expected
      `[10, 8, true]`.
    - Every API CI step after it was skipped, including the CTKL-01 verifiers `0213` – `0223` and the AEA integrity verifier.
  - **The audit:**
    - the stage-5 header promised "inside the bound of 8";
    - the first build expected eight keys and `[10, 8, true]`;
    - the disagreement and close builds expected eight keys each.
    - No other assertion in `0134`, and no other verifier, depends on a count. `0135` is the only other verifier that
      loads `apps/api/dist`.
  - **The correction (no fixed number in place of eight):** stage 5 now measures every built context with the REAL
    compiled QIR-004 / A3 measurement, the same functions the service spends and the assembler admits. It asserts all of
    the following:
    - the included items are exactly a prefix of the reader's priority order: the open discussion focus, then the
      contests under review, then the repository order;
    - `candidateHypothesisCount`, `includedHypothesisCount` and `truncated` are exact;
    - the rendered package is within the token budget and within the byte ceiling;
    - when the list is cut, the next item in the order would have crossed one of the two bounds;
    - every item is at its Hypothesis's current version, and no confidence crosses versions;
    - j's contest records the version disagreed with, and i's contest is untouched by j's disagreement and resolution;
    - another reader's own contested and focused items never reach the context, and RLS hides that reader's rows;
    - the same state builds the same context.
  - **The cases:**
    - *Fit:* all ten short items fit, which is more than eight; `[10, 10, false]`.
    - *Truncation, Latin:* ten rich Latin Readings are cut by the byte ceiling at 4 of 10.
    - *Truncation, Arabic:* ten rich Arabic Readings are cut by the token budget at 3 of 10, as the estimator's floor
      predicts.
    - In both truncation cases the focused and the contested items, last in repository order, are still sent first.
  - **Negative controls, 11 per run, executed in CI every time:** planted defects in the compiled service, compiled in
    memory beside it and never written to disk, must each fail the assertions:
    - fit case: priority removed; contest priority removed; a fixed count of eight restored;
    - each truncation case: budget enforcement removed; the other bound alone enforced; `truncated` reported false;
      contest priority removed under the cut.
  - **Real PostgreSQL:** a fresh full chain (bootstrap plus `0001` – `0223`, `0216` skipped locally because pgvector is CI
    only) passes. Before the fix, with a freshly built dist, the old verifier failed exactly as CI did.
  - **The scripts that never ran on `baf55fd8`:** the 127 API CI scripts after the `0134` step were run locally in CI order on
    the same fresh chain.
    - 114 / 127 passed.
    - Four failed on a real defect, fixed in commit `6538de77`: `8be1a675` added `0223` but left the filename-order censuses of the `0194`, `0195`, `0196` and `0207` verifiers ending at `0222`. After the fix all four pass on a fresh chain.
    - Two failed only because ts-node type-checked against this machine's junctioned `@qandeel/runtime` types; CI builds that package. Both pass transpile-only with their CI environment: `prove:live-analysis-synthetic` 113 checks, `prove:intel-04-lifecycle-synthetic` 22 / 22.
    - **NOT RUN locally, so not PASS; they run in CI:**
      - `verify:cross-topic-knowledge-links-01:pgvector` (`0216`): no pgvector here; the local download was denied.
      - Two need the CI-pinned ffmpeg 9.0.2: the `s8b-07` media worker and media service proofs.
      - Four need Redis: `post-response-dispatch`, the A2 smoke, Full Intelligence and Integrated Brain v2.
- **FIX-2, iOS Targeted Gate (run `47546713586`, job `145756865146`): ITG-07. Classification B, a fixture / wiring defect.**
  - **The timeline:** traced from the run's artifacts against the last green run, `47377043148` on main `c2b5daec`.
    - Server-side, every boundary is present and faster than on main. The user turn's COMMITTED → CLAIMED step took 154 ms,
      PERMIT (readiness) 1.34 s, and ESTABLISHED / SETTLED 1.81 s / 1.84 s, against 6.26 s / 6.27 s on main.
    - The phone applied the attention frames (seq 1 – 5, 1 mark held).
  - **The first missing boundary:** the client's authoritative snapshot read. Every `GET …/temporal/v2` (10 of 10) answered
    500 `LIVE_FOCUS_DELIVERY_MISMATCH`, so:
    - the phone made no `/temporal/events`, live-focus or `/historical-projection` reads;
    - the Personal COSMOS owner never had a Live Head and never compiled a stage;
    - the only digest row was the idle one.
  - **The cause:**
    - The proof server's PostgREST stand-in (`PgOwnerDataApi`) returned node-postgres rows as they came. node-postgres
      decodes `bigint` (OID 20) as a string; PostgREST sends a JSON number.
    - The CTKL-01 v2 read is the first owner read on the ITG path with a top-level `bigint` (`world_version`, 0213), and the
      repository rightly refuses a non-integer.
    - So this is not a product regression, not an obsolete synchronisation assumption (establishment is faster) and not a
      runner failure.
  - **The correction:** the owner hop decodes int8 as PostgREST does, a JSON number. Every other type keeps node-postgres'
    decoding, and the service-role hop is unchanged. No timeout was raised and the repository's check was not loosened.
  - **Local proof:** on a fresh full chain, the proof server, started exactly as the gate starts it, answered `GET
    …/temporal/v2` with 200 `worldVersion: 0`. With the shim reverted in place it answered 500 `LIVE_FOCUS_DELIVERY_MISMATCH`,
    which is the CI failure (the negative control). The full ITG-07 and the cases it never reached (ITG-04 – 06, 08, 09) need
    the macOS gate, so they rerun in CI on this head.
  - **An open observation (a hypothesis):** once v2 answers, a delivered knowledge revision may make a mounted topic-knowledge
    list ask `GET /conversation/threads/:id/knowledge`. The proof server composes no controller for that route, so the list
    would read UNAVAILABLE. That does not feed the stage compile.
- **FIX-3, iOS World Gate en, iPhone 17 (run `47546713613`, job `145757404650`): the host, not the app or a fixture.**
  - **The evidence matrix:**

    | Case | i17-en | i17-ar | small-en (SE) |
    |---|---|---|---|
    | P-TAP-RAIL, P-TAP, F1-RESOLVED, P-PAN, P-PAN-RAIL | NOT TESTED | PASS | PASS |
    | S-FAR-TAP | FAIL | PASS | PASS |
    | all other cases (S-*, U-*, P-LAND, 13 XCUITest, X-*) | PASS | PASS | PASS |

  - **The five NOT TESTED cases:**
    - The very first Maestro launch hung at `Launch app` until the harness's 150 s bound (`p-launch` exit 124), and the
      harness marks the five P cases NOT TESTED together.
    - Personal Analysis did open on the same simulator and build later in the run (P-LAND, the native Personal tests).
    - main (`c2b5daec`, run `47377043329`) failed identically with a normal boot. This branch changes nothing the World Gate
      exercises.
    - The harness's 150 s per-call bound is below `launch.yaml`'s own 180 s wait.
  - **S-FAR-TAP:**
    - Maestro reported the tap complete, but the screen stayed at Far, with no Back control.
    - The host was stalled: one screenshot took at least 95 s, the step took 203 s against 20 – 28 s elsewhere, and "GL pipe
      is running in software mode" appears only here.
    - The same tap point passed in ar, in SE, and in every earlier job checked.
    - A touch held past COSMOS's 400 ms tap limit on a starved host is a hypothesis; the harness keeps no simulator log for a
      Shared step.
  - **This matches the open `QAN-BL-CI-04`.** The simulator boot overran its 300 s limit on the same host, which is a symptom.
  - **No harness change was made.** One would be an exception and needs the Product Owner's approval. NOT TESTED stays NOT
    TESTED. This head does not touch the World Gate's paths, so the gate does not rerun on it.

### 18.16 Follow-up CI correction on head `4ce17a7b` (the Product Owner's "TASK 6 — PR #427 — Follow-up CI Correction", 2026-12-05)

**The Product Owner's independent review accepted these results on `4ce17a7b`:**
- iOS Targeted Gate `47561491617`: PASS, all nine ITG cases including ITG-07 and ITG-08.
- Focused Database Verification: PASS.
- Mobile CI: PASS.
- Real-PostgreSQL verification of `0213` – `0223`: PASS.
- Real pgvector verification of `0216` and `0218`: PASS.
- The AEA integrity verifier: PASS.
- The corrected W3-CORR-U verifier: PASS.

They are kept as recorded.

- **FIX-4, the A2 end-to-end runtime smoke (API CI `47561491614`, job `145803624884`).** The failure was `A2_E2E_RUNTIME_SMOKE
  FAILED stage=REDIS_READ: this.data.listSessionContextReadingIds is not a function`.
  - **The cause:** the smoke composes the REAL application services over PostgreSQL transport substitutes and handed them
    over through `as unknown as`. That cast hid every drift between an adapter and its production class.
  - **The audit:** each adapter's public surface and RPCs were compared with its class, and every Task 6 change to those
    classes was checked. There were four drifts, all from Task 6:
    1. `listSessionContextReadingIds` (0213) was missing.
    2. `reevaluateWithdrawnHypothesisEvidence` still called the world-only `_v1`. Production calls `_v2` with the source turn
       (0213 / 0220), which captures the detachment for the Session's own execution.
    3. `completeCandidateProvider` dropped the Reading-relationship and Retrieval Keys proposals (0213 Option R, 0214), which
       production records while the candidate claim is open.
    4. `readiness` (0220) was missing. The smoke's consumer-cycle equivalent also dispatched without asking it, so it no
       longer mirrored the production consumer's execution order.
  - **Already missing on `main`, where the smoke passes:** the Personal Understanding capture's reads (`listUnindexedMemories`,
    `listCurrentStateMemories`, `listKnownMemories`, `listRecentTurns`) and its command (`completeUnderstandingCapture`). Only
    `PersonalUnderstandingCaptureService` calls them, and the A2 smoke does not compose it.
  - The foreground adapters of the Full Intelligence and Integrated Brain v2 smokes match their classes.
  - **The correction (no production change):**
    - each drift now issues the production RPC verbatim, as `service_role`, for the execution's owner and Session, with
      production's integrity refusal or parser;
    - the session-context read returns exactly the database's answer, never a constant;
    - both deliveries of the smoke ask readiness before the acquire and assert ESTABLISHED, no pending earlier turn, and
      nothing acquired by asking;
    - `production-port.ts`: each adapter `implements A2Port<Class, Outside>`, meaning the class's whole public surface with
      production signatures, less the members it names as outside the A2 path. Those refuse by name if reached. The smoke
      runs under type-checking ts-node, so a new production member is a compile error rather than a runtime gap.
    - The Full Intelligence and Integrated Brain v2 smokes, which compose the same adapters, use the same contract.
  - **Local verification (partial: this machine has no Redis, and getting one is a download):**
    - The type-check of the scripts project reports no error in any smoke file. Its 20 errors are the junctioned
      `@qandeel/runtime` types in `src`; CI builds that package.
    - Negative control: removing `listSessionContextReadingIds` and `readiness` gives four compile errors (TS2420 / TS2345),
      which the old casts hid.
    - A real-PostgreSQL probe ran the smoke's FIXTURE and FINALIZE on a fresh chain, then the corrected adapters through the
      production authority, and passed:
      - readiness answers NOT_ESTABLISHED before the FINAL layer and ESTABLISHED after it, acquiring nothing;
      - another person's turn is refused, 22023;
      - the session-context ids equal the database's own answer;
      - the v2 re-evaluation answers an integer;
      - a member outside the A2 path refuses by name.
    - The Full Intelligence adapter test: 6 / 6. The 11 static contract files that read these scripts: 78 / 78.
    - The complete A2, Full Intelligence and Integrated Brain v2 smokes need Redis and run in API CI. They are NOT RUN here,
      so they are not PASS.
  - **Steps skipped by this failure in job `145803624884`:**
    - the Full Intelligence transport adapters (run locally, 6 / 6);
    - the Full Intelligence E2E smoke and Integrated Brain v2 (both compose the corrected adapters; Redis, CI only);
    - the PROD-SEC-02 / PROD-OPS-01 / SEC-MATCH-00 / PROD-RETRY-01 live-PostgREST proof (no adapter involved; CI only).
- **World Gate run `47561491682` on `4ce17a7b`:** SUCCESS in all four jobs (the impact plan; iPhone 17 en, 82 min; iPhone SE (3rd generation) / iPhone 16e en, 56 min; iPhone 17 ar, 92 min). The en iPhone 17 failure seen on `baf55fd8` (the 150 s `p-launch` harness bound under host starvation, §18.15) did not repeat, so no harness proposal is made. No harness, concurrency or criteria change was made. `QAN-BL-CI-04` keeps owning the 150 s outer bound against launch.yaml's 180 s inner allowance.

## 19. Final consolidated completion (the Product Owner's TASK 6 FINAL CONSOLIDATED COMPLETION DIRECTIVE + Maximum Safe Parallelism, 2026-12-05/06; local)

**`QAN-BL-INTEL-13` — CRITICAL — ACTIVE TASK 6 CLOSURE BLOCKER — OWNED BY CROSS-TOPIC-KNOWLEDGE-LINKS-01. It is not closed
here, and `INTEL-SEMANTIC-REVIEW-01` (`QAN-BL-INTEL-07`) is not touched.** The directive asked for every open Group of
§18.11.7 / §18.11.8 to be completed in parallel where it was safe, with one coordinator as the only integration authority.
The integrated work is the local branch `t6/docs` on top of `7d6b2f56` (head `cad79f92` before this section; streams M, C, A
and B); stream D is a CANDIDATE that is not integrated (§19.5). Nothing after the remote head `4ce17a7b` is pushed; not
merged; not closed. The rules are the controlled amendment's C-16, C-17 and C-18 and its candidate section for D (they bind
only on merge; the candidate binds only on the Product Owner's approval at merge).

**Labels.** MODELLED: the seeded deterministic measurement and Jest with FAKE providers and a fake clock. LOCAL REAL: the
disposable PostgreSQL 17.10 cluster on `127.0.0.1:55561`, synthetic data, a fresh chain without `0216` (pgvector is not
installed locally). REAL PROVIDER: a guard-settled paid call on synthetic data. DEVICE: the Product Owner's HONOR phone.
CI: GitHub Actions on a pushed head — **none in this section.** This section is part of the consolidated push, so it cannot
record that push's runs; their identifiers and results are in pull request #427 and the coordinator's final report, and the
next change to this record carries them.

### 19.1 The parallel execution map

| Stream | Scope | Worktree / branch | Owns (files, migrations) | Reviewed by | On `t6/docs` |
|---|---|---|---|---|---|
| M | C3: personal memory end to end across conversations | `E:/t6m`, `t6/m-1796505672` | `scripts/ctkl-01/memory/**`; no migration, no production source | V | `da58c7ca` – `d1cb6205` |
| C | Group C: adaptive meaning supply | `E:/t6c`, `t6c/adaptive-meaning-supply` | `0227`; the reasoning-context read, the embedder gate, the usefulness stage | V | `2531d534` – `1e2257cb` |
| A | Group A: C-16 crash recovery | `E:/t6a` | `0224`; the dispatcher, the ledger repository, the provider budget, the fenced Memory writer | W | `26150af8` – `ca76cccf` |
| B | Group B: B1 – B7 | `E:/t6b` | `0225`, `0226`; the call-analysis worker and its host, the consumer, the measurement | X | `11cb5a54` – `cad79f92`; round 3 `ec23c89b` – `ed4e723c` |
| D | the memory defects D-1 / D-2 found by M | `E:/t6d`, `t6/d-memory-defects`, then `t6/d-round3` | `0228` (CANDIDATE) | Y | `cc785bbb` – `093d3e41`; round 3 `03c3d40a` – `e5645d3c` |
| R | regression baseline and audits | `E:/t6r` (read-only) | `t6/regress.sh`; no repository file | — | none |
| V, W, X | independent reviews of C + M, A, B | read-only on every worktree | none | — | none |
| HONOR | CP-2 session 2 | `E:/ctklhonor` at `d1cb6205` (detached, clean) | none in the repository | — | none |
| G | the governance documents (this section) | `E:/t6g`, `t6/docs` | the record, the amendment, the backlog, the two locators | — | this change |

- **Isolation.** Every stream worked and committed only in its own worktree; `node_modules` are junctions shared by every
  worktree and nothing wrote into them. Every disposable database carried its stream's prefix (`t6a_` … `t6x_`). No stream
  except G edited the shared documents; each handed in proposed text.
- **Numbering (central, contiguous).** `0224` A; `0225` B (the PARKED unpaid backoff, first numbered `0226`); `0226` B (the
  claim fence, heartbeat and head of order, first numbered `0229`); `0227` C; `0228` D (candidate).
- **Paid calls.** No stream made one. The coordinator ran the one paid stage (§19.8) under `openai-guard`.
- **Review loop.** Every review finding was either fixed by the owning stream in a further round (A: round 2; C and M: one
  round; B: rounds 2 and 3) or carried below as a stated residual, a Product Owner question or a backlog item (§19.13).

### 19.2 Group A — C-16: a genuinely interrupted post-response effect is recovered once, fenced, never blindly (`0224`)

The answer to §18.11.8 Q2 (`INDETERMINATE_EFFECT` on instance death). Rule: the amendment's C-16.

- **What changed.** An execution whose delivery died, stalled past the reclaim window or lost a round trip after a durable
  claim was quarantined whole (`INDETERMINATE_EFFECT`), losing every later effect of the turn (about 2 turns per fault,
  MODELLED, §18.11.7). Now the current owner re-claims that one effect once:
  - **only a genuine interruption recovers** (review W F1): the process died or stalled, the provider's typed `TIMEOUT` /
    `UNAVAILABLE`, AI-COST accounting unavailable before any request, a lost Data API round trip (`PostResponseDatabaseError`
    `UNAVAILABLE`). A typed `INVALID_STRUCTURED_OUTPUT` or `PROVIDER_ERROR`, any database refusal, a malformed answer or an
    untyped error quarantines at once at the effect's own stage with no second request;
  - **the fence** (review W F2): the epoch is `0022`'s own `attempt_count`; the application acquires through
    `acquire_post_response_intelligence_execution_v2`, which marks the execution fenced, and every command runs as a thin
    `v2` wrapper (capture `v5`) that proceeds only while the execution is `RUNNING` and the caller's attempt is current. On a
    fenced execution the unchanged `v1` surface refuses `55000`; a stale delivery gets `false` / `NO_OP` / `OWNER_FENCED`;
  - **the bound:** one re-claim per effect, so at most two requests per effect per execution; the recovery spends QIR-005's
    recovery slot and writes an ordinary AI-COST attempt row; a second interruption ends `QUARANTINED / INDETERMINATE_EFFECT`
    at `<EFFECT>_RECOVERY_EXHAUSTED`;
  - **`MEMORY_WRITE` is never replayed blindly:** with no `0152` attribution the writer re-runs and re-checks the person's
    state; with one, the effect completes from the canonical standing (`personal_evidence_standing_v1`; review W F6 — no
    second standing engine): only `CURRENT` gives fresh Evidence;
  - **exhaustion is observable and recoverable** (review W F3): a content-free counter (`POST_RESPONSE_EFFECT_RECOVERY`,
    `reclaimed` / `exhausted`) beside the durable stage, and an audited, idempotent, bounded operator re-drive
    (`redrive_post_response_recovery_v1`, `service_role`, at most two per execution). **There is no automatic re-drive.**
- **Stated limits (not hidden).** The owner token is a transaction-local setting: the guards stop honest stale code, not a
  hostile `service_role` session on a direct SQL connection (W F7). The epoch saturates at `0022`'s fifth attempt, where an
  interrupted effect keeps the `EFFECT_RECOVERY` quarantine (W F8). Three idempotent writers stay unfenced on purpose: the
  `0220` withdrawn-evidence maintenance, the `0072` universe build and the QIR-006 Information Gap sync, whose `v1` entry
  point is kept (W F9). The `v1` grants are kept for the pinned verifiers and for a rolling deploy: an old-code instance
  that joins a fenced execution is shut out of every write and burns one delivery attempt (`QAN-BL-INTEL-16`).
- **Evidence.**

  | Evidence | Label | Result |
  |---|---|---|
  | `verify-migration-0224` F0 – F6 (catalogue; fence; the review's stale `v1` finish / claim / completion refused; unfenced semantics; rolling deploy; bounded re-claim; `MEMORY_WRITE` dispositions against the canonical standing; erasure; re-drive) with N1 – N7 and the N3 blind-replay hazard | LOCAL REAL | 39 / 39 (re-run by reviewer W on its own chain: 39 / 39) |
  | AEA integrity S1 – S8, N1 – N4, Z, S9a – S9e (cross-instance recovery; a Memory corrected / forgotten between interruption and recovery; `SUPERSEDED_BY_LATER_COMMAND`; exhausted terminal; per-effect bound), N5 – N7 | LOCAL REAL | 24 / 24 |
  | `verify-0022`, `0152` (its W-1 writer census re-anchored, declared), `0220`, `0221`, `0222`, `0223` | LOCAL REAL | verified |
  | Dispatcher spec (15 deterministic failures with the providers' real typed throws, one request each) | MODELLED | 252 / 252 |
  | Jest: post-response, memory, personal-understanding, background-intelligence, observability (type-checking on) | MODELLED | 49 suites, 1,468 / 1,468 |
  | Consecutive-turns proof: 1 instance with a 5 s timeout, 2 completed and 4 exhausted; 2 instances with a 90 s text or live stall, or killed at 40 s, 6 / 6; at most 2 calls per stage | MODELLED | 10 / 10 |
  | In-place negative controls NC-J1 (bound removed), NC-J2 (blind replay: 11 tests fail), NC-P1 (recovery removed: the stall and the kill lose turns), NC-F1 (every failure recovers: 15 tests fail), restored md5-identical | MODELLED | each fails under its weakening |
  | Root contracts re-anchored (declared): QIR-005 provider budget, QIR-006, historical projection, `mem-ar-01`, `intel-tm-01`, HIM bridge, Full Intelligence, A2 smoke | LOCAL REAL (static source contracts) | 5 / 5, 5 / 5, 9 / 9, 40 / 40, 25 / 25, 4 / 4, 18 / 18, 11 / 11 |

- **Product Owner decisions (§19.12):** PO-A0 – PO-A5.

### 19.3 Group B — the Analysis Execution Architecture completed (B1 – B7; `0225`, `0226`)

- **B1, where the time goes (MODELLED; 0 ms unexplained per turn).** Live lag is 62 – 89 % the person's own predecessor
  chain (required causality); provider latency is the largest cause (the serial chain runs at ρ ≈ 0.93); software waiting
  is 2 – 4 %, almost all readiness detection. **Frontier wake shipped for worker-owned items:** the call-analysis worker
  host publishes the person's id on the lane-done channel when an item settles `COMPLETE` / `ABANDONED_INTEGRITY` (best
  effort; the backoff stays the fallback): live detection 1.2 → 0.4 s. The written request path does not announce (a
  deferred optimization, §19.11).
- **B2, fairness.** The per-person share of the hold applies only when the hold is full: at 8 people / 2 instances,
  releases to the 30 s reclaim 1,879 → 0 and interference GROWING → none (MODELLED). A sweep derives the values (a hold
  ≥ 32 sends nothing back below capacity, 64 keeps a 2× margin; share × the shortest execution ≥ the 30 s reclaim gives
  ≥ 4). §18.11.8 Q7 is resolved.
- **B3 / D-3, CORRECTED by `0226` (coordinator ruling: a correction, not a Product Owner question).** Round 1 found that a
  worker whose claim had lapsed and moved could still commit once, and that the claim had no heartbeat. `0226` wraps `0222`'s
  `v2` coordinators (never edits them): `server_commit_call_analysis_half_v1` and `server_commit_finalized_exchange_v1` take
  the Session clock row first, then refuse `CALL_ANALYSIS_NOT_HOLDER` unless the caller holds the live claim (or the item is
  settled), then call `v2` in the same transaction; `server_renew_call_analysis_claim_v1` renews a live claim only (never a
  lapsed one); the worker beats every 30 s, bounded at 600 s, and stops on `LOST`. Two connections (LOCAL REAL): during the
  provider call the worker's connection is idle with 0 locks; every independent writer answered in 7 – 387 ms; the stale
  worker's commit after a transfer is `CALL_ANALYSIS_NOT_HOLDER` with 0 batches (round 1: `COMMITTED`); with the heartbeat
  a second worker answers `WAITING`, and without it (the control arm) the claim moves and the first commit is refused.
  `verify-migration-0226` 8 / 8 with N1 – N3; Jest controls: token pass removed 9 fail, heartbeat removed 2 fail.
- **Follow-up 4, an out-of-order written-exchange commit was REACHABLE.** The request's deferral releases its lock before
  the provider calls, and the S3 sweep of an ended call could queue an earlier item first; `v2` had no head check. `0226`
  refuses `EXCHANGE_OUT_OF_ORDER` (nothing written); the request joins the durable order and answers `PENDING`; a replay is
  never refused (`verify-0226` H1 / N3).
- **B4, `PARKED` (§18.11.8 Q4), `0225`.** An unpaid parked item (`PROVIDER_UNREACHABLE`, `DEFERRED`, `TRANSPORT`) keeps the
  bounded retries' doubling, capped at the 300 s parked delay, where `0221` parked it a fixed 300 s. Over the eight live
  20-minute baselines (MODELLED): T4 fails 7 / 8 under `0221` as shipped (lag p50 up to 2,014 s), 4 / 8 under `0225` (the
  same count as the ideal resume-at-recovery). The consumer counts each readiness wait when it starts
  (`wait_started_<reason>`) and the worker host counts every settlement by the state it left (`CALL_ANALYSIS settle
  parked` among them) and every stopped heartbeat, content-free. No ceiling is added. `verify-migration-0225` 7 / 7 with its
  negative control (LOCAL REAL).
- **B5, 200 vs 503 (§18.11.8 Q5).** Every completed typed pair states `semanticEstablishment` `COMPLETED` or `PENDING`. It is
  a success (201, Nest's default for this POST, unchanged) only when the analysis is durably owned; otherwise 503. The phone
  reads it, shows the reply, re-sends nothing and reports `analysisPending` to the catch-up; the idempotent replay answers
  `PENDING` again with zero provider calls. The Product Owner's "200" is read as "success" (PO-B3).
- **B6, M2.** Not required for stability (MODELLED: LIVE-60 stale p95 13 with or without it); recommended DEFERRED as an
  owned optional optimization (`QAN-BL-INTEL-15`). QIR-005 §5.2 stays binding.
- **B7, measurement report v2** (`E:/QANDEEL_REPORTS/CTKL-01/AEA_MEASUREMENT_v2.md`, outside the repository; it supersedes
  v1 for every figure it restates). v1's live figures were optimistic: v1 resumed a parked item exactly at provider recovery,
  which no policy achieves. Long runs, MODELLED, with the shipped wake:

  | Run | Lag p50 / p95 s | Stale p50 / p95 | Targets failing |
  |---|---|---|---|
  | TEXT 30 / 60 / 90 | 24.0 / 37.5; 25.6 / 58.7; 25.7 / 47.0 | 1 / 2; 1 / 3; 1 / 3 | none (TEXT 60 met T7 only with the wake: 60.3 → 58.7 s) |
  | LIVE 30 / 90 | 56.3 / 102.5; 60.8 / 114.3 | 5 / 8; 5 / 10 | none |
  | LIVE 60 | 78.9 / 147.2 | 7 / 13 | **T7** (stale p95 13 > 12; lag p95 147 > 135) |
  | 4 people / 2 instances, 8 / 3, at 30 / 60 / 90 min | lag p50 33.9 – 74.1 | p95 15 – 18 | the ramp levels off by 60 – 90 min; integrity holds |

  Capacity (MODELLED): fair while offered load per slot is at most about 0.67; 16 people / 3 instances at 0.9 is inflated
  for text and live; K = 8 (0.45) is fair; above 1 the backlog grows by definition (`QAN-BL-PROD-13`). The reply path is
  unchanged (text reply p95 3.9 s; live time to first audio p95 2.4 s).
- **Review X (`REVIEW_B`) and round 3 (`ec23c89b` – `ed4e723c` on the integrated head; LOCAL REAL and MODELLED).** Each finding with its state after round 3:

  | Finding | Severity | State |
  |---|---|---|
  | The iOS Targeted Gate proof server's `SEMANTIC_RPC` does not name `0226`'s two wrappers: every real-worker commit there would fail `22P02` and ITG-05 would fail (encoding LOCAL REAL; the ITG outcome PLAUSIBLE); `s8b-05-cp3-live-analysis-proof.ts` `STAGE_OF_RPC` likewise | BLOCKER | FIXED: the device proof server encodes both wrappers' jsonb as it did `v2`'s; the CP3 proof keys its commit stage on the wrappers and its measuring wrapper passes the claim token. Encoding through the server's own transport PASS, negative control on `cad79f92` `22P02`; the CP3 proof 113 checks PASS (its "136 open items" in the integrated regression was this proof defect: every fenced half refused `NOT_HOLDER`; reverting the one line reproduces it). ITG on CI: pending |
  | B5 states `PENDING` for an exchange that is already `COMPLETE` (or `ABANDONED`): `0221`'s `ALREADY_QUEUED` is answered for any queue row of the turn | MAJOR | FIXED: `0226` `server_read_text_exchange_analysis_state_v1`; `COMPLETE` replays from storage with no provider call (`COMPLETED`), `ABANDONED_INTEGRITY` answers `ABANDONED` (mobile decodes it as final), only a genuinely pending item answers `PENDING`; an unreplayable `COMPLETE` is a retryable 503. Repro test, negative control 4 fail |
  | T7 at LIVE-60 is not met and the measurement's guard became a pin (`A_PINNED_FAILING`, target values unchanged); the cause is the missing recovery signal: a parked unpaid item waits its backoff after the provider is reachable again; each unpaid probe is charged to `0191`'s 2,000-a-day budget | MAJOR | PARTLY FIXED: every target is asserted again (LIVE-60 T7, stale p95 13 > 12 and lag p95 147.2 s > 135, is a named OPEN DEFECT test, target unchanged); `0225` `server_wake_recovered_call_analysis_v1` wakes a parked unpaid item once in its life after a provider commit (at most one signal per scan interval). MODELLED 8 people / 3 instances: lag p95 229 → 166 s, T4 and T6 now pass; a single person has no other session to signal, so LIVE-60 is unchanged. The quota statement corrected: no new quota; unpaid probes are charged to `0191`'s 2,000-a-day budget (a probe cannot be proven unpaid at settlement). The residual is `QAN-BL-INTEL-14` and PO-B1 |
  | The heartbeat can deadlock with the holder's own settlement (renew: lease → item; settle: item → lease; `40P01` reproduced) | MINOR | FIXED: the worker stops (and awaits) the heartbeat before settling; `0225`'s settle locks the lease before the item. Lock-order probe with `0224` present: no deadlock; the negative control (round-2 settle) `40P01` |
  | `EXCHANGE_OUT_OF_ORDER` recovery appends at the end: a later deferred turn can precede the refused one; the paid in-request work is discarded and the refusal is recorded `FAILED / TRANSPORT` | MINOR | FIXED: `0226`'s head orders call-less items by their user turn (`verify-0226` H2, negative control N4); the `FAILED / TRANSPORT` recording was already guarded on `cad79f92`, now proven (negative control 2 fail) |
  | The fence is advisory for a `service_role` caller: `0222`'s `v2` keeps its grant (old pods during a rolling deploy, fixtures) | MINOR | NOT CHANGED (`verify-0222` pins `v2` byte for byte and fixtures seed through it): revoke `service_role` on both `v2` coordinators once every seeder uses the wrappers, deployed migrate-then-drain; `QAN-BL-INTEL-16` |
  | `maxClaimHoldMs` 600 s is an unmeasured constant; past it `NOT_HOLDER` → `RELEASE` refunds an attempt although the provider was paid | MINOR | FIXED: the bound is derived from the configured timeouts (6,164 s with the defaults; it bounds a stuck holder); a `NOT_HOLDER` after a provider attempt is counted (`PROVIDER_TIMEOUT`, `CALL_ANALYSIS_CLAIM_LOST` recorded), never refunded |
  | The report v2 said the wake "moves inflation between text and live" at 16 people / 3 instances; both classes got worse at ρ = 0.9 (capacity, not correctness) | MINOR | CORRECTED in `AEA_MEASUREMENT_v2` §R3: both classes inflate at 0.9 a slot (a capacity limit); sizing rule K × instances ≥ offered load / 0.67; `QAN-BL-PROD-13` |
  | Mobile: `analysisPending` reaches `onReplyCommitted`, but the only production consumer ignores it; a beat racing the commit reports a false `lost` | NIT | DOCUMENTED: no pending-knowledge UI contract exists, so ignoring `analysisPending` is the contract (T-12P §2.7), stated at `integration-runtime.ts`; a beat racing the half commit can still count one telemetry `lost` (telemetry only) |

### 19.4 Group C — adaptive meaning supply (`0227`, `get_my_reading_context_v5`; the operator gate kept)

The answer to §18.11.8 Q6 (`k = 1` provisional), as the C-11.2 delta (the amendment's C-18). The directive forbids a
universal fixed `k`.

- **The rule.** Breadth: the meaning door considers the person's nearest current Readings up to the door bound shared by
  every door (64). Supply: it offers on its own only those whose margin over the person's own similarity distribution for
  the turn, `(s − mean) / population sd`, reaches `sqrt(2 ln n)`; when none does, the single nearest. A considered Reading
  that is not offered reaches the reply only when another door brings it (it then corroborates the rank fusion); only offered
  Readings seed Option R; the API refuses a meaning-only, not-offered row. "No spread" is decided exactly (`max = min`,
  review C-4). The door's saturation is reported (`meaning_scored`, review C-5). `v4` is revoked in the same migration, the
  pattern of `0214` / `0215` / `0218` / `0219` (review C-9: an API process still on `v4` fails closed with `42501`).
- **The statistic, stated exactly (review C-1).** `sqrt(2 ln n)` is the universal threshold (the asymptotic upper envelope
  of the maximum of n Gaussian background draws, not its expected maximum: about 2.7 at n = 170 against the bar 3.205). It
  is a heuristic: similarities are not Gaussian and the background contains the relevant Readings (masking). It was chosen
  because at the corpus's n = 170 it coincides with the TRAIN-fitted Z(3.25); its scaling with n is not validated.
- **The operator gate is kept (review C-3; PO-C4).** `READING_MEANING_DOOR=open|closed`, unset = closed. Closed: no turn is
  embedded and retrieval is exactly the lexical path (`UNCALIBRATED`), as `0218` was with `READING_MEANING_DOOR_LIMIT`
  unset. Open: one accounted embedding per worded turn, no `k`. `READING_MEANING_DOOR_LIMIT` and
  `READING_MEANING_MIN_SIMILARITY` stop the API at any value. In-place control: the gate check disabled, the CLOSED spec
  fails.
- **Held-out honesty (review C-2; REAL PROVIDER vectors, offline).**

  | Split (gold turns) | `k = 1` recall | `k = 8` | adaptive | adaptive offered / turn |
  |---|---|---|---|---|
  | HELD-OUT (35) | 0.690 | 0.795 | 0.714 | 1.34 (unrelated turns 1.33 against 1.00) |
  | TRAIN (83, in-sample) | 0.584 | 0.763 | 0.633 | — |
  | ALL (118) | 0.616 | 0.773 | 0.657 | unrelated turns 1.22 |

  The held-out gain (+0.024) is within noise; in practice the rule behaves like `k ≈ 1.2`. Recall is equal to `k = 1` on
  PARAPHRASE, IMPLICIT and HISTORICAL, greater on NEGATION, CORRECTION, LEXICAL_DISTRACTOR, PEOPLE and CROSS_TOPIC, never
  lower. The multi-gold, no-lexical-overlap depth that `k = 8 / 16` reach (0.60 / 0.70) is not obtained by similarity
  (adaptive 0.37): an open design question (PO-C2, `QAN-BL-INTEL-20`). No superseded Reading was visible in any mode.
- **Latency (LOCAL REAL, review C-7).** `v4` and `v5` interleaved, 7 rounds after a warm-up, at 1,100 and 5,000 Readings:
  the spreads overlap and the order flips between runs. No measurable difference; no "faster" claim.
- **Negative-margin corroboration (review C-8; MODELLED through the real service and assembly; never sent).** At n = 170 it
  changes nothing (0 of 625 corroborating rows had a margin ≤ 0); it can matter only for people with n ≤ about 128, where
  it reorders, never adds. Small-n people were not measured (PO-C5).
- **Paid usefulness (REAL PROVIDER; §19.8).** 36 Luna requests (17 `k = 1`, 19 adaptive) over the 19 turns whose supply
  differs, 0 embeddings, USD 0.017601; a blind rubric written before any reply was read (G gold, R relevant, F false
  association, U ungrounded), one rater, one run:

  | Mode | G | R | F | U |
  |---|---|---|---|---|
  | `k = 1` | 3 | 0 | 0 | 16 |
  | adaptive (`0227`) | 1 | 0 | 0 | 18 |

  **Verdict: no measurable change in usefulness to Luna on these turns.** No harm through false association (F = 0 in both;
  none of the 20 extra offered Readings and none of the 3 extra hard negatives was used); no benefit (the 5 extra gold
  Readings made visible were never used); a weak dilution signal (in 2 turns the `k = 1` reply rested on gold and the
  adaptive one was generic; exact sign test p = 0.50). The use proxy does not detect false associations (its 11 "non-gold
  uses" were coincidental function-word matches). Offline, the extras beyond the nearest have a precision of about 0.35
  against 0.746 for the nearest alone. Caveats: 19 chosen turns, one run, one rater blind to mode but not to gold, two `k =
  1` replies reused from §18.3b, a synthetic persona.
- **Gate kept, rule kept as integrated; the choice is the Product Owner's (PO-C6):** keep `0227` (no universal fixed `k`);
  a stricter variant measured first by a free offline re-run over the stored vectors (`QAN-BL-INTEL-20`); or revert to the
  nearest alone (the rejected fixed `k = 1`). No rule was changed on this evidence.
- **Verification.** `verify-migration-0227` 16 / 16 (V0 – V10, N1 – N4; LOCAL REAL; reviewer V re-ran 14 / 14 before the
  review round); `0214` 8 / 8, `0215` 8 / 8, `0218` 8 / 8 (re-anchored), `0219` 7 / 7; the database equals the JS oracle on
  140 / 140 queries; Jest 56 suites, 1,170 / 1,170 (MODELLED). The usefulness stage refuses a re-send and an unverified
  request file (review C-6; SIMULATED proof: no hash, a wrong hash and a re-run each send 0). `0216`'s pgvector parts and
  V10 on pgvector are NOT RUN locally (CI).

### 19.5 C3 — personal memory end to end across conversations (M), the D-1 / D-2 candidate (D) and O-4

**The proof (M; LOCAL REAL with fake models).** `scripts/ctkl-01/memory/ctkl-memory-e2e.ts` composes the production
orchestrator, MEMORY_WRITE, the personal capture (`0223`), `MemoryRetrieverService`, the bounded foreground gatherer and the
QIR-004 assembler over a fresh chain through a PostgREST emulation in which RLS applies to user tokens. Three synthetic
people (Egyptian Arabic, MSA, English) hold two conversations each, then probe turns in new conversations and in a new
process. What is asserted is what reaches Luna's assembled request.

| # | Case | Run | Restart (new process) |
|---|---|---|---|
| 1 | A stated fact is served as CORE (residence after correction, the sister as SOMEONE_ELSE with her label, an MSA work fact) | PASS 3 / 3 | PASS 3 / 3 |
| 2 | Work served | PASS | PASS |
| 3 | A goal served as CORE | PASS | PASS |
| 4 | The remaining preference served after another was forgotten | PASS | PASS |
| 5 | A person reference resolves («أختي» → منى; "my brother" → Omar) | PASS 2 / 2 | PASS 2 / 2 |
| 6 | A correction: the corrected value is current and the old value is never served as current | 8 / 10: **D-1** (the old city stays in CORE through the compound copy) and **D-2** (the corrected name keeps the old person label) | 5 / 6: **D-2** |
| 7 | An ended fact is never CORE / CURRENT, and is HISTORICAL when recalled | PASS 5 / 5 | PASS 5 / 5 |
| 8 | A forget: the forgotten words are never supplied | 4 / 5: **D-1** (one confirmed forget + «1» leaves the compound copy served until repeated) | PASS 2 / 2 |
| 9 | An unrelated turn: nothing injected, nothing RECALLED | PASS 2 / 2 | PASS 2 / 2 |
| 10 | Isolation: no foreign Memory, Reading or person name anywhere in the request; every Reading served is the person's own; SQL-level RLS with positive controls (review M-3, M-4) | PASS 45 / 45 | PASS 37 / 37 |
| 11 | A new process and a new conversation serve the same memory section, with no earlier transcript | — | PASS 18 / 18 |

Totals: run 151 / 154, restart 156 / 157; every failure is D-1 or D-2; 0 unexpected; the emulator recorded 0 refusals and 0
errors (asserted since review M-2). Jest (memory, personal-understanding, intelligence-runtime) 888 / 888 (MODELLED).

- **D-1, a compound Memory.** The deterministic Memory Write Evaluator stores a clause-joined compound («أنا ساكن في
  المنصورة وأختي اسمها منى.») beside the capture's atomic facts; a confirmed correct / forget acts on the atomic copy and
  the compound keeps serving the old value. This is the S8A-03 CP2 residual recorded there as "a finding only", now shown
  to reach Luna.
- **D-2, a stale person label.** A capture CORRECT copies the old `memory_person_labels` row (the S8A-03 CP2 contract: "keeps
  its owner and person label"), so Luna reads the label «ليلى (ابنتي)» beside the corrected «…لينا».
- **The CANDIDATE fix (D; `0228`, capture `v6`; binds only if the Product Owner approves it at merge; PO-D1 – PO-D9).**
  - D found the reviewer's first remedy (retire the compound at capture) **unsafe**: the compound is MEMORY_WRITE's fresh
    Evidence for the turn and the capture runs before Association, so retiring it makes it `CORRECTED` and canonically
    ineligible (proof D1-F, LOCAL REAL: retire-at-capture `['CORRECTED', false]`, `0228` `['CURRENT', true]`).
  - D-1 "coverage + follow" (after review Y and D's round 3): capture `v6` records a verbatim coverage of the compound by
    this execution's new atomic facts and the earlier Memories the capture restated or confirmed (its durable
    `updatedMemoryIds`): an in-order tiling by at least two distinct whole-word parts of at least two words each, «و» joining
    only at a part boundary, a negated part only at the end. A status trigger on `memories` settles the compound in the same
    transaction when a covering fact is forgotten (from `ACTIVE` or `DISABLED`), disabled or corrected, for every writer;
    a `DISABLED` compound is forgotten with its fact; dispositions are keyed by (compound, disposition); nothing moves while
    an `ACTIVE` same-key copy still holds the fact. A correction of the compound and of its covering fact in one capture
    gives one result in either order (the compound's own correction is subsumed and the disposition row names the cause).
  - D-2: the correction carries its verified `personName` / `personRelation` (the same grounding as a new item; on voice the
    `0186` E11 rule drops only the label, never the correction). A name the new words do not affirm and the old words held,
    or that the message only negates («لينا مش ليلى»), is never the label, given or copied.
  - `0228` only CREATEs (it replaces no function and touches no `0224` object): six internal functions (no role), two
    append-only tables with their indexes and immutability triggers, the `memories_settle_covered_compound` trigger and
    `complete_post_response_personal_capture_v6` (`service_role`); the `v4` / `v5` bodies are md5-pinned.
  - Evidence (LOCAL REAL; D's round 3 on the integrated head, fresh chain bootstrap + `0001` – `0228` less `0216`):
    `verify-migration-0228` 29 / 29 with embedded negative controls N1 – N9 (scenarios D1-I / J / K, D2-F / G for the
    review's findings), and two in-place reverts of `0228` failing exactly the expected scenarios (restored, md5
    `82df1c9a` before and after); `verify-migration-0224` 42 / 42; `verify-migration-0223` 9 / 9; the AEA integrity
    verifier; `test:intel-tm-01-personal-evidence-truth-maintenance-contract` 25 / 25; Jest with type-checking (personal
    understanding, post-response intelligence, memory) 41 / 41 suites, 1 308 / 1 308 tests; M's proof run 154 / 154,
    restart 157 / 157, degraded 64 / 66 (the two O-4 checks). The coordinator re-ran `verify-0224` three times, `0228`
    and the truth-maintenance contract on the integrated head `e5645d3c`: all passed.
  - **The `verify-0224` F6 failure first attributed to `0228` was a pre-existing flake**, not `0228`: a scenario runs in one
    transaction, so both turns shared `now()` and `0220`'s readiness order `(created_at, id)` fell to random ids (about one
    run in two, with or without `0228`). The fixture now makes the later turn strictly later (`03c3d40a`); the verifier's
    assertions are unchanged.
  - Its residuals if adopted: the clarification should prefer the atomic fact when the person picks the compound (PO-D3);
    `ENDED` is not propagated to a compound (PO-D4); a paraphrased clause gives no coverage, and an OTHER-person fact that
    repeats a known Memory is skipped by `v4` (not restated), so it is no part (PO-D5); one clause's change withdraws the
    whole compound Evidence, including support for its untouched clauses (PO-D7); no backfill of compounds written
    before `0228` (PO-D8); a foreground correction of an OTHER Memory still leaves no label (PO-D9); capture
    `v5` is retired in the adopting change (PO-D6); the evaluator's patterns (:203 / :216) were assessed and not changed
    (`«وادي»` begins with «و»; narrowing them loses coverage whenever capture does not run). Carried by `QAN-BL-INTEL-17`.
- **O-4, the degraded memory read (a contract gap, not an implementation defect; PO-M5).** When the knowledge read fails,
  `MemoryRetrieverService` serves S8A-03 CP2 §9.3's "byte-for-byte as before" CP2 selection (pinned by
  `personal-knowledge.projection.spec.ts`), which carries no standing, so an ended fact reaches Luna unlabelled — against
  §9.2's "recalled HISTORICAL". No code was changed (AGENTS.md §2). M's degraded step (LOCAL REAL): 64 / 66, the two O-4
  checks known. Forgotten and withdrawn items are never served in any mode (normal, restart, degraded). `QAN-BL-INTEL-18`.
- **O-2** (the Arabic light stem misses a lone «ل» proclitic, «لأختي») and **O-3** (the clarification copy is MSA for an
  Egyptian speaker): `QAN-BL-INTEL-19`. **O-1** (a foreground correction drops the slot) and reviewer V's PLAUSIBLE gap
  (only `0173` / `0186` / `0223` insert person labels, so a foreground correction of an OTHER Memory leaves its successor
  without a label) are carried by `QAN-BL-INTEL-17`.
- **The paid `memory` stage (REAL PROVIDER; 2026-12-06; the coordinator, under `openai-guard`).** Assembled on a fresh
  chain of the integrated head `4afb6d91` (bootstrap + `0001` – `0228` less `0216`; `get_my_reading_context_v5`): the run
  step 154 / 154, then `assemble-luna` 95 / 95 wrote the 6 exact requests; SIMULATED first (USD 0.003083), then paid: 6
  requests, USD 0.001906 guard-settled (§19.8). `check-luna`: 4 / 6 PASS (A-where, A-drink, B-daughter, C-music). The two
  others, stated rather than tuned away:
  - **C-work — a false positive of the check, not a leak.** The request carried the ended fact as `standing HISTORICAL`,
    tier `RECALLED` (as the contract requires), and Luna answered "the last information I have says you smoked about five
    cigarettes a day, but that's historical, so I don't know whether you still smoke"; the check's `mustNotMention`
    substring "you still smoke" matched inside that sentence.
  - **A-sister — an expression miss, not a memory defect.** The request carried «أختي اسمها منى» with the label «منى (أختي)»
    and no stale name; Luna's advice used another remembered preference (not crowded places) but did not name the sister,
    so `mustMentionAny` «منى» failed. No prompt was changed to pass it.
  - **The local timing note.** On the first chain, three of seven restart / assemble runs reported one human-intelligence
    foreground read (`read_him_brain_context_for_turn_v1` / `read_him_session_cross_context_foreground_v3`) failing soft:
    the orchestrator's 300 ms human-intelligence wait budget (unchanged by Task 6) elapsed on the local PostgREST
    emulator, the recording router replied at once, and the late read met `0061`'s "not in the foreground generating
    state" refusal. Every memory check passed in every run; `restart` passed 157 / 157 on a clean run. Repeating the step
    on one database then met PROD-SEC-02's turn admission limit (`PT429`), so the paid requests were assembled on a fresh
    chain.

### 19.6 HONOR CP-2 session 2 (DEVICE; 2026-12-06, 01:11 – 01:44)

Report: `E:/QANDEEL_REPORTS/CTKL-01/honor/session2/SESSION2_REPORT.txt` (outside the repository). The Product Owner's HONOR
ALI-NX1, Do Not Disturb on; FAKE providers, USD 0; synthetic fixture text only.

- **Build.** `E:/ctklhonor` detached at `d1cb6205`, clean before and after; its production code is `7d6b2f56`'s (M's commits
  add scripts only), so **this session is no device evidence of `0224` – `0228`**. APK `com.qandeel.mobile.ctklhonor`
  ("QANDEEL CTKL HONOR Proof"), arm64-v8a release, sha256 `1bac71fe990723ce795c4bfe4d9cca63e9a7a682573a73d84ab2a36c376c9f0b`.
  The proof root is Task 5's HONOR root (production `createIntegrationRuntime` + `RuntimePhaseSurface`) plus the LKM01 motion
  probe, with one addition: it forwards `GET /conversation/threads/:id/knowledge` to the proof server. The proof server
  (Task 5's, copied untracked and removed) ran over a fresh chain with three changes, all outside the repository: E-C through
  the REAL `ConversationService.topicKnowledge` and repository; two real-provider-only imports stubbed (FAKE never reaches
  them); its semantic-RPC allowlist widened from `commit_*_v1` to `v[12]` (before that, the first three halves parked
  `TRANSPORT` and recovered by the queue's own retry). Every tap through the focus guard; 0 refusals; no other app touched.

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | E-C on Task 5's CURRENT PEEK | PASS | «All my topics now» → «العمل والمدير» → PEEK: the E-B row, then the E-C list of 2 Readings; `GET …/knowledge` 200 right after E-B's read; `next_after` null, so «المزيد» was not exercised |
| 2 | `relatedReadingIds` | NOT RUN | no Reading of the fixture carries related ids; tapping a row opened no Reading view on this build (reported, not judged) |
| 3 | Temporal v2 and the map's knowledge re-read on a revision advance (`QAN-BL-INTEL-10`, the open head) | PASS | an in-session relation (the real `0210` writer): temporal v2 200 at +1.3 s, the open head's knowledge re-read at +1.5 s, then 304s and no further read; the map drew the tie |
| 4 | Never at a sealed position | PASS | at "Moment 2" a `PART_OF` revision: temporal v2 200 at +4.9 s and no projection or knowledge read for 16 s; «Follow live» re-read the projection at +1.1 s |
| 5 | `QAN-BL-INTEL-09`: a session-less Reading change disclosed to the open live session | PASS (disclosure) | `transition_hypothesis_v2` ACTIVE → WEAK outside a turn: temporal v2 at +1.0 s, the knowledge re-read at +1.1 s carrying WEAK; the E-C row's words did not change (the approved words have no WEAK wording) and the motion probe logged nothing for it |
| 6 | `QAN-BL-INTEL-10`: the Motion observer with the anchored ledger | PASS (observed) | RESOLVE for the live tie; the REVISE recorded at the sealed position fired only after «Follow live» (+34 s), never while sealed |
| 7 | `QAN-BL-VIS-05` | EVIDENCE, not a tombstone | 8 establishments over about 50 s: establishment → projection read 0.9 – 4.9 s, bounded by the 5 s temporal cadence, no 5 – 17 s gap; a short session, while the finding was "later in a long session" |
| 8 | The live call path | PASS (context) | started and ended by server command, 21 exchanges |

- **NOT RUN, with the reason (nothing of these is claimed):** Option R live, cross-session, refinement and historical (CP-2
  items 1 – 4): the FAKE association harness never proposes a relationship Reading, and writing one by SQL would fabricate
  it. Item 11, the live-call supply path: this proof server's reply composition stubs the hypothesis context and passes no
  repository to `LiveCallReplyService`. The AEA on a device (a typed turn deferred, then recovered): the proof's written-turn
  route is a stand-in, not the orchestrator. Replay at a sealed position: the Replay pool was not started.
- **Cleanup.** The proof app uninstalled, `adb reverse` removed, the server stopped, the harness files removed, `E:/ctklhonor`
  clean; the phone left on the launcher.

### 19.7 The regression baseline (R) and the integrated head

- **Baseline `7d6b2f56` (LOCAL REAL; workstream R, `t6/regress.sh`, the suite set read from the worktree's own
  `api-ci.yml`, `mobile-ci.yml` and `package.json`; 3,517 s; `@qandeel/runtime` types mapped to the worktree's own package):**
  root contracts 105 files, 2,816 / 0; API Jest 377 / 377 suites, 8,497 passed, 1 skipped; `test:database` 1,358 / 0; API /
  scripts / mobile type checks 0 / 0 / 0; mobile contracts 510 / 0; mobile Jest 364 / 364 suites, 4,517 passed, 3 skipped;
  mobile lint PASS; database verifiers in API CI order 264: 228 PASS, 4 FAIL, 4 TIMEOUT, 28 SKIP — every one environmental
  (Redis absent ×5, the ffmpeg 9.0.2 pin, `build:api` under the junction types) plus the `verify-0130` host-clock flake
  (`QAN-BL-CI-09`). **No real failure.**
- **The integrated head (LOCAL REAL; the same runner, `@qandeel/runtime` mapped, `SKIP_REDIS`, three Jest workers).**
  - **Pre-run on the first integration snapshot `6364f634`** (every stream, before rounds 3). Its non-environmental
    failures, each fixed and re-verified: `test:intel-tm-01` and `test:forward-safety-contract` (`0228`'s header named an
    L1 predicate: `85d7e6f4`); `verify-0183` / `0185` / `0186` (`0226` adds a `voice_private` function: `7297256c`);
    `prove:live-analysis-synthetic` "136 open items" (the proof's measuring wrapper dropped the claim token: `e1845f4a`).
    `verify-0134` / `0135` / `prove:qandeel-voice-listen` needed the built API in that worktree (environmental).
  - **CALL-ATTR-01 T-2** (a PostgREST-line proof the runner skips): 16 / 18 since F-5 (`ae7084a9`, bisected against
    `937a08b7` 18 / 18). The proof's fake provider answers every layer after segmentation "out of resources", which F-5
    correctly settles `FAILED_USAGE_REPORTED` with its usage kept; the proof still expected `SUCCEEDED`. Re-anchored on F-5
    (`297ecfae`): each family's exact settlement, usage, nothing pending, attempt 2 on recovery. 18 / 18.
  - **The full run on `20365664`** (every round integrated; 2,145 s): database verifiers 229 PASS, 33 SKIP, 2 FAIL (the
    ffmpeg 9.0.2 pin, as at the baseline); static 101 PASS, 9 FAIL; mobile 33 PASS, 1 FAIL; root, extra and proofs PASS. The
    static failures were one cause: B round 3's worker imported the segmentation, focus, Thread and continuity directories
    to derive its claim bound, which six architecture contracts (and the forward-safety mirror of them) allow only to
    `ConversationModule`; plus two of round 3's own additions the FINAL-chain cutover contract counts. Fixed in `685a952e`:
    `ConversationModule` reads the chain's configured timeouts and provides the bound (unchanged, 6,164 s with the
    defaults); two declared re-anchors (the 13th RPC call site is `0226`'s queued-exchange state read; a fourth diagnostics
    `FAILED` outcome is a claim lost after a paid attempt). The mobile failure was a 5 s timeout of
    `cosmos-personal-centring.test.ts` under load (COSMOS untouched; 20 / 20 alone). `build:api` under the junction types
    fails here as at the baseline.
  - **After `685a952e`** (not the whole runner again): the seven contracts and every root contract reading a changed file
    (22) pass; `test:forward-safety-contract` 35 / 35; mapped type checks API / scripts / mobile 0 / 0 / 0; API Jest
    type-checked 378 / 378 suites, 8,627 passed, 1 skipped; on fresh chains `0001` – `0228`: the CP3 live-analysis proof (114
    checks), CALL-ATTR-01 T-2 18 / 18, INTEL-04 22 / 22, and `verify-0183` / `0185` / `0186` / `0191` / `0194` – `0196` /
    `0207` / `0220` – `0228` and the AEA integrity verifier, each exit 0.
- **CI on the pushed head:** the runs of the consolidated push (pull request #427; not recorded in this section, which is
  part of that push).
- **Census re-anchors carried by the integration (declared, not weakened):** `verify-migration-0194`, `0195`, `0196` and
  `0207` (their migration-order windows; `0207`'s window `slice(-18)` → `slice(-23)`) and
  `tests/s8b-05-live-call-contract` (`slice(-37)` → `slice(-40)`) name `0224` – `0228` (`6364f634`, each verifier re-run on a
  fresh chain); `verify-0152` W-1 names capture `v6`; the `voice_private` function census of `verify-migration-0183` /
  `0185` / `0186`, which counts that schema's functions, names `0226`'s `call_analysis_commit_fence_v1` (`7297256c`; 107 functions; each re-run).
  `0226`'s post-guard census needs a re-anchor only if a later migration adds a caller of an analysis-context writer.
- **R's audits.** Adapter drift in the root operator harnesses, which no CI step type-checks (`scripts/ci-01/intelligence-reality.ts`
  composes the orchestrator with 21 of its 22 arguments; `scripts/s8a-03/cp3-memory-acceptance.ts` lacks two capture reads),
  and a latent drift list in `apps/api/scripts` and `database/`: `QAN-BL-CI-08`. The verifier pins that break on any new
  migration are the census windows above. A hazard: interrupted `forward-safety-contract` mirrors in `%TEMP%` hold
  junctions to the shared `node_modules` (about 68 old mirrors left untouched): `QAN-BL-CI-10`.

### 19.8 The paid ledger

| Stage | Requests | USD (guard-settled) | Cumulative of the USD 1.00 cap |
|---|---|---|---|
| Earlier stages (§17.8, §18.3, §18.3b, §18.4) and the `0223` real-Luna check (§18.13) | — | — | 0.129274 (plus Vertex 0.003275) |
| Task 6 `usefulness` (§19.4; REAL PROVIDER) | 36 Luna, 0 embeddings | 0.017601 (SIMULATED 0.022779; stage stop 0.06) | **0.146875** (plus Vertex 0.003275) |
| Task 6 `memory` (§19.5; REAL PROVIDER, 2026-12-06 on head `4afb6d91`) | 6 Luna | 0.001906 (SIMULATED 0.003083; hard bound 0.088; ceiling 0.15) | **0.148781** (plus Vertex 0.003275) |

The cap is not reset. Remaining under it: USD 0.851219 of OpenAI spend (0.847944 with Vertex counted). No stream made a
paid call; no key was read by any stream.

### 19.9 The acceptance criteria (§18.11.7), updated

"This architecture correction is not complete merely because throughput improves." The twelve criteria, verbatim, with
their state after Task 6's consolidated completion. MET means met by the evidence named, with its label; CI is pending for
every row (the consolidated push's runs are reported in pull request #427).

| # | Criterion (verbatim) | State | Evidence | Label |
|---|---|---|---|---|
| 1 | The original long-session lease contention is resolved. | MET | Post-response takes no session lease (`0220` / `0222`); the 30-min call completes 151 / 151; the worker's connection holds 0 locks during the provider call and no independent writer waits (B3, `0226`) | MODELLED; LOCAL REAL (B3) |
| 2 | Live semantic establishment is no longer unnecessarily blocked by prolonged deeper reasoning. | MET | `0222` exact-input revalidation with its controls; independent writers 7 – 387 ms during a held claim | MODELLED; LOCAL REAL |
| 3 | Supported long-call workloads achieve stable queue behavior. | PARTIAL — stability MET; T7 at LIVE-60 UNMET (a named OPEN DEFECT test; the recovery wake fixes 8 people / 3 instances, not one person alone) | T4 passes in all six single-person runs under `0225` (it fails 7 / 8 under `0221` as shipped); the outstanding backlog is bounded by third; the four T4 failures of the 20-min live baselines are provider-unavailability episodes on a serial chain. T7 (a target v1 derived from the ideal model): LIVE-60 stale p95 13 against 12, lag p95 147 against 135 s; TEXT-60 met with the wake. PO-B1; `QAN-BL-INTEL-14` | MODELLED |
| 4 | Different users no longer unnecessarily serialize behind one another. | MET below capacity; the capacity residual for the Product Owner | B2: 8 people / 2 instances fair, releases 1,879 → 0; long multi-user runs level off, integrity holds; 16 / 3 at 0.9 inflated (text and live), fair at K = 8; the sizing rule (offered load per slot ≤ about 0.67) is `QAN-BL-PROD-13`, PO-B2 / PO-B5 | MODELLED |
| 5 | Cross-instance ownership and causal ordering are protected. | MET (residuals stated) | F-7; the readiness predecessor rule; `0220` E7; C-16's fence (`verify-0224` F1, N4 / N5); `0226`'s claim-token fenced commit (stale `NOT_HOLDER`, 0 batches), heartbeat and head of order (`verify-0226` 8 / 8). Residuals: superseded versions still executable (`QAN-BL-INTEL-16`); the append-at-end and heartbeat findings fixed in round 3 (`verify-0226` H2 / N4; the lock-order probe, negative control `40P01`) | LOCAL REAL; MODELLED |
| 6 | Ordinary frontier waiting does not exhaust intelligence attempts. | MET | `0220` readiness before acquire; a refused claim consumes nothing (`verify-0225` P4); `0225` adds only unpaid probes inside the existing daily budget (charged to `0191`'s 2,000-a-day attempt budget, not exempted: a probe cannot be proven unpaid at settlement) | LOCAL REAL; MODELLED |
| 7 | No knowledge is lost or duplicated in the tested scenarios. | MET in the tested scenarios, pending the Product Owner's approval of C-16 (PO-A0) | C-16: an interrupted effect is recovered once (AEA integrity S9a – S9e, 24 / 24; `verify-0224` 39 / 39); the consecutive-turns proof: stall and kill 6 / 6, at most 2 calls per stage; a second interruption is a durable, counted, re-drivable `RECOVERY_EXHAUSTED`; a deterministic failure quarantines at once (by design); exactly once in every measurement run | LOCAL REAL; MODELLED |
| 8 | Corrections and knowledge development remain semantically correct. | PARTIAL — `0223` MET; D-1 / D-2 fixed by the CANDIDATE `0228` (integrated, review Y round 3 applied; binds only on PO approval) | `0223` with its controls and the real-Luna check (§18.13); C-16 completes `MEMORY_WRITE` from the canonical standing (S9b / S9b2). End to end (§19.5): a confirmed correct / forget can leave a compound copy served (D-1) and a corrected name keeps its old label (D-2); the candidate fixes both in M's proof. O-4 (degraded mode) is a contract question | LOCAL REAL; REAL PROVIDER (§18.13) |
| 9 | Historical Replay authority remains intact. | MET locally; DEVICE in part | Same-SP reservation unchanged; recovered effects and exchanges commit at their real, later instant; HONOR session 2: no re-read at a sealed position for 16 s and the Motion REVISE only after «Follow live» (on `d1cb6205`, before `0224` – `0227`); Replay at a sealed position NOT RUN | LOCAL REAL; DEVICE |
| 10 | Intelligence quality is not reduced to achieve performance gains. | MET | Luna, `medium`, the 10 s HCG, `LIVE_ATTENTION`, AKC, hybrid retrieval, cross-topic and Option R unchanged; no turn dropped or coalesced; M2 not implemented; `0227` behind the operator gate, closed by default, with no measurable usefulness change and no false association (§19.4) | MODELLED; LOCAL REAL; REAL PROVIDER |
| 11 | The corrected architecture has measured latency and capacity evidence. | MET (MODELLED + LOCAL REAL); DEVICE and CI pending | Measurement report v2 (B1 decomposition, the B grid and sweep, long multi-user runs, cost, the capacity statement); the two-connection lease proof; no device measurement of the AEA | MODELLED; LOCAL REAL |
| 12 | Existing product functionality and performance remain protected. | MET locally (CI pending) | R's baseline on `7d6b2f56`: no real failure (§19.7); each stream's re-runs (§19.2 – §19.5); the integrated head's full run on `20365664` and the re-runs after `685a952e` (§19.7): every non-environmental failure found was fixed; CI: pull request #427 | LOCAL REAL |

`QAN-BL-INTEL-13` stays the active closure blocker until every row is MET or the Product Owner disposes of its residual
(rows 3, 4, 7, 8, 9, 11, 12); Task 7 does not begin on an unresolved foundation.

### 19.10 The eight questions of §18.11.8, with their disposition

1. **M2.** Recommended DEFERRED as an owned optional optimization (B6: LIVE-60 stale p95 13 with or without it; p50 gains
   only). QIR-005 §5.2 stays binding; no amendment is drafted. `QAN-BL-INTEL-15`; PO-B4.
2. **`INDETERMINATE_EFFECT` on instance death.** Answered by C-16 (`0224`, §19.2): recovered once, fenced, bounded; the
   narrow QIR-005 / AI-COST amendments are the amendment's §3 rows. For approval: PO-A0 – PO-A5.
3. **The D-3 interpretation.** Not a Product Owner question (the coordinator's ruling): the claim now meets the
   directive's bar literally — a token-fenced commit, a heartbeat, transfer, no stale commit, no blocking of independent
   writers (`0226`, §19.3). Residual: `QAN-BL-INTEL-16`.
4. **`PARKED` reads `PENDING` with no ceiling.** Corrected by `0225` (the doubling backoff) and the wait / settlement
   counters; no ceiling is added (a ceiling would drop or coalesce analysis). The missing recovery signal behind T7 at
   LIVE-60: `0225`'s one-time recovery wake (round 3) helps every multi-person load (MODELLED 8 / 3: lag p95
   229 → 166 s); one person alone has no other session to signal, so T7 at LIVE-60 stays open (`QAN-BL-INTEL-14`).
5. **The user-visible change (200 vs 503).** Implemented as B5: a success (201) only when durably owned, stating
   `COMPLETED` or `PENDING`; otherwise 503; the phone re-sends nothing. Review X's `PENDING`-for-`COMPLETE` finding is
   fixed in round 3 (a queued exchange answers its real state; `ABANDONED` added). PO-B3.
6. **`k = 1` provisional.** Replaced by `0227`'s adaptive supply behind the kept operator gate (C-18); the paid usefulness
   run shows no measurable change and no false association. PO-C1 – PO-C6.
7. **The per-person hold cap returns entries to the 30 s reclaim.** Resolved by B2 (releases 0 below capacity).
8. **The residual load findings.** Capacity, stated: fair at offered load per slot ≤ about 0.67, inflated at 0.9, growing
   above 1; the answer is K or instances within the 16 shared permits (`QAN-BL-PROD-13`; PO-B2, PO-B5). The T7 target is
   PO-B1.

### 19.11 Deferred optimizations, with their owners

| Optimization | Expected effect (MODELLED) | Owner |
|---|---|---|
| M2: Association and Intent in parallel inside one execution | live lag p50 −17 to −42 s; stale p95 unchanged; request count unchanged; needs a QIR-005 §5.2 and AI-COST concurrency amendment | `QAN-BL-INTEL-15` (`UNASSIGNED`) |
| The dispatcher's ≈ 12 database round trips per execution | LIVE-30 lag p50 56.3 → 36.5 s at a 25 ms round trip (29.8 s at 10 ms); no T4 change | `QAN-BL-INTEL-15` |
| The frontier wake on the written request path | text detection 2.5 → 0.1 s; TEXT-30 lag p50 24.0 → 20.3 s | `QAN-BL-INTEL-15` |
| A stricter adaptive-supply variant, measured first offline over the stored vectors (no paid call) | unknown: per-row margins were not stored | `QAN-BL-INTEL-20` (this task until closure) |
| Retiring the superseded `v1` / `v2` grants | supersession; closes the rolling-deploy and fixture bypass | `QAN-BL-INTEL-16` (this task until closure) |
| An automatic re-drive of `RECOVERY_EXHAUSTED` (for example on provider health) | not designed; it would add spend without a human decision | a Product Owner question (§19.12), not admitted |

### 19.12 The consolidated Product Owner decision list

Each item carries the recommendation of the stream that raised it; none is decided here.

- **Crash recovery (A).** PO-A0 approve C-16 and the narrow QIR-005 / AI-COST amendments (one recovery slot per
  interrupted provider effect; recommended). PO-A1 a provider timeout or transport error is a recoverable interruption (a
  deterministic timeout then costs two requests and ends `RECOVERY_EXHAUSTED`; Intent is unaffected, it maps every provider
  failure to `NOT_AUTHORIZED`). PO-A2 at `0022`'s fifth delivery an interrupted effect is quarantined, not recovered. PO-A3
  the recovery's telemetry label (implemented as the `POST_RESPONSE_EFFECT_RECOVERY` counter; the AI-COST row stays
  `AUTHORIZED`). PO-A4 "the cumulative evaluation budget" read as QIR-005's per-execution budget plus the AI-COST ledger
  (`0191`'s daily budget untouched). PO-A5 a stray `CLAIMED` row of an effect a re-run no longer needs (observable,
  harmless). Also: whether to add an automatic re-drive.
- **AEA (B).** PO-B1 the T7 target (v1, from the ideal model): LIVE-60 exceeds it marginally (stale p95 13 vs 12; lag
  p95 147 vs 135 s), provider latency dominating; disposition requested (`QAN-BL-INTEL-14`; round 3 added the recovery wake, which does not reach one person alone). PO-B2 K above an
  offered load of about 0.67 per slot is configuration (capacity, not code). PO-B3 the success status stays 201, its body
  stating `COMPLETED` / `PENDING`; 503 when not durably owned. PO-B4 M2 DEFERRED as an owned optional optimization. PO-B5
  at 16 people / 3 instances K = 4 is over capacity and both classes inflate with the wake; K = 8 is fair (configuration).
  D-3 is not a question (corrected, `0226`). The dispatcher's round trips are a deferred optimization (§19.11).
- **Retrieval (C).** PO-C1 the nearest-alone fallback on unrelated turns (about one Reading per unrelated turn). PO-C2
  depth beyond the evidence head through a topic-sibling door or Retrieval Keys rather than a wider supply. PO-C3 masking
  accepted as a known limitation. PO-C4 the C-11.2 delta: the operator gate kept without `k` (`READING_MEANING_DOOR`,
  C-18). PO-C5 should corroboration require a margin above the person's own centre (a design note; free at n = 170). PO-C6
  keep `0227` as integrated, a stricter variant measured offline first, or revert to the nearest alone.
- **Memory (M, D).** PO-M1 / PO-D1 D-1 by "coverage + follow" (`0228`), not retire-at-capture (proved unsafe). PO-M2 /
  PO-D2 D-2's corrected label rule (a controlled amendment of S8A-03 CP2 :656 / :719). PO-D3 the clarification prefers the
  atomic fact. PO-D4 `ENDED` propagation to a compound (a living-state rule). PO-D5 a paraphrased clause (or an OTHER fact `v4` skips as
  known) gives no coverage. PO-D6 retire capture `v5` in the adopting change. PO-D7 (review Y MAJOR 3) one clause's change
  withdraws the whole compound Evidence, untouched clauses included: accept, link the atomic facts as co-evidence, or keep the
  untouched clause's support. PO-D8 no backfill of compounds written before `0228`. PO-D9 a foreground correction of an
  OTHER Memory still leaves no label. PO-M3 the measured Arabic stemmer study (O-2). PO-M4 the
  clarification copy's dialect (O-3). PO-M5 O-4: amend S8A-03 CP2 §9.3 so a degraded read labels ended items HISTORICAL or
  excludes them (either needs the ended flag on the fallback read: a read change or a migration), or keep it byte for byte.
  The paid `memory` stage ran (USD 0.001906; 4 / 6, the other two stated in §19.5): PO-M6 read the two replies.
- **Already decided in this round (recorded, not asked):** D-3 is a correction; the usefulness run was within the cap and
  was run once.

### 19.13 Backlog reconciliation (BG-05 / BG-08; not the closing change)

- **`QAN-BL-INTEL-13` stays ACTIVE** (CRITICAL, the Task 6 closure blocker); its evidence pointer now names this section.
  `QAN-BL-INTEL-07` (`INTEL-SEMANTIC-REVIEW-01`) is untouched.
- **Admitted (BG-06 / BG-08, each with an owner and a disposition; checked free):** `QAN-BL-INTEL-14` (T7 at LIVE-60),
  `QAN-BL-INTEL-15` (the deferred AEA optimizations, M2 included), `QAN-BL-INTEL-16` (superseded versions still
  executable), `QAN-BL-INTEL-17` (D-1 / D-2 and the candidate's residuals), `QAN-BL-INTEL-18` (O-4), `QAN-BL-INTEL-19`
  (O-2, O-3), `QAN-BL-INTEL-20` (the adaptive-supply follow-ups), `QAN-BL-PROD-13` (the capacity sizing rule),
  `QAN-BL-CI-08` (operator harness adapter drift), `QAN-BL-CI-09` (the `verify-0130` host-clock flake), `QAN-BL-CI-10` (the
  `%TEMP%` mirror junction hazard).
- **Not admitted, with the reason:** the census re-anchors and review X's BLOCKER are current integration work of this task
  (BG-01), not backlog; the Product Owner questions of §19.12 are decisions, not deferrals; the automatic re-drive is a
  question; A's stated limits (W F7, F8) are recorded in C-16 as limits of the design, not obligations.
- **Unchanged, with progress here:** `QAN-BL-INTEL-09`, `QAN-BL-INTEL-10`, `QAN-BL-VIS-05` (device evidence of session 2,
  §19.6: they stay open until the closing change disposes of them on that evidence); `QAN-BL-INTEL-11`, `QAN-BL-INTEL-12`,
  `QAN-BL-VOICE-10` (their dispositions stay the closing change's); `QAN-BL-CTX-01` (limb (b) now names the operator gate,
  amendment §4).
- **Tombstoned:** none. The task is not closing in this change.

## 20. Final Product Outcome Correction & Task 6 closure (2026-12-06)

**The Product Owner's direction:**
- *"TASK 6 — Final Product Outcome Correction"* set three outcomes, listed in §20.1.
- *"Final Scope Freeze"*:
  - a reasonable margin of non-critical error is accepted;
  - minor, infrequent semantic and linguistic imperfections are accepted and documented;
  - the overall user experience is what is evaluated;
  - no further device or HONOR testing is required for Task 6 closure;
  - the decision register is not expanded.
- *The latest direction*:
  - fix only the confirmed critical temporal-authority defect and the `0229` regression;
  - distinguish systematic product failures from isolated LLM imperfections (the latter are accepted);
  - no new architecture and no broad calibration;
  - no merge without explicit authorization.

**Lifecycle: `CLOSED / READY FOR PO MERGE DECISION`** on Draft pull request #427, not merged. The Product Owner's merge is
the acceptance.

Rules: the controlled amendment's C-20 (C-16, C-17 and C-19 adopted; C-18 retained).

Labels: LOCAL REAL, MODELLED, REAL PROVIDER, LOCAL emulator (a RESP emulator standing in for Redis).

### 20.1 The three outcomes

| # | Outcome (the Product Owner's words) | Result | Evidence |
|---|---|---|---|
| 1 | Qandeel knows its user: retain `0227`, adopt `0228` and fix its residuals, amend O-4 | **PASS** | `0227` retained, with fusion counting only offered rows: gold reciprocal rank 0.693 → 0.747 (LOCAL REAL). `0228` adopted; its residuals and the temporal fix in `0229` (C-20.2, C-20.5). O-4 and the §9.3 amendment (C-20.8). O-2 fixed. Memory end to end (LOCAL REAL): run 204 / 204, restart 206 / 206, degraded 88 / 88. Real Luna: 1a, 1b, 2a / 2b / 2r, 4a / 4b / 4c / 4e / 4f PASS (§20.3) |
| 2 | It recovers and does not wait unnecessarily: adopt C-16 and C-17, bounded automatic recovery, M2 only if necessary, no daily ceiling silently discarding knowledge | **PASS** | See the five rows below |
| 3 | Integrated acceptance with real Luna | **PASS, with the accepted margin** | REAL PROVIDER: 27 PASS / 9 FAIL / 3 INFO. The two product failures (4d / 7c) are one defect, fixed in `c889d4e4` and proven LOCAL REAL (§20.2). The other seven are not product failures; none is systematic (§20.3). Final paid re-run: 26 PASS / 10 FAIL, ceiling-stopped; 4d / 7c PASS under real timing (§20.2). |

Outcome 2, in detail:
- **Adopted:** C-16 and C-17.
- **Bounded automatic recovery:**
  - `0230` re-drives at attempts 3 / 4, at most 2 per execution, then a durable end at the ceiling;
  - the proven-dead takeover;
  - the outbox re-arm;
  - capture and Intent `TIMEOUT` / `UNAVAILABLE` are recoverable (C-20.3, C-20.4).

  Kill suite 15 / 15 (real two-process); `verify-0230` 25 / 25 (LOCAL REAL).
- **No unnecessary waiting:** `QAN-BL-INTEL-14` resolved by `0231` and the recovery signal.
  - MODELLED, LIVE-60: lag p95 147.2 → 123.6 s and stale p95 13 → 10. Every target is met.
  - LOCAL REAL: the resume after an outage falls from 17.5 s to 5 s for one person, and to under 1 s for 8 people on 3
    instances.
- **M2:** not necessary, not implemented.
- **The daily ceiling:** first attempts are not rationed. A retry over the ceiling is a durable deferral, and nothing is
  dropped (C-20.6).
- **Real Luna:** 6a – 6d PASS.

### 20.2 The critical temporal-authority defect (`c889d4e4`, amending the unpushed `0229`)

- **What happened** (REAL PROVIDER, head `bb66689d`).
  - T7's correction was a foreground Memory command, finalized 55 ms after T6's reply.
  - T6's semantic establishment committed about 60 s later, behind slow provider calls.
  - The conversation's `0072` baseline was cut at its SP(1) commit, at world version 13. That is at or above the command's
    version 10.
  - So K(TC) showed the correction at tc 1 – 4, before it was said.
- **The fix.** A BEFORE INSERT trigger on `session_historical_baselines`, `history_session_baseline_before_own_commands_v1`,
  lowers the cut below the conversation's own Memory commands' world-only events.
- **The regression fixed in the same commit.** The `0229` §6b restatement trigger was `DEFERRABLE INITIALLY DEFERRED`. Any
  transaction that inserted a USER unit and then ALTERed `conversation_units` failed `55006`, which made `verify-0093` /
  `0098` fail. It is now an ordinary AFTER INSERT row trigger acting on the batch's last unit.
- **Proof (LOCAL REAL).**
  - `verify-migration-0229` passes with three new checks:
    - H-D: the exact real-provider order;
    - H-N3: the negative control, where without the fix the correction shows from K(1);
    - H-E: an ALTER after an insert succeeds, and the deferred counterfactual fails `55006`.
  - `verify:public-experience-review-ready-runtime` (`0093`) and `verify:public-continuing-eligibility-visibility-closure`
    (`0098`) exit 0.
  - `verify-0072` / `0194` / `0195` / `0196` / `0207` / `0228` / `0230` / `0231` exit 0.
  - Database tests 1,358 / 1,358.
- **The immutable baseline row** of the paid run's database cannot be re-cut, so 4d / 7c are proven by H-D / H-N3, plus
  the final paid re-run, where they PASS under real timing.
- **The final paid re-run.** REAL PROVIDER on the final code head `c58fbdda` (docs head `8982b7c9`, fresh database `ctkl_accept2`): 26 PASS / 10 FAIL / 3 INFO, stopped by its own USD 0.25 stage ceiling during C4 (S0: 6 requests refused from T11 on). **4d and 7c PASS under real timing** (C3 shows the old workplace ACTIVE and no new fact at tc 1 – 3, and no later Reading or material at any position), so the temporal fix holds end to end; 3r PASS; 1a / 1b / 2b / 4a – 4f / 6c / 7b / 7c / 7d PASS. The new failures are the ceiling or provider judgement, not code: 7a (the three C4 Readings have no focus binding because T11's segmentation was refused by the ceiling; the same head passes 7a in the simulated run and passed it in the first paid run); 6b (the interrupted analysis was reclaimed and recovered exactly once, claim attempt 2, no duplicate, but the recovered intent call chose NOT_AUTHORIZED, so the execution ended SKIPPED, not COMPLETED); 2r (Luna's T6 reply did not name the speech although the sister memory was supplied, 2b PASS; it passed in the first run); 2c / 3a / 3b / 3d (intent authorized few analyses: 13 of 15 SKIPPED/INTENT_NOT_AUTHORIZED, so few Readings existed to offer or relate); S2 / S5 (as §20.3). The simulated run of the same head: 30 PASS / 0 FAIL. No third paid run.
- **Accepted residual.** Other sessions' events committed between a conversation's first message and its SP(1) commit
  still enter its baseline. That is older speech, never analysis before speech.

### 20.3 The integrated acceptance with real Luna

**The run.** REAL PROVIDER on synthetic data, with the production `AppModule`, on head `bb66689d` and database
`ctkl_accept1`: 27 PASS / 9 FAIL / 3 INFO, 211 requests, USD 0.14755. The stage is `scripts/ctkl-01/acceptance/`, and its
reply rules are sentence-level and negation-aware. The simulated run of the same stage passed 30 / 30. **No check was
changed after its result was seen.**

**PASS:**
- 1a: the corrected workplace reached Luna at T9.
- 1b: P2's brother was recalled across conversations.
- 2a / 2b / 2r: the implicit reference was understood.
- 4a / 4b / 4c / 4e / 4f: the correction was applied without corruption.
- 6a – 6d: analysis runs alongside the conversation, an interruption was recovered once (C-16), and every analysis ended
  terminal.
- 7a / 7b / 7d: the live map and Replay.
- I1 – I4: isolation and parallel execution.
- 1r and 5r.

**The nine FAIL, classified:**

| Check | Class | Why |
|---|---|---|
| 4d, 7c | PRODUCT DEFECT, fixed | The temporal defect of §20.2 |
| S2 | PROVIDER LATENCY against designed client budgets | 7 calls were client-aborted: 2 cold `QUERY_EMBEDDING` at about 1 s and 5 `FOCUS_RESOLUTION` at 8 s, retried |
| S5 | EXPECTED | Those embedding aborts made two first reads lexical by design. Later turns read 768-dim |
| 2c | EXPECTED / provider judgement | No Reading existed yet at T6, so the meaning door had nothing to offer. The reference was still understood through memory (2b, 2r) |
| 3a, 3d | CHECK ARTEFACT + provider choice | Option R formed 3 real relationships, linking T11's Readings to T10's Reading `d72984c2`. The check counts as "older" only Readings created before the recall process. The C2 ward-manager Readings were formed during recall by the recovered T5 analysis, by design of the interruption |
| 3b | Scenario timing + provider choice | The relationships were formed by T11's own analysis, after its reply |
| 3r | CHECK ARTEFACT | The T11 reply did draw on the older conflict ("The rota clashes with your ward manager could make this particular ward feel especially hard…"). The rule reads "whether" anywhere in the sentence as a hedge. The ward-manager Readings were supplied with meaning ranks 1 – 3 (3c PASS) |

**None is systematic.** Cross-topic linking (2a / 2b / 2r, 3c and the three Option R relationships) and memory retrieval
across conversations (1a, 1b, 4a – 4f) work in the representative scenarios.

### 20.4 Streams and commits (`27f02ac0..c58fbdda`, 35 commits)

| Stream | Commits | What |
|---|---|---|
| C | `7eeae8f6`, `3a700d62`, `8edbc997` | Fusion counts only OFFERED rows (gold reciprocal rank 0.693 → 0.747 on ALL). `0227`'s offered set kept, no migration. The development and evaluation configurations exercise hybrid retrieval; the door is a safety switch |
| E | `1d155c99`, `8eb621df`, `6394f581`, `e7b5f00c` | The integrated acceptance stage (`scripts/ctkl-01/acceptance/`) with sentence-level, negation-aware reply rules |
| R | `6f2e25ae`, `6e530a39`, `3d492bcc` | CI smoke and verifier repairs; QIR-007 Scenario F text |
| B | `7b5192ca`, `b7c6a9c1`, `d8742cb7` | The recovery signal and `0231` |
| D | `2f0e28fb` (`0229`), `fb45863d` (PO-D3), `9121b9d1` (O-4), `84c9be14` (O-2), `088449d5` (§6b history), `7c38ca50`, `7843e9dc` (O-1-AR), `181cd3c0` | Memory e2e (LOCAL REAL): run 204 / 204, restart 206 / 206, degraded 88 / 88; `verify-0229` 33 / 33 at that point |
| A | `d0fc11b4`, `d5237153` (`0230`), `2b783b40`, `682f7a3a`, `3fd1beb4`, `4d1148aa`, `649ebca0`, `1696075a`, `4870d689` | The re-drive, the proven-dead takeover, P2 (`TIMEOUT` / `UNAVAILABLE` recoverable), P1 (the outbox re-arm). Kill suite 15 / 15; `verify-0230` 25 / 25 |
| Integration | `27d60a1d`, `f91b6778`, `bb66689d`, `c889d4e4`, `c58fbdda` | See below |

The integration commits:
- `27d60a1d`: the smoke checks the Reading's grounding days.
- `f91b6778`: the census pins carry `0229` – `0231`; API CI runs the `verify-0224` – `0231` steps; QIR-007 F2X.
- `bb66689d`: the smokes compose the Memory retrieval index as production does. The Full Intelligence and Integrated
  Brain v2 Redis smokes PASS (LOCAL emulator).
- `c889d4e4`: the temporal fix (§20.2).
- `c58fbdda`: a verifier-hazard H2 false match in `verify-0230` is avoided.

### 20.5 Accepted imperfections (the Final Scope Freeze)

Each is accepted as a disposition, not deferred to a future task (BG-06). None is a systematic product failure.
- **O-2 false strips.** About 17 of 44 measured variants. O-2's lone «ل» is fixed.
- **O-3.** The memory clarification copy is Modern Standard Arabic for an Egyptian speaker.
- **An English third-person correction** is not treated as a memory command.
- **PO-D5.** A paraphrased clause gives no coverage; the coverage rule is verbatim by design.
- **The PO-D7 residual.** A Reading supported only by a corrected compound keeps no support from it (`OTHER` is neutral). It
  is not tainted (C-20.5).
- **The baseline residual of §20.2.** Older speech, never analysis before speech.
- **The proven-dead takeover** needs a surviving instance; otherwise the 30 s window applies.
- **A deterministic Redis XADD error** stays re-armable, within `MAX_ATTEMPTS` re-arms per event.
- **Provider-latency aborts** at the designed client budgets (S2, S5).

### 20.6 `QAN-BL-INTEL-13`: the twelve criteria (§19.9), final

| # | State | Basis |
|---|---|---|
| 1, 2, 5, 6, 10 | MET | §19.9, unchanged |
| 3 | MET | T7 at LIVE-60 met (`QAN-BL-INTEL-14`, MODELLED); LOCAL REAL resume 5 s / under 1 s |
| 4 | MET below capacity | Sizing is `QAN-BL-PROD-13` (Stage 9) |
| 7 | MET | C-16 adopted; the `0230` re-drive; kill suite 15 / 15; real Luna 6b – 6d |
| 8 | MET | `0228` adopted, with `0229`; memory e2e 204 / 204, 206 / 206, 88 / 88; real Luna 4a – 4f once the temporal fix is in |
| 9 | MET locally; DEVICE in part | Replay authority is held by `0229` H-D / H-N3 and real Luna 7a / 7b / 7d. No further device testing, by the Product Owner's direction |
| 11 | MET (MODELLED, LOCAL REAL) | No device measurement, by the same direction |
| 12 | MET locally | CI on pull request #427 |

### 20.7 Not run, and the paid ledger

**Not run, by the Product Owner's direction:**
- No device or HONOR testing for Task 6 closure.
- pgvector and real Redis run in CI only. Local Redis results come from a RESP emulator and are labelled LOCAL emulator.
- M2 is not implemented, because it is not necessary.

**The paid ledger:**

| Stage | Requests | USD | Cumulative of the USD 1.00 cap |
|---|---|---|---|
| Up to §19.8 | — | — | 0.148781 (plus Vertex 0.003275) |
| The integrated acceptance (§20.3; REAL PROVIDER) | 211 | 0.14755 | **0.296331** (plus Vertex 0.003275) |
| The final re-run (§20.2; REAL PROVIDER, ceiling-stopped) | 217 | 0.247161 | **0.543492** (plus Vertex 0.003275) |

The cap is not reset. The key file was never printed, and no agent made a paid call.

**CI:** this change is pushed once. Its CI evidence is in the final report and on pull request #427.

### 20.8 Backlog reconciliation (BG-05 / BG-08; the closing change)

| Item | Disposition |
|---|---|
| `QAN-BL-INTEL-09` | `CLOSED — TOMBSTONE`. Disclosed live at a stated position with a stated Replay meaning (C-1), shown on HONOR (§19.6 item 5) |
| `QAN-BL-INTEL-10` | `CLOSED — TOMBSTONE`. `0213`'s anchored law, plus device items 3, 4 and 6 (§19.6); its merge condition is met at merge |
| `QAN-BL-INTEL-11` | `CLOSED — TOMBSTONE`. QIR-004 A3 |
| `QAN-BL-INTEL-12` | `CLOSED — TOMBSTONE`. 16 / 16 strict schemas (REAL PROVIDER) |
| `QAN-BL-INTEL-13` | `CLOSED — TOMBSTONE`. Criteria met, with the Product Owner's accepted margin (§20.6) |
| `QAN-BL-INTEL-14` | `CLOSED — TOMBSTONE`. Stream B (`7b5192ca`, `0231`); LIVE-60 met |
| `QAN-BL-INTEL-15` | Stays `OPEN — UNASSIGNED`. M2 not necessary |
| `QAN-BL-INTEL-16` | Re-owned to Stage 9 (release-readiness gate), `DEFERRED — OWNED`. The revocation must follow a drained hosted deploy |
| `QAN-BL-INTEL-17` | `CLOSED — TOMBSTONE`. `0228` adopted, with the `0229` residuals |
| `QAN-BL-INTEL-18` | `CLOSED — TOMBSTONE`. O-4 (`9121b9d1`) and the §9.3 amendment |
| `QAN-BL-INTEL-19` | `CLOSED — TOMBSTONE`. O-2 fixed (`84c9be14`); the false strips and O-3 accepted (§20.5) |
| `QAN-BL-INTEL-20` | Re-owned to `UNASSIGNED`, stays `VALIDATION — OPEN`. PO-C1, C3, C5 and C6 settled; PO-C2 depth and scaling remain |
| `QAN-BL-VIS-05` | Re-owned to `UNASSIGNED`, `VALIDATION — OPEN`. Causes addressed; the long device session was not run, by direction |
| `QAN-BL-INTEL-08` | Progress only (Stage 9): `0231` stops rationing first attempts |
| `QAN-BL-VOICE-10` | Progress only: F-01 installed; the TTS capacity stays open |
| `QAN-BL-CTX-01` | Progress only: limb (b) wording (C-20.7) |
| `QAN-BL-INTEL-07` | Untouched: `INTEL-SEMANTIC-REVIEW-01` stays a separate open release blocker |

**Admitted:** none. §20.5's items are accepted dispositions, not deferrals (BG-06). The daily budget's sizing belongs to
`QAN-BL-INTEL-08`.

**The backlog, recounted mechanically:** 148 items; 66 / 10 / 23 / 49 by status (`DEFERRED — OWNED` / `VALIDATION — OPEN`
/ `OPEN — UNASSIGNED` / `CLOSED — TOMBSTONE`); 2 / 77 / 61 / 8 by severity.

**Task 7** inherits no item from this task.
