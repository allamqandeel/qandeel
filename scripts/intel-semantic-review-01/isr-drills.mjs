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
//
// A drill may also name API scenarios (key `api`): Jest tests of apps/api, matched by the start of their title, run once
// in one Jest process (API_SPECS) - the in-process caches and the in-flight refusals of A1-P4 live in the API, not in the
// database. A drill's optional `covers` says which scenario exercises which contract row.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const VERIFIERS = ['0235', '0236', '0237', '0238', '0239', '0240', '0241', '0246'];
/** The Jest specs of apps/api that hold the drills' API scenarios (run once, in band). */
const API_SPECS = [
  'src/cognition/person-cache-purge.spec.ts',
  'src/account/account-erasure.spec.ts',
  'src/post-response-intelligence/post-response-intelligence-dispatcher.service.spec.ts',
  'src/live-focus/conversation-semantic-establishment.service.spec.ts',
  'src/live-focus/conversation-semantic-runtime.repository.spec.ts',
  'src/live-attention/call-attention.repository.spec.ts',
  'src/conversation/conversation-orchestrator.service.spec.ts',
  'src/cognition/in-process-cache.census.spec.ts',
];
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
      // ISR-01 stage 1 (0246): §4.6 s.8 - withdrawal at the command and in the run, rebuild as a NEW version, the recording reach, public
      // evidence, the late-Replay fence.
      '0246': ['W1', 'W2', 'W3', 'R1', 'P1', 'F1'],
    },
    notApplicable: [],
    uncovered: [],
    pending: [],
  },
  'A1-P4': {
    title: 'Indexes, embeddings and caches: index terms and vectors of deleted items removed and never re-written',
    contract: ['§4.6 s.5', '§4.6 s.6', 'PO-2', 'CB-5'],
    scenarios: {
      '0236': ['W4', 'W5', 'F1'], '0237': ['D2'],
      api: ['A1-P4-K0', 'every class-level Map / Set / WeakMap is in the reviewed census', 'A1-P4-K1', 'A1-P4-K2', 'A1-P4-K3', 'A1-P4-K4', 'A1-P4-K5', 'A1-P4-K6', 'A1-P4-K7', 'A1-P4-I1',
        'ISR-01 A1-P4: an ERASED account leaves the caches of this process at once',
        'a refusal that escapes the steps records SKIPPED / NOT_ELIGIBLE / COGNITION_KNOWLEDGE_DISCARDED and ACKs (no retry)',
        'control: the same failure without the fence',
        'a refusal a step swallowed still turns the execution',
        'ISR-01: a half the write fence refuses commits its evidence provider-free at once',
        'ISR-01: an exchange the write fence refuses at commit is completed provider-free at once',
        '47d. ISR-01 WP1.0 (0236): the write fence',
        'a refused evaluation answers FENCED'],
    },
    covers: {
      '§4.6 s.5 indexes and embeddings': ['0236 W4', '0236 W5', '0237 D2', 'api A1-P4-I1'],
      '§4.6 s.6 in-process caches: inventory (the DEC-11 census, 0249; its entries holding person-derived text purged)': ['api DEC-11 census (0249)', 'api A1-P4-K0 (census: registered with the purge)'],
      '§4.6 s.6 / DEC-11 purged on the person\'s command': ['api A1-P4-K1 (registry)', 'api A1-P4-K2 (retry replay)', 'api A1-P4-K3 (call capability topics)',
        'api A1-P4-K4 (retrieval memo)', 'api A1-P4-K5 (pause, withdraw)', 'api A1-P4-K6 (topic, Reading, conversation deletion)', 'api A1-P4-K7 (Memory FORGET)', 'api account erasure'],
      'DEC-11 late results / PO §3 in-flight (analysis, capture)': ['api dispatcher: refusal terminal, no retry', 'api dispatcher control', 'api dispatcher swallowed refusal'],
      'DEC-11 late results / PO §3 in-flight (text exchange and call halves)': ['api establishment: half', 'api establishment: exchange', 'api runtime repository 47d'],
      'DEC-11 late results / PO §3 in-flight (live attention, embedding)': ['api call attention FENCED', 'api A1-P4-I1'],
      'PO-2 / CB-5 no return': ['0236 F1'],
    },
    notApplicable: ['Replay analysis has no writer: Replay\'s moment analysis is computed at read time through 0236\'s read filter (7i), so no late result exists'],
    uncovered: [],
    pending: ['DEC-11 across API instances: the purge is a signal of the process that ran the command; another instance\'s copy of the call capability reading '
      + '(the person\'s topic names, at most 30 s, used only when the fresh read fails or exceeds 250 ms) is not signalled. The retry replay and the retrieval memo '
      + 'are safe across instances (a replayed answer commits only through the 0236 fence; the memo holds the turn\'s own query, results are re-read through '
      + '0243\'s filter). Closing it needs a cross-instance signal or a fence re-check on the fallback reading - a decision, not made here'],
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

/** Runs API_SPECS once (Jest, in band, from apps/api) and keeps each test's title and outcome; no failure text is kept. */
function runApiScenarios() {
  const t0 = Date.now();
  const out = join(tmpdir(), `isr-drills-api-${process.pid}.json`);
  const run = spawnSync(process.execPath, [join(REPO, 'node_modules', 'jest', 'bin', 'jest.js'), '--runInBand', '--json', `--outputFile=${out}`, ...API_SPECS], {
    cwd: join(REPO, 'apps', 'api'), env: { ...process.env, NODE_ENV: 'test' }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let tests = [];
  try {
    const report = JSON.parse(readFileSync(out, 'utf8'));
    tests = report.testResults.flatMap((file) => file.assertionResults.map((t) => ({ title: t.title, ok: t.status === 'passed' })));
  } catch { tests = []; } finally { rmSync(out, { force: true }); }
  const summary = { exitCode: run.status, scenarios: tests.length, passed: tests.filter((t) => t.ok).length, failed: tests.filter((t) => !t.ok).length,
    durationMs: Date.now() - t0 };
  console.error(`[isr-drills] apps/api specs: ${summary.passed}/${summary.scenarios} (exit ${run.status})`);
  return { tests, summary };
}

/** An API scenario: every test whose title starts with it must pass, and at least one must exist (null: none ran). */
function apiOutcome(api, prefix) {
  const matching = api.tests.filter((t) => t.title === prefix || t.title.startsWith(`${prefix} `) || t.title.startsWith(prefix));
  return matching.length === 0 ? null : matching.every((t) => t.ok);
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

  const api = runApiScenarios();
  verifiers.api = api.summary;
  const drills = {};
  for (const [id, d] of Object.entries(DRILLS)) {
    const scenarios = Object.entries(d.scenarios).flatMap(([v, ids]) => ids.map((s) => ({
      verifier: v, id: s, ok: v === 'api' ? apiOutcome(api, s) : outcomes[v]?.has(s) ? outcomes[v].get(s) : null })));
    const failed = scenarios.some((s) => s.ok !== true);
    const verdict = failed ? 'FAIL' : d.uncovered.length + d.pending.length > 0 ? 'INCOMPLETE' : 'PASS';
    drills[id] = { title: d.title, contract: d.contract, verdict, scenarios, ...(d.covers ? { covers: d.covers } : {}), notApplicable: d.notApplicable,
      uncovered: d.uncovered, pending: d.pending };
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
