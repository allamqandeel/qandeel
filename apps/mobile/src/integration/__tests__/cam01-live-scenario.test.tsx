/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (Task 7) — the CAM01 proof's SCRIPTED FIXTURE (`__validation__/cam01-live-world.ts`)
 * commits, step by step, exactly the knowledge its readout names, over the production runtime and the real Personal
 * owner; and the first step, on the real stage view with `guided`, is approached by the owner's own act. VALIDATION
 * TOOLING CHECK: the device run shows the timed moves; this proves the fixture drives the intended cues.
 */
import { act, cleanup, render } from '@testing-library/react-native';

import { CosmosWorldView, type CosmosWorldOwner, type KnowledgeMotionItem } from '../../cosmos/product';
import { viewportEnvelope } from '../../map';
import { settle } from '../__fixtures__/integration';
import { CAM01_STEPS, createCam01Live, type Cam01Live } from '../__validation__/cam01-live-world';

jest.setTimeout(30000);

const GLASS = viewportEnvelope(390, 844, { top: 104, bottom: 220 })!;
const lives: Cam01Live[] = [];
afterEach(async () => {
  await cleanup();
  for (const live of lives.splice(0)) live.dispose();
  await settle();
});

const motion = (owner: CosmosWorldOwner): readonly KnowledgeMotionItem[] => owner.getSnapshot().motion ?? [];
const since = (owner: CosmosWorldOwner, seq: number) => motion(owner).filter((m) => m.seq > seq).map(({ id, treatment }) => `${treatment} ${id}`).sort();
const last = (owner: CosmosWorldOwner) => motion(owner).reduce((n, m) => Math.max(n, m.seq), 0);

describe('CAM01 scripted Live fixture', () => {
  it('commits A established, knowledge in A, B newly visible (no formation), the A–B relation, then C', async () => {
    const live = await createCam01Live('en');
    lives.push(live);
    live.owner.setGlass(GLASS);
    await act(async () => { await live.refresh(); });
    expect(live.owner.getSnapshot().status).toBe('READY');
    expect(motion(live.owner)).toEqual([]);
    const seen: string[][] = [];
    for (let n = 0; n < CAM01_STEPS.length; n += 1) {
      const before = last(live.owner);
      await act(async () => { await live.next(); });
      seen.push(since(live.owner, before));
    }
    expect(seen).toEqual([
      ['RESOLVE THREAD:thread-a'],
      ['GROW THREAD:thread-a', 'RESOLVE READING:reading-a1@binding-a1'],
      [],
      ['RESOLVE TIE:THREAD:thread-a|THREAD:thread-b'],
      ['RESOLVE THREAD:thread-c'],
    ]);
    expect(await live.next()).toBeNull();
  });

  it('on the stage with `guided`, step 1 is approached: ONE step IN to THREAD through the owner', async () => {
    const live = await createCam01Live('en');
    lives.push(live);
    live.owner.setGlass(GLASS);
    await act(async () => { await live.refresh(); });
    await render(<CosmosWorldView owner={live.owner} world="PERSONAL" language="en" glass={GLASS} worldLabel="Map" zoomInLabel="More" zoomOutLabel="Less" guided />);
    await act(async () => { for (let n = 0; n < 6; n += 1) await settle(); });
    expect([live.owner.getSnapshot().rung, live.owner.getSnapshot().camera]).toEqual([0, { cx: 0, cy: 0, scale: 1 }]);
    await act(async () => { await live.next(); });
    expect(live.owner.getSnapshot().rung).toBe(1);
  });
});
