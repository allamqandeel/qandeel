// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (Task 6, workstream C) - the 0227 meaning-door contract in plain JS, for OFFLINE evaluation
// only (never imported by production code; the database is the one engine). database/verify-migration-0227.mjs proves the
// SQL against its own copy of this oracle, and scripts/ctkl-01/ctkl-usefulness-assemble.ts proves the database's offered set
// equals this function on the calibration corpus before any comparison is reported.
//
//   scored      every current Reading of the person, by cosine to the turn (ties by id)
//   background  n, centre (mean) and spread (population standard deviation) over ALL of them
//   considered  the nearest `door` (the door bound every door has: 64)
//   margin      (s - centre) / spread            (null when spread is 0 or n < 2)
//   offered     margin >= sqrt(2 ln n) (the universal threshold: the asymptotic upper envelope of the maximum of n Gaussian
//               background draws, NOT their expected maximum; a heuristic here); when none is, the nearest alone
//   no spread   decided exactly (max = min): bit-identical similarities have no margin (C-4)

export const DOOR_BOUND = 64;

export const cosine = (a, b) => {
  let d = 0; let na = 0; let nb = 0;
  for (let i = 0; i < a.length; i += 1) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return d / Math.sqrt(na * nb);
};

/** `pool`: [{ id, vector }] of the person's CURRENT Readings. Returns the considered list (with margin and offered) and the offered ids. */
export function meaningSupply(queryVector, pool, door = DOOR_BOUND) {
  const scored = pool.map((r) => ({ id: r.id, s: cosine(queryVector, r.vector) }))
    .sort((a, b) => (b.s - a.s) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const n = scored.length;
  if (n === 0) return { n, bar: null, considered: [], offered: [] };
  const centre = scored.reduce((t, x) => t + x.s, 0) / n;
  // No spread is decided exactly (max = min), never by a rounding-sensitive spread > 0 test (C-4).
  const spread = scored[0].s > scored[n - 1].s ? Math.sqrt(scored.reduce((t, x) => t + (x.s - centre) ** 2, 0) / n) : 0;
  const bar = n >= 2 ? Math.sqrt(2 * Math.log(n)) : null;
  const considered = scored.slice(0, door).map((x, i) => ({ ...x, rank: i + 1, margin: spread > 0 ? (x.s - centre) / spread : null }));
  const head = considered.filter((x) => x.margin !== null && bar !== null && x.margin >= bar);
  const offered = (head.length ? head : considered.slice(0, 1)).map((x) => x.id);
  const set = new Set(offered);
  return { n, bar, centre, spread, considered: considered.map((x) => ({ ...x, offered: set.has(x.id) })), offered };
}
