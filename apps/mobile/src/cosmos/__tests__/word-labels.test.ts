// SEMANTIC-ZOOM-RICHNESS-01 CP-1 (directive §4) — word labels in the ONE shared label gate (live canvas, Replay, video):
//  - the selected statement is never shortened, clipped, shrunk or left out, at any text scale or edge;
//  - an ordinary word label is drawn whole or not at all (its mark and hit stay: the gate never touches hits);
//  - the gate's order is a function of the labels alone: an unrelated update never changes who is kept (no flicker);
//  - no cap: nothing here counts Readings, and an object's label is never prioritised by how many Readings it has.
jest.mock('@shopify/react-native-skia', () => ({ FilterMode: { Nearest: 0, Linear: 1 }, MipmapMode: { None: 0, Nearest: 1, Linear: 2 }, Skia: {} }));
import { rungScale, type StageLabel } from '../core/stage';
import { placeLabels, wordLinesOf, QUOTE_COLOR } from '../skia/CosmosCanvas';

const W = 360; const H = 740; const FOCUS_Y = H / 2;
const HOME = { cx: 0, cy: 0, scale: 1 };
const LONG = 'You worry about your mother whenever work runs late, and it seems to matter most on the evenings you could not call her at all';
const statement = (id: string, x: number, y: number, over: Partial<StageLabel> = {}): StageLabel => ({ id, text: LONG, x, y, emphasis: true, major: false, tint: 2, words: true, whole: true, lines: 0, ...over });
const place = (labels: StageLabel[], fontScale = 1, rung = 3) => placeLabels(labels, rung, rungScale(rung), HOME, W, H, FOCUS_Y, fontScale, false, { fit: true, floor: H - 120 });

describe('the selected statement', () => {
  it.each([1, 1.3, 2])('is kept whole at text scale %s: every character, every line it needs', (fontScale) => {
    const [placed] = place([statement('s', 0, 0)], fontScale);
    expect(placed.text).toBe(LONG);
    expect(placed.lines).toBe(wordLinesOf(LONG, placed.size, fontScale));
    expect(placed.lines).toBeGreaterThan(1);
  });
  it.each([[-W / 2 + 4, 0], [W / 2 - 4, 0], [0, -FOCUS_Y + 20], [0, FOCUS_Y - 30]])('is moved inward, never dropped, at the glass edge (%s, %s)', (x, y) => {
    const s = rungScale(3);
    const placed = place([statement('s', x / s, y / s)]);
    expect(placed).toHaveLength(1);
    expect(placed[0].text).toBe(LONG);
    const [l, t, r, b] = placed[0].box;
    expect(l).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(W);
    expect(t).toBeGreaterThanOrEqual(90); expect(b).toBeLessThanOrEqual(H - 120 + 6);
  });
  it('is kept over any ordinary label that overlaps it', () => {
    const kept = place([statement('z-selected', 0, 0), statement('a-other', 0, 0, { emphasis: false, whole: false, lines: 2, text: 'An unrelated short statement' })]);
    expect(kept.map((l) => l.id)).toEqual(['z-selected']);
  });
});

describe('ordinary word labels', () => {
  it('are drawn whole or not at all: a label needing more lines than it may use is left out, never cut', () => {
    expect(place([statement('o', 0, 0, { emphasis: false, whole: false, lines: 2 })])).toEqual([]);
    const [short] = place([statement('o', 0, 0, { emphasis: false, whole: false, lines: 2, text: 'Supports it · You call her' })]);
    expect(short.text).toBe('Supports it · You call her');
  });
  it('the person\'s own words carry the quote colour; nothing else does', () => {
    const [q] = place([statement('q', 0, 0, { emphasis: false, whole: false, lines: 3, quote: true, text: 'From your words: “I keep checking on mum”' })]);
    expect(q.color).toBe(QUOTE_COLOR);
    const [n] = place([statement('n', 0, 0, { emphasis: false, whole: false, lines: 3, text: 'Supports it · You call her' })]);
    expect(n.color).not.toBe(QUOTE_COLOR);
  });
});

describe('stability (no flicker, no priority change from unrelated updates)', () => {
  it('who is kept does not depend on the order the labels arrive in', () => {
    const s = rungScale(3);
    const labels: StageLabel[] = Array.from({ length: 12 }, (_, i) => statement(`r${String(i).padStart(2, '0')}`, ((i % 4) * 60 - 90) / s, (Math.floor(i / 4) * 30) / s,
      { emphasis: false, whole: false, lines: 2, text: `Statement number ${i} about the topic` }));
    const forward = place(labels).map((l) => l.id);
    const backward = place([...labels].reverse()).map((l) => l.id);
    expect(backward).toEqual(forward);
    // An unrelated label far away (another region, off the glass) changes nothing that is kept here.
    const withFar = place([...labels, statement('far', 3000 / s, 3000 / s, { emphasis: false, whole: false, lines: 2, text: 'Far away' })]).map((l) => l.id);
    expect(withFar).toEqual(forward);
  });
});
