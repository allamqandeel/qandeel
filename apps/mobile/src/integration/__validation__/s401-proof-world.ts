/**
 * S4-01 — the Shared World device-proof world. VALIDATION ONLY.
 *
 * The VPORT-01 proof world's in-memory identity and scripted network (reused, not copied), completed with exactly what a
 * signed-in reader's production API always answers and the S4 journeys reach:
 *
 *   - `/account/identity`, `/account/public-id` and `/account/privacy` — every signed-in account has a Name, a Login ID,
 *     a verified Email (W1B-01 / W3-MEGA-A), an auto-generated Public ID (W3-02, migration 0125 backfilled every account)
 *     and a Privacy & Data state (W3-MEGA-S: nothing requested). General Settings draws its Account & Identity group —
 *     where the Shared ID row lives (P1 §8.1) — and its Privacy & Data group — where the S4-03 former-member row lives —
 *     from these reads. The values come from the test-only `__fixtures__/s401-account-identity.ts`, so this harness
 *     carries no Email default (T-12 Phase M);
 *   - `/shared/*` — an in-memory stand-in answering as migrations 0138–0140 and `apps/api/src/shared-world` do: the
 *     Shared ID provisioned on its first read and regenerated to a new value; SUBMITTED for every well-formed Shared ID
 *     (it names nobody), INVALID_SHARED_ID only for a malformed one; acceptance births exactly one World with exactly the
 *     two humans; decline creates nothing; entry is ALLOW only for a current member and one neutral UNAVAILABLE otherwise.
 *
 * The pre-authority seam (Journey C): an entry into the World `seed()` made is HELD before its ALLOW answer until
 * `allow()` releases it — deterministic, never a timed delay — so the device proof observes the neutral pre-authority shell
 * for as long as it asserts, then releases authority explicitly. Each `allow()` releases the entries held at that moment;
 * the next entry is held again. A non-member's UNAVAILABLE and every other World's ALLOW answer at once.
 *
 * S4-02 — the Shared conversation, answered as migration 0139 and `apps/api/src/shared-world` do:
 *
 *   - `converse()` seeds one World (entered at once, never held) whose history holds another person's words, ANDEEL's
 *     reply and the reader's own words; ordinary sending is open;
 *   - `/materials` answers the entry verdict first, then the visible material with server-owned attribution and
 *     deletability; a revoked membership answers one neutral UNAVAILABLE;
 *   - `/messages` commits the reader's words once per command and answers ANDEEL's reply from the VALIDATION-ONLY
 *     deterministic reply below — the deterministic provider seam of this proof, reachable only in the proof build;
 *   - `/delete` removes the reader's own words only;
 *   - `peer()` lets the other person speak, so the reader's explicit refresh can be proved to show it — never a timer.
 *
 * S4-03 — the Shared lifecycle, answered as migration 0140 does (the unanimity, staleness, cross-World and concurrency
 * semantics themselves are the real-PostgreSQL verifier's; this stand-in answers what the reader's screens read):
 *
 *   - `lifecycle()` seeds a World of the reader and one other person, with governance and history sharing open;
 *   - `history()` seeds a World of three — the reader, the other person and a NEWCOMER who joined after the reader's
 *     earlier words — in which the reader themselves joined after the other person's earliest words: those stay hidden
 *     from the reader (FROM_JOIN_FORWARD) until `grant()` stands in for the other person's approved package;
 *   - `/manage` answers only a current member of a live World: the committed settings, the members (opaque handles), the
 *     CURRENT proposals that wait on the reader, and the requests to share the reader's own words; a proposal is never an
 *     approval; `peerApprove()` stands in for every other required member approving (the frozen unanimity rule, so the
 *     reader's own approval is the one that completes it on the device);
 *   - `/leave` ends the reader's membership at once; `/history-shares` offer exactly the reader-visible human words the
 *     grantee cannot see, one by one, and grant on the authors' approval; an ended World is answered only by
 *     `/shared/closed/:worldId` to the members at closure, read-only, re-checked for availability — `peerDelete()`
 *     stands in for the other person deleting their own words after the end;
 *   - `/own-material` lists the reader's own words in Worlds they no longer belong to, and nothing else.
 *
 * S5-01 — the Public World, answered as migration 0142 and `apps/api/src/public-world` do:
 *
 *   - `/public/entry` — the entry verdict, HELD before its ALLOW answer until `publicAllow()` releases it (the same
 *     deterministic seam as Journey C), so the device proof observes the neutral pre-authority shell for as long as it
 *     asserts; every entry is held again, because a previous ALLOW is never authority;
 *   - `/public/display` — the reader's Public display MODE (PSEUDONYM by default, rendering the account's CURRENT Public
 *     ID; REAL_NAME rendering the account's CURRENT Name); a PUT carries the mode and nothing else.
 *
 * S5-02 — Public authoring, answered as migration 0143 and `apps/api/src/public-world/public-authoring.*` do, for the
 * publisher-facing journey on ONE device: one Draft at a time from the reader's own EXISTING (synthetic) words; the
 * package's one rightsholder is the reader, so the reader's own approval completes it and READY_FOR_REVIEW is reached
 * (never anything public). Multi-human authority — other rightsholders, members who are not, withdrawal under races — is
 * the real-PostgreSQL verifier's (database/verify-migration-0143.mjs), not this fixture's.
 *
 * S5-04 — the dependent discussion, `@qandeel` and the Public Activity item, answered as migration 0147 and
 * `apps/api/src/public-world/public-discussion.*` / `public-activity.producer.ts` / `apps/api/src/activity` do, only after
 * `publicSeed()` (every earlier leg meets exactly the answers it met before):
 *
 *   - `/public/field/experiences/:id/discussion` — the posts of a fixture Experience in ordinal order, at most 100 per page,
 *     one visible depth (a reply to a reply joins its root), Public display only, idempotent per command. The reader may
 *     contribute HERE because this proof world stands in for an entitled reader; the production entitlement seam (0147,
 *     NOT_EVALUATED) is untouched and nothing here reaches it;
 *   - `@qandeel` — the standalone, case-insensitive token (0147's detector, mirrored) invokes at most ONE Public ANDEEL
 *     response per post, answered from the VALIDATION-ONLY deterministic provider seam below (no provider exists until
 *     Stage 8A);
 *   - `peerReply()` — a synthetic other person replies to the reader's latest own post, and the Public producer's
 *     REPLY_TO_OWN_POST item (Class 3, PUBLIC, never naming who acted) appears in `/activity/*`; opening it revalidates
 *     and answers `PUBLIC_WORLD` Direct Entry into the DISCUSSION of exactly that Experience, or UNAVAILABLE with no
 *     fallback when it is no longer served.
 *
 * SHARED-VIS-01 — the Shared World's Living Analysis field, answered as migration 0148 and `apps/api/src/shared-world` do,
 * only after `sharedField()` (every earlier leg meets exactly the answers it met before — an empty field):
 *
 *   - `sharedField()` seeds two Worlds of the reader from the SYNTHETIC fixture `shared-vis-proof-field.ts`: their lines
 *     and the places a VALIDATION-ONLY reading of them produced (no provider exists until Stage 8A);
 *   - `/shared/worlds/:id/field` answers a current member only, with every place whose EVERY source line exists and is
 *     visible to the reader; `/field/places/:id` answers one such place with its exact sources, or one neutral ABSENT. A
 *     deletion of the reader's own line removes every place read from it at once.
 *
 * S8A-04 CP3-C — the reader's permissions for their own knowledge in a Shared World, answered by the stand-in
 * `s8a04-proof-permissions.ts` as `apps/api/src/shared-world/shared-world-permissions.*` and migration 0177 do, only after
 * `knowledge('seed')` (every earlier leg meets exactly the answers it met before — no permission at all):
 *
 *   - `knowledge('seed')` seeds one named World of the reader and the other person, a short conversation, and the reader's
 *     own items in it: one open private request, one allowed, one declined, two ended (left, forgotten);
 *   - `knowledge('grow')` — the newcomer joins every such World, so what the reader allowed waits for their reconfirmation;
 *   - `knowledge('correct')` — what the reader allowed ends because they corrected it.
 *
 * Every Name, Login ID, Email, Public ID and conversation line here is SYNTHETIC test text, never Product copy and never
 * a real account.
 */
import type { ChromeLanguage } from '../../orientation-chrome';
import type { MobilePublicConfig, RuntimeHttpFetch, SupabaseAuthPort } from '../../runtime-entry';
import { S401_ACCOUNT_IDENTITY, S401_ACCOUNT_PUBLIC_ID } from '../__fixtures__/s401-account-identity';
import { FIXTURE_OWN_EXPERIENCE_ID, fixtureEntry, fixtureExperience, fixtureField, fixtureSearch } from './s503b-visual-field';
import { SHARED_VIS_WORLD_A, SHARED_VIS_WORLD_B, pick, type SharedVisFixtureWorld } from './shared-vis-proof-field';
import type { ProofContinuity } from './proof-continuity';
import { createVport01ProofWorld } from './vport01-proof-world';
import { createS601ProofIntroductions } from './s601-proof-introductions';
import { createS604ProofProposals } from './s604-proof-proposals';
import { createS605ProofIntroductionWorld } from './s605-proof-introduction-world';
import { createS606ProofIntroductionSharing } from './s606-proof-introduction-sharing';
import { createS607ProofEnrollment, type S607ProofAction } from './s607-proof-enrollment';
import { createS8a04ProofPermissions } from './s8a04-proof-permissions';
import { createS805ProofCompose } from './s805-proof-compose';

/** SYNTHETIC Names — validation fixtures, never Product copy. */
/** S5-02: the reader's own SYNTHETIC earlier words offered as existing material — a validation fixture, never Product copy. */
const OWN_WORDS = { ar: 'كلام القارئ الاختباري السابق', en: 'The fixture reader earlier words' };
const INVITER = { ar: 'هدير الاختبار', en: 'Fixture Hadir' };
const SELF = { ar: 'القارئ الاختبار', en: 'Fixture Reader' };
const NEWCOMER = { ar: 'رنا الاختبار', en: 'Fixture Rana' };
const GUEST = { ar: 'ضيف الاختبار', en: 'Fixture Guest' };
export const S401_PROOF_SHARED_IDS = Object.freeze(['K7QM-4XWD-P9TR', 'AB12-CD34-EF56', 'MN78-PQ90-RS12']);
const COMPACT = /^[0-9A-HJKMNP-TV-Z]{12}$/u;

/** S4-02 — SYNTHETIC conversation lines and the deterministic ANDEEL reply of this proof. Validation text, not copy. */
export const S402_PROOF_LINES = Object.freeze({
  peerOpening: 'Fixture hello from the other side',
  andeelOpening: 'Fixture ANDEEL line',
  mine: 'Fixture words of mine',
  peerLater: 'Fixture peer words after refresh',
  reply: { ar: 'رد اختباري ثابت من قنديل', en: 'Fixture deterministic ANDEEL reply' },
});

/** S4-03 — SYNTHETIC lines of the lifecycle proof. Validation text, not copy. */
export const S403_PROOF_LINES = Object.freeze({
  leftBehind: 'Fixture words I leave behind',
  hiddenEarlier: 'Fixture words from before I joined',
  mineBeforeNewcomer: 'Fixture words before Rana joined',
  peerToDelete: 'Fixture peer words deleted after the end',
});

/** S8A-04 CP3-C — the SYNTHETIC World and lines of the permissions proof. Validation text, not copy. */
export const S8A04_PROOF_LINES = Object.freeze({
  world: { ar: 'رحلة الصيف الاختبارية', en: 'Fixture summer trip' },
  peer: { ar: 'نسافر بالقطار ولا بالطيارة؟', en: 'Train or plane for the trip?' },
  andeel: { ar: 'رد اختباري ثابت من قنديل عن الرحلة', en: 'Fixture deterministic ANDEEL reply about the trip' },
});

/** S5-04 — SYNTHETIC discussion lines, the other person's Public display and the Activity body. Validation text, not copy. */
export const S504_PROOF_LINES = Object.freeze({
  peerPublicId: 's504.proof.peer',
  peerReply: { ar: 'رد اختباري من شخص آخر على مشاركتك', en: 'Fixture reply from another person' },
  andeel: { ar: 'رد اختباري ثابت من قنديل في النقاش العام', en: 'Fixture deterministic Public ANDEEL response' },
  activity: { ar: 'عنصر نشاط اختباري: رد على مشاركتك', en: 'Fixture Activity item: a reply to your post' },
});
/** 0147's `invokes_andeel_v1`, mirrored: the standalone token, case-insensitive; `@qandeel.com` is an address. */
const INVOKES_ANDEEL = /(^|[^\p{L}\p{N}_@.])@qandeel($|[^\p{L}\p{N}_@.]|\.($|[^\p{L}\p{N}_@]))/iu;

interface ProofPublicPost {
  id: string;
  experienceId: string;
  threadRootId: string;
  /** S8A-05 CP4 (0182): the exact post a reply answers. */
  replyToPostId: string | null;
  ordinal: number;
  author: 'SELF' | 'PEER';
  /** E-2: the other author's fictional Public ID (null: the S5-04 peer). */
  label: string | null;
  text: string;
  postedAt: string;
  commandId: string | null;
  invoked: boolean;
  response: { text: string; respondedAt: string } | null;
}
interface ProofActivityItem {
  item: {
    id: string; category: 'PUBLIC'; speaker: 'PRODUCT'; at: string; context: null; body: { ar: string; en: string }; secondary: null;
    attention: 'NEW' | 'SEEN' | 'OPENED'; actionable: false; waiting: false; stale: false; muted: false; mark: boolean; entry: 'AVAILABLE';
  };
  experienceId: string;
}

type Person = 'SELF' | 'PEER' | 'NEWCOMER' | 'GUEST';
export type S401ProofPerson = Person;
type Bilingual = { readonly ar: string; readonly en: string };

/** COSMOS-FINAL-01 E-2 acceptance build: every option is absent in every earlier leg, which then meets this world unchanged. */
export interface S401ProofWorldOptions {
  /** SYNTHETIC Names that replace the fixture Names (the reader's too). */
  readonly names?: Partial<Record<Person, Bilingual>>;
  /** false: the Public World entry answers ALLOW at once instead of waiting for `publicAllow()`. */
  readonly publicHeld?: boolean;
  /** The deterministic ANDEEL line that answers each Shared message the reader sends. */
  readonly sharedReply?: Bilingual;
}
/** E-2: one SYNTHETIC Shared World — its people, its conversation (oldest first) and the field places read from it. */
export interface S401SeedWorld {
  readonly name: string;
  readonly people: readonly Person[];
  readonly lines: readonly { readonly speaker: Person | 'QANDEEL'; readonly text: string }[];
  readonly places: readonly {
    readonly meaning: string; readonly region: string; readonly themes: readonly [string, string]; readonly x: number; readonly y: number;
    /** Indices into `lines`: the place is served only while every one of them is visible to the reader. */
    readonly sources: readonly number[];
  }[];
}
/** E-2: one SYNTHETIC discussion post. `by` is a fictional Public ID (null: the reader); `replyTo` indexes an earlier entry. */
export interface S401SeedPost { readonly by: string | null; readonly text: string; readonly replyTo: number | null }
interface ProofMaterial {
  materialId: string;
  producer: 'SELF' | 'HUMAN' | 'QANDEEL';
  text: string;
  establishedAt: string;
  /** Who among the World's people may see it now (the reader is 'SELF'). */
  visibleTo: Person[];
  author: Person | null;
}
interface ProofWorld {
  worldId: string;
  current: boolean;
  people: Person[];
  name: string | null;
  description: string | null;
  topic: string | null;
  ended: boolean;
  entitled: boolean;
}
/** SHARED-VIS-01: one fixture place — its meaning, themes, region, World-local place and exact source lines. */
interface ProofPlace {
  placeId: string;
  worldId: string;
  meaning: string;
  region: string;
  primary: string[];
  secondary: string[];
  x: number;
  y: number;
  sources: string[];
}
interface ProofProposal {
  proposalId: string;
  worldId: string;
  kind: 'SETTINGS' | 'REMOVAL' | 'END';
  settings: { name: string | null; description: string | null; topic: string | null } | null;
  target: Person | null;
  self: boolean;
  others: boolean;
  committed: boolean;
}
interface ProofPackage { packageId: string; worldId: string; grantee: Person; materialIds: string[]; self: boolean; others: boolean; granted: boolean }

export interface S401ProofWorld {
  readonly config: MobilePublicConfig;
  readonly auth: SupabaseAuthPort;
  readonly fetch: RuntimeHttpFetch;
  /** R3 WP3: the scripted conversation this world opens in. */
  readonly continuity: ProofContinuity;
  /** Another person (synthetic) invites the reader. */
  arrive(): void;
  /** The reader already shares one World, whose entries are held before ALLOW until `allow()`. */
  seed(): void;
  /** Releases the entries held at this moment (each is then answered as the membership stands). */
  allow(): void;
  /** The reader's membership ends. */
  revoke(): void;
  /** S4-02: the reader shares one World with a conversation already in it; it is entered at once. */
  converse(): void;
  /** S4-02: the other person speaks in every conversation World. */
  peer(): void;
  /** S4-03: a World of the reader and one other person, governance and history sharing open. */
  lifecycle(): void;
  /** S4-03: every other required member approves every pending proposal and package. */
  peerApprove(): void;
  /** S4-03: a World of three in which the reader joined late and a newcomer joined after the reader's words. */
  history(): void;
  /** S4-03: the other person's approved package makes their earlier words visible to the reader. */
  grant(): void;
  /** S4-03: the other person deletes their own words (after the World ended). */
  peerDelete(): void;
  /** S5-01: releases the Public World entries held at this moment (each answers ALLOW). */
  publicAllow(): void;
  /** S5-03B: the Public field answers from the SYNTHETIC visual-review fixture (`s503b-visual-field.ts`). */
  publicSeed(): void;
  /** COSMOS-FINAL-01 coverage: the Public field is served and answers no Experience at all (its empty state). */
  publicSeedEmpty(): void;
  /** S6-01: the Introductions preparation opens with the N, K or C synthetic scenario, or its gates close. */
  introductions(action: 'seed-new' | 'seed-known' | 'seed-mixed' | 'seed-portrait' | 'close'): void;
  /** S6-04: four SYNTHETIC private proposals delivered to the reader (`s604-proof-proposals.ts`). */
  proposals(): void;
  /** S6-05: the SYNTHETIC Mutual Match and Introduction Worlds (`s605-proof-introduction-world.ts`). */
  introductionWorld(action: 'seed-match' | 'peer-end' | 'offline'): void;
  /** S6-06: the SYNTHETIC shares, photo stages, display name, SUCCESS and resume (`s606-proof-introduction-sharing.ts`). */
  introductionSharing(action: 'seed-sharing' | 'sharing-closed' | 'sharing-open' | 'sharing-more' | 'sharing-success' | 'sharing-complete'): void;
  /** S6-07: the governed enrollment step and the three consents (`s607-proof-enrollment.ts`). */
  introductionEnrollment(action: S607ProofAction): void;
  /** S5-03C smoke: the synthetic other side accepts every relation the reader requested. */
  relationAccept(): void;
  /** S5-04 smoke: a synthetic other person replies to the reader's latest own post; its Public Activity item appears. */
  peerReply(): void;
  /** SHARED-VIS-01: two Worlds of the reader with their places, from the SYNTHETIC fixture `shared-vis-proof-field.ts`. */
  sharedField(): void;
  /** S8A-04 CP3-C: the reader's own permissions in a seeded World; a newcomer joins it; what they allowed is corrected. */
  knowledge(action: 'seed' | 'grow' | 'correct'): void;
  /** S8A-05 CP1: «Write your topic» answers (one SYNTHETIC draft), and four fixture Experiences carry human titles. */
  topics(): void;
  /** E-2: one SYNTHETIC Shared World with its conversation and field places; returns its id. */
  seedSharedWorld(fixture: S401SeedWorld): string;
  /** E-2: SYNTHETIC posts, comments and replies in a served fixture Experience's discussion. */
  seedDiscussion(experienceId: string, entries: readonly S401SeedPost[]): void;
}

export function createS401ProofWorld(language: ChromeLanguage, options: S401ProofWorldOptions = {}): S401ProofWorld {
  const base = createVport01ProofWorld(language);
  // S6-01: answers nothing until a scenario is seeded, so every earlier leg meets the proof world exactly as before.
  const introductions = createS601ProofIntroductions(language);
  // S6-04: answers nothing until seeded, likewise.
  const privateProposals = createS604ProofProposals();
  // S6-05: answers nothing until seeded, likewise.
  // Its acceptance, END and first live read answer after a moment, so their transient states can be photographed.
  const introductionWorld = createS605ProofIntroductionWorld(language, { delayMs: 2500 });
  // S6-06: answers nothing until seeded, likewise.
  const introductionSharing = createS606ProofIntroductionSharing(language);
  // S6-07: answers nothing until seeded, likewise.
  const introductionEnrollment = createS607ProofEnrollment();
  const held = new Set<string>();
  let releases: (() => void)[] = [];
  // S5-01: the held Public World entries, and the reader's Public display mode.
  let publicReleases: (() => void)[] = [];
  let publicMode: 'PSEUDONYM' | 'REAL_NAME' = 'PSEUDONYM';
  // S5-03B: off until public/seed, so every earlier leg meets the field exactly as before.
  let publicField = false;
  // COSMOS-FINAL-01 coverage: after public/seed-empty the served field holds no Experience.
  let publicEmpty = false;
  // S5-03C smoke: explicit relations the reader requested from their own fixture Experience (and their synthetic acceptance).
  let relations: { relationId: string; own: string; other: string; state: 'REQUEST_SENT' | 'ACTIVE' }[] = [];
  // S5-04 smoke: every fixture Experience's discussion posts, and the reader's Public Activity items (newest first).
  const posts: ProofPublicPost[] = [];
  const activityItems: ProofActivityItem[] = [];
  const settledStrip = new Set<string>();
  // S5-02: the reader's Drafts — the chosen source, the reader's own approval, the lifecycle (never past READY_FOR_REVIEW).
  const drafts: { experienceId: string; manifestId: string | null; lifecycle: 'DRAFT' | 'READY_FOR_REVIEW'; approval: 'MISSING' | 'EFFECTIVE' | 'WITHDRAWN' }[] = [];
  const ownSourceId = '54020000-0000-4000-8000-000000000001';
  let next = 1;
  const uuid = () => `5401${String(next++).padStart(4, '0')}-0000-4000-8000-000000000000`;
  let issued = -1;
  const invitations: { invitationId: string }[] = [];
  const worlds: ProofWorld[] = [];
  const nameIn = (person: Person, fixture: Bilingual) => options.names?.[person]?.[language] ?? fixture[language];
  const nameOf = (person: Person) => (person === 'SELF' ? nameIn('SELF', SELF) : person === 'PEER' ? nameIn('PEER', INVITER)
    : person === 'NEWCOMER' ? nameIn('NEWCOMER', NEWCOMER) : nameIn('GUEST', GUEST));
  const membersOf = (world: ProofWorld) => world.people.map((person) => ({ name: nameOf(person), self: person === 'SELF' }));
  const handleOf = (world: ProofWorld, person: Person) => `5403000${['SELF', 'PEER', 'NEWCOMER', 'GUEST'].indexOf(person)}-0000-4000-8000-${world.worldId.slice(0, 8)}0000`;
  const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  // S4-02: each conversation World's material, oldest first; and each committed send command's material.
  const threads = new Map<string, ProofMaterial[]>();
  const sent = new Map<string, string>();
  // S4-03: proposals and history packages.
  const proposals: ProofProposal[] = [];
  // SHARED-VIS-01: the fixture places, off until sharedField().
  const places: ProofPlace[] = [];
  const packages: ProofPackage[] = [];
  let clock = 0;
  const at = () => new Date(Date.UTC(2026, 9, 5, 10, 0, clock++)).toISOString();
  const worldOf = (worldId: string) => worlds.find((w) => w.worldId === worldId);
  const say = (worldId: string, producer: ProofMaterial['producer'], text: string, author: Person | null = producer === 'SELF' ? 'SELF' : producer === 'HUMAN' ? 'PEER' : null,
    visibleTo?: Person[]): ProofMaterial => {
    const line: ProofMaterial = { materialId: uuid(), producer, text, establishedAt: at(), author, visibleTo: visibleTo ?? [...(worldOf(worldId)?.people ?? ['SELF', 'PEER'])] };
    threads.get(worldId)?.push(line);
    return line;
  };
  const live = (world: ProofWorld | undefined): world is ProofWorld => world !== undefined && world.current && !world.ended;
  const isCurrent = (worldId: string) => worldId !== '' && live(worldOf(worldId));
  const view = (line: ProofMaterial) => ({
    materialId: line.materialId, producer: line.producer, authorName: line.producer === 'HUMAN' && line.author !== null ? nameOf(line.author) : null,
    text: line.text, establishedAt: line.establishedAt, canDelete: line.producer === 'SELF',
  });
  const readerSees = (worldId: string) => (threads.get(worldId) ?? []).filter((line) => line.visibleTo.includes('SELF'));
  // S8A-04 CP3-C: answers nothing until knowledge('seed'), so every earlier leg meets the proof world exactly as before.
  const knowledgeWorlds: string[] = [];
  const permissions = createS8a04ProofPermissions(language, {
    others: (worldId) => { const w = worldOf(worldId); return live(w) ? w.people.filter((person) => person !== 'SELF') : null; },
    nameOf: (key) => nameOf(key as Person),
  }, uuid);

  function commit(proposal: ProofProposal): void {
    const world = worldOf(proposal.worldId);
    if (world === undefined || proposal.committed) return;
    proposal.committed = true;
    if (proposal.kind === 'SETTINGS' && proposal.settings !== null) Object.assign(world, proposal.settings);
    if (proposal.kind === 'REMOVAL' && proposal.target !== null) world.people = world.people.filter((p) => p !== proposal.target);
    if (proposal.kind === 'END') {
      world.ended = true;
      world.entitled = world.current;
    }
  }
  function grantIfComplete(pack: ProofPackage): void {
    const authors = new Set((threads.get(pack.worldId) ?? []).filter((m) => pack.materialIds.includes(m.materialId)).map((m) => m.author));
    if ((authors.has('SELF') && !pack.self) || ((authors.has('PEER') || authors.has('NEWCOMER') || authors.has('GUEST')) && !pack.others)) return;
    pack.granted = true;
    for (const line of threads.get(pack.worldId) ?? []) if (pack.materialIds.includes(line.materialId) && !line.visibleTo.includes(pack.grantee)) line.visibleTo.push(pack.grantee);
  }

  async function lifecycleRoutes(path: string, method: string, body: Record<string, unknown> | undefined) {
    const manage = /^\/shared\/worlds\/([0-9a-f-]+)\/manage$/u.exec(path);
    if (manage !== null && method === 'GET') {
      const world = worldOf(manage[1]);
      if (!live(world)) return json(200, { outcome: 'UNAVAILABLE' });
      const lines = threads.get(world.worldId) ?? [];
      return json(200, {
        outcome: 'ALLOW',
        capabilities: { governance: true, history: true },
        settings: { name: world.name, description: world.description, topic: world.topic },
        members: world.people.map((person) => ({ handle: handleOf(world, person), name: nameOf(person), self: person === 'SELF' })),
        proposals: proposals.filter((p) => p.worldId === world.worldId && !p.committed && p.target !== 'SELF').map((p) => {
          // The reader proposed every proof proposal; the neutral progress counts approvals, never names them.
          const required = world.people.filter((person) => person !== p.target).length;
          return {
            proposalId: p.proposalId, kind: p.kind, proposer: { name: null, self: true }, targetName: p.target === null ? null : nameOf(p.target), settings: p.settings,
            approvedBySelf: p.self, progress: { approved: (p.self ? 1 : 0) + (p.others ? required - 1 : 0), required },
          };
        }),
        historyRequests: packages.filter((k) => k.worldId === world.worldId && !k.granted).flatMap((k) => {
          const mine = lines.filter((m) => k.materialIds.includes(m.materialId) && m.author === 'SELF');
          return mine.length === 0 ? [] : [{ packageId: k.packageId, granteeName: nameOf(k.grantee), approvedBySelf: k.self,
            items: mine.map((m) => ({ materialId: m.materialId, text: m.text, establishedAt: m.establishedAt })) }];
        }),
      });
    }
    const leave = /^\/shared\/worlds\/([0-9a-f-]+)\/leave$/u.exec(path);
    if (leave !== null && method === 'POST') {
      const world = worldOf(leave[1]);
      if (!live(world)) return json(200, { outcome: 'UNAVAILABLE' });
      world.current = false;
      return json(200, { outcome: 'LEFT' });
    }
    const propose = /^\/shared\/worlds\/([0-9a-f-]+)\/proposals\/(settings|removal|end)$/u.exec(path);
    if (propose !== null && method === 'POST') {
      const world = worldOf(propose[1]);
      if (!live(world)) return json(200, { outcome: 'UNAVAILABLE' });
      const clean = (value: unknown) => (typeof value === 'string' && value.trim().length > 0 ? value.trim() : null);
      if (propose[2] === 'settings') {
        const settings = { name: clean(body?.name), description: clean(body?.description), topic: clean(body?.topic) };
        if (settings.name === world.name && settings.description === world.description && settings.topic === world.topic) return json(200, { outcome: 'UNCHANGED' });
        proposals.push({ proposalId: uuid(), worldId: world.worldId, kind: 'SETTINGS', settings, target: null, self: false, others: false, committed: false });
      } else if (propose[2] === 'removal') {
        const target = world.people.find((person) => person !== 'SELF' && handleOf(world, person) === body?.memberHandle);
        if (target === undefined) return json(200, { outcome: 'UNAVAILABLE' });
        proposals.push({ proposalId: uuid(), worldId: world.worldId, kind: 'REMOVAL', settings: null, target, self: false, others: false, committed: false });
      } else {
        proposals.push({ proposalId: uuid(), worldId: world.worldId, kind: 'END', settings: null, target: null, self: false, others: false, committed: false });
      }
      return json(200, { outcome: 'PROPOSED' });
    }
    const approve = /^\/shared\/worlds\/([0-9a-f-]+)\/proposals\/([0-9a-f-]+)\/approve$/u.exec(path);
    if (approve !== null && method === 'POST') {
      const world = worldOf(approve[1]);
      const proposal = proposals.find((p) => p.proposalId === approve[2] && p.worldId === approve[1]);
      if (!live(world) || proposal === undefined) return json(200, { outcome: 'UNAVAILABLE' });
      proposal.self = true;
      // The unanimity rule: every other required member (the removal target excepted) must have approved too.
      const othersRequired = world.people.some((person) => person !== 'SELF' && person !== proposal.target);
      if (!othersRequired || proposal.others) commit(proposal);
      return json(200, { outcome: proposal.committed ? 'COMMITTED' : 'APPROVED' });
    }
    const candidates = /^\/shared\/worlds\/([0-9a-f-]+)\/history-shares\/candidates\/([0-9a-f-]+)$/u.exec(path);
    if (candidates !== null && method === 'GET') {
      const world = worldOf(candidates[1]);
      if (!live(world)) return json(200, { outcome: 'UNAVAILABLE' });
      const grantee = world.people.find((person) => person !== 'SELF' && handleOf(world, person) === candidates[2]);
      const offered = grantee === undefined ? [] : readerSees(world.worldId).filter((m) => m.producer !== 'QANDEEL' && !m.visibleTo.includes(grantee));
      return json(200, { outcome: 'ALLOW', hasOlder: false, candidates: offered.map((m) => ({
        materialId: m.materialId, self: m.author === 'SELF', authorName: m.author === 'SELF' || m.author === null ? null : nameOf(m.author), text: m.text, establishedAt: m.establishedAt,
      })) });
    }
    const share = /^\/shared\/worlds\/([0-9a-f-]+)\/history-shares$/u.exec(path);
    if (share !== null && method === 'POST') {
      const world = worldOf(share[1]);
      if (!live(world)) return json(200, { outcome: 'UNAVAILABLE' });
      const grantee = world.people.find((person) => person !== 'SELF' && handleOf(world, person) === body?.memberHandle);
      const ids = Array.isArray(body?.materialIds) ? (body.materialIds as string[]) : [];
      if (grantee === undefined || ids.length === 0) return json(200, { outcome: 'UNAVAILABLE' });
      packages.push({ packageId: uuid(), worldId: world.worldId, grantee, materialIds: ids, self: false, others: false, granted: false });
      return json(200, { outcome: 'PROPOSED' });
    }
    const shareApprove = /^\/shared\/worlds\/([0-9a-f-]+)\/history-shares\/([0-9a-f-]+)\/approve$/u.exec(path);
    if (shareApprove !== null && method === 'POST') {
      const pack = packages.find((k) => k.packageId === shareApprove[2] && k.worldId === shareApprove[1]);
      if (!live(worldOf(shareApprove[1])) || pack === undefined) return json(200, { outcome: 'UNAVAILABLE' });
      pack.self = true;
      grantIfComplete(pack);
      return json(200, { outcome: pack.granted ? 'GRANTED' : 'APPROVED' });
    }
    const closed = /^\/shared\/closed\/([0-9a-f-]+)$/u.exec(path);
    if (closed !== null && method === 'GET') {
      const world = worldOf(closed[1]);
      if (world === undefined || !world.ended || !world.entitled) return json(200, { outcome: 'UNAVAILABLE' });
      return json(200, { outcome: 'ALLOW', world: { worldId: world.worldId, name: world.name, members: membersOf(world) },
        materials: readerSees(world.worldId).map((line) => {
          const { materialId, producer, authorName, text, establishedAt } = view(line);
          return { materialId, producer, authorName, text, establishedAt };
        }), hasOlder: false });
    }
    // No proof package waits on a former member's authority (the device legs prove the reader's own former words).
    if (path === '/shared/own-material/history-shares' && method === 'GET') return json(200, { requests: [] });
    if (path === '/shared/own-material' && method === 'GET') {
      const mine = worlds.filter((w) => !w.current || w.ended).flatMap((w) => (threads.get(w.worldId) ?? []).filter((m) => m.author === 'SELF')
        .map((m) => ({ materialId: m.materialId, worldId: w.worldId, text: m.text, establishedAt: m.establishedAt })));
      return json(200, { materials: mine.reverse(), hasOlder: false });
    }
    const ownDelete = /^\/shared\/own-material\/([0-9a-f-]+)\/([0-9a-f-]+)\/delete$/u.exec(path);
    if (ownDelete !== null && method === 'POST') {
      const lines = threads.get(ownDelete[1]);
      const index = lines?.findIndex((line) => line.materialId === ownDelete[2] && line.author === 'SELF') ?? -1;
      if (lines === undefined || index < 0) return json(200, { outcome: 'UNAVAILABLE' });
      lines.splice(index, 1);
      return json(200, { outcome: 'DELETED' });
    }
    return null;
  }

  async function conversation(path: string, method: string, body: Record<string, unknown> | undefined) {
    const read = /^\/shared\/worlds\/([0-9a-f-]+)\/materials$/u.exec(path);
    if (read !== null && method === 'GET') {
      // Every current World answers ALLOW (a World born in an S4-01 journey simply has no conversation yet).
      if (!isCurrent(read[1])) return json(200, { outcome: 'UNAVAILABLE' });
      return json(200, { outcome: 'ALLOW', conversation: true, materials: readerSees(read[1]).map(view), hasOlder: false });
    }
    const message = /^\/shared\/worlds\/([0-9a-f-]+)\/messages$/u.exec(path);
    if (message !== null && method === 'POST') {
      const worldId = message[1];
      if (!isCurrent(worldId)) return json(200, { outcome: 'UNAVAILABLE' });
      if (!threads.has(worldId)) threads.set(worldId, []);
      const commandId = typeof body?.commandId === 'string' ? body.commandId : '';
      const content = typeof body?.content === 'string' ? body.content : '';
      const already = sent.get(commandId);
      if (already !== undefined) return json(200, { outcome: 'COMMITTED', materialId: already, andeel: 'COMMITTED' });
      const mine = say(worldId, 'SELF', content);
      sent.set(commandId, mine.materialId);
      // VALIDATION-ONLY deterministic provider seam: one fixed reply per human command.
      say(worldId, 'QANDEEL', options.sharedReply?.[language] ?? S402_PROOF_LINES.reply[language]);
      return json(200, { outcome: 'COMMITTED', materialId: mine.materialId, andeel: 'COMMITTED' });
    }
    const removal = /^\/shared\/worlds\/([0-9a-f-]+)\/materials\/([0-9a-f-]+)\/delete$/u.exec(path);
    if (removal !== null && method === 'POST') {
      const lines = threads.get(removal[1]);
      const index = lines?.findIndex((line) => line.materialId === removal[2] && line.producer === 'SELF') ?? -1;
      if (lines === undefined || index < 0) return json(200, { outcome: 'UNAVAILABLE' });
      lines.splice(index, 1);
      return json(200, { outcome: 'DELETED' });
    }
    return null;
  }
  const wellFormed = (value: string) => COMPACT.test(value.toUpperCase().replace(/[\s-]/gu, '').replace(/O/gu, '0').replace(/[IL]/gu, '1'));

  /** SHARED-VIS-01: a place is served only while EVERY line it was read from exists and the reader may see it (D3, D4). */
  const servedPlaces = (worldId: string) => {
    const seen = new Set(readerSees(worldId).map((line) => line.materialId));
    return places.filter((p) => p.worldId === worldId && p.sources.every((id) => seen.has(id)));
  };
  const placeEntry = (p: ProofPlace) => ({ placeId: p.placeId, x: String(p.x), y: String(p.y), meaning: p.meaning, region: p.region });
  function fieldRoutes(path: string, method: string) {
    if (method !== 'GET') return null;
    const all = /^\/shared\/worlds\/([0-9a-f-]+)\/field$/u.exec(path);
    if (all !== null) {
      if (!isCurrent(all[1])) return json(200, { outcome: 'UNAVAILABLE' });
      return json(200, { outcome: 'ALLOW', places: servedPlaces(all[1]).map(placeEntry) });
    }
    const one = /^\/shared\/worlds\/([0-9a-f-]+)\/field\/places\/([0-9a-f-]+)$/u.exec(path);
    if (one !== null) {
      if (!isCurrent(one[1])) return json(200, { outcome: 'UNAVAILABLE' });
      const p = servedPlaces(one[1]).find((place) => place.placeId === one[2]);
      if (p === undefined) return json(200, { outcome: 'ABSENT' });
      const lines = readerSees(one[1]).filter((line) => p.sources.includes(line.materialId));
      return json(200, { outcome: 'ALLOW', place: { ...placeEntry(p), primaryThemes: p.primary, secondaryThemes: p.secondary, establishedAt: at(),
        sources: lines.map((line) => { const v = view(line); return { materialId: v.materialId, producer: v.producer, authorName: v.authorName, text: v.text, establishedAt: v.establishedAt }; }) } });
    }
    return null;
  }

  async function shared(path: string, method: string, body: Record<string, unknown> | undefined) {
    const permissionAnswer = permissions.routes(path, method, body);
    if (permissionAnswer !== null) return permissionAnswer;
    const fieldAnswer = fieldRoutes(path, method);
    if (fieldAnswer !== null) return fieldAnswer;
    const lifecycleAnswer = await lifecycleRoutes(path, method, body);
    if (lifecycleAnswer !== null) return lifecycleAnswer;
    const answered = await conversation(path, method, body);
    if (answered !== null) return answered;
    if (path === '/shared' && method === 'GET') {
      return json(200, {
        capabilities: { invitation: true, birth: true },
        worlds: worlds.filter(live).map((w) => ({ worldId: w.worldId, name: w.name, members: membersOf(w) })),
        invitations: invitations.map((i) => ({ invitationId: i.invitationId, inviterName: INVITER[language] })),
        closedWorlds: worlds.filter((w) => w.ended && w.entitled).map((w) => ({ worldId: w.worldId, name: w.name, members: membersOf(w) })),
        memberRequests: [],
      });
    }
    if (path === '/shared/identity') {
      if (issued < 0) issued = 0;
      return json(200, { status: 'READY', sharedId: S401_PROOF_SHARED_IDS[issued] });
    }
    if (path === '/shared/identity/regenerate') {
      issued = Math.min(issued + 1, S401_PROOF_SHARED_IDS.length - 1);
      return json(200, { status: 'READY', sharedId: S401_PROOF_SHARED_IDS[issued] });
    }
    if (path === '/shared/invitations') {
      const value = typeof body?.sharedId === 'string' ? body.sharedId : '';
      return json(200, { outcome: wellFormed(value) ? 'SUBMITTED' : 'INVALID_SHARED_ID' });
    }
    const act = /^\/shared\/invitations\/([0-9a-f-]+)\/(accept|decline)$/u.exec(path);
    if (act !== null) {
      const index = invitations.findIndex((i) => i.invitationId === act[1]);
      if (index < 0) return json(200, act[2] === 'accept' ? { outcome: 'NOT_ACCEPTABLE' } : { outcome: 'NOT_DECLINABLE' });
      invitations.splice(index, 1);
      if (act[2] === 'decline') return json(200, { outcome: 'DECLINED' });
      const worldId = uuid();
      worlds.push(newWorld(worldId));
      return json(200, { outcome: 'BORN', worldId });
    }
    const entry = /^\/shared\/worlds\/([0-9a-f-]+)$/u.exec(path);
    if (entry !== null) {
      if (held.has(entry[1]) && isCurrent(entry[1])) {
        await new Promise<void>((resolve) => { releases.push(resolve); });
      }
      const world = worldOf(entry[1]);
      if (!live(world)) return json(200, { outcome: 'UNAVAILABLE' });
      return json(200, { outcome: 'ALLOW', world: { worldId: world.worldId, bornAt: new Date().toISOString(), name: world.name, members: membersOf(world) } });
    }
    return json(404, {});
  }

  function authoring(path: string, method: string) {
    const publisher = { mode: publicMode, label: publicMode === 'REAL_NAME' ? nameOf('SELF') : S401_ACCOUNT_PUBLIC_ID.publicId };
    const draft = (id: string | undefined) => drafts.find((d) => d.experienceId === id);
    const reviewOf = (d: (typeof drafts)[number]) => (d.manifestId === null
      ? { state: 'NO_PACKAGE', lifecycle: d.lifecycle, publisher }
      : { state: 'CURRENT', lifecycle: d.lifecycle, manifestId: d.manifestId, publisher, itemCount: 1, requiredApprovals: 1,
        effectiveApprovals: d.approval === 'EFFECTIVE' ? 1 : 0, ownApproval: d.approval,
        readyAllowed: d.lifecycle === 'DRAFT' && d.approval === 'EFFECTIVE', items: [{ ordinal: 1, kind: 'SOURCE_CONTENT', text: OWN_WORDS[language] }] });
    if (path === '/public/authoring' && method === 'GET') {
      return json(200, { drafts: drafts.map((d) => ({ experienceId: d.experienceId, lifecycle: d.lifecycle, hasPackage: d.manifestId !== null, itemCount: d.manifestId === null ? 0 : 1 })) });
    }
    if (path === '/public/authoring/sources' && method === 'GET') {
      return json(200, { personal: [{ sourceId: ownSourceId, text: OWN_WORDS[language], at: at() }], shared: [] });
    }
    if (path === '/public/authoring/drafts' && method === 'POST') {
      const experienceId = uuid();
      drafts.unshift({ experienceId, manifestId: null, lifecycle: 'DRAFT', approval: 'MISSING' });
      return json(200, { outcome: 'CREATED', experienceId });
    }
    if (path === '/public/authoring/approvals' && method === 'GET') {
      return json(200, { requests: drafts.filter((d) => d.manifestId !== null).map((d) => ({
        manifestId: d.manifestId, state: 'CURRENT', lifecycle: d.lifecycle, publisher, itemCount: 1, ownItemCount: 1, requiredApprovals: 1,
        effectiveApprovals: d.approval === 'EFFECTIVE' ? 1 : 0, ownApproval: d.approval, ownItems: [{ ordinal: 1, text: OWN_WORDS[language] }] })) });
    }
    const drafted = /^\/public\/authoring\/drafts\/([^/]+)\/(package|review|ready)$/u.exec(path);
    if (drafted) {
      const d = draft(drafted[1]);
      if (!d) return drafted[2] === 'review' ? json(200, { state: 'UNAVAILABLE', lifecycle: null, publisher: null }) : json(200, { outcome: 'UNAVAILABLE' });
      if (drafted[2] === 'review' && method === 'GET') return json(200, reviewOf(d));
      if (drafted[2] === 'package' && method === 'POST') {
        if (d.lifecycle !== 'DRAFT') return json(200, { outcome: 'NOT_DRAFT' });
        d.manifestId = uuid();
        d.approval = 'MISSING';
        return json(200, { outcome: 'PREPARED' });
      }
      if (drafted[2] === 'ready' && method === 'POST') {
        if (d.lifecycle === 'READY_FOR_REVIEW') return json(200, { outcome: 'ALREADY_READY' });
        if (d.manifestId === null || d.approval !== 'EFFECTIVE') return json(200, { outcome: 'APPROVALS_INCOMPLETE' });
        d.lifecycle = 'READY_FOR_REVIEW';
        return json(200, { outcome: 'READY_FOR_REVIEW' });
      }
    }
    const decided = /^\/public\/authoring\/approvals\/([^/]+)\/(approve|withdraw)$/u.exec(path);
    if (decided && method === 'POST') {
      const d = drafts.find((x) => x.manifestId === decided[1]);
      if (!d) return json(200, { outcome: 'UNAVAILABLE' });
      if (decided[2] === 'approve') {
        if (d.approval !== 'MISSING') return json(200, { outcome: 'ALREADY_DECIDED' });
        d.approval = 'EFFECTIVE';
        return json(200, { outcome: 'APPROVED' });
      }
      if (d.approval !== 'EFFECTIVE') return json(200, { outcome: 'ALREADY_WITHDRAWN' });
      d.approval = 'WITHDRAWN';
      return json(200, { outcome: 'WITHDRAWN' });
    }
    return json(404, {});
  }

  // S5-04 — the discussion of one fixture Experience (0147 / `PublicDiscussionService`).
  const publicLabel = () => (publicMode === 'REAL_NAME' ? nameOf('SELF') : S401_ACCOUNT_PUBLIC_ID.publicId);
  // S8A-05 CP1: answers nothing until public/topics, so every earlier leg meets the proof world exactly as before.
  const compose = createS805ProofCompose(() => ({ mode: publicMode, label: publicLabel() }));
  const discussionOf = (experienceId: string) => posts.filter((p) => p.experienceId === experienceId).sort((a, b) => a.ordinal - b.ordinal);
  const addPost = (experienceId: string, author: ProofPublicPost['author'], text: string, parent: ProofPublicPost | null, commandId: string | null, label: string | null = null) => {
    const id = uuid();
    // One visible depth (D2): a reply to a reply joins the same root.
    const post: ProofPublicPost = { id, experienceId, threadRootId: parent === null ? id : parent.threadRootId, replyToPostId: parent?.id ?? null,
      ordinal: discussionOf(experienceId).length + 1,
      author, label, text, postedAt: at(), commandId, invoked: author === 'SELF' && INVOKES_ANDEEL.test(text), response: null };
    // VALIDATION-ONLY deterministic provider seam: the ONE Public ANDEEL response of an invoking post.
    if (post.invoked) post.response = { text: S504_PROOF_LINES.andeel[language], respondedAt: at() };
    posts.push(post);
    return post;
  };
  const postView = (p: ProofPublicPost) => ({
    // S8A-05 CP4 (0182): the exact target, and OP — no proof-world topic is the reader's or the peer's, so never OP here.
    id: p.id, threadRootId: p.threadRootId, replyToPostId: p.replyToPostId, ordinal: p.ordinal, isOp: false,
    author: p.author === 'SELF' ? { mode: publicMode, label: publicLabel() } : { mode: 'PSEUDONYM', label: p.label ?? S504_PROOF_LINES.peerPublicId },
    text: p.text, postedAt: p.postedAt, own: p.author === 'SELF',
    andeel: !p.invoked ? { state: 'NONE' } : p.response === null ? { state: 'PENDING' } : { state: 'RESPONDED', text: p.response.text, respondedAt: p.response.respondedAt },
  });
  function discussion(experienceId: string, retry: string | null, method: string, input: string, raw: string | undefined) {
    const served = fixtureEntry(experienceId) !== null;
    if (retry !== null) {
      if (method !== 'POST') return json(404, {});
      const own = posts.find((p) => p.id === retry && p.experienceId === experienceId && p.author === 'SELF' && p.invoked);
      return json(200, { andeel: served && own?.response ? 'RESPONDED' : 'UNAVAILABLE' });
    }
    if (method === 'GET') {
      if (!served) return json(200, { state: 'UNAVAILABLE' });
      const after = Number(/(?:^|[?&])after=(\d+)/u.exec(input)?.[1] ?? '0');
      const page = discussionOf(experienceId).filter((p) => p.ordinal > after).slice(0, 100);
      return json(200, { state: 'SERVED', canContribute: true, posts: page.map(postView), nextAfter: page.length === 100 ? page[99].ordinal : null });
    }
    if (method !== 'POST') return json(404, {});
    const body = JSON.parse(raw ?? '{}') as { commandId?: unknown; text?: unknown; replyTo?: unknown };
    if (typeof body.commandId !== 'string' || typeof body.text !== 'string' || body.text.trim().length === 0 || body.text.length > 4000
      || (body.replyTo !== null && typeof body.replyTo !== 'string')) return json(400, { outcome: 'INVALID_REQUEST' });
    if (!served) return json(200, { outcome: 'UNAVAILABLE' });
    const already = posts.find((p) => p.commandId === body.commandId);
    if (already) {
      return json(200, { outcome: 'COMMITTED', postId: already.id, threadRootId: already.threadRootId, andeel: already.invoked ? 'RESPONDED' : 'NONE' });
    }
    const parent = body.replyTo === null ? null : posts.find((p) => p.id === body.replyTo && p.experienceId === experienceId) ?? undefined;
    if (parent === undefined) return json(200, { outcome: 'UNAVAILABLE' });
    const post = addPost(experienceId, 'SELF', body.text, parent, body.commandId);
    return json(200, { outcome: 'COMMITTED', postId: post.id, threadRootId: post.threadRootId, andeel: post.invoked ? 'RESPONDED' : 'NONE' });
  }

  // S5-04 — the reader's `/activity/*` (A3-01), holding only the Public items the S5-04 producer projects for them.
  function activity(path: string, method: string, raw: string | undefined) {
    const items = () => activityItems.map((a) => a.item);
    if (path === '/activity/attention' && method === 'GET') {
      const marked = items().filter((i) => i.mark);
      return json(200, {
        present: marked.length > 0,
        categories: { QANDEEL: { present: false }, SHARED: { present: false, count: null }, PUBLIC: { present: marked.length > 0 },
          INTRODUCTIONS: { present: false }, SYSTEM: { present: false, count: null } },
        interruptions: items().filter((i) => i.attention === 'NEW' && !settledStrip.has(i.id))
          .map((item) => ({ item, interruptionClass: 3, contextKind: 'PUBLIC_WORLD', callSafe: false })),
      });
    }
    if (path === '/activity/items' && method === 'GET') {
      return json(200, { items: items().sort((a, b) => (a.at === b.at ? b.id.localeCompare(a.id) : b.at.localeCompare(a.at))), before: null });
    }
    if (path === '/activity/items/seen' && method === 'POST') {
      const ids = (JSON.parse(raw ?? '{}') as { itemIds?: string[] }).itemIds ?? [];
      for (const item of items()) if (ids.includes(item.id) && item.attention === 'NEW') Object.assign(item, { attention: 'SEEN', mark: false });
      return json(204, {});
    }
    if (path === '/activity/strip' && method === 'POST') {
      const { presentedItemId, settledItemIds } = JSON.parse(raw ?? '{}') as { presentedItemId?: string | null; settledItemIds?: string[] };
      for (const id of [presentedItemId ?? null, ...(settledItemIds ?? [])]) if (id !== null) settledStrip.add(id);
      return json(204, {});
    }
    const open = /^\/activity\/items\/([0-9a-f-]+)\/open$/u.exec(path);
    if (open !== null && method === 'POST') {
      const found = activityItems.find((a) => a.item.id === open[1]);
      if (found === undefined) return json(404, {});
      Object.assign(found.item, { attention: 'OPENED', mark: false });
      // Revalidated at open: exactly this Experience's discussion while it is served; otherwise nothing in its place.
      return json(200, fixtureEntry(found.experienceId) === null ? { outcome: 'UNAVAILABLE', fallback: null }
        : { outcome: 'ENTER', destination: { kind: 'PUBLIC_WORLD', target: { kind: 'DISCUSSION', experienceId: found.experienceId } } });
    }
    return null;
  }

  function newWorld(worldId: string, people: Person[] = ['SELF', 'PEER']): ProofWorld {
    return { worldId, current: true, people, name: null, description: null, topic: null, ended: false, entitled: false };
  }

  const fetch: RuntimeHttpFetch = async (input, init) => {
    const path = input.replace(/^https?:\/\/[^/]+/u, '').split('?')[0];
    const method = init?.method ?? 'GET';
    if (path === '/account/identity' && method === 'GET') return json(200, { name: nameOf('SELF'), ...S401_ACCOUNT_IDENTITY });
    if (path === '/account/public-id' && method === 'GET') return json(200, S401_ACCOUNT_PUBLIC_ID);
    if (path === '/account/privacy' && method === 'GET') {
      return json(200, { export: { status: 'NONE', availableUntil: null }, deletion: { status: 'NONE', finalAt: null } });
    }
    if (path === '/public/entry' && method === 'GET') {
      if (options.publicHeld !== false) await new Promise<void>((resolve) => { publicReleases.push(resolve); });
      return json(200, { outcome: 'ALLOW' });
    }
    if (path === '/public/display') {
      if (method === 'PUT') {
        const mode = (JSON.parse(init?.body ?? '{}') as { mode?: unknown }).mode;
        if (mode !== 'PSEUDONYM' && mode !== 'REAL_NAME') return json(400, { outcome: 'INVALID_REQUEST' });
        const outcome = mode === publicMode ? 'UNCHANGED' : 'UPDATED';
        publicMode = mode;
        return json(200, { outcome, mode, label: mode === 'REAL_NAME' ? nameOf('SELF') : S401_ACCOUNT_PUBLIC_ID.publicId });
      }
      return json(200, { mode: publicMode, label: publicMode === 'REAL_NAME' ? nameOf('SELF') : S401_ACCOUNT_PUBLIC_ID.publicId, realNameAvailable: true });
    }
    if (publicField && (path === '/public/authoring/relations' || path.startsWith('/public/authoring/relations/'))) {
      if (path === '/public/authoring/relations' && method === 'GET') {
        const own = fixtureEntry(FIXTURE_OWN_EXPERIENCE_ID)!;
        // S8A-05 CP1: a titled topic is named by its title here too (the relation shape carries the title only).
        const named = (id: string, meaning: string) => {
          const title = (compose.titled({ id }) as { title?: string }).title;
          return title === undefined ? { id, meaning } : { id, meaning, title };
        };
        return json(200, { experiences: [named(own.id, own.meaning)], relations: relations.map((r) => ({
          relationId: r.relationId, experienceId: r.own, other: named(r.other, fixtureEntry(r.other)!.meaning), state: r.state })) });
      }
      if (path === '/public/authoring/relations' && method === 'POST') {
        const body = JSON.parse(init?.body ?? '{}') as { experienceId?: string; otherExperienceId?: string };
        if (body.experienceId !== FIXTURE_OWN_EXPERIENCE_ID || !body.otherExperienceId || body.otherExperienceId === body.experienceId
          || !fixtureEntry(body.otherExperienceId)) return json(200, { outcome: 'UNAVAILABLE' });
        const existing = relations.find((r) => r.other === body.otherExperienceId);
        if (existing) return json(200, { outcome: existing.state === 'ACTIVE' ? 'ALREADY_RELATED' : 'ALREADY_PENDING' });
        relations.push({ relationId: uuid(), own: body.experienceId, other: body.otherExperienceId, state: 'REQUEST_SENT' });
        return json(200, { outcome: 'REQUESTED' });
      }
      const acted = /^\/public\/authoring\/relations\/([^/]+)\/(accept|decline|cancel|remove)$/u.exec(path);
      if (acted && method === 'POST') {
        const r = relations.find((x) => x.relationId === acted[1]);
        // The reader is only ever the requesting side here: accept / decline belong to the synthetic other side.
        if (!r || acted[2] === 'accept' || acted[2] === 'decline') return json(200, { outcome: 'UNAVAILABLE' });
        if (acted[2] === 'cancel' && r.state !== 'REQUEST_SENT') return json(200, { outcome: 'NOT_PENDING' });
        if (acted[2] === 'remove' && r.state !== 'ACTIVE') return json(200, { outcome: 'NOT_ACTIVE' });
        relations = relations.filter((x) => x !== r);
        return json(200, { outcome: acted[2] === 'cancel' ? 'CANCELLED' : 'REMOVED' });
      }
    }
    const composed = compose.route(path, method, init?.body === undefined ? undefined : JSON.parse(init.body) as Record<string, unknown>);
    if (composed !== undefined) return composed;
    if (path === '/public/authoring' || path.startsWith('/public/authoring/')) return authoring(path, method);
    const discussed = /^\/public\/field\/experiences\/([^/]+)\/discussion(?:\/([^/]+)\/andeel)?$/u.exec(path);
    if (publicField && discussed) {
      return discussion(decodeURIComponent(discussed[1]), discussed[2] === undefined ? null : decodeURIComponent(discussed[2]), method, input, init?.body);
    }
    if (publicField && (path === '/activity' || path.startsWith('/activity/'))) {
      const answered = activity(path, method, init?.body);
      if (answered !== null) return answered;
    }
    if (publicField && method === 'GET' && (path === '/public/field' || path.startsWith('/public/field/'))) {
      const query = input.includes('?') ? input.slice(input.indexOf('?') + 1) : '';
      // S8A-05 CP1: after public/topics, the four titled fixture Experiences carry their SYNTHETIC title and section.
      if (path === '/public/field' && publicEmpty) return json(200, { experiences: [] });
      if (path === '/public/field') { const answer = fixtureField(query); return answer ? json(200, { experiences: answer.experiences.map(compose.titled) }) : json(400, {}); }
      if (path === '/public/field/search') {
        const param = (name: string) => decodeURIComponent((new RegExp(`(?:^|&)${name}=([^&]*)`, 'u').exec(query)?.[1] ?? '').replace(/\+/gu, ' '));
        const q = param('q');
        // S8A-05 CP1: a title matches too, and `&section=` searches inside that section only.
        return json(200, { results: compose.search(q, param('section') || null, fixtureSearch(q).results, fixtureEntry) });
      }
      const panel = /^\/public\/field\/experiences\/([^/]+)$/u.exec(path);
      if (panel) {
        const id = decodeURIComponent(panel[1]);
        const active = relations.filter((r) => r.state === 'ACTIVE' && (r.own === id || r.other === id))
          .map((r) => ({ relationId: r.relationId, otherId: r.own === id ? r.other : r.own }));
        const served = fixtureExperience(id, active, discussionOf(id).length) as { state: string; experience?: { id: string }; nearby?: { id: string }[];
          relations?: { relationId: string; other: { id: string } }[] };
        if (served.state !== 'SERVED' || !served.experience || !served.nearby || !served.relations) return json(200, served);
        return json(200, { ...served, experience: compose.titled(served.experience), nearby: served.nearby.map(compose.titled),
          relations: served.relations.map((r) => ({ ...r, other: compose.titled(r.other) })) });
      }
    }
    // S6-06 first: a photo upload carries raw bytes, never JSON.
    const rawBody = (init as { body?: unknown } | undefined)?.body;
    const sharingAnswer = introductionSharing.route(path, method, rawBody === undefined ? undefined : typeof rawBody === 'string' ? JSON.parse(rawBody) as unknown : rawBody);
    if (sharingAnswer !== undefined) return sharingAnswer as unknown as ReturnType<RuntimeHttpFetch>;
    const introductionWorldAnswer = introductionWorld.route(path, method, init?.body === undefined ? undefined : JSON.parse(init.body) as Record<string, unknown>);
    if (introductionWorldAnswer !== undefined) return introductionWorldAnswer;
    const proposalsAnswer = privateProposals.route(path, method, init?.body === undefined ? undefined : JSON.parse(init.body) as Record<string, unknown>);
    if (proposalsAnswer !== undefined) return proposalsAnswer;
    const enrollmentAnswer = introductionEnrollment.route(path, method, init?.body === undefined ? undefined : JSON.parse(init.body) as Record<string, unknown>);
    if (enrollmentAnswer !== undefined) return enrollmentAnswer;
    const introductionsAnswer = introductions.route(path, method, init?.body === undefined ? undefined : JSON.parse(init.body) as Record<string, unknown>);
    if (introductionsAnswer !== undefined) return introductionsAnswer;
    if (path === '/shared' || path.startsWith('/shared/')) {
      return shared(path, method, init?.body === undefined ? undefined : JSON.parse(init.body) as Record<string, unknown>);
    }
    return base.fetch(input, init);
  };

  return {
    config: base.config,
    auth: base.auth,
    fetch,
    continuity: base.continuity,
    arrive: () => { invitations.push({ invitationId: uuid() }); },
    seed: () => {
      const worldId = uuid();
      worlds.push(newWorld(worldId));
      held.add(worldId);
    },
    allow: () => {
      const pending = releases;
      releases = [];
      for (const release of pending) release();
    },
    revoke: () => { for (const world of worlds) world.current = false; },
    publicSeed: () => { publicField = true; },
    publicSeedEmpty: () => { publicField = true; publicEmpty = true; },
    topics: () => { compose.seed(); },
    relationAccept: () => { relations = relations.map((r) => ({ ...r, state: 'ACTIVE' as const })); },
    peerReply: () => {
      const mine = posts.filter((p) => p.author === 'SELF').slice(-1)[0] as ProofPublicPost | undefined;
      if (mine === undefined) return;
      const reply = addPost(mine.experienceId, 'PEER', S504_PROOF_LINES.peerReply[language], mine, null);
      // The S5-04 producer's REPLY_TO_OWN_POST projection for its one recipient, the reader (never the actor).
      activityItems.unshift({ experienceId: mine.experienceId, item: {
        id: uuid(), category: 'PUBLIC', speaker: 'PRODUCT', at: reply.postedAt, context: null, body: { ...S504_PROOF_LINES.activity }, secondary: null,
        attention: 'NEW', actionable: false, waiting: false, stale: false, muted: false, mark: true, entry: 'AVAILABLE' } });
    },
    publicAllow: () => {
      const pending = publicReleases;
      publicReleases = [];
      for (const release of pending) release();
    },
    converse: () => {
      const worldId = uuid();
      worlds.push(newWorld(worldId));
      threads.set(worldId, []);
      say(worldId, 'HUMAN', S402_PROOF_LINES.peerOpening);
      say(worldId, 'QANDEEL', S402_PROOF_LINES.andeelOpening);
      say(worldId, 'SELF', S402_PROOF_LINES.mine);
    },
    sharedField: () => {
      const seedWorld = (fixture: SharedVisFixtureWorld) => {
        const worldId = uuid();
        worlds.push({ ...newWorld(worldId), name: pick(fixture.name, language) });
        threads.set(worldId, []);
        const ids = fixture.lines.map((line) => (line.speaker === 'SELF'
          ? say(worldId, 'SELF', pick(line.text, language))
          : say(worldId, 'HUMAN', pick(line.text, language), 'PEER', line.speaker === 'PEER_HIDDEN' ? ['PEER'] : undefined)).materialId);
        for (const place of fixture.places) {
          places.push({ placeId: uuid(), worldId, meaning: pick(place.meaning, language), region: place.region,
            primary: [pick(place.themes[0], language)], secondary: [pick(place.themes[1], language)], x: place.x, y: place.y,
            sources: place.sources.map((index) => ids[index]) });
        }
      };
      seedWorld(SHARED_VIS_WORLD_A);
      seedWorld(SHARED_VIS_WORLD_B);
    },
    knowledge: (action) => {
      if (action === 'seed') {
        const worldId = uuid();
        worlds.push({ ...newWorld(worldId), name: S8A04_PROOF_LINES.world[language] });
        threads.set(worldId, []);
        say(worldId, 'HUMAN', S8A04_PROOF_LINES.peer[language]);
        say(worldId, 'QANDEEL', S8A04_PROOF_LINES.andeel[language]);
        permissions.seed(worldId);
        knowledgeWorlds.push(worldId);
      } else if (action === 'grow') {
        for (const worldId of knowledgeWorlds) { const w = worldOf(worldId); if (w !== undefined && !w.people.includes('NEWCOMER')) w.people.push('NEWCOMER'); }
      } else {
        permissions.correct();
      }
    },
    peer: () => { for (const worldId of threads.keys()) if (isCurrent(worldId)) say(worldId, 'HUMAN', S402_PROOF_LINES.peerLater); },
    lifecycle: () => {
      const worldId = uuid();
      worlds.push(newWorld(worldId));
      threads.set(worldId, []);
      say(worldId, 'HUMAN', S402_PROOF_LINES.peerOpening);
      say(worldId, 'SELF', S403_PROOF_LINES.leftBehind);
    },
    peerApprove: () => {
      for (const proposal of proposals) {
        if (proposal.committed) continue;
        proposal.others = true;
        if (proposal.self) commit(proposal);
      }
      for (const pack of packages) {
        if (pack.granted) continue;
        pack.others = true;
        if (pack.self) grantIfComplete(pack);
      }
    },
    history: () => {
      const worldId = uuid();
      worlds.push(newWorld(worldId, ['SELF', 'PEER', 'NEWCOMER']));
      threads.set(worldId, []);
      // Before the reader joined: hidden from the reader (FROM_JOIN_FORWARD).
      say(worldId, 'HUMAN', S403_PROOF_LINES.hiddenEarlier, 'PEER', ['PEER']);
      // Before the newcomer joined: the reader's own words, and the other person's.
      say(worldId, 'SELF', S403_PROOF_LINES.mineBeforeNewcomer, 'SELF', ['SELF', 'PEER']);
      say(worldId, 'HUMAN', S403_PROOF_LINES.peerToDelete, 'PEER', ['SELF', 'PEER']);
    },
    grant: () => {
      for (const lines of threads.values()) for (const line of lines) if (line.text === S403_PROOF_LINES.hiddenEarlier && !line.visibleTo.includes('SELF')) line.visibleTo.push('SELF');
    },
    introductions: (action) => {
      if (action === 'seed-new') introductions.seedNew();
      if (action === 'seed-known') introductions.seedKnown();
      if (action === 'seed-mixed') introductions.seedMixed();
      if (action === 'seed-portrait') introductions.seedPortrait();
      if (action === 'close') introductions.close();
    },
    proposals: () => privateProposals.seed(),
    introductionWorld: (action) => {
      if (action === 'seed-match') introductionWorld.seed();
      else if (action === 'peer-end') introductionWorld.peerEnd();
      else introductionWorld.offline();
    },
    introductionEnrollment: (action) => introductionEnrollment.seed(action),
    introductionSharing: (action) => {
      if (action === 'seed-sharing') introductionSharing.seed();
      else if (action === 'sharing-closed') introductionSharing.closeGate();
      else if (action === 'sharing-open') introductionSharing.openGate();
      else if (action === 'sharing-more') introductionSharing.more();
      else if (action === 'sharing-success') introductionSharing.success();
      else introductionSharing.complete();
    },
    seedSharedWorld: (fixture) => {
      const worldId = uuid();
      worlds.push({ ...newWorld(worldId, [...fixture.people]), name: fixture.name });
      threads.set(worldId, []);
      const ids = fixture.lines.map((line) => (line.speaker === 'QANDEEL' ? say(worldId, 'QANDEEL', line.text)
        : line.speaker === 'SELF' ? say(worldId, 'SELF', line.text) : say(worldId, 'HUMAN', line.text, line.speaker)).materialId);
      for (const place of fixture.places) {
        places.push({ placeId: uuid(), worldId, meaning: place.meaning, region: place.region, primary: [place.themes[0]], secondary: [place.themes[1]],
          x: place.x, y: place.y, sources: place.sources.map((index) => ids[index]) });
      }
      return worldId;
    },
    seedDiscussion: (experienceId, entries) => {
      const made: ProofPublicPost[] = [];
      for (const entry of entries) {
        made.push(addPost(experienceId, entry.by === null ? 'SELF' : 'PEER', entry.text, entry.replyTo === null ? null : made[entry.replyTo], null, entry.by));
      }
    },
    peerDelete: () => {
      for (const lines of threads.values()) {
        const index = lines.findIndex((line) => line.text === S403_PROOF_LINES.peerToDelete);
        if (index >= 0) lines.splice(index, 1);
      }
    },
  };
}
