// R3 WP2 (AM-08): in a large world the accessible Map makes a native view for what the glass shows, what has no place and what is inspected.
import { offeredNodes } from '../accessibility/MapAccessibilityLayer';
import type { MapAccessibilityNode } from '../accessibility';

const nodes = (n: number): MapAccessibilityNode[] => Array.from({ length: n }, (_, i) => ({
  key: `THREAD:t${i}`, family: 'THREAD', id: `t${i}`, role: 'button', label: '', placement: i === 7 ? 'UNGEOGRAPHIC' : 'CANONICAL_HOME', locusCount: 1, withinVisibleFootprint: i < 5, actions: [],
}));

it('a world of up to 120 objects offers every one', () => {
  expect(offeredNodes(nodes(120), null)).toHaveLength(120);
});

it('a large world offers what is seen, what has no place, and the inspected one wherever it is', () => {
  expect(offeredNodes(nodes(5000), { family: 'THREAD', id: 't4000', bindingId: null }).map((node) => node.id)).toEqual(['t0', 't1', 't2', 't3', 't4', 't7', 't4000']);
});
