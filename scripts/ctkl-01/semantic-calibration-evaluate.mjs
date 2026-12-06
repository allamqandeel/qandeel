// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's Final Corrective Execution directive, 2026-12-05, §4) — the OFFLINE
// evaluation of the meaning door's admission rule over the SYNTHETIC semantic calibration corpus and its 768-dimension
// vectors (written by `ctkl-launch.mjs --paid --stages=calibrate`). No network, no database, no key: pure arithmetic.
//
//   node scripts/ctkl-01/semantic-calibration-evaluate.mjs <calibration-vectors-*.json> [<out.json>]
//
// It mirrors what the door can see: only CURRENT Readings are candidates (0215's door scores the `active` Readings only; a
// SUPERSEDED Reading is never offered), scored by cosine. Each rule decides the ADMITTED set of one turn; the reply model
// (Luna) judges what it is offered - there is no second engine. Parameters are fitted on a deterministic TRAIN split of the
// queries and reported on the HELD-OUT split, never the reverse. The fitting objective is declared before any number is
// seen: maximise reachable-gold recall on TRAIN subject to (a) UNRELATED turns admitting on average at most ONE Reading and
// (b) hard negatives admitted at most as often as gold is missed (precision is not traded for recall silently).
//
// Rules (no universal similarity threshold is assumed; the absolute floor is evaluated as the baseline the directive asks
// to replace):
//   FLOOR(f)        s >= f                                         (0215's absolute floor; the baseline)
//   TOPK(k)         the k most similar                             (pure ranking; Luna judges everything offered)
//   GAP(d)          s >= s1 - d                                    (relative to the turn's best match)
//   Z(z)            (s - mean) / sd >= z over the person's own scored Readings for this turn
//                   (calibrated per person and per turn: relative to that person's own similarity distribution)
//   Z(z)+GAP(d)     both
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const [vectorsPath, outPath] = process.argv.slice(2);
if (!vectorsPath) { console.error('usage: semantic-calibration-evaluate.mjs <calibration-vectors-*.json> [<out.json>]'); process.exit(2); }
const corpus = JSON.parse(readFileSync(join(HERE, 'semantic-calibration-corpus.json'), 'utf8'));
const { vectors, dimensions, model } = JSON.parse(readFileSync(vectorsPath, 'utf8'));
if (dimensions !== 768) throw new Error('the approved configuration is 768 dimensions');

const cosine = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i += 1) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return d / Math.sqrt(na * nb); };
const byId = new Map(corpus.readings.map((r) => [r.id, r]));
const current = corpus.readings.filter((r) => r.status === 'CURRENT');
// Deterministic split: the query number's last digit 0-6 TRAIN, 7-9 HELD-OUT (about 70 / 30, every category in both).
const numberOf = (id) => Number(id.replace(/\D/gu, ''));
const split = (q) => (numberOf(q.id) % 10 <= 6 ? 'TRAIN' : 'HELD_OUT');

const scoredQueries = corpus.queries.map((q) => {
  const qv = vectors[q.id];
  const scored = current.map((r) => ({ id: r.id, s: cosine(qv, vectors[r.id]) })).sort((a, b) => b.s - a.s);
  const mean = scored.reduce((t, x) => t + x.s, 0) / scored.length;
  const sd = Math.sqrt(scored.reduce((t, x) => t + (x.s - mean) ** 2, 0) / scored.length);
  const reachable = q.gold.filter((id) => byId.get(id)?.status === 'CURRENT');
  return { ...q, split: split(q), scored, mean, sd, reachable, unreachable: q.gold.length - reachable.length };
});

const RULES = [];
for (let f = 0.20; f <= 0.601; f += 0.02) RULES.push({ name: `FLOOR(${f.toFixed(2)})`, family: 'FLOOR', admit: (q) => q.scored.filter((x) => x.s >= f) });
for (const k of [1, 2, 3, 5, 8, 10]) RULES.push({ name: `TOPK(${k})`, family: 'TOPK', admit: (q) => q.scored.slice(0, k) });
for (let d = 0.02; d <= 0.201; d += 0.02) RULES.push({ name: `GAP(${d.toFixed(2)})`, family: 'GAP', admit: (q) => q.scored.filter((x) => x.s >= q.scored[0].s - d) });
for (let z = 1.5; z <= 4.01; z += 0.25) RULES.push({ name: `Z(${z.toFixed(2)})`, family: 'Z', admit: (q) => q.scored.filter((x) => (x.s - q.mean) / q.sd >= z) });
for (let z = 1.5; z <= 4.01; z += 0.5) for (let d = 0.04; d <= 0.161; d += 0.04) {
  RULES.push({ name: `Z(${z.toFixed(2)})+GAP(${d.toFixed(2)})`, family: 'Z+GAP', admit: (q) => q.scored.filter((x) => (x.s - q.mean) / q.sd >= z && x.s >= q.scored[0].s - d) });
}

function measure(rule, queries) {
  let goldHit = 0, goldAll = 0, admittedAll = 0, admittedGold = 0, hardAll = 0, hardAdmitted = 0, unrelatedN = 0, unrelatedAdmitted = 0, unrelatedEmpty = 0;
  const perCategory = {};
  for (const q of queries) {
    const admitted = rule.admit(q);
    const ids = new Set(admitted.map((x) => x.id));
    const c = perCategory[q.category] ??= { n: 0, goldHit: 0, goldAll: 0, admitted: 0, hardAdmitted: 0, hardAll: 0, empty: 0 };
    c.n += 1; c.admitted += ids.size; if (ids.size === 0) c.empty += 1;
    if (q.category === 'UNRELATED') { unrelatedN += 1; unrelatedAdmitted += ids.size; if (ids.size === 0) unrelatedEmpty += 1; }
    for (const id of q.reachable) { goldAll += 1; c.goldAll += 1; if (ids.has(id)) { goldHit += 1; c.goldHit += 1; } }
    for (const id of q.hardNegatives) if (byId.get(id)?.status === 'CURRENT') { hardAll += 1; c.hardAll += 1; if (ids.has(id)) { hardAdmitted += 1; c.hardAdmitted += 1; } }
    admittedAll += ids.size; admittedGold += q.reachable.filter((id) => ids.has(id)).length;
  }
  const r = (a, b) => (b ? Number((a / b).toFixed(4)) : null);
  return {
    recall: r(goldHit, goldAll), precision: r(admittedGold, admittedAll), meanAdmitted: r(admittedAll, queries.length),
    hardNegativeAdmittedRate: r(hardAdmitted, hardAll), unrelatedMeanAdmitted: r(unrelatedAdmitted, unrelatedN), unrelatedEmptyRate: r(unrelatedEmpty, unrelatedN),
    perCategory: Object.fromEntries(Object.entries(perCategory).map(([k, c]) => [k, { n: c.n, recall: r(c.goldHit, c.goldAll), meanAdmitted: r(c.admitted, c.n), hardNegativeAdmittedRate: r(c.hardAdmitted, c.hardAll), emptyRate: r(c.empty, c.n) }])),
  };
}

const train = scoredQueries.filter((q) => q.split === 'TRAIN');
const held = scoredQueries.filter((q) => q.split === 'HELD_OUT');
const table = RULES.map((rule) => ({ rule: rule.name, family: rule.family, train: measure(rule, train), heldOut: measure(rule, held) }));
// The declared objective, on TRAIN only.
const feasible = (m) => m.unrelatedMeanAdmitted !== null && m.unrelatedMeanAdmitted <= 1 && (m.hardNegativeAdmittedRate ?? 0) <= 1 - (m.recall ?? 0);
const best = (family) => table.filter((t) => (!family || t.family === family) && feasible(t.train))
  .sort((a, b) => (b.train.recall - a.train.recall) || (a.train.meanAdmitted - b.train.meanAdmitted))[0] ?? null;
const families = ['FLOOR', 'TOPK', 'GAP', 'Z', 'Z+GAP'];
const chosen = Object.fromEntries(families.map((f) => [f, best(f)]));
const overall = best(null);

// Distributions that show WHY one absolute floor cannot serve every turn: the best gold match and the best non-gold match.
const pctl = (values, p) => { const s = [...values].sort((a, b) => a - b); return s.length ? Number(s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))].toFixed(4)) : null; };
const bestGold = scoredQueries.filter((q) => q.reachable.length).map((q) => Math.max(...q.scored.filter((x) => q.reachable.includes(x.id)).map((x) => x.s)));
const bestUnrelated = scoredQueries.filter((q) => q.category === 'UNRELATED').map((q) => q.scored[0].s);
const distributions = {
  bestGoldSimilarity: Object.fromEntries([5, 10, 25, 50, 75, 90].map((p) => [`p${p}`, pctl(bestGold, p)])),
  bestSimilarityOfUnrelatedTurns: Object.fromEntries([10, 25, 50, 75, 90, 95].map((p) => [`p${p}`, pctl(bestUnrelated, p)])),
  overlap: 'a floor above the unrelated p90 drops every gold match below it; the two ranges overlap',
};

const out = {
  schema: 'CTKL01_SEMANTIC_CALIBRATION_EVALUATION_V1', model, dimensions,
  corpus: { readings: corpus.readings.length, currentReadings: current.length, queries: scoredQueries.length, train: train.length, heldOut: held.length,
    unreachableGold: scoredQueries.reduce((t, q) => t + q.unreachable, 0) },
  objective: 'max TRAIN reachable-gold recall s.t. UNRELATED mean admitted <= 1 and hard-negative admitted rate <= gold miss rate; ties: fewer admitted',
  distributions, chosenPerFamily: chosen, chosenOverall: overall, table,
};
if (outPath) writeFileSync(outPath, JSON.stringify(out, null, 2));
const line = (t) => t ? `${t.rule.padEnd(22)} TRAIN R=${t.train.recall} P=${t.train.precision} n=${t.train.meanAdmitted} unrel=${t.train.unrelatedMeanAdmitted} hn=${t.train.hardNegativeAdmittedRate} | HELD R=${t.heldOut.recall} P=${t.heldOut.precision} n=${t.heldOut.meanAdmitted} unrel=${t.heldOut.unrelatedMeanAdmitted} empty=${t.heldOut.unrelatedEmptyRate} hn=${t.heldOut.hardNegativeAdmittedRate}` : 'none feasible';
console.log(JSON.stringify(out.corpus));
console.log(JSON.stringify(distributions));
for (const f of families) console.log(`${f.padEnd(6)} ${line(chosen[f])}`);
console.log(`BEST   ${line(overall)}`);
if (overall) console.log(JSON.stringify(overall.heldOut.perCategory));
