// ISR-01 ARC 1 Stage 2 corrective (9.8) - ONLY the consolidation's provider fails (simulated mode only); the interpretation
// answers. Asserted by isr-stage2-active-path.mjs: the consolidation work is attempted a BOUNDED number of times (the
// policy's three), ends FAILED_OWED or - once the automatic hold applies - is discarded as owed; nothing stays pending.
'use strict';
exports.register = (table) => {
  table.consolidation = () => { throw new TypeError('fetch failed'); };
  return ['consolidation'];
};
