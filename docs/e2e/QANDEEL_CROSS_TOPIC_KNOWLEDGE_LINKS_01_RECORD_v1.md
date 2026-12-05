# QANDEEL CROSS-TOPIC-KNOWLEDGE-LINKS-01 — Knowledge Across Conversations, Topics and Time: Implementation Record v1

**Status:** `CP-1 CONDITIONALLY ACCEPTED BY THE PRODUCT OWNER (ENGINEERING ONLY; not knowledge, temporal-authority or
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
SEMANTIC-ZOOM-RICHNESS-01 merges and this task rebases) — NOT PUSHED — NO PULL REQUEST — NOT MERGED — NOT CLOSED`.
`QAN-BL-INTEL-09`, `QAN-BL-INTEL-10` and `QAN-BL-VIS-05` stay open until CP-2's integrated evidence.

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
(CANDIDATE; binds only on merge). The amendment states the rules (C-1 – C-6) and the re-wordings of INTEL-RECOVERY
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
