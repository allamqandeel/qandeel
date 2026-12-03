/**
 * @jest-environment node
 */
// SEMANTIC-ZOOM-RICHNESS-01 CP-1 (the Product Owner's CP-1 / CP-2 authorization, 2026-12-03; amendment H-1 / H-2) — the
// Replay, and the export that renders the same stages, say a moment's statements by the live map's own rule and from the
// moment's own read: words exactly where the reliance AT TC is RELIED or UNKNOWN with no present restriction, never
// before the Analytical Object rung, and a withheld Reading a mark without words. The MAP-RECOVERY-01 synthetic history
// (its Readings bound to topics, so drawn; their reliance AT TC as the captured 0212 rows carry it),
// no paid provider, no private data.
import { TextDecoder } from 'node:util';

import { analysisCopy } from '../../analysis-language';
import { PERSONAL_DEPTHS, personalStageWords } from '../../cosmos/core/adapters';
import type { WordsDisclosure } from '../../cosmos/core/reading-words';
import type { ReplayAnalysisState } from '../../replay-composite/composite-controller';
import { replayViewpointKey } from '../../replay-composite/projection-adapter';
import { replayWireClient } from '../../replay-composite/__fixtures__/replay-wire';
import { MULTI_TOPIC, syntheticReplayWire } from '../../replay-export/__fixtures__/map-recovery-01-replay-wire';
import { replayMomentScenes } from '../history';

beforeAll(() => { (globalThis as { TextDecoder?: unknown }).TextDecoder = TextDecoder; });

const AO = PERSONAL_DEPTHS.indexOf('ANALYTICAL_OBJECT');
type Analysis = Extract<ReplayAnalysisState, { status: 'AVAILABLE' }>['analysis'];
type Reading = { id: string; statement: string | null; historicalEvidence: { relianceAtTc: string; evidenceRecordAtTc: string; presentRestriction: string } };

async function decoded() {
  const scene = syntheticReplayWire(MULTI_TOPIC);
  const client = replayWireClient(scene);
  const version = await client.version(scene.replayId, scene.versionId);
  const moments = await client.moments(scene.replayId, scene.versionId);
  if (version.kind !== 'FOUND' || moments.kind !== 'FOUND') throw new Error('the captured wire must decode');
  const held = new Map<string, ReplayAnalysisState>();
  for (const m of moments.moments) for (const depth of PERSONAL_DEPTHS) {
    const answer = await client.momentAnalysis(scene.replayId, scene.versionId, m.ordinal, depth);
    if (answer.kind !== 'ANSWERED') continue;
    held.set(`${m.ordinal} ${depth}`, answer.analysis.outcome === 'NOT_ANALYZED' ? { status: 'NOT_ANALYZED' } : { status: 'AVAILABLE', analysis: answer.analysis } as ReplayAnalysisState);
  }
  return { version: version.version, moments: moments.moments, held };
}
const readingsOf = (analysis: Analysis): Reading[] =>
  ((analysis as unknown as { analyticalObject: { status: string; value?: { readings: Reading[] } } }).analyticalObject.value?.readings ?? []);
const wordLabels = (stage: { list: { layers: readonly { labels: readonly { id: string; text: string; words?: boolean }[] }[] } }, rung: number) =>
  stage.list.layers[rung].labels.filter((l) => l.words === true);

describe('the Replay says a moment\'s statements by the live map\'s rule (H-2)', () => {
  it.each([[true, 'ar'], [false, 'en']] as const)('rtl %s: every Reading RELIED at TC is said from the AO rung on, in the words the one rule gives; nothing before it', async (rtl, language) => {
    const { version, moments, held } = await decoded();
    const sessionId = replayViewpointKey(version);
    const analysisOf = (o: number, d: string) => held.get(`${o} ${d}`) ?? null;
    let said = 0;
    for (const m of moments) {
      const read = replayMomentScenes(version, m, sessionId, rtl, analysisOf as never);
      if (read.status !== 'READY') continue;
      const ao = held.get(`${m.ordinal} ANALYTICAL_OBJECT`);
      if (ao?.status !== 'AVAILABLE') continue;
      for (let rung = 0; rung < AO; rung += 1) expect(wordLabels(read.stage, rung)).toEqual([]);
      // The one rule the live map draws with (`personalStageWords` over `sceneWordsOf`), over this moment's own read.
      const expected = personalStageWords(ao.analysis as unknown as WordsDisclosure, analysisCopy(language).readingWords, language);
      const shown = [...(expected?.words.readings.values() ?? [])].filter((w) => w.state !== 'WITHHELD');
      const labels = wordLabels(read.stage, AO);
      for (const reading of readingsOf(ao.analysis)) {
        expect(reading.historicalEvidence.relianceAtTc).toBe('RELIED');
        expect(reading.statement).not.toBeNull();
      }
      // Each shown statement reaches the stage in exactly the rule's words (short: whole); every statement label on the
      // stage is one of them - nothing the rule did not give is said.
      const texts = labels.filter((l) => l.id.endsWith('#words')).map((l) => l.text);
      for (const words of shown) expect(texts).toContain(words.statement);
      for (const text of texts) expect(shown.map((w) => w.statement)).toContain(text);
      said += shown.length;
    }
    expect(said).toBeGreaterThan(0);
  });

  it('a Reading NOT relied on at TC (or under a present restriction) is a mark without words; one whose record is unavailable is said, qualified', async () => {
    const { version, moments, held } = await decoded();
    const sessionId = replayViewpointKey(version);
    const m = moments.find((x) => held.get(`${x.ordinal} ANALYTICAL_OBJECT`)?.status === 'AVAILABLE' && readingsOf((held.get(`${x.ordinal} ANALYTICAL_OBJECT`) as { analysis: Analysis }).analysis).length > 0)!;
    const withEvidence = (state: (r: Reading) => Partial<Reading>) => {
      const copy = new Map(held);
      for (const depth of PERSONAL_DEPTHS) {
        const at = held.get(`${m.ordinal} ${depth}`);
        if (at?.status !== 'AVAILABLE') continue;
        const analysis = JSON.parse(JSON.stringify(at.analysis)) as Analysis;
        for (const r of readingsOf(analysis)) Object.assign(r, state(r));
        copy.set(`${m.ordinal} ${depth}`, { status: 'AVAILABLE', analysis });
      }
      const read = replayMomentScenes(version, m, sessionId, true, ((o: number, d: string) => copy.get(`${o} ${d}`) ?? null) as never);
      if (read.status !== 'READY') throw new Error(read.status);
      return wordLabels(read.stage, AO);
    };
    const statements = (labels: readonly { text: string }[]) => labels.map((l) => l.text);
    const relied = withEvidence(() => ({}));
    expect(relied.length).toBeGreaterThan(0);
    for (const reliance of ['NOT_RELIED_REVIEW_PENDING', 'NOT_RELIED_NO_REMAINING_SUPPORT']) {
      const withheld = withEvidence((r) => ({ statement: null, historicalEvidence: { ...r.historicalEvidence, relianceAtTc: reliance } }));
      for (const text of statements(relied)) expect(statements(withheld)).not.toContain(text);
    }
    const restricted = withEvidence((r) => ({ statement: null, historicalEvidence: { ...r.historicalEvidence, presentRestriction: 'SUPPORT_WITHDRAWN_BY_YOU' } }));
    for (const text of statements(relied)) expect(statements(restricted)).not.toContain(text);
    const unknown = withEvidence((r) => ({ historicalEvidence: { ...r.historicalEvidence, relianceAtTc: 'UNKNOWN', evidenceRecordAtTc: 'UNAVAILABLE_PRE_GATE' } }));
    const qualifier = analysisCopy('ar').readingWords.recordsUnavailable;
    expect(unknown.some((l) => l.text.includes(qualifier))).toBe(true);
  });
});
