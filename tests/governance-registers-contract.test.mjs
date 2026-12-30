import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// R1 (2026-12-29) — the governing documents stay small, agree with each other and lose nothing.
//
// The five documents had grown to 2.7 MB of dated notes, and items were owned by tasks that had closed. The Product Owner's
// decision of 2026-12-29 (§8) gave each document one role and asked for these checks. Each rule is a function over text, so
// the second half of this file can plant the defect the rule exists for and require it to be refused.
//
// It is not a ceiling on ordinary growth: a new item, a new tombstone, a new migration or a new document stays green.

const rootPath = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(join(rootPath, path), 'utf8').replaceAll('\r\n', '\n');

const BACKLOG = 'docs/qandeel-canonical-backlog-v1.md';
const ROADMAP = 'QANDEEL_PRODUCT_ROADMAP.md';
const STATE = 'QANDEEL_CURRENT_STATE.md';
const MAP = 'QANDEEL_PROJECT_MAP.md';
const ARCHIVE = 'docs/archive/2026-12-reconciliation';
const ARCHIVED_BACKLOG = `${ARCHIVE}/BACKLOG_UNTIL_2026-12-29.md`;
const LOG = 'docs/future-improvements/QANDEEL_FUTURE_IMPROVEMENTS.docx';

/** Bytes. Generous against the size R1 delivered; reaching one means history is being kept in a register again. */
const BUDGETS = { [BACKLOG]: 320_000, [ROADMAP]: 40_000, [STATE]: 40_000, [MAP]: 70_000, 'AGENTS.md': 20_000 };

/** The product itself, by the Product Owner's decision of 2026-12-29: capability, and the step that accepts it. */
const CAPABILITIES = {
  '01 — Personal Understanding & Personality Analysis': 'R4',
  '02 — Shared World': 'R8a',
  '03 — Public World': 'R8b',
  '04 — Matching & Introductions': 'R8c',
  '05 — Replay': 'R8b',
  'Integrated experience of all five': 'R12',
};
const OPEN = new Set(['DEFERRED — OWNED', 'VALIDATION — OPEN', 'OPEN — UNASSIGNED']);
const RANK = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
const ROW = /^\| `(QAN-BL-[A-Z0-9-]+|OPEN-\d+)` \| (.+?) \| `([^`]+)` \| `([A-Z]+)` \| `([^`]+)` \|$/gmu;

const indexOf = (backlog) => {
  const from = backlog.indexOf('\n## 4. Index');
  const to = backlog.indexOf('\n## 5. Items');
  assert.ok(from > 0 && to > from, 'the backlog keeps its index (§4) before its items (§5)');
  return [...backlog.slice(from, to).matchAll(ROW)].map(([, id, title, owner, severity, status]) => ({ id, title, owner, severity, status }));
};
const entriesOf = (backlog) => {
  const text = backlog.slice(backlog.indexOf('\n## 5. Items'), backlog.indexOf('\n## 6. Merged'));
  return new Map(text.split(/\n(?=### `)/u).slice(1).map((part) => [part.match(/^### `([^`]+)`/u)[1], part]));
};
const duplicates = (ids) => ids.filter((id, at) => ids.indexOf(id) !== at);

/** Every rule returns the list of what is wrong; an empty list is the pass. */
const RULES = {
  'an ID appears once in the index and once in the items'(d) {
    const ids = indexOf(d.backlog).map((row) => row.id);
    const headings = [...d.backlog.matchAll(/^### `([^`]+)`/gmu)].map((match) => match[1]);
    return [...duplicates(ids), ...duplicates(headings)];
  },
  'the index and the entries hold the same open items, with the same owner, severity and status'(d) {
    const wrong = [];
    const entries = entriesOf(d.backlog);
    const open = indexOf(d.backlog).filter((row) => OPEN.has(row.status));
    for (const row of open) {
      const entry = entries.get(row.id);
      if (!entry) wrong.push(`${row.id}: no entry`);
      else if (!entry.includes(`**Owner:** \`${row.owner}\``) || !entry.includes(`**Severity:** \`${row.severity}\``) || !entry.includes(`**Status:** \`${row.status}\``)) wrong.push(`${row.id}: entry and index differ`);
      else if (!/\*\*Class:\*\* \S/u.test(entry) || !/\*\*Release blocker:\*\* (?:yes|no)\b/u.test(entry) || !entry.includes('**Done when:**')) wrong.push(`${row.id}: incomplete entry`);
    }
    for (const id of entries.keys()) if (!open.some((row) => row.id === id)) wrong.push(`${id}: an entry with no open index row`);
    return wrong;
  },
  'every open item is owned by one open step of the Roadmap'(d) {
    const steps = new Set([...d.roadmap.matchAll(/^### ((?:R\d+[a-c]?|E\d+) — .+)$/gmu)].map((match) => match[1]).filter((step) => !/CLOSED/u.test(step)));
    return indexOf(d.backlog).filter((row) => OPEN.has(row.status) && !steps.has(row.owner)).map((row) => `${row.id}: ${row.owner}`);
  },
  'every ID of the archived register is still in the index, and nothing closed is reopened silently'(d) {
    const now = new Map(indexOf(d.backlog).map((row) => [row.id, row]));
    return indexOf(d.archivedBacklog).filter((row) => !now.has(row.id)
      || (row.status === 'CLOSED — TOMBSTONE' && now.get(row.id).status !== 'CLOSED — TOMBSTONE')).map((row) => row.id);
  },
  'an item open in the archived register and closed since has a written reason'(d) {
    const was = new Map(indexOf(d.archivedBacklog).map((row) => [row.id, row]));
    const section = d.backlog.slice(d.backlog.indexOf('\n## 6. Merged'), d.backlog.indexOf('\n### 6.3'));
    return indexOf(d.backlog).filter((row) => row.status === 'CLOSED — TOMBSTONE' && OPEN.has(was.get(row.id)?.status))
      .filter((row) => !new RegExp(`\\*\\*\`${row.id}\`\\*\\* — .{40,}`, 'u').test(section)).map((row) => row.id);
  },
  'a merged item is carried by an open item that names it and is not weaker'(d) {
    const rows = new Map(indexOf(d.backlog).map((row) => [row.id, row]));
    const entries = entriesOf(d.backlog);
    return [...rows.values()].filter((row) => row.status === 'MERGED — CARRIED').filter((row) => {
      const carrier = rows.get(row.owner);
      return !carrier || !OPEN.has(carrier.status) || !(entries.get(carrier.id) ?? '').includes(`\`${row.id}\``)
        || RANK[carrier.severity] < RANK[row.severity];
    }).map((row) => row.id);
  },
  'the counts are the counted ones'(d) {
    const rows = indexOf(d.backlog);
    const counts = d.backlog.slice(d.backlog.indexOf('\n## 7. Counts'), d.backlog.indexOf('\n## 8.'));
    const wrong = [];
    for (const status of [...OPEN, 'MERGED — CARRIED']) {
      const stated = counts.match(new RegExp(`\`${status}\`: (\\d+)`, 'u'))?.[1];
      const counted = rows.filter((row) => row.status === status).length;
      if (Number(stated) !== counted) wrong.push(`${status}: ${stated} stated, ${counted} counted`);
    }
    const blockers = [...entriesOf(d.backlog).values()].filter((entry) => entry.includes('**Release blocker:** yes')).length;
    const statedBlockers = Number(counts.match(/Open release blockers:\*\* (\d+)/u)?.[1]);
    if (statedBlockers !== blockers) wrong.push(`blockers: ${statedBlockers} stated, ${blockers} counted`);
    const open = rows.filter((row) => OPEN.has(row.status)).length;
    if (!d.state.includes(`**Open obligations:** ${open}, of which ${blockers} block launch`)) wrong.push('Current State repeats other numbers');
    return wrong;
  },
  'the Roadmap lists exactly the open items of each step'(d) {
    const wrong = [];
    const parts = d.roadmap.split(/\n(?=### (?:R\d|E\d))/u).slice(1);
    for (const part of parts) {
      const step = part.match(/^### (.+)$/mu)[1];
      const line = part.match(/^- \*\*Backlog items.*$/mu)?.[0] ?? '';
      const listed = [...line.matchAll(/`([^`]+)`/gu)].map((match) => match[1]).sort();
      const owned = indexOf(d.backlog).filter((row) => OPEN.has(row.status) && row.owner === step).map((row) => row.id.replace('QAN-BL-', '')).sort();
      if (listed.join() !== owned.join()) wrong.push(step);
    }
    return wrong;
  },
  'the five core capabilities are a release condition, and none is accepted without its record and its proof'(d) {
    // Product Owner, 2026-12-29: each capability is accepted in its own step on evidence, then R12 proves them together.
    const wrong = [];
    const matrix = d.roadmap.slice(d.roadmap.indexOf('\n## 8. The five core capabilities'));
    const stepOf = (name) => (d.roadmap.match(new RegExp(`\\n### ${name} — [\\s\\S]*?(?=\\n### |\\n---)`, 'u')) ?? [''])[0];
    const items = new Map(indexOf(d.backlog).map((row) => [row.id, row]));
    const entries = entriesOf(d.backlog);
    for (const [name, step] of Object.entries(CAPABILITIES)) {
      const row = matrix.split('\n').find((line) => line.startsWith(`| **${name}`)) ?? '';
      const [, , acceptedIn = '', proof = '', , , state = ''] = row.split('|').map((cell) => cell.trim());
      const id = `QAN-BL-${proof.replaceAll('`', '')}`;
      if (!acceptedIn.includes(step)) wrong.push(`${name}: accepted in ${step}`);
      if (!stepOf(step).includes('(§8)')) wrong.push(`${step}: its completion does not name the acceptance`);
      if (state === '`NOT ACCEPTED`') {
        if (!OPEN.has(items.get(id)?.status) || !(entries.get(id) ?? '').includes('**Release blocker:** yes')) wrong.push(`${name}: its proof is not an open release blocker`);
      } else if (!/^`ACCEPTED` — \[[^\]]+\]\([^)]+\)$/u.test(state)) wrong.push(`${name}: state "${state}"`);
    }
    return wrong;
  },
  'the governing documents agree on the next migration number'(d) {
    const stated = [d.backlog.match(/Next database migration:\*\* `(\d{4})`/u)?.[1], d.state.match(/Next migration: `(\d{4})`/u)?.[1],
      d.roadmap.match(/migration number, now `(\d{4})`/u)?.[1], d.map.match(/next `(\d{4})`/u)?.[1]];
    const taken = d.migrations.filter((file) => !/hypothetical|forward_safety|probe/iu.test(file)).map((file) => file.slice(0, 4)).sort().at(-1);
    return new Set(stated).size === 1 && Number(stated[0]) === Number(taken) + 1 ? [] : [`stated ${stated.join(', ')}; last file ${taken}`];
  },
  'the governing documents stay small'(d) {
    return Object.entries(BUDGETS).filter(([path, limit]) => Buffer.byteLength(d.sizes[path], 'utf8') > limit).map(([path]) => path);
  },
  'the archive is byte for byte what its guide says'(d) {
    const listed = [...d.archiveGuide.matchAll(/^\| \[`([^`]+)`\]\([^)]+\) \|.*\| `([0-9a-f]{64})` \|$/gmu)];
    if (listed.length < 9) return ['the guide lists fewer files than were archived'];
    return listed.filter(([, file, sum]) => d.archiveSums[file] !== sum).map(([, file]) => file);
  },
};

const sha = (path) => createHash('sha256').update(readFileSync(join(rootPath, path))).digest('hex');
const load = () => ({
  backlog: read(BACKLOG), roadmap: read(ROADMAP), state: read(STATE), map: read(MAP), archivedBacklog: read(ARCHIVED_BACKLOG),
  migrations: readdirSync(join(rootPath, 'database/migrations')).filter((file) => /^\d{4}_.+\.sql$/u.test(file)),
  sizes: Object.fromEntries(Object.keys(BUDGETS).map((path) => [path, read(path)])),
  archiveGuide: read(`${ARCHIVE}/README.md`),
  archiveSums: Object.fromEntries(readdirSync(join(rootPath, ARCHIVE)).filter((file) => file !== 'README.md').map((file) => [file, sha(`${ARCHIVE}/${file}`)])),
});
const real = load();

for (const [name, rule] of Object.entries(RULES)) test(name, () => assert.deepEqual(rule(real), []));

test('the Future Improvements log exists apart from the backlog, and no open item is parked there', () => {
  assert.ok(existsSync(join(rootPath, LOG)));
  assert.doesNotMatch(real.backlog, /\*\*Class:\*\* 6 /u, 'an approved improvement belongs in the log, not in the register of required work');
});

test('every link in the governing documents resolves', () => {
  const broken = [];
  for (const path of [BACKLOG, ROADMAP, STATE, MAP, 'AGENTS.md', 'README.md', `${ARCHIVE}/README.md`]) {
    for (const [, target] of read(path).matchAll(/\]\((?!https?:|#|mailto:)([^)\s#]+)(?:#[^)]*)?\)/gu)) {
      if (!existsSync(join(rootPath, dirname(path), decodeURIComponent(target)))) broken.push(`${path}: ${target}`);
    }
  }
  assert.deepEqual(broken, []);
});

// Planted defects: each must be refused by the rule that owns it.
const swap = (key, from, to) => (d) => {
  const next = d[key].replace(from, to);
  assert.notEqual(next, d[key], `the planted defect did not apply: ${from}`);
  return { ...d, [key]: next };
};
const OPEN_ROW = /^\| `QAN-BL-INTEL-47` .*\n/mu;
const PLANTED = [
  ['the index and the entries hold the same open items, with the same owner, severity and status', 'an entry deleted', swap('backlog', /\n### `QAN-BL-INTEL-47`[\s\S]*?(?=\n### `)/u, '')],
  ['the index and the entries hold the same open items, with the same owner, severity and status', 'a severity changed in one place', swap('backlog', /(\| `QAN-BL-INTEL-47` \|.*\| )`HIGH`/u, '$1`LOW`')],
  ['an ID appears once in the index and once in the items', 'a row repeated', (d) => swap('backlog', OPEN_ROW, (row) => row + row)(d)],
  ['every open item is owned by one open step of the Roadmap', 'an owner that closed', swap('roadmap', /^### R3 — Functional Corrections & COSMOS Completion$/mu, '### R3 — Functional Corrections & COSMOS Completion — CLOSED')],
  ['every open item is owned by one open step of the Roadmap', 'an owner that is not a step', swap('backlog', /(\| `QAN-BL-INTEL-47` \|.*\| )`R3 [^`]+`( \| `HIGH`)/u, '$1`Stage 9`$2')],
  ['every ID of the archived register is still in the index, and nothing closed is reopened silently', 'an item dropped', swap('backlog', OPEN_ROW, '')],
  ['every ID of the archived register is still in the index, and nothing closed is reopened silently', 'a closed item reopened', swap('backlog', /(\| `QAN-BL-INTEL-01` \|.*\| )`CLOSED — TOMBSTONE`/u, '$1`VALIDATION — OPEN`')],
  ['an item open in the archived register and closed since has a written reason', 'an open item closed without a reason', swap('backlog', /(\| `QAN-BL-INTEL-47` \|.*\| )`DEFERRED — OWNED`/u, '$1`CLOSED — TOMBSTONE`')],
  ['a merged item is carried by an open item that names it and is not weaker', 'a carrier that forgot what it carries', swap('backlog', /\n- \*\*Carries:\*\* `QAN-BL-VOICE-18`[^\n]*/u, '')],
  ['the counts are the counted ones', 'a stale count', swap('backlog', /`DEFERRED — OWNED`: \d+/u, '`DEFERRED — OWNED`: 1')],
  ['the counts are the counted ones', 'a release blocker quietly lifted', swap('backlog', '**Release blocker:** yes', '**Release blocker:** no')],
  ['the Roadmap lists exactly the open items of each step', 'an item missing from its step', swap('roadmap', '`INTEL-47`, ', '')],
  ['the five core capabilities are a release condition, and none is accepted without its record and its proof', 'a capability dropped from the matrix', swap('roadmap', /^\| \*\*04 — .*\n/mu, '')],
  ['the five core capabilities are a release condition, and none is accepted without its record and its proof', 'a capability called accepted without its record', swap('roadmap', /^(\| \*\*02 — .*)`NOT ACCEPTED`/mu, '$1`ACCEPTED`')],
  ['the five core capabilities are a release condition, and none is accepted without its record and its proof', 'a proof that no longer blocks release', swap('backlog', /(### `QAN-BL-MATCH-09`[\s\S]*?\*\*Release blocker:\*\*) yes/u, '$1 no')],
  ['the five core capabilities are a release condition, and none is accepted without its record and its proof', 'a launch step that forgets the five', swap('roadmap', 'all five capabilities are accepted and proven together (§8)', 'all steps are done')],
  ['the governing documents agree on the next migration number', 'a stale number', swap('state', /Next migration: `\d{4}`/u, 'Next migration: `0151`')],
  ['the archive is byte for byte what its guide says', 'an edited archive', (d) => ({ ...d, archiveSums: { ...d.archiveSums, 'BACKLOG_UNTIL_2026-12-29.md': '0'.repeat(64) } })],
  ['the governing documents stay small', 'history pasted back', (d) => ({ ...d, sizes: { ...d.sizes, [STATE]: d.sizes[STATE].padEnd(BUDGETS[STATE] + 1, 'x') } })],
];
for (const [rule, name, plant] of PLANTED) {
  test(`refused: ${name}`, () => assert.notDeepEqual(RULES[rule](plant(real)), [], `"${rule}" let it pass`));
}

test('this contract is registered, and the closure gate that CI runs carries it', () => {
  assert.equal(JSON.parse(read('package.json')).scripts['test:governance-registers-contract'], 'node --test tests/governance-registers-contract.test.mjs');
  assert.match(read('tests/task-closure-governance-contract.test.mjs'), /^import '\.\/governance-registers-contract\.test\.mjs';$/mu);
});
