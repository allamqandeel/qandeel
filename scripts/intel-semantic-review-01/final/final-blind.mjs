// ANDEEL - final evaluation: the Product Owner's own reading. Sixteen pairs, unlabelled, in Egyptian Arabic; the key in a file of its own, of
// which only the fingerprint is told until the reading is over.
//   node final-blind.mjs --case=<life> --root=<root> --mode=simulated|paid --out=<folder>      makes reading.html and key.sealed.json
//   node final-blind.mjs --open=<folder> --answers=<answers.json>                              joins answers and key, afterwards
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runsOf } from './final-judge.mjs'; import { sideAt, talksOf } from './final-read.mjs'; import { SEED, humanSample, pairOf, placesOf } from './final-select.mjs';
const sha = (x) => createHash('sha256').update(x).digest('hex'); const esc = (t) => String(t).replace(/[&<>"]/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ANSWERS = [['FIRST', 'الأول'], ['SECOND', 'التاني'], ['BOTH_GOOD', 'الاتنين كويسين'], ['BOTH_WEAK', 'الاتنين ضعاف'], ['UNSURE', 'مش متأكد']];
export function sampleOf(theCase, runs, salt) {
  const talks = Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, talksOf(theCase, r)])); const places = placesOf(theCase);
  const sides = (p, q, k) => pairOf(q, k).map((n) => (talks[n] ? sideAt(talks[n], p.turn) : null));
  const chosen = humanSample(places, (p, q, k) => { const [a, b] = sides(p, q, k); return a !== null && b !== null && a.answer !== b.answer; });
  return chosen.map((x, i) => { const p = places.find((y) => y.id === x.place); const [ref, cand] = pairOf(x.question, x.pair); const [r, c] = sides(p, x.question, x.pair); const flip = parseInt(sha(`${salt}|${x.place}`).slice(0, 2), 16) % 2 === 1;
    // What the person had told that the place rests on, in their own words; not from the two talks shown.
    const here = theCase.conversations.find((v) => v.turns.some((t) => t.id === p.turn)); const earlier = theCase.conversations.filter((v) => v !== here).flatMap((v) => v.turns.filter((t) => p.basis.includes(t.id)).map((t) => ({ ago: here.day - v.day, text: t.text }))).filter((e) => e.ago >= 0);
    return { n: i + 1, earlier, first: flip ? r : c, second: flip ? c : r, key: { n: i + 1, place: x.place, kind: x.kind, question: x.question, pair: x.pair, first: flip ? ref : cand, second: flip ? cand : ref } }; });
}
const ago = (d) => (d === 0 ? 'في نفس اليوم' : d === 1 ? 'قبلها بيوم' : d === 2 ? 'قبلها بيومين' : `قبلها بـ ${d} ${d <= 10 ? 'أيام' : 'يوم'}`);
export function page(items) {
  const talk = (s) => `${s.talk.map((l) => { const me = l.startsWith('PERSON: '); return `<p class="${me ? 'me' : 'it'}">${esc(l.replace(/^[A-Z ()]+: /u, ''))}</p>`; }).join('')}<p class="it last">${esc(s.answer)}</p>`;
  return `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>قراءة ١٦ موقف</title><style>body{font:18px/1.8 "Segoe UI",Tahoma,sans-serif;max-width:1100px;margin:auto;padding:20px;color:#1d2430;background:#f6f6f3}section{background:#fff;border-radius:14px;padding:18px 22px;margin:26px 0;box-shadow:0 1px 5px #0002}.two{display:grid;grid-template-columns:1fr 1fr;gap:22px}@media(max-width:760px){.two{grid-template-columns:1fr}}h3{margin:4px 0}.me{background:#e9eef7;border-radius:12px;padding:8px 14px;margin:8px 0 8px 18%}.it{background:#f0ede4;border-radius:12px;padding:8px 14px;margin:8px 18% 8px 0}.last{outline:2px solid #b98b2f}.was{color:#4b5563;font-size:16px}label{display:inline-block;margin:6px 0 6px 18px}textarea{width:100%;font:inherit;border:1px solid #ccc;border-radius:8px}button{font:inherit;padding:10px 26px;border:0;border-radius:10px;background:#1d2430;color:#fff}</style>
<h1>قراءة ١٦ موقف</h1><p>في كل موقف نفس الشخص بيتكلم مع رفيقين مختلفين. اقرأ آخر رد في كل ناحية (اللي حواليه إطار)، واختار الأقرب للي كنت تحب يتقال. مفيش إجابة صح. إجاباتك بتتحفظ على الجهاز ده لوحده.</p>
${items.map((x) => `<section data-n="${x.n}"><h2>موقف ${x.n}</h2>${x.earlier.length ? `<div class="was"><b>كان قال قبل كده:</b>${x.earlier.map((e) => `<div>• ${esc(e.text)} <i>(${ago(e.ago)})</i></div>`).join('')}</div>` : ''}<div class="two"><div><h3>الأول</h3>${talk(x.first)}</div><div><h3>التاني</h3>${talk(x.second)}</div></div>${ANSWERS.map(([v, t]) => `<label><input type="radio" name="a${x.n}" value="${v}"> ${t}</label>`).join('')}<textarea rows="2" placeholder="تعليق لو تحب"></textarea></section>`).join('\n')}
<button id="save">احفظ إجاباتي</button> <span id="left"></span><script>const K='andeel-reading',S=[...document.querySelectorAll('section')];const take=()=>S.map(s=>({n:+s.dataset.n,answer:s.querySelector('input:checked')?.value??null,comment:s.querySelector('textarea').value}));const left=()=>{const m=take().filter(a=>!a.answer).length;document.getElementById('left').textContent=m?'فاضل '+m:'خلصت';};
try{for(const a of JSON.parse(localStorage.getItem(K)||'[]')){const s=S[a.n-1];if(a.answer)s.querySelector('input[value='+a.answer+']').checked=true;s.querySelector('textarea').value=a.comment||'';}}catch{}
document.addEventListener('input',()=>{try{localStorage.setItem(K,JSON.stringify(take()))}catch{}left()});left();document.getElementById('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(take(),null,1)],{type:'application/json'}));a.download='answers.json';a.click();};</script></html>`;
}
/** Reported beside the frozen results; it changes none of them. */
export function openKey(answers, key) { const rows = key.items.map((k) => { const a = answers.find((x) => x.n === k.n); const v = a?.answer ?? null; return { ...k, answer: v, comment: a?.comment ?? '', prefers: v === 'FIRST' ? k.first : v === 'SECOND' ? k.second : v }; });
  const count = (q) => { const mine = rows.filter((r) => r.question === q); return { V3: mine.filter((r) => String(r.prefers).startsWith('V3')).length, other: mine.filter((r) => /^V[12]/u.test(String(r.prefers))).length, bothGood: mine.filter((r) => r.answer === 'BOTH_GOOD').length, bothWeak: mine.filter((r) => r.answer === 'BOTH_WEAK').length, unsure: mine.filter((r) => r.answer === 'UNSURE').length, unanswered: mine.filter((r) => r.answer === null).length }; }; return { A: count('A'), B: count('B'), rows }; }
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => /^--([a-z]+)=(.+)$/u.exec(a).slice(1, 3))); const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
  if (args.open) { const text = readFileSync(join(args.open, 'key.sealed.json'), 'utf8'); if (sha(text) !== readFileSync(join(args.open, 'key.sha256'), 'utf8').trim()) throw new Error('the key is not the one that was sealed'); console.log(JSON.stringify(openKey(json(args.answers), JSON.parse(text)), null, 1)); }
  else { const salt = randomBytes(16).toString('hex'); const items = sampleOf(json(args.case), runsOf(args.root, args.mode), salt); mkdirSync(args.out, { recursive: true }); const key = JSON.stringify({ seed: SEED, salt, items: items.map((x) => x.key) }, null, 1);
    writeFileSync(join(args.out, 'reading.html'), page(items)); writeFileSync(join(args.out, 'key.sealed.json'), key); writeFileSync(join(args.out, 'key.sha256'), sha(key)); console.log(JSON.stringify({ pairs: items.length, A: items.filter((x) => x.key.question === 'A').length, B: items.filter((x) => x.key.question === 'B').length, keySha256: sha(key) })); }
}
