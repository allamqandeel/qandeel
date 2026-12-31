import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { humanModelInReply } from './human-model-reply-absence.mjs';

const read = (path) => readFileSync(path, 'utf8');
const orchestrator = read('apps/api/src/conversation/conversation-orchestrator.service.ts');
const personalReply = read('apps/api/src/conversation/personal-reply-request.service.ts');
const router = read('apps/api/src/model-router/model-router.types.ts');
const providerSemanticsTypes = read('apps/api/src/model-router/human-intelligence-provider-semantics.types.ts');
const policy = read('apps/api/src/human-model/him-fast-deep-consumption.service.ts');
const modelTypes = read('apps/api/src/human-model/him-fast-deep-consumption.types.ts');
const selector = read('apps/api/src/human-model/him-turn-context-selection.service.ts');

// RE-ANCHORED by R3 WP4-A (A8, the Product Owner's decision of 2026-12-31): the Human Model takes no part in a reply.
test('preserves Safety short-circuit before routing, with no HIM pipeline on the way', () => {
  const blockAt = orchestrator.indexOf('safety.disposition === \'BLOCK\'');
  assert.ok(blockAt > 0 && blockAt < orchestrator.indexOf('router.generate'));
  assert.deepEqual(humanModelInReply({ orchestrator, personalReply }), []);
});

test('keeps dedicated model-facing HIM and Memory containers with no provider divergence', () => {
  // QHIA-013: the session reasoning data still reaches the provider in its own
  // dedicated container, now through the ONE Human Intelligence provider
  // envelope rather than eight independent request fields.
  assert.match(router, /humanIntelligence\?: HumanIntelligenceProviderSemantics/);
  assert.match(providerSemanticsTypes, /sessionReasoningContext\?: HimProviderSessionReasoningContext/);
  assert.match(router, /<user_memory_context>/); assert.match(router, /<him_reasoning_context>/);
  for (const path of ['apps/api/src/model-router/providers/deepseek/deepseek-model-router.ts']) assert.doesNotMatch(read(path), /himContext|humanIntelligence|him_reasoning_context/);
});

test('keeps projection free of trends/provenance and selector free of content inference', () => {
  assert.doesNotMatch(policy, /HimTrend|TrendService|TrendRepository/);
  for (const field of ['measurementEventId','measurementObservationId','calculationResultId','canonicalBindingId','scaleReference','scaleVersion','instrumentId','instrumentVersion','modelId','modelVersion']) assert.doesNotMatch(modelTypes, new RegExp(field));
  assert.doesNotMatch(selector, /\.content|SITUATION|DECISION|GOAL/);
  assert.match(selector, /contextKind: 'CONVERSATION_SESSION'/);
});
