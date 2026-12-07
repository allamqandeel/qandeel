'use strict';
// RECOVERY-01 Task 9.1 (CALL-RELIABILITY-CLOSURE-01), Addendum v1.3-A item A — the Replay `said` real-model check (operator-only;
// never a CI step; never imported by production code). Task 9's own runner (scripts/recovery-01-task-09/t9-brain.ts) reads
// its guard as `__CTKL01_OPENAI_GUARD__`; this preload, loaded AFTER t91-paid-guard.cjs, presents the ONE Task 9.1 ledger
// guard under that name, so Task 9's unchanged cases and verdict rule run under Task 9.1's cumulative ledger, caps and stop
// conditions (phase A: 300 Luna attempts, USD 0.75; USD 2.00 overall). Nothing here sends, reserves or settles anything.
const G = globalThis.__T91_PAID_GUARD__;
if (!G) throw new Error('T91_CTKL_SHIM: scripts/t9-1/paid/t91-paid-guard.cjs must be preloaded first');
if (G.phase !== 'A') throw new Error('T91_CTKL_SHIM: the Replay check counts against phase A (Luna) only');

globalThis.__CTKL01_OPENAI_GUARD__ = Object.freeze({
  mode: G.mode,
  simulated: G.simulated,
  // t9-brain slices the attempts it caused by array position; the ledger keeps every run's attempts in order.
  spend: () => { const l = G.ledger(); return { attempts: l.attempts, settledUsd: l.settledUsd.A + l.settledUsd.B }; },
  totals: () => G.totals(),
  selfTest: () => G.selfTest(),
  // Simulated mode only: scripts/ctkl-01/simulated-openai.cjs installs its in-process stand-in as the guard's transport.
  installSimulatedTransport: (fn) => G.installSimulatedTransport(fn),
});
