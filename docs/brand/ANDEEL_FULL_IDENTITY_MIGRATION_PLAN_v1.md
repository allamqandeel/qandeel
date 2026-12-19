# ANDEEL — FULL IDENTITY MIGRATION-01: plan, identifier mapping and integration sequence (v1)

**Status:** PLAN DELIVERED / READY FOR PO REVIEW. Execution authorised by the PO directive of 19 December 2026. Database
and external steps run only in the order below, and only with the checks this plan names. Nothing is merged without
PO approval.
**Supersedes:** the default "PRESERVE" disposition in `ANDEEL_TECHNICAL_IDENTIFIER_DECISION_REGISTER_v1.md`. Each row
of that register is re-decided in §3 below.
**Baseline:** origin/main `f312ceb6`, plus Draft PR #437 (brand pass, `brand/andeel-identity-migration-01`). Draft
PR #436 (Intelligence Stage 2, `intel/isr-01-arc1-stage2`, 161 files, migrations 0270–0278) is still open.

## 1. Scale (measured on the baseline, 19 December 2026)

| Measure | Count |
|---|---|
| Tracked files | 6,156 |
| Files containing `qandeel` in any case (or «قنديل») | 3,300 |
| Occurrences of `qandeel` in any case | 38,175 |
| Tracked paths containing `qandeel` | 1,284. Of these, 303 are in `apps/mobile/modules`, 15 in `apps/api/src`, and about 960 are historical docs |
| Distinct `qandeel-*` test IDs in the mobile app | 1,954 |
| Distinct `QANDEEL_*` environment variables in code, CI and scripts | 362. Ten of them are in workflows; there are no `secrets.QANDEEL_*` and no `vars.QANDEEL_*` |
| Exported TypeScript symbols named `*Qandeel*` / `*QANDEEL*` | 73 |
| DB schema / tables / functions / columns / triggers-policies-indexes with `qandeel` in the name | 1 / 9 / 30 / 7 / 12 |
| DB literal `'QANDEEL'` (speaker / producer / role value) | 89 occurrences in migrations |
| DB versioned contract identifiers `'QANDEEL_*_Vn'` | more than 20 distinct values, for example `QANDEEL_REPLAY_RENDER_CONTRACT_V2` and `QANDEEL_HIM_RUNTIME_FOUNDATION_V1` |

A hand edit at this scale would collide with #436 on almost every file. The migration is therefore run by **a
deterministic, reviewable rename program with an explicit rule table**, and not by search-and-replace (§4).

## 2. Status of the CI failures on #437 (head `0fa1d128`)

| Failure | Cause | Disposition |
|---|---|---|
| Fast mobile contract gate: `ios: Info.plist was not generated` | **Rename.** `verify-voice-note-native.mjs` and `verify-introduction-photo-native.mjs` assumed `ios/QANDEEL/`. Prebuild names the project after `expo.name`, now ANDEEL | **Fixed** (`7eb69dfb`). Both verifiers now find the `.xcodeproj`, as `verify-launch-identity-native.mjs` already does |
| iOS World gate, all 3 devices: `E-1: a QANDEEL turn … does not announce its speaker` | **Rename.** The XCUITest expected «قنديل: » / «QANDEEL: », but the app now says «أنديل: » / «ANDEEL: ». E-1 passes on main | **Fixed** (`7eb69dfb`). The expected prefix is updated; the assertion is unchanged |
| iOS Targeted Gate: the process watcher `pgrep -x QANDEEL` and the log predicate `process == "QANDEEL"` | **Rename.** The executable is named after `expo.name`. Evidence capture would have read nothing | **Fixed** (`7eb69dfb`), together with its contract pins |
| iOS Targeted Gate: `UT-3 — a tap on End did not draw the call entry again` and `ITG-T9 — … the quiet in-call line … was not drawn` | **Pre-existing.** The same two failures occur on main `f312ceb6` (run 50134449718) and on every #436 run | Not rename work. Left as found: no assertion was weakened. Owner as in the backlog |
| API CI: `H4-magic-fixture-count verify-migration-0266.mjs:402` | **Pre-existing** on main `f312ceb6` (run 50134449797). #436 edits `verify-migration-0266.mjs`, and its API CI no longer reports H4 | Left to #436, to avoid a conflicting edit to an Intelligence file |
| Replay export (iOS simulator): `ReplayVideoWriterTests` reports `timedOut` / STALL / "no end of stream" | **Pre-existing and intermittent.** The same test failed the same way on `recovery/task-11-…` and on `qre/t11-export-test-*`, and passed on main `87219b70`. #437 changes only the export *file name* string, not the writer | Not rename work. Recorded as a simulator timing failure; a rerun is the PO's call, because of the CI-cycle rule |

## 3. Old-to-new technical identifier mapping

Every row is **MIGRATE** unless its disposition says otherwise. Where a row keeps a value, the reason is
history, a compatibility window, or a provider-issued immutable identifier, as §7 of the directive requires.

| # | Layer | Old | New | Disposition / transition |
|---|---|---|---|---|
| M-1 | Android application ID | `com.qandeel.mobile` | `com.andeel.mobile` | MIGRATE. Needs a new Firebase Android app and a new `google-services.json` (§6). The app is unreleased, so no store continuity is lost |
| M-2 | iOS bundle identifier | `com.qandeel.mobile` | `com.andeel.mobile` | MIGRATE. Needs a new App ID with Push, VoIP background mode and provisioning (§6). Simulator CI needs no signing |
| M-3 | Expo slug / URL scheme / deep links | `qandeel` / `qandeel://` | `andeel` / `andeel://` | MIGRATE. 79 files use the scheme. The Supabase Auth redirect allow-list must add `andeel://` first and remove `qandeel://` after the cut-over (§6) |
| M-4 | npm packages | `qandeel`, `@qandeel/api`, `@qandeel/mobile`, `@qandeel/runtime` | `andeel`, `@andeel/api`, `@andeel/mobile`, `@andeel/runtime` | MIGRATE. Workspace-internal only, nothing is published. The lockfile is regenerated **once**, on a clean install |
| M-5 | Expo native modules (directories, podspecs, Kotlin packages, Swift types) | `modules/qandeel-*`, `expo.modules.qandeel*`, `Qandeel*Module`, `Qandeel*.podspec` | `modules/andeel-*`, `expo.modules.andeel*`, `Andeel*Module`, `Andeel*.podspec` | MIGRATE (303 paths). JS `requireNativeModule('Qandeel…')` names change in the same commit |
| M-6 | Config plugins | `plugins/with-qandeel-*` | `plugins/with-andeel-*` | MIGRATE |
| M-7 | Environment variables | `QANDEEL_*`, `EXPO_PUBLIC_QANDEEL_*` (362) | `ANDEEL_*`, `EXPO_PUBLIC_ANDEEL_*` | MIGRATE with a **temporary read alias**: one helper reads `ANDEEL_X ?? QANDEEL_X` and logs the old name once. **Sunset:** the alias is removed in the first release-hardening task, and at the latest before the first store submission. The PO's `.env` files are renamed by a provided script (values are never printed). CI uses no `QANDEEL_*` secrets |
| M-8 | HTTP headers | `X-Qandeel-Time-Zone`, `x-qandeel-export-manifest` | `X-Andeel-Time-Zone`, `x-andeel-export-manifest` | MIGRATE. The API and the app ship together, so there is no compatibility window |
| M-9 | API routes | `qandeel-actions`, `:postId/qandeel` | `andeel-actions`, `:postId/andeel` | MIGRATE. The client and the route-rate-limit census change in the same commit |
| M-10 | Public World handle | `@qandeel` | `@andeel` | MIGRATE. Detection lives in DB migration 0147, so a new migration accepts `@andeel`. **Recommendation:** also accept `@qandeel` as an alias for one release, then remove it (PO decision D-4) |
| M-11 | Mobile test IDs | `qandeel-*` (1,954) | `andeel-*` | MIGRATE. Maestro flows, XCUITests and contract tests change in the same commit |
| M-12 | Local storage keys | `qandeel.appearance.v1`, `qandeel.live-call.v1/v2`, … | `andeel.*` | MIGRATE with a **one-read migration**: on first launch the app moves an old key's value to the new key and deletes the old key. This preserves the PO's own device state |
| M-13 | Design tokens | `qandeel.role.*`, `qandeel.state.*`, … | `andeel.*` | MIGRATE |
| M-14 | Source symbols and file names | `*Qandeel*` / `*QANDEEL*` symbols (73 exported), `qandeel-*.ts` file names | `*Andeel*` / `*ANDEEL*`, `andeel-*.ts` | MIGRATE |
| M-15 | DB schema | `qandeel_reply_intent_private` | `andeel_reply_intent_private` | MIGRATE by `ALTER SCHEMA … RENAME` in a new migration (§5) |
| M-16 | DB tables (9) | for example `public.public_qandeel_responses`, `public_discussion_private.qandeel_invocations`, `shared_private.shared_qandeel_reply_work_leases` | `…andeel…` | MIGRATE by `ALTER TABLE … RENAME` (data, grants and RLS are kept by the database) |
| M-17 | DB functions (30), columns (7), triggers / policies / indexes (12) | for example `public.commit_shared_world_qandeel`, `include_qandeel`, `qandeel_responded_at` | `…andeel…` | MIGRATE by rename. **Every PL/pgSQL body that names a renamed object is re-created**, because PostgreSQL does not rewrite PL/pgSQL text on rename (§5) |
| M-18 | DB speaker / producer / role value | `'QANDEEL'` | `'ANDEEL'` | MIGRATE in operational tables (data update plus constraint swap, in one transaction). **Kept as recorded** in hash-pinned or append-only *evidence* (consent grants, audit and erasure ledgers), where rewriting would falsify evidence. Readers map both values to ANDEEL (PO decision D-2) |
| M-19 | DB / contract version identifiers | `QANDEEL_*_Vn` (for example `QANDEEL_REPLAY_RENDER_CONTRACT_V2`) | unchanged; **new** versions are named `ANDEEL_*_Vn` | KEEP. These are stable historical decision IDs, which the directive (§7) preserves. They name approved contracts, and they are stored and hashed in evidence |
| M-20 | Applied migration files | `database/migrations/0001…0278` | unchanged | KEEP. They are applied history; a new migration does the rename |
| M-21 | CI workflows and scripts | job names, paths, `QANDEEL_*` env, gate scripts | ANDEEL | MIGRATE. Workflow files keep their file names when a GitHub required-check name depends on them, until the PO updates branch protection |
| M-22 | Active governance locators | `QANDEEL_CURRENT_STATE.md`, `QANDEEL_PROJECT_MAP.md`, `QANDEEL_PRODUCT_ROADMAP.md`, `docs/qandeel-canonical-backlog-v1.md` | `ANDEEL_*.md`, `docs/andeel-canonical-backlog-v1.md` | MIGRATE by `git mv` (history kept), with `AGENTS.md` and every test that reads them updated in the same commit |
| M-23 | Historical documents (about 960 paths, `QANDEEL_*.md` and figures) | as named | unchanged | KEEP. They are evidence, cited by path in commits, records and contract tests. The identity-transition annotation applies (brand record §2) |
| M-24 | Consent and provider-disclosure texts | `VOICE_RECORDING_V5`, the AI-01 disclosures (0269), `MATCHING_ONBOARDING_ASSISTANCE_V1` | `VOICE_RECORDING_V6`, the next AI-01 versions, `MATCHING_ONBOARDING_ASSISTANCE_V2`: brand-only texts | NEW VERSIONS (§7). Old versions, hashes and grants are kept |
| M-25 | GitHub repository | `allamqandeel/qandeel` | `…/andeel` | PREPARE (§6). A PO action; GitHub keeps redirects |
| M-26 | Provider projects | Supabase, GCP, Firebase, Expo / EAS display names and labels | ANDEEL | PREPARE (§6). Display names can change; issued IDs cannot |

## 4. How the code migration is executed (the rename program)

1. **The rule table is code.** `scripts/andeel-identity/rules.mjs` lists every rule of §3 as an exact token or an
   anchored pattern, its scope (which paths), and its exclusions:
   - applied migrations 0001–0278;
   - historical documents;
   - hash-pinned consent texts;
   - `QANDEEL_*_Vn` contract IDs;
   - recorded commit SHAs and evidence files.

   A token that no rule covers is reported, never changed.
2. **One program, two modes.** `--dry-run` writes a report of every file, occurrence and rule. `--apply` makes the
   changes and performs the path renames with `git mv`. The program is idempotent: a second run changes nothing.
3. **Reproducible across branches.** Because the program is deterministic, the same rename can be run on any branch.
   This is what makes the integration sequence in §8 conflict-free.
4. **Remaining-reference proof.** After `--apply`, a census lists every remaining `qandeel` / `QANDEEL` / «قنديل»
   occurrence with the rule that kept it (M-18 evidence, M-19, M-20, M-23, M-24 and so on). A contract test fails on any
   occurrence the census cannot justify. That test is the "every remaining reference has a justification" requirement,
   made executable.

### 4.1 First dry-run census (`node scripts/andeel-identity/census.mjs --out <dir>`, head `49c45a06`)

| Measure | Value |
|---|---|
| Occurrences (all cases, plus «قنديل») | 40,874 |
| KEPT by rule (historical docs 19,147; applied migrations 2,383; contract IDs 425; recorded results 215; brand records 190) | 22,360 |
| **MIGRATING** | **18,514 in 1,796 files** |
| Largest migrating rules | test IDs 6,465; brand prose in code comments and strings 3,610; active governance docs 2,465 (editorial); env vars 1,872; symbols 1,240; DB-object names in code 709; storage / design-token keys 592; role value 436 |
| Largest migrating areas | `apps/mobile/src` 6,694; `apps/api/src` 2,659; `apps/mobile/.maestro` 906; the backlog and the three locators about 2,270 (editorial); `scripts/s8a-04` 679; `database/tests` 345; `apps/mobile/modules` 340 |
| Unclassified | 0 |

The census shows three refinements the apply step needs before it runs:

1. **Tests that pin applied migrations.** 1,454 migrating occurrences are in 185 repository test files. Some of these
   assertions read *applied* migration text, which keeps the old names (M-20). They must keep them too. The apply
   step therefore separates "reads a migration file" from "reads live code" per assertion, and a test's change is
   reviewed, never blind.
2. **Historical task harnesses.** Scripts under `scripts/<task>/` that no `package.json` script, workflow or active
   test runs (for example the `scripts/s8a-04/cp3d-v2` fixtures, 400 prose occurrences) are historical evidence, so
   they are KEPT. A script is *active* only if something live runs it.
3. **Consent sources.** The consent-source list grows to every file that holds a database-versioned text:
   `database/matching-consent-texts-v1.mjs` and the AI-01 provider-disclosure source join the three files already
   listed.

## 5. Database identity migration (design)

- **Numbering:** first free after #436 → **0279** (and onward if split). If #436's numbering changes before merge, this
  migration is renumbered with it.
- **Generation:**
  1. Start from a fresh database built from 0001…0278.
  2. Read the live catalogue: `pg_get_functiondef`, policies, triggers, constraints and grants.
  3. A generator applies the M-15 to M-18 map. It emits one forward-only, single-transaction migration:
     - `ALTER … RENAME` for the schema, tables, columns and functions;
     - `CREATE OR REPLACE` for every function, policy and trigger whose text names a renamed object;
     - an `UPDATE` plus constraint swap for operational `'QANDEEL'` values.
  4. A deploy guard refuses to run unless the catalogue matches the expected pre-image. This is the same pattern as
     the existing 0188 / 0261 anchors.
- **Kept by the database:** data, OIDs, grants, RLS enablement and foreign keys. Renames do not copy or drop data.
  Nothing is dropped. Append-only ledgers are not rewritten (M-18).
- **Verifiers:**
  - The `database/verify-migration-*.mjs` scripts that call renamed objects are updated to the new names. They are
    active code.
  - A new `verify-migration-0279.mjs` proves four things:
    1. the catalogue has no `qandeel` object except the allow-listed historical ones;
    2. every renamed function still runs under its grants;
    3. RLS still refuses another person;
    4. the `'QANDEEL'` → `'ANDEEL'` value change touched only operational rows.
- **Fresh install:** every migration from 0001 to 0279 on an empty database, then the full verifier suite. This is
  the existing API CI path.
- **Existing development database (the hosted Supabase project with the PO's test data):**
  1. `pg_dump` the database to a local, encrypted file kept outside the repository.
  2. Restore it into a scratch local Postgres 17.
  3. Apply 0279.
  4. Compare per-table row counts and per-table content hashes before and after. Only the renamed names and the
     operational `'QANDEEL'` value may differ.
  5. Run the verifiers.
  6. Only then apply 0279 to the hosted project, in the same release window as the code cut-over.

  No reset, no drop, and no data deletion. The dump is the rollback.

## 6. External infrastructure readiness

| Provider | Changeable now (display) | Provider-issued / immutable | Needed for the cut-over | Cost / authorisation |
|---|---|---|---|---|
| GitHub | Repository name (`qandeel` → `andeel`); GitHub keeps redirects for git and web | Repository ID | Rename (PO), then update the local remotes and any hard-coded `allamqandeel/qandeel` URLs | Free. PO action |
| Apple Developer | App name in App Store Connect (later) | Team ID; the `com.qandeel.mobile` App ID (cannot be renamed) | Register App ID `com.andeel.mobile` with Push Notifications and Background Modes (VoIP, audio), plus provisioning profiles. An APNs auth key (.p8) is team-wide and is reused; a VoIP certificate is per App ID if certificates are used | Membership already paid. PO action |
| Firebase / FCM | Project display name | Project ID, sender ID | Add the Android app `com.andeel.mobile` (new `google-services.json`, supplied by `QANDEEL_…`, later `ANDEEL_ANDROID_GOOGLE_SERVICES_FILE`) and the iOS app if FCM is used for iOS | Free. PO action |
| Google Cloud | Project display name and labels | Project ID and number | Labels only; resource names that contain `qandeel` (buckets, services) are inventoried before any change. A bucket cannot be renamed: it is copied, with cost | Display: free. A bucket copy needs PO authorisation |
| Supabase | Project name | Project ref (URL host) | The Auth redirect allow-list (add `andeel://`), the site URL, and email templates naming QANDEEL | Free. PO action, or Claude with PO approval |
| Expo / EAS | Project display name, slug (linked) | EAS `projectId` | If a slug change detaches the project: create a new EAS project, `andeel`, and move the credentials | Free tier. PO action |
| Domains / DNS / email | — | — | Buy `andeel.com` and `andeel.ai`, set up DNS, then official email and its SPF / DKIM / DMARC | **Paid. PO purchase**: never by Claude |
| App Store / Google Play | Listings do not exist yet | — | Created under ANDEEL at first submission | Store fees. PO |

## 7. Consent and provider disclosures (brand-only new versions)

- New versions, each the current text with **only** the brand rule applied (قنديل → أنديل, QANDEEL → ANDEEL, and no
  other character changed):
  - `VOICE_RECORDING_V6` (from V5);
  - the AI-01 provider-disclosure versions after those installed by 0269;
  - `MATCHING_ONBOARDING_ASSISTANCE_V2` (from V1).
- Each is installed by a migration, with SHA-256 pins on the client and the server, exactly as V5 / 0261 does. The
  install is in the same migration series as 0279, and is reviewed separately.
- Historical versions, their hashes, every grant and every audit row stay as they are. A grant under V5 stays valid
  evidence of what that person accepted.
- **PO decision D-1:**
  - **(a) Re-ask.** Every user sees the ANDEEL text once. Today that means only the PO's test accounts.
  - **(b) Silent supersession.** Treat a brand-only version as equivalent to its predecessor, so it does not re-ask.

  The current consent contracts implement (a): a new version re-asks. (b) would change consent semantics, and needs
  an explicit PO decision. **Recommendation: (a).** There are no customers, so the cost is a few test re-consents, and
  semantics stay unchanged.

## 8. Implementation phases and integration sequence

| Phase | Content | Lands as | Depends on |
|---|---|---|---|
| P0 | Brand pass + four CI regression fixes | #437 (existing) | — |
| P1 | The rename program, rule table, census test and DB generator, proved by a dry run on main | A tooling-only PR, or added to #437 | — |
| P2 | Code, config, native, packages, paths, env aliases and CI, all generated by P1 | **One** cut-over PR | #436 merged (recommended), P1 |
| P3 | DB migration 0279 plus verifier updates; fresh-install and existing-database rehearsals | The same cut-over PR as P2 (code and schema must change together) | #436's 0270–0278 merged |
| P4 | Consent and disclosure brand-only versions | The cut-over PR or a follow-up | D-1 |
| P5 | Active locators renamed (M-22) | The cut-over PR | — |
| P6 | External infrastructure (§6) | PO actions, sequenced: Apple App ID / Firebase / Supabase redirect **before** the first device build of P2; GitHub rename **after** the cut-over PR merges | PO |

**Sequence with the Intelligence workstream (#436). Recommended: Option A.**

- **Option A:**
  1. #437 merges. It touches only copy and the three locators.
  2. #436 continues and merges unaffected.
  3. The P2 + P3 cut-over is generated by P1 on the new main and lands as one PR, with one full CI cycle.

  Intelligence evidence pinned to #436's SHAs stays valid, because its branch is never rewritten.
- **Option B:** cut over now; #436 then rebases by running the same P1 program on its branch. This is possible
  because P1 is deterministic, but it rewrites #436's files and invalidates its SHA-pinned evidence. **Not
  recommended while G3 is open.**

**CI economy:** a full CI cycle runs on P1 (tooling, cheap) and on the cut-over PR. Native gates rerun only there.

## 9. Verification plan (free and deterministic)

| Area | Check |
|---|---|
| Packages | Clean install from the regenerated lockfile in CI (the local junction `node_modules` are not a valid test); the `@andeel/*` workspace resolves; `tsc` passes for the API and the app |
| Builds | Android release APK and iOS release simulator app (the existing CI producers); prebuild verifiers for the app identity, voice notes, introduction photos and launch identity, against the new IDs |
| Database | Fresh install of 0001–0279 plus every verifier; existing-database rehearsal (§5) with row counts and content hashes |
| Authentication | Sign-in flow against the local stack; `andeel://` redirect handling (Maestro) |
| Notifications | A3-02 push contracts; the FCM registration path with the new `google-services.json` (CI build input) |
| Live calls / Replay / export | The existing iOS Targeted Gate, the Replay gate and export tests, and the Kotlin JUnit tests, all on the renamed native modules |
| Shared / Public World | The API specs plus the World gate (E-1 with ANDEEL) |
| Remaining references | The census test of §4 |

A paid check of real-model self-identification and of the pronunciation of «أنديل» is **not** included: it needs
separate authorisation (`QAN-BL-BRAND-02`).

## 10. Open PO decisions

- **D-1:** a brand-only consent version re-asks (recommended) or silently supersedes (§7).
- **D-2:** the `'QANDEEL'` value in hash-pinned / append-only evidence stays as recorded and is read as ANDEEL
  (recommended), or the evidence is rewritten (not recommended: it falsifies evidence).
- **D-3:** `QANDEEL_*_Vn` contract IDs stay as historical IDs (recommended); new versions use `ANDEEL_`.
- **D-4:** `@qandeel` is accepted as a one-release alias of `@andeel` (recommended), or removed at once.
- **D-5:** integration sequence: Option A (recommended) or B (§8).
- **D-6:** the environment-variable alias sunset: the release-hardening task (recommended).
- **D-7:** the external actions of §6, including the domain purchases. These are PO actions only.
- **D-8:** the Arabic home-screen name and the visual identity (`ANDEEL — VISUAL BRAND IDENTITY-01`).
