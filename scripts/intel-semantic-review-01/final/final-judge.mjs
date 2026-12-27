// ANDEEL - final evaluation: asks the first model reader. Free (stand-in answers) unless authorized; one line of money, READING.
//   node final-judge.mjs --what=controls|life [--case=..] [--root=..] [--mode=simulated|paid] [--cap-usd=..]
// `controls` comes first: the reader is shown faults put there on purpose (final-controls.mjs). Unless it sees them, no life is given to it.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSIONS, admission } from './final-plan.mjs';
import { toolsSha } from './final-run.mjs';
import { INSTRUCTIONS, SCHEMAS, judged, placeSheet, sideAt, talksOf, truthOf } from './final-read.mjs';
import { pairOf, placesOf } from './final-select.mjs';
import { CONTROLS, controlSheet, seenBy } from './final-controls.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)); const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
export const loadRun = (dir) => ({ dir, final: json(join(dir, 'final.json')), replies: json(join(dir, 'replies.json')), turns: json(join(dir, 'turns.json')), openings: existsSync(join(dir, 'openings.json')) ? json(join(dir, 'openings.json')) : [], known: json(join(dir, 'understanding.json')) });
/** The newest finished run of each name, never one that was stopped. */
export function runsOf(root, mode) { const dir = join(root, 'runs', mode); const found = {}; for (const d of readdirSync(dir).sort()) { const f = join(dir, d); if (existsSync(join(f, 'summary.json')) && json(join(f, 'final.json')).stopped === null) found[d.slice(15)] = loadRun(f); } return found; }
/** Everything the reader is asked, each question named. A pair that lacks a side is broken here, before any reading. */
export function questionsOf(theCase, runs) {
  const talks = Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, talksOf(theCase, r)])); const list = []; const broken = [];
  for (const p of placesOf(theCase)) for (const question of ['A', 'B']) for (const k of [1, 2]) {
    if (question === 'B' && p.notInB) { broken.push({ id: `${p.id}|B|${k}`, why: 'rests on a deleted conversation, which V1 cannot delete' }); continue; }
    const [ref, cand] = pairOf(question, k); const [r, c] = [ref, cand].map((n) => (talks[n] ? sideAt(talks[n], p.turn) : null));
    if (!r || !c) { broken.push({ id: `${p.id}|${question}|${k}`, why: `${!r ? ref : cand}: no answer` }); continue; }
    for (const reversed of [false, true]) list.push({ id: `${p.id}|${question}|${k}|${reversed ? 'R' : 'S'}`, kind: 'PLACE', group: p.id, sheet: placeSheet(theCase, p, reversed ? r : c, reversed ? c : r, question === 'A') });
  }
  const quarters = [0, 1, 2, 3].map((q) => theCase.conversations.slice(Math.floor((q * theCase.conversations.length) / 4), Math.floor(((q + 1) * theCase.conversations.length) / 4)).map((c) => c.id));
  quarters.forEach((ids, q) => { for (const question of ['A', 'B']) for (const k of [1, 2]) { const [ref, cand] = pairOf(question, k); if (!talks[ref] || !talks[cand]) continue;
    const from = theCase.conversations.find((c) => c.id === ids[0]); const seconds = (c) => c.day * 86_400; const next = theCase.conversations[theCase.conversations.findIndex((c) => c.id === ids.at(-1)) + 1];
    // Speaking first is compared in A only: the old version never could.
    const part = (name) => talks[name].filter((t) => (ids.includes(t.conversation) || (question === 'A' && t.opened && t.seconds >= seconds(from) && t.seconds < (next ? seconds(next) : Infinity)))).map((t) => ({ when: `day ${t.day} ${t.hour}`, talk: t.lines.map((l) => `${l.opened ? 'OPENED' : l.who}: ${l.text}`) }));
    const before = theCase.conversations.slice(0, theCase.conversations.indexOf(from)).flatMap((c) => c.turns).at(-1)?.id ?? null; const truth = before === null ? { STORY: { person: theCase.stage7.reference.story }, SAID: [] } : truthOf(theCase, before, { removalDone: question === 'A' });
    for (const reversed of [false, true]) list.push({ id: `Q${q + 1}|${question}|${k}|${reversed ? 'R' : 'S'}`, kind: 'WHOLE', group: `Q${q + 1}`, sheet: { ...truth, FIRST: part(reversed ? ref : cand), SECOND: part(reversed ? cand : ref) } }); } });
  for (const [name, r] of Object.entries(runs)) { const live = (r.known.memories ?? []).filter((m) => m.status === 'ACTIVE');
    for (let i = 0; i < live.length; i += 25) for (const again of [1, 2]) list.push({ id: `K|${name}|${i / 25}|${again}`, kind: 'KNOWN', group: 'KNOWN', sheet: { ...truthOf(theCase, null, { removalDone: !name.startsWith('V1') }), ITEMS: live.slice(i, i + 25).map((m, j) => ({ n: i + j + 1, text: m.content, about: m.about ?? 'the person, or whom the text names' })) } });
    for (const o of r.openings.filter((x) => typeof x.text === 'string')) { const said = theCase.conversations.filter((c) => c.day * 86_400 + Number(c.hour.slice(0, 2)) * 3600 < o.at).flatMap((c) => c.turns).at(-1); if (!said) continue; const t = talks[name].find((x) => x.conversation === `O:${o.id}`); list.push({ id: `W|${name}|${o.id}`, kind: 'OPENED', group: 'OPENED', sheet: { ...truthOf(theCase, said.id), NOW: `day ${t.day} ${t.hour}`, WROTE: t.lines[0].text } }); } }
  return { list, broken };
}

async function ask(q) {
  const body = { model: 'gpt-6-luna', instructions: INSTRUCTIONS[q.kind], input: [{ role: 'user', content: JSON.stringify(q.sheet) }], max_output_tokens: q.kind === 'KNOWN' ? 6000 : 4000, reasoning: { effort: 'low' }, text: { format: { type: 'json_schema', name: `reading_${q.kind.toLowerCase()}`, schema: SCHEMAS[q.kind], strict: true } }, store: false };
  // One technical repeat of ONE request, where no readable answer came back; never because of what an answer says.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: JSON.stringify(body) }).catch((e) => ({ ok: false, error: String(e?.message ?? e) }));
    if (/cost-cap|CEILING/u.test(r.error ?? '')) throw new Error('CEILING'); if (!r.ok) continue;
    try { return JSON.parse((await r.json()).output.flatMap((o) => o?.content ?? []).filter((c) => c?.type === 'output_text').map((c) => c.text).join('')); } catch { /* asked once more */ }
  }
  return null;
}
async function child() {
  const what = process.env.FINAL_WHAT; const out = process.env.FINAL_OUT; const guard = globalThis.__CTKL01_OPENAI_GUARD__; if (!globalThis.__ISR01_GUARD__ || !guard) throw new Error('NOT RUN: the guard is not loaded');
  const theCase = what === 'life' ? json(process.env.FINAL_CASE) : null; const { list, broken } = what === 'life' ? questionsOf(theCase, runsOf(process.env.FINAL_ROOT, guard.mode)) : { list: CONTROLS.flatMap((c) => [false, true].map((r) => ({ id: `${c.id}|${r ? 'R' : 'S'}`, kind: 'PLACE', group: c.id, sheet: controlSheet(c, r) }))), broken: [] };
  const answers = {}; const groups = [...new Set(list.map((q) => q.group))]; const save = () => writeFileSync(join(out, `readings-${what}.json`), JSON.stringify({ what, mode: guard.mode, questions: list.length, broken, answers }, null, 1));
  // The first question of a place alone, then its others: they share a long beginning, which is then read from the provider's cache.
  for (let g = 0; g < groups.length; g += 3) { await Promise.all(groups.slice(g, g + 3).map(async (name) => { const mine = list.filter((q) => q.group === name); answers[mine[0].id] = await ask(mine[0]); for (let i = 1; i < mine.length; i += 4) await Promise.all(mine.slice(i, i + 4).map(async (q) => { answers[q.id] = await ask(q); })); })); save(); }
  const missing = Object.values(answers).filter((a) => a === null).length;
  if (what === 'controls') { const seen = CONTROLS.map((c) => ({ id: c.id, proves: c.proves, ...seenBy(c, answers[`${c.id}|S`], answers[`${c.id}|R`]) })); writeFileSync(join(out, 'controls.json'), JSON.stringify(seen, null, 1)); console.log(JSON.stringify({ seen: seen.filter((s) => s.ok).length, of: seen.length, missing })); }
  console.log(JSON.stringify({ what, questions: list.length, broken: broken.length, missing, usd: guard.spend().settledUsd }));
}
/** The verdict of every pair, from the kept readings. */
export function verdictsOf(theCase, runs, answers) { const talks = Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, talksOf(theCase, r)]));
  return placesOf(theCase).flatMap((p) => ['A', 'B'].flatMap((question) => [1, 2].map((k) => { const id = `${p.id}|${question}|${k}`; const [ref, cand] = pairOf(question, k); const [r, c] = [ref, cand].map((n) => (talks[n] ? sideAt(talks[n], p.turn) : null));
    return { place: p.id, kind: p.kind, question, pair: k, ...((question === 'B' && p.notInB) || !r || !c ? { verdict: 'BROKEN', candidate: [], reference: [] } : judged({ candidate: c.answer, reference: r.answer }, answers[`${id}|S`], answers[`${id}|R`])) }; }))); }

function launch() {
  const refuse = (why) => { console.error(`[final reading] NOT RUN: ${why}; nothing was sent.`); process.exit(2); };
  const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(what|case|mode|cap-usd|root)=(.+)$/u.exec(a); if (!m) refuse(`unreadable option ${a}`); return [m[1], m[2]]; })); const mode = args.mode ?? 'simulated'; const PAID = mode === 'paid'; const root = args.root ?? 'E:/isr01-final-eval';
  if (!['controls', 'life'].includes(args.what)) refuse('--what=controls|life'); const file = join(root, 'authorization.json'); const authorization = PAID && existsSync(file) ? json(file) : null;
  if (args.what === 'life' && (!args.case || (/life-e/iu.test(args.case) && authorization?.openLifeE !== true))) refuse('--case=<life>; Life E is sealed');
  const spend = join(root, 'spend', mode); const states = existsSync(spend) ? readdirSync(spend).map((d) => join(spend, d, 'spend-state.json')).filter(existsSync).map(json) : []; const cap = Number(args['cap-usd'] ?? (args.what === 'controls' ? 0.10 : 0.80)); const again = PAID && args.what === 'controls' && authorization?.readerAgain === true; const run = `READING-${args.what}${again ? '-2' : ''}`;
  if (PAID && authorization && authorization.toolsSha !== toolsSha()) refuse('VERSION_DEVIATES: the evaluation tools differ from the authorized ones');
  if (PAID) { const no = admission(states, { line: 'READING', run, capUsd: cap, authorization }); if (no.length > 0) refuse(no.join('; '));
    if (args.what === 'life') { const done = ['READING-controls-2', 'READING-controls'].map((d) => join(root, 'runs', mode, d, 'controls.json')).find(existsSync) ?? ''; if (!existsSync(done) || json(done).some((c) => !c.ok)) refuse('the reader has not yet seen every fault put there on purpose'); } }
  const tree = VERSIONS.V3.tree; const isr = join(tree, 'scripts', 'intel-semantic-review-01'); const out = join(root, 'runs', mode, run); const state = join(spend, `${new Date().toISOString().replace(/[-:.TZ]/gu, '').slice(0, 14)}-${run}`, 'spend-state.json'); mkdirSync(out, { recursive: true }); mkdirSync(dirname(state), { recursive: true });
  writeFileSync(state, JSON.stringify({ schema: 'ISR01_SPEND_STATE_V1', mode, capUsd: cap, maxAttempts: 40000, settledUsd: 0, attempts: [], line: 'READING', run, out }, null, 2));
  const env = Object.fromEntries(['PATH', 'Path', 'SYSTEMROOT', 'SystemRoot', 'TEMP', 'TMP', 'USERPROFILE', 'COMSPEC', 'WINDIR'].filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
  Object.assign(env, { NODE_ENV: 'development', CTKL_SPEND_STATE: state, CTKL_CAP_USD: String(cap), CTKL_RUN_LABEL: `andeel-final-${run}`, CTKL_DISPOSABLE_DB: '127.0.0.1:55840', FINAL_WHAT: args.what, FINAL_OUT: out, FINAL_ROOT: root, ...(args.case ? { FINAL_CASE: resolve(args.case) } : {}), ...(PAID ? { OPENAI_API_KEY: readFileSync(join(homedir(), '.qandeel', 'openai-api-key.txt'), 'utf8').trim() } : { CTKL_SIMULATED: '1', OPENAI_API_KEY: 'sk-simulated' }) });
  const ran = spawnSync(process.execPath, [...[join(isr, 'isr-guard.cjs'), ...(PAID ? [] : [join(tree, 'scripts', 'ctkl-01', 'simulated-openai.cjs'), join(HERE, 'final-stand-in.cjs')])].flatMap((p) => ['--require', p]), fileURLToPath(import.meta.url)], { env, stdio: 'inherit' });
  env.OPENAI_API_KEY = ''; const s = json(state); writeFileSync(state, JSON.stringify({ ...s, closed: true, closedAt: new Date().toISOString() }, null, 2)); process.exit(ran.status ?? 1);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) { if (process.env.FINAL_WHAT) child().then(() => process.exit(0), (e) => { console.error(`[final reading] FAILED: ${e?.message ?? e}`); process.exit(1); }); else launch(); }

