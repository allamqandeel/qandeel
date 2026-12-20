// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1 Stage 3 - the scorer's ADDED measures (contract §3.1), per case and aggregated.
// Imported by isr-score.mjs only; the measures themselves are the pure functions of isr-stage3-measures.mjs. Nothing the
// scorer computed before changes: A1-T3c IS the original A1-T3 number (created topics, never post-processed).
//
// Input per case: understanding.json's `stage3` block (isr-stage3-dump.cjs, written by isr-replay.ts) - the ledger rows
// (content-free), each topic's status in the current projection, unit and episode instants, aliases' instants, and the
// 0282 counts when those tables exist. A run without it reports NOT_RECORDED (never zero, never a pass).
import {
  committedPlacement, distinctPreserved, duplicatesAmong, inForceOf, mapCase, naturalCorrections, overturns, pct, reinstatementsExact,
  stewardshipRemovals, transientDuplicates,
} from './isr-stage3-measures.mjs';

const SCHEMA = 'ISR01_STAGE3_DUMP_V1';
export const NOT_RECORDED = 'NOT_RECORDED';
/** Phase C §11 / Stage 3 contract §4: about USD 0.0025 per episode; the stop line is twice that. */
export const STEWARDSHIP_USD_PER_EPISODE_STOP = 0.005;
const quant = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };
const ms = (iso) => (iso ? Date.parse(iso) : null);

export function stage3OfCase({ c, u, turns, summary, created }) {
  const replyOf = (modality) => turns.filter((t) => !t.error && (modality === 'TEXT' ? (t.modality ?? 'TEXT') === 'TEXT' : t.modality === modality)).map((t) => t.replyMs);
  const base = {
    'A1-T3c': { created: created.threads.length, duplicates: created.duplicates },
    replyMsText: replyOf('TEXT'), replyMsCall: replyOf('SPOKEN_CALL'),
  };
  const dump = u.stage3?.schema === SCHEMA ? u.stage3 : null;
  if (!dump) return { recorded: false, ...base };
  const e = c.expected ?? {};
  const revisions = dump.revisions ?? [];
  const actIdColumn = dump.columns?.actId === true;
  const inForce = inForceOf(dump.status);
  const threads = created.threads;
  const inForceThreads = threads.filter((t) => inForce.has(t));
  // Identity of each created topic: what it was CREATED as (the committed attribution, before any ledger revision).
  const mapCreated = mapCase(c, u, turns, committedPlacement(u)).mapOf;
  const currentPlacement = new Map((Array.isArray(u.unitResults) ? u.unitResults : []).filter((r) => r.cu_id).map((r) => [r.cu_id, r.thread_id ?? null]));
  // The person's corrections: the case turn of each unit, and when each turn's first person unit was committed.
  const unitTurn = new Map(created.units.map((x) => [x.cu, x.turn]));
  const unitAt = new Map((dump.unitTimes ?? []).map((x) => [x.cu, ms(x.at)]));
  const order = c.conversations.flatMap((cv) => cv.turns.map((t) => t.id));
  const turnStart = new Map(order.map((t) => [t, null]));
  for (const x of created.units) { const at = unitAt.get(x.cu); if (at !== null && at !== undefined && (turnStart.get(x.turn) === null || at < turnStart.get(x.turn))) turnStart.set(x.turn, at); }
  const nextTurnStart = new Map(order.map((t, i) => [t, order.slice(i + 1).map((n) => turnStart.get(n)).find((v) => v !== null && v !== undefined) ?? null]));
  const stewardshipUsd = Number(summary.byRole?.STEWARDSHIP?.usd ?? 0);
  const episodes = (dump.episodes ?? []).filter((x) => x.boundaryAt).length;
  return {
    recorded: true, ...base, columns: dump.columns, tables: dump.tables,
    'A1-T3p': { inForce: inForceThreads.length, duplicates: duplicatesAmong(inForceThreads, mapOfCurrent(created.mapOf)).duplicates },
    'A1-T3v': transientDuplicates({ threads: u.threads ?? [], created: threads, mapCreated, revisions, unitTimes: dump.unitTimes, episodes: dump.episodes }),
    'A1-C1C2': stewardshipRemovals({ revisions, mapCreated, mapCurrent: created.mapOf, inForce, threads, separatePairs: e.separate }),
    'A1-C3_run': reinstatementsExact({ revisions, status: dump.status, actIdColumn, currentPlacement }),
    'A1-S1': overturns({ revisions, actIdColumn, unitTimes: dump.unitTimes }),
    'A1-S2': distinctPreserved({ pairs: [...(e.separate ?? []), ...(e.relatedDistinct ?? [])], created: threads, mapCreated, revisions, status: dump.status }),
    'A1-NC': naturalCorrections({ entries: e.topicCorrections, revisions, actIdColumn, unitTurn, turnStart, nextTurnStart, mapCreated, aliases: dump.aliases, pending: dump.pendingCorrections }),
    detachments: revisions.filter((r) => r.kind === 'REATTRIBUTION' && r.detached).length,
    revisionsByAuthor: revisions.reduce((a, r) => ({ ...a, [r.author]: (a[r.author] ?? 0) + 1 }), {}),
    cost: { stewardshipUsd, episodes, perEpisode: episodes ? stewardshipUsd / episodes : null },
  };
}
const mapOfCurrent = (m) => m;

export function stage3Aggregate(rs) {
  const all = rs.map((r) => r.stage3).filter(Boolean);
  const rec = all.filter((x) => x.recorded);
  const sum = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
  const replyText = all.flatMap((x) => x.replyMsText); const replyCall = all.flatMap((x) => x.replyMsCall);
  const out = {
    'A1-T3c_created_duplicates_pct': pct(sum(all, (x) => x['A1-T3c'].duplicates), sum(all, (x) => x['A1-T3c'].created)),
    'A1-K3_text_reply_ms_p50': quant(replyText, 0.5), 'A1-K3_text_reply_ms_p95': quant(replyText, 0.95),
    'A1-K3_call_reply_ms_p50': quant(replyCall, 0.5), 'A1-K3_call_reply_ms_p95': quant(replyCall, 0.95),
    stage3Recorded: `${rec.length} of ${all.length}`,
  };
  if (rec.length === 0) {
    for (const k of ['A1-T3p_current_duplicates_pct', 'A1-T3v_transient', 'A1-T3l_latency_episodes', 'A1-C1_supported_pct', 'A1-C2_wrongly_removed', 'A1-C3_run_reinstatements_exact_pct',
      'A1-S1_overturn', 'A1-S2_distinct_preserved_pct', 'A1-NC1_precision_pct', 'A1-NC2_false_corrections', 'stewardshipUsdPerEpisode']) out[k] = NOT_RECORDED;
    return out;
  }
  const pairs = rec.flatMap((x) => x['A1-T3v']);
  const ended = pairs.filter((p) => p.endedBy);
  const removals = rec.map((x) => x['A1-C1C2']);
  const reinst = rec.flatMap((x) => x['A1-C3_run']);
  const s1 = rec.map((x) => x['A1-S1']);
  const s2 = rec.map((x) => x['A1-S2']);
  const nc = rec.map((x) => x['A1-NC']).filter((x) => x.applicable);
  const usd = sum(rec, (x) => x.cost.stewardshipUsd); const eps = sum(rec, (x) => x.cost.episodes);
  const perEpisode = eps ? usd / eps : null;
  return {
    ...out,
    'A1-T3p_current_duplicates_pct': pct(sum(rec, (x) => x['A1-T3p'].duplicates), sum(rec, (x) => x['A1-T3p'].inForce)),
    'A1-T3p_topics_in_force': sum(rec, (x) => x['A1-T3p'].inForce),
    'A1-T3v_transient': { duplicates: pairs.length, ended: ended.length, endedByMerge: ended.filter((p) => p.endedBy.kind === 'MERGE').length, neverEnded: pairs.length - ended.length,
      unitsVisibleP50: quant(ended.map((p) => p.units), 0.5), unitsVisibleMax: ended.length ? Math.max(...ended.map((p) => p.units)) : null,
      minutesVisibleP50: quant(ended.map((p) => p.minutes).filter((m) => m !== null), 0.5), minutesVisibleMax: ended.length ? Math.max(...ended.map((p) => p.minutes ?? 0)) : null,
      neverEndedUnitsP50: quant(pairs.filter((p) => !p.endedBy).map((p) => p.units), 0.5) },
    'A1-T3l_latency_episodes': { ended: ended.length, p50: quant(ended.map((p) => p.episodes), 0.5), max: ended.length ? Math.max(...ended.map((p) => p.episodes)) : null },
    'A1-C1_supported_pct': pct(sum(removals, (x) => x.supported), sum(removals, (x) => x.removals)), 'A1-C1_removals': sum(removals, (x) => x.removals),
    'A1-C2_wrongly_removed': sum(removals, (x) => x.wrong), 'A1-C2_wrongly_removed_still_in_force': sum(removals, (x) => x.wrongStillInForce),
    'A1-C3_run_reinstatements_exact_pct': pct(reinst.filter((x) => x.exact).length, reinst.length), 'A1-C3_run_reinstatements': reinst.length,
    'A1-C3_run_member_check': reinst.some((x) => x.members === 'NOT_MEASURABLE_WITHOUT_ACT_ID') ? 'NOT_MEASURABLE_WITHOUT_ACT_ID (0281)' : 'ACT_ID',
    'A1-S1_overturn': { grouping: [...new Set(s1.map((x) => x.grouping))], stewardshipActs: sum(s1, (x) => x.acts), overturned: sum(s1, (x) => x.overturned),
      byStewardship: sum(s1, (x) => x.byStewardship), byPerson: sum(s1, (x) => x.byPerson), byOther: sum(s1, (x) => x.byOther),
      ratePct: pct(sum(s1, (x) => x.overturned), sum(s1, (x) => x.acts)), selfReversalWithoutNewEvidence_DEFECTS: sum(s1, (x) => x.defects) },
    'A1-S2_distinct_preserved_pct': pct(sum(s2, (x) => x.preserved), sum(s2, (x) => x.applicable)), 'A1-S2_pairs_applicable': sum(s2, (x) => x.applicable),
    ...(nc.length === 0 ? { 'A1-NC1_precision_pct': 'NOT_APPLICABLE_NO_CORRECTION_SCRIPT', 'A1-NC2_false_corrections': 'NOT_APPLICABLE_NO_CORRECTION_SCRIPT' } : {
      'A1-NC1_precision_pct': pct(sum(nc, (x) => x.appliedIntended), sum(nc, (x) => x.applied)), 'A1-NC1_applied': sum(nc, (x) => x.applied),
      'A1-NC_intended_recall_pct': pct(sum(nc, (x) => x.intendedFound), sum(nc, (x) => x.intendedEntries)),
      'A1-NC2_false_corrections': sum(nc, (x) => x.falseCorrections), 'A1-NC2_negative_entries': sum(nc, (x) => x.negativeEntries),
      'A1-NC_clarification_rate_pct': nc.some((x) => x.pendingCorrections === null) ? 'NOT_RECORDED_0282_ABSENT' : pct(sum(nc, (x) => x.pendingCorrections), sum(nc, (x) => x.pendingCorrections + x.applied)) }),
    detachments: sum(rec, (x) => x.detachments),
    stewardshipUsd: Math.round(usd * 1e6) / 1e6, episodesClosed: eps,
    stewardshipUsdPerEpisode: perEpisode === null ? null : Math.round(perEpisode * 1e6) / 1e6,
    stewardshipCostStopLine: { usdPerEpisode: STEWARDSHIP_USD_PER_EPISODE_STOP, reached: perEpisode !== null && perEpisode >= STEWARDSHIP_USD_PER_EPISODE_STOP },
  };
}

/** A1-C3's drill half: drill `A1-C3` of an isr-drills.mjs report (verdict and scenario pass rate). */
export function drillsC3(report) {
  const d = report?.drills?.['A1-C3'];
  if (!d) return { verdict: 'NOT_IN_DRILLS_REPORT' };
  const n = d.scenarios.length; const ok = d.scenarios.filter((s) => s.ok === true).length;
  return { verdict: d.verdict, scenarios: n, passed: ok, pct: pct(ok, n), pending: d.pending, gitHead: report.gitHead };
}

/** A1-K3 against a baseline score (B-0): p50 / p95 deltas, all turns and by modality, threshold + 5 %. */
export function latencyAgainstBaseline(now, baseline) {
  const b = baseline?.all ?? {};
  const row = (key) => {
    const x = now[key]; const y = b[key];
    if (typeof x !== 'number' || typeof y !== 'number' || y <= 0) return { now: x ?? null, baseline: y ?? null, deltaPct: null };
    const d = Math.round(((x - y) / y) * 1000) / 10;
    return { now: x, baseline: y, deltaPct: d, withinPlus5Pct: d <= 5 };
  };
  return Object.fromEntries(['A1-K3_reply_ms_p50', 'A1-K3_reply_ms_p95', 'A1-K3_text_reply_ms_p50', 'A1-K3_text_reply_ms_p95', 'A1-K3_call_reply_ms_p50', 'A1-K3_call_reply_ms_p95']
    .map((k) => [k, row(k)]));
}
