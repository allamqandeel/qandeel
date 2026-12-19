// ISR-01 ARC 1 Stage 2 corrective (9.8) - the provider FAILS (simulated mode only). Every interpretation and every
// consolidation request fails at the transport, as an unreachable provider does. What must then be true is asserted by
// isr-stage2-active-path.mjs: the reply is unaffected, each analysed item is FAILED_OWED, the owed work is retried a
// BOUNDED number of times (the policy's three attempts) and ends FAILED_OWED - nothing loops, nothing is written.
'use strict';
exports.register = (table) => {
  const down = () => { throw new TypeError('fetch failed'); };
  table.interpretation = down;
  table.consolidation = down;
  return ['interpretation', 'consolidation'];
};
