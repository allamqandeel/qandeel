# ANDEEL — Technical Identifier Decision Register v1

**Task:** `ANDEEL — OFFICIAL BRAND IDENTITY MIGRATION-01` — **DELIVERED / READY FOR PO REVIEW**
**Decision basis:** the Product Owner's brand decision of 19 December 2026, §7: inventory and assess technical identifiers,
**do not rename them automatically**, preserve them where renaming risks compatibility, migration, security, data
integrity or deployment, and execute no destructive or externally consequential change without explicit authorization.
**Record:** [ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md](ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md)

Nothing in this register was changed by this task. Each row states what exists, what a rename would cost, and a
recommendation. The default for every row is **PRESERVE**. A future migration of any row is a separate,
Product-Owner-authorized task.

| # | Identifier | Where | Visible to users? | Risk of renaming | Recommendation |
| --- | --- | --- | --- | --- | --- |
| T-1 | Android application ID `com.qandeel.mobile` | `apps/mobile/app.json` `android.package` | Store listing URL, system app info | A new ID is a **new app**: no update path for installed copies, push tokens (FCM), local secure storage and Google services configuration are lost; Play listing is tied to it | **PRESERVE** permanently (industry practice: IDs are never shown as the brand) |
| T-2 | iOS bundle identifier `com.qandeel.mobile` | `app.json` `ios.bundleIdentifier` | No (Settings shows the display name) | A new bundle ID is a **new app**: APNs topic, keychain access group, App Store record, provisioning and the CallKit / VoIP entitlements change | **PRESERVE** permanently |
| T-3 | Expo `slug` `qandeel` and URL `scheme` `qandeel://` | `app.json` | Only inside links | Existing links, push payload deep links and proof routes (`qandeel://world/…`, `qandeel://shared/…`) break; EAS project binding | **PRESERVE**; optionally ADD an `andeel://` scheme later (additive, PO decision) |
| T-4 | Local Expo modules `qandeel-voice-call`, `qandeel-replay-export`, `qandeel-backup-exclusion`, `qandeel-app-appearance`; pods / Kotlin packages `expo.modules.qandeel…` | `apps/mobile/modules/**` | No | Native rebuild of every module, iOS / Android gate re-proof (BG-10), CI paths | **PRESERVE** |
| T-5 | Config plugins `with-qandeel-*`, native color names `qandeel_world` / `QandeelWorld`, generated-block markers `@qandeel-w2-02` | `apps/mobile/plugins/**` | No | Prebuild output and launch-identity proofs change | **PRESERVE** |
| T-6 | npm workspace / package names `@qandeel/api`, `@qandeel/runtime`, `@qandeel/mobile` … | `package.json` files, `package-lock.json`, imports | No | Every import, lockfile, CI cache key; collides with active branches | **PRESERVE** |
| T-7 | Environment variables `QANDEEL_*` (API base URL, Supabase URL / key, Replay media URL, Google services file, CI secrets) | `app.config.js`, API config, `.github/workflows/**`, `infra/**` | No | Secret stores and CI / deployment configuration must change in lock-step; a miss fails closed (missing config) | **PRESERVE**; rename only together with an infrastructure migration |
| T-8 | HTTP header `X-Qandeel-Time-Zone` | `device-time-zone.ts`, `live-call-client.ts`, API | No | Old app versions in the field keep sending the old header; needs dual-read on the server | **PRESERVE** (or dual-accept first if ever renamed) |
| T-9 | Database schemas, tables, functions, columns, enum / CHECK values containing `qandeel` / `QANDEEL` (for example `public_qandeel_responses`, `qandeel_invocations`, `producer = 'QANDEEL'`, `context_kind = 'QANDEEL'`, `QANDEEL_OUTPUT`, `QANDEEL_ANALYSIS`, Activity category / lock subject `QANDEEL`) | `database/migrations/**` (applied, immutable) | No | Data migration of live rows, RLS / grants, every verifier, every RPC and the API types; high integrity risk | **PRESERVE** permanently |
| T-10 | Applied migration files and their names | `database/migrations/*qandeel*` | No | Applied migrations are immutable by rule | **PRESERVE** (never rename) |
| T-11 | API routes and wire contracts (`retryQandeel`, Public QANDEEL response endpoints, `includeQandeel`, Activity `QANDEEL` category on the wire) | `apps/api/src/**`, `packages/runtime` | No | Breaks installed app versions | **PRESERVE** |
| T-12 | Storage namespaces / object keys / MediaStore folder for earlier exports (`Movies/QANDEEL`) | native modules, storage | Folder name in the gallery | Moving existing user files is invasive | **PRESERVE** existing; new exports already go to `Movies/ANDEEL` (this task) |
| T-13 | Authentication identifiers (Supabase project, auth audience, login-ID / public-ID digests, sealing key names) | API, infra | No | Sign-in and token verification | **PRESERVE** |
| T-14 | Public World invocation handle `@qandeel` (database rule `0147`) | `database/migrations/0147*`, API | **Yes** (typed by users) | Needs a database migration; must coexist with the Intelligence workstream's migration numbering | **ADD `@andeel` beside `@qandeel`** in a coordinated migration (`QAN-BL-BRAND-04`); never remove `@qandeel` |
| T-15 | Model-facing role / speaker / tag tokens `QANDEEL`, `[QANDEEL]`, `<qandeel_capabilities>`, constant names `QANDEEL_*`, types `Qandeel*` | `apps/api/src/**` | No (never shown) | Prompt caches and qualified intelligence behaviour (ISR-01 G2); conflicts with active Intelligence work | **PRESERVE**; the identity guidance tells the model these labels mean itself. Revisit only inside an Intelligence task |
| T-16 | Repository name, GitHub organisation, worktree / branch names, CI workflow names, task and backlog identifiers (`QAN-BL-*`), file names `QANDEEL_*.md` | GitHub, `docs/**` | No | External links, PR history, tests that parse paths and IDs | **PRESERVE**; renaming the GitHub repository is an external action for the Product Owner alone |
| T-17 | External services and distribution metadata (Play Console / App Store Connect app names and listings, Supabase / Google Cloud project names, Firebase project, Speechmatics / Google / OpenAI / DeepSeek account labels, domains) | outside the repository | Store listing: **yes** | External, account-level actions | **PO action outside the repository**: rename store listing names with the next store submission; cloud project names may stay |

## Rows that may require a future migration

Only T-3 (an *additional* scheme), T-14 (an *additional* handle) and T-17 (store listing names) have user-facing value;
each is additive or external and is listed for the Product Owner. Every other row is recommended to stay as it is.
