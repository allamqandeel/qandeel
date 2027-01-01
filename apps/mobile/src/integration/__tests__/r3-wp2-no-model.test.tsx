/**
 * R3 WP2 (the approved ninth criterion) — going about the map never asks a model for anything: drag, every step in and out, a tap, a
 * topic opened, search by name and the way to it. Over the production runtime, every request the phone makes is written
 * down; browsing makes only reads (GET), and only of the map's own routes. What those routes run is read-only in the database
 * (`database/verify-migration-0328.mjs`, C1).
 */
import { act, cleanup } from '@testing-library/react-native';

import { createPersonalCosmosOwner, viewOf } from '../../cosmos/product';
import { project, type NasijCamera } from '../../cosmos/core/camera';
import { mapProjectionRequest } from '../../map';
import { viewportEnvelope } from '../../map/camera';
import { disclosureFixture, inspectionFromQuery } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { harness, settle, SESSION_A } from '../__fixtures__/integration';

jest.setTimeout(30000);
const GLASS = viewportEnvelope(390, 844, { top: 104, bottom: 220 })!;
const VIEW = viewOf(GLASS);
const THREADS = [0, 1, 2, 3].map((n) => ({ id: `thread-${n}`, x: String(n * 1_000_000), y: '0', establishedSp: 1, name: `Topic ${n}`, origin: { sessionId: SESSION_A, sp: 1 } }));

const projection: Responder = async (request) => {
  const params = new URL(request.url).searchParams;
  return { status: 200, body: disclosureFixture({ depth: (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth, sessionId: SESSION_A, tc: Number(params.get('tc') ?? 6), liveHead: 6, threads: THREADS,
    inspection: inspectionFromQuery((name) => params.get(name)) }) };
};

afterEach(async () => { cleanup(); await settle(); });

it('drag, zoom, tap, open, search and go: reads alone, never a message, a question or a job', async () => {
  const h = await harness({ liveHead: 6, projection });
  const runtime = h.ready();
  const owner = createPersonalCosmosOwner({ runtime, language: 'en' });
  owner.setGlass(GLASS);
  const rest = async () => {
    await act(async () => { const request = mapProjectionRequest(runtime.store.getState()); if (request !== null) await runtime.projection.ensure(request); for (let n = 0; n < 4; n += 1) await settle(); });
    return owner.getSnapshot();
  };
  await rest();
  expect(owner.getSnapshot()).toMatchObject({ status: 'READY', entityCount: 4 });
  const before = h.http.calls.length;
  const did: string[] = [];
  const act1 = async (name: string, run: () => boolean) => { if (run()) did.push(name); await rest(); };

  await act1('drag', () => owner.pan({ ...owner.getSnapshot().camera, cx: owner.getSnapshot().camera.cx + 40 } as NasijCamera));
  for (let n = 0; n < 4; n += 1) await act1(`in ${n}`, () => owner.step('IN', null, null).applied);
  for (let n = 0; n < 4; n += 1) await act1(`out ${n}`, () => owner.step('OUT', null, null).applied);
  const found = owner.topics!().find((t) => t.name === 'Topic 3')!;
  await act1('go to what search found', () => owner.goTo(found.x, found.y));
  await act1('tap it', () => { const s = owner.getSnapshot(); const p = project(s.camera, VIEW, found.x, found.y); return owner.tap(p.x, p.y, s.camera) === 'FOCUS'; });
  expect(did).toEqual(['drag', 'in 0', 'in 1', 'in 2', 'in 3', 'out 0', 'out 1', 'out 2', 'out 3', 'go to what search found', 'tap it']);

  const made = h.http.calls.slice(before).map((call) => `${call.method} ${new URL(call.url).pathname.replace(SESSION_A, ':s')}`);
  for (const one of made) expect(one).toMatch(/^GET \/conversation\/(sessions\/:s\/(historical-projection|temporal)|open-matters|threads\/)/u);
  owner.dispose(); h.dispose();
});
