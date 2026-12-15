// INTEL-SEMANTIC-REVIEW-01 (ISR-01) — the ARC 1 stage-1 DRILL RUNNER (operator tool; never a CI step: CI runs the same
// verifiers one by one).
//
//   node scripts/intel-semantic-review-01/isr-drills.mjs [--out=<file.json>]
//       with DATABASE_URL naming a DISPOSABLE loopback database (127.0.0.1 / localhost, name ^isr_[a-z0-9_]+$) migrated
//       through 0241 (scripts/intel-semantic-review-01/isr-db.mjs template / clone).
//
// The contract makes two sets of drills a precondition of stage 2 (§5.2: "Stage 2 must not start before erasure drills
// A1-P2…P5 and rollback drills A1-R1…R4 pass on the foundation"; CB-5, CB-7). A drill here is not new logic: it is the
// set of real-PostgreSQL verifier scenarios that exercise the measure, executed as they are (verify-migration-0235 …
// 0241, one after another, never in parallel), and judged together:
//   PASS        every scenario of the drill ran and passed, and every row of the contract it covers is exercised;
//   INCOMPLETE  every scenario ran and passed, but a contract row the drill covers has no executable scenario yet (named
//               in `uncovered` / `pending`): the drill cannot be declared passed for the contract until it has;
//   FAIL        a scenario of the drill failed or did not run.
// The report is CONTENT-FREE: drill ids, scenario ids, pass / fail, counts, exit codes, durations, the git head. No
// scenario's failure text is copied into it (read the verifier's own output for that).
//
// A1-P2 … P5 are not defined one by one in the contract (§10.4 refers to §10.5; CB-5 = A1-P2 … P5 as a whole; §4.6
// "drills over every row of this table"). The split below is this runner's, declared and reviewable: P2 item deletion,
// P3 conversation deletion and the 30-day erasure, P4 indexes, embeddings and caches (the contract's traceability ties
// PO-2's embeddings to A1-P4), P5 suppression and no return.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const VERIFIERS = ['0235', '0236', '0237', '0238', '0239', '0240', '0241'];
const args = process.argv.slice(2);
const opt = (n) => args.find((x) => x.startsWith(`--${n}=`))?.slice(n.length + 3);
const stop = (why) => { console.error(`[isr-drills] STOP: ${why}`); process.exit(2); };

/** The drills: what each measures, its contract rows, the scenarios that exercise them, and what has none yet. */
export const DRILLS = {
  'A1-P2': {
    title: 'Item deletion (a Memory, a Reading, a topic): excluded from the command, erased with every derived item citing it, kept where support remains',
    contract: ['§4.4 row 1', '§4.6 s.1', '§4.6 s.2', '§4.6 s.3', '§4.6 s.7', '§4.6 s.9', 'CB-5'],
    scenarios: { '0235': ['B3'], '0236': ['F1', 'F2', 'W3', 'N3'], '0237': ['D1', 'D2', 'D3', 'N3'], '0238': ['R1'] },
    notApplicable: ['§4.6 s.3 model regeneration of pictures and digests: none exist before ARC 2', '§4.6 s.7 initiatives: none exist before ARC 3'],
    uncovered: [],
    pending: [],
  },
  'A1-P3': {
    title: 'Conversation deletion and the 30-day erasure after a withdrawal: the evidence and everything derived from it',
    contract: ['§4.4 row 2', 'OD-1', '§4.6 s.1', '§4.6 s.2', '§4.6 s.8', 'CB-5'],
    scenarios: {
      '0235': ['R1', 'R2'], '0236': ['W1', 'W2', 'W6', 'W7', 'W8', 'P3', 'P4'], '0237': ['D4', 'D5', 'J1', 'J2', 'J3', 'J4', 'J5', 'R1', 'N2'],
      '0238': ['R2', 'R3'], '0239': ['S1', 'S2', 'X1', 'X2'], '0240': ['X1', 'X2', 'X3', 'N4'],
    },
    notApplicable: [],
    uncovered: ['§4.6 s.8 Replay and Export: a conversation with a voice recording or a Replay manifest ends BLOCKED (residue VOICE / REPLAY, 0237 D5) - '
      + 'its evidence stays (barred by its mark) and a finalised Replay version showing it is neither withdrawn nor rebuilt; owned by the voice and Replay modules'],
    pending: [],
  },
  'A1-P4': {
    title: 'Indexes, embeddings and caches: index terms and vectors of deleted items removed and never re-written',
    contract: ['§4.6 s.5', '§4.6 s.6', 'PO-2', 'CB-5'],
    scenarios: { '0236': ['W4', 'W5', 'F1'], '0237': ['D2'] },
    notApplicable: [],
    uncovered: ['§4.6 s.6 in-process caches (keyed by person, purged on the deletion event, else 10-minute bound): no executable scenario exists'],
    pending: [],
  },
  'A1-P5': {
    title: 'Suppression and no return: barred evidence is never used again; no late result, retry, restart, rollback or later conversation revives deleted knowledge',
    contract: ['§4.6 s.4', '§4.5 s.3', 'annex §4', 'CB-5'],
    scenarios: {
      '0235': ['R1', 'R2', 'N1'], '0236': ['W1', 'P2', 'N1', 'N2'], '0237': ['D1', 'D3', 'L1', 'N1', 'N4'], '0238': ['F1'], '0239': ['N1'],
      '0240': ['R1', 'R2', 'N2'], '0241': ['P5L', 'A1-R3'],
    },
    notApplicable: [],
    uncovered: [],
    pending: [],
  },
  'A1-R1': {
    title: 'ACTIVE -> HELD -> ACTIVE mid-conversation: no evidence lost; owed work processed; nothing duplicated',
    contract: ['§9.4 drill A1-R1', 'CB-7'],
    scenarios: { '0241': ['A1-R1', 'H1', 'H2', 'H5', 'H6', 'O1', 'N1', 'N2', 'N3'] },
    notApplicable: [],
    uncovered: [],
    pending: [],
  },
  'A1-R2': {
    title: 'A merge and a retirement made, then rollback: both stay in force; the retired topic is not rebuilt',
    contract: ['§9.4 drill A1-R2', 'CB-7'],
    scenarios: { '0241': ['A1-R2', 'N5'] },
    notApplicable: [],
    uncovered: [],
    pending: ['merge and retirement do not exist on the foundation (revision kinds of the WP1.1 ledger, written by WP3.1 stewardship): the drill exercises the '
      + 'corrections that exist (a topic renamed, a Memory corrected) and that a rollback writes nothing but the mode; re-run with a merge and a retirement once WP1.1 lands'],
  },
  'A1-R3': {
    title: 'An item deleted by the person after activation, then rollback: the item stays deleted in every surface',
    contract: ['§9.4 drill A1-R3', '§4.6', 'CB-7'],
    scenarios: { '0241': ['A1-R3'], '0237': ['L1'] },
    notApplicable: [],
    uncovered: [],
    pending: [],
  },
  'A1-R4': {
    title: 'ACTIVE -> LEGACY for one responsibility: legacy writers read the current projection and create no conflicting assertion on revised data',
    contract: ['§9.4 drill A1-R4', '§9.3 precondition', 'CB-7'],
    scenarios: { '0241': ['A1-R4', 'C1', 'N5'], '0238': ['L1'] },
    notApplicable: [],
    uncovered: [],
    pending: ['the current projection (WP1.1) does not exist yet, so the §9.3 precondition (every legacy reader of first bindings / first names re-pointed to it) '
      + 'cannot be exercised: the drill exercises the revised data that exists (the person\'s rename keeps precedence over a later legacy name) and re-runs once WP1.1 lands'],
  },
};

function parse(label, stdout) {
  const results = new Map();
  for (const line of stdout.split(/\r?\n/u)) {
    if (!line.startsWith(`${label} `)) continue;
    const ok = line.endsWith(' pass') ? true : /\sFAIL(?::\s|$)/u.test(line) ? false : null;
    if (ok === null) continue;
    const id = line.slice(label.length + 1).split(' ')[0];
    // A scenario id reported twice keeps its worst outcome.
    results.set(id, results.has(id) ? results.get(id) && ok : ok);
  }
  return results;
}

function main() {
  const url = process.env.DATABASE_URL;
  if (!url) stop('DATABASE_URL is required');
  let parsed;
  try { parsed = new URL(url); } catch { stop('DATABASE_URL is not a URL'); }
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) stop('only a loopback database is drilled');
  const db = parsed.pathname.replace(/^\//u, '');
  if (!/^isr_[a-z0-9_]+$/u.test(db)) stop('only a disposable isr_* database is drilled');

  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).stdout.trim();
  const verifiers = {};
  const outcomes = {};
  for (const v of VERIFIERS) {
    const t0 = Date.now();
    const run = spawnSync(process.execPath, [join(REPO, 'database', `verify-migration-${v}.mjs`)], {
      cwd: REPO, env: { ...process.env, DATABASE_URL: url }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    outcomes[v] = parse(v, run.stdout ?? '');
    const values = [...outcomes[v].values()];
    verifiers[v] = { exitCode: run.status, scenarios: values.length, passed: values.filter(Boolean).length, failed: values.filter((x) => !x).length,
      durationMs: Date.now() - t0 };
    console.error(`[isr-drills] verify-migration-${v}: ${verifiers[v].passed}/${verifiers[v].scenarios} (exit ${run.status})`);
  }

  const drills = {};
  for (const [id, d] of Object.entries(DRILLS)) {
    const scenarios = Object.entries(d.scenarios).flatMap(([v, ids]) => ids.map((s) => ({
      verifier: v, id: s, ok: outcomes[v]?.has(s) ? outcomes[v].get(s) : null })));
    const failed = scenarios.some((s) => s.ok !== true);
    const verdict = failed ? 'FAIL' : d.uncovered.length + d.pending.length > 0 ? 'INCOMPLETE' : 'PASS';
    drills[id] = { title: d.title, contract: d.contract, verdict, scenarios, notApplicable: d.notApplicable, uncovered: d.uncovered, pending: d.pending };
  }
  const report = { report: 'ISR-01 ARC 1 stage-1 drills (A1-P2…P5, A1-R1…R4)', version: 1, generatedAt: new Date().toISOString(), gitHead: head,
    database: { host: 'loopback', name: db }, verifiers, drills };
  const json = `${JSON.stringify(report, null, 2)}\n`;
  const out = opt('out');
  if (out) writeFileSync(resolve(out), json, 'utf8');
  else process.stdout.write(json);
  const line = Object.entries(drills).map(([id, d]) => `${id} ${d.verdict}`).join(' | ');
  console.error(`[isr-drills] ${line}`);
  process.exit(Object.values(drills).some((d) => d.verdict === 'FAIL') ? 1 : 0);
}

main();
