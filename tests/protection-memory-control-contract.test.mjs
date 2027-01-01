// Protection & Memory Control Completion (0317): the static half of "a request rests on a permission that still stands". Each rule is shown to fail on a planted defect.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'apps/api/src');
const read = (path) => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.ts$/u.test(e.name) && !/\.spec\.ts$/u.test(e.name) ? [join(dir, e.name)] : []));
const sources = () => new Map(files(SRC).map((f) => [relative(SRC, f).replaceAll('\\', '/'), readFileSync(f, 'utf8').replaceAll('\r\n', '\n')]));

/**
 * THE CENSUS of every place that opens a paid scope, and what its permission is asked under. TURN: the stamp of the message it answers or reads.
 * EPOCH: the number read before its material. Otherwise the reason why nothing stored of a person is in the request.
 * A new one fails here until somebody has asked the question.
 */
const SCOPES = {
  'conversation/conversation.service.ts': 'TURN: the orchestrator names the claimed turn for every request inside',
  'conversation/conversation-orchestrator.service.ts': 'TURN',
  'conversation/live-call-reply.service.ts': 'TURN',
  'live-analysis/call-analysis.worker.ts': 'TURN',
  'post-response-intelligence/post-response-intelligence-consumer.service.ts': 'TURN',
  'reflection/reflection.worker.ts': 'EPOCH',
  'initiative/initiative.worker.ts': 'EPOCH',
  'interpretation/consolidation/reconciliation.worker.ts': 'EPOCH',
  'hypothesis/unified-retrieval.service.ts': 'EPOCH',
  'hypothesis/reading-embedding-index.worker.ts': 'EPOCH',
  'unified/forgotten-words.ts': 'EPOCH',
  'live-attention/live-attention.provider.ts': 'the words being spoken in the call now; nothing stored',
  'public-world/public-semantic.service.ts': 'the text the person is publishing; nothing stored',
  'public-world/public-andeel-reply.service.ts': 'a public discussion; nothing of a Personal World',
  'connected-worlds/material-commit/shared-semantic-place.service.ts': 'Shared World: its own disclosure law',
  'connected-worlds/member-knowledge/shared-member-knowledge-lane.ts': 'Shared World: its own disclosure law',
  'shared-world/shared-conversation-reply.generator.ts': 'Shared World: its own disclosure law',
  'shared-world/shared-attribution-reply.experimental.ts': 'an experiment no module composes',
  'shared-world/shared-conversation-evidence-linked.prototype.ts': 'a prototype no module composes',
};

function scopeViolations(world) {
  const out = [];
  const found = [...world].filter(([, code]) => code.includes('runWithAiUsageAttribution(')).map(([name]) => name);
  for (const name of found) if (!(name in SCOPES)) out.push(`${name} opens a paid scope nobody has classified`);
  for (const [name, under] of Object.entries(SCOPES)) {
    const code = world.get(name);
    if (!code || !code.includes('runWithAiUsageAttribution(')) { out.push(`${name} opens no scope any more`); continue; }
    if (under === 'TURN' && !/sourceTurnId/u.test(code)) out.push(`${name} names no message`);
    if (under === 'EPOCH' && !/runWithAiUsageAttribution\(\{[^\n]*knowledgeEpoch/u.test(code)) out.push(`${name} says nothing of what it was read under`);
  }
  return out;
}

function sendingViolations(world) {
  const out = [];
  const accounting = world.get('ai-usage/ai-provider-call-accounting.ts');
  const track = accounting.slice(accounting.indexOf('  async track<T>('), accounting.indexOf('  private async settle('));
  const [asked, refused, sent, back] = ['standing = await this.ledger.begin(begin);', 'throw new AiKnowledgeChangedError();', 'value = await invoke();', 'let standing = await settle('].map((s) => track.indexOf(s));
  if (!(asked > 0 && asked < refused && refused < sent && sent < back)) out.push('the permission is not asked before the request leaves and again when it returns');
  if ((track.slice(asked, sent).match(/\bawait\b/gu) ?? []).length !== 3) out.push('something else is waited for between the permission and the request');
  if (!track.includes('if (standing && !standing.stands) {')) out.push('an answer is used although the permission changed');
  if (!track.includes('personCachePurge.changesOf(attribution.userId) === heard')) out.push('a change this process heard of is not asked about');
  const ledger = world.get('ai-usage/ai-provider-call-ledger.repository.ts');
  if (ledger.includes("'begin_ai_provider_call_v1'") || !ledger.includes("'begin_ai_provider_call_v4'") || !ledger.includes("'settle_ai_provider_call_v4'")) out.push('Personal attempts go around the sending check');
  const orchestrator = world.get('conversation/conversation-orchestrator.service.ts');
  // (typed, a voice note, the words beside an answer to an open question: 0320, and beside one that was not carried out: R3 WP4-A)
  if ((orchestrator.match(/generated: true/gu) ?? []).length !== 4) out.push('a reply a model wrote is saved without the check');
  // RE-ANCHORED by R3 WP3 (contract v2 D5; 2026-12-31; a declared re-anchor): a reply the person stopped is never prepared again either.
  if (!orchestrator.includes('if (stop.signal.aborted || heard.any || !renewKnowledge()) throw error;')) out.push('a reply whose words were heard may be prepared again');
  if (!/if \(first\.kind !== 'FAILED' \|\| heard \|\| request\.signal\.aborted \|\| !renewKnowledge\(\)\) return first;/u.test(world.get('conversation/live-call-reply.service.ts'))) out.push('a call reply whose words were heard may be prepared again');
  return out;
}

const plant = (name, from, to) => { const world = sources(); const code = world.get(name); assert.ok(code.includes(from), `the planted defect applies: ${name}`); world.set(name, code.replace(from, () => to)); return world; };

test('every paid scope says what its permission is asked under', () => {
  assert.deepEqual(scopeViolations(sources()), []);
});
test('the permission is the last thing asked before a request leaves, and asked again when it returns', () => {
  assert.deepEqual(sendingViolations(sources()), []);
});
test('planted defects are found', () => {
  const extra = sources(); extra.set('new/some.worker.ts', 'runWithAiUsageAttribution({ userId }, () => ask());');
  assert.equal(scopeViolations(extra).length, 1);
  assert.equal(scopeViolations(plant('reflection/reflection.worker.ts', ', knowledgeEpoch: Number(held.epoch)', '')).length, 1);
  assert.equal(scopeViolations(plant('unified/forgotten-words.ts', 'runWithAiUsageAttribution({', 'ask({')).length, 1);
  for (const [name, from, to] of [
    ['ai-usage/ai-provider-call-accounting.ts', 'if (standing && !standing.stands) {', 'if (false) {'],
    ['ai-usage/ai-provider-call-accounting.ts', '    let value: T;\n', '    await Promise.resolve();\n    let value: T;\n'],
    ['ai-usage/ai-provider-call-ledger.repository.ts', "'begin_ai_provider_call_v4'", "'begin_ai_provider_call_v1'"],
    ['conversation/conversation-orchestrator.service.ts', ' generated: true,', ''],
    ['conversation/conversation-orchestrator.service.ts', 'heard.any || ', ''],
  ]) assert.ok(sendingViolations(plant(name, from, to)).length > 0, `${name}: ${from}`);
});
test('0317 is default-deny and edits only the text it names', () => {
  const sql = read('database/migrations/0317_protection_memory_control_supply_and_sending_v1.sql');
  for (const f of [...sql.matchAll(/CREATE FUNCTION ((?:public|cognition_private)\.\w+)\(/gu)].map((m) => m[1])) assert.match(sql.slice(sql.lastIndexOf('DO $$')), new RegExp(`'${f.replace('.', '\\.')}\\(`, 'u'), `${f} is named where rights are taken away`);
  assert.doesNotMatch(sql, /GRANT [^;']*(?:anon|authenticated)/u);
});
test('0321: the correction is one function, is default-deny, and the screen has no other act', () => {
  const sql = read('database/migrations/0321_protection_memory_control_direct_correction_v1.sql');
  for (const f of [...sql.matchAll(/CREATE FUNCTION ((?:public|cognition_private)\.\w+)\(/gu)].map((m) => m[1])) assert.ok(sql.slice(sql.lastIndexOf('DO $$')).includes(`'${f}'`), `${f} is named where rights are taken away`);
  assert.doesNotMatch(sql, /GRANT [^;']*(?:anon|authenticated)/u);
  const controller = read('apps/api/src/understanding/understanding-facts.controller.ts');
  assert.match(controller, /@Controller\('understanding\/facts'\)\n@UseGuards\(SupabaseAuthGuard\)/u);
  assert.deepEqual([...controller.matchAll(/@(Get|Post|Put|Patch|Delete)\(([^)]*)\)/gu)].map((m) => `${m[1]} ${m[2]}`), ['Get ', "Post ':ref/correction'"]);
  assert.equal((controller.match(/request\.authenticatedUser\.userId/gu) ?? []).length, 2);
  const service = read('apps/api/src/understanding/understanding-facts.service.ts');
  assert.deepEqual([...service.matchAll(/'(server_\w+)'/gu)].map((m) => m[1]).sort(), ['server_correct_memory_v1', 'server_owner_facts_v2']); // R3 WP4-B (0331): the same rule, a page at a time
  assert.doesNotMatch(service, /interpretMemoryControl|explicitStatementCandidate|screenMemoryCapture/u, 'the words are written as they were typed');
});
test('0323: every request to a model or to the voice is held to the time it was let go for, on each transport', () => {
  const holds = (name, text) => assert.ok(read(name).includes(text), `${name}: ${text}`);
  for (const f of ['openai/openai-client', 'deepseek/deepseek-client']) holds(`apps/api/src/model-router/providers/${f}.ts`, 'fetch: fetchImpl ?? providerFetch');
  holds('apps/api/src/voice/vertex-speech/vertex-speech.adapter.ts', 'fetchImpl: typeof fetch = providerFetch');
  holds('apps/api/src/http-transport/live-call-keep-alive-fetch.ts', 'void leaveInTime(departure, ');
  holds('apps/api/src/ai-usage/ai-provider-call-accounting.ts', 'departure ? runWithDeparture(departure, request) : request()');
  for (const f of ['call-turn/call-reply', 'live-reply/live-reply.service']) for (const text of ['runWithDeparture(departure, ', 'restsOn: { epoch: ']) holds(`apps/api/src/voice/${f}.ts`, text);
  const sql = read('database/migrations/0323_protection_memory_control_leaving_boundary_v1.sql');
  const [database, api] = [/interval '(\d+) milliseconds'/u.exec(sql)[1], /KNOWLEDGE_CHECK_FRESH_MS = ([\d_]+);/u.exec(read('apps/api/src/ai-usage/provider-departure.ts'))[1].replace('_', '')];
  assert.ok(Number(database) > Number(api), 'the change waits for longer than a request may take to leave');
  for (const f of [...sql.matchAll(/CREATE FUNCTION ((?:public|cognition_private)\.\w+)\(/gu)].map((m) => m[1])) assert.ok(sql.slice(sql.lastIndexOf('DO $$')).includes(`'${f}(`), `${f} is named where rights are taken away`);
  assert.doesNotMatch(sql, /GRANT [^;']*(?:anon|authenticated)/u);
});
