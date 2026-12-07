'use strict';
// RECOVERY-01 Task 9.1 - an operator's Jest setup file (never a CI step; never imported by production code). Passed with
// `--setupFiles`, it receives the long synthetic call's content-free metrics (counts and milliseconds only) and writes them
// to <T91_REPORT_DIR>/long-run-metrics.json. Without it the spec writes nothing.
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

globalThis.__T91_LONG_RUN_REPORT__ = (metrics) => {
  const dir = process.env.T91_REPORT_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'long-run-metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`);
};
