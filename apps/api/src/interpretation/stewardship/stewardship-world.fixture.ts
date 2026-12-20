// ISR-01 Stage 3 - synthetic worlds for the stewardship specs. Every sentence here is invented for the tests; no
// conversation of any person is in it. Not imported by production code.

import type { StewardshipTopic, StewardshipUnit, StewardshipWorld } from './stewardship.types';

export const NOW = '2026-12-20T12:00:00.000Z';
export const OLD = '2026-12-10T10:00:00.000Z';
export const RECENT = '2026-12-20T09:00:00.000Z';
export const SESSION_A = 'cccccccc-cccc-5ccc-8ccc-ccccccccccc1';
export const SESSION_B = 'cccccccc-cccc-5ccc-8ccc-ccccccccccc2';
export const EPISODE = 'eeeeeeee-eeee-5eee-8eee-eeeeeeeeeee1';

export const id = (prefix: string, n: number): string => `${prefix.repeat(8).slice(0, 8)}-${prefix.repeat(4).slice(0, 4)}-5${prefix.repeat(3).slice(0, 3)}-8${prefix.repeat(3).slice(0, 3)}-${String(n).padStart(12, '0')}`;
export const T = (n: number): string => id('a', n);
export const U = (n: number): string => id('b', n);

let ordinal = 0;
export function unit(cuId: string, text: string, over: Partial<StewardshipUnit> = {}): StewardshipUnit {
  ordinal += 1;
  return {
    cuId, speaker: 'USER', text, sessionId: SESSION_A, ordinal, committedAt: OLD, hearingDoubtful: false,
    attributionAuthor: null, attributionRevisedAt: null, attributionEpisodeOpen: false, evidence: [], ...over,
  };
}

export function topic(threadId: string, name: string | null, gist: string | null, units: readonly StewardshipUnit[], over: Partial<StewardshipTopic> = {}): StewardshipTopic {
  return {
    threadId, name, gist, headRevisionId: null, establishedAt: OLD, revisedAt: null, revisingEpisodeOpen: false,
    unnamed: false, personNamed: false, personReinstated: false, personEvidenceItems: 1, embedding: null, units, ...over,
  };
}

export function world(topics: readonly StewardshipTopic[], over: Partial<StewardshipWorld> = {}): StewardshipWorld {
  return { now: NOW, episode: { episodeId: EPISODE, sessionId: SESSION_A, endedAt: NOW }, topics, relations: [], acts: [], actsThisEpisode: 0, ...over };
}
