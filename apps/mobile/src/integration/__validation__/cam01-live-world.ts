/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7) — the CAM01 Live scene's SCRIPTED FIXTURE. VALIDATION ONLY,
 * FIXTURE ONLY.
 *
 * The same construction `integration/__tests__/camera-motion-live-guided.test.tsx` proves the live guided camera over:
 * the PRODUCTION integration runtime (the real store, the ONE projection cache, the real Personal owner), built by the
 * T-12 integration harness over its in-memory transport and an in-memory identity. Only two things are substituted, as
 * in that test and in `live-knowledge-motion-01.test.ts`:
 *  - the SERVER: an in-memory scripted responder whose Live Head advances and whose topics, knowledge and relation are
 *    committed step by step (labelled SYNTHETIC: no backend, no provider, no network);
 *  - the LIVE PRESENCE the owner reads (foreground ACTIVE, no failed delivery), so the knowledge each step commits is
 *    announced as it would be while the person watches.
 * Each step ingests the Live Head advance into the store exactly as the live driver would, then reads the open head
 * through the production projection cache. Nothing here draws anything: the stage on screen is the shipped one.
 *
 * The script (every topic, name and Reading is SYNTHETIC validation text, never Product copy):
 *   baseline  three topics already known (Work, Family, Health), near the centre;
 *   step 1    topic A established at the glass's edge    → the guided camera approaches it (THREAD);
 *   step 2    knowledge added to A                       → HOLD (A is already in view: its own growth shows it);
 *   step 3    topic B, established in ANOTHER conversation, newly visible elsewhere → no formation, no move;
 *   step 4    a relation A–B established                 → reveal both, then (after the hold) follow to B;
 *   step 5    a third topic of this conversation (the sixth drawn) → frame every topic.
 */
import type { HistoricalSemanticDepth } from '@qandeel/runtime';

import { createPersonalCosmosOwner, type CosmosWorldOwner } from '../../cosmos/product';
import { disclosureFixture, inspectionFromQuery, type AppearanceFixture } from '../../map/__fixtures__/disclosure';
import { mapProjectionRequest } from '../../map';
import type { ChromeLanguage } from '../../orientation-chrome';
import { createManualForegroundSignal } from '../../runtime-entry';
import { sessionPosition } from '../../state';
import { harness, settle, SESSION_A, type IntegrationHarness } from '../__fixtures__/integration';
import type { IntegrationSessionRuntime } from '../runtime/integration-runtime';

/**
 * A world unit. On a phone at WORLD (scale 1) one glass point is 8192 units, so the glass is about ±1.7 units wide: every
 * topic below is drawn at WORLD, and A and B are far enough apart that the reveal of their relation is a real zoom out.
 */
const STEP = 1_000_000;
/** Another conversation of the same person (where topic B was established). */
const OTHER_SESSION = 'ca301000-0000-4000-8000-000000000002';
/** The Live Head the scripted conversation starts at. */
export const CAM01_BASELINE_HEAD = 6;

type Words = { readonly en: string; readonly ar: string };
const w = (en: string, ar: string): Words => ({ en, ar });

interface ScriptTopic {
  readonly id: string; readonly x: number; readonly y: number; readonly name: Words;
  /** Established in THIS conversation at this position; null: established elsewhere. */
  readonly establishedSp: number | null;
  /** The first Live Head whose read discloses it. */
  readonly visibleFrom: number;
}

const TOPICS: readonly ScriptTopic[] = [
  { id: 'thread-work', x: 0, y: -STEP / 8, name: w('Work (synthetic)', 'العمل (تجريبي)'), establishedSp: 2, visibleFrom: 2 },
  { id: 'thread-family', x: STEP / 4, y: STEP / 10, name: w('Family (synthetic)', 'العائلة (تجريبي)'), establishedSp: 3, visibleFrom: 3 },
  { id: 'thread-health', x: -STEP / 4, y: STEP / 12, name: w('Health (synthetic)', 'الصحة (تجريبي)'), establishedSp: 4, visibleFrom: 4 },
  // Topic A: established by step 1, at the right edge of the WORLD glass.
  { id: 'thread-a', x: STEP * 1.2, y: -STEP * 0.6, name: w('Moving abroad (synthetic)', 'السفر للخارج (تجريبي)'), establishedSp: 7, visibleFrom: 7 },
  // Topic B: established in another conversation; newly visible at step 3, elsewhere (bottom left).
  { id: 'thread-b', x: -STEP * 1.2, y: STEP * 0.9, name: w('a personal loss — 1 October (synthetic)', 'خسارة شخصية — 1 أكتوبر (تجريبي)'), establishedSp: null, visibleFrom: 9 },
  // Topic C: established by step 5, above.
  { id: 'thread-c', x: STEP * 0.3, y: -STEP * 1.8, name: w('A new job offer (synthetic)', 'عرض عمل جديد (تجريبي)'), establishedSp: 11, visibleFrom: 11 },
];

/** Knowledge added to A at step 2: one Reading bound to it. */
const APPEARANCES: readonly AppearanceFixture[] = [{ bindingId: 'binding-a1', threadId: 'thread-a', readingId: 'reading-a1', boundSp: 8 }];
/** The relation A–B established at step 4 (stored orientation a < b). */
const RELATIONS = [{ a: 'thread-a', b: 'thread-b', kind: 'RELATED' as const, fromSp: 10 }];

export interface Cam01Step {
  readonly head: number;
  /** The readout's words for the step (validation vocabulary, English only). */
  readonly label: string;
  /** What the guided camera is expected to do (the contract's rule, for the person watching). */
  readonly expect: string;
}

export const CAM01_STEPS: readonly Cam01Step[] = [
  { head: 7, label: 'topic A established (right edge)', expect: 'approach A' },
  { head: 8, label: 'knowledge added to A', expect: 'hold (A already in view)' },
  { head: 9, label: 'topic B "a personal loss — 1 October" newly visible (other conversation)', expect: 'no move' },
  { head: 10, label: 'relation A–B established', expect: 'reveal A and B, hold, then follow to B' },
  { head: 11, label: 'topic C established (sixth topic)', expect: 'frame every topic' },
];

/** The SYNTHETIC server: the projection every read gets at its position, under the current Live Head. */
export function createCam01Server(language: ChromeLanguage) {
  const server = { liveHead: CAM01_BASELINE_HEAD, worldVersion: 1 };
  const respond = async (request: { readonly url: string }) => {
    const params = new URL(request.url).searchParams;
    const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
    const tc = Number(params.get('tc') ?? server.liveHead);
    const shown = TOPICS.filter((t) => t.visibleFrom <= tc);
    const present = new Set(shown.map((t) => t.id));
    const threads = shown.map((t) => ({
      id: t.id, x: String(Math.round(t.x)), y: String(Math.round(t.y)), establishedSp: t.establishedSp, name: t.name[language],
      origin: t.establishedSp === null ? { sessionId: OTHER_SESSION, sp: 3 } : { sessionId: SESSION_A, sp: t.establishedSp },
    }));
    const appearances = APPEARANCES.filter((a) => a.boundSp <= tc && present.has(a.threadId));
    const readings = appearances.map((a) => ({ id: a.readingId }));
    const body = disclosureFixture({
      depth, sessionId: SESSION_A, tc, liveHead: server.liveHead, threads, appearances, readings,
      inspection: inspectionFromQuery((name) => params.get(name)),
    });
    // Relations as the read knows them at its position: only between topics it discloses (the server's 0211 rule).
    const relations = RELATIONS.filter((r) => r.fromSp <= tc && present.has(r.a) && present.has(r.b)).map(({ a, b, kind }) => ({ a, b, kind }));
    return { status: 200, body: { ...body, revision: { ...body.revision, worldVersion: server.worldVersion }, world: { ...body.world, relations } } };
  };
  return { server, respond };
}

export interface Cam01Live {
  readonly runtime: IntegrationSessionRuntime;
  readonly owner: CosmosWorldOwner;
  /** Read the open head through the production projection cache (call once the owner has its glass). */
  refresh(): Promise<void>;
  /** How many steps have been committed (0: the baseline). */
  committed(): number;
  /** Commit the next scripted step (no-op after the last); resolves once the open head was read. */
  next(): Promise<Cam01Step | null>;
  dispose(): void;
}

const flush = async () => { for (let n = 0; n < 6; n += 1) await settle(); };

/** Builds the production runtime over the SYNTHETIC server and the Personal owner, at the baseline (read on `refresh`). */
export async function createCam01Live(language: ChromeLanguage): Promise<Cam01Live> {
  const { server, respond } = createCam01Server(language);
  const h: IntegrationHarness = await harness({ liveHead: server.liveHead, projection: respond });
  const signal = createManualForegroundSignal('ACTIVE');
  const base = h.ready();
  const runtime: IntegrationSessionRuntime = {
    ...base, foreground: signal,
    liveDriver: { ...base.liveDriver, getStatus: () => ({ ...base.liveDriver.getStatus(), foreground: signal.current(), consecutiveFailures: 0 }) },
  };
  const owner = createPersonalCosmosOwner({ runtime, language });
  const read = async () => {
    const request = mapProjectionRequest(runtime.store.getState());
    if (request !== null) await runtime.projection.ensure(request);
    await flush();
  };
  let index = 0;
  let disposed = false;
  return {
    runtime,
    owner,
    refresh: read,
    committed: () => index,
    async next() {
      const step = CAM01_STEPS[index];
      if (step === undefined || disposed) return null;
      index += 1;
      server.liveHead = step.head;
      server.worldVersion += 1;
      runtime.store.ingest({ type: 'LIVE_HEAD_ADVANCED', toSp: sessionPosition(step.head) });
      await read();
      return step;
    },
    dispose() {
      disposed = true;
      owner.dispose();
      h.dispose();
    },
  };
}
