// SEMANTIC-ZOOM-RICHNESS-01 — Knowledge Bloom (the Product Owner's directive 2026-12-04, §5 - §7, §9): the smallest
// extension of the ONE shared label placement, used by the Personal world and its Replay.
//  - F-SZR-01: at the Analytical Object rung a Reading's statement is said before a topic's name (the selected statement
//    always; an ordinary one wins over an ordinary name at the same weight);
//  - F-SZR-03: no label is laid across the host's chrome (the current depth's title, the rail, the top controls, the
//    register), at normal and large text, in Arabic and English, on a normal and a small phone;
//  - candidates adjacent to the mark, a faint leader where a label stands off its mark, a block for a question beneath
//    the person's words, stability across a small pan, the visual focus deciding ties, a dense world;
//  - without `bloom` the frozen placement is untouched (Shared, Public);
//  - the clarification (2026-12-04): words prefer a quieter place than a bright core, keep a held place, carry a veil.
jest.mock('@shopify/react-native-skia', () => ({ FilterMode: { Nearest: 0, Linear: 1 }, MipmapMode: { None: 0, Nearest: 1, Linear: 2 }, Skia: {} }));
import { compileStage, rungScale, type StageLabel } from '../core/stage';
import { BLOOM_VEIL, bloomUnderlayOf, leaderOf, placeLabels, veilRectOf, type GlassBox, type LabelPlacementOptions, type PlacedLabel } from '../skia/CosmosCanvas';

const H = 740; const FOCUS_Y = H / 2; const RUNG = 3; const S = rungScale(RUNG);
const HOME = { cx: 0, cy: 0, scale: S };
const at = (gx: number, gy: number, width: number) => ({ x: (gx - width / 2) / S, y: (gy - FOCUS_Y) / S });
const name = (id: string, gx: number, gy: number, width: number, over: Partial<StageLabel> = {}): StageLabel => ({ id, text: 'A topic name', ...at(gx, gy, width), emphasis: false, major: false, tint: 2, ...over });
const words = (id: string, gx: number, gy: number, width: number, over: Partial<StageLabel> = {}): StageLabel => {
  const p = at(gx, gy, width);
  return { id, text: 'You worry when work runs late', ...p, emphasis: false, major: false, tint: 2, words: true, lines: 2, ax: p.x, ay: p.y - 14 / S, ...over };
};
const bloom = (reserved: readonly GlassBox[] = [], extra: Partial<LabelPlacementOptions['bloom'] & object> = {}): LabelPlacementOptions => ({ fit: true, floor: H - 120, bloom: { reserved, ...extra } });
const place = (labels: StageLabel[], width: number, options: LabelPlacementOptions, fontScale = 1) => placeLabels(labels, RUNG, S, HOME, width, H, FOCUS_Y, fontScale, false, options);
const hits = (a: GlassBox, b: GlassBox) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const overlapping = (placed: readonly PlacedLabel[]) => placed.flatMap((a, i) => placed.slice(i + 1).filter((b) => hits(a.box, b.box)).map((b) => `${a.id}~${b.id}`));

describe('F-SZR-01 — the statement is said before the name at the Analytical Object rung', () => {
  const W = 360;
  it('an ordinary statement wins over an ordinary topic name at the same place; the name stands aside or is left out, never over it', () => {
    // The name is the nearer to the visual focus, so only the depth rule puts the statement first.
    const labels = [name('THREAD:t1', 180, FOCUS_Y, W, { text: 'Mum and work' }), words('READING:r1@b1#words', 186, FOCUS_Y + 4, W)];
    const placed = place(labels, W, bloom());
    expect(placed.find((l) => l.id === 'READING:r1@b1#words')?.slot).toBe(0);
    expect(overlapping(placed)).toEqual([]);
    // NEGATIVE CONTROL (the frozen placement, what HONOR showed): the name is kept and the statement is lost.
    const frozen = place(labels, W, { fit: true, floor: H - 120 });
    expect(frozen.map((l) => l.id)).toEqual(['THREAD:t1']);
  });
  it('the selected statement is kept whole and the selected topic title is laid clear of it', () => {
    const statement = words('READING:r1@b1#words', 180, 300, W, { emphasis: true, whole: true, lines: 0, text: 'You worry about your mother whenever work runs late, and it matters most on the evenings you could not call' });
    const title = name('THREAD:t1', 180, 310, W, { major: true, emphasis: true, tint: -1, text: 'Mum' });
    const placed = place([title, statement], W, bloom());
    expect(placed.map((l) => l.id).sort()).toEqual(['READING:r1@b1#words', 'THREAD:t1']);
    expect(placed.find((l) => l.id === 'READING:r1@b1#words')!.text).toBe(statement.text);
    expect(overlapping(placed)).toEqual([]);
  });
});

describe('F-SZR-03 — no label is laid across the host chrome', () => {
  // The current depth's title row at the right (the rail stands at the right in both languages) and the dots' column.
  const chrome = (W: number): GlassBox[] => [[W - 160, 330, W, 374], [W - 46, 200, W, 420], [0, 0, W, 60]];
  const cases: [string, number, number][] = [['EN', 412, 1], ['EN', 360, 1.3], ['AR', 412, 1], ['AR', 360, 1.3]];
  it.each(cases)('%s, %s pt wide, text scale %s: names, words and the selected title stay off the title, the rail and the controls', (lang, W, fontScale) => {
    const text = lang === 'AR' ? 'العمل والعائلة' : 'Work and family';
    const labels = [
      name('THREAD:a', W - 120, 345, W, { text }),
      name('THREAD:b', W - 90, 300, W, { text, major: true, emphasis: true, tint: -1 }),
      words('READING:r@b#words', W - 130, 352, W, { text: lang === 'AR' ? 'تقلق حين يتأخّر العمل' : 'You worry when work runs late' }),
    ];
    const placed = place(labels, W, bloom(chrome(W)), fontScale);
    for (const l of placed) for (const q of chrome(W)) expect(hits(l.box, q)).toBe(false);
    expect(placed.map((l) => l.id)).toContain('THREAD:b'); // the selected title is never left out
    expect(overlapping(placed)).toEqual([]);
    // NEGATIVE CONTROL: the frozen placement knows nothing of the chrome and lays a label across it.
    const frozen = place(labels, W, { fit: true, floor: H - 120 }, fontScale);
    expect(frozen.some((l) => chrome(W).some((q) => hits(l.box, q)))).toBe(true);
  });
});

describe('candidates, leaders and the block', () => {
  const W = 360;
  it('a label that cannot stand at its own place stands across or beside its mark, with a faint leader; at its own place it has none', () => {
    const blocker: GlassBox = [100, 290, 260, 340];
    const placed = place([words('READING:r@b#words', 180, 300, W)], W, bloom([blocker]));
    expect(placed).toHaveLength(1);
    expect(placed[0].slot).toBeGreaterThan(0);
    expect(hits(placed[0].box, blocker)).toBe(false);
    expect(leaderOf(placed[0])).not.toBeNull();
    const free = place([words('READING:r@b#words', 180, 300, W)], W, bloom());
    expect(free[0].slot).toBe(0);
    expect(leaderOf(free[0])).toBeNull();
  });
  it('a question is laid directly beneath the person\'s words, in the same block; never without them', () => {
    const said = words('READING:r@b#said', 180, 300, W, { quote: true, text: 'From your words: “I keep checking on mum”', rank: 0 });
    const asked = words('READING:r@b#asked', 180, 300, W, { lines: 3, after: 'READING:r@b#said', text: 'ANDEEL asked: How often does this happen?', rank: 0 });
    const placed = place([asked, said], W, bloom());
    const [a, b] = [placed.find((l) => l.id === said.id)!, placed.find((l) => l.id === asked.id)!];
    expect(b.left).toBe(a.left);
    expect(b.box[1]).toBeGreaterThanOrEqual(a.box[3]);
    expect(b.box[1] - a.box[3]).toBeLessThanOrEqual(2);
    // The words do not fit whole in their two lines: neither is said.
    const long = { ...said, text: `From your words: “${'I keep checking on mum every single evening '.repeat(4)}”` };
    expect(place([asked, long], W, bloom()).map((l) => l.id)).toEqual([]);
  });
});

describe('stability, focus and order', () => {
  const W = 360;
  const field = (): StageLabel[] => Array.from({ length: 24 }, (_, i) => (i % 3 === 0
    ? words(`READING:r${String(i).padStart(2, '0')}@b#words`, 70 + (i % 4) * 70, 160 + Math.floor(i / 4) * 70, W, { text: `Statement ${i} about the topic` })
    : name(`THREAD:t${String(i).padStart(2, '0')}`, 70 + (i % 4) * 70, 160 + Math.floor(i / 4) * 70, W, { text: `Topic ${i} name` })));
  it('a small pan keeps every label that is still valid in the slot it held', () => {
    const first = place(field(), W, bloom());
    const previous = new Map(first.map((l) => [l.id, l.slot ?? 0]));
    const panned = placeLabels(field(), RUNG, S, { ...HOME, cx: 3 / S }, W, H, FOCUS_Y, 1, false, bloom([], { previous }));
    const slotOf = new Map(panned.map((l) => [l.id, l.slot]));
    const kept = first.filter((l) => slotOf.has(l.id));
    expect(kept.length).toBeGreaterThanOrEqual(first.length - 1);
    for (const l of kept) expect(slotOf.get(l.id)).toBe(l.slot);
  });
  it('who is said does not depend on the order the labels arrive in', () => {
    const forward = place(field(), W, bloom()).map((l) => `${l.id}:${l.slot}`).sort();
    const backward = place([...field()].reverse(), W, bloom()).map((l) => `${l.id}:${l.slot}`).sort();
    expect(backward).toEqual(forward);
  });
  it('of two colliding ordinary names the one nearer the visual focus keeps its own place', () => {
    const pair = [name('THREAD:a', 170, 300, W, { text: 'Left topic name' }), name('THREAD:b', 190, 300, W, { text: 'Right topic name' })];
    const towardA = place(pair, W, bloom([], { focus: { x: 150, y: 300 } }));
    const towardB = place(pair, W, bloom([], { focus: { x: 210, y: 300 } }));
    expect(towardA.find((l) => l.slot === 0)?.id).toBe('THREAD:a');
    expect(towardB.find((l) => l.slot === 0)?.id).toBe('THREAD:b');
  });
});

describe('a dense world', () => {
  it('thousands of labels: no overlap, nothing over the chrome, at most the frozen name cap, deterministic and bounded in time', () => {
    const W = 412;
    const chrome: GlassBox[] = [[W - 160, 330, W, 374], [W - 46, 200, W, 420], [0, 0, W, 60], [10, 520, 250, 564]];
    const labels: StageLabel[] = [];
    for (let i = 0; i < 3000; i += 1) {
      const gx = 20 + ((i * 37) % (W - 40)); const gy = 60 + ((i * 53) % (H - 200));
      labels.push(i % 2 === 0 ? words(`READING:r${i}@b#words`, gx, gy, W, { text: `Statement ${i}` }) : name(`THREAD:t${i}`, gx, gy, W, { text: `Topic ${i}` }));
    }
    const started = Date.now();
    const placed = place(labels, W, bloom(chrome));
    const elapsed = Date.now() - started;
    expect(placed.length).toBeGreaterThan(10);
    expect(overlapping(placed)).toEqual([]);
    for (const l of placed) for (const q of chrome) expect(hits(l.box, q)).toBe(false);
    expect(placed.filter((l) => l.words !== true).length).toBeLessThanOrEqual(60);
    expect(place([...labels].reverse(), W, bloom(chrome)).map((l) => l.id).sort()).toEqual(placed.map((l) => l.id).sort());
    expect(elapsed).toBeLessThan(2000);
  });
});

describe('the frozen placement is unchanged without Knowledge Bloom (Shared, Public)', () => {
  it('no slot, no anchor, no leader', () => {
    const W = 360;
    const placed = place([name('THREAD:a', 180, 300, W), words('READING:r@b#words', 100, 420, W)], W, { fit: true, floor: H - 120 });
    for (const l of placed) { expect(l.slot).toBeUndefined(); expect(l.anchor).toBeUndefined(); expect(leaderOf(l)).toBeNull(); }
  });
});

describe('continuation round §2 / §3 — a label near the rail or wider than its room is slid inward over its own mark, not lost', () => {
  // HONOR geometry (2026-12-04): a ~400 pt glass, the rail's column reserved at the right.
  const W = 400;
  const rail: GlassBox = [W - 46, 200, W, 560];
  // A name knows its mark: it stands 20 world-points under it, as stage.ts lays a topic's name.
  const named = (id: string, text: string, gx: number, gy: number, over: Partial<StageLabel> = {}) => {
    const mark = at(gx, gy, W);
    return name(id, gx, gy + 20 * (S / S), W, { text, ax: mark.x, ay: mark.y, y: mark.y + 20 / S, ...over });
  };
  // Adjacent: the words stand within 24 pt of their own mark (at it, across it, or beside it).
  const near = (box: GlassBox, x: number, y: number) => Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3])) <= 24;

  it('a topic name whose mark stands near the rail is said whole, beside its own mark, with a faint leader (f04: «الرياضة الصباحية»)', () => {
    // f04 on HONOR (a 427 pt glass, the WORLD rung), through the stage and the placement together: the sport topic's mark
    // 76 pt from the right edge with the rail's column beside it, «السفر 2026» below-left. Its own place needed a slide
    // past 16 pt; shortened there it crossed the rail; beside it, at its label's row (a name knew no mark), it met
    // «السفر 2026». Nothing was said.
    const G = 427; const column: GlassBox = [G - 46, 264, G, 467];
    const world = (gx: number, gy: number) => ({ x: gx - G / 2, y: gy - FOCUS_Y });
    const stage = compileStage({ world: 'PERSONAL', rungs: 5, rtl: true, focusId: null, entities: [
      { id: 'THREAD:travel', kind: 'THREAD', ...world(204, 430), dye: 2, label: 'السفر 2026', fromRung: 0 },
      { id: 'THREAD:sport', kind: 'THREAD', ...world(351, 421), dye: 4, label: 'الرياضة الصباحية', fromRung: 0 },
    ] });
    const placed = placeLabels(stage.layers[0].labels, 0, 1, { cx: 0, cy: 0, scale: 1 }, G, H, FOCUS_Y, 1, true, bloom([column]));
    const l = placed.find((p) => p.id === 'THREAD:sport');
    expect(l?.text).toBe('الرياضة الصباحية');
    expect(near(l!.box, 351, 421)).toBe(true);
    expect(hits(l!.box, column)).toBe(false);
    expect(leaderOf(l!)).not.toBeNull();
    expect(overlapping(placed)).toEqual([]);
  });

  // f19's geometry, as the FAKE wire gives it (the «عائلتي» Reading, its statement disclosed and ungated): the placement
  // says it - before this round too. A NON-REGRESSION check; why HONOR showed none is checked on the phone (label trace).
  it('a lone statement wider than the room right of centre is said (f19: «عائلتي»), never across the rail', () => {
    const statement = words('READING:fam@b#words', 300, 380, W, { text: 'كلما اشتد ضغط العمل زادت حاجتك إلى قرب العائلة', above: true });
    const placed = place([statement], W, bloom([rail]));
    expect(placed.map((l) => l.id)).toEqual(['READING:fam@b#words']);
    expect(placed[0].text).toBe(statement.text);
    expect(hits(placed[0].box, rail)).toBe(false);
    expect(near(placed[0].box, 300, 366)).toBe(true);
    expect(leaderOf(placed[0])).not.toBeNull();
  });

  it('a selected name is never left out, even beside the edge; an unselected one may stay silent', () => {
    const edge = named('THREAD:edge', 'A rather long topic name', 392, 300);
    expect(place([{ ...edge, emphasis: true }], W, bloom([rail])).map((l) => l.id)).toEqual(['THREAD:edge']);
    expect(place([edge], W, bloom([rail]))).toEqual([]);
  });

  it('an inward place never lays words over another label and keeps its slot across a small pan', () => {
    const neighbour = named('THREAD:left', 'العمل والمدير', 250, 400);
    const sport = named('THREAD:sport', 'الرياضة الصباحية', 330, 400);
    const first = place([neighbour, sport], W, bloom([rail]));
    expect(overlapping(first)).toEqual([]);
    const previous = new Map(first.map((l) => [l.id, l.slot ?? 0]));
    const panned = placeLabels([neighbour, sport], RUNG, S, { ...HOME, cx: 2 / S }, W, H, FOCUS_Y, 1, false, bloom([rail], { previous }));
    for (const l of first) expect(panned.find((p) => p.id === l.id)?.slot).toBe(l.slot);
  });
});

describe('continuation round §3 — «عائلتي» on HONOR: a lone statement beside the rail is said at rest (device input)', () => {
  // The phone's own placement input (the build-only SZR_INPUT trace, 2026-12-04): its glass, focus row, camera, reserved
  // chrome and the topic's title, at the AO and SP rungs. The statement's label is the stage's for the topic's one Reading,
  // whose mark stands 55 pt right of and 29 pt above the topic's. Before this round its inward place stood 0.2 pt across
  // the rail's column and, at AO, the title's own place 1 pt across the depth title, so the title went above its mark and
  // nothing was said: the sparse topic told less than a dense one.
  const G = 369.23077392578125; const TALL = 816; const FY = 452;
  const statement = 'كلما اشتد ضغط العمل زادت حاجتك إلى قرب العائلة';
  const cases: [string, number, number, number, number, GlassBox][] = [
    // rung, scale, camera centre (cx, cy), the title's label y, the depth title's reserved row
    ['AO', 3, 512, -59.704345703125, -59.8077392578125, [233, 425, 368, 469]],
    ['SP', 4, 4096, -59.8289794921875, -59.8419189453125, [277, 469, 368, 513]],
  ];
  it.each(cases)('at %s the statement is said whole beside its mark, clear of the rail, and the title stays at its own place', (_r, rung, s, cy, titleY, depthRow) => {
    const camera = { cx: -111.5284423828125, cy, scale: s };
    const wx = (gx: number) => camera.cx + (gx - G / 2) / s; const wy = (gy: number) => cy + (gy - FY) / s;
    const reserved: GlassBox[] = [[0, 0, 369, 139], [324, 293, 368, 514], depthRow, [10, 634, 232, 679]];
    const title: StageLabel = { id: 'THREAD:fam', text: 'عائلتي', x: -111.5284423828125, y: titleY, emphasis: true, major: true, tint: -1, ax: -111.5284423828125, ay: -59.8468017578125 };
    const words: StageLabel = { id: 'READING:r@b#words', text: statement, x: wx(248.3), y: wy(336.2), emphasis: false, major: false, tint: 4, lines: 2, whole: false, words: true, above: true, ax: wx(239.4), ay: wy(350.2) };
    const placed = placeLabels([title, words], rung, s, camera, G, TALL, FY, 1, true, { floor: 620, fit: true, bloom: { reserved, focus: { x: G / 2, y: FY } } });
    const said = placed.find((p) => p.id === 'READING:r@b#words');
    expect(said?.text).toBe(statement);
    expect(reserved.some((q) => hits(said!.box, q))).toBe(false);
    expect(near(said!.box, 239.4, 350.2)).toBe(true);
    expect(placed.find((p) => p.id === 'THREAD:fam')?.slot).toBe(0);
    expect(overlapping(placed)).toEqual([]);
  });
  // Adjacent: within 24 pt of the mark.
  function near(box: GlassBox, x: number, y: number) { return Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3])) <= 24; }
});

describe('Knowledge Bloom clarification (2026-12-04) — a calm reading space beside the luminous marks', () => {
  const W = 360;
  // Another topic's luminous mark (a tap reach of 24 pt) just beneath the words' own place.
  const core = (gx: number, gy: number, id = 'THREAD:t9') => ({ id, ...at(gx, gy, W), r: 24 });
  const statement = () => words('READING:r1@b1#words', 180, FOCUS_Y, W);
  it('words whose own place lies over a bright core stand across their mark, in quiet sky, with a light veil', () => {
    const placed = place([statement()], W, bloom([], { bright: [core(180, FOCUS_Y + 30)] }));
    const label = placed.find((l) => l.id === 'READING:r1@b1#words')!;
    expect(label.slot).toBe(1);
    expect(label.veil).toBe(BLOOM_VEIL.quiet);
    // NEGATIVE CONTROL: without the luminous marks the words keep their own place.
    expect(place([statement()], W, bloom()).find((l) => l.id === 'READING:r1@b1#words')!.slot).toBe(0);
  });
  it("the words' own mark is never a reason to move them", () => {
    const own = place([statement()], W, bloom([], { bright: [core(180, FOCUS_Y - 10, 'READING:r1@b1')] }));
    expect(own[0]!.slot).toBe(0);
    expect(own[0]!.veil).toBe(BLOOM_VEIL.quiet);
  });
  it('where no quiet place is clear, the words stay at the first clear place, over the core, with a stronger veil', () => {
    const cores = [core(180, FOCUS_Y + 30, 'THREAD:a'), core(180, FOCUS_Y - 40, 'THREAD:b'), core(260, FOCUS_Y - 10, 'THREAD:c'), core(100, FOCUS_Y - 10, 'THREAD:d')];
    const label = place([statement()], W, bloom([], { bright: cores }))[0]!;
    expect(label.slot).toBe(0);
    expect(label.veil).toBe(BLOOM_VEIL.bright);
  });
  it('a place held last time is kept whatever lies beneath it now: no jump under a small camera move', () => {
    const label = placeLabels([statement()], RUNG, S, { ...HOME, cx: 2 / S }, W, H, FOCUS_Y, 1, false,
      bloom([], { bright: [core(180, FOCUS_Y + 30)], previous: new Map([['READING:r1@b1#words', 0]]) }))[0]!;
    expect(label.slot).toBe(0);
    expect(label.veil).toBe(BLOOM_VEIL.bright);
  });
  it('the selected statement carries the strongest veil, a wider breathing room, and words of at least 13 pt; a name carries none', () => {
    const selected = words('READING:r1@b1#words', 180, 300, W, { emphasis: true, whole: true, lines: 0 });
    const placed = place([selected, name('THREAD:t1', 180, 520, W)], W, bloom());
    const s1 = placed.find((l) => l.id === 'READING:r1@b1#words')!;
    expect(s1.veil).toBe(BLOOM_VEIL.selected);
    expect(s1.size).toBeGreaterThanOrEqual(13);
    const [l, t] = veilRectOf(s1);
    expect(s1.box[0] - l).toBe(10);
    expect(s1.box[1] - t).toBe(10);
    expect(placed.find((x) => x.id === 'THREAD:t1')!.veil).toBeUndefined();
  });
  it('the underlay — veils, then leaders — is one description of the placed labels', () => {
    const placed = place([statement()], W, bloom([], { bright: [core(180, FOCUS_Y + 30)] }));
    const { veils, leaders } = bloomUnderlayOf(placed);
    expect(veils).toEqual([{ id: 'READING:r1@b1#words', l: placed[0]!.box[0] - 6, t: placed[0]!.box[1] - 6, r: placed[0]!.box[2] + 6, b: placed[0]!.box[3] + 6, alpha: BLOOM_VEIL.quiet, color: 'rgba(3, 4, 12, 0.34)' }]);
    // Its leader would be a stub once clear of the mark (the words stand right by it), so none is drawn.
    expect(leaders).toEqual([]);
  });
  it('a name in quiet sky has no veil; over a luminous mark - its own core included - the R1 one; the focused title at least a light one', () => {
    const quietName = place([name('THREAD:q', 180, 200, W)], W, bloom())[0]!;
    expect(quietName.veil).toBeUndefined();
    const overOwn = place([name('THREAD:t1', 180, 320, W)], W, bloom([], { bright: [core(180, 300, 'THREAD:t1')] }))[0]!;
    expect(overOwn.slot).toBe(0); // a name keeps its place: only the veil answers the light
    expect(overOwn.veil).toBe(BLOOM_VEIL.bright);
    const title = place([name('THREAD:t1', 180, 200, W, { major: true, emphasis: true, tint: -1 })], W, bloom())[0]!;
    expect(title.veil).toBe(BLOOM_VEIL.quiet);
    // NEGATIVE CONTROL: the frozen rule (veils for words only) leaves the name over its own core bare.
    expect(place([name('THREAD:t1', 180, 320, W)], W, { fit: true, floor: H - 120 })[0]!.veil).toBeUndefined();
  });
  it('a drawn leader starts clear of its mark, so it never dims the mark; a stub is not drawn', () => {
    const placed = place([statement()], W, bloom([], { bright: [core(180, FOCUS_Y + 30)] }));
    const far: PlacedLabel = { ...placed[0]!, anchor: [placed[0]!.box[0] - 24, placed[0]!.box[3] + 18] };
    const raw = leaderOf(far)!;
    const [drawn] = bloomUnderlayOf([far]).leaders;
    expect(Math.hypot(drawn!.x0 - raw[0], drawn!.y0 - raw[1])).toBeCloseTo(7, 6);
    expect([drawn!.x1, drawn!.y1]).toEqual([raw[2], raw[3]]);
    const stub: PlacedLabel = { ...placed[0]!, anchor: [placed[0]!.box[0] - 9, placed[0]!.box[1] + 4] };
    expect(leaderOf(stub)).not.toBeNull();
    expect(bloomUnderlayOf([stub]).leaders).toEqual([]);
  });
  it('the frozen placement is untouched: no veil without Knowledge Bloom', () => {
    expect(place([statement()], W, { fit: true, floor: H - 120 }).every((l) => l.veil === undefined)).toBe(true);
  });
});

describe('R3 WP2 (AM-06) — a world of thousands: the names on the glass come first', () => {
  const W = 360;
  // 300 names beyond the glass, all of them older (a lower rank), and four on it.
  const away = Array.from({ length: 300 }, (_, i) => name(`THREAD:away${i}`, 180 + ((i % 3) - 1) * 170, H + 60 + i * 2.2, W, { rank: i }));
  const here = [0, 1, 2, 3].map((i) => name(`THREAD:here${i}`, 160, 200 + i * 90, W, { rank: 900 + i }));
  const shown = (placed: readonly PlacedLabel[]) => placed.filter((l) => l.id.startsWith('THREAD:here')).length;

  it('every name with room on the glass is laid, whatever lies beyond it', () => {
    const placed = place([...away, ...here], W, bloom([], { glassFirst: true }));
    expect(shown(placed)).toBe(4);
    expect(placed.length).toBeLessThanOrEqual(60);
    // A video's frames keep their own order.
    expect(shown(place([...away, ...here], W, bloom()))).toBe(0);
  });
  it('few names are laid exactly as before', () => {
    const few = [...away.slice(0, 40), ...here];
    expect(place(few, W, bloom([], { glassFirst: true }))).toEqual(place(few, W, bloom()));
  });
});
