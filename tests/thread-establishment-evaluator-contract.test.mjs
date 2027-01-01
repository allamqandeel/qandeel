// T-03B2a - Thread Establishment Evaluator + Prepared Promotion Evidence: the
// static anti-scope contract.
//
// Secret-free and CI-runnable. Semantic behaviour is proven by the Jest suites
// under apps/api/src/thread-establishment (fake provider, no live call). This
// contract guards the SHAPE of the slice: what exists, that nothing reaches it,
// that it reaches nothing durable, geographic or later (no migration, no Thread
// id allocator, no Home/spatial output, no LF, no lifecycle), the exact frozen
// TE-01/02/03 vocabulary, the strictness of the provider schema, the one-CU
// no-hindsight input boundary, the structural minimum of each evidence path,
// and the absence of every shortcut the frozen grammar forbids (score,
// threshold, frequency, similarity, timer).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUBSTITUTIONS, substitutedStatement } from '../database/voice-foundation-0183-substitutions.mjs';
import { MIGRATION_0191, SUBSTITUTIONS as LIVE_CALL_SUBSTITUTIONS, substitutedStatement as liveCallStatement } from '../database/live-call-0191-substitutions.mjs';
import { MIGRATION_0279, without0279Recreations } from './andeel-identity-0279-migration.mjs';

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/gu, '\n');
const readJson = (path) => JSON.parse(read(path));

/** Executable code only: prose may name a forbidden construct in order to forbid it. */
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/\/\/.*$/gmu, '');

const THREAD_DIR = 'apps/api/src/thread-establishment';
const FOCUS_DIR = 'apps/api/src/conversational-focus';
const PRODUCTION_FILES = [
  'fake-thread-establishment.provider.ts',
  'index.ts',
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the provider-neutral brain adapter (was deepseek-thread-establishment.provider.ts).
  'brain-thread-establishment.provider.ts',
  'thread-establishment-evaluator.service.ts',
  'thread-establishment-provider.config.ts',
  'thread-establishment-provider.types.ts',
  'thread-establishment-validator.ts',
  'thread-establishment.types.ts',
];
const SPEC_FILES = [
  'brain-thread-establishment.provider.spec.ts',
  'thread-establishment-evaluator.service.spec.ts',
  'thread-establishment-validator.spec.ts',
];
/** Everything but the brain adapter: the pure semantic surface. */
const SEMANTIC_FILES = PRODUCTION_FILES.filter((name) => name !== 'brain-thread-establishment.provider.ts');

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

const sources = Object.fromEntries(PRODUCTION_FILES.map((name) => [name, read(`${THREAD_DIR}/${name}`)]));
const code = Object.fromEntries(Object.entries(sources).map(([name, text]) => [name, stripComments(text)]));
const allCode = Object.values(code).join('\n');
const semanticCode = SEMANTIC_FILES.map((name) => code[name]).join('\n');
const types = code['thread-establishment.types.ts'];
const providerTypes = code['thread-establishment-provider.types.ts'];
const config = code['thread-establishment-provider.config.ts'];
const validator = code['thread-establishment-validator.ts'];
const evaluator = code['thread-establishment-evaluator.service.ts'];
const adapter = code['brain-thread-establishment.provider.ts'];
const evaluatorSpec = read(`${THREAD_DIR}/thread-establishment-evaluator.service.spec.ts`);

const rootPackage = readJson('package.json');
const apiPackage = readJson('apps/api/package.json');
const apiCi = read('.github/workflows/api-ci.yml');
const mobileCi = read('.github/workflows/mobile-ci.yml');
const conversationModule = read('apps/api/src/conversation/conversation.module.ts');
const conversationService = read('apps/api/src/conversation/conversation.service.ts');
const appModule = read('apps/api/src/app.module.ts');
const establishment = read('apps/api/src/conversation-unit/conversation-temporal-establishment.service.ts');
const focusEstablishment = read(`${FOCUS_DIR}/conversation-focus-establishment.service.ts`);
const doc = read('docs/thread-establishment-evaluator-v1.md');
const docsIndex = read('docs/README.md');

/** Extracts a frozen `Object.freeze([...] as const)` string vocabulary from the types module. */
function vocabulary(name) {
  const match = types.match(new RegExp(`export const ${name} = Object\\.freeze\\(\\[([\\s\\S]*?)\\] as const\\);`, 'u'));
  assert.ok(match, `${name} is a frozen as-const vocabulary`);
  return [...match[1].matchAll(/'([A-Z0-9_-]+)'/gu)].map((m) => m[1]);
}

// S8B-02 RE-ANCHOR (2026-10-30): migration 0183 re-creates ten earlier statements - its declared substitutions, each its
// origin plus exact edits, proven byte-for-byte by verify-migration-0183 (S0d) - and some of those already touch the
// frozen Thread / Home substrate. Outside those re-creations it must carry none, exactly as 0150 is read below.
const VOICE_MIGRATION = '0183_s8b_02_voice_foundation_v1.sql';
function withoutVoiceRecreations(text) {
  return SUBSTITUTIONS.reduce((rest, substitution) => {
    const statement = substitutedStatement(substitution);
    assert.ok(rest.includes(statement), `${VOICE_MIGRATION} carries its declared re-creation ${substitution.key}`);
    return rest.replace(statement, '');
  }, text.replace(/\r\n/gu, '\n'));
}
// S8B-05 CP3 RE-ANCHOR (2026-11-02): migration 0191 likewise re-creates five earlier statements - its declared
// substitutions, proven byte-for-byte by verify-migration-0191 (T0c) - and the conversation-unit writer among them already
// touches the frozen Thread / Home substrate. Outside those re-creations it must carry none.
function withoutLiveCallRecreations(text) {
  return LIVE_CALL_SUBSTITUTIONS.reduce((rest, substitution) => {
    const statement = liveCallStatement(substitution);
    assert.ok(rest.includes(statement), `${MIGRATION_0191} carries its declared re-creation ${substitution.key}`);
    return rest.replace(statement, '');
  }, text.replace(/\r\n/gu, '\n'));
}
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0222, Addendum D exact-input revalidation, QAN-BL-INTEL-13, 2026-12-05; a
// declared re-anchor): migration 0222 re-states 0191's two coordinators as v2 - each its v1 statement with exactly the
// declared edits (the Same-SP sequence argument, its validation and its stale comparison removed), proven against the live
// v1 text by verify-migration-0222 (X1) - and those statements already touch the frozen Thread substrate exactly as v1
// does. Its deploy guard (section 4) is a catalogue census: it names the analysis-context tables and their declared
// writers as LITERALS and writes nothing (no statement in it inserts, updates, deletes, creates, alters, drops, grants or
// revokes). Outside the two re-statements, the guard and its comments, 0222 must carry no Thread / Home substrate.
const MIGRATION_0222 = '0222_cross_topic_knowledge_links_01_exact_input_revalidation_v1.sql';
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0226, Task 6 workstream B, 2026-12-06; declared): 0226 wraps 0222's two v2
// coordinators in claim-fenced commands that pass v2's arguments through unchanged (so their argument lists name v2's
// Thread-layer parameters and the world Thread-identity clock's version, exactly as v2's do), and its post-guard re-states
// 0222's census (the analysis-context tables named as LITERALS, nothing written). Outside the two wrappers and that guard
// it carries no Thread / Home substrate at all; the wrappers write nothing themselves (they call v2).
const MIGRATION_0226 = '0226_cross_topic_knowledge_links_01_analysis_claim_fence_v1.sql';
const MIGRATION_0288 = '0288_intel_semantic_review_01_knowledge_formation_v1.sql';
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4 (0288; a declared re-anchor). 0288's formation command READS,
 * once, the topics already established for the turns a Reading rests on, through the existing reader
 * voice_private.call_attention_turn_threads_v1 (its optional topic association). It writes no Thread or Home row and
 * establishes, names and asks for no topic. That one read is removed here, and it must be there exactly once: any
 * other Thread / Home text in 0288 still fails the assertion below.
 */
function without0288TopicRead(text) {
  const reads = ['SELECT DISTINCT t.thread_id', 'CROSS JOIN LATERAL voice_private.call_attention_turn_threads_v1(x.source_turn_id) t(thread_id)'];
  let out = text;
  for (const read of reads) {
    assert.equal(out.split(read).length, 2, `0288 carries its one topic read exactly once: ${read}`);
    out = out.replace(read, '');
  }
  return out;
}

function without0226Wrappers(text) {
  let rest = text.replace(/\r\n/gu, '\n');
  for (const name of ['server_commit_call_analysis_half_v1', 'server_commit_finalized_exchange_v1']) {
    const head = `CREATE FUNCTION public.${name}(`;
    const start = rest.indexOf(head);
    assert.ok(start >= 0 && rest.indexOf(head, start + 1) < 0, `${MIGRATION_0226} defines ${name} exactly once`);
    const end = rest.indexOf('END;$$;\n', start);
    assert.ok(end > start, `${MIGRATION_0226} ${name} ends`);
    assert.doesNotMatch(rest.slice(start, end), /^\s*(?:INSERT|UPDATE|DELETE)\b/imu, `${MIGRATION_0226} ${name} writes nothing itself`);
    rest = rest.slice(0, start) + rest.slice(end + 'END;$$;\n'.length);
  }
  const guardStart = rest.indexOf('-- 6. POST-GUARD');
  const guardEnd = rest.indexOf('END$$;\n', guardStart);
  assert.ok(guardStart >= 0 && guardEnd > guardStart, `${MIGRATION_0226} carries its post-guard`);
  assert.doesNotMatch(rest.slice(guardStart, guardEnd), /^\s*(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|GRANT|REVOKE)\b/imu, `${MIGRATION_0226}'s post-guard writes nothing`);
  return rest.slice(0, guardStart) + rest.slice(guardEnd + 'END$$;\n'.length);
}
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migration 0252, WP1.6, 2026-12-15; declared): see its use below.
const ISR01_HELD_MIGRATION = '0252_intel_semantic_review_01_held_semantics_v1.sql';
const ISR01_HELD_REPLACED_PHRASE = '(WP2.1 replaces conversational-focus/, thread-lifecycle/, thread-establishment/)';
function withoutIsr01HeldReplacedPhrase(text) {
  assert.equal(text.split(ISR01_HELD_REPLACED_PHRASE).length - 1, 1, `${ISR01_HELD_MIGRATION} names the WP2.1 replaced directories exactly once`);
  assert.match(text, /^--[^\n]*\(WP2\.1 replaces conversational-focus\/, thread-lifecycle\/, thread-establishment\/\)/mu, `${ISR01_HELD_MIGRATION} names them in a comment line`);
  return text.replace(ISR01_HELD_REPLACED_PHRASE, '');
}
function without0222Restatements(text) {
  let rest = text.replace(/\r\n/gu, '\n');
  for (const name of ['commit_finalized_exchange_with_full_semantic_chain_v2', 'commit_conversation_units_call_half_v2']) {
    const head = `CREATE FUNCTION public.${name}(`;
    const start = rest.indexOf(head);
    assert.ok(start >= 0 && rest.indexOf(head, start + 1) < 0, `${MIGRATION_0222} re-states ${name} exactly once`);
    const end = rest.indexOf('END;$$;\n', start);
    assert.ok(end > start, `${MIGRATION_0222} ${name} ends`);
    rest = rest.slice(0, start) + rest.slice(end + 'END;$$;\n'.length);
  }
  const guardStart = rest.indexOf('-- 4. DEPLOY GUARD.');
  const guardEnd = rest.indexOf('END$$;\n', guardStart);
  assert.ok(guardStart >= 0 && guardEnd > guardStart, `${MIGRATION_0222} carries its deploy guard`);
  const guard = rest.slice(guardStart, guardEnd).replace(/--[^\n]*/gu, '');
  assert.doesNotMatch(guard, /^\s*(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|GRANT|REVOKE)\b/imu, `${MIGRATION_0222}'s deploy guard writes nothing`);
  rest = rest.slice(0, guardStart) + rest.slice(guardEnd + 'END$$;\n'.length);
  return rest.replace(/--[^\n]*/gu, '');
}

test('the T-03B2a directory exists, exactly, separate from T-03B1, and is framework-agnostic', () => {
  assert.equal(existsSync(new URL(`${THREAD_DIR}/`, root)), true);
  // T-03B2b1 nests the pure Canonical Home Placement Engine in its own
  // subdirectory, guarded by tests/canonical-home-placement-engine-contract.test.mjs.
  // The T-03B2a files themselves stay exactly these, and this index still
  // exports none of the nested slice.
  const entries = readdirSync(join(rootPath, THREAD_DIR), { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
  const directories = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  // T-03B2b2 adds exactly the durable payload types, the Thread canonicalizer
  // and its suite; that trio is pinned by
  // tests/durable-thread-home-same-sp-substrate-contract.test.mjs, and the
  // T-03B2a files themselves stay exactly these.
  const B2B2_FILES = ['durable-thread-canonicalizer.spec.ts', 'durable-thread-canonicalizer.ts', 'durable-thread-payload.types.ts'];
  // T-03B2b3 adds exactly the production-inert combined B1+B2 runtime, its lazy
  // Thread binding, the deterministic Conversational-Origin mapper and their
  // suites; that set is pinned by
  // tests/thread-runtime-integration-readiness-contract.test.mjs, and the
  // T-03B2a files themselves stay exactly these.
  const B2B3_FILES = [
    'conversation-thread-establishment.service.spec.ts', 'conversation-thread-establishment.service.ts',
    'conversation-thread-runtime-mapper.spec.ts', 'conversation-thread-runtime-mapper.ts',
    'conversation-thread-runtime.repository.spec.ts', 'conversation-thread-runtime.repository.ts',
    'conversation-thread-runtime.types.ts', 'conversational-origin-mapper.spec.ts',
    'conversational-origin-mapper.ts', 'thread-establishment-binding.ts',
  ];
  // INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9) adds exactly the pure reader of the establishing
  // judgement's understanding (a topic's name and its relations) and its suite. It carries no score, threshold, keyword,
  // similarity or timer channel either: the same ban as the semantic surface applies to it.
  const INTEL_RECOVERY_FILES = ['thread-understanding.spec.ts', 'thread-understanding.ts'];
  assert.doesNotMatch(stripComments(read(`${THREAD_DIR}/thread-understanding.ts`)), /score|probab|confidence|weight|importance|\brank|similarity|embedding|cosine|vector|keyword|frequency|threshold|levenshtein|normalize|toLowerCase|setTimeout|setInterval|Date\.now|new Date|elapsed|duration/iu,
    'the understanding reader has no score, threshold, keyword, similarity or timer channel');
  assert.deepEqual(files, [...PRODUCTION_FILES, ...SPEC_FILES, ...B2B2_FILES, ...B2B3_FILES, ...INTEL_RECOVERY_FILES].sort(),
    'the directory holds exactly the T-03B2a production files, their suites, the T-03B2b2 durable boundary and the T-03B2b3 runtime');
  for (const name of [...B2B2_FILES, ...B2B3_FILES]) assert.ok(existsSync(new URL(`${THREAD_DIR}/${name}`, root)));
  assert.doesNotMatch(code['index.ts'], /durable-thread/u, 'the T-03B2a index does not re-export the T-03B2b2 boundary either');
  for (const name of B2B3_FILES) {
    assert.doesNotMatch(code['index.ts'], new RegExp(name.replace(/\.ts$/u, ''), 'u'), 'the T-03B2a index does not re-export the T-03B2b3 runtime either');
  }
  assert.deepEqual(directories, ['home-placement'], 'the only nested slice is T-03B2b1 (canonical Home placement), pinned by its own static contract');
  assert.doesNotMatch(code['index.ts'], /home-placement/u, 'the T-03B2a index does not re-export the nested slice');
  // The T-03B2a semantic surface itself carries no module, controller,
  // repository, binding or migration; the only repository and binding in this
  // directory are the T-03B2b3 runtime pair, and neither is a Nest provider.
  assert.ok(![...PRODUCTION_FILES, ...SPEC_FILES, ...B2B2_FILES].some((name) => /\.module\.|controller|repository|migration|binding|\.sql$/u.test(name)),
    'no T-03B2a module, controller, repository, binding or migration file exists here');
  assert.deepEqual(files.filter((name) => /\.module\.|controller|migration|\.sql$/u.test(name)), []);
  assert.deepEqual(files.filter((name) => /repository|binding/u.test(name)).sort(),
    ['conversation-thread-runtime.repository.spec.ts', 'conversation-thread-runtime.repository.ts', 'thread-establishment-binding.ts'],
    'exactly the T-03B2b3 runtime repository and lazy binding, and nothing else');
  for (const [name, text] of Object.entries(code)) {
    assert.doesNotMatch(text, /@Injectable\(|@Module\(|@Controller\(|@Inject\(|@Global\(|@Get\(|@Post\(|@UseGuards\(/u, `${name} carries no Nest decorator`);
    assert.doesNotMatch(text, /from '@nestjs\//u, `${name} imports nothing from Nest`);
  }
  // The B1 directory is untouched by this slice: T-03B1 stays frozen authority.
  const b1Files = listFiles(join(rootPath, FOCUS_DIR)).map((file) => relative(file, join(rootPath, FOCUS_DIR)));
  assert.ok(!b1Files.some((name) => /thread/iu.test(name)), 'no Thread file was added to the B1 directory');
  for (const file of b1Files) {
    assert.doesNotMatch(stripComments(read(`${FOCUS_DIR}/${file}`)), /thread-establishment|ThreadEstablishment|TE-0[1-3]/u, `${file} knows nothing of T-03B2a`);
  }
});

test('the frozen promotion vocabulary is exactly TE-01 / TE-02 / TE-03, two decisions, three engineering reasons', () => {
  assert.deepEqual(vocabulary('THREAD_ESTABLISHMENT_PATHS'), ['TE-01', 'TE-02', 'TE-03']);
  assert.deepEqual(vocabulary('THREAD_ESTABLISHMENT_DECISIONS'), ['NO_ESTABLISHMENT', 'ESTABLISH_THREAD']);
  assert.deepEqual(vocabulary('NO_ESTABLISHMENT_REASONS'), ['NO_INDEPENDENT_FOCUS', 'ALREADY_ESTABLISHED', 'NO_PROMOTION_PATH_PROVEN']);
  assert.deepEqual(vocabulary('FOCUS_BEARING_ATTENTION_KINDS'), ['START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS']);
  assert.deepEqual(vocabulary('ATTRIBUTED_CLAIM_FRAMES'), ['REPORTED_SPEECH', 'DIRECT_QUOTATION']);
  // No fourth path, no wider Product taxonomy, anywhere in executable code.
  assert.doesNotMatch(allCode, /TE-0[4-9]|TE-[1-9]\d|'TE-0[1-3][a-z]'/u, 'no path beyond the three frozen ones');
  assert.doesNotMatch(allCode, /PARTIAL_ESTABLISHMENT|PROVISIONAL|CANDIDATE_THREAD|WEAK_|STRONG_|LIKELY|MAYBE/u, 'no graded or provisional decision');
  // The provider schema uses those same vocabularies as enums, and nothing wider.
  assert.match(adapter, /enum: \[\.\.\.THREAD_ESTABLISHMENT_DECISIONS\]/u);
  assert.match(adapter, /enum: \[\.\.\.THREAD_ESTABLISHMENT_PATHS\]/u);
  assert.doesNotMatch(adapter, /enum: \[\s*'/u, 'no ad-hoc enum literal exists in the schema');
  // The B1 attention vocabulary is consumed, never re-declared.
  assert.doesNotMatch(allCode, /export const ATTENTION_KINDS|export const ATTENTION_REASONS|export const CLAIM_FRAMES/u);
  assert.match(evaluator, /ATTENTION_REASONS_BY_KIND\[/u, 'history reasons are checked against the frozen per-kind vocabulary');
});

test('no score, probability, threshold, frequency, similarity or timer channel exists (THR-07/THR-22)', () => {
  assert.doesNotMatch(semanticCode, /score|probab|confidence|weight|importance|\brank|similarity|embedding|cosine|vector|keyword|frequency|threshold|levenshtein|normalize|toLowerCase|setTimeout|setInterval|Date\.now|new Date|elapsed|duration/iu);
  // The only numeric comparisons on evidence are the semantic minima "multiple"
  // (two distinct CUs, one prior CU) - never a higher fixed count.
  assert.match(validator, /if \(orderedEvidence\.length < 2 \|\| priorEvidence\.length < 1\) return reject\('INSUFFICIENT_SUSTAINED_EVIDENCE'\);/u);
  assert.match(validator, /if \(priorEvidence\.length < 1\) return reject\('RECURRENCE_NOT_PROVEN'\);/u);
  assert.doesNotMatch(validator, /(?:length|size)\s*(?:>=|>|<|<=)\s*[3-9]\b/u, 'no count threshold above the semantic minimum');
  assert.doesNotMatch(validator, /(?:length|size)\s*(?:>=|>)\s*2\b/u, 'the minimum is expressed as a rejection below two, never as a promotion at or above a count');
  assert.doesNotMatch(allCode, /MIN_[A-Z_]*(?:COUNT|MENTIONS|REPETITIONS|EVIDENCE)|MAX_[A-Z_]*(?:SCORE|WEIGHT)/u);
  // The result and request types carry no score-like or analytical field.
  assert.doesNotMatch(types, /score|confidence|rank|importance|weight|readingCount|unknownCount|evidenceCount|questionCount|hypothesis|timestamp|createdAt|elapsed/iu);
  assert.doesNotMatch(providerTypes, /score|confidence|rank|importance|weight|readingCount|unknownCount|evidenceCount|questionCount|hypothesis|timestamp|createdAt|elapsed|similarity|embedding/iu);
});

test('no Thread id allocator, UUID namespace, Home / spatial output, SP, LF, lifecycle or Reading binding exists (task §0/§3)', () => {
  for (const forbidden of ['randomUUID', 'uuidV5', 'uuid-v5', 'createHash', 'node:crypto', 'NAMESPACE', 'threadId', 'thread_id', 'ThreadId', 'ThreadEstablished', 'THREAD_ESTABLISHED',
    'homeAnchor', 'home_anchor', 'HomeAnchor', 'canonicalSpatial', 'canonical_spatial', 'spatial', 'territory', 'neighborhood', 'placement', 'parentThread', 'originHierarchy',
    'angle', 'distance', 'region', 'coordinate',
    'sessionPosition', 'session_position', 'sameSpEventSequence', 'same_sp_event_sequence', 'liveHead', 'live_head',
    'LIVE_FOCUS', 'liveFocus', 'LiveFocus', 'effectiveLF', 'lifecycle', 'Lifecycle', 'Dormant', 'DORMANT', 'Reopen', 'REOPEN', 'Reading', 'reading_id', 'readingId',
    'knowledgeFrontier', 'timeline', 'Timeline', 'projection', 'WORLD_ANCHOR', 'camera', 'MapState', 'WebSocket', 'EventSource', 'Sse']) {
    assert.equal(allCode.includes(forbidden), false, `the T-03B2a boundary must not contain ${forbidden}`);
  }
  assert.doesNotMatch(allCode, /\bx:\s|\by:\s/u, 'no coordinate literal is authored');
  // The prepared result names the B1 focus identity and nothing durable of its own.
  assert.match(types, /readonly emergingFocusId: string \| null;\s*readonly decision: ThreadEstablishmentDecision;\s*readonly path: ThreadEstablishmentPath \| null;\s*readonly noEstablishmentReason: NoEstablishmentReason \| null;\s*readonly evidenceCuIds: readonly string\[\];\s*readonly explicitSelectionGrounding: MappedAnchor \| null;\s*readonly provenance: ThreadEstablishmentProvenance;\s*\}/u);
  // Prior canonical Thread truth reaches this slice as focus-id MEMBERSHIP only.
  assert.match(types, /readonly priorCus: readonly PriorCuContext\[\];\s*readonly focusAttentionHistory: readonly FocusAttentionHistoryEntry\[\];\s*readonly establishedFocusIds: readonly string\[\];\s*\}/u);
  // Stable identity is recognized by SHAPE only; the pattern derives nothing.
  assert.match(types, /export const STABLE_FOCUS_ID_PATTERN = \/\^\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[1-5\]\[0-9a-f\]\{3\}-\[89ab\]\[0-9a-f\]\{3\}-\[0-9a-f\]\{12\}\$\/u;/u);
  assert.doesNotMatch(allCode, /prepared:|PREPARED_ID_PREFIX/u, 'no prepared identity is minted or accepted as a target');
});

test('no database, Supabase, Nest, runtime, mobile or B1 runtime import; only the pure B1 types and the T-03A1 anchor helper', () => {
  for (const forbidden of ['serviceApi', 'dataApi', 'SupabaseClient', '.rpc(', '.rpc<', "from 'pg'", 'INSERT INTO', 'UPDATE ', 'CREATE TABLE', 'fs.', 'writeFile', 'readFile',
    '@andeel/runtime', 'apps/mobile', 'react-native', 'expo-router', 'ConversationService', 'ConversationModule', 'ConversationFocusEstablishmentService', 'ConversationFocusRuntimeRepository',
    'ConversationalFocusEvaluatorService', 'FocusResolutionProvider', 'validateFocusResolutionProposal', 'canonicalizePreparedFocusSequence', 'mapFocusAnchor', 'Repository', 'accessToken', 'process.env.']) {
    assert.equal(allCode.includes(forbidden), false, `the T-03B2a boundary must not contain ${forbidden}`);
  }
  for (const [name, text] of Object.entries(code)) {
    for (const match of text.matchAll(/from\s+'([^']+)'/gu)) {
      const specifier = match[1];
      if (specifier.startsWith('./')) continue;
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the provider-neutral structured-brain seam (the adapter) and the ONE role loader (the config) replace
      // the DeepSeek client; no file of the directory names a provider.
      assert.ok(
        specifier === '../model-router/structured-brain-client' ||
          specifier === '../model-router/brain-provider' ||
          specifier === '../conversation-unit/cu-anchor-mapper' ||
          specifier === '../conversational-focus/conversational-focus.types' ||
          specifier === '../conversational-focus/durable-focus-payload.types' ||
          // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): the
          // pure, CPU-only sensitive-inference check (no I/O, no provider, no database) that the adapter's instruction and the
          // name normaliser (thread-understanding.ts) share; nothing else of the boundary changes.
          specifier === '../cognition/sensitive-inference',
        `${name} imports ${specifier}; only ./*, the structured-brain seam (adapter) and role loader (config), the pure T-03A1 anchor helper and the two B1 type modules are allowed`,
      );
      if (specifier === '../model-router/structured-brain-client') assert.equal(name, 'brain-thread-establishment.provider.ts', `only the adapter reaches the structured-brain seam (${name})`);
      if (specifier === '../model-router/brain-provider') assert.equal(name, 'thread-establishment-provider.config.ts', `only the configuration reaches the role loader (${name})`);
    }
    assert.doesNotMatch(text, /require\(/u, `${name} uses no require()`);
    assert.doesNotMatch(text, /\bimport\(/u, `${name} uses no dynamic import()`);
  }
  // The anchor helper is used for exact mapping and code-point length only.
  assert.match(validator, /import \{ mapAnchorsToSpans \} from '\.\.\/conversation-unit\/cu-anchor-mapper';/u);
  assert.match(validator, /mapAnchorsToSpans\(text, \[anchor\], 0\)/u, 'the selection anchor maps through the T-03A1 exact code-point mapper, alone, frontier 0');
  assert.doesNotMatch(validator, /\.indexOf\(|\.search\(|new RegExp|\.match\(/u, 'no string-index or pattern shortcut beside the code-point mapper');
});

test('nothing reaches the slice: not ConversationModule, ConversationService, AppModule, the T-03A2 or B1 runtime, scripts, database or mobile', () => {
  const referencing = listFiles(join(rootPath, 'apps/api/src'))
    .map((file) => relative(file))
    .filter((file) => !file.startsWith(`${THREAD_DIR}/`))
    // T-03B3 (thread-lifecycle, production-inert) RUNS this frozen evaluator
    // exactly as T-03B2b3's runtime does; it is pinned separately just below.
    .filter((file) => !file.startsWith('apps/api/src/thread-lifecycle/'))
    // T-03D (live-focus) is the FINAL, LIVE chain: it RUNS this frozen evaluator
    // through the same seams T-03B3's runtime uses, and ConversationModule
    // registers the lazy Thread binding FACTORY for it (never a provider, never
    // the evaluator, never the validator). Both are pinned by the T-03D contract.
    .filter((file) => !file.startsWith('apps/api/src/live-focus/'))
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the ONE brain role table (model-router/brain-provider.ts) and its spec NAME the role
    // THREAD_ESTABLISHMENT (its reasoning effort and environment prefix); they import nothing of the directory, which is asserted below.
    .filter((file) => !/^apps\/api\/src\/model-router\/brain-provider(?:\.spec)?\.ts$/u.test(file))
    .filter((file) => /thread-establishment|ThreadEstablishment|validateThreadEstablishmentProposal|THREAD_ESTABLISHMENT/u.test(stripComments(read(file))));
  assert.doesNotMatch(stripComments(read('apps/api/src/model-router/brain-provider.ts')), /thread-establishment|ThreadEstablishment|validateThreadEstablishmentProposal/u, 'the role table names the role, never the directory');
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migration 0249, DEC-11 "prevented at once" includes caches, 2026-12-15; a
  // declared re-anchor): the API in-process cache census spec (cognition/in-process-cache.census.spec.ts) NAMES the home
  // placement engine's one class-level Map by its path, as a string, so that a new cache fails the census until reviewed.
  // It imports nothing of the directory and constructs nothing of it, which is asserted below.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (the PO's Final Decisions & G2 Closure Directions §2, 2026-12-15;
  // a declared re-anchor): the sensitive-inference spec's importer census (cognition/sensitive-inference.spec.ts) NAMES the
  // two knowledge writers of this directory that import the check, by path, as strings, so that a new importer (a reply
  // writer above all) fails the census. It imports nothing of the directory and constructs nothing of it (asserted below).
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (WP2.1, 2026-12-17; a declared re-anchor; was: ['apps/api/src/cognition/in-process-cache.census.spec.ts', 'apps/api/src/cognition/sensitive-inference.spec.ts', 'apps/api/src/conversation/conversation-temporal.controller.spec.ts', 'apps/api/src/conversation/conversation.module.ts']):
  // the unified interpretation consumes the frozen B2 TYPE authorities (the establishment paths, the provider INTERFACE types, the topic-relation vocabulary), read-only: its judges answer the frozen evaluator through the frozen provider seam and never run the validator or the canonicalizer. Its judges spec derives an expected id in memory (a test file).
  // The files are named exactly, so a further referencer still fails here; what they may reach is asserted just below.
  const ISR01_STAGE2_REFERENCERS = ['apps/api/src/interpretation/brain-interpretation.provider.ts', 'apps/api/src/interpretation/interpretation-judges.spec.ts', 'apps/api/src/interpretation/interpretation-judges.ts', 'apps/api/src/interpretation/interpretation-request-builder.ts', 'apps/api/src/interpretation/interpretation-runtime.ts', 'apps/api/src/interpretation/interpretation-validator.ts', 'apps/api/src/interpretation/interpretation.types.ts'];
  assert.deepEqual(referencing, ['apps/api/src/cognition/in-process-cache.census.spec.ts', 'apps/api/src/cognition/sensitive-inference.spec.ts', 'apps/api/src/conversation/conversation-temporal.controller.spec.ts', 'apps/api/src/conversation/conversation.module.ts', ...ISR01_STAGE2_REFERENCERS].sort(),
    'only the FINAL-chain wiring in ConversationModule (and the bootstrap spec that proves its factory symbols, the 0249 cache census and the G2 sensitive-inference importer census, which name paths) references the directory');
  for (const file of ISR01_STAGE2_REFERENCERS.filter((file) => !file.endsWith('.spec.ts'))) {
    const imported = [...stripComments(read(file)).matchAll(/from\s+'(?:\.\.\/)+thread-establishment\/([^']+)'/gu)].map((match) => match[1]);
    assert.ok(imported.every((module) => ['thread-establishment.types', 'thread-establishment-provider.types', 'thread-understanding'].includes(module)), `${file} imports only the pure type / interface / mapper modules of the directory`);
    assert.doesNotMatch(stripComments(read(file)), /validateThreadEstablishmentProposal|durable-thread|canonicalizePreparedThreadSequence/u, `${file} never names the frozen runtime, evaluator, validator, canonicalizer or writer`);
  }
  assert.doesNotMatch(stripComments(read('apps/api/src/cognition/sensitive-inference.spec.ts')), /from\s+'[^']*thread-establishment[^']*'|require\([^)]*thread-establishment|ThreadEstablishment|validateThreadEstablishmentProposal/u,
    'the G2 importer census names paths only: it imports nothing of the directory and names no evaluator, provider or validator');
  assert.doesNotMatch(stripComments(read('apps/api/src/cognition/in-process-cache.census.spec.ts')), /from\s+'[^']*thread-establishment[^']*'|require\([^)]*thread-establishment|ThreadEstablishment|validateThreadEstablishmentProposal/u,
    'the 0249 cache census names a path only: it imports nothing of the directory and names no evaluator, provider or validator');
  assert.doesNotMatch(stripComments(read('apps/api/src/conversation/conversation-temporal.controller.spec.ts')), /thread-establishment|ThreadEstablishmentEvaluatorService|validateThreadEstablishmentProposal/u,
    'the bootstrap spec names the factory symbol only, never the evaluator');
  assert.doesNotMatch(stripComments(read('apps/api/src/conversation/conversation.module.ts')), /ThreadEstablishmentEvaluatorService|validateThreadEstablishmentProposal|DeepSeekThreadEstablishmentProvider|thread-establishment-evaluator|thread-establishment-validator/u,
    'ConversationModule registers a binding factory, never the evaluator, a provider adapter or the validator');
  // T-03B3's production-inert FINAL Thread-layer runtime (thread-lifecycle)
  // RUNS this frozen evaluator through the same seams T-03B2b3 uses. It may
  // import the listed T-03B2a / T-03B2b2 / T-03B2b3 pieces and nothing else:
  // never the validator, never a provider adapter, never a production binding.
  const B3_ALLOWED_THREAD_IMPORTS = new Set([
    '../thread-establishment/thread-establishment.types',
    '../thread-establishment/thread-establishment-provider.types',
    '../thread-establishment/thread-establishment-provider.config',
    '../thread-establishment/thread-establishment-binding',
    '../thread-establishment/thread-establishment-evaluator.service',
    '../thread-establishment/durable-thread-payload.types',
    '../thread-establishment/durable-thread-canonicalizer',
    '../thread-establishment/conversation-thread-establishment.service',
    '../thread-establishment/conversation-thread-runtime.types',
    '../thread-establishment/conversation-thread-runtime-mapper',
    '../thread-establishment/conversational-origin-mapper',
    // INTEL-RECOVERY-01 completion round (C1 / C2): the request-local refs of the person's known topics.
    '../thread-establishment/thread-understanding',
  ]);
  const lifecycleFiles = listFiles(join(rootPath, 'apps/api/src/thread-lifecycle')).map((file) => relative(file));
  assert.ok(lifecycleFiles.length > 0, 'the T-03B3 directory exists');
  for (const file of lifecycleFiles) {
    const source = read(file);
    for (const match of source.matchAll(/from\s+'([^']*thread-establishment[^']*)'/gu)) {
      assert.ok(B3_ALLOWED_THREAD_IMPORTS.has(match[1]), `${file} may import only the listed T-03B2 pieces; found ${match[1]}`);
    }
    assert.doesNotMatch(stripComments(source), /validateThreadEstablishmentProposal|DeepSeekThreadEstablishmentProvider|FakeThreadEstablishmentProvider/u, `${file} never reaches the T-03B2a validator or provider adapters`);
    if (!file.endsWith('.spec.ts')) assert.doesNotMatch(stripComments(source), /deepSeekThreadEstablishmentBinding/u, `${file} constructs no production T-03B2a binding of its own`);
  }
  // T-03D wires the FINAL chain in ConversationModule (the lazy Thread binding
  // FACTORY only) and calls it from ConversationService; neither reaches the
  // evaluator, the validator, a provider adapter or a promotion path itself.
  for (const [name, text] of [['ConversationModule', conversationModule], ['ConversationService', conversationService]]) {
    assert.doesNotMatch(stripComments(text), /ThreadEstablishmentEvaluatorService|validateThreadEstablishmentProposal|DeepSeekThreadEstablishmentProvider|thread-establishment-evaluator|thread-establishment-validator|TE-0[1-3]/u, `${name} never reaches the T-03B2a evaluator directly`);
  }
  assert.doesNotMatch(stripComments(conversationService), /thread-establishment|ThreadEstablishment|THREAD_ESTABLISHMENT/u, 'ConversationService is untouched by T-03B2a');
  for (const [name, text] of [['AppModule', appModule], ['the T-03A2 establishment service', establishment], ['the T-03B1b2 focus establishment service', focusEstablishment]]) {
    assert.doesNotMatch(stripComments(text), /thread-establishment|ThreadEstablishment|THREAD_ESTABLISHMENT|TE-0[1-3]/u, `${name} is untouched by T-03B2a`);
  }
  // T-03B2b2 owns the DURABLE side of T-03B2: migration 0068, its verifier and
  // its database contract. They are the only files under database/ that may
  // name a Thread establishment, and they never import this evaluator.
  //
  // T-03B2b3 owns the READ / AUDIT side: migration 0069, its verifier and its
  // database contract read that substrate through the ONE 0068 completeness
  // authority and likewise never import this evaluator.
  const B2B2_DATABASE_FILES = [
    'database/migrations/0068_durable_thread_home_same_sp_substrate_v1.sql',
    'database/verify-migration-0068.mjs',
    'database/tests/durable-thread-home-same-sp-substrate-v1.test.mjs',
    'database/migrations/0069_thread_runtime_integration_readiness_v1.sql',
    'database/verify-migration-0069.mjs',
    'database/tests/thread-runtime-integration-readiness-v1.test.mjs',
    // T-03B3 owns the FINAL Thread layer: migration 0070, its verifier and its
    // database contract CALL the frozen 0068 gates and never import this evaluator.
    'database/migrations/0070_thread_lifecycle_cross_session_continuity_v1.sql',
    'database/verify-migration-0070.mjs',
    'database/tests/thread-lifecycle-cross-session-continuity-v1.test.mjs',
    // T-03D owns the FINAL chain + cutover: migration 0071, its verifier and its
    // database contract CALL the frozen 0068 / 0070 gates and never import this evaluator.
    'database/migrations/0071_effective_live_focus_final_semantic_chain_cutover_v1.sql',
    'database/verify-migration-0071.mjs',
    'database/tests/effective-live-focus-final-semantic-chain-cutover-v1.test.mjs',
    // T-03C owns the historical coverage / projection / disclosure: migration 0072
    // READS the frozen Thread substrate (established_sp, the ONE Home, the 0070
    // lifecycle) to project it at TC, its verifier drives the FINAL 0071 coordinator
    // with the frozen TE-01 provenance exactly as the 0071 verifier does, and none
    // of them imports this evaluator.
    'database/migrations/0072_historical_coverage_projection_disclosure_v1.sql',
    'database/verify-migration-0072.mjs',
    'database/tests/historical-projection-v1.test.mjs',
    // S7-03 RE-ANCHOR (2026-10-19): the Replay composite's proof world drives the FINAL 0071 coordinator with the frozen
    // TE-01 provenance exactly as the 0072 verifier does (to build a real history for the 0169 reads), and never imports
    // this evaluator.
    'database/replay-composite-proof-world.mjs',
    // S8B-02 RE-ANCHOR (2026-10-30): the Voice Foundation verifier commits a voice turn through the FINAL 0071 coordinator
    // with the frozen TE-01 provenance exactly as the 0072 verifier does, and never imports this evaluator.
    'database/verify-migration-0183.mjs',
    // S8B-05 CP3 RE-ANCHOR (2026-11-02): the live call half verifier commits call halves and pre-call exchanges through the
    // half and the FINAL 0071 coordinators with the frozen TE-01 provenance exactly as the 0072 verifier does, and never
    // imports this evaluator.
    'database/verify-migration-0191.mjs',
    // INTEL-04 RE-ANCHOR (2026-11-04): the 0194 verifier commits exchanges through 0070's own coordinator with the frozen
    // TE-01 provenance exactly as the 0070 verifier does, and never imports this evaluator.
    'database/verify-migration-0194.mjs',
    // S8B-07 RB-2 / S1 RE-ANCHOR (2026-11-23, PO authorization "RB-2/S1 ONLY"): the 0201 verifier commits real exchanges
    // through the FINAL 0071 coordinator with the frozen TE-01 provenance exactly as the 0191 verifier does (to prove the
    // semantic commit instants against the real multi-UPDATE transaction), and never imports this evaluator.
    'database/verify-migration-0201.mjs',
    // CROSS-TOPIC-KNOWLEDGE-LINKS-01 RE-ANCHOR (0220, 2026-12-05; declared): the 0220 verifier commits real call halves and
    // exchanges through the half and the FINAL 0071 coordinators with the frozen TE-01 provenance exactly as the 0191
    // verifier does (to prove the readiness frontier against real committed history), and never imports this evaluator.
    'database/verify-migration-0220.mjs',
    // CROSS-TOPIC-KNOWLEDGE-LINKS-01 RE-ANCHOR (0221, 2026-12-05; declared): the 0221 verifier commits real call halves and
    // exchanges through the half and the FINAL 0071 coordinators with the frozen TE-01 provenance exactly as the 0220
    // verifier does (to prove call-less recovery ordering against real committed history), and never imports this evaluator.
    'database/verify-migration-0221.mjs',
    // CROSS-TOPIC-KNOWLEDGE-LINKS-01 RE-ANCHOR (0222, Addendum D, 2026-12-05; declared): the 0222 verifier commits real call
    // halves and exchanges through the v2 half and FINAL coordinators (and v1 as their owner) with the frozen TE-01
    // provenance exactly as the 0221 verifier does (to prove exact-input revalidation against real committed history), and
    // never imports this evaluator.
    'database/verify-migration-0222.mjs',
    // CROSS-TOPIC-KNOWLEDGE-LINKS-01 RE-ANCHOR (QAN-BL-INTEL-13 integrity verifier, 2026-12-05; declared): the S1-S8
    // composition verifier establishes real exchanges through the 0222 v2 FINAL coordinator with the frozen TE-01 provenance
    // exactly as the 0221 / 0222 verifiers do (to prove attribution, ownership, Same-SP and history against real committed
    // turns), and never imports this evaluator.
    'database/verify-ctkl-01-aea-integrity.mjs',
    // CROSS-TOPIC-KNOWLEDGE-LINKS-01 RE-ANCHOR (0226, Task 6 workstream B, 2026-12-06; declared): the 0226 verifier commits
    // real exchanges through 0226's fenced FINAL command (and so the v2 coordinator) with the frozen TE-01 provenance exactly
    // as the 0222 verifier does (to prove the claim fence, the heartbeat and the head of order against real committed
    // history), and never imports this evaluator.
    'database/verify-migration-0226.mjs',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (0236 / 0238 / 0239 / 0252, 2026-12-15; a declared re-anchor): the
    // verifiers of the immediate-exclusion fences (0236), evidence ownership (0238), unit hearing confidence (0239) and the
    // held semantics (0252) commit real exchanges through 0226's fenced FINAL command with the frozen TE-01 provenance
    // exactly as the 0226 verifier does (to prove that the fences refuse or admit a real commit), and never import this
    // evaluator.
    'database/verify-migration-0236.mjs',
    'database/verify-migration-0238.mjs',
    'database/verify-migration-0239.mjs',
    'database/verify-migration-0252.mjs',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (0270, 2026-12-17; a declared re-anchor): the 0270 verifier commits
    // real exchanges through 0226's fenced FINAL command and through 0270's wrapper of it, with the frozen TE-01 provenance
    // exactly as the 0252 verifier does (to prove what the interpretation writer may and may not write), and never
    // imports this evaluator.
    'database/verify-migration-0270.mjs',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (0271, 2026-12-17; a declared re-anchor): the 0271 verifier commits
    // one real exchange through 0270's wrapper of 0226's fenced FINAL command, with the frozen TE-01 provenance exactly as
    // the 0270 verifier does (to prove a mode change between the wrapper's test and the fence lets nothing land), and never
    // imports this evaluator.
    'database/verify-migration-0271.mjs',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 corrective completion (0272, 2026-12-18; a declared re-anchor):
    // the 0272 verifier commits real exchanges through 0270's wrapper of 0226's fenced FINAL command, with the frozen TE-01
    // provenance exactly as the 0270 / 0271 verifiers do (to prove the prompt-identity guard on a real commit), and never
    // imports this evaluator.
    'database/verify-migration-0272.mjs',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 targeted semantic correction (0274 / 0275, 2026-12-18; a declared
    // re-anchor): the 0274 and 0275 verifiers build the same synthetic Thread fixtures as 0272's and never import this evaluator.
    'database/verify-migration-0274.mjs',
    'database/verify-migration-0275.mjs',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 Final Concurrency Integrity Correction (0278 V2, 2026-12-19; a
    // declared re-anchor): the 0278 verifier commits one real exchange through 0270's wrapper with the frozen TE-01
    // provenance, exactly as the 0272 verifier does (to prove the stale identity refusal on a real commit), and never imports
    // this evaluator.
    'database/verify-migration-0278.mjs',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (0253, WP1.1, 2026-12-15; declared): the 0253 semantic world copies the
    // frozen T-03D Session 1 history verbatim as a factory and commits it through the FINAL 0071 coordinator with the frozen
    // TE-01 provenance, exactly as replay-composite-proof-world.mjs does, and never imports this evaluator.
    'database/isr-01-0253-semantic-world.mjs',
    // RE-ANCHORED by R3 WP4-B (0329; declared): the definitions 0329 replaced, kept only for its verifier to run beside the new ones; they check the same frozen gates in SQL.
    'database/r3-0329-before.sql',
  ];
  for (const file of [...listFiles(join(rootPath, 'apps/api/scripts')), ...listFiles(join(rootPath, 'apps/mobile/src')), ...listFiles(join(rootPath, 'database'))].map((f) => relative(f))) {
    if (B2B2_DATABASE_FILES.includes(file)) {
      assert.doesNotMatch(read(file), /ThreadEstablishmentEvaluatorService|validateThreadEstablishmentProposal|PreparedThreadEstablishmentResult|ThreadEstablishmentRejectedError/u,
        `${file} re-proves the frozen gates in SQL and never imports the evaluator`);
      continue;
    }
    const text = file === `database/migrations/${VOICE_MIGRATION}` ? withoutVoiceRecreations(read(file))
      : file === `database/migrations/${MIGRATION_0191}` ? withoutLiveCallRecreations(read(file))
        // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0222; declared): its header cites the provider types file it read
        // (thread-establishment-provider.types.ts) as evidence; outside its re-statements, guard and comments it names nothing.
        : file === `database/migrations/${MIGRATION_0222}` ? without0222Restatements(read(file))
          // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migration 0252, WP1.6 held semantics, 2026-12-15; a declared
          // re-anchor): its header names, in one comment line, the API directories the contract's WP2.1 replaces (§6.2 /
          // §7.1 "Replaced" column), this one among them. That exact phrase is removed, and it must be there exactly once;
          // outside it 0252 names nothing of the evaluator.
          : file === `database/migrations/${ISR01_HELD_MIGRATION}` ? withoutIsr01HeldReplacedPhrase(read(file)) : read(file);
    assert.doesNotMatch(text, /thread-establishment|ThreadEstablishment|THREAD_ESTABLISHMENT/u, `${file} does not reach the evaluator`);
  }
});

test('T-03B2a itself shipped no migration, no Thread row, no service_role grant and no verifier; the durable substrate is T-03B2b2 alone', () => {
  const migrations = readdirSync(join(rootPath, 'database/migrations')).filter((name) => name.endsWith('.sql')).sort();
  const B2B2_MIGRATION = '0068_durable_thread_home_same_sp_substrate_v1.sql';
  const B2B3_MIGRATION = '0069_thread_runtime_integration_readiness_v1.sql';
  // (T-03B3 added 0070, the FINAL Thread-layer substrate - Session-local
  // lifecycle and cross-Session continuity over the SAME canonical Thread -
  // which CALLS the frozen 0068 gates; it is pinned by
  // tests/thread-lifecycle-cross-session-continuity-contract.test.mjs.)
  const B3_MIGRATION = '0070_thread_lifecycle_cross_session_continuity_v1.sql';
  // (T-03D added 0071, the effective-LF + FINAL semantic-chain cutover, whose
  // per-Moment writer CALLS the frozen 0068 / 0070 gates for the Thread layer
  // and creates only the LF substrate; it is pinned by
  // tests/effective-live-focus-final-semantic-chain-cutover-contract.test.mjs.)
  const B3D_MIGRATION = '0071_effective_live_focus_final_semantic_chain_cutover_v1.sql';
  // (COSMOS E-2 corrections, Slice A, 2026-11-20 — PO D-4: 0198 adds a SEPARATE append-only alias ledger and the additive
  // V2 projection; it allocates no Thread, no Home and no lifecycle, replaces nothing and touches no Thread table — it is
  // pinned by database/tests/cosmos-e2-thread-names-v1.test.mjs and is therefore excluded from the substrate census here.)
  const THREAD_NAMES_MIGRATION = '0198_cosmos_e2_thread_names_v1.sql';
  const CURRENT_WORLD_MIGRATION_NAME = '0199_cosmos_e2_current_personal_world_v1.sql';
  assert.deepEqual(migrations.filter((name) => name !== THREAD_NAMES_MIGRATION && name !== CURRENT_WORLD_MIGRATION_NAME && name !== '0200_cosmos_e2_reading_reliance_gate_v1.sql'
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0219, D-CTKL-14): "thread_knowledge" in its name is the topic knowledge
    // READ v2; it allocates no Thread, no Home and no lifecycle (its content is pinned in the census below).
    && name !== '0219_cross_topic_knowledge_links_01_thread_knowledge_keyset_v1.sql' && /thread|home|te0|establishment/iu.test(name)), [B2B2_MIGRATION, B2B3_MIGRATION, B3_MIGRATION],
    'exactly one Thread / Home SUBSTRATE migration exists (T-03B2b2), plus the T-03B2b3 READ / AUDIT migration and the T-03B3 lifecycle / continuity migration, each pinned by its own contract');
  assert.deepEqual([...read(`database/migrations/${B2B3_MIGRATION}`).matchAll(/CREATE TABLE/gu)], [],
    'the T-03B2b3 migration creates no Thread, Home or capture table of its own');
  assert.doesNotMatch(read(`database/migrations/${B3D_MIGRATION}`), /CREATE TABLE public\.(?:conversation_threads|conversation_thread_homes|conversation_thread_establishment|conversation_thread_commit_batches)\b/u,
    'the T-03D migration creates no second Thread / Home substrate');
  // (T-03C added 0072: its Layer-A projection READS conversation_threads and the ONE
  // Home of a known Thread and its history tables reference thread_id; it creates no
  // second Thread / Home substrate and never establishes a Thread; pinned by
  // tests/historical-projection-contract.test.mjs.)
  const C_MIGRATION = '0072_historical_coverage_projection_disclosure_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${C_MIGRATION}`), /CREATE TABLE public\.(?:conversation_threads|conversation_thread_homes|conversation_thread_establishment|conversation_thread_commit_batches)\b|INSERT INTO public\.conversation_threads|INSERT INTO public\.conversation_thread_homes|thread_establish/u,
    'the T-03C migration creates no second Thread / Home substrate and establishes no Thread');
  // RE-ANCHORED by W3-MEGA-S (validation only): the ONE governed Personal-world erasure (W3-PDG-01 §8.3 / §8.6) must
  // name the Thread / Home tables to DELETE the erased account's rows. It is exempt for its DELETE statements alone and
  // must still create, insert into, update, alter or drop no Thread / Home table; the only other occurrence it may carry is
  // its in-place redefinition of 0070's own identity-clock guard (same name). Every other migration keeps the ban.
  const ERASURE_MIGRATION = '0130_personal_privacy_export_account_deletion_v1.sql';
  const erasure = read(`database/migrations/${ERASURE_MIGRATION}`);
  assert.doesNotMatch(erasure, /(?:CREATE|ALTER|DROP)\s+TABLE[^;]*conversation_thread|INSERT\s+INTO\s+public\.conversation_thread|UPDATE\s+public\.conversation_thread/iu,
    'the erasure migration creates, writes or restructures no Thread / Home table');
  assert.doesNotMatch(erasure.replace(/DELETE FROM public\.\w+[^;]*;/gu, '').replace(/CREATE OR REPLACE FUNCTION public\.guard_conversation_world_thread_identity_clock_v1\(\)[\s\S]*?END;\$\$;/u, ''), /thread_id|thread_establish|home_anchor|canonical_spatial|ThreadEstablished|conversation_threads|thread_home/iu,
    'outside its DELETE statements the erasure migration carries no Thread / Home substrate');

  // RE-ANCHORED by PROD-RETRY-01 (validation only): migration 0150 re-creates the 0070 dossier page and the 0071 FINAL
  // coordinator VERBATIM so that their deterministic stale-state refusals carry SQLSTATE PT409, which PostgREST never
  // re-runs, instead of 40001. It is exempt for those two CREATE OR REPLACE statements alone, each of which must be its
  // defining statement with exactly that substitution; outside them it carries no Thread / Home substrate.
  const RETRY_MIGRATION = '0150_data_api_stale_state_non_retryable_sqlstate_v1.sql';
  const statementOf = (text, name) => {
    const start = Math.max(text.indexOf(`CREATE FUNCTION public.${name}(`), text.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`));
    assert.ok(start >= 0, `${name} is created`);
    const open = text.indexOf('AS $$', start) + 'AS $$'.length;
    return text.slice(start, text.indexOf('$$;', open) + '$$;'.length);
  };
  const retry = read(`database/migrations/${RETRY_MIGRATION}`);
  const recreated = [['get_conversation_thread_identity_dossier_page_v1', B3_MIGRATION], ['commit_finalized_exchange_with_full_semantic_chain_v1', B3D_MIGRATION]];
  for (const [name, origin] of recreated) {
    assert.equal(statementOf(retry, name),
      statementOf(read(`database/migrations/${origin}`), name).replace(/^CREATE FUNCTION/u, 'CREATE OR REPLACE FUNCTION').replaceAll("ERRCODE='40001'", "ERRCODE='PT409'"),
      `${RETRY_MIGRATION} re-creates ${name} verbatim apart from its stale-state SQLSTATE`);
  }
  assert.doesNotMatch(recreated.reduce((text, [name]) => text.replace(statementOf(text, name), ''), retry)
    .replaceAll('get_conversation_thread_identity_dossier_page_v1', '').replaceAll('STALE_THREAD_IDENTITY_CONTEXT', ''), /thread_id|thread_establish|home_anchor|canonical_spatial|ThreadEstablished|conversation_threads|thread_home/iu,
    `outside its two verbatim re-creations ${RETRY_MIGRATION} carries no Thread / Home substrate`);
  // RE-ANCHORED by INTEL-04 (QAN-BL-INTEL-04): migration 0194 re-creates the 0070 relation conversation_thread_cu_relation_v1
  // VERBATIM apart from its attention_on predicate (`b.bound_sp <= cu.session_position`, the establishing CU is on its own
  // Thread). It is exempt for that one CREATE OR REPLACE statement, which must be exactly that substitution, and for its
  // self-proof's two predicate literals; outside them it carries no Thread / Home substrate.
  const RELATION_MIGRATION = '0194_intel_04_lifecycle_relation_at_binding_sp_v1.sql';
  const relationFix = read(`database/migrations/${RELATION_MIGRATION}`);
  const relationStatement = statementOf(relationFix, 'conversation_thread_cu_relation_v1');
  assert.equal(relationStatement.replace(/\n *-- INTEL-04 \(0194\)[^\n]*/u, ''),
    statementOf(read(`database/migrations/${B3_MIGRATION}`), 'conversation_thread_cu_relation_v1').replace(/^CREATE FUNCTION/u, 'CREATE OR REPLACE FUNCTION')
      .replace('AND b.emerging_focus_id = att.emerging_focus_id AND b.bound_sp < cu.session_position', 'AND b.emerging_focus_id = att.emerging_focus_id AND b.bound_sp <= cu.session_position'),
    `${RELATION_MIGRATION} re-creates conversation_thread_cu_relation_v1 verbatim apart from its attention_on predicate`);
  assert.doesNotMatch(relationFix.replace(relationStatement, '').replace(/position\('[^']*' IN body\)/gu, ''), /thread_id|thread_establish|home_anchor|canonical_spatial|ThreadEstablished|conversation_threads|thread_home/iu,
    `outside its one verbatim re-creation ${RELATION_MIGRATION} carries no Thread / Home substrate`);
  // RE-ANCHORED by COSMOS E-2 corrections, Slice A (PO decision D-4, 2026-11-20): migration 0198 (the SEPARATE append-only
  // Thread alias ledger and the additive V2 projection) names the canonical Thread table ONLY to reference it (the ledger's
  // foreign key) and to read ownership (`WHERE t.id = … AND t.user_id = caller`); it creates, alters or writes no Thread /
  // Home row and defines no placement. It is exempt on exactly those terms and pinned by its own contract
  // (database/tests/cosmos-e2-thread-names-v1.test.mjs); outside them it carries no Thread / Home substrate.
  const threadNames = read(`database/migrations/${THREAD_NAMES_MIGRATION}`);
  assert.doesNotMatch(threadNames, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_threads\b|INSERT\s+INTO\s+public\.conversation_threads\b|UPDATE\s+public\.conversation_threads\b|conversation_thread_homes|osdap|home_placement|home_anchor|canonical_spatial/iu,
    `${THREAD_NAMES_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  // COSMOS E-2 Slice C (PO D-5, Option U; migration 0199, the user-level CURRENT Personal World) READS the canonical Thread
  // table and the Home table — the caller's own Threads (`WHERE t.user_id = caller`) each JOINed to its committed Home — and
  // nothing else: it creates, alters, writes or deletes no Thread / Home row and defines no placement. It is exempt on exactly
  // those terms and pinned by its own contract (database/tests/cosmos-e2-current-personal-world-v1.test.mjs); outside them it
  // carries no Thread / Home substrate.
  const CURRENT_WORLD_MIGRATION = '0199_cosmos_e2_current_personal_world_v1.sql';
  const currentWorld = read(`database/migrations/${CURRENT_WORLD_MIGRATION}`);
  assert.doesNotMatch(currentWorld, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread(?:s|_homes)\b|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread(?:s|_homes)\b|osdap|home_placement|home_anchor|canonical_spatial/iu,
    `${CURRENT_WORLD_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  assert.equal((currentWorld.match(/conversation_thread_homes/gu) ?? []).length, 1, `${CURRENT_WORLD_MIGRATION} names the Home table exactly once: the read JOIN`);
  assert.match(currentWorld, /JOIN public\.conversation_thread_homes h ON h\.thread_id = t\.id/u, `${CURRENT_WORLD_MIGRATION} reads a committed Home by its Thread`);
  // COSMOS E-2 Reading correction (PO directive "COMPLETE ALL CORRECTIONS BEFORE FINAL CI", 2026-11-21; contract §31.10):
  // migration 0200 REPLACES the V2 projection to gate each Reading through the 0151 reliance core, and re-states 0198's
  // Thread name read VERBATIM — the caller's own Thread (`t.user_id = caller`) and its private alias — and nothing else: it
  // creates, alters, writes or deletes no Thread / Home row, names no Home and defines no placement. It is exempt on exactly
  // those terms and pinned by its own contract (database/tests/cosmos-e2-reading-reliance-gate-v1.test.mjs); outside them it
  // carries no Thread / Home substrate.
  const READING_GATE_MIGRATION = '0200_cosmos_e2_reading_reliance_gate_v1.sql';
  const readingGate = read(`database/migrations/${READING_GATE_MIGRATION}`);
  assert.doesNotMatch(readingGate, /(?:CREATE|ALTER|DROP)\s+TABLE\b|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|osdap|home_placement|home_anchor|canonical_spatial|thread_establish/iu,
    `${READING_GATE_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  assert.equal((readingGate.match(/conversation_threads/gu) ?? []).length, 1, `${READING_GATE_MIGRATION} names the Thread table exactly once: the 0198 ownership read`);
  assert.match(readingGate, /JOIN public\.conversation_threads t ON t\.id = \(e\.value ->> 'id'\)::uuid AND t\.user_id = caller/u,
    `${READING_GATE_MIGRATION} reads the caller's own Thread, as 0198 does`);
  // INTEL-LIVE-01 CP1 (the PO's "INTEL-LIVE-01 — Final PO Execution Authorization", 2026-11-25, D-4): migration 0204, the
  // call's provisional attention, READS the person's own durable Threads by id - an attention event's optional reference is
  // checked against the owner's Thread, settlement reads the Threads a committed turn's units were bound to (the semantic
  // unit results, the focus bindings, the establishing unit), and the evaluator's Thread list re-states 0198's name read
  // (the newest alias, else the grounding wording). It creates, alters, writes or deletes no Thread / Home row, names no
  // Home and defines no placement; it is exempt on exactly those terms and pinned by its own contract
  // (database/tests/live-call-attention-v1.test.mjs).
  const ATTENTION_MIGRATION = '0204_intel_live_01_call_attention_v1.sql';
  const attention = read(`database/migrations/${ATTENTION_MIGRATION}`);
  assert.doesNotMatch(attention, /(?:CREATE|ALTER|DROP)s+TABLEs+public.conversation_thread|(?:INSERTs+INTO|UPDATE|DELETEs+FROM)s+public.conversation_thread|conversation_thread_homes|thread_home|osdap|home_placement|home_anchor|canonical_spatial|thread_establish/iu,
    `${ATTENTION_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  // S8B-07 CP2-B REPLAY-DIST-01 (the PO's "FINAL IMPLEMENTATION AUTHORIZATION", 2026-11-30; 0208; record §23.23, a
  // declared re-anchor): 0208 re-creates 0198's alias command (the per-person naming lock and the alias's Session bound,
  // M-3) and adds the historical-name resolver. Each READS one Thread by id AND owner, and nothing else of the Thread
  // table: it creates, alters, writes or deletes no Thread / Home row, names no Home and defines no placement; its writes
  // are 0198's alias ledger and its own name-evidence relations (keyed by thread_id). Exempt on exactly those terms.
  // RE-ANCHORED by RECOVERY-01 Task 9 v1.1 (D-T9-2, the Product Owner's Corrective & Completion Directive v1.1, 2026-12-07;
  // a declared re-anchor): 0233 grounds a topic the brain named in a reply on the server. Its private resolver READS the
  // person's own Threads by owner - their names (0198's alias ledger and the semantic names) and where each was discussed
  // (the focus bindings, the unit results, the establishing position) - and its ledger keeps the resolved thread_id. It
  // creates, alters, writes or deletes no Thread / Home row, names no Home and defines no placement. Exempt on exactly
  // those terms; pinned by tests/canonical-home-placement-engine-contract.test.mjs and database/verify-migration-0233.mjs.
  const TOPICS_MIGRATION = '0233_recovery_01_task_09_identity_capabilities_adaptation_v1.sql';
  const topics = read(`database/migrations/${TOPICS_MIGRATION}`);
  assert.doesNotMatch(topics, /(?:CREATE|ALTER|DROP)\s+TABLE\s+public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|osdap|home_placement|home_anchor|canonical_spatial|thread_establish|ThreadEstablished/iu,
    `${TOPICS_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  const DIST01_MIGRATION = '0208_s8b_07_replay_dist_01_v1.sql';
  const dist01 = read(`database/migrations/${DIST01_MIGRATION}`);
  assert.doesNotMatch(dist01, /(?:CREATE|ALTER|DROP)\s+TABLE\s+public\.conversation_threads\b|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_threads\b|conversation_thread_homes|thread_home|osdap|home_placement|home_anchor|canonical_spatial|thread_establish|ThreadEstablished/iu,
    `${DIST01_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  assert.equal((dist01.match(/conversation_threads/gu) ?? []).length, 3, `${DIST01_MIGRATION} names the Thread table exactly three times`);
  assert.match(dist01, /FROM public\.conversation_threads t WHERE t\.id = p_thread_id AND t\.user_id = caller/u, `${DIST01_MIGRATION} the alias command reads the caller's own Thread`);
  assert.match(dist01, /FROM public\.conversation_threads t WHERE t\.id = p_thread_id AND t\.user_id = p_user_id/u, `${DIST01_MIGRATION} the resolver reads that person's own Thread`);
  // INTEL-RECOVERY-01 completion round (0210, amendment R-8 / R-9), declared: ANDEEL's understanding of a topic lives in
  // two SEPARATE append-only ledgers keyed by thread_id that REFERENCE the Thread table (three cascading foreign keys) and
  // READ ownership; its name readers are 0199 / 0200 / 0204 / 0208's statements re-stated with one declared edit each
  // (database/verify-migration-0210.mjs T0d), so 0199's read JOIN of the Home is named exactly once. It creates, alters,
  // writes or deletes no Thread / Home row, adds no label or parent column to the Thread and defines no placement.
  const RECOVERY_MIGRATION = '0210_intel_recovery_01_v1.sql';
  const recovery = read(`database/migrations/${RECOVERY_MIGRATION}`);
  assert.doesNotMatch(recovery, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread(?:s|_homes)\b|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread(?:s|_homes)\b|osdap|home_placement|home_anchor|canonical_spatial|thread_establish|ThreadEstablished/iu,
    `${RECOVERY_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  assert.equal((recovery.match(/conversation_thread_homes/gu) ?? []).length, 1, `${RECOVERY_MIGRATION} names the Home table exactly once: 0199's read JOIN`);
  assert.equal((recovery.match(/REFERENCES public\.conversation_threads \(id\) ON DELETE CASCADE/gu) ?? []).length, 3, `${RECOVERY_MIGRATION} its ledgers reference Threads, cascading`);
  // MAP-RECOVERY-01 FIX-2 (0211; the Product Owner's D1, 2026-12-02), declared: owner-scoped READS of 0210's relation
  // ledger (keyed by thread_id / related_thread_id) for the caller's own Threads that have a committed Home, or for the
  // Threads the historical projection disclosed. It names the Thread and the Home table exactly once each (that one read
  // JOIN), and creates, alters, writes or deletes no row of any table, establishes no Thread and defines no placement.
  const RELATIONS_READ_MIGRATION = '0211_map_recovery_01_v1.sql';
  const relationsRead = read(`database/migrations/${RELATIONS_READ_MIGRATION}`);
  assert.doesNotMatch(relationsRead, /(?:CREATE|ALTER|DROP)\s+TABLE|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.|REFERENCES|thread_establish|ThreadEstablished|home_anchor|canonical_spatial|osdap|home_placement/iu,
    `${RELATIONS_READ_MIGRATION} writes or restructures no table, establishes no Thread and computes no placement`);
  assert.equal((relationsRead.match(/conversation_threads\b/gu) ?? []).length, 1, `${RELATIONS_READ_MIGRATION} names the Thread table exactly once`);
  assert.equal((relationsRead.match(/conversation_thread_homes/gu) ?? []).length, 1, `${RELATIONS_READ_MIGRATION} names the Home table exactly once`);
  assert.match(relationsRead, /FROM public\.server_read_thread_relations_v1\(/u, `${RELATIONS_READ_MIGRATION} reads the relations through 0210's own reader`);
  // SEMANTIC-ZOOM-RICHNESS-01 (0212; the Product Owner's CP-1 / CP-2 execution authorization, 2026-12-03), declared: E-B
  // lists the caller's own conversations in which one of their own topics grew - a focus binding, a unit result or the
  // topic's establishment - so 0212 names the Thread table exactly once, in that one read of the establishment, and reads
  // each binding by its Thread id. It creates, alters, writes or deletes no Thread / Home row, references nothing, names no
  // Home and defines no placement.
  const ZOOM_MIGRATION = '0212_semantic_zoom_richness_01_v1.sql';
  const zoomSql = read(`database/migrations/${ZOOM_MIGRATION}`);
  assert.doesNotMatch(zoomSql, /(?:CREATE|ALTER|DROP)\s+TABLE|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.|REFERENCES|thread_establish|ThreadEstablished|thread_home|home_anchor|canonical_spatial|osdap|home_placement/iu,
    `${ZOOM_MIGRATION} writes or restructures no table, establishes no Thread, names no Home and computes no placement`);
  assert.equal((zoomSql.match(/conversation_threads\b/gu) ?? []).length, 1, `${ZOOM_MIGRATION} names the Thread table exactly once`);
  assert.match(zoomSql, /SELECT t\.established_session_id, t\.established_sp FROM public\.conversation_threads t\s+WHERE t\.id = p_thread_id AND t\.user_id = caller/u,
    `${ZOOM_MIGRATION} reads only the caller's own Thread's establishment`);
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-1 (0213; the Product Owner's Final Decisions, 2026-12-03), declared: it ALTERs only
  // 0210's relation ledger (the disclosure anchor columns), redefines 0210's writer / reader and 0198's alias command in
  // place, and READS the person's own Threads by id and owner (the writer's and the E-C read's ownership checks, the
  // reading-context's topic join) and 0199's one Home JOIN re-stated. It names the Thread table exactly eight times and the
  // Home table exactly once, and creates, alters, writes or deletes no Thread / Home row, establishes no Thread and
  // defines no placement. Exempt on exactly those terms; pinned by database/verify-migration-0213.mjs.
  // CTKL-01 Step B (the Product Owner's Final Decisions, 2026-12-04; D-CTKL-15): 0213 re-creates 0072's appearance recorder
  // with its write boundary; the recorder's own ownership check (a Thread of the person) is the NINTH mention. Still a read.
  const KNOWLEDGE_LINKS_MIGRATION = '0213_cross_topic_knowledge_links_01_v1.sql';
  const knowledgeLinks = read(`database/migrations/${KNOWLEDGE_LINKS_MIGRATION}`);
  assert.doesNotMatch(knowledgeLinks, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread(?:s|_homes)\b|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread(?:s|_homes)\b|thread_establish|ThreadEstablished|home_anchor|canonical_spatial|osdap|home_placement/iu,
    `${KNOWLEDGE_LINKS_MIGRATION} creates, writes or restructures no Thread / Home table, establishes no Thread and computes no placement`);
  assert.deepEqual([...knowledgeLinks.matchAll(/ALTER TABLE public\.(\w+)/gu)].map((m) => m[1]), ['conversation_thread_semantic_relations'], `${KNOWLEDGE_LINKS_MIGRATION} alters exactly the relation ledger`);
  assert.equal((knowledgeLinks.match(/conversation_threads\b/gu) ?? []).length, 9, `${KNOWLEDGE_LINKS_MIGRATION} names the Thread table exactly nine times: ownership reads`);
  assert.equal((knowledgeLinks.match(/conversation_thread_homes/gu) ?? []).length, 1, `${KNOWLEDGE_LINKS_MIGRATION} names the Home table exactly once: 0199's read JOIN`);
  assert.match(knowledgeLinks, /JOIN public\.conversation_thread_homes h ON h\.thread_id = t\.id/u, `${KNOWLEDGE_LINKS_MIGRATION} reads a committed Home by its Thread, as 0199 does`);
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214, 2026-12-05; the Product Owner's hybrid-retrieval directive, 2026-12-04), declared:
  // 0214 re-states 0213's reply-context read as get_my_reading_context_v2, whose topic join reads the caller's OWN Threads
  // by id and owner - its one mention of the Thread table - and whose session doors read Thread ids through 0213's helper.
  // It ALTERs only the AI ledger's family CHECK and CREATEs four Reading tables (the keys, their index terms, the proposal
  // that precedes them, the embedding index), whose REFERENCES name the Reading, the person and the execution. It
  // creates, alters, writes or deletes no Thread / Home row, references no Thread, names no Home and defines no placement.
  // Exempt on exactly those terms; pinned by database/verify-migration-0214.mjs.
  const RETRIEVAL_MIGRATION = '0214_cross_topic_knowledge_links_01_semantic_retrieval_v1.sql';
  const retrieval = read(`database/migrations/${RETRIEVAL_MIGRATION}`);
  assert.doesNotMatch(retrieval, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|REFERENCES public\.conversation_thread|conversation_thread_homes|thread_establish|ThreadEstablished|thread_home|home_anchor|canonical_spatial|osdap|home_placement/iu,
    `${RETRIEVAL_MIGRATION} creates, writes or restructures no Thread / Home table, references no Thread, names no Home and computes no placement`);
  assert.deepEqual(retrieval.match(/(?:CREATE|ALTER|DROP)\s+TABLE\s+public\.\w+/gu), ['ALTER TABLE public.ai_provider_calls', 'ALTER TABLE public.ai_provider_calls',
    'CREATE TABLE public.reading_retrieval_keys', 'CREATE TABLE public.reading_retrieval_terms', 'CREATE TABLE public.reading_retrieval_key_proposals', 'CREATE TABLE public.reading_embeddings'],
    `${RETRIEVAL_MIGRATION} alters only the ledger's family CHECK and creates the four Reading tables`);
  assert.deepEqual(retrieval.match(/REFERENCES public\.\w+/gu), ['REFERENCES public.hypotheses', 'REFERENCES public.users', 'REFERENCES public.post_response_intelligence_executions',
    'REFERENCES public.hypotheses', 'REFERENCES public.post_response_intelligence_executions', 'REFERENCES public.users', 'REFERENCES public.hypotheses'],
    `${RETRIEVAL_MIGRATION} references the Reading, the person and the execution; no Thread`);
  assert.equal((retrieval.match(/conversation_threads\b/gu) ?? []).length, 1, `${RETRIEVAL_MIGRATION} names the Thread table exactly once: the reply context's topic join, an ownership read`);
  assert.match(retrieval, /JOIN public\.conversation_threads t ON t\.id = b\.thread_id AND t\.user_id = caller/u, `${RETRIEVAL_MIGRATION} reads only the caller's own Threads`);
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0215, 2026-12-05; the Product Owner's Corrective Execution directive of 2026-12-05,
  // §3), declared: 0215 re-states the reply-context read as get_my_reading_context_v3, whose topic join reads the caller's
  // OWN Threads by id and owner - its one mention of the Thread table - and whose session doors read Thread ids through
  // 0213's helper. It ALTERs only the supply record's bound CHECK (twice: drop, re-add). It creates, alters, writes or
  // deletes no Thread / Home row, references no table, names no Home and defines no placement. Exempt on exactly those
  // terms; pinned by database/verify-migration-0215.mjs.
  const ADAPTIVE_MIGRATION = '0215_cross_topic_knowledge_links_01_adaptive_knowledge_context_v1.sql';
  const adaptive = read(`database/migrations/${ADAPTIVE_MIGRATION}`);
  assert.doesNotMatch(adaptive, /(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|REFERENCES public\.|home_anchor|canonical_spatial|osdap|thread_home|home_placement|thread_establish/iu,
    `${ADAPTIVE_MIGRATION} writes no Thread / Home row, references no table, names no Home and computes no placement`);
  assert.deepEqual(adaptive.match(/(?:CREATE|ALTER|DROP)\s+TABLE\s+public\.\w+/gu), ['ALTER TABLE public.conversation_turn_reading_supplies', 'ALTER TABLE public.conversation_turn_reading_supplies'],
    `${ADAPTIVE_MIGRATION} alters only the supply record's bound CHECK`);
  assert.equal((adaptive.match(/conversation_threads\b/gu) ?? []).length, 1, `${ADAPTIVE_MIGRATION} names the Thread table exactly once: the reply context's topic join, an ownership read`);
  assert.match(adaptive, /JOIN public\.conversation_threads t ON t\.id = b\.thread_id AND t\.user_id = caller/u, `${ADAPTIVE_MIGRATION} reads only the caller's own Threads`);
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0218, 2026-12-05; the Product Owner's rank-only decision), declared: 0218
  // states the reply-context read as get_my_reading_context_v4, whose topic join reads the caller's OWN Threads by id and
  // owner - its one mention of the Thread table - and whose session doors read Thread ids through 0213's helper. It
  // creates, alters or drops no table, writes or deletes no Thread / Home row, references no table, names no Home and
  // defines no placement. Exempt on exactly those terms; pinned by database/verify-migration-0218.mjs. (0216, the pgvector
  // storage, re-states no read and carries no Thread substrate: it is held by the generic check below.)
  const RANK_READ_MIGRATION = '0218_cross_topic_knowledge_links_01_rank_only_meaning_v1.sql';
  const rankRead = read(`database/migrations/${RANK_READ_MIGRATION}`);
  assert.doesNotMatch(rankRead, /(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|REFERENCES public\.|home_anchor|canonical_spatial|osdap|thread_home|home_placement|thread_establish/iu,
    `${RANK_READ_MIGRATION} writes no Thread / Home row, references no table, names no Home and computes no placement`);
  assert.equal(rankRead.match(/(?:CREATE|ALTER|DROP)\s+TABLE\s+public\.\w+/gu), null, `${RANK_READ_MIGRATION} creates, alters or drops no table`);
  assert.equal((rankRead.match(/conversation_threads\b/gu) ?? []).length, 1, `${RANK_READ_MIGRATION} names the Thread table exactly once: the reply context's topic join, an ownership read`);
  assert.match(rankRead, /JOIN public\.conversation_threads t ON t\.id = b\.thread_id AND t\.user_id = caller/u, `${RANK_READ_MIGRATION} reads only the caller's own Threads`);
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0227, Task 6 workstream C), declared: 0227 states the reply-context read as
  // get_my_reading_context_v5 (v4's body, whose meaning door now considers the door bound and offers its evidence head) and
  // retires v4. Its topic join reads the caller's OWN Threads by id and owner - its one mention of the Thread table - and its
  // session doors read Thread ids through 0213's helper. It creates, alters or drops no table, writes or deletes no Thread /
  // Home row, references no table, names no Home and defines no placement. Exempt on exactly those terms; pinned by
  // database/verify-migration-0227.mjs.
  const SUPPLY_READ_MIGRATION = '0227_cross_topic_knowledge_links_01_adaptive_meaning_supply_v1.sql';
  const supplyRead = read(`database/migrations/${SUPPLY_READ_MIGRATION}`);
  assert.doesNotMatch(supplyRead, /(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|REFERENCES public\.|home_anchor|canonical_spatial|osdap|thread_home|home_placement|thread_establish/iu,
    `${SUPPLY_READ_MIGRATION} writes no Thread / Home row, references no table, names no Home and computes no placement`);
  assert.equal(supplyRead.match(/(?:CREATE|ALTER|DROP)\s+TABLE\s+public\.\w+/gu), null, `${SUPPLY_READ_MIGRATION} creates, alters or drops no table`);
  assert.equal((supplyRead.match(/conversation_threads\b/gu) ?? []).length, 1, `${SUPPLY_READ_MIGRATION} names the Thread table exactly once: the reply context's topic join, an ownership read`);
  assert.match(supplyRead, /JOIN public\.conversation_threads t ON t\.id = b\.thread_id AND t\.user_id = caller/u, `${SUPPLY_READ_MIGRATION} reads only the caller's own Threads`);
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0219, D-CTKL-14, 2026-12-05; the Product Owner's decision of 2026-12-04),
  // declared: 0219 states 0213's E-C read as get_my_thread_knowledge_v2 (the formation keyset cursor beside the offset) and
  // retires v1. Its ownership check is 0213's - the caller's OWN Thread that has a committed Home: the Thread table named
  // twice (the row type of that check and its FROM) and the Home table once (its JOIN) - and it reads the topic's bindings
  // by Thread id. It creates, alters or drops no table, writes or deletes no Thread / Home row, references no table,
  // establishes no Thread and defines no placement. Exempt on exactly those terms; pinned by database/verify-migration-0219.mjs.
  const KEYSET_READ_MIGRATION = '0219_cross_topic_knowledge_links_01_thread_knowledge_keyset_v1.sql';
  const keysetRead = read(`database/migrations/${KEYSET_READ_MIGRATION}`);
  assert.doesNotMatch(keysetRead, /(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|REFERENCES|home_anchor|canonical_spatial|osdap|home_placement|thread_establish|ThreadEstablished/iu,
    `${KEYSET_READ_MIGRATION} writes no Thread / Home row, references no table, establishes no Thread and computes no placement`);
  assert.equal(keysetRead.match(/(?:CREATE|ALTER|DROP)\s+TABLE/gu), null, `${KEYSET_READ_MIGRATION} creates, alters or drops no table`);
  assert.equal((keysetRead.match(/conversation_threads\b/gu) ?? []).length, 2, `${KEYSET_READ_MIGRATION} names the Thread table exactly twice: E-C's ownership check`);
  assert.equal((keysetRead.match(/conversation_thread_homes/gu) ?? []).length, 1, `${KEYSET_READ_MIGRATION} names the Home table exactly once: E-C's Home JOIN`);
  assert.match(keysetRead, /FROM public\.conversation_threads t\s+JOIN public\.conversation_thread_homes h ON h\.thread_id = t\.id\s+WHERE t\.id = p_thread_id AND t\.user_id = caller/u,
    `${KEYSET_READ_MIGRATION} reads the caller's own topic that has a committed Home`);
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migrations 0236-0253, 2026-12-15; a declared re-anchor): the ISR-01
  // knowledge-exclusion, erasure, revision, retrieval and held-semantics migrations NAME the Thread / Home tables without
  // being a Thread / Home substrate: 0236 puts its BEFORE INSERT write fence (a refusal, never a write) on the Thread / Home /
  // establishment tables and re-states 0227's topic join with the barred-Thread filter; 0237 (the governed erasure, as 0130)
  // removes the erased rows through its erase helper and guards them against resurrection; 0238 / 0249 key evidence ownership
  // by thread_id; 0242 / 0243 keep their own ledgers keyed by thread_id that REFERENCE the Thread table (cascading) and read
  // ownership; 0245 / 0246 / 0247 / 0251 read the person's own Threads; 0253 re-points the topic readers to the revision
  // projections, reading the person's own Threads; 0252 lists the Thread tables among the knowledge
  // tables whose present writer a HELD responsibility stops. Each is exempt on exactly those terms: none creates, alters or
  // drops a Thread / Home table, none writes a Thread / Home row by statement, none establishes a Thread and none computes a
  // placement. Every other ISR-01 migration (0235, 0239, 0240, 0241, 0244, 0248, 0250) stays under the generic ban below.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): 0255 (sensitive
  // inference) names the Thread tables only to REFERENCE a topic from its content-free exclusion (a cascading key), to read the
  // person's own topic names and units for the re-evaluation, and in its counted edit of 0253's current-names relation (an
  // excluded ANDEEL name is not read). It creates, alters, drops or writes no Thread / Home table and places nothing.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-17, 2026-12-15; a declared re-anchor): 0257's
  // understanding_held_v1 READS whether the person has a Thread (the Settings entry "delete everything ANDEEL understood"
  // is offered to a person who never granted only when something is held); exempt on exactly the terms above.
  const ISR01_THREAD_NAMING_MIGRATIONS = [
    '0236_intel_semantic_review_01_immediate_exclusion_fences_v1.sql',
    '0237_intel_semantic_review_01_erasure_v1.sql',
    '0238_intel_semantic_review_01_evidence_ownership_v1.sql',
    '0242_intel_semantic_review_01_revision_ledger_v1.sql',
    '0243_intel_semantic_review_01_unified_retrieval_v1.sql',
    '0245_intel_semantic_review_01_episode_silence_5min_v1.sql',
    '0246_intel_semantic_review_01_replay_recording_erasure_v1.sql',
    '0247_intel_semantic_review_01_person_deletion_routes_v1.sql',
    '0249_intel_semantic_review_01_forget_atomicity_v1.sql',
    '0251_intel_semantic_review_01_retrieval_consumer_v1.sql',
    '0252_intel_semantic_review_01_held_semantics_v1.sql',
    '0253_intel_semantic_review_01_revision_readers_v1.sql',
    '0255_intel_semantic_review_01_sensitive_inference_v1.sql',
    '0257_intel_semantic_review_01_provider_binding_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): 0259's lineage
    // relation reads the person's own Threads (a topic name's establishing turn), exactly 0251's lineage read, set-based.
    '0259_intel_semantic_review_01_set_based_bar_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (§4 / §6A, 0262, 2026-12-15; a declared re-anchor): the reviewed
    // operator repair re-applies a revision through 0242's ledger write, whose columns name thread_id / related_thread_id
    // exactly as 0242 and 0253 do; it writes no Thread / Home table and establishes nothing.
    '0262_intel_semantic_review_01_derived_bar_held_repair_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (QAN-BL-INTEL-25 / DEC-11, 0263, 2026-12-15; a declared
    // re-anchor): the topic-derived bar reads the person's barred topics (thread_reading_bindings.thread_id) and its counted
    // reader edits carry those readers' existing conversation_threads joins verbatim; it writes no Thread / Home table and
    // establishes nothing.
    '0263_intel_semantic_review_01_topic_derived_bar_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0294, QAN-BL-INTEL-43, 2026-12-23; a declared re-anchor): 0294 quotes
    // 0263's one binding test (thread_reading_bindings.thread_id) in a counted edit that looks in the barred set already read.
    // It writes nothing, creates, alters or drops no table, names no Home, places nothing and establishes nothing.
    '0294_intel_semantic_review_01_write_fence_cost_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (0270, the interpretation writer, 2026-12-17; a declared re-anchor):
    // 0270 READS the person's own Threads for the topics the interpretation is given and names the Thread name table once,
    // as the string 0252's map keys on; its writer reaches the Thread tables only through the unchanged 0226 commits it
    // wraps. It writes no Thread / Home table by statement and establishes nothing.
    '0270_intel_semantic_review_01_interpretation_writer_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (0271, consolidation and reconciliation, 2026-12-17; a declared
    // re-anchor): 0271 READS the person's own Threads (the topics a consolidation judges on, the existence of an enqueued
    // topic, the bindings the backstop counts) and names the Thread name table once, as the string 0252's map keys on (in
    // its counted edit of 0270's inline fence). It writes no Thread / Home table by statement, creates, alters or drops
    // none, names no Home, places nothing and establishes nothing.
    '0271_intel_semantic_review_01_consolidation_reconciliation_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 corrective completion (0272, 2026-12-18; a declared re-anchor):
    // 0272 READS the person's own Threads and their unit results (the validation and projection of a detached
    // re-attribution) and names four Thread-layer tables only as the target of a row guard (CREATE TRIGGER ... ON: the
    // interpretation's prompt identity is refused to any writer but the marked interpretation writer). It writes no
    // Thread / Home table by statement, creates, alters or drops none, names no Home, places nothing and establishes nothing.
    '0272_intel_semantic_review_01_stage2_corrective_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 targeted semantic correction (0274 / 0275, 2026-12-18; a declared
    // re-anchor): 0274 READS the person's own unit results (what a unit belongs to now) for the interpretation writer; 0275
    // READS Threads and unit results (the evidence of a reconciliation item) and creates one statement trigger ON the unit
    // results (new evidence offers an open item again). Neither writes a Thread / Home table by statement, creates, alters
    // or drops one, names a Home, places or establishes anything.
    '0274_intel_semantic_review_01_stage2_discovery_correction_v1.sql',
    '0275_intel_semantic_review_01_reconciliation_reconsideration_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 semantic completion (0277, 2026-12-18; a declared re-anchor): its ONE
    // read function READS the focus-to-Thread bindings and the current unit attribution, to answer an open matter only while
    // it is still no topic. It writes nothing, creates, alters or drops no table, names no Home, places or establishes nothing.
    '0277_intel_semantic_review_01_stage2_semantic_completion_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0282, the person's corrections, 2026-12-20; a declared re-anchor):
    // 0282 READS the person's own Threads (that a corrected topic is theirs, its current name for a quiet note) and its notes
    // table references the Thread table by foreign key (a note goes with its topic). It changes topics only through the ONE
    // act writer (0281), never by a statement of its own; it creates, alters or drops no Thread / Home table, names no Home,
    // places nothing and establishes nothing.
    '0282_intel_semantic_review_01_person_corrections_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0284, stewardship's topic vectors, finding F-2, 2026-12-20; a
    // declared re-anchor): 0284 READS the person's own Threads (the topics in force whose name and gist it embeds, as 0281's
    // world read releases them) and its TOPIC rows of the knowledge index carry thread_id (0243's foreign key: the vector goes
    // with its topic). It writes only cognition_private.knowledge_embeddings; it creates, alters or drops no Thread / Home
    // table, names no Home, places nothing and establishes nothing.
    '0284_intel_semantic_review_01_topic_vectors_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0285, the stewardship world read's bar, lane G, 2026-12-20; a
    // declared re-anchor): 0285 READS the person's own Threads (the topics founded in a barred conversation, which the
    // stewardship world read and 0284's topic text helper withhold). It redefines those two readers only; it writes nothing,
    // creates, alters or drops no Thread / Home table, names no Home, places nothing and establishes nothing.
    '0285_intel_semantic_review_01_stewardship_world_bar_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0286, stewardship's consideration memory, contract amendment 7,
    // 2026-12-20; a declared re-anchor): 0286 READS the person's own Threads (each recorded topic must be the person's and in
    // force) and its records carry thread_ids (content-free ids of the topics a signal named, erased with them). It writes
    // only cognition_private.stewardship_considerations; it creates, alters or drops no Thread / Home table, names no Home,
    // places nothing and establishes nothing.
    '0286_intel_semantic_review_01_stewardship_considerations_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 Steps 2 and 3 (the Product Owner's implementation authorization, 2026-12-23; declared): 0297 asks whether a
    // topic's name may still be given to a model; 0299 READS the person's own Threads for a reflection; 0300 READS the live focus's binding.
    // They write no Thread / Home table by statement, create, alter or drop none, name no Home and establish nothing.
    '0297_intel_semantic_review_01_withheld_words_v1.sql',
    '0299_intel_semantic_review_01_reflection_v1.sql',
    // RE-ANCHORED by Stage 6A (2026-12-24; declared): 0303 READS the person's own Threads to refuse a change of topics that are not theirs.
    '0303_intel_semantic_review_01_changes_integrity_v1.sql',
    // 0304 READS the topics the disagreements of one call are about, for one request; what a decision writes is 0287's own command.
    '0304_intel_semantic_review_01_one_path_v1.sql',
    '0300_intel_semantic_review_01_living_supply_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (the Product Owner's targeted protection correction, 2026-12-24; declared): 0301 masks
    // forgotten words in the READERS of topic evidence (and accepts the mark where it was shown). It writes no Thread / Home table.
    '0301_intel_semantic_review_01_forgotten_evidence_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 lane C (0287, contract §7 amendment 11, 2026-12-21; a declared
    // re-anchor): 0287 names the person's world thread identity clock (it locks it, in 0278's order, before a reconciliation
    // decision establishes a topic) and CALLS 0278's one canonical establishment. It writes no Thread / Home table by
    // statement, creates, alters or drops none, names no Home and places nothing itself.
    '0287_intel_semantic_review_01_reconciliation_label_only_v1.sql',
  ];
  for (const name of ISR01_THREAD_NAMING_MIGRATIONS) {
    assert.ok(migrations.includes(name), `${name} exists`);
    assert.doesNotMatch(read(`database/migrations/${name}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|ThreadEstablished|home_anchor|canonical_spatial|osdap|home_placement/iu,
      `${name} creates, alters, drops or writes no Thread / Home table by statement, establishes no Thread and computes no placement`);
  }
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, 0256, 2026-12-15; a declared
  // re-anchor): the Product Owner's DEC-14 makes a topic independent of the conversation that founded it, so 0256 is the
  // ONE migration after T-03B2b2 that touches the Thread / Home substrate, and only to make the founding anchors erasable
  // provenance. It establishes no Thread, inserts no Thread or Home row, creates no Thread table and computes no placement.
  // Its exact reach is pinned here: two ALTERs (DROP NOT NULL on the origin columns plus the all-or-none CHECK), the
  // detach UPDATEs that set those same columns to NULL, and the DELETE of ANDEEL's first name of a kept topic.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 focused completion (0278, 2026-12-18; a declared re-anchor, the
  // Product Owner's D-2 / D-3 of the "Stage 2 Focused Completion" directive): consolidation establishes a discovered topic
  // at the consolidation instant, with no further unit of the person. 0278 is the ONE migration after 0256 that WRITES the
  // Thread / Home substrate, and its exact reach is pinned here: three INSERTs (the Thread and its Home in the origin-detached
  // state 0256 made lawful, and the topic's identity dossier 0070 requires of every topic), through the canonical identities
  // and the one placement engine of 0068. It creates, alters or drops no table, updates or deletes no Thread / Home row and
  // emits no establishment event; 0068's validator and writer stay the only authority of a Thread born at a unit.
  const CONSOLIDATED_ESTABLISHMENT_MIGRATION = '0278_intel_semantic_review_01_stage2_focused_completion_v1.sql';
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281, 2026-12-20; a declared re-anchor, Stage 3 contract §2.2 SPLIT):
  // a SPLIT's topic is established at the act's instant by 0278's rules; 0281 has exactly 0278's reach (the Thread, its Home,
  // its identity dossier), through the canonical identities and the one placement engine, and emits no establishment event.
  const SPLIT_ESTABLISHMENT_MIGRATION = '0281_intel_semantic_review_01_stewardship_acts_v1.sql';
  for (const ESTABLISHMENT of [CONSOLIDATED_ESTABLISHMENT_MIGRATION, SPLIT_ESTABLISHMENT_MIGRATION]) {
    assert.ok(migrations.includes(ESTABLISHMENT), `${ESTABLISHMENT} exists`);
    const text = read(`database/migrations/${ESTABLISHMENT}`);
    assert.doesNotMatch(text, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|ThreadEstablished|conversation_thread_establishment_events|canonical_spatial/iu,
      '0278 creates, alters or drops no Thread / Home table, updates or deletes no row of one and emits no establishment event');
    assert.deepEqual([...text.matchAll(/INSERT\s+INTO\s+(public\.conversation_thread\w*)/giu)].map((m) => m[1]),
      ['public.conversation_threads', 'public.conversation_thread_homes', 'public.conversation_thread_identity_evidence'], 'its only Thread / Home writes: the Thread, its Home, its identity dossier');
    assert.match(text, /public\.canonical_thread_identities_v1\(/u, 'the identity is the canonical one');
    assert.match(text, /public\.compute_canonical_home_placement_v1\(/u, 'the placement is the one engine');
  }
  const KNOWLEDGE_IDENTITY_MIGRATION = '0256_intel_semantic_review_01_knowledge_identity_v1.sql';
  {
    assert.ok(migrations.includes(KNOWLEDGE_IDENTITY_MIGRATION), `${KNOWLEDGE_IDENTITY_MIGRATION} exists`);
    const text = read(`database/migrations/${KNOWLEDGE_IDENTITY_MIGRATION}`);
    assert.doesNotMatch(text, /(?:CREATE|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|INSERT\s+INTO\s+public\.conversation_thread|ThreadEstablish|canonical_spatial|home_anchor/iu,
      'DEC-14 (0256) creates, drops or inserts no Thread / Home row or table, establishes no Thread and computes no placement');
    assert.deepEqual([...text.matchAll(/ALTER\s+TABLE\s+(public\.conversation_thread\w*)/giu)].map((m) => m[1]),
      ['public.conversation_threads', 'public.conversation_thread_homes'], 'it alters exactly the Thread and its Home');
    assert.match(text, /ALTER TABLE public\.conversation_threads\s+ALTER COLUMN grounding_emerging_focus_id DROP NOT NULL,\s+ALTER COLUMN established_session_id DROP NOT NULL,\s+ALTER COLUMN established_cu_id DROP NOT NULL,\s+ALTER COLUMN established_sp DROP NOT NULL,\s+ADD CONSTRAINT conversation_threads_origin_erasable_check CHECK \(/u,
      'the Thread only makes its founding anchors erasable, all or none');
    assert.match(text, /ALTER TABLE public\.conversation_thread_homes\s+ALTER COLUMN established_session_id DROP NOT NULL,\s+ALTER COLUMN established_cu_id DROP NOT NULL,\s+ALTER COLUMN established_sp DROP NOT NULL,\s+ADD CONSTRAINT thread_homes_origin_erasable_check CHECK \(/u,
      'the Home only makes its founding anchors erasable, all or none');
    const writes = [...text.matchAll(/(?:UPDATE|DELETE\s+FROM)\s+public\.conversation_thread\w*[^;]*;/giu)].map((m) => m[0].replace(/\s+/gu, ' '));
    assert.deepEqual(writes, [
      'DELETE FROM public.conversation_thread_semantic_names s WHERE s.user_id = u AND s.thread_id = ANY (v_topics);',
      'UPDATE public.conversation_thread_homes h SET established_session_id = NULL, established_cu_id = NULL, established_sp = NULL WHERE h.user_id = u AND h.thread_id = ANY (v_topics) AND h.established_session_id IS NOT NULL;',
      'UPDATE public.conversation_threads t SET grounding_emerging_focus_id = NULL, established_session_id = NULL, established_cu_id = NULL, established_sp = NULL WHERE t.user_id = u AND t.id = ANY (v_topics) AND t.established_session_id IS NOT NULL;',
    ], 'its only Thread / Home writes detach the founding anchors of a kept topic and delete its first ANDEEL name');
  }
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 6A (0306, 2026-12-24; declared): 0306 READS the topic a person's own message
  // opened, and gives 0281's split topic its identity dossier from their request; it makes no Thread and no Home.
  const MATTER_OF_ITS_OWN_MIGRATION = '0306_intel_semantic_review_01_matter_of_its_own_v1.sql';
  {
    const text = read(`database/migrations/${MATTER_OF_ITS_OWN_MIGRATION}`);
    assert.deepEqual([...text.matchAll(/INSERT\s+INTO\s+(\S+)/giu)].map((m) => m[1]), ['public.conversation_thread_identity_evidence'], '0306 writes the identity dossier only');
    assert.doesNotMatch(text, /(?:CREATE|ALTER|DROP)\s+TABLE|(?:UPDATE|DELETE\s+FROM)\s+public\.|home_anchor|canonical_spatial|thread_home|ThreadEstablished/iu, '0306 changes no table or row and names no Home');
  }
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 (0310, QAN-BL-INTEL-49, option A+, 2026-12-26; declared): 0310 READS the person's own
  // topics and their names, so that a topic's name can be forgotten or withheld with its matter. It creates, alters, writes or deletes
  // no Thread / Home row, names no Home and defines no placement.
  const FORGOTTEN_KNOWLEDGE_MIGRATION = '0310_intel_semantic_review_01_forgotten_knowledge_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${FORGOTTEN_KNOWLEDGE_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|thread_establish|ThreadEstablished/iu,
    '0310 only reads the topics and their names');
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 7 (0311, 2026-12-26; declared): 0311 READS which topics a described part of their life
  // holds. It creates, alters, writes or deletes no Thread / Home row, names no Home and defines no placement.
  const GROWTH_MIGRATION = '0311_intel_semantic_review_01_growth_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${GROWTH_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|thread_establish|ThreadEstablished/iu,
    '0311 only reads the topics');
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 7, the refinement (0313 / 0314, 2026-12-26; declared): it READS whether the topics a name was
  // written from still stand. It creates, alters, writes or deletes no Thread / Home row, names no Home and defines no placement.
  const GROWTH_REFINEMENT_MIGRATIONS = ['0313_intel_semantic_review_01_names_forgotten_v1.sql', '0314_intel_semantic_review_01_understanding_grows_v1.sql'];
  for (const name of GROWTH_REFINEMENT_MIGRATIONS) {
    assert.doesNotMatch(read(`database/migrations/${name}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|thread_establish|ThreadEstablished/iu,
      `${name} only reads the topics`);
  }
  // RE-ANCHORED by Protection & Memory Control (0318, 2026-12-28; declared): the person's own view and export leave out what they asked to forget, and 0319 what waits for
  // Reflect: each READS which topics are named or withheld. Neither creates, alters, writes or deletes a Thread / Home row, and neither defines a placement.
  const PROTECTION_READ_MIGRATIONS = ['0318_protection_memory_control_own_view_v1.sql', '0319_protection_memory_control_held_knowledge_v1.sql'];
  for (const name of PROTECTION_READ_MIGRATIONS) assert.doesNotMatch(read(`database/migrations/${name}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|thread_establish|ThreadEstablished/iu,
    `${name} only reads the topics`);
  // RE-ANCHORED by R3 WP4-A (0326, 2026-12-31; declared): it READS which topics a standing understanding and an open matter are about. It creates, alters, writes or
  // deletes no Thread / Home row, names no Home and defines no placement.
  const UNIFIED_FOUNDATION_MIGRATION = '0326_r3_wp4a_unified_foundation_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${UNIFIED_FOUNDATION_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|thread_establish|ThreadEstablished/iu, '0326 only reads the topics');
  // RE-ANCHORED by R3 WP2 (0328, the Product Owner's approval of 2026-12-31; declared): it READS every topic and its committed Home, by person and by region. It creates one index on the topics by
  // their person, writes, alters or deletes no Thread / Home row, and defines no placement.
  const LIVE_MAP_MIGRATION = '0328_r3_wp2_cosmos_scalability_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${LIVE_MAP_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\b|\bINSERT\s+INTO\b|\bUPDATE\s+public\.|\bDELETE\s+FROM\b|home_anchor|osdap|home_placement|canonical_spatial|thread_establishment|ThreadEstablished/iu, '0328 only reads the topics and their Homes');
  // RE-ANCHORED by R3 WP4-B (0329, the Product Owner's approval of 2027-01-01; declared): it READS the history of a conversation in one pass; it writes, alters or deletes nothing.
  const LONG_CONVERSATION_MIGRATION = '0329_r3_wp4b_long_conversation_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${LONG_CONVERSATION_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\b|\bINSERT\s+INTO\b|\bUPDATE\s+public\.|\bDELETE\s+FROM\b|home_anchor|osdap|home_placement|canonical_spatial|ThreadEstablished/iu, '0329 only reads the history');
  // RE-ANCHORED by R3 WP4-B (0330, AM-02, the Product Owner's approval of 2026-12-31; declared): it READS the topics an understanding stands in; the only rows it writes are of understandings.
  const FULLER_UNDERSTANDING_MIGRATION = '0330_r3_wp4b_fuller_understanding_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${FULLER_UNDERSTANDING_MIGRATION}`), /(?:CREATE|DROP)\s+TABLE\b|\bINSERT\s+INTO\s+(?!cognition_private\.(?:reading_sources|living_context_links)\b)|\bUPDATE\s+public\.|\bDELETE\s+FROM\b|home_anchor|osdap|home_placement|canonical_spatial|ThreadEstablished/iu, '0330 establishes and places nothing');
  // RE-ANCHORED by R3 WP6 (0342, the Product Owner's authorization of 2027-01-01; declared): it READS which messages a topic named in a Replay request stands in; it writes, alters or deletes no
  // Thread / Home row, names no Home and defines no placement.
  const REPLAY_PARTS_MIGRATION = '0342_r3_wp6_replay_parts_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${REPLAY_PARTS_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|thread_establish|ThreadEstablished/iu, '0342 only reads the topics');
  for (const name of migrations.filter((candidate) => candidate !== REPLAY_PARTS_MIGRATION && candidate !== LONG_CONVERSATION_MIGRATION && candidate !== FULLER_UNDERSTANDING_MIGRATION && candidate !== LIVE_MAP_MIGRATION && candidate !== UNIFIED_FOUNDATION_MIGRATION && !PROTECTION_READ_MIGRATIONS.includes(candidate) && candidate !== FORGOTTEN_KNOWLEDGE_MIGRATION && candidate !== GROWTH_MIGRATION && !GROWTH_REFINEMENT_MIGRATIONS.includes(candidate) && candidate !== MATTER_OF_ITS_OWN_MIGRATION && !ISR01_THREAD_NAMING_MIGRATIONS.includes(candidate) && candidate !== KNOWLEDGE_IDENTITY_MIGRATION && candidate !== CONSOLIDATED_ESTABLISHMENT_MIGRATION && candidate !== SPLIT_ESTABLISHMENT_MIGRATION && candidate !== ZOOM_MIGRATION && candidate !== KNOWLEDGE_LINKS_MIGRATION && candidate !== RETRIEVAL_MIGRATION && candidate !== ADAPTIVE_MIGRATION && candidate !== RANK_READ_MIGRATION && candidate !== SUPPLY_READ_MIGRATION && candidate !== KEYSET_READ_MIGRATION && candidate !== RELATIONS_READ_MIGRATION && candidate !== RECOVERY_MIGRATION && candidate !== DIST01_MIGRATION && candidate !== B2B2_MIGRATION && candidate !== B2B3_MIGRATION && candidate !== B3_MIGRATION && candidate !== B3D_MIGRATION && candidate !== C_MIGRATION && candidate !== ERASURE_MIGRATION && candidate !== RETRY_MIGRATION && candidate !== RELATION_MIGRATION && candidate !== THREAD_NAMES_MIGRATION && candidate !== CURRENT_WORLD_MIGRATION && candidate !== READING_GATE_MIGRATION && candidate !== ATTENTION_MIGRATION && candidate !== TOPICS_MIGRATION)) {
    const text = name === VOICE_MIGRATION ? withoutVoiceRecreations(read(`database/migrations/${name}`))
      // (0191's half coordinator checks and reads the World Thread-identity clock exactly as the FINAL 0071 coordinator
      // does - its stale-token contract - and touches no Thread or Home row; that clock's name is all it carries.)
      : name === MIGRATION_0191 ? withoutLiveCallRecreations(read(`database/migrations/${name}`)).replace(/world_thread_identity|_THREAD_IDENTITY_CONTEXT/giu, '')
        // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0222; declared): outside its two v1 re-statements and its deploy
        // guard (see without0222Restatements), 0222 carries no Thread / Home substrate at all (not even the clock's name).
        : name === MIGRATION_0222 ? without0222Restatements(read(`database/migrations/${name}`))
          // RE-ANCHORED by CTKL-01 (0226; declared): see without0226Wrappers.
          : name === MIGRATION_0226 ? without0226Wrappers(read(`database/migrations/${name}`))
            // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0279, 2026-12-19; declared): 0279 is read without its 65 generated
            // re-creations (tests/andeel-identity-0279-migration.mjs proves the rest is renames and registry rows only, and
            // database/verify-migration-0279.mjs proves each re-creation is the body it replaces under the name map alone).
            : name === MIGRATION_0279 ? without0279Recreations(read(`database/migrations/${name}`))
              // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4 (0288, 2026-12-22; declared): see without0288TopicRead.
              : name === MIGRATION_0288 ? without0288TopicRead(read(`database/migrations/${name}`))
                : read(`database/migrations/${name}`);
    assert.doesNotMatch(text, /thread_id|thread_establish|home_anchor|canonical_spatial|ThreadEstablished|conversation_threads|thread_home/iu, `${name} carries no Thread / Home substrate`);
  }
  assert.ok(!existsSync(new URL('database/verify-thread-establishment.mjs', root)));
  // The evaluator slice still owns no verifier step: the only Thread verifiers
  // in CI are the T-03B2b2 durable-substrate one and the T-03B2b3 read/audit
  // one, in that order.
  // FORWARD-SAFE (R2-02): the root `scripts` map and api-ci are shared mutable globals, and the
  // Thread layer is entitled to gain further verifiers. Enumerating every Thread verifier that
  // exists is a repository ceiling. What T-03B2a permanently owns is: it contributes NO verifier of
  // its own (it is production-inert and ships no migration), the three substrate verifiers that
  // existed at its closure are still registered in their frozen relative order, and the foundation
  // gate still knows nothing of Threads.
  const threadVerifiers = [...apiCi.matchAll(/npm run (verify:[\w:-]*thread[\w:-]*)/gu)].map((m) => m[1]);
  for (const script of ['verify:durable-thread-home-same-sp-substrate:integration', 'verify:thread-runtime-integration-readiness:integration', 'verify:thread-lifecycle-cross-session-continuity:integration']) {
    assert.ok(script in rootPackage.scripts, `${script} is still registered`);
    assert.equal(threadVerifiers.filter((name) => name === script).length, 1, `${script} runs exactly once in API CI`);
  }
  assert.ok(threadVerifiers.indexOf('verify:durable-thread-home-same-sp-substrate:integration') < threadVerifiers.indexOf('verify:thread-runtime-integration-readiness:integration'));
  assert.ok(threadVerifiers.indexOf('verify:thread-runtime-integration-readiness:integration') < threadVerifiers.indexOf('verify:thread-lifecycle-cross-session-continuity:integration'));
  assert.doesNotMatch(rootPackage.scripts['verify:foundation-integration-gate'] ?? '', /thread/u);
  assert.deepEqual(Object.keys(rootPackage.scripts).filter((name) => /establishment/u.test(name) && name.startsWith('verify:')), [],
    'T-03B2a is production-inert: it contributes no verifier of its own');
});

test('the provider request is the one-CU input and nothing wider: no analytical object, count, rank, similarity, Thread, Home, SP or LF channel (task §7)', () => {
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9; was: exactly five fields): a sixth,
  // optional field carries the person's other topics as opaque request-local refs with their own committed words - prior
  // material only, never a Thread id, a count, a rank or a similarity - so the same judgement can name and relate a topic.
  assert.match(providerTypes, /readonly schemaVersion: typeof THREAD_ESTABLISHMENT_SCHEMA_VERSION;\s*readonly currentCu: CurrentCuInput;\s*readonly currentFocusSemantics: CanonicalCuFocusSemanticPayload;\s*readonly priorCus: readonly PriorCuContext\[\];\s*readonly focusAttentionHistory: readonly FocusAttentionHistoryEntry\[\];\s*(?:\/\*\*[\s\S]*?\*\/\s*)?readonly knownTopics\?: readonly KnownTopic\[\];\s*\}/u,
    'the request interface has exactly five fields and the optional known topics');
  assert.match(read(`${THREAD_DIR}/thread-understanding.ts`), /export interface KnownTopic \{\s*(?:\/\*\*[^]*?\*\/\s*)?readonly topicRef: string;\s*(?:\/\*\*[^]*?\*\/\s*)?readonly surfaces: readonly string\[\];\s*\}/u,
    'a known topic is exactly an opaque ref and the person\'s words');
  assert.doesNotMatch(providerTypes, /establishedFocusIds|currentCus|batch|laterCus|nextCu|followingCus|readings|unknowns|questions|evidence(?:Count|s\b)/u);
  // The evaluator builds the request from exactly those fields.
  assert.match(evaluator, /schemaVersion: THREAD_ESTABLISHMENT_SCHEMA_VERSION,\s*currentCu: input\.currentCu,\s*currentFocusSemantics: input\.currentFocusSemantics,\s*priorCus: input\.priorContext\.priorCus,\s*focusAttentionHistory: input\.priorContext\.focusAttentionHistory,\s*knownTopics: input\.knownTopics \?\? \[\],\s*\}\);/u);
  // One history entry is exactly attention kind, reason and stable focus id: no timestamp, no score, no count.
  assert.match(types, /export interface FocusAttentionHistoryEntry \{\s*readonly cuId: string;\s*readonly attentionKind: AttentionKind;\s*readonly attentionReason: AttentionReason;\s*readonly emergingFocusId: string \| null;\s*\}/u);
  // The adapter forwards exactly the request fields inside the untrusted envelope.
  assert.match(adapter, /<thread_establishment_source>\$\{escapeBrainData\(\{\s*schemaVersion: request\.schemaVersion,\s*knownTopics: request\.knownTopics \?\? \[\],\s*currentCu: request\.currentCu,\s*currentFocusSemantics: request\.currentFocusSemantics,\s*priorCus: request\.priorCus,\s*focusAttentionHistory: request\.focusAttentionHistory,\s*\}\)\}<\/thread_establishment_source>/u);
});

test('the provider schema is strict, closed and structurally incapable of an offset, score, rationale, Thread id, Home or LF (task §8)', () => {
  // S8A-03: DeepSeek JSON Output carries the same closed schema inside the system instruction (the shared request
  // builder); the exported fail-closed parser enforces every part of it.
  assert.match(adapter, /schema: threadEstablishmentSchema\(request\),/u);
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): ONE neutral structured request through the structured-brain seam; the wire shape is the transport's.
  assert.match(adapter, /this\.client\.complete\(\s*\{\s*instructions: INSTRUCTIONS,\s*schema: threadEstablishmentSchema\(request\),/u);
  assert.match(adapter, /\{ timeout: this\.config\.timeoutMs, maxRetries: 0, signal: controller\.signal \},\s*\);\s*return parseProposal\(response\.content, request\);/u);
  assert.equal((adapter.match(/this\.client\.complete\(/gu) ?? []).length, 1, 'exactly one brain request per proposal');
  assert.doesNotMatch(adapter, /chat\.completions|responses\.create|deepSeekJson|openAI|DeepSeek/u, 'the adapter knows no provider wire');
  const opened = (adapter.match(/type: 'object'/gu) ?? []).length;
  const closed = (adapter.match(/additionalProperties: false/gu) ?? []).length;
  assert.ok(opened >= 2 && opened === closed, `every schema object (${opened}) is closed (${closed})`);
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9; was: exactly the four proposal keys):
  // the same judgement also answers the topic's name (a bounded string or null) and its relations (a closed vocabulary over
  // the request's own refs, usually empty). Neither is a score, a rank or a Thread id, and neither changes the decision.
  assert.match(adapter, /required: \['decision', 'path', 'evidenceCuIds', 'explicitSelectionAnchor', 'topicName', 'relatedTopics'\]/u, 'exactly the four proposal keys and the topic\'s understanding');
  assert.match(adapter, /topicName: \{ anyOf: \[\{ type: 'string', minLength: 1, maxLength: MAX_TOPIC_NAME_CHARS \}, \{ type: 'null' \}\] \}/u, 'a name is a bounded string or nothing');
  assert.match(adapter, /required: \['topicRef', 'relation'\],\s*properties: \{ topicRef: \{ type: 'string' \}, relation: \{ type: 'string', enum: \[\.\.\.TOPIC_RELATIONS\] \} \}/u, 'a relation is a ref and the closed vocabulary');
  assert.match(adapter, /required: \['text', 'occurrence'\]/u, 'an anchor is text + occurrence, nothing else');
  assert.doesNotMatch(adapter, /\b(?:start|end|offset|spanStart|spanEnd|score|confidence|probability|weight|rank|importance|similarity|rationale|reason|explanation|speaker|sourceRole|threadId|thread_id|homeAnchorId|home_anchor_id|canonicalSpatialAddress|x|y|liveFocus|emergingFocusId):/u,
    'no such key can be authored');
  assert.match(adapter, /maximum: maxOccurrenceFor\(request\)/u, 'the occurrence domain is the current CU source');
  assert.match(adapter, /return codePointLength\(request\.currentCu\.committedText\);/u);
  assert.match(adapter, /maxItems: maxEvidenceFor\(request\)/u, 'the evidence list is bounded by the supplied committed CUs');
  assert.match(adapter, /return request\.priorCus\.length \+ 1;/u);
  assert.match(adapter, /maxRetries: 0/u);
  assert.match(adapter, /new AbortController\(\)/u);
  assert.match(adapter, /catch \{\s*throw new ThreadEstablishmentProviderError\('INVALID_STRUCTURED_OUTPUT'\);\s*\}/u, 'the parser fails closed');
  assert.doesNotMatch(adapter, /retry|backoff|fallback|default(?:Proposal|Decision)/iu, 'no hidden retry or guessing fallback');
  assert.doesNotMatch(adapter, /fromEnvironment/u, 'the adapter cannot compose itself unaccounted');
  assert.match(adapter, /export function parseThreadEstablishmentOutput\(/u);
  assert.match(read(`${THREAD_DIR}/brain-thread-establishment.provider.spec.ts`), /parseThreadEstablishmentOutput\(/u, 'the parser is tested apart from API invocation');
  // Config is never read at bootstrap: only the explicit environment loader reads the credential. S8A-03: the adapter
  // has no fromEnvironment, so the loader is declared once and called only by the lazy binding.
  const outsideLoader = Object.entries(code).filter(([name]) => name !== 'thread-establishment-provider.config.ts').map(([, text]) => text).join('\n');
  assert.doesNotMatch(outsideLoader, /process\.env\.|DEEPSEEK_API_KEY|OPENAI_API_KEY|THREAD_ESTABLISHMENT_PROVIDER\b|THREAD_ESTABLISHMENT_MODEL\b|THREAD_ESTABLISHMENT_TIMEOUT_MS/u, 'no ambient credential or environment read outside the explicit loader');
  assert.equal((allCode.match(/loadThreadEstablishmentBrainConfig\(/gu) ?? []).length, 1, 'declared once; the adapter itself never loads configuration');
  // S8A-03 (D1): DeepSeek Flash only, behind the SYNTHETIC_ONLY qualification gate; a leftover provider or model
  // selection fails loudly through the shared assertion.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the selection (GPT-6 Luna primary, DeepSeek retained), the SYNTHETIC_ONLY gate, the credential and the
  // reasoning effort all come from the ONE role loader; the config names no provider, model or credential.
  assert.match(config, /\.\.\.loadBrainRole\(environment, 'THREAD_ESTABLISHMENT'\),/u);
  assert.doesNotMatch(config, /DEEPSEEK_API_KEY|DEEPSEEK_FLASH_MODEL|OPENAI_LUNA_MODEL|requireDeepSeekQualification|requireOpenAIQualification|assertDeepSeekFlashSelection|assertOpenAILunaSelection|deepseek-client|openai-client/u);
  assert.match(config, /environment\.THREAD_ESTABLISHMENT_TIMEOUT_MS/u);
  assert.doesNotMatch(config, /OPENAI_API_KEY|gpt-/u);
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9; was -v1): the prompt also asks for
  // the topic's name and relations, so its version moved; the decision, paths, evidence and anchor rules are unchanged.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): the
  // sensitive-inference formation rule joins the instruction (the PO's B-4 order), so its version moved v2 -> v3; the
  // decision, paths, evidence, anchor and naming rules are unchanged.
  assert.match(config, /export const THREAD_ESTABLISHMENT_PROMPT_VERSION = 'thread-establishment-evidence-path-deepseek-v3';/u);
  assert.match(types, /export const THREAD_ESTABLISHMENT_EVALUATOR_VERSION = 'thread-establishment-evaluator-v1';/u);
  assert.match(types, /export const THREAD_ESTABLISHMENT_POLICY_VERSION = 'stage-1.3-thread-establishment-v1';/u);
  assert.match(providerTypes, /export const THREAD_ESTABLISHMENT_SCHEMA_VERSION = 1 as const;/u);
  // Provenance carries evaluator, policy, provider, model, prompt and schema identity only.
  assert.match(types, /export interface ThreadEstablishmentProvenance \{\s*readonly evaluatorVersion: string;\s*readonly policyVersion: string;\s*readonly provider: string;\s*readonly model: string;\s*readonly promptVersion: string;\s*readonly schemaVersion: number;\s*\}/u);
});

test('TE-01 is USER-only, exactly the current CU, extractively grounded, and never inside quoted or reported speech (task §11.3, THR-08/THR-12)', () => {
  assert.match(validator, /if \(input\.currentCu\.sourceRole !== 'USER'\) return reject\('EXPLICIT_SELECTION_ROLE_FORBIDDEN'\);/u);
  assert.match(validator, /if \(evidence\.length !== 1\) return reject\('INVALID_PROMOTION_PATH'\);/u, 'TE-01 evidence is exactly the current CU');
  assert.match(validator, /if \(anchor === null\) return reject\('EXPLICIT_SELECTION_REQUIRED'\);/u);
  assert.match(validator, /const mapped = mapSelectionAnchor\(input\.currentCu\.committedText, anchor\);\s*if \(mapped\.outcome === 'REJECTED'\) return reject\(mapped\.reason\);/u);
  assert.match(validator, /if \(isWhollyAttributed\(mapped\.mapped\.span, input\.currentFocusSemantics\.claim_attributions\)\) return reject\('ATTRIBUTED_SELECTION_FORBIDDEN'\);/u);
  assert.match(validator, /isMember\(ATTRIBUTED_CLAIM_FRAMES, claim\.claim_frame\) && claim\.span_start <= span\.start && span\.end <= claim\.span_end/u,
    'containment is exact code-point containment in a REPORTED_SPEECH / DIRECT_QUOTATION span');
  assert.match(validator, /case 'NON_EXTRACTIVE_ANCHOR':\s*return \{ outcome: 'REJECTED', reason: 'NON_EXTRACTIVE_SELECTION' \};/u);
  assert.match(validator, /case 'AMBIGUOUS_ANCHOR':\s*case 'OCCURRENCE_OUT_OF_RANGE':\s*return \{ outcome: 'REJECTED', reason: 'OCCURRENCE_OUT_OF_RANGE' \};/u);
  // No repetition requirement anywhere on the TE-01 path.
  const te01 = validator.slice(validator.indexOf('function validateExplicitSelection('), validator.indexOf('function validateSustainedEngagement('));
  assert.doesNotMatch(te01, /priorEvidence|focusAttentionHistory|repeat|count/u, 'TE-01 consults no prior repetition');
});

test('TE-02 needs multiple committed CUs bound to the same focus, TE-03 needs prior focus evidence plus intervening committed material and an independent return (task §11.4/§11.5)', () => {
  // Common: the current CU is included, evidence ids are known, distinct and bound to the SAME stable focus.
  assert.match(validator, /if \(!evidence\.includes\(currentCuId\)\) return reject\('CURRENT_CU_EVIDENCE_REQUIRED'\);/u);
  assert.match(validator, /if \(seen\.has\(id\)\) return reject\('DUPLICATE_EVIDENCE_CU', index\);/u);
  assert.match(validator, /if \(!priorPosition\.has\(id\)\) return reject\('UNKNOWN_EVIDENCE_CU', index\);/u, 'a future or invented CU is unknown to the request');
  assert.match(validator, /entry === undefined \|\| !isMember\(FOCUS_BEARING_ATTENTION_KINDS, entry\.attentionKind\) \|\| entry\.emergingFocusId !== target/u,
    'prior evidence must be START/ATTEND of the same target focus');
  assert.match(validator, /return reject\('EVIDENCE_NOT_FOCUS_BOUND', index\);/u);
  assert.match(validator, /if \(target === null\) return reject\('ESTABLISHMENT_WITHOUT_FOCUS'\);/u);
  assert.match(validator, /if \(input\.priorContext\.establishedFocusIds\.includes\(target\)\) return reject\('FOCUS_ALREADY_ESTABLISHED'\);/u);
  // Continuity follows the resolved focus identity, never wording: committed
  // text is read ONLY on the TE-01 path (to map the selection anchor) - never
  // by the common evidence rules, TE-02 or TE-03.
  const common = validator.slice(validator.indexOf('export function validateThreadEstablishmentProposal('), validator.indexOf('switch (path)'));
  const te02 = validator.slice(validator.indexOf('function validateSustainedEngagement('), validator.indexOf('function validateRecurrentAttention('));
  const te03 = validator.slice(validator.indexOf('function validateRecurrentAttention('), validator.indexOf('function hasUserEvidence('));
  const recurrence = validator.slice(validator.indexOf('function hasUserEvidence('), validator.indexOf('function isWhollyAttributed('));
  assert.ok(common.length > 0 && te02.length > 0 && te03.length > 0 && recurrence.length > 0);
  assert.doesNotMatch(common + te02 + te03 + recurrence, /committedText|anchor_text|exactSurface/u, 'no evidence rule outside TE-01 reads committed wording');
  assert.doesNotMatch(te02 + te03 + recurrence, /\.text\b|occurrence/u, 'TE-02 / TE-03 consult no anchor text at all');
  // TE-02 / TE-03 need a USER CU among the evidence (THR-06/THR-13).
  assert.equal((validator.match(/if \(!hasUserEvidence\(input, orderedEvidence\)\) return reject\('USER_EVIDENCE_REQUIRED'\);/gu) ?? []).length, 2);
  // TE-03: recurrence = the LATEST prior same-focus CU (over the FULL supplied
  // history, never the earliest cited evidence) + a departure strictly after it
  // + a current CU that is not a local clarification (FIX-T03B2A-02).
  assert.match(validator, /if \(input\.currentFocusSemantics\.attention\.reason === 'LOCAL_CLARIFICATION_OR_CORRECTION'\) return reject\('RECURRENCE_NOT_PROVEN'\);/u);
  assert.match(validator, /const latest = latestTargetAttention\(priorPosition, historyByCu, target\);\s*if \(latest === null\) return reject\('RECURRENCE_NOT_PROVEN'\);\s*if \(!priorEvidence\.includes\(latest\.cuId\)\) return reject\('RECURRENCE_NOT_PROVEN'\);\s*if \(!hasInterveningCommittedMaterial\(latest\.position, priorPosition, historyByCu, target\)\) return reject\('RECURRENCE_NOT_PROVEN'\);/u,
    'the latest prior target-focus CU must exist, be cited, and be followed by a departure');
  assert.match(validator, /if \(entry === undefined \|\| !isMember\(FOCUS_BEARING_ATTENTION_KINDS, entry\.attentionKind\) \|\| entry\.emergingFocusId !== target\) continue;\s*if \(latest === null \|\| position > latest\.position\) latest = \{ cuId, position \};/u,
    'the boundary is the maximum position over the full history of same-focus attention');
  assert.match(validator, /if \(position <= afterPosition\) continue;\s*const entry = historyByCu\.get\(cuId\);\s*if \(entry === undefined \|\| entry\.emergingFocusId === target\) continue;\s*if \(entry\.attentionReason === 'LOCAL_CLARIFICATION_OR_CORRECTION'\) continue;\s*return true;/u,
    'intervening material is a later committed CU whose KNOWN attention lay elsewhere and was not a local clarification');
  assert.doesNotMatch(validator, /Math\.min\(|Math\.max\(|earliest/u, 'FIX-T03B2A-02: the earliest cited evidence is never recurrence authority');
  assert.doesNotMatch(validator, /hasInterveningCommittedMaterial\(priorEvidence/u, 'the departure search never starts from provider-cited evidence');
  // TE-02 anchors are refused; TE-01 anchors are required.
  assert.equal((validator.match(/if \(anchor !== null\) return reject\('INVALID_PROMOTION_PATH'\);/gu) ?? []).length, 2);
  // NO_ESTABLISHMENT is exactly empty.
  assert.match(validator, /if \(path !== null \|\| evidence\.length !== 0 \|\| anchor !== null\) return reject\('INVALID_PROMOTION_PATH'\);/u);
});

test('the one-CU gates run before the provider; NO_INDEPENDENT_FOCUS and ALREADY_ESTABLISHED short-circuit with zero provider; failures never become NO_ESTABLISHMENT (task §9/§10)', () => {
  const gate = evaluator.indexOf('assertEvaluationInput(input);');
  // RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2): the same two deterministic outcomes, now returned beside
  // an absent understanding (`evaluateOne` answers the result of `evaluateOneUnderstood`); the order is unchanged.
  assert.match(evaluator, /async evaluateOne\(input: ThreadEstablishmentEvaluationInput\): Promise<PreparedThreadEstablishmentResult> \{\s*return \(await this\.evaluateOneUnderstood\(input\)\)\.result;\s*\}/u,
    'the one-CU entry is the understood entry\'s result, nothing else');
  const noFocus = evaluator.indexOf("if (target === null) return { result: this.noEstablishment(input, null, 'NO_INDEPENDENT_FOCUS'), understanding: null };");
  const already = evaluator.indexOf("if (input.priorContext.establishedFocusIds.includes(target)) {\n      return { result: this.noEstablishment(input, target, 'ALREADY_ESTABLISHED'), understanding: null };");
  const provider = evaluator.indexOf('await this.provider.propose(');
  assert.ok(gate > 0 && noFocus > gate && already > noFocus && provider > already, 'gates -> deterministic NO -> ALREADY_ESTABLISHED -> provider, in that order');
  assert.equal((evaluator.match(/this\.noEstablishment\(/gu) ?? []).length, 2, 'exactly the two deterministic pre-provider outcomes construct NO_ESTABLISHMENT');
  assert.equal(evaluator.indexOf("noEstablishmentReason: 'NO_PROMOTION_PATH_PROVEN'"), -1, 'the evaluator never invents the provider\'s truthful NO');
  assert.match(validator, /noEstablishmentReason: 'NO_PROMOTION_PATH_PROVEN'/u, 'the provider\'s NO is validated, not synthesized');
  // Technical failure is a typed rejection, never a decision.
  assert.match(evaluator, /error\.code === 'INVALID_STRUCTURED_OUTPUT' \? 'INVALID_PROVIDER_PAYLOAD' : 'THREAD_PROVIDER_UNAVAILABLE'/u);
  assert.match(evaluator, /if \(validated\.outcome === 'REJECTED'\) throw new ThreadEstablishmentRejectedError\(validated\.reason, validated\.index\);/u);
  // The input gates (task §10 items 1-7).
  assert.match(evaluator, /if \(semantics\.unit_id !== currentCu\.cuId\) throw new ThreadEstablishmentRejectedError\('FOCUS_SEMANTICS_MISMATCH'\);/u);
  assert.match(evaluator, /if \(prior\.cuId === currentCu\.cuId\) throw future\(\);/u);
  // FIX-T03B2A-01/03: within the current source turn an EARLIER committed CU is
  // legitimate; the current ordinal or a later one is hindsight; a different
  // source role in the same turn is malformed source truth.
  assert.match(evaluator, /if \(prior\.sourceTurnId === currentCu\.sourceTurnId\) \{\s*if \(prior\.ordinalWithinTurn >= currentCu\.ordinalWithinTurn\) throw future\(\);\s*if \(prior\.sourceRole !== currentCu\.sourceRole\) throw invalid\(\);\s*\}/u);
  assert.match(evaluator, /currentTurnRole = prior\.sourceRole;\s*lastOrdinal = -1;\s*\} else if \(prior\.sourceRole !== currentTurnRole\) \{\s*throw invalid\(\);\s*\}/u, 'one prior source turn, one canonical source role');
  assert.match(evaluator, /if \(entry\.cuId === currentCu\.cuId\) throw future\(\);\s*if \(!priorCuIds\.has\(entry\.cuId\)\) throw unavailable\(\);/u, 'every history CU is closed over priorCus');
  assert.match(evaluator, /const unavailable = \(\) => new ThreadEstablishmentRejectedError\('PRIOR_EVIDENCE_NOT_AVAILABLE'\);/u);
  assert.match(evaluator, /if \(prior\.ordinalWithinTurn <= lastOrdinal\) throw invalid\(\);/u, 'prior CUs are ordered');
  assert.match(evaluator, /if \(!isMember\(ATTENTION_KINDS, entry\.attentionKind\) \|\| !isMember\(ATTENTION_REASONS_BY_KIND\[entry\.attentionKind\], entry\.attentionReason\)\)/u, 'exact frozen B1 attention vocabulary');
  assert.match(evaluator, /\} else if \(!isStableFocusId\(entry\.emergingFocusId\)\) \{\s*throw invalidHistory\(\);/u, 'every focus-bearing history id is a stable identity');
  assert.match(evaluator, /if \(!isStableFocusId\(focusId\) \|\| established\.has\(focusId\)\) throw invalid\(\);/u);
  assert.doesNotMatch(evaluator, /\.filter\(\(entry|focusAttentionHistory\.filter\(|priorCus\.filter\(/u, 'malformed context is never silently filtered away');
  // The evaluator manufactures no identity: the target is B1's, by shape only.
  assert.match(validator, /export function establishmentTarget\(semantics: CanonicalCuFocusSemanticPayload\): string \| null \{\s*const \{ attention \} = semantics;\s*if \(!isMember\(FOCUS_BEARING_ATTENTION_KINDS, attention\.kind\)\) return null;\s*const id = attention\.emerging_focus_id;\s*return typeof id === 'string' && STABLE_FOCUS_ID_PATTERN\.test\(id\) \? id : null;/u);
  assert.doesNotMatch(evaluator, /committedText\.includes|committedText\.match|committedText\.indexOf/u, 'no lexical inspection overrides B1');
  // The canonical speaker is copied from the committed CU, never from the proposal.
  assert.match(evaluator, /sourceRole: input\.currentCu\.sourceRole,/u);
  assert.doesNotMatch(providerTypes.slice(providerTypes.indexOf('export interface ThreadEstablishmentProposal')), /sourceRole|speaker|emergingFocusId|focusId/u, 'the proposal carries no speaker and no focus identity');
});

test('the sequential helper is no-hindsight: prior context grows only AFTER each CU, USER before ASSISTANT, no concurrency (task §12)', () => {
  const loop = evaluator.indexOf('for (const { cu: currentCu, focusSemantics } of sequence) {');
  const evaluate = evaluator.indexOf('const result = await this.evaluateOne({ sessionId, currentCu, currentFocusSemantics: focusSemantics, priorContext: context });');
  const append = evaluator.indexOf('context = {');
  const grow = evaluator.indexOf('priorCus: [...context.priorCus, priorCu],');
  assert.ok(loop > 0 && evaluate > loop && append > evaluate && grow > append, 'each CU is evaluated with the context as it stood BEFORE it, then appended');
  assert.match(evaluator, /focusAttentionHistory: \[\.\.\.context\.focusAttentionHistory, attention\],\s*establishedFocusIds,\s*\};/u);
  assert.match(evaluator, /if \(result\.decision === 'ESTABLISH_THREAD' && result\.emergingFocusId !== null\) \{\s*establishedInSequence\.push\(result\.emergingFocusId\);\s*establishedFocusIds = \[\.\.\.establishedFocusIds, result\.emergingFocusId\];/u,
    'an establishing CU adds its focus to the in-memory set so later same-focus CUs short-circuit');
  assert.match(evaluator, /if \(cu\.sourceRole === 'ASSISTANT'\) assistantSeen = true;\s*else if \(assistantSeen\) throw new ThreadEstablishmentRejectedError\('FUTURE_CONTEXT_FORBIDDEN'\);/u, 'no assistant CU precedes a USER CU');
  // FIX-T03B2A-03: one sequence source turn, one canonical source role.
  assert.match(evaluator, /currentTurnRole = cu\.sourceRole;\s*lastOrdinal = -1;\s*\} else if \(cu\.sourceRole !== currentTurnRole\) \{/u, 'a mixed-role sequence turn is refused');
  // FIX-T03B2A-01: ordinal-aware same-turn history. An earlier committed CU of
  // a sequence turn is legitimate prior context; the first sequence ordinal or
  // a later one is hindsight; a same-turn role mismatch is malformed; and no
  // blanket same-turn rejection exists any more.
  assert.doesNotMatch(evaluator, /turnIds\.has\(/u, 'no blanket rejection of every prior CU sharing a sequence turn');
  assert.match(evaluator, /turnBoundaries\.set\(cu\.sourceTurnId, \{ firstOrdinal: cu\.ordinalWithinTurn, sourceRole: cu\.sourceRole \}\);/u);
  assert.match(evaluator, /if \(cuIds\.has\(prior\.cuId\)\) throw new ThreadEstablishmentRejectedError\('FUTURE_CONTEXT_FORBIDDEN'\);\s*const boundary = turnBoundaries\.get\(prior\.sourceTurnId\);\s*if \(boundary === undefined\) continue;\s*if \(prior\.ordinalWithinTurn >= boundary\.firstOrdinal\) throw new ThreadEstablishmentRejectedError\('FUTURE_CONTEXT_FORBIDDEN'\);\s*if \(prior\.sourceRole !== boundary\.sourceRole\) throw new ThreadEstablishmentRejectedError\('INVALID_EVALUATION_INPUT'\);/u,
    'same-turn prior CUs are judged by ordinal and role; different turns are left to the T-03B2b SP-native order');
  assert.doesNotMatch(evaluator, /sessionPosition|session_position|\bsp\b/u, 'no SP was added to the boundary to fake global chronology');
  assert.doesNotMatch(evaluator, /Promise\.all/u, 'CUs of one sequence are never evaluated concurrently');
  assert.doesNotMatch(evaluator, /sequence\[[^\]]*\+\s*1\]|sequence\.slice\(/u, 'no look-ahead into later CUs');
  // The fixtures exercise the frozen example and the short-circuit with the fake provider.
  assert.match(evaluatorSpec, /عايز نتكلم عن أحمد تحديدًا/u, 'the frozen THR-08 example is a fixture');
  assert.match(evaluatorSpec, /ALREADY_ESTABLISHED/u);
  assert.match(evaluatorSpec, /ATTRIBUTED_SELECTION_FORBIDDEN/u);
  assert.match(evaluatorSpec, /USER_EVIDENCE_REQUIRED/u);
  assert.match(evaluatorSpec, /RECURRENCE_NOT_PROVEN/u);
  assert.match(evaluatorSpec, /expect\(provider\.requests\)\.toHaveLength\(0\)/u, 'zero-provider short-circuits are proven from what the provider saw');
  assert.match(evaluatorSpec, /FIX-01 \(1\/2\/7\)[\s\S]*FIX-01 \(3\/4\/5\)[\s\S]*FIX-01 \(6\)[\s\S]*FIX-02: TE-03 recurrence[\s\S]*FIX-03: one source turn/u, 'the Targeted Fix R1 proofs exist');
  assert.match(doc, /T-03B2b\s+MUST construct:/u, 'the global-chronology handoff is documented exactly');
  assert.doesNotMatch(evaluatorSpec, /OPENAI_API_KEY|fromEnvironment\(|new OpenAI/u, 'no live provider in the evaluator suite');
});

test('the gate is registered at the root and in API CI after the B1 contracts, MOB-CI-01 is untouched, no new dependency, docs indexed', () => {
  assert.equal(rootPackage.scripts['test:thread-establishment-evaluator-contract'], 'node --test tests/thread-establishment-evaluator-contract.test.mjs');
  assert.match(apiCi, /run: npm run test:thread-establishment-evaluator-contract/u);
  assert.equal((apiCi.match(/test:thread-establishment-evaluator-contract/gu) ?? []).length, 1);
  assert.ok(apiCi.indexOf('test:thread-establishment-evaluator-contract') > apiCi.indexOf('test:conversation-focus-runtime-integration-readiness-contract'), 'runs after the T-03B1b2 static contract');
  assert.ok(apiCi.indexOf('test:thread-establishment-evaluator-contract') < apiCi.indexOf('Apply all migrations to fresh PostgreSQL'), 'runs before the database bootstrap');
  assert.doesNotMatch(mobileCi, /thread/u);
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
  assert.ok('openai' in apiPackage.dependencies);
  for (const name of ['zod', 'ajv', 'uuid', 'nanoid', 'natural', 'compromise', 'franc', 'p-retry', 'retry']) {
    assert.equal(name in (apiPackage.dependencies ?? {}) || name in (apiPackage.devDependencies ?? {}), false, `${name} must not be introduced`);
  }
  // FORWARD-SAFE (R2-02): an exhaustive census of the ROOT toolchain is a global ceiling that
  // any authorized future task trips. What is permanent is that the verifier database driver is
  // declared, alongside the forward-safe denylists this contract already carries.
  assert.ok('pg' in rootPackage.devDependencies, 'the verifier database driver is still declared');
  // Documentation.
  assert.match(doc, /production-inert/u);
  assert.match(doc, /TE-01[\s\S]*TE-02[\s\S]*TE-03/u);
  assert.match(doc, /T-03B2b/u);
  assert.match(doc, /no Thread id/iu);
  assert.match(docsIndex, /\(thread-establishment-evaluator-v1\.md\)/u);
});
