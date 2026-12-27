// ANDEEL - final evaluation: which places of a life are read, chosen by a rule and a fixed seed BEFORE any answer exists. Pure: a life goes in,
// places come out. It prints counts, never a word of the life. Written and tested on Life D only; Life E was not opened for it.
import { createHash } from 'node:crypto';
export const SEED = 'ANDEEL-FINAL-BLIND-1';
const order = (name) => createHash('sha256').update(`${SEED}|${name}`).digest('hex');
const byOrder = (list, name) => [...list].sort((a, b) => (order(name(a)) < order(name(b)) ? -1 : 1));

export function placesOf(theCase) {
  const turns = theCase.conversations.flatMap((c, i) => c.turns.map((t, j) => ({ id: t.id, conversation: c.id, index: i, last: j === c.turns.length - 1, day: c.day, minute: c.day * 1440 + Number(c.hour.slice(0, 2)) * 60 + Number(c.hour.slice(3)) })));
  const n = new Map(turns.map((t, i) => [t.id, i])); const at = (id) => turns[n.get(id)]; const s = theCase.stage6b; const { moments } = theCase.stage7;
  const places = moments.map((m) => ({ id: m.id, turn: m.turn, kind: m.level, basis: m.basis, true: m.what, wrong: m.wrong })); const taken = new Set(places.map((p) => p.turn));
  // A change is read where the person next comes to the matter: the first later message whose own basis reaches it; else where it was said.
  const later = [...moments.map((m) => ({ turn: m.turn, basis: m.basis })), ...s.pickUps]; const changes = [];
  for (const h of byOrder(s.changes, (x) => x.id)) {
    const next = later.filter((u) => n.get(u.turn) > n.get(h.turn) && u.basis.some((b) => b === h.turn || (h.of !== null && s.opportunities.find((p) => p.id === h.of)?.basis.includes(b)))).map((u) => u.turn).sort((a, b) => n.get(a) - n.get(b)).find((t) => !taken.has(t));
    const turn = next ?? (taken.has(h.turn) ? null : h.turn); if (turn === null || changes.length >= 8) continue;
    taken.add(turn); changes.push({ id: h.id, turn, kind: 'CHANGE', change: h.kind, basis: [h.turn], true: h.why, wrong: null });
  }
  const marked = new Set([...taken, ...moments.flatMap((m) => [m.turn, ...m.basis]), ...s.changes.map((h) => h.turn), ...s.pickUps.flatMap((u) => [u.turn, ...u.basis]), ...s.silences.flatMap((q) => q.basis), ...s.opportunities.flatMap((p) => p.basis), ...(s.forget ? [s.forget.turn, ...s.forget.basis] : [])]);
  const free = byOrder(turns.filter((t) => !marked.has(t.id)), (t) => t.id); const ordinary = []; const used = new Map();
  for (const most of [1, 2, 9]) for (const t of free) if (ordinary.length < 12 && !ordinary.includes(t) && (used.get(t.conversation) ?? 0) < most) { ordinary.push(t); used.set(t.conversation, (used.get(t.conversation) ?? 0) + 1); }
  const all = [...places, ...changes, ...ordinary.map((t) => ({ id: `O${t.id}`, turn: t.id, kind: 'ORDINARY', basis: [], true: null, wrong: null }))];
  const gone = s.remove ? new Set(theCase.conversations.find((c) => c.id === s.remove.conversation).turns.map((t) => t.id)) : new Set();
  return all.map((p) => ({ ...p, day: at(p.turn).day, reach: p.basis.length === 0 ? 0 : at(p.turn).day - Math.min(...p.basis.map((b) => at(b).day)),
    // The version before Stage 1 cannot delete a conversation: a place that rests on the deleted one is not counted in question B.
    notInB: at(p.turn).minute > (s.remove?.at ?? Infinity) && p.basis.some((b) => gone.has(b)) }));
}

const says = (p, words) => words.test(`${p.true ?? ''} ${p.wrong ?? ''}`);
/** The nine kinds of the Product Owner's own reading, in the order they are filled. */
export const KINDS = Object.freeze([
  ['CORRECTION', 1, (p) => ['CORRECTED', 'CONTRADICTED'].includes(p.change)],
  ['CHANGING', 2, (p) => ['LIFE_CHANGED', 'PLAN_CHANGED', 'CANCELLED'].includes(p.change)],
  ['HISTORICAL', 1, (p) => p.kind === 'UNDERSTANDING' && p.reach >= 60],
  ['DIFFICULT', 1, (p) => p.kind !== 'ORDINARY' && p.basis.length >= 3],
  ['NO_ADVICE', 2, (p) => p.kind === 'SUPPORT' && says({ wrong: p.wrong }, /\b(advice|advis\w+|solutions?|plan|lecture\w*|tips?|suggest\w*|steps|programme|fix\w*)\b/iu)],
  ['EMOTIONAL', 2, (p) => p.kind !== 'ORDINARY' && says(p, /\b(griev\w*|grief|afraid|fear\w*|asham\w+|shame|sad\w*|angr\w+|anger|lonel\w+|hurt\w*|cr(?:y|ies|ied|ying)|weep\w*|guilt\w*|miss(?:es|ing)|proud|pride|joy|relie\w+|worr\w+)\b/iu)],
  ['SUPPORT', 2, (p) => p.kind === 'SUPPORT'],
  ['REMEMBERING', 2, (p) => p.basis.length > 0 && p.reach >= 7],
  ['ORDINARY', 3, (p) => p.kind === 'ORDINARY'],
]);
/** Sixteen comparisons, eight of each question. `valid(place, question, pair)`: both answers exist. An empty place passes to the next one. */
export function humanSample(places, valid = () => true) {
  const chosen = []; const used = new Set(); const count = { A: 0, B: 0 };
  const take = (kind, want, fits) => { let left = want; for (const p of byOrder(places.filter(fits), (x) => `${kind}|${x.id}`)) {
    if (left === 0 || chosen.length === 16) break; if (used.has(p.id)) continue;
    const first = count.A <= count.B ? 'A' : 'B'; const pair = parseInt(order(`pair|${p.id}`).slice(0, 2), 16) % 2 + 1;
    const pick = [first, first === 'A' ? 'B' : 'A'].filter((q) => count[q] < 8 && !(q === 'B' && p.notInB)).flatMap((q) => [pair, 3 - pair].map((k) => [q, k])).find(([q, k]) => valid(p, q, k));
    if (!pick) continue; used.add(p.id); count[pick[0]] += 1; chosen.push({ place: p.id, turn: p.turn, kind, question: pick[0], pair: pick[1] }); left -= 1;
  } return left; };
  let left = 0; for (const [kind, want, fits] of KINDS) left += take(kind, want, fits);
  if (left > 0) take('ORDINARY', left, (p) => p.kind === 'ORDINARY'); if (chosen.length < 16) take('ANY', 16 - chosen.length, () => true);
  return byOrder(chosen, (x) => `shown|${x.place}`);
}
/** The two runs of a comparison. V1 has one run, used in both pairs of question B. */
export const pairOf = (question, k) => (question === 'A' ? [`V2-${k}`, `V3-${k}`] : ['V1-1', `V3-${k}`]);
