// RETIRED by ISR-01 Stage 5 (CA-S5): the reply requests this stage sent were built by the former Reading read, which no longer
// exists. ctkl-eval.ts refuses the stage; running this file says so and exits. Below is what it did.
//
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01, Task 6 workstream C) - RETRIEVAL USEFULNESS, PHASE 2: the `usefulness` stage of
// ctkl-eval.ts (operator-only; never a CI step; never imported by production code). It runs ONLY inside ctkl-eval.ts, under
// the unchanged scripts/ctkl-01/openai-guard.cjs (and simulated-openai.cjs below it for the zero-cost proof), launched by
// ctkl-launch.mjs --stages=usefulness.
//
// It sends to GPT-6 Luna EXACTLY the reply requests that phase 1 (scripts/ctkl-01/ctkl-usefulness-assemble.ts: the database,
// the real HypothesisReasoningContextService over get_my_reading_context_v5 and the QIR-004 assembly) wrote to the `send`
// list of `usefulness-requests.json` BESIDE the result file, through `OpenAIModelRouter.fromEnvironment(...).generate` as the
// e2e stage does, sequentially, ONE attempt each (no retry: a failure is reported, not repaid). No embedding is requested:
// the query and Reading vectors are the already-paid calibration vectors.
// The stage holds its OWN ceiling (USEFULNESS_STAGE_MAX_USD, USD 0.06): before each request, settled-in-stage + one request's
// worst reservation must stay within it, else the stage stops (whole turns first: K1 then ADAPTIVE of a turn are adjacent).
// No reply, prompt, key or header is written to the result: replies go ONLY to the review packet (synthetic data only).
// RE-SEND AND INTEGRITY GUARDS (review C-6, as the aea / memory stages): the stage refuses unless the requests file hashes to
// the sha256 that phase 1 wrote beside it (usefulness-requests.json.sha256), and refuses when usefulness-results.json
// already exists beside it - written after every run, complete or stopped, so nothing is ever paid for twice. A stopped run
// is resumed only by an operator who deliberately moves that file aside.
export {};
console.error('[ctkl-01 usefulness] RETIRED by ISR-01 Stage 5: the reply read it measured no longer exists. Nothing ran.');
process.exit(3);
