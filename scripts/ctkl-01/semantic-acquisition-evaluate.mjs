// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's clarification of 2026-12-05 on the meaning door): "I accept k = 1 as a
// provisional development calibration result, but not yet as the final semantic candidate acquisition policy. Please
// preserve and report the evidence comparing larger k values, particularly for queries with multiple genuinely relevant
// historical Readings and no lexical overlap ... Luna should receive sufficient relevant candidates ... subject to
// measured relevance, redundancy and the adaptive token budget." This is that evidence: OFFLINE, over the SYNTHETIC
// calibration corpus and its 768-dimension vectors (the same inputs as semantic-calibration-evaluate.mjs). No network, no
// key, no database, no model: pure arithmetic, plus the ONE input-token estimator (QIR-004 A3) to price what a k offers.
//
//   node --experimental-strip-types scripts/ctkl-01/semantic-acquisition-evaluate.mjs <calibration-vectors-*.json> [<out.json>]
//
// Populations (only CURRENT Readings are candidates and only reachable gold counts, as the door sees them):
//   ALL             every turn with reachable gold
//   MULTI           turns with at least two reachable gold Readings
//   MULTI_NO_LEX    MULTI turns whose text shares NO normalized content token with ANY of their gold Readings (the turns
//                   the lexical door cannot reach at all - what only meaning can bring)
//   UNRELATED       turns with no gold (what a k costs where nothing is relevant)
// Lexical overlap is a deliberately simple, stated proxy of the 0171 door (not its tokenizer): Arabic diacritics and tatweel
// removed, أ/إ/آ→ا, ى→ي, ة→ه, one leading و/ف/ب/ل/ال stripped, Latin lower-cased, tokens of >= 3 letters, a short stop list.
//
// Per k: full coverage (every reachable gold offered), mean gold recall, gold offered per turn, hard negatives admitted,
// unrelated Readings offered, REDUNDANCY (the share of offered pairs whose mutual cosine is above the pair's own similarity
// to the turn - a candidate that is more like another candidate than like the turn), and the offered Readings' estimated
// input tokens (the cost the adaptive budget would have to carry). Nothing is chosen here; the table is the evidence.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { estimateInputTokens } from '../../apps/api/src/model-router/input-token-estimate.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const [vectorsPath, outPath] = process.argv.slice(2);
if (!vectorsPath) { console.error('usage: semantic-acquisition-evaluate.mjs <calibration-vectors-*.json> [<out.json>]'); process.exit(2); }
const corpus = JSON.parse(readFileSync(join(HERE, 'semantic-calibration-corpus.json'), 'utf8'));
const { vectors, dimensions } = JSON.parse(readFileSync(vectorsPath, 'utf8'));
if (dimensions !== 768) throw new Error('the approved configuration is 768 dimensions');

const cosine = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i += 1) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return d / Math.sqrt(na * nb); };
const byId = new Map(corpus.readings.map((r) => [r.id, r]));
const current = corpus.readings.filter((r) => r.status === 'CURRENT');

const STOP = new Set(['انا', 'انت', 'هو', 'هي', 'احنا', 'في', 'من', 'علي', 'على', 'الي', 'الى', 'عن', 'مع', 'ده', 'دي', 'دا', 'كان', 'كانت', 'اللي', 'التي', 'الذي', 'هذا', 'هذه', 'ذلك', 'لكن', 'بس', 'كل', 'لما', 'عشان', 'لان', 'يعني', 'مش', 'لا', 'ما', 'قد', 'لم', 'لن', 'the', 'and', 'for', 'with', 'that', 'this', 'was', 'are', 'his', 'her', 'she', 'him', 'you', 'not', 'but', 'has', 'have', 'had', 'from', 'about']);
function tokens(text) {
  const t = text.normalize('NFC').replace(/[ً-ٰٟـ]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه').toLowerCase();
  return new Set((t.match(/[\p{L}]+/gu) ?? []).map((w) => w.replace(/^(?:وال|فال|بال|لل|ال|و|ف|ب)(?=\p{L}{3,})/u, '')).filter((w) => w.length >= 3 && !STOP.has(w)));
}
const overlaps = (a, b) => { const tb = tokens(b); for (const w of tokens(a)) if (tb.has(w)) return true; return false; };

const turns = corpus.queries.map((q) => {
  const qv = vectors[q.id];
  const scored = current.map((r) => ({ id: r.id, s: cosine(qv, vectors[r.id]) })).sort((a, b) => b.s - a.s);
  const reachable = q.gold.filter((id) => byId.get(id)?.status === 'CURRENT');
  const noLex = reachable.length > 0 && reachable.every((id) => !overlaps(q.text, byId.get(id).text));
  return { ...q, scored, reachable, noLex };
});
const POP = {
  ALL: turns.filter((t) => t.reachable.length > 0),
  MULTI: turns.filter((t) => t.reachable.length >= 2),
  MULTI_NO_LEX: turns.filter((t) => t.reachable.length >= 2 && t.noLex),
  UNRELATED: turns.filter((t) => t.category === 'UNRELATED'),
};

const tokensOf = (id) => estimateInputTokens(byId.get(id).text);
function measure(k, population) {
  let full = 0, recall = 0, gold = 0, hard = 0, hardAll = 0, offered = 0, redundantPairs = 0, pairs = 0, tok = 0;
  for (const t of population) {
    const admitted = t.scored.slice(0, k);
    const ids = new Set(admitted.map((x) => x.id));
    const hit = t.reachable.filter((id) => ids.has(id)).length;
    if (t.reachable.length) { recall += hit / t.reachable.length; if (hit === t.reachable.length) full += 1; }
    gold += hit; offered += admitted.length;
    for (const id of t.hardNegatives) if (byId.get(id)?.status === 'CURRENT') { hardAll += 1; if (ids.has(id)) hard += 1; }
    for (let i = 0; i < admitted.length; i += 1) for (let j = i + 1; j < admitted.length; j += 1) {
      pairs += 1;
      if (cosine(vectors[admitted[i].id], vectors[admitted[j].id]) > Math.max(admitted[i].s, admitted[j].s)) redundantPairs += 1;
    }
    for (const x of admitted) tok += tokensOf(x.id);
  }
  const n = population.length; const r = (v) => Number(v.toFixed(4));
  return { n, fullCoverage: n ? r(full / n) : null, meanRecall: n ? r(recall / n) : null, goldPerTurn: n ? r(gold / n) : null,
    nonGoldPerTurn: n ? r((offered - gold) / n) : null, hardNegativeAdmittedRate: hardAll ? r(hard / hardAll) : null,
    redundantPairShare: pairs ? r(redundantPairs / pairs) : null, offeredTokensPerTurn: n ? r(tok / n) : null };
}
const KS = [1, 2, 3, 5, 8, 10, 16, 32];
const table = Object.fromEntries(Object.entries(POP).map(([name, pop]) => [name, KS.map((k) => ({ k, ...measure(k, pop) }))]));
// Where the gold sits: the rank of every reachable gold Reading among the current Readings (MULTI_NO_LEX), so the k a
// turn needs is visible directly rather than inferred.
const goldRanks = POP.MULTI_NO_LEX.flatMap((t) => t.reachable.map((id) => 1 + t.scored.findIndex((x) => x.id === id))).sort((a, b) => a - b);
const pctl = (v, p) => v.length ? v[Math.min(v.length - 1, Math.max(0, Math.ceil((p / 100) * v.length) - 1))] : null;
const out = {
  schema: 'CTKL01_SEMANTIC_ACQUISITION_EVALUATION_V1', dimensions, currentReadings: current.length,
  populations: Object.fromEntries(Object.entries(POP).map(([k, v]) => [k, v.length])),
  multiNoLexGoldRank: { n: goldRanks.length, p25: pctl(goldRanks, 25), p50: pctl(goldRanks, 50), p75: pctl(goldRanks, 75), p90: pctl(goldRanks, 90), max: goldRanks.at(-1) ?? null },
  multiNoLexTurns: POP.MULTI_NO_LEX.map((t) => ({ id: t.id, lang: t.lang, category: t.category, gold: t.reachable.length,
    goldRanks: t.reachable.map((id) => 1 + t.scored.findIndex((x) => x.id === id)) })),
  table,
  note: 'synthetic corpus only; lexical overlap is a stated proxy, not the 0171 tokenizer; tokens are the A3 estimate (errs high)',
};
if (outPath) writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out.populations), 'MULTI_NO_LEX gold rank', JSON.stringify(out.multiNoLexGoldRank));
for (const [name, rows] of Object.entries(table)) {
  console.log(`\n${name}`);
  for (const x of rows) console.log(`  k=${String(x.k).padStart(2)} full=${x.fullCoverage} recall=${x.meanRecall} gold/turn=${x.goldPerTurn} nonGold/turn=${x.nonGoldPerTurn} hn=${x.hardNegativeAdmittedRate} redundant=${x.redundantPairShare} tokens=${x.offeredTokensPerTurn}`);
}
