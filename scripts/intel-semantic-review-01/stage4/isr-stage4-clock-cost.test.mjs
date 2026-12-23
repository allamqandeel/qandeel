// ISR-01 ARC 2 / Stage 4 - the controlled scenario clock and the cost report (free; no database, no provider).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { costOf, lineOf } from './isr-stage4-cost.mjs';

const clock = createRequire(import.meta.url)('./isr-stage4-clock.cjs');
const USER = '11111111-2222-4333-8444-555555555555';

test('the clock moves one person by whole days only, on a disposable database, in one statement', () => {
  const sql = clock.ageStatement(USER, 7);
  assert.match(sql, /^DO \$age\$/u);
  assert.match(sql, /current_database\(\) !~ '\^isr_'/u);
  assert.match(sql, /session_replication_role', 'replica', true/u);
  assert.ok(sql.includes("interval ''7 days''") && sql.includes(`'${USER}'`));
  assert.equal(sql.split(';').filter((s) => /\bUPDATE\b/u.test(s)).length, 2, 'rows by their owner, and pipeline rows through their execution');
  for (const bad of [0, -1, 1.5, 401, '7', null]) assert.throws(() => clock.ageStatement(USER, bad), /whole number/u);
  for (const bad of ['', 'x', `${USER}'; DROP TABLE x; --`, null]) assert.throws(() => clock.ageStatement(bad, 1), /unreadable person/u);
});

test('the cost report keeps formation apart from the capture it replaces, and cached tokens apart from uncached', () => {
  const call = (role, usage, extra = {}) => ({ role, usage, usd: 0.001, httpStatus: 200, ...extra });
  assert.deepEqual(['LUNA_REPLY', 'CU_SEGMENTATION', 'QUERY_EMBEDDING', 'SOMETHING_NEW'].map((role) => lineOf({ role })), ['REPLY', 'ARC1', 'EMBEDDINGS_QUERY', 'OTHER:SOMETHING_NEW']);
  assert.deepEqual([undefined, 'TURN', 'EPISODE'].map((formation) => lineOf({ role: 'PERSONAL_UNDERSTANDING_CAPTURE', formation })), ['CAPTURE_LEGACY', 'FORMATION_TURN', 'FORMATION_EPISODE']);
  const report = costOf([
    call('LUNA_REPLY', { input: 1000, cached: 600, cacheWrite: 0, output: 50 }),
    call('LUNA_REPLY', { input: 1000, cached: 0, cacheWrite: 0, output: 50 }),
    call('PERSONAL_UNDERSTANDING_CAPTURE', { input: 400, cached: 0, output: 80 }, { formation: 'TURN' }),
    call('PERSONAL_UNDERSTANDING_CAPTURE', { input: 300, cached: 0, output: 60 }, { formation: 'EPISODE' }),
    call('QUERY_EMBEDDING', { promptTokens: 19, totalTokens: 19 }),
    call('QUERY_EMBEDDING', { promptTokens: 21, totalTokens: 21 }),
  ], 2);
  assert.deepEqual([report.lines.REPLY.input, report.lines.REPLY.cached, report.lines.REPLY.uncached, report.lines.REPLY.cachedShare], [2000, 600, 1400, 0.3]);
  assert.deepEqual([report.formationUsd, report.captureLegacyUsd, report.queryEmbeddingsPerTurn, report.usd], [0.002, 0, 1, 0.006]);
  assert.equal(report.lines.EMBEDDINGS_QUERY.input, 40);
});
