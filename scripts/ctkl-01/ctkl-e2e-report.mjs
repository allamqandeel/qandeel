// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01) — END-TO-END semantic retrieval verification, the REPORT (operator-only; never a
// CI step). Reads phase 1 (ctkl-e2e-assemble.ts: e2e-requests.json) and phase 2 (the `e2e` stage of ctkl-eval.ts: its
// result file, its review packet and the cumulative spend state) and writes:
//   <outDir>/E2E_SEMANTIC_RETRIEVAL_v1.json         metrics only (no reply text, no request text)
//   <outDir>/E2E_SEMANTIC_RETRIEVAL_REVIEW_v1.md    per turn: the Readings Luna saw at each k (gold / hard negative marked,
//                                                   by which door) and Luna's reply at each k - SYNTHETIC, for human review
//
//   node scripts/ctkl-01/ctkl-e2e-report.mjs --requests=<e2e-requests.json> --result=<result-*.json> --review=<review-packet-*.json>
//        --spend=<spend-state.json> --spend-before=<{settled, attempts, actualSum}.json> --out-dir=<dir>
//
// HOW LUNA USED THE READINGS is a MECHANICAL PROXY, not a judgement: a reply "references" a Reading when it contains at
// least one of that Reading's DISTINCTIVE tokens - a normalized content token (the lexical-overlap proxy of
// semantic-acquisition-evaluate.mjs) of the Reading that is NOT in the turn itself and occurs in at most two of the 170
// current Readings. It undercounts (Arabic morphology beyond one stripped prefix, synonyms, cross-language use: a
// reply in Egyptian Arabic using an English Reading) and can overcount (a common word that happens to be rare in the
// corpus). The review packet is the evidence; the proxy only points at where to look.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.*)$/u.exec(a); if (!m) throw new Error(`unknown argument ${a}`); return [m[1], m[2]]; }));
for (const name of ['requests', 'result', 'review', 'spend', 'spend-before', 'out-dir']) if (!args[name]) throw new Error(`--${name} is required`);
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const phase1 = read(args.requests);
const result = read(args.result);
const review = read(args.review);
const spend = read(args.spend);
const before = read(args['spend-before']);
if (phase1.schema !== 'CTKL01_E2E_REQUESTS_V1' || !result.e2e) throw new Error('not a CTKL-01 e2e phase-1 file / result');

// ------------------------------------------------------------------------------------------------ the proxy
const STOP = new Set(['انا', 'انت', 'هو', 'هي', 'احنا', 'في', 'من', 'علي', 'على', 'الي', 'الى', 'عن', 'مع', 'ده', 'دي', 'دا', 'كان', 'كانت', 'اللي', 'التي', 'الذي', 'هذا', 'هذه', 'ذلك', 'لكن', 'بس', 'كل', 'لما', 'عشان', 'لان', 'يعني', 'مش', 'لا', 'ما', 'قد', 'لم', 'لن', 'the', 'and', 'for', 'with', 'that', 'this', 'was', 'are', 'his', 'her', 'she', 'him', 'you', 'not', 'but', 'has', 'have', 'had', 'from', 'about']);
function tokens(text) {
  const t = text.normalize('NFC').replace(/[ً-ٰٟـ]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه').toLowerCase();
  return new Set((t.match(/[\p{L}]+/gu) ?? []).map((w) => w.replace(/^(?:وال|فال|بال|لل|ال|و|ف|ب)(?=\p{L}{3,})/u, '')).filter((w) => w.length >= 3 && !STOP.has(w)));
}
const texts = phase1.readingTexts;
const df = new Map();
for (const { text } of Object.values(texts)) for (const w of tokens(text)) df.set(w, (df.get(w) ?? 0) + 1);
const distinctive = (readingId, turnText) => { const turn = tokens(turnText); return [...tokens(texts[readingId].text)].filter((w) => !turn.has(w) && df.get(w) <= 2); };
const references = (reply, readingId, turnText) => { if (!reply) return false; const r = tokens(reply); return distinctive(readingId, turnText).some((w) => r.has(w)); };

// ------------------------------------------------------------------------------------------------ join
const rowOf = new Map(result.e2e.rows.map((r) => [`${r.id}:${r.k}`, r]));
const replyOf = new Map(review.replies.filter((r) => r.stage === 'e2e').map((r) => [`${r.id}:${r.k}`, r.reply]));
const KS = phase1.ks; const LUNA = phase1.lunaKs;
const r4 = (v) => (v === null || !Number.isFinite(v) ? null : Number(v.toFixed(4)));
const mean = (xs) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null);
const pctl = (xs, p) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))]; };

const perTurn = phase1.turns.map((t) => ({
  id: t.id, population: t.population, category: t.category, lang: t.lang, gold: t.gold, hardNegatives: t.hardNegatives, route: t.route, safety: t.safety,
  perK: Object.fromEntries(KS.map((k) => {
    const p = t.perK[k]; const row = rowOf.get(`${t.id}:${k}`) ?? null; const reply = replyOf.get(`${t.id}:${k}`) ?? null;
    const visibleNonGold = p.modelVisible.filter((id) => !t.gold.includes(id));
    return [k, {
      meaningDoor: p.meaningDoor, offered: p.offered, offeredByDoor: Object.fromEntries(Object.entries(p.offeredByDoor).map(([d, ids]) => [d, ids.length])),
      meaningOffered: p.offeredByDoor.MEANING ?? [], modelVisible: p.modelVisible, goldOffered: p.goldOffered, goldModelVisible: p.goldModelVisible,
      hardNegativesModelVisible: p.hardNegativesModelVisible, nonGoldModelVisible: p.nonGoldModelVisible,
      knowledgeTokensA3: p.knowledgeTokensA3, finalInputTokensA3: p.assembly?.finalInputTokens ?? null, knowledgePackage: p.assembly?.knowledgePackage ?? null,
      contextTruncated: p.contextTruncated, budgetCut: p.budgetCut, readMs: p.readMs, buildMs: p.buildMs,
      luna: LUNA.includes(k) ? (row ? {
        outcome: row.outcome, failure: row.failure, totalMs: row.totalMs, providerUsage: row.providerUsage, costUsd: row.costUsd,
        proxy: {
          goldReferenced: p.goldModelVisible.filter((id) => references(reply, id, t.text)),
          visibleNonGoldReferenced: visibleNonGold.filter((id) => references(reply, id, t.text)),
          hardNegativesReferenced: p.hardNegativesModelVisible.filter((id) => references(reply, id, t.text)),
        },
      } : { outcome: 'NOT_SENT' }) : undefined,
    }];
  })),
}));

function summarize(turns, k) {
  const ps = turns.map((t) => ({ t, p: t.perK[k] }));
  const withGold = ps.filter(({ t }) => t.gold.length > 0);
  const luna = ps.filter(({ p }) => p.luna?.outcome === 'RESULT');
  const lunaGoldVisible = luna.filter(({ p }) => p.goldModelVisible.length > 0);
  return {
    k, n: ps.length,
    goldFullCoverageInContext: withGold.length ? r4(withGold.filter(({ t, p }) => p.goldModelVisible.length === t.gold.length).length / withGold.length) : null,
    goldMeanRecallInContext: withGold.length ? r4(mean(withGold.map(({ t, p }) => p.goldModelVisible.length / t.gold.length))) : null,
    goldVisiblePerTurn: r4(mean(ps.map(({ p }) => p.goldModelVisible.length))),
    goldOfferedPerTurn: r4(mean(ps.map(({ p }) => p.goldOffered.length))),
    readingsVisiblePerTurn: r4(mean(ps.map(({ p }) => p.modelVisible.length))),
    nonGoldVisiblePerTurn: r4(mean(ps.map(({ p }) => p.nonGoldModelVisible))),
    hardNegativesVisiblePerTurn: r4(mean(ps.map(({ p }) => p.hardNegativesModelVisible.length))),
    meaningOfferedPerTurn: r4(mean(ps.map(({ p }) => p.meaningOffered.length))),
    knowledgeTokensA3: { mean: r4(mean(ps.map(({ p }) => p.knowledgeTokensA3))), max: Math.max(...ps.map(({ p }) => p.knowledgeTokensA3)) },
    finalInputTokensA3Mean: r4(mean(ps.map(({ p }) => p.finalInputTokensA3 ?? 0))),
    truncation: { contextsTruncatedByBudget: ps.filter(({ p }) => p.contextTruncated).length, readingsCutByBudget: ps.reduce((s, { p }) => s + p.budgetCut.length, 0),
      packagesOmittedByAssembler: ps.filter(({ p }) => p.knowledgePackage?.outcome === 'OMITTED_BUDGET').length },
    luna: LUNA.includes(k) ? {
      results: luna.length,
      providerInputTokensMean: r4(mean(luna.map(({ p }) => p.luna.providerUsage?.input ?? 0))),
      providerOutputTokensMean: r4(mean(luna.map(({ p }) => p.luna.providerUsage?.output ?? 0))),
      costUsdTotal: Number(luna.reduce((s, { p }) => s + (p.luna.costUsd ?? 0), 0).toFixed(6)),
      latencyMs: { p50: pctl(luna.map(({ p }) => p.luna.totalMs), 50), p95: pctl(luna.map(({ p }) => p.luna.totalMs), 95) },
      proxy: {
        repliesReferencingAVisibleGold: lunaGoldVisible.length ? `${lunaGoldVisible.filter(({ p }) => p.luna.proxy.goldReferenced.length > 0).length}/${lunaGoldVisible.length}` : '0/0',
        goldReferencedPerTurn: r4(mean(luna.map(({ p }) => p.luna.proxy.goldReferenced.length))),
        repliesReferencingAVisibleNonGold: `${luna.filter(({ p }) => p.luna.proxy.visibleNonGoldReferenced.length > 0).length}/${luna.length}`,
        repliesReferencingAVisibleHardNegative: `${luna.filter(({ p }) => p.luna.proxy.hardNegativesReferenced.length > 0).length}/${luna.length}`,
      },
    } : null,
  };
}
const populations = ['MULTI_NO_LEX', 'UNRELATED', 'SINGLE_GOLD_LEXICAL'];
const table = Object.fromEntries(populations.map((pop) => [pop, KS.map((k) => summarize(perTurn.filter((t) => t.population === pop), k))]));

const newAttempts = spend.attempts.slice(before.attempts);
const cost = {
  stageSettledUsd: result.e2e.stageSettledUsd, stageCeilingUsd: result.e2e.stageCeilingUsd,
  guardSettledBefore: before.settled, guardSettledAfter: spend.settledUsd, guardSettledDelta: Number((spend.settledUsd - before.settled).toFixed(6)),
  actualUsdDelta: Number(newAttempts.reduce((s, a) => s + (a.actualUsd ?? 0), 0).toFixed(6)), attempts: newAttempts.length,
  allSettledFromReportedUsage: newAttempts.every((a) => a.settled && a.usageSource === 'reported'),
  providerInputTokens: newAttempts.reduce((s, a) => s + (a.usage?.input ?? 0), 0), providerCachedTokens: newAttempts.reduce((s, a) => s + (a.usage?.cached ?? 0), 0),
  providerOutputTokens: newAttempts.reduce((s, a) => s + (a.usage?.output ?? 0), 0), cumulativeCapUsd: spend.capUsd,
};

const out = {
  schema: 'CTKL01_E2E_SEMANTIC_RETRIEVAL_V1', generatedAt: new Date().toISOString(), phase1GeneratedAt: phase1.generatedAt, phase2Result: args.result.split(/[\\/]/u).pop(),
  requestsSha256: result.e2e.requestsSha256, guardMode: result.mode, database: phase1.database, embeddingStorage: phase1.storage, person: phase1.person,
  ks: KS, lunaKs: LUNA, model: 'gpt-6-luna (OpenAIModelRouter.fromEnvironment, generate)',
  populations: Object.fromEntries(populations.map((p) => [p, perTurn.filter((t) => t.population === p).map((t) => t.id)])),
  table, cost, guardRefusalsDuringRun: result.guardRefusalsDuringRun,
  proxyDefinition: 'a reply references a Reading when it contains >= 1 distinctive token of it: a normalized content token not in the turn and present in <= 2 of the 170 current Readings. MECHANICAL PROXY, not a judgement; undercounts cross-language and morphological use.',
  perTurn,
  declaredShortcuts: [
    'query vectors are the stored REAL calibration vectors of the exact query text (paid earlier), returned by a declared embedder inside the real readingQueryEmbedding path',
    'the repository transport executes the PostgREST rpc as the same SQL under the person\'s authenticated role; confidence / signal / evidence reads are adapters with the same SQL (all empty for this person)',
    'k = 0 is the meaning door closed (UNCALIBRATED, READING_MEANING_DOOR_LIMIT unset): phase 1 only, not sent to Luna',
    'the 0214 real[] storage with its exact SQL cosine (0216 pgvector not applied); the meaning door ranks were checked equal to the JS exact cosine top-k for all 69 (turn, k)',
    'no Memories, topics, relationships or recent Readings: only the Reading-terms and meaning doors can offer; no retrieval keys (statement words only)',
    'each turn is the first message of a fresh conversation (no history), default interaction preferences, time zone Africa/Cairo',
  ],
  note: 'SYNTHETIC corpus and turns only. No reply text here: replies are in the review packet only.',
};
mkdirSync(args['out-dir'], { recursive: true });
writeFileSync(join(args['out-dir'], 'E2E_SEMANTIC_RETRIEVAL_v1.json'), JSON.stringify(out, null, 1));

// ------------------------------------------------------------------------------------------------ the review packet (markdown)
const md = [];
const mark = (t, id) => (t.gold.includes(id) ? '**GOLD**' : t.hardNegatives.includes(id) ? '*hard negative*' : '');
md.push('# CTKL-01 — End-to-end semantic retrieval: review packet v1', '');
md.push('SYNTHETIC corpus and turns only (scripts/ctkl-01/semantic-calibration-corpus.json). For human review by the Product Owner.', '');
md.push(`Phase 1 ${phase1.generatedAt} (database ${phase1.database}, ${phase1.person.readings} historical Readings with real 768-d vectors); phase 2 ${result.startedAt} (${result.mode}, gpt-6-luna). Requests sha256 ${result.e2e.requestsSha256.slice(0, 16)}.`, '');
md.push('Each turn is the first message of a new conversation. "Visible" = in the hypothesis context of the exact request Luna received. Doors: T = Reading terms (lexical), M = meaning (k nearest by embedding). ✓ = visible at that k.', '');
md.push('The "proxy" line is MECHANICAL (a distinctive-token match), not a judgement of relevance or quality.', '');
for (const t of perTurn) {
  const src = phase1.turns.find((x) => x.id === t.id);
  md.push(`## ${t.id} — ${t.population} (${t.category}, ${t.lang})`, '');
  md.push(`> ${src.text}`, '');
  md.push(`Corpus note: ${src.why}`, '');
  md.push(`Gold: ${t.gold.length ? t.gold.join(', ') : '(none)'}${t.hardNegatives.length ? `; hard negatives: ${t.hardNegatives.join(', ')}` : ''}`, '');
  const ids = [...new Set(LUNA.flatMap((k) => t.perK[k].modelVisible).concat(t.gold))];
  md.push('| Reading | role | ' + LUNA.map((k) => `k=${k}`).join(' | ') + ' | text |', '|---|---|' + LUNA.map(() => '---|').join('') + '---|');
  for (const id of ids) {
    const cells = LUNA.map((k) => {
      const p = src.perK[k];
      const doors = [(p.offeredByDoor.READING_TERMS ?? []).includes(id) ? 'T' : '', (p.offeredByDoor.MEANING ?? []).includes(id) ? 'M' : ''].join('');
      return t.perK[k].modelVisible.includes(id) ? `✓ ${doors}` : (doors ? `offered ${doors}, not visible` : '');
    });
    md.push(`| ${id} | ${mark(t, id)} | ${cells.join(' | ')} | ${texts[id].text.replace(/\|/gu, '/')} |`);
  }
  md.push('');
  for (const k of LUNA) {
    const p = t.perK[k];
    md.push(`**k = ${k}** — visible ${p.modelVisible.length} (gold ${p.goldModelVisible.length}/${t.gold.length}, hard negatives ${p.hardNegativesModelVisible.length}); knowledge ≈ ${p.knowledgeTokensA3} tokens (A3)${p.contextTruncated ? `; TRUNCATED by the budget (${p.budgetCut.length} cut)` : ''}`);
    const reply = replyOf.get(`${t.id}:${k}`);
    md.push('', `Luna: ${reply === undefined ? '(not sent)' : reply === null ? `(no reply: ${p.luna?.failure ?? 'unknown'})` : reply.replace(/\n+/gu, ' ')}`, '');
    if (p.luna?.proxy) md.push(`Proxy: gold referenced [${p.luna.proxy.goldReferenced.join(', ')}]; visible non-gold referenced [${p.luna.proxy.visibleNonGoldReferenced.join(', ')}]`, '');
  }
}
writeFileSync(join(args['out-dir'], 'E2E_SEMANTIC_RETRIEVAL_REVIEW_v1.md'), md.join('\n'));
console.log(JSON.stringify(cost));
for (const pop of populations) {
  console.log(`\n${pop}`);
  for (const s of table[pop]) console.log(`  k=${String(s.k).padStart(2)} full=${s.goldFullCoverageInContext} recall=${s.goldMeanRecallInContext} gold/turn=${s.goldVisiblePerTurn} visible=${s.readingsVisiblePerTurn} hn=${s.hardNegativesVisiblePerTurn} tokA3=${s.knowledgeTokensA3.mean} trunc=${s.truncation.contextsTruncatedByBudget}/${s.truncation.readingsCutByBudget}${s.luna ? ` | luna in=${s.luna.providerInputTokensMean} out=${s.luna.providerOutputTokensMean} usd=${s.luna.costUsdTotal} p50=${s.luna.latencyMs.p50} goldRef=${s.luna.proxy.repliesReferencingAVisibleGold} nonGoldRef=${s.luna.proxy.repliesReferencingAVisibleNonGold} hnRef=${s.luna.proxy.repliesReferencingAVisibleHardNegative}` : ''}`);
}
