# Database

Plain PostgreSQL migrations live in `migrations/` and are applied in filename order.
The first migration defines only the authenticated conversation core required by
Qandeel's controlled text vertical slice:

- `users` maps an application user to the authentication provider's stable subject.
- `conversation_sessions` owns the user-scoped session lifecycle and channel.
- `conversation_turns` records the Orchestrator-owned lifecycle, content, and optional
  Fast/Deep processing path without model-provider fields.

UUID values are supplied by the application or authentication boundary. All server
timestamps use PostgreSQL `timestamptz`. Restrictive foreign-key deletion is
intentional: retention and safety-aware deletion must be handled explicitly rather
than silently cascading private conversation data.

Turn isolation is enforced both by a direct user foreign key and by the composite
`(session_id, user_id)` relationship to its session. A nullable idempotency key is
unique within that same session and user scope. Indexes support user session lookup
and deterministic chronological turn reads.

Migration 0002 maps new Supabase Auth identities to Qandeel users and establishes
the first RLS baseline. The Auth trigger creates `public.users.id = auth.users.id`
and preserves `auth_subject` as the textual form of that UUID. It copies no email
or profile metadata.

Authenticated users can read their own user row and can select, insert, and update
only their own sessions and turns. Ownership changes are rejected. No application
table privileges are granted to `anon`, and end-user deletion is deliberately not
part of this slice.

Migration 0004 adds the separate durable `memories` table. Rows are strictly owned
by `auth.uid()`, constrained to the frozen v1 types, sources, and lifecycle statuses,
and protected by RLS. Corrections use the atomic `supersede_memory` function to keep
the predecessor and create a versioned successor. V1 deletion uses the `DELETED`
state; authenticated users receive no physical `DELETE` privilege. See
`docs/memory-runtime-persistence.md` for the complete boundary.

## Focused database verification (QAN-INF-05)

Start here when a verifier is failing. Full API CI runs about a hundred and forty steps and
reaches the database verifiers at the end of them, so using it to find a defect in one verifier
costs roughly twenty minutes per finding. The focused gate is the same PostgreSQL 17, the same
Supabase-compatible bootstrap, the same migrations from zero and the same verifier command, with
the unrelated steps removed.

**In GitHub:** run the **Focused Database Verification** workflow from the Actions tab with a
`target_ref` (any branch, tag or SHA) and a `verifier` selector. The workflow runs from the default
branch and checks the target out separately, so a feature branch needs no infrastructure of its own.
The artifact — environment, migration log, per-verifier output and a scenario table — is uploaded on
failure as well as on success.

**Locally**, once a PostgreSQL is available:

```sh
npm run verify:db:focused -- i06a-all
```

**Selectors:** `i06b-0102`, `i06b-0103`, `i06b-all`, `i06a-0100`, `i06a-0101`, `i06a-all`, `i05c-all`,
or the generic `migration-NNNN`,
which reaches any `database/verify-migration-NNNN.mjs` with no mapping entry. Named groups live in
`database/focused-verifiers.json`.

**Before a push**, the defect classes that used to be found by CI are found by:

```sh
npm run verify:db:hazards
```

which also runs inside `npm run test:database`. It refuses seven shapes that make a verifier wrong
while it looks right — a `now()` that cannot change a value inside its own transaction, a refusal
swallowed into an aborted transaction, a `timestamptz` truncated by a JavaScript `Date`, a literal
fixture count the verifier has outgrown, a mutation anchored on migration text that
`pg_get_functiondef` regenerates, a weakening probe that never proves it weakened anything, and a
savepoint helper that does not say it needs an open transaction.

`database/verifier-scenarios.mjs` is the companion result contract: independent scenarios run
isolated, each reports its own outcome, and the run fails once with all of them named — so eight
latent probe defects cost one CI round rather than eight.

Full detail, including the fresh-database rule and the two-green-focused-runs rule for
database-heavy tasks, is in `docs/local-focused-database-verification-v1.md`.

## Real PostgreSQL verification

Migrations 0001 and 0002 can be intentionally applied and verified against a supplied
PostgreSQL database. Put the connection string in the ignored local `.env` file as
`DATABASE_URL`; never paste it into a command, log, screenshot, or committed file.
For Supabase, use the direct connection when supported or the Session Pooler, with
the SSL behavior specified by the Supabase connection string. Do not use transaction
pool mode for this migration check.

From the repository root, run:

```sh
npm run verify:database:integration
npm run verify:memory:integration
```

Apply migration 0001 first on a clean database. The current verifier applies migration
0002 only when none of its expected objects exists and refuses partial state. It then
checks the safe Auth trigger/function definition, proves Auth provisioning with a
rolled-back `auth.users` insert, checks RLS and policy catalogs, and exercises owner,
cross-user, ownership-transfer, and anon behavior. All temporary rows are rolled back.

The memory verifier applies migration 0004 only from an absent state, then verifies
constraints, atomic supersession, expiration filtering, lifecycle deletion, and
cross-user isolation with rolled-back fixtures.

Migration 0009 adds the empty canonical HIM definition registry and append-only,
exact-context metric snapshots. Its verifier proves explicit missingness versus
numeric zero, unresolved metric confidence, definition identity/version integrity,
server-derived ownership/history, bounded same-user provenance, and RLS isolation:

```sh
npm run verify:him:integration
```

This command is an explicit integration gate and is not run by ordinary CI because
CI does not receive a development database secret. The secret-free structural test
remains available through `npm run test:database`.

Migration 0064 adds the committed Conversational Unit substrate:
`conversation_unit_commit_batches` and `conversation_units`, both owner-held,
RLS-enabled, append-only through an immutability trigger, and unreachable by
every application role. The single write path,
`commit_conversation_units_v1`, is `SECURITY DEFINER` and is granted to **no**
role, so merging T-03A1 alone cannot create a committed CU in production; T-03A2
owns the one migration that attaches SP allocation and grants EXECUTE. Canonical
source values (`user_id`, `session_id`, `source_role`, `speaker_state`,
`source_modality`, `source_content_sha256`, `committed_text`) are derived from
the locked source turn, never supplied by the caller. Spans are Unicode
code points, half-open, over `conversation_turns.content` exactly as stored, and
the source digest is `sha256(convert_to(content,'UTF8'))`. See
`docs/committed-conversational-unit-substrate-v1.md` for the complete contract.
Its verifier proves live semantics, including the forward-only source frontier
and the existing-batch replay split:

```sh
npm run verify:committed-conversational-unit-substrate:integration
```

Migration 0065 performs the one activation act T-03A1 reserved. It adds
`session_semantic_clocks` — exactly one server-owned row per Session, holding the
Session Position head (`current_sp`, `NULL` until the first committed CU, never
`0`) and an internal same-SP sequence — and a `NOT NULL session_position` on
`conversation_units` with `UNIQUE(session_id, session_position)`, so the Session
Position is born atomically with the CU and is immutable through the existing
append-only trigger. `LH` is derived from `current_sp`; there is no second
mutable head column and no sealed flag, because `SP(n)` is sealed exactly when
`n < current_sp`. Every semantic write takes the Session clock lock **before**
the source-turn lock (AF66-01). Committed-CU advancement is delivered through the
dedicated append-only `conversation_unit_commit_events`, keyed on the batch so
several valid batches per source turn stay representable;
`runtime_event_outbox` is untouched and never reused. Only then is
`commit_conversation_units_v1` granted to `service_role` — and to no other role —
together with the atomic USER → ASSISTANT coordinator
`commit_finalized_exchange_conversation_units_v1` and the service-role batch
snapshot read. The two owner-scoped temporal reads
(`get_session_temporal_state_v1`, `get_conversational_units_committed_events_v1`)
derive the owner from `auth.uid()` and are the delivery/catch-up transport for
LH, never a Timeline API. The internal same-SP sequencing seam
`reserve_session_same_sp_event_v1` is executable by no application role. See
`docs/session-semantic-clock-sp-lh-delivery-v1.md` for the complete contract. Its
verifier proves allocation, sealing, replay, the atomic exchange, the delivery
surface, the ACL matrix and the activation guard against live semantics:

```sh
npm run verify:session-semantic-clock-sp-lh-delivery:integration
```

## Real Supabase Auth smoke test

The explicit Auth smoke command signs a dedicated test user in through Supabase Auth
and exercises the application tables through Supabase's authenticated PostgREST path.
It is a local integration gate and is not part of ordinary secret-free CI.

The `qandeel-dev` project must have the Supabase Data API enabled and the intended
`public` schema exposed. Diagnose configuration and service availability without
displaying local values or response bodies before running the destructive smoke
fixture lifecycle:

```sh
npm run verify:integrations:diagnose
```

The diagnostic reports configuration missing, PostgreSQL unavailable, Supabase Auth
unavailable, and Supabase Data API unavailable as distinct safe statuses. It does not
replace either real verifier.

Create the dedicated email/password user manually in the Supabase Dashboard. Add the
following values only to the ignored root `.env` file:

```dotenv
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_TEST_EMAIL=
SUPABASE_TEST_PASSWORD=
```

Use the project's public publishable key (or its supported legacy anon key), never a
service-role key. `DATABASE_URL` is also required solely to create and remove a
temporary cross-user fixture; every isolation assertion is made through the signed-in
client-facing request path.

Run from the repository root:

```sh
npm run verify:auth:smoke
```

The runner signs in, verifies the stable Auth UUID and canonical `public.users`
mapping, exercises permitted own-session and own-turn operations, proves a committed
cross-user fixture is hidden and cannot be mutated, signs out, and removes all smoke
rows. Its output intentionally contains no email, UUID, key, password, JWT, refresh
token, response body, or connection detail.

Fixture teardown runs as the `DATABASE_URL` fixture owner in replica mode (the same
controlled pattern the historical verifiers' fixture cleanup uses) and removes, in
order, the smoke turns, the T-03C coverage decisions and baselines of the two smoke
Sessions (migration 0072 attaches them behind `ON DELETE RESTRICT`), the Session
Semantic Clock rows, the Sessions and the cross-user user, then asserts zero residue.
No production guard is weakened and no role gains `DELETE`. The 0072 verifier
(`npm run verify:historical-projection:integration`) replays these exact teardown
statements from this file's source against real PostgreSQL, so the smoke's teardown
compatibility is proven in CI even when the live Supabase smoke cannot run.

## Connected Worlds Shared persistence foundation (migration 0075, I-02A)

Migration 0075 is the first Connected Worlds v2 persistence slice. It is additive
beside the frozen Personal conversation tables (nothing in `users`,
`conversation_sessions` or `conversation_turns` changes, and there is no generic
`worlds` table) and creates exactly two Shared-specific tables:

- `shared_worlds` — one row per born Shared World: `id`, `lifecycle`
  (`ACTIVE` | `READ_ONLY_CLOSED`), `phase` (`STANDARD` | `INTRODUCTION`),
  `birth_basis` (`ACCEPTED_INVITATION` | `MUTUAL_MATCH`), `born_at` (database
  clock) and `closed_at`. Checks encode only frozen truths: `ACTIVE` ⇔ `closed_at`
  null, a direct-invitation World is always `STANDARD`, and a World cannot close
  before its birth. The vocabulary is in exact parity with the merged I-01A kernel.
  There is deliberately no owner / admin / inviter column: identity is not
  participant ownership.
- `shared_world_membership_episodes` — historical, episodic membership (`id`,
  `world_id`, `user_id`, `joined_at`, `ended_at`) with `ON DELETE RESTRICT` foreign
  keys to `shared_worlds` and `users`, `ended_at >= joined_at`, and a partial unique
  index allowing at most one open episode per `(world_id, user_id)` so leave and a
  later rejoin are two rows.

Posture: both tables are RLS-enabled with **zero** policies, and `PUBLIC`, `anon`,
`authenticated` and `service_role` hold no `SELECT`, `INSERT`, `UPDATE` or `DELETE`.
No function, trigger or RPC writes or reads them, so no application caller can create
a Shared World or a membership episode, and no Shared runtime, read or write path is
activated by this migration. Membership storage is not historical-access entitlement;
authorized birth, lifecycle, membership and read boundaries arrive only with later
authority / Shared runtime contracts. The migration ends with self-assertions that
refuse to deploy a reachable, policy-bearing or owner-column-bearing substrate.

The secret-free structural contract runs under `npm run test:database`. The real
PostgreSQL verifier proves the catalog, ACL matrix, policy absence, every check and
FK rejection, open-episode uniqueness and the rejoin shape with rolled-back fixtures:

```sh
npm run verify:connected-worlds-shared-persistence:integration
```

## Shared Standing Context Grant persistence foundation (migration 0076, I-02B)

Migration 0076 persists the one Product-approved private-context exception: a
participant may explicitly allow QANDEEL to use that participant's private
`MY_WORLD` context for reasoning inside one exact Shared World (CW2-02 §16-§19,
CW2-03 §39-§40). It is additive on top of 0075 (nothing in `shared_worlds`,
`shared_world_membership_episodes` or any Personal table changes; they are only
foreign-key parents) and creates exactly two tables:

- `shared_world_standing_context_grants` — one row per Standing Context Grant:
  `id`, `world_id` (non-null `ON DELETE RESTRICT` FK to `shared_worlds`),
  `grantor_user_id` (non-null `ON DELETE RESTRICT` FK to `users`), `status`
  (`ACTIVE` | `REVOKED`), `granted_at` (database clock) and `revoked_at`. Checks:
  `ACTIVE` ⇔ `revoked_at` null, `REVOKED` ⇔ `revoked_at` set, and `revoked_at >=
  granted_at`. A partial unique index allows at most one `ACTIVE` grant per
  `(world_id, grantor_user_id)`; revoked rows stay as history and a later
  reconfirmation / expanded-audience grant is a new row. The grant's meaning is
  fixed by table identity — source = the grantor's `MY_WORLD`, target = the exact
  `world_id`, purpose = `SHARED_REASONING`, effect = reasoning eligibility only —
  so there is deliberately no generic `scope`, `purpose`, `action`, `source`,
  `permissions` or JSON column, and no TTL column (TTL is not frozen).
- `shared_world_standing_context_grant_audience` — the explicit human audience
  ceiling of one grant: `(grant_id, audience_user_id)` primary key with `ON DELETE
  RESTRICT` FKs to the grant and to `users`. Shared membership expansion never
  expands a grant: the ceiling is explicit rows, nothing reads current membership,
  and no trigger or function auto-populates a new member. Whether an output
  audience lies inside the ceiling is I-03's effective-authority decision.

What this is not: reasoning authority is not disclosure authority
(`REASON_FROM_PRIVATE_CONTEXT` ≠ `DISCLOSE_PRIVATE_FACT`), so no column or literal
implies source copying, quoting, publication, sharing, export or provenance
disclosure. It is not Matching Context Admission (its own later capability
persistence) and not Public private Context Admission (structurally unsupported in
v1): the only possible target is an existing `shared_worlds` row. Grantor and
audience are `users` rows only; QANDEEL is never a grantor, audience member, owner
or consent principal. The CW2-02 §10 `CONSENT_EVENT_LOG` is deliberately deferred:
this slice stores only the bounded standing-grant record and its ceiling, and the
later authoritative grant / revoke command must create immutable consent events,
maintain current grant state transactionally and preserve revocation history.

Posture: both tables are RLS-enabled with **zero** policies, and `PUBLIC`, `anon`,
`authenticated` and `service_role` hold no `SELECT`, `INSERT`, `UPDATE` or `DELETE`.
No function, trigger, RPC, API path or Supabase client path reads or writes them,
so no application caller can read, create, revoke or widen a grant, and no
effective-authority evaluator or model-context builder exists yet: the tables store
grant truth before runtime authority. The migration ends with self-assertions that
refuse to deploy a reachable, policy-bearing, trigger-bearing or generic-column
substrate.

The secret-free structural contract runs under `npm run test:database`. The real
PostgreSQL verifier proves the catalog, ACL matrix, policy absence, every check and
FK rejection, one-ACTIVE-grant uniqueness, the revoke-then-reconfirm shape and the
audience ceiling with rolled-back fixtures:

```sh
npm run verify:shared-world-standing-context-grants:integration
```
## Shared Standing Context Grant resolution boundary (migration 0077, I-03B)

Migration 0077 opens the **one** server-only read path from the sealed I-02B
Standing Context Grant tables into the frozen I-03A resolution type. It creates a
single function, `resolve_shared_world_standing_context_grant_v1(p_world_id uuid,
p_grantor_user_id uuid)`, that returns `(grant_id, world_id, grantor_user_id,
status, audience_user_id)` — one row per explicit audience-ceiling human, an ACTIVE
grant with an empty ceiling being one row with a `NULL` audience (distinguishable
from "no grant"). No table, view, type, trigger, policy or extension is added and
migrations 0001–0076 are untouched.

Semantics: **ACTIVE-only current resolution** — exact World + exact grantor +
`status = 'ACTIVE'`, LEFT JOINed only to that grant's explicit audience rows.
Historical `REVOKED` rows remain history and are never chosen as "the latest
grant". Membership episodes are never read, so the ceiling is never derived from
current membership. Before a zero-row answer the function positively verifies that
the Shared World and the human exist; a noncanonical World or human raises a bounded
error (`P0002`, `NULL` input `22023`) which the API resolver maps to `UNRESOLVED`,
never to `NOT_FOUND`.

Posture: `SECURITY DEFINER`, `STABLE`, `search_path = ''`, fully qualified names,
owned by postgres. EXECUTE is revoked from `PUBLIC`, `anon` and `authenticated` and
granted to `service_role` only; no `auth.uid()` or JWT is consulted. **No direct
table privilege was opened**: after 0077, `anon`, `authenticated` and `service_role`
still hold no `SELECT`, `INSERT`, `UPDATE` or `DELETE` on either Standing Context
Grant table, and both tables keep RLS on with zero policies. The migration ends with
self-assertions that refuse a client-callable, mutable, unpinned or table-privileged
deploy. There is no client access, no grant / revoke / extend mutation and no
consent-event write: those remain a later atomic authority-command slice.

The API side is `apps/api/src/connected-worlds/authority-resolution/
standing-context-grant-resolver.service.ts`, which calls exactly this RPC over the
server-only service-role transport and maps the untrusted payload into the frozen
`StandingContextGrantResolution` (`FOUND` | `NOT_FOUND` | `UNRESOLVED`) with a
deterministic versioned SHA-256 `authoritySnapshotRef`. **I-03A remains the
decision law**: the resolver establishes current authority state; whether that state
is sufficient for a request and audience is decided only by
`evaluateStandingContextAuthority`.

The 0076 verifier's former global "no public function may touch the grant tables"
assertion was a mutable ceiling on every future function rather than a property of
migration 0076; it was removed (forward-safety correction, I-03B). Every 0076 schema,
constraint, RLS, policy-absence, direct-table-ACL, uniqueness, history and restrictive-FK
proof is unchanged, and the 0076 static contract still proves that migration 0076
itself created no function, trigger, policy or application access path.

The secret-free structural contract runs under `npm run test:database`. The real
PostgreSQL verifier proves the function catalog, the execute ACL, the still-sealed
direct table ACL, the canonical existence errors, ACTIVE-only resolution, the empty
ceiling row and revoked-history exclusion with rolled-back fixtures:

```sh
npm run verify:shared-standing-context-grant-resolution:integration
```

## Standing Context consent commands and immutable consent history (migration 0078, I-03C)

Migration 0078 gives the sealed I-02B Standing Context Grant state its **one**
legitimate mutation boundary and the immutable consent history CW2-02 section 10
requires (`CONSENT_EVENT_LOG != EFFECTIVE_GRANT_STATE`). It creates exactly one
append-only table, `shared_world_standing_context_consent_events` (`id` = the
command id, `world_id`, `grantor_user_id`, `event_type` exactly `GRANTED` |
`RECONFIRMED` | `REVOKED`, `subject_grant_id`, `prior_grant_id` for `RECONFIRMED`
only, database-owned `occurred_at`; restrictive foreign keys; no JSON, scope,
purpose, source, material or disclosure column), and exactly two authenticated
commands: `grant_shared_world_standing_context_v1(p_command_id, p_new_grant_id,
p_world_id, p_audience_user_ids, p_expected_active_grant_id DEFAULT NULL)` and
`revoke_shared_world_standing_context_v1(p_command_id, p_world_id,
p_expected_active_grant_id)`. Each returns `(consent_event_id, event_type,
grant_id, prior_grant_id, grant_status)` and nothing else. No trigger, no policy,
no view, no type, no extension; migrations 0001-0077 are untouched.

**Human self-authority.** Standing Context consent belongs to the exact human: both
commands derive the grantor from `auth.uid()` and accept no grantor, status,
purpose, source, event type, timestamp or material parameter. EXECUTE is granted to
`authenticated` only. `PUBLIC`, `anon` and **`service_role` cannot execute them**:
the server may facilitate the UX later, but possession of the service-role
credential can never forge or withdraw a human's consent. There is no server-side
"act as user" consent command; QANDEEL is not a consent principal.

**Consent events vs current grant state.** Every successful command commits exactly
one authority mutation on the I-02B grant rows and exactly one immutable consent
event in one transaction. Events are never updated or deleted; a grant only ever
moves `ACTIVE -> REVOKED`; a revoked grant is never reactivated; the historical
audience ceiling of a grant is never edited. **Reconfirm = revoke old + create
new**: `p_expected_active_grant_id` names the current grant, which becomes
`REVOKED`, and `p_new_grant_id` becomes the new `ACTIVE` grant with its own
explicit ceiling and one `RECONFIRMED` event (`subject` = new, `prior` = old). The
old grant and its ceiling rows remain history. No code derives current authority
from "a `GRANTED` event once existed": the I-03B resolver keeps reading the
`ACTIVE` row only, so it returns the new grant after grant / reconfirm and zero
rows after revoke while the history remains.

**Explicit audience ceiling.** `p_audience_user_ids` is the exact human set the
grantor approves: non-empty, no `NULL`, no duplicate (rejected, never normalized),
order without authority meaning, every human a current open member of the exact
World at commit time. The ceiling is never inferred from membership, never
auto-filled and never widened; the grantor is not required inside it, and a
bounded subset is valid. Membership expansion after commit changes nothing.

**Grant preconditions.** The World must exist and be `ACTIVE` (an Introduction-phase
Shared World is still a Shared World), and the grantor must hold one open
membership episode there. **Stale-state compare-and-swap:** `NULL` expected grant
requires no current `ACTIVE` grant; a named expected grant must still be the
current `ACTIVE` grant; anything else is `40001 STANDING_CONTEXT_STALE_STATE` and
nothing is "applied to whatever is current". Commands for one World serialize on
the `shared_worlds` row (`FOR UPDATE`).

**Forward amendment (PROD-RETRY-01, migration 0150).** The stale-state refusal of both commands is SQLSTATE `PT409`
(same message) from 0150 on. See the 0150 section at the end of this README. The paragraph above remains the 0078 record.

**Revoke.** Revocation is self-owned privacy authority: it requires only that the
World exists and that the exact expected grant is the caller's own `ACTIVE` grant in
that World. It is **allowed after membership loss and after the World closed**. An
expected grant that is no longer `ACTIVE` fails stale; a grant that is not the
caller's own in that World is reported as not found, so an error never discloses
another human's consent state.

**Durable idempotency.** The consent-event primary key is the command id. An
equivalent retry (same grantor, World, command kind, grant ids and exact audience
set) returns the already committed result with no new grant, event or revocation;
a materially different command under the same id fails closed with
`23505 STANDING_CONTEXT_COMMAND_ID_CONFLICT`. There is no second idempotency table.

**Not here.** No material / provenance / disclosure authority
(`REASON_FROM_PRIVATE_CONTEXT != DISCLOSE_PRIVATE_FACT`), no Matching or Public
scope, no DECLINE event or consent-request object, no TTL, no automatic revocation
on leave (I-04), no Shared messaging, EffectiveContext, model invocation,
private-context retrieval, controller, route or UI. The 0077 verifier's former
"the Standing Context relations are exactly the two I-02B tables" assertion was a
mutable ceiling on future domain evolution, not a property of migration 0077; it
was removed (forward-safety correction, I-03C) while every 0077 function, ACL,
existence, ACTIVE-only and revoked-history proof is unchanged.

The secret-free structural contract runs under `npm run test:database`. The real
PostgreSQL verifier proves the schema, both ACLs, the authenticated-only execute
path, first grant, audience subset, outsider / non-member / closed-World rejection,
reconfirm with the old ceiling untouched, stale compare-and-swap, revoke (also after
leaving and after closure), durable idempotency, the World-row race and the I-03B
resolver composition with rolled-back or removed fixtures:

```sh
npm run verify:shared-standing-context-consent-commands:integration
```
## Shared human audience snapshot resolution boundary (migration 0079, I-03D)

Migration 0079 opens the **one** server-only read path from the sealed I-02A Shared
membership persistence into the frozen I-03A `SharedHumanAudienceSnapshot`. It
creates a single function, `resolve_shared_world_human_audience_snapshot_v1(p_world_id
uuid)`, returning `(world_id, membership_episode_id, user_id)` - one row per
currently open membership episode of the exact World. No table, view, type,
trigger, policy or extension is added and migrations 0001-0078 are untouched.

Semantics: the **current Shared human audience comes only from open membership
episodes** (`world_id = p_world_id AND ended_at IS NULL`, CW2-03 section 15). Closed
historical episodes, "latest episode regardless of `ended_at`", other Worlds'
members and Standing Context grant ceilings contribute nothing; the grant ceiling is
compared **to** the audience later and **never defines the audience** (CW2-02
section 44: audience is never inferred from a UI surface or a client-supplied list).
Current membership is **not historical-material access** (CW2-02 B21): a current
member may be `FROM_JOIN_FORWARD`; nothing here reads Shared material, Sessions or
history grants. Before any answer the function positively verifies that the Shared
World exists; a nonexistent World raises a bounded error (`P0002`, `NULL` input
`22023`) that the API resolver maps to `UNRESOLVED` - never to an empty audience. A
canonical World with zero open episodes is a successful zero-row answer.

**Lifecycle authority is not decided here.** A `READ_ONLY_CLOSED` World with open
episodes resolves exactly as persisted: audience-state resolution is not permission
to start a new generation, which the later pre-model execution boundary owns. If a
later lifecycle command closes episodes, the resolver reports the resulting state.

Posture: `SECURITY DEFINER`, `STABLE`, `search_path = ''`, fully qualified names,
owned by postgres. EXECUTE is revoked from `PUBLIC`, `anon` and `authenticated` and
granted to `service_role` only; no `auth.uid()` or JWT is consulted. **The direct
membership-table ACL stays sealed**: after 0079, `anon`, `authenticated` and
`service_role` still hold no `SELECT`, `INSERT`, `UPDATE` or `DELETE` on
`shared_worlds` or `shared_world_membership_episodes`, both keep RLS on with zero
policies, and the migration ends with self-assertions that refuse a client-callable,
mutable, unpinned, lifecycle-filtering or table-privileged deploy.

The API side is `apps/api/src/connected-worlds/audience/
shared-human-audience-resolver.service.ts`, which calls exactly this RPC over the
server-only service-role transport and maps the untrusted payload into
`RESOLVED { snapshot }` (the frozen I-03A `SharedHumanAudienceSnapshot`, humans
canonically ordered), `EMPTY { snapshotRef }` or `UNRESOLVED { failure }`.
**`EMPTY` is distinct from `UNRESOLVED`**: known absence is never unknown state, and
no zero-human snapshot is manufactured. The **snapshot fingerprint binds each
`user_id` together with its current membership episode** (`sha256:` over the
versioned `world` + sorted `user@episode` pairs), so a leave followed by a rejoin
changes the snapshot even when the human set is identical again - the load-bearing
stale-state property for later delivery revalidation. Row order, clock, random
identity and secrets never enter it. The `RESOLVED` snapshot **composes directly
into I-03A** as `audienceSnapshot` without translation; the later I-03 slice
composes audience + grant resolution + the I-03A decision + candidate context into an
EffectiveContext. Nothing here invokes a model, assembles an EffectiveContext, adds a
lifecycle command, a controller or a route.

The secret-free structural contract runs under `npm run test:database`. The real
PostgreSQL verifier proves the function catalog, the execute ACL, the still-sealed
membership-table ACL, the canonical existence error, open-membership-only semantics,
lifecycle separation, leave / rejoin episode identity and zero mutation with
rolled-back fixtures:

```sh
npm run verify:shared-human-audience-snapshot-resolution:integration
```
## Shared pre-model World-state resolution boundary and EffectiveContext (migration 0080, I-03E)

Migration 0080 opens the **one** server-only read path from the sealed I-02A Shared
World row into the Shared pre-model World gate. It creates a single function,
`resolve_shared_world_pre_model_state_v1(p_world_id uuid)`, returning exactly
`(world_id, lifecycle, phase)` - one row for the exact canonical World. No table,
view, type, trigger, policy or extension is added and migrations 0001-0079 are
untouched. **No lifecycle mutation exists**: the function returns lifecycle and phase,
it never sets them, and no I-04 lifecycle command is invented.

Semantics: before any answer the function positively verifies that the Shared World
exists; a nonexistent World raises a bounded error (`P0002`, `NULL` input `22023`)
that the API resolver maps to `UNRESOLVED / CONTRADICTORY_CANONICAL_STATE` - never to
a closed World, never to an empty answer, never to `NOT_FOUND`. Exactly the row's
`lifecycle` (`ACTIVE` | `READ_ONLY_CLOSED`) and `phase` (`STANDARD` | `INTRODUCTION`)
are returned: no `closed_at`, no `born_at`, no `birth_basis`, no membership, no
Standing Context state, no Shared material. **Lifecycle is returned, not decided**:
the `ACTIVE` vs `READ_ONLY_CLOSED` distinction is applied by the API-side
EffectiveContext service, where `READ_ONLY_CLOSED` blocks ordinary pre-model Shared
generation (CW2-03 section 35) while `ACTIVE / STANDARD` and `ACTIVE / INTRODUCTION`
may proceed with no extra privacy authority for Introduction (CW2-03 section 44).

Posture: `SECURITY DEFINER`, `STABLE`, `search_path = ''`, fully qualified names,
owned by postgres. EXECUTE is revoked from `PUBLIC`, `anon` and `authenticated` and
granted to `service_role` only; no `auth.uid()` or JWT is consulted and no
client-supplied lifecycle is trusted. **No direct Shared table read**: after 0080,
`anon`, `authenticated` and `service_role` still hold no `SELECT`, `INSERT`, `UPDATE`
or `DELETE` on `shared_worlds`, which keeps RLS on with zero policies; the migration
ends with self-assertions that refuse a client-callable, mutable, unpinned,
membership-, grant- or material-reading or table-privileged deploy.

The API side lives under `apps/api/src/connected-worlds/effective-context/`.
`shared-pre-model-world-state-resolver.service.ts` calls exactly this RPC over the
server-only service-role transport and maps the untrusted payload (exactly one row,
exact three keys, the requested World, a kernel-legal lifecycle / phase pair) into
`RESOLVED { snapshot }` or `UNRESOLVED { failure }`. The **World-state snapshot
reference** is `sha256:` over the versioned `world` + `lifecycle` + `phase`, so any
lifecycle or phase change changes it; clock, random identity and secrets never enter it.
It is the **state snapshot the EffectiveContext binds**, evidence for later
revalidation, never a bearer permission.

`shared-effective-context.service.ts` is the **server-internal** Shared EffectiveContext
private Context Admission boundary (CW2-02 section 21; I-00 section 7). It receives a
finite candidate list from a server-owned collector (it retrieves no private context
and reads no Personal table), validates the set structurally (MY_WORLD origin, human
owner, non-blank context id, supported availability, no duplicate owner + context id,
no content on a deleted / unavailable candidate - any violation fails the whole set
closed), resolves the World state (closed -> `BLOCKED / WORLD_READ_ONLY_CLOSED`),
resolves one exact current audience snapshot for every candidate (empty ->
`BLOCKED / NO_ACTIVE_HUMANS`), excludes `DELETED_BY_OWNER` / `UNAVAILABLE` candidates
before any grant lookup so no grant can resurrect them, resolves the Standing Context
grant once per unique owner, evaluates every AVAILABLE candidate through the frozen
I-03A evaluator against that same audience snapshot, admits `ALLOW` and excludes
`DENY` and `UNKNOWN` before any provider path. Grants are never unioned; no
grantor-in-audience rule is invented. Every admitted item is **private reasoning-only**:
it carries the exact I-03A ALLOW constraints (`PRIVATE_REASONING_ONLY_CONTEXT`, material
and direct private disclosure `NOT_GRANTED`, provenance `SEALED`, delivery
`REQUIRES_REVALIDATION`), its content byte-for-byte with a `sha256:` content digest,
and a `SourceContextRef` to its MY_WORLD source - never a `SourceMaterialRef`. The
`effectiveContextRef` binds World, World-state snapshot, audience snapshot and every
admitted item's ordinal, owner, context id, content digest, grant id and authority
snapshot; candidate order is preserved and never reranked; no byte or token budget is
invented (QIR resource budgeting stays separate). **No model integration**: nothing here
builds a `ModelRouterRequest`, invokes a provider, scans output, revalidates delivery,
persists anything or exposes a route.

The secret-free structural contract runs under `npm run test:database`. The real
PostgreSQL verifier proves the function catalog, the execute ACL, the still-sealed
`shared_worlds` ACL, the canonical existence error, every legal lifecycle / phase row,
no membership or grant read, zero mutation and forward safety against a hypothetical
later trigger, with rolled-back fixtures:

```sh
npm run verify:shared-pre-model-world-state:integration
```

## Direct Shared invitation credential and prospective invitation runtime (migration 0081, I-04A)

Migration 0081 opens the I-04 Shared World lifecycle phase with the state that may
exist **before** a World does. CW2-01 section 5 / A4 and CW2-03 sections 2-3 freeze the
rule it implements: no Shared World exists before the corresponding valid creation
event, and **an invitation is not a dormant World**. This migration therefore creates
the prospective direct path and stops exactly where World birth begins. **No Shared
World is created here**: nothing in it can insert into `shared_worlds` or
`shared_world_membership_episodes`, there is no `world_id` column, no `WORLD_BIRTH`
event and no acceptance command. I-04B owns the atomic exact-target acceptance
transaction that creates `ACTIVE / STANDARD`.

Three tables, all RLS-on with zero policies and every application role revoked from
every privilege. `shared_world_invite_credential_state` is the secret Shared
invitation credential as **user / account state** (CW2-01 section 17, CW2-03 section
4): one current row per human, private, non-searchable, rotatable, distinct from
Public Alias, never World identity, with a monotonic `epoch` from 1.
`shared_world_direct_invitations` is the `DIRECT_WORLD_INVITATION` prospective object
carrying exactly the frozen status vocabulary `PENDING | ACCEPTED | DECLINED |
CANCELLED | EXPIRED | INVALIDATED`, two distinct humans, and `PENDING <=> terminal_at
IS NULL`; the inviter's factual identity confers no owner, admin or superior World
authority. `shared_world_invitation_commands` is the narrow durable command history
whose primary key **is** the caller-supplied command id, and which deliberately stores
no target user id.

**The human-facing credential format is not frozen and is not invented here.** No short
code length, alphabet, QR shape, URL form, username syntax or Public Alias reuse is
chosen. Persistence stores only an opaque derived `credential_lookup_ref`: non-empty,
exact-match lookup only, no semantic meaning, and specifically not the user id (a CHECK
refuses that collapse). A later reviewed adapter may change how a human secret becomes
this reference without touching these tables.

Both commands are `SECURITY DEFINER`, `VOLATILE`, `search_path = ''`, owned by postgres,
and derive the actor from `auth.uid()` with **no actor, inviter, target, status, World
or timestamp parameter**. EXECUTE is granted to `authenticated` only: `PUBLIC`, `anon`
**and `service_role`** cannot execute either one, so possession of a system credential
can never manufacture a human invitation.
`rotate_shared_world_invite_credential_v1(p_command_id, p_new_credential_lookup_ref,
p_expected_epoch)` is compare-and-swap on the caller's own state - `NULL` expects no
current credential and yields epoch 1, `N` requires exactly `N` and yields `N + 1`, and
any other current state is a bounded `40001 SHARED_INVITE_CREDENTIAL_STALE_STATE`
(`PT409`, same message, from migration 0150 on - PROD-RETRY-01; see the 0150 section).
**A rotation must actually change the credential**: when current state exists,
re-presenting the reference that is already current is refused with a bounded
`22023 SHARED_INVITE_CREDENTIAL_UNCHANGED` **before any mutation**, so a no-op value
advances no epoch, moves no `updated_at`, invalidates no `PENDING` invitation and
writes no command-history row - accepting it would retire nothing while invalidating
everything. The comparison is against the caller's own locked row, so it discloses no
other human's state.
In the same transaction it moves every `PENDING` invitation of that target bound to an
older epoch to `INVALIDATED` with a database-clock `terminal_at` (CW2-03 section 5).
Nothing is deleted, `ACCEPTED` / `DECLINED` / `CANCELLED` / `EXPIRED` rows are never
touched, and an already-born World is entirely unaffected.

`submit_shared_world_direct_invitation_v1(p_command_id, p_invitation_id,
p_credential_lookup_ref)` takes **no target parameter**: the target is resolved only
from the exact current lookup reference, inside the transaction, under the
credential-state row lock, and the invitation binds the **exact current epoch read
under that lock** - never one supplied by the client. **Inviter-side behaviour is
non-enumerating**: the result is `SUBMITTED` with the command id and the requested
invitation id and carries no target id, name, alias, profile, epoch or existence
boolean, and a reference that never existed, was rotated away, resolves to the caller
or belongs to an unavailable account collapses into the one bounded internal class
`SHARED_INVITE_TARGET_NOT_USABLE`. Rotation's own reference-collision answer is bounded
the same way and never says that another human holds a reference.

**Canonical lock order**, a transaction invariant I-04B must continue: the target
credential-state row first, invitation rows second. Both commands take it, so a
rotation and a submission racing on the same target serialize on one row and the race
has exactly two canonical outcomes - the submission committed first against the
pre-rotation epoch and the rotation then invalidated it, or the rotation committed
first and the retired reference resolved to nothing. No advisory lock and no
process-local mutex is used. Idempotency is durable, never process-local: an equivalent
retry returns the committed result, and a reused command id with different semantics
fails closed with `23505`. It is checked at every point an equivalent retry can arrive -
before the lock, under the lock, and, for a **first** setup, inside the uniqueness
conflict handler, because a first setup has no credential row to lock and two concurrent
executions of the same command both legitimately observe absence; there the conflict
itself is the serialization point, so both callers receive the same committed epoch-1
result while a *different* losing first setup still gets bounded stale state. One
invitation identity is owned by one command forever and is never re-bound to another
target.

Deliberately absent: no accept / decline / cancel / expire command (`INVALIDATED` is the
only terminal transition this slice performs), no expiry duration, TTL, cron,
`expires_at` column or scheduler (CW2-03 section 50 defers it), no Matching or
Introduction state, no Personal context read, no Standing Context grant, no RLS policy,
no trigger, and no generic invitation engine spanning add-member governance, Matching,
Public or Replay.

The secret-free structural contract runs under `npm run test:database`. The real
PostgreSQL verifier proves the catalog, both ACLs, the still-sealed 0075 substrate,
first setup and rotation, old-epoch invalidation, non-enumerating submission,
idempotency, invitation-id collisions, that no World or membership row is ever created,
and the two-connection races, with rolled-back and cleaned-up fixtures:

```sh
npm run verify:shared-direct-invitation-runtime:integration
```

## Direct invitation acceptance and atomic Shared World birth (migration 0082, I-04B)

Migration 0082 is the first migration allowed to create a real Shared World. It implements
CW2-03 section 6 as **one atomic transaction**: a valid exact-target acceptance consumes the
exact `PENDING` invitation, creates the Shared World, creates the inviter and target
membership episodes, records one direct `WORLD_BIRTH`, marks the invitation `ACCEPTED` and
writes one durable acceptance command. All seven writes commit together or not at all.

The birth core is **executable by no application role**. CW2-03 section 6 lists `system
policy allows creation` among the birth preconditions and CW2-08 section 25 / H18 binds a
current Launch Gate Snapshot before an irreversible commit, with section 40 making
`UNKNOWN` / `UNCONFIGURED` / `UNSATISFIED` / `UNTESTED` fail closed. The Connected Worlds
Launch Gate does not exist yet, and creating a World is irreversible (section 31 makes World
end an archival closure, never a deletion). So `commit_shared_world_direct_acceptance_birth_v1`
is fully implemented and real-PostgreSQL tested but `PUBLIC`, `anon`, `authenticated` and
`service_role` all hold no `EXECUTE` - migration 0082 contains no `GRANT` statement at all,
and refuses to deploy if any of those four can execute it. That is the pre-launch security
boundary, not a temporary testing convenience. A later reviewed launch-gated wrapper is
expected to authenticate the exact human, resolve and revalidate current system policy,
preserve that human's own session claims and only then call this primitive; nothing here
forbids such a wrapper.

Human acceptance authority is exact. The function takes **no acceptor, actor or target
parameter** - only five opaque uuid persistence identities (the command id, the invitation
and the three row identities the birth will create) which must be non-null and pairwise
distinct. The accepting human is `auth.uid()`, and the birth commits only when that human IS
the invitation's persisted `target_user_id`. The inviter cannot accept on the target's
behalf, QANDEEL has no session identity and so can never accept, and `service_role` cannot
execute the primitive at all.

**Canonical lock order**, continued exactly from I-04A: the target credential-state row
first, the exact invitation row second. Because acceptance requires `auth.uid()` to be the
target, the target's credential-state row is the caller's own row and is taken before the
invitation is read. Rotation takes the same row first, so an acceptance racing a rotation
serializes on one row with exactly two canonical outcomes - acceptance commits and the later
rotation leaves the now-`ACCEPTED` invitation untouched, or the rotation commits and the
acceptance then sees a non-`PENDING` or stale-epoch invitation and no World is born. Under
both locks the command revalidates that the invitation is exactly `PENDING`, that its target
is `auth.uid()` and that its bound `target_credential_epoch` equals the current epoch.

On a valid birth the World is exactly `ACTIVE` / `STANDARD` with `birth_basis =
ACCEPTED_INVITATION` and a NULL closure, and membership is **exactly the inviter and the
exact accepting target** - two open episodes written by one statement, with both user ids
read from the persisted invitation. No third human, no QANDEEL membership, no owner, admin or
role column anywhere. `shared_world_direct_birth_events` is the canonical direct
`WORLD_BIRTH` fact: table identity is the event type, so there is no payload and no mutable
event state, and its unique `invitation_id` is one of the structural reasons one invitation
creates at most one World.

**ONE database-owned instant** is captured once inside the transaction and persisted
unchanged as the World's `born_at`, both episodes' `joined_at`, the birth event's
`occurred_at`, the invitation's `terminal_at` and the command's `committed_at`. No client
timestamp is accepted and no second clock read can drift; the verifier compares all six in
SQL at full precision.

Refusals are bounded and non-enumerating. A nonexistent invitation, a caller who is not the
exact target, a non-`PENDING` invitation, an absent credential state and a stale bound epoch
all fail through the single internal class `SHARED_DIRECT_INVITATION_NOT_ACCEPTABLE`, which
names no human and no reason, so a future wrapper cannot become an existence oracle. Any
supplied identity that is already taken fails through `SHARED_DIRECT_BIRTH_ID_CONFLICT` and
rolls the whole birth back - no World, no episode, no birth event, no command row, and the
invitation stays `PENDING`. Acceptance idempotency is durable and checked at every point an
equivalent retry can arrive: before the locks, under the locks, and inside the uniqueness
conflict that two commands sharing a command id across different humans have as their only
serialization point. Impossible canonical state fails closed through
`SHARED_DIRECT_BIRTH_CONTRADICTORY_STATE` rather than being silently repaired.

Deliberately absent: no application wrapper, controller or route; no Launch Gate, feature
flag, entitlement or moderation state; no decline / cancel / expiry / add-member / leave /
remove / rejoin command; no World name, description, topic, avatar or settings requirement;
no Shared conversation, message or QANDEEL generation; no Personal-context read and no
Standing Context Grant; no Matching or Introduction state; and no account-status, ban, age or
eligibility model - the repository has no such frozen Connected Worlds restriction, and this
slice requires only that the canonical human rows exist, which the restrictive foreign keys
already enforce.

The secret-free structural contract runs under `npm run test:database`, and a Jest parity
spec checks the persisted birth constants against the frozen I-01A kernel's own
`attemptSharedWorldBirth`. The real PostgreSQL verifier proves the catalog, both ACLs, the
still-sealed 0075 / 0081 substrate, the atomic birth and its single instant, every bounded
refusal, idempotency, identity-collision rollback and the multi-connection races, with
rolled-back and cleaned-up fixtures:

```sh
npm run verify:shared-direct-world-birth:integration
```

## Standard voluntary leave and membership episode closure (migration 0083, I-04C)

Migration `0083_shared_world_standard_voluntary_leave_v1.sql` adds the first primitive that
ENDS a membership episode, and it is
deliberately the only membership mutation frozen canon makes **unilateral**: CW2-03 section
23 / C19 and CW2-02 section 35 make voluntary leave an individual authority that requires no
group approval. Add-member, removal, rejoin and Standard World end all require a unanimous
governance substrate that does not exist yet, so none of them is implemented here.

A valid leave commits as one transaction: the exact authenticated human's own open membership
episode is closed with `end_reason = VOLUNTARY_LEAVE`, one `MEMBER_LEFT` fact is appended and
one durable leave command is written. All writes commit together or not at all.

The canonical episode gains **exactly one additive, unconstrained column**:

```sql
ALTER TABLE public.shared_world_membership_episodes ADD COLUMN end_reason text;
```

CW2-03 section 15 models the episode as `{user, start, end?, end_reason?}`; migration 0075
created every part of that except the reason, because it had no writer for it yet. The column
is nullable and carries **no check constraint**: CW2-03 section 25 removal and section 32
closure must be able to write their own canonical reasons later without a superseding
migration, and an enum frozen here would freeze exactly the future this slice must not
decide. An open episode keeps `ended_at = NULL` and `end_reason = NULL`; the only writer in
this repository sets both together, in one statement.

Five predecessor verifiers were repaired to make that additive evolution legal. Migrations
0075 - 0082 are **byte-identical**; the verifiers of 0075, 0076, 0078, 0081 and 0082 were
asserting the exact LIVE column, constraint and index shape of tables they do not own
forever, which is a
mutable-global ceiling rather than a fact about the historical migration. Each now proves the
stronger and correct thing - every column it owns is still present with its original type,
nullability, default and ordinal position (a prefix, so a drop, a type change or a reorder
still fails), and every constraint and index it owns is still present and still means exactly
what it meant - while permitting later additive evolution. Migration 0078's census of every
function in the database whose name matched a Standing Context pattern was narrowed to the
exact two commands it created, for the same reason.

The leave core is **executable by no application role**, exactly as I-04B left the birth core.
Closing a membership episode is irreversible - the episode is permanent historical truth and a
later rejoin is a NEW episode, never a reopening (CW2-03 section 28 / C25) - and CW2-08
section 25 / H18 binds a current Launch Gate Snapshot before an irreversible commit, with
section 40 failing closed. So `commit_shared_world_standard_voluntary_leave_v1` is fully
implemented and real-PostgreSQL tested while `PUBLIC`, `anon`, `authenticated` and
`service_role` all hold no `EXECUTE`: migration 0083 contains no `GRANT` statement at all and
refuses to deploy if any of those four can execute it. A later reviewed launch-gated wrapper
is expected; nothing here forbids one.

Human authority is exact and unilateral. The function takes **no actor, target, episode,
instant or reason parameter** - only three opaque uuid identities (the command id, the exact
World and the identity the new `MEMBER_LEFT` row will carry), which must be non-null.
They are opaque in the strict sense: they address three different domains, so equality
between any two of them is legal input and commits normally. No cross-domain distinctness
rule is invented, because nothing frozen assigns identifiers that algebra. The leaving human is `auth.uid()`, and the episode is resolved from
canonical current state as `world_id = p_world_id AND user_id = auth.uid() AND ended_at IS
NULL`. No other member approves, no owner or admin exists, and QANDEEL has no session
identity so can never leave for a human.

**Canonical lock order: the exact World row first**, then the actor's own open episode.
Membership topology is a property of the World, not of one human, so every future topology
mutation must bind the exact current topology and serialize there. The frozen I-03C consent
commands already take that same row first, which gives a leave racing a grant exactly two
canonical outcomes: the grant commits under current membership and the later leave ends that
membership without revoking anything, or the leave commits and the later grant finds no
current membership and fails closed under I-03C's own unchanged rule.

**ONE database-owned instant** is captured once and persisted unchanged as the episode's
`ended_at`, the event's `occurred_at` and the command's `committed_at`; the verifier compares
all three in SQL at full precision.

Ordinary leave mechanics are **ACTIVE / STANDARD only**. CW2-03 section 14 keeps ordinary
add-member / remove-member / leave mechanics out of `INTRODUCTION`, which has its own single
terminal transition, and section 35 blocks ordinary mutation on `READ_ONLY_CLOSED`. All three
other legal states are refused through the one bounded class
`SHARED_WORLD_STANDARD_LEAVE_NOT_AVAILABLE`, which also answers an outsider, an
already-departed human and a World that does not exist - so no future wrapper can become a
membership oracle. No Introduction exit is implemented or guessed.

Leave never closes, deletes or converts the World. One remaining active human is a valid
Shared World with no sole-survivor authority (section 26, C22 - C23); zero remaining active
humans is the valid inert `NO_ACTIVE_HUMAN_MEMBERS` state, **derived** from zero open
episodes rather than stored, with no automatic deletion, conversion or recovery and with
empty-set unanimity never treated as approval (section 27, C24). There is no
"must retain one member" rule: the last human may leave.

**Standing Context Grants are not touched.** Leaving does not revoke the departed grantor's
`ACTIVE` grant, does not contract its audience ceiling, appends no consent event and installs
no trigger that could do any of it implicitly. CW2-02 section 32 freezes that there is no
universal retroactive revocation rule and that a Standing Context Grant is revocable for
FUTURE reasoning - explicitly, by its owner - and section 35 makes leave invalidate future use
"according to grant policy" rather than by rewriting the grant. Frozen I-03E states that a
departed owner's private context is still unavailable unless there is a valid independent
authority basis, and that a valid current Standing Context Grant IS such a basis where all
frozen conditions permit it; frozen I-03A deliberately derives nothing from membership.
Membership loss and grant revocation are separate canonical truths. What leave changes is the
canonical membership topology, and therefore the current human Audience Snapshot the frozen
0079 resolver derives from open episodes - which is the input the already-frozen authority,
admission and delivery-revalidation layers consume. A grant or reconfirm ATTEMPTED after
leaving still fails, but under I-03C's own unchanged current-membership rule. An explicit
revoke after leaving still works.

Idempotency is durable and checked at every point an equivalent retry can arrive: before the
lock, under the lock, and inside the uniqueness conflict that two commands sharing a command
id across different humans have as their only serialization point. A retry returns the
immutable committed result and reads neither current membership nor the current World row, so
a later authorized rejoin or closure cannot change a historical answer. Uniqueness is per
EPISODE and per EVENT, never per `(world_id, actor_user_id)`, so a future rejoin episode may
itself later leave.

Deliberately absent: no application wrapper, controller or route; no Launch Gate, feature flag
or entitlement; no removal, add-member, rejoin, World-end, closed-world-viewing or
history-grant command; no `INTRODUCTION_ENDED` event and no phase transition; no Shared
conversation, message or QANDEEL generation; no Personal-context read.

The secret-free structural contract runs under `npm run test:database`, and a test-only Jest
spec proves the frozen I-03F revalidator turns exactly the observed audience transition into
`STALE / AUDIENCE_CHANGED` and `STALE / NO_ACTIVE_HUMANS` without inventing a new authority
code. The real PostgreSQL verifier proves the catalog, both ACLs, the additive column with
every 0075 invariant intact, the atomic closure and its single instant, every bounded refusal,
the audience transition through the frozen 0079 resolver, Standing Context Grant survival,
idempotency and the multi-connection races, with rolled-back and cleaned-up fixtures:

```sh
npm run verify:shared-world-standard-voluntary-leave:integration
```
## Exact membership snapshot and Shared governance approval foundation (migration 0084, I-04D)

Migration `0084_shared_world_governance_approval_foundation_v1.sql` adds the shared governance
authority substrate every remaining Standard membership mutation needs. I-04C delivered the only
one frozen canon makes unilateral; add-member, removal, rejoin, settings changes and World end all
require exact current-member approval (CW2-03 sections 16, 25, 28, 30 and 31), and CW2-02 section
31 / B20 freezes what an approval binds:

```text
exact operation + exact proposed payload/version + exact membership snapshot
```

An approval is never a reusable token. If the proposal or the topology changes, authority is
recomputed and approvals are re-collected.

**Topology identity is the EPISODE set, not the human set.** Current members are the humans holding
an open membership episode, and a rejoin is a NEW episode rather than a reopening (CW2-03 section
28 / C25). So `A leaves` then `A rejoins` restores an identical human set and an identical member
count while producing a different episode set. A count comparison and a user-id comparison both
accept that; exact set equality over `membership_episode_id`, in BOTH directions, is the only
comparison that rejects it. The real PostgreSQL verifier proves the trap directly: it asserts that
the human sets and the counts really are identical again, and that the old proposal is still stale.

Four narrow relations are created. `shared_world_membership_snapshots` is a durable identity for one
captured topology - a World and an instant, with no status, no current flag and no member-list
column. `shared_world_membership_snapshot_members` is the captured episode set, keyed on
`(membership_snapshot_id, membership_episode_id)`, with no duplicated human id.
`shared_world_governance_proposals` binds one operation, one OPAQUE
`proposed_payload_version_id`, one approval rule and one exclusion to exactly one captured topology.
`shared_world_governance_approvals` records one exact human approval, and two COMPOSITE foreign keys
make the binding structural rather than procedural: `(proposal_id, membership_snapshot_id)` can only
name a proposal that really carries that topology, and `(membership_snapshot_id,
membership_episode_id)` can only name an episode really inside it. `UNIQUE (proposal_id,
membership_episode_id)` makes one snapshot episode worth exactly one effective approval, so one
human can never cover a two-human rule.

The exact v1 mapping is

```text
ADD_MEMBER             -> ALL_CURRENT_MEMBERS
REMOVE_MEMBER          -> ALL_CURRENT_MEMBERS_EXCEPT_TARGET
REJOIN_MEMBER          -> ALL_CURRENT_MEMBERS
WORLD_SETTINGS_CHANGE  -> ALL_CURRENT_MEMBERS
END_WORLD              -> ALL_CURRENT_MEMBERS
```

and it is enforced in the primitives rather than frozen into a CHECK constraint, for the same
forward-safety reason migration 0083 left `end_reason` unconstrained: a later reviewed slice must be
able to extend Shared governance without a superseding migration.

**Initiation is not authority.** No initiator, proposer or owner column exists, and the capture
primitive records no actor and consults no session identity at all (CW2-01 sections 5 and 7; CW2-03
section 16). Who may open a proposal is a later reviewed launch-gated consumer's question. The
approving human, by contrast, is exactly `auth.uid()`, with no actor, episode or instant parameter,
so QANDEEL and service execution both fail closed.

**For a removal, the target stays inside the captured topology and outside the required set.** The
supplied human is resolved under the World lock to their exact current open episode, that episode is
stored as the exclusion, and only the required-approval set excludes it. The target cannot approve
their own removal, and a sole current human can never be removed through an empty required set:
empty-set unanimity is never approval (CW2-03 section 27 / C24), which is also why zero active humans
cannot open ordinary governance and why a required count of zero is never satisfied.

All three primitives lock the exact `shared_worlds` row FIRST - the row the frozen I-03C consent
commands and the frozen I-04C leave already take first - so a proposal or an approval racing a leave
serializes with exactly two canonical outcomes and cannot deadlock. The satisfaction resolver
persists nothing: a proof is not a stored permission, and a future operation-specific transaction
must revalidate it inside the same transaction as its own irreversible mutation.

Deliberately absent: no add-member, removal, rejoin, settings or World-end command; no
`MEMBER_INVITATION`; no history access or closed-world entitlement; no Launch Gate, feature flag or
wrapper; no application controller or route; no Shared conversation; no Personal-context read; no
Standing Context or consent mutation; no membership or lifecycle mutation of any kind. All four
tables are RLS-enabled with zero policies, and no application role holds any privilege on them or
EXECUTE on any primitive, because the frozen Launch Gate precondition is unimplemented.

The secret-free structural contract runs under `npm run test:database`. The real PostgreSQL verifier
proves the catalog, both ACLs, the exact captured topology, the non-reusable approval, the
leave-then-rejoin staleness, the removal exclusion, the empty-set refusals, idempotency, the
multi-connection races and forward safety against the add-member consumer this foundation exists to
serve, with rolled-back and cleaned-up fixtures:

```sh
npm run verify:shared-world-governance-approval-foundation:integration
```
## Governed Standard membership lifecycle (migration 0085, I-04E)

Migration `0085_shared_world_governed_membership_lifecycle_v1.sql` is the first CONSUMER of the
I-04D governance substrate. It implements three of the four remaining governed Standard mutations
(CW2-03 sections 16, 25 and 28):

```text
ADD_MEMBER     -> ALL_CURRENT_MEMBERS               -> MEMBER_INVITATION -> the exact target accepts
REMOVE_MEMBER  -> ALL_CURRENT_MEMBERS_EXCEPT_TARGET -> the exact excluded episode closes in place
REJOIN_MEMBER  -> ALL_CURRENT_MEMBERS               -> a NEW membership episode
```

Everything about authority is consumed rather than duplicated: `capture_shared_world_governance_
proposal_v1` opens the proposal over the exact current topology and
`resolve_shared_world_governance_approval_v1` re-proves it inside the SAME transaction as each
irreversible mutation. What is new is the operation-owned immutable PAYLOAD. I-04D deliberately left
`proposed_payload_version_id` opaque, so each operation now owns one narrow table -
`shared_world_add_member_payload_versions`, `shared_world_remove_member_payload_versions` and
`shared_world_rejoin_payload_versions` - whose primary key IS that opaque identity. The binding back
to the proposal is STRUCTURAL: a four-column composite foreign key on
`(governance_proposal_id, world_id, governance_operation_kind, id)` can only name a proposal that
really carries that exact World, that exact operation and that exact payload version, so a payload
for one operation can never be presented as another's. For a removal the target episode is bound the
same way, to the proposal's own `excluded_membership_episode_id`, so a removal can never close an
episode the approvers did not exclude.

`shared_world_member_invitations` is the durable MEMBER_INVITATION between the two human acts of an
add. It binds the exact target, World, proposal, captured topology and payload version, and
`UNIQUE (governance_proposal_id)` makes one proposal worth exactly one effective invitation. Its
state VOCABULARY carries no CHECK - a later reviewed decline, cancel or expiry state must not need a
superseding migration - while the CONSISTENCY of the states is frozen structurally: `PENDING` is the
only non-terminal state in both directions, and an accepted membership episode exists exactly when
the invitation is `ACCEPTED`.

**The terminalization mechanism, and why it is a trigger.** The topology change that stales an
invitation may come from the ALREADY FROZEN I-04C leave, which this slice may not modify and which
knows nothing about invitations. A staleness check performed only at acceptance would leave every
OTHER pending invitation of that World in a state that is no longer true. So two narrow AFTER
triggers sit on `shared_world_membership_episodes`, each reacting to exactly one real open-topology
transition - a new OPEN episode appearing, and an OPEN episode becoming closed - and nothing else.
The trigger function transitions only still-PENDING member invitations of the exact World whose
captured topology has actually stopped matching, exactly once, with a database-owned terminal
instant; it writes that one relation and no other. Acceptance is ordered so the trigger cannot race
it: the invitation moves from `PENDING` to `ACCEPTED` BEFORE the new episode is inserted, inside one
transaction that rolls back as a whole.

`FROM_JOIN_FORWARD` is the new episode's `joined_at` and the ABSENCE of any retrospective grant.
Nothing is stored to encode the default, because storing a synthetic entitlement would manufacture a
history-access record this slice has no authority to write. A rejoin likewise leaves the absence
interval between the old `ended_at` and the new `joined_at` explicit and ungranted; selective past
history belongs to I-04F.

Membership loss is not revocation. Governed removal changes the canonical membership topology - and
therefore the current human Audience Snapshot the frozen 0079 / I-03A / I-03E / I-03F layers derive
from open episodes - and rewrites, revokes, deletes and widens nothing else. No add or rejoin widens
an audience ceiling either.

**Four predecessor verifiers were narrowed.** `verify-migration-0075.mjs`, `verify-migration-0076.mjs`,
`verify-migration-0077.mjs` and `verify-migration-0083.mjs` each asserted that
`shared_world_membership_episodes` carried NO trigger at all. Those verifiers run against a FULLY
migrated database, so that was a ceiling on the whole roadmap rather than a fact about their own
migrations - exactly the defect class 0078 had already excluded for this table and the I-04D FIX-01
correction removed from 0084. Each was narrowed to the invariant it really owns: 0075 now proves no
trigger on its tables DELETES canonical Shared history, and 0076, 0077 and 0083 prove that no trigger
on the membership table reaches a Standing Context relation - which is strictly stronger than a
count, because it fails a real membership-to-grant coupling however it was installed. The Standing
Context tables keep their live zero-trigger census, because there an automatic ceiling-mutation path
IS what CW2-02 B13 / B14 forbid.

Deliberately absent: no World closure, history-access grant, absence-period grant or closed-world
entitlement; no Shared conversation, message or material; no Introduction, Matching, Public or
Replay path; no Launch Gate, feature flag, entitlement or moderation policy; no route, controller or
application wrapper; no decline, cancel or expiry lifecycle. Every new table is RLS-enabled with zero
policies, and no application role holds any privilege on them or EXECUTE on any primitive, because
the frozen Launch Gate precondition is unimplemented.

The secret-free structural contract runs under `npm run test:database`. The real PostgreSQL verifier
proves the catalog, both ACLs, the two topology triggers, the whole add / remove / rejoin journey,
the staleness law across a frozen leave and a same-human rejoin, the exact count deltas that show no
history access is created, the multi-connection races and forward safety against the I-04F and I-04G
substrate, with rolled-back and cleaned-up fixtures:

```sh
npm run verify:shared-world-governed-membership-lifecycle:integration
```
## Governed Shared settings (migration 0086, I-04E)

Migration `0086_shared_world_governed_settings_v1.sql` is the fourth governed Standard operation:
World-level settings affecting all participants require exact unanimous current-member governance
(CW2-03 section 30).

```text
WORLD_SETTINGS_CHANGE -> ALL_CURRENT_MEMBERS
```

It is a separate migration from 0085 because settings and membership topology have different durable
ownership: a settings change moves no topology, terminalizes no member invitation, and a later
reviewed settings extension must be able to evolve without reopening the membership lifecycle.

Architecture freezes exactly four optional v1 fields, and they are REAL COLUMNS on
`shared_world_settings_versions`: `name`, `description`, `topic` and `general_visual_marker`, each
nullable text with no default. There is deliberately no JSON blob, no generic key/value settings
store and no common-metadata table - a generic settings engine would be exactly the polymorphic
structure I-04D refused to invent for payloads, and it would make every future reviewed setting
invisible to the schema. A later reviewed setting is an ADDITIVE column or table, which this slice
forbids nowhere. No avatar or media storage decision is taken; no commercial, safety, moderation or
entitlement setting exists here at all; and there is no owner, admin, creator or moderator column,
because settings authority is unanimity and never a role.

A settings VERSION is immutable and is proposed once. Changing a value - even back to a value some
earlier version already carried - is a NEW version under a NEW proposal with NEWLY collected
approvals, which the frozen I-04D resolver enforces directly because the commit must name the exact
payload version it is about to apply. `shared_world_settings_state` is the only mutable relation: one
row per World, and NO row at all is the valid neutral/default state.

Deliberately absent: no membership mutation, no invitation terminalization (the topology did not
change, so 0085's triggers never fire), no grant, ceiling or consent mutation, no World creation or
closure, and no history-access or closed-World entitlement. Both primitives derive no actor of any
kind, all four tables are RLS-enabled with zero policies, and no application role holds any privilege
on them or EXECUTE on either primitive, because the frozen Launch Gate precondition is unimplemented.

The secret-free structural contract runs under `npm run test:database`. The real PostgreSQL verifier
proves the catalog, both ACLs, the neutral state, one committed pointer and SETTING_CHANGED on one
instant, the non-reusable approval across a value that returns to an earlier one, the exact count
delta showing nothing else moved, the settings-versus-topology and settings-versus-settings races and
forward safety against later additive settings schema, with rolled-back and cleaned-up fixtures:

```sh
npm run verify:shared-world-governed-settings:integration
```

## I-04F - Selective Historical Access (migration 0087)

`0087_shared_world_selective_history_access_v1.sql` implements the first of the two frozen Shared
laws I-04E left unimplemented: **membership is not historical access** (CW2-01 A9 / A25, CW2-02 B21 /
B22, CW2-03 sections 19-22 and 29). A new member defaults to `FROM_JOIN_FORWARD`; past access is a
separate explicit authority object whose approval requirement derives from the EXACT included
material rather than from World membership.

Because the Shared material store belongs to I-04G, this slice creates a minimal **history-visibility
projection** rather than content: `shared_world_history_items` is an opaque item identity carrying
only which World, when it occurred, how its human material authority is expressed
(`EXACT_HUMAN_APPROVER_SET` or `NO_HUMAN_APPROVAL_REQUIRED`) and whether its source is still
`AVAILABLE`, `DELETED_BY_OWNER` or `UNAVAILABLE`, at which `availability_revision`. There is no
message text, transcript, audio, analysis body, JSON payload, provenance payload or content blob
anywhere in the migration, and no column one could hide in. I-04G will bind real material to this
item identity atomically.

`shared_world_history_item_baseline_viewers` is the item's exact ORIGINAL human audience, so the
ordinary historical-membership basis is the conjunction *membership interval AND baseline viewer
membership* - a membership interval alone never means "could see everything that existed".
`shared_world_history_item_required_approvers` is the exact set of humans whose material authority
must be exercised to expose that item as old history.

A `shared_world_history_package_manifest_versions` row is immutable, holds a normalized exact item set
with each captured availability revision, and binds the grantee's EXACT open membership episode, so a
leave-then-rejoin needs a fresh manifest and can never revive the old one. Its required approver set
is DERIVED as the exact union over the included items and is never caller-supplied; an approval is
bound by composite foreign key into that derived set, so an approval by a human the manifest does not
require is structurally impossible. A committed `HISTORY_ACCESS_GRANT` carries no mutable status
column at all, because grant withdrawal after viewing is explicitly deferred frozen policy.

Material authority survives membership loss: the approval primitive requires the exact derived
required set and NOT current World membership, and approving writes no membership episode, so it
restores no browsing. One narrow server-only resolver,
`resolve_shared_world_history_visibility_v1`, answers "what history may this exact human see in this
exact Shared World" as item identity and time only - never content and never a placeholder for hidden
history. It is the ONLY application/server-role historical visibility entry point in I-04F, and
`service_role` is its only executor. Availability dominates every mode, so no grant or entitlement can
reconstruct owner-deleted source.

**`occurred_at` means one thing, and it is frozen.** It is the canonical Shared-World
establishment/commit instant of the history item - the moment it became Shared truth in this exact
World - and that is the only reading under which comparing it against a membership episode is
correct. It is NOT an underlying recalled event time, source-event semantic timestamp or provenance
event time; those belong to I-04G material/provenance and must never be written here. The rule is
deployed as a `COMMENT ON COLUMN`, not left in a source comment, so the slice that later writes this
column meets it in the catalog. The distinction is load-bearing: if A says at `t2` "last week at `t1`
I changed jobs", the history item is established at `t2` and a member B really did receive it -
storing `t1` here would hide from B a statement B actually received.

**Owner deletion is terminal.** Once `availability_state` is `DELETED_BY_OWNER`, both availability
fields this migration owns are frozen exactly as they are: no higher revision can resurrect the item
as `AVAILABLE`, and none can relabel it `UNAVAILABLE` either, because the historical truth that its
*owner* deleted it is part of what must survive. The rule is scoped to those two owned fields and is
not a table freeze - a later reviewed slice may still append columns and write them. Whether
`UNAVAILABLE` is permanently terminal is deliberately not decided: frozen canon does not require it,
and an item that is merely unavailable may legitimately become available again.

```sh
npm run verify:shared-world-selective-history-access:integration
```

## I-04F - Standard World Closure (migration 0088)

`0088_shared_world_standard_closure_v1.sql` implements the second frozen law: an `ACTIVE / STANDARD`
Shared World ends by unanimous `END_WORLD` (CW2-03 section 31) and becomes
`READ_ONLY_CLOSED / STANDARD`, with the CW2-03 Final Freeze Review tightening F1 that comes with it.

Archival closure is not deletion: the World id, its phase, its whole history, its settings and its
governance record all remain. What changes is the lifecycle, the closure instant, and the fact that no
membership episode stays open. At the same instant every open episode closes in place with
`end_reason = WORLD_CLOSED`, and every exact current human receives one bounded
`CLOSED_WORLD_VIEW_ENTITLEMENT` plus its exact frozen item snapshot - exactly what that human could
resolve immediately BEFORE closure, captured through the one frozen I-04F visibility resolver while
the World is still ACTIVE.

The snapshot is exact rather than a rule evaluated later, so future material, future grants and future
episode objects cannot widen a closed entitlement - while later owner deletion still narrows it
dynamically, because the closed reader re-checks current availability on every read. An entitlement may
legitimately hold zero item rows and still truthfully represent a historical viewer. A human who had
already left before closure is never silently restored to browsing.

The entitlement is not membership: it carries no open, current or active state, and it needs no rule to
block ordinary activity because every ordinary Shared mutation primitive in 0083, 0085, 0086 and 0087
already requires `ACTIVE / STANDARD`. No blanket freeze is added, so a later reviewed
`PRIVACY_MATERIAL_MUTATION` such as owner deletion stays possible on a closed World without reopening
lifecycle. Pending member invitations terminalize through the reviewed I-04E topology trigger rather
than a second mechanism. Introduction closure is deliberately not implemented here.

`resolve_shared_world_closed_history_visibility_v1` is not a second resolver and not a second read
boundary: it is the implementation of the `READ_ONLY_CLOSED / STANDARD` branch of 0087's single entry
point, living here because the entitlement snapshot is what **this** migration owns. It is an INTERNAL
postgres-owned helper - migration 0088 grants nothing to anybody, so no application role executes it,
`service_role` included; its only caller is 0087's postgres-owned `SECURITY DEFINER` resolver, which
reaches it as its own owner. I-04F therefore keeps exactly ONE application/server-role historical
visibility entry point, `resolve_shared_world_history_visibility_v1`. The helper also refuses any World
that is not an archived Standard World, and consults no membership at all.

```sh
npm run verify:shared-world-standard-closure:integration
```
## I-04G - Shared Material Persistence (migration 0089)

`0089_shared_world_material_persistence_v1.sql` creates the actual Shared material that every
authority built by I-04A-I-04F governs. One material is one envelope bound one-to-one to exactly one
I-04F history item in exactly one Shared World, plus exactly one normalized body in the relation its
kind structurally requires. There is no universal JSON payload, no generic content column, no owner,
admin or moderator column and no mutable audience blob: the audience of a history item is the frozen
I-04F baseline-viewer relation and its material authority is the frozen I-04F required-approver
relation, and this slice adds neither a second history model nor a second audience model.

The frozen CW2-03 section 36 vocabulary is complete in the envelope. `HUMAN_TEXT`, `HUMAN_VOICE_NOTE`,
`QANDEEL_OUTPUT` and `QANDEEL_ANALYSIS` pin their producer exactly; `EXPLICIT_DISCLOSURE` and
`WORLD_EVENT_DERIVED_MATERIAL` are RESERVED and get no producer path at all, because neither has an
authority/source contract in this repository yet and inventing one would be engineering inventing
missing Product logic. Their body form is `RESERVED`, which no body relation accepts.

**The kind-to-body binding is structural.** `body_form` is CHECK-derived from `material_kind`, the
envelope carries `UNIQUE (id, body_form)`, and each body relation pins its own form and binds BOTH
columns by composite foreign key - so a text body on a voice note is a constraint violation rather
than a defect a reviewer must catch. The bodies are separate relations because owner deletion has to
be able to DESTROY a body while the envelope, the history identity and the provenance identity survive
as non-content history; a body in a column could only be nulled, a body in its own row can be
physically removed.

The text body is a real non-empty UTF-8 body with **no invented maximum**: no frozen contract states a
Product copy limit. The voice-note body keeps an opaque immutable server-side `audio_object_ref` that
is CHECKed to be neither a public URL nor a credential - no scheme separator, no query string, no
fragment, no credential-shaped token - plus an optional transcript and an optional positive
`duration_ms`. There is no `media_type` column, because the repository has no media-type convention to
follow. I-04G builds no storage provider, upload path or storage credential.

Provenance keeps the three frozen kinds apart by one exact-shape CHECK:
`MATERIAL_DEPENDENCY` names a committed Shared source material and no context, `REASONING_DEPENDENCY`
names an opaque bounded whitespace-free server-owned context reference and no material, and
`INDEPENDENT_TARGET_TRUTH` names neither. Reasoning influence therefore cannot be stored as material
provenance by accident, and raw private prose cannot be stored in a context reference.

**A `MATERIAL_DEPENDENCY` cycle is unrepresentable, not merely refused.** Each dependency row carries
both endpoints' exact `established_at`, bound by composite foreign key to the material each names, and
CHECKs that the source's instant is strictly EARLIER than the target's. Every edge therefore strictly
increases a total order, which also makes migration 0090's recursive invalidation traversal provably
terminating.

`resolve_shared_world_material_v1` is the only function here and the only thing any application role
may execute. It CONSUMES 0087's `resolve_shared_world_history_visibility_v1` - the single authority for
which history item identities a human may see - and intersects that answer with the material bodies
that still exist. It returns renderable material only: no row at all for an item the human may not see
or whose body is gone, and no provenance source identity, private context reference, material
authority row, dependency or membership data. Every direct relation stays sealed.

```sh
npm run verify:shared-world-material-persistence:integration
```

## I-04G - Shared Material Commit Runtime and Owner Deletion (migration 0090)

`0090_shared_world_material_commit_owner_deletion_v1.sql` creates the only things that ever write the
material store, and the only thing that ever destroys a body.

A material commit is ONE transaction that produces all of this or none of it: the envelope, its
normalized body, the I-04F history item that IS its Shared identity, that item's exact original human
audience, that item's exact human material authorities, its provenance record and the durable command
that answers an equivalent retry. `clock_timestamp()` is read EXACTLY ONCE and written to
`materials.established_at`, `history_items.occurred_at`, `history_items.registered_at` and
`commit_commands.committed_at`. No caller supplies baseline viewers, an approver, an episode, a count
or an instant.

**Material authority.** Human text and voice notes carry `EXACT_HUMAN_APPROVER_SET` with the exact
human author as the only required approver - membership does not co-own material owned by another
human; every other current member is a baseline VIEWER, which is a different relation and a different
meaning. QANDEEL output and analysis derive their required approver set as the exact UNION of the human
material authorities of their `MATERIAL_DEPENDENCY` sources; it is never every World member, and a
`REASONING_DEPENDENCY` contributes nothing to it. An empty union is written explicitly as
`NO_HUMAN_APPROVAL_REQUIRED`, and missing or contradictory source authority metadata fails the commit
closed rather than being read as approval-free.

The task also admits a second contributor to that union - exact protected-human subject authorities
from an already-reviewed server-owned authority source - **if such a source exists**. In this
repository it does not: the whole I-03 chain terminates at `materialDisclosureAuthority: NOT_GRANTED`
and `provenanceDisclosure: SEALED` and produces no protected-subject authority set. Accepting one as a
parameter would be an app supplying final authority claims, so this slice derives from dependencies
alone and leaves the second contributor to the reviewed slice that first builds a real source for it.

**The QANDEEL core is unreachable and its evidence is not a clearance.** It has no `auth.uid()` and no
human author. It binds the exact I-03 operation evidence of the output it commits, and binds it to the
exact BYTES: the supplied output digest must equal the digest of the body, and the supplied readiness
reference must equal the I-03G readiness fingerprint RECOMPUTED in SQL from its own four parts, so
evidence for one output cannot be replayed for another body or World. `UNIQUE (readiness_ref)` makes
one readiness commit at most one material. I-03G froze that `READY_FOR_LATER_DELIVERY_GATES` is not
System/Safety clearance, not Launch Gate clearance and not delivery or commit permission; the evidence
relation therefore carries no system-safety, launch-gate or delivery-permission column, the migration
refuses to deploy if one appears, and no fake Safety or Launch evidence is manufactured anywhere.

**Owner deletion** is a `PRIVACY_MATERIAL_MUTATION`. The deleting human is exactly `auth.uid()`, and a
human may delete their own human-authored material as a current member, a former member or a viewer of
an archived World - `READ_ONLY_CLOSED` does not block it and it never reopens the lifecycle. It makes
reconstruction impossible rather than merely hidden: the body row is PHYSICALLY REMOVED - human text,
audio object reference and stored transcript together - and the history item transitions to the
terminal `DELETED_BY_OWNER` through the frozen I-04F revision semantics. Envelope, history identity
and provenance identity remain as non-content history.

Every Shared target that is transitively source-content-bearing through `MATERIAL_DEPENDENCY` becomes
`UNAVAILABLE` and loses its body too, because it reproduces or contains the deleted source. It is NOT
marked `DELETED_BY_OWNER` - that would falsely claim its own owner deleted it - and its dependency
identity is never erased. `REASONING_DEPENDENCY` targets are ANALYTICAL derivatives and are not erased:
legitimate prior analysis may remain historical. A history grant audit and a closed-World entitlement
audit both survive a later owner deletion, while both resolvers stop returning the source.

Every consequential mutation locks `shared_worlds FOR UPDATE` first, then material, history and
dependency rows in deterministic identity order. There is no advisory lock, table lock or process
mutex. All five primitives are executable by no application role at all, `service_role` included: this
migration grants nothing to anybody, and 0089's read-only resolver stays the one material read
boundary.

```sh
npm run verify:shared-world-material-commit-owner-deletion:integration
```

## Connected Worlds v2 - Public World Runtime

**Phase:** `I-05 - Public World Runtime` - **CLOSED / FROZEN**

The sections below, `I-05A` through `I-05C`, are the primary canonical record of the `I-05` phase.
`I-05` has no standalone document of its own: its runtime is migrations `0091`-`0099` and this is
where they are documented, so the lifecycle banner `BG-09` governs lives here. The closure itself is
recorded once, in [`docs/qandeel-canonical-backlog-v1.md`](../docs/qandeel-canonical-backlog-v1.md);
this line states the phase's current lifecycle state and nothing else.

## I-05A - Public World and Experience Foundation (migration 0091)

`0091_public_world_experience_identity_foundation_v1.sql` is the first Public World persistence in
the repository. It creates the ONE logical Public World, the audience-policy gate beside it, the
stable Public Identity a public authorship binds to, the mutable display label a public rendering
later uses, the stable Public Experience, its control authority, its immutable versions and the
append-only truth of its lifecycle transitions.

**Exactly one Public World is representable, not merely expected.** `public_world_state` is keyed on
a boolean that a CHECK pins to `true`, so the relation can hold exactly one row and a second Public
World cannot exist. Every Public object binds to the World through that same boolean by foreign key,
so "belongs to the one Public World" is a constraint rather than a convention. There is deliberately
no `public_world_id uuid`: the merged I-01A kernel's `PublicWorldRef` carries no identifier either,
because a singleton needs none, and a uuid here would be the first step towards a second one.

A `PUBLIC_EXPERIENCE` is an OBJECT inside that World, never a World. It is not a row in
`shared_worlds`, and it carries no world type, phase, birth basis, membership or governance - each of
which the migration refuses to deploy with.

**The audience policy is a gate, not identity.** `public_audience_policy_state` records the current
registered-member direction and keeps the frozen CW2-08 `SIGNED_OUT_PUBLIC_VIEW_POLICY` as
`UNRESOLVED`, which fails closed. Nothing references it by foreign key and no authority decision
reads it, so changing who may view Public World later creates no new World and alters no Experience
identity, version, manifest or fingerprint.

**The Public Identity ref is stable and opaque; the display label is not.** One Public Identity per
human in v1. `public_identity_ref <> user_id` is CHECKed, so the public ref is structurally distinct
from the private account identifier, and no relation here carries an email, phone, address,
credential or invite column - the migration refuses to deploy if one appears. Display labels are
`PSEUDONYM` or `REAL_NAME`, are deliberately NOT unique (uniqueness would invent a public namespace no
frozen contract states), assert no identity verification, and live in a relation with no foreign key
to an Experience, a version or a package - so an alias change creates no version and mutates no
manifest. Historical alias rendering is deferred, so there is no label history relation.

`EXPERIENCE_CONTROL_AUTHORITY` is a normalized `(Experience, controller)` relation rather than an
owner column, so a later reviewed multi-controller or transfer semantics is additive; I-05A invents
neither. `control_basis` is deliberately an open bounded string: no frozen contract enumerates control
bases, and pinning one here would force a later reviewed transfer to reopen this migration.

Experience Versions are immutable, ordinal within their Experience, bijective with their manifest, and
carry no semantic placement, coordinate, embedding, vitality or ranking column - semantic
interpretation binds to the exact version and belongs to I-05B. A version and a committed lifecycle
transition are append-only by TRIGGER rather than by privilege, because a privilege does not bind the
table owner.

The lifecycle vocabulary is complete - `DRAFT`, `READY_FOR_REVIEW`, `PUBLISHED`,
`ABSENT_FROM_PUBLIC_WORLD` - so I-05B and I-05C are additive. There is deliberately no trigger refusing
`PUBLISHED`: a guard a later authorized slice would have to remove is a ceiling on the roadmap rather
than an invariant of this one. PART A creates no writer at all, so it can produce no lifecycle; the
one function it owns is the append-only trigger function.

```sh
npm run verify:public-world-experience-foundation:integration
```

## I-05A - Publication Package and Authority (migration 0092)

`0092_public_experience_publication_package_authority_v1.sql` creates the IMMUTABLE PUBLICATION
PACKAGE those versions are made of: the manifest, its exact item set, the bounded PUBLIC derivative
each item carries, the SEALED internal provenance that says where each item came from, the exact
content rightsholder set derived from that provenance, and the manifest-bound human approvals. It
creates no writer; every primitive is migration 0093.

**The public payload and the source provenance are different relations, physically.** A Public
Experience stores a bounded public derivative, not a live pointer into its source: publication never
creates navigation back into a source World, Session, omitted material or future source update. So
`publication_package_manifest_items` and `public_experience_text_derivative_bodies` carry the payload
and the public classification and NO source identifier of any kind - no Session, turn, conversational
unit, Shared World, Shared material or history item - while
`publication_package_item_provenance` carries the exact source and is sealed against every application
role. That is provenance truth without provenance disclosure.

The derivative is a SNAPSHOT: the body row holds its own bytes, and no foreign key, trigger, rule or
view connects it to a source, so no later source update can rewrite it. There is no maximum length,
because no frozen contract states a Product copy limit.

**Reserved body kinds have no producer, and none is faked.** `public_body_form` admits `PUBLIC_TEXT`,
`PUBLIC_VOICE` and `RESERVED`; only `PUBLIC_TEXT` has a body relation. There is no durable Personal
voice or call source in this repository at all - `conversation_units.source_modality` is CHECK-pinned
to `TEXT` and no audio object exists anywhere in the Personal schema. A Shared `HUMAN_VOICE_NOTE` does
have a durable `audio_object_ref`, but that is an opaque server-side handle I-04G left for a future
reviewed media boundary; copying it into a public row would put a hidden source identifier in the
public payload and turn the derivative into a live pointer into private storage. A public voice
derivative therefore needs a reviewed public media boundary that mints a public object reference, and
building one here would be engineering inventing missing Product logic.

`REPLAY_ARTIFACT` is reserved as a source class with no identifier to bind: no Replay runtime exists.

**An item whose source authority is unresolved is UNREPRESENTABLE inside a package.**
`publication_package_item_authority` admits only `RESOLVED_EXACT_HUMAN_REQUIREMENT` and
`RESOLVED_NO_HUMAN_REQUIREMENT`. This is not reinterpreting unresolved as zero approvers: "we cannot
compute the requirement" and "we computed it and there is none" stay different facts, the second is
written only when the source state explicitly proves it, and the first cannot enter a package at all.
The unresolved state is deliberately not re-represented here - it is a property of the SOURCE and
already has exactly one canonical home in I-04G's `shared_world_material_historical_authority`, and a
second copy in the Public domain could drift from it. The representation stays additive: a later
reviewed protected-human subject-authority resolver moves the SOURCE row forward and the same material
becomes packageable with no change here.

`publication_manifest_required_approvers` is the `CONTENT_RIGHTSHOLDER_SET` and
`public_experience_controllers` is the `EXPERIENCE_CONTROL_AUTHORITY`. They are different relations
with no foreign key between them in either direction. An approval binds its approver into the DERIVED
required set by composite foreign key, exactly as the frozen I-04F history package does, so recording
an approval by a human the exact manifest does not require is structurally impossible however the row
is produced.

```sh
npm run verify:public-experience-publication-authority:integration
```

## I-05A - Draft / Approval / READY_FOR_REVIEW Runtime (migration 0093)

`0093_public_experience_review_ready_runtime_v1.sql` creates the only things that ever write any of
it. It can produce `DRAFT` and `READY_FOR_REVIEW` and nothing else: no primitive writes `PUBLISHED` or
`ABSENT_FROM_PUBLIC_WORLD`, no primitive creates a public serving surface, and no resolver here is
reachable by any public audience. Draft and review are not publication.

**Source-access authority is proven before any Shared body is copied.** Content publication authority
is not source-access authority: a rightsholder approving the widening of THEIR material says nothing
about whether the human assembling the package was ever entitled to see it. So for every selected
`SHARED_WORLD` item, preparation requires the initiating human to be CURRENTLY entitled to view that
exact history item, and only then reads the body. The entitlement question is not re-implemented here
— it consumes the canonical I-04F entry point `resolve_shared_world_history_visibility_v1`, which
already owns the whole meaning: the ACTIVE union of membership-period visibility and explicit history
grants, the `READ_ONLY_CLOSED` delegation to the exact frozen closure entitlement, the requirement of
an open episode, availability dominating every basis, and a truthful EMPTY answer rather than a
distinguishable error for a human with no standing. The refusal uses the same bounded class a
NONEXISTENT source gets, and runs before the kind, availability and authority checks, so nothing in
the error surface reveals whether a guessed identifier is real.

This is a different right from approval, in both directions. A former member whose material authority
survived their departure may still approve their own included material — and may still not use
preparation as a backdoor to retrieve it.

**The canonical Public mutation lock order** is the Public World singleton, then the exact Experience,
then the exact manifest, then `shared_worlds`, then `shared_world_materials`, then
`shared_world_history_items`, then `conversation_units` — each by id — then the rows it writes. That
order is not free: every I-04 consequential mutation that can change what a human may see (leave,
removal, rejoin, a history grant, Standard closure, owner deletion) locks `shared_worlds` FIRST, then
materials by id, then history items by id. This migration takes the SAME relative order, so the two
domains queue behind each other and can never form a cycle — I-04 never takes a Public lock, so no
Public lock can be the second edge of one. Holding the Shared World row is what stops the
source-view answer from going stale between resolution and the copy. Public source locks are SHARE
locks throughout: Public reads Shared truth and never writes it.

The two Public Identity primitives deliberately take no singleton lock - they touch one identity's own
rows, and serializing every display-label change in the product behind one global row would be a
bottleneck with no correctness benefit.

**One authority derivation, shared by preparation, approval and the READY commit.**
`derive_public_publication_authority_v1` recomputes from CURRENT state that every included source is
still available at the exact captured revision, that none carries unresolved additional human
authority, that the source authority metadata agrees in both directions, the exact
`CONTENT_RIGHTSHOLDER_SET`, and the `AUTHORITY_REQUEST_FINGERPRINT`. It fails closed rather than
returning a partial answer, and missing metadata is never an empty requirement.

The fingerprint binds the INTENDED PROTECTED ACTION, the target Public World, the Public World
audience class, the privacy/ownership readiness, the exact Experience, the exact prospective version,
the exact manifest, the exact publisher identity, the exact source scope, the exact derived
rightsholder set and the Public World authority snapshot version. It is DERIVED and never supplied, so
it is not a bearer token: it cannot authorize another package, Experience, version, source or
audience. It deliberately does NOT bind `PUBLIC_AUDIENCE_POLICY`, because who may currently view
Public World is a gate rather than the identity of a package.

**The action it binds is `PUBLISH_TO_PUBLIC_WORLD`, not the command that ran.** Preparing a package is
`PREPARE_PUBLICATION`, it lives in `publication_package_prepare_commands.command_action` with its own
request-reference namespace, and it is explicitly not audience expansion. What a rightsholder consents
to when they approve an exact immutable package is the future publication of that package, so that is
what `publication_package_manifest_versions.intended_publication_action` records and what their
approval is bound to. A frozen authority decision is request-bound and may not be replayed for a
different action, which is precisely why I-05B can revalidate THIS approval before executing
`PUBLISHED` instead of having to collect every human's consent a second time — and why a preparation
request reference can never read as a publication consent token.

Binding the future action changes nothing about what I-05A does: committing `READY_FOR_REVIEW`
performs no publication, widens no audience and creates no public visibility. I-05B must still
revalidate the exact manifest-bound authority, the EFFECTIVE approval state — a later reviewed
withdrawal or supersession object composes beside the append-only approval evidence, which I-05A
freezes nothing against — and the Safety, Launch and entitlement gates this slice evaluates none of.

**Source adapters.** `MY_WORLD` binds `conversation_units` - the committed Conversational Unit of
migration 0064, append-only for every role - and the actor must own it exactly. A `USER` unit is human
material whose exact owning human is the content authority; an `ASSISTANT` unit is Personal QANDEEL
analysis and FAILS CLOSED, because no reviewed server-owned producer of a protected-human subject
authority exists in this repository and accepting one from the caller would be exactly the
app-supplied authority claim the frozen contract forbids. `SHARED_WORLD` binds the exact I-04G
material, its exact I-04F history item and its exact availability revision, and takes I-04G's EXACT
material authority set for the exact included item. World membership contributes nothing: a human
appears in the rightsholder set only because material whose authority is theirs is actually in this
package, and a FORMER member whose material authority survived their departure may approve their own
included material without regaining any Shared browsing, because no primitive here reads membership at
all.

The public derivative is the exact committed source text. Sub-item portion selection is deliberately
not invented: a publisher selects which committed units to include, and the public body is provably a
faithful copy of authorized source rather than free text a caller could substitute for it. Item order
is derived canonically from the source scope, so the same selection always produces the same package.

**Committing `READY_FOR_REVIEW`** requires the exact controller, the Experience's CURRENT version (a
newer preparation stales the attempt), the complete derived approval set, and every approval still
carrying the currently derived fingerprint. A controller cannot substitute for a missing content
approval, and an approval grants no Experience control.

Every consequential primitive is postgres-owned, `SECURITY DEFINER`, `VOLATILE`, search_path-pinned and
executable by NO application role: the frozen CW2-08 Launch Gate precondition that would make any of
them reachable is unimplemented, so granting EXECUTE now would be manufacturing a launch decision
I-05A has no authority to make. The one read boundary, `resolve_public_experience_review_v1`, answers
the exact controller and nobody else, returns zero rows to anyone else, discloses no account
identifier or contact endpoint and never reads sealed provenance. It is not the Public World serving
resolver; I-05B creates that.

```sh
npm run verify:public-experience-review-ready-runtime:integration
```

## I-05B - Public Publication, Semantic Presence and Public Runtime v1 (migrations 0094-0097)

I-05B is the additive runtime layer above the frozen I-05A foundation. It owns: the effective state
of a historical approval, the ONE `READY_FOR_REVIEW -> PUBLISHED` transition, the canonical
`PUBLIC_VISIBILITY_STATE`, the Public World serving resolver, semantic interpretation bound to the
exact version with publisher correction, Public discussion and replies, `Public QANDEEL`, vitality,
and the search / lens / panel projections. Migrations 0091-0093 are byte-identical; every slice pins
them and their frozen I-04 / 0064 inputs by content.

**What stays non-public and sealed.** Sealed provenance, every account identifier, contact
endpoint, Shared World, Session, material, history item and storage handle. No I-05B relation
references `publication_package_item_provenance`, no resolver reads it, and every result column of
every Public read boundary is checked against a disclosure ban in the migration, in the verifier and
in the static contract.

**What I-05B does NOT own and leaves explicitly open.** `I-05C` owns deletion, complete public
disappearance, final source-unavailability handling, the full I-05 race matrix and I-05 closure: no
I-05B function can write `ABSENT_FROM_PUBLIC_WORLD`, and the visibility model is built so a later
non-serving lifecycle or an additional gate composed into the ONE derivation turns every surface dark
without rewriting any immutable record. A successor package for an Experience that is already
`READY_FOR_REVIEW` or `PUBLISHED` is not reachable: the frozen 0093 preparation admits `DRAFT` only,
and I-05B neither duplicates it nor invents a re-preparation path. A withdrawal recorded AFTER a
publication is durable truth whose public consequence I-05C decides; I-05B records it and does not
silently act on it. I-05 is not closed.

**The CW2-08 Safety / Launch / entitlement dependency.** No executable canonical runtime for System /
Safety policy, the Launch Gate or commercial entitlement exists in this repository, so the publish
boundary consumes ONE seam, `resolve_public_publication_prerequisites_v1`, whose only answer today is
`NOT_EVALUATED`, and requires exactly `CLEARED` from it. Production publication therefore fails closed
on `PUBLIC_EXPERIENCE_LAUNCH_PREREQUISITE_UNRESOLVED` even when every authority gate is satisfied,
and no permissive constant, launch-ready row or application-role grant exists to make a test reach
`PUBLISHED`. The verifiers reach it only by replacing the seam body inside a transaction they roll
back, or inside a committed race section that restores the production body and proves the
restoration byte for byte. A later reviewed CW2-08 slice replaces the seam with the real gate and
nothing in the publish boundary changes. The seam is evaluated LAST, after every authority gate, so a
refused publication is refused for the true reason.

### I-05B - Effective approval state (migration 0094)

`0094_public_publication_effective_approval_state_v1.sql` composes beside the immutable 0092
approval evidence without touching it. The existence of an approval row is NOT perpetual consent.
Effective state is DERIVED by `derive_publication_approval_effective_state_v1` from three immutable
facts and one append-only act: `WITHDRAWN` when a withdrawal event exists (a human act dominates),
`SUPERSEDED` when the approval's manifest is no longer the Experience's current version's manifest (a
later preparation replaced the package; the approval binds the old manifest by foreign key and can
never float forward), `EFFECTIVE` otherwise. `derive_publication_manifest_effective_approvals_v1`
walks the DERIVED required set and reports `MISSING` for a required human who never approved.

`withdraw_publication_approval_v1` requires the exact historical rightsholder the approval represents
- `auth.uid()` compared with the immutable `approver_user_id` - and reads no Shared membership, no
controller row and no Public Identity: current membership is not rightsholder authority, control is
not consent, and a FORMER Shared member withdraws her own consent without regaining any browsing. A
withdrawal by anyone else, and a guessed identifier, receive ONE bounded class. The event is
append-only for every role, one per approval, and bound to ONE exact approval - its id, its manifest
and its approver, all read from the same immutable row - through one composite foreign key onto an
additive candidate key `(id, manifest_version_id, approver_user_id)` that 0094 adds to the frozen
approval table (a constraint; no row is touched and migration 0092 is not edited). Two independent
foreign keys would have let approval A's id travel with approval B's `(manifest, approver)` pair and
made the derivation report A as withdrawn while the row named B; the verifier proves that cross-pair
structurally unrepresentable for the event and the command, and proves the weakening back into two
independent keys is refused. Withdrawal takes the canonical Public lock prefix so it serializes with
publication. Everything is executable by no application role.

The frozen 0093 READY commit counts historical approval rows and is deliberately NOT the publication
gate: the verifier proves READY still commits after a withdrawal, which is exactly why 0095 must
re-read effective state at publish time.

```sh
npm run verify:public-publication-effective-approval-state:integration
```

### I-05B - Publication, canonical visibility and serving (migration 0095)

`0095_public_experience_publication_visibility_serving_v1.sql` creates the ONE protected transition
`publish_public_experience_v1`. A READY snapshot is trusted for nothing: under the canonical lock
order (singleton, Experience, manifest, `shared_worlds`, materials, history items, `conversation_units`)
it revalidates, in order, the exact controller (one class with a nonexistent Experience), lifecycle
`READY_FOR_REVIEW` and nothing else, the exact version - current, and the one the canonical READY
transition committed - the exact manifest of this Experience, current Shared visibility for the
PUBLISHING human through `resolve_shared_world_history_visibility_v1` (refused with the nonexistent-
source class), Personal ownership, the ONE I-05A authority derivation, the stored required set, every
required approval currently `EFFECTIVE` through the ONE 0094 derivation (`MISSING`, `WITHDRAWN` and
`SUPERSEDED` refuse; a different bound fingerprint is stale), the READY commit's own recorded
fingerprint, and LAST the CW2-08 prerequisite seam. Then, in one transaction: lifecycle `PUBLISHED`,
an immutable publication record naming the exact version, manifest, fingerprint and clearance basis,
the append-only transition, the durable command. No failure leaves anything partial.

The record and the command bind version, Experience and manifest as ONE exact version row: one
composite foreign key onto an additive candidate key `(id, experience_id, package_manifest_version_id)`
that 0095 adds to the frozen version relation (a constraint; migration 0091 is not edited). A record
naming version V1 beside the manifest of V2 of the same Experience is therefore structurally
unrepresentable - two independent keys would have admitted it - and the version's ordinal is read
from the bound version row, never duplicated into the record. The verifier proves the mismatched pair
refused for both relations and the weakening back into independent keys refused.

**Canonical `PUBLIC_VISIBILITY_STATE`.** `resolve_public_visibility_state_v1` is the ONE serving
truth: `PUBLICLY_VISIBLE` only when the lifecycle is `PUBLISHED`, an immutable publication record
exists, the recorded version is the Experience's CURRENT version and its manifest is the recorded
manifest. Everything else - `DRAFT`, `READY_FOR_REVIEW`, a missing record, a moved pointer, a later
non-serving lifecycle, an identifier that names nothing - is ONE state, `NOT_PUBLICLY_VISIBLE`. Raw
lifecycle is never the serving truth, and no consumer tests a lifecycle string for itself.
`resolve_public_audience_admission_v1` is the separate VIEWER gate over the frozen 0091 policy: a
signed-out viewer is admitted only when the frozen requirement is resolved `ALLOWED` (it is
`UNRESOLVED`, so it is not); a registered viewer must be a real account.

**The ONE serving resolver** `resolve_public_experience_serving_v1` composes both gates and returns
the bounded public derivative in package order with the publisher's stable ref and CURRENT label. It
returns zero rows for nonexistent, `DRAFT`, `READY_FOR_REVIEW`, moved-pointer and not-admitted alike,
never reads sealed provenance, and is service_role-executable alone, following the frozen narrow
resolver precedent; every table stays deny-by-default and every other function is internal.

```sh
npm run verify:public-experience-publication-visibility-serving:integration
```

### I-05B - Semantic placement, discussion and Public QANDEEL (migration 0096)

`0096_public_semantic_placement_discussion_qandeel_v1.sql` binds semantic interpretation - a lens key
and a bounded semantic label - by composite foreign key to ONE exact immutable version of ONE exact
Experience. Publisher correction is ADDITIVE and AUDITABLE: every placement row is append-only, a
correction is the next `placement_revision` for the same version, and the current-effective
interpretation is the highest revision. `record_public_experience_semantic_placement_v1` requires the
exact controller and writes a placement row and its command and nothing else - the verifier snapshots
every version, package, body, provenance, approval, control, publication and lifecycle row before and
after a correction and proves them identical. The descriptor set is deliberately minimal: no
coordinate, embedding or ranking is invented; a later reviewed spatial model composes beside it by the
same version key. A correction that would need a different public payload is not a correction; it is
a new package through the frozen preparation path.

**Discussion** authority is its own authority. `post_public_discussion_v1` needs an authenticated
human, their own stable Public Identity (resolved, never supplied) and a target the canonical
visibility truth serves to an admitted viewer; it requires no control, grants none, reads no approval,
and a controller posts on the same terms as anyone else. A post binds the exact version that was
visible when it was made; a reply binds a parent of the SAME Experience by composite foreign key.
`DRAFT`, `READY_FOR_REVIEW`, nonexistent and missing-parent targets receive ONE bounded class. Posts
are ordered by a per-Experience ordinal derived under the Experience lock and are append-only here.

**Public QANDEEL** is machine state: `record_public_qandeel_response_v1` derives no human from
`auth.uid()`, its relation carries no author, account or approver column, it binds the visible
version, an optional reply target and the consumed posts of the same Experience, and it records a
context fingerprint over PUBLIC-domain identities only - Experience, version, manifest, current
placement revision, reply target, consumed posts - recomputed byte for byte by the verifier. It
creates no consent, no control and no rightsholder authority. Three service_role resolvers serve
placement, discussion and responses; each composes both canonical gates.

**Exact-version closure.** Every post and response binds the exact version it was made against, and
that binding is what is served: the discussion and Public QANDEEL resolvers return rows bound to the
CURRENTLY visible version only, a reply targets a post of the visible version, and Public QANDEEL
replies to and consumes posts of the visible version only - a superseded version's conversation is
never silently served, extended or consumed as the current version's. What a later reviewed successor
publication does with earlier conversation is that slice's decision; I-05B chooses no Experience-wide
policy. The verifier proves it against a simulated successor version with real V1 history behind it
(a verifier-only simulation, rolled back): V1 rows are not served, replied to or consumed as V2's, and
V2 conversation through the same writers is.

```sh
npm run verify:public-semantic-placement-discussion-andeel:integration
```

### I-05B - Vitality and search / lens / panel projections (migration 0097)

`0097_public_vitality_search_lens_panel_projections_v1.sql` creates derived state that is rebuilt and
never trusted. `recompute_public_experience_vitality_v1` counts the public discussion and Public
QANDEEL activity bound TO the visible version - a superseded version's activity is its own history,
never the current version's heat - and writes only when the canonical answer differs from what is
stored (`VITALITY_UNCHANGED` otherwise); for a non-visible target it writes nothing. The verifier
proves, against a simulated successor version, that vitality computed for V2 counts none of V1's
activity and that the V1 row is never served as V2's.
`rebuild_public_experience_projection_v1` builds the search document from the public derivative
bodies of the visible manifest in package order plus the current semantic label, with the `simple`
text-search configuration (no ranking policy is invented), and DELETES the projection of an
Experience that is not publicly visible, so no projection outlives the visibility it was derived from.

Every read path - `resolve_public_experience_vitality_v1`, `search_public_experiences_v1`,
`resolve_public_lens_v1`, `resolve_public_panel_v1` - composes the ONE visibility derivation with the
admission gate again and serves a stored row only while it describes the CURRENTLY visible version, so
a stale projection or a planted vitality row is never an independent source of truth and can never
make an invisible Experience visible. Display labels are joined live, never copied. A later reviewed
slice that ends public presence turns every read dark through the ONE derivation and clears the
projection on the next rebuild without rewriting any historical post, response or placement.

```sh
npm run verify:public-vitality-search-lens-panel-projections:integration
```


## I-05C - Public Disappearance, Source-Loss Enforcement and I-05 Closure v1 (migrations 0098-0099)

I-05C is the final implementation slice of `I-05 - Public World Runtime`. It owns everything I-05A and
I-05B deliberately deferred: explicit removal from the Public World, complete public disappearance,
the final post-publication consequences of rightsholder withdrawal and source unavailability, the
remaining I-05 race matrix, and I-05 implementation closure. It is additive: migrations 0091-0097 are
byte-identical, every I-05C contract pins them by content, and the only two statements that touch a
frozen relation are additive candidate keys that touch no row.

**The one invariant.** If an exact published Public Experience ceases to be legitimately public for
any I-05C-governed reason, every Public World consumer stops exposing it IMMEDIATELY through canonical
serving truth - not after a projection rebuild, a queue, a cron, a cleanup job or a lifecycle
reconciliation pass. That is why the slice is two migrations and in this order: `0098` is pure
derivation and writes no row anywhere, and `0099` is the durable convergence that follows. Privacy
therefore cannot depend on the convergence, and the split is the proof rather than the claim - after
0098 alone a withdrawn approval or a lost source already turns every surface dark, and 0099 does not
yet exist.

### I-05C - Continuing public eligibility and canonical visibility closure (migration 0098)

`0098_public_continuing_eligibility_visibility_closure_v1.sql` creates ONE derivation,
`derive_public_continuing_eligibility_v1`, and replaces the canonical visibility derivation additively
through `CREATE OR REPLACE` - the repository forward method - with the identical signature and the
identical five result columns, so migration 0095 is not edited and every frozen consumer keeps reading
the same shape. It creates no table, no trigger, no index and no policy, writes no row, grants nothing,
and cannot write `ABSENT_FROM_PUBLIC_WORLD`.

**CONTINUING PUBLIC ELIGIBILITY invents no rule.** It re-asks, of CURRENT state and over the exact
immutable package the publication record names, exactly the gates migration 0095 asked before it
allowed the publication:

1. the frozen I-05B publication binding - lifecycle `PUBLISHED`, an immutable publication record, the
   recorded version is the CURRENT version and its manifest is the recorded manifest;
2. every required approval currently `EFFECTIVE` through the ONE 0094 derivation, each still bound to
   the fingerprint the publication recorded - `MISSING`, `WITHDRAWN` and `SUPERSEDED` each refuse;
3. every included source still available at the exact captured revision with resolved authority and
   non-contradictory metadata, through the ONE I-05A derivation;
4. the derived `CONTENT_RIGHTSHOLDER_SET` still equal to the stored one.

All four are properties of the PACKAGE. No actor reaches the derivation - not the viewer, not the
controller, not the publisher, and no `auth.uid()` - so continuing eligibility is a property of the
EXPERIENCE rather than of whoever happens to be reading it. Current Shared membership is never a proxy
for source access or for rightsholder authority, and the derivation reads no membership episode, no
history grant, no closed-World entitlement and no Experience control at all.

**Source AVAILABILITY is a continuing condition; actor source ACCESS is not.** The frozen runtime asks
an actor question of a similar shape, and this derivation is deliberately not it. Migration 0095 gate 6
is labelled `CURRENT SOURCE ACCESS FOR THE PUBLISHING HUMAN`: at the consequential instant of
publication it asks whether `auth.uid()` may still SEE each included Shared history item, through the
canonical I-04F entry point `resolve_shared_world_history_visibility_v1`. That is an actor gate on an
operation, and it remains exactly where it is. It is **not** re-asked afterwards. A publisher who later
leaves the Shared World, is removed from it, or falls outside a closed-view entitlement loses BROWSING;
the source they published is untouched - still `AVAILABLE`, still at the captured availability revision,
still the exact bytes the package digested. Letting one human's later browsing status delete everyone
else's Public view would be new Product policy, and no frozen contract states it: 0095 scopes that call
to that instant, and nothing in 0091-0097 re-asks it. Inferring a perpetual rule from a publish-time
gate is precisely the inference that is not available.

What genuinely belongs here is source availability and INTEGRITY, and step 3 is already exactly that
truth, actor-free: the ONE I-05A derivation refuses when an included Shared history item is no longer
`AVAILABLE` or its availability revision moved, when the Shared body is gone or its bytes no longer
match the captured digest, and when the Personal committed unit is gone, is owned by someone other than
the captured owner, or no longer digests to the captured value. Owner deletion - the canonical I-04G act
that really does take a source away - moves the item to `DELETED_BY_OWNER` and bumps the revision, so it
fails closed there, for the reason that is actually true. The migration refuses at DEPLOY time if the
continuing derivation ever asks the actor question, and `verify-migration-0098.mjs` proves both halves
live: a publisher stripped of Shared browsing leaves the publication served in full, and the same
fixture in the same state goes dark the moment the source really becomes unavailable.

**What it deliberately does not re-check, and why.** Not the CURRENT authority request fingerprint
against the published one. Every input of that fingerprint is immutable for a published package except
two: the derived rightsholder set, which step 4 compares exactly, and `authoritySnapshot`, the Public
World envelope version. Migration 0092 states what that version is for in as many words - a later
reviewed change to the Public World envelope stales an IN-FLIGHT package instead of silently applying
to it. Turning it into a retraction of every already-published Experience would be a new Product
policy, and I-05C invents none.

**Controller authority is not a continuing-eligibility condition, and that is a finding.** Nothing in
migrations 0091-0097 can remove, transfer or revoke a controller row: `create_public_experience_draft_v1`
is the ONLY writer of `public_experience_controllers` in the repository and there is no counterpart.
Controller loss therefore has no canonical producer, the frozen contracts say only that control decides
who may ISSUE a control action, and I-05C does not invent a consequence for an event the repository
cannot produce. Control is not content consent (CW2-04 D8), and this derivation keeps them apart by
never reading control.

**Fail closed, disclose nothing.** The derivation answers `ELIGIBLE` or `INELIGIBLE` for any non-null
identifier, including one that names nothing, and never raises for a target it cannot find. The two
frozen derivations it consumes DO raise, so each call is wrapped and every raise becomes an
`INELIGIBLE` answer: the source class for the frozen `P0002`, the authority class for anything else.
Its `ineligibility_class` is a bounded INTERNAL vocabulary of five values - `NOT_PUBLISHED`,
`PUBLICATION_BINDING_INVALID`, `REQUIRED_APPROVAL_NOT_EFFECTIVE`, `PUBLISHED_SOURCE_NOT_AVAILABLE`,
`PUBLICATION_AUTHORITY_INVALIDATED` - none of which names a source, a World, a Session, a human, a
revision or a digest, and none of which ever reaches a Public surface.

**Canonical visibility keeps its shape and its silence.** `resolve_public_visibility_state_v1` remains
the ONE Public visibility truth and still answers exactly two states, so nonexistent, `DRAFT`,
`READY_FOR_REVIEW`, never-published, `ABSENT_FROM_PUBLIC_WORLD`, source-unavailable, consent-withdrawn,
authority-invalidated and audience-not-admitted all remain ONE bounded non-serving class outwardly. It
still reads no viewing policy - the visibility of the OBJECT and the admission of the VIEWER are
different gates - and it depends on no projection, so there is no cycle in which a projection's own
write eligibility could decide whether the projection is servable. `PUBLISHED` is now necessary and no
longer sufficient.

**The complete-disappearance consumer list.** Every outward Public World surface reads that ONE
derivation and goes dark together: `resolve_public_experience_serving_v1`,
`resolve_public_experience_semantic_placement_v1`, `resolve_public_discussion_v1`,
`resolve_public_qandeel_responses_v1`, `resolve_public_experience_vitality_v1`,
`search_public_experiences_v1`, `resolve_public_lens_v1` and `resolve_public_panel_v1`. The verifier
holds that census against the live catalog, so a NEW outward Public resolver that bypassed visibility
could not hide from it. Every public WRITE path revalidates the same truth at execution time under its
own lock: `post_public_discussion_v1` and `record_public_qandeel_response_v1` hold the Experience row
`FOR UPDATE`, and `recompute_public_experience_vitality_v1` and
`rebuild_public_experience_projection_v1` hold it `FOR SHARE`. A stale projection row or a planted
vitality row is never an independent source of truth: the frozen readers serve a stored row only while
it describes the CURRENTLY visible version, and a rebuild deletes the projection of an Experience that
is not publicly visible.

```sh
npm run verify:public-continuing-eligibility-visibility-closure:integration
```

### I-05C - Public Experience disappearance runtime (migration 0099)

`0099_public_experience_disappearance_runtime_v1.sql` is the durable convergence. Everything in it runs
AFTER canonical truth has already gone dark; what it adds is that the lifecycle stops CLAIMING
`PUBLISHED`, that the disappearance is auditable, and that the one derived relation retaining a copy of
the public text stops retaining it. It introduces no scheduler, daemon, queue, webhook or cross-service
event system: the reconciliation is a DB-owned deterministic primitive in the exact shape the frozen
0097 derived-state writers already use.

**The ONE controlled path.** `apply_public_experience_disappearance_v1` is the only thing in the
repository that writes `ABSENT_FROM_PUBLIC_WORLD`. Both consequential primitives delegate to it and
contain no lifecycle assignment of their own. It reads the exact version and manifest that disappear
FROM the immutable publication record rather than from a parameter, refuses any predecessor state but
`PUBLISHED` bound to its own current version, appends the transition to the frozen 0091 append-only
lifecycle truth on ONE database-owned instant, writes the sealed evidence, and deletes the derived
search / lens projection as defense in depth. No I-05C function writes a serving lifecycle at all, so
nothing here reactivates an absent Experience; the frozen 0093 preparation admits `DRAFT` alone, so an
absent Experience reaches no successor package either. Whether a reviewed republication path should
exist is a question migrations 0091-0097 do not answer, and I-05C does not answer it by accident:
absence is terminal here. There is deliberately no trigger refusing the value schema-wide - a guard a
later authorized slice would have to remove is a ceiling on the roadmap - and none is needed: the
application roles hold no privilege at all on `public_experiences`, which keeps row security on with
zero policies, and every primitive here is executable by none of them.

**Authorized removal.** `remove_public_experience_from_public_world_v1` derives the removing human from
`auth.uid()` and requires EXPERIENCE CONTROL AUTHORITY over the exact Experience. There is no
controller, actor, authority, basis or force parameter, and current Shared membership is never
consulted: a content rightsholder who is not a controller cannot remove, and a controller who is not a
rightsholder can, because removing your own Public Experience is a container act. A stranger, a
non-controller and a nonexistent Experience receive ONE bounded class; a command identity reused
against a different target is refused before anything about that target is read, so idempotency keys
cannot probe either. The caller names the exact published version and the manifest is read from the
record, so the command row binds ONE exact publication. A `DRAFT` and a `READY_FOR_REVIEW` Experience
were never in the Public World, so there is nothing to remove from it and both are refused. A repeated
legitimate removal converges: the same command identity replays its committed answer, and a fresh
command against an already-absent Experience answers `ALREADY_ABSENT`.

**Deterministic reconciliation.** `reconcile_public_experience_disappearance_v1` is machine state - no
`auth.uid()`, no human, no control read - that asks the ONE continuing-eligibility truth under the
canonical locks and converges the lifecycle to match an answer that was already true before it ran.
Its outcomes are bounded and deterministic for the same database state: `DISAPPEARANCE_CONVERGED`,
`STILL_ELIGIBLE`, `ALREADY_ABSENT` and `NOT_APPLICABLE`.

**One vocabulary, no translation layer.** `disappearance_basis` is the authorized act plus the three
convergeable ineligibility classes, spelled identically to 0098 so the reconciliation passes the class
straight through: `AUTHORIZED_CONTROLLER_REMOVAL`, `REQUIRED_APPROVAL_NOT_EFFECTIVE`,
`PUBLISHED_SOURCE_NOT_AVAILABLE`, `PUBLICATION_AUTHORITY_INVALIDATED`. `PUBLICATION_BINDING_INVALID` is
deliberately NOT a basis: a `PUBLISHED` Experience whose binding does not hold is contradictory state
rather than a disappearance cause, no canonical primitive can produce it, and serving is already dark
for it - so the reconciliation reports `NOT_APPLICABLE` and writes nothing rather than inventing a
reason. Convergence never rewrites a recorded basis: the first cause is the one the audit keeps.

**Retained sealed evidence, and nothing erased.** Disappearance is zero public exposure, not a pretence
that the event never happened internally. The version, the manifest, the items, the public bodies, the
sealed provenance, the per-item authority, the required approver set, the approvals, the withdrawals,
the publication record, every earlier lifecycle transition and the internal discussion, placement and
Public QANDEEL history all survive exactly as they were, and the verifier snapshots every one of them
before and after and proves them identical. The ONE derived row removed is the search / lens
projection, for the same reason the frozen 0097 rebuild removes it; vitality is left exactly as 0097
leaves it - two counts and an instant, servable only for a visible version, carrying no public content.
The disappearance record itself is append-only for every role including the table owner, one per
Experience, sealed, and carries no cause detail, no free text and no source identifier. It is readable
only through `resolve_public_experience_disappearance_audit_v1`, which is INTERNAL: reading why an
Experience disappeared is a private cause, so there is no Public or ordinary-role disappearance surface
at all.

**Exact bindings.** Both relations bind ONE exact publication row - Experience, published version and
published manifest read from the same immutable record - through one composite restrictive foreign key
onto an additive candidate key `(experience_id, published_experience_version_id,
published_manifest_version_id)` that 0099 adds to the frozen 0095 record. Two independent keys would
have admitted a disappearance naming version V1 beside the manifest of V2, or a record for an
Experience that never published; the verifier proves both unrepresentable and proves the weakening back
into independent keys refused AND able to admit exactly what the exact binding refuses.

**Lock order.** Both primitives take a PREFIX of the canonical Public order migrations 0093 and 0095
established - `public_world_state FOR UPDATE`, then `public_experiences FOR UPDATE`, then for the
reconciliation the exact manifest `FOR SHARE` and the exact sources in the frozen I-04 order
(`shared_worlds`, `shared_world_materials`, `shared_world_history_items`, `conversation_units`, all
`FOR SHARE`) - and neither takes anything in a different relative order, so a removal, a
reconciliation, a publication and a withdrawal queue behind one another and can never cycle. The
removal consults no source and takes no source lock; the reconciliation consults every source through
continuing eligibility and holds them while it decides AND while it writes, so the eligibility answer
cannot go stale between the decision and the transition. No advisory lock, table lock, `TRUNCATE` or
process mutex exists anywhere in I-05C.

```sh
npm run verify:public-experience-disappearance-runtime:integration
```

### I-05C - the proven race matrix

Both orderings, and true concurrency on two connections with database-enforced wait bounds, are proven
on real PostgreSQL. Publication versus withdrawal in both orders, publication versus a competing
preparation, duplicate publication and publication versus source deletion were already proven by the
I-05B 0095 verifier and remain proven there, with one behaviour now different: a withdrawal that
commits after a publication no longer leaves the publication visible. I-05C adds: withdrawal versus a
public discussion write; source loss versus a Public QANDEEL write in both orderings; a projection
rebuild that BEGAN before the disappearance and cannot commit a newly servable stale result after it;
publication completion versus disappearance enforcement; duplicate removal from two connections;
removal versus withdrawal; reconciliation versus removal, where two independent ineligibility reasons
converge on ONE absent result; and removal versus a public write. Every one resolves as one operation
winning while the other safely refuses, or both converging to the same canonical state, or a later
operation observing and respecting the earlier committed state. No test expects a deadlock, and none
occurs.

One race resolves by design rather than by blocking, and the verifier proves the honest outcome: the
frozen 0096 writers take the Experience row and no Shared lock, because they consume no source, so a
public write that commits before an owner deletion commits does land internally. It is served to
nobody - every read path re-evaluates canonical visibility - which is exactly the frozen model: rows
may remain internally where audit requires it, but they become unservable.

### I-05C - CW2-08 status and I-05 closure

The CW2-08 Safety / Launch Gate / commercial-entitlement prerequisite is UNCHANGED and still has no
executable canonical runtime in this repository. `resolve_public_publication_prerequisites_v1` still
answers only `NOT_EVALUATED`, the publish boundary still requires exactly `CLEARED`, and production
publication therefore still fails closed on `PUBLIC_EXPERIENCE_LAUNCH_PREREQUISITE_UNRESOLVED` even
when every authority gate is satisfied. `SIGNED_OUT_PUBLIC_VIEW_POLICY` is still `UNRESOLVED`, so the
signed-out audience is still not admitted. I-05C manufactures no launch readiness: it adds no
permissive constant, no launch-ready row and no application-role grant, and its verifiers reach
`PUBLISHED` only by replacing the seam inside a transaction they roll back or inside a committed
section that restores the production body and proves the restoration byte for byte.

`I-05` implementation is complete: 0091-0099 leave no Public World capability that I-05A, I-05B or
I-05C deferred to a later slice. The repository's own governance precedent permits that closure while
the external prerequisite remains fail-closed - the I-04 closure record in
[`docs/qandeel-canonical-backlog-v1.md`](../docs/qandeel-canonical-backlog-v1.md) records CW2-08 as a
boundary owned by its own frozen contract rather than as an obligation of the implementing phase, and
I-04 closed on exactly that basis. The formal register act belongs to Architecture under BG-08 and
BG-09; the I-05 closure record this slice writes there states the same thing.

**I-05 implementation closure is not launch readiness.** The Public World cannot serve anybody in
production today, and saying so is the point: publication fails closed, the signed-out policy is
unresolved, and every consequential primitive is executable by no application role. A later reviewed
CW2-08 slice replaces the seam with the real gate and nothing in the publish boundary, the visibility
truth or the disappearance runtime changes.

## I-06A - Replay Foundation, Authorized Source Capture and Draft Runtime v1 (migrations 0100-0101)

`I-06A` opens `I-06 - Replay Runtime`. The full phase document is
[`docs/replay-runtime-v1.md`](../docs/replay-runtime-v1.md); this section records the substrate and how
to run its verifiers. `I-06` is ACTIVE and `I-06A` is a CANDIDATE awaiting independent review.

A Replay is a source-bound derived artifact - `MATERIAL_ARTIFACT` of kind `REPLAY_ARTIFACT` in the
merged I-01A kernel - and never a World. The slice implements `REPLAY_CREATION_AUTHORITY` only.
Creation authority and distribution authority are different architecture concepts and live nowhere
near each other: no relation here carries a public, share, download, distribution approver, Premium,
Safety or Launch column, and migration 0100 refuses to deploy if one appears.

**There is deliberately no `REPLAY_VERSION`.** A canonical Replay Version binds four components -
source manifest, selection spec, analytical projection and render contract. I-06A owns the first two;
the projection and the render contract are I-06B. Rather than write a version bound to two real
components and two placeholders, the stable Replay carries a private DRAFT composition and the first
complete Replay Version belongs to the slice that can bind all four truthfully.

### I-06A - Replay foundation persistence (migration 0100)

`0100_replay_foundation_source_manifest_selection_v1.sql` is persistence only. It creates no writer,
grants nothing and writes no row. Six relations:

| Relation | Role |
| --- | --- |
| `replays` | the stable identity: creator, lifecycle `DRAFT` / `PREVIEW_READY` / `FINALIZED`, birth instant |
| `replay_source_manifest_versions` | one immutable manifest bound to ONE authorized source context |
| `replay_source_manifest_items` | its exact item set in canonical source order |
| `replay_selection_spec_versions` | one immutable resolved selection over one exact manifest |
| `replay_selection_spec_items` | the selected items with exact source-native anchors |
| `replay_draft_state` | the ONE mutable current-composition pointer |

The manifest binds exactly one context per class - a Personal Session the creator owns, one Shared
World, or one exact Public Experience Version - through `creation_authority_basis` pinned by CHECK to
`PERSONAL_SOURCE_OWNERSHIP`, `SHARED_HISTORY_VISIBILITY` or `PUBLIC_EXPERIENCE_CONTROL`. Items carry a
one-way `sha256:` canonical source-identity digest and no content: there is no body, text, transcript,
audio reference, payload or JSON column in the slice, no foreign key to any body relation that owner
deletion destroys, and no reference at all to `publication_package_item_provenance`.

`captured_source_digest` is the canonical BODY-IDENTITY digest each substrate already defines, recorded
so a later revision is detectable - not an independent attestation of media bytes. For Personal source
it is sha256 over the committed unit's exact UTF-8 text; for Shared text, sha256 over the material body
text; for a Public item, that item's own `public_body_digest`; and for a Shared `HUMAN_VOICE_NOTE` it
follows the frozen I-04G convention of sha256 over the opaque audio object REFERENCE and the transcript,
which does NOT attest the underlying audio media bytes and grants no media delivery capability. This
slice does not rename or redesign that convention.

Foreign keys prove each source row EXISTS; they cannot prove the several columns an item stores came
from the SAME row. A Replay-owned `BEFORE INSERT` guard proves that, for every role including the table
owner: a Personal id, Session, Session Position and role must be ONE `conversation_units` row; a Shared
material id, world and `history_item_id` must be ONE material row whose history item carries the
captured instant; and a public ordinal and classification must be read from the exact package item
named. It acts only once both compared parents exist, so it never preempts a foreign key, and it reads
identity and never content. No candidate key was added to any frozen predecessor table.

`FULL_SOURCE` is representable only over a manifest that captured the complete authorized universe,
selected whole and contiguously - `universe_complete` is GENERATED from the captured counts and bound
by composite foreign key, so a caller cannot self-assert completeness. The other coverage classes are
`SELECTED_EXCERPT` and `HIGHLIGHT_SELECTION`. A `BEFORE INSERT` trigger makes a chronology reversal
unrepresentable rather than merely refused. Every component relation is append-only for every role
including the table owner, and every relation is postgres-owned with RLS on, zero policies and zero
application-role privileges.

### I-06A - Authorized source capture and draft runtime (migration 0101)

`0101_replay_authorized_draft_runtime_v1.sql` adds the two typed command relations and eight
functions. The two human primitives - `create_replay_draft_v1` and `revise_replay_draft_v1` - derive
the human from `auth.uid()` and accept no actor, authority, audience, order, digest, medium or
completeness parameter. `resolve_replay_draft_composition_v1` is the ONE read boundary: it answers the
exact creator, returns zero rows to everybody else, and discloses no source identity of any kind.

Source adapters, truthfully:

```text
MY_WORLD text                      SUPPORTED from canonical conversation_units, owner-exact
MY_WORLD original audio / call     NOT PRODUCIBLE - no durable canonical source exists
SHARED_WORLD HUMAN_TEXT            SUPPORTED when exact history visibility allows
SHARED_WORLD HUMAN_VOICE_NOTE      source identity SUPPORTED; no media delivery is claimed
SHARED_WORLD QANDEEL_OUTPUT        SUPPORTED when exact history visibility allows
SHARED_WORLD QANDEEL_ANALYSIS      SUPPORTED when exact history visibility allows
reserved Shared kinds              NOT PRODUCIBLE - unrepresentable by CHECK
owned PUBLIC_EXPERIENCE            SUPPORTED only through exact Experience CONTROL
Replay-of-Replay                   NOT IMPLEMENTED
```

Shared eligibility consumes the ONE canonical entry point
`resolve_shared_world_history_visibility_v1` and is never re-derived from membership. Public
eligibility requires an exact `public_experience_controllers` row for the creating human and is never
taken from `resolve_public_visibility_state_v1`; the capture binds the bounded public derivative of the
exact controlled current version as ONE row through the additive 0095 candidate key, and never
traverses the sealed provenance. `derive_replay_source_manifest_currency_v1` is the ONE currency
derivation, answering availability before access.

Every consequential primitive, both internal cores, the lock helper and the currency derivation are
executable by no application role, pending a reviewed CW2-08 wrapper. `service_role` alone may execute
the read boundary.

### I-06A - lock order

```text
replays FOR UPDATE
  -> MY_WORLD          session_semantic_clocks, then conversation_units by id, FOR SHARE
     SHARED_WORLD      shared_worlds, then materials by id, then history items by id, FOR SHARE
     PUBLIC_EXPERIENCE public_world_state, then public_experiences, then the package, FOR SHARE
  -> Replay component writes
```

The Replay object is taken first and each source domain keeps its own frozen relative order, so no
Replay path can invert against a predecessor writer. The migration asserts this ordering of its own
text at deploy time.

### I-06A - verifier commands

```bash
npm run verify:replay-foundation-source-manifest:integration
npm run verify:replay-authorized-draft-runtime:integration
```

Both need `DATABASE_URL` pointing at a FULLY migrated database and are run in CI as one reported group
after the I-05C group. They roll back or explicitly remove every fixture they create and prove the
residue is zero.

## I-06B - Replay Analytical Projection, Render Truth Contract and Preview / Finalization v1 (migrations 0102-0103)

`I-06B` continues `I-06 - Replay Runtime`. The full phase document is
[`docs/replay-runtime-v1.md`](../docs/replay-runtime-v1.md); this section records the substrate and how
to run its verifiers. `I-06` is ACTIVE and `I-06B` is a CANDIDATE awaiting independent review.

I-06A owned two of the four truth components and refused to fake the rest. I-06B creates the missing
two and therefore the FIRST canonical complete `REPLAY_VERSION`: every row binds the source manifest
version, the selection spec version, the analytical projection version and the render contract version,
all four NOT NULL and bound as ONE composition by composite foreign keys. There is no nullable truth
component, no placeholder and no `PENDING` projection.

### I-06B - immutable truth components (migration 0102)

`0102_replay_analytical_projection_render_contract_versioning_v1.sql` is persistence only. It creates
no writer, grants nothing and writes no row.

| relation | what it is |
| --- | --- |
| `replay_analytical_projection_versions` | one immutable commitment to the canonical analytical state over the represented points |
| `replay_analytical_projection_points` | one point per selected item: the represented TC, the sealed answer and the state digest |
| `replay_semantic_cut_assessments` | one immutable Semantic Cut Safety assessment per selected item |
| `replay_temporal_discontinuities` | where every real gap is, with the omitted count GENERATED from the captured ranks |
| `replay_render_contract_versions` | the immutable versioned truth policies a renderer must obey |
| `replay_versions` | the FIRST complete Replay Version, binding all four components |
| `replay_current_version_state` | the ONE mutable current-version pointer, forward only |
| `replay_version_finalizations` | append-only evidence keyed by the EXACT Replay Version |
| `replay_lifecycle_events` | the append-only lifecycle history, admitting only the frozen transitions |

Six additive candidate keys are ADDED to the frozen I-06A component relations so this migration can
bind an exact source row rather than reach it through independent partial keys. They add no column,
change no constraint and rewrite no row - the frozen 0095 precedent I-06A itself consumed.

### I-06B - analytical projection capability matrix

Documented exactly, with no optimistic parity:

```text
MY_WORLD covered Session, sealed points   PERSONAL_SESSION_HISTORICAL_PROJECTION - SUPPORTED
MY_WORLD covered Session, open Live Head  NOT AVAILABLE - REPLAY_ANALYTICAL_PROJECTION_OPEN_HEAD
MY_WORLD LEGACY_UNCOVERED Session         NOT AVAILABLE - fails closed, no reconstruction
MY_WORLD source medium                    text only: conversation_units.source_modality is TEXT
SHARED_WORLD                              NOT AVAILABLE - no canonical historical analytical substrate
owned PUBLIC_EXPERIENCE                   NOT AVAILABLE - no canonical historical analytical substrate
```

The repository census behind the last two lines: a Shared history item of kind `QANDEEL_ANALYSIS` is
SOURCE CONTENT in a Shared World, and a bounded Public Experience derivative is PUBLIC SOURCE MATERIAL.
`shared_world_material_historical_authority` is a historical AUDIENCE-WIDENING resolution, and
`public_experience_search_projection` / `public_experience_vitality_state` are derived, rebuildable and
explicitly never authorities. None of them is a time-indexed, knowledge-time-truthful, version-valid,
deterministically revalidatable, hindsight-free analytical state. So preview and finalization fail
closed for those classes with ONE bounded class, `REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE`, and their
I-06A DRAFT stays exactly as valid as it was. Nothing is synthesized to make the classes symmetrical.

### I-06B - preview and finalization runtime (migration 0103)

`0103_replay_preview_finalization_runtime_v1.sql` adds three typed command relations and thirteen
functions. The three human primitives - `prepare_replay_preview_v1`, `finalize_replay_version_v1` and
`reopen_replay_for_revision_v1` - derive the creator from `auth.uid()` and accept no actor, authority,
audience, safety, digest, discontinuity, coverage or clock parameter.
`resolve_replay_current_version_v1` is the ONE read boundary: it answers the exact creator, returns
zero rows to everybody else, and discloses no source identity and no internal divergence cause.

The analytical projection is CONSUMED, never recomputed: `build_replay_analytical_projection_v1`
reaches `get_session_historical_projection_v1(session, TC)` - the canonical projection migration 0072
owns - at the exact represented Session Position of each selected item and commits a digest of what it
answered. No model, provider or prompt is reachable from any I-06B function.

The canonicalization is `QANDEEL_REPLAY_ANALYTICAL_PROJECTION_V1`: every family of K(TC) rendered in
PostgreSQL's own canonical jsonb form and sorted by that text under the C collation, so the digest is a
property of the SET rather than of the producer's order. It structurally excludes the source-event
payload - the function declares no `moments` parameter and can never be passed one - and excludes the
wall-clock Material `expiry` mapping, which 0072 section 13 states is never compared to TC and whose
`PENDING -> SP(LH)` mapping legitimately moves with wall time. The TC-domain answer that mapping feeds,
`statusAtTc`, stays inside the digest.

### I-06B - lock order

```text
replays FOR UPDATE
  -> replay_draft_state FOR UPDATE            (preview)
     replay_current_version_state FOR UPDATE  (finalize / reopen)
  -> replay_lock_source_manifest_v1, SHARE, in each domain's own frozen order
  -> the canonical historical projection, read only: STABLE, no lock, no write
  -> I-06B component writes
```

### I-06B - verifier commands

```bash
npm run verify:replay-analytical-projection-render-contract:integration
npm run verify:replay-preview-finalization-runtime:integration
```

Both need `DATABASE_URL` pointing at a FULLY migrated database and are run in CI as one reported group
after the I-06A group. Both report every scenario independently through the permanent aggregator, so
one defect can never hide the ones after it.

### I-06C - distribution package and distribution authority (migration 0104)

`0104_replay_distribution_package_authority_v1.sql` creates the immutable
`REPLAY_DISTRIBUTION_PACKAGE_VERSION`, the derived required approver set, the package-bound approvals
and their append-only withdrawals, the sanitized export descriptor, the Public `REPLAY_ARTIFACT`
bridge and the authorization record. It creates no writer at all.

A package binds ONE exact historically FINALIZED Replay Version of ONE exact Replay - through
`replay_version_finalizations`, never through `replays.current_lifecycle`, because I-06B legitimately
reopens a finalized Replay without erasing that evidence. The destination action is part of package
identity, so an approval for `PUBLISH_TO_PUBLIC_WORLD` can never resolve against `SHARE_EXTERNALLY` or
`DOWNLOAD`. Unresolved authority is UNREPRESENTABLE on both halves and on the union: only the two
RESOLVED states exist, exactly as I-05A admits only the two inside a publication package.

The sanitized export descriptor is the WHOLE audience-visible surface, as a positive allowlist of
typed columns - an opaque `rdx1_` reference, safe derived counts and the exact versioned render-truth
policies - with no private identifier class and no `jsonb` escape hatch. The audience reference is
minted at random and a `BEFORE INSERT` guard refuses one that reproduces an internal identity of its
own row. Four additive candidate keys are added to frozen relations, each trivially unique because
each contains that relation's primary key.

A Public consent act names two identities, so the Replay approval row records BOTH: the exact linked
canonical Public approval and its exact manifest version. A `CHECK` makes any other combination of
destination and link unrepresentable; one composite foreign key onto the frozen `0094` exact-identity
key proves the linked canonical row is the SAME human's; a second onto the bridge's own
`(package, manifest)` candidate key proves it is THIS package's Public package; and
`UNIQUE (linked_public_approval_id)` means one canonical Public approval belongs to at most one Replay
consent act.

### I-06C - distribution runtime, export sanitization and the Public bridge (migration 0105)

`0105_replay_distribution_runtime_export_public_bridge_v1.sql` adds three typed command relations and
seventeen functions, and replaces exactly ONE predecessor function - the canonical
`derive_public_publication_authority_v1`, additively, through the repository's canonical forward
method, so a bridged `REPLAY_ARTIFACT` item contributes the exact required approver set of its Replay
distribution package and an unbridged one fails closed instead of requiring nobody.

Production distribution is FAIL-CLOSED on two independent seams.
`resolve_replay_analytical_distribution_authority_v1` answers
`UNRESOLVED_ADDITIONAL_HUMAN_REQUIREMENT` because the protected-human SUBJECT half of a QANDEEL
analysis authority requirement has no canonical producer here, and
`resolve_replay_distribution_prerequisites_v1` answers `NOT_EVALUATED` on every CW2-08 dimension. Both
refuse rather than guess, and neither is ever reinterpreted as zero approvers or as a clearance.

`approve_replay_distribution_v1` is ONE human consent act that writes both immutable evidence rows for
a Public destination, so nobody is asked twice for the same payload and the canonical Public authority
contract is fulfilled rather than bypassed. Its command identity binds the WHOLE immutable request:
both idempotency passes - before the Replay lock and again under it - compare the committed linked
Public identity, an equivalent retry answers with what that row committed rather than with the retry's
own arguments, and the same approval id carrying a moved, dropped or newly added Public identity is
`REPLAY_DISTRIBUTION_COMMAND_ID_CONFLICT` and writes nothing. Because the Replay row names the Public
row under a foreign key, the canonical Public half is written first inside the act, and a withdrawal
takes back exactly the approval that act created. `authorize_replay_distribution_v1` revalidates the source
through the frozen I-06A path, the required set and the authority fingerprint, every approval's
effective state, the sanitized surface, and the CW2-08 prerequisite LAST - and then either calls the
canonical `publish_public_experience_v1` or records `AUTHORIZED_FOR_DELIVERY`, because no transport
boundary exists to claim anything more.

### I-06C - verifier commands

```bash
npm run verify:replay-distribution-package-authority:integration
npm run verify:replay-distribution-runtime-export-public-bridge:integration
```

Both need `DATABASE_URL` pointing at a FULLY migrated database and are run in CI as one reported group
after the I-06B group. Both report every scenario independently through the permanent aggregator. The
0105 verifier reaches past the two fail-closed seams only by replacing a seam BODY inside a
transaction it rolls back, or - for the four committed races - by restoring it in a `finally` and
proving the production body back byte for byte. No permissive seam is ever left installed.

### I-06D - post-finalization source availability and current usability (migration 0106)

`0106_replay_post_finalization_source_availability_v1.sql` makes ONE distinction operational: a Replay
Version that was historically FINALIZED stays historically finalized forever, while whether the source
it represents is still legitimately dereferenceable is a SEPARATE answer that may change.

`derive_replay_version_current_availability_v1(...)` binds one exact `replay_id` + `replay_version_id`
as one row, reads that version's own captured manifest from the immutable composition, and DELEGATES
the whole source question to the canonical I-06A `derive_replay_source_manifest_currency_v1`. It
re-derives nothing, reads no source row, recomputes no digest, and never treats historical
finalization as evidence that source is still current. Three bounded answers - `CURRENT`,
`NOT_CURRENT`, `CONTRADICTORY` - with the private I-06A staleness class carried separately and
internally. A captured digest records what the source WAS; it is never evidence that it still IS.

`resolve_replay_version_current_usability_v1(...)` is the creator-exact read boundary. It answers
`COMPLETE_REPLAY_CURRENTLY_USABLE` or `COMPLETE_REPLAY_NOT_CURRENTLY_USABLE`, and reports BOTH layers
on every row, which is what makes CW2-05 section 32 operational rather than decorative:

```text
SOURCE_CONTENT_BEARING_LAYER   DEREFERENCEABLE | NOT_DEREFERENCEABLE
ANALYTICAL_VISUAL_LAYER        SEALED_HISTORICAL_EVIDENCE | SEALED_EVIDENCE_INCOMPLETE
```

A source loss makes the source layer `NOT_DEREFERENCEABLE`, leaves the analytical layer
`SEALED_HISTORICAL_EVIDENCE` - it is not erased merely because the source moved - and still refuses the
complete Replay. There is deliberately NO state meaning "the analytical layer stands in for the
missing source", because an analytical-only rendering is not the Replay it would be served as.

The creator receives the minimum actionable class - `REPLAY_VERSION_NOT_FINALIZED`,
`SOURCE_NOT_CURRENTLY_AVAILABLE`, `SOURCE_STATE_CONTRADICTORY` or `ANALYTICAL_EVIDENCE_INCOMPLETE` - and
never the private I-06A cause. Everyone else receives zero rows, which is also what a nonexistent
Replay and another human's version answer, so the boundary is no existence oracle.

At this baseline a bound Personal source cannot be hard-deleted at all: 0100 binds
`replay_source_manifest_items.personal_conversation_unit_id` to `conversation_units` with
`ON DELETE RESTRICT`. The reachable source-loss shapes for a finalized `MY_WORLD` Replay are therefore
`SOURCE_CHANGED` and `SOURCE_UNAVAILABLE`, and both are exercised by real fixture surgery rather than
by weakening a derivation.

### I-06D - current delivery eligibility and controlled reconciliation (migration 0107)

`0107_replay_distribution_current_eligibility_reconciliation_v1.sql` separates a HISTORICAL
distribution authorization from the CURRENT ability to use it. A prior `AUTHORIZED_FOR_DELIVERY` fact
stays exactly as written; it is evidence that an authorization existed at one instant, never a
permanent bearer right to deliver after the world moved.

`derive_replay_distribution_current_eligibility_v1(...)` is total and fail-closed, and re-evaluates in
a load-bearing order: a package never authorized, the historical finalization it binds, CURRENT SOURCE
AVAILABILITY, the current authority identity and required set, every required approval's effective
state, the sanitized export descriptor, the destination's own current state, and the CW2-08
prerequisite LAST. Source is answered BEFORE authority on purpose - the analytical subject-authority
seam is unresolved in production, so an authority-first order would make the source-loss refusal
unreachable outside a test seam. An unresolved seam is a bounded `AUTHORITY_UNRESOLVED` refusal, never
an error a caller could read as permission and never reinterpreted as zero approvers.

For a Public destination the derivation CONSUMES `resolve_public_visibility_state_v1` and compares the
exact manifest that package bridged. It extends that resolver in no way, writes no second Public
visibility truth, and performs no Public lifecycle transition. **A private Replay source that later
becomes unavailable never forces `ABSENT_FROM_PUBLIC_WORLD`**: CW2-05 declines to invent that rule, the
Public `REPLAY_ARTIFACT` is a bounded sanitized derivative rather than a live private-source pointer,
and a private-source check inside the canonical Public resolver would be a source oracle addressable
by any admitted viewer. What still fails closed is everything the Public runtime already fails closed
on - approval withdrawal, controller disappearance, `ABSENT_FROM_PUBLIC_WORLD` and every other I-05C
continuing-eligibility failure - and no Replay state resurrects an Experience after any of them.

`reconcile_replay_post_finalization_state_v1(...)` is durable convergence evidence and nothing more. It
is creator-scoped through `auth.uid()` because the canonical source lock is creator-scoped by
construction, takes the canonical lock order Replay-first, and writes only append-only rows:

```text
replays                                   FOR UPDATE
  -> replay_distribution_package_versions  FOR SHARE, exact target
     replay_versions                       FOR SHARE
  -> replay_lock_source_manifest_v1(...)   each source domain's own frozen order
  -> replay_distribution_approvals         FOR SHARE, ORDER BY approver
  -> public_world_state, public_experiences FOR SHARE, only for a Public destination
  -> the append-only I-06D writes
```

Its command identity binds the WHOLE immutable request - actor, Replay, Replay Version, the exact
package or its explicit absence, and the purpose - and both idempotency passes answer from the
committed row rather than from what the retry says. The command id IS the evidence id in both
relations, so one command can never produce two observations of the same kind.

Privacy never waits for reconciliation. The live derivation is the answer the moment it is asked; a
reconciliation row can only document a result it did not create, and no derivation in 0106 or 0107
reads one. QANDEEL performs no delivery and claims no recall of already-exported external copies, and
no column of any I-06D relation can say otherwise.

### I-06D - verifier commands

```bash
npm run verify:replay-post-finalization-source-availability:integration
npm run verify:replay-distribution-reconciliation-closure:integration
```

Both need `DATABASE_URL` pointing at a FULLY migrated database and are run in CI as one reported group
after the I-06C group. Both report every scenario independently through the permanent aggregator. The
0107 verifier reaches past the two fail-closed seams only by replacing a seam BODY inside a transaction
it rolls back, or - for the six committed races - by restoring it in a `finally` and proving the
production body back byte for byte. The 0106 verifier additionally simulates the canonical I-06A source
currency for exactly one purpose - proving that current availability DELEGATES rather than re-derives -
and proves that production body back too. No permissive seam is ever left installed.

## I-07A - Matching Participation, Private Authority and Versioned Setup Foundation v1 (migrations 0108-0109)

Matching v1 is exactly one Product capability: `MARRIAGE_INTRODUCTION`. It is hosted from `MY_WORLD`,
it is a doorway, it is private by default and it is mediated by QANDEEL. It is not a Shared World, a
dating feed, a candidate marketplace, a searchable people directory, a leaderboard or a direct-contact
channel, and these two migrations create nothing that could become one. A later Mutual Match will
create exactly one `SHARED_WORLD / INTRODUCTION`; that World belongs to `I-07C` and is neither
created, reserved, pre-created nor simulated here.

### Three independent authorities

Participation, the Matching Context Grant and the Pre-Match Proposal Disclosure Authority are three
separate truths. They are independently mutable, independently inspectable, and none of them may
silently create another - so they are three separate table families with no foreign key, trigger or
generated column joining one to another. Turning participation off revokes nothing, because no
participation command has a database path into a grant, a profile, a requirement version or a
disclosure authority; holding a grant creates no participation for the same reason. Whether a grant is
EFFECTIVE for future candidate work is gated by participation later, in `I-07B`.

```text
matching_setup_locks                       the per-human serialization row, and nothing else
  matching_participation_events            immutable act CHAIN   -> matching_participation_state
  matching_context_grants                  ACTIVE | REVOKED      -> matching_context_consent_events
  introduction_profile_versions            immutable versions    -> introduction_profile_state
    introduction_profile_field_values      bounded private fields
  matching_requirement_versions            immutable versions    -> matching_requirement_state
    matching_requirement_items             HARD_DEALBREAKER | SOFT_PREFERENCE
  pre_match_disclosure_authorities         bound to ONE exact profile version
    pre_match_disclosure_authority_fields  bound to REAL fields OF THAT VERSION
    pre_match_disclosure_authority_events  immutable authority history
```

### Current state is a pointer, never a second copy

Every current truth is an explicit pointer to an exact historical identity, bound by a COMPOSITE
foreign key so it can only ever name a row of its own human. The current participation state is the
resulting state of the act the pointer names and is stored nowhere else, so divergence is
unrepresentable rather than merely avoided and `latest timestamp wins` decides nothing. Absence of a
pointer is `OFF`: participation is never inferred from a profile, a grant, a disclosure authority or
conversation history. Every pointer family carries a prior-identity link with a partial unique index,
so an identity is superseded at most once and the history is a CHAIN rather than a tree - and a truth
trigger refuses a pointer move whose target does not chain from the value being replaced, which binds
the table owner too.

### Why the I-07A resume path cannot bypass a later gate

All five CW2-06 pause reasons are representable. Only `USER_PAUSED` has an I-07A producer; the other
four - `ACTIVE_INTRODUCTION`, `POST_INTRODUCTION`, `POST_SUCCESS`, `SYSTEM_POLICY` - are reserved for
`I-07C` and `I-07D` exactly as migration 0089 carries reserved material kinds that pin no producer.
Two rules close the loop together:

1. `resume_matching_participation_v1` lifts `PAUSED / USER_PAUSED` and refuses every other pause
   reason with a bounded `MATCHING_PAUSE_NOT_USER_RESUMABLE`.
2. Activation is not a way around rule 1. It requires the current state to be `OFF`, so it can never
   be applied to a pause directly - and an `OFF` reached FROM a pause I-07A may not resume is refused
   with `MATCHING_REACTIVATION_REQUIRES_REVALIDATION`, because the obvious bypass is two steps rather
   than one. The check is exactly one hop along the immutable chain, and one hop is the whole of it:
   the only way to reach `OFF` from a pause is that single `TURN_OFF` act, and the chain cannot fork.

Opting out is never blocked. It is the human's own privacy authority and works from any state,
including a pause I-07A cannot resume; it simply does not launder the pause.

### The bounded field representation

The Product's Introduction Profile catalogue is DEFERRED by CW2-06 and neither migration decides it. A
field is a bounded lower-case identifier key with a bounded private text value, so the catalogue stays
configurable without a speculative marriage questionnaire being frozen into DDL. What the
representation may never become is an arbitrary channel: there is no JSON and no array column, the
value is structurally ceilinged, and a key may not name a DIRECT CONTACT ROUTE or an IDENTITY
DOCUMENT - phone, email, a social handle, a street or geographic address, a photo or other media
handle, a URL, an identifier number or a KYC artifact. That ban is what makes `no photo or contact
disclosure behaviour in I-07A` structural rather than a comment: a disclosure authority approves a
FIELD KEY, and no field key can name a contact route. The ban is token-delimited, so
`handles_conflict_well` is an ordinary profile field while `whatsapp_handle` can never exist. It bans
a contact-route FIELD; it does not police free text a human writes about themselves.

### An authority over V1 never covers V2

A Pre-Match Disclosure Authority binds one exact Introduction Profile version - the grantor's OWN, by
composite foreign key - and each approved field is bound by composite foreign key to a REAL FIELD ROW
OF THAT EXACT VERSION. A V1 authority therefore cannot name a V2 field even by accident: structural
impossibility, not a runtime check that could be forgotten. When the profile moves on, the old
authority stays bound to the old version and a NEW authority over the superseded version is refused;
re-approving is an explicit act over the version the human is looking at.

### The command boundary

Eleven boundaries, all `SECURITY DEFINER` with a pinned empty `search_path`, all deriving their human
from `auth.uid()`, all executable by `authenticated` and by nothing else. `PUBLIC`, `anon` and
`service_role` receive nothing: the server may facilitate the experience later, but possession of the
service-role credential must never be able to manufacture, widen or withdraw a human's Matching
participation or consent.

**Forward amendment (SEC-MATCH-00, migration 0149).** Six of these boundaries are currently executable by no
application role. See the 0149 section at the end of this README. The paragraph above remains the I-07A record.

**Forward amendment (PROD-RETRY-01, migration 0150).** The four retained commands (pause, turn off, both revocations)
answer their stale expected state with SQLSTATE `PT409` (same message) instead of `40001`. See the 0150 section.

```text
activate_matching_participation_v1      pause_matching_participation_v1
resume_matching_participation_v1        turn_off_matching_participation_v1
grant_matching_context_v1               revoke_matching_context_v1
set_introduction_profile_v1             set_matching_requirements_v1
grant_pre_match_disclosure_authority_v1 revoke_pre_match_disclosure_authority_v1
get_my_matching_setup_v1
```

Four participation commands rather than one command with a kind parameter: the act is fixed by
FUNCTION IDENTITY exactly as the grant semantics are fixed by table identity, so a caller cannot spell
an act, cannot spell a pause reason, and cannot reach the resume path by asking an activate command
for it.

The command id IS the primary key of the row each command commits, so there is no second idempotency
table and no idempotency key that can drift from the result. An equivalent retry returns the already
committed result read back from the committed row rather than echoed from the retry's arguments; the
same id carrying a different request fails closed with `23505`, and the comparison covers the WHOLE
immutable request including the exact committed field or key SET. Every consequential command names
the exact current identity it expects, and any other current state is a bounded `40001`.

No command takes a human identifier, so a caller cannot even phrase a question about someone else, and
the self-inspection projection takes no parameter at all. A grant, authority or version that is not
the caller's own is reported through the same bounded error as one that never existed.

### Lock order

```text
matching_setup_locks                 FOR UPDATE   the caller's own row, first and always
  -> introduction_profile_state      FOR SHARE    disclosure grant only
     introduction_profile_versions   FOR SHARE    disclosure grant only
  -> the family the command owns     FOR UPDATE
```

A command only ever touches rows of ONE human - its own `auth.uid()` - so two humans can never
contend, and two commands of the same human are serialized by that human's lock row before they reach
anything else. There is no cycle to deadlock on, no advisory lock and no process-local mutex.

### I-07A - verifier commands

```bash
npm run verify:matching-participation-private-setup-foundation:integration
npm run verify:matching-setup-human-authority-commands:integration
```

Both need `DATABASE_URL` pointing at a FULLY migrated database and are run in CI as one reported group
after the I-06D group. Both report every scenario independently through the permanent aggregator. The
verifiers reach the four reserved pause reasons - which have no I-07A producer on purpose - only as
the table owner inside a scenario that rolls back, and every weakening probe restores the production
definition and proves it back byte for byte. No permissive definition is ever left installed.

## I-07B - Candidate Eligibility, Proposal and Privacy Runtime v1 (migrations 0110-0112)

```text
0110_matching_pair_eligibility_proposal_persistence_v1.sql   pair, policy, eligibility, proposal, views
0111_matching_candidate_evaluation_disclosure_gate_v1.sql    evaluation, filter, the disclosure gate
0112_matching_proposal_choreography_runtime_v1.sql           choreography, revalidation, projections
```

`I-07A` created the private Matching SETUP substrate and deliberately stopped before candidates, pairs
and proposals. `I-07B` is the first slice allowed to create durable Matching pair / eligibility /
proposal / recipient-view state, and it implements the complete pre-Mutual-Match runtime up to - but
not including - the second-party acceptance commit that can create an Introduction.

```text
private Matching setup                  I-07A, migrations 0108 / 0109
     v
candidate eligibility / pair evaluation
     v
bounded proposal preparation
     v
first recipient offer  ->  first decline  OR  first forward approval
     v
independent second-recipient proposal
     v
second decline / expiry / withdrawal / stale
     v
READY FOR THE I-07C ACCEPTANCE COMMIT
```

There is deliberately NO durable "accepted but not matched" intermediate state. `SECOND_ACCEPTED`,
`ACCEPTED_PENDING_MATCH`, `MATCH_PENDING` and `INTRODUCTION_RESERVED` do not exist and cannot be
spelled anywhere in the slice. The second recipient's acceptance must revalidate its exact view AND
converge atomically with the Mutual Match / two-slot / Introduction-birth transaction, which is
`I-07C`'s work; a durable intermediate state is precisely what would make splitting it look possible.

### The canonical unordered pair

`public.matching_pairs` stores ONE row per unordered pair, with the two members as `lower_user_id` and
`higher_user_id`, a CHECK that the first really is the smaller, and a UNIQUE over the ordered column
pair. The reverse direction is therefore UNWRITABLE rather than merely de-duplicated: there is no
(B,A) row for a UNIQUE to collide with, because the CHECK refuses one. `PAIR_KEY(A,B) = PAIR_KEY(B,A)`
is a property of the schema and not of a convention a later writer could forget.

Direction belongs to a PROPOSAL, never to the pair, and it is immutable once prepared. A CHECK pins
the first recipient and the candidate to the two arrangements of that pair's own members, so a
proposal can never name a human who is not a member of its own pair and the two sides can never be the
same person. AT MOST ONE LIVE PROPOSAL EXISTS PER PAIR, in either direction, enforced by a partial
UNIQUE index on `pair_id` over the four live states - and because the pair row is unordered, one index
is the whole of the rule.

### PASS, FAIL, UNKNOWN - and why UNKNOWN never becomes PASS

`public.matching_hard_requirement_results` records one outcome per HARD_DEALBREAKER of one human
against one eligibility snapshot, bound by composite foreign key to a REAL requirement item of that
human's exact version. The source-class vocabulary contains only the four allowed candidate self-truth
classes plus `NOT_ESTABLISHED`: a third-party claim, and an inference from a name, a voice, a photo, a
language style or any stereotype-bearing proxy, are not refused at runtime - they CANNOT BE SPELLED.

The load-bearing CHECK is one line:

```sql
(requirement_outcome = 'UNKNOWN') = (evidence_source_class = 'NOT_ESTABLISHED')
```

An UNKNOWN therefore cannot carry a confirmed source and a PASS cannot exist without one, and the row
is append-only for every role including the table owner. There is no weight, score, rank, percentage
or priority column anywhere in the slice, so a strong soft signal has nothing to override a hard FAIL
or a hard UNKNOWN with.

AN UNEVALUATED HARD DEALBREAKER BLOCKS EXACTLY LIKE AN UNKNOWN ONE. A check that only inspected the
results PRESENT would be satisfied by a snapshot carrying none at all, which is the most complete way
possible for a dealbreaker to go unsatisfied - so a truth trigger requires every HARD_DEALBREAKER of
both humans' bound requirement versions to carry a PASS of its own before a proposal may exist.
SOFT_PREFERENCE items are deliberately not required: demanding one would be the quiet promotion of a
preference into a gate.

### The eligibility snapshot binds exact identities, and certifies nothing

`public.matching_eligibility_snapshots` is the `CANDIDATE_ELIGIBILITY_SNAPSHOT`. Every identity it
binds - participation act, Matching Context Grant, Introduction Profile version, requirement version
and Pre-Match Disclosure Authority - is bound by a COMPOSITE foreign key to a row OF THAT EXACT HUMAN,
using the composite identity keys `0108` already declares, so one human's participation can never be
bound to another human's profile. The three proposal policy identities are bound the same way, each
with its kind pinned by a single-value CHECK, so a cadence policy can never be consumed as an expiry.

It carries no aggregate eligibility column, because an aggregate would be a second copy of a truth the
results already hold. And it is never the authority for a continuing truth: every advancing step
revalidates the CURRENT identities rather than trusting that the snapshot was valid when it was taken.

`I-07B` implements no `ACTIVE_INTRODUCTION_SLOT`. "No active Introduction" is derived live from the
canonical Shared World substrate migration `0075` owns - an open membership episode in an ACTIVE World
whose phase is INTRODUCTION - and `no_active_introduction_at_capture` is pinned by a CHECK so a
snapshot taken while one existed is unrepresentable.

### The one-way privacy boundary, as four different relations

```text
private Matching reasoning        matching_private_reasoning_notes
     v
safe conclusion CANDIDATE         matching_safe_conclusion_candidates      untrusted input
     v
SENSITIVE_CONCLUSION_FILTER
     v
product-permitted conclusion      matching_permitted_safe_conclusions      filter_verdict = 'PERMITTED'
     |                            matching_sensitive_filter_refusals       the PRIVATE reason
     v
authorized recipient proposal     matching_recipient_proposal_views
```

These are four different RELATIONS rather than four states of one row, because the boundary the
architecture freezes is a change of TYPE and not a flag. A recipient view binds a permitted-conclusion
row, and that relation's verdict column is pinned to `PERMITTED` by a single-value CHECK - so a
refused or unclassified conclusion is not filtered out at read time, it cannot exist in the relation a
view is able to reference. Absence IS refusal, which is what fail-closed means structurally. A safe
conclusion candidate carries no "the model says this is safe" column: provider output is untrusted
input to this pipeline and the only verdict that exists is the filter's own.

The filter is deterministic and fail-closed. It refuses a contact route, hidden provenance, a long
verbatim quoted span, VISIBLE RANKING LANGUAGE and an unauthorized sensitive fact; it records an
unclassifiable result as a REFUSAL rather than a pass; and an unconfigured filter policy refuses the
call outright, because there is no "filter unavailable, so allow" path. It also refuses a conclusion
that carries a private reasoning note of its own snapshot WORD FOR WORD WITH NO QUOTATION MARKS, which
is the leak a regex-only redaction layer never catches.

### A disclosed field needs two independent gates

A row in `public.matching_recipient_proposal_view_fields` is impossible unless BOTH are true, and each
is a foreign key rather than a check somebody has to remember:

```text
pre_match_disclosure_authority_fields (authority_id, field_key)    the SUBJECT human approved it
matching_proposal_safe_field_keys (policy_version_id, field_key)   Product permits it pre-Match
```

Human authority is necessary and NOT sufficient, exactly as `CW2-06` requires. The Product policy is
versioned and configurable, freezes no Introduction Profile catalogue, and NO POLICY ROW SHIPS IN ANY
MIGRATION - an unconfigured policy has no current version and every consequential path fails closed on
that.

`I-07A` bans a contact-route field KEY. A field VALUE is bounded free text, so `0110` bans the contact
route in the VALUE as well and `0111`'s gate filters every value before writing it, refusing the
offending field BY NAME: a benign key cannot smuggle a phone number, an email address, a URL, a bare
domain or a social handle into a recipient view. The ban is deliberately fail-closed and will refuse
some innocent text, because refusing to disclose a sentence is recoverable and disclosing a phone
number before a Mutual Match is not.

### Two independent disclosures, never one view with the names swapped

`RECIPIENT_PROPOSAL_VIEW_VERSION` is immutable, bound to one exact proposal, one exact recipient and
one exact materialized disclosure result, with the exact profile, authority, policy, eligibility and
conclusion identities it was built from. The recipient is pinned by CHECK to the proposal member its
ROLE names and the subject to the other, the authority must be the SUBJECT'S OWN and bound to exactly
the profile version being disclosed, and the conclusion must have been filtered FOR that recipient
ABOUT that subject.

The first-recipient view and the candidate view are therefore INDEPENDENT disclosures over different
subjects, different authorities, different profile versions and different conclusions. There is no
copy path between them and the gate cannot even be asked to reuse one. Currentness is an explicit
pointer that may only move forward along that recipient's own view chain; a superseded view is not
erased, because it is the record of what that human was actually shown.

### The neutral outcome IS the privacy property

```text
AWAITING_YOU          live, and this recipient is the one being asked
IN_PROGRESS           live, and they are not
CLOSED_BY_YOU         terminal by this recipient's own act
NO_LONGER_AVAILABLE   terminal any other way, whatever the way was
MATCH_CONCLUDED       the one I-07C terminal both humans are party to
```

A first recipient cannot distinguish a second decline from an expiry, from a private invalidation, or
from a competing match that cancelled the proposal: all four are one answer. A second recipient cannot
distinguish a withdrawal from an expiry. The private reason a proposal ended lives on the transition
row and reaches no recipient projection at all.

And neither human learns anything about a proposal they hold no view of: the projections answer only
about a proposal THIS EXACT CALLER has a current recipient view for, and another human's proposal, one
never offered to them and one that does not exist are the SAME bounded not-found. That is what keeps
the candidate from having a "proposal existed" oracle - they hold no view until the first recipient
explicitly approves forwarding, so until then every question they could ask answers exactly as it
would for a proposal that was never prepared.

### Nothing in I-07B is executable by any application role

Every boundary in `0111` and `0112` is postgres-owned, `SECURITY DEFINER`, empty-`search_path`-pinned
and revoked from PUBLIC, anon, authenticated AND service_role. No role holds EXECUTE on any of them.

That is the repository's established pre-launch pattern rather than an omission. Delivering a proposal
is a consequential disclosure about two humans, and the `CW2-08` Safety / moderation / entitlement /
Launch Gate runtime that must clear it does not exist here: `resolve_matching_proposal_prerequisites_v1`
answers `NOT_EVALUATED`, exactly as `I-05B`'s and `I-06`'s seams do, and every delivery and every human
decision requires exactly `CLEARED` from it as its LAST gate. Expiry, staleness and withdrawal are
deliberately NOT gated on it: all three end exposure rather than create it, and a proposal that could
not be withdrawn because a launch gate was unavailable would be the opposite of fail-closed.

The same rule answers the candidate-discovery question. `CW2-06` permits a narrow read-only service
resolver over the sealed setup state; it does not require one, and a `service_role`-executable resolver
that ENUMERATES currently matchable humans is precisely the oracle the anti-oracle law forbids.
Discovery is internal too, and `service_role` gains nothing at all from this slice.

The four HUMAN DECISION cores nevertheless derive their human from `auth.uid()` and take no actor
parameter, exactly as every `I-07A` command does, so `I-09` can wrap them later by granting EXECUTE
with no step that turns a system credential into human consent.

### A second fail-closed seam: the canonical first name

A pre-Match proposal may present the candidate's FIRST NAME from an allowed canonical source, and this
repository has none: `public.users` carries an id, an auth subject and two timestamps. The Public World
display label belongs to a different capability and reading it here would move a PUBLIC fact into
private Matching, so `resolve_matching_canonical_first_name_v1` answers
`UNRESOLVED_NO_CANONICAL_SOURCE` and the disclosure gate requires `RESOLVED`. The whole proposal path
therefore fails closed on it, and the seam is replaceable without reopening anything.

### I-07B - lock order

```text
1. both humans' matching_setup_locks   FOR UPDATE   in CANONICAL USER-ID ORDER
2. the canonical pair row              FOR SHARE
3. the proposal row                    FOR UPDATE
4. recipient view, transition and policy rows
```

The two-human lock uses the SAME upsert-and-lock statement the `I-07A` commands use, so an `I-07A`
setup command and an `I-07B` pair operation serialize on the same row rather than on two different
things that happen to concern the same human. Direction NEVER decides lock order: both connections
take the smaller identifier first, always, which is what makes simultaneous (A,B) and (B,A) work
impossible to deadlock.

Every human decision enters through `enter_matching_proposal_decision_v1`, which answers the bounded
not-found from the proposal's own immutable membership and THEN takes that lock. The order is
load-bearing rather than tidy: `materialize_matching_recipient_view_core_v1` supersedes a recipient
view while holding the same lock, so a decision that checked the exact view BEFORE taking it would
leave a window in which V1 is accepted, a concurrent materialization commits V2 and releases, and the
decision then acts on a view that is no longer current. The compare-and-swap on the proposal state
does not close that window, because materializing a view does not change the proposal state. Scenario
`E06` of the `0112` verifier proves both halves on two real connections: with the ordering the stale
view is refused, and with the pre-fix ordering installed the same interleaving accepts it.

### I-07B - verifier commands

```bash
npm run verify:matching-pair-eligibility-proposal-persistence:integration
npm run verify:matching-candidate-evaluation-disclosure-gate:integration
npm run verify:matching-proposal-choreography-runtime:integration
```

All three need `DATABASE_URL` pointing at a FULLY migrated database and run in CI as one reported
group after the `I-07A` group. All three report every scenario independently through the permanent
aggregator, so one defect cannot hide the rest. The two reserved `I-07C` states and the
competing-match cancellation are reached only as the table owner inside a scenario that rolls back -
`I-07B` has no producer for them on purpose - and both fail-closed seams are replaced only inside a
transaction and restored byte for byte afterwards, with the production answer asserted back at the end
of the run. No permissive seam or policy is ever left installed.

## I-07C - Atomic Mutual Match, Introduction Birth and Match Handoff Runtime v1 (migrations 0113-0114)

`I-07B` stopped exactly where the second-party acceptance begins: a proposal in
`FORWARDED_TO_SECOND`, with no durable "accepted but not matched" state and no producer for the two
reserved states `MUTUAL_MATCH_COMMITTED` and `CANCELLED_BY_COMPETING_MATCH`. `I-07C` is the ONE
atomic transaction that turns that proposal into a Mutual Match, and everything that transaction
needs to be exact. It is one macro slice on purpose: Mutual Match, Introduction Record birth,
active-Introduction claim acquisition, competing-proposal terminalization, participation pause and
Match handoff either commit together or not at all.

`0113_matching_mutual_match_introduction_persistence_v1.sql` creates persistence and nothing else -
no command, no resolver, no read boundary:

- seven **additive candidate keys** on predecessor relations (`matching_proposal_transitions` x2,
  `matching_proposals`, `matching_recipient_proposal_views` x3, `shared_world_membership_episodes`),
  each a candidate key over an existing primary key, so a later row binds an EXACT row of that human,
  actor, view or World rather than two independently satisfiable halves;
- the 0110 private-reason CHECK rebuilt in place with exactly one more code,
  `COMPETING_MATCH_COMMITTED` - the ONE reviewed drop in the slice, adjacent to its rebuild;
- `matching_forward_approval_view_bindings` - the durable first acceptance: the approving transition,
  the approving human and the exact `FIRST_RECIPIENT` view, bound as one row;
- `matching_match_commits` - the durable Match: its id IS the `MUTUAL_MATCH_COMMITTED` transition id
  and the command id, binding the proposal, the pair, both humans, the first-approval binding, the
  exact accepted candidate view, the World, both episodes, the record, both claims, both pause acts
  and the handoff package, all at one `committed_at`;
- `introduction_records` (`ACTIVE | COMPLETED | CLOSED`, born `ACTIVE`, one terminal move, never
  reopened), `shared_world_matching_birth_events` (`WORLD_BIRTH / MUTUAL_MATCH`) and
  `shared_world_introduction_started_events` (`INTRODUCTION_STARTED`);
- `matching_active_introduction_claims` - the INTERNAL single-winner guard (`HELD | RELEASED`, one
  partial unique index on `HELD` per human). It is a concurrency guard only; the canonical
  active-Introduction truth stays `resolve_matching_active_introduction_v1` over the Shared World
  substrate, and the Match core checks BOTH;
- `matching_match_competing_cancellations` - the private link from a `CANCELLED_BY_COMPETING_MATCH`
  transition to the Match that caused it;
- `matching_match_handoff_package_versions`, `_subjects`, `_fields` - the Match Handoff Package as a
  ONE-WAY structural projection: every subject row is bound by foreign keys to the exact view's
  subject, first name and permitted conclusion, every field row to a real field of the exact view,
  and the values are route- and provenance-banned. A handoff row that is not a copy of an exact
  recipient-view row is unrepresentable. Nothing private - reasoning, refusals, snapshots, grants,
  authorities, profile versions, competing proposals - can be reached from a handoff relation;
- six **deferred reverse bindings** onto the commit (`DEFERRABLE INITIALLY DEFERRED`, the 0085
  precedent), so the commit row can be written LAST and its truth trigger can re-read every effect;
- immutability guards on the eight append-only relations and truth triggers on the record, the claim,
  the commit (World shape, two open episodes, record, both facts, both claims, both
  `ACTIVE_INTRODUCTION` pauses, handoff, all at one instant) and the handoff (view in package,
  conclusion text is the permitted text, field value is the view value).

`0114_matching_mutual_match_commit_transaction_v1.sql` creates `commit_matching_mutual_match_v1`
(twelve opaque uuid identities in, nine bounded columns out, human = `auth.uid()`, no actor
parameter) and revises `approve_matching_proposal_forward_core_v1` byte-for-byte in its authority
and order plus ONE write: the exact-view binding. A retry of a committed approval answers from the
committed rows; a different view under the reused id is `MATCHING_COMMAND_ID_CONFLICT`; a committed
approval whose binding is missing is `MATCHING_MATCH_CONTRADICTORY_STATE` (review finding
`I07C-AUTH-01`): no historical view is inferred and nothing is backfilled. The core, in the published
order:

1. durable idempotency over the WHOLE request, before any lock;
2. `enter_matching_proposal_decision_v1` - the bounded not-found, then BOTH humans' setup locks in
   canonical user-id order, exactly once;
3. every proposal row this transaction may mutate - the winner and every LIVE proposal involving
   either human - `FOR UPDATE` in ascending proposal id;
4. the exact current `CANDIDATE` view, the winner exactly `FORWARDED_TO_SECOND` and unexpired, the
   durable first-approval binding whose bound view is STILL the first recipient's current view;
5. `resolve_matching_proposal_validity_v1` - participation, grants, profile and requirement
   versions, disclosure authorities, policies and the canonical active-Introduction truth;
6. no `HELD` claim for either human; both participation pointers `FOR UPDATE` and `ACTIVE`;
7. `resolve_matching_proposal_prerequisites_v1` must answer `CLEARED`, as the LAST gate;
8. ONE `clock_timestamp()`, then the write region under the six deferred bindings: the
   `MUTUAL_MATCH_COMMITTED` transition through `append_matching_proposal_transition_v1`, the Shared
   World (`ACTIVE / INTRODUCTION / MUTUAL_MATCH`), two open episodes, the record, both facts, both
   claims, both `PAUSE -> PAUSED / ACTIVE_INTRODUCTION` acts superseding the exact `ACTIVE` acts,
   every competitor `-> CANCELLED_BY_COMPETING_MATCH` with private reason
   `COMPETING_MATCH_COMMITTED` (database-generated ids, because their number is private), the
   handoff package copied from the two exact views, the commit row, then the bindings flushed
   `IMMEDIATE`.

No advisory lock, no table lock, no direct transition insert, no second acceptance state, no
`USER_PAUSED`, no `STANDARD`, no `READ_ONLY_CLOSED`, no `RELEASED`: the migration refuses to deploy
a core that spells any of them, and the live producer censuses are equalities - exactly the core
produces the two reserved states, the `ACTIVE_INTRODUCTION` pause, a commit, a claim, a record or a
handoff; exactly the two frozen birth paths create a Shared World; exactly the one writer appends a
transition; exactly the revised approval writes a binding. Both boundaries are executable by no
application role; the `CW2-08` seam answers `NOT_EVALUATED` in production, so nothing can commit a
Match before the Launch Gate exists.

**Forward-seam reconciliation in the same branch, not a cleanup PR.** The 0110 future-relation
absence census is now an EQUALITY against the named `I07C_LIFECYCLE_RELATIONS` list with the proposal
column ban preserved; the 0112 "no reserved-state producer" and "no acceptance producer" assertions
are equalities against `commit_matching_mutual_match_v1`; the 0108/0109 censuses filter the shared
union by their own regexes; the 0082 forward-safety probe counts `introduction_records` as ARRIVED
instead of planting over a real relation. No historical migration was edited: the I-07C static
contract pins 0075, 0082 and 0108-0112 by git blob id.

### I-07C - lock order

Every `matching_setup_locks` row is acquired through the ONE entry point in globally canonical
ascending user-id order, never in competing-proposal order; then every mutable proposal row in
ascending proposal id; then both participation pointers; then the new rows. The human lock set of
one Match is provably exactly its own two humans, so a re-scan can never discover a human outside
the precomputed set. Two Matches sharing a human serialize on that human's lock; two disjoint
Matches sharing only a competitor serialize on its row and BOTH commit; two Matches sharing nothing
never wait. The real-PostgreSQL proofs pin every interleaving with a lock-wait barrier observed from
another connection.

### I-07C - why the deadline is decided on the birth instant

`CURRENT_TIMESTAMP` is the TRANSACTION timestamp, fixed before the transaction ever waits on a lock.
A Match that entered while its proposal was still live, waited on the canonical pair lock and
resumed after `expires_at` would therefore compare a moment that had already gone by and commit a
Match the proposal no longer authorized (review finding I07C-TIME-01). So the deadline is not part
of the early re-read: `commit_matching_mutual_match_v1` finishes every currentness, authority and
prerequisite check, captures the ONE canonical instant with `clock_timestamp()` immediately before
the irreversible write region, and decides `expires_at <= birth_at` there, with nothing written yet.
There is still exactly one Match clock and one persisted Match instant - the deadline decision and
every persisted moment are the same value - and the core's terminal self-assertion refuses ANY other
clock, `CURRENT_TIMESTAMP` included. Race `C16` is the proof: the Match is observably blocked on the
lower human's lock, its own `xact_start` is shown to precede the deadline, the deadline passes while
it is still waiting, and on release it fails `MATCHING_PROPOSAL_EXPIRED` with twelve zero
cardinalities - no commit, transition, World, episode, record, fact, claim, pause, cancellation or
handoff - after which the same request commits once the proposal is live again.

### I-07C - verifier commands

```bash
npm run verify:matching-mutual-match-introduction-persistence:integration
npm run verify:matching-mutual-match-commit-transaction:integration
```

Both need `DATABASE_URL` pointing at a FULLY migrated database and run in CI as one reported group
after the `I-07B` group. `verify-migration-0113.mjs` writes the Match graph directly as the table
owner - 0113 creates no command - inside transactions it rolls back, so what it proves is what the
database itself refuses, which binds the owner too; the one revised boundary, forward approval, is
exercised as the human. `verify-migration-0114.mjs` reaches every state through the real I-07A,
I-07B and I-07C boundaries as the humans involved, replaces the two fail-closed seams for the run and
restores them byte for byte, and proves: the happy path at one instant; exactly-once retry that never
reads the live World; every refusal class writing nothing; the production seam refusing LAST; the
NO-GHOST proof (a verifier-local late failure and a late unique violation each leave ZERO surviving
effects - no commit, transition, World, episode, record, fact, claim, pause, cancellation or handoff);
the third-member freeze through the frozen 0084/0085 governance; competing-cancellation neutrality
against expiry; and sixteen barrier-pinned two-connection races (same command, same proposal,
A-B vs A-C, A-B vs C-B, reversed UUID order, the four-human competing lock set, disjoint pairs, the
Match against a concurrent pause, opt-out, profile, requirement, disclosure, candidate-view and
first-approval-view change, and the deadline crossed while the Match is provably blocked).

## I-07D - Introduction Lifecycle, Progressive Disclosure and I-07 Closure v1 (migrations 0115-0118)

I-07C left two humans inside a born `ACTIVE / INTRODUCTION` Shared World with an `ACTIVE` Introduction
Record, two open membership episodes and two `HELD` claims - and no way for the Introduction to
progress or to end. I-07D owns the whole of that: owner-controlled progressive disclosure, the two
terminal outcomes and their one winner, explicit post-Introduction Matching reactivation, and the
ordinary communication the phase exists for. The four migrations ship, review and test together as
one slice.

`0115_introduction_progressive_disclosure_history_visibility_v1.sql` creates the disclosure substrate
and the Introduction half of historical visibility. A disclosure is ONE atomic act: the owner is
`auth.uid()`, the counterpart is DERIVED from the exact Introduction Record, and the grant and the
delivery happen together - so there is no window in which a permission exists without a delivery, and
no reusable "share everything with this person" object to revoke. The resource vocabulary is closed
at five broad categories - `PARTIAL_IMAGE`, `FULL_IMAGE`, `FULL_NAME`, `CONTACT_METHOD` and
`DEEPER_PERSONAL_FIELD` - with no generic kind and no JSON anywhere; the type-to-payload binding is
structural, so a text resource carrying a media reference is a constraint violation rather than a bug
a reviewer must catch. A partial image and a full image are two INDEPENDENT resource versions and
neither authorizes the other. Image references are opaque server-side media object identities,
CHECKed exactly as 0089 CHECKs a voice note: not a URL, no query, no fragment, no credential-shaped
token. Every delivered disclosure becomes real Shared history - an I-04F history item whose exact
baseline audience is the owner and the counterpart and whose exact material authority is the owner
alone, plus the reserved `EXPLICIT_DISCLOSURE` material 0089 created and gave no producer, plus an
`INDEPENDENT_TARGET_TRUTH` provenance edge, because the owner establishes their own truth and no
Matching private reasoning is read to decide what to disclose. Non-reciprocity is structural: there
is no code path that could create a reverse row.

The same migration extends the ONE canonical historical visibility entry point,
`resolve_shared_world_history_visibility_v1`, FORWARD-ONLY. Its Standard branches are preserved
exactly - the same union of membership-period visibility and explicit history grants, the same
temporal bounds, the same availability dominance. The `ACTIVE / INTRODUCTION` branch is strictly
NARROWER: an exact currently-open matched episode is required and visibility is the baseline-audience
conjunction alone, because at v1 an Introduction has exactly two humans and no add, remove or rejoin
flow, so there is no absence period for a history package to bridge. `0088`'s closed reader gains the
failed-Introduction branch over a NARROW Introduction entitlement family of its own - the
`shared_world_standard_*` tables are named for Standard closure and stay Standard-owned. And
`delete_shared_world_owned_material_v1` gains exactly one branch, named by kind: an
`EXPLICIT_DISCLOSURE` loses its typed payload when its owner deletes it, while the resource version,
its grant fact and its material envelope survive as non-content audit identity.

`0116_introduction_terminal_lifecycle_v1.sql` owns the two terminal outcomes and makes "exactly one"
a property of the database. Both converge on `introduction_terminal_commits`, written LAST, under
`UNIQUE (introduction_record_id)`: SUCCESS versus END, END by A versus END by B and two competing
commands of either kind all resolve to one surviving row, because the loser violates a unique index
rather than losing a procedural comparison. SUCCESS requires BOTH matched humans to hold a CURRENT
approval over ONE exact immutable transition version whose payload is fixed by CHECK; approval is an
immutable act chain plus one pointer, the human is `auth.uid()` with no actor parameter, and
withdrawal works right up to the commit. The commit itself derives NO actor: system execution may run
only BECAUSE both approvals exist, and the deploy-time assertion refuses a commit that reads
`auth.uid()` or writes an approval. END is unilateral by either matched human, needs no counterpart
act, and is deliberately NOT gated on the CW2-08 seam - a safety system may restrict what a human can
create, disclose or continue, but it must never make them unable to leave.

`0117_post_introduction_matching_reactivation_v1.sql` owns the one narrow boundary that may cross a
reserved post-Introduction pause. There is no automatic restart. Eligibility is proven from ONE exact
chain of immutable identities - the current act, the act it supersedes, the exact I-07C
`ACTIVE_INTRODUCTION` pause or I-07D `POST_*` act, the terminal commit, its terminal Introduction
Record and this human's RELEASED claim - and never from a timestamp or a latest-record inference.
Every current truth is revalidated through the canonical I-07A and I-07B resolvers rather than a
second copy of their logic, and the CW2-08 seam is the LAST gate. The frozen I-07A ceilings are not
widened: the generic resume stays USER_PAUSED-only and the generic activation still refuses an OFF
that descends from a pause it may not lift.

`0118_introduction_ordinary_shared_material_v1.sql` closes a gap independent review found: after a
Mutual Match the two humans were given a Shared World they could not actually speak in. CW2-03
requires Shared v1 to carry `HUMAN_TEXT`, `HUMAN_VOICE_NOTE` and `QANDEEL_PARTICIPATION`, and the
`ACTIVE / INTRODUCTION` phase exists precisely so QANDEEL can welcome the pair, break the ice,
surface safe differences and agreements and propose the transition to Standard - but 0115 gave the
phase exactly ONE producer, the reserved `EXPLICIT_DISCLOSURE`, and 0090's two ordinary commit cores
still refused every World that was not `ACTIVE / STANDARD`.

The fix is forward-only and deliberately small. 0090 itself anticipated it: its header says the
SCHEMA is not Standard-only and that a later reviewed Introduction producer would compose the same
relations. This migration is that producer, and it is not a NEW one - it REPLACES the two existing
cores through `CREATE OR REPLACE` so the SAME primitives serve both World modes. There is no second
material store, no second history model, no Introduction-specific commit path and no parallel truth
to reconcile later; the two typed human entry points delegate to the one core and are not touched at
all. In each core exactly one gate changes - `ACTIVE` and `STANDARD` becomes `ACTIVE`, and then
either `STANDARD` as before or `INTRODUCTION` while that World's Introduction Record is still
`ACTIVE` - and exactly one invariant is ADDED on the Introduction branch alone: the derived audience
must be exactly two humans. Everything else is preserved verbatim, including the human actor from
`auth.uid()`, QANDEEL as a system actor that derives no human at all, the World-row-first lock
order, the durable request identity and its three idempotency passes, the derived-never-supplied
audience, and the exact frozen I-03 effective-context, disclosure-gate, revalidation and readiness
evidence envelope. The Introduction envelope is the same as Standard or STRICTER, never looser: no
new privacy authority arrives with the phase, no Matching Context Grant is transferred or consulted,
no third member can exist, and no application role gains EXECUTE on anything.

Nothing downstream needed changing, which is the strongest evidence that the canonical model was the
right one to extend. 0115's Introduction visibility branch resolves history items by the
baseline-audience conjunction alone and never filtered on material kind, so ordinary material is
visible to exactly the two humans the moment it commits and an `EXPLICIT_DISCLOSURE` and a
`HUMAN_TEXT` sit in ONE history. 0116 snapshots the closed view through that same ONE visibility
entry point, so END freezes ordinary material into the Introduction closed-view entitlement
automatically; SUCCESS moves the World to `STANDARD` and touches no history at all, so the same
material continues into the Standard World with nothing copied, rewritten or re-derived. Both
terminal cores take the World row first, exactly as these cores do, so commit-versus-END and
commit-versus-SUCCESS serialize on it with no hybrid and no partial outcome. Migration 0090 is NOT
edited; its runtime verifier is reconciled additively instead.

### I-07D - the published cross-domain lock order

A terminal Introduction crosses Shared World and Matching, so it publishes one order and both cores
take it: the exact Shared World row `FOR UPDATE`; the exact Introduction Record; BOTH humans'
`matching_setup_locks` rows in canonical ASCENDING user-id order through the frozen 0111 helper -
never in role order, never in pair direction order, never incrementally per counterparty; then the
membership episodes, participation pointers, approval pointers and HELD claims in deterministic
identity order; then the entitlement snapshot, the terminal event, the participation acts and the one
terminal commit row. No advisory lock, no table lock, no process mutex.

Progressive disclosure takes the World row and then the exact Introduction Record, and acquires NO
Matching setup lock: after the Match the Shared World lifecycle is independent, and taking one here
would re-couple Matching permission to Shared disclosure and invent a deadlock surface the law does
not require. Approval and withdrawal take the same World-first order as the terminal commit, which is
what makes a withdrawal that wins the World lock able to make the commit observe a missing approval
and an approval that loses it observe a closed Introduction. Reactivation is a ONE-HUMAN Matching act
and takes exactly the locks one is entitled to: the caller's own setup row, then their own
participation pointer.

ONE database-owned instant is captured per terminal transaction, AFTER every lock wait and every
currentness check, immediately before the irreversible writes, and every effect of that one event
uses it. The I-07C lesson is explicit here: `CURRENT_TIMESTAMP`, `now()` and `transaction_timestamp()`
are all settled before a lock wait begins and can therefore decide state that changed while the
transaction was waiting.

### I-07D - verifier commands

```bash
npm run verify:introduction-progressive-disclosure:integration
npm run verify:introduction-terminal-lifecycle:integration
npm run verify:post-introduction-matching-reactivation:integration
npm run verify:introduction-ordinary-shared-material:integration
```

All four need `DATABASE_URL` pointing at a FULLY migrated database and run in CI as one reported
group after the `I-07C` group. Every fixture reaches a live Introduction through the REAL I-07A,
I-07B and I-07C boundaries as the humans involved, never by a direct write, and every seam replaced
for a run is restored byte for byte on every path. `verify-migration-0115.mjs` proves the eighteen
progressive-disclosure scenarios the contract requires - exact counterpart delivery, no third viewer,
no reciprocal authority, independent image versions, structural payload separation, exact
idempotency, refusal outside `ACTIVE / INTRODUCTION`, the production seam refusing with zero effects,
owner deletion destroying the payload and the effective visibility, and no contact route created -
plus the six visibility branches and a NO-GHOST proof. `verify-migration-0116.mjs` proves the success
authority model, the unilateral end, the exact committed shape of both outcomes at one instant, the
one-winner substrate with its key proven load-bearing, terminal idempotency that never re-reads live
state, Standard continuity after SUCCESS, a later Standard end reactivating nothing, both NO-GHOST
proofs, and nine barrier-pinned two-connection races (SUCCESS versus END in both directions, END
versus END, the success commit versus approval withdrawal in both directions, competing success
commands, disclosure versus END and versus SUCCESS in both directions, END versus owner deletion, the
terminal transition versus `TURN_OFF` in both directions, and versus a Matching Context Grant
revoke). `verify-migration-0117.mjs` proves the three real reactivation paths, both frozen I-07A
ceilings still refusing with the resume ceiling proven load-bearing, the full revalidation set, that
nothing revives, that one lineage is crossed at most once, the I-07 phase-closing forward contracts on
the live catalog, and two barrier-pinned races.

## QAN-CW-REM-01 - Shared historical authority resolution (migration 0119)

`0119_shared_historical_authority_remediation_v1.sql` corrects the accepted `ASSURE-F02` finding of
the Connected Worlds phase-wide architecture assurance. The canonical QANDEEL Shared material
producer ended its authority resolution with `ELSE 'RESOLVED_NO_HUMAN_REQUIREMENT'`, so a
`QANDEEL_OUTPUT` or `QANDEEL_ANALYSIS` committed with no `MATERIAL_DEPENDENCY` and no
`REASONING_DEPENDENCY` was durably recorded as a POSITIVELY PROVEN EMPTY human requirement and its
history item written `NO_HUMAN_APPROVAL_REQUIRED`. Both downstream widening paths then accepted it:
the frozen I-04F history package admits a zero-approver manifest precisely when every item says
approval-free, and the frozen I-05A publication authority admits a zero-approver package. Nothing had
proved anything; the absence of a caller-supplied dependency array was being read as proof about
protected humans. It bites hardest in `ACTIVE / INTRODUCTION`, the phase whose purpose is QANDEEL
speaking about BOTH matched humans while the dependency vocabulary has no representable edge for the
Match handoff those observations come from.

**The resolution changes in two places.** A QANDEEL commit that reaches the end of the resolution with
no enumerable required human now records `UNRESOLVED_ADDITIONAL_HUMAN_REQUIREMENT` - the state this
repository already used for exactly this fact, on exactly this rationale, for the reasoning-bearing
case. `INDEPENDENT_TARGET_TRUTH` is unchanged and still written: it is provenance, it is true, and it
was never a protected-human clearance. No approver is invented, no counterpart is turned into one,
World membership is still not an authority, and no signature gained a parameter. `RESOLVED_NO_HUMAN_
REQUIREMENT` becomes unreachable from this producer, which is the honest state of the repository, and
stays representable so a later reviewed subject-authority resolver re-enables it additively.

**And an unresolved source makes an unresolved target** (`REM01-AUTH-01`, found by independent interim
review of this change). The producer classified a target from its known approver COUNT alone, so a
target whose `MATERIAL_DEPENDENCY` source was itself unresolved inherited that source's known owners,
reached `WHEN approvers > 0`, and was recorded `RESOLVED_EXACT_HUMAN_REQUIREMENT` — laundering the
source's unknown half away in exactly one edge, and then transitively, which would have made the
correction above cosmetic for every descendant. A `MATERIAL_DEPENDENCY` means the target REPRODUCES
its source, so it inherits the source's whole requirement, and the known half does not answer the
unknown half. The new arm is evaluated BEFORE the known-owner arm, and source state is read through
the same two-state predicate migrations `0093` and `0105` already use, so missing source-side
authority metadata fails closed for the same reason an unresolved one does. **The known approver rows
are still derived and still written.** An unresolved target with known required humans is a shape
this repository has produced since I-04G for the mixed reasoning case and reads correctly everywhere.

**Ordinary participation is untouched.** The material still commits, its exact baseline audience still
sees it through the same resolver in both frozen World modes, and QANDEEL can still speak. What fails
closed is a LATER AUDIENCE WIDENING of material whose protected-human requirement was never
established.

**Four surfaces, each necessary.** The PRODUCER stops writing the unproven state. The RECONCILIATION -
`reconcile_shared_world_material_historical_authority_v1`, postgres-only, fail-closed-direction-only,
idempotent - moves rows already written under the old arms forward on the authority-resolution relation
migration 0090 created for exactly that purpose; it writes one column of one relation and rewrites no
source body, provenance identity, instant, baseline viewer, approver row or dependency edge, and the
frozen `authority_requirement_mode` immutability trigger is neither disabled nor bypassed, so a
reconciled item keeps the mode its original commit really used and is refused by CURRENT state rather
than by a rewritten past. It moves **two** shapes: the unproven clearance written directly, and the
`RESOLVED_EXACT_HUMAN_REQUIREMENT` rows that depend, directly or transitively, on a source that is not
itself positively resolved — the same defect one edge later. The closure follows `MATERIAL_DEPENDENCY`
forward from every source that is not exactly resolved; `0089`'s strict source-precedes-target CHECK
makes that graph acyclic, so one traversal really is the fixed point, and the migration refuses to
deploy unless the one-edge residue is zero, which by induction witnesses the whole fixed point. The GRANT BOUNDARY re-asks under the World lock, because the frozen
preparation-time trigger cannot cover a manifest prepared BEFORE the correction and a manifest is
immutable. EFFECTIVE VISIBILITY stops an already-committed grant from continuing to widen: the grant
row and the `HISTORY_GRANTED` fact are retained as durable evidence, and the grant basis - and only
the grant basis - stops carrying currently-unresolved material, in the ACTIVE branch and in the
`READ_ONLY_CLOSED / STANDARD` snapshot alike, with the membership-period basis untouched. The
Introduction closed snapshot needs no such subtraction and gets none: its branch has no grant basis at
all, so every item it can hold is already a baseline item of the human holding it.

**The Public half is composition, not modification.** No Public code changes. Migration 0093's
preparation and the 0105 replacement of `derive_public_publication_authority_v1` both already require
a Shared source to be in one of the two RESOLVED states and both already raise
`PUBLIC_EXPERIENCE_SOURCE_AUTHORITY_UNRESOLVED`; `derive_public_continuing_eligibility_v1` already
turns that raise into `PUBLICATION_AUTHORITY_INVALIDATED`. Correcting the source state is the whole
Public fix, and no Public lifecycle moves - this task is about authority invalidity, not source
deletion, and the frozen rule that source unavailability alone creates no retroactive withdrawal is
untouched. Historical migrations `0075`-`0118` are byte-identical.

### QAN-CW-REM-01 - verifier command

```bash
npm run verify:shared-historical-authority-remediation:integration
```

`verify-migration-0119.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database and runs in CI
after the I-07D group. It commits through the REAL frozen boundaries rather than writing the rows it
then reads: a zero-dependency output commits and reaches its exact baseline audience in a Standard
World and in a live Introduction reached through the real I-07A, I-07B and I-07C ladder; it records
UNRESOLVED and never the proven-empty clearance; reasoning-only, exact-material-owner and human
material are all proven non-regressed; and a derivative cannot launder a zero-dependency output back
to proven-empty. The reconciliation is proven on a row seeded in EXACTLY the shape the pre-remediation
producer wrote - migration 0119 makes that state unreachable from the boundary by design, so the old
row is reproduced rather than faked by falsifying immutable history - and is proven idempotent, narrow
and history-preserving by full before/after equality. The widening matrix packages, approves, grants
and closes a World through the real frozen primitives, and the Public matrix prepares, reaches review
and publishes through the real ones with the CW2-08 seam simulated inside the transaction and restored
byte for byte.

It also decides the provisional `ASSURE-F04` cross-World row-lock finding on real PostgreSQL. The
claimed cycle is reconstructed from the live function bodies - `prepare_public_experience_manifest_v1`
locks Shared World rows by the World ids the CALLER named but locks Shared materials by id alone, and
migration 0089 orders dependency edges TEMPORALLY rather than on the uuid, so a target may sort below
its source and the deletion's `X then Y` crosses every other site's ascending order - and then decided
by a three-connection race whose interleaving is pinned on an observable lock wait and whose verdict
is read from PostgreSQL's own deadlock accounting, never from a sleep. Migration 0119 changes no
locking statement: the verdict is evidence, not a silent repair.

## QAN-CW-REM-02 - Matching proposal temporal correctness and exact-view command identity (migration 0120)

`0120_matching_proposal_temporal_exact_view_remediation_v1.sql` corrects two accepted findings of the
Connected Worlds phase-wide architecture assurance, and the two interim-review findings that proved
each of those corrections was still short of its own rule. All four are defect CLASSES that `I-07C`
already found and fixed at one site each, in migration `0114`, while the sibling `I-07B` sites in
migration `0112` kept them.

**`ASSURE-F01` - a transaction clock decided a deadline after a lock wait.** Both proposal-delivery
paths took the canonical two-human lock, then compared `expires_at` against `CURRENT_TIMESTAMP`, then
disclosed. `CURRENT_TIMESTAMP` is the TRANSACTION-START timestamp in PostgreSQL - and so are `now()`,
`transaction_timestamp()` and `statement_timestamp()` - so it is settled BEFORE the command ever waits
on that lock. A delivery that began while the proposal was live, blocked for minutes, crossed
`expires_at` while blocked and then resumed compared a moment that had already gone by and disclosed
protected proposal material after the real deadline.

**`REM02-TIME-01` - and "before the first irreversible write" means the first write.** Moving that
decision to just before the disclosure gate was still too early. `materialize_matching_recipient_view_
core_v1` re-enters the pair lock, answers its own view idempotency, derives the audience, re-reads the
eligibility snapshot, revalidates the subject's CURRENT setup authority, reads the Product field
policy, reads the permitted conclusion, resolves the canonical first name, takes the recipient's
view-state row `FOR UPDATE` and scans every approved value through the output filter - and the deadline
can cross during all of it. So the ONE final decision moved INTO the gate, at its real first-write
boundary:

```text
historical existing-view retry          -> answered, before any deadline decision
canonical pair lock, every current gate
view-state row FOR UPDATE
every field, policy, name and value check
delivery_at := clock_timestamp()
expires_at <= delivery_at               -> MATCHING_PROPOSAL_EXPIRED
INSERT INTO matching_recipient_proposal_views   -- the first write
```

There is exactly ONE wall-clock decision on the delivery path, not two: the two delivery cores now read
no clock at all, and the gate reads exactly one - which is also what the recipient's current-view
pointer records as its `updated_at`, so the gate is single-clocked the way the Mutual Match is. The
refusal is the existing `MATCHING_PROPOSAL_EXPIRED`, and an already materialized view answers its own
retry before the decision, because history is not re-decided.

**The sweep is a class correction, not a global clock replacement.** Every transaction-fixed clock in
the proposal choreography was classified. The other three are left exactly as they are, because in each
of them a stale clock can only refuse, delay or shorten. Preparation's cadence window moves its lower
bound EARLIER and therefore counts MORE prior proposals and refuses more often; preparation's deadline
is minted from the one coherent transaction instant `prepared_at` also carries, and an older clock
yields a SHORTER life, so replacing it would have LENGTHENED every proposal; and the protective expiry
terminal's `expires_at > CURRENT_TIMESTAMP` refusal can only decline to fire, never end a proposal that
is not really past its deadline. The four human decisions read no clock at all. The terminal
self-assertion pins all three of those in place, so a later sweep cannot tidy them away.

**`ASSURE-F08` - three human-decision retries proved no exact view.** Each of the four `I-07B` human
decisions takes `p_expected_view_id`, because a consequential human act is authorized by the exact
recipient view version that human saw. Migration `0114` made the `FIRST_FORWARD_APPROVED` retry prove
it. Its three siblings - the first decline, the second decline and the withdrawal - still answered
historical success from the transition alone, so a retry carrying a DIFFERENT view received the
original committed answer, which is a different request answered under a reused command id.

**`REM02-IDEM-01` - and the two DELIVERIES had the same defect.** A delivery retry reconstructed the
delivered view from the recipient's CURRENT view pointer, and never compared `p_permitted_conclusion_
id` at all. The frozen `I-07B` model says in so many words that a recipient view is an immutable
version, that currentness is a pointer which may move forward, and that a superseded view remains
historical truth - so a mutable pointer cannot be the durable identity of a historical command. And the
permitted conclusion is an immutable input that determines the immutable view being delivered, so same
command, same view, different conclusion is a DIFFERENT REQUEST.

**Three bindings, three different authority facts.** Migration 0120 adds two relations and replaces
none:

```text
matching_forward_approval_view_bindings   what the first party APPROVED   (0113 / 0114)
matching_proposal_delivery_view_bindings  what QANDEEL DELIVERED          (0120)
matching_proposal_decision_view_bindings  what a human TERMINALLY DECIDED (0120)
```

Each producer writes its binding in the same transaction as its transition, and each retry answers from
that durable row: the same immutable request is the historical result, any other view - or, for a
delivery, any other conclusion - is `MATCHING_COMMAND_ID_CONFLICT`, and a committed transition whose
binding is absent is `MATCHING_DELIVERY_CONTRADICTORY_STATE` or
`MATCHING_DECISION_CONTRADICTORY_STATE`. A delivery retry reads the conclusion from the IMMUTABLE bound
view rather than from a second copy of it. Withdrawal keeps `p_expected_state` as part of its command
identity, because `WITHDRAWN` is legal from three states, and now compares both.

**The bindings are structural rather than conventional.** The state fixes the role by CHECK; the role
fixes the bound view's own role by foreign key; the view is bound to THIS proposal FOR THAT HUMAN by a
second one; the transition is bound to this proposal and this exact state by a third; and the frozen
`0110` audience CHECK then pins the view's recipient to exactly one of the proposal's two members. A
binding to another proposal's view, another human's view, or a role the state does not permit is
unrepresentable. Both relations are append-only through the `0110` mutation guard, have row level
security on with no policy, and are reachable by no application role. One additive candidate key -
`UNIQUE (id, recipient_role)` over the recipient-view primary key - is the only predecessor change, and
it refuses nothing `0110` accepted.

**Transitions committed before `0120` are left exactly as they are.** No historical exact-view evidence
is invented. Such a transition keeps its row, its view rows, its private terminal reason and its
terminal proposal lifecycle; nothing is backfilled and nothing is deleted. What its command can no
longer do is claim an equivalent retry, because it cannot prove the view that authorized or carried it -
so that retry fails closed, which is the same answer `0114` chose for a forward approval with no
binding. Historical migrations `0075`-`0119` are byte-identical.

### QAN-CW-REM-02 - verifier command

```bash
npm run verify:matching-proposal-temporal-exact-view-remediation:integration
```

`verify-migration-0120.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database and runs in CI
after the `QAN-CW-REM-01` verifier. It drives the real boundaries throughout. The cross-deadline races
are barrier-pinned rather than timed, and there are two kinds. The OUTER pair-lock races hold exactly
the row the canonical two-human lock takes while the delivery blocks on it from another connection; the
waiter's own `xact_start` is proven to PRECEDE the deadline it will be refused against, the real
database clock is watched until the deadline passes, the waiter is confirmed to be STILL blocked, and
only then is the lock released. The INNER race puts the wait past the pair lock and inside the
disclosure gate itself, by making the canonical first-name seam - which this verifier already replaces,
and whose future implementation is a real lookup that can wait - block on one inert serialization row
belonging to a third human who is no part of the pair. Both require ZERO surviving delivery effects: no
view, no fields, no pointer, no transition, no binding, and a proposal left exactly where it was. The
first-recipient and second-recipient proofs are independent. The SAME outer interleaving is then run
against the pre-fix decision, installed from the canonical `pg_get_functiondef` text and proven to have
changed it, to show that a transaction-fixed clock really does disclose after the real deadline; the
canonical definition is restored byte for byte and the teardown re-reads it rather than trusting the
restore.

The delivery identity matrix commits each delivery through the real boundary and proves the binding,
the same-view-and-conclusion retry, the different-view conflict, the different-conclusion conflict, the
missing-binding refusal for both states with nothing inferred and no new view materialized, and that a
current view pointer moved AFTER the delivery changes no retry identity. The exact-view matrix does the
same for the three decisions, and adds the full withdrawal matrix over prior state and view together,
the roll-back-together proof, and five wrong binding shapes refused by the database itself. The
non-regression half re-proves the `0114` forward approval in all three directions, a full Mutual Match
on the exact bound approval view, the `I07B-CONC-01` view-supersession race, that no binding reaches any
recipient projection while the neutral outcome vocabulary is unchanged, and that the CW2-08 gate still
holds the four consequential boundaries while withdrawal still ends a human's own exposure without it.

## QAN-CW-REM-03 - Public/Replay current-consent composition and Public historical command truth (migration 0121)

`0121_public_replay_consistency_historical_retry_remediation_v1.sql` corrects two accepted phase-wide
assurance findings that are the same mistake in two shapes: a CURRENT answer and a HISTORICAL answer
read from the same mutable place.

**ASSURE-F03.** A Replay distribution to the Public World is ONE human consent act recorded in TWO
evidence stores. Migration `0104` makes that structural - a `PUBLISH_TO_PUBLIC_WORLD` approval MUST
carry `linked_public_approval_id` and every other destination MUST NOT - and `0105`'s withdrawal
already honoured it by withdrawing both halves. The EFFECTIVE-STATE derivation did not: it read only a
Replay withdrawal event and the Replay fingerprint, so a human who withdrew their canonical Public
publication approval directly, through the one Public withdrawal primitive, left the Replay approval
still answering `EFFECTIVE`. The derivation now COMPOSES the canonical `0094` answer for the exact
approval row the consent act committed. Any explicit human withdrawal of either half is `WITHDRAWN`;
a superseded or unresolvable linked Public approval is `SUPERSEDED`; a non-Public destination has no
linked approval and is unchanged. No Public consent rule is re-implemented inside Replay, no synthetic
Replay withdrawal event is invented, and no historical row is touched.

**ASSURE-F09.** Five Public command families answered a committed retry by reading
`public_experiences.current_lifecycle`, the current `experience_revision`, the current
`public_identity_display_state` or the current disappearance record. Section 2 of the migration
carries the complete census of every Public consequential command family with durable idempotency,
with a verdict per answer field; three families were already correct and one - the Public withdrawal -
reads a derivation that is PROVEN pinned to `WITHDRAWN`, so neither is touched.

The correction reads the exact evidence each command already left. The three lifecycle-moving commands
write their lifecycle event with `id = p_command_id`, so the historical answer is not a temporal
question at all - it is an identity binding that already exists, and the retry reads the event that
command id names, validating the Experience, the version, the lifecycle and the command's own instant
before it answers. It is deliberately NOT a "latest event at or before the committed instant"
reconstruction: `occurred_at` is not a uniqueness key, so time is strictly weaker than the identity
already recorded (`REM03-HIST-01`).

A disappearance command can commit an answer WITHOUT moving a lifecycle - `STILL_ELIGIBLE`,
`ALREADY_ABSENT` and both `NOT_APPLICABLE` branches write no event - so it has no event of its own
to bind, and that family records its exact answer instead: three typed columns written atomically with
the transition it reports, behind a `BEFORE INSERT` guard that makes carrying them structural. That
includes the case the frozen retry got outright wrong, where a `STILL_ELIGIBLE` answer that returned
NULL was replayed as the command's target version. Temporal reconstruction survives only as a bounded
LEGACY fallback for a pre-`0121` no-op, reachable from exactly one place and failing closed on
ambiguity. The Public Identity label gets the same typed treatment, because it has no history relation
by design; a command committed before `0121` reconstructs its answer only while its committed
`label_revision` still equals the current one - a witness, not a guess - and fails closed otherwise.

**The two answer-carrying histories are append-only (`REM03-HIST-02`).** Making
`public_identity_commands` and `public_experience_disappearance_commands` authoritative for an exact
historical answer changes what has to be true of them. `0093` and `0099` gave them RLS, zero policies
and revoked privileges, which is the right protection for a request log and the wrong one for an
answer: a privilege binds roles, not the table owner, and says nothing about what a row may BECOME.
Both now carry a `BEFORE UPDATE OR DELETE` guard through one shared rejection function - the same
shape the Public domain already uses for versions, lifecycle events, approvals, withdrawals,
publication state and the sealed disappearance record - refusing every UPDATE and every DELETE for
every role, `postgres` included. There is no exception for the new answer columns, no
application-facing update primitive, and no backfill: a pre-`0121` row keeps its NULL answer and is
still reconstructed from immutable evidence or refused. A terminal self-assertion pins both triggers
from `pg_trigger` - enabled, `BEFORE`, `ROW`, `UPDATE` and `DELETE`, and pointing at the shared guard
- so a later migration that dropped or weakened either one fails at the end of this one.

**The cross-domain withdrawal race (`REM03-CONC-01`).** The sequential proofs show that a direct
Public withdrawal is composed the moment it exists; they do not answer the concurrent question. The
Replay authorization checks the composed consent EARLY, under the Replay locks, and reaches the
Public destination LATE, so a human can take the Public half back in between. What closes that window
is the canonical Public boundary: `publish_public_experience_v1` re-derives every required approval's
CURRENT effective state under the Public World lock, and the whole authorization is one transaction.
No lock was added for this - the invariant either already held through the canonical Public
serialization and revalidation or it did not - and the verifier proves it on real PostgreSQL with the
interleaving pinned by `pg_blocking_pids` rather than by timing.

```sh
npm run verify:public-replay-consistency-historical-retry-remediation:integration
```

`verify-migration-0121.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database and runs in
CI after the `QAN-CW-REM-02` verifier. It drives the real boundaries throughout: it withdraws the
Public half through the canonical primitive by its own name and requires the Replay half to become
non-effective with no Replay withdrawal event in existence, prepares a second Public-linked package to
supersede the first through the product path rather than a simulation, requires the distribution to
refuse with `REPLAY_DISTRIBUTION_APPROVAL_NOT_EFFECTIVE` and leave nothing authorized and nothing
published, and re-proves that `SHARE_EXTERNALLY` and `DOWNLOAD` behave exactly as they did. The
historical half takes real Experiences through draft, package, approval, READY, publication and
disappearance, and asks each committed command its own retry after the state it used to read has
really moved.

It also proves the append-only guards against the LIVE triggers as the table owner - every answer
column, every identity column, the request, the instant, and a write that changes nothing at all -
and proves that the canonical INSERT paths of both families still commit, because a guard that broke
writing would pass every other check. Finally it runs the cross-domain race on three connections: a
holder takes the canonical Public World serialization row, the direct Public withdrawal queues on it
first, the Replay authorization passes every Replay-side gate and queues BEHIND the withdrawal -
proved by `pg_blocking_pids` and by the relation it is waiting on, which is what shows it got as far
as the Public destination - and on release the withdrawal commits first and the authorization fails
closed inside the canonical Public revalidation with `PUBLIC_EXPERIENCE_APPROVAL_NOT_EFFECTIVE`,
leaving zero authorization, zero publication effect and zero synthetic Replay withdrawal event. The
opposite linearization, where the authorization owns the serialization point first, is proved to be
allowed: it commits, and the withdrawal commits after it.

## QAN-CW-REM-03 - Introduction disclosure deletion-time privacy erasure (migration 0122)

`0122_introduction_disclosure_privacy_erasure_v1.sql` closes `ASSURE-F06`. Migration `0115`
destroys the payload of an owner-deleted `EXPLICIT_DISCLOSURE` and keeps its audit identity, which is
the right shape - but it also kept `introduction_disclosure_commands.payload_digest`, an unsalted
SHA-256 of the exact disclosed bytes, and `request_ref`, a digest over the whole request with that
digest inside it. Every other input of that request survives deletion in plain form on the same row, so
both are practical offline verifiers of a payload drawn from a deliberately low-entropy vocabulary: a
name, a contact route, one bounded personal field. An attacker holding either could test guesses until
one matched, after the owner had exercised deletion.

A stored salt solves nothing - whoever reaches the row reaches both - and a secret-keyed verifier would
introduce a key lifecycle this repository does not own. So the verifier is DESTROYED with the payload.
`verifier_state` is explicit (`PRESENT` / `ERASED_BY_OWNER`), a CHECK makes the state and the
columns one fact in both directions, and the blanket append-only trigger is replaced IN PLACE, under
the same name, by a guard that permits exactly the one-way `PRESENT -> ERASED_BY_OWNER` transition -
and only when canonical truth already proves the owner deleted it: an `EXPLICIT_DISCLOSURE` material,
a `DELETED_BY_OWNER` history item, and no payload row of either form. Every other UPDATE and every
DELETE stays refused, every audit identity column is pinned, and no replacement digest or
payload-derived tombstone is representable. Owner deletion performs the erasure in the same transaction
at the same instant, after the terminal transition the guard requires as its proof, and refuses to
report success while any verifier survives. Rows already deleted before this migration are reconciled
on the same canonical predicate; a payload-absent row whose history is NOT `DELETED_BY_OWNER` fails
deployment rather than being redacted as though an owner deletion had happened.

Exact payload equivalence can no longer be proven for an erased command, so any retry of it fails
closed with one bounded class. It ignores nothing, compares against nothing, reconstructs nothing and
recreates nothing. The refusal is reachable only when every SURVIVING immutable request identity field
still matches - the owner, the World, the resource version, the material, the history item, the grant
event AND the resource type. `resource_type` is an immutable input, is not content-derived and is
retained as audit identity, so an erased `FULL_NAME` retried as a `CONTACT_METHOD` is still the command
conflict the surviving evidence can prove (`REM03-ERASE-ID-01`). Only content identity is intentionally
unknowable. A stranger still meets the frozen command conflict and learns nothing about whether a
disclosure was deleted.

```sh
npm run verify:introduction-disclosure-privacy-erasure:integration
```

`verify-migration-0122.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It delivers
real disclosures of every text and image type through the canonical boundary, deletes them through the
canonical owner-deletion capability, and then asks the database the attacker's question directly: the
digest of a CORRECT guess of the deleted payload must match nothing that survived. It proves the full
audit identity is unchanged column by column, that the resource version and the grant fact outlive the
payload, that a legacy already-deleted row is erasable through the guard while a contradictory one is
refused, that the counterpart's view carries no tombstone and no placeholder, and that the erasure
admits no way back.

## W1B-01 - Account identity and first use (migration 0123)

`0123_account_identity_first_use_v1.sql` gives the account row, `public.users`, the identity P1 §2
froze and the durable state the one-time first-use Welcome needs. It is additive and forward-only:
three nullable columns (`name`, `login_id`, `first_use_completed_at`), their shape checks, a pair rule
(an account has a Name and a Login ID together, or neither), and one unique index on the canonical
lowercase `login_id`, which is what makes the Login ID unique case-insensitively. Every existing row
keeps NULL: no fallback name and no generated Login ID is invented for it.

Migrations 0001 and 0002 are untouched. The 0002 trigger still creates exactly one bare row per
`auth.users` insert; a SECOND trigger, `provision_qandeel_user_identity`, fires after it (same event,
name order) and copies the two bounded sign-up values - `qandeel_name`, `qandeel_login_id` from the
sign-up metadata - into that row, trimmed and lowercased. It reads them once, at insert: nothing in
QANDEEL reads `auth.users` metadata afterwards. Malformed or duplicate values refuse the whole
`auth.users` insert, so a modified client meets the database's rules, not the app's. An account created
without either value keeps the bare row.

Three functions serve the Product: `login_id_is_available_v1(text)` answers a boolean only, and only
to `service_role` (the QANDEEL API's server channel); `read_account_first_use_v1()` is the caller's own
Name, Welcome state and whether they have ever committed a turn, under their own row-level security
(`SECURITY INVOKER`); `complete_first_use_welcome_v1()` idempotently completes the caller's own Welcome.
No client gains a table write on `public.users`.

```sh
npm run verify:account-identity-first-use:integration
```

`verify-migration-0123.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. Inside one
rolled-back transaction it gives `auth.users` the `raw_user_meta_data` column real Supabase has, signs
accounts up through `auth.users`, and proves exactly one account row per sign-up, the trimmed Name and
canonical Login ID, the NULL identity of an account created without them, case-insensitive duplicate
refusal, seventeen malformed shapes refused with no auth account left behind, the grammar's legal edges,
the availability boolean and its grants, the caller-only first-use read and idempotent Welcome
completion, and that a new account still owns Sessions and turns through the existing foreign keys and
row-level security.

## W2-01 - Login ID sign-in resolution (migration 0124)

`0124_login_id_sign_in_resolution_v1.sql` adds one function and changes no table, row, trigger or
grant. P1 §3 lets a reader sign in with `Login ID OR Email`, while Supabase Auth validates a password
only against an Email, and no client may learn which Email belongs to a Login ID. So the resolution
lives here and is reached ONLY by the QANDEEL API's server channel, inside its Login ID sign-in exchange:
the API spends the answer at once on the provider's own password grant and returns only the provider's
verdict - never the Email - to the caller.

`resolve_login_id_sign_in_email_v1(text)` is `SECURITY DEFINER` with an empty `search_path`. It answers
the Email of the account holding the Login ID, compared in its canonical lowercase form (so
case-insensitively, exactly like `users_login_id_key`), and NULL for an unknown or malformed Login ID.
EXECUTE is revoked from PUBLIC, `anon` and `authenticated` by name and granted to `service_role` only.
`auth.users` is read through `to_jsonb(...) ->> 'email'`, so the function is total over the disposable CI
bootstrap's minimal `auth.users`.

```sh
npm run verify:login-id-sign-in-resolution:integration
```

`verify-migration-0124.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. Inside one
rolled-back transaction it gives `auth.users` the `email` and `raw_user_meta_data` columns real Supabase
has, signs accounts up through `auth.users`, and proves the catalog shape, that only `service_role` may
execute the function, case-insensitive resolution, NULL for unknown, malformed and Login-ID-less
accounts, a single text answer, and that `anon` and `authenticated` are refused.

## W3-02 - Account Public ID and its one lifetime manual change (migration 0125)

`0125_account_public_id_v1.sql` gives every account its Public ID (P1 §6) on the account row,
`public.users`, beside the Name and Login ID. It is additive and forward-only: three columns
(`public_id`, `public_id_changed_at`, `public_id_change_command_id`), a shape rule, a pair rule, a
never-the-own-Login-ID rule, one unique index on the canonical lowercase `public_id` (so uniqueness is
case-insensitive), a backfill, two triggers, the non-exposed internal schema `account_private` and two
Product functions. The Public ID is its own value: it is not `user_id`, the Login ID,
the Email, the Name, a Shared credential or the I-05 internal `public_identity_ref`, and nothing of the
I-05 Public runtime is read, written or granted.

Grammar (implementation detail): stored without the displayed `@`; 3-24 lowercase English letters and
digits, starting with a letter, with `.` or `_` only between letters and digits. A caller's value is
trimmed, one leading `@` is dropped, Arabic-Indic digits become 0-9, and it is lowercased.

Public ID and Login ID of the SAME account are never equal (Product Owner decision, W3-02 R1): the row
rule `users_public_id_not_own_login_id_check` refuses it on every path, the owner's included. It is a
same-row rule only. The Public-ID namespace is never compared with ANY OTHER account's Login ID, so there
is no Login-ID lookup and nothing can reveal a private Login ID.

Generation: `account_private.generate_public_id_v1(p_excluded)` reads nothing but which Public IDs are
held; it draws two words from fixed neutral lists and a number (e.g. `quietlamp27`), drawing again on a
collision or on the one excluded value, the same row's own Login ID. No candidate is built from it.
Every existing account was backfilled one row at a time, excluding its own Login ID. The
`assign_public_id` BEFORE INSERT trigger gives every new account its Public ID from the server, ignoring
any supplied value. Sign-up assigns the Login ID one statement later (0123). If it then equals the
freshly drawn Public ID, the guard trigger redraws it. The server draws it, nothing is consumed, and the
writer cannot steer it. The redraw is bound to sign-up itself: the row must have been created in the same
transaction, and the write must come from inside a trigger. So no direct statement, however privileged, can
clear and re-assign a Login ID to re-roll a Public ID.

Privilege boundary: Supabase exposes `public` over the Data API, and a `SECURITY DEFINER` function must
never live in an exposed schema. So the exposed Product functions are `SECURITY INVOKER`. Every privileged
part lives in `account_private`: the change implementation and the two trigger functions (DEFINER), plus
the generator and the pure helpers (INVOKER). That schema is created here and exposed nowhere.
`authenticated` gets USAGE on the schema and EXECUTE on ONE function in it, the change implementation,
because the INVOKER wrapper runs as `authenticated`. Nothing else in the schema is executable by a client
role, and `anon` and `service_role` get nothing.

The one lifetime change is a database rule, not an app rule: the `guard_public_id_lifetime_change`
trigger admits exactly one kind of write to the Public ID - from a never-changed Public ID to a
different one, consuming the change with its command identity - whoever writes it, the table owner
included. `public.change_own_public_id_v1(uuid, text)` (`SECURITY INVOKER`, a pass-through to
`account_private.change_own_public_id_v1`; the caller is `auth.uid()`, no account parameter) answers
`CHANGED` (also for the same command replayed after it committed), `UNCHANGED` (the current Public ID;
nothing consumed), `INVALID` (malformed, or the caller's own Login ID; nothing consumed), `ALREADY_USED` or `UNAVAILABLE`
(another account holds it; nothing about that account is returned), with the caller's own resulting
state; a command identity reused for a different value is refused (23505). The caller's row lock
serializes one account's attempts; the unique index decides a race between accounts.
`read_own_public_id_v1()` (`SECURITY INVOKER`) is the caller's own Public ID and whether the change is
still available. Only these two Product functions and the one private implementation are executable,
and only by `authenticated`. No client role can execute the other helpers, and `service_role` can execute none of them. The generator and the change share one transaction-scoped advisory lock on
the Public-ID namespace, so a sign-up never draws a value a concurrent commit is taking. No client gains a
table write on `public.users`.

```sh
npm run verify:account-public-id:integration
```

`verify-migration-0125.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. Inside one
rolled-back transaction it proves several things:
- the catalog and grants, including that no W3-02 DEFINER is in an exposed schema and that there is no broad private grant;
- the backfill;
- generation that is not derived from private identity, with seeded real collisions, a seeded exclusion and the seeded sign-up redraw;
- every change outcome, including the caller's own Login ID coming back as INVALID;
- idempotent replay and the command-identity conflict;
- that another account's private Login ID is not in the Public namespace;
- that the database refuses a second change, an un-consumed change or an own-Login-ID Public ID, even from the owner;
- the client-role refusals. It
then proves on committed rows, across two connections whose second attempt is shown to block, that two
commands of one account cannot both win, that the same command twice is one change, and that two
accounts racing for one Public ID leave exactly one holder; those fixtures are removed and checked gone.

## W3-MEGA-U - QANDEEL Understanding discussion focus (migration 0126)

`0126_understanding_discussion_focus_v1.sql` records the reader's explicit "talk to QANDEEL about this" choice
(P1 §11.4) so QANDEEL knows which of their «فهم قنديل» / QANDEEL Understanding items they chose to talk about. It is
additive and forward-only: the non-exposed schema `understanding_private`, one table
`public.understanding_discussion_focus` and four functions.

- **One focus per reader** (primary key `user_id`): which item, at which exact version, since when, and whether it
  was closed. No text, no reasoning, no score. A composite foreign key `(hypothesis_id, user_id)` to the reader's own
  Hypothesis row means it can never name another tenant's item.
- **Owner-only.** RLS with one owner SELECT policy; no client role holds INSERT, UPDATE or DELETE.
- **The W3-02 privilege rule.** The two commands, `open_understanding_discussion_v1(hypothesis, expected_version)`
  and `close_understanding_discussion_v1(hypothesis)`, are SECURITY DEFINER in `understanding_private`; the two
  `public` functions of the same names are SECURITY INVOKER pass-throughs. `authenticated` has USAGE on the schema
  and EXECUTE on exactly those; `anon` and `service_role` nothing. The owner is `auth.uid()` only.
- **Bounded answers, never a parsed error.** Open answers `OPENED`, `STALE` (the item changed since the reader saw
  it; nothing written) or `NOT_FOUND` (not one of the caller's current `ACTIVE` / `SUPPORTED` / `MIXED` /
  `WEAK` items); the item is locked `FOR SHARE` so its version cannot move in between. Close acts only while the
  focus still names that item, so closing an old context never closes a newer one; it answers `CLOSED` or `NONE`.

The provider-facing Hypothesis reasoning context reads the open focus with the caller's token and marks that one item
for a bounded window (`DISCUSSION_FOCUS_WINDOW_MS`, 30 minutes).

`database/verify-migration-0126.mjs` (`npm run verify:understanding-discussion:integration`, API CI) proves,
in one rolled-back transaction: the catalog, RLS and grants, including that no Understanding DEFINER is in an exposed
schema; `OPENED` at the exact version; `STALE` for any other version, writing nothing; `NOT_FOUND` for another
reader's, a withdrawn and a missing item; one focus per reader, moved by a second open; a close that only closes the
named item and is idempotent; that another reader sees and closes nothing; and that direct writes, `anon` and an
unauthenticated caller are refused.

## W3-MEGA-U - QANDEEL Understanding contest: disagreement → Contested / Under Review (migration 0127)

`0127_understanding_contest_v1.sql` is the runtime of `PG-01` (I-08A4 §18) under the P1 §11.4 rule: an EXPLICIT
disagreement makes a QANDEEL Understanding item contested / under review and causes re-evaluation, and does not delete
it. It is additive and forward-only: one table, one partial unique index, one facts trigger, three functions.

- **`public.understanding_contests`** — owner, item (composite FK `(hypothesis_id, user_id)` to the reader's own
  Hypothesis), command identity (`UNIQUE (user_id, command_id)`), the EXACT contested version, lifecycle
  (`UNDER_REVIEW` only), the re-evaluation's before / after status and after version, the contest's ONE Confidence
  evaluation identity (`confidence_evaluation_id`, `UNIQUE`, R2), and the instant. No text,
  reasoning, score or payload column. At most ONE contest under review per item (partial unique index). RLS with one
  owner SELECT policy; no client role holds INSERT, UPDATE or DELETE. A `BEFORE UPDATE` trigger
  (`understanding_private.understanding_contest_facts_immutable_v1`) refuses any change to a recorded fact, the
  evaluation identity above all.
- **`record_understanding_disagreement_v1(command, hypothesis, expected_version)`** — SECURITY DEFINER in
  `understanding_private`, with a `public` INVOKER pass-through; owner `auth.uid()` only. It locks the item `FOR UPDATE`
  and answers one bounded row: `RECORDED` (also for the same command replayed), `ALREADY_UNDER_REVIEW`, `STALE`,
  `NOT_FOUND` or `COMMAND_CONFLICT`; every non-recording answer writes nothing. `RECORDED` performs the re-evaluation's
  lifecycle step in the same transaction through the audited core `transition_hypothesis_core_v1` (migration 0036):
  `ACTIVE` / `SUPPORTED` / `WEAK` → `MIXED` at version + 1 with one `AUTHENTICATED_TRANSITION` audit row; an item already
  `MIXED` keeps its version. The Hypothesis is never deleted, rejected, retired or rewritten.

`RECORDED` (new or replayed) and `ALREADY_UNDER_REVIEW` also answer the contest's `confidence_evaluation_id`, generated
once by the database when the contest is recorded. The API then ENSURES the Confidence Runtime's canonical evaluation
(`create_confidence_evaluation`, 0006 / 0028) of the exact re-evaluated version under exactly that id — the
evaluation's primary key — so a lost answer, a replay, a repair and simultaneous requests converge on ONE row. No
(target, version) uniqueness is added to `confidence_evaluations`, which remains an immutable history: the contest's row
is ensured even when that version was already evaluated by another source. The id is not part of the API's answer and
the mobile client never handles it (it is the owner's own data under RLS). A contest stays `UNDER_REVIEW`: no Product authority defines its resolution yet.

`database/verify-migration-0127.mjs` (`npm run verify:understanding-contest:integration`, API CI) proves the catalog and
grants (no Understanding DEFINER in an exposed schema); every outcome, including the audited transition, the untouched
statement / Evidence / assumptions, replay, one contest under review, stale, spent command, another reader's / withdrawn /
missing item; isolation, direct-write, `anon` and unauthenticated refusals; and, on committed rows across two connections
whose second attempt is shown to block, that two commands on one item record once and the same command twice is one
contest (and both sides are answered the same evaluation identity). R2: on committed rows, two connections that
have BOTH observed no evaluation create under the contest's identity at once — the second blocks, meets the primary
key (`23505`) and re-reads the same id — leaving exactly one contest-owned Confidence row; a lost-response replay and
a retry after a failed attempt converge on it too; and another evaluation of the same version under a different id is
still accepted (history semantics unchanged). Its committed fixtures are removed (triggers suspended for that session only, since Hypotheses are append-only)
and checked gone.

**Superseded in part by 0134 (W3-CORR-U).** The sentence "a contest stays `UNDER_REVIEW`" was true of 0127 alone. The
Product Owner has since defined the resolution, and migration 0134 implements it forward (see its section below). Every
0127 fact above still holds.

## W3-MEGA-M - Conversational Memory control (migration 0128)

`0128_conversational_memory_control_v1.sql` closes `E2E-D-13` under the P1 §9 rule: the user asks IN CONVERSATION what
QANDEEL remembers, asks it to remember, corrects, forgets (`DELETED`) or keeps-but-stops-relying (`DISABLED`), under the
existing Memory Runtime authority. There is no Memory editor. Additive and forward-only: one table, one immutability
trigger, three functions; migrations 0001–0127 are untouched.

- **`server_disable_memory_v1(user, memory)`** — the missing DISABLED primitive (the vocabulary has held `DISABLED` since
  0004, but no authority reached it). SECURITY DEFINER, `service_role` only, empty `search_path`. It locks the owner's
  row; `ACTIVE` and unexpired → `DISABLED`, moving only `status` and `updated_at`; already `DISABLED` → the same row,
  unchanged (convergent); anything else (another reader's, missing, superseded, deleted, expired, pending) → no row and
  no change. There is still no generic status updater and no role regained direct Memory write.
- **`public.memory_control_commands`** — ONE immutable record per conversational Memory command, `UNIQUE
  (source_turn_id)`: owner, Session, kind (`INSPECT` / `REMEMBER` / `CORRECT` / `FORGET` / `DISABLE`), the bounded
  outcome, the target and result Memory ids (composite FKs to the owner's own rows), up to three clarification options,
  and the clarification it answers (`UNIQUE (answers_command_id)`). No Memory content, conversation text, reasoning or
  score. One `CHECK` gives every outcome exactly one lawful shape. RLS with one owner SELECT policy; no client or
  server-role write; a `BEFORE UPDATE` trigger refuses any change.
- **`server_finalize_memory_control_turn_v1(...)`** — the ONE atomic command, SECURITY DEFINER, `service_role` only. It
  locks the canonical `GENERATING` user turn (anything else: no row, no write), verifies every target and option belongs
  to the owner and that an answer binds to the clarification of the IMMEDIATELY preceding user turn and to one of its
  options, applies the change through the existing narrow commands (`server_create_memory_v1`,
  `server_supersede_memory_v1`, `server_mark_memory_deleted_v1`, `server_disable_memory_v1`) with source forced to
  `USER_STATED` and status to `ACTIVE`, records the command, and finalizes through `finalize_conversation_turn_v2` —
  all in one transaction. A target that no longer qualifies under its row lock commits `TARGET_CHANGED` with the
  caller's "changed" reply and changes nothing; `TARGET_CHANGED` can never be requested. Forget is lifecycle `DELETED`,
  never a physical DELETE.
- **`pending_memory_clarification_v1(session, source_turn)`** — SECURITY INVOKER, `authenticated` only: under RLS, the
  reader's own clarification that the immediately preceding user turn of the Session received and nobody answered.

`database/verify-migration-0128.mjs` (`npm run verify:conversational-memory-control:integration`, API CI) proves the
catalog and grants; the primitive's status-only, convergent, owner-bound behaviour and its refusals; each outcome of the
atomic command with its record and canonical finalization; replay writing nothing; `TARGET_CHANGED`; lifecycle deletion;
clarification binding (once, next turn only, options only); ownership and fail-closed refusals; immutability; and, on
committed rows across two connections whose second attempt is shown to block, that two turns correcting one Memory leave
one successor (the loser commits `TARGET_CHANGED`) and the same turn twice applies once. Its committed fixtures are
removed and checked gone.

## W3-MEGA-A - Account identity completion and the Shared ID format (migration 0129)

`0129_account_identity_completion_security_v1.sql` completes the owner's account identity on the canonical account row
(`E2E-D-03` Name, `E2E-D-05` Login ID) and gives the Shared ID its approved human-facing format in the backend only
(`E2E-D-08`, W3-PDG-01 §4; no surface before W6). Additive and forward-only: one ledger table and ten functions;
migrations 0001–0128 are untouched, and 0081's rotation is consumed unchanged. Every privileged part lives in the
non-exposed `account_private` schema (0125); every function in `public` is SECURITY INVOKER.

- **`public.read_own_account_identity_v1()`** — INVOKER, `authenticated`: the caller's own Name and Login ID, under RLS.
  No Email (the provider holds it), no Public ID, no id.
- **`public.change_own_account_name_v1(name)`** → `account_private` DEFINER: the one Name, trimmed and bounded exactly as
  sign-up stores it (0123). `CHANGED` / `UNCHANGED` / `INVALID`; no First / Last split.
- **`public.change_own_login_id_v1(command, login_id)`** → `account_private` DEFINER. It refuses to read or write anything
  unless the caller's token carries a provider **password** authentication made within the last minute (`amr`,
  checked by `account_private.has_recent_password_proof_v1()`), so the identity verification is the provider's own
  proof, checked where the write happens. Then 0123's grammar and namespace: `CHANGED` / `UNCHANGED` / `INVALID` (also
  the caller's own Public ID, 0125's same-row rule) / `UNAVAILABLE` (names nobody). No cooldown, no lifetime limit; 0124
  resolves only the current value, so the old Login ID stops signing in at the commit. The idempotency ledger
  `account_private.login_id_change_commands` keeps a command identity and a SHA-256 digest of the value, never the
  value; a replay answers the committed truth and a reused identity for another value is `23505`.
- **Shared ID format:** `account_private.normalize_shared_id_v1(text)` (case-insensitive; spaces and hyphens ignored; O as
  0, I / L as 1; canonical `XXXX-XXXX-XXXX` in Crockford base-32), `account_private.generate_shared_id_v1()` (60 bits from
  `gen_random_uuid()`), `account_private.shared_id_lookup_ref_v1(text)` (0081's representation boundary: persistence holds
  only `sid1:` + SHA-256 of the canonical Shared ID, so no Shared ID is ever stored in clear) and
  `account_private.regenerate_own_shared_id_v1(command)`, which takes no value, hands the generated value's reference to
  0081's `rotate_shared_world_invite_credential_v1` (so the epoch law and the invalidation of older PENDING invitations are
  0081's own) and returns the value once, storing it nowhere. None of the four is executable by any client role or the
  server channel.

`database/verify-migration-0129.mjs` (`npm run verify:account-identity-completion-security:integration`, API CI) proves
the catalog and the exact client-executable set of `account_private`; the owner-only identity read and Name change; the
Login ID change refused without, with a stale, a future, or with a non-password proof, and with one: the cut-over of 0124
resolution, the Email unchanged, replay, conflict, every bounded outcome and a digest-only ledger; the Shared ID
normalizer, generator, derived reference (no Shared ID in clear in state or command history), server-generated first
setup and replay, a typed lower-case Shared ID resolving through 0081 by its reference, and
regeneration invalidating the old epoch's PENDING invitation; and, on committed rows across two connections whose second
attempt is shown to block, that two accounts racing for one Login ID leave one holder and the same command twice commits
once. The 0125 verifier's exact catalogs were re-anchored (validation only) to name 0129's additions.

## W3-MEGA-S - Privacy & Data: Export My Data and Personal-world account deletion (migration 0130)

`0130_personal_privacy_export_account_deletion_v1.sql` implements `E2E-D-16` Export My Data and the **Personal-world**
part of `E2E-D-17` Delete Account (W3-PDG-01 §7 / §8, statements marked PO). Forward-only; the state lives in the new
non-exposed `personal_data_private` schema (four tables, RLS on, no client or server-role table privilege), every
function in `public` is SECURITY INVOKER, and there is no account parameter anywhere: the owner is `auth.uid()`.

- **Owner acts** (`authenticated` only): `read_own_privacy_state_v1()`; `request_own_data_export_v1(command)` and
  `request_own_account_deletion_v1(command)`, both refused unless the caller's token carries a provider password
  authentication made within the last minute (0129's `account_private.has_recent_password_proof_v1`, reused, not
  rebuilt); `read_own_data_export_v1()` (the package only while READY and unexpired); `cancel_own_account_deletion_v1()`
  (until the grace period ends, or while BLOCKED).
- **Server passes** (`service_role` only): `server_prepare_data_exports_v1(limit)` builds each pending package in its
  own subtransaction (a partial package is never stored; three attempts, then FAILED) and discards expired artifacts;
  `server_claim_due_account_deletions_v1(limit)` leases due requests; `server_erase_personal_account_v1(deletion)` runs the
  ONE governed Personal erasure; `server_complete_account_deletion_v1(deletion)` records the provider account's removal.
- **Export content:** the account (Name, Login ID, Public ID; the API adds the owner's Email from the provider at
  download), the Personal conversation (both sides; no failed or system reply), Memory in every lifecycle state still
  held (labelled), and QANDEEL Understanding as statements with their status and the owner's own disagreements. No
  internal id, idempotency key, score, evidence reference, hypothesis reasoning or measurement. Shared / Public / Replay /
  Introductions: `NOT YET INCLUDED — WORLD-SCOPED EXPORT AUTHORITY NOT IMPLEMENTED` (the package names them).
- **The controlled erasure boundary.** Sixteen history guards (0011, 0012 / 0013, 0055, 0063, 0064, 0065, 0066, 0068,
  0070, 0071, 0072) are redefined in place — same name, OID and grants, still SECURITY INVOKER with an empty
  search_path, original body kept after one prefix — so that a **DELETE** (never an UPDATE) is admitted only when the
  transaction-local `qandeel.personal_erasure` equals the current transaction id **and** an authorization row for that
  transaction exists. Both are created only by `personal_data_private.erase_personal_account_v1`, for a SCHEDULED request
  past its grace period. The erasure deletes, in one transaction, every Personal row of that account and the account row
  last; the Login ID and Public ID are retired as one-way digests (refused later through the existing `UNAVAILABLE`
  answers and `login_id_is_available_v1`; 0125's generator never draws a retired Public ID); an erased account row can
  never be re-created. The deletion request is kept as the minimal non-content record.
- **Connected Worlds hard stop.** Nothing here touches a Shared, Public, Replay or Matching / Introductions row. If one
  still references the account (or its Personal conversation), the foreign keys refuse, the erasure is undone whole, and
  the request is BLOCKED — never erased and never called deleted (`QAN-BL-ACCT-01`, `QAN-BL-CW-01` stay open).

Implementation details, not Product authority: a 7-day grace period, 7-day export availability, 5-minute leases.

`database/verify-migration-0130.mjs` (`npm run verify:personal-privacy-export-account-deletion:integration`, API CI)
proves the catalog and exact grants; that every narrowed guard still refuses the table owner with the setting forged,
with the row planted, and for any UPDATE; the export journey and package content; the deletion journey with the erasure
of a real populated Personal footprint (committed units, a Memory command, Memory states, a contested Hypothesis, a HIM
target) to zero rows while another reader is untouched; idempotent retry and completion; retired identifiers; the
BLOCKED hard stop; and committed two-connection races.

## W3-CORR-U - QANDEEL Understanding Integrity: focus continuity, contest resolution, withdrawal (migration 0134)

`0134_understanding_integrity_v1.sql` closes the Understanding Integrity direction under the Product Owner's binding
rule: a reader's disagreement is durable history and is never erased. Forward-only; 0126 and 0127 are untouched and
0127's command is redefined in place with its exact signature.

- **Contest lifecycle `UNDER_REVIEW -> RESOLVED`.** Four nullable resolution facts are added to
  `public.understanding_contests`: `resolved_at`, `resolved_version`, `resolution_reason` and `resolution_command_id`.
  A `CHECK` shapes them. An open contest carries none of them. A resolved one carries all of them: after the contest,
  at or after its re-evaluated version, with a command identity exactly for `USER_CONFIRMED_CURRENT_INTERPRETATION`
  and none for `INTERPRETATION_WITHDRAWN`. `UNIQUE (user_id, resolution_command_id)` holds, and 0127's partial index
  still allows one contest under review per item and any number of resolved ones. A `BEFORE UPDATE` trigger
  (`understanding_private.understanding_contest_lifecycle_forward_only_v1`) makes a resolved row final, and 0127's facts
  trigger keeps the original disagreement immutable.
- **`resolve_understanding_disagreement_v1(command, hypothesis, expected_version)`.** It is SECURITY DEFINER in
  `understanding_private`, with a `public` INVOKER pass-through, and is `authenticated` only. It is the reader's explicit
  "I agree with this now" at the exact version they see. It locks the item `FOR UPDATE` and answers one of `RESOLVED`
  (also for the same command replayed), `NOT_UNDER_REVIEW`, `STALE`, `NOT_FOUND` or `COMMAND_CONFLICT`. The reason is
  server-owned. No Hypothesis status, version, statement, Evidence or Confidence changes, and no provider is involved.
- **Withdrawal.** An `AFTER INSERT` trigger on `public.hypothesis_lifecycle_transitions` fires only `WHEN after_status
  IN ('REJECTED', 'RETIRED')`. That table is the audit row the lifecycle core (0036) writes in the same transaction as
  the step. The trigger resolves the item's open contest as `INTERPRETATION_WITHDRAWN`, with no command identity. No
  other status resolves anything, the lifecycle core is not redefined, and no read is intercepted.
- **U-1 focus continuity.** The disagreement command moves the reader's open discussion focus on the same item from the
  contested version to the re-evaluated one, in the same transaction. Only the version changes: `opened_at` is kept, a
  closed focus is never matched, and no other item's focus moves. A replay or an `ALREADY_UNDER_REVIEW` answer repairs a
  still-open stale focus that meets exactly those facts. A one-time forward reconciliation repairs the rows that already
  meet them, and resolves a pre-0134 open contest whose item was since withdrawn.
- **Lock order.** The hypotheses row is locked first, then the contest row, then the focus row.

`database/verify-migration-0134.mjs` (`npm run verify:understanding-integrity:integration`, API CI) proves:
- the catalog and every explicit grant;
- focus continuity, repair and the migration's own reconciliation, run from its text;
- U-3, a direct disagreement with no discussion;
- the lifecycle: refusals, replay, conflict, immutability, one open contest, and a new contest after resolution;
- withdrawal by `REJECTED` / `RETIRED` only, with `REOPENED` leaving history untouched;
- the combined 10-hypothesis provider-context proof, through the real compiled `HypothesisReasoningContextService` on
  real rows;
- isolation and privileges;
- committed two-connection races: disagreement vs close, disagreement vs a new selection, replays, resolutions, and
  resolution vs withdrawal.

## AI-COST-01 - Provider-neutral AI usage / cost ledger + Credit accounting foundation (migration 0135)

`0135_ai_usage_cost_credit_ledger_v1.sql` gives every production provider attempt a durable, content-free accounting
fact, and keeps provider usage, rated cost and the QANDEEL Credit apart. Forward-only; 0001-0134 are untouched.

- **Call ledger.** `ai_provider_calls` holds one row per EXTERNAL attempt.
  - The service role writes it `PENDING` through `begin_ai_provider_call_v1` before the request starts. A replay is
    idempotent and a different identity under the same id is `PT409`. The session and turn are checked against the
    account.
  - `settle_ai_provider_call_v1` closes it exactly once (digest-idempotent; a conflict is `PT409`). It writes the
    reported normalized kinds to `ai_provider_call_usage` and rates the call in the same transaction.
  - A PENDING call older than five minutes is stale: its cost is unknown, never zero.
- **Price Cards.** `ai_price_cards` are effective-dated, never overlapping (per-key lock), immutable once used, and
  registered by the database owner only (`register_ai_price_card_v1`). None is seeded. `TEST_ONLY` cards can name only
  `TEST_PROVIDER`, which `begin` refuses.
- **Rating.** Each call is rated by the cards effective at its `started_at`, in exact numeric
  (`ai_rated_component_amount_v1`), into versioned `ai_cost_ratings` (`RATED_APPLICATION_COST`: `RATED` / `UNPRICED` /
  `USAGE_UNKNOWN`) with per-kind `ai_cost_rating_components`. Re-rating is owner-only, explicit and versioned. A rating
  reads cards under shared per-key locks, so a window never closes under it.
- **Credits.** `ai_credit_policies` admits `DRAFT` only (the activation gate). `ai_credit_ratings` can be written only
  under an `ACTIVE` policy, so nothing is rated or debited. `server_read_ai_credit_policy_state_v1()` answers
  `CREDIT_POLICY_NOT_ACTIVATED`. `ai_credits_for_rated_cost_v1` is the pure formula family for simulation.
- **Reads.** Three content-free reads: `server_read_ai_usage_operations_summary_v1()` (numbers only, including stale
  PENDING), `server_read_ai_cost_aggregates_v1(from, to)` (day / provider / model / feature / path / state, never per
  account) and `server_read_ai_credit_policy_state_v1()`.
- **Authority and erasure.** RLS on with zero policies; no privilege for any application role on any table; exactly five
  functions executable by `service_role` (two commands, three reads). `user_id` cascades from `public.users`, which the governed 0130 erasure
  deletes, and the immutability guards allow only that cascade.

`database/verify-migration-0135.mjs` (`npm run verify:ai-usage-cost-ledger:integration`, API CI) proves the catalog
and privilege census, begin / settle exactly-once semantics, unknown and unpriced truth, exact per-kind rating by
effective date, overlap refusal, stable history and explicit re-rating, the compiled simulator equal to the database,
the Credit activation gate, the operational summary, erasure coverage and committed multi-connection races.

**Forward amendment (S8A-01, migration 0170).** DeepSeek is admitted to the three closed registries above, and an
unlisted provider now has an empty COMPLETE partition. See the 0170 section at the end of this README. The paragraphs
above remain the 0135 record.

## S4-01 - Shared World reachability, invitation and birth (migration 0138)

The Product execution boundary over the frozen I-04 runtime, forward-only; migrations `0001`–`0137` are untouched and no
second World, membership, invitation, history or material model exists. Every privileged part lives in the non-exposed
`shared_private` schema (pinned `SECURITY DEFINER`, the human from `auth.uid()`); every exposed function is a
`SECURITY INVOKER` wrapper granted to `authenticated` only.

- **Sealed Shared ID.** `shared_private.shared_id_sealed_values` holds the CURRENT Shared ID only as an AES-256-GCM
  ciphertext (nonce, tag, key version) bound to the exact credential epoch and `sid1:` reference. The key is API server
  configuration, never in the repository or the database (`QAN-BL-LAUNCH-03`). `rotate_own_sealed_shared_id_v1` moves the
  reference, the epoch, the PENDING invalidation (the frozen `0081` rotation) and the sealed value in ONE transaction.
- **Legacy client path retired.** `0081`'s `rotate_shared_world_invite_credential_v1` and
  `submit_shared_world_direct_invitation_v1` are no longer executable by `authenticated` (a privilege adjustment; bodies
  unchanged). The frozen verifiers drive them as the owner with the human's claims, as the `0082` verifier drives the core.
- **Minimal Shared launch gate.** `SHARED_DIRECT_INVITATION` and `SHARED_DIRECT_WORLD_BIRTH`, one server-canonical row each,
  changed only by `shared_private.set_shared_launch_capability_v1` (no application role), audited; ALLOW = `ENABLED` +
  `SATISFIED` / `WAIVED_BY_AUTHORIZED_GOVERNANCE`, everything else (including an absent row) denies. No migration opens it.
- **Commands.** the non-enumerating invitation (`SUBMITTED` for every well-formed Shared ID); decline (exact invitee,
  idempotent, no World); the launch-gated acceptance (gate snapshot `FOR SHARE` → the frozen `0082` core → the bound
  snapshot in `shared_direct_birth_launch_evidence`, one transaction).
- **Reads.** current Worlds (open episode + `ACTIVE`), their current members' Names, incoming PENDING invitations at the
  current epoch with the inviter's Name, and the exact-World entry verdict (`ALLOW` / one neutral `UNAVAILABLE`).

Verifier: `npm run verify:shared-world-reachability-invitation-birth:integration` (`database/verify-migration-0138.mjs`).
Record: [`docs/e2e/QANDEEL_S4_01_SHARED_WORLD_REACHABILITY_INVITATION_BIRTH_IMPLEMENTATION_RECORD_v1.md`](../docs/e2e/QANDEEL_S4_01_SHARED_WORLD_REACHABILITY_INVITATION_BIRTH_IMPLEMENTATION_RECORD_v1.md).

## S4-02 - Shared conversation and material (migration 0139)

The Product execution boundary over the frozen I-04G material runtime (`0089` / `0090`, as `0118`, `0119` and `0122`
extended it), forward-only; migrations `0001`–`0138` are untouched. No second message, history, ownership, audience or
QANDEEL material model exists: its only tables are the two content-free runtime tables of the generation work bound.

- **One more gate scope.** `SHARED_CONVERSATION` is added to the S4-01 scope CHECK (the same CHECK plus one literal). It
  gates ordinary sending and the QANDEEL reply; it is closed until an operator opens it. Owner deletion is not gated.
- **Human commands** (`authenticated`, the human from `auth.uid()`): `list_own_shared_world_material_v1` (a current
  member's visible text material through the frozen resolver, bounded and cursored), `send_shared_world_human_text_v1`
  (the frozen HUMAN_TEXT commit behind the gate; persistence identities derived server-side from the command), and
  `delete_own_shared_world_material_v1` (the frozen owner deletion).
- **The server's reply work** (`service_role` only), the PROD-SEC-02 principle applied to Shared generation:
  `begin_shared_qandeel_reply_work_v1` grants a durable work lease — one live lease per human command, at most two per
  requesting human, a rolling 10-minute / 24-hour work-start budget, expiry after the frozen 120-second foreground lease —
  under a per-requester advisory lock, for every API instance; `complete_shared_world_qandeel_reply_v1` commits, for the
  current lease holder only, at most one `QANDEEL_OUTPUT` per committed human text command, behind the gate, through the
  frozen QANDEEL core, which re-checks the I-03 evidence; `end_shared_qandeel_reply_work_v1` returns a lease. The lease and
  grant tables (`shared_private.shared_qandeel_reply_work_leases` / `_grants`) hold no content and are reachable by no
  application role.
- The `0090` primitives stay executable by no application role.

Verifier: `npm run verify:shared-world-conversation-material:integration` (`database/verify-migration-0139.mjs`).
Record: [`docs/e2e/QANDEEL_S4_02_SHARED_CONVERSATION_MATERIAL_IMPLEMENTATION_RECORD_v1.md`](../docs/e2e/QANDEEL_S4_02_SHARED_CONVERSATION_MATERIAL_IMPLEMENTATION_RECORD_v1.md).

## S4-03 - Shared membership lifecycle, governance, settings and historical access (migration 0140)

The Product execution boundary over the frozen I-04 lifecycle runtime (`0083` leave, `0084` governance, `0085` removal,
`0086` settings, `0087` / `0119` historical access, `0088` closure), forward-only; migrations `0001`–`0139` are untouched.
Its one table, `shared_private.shared_governance_proposal_origins` (RLS on, no policy, no application role), records the
Product origin of a proposal — the proposer (shown by Name; no authority) and, for an add / rejoin, the target's Shared-ID
credential epoch the proposal is bound to plus a digest proving a replay names the same Shared ID (the ID itself is never
kept). It is no second membership, governance, settings, history, closure or authority model.

- **Two more gate scopes.** `SHARED_GOVERNANCE` (settings change, member removal, World end, their approvals) and
  `SHARED_HISTORY_ACCESS` (selective history sharing) are added to the S4-01 scope CHECK; both are closed until an operator
  opens them. Leaving, the closed-view reads and the former member's own-material read are not gated.
- **Human commands** (`authenticated`, the human from `auth.uid()`; `SECURITY INVOKER` one-liners over pinned `SECURITY
  DEFINER` wrappers in `shared_private`): `leave_shared_world_v1`; `propose_shared_world_settings_v1`,
  `propose_shared_world_member_removal_v1` (an opaque World-bound member handle, never a user id),
  `propose_shared_world_end_v1`, `propose_shared_world_member_v1` (add / rejoin by the target's CURRENT Shared ID — one
  answer for every well-formed ID, nothing about the target returned), `approve_shared_world_proposal_v1` (the frozen
  approval; the satisfying approval commits the operation once — or dispatches the add's one invitation / proves the
  rejoin — under identities derived from the proposal), `accept_shared_membership_request_v1` (the target's own
  acceptance); `propose_shared_world_history_share_v1` / `approve_shared_world_history_share_v1` (1–20 exact candidates;
  the approver is the exact required approver — current or former member; the completing approval commits the grant); and
  the reads behind Manage World (proposer, own approval, neutral progress), the paged share candidates, the target's
  requests, the ended World and the former-member page. Every persistence identity is derived server-side.
- **Shared-ID epoch binding (P1 §5.2–§5.3).** Every approval, dispatch and acceptance of an add / rejoin re-reads the target's
  credential row `FOR SHARE` and refuses unless its epoch is still the bound one: a rotation ends a not-yet-accepted request
  for good. `0085` is consumed unchanged.
- **Exact-World replay law.** Each mutation proves its command id belongs to the exact World, operation family and kind,
  request and human before any replay is answered; anything else is one non-disclosing `UNAVAILABLE`.
- **Lock order.** Gate row `FOR SHARE` → World `FOR UPDATE` → (add / rejoin) the target's credential row `FOR SHARE` →
  proposal / invitation / manifest → items in UUID order / the target's episode — the 0138 / 0139 / 0083–0088 order, never
  reversed (the 0081 rotation never takes a World row); no advisory lock.
- Every Product-facing boolean is `COALESCE`d to a real boolean. `service_role` is granted nothing; no 0140 name starts
  `commit_`; the frozen cores stay executable by no application role.

Verifier: `npm run verify:shared-world-lifecycle-governance:integration` (`database/verify-migration-0140.mjs`).

## S4-04 - Shared Activity, notifications and Direct Entry (migration 0141)

Forward-only; migrations `0001`–`0140` are untouched. It adds NO table, column, policy or trigger: the Shared domain stays
the source of truth and the A3-01 Activity projection (`0136`) stays its only projection.

- **The Shared Activity source read** (`public.server_read_shared_activity_source_v1(kind, id)`, pinned `SECURITY DEFINER`,
  `service_role` only — the `0136` server-pass precedent; `shared_private` grants the server channel nothing new). Given
  the identity of ONE durable Shared fact (`HUMAN_TEXT` material, `PROPOSAL` by the proposer's command id,
  `MEMBER_REQUEST` by proposal, `JOINED` by acceptance / rejoin command, `BIRTH` by World, `LEFT` by leave command), it
  derives from durable truth who may be told now and the bounded facts the sentence needs: current members only, never
  the actor; a message only to those the frozen `0089` material resolver shows it to; a proposal only to the people it
  waits on (never the proposer or the removal target; nothing once committed or stale); a request only to its target,
  with the proposer's Name and nothing of the World. No content, count or hidden metadata is returned.
- **Per-World alerts** (`authenticated`, the human from `auth.uid()`): `list_own_shared_world_alerts_v1` (the reader's
  CURRENT Worlds, each with its mute) and `set_own_shared_world_alerts_v1(world, muted)` (MUTED / UNMUTED / one neutral
  UNAVAILABLE), authorized by the S4-01 entry law and writing only the reader's own row of `public.activity_context_mutes`.
  This closes the `0136` command's need for an existing Activity item without giving Activity any Connected Worlds read.
- No `commit_%` name; deploy-time self-assertions refuse a client reach to the server pass and a server reach to the
  `shared_private` functions.

Verifier: `npm run verify:shared-activity-notifications:integration` (`database/verify-migration-0141.mjs`).

## S5-01 - Public World entry and Public display identity (migration 0142)

Forward-only; migrations `0001`–`0141` are untouched, and the frozen I-05 Public World runtime (`0091`–`0099`, with the
`0121` identity-command remediation) is consumed, never edited or re-granted. It is the Product boundary ABOVE I-05, in a
new non-exposed schema `public_world_private`: no second Public World, audience policy or identity store, and no Draft,
publication, serving, search, placement, discussion, Public QANDEEL or Launch state.

- **The entry verdict** (`read_public_world_entry_v1()`, `authenticated`, the human from `auth.uid()`): `ALLOW` only when
  the ONE `0091` Public World exists and the frozen `0095` audience gate `resolve_public_audience_admission_v1` admits the
  caller as `REGISTERED` under the CURRENT `public_audience_policy_state`; otherwise one neutral `UNAVAILABLE`. A caller
  with no identity is refused (42501) before the gate is asked, so the signed-out policy (still `UNRESOLVED`) is never
  consulted, set or reinterpreted. It authorizes the Public World root only.
- **The Public display choice** (P1 §6; `E2E-H-08`): `public_world_private.account_public_display_choices` holds a MODE
  (`PSEUDONYM` / `REAL_NAME`) per account, never a label; no row is the default `PSEUDONYM`. The label is derived at every
  read by ONE function from the account row: the CURRENT Public ID (`0125`) or the CURRENT Name (`0123` / `0129`).
  `read_own_public_display_v1()` and `set_own_public_display_mode_v1(mode)` (UPDATED / UNCHANGED / UNAVAILABLE when there
  is no Name) are the owner's own; no application boundary accepts, returns or exposes a `public_identity_ref` or a
  `user_id` (the internal, non-executable derivation and sync helpers carry an internal user identity).
- **The I-05 bridge.** S5-01 provisions NO I-05 Public Identity (an identity row is `ON DELETE RESTRICT` to the account and
  would block the governed Personal erasure); the choice row cascades with the account. When an identity exists (S5-02's
  authorship path), an `AFTER UPDATE OF public_id, name` trigger on `public.users` and the mode command synchronize its
  `public_identity_display_state` to the derivation with a new `label_revision`, so every frozen I-05 reader renders the
  current pseudonym / Name. A label the frozen 64-character relation cannot hold is refused (P0001), never truncated; reconciling that ceiling with
  the 80-character Name by a reviewed forward migration is S5-02's (Product Owner decision).
- Every privileged function is a pinned `SECURITY DEFINER` in `public_world_private`; the three `public` wrappers are
  `SECURITY INVOKER`, `authenticated` only; the derivation, sync and trigger function are nobody's; `service_role` and
  `anon` are granted nothing; no table grant. Deploy-time self-assertions refuse a client reach to the internal functions
  and to the frozen identity / Draft / prerequisite / publish primitives, a second Public World and a resolved signed-out
  policy.

Verifier: `npm run verify:public-world-entry-identity:integration` (`database/verify-migration-0142.mjs`).

## S5-02 - Public authoring, rights, review and ASSURE-F05 physical erasure (migration 0143)

`0143_public_authoring_rights_privacy_v1.sql` is a forward correction of the frozen I-05 runtime and the Product
boundary above it. It closes `ASSURE-F05` (`QAN-BL-CW-01`) FIRST, in the Product Owner's terms: when the canonical Shared
owner deletion destroys a HUMAN source that a Public package copied as a `SOURCE_CONTENT_BEARING_DERIVATIVE`, the package's
copy of those bytes is physically erased in the SAME transaction at the SAME canonical instant - the public body row,
`publication_package_manifest_items.public_body_digest` and `publication_package_item_provenance.captured_source_digest`
(both unsalted SHA-256 of the exact bytes: the `0122` reasoning, a digest of deleted content is the last copy of it). Audit
identity survives: the manifest, Experience, version, every item and its ordinal and classification, the sealed provenance
identity, the per-item authority, the required approvers, approvals, withdrawals and transitions, and the erasure state
and instant (`content_state`, `content_erased_at`, `captured_digest_erased_at`, each pinned by a biconditional CHECK).

The `0092` append-only guard keeps its NAME on all seven package relations; its body is forward-replaced with exactly
three permitted operations - the provenance digest erased, the item `CONTENT_PRESENT -> ERASED_BY_OWNER`, and the body of
an erased item deleted - each proven from canonical truth inside the trigger (a `SHARED_WORLD` source whose Shared body is
physically gone, and either its history item terminal `DELETED_BY_OWNER` with its own `MATERIAL_DELETED` event at the
exact instant, or its history item `UNAVAILABLE` with a `MATERIAL_DELETED` event at that instant naming a material upstream
of it through `MATERIAL_DEPENDENCY` edges only). Everything else is refused for every role, the owner included; a `BEFORE INSERT` guard refuses any body
beside an erased item. `delete_shared_world_owned_material_v1` is forward-replaced from `0122` with two changes only: it
erases after its terminal transition and `MATERIAL_DELETED` fact, and its committed-answer retry also proves no Public
copy survives. Already-unsafe rows are reconciled at the instant the owner actually deleted; contradictory state refuses
deployment. `resolve_public_experience_review_v1` (service_role) is forward-replaced dark for any package that is no
longer whole, so no review can serve deleted bytes or a silently SMALLER package. The erased set is what Shared deletion
physically erased - the deleted material and its transitive `MATERIAL_DEPENDENCY` closure - whatever the item's
historical classification (S5-02 R1, G16); a `REASONING_DEPENDENCY` target is not erased (CW2-02 §27).

It then opens the S5-02 authoring boundary in the non-exposed schema `public_authoring_private` (no relation; nine owner
commands for `authenticated` through `public` INVOKER wrappers, every helper nobody's). The first real authoring act
provisions the ONE I-05 Public Identity (ref random server-side; mode and label from the ONE S5-01 derivation, under the
account row); preparation supplies only the chosen existing sources; approval, withdrawal and READY_FOR_REVIEW compose
the frozen `0093` / `0094` / `0119` / `0121` primitives as their owner, READY gated on every required approval
`EFFECTIVE` under the canonical Public locks (the frozen commit counts rows and ignores withdrawals). The label ceiling
moves from 64 to 80 (display state, identity-command answer, both identity primitives, the S5-01 bridge). Nothing here
publishes: the CW2-08 seam still answers `NOT_EVALUATED` and no application role executes a frozen I-05 primitive.

```sh
npm run verify:public-authoring-rights-privacy:integration
```

`verify-migration-0143.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the boundary census;
identity (none by viewing, one at first authorship, concurrently too, the full 80-character Name rendered); rights (legal
sources only, non-enumerating refusals, exact rightsholders only, approval requests showing only the content requiring that approval, immediate
non-resurrectable withdrawal, READY only with current complete authority, the raw READY gap); privacy (the erasure at the
canonical instant, a whole-database census that finds neither the bytes nor their digest, audit identity unchanged, both
reviews dark, one-way immutability, retry re-proof, the application deletion path); MATERIAL vs REASONING dependency (a
transitive `MATERIAL_DEPENDENCY` QANDEEL target's analytical Public copy erased, an equivalent `REASONING_DEPENDENCY` one
kept and its package intact); the
reconciliation of a reproduced pre-0143 deletion and the refusal of contradictory state; the delete-vs-prepare races on
two connections with no deadlock; and launch closure. It also re-anchors three historical pins this decision moves:
`verify-migration-0092.mjs` (the two digests nullable), `verify-migration-0098.mjs` CE09 (identity unchanged, only the
deleted bytes and their digests gone) and `verify-migration-0142.mjs` (an 80-character Name is represented in full).

## S5-03A - Public semantic interpretation and publisher review (migration 0144)

`0144_public_semantic_interpretation_publisher_review_v1.sql` builds the semantic stage BEFORE publication on the frozen
I-05 runtime, and replaces no frozen function. For a READY_FOR_REVIEW Experience: QANDEEL's structured proposal of the
exact immutable package of the exact current version (meaning, 1-3 primary and 0-3 secondary themes, a publisher-facing
explanation, and a lens key as the structured placement intent - never a coordinate); the exact controller's review;
accept exactly the revision seen, or a truth-constrained correction of the MEANING that QANDEEL checks against the same
package. Every committed interpretation is a revision of the frozen `0096` semantic placement, written only through
`record_public_experience_semantic_placement_v1` under the human's own `auth.uid()`: revision 1 (`INITIAL_INTERPRETATION`)
is QANDEEL's proposal, every later revision a `PUBLISHER_CORRECTION`. That revision is immutable for every role, so
it holds the revision order and two content-free constants (`lens_key = 's5-03a.private'`, `semantic_label =
'S5-03A_PRIVATE_SEMANTIC_INTERPRETATION_V1'`) and nothing derived from the package. The lifecycle stays READY_FOR_REVIEW.

The private schema `public_semantic_private` holds four append-only relations with no direct account or Public Identity
reference (their Experience Version and `0096` placement bindings are `ON DELETE RESTRICT` and part of
`QAN-BL-ACCT-01`): `semantic_work` (one requested proposal or correction, bound to the exact version and a server-derived package
fingerprint - manifest, ordinals, classifications, public digests; NULL once an ASSURE-F05 erasure NULLs a digest),
`semantic_work_outcomes` (the interpreter's answer: machine state, written by the server channel only),
`semantic_interpretations` (the meaning, lens key, themes and explanation of one committed `0096` revision) and `semantic_reviews` (ACCEPTED
for a QANDEEL proposal, CORRECTED for the publisher's own correction). `authenticated` executes five owner commands
(review, request a proposal, request a correction, commit, accept); `service_role` executes two server commands - the
ONE package-only input reader (its body reads the work, the Experience, the version, the package items and their public
bodies, and nothing else: no provenance, Shared World, Personal conversation, account, identity or display label) and the
interpreter's answer. A client can therefore never author what QANDEEL proposed. Meanings, themes and explanations are one
line, bounded and name no identifier; no text is judged by its content. ASSURE-F05 reaches them by lineage: an
`AFTER UPDATE` trigger on `publication_package_manifest_items` fires when `0143` erases ANY item of a package
(CONTENT_PRESENT -> ERASED_BY_OWNER) and, in the same transaction and at the same instant, erases every content-bearing
semantic byte bound to a version of that package (meanings, lens keys, themes, explanations, the publisher's correction
words, every fingerprint and request digest), keeping only audit identity. The append-only guard admits exactly that
one-way UPDATE, re-proven from an erased item of the row's own package. Every writer locks the current package's items
`FOR SHARE` after the Experience lock, so a semantic write and an owner deletion serialize. Semantic readiness
(`derive_public_semantic_readiness_v1`, internal) is derived on every call: SEMANTICALLY_READY only for the reviewed CURRENT
revision of the exact current version against its exact whole package, NOT_READY otherwise with one reason. Nothing here
publishes: the CW2-08 seam still answers `NOT_EVALUATED` and no application role executes a frozen I-05 primitive.

```sh
npm run verify:public-semantic-interpretation-review:integration
```

`verify-migration-0144.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the boundary census
(posture, the exact executable sets, the input census, no direct account edge and the RESTRICT edges pinned, append-only relations, the package-only ban by
source text); PUBLIC PACKAGE ONLY (the interpreter input is exactly the package items); the flow (DRAFT refused,
non-controllers and guessed ids answered neutrally with nothing written, the proposal only through the server channel and
the requester's own commit, malformed answers refused and no answer judged by its text, accept bound to the exact revision, NOT_SUPPORTED writing
nothing, a CONSISTENT correction as the next revision with QANDEEL's lens key, retries, a stale revision refused); version
binding (readiness for the exact revision, a raw frozen revision UNREVIEWED, a successor version carrying nothing over,
nothing else moved); erasure mid-flight (review dark, readiness PACKAGE_UNAVAILABLE, no input / outcome / commit / accept), every content byte
erased at the deletion instant with audit identity kept, an unerased package untouched, no way back; a concurrent
correction race and a semantic-write-versus-deletion race on two connections; and launch closure.

## S5-03B - Public semantic field, stable spatial placement and viewer runtime (migration 0145)

`0145_public_semantic_field_location_viewer_v1.sql` adds, additively and replacing no frozen function, the two
things Public World still lacked before it could be a World: a STABLE SPATIAL PLACEMENT and the Public viewer read
boundary over the semantic field. The private schema `public_spatial_private` holds two append-only relations (no
direct account or Public Identity reference; their Experience Version and S5-03A interpretation bindings are `ON DELETE
RESTRICT` and part of `QAN-BL-ACCT-01`): `spatial_requests` (the exact controller's request to prepare the place of ONE
exact version under ONE exact reviewed S5-03A revision - identities and an instant only) and `spatial_placements`
(the Public field's own canonical integer coordinates - scheme `QANDEEL_PUBLIC_FIELD_V1`, the Map's exact-integer bound,
never the Personal Home scheme - the spatial contract and the layout version of exactly that version and revision,
`UNIQUE (experience_version_id, interpretation_id)`, committed once and never moved). Neither copies meaning, themes, the
lens key, a label or package text: those are joined from the reviewed S5-03A row at read time. Coordinates are geometry -
reasoning state, not content-bearing material - so no erasure path is needed: when ASSURE-F05 erases a package item,
S5-03A erases the interpretation's content and every derivation here fails closed at that instant.

`authenticated` executes two owner commands (the preparation state - NOT_SEMANTICALLY_READY | NOT_PLACED | PLACED, never
where - and the request, admitted only while `derive_public_semantic_readiness_v1` answers SEMANTICALLY_READY) and five
viewer reads (the field inside a bounded world rectangle, at most 400; search over the same field, at most 20; the panel
of one served Experience; its public content through the ONE `0095` serving resolver; at most 3 nearby by exact spatial
distance). `service_role` executes the placer's meaning-only input reader (the reviewed meaning, themes, semantic region
and revision identity - no package text, identity, alias or vitality) and the commit; a later answer for a placed revision,
from any model, reads ALREADY_PLACED and moves nothing. Every viewer read derives the viewer from `auth.uid()`, admits them
through the frozen audience gate as REGISTERED, and re-derives per Experience: PUBLICLY_VISIBLE (`0098`), the visible
version, a whole package, its CURRENT `0096` revision IDENTITY (never its descriptor), that revision's unerased reviewed
S5-03A content bound to the package fingerprint, and the placement of exactly that version and revision. The frozen I-05
readers that serve the `0096` descriptor (`0097` search / lens / panel, the `0096` placement resolver) are left untouched
and unused: their descriptor is S5-03A's content-free constant. Spatial readiness (`derive_public_spatial_readiness_v1`,
internal) is derived for the future Stage-9 publication path. Nothing here publishes: the CW2-08 seam still answers
`NOT_EVALUATED`.

```sh
npm run verify:public-semantic-field-placement-viewer:integration
```

`verify-migration-0145.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the boundary census
(posture, exact executable sets, input census, no text column beyond three names, the Public field coordinate space, the RESTRICT edges pinned, the commit as
the ONE coordinate writer in the whole database, no 0096 descriptor read); stable placement (no readiness no place,
controller only, the meaning-only placer input, no client coordinate, malformed answers refused, exact version + revision
binding, idempotent retry, a model upgrade moving nothing, append-only for every role, a correction leaving the old place
stale and unserved, a superseded request STALE); the viewer (READY_FOR_REVIEW invisible even placed, only PUBLICLY_VISIBLE +
admitted, the reviewed meaning and region served and the 0096 constants never, search inside the same visible field, the
panel / content / nearby bounded, one neutral absence for a guessed / stale / hidden id or an unadmitted viewer, an alias
change and a vitality recompute moving nothing); disappearance (a withdrawn approval, an ASSURE-F05 erasure and a successor
version each make the Experience absent everywhere at once, the erasure also failing spatial readiness closed); and launch
closure. Publication exists only through the simulated CW2-08 seam inside the verifier's rolled-back transaction.

## S5-03C - Public explicit relations and integrity closure (migration 0146)

`0146_public_explicit_relations_integrity_v1.sql` adds, additively and replacing no frozen function, the
`EXPLICIT_PUBLIC_RELATION` authority CW2-04 §16 / D18 / D19 / §30 / D31 require and no earlier migration held - with the
Product Owner's S5-03C decision (R+) as its whole semantics: one explicit, mutual, undirected relation type; a controller of
the SOURCE Experience requests, a controller of the TARGET must explicitly accept before any relation exists; a pending
request is cancelled by its initiating side or declined by the target side; either side removes an ACTIVE one; QANDEEL
creates none; similarity, proximity, a shared region or any score create nothing. The private schema
`public_relation_private` holds two append-only relations (no direct account or Public Identity reference; their Experience
Version and S5-03A interpretation bindings are `ON DELETE RESTRICT` and part of `QAN-BL-ACCT-01`): `explicit_relations`
(one request, bound to BOTH exact Experience Versions and BOTH exact reviewed S5-03A revisions; type `EXPLICIT_PUBLIC_RELATION`)
and `explicit_relation_acts` (ACCEPT / DECLINE by the target side, CANCEL by the source side, REMOVE by either; one acceptance
and one ending at most; a trigger admits only a legal transition). No free text, no evidence text, no strength, no
coordinate.

A relation is servable only while it is ACTIVE and BOTH bound endpoints answer, at read time, from the ONE S5-03B
visible-entry derivation with exactly the bound version and reviewed revision - derived on every read and stored nowhere.
Every input of that derivation is monotonic in the frozen runtime, and the bindings are immutable, so a relation that
stopped matching (a new revision, a successor version, a withdrawal, an ASSURE-F05 erasure, a disappearance) can never
match again: nothing carries forward, and a new current pair needs a new explicit relation. `authenticated` executes two
owner reads (the caller's own served Experiences; their current relations from the caller's side - ACTIVE, REQUEST_SENT,
REQUEST_RECEIVED - the other endpoint named by its reviewed meaning only), the request and the four acts (idempotent per
actor and command; lock order: both Experience rows `FOR UPDATE` ascending, then both current packages' items `FOR SHARE`),
and one viewer read (`read_public_semantic_relations_v1`: the OTHER endpoint's served entry of each ACTIVE current relation
of a served Experience, at most 24, ordered by place). `service_role` executes NOTHING here: a relation is a human act. No
function reads a distance, a region comparison or a theme, and none writes a coordinate (a relation is not geography).
Nothing here publishes: the CW2-08 seam still answers `NOT_EVALUATED`.

```sh
npm run verify:public-explicit-relations-integrity:integration
```

`verify-migration-0146.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the boundary census
(posture, exact executable sets with no server-channel grant, an input census with no side / type / strength / text, no text
column beyond three closed vocabularies, the RESTRICT edges pinned, exactly one writer of a relation and one of an act in the
whole database, no geography or similarity in any body); similarity is not a relation (two Experiences side by side in the
same region relate to nothing); the lifecycle (source-only request, target-only accept / decline, source-only cancel, either
side remove, idempotent retries, one current relation per pair in either direction, illegal transitions and direct mutations
refused by the database, a removed / declined / cancelled relation never revived); the viewer (a line only for an ACTIVE
relation between two served endpoints, from both endpoints, to an admitted viewer; nothing for a pending request, a guessed id
or an unadmitted viewer; no coordinate moved and the field unchanged); integrity (a new current revision, a successor version,
a withdrawn approval, an ASSURE-F05 erasure and an owner's disappearance each end the relation everywhere at once - lines,
management rows and acts - never disclosing the invisible endpoint, with no write of S5-03C's own); and launch closure.

## S5-04 - Public discussion, @qandeel and Public Activity integration (migration 0147)

`0147_public_discussion_qandeel_activity_integration_v1.sql` is the one additive application boundary over the frozen I-05
discussion / Public QANDEEL runtime (`0096`) and vitality runtime (`0097`); it replaces, alters or grants nothing frozen and
builds no second discussion, reply, response, vitality or stale-content runtime. The private schema `public_discussion_private`
holds three runtime tables with no text column: `qandeel_invocations` (one row per committed human post holding the standalone,
case-insensitive `@qandeel` token; the ONE Public QANDEEL response is linked at most once - `UNIQUE (response_id)` - and a
guard trigger admits nothing else), `qandeel_work_leases` and `qandeel_work_grants` (a per-human generation lease: two in
flight, 20 per rolling 10 minutes, 200 per rolling 24 hours - an implementation safety policy, NOT frozen Product law, tunable
by replacing `qandeel_work_policy_v1` without a Product-semantic migration). `resolve_public_discussion_entitlement_v1` is the discussion
entitlement seam (CW2-04 D22; CW2-08 §21): it answers `NOT_EVALUATED`, executable by no role, so human contribution fails
closed in production until the Stage-9 / CW2-08 slice replaces its body.

`authenticated` executes `post_own_public_discussion_v1` (the author is `auth.uid()`, admitted by the frozen gate; the target is
the Experience's CURRENT served field entry; contribution needs an exact `ENTITLED`; a reply to a reply joins its thread root,
one visible depth, without changing `0096` storage; the S5-02 Public Identity provisioning; then the frozen
`post_public_discussion_v1`; then the frozen `recompute_public_experience_vitality_v1`, which nothing called before),
`read_public_discussion_posts_v1` (the served version's posts through the frozen resolvers, Public display joined now, the
reader's own flag, each post's one QANDEEL response state; at most 100 per page) and `read_public_discussion_capability_v1`.
`service_role` executes the QANDEEL work - `begin_public_qandeel_work_v1`, `read_public_qandeel_context_v1` (public-visible
truth only, under the live lease: the served version's reviewed meaning, themes and public package, its served discussion up
to the invoking post, earlier responses, and the reviewed meaning of each CURRENT explicit related Experience),
`complete_public_qandeel_work_v1` (revalidated, through the frozen `record_public_qandeel_response_v1`) and
`end_public_qandeel_work_v1` - and `server_read_public_activity_source_v1` (Activity recipients derived from Public truth: the
parent author of a reply, the controllers of an Experience for a top-level post, the target controllers of a relation
request, the requesting controllers of an acceptance; never the actor; only admitted humans; nothing once not served). No
`commit_%`, `resolve_public_` or `search_public_` name is added. Deploy-time assertions K1-K6 hold the boundary.

```sh
npm run verify:public-discussion-andeel-activity:integration
```

`verify-migration-0147.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the boundary census
(posture, exact executable sets, no authority input, the frozen primitives still unreachable, RLS and no text column, the
context firewall); the fail-closed entitlement seam (only a simulated `ENTITLED`, inside the rolled-back transaction, opens
contribution); discussion (served version only, verbatim words, idempotent retries and command conflicts, one visible depth,
neutral refusals, Public display only, paging, vitality current and no coordinate moved); `@qandeel` (case-insensitive,
standalone, one invocation per post, from a reply too); the work (author-only, one live lease, the public context only - no
private, unpublished or identity text - a stale completion discarded and marked unanswered, one response bound to the
invoking post and the exact version, the in-flight bound, the invocation guard); the Activity source (never the actor; the
relation lifecycle); disappearance (every S5-04 read, command and source goes dark while 0099 keeps the internal history);
and launch closure (both CW2-08 seams answer `NOT_EVALUATED`).

## SHARED-VIS-01 - Shared semantic places and the member field read (migration 0148)

`0148_shared_semantic_field_living_analysis_v1.sql` gives the Shared World its Living Analysis geography from the frozen
I-04G vocabulary instead of beside it, in its own schema `shared_semantic_private` (the S4-01 ... S4-04 `shared_private`
surface gains nothing). A Shared semantic place is ONE `QANDEEL_ANALYSIS` material committed through the frozen 0090
QANDEEL core - which derives its audience, its required approvers (the union of its sources' human authorities) and its
history item, and refuses stale or forged I-03 evidence - with one `MATERIAL_DEPENDENCY` edge per exact source, plus one
append-only row in `semantic_places` holding its themes, semantic region and World-local coordinates
(`QANDEEL_SHARED_FIELD_V1`, exact integers within +-2^62). That row is bound to the place's meaning body `ON DELETE CASCADE`,
so the frozen owner-deletion closure, which physically removes the body of every source-content-bearing derivative,
removes the whole place in the same statement. Sources are the World's `HUMAN_TEXT` only: the frozen core refuses
QANDEEL's conversational output (UNRESOLVED since 0119) as a dependency source (`QAN-BL-CW-05`).

`service_role` executes the pass: `begin_shared_semantic_work_v1` (one live pass per World under the `SHARED_CONVERSATION`
capability, a rolling per-World budget - an implementation policy, `semantic_work_policy_v1`), `read_shared_semantic_context_v1`
(the World's whole places and their sources, under the live lease), `complete_shared_semantic_place_v1` (one place per pass
and ordinal, identities derived from the pass command) and `end_shared_semantic_work_v1` (a completed pass is recorded once
in `semantic_passes`). `authenticated` executes `list_own_shared_semantic_field_v1`, `read_own_shared_semantic_place_v1` and
`list_own_shared_semantic_place_sources_v1` - a CURRENT member of an ACTIVE World only, and a place only when the frozen 0089
resolver serves the reader its meaning AND every source - and `list_own_closed_shared_world_material_v2`, the 0140 ended-World
read without semantic places (the 0140 function is unchanged). No `commit_%` name is added. Deploy-time assertions G1-G6 hold
the boundary.

```sh
npm run verify:shared-semantic-field:integration
```

`verify-migration-0148.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. Inside one rolled-back transaction it
proves the boundary (pinned definers, INVOKER wrappers, exact executable sets, unreachable RLS relations, the frozen core
and resolver ACL unchanged, `shared_private` unchanged); the place (a closed capability starts nothing; one live pass per
World; the API's shape rules; this World's human text only; the lease holder commits one `QANDEEL_ANALYSIS` with exact
dependencies and source-author approvers; idempotent retries; no meaning of a meaning; a stale audience is STALE; a completed
pass starts nothing again; append-only history); visibility (current members who see every source read it; a non-member,
another World and a member who left read nothing; a newcomer who cannot see one source does not read it until a history
grant lets them see that source); deletion (any source's owner deletion removes meaning, themes, region and coordinates for
every reader and from the interpreter's context; QANDEEL's reply stays; nothing regenerates); and the ended World's v2 read.

## SEC-MATCH-00 - Matching setup pre-launch direct-execute narrowing (migration 0149)

`0149_matching_setup_pre_launch_direct_execute_narrowing_v1.sql` is a controlled forward amendment to the frozen I-07A
surface (0109), approved by the Product Owner as `APPROVE_C2_PATCH_B`. It changes privileges only: no body, signature,
owner, table, row, policy or Matching semantic. The six widening setup commands become executable by NO application
role:

```text
suspended (owner only)                       retained (authenticated only, unchanged)
activate_matching_participation_v1           pause_matching_participation_v1
resume_matching_participation_v1             turn_off_matching_participation_v1
grant_matching_context_v1                    revoke_matching_context_v1
set_introduction_profile_v1                  revoke_pre_match_disclosure_authority_v1
set_matching_requirements_v1                 get_my_matching_setup_v1
grant_pre_match_disclosure_authority_v1
```

**Why.** Matching is not launched. Before 0149, any signed-in account could call four of the six through the Data API
with no Matching history and commit a `matching_setup_locks` row. That row is `ON DELETE RESTRICT` to the account and
can never be deleted, so the governed Personal erasure (0130) then answers BLOCKED (`QAN-BL-ACCT-01`).

**What 0149 does.**

- It revokes `PUBLIC`, `anon` and `authenticated` by name, `service_role` wherever the role exists, and then every
  other non-owner grantee.
- Its terminal assertions judge EFFECTIVE privilege, inheritance included. They refuse to commit if any application
  role can still execute one of the six, if one of the five lost or widened its grant, or if any other
  application-executable function writes one of the fourteen 0108 relations.
- The five retained operations cannot commit anything for a human with no Matching history.

**Suspended by Product Owner decision:** resume, and Introduction Profile / requirement correction (the same functions as
first creation), until a reviewed Stage 6 launch path exists (`QAN-BL-MATCH-01`, owner S6-01). A replay of an
already committed command of the six now answers 42501. No Matching row is touched, and `QAN-BL-ACCT-01` stays OPEN.

**Deployment rule.** Never expose 0108 / 0109 to live signed-in users without 0149 taking effect in the same controlled
deployment window. Keep the Data API closed to signed-in use until the effective privileges are verified. Never expose
0109 through a hosted PostgREST that re-runs a 40001 transaction (every line before v16.0): the retained commands'
stale-state refusal would never be answered (implementation record §11.6).

```sh
npm run verify:matching-setup-direct-rpc-narrowing:integration
npm run prove:matching-direct-rpc-refusal:postgrest   # needs a live PostgREST; API CI runs it on every supported line
```

`verify-migration-0149.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It runs 20 independent scenarios,
probing client reach only under real `SET LOCAL ROLE` sessions. State from before 0149 is reached as the owner with
the human's claims, inside transactions that roll back. It proves:

- `DIRECT_RPC_DENY`: the six are refused for every application role, for fresh and existing humans; correction is
  suspended.
- `NEW_FOOTPRINT_ZERO`: a fresh human who tries all eleven boundaries holds no Matching row and no Matching reference
  to the account.
- Self-inspection, pause, turn off and both revocations still work, from ACTIVE, PAUSED and OFF.
- `OWNER_ONLY`; `IDEMPOTENT_RETRY`; and `X01`: two concurrent retained commands serialize on the caller's own lock row.
- `NO_BACKDOOR`: a transitive census of every function that reaches a Matching write, plus every relation over
  Matching state.
- `DELETION_BASELINE_UNCHANGED`: every Matching reference to an account is still RESTRICT, and an existing footprint
  still blocks erasure.
- `HOSTED_DEFAULT_PRIVILEGES`: 0149 re-applied over the hosted Supabase posture, with every client role granted and
  an inherited grant, closes all six and changes no row.
- `BODIES_UNCHANGED`: the eleven bodies are byte-identical to 0109.
- Three refused weakenings: an inherited owner privilege, a reopened grant, and a client wrapper.

`verify-migration-0109.mjs` is re-anchored only where it asserted the current `authenticated` grant.
`verify-migration-0133.mjs` replays every later migration, 0149 included, under hosted Supabase defaults and keeps
hosted == CI object by object.

## PROD-RETRY-01 - Data API stale-state refusals answered with a SQLSTATE PostgREST never re-runs (migration 0150)

`0150_data_api_stale_state_non_retryable_sqlstate_v1.sql` closes the repository side of `QAN-BL-PROD-06`. It is a
controlled forward amendment to the stale-state refusal contracts of 0032, 0034, 0036, 0070, 0071, 0078, 0081 and 0109.
No historical migration is edited.

**Why.** PostgREST before v16.0 re-runs a request's whole transaction, without bound, when it fails with SQLSTATE
`40001` (PostgREST #3673). Twelve bodies answered a caller's stale expectation - a version, an epoch, a clock token or an
expected current id the caller itself sends - with a deterministic `40001`, so through such a PostgREST the request was
never answered and held a pool connection. On v16+ it was HTTP 500 `{code 40001}`.

**What 0150 does.** Every `ERRCODE='40001'` in eleven raising bodies becomes `ERRCODE='PT409'` (23 sites), and the
Hypothesis batch handler accepts `PT409` as well as `40001` and `22023`, so a stale command still ends as the durable
`UPDATES_REJECTED`. PostgREST answers `PT409` with HTTP 409 on every line and never re-runs it.

```text
transition_hypothesis_core_v1 (0036)                    2   Stale hypothesis version.
apply_hypothesis_evidence_update_core_v1 (0032)         2   Stale hypothesis version.
commit_finalized_exchange_with_full_semantic_chain_v1   2   STALE_CONVERSATIONAL_FOCUS_CONTEXT / STALE_THREAD_IDENTITY_CONTEXT
get_conversation_thread_identity_dossier_page_v1        1   STALE_THREAD_IDENTITY_CONTEXT
grant_ / revoke_shared_world_standing_context_v1        2+2 STANDING_CONTEXT_STALE_STATE
rotate_shared_world_invite_credential_v1 (0081)         4   SHARED_INVITE_CREDENTIAL_STALE_STATE
pause_ / turn_off_matching_participation_v1,
revoke_matching_context_v1, revoke_pre_match_
disclosure_authority_v1 (0109)                          2 each MATCHING_STALE_STATE
execute_post_response_hypothesis_update_batch_v1_core   handler: WHEN SQLSTATE '40001' OR SQLSTATE 'PT409' OR SQLSTATE '22023'
```

Each statement is its defining migration's statement verbatim with only that token changed. One transaction snapshots
every application function, refuses to run unless each target holds exactly its expected sites (a drifted body aborts
it), creates the twelve, and requires from the catalog that every new body is exactly the substitution, that every
posture (owner, ACL, security, `search_path`, signature, defaults, result, comment) is unchanged, and that no other
application function changed. Messages, DETAIL, compare-and-swap, lock order, idempotency, grants and rows are untouched.
`40P01` is never raised and never converted. Paths kept on `40001` on purpose - race-converging
(`ensure_public_identity_v1`), replay-guarded (the `commit_own_public_experience_ready_v1` replay branch), absorbed and
unreachable - are proven by the catalog guard below.

**API.** The two conversation stale predicates and the Shared ID lost-race test accept the exact message under `PT409`
or `40001`, by equality. Direct Data API callers see HTTP 409 `{code PT409}` where they saw 500 (v16+) or no answer.

**Deployment rule.** Ship the API that accepts both codes first or together with 0150. 0150 re-creates 0078 / 0081 / 0109
functions, so a hosted project behind 0149 receives it only in its catch-up, in the same controlled window as 0149, and
never after any exposure of 0078 / 0081 / 0109. Until a hosted database carries 0150 - or its PostgREST is verified on the
project itself at v16+ - keep its affected functions off live signed-in use (`QAN-BL-PROD-06`). Never reproduce the
hazard on a hosted environment.

```sh
npm run verify:data-api-stale-state-non-retryable:integration
npm run prove:data-api-stale-refusal:postgrest   # needs a live PostgREST; API CI runs it on every supported line
```

`verify-migration-0150.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It runs 28 independent scenarios:
the exact bodies and postures; the migration's own self-check re-run over the restored 0149 bodies with six refused
weakenings; the cross-schema guard of `data-api-retry-hazard-guard.mjs` (no entry point lets a deterministic `40001`
escape; each retained `40001` discharged by a structural and a live proof; every absorbing handler named; five refused
weakenings, including a catch trap); stale requests that are `PT409` and write nothing; and the Shared ID rotation races.
The verifiers that asserted a changed function's `40001` are re-anchored to `PT409`.

## INTEL-TM-01 - Personal Evidence Truth Maintenance, PG-02 (migration 0151)

`0151_personal_evidence_truth_maintenance_v1.sql` is the database part of `QAN-BL-INTEL-01` under the Product Owner's
INTEL-TM-01 Implementation Task Contract (Controlled Changes CC-1 ... CC-4). No historical migration is edited; `0063`
and `finalize_conversation_turn_v2` are not redefined. Record:
[INTEL-TM-01 implementation record](../docs/e2e/QANDEEL_INTEL_TM_01_PERSONAL_EVIDENCE_TRUTH_MAINTENANCE_IMPLEMENTATION_RECORD_v1.md).

**Why.** Forgetting, disabling or correcting a Memory changed its status but nothing about the Hypotheses citing it: an
`ACTIVE` Hypothesis over `DELETED` / `DISABLED` evidence was still offered to the model in a new session (CI-01 F1).

**What 0151 does.**

```text
personal_evidence_standing_v1           L1: CURRENT / WITHDRAWN / CORRECTED / LAPSED / OTHER per linked row (no window)
hypothesis_evidence_change_core_v1      L3: NONE / REVIEW_PENDING / NO_REMAINING_SUPPORT from committed facts only
hypothesis_evidence_reliance_v1         authenticated read, auth-derived owner, version-pinned, <= 32 ids
background_hypothesis_evidence_reliance_v1   the service twin (server-derived owner)
hypothesis_evidence_withdrawal_reevaluations immutable owner-only record; CASCADE with the Hypothesis; erasure-only DELETE
hypotheses_evidence_link_removal_guard  a link leaves only with the matching record of WITHDRAWN links, one version step
background_reevaluate_withdrawn_hypothesis_evidence_v1   housekeeping: record + detach + version + 1 + exact Confidence
select_formal_question_opportunity_v1   0063 body + three marked reliance lines (candidate, same-turn re-return, BOUND)
formal_question_turn_binding_reliance_guard   SELECTED -> BOUND: FOR SHARE locks, reliance re-check, 42501 if withheld
```

L2 (`canonical_eligible_memory_ids_v1`, `0028`) and every Confidence command are unchanged. Reliance only withholds and is
permanent in V1 for a tainted Hypothesis. No status is ever written, so `0134` never fires. The bind refusal is `42501`
(`QUESTION_BINDING_RELIANCE_WITHHELD`), finalize v2's own family for an invalid binding: never `40001`, never `PT409`.

**Grants.** `authenticated` executes `hypothesis_evidence_reliance_v1` and reads its own records; `service_role` executes the
two `background_*` functions; every core, predicate and trigger function is executable by no application role.

```sh
npm run verify:personal-evidence-truth-maintenance:integration
```

`verify-migration-0151.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the catalog and
privileges (the selector is `0063` plus exactly the three marked lines; finalize v2 and L2 byte-identical), T1-T9, T11,
T14 and T15 on real rows, the housekeeping, two-connection races (a forget or correction in flight during the bind, a
withdrawal that rolls back, the bind first, duplicate housekeeping, housekeeping holding the Hypothesis while a bind
waits) with no deadlock, and erasure with a populated record table. Its committed race fixtures, the effect ledger
included, are removed and the removal is checked. `verify-migration-0028` (the L1 predicate admitted by name, outside
every Evidence path) and `verify-migration-0134` (the reliance read in its compiled-service stub) are re-anchored.

## MEM-AR-01C - Memory Subject Identity, Atomicity & Evidence Protection (migration 0152)

`0152_memory_subject_identity_atomicity_v1.sql` is the database part of `MEM-AR-01C` under the Product Owner's MEM-AR-01
Implementation Task Contract (PD-1, PD-3, PD-7, RD-1 Option B; Controlled Changes CC-M1, CC-M2', CC-M3', CC-H1). No
historical migration is edited. Record:
[MEM-AR-01 implementation record](../docs/e2e/QANDEEL_MEM_AR_01_MEMORY_CORRECTION_ARABIC_ACQUISITION_IMPLEMENTATION_RECORD_v1.md).

**Why.** A Memory carried no subject, so a fact about the user's sister was personal Evidence about the user; an
equivalent fact could be kept twice; a correction into a value already remembered left two ACTIVE copies; and a
clarification answered in words was captured again by the background, re-creating the Memory it had just forgotten (R2).

**What 0152 does.**

```text
memory_equivalence_key_v1                 the comparison key, one-to-one with the 01A TypeScript normalizer (golden fixture)
memory_subject_attributions               append-only SELF / OTHER per Memory (no row = UNATTRIBUTED); created only WITH its Memory
memory_equivalence_dispositions           append-only CORRECTED / FORGOTTEN / DISABLED / RECONFIRMED per retired equivalent copy
legacy attribution (DML, once)            SELF only for a proven first-person background capture (five provenance conditions)
memory_control_commands shape CHECK       the 0128 disjuncts + SUBJECT_CLARIFICATION_REQUIRED, REMEMBER answers, RECONFIRMED,
                                          CORRECTED_TO_EXISTING
server_finalize_memory_control_turn_v2    v1's checks + owner lock + id-ordered row locks + subject + equivalence + dispositions
background_record_memory_v1               0072 association + SKIPPED_COMMAND_TURN (R2) + replay + stale-capture + equivalence
pending_memory_subject_clarification_v1   owner-token read of the unanswered subject question
canonical_eligible_memory_ids_v1          CC-M1: 0028 body + one Step-B line (SELF only)
personal_evidence_standing_v1             CC-M2': NOT_SELF / UNATTRIBUTED standings before LAPSED
hypothesis_evidence_change_core_v1        CC-M3': both subject standings taint (permanently)
complete_post_response_candidate_provider_effect_v1   CC-H1: 0033 body + one line (22023 CANDIDATE_WITHOUT_SUPPORT)
```

**Grants.** `service_role` executes v2 and `background_record_memory_v1`; `authenticated` executes the pending subject read
and reads its own attributions and dispositions; every internal helper is executable by no application role. EXECUTE on
the six legacy Memory writers (`server_create_memory_v1`, `server_create_memory_for_execution_v1`,
`server_supersede_memory_v1`, `server_mark_memory_deleted_v1`, `server_disable_memory_v1`,
`server_finalize_memory_control_turn_v1`) is revoked from `service_role`; their bodies are unchanged. The writable set is
exactly v2, the background writer and the governed erasure.

**Deployment.** Apply the migration and release the API together: an old API fails closed against it (permission
denied on the revoked writers - the turn or the `MEMORY_WRITE` effect fails, nothing is written), and the new API fails
closed against an older database (the new functions do not exist). Not deployed; `QAN-BL-PROD-06` owns the hosted
catch-up.

```sh
npm run verify:memory-subject-identity:integration
```

`verify-migration-0152.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the catalog and the
writer census, K-1 key parity, the legacy matrix on a fresh scratch database (0001-0151, fixtures, then 0152; dropped
afterwards), CC-M1 / CC-M2' / CC-M3' on real rows, the attribution guard and immutability, the subject lifecycle and v1's
reach, duplicates and lineage, subject isolation of equivalent copies (D-2: the same words about the user and about
someone else are two facts - FORGET, DISABLE, CORRECT and CORRECTED_TO_EXISTING never retire or keep the other
subject's Memory; an UNATTRIBUTED copy goes with the compatible fact), no cross-subject correction by inference (S-2,
L-11: the correction's own subject question for an UNATTRIBUTED fact, its own owner-token read
`pending_memory_correction_subject_clarification_v1`, answers bound to exactly that fact and answered once, nothing
resolved into an established subject under the lock), no established fact changed by a correction's old words (O-1,
G-C2 A: a correction of an UNATTRIBUTED fact never retires a SELF or OTHER copy of its words and changes nothing when
one is current, also when it is committed while the correction waits; SELF and OTHER targets still retire their
same-subject and UNATTRIBUTED copies), the R2 guard and the stale-capture rule, CC-H1 directly and through the grounded wrapper,
failure injection after each write step, tenant isolation, a seeded property test (no withheld Hypothesis is ever
lifted), two-connection races without deadlock, and erasure. Its committed race fixtures are removed and the removal is
checked. Fixture Memories that historical verifiers cite as Evidence are attributed SELF before any link through
`database/verifier-memory-subject-fixture.mjs` (0006, 0008, 0021, 0027, 0028, 0032-0036, 0063, 0072, 0151,
exact-version Confidence); the revoked writers' body proofs run as their owner (0026, 0072, 0128, 0151); 0130's fixture
uses v2; verify-0151 pins L2 to its 0152 body and reads T5 after its SELF fixtures lapse.

## IP-IMP-01 - Interaction Preferences (migration 0153)

`0153_interaction_preferences_v1.sql` is the database part of `IP-IMP-01` under the Product Owner's IP-IMP-01 R1 Task
Contract (FINAL PRODUCT OWNER APPROVAL, D-SP Option A). No historical migration is edited. Record:
[IP-IMP-01 implementation record](../docs/e2e/QANDEEL_IP_IMP_01_INTERACTION_PREFERENCES_IMPLEMENTATION_RECORD_v1.md).

**Why.** The owner's durable interaction preferences had no canonical home: «كلمني بالمصري» was captured as an
`INTERACTION_PREFERENCE` Memory whether it was meant for one reply or for good, and that Memory reached the model only
when lexical retrieval happened to select it, as untrusted data.

**What 0153 does.**

```text
public.interaction_preferences                          ONE owner-only row: reply_length, reply_language, humour,
                                                        explanation_style (closed CHECKs; DEFAULT = Automatic), version
interaction_preference_private.apply_v1                 the ONE write core: one field, owner advisory lock, UNCHANGED for a
                                                        held value, STALE for an unread version, else SAVED (version + 1)
public.set_own_interaction_preference_v1                Settings: SECURITY INVOKER pass-through, the caller is auth.uid()
public.apply_own_legacy_interaction_preference_v1       legacy review: re-validates the caller's ACTIVE SELF
                                                        INTERACTION_PREFERENCE Memory at commit (FOR SHARE), never changes it
public.server_finalize_interaction_preference_turn_v1   the conversation command: the GENERATING turn, the change and the
                                                        reply for the committed outcome in ONE transaction
personal_data_private.build_personal_export_v1          the 0130 body plus one `interactionPreferences` section
```

**Grants.** `authenticated` reads its own row (RLS) and runs the two owner commands; `service_role` runs only the
conversation command and reaches neither the table nor the private schema; the write core is executable by no application
role; nothing for `anon` or `PUBLIC`. The row cascades with `public.users`, so the governed erasure removes it.

**Deployment.** Apply the migration and release the API together: the new API fails closed against an older database (the
per-turn read and the functions do not exist, so a turn fails before any provider call). An old API ignores the table.
Not deployed; `QAN-BL-PROD-06` owns the hosted catch-up.

```sh
npm run verify:interaction-preferences:integration
```

`verify-migration-0153.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the catalog and the
privilege boundary, that the live export builder is the 0130 body plus exactly the one added section, the Settings
compare-and-set (SAVED / UNCHANGED / STALE, every approved value, the reset, refusals and the CHECKs), isolation, the
conversation command (one transaction with its reply and completed-turn event, replay writes nothing, injected failure
leaves nothing, no Memory / attribution / Memory command written), the SELF-only legacy review that never changes a Memory,
two concurrent first writes serializing without deadlock (committed fixtures, removed and checked), the export in readable
words and the governed erasure.

## S6-01 - Matching Onboarding Preparation (migration 0154)

`0154_matching_onboarding_preparation_v1.sql` is the database part of `S6-01` under the Product Owner's S6-01 Final
Implementation Authorization (2026-10-13, D1-D7) and the
[CW2-06A controlled amendment](../docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_CW2-06A_MATCHING_ONBOARDING_PREPARATION_ASSISTANCE_CONTROLLED_AMENDMENT_v1.0.md).
No historical migration is edited. Record:
[S6-01 implementation record](../docs/e2e/QANDEEL_S6_01_INTELLIGENT_MATCHING_ONBOARDING_IMPLEMENTATION_RECORD_v1.md).

**Why.** Real enrollment stays closed (`0149`; D1), so a person can prepare for Introductions only in a store that is
not the I-07 runtime: owner-only, versioned, erasable with the account, and never enrollment.

**What 0154 does** (schema `introductions_preparation_private`, not exposed through the Data API).

```text
gate_states / gate_events                 PREPARATION and ONBOARDING_ASSISTANCE operator gates (0138 pattern); absent =
                                          closed; changed only by set_gate_v1, which no application role can run
area_countries / area_regions             the preparation area catalogue (22 countries, regions listed for 8)
consent_texts                             each MATCHING_ONBOARDING_ASSISTANCE consent version: Arabic, English, SHA-256
drafts / declared_facts / notes /         the owner's draft: facts with DECLARED / CONFIRMED / CORRECTED states,
prior_understanding_decisions             optional profile, hard requirements and soft preferences, private notes,
                                          decisions on prior-understanding items (no content)
assistance_consents                       version-bound, revocable grants
command_ledger                            each applied command once (kind, fingerprint, outcome, version; no content)
public.*_matching_preparation_* and       seven SECURITY INVOKER pass-throughs to owner entry points that take the
public.*_matching_onboarding_assistance_* human from auth.uid() only
```

**Grants.** `authenticated` runs the seven owner entry points and nothing else; no application role reads or writes a
table; `service_role`, `anon` and `PUBLIC` reach nothing. Every account reference cascades from `public.users`, and no
outside relation references the schema, so the governed erasure (0130) removes everything and is never `BLOCKED` by it.
Writes are refused while the owner's account deletion is live; read, revoke and discard stay available.

**What it does not do.** No I-07 relation is read or written and none of the six `0149` commands is named; no Memory,
Hypothesis or HIM write; no dynamic SQL; no `40001`; Export My Data unchanged (`QAN-BL-PRIV-04`, S6-07).

**Deployment.** Not deployed; nothing opens a gate. `QAN-BL-PROD-06` owns the hosted catch-up.

```sh
npm run verify:matching-onboarding-preparation:integration
```

`verify-migration-0154.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It enumerates the schema itself
(relations, RLS and privileges, every foreign key and its delete rule, every function with its security mode, search_path,
owner and executors; the six `0149` commands still closed) and proves: closed gates; the owner draft with compare-and-set,
idempotent command ids and field validation; isolation; the consent and its bounded reader (SELF / ACTIVE / four classes /
at most 12; no Memory, attribution, Hypothesis or HIM write); revocation, first-write and deletion races on two
connections (committed fixtures, removed); and the governed erasure ERASED with zero rows left.

## S6-02 - Introduction Privacy Isolation & Safe END Boundary (migration 0155)

`0155_introduction_privacy_isolation_end_boundary_v1.sql` is the database part of `S6-02` under the Product Owner's
approved Task Contract v1.2 and its implementation authorization (2026-10-15; decisions A, A1, D1-D5). No historical
migration is edited. Record: [S6-02 implementation record](../docs/e2e/QANDEEL_S6_02_IMPLEMENTATION_RECORD_v1.md).

**Why.** The Stage 4 Shared reads (`0138`-`0141`, `0148`) and S5-02 Public authoring admitted a World by its lifecycle
alone and projected `public.users.name`. A Matching-born World (`shared_worlds.birth_basis = 'MUTUAL_MATCH'`) would
have exposed each matched person's account Name, inside its Introduction and after SUCCESS (`QAN-BL-MATCH-02`), and no
safe END boundary existed over the frozen `0116` core.

**What 0155 does.**

```text
shared_private.shared_person_name_v1          the ONE display-name projection: account Name for an ACCEPTED_INVITATION
                                              World (unchanged); otherwise only the handoff first name presented to this
                                              viewer about this subject, every binding proven, else NULL (the viewer's own
                                              row is NULL); never users.name, a 0154 draft or a FULL_NAME disclosure
shared_private.is_introduction_era_history_   GATE-35 / D5: Matching-born World items are Introduction-era unless they
  item_v1 / without_introduction_era_         occurred strictly after the World's valid SUCCESS; derived, never stored
  history_v1
public.end_own_introduction_v1(command,       the ONE authenticated, ungated END over the frozen 0116 core; participation
  world)                                      events derived from the command (LOWER / HIGHER); ENDED | ALREADY_SETTLED |
                                              UNAVAILABLE; an outsider is UNAVAILABLE before the core runs
27 forward CREATE OR REPLACE                  Stage 4 reads, send and QANDEEL reply work refuse an Introduction-phase World
                                              (D4); every name projection uses the projection (A / D2); propose / approve /
                                              accept refuse ADD and REJOIN in a Matching-born World (A1 / D3); Replay
                                              capture and source currency filter the visible set; S5-02 Public authoring
                                              neither lists nor packages Introduction-era material
```

**Grants.** `authenticated` runs `end_own_introduction_v1` and nothing else new; `PUBLIC`, `anon` and `service_role`
do not. The three helpers are executable by no application role. Every redefinition keeps its signature, its
`RETURNS TABLE`, its owner and its ACL. The frozen I-04 / I-07 cores (`0083`-`0086`, `0116`, `0118`, `0119`, `0143`)
are unchanged, the `0119` resolver keeps its exact consumer set, and no Replay relation gains a column.

**`verify-migration-0149.mjs` (Product Owner decision D1).** `NO_BACKDOOR` admits exactly the four retained commands and
`public.end_own_introduction_v1(uuid, uuid)` by name and signature, authenticated-only; two new probes prove that a
second client-executable wrapper around the END core (f4) and the END boundary granted to `service_role` (f5) are both
still refused. The six `0149` commands stay closed.

**What it does not do.** No change to `0111`'s first-name resolver or to `0154` (wiring the confirmed first name is
`S6-03`'s, `QAN-BL-MATCH-05`); no Introduction surface, SUCCESS boundary or FULL_NAME display consent (`S6-05` /
`S6-06`); no launch gate; no `40001`.

**Deployment.** Not deployed; nothing opens a gate. `QAN-BL-PROD-06` owns the hosted catch-up.

```sh
npm run verify:introduction-privacy-end-boundary:integration
npm run prove:introduction-end:postgrest
```

`verify-migration-0155.mjs` needs `DATABASE_URL` pointing at a FULLY migrated database. It builds every Matching-born
World through the real I-07A-I-07D boundaries (seams cleared and restored byte for byte) and calls every read and command
as the client does (`authenticated` with claims, or `service_role`). It proves the posture (P01-P06), the Introduction
fences (I01-I04), the names before and after SUCCESS, closed and ordinary (N01-N03), A1 (M01-M05), the END boundary
(E01-E08), Replay including the SUCCESS-instant boundary and an already-captured source (R01-R06), Public authoring
(A01-A02), and END x END / END x SUCCESS on two real connections (X01-X02; committed fixtures, removed). The wire proof
runs inside API CI's PostgREST loop on every supported line.

## S6-03 - Matching Proposal Pipeline & Intelligence Prerequisites (migrations 0156, 0157)

`0156_matching_confirmed_facts_eligibility_neutral_disclosure_v1.sql` and
`0157_matching_reproposal_admission_orchestration_v1.sql` are the database part of `S6-03` under the Product Owner's Task
Contract v1.3 and the approved Controlled Amendment `CW2-06B` (2026-10-15). No historical migration is edited. Record:
[S6-03 implementation record](../docs/e2e/QANDEEL_S6_03_IMPLEMENTATION_RECORD_v1.md).

**What 0156 does.**

```text
matching_confirmed_fact_versions / _state     CW2-06B-01: one human's CONFIRMED facts (first name, sex, birth year and
                                              month, country / region, marital status) as an append-only version chain
                                              with one current pointer; absent = UNKNOWN; no consent or source claim (R5)
record_matching_confirmed_facts_core_v1       CW2-06B-02: the ONE internal writer - executable by no role, wrapped by
                                              nothing; owner lock, compare-and-swap, idempotent, S6-01 area catalogue
resolve_matching_canonical_first_name_v1      the confirmed Introduction First Name, else UNRESOLVED (never users.name,
                                              a Public identity or the 0154 draft)
matching_structured_*_v1, evaluator           CW2-06B-03 / -05: encoding v1, the R3 all-possible-days age rule, the R4
                                              horizon, the ONE deterministic evaluator; the manual recorder refuses a
                                              family key
matching_eligibility_snapshot_fact_bindings   the pair rule OPPOSITE_SEX_CONFIRMED_V1 at capture; revalidation answers
                                              MATCHING_FACT_VERSION_CHANGED when a bound version moves
B4 / neutral projection                       zero fields only under an explicitly empty Product allowlist; the recipient
                                              projection presents NULL name and conclusion in every state
privacy floor                                 five delta classifiers (non-ASCII only, built with chr()), each 0111
                                              classifier = old rule OR delta, 13 delta CHECKs = NOT delta
install_matching_proposal_policy_version_     CW2-06B-13: the owner-only policy primitive; nothing installed
  core_v1
```

**What 0157 does.** The continuing automatic re-proposal block (derived from the transition chain; EXPIRED blocks and is
not a refusal; STALE and CANCELLED_BY_COMPETING_MATCH do not block) in Discovery and Prepare; the R4-A preparation instant
(one real instant before the first write, used only in two refusals); the producer readiness seam (`UNAVAILABLE`), the
pair-scoped CW2-08 seam (`NOT_EVALUATED`), the fail-closed admission (which also requires a confirmed Introduction First
Name for both humans, `FIRST_NAME_NOT_CONFIRMED`); the internal orchestrator and sweeper.

**Grants.** None. Every new and replaced function is executable by no application role; the six `0149` commands stay
closed; no route, worker or schedule calls anything here.

```sh
npm run verify:matching-confirmed-facts-eligibility:integration
npm run verify:matching-reproposal-admission:integration
```

Both need `DATABASE_URL` pointing at a FULLY migrated database. Every fact row they write belongs to a synthetic fixture
human they create and remove. `verify-migration-0157` commits its race fixtures (the lock-wait test, the decline and
Match-commit races) and removes them.

## S6-04 - Private Proposal Review and Decisions (migration 0158)

`0158_matching_private_proposal_review_decisions_v1.sql` is the database part of `S6-04` under the Product Owner's Task
Contract v1.0 (D1–D12, 2026-10-15). No historical migration is edited and no I-07 core, projection, seam or privilege
changes. Record: [S6-04 implementation record](../docs/e2e/QANDEEL_S6_04_IMPLEMENTATION_RECORD_v1.md).

```text
resolve_my_matching_proposal_presentation_v1   nobody: the frozen NULL projection (0156) plus the decisions offered now -
                                               first recipient AWAITING_YOU: APPROVE_FORWARD, DECLINE; second recipient
                                               AWAITING_YOU: DECLINE; first recipient IN_PROGRESS: WITHDRAW; a live
                                               proposal past its deadline (database clock) or failing its own
                                               revalidation reads NO_LONGER_AVAILABLE
list_my_matching_proposals_v1 / get_my_…_v1    authenticated: the caller's own delivered proposals (<= 20 per page,
                                               non-oracle cursor) or one of them; four columns, no name or conclusion
approve_my_matching_proposal_forward_v1        authenticated: lock -> offered? -> the 0114 core (CW2-08 last)
decline_my_matching_proposal_v1                authenticated: lock -> offered? -> the 0120 first- or second-recipient core
withdraw_my_matching_proposal_v1               authenticated: lock -> offered? -> the 0120 core with the state read under
                                               the lock; ungated (D7)
```

Every decision answers RECORDED / CHANGED / UNAVAILABLE / NOT_AVAILABLE_NOW / COMMAND_CONFLICT, absorbs the cores' `40001`
(a PostgREST before v16 never re-runs it) and rolls back everything a refusal touched. `verify-0149` NO_BACKDOOR admits the
three decision boundaries by exact signature; `verify-0150` names them as absorbers. In production the CW2-08 seam answers
NOT_EVALUATED and no proposal exists: nothing is listed and nothing can be decided.

```sh
npm run verify:matching-proposal-review-decisions:integration
npm run prove:proposal-decisions:postgrest
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database; its positive paths run on synthetic fixture humans
inside rolled-back transactions with the CW2-08 seam replaced for the run and restored byte for byte, and its two races
commit their fixtures and remove them. The wire proof also needs `POSTGREST_URL` and `POSTGREST_JWT_SECRET` (CI only).

## S6-05 - Mutual Match acceptance (migration 0159, CP2)

`0159_matching_mutual_match_acceptance_v1.sql` is the CP2 database part of `S6-05` under the Product Owner's Task
Contract v1.0 (D1–D7) and CP2 authorization (2026-10-15). No historical migration is edited; the frozen `0114` Mutual
Match core is wrapped, never copied. Record: [S6-05 implementation record](../docs/e2e/QANDEEL_S6_05_IMPLEMENTATION_RECORD_v1.md).

```text
resolve_my_matching_proposal_presentation_v1   nobody (REDEFINED): the 0158 helper; the second recipient AWAITING_YOU is now
                                               offered ACCEPT and DECLINE, and ACCEPT is presented only when CW2-08 clears
accept_my_matching_proposal_v1                 authenticated: (command, proposal, view) only; the nine other identities
                                               derived on the server from (human, proposal, command); lock -> replay or
                                               offered? -> commit_matching_mutual_match_v1 (0114, CW2-08 last)
```

It answers MATCHED (+ the born World) / CHANGED / UNAVAILABLE / NOT_AVAILABLE_NOW / COMMAND_CONFLICT, absorbs the core's
`40001` (named with `PT409`) and rolls back everything a refusal touched; a non-committable Match and an expiry at the birth
instant are UNAVAILABLE, so no reason is revealed. `verify-0149` NO_BACKDOOR admits it by exact signature (probes f8 / f9),
`verify-0150` names it as an absorber and `verify-0112` B01 admits it as the one shell over the Match core. In production
the CW2-08 seam answers NOT_EVALUATED and no proposal exists: nobody is shown ACCEPT and nothing can be accepted.

```sh
npm run verify:matching-mutual-match-acceptance:integration
npm run prove:mutual-match-acceptance:postgrest
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database; its positive paths run on synthetic fixture humans
inside rolled-back transactions with the CW2-08 seam replaced for the run and restored byte for byte, and its six races
commit their fixtures and remove them. The wire proof also needs `POSTGREST_URL` and `POSTGREST_JWT_SECRET` (CI only).

## S6-05 - Introduction World reading and human messaging (migration 0160, CP3)

`0160_introduction_world_human_messaging_v1.sql` is the CP3 database part of `S6-05` under the Product Owner's CP3
authorization (2026-10-16). It creates three functions beside the S6-02 fence and replaces nothing: no Stage 4 fence is
lifted, and the frozen `0090` / `0118` human text core, the `0089` material resolver and the `0139` derivation are composed,
never copied. Record: [S6-05 implementation record](../docs/e2e/QANDEEL_S6_05_IMPLEMENTATION_RECORD_v1.md) §9–§12.

```text
list_my_introduction_worlds_v1          authenticated: the caller's own Introduction Worlds (either human): World,
                                        proposal, ACTIVE | ENDED, the other's handoff first name (S6-02 projection)
read_my_introduction_messages_v1        authenticated: (world, before instant, before id, limit); no row = not theirs /
                                        unknown / not an Introduction; ACTIVE rows (one empty for an empty page); one
                                        empty ENDED row after END; human text only, through resolve_shared_world_material_v1
send_my_introduction_text_v1            authenticated: (command, world, text); membership -> replay or World row FOR
                                        UPDATE -> commit_shared_world_human_text_v1 once (0118), the 0139 derivation
                                        under Introduction-only namespaces (never a Stage 4 message identity);
                                        COMMITTED / ENDED (members only) / UNAVAILABLE / COMMAND_CONFLICT
```

Membership is the immutable Introduction Record, decided before any lock or read, so an outsider is indistinguishable
from an unknown World before and after END. Nothing reaches a QANDEEL reply, weaving, Living Analysis, Activity, a launch
gate, an account Name, a grant or Personal Context (asserted at deploy time). Deleting one's own message is the existing
`delete_own_shared_world_material_v1` (R-5). None of the three reaches a `40001`. In production no Introduction World
exists: CW2-08 answers NOT_EVALUATED and nothing can be accepted.

```sh
npm run verify:introduction-world-messaging:integration
npm run prove:introduction-world-messaging:postgrest
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database; its scenarios run in rolled-back transactions
with the CW2-08 and I-07D seams replaced for the run and restored byte for byte, and its four races commit their fixtures
and remove them. The wire proof also needs `POSTGREST_URL` and `POSTGREST_JWT_SECRET` (CI only).

## S6-05 - END and the closed Introduction history (migration 0161, CP4)

`0161_introduction_closed_history_v1.sql` is the CP4 database part of `S6-05` under the Product Owner's CP4
authorization (2026-10-16). It creates one STABLE reader and replaces nothing. END is the S6-02
`end_own_introduction_v1` over the frozen `0116` core, and deletion is the existing `delete_own_shared_world_material_v1`
(R-5); neither is rebuilt. Record: [S6-05 implementation record](../docs/e2e/QANDEEL_S6_05_IMPLEMENTATION_RECORD_v1.md) §13.

```text
read_my_introduction_history_v1         authenticated, STABLE: (world, before instant, before id, limit); no row = the
                                        caller holds no closed-view entitlement over an Introduction END closed (outsider,
                                        unknown World, live Introduction, a World SUCCESS made Standard); ENDED rows (one
                                        empty for an empty page); human text only, through resolve_shared_world_material_v1
                                        -> the one historical entry point -> resolve_shared_world_closed_history_visibility_v1
```

The authority is the caller's OWN frozen `introduction_closed_view_entitlements` row (written by END, `0116`), decided
before anything of the history is read; active membership is never consulted. Each human therefore reads their own
snapshot, independently of the other, and availability still dominates it: an owner deletion after END removes the
message for both. No entitlement, item or grant is created or widened, and nothing reaches a QANDEEL reply, weaving,
analysis, Activity, Push, a launch gate, an account Name, a grant or Personal Context (asserted at deploy time). It
reaches no `40001`. In production no Introduction World exists: CW2-08 answers NOT_EVALUATED and nothing can be accepted.

```sh
npm run verify:introduction-closed-history:integration
npm run prove:introduction-closed-history:postgrest
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database; its scenarios run in rolled-back transactions
with the CW2-08 and I-07D seams replaced for the run and restored byte for byte (B01 puts CW2-08 back to fail-closed
before END), and its four races commit their fixtures and remove them. The wire proof also needs `POSTGREST_URL` and
`POSTGREST_JWT_SECRET` (CI only).

## S6-06 - Introduction sharing, photos and the display consent (migration 0162, CP1)

`0162_introduction_progressive_disclosure_media_v1.sql` is the CP1 database part of `S6-06` for progressive disclosure,
the three-stage photo and the `FULL_NAME` display consent, under the Product Owner's approval of WP0 v1.1 and its
five-point correction (2026-10-16). It creates one private schema, six relations and the functions below, and replaces
nothing: the frozen disclosure core (`0115` / `0122`), its CW2-08 seam (checked last, `NOT_EVALUATED`) and the owner
deletion (`0139` over `0143`) are composed, never rebuilt. Record:
[S6-06 implementation record](../docs/e2e/QANDEEL_S6_06_IMPLEMENTATION_RECORD_v1.md) §2.

```text
introduction_sharing_private        image_series, image_renditions, image_stage_disclosures, media_erasure_queue,
                                    name_display_events, name_display_state: RLS on, no policy, no privilege for any
                                    application role; no column holds a digest, size, dimension or ETag (0122)
disclose_my_introduction_text_v1    authenticated: FULL_NAME / CONTACT_METHOD / DEEPER_PERSONAL_FIELD (four keys only),
                                    the contact floor, through the frozen core; DISCLOSED | CONTACT_REFUSED |
                                    NOT_AVAILABLE_NOW | DELETED | COMMAND_CONFLICT | UNAVAILABLE
begin_my_introduction_image_v1      authenticated, gated: a PENDING series + three renditions (random handle, separate
                                    random storage key) BEFORE any byte, with an upload deadline; one active photo
disclose_my_introduction_image_stage_v1  authenticated: strictly stage n = shared + 1; RETIRED once a shared stage was
                                    deleted; one frozen-core delivery per stage (PARTIAL_IMAGE 1-2, FULL_IMAGE 3)
remove_my_introduction_image_v1     authenticated, ungated, ACTIVE or READ_ONLY_CLOSED: every visible stage through the
                                    frozen owner deletion, renditions deleted, storage keys alone queued
read_my_introduction_disclosures_v1 / list_my_introduction_shares_v1 / read_my_introduction_display_names_v1
                                    authenticated, STABLE: visibility is the frozen resolver's; never a user id or key
authorize_my_introduction_media_v1  authenticated, STABLE: AUTHORIZED | UNAVAILABLE, re-decided on every byte request
grant_ / revoke_my_introduction_name_display_v1  authenticated: grant one exact FULL_NAME version (gated); revoke in
                                    every state (ungated)
server_* (nine)                     service_role only: upload keys, completion, the key behind an authorized handle, the
                                    sweep, the erasure lease / confirm / defer, the listing reconciliation, a count-only
                                    state - the API's storage boundary, holding no human identity
```

Erasure: access is refused the moment a deletion commits (the rendition row goes in that transaction); the queue row
holds one storage key and its retry state; the API worker deletes the object, proves it gone with HEAD, and only then
removes the row; a failure defers with a back-off and is never dropped; a key of an upload still in flight waits for
its deadline plus a grace period.

```sh
npm run verify:introduction-disclosure-media:integration
npm run prove:introduction-media-store:postgrest
```

## S6-06 - Introduction SUCCESS and reactivation (migration 0163, CP1)

`0163_introduction_success_reactivation_v1.sql` is the same checkpoint's SUCCESS and reactivation part. It creates the
functions below and replaces nothing; the frozen `0116` / `0117` cores and their seams are composed. `prepare` stays
closed and producer-less (Stage 8A), so in production there is no transition to approve.

```text
read_my_introduction_success_v1     authenticated, STABLE: the latest version and the reader's OWN approval state only
approve_my_introduction_success_v1  authenticated, gated: the frozen approval core as auth.uid(), in its own transaction;
                                    APPROVED | CHANGED (40001 / PT409 absorbed) | NOT_AVAILABLE_NOW | COMMAND_CONFLICT
withdraw_my_introduction_success_v1 authenticated, ungated
complete_my_introduction_success_v1 authenticated: the system attempt, a SEPARATE transaction; no actor; identities
                                    derived from the version alone, so one terminal commit whoever triggers it;
                                    COMPLETED | PENDING (never an oracle of the other human's decision) | UNAVAILABLE
reactivate_my_introductions_v1      authenticated: the frozen 0117 boundary, CW2-08 last
```

There is no `SAVEPOINT` and no service_role path: a failed attempt (the gate, a `40001`, an incomplete pair) rolls back
only its own transaction, so both approvals stay exactly as they were and the gate is read, never written.

```sh
npm run verify:introduction-success-reactivation:integration
npm run prove:introduction-success:postgrest
```

Both verifiers need `DATABASE_URL` pointing at a FULLY migrated database; their scenarios run in rolled-back
transactions with the CW2-08 and I-07D seams replaced for the run and restored byte for byte, and their races commit
their fixtures and remove them. The wire proofs need `POSTGREST_URL` and `POSTGREST_JWT_SECRET` (CI only); the media
proof also needs the CI-only `QANDEEL_MEDIA_S3_*` values, `RCLONE_DATA_DIR`, `RCLONE_LOG_FILE` and `RCLONE_BIN`, and the
compiled API (`npm run build:api`).

## ACCT-DEL-01 - Account deletion across Matching / Introductions (migration 0164, CP1)

`0164_account_deletion_matching_introductions_v1.sql` adds ONE governed account erasure for the Matching / Introductions
footprint, beside the unchanged `0130` Personal erasure, and the controlled forward amendments it needs
(`docs/matching-introduction-runtime-v1.md` §49). Record: `docs/e2e/QANDEEL_ACCT_DEL_01_IMPLEMENTATION_RECORD_v1.md`.

```text
server_erase_account_v1(deletion)            service_role only: ERASED | BLOCKED | RETRY | INTEGRITY, and 0130's
                                             NOT_DUE | CANCELLED | ALREADY_ERASED | UNKNOWN
server_rearm_blocked_account_deletions_v1(n) service_role only: re-arms a BLOCKED request whose classes are all covered
                                             and whose census is clean (fresh 7-day grace, cancellable)
server_read_account_erasure_operations_v1()  service_role only: counts and one age, never an identity
server_read_account_erasure_coverage_v1()    service_role only: every residue class, whether covered, its owner
```

- **One transaction or nothing.** Locks in the published order (Introduction Worlds, Records, every setup lock
  ascending, proposals, participation pointers, claims, the account row, the request), a 2 s `lock_timeout`, a
  read-only residue census under them, then ONE subtransaction around every write and the unchanged `0130` call; `0130`
  answers `BLOCKED` without raising, so any answer but `ERASED` is raised and undoes everything.
- **Coverage.** `account_erasure_private.coverage_registry` names every relation that references the account, every
  module relation and every relation that references one; `verify-0164` A04 refuses an unregistered one (a planted
  `RESTRICT` relation is caught). A new relation that references the account, or a relation the erasure deletes from,
  must be registered in its own migration with its coverage class.
- **Residue.** Shared `STANDARD`, Public and Replay rows answer `BLOCKED` with their class (owners `ACCT-DEL-02`,
  Stage 7). No class is covered by `0164`; a module that covers one flips its class in the same migration.
  *(ACCT-DEL-01 closing change:)* `QAN-BL-ACCT-01` (Shared `STANDARD` / Public, `ACCT-DEL-02`) and `QAN-BL-ACCT-02`
  (Replay, Stage 7) carry them.
- **Deployment.** Not deployed; nothing opens a gate. `QAN-BL-PROD-06` owns the hosted catch-up. `QAN-BL-PROD-09` is
  `HOSTED-DEPLOY-01`'s mandatory condition. No World opens in production until an automated, fail-closed check on the
  hosted project reads every class that World can create as covered, finds no unregistered account reference, and has
  measured the erasure within its bound: the `service_role` `statement_timeout`, and the 42 account columns without a
  leading index. The coverage reader and the CI census are not by themselves a deployment block.
- **The counterpart.** A retained view of their own words (`introduction_retained_views` / `_items`; four readers
  replaced forward) and an exact Matching lineage (`matching_counterpart_erasure_releases`; the `0117` core replaced
  forward at gate 7a only).
- **Photos.** Every storage key goes to the `0162` queue and is tracked in `account_erasure_private.media_pending`
  until the worker's confirmed deletion; the last one sets `media_erased_at`.

```sh
npm run verify:account-deletion-matching-introductions:integration
npm run test:acct-del-01-account-erasure-contract
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. Its behaviour scenarios run in one rolled-back
transaction with the CW2-08 / I-07D seams replaced for the run and restored byte for byte; its races commit their own
fresh humans and erase them through the erasure itself (an erased account can never be provisioned again).

## S6-07 - Governed Matching enrollment (migration 0165, CP1)

`0165_matching_governed_enrollment_v1.sql` adds the ONE reviewed Stage 6 launch path SEC-MATCH-00 asked for
(`QAN-BL-MATCH-01`): an `authenticated` boundary that promotes the owner's own reviewed preparation draft into the frozen
Matching setup through the frozen `0109` commands, under a closed-by-default operator gate. The controlled forward
amendments are `docs/matching-introduction-runtime-v1.md` §50. Record: `docs/e2e/QANDEEL_S6_07_IMPLEMENTATION_RECORD_v1.md`.

```text
enroll_my_matching_setup_v1(command, kind, expected draft version,     authenticated only; the human is auth.uid()
    participation consent, context consent, disclosure consent)        ENROLL | CORRECTION | RESUME | RECONFIRM_CONSENT
read_my_matching_enrollment_v1()                                       authenticated only: availability, the current
                                                                       consent texts, the caller's own setup state
```

- **Closed.** `matching_enrollment_private.gate_states` holds no row (absent = DENY) and the consent-text catalogue is
  empty; texts enter through the Copy Gate with the operator installer `install_consent_text_v1`, the gate through the
  operator function `set_gate_v1` (Stage 9). Every act answers `NOT_AVAILABLE_NOW` in production.
- **The six stay closed.** The boundary calls five of them with their frozen bodies; none is granted, re-created or
  re-owned, and a direct call is still `42501`. The field-bearing disclosure grant is never called: the authority is the
  zero-field core's (CA-08-impl); an empty requirement set is the zero-item core's (CA-10-impl); a reviewed draft with
  neither optional profile field is a real profile version with no field rows, the empty-profile core's (CA-D-CP1-1-impl,
  the Product Owner's D-CP1-1 = B): no optional field is ever required to enroll.
- **Evidence.** `fact_promotions` (the fact version, the reviewed draft version, the act) and `enrollment_acts` (every
  committed act with the exact version of each consent it exercised and the events it created). The canonical facts
  reader answers only for a promoted version. A verifier fixture that writes a fact version through the raw writer adds a
  FIXTURE promotion record beside it (`matching-proposal-verifier-support.mjs`, `verify-migration-0156.mjs`).
- **All or nothing.** Account row (`FOR KEY SHARE`) -> a committed command id answers its first result -> a live account
  deletion is `DELETION_PENDING` -> the gate (`FOR SHARE`) -> ONE block: the caller's own setup lock, the consent texts and
  the draft (`FOR SHARE`), the frozen commands and the cores. Every refusal rolls the block back, lock row included; the
  cores' `40001` is one bounded `CHANGED`, never sent to PostgREST.
- **Deletion.** The evidence relations cascade with the account row and are registered `ACCOUNT_CASCADE`.

```sh
npm run verify:matching-governed-enrollment:integration
npm run prove:governed-enrollment:postgrest
npm run test:s6-07-governed-enrollment-contract
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. Its behaviour scenarios run in one rolled-back
transaction with fixture gates and fixture consent texts (never Product copy); its races commit their own fresh humans and
remove them, with every fixture gate, text and trigger, afterwards. The wire proof also needs `POSTGREST_URL` and
`POSTGREST_JWT_SECRET` (CI-only, throwaway).

## S6-07 - The forward dispatcher (migration 0166, CP2)

`0166_matching_forward_dispatch_v1.sql` adds the ONE server-side producer of the step after the first recipient's forward
approval (`QAN-BL-MATCH-06`): a `service_role` dispatcher over the frozen `forward_matching_proposal_to_second_core_v1`
(Controlled Amendment CA-SYS-02, `docs/matching-introduction-runtime-v1.md` §50). Record:
`docs/e2e/QANDEEL_S6_07_IMPLEMENTATION_RECORD_v1.md` §10.

```text
server_forward_approved_matching_proposals_v1(p_max = 1)          service_role only; one attempt per transaction; one word:
                                                                  FORWARDED | SKIPPED_MOVED | SKIPPED_DELETION_PENDING |
                                                                  SKIPPED_NO_CONCLUSION | SKIPPED_NOT_CLEARED |
                                                                  SKIPPED_NOT_READY | SKIPPED_STALE | HELD_INTEGRITY |
                                                                  BUSY | NONE_DUE
server_list_proposal_delivery_activity_reconciliation_v1(limit)   service_role only, read-only: committed deliveries whose
                                                                  recipient has no Activity member yet (CP3 publishes)
matching_forward_private.proposal_forward_attempts                the ledger: ids minted once, backoff; no application role
```

- **Lock order.** The proposal is selected with no row lock; the canonical pair lock is taken FIRST (`lock_timeout` 2 s ->
  `BUSY`); the proposal is re-read under it; then the ledger; then the frozen core, which takes the same lock again.
- **Idempotent.** The forward command id and the candidate view id are minted once in the ledger and reused by every
  attempt: a retry, restart or crashed worker is the core's committed answer, never a second delivery.
- **Nothing invented, nothing opened.** Exactly one permitted conclusion of the proposal's own snapshot, or nothing; the
  core's revalidation and CW2-08 seam decide (`NOT_EVALUATED` in production: every attempt is `SKIPPED_NOT_CLEARED` with
  only a ledger row).
- **Fair.** One not-ready proposal waits its own backoff (1 min doubling, capped at 6 h, never past the deadline); a held
  pair is deferred 30 s; a reused-id integrity refusal is held, never retried and never raised.
- **Deletion.** The ledger cascades with its proposal and is registered `MATCHING_INTRODUCTIONS`. Nothing is forwarded
  while either human's account deletion is pending (not `CANCELLED`): both account rows are held `FOR KEY SHARE` after
  the pair lock (a `0130` request, `FOR UPDATE`, is seen or waits) -> `SKIPPED_DELETION_PENDING`, not terminal; after a
  cancellation a still-valid proposal is forwarded on its next due attempt (Product Owner's CP2 correction, record §10.9).
- **The worker** is `apps/api/src/introductions-dispatch/` (no route; `INTRODUCTIONS_FORWARD_DISPATCH_DISABLED`).

```sh
npm run verify:matching-forward-dispatch:integration
npm run prove:forward-dispatch:postgrest
npm run test:s6-07-forward-dispatch-contract
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database; its behaviour sections roll back, its races
commit fresh humans and remove them, and the CW2-08 seam is restored byte for byte. The wire proof also needs
`POSTGREST_URL`, `POSTGREST_JWT_SECRET` (CI-only, throwaway) and a built API (`apps/api/dist`).

## S6-07 - Introductions Activity, Direct Entry and per-Introduction alerts (migration 0167, CP3)

`0167_introductions_activity_direct_entry_v1.sql` gives Activity (`0136`) its Introductions sources and A3-01 G-17 its
capability truth. It creates no relation (the governed erasure's census is unchanged) and replaces no function. Record:
`docs/e2e/QANDEEL_S6_07_IMPLEMENTATION_RECORD_v1.md` §11.

```text
resolve_introductions_capability_v1(user)          no role: ever a participation event, an Introduction, or a retained view
read_my_introductions_capability_v1()              authenticated: the caller's own truth (a boolean)
server_read_introductions_capability_v1(users[])   service_role: for the platform dispatcher (at most 100)
server_read_introductions_proposal_delivery_v1(t)  service_role: one delivery while current and before its deadline
server_list_introductions_activity_v1(limit)       service_role, read-only, last 7 days: WORLD_BORN | HUMAN_TEXT |
                                                   DISCLOSURE | ENDED | SUCCESS_REQUESTED, each to its legitimate
                                                   recipient only, not yet told under its own candidate key
list_own_introduction_world_alerts_v1()            authenticated: the caller's Introduction Worlds, each with its mute
set_own_introduction_world_alerts_v1(world, muted) authenticated: MUTED | UNMUTED | UNAVAILABLE (the caller's own row of
                                                   activity_context_mutes, context = the World id)
```

- **Recipients.** A message tells the other human, never its author; an ending tells the human who did not end it (or,
  after the other human's erasure, the retained-view holder); a disclosure tells its counterpart; a message or a
  disclosure only while the frozen resolver of its kind still returns it to its recipient.
- **Once.** The candidate key is the event's own identity; an event already told is never listed again, and one whose
  publication failed is listed again on the next pass (the forward dispatcher's, `apps/api/src/introductions-activity`).
- **Nothing opened.** No gate, policy, consent text or item is installed; in production nothing is delivered, born, sent or
  shared, so nothing is listed.

```sh
npm run verify:introductions-activity:integration
npm run test:s6-07-activity-direct-entry-contract
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database; its behaviour section rolls back, and the CW2-08
and I-07D seams are restored byte for byte.

## S6-07 - the approved Matching consent texts (version 1) and their governed install (CP3)

The three consent texts the Product Owner approved on 2026-10-18 (CP3 Copy Gate group B: CT-P, CT-C, CT-D) live in ONE
module, `matching-consent-texts-v1.mjs`, each pinned by the SHA-256 of its UTF-8 bytes (the module refuses to load if a
text and its pin disagree). No migration installs them, so every database - production included - keeps the `0165`
catalogue empty and enrollment closed.

```sh
node database/install-matching-consent-texts.mjs --database-url <loopback url> --confirm MATCHING_CONSENT_TEXTS_V1
npm run verify:matching-consent-texts:integration
npm run test:s6-07-enrollment-consent-surface-contract
```

- **One way in.** Each text enters through the `0165` operator function `install_consent_text_v1`, in one transaction;
  a version already installed with exactly the approved text is left as it is; any other text, a superseded version or
  an unknown current text of a purpose is refused and nothing is written.
- **No gate.** The installer never calls `set_gate_v1` and proves the `ENROLLMENT` gate unchanged before it commits:
  installed texts with a closed gate still answer `NOT_AVAILABLE_NOW`.
- **Loopback only.** Any host but `localhost`, `127.0.0.1` or `::1` is refused before connecting: installing on a hosted
  environment is a separate, later authorization.
- The verifier runs on a FULLY migrated database and rolls everything back.

## S6-07 - Export My Data for Matching / Introductions (migration 0168, CP4)

`0168_personal_export_matching_introductions_v1.sql` re-states `personal_data_private.build_personal_export_v1` - the
`0153` body byte for byte plus ONE section, `matchingAndIntroductions` - and adds ONE owner-only reader. It creates no
relation (the erasure census is unchanged). Record: `docs/e2e/QANDEEL_S6_07_IMPLEMENTATION_RECORD_v1.md` §12.

```text
build_personal_export_v1(subject)            no role (run by prepare_data_exports_v1): the reader's own preparation,
                                             enrollment (with consent versions), confirmed facts, delivered proposals
                                             (the screen's word, the reader's decisions, no arrival instant),
                                             Introductions (own messages, shares, photo facts, acts), kept words,
                                             reactivations; notYetIncluded = shared, public, replay
list_my_introduction_photo_renditions_v1()   authenticated: the caller's own photo renditions that still exist, each
                                             with its Introduction's start instant, stage, handle and shared flag - for
                                             the export download, which still authorizes every photo on the token
```

```sh
npm run verify:personal-export-matching-introductions:integration
npm run verify:s6-07-final-journey:integration
npm run prove:export-bundle:postgrest        # needs POSTGREST_URL / _JWT_SECRET, the QANDEEL_MEDIA_S3_* values, RCLONE_LOG_FILE, a built API
npm run test:s6-07-export-final-integration-contract
```

The verifiers need `DATABASE_URL` pointing at a FULLY migrated database; their behaviour sections roll back, and the
CW2-08 and I-07D seams are restored byte for byte. The journey (`verify-s6-07-final-journey.mjs`) runs enrollment ->
proposal -> first approval -> forward -> acceptance -> World -> Activity / entry truth -> export on the human boundaries,
with production closed first (J01) and a decline on each side, an expiry, a consent withdrawn, a pending deletion, END and
the real erasure.

## S7-01 - Personal Replay secure integration and account erasure (migration 0169)

`0169_replay_personal_secure_integration_erasure_v1.sql` opens the frozen I-06 Replay runtime to the human, for their own
text conversations only, through the 0138 wrapper shape, and delivers Replay's account-erasure module in the same change
(`QAN-BL-ACCT-02`). It is a controlled forward amendment of I-06 (`docs/replay-runtime-v1.md` §64). Record:
`docs/e2e/QANDEEL_S7_01_IMPLEMENTATION_RECORD_v1.md`.

```text
read_my_replay_capability_v1()                       authenticated: whether a new Replay act would be admitted now (a hint)
create_my_replay_draft_v1(cmd, session, first, last) authenticated, gated: a draft over ONE contiguous range of whole
                                                     messages of the caller's own covered MY_WORLD conversation
revise_my_replay_draft_v1(cmd, replay, rev, f, l)    authenticated, gated: the same, against the draft revision composed on
prepare_my_replay_preview_v1(cmd, replay, rev)       authenticated, gated: a real preview version (sealed K(TC) per moment)
finalize_my_replay_version_v1(cmd, replay, version)  authenticated, gated: a PRIVATE final version - never a distribution
reopen_my_replay_for_revision_v1(cmd, replay, ver)   authenticated, gated: back to a draft from that version
read_my_replay_v1 / _version_v1 / _moments_v1        authenticated, ungated, creator-exact: state, the version with its
                                                     render truth contract and both layers, the moments (text only while
                                                     viewable)
read_my_replay_moment_analysis_v1(r, v, ordinal)     authenticated, ungated: the canonical K(TC) at that moment, re-derived
                                                     through 0072 and served only if it re-digests to what was frozen
list_my_conversation_replays_v1(session)             authenticated, ungated: the caller's Replays of ONE own conversation
```

- **Posture.** Every public function is a one-line `SECURITY INVOKER` wrapper, `authenticated` only; every body is a
  `replay_private` definer; the actor is `auth.uid()` alone and no argument names a human, a source class or a source
  unit. The five frozen I-06 primitives stay executable by no application role; the wrappers call them as the session
  subject. Zero rows / `UNAVAILABLE` for anything that is not the caller's: one answer, no existence oracle.
- **The gate.** `replay_private.replay_launch_capability_states` (scope `PERSONAL_REPLAY`) ships with **no row**, so
  every command answers `NOT_AVAILABLE_NOW` and writes nothing. Only the operator setter (no application role) writes
  it; each command binds it `FOR SHARE` before the primitive and records the snapshot beside its act. It is not the
  CW2-08 Launch Gate: the CW2-08 seam still answers `NOT_EVALUATED`, and every distribution path stays closed.
- **Retries.** An equivalent retry is answered from committed history (deterministic identities); the same command id
  naming another request is `COMMAND_CONFLICT`. Every `40001` / `PT409` of the primitives becomes one bounded word
  (`CHANGED`, `SOURCE_CHANGED`, `MOMENT_NOT_SEALED`, `ANALYSIS_CHANGED`, ...), so a PostgREST before v16.0 never re-runs it
  (`verify-0150` ABSORBED, re-anchored).
- **The open head.** A moment is sealed only below the Live Head, so a range that reaches the newest message answers
  `MOMENT_NOT_SEALED` until a newer message exists (frozen I-06 / 0072).
- **Erasure.** `account_erasure_private.erase_personal_replays_v1` deletes the whole Personal Replay footprint children
  first in foreign-key order; the coordinator (forward-replaced from 0164 with named edits) locks the account's Replays
  ascending after the claims and before the account row. 29 Replay relations are registered; `REPLAY` is covered. Rows
  outside the Personal path (another human's approver / authorization, a non-`MY_WORLD` manifest, a package, a
  reconciliation command or event) are the new class `REPLAY_OUTSIDE_PERSONAL` (`QAN-BL-ACCT-03`, not covered): a truthful
  `BLOCKED`, nothing erased, re-armed when covered. The two I-06 history guards are narrowed in place with the 0164 prefix.
- **Deployment.** Not deployed; nothing opens the gate.

```sh
npm run verify:replay-personal-secure-integration:integration
npm run test:s7-01-replay-secure-integration-contract
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. Its posture and behaviour sections run in
rolled-back transactions with the gate set for the run only; its races (G01 - G06) commit their own fresh humans on real
connections and remove them afterwards.

## S8A-01 - DeepSeek admitted to the AI-COST-01 ledger (migration 0170)

`0170_s8a_01_deepseek_provider_ledger_admission_v1.sql` is the reviewed provider admission that 0135 requires ("a fourth
provider ... is a reviewed change here, never an implicit widening"), forward-only and in one transaction. Migrations
`0001`–`0169` are untouched.

- **What it replaces in place** (same signature, return type, volatility, security posture, `search_path`, owner and
  grants): `ai_provider_operation_is_known_v1` (adds `DEEPSEEK` / `DEEPSEEK_CHAT_COMPLETIONS_CREATE`),
  `ai_complete_usage_kinds_v1` (adds DeepSeek's partition `CACHE_READ_INPUT_TOKEN` + `INPUT_TOKEN` + `OUTPUT_TOKEN`, and
  an `ELSE` that answers an empty partition) and `begin_ai_provider_call_v1` (0135's body with only the provider
  allow-list line changed).
- **Why the three move together.** In 0135 the usage-kind CASE had no `ELSE`: for a provider it does not name it yields
  NULL, and a NULL comparison makes the settlement's COMPLETE / INCOMPLETE validation and the Price Card kind CHECK pass
  instead of refusing. Admitting a provider at begin alone would have opened that hole; now an unlisted provider fails
  closed everywhere.
- **What it does not change.** No table, constraint, row, price, Price Card, Credit policy or grant. DeepSeek calls settle
  `UNPRICED` until an operator registers a reviewed Price Card (time-of-day pricing: `QAN-BL-AI-03`). Credits stay
  `CREDIT_POLICY_NOT_ACTIVATED`. The service-role surface stays the five 0135 functions.
- **Deployment.** Not deployed.

```sh
npm run verify:ai-usage-deepseek-admission:integration
npm run test:s8a-01-deepseek-production-integration-contract
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. It checks the posture of the three replaced
functions and the service-role surface, then, in a rolled-back transaction, a DeepSeek begin and every settlement shape,
the refusals of an unlisted provider and of a foreign usage kind, and exact rating once reviewed Price Cards exist.

## S8B-07 RB-2 / S1 - Semantic commit instants (migration 0201)

`0201_s8b_07_semantic_commit_instants_v1.sql` is REPLAY-COSMOS-01 RB-2's first slice, under the Product Owner's
authorization "RB-2/S1 ONLY" (2026-11-23: D-RB2-1, D-RB2-5a, D-RB2-7a, D-RB2-9, D-RB2-11). It is forward-only and one
transaction. Earlier migrations are untouched. Record: the
[S8B-07 record](../docs/e2e/QANDEEL_S8B_07_ORIGINAL_AUDIO_REPLAY_RECORD_v1.md) §15.

- **The ledger.** `session_semantic_commit_instants` holds one append-only row per committed transaction that moved a
  Session's semantic clock. Each row names the range it covers (`from` → `through`, as SP and same-SP sequence), the
  writing transaction (`xact_id`, `pg_current_xact_id()`), `trigger_at` (a lower bound only) and `observed_at`.
- **The recorder.** A `DEFERRABLE INITIALLY DEFERRED` row constraint trigger on `session_semantic_clocks` reads the clock
  as it stands, never `NEW`. A transaction's first firing inserts; every later firing of the same transaction folds into
  that one row, keyed by transaction identity. A no-op move writes nothing. A backward move, or a fold that does not
  touch exactly one row, aborts the transaction (`55000`). A ledger failure is never swallowed: there is no handler.
- **The guard.** The ledger enforces its own identity and chain. An insert must carry its writer's own transaction and
  continue the chain exactly. An update is either that transaction's forward fold or one observation by another
  transaction. A delete is admitted only inside the governed account erasure.
- **Observation.** `server_observe_session_semantic_commits_v1(session)` and the bounded sweeper
  `server_observe_unobserved_semantic_commits_v1(limit)` write `observed_at` once, only on rows another, committed
  transaction wrote. MVCC visibility is the authority. Numeric clock comparisons are diagnostics only.
- **Posture.** postgres-owned, RLS with no policy, no client grant. Only the two observers are executable, by
  `service_role` only. Rows cascade from their Session and leave with the account erasure. The 0130 export is not
  extended: it carries no engine internals, so nothing it carries today is narrowed. A future export obligation is a
  Product Owner decision.
- **What it does not do.** No API caller, worker or schedule; no Replay read (0202); no backfill. Sessions that moved
  before 0201 get a deploy-boundary row (`covers_from_sp1 = false`) at their next semantic commit.
- **Deployment.** Not deployed.

```sh
npm run verify:semantic-commit-instants:integration
npm run test:semantic-commit-instants-contract
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. It COMMITS fixtures, because transaction
identity, deferred firing and MVCC visibility exist only across real commits, and it removes every fixture person through
the account erasure itself. Its planted defects run inside one rolled-back transaction.

## S8B-07 RB-2 / S3 - Replay historical availability read (migration 0202)

`0202_s8b_07_replay_historical_availability_v1.sql` is REPLAY-COSMOS-01 RB-2's availability read, under the Product
Owner's "RB-2 / M-2 + S3 PRODUCTION IMPLEMENTATION — Direct Historical Binding" authorization (2026-11-24, CP1). It is
forward-only and one transaction, adds two functions and no relation, and leaves `0201` byte-identical. Record: the
[S8B-07 record](../docs/e2e/QANDEEL_S8B_07_ORIGINAL_AUDIO_REPLAY_RECORD_v1.md) §16.

- **The read.** `server_read_replay_version_availability_v1(user, replay, version)` returns one row per selected moment
  of the owner's CURRENT version: its state and, when `RECORDED`, its placement (`IN_RECORDING` run + run clock ms, or
  `AFTER_END`), each row bound to the version, its revision, its source-window digest and the ledger watermark.
- **The completing row.** A moment's analysis is committed by the FIRST ledger row whose `through_sp` passes the
  moment's SP: the row that seals it. The projection's same-SP sequence is a freshness token of the live head, not a
  coordinate, and `observed_at` / `trigger_at` are never times.
- **States.** `UNESTABLISHED` (no ledger, or a deploy boundary), `BROKEN` (a chain gap, or no sealing row yet),
  `ORDINAL_ONLY` (a V1 version), `RECORDED`. Nothing is guessed.
- **Placement.** Only a LIVE_CALL recording of the version's own Session and owner certifies, through the seam
  `voice_private.replay_call_certified_capture_ms_v1(call, sp, seq)`. In `0202` the seam returns NULL: nothing is
  certified until M-2 (`0203`) replaces it. A certified position goes in the first presented run of that recording that
  ends after it, at or after the position, never earlier; otherwise the moment is `AFTER_END`.
- **Posture.** postgres-owned, STABLE, SECURITY DEFINER, empty `search_path`, no handler, no dynamic SQL, no write. The
  read is executable by `qandeel_replay_media` only; the seam by nobody.
- **Deployment.** Not deployed.

```sh
npm run verify:replay-historical-availability:integration
npm run test:replay-historical-availability-contract
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. It commits fixtures (the ledger exists only
across real commits), plants a certifying seam for the placement scenarios, and removes every fixture person through the
account erasure. Its eight planted defects each have a canonical control.

## S8B-07 RB-2 / M-2 - Live call certified clock marks (migration 0203)

`0203_s8b_07_live_call_clock_marks_v1.sql` is REPLAY-COSMOS-01 RB-2's direct historical binding (M-2), under the Product
Owner's "RB-2 / M-2 + S3 PRODUCTION IMPLEMENTATION — Direct Historical Binding" authorization (2026-11-24, CP2 / CP4).
Forward-only, one transaction; `0201` is byte-identical and `0202`'s read is untouched — only its seam is replaced. Record:
the [S8B-07 record](../docs/e2e/QANDEEL_S8B_07_ORIGINAL_AUDIO_REPLAY_RECORD_v1.md) §17; protocol:
[Live Call Protocol v2](../docs/voice/QANDEEL_LIVE_CALL_PROTOCOL_v2.md).

- **The chain.** A slot statement (`server_call_clock_slot_v1`, `service_role` only) persists the echoes received since
  the previous slot and takes `pg_current_snapshot()` LAST; the API sends CLOCK_MARK only after it has committed; the
  Android phone echoes the capture position of the first frame captured at least 100 ms after the mark arrived. An echo
  certifies W = the longest contiguous prefix of the call's Session ledger visible in that snapshot
  (`pg_visible_in_snapshot(xact_id, snapshot)`, stopping at the first hole): every row of W committed before the mark was
  sent, hence before the echoed frame was captured.
- **Relations** (`voice_private`): `call_clock_snapshots` (per API instance, collected after 120 s), `call_clock_marks`
  (one row per certified ledger coordinate, write-on-change) and `call_clock_cert_ranges` (the compacted Pareto pairs of
  an ENDED call, one row per call). Marks and ranges cascade with the call and the person (`ACCOUNT_CASCADE`).
- **Write-on-change.** An echo is stored only if no held pair with an echo at or before it already certifies as long a
  prefix. The seam (`replay_call_certified_capture_ms_v1`) is the minimum echo whose W covers the target: identical to
  keeping every echo (the verifier proves optimized == unoptimized on the same data).
- **Compaction.** `compact_call_clock_marks_v1` keeps the Pareto-minimal pairs of an ENDED call in its range row and
  deletes its marks; idempotent, merges later marks, never touches a live call, preserves every position.
- **Never early.** An unknown, expired, foreign-instance or malformed echo is dropped; a snapshot cannot certify a commit
  it does not see; a hole stops W. `observed_at` and `trigger_at` are never read. iOS is never asked (fail-closed).
- **Deployment.** Not deployed.

```sh
npm run verify:live-call-clock-marks:integration
npm run test:live-call-clock-marks-contract
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. It commits fixtures (the ledger exists only
across real commits), models lost, delayed, reordered and duplicated echoes and a reconnect against a reference, measures
WAL, and removes every fixture person through the account erasure. Its six planted defects each have a canonical control.

## INTEL-LIVE-01 CP1 - Live call provisional attention (migration 0204)

`0204_intel_live_01_call_attention_v1.sql` is INTEL-LIVE-01's producer of continuous in-speech understanding, under the
Product Owner's "INTEL-LIVE-01 — Final PO Execution Authorization" (2026-11-25) on the CP0 contract stack v1.0 → v1.1 → A1 → A2
(D-2, D-4 approved). Forward-only, one transaction; nothing earlier is dropped or redefined except 0191's permit grant (one
kind added). Record: the [INTEL-LIVE-01 record](../docs/e2e/QANDEEL_INTEL_LIVE_01_IN_SPEECH_UNDERSTANDING_RECORD_v1.md).

- **Relations** (`voice_private`): `call_attention_evaluations` (the coverage ledger: one row per admission or recorded miss,
  the evidence span it accounts for on the call clock, its outcome and measurements, no text), `call_attention_events`
  (SET / WITHDRAW from an evaluation, CONFIRMED / EXPIRED from settlement: a subject key, a label of at most 40 characters, a
  kind, a confidence and an optional reference to one of the person's own Threads; never a transcript, an INTERIM or audio)
  and `call_attention_settlements` (one marker per settled half). Erasure coverage is registered for all three.
- **The one writer** (`server_record_call_attention_evaluation_v1`) writes the coverage row, its events and the watermark's
  advance in one transaction under the call's lock, fenced by the connection epoch (`FENCED`), idempotent
  (`ALREADY_COVERED`), and refuses a late or overlapping result while recording it (`STALE_RESULT`,
  `STALE_AFTER_SETTLEMENT`, `STALE_AFTER_END`). Only `DEVELOPMENTS` / `NONE` and the explicit misses `MISSED_HANDOVER` /
  `DEGRADED_SUSPENDED` advance the watermark; `TIMEOUT` / `REFUSED` / `PROVIDER_FAILED` / `DEFERRED_PERMIT` leave the span
  pending. Every producer event carries `anchor ≤ evidence ≤ produced` on the call clock.
- **Readers.** `server_read_call_attention_state_v1` (per-track watermark and open subjects; a resumed or moved connection
  starts from it) and `server_read_call_attention_threads_v1` (the person's named Threads of the session, by id).
- **Settlement.** `server_settle_call_attention_v1` after a half's durable completion, `server_settle_due_call_attention_v1`
  for a crash in between: every subject still open on that track up to the turn's end is CONFIRMED when its Thread reference
  is one the durable half bound (identity by id, never by text), otherwise EXPIRED. Idempotent; no model.
- **Widenings.** The background permit kind `PROVISIONAL_ATTENTION` (0191's shared permits) and the cost family
  `LIVE_ATTENTION_EVALUATION` (0135 / 0184).
- **Earlier verifiers re-anchored** (declared, migration-aware; no assertion removed, no migration changed). API CI on
  `6400dc37` failed in `verify-migration-0171` C-1 (`20 !== 19`), the first of the earlier verifiers that pin what 0204
  widens. Each one now adds exactly 0204's part once 0204 is applied, and holds it to its own rules:
  - the cost family: 0171, 0174, 0175, 0176, 0181 and 0182, through `live-attention-cost-family-0204.mjs`, in the 0184
    voice-family style;
  - the seven new `voice_private` internals: 0183 S0b, 0185 C0 and 0186 C0b, through `replay-rb2-census.mjs`
    (`voiceInternals0204()`, derived from the migration's ACL block, never copied);
  - the migration order: 0194, 0195 and 0196, where exactly 0204 follows 0203.
- **Not here.** Nothing provisional reaches CUs, Threads, Live Focus, Memory, the semantic clock or 0201's ledger; no Replay
  read (CP3), no protocol message (CP2). **Deployment:** not deployed. **The next migration is 0205.**

```sh
npm run verify:live-call-attention:integration
npm run test:live-call-attention-contract
```

**Amended by 0325** (`0325_r3_late_correction_during_the_call_v1.sql`, R3 WP1, `QAN-BL-INTEL-55`; the Product Owner's decision
of 2026-12-29 and authorization of 2026-12-30). A result understood after its turn settled is no longer refused while the call
is active: it is recorded with its events, numbered after the settlement and at the position it was produced, so the live map
shows a correction at once and Replay never shows it earlier. `STALE_AFTER_SETTLEMENT` is not written any more; old rows keep
it. The next settlement of the track closes such a subject and compares it with the durable reading of its **own** turn. Two
functions edited, nothing else; the same verifier proves it (S-05, S-07) with two negative controls (S-08). **Deployment:** not
deployed.

**0326** (`0326_r3_wp4a_unified_foundation_v1.sql`, R3 WP4-A, `QAN-BL-INTEL-53`; the Product Owner's
[authorization](../docs/final-roadmap/ANDEEL_R3_WP4A_CONTRACT_AUTHORIZATION_PO_DECISION_2026-12-31.md) of 2026-12-31). No provider call, no deletion, forward only.

- **With no consent text installed nothing is analysed**, exactly as for a person who has not agreed. Only the owner of an isolated synthetic
  database can say otherwise, with `DATABASE_URL=<url> node database/allow-synthetic-analysis.mjs --confirm SYNTHETIC_ONLY`; no role can read or write that row.
  A verifier or proof that relies on analysis without a consent text needs it after the migrations.
- **Learning does not stop unseen.** A person whose analysis may not run is not claimed; words said outside the agreement are not claimed with the rest;
  a turn whose event was delivered and then lost is delivered again at most five times (`rearm_lost_runtime_events_v1`); a stretch whose Readings
  could not be written is not recorded as learned; `server_learning_waiting_v1` counts what waits, without content.
- **The live map** (`get_session_historical_projection_v2` only): a Reading known when the conversation began stands on its topic, with the person's own
  words from its evidence; `get_my_open_matters_v1` gives a person their open matters; `get_my_reading_words_v1` gives the words a Reading rests on as of one
  moment, those of earlier conversations included (asked when a Reading is opened; never by Replay). V1, on which saved and shared Replay rest, is untouched.
- **Earlier verifiers re-anchored** (declared, `database/r3-0326-anchor.mjs`): the migration order in 0194, 0195, 0196 and 0207; the pinned session map in
  0210, 0253 and 0263; the two assertions of 0213 that a Reading from an earlier conversation is not shown on its topic. **Deployment:** not
  deployed. The migration after it is 0327.

```sh
node --env-file-if-exists=.env database/verify-migration-0326.mjs
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the writer's coverage, fencing,
idempotency, staleness and atomicity, the readers, settlement by identity, the permit kind and erasure.

## INTEL-LIVE-01 CP3 - Replay attention read (migration 0205)

`0205_intel_live_01_replay_attention_read_v1.sql` is the Replay read of a live call's provisional attention (Lane B), under
the Product Owner's "INTEL-LIVE-01 — CP2 ACCEPTANCE & PO EXCEPTION" (2026-11-26) and **D-CP3** (2026-11-26): one new read
function, the Replay role only, strict ownership, consent, CURRENT version and deletion guards, **no new table**, and 0204
and its accepted semantics unchanged. Record: the [INTEL-LIVE-01 record](../docs/e2e/QANDEEL_INTEL_LIVE_01_IN_SPEECH_UNDERSTANDING_RECORD_v1.md) §10.

- **The function** `public.server_read_replay_version_attention_v1(user, replay, version)` (`STABLE SECURITY DEFINER`,
  `search_path = ''`, EXECUTE for `qandeel_replay_media` only) returns, for the creator's own CURRENT V2 version, one
  `VERSION` row (the binding: ids, revision, source window binding digest) then one `EVENT` row per 0204 event of the
  calls whose recordings the version presents, in (call, event_seq) order. A call is named by its rank among the
  presented calls, never by its id. A V1 version returns the `VERSION` row alone.
- **Placement, as 0202 places a moment, never certified.** An event's words (its anchor) must lie in a presented `WINDOW`
  of its **own track** on its call's recording, else the event is not returned. Its floor is the server's own produced
  position (`PRODUCED_POSITION`) or, for a settlement, the settled-through position (`SETTLED_THROUGH`), placed in the first
  presented run of the same recording at or after the anchor's run whose clock ends after it, at `max(position, run
  start)`; none: `AFTER_END` (the closing display, Replay §19). 0203 certifies ledger prefixes only, so no attention event
  has a certified display instant; the reader labels every placement non-exact.
- **Guards.** Ownership (the Replay's creator, the calls' and every event's user and session); CURRENT (the one availability
  derivation and the plan's own re-derivation of the source windows); deletion (every presented call recording readable
  now, else nothing); consent (calls admitted only under CURRENT recording consent; a withdrawal is never a deletion reason,
  PRIV-W); coverage (only `DEVELOPMENTS` evaluations' events, C10; a settlement only when its SET is returned; nothing
  reconstructed for `MISSED_*`, C8).
- **Earlier verifiers re-anchored** (declared; no assertion removed): the migration order in 0194, 0195 and 0196 (exactly
  0205 follows 0204), and `tests/s8b-05-live-call-contract.test.mjs` (the last 17 migrations). The S7-04 contract admits
  0205 by its whole file name as the third Replay migration after 0169.
- **Not here.** No write, no table, no certification, no change to 0201 – 0204. **Deployment:** not deployed. **The next
  migration is 0206.**

```sh
npm run verify:replay-attention-read:integration
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. On 0202's two-call world it proves the exact rows
(11), the per-track window rule, the hold, tail and run-end placements, settlements and AFTER_END, C10 coverage, the
guards (a stranger, another Replay id or an unknown version read zero rows alike; a deleted recording and a due erasure
read zero rows; a V1 version reads the VERSION row alone; another Session's call is never read; no client role executes
it), that it writes nothing and sees no uncommitted row, and six planted defects caught (floor at the anchor, track rule removed, run end removed, non-`DEVELOPMENTS` admitted, foreign session,
owner check removed); fixtures are removed by account erasure.

## S8B-07 CP2-A.2 CP-β.3 - Replay export audio (migration 0206)

`0206_s8b_07_replay_export_audio_v1.sql` is the server's video-grade audio for a private Replay export, under the Product
Owner's "CP-β CONTINUATION / Q-1 – Q-5" (2026-11-29: 48 kHz server-side only, AAC-LC 96 kb/s mono muxed on the phone
without re-encoding) and the CP-α decisions D-2 / D-3 / D-4 / D-10. Record: the [S8B-07 record](../docs/e2e/QANDEEL_S8B_07_ORIGINAL_AUDIO_REPLAY_RECORD_v1.md) §22.12.

- **A third transient owner kind, `REPLAY_EXPORT`** (a playback artifact is never a render input, §22.4). Its subject is a
  `DOWNLOAD` / `SHARE_EXTERNALLY` I-06C package version, readable only while the package is the creator's own and
  `AUTHORIZED_FOR_DELIVERY`, its version FINALIZED, V2 and CURRENT, and the `REPLAY_AUDIO_DISTRIBUTION` voice gate open
  (seeded DISABLED; no migration opens it). Every 0196 read, heartbeat, completion, status check and stream re-check asks
  it again. The two kind CHECKs are widened by that one value.
- **`voice_private.export_audio_layouts`**: once per package and immutable (an UPDATE is refused, 42501), numbers only -
  the stated reading paces, each run's start on the presentation clock and the ends of the parts. `ACCOUNT_CASCADE`.
- **The layout is the phone's presentation clock** (`replayPresentationClock`): in entry order a TEXT item for its stated
  pace (within [3500, 12000] ms; no text reaches the server), the boundary pause before every later run, each run's 0196
  file length. The pauses and the reading time are silence in the file.
- **AR-07 parts** (split, never refuse; no duration cap): at most 20 minutes each, cut on the 64 ms grid (3 AAC units at
  48 kHz) inside silence with 64 ms on each side, else on the grid alone.
- **`public.server_request_transient_export_audio_v1`** records the layout (a different one for the same package is
  refused, `EXPORT_LAYOUT_MISMATCH`), then asks the ONE 0196 request path for the set, so the ledger, the live-call refusal,
  the backpressure, the generations, the 58-minute cap and the erasure ledger are the same code; 0196's request stays the
  only writer of an artifact. **`public.server_read_transient_export_job_v1`** gives a part's inputs (the part, its runs at
  their presentation starts, their plan rows, only the intersecting STORED segments) under a live lease. Both are the
  Replay pool role's only.
- **Replaced** (CREATE OR REPLACE, same signatures, every LISTENING and REPLAY_PLAYBACK path kept): the 0196 readability,
  proven reason, request and job read.
- **Earlier verifiers re-anchored** (declared; no assertion removed): the migration order in 0194, 0195 and 0196, the voice
  internals census in 0183, 0185 and 0186 (`replay-rb2-census.mjs`), `tests/s8b-05-live-call-contract.test.mjs` (the last
  18 migrations) and the S7-04 contract (0206 by its whole file name).
- **Not here.** No gate opened, no I-06C function changed, no public replay relation (census 36) or function named replay,
  no lock but the request's admission lock, no dynamic SQL, no delivery (CP2-B). **Deployment:** not deployed. **The next
  migration is 0207.**

```sh
npm run verify:replay-export-audio:integration
```

The verifier needs `DATABASE_URL` pointing at a FULLY migrated database. It proves the catalogue and ACL; the layout equal
to the phone's clock recomputed independently from the plan; the ledger, reuse and layout mismatch; the pace errors storing
nothing; every readability refusal (gate, PREVIEW_READY, PUBLISH, unauthorized, another person, no package, a direct 0196
request with no layout, not CURRENT with its proven reason) and the live-call refusal; the worker's reads, completion, read
and status, the gate revoked mid-job; and the 20-minute grid cut and the cut inside a pause. Everything is rolled back.

## 0327 — R3 WP3: the conversation list, a page at a time

- **What changed.** `list_conversation_sessions_v2(p_limit, p_before_at, p_before_id)` reads the signed-in person's own conversations newest first, at most
  100 a page, continuing strictly after one place in that order (`listed_at`, then `id`). A conversation in which nothing was said, named, recorded or called
  is left out: those are the empty records earlier builds made on every opening. No row is deleted or changed.
- **What was retired.** `list_conversation_sessions_v1`, which stopped at one page, is executable by no role. It stays defined, so what 0197 proved stays provable.
- **Unchanged.** The same bar as 0247: a deleted conversation leaves the list at once.
- **Deployment order.** The API of this change reads v2 only, so the migration is applied before the API; an API of before it cannot list
  conversations once 0327 is applied.

```sh
node --env-file-if-exists=.env database/verify-migration-0327.mjs
```

## 0328 — R3 WP2: the live map at any size

- **What changed.** A person's topics and links have no total: the link read refused above 256 linked topics, and the whole map failed with it.
  `get_session_live_map_v1(p_session_id, p_tc, p_regions, p_reading_id)` gives every topic (place, name) and the knowledge of up to eight regions; a world
  of 256 topics or fewer is given whole. `detail_thread_ids` names the topics whose knowledge is given (null: all), so a topic not yet read is never
  taken for one without knowledge. What is asked once for each topic is asked once for the person, and the history has an index by its person.
- **Moved, not changed.** V1's text is `session_knowledge_at_v1` and V2's is `live_map_at_v1`: private, executable by no role. V1 (Replay's authority) answers
  exactly as before; `verify-migration-0328.mjs` runs the replaced definitions (`r3-0328-before.sql`) beside the new ones.
- **Corrected.** A fact or a Reading the person asked to forget leaves the live map at once. A merged topic with a live link no longer refuses the current
  world. A relation corrected in 0242's ledger is the one drawn.
- **Retired.** Nothing. No row is changed or removed.
- **Deployment order.** The API of this change reads the new function, so the migration is applied before the API; an API of before it keeps working.

```sh
node --env-file-if-exists=.env database/verify-migration-0328.mjs
```

## 0329 — R3 WP4-B: a conversation of any length

- **What changed.** What was asked once for each message, unit or topic is asked once for all of them. `withheld_spans_of_v1` (messages) and
  `withheld_units_v1` (units) hold the one rule of forgetting; `withheld_spans_but_v1`, `unit_withheld_v1` and `topic_name_withheld_v1` read it. Nothing is
  remembered between reads: each read asks the current state. `incomplete_batch_v1` checks every batch of the conversation in one pass.
- **One body.** The four history reads (`get_conversation_*_runtime_context_v1`) are `analysed_history_v1`. `server_read_interpretation_topics_v2` gives the
  topics a reading names and the latest it asks for; V1 is V2 with everything.
- **New.** `conversation_exchanges_sharing_v1`: the exchanges before a reply's page that share words with the message, in their own words, for their person
  only (SECURITY INVOKER), what is forgotten withheld. No new table and no new index.
- **Retired.** Nothing. No row is changed or removed. `verify-migration-0329.mjs` runs the replaced definitions (`r3-0329-before.sql`) beside the new ones;
  earlier verifiers read the old text through `r3-0329-anchor.mjs`.
- **Deployment order.** The API of this change reads the new functions, so the migration is applied before the API; an API of before it keeps working.

```sh
node --env-file-if-exists=.env database/verify-migration-0329.mjs
```

## 0330 — R3 WP4-B: an understanding that now lives whole in a fuller one

- **What changed.** A new standing, `ABSORBED`, beside the eight: reached only from what is current, and left only back to it. It is not `RETIRED`: the
  understanding was not wrong. Its words, evidence and history are untouched, and the map and Replay say what stood at each moment.
- **Who decides.** Luna alone (`absorbs` on a new reading). No similarity, no score, no count. The database refuses only what it may not touch: another
  person's, one no longer current, one withheld, and one the person disagrees with. A refused step leaves it whole; the fuller one is formed either way.
- **What it carries.** The fuller one is recorded as grown from it (`reading_sources.absorbed`), so what is forgotten in the earlier one reaches it; it joins
  the topics and the parts of their life that held the earlier one.
- **When the fuller one no longer holds** (deleted, forgotten, or over), the earlier one stands again as it stood, at the next completion of Reflect.
- **Retired.** Nothing. No row is changed or removed.
- **Deployment order.** Before the API: an API of before it never sends `absorbs`; one of after it needs the new shape.

```sh
node --env-file-if-exists=.env database/verify-migration-0330.mjs
```

## 0331 — R3 WP4-B: the whole list of what ANDEEL remembers

- **What changed.** `server_owner_facts_v2` gives the person's facts a page at a time, newest first, by the rule 0321 set (nothing they asked to forget).
  Facts of one moment are never parted between two pages. `server_owner_facts_v1` is its first 500, for an API of before this change.
- **Retired.** The rule's own copy inside V1. No row is changed or removed.
- **Deployment order.** Before the API, which reads V2.

```sh
node --env-file-if-exists=.env database/verify-migration-0331.mjs
```

## 0332 — R3 WP4-B: an answer beside a new request

- **What changed.** A message could hold one Memory command, so "no, not those; forget the loan" closed the open question and dropped the new request. It now
  holds one answer and one request of its own (two partial unique indexes in place of `memory_control_commands_source_turn_key`).
  `server_open_memory_confirmation_v1` opens the new request beside an answer that settled its question; never beside one that is still asked or was not
  heard, and never twice. The new request only asks: what it names is forgotten when a later message confirms it.
- **One command expected.** `background_turn_commands_v1` and `history_material_in_session_v1` take the command that was carried out before the one that only asked.
- **Retired.** The one-command rule. No row is changed or removed.
- **Deployment order.** Before the API. An API of before it works as it did: it never opens a request beside an answer.
  **0340 follows.**

```sh
node --env-file-if-exists=.env database/verify-migration-0332.mjs
```

## 0340 — R3 WP5: reminders the person asks for

- **What changed.** `reminder_private.reminders` keeps what a person asked to be reminded of and when. `server_apply_reminders_v1` carries out the lines of one reply, all
  or none, once however often it is sent; `server_reply_reminders_v1` is what the reply is told; `server_fire_due_reminders_v1` tells each due reminder once, as an
  Activity item and notification intents, however many servers ask. `list_my_reminders_v1` and `cancel_my_reminder_v1` are the person's own.
- **Edited, by exact text.** The push planning (a requested reminder is not held for a minute), the person's copy of their data (one section). `own_opening_session_v1`
  also answers for a reminder. The verifiers that pin the export undo that section first (`pmc-0318-anchor.mjs`).
- **Kept.** A cancelled reminder keeps no words; an arrived one is removed after 90 days; account deletion removes all.
- **Deployment order.** The migration is applied before the API; an API of before it keeps working. `0329` to `0339` are left to R3 WP4-B: where `0340` is applied
  first, they still apply after it: shown on a local copy with `0329` to `0332`. **0341 follows.**

```sh
node --env-file-if-exists=.env database/verify-migration-0340.mjs
```

## 0341 — R3 WP5: a reminder never brings back what the person asked to forget

- **What changed.** The search of a forgetting (0310) is shown the waiting reminders among what is kept, in the same request. One that Luna names is not cancelled:
  its words are withheld from her, from the person's list and from its arrival (`reminder_private.withheld_v1`). Words given after the forgetting are new. One that arrived before loses them in Activity;
  from the yes until she has read it, a reminder says «تذكير» alone everywhere; a data copy prepared before is prepared again (`reminder_private.follow_forgetting_v1`).
- **Corrected.** What is due is found by its index. `0340` compared with `clock_timestamp()`, which no index can answer, so each ask read the waiting reminders of
  every person: 66 ms at 200,000, now 0.2 ms.
- **Deployment order.** Before the API. An API of before it reads a reminder without words as the text `null`, so the two go together. **0342 follows.**

```sh
node --env-file-if-exists=.env database/verify-migration-0341.mjs
```

## 0342 — R3 WP6: a Replay of several parts

- **What changed.** `open_my_replay_selection_v2` takes up to 100 parts, each by its first and last message; together they are one selection in the order of the
  conversation. `open_my_replay_selection_v1` is V2 with one part. A part asked for in conversation is exactly the exchanges it names
  (`andeel_reply_intents.replay_parts`); the request can also leave a topic out (`without`) or join one (`also`).
- **Closed.** A video is made of a whole conversation only. The map of a part is read from the whole conversation, so a copy of a part could show what was left
  out; until now only the launch gate stopped it.
- **Kept.** Every saved Replay. What a reply prepared before opens as one part. No row is changed or removed.
- **Deployment order.** `open_my_reply_action_v1` answers one column more, so this and the API of this change go together. **The next migration is 0343.**

```sh
node --env-file-if-exists=.env database/verify-migration-0342.mjs
```
