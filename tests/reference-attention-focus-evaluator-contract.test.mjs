// T-03B1a - Reference / Attention Resolution Evaluator + Prepared Focus
// Semantics: the static anti-scope contract.
//
// Secret-free and CI-runnable. Semantic behaviour is proven by the Jest suites
// under apps/api/src/conversational-focus (fake provider, no live call). This
// contract guards the SHAPE of the slice: what exists, that nothing reaches it,
// that it reaches nothing durable, the frozen vocabularies it consumes, the
// strictness of the provider schema, the one-CU no-hindsight input boundary,
// and the absence of every shortcut the frozen grammar forbids.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);
const read = async (path) => (await readFile(new URL(path, root), 'utf8')).replace(/\r\n/gu, '\n');
const readJson = async (path) => JSON.parse(await read(path));

/** Executable code only: prose may name a forbidden construct in order to forbid it. */
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/\/\/.*$/gmu, '');

const FOCUS_DIR = 'apps/api/src/conversational-focus';
/** The T-03B2a Thread-establishment slice: a separate directory so B1 stays frozen (pinned by its own contract). */
const THREAD_DIR = 'apps/api/src/thread-establishment';
/** The T-03B1a evaluator slice. */
const EVALUATOR_FILES = [
  'conversational-focus-evaluator.service.ts',
  'conversational-focus.types.ts',
  'fake-focus-resolution.provider.ts',
  'focus-anchor-mapper.ts',
  'focus-resolution-provider.config.ts',
  'focus-resolution-provider.types.ts',
  'focus-resolution-validator.ts',
  'index.ts',
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the provider-neutral brain adapter (was deepseek-focus-resolution.provider.ts).
  'brain-focus-resolution.provider.ts',
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-1): the provider-neutral answer reader that superseded the adapter's exact-key parser.
  'focus-resolution-proposal-reader.ts',
];
/** The T-03B1b1 pure canonicalization boundary: prepared results -> the durable payload. */
const CANONICALIZER_FILES = ['durable-focus-canonicalizer.ts', 'durable-focus-payload.types.ts'];
/**
 * The T-03B1b2 production-inert runtime orchestration (AC-B1B2-01): the only
 * files in this directory that may reach the T-03A2 runtime pieces and the
 * service-role RPC channel. They are pinned separately by the T-03B1b2
 * contract; here they are exempted ONLY from the evaluator-specific scans.
 */
const RUNTIME_FILES = [
  'conversation-focus-establishment.service.ts',
  'conversation-focus-runtime-mapper.ts',
  'conversation-focus-runtime.repository.ts',
  'conversation-focus-runtime.types.ts',
  'focus-resolution-binding.ts',
];
const PRODUCTION_FILES = [...EVALUATOR_FILES, ...CANONICALIZER_FILES, ...RUNTIME_FILES];
const SPEC_FILES = [
  'conversation-focus-establishment.service.spec.ts',
  'conversation-focus-runtime-mapper.spec.ts',
  'conversation-focus-runtime.repository.spec.ts',
  'conversational-focus-evaluator.service.spec.ts',
  'durable-focus-canonicalizer.spec.ts',
  'focus-anchor-mapper.spec.ts',
  'focus-resolution-binding.spec.ts',
  'focus-resolution-validator.spec.ts',
  'brain-focus-resolution.provider.spec.ts',
  'focus-resolution-proposal-reader.spec.ts',
];

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}
const relative = (file, base = rootPath) => file.slice(base.length).replace(/^[\\/]/u, '').replace(/\\/gu, '/');

const sources = Object.fromEntries(await Promise.all(PRODUCTION_FILES.map(async (name) => [name, await read(`${FOCUS_DIR}/${name}`)])));
const code = Object.fromEntries(Object.entries(sources).map(([name, text]) => [name, stripComments(text)]));
const allCode = Object.values(code).join('\n');
/** The T-03B1a evaluator alone, which still allocates no durable identity of any kind. */
const evaluatorCode = EVALUATOR_FILES.map((name) => code[name]).join('\n');
/** The evaluator plus the canonicalizer: pure semantics, no transport, no allocation result. */
const semanticCode = [...EVALUATOR_FILES, ...CANONICALIZER_FILES].map((name) => code[name]).join('\n');
const runtimeCode = RUNTIME_FILES.map((name) => code[name]).join('\n');
const evaluator = code['conversational-focus-evaluator.service.ts'];
const validator = code['focus-resolution-validator.ts'];
const mapper = code['focus-anchor-mapper.ts'];
const types = code['conversational-focus.types.ts'];
const providerTypes = code['focus-resolution-provider.types.ts'];
const adapter = code['brain-focus-resolution.provider.ts'];

const rootPackage = await readJson('package.json');
const apiPackage = await readJson('apps/api/package.json');
const apiCi = await read('.github/workflows/api-ci.yml');
const mobileCi = await read('.github/workflows/mobile-ci.yml');
const conversationModule = await read('apps/api/src/conversation/conversation.module.ts');
const conversationService = await read('apps/api/src/conversation/conversation.service.ts');
const appModule = await read('apps/api/src/app.module.ts');
const establishment = await read('apps/api/src/conversation-unit/conversation-temporal-establishment.service.ts');

/** Extracts a frozen `Object.freeze([...] as const)` string vocabulary from the types module. */
function vocabulary(name) {
  const match = types.match(new RegExp(`export const ${name} = Object\\.freeze\\(\\[([\\s\\S]*?)\\] as const\\);`, 'u'));
  assert.ok(match, `${name} is a frozen as-const vocabulary`);
  return [...match[1].matchAll(/'([A-Z_]+)'/gu)].map((m) => m[1]);
}

test('the T-03B1a boundary exists, exactly, and is framework-agnostic', () => {
  assert.equal(existsSync(new URL(`${FOCUS_DIR}/`, root)), true);
  const files = listFiles(join(rootPath, FOCUS_DIR)).map((file) => relative(file, join(rootPath, FOCUS_DIR))).sort();
  assert.deepEqual(files, [...PRODUCTION_FILES, ...SPEC_FILES].sort(), 'the directory holds exactly the T-03B1a production files and their suites');
  assert.ok(!files.some((name) => /\.module\.|controller|migration|\.sql$/u.test(name)), 'no module, controller or migration file exists here');
  // The one repository here is the T-03B1b2 RPC seam over the service-role
  // channel: a plain class, not a Nest provider, registered nowhere.
  assert.deepEqual(files.filter((name) => /repository/u.test(name)), ['conversation-focus-runtime.repository.spec.ts', 'conversation-focus-runtime.repository.ts']);
  for (const [name, text] of Object.entries(code)) {
    assert.doesNotMatch(text, /@Injectable\(|@Module\(|@Controller\(|@Inject\(|@Global\(|@Get\(|@Post\(|@UseGuards\(/u, `${name} carries no Nest decorator`);
    assert.doesNotMatch(text, /from '@nestjs\//u, `${name} imports nothing from Nest`);
  }
});

test('nothing outside the directory imports it: no ConversationModule, ConversationService, T-03A2 path, app bootstrap', () => {
  const referencing = listFiles(join(rootPath, 'apps/api/src'))
    .map((file) => relative(file))
    .filter((file) => !file.startsWith(`${FOCUS_DIR}/`))
    // T-03B2a (thread-establishment, production-inert) consumes ONLY the frozen
    // B1 TYPE authorities of this directory; it is pinned separately just below.
    .filter((file) => !file.startsWith(`${THREAD_DIR}/`))
    // T-03B3 (thread-lifecycle, production-inert) RUNS the frozen B1 chain
    // exactly as T-03B2b3's runtime does; it is pinned separately just below.
    .filter((file) => !file.startsWith('apps/api/src/thread-lifecycle/'))
    // T-03D (live-focus) is the FINAL, LIVE chain: it RUNS this frozen evaluator
    // through the same seams T-03B3's runtime uses, and ConversationModule
    // registers the lazy focus binding FACTORY for it (never a provider, never
    // the evaluator itself). Both are pinned by the T-03D contract.
    .filter((file) => !file.startsWith('apps/api/src/live-focus/'))
    .filter((file) => /conversational-focus|ConversationalFocusEvaluatorService|FocusResolutionProvider|BrainFocusResolutionProvider|DeepSeekFocusResolutionProvider|validateFocusResolutionProposal/u.test(stripComments(readFileSyncUtf8(file))));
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
  assert.deepEqual(referencing, ['apps/api/src/conversation/conversation.module.ts', ...ISR01_STAGE2_REFERENCERS].sort(), 'only the FINAL-chain wiring in ConversationModule references the directory');
  for (const file of ISR01_STAGE2_REFERENCERS.filter((file) => !file.endsWith('.spec.ts'))) {
    const imported = [...stripComments(readFileSyncUtf8(file)).matchAll(/from\s+'(?:\.\.\/)+conversational-focus\/([^']+)'/gu)].map((match) => match[1]);
    assert.ok(imported.every((module) => ['conversational-focus.types', 'focus-anchor-mapper', 'focus-resolution-provider.types'].includes(module)), `${file} imports only the pure type / interface / mapper modules of the directory`);
    assert.doesNotMatch(stripComments(readFileSyncUtf8(file)), /ConversationalFocusEvaluatorService|BrainFocusResolutionProvider|DeepSeekFocusResolutionProvider|validateFocusResolutionProposal/u, `${file} never names the frozen runtime, evaluator, validator, canonicalizer or writer`);
  }
  assert.doesNotMatch(stripComments(readFileSyncUtf8('apps/api/src/conversation/conversation.module.ts')), /ConversationalFocusEvaluatorService|BrainFocusResolutionProvider|DeepSeekFocusResolutionProvider|validateFocusResolutionProposal|mapFocusAnchor/u,
    'ConversationModule registers a binding factory, never the evaluator, a provider adapter or the validator');
  // The T-03B2a / T-03B2b1 / T-03B2b2 SEMANTIC files may import only the two
  // pure type modules of this directory - never the evaluator service, a
  // provider, the validator, the anchor mapper, the canonicalizer or the
  // T-03B1b2 runtime.
  //
  // T-03B2b3's production-inert runtime orchestration is the ONE consumer that
  // must RUN the frozen B1 chain (evaluate -> canonicalize) before its own B2
  // chain, so it may additionally import the listed B1 runtime pieces. It may
  // still never reach the B1 ORCHESTRATION service or its repository: the two
  // slices stay separate runtimes, and only T-03D wires either one.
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
  const threadFiles = listFiles(join(rootPath, THREAD_DIR)).map((file) => relative(file));
  assert.ok(threadFiles.length > 0, 'the T-03B2a directory exists');
  for (const file of threadFiles) {
    const source = readFileSyncUtf8(file);
    const runtime = B2B3_RUNTIME_FILES.has(file.slice(file.lastIndexOf('/') + 1));
    for (const match of source.matchAll(/from\s+'([^']*conversational-focus[^']*)'/gu)) {
      if (runtime) assert.ok(B2B3_ALLOWED_FOCUS_IMPORTS.has(match[1]), `${file} may import only the listed B1 pieces; found ${match[1]}`);
      else {
        assert.ok(['../conversational-focus/conversational-focus.types', '../conversational-focus/durable-focus-payload.types'].includes(match[1]),
          `${file} may import only the B1 type authorities; found ${match[1]}`);
      }
    }
    assert.doesNotMatch(stripComments(source), /ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|BrainFocusResolutionProvider|DeepSeekFocusResolutionProvider|validateFocusResolutionProposal|mapFocusAnchor/u,
      `${file} does not reach the B1 orchestration service, its repository, the provider adapter, the validator or the anchor mapper`);
    if (!runtime) {
      assert.doesNotMatch(stripComments(source), /ConversationalFocusEvaluatorService|FocusResolutionProvider|canonicalizePreparedFocusSequence|brainFocusResolutionBinding|deepSeekFocusResolutionBinding/u,
        `${file} does not reach the B1 evaluator, providers or canonicalizer`);
    } else if (!file.endsWith('.spec.ts')) {
      assert.doesNotMatch(stripComments(source), /brainFocusResolutionBinding|deepSeekFocusResolutionBinding/u, `${file} constructs no production B1 binding of its own`);
    }
  }
  // T-03B3's production-inert FINAL Thread-layer runtime (thread-lifecycle)
  // RUNS the frozen B1 chain exactly as T-03B2b3's runtime does, so every file
  // of it may import the same listed B1 pieces - and nothing else here.
  const lifecycleFiles = listFiles(join(rootPath, 'apps/api/src/thread-lifecycle')).map((file) => relative(file));
  assert.ok(lifecycleFiles.length > 0, 'the T-03B3 directory exists');
  for (const file of lifecycleFiles) {
    const source = readFileSyncUtf8(file);
    for (const match of source.matchAll(/from\s+'([^']*conversational-focus[^']*)'/gu)) {
      assert.ok(B2B3_ALLOWED_FOCUS_IMPORTS.has(match[1]), `${file} may import only the listed B1 pieces; found ${match[1]}`);
    }
    assert.doesNotMatch(stripComments(source), /ConversationFocusEstablishmentService|ConversationFocusRuntimeRepository|BrainFocusResolutionProvider|DeepSeekFocusResolutionProvider|validateFocusResolutionProposal|mapFocusAnchor/u,
      `${file} does not reach the B1 orchestration service, its repository, the provider adapter, the validator or the anchor mapper`);
    if (!file.endsWith('.spec.ts')) assert.doesNotMatch(stripComments(source), /brainFocusResolutionBinding|deepSeekFocusResolutionBinding/u, `${file} constructs no production B1 binding of its own`);
  }
  // T-03D wires the FINAL chain in ConversationModule / ConversationService;
  // neither reaches the evaluator, a provider adapter or the validator directly.
  for (const [name, text] of [['ConversationModule', conversationModule], ['ConversationService', conversationService]]) {
    assert.doesNotMatch(stripComments(text), /ConversationalFocusEvaluatorService|BrainFocusResolutionProvider|DeepSeekFocusResolutionProvider|validateFocusResolutionProposal|mapFocusAnchor|conversational-focus-evaluator/u, `${name} never reaches the T-03B1a evaluator directly`);
  }
  for (const [name, text] of [['AppModule', appModule], ['the T-03A2 establishment service', establishment]]) {
    assert.doesNotMatch(stripComments(text), /conversational-focus|Focus|focus/u, `${name} is untouched by T-03B1a`);
  }
  // No scripts entry point either.
  const scripts = listFiles(join(rootPath, 'apps/api/scripts')).map((file) => relative(file));
  for (const file of scripts) {
    assert.doesNotMatch(readFileSyncUtf8(file), /conversational-focus/u, `${file} does not invoke the evaluator`);
  }
});

/** The migration that OWNS the durable T-03B1 core, and the exact objects it owns. */
const T03B1_OWNER_MIGRATION = '0066_durable_reference_emerging_focus_sp_substrate_v1.sql';
const T03B1_OWNED_SUBSTRATE = [
  'conversation_focus_commit_batches',
  'conversation_reference_handles',
  'conversation_unit_focus_semantics',
  'conversation_reference_resolutions',
  'conversation_reference_resolution_candidates',
  'conversation_claim_attributions',
  'conversation_emerging_focuses',
  'conversation_emerging_focus_attention_events',
];

/**
 * Every way one migration could take ownership of a T-03B1 core object away
 * from migration 0066: creating it, redefining it, dropping it, or
 * restructuring it. READING it - selecting from it, joining it, projecting it,
 * referencing it by foreign key - is deliberately NOT one of them.
 *
 * Returned as a list rather than asserted here so the rule can be proven in
 * both directions against synthetic migrations that never reach the repository.
 */
function t03b1OwnershipViolations(sql) {
  const found = [];
  for (const owned of T03B1_OWNED_SUBSTRATE) {
    const object = `public\\.${owned}\\b`;
    for (const [shape, pattern] of [
      ['creates', new RegExp(`CREATE\\s+(?:OR REPLACE\\s+)?(?:UNLOGGED\\s+|TEMP\\s+|TEMPORARY\\s+)?(?:TABLE|VIEW|MATERIALIZED\\s+VIEW|SEQUENCE)\\s+(?:IF NOT EXISTS\\s+)?${object}`, 'iu')],
      ['drops', new RegExp(`DROP\\s+(?:TABLE|VIEW|MATERIALIZED\\s+VIEW|SEQUENCE)\\s+(?:IF EXISTS\\s+)?${object}`, 'iu')],
      ['restructures', new RegExp(`ALTER\\s+TABLE\\s+(?:ONLY\\s+)?${object}[^;]*?\\b(?:ADD\\s+COLUMN|DROP\\s+COLUMN|ALTER\\s+COLUMN|DROP\\s+CONSTRAINT|RENAME)\\b`, 'isu')],
    ]) {
      if (pattern.test(sql)) found.push(`${shape} public.${owned}`);
    }
  }
  return found;
}

test('migration 0066 alone OWNS the durable T-03B1 core: a later migration may read it and may never redefine it', () => {
  // A SYNTHETIC CONSUMER IS FINE. This is the shape every slice from T-03B2b2
  // onwards has, and the shape migration 0103 has: it names the canonical
  // substrate in order to project or consume it, and creates nothing.
  const reader = `
    BEGIN;
    CREATE FUNCTION public.some_future_reader_v1(p_session_id uuid, p_tc integer)
    RETURNS jsonb LANGUAGE sql STABLE AS $fn$
      SELECT jsonb_agg(jsonb_build_object('id', f.id, 'startedSp', f.started_sp,
               'lastAttentionSp', (SELECT max(a.session_position)
                                     FROM public.conversation_emerging_focus_attention_events a
                                    WHERE a.emerging_focus_id = f.id AND a.session_position <= p_tc)))
        FROM public.conversation_emerging_focuses f
        JOIN public.conversation_reference_resolutions r ON r.emerging_focus_id = f.id
       WHERE f.session_id = p_session_id AND f.started_sp <= p_tc
    $fn$;
    CREATE TABLE public.some_future_projection (
      id uuid PRIMARY KEY,
      emerging_focus_id uuid NOT NULL REFERENCES public.conversation_emerging_focuses (id) ON DELETE RESTRICT,
      claim_attribution_count integer NOT NULL);
    COMMIT;`;
  assert.deepEqual(t03b1OwnershipViolations(reader), [],
    'a later migration that READS, JOINS and REFERENCES the frozen T-03B1 substrate is authorized');

  // A SYNTHETIC OWNER IS NOT. Every owned object, and every way of taking it.
  for (const owned of T03B1_OWNED_SUBSTRATE) {
    for (const [shape, sql] of [
      ['creates', `CREATE TABLE public.${owned} (id uuid PRIMARY KEY);`],
      ['creates', `CREATE TABLE IF NOT EXISTS public.${owned} (id uuid PRIMARY KEY);`],
      ['creates', `CREATE OR REPLACE VIEW public.${owned} AS SELECT 1 x;`],
      ['drops', `DROP TABLE IF EXISTS public.${owned};`],
      ['restructures', `ALTER TABLE public.${owned} DROP COLUMN started_sp;`],
      ['restructures', `ALTER TABLE ONLY public.${owned} ADD COLUMN invented text;`],
    ]) {
      assert.ok(t03b1OwnershipViolations(sql).includes(`${shape} public.${owned}`),
        `a later migration that ${shape} public.${owned} must be refused: 0066 owns it`);
    }
  }
  // And the owner itself is exempt, because it is the owner.
  assert.ok(t03b1OwnershipViolations(readFileSyncUtf8(`database/migrations/${T03B1_OWNER_MIGRATION}`)).length > 0,
    'the owning migration does create the substrate it owns, which is why it is the only file excluded');
});

test('the evaluator adds no SQL, no durable write, no durable identity; the durable substrate is migration 0066 alone', () => {
  const migrations = readdirSync(join(rootPath, 'database/migrations')).filter((name) => name.endsWith('.sql')).sort();
  // T-03B1a shipped no migration; T-03B1b1 added exactly 0066 as the durable
  // substrate, and nothing before it carries a T-03B1 token.
  // (T-03B1b2 added 0067, a read/audit substrate with no cutover; it is pinned by its own contract.)
  assert.ok(migrations.includes('0066_durable_reference_emerging_focus_sp_substrate_v1.sql'), 'the T-03B1b1 substrate migration exists');
  assert.ok(migrations.indexOf('0066_durable_reference_emerging_focus_sp_substrate_v1.sql') > migrations.indexOf('0065_session_semantic_clock_sp_lh_delivery_v1.sql'));
  // (T-03B2b2 added 0068, which CONSUMES the frozen T-03B1 substrate - it reads
  // the canonical attention events and claim attributions to re-prove the
  // Thread-establishment gates - without creating a second one; it is pinned by
  // tests/durable-thread-home-same-sp-substrate-contract.test.mjs.)
  // (T-03B2b3 added 0069, a READ / AUDIT-only migration that READS the frozen
  // T-03B1 substrate to rebuild one canonical B1 bundle per prior committed CU
  // for the T-03B2a evaluator, and creates nothing; it is pinned by
  // tests/thread-runtime-integration-readiness-contract.test.mjs.)
  // (T-03B3 added 0070, the FINAL Thread-layer substrate: it binds a Session
  // Emerging Focus to an existing Thread and READS 0066's RESOLVED references
  // as identity evidence, creating no B1 substrate of its own; it is pinned by
  // tests/thread-lifecycle-cross-session-continuity-contract.test.mjs.)
  // (T-03D added 0071, the effective-LF + FINAL semantic-chain cutover: it READS
  // the frozen T-03B1 substrate to derive the effective Live Focus and creates
  // no B1 substrate of its own; it is pinned by
  // tests/effective-live-focus-final-semantic-chain-cutover-contract.test.mjs.)
  // (T-03C added 0072, the historical coverage / projection / disclosure
  // migration: its Layer-A projection READS the frozen T-03B1 Emerging Focus
  // substrate (identity, started_sp, attention events) to project it at TC and
  // creates no B1 substrate of its own; it is pinned by
  // tests/historical-projection-contract.test.mjs.)
  // OWNERSHIP, NOT VOCABULARY.
  //
  // This census used to ban the WORDS `emerging_focus`, `reference_handle`,
  // `conversational_focus` and `claim_attribution` from every migration outside
  // a hard-coded filename range. That was never the invariant: every migration
  // in the range was in it precisely because it legitimately READS the frozen
  // substrate, and each new consumer had to be added to the range by hand - so
  // the rule grew an exception per slice and protected less each time. A
  // migration that merely names the canonical Emerging Focus substrate in order
  // to project or consume it breaks nothing.
  //
  // What must remain true is that migration 0066 is the ONE owner of the
  // durable T-03B1 core: no later migration may CREATE, REDEFINE, DROP or
  // restructure one of the objects it owns. That is checked by name for every
  // migration but the owner, with no filename exception at all, and it is
  // proven two-sided below.
  for (const name of migrations.filter((candidate) => candidate !== T03B1_OWNER_MIGRATION)) {
    assert.deepEqual(t03b1OwnershipViolations(readFileSyncUtf8(`database/migrations/${name}`)), [],
      `${name} may READ the frozen T-03B1 substrate, and may never create, redefine, drop or restructure an object migration 0066 owns`);
  }
  assert.doesNotMatch(readFileSyncUtf8('database/migrations/0070_thread_lifecycle_cross_session_continuity_v1.sql'),
    /CREATE TABLE public\.conversation_(?:emerging_focuses|reference_handles|reference_resolutions|unit_focus_semantics|claim_attributions)\b|claim_attribution/iu,
    '0070 creates no second T-03B1 substrate');
  for (const name of ['0068_durable_thread_home_same_sp_substrate_v1.sql', '0069_thread_runtime_integration_readiness_v1.sql']) {
    assert.doesNotMatch(readFileSyncUtf8(`database/migrations/${name}`),
      /CREATE TABLE public\.conversation_(?:emerging_focus|reference_|unit_focus_|claim_)/u,
      `${name} creates no second reference / Emerging Focus substrate`);
  }
  assert.doesNotMatch(readFileSyncUtf8('database/migrations/0069_thread_runtime_integration_readiness_v1.sql'),
    /INSERT INTO public\.conversation_(?:emerging_focus|reference_|unit_focus_|claim_)|UPDATE public\.conversation_(?:emerging_focus|reference_|unit_focus_|claim_)|DELETE FROM public\.conversation_(?:emerging_focus|reference_|unit_focus_|claim_)/u,
    '0069 reads the T-03B1 substrate and writes none of it');
  assert.ok(existsSync(new URL('database/verify-migration-0066.mjs', root)), 'the 0066 real-PostgreSQL verifier exists');
  for (const forbidden of ['serviceApi', 'dataApi', 'SupabaseClient', '.rpc(', 'from \'pg\'', 'INSERT INTO', 'UPDATE ', 'CREATE TABLE', 'randomUUID', 'uuidv5', 'crypto', 'fs.', 'writeFile', 'readFile']) {
    assert.equal(semanticCode.includes(forbidden), false, `the evaluator and canonicalizer must not contain ${forbidden}`);
  }
  // The T-03B1b2 runtime repository is the ONLY file that reaches the
  // service-role RPC channel, and it calls exactly the three integrated RPCs.
  for (const forbidden of ['SupabaseClient', 'from \'pg\'', 'INSERT INTO', 'UPDATE ', 'CREATE TABLE', 'randomUUID', 'uuidv5', 'crypto', 'fs.', 'writeFile', 'readFile', 'accessToken', 'dataApi']) {
    assert.equal(runtimeCode.includes(forbidden), false, `the runtime must not contain ${forbidden}`);
  }
  const rpcCallers = PRODUCTION_FILES.filter((name) => /\.rpc[<(]/u.test(code[name]));
  assert.deepEqual(rpcCallers, ['conversation-focus-runtime.repository.ts']);
  assert.deepEqual([...code['conversation-focus-runtime.repository.ts'].matchAll(/\.rpc<[^>]*>\('([a-z_0-9]+)'/gu)].map((m) => m[1]),
    ['get_conversation_integrated_batch_snapshot_v1', 'get_conversation_focus_runtime_context_v1', 'commit_finalized_exchange_with_focus_v1']);
  // The evaluator allocates no durable identity: the only ids it mints are
  // prepared, batch-local, and visibly prefixed. Durable identity is derived
  // ONLY by the T-03B1b1 canonicalizer, deterministically, from the prepared
  // result - never by the evaluator, never by the provider.
  assert.match(evaluator, /export const PREPARED_ID_PREFIX = 'prepared:';/u);
  assert.doesNotMatch(evaluatorCode, /emergingFocusId|emerging_focus_id|handleId: randomUUID|sessionPosition|session_position|live_head|liveHead|uuidV5/u);
  const canonicalizer = code['durable-focus-canonicalizer.ts'];
  assert.match(canonicalizer, /export function durableReferenceHandleId\(/u);
  assert.match(canonicalizer, /export function durableEmergingFocusId\(/u);
  assert.match(canonicalizer, /if \(JSON\.stringify\(units\)\.includes\(PREPARED_ID_PREFIX\)\) \{\s*throw new FocusCanonicalizationError\('PREPARED_IDENTITY_LEAKED'\);/u,
    'no prepared identity survives into the durable payload');
  assert.doesNotMatch(semanticCode, /session_position|sessionPosition|same_sp_event_sequence|live_head|liveHead/u,
    'no semantic file authors SP or the same-SP sequence: those are database allocation results');
  // The runtime READS allocation results from the authoritative snapshots and
  // sends an EXPECTED token only; it never sends an SP or a sequence as authority.
  assert.doesNotMatch(runtimeCode, /p_session_position|p_same_sp_event_sequence\b|p_sp\b|p_live_head|p_fingerprint/u);
  assert.match(runtimeCode, /p_expected_current_sp: request\.expectedCurrentSp,\s*p_expected_same_sp_event_sequence: request\.expectedSameSpEventSequence,/u);
});

test('the slice reaches nothing later: no Thread, Home, lifecycle, LF, mobile, Map, Timeline, K/V', () => {
  for (const forbidden of ['ThreadEstablished', 'THREAD_ESTABLISHED', 'threadId', 'Thread(', 'ThreadHome', 'homeSp', 'HOME_SP', 'lifecycle',
    'LIVE_FOCUS', 'liveFocus', 'LiveFocus', 'LIVE_FOCUS_TRANSITION', 'effectiveLF', 'apps/mobile', 'react-native', 'expo-router', '@andeel/runtime',
    'WORLD_ANCHOR', 'worldAnchor', 'SCALE_INTENT', 'camera', 'MapState', 'timeline', 'Timeline', 'knowledgeFrontier', 'projection', 'sameSpEventSequence',
    'WebSocket', 'EventSource', 'Sse', 'Reading', 'TE-01', 'TE01']) {
    assert.equal(semanticCode.includes(forbidden), false, `the T-03B1a boundary must not contain ${forbidden}`);
  }
  // The T-03B1b2 runtime legitimately types its delivery against the frozen
  // wire contract and carries the same-SP token; it still reaches nothing later.
  for (const forbidden of ['ThreadEstablished', 'THREAD_ESTABLISHED', 'threadId', 'Thread(', 'ThreadHome', 'homeSp', 'HOME_SP', 'lifecycle',
    'LIVE_FOCUS', 'liveFocus', 'LiveFocus', 'LIVE_FOCUS_TRANSITION', 'effectiveLF', 'apps/mobile', 'react-native', 'expo-router',
    'WORLD_ANCHOR', 'worldAnchor', 'SCALE_INTENT', 'camera', 'MapState', 'timeline', 'Timeline', 'knowledgeFrontier', 'projection',
    'WebSocket', 'EventSource', 'Sse', 'Reading', 'TE-01', 'TE01']) {
    assert.equal(runtimeCode.includes(forbidden), false, `the T-03B1b2 runtime must not contain ${forbidden}`);
  }
  // Its only non-relative import is the already-installed OpenAI SDK, and its
  // only cross-directory import is the T-03A1 code-point/anchor helper - the
  // pure mapper, never the repository, the commitment service or the provider.
  for (const [name, text] of Object.entries(code)) {
    for (const match of text.matchAll(/from\s+'([^']+)'/gu)) {
      const specifier = match[1];
      if (specifier.startsWith('./')) continue;
      const runtimeAllowed = RUNTIME_FILES.includes(name) && [
        '@andeel/runtime',
        '../conversation/conversation.types',
        '../conversation/supabase-data-api.service',
        '../conversation/supabase-service-role-api.service',
        '../conversation-unit/conversation-unit-commitment.service',
        '../conversation-unit/conversation-temporal-establishment.service',
        '../conversation-unit/conversation-unit.types',
        '../conversation-unit/deterministic-runtime-id',
        '../conversation-unit/temporal-delivery.repository',
      ].includes(specifier);
      // S8A-03 (D1): the one shared DeepSeek client module replaces the direct OpenAI SDK import.
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the provider-neutral structured-brain seam replaces the DeepSeek client: the adapter reaches only
      // the seam's client type and helpers, the config only the ONE role loader, and the binding only the ONE factory and
      // the accounting type. No file of the directory names a provider.
      const brainSeamAllowed = (name === 'brain-focus-resolution.provider.ts' && specifier === '../model-router/structured-brain-client')
        || (name === 'focus-resolution-provider.config.ts' && specifier === '../model-router/brain-provider')
        // RE-ANCHORED by RECOVERY-01 Task 10 (QRE-02, Correction Round 01): the binding also wraps the ONE factory's client in
        // the provider-neutral retry replay (an earlier answer of the same source turn is replayed after a provider failure,
        // never paid for again). Still no provider named, still the binding alone.
        || (name === 'focus-resolution-binding.ts' && ['../model-router/structured-brain.factory', '../model-router/retry-replay-brain-client', '../ai-usage/ai-provider-call-accounting'].includes(specifier));
      assert.ok(brainSeamAllowed || specifier === '../conversation-unit/cu-anchor-mapper' || specifier === '../runtime-identity/uuid-v5' || runtimeAllowed,
        `${name} imports ${specifier}; only ./*, the structured-brain seam (adapter / config / binding), ../conversation-unit/cu-anchor-mapper, the neutral ../runtime-identity/uuid-v5 helper, and (runtime files only) the T-03A2 runtime pieces are allowed`);
      if (specifier === '../runtime-identity/uuid-v5') {
        assert.ok(CANONICALIZER_FILES.includes(name), `only the T-03B1b1 canonicalizer derives durable identity; ${name} may not`);
      }
    }
    assert.doesNotMatch(text, /require\(/u, `${name} uses no require()`);
    assert.doesNotMatch(text, /\bimport\(/u, `${name} uses no dynamic import()`);
  }
  assert.doesNotMatch(semanticCode, /ConversationUnitRepository|ConversationUnitCommitmentService|CuSegmentationProvider|BrainCuSegmentationProvider|DeepSeekCuSegmentationProvider|conversation-unit\.repository|conversation-unit-commitment/u);
  // The runtime orchestration reuses the T-03A2 segmentation evaluator and
  // identity derivation exactly, but never the durable unit repository, the
  // legacy producer RPC, or the live T-03A2 establishment service itself.
  assert.doesNotMatch(runtimeCode, /ConversationUnitRepository|conversation-unit\.repository|commit_conversation_units_v1|commit_finalized_exchange_conversation_units_v1|new ConversationTemporalEstablishmentService|BrainCuSegmentationProvider|DeepSeekCuSegmentationProvider/u);
  assert.match(code['conversation-focus-establishment.service.ts'], /import type \{ CuSegmentationBinding, CuSegmentationBindingFactory \} from '\.\.\/conversation-unit\/conversation-temporal-establishment\.service';/u,
    'only the binding TYPES of the T-03A2 establishment module are consumed');
  // No mobile file knows this boundary.
  for (const file of listFiles(join(rootPath, 'apps/mobile/src')).map((f) => relative(f))) {
    assert.doesNotMatch(readFileSyncUtf8(file), /conversational-focus|FocusResolution/u, `${file} must not reach the evaluator`);
  }
});

test('the frozen vocabularies are consumed exactly (CU-04/05/06, CU-10, THR-01/02)', () => {
  assert.deepEqual(vocabulary('CONVERSATIONAL_FUNCTIONS'), [
    'INFORM_REPORT', 'ASK', 'REQUEST', 'ACKNOWLEDGE', 'AGREE', 'DISAGREE_CHALLENGE', 'ELABORATE', 'CLARIFY', 'CORRECT', 'RECALL', 'FOCUS_SHIFT', 'FUNCTION_UNRESOLVED',
  ]);
  assert.deepEqual(vocabulary('SEQUENCE_POSITIONS'), ['UNMARKED', 'INITIATING', 'RESPONSIVE', 'FOLLOW_UP']);
  assert.deepEqual(vocabulary('REFERENCE_RESOLUTION_STATES'), ['RESOLVED', 'AMBIGUOUS', 'UNRESOLVED']);
  assert.deepEqual(vocabulary('ATTENTION_KINDS'), ['NO_INDEPENDENT_FOCUS', 'ATTEND_EXISTING_FOCUS', 'START_NEW_FOCUS']);
  assert.deepEqual(vocabulary('CLAIMANT_KINDS'), ['CURRENT_CONVERSATIONAL_SPEAKER', 'REFERENCE_HANDLE', 'NEW_CURRENT_CU_REFERENCE', 'UNRESOLVED']);
  // The provider schema uses those same vocabularies as enums, and nothing wider.
  for (const name of ['CONVERSATIONAL_FUNCTIONS', 'SEQUENCE_POSITIONS', 'REFERENCE_RESOLUTION_STATES', 'CLAIMANT_KINDS', 'CLAIM_FRAMES', 'ATTENTION_KINDS', 'ATTENTION_REASONS']) {
    assert.match(adapter, new RegExp(`enum: \\[\\.\\.\\.${name}\\]`, 'u'), `the schema enumerates ${name} verbatim`);
  }
  assert.doesNotMatch(adapter, /enum: \[\s*'/u, 'no ad-hoc enum literal exists in the schema');
  // The validator judges cardinality by the three states and never picks a candidate.
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-1; was: a switch that REFUSED the unit): the normaliser still judges CU-10 cardinality by the
  // three states, but a mis-stated reference is repaired to UNRESOLVED (uncertainty kept), never refused and never guessed.
  assert.match(validator, /if \(state === 'RESOLVED'\) \{[\s\S]*if \(state === 'AMBIGUOUS'\) \{[\s\S]*return unresolved;/u);
  assert.match(validator, /const candidates = \[\.\.\.new Set\(/u, 'candidates are distinct');
  assert.match(validator, /if \(candidates\.length >= 2\) \{/u, 'AMBIGUOUS needs at least two distinct allowlisted handles');
  assert.doesNotMatch(validator, /candidateHandleIds\[0\]|candidates\[0\]|\.find\(\(candidate|resolvedHandleId = candidates/u, 'no candidate is ever picked');
  assert.doesNotMatch(allCode, /resolvedHandleId: candidates\[|\.at\(0\)/u);
});

test('the provider schema is strict, closed and structurally incapable of an offset, score, speaker, Thread or LF', async () => {
  // S8A-03: DeepSeek JSON Output carries the same closed schema inside the system instruction (the shared request
  // builder); the exported fail-closed parser below enforces every part of it.
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-7; was: a per-request schema): one fixed schema, so the system message is a stable prefix.
  assert.match(adapter, /schema: FOCUS_RESOLUTION_SCHEMA,/u);
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the adapter sends ONE neutral structured request (instructions, schema, data, maxTokens) through the
  // structured-brain seam; the provider wire shape (Luna's Responses API or DeepSeek's JSON Output) is the transport's.
  assert.match(adapter, /this\.client\.complete\(\s*\{\s*instructions: FOCUS_RESOLUTION_INSTRUCTIONS,\s*schema: FOCUS_RESOLUTION_SCHEMA,\s*data: focusResolutionData\(request\),\s*maxTokens: this\.config\.maxOutputTokens,\s*\},\s*\{ timeout: this\.config\.timeoutMs, maxRetries: 0, signal: controller\.signal \},\s*\);/u);
  assert.equal((adapter.match(/this\.client\.complete\(/gu) ?? []).length, 1, 'exactly one brain request per proposal');
  assert.doesNotMatch(adapter, /chat\.completions|responses\.create|deepSeekJson|openAI|DeepSeek/u, 'the adapter knows no provider wire');
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-1; was: the adapter's own exact-key parseProposal): the answer text goes to the provider-neutral
  // reader, which refuses only a non-object; element-level repair is the normaliser's, never a guess.
  assert.match(adapter, /return readFocusResolutionProposal\(response\.content\);/u);
  const opened = (adapter.match(/type: 'object'/gu) ?? []).length;
  const closed = (adapter.match(/additionalProperties: false/gu) ?? []).length;
  assert.ok(opened >= 6 && opened === closed, `every schema object (${opened}) is closed (${closed})`);
  assert.match(adapter, /required: \['functions', 'sequencePosition', 'targetCuId', 'references', 'claimAttributions', 'attention'\]/u);
  assert.match(adapter, /required: \['text', 'occurrence'\]/u, 'an anchor is text + occurrence, nothing else');
  assert.doesNotMatch(adapter, /\b(?:start|end|offset|spanStart|spanEnd|score|confidence|probability|weight|speaker|sourceRole|threadId|liveFocus|emergingFocusId):/u,
    'no such key can be authored');
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-7; was: a per-request occurrence maximum inside the schema): the schema is fixed; the occurrence
  // domain is still the current CU source, enforced where anchors are mapped (the exact code-point mapper).
  assert.match(adapter, /occurrence: \{ type: 'integer', minimum: 1 \}/u);
  assert.match(mapper, /mapAnchorsToSpans\(committedText, \[anchor\], 0\)/u, 'an occurrence outside the source maps to nothing');
  assert.match(adapter, /maxRetries: 0/u);
  assert.match(adapter, /new AbortController\(\)/u);
  assert.match(adapter, /<conversational_focus_source>/u, 'the request is an untrusted-data envelope');
  const reader = code['focus-resolution-proposal-reader.ts'];
  assert.match(reader, /catch \{\s*throw new FocusResolutionProviderError\('INVALID_STRUCTURED_OUTPUT'\);\s*\}/u, 'the reader fails closed on a non-object');
  assert.doesNotMatch(reader, /deepseek|openai|anthropic|gemini|luna/iu, 'the reader knows no provider');
  assert.doesNotMatch(adapter, /retry|backoff|fallback|default(?:Proposal|Attention)/iu, 'no hidden retry or guessing fallback');
  // The reader is exported and tested apart from API invocation; the adapter's own parser is retired.
  assert.match(reader, /export function readFocusResolutionProposal\(/u);
  assert.match(await read(`${FOCUS_DIR}/focus-resolution-proposal-reader.spec.ts`), /readFocusResolutionProposal\(/u);
  assert.doesNotMatch(adapter, /parseFocusResolutionOutput|function parseProposal/u, 'the exact-key parser is retired');
  // Config is never read at bootstrap: only the explicit environment loader
  // reads the credential, and only `fromEnvironment()` calls the loader.
  const outsideLoader = Object.entries(code).filter(([name]) => name !== 'focus-resolution-provider.config.ts').map(([, text]) => text).join('\n');
  assert.doesNotMatch(outsideLoader, /process\.env\.|DEEPSEEK_API_KEY|OPENAI_API_KEY/u, 'no ambient credential read outside the explicit environment loader');
  // S8A-03: the adapter has no fromEnvironment (no unaccounted composition), so the loader is only declared here.
  assert.equal((semanticCode.match(/loadFocusResolutionBrainConfig\(/gu) ?? []).length, 1, 'declared once; the adapter itself never loads configuration');
  assert.match(code['focus-resolution-provider.config.ts'], /\.\.\.loadBrainRole\(environment, 'FOCUS_RESOLUTION'\),/u, 'the role (selection, gate, credential, effort) comes from the ONE role loader');
  assert.doesNotMatch(adapter, /fromEnvironment/u, 'the adapter cannot compose itself unaccounted');
  // The T-03B1b2 lazy binding factory is the only other caller, and it calls
  // the loader inside the deferred closure, never at module or construction time.
  assert.equal((runtimeCode.match(/loadFocusResolutionBrainConfig\(/gu) ?? []).length, 1, 'called once more, lazily, by the runtime binding factory');
  assert.match(code['focus-resolution-binding.ts'], /return \(\) => \{\s*const config = loadFocusResolutionBrainConfig\(environment\);/u);
});

test('the one-CU provider input holds no later CU (§6/§16)', () => {
  // The request type carries exactly ONE current CU, never a batch.
  assert.match(providerTypes, /readonly currentCu: CurrentCuInput;/u);
  assert.doesNotMatch(providerTypes, /currentCus|batch|laterCus|nextCu|followingCus/u);
  assert.match(types, /readonly currentCu: CurrentCuInput;\s*readonly priorContext: PriorContext;/u);
  // The evaluator builds the request from the current CU and the PRIOR context only.
  assert.match(evaluator, /currentCu: input\.currentCu,\s*priorCus: input\.priorContext\.priorCus,\s*referenceHandles: input\.priorContext\.referenceHandles,\s*focusCandidates: input\.priorContext\.focusCandidates,\s*currentFocusCandidateId: input\.priorContext\.currentFocusCandidateId,/u);
  // And refuses hindsight structurally: the current CU or a later CU of its turn in "prior" context.
  assert.match(evaluator, /if \(prior\.cuId === currentCu\.cuId\) throw future\(\);/u);
  assert.match(evaluator, /prior\.sourceTurnId === currentCu\.sourceTurnId && prior\.ordinalWithinTurn >= currentCu\.ordinalWithinTurn\) throw future\(\);/u);
  assert.match(evaluator, /'FUTURE_CONTEXT_FORBIDDEN'/u);
  // FIX-T03B1A-01: prior-grounding CLOSURE. Every handle grounding CU and every
  // focus grounding CU must be in the supplied priorCus, checked before the
  // provider is invoked, and unknown grounding is rejected - never dropped.
  assert.match(evaluator, /const unavailable = \(\) => new FocusEvaluationRejectedError\('PRIOR_GROUNDING_NOT_AVAILABLE'\);/u);
  assert.match(evaluator, /if \(grounding\.cuId === currentCu\.cuId\) throw future\(\);\s*if \(!priorCuIds\.has\(grounding\.cuId\)\) throw unavailable\(\);/u,
    'every reference-handle grounding CU is closed over priorCus');
  assert.match(evaluator, /if \(cuId === currentCu\.cuId\) throw future\(\);\s*if \(!priorCuIds\.has\(cuId\)\) throw unavailable\(\);/u,
    'every focus-candidate grounding CU is closed over priorCus');
  assert.ok(evaluator.indexOf('assertEvaluationInput(input);') < evaluator.indexOf('await this.provider.propose('), 'the boundary gate precedes the provider call');
  assert.doesNotMatch(evaluator, /\.filter\(\(grounding|grounding\.filter\(|priorGroundingCuIds\.filter\(/u, 'unknown grounding is never silently filtered away');
  // The sequential helper calls the one-CU evaluator per CU, in order, threading a transient context.
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-2; was: no mode argument): the analysis mode is threaded through, per CU, in order.
  assert.match(evaluator, /for \(const currentCu of sequence\) \{\s*const result = await this\.evaluateOne\(\{ sessionId, currentCu, priorContext: context \}, mode\);/u);
  assert.match(evaluator, /export function orderFinalizedExchange\(/u);
  assert.match(evaluator, /return \[\.\.\.\[\.\.\.userCus\]\.sort\(bySource\), \.\.\.\[\.\.\.assistantCus\]\.sort\(bySource\)\];/u, 'USER CUs first, then ASSISTANT CUs');
  assert.doesNotMatch(evaluator, /Promise\.all/u, 'CUs of one sequence are never evaluated concurrently');
});

test('no score, embedding, keyword, frequency or timer shortcut, and no failure-to-no-focus fallback', () => {
  const semantic = [evaluator, validator, mapper, types, providerTypes].join('\n');
  assert.doesNotMatch(semantic, /score|embedding|similarity|cosine|vector|keyword|levenshtein|normalize|toLowerCase|setTimeout|setInterval|Date\.now|new Date/iu);
  assert.doesNotMatch(semantic, /\.length\s*>=?\s*\d+\s*(?:&&|\?|\))[^\n]*(?:START_NEW_FOCUS|ATTEND_EXISTING_FOCUS)/u, 'no mention-count establishes attention');
  assert.match(mapper, /mapAnchorsToSpans\(committedText, \[anchor\], 0\)/u, 'anchors map through the T-03A1 exact code-point mapper');
  assert.doesNotMatch(mapper, /\.indexOf\(|\.includes\(|\.search\(|new RegExp/u, 'no string-index shortcut beside the code-point mapper');
  // A technical failure NEVER becomes an attention value: the evaluator throws
  // a typed rejection and constructs no NO_INDEPENDENT_FOCUS anywhere.
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-1, R-2; was: every failure a typed rejection, never an attention value): an unreachable or slow
  // provider is still a typed rejection carrying its neutral code. An answer that stays unusable after ONE structural
  // re-ask is recorded as stated uncertainty - NO_INDEPENDENT_FOCUS with reason UNRESOLVED_ATTENTION, its cause a code -
  // never an invented focus and never a refusal that loses the unit. That is the only attention value it constructs.
  assert.match(evaluator, /throw Object\.assign\(new FocusEvaluationRejectedError\('FOCUS_PROVIDER_UNAVAILABLE'\), \{ providerCode: error\.code \}\);/u);
  assert.equal((evaluator.match(/NO_INDEPENDENT_FOCUS/gu) ?? []).length, 1, 'one uncertain value, nothing else');
  assert.match(evaluator, /attention: \{ kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, grounding: null, reason: 'UNRESOLVED_ATTENTION' \}/u);
  assert.doesNotMatch(evaluator, /kind: 'START_NEW_FOCUS'|kind: 'ATTEND_EXISTING_FOCUS'/u, 'the evaluator never constructs a focus');
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-1; was: the validator constructs no attention value): attention that names nothing usable is
  // recorded as the ONE frozen uncertain value, never as an invented focus.
  assert.equal((validator.match(/kind: 'NO_INDEPENDENT_FOCUS'/gu) ?? []).length, 1, 'the validator constructs one uncertain value only');
  assert.match(validator, /const UNRESOLVED_ATTENTION: PreparedAttention = Object\.freeze\(\{\s*kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, grounding: null, reason: 'UNRESOLVED_ATTENTION',/u);
  assert.match(types, /\| 'PRIOR_GROUNDING_NOT_AVAILABLE'\s*\| 'FOCUS_PROVIDER_UNAVAILABLE'\s*\| 'INVALID_PROVIDER_PAYLOAD'\s*\| 'NON_EXTRACTIVE_REFERENCE'\s*\| 'OCCURRENCE_OUT_OF_RANGE'\s*\| 'UNKNOWN_REFERENCE_HANDLE'\s*\| 'INVALID_REFERENCE_CARDINALITY'\s*\| 'UNKNOWN_FOCUS_CANDIDATE'\s*\| 'UNKNOWN_TARGET_CU'\s*\| 'INVALID_CLAIM_ATTRIBUTION'\s*\| 'FOCUS_GROUNDING_REQUIRED'\s*\| 'UNGROUNDED_FOCUS_CONTINUITY'\s*\| 'EXISTING_FOCUS_CONTINUITY_REQUIRED'/u,
    'the fail-closed taxonomy is explicit');
  // FIX-T03B1A-02: a RESOLVED grounding handle that already grounds a supplied
  // focus candidate cannot start a second focus; a NEW current-CU reference
  // (resolvedHandleId null) is exempt by construction.
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-1; was: refused with EXISTING_FOCUS_CONTINUITY_REQUIRED): an identity that already grounds a
  // focus candidate still never starts a second focus - the start is converted to attending that existing focus.
  assert.match(validator, /const represented = input\.priorContext\.focusCandidates\.find\(\(focus\) => focus\.groundingHandleIds\.includes\(handle\)\);\s*if \(represented\) \{\s*repairs\.push\('START_CONVERTED_TO_ATTEND'\);\s*return \{ kind: 'ATTEND_EXISTING_FOCUS', existingFocusCandidateId: represented\.focusCandidateId,/u,
    'START_NEW_FOCUS on an already represented identity never makes a second focus');
  // RE-ANCHORED by INTEL-RECOVERY-01 (amendment R-1): ONE referenceHandles.some( exists - the H-3 promotion's duplicate-
  // identity guard. An excerpt whose exact surface already grounds a known identity is NOT minted as a new reference;
  // the attention stays uncertain. It never equates a handle with a focus; every other use stays forbidden.
  const knownSurfaceGuard = /const knownSurface = input\.priorContext\.referenceHandles\.some\(\(handle\) => handle\.grounding\.some\(\(g\) => g\.exactSurface === grounding\.anchor\.text\)\);\s*if \(\(index >= 0 && references\[index\]\.state === 'AMBIGUOUS'\) \|\| knownSurface\) \{[^}]*return UNRESOLVED_ATTENTION;/u;
  assert.match(validator, knownSurfaceGuard, 'the duplicate-identity guard leads to uncertainty only');
  assert.doesNotMatch(validator.replace(knownSurfaceGuard, ''), /referenceHandles\.some\(|handleIds\.has\(represented\)/u, 'handle existence alone is never equated with a focus');
  // The canonical speaker is copied from the committed CU, never from the proposal.
  assert.match(evaluator, /sourceRole: input\.currentCu\.sourceRole,/u);
  assert.doesNotMatch(providerTypes.slice(providerTypes.indexOf('export interface ReferenceResolutionProposal')), /sourceRole|speaker/u,
    'no proposal type carries a speaker');
});

test('the gate is registered at the root and in API CI, and MOB-CI-01 is untouched', () => {
  assert.equal(rootPackage.scripts['test:reference-attention-focus-evaluator-contract'],
    'node --test tests/reference-attention-focus-evaluator-contract.test.mjs');
  assert.match(apiCi, /run: npm run test:reference-attention-focus-evaluator-contract/u);
  assert.equal((apiCi.match(/test:reference-attention-focus-evaluator-contract/gu) ?? []).length, 1);
  assert.ok(apiCi.indexOf('test:reference-attention-focus-evaluator-contract') > apiCi.indexOf('test:session-semantic-clock-sp-lh-delivery-contract'),
    'the contract runs after the T-03A2 static contract');
  assert.ok(apiCi.indexOf('test:reference-attention-focus-evaluator-contract') < apiCi.indexOf('Apply all migrations to fresh PostgreSQL'),
    'the static contract runs before the database bootstrap');
  // The evaluator slice itself has no database verifier; the only focus
  // verifier in CI is the T-03B1b1 substrate verifier for migration 0066.
  assert.doesNotMatch(apiCi, /verify:reference-attention/u, 'no database verifier exists for the evaluator slice');
  assert.deepEqual([...apiCi.matchAll(/verify:([a-z0-9-]*focus[a-z0-9-]*):integration/gu)].map((m) => m[1]),
    ['durable-reference-emerging-focus-sp-substrate', 'conversation-focus-runtime-integration-readiness', 'effective-live-focus-final-semantic-chain-cutover'],
    'exactly the 0066 substrate verifier, the 0067 readiness verifier and the T-03D 0071 cutover verifier');
  // Mobile CI is not edited: no new step, still the fast gate plus two conditional native jobs.
  assert.doesNotMatch(mobileCi, /reference-attention-focus/u);
  // RE-ANCHORED (QAN-INF-04-FIX-01): a `runs-on:` count froze Mobile CI at three jobs, and each
  // native job is now a build producer plus a separately re-runnable validation consumer, so a
  // flaked emulator no longer costs a rebuild. The durable claim is that the fast contract gate
  // and BOTH native validation jobs remain; an additive infrastructure job is not a weakening.
  assert.match(mobileCi, /^  verify-mobile-contracts:$/mu);
  assert.match(mobileCi, /^  verify-android:$/mu);
  assert.match(mobileCi, /^  verify-ios:$/mu);
  // VAL-01 RE-ANCHOR: the native decision moved to the change-aware planner, which applies MOB-CI-01's classifier
  // (scripts/validation/plan-validation.mjs). Every native BUILD job stays behind it; QAN-INF-04 pins each consumer
  // behind its own producer.
  assert.equal((mobileCi.match(/needs\.plan\.outputs\.mobile_native_binary != 'NOT_RELEVANT'/gu) ?? []).length,
    (mobileCi.match(/^ {2}build-[a-z0-9-]+:$/gmu) ?? []).length, 'every job past the fast gate stays behind the classifier');
  // No new dependency: the shared DeepSeek client reuses the installed OpenAI-format SDK.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the OpenAI SDK also carries GPT-6 Luna (the Responses API); still the one dependency.
  assert.ok('openai' in apiPackage.dependencies);
  for (const name of ['zod', 'ajv', 'uuid', 'nanoid', '@anthropic-ai/sdk-focus', 'natural', 'compromise', 'franc']) {
    assert.equal(name in (apiPackage.dependencies ?? {}) || name in (apiPackage.devDependencies ?? {}), false, `${name} must not be introduced`);
  }
  // FORWARD-SAFE (R2-02): an exhaustive census of the ROOT toolchain is a global ceiling that
  // any authorized future task trips. What is permanent is that the verifier database driver is
  // declared, alongside the forward-safe denylists this contract already carries.
  assert.ok('pg' in rootPackage.devDependencies, 'the verifier database driver is still declared');
});

function readFileSyncUtf8(path) {
  return readFileSync(new URL(path, root), 'utf8').replace(/\r\n/gu, '\n');
}
