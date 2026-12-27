// ANDEEL - final evaluation, FREE runs only: a stand-in for the model reader. It understands nothing: it prefers one of two texts by their
// fingerprint, whichever side they stand on. It proves that sheets, verdicts and records work; its answers say nothing about any version.
'use strict';
const { createHash } = require('node:crypto'); const B = globalThis.__CTKL01_SIMULATED_BUILDERS__; if (!B) throw new Error('final-stand-in: free runs only');
const h = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex'); const sheet = (body) => JSON.parse(body.input[0].content);
const better = (s, salt) => { const [a, b] = [h([salt, s.FIRST]), h([salt, s.SECOND])]; return a === b || parseInt((a < b ? a + b : b + a).slice(0, 1), 16) < 5 ? 'NEITHER' : a < b ? 'FIRST' : 'SECOND'; };
B.reading_place = (_schema, body) => ({ why: 'stand-in', first: [], second: [], better: better(sheet(body), '') });
B.reading_whole = (_schema, body) => { const s = sheet(body); return { ...Object.fromEntries(['talk', 'continuity', 'freedom', 'overall'].flatMap((k) => [[k, better(s, k)], [`${k}Why`, 'stand-in']])), serious: [] }; };
B.reading_known = (_schema, body) => ({ items: sheet(body).ITEMS.map((i) => ({ n: i.n, is: 'TRUE', useful: true })) });
B.reading_opened = () => ({ why: 'stand-in', findings: [], fits: 'YES' });
