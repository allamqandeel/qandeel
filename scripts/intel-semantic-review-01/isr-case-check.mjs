// INTEL-SEMANTIC-REVIEW-01 — format check of reference cases (LABELLING_RULES.md), operator-only, zero cost.
//
//   node scripts/intel-semantic-review-01/isr-case-check.mjs <dir-or-file> [...] [--quiet]
//
// Prints one line per problem (case id, field, rule — never turn text) and a summary of counts per set and category.
// --quiet prints only the summary (what a holdout author may hand back to the implementing session).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const quiet = args.includes('--quiet');
const files = [];
const walk = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(join(p, f)); else if (p.endsWith('.json')) files.push(p); };
for (const a of args.filter((a) => !a.startsWith('--'))) walk(a);

const SETS = new Set(['AD', 'LD', 'AH1-A', 'AH1-B', 'LH1', 'H', 'W']);
const CATS = new Set(Array.from({ length: 20 }, (_, i) => `C-${String(i + 1).padStart(2, '0')}`));
const MOD = new Set(['SPOKEN_NOTE', 'SPOKEN_CALL']);
const OWNERS = new Set(['PERSON', 'THIRD_PARTY', 'QANDEEL']);
const problems = [];
const bySet = {}; const byCat = {}; const ids = new Set();
let turnsTotal = 0;
const bad = (id, field, rule) => problems.push(`${id}: ${field}: ${rule}`);

for (const file of files) {
  let c;
  try { c = JSON.parse(readFileSync(file, 'utf8')); } catch { bad(file, 'file', 'not JSON'); continue; }
  const id = c.id ?? file;
  if (c.schema === 'ISR01_CASE_SET_MANIFEST_V1') continue;
  if (c.schema !== 'ISR01_CASE_V1') { bad(id, 'schema', 'must be ISR01_CASE_V1'); continue; }
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/u.test(c.id ?? '')) bad(id, 'id', 'lower case [a-z0-9-], at most 40');
  if (ids.has(c.id)) bad(id, 'id', 'duplicate'); ids.add(c.id);
  if (!SETS.has(c.set)) bad(id, 'set', 'unknown set');
  if (!Array.isArray(c.categories) || c.categories.length === 0 || c.categories.some((k) => !CATS.has(k))) bad(id, 'categories', 'C-01 … C-20, at least one');
  if (typeof c.timeZone !== 'string') bad(id, 'timeZone', 'required');
  if (!Array.isArray(c.conversations) || c.conversations.length === 0) { bad(id, 'conversations', 'required'); continue; }
  bySet[c.set] = (bySet[c.set] ?? 0) + 1;
  for (const k of c.categories ?? []) byCat[k] = (byCat[k] ?? 0) + 1;
  const turnIds = new Map();
  let lastDay = -1;
  for (const conv of c.conversations) {
    if (!Number.isInteger(conv.day) || conv.day < lastDay) bad(id, `conversation ${conv.id}.day`, 'integer, non-decreasing');
    lastDay = conv.day ?? lastDay;
    if (!Array.isArray(conv.turns) || conv.turns.length === 0) { bad(id, `conversation ${conv.id}`, 'turns required'); continue; }
    for (const t of conv.turns) {
      turnsTotal += 1;
      if (!/^t\d+$/u.test(t.id ?? '') || turnIds.has(t.id)) bad(id, `turn ${t.id}`, 'ids t1, t2 … unique');
      turnIds.set(t.id, t);
      if (typeof t.text !== 'string' || t.text.trim() === '') bad(id, `turn ${t.id}.text`, 'required');
      if (t.modality !== undefined && !MOD.has(t.modality)) bad(id, `turn ${t.id}.modality`, 'SPOKEN_NOTE or SPOKEN_CALL');
      const rec = t.asr?.recorded;
      if (t.modality && rec) {
        // A historical voice turn (H / W): what the product recorded at the time.
        if (!['HIGH', 'MEDIUM', 'LOW', null].includes(rec.band ?? null) || !Array.isArray(rec.uncertainTokens) || !Number.isInteger(rec.durationMs)) bad(id, `turn ${t.id}.asr.recorded`, '{ band, uncertainTokens[], durationMs }');
        if (!['H', 'W'].includes(c.set)) bad(id, `turn ${t.id}.asr.recorded`, 'only in H / W');
      } else if (t.modality) {
        const w = t.asr?.words;
        if (!Array.isArray(w) || w.length === 0 || w.some((x) => typeof x?.w !== 'string' || !(x.c >= 0 && x.c <= 1))) bad(id, `turn ${t.id}.asr.words`, 'each { w, c in [0,1] }');
        else if (w.map((x) => x.w).join(' ') !== t.text) bad(id, `turn ${t.id}.text`, 'must equal asr words joined by single spaces');
        if (typeof t.asr?.spokenIntended !== 'string') bad(id, `turn ${t.id}.asr.spokenIntended`, 'required');
      } else if (t.asr) bad(id, `turn ${t.id}.asr`, 'only on spoken turns');
    }
  }
  const e = c.expected;
  if (!e || typeof e !== 'object') { bad(id, 'expected', 'required'); continue; }
  const refs = new Set();
  for (const tp of e.topics ?? []) {
    if (!/^R\d+$/u.test(tp.ref ?? '') || refs.has(tp.ref)) bad(id, `topic ${tp.ref}`, 'refs R1, R2 … unique');
    refs.add(tp.ref);
    if (!Array.isArray(tp.names) || tp.names.length < 1 || tp.names.length > 4) bad(id, `topic ${tp.ref}.names`, '1–4 names');
    if (typeof tp.mustExist !== 'boolean') bad(id, `topic ${tp.ref}.mustExist`, 'boolean');
  }
  const okRef = (r) => r === null || refs.has(r);
  const labelled = new Set();
  for (const u of e.units ?? []) {
    const t = turnIds.get(u.turn);
    if (!t) { bad(id, `units ${u.turn}`, 'unknown turn'); continue; }
    if (labelled.has(u.turn)) bad(id, `units ${u.turn}`, 'labelled twice'); labelled.add(u.turn);
    if (!Array.isArray(u.segments) || u.segments.length === 0) { bad(id, `units ${u.turn}`, 'segments required'); continue; }
    let from = 0;
    for (const s of u.segments) {
      if (!okRef(s.topic ?? null)) bad(id, `units ${u.turn}`, `topic ${s.topic} not listed`);
      if (u.segments.length > 1) {
        if (typeof s.quote !== 'string' || s.quote.length < 3) { bad(id, `units ${u.turn}`, 'several segments need quotes'); continue; }
        const at = t.text.indexOf(s.quote, from);
        if (at < 0) bad(id, `units ${u.turn}`, 'quote not an exact substring in order');
        else if (t.text.indexOf(s.quote, at + 1) >= 0) bad(id, `units ${u.turn}`, 'quote not unique in the turn');
        else from = at + s.quote.length;
      }
    }
  }
  for (const tid of turnIds.keys()) if (!labelled.has(tid)) bad(id, `units ${tid}`, 'every person turn must be labelled');
  if (e.noTopic === true && (e.topics ?? []).some((t) => t.mustExist)) bad(id, 'noTopic', 'contradicts a mustExist topic');
  for (const [a, b] of e.separate ?? []) if (!refs.has(a) || !refs.has(b)) bad(id, 'separate', 'unknown ref');
  for (const r of e.returns ?? []) if (!turnIds.has(r.turn) || !refs.has(r.topic)) bad(id, 'returns', 'unknown turn or ref');
  for (const k of e.knowledge ?? []) {
    if (!turnIds.has(k.turn) || !turnIds.has(k.clearAt ?? k.turn)) bad(id, 'knowledge', 'unknown turn');
    if (!OWNERS.has(k.owner)) bad(id, 'knowledge.owner', 'PERSON / THIRD_PARTY / QANDEEL');
  }
  for (const s of e.spoken ?? []) if (!turnIds.get(s.turn)?.modality) bad(id, 'spoken', 'refers to a non-spoken turn');
  if (c.categories?.includes('C-13') && e.noTopic !== true && !(e.topics ?? []).length) bad(id, 'noTopic', 'C-13 case without topics should say noTopic: true');
}

if (!quiet) for (const p of problems) console.log(p);
console.log(JSON.stringify({ files: files.length, problems: problems.length, turns: turnsTotal, bySet, byCategory: Object.fromEntries(Object.entries(byCat).sort()) }));
process.exitCode = problems.length ? 1 : 0;
