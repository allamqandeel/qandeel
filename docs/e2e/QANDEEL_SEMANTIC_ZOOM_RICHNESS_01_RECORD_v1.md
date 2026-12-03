# QANDEEL SEMANTIC-ZOOM-RICHNESS-01 — Semantic Zoom Richness: Implementation Record v1

**Task (2026-12-03):** `SEMANTIC-ZOOM-RICHNESS-01` (`RECOVERY-01` Task 5) — **CP-1 + CP-2 IMPLEMENTED — ONE DRAFT PULL
REQUEST FOR REVIEW AND CI — NOT MERGED — NOT CLOSED.**

- **Authority:** the Product Owner's "SEMANTIC-ZOOM-RICHNESS-01 — Final PO Visual Approval, Controlled Contract
  Correction & CP-1 / CP-2 Execution Authorization" (2026-12-03). The R1 visual direction is approved. CP-1 and CP-2 are
  authorized in one coherent Draft PR. **No merge is authorized.**
- **Its controlled amendment:**
  [`QANDEEL_SEMANTIC_ZOOM_RICHNESS_01_CONTROLLED_AMENDMENT_v1.0.md`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_SEMANTIC_ZOOM_RICHNESS_01_CONTROLLED_AMENDMENT_v1.0.md)
  (CANDIDATE; binds only on merge):
  - H-1 – H-8, the historical statement authority (§5 correction of R1 §6.1);
  - P-1 – P-5, the statement-path boundary;
  - R-1 – R-14, the CP-1 / CP-2 rules;
  - the Copy Gate, PROPOSED.
  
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
| `integration/__tests__/semantic-zoom-topic-landing.test.tsx` | 13 / 13 | the inbox; the switch carries and drops the landing; the landing commits and inspects once; D-5a Back in order (PEEK, CURRENT restored with its focus, then as before); a topic no longer served shows the whole world; no CURRENT context means Back as before; the first depth is ANALYSIS only with a landing; BUSY in the approved words; E-B in EN and AR: 50 then «more» with the served cursor exactly → 53 rows, no cap; choices land, open plainly or land here; failure, then «try again» |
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

**Motion (R-13).** The change adds no animation API anywhere: no `withTiming`, `withSpring`, `useSharedValue`,
`Animated`, `requestAnimationFrame`, `setInterval` or `Easing`. Words are stage labels on the one existing path.

### 4.1 Results recorded after the final local runs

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
| Z-7 NAV-05 exit on a device during a knowledge change | NAV-05 suite (U) | U PASS; D PENDING (§6) |
| Z-8 E-A lands with the topic inspected | topic-landing (U) | U PASS; D PENDING (§6); S per the iOS gates (§8) |
| Z-9 Replay / export same words; export time within baseline | replay-words, world-stages (U) | U PASS; D PENDING (§6) |
| Z-10 AO → SP pinch ≥ ~47 fps | — | D PENDING (§6) |
| Z-11 AR / EN, small screen, Reduced Motion | topic-landing AR / EN; R1 render proofs | U PASS; S per the iOS gates |
| Z-12 Shared / Public digests byte-identical | existing digest suites, unchanged | PASS (U) |
| Z-13 pinch / pan / double-tap / Back unchanged; Back extended only per D-5a | W1A pins unchanged; topic-landing Back order | PASS (U); S per the iOS gates |
| Z-14 Motion behaviour for existing marks unchanged | Motion suites in the full mobile run | §4.1 |
| V-01 – V-04, V-06, V-13 | R1 render package (approved direction), reading-words, word-labels | PASS (U / R, R1) |
| V-05 supporting vs challenging without colour alone | role words and root shapes (reading-words, stage) | PASS (U) |
| V-07 suppression ≠ removal | word-labels; the hit stays | PASS (U) |
| V-08 stable labels | word-labels order independence (U) | U PASS; D PENDING |
| V-09 comfortable full inspection | existing sheet suites | U PASS; D / S PENDING |
| V-10 small screen, long Arabic, much evidence | R1 renders (320×568) | R PASS; S per the iOS gates |
| V-11 readable encoded Replay frames | — | D PENDING (export) |
| V-12 no false formation on navigation | R-13: no animation added; Motion suites | U PASS |
| V-14 no unauthorized exposure | verify-0212 Z0a – Z5; P-1 – P-5 | PASS (U + PG) |
| V-15 CURRENT → conversation and Back | topic-landing | U PASS; D PENDING; S per the iOS gates |
| V-16 E-B reliable and owner-scoped | verify-0212 Z5 (cross-user and anon denial, paging); client suite | PASS (PG + U) |
| V-17 integrated depth 3 – 5 on the renderer | R1 renders + stage suites | R PASS; D PENDING |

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

**Status: PENDING.** The results are recorded here when the run completes.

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
   disposition is the Product Owner's.

---

## 8. CI

**Status: PENDING.** The pull request is pushed once and CI is read from its logs. The results are recorded here,
including the iOS World, Targeted and Replay gates (BG-10: PASS / FAIL / NOT TESTED per case).

---

## 9. Backlog reconciliation (BG-05 / BG-08; the task is not closing in this change)

| Item | Disposition in this change |
|---|---|
| `QAN-BL-NAV-05` | Correction implemented (R-8) and proven (U + negative control). The device exit is pending (§6, §7.8). Status unchanged, `DEFERRED — OWNED` |
| `QAN-BL-VIS-05` | Not worked (R-12). Proposed re-own to `CROSS-TOPIC-KNOWLEDGE-LINKS-01` (Task 6), whose work package holds the live delivery path. Status unchanged until the Product Owner decides |
| `QAN-BL-INTEL-09` (presentation part kept here) | The drawing of a disclosed Reading change («لم تعد قائمة», a withheld statement) is in place. The disclosure itself is Task 6's. No field changed |
| `QAN-BL-REPLAY-PUB-01` | Progress note: P-3. A distributed Replay video does not revalidate present-binding state (a Material the person later withdraws). No field changed |

No new item is admitted. No item is tombstoned. The index is unchanged at 133 items.
