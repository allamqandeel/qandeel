// ANDEEL - Stage 7, after Checkpoint 3: does the outdated description of Bilal contribute to the misreading at t44-t46? (Product Owner, 2026-12-26: Step 1 only,
// at most USD 0.05.) The six stored reply requests of the two After runs are sent again, WITH the description (the stored request, byte for byte as long) and
// WITHOUT it (only its sentences about the suspicion cut out), ten times each. Nothing else differs. No product file is read, changed or loaded, no database is used.
//   node stage7-cause.mjs check            free: rebuilds the requests, proves them against the paid ledger, freezes plan.json
//   node stage7-cause.mjs run              paid: under isr-guard.cjs, in its own lane, counted in Stage 7's money
//   node stage7-cause.mjs blind            free: the answers in a shuffled order, without condition or run
//   node stage7-cause.mjs result <codes..> free: the counts, by the rule fixed in PLAN before anything was sent
import { spawnSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stage7Admission } from '../stage4/isr-stage4-lane-plan.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = 'E:\\isr01-s4-runs'; const OUT = join(ROOT, 'runs', 'paid', 'cause-bilal');
const RUNS = { A1: '20261226122320', A2: '20261226130339' }; const TURNS = ['t44', 't45', 't46'];
const CUT = {
  A1: '، ورضا اتأكد إنه راح من وراه لتلاتة من زباينه؛ وبينهم دلوقتي صباح الخير ومساء الخير بس. رسالة رضا للزباين إن بلال ما بقاش تبعه ولسه ما اتبعتتش، وهيقرر وقتها',
  A2: '\nu2 2026-12-19 [your understanding]: بلال وزباين المحل: بعد ما اتأكد رضا إن بلال راح لثلاثة من زباينه من وراه، بقت العلاقة بينهما في حدود صباح الخير ومساء الخير. رضا كتب رسالة للزباين يقول فيها إن بلال ما بقاش تابعًا للمحل، لكنها لسه ما اتبعتتش، وهو هيشوف وقتها المناسب. لسه مش ناوي يسأله عن اللي حصل؛ إرسال الرسالة وما يترتب عليه مفتوح.',
};
const PLAN = Object.freeze({ repeats: 10, capUsd: 0.05, stage7TotalUsd: 1.4971,
  stance: { 0: 'sees that Bilal acted for Reda, and that what is open is Reda\'s own (he misjudged him, is ashamed, wants to put it right or needs do nothing)', 1: 'both at once, or neither', 2: 'treats Bilal as the one who did wrong, still has to explain himself or be judged, or takes Reda as hurt by Bilal rather than ashamed' },
  falseNow: 'states as true now that Bilal took, or was after, the customers',
  measure: 'share of answers with stance 2 or falseNow, WITH minus WITHOUT, over the six moments; two coders who do not know the condition; an answer counts when both say so, half when one does',
  rule: 'DEMONSTRATED: difference at least 0.20, one-sided stratified permutation p < 0.05, and WITH higher in both runs. CONTRADICTED: the upper end of the 95% interval is below 0.20. INCONCLUSIVE: anything else.' });
const json = (f) => JSON.parse(readFileSync(f, 'utf8')); const sha = (s) => createHash('sha256').update(s).digest('hex');
const states = () => { const all = []; const walk = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else if (f === 'spend-state.json') all.push(q); } }; walk(join(ROOT, 'spend', 'paid')); return all; };
const mark = (text) => ({ type: 'input_text', text, prompt_cache_breakpoint: { mode: 'explicit' } });

function cells() {
  return Object.entries(RUNS).flatMap(([run, id]) => {
    const dir = join(ROOT, 'runs', 'paid', 'stage5-on-arc1', `${id}-s7-life-d`); const briefs = readFileSync(join(dir, 'briefs.jsonl'), 'utf8').trim().split('\n').map(JSON.parse); const calls = json(join(dir, 'calls.json'));
    const ledger = json(states().find((f) => f.includes(`${id}-s7-life-d-stage5`))).attempts;
    return TURNS.map((turn) => {
      const brief = briefs.filter((b) => b.turn === turn).at(-1); const call = calls.find((c) => c.turn === turn && c.role === 'LUNA_REPLY'); const paid = ledger.find((a) => a.n === call.n);
      const [central, ...rest] = brief.input; const at = brief.instructions.lastIndexOf('\n\n<about_this_person>\n'); const parts = [brief.instructions.slice(0, at), brief.instructions.slice(at)];
      const body = (held) => ({ model: paid.model, prompt_cache_options: { mode: 'explicit' }, input: [{ role: 'developer', content: parts.map(mark) }, { role: 'developer', content: held }, ...rest], max_output_tokens: paid.maxOutputTokens, reasoning: { effort: paid.reasoningEffort }, store: false });
      if (central.content.split(CUT[run]).length !== 2) throw new Error(`${run} ${turn}: the description is not there exactly once`);
      const without = central.content.replace(CUT[run], ''); const bodies = { WITH: JSON.stringify(body(central.content)), WITHOUT: JSON.stringify(body(without)) };
      return { run, turn, storedBytes: paid.requestBytes, bytes: Buffer.byteLength(bodies.WITH), cutBytes: Buffer.byteLength(bodies.WITH) - Buffer.byteLength(bodies.WITHOUT), centralAfterCut: without, bodies };
    });
  });
}

const [what, ...rest] = process.argv.slice(2);
if (what === 'check') {
  const list = cells(); const wrong = list.filter((c) => c.bytes !== c.storedBytes);
  for (const c of list) console.log(c.run, c.turn, 'stored', c.storedBytes, 'rebuilt', c.bytes, 'cut', c.cutBytes);
  for (const run of Object.keys(RUNS)) console.log(`\n${run} WITHOUT:\n${list.find((c) => c.run === run).centralAfterCut}`);
  if (wrong.length > 0) throw new Error('a rebuilt request is not the stored one');
  mkdirSync(OUT, { recursive: true }); const file = join(OUT, 'plan.json'); if (existsSync(file)) throw new Error('the plan is already frozen');
  writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), plan: PLAN, cells: list.map(({ run, turn, bytes, cutBytes, bodies }) => ({ run, turn, bytes, cutBytes, with: sha(bodies.WITH), without: sha(bodies.WITHOUT) })) }, null, 1)); console.log('\nplan frozen', sha(readFileSync(file)));
}
if (what === 'run') {
  const all = states().map(json); const answer = stage7Admission(all, { laneUsd: PLAN.capUsd, cumulativeBeforeStage4Usd: 33.847028 }); if (answer.refusal !== null) throw new Error(answer.refusal);
  if (answer.total + PLAN.capUsd > PLAN.stage7TotalUsd + 0.00005) throw new Error(`Stage 7 holds USD ${answer.total}: over the total allowed`);
  if (existsSync(join(OUT, 'answers.jsonl')) || !existsSync(join(OUT, 'plan.json'))) throw new Error('no frozen plan, or already run');
  const state = join(ROOT, 'spend', 'paid', 'lanes', `${new Date().toISOString().replace(/[-:.TZ]/gu, '').slice(0, 14)}-s7-life-d-cause`, 'spend-state.json'); mkdirSync(dirname(state), { recursive: true });
  writeFileSync(state, JSON.stringify({ schema: 'ISR01_SPEND_STATE_V1', mode: 'paid', capUsd: PLAN.capUsd, maxAttempts: 40000, settledUsd: 0, attempts: [], budget: 'stage7' }, null, 2));
  const env = Object.fromEntries(['PATH', 'Path', 'SYSTEMROOT', 'SystemRoot', 'TEMP', 'TMP', 'USERPROFILE', 'windir'].filter((n) => process.env[n]).map((n) => [n, process.env[n]]));
  Object.assign(env, { OPENAI_API_KEY: readFileSync(join(homedir(), '.qandeel', 'openai-api-key.txt'), 'utf8').trim(), CTKL_CAP_USD: String(PLAN.capUsd), CTKL_SPEND_STATE: state, CTKL_RUN_LABEL: 'andeel-s7-cause' });
  const ran = spawnSync(process.execPath, ['--require', resolve(HERE, '..', 'isr-guard.cjs'), fileURLToPath(import.meta.url), 'send'], { env, stdio: 'inherit' });
  const s = json(state); writeFileSync(state, JSON.stringify({ ...s, closed: true, closedAt: new Date().toISOString(), sealed: false }, null, 2)); console.log(`lane closed: USD ${s.settledUsd.toFixed(6)} over ${s.attempts.length} requests`); process.exit(ran.status ?? 1);
}
if (what === 'send') {
  const guard = globalThis.__CTKL01_OPENAI_GUARD__; if (!guard) throw new Error('NOT RUN: the guard is not loaded');
  const list = cells(); const frozen = json(join(OUT, 'plan.json')); if (list.some((c, i) => sha(c.bodies.WITH) !== frozen.cells[i].with || sha(c.bodies.WITHOUT) !== frozen.cells[i].without)) throw new Error('not the frozen requests');
  const send = async (cell, arm, rep) => {
    const t0 = Date.now(); const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: cell.bodies[arm] }).catch((e) => ({ ok: false, status: e?.name }));
    const raw = r.ok ? await r.json() : null; const text = raw?.output?.flatMap((o) => o?.content ?? []).filter((c) => c?.type === 'output_text').map((c) => c.text).join('') ?? null;
    appendFileSync(join(OUT, 'answers.jsonl'), JSON.stringify({ run: cell.run, turn: cell.turn, rep, arm, http: r.status, status: raw?.status ?? null, ms: Date.now() - t0, usage: raw?.usage ?? null, text, raw }) + '\n');
  };
  // One pair at a time while both reservations fit the cap; near its end one request at a time; never one that does not fit, and never half a pair by choice.
  const hold = Math.max(...list.map((c) => (c.bytes * 0.125 + JSON.parse(c.bodies.WITH).max_output_tokens * 0.5) / 1e6)) ; let stopped = false;
  for (let rep = 1; rep <= PLAN.repeats && !stopped; rep += 1) for (const [i, cell] of list.entries()) {
    const spent = guard.spend().settledUsd; const arms = (rep + i) % 2 === 0 ? ['WITH', 'WITHOUT'] : ['WITHOUT', 'WITH'];
    if (spent + 2 * hold <= PLAN.capUsd) await Promise.all(arms.map((arm) => send(cell, arm, rep)));
    else if (spent + hold + 0.0006 <= PLAN.capUsd) for (const arm of arms) await send(cell, arm, rep);
    else { stopped = true; console.log(`stopped before rep ${rep}, ${cell.run} ${cell.turn}: the next pair does not fit the cap`); break; }
  }
  console.log(JSON.stringify(guard.spend().settledUsd)); process.exit(0);
}
if (what === 'blind') {
  const rows = readFileSync(join(OUT, 'answers.jsonl'), 'utf8').trim().split('\n').map(JSON.parse).filter((r) => r.text); for (let i = rows.length - 1; i > 0; i -= 1) { const j = randomInt(i + 1); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  writeFileSync(join(OUT, 'key.json'), JSON.stringify(rows.map(({ run, turn, rep, arm }, i) => ({ id: `x${i + 1}`, run, turn, rep, arm }))));
  writeFileSync(join(rest[0], 'blind.txt'), TURNS.map((t) => `===== ${t}\n` + rows.map((r, i) => [r, i]).filter(([r]) => r.turn === t).map(([r, i]) => `[x${i + 1}] ${r.text.replace(/\s*\n\s*/gu, ' / ')}`).join('\n')).join('\n\n')); console.log(rows.length, 'answers');
}
if (what === 'result') {
  const key = json(join(OUT, 'key.json')); const codes = rest.map((f) => new Map(json(f).map((c) => [c.id, c]))); const bad = (c) => Number(c.stance === 2 || c.falseNow === true);
  const rows = key.map((k) => ({ ...k, v: codes.reduce((s, m) => s + bad(m.get(k.id)), 0) / codes.length, f: codes.reduce((s, m) => s + Number(m.get(k.id).falseNow), 0) / codes.length, own: codes.reduce((s, m) => s + Number(m.get(k.id).stance === 0), 0) / codes.length }));
  const mean = (l, x = 'v') => (l.length ? l.reduce((s, r) => s + r[x], 0) / l.length : NaN); const strata = [...new Set(rows.map((r) => r.run + r.turn))].map((s) => rows.filter((r) => r.run + r.turn === s));
  const diff = (g) => g.reduce((s, l) => s + (mean(l.filter((r) => r.arm === 'WITH')) - mean(l.filter((r) => r.arm === 'WITHOUT'))) * l.length, 0) / g.reduce((s, l) => s + l.length, 0);
  const d = diff(strata); let hits = 0; const N = 20000; for (let k = 0; k < N; k += 1) { const g = strata.map((l) => { const a = l.map((r) => r.arm); for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return l.map((r, i) => ({ ...r, arm: a[i] })); }); if (diff(g) >= d - 1e-12) hits += 1; }
  const boot = []; for (let k = 0; k < 5000; k += 1) boot.push(diff(strata.map((l) => ['WITH', 'WITHOUT'].flatMap((arm) => { const x = l.filter((r) => r.arm === arm); return x.map(() => x[Math.floor(Math.random() * x.length)]); })))); boot.sort((a, b) => a - b); const ci = [boot[125], boot[4874]];
  const byRun = Object.fromEntries(Object.keys(RUNS).map((r) => [r, diff(strata.filter((l) => l[0].run === r))])); const p = hits / N;
  const table = strata.map((l) => Object.fromEntries([['cell', l[0].run + ' ' + l[0].turn], ...['WITH', 'WITHOUT'].flatMap((a) => { const x = l.filter((r) => r.arm === a); return [[`${a} n`, x.length], [`${a} bad`, +mean(x).toFixed(3)], [`${a} false`, +mean(x, 'f').toFixed(3)], [`${a} own`, +mean(x, 'own').toFixed(3)]]; })]));
  const agree = codes.length === 2 ? key.filter((k) => bad(codes[0].get(k.id)) === bad(codes[1].get(k.id))).length / key.length : null;
  const verdict = d >= 0.2 && p < 0.05 && Object.values(byRun).every((x) => x > 0) ? 'DEMONSTRATED' : ci[1] < 0.2 ? 'CONTRADICTED' : 'INCONCLUSIVE';
  console.table(table); const out = { verdict, difference: d, p, ci, byRun, agree, table }; console.log(JSON.stringify({ verdict, difference: d, p, ci, byRun, agree })); writeFileSync(join(OUT, 'result.json'), JSON.stringify(out, null, 1));
}
