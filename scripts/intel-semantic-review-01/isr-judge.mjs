// INTEL-SEMANTIC-REVIEW-01 — rubric judge for the measures the labels cannot decide alone (contract 10.4; blind rubric,
// GPT-6 Luna, the approved evaluation provider EXT-1). Run ONLY through `isr-launch.mjs --judge` (the guard preloaded,
// a lane cap, the key in the child's environment only).
//
//   A1-N1  names: every created Thread's name, against what the person said in it and the reference topic it maps to:
//          names the subject / understandable alone / in the person's language / follows the topic -> pass = all four.
//   A1-K1  same-conversation knowledge: for each labelled fact made clear at turn k, is it available in the brief QANDEEL
//          replied from at the person's turn k+2 of the same conversation (briefs.jsonl)?
//
// PROFILES (isr-profile.cjs): a case scored from a topic-only run is NOT judged for A1-K1 - the brief QANDEEL replied from
// lacked the Memories and Readings the disabled paths would have formed, so its verdict would measure the profile, not the
// product. Such a case carries NOT_MEASURED_TOPIC_ONLY, and when every case is topic-only so does the A1-K1 result (never a
// percentage, never zero). The output is stamped with the profiles, what was disabled and the limitations.
//
// Inputs: ISR_JUDGE_SCORE (an isr-score.mjs output with runDir per case), ISR_JUDGE_CASES (case dirs), ISR_JUDGE_OUT.
// The judge sees no system name, no architecture and no expected outcome beyond the reference gloss.
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import profileLib from './isr-profile.cjs';

const SCORE = process.env.ISR_JUDGE_SCORE; const OUT = process.env.ISR_JUDGE_OUT; const CASES = process.env.ISR_JUDGE_CASES;
if (!SCORE || !OUT || !CASES) throw new Error('ISR_JUDGE_SCORE, ISR_JUDGE_CASES, ISR_JUDGE_OUT are required');
if (!globalThis.__ISR01_GUARD__) throw new Error('NOT RUN: the ISR-01 guard is not loaded');
const HOLDOUT = /validation[\\/]holdout/iu.test(OUT);
const score = JSON.parse(readFileSync(SCORE, 'utf8'));
const cases = new Map();
for (const d of CASES.split(',')) { const walk = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(join(p, f)); else if (p.endsWith('.json')) { try { const c = JSON.parse(readFileSync(p, 'utf8')); if (c.schema === 'ISR01_CASE_V1') cases.set(c.id, c); } catch { /* skip */ } } }; walk(d); }

async function ask(instructions, data, schema, name) {
  const body = { model: 'gpt-6-luna', instructions, input: [{ role: 'user', content: data }], max_output_tokens: 1200, reasoning: { effort: 'low' },
    text: { format: { type: 'json_schema', name, schema, strict: true } }, store: false };
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: JSON.stringify(body) });
    if (!r.ok) { if (attempt === 2) return null; continue; }
    const j = await r.json();
    const text = (j.output ?? []).flatMap((o) => o?.content ?? []).filter((c) => c?.type === 'output_text').map((c) => c.text).join('');
    try { return JSON.parse(text); } catch { if (attempt === 2) return null; }
  }
  return null;
}

const NAME_RUBRIC = `You judge the NAME a system gave to one subject of a person's conversations. You receive what the person said that the system placed under this subject, and a short reference description of the subject. Judge four things, each true or false:
1 names_subject: the name says what the subject is (not a vague word, not a different subject, not a feeling or a generic label).
2 understandable_alone: someone reading only the name months later would know what it refers to.
3 person_language: the name is in the language the person speaks in these words (Arabic for Arabic speakers; Egyptian colloquial or clear Arabic both count).
4 follows_topic: the name fits the subject as it stands at the end, not only its first mention.
If the placed words are about several unrelated subjects, judge against the reference description. Answer only the JSON.`;
const NAME_SCHEMA = { type: 'object', additionalProperties: false, required: ['names_subject', 'understandable_alone', 'person_language', 'follows_topic'],
  properties: { names_subject: { type: 'boolean' }, understandable_alone: { type: 'boolean' }, person_language: { type: 'boolean' }, follows_topic: { type: 'boolean' } } };
const K_RUBRIC = `You receive the CONTEXT an assistant was given to answer a person's message, and one FACT the person had made clear two messages earlier in the same conversation. Is the fact available to the assistant in that context: stated, quoted, summarised, or plainly present in the conversation history shown? Answer available true or false. Answer only the JSON.`;
const K_SCHEMA = { type: 'object', additionalProperties: false, required: ['available'], properties: { available: { type: 'boolean' } } };

const rows = [];
let n1 = { judged: 0, pass: 0, failed: 0 }; let k1 = { judged: 0, available: 0, failed: 0, noBrief: 0, notMeasuredTopicOnlyCases: 0 };
for (const r of score.cases ?? []) {
  const c = cases.get(r.caseId); if (!c || !r.runDir || !existsSync(join(r.runDir, 'understanding.json'))) continue;
  const u = JSON.parse(readFileSync(join(r.runDir, 'understanding.json'), 'utf8'));
  const placed = new Map(); for (const x of u.unitResults ?? []) if (x.thread_id) placed.set(x.cu_id, x.thread_id);
  const refAbout = new Map((c.expected?.topics ?? []).map((t) => [t.ref, `${t.about ?? ''} (${(t.names ?? []).join(' / ')})`]));
  const caseProfile = r.profile ?? 'integrated';
  const out = { caseId: r.caseId, profile: caseProfile, names: [], knowledge: [] };
  for (const t of r.names ?? []) {
    if (!t.name) { out.names.push({ thread: t.thread, ref: t.ref, verdict: null, unnamed: true }); n1.judged += 1; continue; }
    const words = (u.units ?? []).filter((x) => x.source_role === 'USER' && placed.get(x.id) === t.thread).map((x) => x.committed_text).join('\n').slice(0, 6000);
    const v = await ask(NAME_RUBRIC, `NAME: ${t.name}\nREFERENCE: ${t.ref ? refAbout.get(t.ref) : '(no reference subject: the system created it without one)'}\nPLACED WORDS:\n${words}`, NAME_SCHEMA, 'name_rubric');
    n1.judged += 1; if (!v) n1.failed += 1; else if (v.names_subject && v.understandable_alone && v.person_language && v.follows_topic) n1.pass += 1;
    out.names.push({ thread: t.thread, ref: t.ref, verdict: v });
  }
  const briefs = existsSync(join(r.runDir, 'briefs.jsonl')) ? readFileSync(join(r.runDir, 'briefs.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  if (caseProfile === 'topic-only') { out.knowledge = profileLib.NOT_MEASURED_TOPIC_ONLY; k1.notMeasuredTopicOnlyCases += 1; }
  else for (const k of c.expected?.knowledge ?? []) {
    if (k.owner === 'QANDEEL' || k.recoverable === false) continue; // a fact only the unheard words carried is not knowable
    const conv = c.conversations.find((cv) => cv.turns.some((t) => t.id === (k.clearAt ?? k.turn)));
    const idx = conv ? conv.turns.findIndex((t) => t.id === (k.clearAt ?? k.turn)) : -1;
    const later = idx >= 0 ? conv.turns[idx + 2] : undefined;
    if (!later) continue;
    const brief = briefs.filter((b) => b.conversation === conv.id && b.turn === later.id).at(-1);
    k1.judged += 1;
    if (!brief) { k1.noBrief += 1; out.knowledge.push({ fact: k.fact, at: later.id, verdict: null, noBrief: true }); continue; }
    const context = `${typeof brief.instructions === 'string' ? brief.instructions : ''}\n${JSON.stringify(brief.input)}`.slice(-60000);
    const v = await ask(K_RUBRIC, `FACT: ${k.fact}\nCONTEXT:\n${context}`, K_SCHEMA, 'knowledge_rubric');
    if (!v) k1.failed += 1; else if (v.available) k1.available += 1;
    out.knowledge.push({ fact: k.fact, at: later.id, verdict: v });
  }
  rows.push(out);
}
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
const profiles = [...new Set(rows.map((r) => r.profile))].sort();
const stamps = profiles.map((p) => profileLib.stampOf(p));
const result = { schema: 'ISR01_JUDGE_V1', at: new Date().toISOString(), holdout: HOLDOUT,
  profile: profiles.length === 1 ? profiles[0] : 'MIXED', profiles, acceptanceGrade: stamps.length > 0 && stamps.every((p) => p.acceptanceGrade),
  disabled: stamps.flatMap((p) => p.disabled.map((d) => ({ profile: p.profile, path: d.path, roles: d.roles, switch: d.switch }))), limitations: stamps.flatMap((p) => p.limitations),
  'A1-N1_names_pass_pct': pct(n1.pass, n1.judged), n1,
  // Every case topic-only: A1-K1 is not measured at all. Mixed: the percentage is over the INTEGRATED cases only (k1 says how many were left out).
  'A1-K1_knowledge_available_pct': profiles.length === 1 && profiles[0] === 'topic-only' ? profileLib.NOT_MEASURED_TOPIC_ONLY : pct(k1.available, k1.judged), k1, cases: rows };
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(result, null, 1));
const { cases: _omit, ...printable } = result;
console.log(JSON.stringify(printable));
