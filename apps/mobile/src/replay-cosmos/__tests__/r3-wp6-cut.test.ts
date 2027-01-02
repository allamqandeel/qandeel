// R3 WP6 — a Replay of parts says where something is left out, as the presentation passes it; a whole one is exactly as it was.
import { sceneOf } from '../__fixtures__/synthetic-history';
import { REPLAY_CUT_MS, replayCutAlpha, replayFrameFacts } from '../frame';
import { replayFrameStateKey } from '../export-schedule';
import { buildReplayCosmosTimeline, type ReplayCosmosMomentInput } from '../timeline';

const cuts = { atMs: [4000, 9000], text: 'x' };

it('is whole from the moment after the cut, fades away, and is said at each cut', () => {
  expect([3999, 4000, 4000 + REPLAY_CUT_MS - 150, 4000 + REPLAY_CUT_MS, 9000].map((t) => replayCutAlpha(cuts, t))).toEqual([0, 1, 0.5, 0, 1]);
});

it('a scene without cuts has the facts it always had; with them, only the frames that say one differ', () => {
  const input: ReplayCosmosMomentInput[] = [1, 2, 3].map((n) => ({ ordinal: n, tc: n, windowStartMs: (n - 1) * 4000, windowEndMs: n * 4000, completeAtMs: n * 4000, availability: { kind: 'RECORDED', atMs: n * 4000 } }));
  const built = buildReplayCosmosTimeline(input, { kind: 'FULL' }, { fps: 30, mode: 'CERTIFIED' });
  if (!built.ok) throw new Error(built.reason);
  const scene = sceneOf(built.timeline);
  const said = { ...scene, cuts };
  for (let t = 0; t < 12_000; t += 250) {
    const before = replayFrameFacts(scene, t);
    expect(before).not.toHaveProperty('cut');
    const after = replayFrameFacts(said, t);
    if (replayCutAlpha(cuts, t) === 0) expect(replayFrameStateKey(after)).toBe(replayFrameStateKey(before));
    else expect(after).toEqual({ ...before, cut: replayCutAlpha(cuts, t) });
  }
});
