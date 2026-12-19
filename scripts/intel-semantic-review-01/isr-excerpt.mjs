// INTEL-SEMANTIC-REVIEW-01 — the H incident cases scored on the W run (no second paid replay).
//
//   node isr-excerpt.mjs --world-run=<W run dir> --world-case=<w-world.json> --cases=<H dir> --out=<dir>
//
// Every H case is a real excerpt of the W world (the same person, the same stored turns). Replaying it alone would pay
// again for turns the W run already analysed, and would analyse them WITHOUT the history they really had. So each H case
// is located in W by its turns' exact text, in order, and a derived run directory is written for it: the W run's turns,
// units, placements, Threads, evidence, names and aliases restricted to the excerpt. isr-score.mjs then scores it like any
// run. A Thread counts for the excerpt when it holds at least one of the excerpt's person units (it may have been created
// earlier in W: that is the incident class, e.g. absorption by a historical topic). Cost is attributed to W (usd 0 here);
// open outcomes (A1-O1) are measured on W only. A case whose turns cannot all be located is refused, never approximated.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.*)$/u.exec(a); if (!m) throw new Error(`bad argument ${a}`); return [m[1], m[2]]; }));
for (const k of ['world-run', 'world-case', 'cases', 'out']) if (!args[k]) throw new Error(`--${k} is required`);
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const norm = (s) => String(s ?? '').replace(/\s+/gu, ' ').trim();
const W = read(args['world-case']); const run = args['world-run'];
const wTurns = read(join(run, 'turns.json')); const u = read(join(run, 'understanding.json')); const started = read(join(run, 'started.json'));
if (started.caseId !== W.id) throw new Error('the world run is not a run of the world case');

// W's person turns in order, with the run row of each.
const rowOf = new Map(wTurns.map((t) => [`${t.conversation}|${t.turn}`, t]));
const flat = W.conversations.flatMap((cv) => cv.turns.map((t) => ({ conv: cv.id, id: t.id, text: norm(t.text), row: rowOf.get(`${cv.id}|${t.id}`) })));

const report = [];
for (const f of readdirSync(args.cases).filter((x) => x.endsWith('.json')).sort()) {
  const h = read(join(args.cases, f)); if (h.schema !== 'ISR01_CASE_V1') continue;
  // Locate each conversation as ONE contiguous run of W's turns, found exactly once after the previous one (W repeats short
  // texts such as a greeting, so a turn-by-turn search could anchor on the wrong copy). Anything else is refused.
  const map = new Map(); let from = 0; let missing = 0;
  for (const cv of h.conversations) {
    const seq = cv.turns.map((t) => norm(t.text));
    const starts = [];
    for (let i = from; i + seq.length <= flat.length; i += 1) if (seq.every((s, k) => flat[i + k].text === s)) starts.push(i);
    if (starts.length !== 1) { missing += cv.turns.length; continue; }
    cv.turns.forEach((t, k) => { const x = flat[starts[0] + k]; if (!x.row || x.row.error) missing += 1; else map.set(t.id, x); });
    from = starts[0] + seq.length;
  }
  if (missing) { report.push({ caseId: h.id, located: map.size, missing }); continue; }
  const userTurnIds = new Set([...map.values()].map((x) => x.row.userTurnId));
  const units = (u.units ?? []).filter((x) => userTurnIds.has(x.source_turn_id) || (x.source_role !== 'USER' && [...map.values()].some((m) => m.row.assistantTurnId === x.source_turn_id)));
  const cuIds = new Set(units.map((x) => x.id));
  const personCu = new Set(units.filter((x) => x.source_role === 'USER').map((x) => x.id));
  const unitResults = (u.unitResults ?? []).filter((r) => cuIds.has(r.cu_id));
  const threadIds = new Set(unitResults.filter((r) => personCu.has(r.cu_id) && r.thread_id).map((r) => r.thread_id));
  const derived = {
    sessions: (u.sessions ?? []).filter((s) => units.some((x) => x.session_id === s.id)),
    units, unitResults,
    establishmentEvidence: (u.establishmentEvidence ?? []).filter((x) => threadIds.has(x.thread_id)),
    aliases: (u.aliases ?? []).filter((x) => threadIds.has(x.thread_id)),
    threads: (u.threads ?? []).filter((t) => threadIds.has(t.id)),
    bindings: [], attention: [], relations: [], memories: null, readings: [], executions: [], diagnostics: [],
    excerptOf: { world: W.id, run },
  };
  // turns.json rows renamed to the H case's own conversation / turn ids, so isr-score reads them as this case's turns.
  const turns = h.conversations.flatMap((cv) => cv.turns.map((t) => ({ ...map.get(t.id).row, conversation: cv.id, turn: t.id })));
  const dir = join(args.out, `${started.at.replace(/[-:.TZ]/gu, '').slice(0, 14)}-${h.id}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'started.json'), JSON.stringify({ ...started, caseId: h.id, derivedFromWorldRun: run }, null, 1));
  writeFileSync(join(dir, 'summary.json'), JSON.stringify({ caseId: h.id, mode: started.mode, turns: turns.length, replayed: turns.length, failedTurns: 0,
    voiceNotes: turns.filter((t) => t.modality === 'SPOKEN_NOTE').length, callTurnsAsWritten: turns.filter((t) => t.modality === 'SPOKEN_CALL' && (t.modalityApproximation ?? 'CALL_TURN_AS_WRITTEN') === 'CALL_TURN_AS_WRITTEN').length,
    callTurnsWithRecogniserConfidence: turns.filter((t) => t.modalityApproximation === 'CALL_TURN_AS_VOICE_MESSAGE_WITH_RECOGNISER_CONFIDENCE').length,
    usd: 0, costAttributedTo: W.id }, null, 1));
  writeFileSync(join(dir, 'turns.json'), JSON.stringify(turns, null, 1));
  writeFileSync(join(dir, 'understanding.json'), JSON.stringify(derived, null, 1));
  report.push({ caseId: h.id, located: map.size, missing: 0, threads: threadIds.size });
}
console.log(JSON.stringify(report));
if (report.some((r) => r.missing)) process.exitCode = 1;
