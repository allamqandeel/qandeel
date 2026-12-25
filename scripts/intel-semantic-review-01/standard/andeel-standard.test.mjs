import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const standard = createRequire(import.meta.url)('./andeel-standard.cjs');
const { SWITCHES, RESPONSIBILITIES, VERSIONS, CONSENT, activationChecks } = standard;
const good = { enabled: 1, mine: true, unified: true, active: [...RESPONSIBILITIES], text: CONSENT, providers: ['OPENAI'], usable: true, silence: 300000 };
const check = (row = {}, rest = {}) => activationChecks({ owner: async () => [{ ...good, ...row }], user: 'u', environment: { NODE_ENV: 'development', ...SWITCHES }, versions: { ...VERSIONS }, hosted: true, quietMs: 300000, ...rest });
const failed = async (...a) => (await check(...a)).filter((x) => !x.ok).map((x) => x.check);

test('the whole configuration holds, and nothing else does', async () => {
  assert.deepEqual(await failed(), []);
  assert.deepEqual(await failed({ unified: false }), ['unified path enabled for this person']);
  assert.deepEqual(await failed({ enabled: 2 }), ['people on the unified path']);
  assert.deepEqual(await failed({ active: RESPONSIBILITIES.slice(1) }), ['responsibilities ACTIVE']);
  assert.deepEqual(await failed({ text: 'COGNITIVE_ANALYSIS_V9272' }), ['consent text in force']);
  assert.deepEqual(await failed({ usable: false }), ["knowledge usable under the person's consent"]);
  assert.deepEqual(await failed({}, { quietMs: 60000 }), ['silence before Reflect (ms)']);
  assert.deepEqual(await failed({}, { versions: { ...VERSIONS, reflect: 'other' } }), ['reflect instructions']);
  assert.deepEqual(await failed({}, { environment: { NODE_ENV: 'production', ...SWITCHES } }), ['NODE_ENV is neither test nor production']);
  for (const name of Object.keys(SWITCHES)) assert.deepEqual(await failed({}, { environment: { NODE_ENV: 'development', ...SWITCHES, [name]: undefined } }), [name]);
});
test('the versions stated here are the product\'s own', () => {
  const source = (path) => readFileSync(new URL(`../../../apps/api/src/${path}`, import.meta.url), 'utf8');
  assert.ok(source('conversation/personal-reply-instructions.ts').includes(`PERSONAL_INSTRUCTION_SET = '${VERSIONS.reply}'`));
  assert.ok(source('interpretation/reading.ts').includes(`READING_PROMPT_VERSION = '${VERSIONS.read}'`));
  assert.ok(source('reflection/reflection.request.ts').includes(`REFLECTION_PROMPT_VERSION = '${VERSIONS.reflect}'`));
});
test('the development environment template carries the same switches', () => {
  const env = readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8');
  for (const [name, value] of Object.entries(SWITCHES)) assert.match(env, new RegExp(`^${name}=${value}$`, 'mu'));
});
