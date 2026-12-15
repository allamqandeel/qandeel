# QANDEEL — INTEL-SEMANTIC-REVIEW-01 — Semantic Understanding & Knowledge Formation Review — Execution Record v1

**Task:** `INTEL-SEMANTIC-REVIEW-01` (owner of `QAN-BL-INTEL-07`, CRITICAL, mandatory production-release blocker).
**Status:** `ARC 1 IN PROGRESS — stage 1 (Foundation)`. ARC 2 and ARC 3 are not authorized. No production release.
**Branch:** `intel/intel-semantic-review-01-arc1` (from `153d906f`, which carries the four local RECOVERY-01 closure
documentation commits; `main` = `87219b70`). No pull request yet.

## 1. Authority

| Document | Where | Status |
|---|---|---|
| Phase C implementation contract v1 | [intel-semantic-review-01/…_PHASE_C_IMPLEMENTATION_CONTRACT_v1.md](intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_PHASE_C_IMPLEMENTATION_CONTRACT_v1.md) | Accepted with final corrections (2026-12-14) |
| Phase C approval annex v1 | [intel-semantic-review-01/…_PHASE_C_APPROVAL_ANNEX_v1.md](intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_PHASE_C_APPROVAL_ANNEX_v1.md) | Binding over the contract where they differ |
| Digests | [intel-semantic-review-01/SHA256SUMS](intel-semantic-review-01/SHA256SUMS) | Byte-exact copies of the delivered files |

The Product Owner's "ARC 1 — Semantic Foundation / Final Contract Approval & Implementation Authorization" (2026-12-14)
decided OD-1 … OD-8 (annex §2), corrected section 10 (annex §3), added immediate knowledge exclusion (annex §4) and set an
initial **USD 3.00 total hard cap** for paid calibration (the USD 80 and 200 budgets are not approved).

The Phase A and Phase B reports and every case built from the Product Owner's conversations stay outside the repository
(OD-4): nothing of his private content is in this record, the repository, GitHub or CI.

## 2. Stage 1 — what is implemented (2026-12-14)

| WP | Change | Proof (local) |
|---|---|---|
| WP1.8 Harness | `scripts/intel-semantic-review-01/`: disposable template and clones on a loopback cluster; the ISR-01 spend guard (USD 3.00 cumulative, prospective reservation, refusal of every other host / model / endpoint); offline replay of a case through the production `AppModule`; per-role usage, the product's own ledger and what was understood, written outside the repository | Guard test: open / tiny cap / concurrent reservation PASS; simulated replays; paid calibration (§3) |
| WP1.0 Consent (database) | Migration `0235`: the `COGNITIVE_ANALYSIS` catalogue (empty — Copy Gate), the person's grant / pause / resume / withdraw, the 30-day erasure due time (OD-1), the consent **epoch**, suppression marks, the **write fence** under the person's lock and the **read filter** (annex §4) | `verify-migration-0235` 11/11, incl. two committed race tests (A1-P8), the read filter (A1-P7), account erasure, a negative control |
| WP1.5 Decision records | Content-free records, 90-day retention prune, logged reads (OD-7) | same verifier, B6 |
| WP1.6 Activation modes | `0235`: `LEGACY / SHADOW / ACTIVE / HELD` per person and responsibility; operator change; an explicit hold. Migration `0241`: the **automatic `HELD` on repeated failure** decided by the database - a `FAILED_OWED` decision record (§5.4 rule 6) under `SHADOW` / `ACTIVE`, counted per person and responsibility, under the current mode, since its last change and within a window; threshold and window are **configuration** (§5.4 gives no number: default three within one hour, operator-set, flagged) - one `AUTOMATIC_HOLD` event and one content-free record; `LEGACY` never holds; leaving `HELD` only by the operator act. The API's recorder (`CognitionGateService.recordFailure`) and the **owed work** reader (§9.4: oldest first, once per item, settled by the item's later decision, the read logged). No API path runs under `SHADOW` / `ACTIVE` yet, so nothing calls the recorder today; the trigger covers every future writer | `verify-migration-0235` B5; `verify-migration-0241` 23/23 (the rule, configuration, a race, the never-waiting trigger, owed work, the rollback drills A1-R1…R4 on the foundation, a later-conversation suppression drill, five negative controls); Jest cognition 17/17. **Drills** (`scripts/intel-semantic-review-01/isr-drills.mjs`, content-free JSON over verify-0235…0241, re-run after the 0240 merge: 11, 21, 18, 18, 20, 19, 23 all pass): A1-P2, A1-P5, A1-R1, A1-R3 PASS; A1-P3 INCOMPLETE (§4.6 s.8: a conversation with a recording or a Replay ends `BLOCKED`), A1-P4 INCOMPLETE (§4.6 s.6 in-process caches: no executable scenario), A1-R2 and A1-R4 INCOMPLETE (merge / retirement and the current projection wait for WP1.1 / WP3.1) |
| WP1.0 Consent (API) | `CognitionModule`: `GET /understanding/consent`, `POST …/grant|pause|resume|withdraw`; the fail-closed `CognitionGateService` | unit tests 15/15; route census |
| WP1.0 Gate wiring | Post-response analysis asks the gate before enrichment and every provider | dispatcher spec 269/269; negative control by in-place disablement |
| WP1.4 Hearing confidence | Migration `0239`: per committed USER voice unit, a summary of the provider's per-word confidences over the unit's span (word / scored / doubtful / high-impact doubtful / boundary counts, the minimum, the doubtful positions as code-point offsets into the unit's own text; no word stored), rule `UNIT_HEARING_V1` (a word belongs to every unit it overlaps; doubtful = absent or below T_HIGH). The transcription paths record a words-free **hearing map** bound to the text by its digest (Voice Note worker, adopted live note, the live call's committed turn - off the hot path, never awaited); the summary is written by whichever of map and unit commits second. Evidence: not refused by a pause; a deleted conversation or unit is never recorded nor read. The one reader (`UnitHearingConfidenceReader`) answers only under `SHADOW` / `ACTIVE` interpretation; `LEGACY` and `HELD` read nothing. Band and uncertain tokens unchanged. With 0237: a deleted conversation's summaries and maps are erased by its step 9 inside 0237's gate (a voice conversation's units stay with the voice module, BLOCKED, so nothing would cascade; two declared, counted edits of the live `erasure_step_v1` / `erasure_remaining_v1`); the 30-day consent erasure keeps them (evidence). An owner-deleted Voice Note (§4.4) is read-fenced: never supplied, no new map, never applied; its words-free rows persist until account erasure | `verify-migration-0239` 31/31 (conformance fixtures shared with the TypeScript twin, a real producer, both race orders, both fence orders, modes, the 0237 coexistence X1-X3, five negative controls); Jest: mapping, worker, call engine (no await on the hot path, negative control by in-place await), live note, reader |
| WP1.2 Episodes | Migration `0240`: per conversation, **derived** episode records (ids, counts, instants; no content), rule `EPISODE_V1` - a pure function of the evidence and the silence: **a call is one episode** (every call that connected or carries a turn; open while in progress); the other turns (written messages, Voice Notes, replies) form runs, a new run beginning after a call or after a gap **at least** the silence (a reply never opens one); a run ends at its last activity + the silence, or earlier at the start of a call. The silence is one database setting (`cognition_private.episode_policy`), initially a **conservative 30 minutes** pending its setting from the reference set (CA-12 gives no number; **flagged for the Product Owner**), tuned by the operator act `operator_set_episode_silence_v1`; each episode records the silence it was derived with. Derived on demand, never by a trigger (off the hot path); deterministic re-derivation; **the end of an episode is never a condition for forming or showing knowledge** (nothing reads episodes before WP2.2). Evidence form (contract §1.1 T-1): recorded under a pause or a withdrawal, never for a deleted conversation (write fence), read only under `SHADOW` / `ACTIVE` episode consolidation and while knowledge is usable (`ConversationEpisodeRepository`, no caller yet; `LEGACY` and `HELD` derive and read nothing). With 0237: a deleted conversation's episodes are erased by its step 9 inside its gate (two declared, counted edits); the 30-day consent erasure keeps them; account erasure by cascade (`ACCOUNT_CASCADE`) | `verify-migration-0240` 19/19 (call = episode, the silence boundary exactly at the threshold on both sides, tunable silence, deterministic re-derivation, interleaved written + voice, LEGACY unchanged, fences and both race orders, 0237 coexistence X1-X3, five negative controls); Jest: the repository |
| WP1.1 Revision ledger (first, **inert** slice) | Migration `0242`: the append-only per-person **understanding-revision ledger** (CA-01 item 1: kinds `REATTRIBUTION`, `NAME`, `GIST`, `RELATION`, `MERGE`, `SPLIT`, `RETIREMENT`, `REINSTATEMENT`, `READING_VERSION`; ids and codes only, except a `NAME` revision's name under 0210's rule; item 2: author - the five responsibilities of CA-01, `PERSON` and `OPERATOR` -, reason code, the 0238 evidence item it rests on (whose references carry each owner; required for every responsibility author, for `GIST` and `MERGE`), prompt version / model / effort, commit instant, schema version); **supersession against the head only** (item 8: a result computed against an older head is `REVISION_BASIS_STALE`); per-Session **temporal bounds** by 0208's rename rule (item 6: under the exclusive naming lock every Session's committed head; an in-Session revision is a same-position event at its Session's head, read from the clock, never named by the writer; a Session begun later knows it from its start; the world at once). **Projections** (item 3): `current` (Session null) and `as-of(Session, position)` for the name (precedence of item 7: the person's alias > a `NAME` revision > QANDEEL's first name (0210, the implicit first revision) > grounding wording), the status (merge / retirement / exact reinstatement, items 4-5: a merge needs `IDENTITY` evidence) and re-attribution; an **empty ledger answers the present sources** (documented fallback: no backfill; every person stays `LEGACY`). Readers `server_read_understanding_current_v1` (consent + marks) and `..._as_of_v1` (marks only, the owner's Replay) read no mode; the writer `server_record_understanding_revision_v1` is gated by the author's responsibility mode (`PERSON` / `OPERATOR` acts: `STEWARDSHIP`). 0236's write fence on the ledger; a resurrection guard; 0237: two counted edits (step 1 after 0238's statement, the residue check) - a run erases every revision about a topic / focus / Reading in its closure, anchored in or resting on a unit of an erased conversation, or on an erased evidence item; the 30-day consent erasure erases the whole ledger; a later revision of a kept topic is kept (its `supersedes` is a content-free dangling id). `ACCOUNT_CASCADE` for both tables. **A1-H1 precondition:** `cognition_private.as_of_name_equality_v1(user)` compares the as-of name with `replay_private.resolve_thread_name_at_v1` at every (topic, Session, position) - counts only | `verify-migration-0242` 20/20 (catalogue + inertness, LEGACY, **A1-H1 equality 28/28 positions, 0 mismatches** on fixtures, modes, supersession, temporal bounds and **A1-H2 no hindsight** over the whole grid, merge / retirement / reinstatement, fences, both race orders, 0237 X1-X3, six negative controls N1-N6, account erasure) |
| WP1.7 Unified retrieval (first, inert slice) | Migration `0243`: `cognition_private.knowledge_embeddings` - the 0214/0216 pattern for the PO-2 kinds (topic name [+ gist from stage 2], Memory item, episode digest [from WP2.2], Reading) at 0216's one configuration (`text-embedding-3-small`, **real** pgvector `vector(768)`; the task brief named 1536, the Product Owner's 2026-12-05 decision binds 768 and lets one query vector serve both indexes), an HNSW cosine index (built and valid; the search stays exact per owner, 0216 §7, until a measured decision). **Embed once per content digest**: the database recomputes the item's text digest; a repeat is a no-op, another item of the same text reuses the stored vector with no provider call, a changed text replaces the vector. `server_unified_retrieval_v1` (STABLE: candidates only): WORDS (the existing term tables; the topic name's tokens), MEANING (pgvector `<=>`, relevance cut = 0227's evidence head sqrt(2 ln n), else the nearest), STRUCTURE (anchor topic, its bound Readings, the anchor conversation), TIME (never alone); consumer-sized (1..32), every hit explained. 0236 write fence (inline + trigger, epoch compared) and read filter; deletion by item and the consent erasure through two counted edits of 0237's live erasure (step 0, residue check); ACCOUNT_CASCADE. Mode-gated per consumer responsibility: `LEGACY` / `HELD` record and answer nothing. API: `UnifiedRetrievalService` (one query vector per person and turn, 10-minute memo purged per person; fail-closed) and `runKnowledgeEmbeddingIndexCycle`, registered in `HypothesisModule`, **no caller** | `verify-migration-0243` 20/20 on PostgreSQL 17 + pgvector 0.8.7 (refuses to run without pgvector): dedupe, pgvector cosine vs computed cosines and order, the HNSW plan, stages + explanation, the cut, a write census, modes, fences, both race orders, item and consent erasure, seven negative controls, account erasure; verify-0235…0241 and 0216 re-run green on the same database; Jest unified-retrieval 8/8, AppModule bootstrap 8/8. **Not yet**: real embeddings (a paid run, not approved), a consumer, gists and digests, measured use of the HNSW index |
| OD-5 | RB-2 v1.1 + v1.1.1, S8B-03 v1.2, S8B-05/06 v1.2 and DEC-R1-1 preserved verbatim in [`docs/canonical-authority/preserved-execution-contracts/`](../canonical-authority/preserved-execution-contracts/README.md) | `sha256sum -c SHA256SUMS` |
| Backlog | `QAN-BL-INTEL-07` re-owned to this task (status and blocker flag unchanged) | task-closure governance test 25/25 |

**Transition rule (0235).** Until the first Copy-Gated text is installed, every person's state is `GATE_NOT_INSTALLED`
and analysis is permitted exactly as before; pause, withdrawal and suppression bind from the moment they are recorded.
Installing the text (an operator act shipped with stage 1) makes consent binding.

**Not yet done in stage 1:** the gate at the semantic establishment and embedding entries (after WP1.3 separates evidence
from interpretation, so that a pause never loses committed evidence); item erasure and conversation deletion with
propagation; WP1.1's re-pointing of the readers (below) and the Replay digest comparison of A1-H1; a consumer of episodes (WP2.2); evidence ownership (WP1.3); a consumer of
hearing confidence (WP2.1 attribution; WP4.4 decides per item whether a doubtful word bears on meaning); unified retrieval beyond its first inert slice (WP1.7: a consumer, real embeddings, gists and digests); the mobile consent screen (after the Copy Gate); the reference set and
the baseline (after the next budget).

**WP1.1 - what remains after the first slice (0242).** Nothing reads the ledger yet. The rest of WP1.1 (contract §6.2,
§9.3 "precondition built in stage 1") re-points every present reader of first names / first bindings to the projections;
each SQL reader by declared, counted edits of its live definition (later edits such as 0236's read fence included), and
A1-H1 is then proven on the Replay **digest** of every existing Replay, not only on the name. The readers (latest
defining migration : line):

| Reader | Reads | Where |
|---|---|---|
| `replay_private.resolve_thread_name_at_v1` (the Replay name resolver; REPLAY-DIST-01 §7.5's "further source") | first name, alias bounds, wording | `0210_intel_recovery_01_v1.sql:1018` |
| `THREAD_NAME_SOURCES` / the name-row check (must admit the revision source) | resolver's sources | `apps/api/src/replay/replay.service.ts:89`, `:191` |
| `public.get_session_historical_projection_v2` | first name, establishment | `0210_intel_recovery_01_v1.sql:883` |
| `public.get_user_current_personal_world_v1` (the world: current) | first name, establishment | `0210_intel_recovery_01_v1.sql:835` |
| `public.server_read_call_attention_threads_v1` | first name, bindings | `0210_intel_recovery_01_v1.sql:976` |
| `public.get_my_reading_context_v5` (reply context) | first name | `0227_cross_topic_knowledge_links_01_adaptive_meaning_supply_v1.sql:266` |
| `public.get_my_thread_knowledge_v2` (topic page) | first name | `0219_cross_topic_knowledge_links_01_thread_knowledge_keyset_v1.sql:216` |
| `qandeel_reply_intent_private.topic_names_v1` / `resolve_topic_v1` / `topic_positions_v1` | first name, bindings | `0233_recovery_01_task_09_identity_capabilities_adaptation_v1.sql:81`, `:109`, `:93` |
| `public.get_my_thread_conversations_v1`, `public.session_thread_ids_v1` | first bindings | `0212_semantic_zoom_richness_01_v1.sql:227`, `0213_cross_topic_knowledge_links_01_v1.sql:481` |
| `public.conversation_thread_cu_relation_v1` | first bindings | `0194_intel_04_lifecycle_relation_at_binding_sp_v1.sql:99` |
| `voice_private.call_attention_turn_threads_v1` | first bindings | `0204_intel_live_01_call_attention_v1.sql:373` |
| `public.derive_conversation_effective_live_focus_v1`, `public.get_conversation_focus_thread_runtime_context_v1` (`live-focus/`) | bindings, establishment | `0071_…_cutover_v1.sql:1866`, `0069_thread_runtime_integration_readiness_v1.sql:358` |
| `public.derive_conversation_thread_lifecycle_transitions_v1`, `public.get_conversation_thread_lifecycle_runtime_context_v1` (`thread-lifecycle/`) | first bindings | `0070_thread_lifecycle_cross_session_continuity_v1.sql:2434`, `:2445` |
| `public.derive_thread_reading_appearances_for_grounding_v1` (`historical-projection/`) | first bindings | `0072_historical_coverage_projection_disclosure_v1.sql:2707` |

**Open points from the first slice (none blocks it; for the Product Owner / the rest of WP1.1):** (1) a `PERSON`
correction is gated here by `STEWARDSHIP`'s mode and by the consent fence, whereas §9.4 says the person's corrections
persist "in every mode" - the person-correction route (WP3.x) must decide whether it bypasses the mode, as the
explicit "remember" command bypasses consent (§4.3); (2) CA-01 names no store for a **gist's** text: a `GIST` revision
is content-free (it names its evidence item) until the gist's store exists (ARC 2 / WP3); (3) a Session with no bound
row for a revision is read as "begun after it" (`LATER_SESSION`), sound under the exclusive naming lock but not positive
evidence as 0208's baseline is - the re-pointing PR should add a revision high-water to the Session baseline (a counted
edit of `provision_session_semantic_clock_v1`); (4) a `SPLIT` revision records the relation only: creating the split
Thread with its Home at the revision's instant (item 4) is WP3.x.

## 3. Calibration

Measured within the USD 3.00 cap on 2026-12-14; the figures and the re-forecast are in the "Calibration & Initial
Implementation Progress Report" delivered to the Product Owner outside the repository. Paid requests are stopped after
calibration until the next budget is approved.

Numbers only (no content):
- Paid: two replays through the production composition (8 and 55 turns, 617 requests): **USD 0.7888 of 3.00**
  (guard-settled; timed-out requests charged at their reservation).
- Present path: USD 0.0086 per turn over 380 real turns (free reading of the real-experience ledger); USD 0.0142 per
  turn in a 55-turn conversation; USD 0.0028 per turn in a short new one. The contract assumed 0.007.
- Focus Resolution and Thread Establishment are about 80 % of the spend: 19–24 k input tokens per request (max 38 k),
  86–90 % of it billed as cache writes.
- Re-forecast: baseline B-0 ≈ USD 22; ARC 1 ≈ 131 expected (≈ 65 minimum). The next tranche asked for is USD 30
  (baseline once + spoken fixtures).

## 4. Change log

- 2026-12-14 — record opened at the first checkpoint (Calibration & Initial Implementation Progress).
- 2026-12-15 — paid calibration done (USD 0.7888); paid requests stopped pending the next budget.
- 2026-12-15 — WP1.2 episodes (migration `0240`): derived records, a call is one episode, written / voice runs by a tunable silence (initial 30 minutes, flagged for the Product Owner); no consumer before WP2.2.
- 2026-12-15 — WP1.6: the automatic HELD on repeated failure and the owed work (0241); the stage-1 drill runner (A1-P2…P5, A1-R1…R4).
- 2026-12-15 — WP1.1 first, inert slice (migration `0242`): the understanding-revision ledger, its per-Session bounds, the current / as-of projections and the A1-H1 precondition (as-of name = the Replay name resolver on fixtures); no reader re-pointed; the readers WP1.1 must re-point are listed in §2.
- 2026-12-15 — WP1.7 first inert slice (0243): the knowledge-embedding index on real pgvector (768, HNSW), embed once per digest, the staged hybrid search (candidates only, explained), fences, deletion by item; `UnifiedRetrievalService` registered with no caller; no paid call.
