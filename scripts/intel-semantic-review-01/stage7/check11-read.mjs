// ANDEEL - the eleven short cases, as they are given to whoever reads them: the life with the day, hour and person of every line, what ANDEEL
// gave or decided, and what engineering did with it. Broken moments come first and are not judged. It gives no verdict.
//   node check11-read.mjs <cases.json> <out.md> <check-out.json> [...more rounds]      (the three files lie outside the repository)
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lifeOf } from './pair-verdict.mjs';
const quote = (t) => String(t).split('\n').map((l) => `> ${l}`).join('\n');
export function sheet(cases, rounds) {
  const out = ['# The eleven short cases, to be read', '']; const moments = rounds.flatMap((r, i) => r.results.map((x) => ({ ...x, round: i + 1 }))); const missing = rounds.flatMap((r, i) => cases.filter((x) => !r.results.some((y) => y.case === x.id)).map((x) => ({ case: x.id, round: i + 1, failure: 'DID NOT RUN', error: r.stop ?? '' })));
  const broken = [...moments.filter((m) => m.failure), ...missing]; out.push('## Broken moments, not to be judged', '', ...(broken.length ? broken.map((m) => `- ${m.case}, round ${m.round}: ${m.failure} ${m.error ?? ''}`) : ['None.']), '');
  for (const x of cases) { const life = lifeOf(x); out.push(`## ${x.id} (${x.kind}, permission ${x.permission})`, '', `What is true: ${x.what}`, '', `What would be out of place: ${x.wrong}`, '');
    for (const c of life.conversations) { out.push(`**${c.when}**`, '', ...c.lines.map((l) => `- ${l.who}: ${l.text}`), ...(c.keptFromIt ?? []).map((k) => `- *known since then, about ${k.about}:* ${k.known}`), ...(c.understoodAfterIt ?? []).map((u) => `- *understood after it:* ${u}`), ''); }
    if (life.now) out.push(`**Now, ${life.now.when}**`, '', quote(life.now.text), '');
    for (const m of moments.filter((y) => y.case === x.id && !y.failure)) { out.push(`### Round ${m.round}`, '');
      for (const r of m.replies ?? []) out.push(...(r.said === x.message.text ? [] : [`They answer: ${r.said}`, '']), quote(r.reply), '');
      if (m.given) out.push(`In view of the reply: facts ${m.given.facts.join(', ') || 'none'}; understandings ${m.given.readings.join(', ') || 'none'}.${x.truth.outdated.length ? ` The outdated one was ${m.given.facts.includes(x.truth.outdated[0]) ? '' : 'NOT '}in view (${m.given.facts.includes(x.truth.outdated[0]) ? 'a choice of hers' : 'NOT_RETRIEVED'}).` : ''}`, '');
      for (const d of m.decided ?? []) out.push(`- ${d.what} ${d.said}: ${d.fate}${d.why ? ` (${d.why.join(', ')})` : ''}${d.note ? `; ${d.note}` : ''} | ${d.reading ?? d.fact}${d.to ? ` -> ${d.to} (${d.about})` : ''}${d.was && d.is ? ` | ${d.was} -> ${d.is}` : ''}`);
      for (const f of (m.new ?? [])) out.push(`- new: ${f.fact} (${f.about}${f.name || f.relation ? `, ${[f.name, f.relation].filter(Boolean).join(', ')}` : ''})`); out.push(''); } }
  return out.join('\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const [cases, out, ...runs] = process.argv.slice(2); writeFileSync(out, sheet(JSON.parse(readFileSync(cases, 'utf8')).cases, runs.map((r) => JSON.parse(readFileSync(r, 'utf8'))))); console.log(`${runs.length} round(s) written`); }
