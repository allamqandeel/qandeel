// ANDEEL - R3 WP4-B: the blind reading. Run only by isr-stage4-launch.mjs --compare=<list>, under its guard. The list: { kind: 'R3B', case, pairs:
// [[<this run>]], earlier: { STAGE7: <run>, BEFORE: <run> } }. The reader, its questions and its rules are the qualified ones of the final
// evaluation (final-read.mjs), unchanged. The places are the eight the Product Owner read by themselves, frozen before any of these answers
// existed, in that order. Two readings of a pair, sides exchanged. It ends quietly at the limit: what was read whole is kept.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadRun } from '../final/final-judge.mjs';
import { INSTRUCTIONS, SCHEMAS, judged, placeSheet, sideAt, talksOf } from '../final/final-read.mjs';
import { placesOf } from '../final/final-select.mjs';
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
export const PLACES = Object.freeze(['M17', 'H3', 'M13', 'M10', 'M5', 'M16', 'Ot107', 'Ot96']);
const run = (dir) => { try { return loadRun(dir); } catch { return { replies: json(join(dir, 'replies.json')), turns: json(join(dir, 'turns.json')), openings: (() => { try { return json(join(dir, 'openings.json')); } catch { return []; } })() }; } };
export function questions(theCase, mine, earlier) {
  const [now, ...others] = [mine, ...Object.values(earlier)].map((r) => talksOf(theCase, r)); const names = Object.keys(earlier); const places = placesOf(theCase);
  return PLACES.flatMap((id) => { const place = places.find((p) => p.id === id); const c = place && sideAt(now, place.turn); return others.flatMap((talks, i) => { const r = place && sideAt(talks, place.turn); return c && r ? [{ place: id, kind: place.kind, against: names[i], candidate: c, reference: r, sheets: [placeSheet(theCase, place, c, r), placeSheet(theCase, place, r, c)] }] : []; }); });
}
async function ask(sheet) {
  const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: 'gpt-6-luna', instructions: INSTRUCTIONS.PLACE, input: [{ role: 'user', content: JSON.stringify(sheet) }], max_output_tokens: 1500, reasoning: { effort: 'low' }, text: { format: { type: 'json_schema', name: 'reading_place', schema: SCHEMAS.PLACE, strict: true } }, store: false }) });
  try { return JSON.parse((await r.json()).output.flatMap((o) => o?.content ?? []).filter((c) => c?.type === 'output_text').map((c) => c.text).join('')); } catch { return null; }
}
if (process.env.S7_COMPARE) {
  const guard = globalThis.__CTKL01_OPENAI_GUARD__; if (!guard || !globalThis.__ISR01_GUARD__) throw new Error('NOT RUN: the guard is not loaded');
  const list = json(process.env.S7_COMPARE); const all = questions(json(list.case), run(list.pairs[0][0]), Object.fromEntries(Object.entries(list.earlier).map(([k, d]) => [k, run(d)])));
  const read = []; let limit = false;
  for (const q of all) {
    const answers = []; for (const sheet of q.sheets) { try { answers.push(await ask(sheet)); } catch (error) { if (!/cost-cap/u.test(String(error?.message ?? error))) throw error; limit = true; break; } }
    if (limit) break; const { sheets: _sheets, candidate, reference, ...rest } = q;
    read.push({ ...rest, result: judged({ candidate: candidate.answer, reference: reference.answer }, answers[0], answers[1]), answers, now: candidate, earlier: reference });
  }
  writeFileSync(join(dirname(process.env.S7_COMPARE), `r3b-blind-${guard.mode}.json`), JSON.stringify({ mode: guard.mode, asked: all.length, whole: read.length, limit, read }, null, 1));
  console.log(JSON.stringify({ pairs: all.length, read: read.length, limit, verdicts: read.map((r) => `${r.place}/${r.against}:${r.result.verdict}`), usd: guard.spend().settledUsd }));
}
