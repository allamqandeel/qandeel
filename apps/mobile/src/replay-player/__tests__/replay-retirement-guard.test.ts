/**
 * REPLAY-RECOVERY-01 — the regression guard for the retired Replay lifecycle (the Product Owner's architectural
 * clarification, 2026-12-01, principles 1, 3 and 6: one engine, obsolete paths retired, no fallback, and the supersession
 * verifiable in the code itself).
 *
 * The S7-02 / S7-04 step-by-step lifecycle (create a draft, revise it, preview it, finalize it, reopen it) is superseded
 * by the one open act (`POST /replay/open`, 0209). It is revoked in the database (0209 section 7b), its API routes are
 * removed, and the app's clients for it are deleted. This scan reads every app source file that is not a test or a test
 * fixture - the product and its validation roots - with comments removed, and fails if any of them can reach that
 * lifecycle again: its routes, its client, its handoff, its preview refusals, or the component that said them.
 *
 * A Replay the retired lifecycle made is still READ by its id (`GET /replay/:id`, its versions and moments): reads are
 * not in this list, and backward compatibility is proven by the player's own tests.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = join(__dirname, '..', '..');

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name === '__tests__' || name === '__fixtures__' || name === 'node_modules') continue;
      out.push(...sources(path));
    } else if (/\.(ts|tsx)$/u.test(name) && !/\.test\.(ts|tsx)$/u.test(name)) {
      out.push(path);
    }
  }
  return out;
}

/** The code alone: block and line comments removed (a retirement note may name what it retired). */
function code(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/gu, '$1');
}

const RETIRED: readonly { readonly what: string; readonly pattern: RegExp }[] = [
  { what: 'the draft route', pattern: /\/replay\/drafts\b/u },
  // A request path names its Replay by a value (an interpolation or an id). A closed copy gate's provenance names the
  // route as `/replay/:id/...`: that is history, not a request, so a segment starting with `:` is not a request path.
  { what: 'a lifecycle route on one Replay', pattern: /\/replay\/(?:\$\{[^}]*\}|[^/:'"`\s][^/'"`\s]*)\/(?:revisions|preview|finalize|reopen)\b/u },
  { what: 'the lifecycle client', pattern: /\bReplayLifecycleApiClient\b|\breplayLifecycleFor\b/u },
  { what: 'a draft command', pattern: /\bcreateDraft\b|\breviseDraft\b|\bdecodeDraftCommand\b/u },
  { what: 'the draft handoff', pattern: /\bReplayDraftHandoff\b/u },
  { what: 'the preview-limit component', pattern: /\bReplayPreviewLimit\b/u },
  { what: 'a retired refusal word', pattern: /['"`](?:MOMENT_NOT_SEALED|OPEN_HEAD|ANALYSIS_UNAVAILABLE)['"`]/u },
];

/**
 * Every Replay command the app issues, exactly. The open act is the Replay's one lifecycle command; the three video
 * commands are the established save and share of a Replay's video (S8B-07 CP2-B), which REPLAY-RECOVERY-01 keeps as
 * they are (brief section 16). A new Replay command must be added here on purpose.
 */
const REPLAY_POSTS = [
  '/replay/${id(replayId)}/versions/${id(versionId)}/video-packages',
  '/replay/open',
  '/replay/video-packages/${id(packageId)}/publish',
  '/replay/video-packages/${id(packageId)}/unpublish',
];

describe('REPLAY-RECOVERY-01 — no app source can reach the retired Replay lifecycle', () => {
  const files = sources(ROOT);
  const named = (file: string) => relative(ROOT, file).split(sep).join('/');

  it('scans the whole app source (a sanity floor, so an empty scan cannot pass)', () => {
    expect(files.length).toBeGreaterThan(200);
    for (const must of ['replay-entry/replay-entry-controller.ts', 'replay-player/player-controller.ts', 'runtime-entry/replay-api.ts']) {
      expect(files.map(named)).toContain(must);
    }
  });

  it.each(RETIRED)('nothing names $what', ({ pattern }) => {
    expect(files.filter((file) => pattern.test(code(readFileSync(file, 'utf8')))).map(named)).toEqual([]);
  });

  it('the Replay commands the app issues are exactly the open act and the established video save and share', () => {
    const posts = files.flatMap((file) => {
      const text = code(readFileSync(file, 'utf8'));
      return [...text.matchAll(/exchange\(\s*'POST'\s*,\s*[`'"](\/replay[^`'"]*)[`'"]/gu)].map((match) => match[1]);
    });
    expect(posts.length).toBeGreaterThan(0);
    expect([...new Set(posts)].sort()).toEqual([...REPLAY_POSTS].sort());
  });
});
