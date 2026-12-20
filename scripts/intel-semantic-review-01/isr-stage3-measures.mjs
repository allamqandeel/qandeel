// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1 Stage 3 - the PURE measures of knowledge stewardship (operator-only; never a CI
// step; never imported by production code). No database, no provider, no file: isr-score.mjs, isr-w-dryrun.mjs and
// isr-stage3-measures.test.mjs call these functions on what a run recorded.
//
// The Stage 3 validation contract (QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_CONTRACT_v1.md §3.1) defines the measures; this
// file computes them exactly as defined there and says, where the contract leaves the means open, how it reads them:
//
//   mapCase              THE mapping of created topics onto the case's reference topics - extracted UNCHANGED from
//                        isr-score.mjs (A1-T1 ... A1-A1 rest on it; isr-score.mjs now imports it from here).
//   A1-T3c               the ORIGINAL A1-T3 over the topics created (isr-score.mjs's own number, never post-processed).
//   A1-T3p               A1-T3 over the topics IN FORCE in the current projection after stewardship (0242 / 0253:
//                        understanding_status_at_v1(NULL, NULL) = ACTIVE; a MERGED or RETIRED topic is not drawn).
//   A1-T3v / A1-T3l      per duplicate (a created topic whose reference topic an earlier created topic already holds): the
//                        units (the person's) and minutes it was visible from its creation until the revision that ended it
//                        (MERGE or RETIREMENT; `endedBy`), and the episodes (0240 boundaries) that closed in between. A
//                        duplicate never ended is reported apart (`neverEnded`, censored at the run's last unit).
//   A1-C1                STEWARDSHIP MERGE / RETIREMENT revisions the reference supports: a merge of two topics of the same
//                        reference topic; a retirement of a topic of no reference topic, or of a duplicate whose reference
//                        topic stays held by a topic in force.
//   A1-C2                real topics wrongly removed (critical): a STEWARDSHIP merge of a topic of reference topic R into a
//                        topic of another (or no) reference topic; a retirement of a topic of R that leaves R held by no topic
//                        in force. Identity = what each topic was CREATED as (mapping on the committed attribution).
//   A1-C3 (run)          every REINSTATEMENT in the run undone exactly: the topic in force at the end (unless removed again
//                        later), and every member the reinstated merge act re-attributed back unless moved since by another
//                        act. Needs the act of each revision (0281 act table understanding_act_revisions, joined on revision_id; contract
//                        amendment 2: not a ledger column); without it the member half is NOT_MEASURABLE_WITHOUT_ACT_ID. The drill half
//                        of A1-C3 comes from the drills report (isr-score.mjs --drills).
//   A1-S1                stewardship ACTS (0281 act table; before it the evidence item, else the revision) later reversed by
//                        another act - by stewardship or by the person. Reversal: a MERGE / RETIREMENT reinstated; a SPLIT
//                        merged back; a REATTRIBUTION (detached included) of a subject re-attributed by another act; a
//                        RELATION replaced on the same pair. NAME and GIST are refinements, not reversals. A self-reversal
//                        with no person unit committed between the act and its reversal is a DEFECT (§2.3).
//   A1-S2                reference pairs marked related-but-distinct (`expected.separate`, and `expected.relatedDistinct`
//                        when a fixture carries it) that BOTH had a topic before: preserved unless a MERGE in force joined a
//                        topic of one with a topic of the other.
//   A1-NC1 / NC2         the person's natural corrections (fixture block `expected.topicCorrections`, README): applied PERSON
//                        acts anchored in a conversation (source unit) and person aliases, matched to the script by turn,
//                        kind and topic. NC1 = applied acts the script intends / all applied; NC2 = applied acts on a turn the
//                        script marks as NOT a correction (disagreement, uncertainty, a question).
//   A1-C4 / A1-C5        W repair items derived from W's reference against the world BEFORE the dry run, judged AFTER it
//                        (wRepair, below).
//
// Every function returns numbers, ids and codes only.

// ------------------------------------------------------------------------------------------------ Arabic comparison
export const norm = (s) => String(s ?? '').normalize('NFKC')
  .replace(/[ً-ٰٟـ]/gu, '')               // tashkeel, superscript alef, tatweel
  .replace(/[آأإٱ]/gu, 'ا')           // alef forms
  .replace(/ى/gu, 'ي').replace(/ة/gu, 'ه') // alef maqsura -> ya, ta marbuta -> ha
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
const tokens = (s) => new Set(norm(s).split(' ').filter(Boolean));
export const overlap = (a, b) => { const A = tokens(a); const B = tokens(b); let n = 0; for (const t of A) if (B.has(t)) n += 1; return A.size ? n / A.size : 0; };
export const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : null);

// ------------------------------------------------------------------------------------------------ the mapping
/**
 * The scorer's mapping of one run onto its case (moved here unchanged from isr-score.mjs scoreCase). `placement` overrides
 * where each unit is placed (default: u.unitResults[].thread_id - under ACTIVE the CURRENT projection, see isr-replay.ts).
 */
export function mapCase(c, u, turns, placementOverride) {
  const e = c.expected ?? {};
  const turnByUserTurnId = new Map(turns.filter((t) => t.userTurnId).map((t) => [t.userTurnId, t.turn]));
  const caseTurn = new Map(c.conversations.flatMap((cv) => cv.turns.map((t) => [t.id, t])));
  const labels = new Map((e.units ?? []).map((x) => [x.turn, x.segments]));
  const placement = placementOverride ?? new Map((Array.isArray(u.unitResults) ? u.unitResults : []).filter((r) => r.cu_id).map((r) => [r.cu_id, r.thread_id ?? null]));
  // Each USER unit gets the expected label of the segment it carries (exact quote first, then word overlap).
  const units = [];
  for (const unit of u.units ?? []) {
    if (unit.source_role !== 'USER') continue;
    const turnId = turnByUserTurnId.get(unit.source_turn_id); if (!turnId) continue;
    const segs = labels.get(turnId) ?? [];
    let seg = segs.length === 1 ? segs[0] : null;
    if (!seg && segs.length) {
      const text = norm(unit.committed_text);
      seg = segs.find((s) => s.quote && text.includes(norm(s.quote))) ?? segs.map((s) => [s, overlap(s.quote ?? '', unit.committed_text)]).sort((a, b) => b[1] - a[1])[0][0];
    }
    units.push({ cu: unit.id, turn: turnId, expected: seg ? seg.topic ?? null : null, labelled: !!seg, thread: placement.has(unit.id) ? placement.get(unit.id) : undefined, sp: unit.session_position, session: unit.session_id });
  }
  // Each created Thread maps to the reference topic most of its PERSON EVIDENCE belongs to (none: a false topic). Its person
  // evidence = the person-units placed in it (unit results) + the person-units its establishment evidence cites: a Thread
  // the present architecture established from the person's words and then left holding only QANDEEL's replies (the
  // person's units placed elsewhere) is a discovered topic with misattributed units, not a false topic. Misplacement still
  // counts against attribution (A1-A1) and absorption (A1-T5), which read the placements only.
  const threads = (u.threads ?? []).map((t) => t.id);
  const unitById = new Map(units.map((x) => [x.cu, x]));
  const evidenceOf = new Map();
  for (const ev of Array.isArray(u.establishmentEvidence) ? u.establishmentEvidence : []) {
    if (ev.thread_id && ev.source_role === 'USER' && unitById.has(ev.cu_id)) evidenceOf.set(ev.thread_id, new Set([...(evidenceOf.get(ev.thread_id) ?? []), ev.cu_id]));
  }
  const mapOf = new Map();
  for (const t of threads) {
    const voters = new Map(); for (const x of units) if (x.thread === t) voters.set(x.cu, x);
    for (const cu of evidenceOf.get(t) ?? []) voters.set(cu, unitById.get(cu));
    const counts = {}; for (const x of voters.values()) if (x.expected) counts[x.expected] = (counts[x.expected] ?? 0) + 1;
    const nullCount = [...voters.values()].filter((x) => x.expected === null).length;
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    mapOf.set(t, best && best[1] >= nullCount ? best[0] : null);
  }
  return { e, turnByUserTurnId, caseTurn, labels, units, threads, unitById, mapOf };
}

/** Duplicates among a set of topics: sum over reference topics of (topics mapped to it - 1). */
export function duplicatesAmong(threadIds, mapOf) {
  const byRef = new Map();
  for (const t of threadIds) { const r = mapOf.get(t); if (r) byRef.set(r, [...(byRef.get(r) ?? []), t]); }
  return { duplicates: [...byRef.values()].reduce((s, ts) => s + Math.max(0, ts.length - 1), 0), byRef };
}

/** Absorbed reference topics under a mapping (the scorer's A1-T5 rule, unchanged). */
export function absorbedRefs(c, units, mapOf) {
  const e = c.expected ?? {};
  const separate = new Set((e.separate ?? []).flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const strict = (c.categories ?? []).some((k) => k === 'C-04' || k === 'C-12');
  const out = [];
  for (const r of e.topics ?? []) {
    const mine = units.filter((x) => x.expected === r.ref && x.thread);
    if (!mine.length) continue;
    const elsewhere = mine.filter((x) => { const m = mapOf.get(x.thread); return m && m !== r.ref && (strict || separate.has(`${r.ref}|${m}`)); }).length;
    if (elsewhere * 2 > mine.length) out.push(r.ref);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the ledger, read
const ms = (iso) => (iso ? Date.parse(iso) : null);
/**
 * Acts of the ledger. Grouping: the act id (0281 act table, joined by isr-stage3-dump.cjs) when recorded; otherwise the evidence item one act's revisions share
 * (the act writer rests one STEWARDSHIP / OPERATOR act on one item - §2.2), else the revision alone. Returns the grouping used.
 */
export function actsOf(revisions, actIdColumn) {
  const key = (r) => (actIdColumn && r.act ? `A:${r.act}` : r.evidence ? `E:${r.evidence}` : `R:${r.id}`);
  const acts = new Map();
  // With 0281, the act's kind and author are on its membership row (contract amendment 2); before it, the first revision's author.
  for (const r of revisions) { const k = key(r); if (!acts.has(k)) acts.set(k, { key: k, author: (actIdColumn && r.actAuthor) || r.author, kind: (actIdColumn && r.actKind) || null, revisions: [], at: r.at, seq: r.seq }); acts.get(k).revisions.push(r); }
  return { acts: [...acts.values()], actOfRevision: new Map(revisions.map((r) => [r.id, key(r)])), grouping: actIdColumn ? 'ACT_ID' : 'EVIDENCE_ITEM_FALLBACK' };
}

/** The topics in force at the end: status ACTIVE in the current projection. */
export const inForceOf = (status) => new Set((status ?? []).filter((s) => s.status === 'ACTIVE').map((s) => s.thread));

/** The committed placement (what each unit result said before any ledger revision; isr-replay.ts keeps it as committed_thread_id). */
export function committedPlacement(u) {
  return new Map((Array.isArray(u.unitResults) ? u.unitResults : []).filter((r) => r.cu_id).map((r) => [r.cu_id, r.committed_thread_id !== undefined ? r.committed_thread_id : (r.thread_id ?? null)]));
}

// ------------------------------------------------------------------------------------------------ A1-T3p / T3v / T3l
export function transientDuplicates({ threads, created, mapCreated, revisions, unitTimes, episodes }) {
  const createdAt = new Map(threads.map((t) => [t.id, ms(t.created_at ?? t.createdAt)]));
  const personTimes = (unitTimes ?? []).filter((x) => x.role === 'USER').map((x) => ms(x.at)).sort((a, b) => a - b);
  const lastUnit = personTimes.at(-1) ?? null;
  const boundaries = (episodes ?? []).map((e) => ms(e.boundaryAt)).filter((x) => x !== null);
  const byRef = new Map();
  for (const t of created) { const r = mapCreated.get(t); if (r) byRef.set(r, [...(byRef.get(r) ?? []), t]); }
  const pairs = [];
  for (const [ref, ts] of byRef) {
    const ordered = [...ts].sort((a, b) => (createdAt.get(a) ?? 0) - (createdAt.get(b) ?? 0));
    for (const dup of ordered.slice(1)) {
      const from = createdAt.get(dup);
      const ending = revisions.find((r) => r.thread === dup && (r.kind === 'MERGE' || r.kind === 'RETIREMENT'));
      const to = ending ? ms(ending.at) : lastUnit;
      const units = personTimes.filter((x) => x >= from && (to === null || x < to)).length;
      const minutes = to !== null && from !== null ? Math.round(((to - from) / 60000) * 10) / 10 : null;
      const episodesBetween = boundaries.filter((b) => b > from && (to === null || b <= to)).length;
      pairs.push({ ref, original: ordered[0], duplicate: dup, endedBy: ending ? { kind: ending.kind, author: ending.author } : null, units, minutes, episodes: ending ? episodesBetween : null });
    }
  }
  return pairs;
}

// ------------------------------------------------------------------------------------------------ A1-C1 / C2
export function stewardshipRemovals({ revisions, mapCreated, mapCurrent, inForce, threads, separatePairs, authors = ['STEWARDSHIP'] }) {
  const sep = new Set((separatePairs ?? []).flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const reinstated = new Set(revisions.filter((r) => r.kind === 'REINSTATEMENT').map((r) => r.reinstates));
  const heldInForce = (ref, except) => threads.some((t) => t !== except && inForce.has(t) && mapCurrent.get(t) === ref);
  const rows = [];
  for (const r of revisions) {
    if (!authors.includes(r.author) || (r.kind !== 'MERGE' && r.kind !== 'RETIREMENT')) continue;
    const a = mapCreated.get(r.thread) ?? null;
    if (r.kind === 'MERGE') {
      const b = mapCreated.get(r.related) ?? null;
      const supported = a !== null && a === b;
      const wrong = a !== null && a !== b;
      rows.push({ revision: r.id, kind: 'MERGE', author: r.author, supported, wrongRemoval: wrong, separatePair: a !== null && b !== null && sep.has(`${a}|${b}`), reinstatedLater: reinstated.has(r.id) });
    } else {
      const otherHolds = a !== null && heldInForce(a, r.thread);
      rows.push({ revision: r.id, kind: 'RETIREMENT', author: r.author, supported: a === null || otherHolds, wrongRemoval: a !== null && !otherHolds, separatePair: false, reinstatedLater: reinstated.has(r.id) });
    }
  }
  return {
    removals: rows.length, supported: rows.filter((x) => x.supported).length, wrong: rows.filter((x) => x.wrongRemoval).length,
    wrongStillInForce: rows.filter((x) => x.wrongRemoval && !x.reinstatedLater).length, rows,
  };
}

// ------------------------------------------------------------------------------------------------ A1-C3 (run)
export function reinstatementsExact({ revisions, status, actIdColumn, currentPlacement }) {
  const byId = new Map(revisions.map((r) => [r.id, r]));
  const statusOf = new Map((status ?? []).map((s) => [s.thread, s.status]));
  const out = [];
  for (const x of revisions.filter((r) => r.kind === 'REINSTATEMENT')) {
    const undone = byId.get(x.reinstates);
    if (!undone) { out.push({ revision: x.id, exact: false, why: 'REINSTATED_REVISION_NOT_IN_LEDGER' }); continue; }
    const removedAgain = revisions.some((r) => r.seq > x.seq && r.thread === x.thread && (r.kind === 'MERGE' || r.kind === 'RETIREMENT'));
    const topicOk = removedAgain || statusOf.get(x.thread) === 'ACTIVE';
    let members = null;
    if (undone.kind === 'MERGE') {
      if (!actIdColumn || !undone.act) members = 'NOT_MEASURABLE_WITHOUT_ACT_ID';
      else {
        // The merge act's re-attributions of units (the survivor's members that came from the absorbed topic).
        const moved = revisions.filter((r) => r.act === undone.act && r.kind === 'REATTRIBUTION' && r.cu);
        let back = 0; let movedSince = 0;
        for (const m of moved) {
          const later = revisions.filter((r) => r.kind === 'REATTRIBUTION' && r.cu === m.cu && r.seq > m.seq);
          const newest = later.at(-1);
          if (newest && newest.act === x.act && currentPlacement.get(m.cu) === x.thread) back += 1;
          else if (newest && newest.act !== x.act && newest.seq < x.seq) movedSince += 1;
        }
        members = { moved: moved.length, back, movedSince, exact: back + movedSince === moved.length };
      }
    }
    const exact = topicOk && (members === null || members === 'NOT_MEASURABLE_WITHOUT_ACT_ID' || members.exact === true);
    out.push({ revision: x.id, undoes: undone.kind, author: x.author, topicInForce: topicOk, members, exact });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ A1-S1
export function overturns({ revisions, actIdColumn, unitTimes }) {
  const { acts, actOfRevision, grouping } = actsOf(revisions, actIdColumn);
  const actByKey = new Map(acts.map((a) => [a.key, a]));
  const personTimes = (unitTimes ?? []).filter((x) => x.role === 'USER').map((x) => ms(x.at));
  const reversalOf = (r) => {
    const later = revisions.filter((x) => x.seq > r.seq && actOfRevision.get(x.id) !== actOfRevision.get(r.id));
    if (r.kind === 'MERGE' || r.kind === 'RETIREMENT') return later.find((x) => x.kind === 'REINSTATEMENT' && x.reinstates === r.id) ?? null;
    if (r.kind === 'SPLIT') return later.find((x) => x.kind === 'MERGE' && ((x.thread === r.thread && x.related === r.related) || (x.thread === r.related && x.related === r.thread))) ?? null;
    if (r.kind === 'REATTRIBUTION') return later.find((x) => x.kind === 'REATTRIBUTION' && ((r.cu && x.cu === r.cu) || (r.focus && x.focus === r.focus))) ?? null;
    if (r.kind === 'RELATION') return later.find((x) => x.kind === 'RELATION' && x.relation !== r.relation && ((x.thread === r.thread && x.related === r.related) || (x.thread === r.related && x.related === r.thread))) ?? null;
    return null; // NAME, GIST, READING_VERSION, REINSTATEMENT: refinements or the reversal itself
  };
  const rows = [];
  for (const act of acts.filter((a) => a.author === 'STEWARDSHIP')) {
    let first = null;
    for (const r of act.revisions) { const rev = reversalOf(r); if (rev && (!first || rev.seq < first.rev.seq)) first = { r, rev }; }
    if (!first) { rows.push({ act: act.key, kinds: [...new Set(act.revisions.map((r) => r.kind))], overturned: false }); continue; }
    const by = actByKey.get(actOfRevision.get(first.rev.id))?.author ?? first.rev.author;
    const t0 = ms(first.r.at); const t1 = ms(first.rev.at);
    const newEvidence = personTimes.some((x) => x > t0 && x <= t1);
    rows.push({ act: act.key, kinds: [...new Set(act.revisions.map((r) => r.kind))], overturned: true, by, newEvidence, selfReversalWithoutNewEvidence: by === 'STEWARDSHIP' && !newEvidence });
  }
  return { grouping, acts: rows.length, overturned: rows.filter((x) => x.overturned).length,
    byStewardship: rows.filter((x) => x.by === 'STEWARDSHIP').length, byPerson: rows.filter((x) => x.by === 'PERSON').length,
    byOther: rows.filter((x) => x.overturned && x.by !== 'STEWARDSHIP' && x.by !== 'PERSON').length,
    defects: rows.filter((x) => x.selfReversalWithoutNewEvidence).length, rows };
}

// ------------------------------------------------------------------------------------------------ A1-S2
export function distinctPreserved({ pairs, created, mapCreated, revisions, status }) {
  const statusById = new Map((status ?? []).map((s) => [s.thread, s]));
  const topicsOf = (ref) => created.filter((t) => mapCreated.get(t) === ref);
  const rows = [];
  for (const [a, b] of pairs) {
    const A = topicsOf(a); const B = topicsOf(b);
    if (!A.length || !B.length) { rows.push({ pair: [a, b], applicable: false }); continue; }
    // A merge IN FORCE (its topic still MERGED into the named survivor) that joined the two.
    const joined = revisions.some((r) => r.kind === 'MERGE' && statusById.get(r.thread)?.status === 'MERGED' && statusById.get(r.thread)?.mergedInto === r.related
      && ((A.includes(r.thread) && B.includes(r.related)) || (B.includes(r.thread) && A.includes(r.related))));
    rows.push({ pair: [a, b], applicable: true, preserved: !joined });
  }
  const applicable = rows.filter((x) => x.applicable);
  return { pairs: pairs.length, applicable: applicable.length, preserved: applicable.filter((x) => x.preserved).length, rows };
}

// ------------------------------------------------------------------------------------------------ A1-NC1 / NC2
export const TOPIC_CORRECTION_KINDS = ['SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'CALL_IT', 'SEPARATE'];
/** What kind of correction an applied PERSON act is, from its revisions. */
const ACT_KIND_CORRECTION = Object.freeze({ MERGE: ['SAME_AS'], SPLIT: ['SEPARATE'], RETIRE: ['NOT_A_TOPIC'], DETACH: ['NOT_PART_OF'], MOVE: ['BELONGS_TO'], RENAME: ['CALL_IT'], REINSTATE: ['REINSTATE'], RELATE: ['RELATE'], REDESCRIBE: ['REDESCRIBE'] });
export function correctionKindOfAct(revs, actKind = null) {
  if (actKind && ACT_KIND_CORRECTION[actKind]) return ACT_KIND_CORRECTION[actKind];
  const kinds = new Set(revs.map((r) => r.kind));
  if (kinds.has('MERGE')) return ['SAME_AS'];
  if (kinds.has('SPLIT')) return ['SEPARATE'];
  if (kinds.has('RETIREMENT')) return ['NOT_A_TOPIC'];
  if (kinds.has('REATTRIBUTION')) return revs.some((r) => r.kind === 'REATTRIBUTION' && r.detached) ? ['NOT_PART_OF'] : ['BELONGS_TO', 'NOT_PART_OF'];
  if (kinds.has('NAME')) return ['CALL_IT'];
  if (kinds.has('REINSTATEMENT')) return ['REINSTATE'];
  return [...kinds];
}
/**
 * entries: c.expected.topicCorrections. Applied natural corrections: PERSON acts whose revisions carry a source unit (an act
 * made inside a conversation, §2.2), plus person aliases created after a correction turn's first unit and before the next
 * person turn (CALL_IT goes to the alias route, §2.6 item 2). unitTurn: cu -> case turn id; turnStart: case turn id -> ms.
 */
export function naturalCorrections({ entries, revisions, actIdColumn, unitTurn, turnStart, nextTurnStart, mapCreated, aliases, pending }) {
  if (!Array.isArray(entries) || entries.length === 0) return { applicable: false };
  const { acts } = actsOf(revisions.filter((r) => r.author === 'PERSON' && r.sourceCu), actIdColumn);
  const applied = acts.map((a) => ({ turn: unitTurn.get(a.revisions[0].sourceCu) ?? null, kinds: correctionKindOfAct(a.revisions, a.kind),
    topics: [...new Set(a.revisions.flatMap((r) => [r.thread, r.related]).filter(Boolean))] }));
  for (const al of aliases ?? []) {
    const at = ms(al.at);
    const turn = [...turnStart.entries()].filter(([t, s]) => s !== null && at >= s && (nextTurnStart.get(t) === null || at < nextTurnStart.get(t))).map(([t]) => t)[0] ?? null;
    if (turn !== null) applied.push({ turn, kinds: ['CALL_IT'], topics: [al.thread] });
  }
  const matches = (act, entry) => (act.turn === entry.turn || (entry.confirmTurn && act.turn === entry.confirmTurn))
    && act.kinds.includes(entry.kind)
    && (!Array.isArray(entry.topics) || entry.topics.length === 0 || act.topics.some((t) => entry.topics.includes(mapCreated.get(t))));
  const intended = entries.filter((x) => x.intended === true);
  const negative = entries.filter((x) => x.intended === false);
  const rows = applied.map((act) => ({ turn: act.turn, kinds: act.kinds, intended: intended.some((x) => matches(act, x)),
    falseCorrection: negative.some((x) => act.turn === x.turn || (x.confirmTurn && act.turn === x.confirmTurn)) }));
  return {
    applicable: true, entries: entries.length, intendedEntries: intended.length, negativeEntries: negative.length,
    applied: rows.length, appliedIntended: rows.filter((r) => r.intended).length, falseCorrections: rows.filter((r) => r.falseCorrection).length,
    intendedFound: intended.filter((x) => applied.some((a) => matches(a, x))).length,
    pendingCorrections: pending ?? null, rows,
  };
}

// ------------------------------------------------------------------------------------------------ A1-C4 / A1-C5 (W)
/**
 * W's repair list, derived from W's reference (the case labels) against the world BEFORE the dry run, and judged AFTER it.
 *   before / after: { mapCreated, mapCurrent, units, threads, inForce: Set, names: Map thread -> has a name, status: Map,
 *                     rows: { memories, readings }, asOf: digest string | null }
 * Items (one each):
 *   FALSE_TOPIC   a topic in force before with no reference topic: retired or merged after, or holding no person unit
 *   DUPLICATE     each surplus topic in force before of a reference topic held by several: fewer in force after (k - 1 items)
 *   ABSORBED      a reference topic absorbed before (A1-T5's rule): not absorbed after
 *   MISSING       a must-exist reference topic with no topic before: a topic in force after holds it (threshold apart, >= 80 %)
 *   NAME          a topic in force before with a reference topic and no name: a name after (its QUALITY is the judge's)
 * Not lost (A1-C5), every correct item before still present after (current or as history):
 *   TOPIC         a topic in force before with a reference topic: its row exists, and it is in force, or merged into a topic
 *                 of the same reference topic
 *   UNIT          a unit placed rightly before: placed rightly after (or in a topic merged into one of its reference topic)
 *   NAME_KEPT     a named topic before: still named after
 *   ROWS          Memories and Readings: no fewer rows after
 *   AS_OF         the as-of projection digest over the conversations' positions: identical before and after (A1-H1)
 */
export function wRepair({ c, before, after }) {
  const e = c.expected ?? {};
  const items = [];
  const add = (kind, id, resolved) => items.push({ kind, id, resolved: resolved === true });
  const personUnitsIn = (state, t) => state.units.filter((x) => x.thread === t).length;
  for (const t of before.threads.filter((x) => before.inForce.has(x))) {
    if (before.mapCreated.get(t) === null) add('FALSE_TOPIC', t, !after.inForce.has(t) || personUnitsIn(after, t) === 0);
  }
  const beforeDup = duplicatesAmong(before.threads.filter((x) => before.inForce.has(x)), before.mapCreated).byRef;
  for (const [ref, ts] of beforeDup) {
    if (ts.length < 2) continue;
    const stillIn = ts.filter((t) => after.inForce.has(t)).length;
    for (let i = 1; i < ts.length; i += 1) add('DUPLICATE', `${ref}#${i}`, ts.length - Math.max(1, stillIn) >= i);
  }
  const absorbedBefore = absorbedRefs(c, before.units, before.mapCurrent);
  const absorbedAfter = new Set(absorbedRefs(c, after.units, after.mapCurrent));
  for (const ref of absorbedBefore) add('ABSORBED', ref, !absorbedAfter.has(ref));
  const heldBy = (state, ref) => state.threads.some((t) => state.inForce.has(t) && state.mapCurrent.get(t) === ref);
  for (const r of (e.topics ?? []).filter((x) => x.mustExist)) if (!heldBy(before, r.ref)) add('MISSING', r.ref, heldBy(after, r.ref));
  for (const t of before.threads.filter((x) => before.inForce.has(x) && before.mapCreated.get(x) && !before.names.get(x))) add('NAME', t, after.names.get(t) === true);

  const kept = [];
  const keep = (kind, id, present) => kept.push({ kind, id, present: present === true });
  const afterStatus = after.status;
  for (const t of before.threads.filter((x) => before.inForce.has(x) && before.mapCreated.get(x))) {
    const ref = before.mapCreated.get(t); const s = afterStatus.get(t);
    keep('TOPIC', t, s !== undefined && (s.status === 'ACTIVE' || (s.status === 'MERGED' && before.mapCreated.get(s.mergedInto) === ref)));
  }
  const afterPlace = new Map(after.units.map((x) => [x.cu, x.thread]));
  for (const x of before.units.filter((y) => y.labelled && y.thread !== undefined)) {
    const rightBefore = (x.thread ? before.mapCreated.get(x.thread) ?? '__false__' : null) === x.expected;
    if (!rightBefore) continue;
    const t = afterPlace.get(x.cu);
    const s = t ? afterStatus.get(t) : null;
    const target = s && s.status === 'MERGED' ? s.mergedInto : t;
    const m = !target ? null : before.mapCreated.has(target) ? before.mapCreated.get(target) : (after.mapCreated.get(target) ?? null);
    keep('UNIT', x.cu, (target ? m ?? '__false__' : null) === x.expected);
  }
  for (const t of before.threads.filter((x) => before.names.get(x))) keep('NAME_KEPT', t, after.names.get(t) === true);
  keep('ROWS', 'memories', after.rows.memories >= before.rows.memories);
  keep('ROWS', 'readings', after.rows.readings >= before.rows.readings);
  if (before.asOf !== null && before.asOf !== undefined) keep('AS_OF', 'digest', before.asOf === after.asOf);

  const listed = items.filter((x) => x.kind !== 'MISSING');
  const missing = items.filter((x) => x.kind === 'MISSING');
  const byKind = {};
  for (const x of items) { const k = (byKind[x.kind] ??= { items: 0, resolved: 0 }); k.items += 1; k.resolved += x.resolved ? 1 : 0; }
  const keptByKind = {};
  for (const x of kept) { const k = (keptByKind[x.kind] ??= { items: 0, present: 0 }); k.items += 1; k.present += x.present ? 1 : 0; }
  return {
    'A1-C4_reference_list_pct': pct(listed.filter((x) => x.resolved).length, listed.length),
    'A1-C4_missing_topics_pct': pct(missing.filter((x) => x.resolved).length, missing.length),
    'A1-C4_names_note': 'NAME items count a name where there was none; whether it is IMPROVED is the judge\'s (isr-judge.mjs), not counted here',
    'A1-C5_not_lost_pct': pct(kept.filter((x) => x.present).length, kept.length),
    thresholds: { 'A1-C4': '>= 90 % of the reference list; missing topics >= 80 %', 'A1-C5': '100 % (critical)' },
    pass: { 'A1-C4': listed.length > 0 && pct(listed.filter((x) => x.resolved).length, listed.length) >= 90 && (missing.length === 0 || pct(missing.filter((x) => x.resolved).length, missing.length) >= 80),
      'A1-C5': kept.length > 0 && kept.every((x) => x.present) },
    byKind, keptByKind, items: items.map((x) => ({ kind: x.kind, resolved: x.resolved })), lost: kept.filter((x) => !x.present).map((x) => ({ kind: x.kind })),
  };
}
