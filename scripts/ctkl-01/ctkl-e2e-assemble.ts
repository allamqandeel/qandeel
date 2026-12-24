// RETIRED by ISR-01 Stage 5 (CA-S5): it measured the former Reading read of a reply, which no longer exists.
// It is not rebuilt: running it says so and exits. Its code is in this file's history before Stage 5; below is what it did.
//
// SUPERSEDED by scripts/ctkl-01/ctkl-usefulness-assemble.ts (CTKL-01 Task 6 C, migration 0227): this script is the record of
// the 18.3b run (head 081aa342) and runs only on a chain WITHOUT 0227 - it calls get_my_reading_context_v4 as the client role
// (0227 revokes v4 from every client role) and passes the retired k. The successor reproduces its k = 0 / 1 / 8 / 16 modes.
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01) — END-TO-END semantic retrieval verification, PHASE 1: ASSEMBLE (operator-only;
// never a CI step; never imported by production code). No provider, no key, no guard: the loopback disposable database
// only (127.0.0.1:55561; never :55492). The Product Owner (2026-12-05): "E2E through the DB and context assembly with real
// Luna"; k = 1 is provisional - "preserve and report the evidence comparing larger k values, particularly for queries with
// multiple genuinely relevant historical Readings and no lexical overlap". Phase 2 (the `e2e` stage of ctkl-eval.ts, under
// the unchanged openai-guard.cjs) sends the EXACT requests written here to GPT-6 Luna.
//
//   node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json scripts/ctkl-01/ctkl-e2e-assemble.ts \
//        --db=ctkle2e --vectors=<calibration-vectors-*.json> --out=<requests.json> [--copy-to=<dir>[,<dir>...]]
//   (TS_NODE_TRANSPILE_ONLY=true; the database must be fresh: fresh-chain.cjs, every migration except 0216)
//
// 1. SEEDS one synthetic person: every CURRENT Reading of semantic-calibration-corpus.json as an ACTIVE hypothesis (the
//    13 SUPERSEDED Readings are not inserted: no read may offer them), its index terms exactly as the Reading-terms door
//    indexes a Reading (memoryIndexTerms(statement, keys); this corpus has NO retrieval keys - they are generation-model
//    text - so the lexical door sees the statement's own words only), and its REAL text-embedding-3-small 768-d vector
//    (already paid: the calibration vectors file) through the production writer server_record_reading_embeddings_v1
//    (service_role; contentSha256 of the exact statement, the embedding text when there are no keys). The Readings are
//    HISTORICAL: formed and last revised in six earlier conversations 50 - 200 days ago, before the person's previous
//    conversation (7 days ago), so the recency door of the current conversation is empty by construction. No Memories,
//    no topics, no relationships: the evidence, topic and related doors are empty - declared.
// 2. BUILDS, per selected turn and per k, the REAL HypothesisReasoningContextService (TS source) over the REAL
//    HypothesisService and HypothesisRepository, whose PostgREST transport is replaced by the same call executed as SQL
//    under the person's own authenticated role (rpc/get_my_reading_context_v4, rpc/hypothesis_evidence_reliance_v1);
//    the confidence / signal / evidence reads are adapters with the proof's SQL (all empty for this person). The meaning
//    door is the REAL readingQueryEmbedding(embedder, timeout, k) whose embedder returns the stored REAL query vector of
//    that exact query text (declared: the vector was paid in the calibration run, not re-embedded). k = 0 = the door
//    closed (UNCALIBRATED, the production behaviour with READING_MEANING_DOOR_LIMIT unset) - a lexical-only baseline.
// 3. ASSEMBLES the exact reply request as the conversation orchestrator does: the production safety gate, the FAST /
//    DEEP route, the Behavioral Runtime text guidance (default preferences), the Recommendation grounding, the locale
//    and the ONE QIR-004 IntegratedContextBudgetAssemblerService. Writes every request (synthetic) and the per-(turn, k)
//    diagnostics to --out.
export {};
console.error('[ctkl-01 e2e-assemble] RETIRED by ISR-01 Stage 5: the reply read it measured no longer exists. Nothing ran.');
process.exit(3);
