// RETIRED by ISR-01 Stage 5 (CA-S5): it measured the former Memory read of a reply and the former DeepSeek capture, which no longer exist.
// It is not rebuilt: running it says so and exits. Its code is in this file's history before Stage 5; below is what it did.
//
// S8A-03 CP3 — Focused Real-Model Memory Acceptance driver (operator-only; never a CI step; never imported by production
// code). Launched only by scripts/s8a-03/cp3-launch.mjs, under scripts/s8a-02/network-guard.cjs (round 11).
//
// It drives the fixed, preregistered cases of scripts/s8a-03/cp3-cases.json ONCE through the real Memory path:
//   natural message → DeepSeek Flash capture proposals → deterministic verifier → ONE atomic 0171 write and index →
//   a later, differently worded question in a NEW session → the semantic index read under the user's own token → the
//   served Memory context → the real reply.
//
// REAL (production code, unmodified): ConversationOrchestratorService; MemoryRetrieverService over MemoryRuntimeService
// WITH MemoryRetrievalIndexRepository; MemoryControlService; PostResponseIntelligenceDispatcherService WITH
// PersonalUnderstandingCaptureService; DeepSeekPersonalUnderstandingCaptureProvider and DeepSeekModelRouter on accounted
// clients over the local AI-COST-01 ledger (apps/api/scripts/brain-eval-deepseek-ledger.ts).
// DOUBLES (no paid call): the three Hypothesis providers, and the reply of every turn that is not a graded question.
// TRANSPORT (copied from scripts/ci-01/intelligence-reality.ts, which runs on import and exports nothing): the bounded
// PostgREST substitute, one transaction per request under the request's role and JWT claims. The two 0171 service-role
// commands run through the PRODUCTION methods (BackgroundIntelligenceDataApiService.listUnindexedMemories and
// PostResponseIntelligenceRepository.completeUnderstandingCapture) with only their private transport replaced.
// OBSERVATION only: capture requests / raw proposals / verified commands, the semantic read's rows, the Router request,
// the reply. FIXTURE (declared): C07's filler Memories, indexed under their own words only.
//
// Any failed precondition is a STOP (exit 3) before a provider call. Nothing here retries a call or changes a case.
/** The one paid run's caps, as preregistered (scripts/s8a-02/network-guard.cjs, round 11): the record of what was authorized. */
const MAX_ATTEMPTS = 41;
const COST_CAP_USD = 0.15;
console.error(`[s8a-03 cp3] RETIRED by ISR-01 Stage 5: the Memory path this run measured (${MAX_ATTEMPTS} attempts, USD ${COST_CAP_USD}) no longer exists. Nothing ran.`);
process.exit(3);
export {};
