// ANDEEL — FULL IDENTITY MIGRATION-01: apply the rename to the working tree (plan §4).
//
// Usage (in an ISOLATED worktree, never in a workstream with uncommitted work):
//   node scripts/andeel-identity/apply.mjs --layers L1[,DB] [--report <dir>]
//
// Changes only occurrences that a MIGRATE rule of an enabled layer classifies. KEEP rules, historical pins,
// editorial files (active governance docs, consent sources) and Arabic text are never touched. Path renames use
// `git mv`. The program is idempotent: a second run on its own output changes nothing (it exits 0 and reports 0).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { activeScripts, classifyPath, frozenFiles, mapName, mapPath, occurrencesOf, readText, trackedFiles } from './classify.mjs';

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const layers = new Set((option('--layers') ?? '').split(',').filter(Boolean));
if (layers.size === 0) { console.error('usage: apply.mjs --layers L1[,DB] [--report <dir>]'); process.exit(2); }
const reportDir = option('--report');

const files = trackedFiles();
const active = activeScripts(files);
// Frozen blobs (requirement C): the blob each pinning contract holds, read before any edit.
const frozen = frozenFiles(files);
const blobBefore = new Map(execFileSync('git', ['ls-files', '-s', '-z'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean)
  .map((row) => [row.split('\t')[1], row.split('\t')[0].split(' ')[1]]).filter(([path]) => frozen.has(path)));
const changedFiles = [];
let changedOccurrences = 0;

for (const path of files) {
  const text = readText(path);
  if (!text || !/qandeel/iu.test(text)) continue;
  const enabled = occurrencesOf(path, text, active, files).filter((o) => !o.keep && !o.editorial && layers.has(o.layer) && !/قنديل/u.test(o.text));
  if (!enabled.length) continue;
  const lines = text.split('\n');
  const byLine = new Map();
  for (const o of enabled) byLine.set(o.line, [...(byLine.get(o.line) ?? []), o]);
  for (const [lineNo, list] of byLine) {
    let line = lines[lineNo - 1];
    for (const o of list.sort((a, b) => b.index - a.index)) {
      let start = o.index;
      let replacement = mapName(o.text);
      // English article: "a QANDEEL …" → "an ANDEEL …" (prose only: a word boundary on both sides).
      const before = line.slice(Math.max(0, start - 2), start);
      const after = line[start + o.text.length] ?? '';
      if (/(?:^|[^A-Za-z])[aA] $/u.test(line.slice(Math.max(0, start - 3), start)) && !/[A-Za-z0-9_-]/u.test(after) && before.endsWith(' ')) {
        const article = line[start - 2];
        start -= 2;
        replacement = `${article}n ${replacement}`;
      }
      line = line.slice(0, start) + replacement + line.slice(o.index + o.text.length);
      changedOccurrences += 1;
    }
    lines[lineNo - 1] = line;
  }
  writeFileSync(path, lines.join('\n'));
  changedFiles.push(path);
}

// Re-anchor frozen blobs (requirement C: the historical assertion is recorded, the current one stays byte-exact).
// A pinning contract held the file's pre-migration blob; it now holds the migrated file's blob, and the ledger keeps
// the historical blob, the new one and every contract that pinned it. Nothing is relaxed: still one exact blob.
const reanchored = [];
const pinFiles = files.filter((p) => /^tests\/.+\.test\.mjs$|^database\/tests\//u.test(p));
for (const path of changedFiles.filter((p) => blobBefore.has(p))) {
  const before = blobBefore.get(path);
  const after = execFileSync('git', ['hash-object', path], { encoding: 'utf8' }).trim();
  const contracts = [];
  for (const pin of pinFiles) {
    const text = readText(pin);
    if (!text?.includes(before)) continue;
    writeFileSync(pin, text.split(before).join(after));
    contracts.push(pin);
  }
  reanchored.push({ path: mapPath(path), historicalPath: path, historicalBlob: before, blob: after, contracts });
}
if (reanchored.length) {
  const ledger = 'docs/brand/ANDEEL_FROZEN_BLOB_REANCHOR_LEDGER_v1.json';
  const previous = JSON.parse(readText(ledger) ?? '{"entries":[]}');
  writeFileSync(ledger, `${JSON.stringify({
    record: 'ANDEEL FULL IDENTITY MIGRATION-01: frozen files whose pinning contracts were re-anchored (PO addendum C)',
    entries: [...previous.entries.filter((e) => !reanchored.some((r) => r.historicalPath === e.historicalPath)), ...reanchored],
  }, null, 1)}\n`);
  execFileSync('git', ['add', ledger]);
}

// Paths last, so the content edits above were made under the old paths that `git ls-files` listed.
const moves = [];
if (layers.has('L1')) {
  for (const path of files) {
    if (!/qandeel/iu.test(path)) continue;
    const c = classifyPath(path, active);
    if (c?.keep || c?.editorial) continue;
    const target = mapPath(path);
    if (target === path) continue;
    mkdirSync(dirname(target), { recursive: true });
    execFileSync('git', ['mv', path, target]);
    moves.push([path, target]);
  }
}

const summary = { layers: [...layers], changedFiles: changedFiles.length, changedOccurrences, pathMoves: moves.length, reanchoredBlobs: reanchored.length };
if (reportDir) {
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(join(reportDir, 'apply.json'), JSON.stringify({ summary, changedFiles, moves }, null, 1));
}
console.log(JSON.stringify(summary));
