import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// AI-COST-01 - Provider-Neutral AI Usage & Cost Ledger + Credit Accounting Foundation. Static contract.
//
// It pins what a refactor could silently erode, and it is adversarial: every detector passes on the shipped tree and
// fails on each planted defect of the task's §21 list (28 of them). It also holds the provider-call census (§20): every
// production provider transport in apps/api/src is listed here, and each listed one is composed through the ONE
// accounting boundary. Real database behaviour is proven by database/verify-migration-0135.mjs on real PostgreSQL.
//
// S8A-03 (D1): every production AI call is DeepSeek Flash. The census is now the DeepSeek reply router, the seven
// structured adapters and the one shared DeepSeek client module; the OpenAI, Anthropic and Gemini transports and their
// wrappers were removed. The ledger stays provider-neutral (0135 / 0170 vocabulary). The S8A-03 detectors below also hold
// that no other provider is reachable, that every DeepSeek adapter passes the SYNTHETIC_ONLY qualification gate, and that
// the structured adapters share one JSON Output request and one fail-closed completion envelope.
// S8A-03 CP2 (2026-10-23): an eighth structured adapter, the background Personal Understanding capture, joins the census
// under the same rules (family PERSONAL_UNDERSTANDING_CAPTURE, accounted, SYNTHETIC_ONLY, shared JSON envelope).
//
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04): GPT-6 Luna
// (OpenAI, the Responses API) is the PRIMARY brain for development and evaluation; DeepSeek is retained, selectable and
// never the default. The census is now the two reply routers, the two client modules, the ONE provider-neutral structured
// brain seam (its factory and the DeepSeek structured transport) and the fourteen provider-neutral adapters. The ledger
// stays provider-neutral (0135 / 0170 vocabulary). The detectors below hold: exactly two selectable providers and no third;
// no default and no fallback (a success of the other provider never counts as the selected one's, and no hidden path reads
// the other provider's key); every role reaches its brain through the ONE role loader (selection + SYNTHETIC_ONLY gate +
// credential + reasoning effort) and the ONE accounted structured-brain factory; the DeepSeek JSON Output envelope is
// unchanged; the OpenAI structured request is strict JSON Schema, stateless (store: false), bounded and retry-free, and
// never a model other than gpt-6-luna; and the neutral seam never classifies a refused credential (401 / 403) or an
// exhausted balance (429 insufficient_quota) as a transient "try later".

const rootUrl = new URL('../', import.meta.url);
const rootPath = decodeURIComponent(rootUrl.pathname).replace(/^\/([A-Za-z]:)/u, '$1');
const read = (path) => readFileSync(new URL(path, rootUrl), 'utf8').replace(/\r\n/gu, '\n');
const gitBlobId = (text) => createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex');
/** Code without comments, so a rule about code is never tripped by prose that explains the rule. */
const ts = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/gu, '$1');
const sql = (text) => text.replace(/--[^\n]*/gu, '');
const fnBody = (text, name) => {
  const start = text.search(new RegExp(`CREATE (?:OR REPLACE )?FUNCTION ${name.replace(/\./gu, '\\.')}\\(`, 'u'));
  return start < 0 ? '' : text.slice(start, text.indexOf('$$;', start));
};
const tableBody = (text, name) => {
  const start = text.indexOf(`CREATE TABLE ${name} (`);
  return start < 0 ? '' : text.slice(start, text.indexOf('\n);', start));
};
const between = (text, from, to) => {
  const start = text.indexOf(from);
  if (start < 0) return '';
  const end = text.indexOf(to, start + from.length);
  return end < 0 ? text.slice(start) : text.slice(start, end);
};

const MIGRATION = 'database/migrations/0135_ai_usage_cost_credit_ledger_v1.sql';
const FILES = {
  migration: MIGRATION,
  migration0131: 'database/migrations/0131_turn_admission_concurrency_cost_bound_v1.sql',
  types: 'apps/api/src/ai-usage/ai-usage.types.ts',
  decimal: 'apps/api/src/ai-usage/exact-decimal.ts',
  normalization: 'apps/api/src/ai-usage/ai-usage-normalization.ts',
  attribution: 'apps/api/src/ai-usage/ai-usage-attribution.ts',
  accounting: 'apps/api/src/ai-usage/ai-provider-call-accounting.ts',
  clients: 'apps/api/src/ai-usage/accounted-provider-clients.ts',
  ledger: 'apps/api/src/ai-usage/ai-provider-call-ledger.repository.ts',
  production: 'apps/api/src/ai-usage/production-ai-provider-call-accounting.ts',
  simulation: 'apps/api/src/ai-usage/ai-cost-simulation.ts',
  worker: 'apps/api/src/ai-usage/ai-usage-operations.worker.ts',
  telemetry: 'apps/api/src/observability/telemetry.service.ts',
  deepseekRouter: 'apps/api/src/model-router/providers/deepseek/deepseek-model-router.ts',
  deepseekClient: 'apps/api/src/model-router/providers/deepseek/deepseek-client.ts',
  routerConfig: 'apps/api/src/model-router/providers/deepseek/deepseek-model-router.config.ts',
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01: the OpenAI (GPT-6 Luna) transport, the one brain selection, the neutral seam and its factory.
  openaiRouter: 'apps/api/src/model-router/providers/openai/openai-model-router.ts',
  openaiClient: 'apps/api/src/model-router/providers/openai/openai-client.ts',
  openaiRouterConfig: 'apps/api/src/model-router/providers/openai/openai-model-router.config.ts',
  registry: 'apps/api/src/model-router/model-profile.registry.ts',
  brainProvider: 'apps/api/src/model-router/brain-provider.ts',
  brainSeam: 'apps/api/src/model-router/structured-brain-client.ts',
  brainFactory: 'apps/api/src/model-router/structured-brain.factory.ts',
  deepseekBrain: 'apps/api/src/model-router/providers/deepseek/deepseek-structured-brain.ts',
  replyFactory: 'apps/api/src/model-router/reply-router.factory.ts',
  liveCallRouter: 'apps/api/src/conversation/live-call-model-router.ts',
  healthProbe: 'apps/api/src/health/model-provider-health.probe.ts',
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05; the Product Owner's hybrid-retrieval directive, 2026-12-04):
  // the Reading embedder (text-embedding-3-small), its transport, its index worker and the turn's meaning query.
  readingEmbedder: 'apps/api/src/model-router/embeddings/reading-embedder.ts',
  openaiReadingEmbedder: 'apps/api/src/model-router/embeddings/openai-reading-embedder.ts',
  readingIndexWorker: 'apps/api/src/hypothesis/reading-embedding-index.worker.ts',
  readingQueryEmbedding: 'apps/api/src/hypothesis/reading-query-embedding.ts',
  cuAdapter: 'apps/api/src/conversation-unit/brain-cu-segmentation.provider.ts',
  focusAdapter: 'apps/api/src/conversational-focus/brain-focus-resolution.provider.ts',
  threadAdapter: 'apps/api/src/thread-establishment/brain-thread-establishment.provider.ts',
  continuityAdapter: 'apps/api/src/thread-lifecycle/brain-thread-continuity.provider.ts',
  intentAdapter: 'apps/api/src/hypothesis/brain-hypothesis-intent-extraction.provider.ts',
  associationAdapter: 'apps/api/src/hypothesis/brain-hypothesis-evidence-association.provider.ts',
  candidateAdapter: 'apps/api/src/hypothesis/brain-hypothesis-candidate.generator.ts',
  understandingAdapter: 'apps/api/src/personal-understanding/brain-personal-understanding-capture.provider.ts',
  cuConfig: 'apps/api/src/conversation-unit/cu-segmentation-provider.config.ts',
  focusConfig: 'apps/api/src/conversational-focus/focus-resolution-provider.config.ts',
  threadConfig: 'apps/api/src/thread-establishment/thread-establishment-provider.config.ts',
  continuityConfig: 'apps/api/src/thread-lifecycle/thread-continuity-provider.config.ts',
  intentConfig: 'apps/api/src/hypothesis/hypothesis-intent-extraction-provider.config.ts',
  associationConfig: 'apps/api/src/hypothesis/hypothesis-evidence-association-provider.config.ts',
  candidateConfig: 'apps/api/src/hypothesis/hypothesis-candidate-generator-provider.config.ts',
  understandingConfig: 'apps/api/src/personal-understanding/personal-understanding-capture-provider.config.ts',
  routerTypes: 'apps/api/src/model-router/model-router.types.ts',
  routerModule: 'apps/api/src/model-router/model-router.module.ts',
  conversationModule: 'apps/api/src/conversation/conversation.module.ts',
  conversationService: 'apps/api/src/conversation/conversation.service.ts',
  liveCallReply: 'apps/api/src/conversation/live-call-reply.service.ts',
  foreground: 'apps/api/src/conversation/foreground-turn-work.ts',
  focusBinding: 'apps/api/src/conversational-focus/focus-resolution-binding.ts',
  threadBinding: 'apps/api/src/thread-establishment/thread-establishment-binding.ts',
  continuityBinding: 'apps/api/src/thread-lifecycle/thread-continuity-binding.ts',
  intentModule: 'apps/api/src/hypothesis/hypothesis-intent-extraction-provider.module.ts',
  associationModule: 'apps/api/src/hypothesis/hypothesis-evidence-association-provider.module.ts',
  candidateModule: 'apps/api/src/hypothesis/hypothesis-candidate-generator-provider.module.ts',
  understandingModule: 'apps/api/src/personal-understanding/personal-understanding-capture-provider.module.ts',
  // S8A-04 CP1 (Product Owner D3, 2026-10-24): the Shared semantic reading, its config, its one composition and its pass.
  sharedReadingAdapter: 'apps/api/src/shared-world/brain-shared-semantic-interpreter.ts',
  sharedReadingConfig: 'apps/api/src/shared-world/shared-semantic-interpreter-provider.config.ts',
  sharedReadingModule: 'apps/api/src/shared-world/shared-semantic-interpreter-provider.ts',
  sharedPlacePass: 'apps/api/src/connected-worlds/material-commit/shared-semantic-place.service.ts',
  // S8A-04 CP2 (2026-10-24, Product Owner Final Implementation Authorization): the Shared knowledge recall and the Shared
  // spatial placer, their config, their one composition, the 0175 Shared begin command and the reply generator.
  sharedRecallAdapter: 'apps/api/src/shared-world/brain-shared-knowledge-recall.ts',
  sharedPlacerAdapter: 'apps/api/src/shared-world/brain-shared-spatial-placer.ts',
  sharedMemoryConfig: 'apps/api/src/shared-world/shared-social-memory-provider.config.ts',
  sharedMemoryModule: 'apps/api/src/shared-world/shared-social-memory-provider.ts',
  // S8A-04 CP3 (2026-10-25, Product Owner Final Implementation Authorization): the Shared disclosure judge and its one
  // composition; its config loader lives in sharedMemoryConfig.
  sharedJudgeAdapter: 'apps/api/src/shared-world/brain-shared-disclosure-judge.ts',
  sharedJudgeModule: 'apps/api/src/shared-world/shared-disclosure-judge-provider.ts',
  sharedReplyGenerator: 'apps/api/src/shared-world/shared-conversation-reply.generator.ts',
  // S8A-05 CP3 (2026-10-27, Controlled Amendment A-4): the Public semantic interpretation, its config and its one composition.
  publicSemanticAdapter: 'apps/api/src/public-world/brain-public-semantic-interpreter.ts',
  publicSemanticConfig: 'apps/api/src/public-world/public-semantic-interpreter-provider.config.ts',
  publicSemanticModule: 'apps/api/src/public-world/public-semantic-interpreter-provider.ts',
  // S8A-05 CP4 (2026-10-27, Controlled Amendment A-5(d)): the Public ANDEEL reply's one composition — the same DeepSeek
  // router under its own family, PUBLIC_QANDEEL_REPLY (migration 0182).
  publicReplyModule: 'apps/api/src/public-world/public-reply-model-router.ts',
  // INTEL-LIVE-01 CP1 (2026-11-25, Product Owner Final Execution Authorization): the live call's provisional attention
  // evaluator and its one composition, under its own 0204 family LIVE_ATTENTION_EVALUATION.
  attentionAdapter: 'apps/api/src/live-attention/brain-attention-evaluator.ts',
  attentionModule: 'apps/api/src/live-attention/live-attention.provider.ts',
  // INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (WP2.1 / WP2.2, 2026-12-17): the unified interpretation and the scoped
  // consolidation - each its adapter, its configuration and its ONE lazy composition (a binding handed its accounting).
  interpretationAdapter: 'apps/api/src/interpretation/brain-interpretation.provider.ts',
  interpretationConfig: 'apps/api/src/interpretation/interpretation-provider.config.ts',
  interpretationBinding: 'apps/api/src/interpretation/interpretation-binding.ts',
  consolidationAdapter: 'apps/api/src/interpretation/consolidation/brain-consolidation.provider.ts',
  consolidationConfig: 'apps/api/src/interpretation/consolidation/consolidation-provider.config.ts',
  consolidationBinding: 'apps/api/src/interpretation/consolidation/consolidation-binding.ts',
  // ISR-01 ARC 1 Stage 3 (WP3.1, 2026-12-20): knowledge stewardship - its adapter, configuration and ONE lazy composition.
  stewardshipAdapter: 'apps/api/src/interpretation/stewardship/brain-stewardship.provider.ts',
  stewardshipConfig: 'apps/api/src/interpretation/stewardship/stewardship-provider.config.ts',
  stewardshipBinding: 'apps/api/src/interpretation/stewardship/stewardship-binding.ts',
  // CALL-ATTR-01 (2026-11-27): the call analysis worker, whose claimed items reach the semantic bindings' providers.
  callAnalysisWorker: 'apps/api/src/live-analysis/call-analysis.worker.ts',
  migration0175: 'database/migrations/0175_s8a_04_shared_social_memory_v1.sql',
  consumer: 'apps/api/src/post-response-intelligence/post-response-intelligence-consumer.service.ts',
  brainEvalPricing: 'apps/api/src/brain-eval/brain-eval.pricing.ts',
};
const src = Object.fromEntries(Object.entries(FILES).map(([key, path]) => [key, read(path)]));
const plant = (key, from, to) => {
  assert.ok(src[key].includes(from), `planting anchor missing in ${key}: ${from}`);
  return { ...src, [key]: src[key].replace(from, to) };
};

const AI_TABLES = ['public.ai_provider_calls', 'public.ai_provider_call_usage', 'public.ai_price_cards', 'public.ai_cost_ratings',
  'public.ai_cost_rating_components', 'public.ai_credit_policies', 'public.ai_credit_ratings'];
const SERVICE_GRANTS = [
  'public.begin_ai_provider_call_v1(uuid, uuid, uuid, uuid, text, text, text, text, text)',
  'public.settle_ai_provider_call_v1(uuid, uuid, text, text, jsonb)',
  'public.server_read_ai_usage_operations_summary_v1()',
  'public.server_read_ai_cost_aggregates_v1(timestamptz, timestamptz)',
  'public.server_read_ai_credit_policy_state_v1()',
];

// ---------------------------------------------------------------------------------------------------------------
// The provider-call census (§20). Each production transport, the adapter that owns it, and how it is accounted.
// ---------------------------------------------------------------------------------------------------------------
// S8A-03 (D1): the seven structured adapters were re-pinned when they moved to DeepSeek Flash; a later change to any of
// them is a deliberate re-pin, never a drift. The client module is where the one SDK client is constructed.
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): the transports are the two client modules (one SDK client each), the two
// reply routers and the DeepSeek structured transport; the fourteen adapters are provider-neutral and reach a provider
// only through the seam, so they are no longer transports. They were re-pinned when they moved behind the seam (their
// prompts, schemas, envelopes and parsers unchanged); a later change to any of them is a deliberate re-pin, never a drift.
const CENSUS = [
  { transport: 'apps/api/src/model-router/providers/deepseek/deepseek-client.ts', provider: 'DEEPSEEK', family: null },
  { transport: 'apps/api/src/model-router/providers/deepseek/deepseek-model-router.ts', provider: 'DEEPSEEK', family: 'CONVERSATION_REPLY' },
  { transport: 'apps/api/src/model-router/providers/deepseek/deepseek-structured-brain.ts', provider: 'DEEPSEEK', family: null },
  { transport: 'apps/api/src/model-router/providers/openai/openai-client.ts', provider: 'OPENAI', family: null },
  { transport: 'apps/api/src/model-router/providers/openai/openai-model-router.ts', provider: 'OPENAI', family: 'CONVERSATION_REPLY' },
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05; the Product Owner's hybrid-retrieval directive, 2026-12-04):
  // the one embeddings transport, accounted under its own family and operation.
  { transport: 'apps/api/src/model-router/embeddings/openai-reading-embedder.ts', provider: 'OPENAI', family: 'READING_RETRIEVAL_EMBEDDING', call: 'embeddings.create(' },
];
const PROVIDER_CALL = { DEEPSEEK: 'chat.completions.create(', OPENAI: 'responses.create(' };
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (WP2.1 / WP2.2, 2026-12-17; a declared re-anchor; was: fourteen):
 * sixteen - the unified interpretation and the scoped consolidation joined the census (the last two entries).
 * ISR-01 ARC 1 Stage 3 (WP3.1, 2026-12-20): seventeen - knowledge stewardship joined (the last entry).
 * The sixteen structured adapters: each one's brain role (the ONE role table), its ledger family, the ONE composition that
 * builds it through the structured-brain factory, and the accounting that composition passes (the production accounting,
 * or the accounting it is HANDED where a synthetic harness shares the composition).
 */
const ADAPTER_CENSUS = [
  { key: 'cuAdapter', role: 'CU_SEGMENTATION', family: 'CU_SEGMENTATION', composition: 'conversationModule', frozen: '3b05232419eaa8cbffe59962c8159ba2bc984c77' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): the adapter maps a consent refusal (the binding's NOT_COVERED, which sent nothing) to its own PROVIDER_NOT_COVERED code before the provider-failure mapping; prompt, schema, transport and cost unchanged (was 7a1c68ac) */ },
  { key: 'focusAdapter', role: 'FOCUS_RESOLUTION', family: 'FOCUS_RESOLUTION', composition: 'focusBinding', handed: true, frozen: '0ee9b71d3644b3bb68f0e3e648ebce2032a795ec' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): the adapter maps a consent refusal (the binding's NOT_COVERED, which sent nothing) to its own PROVIDER_NOT_COVERED code before the provider-failure mapping; prompt, schema, transport and cost unchanged (was a3c32df0) */ /* RE-ANCHORED by INTEL-RECOVERY-01 (was 22cd4f2e, then 04d7038e, then bcc5bf85, then 79cc4482): provider-neutral answer reading and the static focus prompt v2 (amendment R-1, R-7); prompt v3 lets an earlier unresolved unit be understood from a later one (R-10.4); prompt v4 lets the same judgement discover, correct or withdraw a relation between known topics, optionally (D1, R-12) */ },
  { key: 'threadAdapter', role: 'THREAD_ESTABLISHMENT', family: 'THREAD_FORMATION', composition: 'threadBinding', handed: true, frozen: 'e5454b962215634eecc949982a6a1ea88029f5ec' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): the adapter maps a consent refusal (the binding's NOT_COVERED, which sent nothing) to its own PROVIDER_NOT_COVERED code before the provider-failure mapping; prompt, schema, transport and cost unchanged (was 331e4422) */ /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): the sensitive-inference formation rule appended to the ONE establishing judgement's instructions (prompt v3); schema, transport and cost unchanged (was 0bc13b05) */ /* RE-ANCHORED by INTEL-RECOVERY-01 (was e34c43cb, then 2e4f94d4): the same establishment call also proposes the topic's name and relations, prompt v2 (amendment R-8, R-9) */ },
  { key: 'continuityAdapter', role: 'THREAD_CONTINUITY', family: 'THREAD_CONTINUITY', composition: 'continuityBinding', handed: true, frozen: 'ec6fe8fdc97d97c72da65a0beffbc4baef8e2003' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): the adapter maps a consent refusal (the binding's NOT_COVERED, which sent nothing) to its own PROVIDER_NOT_COVERED code before the provider-failure mapping; prompt, schema, transport and cost unchanged (was 5e1e5fe9) */ },
  // S8B-03 CP1 (2026-10-31, Controlled Amendment E5, PO-approved contract v1.2): the three hypothesis adapters re-pinned for
  // the MACHINE_ASR source and confirmedByTyping on the outgoing items and the approved M-01 text, appended only when a voice
  // source is present (a typed request's bytes are unchanged). Same call, same family, same accounting and SYNTHETIC_ONLY gate.
  { key: 'intentAdapter', role: 'HYPOTHESIS_INTENT_EXTRACTION', family: 'HYPOTHESIS_INTENT_EXTRACTION', composition: 'intentModule', frozen: 'e7c313b323112100284667e4f003ad9ee76c3b51' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): the adapter maps a consent refusal (the binding's NOT_COVERED, which sent nothing) to its own PROVIDER_NOT_COVERED code before the provider-failure mapping; prompt, schema, transport and cost unchanged (was 0d3010d6) */ /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): the sensitive-inference formation rule appended to the instructions; transport and cost unchanged (was 91f8df6c) */ /* RE-ANCHORED by INTEL-RECOVERY-01 (was 0006109e, then 8b5d523b): reflective intent judged first by the model (amendment R-5) */ },
  { key: 'associationAdapter', role: 'HYPOTHESIS_EVIDENCE_ASSOCIATION', family: 'HYPOTHESIS_EVIDENCE_ASSOCIATION', composition: 'associationModule', frozen: '4490f31e07b63762a9cd524fd66c91740476530a' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): the adapter maps a consent refusal (the binding's NOT_COVERED, which sent nothing) to its own PROVIDER_NOT_COVERED code before the provider-failure mapping; prompt, schema, transport and cost unchanged (was 25ba9159) */ /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): the sensitive-inference formation rule appended to the instructions; transport and cost unchanged (was 314b4303) */ },
  { key: 'candidateAdapter', role: 'HYPOTHESIS_CANDIDATE_GENERATION', family: 'HYPOTHESIS_CANDIDATE_GENERATION', composition: 'candidateModule', frozen: '1b43f1b2262310ed331e97fc06616ee122130c93' /* RE-ANCHORED by QAN-BL-INTEL-31 (59424b03, integrated on PR #437, 2026-12-19; a declared re-anchor): each proposal is read through the one Reading text rule (reading-text.ts) before the unchanged validation; prompt, schema, transport and cost unchanged (was 5065a70f) */ /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (decisions §3, 2026-12-15; a declared re-anchor): the adapter maps a consent refusal (the binding's NOT_COVERED, which sent nothing) to its own PROVIDER_NOT_COVERED code before the provider-failure mapping; prompt, schema, transport and cost unchanged (was ac7c8d6a) */ /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-4, 2026-12-15; a declared re-anchor): the sensitive-inference formation rule appended to the instructions; transport and cost unchanged (was 075b0297) */ /* RE-PINNED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05; was faa63e42): the Reading Retrieval Keys are asked in this SAME call (the directive: "inside the existing generation call") - retrievalKeys in the schema, one instruction, a lenient structural check (the server keeps the lawful keys). Same call, same family, same accounting and SYNTHETIC_ONLY gate. */ /* RE-PINNED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 Step B (D-CTKL-10 Option R, 2026-12-04; was d1770991, then 2dc596f2): relatedReadingIds over the ids of the Readings the server marks relatable, the relation guidance appended only when one is shown (a request without one is byte-identical). Same call, same family, same accounting and SYNTHETIC_ONLY gate. */ },
  // S8A-03 CP2 (2026-10-23): the background Personal Understanding capture, the QIR-005 v2 fourth provider effect.
  // S8A-03 Living Personal Memory (2026-10-23): re-pinned for the schema-v2 capture (current items, family statements,
  // restatements and endings; amendment §9.5.1). Same call, same family, same accounting and SYNTHETIC_ONLY gate.
  // S8A-03 Open Understanding (2026-10-24, Product Owner decision; amendment §10): re-pinned for the schema-v3 capture
  // (what ANDEEL already knows, the recent turns, person labels, forget / correct; no address form). Same call, same
  // family, same accounting and SYNTHETIC_ONLY gate.
  // S8B-03 CP1 (2026-10-31, E5 / E6): re-pinned for the approved M-02 (a voice message, by band) and M-03 (a typed message)
  // texts and the source on the known items; same call, family, accounting and gate.
  { key: 'understandingAdapter', role: 'PERSONAL_UNDERSTANDING_CAPTURE', family: 'PERSONAL_UNDERSTANDING_CAPTURE', composition: 'understandingModule', frozen: '361944c15d1715f31975dff7b53eb2de70a77702' /* RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (Step 1, 2026-12-23; a declared re-anchor of the PO-authorized Checkpoint A correction, commit b1dbab7b, whose pin had not moved with it); before it by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (CA-S5-10, 2026-12-23; a declared re-anchor): the capture's instructions are rewritten as enabling text and its schema and parser keep payload-sanity bounds only (no number of facts, no statement length); transport, client, accounting purpose, one call per capture and zero retries unchanged; the deadline (25 s) and the output budget (4,096) are its configuration's (was f3a90c61). Before it, RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4 (the Final Cognitive Freedom & Knowledge Integrity Completion, 2026-12-22; a declared re-anchor): the request body may carry, per known item, when it was formed, what it rests on and that it is held for review, and two guidance paragraphs appended ONLY when such an item or a foreground-handled command is present (a request with neither is byte-identical to before); transport, client, accounting purpose, one call per capture, the timeout and the output budget unchanged (was 02ffc3bc, the Knowledge Integrity re-anchor). Before it, RE-ANCHORED by the Knowledge Integrity directive (2026-12-22; a declared re-anchor): the capture's PROMPT and SCHEMA change on the Product Owner's order - who a person is, is the model's reading (no literal label), the model is told the six-fact and 280-character bounds, a state expires by itself only when the person gave its end, a correction carries the complete corrected knowledge, and one replacement may replace several records (the commands bound); transport, client, accounting purpose, one call per capture, the timeout and the output budget unchanged (was 3316fc9a, the Cognitive Freedom re-anchor of 2240309a) */ },
  // S8A-04 CP1 (2026-10-24, Product Owner D3 / D4): the Shared semantic reading under its own family (migration 0174), through
  // the same shared client, JSON Output envelope, accounting boundary and SYNTHETIC_ONLY gate. Re-pinned 2026-10-24 for the
  // one §5.2 sentence the Product Owner approved at the CP1 Copy Gate (amendment §9.1); nothing else in the file changed.
  // S8A-04 CP2 (2026-10-24): re-pinned for the V2 reading — M1 appended to the CP1 text, unchanged, and the V2 data and schema
  // (Controlled Amendment §10.1, APPROVED at the CP2 Copy Gate). Same call, same family, same accounting and gate.
  { key: 'sharedReadingAdapter', role: 'SHARED_SEMANTIC_READING', family: 'SHARED_SEMANTIC_READING', composition: 'sharedReadingModule', frozen: '7d7e8e20866e9155e4652cae1e353dd9a5fed571' },
  // S8A-04 CP2 (2026-10-24): the Shared knowledge recall (M2) and the Shared spatial placer (M4), each under its own 0175
  // family, through the same shared client, JSON Output envelope, accounting boundary and SYNTHETIC_ONLY gate.
  { key: 'sharedRecallAdapter', role: 'SHARED_KNOWLEDGE_RECALL', family: 'SHARED_KNOWLEDGE_RECALL', composition: 'sharedMemoryModule', frozen: '10acdee497439bae44d44942cbae4f84375433cb' },
  { key: 'sharedPlacerAdapter', role: 'SHARED_SPATIAL_PLACEMENT', family: 'SHARED_SPATIAL_PLACEMENT', composition: 'sharedMemoryModule', handed: true, frozen: 'b4789f2475de7992a3628be4d5b84179a8e2dee4' },
  // S8A-04 CP3 (2026-10-25): the Shared disclosure judge under its own 0176 family, through the same shared client, JSON
  // Output envelope, accounting boundary and SYNTHETIC_ONLY gate; paid by the sender of the answered message. Re-pinned
  // 2026-10-26 for CP3-D V2 (Controlled Amendment R4, Trusted Claim Spans): ONE check per reply over opaque K-ids, the CG-6b′
  // text (PROPOSED at the Copy Gate), the per-request schema and the V2 policy reference; same family, client, envelope,
  // accounting boundary, payer and gate, zero retries.
  { key: 'sharedJudgeAdapter', role: 'SHARED_DISCLOSURE_JUDGE', family: 'SHARED_DISCLOSURE_JUDGE', composition: 'sharedJudgeModule', frozen: '56a4d685cf8a435c291265874c4830155670c337' },
  // S8A-05 CP3 (2026-10-27, Controlled Amendment A-4): the Public semantic interpretation under its own 0181 family, through
  // the same shared client, JSON Output envelope, accounting boundary and SYNTHETIC_ONLY gate; paid by the publisher who
  // asked, zero retries. The Public placement is the database's deterministic rule: no transport, no family.
  { key: 'publicSemanticAdapter', role: 'PUBLIC_SEMANTIC_INTERPRETATION', family: 'PUBLIC_SEMANTIC_INTERPRETATION', composition: 'publicSemanticModule', frozen: '58cf956f91d22a425b9f7d51c24cef3e230b2d66' },
  // INTEL-LIVE-01 CP1 (2026-11-25): the call's provisional attention evaluator under its own 0204 family, through the same
  // shared client, JSON Output envelope, accounting boundary and SYNTHETIC_ONLY gate; zero retries, its own 4 000 ms timeout.
  { key: 'attentionAdapter', role: 'LIVE_ATTENTION', family: 'LIVE_ATTENTION_EVALUATION', composition: 'attentionModule' },
  // INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (2026-12-17; a declared re-anchor of the census's count, was fourteen): the
  // unified interpretation (WP2.1, role and family INTERPRETATION) and the scoped consolidation (WP2.2 / WP2.3, role and
  // family CONSOLIDATION), each composed ONLY by its lazy binding through the same structured-brain factory, accounting
  // boundary and SYNTHETIC_ONLY gate, zero SDK retries. Not frozen: Stage 2 is still under review.
  { key: 'interpretationAdapter', role: 'INTERPRETATION', family: 'INTERPRETATION', composition: 'interpretationBinding', handed: true },
  { key: 'consolidationAdapter', role: 'CONSOLIDATION', family: 'CONSOLIDATION', composition: 'consolidationBinding', handed: true },
  // ISR-01 Stage 3: STEWARDSHIP is accounted under the CONSOLIDATION family until 0281 widens the 0270 CHECK.
  { key: 'stewardshipAdapter', role: 'STEWARDSHIP', family: 'CONSOLIDATION', composition: 'stewardshipBinding', handed: true },
];
// Kept wide on purpose: a reintroduced Anthropic Messages or Gemini transport, or a third SDK client, is still a census
// entry that does not exist, so the census test fails on it.
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05; the Product Owner's hybrid-retrieval directive, 2026-12-04): an embeddings call is a provider transport too.
const PROVIDER_TRANSPORT = /\.responses\.create\(|\.messages\.create\(|\.chat\.completions\.create\(|\.embeddings\.create\(|generativelanguage\.googleapis\.com|new OpenAI\(|new Anthropic\(/u;
const ADAPTERS = ADAPTER_CENSUS.map((entry) => entry.key);
/** The role configurations: each reads its brain through the ONE role loader and nothing else. */
const ROLE_CONFIGS = ['cuConfig', 'focusConfig', 'threadConfig', 'continuityConfig', 'intentConfig', 'associationConfig', 'candidateConfig', 'understandingConfig', 'sharedReadingConfig',
  'sharedMemoryConfig', 'publicSemanticConfig',
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (WP2.1 / WP2.2, 2026-12-17; a declared re-anchor; was: eleven).
  'interpretationConfig', 'consolidationConfig', 'stewardshipConfig'];
const CONFIGS = ['routerConfig', 'openaiRouterConfig', ...ROLE_CONFIGS];
/** A provider other than the two selectable ones, its credential, its SDK or its endpoint. */
const FOREIGN_PROVIDER = /ANTHROPIC_API_KEY|GOOGLE_AI_API_KEY|GEMINI_API_KEY|@anthropic-ai\/|@google\/(?:genai|generative-ai)|api\.anthropic\.com|generativelanguage\.googleapis\.com|\bnew Anthropic\(|ClaudeModelRouter|GeminiModelRouter|accountedAnthropicMessagesClient|accountedGeminiTransport/u;
/** Reaching one of the two providers by name: allowed only in the files that ARE that provider's path or the one selection. */
const OPENAI_REACH = /OPENAI_API_KEY|OPENAI_QUALIFICATION_MODE|api\.openai\.com|OpenAIModelRouter|createOpenAIClient|accountedOpenAIResponses|requireOpenAIQualification|openAIStructuredBrain|openAIStructuredRequest/u;
const DEEPSEEK_REACH = /DEEPSEEK_API_KEY|DEEPSEEK_QUALIFICATION_MODE|api\.deepseek\.com|DeepSeekModelRouter|createDeepSeekClient|accountedDeepSeek|requireDeepSeekQualification|deepSeekStructuredBrain|deepSeekJsonRequest|deepSeekJsonContent/u;
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05; the Product Owner's hybrid-retrieval directive, 2026-12-04): the Reading embedder's one composition passes the same qualification gate.
const OPENAI_ALLOWED = new Set(['openaiRouter', 'openaiClient', 'openaiRouterConfig', 'brainProvider', 'brainFactory', 'replyFactory', 'clients', 'healthProbe', 'readingEmbedder']);
const DEEPSEEK_ALLOWED = new Set(['deepseekRouter', 'deepseekClient', 'routerConfig', 'deepseekBrain', 'brainProvider', 'brainFactory', 'replyFactory', 'clients', 'healthProbe']);

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

/** Every production provider transport is in the census, and each census entry is composed through accounting. */
function censusViolations(world) {
  const out = [];
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01: the ONE selection of the reply router (the application router, the Public ANDEEL
  // reply and the live call all select through replyRouterFor), each composed with the production accounting boundary.
  if (!/return replyRouterFor\(environment\)\.fromEnvironment\(telemetry, productionAiProviderCallAccounting\(\)\);/u.test(ts(world.routerModule))) {
    out.push('the production Model Router is not composed through the one selection with the accounting boundary');
  }
  if (!/replyRouterFor\(environment\)\.forPublicAndeel\(undefined, productionAiProviderCallAccounting\(\)\)/u.test(ts(world.publicReplyModule))
    || /createDeepSeekClient\(|createOpenAIClient\(|new OpenAI\(|\.fromEnvironment\(/u.test(ts(world.publicReplyModule))) out.push('PUBLIC_QANDEEL_REPLY is not accounted');
  if (!/replyRouterFor\(process\.env\)\.forLiveCall\(telemetry, productionAiProviderCallAccounting\(\), liveCallFetch\(\)\)/u.test(ts(world.liveCallRouter))) {
    out.push('the live call reply router is not composed through the one selection with the accounting boundary');
  }
  // RE-ANCHORED by S8B-04 CP2 (2026-11-02, Fast Voice Path D-S2): each factory builds ONE raw client and hands the router
  // only its accounted wrappers, the create and the stream, under the same family; the raw client itself is never handed.
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01: the same rule for both routers and all three factories of each.
  const ROUTERS = [
    ['deepseekRouter', 'createDeepSeekClient', 'accountedDeepSeekChatCompletionsClient', 'accountedDeepSeekStreamingChatCompletions', 'DeepSeek'],
    ['openaiRouter', 'createOpenAIClient', 'accountedOpenAIResponsesClient', 'accountedOpenAIResponsesStream', 'OpenAI'],
  ];
  for (const [key, create, wrapCreate, wrapStream, label] of ROUTERS) {
    const router = ts(world[key]);
    for (const [name, family, args] of [['fromEnvironment', 'CONVERSATION_REPLY', 'config'], ['forPublicAndeel', 'PUBLIC_QANDEEL_REPLY', 'config'], ['forLiveCall', 'CONVERSATION_REPLY', 'config, fetchImpl']]) {
      const block = between(router, `static ${name}(`, '\n  }\n');
      const accounted = block.includes(`const client = ${create}(${args});`) && (block.match(new RegExp(`${create}\\(`, 'gu')) ?? []).length === 1
        && block.includes(`${wrapCreate}(client, '${family}', accounting)`) && block.includes(`${wrapStream}(client, '${family}', accounting)`)
        && !/[(,]\s*client\s*[,)]/u.test(block.replace(new RegExp(`${wrapCreate}\\(client,|${wrapStream}\\(client,`, 'gu'), ''));
      if (!accounted) out.push(`the ${label} ${name} reply client is not accounted`);
    }
    if (!/static fromEnvironment\(telemetry: TelemetryService \| undefined, accounting: AiProviderCallAccounting\)/u.test(router)
      || !/static forPublicAndeel\(telemetry: TelemetryService \| undefined, accounting: AiProviderCallAccounting\)/u.test(router)
      || !/static forLiveCall\(telemetry: TelemetryService \| undefined, accounting: AiProviderCallAccounting, fetchImpl: typeof fetch\)/u.test(router)) out.push(`the ${label} router has an unaccounted factory`);
  }
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05; the Product Owner's hybrid-retrieval directive, 2026-12-04): the Reading embedder is
  // built once, behind the brain's own qualification gate, and handed only the accounted embeddings wrapper; its transport
  // is bounded and retry-free.
  const embedder = ts(world.readingEmbedder);
  if (!/const apiKey = requireOpenAIQualification\(environment, 'Reading embeddings'\);/u.test(embedder)
    || !/return openAIReadingEmbedder\(accountedOpenAIEmbeddingsClient\(client, accounting\), settings\.configuration\);/u.test(embedder)
    || (embedder.match(/createOpenAIClient\(/gu) ?? []).length !== 1) out.push('the Reading embedder builds or hands an unaccounted client');
  if (!/\{ timeout: options\.timeoutMs, maxRetries: 0, \.\.\.\(options\.signal \? \{ signal: options\.signal \} : \{\}\) \}/u.test(ts(world.openaiReadingEmbedder))) out.push('the embeddings transport is not bounded and retry-free');
  if (!/featureFamily: 'READING_RETRIEVAL_EMBEDDING', operation: AI_EMBEDDING_OPERATION/u.test(ts(world.clients))) out.push('READING_RETRIEVAL_EMBEDDING is not accounted under its own operation');
  // The ONE structured-brain factory: the accounted wrapper of the selected provider's raw client, nothing else, and the
  // raw client never leaves it.
  const brainFactory = ts(world.brainFactory);
  if (!/case 'OPENAI':\s*return openAIStructuredBrain\(\s*accountedOpenAIResponsesClient\(createOpenAIClient\(config\), featureFamily, accounting\),/u.test(brainFactory)
    || !/case 'DEEPSEEK':\s*return deepSeekStructuredBrain\(accountedDeepSeekChatCompletionsClient\(createDeepSeekClient\(config\), featureFamily, accounting\)\);/u.test(brainFactory)
    || (brainFactory.match(/createOpenAIClient\(|createDeepSeekClient\(/gu) ?? []).length !== 2) out.push('the structured-brain factory builds or hands an unaccounted client');
  // Every adapter is composed through the factory, under its own role and family, with the production accounting (or the
  // accounting the composition is handed); no composition builds a client beside the factory.
  for (const { role, family, composition, handed } of ADAPTER_CENSUS) {
    const text = ts(world[composition]);
    if (!new RegExp(`createStructuredBrain\\('${role}', config, '${family}', ${handed ? 'accounting' : 'productionAiProviderCallAccounting\\(\\)'}\\)`, 'u').test(text)) out.push(`${family} is not accounted`);
    if (/\.fromEnvironment\(environment\)|createDeepSeekClient\(|createOpenAIClient\(|new OpenAI\(/u.test(text)) out.push(`${composition} composes a client beside the structured-brain factory`);
  }
  const module = ts(world.conversationModule);
  for (const [factory] of [['brainFocusResolutionBinding'], ['brainThreadEstablishmentBinding'], ['brainThreadContinuityBinding']]) {
    if (!module.includes(`guardForegroundBinding(${factory}(process.env, productionAiProviderCallAccounting()))`)) out.push(`${factory} is not accounted`);
  }
  for (const key of ['focusBinding', 'threadBinding', 'continuityBinding']) {
    // S8A-03 / CROSS-TOPIC-KNOWLEDGE-LINKS-01: the accounting is required, so no composition of a binding can reach a brain unaccounted.
    if (/accounting\?:|accounting: \w+ = |accounting \?\?/u.test(ts(world[key]))) out.push(`${key} makes its accounting optional`);
  }
  // S8A-03 (D1): the semantic cost-ledger decorator is retired with the factory; the production module exports the ONE accounting only.
  if ((ts(world.production).match(/^export /gmu) ?? []).length !== 1 || !/export function productionAiProviderCallAccounting\(\)/u.test(ts(world.production))) out.push('a second production accounting composition exists');
  // S8A-04 CP2 §7: the application's placer and the harness's share ONE composition; the application hands it the production accounting.
  const memory = ts(world.sharedMemoryModule);
  if (!/return brainSharedSpatialPlacer\(config, productionAiProviderCallAccounting\(\)\);/u.test(memory)) out.push('the application placer is not accounted in production');
  if (!/createQualificationSharedSpatialPlacer\(\s*environment: NodeJS\.ProcessEnv, accounting: AiProviderCallAccounting,\s*\)/u.test(memory)) out.push('SHARED_SPATIAL_PLACEMENT is not accounted');
  if ((memory.match(/createStructuredBrain\(/gu) ?? []).length !== 2) out.push('the Shared memory composition builds a brain beside its two');
  if ((ts(world.sharedJudgeModule).match(/createStructuredBrain\(/gu) ?? []).length !== 1) out.push('SHARED_DISCLOSURE_JUDGE is not accounted');
  if ((ts(world.attentionModule).match(/createStructuredBrain\(/gu) ?? []).length !== 1) out.push('LIVE_ATTENTION_EVALUATION is not accounted');
  // No structured adapter can build its own client: each receives the accounted neutral client by injection, and reaches it once.
  for (const key of ADAPTERS) {
    const adapter = ts(world[key]);
    if (/fromEnvironment|createDeepSeekClient\(|createOpenAIClient\(|new OpenAI\(|createStructuredBrain\(/u.test(adapter)) out.push(`${key} can build an unaccounted client`);
    if ((adapter.match(/this\.client\.complete\(/gu) ?? []).length !== 1) out.push(`${key} does not reach its brain through exactly one seam call`);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Detectors - one rule each, named for the §21 defect it catches.
// ---------------------------------------------------------------------------------------------------------------
/** A line that computes or carries a Credit AMOUNT (`credits`), as opposed to naming the Credit state. */
const CREDIT_LINE = /credits/iu;
const productionTs = (world) => ['types', 'decimal', 'normalization', 'attribution', 'accounting', 'clients', 'ledger', 'production', 'simulation', 'worker']
  .map((key) => ts(world[key])).join('\n');

function creditViolations(world) {
  const out = [];
  const lines = [...productionTs(world).split('\n'), ...sql(world.migration).split('\n')].filter((line) => CREDIT_LINE.test(line));
  if (lines.some((line) => /quantit|_TOKEN\b|\btokens?\b|usage_kind|usageKind/iu.test(line))) out.push('(1) a Credit is derived from provider tokens');
  if (/\b(?:USD|EGP|EUR|dollars?)\b/u.test(productionTs(world)) || /\b(?:USD|EGP|EUR)\b/u.test(sql(world.migration))) out.push('(2) a currency is written into production accounting code (Credits equated to money)');
  const formula = sql(fnBody(world.migration, 'public.ai_credits_for_rated_cost_v1'));
  if (!/v_raw := p_rated_amount \* p_credits_per_cost_unit;/u.test(formula)) out.push('(1) the Credit formula is not a function of rated cost only');
  if (!/export function creditsForRatedCost\(ratedCost: string, policy: SimulationCreditPolicy\): string/u.test(ts(world.simulation))) out.push('(1) the simulator\'s Credit formula is not a function of rated cost only');
  if (!/CONSTRAINT ai_credit_policies_activation_gate_check CHECK \(lifecycle IN \('DRAFT'\)\)/u.test(sql(world.migration))) out.push('(20) a Credit Policy can be activated without a reviewed, Product-authorized migration');
  if (/INSERT INTO public\.ai_credit_policies/u.test(sql(world.migration))) out.push('(20) the migration seeds a Credit Policy');
  const state = sql(fnBody(world.migration, 'public.server_read_ai_credit_policy_state_v1'));
  if (!/ELSE 'CREDIT_POLICY_NOT_ACTIVATED' END/u.test(state)) out.push('(22) the no-policy state is not CREDIT_POLICY_NOT_ACTIVATED');
  if (!/!policy\s*\?\s*\{ state: 'CREDIT_POLICY_NOT_SUPPLIED' \}/u.test(ts(world.simulation)) || /credits: '0'|credits: 0\b/u.test(ts(world.simulation))) out.push('(22) no Credit Policy turns into zero Credits');
  const gate = sql(fnBody(world.migration, 'public.require_active_ai_credit_policy_v1'));
  if (!/p\.lifecycle = 'ACTIVE'\) THEN\s+RAISE EXCEPTION 'CREDIT_POLICY_NOT_ACTIVATED'/u.test(gate)) out.push('(22) a Credit rating can be written without an active policy');
  if (!/CREATE TRIGGER reject_ai_credit_rating_mutation_v1 BEFORE UPDATE OR DELETE ON public\.ai_credit_ratings/u.test(sql(world.migration))
    || !/CREATE TRIGGER reject_ai_credit_policy_mutation_v1 BEFORE UPDATE OR DELETE ON public\.ai_credit_policies/u.test(sql(world.migration))) {
    out.push('(27) historical Credit ratings or policy versions can be rewritten');
  }
  if (/balance|allowance|top_?up|wallet|debit/iu.test(sql(world.migration).replace(/'[^']*'/gu, ''))) out.push('(D) a balance / allowance / debit object exists');
  return out;
}

function pricingViolations(world) {
  const out = [];
  const migration = sql(world.migration);
  // Outside function bodies: the registration function's own INSERT is how an operator adds a price, not a price.
  const topLevel = migration.split('$$').filter((_, index) => index % 2 === 0).join(' ');
  if (/INSERT INTO public\.ai_price_cards|register_ai_price_card_v1\(\s*'/u.test(topLevel)) out.push('(3) the migration hard-codes a price');
  const code = productionTs(world);
  if (/(?:unitPrice|unit_price|PerMillion\w*|price)\s*[:=]\s*['"]?\d/iu.test(code)) out.push('(3) production code hard-codes a price');
  if (/PerMillionTokens:\s*\d/u.test(ts(world.brainEvalPricing))) out.push('(3) the evaluation harness hard-codes a provider price');
  if (!/CONSTRAINT ai_price_cards_test_isolation_check CHECK \(\(card_class = 'TEST_ONLY'\) = \(provider = 'TEST_PROVIDER'\)\)/u.test(migration)) out.push('(21) a TEST_ONLY price can rate production usage');
  const begin = sql(fnBody(world.migration, 'public.begin_ai_provider_call_v1'));
  if (!/IF p_provider NOT IN \('OPENAI', 'ANTHROPIC', 'GEMINI'\) THEN/u.test(begin)) out.push('(21) the begin command admits the TEST_PROVIDER');
  const guard = sql(fnBody(world.migration, 'public.guard_ai_price_card_v1'));
  if (!/IF OLD\.effective_to IS NOT NULL OR NEW\.effective_to IS NULL\s+OR \(to_jsonb\(NEW\) - 'effective_to'\) IS DISTINCT FROM \(to_jsonb\(OLD\) - 'effective_to'\) THEN\s+RAISE EXCEPTION 'AI_PRICE_CARD_IMMUTABLE'/u.test(guard)
    || !/r\.event_at >= NEW\.effective_to\) THEN\s+RAISE EXCEPTION 'AI_PRICE_CARD_WINDOW_IN_USE'/u.test(guard)) {
    out.push('(4) a provider price update can rewrite an already-rated cost');
  }
  if (!/price_card_id uuid NOT NULL REFERENCES public\.ai_price_cards \(id\) ON DELETE RESTRICT/u.test(migration)) out.push('(4) a referenced price card can be deleted');
  if (!/pg_advisory_xact_lock/u.test(guard) || !/tstzrange\(p\.effective_from, p\.effective_to, '\[\)'\) && tstzrange\(NEW\.effective_from, NEW\.effective_to, '\[\)'\)\) THEN\s+RAISE EXCEPTION 'AI_PRICE_CARD_OVERLAP' USING ERRCODE = '23P01'/u.test(guard)) {
    out.push('(16) price-card intervals can overlap');
  }
  const rate = sql(fnBody(world.migration, 'public.ai_rate_provider_call_v1'));
  if ((rate.match(/q\.effective_from <= c\.started_at\s+AND \(q\.effective_to IS NULL OR c\.started_at < q\.effective_to\)/gu) ?? []).length !== 2
    || /now\(\)|clock_timestamp\(\)|CURRENT_TIMESTAMP/u.test(rate)) {
    out.push('(4) a call is rated by a price other than the one effective at its own start');
  }
  if (!/UPDATE public\.ai_cost_ratings r SET is_canonical = false WHERE r\.provider_call_id = c\.id AND r\.is_canonical;/u.test(rate)) out.push('(4) re-rating does not keep the previous version');
  const ratingGuard = sql(fnBody(world.migration, 'public.guard_ai_cost_rating_mutation_v1'));
  if (!/IF NOT \(OLD\.is_canonical AND NOT NEW\.is_canonical\)\s+OR \(to_jsonb\(NEW\) - 'is_canonical'\) IS DISTINCT FROM \(to_jsonb\(OLD\) - 'is_canonical'\) THEN/u.test(ratingGuard)) out.push('(4) a stored rating can be rewritten');
  return out;
}

function arithmeticViolations(world) {
  const out = [];
  const money = ['decimal', 'simulation'].map((key) => ts(world[key])).join('\n');
  if (/parseFloat|toFixed|Number\(|Math\.(?:round|ceil|floor|pow)|\*\s*1e-?\d|\/\s*1_?000/u.test(money)) out.push('(5) money or Credits pass through a JavaScript number');
  if (!/readonly units: bigint;/u.test(ts(world.decimal))) out.push('(5) the exact decimal is not BigInt-backed');
  const amount = sql(fnBody(world.migration, 'public.ai_rated_component_amount_v1'));
  if (!/p_quantity::numeric \* p_unit_price \* CASE p_basis WHEN 1 THEN 1::numeric WHEN 1000 THEN 0\.001 WHEN 1000000 THEN 0\.000001 END/u.test(amount)) out.push('(5) the database amount is not exact numeric multiplication');
  if (/\b(?:real|double precision|float\d?)\b/iu.test(sql(world.migration))) out.push('(5) the migration stores money in a floating type');
  return out;
}

function unknownViolations(world) {
  const out = [];
  for (const key of ['normalization', 'accounting', 'clients', 'deepseekRouter', 'openaiRouter', 'openaiClient', 'deepseekBrain']) {
    if (/\?\?\s*0\b|\|\|\s*0\b/u.test(ts(world[key]))) out.push(`(6) ${key} turns missing usage into zero`);
  }
  if (!/inputTokens: number \| null;\s*outputTokens: number \| null;/u.test(ts(world.routerTypes))) out.push('(6) the router result cannot express unknown usage');
  const norm = ts(world.normalization);
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214, 2026-12-05; was 4): the embeddings normalizer is the fifth.
  if (!/if \(!usage\) return ABSENT_AI_USAGE;/u.test(norm) || (norm.match(/if \(!usage\) return ABSENT_AI_USAGE;/gu) ?? []).length !== 5) out.push('(6) a missing usage object is not ABSENT');
  if (!/const cacheRead = count\(details\?\.cached_tokens\);\s*const cacheWrite = count\(details\?\.cache_write_tokens\);\s*if \(input === undefined \|\| cacheRead === undefined \|\| cacheWrite === undefined/u.test(norm)) out.push('(missing cache fields) an absent cache field is assumed uncached');
  if (!/INPUT_TOKEN: count\(usage\.input_tokens\),\s*CACHE_READ_INPUT_TOKEN: count\(usage\.cache_read_input_tokens\),\s*CACHE_WRITE_INPUT_TOKEN: count\(usage\.cache_creation_input_tokens\),/u.test(norm)) out.push('(missing cache fields) the Anthropic cache fields are not kept as reported');
  const rate = sql(fnBody(world.migration, 'public.ai_rate_provider_call_v1'));
  if (!/IF c\.usage_completeness <> 'COMPLETE' THEN\s+v_state := 'USAGE_UNKNOWN';/u.test(rate)) out.push('(6) partial or absent usage is rated');
  if (!/IF v_unpriced > 0 THEN\s+v_state := 'UNPRICED'; v_reason := 'NO_EFFECTIVE_PRICE_CARD';/u.test(rate) || /COALESCE\([pq]\.unit_price|COALESCE\(sum/u.test(rate)) out.push('(7) a missing rate is treated as zero');
  const accounting = ts(world.accounting);
  if (!/try \{\s*usage = readUsage\(value\);\s*\} catch \{\s*usage = ABSENT_AI_USAGE;\s*\}/u.test(accounting)) out.push('(8) a success without readable usage is treated as free');
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (F-5, 0217, 2026-12-05): a thrown attempt still settles FAILED with ABSENT
  // usage; the third argument records only how it ended (its termination and whether output reached the caller), never usage.
  if (!/catch \(error\) \{\s*await settle\('FAILED', ABSENT_AI_USAGE, \{ termination: thrownTermination\(error, signal\), outputReceived: safelyTrue\(outputReceived\) \}\);\s*throw error;\s*\}/u.test(accounting)) out.push('(9) a provider failure is treated as free');
  const settle = sql(fnBody(world.migration, 'public.settle_ai_provider_call_v1'));
  if (!/WHEN p_usage_completeness = 'ABSENT' THEN p_outcome \|\| '_USAGE_UNKNOWN'/u.test(settle)) out.push('(8/9) an attempt with no usage is not *_USAGE_UNKNOWN');
  const summary = sql(fnBody(world.migration, 'public.server_read_ai_usage_operations_summary_v1'));
  if (!/c\.call_state = 'PENDING' AND c\.started_at < clock_timestamp\(\) - interval '5 minutes'/u.test(summary)) out.push('(stale) a stale PENDING call is ignored');
  return out;
}

function boundaryViolations(world) {
  const out = [];
  const accounting = ts(world.accounting);
  const track = between(accounting, 'async track<T>(', 'private async settle(');
  const beginAt = track.indexOf('await this.ledger.begin(');
  const invokeAt = track.indexOf('value = await invoke();');
  if (beginAt < 0 || invokeAt < 0 || beginAt > invokeAt) out.push('(10) a provider call can start before its durable accounting intent');
  if ((track.match(/invoke\(\)/gu) ?? []).length !== 1) out.push('(25) a second, unaccounted provider path exists in the boundary');
  if (!/\} catch \{\s*this\.signal\('begin', 'failure'\);\s*throw new AiProviderCallAccountingUnavailableError\(\);\s*\}/u.test(track)) out.push('(25) an accounting failure lets the provider call proceed');
  if (!/if \(!attribution\) \{\s*this\.signal\('begin', 'unattributed'\);\s*throw new AiProviderCallAccountingUnavailableError\(\);\s*\}/u.test(track)) out.push('(25) an unattributed provider call is allowed');
  if (!/const callId = this\.newCallId\(\);/u.test(track) || /private (?:readonly )?callId|this\.callId\b/u.test(accounting)) out.push('(11) one call id is shared by several provider attempts');
  const clientsCode = ts(world.clients);
  // S8A-03 (D1): the DeepSeek wrapper is the only accounted transport; no other provider wrapper exists to compose.
  // RE-ANCHORED by S8B-04 CP2 (2026-11-02, D-S2): the streamed DeepSeek reply is the second DeepSeek wrapper, through the
  // same boundary (one accounted invoke per streamed attempt); its two exported types carry no transport.
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01: the OpenAI Responses create and stream are the third and fourth, through the same
  // boundary; exactly these four wrappers exist, each tracking inside the boundary.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05): the OpenAI Embeddings wrapper is the fifth, through
  // the same boundary (one accounted attempt per embeddings.create, its own family and operation).
  const WRAPPERS = ['accountedDeepSeekChatCompletionsClient', 'accountedDeepSeekStreamingChatCompletions', 'accountedOpenAIResponsesClient', 'accountedOpenAIResponsesStream', 'accountedOpenAIEmbeddingsClient'];
  const exportedFunctions = (clientsCode.match(/^export function (\w+)/gmu) ?? []).map((line) => line.replace('export function ', ''));
  const exportedOther = (clientsCode.match(/^export (?!function |interface )/gmu) ?? []).length;
  if (exportedFunctions.join(',') !== WRAPPERS.join(',') || exportedOther !== 0) out.push('(25) a transport wrapper beside the five exists');
  for (const wrapper of WRAPPERS) {
    const body = between(clientsCode, `export function ${wrapper}`, '\n}\n');
    if (!/accounting\.track\(/u.test(body)) out.push(`(25) ${wrapper} reaches the provider outside the boundary`);
  }
  const settle = sql(fnBody(world.migration, 'public.settle_ai_provider_call_v1'));
  if (!/IF c\.call_state <> 'PENDING' THEN\s+IF c\.settlement_digest = v_digest THEN/u.test(settle) || !/RAISE EXCEPTION 'AI_PROVIDER_CALL_SETTLEMENT_CONFLICT' USING ERRCODE = 'PT409';/u.test(settle)
    || !/FOR UPDATE;/u.test(settle)) {
    out.push('(12) a replayed or concurrent settlement can create a second charge');
  }
  const begin = sql(fnBody(world.migration, 'public.begin_ai_provider_call_v1'));
  if (!/RETURN QUERY SELECT 'ALREADY_BEGUN'::text, existing\.attempt_number; RETURN;/u.test(begin) || !/count\(\*\)::integer \+ 1 END INTO v_attempt/u.test(begin)) out.push('(11/12) begin is not idempotent per attempt, or retries are folded into one row');
  return out;
}

function privacyViolations(world) {
  const out = [];
  const migration = sql(world.migration);
  for (const table of AI_TABLES) {
    const body = tableBody(migration, table);
    if (!body) { out.push(`${table} is missing`); continue; }
    const columns = body.split('\n').map((line) => line.trim()).filter((line) => /^[a-z_]+ [a-z]/u.test(line) && !line.startsWith('CONSTRAINT') && !line.startsWith('PRIMARY'));
    for (const column of columns) {
      if (/^(?:\w*(?:prompt|response|content|transcript|message|statement|body|email|login|public_id|error|exception|raw|payload)\w*) /iu.test(column)) out.push(`(13/28) ${table} carries a content column: ${column}`);
      if (/\bjsonb?\b/u.test(column)) out.push(`(14) ${table} stores raw JSON: ${column}`);
    }
  }
  const ledger = ts(world.ledger);
  const keys = [...ledger.matchAll(/\b(p_\w+):/gu)].map((m) => m[1]).sort();
  // S8A-04 CP2 (0175): the Shared begin sends the same identities and names, with the World and the causing message in place
  // of the session and the turn — identities only.
  const allowed = ['p_call_id', 'p_call_id', 'p_call_id', 'p_feature_family', 'p_feature_family', 'p_operation', 'p_operation', 'p_outcome', 'p_output_received', 'p_processing_path', 'p_processing_path',
    'p_provider', 'p_provider', 'p_requested_model', 'p_requested_model', 'p_session_id', 'p_source_shared_material_id', 'p_source_turn_id', 'p_source_world_id', 'p_termination', 'p_usage',
    'p_usage_completeness', 'p_usage_source', 'p_user_id', 'p_user_id', 'p_user_id'].sort();
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214, 2026-12-05): an embedding settles through settle v2, which adds
  // p_usage_source - the fixed label PROVIDER_REPORTED, never content.
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (F-5, 0217, 2026-12-05): every settlement goes through settle v3, which adds
  // p_termination (one of eight fixed end labels) and p_output_received (a boolean) - how the attempt ended, never content.
  if (JSON.stringify(keys) !== JSON.stringify(allowed)) out.push(`(13/14/28) the ledger sends more than identities and normalized numbers: ${keys.join(',')}`);
  if (!/p_usage: record\.usage\.completeness === 'ABSENT' \? \{\} : \{ \.\.\.record\.usage\.quantities \},/u.test(ledger)) out.push('(14) the ledger sends something other than the normalized quantities');
  if (!/settle_ai_provider_call_v1\(\s*p_call_id uuid, p_user_id uuid, p_outcome text, p_usage_completeness text, p_usage jsonb\s*\)/u.test(migration)) out.push('(28) the settlement command accepts more than outcome and normalized usage');
  if (!/begin_ai_provider_call_v1\(\s*p_call_id uuid, p_user_id uuid, p_session_id uuid, p_source_turn_id uuid, p_provider text, p_requested_model text,\s*p_operation text, p_feature_family text, p_processing_path text\s*\)/u.test(migration)) out.push('(28) the begin command accepts more than identities');
  if (!/begin_ai_provider_call_v2\(\s*p_call_id uuid, p_user_id uuid, p_source_world_id uuid, p_source_shared_material_id uuid, p_provider text,\s*p_requested_model text, p_operation text, p_feature_family text, p_processing_path text\s*\)/u.test(sql(world.migration0175))) out.push('(28) the Shared begin command accepts more than identities');
  const accountingSource = ts(world.accounting);
  if (/output_text|\.content\b|messages|instructions|prompt/u.test(between(accountingSource, 'async track<T>(', 'private signal('))) out.push('(13) the boundary reads provider request or response content');
  return out;
}

function telemetryViolations(world) {
  const out = [];
  const telemetry = ts(world.telemetry);
  const methods = ['recordAiProviderCallAccounting(', 'recordAiProviderCallSettlement(', 'recordAiUsageOperationsState('].map((name) => between(telemetry, ` ${name}`, '});}'));
  for (const body of methods) {
    if (!body) { out.push('an AI usage telemetry method is missing'); continue; }
    const labels = [...body.matchAll(/\{([a-z_:,A-Z.?\s]+policy_version:AI_USAGE_POLICY_VERSION[^}]*)\}/gu)].map((m) => m[1]).join(',');
    if (/user|session|turn|call_?id|model|price|cost|amount/iu.test(labels)) out.push(`(15) a high-cardinality or private value is a telemetry label: ${labels}`);
  }
  return out;
}

// Independent review correction: the ledger's own health scan is fail-soft but never silent (PROD-OPS-01 posture).
function operationsScanViolations(world) {
  const out = [];
  const worker = ts(world.worker);
  const scan = between(worker, 'async runOnce(): Promise<void> {', 'private signal(');
  const signal = between(worker, 'private signal(', 'private quietly(');
  if (!scan || !signal) return ['the operations scan or its signal is missing'];
  for (const [, body] of scan.matchAll(/catch\b[^{]*\{([\s\S]*?)\n\s*\}/gu)) {
    if (!body.includes('this.signal(')) out.push('a failure of the operations scan is caught silently');
  }
  if (!/\} catch \(error\) \{\s*this\.signal\(classifyOperationalFailure\(error\) === 'TRANSPORT' \? 'transport_failure' : 'integrity_failure'\);\s*return;/u.test(scan)) out.push('a failed read / parse is not classified into transport_failure | integrity_failure');
  const read = scan.indexOf("rpc<unknown>('server_read_ai_usage_operations_summary_v1'");
  const parse = scan.indexOf('parseAiUsageOperationsSummary(');
  const judged = scan.indexOf('} catch (error) {');
  if (read < 0 || parse < 0 || judged < 0 || read > judged || parse > judged) out.push('the summary read + parse is not inside the classified judgement');
  const success = scan.indexOf("this.signal('success');");
  const gauges = scan.indexOf('recordAiUsageOperationsState(');
  if (success < 0 || success < judged || gauges < success) out.push('a successful scan does not emit success before its gauges');
  if (!/this\.quietly\(\(\) => \{\s*const t = this\.telemetry;/u.test(scan) || (scan.match(/this\.telemetry/gu) ?? []).length !== 1) out.push('the gauges reach telemetry outside the fail-soft wrapper');
  if (!/\): void \{\s*this\.quietly\(\(\) => this\.telemetry\.recordOperationalOutcome\('AI_USAGE_ACCOUNTING', 'operations_scan', outcome\)\);\s*\}\s*$/u.test(signal)) out.push('the operations outcome is not a fail-soft, closed AI_USAGE_ACCOUNTING / operations_scan signal');
  if (!/^private signal\(outcome: 'success' \| 'transport_failure' \| 'integrity_failure'\): void/u.test(signal)) out.push('the operations outcome is not a closed union');
  if (/this\.signal\([^;]*(?:\.message|String\(|error\.name|\.status|\.code|userId|sessionId|callId|model)/u.test(scan)) out.push('error text or an identifier reaches the operations signal');
  if (!ts(world.telemetry).includes("['AI_USAGE_ACCOUNTING',new Map([['operations_scan',new Set(['success',...OPERATION_FAILURES])]])],")) out.push('the finite operational registry does not admit exactly AI_USAGE_ACCOUNTING / operations_scan');
  return out;
}

function authorityViolations(world) {
  const out = [];
  const migration = sql(world.migration);
  const grants = [...migration.matchAll(/GRANT ([^;]+);/gu)].map((m) => m[1].replace(/\s+/gu, ' ').trim());
  const expected = `EXECUTE ON FUNCTION ${SERVICE_GRANTS.join(', ')} TO service_role`;
  if (grants.length !== 1 || grants[0] !== expected) out.push(`(18/19) the grant surface is not exactly the five service-role functions: ${grants.join(' | ')}`);
  if (!/REVOKE ALL ON TABLE public\.ai_provider_calls, public\.ai_provider_call_usage, public\.ai_price_cards,\s*public\.ai_cost_ratings, public\.ai_cost_rating_components, public\.ai_credit_policies, public\.ai_credit_ratings\s*FROM PUBLIC, anon, authenticated, service_role;/u.test(migration)) out.push('(18/19) an application role can read or write an accounting table');
  for (const table of AI_TABLES) if (!migration.includes(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`)) out.push(`${table} has no row-level security`);
  if (/CREATE POLICY/u.test(migration)) out.push('(18/19) a row-level policy opens an accounting table');
  const register = sql(fnBody(world.migration, 'public.register_ai_price_card_v1'));
  if (/SECURITY DEFINER/u.test(register)) out.push('(18) price-card registration runs with elevated rights for its caller');
  // (17) Identity from server authority only: each wrapper fixes its provider; the turn body carries content only.
  const clients = ts(world.clients);
  for (const provider of ['DEEPSEEK', 'OPENAI']) {
    if ((clients.match(new RegExp(`\\{ provider: '${provider}', requestedModel: modelOf\\(body\\), featureFamily \\}`, 'gu')) ?? []).length !== 2) out.push(`(17) the ${provider} identity is not fixed by its two server-side wrappers`);
  }
  if (/body\.provider|\bprovider:\s*\(?body/u.test(clients)) out.push('(17) the provider identity is read from a request body');
  if (!ts(world.conversationService).includes("const allowed = new Set(['content', 'idempotencyKey']);")) out.push('(17) a client turn body can carry provider or model identity');
  return out;
}

function deletionViolations(world) {
  const out = [];
  const migration = sql(world.migration);
  if (!/user_id uuid NOT NULL REFERENCES public\.users \(id\) ON DELETE CASCADE,/u.test(tableBody(migration, 'public.ai_provider_calls'))) out.push('(24) account deletion leaves cost rows linked to the account');
  for (const [table, ref] of [['public.ai_provider_call_usage', 'REFERENCES public.ai_provider_calls (id) ON DELETE CASCADE'], ['public.ai_cost_ratings', 'REFERENCES public.ai_provider_calls (id) ON DELETE CASCADE'],
    ['public.ai_cost_rating_components', 'REFERENCES public.ai_cost_ratings (id) ON DELETE CASCADE'], ['public.ai_credit_ratings', 'REFERENCES public.ai_cost_ratings (id) ON DELETE CASCADE']]) {
    if (!tableBody(migration, table).includes(ref)) out.push(`(24) ${table} can be orphaned by an erasure`);
  }
  for (const guard of ['public.guard_ai_provider_call_mutation_v1', 'public.reject_ai_accounting_fact_mutation_v1', 'public.guard_ai_cost_rating_mutation_v1']) {
    if (!/pg_catalog\.pg_trigger_depth\(\) > 1/u.test(fnBody(migration, guard))) out.push(`(24) ${guard} blocks the erasure's cascade`);
  }
  if (/session_id uuid REFERENCES|source_turn_id uuid REFERENCES/u.test(tableBody(migration, 'public.ai_provider_calls'))) out.push('(24) correlation identities hold the account\'s conversation rows');
  return out;
}

function prodSec02Violations(world) {
  const out = [];
  if (gitBlobId(world.migration0131) !== 'e5da1036c62487fd3aae6529f84de9c203c32d6e') out.push('(23) migration 0131 changed');
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221, Durable Semantic Recovery, 2026-12-05; a declared re-anchor; was:
  // 22873e1b58963ca5fff41df13ceed6698041239f): the file gains ONE additive, read-only accessor, heldForegroundTurnWorkLease,
  // which returns the id of the work lease the current scope already holds for a user turn (so the durable recovery can name
  // its own lease). The deadline, the admission, the scope, the guard and every existing export are byte-identical.
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 focused completion (P-2, 2026-12-18; a declared re-anchor, PR #436
  // "Targeted CI Correction"; was: 37feb34f088e534ae480a1ae361e1e15d1a15ef7): assertForegroundProviderBudget gains ONE
  // optional argument, reserveMs (default 0), so work that could not END inside the deadline is refused before it starts.
  // With 0 - every caller before P-2, both routers below included - the check is byte-for-byte the same; with more it only
  // refuses earlier, never later. The deadline, the admission, the scope, the guard and every other export are unchanged.
  if (gitBlobId(world.foreground) !== '8fe548a74816056ac853bcf1cd7c322c91cc1833') out.push('(23) the foreground deadline / work-lease scope changed');
  for (const key of ['deepseekRouter', 'openaiRouter']) {
    const code = world[key];
    const guardAt = code.indexOf('assertForegroundProviderBudget();');
    const callAt = code.search(/this\.client\.(?:responses|messages|chat\.completions)\.create\(/u);
    if (guardAt < 0 || callAt < 0 || guardAt > callAt) out.push(`(23) ${key} no longer checks the deadline before its provider call`);
  }
  for (const token of ['CU_SEGMENTATION_BINDING_FACTORY', 'FOCUS_RESOLUTION_BINDING_FACTORY', 'THREAD_ESTABLISHMENT_BINDING_FACTORY', 'THREAD_CONTINUITY_BINDING_FACTORY']) {
    if (!new RegExp(`provide: ${token}, useValue: guardForegroundBinding\\(`, 'u').test(ts(world.conversationModule))) out.push(`(23) ${token} lost its deadline guard`);
  }
  if (/conversation_turn_|begin_conversation_turn_work|TURN_ADMISSION/u.test(sql(world.migration))) out.push('(23) the accounting migration touches the PROD-SEC-02 admission or work bound');
  return out;
}

function simulatorViolations(world) {
  const out = [];
  const simulation = ts(world.simulation);
  const imports = [...simulation.matchAll(/from '([^']+)'/gu)].map((m) => m[1]).sort();
  if (JSON.stringify(imports) !== JSON.stringify(['./ai-usage.types', './exact-decimal'])) out.push(`(26) the simulator reaches beyond its pure inputs: ${imports.join(', ')}`);
  if (/fetch\(|\.rpc\(|process\.env|writeFile|balance|debit/iu.test(simulation)) out.push('(26) the simulator can touch a live balance, a database or the web');
  return out;
}

function attributionViolations(world) {
  const out = [];
  if (!/return runWithAiUsageAttribution\(\{ userId \}, \(\) =>\s*runForegroundTurnWork\(gate, foregroundTurnWorkDeadlineMs\(\), \(\) => this\.admitAndRunTurn\(/u.test(ts(world.conversationService))) out.push('the foreground request does not attribute its provider calls to the authenticated reader');
  // S8B-03 CP1: the committed Voice Note turn is charged to its owner the same way, in its own scope.
  if (!/return runWithAiUsageAttribution\(\{ userId \}, \(\) => runForegroundTurnWork\(gate, foregroundTurnWorkDeadlineMs\(\), async \(\) => \{\s*const turn = await this\.repository\.findTurn\(/u.test(ts(world.conversationService))) out.push('the committed voice-note turn does not attribute its provider calls to its owner');
  // S8B-05 CP2: the live call's REALTIME reply is charged to the call's owner, correlated with its Session and spoken turn.
  if (!/return runWithAiUsageAttribution\(\{ userId: request\.userId, sessionId: request\.sessionId, sourceTurnId: request\.userTurnId \}, \(\) => this\.replyOnce\(request\)\);/u.test(ts(world.liveCallReply))) out.push('the live call reply is not attributed to the call\'s owner and turn');
  // CALL-ATTR-01: each provisional attention evaluation is charged to the call connection's payer and Session, with no
  // source turn (provisional speech has none, and none is invented); each claimed call analysis item to the durable
  // claim's payer, Session and own committed turn.
  const attention = ts(world.attentionModule);
  if (!/evaluator: attributedEvaluator\(parts\.evaluator, channel\),/u.test(attention)
    || !/const attribution = \{ userId: channel\.userId, sessionId: channel\.sessionId \};\s*return \{ evaluate: \(input, signal\) => runWithAiUsageAttribution\(attribution, \(\) => evaluator\.evaluate\(input, signal\)\) \};/u.test(attention)) {
    out.push('the provisional attention evaluation is not attributed to the call connection\'s payer and Session alone');
  }
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 T6-B (migration 0226, the claim-fenced commit; declared): the attributed
  // establishment also carries the worker's claim token (the commit fence); the attribution itself is unchanged.
  if (!/return runWithAiUsageAttribution\(\{ userId: claim\.userId, sessionId, sourceTurnId: claim\.turnId \}, \(\) => this\.establishAttributed\(sessionId, claim, token\)\);/u.test(ts(world.callAnalysisWorker))) {
    out.push('the call analysis item is not attributed to its claim\'s payer, Session and turn');
  }
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Analysis Execution Architecture correction, Addendum A-4; declared):
  // the consumer's one dispatch call carries the frontier-final option for a NEVER frontier; both forms run inside the same
  // withPostResponseAiUsageAttribution(entry.envelope, ...) scope, so every post-response provider call stays attributed.
  if (!/withPostResponseAiUsageAttribution\(entry\.envelope, \(\) => final \? this\.dispatcher\.dispatch\(entry\.envelope, \{ frontierFinal: final \}\) : this\.dispatcher\.dispatch\(entry\.envelope\)\)/u.test(ts(world.consumer))) out.push('post-response provider calls are not attributed');
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05; the Product Owner's hybrid-retrieval directive, 2026-12-04): an index batch is charged to the
  // owner of the Readings it embeds, one person per call; the turn's meaning query runs inside the reply's own scope.
  if (!/runWithAiUsageAttribution\(\{ userId \}, \(\) => embedder\.embed\(items\.map\(\(item\) => item\.embedding_text\), \{ timeoutMs \}\)\)/u.test(ts(world.readingIndexWorker))) out.push('a Reading embedding batch is not attributed to the owner of its Readings');
  if (/runWithAiUsageAttribution|AsyncLocalStorage/u.test(ts(world.readingQueryEmbedding))) out.push('the meaning query opens its own attribution scope instead of the reply\'s');
  // S8A-04 CP1: the Shared semantic reading is charged to the sender the 0089 resolver names as the author of its message.
  // S8A-04 CP2 (0175): with the World and the causing message, for the reading and the placement alike.
  const pass = ts(world.sharedPlacePass);
  if (!/const scope: AiUsageAttribution = \{ userId: payer, sourceWorldId: worldId, sourceSharedMaterialId: request\.humanMaterialId\.toLowerCase\(\) \};/u.test(pass)
    || !/runWithAiUsageAttribution\(scope, \(\) => this\.interpreter\.read\(input, signal\)\)/u.test(pass)
    || !/runWithAiUsageAttribution\(scope, \(\) => this\.placer\.place\(placementInput\.input, signal\)\)/u.test(pass)
    || !/if \(trigger === undefined \|\| trigger\.kind !== 'HUMAN_TEXT' \|\| trigger\.author !== payer\) return refused\('SENDER_UNVERIFIED'\);/u.test(pass)) {
    out.push('the Shared semantic reading is not attributed to its verified sender');
  }
  // S8A-04 CP2: the Shared reply (and its recall) is charged to the requester, correlated with the World and its message.
  if (!/\{ userId: input\.requesterUserId, sourceWorldId: input\.source\.worldId, sourceSharedMaterialId: input\.source\.materialId \}/u.test(ts(world.sharedReplyGenerator))
    || !/runWithAiUsageAttribution\(attribution, async \(\) => \{/u.test(ts(world.sharedReplyGenerator))) out.push('the Shared reply is not attributed to its requester and message');
  if (!/return valid \? attributions\.run\(Object\.freeze\(\{ \.\.\.attribution \}\), work\) : attributions\.exit\(work\);/u.test(ts(world.attribution))) out.push('an invalid attribution is not fail-closed');
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// S8A-03 (D1 / F3 / SYNTHETIC_ONLY), re-anchored by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-04): exactly two selectable
// providers (GPT-6 Luna primary, DeepSeek retained), one explicit selection, no default, no fallback, both behind their
// SYNTHETIC_ONLY gates, reached only through the ONE role loader and the ONE structured-brain seam.
// ---------------------------------------------------------------------------------------------------------------
const AI_PATH_KEYS = ['clients', 'production', 'deepseekRouter', 'deepseekClient', 'deepseekBrain', 'openaiRouter', 'openaiClient', 'registry', 'brainProvider', 'brainSeam', 'brainFactory',
  'replyFactory', 'liveCallRouter', 'routerModule', 'healthProbe', 'conversationModule', 'focusBinding', 'threadBinding', 'continuityBinding', 'intentModule', 'associationModule',
  'candidateModule', 'understandingModule', 'sharedReadingModule', 'sharedMemoryModule', 'sharedJudgeModule', 'publicSemanticModule', 'publicReplyModule', 'attentionModule', ...ADAPTERS, ...CONFIGS,
  // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214, 2026-12-05): the Reading embedding paths.
  'readingEmbedder', 'openaiReadingEmbedder', 'readingIndexWorker', 'readingQueryEmbedding'];

function brainSelectionViolations(world) {
  const out = [];
  for (const key of AI_PATH_KEYS) {
    const code = ts(world[key]);
    if (FOREIGN_PROVIDER.test(code)) out.push(`(D1) ${key} reaches a provider other than the two selectable ones`);
    if (/\bfetch\(/u.test(code)) out.push(`(D1) ${key} opens a raw HTTP path beside the one client`);
    if (OPENAI_REACH.test(code) && !OPENAI_ALLOWED.has(key)) out.push(`(SEL) ${key} reaches OpenAI around the role loader and the factory`);
    if (DEEPSEEK_REACH.test(code) && !DEEPSEEK_ALLOWED.has(key)) out.push(`(SEL) ${key} reaches DeepSeek around the role loader and the factory`);
    // A model is a quoted literal; import paths and prompt-version names are not models.
    const models = [...code.matchAll(/['"`]((?:gpt|o[1-9]|deepseek|claude|gemini)-[\w.-]*)['"`]/gu)].map((m) => m[1]);
    if (models.some((model) => model !== 'gpt-6-luna' && model !== 'deepseek-flash')) out.push(`(SEL) ${key} names a model other than gpt-6-luna or deepseek-flash`);
  }
  // The ONE selection: exactly two cases, no default, no fallback; the reply router selects the same way.
  const provider = ts(world.brainProvider);
  const select = between(provider, 'export function selectBrainProvider(', '\n}\n');
  if (!provider.includes("export const BRAIN_PROVIDERS = ['OPENAI', 'DEEPSEEK'] as const;") || (select.match(/\bcase '/gu) ?? []).length !== 2
    || !/case 'openai': return 'OPENAI';\s*case 'deepseek': return 'DEEPSEEK';\s*default: throw new Error\('MODEL_PROVIDER must be openai or deepseek\.'\);/u.test(select)) {
    out.push('(SEL) the brain selection admits a third provider, a default or a fallback');
  }
  const identity = between(provider, 'export function loadBrainRoleIdentity(', '\n}\n');
  if (!identity.includes('assertOpenAILunaSelection(environment, role);') || !identity.includes('assertDeepSeekFlashSelection(environment, role);')) out.push('(SEL) a role lets an operator select another provider or model');
  const role = between(provider, 'export function loadBrainRole(', '\n}\n');
  if (/\?\?|\|\||catch|try/u.test(role)) out.push('(SEL) the role loader falls back between providers');
  const reply = between(ts(world.replyFactory), 'export function replyRouterFor(', '\n}\n');
  if (!/case 'OPENAI': return OpenAIModelRouter;\s*case 'DEEPSEEK': return DeepSeekModelRouter;/u.test(reply) || /default|\?\?|\|\|/u.test(reply)) out.push('(SEL) the reply router selection has a default or a fallback');
  const health = ts(world.healthProbe);
  if ((health.match(/\bcase '/gu) ?? []).length !== 2
    || !/case 'OPENAI': loadOpenAIModelRouterConfig\(environment\); return 'configured';\s*case 'DEEPSEEK': loadDeepSeekModelRouterConfig\(environment\); return 'configured';/u.test(health)) out.push('(D1) the health probe configures another provider, or stands one provider\'s configuration in for the other');
  // Each client module: one SDK client, fixed endpoint, fixed model, zero retries, no OpenAI organization headers.
  for (const [key, base, baseName, model] of [['deepseekClient', "export const DEEPSEEK_API_BASE_URL = 'https://api.deepseek.com';", 'DEEPSEEK_API_BASE_URL', "export const DEEPSEEK_FLASH_MODEL = 'deepseek-flash';"],
    ['openaiClient', "export const OPENAI_API_BASE_URL = 'https://api.openai.com/v1';", 'OPENAI_API_BASE_URL', "export const OPENAI_LUNA_MODEL = 'gpt-6-luna';"]]) {
    const client = ts(world[key]);
    if (!client.includes(base) || !client.includes(model)) out.push(`(D1) ${key}: the endpoint or the model is not a fixed constant`);
    const factory = between(client, key === 'openaiClient' ? 'export function createOpenAIClient(' : 'export function createDeepSeekClient(', '\n}\n');
    if (!factory.includes(`baseURL: ${baseName},`) || !/maxRetries: 0,/u.test(factory) || !/organization: null,\s*project: null,/u.test(factory)) out.push(`(D1) ${key}: the one client can leave its provider, retry silently, or forward organization headers`);
    if ((client.match(/new OpenAI\(/gu) ?? []).length !== 1) out.push(`(D1) ${key}: a second SDK client is constructed`);
  }
  // The registry resolves Luna only (no silent substitution of another paid OpenAI model).
  const registry = ts(world.registry);
  // The OpenAI profile and both resolvers name Luna only; the retained DeepSeek profile names deepseek-flash only.
  if ((registry.match(/model: OPENAI_LUNA_MODEL[,}]/gu) ?? []).length !== 4 || [...registry.matchAll(/model: '([^']+)'/gu)].some((m) => m[1] !== 'deepseek-flash')) out.push('(SEL) the registry can resolve a model other than gpt-6-luna');
  // The neutral seam: a refused credential and an exhausted balance are never "try later".
  const unavailable = between(ts(world.brainSeam), 'export function isBrainUnavailable(', '\n}\n');
  if (!unavailable.includes('if (value.status === 429) return !isBrainQuotaExhausted(error);') || !unavailable.includes('return value.status === 502 || value.status === 503 || value.status === 504;')
    || /401|403|insufficient_quota/u.test(unavailable)) out.push('(SEL) the seam classifies a refused credential or an exhausted balance as transient');
  return out;
}

function syntheticOnlyViolations(world) {
  const out = [];
  for (const [key, mode, modeName, gateName] of [['deepseekClient', "export const DEEPSEEK_SYNTHETIC_QUALIFICATION_MODE = 'SYNTHETIC_ONLY';", 'DEEPSEEK', 'requireDeepSeekQualification'],
    ['openaiClient', "export const OPENAI_SYNTHETIC_QUALIFICATION_MODE = 'SYNTHETIC_ONLY';", 'OPENAI', 'requireOpenAIQualification']]) {
    const client = ts(world[key]);
    if (!client.includes(mode)) out.push(`(QUAL) ${key}: the qualification mode is not SYNTHETIC_ONLY`);
    const gate = between(client, `export function ${gateName}(`, '\n}\n');
    if (!/if \(environment\.NODE_ENV === 'production'\) \{\s*throw new Error\(/u.test(gate)) out.push(`(QUAL) ${key}: the qualification gate admits a production process`);
    if (!new RegExp(`if \\(environment\\.${modeName}_QUALIFICATION_MODE\\?\\.trim\\(\\) !== ${modeName}_SYNTHETIC_QUALIFICATION_MODE\\) \\{\\s*throw new Error\\(`, 'u').test(gate)) out.push(`(QUAL) ${key}: the qualification gate admits an undeclared mode`);
    if (!/if \(!apiKey\) throw new Error\(/u.test(gate)) out.push(`(QUAL) ${key}: the qualification gate admits a missing key`);
  }
  // The ONE role loader passes the selected provider's gate and reads no key around it.
  const provider = ts(world.brainProvider);
  if (!provider.includes('apiKey: requireOpenAIQualification(environment, purpose),') || !provider.includes('apiKey: requireDeepSeekQualification(environment, purpose)')) out.push('(QUAL) the role loader skips a SYNTHETIC_ONLY qualification gate');
  if (/environment\.(?:OPENAI|DEEPSEEK)_API_KEY/u.test(provider)) out.push('(QUAL) the role loader reads a provider key around its gate');
  // Every role configuration reads its brain through the role loader, never a gate, a key, a provider or a model of its own.
  for (const key of ROLE_CONFIGS) {
    const config = ts(world[key]);
    if (!/\.\.\.loadBrainRole\(environment, '[A-Z_]+'\),/u.test(config)) out.push(`(QUAL) ${key} does not read its brain through the one role loader`);
    if (/_API_KEY|requireDeepSeekQualification|requireOpenAIQualification|assertDeepSeekFlashSelection|assertOpenAILunaSelection|model: |provider: '/u.test(config)) out.push(`(QUAL) ${key} reads a key, a gate, a provider or a model around the role loader`);
  }
  if (!/loadBrainRoleConfig\(environment, 'LIVE_ATTENTION', \{/u.test(ts(world.attentionAdapter)) || /_API_KEY|requireDeepSeekQualification|requireOpenAIQualification/u.test(ts(world.attentionAdapter))) out.push('(QUAL) the attention evaluator reads its brain around the role loader');
  // The two reply configurations pass their own provider's gate.
  for (const [key, gateName] of [['routerConfig', 'requireDeepSeekQualification'], ['openaiRouterConfig', 'requireOpenAIQualification']]) {
    const config = ts(world[key]);
    if ((config.match(new RegExp(`${gateName}\\(environment, '[^']+'\\)`, 'gu')) ?? []).length !== 2 || /environment\.(?:OPENAI|DEEPSEEK)_API_KEY/u.test(config)) out.push(`(QUAL) ${key} skips the SYNTHETIC_ONLY qualification gate`);
  }
  return out;
}

function structuredRequestViolations(world) {
  const out = [];
  // The retained DeepSeek JSON Output envelope is exactly S8A-03's (F3 / JSON).
  const client = ts(world.deepseekClient);
  const request = between(client, 'export function deepSeekJsonRequest(', '\n}\n');
  for (const field of ['model: DEEPSEEK_FLASH_MODEL,', "response_format: { type: 'json_object' },", "thinking: { type: 'disabled' },", 'max_tokens: input.maxTokens,', 'stream: false,']) {
    if (!request.includes(field)) out.push(`(F3) the structured request lost ${field}`);
  }
  if (!/\$\{input\.instructions\}\\n\\n\$\{DEEPSEEK_JSON_OUTPUT_INSTRUCTION\}\\n\$\{JSON\.stringify\(input\.schema\)\}/u.test(request) || /tools|tool_choice|user:/u.test(request)) out.push('(JSON) the system message is not instructions + JSON Output instruction + schema, or the request carries more');
  if (!/'Respond with exactly one json object/u.test(client)) out.push('(JSON) the JSON Output instruction lost the required word json');
  const content = between(client, 'export function deepSeekJsonContent(', '\n}\n');
  if (!/response\?\.choices\?\.length === 1/u.test(content) || !/choice\?\.finish_reason === 'stop' && typeof content === 'string' && content\.trim\(\)\.length > 0 \? content : undefined/u.test(content)
    || !/if \(choice\?\.finish_reason === 'insufficient_system_resource'\) throw new DeepSeekUnavailableError\(\);/u.test(content)) {
    out.push('(JSON) a truncated, empty, multi-choice or resource-starved completion can be parsed as an answer');
  }
  const deepseekBrain = ts(world.deepseekBrain);
  if (!deepseekBrain.includes('client.chat.completions.create(deepSeekJsonRequest(request), options)') || !deepseekBrain.includes('content: deepSeekJsonContent(response)')) out.push('(JSON) the DeepSeek structured transport bypasses the shared request or completion envelope');
  // The OpenAI structured request: strict JSON Schema, one effort, stateless, no tools, no end-user identifier.
  const openai = ts(world.openaiClient);
  const structured = between(openai, 'export function openAIStructuredRequest(', '\n}\n');
  for (const field of ['model: role.model,', 'instructions: input.instructions,', "input: [{ role: 'user', content: input.data }],", 'max_output_tokens: openAIMaxOutputTokens(input.maxTokens, role.reasoningEffort),',
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-12, 2026-12-05): the strict form of the role's own schema
    // (every property required, optional ones nullable) - OpenAI rejected five roles' schemas with HTTP 400 otherwise.
    'reasoning: { effort: role.reasoningEffort },', "text: { format: { type: 'json_schema', name: role.schemaName, schema: openAIStrictSchema(input.schema) as Record<string, unknown>, strict: true } },", 'store: false,']) {
    if (!structured.includes(field)) out.push(`(STRUCTURED) the OpenAI structured request lost ${field}`);
  }
  if (/tools|tool_choice|previous_response_id|safety_identifier|\buser:|summary/u.test(structured)) out.push('(STRUCTURED) the OpenAI structured request carries more than the schema answer');
  const answer = between(openai, 'export function openAIResponseContent(', '\n}\n');
  if (!answer.includes("if (response?.status === 'failed') throw new BrainUnavailableError(") || !answer.includes("return response?.status === 'completed' && typeof content === 'string' && content.trim().length > 0 ? content : undefined;")) {
    out.push('(STRUCTURED) an incomplete, failed or empty OpenAI response can be parsed as an answer');
  }
  const openaiBrain = between(openai, 'export function openAIStructuredBrain(', '\n}\n');
  if (!openaiBrain.includes('client.responses.create(openAIStructuredRequest(request, role), options)') || !openaiBrain.includes('content: restoreOpenAIOptional(openAIResponseContent(response), request.schema)')) out.push('(STRUCTURED) the OpenAI structured transport bypasses the shared request or answer reader');
  // Every adapter: one neutral request, bounded, retry-free, abortable; unavailability classified by the seam; no provider wire.
  for (const key of ADAPTERS) {
    const adapter = ts(world[key]);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 Steps 2 and 3 (the Product Owner's implementation authorization, 2026-12-23; declared): the interpretation
    // adapter sends either of its two requests through one `ask`, still the seam's own request type and the same bounded call.
    const seam = key === 'interpretationAdapter' ? /async ask<[^>]*>\(request: StructuredBrainRequest\)[\s\S]*?this\.client\.complete\(\s*request,/u : /this\.client\.complete\(\s*\{/u;
    if (!seam.test(adapter)) out.push(`(STRUCTURED) ${key} bypasses the structured-brain seam`);
    if (!/\{ timeout: this\.config\.timeoutMs, maxRetries: 0, signal: controller\.signal \}/u.test(adapter)) out.push(`(STRUCTURED) ${key} lost its bounded, retry-free, abortable call`);
    if (/chat\.completions|responses\.create|deepSeekJson|openAIStructured|openAIResponse|\.choices\b|output_text|finish_reason/u.test(adapter)) out.push(`(STRUCTURED) ${key} reaches a provider wire beside the seam`);
    // INTEL-LIVE-01 CP1: the attention port answers a closed result and never throws (the lane is off the voice path); its
    // classification of unavailability is the overloaded flag of PROVIDER_FAILED, which drives the lane's DEGRADED state.
    const classifies = key === 'attentionAdapter'
      ? /return \{ kind: 'PROVIDER_FAILED', usage, providerMs, overloaded: isBrainUnavailable\(error\) \};/u.test(adapter)
      : /if \(isBrainUnavailable\(error\)\) throw new \w+Error\('UNAVAILABLE'\);/u.test(adapter);
    if (!classifies) out.push(`(STRUCTURED) ${key} no longer classifies unavailability through the seam`);
  }
  return out;
}

const DETECTORS = { brainSelectionViolations, syntheticOnlyViolations, structuredRequestViolations, censusViolations, creditViolations, pricingViolations, arithmeticViolations, unknownViolations, boundaryViolations, privacyViolations, telemetryViolations, operationsScanViolations, authorityViolations, deletionViolations, prodSec02Violations, simulatorViolations, attributionViolations };

// ---------------------------------------------------------------------------------------------------------------
// The shipped tree.
// ---------------------------------------------------------------------------------------------------------------
test('0135 directly follows 0134, is the only 0135, and is forward-only', () => {
  const names = readdirSync(new URL('database/migrations/', rootUrl)).filter((name) => name.endsWith('.sql')).sort();
  assert.equal(names[names.indexOf('0134_understanding_integrity_v1.sql') + 1], '0135_ai_usage_cost_credit_ledger_v1.sql');
  assert.equal(names.filter((name) => name.startsWith('0135_')).length, 1);
  assert.match(src.migration, /^-- AI-COST-01/u);
  assert.match(src.migration, /^BEGIN;$/mu);
  assert.match(src.migration, /COMMIT;\s*$/u);
  assert.doesNotMatch(sql(src.migration), /CREATE OR REPLACE|ALTER TABLE public\.(?!ai_)|DROP /u, 'nothing earlier is redefined or dropped');
});

test('the provider-call census is complete: every production provider transport is listed, and the frozen adapters are byte-identical', () => {
  const production = listFiles(join(rootPath, 'apps/api/src'))
    .map((file) => file.slice(rootPath.length).replace(/\\/gu, '/').replace(/^\//u, ''))
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .filter((file) => PROVIDER_TRANSPORT.test(ts(read(file))));
  assert.deepEqual(production.sort(), CENSUS.map((entry) => entry.transport).sort(), 'no production provider transport exists outside the census');
  for (const entry of CENSUS.filter((e) => e.family)) assert.ok(read(entry.transport).includes(entry.call ?? PROVIDER_CALL[entry.provider]), `${entry.transport} is a ${entry.provider} transport`);
  for (const entry of ADAPTER_CENSUS) {
    if (entry.frozen) assert.equal(gitBlobId(src[entry.key]), entry.frozen, `${FILES[entry.key]} is unchanged`);
    assert.doesNotMatch(ts(src[entry.key]), PROVIDER_TRANSPORT, `${FILES[entry.key]} is provider-neutral`);
  }
  // Health probes reach no provider; the operator-only evaluation harness is not production and is not imported by it.
  for (const file of listFiles(join(rootPath, 'apps/api/src/health'))) assert.doesNotMatch(read(file.slice(rootPath.length).replace(/\\/gu, '/').replace(/^\//u, '')), PROVIDER_TRANSPORT);
  const importsBrainEval = listFiles(join(rootPath, 'apps/api/src')).map((file) => file.slice(rootPath.length).replace(/\\/gu, '/').replace(/^\//u, ''))
    .filter((file) => !file.includes('/brain-eval/') && /from '[^']*brain-eval/u.test(read(file)));
  assert.deepEqual(importsBrainEval, [], 'nothing in production imports the evaluation harness');
  assert.deepEqual(censusViolations(src), []);
});

test('CROSS-TOPIC-KNOWLEDGE-LINKS-01: exactly two providers; no production file reaches Anthropic or Gemini, and none reaches OpenAI or DeepSeek around the seam', () => {
  const production = listFiles(join(rootPath, 'apps/api/src'))
    .map((file) => file.slice(rootPath.length).replace(/\\/gu, '/').replace(/^\//u, ''))
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.includes('/brain-eval/'));
  assert.deepEqual(production.filter((file) => FOREIGN_PROVIDER.test(ts(read(file)))), []);
  assert.deepEqual(production.filter((file) => /\/providers\/(?:anthropic|gemini)\//u.test(file) || /\/(?:gemini|claude)-[\w.-]+\.ts$/u.test(file)), [], 'no Anthropic / Gemini adapter file remains');
  // Outside the provider paths, the one selection, the accounting wrappers and the health probe, nothing names a provider:
  // the fourteen adapters, their configurations, their compositions and the application know only the seam.
  const reachAllowed = new Set([...OPENAI_ALLOWED, ...DEEPSEEK_ALLOWED].map((key) => FILES[key]));
  assert.deepEqual(production.filter((file) => !reachAllowed.has(file) && (OPENAI_REACH.test(ts(read(file))) || DEEPSEEK_REACH.test(ts(read(file))))), [], 'no production file reaches a provider around the seam');
  // The historical bake-off harness keeps its recorded artifacts and labels, but reaches no router and no provider path.
  const harness = listFiles(join(rootPath, 'apps/api/src/brain-eval')).map((file) => file.slice(rootPath.length).replace(/\\/gu, '/').replace(/^\//u, ''))
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'));
  assert.deepEqual(harness.filter((file) => /OpenAIModelRouter|ClaudeModelRouter|DeepSeekModelRouter|providers\/(?:openai|anthropic|deepseek)\//u.test(read(file))), []);
  const apiPackage = JSON.parse(read('apps/api/package.json'));
  assert.equal(apiPackage.dependencies?.['@anthropic-ai/sdk'], undefined, 'the Anthropic SDK is no longer a dependency');
  assert.ok('openai' in apiPackage.dependencies, 'the one SDK (OpenAI-format; GPT-6 Luna and DeepSeek alike)');
  const rootPackage = JSON.parse(read('package.json'));
  for (const script of ['verify:openai:smoke', 'verify:claude:smoke', 'eval:brain:run']) assert.equal(rootPackage.scripts[script], undefined, `${script} is removed`);
});

test('the shipped tree is clean under every detector', () => {
  for (const [name, detector] of Object.entries(DETECTORS)) assert.deepEqual(detector(src), [], name);
});

// ---------------------------------------------------------------------------------------------------------------
// The planted defects of §21. Each must be caught by its named detector.
// ---------------------------------------------------------------------------------------------------------------
const PLANTED = [
  ['1 Credits equated to tokens', 'creditViolations', () => plant('simulation', "credits: creditsForRatedCost(ratedCost, policy) }", "credits: String(breakdown.reduce((total, item) => total + item.quantity, 0)) }")],
  ['1b the Credit formula is not a function of rated cost', 'creditViolations', () => plant('migration', 'v_raw := p_rated_amount * p_credits_per_cost_unit;', 'v_raw := p_credits_per_cost_unit;')],
  ['2 Credits equated directly to USD', 'creditViolations', () => plant('types', "export const CREDIT_POLICY_NOT_ACTIVATED = 'CREDIT_POLICY_NOT_ACTIVATED';", "export const CREDIT_POLICY_NOT_ACTIVATED = 'CREDIT_POLICY_NOT_ACTIVATED';\nexport const CREDITS_PER_USD = 'USD';")],
  ['3 hard-coded provider pricing (migration)', 'pricingViolations', () => plant('migration', '-- 6. Integrity triggers.', "INSERT INTO public.ai_price_cards (card_class) VALUES ('PRODUCTION');\n-- 6. Integrity triggers.")],
  ['3b hard-coded provider pricing (code)', 'pricingViolations', () => plant('simulation', 'const BASIS_EXPONENT', "const DEFAULT_PRICE = { unitPrice: '0.15' };\nconst BASIS_EXPONENT")],
  ['4 a price update rewrites old cost', 'pricingViolations', () => plant('migration', "RAISE EXCEPTION 'AI_PRICE_CARD_WINDOW_IN_USE' USING ERRCODE = '55000';", 'NULL;')],
  ['4b price-card mismatch uses today\'s price', 'pricingViolations', () => plant('migration', 'AND q.usage_kind = u.usage_kind AND q.effective_from <= c.started_at\n           AND (q.effective_to IS NULL OR c.started_at < q.effective_to)) p ON true', 'AND q.usage_kind = u.usage_kind AND q.effective_from <= clock_timestamp()\n           AND (q.effective_to IS NULL OR clock_timestamp() < q.effective_to)) p ON true')],
  ['5 JS float used for money', 'arithmeticViolations', () => plant('simulation', 'return shiftExact(multiplyExact(exactInteger(quantity), parseExactDecimal(unitPrice)), exponent);', 'return parseExactDecimal(String(quantity * Number(unitPrice) / 1_000_000));')],
  ['6 missing usage treated as zero', 'unknownViolations', () => plant('normalization', 'const input = count(usage.input_tokens);', 'const input = count(usage.input_tokens) ?? 0;')],
  ['6b missing cache fields assumed uncached', 'unknownViolations', () => plant('normalization', 'const cacheWrite = count(details?.cache_write_tokens);', 'const cacheWrite = count(details?.cache_write_tokens) ?? 0;')],
  ['6c the DeepSeek router fabricates zero tokens', 'unknownViolations', () => plant('deepseekRouter', 'inputTokens: response.usage?.prompt_tokens ?? null,', 'inputTokens: response.usage?.prompt_tokens ?? 0,')],
  ['6d the OpenAI router fabricates zero tokens', 'unknownViolations', () => plant('openaiRouter', 'return { inputTokens: count(usage?.input_tokens), outputTokens: count(usage?.output_tokens) };', 'return { inputTokens: count(usage?.input_tokens) ?? 0, outputTokens: count(usage?.output_tokens) };')],
  ['7 missing rate treated as zero', 'unknownViolations', () => plant('migration', "IF v_unpriced > 0 THEN\n      v_state := 'UNPRICED'; v_reason := 'NO_EFFECTIVE_PRICE_CARD';", "IF false THEN\n      v_state := 'UNPRICED'; v_reason := 'NO_EFFECTIVE_PRICE_CARD';")],
  ['8 success without usage treated as free', 'unknownViolations', () => plant('accounting', '} catch {\n      usage = ABSENT_AI_USAGE;\n    }', "} catch {\n      usage = { completeness: 'COMPLETE', quantities: {} };\n    }")],
  ['9 failure treated as free without evidence', 'unknownViolations', () => plant('accounting', "await settle('FAILED', ABSENT_AI_USAGE, {", "await settle('FAILED', { completeness: 'COMPLETE', quantities: { INPUT_TOKEN: 0, OUTPUT_TOKEN: 0 } }, {")],
  ['10 provider call starts before durable intent', 'boundaryViolations', () => plant('accounting', 'const correlation = shared ? undefined : safely(this.correlation);', 'const early = await invoke();\n    void early;\n    const correlation = shared ? undefined : safely(this.correlation);')],
  ['11 a retry shares one call id', 'boundaryViolations', () => plant('accounting', 'const callId = this.newCallId();', 'const callId = this.callId;')],
  ['12 a replay creates a duplicate charge', 'boundaryViolations', () => plant('migration', "RAISE EXCEPTION 'AI_PROVIDER_CALL_SETTLEMENT_CONFLICT' USING ERRCODE = 'PT409';", 'NULL;')],
  ['13 user content stored in the cost ledger', 'privacyViolations', () => plant('migration', '  source_turn_id uuid,\n  provider text NOT NULL,', '  source_turn_id uuid,\n  prompt_text text,\n  provider text NOT NULL,')],
  ['14 raw provider JSON stored as accounting authority', 'privacyViolations', () => plant('migration', '  quantity bigint NOT NULL,\n  PRIMARY KEY (provider_call_id, usage_kind),', '  quantity bigint NOT NULL,\n  provider_usage jsonb,\n  PRIMARY KEY (provider_call_id, usage_kind),')],
  ['14b the ledger sends the raw response', 'privacyViolations', () => plant('ledger', 'p_outcome: record.outcome,', 'p_outcome: record.outcome,\n      p_raw_response: record,')],
  ['15 user id emitted as a telemetry label', 'telemetryViolations', () => plant('telemetry', "this.aiUsageAccounting.add?.(1,{stage,outcome,policy_version:AI_USAGE_POLICY_VERSION});", "this.aiUsageAccounting.add?.(1,{stage,outcome,user_id:stage,policy_version:AI_USAGE_POLICY_VERSION});")],
  ['16 price-card intervals overlap', 'pricingViolations', () => plant('migration', "RAISE EXCEPTION 'AI_PRICE_CARD_OVERLAP' USING ERRCODE = '23P01';", 'NULL;')],
  ['17 provider identity supplied by a client body (DeepSeek)', 'authorityViolations', () => plant('clients', "{ provider: 'DEEPSEEK', requestedModel: modelOf(body), featureFamily }", "{ provider: (body as { provider: 'DEEPSEEK' }).provider, requestedModel: modelOf(body), featureFamily }")],
  ['17a provider identity supplied by a client body (OpenAI)', 'authorityViolations', () => plant('clients', "{ provider: 'OPENAI', requestedModel: modelOf(body), featureFamily }", "{ provider: (body as { provider: 'OPENAI' }).provider, requestedModel: modelOf(body), featureFamily }")],
  ['17b the turn body may carry a model', 'authorityViolations', () => plant('conversationService', "const allowed = new Set(['content', 'idempotencyKey']);", "const allowed = new Set(['content', 'idempotencyKey', 'model']);")],
  ['18 an authenticated client can modify price cards', 'authorityViolations', () => plant('migration', '\nCOMMIT;', '\nGRANT EXECUTE ON FUNCTION public.register_ai_price_card_v1(text, text, text, text, text, numeric, bigint, text, timestamptz, text) TO authenticated;\nCOMMIT;')],
  ['19 an authenticated client can write provider usage', 'authorityViolations', () => plant('migration', '\nCOMMIT;', '\nGRANT EXECUTE ON FUNCTION public.settle_ai_provider_call_v1(uuid, uuid, text, text, jsonb) TO authenticated;\nCOMMIT;')],
  ['20 a Credit Policy can be activated without a Product-authorized path', 'creditViolations', () => plant('migration', "CHECK (lifecycle IN ('DRAFT'))", "CHECK (lifecycle IN ('DRAFT', 'ACTIVE'))")],
  ['21 a production fake / test price card is active', 'pricingViolations', () => plant('migration', "  CONSTRAINT ai_price_cards_test_isolation_check CHECK ((card_class = 'TEST_ONLY') = (provider = 'TEST_PROVIDER')),\n", '')],
  ['22 no policy turns into zero Credits', 'creditViolations', () => plant('simulation', "!policy\n    ? { state: 'CREDIT_POLICY_NOT_SUPPLIED' }", "!policy\n    ? { state: 'SIMULATED', policyKey: '', policyVersion: 0, credits: '0' }")],
  ['23 PROD-SEC-02 limits weakened', 'prodSec02Violations', () => plant('migration0131', 'SELECT 1, 2, interval', 'SELECT 9, 9, interval')],
  ['23b the DeepSeek reply router loses its deadline guard', 'prodSec02Violations', () => plant('deepseekRouter', '    assertForegroundProviderBudget();\n', '\n')],
  ['23c the OpenAI reply router loses its deadline guard', 'prodSec02Violations', () => plant('openaiRouter', '    assertForegroundProviderBudget();\n', '\n')],
  ['24 account deletion leaves directly linked orphan cost rows', 'deletionViolations', () => plant('migration', 'user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,', 'user_id uuid NOT NULL,')],
  ['24b an accounting guard blocks the erasure cascade', 'deletionViolations', () => plant('migration', "  IF TG_OP = 'DELETE' AND pg_catalog.pg_trigger_depth() > 1 THEN RETURN OLD; END IF;\n", '')],
  ['25 an accounting failure silently allows untracked provider calls', 'boundaryViolations', () => plant('accounting', "      this.signal('begin', 'failure');\n      throw new AiProviderCallAccountingUnavailableError();", "      this.signal('begin', 'failure');\n      return invoke();")],
  ['25b an unattributed call proceeds', 'boundaryViolations', () => plant('accounting', "      this.signal('begin', 'unattributed');\n      throw new AiProviderCallAccountingUnavailableError();", "      this.signal('begin', 'unattributed');\n      return invoke();")],
  ['26 the simulator mutates a live balance', 'simulatorViolations', () => plant('simulation', "} from './exact-decimal';", "} from './exact-decimal';\nimport { SupabaseAiProviderCallLedger } from './ai-provider-call-ledger.repository';")],
  ['27 historical Credit ratings rewritten after a policy change', 'creditViolations', () => plant('migration', 'CREATE TRIGGER reject_ai_credit_rating_mutation_v1 BEFORE UPDATE OR DELETE ON public.ai_credit_ratings', 'CREATE TRIGGER reject_ai_credit_rating_mutation_v1 BEFORE DELETE ON public.ai_credit_ratings')],
  ['28 the cost ledger accepts prompt / response text', 'privacyViolations', () => plant('migration', 'p_call_id uuid, p_user_id uuid, p_outcome text, p_usage_completeness text, p_usage jsonb\n)', 'p_call_id uuid, p_user_id uuid, p_outcome text, p_usage_completeness text, p_usage jsonb, p_response_text text\n)')],
  ['census: a new production provider path bypasses the boundary', 'censusViolations', () => plant('associationModule', "createStructuredBrain('HYPOTHESIS_EVIDENCE_ASSOCIATION', config, 'HYPOTHESIS_EVIDENCE_ASSOCIATION', productionAiProviderCallAccounting())", 'deepSeekStructuredBrain(createDeepSeekClient(config))')],
  ['census: the structured-brain factory hands the raw OpenAI client', 'censusViolations', () => plant('brainFactory', 'accountedOpenAIResponsesClient(createOpenAIClient(config), featureFamily, accounting)', 'createOpenAIClient(config)')],
  ['census: the structured-brain factory hands the raw DeepSeek client', 'censusViolations', () => plant('brainFactory', 'accountedDeepSeekChatCompletionsClient(createDeepSeekClient(config), featureFamily, accounting)', 'createDeepSeekClient(config)')],
  ['census: a binding makes its accounting optional', 'censusViolations', () => plant('focusBinding', 'accounting: AiProviderCallAccounting,', 'accounting?: AiProviderCallAccounting,')],
  ['census: an adapter regains an unaccounted factory', 'censusViolations', () => plant('cuAdapter', 'export class BrainCuSegmentationProvider implements CuSegmentationProvider {', 'export class BrainCuSegmentationProvider implements CuSegmentationProvider {\n  static fromEnvironment(): void {}')],
  ['census: a fifth accounted transport wrapper returns', 'boundaryViolations', () => plant('clients', 'export function accountedDeepSeekChatCompletionsClient', 'export function accountedAnthropicMessagesClient(): void {}\nexport function accountedDeepSeekChatCompletionsClient')],
  ['census: the streamed DeepSeek wrapper reaches the provider outside the boundary', 'boundaryViolations', () => plant('clients', "    return accounting.track(\n      { provider: 'DEEPSEEK', requestedModel: modelOf(body), featureFamily },\n      async (): Promise<DeepSeekStreamedCompletion> => {", "    return untracked(\n      { provider: 'DEEPSEEK', requestedModel: modelOf(body), featureFamily },\n      async (): Promise<DeepSeekStreamedCompletion> => {")],
  ['census: the streamed OpenAI wrapper reaches the provider outside the boundary', 'boundaryViolations', () => plant('clients', "    return accounting.track(\n      { provider: 'OPENAI', requestedModel: modelOf(body), featureFamily },\n      async (): Promise<OpenAIStreamedResponse> => {", "    return untracked(\n      { provider: 'OPENAI', requestedModel: modelOf(body), featureFamily },\n      async (): Promise<OpenAIStreamedResponse> => {")],
  ['SEL: a third provider is selectable', 'brainSelectionViolations', () => plant('brainProvider', "case 'deepseek': return 'DEEPSEEK';", "case 'deepseek': return 'DEEPSEEK';\n    case 'anthropic': return 'DEEPSEEK';")],
  ['SEL: no selection falls back to DeepSeek', 'brainSelectionViolations', () => plant('brainProvider', "default: throw new Error('MODEL_PROVIDER must be openai or deepseek.');", "default: return 'DEEPSEEK';")],
  ['SEL: the reply router falls back instead of refusing', 'brainSelectionViolations', () => plant('replyFactory', "case 'DEEPSEEK': return DeepSeekModelRouter;", "case 'DEEPSEEK': return DeepSeekModelRouter;\n    default: return DeepSeekModelRouter;")],
  ['SEL: the application router bypasses the one selection', 'censusViolations', () => plant('routerModule', 'return replyRouterFor(environment).fromEnvironment(telemetry, productionAiProviderCallAccounting());', 'return DeepSeekModelRouter.fromEnvironment(telemetry, productionAiProviderCallAccounting());')],
  ['SEL: a hidden fallback reads the other provider\'s key', 'syntheticOnlyViolations', () => plant('brainProvider', 'apiKey: requireOpenAIQualification(environment, purpose),', 'apiKey: requireOpenAIQualification(environment, purpose) || environment.DEEPSEEK_API_KEY,')],
  ['SEL: a role reaches OpenAI around the role loader', 'brainSelectionViolations', () => plant('focusConfig', "...loadBrainRole(environment, 'FOCUS_RESOLUTION'),", "...loadBrainRole(environment, 'FOCUS_RESOLUTION'), apiKey: environment.OPENAI_API_KEY ?? '',")],
  ['SEL: a role lets the operator select another provider or model', 'brainSelectionViolations', () => plant('brainProvider', '    assertOpenAILunaSelection(environment, role);\n', '')],
  ['SEL: another paid OpenAI model is substituted', 'brainSelectionViolations', () => plant('registry', "  FAST: { model: OPENAI_LUNA_MODEL, reasoningEffort: 'low' },", "  FAST: { model: 'gpt-5-mini', reasoningEffort: 'low' },")],
  ['SEL: the health probe stands one provider\'s configuration in for the other', 'brainSelectionViolations', () => plant('healthProbe', "case 'OPENAI': loadOpenAIModelRouterConfig(environment); return 'configured';", "case 'OPENAI': loadDeepSeekModelRouterConfig(environment); return 'configured';")],
  ['SEL: an exhausted balance is classified as transient', 'brainSelectionViolations', () => plant('brainSeam', 'if (value.status === 429) return !isBrainQuotaExhausted(error);', 'if (value.status === 429) return true;')],
  ['SEL: a refused credential is classified as transient', 'brainSelectionViolations', () => plant('brainSeam', 'return value.status === 502 || value.status === 503 || value.status === 504;', 'return value.status === 401 || value.status === 502 || value.status === 503 || value.status === 504;')],
  ['D1: an adapter calls Gemini over raw HTTP', 'brainSelectionViolations', () => plant('candidateAdapter', 'const MAX_RESPONSE_CHARACTERS = 1_000_000;', "const MAX_RESPONSE_CHARACTERS = 1_000_000;\nvoid fetch('https://generativelanguage.googleapis.com/v1beta/models');")],
  ['D1: the DeepSeek client is pointed away from DeepSeek', 'brainSelectionViolations', () => plant('deepseekClient', '    baseURL: DEEPSEEK_API_BASE_URL,', '    baseURL: process.env.OPENAI_BASE_URL,')],
  ['D1: the DeepSeek client retries silently', 'brainSelectionViolations', () => plant('deepseekClient', '    maxRetries: 0,\n    timeout: config.timeoutMs,', '    maxRetries: 2,\n    timeout: config.timeoutMs,')],
  ['D1: the OpenAI client is pointed away from OpenAI', 'brainSelectionViolations', () => plant('openaiClient', '    baseURL: OPENAI_API_BASE_URL,', '    baseURL: process.env.OPENAI_BASE_URL,')],
  ['D1: the OpenAI client retries silently', 'brainSelectionViolations', () => plant('openaiClient', '    maxRetries: 0,\n    timeout: config.timeoutMs,', '    maxRetries: 2,\n    timeout: config.timeoutMs,')],
  ['QUAL: an adapter config skips the role loader and reads the key', 'syntheticOnlyViolations', () => plant('associationConfig', "...loadBrainRole(environment, 'HYPOTHESIS_EVIDENCE_ASSOCIATION'), timeoutMs, maxOutputTokens,", "provider: 'DEEPSEEK' as const, apiKey: environment.DEEPSEEK_API_KEY ?? '', model: 'deepseek-flash' as const, reasoningEffort: 'none' as const, maxRetries: 0 as const, timeoutMs, maxOutputTokens,")],
  ['QUAL: the DeepSeek gate admits a production process', 'syntheticOnlyViolations', () => plant('deepseekClient', "  if (environment.NODE_ENV === 'production') {\n    throw new Error('DeepSeek is qualification-only and cannot be selected in production.');\n  }\n", '')],
  ['QUAL: the DeepSeek gate admits an undeclared mode', 'syntheticOnlyViolations', () => plant('deepseekClient', 'if (environment.DEEPSEEK_QUALIFICATION_MODE?.trim() !== DEEPSEEK_SYNTHETIC_QUALIFICATION_MODE) {', 'if (false) {')],
  ['QUAL: the OpenAI gate admits a production process', 'syntheticOnlyViolations', () => plant('openaiClient', "  if (environment.NODE_ENV === 'production') {\n    throw new Error('OpenAI is qualification-only and cannot be selected in production.');\n  }\n", '')],
  ['QUAL: the OpenAI gate admits an undeclared mode', 'syntheticOnlyViolations', () => plant('openaiClient', 'if (environment.OPENAI_QUALIFICATION_MODE?.trim() !== OPENAI_SYNTHETIC_QUALIFICATION_MODE) {', 'if (false) {')],
  ['F3: thinking is enabled for the structured functions', 'structuredRequestViolations', () => plant('deepseekClient', "    thinking: { type: 'disabled' },\n    max_tokens: input.maxTokens,", "    thinking: { type: 'enabled' },\n    max_tokens: input.maxTokens,")],
  ['JSON: the request leaves JSON Output', 'structuredRequestViolations', () => plant('deepseekClient', "    response_format: { type: 'json_object' },\n    thinking:", "    response_format: { type: 'text' },\n    thinking:")],
  ['JSON: the schema leaves the system message', 'structuredRequestViolations', () => plant('deepseekClient', '${input.instructions}\\n\\n${DEEPSEEK_JSON_OUTPUT_INSTRUCTION}\\n${JSON.stringify(input.schema)}', '${input.instructions}')],
  ['JSON: a truncated completion is parsed as an answer', 'structuredRequestViolations', () => plant('deepseekClient', "return choice?.finish_reason === 'stop' && typeof content === 'string'", "return typeof content === 'string'")],
  ['JSON: insufficient resources become an answer', 'structuredRequestViolations', () => plant('deepseekClient', "  if (choice?.finish_reason === 'insufficient_system_resource') throw new DeepSeekUnavailableError();\n", '')],
  ['JSON: the DeepSeek structured transport bypasses the envelope', 'structuredRequestViolations', () => plant('deepseekBrain', 'content: deepSeekJsonContent(response)', 'content: (response as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content')],
  ['STRUCTURED: an adapter reaches a provider wire beside the seam', 'structuredRequestViolations', () => plant('cuAdapter', 'return parseProposal(response.content, request);', 'return parseProposal((response as unknown as { choices: { message: { content: string } }[] }).choices[0].message.content, request);')],
  ['STRUCTURED: an adapter retries behind the SDK', 'structuredRequestViolations', () => plant('threadAdapter', '{ timeout: this.config.timeoutMs, maxRetries: 0, signal: controller.signal }', '{ timeout: this.config.timeoutMs, maxRetries: 2, signal: controller.signal }')],
  ['STRUCTURED: the OpenAI request keeps state at the provider', 'structuredRequestViolations', () => plant('openaiClient', "strict: true } },\n    store: false,", "strict: true } },\n    store: true,")],
  ['STRUCTURED: the OpenAI schema is not strict', 'structuredRequestViolations', () => plant('openaiClient', "strict: true } },\n    store: false,", "strict: false } },\n    store: false,")],
  ['STRUCTURED: an incomplete OpenAI answer is parsed as an answer', 'structuredRequestViolations', () => plant('openaiClient', "return response?.status === 'completed' && typeof content === 'string'", "return typeof content === 'string'")],
  ['census: the DeepSeek reply client is composed unaccounted', 'censusViolations', () => plant('deepseekRouter', "accountedDeepSeekChatCompletionsClient(client, 'CONVERSATION_REPLY', accounting)", 'client')],
  ['census: the Public ANDEEL reply is composed unaccounted (DeepSeek)', 'censusViolations', () => plant('deepseekRouter', "accountedDeepSeekChatCompletionsClient(client, 'PUBLIC_QANDEEL_REPLY', accounting)", 'client')],
  // S8B-04 CP2: the streamed reply is accounted exactly as the created one, from the same one raw client.
  ['census: the streamed DeepSeek reply is composed unaccounted', 'censusViolations', () => plant('deepseekRouter', "accountedDeepSeekStreamingChatCompletions(client, 'CONVERSATION_REPLY', accounting)", 'client as never')],
  ['census: the DeepSeek reply router builds a second raw client', 'censusViolations', () => plant('deepseekRouter', "accountedDeepSeekStreamingChatCompletions(client, 'CONVERSATION_REPLY', accounting)", "accountedDeepSeekStreamingChatCompletions(createDeepSeekClient(config), 'CONVERSATION_REPLY', accounting)")],
  ['census: the OpenAI reply client is composed unaccounted', 'censusViolations', () => plant('openaiRouter', "accountedOpenAIResponsesClient(client, 'CONVERSATION_REPLY', accounting)", 'client')],
  ['census: the Public ANDEEL reply is composed unaccounted (OpenAI)', 'censusViolations', () => plant('openaiRouter', "accountedOpenAIResponsesClient(client, 'PUBLIC_QANDEEL_REPLY', accounting)", 'client')],
  ['census: the streamed OpenAI reply is composed unaccounted', 'censusViolations', () => plant('openaiRouter', "accountedOpenAIResponsesStream(client, 'CONVERSATION_REPLY', accounting)", 'client as never')],
  ['census: the OpenAI reply router builds a second raw client', 'censusViolations', () => plant('openaiRouter', "accountedOpenAIResponsesStream(client, 'CONVERSATION_REPLY', accounting)", "accountedOpenAIResponsesStream(createOpenAIClient(config), 'CONVERSATION_REPLY', accounting)")],
  ['census: the Public reply composition drops its family', 'censusViolations', () => plant('publicReplyModule', 'replyRouterFor(environment).forPublicAndeel(undefined, productionAiProviderCallAccounting())', 'replyRouterFor(environment).fromEnvironment(undefined, productionAiProviderCallAccounting())')],
  ['census: a semantic binding is composed unaccounted', 'censusViolations', () => plant('conversationModule', 'brainFocusResolutionBinding(process.env, productionAiProviderCallAccounting())', 'brainFocusResolutionBinding(process.env, { track: (_intent, invoke) => invoke() } as never)')],
  ['ops: a failed operations scan is swallowed by a silent catch', 'operationsScanViolations', () => plant('worker', "} catch (error) {\n        this.signal(classifyOperationalFailure(error) === 'TRANSPORT' ? 'transport_failure' : 'integrity_failure');\n        return;\n      }", '} catch {\n        return;\n      }')],
  ['ops: a silent outer catch {} returns around the scan', 'operationsScanViolations', () => plant('worker', '    } finally {\n      this.running = false;', '    } catch {\n      // retried on the next cycle\n    } finally {\n      this.running = false;')],
  ['ops: error text reaches the operations signal', 'operationsScanViolations', () => plant('worker', "this.signal(classifyOperationalFailure(error) === 'TRANSPORT' ? 'transport_failure' : 'integrity_failure');", 'this.signal((error as Error).message as never);')],
  ['ops: a successful scan emits no success outcome', 'operationsScanViolations', () => plant('worker', "      this.signal('success');\n", '')],
  ['ops: the gauges escape the fail-soft wrapper', 'operationsScanViolations', () => plant('worker', 'this.quietly(() => {\n        const t = this.telemetry;', '(() => {\n        const t = this.telemetry;')],
  ['ops: the operations signal is not fail-soft', 'operationsScanViolations', () => plant('worker', 'this.quietly(() => this.telemetry.recordOperationalOutcome(', '(() => this.telemetry.recordOperationalOutcome(')],
  ['ops: the registry drops the operations scan', 'operationsScanViolations', () => plant('telemetry', " ['AI_USAGE_ACCOUNTING',new Map([['operations_scan',new Set(['success',...OPERATION_FAILURES])]])],\n", '')],
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0214, 2026-12-05): the Reading embedding paths.
  ['CTKL-01 the Reading embedder hands the raw client', 'censusViolations', () => plant('readingEmbedder', 'openAIReadingEmbedder(accountedOpenAIEmbeddingsClient(client, accounting), settings.configuration)', 'openAIReadingEmbedder(client, settings.configuration)')],
  ['CTKL-01 the Reading embedder skips the qualification gate', 'censusViolations', () => plant('readingEmbedder', "const apiKey = requireOpenAIQualification(environment, 'Reading embeddings');", "const apiKey = environment.OPENAI_API_KEY ?? '';")],
  ['CTKL-01 the embeddings transport retries', 'censusViolations', () => plant('openaiReadingEmbedder', '{ timeout: options.timeoutMs, maxRetries: 0, ', '{ timeout: options.timeoutMs, maxRetries: 2, ')],
  ['CTKL-01 an index batch is charged to nobody', 'attributionViolations', () => plant('readingIndexWorker', 'runWithAiUsageAttribution({ userId }, () => embedder.embed(items.map((item) => item.embedding_text), { timeoutMs }))', 'embedder.embed(items.map((item) => item.embedding_text), { timeoutMs })')],
  ['CTKL-01 an embedding usage report is assumed complete', 'unknownViolations', () => plant('normalization', 'const usage = record(record(response)?.usage);\n  if (!usage) return ABSENT_AI_USAGE;\n  const input = count(usage.prompt_tokens);', 'const usage = record(record(response)?.usage);\n  const input = count(usage?.prompt_tokens);')],
  ['attribution: the foreground request is unattributed', 'attributionViolations', () => plant('conversationService', 'return runWithAiUsageAttribution({ userId }, () =>\n      runForegroundTurnWork(', 'return (() =>\n      runForegroundTurnWork(')],
  ['attribution: the committed voice-note turn is unattributed', 'attributionViolations', () => plant('conversationService', 'return runWithAiUsageAttribution({ userId }, () => runForegroundTurnWork(gate, foregroundTurnWorkDeadlineMs(), async () => {', 'return (() => runForegroundTurnWork(gate, foregroundTurnWorkDeadlineMs(), async () => {')],
  ['attribution: the live call reply is unattributed', 'attributionViolations', () => plant('liveCallReply', 'return runWithAiUsageAttribution({ userId: request.userId, sessionId: request.sessionId, sourceTurnId: request.userTurnId }, () => this.replyOnce(request));', 'return this.replyOnce(request);')],
  // CALL-ATTR-01: the two call-path entries the HONOR session found unattributed, and the wrong identities they could carry.
  ['attribution: the provisional attention evaluation is unattributed', 'attributionViolations', () => plant('attentionModule', 'evaluator: attributedEvaluator(parts.evaluator, channel),', 'evaluator: parts.evaluator,')],
  ['attribution: provisional attention invents a source turn', 'attributionViolations', () => plant('attentionModule', 'const attribution = { userId: channel.userId, sessionId: channel.sessionId };', 'const attribution = { userId: channel.userId, sessionId: channel.sessionId, sourceTurnId: channel.callId };')],
  ['attribution: the call analysis item is unattributed', 'attributionViolations', () => plant('callAnalysisWorker', 'return runWithAiUsageAttribution({ userId: claim.userId, sessionId, sourceTurnId: claim.turnId }, () => this.establishAttributed(sessionId, claim, token));', 'return this.establishAttributed(sessionId, claim, token);')],
  ['attribution: the call analysis item is charged to the wrong turn', 'attributionViolations', () => plant('callAnalysisWorker', 'sourceTurnId: claim.turnId }, () => this.establishAttributed', 'sourceTurnId: claim.assistantTurnId ?? claim.turnId }, () => this.establishAttributed')],
];

for (const [name, detector, world] of PLANTED) {
  test(`planted defect is rejected: ${name}`, () => {
    assert.ok(DETECTORS[detector], `${detector} exists`);
    assert.notDeepEqual(DETECTORS[detector](world()), [], `${detector} must reject: ${name}`);
  });
}

test('the contract, the verifier and the simulator are registered', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['verify:ai-usage-cost-ledger:integration'], 'node --env-file-if-exists=.env database/verify-migration-0135.mjs');
  assert.equal(pkg.scripts['test:ai-cost-01-provider-neutral-cost-credit-ledger-contract'], 'node --test tests/ai-cost-01-provider-neutral-cost-credit-ledger-contract.test.mjs');
  assert.equal(pkg.scripts['simulate:ai-cost'], 'node scripts/ai-cost-simulate.mjs');
  const ci = read('.github/workflows/api-ci.yml');
  assert.ok(ci.indexOf('npm run verify:understanding-integrity:integration') < ci.indexOf('npm run verify:ai-usage-cost-ledger:integration'), 'the 0135 verifier runs after the 0134 one');
  assert.ok(ci.includes('npm run test:ai-cost-01-provider-neutral-cost-credit-ledger-contract'));
  assert.match(read('database/verify-migration-0135.mjs'), /apps\/api\/dist\/ai-usage\/ai-cost-simulation\.js/u, 'the verifier proves the simulator against the database');
  assert.ok(PLANTED.length >= 28);
});
