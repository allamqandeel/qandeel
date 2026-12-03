/**
 * SEMANTIC-ZOOM-RICHNESS-01 CP-1c — the PEEK's enrichment, through the existing inspection architecture (no new sheet,
 * no new read): an inspected Reading's PEEK carries, under its statement, the same words the map draws beside it, from the
 * same disclosure by the same rule (`sceneWordsOf`) — the person's own words (quoted), what is not yet clear, and its
 * evidence (supporting first, each with its role word; a Material is described, never quoted). Each is read only where
 * its rung is disclosed; a withheld Reading carries none of them.
 */
import { act, cleanup, render, type RenderResult } from '@testing-library/react-native';

import { analysisCopy } from '../../analysis-language';
import { inspectObject, mapInspectionContext, mapProjectionRequest, zoomSemanticStep } from '../../map';
import { disclosureFixture, inspectionFromQuery, type DisclosureFixture } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import { resize } from '../../responsive/__fixtures__/composition';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { LivingAnalysisMap, PERSONAL_PEEK_TEST_ID } from '../composition/LivingAnalysisMap';
import { productLocale } from '../locale/product-locale';
import { harness, settle, SESSION_A, type IntegrationHarness } from '../__fixtures__/integration';

jest.setTimeout(30000);

const LIVE_HEAD = 6;
const WORLD: Omit<DisclosureFixture, 'depth'> = {
  threads: [{ id: 'thread-a', x: '0', y: '0' }],
  appearances: [
    { bindingId: 'binding-1', threadId: 'thread-a', readingId: 'reading-1', boundSp: 3 },
    { bindingId: 'binding-2', threadId: 'thread-a', readingId: 'reading-2', boundSp: 5 },
  ],
  // reading-1 grounded at a USER moment (sp 3); reading-2 withheld (its evidence under review).
  readings: [{ id: 'reading-1', groundedAtSp: 3 }, { id: 'reading-2', groundedAtSp: 5, evidenceChange: 'REVIEW_PENDING' }],
  materials: [{ id: 'material-1' }, { id: 'material-2' }],
  evidence: [
    { readingId: 'reading-1', materialId: 'material-2', role: 'CONTRADICTING' },
    { readingId: 'reading-1', materialId: 'material-1', role: 'SUPPORTING' },
    { readingId: 'reading-2', materialId: 'material-1', role: 'SUPPORTING' },
  ],
  gaps: [{ readingIds: ['reading-1', 'reading-2'], informationNeeded: 'whether it repeats' }],
};
const projection: Responder = (request) => {
  const params = new URL(request.url).searchParams;
  const depth = (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth;
  return {
    status: 200,
    body: disclosureFixture({ ...WORLD, depth, sessionId: SESSION_A, tc: Number(params.get('tc') ?? LIVE_HEAD), liveHead: LIVE_HEAD, inspection: inspectionFromQuery((name) => params.get(name)) }),
  };
};

const hidden = { includeHiddenElements: true } as const;
const harnesses: IntegrationHarness[] = [];
afterEach(() => { cleanup(); for (const h of harnesses.splice(0)) h.dispose(); });
const flush = () => act(async () => { for (let n = 0; n < 3; n += 1) await settle(); });

async function mount(language: 'en' | 'ar'): Promise<{ h: IntegrationHarness; view: RenderResult }> {
  const h = await harness({ liveHead: LIVE_HEAD, projection });
  harnesses.push(h);
  const view = await render(
    <LivingAnalysisMap runtime={h.ready()} locale={productLocale(language, language === 'ar' ? 'RTL' : 'LTR')} insets={{ top: 44, bottom: 34, left: 0, right: 0 }}
      fontScale={1} envelope={{ width: 390, height: 844 }} registerSheetBack={jest.fn()} />,
  );
  await flush();
  await resize(view, 390, 844, { insetTop: 44, insetBottom: 34 });
  await flush();
  return { h, view };
}
async function stepInTo(h: IntegrationHarness, steps: number) {
  for (let n = 0; n < steps; n += 1) await act(async () => { expect(zoomSemanticStep(h.ready().store, 'IN').outcome).toBe('APPLIED'); await settle(); });
  await flush();
}
async function inspectReading(h: IntegrationHarness, id: string, bindingId: string) {
  const runtime = h.ready();
  const request = mapProjectionRequest(runtime.store.getState())!;
  const derived = mapInspectionContext(runtime.bundle.projection.lookup(request.sessionId, request.tc, request.depth), request);
  if (!derived.ok) throw new Error('no inspection context');
  await act(async () => {
    expect(inspectObject(runtime.store, derived.context, { family: 'READING', id, appearance: { kind: 'THREAD_READING', bindingId } }).outcome).toBe('APPLIED');
    await settle();
  });
  await flush();
}
const words = (node: { props: { children?: unknown } }) => (Array.isArray(node.props.children) ? node.props.children.join('') : node.props.children) as string;
const details = (view: RenderResult) => view.queryAllByTestId(new RegExp(`^${PERSONAL_PEEK_TEST_ID}:detail:`, 'u'), hidden)
  .map((node) => [String(node.props.testID).slice(`${PERSONAL_PEEK_TEST_ID}:detail:`.length), words(node)]);

describe('the PEEK of an inspected Reading carries its words', () => {
  it.each(['en', 'ar'] as const)('%s, at Source Provenance: the person\'s words, what is not yet clear, then its evidence — supporting first', async (language) => {
    const { h, view } = await mount(language);
    await stepInTo(h, 3);
    await inspectReading(h, 'reading-1', 'binding-1');
    await stepInTo(h, 1);
    expect(mapProjectionRequest(h.ready().store.getState())?.depth).toBe('SOURCE_PROVENANCE');
    const w = analysisCopy(language).readingWords;
    const quote = language === 'ar' ? '«committed unit 3»' : '“committed unit 3”';
    expect(details(view)).toEqual([
      ['words', `${w.fromYourWords}: ${quote}`],
      ['unclear', `${w.notYetClear}: whether it repeats`],
      ['SUPPORTING:material-1', `${w.supportsIt} · content of material-1`],
      ['CONTRADICTING:material-2', `${w.challengesIt} · content of material-2`],
    ]);
    // A Material is described, never quoted: only the person's own words carry quotation marks.
    for (const [key, text] of details(view)) if (key !== 'words') expect(text).not.toMatch(/[«»“”]/u);
  });

  it('at the Analytical Object depth the evidence is not read (its rung is withheld); the person\'s words and the gap are', async () => {
    const { h, view } = await mount('en');
    await stepInTo(h, 3);
    await inspectReading(h, 'reading-1', 'binding-1');
    expect(details(view).map(([key]) => key)).toEqual(['words', 'unclear']);
  });

  it('a withheld Reading carries none of them — not its evidence, not the gap, not the person\'s words', async () => {
    const { h, view } = await mount('en');
    await stepInTo(h, 3);
    await inspectReading(h, 'reading-2', 'binding-2');
    await stepInTo(h, 1);
    expect(mapProjectionRequest(h.ready().store.getState())?.depth).toBe('SOURCE_PROVENANCE');
    expect(details(view)).toEqual([]);
  });
});
