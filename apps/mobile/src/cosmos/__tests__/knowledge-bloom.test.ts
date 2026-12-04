// SEMANTIC-ZOOM-RICHNESS-01 — Knowledge Bloom (the Product Owner's directive 2026-12-04, §5 - §7, §9): the smallest
// extension of the ONE shared label placement, used by the Personal world and its Replay.
//  - F-SZR-01: at the Analytical Object rung a Reading's statement is said before a topic's name (the selected statement
//    always; an ordinary one wins over an ordinary name at the same weight);
//  - F-SZR-03: no label is laid across the host's chrome (the current depth's title, the rail, the top controls, the
//    register), at normal and large text, in Arabic and English, on a normal and a small phone;
//  - candidates adjacent to the mark, a faint leader where a label stands off its mark, a block for a question beneath
//    the person's words, stability across a small pan, the visual focus deciding ties, a dense world;
//  - without `bloom` the frozen placement is untouched (Shared, Public).
jest.mock('@shopify/react-native-skia', () => ({ FilterMode: { Nearest: 0, Linear: 1 }, MipmapMode: { None: 0, Nearest: 1, Linear: 2 }, Skia: {} }));
import { rungScale, type StageLabel } from '../core/stage';
import { leaderOf, placeLabels, type GlassBox, type LabelPlacementOptions, type PlacedLabel } from '../skia/CosmosCanvas';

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
    const asked = words('READING:r@b#asked', 180, 300, W, { lines: 3, after: 'READING:r@b#said', text: 'QANDEEL asked: How often does this happen?', rank: 0 });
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
