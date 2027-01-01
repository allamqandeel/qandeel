// T-03B1b2 - Focus Runtime Orchestration + Activation Readiness: the static
// anti-scope contract.
//
// Secret-free and CI-runnable. Behaviour is proven by the Jest suites under
// apps/api/src/conversational-focus and the real-PostgreSQL 0067 verifier.
// This contract guards the SHAPE across the repository, above all
// AC-B1B2-01: the B1 runtime exists, is fully executable with fakes, and is
// NOT live - nothing is granted, nothing is revoked, nothing is registered,
// and the T-03A2 production path is byte-for-byte untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/gu, '\n');
const readJson = (path) => JSON.parse(read(path));
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/^\s*\/\/.*$/gmu, '');
const stripSql = (text) => text.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n');
function gitBlobId(content) {
  const bytes = Buffer.from(content, 'utf8');
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}
function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}
const relative = (file) => file.slice(rootPath.length).replace(/^[\\/]/u, '').replace(/\\/gu, '/');

const FOCUS_DIR = 'apps/api/src/conversational-focus';
const migration = read('database/migrations/0067_conversation_focus_runtime_integration_readiness_v1.sql');
const executable = stripSql(migration);
const service = stripComments(read(`${FOCUS_DIR}/conversation-focus-establishment.service.ts`));
const repository = stripComments(read(`${FOCUS_DIR}/conversation-focus-runtime.repository.ts`));
const mapper = stripComments(read(`${FOCUS_DIR}/conversation-focus-runtime-mapper.ts`));
const runtimeTypes = stripComments(read(`${FOCUS_DIR}/conversation-focus-runtime.types.ts`));
const binding = stripComments(read(`${FOCUS_DIR}/focus-resolution-binding.ts`));
const runtimeCode = [service, repository, mapper, runtimeTypes, binding].join('\n');
const dataApi = stripComments(read('apps/api/src/conversation/supabase-data-api.service.ts'));
const serviceRoleApi = stripComments(read('apps/api/src/conversation/supabase-service-role-api.service.ts'));
const conversationModule = read('apps/api/src/conversation/conversation.module.ts');
const conversationService = read('apps/api/src/conversation/conversation.service.ts');
const establishment = read('apps/api/src/conversation-unit/conversation-temporal-establishment.service.ts');
const unitRepository = read('apps/api/src/conversation-unit/conversation-unit.repository.ts');
const migration0065 = read('database/migrations/0065_session_semantic_clock_sp_lh_delivery_v1.sql');
const rootPackage = readJson('package.json');
const apiPackage = readJson('apps/api/package.json');
const apiCi = read('.github/workflows/api-ci.yml');
const mobileCi = read('.github/workflows/mobile-ci.yml');

test('migration 0067 exists, orders after 0066, and 0064 / 0065 / 0066 keep their exact pins', () => {
  const migrations = readdirSync(join(rootPath, 'database/migrations')).filter((name) => name.endsWith('.sql')).sort();
  // (T-03B2b2 added 0068, the durable Thread / Home substrate, pinned by its
  // own contract; 0067 stays the newest READ / AUDIT migration of T-03B1.)
  assert.ok(migrations.includes('0067_conversation_focus_runtime_integration_readiness_v1.sql'));
  assert.ok(migrations.indexOf('0067_conversation_focus_runtime_integration_readiness_v1.sql')
    > migrations.indexOf('0066_durable_reference_emerging_focus_sp_substrate_v1.sql'));
  assert.equal(gitBlobId(read('database/migrations/0064_committed_conversational_unit_substrate_v1.sql')), '0a2ee63980e59072b3e9f52a643efa8220e95b08');
  assert.equal(gitBlobId(read('database/migrations/0065_session_semantic_clock_sp_lh_delivery_v1.sql')), '3dc061c71bcb237cec648abb2d1fa02f450cd57f');
  assert.equal(gitBlobId(read('database/migrations/0066_durable_reference_emerging_focus_sp_substrate_v1.sql')), '9f0588d5ca46329a8721ee30302f49d227a357ae');
  assert.ok(existsSync(new URL('database/verify-migration-0067.mjs', root)));
  assert.ok(existsSync(new URL('database/tests/conversation-focus-runtime-integration-readiness-v1.test.mjs', root)));
});

test('the runtime orchestration service, repository, mapper and lazy binding exist and are plain classes', () => {
  for (const name of ['conversation-focus-runtime.types.ts', 'conversation-focus-runtime.repository.ts', 'conversation-focus-runtime-mapper.ts',
    'conversation-focus-establishment.service.ts', 'focus-resolution-binding.ts', 'conversation-focus-establishment.service.spec.ts']) {
    assert.ok(existsSync(new URL(`${FOCUS_DIR}/${name}`, root)), `${name} exists`);
  }
  assert.match(service, /export class ConversationFocusEstablishmentService \{/u);
  assert.match(repository, /export class ConversationFocusRuntimeRepository implements ConversationFocusRuntimeBoundary \{/u);
  assert.doesNotMatch(runtimeCode, /@Injectable\(|@Module\(|@Controller\(|from '@nestjs\//u, 'no Nest decorator and no Nest import anywhere in the runtime');
  assert.match(service, /constructor\(\s*private readonly repository: ConversationFocusRuntimeBoundary,\s*private readonly createSegmentationBinding: CuSegmentationBindingFactory,\s*private readonly createFocusBinding: FocusResolutionBindingFactory,\s*\)/u);
  assert.match(service, /async establish\(userId: string, result: OrchestratedTurnResult\): Promise<OrchestratedTurnResult>/u, 'the same entry shape as T-03A2');
  assert.match(service, /return \{ liveHead, committedEvents: ordered \};/u, 'the same external temporal delivery shape');
});

test('AC-B1B2-01 resolved by T-03D: the B1-ONLY runtime is still never registered or called; the live path is the FINAL semantic chain', () => {
  // T-03D (the ONE authorized cutover) wires the FINAL B1 + B2 + B3 + LF chain
  // in ConversationModule and calls it from ConversationService. The B1-only
  // runtime of this slice is superseded and stays unregistered and uncalled.
  assert.doesNotMatch(stripComments(conversationModule), /ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|with_focus_v1|focus_runtime_context|conversation-focus-establishment|conversation-focus-runtime/u);
  assert.doesNotMatch(stripComments(conversationService), /conversational-focus|ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|with_focus_v1/u);
  assert.match(conversationService, /private readonly semantic: ConversationSemanticEstablishmentService/u);
  assert.match(conversationService, /return this\.establishSemanticChain\(userId, await this\.orchestrator\.orchestrate\(/u);
  assert.match(conversationModule, /ConversationSemanticEstablishmentService/u);
  assert.doesNotMatch(conversationModule, /ConversationTemporalEstablishmentService,|provide: ConversationTemporalEstablishmentService/u, 'no temporal-only fallback service is registered');
  // The T-03A2 establishment service and unit repository are untouched by this slice.
  assert.doesNotMatch(stripComments(establishment), /with_focus|conversational-focus|Focus/u);
  assert.match(unitRepository, /'commit_finalized_exchange_conversation_units_v1'/u, 'the retired T-03A2 repository still names the retired coordinator; it is no longer registered');
  // No file outside the directory reaches the B1-only runtime. The FINAL chain
  // (live-focus) RUNS the frozen B1 evaluator and reuses this slice's exact
  // stale-context identity; ConversationModule registers the lazy focus binding
  // FACTORY for it. Both are pinned by the T-03D contract.
  const referencing = listFiles(join(rootPath, 'apps/api/src')).map(relative)
    .filter((file) => !file.startsWith(`${FOCUS_DIR}/`))
    // T-03B2a (thread-establishment, production-inert) consumes ONLY the pure
    // B1 TYPE authorities; it is pinned separately just below.
    .filter((file) => !file.startsWith('apps/api/src/thread-establishment/'))
    // T-03B3 (thread-lifecycle, production-inert) RUNS the frozen B1 chain
    // exactly as T-03B2b3's runtime does; it is pinned separately just below.
    .filter((file) => !file.startsWith('apps/api/src/thread-lifecycle/'))
    .filter((file) => !file.startsWith('apps/api/src/live-focus/'))
    .filter((file) => /ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|conversational-focus|with_focus_v1|integrated_batch_snapshot|cutover_ready/u.test(stripComments(read(file))));
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (WP2.1 / WP2.2, 2026-12-17; a declared re-anchor; was: ['apps/api/src/conversation/conversation.module.ts']):
  // the unified interpretation (apps/api/src/interpretation, and its consolidation/) consumes the frozen B1 TYPE authorities, the provider INTERFACE types and the PURE anchor mapper, read-only: its judges answer the frozen evaluator through the frozen provider seam, and every write still goes through the ONE final coordinator or its 0270 wrappers. Its specs alone run the frozen evaluator / canonicalizer in memory (test files; no production file does).
  // The files are named exactly, so a further referencer still fails here; what they may reach is asserted just below.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (WP3.1, 2026-12-20; a declared re-anchor; was: the Stage 2 list
  // alone): knowledge stewardship (apps/api/src/interpretation/stewardship) answers through the same frozen seams as the
  // consolidation it follows - its brain adapter reuses the pure anchor helper / excerpt bound and the type / interface
  // modules, its validator and repository the frozen TYPE authorities - and every write goes through 0281's act writer. The
  // files are named exactly and fall under every assertion below that the Stage 2 files do.
  // RE-ANCHORED by Stage 6A (2026-12-24; declared): the stewardship provider was retired with its separate pass (0304).
  const ISR01_STAGE3_REFERENCERS = ['apps/api/src/interpretation/stewardship/stewardship.repository.ts', 'apps/api/src/interpretation/stewardship/stewardship.types.ts'];
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 Steps 2 and 3 (the Product Owner's implementation authorization, 2026-12-23; declared): the reflection names the
  // frozen vocabulary of topic relations (conversational-focus.types); it calls no evaluator, runtime or writer of the directory.
  const ISR01_STAGE5_REFERENCERS = ['apps/api/src/reflection/reflection-topics.ts', 'apps/api/src/reflection/reflection.request.ts'];
  const ISR01_STAGE2_REFERENCERS = ['apps/api/src/interpretation/arabic-span-locator.spec.ts', 'apps/api/src/interpretation/arabic-span-locator.ts', 'apps/api/src/interpretation/brain-interpretation.provider.ts', 'apps/api/src/interpretation/consolidation/brain-consolidation.provider.ts', 'apps/api/src/interpretation/consolidation/consolidation-validator.ts', 'apps/api/src/interpretation/consolidation/consolidation.types.ts', 'apps/api/src/interpretation/interpretation-judges.spec.ts', 'apps/api/src/interpretation/interpretation-judges.ts', 'apps/api/src/interpretation/interpretation-request-builder.spec.ts', 'apps/api/src/interpretation/interpretation-request-builder.ts', 'apps/api/src/interpretation/interpretation-runtime.ts', 'apps/api/src/interpretation/interpretation-shadow.ts', 'apps/api/src/interpretation/interpretation-validator.spec.ts', 'apps/api/src/interpretation/interpretation-validator.ts', 'apps/api/src/interpretation/interpretation.types.ts', 'apps/api/src/interpretation/reading-scope.spec.ts' /* R3 WP4-B */, ...ISR01_STAGE3_REFERENCERS, ...ISR01_STAGE5_REFERENCERS];
  assert.deepEqual(referencing, ['apps/api/src/conversation/conversation.module.ts', ...ISR01_STAGE2_REFERENCERS].sort(), 'only ConversationModule (the lazy binding factory of the FINAL chain) references the directory');
  for (const file of ISR01_STAGE2_REFERENCERS.filter((file) => !file.endsWith('.spec.ts'))) {
    const imported = [...stripComments(read(file)).matchAll(/from\s+'(?:\.\.\/)+conversational-focus\/([^']+)'/gu)].map((match) => match[1]);
    assert.ok(imported.every((module) => ['conversational-focus.types', 'focus-anchor-mapper', 'focus-resolution-provider.types'].includes(module)), `${file} imports only the pure type / interface / mapper modules of the directory`);
    assert.doesNotMatch(stripComments(read(file)), /ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|with_focus_v1|integrated_batch_snapshot|cutover_ready/u, `${file} never names the frozen runtime, evaluator, validator, canonicalizer or writer`);
  }
  for (const file of ISR01_STAGE2_REFERENCERS) {
    assert.doesNotMatch(stripComments(read(file)), /ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|with_focus_v1|integrated_batch_snapshot|cutover_ready/u, `${file} (specs included) never names the writer or its RPCs`);
  }
  assert.doesNotMatch(stripComments(conversationModule), /ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|with_focus_v1/u, 'and it registers the FINAL chain, never the B1-only runtime');
  // The T-03B2a / T-03B2b1 / T-03B2b2 SEMANTIC files never reach the B1 runtime
  // orchestration, its repository, the 0066/0067 RPCs or the lazy binding.
  //
  // T-03B2b3's production-inert runtime (AC-B2B3-01) is the ONE consumer that
  // must RUN the frozen B1 chain and REUSE this slice's exact stale-context
  // identity rather than restate it. It may therefore import the B1 runtime
  // TYPES and the stale predicate, and the lazy focus binding - but never the
  // B1 ORCHESTRATION service or its repository class, and never a 0067 RPC:
  // it reads its own 0069 pair and writes only the existing 0068 coordinator.
  const B2B3_RUNTIME_FILES = new Set([
    'conversation-thread-runtime.types.ts', 'conversation-thread-runtime.repository.ts',
    'conversation-thread-runtime-mapper.ts', 'conversation-thread-establishment.service.ts',
    'thread-establishment-binding.ts', 'conversational-origin-mapper.ts',
    'conversation-thread-runtime.repository.spec.ts', 'conversation-thread-runtime-mapper.spec.ts',
    'conversation-thread-establishment.service.spec.ts', 'conversational-origin-mapper.spec.ts',
  ]);
  const B2B3_ALLOWED_FOCUS_IMPORTS = new Set([
    '../conversational-focus/conversational-focus.types',
    '../conversational-focus/durable-focus-payload.types',
    '../conversational-focus/conversational-focus-evaluator.service',
    '../conversational-focus/durable-focus-canonicalizer',
    '../conversational-focus/focus-resolution-binding',
    '../conversational-focus/focus-resolution-provider.config',
    '../conversational-focus/focus-resolution-provider.types',
    '../conversational-focus/conversation-focus-runtime.types',
    '../conversational-focus/conversation-focus-runtime.repository',
  ]);
  const threadFiles = listFiles(join(rootPath, 'apps/api/src/thread-establishment')).map(relative);
  assert.ok(threadFiles.length > 0, 'the T-03B2a directory exists');
  for (const file of threadFiles) {
    const source = read(file);
    const runtime = B2B3_RUNTIME_FILES.has(file.slice(file.lastIndexOf('/') + 1));
    for (const match of source.matchAll(/from\s+'([^']*conversational-focus[^']*)'/gu)) {
      if (runtime) assert.ok(B2B3_ALLOWED_FOCUS_IMPORTS.has(match[1]), `${file} may import only the listed B1 pieces; found ${match[1]}`);
      else {
        assert.ok(['../conversational-focus/conversational-focus.types', '../conversational-focus/durable-focus-payload.types'].includes(match[1]),
          `${file} may import only the B1 type authorities; found ${match[1]}`);
      }
    }
    assert.doesNotMatch(stripComments(source), /ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|with_focus_v1\b|get_conversation_integrated_batch_snapshot_v1|assert_conversation_focus_capture_cutover_ready_v1|conversation-focus-establishment/u,
      `${file} does not reach the T-03B1b2 orchestration service, its repository or its 0067 reads`);
    if (!runtime) {
      assert.doesNotMatch(stripComments(source), /focus-resolution-binding|conversation-focus-runtime|integrated_batch_snapshot|cutover_ready/u,
        `${file} does not reach the T-03B1b2 runtime`);
    }
  }
  // T-03B3's production-inert FINAL Thread-layer runtime (thread-lifecycle)
  // RUNS the frozen B1 chain exactly as T-03B2b3's does: the same listed B1
  // pieces, never this orchestration service, its repository or a 0067 read.
  const lifecycleFiles = listFiles(join(rootPath, 'apps/api/src/thread-lifecycle')).map(relative);
  assert.ok(lifecycleFiles.length > 0, 'the T-03B3 directory exists');
  for (const file of lifecycleFiles) {
    const source = read(file);
    for (const match of source.matchAll(/from\s+'([^']*conversational-focus[^']*)'/gu)) {
      assert.ok(B2B3_ALLOWED_FOCUS_IMPORTS.has(match[1]), `${file} may import only the listed B1 pieces; found ${match[1]}`);
    }
    assert.doesNotMatch(stripComments(source), /ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|with_focus_v1\b|get_conversation_integrated_batch_snapshot_v1|assert_conversation_focus_capture_cutover_ready_v1|conversation-focus-establishment/u,
      `${file} does not reach the T-03B1b2 orchestration service, its repository or its 0067 reads`);
  }
  // Database: nothing granted, nothing revoked, no semantic write.
  assert.doesNotMatch(executable, /GRANT /u);
  for (const fn of ['commit_conversation_units_with_focus_v1', 'commit_finalized_exchange_with_focus_v1', 'get_conversation_focus_runtime_context_v1', 'get_conversation_integrated_batch_snapshot_v1']) {
    assert.doesNotMatch(executable, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}`, 'u'));
  }
  assert.doesNotMatch(executable, /REVOKE [^;]*(?:commit_conversation_units_v1|commit_finalized_exchange_conversation_units_v1|get_conversation_unit_commit_batch_snapshot_v1)\(/u, 'no legacy writer revocation');
  assert.match(migration0065, /GRANT EXECUTE ON FUNCTION public\.commit_finalized_exchange_conversation_units_v1\([^)]*\) TO service_role/u, 'the T-03A2 service-role writer grant remains');
  assert.doesNotMatch(stripSql(migration.slice(0, migration.indexOf('-- 4. Terminal self-assertions'))), /INSERT INTO|UPDATE public|DELETE FROM|TRUNCATE/u, 'no semantic backfill, update or delete');
  assert.match(migration, /T-03B1b2 performs no cutover/u);
  assert.match(migration, /T-03D owns the final semantic-chain\s*\n?-- authority cutover|T-03D owns the final semantic-chain/u, 'live cutover explicitly deferred to the full same-SP semantic chain');
  assert.match(read(`${FOCUS_DIR}/conversation-focus-establishment.service.ts`), /T-03D performs the final cutover/u);
});

test('no Thread / LF / T-03C scope, no mobile change, no new dependency', () => {
  for (const forbidden of ['ThreadEstablished', 'threadId', 'Thread(', 'homeSp', 'lifecycle', 'LIVE_FOCUS', 'liveFocus', 'live_focus_transitions',
    'LIVE_FOCUS_TRANSITION', 'knowledgeFrontier', 'PRE_FIRST_SP', 'historical', 'focus_enabled', 'analysis_enabled', 'semantic_version',
    'timeline', 'Timeline', 'WORLD_ANCHOR', 'MapState', 'projection', 'expo-router', 'react-native', 'apps/mobile']) {
    assert.equal(runtimeCode.includes(forbidden), false, `the runtime must not contain ${forbidden}`);
  }
  assert.doesNotMatch(runtimeCode, /score|embedding|similarity|keyword|setInterval|Date\.now|new Date/iu);
  assert.doesNotMatch(mobileCi, /0067|runtime-integration-readiness/u);
  // RE-ANCHORED (QAN-INF-04-FIX-01): a `runs-on:` count froze Mobile CI at three jobs, and each
  // native job is now a build producer plus a separately re-runnable validation consumer, so a
  // flaked emulator no longer costs a rebuild. The durable claim is that the fast contract gate
  // and BOTH native validation jobs remain; an additive infrastructure job is not a weakening.
  assert.match(mobileCi, /^  verify-mobile-contracts:$/mu);
  assert.match(mobileCi, /^  verify-android:$/mu);
  assert.match(mobileCi, /^  verify-ios:$/mu);
  for (const file of listFiles(join(rootPath, 'apps/mobile/src')).map(relative)) {
    assert.doesNotMatch(read(file), /with_focus_v1|focus_runtime_context|integrated_batch_snapshot|cutover_ready|ConversationFocus/u, `${file} untouched`);
  }
  // FORWARD-SAFE (R2-02): an exhaustive census of the ROOT toolchain is a global ceiling that
  // any authorized future task trips. What is permanent is that the verifier database driver is
  // declared, alongside the forward-safe denylists this contract already carries.
  assert.ok('pg' in rootPackage.devDependencies, 'the verifier database driver is still declared');
  for (const name of ['uuid', 'zod', 'p-retry', 'async-retry', 'retry', 'bottleneck']) {
    assert.equal(name in (apiPackage.dependencies ?? {}) || name in (apiPackage.devDependencies ?? {}), false, `${name} must not be introduced`);
  }
});

test('the focus provider binding is lazy and never runs at construction, replay, invalid exchange or partial history', () => {
  // RE-ANCHORED by AI-COST-01: the factory gains an optional transport-client decorator (provider-call accounting,
  // identity by default); it is still lazy - the config is read only inside the returned closure.
  // RE-ANCHORED by S8A-03 (D1): the environment and the accounting decorator are both REQUIRED (no ambient default,
  // no unaccounted identity decorator); the factory is still lazy - the config is read only inside the returned closure.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the binding receives the provider-call ACCOUNTING and builds the adapter's client through the ONE
  // structured-brain factory (GPT-6 Luna primary, DeepSeek retained); it is still lazy.
  assert.match(binding, /export function brainFocusResolutionBinding\(\s*environment: NodeJS\.ProcessEnv,[\s\S]*?accounting: AiProviderCallAccounting,\s*\): FocusResolutionBindingFactory \{\s*return \(\) => \{\s*const config = loadFocusResolutionBrainConfig\(environment\);/u);
  assert.match(binding, /createStructuredBrain\('FOCUS_RESOLUTION', config, 'FOCUS_RESOLUTION', accounting\)/u, 'the one factory, the one accounting');
  assert.match(service, /this\.focus \?\?= this\.createFocusBinding\(\);/u);
  assert.match(service, /this\.segmentation \?\?= this\.createSegmentationBinding\(\);/u);
  // The factory is referenced exactly once, inside evaluateFocus, which runs
  // only after the snapshots (replay / partial gate) and the context read.
  assert.equal((service.match(/this\.createFocusBinding\(\)/gu) ?? []).length, 1);
  const constructorEnd = service.indexOf('async establish(');
  assert.doesNotMatch(service.slice(0, constructorEnd), /createFocusBinding\(\)|createSegmentationBinding\(\)|process\.env/u, 'construction reads no environment and builds no provider');
  assert.ok(service.indexOf('const replayed = this.canonicalDelivery(snapshots);') < service.indexOf('await this.repository.readRuntimeContext('),
    'the replay / partial gate precedes the context read');
  assert.ok(service.indexOf('await this.repository.readRuntimeContext(') < service.indexOf('this.segment(userId, userTurn'), 'the context is read before any provider');
  assert.doesNotMatch(runtimeCode, /OPENAI_API_KEY|DEEPSEEK_API_KEY|process\.env\./u, 'no ambient credential read in the runtime');
});

test('stale retry is bounded to one, segmentation is reused, and only the exact typed stale error enters the branch', () => {
  assert.match(runtimeTypes, /export const MAX_STALE_CONTEXT_RETRIES = 1;/u);
  assert.match(service, /let retriesLeft = MAX_STALE_CONTEXT_RETRIES;/u);
  assert.match(service, /if \(!\(error instanceof StaleConversationalFocusContextError\)\) throw error;/u);
  assert.match(service, /if \(retriesLeft === 0\) throw new ConversationFocusEstablishmentUnavailableError\('STALE_CONTEXT_RETRY_EXHAUSTED'/u);
  assert.match(service, /retriesLeft -= 1;/u);
  // The winner check precedes the stale branch, and segmentation happens once, before the loop.
  const loop = service.indexOf('for (;;) {');
  assert.ok(service.indexOf('const halves = await Promise.all([userHalf, assistantHalf]);') < loop, 'segmentation happens once, before the retry loop');
  assert.ok(service.indexOf('const winner = this.canonicalDelivery(', loop) < service.indexOf('if (!(error instanceof StaleConversationalFocusContextError)) throw error;', loop));
  assert.doesNotMatch(service.slice(loop), /this\.segment\(/u, 'no segmentation inside the retry loop');
  assert.match(service, /SEGMENTATION_FRONTIER_MOVED/u, 'a moved frontier refuses segmentation reuse');
  // FIX-T03B1B2-01: the repository maps ONLY 40001 whose message EQUALS the
  // token. Containment, regex, case folding or normalization would read a
  // negation, a longer token or a wrapped relay as the stale condition.
  // RE-ANCHORED by PROD-RETRY-01 (migration 0150): the code is PT409 (0150's answer, which PostgREST never re-runs) or
  // 40001 (a coordinator 0150 does not change, or a database before it) - exactly those two, by equality. The message
  // rule is unchanged.
  assert.match(repository, /return isStaleContextSqlstate\(databaseCode\)\s*&& databaseMessage === STALE_CONVERSATIONAL_FOCUS_CONTEXT_TOKEN;/u);
  assert.match(repository, /export const STALE_CONTEXT_SQLSTATE = 'PT409';/u);
  assert.match(repository, /export const STALE_CONTEXT_LEGACY_SQLSTATE = '40001';/u);
  assert.match(repository, /export const isStaleContextSqlstate = \(code: string \| undefined\): boolean => code === STALE_CONTEXT_SQLSTATE \|\| code === STALE_CONTEXT_LEGACY_SQLSTATE;/u);
  assert.match(repository, /export const STALE_CONVERSATIONAL_FOCUS_CONTEXT_TOKEN = 'STALE_CONVERSATIONAL_FOCUS_CONTEXT';/u);
  assert.doesNotMatch(repository, /databaseMessage\.(?:includes|startsWith|endsWith|match|indexOf|search|toLowerCase|toUpperCase|trim|normalize)\(/u,
    'the stale message is compared by equality alone, never by containment or normalization');
  assert.doesNotMatch(repository, /new RegExp|\/STALE_CONVERSATIONAL_FOCUS_CONTEXT\//u, 'no regex matching of the stale token');
  // The proof enumerates the near-miss messages that must NOT be stale.
  const repositorySpec = read(`${FOCUS_DIR}/conversation-focus-runtime.repository.spec.ts`);
  for (const nearMiss of ['NOT_STALE_CONVERSATIONAL_FOCUS_CONTEXT', 'STALE_CONVERSATIONAL_FOCUS_CONTEXT_BUT_DIFFERENT_CONDITION',
    'STALE_CONVERSATIONAL_FOCUS_CONTEXT_OTHER', 'wrapped: STALE_CONVERSATIONAL_FOCUS_CONTEXT', 'stale_conversational_focus_context',
    'could not serialize access due to concurrent update']) {
    assert.ok(repositorySpec.includes(nearMiss), `the stale proof covers: ${nearMiss}`);
  }
});

test('FIX-T03B1B2-02: claimed snapshot completeness is proven from the row, never trusted', () => {
  // An absent commitment batch carries no coordinates and no B1 half at all.
  assert.match(mapper, /if \(!row\.batch_exists && \(row\.committed_unit_count !== 0 \|\| row\.commit_event !== null\s*\n?\s*\|\| row\.focus_batch_exists \|\| row\.focus_semantic_count !== 0 \|\| row\.focus_attention_count !== 0 \|\| row\.focus_complete\)\) return reject\(\);/u);
  // Without a focus batch there is nothing to count and nothing to complete.
  assert.match(mapper, /if \(!row\.focus_batch_exists && \(row\.focus_semantic_count !== 0 \|\| row\.focus_attention_count !== 0 \|\| row\.focus_complete\)\) return reject\(\);/u);
  // The RPC counts only AGREEING rows, so a count above the committed count is malformed transport.
  assert.match(mapper, /if \(row\.focus_semantic_count > row\.committed_unit_count \|\| row\.focus_attention_count > row\.committed_unit_count\) return reject\(\);/u);
  // A claimed completeness must be provable from the counts in the same row.
  assert.match(mapper, /if \(row\.focus_complete && !\(row\.batch_exists && row\.focus_batch_exists\s*\n\s*&& row\.focus_semantic_count === row\.committed_unit_count\s*\n\s*&& row\.focus_attention_count === row\.committed_unit_count\)\) return reject\(\);/u);
  // An honest incomplete row stays representable: never repaired, never made absent.
  assert.doesNotMatch(mapper, /focus_complete: (?:true|false)\b|focus_complete = |focus_semantic_count = |focus_attention_count = /u,
    'the mapper never rewrites completeness or the counts');
  assert.match(mapper, /focus_complete: row\.focus_complete,/u, 'the transported flag is returned as given once it is proven');
  const mapperSpec = read(`${FOCUS_DIR}/conversation-focus-runtime-mapper.spec.ts`);
  for (const proof of ['accepts a complete non-zero snapshot and a complete ZERO-CU snapshot',
    'rejects every claimed completeness the counts in the same row do not support',
    'keeps an honest incomplete snapshot representable', 'no focus batch but a non-zero semantic count',
    'no focus batch but claimed complete', 'semantic count above the committed count', 'attention count above the committed count',
    'claimed complete with a semantic shortfall', 'claimed complete with an attention shortfall',
    'the review finding verbatim: two CUs, zero B1 rows, claimed complete']) {
    assert.ok(mapperSpec.includes(proof), `the snapshot-coherence proof covers: ${proof}`);
  }
  // And the service-level proof: an incoherent claimed-complete row cannot become replay.
  const serviceSpec = read(`${FOCUS_DIR}/conversation-focus-establishment.service.spec.ts`);
  assert.match(serviceSpec, /36\. an incoherent claimed-complete row is rejected at the boundary: no replay, no delivery, no provider/u);
  assert.match(serviceSpec, /new ConversationFocusRuntimeRepository\(\{ rpc \} as unknown as SupabaseServiceRoleApiService\)/u,
    'the replay proof runs through the REAL repository and mapper, not a fake boundary');
});

test('the typed database error transport is additive, bounded, opaque, and source-compatible', () => {
  assert.match(dataApi, /constructor\(readonly status: number, identity\?: DataApiUpstreamIdentity\) \{/u);
  assert.match(dataApi, /const upstreamFailureIdentity = new WeakMap<DataApiError, DataApiUpstreamIdentity>\(\);/u);
  assert.match(dataApi, /export function readDataApiUpstreamIdentity\(error: DataApiError\): DataApiUpstreamIdentity/u);
  assert.match(dataApi, /const MAX_UPSTREAM_IDENTITY_LENGTH = 512;/u);
  assert.match(dataApi, /catch \{\s*return \{\};\s*\}/u, 'a malformed body never replaces the transport failure');
  assert.doesNotMatch(dataApi, /this\.databaseCode|this\.databaseMessage|defineProperty|console\./u, 'the identity is opaque and never logged');
  assert.doesNotMatch(dataApi.slice(dataApi.indexOf('export class DataApiError')), /readonly databaseCode|readonly databaseMessage/u, 'no enumerable identity field on the error');
  assert.match(dataApi, /throw new DataApiError\(response\.status, await parseDataApiUpstreamIdentity\(response\)\)/u);
  assert.match(serviceRoleApi, /throw new DataApiError\(response\.status, await parseDataApiUpstreamIdentity\(response\)\)/u);
  // The only production reader of the identity is the focus runtime repository.
  const readers = listFiles(join(rootPath, 'apps/api/src')).map(relative)
    .filter((file) => !file.endsWith('.spec.ts') && stripComments(read(file)).includes('readDataApiUpstreamIdentity('))
    .filter((file) => !file.endsWith('supabase-data-api.service.ts'));
  // (T-03B3's runtime repository reads the SAME opaque identity for its own
  // second exact stale token, STALE_THREAD_IDENTITY_CONTEXT, under the same rule.
  // T-03C's projection repository reads it to classify the database's typed
  // fail-closed refusals - HISTORICAL_COVERAGE_UNAVAILABLE, LIVE_HEAD_NOT_ESTABLISHED,
  // HISTORICAL_BASELINE_MISSING, SESSION_POSITION_NOT_ADDRESSABLE, FORBIDDEN - into
  // typed unavailability, under the same rule: the raw detail never leaves the server.
  // W3-02's account service reads it to recognise exactly one typed refusal,
  // PUBLIC_ID_COMMAND_CONFLICT, and answer a bounded 409, under the same rule.
  // RE-ANCHORED by PROD-SEC-02 (migration 0131): the conversation service reads it to recognise exactly one typed
  // refusal, PT429 TURN_ADMISSION_LIMITED, and answer the bounded 429, under the same rule.
  // RE-ANCHORED by S4-01 (migration 0138): the Shared World service reads it to recognise exactly two typed refusals of
  // the frozen 0081 rotation — 23505 SHARED_INVITE_CREDENTIAL_REF_UNAVAILABLE (draw another Shared ID) and 40001 (another
  // request rotated first: read the current value) — under the same rule. (PROD-RETRY-01: that stale-state refusal is
  // PT409 from migration 0150 on; the service accepts both codes with the exact message.)
  // RE-ANCHORED by S6-02 (migration 0155): the Introduction END service reads it to recognise exactly one typed
  // refusal, 22023 (the database refuses the request as malformed), as the client's INVALID_REQUEST; every other
  // refusal is unavailable, under the same rule.
  // RE-ANCHORED by S6-04 (migration 0158): the private proposal service reads it for exactly the same one typed
  // refusal, 22023, as the client's INVALID_REQUEST; every other refusal is unavailable, under the same rule.
  // RE-ANCHORED by S6-05 CP3 (migration 0160): the Introduction World service reads it for exactly the same one typed
  // refusal, 22023, as the client's INVALID_REQUEST; every other refusal is unavailable, under the same rule.
  // RE-ANCHORED by S6-06 CP1 (migrations 0162, 0163): the Introduction sharing service and the Introduction continuation
  // service each read it for exactly the same one typed refusal, 22023, as the client's INVALID_REQUEST; every other
  // refusal is unavailable, under the same rule.
  // RE-ANCHORED by S6-07 CP1 (migration 0165): the governed enrollment service reads it for exactly the same one typed
  // refusal, 22023, as the client's INVALID_REQUEST; every other refusal is unavailable, under the same rule.
  // RE-ANCHORED by S6-07 CP3: the same service reads it ONCE more, for the one-consent withdrawal through the retained frozen
  // 0109 commands: their own typed refusals - PT409 (a stale identity, from 0150) as CHANGED, 23505 as COMMAND_CONFLICT, and
  // 55000 / P0002 (nothing left to withdraw) as NOT_ACTIVE; anything else is unavailable, under the same rule.
  // RE-ANCHORED by S7-01 (migration 0169): the Personal Replay service reads it for exactly the same one typed refusal,
  // 22023, as the client's INVALID_REQUEST; every other refusal is unavailable, under the same rule.
  // RE-ANCHORED by S8B-05 CP1 (migration 0189): the live voice note repository reads it for exactly one typed refusal -
  // P0001 with the message REALTIME_CAPACITY_FULL, the realtime seat refusal 0189 adds to the frozen 0185 open command - as
  // the note's CAPACITY_FULL outcome; P0001 alone is too broad, so the message is compared too, and never surfaced. Every
  // other refusal is rethrown, under the same rule.
  // RE-ANCHORED by S8B-05 CP3 (migration 0191): the FINAL semantic runtime repository reads it ONCE, for the half
  // coordinator's own typed refusals only - 55000 with CALL_HALF_OUT_OF_ORDER / CALL_HALF_PREDECESSOR_ABANDONED /
  // SEMANTIC_ITEM_ABANDONED (the analysis order: retryable), 55000 FULL_SEMANTIC_BATCH_INTEGRITY and 22023 CALL_HALF_NOT_QUEUED /
  // CALL_HALF_RELATION (integrity), each code compared with its exact message, never surfaced; everything else goes to the
  // two exact stale tokens' own readers unchanged, under the same rule.
  // RE-ANCHORED by S8B-07 CP2-B REPLAY-DIST-01 (migration 0208, M-3; record §23.23): the conversation repository reads it
  // ONCE, for exactly one typed refusal - 55P03, the Thread rename giving way to a semantic commit under its own
  // lock_timeout (an attempt that gave way wrote nothing) - retried at most three times; every other refusal, and the
  // last attempt's, is rethrown unchanged and never surfaced, under the same rule.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (WP1.0, migration 0236, 2026-12-15; a declared re-anchor): the live call's
  // attention repository reads it ONCE, for exactly one typed refusal - PT409 (0268; 55000 before) with the message COGNITION_KNOWLEDGE_DISCARDED,
  // the 0236 write fence's terminal refusal, compared exactly through isCognitionDiscardIdentity - as the evaluation's FENCED
  // outcome (nothing was written); every other refusal is rethrown unchanged and never surfaced, under the same rule.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 (QAN-BL-INTEL-52 (i), 2026-12-27; declared): the reflection worker reads it ONCE, for
  // exactly one typed refusal - 22023 with the message CAPTURE_SOURCE_UNAVAILABLE (0290), a cited source that is not stored - and saves
  // once more without the new links; every other refusal is rethrown unchanged and never surfaced, under the same rule.
  // The list stays exact: any further production reader fails here.)
  assert.deepEqual(readers, ['apps/api/src/account/account.service.ts', 'apps/api/src/conversation/conversation.repository.ts', 'apps/api/src/conversation/conversation.service.ts', `${FOCUS_DIR}/conversation-focus-runtime.repository.ts`, 'apps/api/src/historical-projection/historical-projection.repository.ts', 'apps/api/src/introductions-continuation/introduction-continuation.service.ts', 'apps/api/src/introductions-disclosure/introduction-disclosure.service.ts', 'apps/api/src/introductions-enrollment/introductions-enrollment.service.ts', 'apps/api/src/introductions-lifecycle/introduction-end.service.ts', 'apps/api/src/introductions-proposals/introduction-proposals.service.ts', 'apps/api/src/introductions-world/introduction-world.service.ts', 'apps/api/src/live-attention/call-attention.repository.ts', 'apps/api/src/live-focus/conversation-semantic-runtime.repository.ts', 'apps/api/src/reflection/reflection.worker.ts', 'apps/api/src/replay/replay.service.ts', 'apps/api/src/shared-world/shared-world.service.ts', 'apps/api/src/thread-lifecycle/conversation-thread-lifecycle-runtime.repository.ts', 'apps/api/src/voice/live-note/live-voice-note.repository.ts']);
  const reflectionWorker = stripComments(read('apps/api/src/reflection/reflection.worker.ts'));
  assert.equal((reflectionWorker.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the reflection worker reads the identity once');
  assert.match(reflectionWorker, /return databaseCode === '22023' && databaseMessage === 'CAPTURE_SOURCE_UNAVAILABLE';/u, 'exactly the one refusal');
  const conversationRepository = stripComments(read('apps/api/src/conversation/conversation.repository.ts'));
  assert.equal((conversationRepository.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the conversation repository reads the identity once');
  assert.match(conversationRepository, /const THREAD_ALIAS_GAVE_WAY = '55P03';/u, 'exactly the one code');
  assert.match(conversationRepository, /readDataApiUpstreamIdentity\(error\)\.databaseCode === THREAD_ALIAS_GAVE_WAY/u, 'compared exactly');
  assert.match(conversationRepository, /if \(!gaveWay \|\| attempt >= THREAD_ALIAS_ATTEMPTS\) throw error;/u, 'anything else, and the last attempt, rethrown');
  assert.match(conversationRepository, /const THREAD_ALIAS_ATTEMPTS = 3;/u, 'bounded: three attempts');
  assert.doesNotMatch(conversationRepository, /\.includes\(|startsWith\(|new RegExp|databaseMessage/u, 'exact code, never a substring or the message');
  const semantic = stripComments(read('apps/api/src/live-focus/conversation-semantic-runtime.repository.ts'));
  assert.equal((semantic.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the semantic runtime repository reads the identity once');
  assert.doesNotMatch(semantic, /\.includes\(|startsWith\(|new RegExp/u, 'exact codes and messages, never a substring');
  const callAttention = stripComments(read('apps/api/src/live-attention/call-attention.repository.ts'));
  assert.equal((callAttention.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the call attention repository reads the identity once');
  assert.match(callAttention, /const identity = error instanceof DataApiError \? readDataApiUpstreamIdentity\(error\) : null;\n\s+if \(identity && isCognitionDiscardIdentity\(identity\.databaseCode, identity\.databaseMessage\)\) \{\n\s+return \{ outcome: 'FENCED', accountedToClockMs: null, firstEventSeq: null, lastEventSeq: null \};\n\s+\}\n\s+throw error;/u,
    'it recognises exactly the one typed fence refusal and rethrows everything else');
  assert.match(read('apps/api/src/cognition/cognition-discard.ts'), /return code === 'PT409' && message === COGNITION_KNOWLEDGE_DISCARDED;/u, 'the fence refusal is compared exactly, code and message');
  assert.equal((callAttention.match(/databaseMessage/gu) ?? []).length, 1, 'the message is compared once and never used otherwise');
  assert.doesNotMatch(callAttention, /console\.|Logger|\$\{/u, 'the raw identity is never logged or interpolated');
  const liveNote = stripComments(read('apps/api/src/voice/live-note/live-voice-note.repository.ts'));
  assert.equal((liveNote.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the live voice note repository reads the identity once');
  assert.match(liveNote, /const \{ databaseCode, databaseMessage \} = readDataApiUpstreamIdentity\(error\);\n\s+if \(databaseCode === 'P0001' && databaseMessage === 'REALTIME_CAPACITY_FULL'\) return 'CAPACITY_FULL';\n\s+\}\n\s+throw error;/u,
    'it recognises exactly the one typed seat refusal and rethrows everything else');
  assert.equal((liveNote.match(/databaseMessage/gu) ?? []).length, 2, 'the message is compared once and never used otherwise');
  assert.doesNotMatch(liveNote, /console\.|Logger|\$\{/u, 'the raw identity is never logged or interpolated');
  for (const file of ['apps/api/src/introductions-disclosure/introduction-disclosure.service.ts', 'apps/api/src/introductions-continuation/introduction-continuation.service.ts',
    'apps/api/src/introductions-enrollment/introductions-enrollment.service.ts', 'apps/api/src/replay/replay.service.ts']) {
    const source = stripComments(read(file));
    const enrollment = file.endsWith('introductions-enrollment.service.ts');
    assert.equal((source.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, enrollment ? 2 : 1, `${file} reads the identity ${enrollment ? 'twice' : 'once'}`);
    if (enrollment) {
      assert.match(source, /const code = readDataApiUpstreamIdentity\(error\)\.databaseCode;\n\s+if \(error\.status === 409 && code !== '23505'\) return 'CHANGED';\n\s+if \(code === '23505'\) return 'COMMAND_CONFLICT';\n\s+if \(code === '55000' \|\| code === 'P0002'\) return 'NOT_ACTIVE';\n\s+throw error;/u,
        'the withdrawal recognises exactly the frozen commands\' own typed refusals');
    }
    assert.match(source, /error\.status === 400 && readDataApiUpstreamIdentity\(error\)\.databaseCode === '22023'\) return invalid\(\);/u,
      'it recognises exactly the one typed malformed-request refusal');
    assert.doesNotMatch(source, /console\.|Logger|\$\{|databaseMessage|identity\.database(Code|Message)\s*[,)}]/u,
      'the raw identity is never logged, interpolated or returned');
  }
  const introductionWorld = stripComments(read('apps/api/src/introductions-world/introduction-world.service.ts'));
  assert.equal((introductionWorld.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the Introduction World service reads the identity once');
  assert.match(introductionWorld, /error\.status === 400 && readDataApiUpstreamIdentity\(error\)\.databaseCode === '22023'\) return invalid\(\);/u,
    'it recognises exactly the one typed malformed-request refusal');
  assert.doesNotMatch(introductionWorld, /console\.|Logger|\$\{|databaseMessage|identity\.database(Code|Message)\s*[,)}]/u,
    'the raw identity is never logged, interpolated or returned');
  const proposals = stripComments(read('apps/api/src/introductions-proposals/introduction-proposals.service.ts'));
  assert.equal((proposals.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the proposal service reads the identity once');
  assert.match(proposals, /error\.status === 400 && readDataApiUpstreamIdentity\(error\)\.databaseCode === '22023'\) return invalid\(\);/u,
    'it recognises exactly the one typed malformed-request refusal');
  assert.doesNotMatch(proposals, /console\.|Logger|\$\{|databaseMessage|identity\.database(Code|Message)\s*[,)}]/u,
    'the raw identity is never logged, interpolated or returned');
  const introductionEnd = stripComments(read('apps/api/src/introductions-lifecycle/introduction-end.service.ts'));
  assert.equal((introductionEnd.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the Introduction END service reads the identity once');
  assert.match(introductionEnd, /error\.status === 400 && readDataApiUpstreamIdentity\(error\)\.databaseCode === '22023'\) return invalid\(\);/u,
    'it recognises exactly the one typed malformed-request refusal');
  assert.doesNotMatch(introductionEnd, /console\.|Logger|\$\{|databaseMessage|identity\.database(Code|Message)\s*[,)}]/u,
    'the raw identity is never logged, interpolated or returned');
  const account = stripComments(read('apps/api/src/account/account.service.ts'));
  assert.equal((account.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the account service reads the identity once');
  assert.match(account, /identity\.databaseCode === '23505' && identity\.databaseMessage === 'PUBLIC_ID_COMMAND_CONFLICT'/u,
    'it recognises exactly the one typed command conflict');
  assert.doesNotMatch(account, /console\.|Logger|\$\{identity|identity\.database(Code|Message)\s*[,)}]/u,
    'the raw identity is never logged, interpolated or returned');
  const conversation = stripComments(read('apps/api/src/conversation/conversation.service.ts'));
  assert.equal((conversation.match(/readDataApiUpstreamIdentity\(/gu) ?? []).length, 1, 'the conversation service reads the identity once');
  assert.match(conversation, /identity\.databaseCode === 'PT429' && identity\.databaseMessage === TURN_ADMISSION_LIMITED/u,
    'it recognises exactly the one typed admission refusal');
  assert.doesNotMatch(conversation, /console\.|Logger|\$\{identity|identity\.database(Code|Message)\s*[,)}]/u,
    'the raw identity is never logged, interpolated or returned');
});

test('whole-exchange focus evaluation is sequential, no-hindsight and canonicalized once; no focus result reaches the wire', () => {
  assert.match(service, /const sequence = orderFinalizedExchange\(userCus, assistantCus\);\s*results = \(await evaluator\.evaluateSequence\(sessionId, sequence, context\.priorContext\)\)\.results;/u);
  assert.doesNotMatch(service, /Promise\.all\(\[[^\]]*evaluat/u, 'focus evaluation is never concurrent');
  assert.equal((service.match(/canonicalizePreparedFocusSequence\(/gu) ?? []).length, 1, 'one whole-exchange canonicalization');
  assert.match(service, /userFocusUnits: canonical\.units\.slice\(0, userCus\.length\),\s*assistantFocusUnits: canonical\.units\.slice\(userCus\.length\),/u);
  assert.match(service, /sliceByCodePoints\(turn\.content, \{ start: unit\.spanStart, end: unit\.spanEnd \}\)/u, 'exact code-point wording');
  assert.match(service, /automaticCommitBatchId\(userTurn\.id\)/u);
  assert.match(service, /newUnitId: \(unit\) => automaticCommitUnitId\(batchId, unit\)/u, 'the exact T-03A2 identity derivation, no parallel scheme');
  assert.match(service, /expectedCurrentSp: context\.token\.currentSp,\s*expectedSameSpEventSequence: context\.token\.sameSpEventSequence,/u);
  // The delivery carries only LH and the frozen committed events.
  assert.match(service, /\.map\(toCommittedWireEvent\)/u);
  assert.doesNotMatch(service.slice(service.indexOf('private delivery(')), /references|claimAttributions|attention|emerging_focus/u);
  // The strict mapper rejects rather than cleans.
  for (const rule of ['CONTEXT_GROUNDING_NOT_CLOSED', 'INVALID_RUNTIME_CONTEXT', 'entry.session_position <= lastSp', 'priorCuIds.has(g.cu_id)', "row.base_current_sp === null", 'if (sameSpEventSequence !== 0) return invalid();']) {
    assert.ok(mapper.includes(rule), `the mapper enforces: ${rule}`);
  }
  assert.doesNotMatch(mapper, /\.filter\(|delete /u, 'invalid context is rejected, never filtered');
});

test('the gates are registered at the root and in API CI', () => {
  assert.equal(rootPackage.scripts['test:conversation-focus-runtime-integration-readiness-contract'], 'node --test tests/conversation-focus-runtime-integration-readiness-contract.test.mjs');
  assert.equal(rootPackage.scripts['verify:conversation-focus-runtime-integration-readiness:integration'], 'node --env-file-if-exists=.env database/verify-migration-0067.mjs');
  assert.match(apiCi, /run: npm run test:conversation-focus-runtime-integration-readiness-contract/u);
  assert.match(apiCi, /run: npm run verify:conversation-focus-runtime-integration-readiness:integration/u);
  assert.ok(apiCi.indexOf('test:conversation-focus-runtime-integration-readiness-contract') < apiCi.indexOf('Apply all migrations to fresh PostgreSQL'));
  assert.ok(apiCi.indexOf('verify:conversation-focus-runtime-integration-readiness:integration') > apiCi.indexOf('verify:durable-reference-emerging-focus-sp-substrate:integration'));
});
