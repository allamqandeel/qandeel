# QANDEEL CROSS-TOPIC-KNOWLEDGE-LINKS-01 — Knowledge Across Conversations, Topics and Time: Implementation Record v1

**Status:** `CP-1 DELIVERED LOCALLY (server, intelligence and knowledge authority) — CP-2 PENDING (mobile delivery and the
HONOR proof, after SEMANTIC-ZOOM-RICHNESS-01 merges and this task rebases) — NOT PUSHED — NO PULL REQUEST — NOT MERGED —
NOT CLOSED`.

**Task (2026-12-03):** `CROSS-TOPIC-KNOWLEDGE-LINKS-01` — `RECOVERY-01` Task 6, under the Product Owner's "Final PO
Decisions, Controlled Contract Amendment & Parallel Execution Authorization" (2026-12-03), which closed discovery
(`CTKL-01_DISCOVERY_REPORT_v1`, 34/34 executable checks) and authorized implementation in two checkpoints.

- **Backlog:** `QAN-BL-INTEL-09` (inherited, `MEDIUM`, open until CP-2's device proof); `QAN-BL-INTEL-10` (admitted here,
  `MEDIUM`, resolved by this change, tombstoned at closure).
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
| **D-CTKL-04, mandatory and expanded** | `0213` §6: `get_my_reading_context_v1(session, terms, 32, 16)` — recency AND topic continuity AND the `0171` index, in-context first. API: the reasoning context is built for the turn (`sessionId`, `content`) from the orchestrator and the live call; each item gains `formedOn`, `lastRevisedOn`, `topic`, `fromConversationOn`, `selectedBy`; the envelope gains `today` and `timeZone: 'UTC'`; the preamble tells the model what these are and are not. The frozen bounds, order and pins are unchanged; a Session-less caller gets the unchanged list. |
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
  present name, its conversation's day and why it is present, plus today's date; it is told these are the dates of
  QANDEEL's own knowledge, never of what a Reading describes, and that `selectedBy` says nothing about strength or truth.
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
- CP-2 consumes Task 5's `LivingAnalysisMap`, E-B session list and PEEK: the temporal v2 driver (`onKnowledgeAdvanced`),
  the one widened re-read predicate, the E-C presentation and the strip passing the open Session.
- `QAN-BL-VIS-05` stays Task 5's until its closure.

## 6. Deliberately not implemented

A relationship kind or storage beyond the anchor columns; Reading↔Reading cross-topic relation storage; a prompt
restriction; relevance ranking; a backfill of legacy relation records; a Session parameter for `transition_hypothesis`
(no route exists); any mobile file (CP-2); the real-provider acceptance (planned, §8; no paid call); a second
notification or projection mechanism; polling; Motion observer changes.

## 7. Material decisions and open points for the Product Owner

1. **Time zone.** The person's time zone is not stored server-side; the grounded context states `timeZone: 'UTC'` and
   gives dates as UTC days. A mobile-supplied zone would be a new wire field (CP-2 candidate, or `IDENTITY & PREFERENCES`).
2. **Deep Reading relationships.** The only Reading↔Reading relationship that exists is `competing_hypothesis_ids`
   (written by generation). Nothing authoritative produces supports / contradicts / refines between Readings; E-C exposes
   what exists (`competingReadingIds`). A focused decision is needed before any new semantic authority is designed; none
   was invented here.
3. **The anchored relation law's consequence.** A Session that was already open when another Session recorded a relation
   does not learn it by commit instant (the `0072` rule, now applied to relations); a Session begun afterwards knows it by
   baseline. This is deliberate and proven (0211 R2's control); it replaces 0210's commit-instant behaviour for anchored
   records only.
4. **PG-02 inside the Session.** The v2 housekeeping anchors the detachment to the Session that owns the source turn; a
   re-evaluation with no owning execution stays world-only. Replay of that Session shows the detachment at that moment.
5. **`selectedBy` on the wire to the model.** It is provenance ("why this item is here"), stated as such in the preamble.
   If the Product Owner prefers the model not to see it, it is one field.

## 8. Real-provider acceptance plan (QRE-02; not executed, no paid call)

Reference scenario on a staging account with synthetic persona data only: (1) conversation A establishes topic X with two
Readings; (2) conversation B, a week later by `today`, continues X — the reply must use A's knowledge naturally, date it
correctly ("a while ago", never today), and never present a Reading's `formedOn` as the date of an event; (3) B's
association may grow A's Reading (seen in B's map, absent from A's history); (4) «I see it differently» during B
REVISEs B's open map and never an earlier position; (5) a relation formed during B animates at its own revision,
including the "between two reads" case; (6) a topic with no relation stays unrelated (legitimate absence). Evidence:
device log and probe (no transcript content), the `0213` verifier, the Motion and Replay regression suites unchanged.

## 9. Verification log

- 2026-12-03: `0213` 13 / 13; `0210` 19 / 19; `0211` 5 / 5; `0150` 28 / 28; `0208` 29 / 29; `0134` verified; the earlier
  batch pass (§4). API Jest: the first full run 357 / 358 suites (the census spec before the census was extended), the
  census spec 7 / 7 after; the clean full rerun after every change: 358 / 358 suites, 8 089 pass, 1 skipped, 0 fail.
- 2026-12-03 (after the document edits): the first full `node --test tests/*.mjs` run found six more failures, all one
  cause — the canonical Home placement engine contract had no declared terms for 0213 and its verifier (and the
  forward-safety contract mirrors it); re-anchored on exact terms with a negative control (a planted Thread-table write
  fails). Then the full `node --test tests/*.test.mjs` (137 files; the Home placement stress runner is a helper the engine contract spawns under ts-node, not a test file): 1933 tests, 1933 pass, 0 fail, 0 skipped.

## 10. Backlog reconciliation (BG-05 / BG-08, at CP-1)

| Item | Disposition |
| --- | --- |
| `QAN-BL-INTEL-09` | included (D-CTKL-01); authority half implemented; exit at CP-2's device proof; progress recorded in the item |
| `QAN-BL-INTEL-10` | admitted (BG-06), resolved by `0213`, tombstoned at closure with the PR and SHA |
| `QAN-BL-VIS-05` | stays with Task 5; re-owned to `CTKL-01/SRS` at Task 5's closure (D-CTKL-02) |
| `QAN-BL-CTX-01` | not reopened; evidence appended (D-CTKL-04 is selection by existing authorities, not a ranking) |
| `QAN-BL-INTEL-07`, `QAN-BL-MOT-05`, `QAN-BL-VOICE-10/11`, `QAN-BL-INTEL-08`, `QAN-BL-CI-07`, H-3 / O-2, `HONOR-CORR-01` | unchanged |
