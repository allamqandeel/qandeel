# QANDEEL CROSS-TOPIC-KNOWLEDGE-LINKS-01 — Knowledge Across Conversations, Topics and Time: Implementation Record v1

**Status:** `CP-1 CONDITIONALLY ACCEPTED BY THE PRODUCT OWNER (ENGINEERING ONLY; not knowledge, temporal-authority or
real-intelligence acceptance; the CP-1 Conditional Acceptance — Final PO Decisions & Targeted Completion Authorization,
2026-12-03) — CP-1 CHECKPOINT COMMITTED LOCALLY (`cebb5575`) — TARGETED COMPLETION DELIVERED LOCALLY 2026-12-04 (§11 – §14;
two CP-1 defects fixed; implicit retrieval, same-SP integrity, PG-02 v2 and larger-history proofs on the production
paths) — CP-2 PENDING (temporal v2 mobile delivery, E-C client integration, D-CTKL-05, the HONOR proof, after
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

A relationship kind or storage beyond the anchor columns; Reading↔Reading cross-topic relation storage; a prompt
restriction; relevance ranking; a backfill of legacy relation records; a Session parameter for `transition_hypothesis`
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
2. **Deep Reading relationships — proposal in §13, decision required.** Only `competing_hypothesis_ids` exists; nothing
   authoritative produces supports / contradicts / refines. §13 proposes the smallest legitimate extension (option R: a
   relationship is itself a Reading that names the Readings it relates) against the alternative ledger (option L), and
   stops there: no ledger, protocol or taxonomy is designed without the decision.
3. **The anchored relation law's consequence.** Unchanged (deliberate, proven: 0211 R2's control, §11.4 H1).
4. **PG-02 inside the Session.** Unchanged; D-CTKL-08 verified in §14.
5. **`selectedBy` — decided (D-CTKL-09): internal only.** The field is no longer on the wire to the model; the selection
   stays a server-side diagnostic beside the context. Closed.
6. **A Reading the reply consulted leaves no trace in the Session (D-CTKL-07 gap, §14).** A Reading reached by the
   `0171` index alone (`EVIDENCE_TERMS`) is used by the reply yet records no event in that Session: the Session's map and
   Replay never show that it was consulted. A "consulted here" disclosure would be a new event family under `0072`
   (anchor, Replay meaning, Motion case) — a product decision, not an engineering gap to close silently.
7. **Under abundance the oldest relevant knowledge is cut before the service sees it (§7.3 of the directive; §11.3 R7).**
   The database keeps the 16 most recently revised of the term-matched Readings, and the reader's own acts (open focus,
   contests) take slots under the 8 bound, so a 40-day-old grounded Reading can be absent while recent matched ones are
   present. **Focused decision:** is "the 16 most recently revised matched Readings" the right cut? **Minimum
   recommendation if not:** a formation-stable order for the in-context half (oldest first bound to the topic, then
   terms) or a reserved share of the 8 for in-context Readings that are not the reader's own acts — one ordering clause
   in `get_my_reading_context_v1`, no ranking, no score, no new bound. Decision, not implementation.
8. **Two tokenizer facts of the `0171` index (§11.3).** «على» survives the stop list because the list holds it
   unnormalized («علي» after `ى → ي`), so a preposition bridges unrelated Memories; one-prefix stemming indexes «فقدان» as
   «قدان» while «بفقدان» asks for «فقدان». Owner: the ONE tokenizer (`MEM-AR-01A` / `S8A-03`); a change re-indexes
   existing rows and «علي» is also a given name — its owner's decision.
9. **E-C offset pagination is incomplete under changing knowledge (§11.4 H4; the §11 verification item of the
   directive).** A formation between two pages shifts every later offset: one duplicate, one miss, the fresh Reading
   never seen. **Smallest CP-2 correction:** a keyset cursor over a formation-stable order (first bound / created instant
   then id, `after` = the last key seen) beside the existing `offset`; `as_of` is already returned; no permanent cap.
10. **The appearance command honours caller-supplied coordinates (§11.4 H2).** `record_thread_reading_appearance_v1`
    (owner role only; production callers pass the capture context's head) wrote at a sealed position when asked to. The
    frozen digest catches it (moments withheld, truth currency DIVERGED), nothing is served silently. Smallest resolution:
    the command takes its coordinates from the capture context only and refuses a position below the head. Not changed.
11. **Projection v2 at the open head costs ~2.4 s (p50) at 402 known Readings (§11.4 H4)**, about twice a sealed position
    with the same knowledge; the reply path never reads it (30 ms for the 48-row context). A CP-2 integration fact: the
    mobile driver re-reads the open head on a revision advance, never on a poll. No threshold asserted.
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

## 10. Backlog reconciliation (BG-05 / BG-08, at CP-1; corrected by the conditional acceptance, 2026-12-04)

| Item | Disposition |
| --- | --- |
| `QAN-BL-INTEL-09` | included (D-CTKL-01); authority half implemented and the same-SP proof appended; open until CP-2's integrated evidence (device proof) |
| `QAN-BL-INTEL-10` | admitted (BG-06); database half resolved by `0213`; **open until CP-2's integrated evidence** (the client's re-read on a revision advance, the observer on a device); tombstoned only then, with the PR and SHA |
| `QAN-BL-VIS-05` | stays with Task 5; re-owned to `CTKL-01/SRS` at Task 5's closure (D-CTKL-02) |
| `QAN-BL-CTX-01` | not reopened; evidence appended twice (D-CTKL-04 is selection by existing authorities, not a ranking; the retrieval portion CP-1 addresses, what still needs proof, and the residual that stays with its owner - the directive's §12; no duplicate, no closure) |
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
that names the Reading of X it relates to, and the Reading of X stays A's, unchanged. No extension is implemented.

## 13. Deep Reading relationships — the focused proposal (the directive's §3; decision required, nothing designed beyond it)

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
