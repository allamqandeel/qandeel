// W3-MEGA-M — Conversational Memory Control & Trust (E2E-D-13): static contract.
//
// Each detector guards one property the task froze, runs clean on the shipped source, and is proven able to fail by
// planted defects below. Behaviour is proven elsewhere (API Jest on the production route; real PostgreSQL in
// database/verify-migration-0128.mjs); this contract keeps the SHAPE from drifting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/gu, '\n');
function walk(dir) {
  const out = [];
  for (const name of readdirSync(join(root, dir))) {
    const path = `${dir}/${name}`;
    if (statSync(join(root, path)).isDirectory()) { if (name !== 'node_modules' && name !== '__tests__') out.push(...walk(path)); } else out.push(path);
  }
  return out;
}

const shipped = Object.freeze({
  migration: read('database/migrations/0128_conversational_memory_control_v1.sql'),
  interpreter: read('apps/api/src/memory/memory-control.interpreter.ts'),
  resolution: read('apps/api/src/memory/memory-control.resolution.ts'),
  // MEM-AR-01A: the shared comparison normalizer and light stem the resolution consumes; pure like it.
  arabicText: read('apps/api/src/memory/arabic-text.ts'),
  service: read('apps/api/src/memory/memory-control.service.ts'),
  copy: read('apps/api/src/memory/memory-control.copy.ts'),
  controlRepository: read('apps/api/src/memory/memory-control.repository.ts'),
  orchestrator: read('apps/api/src/conversation/conversation-orchestrator.service.ts'),
  conversationRepository: read('apps/api/src/conversation/conversation.repository.ts'),
  enrichment: read('apps/api/src/background-intelligence/background-intelligence-enrichment.service.ts'),
  evaluator: read('apps/api/src/memory/memory-write-evaluator.service.ts'),
  mobileNames: walk('apps/mobile/src').join('\n'),
  mobileSource: walk('apps/mobile/src').filter((path) => /\.(?:ts|tsx)$/u.test(path)).map((path) => read(path)).join('\n'),
  packageJson: read('package.json'),
  ci: read('.github/workflows/api-ci.yml'),
});
const controlModules = (w) => [w.interpreter, w.resolution, w.service, w.copy, w.controlRepository].join('\n');
const sqlFunction = (sql, name) => {
  const start = sql.indexOf(`CREATE FUNCTION public.${name}(`);
  return start < 0 ? '' : sql.slice(start, sql.indexOf('$$;', start) + 3);
};

// 1. The provider is never Memory authority, and Memory is not ANDEEL Understanding.
function authorityViolations(w) {
  const out = [];
  const code = controlModules(w);
  // RE-PINNED by ISR-01 Stage 5 (CA-S5-11): a reply may ASK for a Memory change, which only opens a question the person must
  // answer. The one thing taken from the reply side is the TYPE of the handles it was sent; exactly that line is excluded.
  const opened = w.service.slice(w.service.indexOf('  async openConfirmation('), w.service.indexOf('\n  }\n', w.service.indexOf('  async openConfirmation(')));
  if (!opened.includes('return this.repository.openConfirmation({') || /finalize|FORGOTTEN|CORRECTED|REMEMBERED|newMemory/u.test(opened)) out.push('a reply\'s Memory request changes Memory by itself');
  if (/model-router|MODEL_ROUTER|\.generate\(|provider/iu.test(code.replace("import type { SuppliedHandle } from '../model-router/personal-reply-context.types';\n", '').replace(/\/\/.*$/gmu, '').replace(/\/\*[\s\S]*?\*\//gu, ''))) out.push('a Memory-control module reaches a model or provider');
  if (/from '\.\.\/(?:understanding|hypothesis|human-model)/u.test(code) || /hypothes|understanding_/iu.test(w.migration.replace(/--.*$/gmu, ''))) out.push('Memory control depends on ANDEEL Understanding / Hypothesis');
  for (const pure of [w.interpreter, w.resolution]) {
    if (/from '(?!\.\/(?:memory(?:-control)?\.types|arabic-text)')/u.test(pure) || /await |fetch\(|Date\.now/u.test(pure)) out.push('interpretation / resolution is not pure and CPU-only');
  }
  if (/\bfrom '|\brequire\(|await |fetch\(|Date\.now/u.test(w.arabicText)) out.push('the shared Arabic comparison helper is not pure and CPU-only');
  if ((w.orchestrator.match(/this\.router\.generate\(/gu) ?? []).length !== 1) out.push('a second provider call appeared on the turn path');
  return out;
}

// 2. One boundary on the real turn route: after Safety, ALLOW only, before every other lane, finalized atomically.
function routeViolations(w) {
  const out = [];
  const o = w.orchestrator;
  const block = o.indexOf("safety.disposition === 'BLOCK'");
  const allow = o.indexOf("if (safety.disposition === 'ALLOW') {\n        const previousUserContent");
  const plan = o.indexOf("this.engine('memory_control',selection.path,()=>this.memoryControl.plan(");
  const finalize = o.indexOf('this.repository.finalizeMemoryControlTurn(');
  const him = o.indexOf("const himForegroundLanePromise = this.engine('him_context'");
  if (!(block > 0 && block < allow && allow < plan && plan < finalize && finalize < him)) out.push('the Memory boundary is not Safety-gated, ALLOW-only and ahead of every other lane');
  if ((o.match(/this\.memoryControl\.plan\(/gu) ?? []).length !== 1) out.push('more than one Memory-control entry on the turn path');
  // RE-ANCHORED by S8B-03 CP1 (2026-10-31, E8): exactly one content-free line may follow a finalized turn - the
  // VOICE_MEMORY_COMMAND_NOT_HEARD count of a LOW spoken command (C-54); nothing else is added and the turn still ends here.
  // RE-ANCHORED by S8B-04 CP2 (2026-11-02, D-S3): the automatic voice reply of a voice-note turn is told the end (FAILED
  // when the finalization did not happen) and speaks the finalized fixed reply whole; both are no-ops for a typed turn,
  // write nothing, and the turn still ends here.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (A1-P4, DEC-11 with migration 0249, 2026-12-15; a declared re-anchor):
  // after a FORGOTTEN finalization (the FORGET and its suppression committed together by 0249) exactly one in-process line
  // follows - the person's API caches are purged at once (personCachePurge.purgePerson), content-free, writing nothing -
  // with its two-line comment; nothing else is added and the turn still ends here.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 (0310, QAN-BL-INTEL-49, 2026-12-26; declared): the same one line also follows a confirmed
  // FORGET that no stored fact stood behind, with its one-line comment; nothing else is added.
  if (!/if \(!finalized\) \{ options\.liveReply\?\.end\(\{ kind: 'FAILED' \}\); return this\.currentResult\(accessToken, userId, claimed\); \}\n\s+(?:if \(memoryControl\.outcome === 'NOT_HEARD_CLEARLY'\) this\.telemetry\.recordOperationalOutcome\('VOICE_MEMORY_COMMAND_NOT_HEARD', 'memory_command', 'not_heard'\);\n\s+)?(?:\/\/ ISR-01 A1-P4 \(§4\.6 step 6\): the FORGET and its suppression committed together \(0249\); this process's caches of the\n\s+\/\/ person are purged at once, before the turn is answered\.\n\s+\/\/ \(0310: also a yes to a question no stored fact stood behind; from here on what may be the matter is held\.\)\n\s+if \(finalized\.outcome === 'FORGOTTEN' \|\| \(memoryControl\.kind === 'FORGET' && finalized\.outcome === 'TARGET_NOT_FOUND'\)\) personCachePurge\.purgePerson\(userId\);\n\s+)?this\.telemetry\.recordTurnOutcome\('completed',selection\.path\);\n\s+this\.speakWhole\(options\.liveReply, finalized\.assistantTurn\);\n\s+return \{ userTurn: finalized\.userTurn, assistantTurn: finalized\.assistantTurn \};\n\s+\}\n\s+\}\n/u.test(o.slice(finalize)))
    out.push('a Memory-control turn does not end with its own atomic finalization');
  // MEM-AR-01C (migration 0152) re-anchor: the runtime finalizes through v2, which keeps v1's turn, command and answer
  // checks verbatim and adds the owner's equivalence lock (v1's EXECUTE is revoked; its body stays, proved by verify-0128).
  if (!w.conversationRepository.includes("this.serviceApi.rpc<Array<{ outcome: MemoryControlOutcome; user_turn: ConversationTurn; assistant_turn: ConversationTurn }>>('server_finalize_memory_control_turn_v2'"))
    out.push('the Memory command is not the server-authority atomic RPC');
  if (/dataApi\.request[^;]*server_finalize_memory_control_turn_v1/u.test(w.conversationRepository)) out.push('the Memory command runs with a caller token');
  return out;
}

// 3. The atomic command: the change, the record and the canonical finalization in ONE transaction; the reply is the
//    one for the outcome actually committed; a turn that is not GENERATING writes nothing.
function atomicViolations(w) {
  const out = [];
  const fn = sqlFunction(w.migration, 'server_finalize_memory_control_turn_v1');
  if (!fn) return ['the atomic command is missing'];
  if (!/t\.role='USER' AND t\.status='GENERATING'\s+FOR UPDATE;\s+IF NOT FOUND THEN RETURN; END IF;/u.test(fn)) out.push('the source turn is not locked GENERATING first, or a stale turn still writes');
  const insert = fn.indexOf('INSERT INTO public.memory_control_commands');
  const finalize = fn.indexOf('FROM public.finalize_conversation_turn_v2(');
  if (!(insert > 0 && insert < finalize)) out.push('the command is not recorded in the same transaction before finalization');
  if (!/IF finalized_user IS NULL THEN RAISE EXCEPTION/u.test(fn)) out.push('an unfinalized turn could keep its Memory change');
  if (!/IF applied='TARGET_CHANGED' THEN reply := p_reply_if_changed; END IF;/u.test(fn)) out.push('the reply is not chosen from the committed outcome');
  if (/'TARGET_CHANGED'\s*,\s*'CLARIFICATION|p_outcome NOT IN \([^)]*TARGET_CHANGED/u.test(fn)) out.push('TARGET_CHANGED can be requested instead of decided');
  for (const primitive of ['server_create_memory_v1', 'server_supersede_memory_v1', 'server_mark_memory_deleted_v1', 'server_disable_memory_v1']) {
    if (!fn.includes(`public.${primitive}(`)) out.push(`the command does not reuse ${primitive}`);
  }
  if (/'USER_STATED'/u.test(fn) === false || /p_source\b|p_status\b/u.test(fn)) out.push('the caller chooses source or status');
  if (/DELETE FROM public\.memories/u.test(w.migration)) out.push('forget is a physical DELETE');
  return out;
}

// 4. The DISABLED primitive: narrow, owner-bound, locked, status-only, convergent, server-only; no generic updater.
function disableViolations(w) {
  const out = [];
  const fn = sqlFunction(w.migration, 'server_disable_memory_v1');
  if (!fn) return ['the DISABLED primitive is missing'];
  if (!fn.includes('CREATE FUNCTION public.server_disable_memory_v1(p_user_id uuid, p_memory_id uuid)')) out.push('the primitive takes more than an owner and a Memory');
  if (!/m\.id=p_memory_id AND m\.user_id=p_user_id FOR UPDATE/u.test(fn)) out.push('the target is not owner-bound and row-locked');
  if (!/IF target\.status='DISABLED' THEN RETURN NEXT target; RETURN; END IF;/u.test(fn)) out.push('a repeat does not converge');
  if (!/SET status='DISABLED', updated_at=CURRENT_TIMESTAMP\s+WHERE/u.test(fn)) out.push('the primitive moves more than status and updated_at');
  if (!/GRANT EXECUTE ON FUNCTION public\.server_disable_memory_v1\(uuid,uuid\) TO service_role;/u.test(w.migration)
    || /server_disable_memory_v1\(uuid,uuid\) TO (?:authenticated|anon|PUBLIC)/u.test(w.migration)) out.push('the primitive is not service-role only');
  if (/GRANT [^;]*(?:INSERT|UPDATE|DELETE)[^;]*ON TABLE public\.(?:memories|memory_control_commands)/u.test(w.migration)) out.push('a role regained direct write');
  if (/SET status\s*=\s*p_/u.test(w.migration)) out.push('a generic status updater appeared');
  return out;
}

// 5. No guessed mutation: only a unique full match is RESOLVED; a pointer ("that information") always asks.
function guessViolations(w) {
  const out = [];
  if (!w.resolution.includes("if (full.length === 1) return { state: 'RESOLVED', memory: full[0].memory };")) out.push('RESOLVED is not the unique full match');
  // MEM-AR-01B (PD-2): the natural reversal is the one other path to RESOLVED, and it too is a unique match only. A
  // predicate alone never names the fact it reverses, and a reversal that names nothing is ordinary conversation.
  if (!w.resolution.includes("if (targets.length === 1) return { state: 'RESOLVED', memory: targets[0] };")) out.push('a reversal target is not the unique match');
  if ((w.resolution.match(/state: 'RESOLVED'/gu) ?? []).length !== 3) out.push('another path to RESOLVED exists');
  if (!w.resolution.includes("if (!slots.some((forms) => [...forms].some((word) => !PREDICATE_WORDS.has(word)))) return { state: 'NONE' };")) out.push('a predicate alone can name the fact a reversal reverses');
  if (!w.service.includes("if (resolution.state !== 'AMBIGUOUS') return null;")) out.push('a reversal that names nothing is acted on');
  const deictic = w.service.slice(w.service.indexOf('private deictic('), w.service.indexOf('private correction('));
  if (!deictic || /lifecycleChange|targetMemoryId/u.test(deictic)) out.push('a pointer to earlier words can change Memory without asking');
  if (/targetMemoryId: (?!target\.id)/u.test(w.service)) out.push('a target id comes from somewhere other than a canonical row');
  if (!/if \(resolution\.state !== 'RESOLVED'\) return null;/u.test(w.service)) out.push('an answer in words is acted on without a unique match');
  if (!w.service.includes('if (soft) return clarification(intent.kind, language, [resolution.memory]);')) out.push('unanchored words change Memory without asking');
  if (!w.service.includes('if (shared.size === 0 && !intent.copula) return null;')) out.push('a correction need not restate the predicate');
  if (!/predicateOnly \? \[\] :/u.test(w.resolution)) out.push('a predicate alone can resolve a Memory');
  return out;
}

// 6. Replies are Conversation, not diagnostics; nothing Memory-shaped is logged; background never re-applies a command.
function replyViolations(w) {
  const out = [];
  if (/\.id\b|status|confidence|importance|\bACTIVE\b|\bDISABLED\b|\bDELETED\b/u.test(w.copy.replace(/\/\/.*$/gmu, '').replace(/import[^;]+;/gu, '').replace(/Extract<[^>]+>|case '[A-Z_]+'/gu, ''))) out.push('a reply can carry an id, a status or a score');
  if (/console\.|Logger|logger\./u.test(controlModules(w))) out.push('Memory control logs');
  if (!/if\(decision\.decision==='SKIP'\)return decision;if\(interpretMemoryControl\(currentUserContent\)\)return\{decision:'SKIP',reason:'MEMORY_CONTROL_COMMAND'\};/u.test(w.enrichment)) out.push('background inference can re-apply an explicit Memory command');
  if (!w.evaluator.includes('/(?<![\\p{L}\\p{N}_])(?:password|passwd|passcode|pin(?: code| number)?|cvv|cvc|(?:[وبلف]|ال)?')) out.push('the Arabic secret screen is ASCII-bounded again, or refuses clitics');
  if (!/this\.assert\(context\);if\(safetyDisposition!=='ALLOW'\)return\{eligibility:\{status:'NOT_ELIGIBLE',reason:'SAFETY_INELIGIBLE'\}\};if\(interpretMemoryControl\(text\)\)return\{eligibility:\{status:'NOT_ELIGIBLE',reason:'NO_TRIGGER'\}\};/u.test(w.enrichment)) out.push('an explicit Memory command can seed Hypothesis generation');
  return out;
}

// 7. Conversation-first: no Memory editor, page or Settings destination in the product.
function surfaceViolations(w) {
  const out = [];
  if (/memory/iu.test(w.mobileNames.split('\n').map((path) => path.split('/').pop()).join('\n'))) out.push('a Memory screen / file appeared in the mobile product');
  if (/memory_control|memory-control|MemoryEditor|MemoryScreen|ذاكرة قنديل/iu.test(w.mobileSource)) out.push('the mobile product reaches Memory control outside the Conversation');
  return out;
}

// 8. Registration.
function registrationViolations(w) {
  const out = [];
  const scripts = JSON.parse(w.packageJson).scripts ?? {};
  if (scripts['test:w3-mega-m-conversational-memory-control-contract'] !== 'node --test tests/w3-mega-m-conversational-memory-control-contract.test.mjs') out.push('the contract script is not registered');
  if (scripts['verify:conversational-memory-control:integration'] !== 'node --env-file-if-exists=.env database/verify-migration-0128.mjs') out.push('the verifier script is not registered');
  const contract = w.ci.indexOf('npm run test:w3-mega-m-conversational-memory-control-contract');
  if (contract < 0 || contract > w.ci.indexOf('Apply all migrations to fresh PostgreSQL')) out.push('API CI does not run the static contract before the database bootstrap');
  if (!w.ci.includes('run: npm run verify:conversational-memory-control:integration')) out.push('API CI does not run the real-PostgreSQL verifier');
  return out;
}

const DETECTORS = { authorityViolations, routeViolations, atomicViolations, disableViolations, guessViolations, replyViolations, surfaceViolations, registrationViolations };

test('W3-MEGA-M: every detector is clean on the shipped source', () => {
  for (const [name, detector] of Object.entries(DETECTORS)) assert.deepEqual(detector(shipped), [], name);
});

const src = shipped;
const PLANTED = [
  ['a provider decides the target', 'authorityViolations', () => ({ ...src, service: `${src.service}\nimport { MODEL_ROUTER } from '../model-router/model-router.types';` })],
  ['a reply commits a Memory change without the person', 'authorityViolations', () => ({ ...src, service: src.service.replace('    return this.repository.openConfirmation({', "    if (rows.length === 1) return this.repository.finalize({ outcome: 'FORGOTTEN' });\n    return this.repository.openConfirmation({") })],
  ['Memory control reads Understanding', 'authorityViolations', () => ({ ...src, service: `${src.service}\nimport { UnderstandingService } from '../understanding/understanding.service';` })],
  ['resolution awaits I/O', 'authorityViolations', () => ({ ...src, resolution: `${src.resolution}\nconst x = await fetch('x');` })],
  ['the shared Arabic helper imports I/O', 'authorityViolations', () => ({ ...src, arabicText: `import { readFileSync } from 'node:fs';\n${src.arabicText}` })],
  ['resolution imports a non-pure module', 'authorityViolations', () => ({ ...src, resolution: `import { x } from './memory-control.repository';\n${src.resolution}` })],
  ['a second provider call', 'authorityViolations', () => ({ ...src, orchestrator: `${src.orchestrator}\nthis.router.generate({});` })],
  ['GUIDED turns reach the boundary', 'routeViolations', () => ({ ...src, orchestrator: src.orchestrator.replace("if (safety.disposition === 'ALLOW') {\n        const previousUserContent", "if (safety.disposition !== 'BLOCK') {\n        const previousUserContent") })],
  ['Human Intelligence launched before the Memory boundary', 'routeViolations', () => ({ ...src, orchestrator: src.orchestrator.replace("if (safety.disposition === 'ALLOW') {\n        const previousUserContent", "const himForegroundLanePromise = this.engine('him_context', selection.path, work);\n      if (safety.disposition === 'ALLOW') {\n        const previousUserContent") })],
  ['the command runs with the caller token', 'routeViolations', () => ({ ...src, conversationRepository: src.conversationRepository.replace("this.serviceApi.rpc<Array<{ outcome: MemoryControlOutcome; user_turn: ConversationTurn; assistant_turn: ConversationTurn }>>('server_finalize_memory_control_turn_v2'", "this.dataApi.request(token, 'rpc/server_finalize_memory_control_turn_v2'") })],
  ['a stale turn still writes', 'atomicViolations', () => ({ ...src, migration: src.migration.replace("t.role='USER' AND t.status='GENERATING'\n    FOR UPDATE;\n  IF NOT FOUND THEN RETURN; END IF;", "t.role='USER'\n    FOR UPDATE;") })],
  ['the reply is the requested one whatever happened', 'atomicViolations', () => ({ ...src, migration: src.migration.replace("IF applied='TARGET_CHANGED' THEN reply := p_reply_if_changed; END IF;", '') })],
  ['finalization in a separate step', 'atomicViolations', () => ({ ...src, migration: src.migration.replace('FROM public.finalize_conversation_turn_v2(', 'FROM public.not_finalizing(') })],
  ['forget as physical DELETE', 'atomicViolations', () => ({ ...src, migration: `${src.migration}\nDELETE FROM public.memories WHERE id = p_target_memory_id;` })],
  ['a caller-chosen status', 'atomicViolations', () => ({ ...src, migration: src.migration.replace("p_type text, p_content text,", "p_type text, p_content text, p_status text,") })],
  ['disable rewrites content', 'disableViolations', () => ({ ...src, migration: src.migration.replace("SET status='DISABLED', updated_at=CURRENT_TIMESTAMP\n    WHERE", "SET status='DISABLED', updated_at=CURRENT_TIMESTAMP, content='x'\n    WHERE") })],
  ['disable granted to clients', 'disableViolations', () => ({ ...src, migration: `${src.migration}\nGRANT EXECUTE ON FUNCTION public.server_disable_memory_v1(uuid,uuid) TO authenticated;` })],
  ['a generic status updater', 'disableViolations', () => ({ ...src, migration: `${src.migration}\nUPDATE public.memories SET status = p_status;` })],
  ['disable without the row lock', 'disableViolations', () => ({ ...src, migration: src.migration.replace('m.id=p_memory_id AND m.user_id=p_user_id FOR UPDATE', 'm.id=p_memory_id') })],
  ['best-of-several is acted on', 'guessViolations', () => ({ ...src, resolution: src.resolution.replace("if (full.length > 1) return { state: 'AMBIGUOUS'", "if (full.length > 1) return { state: 'RESOLVED', memory: full[0].memory }; if (false) return { state: 'AMBIGUOUS'") })],
  ['best-of-several reversal is acted on', 'guessViolations', () => ({ ...src, resolution: src.resolution.replace("if (targets.length > 1) return { state: 'AMBIGUOUS'", "if (targets.length > 1) return { state: 'RESOLVED', memory: targets[0] }; if (false) return { state: 'AMBIGUOUS'") })],
  ['a predicate alone names a reversal target', 'guessViolations', () => ({ ...src, resolution: src.resolution.replace("if (!slots.some((forms) => [...forms].some((word) => !PREDICATE_WORDS.has(word)))) return { state: 'NONE' };", '') })],
  ['a reversal that names nothing still asks', 'guessViolations', () => ({ ...src, service: src.service.replace("if (resolution.state !== 'AMBIGUOUS') return null;", "if (resolution.state === 'NONE') return clarification('CORRECT', language, current);") })],
  ['a pointer changes Memory directly', 'guessViolations', () => ({ ...src, service: src.service.replace("if (pointed.state === 'RESOLVED') return clarification(kind, language, [pointed.memory]);", "if (pointed.state === 'RESOLVED') return lifecycleChange(kind, language, pointed.memory);") })],
  ['unanchored words delete directly', 'guessViolations', () => ({ ...src, service: src.service.replace('if (soft) return clarification(intent.kind, language, [resolution.memory]);', '') })],
  ['any negated-then-affirmed sentence corrects', 'guessViolations', () => ({ ...src, service: src.service.replace('if (shared.size === 0 && !intent.copula) return null;', '') })],
  ['a predicate alone resolves', 'guessViolations', () => ({ ...src, resolution: src.resolution.replace('predicateOnly ? [] :', '') })],
  ['a words answer acted on loosely', 'guessViolations', () => ({ ...src, service: src.service.replace("if (resolution.state !== 'RESOLVED') return null;", "if (resolution.state === 'NONE') return null;") })],
  ['a reply shows an id', 'replyViolations', () => ({ ...src, copy: `${src.copy}\nexport const leak = (m: { id: string }) => m.id;` })],
  ['Memory control logs content', 'replyViolations', () => ({ ...src, service: `${src.service}\nconsole.log(turn.content);` })],
  ['background re-applies the command', 'replyViolations', () => ({ ...src, enrichment: src.enrichment.replace("if(interpretMemoryControl(currentUserContent))return{decision:'SKIP',reason:'MEMORY_CONTROL_COMMAND'};", '') })],
  ['the Arabic secret screen regresses', 'replyViolations', () => ({ ...src, evaluator: src.evaluator.replace('(?<![\\p{L}\\p{N}_])(?:password|passwd|passcode|pin(?: code| number)?|cvv|cvc|(?:[وبلف]|ال)?', '\\b(?:password|passwd|passcode|') })],
  ['a Memory command seeds generation', 'replyViolations', () => ({ ...src, enrichment: src.enrichment.replace("if(interpretMemoryControl(text))return{eligibility:{status:'NOT_ELIGIBLE',reason:'NO_TRIGGER'}};", '') })],
  ['a Memory editor screen', 'surfaceViolations', () => ({ ...src, mobileNames: `${src.mobileNames}\napps/mobile/src/memory/MemoryEditorScreen.tsx` })],
  ['a Settings destination for Memory', 'surfaceViolations', () => ({ ...src, mobileSource: `${src.mobileSource}\nconst rows = [{ key: 'memory_control', label: 'ذاكرة قنديل' }];` })],
  ['the verifier is not run', 'registrationViolations', () => ({ ...src, ci: src.ci.replace('run: npm run verify:conversational-memory-control:integration', 'run: echo skipped') })],
];

for (const [label, detector, plant] of PLANTED) {
  test(`W3-MEGA-M planted defect is caught: ${label}`, () => {
    assert.notDeepEqual(DETECTORS[detector](plant()), [], `${detector} missed: ${label}`);
  });
}
