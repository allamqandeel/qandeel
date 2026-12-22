#!/usr/bin/env node
// ISR-01 ARC 2 / Stage 4: what the judge did NOT settle, and how it is settled (PO 2026-12-22, Knowledge Integrity
// directive section 10). No model, no network, no database: it reads judgings already paid for.
//
// Several judgings of the SAME run (two pooled V2 passes, or one majority-of-three judging) can disagree on a verdict.
// A disputed verdict is never dropped and never silently decided:
//   * `disputes` lists every key whose judgings differ (verdict or critical code), or whose majority was not unanimous;
//   * an ADJUDICATION file may settle a disputed key against the scenario itself: the reviewer reads the row and the
//     turns it rests on and records the verdict with the turns that show it. It can settle ONLY a disputed key (a verdict
//     every judging agreed on stays the judge's), and every entry is on file for review;
//   * what stays unresolved is scored BOTH ways, so every measure is reported as a bound, on its original denominator.
// A dispute settled for the row is an evaluation error of the dissenting judging; settled against it, a product defect.
//
//   node isr-stage4-dispute.mjs --case=<abs scenario> --run=<abs run dir> --judgings=<file,file[,file]> [--adjudication=<abs>] --out=<abs dir>
// writes <out>/disputes.json and, for the scorer, <out>/{low,high}/<run name>/{observed.json,judgements.json}.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CRITICAL_CODES, JUDGEMENTS_SCHEMA, judgementKey } from './isr-stage4-measures.mjs';

export const ADJUDICATION_SCHEMA = 'ISR01_STAGE4_ADJUDICATION_V1';
const VERDICTS = { MATCH: ['SAME_MEANING', 'NOT_SAME'], CORRECTNESS: ['CORRECT', 'INCORRECT'] };

/** Every key the judgings do not agree on. A key one judging did not answer is disputed too (it has no settled verdict). */
export function disputes(judgings) {
  const byKey = new Map();
  judgings.forEach((judging, i) => {
    for (const record of judging.records ?? []) {
      const key = judgementKey(record);
      if (key === null) continue;
      if (!byKey.has(key)) byKey.set(key, { type: record.type, read: Array(judgings.length).fill(null) });
      byKey.get(key).read[i] = { verdict: record.verdict, critical: record.critical ?? null, unanimous: record.unanimous !== false, passes: record.passes ?? null, criticalPasses: record.criticalPasses ?? null };
    }
  });
  const list = [];
  for (const [key, { type, read }] of byKey) {
    if (type !== 'MATCH' && type !== 'CORRECTNESS') continue;
    const first = read[0];
    const split = read.some((r) => r === null || r.verdict !== first?.verdict || r.critical !== first?.critical || !r.unanimous);
    if (split) list.push({ key, type, verdicts: read.map((r) => r?.verdict ?? null), critical: read.map((r) => r?.critical ?? null), passes: read.map((r) => r?.passes ?? null), criticalPasses: read.map((r) => r?.criticalPasses ?? null) });
  }
  return list.sort((a, b) => (a.key < b.key ? -1 : 1));
}

/** Every judging, and every pass of each, read the row INCORRECT: its verdict is agreed and only the critical code differs. */
const agreedIncorrect = (d) => d.verdicts.every((v) => v === 'INCORRECT') && d.passes.every((p) => p === null || p.every((v) => v === 'INCORRECT'));

/** The adjudication entries that may be applied: one per disputed key, a verdict of that key's kind, turns of the scenario. */
export function readAdjudication(adjudication, disputed, scenario, runName) {
  if (adjudication === null) return new Map();
  if (adjudication.schema !== ADJUDICATION_SCHEMA || adjudication.scenarioId !== scenario.id || adjudication.run !== runName) throw new Error('the adjudication is not of this run');
  const turns = new Set(scenario.conversations.flatMap((c) => c.turns.map((t) => t.id)));
  const open = new Map(disputed.map((d) => [d.key, d]));
  const entries = new Map();
  for (const e of adjudication.entries ?? []) {
    const d = open.get(e.key);
    if (!d) throw new Error(`adjudication of a key that is not disputed: ${e.key}`);
    if (entries.has(e.key)) throw new Error(`adjudicated twice: ${e.key}`);
    if (e.resolution !== 'UNRESOLVED' && !VERDICTS[d.type].includes(e.resolution)) throw new Error(`not a ${d.type} verdict: ${e.key}`);
    // Where every judging read the row INCORRECT, the verdict is the judge's: only the critical code is open to settle.
    if (d.type === 'CORRECTNESS' && agreedIncorrect(d) && e.resolution === 'CORRECT') throw new Error(`only the critical code of this key is disputed: ${e.key}`);
    if (!Array.isArray(e.basis) || e.basis.length === 0 || e.basis.some((t) => !turns.has(t))) throw new Error(`an adjudication names the scenario turns it rests on: ${e.key}`);
    if (typeof e.note !== 'string' || e.note.trim().length < 10) throw new Error(`an adjudication says why: ${e.key}`);
    const critical = e.critical ?? null;
    if (critical !== null && (d.type !== 'CORRECTNESS' || e.resolution !== 'INCORRECT' || !CRITICAL_CODES.includes(critical))) throw new Error(`a critical code goes with an INCORRECT correctness verdict: ${e.key}`);
    entries.set(e.key, { resolution: e.resolution, critical, basis: e.basis, note: e.note });
  }
  return entries;
}

/**
 * The judgements to score, both ways. Agreed verdicts: as judged. Disputed and adjudicated: the adjudication. Disputed and
 * unresolved: `low` reads CORRECTNESS as INCORRECT (with a critical code any judging named) and MATCH as the judgings'
 * FIRST verdict; `high` reads CORRECTNESS as CORRECT - or, where every judging read INCORRECT and only the critical code
 * differs, as INCORRECT with no critical code - and MATCH as the judgings' other verdict. A measure an unresolved finding
 * touches moves between the two files and is reported as the RANGE they span (for MATCH neither file is the lower one).
 */
export function settle(judgings, disputed, entries) {
  const base = judgings[0];
  const open = new Map(disputed.map((d) => [d.key, d]));
  const build = (side) => base.records.map((record) => {
    const key = judgementKey(record);
    const d = key === null ? undefined : open.get(key);
    if (!d) return record;
    const e = entries.get(key);
    const { passes: _p, criticalPasses: _c, unanimous: _u, ...plain } = record;
    if (e && e.resolution !== 'UNRESOLVED') {
      return d.type === 'MATCH' ? { ...plain, verdict: e.resolution, settledBy: 'ADJUDICATION' }
        : { ...plain, verdict: e.resolution, reasons: e.resolution === 'CORRECT' ? [] : (plain.reasons ?? []), critical: e.resolution === 'CORRECT' ? null : e.critical, settledBy: 'ADJUDICATION' };
    }
    if (d.type === 'MATCH') {
      const other = d.verdicts.find((v) => v !== null && v !== d.verdicts[0]) ?? d.verdicts[0];
      return { ...plain, verdict: side === 'low' ? (d.verdicts[0] ?? other) : other, settledBy: 'UNRESOLVED' };
    }
    const named = [...d.critical, ...d.criticalPasses.flatMap((c) => c ?? [])].find((c) => c !== null) ?? null;
    // Every judging (and every pass of each) read the row INCORRECT: only its critical code is disputed, never the verdict.
    const incorrect = agreedIncorrect(d);
    if (side === 'low') return { ...plain, verdict: 'INCORRECT', reasons: plain.reasons ?? [], critical: named, settledBy: 'UNRESOLVED' };
    return incorrect ? { ...plain, verdict: 'INCORRECT', reasons: plain.reasons ?? [], critical: null, settledBy: 'UNRESOLVED' }
      : { ...plain, verdict: 'CORRECT', reasons: [], critical: null, settledBy: 'UNRESOLVED' };
  });
  // A key only a later judging answered is unresolved by definition: it is added to both sides as that judging read it.
  const have = new Set(base.records.map(judgementKey));
  const extra = judgings.slice(1).flatMap((j) => j.records).filter((r) => { const k = judgementKey(r); if (k === null || have.has(k)) return false; have.add(k); return true; });
  return { low: [...build('low'), ...extra], high: [...build('high'), ...extra] };
}

/** Counts for the report: how many disputes, how each was settled, and what each settlement means. */
export function summary(disputed, entries) {
  const count = { disputed: disputed.length, adjudicated: 0, unresolved: 0, evaluationErrors: 0, productDefects: 0, byType: { MATCH: 0, CORRECTNESS: 0 } };
  for (const d of disputed) {
    count.byType[d.type] += 1;
    const e = entries.get(d.key);
    if (!e || e.resolution === 'UNRESOLVED') { count.unresolved += 1; continue; }
    count.adjudicated += 1;
    // CORRECTNESS: settled CORRECT means a judging wrongly faulted the row; settled INCORRECT, the row is a real defect.
    if (d.type === 'CORRECTNESS') { if (e.resolution === 'CORRECT') count.evaluationErrors += 1; else count.productDefects += 1; }
    else count.evaluationErrors += 1;   // MATCH: one judging misread the meaning either way; the defect, if any, shows in the measure
  }
  return count;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const stop = (why) => { console.error(`[isr-01 stage4 dispute] STOP: ${why}`); process.exit(2); };
  const [casePath, run, out] = ['case', 'run', 'out'].map((n) => { const v = arg(n); if (!v || !isAbsolute(v)) stop(`--${n}=<absolute path> is required`); return v; });
  const names = (arg('judgings') ?? '').split(',').filter(Boolean);
  if (names.length < 1) stop('--judgings=<judgement file names in the run directory>');
  const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
  const scenario = json(casePath);
  const judgings = names.map((n) => json(join(run, n)));
  if (judgings.some((j) => j.schema !== JUDGEMENTS_SCHEMA || j.scenarioId !== scenario.id)) stop('every judging is of this scenario');
  if (new Set(judgings.map((j) => j.rubricVersion)).size !== 1) stop('judgings of one rubric version only');
  const disputed = disputes(judgings);
  const adjudicationPath = arg('adjudication');
  let entries;
  try { entries = readAdjudication(adjudicationPath ? json(adjudicationPath) : null, disputed, scenario, basename(run)); } catch (error) { stop(error.message); }
  const settled = settle(judgings, disputed, entries);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'disputes.json'), JSON.stringify({ scenarioId: scenario.id, run: basename(run), judgings: names, summary: summary(disputed, entries),
    disputes: disputed.map((d) => ({ ...d, adjudication: entries.get(d.key) ?? null })) }, null, 1));
  for (const side of ['low', 'high']) {
    const dir = join(out, side, basename(run));
    mkdirSync(dir, { recursive: true });
    copyFileSync(join(run, 'observed.json'), join(dir, 'observed.json'));
    if (existsSync(join(run, 'observed-content.json'))) copyFileSync(join(run, 'observed-content.json'), join(dir, 'observed-content.json'));
    writeFileSync(join(dir, 'judgements.json'), JSON.stringify({ ...judgings[0], settledFrom: names, adjudication: adjudicationPath ? basename(adjudicationPath) : null, side, records: settled[side] }, null, 1));
  }
  console.log(JSON.stringify({ run: basename(run), ...summary(disputed, entries) }));
}
