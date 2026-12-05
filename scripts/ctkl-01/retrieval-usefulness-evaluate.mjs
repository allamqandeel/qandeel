// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (Task 6, workstream C) - BEFORE / AFTER of the meaning door's supply, OFFLINE, over the
// SYNTHETIC semantic calibration corpus and its REAL 768-dimension text-embedding-3-small vectors (already paid: record §18.3,
// `ctkl-launch.mjs --paid --stages=calibrate`). No network, no key, no database, no model: pure arithmetic, plus the ONE
// input-token estimator (QIR-004 A3).
//
//   node --experimental-strip-types scripts/ctkl-01/retrieval-usefulness-evaluate.mjs <calibration-vectors-*.json> [<out.json>]
//
// BEFORE: 0218's fixed k (the provisional k = 1, and k = 8 / 16 of record §18.3b). AFTER: 0227 (meaning-supply-oracle.mjs):
// the door CONSIDERS the nearest 64 and OFFERS its evidence head (margin >= sqrt(2 ln n) over the person's own similarity
// distribution for the turn), else the nearest alone. Only CURRENT Readings are candidates (the door's own law), so a
// SUPERSEDED Reading is never offered by either policy; that is counted, not assumed.
//
// What it measures, per population (C2 of the Task 6 brief):
//   recall / full coverage / precision of the OFFERED set against the corpus's gold; Readings offered per turn; irrelevant
//   injection (Readings offered on UNRELATED turns); false associations (the corpus's hard negatives offered); superseded
//   Readings offered (current vs historical authority); estimated tokens offered (A3; statement text only - the rendered
//   item is larger, record §18.3b measured ~160 per item); and, for AFTER only, gold within the BREADTH (64) - what another
//   door can still corroborate.
// Populations: every gold-bearing turn; MULTI (>= 2 gold); MULTI_NO_LEX (record §18.3's 15 turns: no lexical overlap, so
// only meaning can reach them); UNRELATED; the categories PARAPHRASE, IMPLICIT, HISTORICAL (temporal relations), NEGATION,
// CORRECTION, LEXICAL_DISTRACTOR; PEOPLE (gold about a person); CROSS_TOPIC (gold spanning two topics); per language.
// Sensitivity to the person's n: the same turns over smaller persons (each turn's gold plus a seeded sample of the other
// current Readings), so the bar sqrt(2 ln n) and a fixed k can be compared where n differs.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { estimateInputTokens } from '../../apps/api/src/model-router/input-token-estimate.ts';
import { DOOR_BOUND, meaningSupply } from './meaning-supply-oracle.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const [vectorsPath, outPath] = process.argv.slice(2);
if (!vectorsPath) { console.error('usage: retrieval-usefulness-evaluate.mjs <calibration-vectors-*.json> [<out.json>]'); process.exit(2); }
const corpus = JSON.parse(readFileSync(join(HERE, 'semantic-calibration-corpus.json'), 'utf8'));
const { vectors, dimensions, model } = JSON.parse(readFileSync(vectorsPath, 'utf8'));
if (dimensions !== 768 || model !== 'text-embedding-3-small') throw new Error('the approved configuration is text-embedding-3-small at 768 dimensions');

const byId = new Map(corpus.readings.map((r) => [r.id, r]));
const current = corpus.readings.filter((r) => r.status === 'CURRENT').map((r) => ({ id: r.id, vector: vectors[r.id] }));
// The same stated lexical proxy as semantic-acquisition-evaluate.mjs (not the 0171 tokenizer), for MULTI_NO_LEX.
const STOP = new Set(['انا', 'انت', 'هو', 'هي', 'احنا', 'في', 'من', 'علي', 'على', 'الي', 'الى', 'عن', 'مع', 'ده', 'دي', 'دا', 'كان', 'كانت', 'اللي', 'التي', 'الذي', 'هذا', 'هذه', 'ذلك', 'لكن', 'بس', 'كل', 'لما', 'عشان', 'لان', 'يعني', 'مش', 'لا', 'ما', 'قد', 'لم', 'لن', 'the', 'and', 'for', 'with', 'that', 'this', 'was', 'are', 'his', 'her', 'she', 'him', 'you', 'not', 'but', 'has', 'have', 'had', 'from', 'about']);
function tokens(text) {
  const t = text.normalize('NFC').replace(/[ً-ٰٟـ]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه').toLowerCase();
  return new Set((t.match(/[\p{L}]+/gu) ?? []).map((w) => w.replace(/^(?:وال|فال|بال|لل|ال|و|ف|ب)(?=\p{L}{3,})/u, '')).filter((w) => w.length >= 3 && !STOP.has(w)));
}
const overlaps = (a, b) => { const tb = tokens(b); for (const w of tokens(a)) if (tb.has(w)) return true; return false; };
const PEOPLE_TOPICS = /^(family-|sibling-|mentor|friendships|loan-to-friend|past-breakup|wedding-planning)/u;

const POLICIES = {
  'FIXED k=1 (0218, provisional)': (qv, pool) => ({ offered: rankOnly(qv, pool, 1), considered: null }),
  'FIXED k=8': (qv, pool) => ({ offered: rankOnly(qv, pool, 8), considered: null }),
  'FIXED k=16': (qv, pool) => ({ offered: rankOnly(qv, pool, 16), considered: null }),
  'ADAPTIVE (0227)': (qv, pool) => { const s = meaningSupply(qv, pool, DOOR_BOUND); return { offered: s.offered, considered: s.considered.map((x) => x.id) }; },
};
function rankOnly(qv, pool, k) { return meaningSupply(qv, pool, k).considered.map((x) => x.id); }

const turns = corpus.queries.map((q) => {
  const reachable = q.gold.filter((id) => byId.get(id)?.status === 'CURRENT');
  const topics = new Set(reachable.map((id) => byId.get(id).topic));
  return { ...q, reachable, noLex: reachable.length >= 2 && reachable.every((id) => !overlaps(q.text, byId.get(id).text)),
    people: reachable.some((id) => PEOPLE_TOPICS.test(byId.get(id).topic)), crossTopic: topics.size >= 2,
    superseded: q.gold.concat(q.hardNegatives).filter((id) => byId.get(id)?.status === 'SUPERSEDED') };
});
const gold = turns.filter((t) => t.reachable.length > 0);
const POPULATIONS = {
  ALL_GOLD: gold, MULTI: gold.filter((t) => t.reachable.length >= 2), MULTI_NO_LEX: gold.filter((t) => t.noLex),
  UNRELATED: turns.filter((t) => t.category === 'UNRELATED'),
  ...Object.fromEntries(['PARAPHRASE', 'IMPLICIT', 'HISTORICAL', 'NEGATION', 'CORRECTION', 'LEXICAL_DISTRACTOR'].map((c) => [c, gold.filter((t) => t.category === c)])),
  PEOPLE: gold.filter((t) => t.people), CROSS_TOPIC: gold.filter((t) => t.crossTopic),
  ...Object.fromEntries(['ar-eg', 'ar-msa', 'en'].map((l) => [`lang:${l}`, gold.filter((t) => t.lang === l)])),
};

const tokensOf = (id) => estimateInputTokens(byId.get(id).text);
const r4 = (v) => (v === null ? null : Number(v.toFixed(4)));
function measure(policy, population, poolOf = () => current) {
  let recall = 0, full = 0, offered = 0, goldOffered = 0, hard = 0, hardAll = 0, supersededOffered = 0, tok = 0, breadthRecall = 0, breadthN = 0, max = 0;
  for (const t of population) {
    const { offered: ids, considered } = policy(vectors[t.id], poolOf(t));
    const set = new Set(ids);
    max = Math.max(max, ids.length);
    const hit = t.reachable.filter((id) => set.has(id)).length;
    if (t.reachable.length) { recall += hit / t.reachable.length; if (hit === t.reachable.length) full += 1; }
    offered += ids.length; goldOffered += hit;
    for (const id of t.hardNegatives) if (byId.get(id)?.status === 'CURRENT') { hardAll += 1; if (set.has(id)) hard += 1; }
    supersededOffered += ids.filter((id) => byId.get(id)?.status !== 'CURRENT').length;
    for (const id of ids) tok += tokensOf(id);
    if (considered && t.reachable.length) { const c = new Set(considered); breadthRecall += t.reachable.filter((id) => c.has(id)).length / t.reachable.length; breadthN += 1; }
  }
  const n = population.length || 1;
  return { n: population.length, recall: population.some((t) => t.reachable.length) ? r4(recall / n) : null, fullCoverage: population.some((t) => t.reachable.length) ? r4(full / n) : null,
    offeredPerTurn: r4(offered / n), maxOffered: max, precision: offered ? r4(goldOffered / offered) : null, irrelevantPerTurn: r4((offered - goldOffered) / n),
    hardNegativeOfferedRate: hardAll ? r4(hard / hardAll) : null, supersededOffered, estTokensOfferedPerTurn: r4(tok / n),
    ...(breadthN ? { goldWithinBreadth: r4(breadthRecall / breadthN) } : {}) };
}
const table = Object.fromEntries(Object.entries(POPULATIONS).map(([name, pop]) => [name, Object.fromEntries(Object.entries(POLICIES).map(([p, f]) => [p, measure(f, pop)]))]));

// C-2 (review): the bar was CHOSEN to coincide, at n = 170, with Z(3.25) - the per-turn rule fitted on the TRAIN split of
// semantic-calibration-evaluate.mjs (query number's last digit 0-6 TRAIN, 7-9 HELD-OUT). Every adaptive figure over ALL
// queries is therefore partly in-sample; HELD-OUT is the only out-of-sample evidence, and it is small.
const splitOf = (t) => (Number(t.id.replace(/\D/gu, '')) % 10 <= 6 ? 'TRAIN' : 'HELD_OUT');
const bySplit = Object.fromEntries(['TRAIN', 'HELD_OUT', 'ALL'].map((name) => [name, Object.fromEntries(Object.entries(POPULATIONS).map(([pop, members]) => {
  const subset = name === 'ALL' ? members : members.filter((t) => splitOf(t) === name);
  return [pop, Object.fromEntries(Object.entries(POLICIES).map(([p, fn]) => [p, measure(fn, subset)]))];
}))]));

// Sensitivity to n: every turn keeps its own gold; the rest of the person is a seeded sample of the other current Readings.
function prng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sensitivity = {};
for (const size of [20, 40, 80, 120, current.length]) {
  const poolOf = (t) => {
    if (size >= current.length) return current;
    const next = prng(Number(t.id.replace(/\D/gu, '')) * 1000 + size);
    const keep = new Set(t.reachable);
    const others = current.filter((r) => !keep.has(r.id)).map((r) => ({ r, k: next() })).sort((a, b) => a.k - b.k).slice(0, Math.max(0, size - keep.size)).map(({ r }) => r);
    return [...current.filter((r) => keep.has(r.id)), ...others];
  };
  sensitivity[`n=${size}`] = Object.fromEntries(['ALL_GOLD', 'MULTI_NO_LEX', 'UNRELATED'].map((name) => [name,
    Object.fromEntries(['FIXED k=1 (0218, provisional)', 'FIXED k=16', 'ADAPTIVE (0227)'].map((p) => [p, (({ recall, offeredPerTurn, precision, irrelevantPerTurn }) => ({ recall, offeredPerTurn, precision, irrelevantPerTurn }))(measure(POLICIES[p], POPULATIONS[name], poolOf))]))]));
  sensitivity[`n=${size}`].bar = Number(Math.sqrt(2 * Math.log(Math.min(size, current.length))).toFixed(3));
}

// Where relevance evidence lives: precision of a meaning-only Reading by its rank, and by whether its margin reached the bar.
const byRank = {}; const byEvidence = { aboveBar: { gold: 0, all: 0 }, belowBar: { gold: 0, all: 0 } };
for (const t of gold) {
  const s = meaningSupply(vectors[t.id], current, 32);
  const g = new Set(t.reachable);
  for (const x of s.considered) {
    const band = x.rank === 1 ? '1' : x.rank <= 3 ? '2-3' : x.rank <= 8 ? '4-8' : x.rank <= 16 ? '9-16' : '17-32';
    byRank[band] ??= { gold: 0, all: 0 }; byRank[band].all += 1; if (g.has(x.id)) byRank[band].gold += 1;
    const e = x.margin !== null && x.margin >= s.bar ? 'aboveBar' : 'belowBar';
    byEvidence[e].all += 1; if (g.has(x.id)) byEvidence[e].gold += 1;
  }
}
const precisionOf = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...v, precision: r4(v.gold / v.all) }]));

const out = { schema: 'CTKL01_RETRIEVAL_USEFULNESS_OFFLINE_V1', label: 'REAL PROVIDER vectors (reused, record §18.3) - OFFLINE arithmetic, synthetic corpus',
  dimensions, currentReadings: current.length, supersededReadings: corpus.readings.length - current.length, doorBound: DOOR_BOUND,
  bar: Number(Math.sqrt(2 * Math.log(current.length)).toFixed(4)), populations: Object.fromEntries(Object.entries(POPULATIONS).map(([k, v]) => [k, v.length])),
  table, bySplit, sensitivity, evidenceByRank: precisionOf(byRank), evidenceByMargin: precisionOf(byEvidence),
  splitNote: 'TRAIN = query number last digit 0-6, HELD_OUT = 7-9 (semantic-calibration-evaluate.mjs). The bar coincides at n = 170 with Z(3.25) fitted on TRAIN: ALL and TRAIN adaptive figures are partly in-sample; HELD_OUT is out-of-sample but small (a gain there within noise).',
  sensitivityNote: 'the n = 20..120 pools keep every turn\'s own gold (which inflates recall); only n = 170 is a real person-sized pool: the bar\'s scaling with n is NOT validated',
  note: 'tokens are the A3 estimate of the statement text only (the rendered item is larger); MULTI_NO_LEX uses the stated lexical proxy, not the 0171 tokenizer' };
if (outPath) writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(`${out.label}; n = ${current.length}, bar = ${out.bar}`);
for (const [name, rows] of Object.entries(table)) {
  console.log(`\n${name} (n=${POPULATIONS[name].length})`);
  for (const [p, x] of Object.entries(rows)) console.log(`  ${p.padEnd(30)} recall=${x.recall} full=${x.fullCoverage} offered/turn=${x.offeredPerTurn} (max ${x.maxOffered}) precision=${x.precision} irrelevant/turn=${x.irrelevantPerTurn} hardNeg=${x.hardNegativeOfferedRate} superseded=${x.supersededOffered} tokens=${x.estTokensOfferedPerTurn}${x.goldWithinBreadth !== undefined ? ` breadth=${x.goldWithinBreadth}` : ''}`);
}
console.log('\nTRAIN / HELD-OUT / ALL (the bar coincides with the TRAIN-fitted Z(3.25) at n = 170: ALL and TRAIN are partly in-sample)');
for (const pop of ['ALL_GOLD', 'MULTI_NO_LEX', 'UNRELATED', 'PARAPHRASE', 'IMPLICIT', 'HISTORICAL', 'NEGATION', 'CORRECTION', 'LEXICAL_DISTRACTOR', 'PEOPLE', 'CROSS_TOPIC']) {
  for (const name of ['TRAIN', 'HELD_OUT', 'ALL']) {
    const row = bySplit[name][pop];
    const k1 = row['FIXED k=1 (0218, provisional)']; const ad = row['ADAPTIVE (0227)']; const k8 = row['FIXED k=8'];
    console.log(`  ${pop.padEnd(19)} ${name.padEnd(8)} n=${String(k1.n).padStart(3)}  recall k1=${k1.recall} k8=${k8.recall} adaptive=${ad.recall}  offered/turn k1=${k1.offeredPerTurn} adaptive=${ad.offeredPerTurn}  hardNeg adaptive=${ad.hardNegativeOfferedRate}`);
  }
}
console.log('\nsensitivity to n (pools keep each turn\'s gold - inflated; only n = 170 is real)', JSON.stringify(sensitivity, null, 1));
console.log('evidence by rank', JSON.stringify(out.evidenceByRank), '\nevidence by margin', JSON.stringify(out.evidenceByMargin));
