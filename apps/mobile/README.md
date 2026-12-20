# ANDEEL Mobile

> Formerly QANDEEL. The Product Owner renamed the product ANDEEL — أنديل on 2026-12-19
> ([record](../../docs/brand/ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md)); `qandeel` identifiers below are kept on purpose.

React Native (New Architecture) + Expo (Continuous Native Generation) + TypeScript client
for iOS and Android, established by implementation task T-01 as a **technical foundation
only**.

Do not implement product screens before the core text runtime path and its contracts are stable.

## What this workspace is, and is not

- A member of the root npm workspace (`apps/*`). Every dependency is installed and locked
  by the **root** `package-lock.json`. Never create a nested lockfile here and never use
  another package manager or a package runner.
- A minimal technical shell: `src/app/_layout.tsx` (one Expo Router stack),
  `src/app/index.tsx` (the only route) and `src/shell/FoundationShell.tsx`. It proves the
  committed toolchain boots. It carries no Product copy, no visual language, no Product
  screen and no navigation UI. QANDEEL navigation is not a route stack: the canonical
  state / action foundation lives in `src/state/` (T-02, below) and is not mounted in the
  shell.
- The display label is the official Product name `ANDEEL` in the frozen casing (`expo.name`, the launcher /
  home-screen label; P4-C2 §5, set by W2-02 as `QANDEEL`, renamed by the ANDEEL brand migration of 2026-12-19). FULL IDENTITY MIGRATION-01 (2026-12-19) renamed the technical identity: slug and URL scheme `andeel`, iOS bundle id
  and Android package `com.andeel.mobile` (a new application ID: a new install, beside any former build). No store registration and no
  production build credentials exist for them.

## Canonical state kernel (T-02)

`src/state/` is the canonical client state and action foundation (implementation task
T-02). It is a pure TypeScript kernel with a React binding through the built-in
`useSyncExternalStore`; it adds no dependency, persists nothing and is not mounted in the
technical shell.

- **Class A** is the only stored class: `LH` and `LF` (server-authoritative mirrors), `TM`
  (the pinned target lives inside it; effective `TC` is derived and never stored), `IF_ref`
  (an exact compound of opaque references), `MC` intent (abstract navigation intent as opaque
  references, never device geometry) and `RH`. `K(TC)`, `V`, `IF_render`, `PTC`, the
  presentation window, layout, envelope and animation state have no key in the state.
- **Executable kernel**: `PAN`, `ZOOM_SEMANTIC`, `COMMIT_MOMENT` and `COMMIT_LIVE_EDGE`
  through `dispatch()`, and the authoritative mirror ingestions `LIVE_HEAD_ADVANCED` and
  `LIVE_FOCUS_TRANSITION` through `ingest()`. No client action can write `LH` or `LF`; no
  passive event can write `TM`, `IF_ref`, `MC` or `RH`. The event catalog is closed.
- **Per-field writer authority** is enforced at runtime on every transition result,
  including test-injected transitions, and at compile time by the transition return types.
- **RH**: one append per effective explicit transaction (`Φ_eff` over canonical intent
  only); a true no-op, a passive event and every Class C / D identity write nothing. The
  transaction boundary is the only writer and has exactly two moves — append one pre-act
  checkpoint, or (for the two frozen `CONSUMES_RH` identities T-07 owns) consume through a
  target checkpoint. No transition can reach `history` at all.
- Every frozen Class-A act now has a landed owner and its own authorized seam: the three
  inspection acts (T-04), `COMMIT_MOMENT_AND_LOCATE` and `CHOOSE_LOCUS` (T-06), and the six
  return acts (T-07). The later-owner level and its fail-closed rule (`OwnedByLaterTask`)
  remain for the next frozen act registered at it. Class C / D identities never reach the
  store.
- `LH = null` is a technical absence sentinel only (no authoritative committed Session
  Position mirrored yet): not SP(0), not a Moment, not a temporal mode, never addressable,
  never persistable. `COMMIT_MOMENT` and `COMMIT_LIVE_EDGE` require a real Live Head.

Contract: `npm run test:mobile-canonical-state-contract` (repository root) plus the Jest
suites under `src/state/__tests__/`.

## Temporal boundary (T-03A2)

`src/temporal/` is the non-UI boundary between the server's committed-CU delivery and the
canonical state kernel. It renders nothing, navigates nothing, persists nothing and stores
no credential, and it is deliberately **not mounted** in the technical shell.

- **Runtime wire validation** (`temporal-wire.ts`): delivered JSON is untrusted, so every
  payload is checked against its exact shape and bounds before it can influence canonical
  state — exact keys, the frozen `CONVERSATIONAL_UNITS_COMMITTED` type and version 1,
  safe-integer Session Positions, `firstSp >= 1`, `lastSp >= firstSp`, and
  `unitCount === lastSp - firstSp + 1`. `liveHead` accepts `null` and rejects `0`.
- **The one mirror seam** (`live-head-sync.ts`): the server domain event
  `CONVERSATIONAL_UNITS_COMMITTED` maps to the client mirror event `LIVE_HEAD_ADVANCED`
  through the T-02 `ingest()` seam. The two names are intentionally different layers and
  neither is renamed. A block `firstSp=20, lastSp=23` mirrors once as `toSp=23`; the
  Moments stay addressable by their own Session Positions on the server. Nothing here
  writes `LH` directly, dispatches a Product act, or appends RH. A cross-Session delivery
  is refused, a redelivered head is idempotent, and a stale lower-SP delivery is
  classified as stale — the mirrored head is never retracted.
- **Transport** (`temporal-api.ts`): the base URL, access token and `fetch` are injected by
  the caller. Explicit authenticated HTTP only — a Session temporal snapshot and a bounded
  committed-CU catch-up page. There is no WebSocket and no SSE. Every failure is
  fail-closed.
- T-03A2 delivers authoritative `LH` only through this seam; T-03D (below) delivers
  authoritative `LF` through its own seam. The T-02 meaning of `live = { LH, LF }` is
  unchanged, and no LF value is ever invented on the client.

Types come from the repository-owned, type-only `@andeel/runtime` workspace package,
imported with `import type`, so it ships no JavaScript into the bundle.

Contract: `npm run test:session-semantic-clock-sp-lh-delivery-contract` (repository root)
plus the Jest suites under `src/temporal/__tests__/`.

## Live Focus ingestion (T-03D)

T-03D activated the FINAL server semantic chain and, with it, the authoritative Live
Focus. `LF` is the Session's **current live conversational attention only** —
`NONE | EMERGING(emergingFocusId) | THREAD(threadId)` — derived by the server from
committed conversation, never by the client, never from elapsed time, and never from
what the Map shows.

- **Wire** (`@qandeel/runtime`): the Session snapshot now carries `liveFocus` and
  `liveFocusAtSp` beside `liveHead`, and the passive domain event
  `LIVE_FOCUS_TRANSITION { sessionId, atSp, value }` is delivered beside
  `CONVERSATIONAL_UNITS_COMMITTED`. The value is the closed reference identity and
  nothing else: no label, no Home coordinate, no direction, no relation count, no
  confidence, no same-SP sequence, no content, no history.
- **Runtime wire validation** (`temporal-wire.ts`): `decodeLiveFocusWireValue`,
  `decodeLiveFocusTransitionEvent`, `decodeLiveFocusEventsPage` and
  `decodeLiveFocusEventsResponse` reject an extra key, a fourth kind, the kernel
  vocabulary on the wire, a non-safe SP, a descending page, two transitions at one SP,
  and a foreign-Session envelope; the snapshot decoder refuses an LF before the first SP
  or beyond the Live Head. New rejection reason: `INVALID_LIVE_FOCUS`.
- **The one LF mirror seam** (`live-focus-sync.ts`): the wire `LIVE_FOCUS_TRANSITION`
  becomes the T-02 mirror event `LIVE_FOCUS_TRANSITION` through the same `ingest()`
  path, mapping `EMERGING → EMERGING_FOCUS` and `THREAD → ESTABLISHED_THREAD`. The two
  vocabularies are different layers and neither is renamed; the kernel is not redesigned.
  Outcomes: `APPLIED`, `IDEMPOTENT` (a redelivery), `OUT_OF_ORDER` (a lower or
  conflicting SP is classified, never applied backward), `REJECTED`. Nothing here writes
  `LF` directly, dispatches a Product action, appends `RH`, moves the camera, or creates a
  persistent focus-follow, and `LH`, `TM`, `TC`, `IF_ref` and `MC` are untouched — also
  while the client is historically pinned. `liveTruthFromSnapshot` builds the startup
  `live = { LH, LF }` so no replay is needed to know the current LF.
- **Transport** (`temporal-api.ts`): `fetchLiveFocusEvents` is the bounded LF catch-up
  route (`/temporal/live-focus-events`) under the same injected-fetch, fail-closed and
  requested-Session-binding rules as the two T-03A2 routes.
- Not here, by design: Return-to-Live-Focus and Go Live + Locate (T-07), any T-03C
  historical projection, and any visual UI. Nothing under `src/temporal/` is mounted.

Contract: `npm run test:effective-live-focus-final-semantic-chain-cutover-contract`
(repository root) plus `src/temporal/__tests__/live-focus-sync.test.ts`.

## Historical disclosure seam (T-03C)

T-03C completed the SP-native history of every v1 exposed family on the server and
delivers it to the client as `V = Disclose(K(TC), semanticDepth, inspectionContext)`.
`K(TC)` (Layer A) is projected by the database for ONE covered Session at ONE
addressable Session Position and never leaves the server; the client receives exactly
the rungs its requested semantic depth discloses.

- **Wire** (`@qandeel/runtime`, `historical-projection.d.ts`): `HistoricalDisclosure` =
  header (`sessionId`, `liveHead`, `tc`, `sealed`, `depth`, `revision`) + the WORLD floor
  (Threads with their ONE Home as exact integer text and their Session-local state, the
  Live Focus at TC) + four rungs that are each `DISCLOSED { value }` or `DEPTH_WITHHELD`
  (Thread ↔ Reading appearances; Moments, Emerging Focuses, Formal Question ↔ Turn
  appearances; Readings with then-current status / version, lineage and `subjectGroundings`
  (the canonical Emerging Focuses each Reading is grounded to, each at its own SP), peer relations,
  Materials with their R-C5 expiry mapping, Information Gaps, Question candidates,
  Confidence resolved CURRENT / SUPERSEDED / PREVALID; Evidence participations) + the
  optional inspection resolution along three orthogonal axes (knowledge, context,
  disclosure). No timestamp, no same-SP sequence, no score, no label, no camera.
- **Runtime wire validation** (`src/projection/historical-projection-wire.ts`):
  `decodeHistoricalDisclosure` rejects an extra key, a rung that disagrees with the
  declared depth, an SP beyond TC, an incoherent header, an endpoint not known at TC, a
  vocabulary outside the closed sets and a Home that is not exact integer text;
  `decodeUnavailableBody` accepts exactly the five typed refusal codes.
- **Transport** (`historical-projection-api.ts`): `HistoricalProjectionApiClient.fetchDisclosure`
  is the ONE route (`/historical-projection?tc=&depth=[&inspect…]`) under the injected-fetch,
  fail-closed and requested-Session / TC / depth binding rules. The server's typed refusals
  (a LEGACY UNCOVERED SESSION, no Live Head yet, a missing baseline, an unaddressable TC, a
  Session not visible) arrive as `UNAVAILABLE` with their exact code — never as an empty
  disclosure, never as `UNKNOWN_AT_TC`.
- **Class-B holder** (`historical-projection-cache.ts`): `HistoricalDisclosureCache` keeps
  `NOT_FETCHED`, `FETCHED` (with `UNKNOWN_AT_TC` and `DEPTH_WITHHELD` inside the value) and
  `UNAVAILABLE` apart; a sealed disclosure is never invalidated, an open-head disclosure is
  dropped when a newer revision of the Session is observed. It writes nothing into the T-02
  kernel: `K(TC)`, `V`, `IF_render`, divergence and the footprint have no key in
  `CanonicalState` by design, and no Product action or `RH` entry is ever produced.
- Not here, by design: Map geometry, Timeline windows, Return-to-Live-Focus and Go Live +
  Locate (T-04 / T-07 / T-08), and any visual UI. Nothing under `src/projection/` is mounted.

Contract: `npm run test:historical-projection-contract` (repository root) plus the Jest
suites under `src/projection/__tests__/`.

## Temporal navigation layer (T-06)

T-06 owns the interaction and substrate around the frozen temporal primitives. It adds no
canonical field, no second temporal cursor and no dependency: `COMMIT_MOMENT` and
`COMMIT_LIVE_EDGE` remain T-02's, and this layer decides only WHEN to call them, from an
explicit user act.

- **Addressability** (`targeting/addressability.ts`): canonical Moment validity, `1 <= sp <= LH`,
  T-02's frozen precondition unchanged. A temporal target is an integer Session Position — never a
  timestamp, a wall clock, a pixel offset, a percentage, a window position, a scroll offset, an
  animation frame, a gesture velocity or a duration. `LH = null` means nothing is addressable yet,
  which is a correct answer rather than an error. `TemporalTargetIntent` has two shapes, `MOMENT(sp)`
  and `LIVE_EDGE`, and no code path converts one into the other.
- **Disclosed availability** (`targeting/disclosed-availability.ts`): the narrower, T-06-owned
  interaction gate. A Moment that `LH` makes valid but nothing has disclosed is not a target — with
  `LH = 100` and a prefix through `SP(80)`, `SP(95)` is a legitimate Moment and not an interaction
  target. Exact entry, forward continuation and the pointer scrub all ask this one rule; membership
  is read from the Track's own row, never inferred from `LH` or from any presentation quantity;
  disclosure grows and never rewrites; a replaced Session invalidates the authority outright.
- **Preview** (`preview/`): `PTC` is Class C. While a preview exists `TM`, effective `TC`,
  `IF_ref`, `MC` and `RH` are all unchanged, and the controller holds no store, no dispatch and
  no transport, so it could not write Product truth even by mistake. A preview is never made by
  moving `TM` and moving it back. `preview-projection.ts` shows a historical target only through
  the disclosure of THAT position, and runs BOTH gates — canonical validity and disclosed
  availability — before any lookup. A cached projection for an undisclosed Moment is therefore
  unreachable: the cache is evidence about what was fetched, never authority about what may be shown.
  Each half of the gate comes from where it is true: canonical bounds are re-derived from the state
  under judgement and the caller's `bounds` snapshot is never read, so a stale or foreign one can only
  narrow what is reachable, never widen it. Authorization is a fact about that call, not a capability
  — no token, brand or projector is exported, and no state survives a call, so there is nothing old
  enough to go stale. No future-history request exists in this layer, and none can be constructed
  through it.
- **Continuation** (`continuation/forward.ts`): repeated forward targeting that holds at BOTH the
  authoritative Live Head and the disclosure horizon, and becomes Live intent at neither. Its cadence
  is injected, never frozen, because no cadence changes the semantics.
- **Commit boundary** (`targeting/commit.ts`): one completed, explicit act → one canonical
  commit. Committing `Moment(LH)` produces `PINNED(LH)`, which stays a different state from
  `FOLLOW_LIVE` and diverges from it as soon as `LH` advances.
- **Promoted acts** (`targeting/temporal-actions.ts`): `COMMIT_MOMENT_AND_LOCATE` and
  `CHOOSE_LOCUS` are executable through a THIRD store seam with their own runtime authority — a
  `WeakSet` consumed on use, whose minting side is module-local and exported nowhere. The
  composite act's landing is resolved against the projection of the position it commits to, and
  is authorized by T-04's ONE shared freshness rule applied to the post-act viewpoint. Zero loci
  invents no geography; several loci elect nothing; and `CHOOSE_LOCUS` is applicable ONLY to a
  genuine multiple-locus ambiguity — a unique locus is a landing, not a choice, and is refused.
- **Locus choice** (`locus-choice/`): the pending contextual-locus choice and its user-facing route.
  Construction is provenance-bound — neither factory accepts a locus list; both derive the complete
  legitimate set from the resolver, and the composite one binds the executor's answer to that
  derivation by position and by exact locus-key set. The result is opaque to the type system and
  branded at runtime, and the brand is checked where the surface is BUILT: a pending choice the module
  did not mint yields no model, so it renders no option and publishes no accessibility action rather
  than displaying a list of contexts the Product cannot vouch for. Every legitimate locus is offered
  exactly once, unranked and unpreselected, with a pointer route and a non-pointer accessibility
  action per option; both converge on one executor. Backing out performs no act and stays reachable
  even when nothing can be offered; a stale Session or depth fails the choice closed.
- **Timeline integration** (`timeline-integration/`): one way only. T-05 identifies a disclosed
  target and gains no store, no dispatch, no selected Moment and no Live commit; scrolling,
  refining and widening the presentation change no temporal state. Temporal targeting lives on
  its own strip below the Track, so presentation movement and temporal traversal are told apart
  by where they are touched as well as by what they announce. Every scheduled scrub callback carries
  its gesture's interaction epoch, so a callback from a settled, cancelled or superseded gesture is
  inert whatever order the two runtimes deliver in — and ownership belongs to ONE coordinator per
  mounted surface, bound to the store and preview controller and reading its observers at call
  time, so a rerender with new callback identities, a replaced controller or an unmount can never
  split it; a retired surface's callbacks are inert. The strip is sized to T-05's own viewport at
  the row's start edge, and `presentation-geometry.ts` is the ONE logical↔physical rule shared by
  the pointer side and the motion side, so under right-to-left the markers rest where T-05 draws
  the same Moments and the outboard Live slot is never Moment-targeting space.
- **Motion** (`motion/`): decided in plain arithmetic first, then bound to Reanimated. Motion
  explains Product truth and never carries it — the pure contract imports nothing at all, the
  binding holds no store, and the commit acknowledgement is called with the store's answer
  already in hand. Four transitions, all under 300 ms; reduced motion collapses every movement to
  zero (keeping the preview's opacity bridge) while changing no target, capability or stance.
  Positions animate in Track space and become physical only in the style, through the shared
  geometry, with the window offset, viewport and direction in never-animated shared values.
- **Accessibility** (`accessibility/`): exact targeting, preview, commit, cancel, forward
  continuation and the Live target each have a route needing neither a drag nor a precision
  pointer. A preview is announced as a preview, committed truth keeps its own sentence, and
  nothing announces presentation movement as temporal movement. The container is a plain layout
  View; the stance and preview live on a dedicated leaf summary element that also carries the named
  actions, and the exact-entry input and the four controls are individually focusable siblings — no
  accessibility element in the layer owns an interactive descendant.
- Not here, by design: the T-07 return acts (their own layer, behind their own authority), the
  Map's own projection handoff, final chrome and art direction, and the general input and
  responsive substrate (T-11). Nothing under `src/temporal-navigation/` is mounted in the shell.

Contract: `npm run test:temporal-navigation-layer-contract` (repository root) plus the Jest
suites under `src/temporal-navigation/__tests__/`. Design notes:
`docs/temporal-navigation-layer-v1.md`.

## Return navigation layer (T-07)

`src/return-navigation/` turns the six frozen return identities into executable Product behaviour.
They stay six different acts: there is no `navigate()`, `goHome()`, `reset()`, `goLive()`,
`restore()` or `backOrHome()`, because every difference between them is frozen truth a generic
identity would make unstatable.

- **Authority and the six acts** (`return-actions.ts`): a THIRD store seam (`dispatchReturn`) with its
  own runtime authority. Shaped like T-04's `map-actions.ts` and T-06's `temporal-actions.ts`, the
  authorization set, the plan, the action constructor, the mint and all six executors live in ONE
  module and none of the first four is exported — so the seam is private by construction, not merely
  absent from the barrel, and a static guard refuses any deep import or mention of it from production
  source outside the layer. Raw dispatch refuses every return act by identity; the Map and temporal
  seams refuse them by family; a forged, copied, round-tripped or replayed act fails before the
  transition runs; and a store built without a Return authority runs none of them at all.
  - Return to Live Head is temporal only; Return to Live Focus binds its referent once at activation
    and never chases a newer one; Go Live + Locate binds once at the post-live boundary and is ONE
    composite transaction, with no intermediate publish, checkpoint or Back stop; Return to World
    uses the existing canonical World/Z0 camera target, called from the Map layer's one helper, and
    `IF_ref` survives — only its render may become depth-withheld.
  - `Back One Step` restores the latest checkpoint and removes exactly it; `Exact Return` restores a
    named one and consumes it with every newer entry, on a separate guarded consumption transaction.
    Neither appends, so a Back chain walks strictly backwards and can never oscillate forward. Every
    restoration is `PINNED(capturedTC)` — `tmProvenance` is provenance only and is never read — and
    the exact inspection, camera and depth come back unrepaired.
- **Checkpoint targets** (`checkpoint-target.ts`): the Exact Return target is an opaque,
  provenance-bound handle, re-proven against current history by both the layer and the store.
  Resolving one grants nothing: it can neither mint nor dispatch.
- **Freshness before meaning** (`focus-target.ts` + the act module): a projection is proven to BE the
  arriving viewpoint's before any entitlement or locatability question is asked of it, and proven
  again before it may authorize a landing. A stale, foreign-Session, wrong-position or wrong-depth
  scene is a technical fact and can never escape as a semantic "not disclosed" or "no place here".
  The semantic resolver itself is layer-internal: the public barrel is a pinned allowlist that keeps
  only the technical `returnMapContext` half, so the gate cannot be walked around by a legal import.
- **Preview precedence** (`surface.ts`): every committed act cancels T-06's preview first, then
  resolves from committed state. The layer holds no preview state and cannot read `PTC` at all.
- **Availability** (`availability.ts`): the minimal non-pointer substrate, from Class A alone —
  booleans about the reader's own committed viewpoint and a count of their own checkpoints. It
  carries no Live-Focus capability bit: `LF != NONE` is future-relative from a historical position
  and would overstate the act besides, so that question is answered only against a projection proven
  to be this viewpoint's, by `liveFocusReturnAvailability`. No identity, label, Home, direction,
  distance, coordinate or locus count is exposed anywhere.
- Not here, by design: final return and orientation chrome (T-08), the motion system (T-10),
  responsive recomposition (T-11), restart and persistence (T-13). The layer is pure TypeScript with
  no component, no hook, no geometry and no motion, it adds no dependency at all, and nothing under
  `src/return-navigation/` is mounted in the shell.

Contract: `npm run test:return-navigation-layer-contract` (repository root) plus the Jest suites
under `src/return-navigation/__tests__/`. Design notes: `docs/return-navigation-layer-v1.md`.

## Inspection + orientation + return chrome (T-08)

`src/orientation-chrome/` makes the already-correct Living Analysis Map understandable and
operable as a Product surface. It invents no navigation semantics: it consumes T-02, T-03C,
T-04, T-05, T-06 and T-07 through their public barrels and adds one read-only account of
where the reader is, plus controls that reach the existing executors and no others.

- **Freshness before meaning** (`model.ts`): current canonical viewpoint, then prove the held
  disclosure IS this viewpoint's, then derive semantic chrome, then present actions. While the
  projection is not proven current, NO semantic answer is derived from it: the inspection state
  becomes the matching technical state, the lineage and appearance list are empty rather than
  retained, and the Live Focus question is `UNPROVEN` — the statement that it was never asked,
  not a quieter `UNAVAILABLE`. The rule is T-04's ONE shared rule, reached through
  `isCurrentMapContext` and called in exactly one place; there is no second freshness algorithm,
  no projection cache, no second locatability resolver and no second Live Focus resolver.
- **Five orientation dimensions stay apart** (`types.ts`): temporal, spatial, inspection, Live
  and return are five different questions, kept separate in the type system so that a collapsed
  answer is a type error rather than a wording mistake. The temporal, spatial and generic return
  facts are entailed by Class A alone and stay truthful with no projection at all.
- **`IF_ref` vs `IF_render`** (`inspection-orientation.ts`): `IF_ref` lives in canonical state and
  is never rewritten, re-elected or "rescued" here. `IF_render` is what the selected disclosure may
  legitimately show of it, under ONE rule — an identity may be named only where the resolution says
  `knowledge != UNKNOWN_AT_TC`. `IDENTITY_UNKNOWN_AT_TC` therefore has no fields at all: there is
  nothing on it to render and no target-shaped hole to leave. `DEPTH_WITHHELD`, `NOT_FETCHED`,
  `UNAVAILABLE`, `PROJECTION_STALE`, `INSPECTION_NOT_RESOLVED` and `RESOLUTION_MALFORMED` stay
  separate members; none becomes an absence in the world, and a superseded or not-yet-current
  version keeps its exact lineage intent and is never called wrong, deleted or never valid.
- **The six returns stay six, and the offered set is context-sensitive** (`return-orientation.ts`,
  `ReturnControls.tsx`): each control reaches exactly one T-07 executor through a `switch` with one
  call per arm. Return to Live Head is temporal only and promises no camera movement; Return to Live
  Focus is spatial only and attempts the camera once; Go Live + Locate owns its temporal half and
  states its spatial half as CONDITIONAL, as ONE transaction. It is offered only while the reader is
  historical — following Live it would collapse into Return to Live Focus — **and only where a real
  `liveContext` provider exists on the mounted surface**, because a control whose spatial half has
  nothing to attempt with is a capability the surface does not have. Provider presence is a client
  capability settled before anything about Live is known, so it discloses nothing. The promises
  themselves are typed per dimension rather than asserted as booleans: a restored viewpoint may
  legitimately differ in no field at all. Only the acts that are meaningful right now are rendered: a permanent
  six-control matrix is a toolbar, which is the dashboard drift the contract forbids. The six
  MEANINGS are untouched by that — `returnMeaning(id)` is a constant whether or not an act is
  offered — and every input to the offer is knowledge-safe, so the offered set leaks nothing either.
  There is no generic `Home`, `Reset`, `Navigate`, `Go Live`, `BackOrHome` or `Return`, and Product
  Back is never router history.
- **No engineering vocabulary reaches the reader** (`product-copy.ts`): every word the chrome can
  say is written in one module. A family is named in plain language and never as its wire token; a
  rung is named by what it discloses and never as its enum; a projection refusal is a sentence about
  what the Product can show and never a transport code; and no identifier of any kind — canonical
  id, binding id, locus key or lineage token — is ever spoken or drawn, in any script. The typed
  distinctions behind the words are untouched.
- **No hindsight** (`OrientationChrome.tsx`): while historical, the chrome says only that the
  conversation has continued and that an explicit route back exists. Two viewpoints differing only
  in a Live Focus this position cannot disclose render an IDENTICAL native tree — same labels,
  hints, disabled states and accessibility actions — because nothing here reads `LF`. The one
  specific capability comes from `liveFocusReturnAvailability` against a proven projection, and
  adds no metadata about its target.
- **Contextual appearance** (`context-orientation.ts`): the lineage is the exact route T-04 minted
  from `V`, rendered as the SHAPE of the route in words — "Inside a thread, inside a context" — and
  never as a clickable page breadcrumb or a string of ids. Several disclosed appearances are all
  offered, in the disclosed scene's own order, with the note that the order is not a ranking;
  nothing is primary, defaulted or preselected, and `current` states only where the reader is.
  Options are distinguished by the two things a reader already has — whether this is the context
  they are looking through, and the Moment the appearance was taken up at. `V` discloses no
  human-readable name for a Thread, so when two appearances cannot be told apart that way the
  chooser **fails closed**: nothing is invented and no internal handle is exposed. One appearance is
  not a choice either. Switching goes through T-04's own executor carrying the requested version
  intent.
- **Exact Return** stays opaque and its provenance is asked of T-07 (`exact-return-origin.ts`): T-08
  never mints a target, never reads reversible-history internals, never treats the oldest checkpoint
  as an original inspection and builds no history browser. **The public barrel exposes no way to turn
  an arbitrary checkpoint target into an Original Inspection at all**: same-store provenance is
  necessary and proven, but it is not evidence that a checkpoint is the named origin of a real
  inspection journey — a checkpoint recorded by Return to World is a valid handle and is not an
  inspection. T-08 therefore CONSUMES an opaque origin, and establishing the real journey origin at
  the real journey boundary belongs to the T-12 integration gate; until one is supplied, Exact Return
  is simply absent. Whenever an origin is supplied, its validity is re-asked of T-07's own
  `isCurrentReturnCheckpointTargetForStore` on every render, which confirms all three of: T-07 minted
  this handle, THIS store minted it, and that exact history entry is still recorded. So a handle from
  a foreign or replaced store is never offered at all, and a consumed origin stays retired forever —
  the opportunity carries no ordinal, so history regrowing past its old position cannot revive it. The predicate returns a boolean and nothing else: it exposes no
  checkpoint internals, and `resolveCheckpointTarget` stays private to T-07, which remains the
  independent final authority and re-proves provenance and presence at execution.
- **Lifecycle**: subscribed through the T-02 kernel's own seam, so a replaced store is
  resubscribed to rather than remembered. The whole answer is recomputed from props and subscribed
  state every render, so callback churn, extra renders, remounts and store replacement cannot
  rebind a target, elect a context or replay an act. The one piece of Class-D state is subtractive
  and can only ever remove an opportunity.
- **Accessibility and RTL**: every offered act is its own native button with its own label and hint —
  that is the route a screen reader actually reaches. The grouping containers are never `accessible`
  so they cannot swallow the buttons, and precisely because they are not focusable they publish no
  custom actions either: a non-focusable container's actions are not a discoverable route, and
  claiming them as one would document behaviour React Native does not provide. Targets are at least
  44pt with hit slop and nothing is drag-only. There is no icon, arrow or chevron anywhere, so
  mirroring has nothing directional to invert; the offered set, its order, its labels and its hints
  are identical under RTL, and an Arabic or code-switched world produces the same internal-free
  chrome in both writing directions.
- **One copy module**: every sentence, control label, control hint, region name and the ordering note
  are written in `product-copy.ts` and nowhere else, which is what makes "no engineering vocabulary
  reaches the reader" checkable in one file. The static contract asserts it directly: outside that
  module, no file of the layer contains a reader-facing string at all.
- Not here, by design: general and final motion (T-10), responsive recomposition (T-11), final
  app-shell integration (T-12) and persistence (T-13). As delivered, nothing under
  `src/orientation-chrome/` is mounted in the shell and the layer reaches no animation, measurement,
  scheduling or gesture API. What the contract *permanently* forbids is narrower and survives those
  tasks: the modules that decide what is true may never reach any of it, whatever the components
  later do, and every non-relative import must already be declared by this app.

Contract: `npm run test:inspection-orientation-return-chrome-contract` (repository root) plus the
Jest suites under `src/orientation-chrome/__tests__/`. Design notes:
`docs/inspection-orientation-return-chrome-v1.md`.

## Final Living Analysis Map integration (T-12)

`src/integration/` is the app's composition owner, and the route now renders its `ProductRoot`.

> **One world. One truth. One composition.**
> **Integration connects owners. Integration does not replace owners.**

It owns four things and deliberately nothing else: the app-root lifecycle (one runtime, one store,
one projection cache, one live driver, retired together); the app-root presentation facts T-11 left
as seams (real safe-area insets, the real font scale); the one locale authority (Product language and
layout direction as INDEPENDENT axes, region `EG`, and the v1 `latn` numeral pin); and the two
bindings that are composition facts by nature — the Original Inspection journey origin and the exact
composite spatial cause.

It is not a second canonical store, a second Return engine, a second projection cache, a second
temporal cursor, a second camera, a semantic resolver, or persistence. It writes no reader-facing
word — every word on screen comes from T-08's copy boundary — and it paints nothing and names no
colour: the Map's paint is still the neutral structural placeholder, and the final Graphic Language
remains VI-03's.

The composition is one column at every width: `ResponsiveSurface` over the real `MapSurface`, the
real `TemporalTargetLayer` and the real `OrientationChrome`. There is still exactly one route —
World, Thread, Reading, Return, a Timeline position and an inspection depth are canonical STATE, and
none of them is a page.

Contract: `npm run test:t12-integration-contract` (repository root) plus the Jest suites under
`src/integration/__tests__/`. Design notes: `docs/final-living-analysis-map-integration-v1.md` and
its traceability companion.

## Mobile runtime entry (T-12P)

`src/runtime-entry/` is the first legitimate path into a live runtime: it obtains an authenticated
identity, acquires one QANDEEL conversation Session, builds the canonical store exactly once, and
keeps the authoritative live mirrors caught up. It mounts nothing itself — T-12's integration owner
composes the bundle it produces, and is the only consumer of its public barrel.

- **Public config** (`config/`): `app.config.js` -> Expo `extra` -> `expo-constants` -> a validated
  `MobilePublicConfig`. This is the ONE place ambient configuration is read, and no runtime module
  reads `process.env`. It fails closed on a missing, blank or malformed value. The Supabase key is an
  ALLOWLIST of two documented shapes — the documented new-format structure
  `sb_publishable_<22-char-random>_<8-char-checksum>`, or a legacy JWT whose decoded role is exactly
  `anon` — so an elevated key, a user's own token, a malformed JWT, an arbitrary string and a
  well-prefixed key of the wrong structure are all refused. The checksum itself is not verified: no
  algorithm is documented for it, and the client does not invent one. Origins must be HTTPS; there is one off-by-default development seam that admits
  loopback hosts only and can never make a remote cleartext origin valid. `app.json` is untouched and
  still carries no `extra`.
- **Identity** (`auth/`): the mobile app gets its own Supabase Auth session and forwards the access
  token to this API as a bearer; the API remains the verifier and gained no route. `authGeneration`
  identifies an authenticated IDENTITY, not a token — a refresh keeps it, which is precisely why a
  refresh cannot create a second conversation Session. A sign-out closes the auth epoch, and while it
  is closed only an explicit `SIGNED_IN` may authenticate again, so a refresh callback still in
  flight cannot resurrect a signed-out reader. Tokens are never logged, and the refresh token never
  crosses the port at all. The session store (`expo-sqlite/kv-store`, its own database file) holds
  authentication material ONLY; Product persistence remains T-13's. **That store is not encrypted at
  rest and no test or CI job exercises its real persistence path — see `QAN-BL-T12-04` in the
  canonical backlog, which owns the device validation and the encrypted-at-rest disposition.**
- **Conversation Session** (`conversation/`): `POST /conversation/sessions` is NOT idempotent and the
  API's five-second upstream abort surfaces as a 503 after the INSERT may have committed, so an
  ambiguous outcome is reported as typed `OUTCOME_UNKNOWN` and is never retried. Duplicate prevention
  lives in the coordinator, which memoises its bootstrap per auth generation.
- **Bootstrap** (`bootstrap/`): store created LAST, exactly once per runtime generation, from frozen
  laws only — `FOLLOW_LIVE`, `initialCameraIntent()`, `inspection: null`. A brand-new Session has
  `LH = null`, so no `SP(1)` and no `V` are invented and no projection is requested.
- **Live driver** (`live/`): foreground-only HTTP catch-up over the existing T-03 transports. No
  WebSocket, no SSE, no background polling. One injected cadence (5000 ms, justified and pinned in one
  owner) with bounded jittered backoff; every application is gated on the runtime generation and the
  authenticated identity, so sign-out, user replacement and disposal produce zero late writes.

Contract: `npm run test:t12p-mobile-runtime-entry-contract` (repository root) plus the Jest suites
under `src/runtime-entry/__tests__/`. Design notes:
`docs/mobile-runtime-entry-preconditions-v1.md`.

## Recovery / persistence (T-13)

`src/recovery/` is the Product recovery persistence boundary: after app close, process death, cold
launch or device restart, the reader returns to the same active conversation Session and the same
durable viewpoint, reconciled against fresh server truth before anything is READY.

> **Persist the durable viewpoint and the active Session locator. Re-fetch server truth before
> READY. Reconstruct derived state. Reset ephemeral state. Never present stale local state as current
> truth.**

- **Separate from auth, by construction.** The auth store (`runtime-entry/auth/`) holds Supabase
  session material only, in `qandeel-auth-session.db`. The Product recovery store holds the record
  below, in its own `qandeel-product-recovery.db`, through the same `expo-sqlite/kv-store` mechanism
  and no new library. A static contract proves that exactly two production modules name the storage
  mechanism and that neither carries the other's vocabulary.
- **The record** (`schema/`): `ownerUserId` (identity namespace, non-secret), `sessionId` (server-
  minted), `viewpoint = { TM, IF_ref, MC, RH }`, `sequence` (write ordering), `schemaVersion`. `LH`,
  `LF`, the effective `TC`, `K(TC)`, `V`, disclosures, cursors, presentation, motion and every
  credential have no key. Decoding is exact and fail-closed with the kernel's own validators and T-04's
  camera decoder; a corrupt, partial, incompatible or foreign-owner record is refused whole and never
  repaired. Older schemas migrate only through explicit tested steps (none for v1); newer are refused.
- **The store** (`store/`): namespaced per identity, one value per record, one serialized chain, a
  monotonic sequence so an older async write can never overwrite a newer snapshot, admission re-asked
  inside the chain so a retired generation commits nothing. Independently testable and clearable.
- **The order** (consumed by `src/integration/`): auth identity → load and validate THIS identity's
  record → `FRESH` (the existing clean bootstrap) | `RESUME` (the existing bootstrap through its
  `existingSessionId` seam, so the Session is validated by the snapshot fetch and fresh `LH` / `LF`
  arrive before any store exists) | `REFUSED` (`RECOVERY_FAILED`, no replacement Session). READY is
  published exactly once, after the bootstrap resolved.
- **`FOLLOW_LIVE`** persists the mode and no position: effective `TC` is the fresh `LH`.
  **`PINNED(t)`** persists exactly `t`; the initial disclosure is fetched at `t`, and an impossible `t`
  fails closed. **`IF_ref`**, **`MC`** and **`RH`** come back exactly; `BACK_ONE_STEP` works from
  restored history. The process-local Exact Return origin is intentionally reset by restart.
- **The writer** (`writer/`): advances the durable snapshot from the ONE store on effective acts only —
  a passive `LH` / `LF` delivery issues nothing — and never blocks the store or the UI.
- Not here, by design: any Product sign-in gateway (`QAN-BL-AUTH-01`), credential hardening
  (`QAN-BL-SEC-01`), a session browser, cross-Session Timeline, Replay, an offline world cache, or
  background polling.

Contract: `npm run test:t13-recovery-persistence-contract` (repository root) plus the Jest suites
under `src/recovery/__tests__/` and the two T-13 suites under `src/integration/__tests__/`. Design
notes: `docs/recovery-persistence-v1.md`.

## Repository forward-safety gate

`npm run test:forward-safety-contract` (repository root) mirrors the repository, applies the
authorized future changes that are known to be coming — a new Mobile CI gate, a new migration, T-10
motion, T-11 responsive work, T-12 shell integration, a new root devDependency — and re-runs every
static contract against the mutated tree, then requires the mutations that must be refused to fail.
It exists because a static contract that freezes a file the whole repository shares will break
correct work done by someone who never read it, which has already happened twice here.

## Toolchain pins (Expo SDK 57)

| Package | Pin |
| --- | --- |
| `expo` | `~57.0.20` |
| `react-native` | `0.86.3` (the New Architecture is the only architecture on this SDK line; there is no toggle) |
| `react` / `@types/react` | `19.2.3` / `~19.2.2` |
| `expo-router` with `react-native-screens ~4.26.0`, `react-native-safe-area-context ~5.7.0`, `expo-linking ~57.0.9`, `expo-constants ~57.0.17`, `expo-status-bar ~57.0.1` | `~57.0.19` |
| `expo-dev-client` | `~57.0.18` |
| `react-native-reanimated` / `react-native-worklets` / `react-native-gesture-handler` | `4.5.1` / `0.10.1` / `~2.32.0` (mechanically required: `expo-router` depends on `react-native-drawer-layout`, whose non-optional peers are Reanimated and Gesture Handler; pinned to the SDK 57 bundled versions, not used by the shell) |
| `typescript` | `~5.9.3` (intentional exception, see below) |
| `jest` / `jest-expo` / `@types/jest` | `~29.7.0` / `~57.0.5` / `^29.5.14` |
| `@testing-library/react-native` / `test-renderer` | `^14.0.1` / `^1.2.0` |
| `expo-doctor` | `^1.20.4` |
| `eslint` / `eslint-config-expo` | `^9.39.5` / `~57.0.2` |

Node.js 22.13.0 or newer is required (repository root `engines`).

## Intentional TypeScript exception

Expo SDK 57 templates ship TypeScript 6.x. This workspace pins `typescript ~5.9.3` on
purpose and declares the exception in `package.json` through Expo's documented
dependency-validation exclusion, `expo.install.exclude`:

```json
{ "expo": { "install": { "exclude": ["typescript", "@shopify/react-native-skia"] } } }
```

Why: the repository holds exactly one TypeScript line. The API's root scripts invoke the
root-hoisted `tsc` by path, so a second major would make API type-checking depend on npm's
hoisting order, and TypeScript 6 deprecates options the root `tsconfig.base.json` relies
on. `expo/tsconfig.base` needs only options available since TypeScript 5.5. Moving the
repository to TypeScript 6 is a separate toolchain task, never part of the mobile
foundation.

The exclusion is honoured by `expo start`, `expo-doctor` and `expo install --check` /
`--fix`. Both `npm run deps:check` (`expo install --check`, non-mutating) and
`npm run doctor` (`expo-doctor`) must pass with no unresolved TypeScript mismatch; the
dependency version check is never skipped.


## Intentional react-native-skia exception

Expo SDK 57 bundles `@shopify/react-native-skia` 2.6.2. This workspace pins **2.7.0** on
purpose and declares the exception beside the TypeScript one, through the same documented
dependency-validation exclusion:

```json
{ "expo": { "install": { "exclude": ["typescript", "@shopify/react-native-skia"] } } }
```

Why: the COSMOS Living Analysis renderer (COSMOS-INT-01, Product Owner decisions D-13 and
D-14, 2026-11-15) was accepted and proven on the HONOR device on 2.7.0. That version carries
RN Skia PR #3932 (mapper stopped on unmount, view-registry tombstone), which on that device
halved the native memory retained per Analysis open against 2.6.2 (COSMOS V5 Skia 2.7.0
Experiment Report: 0.81 → 0.39 MB per open over opens 21–80; improved, not resolved — the
remaining retention is the accepted register item 021). The Product Owner decided the tested
direction is preserved rather than silently downgraded. 2.7.0 is a native dependency: the
native-impact CI jobs rebuild the Android and iOS projects on the version change, and the
pin is exact (never a range) for that reason.

How the gate stays whole: `npm run deps:check` (`expo install --check`, offline) and
`npm run doctor` (`expo-doctor`, offline) keep running in the mandatory Mobile CI step,
now named `Expo dependency validation (intentional typescript and react-native-skia
exclusions)`; nothing is skipped and nothing may fail. The exact pins live in
`tests/mobile-foundation-toolchain-contract.test.mjs` and the renderer contracts, each
re-anchored with this reason beside it. The non-blocking live-registry advisory workflow
reports the drift; that is its purpose. Returning to the SDK's bundled version is a
controlled change, never a side effect of `expo install --fix`.

## Continuous Native Generation policy

`ios/` and `android/` are generated by `expo prebuild` and are **never committed**. Manual
edits to generated native projects are not canonical source. Native customization follows
the frozen hierarchy:

1. supported Expo / React Native APIs and maintained libraries (default);
2. an idempotent Expo config plugin (pre-authorized; idempotency is asserted in CI);
3. an Expo Module or explicit native module (pre-authorized with the frozen requirement named);
4. direct manipulation of generated native files or dangerous mods: **not pre-authorized**;
   it requires a separate Engineering Architecture review.

**W2-02 Level-4 exception — APPROVED (bounded).** The independent Engineering Architecture review of W2-02
(R1) recorded: *APPROVED — bounded W2-02 Level-4 exception*. The approval covers only
`plugins/with-andeel-launch-identity.js`, only its two current dangerous-mod file-install steps, and only
the canonical icon / launch resource installation W2-02 requires. Those steps copy the vendored canonical
bytes (`assets/brand/i-08b2.5/`), delete the named Expo template icon / splash-logo files, and write the World
colour asset; since R2 the iOS step also deletes the template launch storyboard, because the Launch Screen is the
Info.plist `UILaunchScreen` colour (a typed mod). It was needed because Expo's `icon` / `adaptiveIcon` config
would re-encode, re-frame and rasterize the I-08B2.5 exports. Every other W2-02 change is a typed mod. The
approval does not authorize any future expansion: another dangerous mod, a new file it writes, or a use
beyond the W2-02 resources needs its own Engineering Architecture review. No other file may use a dangerous
mod; the mobile foundation contract enforces that, and `npm run prebuild:launch-identity:mobile` proves the generated result with planted defects
([record](../../docs/e2e/QANDEEL_W2_02_PRODUCTION_LAUNCH_IDENTITY_IMPLEMENTATION_RECORD_v1.md)).

**W3-01 — one Level-3 local Expo module.** `modules/andeel-app-appearance/` (Android only, autolinked from the
default `./modules` directory) exposes one function, `setApplicationNightMode`, so the reader's Dark / Light / System
preference (P1 §12) becomes the platform's persisted application night mode (`UiModeManager.setApplicationNightMode`,
API 31+) and the next cold launch's system splash does not contradict it. It is the "small native bridge" the W2-02
record's §12 carry-forward named; it uses no dangerous mod and writes no generated file, and the W2-02 plugin no longer
declares a night mode at launch ([record](../../docs/e2e/QANDEEL_W3_01_GENERAL_SETTINGS_APPEARANCE_SIGNOUT_IMPLEMENTATION_RECORD_v1.md)).

`npm run prebuild:verify` proves two properties and then discards the generated directories
and requires an unchanged repository state: (1) re-running `expo prebuild --no-clean` over
the generated project leaves every file byte-identical (idempotent re-application, the
Level-2 property), and (2) two clean generations are identical modulo the random Xcode
object identifiers that the project generator assigns on every run.

## Commands

Run from the repository root; each delegates to this workspace:

```sh
npm run typecheck:mobile
npm run lint:mobile
npm run test:mobile
npm run deps:check:mobile
npm run doctor:mobile
npm run prebuild:mobile
npm run start:mobile
```

`npm run start:mobile` starts the dev server for a development build (`expo-dev-client`).
Expo Go is not a target.

## Continuous integration

`.github/workflows/mobile-ci.yml` runs the gates above, then generates the native projects
and proves that the shell boots:

- **Android** (`ubuntu-latest`, Node 22, Temurin JDK 17): Release APK, API 36 x86_64
  emulator, Maestro boot smoke.
- **iOS** (`macos-26`, Node 22, Xcode 26.6 selected explicitly): Release simulator build,
  iPhone 17 / iOS 26.5, Maestro boot smoke.

Maestro is pinned to `cli-2.10.0` and verified against a literal SHA-256 before
extraction. The boot smoke (`.maestro/boot-smoke.yaml`) only asserts that the technical
shell is visible; no gesture or accessibility Product suite exists yet.

## Security boundary

No provider keys, credentials or secret-bearing environment files belong in this workspace
or in the app bundle.

T-12P added the one authorized exception in shape, not in kind: three PUBLIC facts — the API base
URL, the Supabase project URL and the Supabase **publishable** key — reach the bundle through
`app.config.js` and Expo `extra`. Supabase documents the publishable key as safe to ship because Row
Level Security, not the key, is the boundary. Everything placed in `extra` is readable by anyone
holding the binary, so nothing else may go there: a Supabase **secret** key, a provider key, a
database password or any private credential is still forbidden, and the config authority refuses an
elevated key at runtime rather than shipping it.
