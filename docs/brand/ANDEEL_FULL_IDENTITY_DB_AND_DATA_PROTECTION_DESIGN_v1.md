# ANDEEL — FULL IDENTITY MIGRATION-01: database, data protection and cut-over design (v1)

**Status:** DESIGN DELIVERED / READY FOR PO REVIEW. Nothing here has been applied to the hosted development database.
This document implements the PO's Controlled Execution Addendum (§4 Database Protection) and its Additional
Requirements A–F (19 December 2026).
**Companion:** `ANDEEL_FULL_IDENTITY_MIGRATION_PLAN_v1.md` (rows M-15 to M-18 and M-24).
**Measured on:** a fresh local PostgreSQL 17 cluster, with the Supabase-compatible bootstrap plus migrations
0001–0269 applied in order. All 269 applied with no error. This cluster is separate from every other workstream's
cluster.

## 1. Catalogue census (fresh 0001–0269)

| Object kind | Named with the former identity |
|---|---|
| Schema | 1 (`qandeel_reply_intent_private`) |
| Tables (+ their row types) | 9 (+ 9) |
| Indexes | 21 |
| Sequences | 2 |
| Columns | 3 |
| Functions | 29 |
| Triggers | 4 |
| Constraints | 46 |
| Policies / views | 0 / 0 |

| Definition text that mentions the former identity | Count |
|---|---|
| Function bodies (names or values) | 341 |
| Function bodies with the role literal `'QANDEEL'` | 29 |
| CHECK constraints carrying a role value (`'QANDEEL'`, `'QANDEEL_OUTPUT'`, `'QANDEEL_ANALYSIS'`) | 55 |
| Column defaults | 6 |
| Index definitions | 21 |

**PR #436 (0270–0278) creates no object named with the former identity.** Its migrations reference existing objects
and role values. The generator of §2 is catalogue-driven, so it covers them on whatever base it runs.

## 2. The rename migration (provisionally 0279)

- **Numbering:** provisional. The number is the first free one after the Intelligence workstream's last migration
  *at the moment of integration*, which is read from the repository, never assumed.
- **Generator (`scripts/andeel-identity/db-generate.mjs`, next step):**
  1. Build a fresh database from every migration on the integration base.
  2. Read the catalogue.
  3. Emit one forward-only, single-transaction migration plus its exact inverse. The inverse is used only in the
     rehearsal and for rollback (§6).
- **Valid DDL per object type.** Every statement keeps the object's OID, owner, ACL, RLS flag and dependencies:

| Object | Statement | Kept automatically |
|---|---|---|
| Schema | `ALTER SCHEMA qandeel_… RENAME TO andeel_…` | grants, contents |
| Table | `ALTER TABLE … RENAME TO …` | data, grants, RLS enablement, policies (stored as parse trees), FKs, triggers |
| Column | `ALTER TABLE … RENAME COLUMN … TO …` | data; CHECKs, indexes and policies follow (parse trees) |
| Index / sequence / constraint | `ALTER INDEX … RENAME`, `ALTER SEQUENCE … RENAME`, `ALTER TABLE … RENAME CONSTRAINT …` | the definition, ownership, `OWNED BY` |
| Trigger | `ALTER TRIGGER … ON … RENAME TO …` | the function binding (by OID) |
| Function | `ALTER FUNCTION schema.name(argtypes) RENAME TO …` | OID, ACL, `SECURITY DEFINER`, `SET search_path`, owner |
| Function **body** | `CREATE OR REPLACE FUNCTION` with the text from `pg_get_functiondef`, the name map applied | same OID, so ACL, owner, `SECURITY DEFINER` and `proconfig` are unchanged. Required because PostgreSQL stores PL/pgSQL bodies as **text** and does not rewrite them on rename |

- **Role values (D-2), 17 tables:**
  - **8 operational tables** with no update guard (`activity_items`, `him_metric_snapshots`, `hypothesis_updates`,
    `shared_world_material_commit_commands`, `shared_world_materials`, and `voice_private.call_attention_{evaluations,events,settlements}`).
    The migration updates `'QANDEEL'` → `'ANDEEL'`, then swaps the CHECK constraint.
  - **9 update-guarded tables** (`confidence_evaluations`, `information_gaps`, `question_candidates`,
    `replay_source_manifest_items`, `public_compose_source_private.item_presentation`,
    `public_semantic_private.semantic_{interpretations,reviews}`, `voice_private.recording_{gaps,objects}`).
    **Recorded rows stay exactly as recorded.** The CHECK constraint accepts `'ANDEEL'` for new rows and keeps
    `'QANDEEL'` for the rows already recorded. Readers map both values to the one ANDEEL identity.
  - This split is a first, mechanical classification (a guard trigger on UPDATE). Each table's evidence status is
    confirmed by reading its owning record before generation, and the confirmed list is part of the PO review.
- **PostgREST:** the API calls database functions by name (`rpc/<name>`). The migration ends with
  `NOTIFY pgrst, 'reload schema'`, and the renamed API ships in the same window (§6).
- **Contract IDs `QANDEEL_*_Vn` (D-3):** never renamed, in data or in constraints.

## 3. Historical and current verification (Requirement C)

| Path | What it proves | How |
|---|---|---|
| **Historical** | Every applied migration still verifies against **its original schema and identifiers** | The commit before the cut-over is tagged `pre-andeel-identity`. A verification job checks out that tag's `database/` and runs migrations 0001…N(pre-rename) with the verifiers *as they were*. No historical file is edited |
| **Fresh install** | The whole series, including the rename, installs on an empty database and the current schema verifies | The existing API CI path: every migration, then the verifiers updated to the current names (they are current-schema code, since CI runs them after every migration) |
| **Rename equivalence** | 0279 is exactly the mapped rename and nothing else | `verify-migration-0279.mjs` compares the pre-image with the post-image catalogue. It checks: the same object count per kind; every renamed object's definition equal under the map; ACL, owner, `SECURITY DEFINER`, `proconfig`, RLS flags and policy expressions identical; data changed only in the 8 operational role-value columns; no former-identity object left except the allow-listed ones (contract IDs, recorded evidence rows) |
| **Existing database** | The PO's development data upgrades intact | §5 rehearsal |

Repository contract tests follow the same split. Assertions that read an **applied migration's text** keep the old
names, and are listed in `scripts/andeel-identity/historical-pins.mjs`. Assertions about **current code** follow the
rename.

## 4. Development data inventory (Requirement B)

| Asset | Where | Protected by |
|---|---|---|
| Relational data (every schema, including `auth`) | Hosted Supabase Postgres | `pg_dump --format=custom` of the whole database, plus per-table row counts and content hashes (a manifest) |
| Authentication configuration | Supabase project settings: providers, redirect allow-list (`qandeel://`), site URL, email templates | A written snapshot (the PO's dashboard export, or the Management API if the PO provides a token); no secrets in the repository |
| Media objects: voice recordings and their objects, introduction photos, Replay assets and exports | The S3-compatible store named by `QANDEEL_MEDIA_S3_ENDPOINT` / `QANDEEL_MEDIA_S3_BUCKET`. Object keys carry no former-identity prefix | An object sync to local encrypted storage, plus a manifest of key, size and SHA-256, cross-checked against the keys the database references (no missing object, orphans listed) |
| Media metadata | Database rows (for example `voice_private.recording_objects`, `voice_private.public_media_objects`) | Covered by the dump; cross-checked by the manifest |
| Replay scratch | Worker temp directory (`…-replay-scratch`) | Transient; not backed up |
| GCP `qandeel-replay` | One spike bucket (`qandeel-replay-r7d-spike-20261122`), one artifact repository (`r7d-spike`), service accounts. Billing is enabled | Not product data. Kept unchanged; no cost added |

**Restoration proof before any hosted mutation:**
1. Restore the dump into a scratch local PostgreSQL 17, and the objects into a local S3-compatible store (MinIO;
   free and local).
2. Recompute the manifests. Every row count, table hash and object SHA-256 must match.
3. Apply the rename to the restored copy.
4. Recompute. Only the mapped renames and the operational role values may differ.
5. Run the verifiers and the API against the restored copy.

## 5. Existing-database rehearsal (evidence presented before asking to apply to hosted)

1. **Backup** (read-only on hosted): the dump, the object sync and the manifests (§4). This needs the PO's database
   connection string and storage credentials, used locally and never written to the repository.
2. **Restore** into local PostgreSQL 17 + MinIO, and prove manifest equality.
3. **Apply** the generated rename to the restored copy. Verify: catalogue equivalence (§3), RLS refusal of another
   person, grants, every renamed function callable by its role, and the API test suite against it.
4. **Inverse:** apply the generated inverse to a second restored copy, and prove it returns to the pre-image
   manifest. This is the rollback rehearsal.
5. **Report:** the evidence goes to the PO, with a request for authorisation to apply to the hosted project in a
   window (§6).

## 6. Coordinated cut-over window and rollback (code and database together)

1. Announce the window, and stop the API and workers (no writes).
2. Take a final dump and object manifest (the rollback point).
3. Apply the rename migration, in a single transaction: any error rolls it back entirely. Then reload the PostgREST
   schema.
4. Deploy the renamed API. Point the app builds at the new identifiers (§7).
5. Smoke test: sign-in with the PO's account; Personal, Shared and Public conversation; a voice note; a live call; a
   Replay play and export; push registration.
6. **Rollback:**
   - Within the window: the previous API release plus the generated inverse migration (rehearsed in §5.4).
   - Last resort: restore the final dump. There are no writes since the freeze, so nothing is lost.

## 7. Application identity and local data (Requirement A)

The new Android application ID and iOS bundle identifier (`com.andeel.mobile`) are a **separate application with
its own storage sandbox**. The ANDEEL app cannot read the former app's private storage or keychain. A first-launch key
migration is therefore not claimed for this step. (Within one app ID, key renames in a later version can still
migrate in place.)

| Local-only data in the former app | Transferable? | Before switching apps |
|---|---|---|
| Unsent voice drafts (`Paths.document/qandeel-voice-drafts`, SQLite + `.m4a`) | **No** | Send or discard the drafts in the former app |
| Signed-in session (Supabase auth storage) | No: the user signs in again | The server-side account is unchanged |
| Appearance preference, push education / installation flags, live-call local state | No: they reset to their defaults | None needed |
| Replay export temp files | No (transient) | None needed |
| Conversations, knowledge, memories, calls, Replay experiences | **Yes: server-side** | Proven after sign-in with the PO's existing account |

**Verification under the new identifiers:**
- a fresh installation;
- sign-in with the PO's existing account;
- recovery of conversations, knowledge, memories, calls and Replay experiences;
- push registration (FCM / APNs) and permissions;
- signing and entitlements (VoIP background mode, push).

**The former app is not uninstalled and its data is not deleted** without explicit PO authorisation.

## 8. Consent and provider-disclosure inventory (Requirement D, D-1)

| Catalogue | Versions (current in **bold**) | Carries the former name | Installed by | New brand-only version |
|---|---|---|---|---|
| `voice_private` consent texts | V1…V4, **`VOICE_RECORDING_V5`** (0261) | yes (53 times in the V5 rows) | migrations | `VOICE_RECORDING_V6` |
| `introductions_preparation_private` (0154) | **`MATCHING_ONBOARDING_ASSISTANCE_V1`** | yes | migration 0154 | `MATCHING_ONBOARDING_ASSISTANCE_V2` |
| `matching_enrollment_private.consent_texts` (0165) | **`MATCHING_PARTICIPATION_V1`**, **`MATCHING_CONTEXT_GRANT_V1`**, **`PRE_MATCH_DISCLOSURE_AUTHORITY_V1`** | yes (6 times) | operator installer `database/install-matching-consent-texts.mjs` | `…_V2` of each |
| `cognition_private.consent_texts` (0235 / 0257) | **`COGNITIVE_ANALYSIS_V1`** (text bytes in `docs/e2e/intel-semantic-review-01/consent/`) | yes (4 times in Arabic, 4 in English) | operator installer `database/install-cognitive-consent-text.mjs` (DEC-18: bound to its provider set) | `COGNITIVE_ANALYSIS_V2`, with the same provider set |
| `disclosure_private.approved_texts` (0265 / 0269) | **`PROVIDER_DISCLOSURE_REPLY_V1`**, **`…_SHARED_WORLD_V1`**, **`…_PUBLIC_WORLD_V1`** | yes (14 times) | migration 0269; **enforcement OFF** | `…_V2` of each; enforcement **stays OFF** |

Rules for the new versions:
- Each new version is the current text with the brand rule applied and **no other character changed**.
- Each carries the same provider set and purpose.
- Each is installed the same way its predecessor was. A text installed by an operator installer is installed by
  that installer only where its predecessor is installed, so a catalogue that is empty on an environment stays
  empty: **rebranding activates nothing**.
- Renewed consent follows each catalogue's existing rule, where a new current version re-asks.
- Historical versions, SHA-256 digests, grants and events are never edited.

The UI rows around the consent surfaces (for example the Understanding states) were already rebranded on #437. The
consent and disclosure texts themselves are unchanged there.

## 9. Open items for the PO before the hosted step

1. **Evidence tables:** confirm the 8 / 9 split of role-value tables (§2), after the per-table record check.
2. **Credentials for the read-only backup:** the hosted database connection string and the media-store credentials,
   given to the local backup script at run time only.
3. **Window:** the cut-over window (§6), after the rehearsal evidence (§5) is reviewed.
