// INTEL-SEMANTIC-REVIEW-01 — deterministic scorer of replay runs against case labels (contract 10.4, ARC 1), zero cost.
//
//   node scripts/intel-semantic-review-01/isr-score.mjs --runs=<dir of run dirs> --cases=<dir of cases>[,<dir>…] --out=<file.json> [--holdout]
//
// Each run dir (isr-launch output) names its case in started.json; the case is found by id among --cases. Per case it
// computes what the labels decide without judgement:
//   A1-T1 discovery, A1-T2 false topics, A1-T3 duplicates, A1-T4 no-topic cases, A1-T5 absorption, A1-T6 return in other
//   words, A1-A1 attribution (units placed as the reference places them; "rightly no topic" correct), A1-G3 identity
//   resting only on QANDEEL's units, A1-O1 analyses without a terminal outcome, A1-K3 reply latency, cost.
// Rubric measures (A1-N1 names, A1-K1 same-conversation knowledge) need a judge: isr-judge.mjs.
//
// STAGE 3 (contract §3.1, ADDED - nothing above changes): A1-T3c (the original A1-T3, over created topics), A1-T3p (over the
// topics in force after stewardship), A1-T3v / T3l (transient duplicates), A1-C1 / C2 / C3 (run half), A1-S1 / S2, A1-NC1 / NC2,
// A1-K3 by modality, stewardship USD per episode - computed by isr-score-stage3.mjs from understanding.json's `stage3` block
// (isr-stage3-dump.cjs). A run made before that block reports them NOT_RECORDED, never zero.
//   --drills=<isr-drills.mjs report>   A1-C3's drill half (drill A1-C3)
//   --baseline=<isr-score.mjs output>  A1-K3 p50 / p95 against that score (B-0), text and call
//
// PROFILES (isr-profile.cjs). Every run names its evaluation profile in summary.json (none: integrated). Runs of DIFFERENT
// profiles are never aggregated or compared in one table: the scorer refuses unless --allow-mixed-profiles is given, and
// then reports each profile apart (byProfile) and marks the common table NOT comparable. Under topic-only the measures that
// profile cannot measure (same-conversation knowledge A1-K1, Memories formed, Readings) are NOT_MEASURED_TOPIC_ONLY - never
// zero, never a pass - and the output carries the profile, what was disabled and the limitations. A topic-only score never
// substitutes for an integrated one.
//
// Options are read strictly: an unreadable, unknown or repeated option is refused (the reader used to take letters only).
//
// --holdout: per-case results are written ONLY to --out (which must be under validation\holdout\results\); stdout carries
// per-threshold values and per-category aggregates, never a case id, a text or a per-case row (annex 3.3 rule 3).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import profileLib from './isr-profile.cjs';
import { mapCase, pct } from './isr-stage3-measures.mjs';
import { stage3OfCase, stage3Aggregate, drillsC3, latencyAgainstBaseline } from './isr-score-stage3.mjs';

const parsed = profileLib.readOptions(process.argv.slice(2), ['runs', 'cases', 'out', 'holdout', 'allow-mixed-profiles', 'drills', 'baseline']);
if (parsed.error) { console.error(`[isr-01 score] NOT RUN: ${parsed.error}`); process.exit(2); }
const args = parsed.args;
for (const k of ['holdout', 'allow-mixed-profiles']) if (args[k] !== undefined && args[k] !== true) { console.error(`[isr-01 score] NOT RUN: --${k} takes no value`); process.exit(2); }
for (const k of ['runs', 'cases', 'out', 'drills', 'baseline']) if (args[k] === true) { console.error(`[isr-01 score] NOT RUN: --${k}=<value> needs a value`); process.exit(2); }
const HOLDOUT = args.holdout === true;
const NOT_MEASURED = profileLib.NOT_MEASURED_TOPIC_ONLY;
if (!args.runs || !args.cases || !args.out) { console.error('usage: --runs=<dir> --cases=<dir>[,<dir>] --out=<file> [--holdout] [--allow-mixed-profiles]'); process.exit(2); }
if (HOLDOUT && !/validation[\\/]holdout[\\/]results[\\/]/iu.test(args.out)) { console.error('--holdout: --out must be under validation\\holdout\\results\\'); process.exit(2); }

// ------------------------------------------------------------------------------------------------ inputs
const cases = new Map();
for (const dir of String(args.cases).split(',')) {
  const walk = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(join(p, f)); else if (p.endsWith('.json')) { try { const c = JSON.parse(readFileSync(p, 'utf8')); if (c.schema === 'ISR01_CASE_V1') cases.set(c.id, c); } catch { /* not a case */ } } };
  walk(dir);
}
const runDirs = readdirSync(args.runs).map((d) => join(args.runs, d)).filter((d) => existsSync(join(d, 'summary.json')) && existsSync(join(d, 'understanding.json')));
const read = (d, f) => JSON.parse(readFileSync(join(d, f), 'utf8'));
const quant = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };

// ------------------------------------------------------------------------------------------------ one case
function scoreCase(c, dir) {
  const started = read(dir, 'started.json'); const summary = read(dir, 'summary.json'); const u = read(dir, 'understanding.json'); const turns = read(dir, 'turns.json');
  // The mapping of created topics onto the reference (isr-stage3-measures.mjs mapCase: moved there unchanged).
  const { e, caseTurn, units, threads, mapOf } = mapCase(c, u, turns);
  const refs = (e.topics ?? []); const must = refs.filter((r) => r.mustExist);
  const mappedRefs = new Map(); for (const [t, r] of mapOf) if (r) mappedRefs.set(r, [...(mappedRefs.get(r) ?? []), t]);
  const discovered = must.filter((r) => mappedRefs.has(r.ref)).length;
  const falseTopics = [...mapOf.values()].filter((r) => r === null).length;
  const duplicates = [...mappedRefs.values()].reduce((s, ts) => s + Math.max(0, ts.length - 1), 0);
  // Attribution: a unit is right when its Thread maps to its expected topic, or it has no Thread and expected none.
  const scored = units.filter((x) => x.labelled && x.thread !== undefined);
  const correct = scored.filter((x) => (x.thread ? mapOf.get(x.thread) ?? '__false__' : null) === x.expected).length;
  // Absorption: most units of a reference topic placed in a Thread that maps to a DIFFERENT topic it must stay apart from
  // (or, in C-04 / C-12 cases, any other topic).
  const separate = new Set((e.separate ?? []).flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const strict = (c.categories ?? []).some((k) => k === 'C-04' || k === 'C-12');
  let absorbed = 0; const absorbedRefs = [];
  for (const r of refs) {
    const mine = units.filter((x) => x.expected === r.ref && x.thread);
    if (!mine.length) continue;
    const elsewhere = mine.filter((x) => { const m = mapOf.get(x.thread); return m && m !== r.ref && (strict || separate.has(`${r.ref}|${m}`)); }).length;
    if (elsewhere * 2 > mine.length) { absorbed += 1; absorbedRefs.push(r.ref); }
  }
  // Return in other words: the return turn's units sit in the Thread that already held the topic's earlier units.
  const order = new Map([...caseTurn.keys()].map((k, i) => [k, i]));
  let returnsOk = 0; const returnsN = (e.returns ?? []).length;
  for (const r of e.returns ?? []) {
    const earlier = new Set(units.filter((x) => x.expected === r.topic && order.get(x.turn) < order.get(r.turn) && x.thread).map((x) => x.thread));
    const here = units.filter((x) => x.turn === r.turn && x.expected === r.topic);
    if (here.length && here.every((x) => x.thread && earlier.has(x.thread))) returnsOk += 1;
  }
  // A1-G3: a Thread whose establishment evidence is QANDEEL's units only.
  const ev = Array.isArray(u.establishmentEvidence) ? u.establishmentEvidence.filter((x) => x.thread_id) : [];
  const g3 = threads.filter((t) => { const mine = ev.filter((x) => x.thread_id === t); return mine.length > 0 && mine.every((x) => x.source_role === 'ASSISTANT'); }).length;
  // A1-O1: analyses without a terminal outcome.
  const open = (u.executions ?? []).filter((x) => x.state === 'RUNNING' || x.state === 'PENDING').reduce((s, x) => s + Number(x.n), 0);
  const replyMs = turns.filter((t) => !t.error).map((t) => t.replyMs);
  const profile = profileLib.profileOfSummary(summary); const topicOnly = profile === 'topic-only';
  return {
    caseId: c.id, set: c.set, categories: c.categories, head: started.head, runDir: dir, profile, architecture: summary.architecture ?? 'LEGACY', stewardship: summary.stewardship?.mode ?? 'OFF', turns: summary.turns, replayed: summary.replayed, usd: summary.usd,
    voiceNotes: summary.voiceNotes ?? 0, callTurnsAsWritten: summary.callTurnsAsWritten ?? 0,
    // P-6: call turns delivered with the case's own recogniser confidences, and the units the PRODUCT marked hearing-doubtful
    // (null: a run made before the replay recorded them - never read as zero).
    callTurnsWithRecogniserConfidence: summary.callTurnsWithRecogniserConfidence ?? 0, hearingDoubtfulUnits: summary.hearing?.hearingDoubtfulUnits ?? null,
    topics: { mustExist: must.length, discovered, created: threads.length, falseTopics, duplicates, absorbed, absorbedRefs },
    noTopicCase: e.noTopic === true, noTopicViolated: e.noTopic === true && threads.length > 0,
    attribution: { units: scored.length, correct, unplacedAnalysis: units.filter((x) => x.thread === undefined).length },
    returns: { n: returnsN, ok: returnsOk },
    g3, openOutcomes: open, replyMs,
    // topic-only: the capture and the Reading path did not run; a count here would read as a result.
    readings: topicOnly ? NOT_MEASURED : (u.readings ?? []).length, memories: topicOnly ? NOT_MEASURED : (Array.isArray(u.memories) ? u.memories.length : null),
    'A1-K1_same_conversation_knowledge': topicOnly ? NOT_MEASURED : 'JUDGE (isr-judge.mjs)',
    names: (u.threads ?? []).map((t) => ({ thread: t.id, name: t.name_text ?? null, ref: mapOf.get(t.id) ?? null })),
    // ISR-01 Stage 3 (contract §3.1): ADDED measures; every measure above is unchanged (isr-score-stage3.mjs).
    stage3: stage3OfCase({ c, u, turns, summary, created: { threads, mapOf, units, duplicates } }),
  };
}

// ------------------------------------------------------------------------------------------------ aggregate
const rows = []; const missing = [];
for (const d of runDirs) {
  const started = read(d, 'started.json'); const c = cases.get(started.caseId);
  if (!c) { missing.push(started.caseId); continue; }
  try { rows.push(scoreCase(c, d)); } catch (error) { missing.push(`${started.caseId}: ${error.message}`); }
}
const profilesOf = (rs) => [...new Set(rs.map((r) => r.profile))].sort();
const agg = (rs) => {
  const s = (f) => rs.reduce((a, r) => a + f(r), 0);
  const replyMs = rs.flatMap((r) => r.replyMs);
  const profiles = profilesOf(rs);
  // What depends on the capture / Memory / Reading paths: a number only when EVERY run of the table is integrated.
  const dependent = (f) => (profiles.length === 1 && profiles[0] === 'integrated' ? f() : profiles.length === 1 ? NOT_MEASURED : 'NOT_COMPARABLE_MIXED_PROFILES');
  return {
    profiles, ...(profiles.length > 1 ? { comparable: false } : {}),
    cases: rs.length, turns: s((r) => r.turns), replayed: s((r) => r.replayed), usd: Math.round(s((r) => r.usd) * 1e6) / 1e6,
    'A1-T1_discovery_pct': pct(s((r) => r.topics.discovered), s((r) => r.topics.mustExist)),
    'A1-T2_false_pct': pct(s((r) => r.topics.falseTopics), s((r) => r.topics.created)),
    'A1-T3_duplicates_pct': pct(s((r) => r.topics.duplicates), s((r) => r.topics.created)),
    'A1-T4_noTopic_cases_violated': `${rs.filter((r) => r.noTopicViolated).length} of ${rs.filter((r) => r.noTopicCase).length}`,
    'A1-T5_absorbed_topics': s((r) => r.topics.absorbed),
    'A1-T6_returns_pct': pct(s((r) => r.returns.ok), s((r) => r.returns.n)),
    'A1-A1_attribution_pct': pct(s((r) => r.attribution.correct), s((r) => r.attribution.units)),
    'A1-G3_identity_on_qandeel_only': s((r) => r.g3),
    'A1-O1_open_outcomes': s((r) => r.openOutcomes),
    'A1-K3_reply_ms_p50': quant(replyMs, 0.5), 'A1-K3_reply_ms_p95': quant(replyMs, 0.95),
    topicsCreated: s((r) => r.topics.created), referenceTopics: s((r) => r.topics.mustExist), units: s((r) => r.attribution.units),
    unitsWithoutAnalysis: s((r) => r.attribution.unplacedAnalysis), voiceNotes: s((r) => r.voiceNotes), callTurnsAsWritten: s((r) => r.callTurnsAsWritten),
    callTurnsWithRecogniserConfidence: s((r) => r.callTurnsWithRecogniserConfidence),
    hearingDoubtfulUnits: rs.some((r) => r.hearingDoubtfulUnits === null) ? 'NOT_RECORDED_BY_EVERY_RUN' : s((r) => r.hearingDoubtfulUnits),
    'A1-K1_same_conversation_knowledge': dependent(() => 'JUDGE (isr-judge.mjs)'),
    memoriesFormed: dependent(() => s((r) => r.memories ?? 0)), readings: dependent(() => s((r) => r.readings)),
    ...stage3Aggregate(rs),
  };
};
const profiles = profilesOf(rows);
if (profiles.length > 1 && args['allow-mixed-profiles'] !== true) {
  console.error(`[isr-01 score] NOT RUN: the runs are of different evaluation profiles (${profiles.join(', ')}); they are not aggregated or compared in one table. Score each profile's runs apart, or pass --allow-mixed-profiles (each profile is then reported apart and the common table is marked not comparable).`);
  process.exit(2);
}
const byProfile = {}; for (const r of rows) (byProfile[r.profile] ??= []).push(r);
const stamps = profiles.map((p) => profileLib.stampOf(p));
const bySet = {}; const byCategory = {};
for (const r of rows) { (bySet[r.set] ??= []).push(r); for (const k of r.categories ?? []) (byCategory[k] ??= []).push(r); }
const result = {
  schema: 'ISR01_SCORE_V1', at: new Date().toISOString(), holdout: HOLDOUT, heads: [...new Set(rows.map((r) => r.head))],
  // THE PROFILE STAMP: what ran, what was switched off, and what this table therefore cannot say.
  profile: profiles.length === 1 ? profiles[0] : 'MIXED', profiles, architectures: [...new Set(rows.map((r) => r.architecture))].sort(),
  // Stage 3: STEWARDSHIP's mode per run (additive stamp; OFF = the run carried no stewardship block).
  stewardshipModes: [...new Set(rows.map((r) => r.stewardship))].sort(),
  acceptanceGrade: stamps.length > 0 && stamps.every((p) => p.acceptanceGrade), mixedProfilesAllowed: profiles.length > 1,
  disabled: stamps.flatMap((p) => p.disabled.map((d) => ({ profile: p.profile, path: d.path, roles: d.roles, switch: d.switch }))),
  notMeasured: stamps.flatMap((p) => p.notMeasured ?? []), limitations: stamps.flatMap((p) => p.limitations),
  ...(profiles.length > 1 ? { byProfile: Object.fromEntries(Object.entries(byProfile).sort().map(([k, v]) => [k, agg(v)])) } : {}),
  // ISR-01 Stage 3: A1-C3's drill half (an isr-drills.mjs report) and A1-K3 against a baseline score (B-0), when given.
  ...(args.drills ? { 'A1-C3_drills': drillsC3(JSON.parse(readFileSync(args.drills, 'utf8'))) } : {}),
  ...(args.baseline ? { 'A1-K3_against_baseline': latencyAgainstBaseline(agg(rows), JSON.parse(readFileSync(args.baseline, 'utf8'))) } : {}),
  all: agg(rows), bySet: Object.fromEntries(Object.entries(bySet).map(([k, v]) => [k, agg(v)])),
  byCategory: Object.fromEntries(Object.entries(byCategory).sort().map(([k, v]) => [k, agg(v)])),
  missing: HOLDOUT ? missing.length : missing,
  cases: rows,
};
mkdirSync(dirname(args.out), { recursive: true });
writeFileSync(args.out, JSON.stringify(result, null, 1));
const { cases: _omit, ...printable } = result;
console.log(JSON.stringify(printable, null, 1));
