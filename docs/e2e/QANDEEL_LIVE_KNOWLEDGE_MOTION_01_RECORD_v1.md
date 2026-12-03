# QANDEEL LIVE-KNOWLEDGE-MOTION-01 — Living Knowledge Formation & Truthful Visual Motion: Implementation Record v1

**Task (2026-12-03):** `LIVE-KNOWLEDGE-MOTION-01` — **IMPLEMENTED LOCALLY — PROVISIONAL — DEPENDENCY INTEGRATION PENDING.**
Backlog `QAN-BL-MOT-05` (`HIGH`, production-release blocker, **still open**); `RECOVERY-01` Task 4. Isolated local
development under the Product Owner's Execution Contract v1.0. Nothing is pushed, no pull request is open and nothing
is merged: the task depends on `MAP-RECOVERY-01` (PR #424), which is not merged. Nothing here declares
`QANDEEL-REAL-EXPERIENCE-02` acceptance or production readiness. Every proof below is synthetic.

**Its controlled amendment:**
[`QANDEEL_LIVE_KNOWLEDGE_MOTION_01_CONTROLLED_AMENDMENT_v1.0.md`](../canonical-authority/connected-worlds-v2/architecture/QANDEEL_LIVE_KNOWLEDGE_MOTION_01_CONTROLLED_AMENDMENT_v1.0.md)
(CANDIDATE; binds only on merge). The amendment states the rules (K-1 – K-3, M-1 – M-5); this record gives the
implementation and the evidence.

---

## 1. Position and authority

- **Authority:** the Product Owner's "LIVE-KNOWLEDGE-MOTION-01 — Living Knowledge Formation & Truthful Visual Motion,
  Execution Contract v1.0": proceed with the isolated local implementation; no push and no pull request before #424
  merges; no merge without explicit Product Owner authorization.
- **Dependency:** `MAP-RECOVERY-01`, PR #424, **not merged** (`origin/main` = `82344540` at the time of writing).
- **Provisional baseline (starting SHA):** `f86e6324bb6aa9cefa62bd08e5e57dfcaec8099b` (the PR #424 head this branch was
  cut from). **Branch:** `map/live-knowledge-motion-01`, in its own worktree. The MAP-RECOVERY-01 worktree was not
  touched; nothing was committed to, or cherry-picked into, PR #424.
- **Not used:** paid AI providers; the private QRE-01 conversation.
- **Pending Product Owner dispositions, respected:** D2 (relation-kind copy جزء من / يشمل / مرتبط بـ): not changed. D3
  (`QAN-BL-VIS-04`, PEEK scroll reset): not re-owned, not closed. D1 stays with QRE-02.

## 2. The finding behind the design

T-12 §8 refused a Meaning Ignition cue: "the difference between two disclosures is a function of which `TC`s were asked
for, which is the reader navigating". The disclosure has carried a revision clock since T-03C (`HistoricalRevision
{liveHead, worldVersion, pendingExpiries}`; "authoritative inputs only … the open head evolves with them"). Under
`FOLLOW_LIVE` the `TC` is not reader-chosen: it is the Live Head. So two open-head disclosures, read without a break in
the live presence, differ only because knowledge was committed. Comparing each fact family only with its own last
observation and only forward in revision order makes the comparison independent of the order in which depths are read.
The client needs nothing new: no migration, API, read or LLM call. (RB-2's semantic-commit ledger is server /
`service_role` only; its client-side equivalent is this revision.)

This premise is a **provisional authority claim** (amendment K-1.2) that the Product Owner is asked to confirm.

## 3. Implementation (mobile only)

| File | Change |
|---|---|
| `apps/mobile/src/cosmos/product/knowledge-motion.ts` (new) | `createKnowledgeObserver()` (WP-1: the eight cases, per-family revision order, interrupts, a WeakSet of pre-break disclosures) and `knowledgeMotionOf()` (marks and treatments; one per mark) |
| `apps/mobile/src/cosmos/product/owners/personal.ts` | the owner observes the held open-head disclosures of `(session, LH, depth)` for every depth on each store / projection change; it interrupts on leaving `FOLLOW_LIVE`, on a non-ACTIVE foreground and on failed deliveries; it retains at most 24 items with `seq`; `track` is passed to the scene; `motion` is on the snapshot |
| `apps/mobile/src/cosmos/product/owner-core.ts`, `index.ts` | `CosmosWorldSnapshot.motion`; exports |
| `apps/mobile/src/cosmos/core/stage.ts` | `SceneInput.track` → `StageLayer.spans` (where a tracked mark's sprites and polylines land; a Reading's host and bow); digest and drawing unchanged |
| `apps/mobile/src/cosmos/core/adapters.ts` | `personalScene(…, track)` |
| `apps/mobile/src/cosmos/skia/prepare.ts` | `prepareStage(stage, movers)`: the instances and polylines of a playing mark go into its own atlas and paths (`PreparedMover`) |
| `apps/mobile/src/cosmos/skia/parts.tsx` | `MoverDraws`; `RungDraws` children |
| `apps/mobile/src/cosmos/skia/worklets.ts` | the curves (`knowledgeLook`, `alongTether`, `knowledgeProgressAt`) and durations |
| `apps/mobile/src/cosmos/skia/CosmosCanvas.tsx` | `motion` prop (Personal only); the motion clock in the existing frame callback; the playback slots; the hand-over at the end; arriving names fade |
| `apps/mobile/src/cosmos/product/CosmosWorldView.tsx` | passes `snapshot.motion` |
| `apps/mobile/src/integration/runtime/integration-runtime.ts` | `IntegrationSessionRuntime.foreground` (the entry's existing ONE signal) |

`LivingAnalysisMap.tsx` (hash-pinned) is not touched. No file under `apps/mobile/src/motion/` or `map/` changed.

## 4. Evidence (synthetic, local)

See §8 for the exact commands and counts.

### 4.1 The binding (WP-1) — `cosmos/product/__tests__/knowledge-motion.test.ts`, 23 tests

- **A01 – A08:** each of the eight cases is named exactly. These are two disclosures each, built with the wire-legal
  T-04 fixture.
- **B01 – B13**, each named nothing:
  - B01 load; B02 restart;
  - B03 a duplicate;
  - B04 an older revision after a newer one;
  - B05 a sealed / reader-chosen position;
  - B06 a deeper rung's first read;
  - B07 a rename;
  - B08 a topic or appearance lost (authorization);
  - B09 another Session;
  - B10 a broken presence: the pre-break disclosures are never a baseline, and the first read after it is learned;
  - B11 several depths of one revision, in any order, announced once;
  - B12 an appearance just added is not also revised;
  - B13 a withdrawal whose topic left the read.
- One treatment per mark, in either order.

### 4.2 The owner over the production runtime (C-series) — `integration/__tests__/live-knowledge-motion-01.test.ts`, 10 tests

These run against the production store, the ONE projection cache and coordinator, and the real projection client,
answered by a fixture server.

- **The owner names committed knowledge:**
  - C01: mount, no motion;
  - C02: a topic established by the next message → `THREAD RESOLVE`, with its span; the camera unmoved;
  - C03: a relation from QANDEEL's analysis at the same Live Head → `TIE RESOLVE`; its kind revised → `TIE REVISE`;
    withdrawn → both topics `REVISE` and the strand gone at once;
  - C04: a rename → none.
- **A broken presence replays nothing:**
  - C05: a background period;
  - C06: a failed delivery;
  - C07: a pin and the return to the Live Head;
  - C08: a second owner (a remount);
  - C09: a refresh of the same revision;
  - C10: retention bounded at 24.

### 4.3 The renderer

**`cosmos/__tests__/knowledge-motion-pixels.test.tsx`** (7 tests, CanvasKit headless; the same parts and preparation
as the device):

- Tracking changes nothing drawn: the same digest, sprites, hairlines and labels.
- Preparation loses or duplicates no instance; one mover per mark (the newest); `below` respected.
- The curves: a RESOLVE is monotone from 0 with no overshoot; a REVISE returns to rest; Reduced Motion changes opacity
  only.
- **At rest after the hand-over, the rung is pixel-identical** to the one drawn without motion (max channel difference
  0).
- In flight:
  - a forming topic: dark at the start, brighter half-way, exactly at rest at the end;
  - a Reading travels along its own tether from its host, and under Reduced Motion it does not travel;
  - a revision dims once and returns exactly to rest.
- A measured finding drove the hand-over: while a mark is still split, a hairline in its own path ADDS where it runs
  along a same-set hairline. In the test world that was 234 px of 329,160 (max channel 88), along the Reading's tether
  where it follows the relation strand. One shared path unites such hairlines, so every finished mark is handed back.
- Frames: `.lkm01-reports/pixels/` (untracked).

**`cosmos/__tests__/knowledge-motion-canvas.test.tsx`** (3 tests):

- An item present at mount is never drawn on its own.
- A new item is drawn on its own on exactly the rungs it is on, and a host-only item only above its `below`.
- Shared / Public get no motion whatever they are passed.

### 4.4 Negative controls (in-place revert, file restored byte-identical each time; no stash)

| Control | Reverted guard | Fails |
|---|---|---|
| NC-1 | revision order (`later(at, world.at)` → `true`) | B01/B02, B03, B04 |
| NC-2 | pre-break disclosures excluded (`!before.has(d)`) | B10 |
| NC-3 | in-session establishment (`inSession`) | A07 |
| NC-4 | withdrawal only with both endpoints | B08, B13 |
| NC-5 | owner: failed delivery interrupts | C06 |
| NC-6 | owner: foreground interrupts (status and transition) | C05 |
| NC-7 | owner: only `FOLLOW_LIVE` is read | C07 |
| NC-8 | canvas: mount baseline | "an item present at mount is complete" |
| NC-9 | canvas: Personal only | "Shared and Public are never given motion" |

## 5. Acceptance matrix status

| Group | Status |
|---|---|
| A01 – A08 (the eight cases) | PASS — synthetic (§4.1; A01 / A04 / A06 also through the owner, §4.2, and in pixels, §4.3) |
| B01 – B13 (exclusions) | PASS — synthetic (§4.1, §4.2) |
| C01 – C10 (owner continuity) | PASS — synthetic (§4.2) |
| D regressions | the existing mobile suites, type check, lint and root contracts — §8 |
| HONOR ALI-NX1 physical proof | **NOT RUN** — planned once, on the rebased candidate (contract: preferably final) |
| iOS simulator interaction evidence (BG-10) | **NOT RUN** — through the iOS CI gate after the rebase |
| Live call on a device, `QANDEEL-REAL-EXPERIENCE-02` | **NOT RUN / NOT CLAIMED** |

## 6. Limitations (reported, not hidden)

1. **Meaning Ignition as a distinct significance trigger is unsupported.** Formation is expressed through the
   coordinated arrival: a topic, its Readings and its relation resolve together on the frame they are committed. Nothing
   authoritative marks one committed change as more significant than another, and a classification is forbidden.
2. **The first change after a break is shown without motion.** After a background period, a failed delivery, a pin or a
   remount, the first open-head read is a baseline. This is the price of never playing a backlog.
3. **Hand-over instant.** At the end of a playback the marks rejoin their rung's shared paths (one more preparation on
   the JS thread). Where a mark's hairline runs along a same-set hairline, that stretch was brighter in flight than at
   rest, and the hand-over restores it. Device frame cost: NOT YET MEASURED (HONOR).
4. **Seq collision across owners.** A new owner over a canvas that stays mounted restarts its `seq`. The canvas may then
   miss (never replay) an item whose `seq` it saw earlier. In production each Personal canvas mounts with its owner's
   view.

## 7. Integration plan (after #424 merges; nothing below is done)

1. Verify the merge SHA of #424 on `main`.
2. Rebase `map/live-knowledge-motion-01` onto it and reconcile the locators against the merged record.
3. Re-run §8.
4. One HONOR ALI-NX1 physical proof on the rebased candidate (no overlapping device session).
5. Push and run one coherent CI cycle (including the iOS gate) only when authorized.
6. Open a separate pull request only when authorized.
7. **Merge only on the Product Owner's explicit authorization.**

## 8. Verification (local, on `f86e6324` + this change, 2026-12-03)

| Check | Command | Result |
|---|---|---|
| Type check (mobile) | `tsc -p` a temporary config extending `apps/mobile/tsconfig.json` with `@qandeel/runtime` mapped to `packages/runtime/src/index.d.ts` (deleted after) | **PASS**, 0 errors |
| ESLint | every changed and new file | **0 errors**; 0 warnings in new code; pre-existing warnings in untouched lines only |
| Mobile Jest (full) | `jest --ci` in `apps/mobile` | **348 / 348 suites, 4309 passed, 3 skipped** (the 3 skips pre-exist) |
| New suites | `knowledge-motion.test.ts` 23; `live-knowledge-motion-01.test.ts` 10; `knowledge-motion-pixels.test.tsx` 7; `knowledge-motion-canvas.test.tsx` 3 | **43 / 43 PASS** |
| Negative controls | §4.4 | **9 / 9 bite**; each file restored byte-identical (`cmp`) |
| Root contracts | `node --test tests/*.mjs` | **1936 / 1937**; the one failure is `canonical-home-placement-engine-stress-runner.mjs`, a runner script (not a test) that the glob picks up and that needs `-r ts-node/register` (`MODULE_NOT_FOUND` for an `apps/api` TypeScript module; `apps/api` is untouched). The t10, t12, meaning-ignition and pin contracts PASS |
| Root contracts reading the edited documents (re-run after the documentation landed) | `node --test` over every `tests/*.mjs` that reads Current State, Project Map, Roadmap, the Authority Index or the backlog | **634 / 634 PASS** |
| Task-closure governance | `npm run test:task-closure-governance-contract` | **25 / 25 PASS** |
| HONOR ALI-NX1 | — | **NOT RUN** (§7) |
| iOS simulator (BG-10) | — | **NOT RUN** (§7) |
| GitHub CI | — | **NOT RUN** (no push before #424 merges) |
