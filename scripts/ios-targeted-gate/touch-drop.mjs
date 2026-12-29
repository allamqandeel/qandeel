#!/usr/bin/env node
// R2 WP1 (QAN-BL-CI-12) — whether a flow's one tap was dropped by the iOS SIMULATOR, below the app. VALIDATION ONLY.
//
// usage: node touch-drop.mjs <device-simulator.log of the flow>
//
// The simulator can take a synthetic touch-down, skip every later event of that touch and cancel it when the synthetic
// digitizer detaches: the app receives a cancelled touch, never a tap (INTEL-LIVE-01 record; Task 9.1 record 21.10; run
// 52505948275). A tap that was delivered always shows its touch-up ("presence: none") instead.
//
// Exit 0 (and one JSON line) only when ALL hold; anything else, an unreadable log included, exits 1:
//   T1  exactly one touch was made in the flow (the one tap);
//   T2  at least one later event of that touch was skipped;
//   T3  the touch never lifted: the tap did not complete;
//   T4  after its touch-down the digitizer disappeared and the touch was cancelled while still touching.
import { readFileSync } from 'node:fs';

const verdict = (dropped, detail) => {
  process.stdout.write(`${JSON.stringify({ dropped, detail })}\n`);
  process.exit(dropped ? 0 : 1);
};
let lines = [];
try {
  lines = readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.includes('backboardd') && l.includes('TouchEvents'));
} catch (error) {
  verdict(false, `the flow's simulator log could not be read: ${error.message}`);
}
const touched = lines.flatMap((line, at) => { const m = /contact (\d+) presence: touching/u.exec(line); return m ? [{ path: m[1], at }] : []; });
if (touched.length !== 1) verdict(false, `T1: ${touched.length} touches in the flow, not exactly one`);
const [{ path, at }] = touched;
const after = lines.slice(at + 1);
const skipped = after.filter((l) => l.includes(`pathIndex:${path}; skipping event`)).length;
if (skipped === 0) verdict(false, `T2: no event of touch ${path} was skipped`);
if (after.some((l) => l.includes(`contact ${path} presence: none`))) verdict(false, `T3: touch ${path} lifted: the tap completed`);
const gone = after.some((l) => l.includes('cancel -- digitizer did disappear'));
const cancelled = after.some((l) => l.includes('canceling paths') && new RegExp(`pathIndex: ${path};[^\\]]*touching`, 'u').test(l));
if (!gone || !cancelled) verdict(false, `T4: touch ${path} was not cancelled while touching when the digitizer disappeared`);
verdict(true, `the simulator took touch ${path}, skipped its next ${skipped} events and cancelled it while still touching`);
