import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { humanModelInReply, humanModelReturns } from './human-model-reply-absence.mjs';

// QHIA-014A static anti-vacuity contract.
//
// QHIA-014 evaluated canonical main ae3a49a4 and correctly returned
// `FAIL - Human Intelligence activation is not latency-safe`, because the HSE
// Intelligence Snapshot was raw-awaited inside the one HIM Promise.all: it had
// no application-level foreground budget, ultimately inherited the shared
// 5000 ms Data API transport timeout, and failed the WHOLE TURN on a transport
// that simply could not answer.
//
// That remediation bounded the lane inside the orchestrator. The lane is gone:
// RE-ANCHORED by R3 WP4-A (A8, the Product Owner's decision of 2026-12-31): the Human Model takes no part in a reply.
// What is left to freeze, and frozen here:
//
//   * the orchestrator and the request builder hold nothing of the lane - no
//     service, no import, no engine span, no envelope, no wait - so no reply can
//     wait for the Snapshot, fail on it, or carry a fabricated one;
//   * the Snapshot service itself keeps the classification the remediation gave
//     it, for every remaining reader:
//   * exactly TWO failure classes degrade - a sanitized ServiceUnavailableException
//     and the frozen transient 408/429/502/503/504 infrastructure statuses - and
//     every other status, every unrecognized upstream error and every explicit
//     integrity failure stays fail-closed;
//   * the QHIA-011A opaque upstream identity accessor is NOT consulted by the
//     Snapshot classification;
//   * no second provider call is introduced;
//   * this task added no migration: 0061 remains the terminal Human
//     Intelligence Activation phase migration baseline, without freezing the
//     live repository's future migration numbering.
//
// Structure alone would be vacuous, so every structural rule is paired with the
// deterministic RUNTIME proof that must exist for it: the classification cases
// are asserted to be present in the shipped Snapshot service spec. And
// the anti-vacuity fixtures drive this same real guard over deliberately
// drifted sources, so "this contract would catch regression X" is proven rather
// than assumed.
//
// Forward-safe: nothing here forbids a later migration, a later Human
// Intelligence channel, a later bounded budget owner, or a later consumption
// boundary. It freezes this task's own wiring only.
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
// Negatives run on EXECUTABLE source only: every file's own prose legitimately
// names the shapes it documents the absence of.
const executable = (source) => source
  .split('\n')
  .filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*') && !line.trim().startsWith('/*'))
  .join('\n');

const SOURCES = Object.freeze({
  orchestrator: 'apps/api/src/conversation/conversation-orchestrator.service.ts',
  snapshotService: 'apps/api/src/human-model/him-intelligence-snapshot.service.ts',
  snapshotProjector: 'apps/api/src/human-model/him-intelligence-snapshot.projector.ts',
  memoryDataApi: 'apps/api/src/memory/memory-data-api.service.ts',
  providerSemantics: 'apps/api/src/model-router/human-intelligence-provider-semantics.ts',
  snapshotServiceSpec: 'apps/api/src/human-model/him-intelligence-snapshot.service.spec.ts',
  personalReply: 'apps/api/src/conversation/personal-reply-request.service.ts',
});
// The world the guard runs over: the shipped sources PLUS the real database
// migration listing. Carrying the listing inside the world lets the D2
// anti-vacuity suite drive the SAME shipped migration-freeze logic over a
// deliberately mutated listing (a migration claiming this task's identity)
// without ever creating a real production migration.
const shipped = Object.freeze({
  ...Object.fromEntries(Object.entries(SOURCES).map(([key, path]) => [key, read(path)])),
  migrations: Object.freeze(readdirSync(new URL('database/migrations/', root)).filter((name) => name.endsWith('.sql'))),
});

// The frozen transient infrastructure statuses - the ONLY MemoryDataApiError
// statuses the Snapshot may translate into transport unavailability.
const TRANSIENT_TRANSPORT_STATUSES = [408, 429, 502, 503, 504];
// Statuses that must NEVER become benign omission. 404 and unknown statuses are
// covered by the same default fail-closed branch.
const FAIL_CLOSED_STATUSES = [400, 401, 403, 404, 409, 500];

function violated(property) {
  throw new Error(`QHIA-014A Snapshot foreground latency-safe degradation contract violated: ${property}`);
}

function assertSnapshotLatencySafeDegradationContract(world) {
  const exe = Object.fromEntries(Object.entries(world)
    .filter(([, value]) => typeof value === 'string')
    .map(([key, source]) => [key, executable(source)]));

  // 1-7. The lane, its budgets, its barrier and its envelope are gone from the
  //      reply, whole.
  for (const part of humanModelInReply(world)) violated(`the Human Model takes no part in a reply: ${part}`);
  if (/setTimeout\(|setInterval\(|sleep\(|delay\(|retry\(/u.test(exe.orchestrator))
    violated('no timer, sleep, interval, delay or retry exists in the orchestrator');
  if ((exe.orchestrator.match(/Promise\.all\(/gu) ?? []).length !== 0)
    violated('no foreground barrier exists in the orchestrator');
  if ((exe.orchestrator.match(/this\.router\.generate\(/gu) ?? []).length !== 1)
    violated('exactly one Model Router invocation exists: no second provider call');
  if (/\.message\.includes\(|\.message\.match\(|\.message\.indexOf\(/u.test(exe.orchestrator))
    violated('no foreground failure is classified by substring matching an arbitrary error message');
  // The QHIA-013 compiler still accepts an absent session lane on its own.
  if (!exe.providerSemantics.includes('himContext?: HimModelContext;'))
    violated('the QHIA-013 compiler still accepts an optional session lane');
  if (!exe.providerSemantics.includes('if (!behavioralInstructionIds.length && !sessionReasoningContext && !brainContext) return undefined;'))
    violated('the QHIA-013 compiler still returns undefined only when EVERY channel is absent');

  // 8. The Snapshot service classification: three-way, status-only, sanitized.
  if (!exe.snapshotService.includes('export const HIM_SNAPSHOT_TRANSIENT_TRANSPORT_STATUSES'))
    violated('the transient infrastructure statuses are a frozen, named set');
  const statusSet = slice(exe.snapshotService, 'HIM_SNAPSHOT_TRANSIENT_TRANSPORT_STATUSES', ');');
  for (const status of TRANSIENT_TRANSPORT_STATUSES) {
    if (!new RegExp(`\\b${status}\\b`, 'u').test(statusSet))
      violated(`the transient transport status ${status} is classified as unavailable`);
  }
  for (const status of FAIL_CLOSED_STATUSES) {
    if (new RegExp(`\\b${status}\\b`, 'u').test(statusSet))
      violated(`the status ${status} is NEVER downgraded into benign omission: found it on the transient set`);
  }
  if (!/if\(error instanceof ServiceUnavailableException\)throw error;/u.test(exe.snapshotService))
    violated('an existing ServiceUnavailableException from the Data API transport is preserved as transport unavailable');
  if (!/if\(error instanceof MemoryDataApiError&&HIM_SNAPSHOT_TRANSIENT_TRANSPORT_STATUSES\.has\(error\.status\)\)throw new ServiceUnavailableException\(/u.test(exe.snapshotService))
    violated('exactly the frozen transient statuses become a sanitized ServiceUnavailableException');
  if (!/if\(error instanceof Error&&error\.message\.includes\('active binding integrity failure'\)\)throw new Error\('INTEGRITY_FAILURE'\);/u.test(exe.snapshotService))
    violated('the explicit database active-binding integrity failure is still classified FIRST and still fails closed');
  if (!/throw new Error\('INVALID_OR_UNOWNED_CONTEXT'\);/u.test(exe.snapshotService))
    violated('every unclassified repository failure keeps the pre-existing fail-closed identity');
  if (!/throw new Error\('UNSUPPORTED_CONTEXT'\)/u.test(exe.snapshotService))
    violated('local validation is unchanged and still runs before any repository read');
  // The QHIA-011A opaque identity accessor stays single-purpose: the Snapshot
  // classification reads the HTTP status and nothing else.
  if (exe.snapshotService.includes('readMemoryDataApiUpstreamIdentity'))
    violated('the Snapshot classification never consults the QHIA-011A opaque upstream identity accessor');
  if (/error\.message\s*\)|upstreamCode|upstreamMessage/u.test(slice(exe.snapshotService, 'catch(error){', 'INVALID_OR_UNOWNED_CONTEXT') ?? ''))
    violated('no raw upstream database text reaches the Snapshot classification or its sanitized message');
  if (!exe.memoryDataApi.includes('export function readMemoryDataApiUpstreamIdentity('))
    violated('the QHIA-011A accessor itself is unchanged');
  // The global Data API transport timeout is NOT touched by this task.
  if (!exe.memoryDataApi.includes('AbortSignal.timeout(5000)'))
    violated('the shared 5000 ms Data API transport timeout is unchanged');
  // The projector keeps every integrity rule: omission never weakened it.
  for (const integrity of ['INTEGRITY_FAILURE', 'UNSUPPORTED_CONTEXT']) {
    if (!exe.snapshotProjector.includes(integrity))
      violated(`the projector integrity boundary is unchanged: missing ${integrity}`);
  }

  // 9. The deterministic RUNTIME proofs must exist. Structure without runtime
  //    proof is exactly the vacuity this contract is written to prevent.
  for (const status of [...TRANSIENT_TRANSPORT_STATUSES, ...FAIL_CLOSED_STATUSES]) {
    if (!new RegExp(`\\b${status}\\b`, 'u').test(world.snapshotServiceSpec))
      violated(`the Snapshot service spec covers the ${status} classification`);
  }
  for (const proof of ['ServiceUnavailableException', 'MemoryDataApiError', 'INTEGRITY_FAILURE']) {
    if (!world.snapshotServiceSpec.includes(proof))
      violated(`the Snapshot service spec proves the classification: missing ${proof}`);
  }

  // 10. The durable historical fact this rule freezes (QHIA-015 phase closure
  //     repair, corrected by Fix 01 to TRUE forward-safety):
  //     0061_him_brain_context_bridge_v1.sql EXISTS as the terminal migration
  //     of the frozen Human Intelligence Activation v1 baseline.
  //
  //     "QHIA-014A added no database file" is a historical fact of that frozen
  //     baseline, recorded in the phase freeze document - it is NOT provable
  //     by scanning the future, mutable migration listing, so this guard bans
  //     no future migration number and no future migration filename/domain.
  //     A later, separately reviewed migration may legitimately revisit the
  //     same Snapshot latency/degradation domain under its own versioned
  //     change-control contract - proven in D3.
  if (!Array.isArray(world.migrations) || world.migrations.length === 0)
    violated('the world carries the database migration listing');
  if (!world.migrations.includes('0061_him_brain_context_bridge_v1.sql'))
    violated('the terminal Human Intelligence Activation phase migration 0061 exists');
}

function slice(source, start, end) {
  const from = source.indexOf(start);
  if (from < 0) return '';
  const to = source.indexOf(end, from + start.length);
  return to < 0 ? source.slice(from) : source.slice(from, to);
}

test('D1 - the shipped sources satisfy the frozen QHIA-014A latency-safe degradation contract', () => {
  assert.doesNotThrow(() => assertSnapshotLatencySafeDegradationContract(shipped));
});

test('D2 - anti-vacuity: the real guard rejects every named regression', () => {
  const drifts = [
    ...humanModelReturns(shipped),
    ['a foreground timer was introduced', {
      orchestrator: shipped.orchestrator.replace(
        '      const interactionPreferences = await interactionPreferencesPromise;',
        '      setTimeout(() => undefined, 25);\n      const interactionPreferences = await interactionPreferencesPromise;',
      ),
    }],
    ['a foreground barrier was introduced', {
      orchestrator: shipped.orchestrator.replace(
        '      const interactionPreferences = await interactionPreferencesPromise;',
        '      const [interactionPreferences] = await Promise.all([interactionPreferencesPromise]);',
      ),
    }],
    ['a fail-closed status was moved onto the transient set', {
      snapshotService: shipped.snapshotService.replace('new Set([408, 429, 502, 503, 504])', 'new Set([401, 403, 408, 429, 500, 502, 503, 504])'),
    }],
    ['a transient status was dropped from the frozen set', {
      snapshotService: shipped.snapshotService.replace('new Set([408, 429, 502, 503, 504])', 'new Set([408, 429, 502])'),
    }],
    ['the Snapshot service stopped preserving ServiceUnavailableException', {
      snapshotService: shipped.snapshotService.replace('if(error instanceof ServiceUnavailableException)throw error;', ''),
    }],
    ['the explicit database integrity failure lost its fail-closed classification', {
      snapshotService: shipped.snapshotService.replace(
        "if(error instanceof Error&&error.message.includes('active binding integrity failure'))throw new Error('INTEGRITY_FAILURE');",
        '',
      ),
    }],
    ['the Snapshot classification started reading the QHIA-011A opaque identity', {
      snapshotService: shipped.snapshotService.replace(
        'HIM_SNAPSHOT_TRANSIENT_TRANSPORT_STATUSES.has(error.status)',
        "readMemoryDataApiUpstreamIdentity(error).code === '57014'",
      ),
    }],
    ['the global Data API transport timeout was changed', {
      memoryDataApi: shipped.memoryDataApi.replace('AbortSignal.timeout(5000)', 'AbortSignal.timeout(300)'),
    }],
    ['the QHIA-013 compiler stopped accepting an absent session lane', {
      providerSemantics: shipped.providerSemantics.replace('  himContext?: HimModelContext;', '  himContext: HimModelContext;'),
    }],
    ['the Snapshot service spec stopped covering a fail-closed status', {
      snapshotServiceSpec: shipped.snapshotServiceSpec.replace(/\b409\b/gu, '418'),
    }],
    // QHIA-014 proof closure (Codex MEDIUM debt #2A): a mutated world in which
    // production dispatches a SECOND provider request - a real second
    // `this.router.generate(...)` call site on the live turn path, not a
    // comment and not a count constant - must be rejected by this same guard.
    ['a second production-like provider invocation was introduced', {
      orchestrator: shipped.orchestrator.replace(
        '      const finalized = await this.repository.finalizeTurn({',
        "      const secondCandidate = await this.engine('model_router',selection.path,()=>this.router.generate({\n"
        + "        task: 'CONVERSATIONAL_RESPONSE', path: selection.path, complexity: 'LOW',\n"
        + "        behavioralGuidance, context: assembledContext.messages,\n"
        + "        locale: 'und', modality: 'TEXT', latencyBudgetMs: 3000, costBudget: 'LOW', safetyLevel: 'STANDARD',\n"
        + '      }));\n'
        + '      void secondCandidate;\n'
        + '      const finalized = await this.repository.finalizeTurn({',
      ),
    }],
    // QHIA-015 Fix 01: the one durable migration fact this guard owns is that
    // the 0061 terminal phase baseline EXISTS. Its disappearance must be
    // rejected; no future migration number or filename/domain is ever banned
    // (that acceptance is proven in D3).
    ['the terminal phase migration 0061 disappeared from the listing', {
      migrations: Object.freeze(shipped.migrations.filter((name) => name !== '0061_him_brain_context_bridge_v1.sql')),
    }],
  ];

  for (const [label, overrides] of drifts) {
    const mutated = { ...shipped, ...overrides };
    for (const key of Object.keys(overrides)) {
      assert.notEqual(mutated[key], shipped[key], `the "${label}" mutation actually replaced its source text`);
    }
    assert.throws(
      () => assertSnapshotLatencySafeDegradationContract(mutated),
      /QHIA-014A Snapshot foreground latency-safe degradation contract violated/u,
      `the guard rejects: ${label}`,
    );
  }
});

test('D3 - a later, separately reviewed Human Intelligence surface stays legal', () => {
  // Forward-safety: this contract freezes QHIA-014A's own wiring, not the shape
  // of every future task. A brand-new consumption service changes nothing here.
  assert.doesNotThrow(() => assertSnapshotLatencySafeDegradationContract({
    ...shipped,
    providerSemantics: `${shipped.providerSemantics}\n// a later reviewed lane may be added here\n`,
  }));
  // QHIA-015 phase closure repair, corrected by Fix 01 to TRUE forward-safety:
  // a hypothetical LATER migration does NOT fail this historical guard because
  // of its number, NOR because it revisits the same Human Intelligence domain
  // - Brain Context, provider semantics, or this task's own Snapshot
  // latency/degradation surface - under its own separately reviewed versioned
  // contract. The live repository is not frozen to 0061 forever; only the 0061
  // terminal baseline of the frozen QHIA v1 phase stays proven. The fixtures
  // are listing entries only: no real migration is ever created here.
  for (const futureMigration of [
    '0062_future_phase_change.sql',
    '0062_him_brain_context_v2.sql',
    '0063_human_intelligence_provider_semantics_v2.sql',
    '0064_him_snapshot_latency_policy_v2.sql',
  ]) {
    assert.doesNotThrow(() => assertSnapshotLatencySafeDegradationContract({
      ...shipped,
      migrations: Object.freeze([...shipped.migrations, futureMigration]),
    }), `a future ${futureMigration} stays legal for this historical guard`);
  }
  assert.doesNotThrow(() => assertSnapshotLatencySafeDegradationContract({
    ...shipped,
    migrations: Object.freeze([...shipped.migrations,
      '0062_future_phase_change.sql',
      '0062_him_brain_context_v2.sql',
      '0063_human_intelligence_provider_semantics_v2.sql',
      '0064_him_snapshot_latency_policy_v2.sql',
    ]),
  }), 'all four future migrations together stay legal for this historical guard');
});

test('D4 - the contract is wired into package scripts and CI', () => {
  const packageJson = JSON.parse(read('package.json'));
  assert.equal(
    packageJson.scripts['test:him-snapshot-foreground-latency-safe-degradation-contract'],
    'node --test tests/him-snapshot-foreground-latency-safe-degradation-contract.test.mjs',
  );
  const ci = read('.github/workflows/api-ci.yml');
  const staticStep = ci.indexOf('test:him-snapshot-foreground-latency-safe-degradation-contract');
  assert.ok(staticStep > 0, 'CI runs this static contract');
  assert.ok(staticStep < ci.indexOf('Apply all migrations to fresh PostgreSQL'),
    'it runs before the database bootstrap: a pure static guard needs no database');
});

test('D5 - QHIA-014A changes no database file', () => {
  // Absolute: the expected database diff for this task is ZERO - a historical
  // fact of the frozen QHIA v1 baseline, recorded in the phase freeze
  // document. The migration fact the real guard owns (rule 10) is that the
  // 0061 terminal phase baseline EXISTS: D2 proves its disappearance is
  // rejected, and D3 proves future migrations - same-domain ones included -
  // stay legal. Here, prove the listing the guard consumed IS the real
  // migrations directory, read independently.
  assert.deepEqual(
    [...shipped.migrations],
    readdirSync(new URL('database/migrations/', root)).filter((name) => name.endsWith('.sql')),
    'the world migration listing is exactly the real database/migrations directory',
  );
  // The two production files this task owns perform no database work of their
  // own: the Snapshot service still reaches the database through the one
  // pre-existing repository call, and the Orchestrator through none.
  for (const forbidden of ['SELECT ', 'INSERT ', 'UPDATE ', 'GRANT ', 'CREATE POLICY', 'rpc/', 'supabase', 'SUPABASE_']) {
    assert.ok(!executable(shipped.orchestrator).includes(forbidden), `the Orchestrator performs no database work: found ${forbidden}`);
    assert.ok(!executable(shipped.snapshotService).includes(forbidden), `the Snapshot service performs no database work: found ${forbidden}`);
  }
  assert.equal(
    (executable(shipped.snapshotService).match(/this\.repository\.readIntelligenceSnapshot\(/gu) ?? []).length,
    1,
    'the Snapshot service still issues exactly the one pre-existing repository read',
  );
});
