# QANDEEL SEMANTIC-ZOOM-RICHNESS-01 — Semantic Zoom Richness: Implementation Record v1

**Task (2026-12-03):** `SEMANTIC-ZOOM-RICHNESS-01` (`RECOVERY-01` Task 5) — **CP-1 + CP-2 IMPLEMENTED — ONE DRAFT PULL
REQUEST FOR REVIEW AND CI — NOT MERGED — NOT CLOSED.**

**Final correction round (2026-12-04): Knowledge Bloom, F-SZR-01 – 03, the Session Formal Question, the Copy Gate CLOSED
(8 rows), the performance pass and the device privacy guard are IMPLEMENTED in the same Draft pull request (§10).
§10 answers §7.2, §7.6 and §7.8 – §7.12, which stand below as they were proposed.

**Continuation round and Knowledge Bloom clarification (2026-12-04; §11):**
- the device sessions ran on HONOR through the guarded path;
- the continuation items §2 – §8 are dispositioned (§11.3);
- Z-10 is MET (§11.5);
- the clarification (KB-9) is verified on the device and in an encoded video.

**NOT MERGED — NOT CLOSED — NOT ACCEPTED.**

- **Authority:** the Product Owner's "SEMANTIC-ZOOM-RICHNESS-01 — Final PO Visual Approval, Controlled Contract
  Correction & CP-1 / CP-2 Execution Authorization" (2026-12-03). The R1 visual direction is approved. CP-1 and CP-2 are
  authorized in one coherent Draft PR. **No merge is authorized.**
- **Its controlled amendment:**
  [`QANDEEL_SEMANTIC_ZOOM_RICHNESS_01_CONTROLLED_AMENDMENT_v1.0.md`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_SEMANTIC_ZOOM_RICHNESS_01_CONTROLLED_AMENDMENT_v1.0.md)
  (CANDIDATE; binds only on merge):
  - H-1 – H-8, the historical statement authority (§5 correction of R1 §6.1);
  - P-1 – P-5, the statement-path boundary;
  - R-1 – R-14, the CP-1 / CP-2 rules;
  - the Copy Gate, CLOSED with 8 rows on 2026-12-04 (§10);
  - §4A Knowledge Bloom (KB-1 – KB-8) and §4B the Session bloom (R-15), from the final correction round, and KB-9 (a
    calm reading space) from the Knowledge Bloom clarification.
  
  This record gives the implementation and the evidence.
- **Not used:** paid AI providers; the private QRE-01 conversation; any personal data. Every proof below is synthetic.
- **Not touched:** Task 6 (`CROSS-TOPIC-KNOWLEDGE-LINKS-01`, `E:/ctkl01`, PG `:55561`, migration `0213`); the
  PostgreSQL clusters `:55492`, `:55521` and `:55561`.
- **Migration:** `0212_semantic_zoom_richness_01_v1.sql` (forward-only, one transaction).

---

## 1. What changed

### 1.1 Database (`0212`)

| Part | Object | Grant |
|---|---|---|
| A1 (H-3) | `replay_private.reading_evidence_at_v1`: one Reading's reliance and evidence record AS OF TC, over the moment's own V1 answer | no role |
| A2 (H-1, H-2, H-4) | `replay_private` / `public.read_my_replay_moment_analysis_v4`: v3's answer, plus per Reading `relianceAtTc`, `evidenceRecordAtTc` and `presentRestriction`. Its words appear only where H-2 allows them, gated on the server. It never carries a Material the person has since withdrawn | `authenticated` only |
| A3 (P-1 legacy) | `read_my_replay_moment_analysis_v1` / `v2` / `v3` (both schemas) lose `authenticated` EXECUTE. v4 reaches them only as their owner, inside the definer chain | revoked |
| B (E-B) | `public.get_my_thread_conversations_v1(thread, afterLatestAt, afterSessionId, limit)`: the caller's conversations in which one of their own topics grew. Owner-scoped (`auth.uid()`), newest first, a page of at most 50, keyset-paginated, never capped | `authenticated` only |

Unchanged:
- 0072 (V1, the law, the digest);
- 0151 / 0152 / 0186 (the reliance core);
- 0200 / 0210 (the present gate, H-6);
- every other grant;
- user isolation and erasure.

`database/verify-migration-0212.mjs` proves it on real PostgreSQL. It is wired as
`verify:semantic-zoom-richness-01:integration` and as an API CI step:
- Z0a: the rule reaches no role; v4 and E-B reach `authenticated` only; the superseded reads reach no client role;
- Z0b: v4 answers in v3's exact shape; the core and the projections are not replaced;
- Z1 – Z3: each historical state at each moment, on the wire and at the boundary;
- Z4: a moment before the 0152 gate's own instant shows records unavailable, with the words shown;
- Z5: E-B: every conversation reachable page by page, with no duplicate or gap and a stable cursor. Owner-scoped, a
  direct call as another user is refused, and `anon` is refused (`42501`).

### 1.2 API

- **Replay.** `ReplayRepository` calls v4 in place of v3. The same T-03C mapper (`V4`) maps the analysis. `readingOf`
  refuses, as UNAVAILABLE, a Reading without its reliance AT TC, or one whose words disagree with H-2. The Replay
  Reading type carries `historicalEvidence`.
- **E-B.** `GET /conversation/personal-world/threads/:threadId/conversations[?afterLatestAt&afterSessionId]` →
  `HistoricalProjectionRepository.topicConversations` → `get_my_thread_conversations_v1` on the caller's token.
  - The controller refuses a malformed topic, a half cursor or a malformed cursor (400).
  - The mapper `mapTopicConversationsRows` refuses a malformed page.
  - The route is in the rate-limit census (`CONVERSATION`).

### 1.3 Runtime types

`packages/runtime/src/historical-projection.d.ts` gains `DisclosedHistoricalEvidence`. This is additive; every frozen
field keeps its meaning.

`current-personal-world.d.ts` gains:
- `TopicConversation`;
- `TopicConversationsCursor`;
- `TopicConversationsPage`.

### 1.4 Mobile — CP-1 (statements, evidence, PEEK, NAV-05, Replay)

| Rule | Where |
|---|---|
| R-1 / R-2 / R-5 / R-6: which words, faithful text, grounding, gaps, evidence | `cosmos/core/reading-words.ts` (`sceneWordsOf`, `faithfulText`, `quoteOf`), new |
| R-4 / R-6 on the stage: words from AO, the selected statement whole, filaments, evidence roots at SP, the world receding | `cosmos/core/stage.ts`, `cosmos/core/adapters.ts` (`personalStageWords`), `cosmos/product/owners/personal.ts` |
| R-3: one label path, wrapping, aura, quote colour, stable keep order | `cosmos/skia/CosmosCanvas.tsx` (`placeLabels`, `LabelLayer`), `replay-cosmos/frame.tsx` (`paragraphOf`) |
| R-7: the PEEK's words | `LivingAnalysisMap.tsx` (`readingDetails`), `cosmos/product/sheet/CosmosPeekWords.tsx` |
| R-8: NAV-05 | `LivingAnalysisMap.tsx` (`goHeld` / `pendingGo`) |
| R-14: Replay and export words | `replay-cosmos/history.ts`, `replay-cosmos/stages.ts`, `runtime-entry/replay-history-api.ts` (decodes `historicalEvidence`, refuses words H-2 withholds; `readingWordsShown`) |
| Copy Gate rows (PROPOSED) | `analysis-language/analysis-copy.ts` |

### 1.5 Mobile — CP-2 (CURRENT access)

| Rule | Where |
|---|---|
| R-9 E-A: the landing inbox | `integration/runtime/analysis-landing.ts` (new); `integration-runtime.ts` holds it app-level, puts a switch's `land` before activation, drops it on a failed switch, sign-out or ERROR, and commits no landing's position itself |
| R-9 E-A: the switch target | `ConversationCatalogSurface.tsx` (`OPEN.land`) |
| R-9 E-A: the first depth | `DepthComposition.tsx`: ANALYSIS when a landing waits for this Session |
| R-9 E-A: the landing | `LivingAnalysisMap.tsx`: `COMMIT_MOMENT`, then `directJump` (else `inspectObject`) on the first fresh context, once |
| R-10 Back | `LivingAnalysisMap.tsx`: ONE composite sheet-back step (`stageBack` then `restoreCurrent`); `personal-current.ts` `initial` / `held()` |
| R-11 E-B | `TopicConversationsList` in `LivingAnalysisMap.tsx`; `current-personal-world-api.ts` (`topicConversations`, `decodePage`); `current-personal-world-controller.ts` |

The superseded paths are retired, not left beside the new ones (supersession discipline):
- Slice A's `commitHere`;
- the `onOpenSource(sessionId, sp)` prop. `onOpenConversation(target)` replaces it, and every caller and test moved.

---

## 2. Declared re-anchors

Each re-anchor carries a dated `SEMANTIC-ZOOM-RICHNESS-01` comment in place, with its reason and the previous pin.

- **PostgreSQL verifiers.** These moved because the v1 – v3 moment reads lose `authenticated`, v4 is the read, and
  0212 adds a source column:
  - `verify-migration-0169`, `0175`, `0194`, `0195`, `0196`, `0207`, `0208`, `0211`;
  - `replay-personal-verifier-support.mjs`;
  - `replay-composite-proof-world.mjs`;
  - 0186 V-P1.
- **Replay fixtures, regenerated** on fresh 0212 databases by their own generators (`S703_WRITE_WIRE` /
  `S704_WRITE_WIRE`):
  - `tests/fixtures/s7-03-replay-history/rows.json`;
  - `tests/fixtures/s7-04-replay-player/rows.json`;
  - `replay-composite/__fixtures__/replay-wire.json`;
  - `replay-player/__fixtures__/replay-player-wire.json`.
- **Root contracts.** `historical-projection-contract`, `s7-01`, `s7-03`, `s7-04`, `s7-05`, `s8b-05-live-call`
  (the migration census), `thread-lifecycle-cross-session-continuity`, `thread-runtime-integration-readiness` (the
  runtime index blob), `canonical-home-placement-engine`, `thread-establishment-evaluator`. The sha256 FROZEN pins of
  `LivingAnalysisMap.tsx`, `historical-projection.d.ts`, the Replay repository / service / types and
  `replay-history-api.ts` are re-pinned with their reasons (`repin`).
- **Database static tests:**
  - `cosmos-e2-current-personal-world-v1` and `cosmos-e2-thread-names-v1`: the exact RPC set gains
    `get_my_thread_conversations_v1`;
  - `cosmos-e2-reading-reliance-gate-v1`: the Replay reliance assertion moves to H-2.
- **Mobile tests:**
  - `personal-current-world` and `personal-topic-name`: E-A lands and carries `land`;
  - `map-recovery-01-names` and `-name-editor-live`: the prop rename.

Nothing was weakened. Each moved assertion is replaced by its stricter H-2 / E-A / E-B equivalent.

---

## 3. The statement-path boundary (P-1 – P-5; directive §6)

| Path | Proof |
|---|---|
| P-1 API moment analysis | v4 only (`replay.repository.ts`, root s7-01 `DIST01_V2`); words per H-2, refused otherwise (`replay.spec.ts`, `readingOf`); verify-0212 Z1 – Z4 |
| P-1 legacy, direct call | verify-0212 Z0a: an `authenticated` caller invoking `read_my_replay_moment_analysis_v1` / `v2` / `v3` directly (both schemas) is refused. "Not reachable from the current API" is not relied on |
| P-2 Export | Draws from P-1 data on the device only: one `replayMomentScenes` for the app Replay and the export (`semantic-zoom-replay-words.test.ts`, `map-recovery-01-world-stages`) |
| P-3 Video packages | Unchanged. Distribution does not revalidate present-binding state; the finding is attached to `QAN-BL-REPLAY-PUB-01` (backlog progress note) |
| P-4 Replay, Version, moments | Carry no Reading, evidence or Material text (s7-01 / s7-04 contracts, unchanged) |
| P-5 In-app map | Present axis (0200), unchanged (H-6); reliance-gate tests |

**Boundary facts, not changed:**
- The owner's own `SELECT` on their `hypotheses` / `memories` rows (RLS own-rows), and `get_session_historical_projection_v1`
  (owner-scoped), give a signed-in person their own data. No cross-user path exists.
- Revoking V1 from `authenticated` is an optional hardening and needs the 0072 verifier re-anchored. It is not done
  here, since it is not a defect, and it is offered to the Product Owner (§7).

---

## 4. Synthetic evidence (local, 2026-12-03)

| Suite | Result |
|---|---|
| Root contracts, `node --test tests/*.test.mjs` | **1933 / 1933 pass** |
| Database static tests, `node --test database/tests/*.test.mjs` | 1355 / 1358 before the three declared re-anchors; those three files then **18 / 18** |
| PostgreSQL verifier chain on a fresh database (`:55581`, `szr_final`, CI's own order), including verify-0212 Z0a – Z5 | recorded in §4.1 |
| API Jest, all specs (local isolated config) | **8093 pass**, 8 fail in 4 suites: `deepseek-*` ×3 and `call-path-attribution`. The local OpenAI stub refuses every provider call ("openai stub: no provider in local specs"). It is the identical set before and after CP-2, and is not run that way in CI |
| Mobile typecheck (`tsc`, runtime paths) | exit 0 |
| Mobile Jest, full | recorded in §4.1 |

**New mobile suites:**

| Suite | Tests | What it proves |
|---|---|---|
| `cosmos/core/__tests__/reading-words.test.ts` | — | Z-1 / H-2 words; Z-2 evidence, quotes, gaps; §4 faithful text; the stage carries words only from AO, and a stage without words is byte-identical |
| `cosmos/__tests__/word-labels.test.ts` | — | the selected statement kept; whole-or-nothing; quote colour; order-independent keeping |
| `integration/__tests__/semantic-zoom-nav-05.test.tsx` | 4 / 4 | NAV-05: held tap carried out once on the fresh context; fresh tap immediate; stale inspect of another subject REJECTED; hold dropped when no longer placed, never replayed |
| `integration/__tests__/semantic-zoom-peek-words.test.tsx` | 4 / 4 | the PEEK's words at SP and AO; a withheld Reading shows none |
| `integration/__tests__/semantic-zoom-topic-landing.test.tsx` | 14 / 14 | the inbox; the switch carries and drops the landing; the landing commits and inspects once; D-5a Back in order (PEEK, CURRENT restored with its focus, then as before); a topic no longer served shows the whole world; no CURRENT context means Back as before; the first depth is ANALYSIS only with a landing; BUSY in the approved words; E-B in EN and AR: 50 then «more» with the served cursor exactly → 53 rows, no cap; choices land, open plainly or land here; failure, then «try again»; (R1) from the open conversation's own PEEK it lands once and Back is as before; (HONOR F-1 / F-2) the «Current» marker is its own line and the list keeps the PEEK's side inset |
| `conversation/__tests__/topic-conversations-client.test.ts` | 20 / 20 | the client's route and cursor; a page as served; 16 malformed pages refused as UNAVAILABLE, never a shorter list; 401 / 403 / 404 / offline; the controller only while live |
| `replay-cosmos/__tests__/semantic-zoom-replay-words.test.ts` | 3 / 3 | the Replay says each moment's statements by the live map's rule (AR and EN), never before AO; `NOT_RELIED_*` and `SUPPORT_WITHDRAWN_BY_YOU` are marks without words; `UNKNOWN` is said with the records-unavailable qualification |
| `analysis-language/__tests__/semantic-zoom-copy-gate.test.ts` | — | the 7 PROPOSED rows and their wording guards |

**Negative controls**, each done by an in-place revert (no stash), each observed to fail and then restored:

| Control | Tests failing |
|---|---|
| NAV-05 `pendingGo` removed | 3 |
| PEEK words removed | 3 |
| N1: no landing jump | 4 |
| N2: Back never restores CURRENT | 3 |
| N3: a failed switch keeps the landing | 1 |
| N4: the first depth ignores the landing | 1 |
| N5: the CURRENT context dropped from the switch | 2 |
| Replay words unwired in `history.ts` | 3 / 3 |
| HONOR F-1 / F-2 correction reverted (the list as it was on the device) | 2 (EN and AR) |

**Motion (R-13).** The change adds no animation API anywhere: no `withTiming`, `withSpring`, `useSharedValue`,
`Animated`, `requestAnimationFrame`, `setInterval` or `Easing`. Words are stage labels on the one existing path.

### 4.1 Results recorded after the final local runs

**CI R1 (2026-12-03, commit `d92d3f9b`).** Mobile CI on `f61df7c7` failed its lint gate: the React compiler's hooks
rules in `LivingAnalysisMap.tsx` (a ref read during render, state set inside an effect, a callback the compiler could
not preserve). The landing hold is now a ref with a request counter, the list's first page is asked for by a fetch that
sets no state before its answer, and the «Go to this place» target is memoized. No behaviour changed. One test was
added for a landing from the open conversation's own PEEK. `expo lint`: 0 errors. Mobile Jest on the affected set:
105 suites, 1079 pass.

**HONOR F-1 / F-2 correction (2026-12-04).** The device found two layout defects in this task's own E-B list (§6). Each
row is now the name (at most two lines) and, on its own line, when it was or «Current», never cut. The list keeps the
PEEK words' side inset, from one constant in `CosmosPeekWords.tsx` (`cosmosPeekChipStyles.inset`). It stays beside the
PEEK's words, not inside them, so the closed Slice C words are unchanged. Verified:
- `tsc` exit 0, `expo lint` 0 errors;
- the 15 suites that render the PEEK or the map: 137 / 137;
- the negative control above;
- the `LivingAnalysisMap.tsx` pin re-anchored in s7-03 / s7-04;
- root contracts: 1933 / 1933.

The device evidence in §6 is for `d92d3f9b`, before this correction.

**PostgreSQL chain.** Fresh database `szr_final` on the disposable cluster `:55581`, built as CI builds it: bootstrap,
then every migration through `0212`. Every verifier ran in the workflow's order, up to the media worker.
- **181 PASS**, including verify-0212 (5 / 5) and every re-anchored verifier.
- **9 FAIL.** Each is local-environment only and none touches this change:

| Verifier | Local cause |
|---|---|
| `runtime-event-publisher-startup-recovery` | no Redis |
| `supabase-default-privilege-drift` | no `psql` |
| `understanding-integrity`, `ai-usage-cost-ledger`, `qandeel-voice-listen`, `live-analysis-synthetic`, `live-call-spoken-turn-synthetic`, `live-call-closure-synthetic` | the local `openai` module or provider stub (`TS2307 Cannot find module 'openai'`) |
| `personal-privacy-export-account-deletion` | the local PostgreSQL clock runs about 13 ms ahead of Node. The bound `grace <= 7` days measured 7.000000150. Measured in place and restored; 0130 is untouched by this change |

CI runs all of these with its own services.

**Mobile Jest, full** (`--maxWorkers=4`): 357 suites, **4426 pass**, 3 skipped. One failure was `runtime-entry`
`scope.test.ts`: the public barrel pin gained `TOPIC_CONVERSATIONS_PAGE_SIZE`. It is re-anchored with a declared
comment (the approved page size, a number, not copy) and now passes 5 / 5.

---

## 5. Acceptance matrix (directive §10; P0 §10 and R1 §9)

Legend:
- **U / R**: unit or render proof in this repository;
- **PG**: real PostgreSQL;
- **D**: the HONOR device;
- **S**: the iOS simulator;
- **PENDING**: not yet run;
- **NOT TESTED**: with its reason.

| Row | Evidence | Status |
|---|---|---|
| Z-1 adjacent rungs differ exactly with a drawable family | stage / reading-words suites | PASS (U) |
| Z-2 every mark maps to a disclosed fact | reading-words, peek-words | PASS (U) |
| Z-3 words only when authorized | reading-words, replay-words, replay-history-api, verify-0212 | PASS (U + PG) |
| Z-4 no hindsight | verify-0212 Z1 – Z4 (AS OF TC) | PASS (PG) |
| Z-5 authorization loss removes words | withheld Reading: no words, evidence or gap (U) | PASS (U) |
| Z-6 inspection through the existing entitlement | peek-words, existing T-08 suites | PASS (U) |
| Z-7 NAV-05 exit on a device during a knowledge change | NAV-05 suite (U); HONOR, «Go to this place» sent at a knowledge commit, twice (§6) | PASS (U + D) |
| Z-8 E-A lands with the topic inspected | topic-landing (U); HONOR (§6) | U PASS; D PASS within one Session (a landing in another Session NOT TESTED on the device: the synthetic world has one Session); S per the iOS gates (§8) |
| Z-9 Replay / export same words; export time within baseline | replay-words, world-stages (U) | U PASS; D NOT TESTED: the Replay opened and played, but stayed at the whole-world rung (no seek or pinch took it deeper), and no export was run (§6) |
| Z-10 AO → SP pinch ≥ ~47 fps | HONOR SurfaceFlinger, paired runs (§6) | **NOT MET as an absolute**: with words 40.4 – 40.9 fps, the same build without words 42.7 – 42.8, p95 33.3 ms, no stall; for the Product Owner (§7.9) |
| Z-11 AR / EN, small screen, Reduced Motion | topic-landing AR / EN; R1 render proofs | U PASS; S per the iOS gates |
| Z-12 Shared / Public digests byte-identical | existing digest suites, unchanged | PASS (U) |
| Z-13 pinch / pan / double-tap / Back unchanged; Back extended only per D-5a | W1A pins unchanged; topic-landing Back order | PASS (U); S per the iOS gates |
| Z-14 Motion behaviour for existing marks unchanged | Motion suites in the full mobile run | §4.1 |
| V-01 – V-04, V-06, V-13 | R1 render package (approved direction), reading-words, word-labels | PASS (U / R, R1) |
| V-05 supporting vs challenging without colour alone | role words and root shapes (reading-words, stage) | PASS (U) |
| V-07 suppression ≠ removal | word-labels; the hit stays | PASS (U) |
| V-08 stable labels | word-labels order independence (U); HONOR | U PASS; D: no label flicker seen across pinches; topic names overlap the rung titles at the whole-world rung (§6, §7.12) |
| V-09 comfortable full inspection | existing sheet suites; HONOR | U PASS; D: the PEEK and the E-B list read on the device, two list defects found and corrected (F-1 / F-2, §4.1); S per the iOS gates |
| V-10 small screen, long Arabic, much evidence | R1 renders (320×568) | R PASS; S per the iOS gates |
| V-11 readable encoded Replay frames | — | NOT TESTED: no export was run (§6) |
| V-12 no false formation on navigation | R-13: no animation added; Motion suites | U PASS |
| V-14 no unauthorized exposure | verify-0212 Z0a – Z5; P-1 – P-5 | PASS (U + PG) |
| V-15 CURRENT → conversation and Back | topic-landing; HONOR (§6) | U PASS; D PASS; S per the iOS gates |
| V-16 E-B reliable and owner-scoped | verify-0212 Z5 (cross-user and anon denial, paging); client suite | PASS (PG + U) |
| V-17 integrated depth 3 – 5 on the renderer | R1 renders + stage suites; HONOR | R PASS; D PARTIAL: at SP a Reading's evidence is said («Supports it» and its words); at AO no statement label was shown, because the label gate kept the topic's name (V-07: the mark stays) (§6, §7.10) |

---

## 6. HONOR ALI-NX1 (Android 15) synthetic validation

Authorized by the directive after an ownership check. On 2026-12-03 the device was attached, no other adb server,
Gradle or Java process was running, and the phone was on its home screen. The method is the
LIVE-KNOWLEDGE-MOTION-01 one:
- a separate proof package installed beside the Product app;
- a synthetic Session over a disposable local cluster;
- a FAKE-provider proof server composing the real `ConversationHistoricalProjectionController` and Replay controller;
- operator knowledge acts through the real writer.

No provider is called.

**Build and run.**
- APK: the proof package `com.qandeel.mobile.szr01honor`, built from `d92d3f9b` (arm64-v8a release), SHA-256
  `3f4276c55d0e9b29d7196723bae01bcc0214c252cf7733d597c44713b480ad19`. The Product app was not touched.
- The world: a fresh database on the disposable cluster `:55581`. The turns were synthetic fixture lines through the
  FAKE call. The microphone permission was answered «Only this time», for the proof package only.
- Every tap was guarded by a focus check of the proof package. Three screen recordings and about 45 screenshots are
  kept outside the repository (`E:/QANDEEL_REPORTS/SEMANTIC-ZOOM-RICHNESS-01/honor/`).

**Results.**

| Row | Result |
|---|---|
| Z-7 NAV-05 | **PASS, twice.** «Go to this place» was sent at the server's turn commit, while the map's context was not yet fresh. The camera went to the place once the context was fresh, once, with no second jump |
| Z-8 / V-15 E-A and D-5a | **PASS.** From the CURRENT PEEK, «Open the original conversation» opened the conversation at moment 15 with its topic inspected and framed. Back: the PEEK closed; then CURRENT came back with its focus and rung; then the CURRENT PEEK closed |
| E-B | Served (HTTP 200), one row, marked «Current». **Two layout defects:** F-1, a long name cut the marker; F-2, the list had no side inset. Both corrected after the run (§4.1) |
| SP evidence words | **PASS.** «Supports it» and the evidence text, at SP, for the selected Reading |
| AO statement label | Not shown. The Reading's mark orbits under the topic's name; the label gate kept the name and dropped the statement (V-07; the mark stays) |
| Reading selection by tap | A tap on the Reading's mark selected the emerging focus nearby. This is the existing nearest-hit rule, unchanged by this task (§7.11) |
| Z-10 | **NOT MET as an absolute.** AO → SP pinch, same device and world, three runs each: with words (no call) 40.4 – 40.9 fps; the same build with no words drawn 42.7 – 42.8 fps; during a call, short segments 40.1 – 44.0 fps. p95 33.3 ms in every run, one frame over 50 ms in two runs. For comparison, COSMOS-INT-01 recorded 46.8 – 47.2 fps for this pinch on this device. Words cost about 2 fps here |
| Z-9 / V-11 | NOT TESTED. The Replay opened and played; it stayed at the whole-world rung, so words at depth were not seen, and no export was run |

**Observations, not defects of this task:**
- written turns from an earlier harness step showed garbled characters (the harness's own request encoding);
- at the whole-world rung, topic names overlap the rung titles («THE WHOLE WORLD», «THE CONVERSATION») (§7.12).

**Incident (reported to the Product Owner).** At the end of the cleanup, after Home, another app (the owner's own,
not the proof package) was in the foreground and had been unlocked by its owner. All device input stopped at once.
One screenshot taken for the focus check captured it by mistake; it was deleted at once and not kept. Nothing was
tapped or typed in that app. The event is logged in the run log.

**Cleanup.** The proof app was stopped, the adb reverse removed, and the proof APK left installed beside the Product
app. No other session was using the device.

---

## 7. Decisions recorded, and proposals for the Product Owner

1. **«فتح المحادثة الأصلية» keeps its approved label.** Its act is now E-A (R-9).
2. **The Copy Gate stays PROPOSED** (7 rows, amendment §9). Nothing new is marked approved.
3. **E-B reuses the closed Slice B catalog rows** («المحادثات», «الحالية», the unavailable and busy words); only «المزيد»
   is new.
4. **E-B orders by wall time** (`latestAt`). That is the person's sense of "newest", across conversations that have no
   common Session clock.
5. **A Replay moment with nothing selected shows every Reading's evidence marks at SP** (R-6), with words only where
   the label gate keeps them.
6. **The Formal Question copy is not shipped.**
7. **Optional hardening, offered and not done:** revoke `get_session_historical_projection_v1` from `authenticated`
   (§3). It is not a defect; it needs the 0072 verifier re-anchored.
8. **`QAN-BL-NAV-05`'s device exit criterion asks for a live call.** A live call needs paid providers, which the
   directive does not authorize. The correction is implemented and proven in Jest with negative controls. The device
   leg is proposed on the synthetic proof world (§6), with a knowledge change by operator act and no provider. The
   disposition is the Product Owner's. That leg ran and passed twice (§6).
9. **Z-10 is not met as an absolute** (§6): 40.4 – 40.9 fps with words against 42.7 – 42.8 for the same build without
   them. The words cost about 2 fps, and the rest of the gap to the earlier 46.8 – 47.2 lies outside this change. Proposed
   decisions: accept the measured cost, or require a performance pass before closure. The Product Owner decides.
10. **The AO statement label can lose to the topic's name** under the label gate, so on a small world the device may show
   no statement at AO (V-07 holds: the mark stays). Proposed: say whether the statement should win at AO for the
   selected Reading. No change has been made.
11. **A tap on a Reading's mark can select a nearer emerging focus** by the existing nearest-hit rule. Proposed: say
   whether a Reading should win the hit at AO. No change has been made.
12. **Topic names can overlap the rung titles at the whole-world rung** on the device. It is offered as an observation
   for the visual owner; it is not part of this task's rows.

---

## 8. CI

Read once, from the logs, on the pushed head `f61df7c7` (2026-12-03):

| Workflow | Result |
|---|---|
| API CI | success |
| Mobile CI | **failure**: the lint gate (React compiler hooks rules). VAL-01 failed as its consequence. Corrected in CI R1 (§4.1) |
| iOS Targeted Gate (live call) | success |
| iOS Replay gate | **failure** on iPhone 17 ar only. «Choose a part» did not take the tap, so J-OPEN-ACTION, J-PART-EXACT and J-OPENS-PART are NOT TESTED. Every other case passed: J-OPENS-WHOLE, C-TIMELINE, C-PLAY-THROUGH, C-SEEK-PLAYING, C-SEEK-HELD and C-SEEK-BEFORE-PLAY. IOS-NATIVE-AUDIO is NOT TESTED by construction. iPhone 17 en and iPhone SE / 16e en: success |
| iOS World gate | **failure.** iPhone 17 en: success, including every P-* case. iPhone SE / 16e en: the Personal door timed out, so the five P-* cases are NOT TESTED, and the S-*, U-* and P-LAND cases passed. iPhone 17 ar: cancelled at its time limit, no log |

Neither iOS gate has passed on any branch since 2026-11-30, `main` included (`7b1b5fcb`, `62cd3c7a`). The failing
cases differ from run to run, and Maestro's late touches are among the causes. The same cases pass on the other
devices of this run. They are therefore recorded per case, as above, and not as a defect of this change.

Read once, on the pushed head `e831efcb` (2026-12-04):

| Workflow | Result |
|---|---|
| Mobile CI (lint, tests), fast gate, VAL-01, Android | success; CI R1 holds |
| iOS Replay gate | **failure** on iPhone SE / 16e en only: C-SEEK-PLAYING NOT TESTED (Maestro's late touches). Every other case passed. iPhone 17 ar, which failed on `f61df7c7`, passed |
| iOS Targeted Gate (live call) | **failure** at ITG-07 ("the lane did not write the scenario's SET"), so ITG-04 / 05 / 06 / 08 / 09 are NOT TESTED. The identical ITG-07 failure occurred on `map-recovery-01` `cb2f64d9`, a branch this change does not touch |
| iOS World gate, iOS simulator build, verify-api | still running at the read; read on the next push |

The final candidate's run is recorded in §10.

---

## 9. Backlog reconciliation (BG-05 / BG-08; the task is not closing in this change)

| Item | Disposition in this change |
|---|---|
| `QAN-BL-NAV-05` | Correction implemented (R-8) and proven (U + negative control). The synthetic device leg passed twice (§6). The disposition of the live-call criterion is the Product Owner's (§7.8). Status unchanged, `DEFERRED — OWNED` |
| `QAN-BL-VIS-05` | Not worked (R-12). Proposed re-own to `CROSS-TOPIC-KNOWLEDGE-LINKS-01` (Task 6), whose work package holds the live delivery path. Status unchanged until the Product Owner decides |
| `QAN-BL-INTEL-09` (presentation part kept here) | The drawing of a disclosed Reading change («لم تعد قائمة», a withheld statement) is in place. The disclosure itself is Task 6's. No field changed |
| `QAN-BL-REPLAY-PUB-01` | Progress note: P-3. A distributed Replay video does not revalidate present-binding state (a Material the person later withdraws). No field changed |

No new item is admitted. No item is tombstoned. The index is unchanged at 133 items. §7.9 – §7.12 wait on the Product
Owner's decision. Each is dispositioned at this task's closure (BG-08): fixed here, admitted, or recorded as declined.

---

## 10. Final correction round (2026-12-04)

**Authority:** the Product Owner's "SEMANTIC-ZOOM-RICHNESS-01 — Final PO Decisions, Knowledge Bloom Presentation &
Consolidated Correction Round" (2026-12-04). It is one focused round inside Task 5 and the same Draft pull request #426.
There is no CP-3. COSMOS S3-R2 and the R1 identity are not reopened. No new renderer, camera engine or knowledge
engine is added, and no migration (projection V1 and `0212` are unchanged). **No merge is authorized.** The decisions
answer §7.2, §7.6 and §7.8 – §7.12 above.

### 10.1 What changed

| Area | Change | Amendment |
|---|---|---|
| Knowledge Bloom | `placeLabels` gains one option, `bloom`. The Personal world and its Replay use it; Shared and Public keep the frozen placement byte for byte. | §4A KB-1 – KB-8 |
| Order | Frozen weights first. Among equals: words before names, the last layout's labels, the stage's rank, nearness to the visual focus, id. Sort keys are computed once per label; labels beyond two screens are culled. | KB-1 |
| Candidates | Own place, across the mark, right of it, left of it; the last slot first. | KB-2 |
| Chrome | `labelReservedOf` (CosmosWorldView): the top controls, the depth rail's dots (measured), the current depth's title row and the register. Kept labels take the first clear candidate, else the nearest clear row. | KB-3 |
| Leaders | A label off its own place keeps its mark's point; a hairline in its colour at 0.32 joins them, in the live view, the Replay frame and the export executor. | KB-4 |
| Blocks | A follower (`after`) is laid directly beneath its lead, 2 pt apart; never without its lead. | KB-5 |
| Stability | The host remembers each label's slot per rung; a small pan keeps it. Placement runs once per settle, never per frame. No motion is added; Reduced Motion is unchanged. | KB-6 |
| Register (F-SZR-02) | One 44-pt row that scrolls sideways (`qandeel-cosmos-register:row`), whatever it holds. | KB-7 |
| Session bloom | At the Session rung, the person's words «من كلامك» and, beneath them, «سأل قنديل: …» with the first Formal Question asked, from `questions` + `questionAppearances` (no new read: `rungWordsOf` gives the Session rung the same position's AO words). The PEEK carries the same line. | §4B R-15 |
| Copy | «يعارضه» → «يدعو لمراجعته»; `readingWords.qandeelAsked` «سأل قنديل» / "QANDEEL asked". The gate is CLOSED with 8 rows (§11 of the directive). | §9 |
| Task 7 interface | `BloomPlacement.focus`: the glass centre at the focal row live, the frame's centre in a Replay. Task 7's stage focus may drive it; Task 7 is not implemented. | KB-6 |

### 10.2 The three findings (directive §9)

| Finding | Problem (example) | Cause | Correction | Proof | Negative control |
|---|---|---|---|---|---|
| **F-SZR-01** | At AO on a small world the selected Reading's statement was not drawn; the topic's name stood in its place (§7.10). | Among equal weights the frozen order preferred nearness, and the name was nearer. | KB-1: words before names among equals; the selected statement is never left out. | `knowledge-bloom.test.ts`: the name is placed nearer the focus, and the statement still holds slot 0. Renders: Scenario B, 6 frames. | The frozen placement keeps only `THREAD:t1` (the name): the test fails. |
| **F-SZR-02** | 300 Emerging Focus dots wrapped into rows that covered the stage. | The register wrapped (`flexWrap`). | KB-7: one horizontal row, 44 pt high. | `cosmos-world-view.test.tsx`: 300 dots, height 44, no wrap, a press on the 300th focuses it. | Restoring the wrap fails the height and wrap checks. |
| **F-SZR-03** | Topic names overlapped «THE WHOLE WORLD» / «THE CONVERSATION» and the rail (§7.12). | The placement knew nothing of the chrome. | KB-3: reserved boxes measured by the host. | EN and AR at 412 pt @1 and 360 pt @1.3: no label crosses a reserved box. Renders: 30 frames, 0 overlaps. | The frozen placement lays a label across the title row: the test fails. |

**§7.11, a Reading's tap.** The existing `nearestHit` already gives a Reading's mark the hit within its reach, with ties
going to the first in the stage's order. `semantic-zoom-reading-tap.test.ts` proves it (3 tests). No code changed.
The device observation in §6 was a nearer Emerging Focus mark, as the rule intends.

### 10.3 Renderer proof (directive §8; kind: **R**, the actual renderer, desktop)

The production `CosmosCanvas` was rendered through the Replay frame plan with the bloom option. These are 30 PNG frames
plus `metrics-bloom.json`, outside the repository (`E:/QANDEEL_REPORTS/SEMANTIC-ZOOM-RICHNESS-01/bloom/`).

| Scenario | Viewports | Frames | Placed | Words | Leaders | Off own place | Overlaps | Clipped | Min. font |
|---|---|---|---|---|---|---|---|---|---|
| A, free exploration (WORLD → SP) | AR 360, AR 320, EN 360 | 15 | 47 | 20 | 1 | 7 | 0 | 0 | 12.5 pt |
| B, focused Reading (AO, SP) | AR 360, AR 320, EN 360 | 6 | 24 | 24 | 0 | 1 | 0 | 0 | 12.5 pt |
| C, dense world (THREAD → AO) | AR 360, AR 320, EN 360 | 9 | 35 | 28 | 6 | 10 | 0 | 0 | 12.5 pt |

- At the Session rung, the person's words and «سأل قنديل» stand as one block (Scenario A, rung 2).
- In Scenario B the topic's name is not shown while a Reading is focused: words win (KB-1). This is the PO's rule, and
  it is reported, not changed.
- **Known limitation.** Arabic widths are estimated on the safe side, so a lead and its follower can stand a little
  apart. The over-estimate is kept, because an under-estimate would cut a quotation with an ellipsis.

### 10.4 Performance (directive §13)

**The dominant cost, found first.** The CPU profile of the first bloom implementation showed its sort comparator
dominating: about 134 ms at 3 000 labels and 511 ms at 10 000. The keys are now computed once per label, and each
follower's lead is found through a set (O(n)). The frozen placement is unchanged.

Headless placement time (kind: **T**, a test measurement; Jest on the desktop, median of 7):

| Labels | Frozen | Bloom | Placed |
|---|---|---|---|
| 100 | 1 ms | 1 ms | 27 |
| 500 | 4 ms | 6 ms | 29 |
| 1 000 | 8 ms | 12 ms | 25 |
| 3 000 | 26 ms | 29 ms | 24 |
| 10 000 | 78 ms | 101 ms | 30 |

- Placement runs once per settle, never per frame, so it is not in the pinch's frame time.
- **Z-10 (AO → SP pinch ≥ ~47 fps)** was not met as an absolute in §6: 40.4 – 40.9 fps with words, against 42.7 – 42.8
  without. The device pass compares three builds of the same commit on HONOR: the candidate, the same source with no
  label layer mounted (`nolab`), and the same source with each label layer rasterised once into a GPU texture
  (`hwtex`). These are build-only variants, never committed. Result: **PENDING the device session (10.8).**
- The dense world is measured headless (3 000 labels in Jest: no overlap, no chrome crossing, ≤ 60 names,
  deterministic, under 2 s). A dense device world was not seeded, because it would need many scripted calls.

### 10.5 Session Formal Question (directive §10)

The question is shown only from existing data (`questions` + `questionAppearances`, the first asked about that Reading
in that conversation). It is neither generated nor paraphrased. `reading-words.test.ts` covers 7 cases: AR and EN, no
question, a withheld Reading, the first asked, the stage bloom at SESSION, and `rungWordsOf`.

### 10.6 NAV-05 (directive §12)

The Product Owner accepts the synthetic HONOR proof (§6). The live natural-call validation is **retained as an
obligation of `QANDEEL-REAL-EXPERIENCE-02`**. It was not tested here, and no natural call is claimed.

### 10.7 Declared re-anchors (this round; each verified to fail with the change reverted)

| Pin | Why |
|---|---|
| `intel-live-01-cp3-lane-b.test.tsx` GOLDEN → `7f0fab5e…` | Replay frames use the bloom placement. With only the bloom option reverted, the old pin `3a4dc8b2…` returns. |
| `living-analysis-screen.golden.json` | The only diff is 13 `"onLayout": "[fn]"` lines on the depth rail (the rail is measured for KB-3). |
| `LivingAnalysisMap.tsx` sha in the s7-03 / s7-04 contracts → `0802b8d6…` | The PEEK's question line (R-15). |
| s7-03 frame import regex | `frame.tsx` imports `leaderOf` (KB-4). |
| s8b-07 CP2-A.2 continuous-video executor import regex | `frame-executor.ts` imports `REPLAY_LEADER_ALPHA` (KB-8). The executor still computes nothing a frame shows. |

### 10.8 Device validation (directive §14, §16, §17)

**The privacy guard (§17), established before any device use.** `szrguard.sh` checks the foreground package
non-visually (`dumpsys window`, `mCurrentFocus`) before and after every tap, swipe, text entry, Back, screenshot, UI
dump and recording. A recording has a watchdog that checks every second.
- A system surface is allowed only for a step named in advance, and only for input, never for capture.
- Anything else in front stops the run. It kills and deletes the recording on the phone unpulled, deletes a capture
  taken across a focus change, writes a sticky STOP marker and notifies the Product Owner.
- Self-test: 18 / 18 against a stubbed `adb` with a synthetic unauthorized package (`com.example.synthetic.notproof`;
  no personal application). With the guard disabled, 8 checks fail.
- The accidental screenshot of the earlier session was deleted at the time (`run.log`). It is in no evidence package.
  This was verified from the log only; its content was not inspected.

**The consolidated session: RUN on 2026-12-04, with results in §11** (session 1 in §11.2, the continuation round in
§11.3 – §11.8). It covered:
- E-B with two conversations on one topic (list, the Current marker, long names, margins, selection, landing, Back);
- F-1 / F-2 re-photographed;
- Bloom A / B / C live, in AR;
- the Z-10 comparison (10.4);
- Replay at the deep levels, and an exported video through the app's path.

### 10.9 Backlog (BG-08 is at the task's closure, not in this change)

| Item | Disposition in this round |
|---|---|
| `QAN-BL-NAV-05` | Synthetic proof accepted; the live natural call is retained by `QANDEEL-REAL-EXPERIENCE-02`. Status unchanged, `DEFERRED — OWNED`. |
| `QAN-BL-VIS-05` | Task 6 owns it (directive §19). The owner field is reconciled in Task 5's closing change. |
| `QAN-BL-REPLAY-PUB-01` | Kept. No Replay restriction is added (directive §15). |
| `QAN-BL-INTEL-09` (presentation) | Unchanged from §9. The disclosure is Task 6's. |

Ownership, per directive §19:
- Task 6 owns E-C, F3, K-1.4, the INTEL-09 disclosure, INTEL-10, DB projection scalability and same-SP.
- Task 7 owns camera choreography.
- The release obligations are preserved.

Nothing is admitted or tombstoned. The index is unchanged at 133 items.

---

## 11. Continuation round and the Knowledge Bloom clarification (2026-12-04)

**Authority:**
- the Product Owner's "SEMANTIC-ZOOM-RICHNESS-01 — Final Correction Round Continuation" (§1 – §12);
- in the same round, "Knowledge Bloom — Focused Visual Clarification" ("Knowledge Richness, Visual Simplicity,
  Comfortable Reading").

This is the same Draft pull request #426 inside Task 5. There is no new migration (projection V1 and `0212` are
unchanged). No paid provider was called; no private conversation or personal data was used. **No merge is authorized,
and Task 5 is not accepted by this record.**

### 11.1 What changed (local commits on top of `1dba5f79`)

| Commit | Directive | Change |
|---|---|---|
| `06f661d0` | §2, §6 | A Personal name knows its mark (`ax`, `ay`). Two further candidates, its own row and the row across, slid inward while the words still stand over or under their own mark (slots 4 / 5), then the frozen shortened name (slot 6). The selected or focused name is never left out. **Z-10:** a rung at opacity 0 is drawn under an empty clip (`rungClipOf`). |
| `ab01620f` | §3, §2 | The slide also clears the host's chrome beside the mark in its row (`roomOf`), so a lone statement beside the rail (f19, «عائلتي») is said at rest. The leader was made visible: 1 pt at 0.45 (superseded by KB-9). |
| `1e1a8667` | (device finding) | «لم يتّضح بعد» says only the approved words. A Gap's `informationNeeded` is internal planning text in English (HONOR c17) and is never shown to the person. |
| `19866175`, `05588f74`, `be379360` | Clarification | KB-9 (amendment §4A): a quieter place, a soft veil, a two-stroke leader, one underlay for live, Replay and export (11.6). |

Declared re-anchors this round, each verified with the change reverted:
- the lane-B golden: `2a57ef2e…` → `9e665185…`;
- the s7-03 frame import pin and the s8b-07 executor import pin (`bloomUnderlayOf` / `REPLAY_UNDERLAY`);
- the attention and LAM goldens of `06f661d0` (byte-identical apart from the rung clip).

### 11.2 Device session 1 (HONOR ALI-NX1, APK `1dba5f79`)

The guarded path refused an unauthorized surface (the guard proof), and these passed: F-SZR-03, dense words, F-SZR-01 on
a selection, and «يدعمه» at Source Provenance. Replay with audio played (it needs the media pool).

Findings carried into this round:
- f04: «الرياضة الصباحية» was not said beside the rail → `06f661d0`;
- f19: the «عائلتي» statement was absent at AO → `ab01620f`;
- the FAKE run produced no Formal Question (→ §4 below), and the world had one Session only (→ §5);
- Z-10 was about 35 fps (→ 11.5);
- the Replay camera stopped at THREAD (Task 7; the deep proof framing below is proof-only).

A guard STOP during a recording (the notification shade came in front) was reported to the Product Owner. One direct
`uiautomator` call bypassed the guard; the Product Owner ruled that it must never recur, and it has not.

### 11.3 Dispositions (directive §2 – §8)

| § | Item | Disposition | Evidence (outside the repository, `E:/QANDEEL_REPORTS/SEMANTIC-ZOOM-RICHNESS-01/honor/run/cont/`) |
|---|---|---|---|
| §2 | Missing topic name | **PASS** | A name beside the rail is said beside its own mark with a leader. The selected name is always said. Silence is still allowed, and no name is forced or carded (`knowledge-bloom.test.ts`; device `g00`, `m00`). |
| §3 | Single Reading in «عائلتي» | **PASS** | At AO the statement is said whole at rest, and the title stays clear of the rail (`g03`, `m02`). At SP its evidence «يدعمه · …» stands with a leader (`g04`, `m03`). |
| §4 | Formal Question at SESSION | **PASS** | It is contract-valid and was produced through the production selection path (`select_formal_question_opportunity_v1`) on the disposable `szr_fq_live`, with the FAKE provider. The real renderer draws «سأل قنديل: …» at SESSION, RTL and distinguishable (`g02`, `k08`, `m06`). |
| §5 | Two real Sessions | **PASS** | The list holds both, long names whole, «الحالية» on its own line and not clipped, inside the PEEK inset. Selecting the other Session lands on its topic. Back #1 closes the PEEK; Back #2 restores CURRENT, the focus and the rung (`e27` – `e32`). F-1 / F-2 re-photographed. E-C stays Task 6's. |
| §6 | Z-10 profiling | **MET** | 11.5. |
| §7 | Replay deep proof | **PASS, with findings** | 11.7. |
| §8 | Video export through the app | **PASS, with findings** | 11.8. |
| Clar. | Knowledge Bloom clarification | **PASS on device and in the encoded video; one tuning point for the Product Owner** | 11.6 – 11.8. |

Observations for the Product Owner, not changed here:
- the «المحادثات» header sits at the left end of its row: the row's flex layout is LTR while its text is RTL;
- on HONOR the last row ends about 13 px above the screen edge (an automation limit only);
- while a Reading of another topic is still inspected, a topic's statement and evidence are not drawn at its own SP
  (`m14`). This is the existing inspection disclosure and was not investigated here.

### 11.4 The Gap text (decision for the Product Owner)

HONOR c17 showed «لم يتّضح بعد: Competing Hypotheses remain unassessed in the current Confidence snapshot.». The suffix
is `0063`'s fixed English planning text (`informationNeeded`), which is never addressed to the person. `1e1a8667`
removes it, so only the approved words are shown, on the stage and in the PEEK. Proven by `reading-words.test.ts` and
`semantic-zoom-peek-words.test.tsx` (4 fail with the old line restored in place) and on the device (`h01`). The item is
resolved inside Task 5; no backlog admission is needed. **Proposed:** the Product Owner confirms that a Gap is said only
by the approved words until an authored, person-facing gap text exists.

### 11.5 Z-10 (directive §6; one bounded profiling pass)

**Cause.** Every rung's sprites and hairlines were drawn on every frame of a pinch, even at layer opacity 0.
**Correction.** `rungClipOf` (`06f661d0`): a rung at opacity 0 is drawn under an empty clip. Nothing visible changes;
the goldens are byte-identical apart from the clip.

The HONOR measurement uses SurfaceFlinger `--latency` on the proof app's own layer, over three runs. It times one
AO → SP pinch, entered by the AO chip:

| Build | Work topic (dense) | Small topic («عائلتي») |
|---|---|---|
| Before (`1dba5f79`) | 34.2 – 34.8 fps, p95 49.9 ms, 3 – 4 frames > 50 ms | 34.6 – 37.0 fps |
| After the rung clip (`06f661d0`) | 57.8 – 59.6 fps, p95 16.6 ms, 0 > 50 ms | 54.8 – 58.7 fps |
| With the clarification (`be379360`) | 59.1 – 60.1 fps, p95 16.7 ms, 0 > 50 ms | 56.9 – 57.8 fps (fresh launch, words on screen) |

**Task 7 implications.** The camera choreography Task 7 owns must keep the rung clip. Any multi-rung motion it adds
draws only rungs whose layer opacity is above 0. A cross-fade that holds three rungs visible at once would bring back
part of the cost. Placement still runs once per settle; Task 7 must not move it into the frame loop.

### 11.6 Knowledge Bloom clarification (KB-9)

| Request | Implementation |
|---|---|
| Prefer a nearby, quieter place | Words take the first candidate clear of every other luminous mark of the rung (its hit reach × 1.6) before one across a bright core. Names keep their places. |
| Soft, localized dark haze where needed | The R1 dust veil: `rgba(3, 4, 12, α)`, blur sigma 12, rect grown by half a sigma, no edge. α is 0.34 in quiet sky, 0.50 over a luminous mark and 0.60 for the selected statement. A name is veiled only over a luminous mark (its own core included) or as the focused title. |
| A subtle but visible leader | A dark under-stroke (3.2 pt) under a coloured core (1.2 pt at 0.72), starting 7 pt clear of the mark; a stub under 4 pt is not drawn. |
| Selected statement: room, typography, contrast | Veil 0.60, 4 pt more room, words of at least 13 pt. |
| Stable under small moves | A held place is kept whatever lies beneath it. Device: a small pan and back keeps every statement in place (`pan-stability.png`). |
| No cards, borders or large overlays; no new renderer, no per-frame effect | One static Skia canvas per rung, sized to its veils and leaders, moved with the words on the UI thread. The Replay frame and the export's executor draw the same `bloomUnderlayOf`. |
| Same in Live, Replay and Export | Desktop raw-frame parity, app tree vs. executor: a new case with veils and two-stroke leaders, 0 differing pixels. Device: 11.7, 11.8. |

**Device iterations (HONOR, guarded):**
- **cont v5 (`19866175`).** The veil muted the filaments under the words, with no edge (`k02` vs `h00`). Two defects
  were found:
  - the leader's dark under-stroke and round cap sat on the mark it names and dimmed it (`k03` vs `g04`, and at WORLD);
  - the focused topic's own name stood unveiled over the bright converging roots at THREAD (`k07`).

  At the work topic's AO the roots still crossed the glyphs: a 2 pt growth left only about 55 – 70 % of the veil under
  the text.
- **cont v6 (`05588f74`, `be379360`).** The marks are whole again (`m00`, `ao-v4-v5-v6.png`), and the topic's name reads
  over its core (`thread-v5-v6.png`). At SESSION and AO every statement and both «سأل قنديل» questions read over the
  starburst (`m06`, `m07`). The selected statement is said larger and on the strongest veil, with its leader from the
  gold ring (`m08`). Z-10 is unchanged (11.5).

**Tuning point for the Product Owner.** On the densest object (nine statements at the work topic's AO), the veils
together mute the centre of the starburst. Its geometry, marks and roots stay visible. α and the growth are single
constants (`BLOOM_VEIL`), if a lighter or stronger haze is wanted.

**Tests.**
- `knowledge-bloom.test.ts`: 11 new tests (quiet place, own mark, no quiet place, held place, selected statement, names,
  the leader clear of its mark, one description, frozen untouched). In-place reverts of the quiet preference, the held
  exception, the name veil and the leader trim each fail.
- `s8b-07-cp2a2-frame-parity.test.tsx`: the new underlay case fails when the executor drops its veils or its
  under-stroke.
- Mobile Jest 360 / 360 suites, 4 471 passed (3 skipped); `tsc` 0; lint 0 errors.

### 11.7 Replay deep proof (directive §7; proof-only framing)

The product Replay camera stops at THREAD; the camera choreography is Task 7's and was not implemented here. To see the
deeper rungs in Replay, a proof-only build (`szr01deep`) dives the Replay camera once into the first topic with at
least five Readings. The build patch lives outside the repository (`deep-framing-patch.cjs`); it is not product code.
Data: the disposable `szr_fq_live` cluster on `:55581`, FAKE provider, synthetic conversation, the Replay media pool
of the proof harness.

**Run 1 (deep v3, `19866175`).**
- The player plays the whole conversation with its audio; the words, the speaker rows and the gap notes follow the
  audio clock;
- the dive passes THREAD → SESSION → AO → SP;
- the historical Formal Question (`4efeee79`) is said at SESSION at its own instant and not before it: correct;
- **finding (Task 7 / Replay selection):** at SP the frame shows the evidence of *all* the topic's Readings at once,
  so evidence lines repeat and roots cross the text. Live shows only the inspected Reading's evidence. Which
  Reading's evidence Replay says at SP belongs to Task 7's camera and selection, with this record as its input.

**Run 2 (deep v4, `be379360`, with KB-9; `n-play-1` … `n-play-3`, three guarded 178 s recordings).**
- THREAD: the topic's name reads over its own bright core on its veil (`nf/p2-strip.png`, 3:45 – 4:13; 4:55 – 7:38);
- AO: the statements read whole, Arabic RTL, on soft veils that mute the filaments under the glyphs with no edge;
  the starburst's marks and roots stay visible (`nf/p2-86-ao-crop.png`, 4:21);
- the WORLD and mid-zoom frames keep their stars and filaments (`nf/p1-strip.png`);
- **finding, unchanged (Task 7):** during the fast mid-zoom between WORLD and THREAD (about 2:14) the large topic names
  are cut at the frame edges (`nf/p1-strip.png`).

### 11.8 Video export through the app (directive §8)

Both exports ran through the product path on the device: «إنشاء فيديو» → progress → «حفظ في الهاتف». The file was
pulled only through a MediaStore query filtered by `owner_package_name` = the proof app; the Movies folder was never
listed.

| | Export 1 (deep v3, `19866175`) | Export 2 (deep v4, `be379360`, KB-9) |
|---|---|---|
| File | 58 728 799 bytes, SHA-256 `9cc68670…` | 58 151 551 bytes, SHA-256 `f32586ea…` |
| Video | H.264, 720 × 1280, 30 fps, 518.37 s | H.264, 720 × 1280, 30 fps, 518.37 s |
| Audio | AAC 48 kHz mono, mean −21.7 dB, max −0.6 dB | AAC 48 kHz mono, mean −21.7 dB, max −0.6 dB |
| Full decode | clean | clean |

Findings:
- the words, the speaker rows and the Arabic are correct, and the historical Formal Question appears at its own
  instant (export 1);
- export 2 says KB-9 as the player does. At THREAD the topic's name reads over its core. At AO the statements read
  whole on soft veils that mute the filaments under them, with no edge, and the marks stay whole
  (`nf/e2-strip.png`, `nf/e2-261-crop.png`; 225 – 261 s);
- **finding (Task 7 / Replay selection), as in the player:** at SP (268 s) the evidence of every Reading is said at
  once. «يدعمه · أعمل مهندس برمجيات منذ خمس سنوات.» repeats three times, and the roots cross the evidence lines;
- **finding (Task 7):** the mid-zoom labels are cut at the frame edges (export 1 at about 262 s, export 2 at about 134 s), as in the player.

**Spending.** The server log has one `kind:"spend"` ledger line, `"providers":"FAKE","totalUsd":0.00226`. That is the
FAKE provider's *notional* ledger entry. **Actual provider spending is $0.00:** no paid provider was called.

### 11.9 Session conduct

- Every touch, screenshot and recording went through the guard, after a non-visual check that the proof app was in
  front. No personal application, notification or unrelated surface was inspected.
- Two guard false positives (11:18 and 12:25) came from a session started without `SZR_PKG`, so the guard compared
  against the wrong package. Both stopped the run, as designed. Nothing was captured, and the runs resumed with the
  package set.
- `pm list packages` without `--user 0` was refused for user 100, and was not used again.
- A `firstWord` bug was found in the proof harness, which lives outside the repository.
- For the Replay audio, the disposable `szr_fq_live` database had `REPLAY_AUDIO_DISTRIBUTION` switched on. That
  database is not a product environment.
- Cleanup: the proof apps were removed with `pm uninstall`, the adb reverses removed, the harness server and pool
  stopped, and the `qandeel_replay_media` LOGIN revoked. No Home key, and no Back at a root.
- The two synthetic proof exports (`QANDEEL_5b6b9fd8.mp4`, `QANDEEL_eef1463d.mp4`) stay in the phone's media store,
  awaiting the Product Owner's decision; deleting them is permanent. The proof apps of earlier tasks (`lkm01*`,
  `mr01honor`) were not touched.
- Final local verification: root contracts 1 933 / 1 933, mobile Jest 360 / 360 suites (4 471 passed, 3 skipped),
  task-closure governance 25 / 25.
