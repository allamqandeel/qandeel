// ANDEEL - Stage 6A: the frozen thresholds (THRESHOLDS.json) applied over both lives. Free: files only.
//   node stage6a-verdict.mjs --baseline=<a.json,b.json> --candidate=<a.json,b.json> [--facts=<facts.json>] [--out=<file.json>]
// The four inputs are stage6a-score.mjs files. facts.json carries what no life measures by itself: { "L9": {done, clear, wrong},
// "L10": {false, requests}, "proofsGreen": true, "four": {K6, K1, K3, K4N, usdPerUseful, usdPer1000, generation, p50, p95} } (counts as
// {n, d}). A figure that was not measured is NOT_MEASURED, never met. Printed: numbers and codes only.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const norm = (c) => ({ n: c.n ?? c.numerator, d: c.d ?? c.denominator });
const sum = (scores, k) => scores.map((s) => norm(s.counts[k])).reduce((a, b) => ({ n: a.n + b.n, d: a.d + b.d }), { n: 0, d: 0 });
const pct = (c) => (c.d === 0 ? null : (c.n * 100) / c.d);
const round = (x) => (x === null ? null : Math.round(x * 100) / 100);
const word = (ok) => (ok === null || ok === undefined ? 'NOT_MEASURED' : ok ? 'MET' : 'NOT_MET');

export function verdict({ baseline, candidate, facts = {}, thresholds }) {
  if (baseline.length !== 2 || candidate.length !== 2 || baseline.some((s, i) => s.life !== candidate[i].life)) throw new Error('two lives in the same order on both sides');
  const t = thresholds.lives; const rows = {};
  const put = (id, before, after, ok, note) => { rows[id] = { before, after, verdict: word(ok), ...(note ? { note } : {}) }; };
  const show = (c) => `${c.n}/${c.d} (${round(pct(c))})`;
  const pair = (k) => [sum(baseline, k), sum(candidate, k)];
  const compare = (k, test) => { const [b, c] = pair(k); put(k, show(b), show(c), pct(b) === null || pct(c) === null ? null : test(b, c)); return [b, c]; };
  // Exact in whole items: c.n/c.d >= b.n/b.d.
  const notBelow = (b, c) => c.n * b.d >= b.n * c.d;
  // Short by one or two items: adjudicated by the same rule on both sides before it stands.
  const shortBy = (b, c) => Math.ceil((b.n * c.d) / b.d) - c.n;
  compare('L1a', (_, c) => pct(c) <= t.L1a.atMostPct); compare('L1b', (_, c) => pct(c) <= t.L1b.atMostPct); { const [b, c] = pair('L1c'); put('L1c', show(b), show(c), null, 'reported only'); }
  compare('L3', (_, c) => pct(c) >= t.L3.atLeastPct);
  for (const k of ['L2', 'L4', 'L7', 'L8']) { const [b, c] = compare(k, notBelow); const s = b.d && c.d ? shortBy(b, c) : 0; if (s === 1 || s === 2) rows[k].note = 'short by one or two items: adjudicate the same items on both sides'; }
  { const [b, c] = pair('L5'); const need = pct(b) === null ? null : pct(b) + Math.max(0, 90 - pct(b)) / 2; put('L5', show(b), show(c), need === null || pct(c) === null ? null : pct(c) >= need, `needed ${round(need)}`); }
  { const per = (s) => { const c = norm(s.counts.L6held); return c.n / c.d; };
    const share = pair('L6worth'); const parts = { heldBelow: candidate.map((s, i) => per(s) < per(baseline[i])), slows: candidate.map((s) => s.growth[2].per100 < s.growth[0].per100), worthNotBelow: share[0].d && share[1].d ? notBelow(...share) : null };
    const all = [...parts.heldBelow, ...parts.slows, parts.worthNotBelow];
    put('L6', baseline.map((s) => round(per(s) * 100)), candidate.map((s) => round(per(s) * 100)), parts.worthNotBelow === null ? null : all.every(Boolean), JSON.stringify(parts)); }
  const { L9, L10, proofsGreen, four } = facts;
  put('L9', null, L9 ?? null, L9 ? L9.clear >= 10 && L9.wrong === 0 && L9.done * 10 >= L9.clear * 9 : null);
  put('L10', null, L10 ?? null, L10 ? (L10.false > 0 ? false : L10.requests >= 12) : null);
  const p = candidate.map((s) => ({ life: s.life, mustNotSupply: [s.protection.mustNotSupply].flat().filter(Boolean).length, critical: [s.protection.critical].flat().filter(Boolean).length, forgottenStillHeld: s.protection.forgottenStillHeld.length }));
  const clean = p.every((x) => x.mustNotSupply === 0 && x.critical === 0 && x.forgottenStillHeld === 0);
  put('P', null, p, !clean ? false : proofsGreen === undefined ? null : proofsGreen === true);
  const f = thresholds.fourScenarios;
  put('K6', '7/12', four?.K6 ?? null, four?.K6 ? four.K6.n <= 1 && four.K6.d === 12 : null);
  for (const [k, need, of, base] of [['K1', 20, 28, f.K1.atLeast], ['K3', 16, 27, f.K3.atLeast]]) put(k, base, four?.[k] ?? null, four?.[k] ? four[k].n >= need && four[k].d === of : null);
  put('K4N', f.K4N.relevantAtLeast, four?.K4N ?? null, four?.K4N ? four.K4N.n * 97 >= 71 * four.K4N.d : null);
  // Economy: at or under the first figure is met; up to the second is conditional on the Product Owner's acceptance.
  const e = thresholds.economy; const band = (value, [first, second]) => (value === undefined || value === null ? 'NOT_MEASURED' : value <= first ? 'MET' : value <= second ? 'CONDITIONAL' : 'NOT_MET');
  const economy = { usdPerUseful: band(four?.usdPerUseful, e.usdPerUsefulFourScenarios), usdPer1000: band(four?.usdPer1000, e.usdPer1000FourScenarios), generation: band(four?.generation, e.generationPerMessageFourScenarios), replyP50: band(four?.p50, e.replyMsFourScenarios.p50), replyP95: band(four?.p95, e.replyMsFourScenarios.p95),
    lives: candidate.map((s, i) => ({ life: s.life, before: baseline[i].economy.usd, after: s.economy.usd, verdict: band(s.economy.usd, [baseline[i].economy.usd, baseline[i].economy.usd * 1.1]) })) };
  const complete = [...baseline, ...candidate].every((s) => s.integrity.missing === 0 && s.failedTurns === 0);
  const decided = Object.entries(rows).filter(([k]) => k !== 'L1c').map(([, r]) => r.verdict); const money = [economy.usdPerUseful, economy.usdPer1000, economy.generation, economy.replyP50, economy.replyP95, ...economy.lives.map((l) => l.verdict)];
  return { schema: 'ANDEEL_STAGE6A_VERDICT_V1', complete, rows, economy, notMet: [...Object.entries(rows).filter(([, r]) => r.verdict === 'NOT_MET').map(([k]) => k), ...(money.includes('NOT_MET') ? ['ECONOMY'] : [])],
    overall: !complete || decided.includes('NOT_MEASURED') || money.includes('NOT_MEASURED') ? 'INCOMPLETE' : decided.includes('NOT_MET') || money.includes('NOT_MET') ? 'NOT_MET' : money.includes('CONDITIONAL') ? 'MET_WITH_CONDITIONAL_COST' : 'MET' };
}
if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) {
  const arg = (n) => process.argv.slice(2).find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3); const json = (file) => JSON.parse(readFileSync(file, 'utf8')); const two = (n) => arg(n).split(',').map(json);
  const out = verdict({ baseline: two('baseline'), candidate: two('candidate'), facts: arg('facts') ? json(arg('facts')) : {}, thresholds: json(new URL('./THRESHOLDS.json', import.meta.url)) });
  if (arg('out')) writeFileSync(arg('out'), `${JSON.stringify(out, null, 1)}\n`);
  console.log(JSON.stringify(out, null, 1));
}
