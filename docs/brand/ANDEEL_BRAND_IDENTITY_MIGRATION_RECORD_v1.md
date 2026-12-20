# ANDEEL — Brand Identity Migration Record v1

**Task:** `ANDEEL — OFFICIAL BRAND IDENTITY MIGRATION-01` — **DELIVERED / READY FOR PO REVIEW** (not merged; no merge
without the Product Owner)
**Decision:** the Product Owner, **19 December 2026** — "ANDEEL — OFFICIAL BRAND IDENTITY MIGRATION-01", status
APPROVED FOR EXECUTION
**Effective date of the identity:** 2026-12-19
**Branch:** `brand/andeel-identity-migration-01` (worktree `E:/andeel01`), cut from `main` at `f312ceb6`
**Authority:** this record is the canonical source of the brand decision and of how the repository applies it. It
changes no product semantic, contract, consent, runtime ownership, data model or milestone.

---

## 1. The decision

| | Previous identity | Official identity |
| --- | --- | --- |
| Arabic | قنديل | **أنديل** |
| English | QANDEEL | **ANDEEL** |

The Arabic name is written exactly **أنديل** and pronounced naturally in Egyptian Arabic. This is an identity
migration of the project, product, application and AI personality. It is **not** a new product, an architectural
reset or a change of vision. Every previously approved product decision, contract, requirement, governance rule,
milestone and acceptance record stays valid and is **not** reopened by the rename.

**Out of scope (separate task):** the logo and every graphical asset stay unchanged until
**`ANDEEL — VISUAL BRAND IDENTITY-01`**, designed and approved by the Product Owner directly (`QAN-BL-BRAND-03`).

## 2. Binding identity-transition annotation (applies to every historical document)

From 2026-12-19, **«قنديل» / QANDEEL / Qandeel in any document, record, evidence file, commit message, pull request,
test name, migration or identifier written before this date means the product now named «أنديل» / ANDEEL.** Historical
documents are kept exactly as written so that decisions, task identifiers, evidence, commit references and acceptance
records stay traceable; they are not rewritten and do not each carry a banner. This one annotation, repeated at the top
of the active locators (`QANDEEL_CURRENT_STATE.md`, `QANDEEL_PROJECT_MAP.md`, `QANDEEL_PRODUCT_ROADMAP.md`, the canonical
backlog, `AGENTS.md`, `README.md`), binds over all of them.

Task identifiers, backlog IDs (`QAN-BL-*`, `QAN-INF-*`, `QAN-GOV-*`), file names (`QANDEEL_*.md`, `docs/e2e/QANDEEL_*`),
branch names and commit references are **stable identifiers** and keep their spelling (BG-04: IDs are never reused or
renamed). See the technical identifier register for the rest.

## 3. Naming convention from now on

- Product, application and assistant: **ANDEEL** in English text, **أنديل** in Arabic text. Not "Andeel", not "Qandeel".
- English grammar: **an** ANDEEL (the article changes with the name: "an ANDEEL account").
- New task names use the new identity (for example `ANDEEL — VISUAL BRAND IDENTITY-01`). New backlog items keep the
  stable `QAN-BL-` namespace (an identifier, not a brand claim; the governance tests parse it).
- New documents are titled `ANDEEL — …`; existing documents keep their file names.

## 4. How the rename was applied (no blind search-and-replace)

A deterministic, reviewed transformation was applied **only to the string literals** of an explicit list of
user-facing and identity files (never comments, identifiers, enum tokens, paths, handles or lowercase identifiers):

1. «قنديل» → «أنديل» (attached prefixes are kept: «لقنديل» → «لأنديل», «بقنديل» → «بأنديل»);
2. "a QANDEEL" / "a Qandeel" → "an ANDEEL";
3. QANDEEL / Qandeel as a standalone word → ANDEEL (not inside `QANDEEL_X`, `X-Qandeel-…`, `@qandeel`, `[QANDEEL]`).

Every change was listed and reviewed. Every changed literal was then checked against the database migrations and
verifiers to make sure no server-recorded text (a consent version) was touched; one was found (the `0154` Introductions
consent) and restored byte for byte (§7).

Tests that pin today's copy to a **historical** Copy Gate record compare against that record passed through
`apps/mobile/src/brand/rebrand-historical-copy.ts` (test support only) — exactly the substitution above and nothing
else — so they still prove that the words are the approved words with only the name changed. Consent texts are never
re-anchored.

## 5. AI identity migration

The assistant's identity is generated from **one canonical source**, `apps/api/src/capabilities/brand-identity.ts`
(`BRAND_NAME_EN = 'ANDEEL'`, `BRAND_NAME_AR = 'أنديل'`, the former names kept only to be recognised, and
`BRAND_CONTINUITY_GUIDANCE`). Nothing rewrites a reply after generation.

| Experience | Identity source | Change |
| --- | --- | --- |
| Written conversation (Personal) | `QANDEEL_IDENTITY_GUIDANCE` (`qandeel-self-knowledge.ts`) | "you are ANDEEL (أنديل), the intelligence of the ANDEEL app" + continuity line |
| Voice messages | the same Personal guidance (voice-channel line appended after it) | inherited |
| Live calls | the same Personal guidance (`live-call-reply.service`) | inherited |
| Shared World | `QANDEEL_WORLD_IDENTITY_GUIDANCE` (`world-identity.ts`) + Shared frame | identity line + "you, ANDEEL" in `shared-conversation-model-input.ts` |
| Public World | `QANDEEL_WORLD_IDENTITY_GUIDANCE` + Public frame | identity line + "the ANDEEL Public World … you, ANDEEL" and "An earlier public ANDEEL response" in `public-qandeel-model-input.ts` |
| Identity and capability explanations | the capability catalogue rendered into `<qandeel_capabilities>` | "ANDEEL Understanding (فهم أنديل)", "ANDEEL's introductions" |

The continuity line tells the model that its name was QANDEEL (قنديل) until 19 December 2026 and is now ANDEEL (أنديل);
that a person may still use the former name and that internal data labels may still read QANDEEL, both meaning itself;
that it always refers to itself as ANDEEL (أنديل); and that it mentions the former name only if asked. It scripts no
reply and names no trigger word (the existing "scripts no reply" checks still hold).

**Users never need the former name:** the deterministic command interpreters that strip a vocative now accept
«أنديل» (and the common spellings «انديل» / «إنديل») and "andeel" exactly as they accepted «قنديل» / "qandeel", which stay
accepted (`memory-control.interpreter.ts`, `memory-control.resolution.ts`, `interaction-preference-command.interpreter.ts`).
One exception remains, the Public World `@qandeel` invocation handle (§8, `QAN-BL-BRAND-04`).

**Preserved unchanged:** the Behavioral Runtime text (Text v1 / v2), the personality core, the Egyptian-dialect and
language authority, the voice (Gemini TTS `en-us-cruz`) and vocal performance, every intelligence pipeline and every
memory semantic. Internal analysis prompts (attention evaluator, understanding capture, thread establishment, semantic
interpreter, disclosure judge) still use QANDEEL as a **role / speaker label** tied to the database's `producer` /
`speaker` tokens. They do not speak to users; they are part of the qualified ISR-01 intelligence path and are left for
the Intelligence workstream (register, row P-6).

## 6. Application identity migration

| Surface | Where | Status |
| --- | --- | --- |
| App display name (Android launcher, iOS home screen) | `apps/mobile/app.json` `expo.name`; its guards: `scripts/verify-launch-identity-native.mjs` (A-LABEL / I-PLIST, the planted defect is now a reversion to QANDEEL), `scripts/w2/run-w2-02-ios-proof.sh`, the Maestro boot smoke and W2-02 home-screen flows | ANDEEL |
| OS permission purpose strings (microphone, photo choice, saving to Photos) | `app.json`, `locales/en.json`, `locales/ar.json` | ANDEEL / أنديل |
| Onboarding, first conversation opening ("I'm ANDEEL" / «أنا أنديل») | `account/copy.ts` | migrated |
| Authentication (sign-in ID help, password recovery) | `account/copy.ts`, `account/access/copy.ts` | migrated |
| Settings and profile ("ANDEEL & Conversation", account deletion) | `settings/copy.ts` | migrated |
| Conversations (composer, reply attribution, waiting / failure, deletion) | `conversation/copy.ts`, `deletion-copy.ts` | migrated |
| Live calls (call title, "ANDEEL is speaking", microphone) and CallKit's caller name | `voice-call/live-call-copy.ts`, `QandeelVoiceCallModule.swift` | migrated |
| Voice messages (UI rows, spoken-reply label) | `voice-note/voice-note-copy.ts` (non-consent rows) | migrated |
| Notifications (in-app Activity, push education, lock-screen titles written by the server) | `activity/copy.ts`, `push/copy.ts`, `apps/api/src/push/push-projection.ts` | migrated |
| Replay and exported videos (export file name `ANDEEL-…` / `ANDEEL_….mp4`, Android folder `Movies/ANDEEL`, save-to-Photos purpose) | `replay-video/video-controller.ts`, `ReplayDelivery.kt`, `ReplayDelivery.swift`, `replay-distribution/copy.ts` | migrated (earlier saves stay in `Movies/QANDEEL`) |
| Shared World (switcher, invitation, permissions, Personal world name) | `shared-world/*copy.ts` | migrated |
| Public World (switcher, discussion hint, placement, authoring, compose) | `public-world/**`, `public-authoring/*`, `public-compose/source-copy.ts` | migrated (the `@qandeel` handle stays, §8) |
| Introductions (entry, preparation, proposals, sharing, Introduction World) | `introductions/*copy.ts` | migrated, except the `0154` consent text |
| Understanding and analysis words, camera guidance, reply actions | `understanding/copy.ts`, `analysis-language/analysis-copy.ts`, `cosmos/camera-motion/copy.ts`, `reply-action/copy.ts` | migrated |
| Error messages | the copy rows above (no API error text names the brand to users) | migrated |
| Consent and privacy **interfaces** (states, buttons, erase confirmations) | `understanding/consent-copy.ts` | migrated (brand word only; the semantics are unchanged) |
| Consent and disclosure **texts** versioned by the database | voice `VOICE_RECORDING_V1…V5`, AI-01 provider disclosures (`0269`), `MATCHING_ONBOARDING_ASSISTANCE_V1` (`0154`) | **unchanged**: PO decision `QAN-BL-BRAND-01` |
| Accessibility labels | the same copy rows (labels are drawn from them) | migrated |
| Runtime status screen title | `integration/composition/ProductRoot.tsx` | ANDEEL |
| Logo, icon, launch art, wordmarks | `apps/mobile/assets/brand/**` | **unchanged** (`QAN-BL-BRAND-03`) |

## 7. Consent and privacy integrity

A consent text the database versions (stored with its SHA-256 and recorded with every grant) cannot be edited: one
changed character is a new consent version, and a new version **asks every person again** (voice: "a person who agreed to
V3 is asked again"). A brand-only re-version would therefore change the consent experience of every user, which this
task may not do. Those texts are kept byte for byte, and the screens keep showing them only when the served text equals
the known text, exactly as before. Brand-only words in the surrounding interfaces changed; no consent semantic, no
version, no grant, no provider permission changed. Whether and when to issue brand-only consent versions is
`QAN-BL-BRAND-01`.

**Superseded in part by the Product Owner's D-1 (2026-12-19), under ANDEEL FULL IDENTITY MIGRATION-01:** a brand-only version
re-asks. Migration `0280` installs `VOICE_RECORDING_V6`, `PROVIDER_DISCLOSURE_{REPLY,SHARED_WORLD,PUBLIC_WORLD}_V2` and
`MATCHING_ONBOARDING_ASSISTANCE_V2`: each is its predecessor with the §4 rule alone applied, installed through the act that
installed the predecessor, which stays installed as history with every grant and decision. Purpose and providers are the
predecessor's; disclosure enforcement stays off; the operator-installed catalogues are untouched. The words above stay true
of every version before `0280`. `database/verify-migration-0280.mjs` is the proof.

## 8. Remaining former-name references, by category, and why

Counted mechanically on the branch (`git grep -i -E 'qandeel|قنديل'`), files / occurrences:

| Category | Files | Occurrences | Why it stays |
| --- | ---: | ---: | --- |
| A — historical / upstream authority (`docs/canonical-authority`) | 151 | 1,625 | historical record; covered by the §2 annotation |
| B — task records, evidence, design proofs (`docs/e2e`, `docs/design`, `docs/p4`) | 984 | 13,985 | accepted evidence and Copy Gate records; covered by §2 |
| C — frozen foundation documents | 11 | 72 | frozen (change control); covered by §2 |
| D — active governance locators and backlog | 6 | 1,660 | historical entries, IDs and file names; each now opens with the identity banner |
| E — other docs (runtime specs, closures) | 86 | 529 | historical; covered by §2 |
| F — database migrations | 193 | 2,169 | applied migrations are immutable; schema / table / function / enum names |
| G — database verifiers and tests | 284 | 2,027 | pin the migrations above |
| H — tests | 516 | 6,106 | test names, identifiers, fixtures (including users still saying «قنديل», which stays understood) |
| I — API source | 331 | 1,422 | identifiers, `producer` / `speaker` / role tokens, comments, versioned consent / disclosure texts, recognition lists |
| J — mobile source, native modules, config | 508 | 3,549 | identifiers, module and package names, bundle / application ID, scheme, comments, versioned consent texts |
| K — shared packages | 4 | 8 | `@qandeel/runtime` package namespace |
| L — CI, infrastructure, scripts | 219 | 1,580 | environment variables (`QANDEEL_*`), workflow names, script names |
| M — package manifests | 2 | 32 | `@qandeel/*` workspace names |

Plus 1,284 tracked file paths containing `qandeel` (file and folder names: stable identifiers).

**User-visible residues (each deliberate):**

1. the database-versioned consent and disclosure texts (§7, `QAN-BL-BRAND-01`);
2. the Public World invocation handle `@qandeel`: detected by the database (`0147`), so `@andeel` needs a migration
   coordinated with the Intelligence workstream's migration numbering (`QAN-BL-BRAND-04`); the hint says "Write @qandeel
   to ask ANDEEL here", which is accurate;
3. the deep-link scheme `qandeel://` (a link, not shown as text) and the Android / iOS application identifiers
   `com.qandeel.mobile` (shown only in system settings / store metadata) — register;
4. the logo and graphical assets (`QAN-BL-BRAND-03`).

## 9. Verification (free, deterministic; no paid provider call, no device build)

Every check below ran on this branch's final tree, on 19 December 2026.

| Check | Result |
|---|---|
| Repository contract tests, `node --test tests/*.test.mjs` (includes forward-safety) | **1,979 / 1,979 pass**, exit 0 |
| `npm run test:task-closure-governance-contract` | **25 / 25 pass** |
| Mobile Jest, full suite | **399 / 399 suites pass**: 4,879 tests pass, 3 skipped |
| API Jest, full suite | 427 / 440 suites pass, 9,244 tests pass. 13 suites fail to compile locally: TS2322 in `historical-projection-mapper.ts` against the stale junctioned `@qandeel/runtime` (`E:/t8voice`), in files this change does not touch. CI is authoritative. |
| `apps/api/src/capabilities/brand-identity.spec.ts` (new) | 15 / 15 pass |
| Type check, API and mobile, with `@qandeel/runtime` mapped to this worktree's `packages/runtime` | 0 errors |
| Mobile ESLint | 0 errors (6 warnings, already on main) |
| Consent integrity | every SHA-256-pinned consent / disclosure text is byte-identical to its migration (V1–V5, 0154, 0269) |

Not run, by design: any paid provider call (real-model self-identification, TTS pronunciation of «أنديل»; `QAN-BL-BRAND-02`), any device build or simulator run. The native string literals (CallKit caller name, export file name, Android folder) are verified by the CI native gates.

## 9A. PR #437 final CI dispositions (the Product Owner's final bounded corrective closure, 2026-12-20)

Candidate: `400d31ce` (local) = pushed head `7e399c96` + one Android manifest line. CI cycle 2 ran on `7e399c96`.
No engine was changed. The Intelligence, conversation, call, audio, attention, World, Replay, export-writer, camera and
timeline code is unchanged by the corrections (the corrections touch test fixtures, Maestro app IDs, one immutable consent
source restored to its approved bytes, Android resource names, and this manifest line).

| Workflow / job | Result at `7e399c96` | Disposition |
|---|---|---|
| Focused DB verification; S8B-06 native call tests | pass | — |
| Mobile CI — Android Release APK | fail: AAPT `resource xml/qandeel_replay_export_paths … not found` | **Rename defect, corrected** in `400d31ce` (`@xml/andeel_replay_export_paths`). Proven locally: `prebuild:android` + `:app:assembleRelease -PreactNativeArchitectures=x86_64` BUILD SUCCESSFUL, APK produced; the merged manifest's seven `@xml` references all resolve and none names `qandeel_`. The Android emulator boot smoke was skipped in CI and is **outstanding** |
| Mobile CI — iOS Release app, iOS boot smoke, fast contracts | pass | — |
| API CI — `verify-api` step 393 (live PostgREST) | fail at S6-06 CP1 P04 | **Inherited** (identical at `def46fec`, before the rename); undiagnosed, not classified environmental; conditional engineering exception for integration only; `QAN-BL-MATCH-07` (HIGH, release blocker) and `QAN-BL-CI-14` (proofs not reached) updated |
| iOS Targeted Gate (live call) | ITG-01 – ITG-09 **PASS** (the nine functional scenarios); ITG-T9 FAIL; UI touch UT-1 FAIL (Maestro timeout), UT-2 / UT-3 NOT TESTED | Conditional exceptions (PO, 2026-12-20): ITG-T9 presentation and UT-1; the in-call line after the door back and UT-1..3 stay **outstanding** UI obligations |
| iOS Replay gate | iPhone 17 ar and SE / 16e en pass; iPhone 17 en: C-SEEK-PLAYING NOT TESTED (Maestro delivered the touches too late), C-SEEK-HELD / C-SEEK-BEFORE-PLAY pass | Conditional exception (PO); C-SEEK-PLAYING on iPhone 17 en **outstanding** |
| S8B-07 native Replay export | Kotlin JUnit and macOS `swift test` pass; iOS simulator `xcodebuild test` 26 tests, 3 failures (1 unexpected): the VideoToolbox STALL | Recurrent simulator timing failure, present before the rename; conditional exception (PO) |
| iOS World gate | iPhone 17 ar and iPhone 17 en pass; SE / 16e en: P-PAN and P-LAND NOT TESTED (the Personal Analysis door did not open in time; the same door opened in the job's other scenarios), X-PAN-ZOOMED NOT TESTED | **Not a new defect**: X-PAN-ZOOMED NOT TESTED identically (same coordinates) on main `f312ceb6` and `87219b70`; door-timing NOT TESTED likewise recurs on main baselines. P-PAN / P-LAND / X-PAN-ZOOMED on SE / 16e stay **outstanding** |

External configuration: the Supabase redirect URL `andeel://**` is configured by the Product Owner; Apple Developer and
Firebase remain deferred; `QAN-BL-BRAND-01` stays open until the complete authorized cut-over is verified.

## 10. Open Product Owner decisions

1. `QAN-BL-BRAND-01` — issue brand-only consent / disclosure versions (re-asks every person) or keep the current texts.
2. `QAN-BL-BRAND-02` — authorise a small paid check of self-identification (text, voice message, call; Shared; Public)
   and of the spoken «أنديل», or waive it.
3. `QAN-BL-BRAND-04` — add `@andeel` beside `@qandeel` in the Public World (a database migration).
4. The register's future migrations (application ID / bundle ID, scheme, package names, environment variables, database
   names): recommended to stay as they are.
5. An Arabic home-screen name (today the app shows one name, ANDEEL, in both languages, as it showed QANDEEL).
6. The visual identity task `ANDEEL — VISUAL BRAND IDENTITY-01` (`QAN-BL-BRAND-03`).
