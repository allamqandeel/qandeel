// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01, Task 6 workstream C) - RETRIEVAL USEFULNESS report (operator-only; never a CI step).
// Reads phase 1 (usefulness-requests.json) and, when given, phase 2 (the ctkl-eval result and review packet of a run with
// --stages=usefulness, plus the 18.3b review packet whose k = 1 replies are reused). Writes numbers only (no reply text).
//
//   node scripts/ctkl-01/ctkl-usefulness-report.mjs --requests=<usefulness-requests.json> --out=<report.json>
//        [--result=<result-*.json> --review=<review-packet-*.json> [--previous-review=<18.3b review-packet-*.json>]]
//
// Context figures are per (turn, mode) of what Luna would receive (model-visible Readings). The use proxy is 18.3b's, verbatim
// in intent: a reply USES a Reading when it shares a distinctive token with it - absent from the turn and present in at most 2
// of the 170 Readings. It is a pointer for the review packet, not a judgement.
import { readFileSync, writeFileSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.*)$/u.exec(a); if (!m) throw new Error(`unknown argument ${a}`); return [m[1], m[2]]; }));
if (!args.requests || !args.out) throw new Error('--requests and --out are required');
const file = JSON.parse(readFileSync(args.requests, 'utf8'));
if (file.schema !== 'CTKL01_USEFULNESS_REQUESTS_V1') throw new Error('not a usefulness phase-1 file');
const MODES = file.modes;
const r3 = (x) => (x === null || !Number.isFinite(x) ? null : Number(x.toFixed(3)));
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const pct = (xs, p) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))]; };

function context(turns) {
  const out = { turns: turns.length };
  for (const mode of MODES) {
    const rows = turns.map((t) => ({ t, m: t.perMode[mode] }));
    const withGold = rows.filter(({ t }) => t.gold.length);
    out[mode] = {
      goldRecall: r3(mean(withGold.map(({ t, m }) => m.goldModelVisible.length / t.gold.length))),
      allGoldVisible: r3(mean(withGold.map(({ t, m }) => (m.goldModelVisible.length === t.gold.length ? 1 : 0)))),
      // Where the best-placed gold Reading sits in what Luna reads (the fused order the budget spends): 1 / (place), 0 when no
      // gold is visible; and the share of turns whose FIRST Reading is gold. Placement only - the visible set is goldRecall's.
      goldReciprocalRank: r3(mean(withGold.map(({ t, m }) => { const at = t.gold.map((g) => m.modelVisible.indexOf(g)).filter((i) => i >= 0); return at.length ? 1 / (Math.min(...at) + 1) : 0; }))),
      goldFirst: r3(mean(withGold.map(({ t, m }) => (t.gold.includes(m.modelVisible[0]) ? 1 : 0)))),
      visiblePerTurn: r3(mean(rows.map(({ m }) => m.modelVisible.length))),
      nonGoldPerTurn: r3(mean(rows.map(({ m }) => m.nonGoldModelVisible))),
      hardNegativesPerTurn: r3(mean(rows.map(({ m }) => m.hardNegativesModelVisible.length))),
      meaningOfferedPerTurn: r3(mean(rows.map(({ m }) => (mode.startsWith('ADAPTIVE') ? m.meaningOffered.length : Math.min(Number(mode.slice(1)) || 0, 64))))),
      supersededVisible: rows.reduce((s, { m }) => s + m.supersededVisible, 0),
      budgetCutTurns: rows.filter(({ m }) => m.budgetCut > 0).length,
      knowledgeTokensA3: r3(mean(rows.map(({ m }) => m.knowledgeTokensA3))),
      finalInputTokens: r3(mean(rows.map(({ m }) => m.assembly?.finalInputTokens ?? 0))),
      readMsP50: pct(rows.map(({ m }) => m.readMs).filter((x) => x !== null), 50),
      readMsP95: pct(rows.map(({ m }) => m.readMs).filter((x) => x !== null), 95),
    };
  }
  return out;
}

const T = file.turns;
const groups = {
  ALL_WITH_GOLD: T.filter((t) => t.gold.length), MULTI_NO_LEX_18_3B: T.filter((t) => t.population === 'MULTI_NO_LEX'), MULTI_GOLD: T.filter((t) => t.gold.length >= 2),
  UNRELATED: T.filter((t) => t.category === 'UNRELATED'), PEOPLE: T.filter((t) => t.people), CROSS_TOPIC: T.filter((t) => t.crossTopic),
  ...Object.fromEntries([...new Set(T.map((t) => t.category))].map((c) => [c, T.filter((t) => t.category === c)])),
  ...Object.fromEntries([...new Set(T.map((t) => t.lang))].map((l) => [`lang:${l}`, T.filter((t) => t.lang === l && t.gold.length)])),
};
const report = {
  schema: 'CTKL01_USEFULNESS_REPORT_V1', label: 'LOCAL REAL (exact SQL cosine over real[] on a fresh chain; REAL PROVIDER vectors reused from the calibration run)',
  requestsGeneratedAt: file.generatedAt, storage: file.storage, oracle: file.oracle,
  differences: T.reduce((m, t) => ({ ...m, [t.difference]: (m[t.difference] ?? 0) + 1 }), {}),
  k1ReuseFor18_3b: { turns: T.filter((t) => t.in18_3b).length, sameReadings: T.filter((t) => t.reuseK1?.sameReadings).length, sameOrder: T.filter((t) => t.reuseK1?.sameOrder).length },
  send: { total: file.send.length, K1: file.send.filter((s) => s.mode === 'K1').length, ADAPTIVE: file.send.filter((s) => s.mode === 'ADAPTIVE').length, turns: [...new Set(file.send.map((s) => s.id))] },
  context: Object.fromEntries(Object.entries(groups).map(([g, ts]) => [g, context(ts)])),
};

// ------------------------------------------------------------------------------------------------ phase 2, when given
if (args.result && args.review) {
  const result = JSON.parse(readFileSync(args.result, 'utf8'));
  const review = JSON.parse(readFileSync(args.review, 'utf8')).replies.filter((r) => r.stage === 'usefulness');
  const previous = args['previous-review'] ? JSON.parse(readFileSync(args['previous-review'], 'utf8')).replies.filter((r) => r.stage === 'e2e' && r.k === 1) : [];
  const texts = file.readingTexts;
  const norm = (s) => (s ?? '').normalize('NFC').replace(/[ً-ٰٟـ]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه').toLowerCase();
  const toks = (s) => new Set((norm(s).match(/[\p{L}]{4,}/gu) ?? []));
  const df = new Map();
  for (const r of Object.values(texts)) for (const w of toks(r.text)) df.set(w, (df.get(w) ?? 0) + 1);
  const uses = (reply, turnText, readingId) => { const tt = toks(turnText); const rt = toks(texts[readingId].text); for (const w of toks(reply)) if (!tt.has(w) && rt.has(w) && (df.get(w) ?? 99) <= 2) return true; return false; };
  const replyOf = (id, mode) => review.find((r) => r.id === id && r.mode === mode)?.reply ?? (mode === 'K1' ? previous.find((r) => r.id === id)?.reply ?? null : null);
  const rows = result.usefulness?.rows ?? [];
  const compared = [];
  for (const id of report.send.turns) {
    const t = T.find((x) => x.id === id);
    const pair = {};
    for (const mode of ['K1', 'ADAPTIVE']) {
      const reply = replyOf(id, mode);
      const m = t.perMode[mode];
      pair[mode] = reply === null ? null : {
        goldVisible: m.goldModelVisible.length, goldUsed: m.goldModelVisible.filter((g) => uses(reply, t.text, g)).length,
        nonGoldVisible: m.nonGoldModelVisible, nonGoldUsed: m.modelVisible.filter((v) => !t.gold.includes(v) && uses(reply, t.text, v)).length,
        replyChars: reply.length, source: review.some((r) => r.id === id && r.mode === mode) ? 'THIS_RUN' : 'REUSED_18_3B',
      };
    }
    compared.push({ id, category: t.category, lang: t.lang, population: t.population, ...pair });
  }
  const sum = (mode, key) => compared.reduce((s, c) => s + (c[mode]?.[key] ?? 0), 0);
  report.luna = {
    label: result.mode === 'paid' ? 'REAL PROVIDER' : 'SIMULATED (zero cost; the settled figure is the paid-cost estimate)', mode: result.mode,
    stage: { sent: result.usefulness?.sent ?? null, results: result.usefulness?.results ?? null, failed: result.usefulness?.failed ?? null, latencyMs: result.usefulness?.latencyMs ?? null,
      settledUsd: result.usefulness?.stageSettledUsd ?? null, ceilingUsd: result.usefulness?.stageCeilingUsd ?? null, incomplete: result.usefulness?.incomplete ?? null },
    costByMode: Object.fromEntries(['K1', 'ADAPTIVE'].map((mode) => { const xs = rows.filter((r) => r.mode === mode && r.outcome === 'RESULT'); return [mode, { n: xs.length, meanUsd: r3(mean(xs.map((r) => r.costUsd)) * 1000) / 1000, meanInputTokens: r3(mean(xs.map((r) => r.providerUsage?.input ?? r.usage?.promptTokens ?? 0))) }]; })),
    useProxy: { pairs: compared.length, K1: { goldVisible: sum('K1', 'goldVisible'), goldUsed: sum('K1', 'goldUsed'), nonGoldUsed: sum('K1', 'nonGoldUsed') },
      ADAPTIVE: { goldVisible: sum('ADAPTIVE', 'goldVisible'), goldUsed: sum('ADAPTIVE', 'goldUsed'), nonGoldUsed: sum('ADAPTIVE', 'nonGoldUsed') } },
    compared,
  };
}
writeFileSync(args.out, JSON.stringify(report, null, 1));
console.log(`[ctkl-01 usefulness-report] ${T.length} turns; differences ${JSON.stringify(report.differences)}; send ${report.send.total}; written ${args.out}`);
