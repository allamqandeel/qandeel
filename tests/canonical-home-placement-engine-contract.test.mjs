// T-03B2b1 - Canonical Home Placement Engine v1 (ANDEEL OSDAP v1): the static
// anti-scope contract and the separate-process replay proof.
//
// Secret-free and CI-runnable. Behaviour is proven by the Jest suites under
// apps/api/src/thread-establishment/home-placement. This contract guards the
// SHAPE of the slice: what exists, that nothing reaches it and it reaches
// nothing durable or later (no migration, no Thread id allocation, no Home row,
// no LF, no lifecycle, no Nest, no database), the exact scheme id and constants,
// BigInt-only canonical arithmetic, the closed origin vocabulary, origin as
// datum and never hierarchy, symmetric MULTIPLE / AMBIGUOUS handling, read-only
// old Homes with no relocation API, the closed request with no semantic /
// viewport channel, an untouched T-03B2a, and - in a separate Node process -
// the byte-for-byte replay of the golden vectors and the 100 / 1,000 / 10,000
// Thread append proofs (task sections 10, 11, 14 and 17).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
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
/** git blob id of the LF-normalized content: the canonical repository bytes. */
const blobId = (path) => {
  const bytes = Buffer.from(read(path), 'utf8');
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
};

/** Executable code only: prose may name a forbidden construct in order to forbid it. */
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/\/\/.*$/gmu, '');

const THREAD_DIR = 'apps/api/src/thread-establishment';
const HOME_DIR = `${THREAD_DIR}/home-placement`;
const PRODUCTION_FILES = [
  'home-placement-engine.ts',
  'home-placement-scenario.ts',
  'home-placement-vectors.ts',
  'home-placement.types.ts',
  'index.ts',
  'sha256-canonical.ts',
];
const SPEC_FILES = ['home-placement-engine.spec.ts', 'home-placement-stress.spec.ts'];
/** The engine proper: everything but the proof fixtures. */
const ENGINE_FILES = PRODUCTION_FILES.filter((name) => name !== 'home-placement-scenario.ts' && name !== 'home-placement-vectors.ts');

/** T-03B2a at canonical main 2a4209fe: byte-identical, by git blob id. */
// RE-PINNED by S8A-03 (D1): the adapter moved to DeepSeek Flash JSON Output (renamed file, index re-export,
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the adapter is provider-neutral again - `brain-thread-establishment.provider.ts` behind the ONE
// structured-brain seam (GPT-6 Luna primary, DeepSeek retained); the schema, prompt and parser are unchanged.
// configuration, adapter spec and evaluator spec); the validator and evaluator service keep their original pins.
const T03B2A_BLOBS = {
  'fake-thread-establishment.provider.ts': 'cb6245af8b2dc2f9db773cf3e3078276a4e82694',
  'index.ts': 'b59b1edc17f6b29dc3b9e5983b4bbdc8a08bfa53' /* RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): re-exports the renamed neutral adapter, was 8d0efe14 */,
  'brain-thread-establishment.provider.spec.ts': '0d816a17f39169dce4afa73aad5666ecbac0e3f5' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): one appended case: a consent refusal is PROVIDER_NOT_COVERED with no request, an unanswerable coverage read stays PROVIDER_ERROR; the existing cases unchanged (was 91ab1de3) */ /* RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): neutral seam, was 15c97b2a */ /* RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9): the ONE establishing judgement also answers the topic's name and its relations to the person's known topics (was ae63b0bd) */,
  'brain-thread-establishment.provider.ts': 'e5454b962215634eecc949982a6a1ea88029f5ec' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): the adapter maps a consent refusal (the binding's NOT_COVERED, which sent nothing) to its own PROVIDER_NOT_COVERED code before the provider-failure mapping; prompt, schema, transport and cost unchanged (was 331e4422) */ /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): the sensitive-inference formation rule appended to the ONE establishing judgement's instructions (prompt v3); schema, transport and cost unchanged (was 0bc13b05) */ /* RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): neutral seam, was 2e4f94d4 */ /* RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9): the ONE establishing judgement also answers the topic's name and its relations to the person's known topics: two schema fields (was e34c43cb) */,
  'thread-establishment-evaluator.service.spec.ts': '0f3b9e4a17d834aaa21a461bd587fd926b9230ac' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): pins the establishment prompt version v3 (was 0da3d073) */ /* RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9): the ONE establishing judgement also answers the topic's name and its relations to the person's known topics (was a3331c50) */,
  'thread-establishment-evaluator.service.ts': '3a7874f5c20114f4c5a31c7af771857d58fd5e67' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): the person's own USER units (already in its input) are passed to the topic-name reading, which drops a name naming a sensitive matter they do not state (repair code TOPIC_NAME_SENSITIVE_NOT_STATED); the prepared result unchanged (was bb24af11) */ /* RE-ANCHORED by INTEL-RECOVERY-01 (was 8440bf21): the neutral provider code carried on the rejection (amendment R-2); then by its completion round: the known topics passed to the judgement and its understanding returned beside the unchanged prepared result (R-8 / R-9) */,
  'thread-establishment-provider.config.ts': 'dbe646df41d6031904f729d19732eafe27a3f8cc' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): the establishment prompt version v2 -> v3 (the sensitive-inference formation rule) (was 8f13ea6c) */ /* RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the role (selection, gate, credential, effort) comes from the ONE role loader, was 57247a0f */ /* RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9): the ONE establishing judgement also answers the topic's name and its relations to the person's known topics: prompt version v1 -> v2 (was 264e3e30) */,
  'thread-establishment-provider.types.ts': '21daf6f4493b1bd9c8acee63cec8c50f97b4da8e' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): the provider error code union gains PROVIDER_NOT_COVERED (a consent refusal, its own outcome); nothing else changed (was 139c5369) */ /* RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9): the ONE establishing judgement also answers the topic's name and its relations to the person's known topics: the request's known topics, the proposal's optional name / relations (was e3d26e95) */,
  'thread-establishment-validator.spec.ts': 'b830569f4ff73c15139490738f305671527641d9',
  'thread-establishment-validator.ts': '9b515e4eb15491e6899a87a887683ebf1a33a92a',
  'thread-establishment.types.ts': 'b88b604b6f1845fbb2dbb5dd1da682062703ee05' /* RE-ANCHORED by INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9): the ONE establishing judgement also answers the topic's name and its relations to the person's known topics: the optional knownTopics input (was b76b1c59) */,
};

/** The pinned outcomes of the deterministic append-growth scenario (also pinned in home-placement-vectors.ts). */
const STRESS_GOLDENS = {
  100: { worldFingerprint: '58fc72e452057ab0ba2543f17b9d1db28abde94d5ebc6109644287f370635391', maxAttempt: 42 },
  1000: { worldFingerprint: 'dcba31edacfa933c442a91a043b55f12999a57a4c6707395c8a124aa2c0ebbce', maxAttempt: 184 },
  10000: { worldFingerprint: '348c972c9c024d2c5cff2e5a194e42f77b3d6a4c11611ccf6ca07665ad0b8937', maxAttempt: 603 },
};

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

const sources = Object.fromEntries(PRODUCTION_FILES.map((name) => [name, read(`${HOME_DIR}/${name}`)]));
const code = Object.fromEntries(Object.entries(sources).map(([name, text]) => [name, stripComments(text)]));
const allCode = Object.values(code).join('\n');
const engineCode = ENGINE_FILES.map((name) => code[name]).join('\n');
const types = code['home-placement.types.ts'];
const engine = code['home-placement-engine.ts'];
const indexModule = code['index.ts'];
const sha = code['sha256-canonical.ts'];
const vectors = code['home-placement-vectors.ts'];
const engineSpec = read(`${HOME_DIR}/home-placement-engine.spec.ts`);
const stressSpec = read(`${HOME_DIR}/home-placement-stress.spec.ts`);

const rootPackage = readJson('package.json');
const apiPackage = readJson('apps/api/package.json');
const apiCi = read('.github/workflows/api-ci.yml');
const mobileCi = read('.github/workflows/mobile-ci.yml');
const conversationModule = read('apps/api/src/conversation/conversation.module.ts');
const conversationService = read('apps/api/src/conversation/conversation.service.ts');
const appModule = read('apps/api/src/app.module.ts');
const b2aContract = read('tests/thread-establishment-evaluator-contract.test.mjs');
const doc = read('docs/canonical-home-placement-engine-v1.md');
const docsIndex = read('docs/README.md');

/** Extracts a frozen `Object.freeze([...] as const)` string vocabulary from the types module. */
function vocabulary(name) {
  const match = types.match(new RegExp(`export const ${name} = Object\\.freeze\\(\\[([\\s\\S]*?)\\] as const\\);`, 'u'));
  assert.ok(match, `${name} is a frozen as-const vocabulary`);
  return [...match[1].matchAll(/'([A-Z0-9_-]+)'/gu)].map((m) => m[1]);
}
const slice = (text, from, to) => {
  const start = text.indexOf(from);
  const end = text.indexOf(to, start + 1);
  assert.ok(start >= 0 && end > start, `slice ${from} .. ${to} exists`);
  return text.slice(start, end);
};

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

test('the T-03B2b1 directory exists exactly, nested under T-03B2a, pure and framework-agnostic; T-03B2a is byte-identical', () => {
  assert.equal(existsSync(new URL(`${HOME_DIR}/`, root)), true);
  const files = listFiles(join(rootPath, HOME_DIR)).map((file) => relative(file, join(rootPath, HOME_DIR))).sort();
  assert.deepEqual(files, [...PRODUCTION_FILES, ...SPEC_FILES].sort(), 'the directory holds exactly the engine, its fixtures and its suites');
  assert.ok(!files.some((name) => /\.module\.|controller|repository|service|migration|binding|provider|\.sql$/u.test(name)), 'no module, controller, repository, service, provider, binding or migration file exists here');
  for (const [name, text] of Object.entries(code)) {
    assert.doesNotMatch(text, /@Injectable\(|@Module\(|@Controller\(|@Inject\(|@Global\(|@Get\(|@Post\(|@UseGuards\(/u, `${name} carries no Nest decorator`);
    assert.doesNotMatch(text, /from '@nestjs\//u, `${name} imports nothing from Nest`);
    assert.doesNotMatch(text, /\bclass \w+Service\b|\bclass \w+Repository\b|\bclass \w+Controller\b/u, `${name} declares no service, repository or controller`);
  }
  // T-03B2a semantics unchanged: every T-03B2a file is byte-identical to canonical main, and its index exports none of this slice.
  for (const [name, expected] of Object.entries(T03B2A_BLOBS)) {
    assert.equal(blobId(`${THREAD_DIR}/${name}`), expected, `${name} is byte-identical to T-03B2a as merged`);
  }
  const b2aTopLevel = readdirSync(join(rootPath, THREAD_DIR), { withFileTypes: true });
  // T-03B2b2 adds exactly the durable payload types, the Thread canonicalizer
  // and its suite beside the frozen T-03B2a files; that trio is pinned by
  // tests/durable-thread-home-same-sp-substrate-contract.test.mjs. No T-03B2a
  // file may be added or removed, and none of the three may reach this engine.
  const B2B2_FILES = ['durable-thread-canonicalizer.spec.ts', 'durable-thread-canonicalizer.ts', 'durable-thread-payload.types.ts'];
  // T-03B2b3 adds exactly the production-inert combined B1+B2 runtime, its lazy
  // Thread binding and the deterministic Conversational-Origin mapper, pinned by
  // tests/thread-runtime-integration-readiness-contract.test.mjs. None of them
  // may reach this engine either: the DATABASE is the only placement authority,
  // and no Home coordinate crosses the runtime boundary in either direction.
  const B2B3_FILES = [
    'conversation-thread-establishment.service.spec.ts', 'conversation-thread-establishment.service.ts',
    'conversation-thread-runtime-mapper.spec.ts', 'conversation-thread-runtime-mapper.ts',
    'conversation-thread-runtime.repository.spec.ts', 'conversation-thread-runtime.repository.ts',
    'conversation-thread-runtime.types.ts', 'conversational-origin-mapper.spec.ts',
    'conversational-origin-mapper.ts', 'thread-establishment-binding.ts',
  ];
  // INTEL-RECOVERY-01 completion round (C1 / C2, amendment R-8 / R-9) adds exactly the pure understanding normaliser of
  // the establishing judgement (a topic's name and its relations; no Thread id, no Home, no import) and its suite.
  const INTEL_RECOVERY_FILES = ['thread-understanding.spec.ts', 'thread-understanding.ts'];
  for (const name of INTEL_RECOVERY_FILES) {
    assert.doesNotMatch(read(`${THREAD_DIR}/${name}`), /home-placement|placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|osdap/iu,
      `${name} never reaches the engine`);
  }
  assert.deepEqual(b2aTopLevel.filter((entry) => entry.isFile()).map((entry) => entry.name).sort(),
    [...Object.keys(T03B2A_BLOBS), ...B2B2_FILES, ...B2B3_FILES, ...INTEL_RECOVERY_FILES].sort(), 'no T-03B2a file was added or removed');
  for (const name of [...B2B2_FILES, ...B2B3_FILES]) {
    assert.doesNotMatch(stripComments(read(`${THREAD_DIR}/${name}`)),
      /home-placement|placeCanonicalHome|resolveThreadHome|CanonicalHomePlacement|ANDEEL_OSDAP|OSDAP|HomePlacementRequest/u,
      `${name} carries no permanent placement: the database is the only placement authority`);
  }
  assert.deepEqual(b2aTopLevel.filter((entry) => entry.isDirectory()).map((entry) => entry.name), ['home-placement']);
  assert.match(b2aContract, /assert\.deepEqual\(directories, \['home-placement'\]/u, 'the T-03B2a contract pins this directory as the only nested slice');
  assert.match(b2aContract, /assert\.doesNotMatch\(code\['index\.ts'\], \/home-placement\/u/u, 'the T-03B2a contract pins its index as not re-exporting the engine');
});

test('the scheme id, engine version, digest domain and every v1 constant are pinned exactly, in BigInt (task sections 2, 3, 7)', () => {
  assert.match(types, /export const CANONICAL_HOME_PLACEMENT_SCHEME = 'QANDEEL_OSDAP_V1' as const;/u);
  assert.match(types, /export const CANONICAL_HOME_PLACEMENT_ENGINE_VERSION = 'canonical-home-placement-engine-v1' as const;/u);
  assert.match(types, /export const OSDAP_DIGEST_DOMAIN = 'qandeel-osdap-v1' as const;/u);
  assert.match(types, /export type WorldCoord = bigint;/u);
  assert.match(types, /export const MIN_COORD: WorldCoord = -\(2n \*\* 62n\);/u);
  assert.match(types, /export const MAX_COORD: WorldCoord = 2n \*\* 62n - 1n;/u);
  assert.match(types, /export const HOME_STEP: WorldCoord = 1_000_000n;/u);
  assert.match(types, /export const MIN_HOME_SEPARATION: WorldCoord = 250_000n;/u);
  assert.match(types, /export const CANDIDATES_PER_SHELL = 32 as const;/u);
  assert.match(types, /export const MAX_ATTEMPTS = 8192 as const;/u);
  assert.match(types, /export const CANONICAL_IDENTITY_PATTERN = \/\^\[A-Za-z0-9\]\[A-Za-z0-9\._:-\]\{0,127\}\$\/u;/u);
  assert.equal((allCode.match(/'QANDEEL_OSDAP_V/gu) ?? []).length, 1, 'exactly one scheme literal exists; every other use goes through the constant');
  assert.equal((allCode.match(/'qandeel-osdap-v/gu) ?? []).length, 1, 'exactly one digest domain literal exists');
  assert.equal((engineCode.match(/MIN_COORD|MAX_COORD|HOME_STEP|MIN_HOME_SEPARATION|CANDIDATES_PER_SHELL|MAX_ATTEMPTS/gu) ?? []).length > 6, true, 'the constants are consumed by name');
  assert.doesNotMatch(engine, /\b(?:1_000_000|1000000|250_000|250000|8192|8_192|62)n?\b/u, 'the engine never restates a constant as a literal');
  assert.match(engine, /export const SEPARATION_CELL_SHIFT = 18n;/u);
  assert.match(engine, /if \(MIN_HOME_SEPARATION > 1n << SEPARATION_CELL_SHIFT\) \{\s*throw new RangeError/u, 'the index cell is proven to cover the minimum separation at module load');
});

test('canonical arithmetic is BigInt only: no floating point, no number coordinate, no random source, no clock, no locale (task sections 3, 7, 10)', () => {
  assert.doesNotMatch(engineCode, /Math\.|parseFloat|parseInt|Number\(|toFixed|toPrecision|toExponential|toLocale|localeCompare|Intl\.|Date\.now|new Date|performance\.now|setTimeout|setInterval|randomUUID|randomBytes|randomInt|getRandomValues|process\.hrtime/u);
  assert.doesNotMatch(engineCode, /\b(?:x|y|baseX|baseY|dx|dy|radius|sumX|sumY|cellX|cellY)\s*:\s*number\b/u, 'no coordinate, offset, radius or cell is a number');
  assert.match(types, /export interface CanonicalExistingHome \{\s*readonly threadId: string;\s*readonly x: WorldCoord;\s*readonly y: WorldCoord;\s*\}/u);
  assert.match(types, /export interface CanonicalHomePlacement \{\s*readonly scheme: CanonicalHomePlacementScheme;\s*readonly x: WorldCoord;\s*readonly y: WorldCoord;\s*readonly attempt: number;\s*readonly baseX: WorldCoord;\s*readonly baseY: WorldCoord;\s*readonly worldFingerprint: string;\s*readonly originFingerprint: string;\s*\}/u,
    'the result is exactly scheme + x + y + attempt + base + fingerprints: no parent, no member, no pixel, no viewport');
  assert.match(engine, /if \(typeof x !== 'bigint' \|\| typeof y !== 'bigint'\) throw reject\('INVALID_PLACEMENT_INPUT', index\);/u, 'a number coordinate is rejected at runtime');
  // Every arithmetic step is pinned as exact integer arithmetic.
  assert.match(engine, /return dividend % divisor < 0n \? quotient - 1n : quotient;/u, 'floor division toward negative infinity');
  assert.match(engine, /return 1n \+ BigInt\(attempt\) \/ BigInt\(CANDIDATES_PER_SHELL\);/u, 'shell = 1 + floor(attempt / 32) in BigInt');
  assert.match(engine, /return HOME_STEP \* shellForAttempt\(attempt\);/u);
  assert.match(engine, /for \(let position = 0; position < 16; position \+= 1\) uX = \(uX << 8n\) \| BigInt\(digest\[position\]\);\s*for \(let position = 16; position < 32; position \+= 1\) uY = \(uY << 8n\) \| BigInt\(digest\[position\]\);/u,
    'uX / uY are the two 128-bit digest halves, big-endian, by shift and or');
  assert.match(engine, /return \(unsigned % \(2n \* radius \+ 1n\)\) - radius;/u, 'the square mapping is an exact modulus');
  assert.match(engine, /return \(radius \+ 1n\) \/ 2n;/u, 'ceil(radius / 2) in BigInt');
  assert.match(engine, /if \(maxBig\(ax, ay\) >= boundary\) return Object\.freeze\(\{ dx, dy \}\);\s*if \(ax >= ay\) return Object\.freeze\(\{ dx: signBig\(dx\) \* boundary, dy \}\);\s*return Object\.freeze\(\{ dx, dy: signBig\(dy\) \* boundary \}\);/u,
    'inner-square projection: dominant component to the nearest signed outer-half boundary, x on ties');
  assert.match(engine, /return value < 0n \? -1n : 1n;/u, 'zero counts as positive');
  assert.match(engine, /return coordinate >> SEPARATION_CELL_SHIFT;/u, 'index cells floor by arithmetic shift');
  assert.match(engine, /if \(left < right\) return -1;\s*if \(left > right\) return 1;\s*return 0;/u, 'identity order is UTF-16 code-unit order, never locale');
  assert.match(engine, /`\$\{home\.threadId\}\\t\$\{home\.x\}\\t\$\{home\.y\}\\n`/u, 'canonical line = threadId TAB x TAB y LF, decimal BigInt');
  assert.match(engine, /return sha256Hex\(`\$\{CANONICAL_HOME_PLACEMENT_SCHEME\}\\n\$\{ordered\.map\(serializeHome\)\.join\(''\)\}`\);/u, 'world fingerprint = scheme + ordered lines');
  assert.match(engine, /return sha256Hex\(`\$\{origin\.state\}\\n\$\{ordered\.map\(serializeHome\)\.join\(''\)\}`\);/u, 'origin fingerprint = state + ordered lines');
  assert.match(engine, /`\$\{OSDAP_DIGEST_DOMAIN\}\|\$\{seed\.userWorldId\}\|\$\{seed\.newThreadId\}\|\$\{seed\.originFingerprint\}\|\$\{seed\.worldFingerprint\}\|\$\{attempt\}`/u, 'the per-attempt digest input, exactly');
  assert.deepEqual([...sha.matchAll(/from\s+'([^']+)'/gu)].map((m) => m[1]), ['node:crypto'], 'the hashing primitive uses Node crypto alone');
  assert.equal((sha.match(/createHash\('sha256'\)/gu) ?? []).length, 2);
  assert.doesNotMatch(allCode, /createHash\('(?!sha256')/u, 'sha256 is the only digest');
});

test('the origin vocabulary is closed; origin guides the base and nothing else; MULTIPLE / AMBIGUOUS are symmetric; NONE fabricates no parent (task sections 1, 5, 12)', () => {
  assert.deepEqual(vocabulary('CONVERSATIONAL_ORIGIN_STATES'), ['NONE', 'RESOLVED', 'MULTIPLE', 'AMBIGUOUS']);
  assert.deepEqual(vocabulary('CANONICAL_HOME_PLACEMENT_REJECTION_REASONS'), [
    'INVALID_PLACEMENT_INPUT', 'DUPLICATE_EXISTING_THREAD_ID', 'DUPLICATE_EXISTING_PLACEMENT', 'EXISTING_HOME_OUT_OF_BOUNDS', 'THREAD_ALREADY_PLACED',
    'INVALID_ORIGIN_CARDINALITY', 'DUPLICATE_ORIGIN_HOME', 'UNKNOWN_ORIGIN_HOME', 'ORIGIN_HOME_MISMATCH', 'CANONICAL_PLACEMENT_CAPACITY_EXHAUSTED',
  ]);
  assert.match(types, /\{ readonly state: 'NONE' \}\s*\|\s*\{ readonly state: 'RESOLVED'; readonly homes: readonly \[CanonicalExistingHome\] \}\s*\|\s*\{ readonly state: 'MULTIPLE'; readonly homes: readonly CanonicalExistingHome\[\] \}\s*\|\s*\{ readonly state: 'AMBIGUOUS'; readonly homes: readonly CanonicalExistingHome\[\] \};/u,
    'origin is exactly the four states with grounded members and nothing else - no primary, no weight, no confidence');
  assert.doesNotMatch(allCode, /PRIMARY|primaryOrigin|primaryThread|parentThread|originEdge|originHierarchy|isTrueOrigin|trueOrigin/u);
  // The seed point: datum for NONE, the one Home for RESOLVED, the same symmetric barycenter for MULTIPLE and AMBIGUOUS.
  const seed = slice(engine, 'export function originSeedPoint(', 'function serializeHome(');
  assert.match(seed, /if \(origin\.homes\.length === 0\) return Object\.freeze\(\{ baseX: 0n, baseY: 0n \}\);/u, 'NONE seeds at the world datum');
  assert.match(seed, /const count = BigInt\(origin\.homes\.length\);\s*return Object\.freeze\(\{ baseX: floorDiv\(sumX, count\), baseY: floorDiv\(sumY, count\) \}\);/u, 'the exact integer barycenter over ALL members');
  assert.doesNotMatch(seed, /RESOLVED|MULTIPLE|AMBIGUOUS|state|\[0\]|primary|first|nearest|closest|weight/u, 'the seed point never branches on the origin state and never prefers a member');
  assert.match(engine, /if \(state === 'RESOLVED' \? members\.length !== 1 : members\.length < 2\) throw reject\('INVALID_ORIGIN_CARDINALITY'\);/u);
  assert.match(engine, /if \(seen\.has\(candidate\.threadId\)\) throw reject\('DUPLICATE_ORIGIN_HOME', index\);/u);
  assert.match(engine, /if \(known === undefined\) throw reject\('UNKNOWN_ORIGIN_HOME', index\);/u);
  assert.match(engine, /if \(known\.x !== candidate\.x \|\| known\.y !== candidate\.y\) throw reject\('ORIGIN_HOME_MISMATCH', index\);/u, 'an origin member is an existing Home with identical coordinates');
  assert.match(engine, /homes: Object\.freeze\(grounded\.sort\(compareHomes\)\)/u, 'origin members are canonically ordered: permutation cannot matter');
  // The search consumes origin ONLY as the base point: no nearest-neighbour, no distance to origin, no direction constraint.
  const search = slice(engine, 'export function searchAdmissiblePlacement(', 'export function placeCanonicalHome(');
  assert.doesNotMatch(search, /origin|nearest|closest|angle|direction|quadrant|toward/u);
  assert.doesNotMatch(engineCode, /nearest|closest|angle|atan|cos\(|sin\(|sqrt|hypot|euclid/iu);
});

test('old Homes are read-only, there is no relocation API, growth is append-only and first-admissible-wins, exhaustion fails closed (task sections 7, 8, 11)', () => {
  assert.match(engine, /return Object\.freeze\(\{ threadId, x, y \}\);/u, 'every existing Home is copied once into a frozen object');
  assert.doesNotMatch(engineCode, /\.(?:x|y|threadId|baseX|baseY|attempt)\s*=[^=]/u, 'no field of a Home, a base or a result is ever assigned');
  assert.doesNotMatch(engineCode, /relocat|rebalanc|re-?layout|reflow|compact|optimi[sz]|migrat|shuffle|\.splice\(|\.reverse\(\)|second pass|retry/iu, 'no relocation, re-layout, optimization or second pass exists');
  assert.match(engine, /if \(byId\.has\(newThreadId\)\) throw reject\('THREAD_ALREADY_PLACED'\);/u, 'the engine refuses a Thread that already holds a Home');
  assert.match(engine, /if \(!index\.insertUnique\(home\)\) throw reject\('DUPLICATE_EXISTING_PLACEMENT', position\);/u);
  assert.match(engine, /if \(byId\.has\(home\.threadId\)\) throw reject\('DUPLICATE_EXISTING_THREAD_ID', position\);/u);
  assert.match(engine, /if \(!isWithinCoordinateBounds\(home\.x, home\.y\)\) throw reject\('EXISTING_HOME_OUT_OF_BOUNDS', position\);/u);
  assert.match(engine, /for \(let attempt = 0; attempt < MAX_ATTEMPTS; attempt \+= 1\) \{\s*const candidate = candidateForAttempt\(seed, base, attempt\);\s*if \(!isWithinCoordinateBounds\(candidate\.x, candidate\.y\)\) continue;\s*if \(!index\.isAdmissible\(candidate\)\) continue;\s*return Object\.freeze\(\{ x: candidate\.x, y: candidate\.y, attempt \}\);\s*\}\s*throw reject\('CANONICAL_PLACEMENT_CAPACITY_EXHAUSTED'\);/u,
    'first admissible candidate in attempt order wins; out-of-bound candidates are skipped, never clamped; exhaustion fails closed');
  assert.doesNotMatch(engineCode, /clamp|wrap|MAX_COORD - |MIN_COORD \+ |% MAX_COORD|% \(MAX_COORD/u, 'nothing is clamped or wrapped at the technical bound');
  assert.match(engine, /if \(chebyshevDistance\(candidate, home\) < MIN_HOME_SEPARATION\) return home;/u, 'admissibility is the exact Chebyshev test against every neighbouring Home');
  assert.match(engine, /return maxBig\(absBig\(left\.x - right\.x\), absBig\(left\.y - right\.y\)\);/u);
  assert.doesNotMatch(engineCode, /(?:distance|separation|Distance|Separation)\s*(?:<|<=|>|>=)\s*\d/u, 'no separation literal beside the constant');
  // The public engine binds the search to the REAL fingerprints of the validated request, once.
  assert.match(engine, /const worldFingerprint = fingerprintWorld\(validated\.existingHomes\);\s*const originFingerprint = fingerprintOrigin\(validated\.origin\);\s*const found = searchAdmissiblePlacement\(\s*\{ userWorldId: validated\.userWorldId, newThreadId: validated\.newThreadId, originFingerprint, worldFingerprint \},\s*\{ x: baseX, y: baseY \},\s*validated\.index,\s*\);/u);
  assert.equal((engine.match(/searchAdmissiblePlacement\(/gu) ?? []).length, 2, 'declared once, called once');
  assert.equal((engine.match(/placeCanonicalHome\(/gu) ?? []).length, 1, 'the engine never calls itself');
  // The consumer rule keeps the engine off every non-establishment path.
  assert.match(engine, /if \(committedHome !== null\) return Object\.freeze\(\{ outcome: 'COMMITTED_HOME_KEPT', home: committedHome \}\);\s*return Object\.freeze\(\{ outcome: 'NEW_HOME_PLACED', placement: placeNew\(\) \}\);/u);
  assert.match(engineSpec, /resolveThreadHome\(committed, engine\)/u);
  assert.match(engineSpec, /expect\(engine\)\.not\.toHaveBeenCalled\(\)/u, 'the refinement / reopen no-op proof observes the engine spy');
  assert.match(engineSpec, /'THREAD_ALREADY_PLACED'\)/u);
  assert.match(engineSpec, /'CANONICAL_PLACEMENT_CAPACITY_EXHAUSTED'\)/u);
  assert.match(engineSpec, /floorDiv\(-7n, 2n\)\)\.toBe\(-4n\)/u);
  assert.match(engineSpec, /projectToOuterHalf\(0n, 0n, r\)/u);
  assert.match(engineSpec, /point\(249_999n, 0n\)/u, 'one unit below the minimum is proven refused');
  assert.match(stressSpec, /runStressScenario\(100\)/u);
  assert.match(stressSpec, /runStressScenario\(1_000\)/u);
});

test('the request is closed at type level and at runtime: no semantic-geography, label, count, relation, viewport or device channel, no extension bag (task sections 4, 13)', () => {
  assert.match(types, /export interface HomePlacementRequest \{\s*readonly userWorldId: string;\s*readonly newThreadId: string;\s*readonly origin: ConversationalOrigin;\s*readonly existingHomes: readonly CanonicalExistingHome\[\];\s*\}/u,
    'the request is exactly four fields');
  assert.doesNotMatch(types, /Record<|\[key: string\]|\bunknown\b|\bany\b|metadata|\bextensions?\b|\bextra\b|\boptions\b|\bcontext\b/u, 'no extension bag, index signature or open field exists in the public types');
  assert.match(engine, /const REQUEST_KEYS = Object\.freeze\(\['existingHomes', 'newThreadId', 'origin', 'userWorldId'\] as const\);/u);
  assert.match(engine, /const HOME_KEYS = Object\.freeze\(\['threadId', 'x', 'y'\] as const\);/u);
  assert.match(engine, /const ORIGIN_NONE_KEYS = Object\.freeze\(\['state'\] as const\);/u);
  assert.match(engine, /const ORIGIN_MEMBER_KEYS = Object\.freeze\(\['homes', 'state'\] as const\);/u);
  assert.match(engine, /if \(!isRecord\(raw\) \|\| !hasExactKeys\(raw, REQUEST_KEYS\)\) throw reject\('INVALID_PLACEMENT_INPUT'\);/u, 'an extra request key is rejected at runtime');
  assert.match(engine, /if \(!isRecord\(value\) \|\| !hasExactKeys\(value, HOME_KEYS\)\) throw reject\('INVALID_PLACEMENT_INPUT', index\);/u, 'an extra Home key is rejected at runtime');
  assert.equal((engine.match(/Record<string, unknown>/gu) ?? []).length, 2, 'the only Record type is the two narrowing guards, never a field');
  for (const forbidden of ['similarity', 'embedding', 'confidence', 'importance', 'rank', 'score', 'reading', 'Reading', 'evidenceStrength', 'relationCount', 'connectionCount', 'relation',
    'emotion', 'sentiment', 'priority', 'popularity', 'viewport', 'screen', 'device', 'label', 'Label', 'committedText', 'metadata', 'weight', 'strength', 'intensity', 'frequency', 'recency',
    'timestamp', 'createdAt', 'pixel', 'render', 'camera', 'zoom', 'level', 'generation', 'hierarchy', 'parent', 'child', 'cluster', 'semantic', 'Semantic', 'TE-0', 'path']) {
    assert.equal(allCode.includes(forbidden), false, `no ${forbidden} channel exists in the engine or its fixtures`);
  }
  assert.match(engineSpec, /\/\/ @ts-expect-error - the closed request type has no similarity channel\s*similarity: 0\.9,/u, 'the type-level closure is proven');
  assert.equal((engineSpec.match(/@ts-expect-error/gu) ?? []).length, 3);
  assert.match(engineSpec, /\{ viewport: \{ width: 375 \} \},\s*\{ device: 'phone' \},/u, 'the runtime closure is proven for viewport and device');
});

test('no database, Supabase, Nest, runtime, mobile, provider or B1 / B2a import; only ./ and node:crypto; nothing reaches the slice (task sections 15, 16)', () => {
  for (const forbidden of ['serviceApi', 'dataApi', 'SupabaseClient', '.rpc(', '.rpc<', "from 'pg'", 'INSERT INTO', 'UPDATE ', 'CREATE TABLE', 'fs.', 'writeFile', 'readFile', 'fetch(',
    '@andeel/runtime', 'apps/mobile', 'react-native', 'expo-router', 'ConversationService', 'ConversationModule', 'process.env', 'openai', 'OpenAI', 'anthropic', 'WebSocket', 'EventSource',
    'thread-establishment.types', 'thread-establishment-validator', 'thread-establishment-evaluator', 'conversational-focus', 'conversation-unit', 'durable-focus', 'ThreadEstablishment', 'validateThreadEstablishmentProposal']) {
    assert.equal(allCode.includes(forbidden), false, `the T-03B2b1 boundary must not contain ${forbidden}`);
  }
  for (const [name, text] of Object.entries(code)) {
    for (const match of text.matchAll(/from\s+'([^']+)'/gu)) {
      const specifier = match[1];
      if (specifier.startsWith('./')) continue;
      assert.equal(specifier, 'node:crypto', `${name} imports ${specifier}; only ./* and node:crypto are allowed`);
      assert.equal(name, 'sha256-canonical.ts', 'only the hashing primitive reaches node:crypto');
    }
    assert.doesNotMatch(text, /require\(/u, `${name} uses no require()`);
    assert.doesNotMatch(text, /\bimport\(/u, `${name} uses no dynamic import()`);
    assert.doesNotMatch(text, /\.\.\//u, `${name} never imports outside the directory`);
  }
  // The public surface is exactly the closed types, the engine and the consumer rule; seams and fixtures stay by-path.
  assert.equal(indexModule.trim(), "export * from './home-placement.types';\nexport { placeCanonicalHome, resolveThreadHome } from './home-placement-engine';");
  assert.doesNotMatch(vectors, /placeCanonicalHome\(/u, 'the vectors are data, not a second engine');
  // Nothing in the API runtime, scripts, database or mobile references the slice.
  const referencing = listFiles(join(rootPath, 'apps/api/src'))
    .map((file) => relative(file))
    .filter((file) => !file.startsWith(`${HOME_DIR}/`))
    .filter((file) => /home-placement|placeCanonicalHome|resolveThreadHome|CanonicalHomePlacement|ANDEEL_OSDAP|OSDAP|HomePlacementRequest/u.test(stripComments(read(file))));
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migration 0249, DEC-11 "prevented at once" includes caches, 2026-12-15; a
  // declared re-anchor): the API in-process cache census SPEC (cognition/in-process-cache.census.spec.ts, a test, never
  // runtime) NAMES the engine's one class-level Map by its path, as a string, so that a new cache fails the census until it is
  // reviewed. It imports nothing of the slice and calls nothing of it, which is asserted below; no runtime path reaches it.
  const ISR01_CACHE_CENSUS = 'apps/api/src/cognition/in-process-cache.census.spec.ts';
  assert.deepEqual(referencing, [ISR01_CACHE_CENSUS], 'T-03B2b1 is production-inert: no runtime path reaches it');
  assert.doesNotMatch(stripComments(read(ISR01_CACHE_CENSUS)), /from\s+'[^']*home-placement[^']*'|require\([^)]*home-placement|placeCanonicalHome|resolveThreadHome|CanonicalHomePlacement|HomePlacementRequest/u,
    'the 0249 cache census names a path only: it imports and calls nothing of the slice');
  for (const [name, text] of [['ConversationModule', conversationModule], ['ConversationService', conversationService], ['AppModule', appModule]]) {
    assert.doesNotMatch(stripComments(text), /home-placement|HomePlacement|OSDAP|Home Anchor|homeAnchor|home_anchor/u, `${name} is untouched by T-03B2b1`);
  }
  // T-03B2b2 owns the DURABLE side: migration 0068 mirrors QANDEEL_OSDAP_V1 in
  // PostgreSQL, and its verifier and database contract replay the golden
  // vectors against it. Those three files are the only ones under database/
  // that may name the scheme, and they never import this TypeScript engine.
  const B2B2_DATABASE_FILES = [
    'database/migrations/0068_durable_thread_home_same_sp_substrate_v1.sql',
    'database/verify-migration-0068.mjs',
    'database/tests/durable-thread-home-same-sp-substrate-v1.test.mjs',
  ];
  // T-03B3's migration 0070 CALLS the frozen 0068 persist path for a NEW
  // establishment and computes no placement of its own; its verifier and its
  // database contract read the stored Home only to prove a reused Thread keeps
  // it byte-for-byte. None of the three defines, mirrors or calls an engine.
  // T-03D's migration 0071 (the FINAL chain + cutover) likewise CALLS the frozen
  // 0068 persist path for a NEW establishment inside its own per-Moment writer
  // and computes no placement of its own; its verifier and database contract
  // read nothing spatial beyond proving a reused Thread keeps its Home.
  const B3_DATABASE_FILES = [
    'database/migrations/0070_thread_lifecycle_cross_session_continuity_v1.sql',
    'database/verify-migration-0070.mjs',
    'database/tests/thread-lifecycle-cross-session-continuity-v1.test.mjs',
    'database/migrations/0071_effective_live_focus_final_semantic_chain_cutover_v1.sql',
    'database/verify-migration-0071.mjs',
    'database/tests/effective-live-focus-final-semantic-chain-cutover-v1.test.mjs',
  ];
  for (const file of [...listFiles(join(rootPath, 'apps/api/scripts')), ...listFiles(join(rootPath, 'apps/mobile/src')), ...listFiles(join(rootPath, 'database'))].map((f) => relative(f))) {
    if (B2B2_DATABASE_FILES.includes(file)) {
      assert.doesNotMatch(read(file), /placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement/u,
        `${file} mirrors the frozen scheme in SQL and never calls the TypeScript engine`);
      continue;
    }
    if (B3_DATABASE_FILES.includes(file)) {
      assert.doesNotMatch(read(file), /home-placement|placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|CREATE (?:OR REPLACE )?FUNCTION public\.(?:osdap_|compute_canonical_home_placement)/u,
        `${file} reuses the stored Home and never defines, mirrors or calls an engine`);
      continue;
    }
    // RE-ANCHORED by S8B-07 CP2-B REPLAY-DIST-01 (0208, record §23.23), declared: the 0208 verifier's historical-name
    // fixture inserts ONE Home row for a fixture Thread (the projection reads the ONE Home of a known Thread), so the row
    // carries the frozen scheme id and engine version as two literal column values, each exactly once. It computes,
    // mirrors or calls no engine, defines no function and imports nothing of the slice. Exempt on exactly those terms.
    // INTEL-RECOVERY-01 completion round (0210), declared on the 0208 verifier's terms: its name fixture inserts ONE Home
    // row per fixture Thread (placed by the unit's position), the scheme id and engine version each a literal value exactly
    // once. It computes, mirrors or calls no engine and defines no function.
    // MAP-RECOVERY-01 FIX-2 (0211), declared on the 0210 verifier's exact terms: its relation fixture inserts ONE Home row
    // per fixture Thread (the current-world read joins the Home), the scheme id and engine version each a literal value
    // exactly once. It computes, mirrors or calls no engine and defines no function.
    // CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-1 (0213; the Product Owner's Final PO Decisions, 2026-12-03, D-CTKL-02), declared on
    // the 0210 / 0211 verifiers' exact terms: its topic fixture inserts ONE Home row per fixture Thread (E-C and the
    // relation reads join the Home), the scheme id and engine version each a literal value exactly once. It computes,
    // mirrors or calls no engine and defines no function; the one CREATE OR REPLACE FUNCTION text it carries is the
    // locator of 0150's batch core statement, which it compares against 0213's re-statement (BODY_EXACT), never defines.
    if (file === 'database/verify-migration-0213.mjs') {
      const text = read(file);
      assert.equal((text.match(/OSDAP/gu) ?? []).length, 1, `${file} names the scheme exactly once, as a fixture value`);
      assert.equal((text.match(/home-placement/gu) ?? []).length, 1, `${file} names the engine version exactly once, as a fixture value`);
      assert.match(text, /'QANDEEL_OSDAP_V1', \$6, 9, 0, \$6, 9,/u, `${file} the scheme is a literal value of the one fixture Home`);
      assert.match(text, /'canonical-home-placement-engine-v1', \$3, \$4, \$5, 2\)/u, `${file} the engine version is a literal value of the one fixture Home`);
      assert.equal((text.match(/INSERT INTO public\.conversation_thread_homes/gu) ?? []).length, 1, `${file} inserts exactly one fixture Home`);
      assert.doesNotMatch(text, /placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|compute_canonical_home_placement|osdap_/u,
        `${file} never defines, mirrors or calls an engine`);
      assert.deepEqual(text.match(/CREATE (?:OR REPLACE )?FUNCTION[^'`)]*/gu), ['CREATE OR REPLACE FUNCTION public.execute_post_response_hypothesis_update_batch_v1_core('],
        `${file} names one function-creating statement: the locator of the 0150 batch core it compares, not a definition`);
      continue;
    }
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0219, D-CTKL-14), declared on the 0210 / 0211 verifiers' exact terms:
    // the 0219 verifier's topic fixture inserts ONE Home row per fixture Thread (the topic knowledge read joins the Home),
    // the scheme id and engine version each a literal value exactly once; it computes, mirrors or calls no engine and
    // defines no function.
    if (file === 'database/verify-migration-0210.mjs' || file === 'database/verify-migration-0211.mjs' || file === 'database/verify-migration-0219.mjs') {
      const text = read(file);
      assert.equal((text.match(/OSDAP/gu) ?? []).length, 1, `${file} names the scheme exactly once, as a fixture value`);
      assert.equal((text.match(/home-placement/gu) ?? []).length, 1, `${file} names the engine version exactly once, as a fixture value`);
      assert.match(text, /'QANDEEL_OSDAP_V1', \$6, 9, 0, \$6, 9,/u, `${file} the scheme is a literal value of the one fixture Home`);
      assert.match(text, /'canonical-home-placement-engine-v1', \$3, \$4, \$5, 2\)/u, `${file} the engine version is a literal value of the one fixture Home`);
      assert.equal((text.match(/INSERT INTO public\.conversation_thread_homes/gu) ?? []).length, 1, `${file} inserts exactly one fixture Home`);
      assert.doesNotMatch(text, /placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|compute_canonical_home_placement|osdap_|CREATE (?:OR REPLACE )?FUNCTION/u,
        `${file} never defines, mirrors or calls an engine`);
      continue;
    }
    if (file === 'database/verify-migration-0208.mjs') {
      const text = read(file);
      assert.equal((text.match(/OSDAP/gu) ?? []).length, 1, `${file} names the scheme exactly once, as a fixture value`);
      assert.equal((text.match(/home-placement/gu) ?? []).length, 1, `${file} names the engine version exactly once, as a fixture value`);
      assert.match(text, /'QANDEEL_OSDAP_V1', 7, 9, 0, 7, 9,/u, `${file} the scheme is a literal value of the one fixture Home`);
      assert.match(text, /'canonical-home-placement-engine-v1', \$3, \$4, \$5, 2\)/u, `${file} the engine version is a literal value of the one fixture Home`);
      assert.equal((text.match(/INSERT INTO public\.conversation_thread_homes/gu) ?? []).length, 1, `${file} inserts exactly one fixture Home`);
      assert.doesNotMatch(text, /placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|compute_canonical_home_placement|osdap_|thread-establishment|CREATE (?:OR REPLACE )?FUNCTION/u,
        `${file} never defines, mirrors or calls an engine`);
      continue;
    }
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (0236 / 0237 / 0241 / 0247 / 0250 / 0252, 2026-12-15; a declared
    // re-anchor), on the 0210 / 0211 / 0219 verifiers' exact terms: each ISR-01 verifier's topic fixture inserts ONE Home row
    // per fixture Thread (the fences, the erasure, the deletion routes and the held semantics act on a real topic), the scheme
    // id and engine version each a literal value exactly once. It computes, mirrors or calls no engine. The 0247 verifier's
    // only function-creating statements are its three negative controls (in-place redefinitions of cognition_private
    // functions, rolled back), never an engine.
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-3 / DEC-17, 0257, 2026-12-15; a declared re-anchor):
    // the 0257 verifier's topic fixture is the same one Home row on the same terms.
    if (['0236', '0237', '0241', '0247', '0250', '0252', '0257'].some((n) => file === `database/verify-migration-${n}.mjs`)) {
      const text = read(file);
      assert.equal((text.match(/OSDAP/gu) ?? []).length, 1, `${file} names the scheme exactly once, as a fixture value`);
      assert.equal((text.match(/home-placement/gu) ?? []).length, 1, `${file} names the engine version exactly once, as a fixture value`);
      assert.match(text, /'QANDEEL_OSDAP_V1', \$6, 9, 0, \$6, 9,/u, `${file} the scheme is a literal value of the one fixture Home`);
      assert.match(text, /'canonical-home-placement-engine-v1', \$3, \$4, \$5, 2\)/u, `${file} the engine version is a literal value of the one fixture Home`);
      assert.equal((text.match(/INSERT INTO public\.conversation_thread_homes/gu) ?? []).length, 1, `${file} inserts exactly one fixture Home`);
      assert.doesNotMatch(text, /placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|compute_canonical_home_placement|osdap_/u,
        `${file} never defines, mirrors or calls an engine`);
      assert.deepEqual([...text.matchAll(/CREATE (?:OR REPLACE )?FUNCTION ([^\s(]+)/gu)].map((m) => m[1]),
        // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259 is applied the
        // 0247 verifier's closure control empties the closure RELATION instead (owner_deletion_closure_v1), rolled back the same way.
        file.endsWith('0247.mjs') ? ['cognition_private.owner_deletion_closure_v1', 'cognition_private.in_deletion_closure_v1', '${fn.replace', '${fn.replace'] : [],
        `${file} creates no function beyond its rolled-back negative controls`);
      continue;
    }
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 0259, 2026-12-15; a declared re-anchor): the
    // 0259 verifier's equivalence world inserts ONE Home row per fixture Thread (its topic-name items and the reply's topic
    // names act on real topics), the scheme id and the engine version each a literal value exactly once, its coordinates
    // fixture values. It computes, mirrors or calls no engine and defines no function.
    if (file === 'database/verify-migration-0259.mjs') {
      const text = read(file);
      assert.equal((text.match(/OSDAP/gu) ?? []).length, 1, `${file} names the scheme exactly once, as a fixture value`);
      assert.equal((text.match(/home-placement/gu) ?? []).length, 1, `${file} names the engine version exactly once, as a fixture value`);
      assert.match(text, /'QANDEEL_OSDAP_V1', \$3::integer, 0, 0, 0, 0,/u, `${file} the scheme is a literal value of the one fixture Home`);
      assert.match(text, /'canonical-home-placement-engine-v1',\s+\$5, \$6, \$3::integer, 2\)/u, `${file} the engine version is a literal value of the one fixture Home`);
      assert.equal((text.match(/INSERT INTO public\.conversation_thread_homes/gu) ?? []).length, 1, `${file} inserts exactly one fixture Home`);
      assert.doesNotMatch(text, /placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|compute_canonical_home_placement|osdap_|CREATE (?:OR REPLACE )?FUNCTION/u,
        `${file} never defines, mirrors or calls an engine`);
      continue;
    }
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (0253, WP1.1, 2026-12-15; a declared re-anchor): the 0253 verifier's
    // revision fixture builds a topic world by plain INSERTs - the person's spatial authority row and ONE Home row per
    // fixture Thread, its coordinates fixture values - with the scheme id twice (the authority and the Home) and the engine
    // version once, each a literal value. It computes, mirrors or calls no engine and defines no function.
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, 0256, 2026-12-15; a declared
    // re-anchor): the 0256 verifier's topic fixture is 0253's, byte for byte on these terms, and is held to the same checks.
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (QAN-BL-INTEL-25 / DEC-11, 0263, 2026-12-15; a declared
    // re-anchor): the 0263 verifier's topic fixture is 0256's (so 0253's), byte for byte on these terms, and is held to the same checks.
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (G2 Final Acceptance Directions INTEL-25, 0266, 2026-12-15; a
    // declared re-anchor): the 0266 verifier's topic fixture is 0263's, byte for byte on these terms, and is held to the same checks.
    if (file === 'database/verify-migration-0253.mjs' || file === 'database/verify-migration-0256.mjs' || file === 'database/verify-migration-0263.mjs'
      || file === 'database/verify-migration-0266.mjs'
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 corrective completion (0272, 2026-12-18; a declared re-anchor):
      // the 0272 verifier carries the same one literal fixture Home (0256's world factory, for its Replay integrity proof)
      // under the same pinned shape, and never defines, mirrors or calls an engine.
      || file === 'database/verify-migration-0272.mjs'
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281, 2026-12-20; a declared re-anchor): the 0281 verifier
      // carries 0272's one literal fixture Home under the same pinned shape, and never defines, mirrors or calls an engine.
      || file === 'database/verify-migration-0281.mjs'
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 contract §7 amendment 4 (natural separation, 0282, 2026-12-20;
      // a declared re-anchor; previous pin: the list ended at verify-migration-0281.mjs): the 0282 verifier carries 0281's one
      // literal fixture Home under the same pinned shape, so a confirmed separation can really be applied, and never defines,
      // mirrors or calls an engine.
      || file === 'database/verify-migration-0282.mjs'
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0283, STEWARDSHIP's consent lineage, PO finding F-1, 2026-12-20;
      // a declared re-anchor; previous pin: the list ended at verify-migration-0282.mjs): the 0283 verifier carries 0281's one
      // literal fixture Home under the same pinned shape, so a stewardship act can really be applied to a topic, and never
      // defines, mirrors or calls an engine.
      || file === 'database/verify-migration-0283.mjs'
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0285, the stewardship world read's bar, lane G, 2026-12-20; a
      // declared re-anchor; previous pin: the list ended at verify-migration-0283.mjs): the 0285 verifier carries 0283's one
      // literal fixture Home under the same pinned shape, so a stewardship act can really be applied to a topic the world read
      // releases, and never defines, mirrors or calls an engine.
      || file === 'database/verify-migration-0285.mjs'
      // RE-ANCHORED by Protection & Memory Control (0318, 2026-12-28; a declared re-anchor; previous pin: the list ended at verify-migration-0285.mjs): the 0318
      // verifier carries 0285's one literal fixture Home under the same pinned shape, so a topic can really be shown and withheld, and never defines, mirrors or
      // calls an engine.
      || file === 'database/verify-migration-0318.mjs'
      // RE-ANCHORED by R3 WP4-A (0326, 2026-12-31; a declared re-anchor): its verifier carries the same one literal fixture Home, so an understanding can really stand on
      // a topic of an earlier conversation, and never defines, mirrors or calls an engine.
      || file === 'database/verify-migration-0326.mjs') {
      const text = read(file);
      assert.equal((text.match(/OSDAP/gu) ?? []).length, 2, `${file} names the scheme exactly twice, as fixture values`);
      assert.equal((text.match(/home-placement/gu) ?? []).length, 1, `${file} names the engine version exactly once, as a fixture value`);
      assert.match(text, /VALUES \(\$1, 'QANDEEL_OSDAP_V1', now\(\)\) ON CONFLICT DO NOTHING/u, `${file} the authority's scheme is a literal value`);
      assert.match(text, /VALUES \(\$1, gen_random_uuid\(\), \$2, 'QANDEEL_OSDAP_V1', \$3, 0, 0, \$3, 0, sha256\('w'::bytea\), sha256\('o'::bytea\), 'canonical-home-placement-engine-v1',/u,
        `${file} the one fixture Home carries literal scheme, fingerprints and engine version`);
      assert.equal((text.match(/INSERT INTO public\.conversation_thread_homes/gu) ?? []).length, 1, `${file} inserts exactly one fixture Home`);
      assert.doesNotMatch(text, /placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|compute_canonical_home_placement|osdap_|CREATE (?:OR REPLACE )?FUNCTION/u,
        `${file} never defines, mirrors or calls an engine`);
      continue;
    }
    // RE-ANCHORED by R3 WP2 (0328, the Product Owner's approval of 2026-12-31; declared): its verifier lays 300 fixture Homes on a line with ONE statement of literal scheme,
    // fingerprints and engine version, so a map of any size can be read; it never defines, mirrors or calls an engine.
    if (file === 'database/verify-migration-0328.mjs') {
      const text = read(file);
      assert.equal((text.match(/OSDAP/gu) ?? []).length, 2, `${file} names the scheme exactly twice, as fixture values`);
      assert.equal((text.match(/home-placement/gu) ?? []).length, 1, `${file} names the engine version exactly once, as a fixture value`);
      assert.match(text, /SELECT t, gen_random_uuid\(\), \$1, 'QANDEEL_OSDAP_V1', i \* \$\{STEP\}, 0, 0, i \* \$\{STEP\}, 0, sha256\('w'::bytea\), sha256\('o'::bytea\), 'canonical-home-placement-engine-v1',/u, `${file} its fixture Homes are literals`);
      assert.doesNotMatch(text, /placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|compute_canonical_home_placement|osdap_/u, `${file} never defines, mirrors or calls an engine`);
      continue;
    }
    // T-04 re-anchor. The mobile Map layer READS the frozen scheme id and its coordinate bound
    // so that it can decode a disclosed Home exactly and refuse a malformed one; that is
    // consumption of permanent world truth, not placement. What it must never do is compute,
    // recompute, adjust or re-lay-out a Home, so the engine's own call surface AND its placement
    // vocabulary stay forbidden there — a strictly stronger statement than "must not say OSDAP".
    if (file.startsWith('apps/mobile/src/map/')) {
      assert.doesNotMatch(
        read(file),
        /home-placement|placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement|HOME_STEP|MIN_HOME_SEPARATION|CANDIDATES_PER_SHELL|MAX_ATTEMPTS|worldFingerprint|originFingerprint|ConversationalOrigin/u,
        `${file} consumes a committed Home and never places one`,
      );
      continue;
    }
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 focused completion (0278, 2026-12-18; a declared re-anchor,
    // the Product Owner's D-2 / D-3 and "PR #436 Targeted CI Correction"): 0278 names the frozen scheme id exactly three
    // times, each the literal value 0068's own writer uses (the authority upsert, its check, the Home row), and reaches
    // nothing else of the TypeScript engine. Its placement reach is pinned in full further down.
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281, 2026-12-20; a declared re-anchor, Stage 3 contract §2.2 SPLIT):
    // a SPLIT's topic is established at the act's instant by 0278's rules; 0281 is held to exactly 0278's pins here and below.
    if (file === 'database/migrations/0278_intel_semantic_review_01_stage2_focused_completion_v1.sql' || file === 'database/migrations/0281_intel_semantic_review_01_stewardship_acts_v1.sql') {
      const text = read(file);
      assert.equal((text.match(/OSDAP/gu) ?? []).length, 3, `${file} names the scheme exactly three times`);
      assert.equal((text.match(/'QANDEEL_OSDAP_V1'/gu) ?? []).length, 3, `${file} names the scheme only as the frozen literal`);
      assert.equal((text.match(/home-placement/gu) ?? []).length, 1, `${file} names the engine version exactly once`);
      assert.equal((text.match(/'canonical-home-placement-engine-v1'/gu) ?? []).length, 1, `${file} names it only as the frozen literal of the Home row`);
      assert.doesNotMatch(text, /placeCanonicalHome|resolveThreadHome|HomePlacementRequest|CanonicalHomePlacement/u, `${file} does not reach the engine`);
      continue;
    }
    const text = file === `database/migrations/${VOICE_MIGRATION}` ? withoutVoiceRecreations(read(file))
      : file === `database/migrations/${MIGRATION_0191}` ? withoutLiveCallRecreations(read(file)) : read(file);
    assert.doesNotMatch(text, /home-placement|placeCanonicalHome|OSDAP|HomePlacementRequest/u, `${file} does not reach the engine`);
  }
  for (const file of B2B2_DATABASE_FILES) {
    assert.ok(read(file).includes('QANDEEL_OSDAP_V1'), `${file} carries the frozen scheme id`);
  }
});

test('no Thread id allocation, no Home durable allocation, no lifecycle / LF, no migration, no verifier, no grant (task sections 0, 16)', () => {
  for (const forbidden of ['randomUUID', 'uuidV5', 'uuid-v5', 'NAMESPACE', 'home_anchor_id', 'homeAnchorId', 'HomeAnchorId', 'ThreadEstablished', 'THREAD_ESTABLISHED', 'establishThread',
    'sessionPosition', 'session_position', 'sameSpEventSequence', 'liveHead', 'live_head', 'LIVE_FOCUS', 'liveFocus', 'LiveFocus', 'effectiveLF', 'lifecycle', 'Lifecycle', 'Dormant', 'DORMANT',
    'Reopen', 'REOPEN', 'reopen', 'knowledgeFrontier', 'timeline', 'Timeline', 'projection', 'WORLD_ANCHOR', 'MapState', 'INSERT', 'migration', 'Migration', 'GRANT', 'service_role']) {
    assert.equal(allCode.includes(forbidden), false, `the T-03B2b1 boundary must not contain ${forbidden}`);
  }
  assert.doesNotMatch(engineCode, /newThreadId\s*=|threadId\s*=\s*[^=]/u, 'no Thread identity is minted');
  // T-03B2b1 itself shipped NO migration and NO verifier. The durable Home
  // substrate arrived with T-03B2b2 as exactly ONE migration, 0068, pinned by
  // its own contract; nothing older may carry a Home, Thread or scheme token.
  const migrations = readdirSync(join(rootPath, 'database/migrations')).filter((name) => name.endsWith('.sql')).sort();
  // WHAT A HOME / THREAD SUBSTRATE NAME IS. `home`, `thread`, `osdap` and `spatial` are this
  // engine's own nouns. `placement` alone is not: it is generic English that other layers use
  // for concepts of their own (the Public World's SEMANTIC placement of an Experience, I-05B),
  // so a bare `placement` in a name is Home substrate only when it is the CANONICAL placement,
  // a placement ENGINE, SEARCH or SCHEME. The classifier is proven on both sides below - it can
  // neither miss a real substrate name nor swallow an unrelated one - and the content ban over
  // every other migration further down catches a substrate that hides behind any name at all.
  const HOME_PLACEMENT = 'canonical[_-]?placement|placement[_-]?(?:engine|search|scheme)';
  const SUBSTRATE_MIGRATION_NAME = new RegExp(`home|osdap|spatial|thread|${HOME_PLACEMENT}`, 'iu');
  const SUBSTRATE_VERIFIER_NAME = new RegExp(`home|osdap|thread|${HOME_PLACEMENT}`, 'iu');
  const HOME_VERIFIER_SCRIPT = new RegExp(`verify:.*(?:home|osdap|${HOME_PLACEMENT})`, 'u');
  const HOME_VERIFIER_RUN = new RegExp(`npm run (verify:[\\w:-]*(?:home|osdap|${HOME_PLACEMENT})[\\w:-]*)`, 'gu');
  for (const substrate of ['0099_thread_home_relocation_v1.sql', '0099_osdap_v2.sql', '0099_canonical_placement_engine_v2.sql',
    '0099_placement_engine_v2.sql', '0099_home_placement_search_v2.sql', '0099_spatial_index_v1.sql']) {
    assert.ok(SUBSTRATE_MIGRATION_NAME.test(substrate), `${substrate} names the Home / Thread substrate`);
  }
  for (const unrelated of ['0096_public_semantic_placement_discussion_qandeel_v1.sql', '0099_public_semantic_placement_probe_v1.sql',
    '0099_forward_safety_probe_v1.sql', '0099_material_placement_audit_v1.sql']) {
    assert.ok(!SUBSTRATE_MIGRATION_NAME.test(unrelated), `${unrelated} is not a Home / Thread substrate name`);
  }
  assert.ok(HOME_VERIFIER_SCRIPT.test('verify:durable-thread-home-same-sp-substrate:integration'));
  assert.ok(HOME_VERIFIER_SCRIPT.test('verify:canonical-placement-engine:integration') && HOME_VERIFIER_SCRIPT.test('verify:placement-engine-v2:integration'));
  assert.ok(!HOME_VERIFIER_SCRIPT.test('verify:public-semantic-placement-discussion-andeel:integration'));
  const B2B2_MIGRATION = '0068_durable_thread_home_same_sp_substrate_v1.sql';
  // (T-03B2b3 added 0069, a READ / AUDIT-only migration that creates no table
  // and computes no placement; it is pinned by its own contract.)
  const B2B3_MIGRATION = '0069_thread_runtime_integration_readiness_v1.sql';
  // (T-03B3 added 0070, the Session-local lifecycle / cross-Session continuity
  // substrate; it CALLS compute_canonical_home_placement_v1 for a NEW Thread and
  // never recomputes, moves or exposes a Home; pinned by its own contract.)
  const B3_MIGRATION = '0070_thread_lifecycle_cross_session_continuity_v1.sql';
  // (T-03D added 0071, the effective-LF + FINAL semantic-chain cutover; its
  // per-Moment writer CALLS the frozen 0068 persist path for a NEW Thread
  // exactly as 0070 does, defines no engine and moves no Home; pinned by
  // tests/effective-live-focus-final-semantic-chain-cutover-contract.test.mjs.)
  const B3D_MIGRATION = '0071_effective_live_focus_final_semantic_chain_cutover_v1.sql';
  // (T-03C added 0072, the historical coverage / projection / disclosure
  // migration; its Layer-A projection READS the ONE Home of a known Thread from
  // conversation_thread_homes as exact integer text, defines no engine, computes
  // and moves no Home; pinned by tests/historical-projection-contract.test.mjs.)
  const C_MIGRATION = '0072_historical_coverage_projection_disclosure_v1.sql';
  // (COSMOS E-2 corrections, Slice A, 2026-11-20 — PO D-4: 0198, the SEPARATE append-only Thread alias ledger and the
  // additive V2 projection, allocates no Home and no Thread and is pinned by its own contract; excluded from this census.)
  const THREAD_NAMES_MIGRATION = '0198_cosmos_e2_thread_names_v1.sql';
  const CURRENT_WORLD_MIGRATION_NAME = '0199_cosmos_e2_current_personal_world_v1.sql';
  assert.deepEqual(migrations.filter((name) => name !== THREAD_NAMES_MIGRATION && name !== CURRENT_WORLD_MIGRATION_NAME && name !== '0200_cosmos_e2_reading_reliance_gate_v1.sql'
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0219, D-CTKL-14): "thread_knowledge" in its name is the topic knowledge
    // READ v2; it allocates, places and moves no Home and no Thread (its content is pinned in the census below).
    && name !== '0219_cross_topic_knowledge_links_01_thread_knowledge_keyset_v1.sql' && SUBSTRATE_MIGRATION_NAME.test(name)), [B2B2_MIGRATION, B2B3_MIGRATION, B3_MIGRATION],
    'exactly one Home / Thread SUBSTRATE migration exists (T-03B2b2), plus the T-03B2b3 READ / AUDIT migration and the T-03B3 lifecycle migration');
  for (const name of [B3_MIGRATION, B3D_MIGRATION, C_MIGRATION]) {
    assert.doesNotMatch(read(`database/migrations/${name}`), /CREATE FUNCTION public\.(?:osdap_|compute_canonical_home_placement)|UPDATE public\.conversation_thread_homes|placement_x\s*=|placement_y\s*=/u,
      `${name} defines no placement engine of its own and moves no Home`);
  }
  assert.doesNotMatch(read(`database/migrations/${B2B3_MIGRATION}`), /osdap|placement_x|placement_y|home_placement|compute_canonical_home_placement/iu,
    'the T-03B2b3 read/audit migration computes no placement of its own');
  assert.doesNotMatch(read(`database/migrations/${C_MIGRATION}`), /osdap|home_placement|compute_canonical_home_placement|INSERT INTO public\.conversation_thread_homes/iu,
    'the T-03C migration computes no placement and writes no Home: it reads the ONE Home of a known Thread');
  // RE-ANCHORED by W3-MEGA-S (validation only): the ONE governed Personal-world erasure (W3-PDG-01 §8.3 / §8.6) must
  // name the Home / Thread tables to DELETE the erased account's rows. It is exempt for its DELETE statements alone, and
  // computes, moves or writes no Home; beside those it may carry only its in-place redefinition of 0070's own guard.
  // Every other migration keeps the ban.
  const ERASURE_MIGRATION = '0130_personal_privacy_export_account_deletion_v1.sql';
  const erasure = read(`database/migrations/${ERASURE_MIGRATION}`);
  assert.doesNotMatch(erasure, /osdap|home_placement|compute_canonical_home_placement|INSERT\s+INTO\s+public\.conversation_thread_homes|UPDATE\s+public\.conversation_thread_homes/iu,
    'the erasure migration computes no placement and writes no Home');
  assert.doesNotMatch(erasure.replace(/DELETE FROM public\.\w+[^;]*;/gu, '').replace(/CREATE OR REPLACE FUNCTION public\.guard_conversation_world_thread_identity_clock_v1\(\)[\s\S]*?END;\$\$;/u, ''), /home_anchor|canonical_spatial|osdap|thread_home|home_placement|conversation_threads/iu,
    'outside its DELETE statements the erasure migration carries no Home substrate');

  // RE-ANCHORED by PROD-RETRY-01 (validation only): migration 0150 re-creates the 0070 dossier page and the 0071 FINAL
  // coordinator VERBATIM so that their deterministic stale-state refusals carry SQLSTATE PT409, which PostgREST never
  // re-runs, instead of 40001. It is exempt for those two CREATE OR REPLACE statements alone, each of which must be its
  // defining statement with exactly that substitution; outside them it carries no Home substrate.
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
    .replaceAll('get_conversation_thread_identity_dossier_page_v1', '').replaceAll('STALE_THREAD_IDENTITY_CONTEXT', ''), /home_anchor|canonical_spatial|osdap|thread_home|home_placement|conversation_threads/iu,
    `outside its two verbatim re-creations ${RETRY_MIGRATION} carries no Home substrate`);
  // RE-ANCHORED by COSMOS E-2 corrections, Slice A (PO decision D-4, 2026-11-20): migration 0198 (the SEPARATE append-only
  // Thread alias ledger and the additive V2 projection) names the canonical Thread table ONLY to reference it (the ledger's
  // foreign key) and to read ownership (`WHERE t.id = … AND t.user_id = caller`); it creates, alters or writes no Thread /
  // Home row and defines no placement. It is exempt on exactly those terms and pinned by its own contract
  // (database/tests/cosmos-e2-thread-names-v1.test.mjs); outside them it carries no Home substrate.
  const threadNames = read(`database/migrations/${THREAD_NAMES_MIGRATION}`);
  assert.doesNotMatch(threadNames, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_threads\b|INSERT\s+INTO\s+public\.conversation_threads\b|UPDATE\s+public\.conversation_threads\b|conversation_thread_homes|osdap|home_placement|home_anchor|canonical_spatial/iu,
    `${THREAD_NAMES_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  // COSMOS E-2 Slice C (PO D-5, Option U; migration 0199, the user-level CURRENT Personal World) READS the canonical Thread
  // table and the Home table — the caller's own Threads (`WHERE t.user_id = caller`) each JOINed to its committed Home — and
  // nothing else: it creates, alters, writes or deletes no Thread / Home row and defines no placement. It is exempt on exactly
  // those terms and pinned by its own contract (database/tests/cosmos-e2-current-personal-world-v1.test.mjs); outside them it
  // carries no Home substrate.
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
  // carries no Home substrate.
  const READING_GATE_MIGRATION = '0200_cosmos_e2_reading_reliance_gate_v1.sql';
  const readingGate = read(`database/migrations/${READING_GATE_MIGRATION}`);
  assert.doesNotMatch(readingGate, /(?:CREATE|ALTER|DROP)\s+TABLE\b|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|osdap|home_placement|home_anchor|canonical_spatial|thread_establish/iu,
    `${READING_GATE_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  assert.equal((readingGate.match(/conversation_threads/gu) ?? []).length, 1, `${READING_GATE_MIGRATION} names the Thread table exactly once: the 0198 ownership read`);
  assert.match(readingGate, /JOIN public\.conversation_threads t ON t\.id = \(e\.value ->> 'id'\)::uuid AND t\.user_id = caller/u,
    `${READING_GATE_MIGRATION} reads the caller's own Thread, as 0198 does`);
  // INTEL-LIVE-01 CP1 (the PO's "INTEL-LIVE-01 — Final PO Execution Authorization", 2026-11-25, D-4): migration 0204, the
  // call's provisional attention, READS the person's own Threads by id (an attention event's optional reference, the
  // Threads a committed turn bound, 0198's name read for the evaluator's list) and nothing else: it creates, alters, writes
  // or deletes no Thread / Home row, names no Home and defines no placement. It is exempt on exactly those terms and pinned
  // by its own contract (database/tests/live-call-attention-v1.test.mjs); outside them it carries no Home substrate.
  const ATTENTION_MIGRATION = '0204_intel_live_01_call_attention_v1.sql';
  const attention = read(`database/migrations/${ATTENTION_MIGRATION}`);
  assert.doesNotMatch(attention, /(?:CREATE|ALTER|DROP)s+TABLEs+public.conversation_thread|(?:INSERTs+INTO|UPDATE|DELETEs+FROM)s+public.conversation_thread|conversation_thread_homes|thread_home|osdap|home_placement|home_anchor|canonical_spatial/iu,
    `${ATTENTION_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  // RE-ANCHORED by S8B-07 CP2-B REPLAY-DIST-01 (0208, record §23.23), declared: 0208 re-creates 0198's alias command
  // (the per-person naming lock and the alias's Session bound, M-3) and adds the historical-name resolver. Each READS one
  // Thread by id AND owner (the command's ownership check, the resolver's row) and nothing else: it creates, alters,
  // writes or deletes no Thread / Home row, names no Home and defines no placement. Its writes are 0198's alias ledger and
  // its own name-evidence relations. Exempt on exactly those terms; outside them it carries no Home substrate.
  const DIST01_MIGRATION = '0208_s8b_07_replay_dist_01_v1.sql';
  const dist01 = read(`database/migrations/${DIST01_MIGRATION}`);
  assert.doesNotMatch(dist01, /(?:CREATE|ALTER|DROP)\s+TABLE\s+public\.conversation_threads\b|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_threads\b|conversation_thread_homes|thread_home|osdap|home_placement|home_anchor|canonical_spatial|thread_establish/iu,
    `${DIST01_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  assert.equal((dist01.match(/conversation_threads/gu) ?? []).length, 3, `${DIST01_MIGRATION} names the Thread table exactly three times`);
  assert.match(dist01, /FROM public\.conversation_threads t WHERE t\.id = p_thread_id AND t\.user_id = caller/u,
    `${DIST01_MIGRATION} the alias command reads the caller's own Thread`);
  assert.match(dist01, /FROM public\.conversation_threads t WHERE t\.id = p_thread_id AND t\.user_id = p_user_id/u,
    `${DIST01_MIGRATION} the resolver reads that person's own Thread`);
  assert.match(dist01, /v_thread public\.conversation_threads;/u, `${DIST01_MIGRATION} the third is the resolver's row type`);
  // INTEL-RECOVERY-01 completion round (0210, amendment R-8 / R-9), declared: ANDEEL's understanding of a topic lives in
  // two SEPARATE append-only ledgers that REFERENCE the Thread table (three cascading foreign keys) and READ ownership
  // (`t.id = … AND t.user_id = p_user_id`); its name readers are 0199 / 0200 / 0204 / 0208's statements re-stated with one
  // declared edit each (database/verify-migration-0210.mjs T0d), so the 0199 read JOIN of the Home is named exactly once.
  // It creates, alters, writes or deletes no Thread / Home row, adds no label or parent column and defines no placement.
  const RECOVERY_MIGRATION = '0210_intel_recovery_01_v1.sql';
  const recovery = read(`database/migrations/${RECOVERY_MIGRATION}`);
  assert.doesNotMatch(recovery, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread(?:s|_homes)\b|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread(?:s|_homes)\b|osdap|home_placement|home_anchor|canonical_spatial/iu,
    `${RECOVERY_MIGRATION} creates, writes or restructures no Thread / Home table and computes no placement`);
  assert.equal((recovery.match(/conversation_thread_homes/gu) ?? []).length, 1, `${RECOVERY_MIGRATION} names the Home table exactly once: 0199's read JOIN`);
  assert.match(recovery, /JOIN public\.conversation_thread_homes h ON h\.thread_id = t\.id/u, `${RECOVERY_MIGRATION} reads a committed Home by its Thread`);
  assert.equal((recovery.match(/REFERENCES public\.conversation_threads \(id\) ON DELETE CASCADE/gu) ?? []).length, 3, `${RECOVERY_MIGRATION} its ledgers reference Threads, cascading`);
  // MAP-RECOVERY-01 FIX-2 (0211; the Product Owner's D1, 2026-12-02), declared: the topics' established relations are read
  // for the caller's OWN Threads that have a committed Home (the current world, as 0199 reads it) or for the Threads the
  // historical projection disclosed; so 0211 names the Thread and the Home table exactly once each, in that one read JOIN.
  // It creates, alters, writes or deletes no Thread / Home row, references nothing and defines no placement.
  const RELATIONS_MIGRATION = '0211_map_recovery_01_v1.sql';
  const relationsSql = read(`database/migrations/${RELATIONS_MIGRATION}`);
  assert.doesNotMatch(relationsSql, /(?:CREATE|ALTER|DROP)\s+TABLE|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.|REFERENCES|osdap|home_placement|home_anchor|canonical_spatial/iu,
    `${RELATIONS_MIGRATION} creates, writes or restructures no table and computes no placement`);
  assert.equal((relationsSql.match(/conversation_threads\b/gu) ?? []).length, 1, `${RELATIONS_MIGRATION} names the Thread table exactly once`);
  assert.equal((relationsSql.match(/conversation_thread_homes/gu) ?? []).length, 1, `${RELATIONS_MIGRATION} names the Home table exactly once`);
  assert.match(relationsSql, /FROM public\.conversation_threads t JOIN public\.conversation_thread_homes h ON h\.thread_id = t\.id\s+WHERE t\.user_id = caller/u,
    `${RELATIONS_MIGRATION} reads the caller's own Threads that have a committed Home`);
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
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-1 (0213; the Product Owner's Final PO Decisions, 2026-12-03, D-CTKL-02 and
  // D-CTKL-03), declared: 0213 ALTERs exactly one table, the 0210 relation ledger (its disclosure anchor, whose one
  // REFERENCES is the Session); its writers re-state 0210's and 0208's ownership reads (t.id = … AND t.user_id = …),
  // E-C reads the caller's own topic that has a committed Home (as 0199 / 0211 read it) and the reply context reads the
  // caller's own Threads; so it names the Thread table exactly eight times and the Home table exactly once, in E-C's one
  // read JOIN. It creates, alters, writes or deletes no Thread / Home row, references no Thread and defines no placement.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 Step B (D-CTKL-15, 2026-12-04), declared: 0213 §7b re-creates 0072's
  // appearance recorder with its write boundary (the open head only), and the recorder's own ownership check
  // (t.id = … AND t.user_id = …) is the NINTH mention, on the same terms (a read of the person's own Thread; no Thread /
  // Home row created, altered, written or deleted) — as tests/thread-establishment-evaluator-contract.test.mjs pins it. Step B also
  // CREATEs the three Option R tables (a turn's Reading supply, a Reading's relationships and the proposal that precedes
  // them), each a Reading's or a turn's own fact — none a Thread / Home table — and their REFERENCES name the Session,
  // the turn, the person, the Reading and the execution; still no Thread.
  // RE-ANCHORED by RECOVERY-01 Task 9 v1.1 (D-T9-2, the Product Owner's Corrective & Completion Directive v1.1, 2026-12-07;
  // a declared re-anchor): 0233 grounds a topic the brain named in a reply (a Replay part, a conversation, a topic) on the
  // server, so its private resolver reads the person's OWN Threads - their names, and where each was established - by owner
  // (`th.user_id = p_user_id` / `t.user_id = p_user_id`): exactly three mentions of the Thread table, every one such a read.
  // It CREATEs and ALTERs only its own ledger (qandeel_reply_intents), whose REFERENCES name the person, the Session and the
  // turn; it creates, alters, writes or deletes no Thread / Home row, references no Thread, names no Home and defines no
  // placement. Exempt on exactly those terms; pinned by database/verify-migration-0233.mjs.
  const TOPICS_MIGRATION = '0233_recovery_01_task_09_identity_capabilities_adaptation_v1.sql';
  const topicsSql = read(`database/migrations/${TOPICS_MIGRATION}`);
  assert.doesNotMatch(topicsSql, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|REFERENCES public\.conversation_thread|conversation_thread_homes|thread_home|thread_establish|osdap|home_placement|home_anchor|canonical_spatial/iu,
    `${TOPICS_MIGRATION} creates, writes or restructures no Thread / Home table, references no Thread, names no Home and computes no placement`);
  assert.deepEqual([...new Set(topicsSql.match(/(?:CREATE|ALTER|DROP)\s+TABLE\s+public\.\w+/gu))], ['CREATE TABLE public.qandeel_reply_intents', 'ALTER TABLE public.qandeel_reply_intents'],
    `${TOPICS_MIGRATION} creates and alters only its own ledger`);
  assert.equal((topicsSql.match(/conversation_threads\b/gu) ?? []).length, 3, `${TOPICS_MIGRATION} names the Thread table exactly three times`);
  assert.equal((topicsSql.match(/FROM public\.conversation_threads (th|t)\b[\s\S]{0,200}?\b\1\.user_id = p_user_id|JOIN public\.conversation_threads th ON th\.id = sn\.thread_id AND th\.user_id = p_user_id/gu) ?? []).length, 3,
    `${TOPICS_MIGRATION} reads only the person's own Threads, by owner, at each mention`);
  const KNOWLEDGE_LINKS_MIGRATION = '0213_cross_topic_knowledge_links_01_v1.sql';
  const knowledgeLinks = read(`database/migrations/${KNOWLEDGE_LINKS_MIGRATION}`);
  assert.doesNotMatch(knowledgeLinks, /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread(?:s|_homes)\b|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread(?:s|_homes)\b|REFERENCES public\.conversation_thread|osdap|home_placement|home_anchor|canonical_spatial/iu,
    `${KNOWLEDGE_LINKS_MIGRATION} creates, writes or restructures no Thread / Home table, references no Thread and computes no placement`);
  assert.deepEqual(knowledgeLinks.match(/(?:CREATE|ALTER|DROP)\s+TABLE\s+public\.\w+/gu), ['ALTER TABLE public.conversation_thread_semantic_relations',
    'CREATE TABLE public.conversation_turn_reading_supplies', 'CREATE TABLE public.hypothesis_reading_relationships', 'CREATE TABLE public.hypothesis_reading_relationship_proposals'],
    `${KNOWLEDGE_LINKS_MIGRATION} alters exactly one table (the 0210 relation ledger) and creates the three Option R tables, none of them a Thread / Home table`);
  assert.deepEqual(knowledgeLinks.match(/REFERENCES public\.\w+/gu), ['REFERENCES public.conversation_sessions', 'REFERENCES public.conversation_turns', 'REFERENCES public.users',
    'REFERENCES public.conversation_sessions', 'REFERENCES public.hypotheses', 'REFERENCES public.users', 'REFERENCES public.post_response_intelligence_executions',
    'REFERENCES public.post_response_intelligence_executions', 'REFERENCES public.users'],
    `${KNOWLEDGE_LINKS_MIGRATION} references the anchor's Session and the Option R tables' Session, turn, person, Reading and execution; no Thread`);
  assert.equal((knowledgeLinks.match(/conversation_threads\b/gu) ?? []).length, 9, `${KNOWLEDGE_LINKS_MIGRATION} names the Thread table exactly nine times`);
  assert.equal((knowledgeLinks.match(/conversation_thread_homes/gu) ?? []).length, 1, `${KNOWLEDGE_LINKS_MIGRATION} names the Home table exactly once`);
  assert.match(knowledgeLinks, /FROM public\.conversation_threads t\s+JOIN public\.conversation_thread_homes h ON h\.thread_id = t\.id\s+WHERE t\.id = p_thread_id AND t\.user_id = caller/u,
    `${KNOWLEDGE_LINKS_MIGRATION} E-C reads the caller's own topic that has a committed Home`);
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
  assert.equal((retrieval.match(/conversation_threads\b/gu) ?? []).length, 1, `${RETRIEVAL_MIGRATION} names the Thread table exactly once: the reply context's topic join`);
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
  assert.equal((adaptive.match(/conversation_threads\b/gu) ?? []).length, 1, `${ADAPTIVE_MIGRATION} names the Thread table exactly once: the reply context's topic join`);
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
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0222, Addendum D exact-input revalidation, QAN-BL-INTEL-13, 2026-12-05),
  // declared: 0222 states the half and FINAL coordinators as v2 (their v1 without the Same-SP sequence argument) and its
  // writer-census guard. The guard's context_tables literal names the Thread table and the Home table exactly once each - a
  // catalogue census of which functions WRITE them, not a write - and the two coordinators insert only the world Thread
  // Identity Clock row v1 already inserts. It creates, alters or drops no table, writes or deletes no Thread / Home row,
  // references no table and defines no placement. Exempt on exactly those terms; pinned by database/verify-migration-0222.mjs.
  const REVALIDATION_MIGRATION = '0222_cross_topic_knowledge_links_01_exact_input_revalidation_v1.sql';
  const revalidation = read(`database/migrations/${REVALIDATION_MIGRATION}`).replace(/\r\n/gu, '\n');
  assert.doesNotMatch(revalidation, /(?:CREATE|ALTER|DROP)\s+TABLE|(?:UPDATE|DELETE\s+FROM)\s+public\.|REFERENCES|home_anchor|canonical_spatial|osdap|home_placement/iu,
    `${REVALIDATION_MIGRATION} creates, alters or drops no table, updates or deletes no row, references no table and computes no placement`);
  assert.deepEqual(revalidation.match(/INSERT\s+INTO\s+public\.\w+/gu), ['INSERT INTO public.conversation_world_thread_identity_clocks', 'INSERT INTO public.conversation_world_thread_identity_clocks'],
    `${REVALIDATION_MIGRATION} inserts only v1's own world Thread Identity Clock row, once per coordinator`);
  assert.equal((revalidation.match(/conversation_threads\b/gu) ?? []).length, 1, `${REVALIDATION_MIGRATION} names the Thread table exactly once`);
  assert.equal((revalidation.match(/conversation_thread_homes/gu) ?? []).length, 1, `${REVALIDATION_MIGRATION} names the Home table exactly once`);
  const contextTables = revalidation.slice(revalidation.indexOf('context_tables constant text[] := ARRAY['), revalidation.indexOf('declared_writers constant text[]'));
  assert.ok(contextTables.length > 0 && contextTables.includes("'conversation_threads'") && contextTables.includes("'conversation_thread_homes'"),
    `${REVALIDATION_MIGRATION} names both only in its writer-census guard's context_tables literal`);
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0226, Task 6 workstream B, 2026-12-06), declared: 0226 wraps 0222's two v2
  // coordinators in claim-fenced commands and re-states 0222's writer-census post-guard. The guard's context_tables literal
  // names the Thread table and the Home table exactly once each - a catalogue census of which functions WRITE them, not a
  // write - and the only rows 0226 writes are voice_private's analysis-queue item and session lease (the heartbeat). It
  // creates, alters or drops no table, inserts, updates or deletes no public row, references no table and defines no
  // placement. Exempt on exactly those terms; pinned by database/verify-migration-0226.mjs.
  const CLAIM_FENCE_MIGRATION = '0226_cross_topic_knowledge_links_01_analysis_claim_fence_v1.sql';
  const claimFence = read(`database/migrations/${CLAIM_FENCE_MIGRATION}`).replace(/\r\n/gu, '\n');
  assert.doesNotMatch(claimFence, /(?:CREATE|ALTER|DROP)\s+TABLE|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.|REFERENCES|home_anchor|canonical_spatial|osdap|home_placement/iu,
    `${CLAIM_FENCE_MIGRATION} creates, alters or drops no table, writes no public row, references no table and computes no placement`);
  assert.equal((claimFence.match(/conversation_threads\b/gu) ?? []).length, 1, `${CLAIM_FENCE_MIGRATION} names the Thread table exactly once`);
  assert.equal((claimFence.match(/conversation_thread_homes/gu) ?? []).length, 1, `${CLAIM_FENCE_MIGRATION} names the Home table exactly once`);
  const fenceContextTables = claimFence.slice(claimFence.indexOf('context_tables constant text[] := ARRAY['), claimFence.indexOf('declared_writers constant text[]'));
  assert.ok(fenceContextTables.length > 0 && fenceContextTables.includes("'conversation_threads'") && fenceContextTables.includes("'conversation_thread_homes'"),
    `${CLAIM_FENCE_MIGRATION} names both only in its writer-census post-guard's context_tables literal`);
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (migrations 0236-0253, 2026-12-15; a declared re-anchor): the ISR-01
  // knowledge-exclusion, erasure, revision, retrieval, deletion and held-semantics migrations NAME the Thread / Home tables
  // without being a Home substrate: 0236's BEFORE INSERT write fence on them (a refusal, never a write) and its barred-Thread
  // topic join; 0237's governed erasure (as 0130) through its erase helper, and its resurrection guard; 0242 / 0243's own
  // ledgers that REFERENCE the Thread table and read ownership; 0245 / 0246 / 0247 / 0251 / 0253's reads of the person's own
  // Threads; 0252's list of the knowledge tables whose present writer a HELD responsibility stops. Each is exempt on exactly
  // those terms: none creates, alters, drops or writes a Thread / Home table by statement, and none computes, places or
  // moves a Home. Every other ISR-01 migration stays under the generic ban below.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): 0255 (sensitive
  // inference) names the Thread tables only to REFERENCE a topic from its content-free exclusion (a cascading key), to read the
  // person's own topic names and units for the re-evaluation, and in its counted edit of 0253's current-names relation (an
  // excluded ANDEEL name is not read). It creates, alters, drops or writes no Thread / Home table and places nothing.
  const ISR01_THREAD_NAMING_MIGRATIONS = ['0236_intel_semantic_review_01_immediate_exclusion_fences_v1.sql', '0237_intel_semantic_review_01_erasure_v1.sql',
    '0242_intel_semantic_review_01_revision_ledger_v1.sql', '0243_intel_semantic_review_01_unified_retrieval_v1.sql',
    '0245_intel_semantic_review_01_episode_silence_5min_v1.sql', '0246_intel_semantic_review_01_replay_recording_erasure_v1.sql',
    '0247_intel_semantic_review_01_person_deletion_routes_v1.sql', '0251_intel_semantic_review_01_retrieval_consumer_v1.sql',
    '0252_intel_semantic_review_01_held_semantics_v1.sql', '0253_intel_semantic_review_01_revision_readers_v1.sql',
    '0255_intel_semantic_review_01_sensitive_inference_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-3 / DEC-17, 0257, 2026-12-15; a declared re-anchor):
    // 0257 names the Thread table once, to READ whether the person holds any topic (the erase-now entry for a person who
    // never consented). It writes no Thread / Home table and places nothing.
    '0257_intel_semantic_review_01_provider_binding_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): 0259's lineage
    // relation reads the person's own Threads (a topic name's establishing turn), exactly 0251's lineage read, set-based.
    '0259_intel_semantic_review_01_set_based_bar_v1.sql',
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (0270, the interpretation writer, 2026-12-17; a declared re-anchor):
    // 0270 READS the person's own Threads for the topics the interpretation is given (their current name, when last alive,
    // whether bound in a conversation) and names the Thread name table once, as the string 0252's map keys on. It writes
    // the Thread tables only through the unchanged 0226 commits it wraps (never by a statement of its own), creates,
    // alters or drops none, names no Home and places nothing.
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
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 Steps 2 and 3 (the Product Owner's implementation authorization, 2026-12-23; declared): 0299 READS the person's own Threads (what a
    // reflection is shown of the topics, and the topics a context names).
    // They write no Thread / Home table by statement, create, alter or drop none, name no Home and establish nothing.
    '0299_intel_semantic_review_01_reflection_v1.sql',
    // RE-ANCHORED by Stage 6A (2026-12-24; declared): 0303 READS the person's own Threads to refuse a change of topics that are not theirs.
    '0303_intel_semantic_review_01_changes_integrity_v1.sql',
  ];
  for (const name of ISR01_THREAD_NAMING_MIGRATIONS) {
    assert.ok(migrations.includes(name), `${name} exists`);
    assert.doesNotMatch(read(`database/migrations/${name}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|home_anchor|canonical_spatial|osdap|home_placement|compute_canonical_home_placement|placement_x|placement_y/iu,
      `${name} creates, alters, drops or writes no Thread / Home table by statement and computes, places or moves no Home`);
  }
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, 0256, 2026-12-15; a declared
  // re-anchor): the Product Owner's DEC-14 makes a topic independent of the conversation that founded it. 0256 is the ONE
  // migration that touches the Home after T-03B2b2, and only its founding provenance: it makes the Home's three
  // established_* columns erasable (all or none) and, for a kept topic, sets exactly those to NULL. The Home's anchor,
  // scheme, coordinates, attempt and fingerprints are never named, so it computes, places or moves no Home.
  const KNOWLEDGE_IDENTITY_MIGRATION = '0256_intel_semantic_review_01_knowledge_identity_v1.sql';
  {
    assert.ok(migrations.includes(KNOWLEDGE_IDENTITY_MIGRATION), `${KNOWLEDGE_IDENTITY_MIGRATION} exists`);
    const text = read(`database/migrations/${KNOWLEDGE_IDENTITY_MIGRATION}`);
    assert.doesNotMatch(text, /home_anchor|canonical_spatial|osdap|home_placement|compute_canonical_home_placement|placement_x|placement_y|placement_attempt|world_fingerprint|origin_fingerprint|INSERT\s+INTO\s+public\.conversation_thread|(?:CREATE|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread/iu,
      `${KNOWLEDGE_IDENTITY_MIGRATION} names no Home placement field, inserts no Home and creates or drops no Thread / Home table`);
    assert.match(text, /ALTER TABLE public\.conversation_thread_homes\s+ALTER COLUMN established_session_id DROP NOT NULL,\s+ALTER COLUMN established_cu_id DROP NOT NULL,\s+ALTER COLUMN established_sp DROP NOT NULL,\s+ADD CONSTRAINT thread_homes_origin_erasable_check CHECK \(/u,
      `${KNOWLEDGE_IDENTITY_MIGRATION} only makes the Home's founding provenance erasable, all or none`);
    assert.deepEqual([...text.matchAll(/UPDATE\s+public\.conversation_thread_homes[^;]*;/giu)].map((m) => m[0].replace(/\s+/gu, ' ')),
      ['UPDATE public.conversation_thread_homes h SET established_session_id = NULL, established_cu_id = NULL, established_sp = NULL WHERE h.user_id = u AND h.thread_id = ANY (v_topics) AND h.established_session_id IS NOT NULL;'],
      `${KNOWLEDGE_IDENTITY_MIGRATION}'s one Home write clears only that provenance of a kept topic`);
  }
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 focused completion (0278, 2026-12-18; a declared re-anchor, the
  // Product Owner's D-2 / D-3 and "PR #436 Targeted CI Correction"): consolidation establishes a discovered topic, so 0278
  // is the ONE migration after T-03B2b2 that INSERTS a Home. It is not exempt from the guarantees; it is held to them here,
  // statement by statement:
  //   authority     the SAME world authority upsert and FOR UPDATE lock as 0068's writer, taken BEFORE the world is read;
  //   placement     ONE call of the ONE database engine (0068's compute_canonical_home_placement_v1) on the locked world;
  //                 it defines no function of its own that places, and performs no coordinate arithmetic;
  //   identity      the Thread and Home identities are the derived canonical ones (canonical_thread_identities_v1);
  //   the Home row  the exact column list of 0068's writer, every placement value the engine's, the frozen scheme and
  //                 engine version, the founding provenance NULL (0256's lawful all-or-none state);
  //   immutability  ONE Home INSERT; no UPDATE or DELETE of a Thread, Home or authority row; no table created, altered
  //                 or dropped; no trigger touched. 0068's immutability triggers stay the only word on a committed Home.
  const CONSOLIDATED_ESTABLISHMENT_MIGRATION = '0278_intel_semantic_review_01_stage2_focused_completion_v1.sql';
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281, 2026-12-20; a declared re-anchor, Stage 3 contract §2.2 SPLIT):
  // a SPLIT's topic is established at the act's instant by 0278's rules (cognition_private.act_establish_split_topic_v1),
  // so 0281 is held to every one of 0278's pins, statement by statement. 0281 also creates one table of its own (the act
  // membership) and re-creates one ledger CHECK: no Thread / Home / authority table is created, altered or dropped.
  const SPLIT_ESTABLISHMENT_MIGRATION = '0281_intel_semantic_review_01_stewardship_acts_v1.sql';
  for (const [ESTABLISHMENT, identityArg] of [[CONSOLIDATED_ESTABLISHMENT_MIGRATION, 'v_item_id'], [SPLIT_ESTABLISHMENT_MIGRATION, 'p_act_id']]) {
    assert.ok(migrations.includes(ESTABLISHMENT), `${ESTABLISHMENT} exists`);
    const text = read(`database/migrations/${ESTABLISHMENT}`);
    const flat = text.replace(/\s+/gu, ' ');
    const at = (needle) => { const i = flat.indexOf(needle); assert.ok(i >= 0 && flat.indexOf(needle, i + 1) < 0, `0278 carries exactly once: ${needle.slice(0, 70)}`); return i; };
    const upsert = at("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme) VALUES (p_user_id, 'QANDEEL_OSDAP_V1') ON CONFLICT (user_id) DO NOTHING;");
    const lock = at('SELECT * INTO v_authority FROM public.conversation_world_spatial_authorities w WHERE w.user_id = p_user_id FOR UPDATE;');
    const refuse = at("IF NOT FOUND OR v_authority.address_scheme <> 'QANDEEL_OSDAP_V1' THEN RAISE EXCEPTION 'CANONICAL_WORLD_AUTHORITY_MISSING' USING ERRCODE = '55000';");
    const world = at('FROM public.conversation_thread_homes h WHERE h.user_id = p_user_id AND h.address_scheme = v_authority.address_scheme;');
    const engine = at("SELECT p.placement_x, p.placement_y, p.placement_attempt, p.base_x, p.base_y, p.world_fingerprint, p.origin_fingerprint INTO v_place FROM public.compute_canonical_home_placement_v1(p_user_id::text, v_thread::text, 'NONE', ARRAY[]::text[], v_ids, v_x, v_y) p;");
    const home = at("INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt, placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id, established_sp, established_event_sequence) VALUES (v_thread, v_home, p_user_id, 'QANDEEL_OSDAP_V1', v_place.placement_x, v_place.placement_y, v_place.placement_attempt, v_place.base_x, v_place.base_y, v_place.world_fingerprint, v_place.origin_fingerprint, 'canonical-home-placement-engine-v1', NULL, NULL, NULL, 2);");
    const identity = at(`SELECT c.thread_id, c.home_anchor_id INTO v_thread, v_home FROM public.canonical_thread_identities_v1(p_user_id, ${identityArg}) c;`);
    assert.ok(identity < upsert && upsert < lock && lock < refuse && refuse < world && world < engine && engine < home,
      '0278: canonical identity, then the authority locked, then the world read under the lock, then the ONE engine, then the Home');
    assert.equal((text.match(/compute_canonical_home_placement_v1/gu) ?? []).length, 1, '0278 calls the one engine exactly once and never defines it');
    assert.equal((text.match(/INSERT\s+INTO\s+public\.conversation_thread_homes/giu) ?? []).length, 1, '0278 inserts exactly one Home per establishment');
    assert.equal((text.match(/conversation_world_spatial_authorities/gu) ?? []).length, 3, '0278 names the authority only to type its row, create it if absent and lock it');
    assert.match(text, /^  v_authority public.conversation_world_spatial_authorities;$/mu, 'the third naming is the row variable');
    assert.doesNotMatch(text, /(?:UPDATE|DELETE\s+FROM)\s+public\.conversation_(?:threads|thread_homes|world_spatial_authorities)\b|(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_|(?:CREATE|ALTER|DROP)\s+TRIGGER|DISABLE\s+TRIGGER|session_replication_role/iu,
      '0278 updates or deletes no Thread, Home or authority row, changes no table and touches no trigger: a committed Home stays immutable');
    assert.doesNotMatch(text, /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+\S*(?:placement|home|osdap)\S*\s*\(/iu, '0278 defines no placement or Home function of its own');
    assert.doesNotMatch(text, /placement_(?:x|y|base_x|base_y)\s*(?::=|[-+*\/])|(?:[-+*\/])\s*(?:v_place\.|h\.placement_)/u, '0278 performs no coordinate arithmetic: every coordinate is the engine\'s');
    assert.doesNotMatch(text.replace('public.compute_canonical_home_placement_v1(', '').replaceAll("'QANDEEL_OSDAP_V1'", ''), /canonical_spatial|osdap|home_placement/iu, '0278 names no placement surface beside its one call of the one engine');
  }
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 6A (0306, 2026-12-24; declared): 0306 READS the topic a person's own message
  // opened, and gives 0281's split topic its identity dossier from their request when its units have no reference left. It makes no
  // Thread and no Home, and names no placement surface.
  const MATTER_OF_ITS_OWN_MIGRATION = '0306_intel_semantic_review_01_matter_of_its_own_v1.sql';
  {
    const text = read(`database/migrations/${MATTER_OF_ITS_OWN_MIGRATION}`);
    assert.deepEqual([...text.matchAll(/INSERT\s+INTO\s+(\S+)/giu)].map((m) => m[1]), ['public.conversation_thread_identity_evidence'], '0306 writes the identity dossier only');
    assert.doesNotMatch(text, /(?:CREATE|ALTER|DROP)\s+TABLE|(?:UPDATE|DELETE\s+FROM)\s+public\.|home_anchor|canonical_spatial|osdap|thread_home|home_placement|(?:CREATE|ALTER|DROP)\s+TRIGGER|DISABLE\s+TRIGGER/iu, '0306 changes no table, row or trigger and names no Home');
  }
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 (0310, QAN-BL-INTEL-49, option A+, 2026-12-26; declared): 0310 READS the person's own
  // topics and their names, so that a topic's name can be forgotten or withheld with its matter. It creates, alters, writes or deletes
  // no Thread / Home row, names no Home and defines no placement.
  const FORGOTTEN_KNOWLEDGE_MIGRATION = '0310_intel_semantic_review_01_forgotten_knowledge_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${FORGOTTEN_KNOWLEDGE_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|osdap|home_placement/iu,
    '0310 only reads the topics and their names');
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 7 (0311, 2026-12-26; declared): 0311 READS which topics a described part of their life
  // holds. It creates, alters, writes or deletes no Thread / Home row, names no Home and defines no placement.
  const GROWTH_MIGRATION = '0311_intel_semantic_review_01_growth_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${GROWTH_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|osdap|home_placement/iu,
    '0311 only reads the topics');
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 7, the refinement (0313 / 0314, 2026-12-26; declared): it READS whether the topics a name was
  // written from still stand. It creates, alters, writes or deletes no Thread / Home row, names no Home and defines no placement.
  const GROWTH_REFINEMENT_MIGRATIONS = ['0313_intel_semantic_review_01_names_forgotten_v1.sql', '0314_intel_semantic_review_01_understanding_grows_v1.sql'];
  for (const name of GROWTH_REFINEMENT_MIGRATIONS) {
    assert.doesNotMatch(read(`database/migrations/${name}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|osdap|home_placement/iu,
      `${name} only reads the topics`);
  }
  // RE-ANCHORED by R3 WP4-A (0326, 2026-12-31; declared): it READS which topics a standing understanding and an open matter are about. It creates, alters, writes or
  // deletes no Thread / Home row, names no Home and defines no placement.
  const UNIFIED_FOUNDATION_MIGRATION = '0326_r3_wp4a_unified_foundation_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${UNIFIED_FOUNDATION_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?public\.conversation_thread|(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.conversation_thread|conversation_thread_homes|thread_home|home_anchor|canonical_spatial|osdap|home_placement/iu, '0326 only reads the topics');
  // RE-ANCHORED by R3 WP2 (0328, the Product Owner's approval of 2026-12-31; declared): it READS every topic and its committed Home, by person and by region; it writes, alters or deletes none.
  const LIVE_MAP_MIGRATION = '0328_r3_wp2_cosmos_scalability_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${LIVE_MAP_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\b|\bINSERT\s+INTO\b|\bUPDATE\s+public\.|\bDELETE\s+FROM\b|home_anchor|canonical_spatial|osdap|home_placement/iu, '0328 only reads the topics and their Homes');
  // RE-ANCHORED by R3 WP4-B (0329, the Product Owner's approval of 2027-01-01; declared): it READS the history of a conversation in one pass; it writes, alters or deletes nothing.
  const LONG_CONVERSATION_MIGRATION = '0329_r3_wp4b_long_conversation_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${LONG_CONVERSATION_MIGRATION}`), /(?:CREATE|ALTER|DROP)\s+TABLE\b|\bINSERT\s+INTO\b|\bUPDATE\s+public\.|\bDELETE\s+FROM\b|home_anchor|canonical_spatial|osdap|home_placement/iu, '0329 only reads the history');
  // RE-ANCHORED by R3 WP4-B (0330, AM-02, the Product Owner's approval of 2026-12-31; declared): it READS the topics an understanding stands in; the only rows it writes are of understandings.
  const FULLER_UNDERSTANDING_MIGRATION = '0330_r3_wp4b_fuller_understanding_v1.sql';
  assert.doesNotMatch(read(`database/migrations/${FULLER_UNDERSTANDING_MIGRATION}`), /(?:CREATE|DROP)\s+TABLE\b|\bINSERT\s+INTO\s+(?!cognition_private\.(?:reading_sources|living_context_links)\b)|\bUPDATE\s+public\.|\bDELETE\s+FROM\b|home_anchor|canonical_spatial|osdap|home_placement/iu, '0330 establishes and places nothing');
  for (const name of migrations.filter((candidate) => candidate !== LONG_CONVERSATION_MIGRATION && candidate !== FULLER_UNDERSTANDING_MIGRATION && candidate !== LIVE_MAP_MIGRATION && candidate !== UNIFIED_FOUNDATION_MIGRATION && candidate !== FORGOTTEN_KNOWLEDGE_MIGRATION && candidate !== GROWTH_MIGRATION && !GROWTH_REFINEMENT_MIGRATIONS.includes(candidate) && !ISR01_THREAD_NAMING_MIGRATIONS.includes(candidate) && candidate !== MATTER_OF_ITS_OWN_MIGRATION && candidate !== CONSOLIDATED_ESTABLISHMENT_MIGRATION && candidate !== SPLIT_ESTABLISHMENT_MIGRATION && candidate !== KNOWLEDGE_IDENTITY_MIGRATION && candidate !== TOPICS_MIGRATION && candidate !== CLAIM_FENCE_MIGRATION && candidate !== REVALIDATION_MIGRATION && candidate !== ZOOM_MIGRATION && candidate !== KNOWLEDGE_LINKS_MIGRATION && candidate !== RETRIEVAL_MIGRATION && candidate !== ADAPTIVE_MIGRATION && candidate !== RANK_READ_MIGRATION && candidate !== SUPPLY_READ_MIGRATION && candidate !== KEYSET_READ_MIGRATION && candidate !== RELATIONS_MIGRATION && candidate !== RECOVERY_MIGRATION && candidate !== DIST01_MIGRATION && candidate !== B2B2_MIGRATION && candidate !== B2B3_MIGRATION && candidate !== B3_MIGRATION && candidate !== B3D_MIGRATION && candidate !== C_MIGRATION && candidate !== ERASURE_MIGRATION && candidate !== RETRY_MIGRATION && candidate !== THREAD_NAMES_MIGRATION && candidate !== CURRENT_WORLD_MIGRATION && candidate !== READING_GATE_MIGRATION && candidate !== ATTENTION_MIGRATION)) {
    const text = name === VOICE_MIGRATION ? withoutVoiceRecreations(read(`database/migrations/${name}`))
      : name === MIGRATION_0191 ? withoutLiveCallRecreations(read(`database/migrations/${name}`))
        // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0279, 2026-12-19; declared): 0279 is read without its 65 generated
        // re-creations (tests/andeel-identity-0279-migration.mjs proves the rest is renames and registry rows only, and
        // database/verify-migration-0279.mjs proves each re-creation is the body it replaces under the name map alone).
        : name === MIGRATION_0279 ? without0279Recreations(read(`database/migrations/${name}`)) : read(`database/migrations/${name}`);
    assert.doesNotMatch(text, /home_anchor|canonical_spatial|osdap|thread_home|home_placement|conversation_threads/iu, `${name} carries no Home substrate`);
  }
  assert.deepEqual(readdirSync(join(rootPath, 'database')).filter((name) => SUBSTRATE_VERIFIER_NAME.test(name)), [],
    'no Home / placement verifier is named after the engine');
  // FORWARD-SAFE (R2-02): the root `scripts` map is a shared mutable global, and the Thread layer is
  // entitled to gain verifiers. The permanent claim is narrower and survives that: there is exactly
  // ONE Home / placement verifier in the repository, because T-03B2b2 is the sole Home authority and
  // this engine is production-inert. Thread verifiers unrelated to Home are none of this contract's
  // business, so they are no longer enumerated here.
  assert.deepEqual(Object.keys(rootPackage.scripts).filter((name) => HOME_VERIFIER_SCRIPT.test(name)),
    ['verify:durable-thread-home-same-sp-substrate:integration'],
    'the only Home-related verifier script is the T-03B2b2 one; this engine contributes none');
  assert.deepEqual([...apiCi.matchAll(HOME_VERIFIER_RUN)].map((m) => m[1]),
    ['verify:durable-thread-home-same-sp-substrate:integration']);
});

test('the gate is registered at the root and in API CI after T-03B2a and before the database bootstrap; no new dependency; MOB-CI-01 untouched; docs indexed (task sections 15, 18)', () => {
  assert.equal(rootPackage.scripts['test:canonical-home-placement-engine-contract'], 'node --test tests/canonical-home-placement-engine-contract.test.mjs');
  assert.match(apiCi, /run: npm run test:canonical-home-placement-engine-contract/u);
  assert.equal((apiCi.match(/test:canonical-home-placement-engine-contract/gu) ?? []).length, 1);
  assert.ok(apiCi.indexOf('test:canonical-home-placement-engine-contract') > apiCi.indexOf('test:thread-establishment-evaluator-contract'), 'runs after the T-03B2a static contract');
  assert.ok(apiCi.indexOf('test:canonical-home-placement-engine-contract') < apiCi.indexOf('test:him-generic-write-authority-retirement-contract'), 'runs with the static contracts');
  assert.ok(apiCi.indexOf('test:canonical-home-placement-engine-contract') < apiCi.indexOf('Apply all migrations to fresh PostgreSQL'), 'runs before the database bootstrap');
  assert.doesNotMatch(mobileCi, /home-placement|placement|osdap/u);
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
  // FORWARD-SAFE (R2-02): an exhaustive census of the ROOT toolchain is a global ceiling that
  // any authorized future task trips. What is permanent is that the verifier database driver is
  // declared, alongside the forward-safe denylists this contract already carries.
  assert.ok('pg' in rootPackage.devDependencies, 'the verifier database driver is still declared');
  // FORWARD-SAFE (R2-02): an exhaustive census of the API manifest is a ceiling on a package this
  // contract does not own. The permanent, SCOPED proof that this engine adds no dependency is the
  // import scan above — every module of the engine reaches only `./*` and `node:crypto`. What is
  // additionally permanent is that the engine's purity is never satisfied by importing one of these.
  for (const name of ['uuid', 'nanoid', 'zod', 'lodash', 'ramda', 'mathjs', 'gl-matrix', 'd3', 'd3-quadtree', 'rbush', 'quadtree-lib', 'graphlib', 'ngraph.graph', 'seedrandom']) {
    assert.equal(name in (apiPackage.dependencies ?? {}) || name in (apiPackage.devDependencies ?? {}), false, `${name} must not be introduced`);
  }
  assert.match(doc, /production-inert/u);
  assert.match(doc, /QANDEEL_OSDAP_V1/u);
  assert.match(doc, /T-03B2b2/u);
  assert.match(doc, /no migration/iu);
  assert.match(doc, /x on an exact tie/u, 'the projection tie rule is documented exactly');
  assert.match(doc, /zero component counts as positive/u);
  assert.match(doc, /serialized per user world/u, 'the caller-side serialization requirement is documented');
  assert.match(docsIndex, /\(canonical-home-placement-engine-v1\.md\)/u);
});

test('the golden vectors and the 100 / 1,000 / 10,000 Thread append proofs replay byte-for-byte in a separate Node process (task sections 10, 11, 14 items 27-30)', (t) => {
  const runner = join(rootPath, 'tests', 'canonical-home-placement-engine-stress-runner.mjs');
  const register = join(rootPath, 'node_modules', 'ts-node', 'register');
  const started = Date.now();
  const result = spawnSync(process.execPath, ['-r', register, runner], {
    cwd: rootPath,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, TS_NODE_PROJECT: 'apps/api/tsconfig.json', TS_NODE_TRANSPILE_ONLY: 'true' },
  });
  assert.equal(result.status, 0, `runner failed: ${result.stderr}`);
  const report = JSON.parse(result.stdout);
  t.diagnostic(`replay on ${report.platform} ${report.node}: ${JSON.stringify(report.stress.map((entry) => ({ threads: entry.threads, maxAttempt: entry.maxAttempt, elapsedMs: entry.elapsedMs })))} total ${Date.now() - started} ms`);
  assert.equal(report.ok, true, JSON.stringify(report));
  assert.deepEqual(report.vectors.map((vector) => vector.id), ['GV-01', 'GV-02', 'GV-03', 'GV-04', 'GV-05', 'GV-06', 'GV-07']);
  for (const vector of report.vectors) assert.equal(vector.matched, true, `${vector.id} replays exactly`);
  assert.deepEqual(report.vectors.find((vector) => vector.id === 'GV-01'), { id: 'GV-01', matched: true, x: '534265', y: '944722', attempt: 0 });
  assert.deepEqual(report.vectors.find((vector) => vector.id === 'GV-07'), { id: 'GV-07', matched: true, x: '8240675', y: '9920020', attempt: 34 });
  assert.deepEqual(report.stress.map((entry) => entry.threads), [100, 1000, 10000]);
  for (const entry of report.stress) {
    const golden = STRESS_GOLDENS[entry.threads];
    assert.equal(entry.placed, entry.threads, `${entry.threads} Threads were all placed`);
    assert.equal(entry.worldFingerprint, golden.worldFingerprint, `${entry.threads}-Thread world fingerprint is pinned`);
    assert.equal(entry.fingerprintMatched, true);
    assert.equal(entry.maxAttempt, golden.maxAttempt, `${entry.threads}-Thread max attempt is pinned`);
    assert.equal(entry.withinMaxAttempts, true);
    assert.equal(entry.unique, true, `${entry.threads} distinct Threads never share one Home`);
    assert.equal(entry.separated, true, `${entry.threads} Homes keep the exact minimum separation`);
    assert.ok(entry.replayed >= 10 || entry.threads < 10);
    assert.equal(entry.replayMismatch, 0, `${entry.threads}: every replayed placement is unchanged by later growth, in any world order`);
  }
  assert.deepEqual(report.stress[2].originCounts, { NONE: 2503, RESOLVED: 2499, MULTIPLE: 2499, AMBIGUOUS: 2499 });
});
