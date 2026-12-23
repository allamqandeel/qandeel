// RETIRED by ISR-01 Stage 5 (CA-S5): it measured the former Reading read of a reply, which no longer exists.
// It is not rebuilt: running it says so and exits. Its code is in this file's history before Stage 5; below is what it did.
//
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01, Task 6 workstream C) - RETRIEVAL USEFULNESS, PHASE 1: ASSEMBLE (operator-only;
// never a CI step; never imported by production code). No provider, no key, no guard: the loopback disposable database only
// (127.0.0.1:55561; never :55492). It SUPERSEDES ctkl-e2e-assemble.ts (which calls get_my_reading_context_v4 as the client
// role; 0227 revokes v4 from every client role) and adds the 0227 policy as a mode beside the old fixed k.
//
//   TS_NODE_TRANSPILE_ONLY=true node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json \
//        scripts/ctkl-01/ctkl-usefulness-assemble.ts --db=<fresh db> --vectors=<calibration-vectors-*.json> --out=<file> \
//        [--previous=<the 18.3b e2e-requests.json>] [--copy-to=<dir>[,<dir>...]]
//   (the database must be fresh: fresh-chain.cjs, every migration except 0216 - real[] storage, the exact SQL cosine)
//
// 1. SEEDS the same synthetic person as ctkl-e2e-assemble.ts (170 historical CURRENT Readings of the calibration corpus, the
//    statement-word index terms, the REAL paid text-embedding-3-small 768-d vectors through the production writer). The 13
//    SUPERSEDED Readings are not inserted: no read may offer them.
// 2. ORACLE PROOF (before any comparison is reported): for EVERY corpus query (140) the database's v5 meaning evidence -
//    the considered rows, their margins and the offered set - is read as the person and compared with the plain-JS oracle
//    scripts/ctkl-01/meaning-supply-oracle.mjs over the same stored vectors. Any difference stops the run.
// 3. BUILDS, per turn and per MODE, the REAL HypothesisReasoningContextService over the REAL HypothesisService and
//    HypothesisRepository (their PostgREST transport executes rpc/get_my_reading_context_v5 as SQL under the person's role):
//      ADAPTIVE    the production read: get_my_reading_context_v5 as the person (0227).
//      K0/K1/K8/K16 the OLD fixed k, for the before/after only: the same request answered by v4's unchanged body with
//                  p_meaning_limit = k, called by its OWNER under the person's own claims (v4 is SECURITY DEFINER and reads
//                  auth.uid() from them - the person sees only their own rows), every meaning row marked offered (that WAS
//                  v4's contract). K0 = the meaning door closed (no query embedding): the lexical-only baseline.
//    then ASSEMBLES the exact reply request as the orchestrator does (the same composition as ctkl-e2e-assemble.ts: safety
//    gate, FAST / DEEP route, Behavioral Runtime guidance, Recommendation grounding, locale, the ONE QIR-004 assembler).
// 4. SELECTS what phase 2 (the `usefulness` stage of ctkl-eval.ts) sends to Luna - the smallest sample that can show a
//    difference, nothing that would repeat a paid 18.3b answer:
//      - a turn whose ADAPTIVE request carries EXACTLY the same Readings as its K1 request (the same model-visible set) is
//        not sent: its information is K1's (an ordering-only difference is reported, not paid for);
//      - an 18.3b turn (the 23 already answered at k = 1 / 8 / 16) whose model-visible set differs: ADAPTIVE only (K1's
//        answer is reused), and only when --previous shows this run's K1 request carries the same Readings as 18.3b's;
//      - any other turn whose set differs: K1 and ADAPTIVE.
//    Writes every turn's per-mode diagnostics, the request of every (turn, mode) selected, and the send list to --out.
export {};
console.error('[ctkl-01 usefulness-assemble] RETIRED by ISR-01 Stage 5: the reply read it measured no longer exists. Nothing ran.');
process.exit(3);
