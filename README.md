# ANDEEL — أنديل

> Formerly QANDEEL — قنديل. The Product Owner renamed the project, product, application and AI personality on
> 2026-12-19 ([record](docs/brand/ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md)). The technical identity followed (FULL IDENTITY MIGRATION-01): app ID `com.andeel.mobile`, scheme `andeel://`,
> `@andeel/*` packages, `ANDEEL_*` environment variables and headers, native modules, symbols and paths. What still
> reads `QANDEEL` / `qandeel` is kept on purpose: historical records and file names, applied migrations, contract IDs,
> persisted identity seeds and stored database values ([register](docs/brand/ANDEEL_TECHNICAL_IDENTIFIER_DECISION_REGISTER_v1.md)).

This repository is the canonical codebase for the product. Engineering implements the frozen contracts and does not invent missing product logic.

## Start here

1. [`QANDEEL_CURRENT_STATE.md`](QANDEEL_CURRENT_STATE.md) — what is true now, per domain.
2. [`QANDEEL_PROJECT_MAP.md`](QANDEEL_PROJECT_MAP.md) — structure, core rules, authority precedence, and the
   historical documents that must not be read as current.
3. [`QANDEEL_PRODUCT_ROADMAP.md`](QANDEEL_PRODUCT_ROADMAP.md) — the one approved plan to launch;
   it opens no implementation task by itself.
4. [`docs/qandeel-canonical-backlog-v1.md`](docs/qandeel-canonical-backlog-v1.md) — open obligations,
   defects and risks.
5. [`docs/future-improvements/`](docs/future-improvements/) — approved improvements for after launch.

Coding agents also follow [`AGENTS.md`](AGENTS.md). Current State and Project Map are locators. The Product
Roadmap records Product Owner sequencing but creates no Product/runtime semantics and does not authorize coding.

## Current status

The repository holds two different kinds of material. Keep them apart.

- **Merged implementation.** This covers the NestJS conversation and intelligence runtime, the mobile app with the
  Living Analysis Map, voice and calls, Replay, and the Shared, Public and Introductions Worlds. Several of these are
  closed and frozen, and each one's lifecycle is stated by its own record.
- **Frozen Product / design authority that production code does not yet implement.** See the archived records
  and the Project Map.

Neither is the finished Product. For each domain's lifecycle, what is implemented as opposed to only
decided, and the open register, see [`QANDEEL_CURRENT_STATE.md`](QANDEEL_CURRENT_STATE.md). The forward order is
now recorded in [`QANDEEL_PRODUCT_ROADMAP.md`](QANDEEL_PRODUCT_ROADMAP.md); each concrete task still requires its
own Task Contract.

Provider rule (frozen): model providers sit behind the Model Router, and realtime voice providers sit behind a Voice
Adapter. Voice and calls are built and merged; their gates are closed until they are qualified for real use.

## Working rule

Build, test, benchmark, observe, and change contracts only when evidence requires it.

## Local development

Install Node.js 22.13 or newer (including npm 10 or newer) and Git through your normal machine setup.
GitHub CLI is optional for local implementation and verification; it is needed only
when publishing a pull request. Repository scripts never install or modify global
software.

From a fresh checkout, use the committed root lockfile:

```sh
npm run preflight
npm ci
```

This repository uses npm only. Do not use pnpm, fallback package runners, or
package-manager download shims. The ordinary secret-free verification flow is:

```sh
npm run test:database
npm run test:toolchain
npm run test:api
npm run build:api
```

Real integration checks are separate and require the ignored root `.env`:

```sh
npm run verify:integrations:diagnose
npm run verify:database:integration
npm run verify:auth:smoke
```

Copy `.env.example` to `.env` and populate only the variables needed locally. `.env`
remains ignored; preflight and diagnostics report names/status only and never values.
The database integration check needs `DATABASE_URL`. The Auth/RLS smoke check needs
all five database and Supabase test variables documented in `database/README.md`.

If dependencies become corrupt, close running Node processes, remove only the local
root `node_modules` directory manually, and rerun `npm ci`. Dependency deletion or
renaming is deliberately not part of normal repository scripts.

## Mobile client

`apps/mobile` is the React Native (New Architecture) + Expo (Continuous Native
Generation) + TypeScript workspace for iOS and Android. It is installed and locked by
this root lockfile only; never create a nested lockfile there. Its secret-free gates:

```sh
npm run test:mobile-foundation-contract
npm run typecheck:mobile
npm run lint:mobile
npm run test:mobile
npm run deps:check:mobile
npm run doctor:mobile
npm run prebuild:mobile
```

Native builds and the device boot smoke run in `.github/workflows/mobile-ci.yml`
(Android emulator and iOS simulator). Generated `apps/mobile/ios` and
`apps/mobile/android` directories are never committed. See `apps/mobile/README.md` for
the toolchain pins and the intentional TypeScript exception.
