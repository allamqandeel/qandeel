// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (TASK 6 product-outcome correction, stream C) - a SMALL set of principled variants of the
// 0227 meaning supply, OFFLINE, over the synthetic calibration corpus and its REAL text-embedding-3-small 768-d vectors
// (already paid, record §18.3). No network, no key, no database, no model: arithmetic only, zero cost.
//
//   node scripts/ctkl-01/meaning-supply-variants-evaluate.mjs <calibration-vectors-*.json> [<out.json>]
//
// Why. The paid usefulness run (record §19.4) found no measurable gain and a weak dilution signal: the Readings 0227 offers
// beyond the nearest have a precision of about 0.35 against 0.746 for the nearest alone, and the multi-gold no-lexical depth
// of k = 8 (0.60) is not reached by similarity (0227: 0.37; PO-C2: depth through the topic structure or Retrieval Keys, not a
// wider supply). Each variant below is derived from the statistics 0227 already computes or from an existing contract -
// none has a tuned constant:
//   K1                 the nearest alone (0218's provisional k = 1; the reference).
//   A0_0227            the integrated rule: margin >= sqrt(2 ln n), else the nearest.
//   T_STRICT           0227's head, but an extra beyond the nearest is offered only when it shares the nearest's topic (the
//                      person's own topic structure - in production the Reading's thread binding, the topic door's own
//                      relation; here the corpus's topic label stands in for it, a declared proxy).
//   T_SIB_CONSIDERED   0227's offer plus every topic sibling of an offered Reading that the door considered (rank <= 64):
//                      depth through the topic structure, "two doors agree".
//   T_SIB_HEAD         as T_SIB_CONSIDERED, only when a real head exists (the nearest itself clears the bar).
//   NONREDUNDANT       0227's head without an extra that is more similar to an already offered Reading than to the turn
//                      (record §18.3's own definition of a redundant pair).
//   SEQ_UNMASK         masking corrected (PO-C3): the head is tested one by one, each against the background without the
//                      Readings already offered (a sequential outlier test with the same bar).
// Adoption rule (the brief): a variant replaces 0227 only if it is not worse on any category and better on precision /
// dilution or on depth. The split is the calibration's (query number's last digit 0-6 TRAIN, 7-9 HELD_OUT); no variant fits
// anything, but the bar itself coincides with a TRAIN-fitted rule, so HELD_OUT and ALL are both reported.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cosine, meaningSupply } from './meaning-supply-oracle.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const [vectorsPath, outPath] = process.argv.slice(2);
if (!vectorsPath) { console.error('usage: meaning-supply-variants-evaluate.mjs <calibration-vectors-*.json> [<out.json>]'); process.exit(2); }
const corpus = JSON.parse(readFileSync(join(HERE, 'semantic-calibration-corpus.json'), 'utf8'));
const { vectors, dimensions, model } = JSON.parse(readFileSync(vectorsPath, 'utf8'));
if (dimensions !== 768 || model !== 'text-embedding-3-small') throw new Error('the approved configuration is text-embedding-3-small at 768 dimensions');

const byId = new Map(corpus.readings.map((r) => [r.id, r]));
const current = corpus.readings.filter((r) => r.status === 'CURRENT').map((r) => ({ id: r.id, vector: vectors[r.id] }));
const topicOf = (id) => byId.get(id).topic;
const siblingsOf = (ids) => { const t = new Set(ids.map(topicOf)); return current.filter((r) => t.has(topicOf(r.id))).map((r) => r.id); };
const isHead = (s, x) => x.margin !== null && s.bar !== null && x.margin >= s.bar;

const VARIANTS = {
  K1: (s) => [s.considered[0].id],
  A0_0227: (s) => s.offered,
  T_STRICT: (s) => { const near = s.considered[0].id; return s.offered.filter((id) => id === near || topicOf(id) === topicOf(near)); },
  T_SIB_CONSIDERED: (s) => { const c = new Set(s.considered.map((x) => x.id)); return [...new Set([...s.offered, ...siblingsOf(s.offered).filter((id) => c.has(id))])]; },
  T_SIB_HEAD: (s) => {
    const head = s.considered.filter((x) => isHead(s, x)).map((x) => x.id);
    if (!head.length) return s.offered;
    const c = new Set(s.considered.map((x) => x.id));
    return [...new Set([...s.offered, ...siblingsOf(head).filter((id) => c.has(id))])];
  },
  NONREDUNDANT: (s, qv) => {
    const out = [s.offered[0]];
    for (const id of s.offered.slice(1)) { const toTurn = cosine(qv, vectors[id]); if (out.every((o) => cosine(vectors[o], vectors[id]) <= toTurn)) out.push(id); }
    return out;
  },
  SEQ_UNMASK: (s, qv) => {
    const all = current.map((r) => ({ id: r.id, s: cosine(qv, r.vector) })).sort((a, b) => (b.s - a.s) || (a.id < b.id ? -1 : 1));
    const out = []; let rest = all;
    while (rest.length >= 2 && out.length < 64) {
      const n = rest.length; const mu = rest.reduce((t, x) => t + x.s, 0) / n; const sd = Math.sqrt(rest.reduce((t, x) => t + (x.s - mu) ** 2, 0) / n);
      if (sd > 0 && (rest[0].s - mu) / sd >= Math.sqrt(2 * Math.log(n))) { out.push(rest[0].id); rest = rest.slice(1); } else break;
    }
    return out.length ? out : [all[0].id];
  },
};

// The same stated lexical proxy as retrieval-usefulness-evaluate.mjs (not the 0171 tokenizer), for MULTI_NO_LEX.
const STOP = new Set(['انا', 'انت', 'هو', 'هي', 'احنا', 'في', 'من', 'علي', 'على', 'الي', 'الى', 'عن', 'مع', 'ده', 'دي', 'دا', 'كان', 'كانت', 'اللي', 'التي', 'الذي', 'هذا', 'هذه', 'ذلك', 'لكن', 'بس', 'كل', 'لما', 'عشان', 'لان', 'يعني', 'مش', 'لا', 'ما', 'قد', 'لم', 'لن', 'the', 'and', 'for', 'with', 'that', 'this', 'was', 'are', 'his', 'her', 'she', 'him', 'you', 'not', 'but', 'has', 'have', 'had', 'from', 'about']);
function tokens(text) {
  const t = text.normalize('NFC').replace(/[ً-ٰٟـ]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه').toLowerCase();
  return new Set((t.match(/[\p{L}]+/gu) ?? []).map((w) => w.replace(/^(?:وال|فال|بال|لل|ال|و|ف|ب)(?=\p{L}{3,})/u, '')).filter((w) => w.length >= 3 && !STOP.has(w)));
}
const overlaps = (a, b) => { const tb = tokens(b); for (const w of tokens(a)) if (tb.has(w)) return true; return false; };
const PEOPLE_TOPICS = /^(family-|sibling-|mentor|friendships|loan-to-friend|past-breakup|wedding-planning)/u;
const turns = corpus.queries.map((q) => {
  const reachable = q.gold.filter((id) => byId.get(id)?.status === 'CURRENT');
  return { ...q, reachable, noLex: reachable.length >= 2 && reachable.every((id) => !overlaps(q.text, byId.get(id).text)),
    people: reachable.some((id) => PEOPLE_TOPICS.test(topicOf(id))), crossTopic: new Set(reachable.map(topicOf)).size >= 2 };
});
const gold = turns.filter((t) => t.reachable.length > 0);
const POPULATIONS = {
  ALL_GOLD: gold, MULTI: gold.filter((t) => t.reachable.length >= 2), MULTI_NO_LEX: gold.filter((t) => t.noLex), UNRELATED: turns.filter((t) => t.category === 'UNRELATED'),
  ...Object.fromEntries(['PARAPHRASE', 'IMPLICIT', 'HISTORICAL', 'NEGATION', 'CORRECTION', 'LEXICAL_DISTRACTOR'].map((c) => [c, gold.filter((t) => t.category === c)])),
  PEOPLE: gold.filter((t) => t.people), CROSS_TOPIC: gold.filter((t) => t.crossTopic),
  ...Object.fromEntries(['ar-eg', 'ar-msa', 'en'].map((l) => [`lang:${l}`, gold.filter((t) => t.lang === l)])),
};
const splitOf = (t) => (Number(t.id.replace(/\D/gu, '')) % 10 <= 6 ? 'TRAIN' : 'HELD_OUT');
const supplies = new Map(turns.map((t) => [t.id, meaningSupply(vectors[t.id], current)]));
const r3 = (v) => (v === null ? null : Number(v.toFixed(3)));

function measure(variant, population) {
  let recall = 0, full = 0, offered = 0, goldOffered = 0, hard = 0, hardAll = 0, extras = 0, extrasGold = 0;
  for (const t of population) {
    const s = supplies.get(t.id);
    const ids = variant(s, vectors[t.id]);
    const set = new Set(ids);
    const hit = t.reachable.filter((id) => set.has(id)).length;
    if (t.reachable.length) { recall += hit / t.reachable.length; if (hit === t.reachable.length) full += 1; }
    offered += ids.length; goldOffered += hit;
    for (const id of t.hardNegatives) if (byId.get(id)?.status === 'CURRENT') { hardAll += 1; if (set.has(id)) hard += 1; }
    const near = s.considered[0].id;
    for (const id of ids) if (id !== near) { extras += 1; if (t.reachable.includes(id)) extrasGold += 1; }
  }
  const n = population.length || 1; const hasGold = population.some((t) => t.reachable.length);
  return { n: population.length, recall: hasGold ? r3(recall / n) : null, fullCoverage: hasGold ? r3(full / n) : null, offeredPerTurn: r3(offered / n),
    precision: offered ? r3(goldOffered / offered) : null, irrelevantPerTurn: r3((offered - goldOffered) / n), hardNegativeRate: hardAll ? r3(hard / hardAll) : null,
    extras, extrasPrecision: extras ? r3(extrasGold / extras) : null };
}
const table = Object.fromEntries(['HELD_OUT', 'TRAIN', 'ALL'].map((split) => [split, Object.fromEntries(Object.entries(POPULATIONS).map(([pop, members]) => {
  const subset = split === 'ALL' ? members : members.filter((t) => splitOf(t) === split);
  return [pop, Object.fromEntries(Object.entries(VARIANTS).map(([v, fn]) => [v, measure(fn, subset)]))];
}))]));

// The adoption rule, applied mechanically: recall per gold category never lower than 0227, and either precision / irrelevant
// per turn / unrelated supply better without a recall loss, or MULTI_NO_LEX recall better without more dilution.
const CATEGORIES = Object.keys(POPULATIONS).filter((p) => p !== 'UNRELATED');
function verdict(v) {
  const out = {};
  for (const split of ['HELD_OUT', 'ALL']) {
    const worse = CATEGORIES.filter((p) => table[split][p][v].recall !== null && table[split][p][v].recall < table[split][p].A0_0227.recall);
    const a = table[split].ALL_GOLD[v], b = table[split].ALL_GOLD.A0_0227, u = table[split].UNRELATED[v], ub = table[split].UNRELATED.A0_0227;
    const lessDilution = a.precision > b.precision && a.irrelevantPerTurn <= b.irrelevantPerTurn && u.offeredPerTurn <= ub.offeredPerTurn;
    const moreDepth = table[split].MULTI_NO_LEX[v].recall > table[split].MULTI_NO_LEX.A0_0227.recall && a.irrelevantPerTurn <= b.irrelevantPerTurn && u.offeredPerTurn <= ub.offeredPerTurn;
    out[split] = { worseRecallIn: worse, lessDilution, moreDepthWithoutDilution: moreDepth, adoptable: worse.length === 0 && (lessDilution || moreDepth) };
  }
  return { ...out, adoptable: out.HELD_OUT.adoptable && out.ALL.adoptable };
}
const verdicts = Object.fromEntries(Object.keys(VARIANTS).filter((v) => v !== 'A0_0227' && v !== 'K1').map((v) => [v, verdict(v)]));

const out = { schema: 'CTKL01_MEANING_SUPPLY_VARIANTS_V1', label: 'REAL PROVIDER vectors (reused, record §18.3) - OFFLINE arithmetic, synthetic corpus; topic = the corpus label (proxy for the thread binding)',
  currentReadings: current.length, populations: Object.fromEntries(Object.entries(POPULATIONS).map(([k, v]) => [k, v.length])), table, verdicts };
if (outPath) writeFileSync(outPath, JSON.stringify(out, null, 1));
for (const split of ['HELD_OUT', 'ALL']) {
  console.log(`\n===== ${split}`);
  for (const pop of Object.keys(POPULATIONS)) {
    console.log(`-- ${pop} (n=${table[split][pop].K1.n})`);
    for (const [v, x] of Object.entries(table[split][pop])) console.log(`   ${v.padEnd(17)} recall=${x.recall} full=${x.fullCoverage} offered/turn=${x.offeredPerTurn} precision=${x.precision} irrelevant/turn=${x.irrelevantPerTurn} hardNeg=${x.hardNegativeRate} extras=${x.extras} (precision ${x.extrasPrecision})`);
  }
}
console.log('\nverdicts (adoptable only if adoptable on HELD_OUT and on ALL):');
for (const [v, d] of Object.entries(verdicts)) console.log(`  ${v.padEnd(17)} adoptable=${d.adoptable}  HELD_OUT worse in [${d.HELD_OUT.worseRecallIn.join(', ')}] lessDilution=${d.HELD_OUT.lessDilution} depth=${d.HELD_OUT.moreDepthWithoutDilution}  |  ALL worse in [${d.ALL.worseRecallIn.join(', ')}] lessDilution=${d.ALL.lessDilution} depth=${d.ALL.moreDepthWithoutDilution}`);
