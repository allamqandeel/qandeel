import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

// QIR-003 Bounded Foreground Intelligence Gatherer v1 static contract.
//
// This guard freezes exactly the QIR-003-owned invariants: the post-Safety
// concurrent launch of the frozen Human Intelligence lane + Memory +
// Hypothesis, the ONE shared 5000 ms non-HI foreground ceiling, the typed
// non-interchangeable source outcomes, the exact optional-availability
// classifier with a hard-fail-closed default, the no-Recommendation-on-
// unavailable/expired rule, the late-settlement discard, the bounded
// fail-soft source-outcome telemetry, the exactly-one conversational provider
// call, and the no-migration fact of the QIR-003 baseline.
//
// RE-PINNED by ISR-01 Stage 5 (CA-S5-03 / CA-S5-07, 2026-12-23): the gatherer and
// its two sources (the Memory retriever, the Hypothesis reasoning context) are
// RETIRED; one knowledge read supplies the Personal reply. The guard proves the
// old files do not exist, and proves every QIR-003 protection where it now
// lives: launched after Safety, never serial, one bounded wait, typed outcomes,
// a hard failure (a refused or malformed read) that stops the turn, late
// results discarded, exactly one read and one provider call.
//
// FORWARD-SAFETY IS MANDATORY HERE. This guard must never freeze:
//   * the current absence of a foreground Question channel (QIR-006 owns it);
//   * current global provider-context behavior (QIR-004 owns the budget);
//   * the current background provider-call count (QIR-005 owns the cap; the
//     guard reads no dispatcher source);
//   * Provider/model identifiers (final Provider/LLM selection is deferred;
//     the guard reads no model-profile or provider-adapter source);
//   * current local Memory/Hypothesis cap values (the guard reads no cap
//     source);
//   * future migrations (a later, separately reviewed migration in ANY domain
//     stays legal; the guard bans no future migration number or filename).
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

const CONTRACT_DOC = 'docs/bounded-foreground-intelligence-gatherer-v1.md';
// Deliberately narrow world: only the sources whose QIR-003-owned lines this
// guard asserts. No model-profile registry, no provider adapter, no
// memory/hypothesis cap source, and no post-response dispatcher source may
// ever enter this world (proven in G5).
const SOURCES = Object.freeze({
  contractDoc: CONTRACT_DOC,
  docsReadme: 'docs/README.md',
  packageJson: 'package.json',
  ci: '.github/workflows/api-ci.yml',
  orchestrator: 'apps/api/src/conversation/conversation-orchestrator.service.ts',
  orchestratorSpec: 'apps/api/src/conversation/conversation-orchestrator.service.spec.ts',
  // ISR-01 Stage 5 (CA-S5-01): the turn's one bounded knowledge read lives in the one Personal reply builder.
  personalReply: 'apps/api/src/conversation/personal-reply-request.service.ts',
  personalReplySpec: 'apps/api/src/conversation/personal-reply-request.service.spec.ts',
  // CA-S5-07: the one supply behind that builder, and the adapter that hands it the turn.
  knowledge: 'apps/api/src/memory/personal-reply-knowledge.service.ts',
  knowledgeSpec: 'apps/api/src/memory/personal-reply-knowledge.service.spec.ts',
  adapter: 'apps/api/src/conversation/personal-reply-knowledge.adapter.ts',
  telemetry: 'apps/api/src/observability/telemetry.service.ts',
});
// CA-S5-03 / CA-S5-07: one engine. These were replaced and must not come back beside it.
const RETIRED = Object.freeze([
  'apps/api/src/intelligence-runtime/bounded-foreground-intelligence-gatherer.service.ts',
  'apps/api/src/intelligence-runtime/bounded-foreground-intelligence-gatherer.types.ts',
  'apps/api/src/memory/memory-retriever.service.ts',
  'apps/api/src/memory/active-knowledge-context.ts',
  'apps/api/src/memory/personal-knowledge.projection.ts',
  'apps/api/src/hypothesis/hypothesis-reasoning-context.service.ts',
  'apps/api/src/hypothesis/reading-context-budget.ts',
  'apps/api/src/hypothesis/reading-rank-fusion.ts',
  'apps/api/src/recommendation/recommendation-grounding.service.ts',
]);
const shipped = Object.freeze({
  retiredPresent: Object.freeze(RETIRED.filter((path) => existsSync(new URL(path, root)))),
  ...Object.fromEntries(Object.entries(SOURCES).map(([key, path]) => [key, read(path)])),
  migrations: Object.freeze(readdirSync(new URL('database/migrations/', root)).filter((name) => name.endsWith('.sql'))),
});

const CONTRACT_SCRIPT = 'test:bounded-foreground-intelligence-gatherer-v1-contract';
const CONTRACT_COMMAND = 'node --test tests/bounded-foreground-intelligence-gatherer-v1-contract.test.mjs';

// Required statements of the normative document, checked against
// whitespace-flattened text so markdown line wrapping never splits a marker.
const REQUIRED_DOC_STATEMENTS = Object.freeze([
  // Identity.
  '# QANDEEL — Bounded Foreground Intelligence Gatherer v1',
  '**Task:** QIR-003 — Bounded Foreground Intelligence Gatherer v1',
  '**Status: ACTIVE / NORMATIVE**',
  'requires its own versioned, separately reviewed superseding contract',
  // Canonical entry baseline.
  '80532e671508708c0d496523cdb04f18da01f813',
  'f0501b644a87c16a2d25dd6269d91634b404efef',
  'PR #178',
  '33302907218',
  '0062_fast_deep_runtime_decision_policy_v2.sql',
  // The frozen no-migration fact, recorded here, banning nothing future.
  '**QIR-003 adds NO database migration.** The migration baseline remains 0062.',
  'it bans nothing about the future',
  'including migration 0063 and any later number, in any domain — is legal',
  // Concurrent post-Safety topology.
  '**After Safety returns ALLOW or GUIDED, the Conversation Orchestrator launches the frozen Human Intelligence lane, Memory retrieval, and Hypothesis reasoning in the same synchronous post-Safety stage, before awaiting any of them.**',
  'Memory and Hypothesis do not depend on Human Intelligence.',
  'Memory and Hypothesis do not depend on each other.',
  'Memory is never a serial stage after the Human Intelligence barrier.',
  'Hypothesis is never a serial stage after Memory.',
  'never their serial sum',
  '**Safety BLOCK short-circuits before any intelligence launch.**',
  // Ownership boundary and QHIA freeze.
  '**Memory + Hypothesis foreground acquisition and typed outcomes**',
  'NOT a whole-brain runtime planner',
  '**QIR-003 does not rewrite Human Intelligence.**',
  'the shared Snapshot + Reflection 300 ms foreground wait class',
  'the ONE existing QHIA barrier',
  'the consolidated ONE `humanIntelligence` provider field',
  // The one shared ceiling.
  'QIR_NON_HI_FOREGROUND_WAIT_BUDGET_MS = 5000',
  'The deadline starts ONCE, at Memory/Hypothesis gather launch.',
  '**The maximum QIR-003 non-HI foreground wait after launch is one 5000 ms ceiling.**',
  '**NOT** the QHIA 300 ms Human Intelligence budget, **NOT** a whole-turn budget, **NOT** a Provider SLA, and **NOT** a final product latency target.',
  // Typed outcomes.
  '`AVAILABLE`',
  '`LEGITIMATE_EMPTY`',
  '`OPTIONAL_AVAILABILITY_FAILURE`',
  '`FOREGROUND_BUDGET_EXPIRY`',
  'they fail closed rather than becoming ordinary degraded outcomes',
  '**Internal typed states and telemetry never collapse unavailable or expired into legitimate empty.**',
  'never a valid empty-memory assertion',
  "never converted into a fabricated `{ coverageState: 'EMPTY' }` result",
  // QIR-003 Fix 01: the total successful-result runtime boundary.
  '**The successful-result boundary is total over runtime values.**',
  'TypeScript erasure is never trusted at this boundary.',
  // Exact classifier.
  'Nest `ServiceUnavailableException` from the canonical read transport/configuration path',
  '`MemoryDataApiError` with HTTP status 408, 429, or 500–599.',
  'with any other 4xx status, including 401 and 403',
  '**The default is HARD FAIL CLOSED.**',
  'no error-message substring matching exists on this path',
  // Late settlement.
  'any late result is discarded for the current turn',
  'no second conversational provider call is triggered',
  'there is no retry, no fallback, no backup read, and no fan-out',
  // Recommendation dependency.
  '**Recommendation grounding is not called**',
  'There is no Recommendation fallback and no provider-generated replacement.',
  // Provider envelope and the one-call invariant.
  '**No extra LLM call may be introduced to interpret, reconcile, summarize, or recover missing intelligence. Exactly one normal conversational provider call per provider-generating turn remains mandatory.**',
  // Telemetry.
  '`qandeel.foreground.intelligence.source`',
  '`source = MEMORY | HYPOTHESIS`',
  '`outcome = AVAILABLE | LEGITIMATE_EMPTY | OPTIONAL_AVAILABILITY_FAILURE | FOREGROUND_BUDGET_EXPIRY | HARD_FAILURE`',
  '`processing_path = FAST | DEEP`',
  '`policy_version = "1"`',
  // Forward safety.
  'the current absence of future Question foreground consumption',
  'current global-context behavior',
  'the current background provider-call count',
  'Provider/model identifiers — final Provider/LLM selection is deferred',
  'any final product latency SLA',
  'future migrations',
  // Acceptance.
  'and exactly one conversational provider call remains the foreground',
]);

const executable = (source) => source.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/^\s*\/\/.*$/gmu, '');
const slice = (source, start, end) => {
  const from = source.indexOf(start);
  if (from < 0) return '';
  const to = source.indexOf(end, from + start.length);
  return to < 0 ? source.slice(from) : source.slice(from, to);
};
const count = (source, needle) => source.split(needle).length - 1;

function violated(property) {
  throw new Error(`QIR-003 Bounded Foreground Intelligence Gatherer contract violated: ${property}`);
}

function assertBoundedForegroundIntelligenceGathererContract(world) {
  const exe = Object.fromEntries(Object.entries(world)
    .filter(([, value]) => typeof value === 'string')
    .map(([key, source]) => [key, executable(source)]));

  // 1. The normative document exists, is substantive, and records every
  //    frozen statement (whitespace-flattened, wrap-safe).
  if (typeof world.contractDoc !== 'string' || world.contractDoc.length < 12000)
    violated('the QIR-003 normative document exists and is substantive');
  const flattened = world.contractDoc.replace(/\s+/gu, ' ');
  for (const statement of REQUIRED_DOC_STATEMENTS) {
    if (!flattened.includes(statement)) violated(`the document records: ${statement}`);
  }
  if (!world.docsReadme.includes('bounded-foreground-intelligence-gatherer-v1.md'))
    violated('docs/README.md links the QIR-003 normative document');

  // 2. RE-PINNED by ISR-01 Stage 5 (CA-S5-07): the gatherer and its sources are gone, and no ceiling leaked upward.
  if (world.retiredPresent.length !== 0) violated(`a retired foreground source is back beside the one supply: ${world.retiredPresent.join(', ')}`);
  if (world.orchestrator.includes('REPLY_KNOWLEDGE_WAIT_MS'))
    violated('the 5000 ms ceiling stays inside the request builder: the orchestrator never touches it');

  // 3-4. The supply behind the bounded wait: exactly ONE database read a turn - no retry, no fallback, no second read - with its
  //      own bounds, both inside the builder's 5000 ms ceiling, so a slow source normally ends as its own typed answer.
  if (count(exe.knowledge, "'server_personal_reply_knowledge_v1'") !== 1)
    violated('exactly one knowledge read per turn: no retry, no fallback, no second read');
  if (!exe.knowledge.includes('}, { timeoutMs: policy.readTimeoutMs }));')) violated('the one read carries its own bound');
  const bound = (name) => Number((exe.knowledge.match(new RegExp(`${name}: ([\\d_]+),`, 'u'))?.[1] ?? 'NaN').replaceAll('_', ''));
  if (!(bound('readTimeoutMs') > 0 && bound('queryWaitMs') > 0 && bound('readTimeoutMs') + bound('queryWaitMs') < 5000))
    violated('the read bound and the wait for the query vector together stay inside the 5000 ms ceiling');
  if (/setInterval\(|sleep\(|delay\(|AbortController|\.abort\(/u.test(exe.knowledge + exe.personalReply))
    violated('no interval, sleep, or broad cancellation architecture is introduced');

  // 5. What the supply answers is typed: nothing found, not permitted and unavailable are never one another, and only
  //    unavailability reaches the builder as the approved availability failure.
  if (!world.knowledge.includes("readonly outcome: 'SUPPLIED' | 'NOT_PERMITTED' | 'UNAVAILABLE';"))
    violated('the supply outcomes are exactly SUPPLIED | NOT_PERMITTED | UNAVAILABLE');
  if (!exe.adapter.includes("if (supply.outcome === 'UNAVAILABLE') throw new ServiceUnavailableException('PERSONAL_KNOWLEDGE_UNAVAILABLE');"))
    violated('an unavailable supply is an availability failure, never a fabricated empty answer');

  // 6. The hard-failure class: a REFUSED read (any 4xx but 408 / 429) or a MALFORMED answer is thrown as itself, never softened
  //    into a reply without knowledge; classified by type and status, never by message or upstream database identity.
  const refusal = slice(exe.knowledge, 'function isRefusedOrMalformed(', '\n}');
  if (!refusal.includes('return error instanceof MalformedRead')
    || !refusal.includes('(error instanceof DataApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429)'))
    violated('a refused or malformed read is exactly the hard-failure class');
  if (/\.message|upstream/iu.test(refusal)) violated('no failure is ever classified by its message or its upstream identity');
  const failure = slice(world.knowledge, '    } catch (error) {\n      if (isRefusedOrMalformed(error)) {', "      return this.nothing('UNAVAILABLE', request, turn);");
  if (!/if \(isRefusedOrMalformed\(error\)\) \{[\s\S]*?throw error;\n {6}\}/u.test(failure))
    violated('a refused or malformed read rethrows the ORIGINAL error: the turn fails closed upstream');

  // 6b. QIR-003 Fix 01 (QIR-003-F01), on the one read: a successful answer is validated TOTALLY over runtime `unknown` before
  //     anything of it is supplied - TypeScript erasure is never trusted and "it is an array" is never enough.
  if (!exe.knowledge.includes('function parseRead(raw: unknown): KnowledgeRead | \'UNUSABLE\' {') || !exe.knowledge.includes('read = parseRead(await this.serviceApi.rpc<unknown>('))
    violated('the successful boundary is total over unknown runtime values, and the read goes through it');
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 Steps 2 and 3 (the Product Owner's implementation authorization, 2026-12-23; declared): the two row parsers
  // are functions of their own (the unified supply reads the same rows); every proof is still asked of the whole boundary.
  const parser = ['function parseMemoryRow(', 'function parseReadingRow(', 'function parseRead('].map((start) => slice(exe.knowledge, start, '\n}')).join('\n');
  for (const row of ['parseMemoryRow(entry)', 'parseReadingRow(entry, known)']) if (!parser.includes(row)) violated(`every supplied row goes through its parser: missing ${row}`);
  for (const proof of [
    "must(r.state === 'ANSWERED' &&", 'content: text(m.content)', 'source: text(m.source)', 'subject: optionalText(m.subject)', 'statement: text(h.statement)',
    'opened: flag(h.opened), contested: flag(h.contested)', 'return must(items.has(memory), memory);', 'return must(readings.has(reading), reading);',
  ]) {
    if (!parser.includes(proof)) violated(`every supplied field is positively proven at runtime: missing ${proof}`);
  }
  if (!exe.knowledge.includes('const must = <T>(ok: boolean, value: T): T => { if (!ok) throw new MalformedRead(); return value; };'))
    violated('a malformed answer fails closed by typed identity');

  // 7. A person whose consent bars use is supplied nothing, and everything held for them is dropped at once.
  if (!/if \(read === 'UNUSABLE'\) \{\n\s+this\.purgePerson\(request\.userId\);\n\s+return this\.nothing\('NOT_PERMITTED', request, turn\);/u.test(world.knowledge))
    violated('a barred person is supplied nothing and nothing stays held for them');

  // 8. RE-PINNED by ISR-01 Stage 5 (CA-S5-01/03): what QIR-003 protects on the live turn is unchanged - Safety short-circuit,
  //    then the Human Intelligence lane and the knowledge read launched before either is awaited - but the knowledge read is
  //    now the ONE supply of the one Personal builder (personalReply.open), used by text, voice notes and calls alike.
  const blockAt = world.orchestrator.indexOf("safety.disposition === 'BLOCK'");
  const himLaunchAt = world.orchestrator.indexOf("const himForegroundLanePromise = this.engine('him_context'");
  const knowledgeLaunchAt = world.orchestrator.indexOf('const personalReply = this.personalReply.open({');
  const himJoinAt = world.orchestrator.indexOf('await himForegroundLanePromise');
  const knowledgeJoinAt = world.orchestrator.indexOf('await personalReply.assemble({');
  if (blockAt < 0 || himLaunchAt < 0 || knowledgeLaunchAt < 0 || himJoinAt < 0 || knowledgeJoinAt < 0)
    violated('the post-Safety launch/join topology exists: BLOCK short-circuit, two launches, two joins');
  if (!(blockAt < himLaunchAt && himLaunchAt < knowledgeLaunchAt && knowledgeLaunchAt < himJoinAt && himJoinAt < knowledgeJoinAt))
    violated('Safety precedes both launches, and both launches precede both joins');
  if ((world.orchestrator.match(/this\.personalReply\.open\(/gu) ?? []).length !== 1 || (world.personalReply.match(/source\.supply\(/gu) ?? []).length !== 1)
    violated('exactly one knowledge read per turn: no backup read and no second read path');
  for (const retired of ["this.engine('memory_retrieval'", "this.engine('hypothesis_context'", 'this.memoryRetriever', 'this.hypothesisReasoningContext', 'foregroundIntelligenceGatherer', 'recommendationGrounding']) {
    if (exe.orchestrator.includes(retired) || exe.personalReply.includes(retired))
      violated(`no serial or second foreground knowledge stage exists: found ${retired}`);
  }
  // open() is synchronous: every read is launched before any await, and the failure handler is attached at once.
  const open = slice(world.personalReply, '  open(turn: ', '      assemble: async (input) => {');
  const readAt = open.indexOf('const known = this.readKnowledge({');
  const swallowAt = open.indexOf('known.catch(() => undefined);');
  if (readAt < 0 || !(swallowAt > readAt)) violated('the swallow handler is attached to the launched read before any await');
  if (/\bawait\b/u.test(executable(open))) violated('the reads are launched together: nothing is awaited at launch');

  // 9. ONE 5000 ms ceiling, bound once, and the typed outcomes: only an availability failure or expiry leaves the source
  //    out; everything else is recorded as a hard failure and rejects with the ORIGINAL error.
  const read = slice(world.personalReply, 'private async readKnowledge(', '\n  }');
  if (!world.personalReply.includes('export const REPLY_KNOWLEDGE_WAIT_MS = 5_000;'))
    violated('the knowledge read keeps the ONE 5000 ms foreground ceiling');
  if ((exe.personalReply.match(/REPLY_KNOWLEDGE_WAIT_MS/gu) ?? []).length !== 2
    || !read.includes("await within(read, REPLY_KNOWLEDGE_WAIT_MS, { state: 'FOREGROUND_BUDGET_EXPIRY', value: NOTHING_SUPPLIED });"))
    violated('the ceiling is bound exactly once, around the one read, and expiry is its own outcome');
  if (!read.includes("if (isUnavailable(error)) return { state: 'OPTIONAL_AVAILABILITY_FAILURE', value: NOTHING_SUPPLIED };\n        this.record('HARD_FAILURE');\n        throw error;"))
    violated('a hard failure is recorded and rethrown as itself; only unavailability leaves the source out');
  const availability = slice(exe.personalReply, 'function isUnavailable(', '\n}');
  if (!availability.includes('if (error instanceof ServiceUnavailableException) return true;')
    || !availability.includes('return error instanceof MemoryDataApiError && (error.status === 408 || error.status === 429 || (error.status >= 500 && error.status <= 599));')
    || /\.message|upstream/iu.test(availability))
    violated('unavailability is exactly the approved transport set, by type and status, hard-fail-closed by default');
  if (!exe.personalReply.includes('.finally(() => clearTimeout(timer));') || (exe.personalReply.match(/setTimeout\(/gu) ?? []).length !== 1)
    violated('one bounded wait helper owns the timer and always clears it');
  if (!read.includes("(value) => ({ state: hasItems(value) ? 'AVAILABLE' : 'LEGITIMATE_EMPTY', value }),"))
    violated('a legitimate empty answer is its own outcome, never confused with an unavailable one');
  if (!exe.personalReply.includes("try { this.telemetry.recordForegroundIntelligenceSource('MEMORY', outcome, 'FAST'); } catch"))
    violated('the source outcome is recorded, fail-soft');

  // 10. The frozen QHIA lane and the one-provider-call invariant, re-asserted
  //     exactly as the QHIA closure guards freeze them (no new ceiling).
  if (!world.orchestrator.includes('const HUMAN_INTELLIGENCE_FOREGROUND_WAIT_BUDGET_MS = 300;'))
    violated('the QHIA 300 ms shared Human Intelligence budget is untouched');
  if (!world.orchestrator.includes('await Promise.all([snapshotReadPromise, reflectionReadPromise])'))
    violated('the ONE frozen Human Intelligence barrier is untouched');
  if ((world.orchestrator.match(/Promise\.all\(/gu) ?? []).length !== 1)
    violated('the orchestrator gains no second barrier construct: the frozen Human Intelligence Promise.all stays the only one');
  if ((world.orchestrator.match(/setTimeout\(/gu) ?? []).length !== 2)
    violated('the orchestrator gains no new timer: exactly the two frozen Human Intelligence budgets remain');
  if ((world.orchestrator.match(/this\.router\.generate\(/gu) ?? []).length !== 1)
    violated('exactly one conversational provider invocation exists on the turn path');
  if ((world.orchestrator.match(/buildHumanIntelligenceProviderSemantics\(/gu) ?? []).length !== 1)
    violated('the one Human Intelligence provider envelope is compiled exactly once');
  if (/FOREGROUND_WAIT_BUDGET_MS = (?!300;)/u.test(exe.orchestrator))
    violated('no foreground wait budget other than the frozen 300 ms constant is declared in the orchestrator');

  // 11. Bounded fail-soft source-outcome telemetry over finite registries.
  if (!world.telemetry.includes("createCounter('qandeel.foreground.intelligence.source')"))
    violated('the bounded foreground intelligence source-outcome metric exists');
  if (!world.telemetry.includes("const FOREGROUND_INTELLIGENCE_SOURCES:ReadonlySet<string>=new Set(['MEMORY','HYPOTHESIS']);"))
    violated('the source registry is exactly MEMORY | HYPOTHESIS');
  if (!world.telemetry.includes("const FOREGROUND_INTELLIGENCE_SOURCE_OUTCOMES:ReadonlySet<string>=new Set(['AVAILABLE','LEGITIMATE_EMPTY','OPTIONAL_AVAILABILITY_FAILURE','FOREGROUND_BUDGET_EXPIRY','HARD_FAILURE']);"))
    violated('the outcome registry is exactly the five frozen outcomes');
  if (!world.telemetry.includes("const FOREGROUND_INTELLIGENCE_POLICY_VERSION='1';"))
    violated('the QIR-003 telemetry policy version is exactly "1"');
  // The three drop-gates are asserted INSIDE the QIR-003 recorder's own guard
  // block, never merely somewhere in the telemetry file: later tasks add their
  // own bounded recorders that legitimately reuse the same shared path
  // validator, and a file-wide `includes` would let this recorder silently lose
  // a gate while another recorder still mentioned it.
  const foregroundSourceGates = slice(world.telemetry, ' recordForegroundIntelligenceSource(', 'this.foregroundIntelligenceSourceOutcomes.add');
  if (!foregroundSourceGates) violated('the bounded foreground source recorder exists as a bounded block');
  for (const gate of ['FOREGROUND_INTELLIGENCE_SOURCES.has(source)', 'FOREGROUND_INTELLIGENCE_SOURCE_OUTCOMES.has(outcome)', 'isRuntimeRoutingPath(path)']) {
    if (!foregroundSourceGates.includes(gate))
      violated(`telemetry drops rather than emits anything outside the finite registries: missing ${gate}`);
  }
  if (!world.telemetry.includes('this.foregroundIntelligenceSourceOutcomes.add?.(1,{source,outcome,processing_path:path,policy_version:FOREGROUND_INTELLIGENCE_POLICY_VERSION});'))
    violated('the metric carries exactly the four finite dimensions');
  for (const existing of ["createCounter('qandeel.routing.decisions')", "createCounter('qandeel.engine.duration'", 'withEngine']) {
    if (!world.telemetry.includes(existing) && !world.telemetry.includes(existing.replace('createCounter', 'createHistogram')))
      violated(`existing engine telemetry remains: missing ${existing}`);
  }

  // 12. The deterministic runtime proofs exist: structure without runtime
  //     proof is exactly the vacuity this contract prevents.
  // RE-PINNED by ISR-01 Stage 5 (CA-S5-07): the gatherer spec's proofs, in the specs of the builder and of the supply.
  for (const [name, spec, proofs] of [
    ['request builder', world.personalReplySpec, [
      'jest.useFakeTimers()', 'REPLY_KNOWLEDGE_WAIT_MS - 1', "'FOREGROUND_BUDGET_EXPIRY'", 'found and nothing known are told apart',
      'leaves the knowledge out, is recorded as unavailable (never as nothing known), and the reply goes on',
      "['a refusal', new MemoryDataApiError(403)], ['a broken invariant', new Error('integrity')]", 'fails the turn before any provider',
      'a failure that settles before the join is not lost and not unhandled',
    ]],
    ['knowledge supply', world.knowledgeSpec, [
      'is not an outage: it is thrown, recorded, and never softened into a reply without knowledge',
      "['a malformed answer',", "['a refused read', refuses(403)]", "['a timeout', refuses(408)], ['a rate limit', refuses(429)], ['an outage', refuses(503)]",
      'a named item without its content is a malformed read, never a guess', '.rejects.toBeInstanceOf(MalformedRead)',
      'a query that is late is not waited for past its bound', 'consent: barred use supplies nothing and drops every name',
    ]],
  ]) {
    for (const proof of proofs) if (!spec.includes(proof)) violated(`the ${name} spec proves the bound deterministically: missing ${proof}`);
  }
  for (const proof of [
    // RE-PINNED by ISR-01 Stage 5: the same proofs on the one knowledge read (no Recommendation: CA-S5-03).
    'QIR-003 - what is known about the person, joined within one bounded wait',
    'before awaiting either',
    'never their sum',
    'bounds the wait to ONE 5000 ms deadline, leaves the late knowledge out, and discards every late settlement',
    'fails CLOSED on a non-approved failure',
  ]) {
    if (!world.orchestratorSpec.includes(proof))
      violated(`the orchestrator spec proves the QIR-003 turn topology: missing ${proof}`);
  }

  // 13. Registration: package script and CI step, before database bootstrap.
  const packageJson = JSON.parse(world.packageJson);
  if (packageJson.scripts?.[CONTRACT_SCRIPT] !== CONTRACT_COMMAND)
    violated(`the package script remains registered exactly: ${CONTRACT_SCRIPT}`);
  const ciStep = world.ci.indexOf(CONTRACT_SCRIPT);
  if (ciStep < 0) violated('CI runs the QIR-003 static contract');
  if (!(ciStep < world.ci.indexOf('Apply all migrations to fresh PostgreSQL')))
    violated('the QIR-003 static contract runs in CI before the database bootstrap: a pure static guard needs no database');

  // 14. The durable historical fact this guard owns: the QIR-003 entry
  //     migration baseline 0062 EXISTS. "QIR-003 added no migration" is
  //     recorded in the normative document above; no future migration number,
  //     filename, or domain is ever banned by this guard (proven in G3).
  if (!Array.isArray(world.migrations) || world.migrations.length === 0)
    violated('the world carries the database migration listing');
  if (!world.migrations.includes('0062_fast_deep_runtime_decision_policy_v2.sql'))
    violated('the QIR-003 entry migration baseline 0062 exists');
}

test('G1 - the shipped repository satisfies the QIR-003 contract', () => {
  assert.doesNotThrow(() => assertBoundedForegroundIntelligenceGathererContract(shipped));
});

test('G2 - anti-vacuity: the real guard rejects every named regression', () => {
  const drifts = [
    ['the normative document was deleted', { contractDoc: '' }],
    ['the no-migration fact was withdrawn', {
      contractDoc: shipped.contractDoc.replace('**QIR-003 adds NO database migration.**', 'QIR-003 adds one migration.'),
    }],
    ['the hard-fail-closed default was withdrawn from the document', {
      contractDoc: shipped.contractDoc.replace('**The default is HARD FAIL CLOSED.**', 'The default is graceful degradation.'),
    }],
    ['the one-ceiling rule was withdrawn from the document', {
      contractDoc: shipped.contractDoc.replace('launch is one 5000 ms ceiling.**', 'launch is two additive 5000 ms ceilings.**'),
    }],
    ['the not-a-product-SLA statement was withdrawn', {
      contractDoc: shipped.contractDoc.replace('**NOT** a final product latency target.', 'the final product latency target.'),
    }],
    ['the exactly-one-provider-call statement was withdrawn', {
      contractDoc: shipped.contractDoc.replace('per provider-generating turn remains mandatory.**', 'per provider-generating turn is merely encouraged.**'),
    }],
    ['the docs index lost the document link', {
      docsReadme: shipped.docsReadme.replaceAll('bounded-foreground-intelligence-gatherer-v1.md', 'missing.md'),
    }],
    ['the retired gatherer came back beside the one supply', { retiredPresent: Object.freeze([RETIRED[0]]) }],
    ['the retired Memory retriever came back beside the one supply', { retiredPresent: Object.freeze([RETIRED[2]]) }],
    ['the ceiling leaked into the orchestrator', {
      orchestrator: `${shipped.orchestrator}\n// drift\nexport const orchestratorCeiling = { REPLY_KNOWLEDGE_WAIT_MS: 1 };\n`,
    }],
    ['the supply read the database twice', {
      knowledge: shipped.knowledge.replace("    if (read === 'UNUSABLE') {", "    void this.serviceApi.rpc<unknown>('server_personal_reply_knowledge_v1', {});\n    if (read === 'UNUSABLE') {"),
    }],
    ['the read lost its own bound', { knowledge: shipped.knowledge.replace('}, { timeoutMs: policy.readTimeoutMs }));', '}));') }],
    ['the read bound outgrew the ceiling', { knowledge: shipped.knowledge.replace('readTimeoutMs: 2_500,', 'readTimeoutMs: 9_500,') }],
    ['an unavailable supply became a fabricated empty answer', {
      adapter: shipped.adapter.replace("if (supply.outcome === 'UNAVAILABLE') throw new ServiceUnavailableException('PERSONAL_KNOWLEDGE_UNAVAILABLE');", ''),
    }],
    ['a refused read was softened into no knowledge', {
      knowledge: shipped.knowledge.replace('        throw error;\n      }\n', '      }\n'),
    }],
    ['a refusal left the hard-failure class', {
      knowledge: shipped.knowledge.replace('error.status !== 408 && error.status !== 429)', 'error.status !== 403 && error.status !== 408 && error.status !== 429)'),
    }],
    ['a malformed answer left the hard-failure class', { knowledge: shipped.knowledge.replace('return error instanceof MalformedRead\n    ||', 'return false\n    ||') }],
    ['classification became an error-message substring match', {
      knowledge: shipped.knowledge.replace('return error instanceof MalformedRead\n', "return error instanceof MalformedRead || String((error as Error).message).includes('refused')\n"),
    }],
    ['a successful answer stopped being validated', {
      knowledge: shipped.knowledge.replace('read = parseRead(await this.serviceApi.rpc<unknown>(', 'read = (await this.serviceApi.rpc<KnowledgeRead>('),
    }],
    ['a required field proof was dropped (QIR-003-F01)', { knowledge: shipped.knowledge.replace('content: text(m.content)', 'content: m.content as string') }],
    ['a named item without its content was accepted', { knowledge: shipped.knowledge.replace('return must(items.has(memory), memory);', 'return memory;') }],
    ['a malformed answer stopped failing closed', { knowledge: shipped.knowledge.replace('if (!ok) throw new MalformedRead(); return value;', 'return value;') }],
    ['a barred person kept what was held for them', { knowledge: shipped.knowledge.replace("      this.purgePerson(request.userId);\n      return this.nothing('NOT_PERMITTED'", "      return this.nothing('NOT_PERMITTED'") }],
    ['the builder awaited the read at launch (serial again)', {
      personalReply: shipped.personalReply.replace("const known = this.readKnowledge({", "const known = await this.readKnowledge({"),
    }],
    ['the swallow handler was dropped: a fast hard failure could go unhandled', {
      personalReply: shipped.personalReply.replace("    known.catch(() => undefined);\n", ""),
    }],
    ['a serial Memory stage reappeared in the orchestrator', {
      orchestrator: shipped.orchestrator.replace("const assembled = await personalReply.assemble({", "const memoryContextAgain = await this.engine('memory_retrieval',selection.path,()=>this.memoryRetriever.retrieve(userId, accessToken, userTurn.content));\n      void memoryContextAgain;\n      const assembled = await personalReply.assemble({"),
    }],
    ['a second knowledge read appeared', {
      personalReply: shipped.personalReply.replace("this.engine('personal_knowledge', () => source.supply(turn))", "this.engine('personal_knowledge', () => source.supply(turn).catch(() => source.supply(turn)))"),
    }],
    ['the knowledge ceiling was raised', {
      personalReply: shipped.personalReply.replace("REPLY_KNOWLEDGE_WAIT_MS = 5_000;", "REPLY_KNOWLEDGE_WAIT_MS = 15_000;"),
    }],
    ['the knowledge read lost its ceiling', {
      personalReply: shipped.personalReply.replace("await within(read, REPLY_KNOWLEDGE_WAIT_MS, { state: 'FOREGROUND_BUDGET_EXPIRY', value: NOTHING_SUPPLIED });", "await read;"),
    }],
    ['a hard failure was swallowed into nothing known', {
      personalReply: shipped.personalReply.replace("        this.record('HARD_FAILURE');\n        throw error;", "        return { state: 'LEGITIMATE_EMPTY', value: NOTHING_SUPPLIED };"),
    }],
    ['a refusal was classified as unavailability', {
      personalReply: shipped.personalReply.replace("error.status === 408 || ", "error.status === 403 || error.status === 408 || "),
    }],
    ['the bounded wait stopped clearing its timer', {
      personalReply: shipped.personalReply.replace(".finally(() => clearTimeout(timer))", ""),
    }],
    ['a Recommendation stage came back on the Personal turn (CA-S5-03)', {
      orchestrator: shipped.orchestrator.replace("      const assembled = await personalReply.assemble({", "      const recommendationGrounding = this.recommendationGrounding.ground(undefined);\n      const assembled = await personalReply.assemble({"),
    }],
    ['a second foreground barrier appeared in the orchestrator', {
      orchestrator: shipped.orchestrator.replace("const interactionPreferences = await interactionPreferencesPromise;", "const [interactionPreferences] = await Promise.all([interactionPreferencesPromise]);"),
    }],
    ['a third orchestrator timer appeared', {
      orchestrator: shipped.orchestrator.replace("      const personalReply = this.personalReply.open({", "      setTimeout(() => undefined, 25);\n      const personalReply = this.personalReply.open({"),
    }],
    ['the QHIA 300 ms budget was raised', {
      orchestrator: shipped.orchestrator.replace('const HUMAN_INTELLIGENCE_FOREGROUND_WAIT_BUDGET_MS = 300;', 'const HUMAN_INTELLIGENCE_FOREGROUND_WAIT_BUDGET_MS = 5000;'),
    }],
    ['a second conversational provider invocation appeared', {
      orchestrator: `${shipped.orchestrator}\n// drift\nconst second = (o) => o.engine('model_router', 'FAST', () => this.router.generate({}));\n`,
    }],
    ['the source-outcome metric was removed', {
      telemetry: shipped.telemetry.replaceAll("createCounter('qandeel.foreground.intelligence.source')", "createCounter('andeel.foreground.freeform')"),
    }],
    ['the outcome registry was widened', {
      telemetry: shipped.telemetry.replace(
        "new Set(['AVAILABLE','LEGITIMATE_EMPTY','OPTIONAL_AVAILABILITY_FAILURE','FOREGROUND_BUDGET_EXPIRY','HARD_FAILURE'])",
        "new Set(['AVAILABLE','LEGITIMATE_EMPTY','OPTIONAL_AVAILABILITY_FAILURE','FOREGROUND_BUDGET_EXPIRY','HARD_FAILURE','PARTIAL'])",
      ),
    }],
    ['telemetry stopped validating the processing path', {
      telemetry: shipped.telemetry.replace('if(!isRuntimeRoutingPath(path))return;', 'void path;'),
    }],
    ['the deterministic deadline proof was gutted from the builder spec', {
      personalReplySpec: shipped.personalReplySpec.replaceAll('REPLY_KNOWLEDGE_WAIT_MS - 1', '0'),
    }],
    ['the refused-read proof was gutted from the supply spec', {
      knowledgeSpec: shipped.knowledgeSpec.replace('is not an outage: it is thrown, recorded, and never softened into a reply without knowledge', 'retired'),
    }],
    ['the orchestrator concurrency proof was gutted', {
      orchestratorSpec: shipped.orchestratorSpec.replace('QIR-003 - what is known about the person, joined within one bounded wait', 'retired block'),
    }],
    ['the static guard was deregistered from package scripts', {
      packageJson: shipped.packageJson.replace('"test:bounded-foreground-intelligence-gatherer-v1-contract":', '"test:bounded-foreground-intelligence-gatherer-v1-contract-retired":'),
    }],
    ['the static guard was deregistered from CI', {
      ci: shipped.ci.replaceAll('test:bounded-foreground-intelligence-gatherer-v1-contract', 'echo skipped'),
    }],
    ['the entry migration baseline 0062 disappeared from the listing', {
      migrations: Object.freeze(shipped.migrations.filter((name) => name !== '0062_fast_deep_runtime_decision_policy_v2.sql')),
    }],
  ];

  for (const [label, overrides] of drifts) {
    const mutated = { ...shipped, ...overrides };
    for (const key of Object.keys(overrides)) {
      assert.notDeepEqual(mutated[key], shipped[key], `the "${label}" mutation actually replaced its source`);
    }
    assert.throws(
      () => assertBoundedForegroundIntelligenceGathererContract(mutated),
      /QIR-003 Bounded Foreground Intelligence Gatherer contract violated/u,
      `the guard rejects: ${label}`,
    );
  }
});

test('G3 - forward safety: every change a later QIR task is expected to make stays legal', () => {
  // QIR-004 owns the ONE final request assembly; a later reviewed task may reshape that surface without touching QIR-003
  // law (RE-ANCHORED by ISR-01 Stage 5: the assembly is inside the Personal builder).
  const assembleLine = 'const assembled = this.assembler.assemble({';
  assert.ok(shipped.personalReply.includes(assembleLine), 'the provider-request assembly exists at the baseline to wrap');
  const budgeted = shipped.personalReply.replace(assembleLine, 'const assembled = this.assemblerV2.assemble({');
  assert.doesNotThrow(() => assertBoundedForegroundIntelligenceGathererContract({ ...shipped, personalReply: budgeted }),
    'QIR-004 may change the global integrated context budget');

  // Another bounded foreground channel may appear in the orchestrator.
  const joinLine = '      const interactionPreferences = await interactionPreferencesPromise;';
  assert.ok(shipped.orchestrator.includes(joinLine), 'a join exists at the baseline to extend');
  const channel = shipped.orchestrator.replace(joinLine,
    `${joinLine}\n      const futureOpportunity = await this.engine('future_opportunity',selection.path,()=>this.futureOpportunityChannel.read(userId, accessToken, claimed.session_id));`);
  assert.doesNotThrow(() => assertBoundedForegroundIntelligenceGathererContract({ ...shipped, orchestrator: channel, personalReply: budgeted }),
    'a later reviewed foreground channel stays legal');

  // Future migrations: a later, separately reviewed migration stays legal -
  // by number AND by domain, including a v2 of this very task's domain.
  for (const future of ['0063_integrated_context_budget_v1.sql', '0063_bounded_foreground_intelligence_gatherer_v2.sql', '0099_unrelated_future_authority.sql']) {
    assert.doesNotThrow(() => assertBoundedForegroundIntelligenceGathererContract({
      ...shipped,
      migrations: Object.freeze([...shipped.migrations, future]),
    }), `a later reviewed migration stays legal: ${future}`);
  }

  // A later reviewed amendment may extend the normative document.
  assert.doesNotThrow(() => assertBoundedForegroundIntelligenceGathererContract({
    ...shipped,
    contractDoc: `${shipped.contractDoc}\n\n## Amendment A1 (QIR-00x)\n\nRecorded under its own reviewed contract.\n`,
  }), 'a later reviewed document amendment stays legal');

  // A later QIR task may add its own static-contract CI step.
  const ciStepLine = shipped.ci.match(/^.*test:bounded-foreground-intelligence-gatherer-v1-contract.*$/mu)[0];
  assert.doesNotThrow(() => assertBoundedForegroundIntelligenceGathererContract({
    ...shipped,
    ci: shipped.ci.replace(ciStepLine,
      `${ciStepLine}\n      - {name: Verify QIR-004 context budget static contract, run: npm run test:qir-004-contract}`),
  }), 'a later QIR static-contract CI step stays legal');
});

test('G4 - the contract guard is wired into package scripts and CI', () => {
  const packageJson = JSON.parse(shipped.packageJson);
  assert.equal(packageJson.scripts[CONTRACT_SCRIPT], CONTRACT_COMMAND);
  const step = shipped.ci.indexOf(CONTRACT_SCRIPT);
  assert.ok(step > 0, 'CI runs the QIR-003 static contract');
  assert.ok(step < shipped.ci.indexOf('Apply all migrations to fresh PostgreSQL'),
    'it runs before the database bootstrap: a pure static guard needs no database');
});

test('G5 - the guard is structurally independent of every mutable census gap', () => {
  const worldPaths = Object.values(SOURCES);
  for (const excluded of [
    'apps/api/src/model-router/model-profile.registry.ts',
    'apps/api/src/hypothesis/hypothesis-reasoning-context.types.ts',
    'apps/api/src/post-response-intelligence/post-response-intelligence-dispatcher.service.ts',
  ]) {
    assert.ok(!worldPaths.includes(excluded), `the guard world never includes ${excluded}`);
  }
  assert.ok(worldPaths.every((path) => !path.includes('providers/')),
    'the guard world never includes a provider adapter source');

  // The guard function itself never names a mutable-gap literal: not a vendor
  // model identifier, not a routing threshold, and not a cap VALUE.
  const guardSource = assertBoundedForegroundIntelligenceGathererContract.toString();
  for (const forbidden of [
    'DEEP_INPUT_LENGTH',
    'MAX_SELECTED_MEMORIES',
    'MAX_MODEL_HYPOTHESES =',
    'MAX_HYPOTHESIS_CONTEXT_STRING_CHARS',
    'maxRetained',
    'recencyTurns',
    'standingShare',
    ['claude', '-'].join(''),
    ['gpt', '-'].join(''),
    ['gem', 'ini'].join(''),
    ['ha', 'iku'].join(''),
    ['son', 'net'].join(''),
  ]) {
    assert.ok(!guardSource.includes(forbidden), `the guard never depends on the mutable census literal ${forbidden}`);
  }

  // The guard never bans a future migration: its only migration rule is the
  // EXISTENCE of the frozen 0062 entry baseline.
  assert.ok(!/006[3-9]|00[7-9]\d/u.test(guardSource.replace('0062_fast_deep_runtime_decision_policy_v2', '')),
    'the guard names no future migration number');
});
