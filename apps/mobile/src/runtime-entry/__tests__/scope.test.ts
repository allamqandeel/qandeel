/** T-12P adversarial matrix — Scope, P55…P60 (the runtime-provable half). */
import * as runtimeEntry from '..';
import {
  FOUNDATION_SHELL_STATUS,
  FOUNDATION_SHELL_TEST_ID,
  FOUNDATION_SHELL_TITLE,
  FoundationShell,
} from '../../shell/FoundationShell';
import { createMobileRuntimeEntry } from '../mobile-runtime-entry';
import { createManualForegroundSignal } from '../lifecycle/foreground-signal';
import { TEST_CONFIG, authPortDouble, httpDouble, serveHappyPath } from '../__fixtures__/runtime-entry';

test('§12 — the public barrel is exactly this surface, and the three private implementations are not on it', () => {
  // A census rather than a spot check: a new export has to be a deliberate act, because T-12 will
  // consume exactly this and nothing deeper.
  // W1A-01 added exactly two, deliberately: the Conversation turn transport (a plain class, like the
  // Session client) and the history page bound it asks for.
  // W1B-01 added exactly three, deliberately: the account transport and the signed-out Login ID
  // availability transport (plain classes, like the Session client), and the two sign-up metadata key
  // names migration 0123 reads — a pair of identifiers, not reader-facing copy.
  // W2-01 R1 added exactly one, deliberately: `isEmailIdentifier`, the auth authority's own rule for
  // whether a typed identifier is an Email or a Login ID, so the account layer routes an unconfirmed
  // reader's Verify Email by the same rule the credential was routed by — never by a second copy of it.
  // W3-MEGA-U added exactly one: UnderstandingApiClient, the ANDEEL Understanding transport (a plain class).
  // A3-01 added exactly one: ActivityApiClient, the Activity transport (a plain class).
  // A3-02 added exactly one: PushApiClient, the device-registration transport (a plain class).
  // S4-01 added exactly one: SharedWorldApiClient, the Shared World transport (a plain class).
  // S5-01 added exactly one: PublicWorldApiClient, the Public World transport (a plain class).
  // IP-IMP-01 added exactly one: InteractionPreferencesApiClient, the Interaction Preferences transport (a plain class).
  // S6-01 added exactly one: IntroductionsApiClient, the Introductions preparation transport (a plain class).
  // S6-04 added exactly one: IntroductionProposalsApiClient, the private proposals transport (a plain class).
  // S5-02 added exactly one: PublicAuthoringApiClient, the Public authoring transport (a plain class; PublicWorldApiClient
  // carries one on the same identity-bound fetch).
  // S6-05 added exactly one: IntroductionWorldsApiClient, the Introduction World transport (a plain class).
  // S6-06 added exactly two: IntroductionSharingApiClient (sharing, the three-stage photo, the display-name consent) and
  // IntroductionContinuationApiClient (SUCCESS and resuming), both plain classes on the same identity-bound fetch, and the
  // five server bounds of a share (the text, home town and photo limits, the photo types and the personal keys) as constants.
  // S6-07 (CP3) added exactly one: IntroductionAlertsApiClient, the per-Introduction alerts transport (a plain class); and
  // after its Copy Gate exactly one more: IntroductionsEnrollmentApiClient, the governed enrollment transport (a plain class).
  // S7-02 added exactly one: ReplayApiClient, the Personal Replay entry transport (a plain class).
  // S7-03 added exactly one: ReplayHistoryApiClient, the read-only version / moments / moment-analysis transport (a plain class).
  // S7-04 added exactly one: ReplayLifecycleApiClient, the preview / finalize / reopen transport (a plain class).
  // REPLAY-RECOVERY-01 removed exactly that one: the S7-04 lifecycle is retired (0209 section 7b), superseded by the open act.
  // S8A-05 CP1 added exactly four, deliberately: the Public topic sections and the two text bounds of a topic draft
  // (PUBLIC_TOPIC_SECTIONS, PUBLIC_TOPIC_TEXT_MAX, PUBLIC_TOPIC_TITLE_MAX; server keys and limits, not reader-facing copy)
  // and publicEntryLabel, the one rule that names a Public topic by its human title, else its meaning, so the map, search,
  // panel and relations surfaces never each carry a copy of it.
  // S8B-03 CP2 added exactly two, deliberately, so the Voice Note client reaches this layer through the barrel only (T-12P):
  // decodeSubmitResponse, the one decoder of a committed turn's answer (a voice turn commits into the same exchange), and
  // EXPORT_VOICE_FILE_NAME, S8B-02's pattern of a voice export file's name (a RegExp, not reader-facing copy).
  // S8B-06 CP3 added exactly three, deliberately: CallTruthApiClient, the read-only call-truth transport (a plain class, no
  // socket), callConnectUrl, the call channel's address derived from the API base (a URL rule, not copy), and
  // decodeCallTruth, its strict decoder (an unreadable truth is UNAVAILABLE, never "no call").
  // COSMOS E-2 corrections, Slice B (PO D-2, 2026-11-20) added exactly one: ConversationCatalogApiClient, the Personal
  // conversation catalog transport — the list and the durable manual rename (a plain class).
  // COSMOS E-2 corrections, Slice C (PO D-5 = Option U, 2026-11-20; fed1982d) added exactly one: CurrentPersonalWorldApiClient,
  // the user-level current Personal World read beside the Session-bound projection (a plain class). This pin was missed
  // in fed1982d and caught by the first CI run on PR #402.
  // SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B (the Product Owner's CP-1 / CP-2 authorization, 2026-12-03; a declared re-anchor) added
  // exactly one: TOPIC_CONVERSATIONS_PAGE_SIZE, the approved page size (50) of one topic's conversations - a page, never a
  // cap (a number, not copy; the read itself is CurrentPersonalWorldApiClient's).
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 D-CTKL-05 (the decided time zone, a CP-2 obligation; a declared re-anchor) added exactly one:
  // deviceTimeZone, the phone's IANA zone or null (a guarded runtime read, not copy), so the call owner sends it in the live
  // call's upgrade header through this barrel (T-12P); the turn transport reads it inside this layer.
  // R3 WP5 (QAN-BL-NOTIF-03; a declared re-anchor) added exactly one: timeZoneHeader, so a Voice Note carries the same zone.
  // RECOVERY-01 Task 9 (the Product Owner's Implementation Directive v1.0, 2026-12-07; a declared re-anchor) added exactly
  // four: ReplyActionApiClient, the prepared-action open / dismiss transport (a plain class); decodeReplyActionOpen and
  // decodeReplyIntents, its two decoders (readers, not copy); CONVERSATION_REPLY_ACTION_KINDS, the closed vocabulary of
  // nine kind names (identifiers, not copy - the words a reader sees are the reply-action Copy Gate rows).
  // RECOVERY-01 Task 9 v1.1 (the Product Owner's Corrective & Completion Directive v1.1, 2026-12-07, D-T9-1; a declared
  // re-anchor) added exactly one: decodePreparedWorlds, the strict decoder of the reader's kept Shared World preparations
  // (a reader, not copy). The closed kind vocabulary now has eleven names (OPEN_CONVERSATION and OPEN_TOPIC, D-T9-2).
  // RECOVERY-01 Task 9 v1.2 (the Product Owner's Final Targeted Correction Directive v1.2, 2026-12-07, FIX-1; a declared
  // re-anchor) added exactly one: decodeReplyPreferences, the strict decoder of a reply's preferences and what each did
  // (a reader, not copy), shared by the turn wire and the confirm / set-aside answer.
  expect(Object.keys(runtimeEntry).sort()).toEqual([
    'AccountApiClient',
    'ActivityApiClient',
    'CONVERSATION_HISTORY_PAGE_LIMIT',
    'CONVERSATION_REPLY_ACTION_KINDS',
    'CallTruthApiClient',
    'ConversationCatalogApiClient',
    'ConversationSessionApiClient',
    'ConversationTurnApiClient',
    'CurrentPersonalWorldApiClient',
    'EXPORT_VOICE_FILE_NAME',
    'FOREGROUND_CATCH_UP_INTERVAL_MS',
    'INTRODUCTION_HOMETOWN_MAX_LENGTH',
    'INTRODUCTION_IMAGE_MAX_BYTES',
    'INTRODUCTION_IMAGE_TYPES',
    'INTRODUCTION_PERSONAL_KEYS',
    'INTRODUCTION_TEXT_MAX_LENGTH',
    'InteractionPreferencesApiClient',
    'IntroductionAlertsApiClient',
    'IntroductionContinuationApiClient',
    'IntroductionProposalsApiClient',
    'IntroductionSharingApiClient',
    'IntroductionWorldsApiClient',
    'IntroductionsApiClient',
    'IntroductionsEnrollmentApiClient',
    'LoginIdAvailabilityClient',
    'MAX_CATCH_UP_BACKOFF_MS',
    'MOBILE_PUBLIC_CONFIG_KEYS',
    'PUBLIC_TOPIC_SECTIONS',
    'PUBLIC_TOPIC_TEXT_MAX',
    'PUBLIC_TOPIC_TITLE_MAX',
    'PublicAuthoringApiClient',
    'PublicWorldApiClient',
    'PushApiClient',
    'ReplayApiClient',
    'ReplayHistoryApiClient',
    'ReplyActionApiClient',
    'SESSION_ALREADY_STARTED',
    'SIGN_UP_METADATA_KEYS',
    'SUPABASE_AUTH_OPTIONS',
    'SharedWorldApiClient',
    'TOPIC_CONVERSATIONS_PAGE_SIZE',
    'UnderstandingApiClient',
    'bootstrapCanonicalRuntime',
    'callConnectUrl',
    'createAppStateForegroundSignal',
    'createEphemeralAuthSessionStorage',
    'createForegroundLiveDriver',
    'createManualForegroundSignal',
    'createMobileAuthAuthority',
    'createMobileRuntimeEntry',
    'createSessionStart',
    'decodeCallTruth',
    'decodePreparedWorlds',
    'decodeReplyActionOpen',
    'decodeReplyIntents',
    'decodeReplyPreferences',
    'decodeSubmitResponse',
    'describeConfigFailure',
    'deviceTimeZone',
    'isEmailIdentifier',
    'publicEntryLabel',
    'readMobilePublicConfig',
    'timeZoneHeader',
  ]);

  // The storage implementation, the Supabase client and the scheduler internals stay private and
  // are reachable only through `createMobileRuntimeEntry`.
  for (const forbidden of ['createAuthSessionStorage', 'createSupabaseAuthPort', 'createCatchUpSchedule']) {
    expect(forbidden in runtimeEntry).toBe(false);
  }
});

test('P56 — FoundationShell is untouched and remains the T-01 technical shell', () => {
  // T-12P mounts nothing. Replacing the shell with the integrated Product composition is T-12's
  // entire job, and doing any of it here would be exactly the scope creep the contract forbids.
  expect(FOUNDATION_SHELL_TEST_ID).toBe('andeel-foundation-shell');
  expect(FOUNDATION_SHELL_TITLE).toBe('QANDEEL');
  expect(FOUNDATION_SHELL_STATUS).toBe('T-01 foundation shell');
  expect(typeof FoundationShell).toBe('function');
});

test('P55/P57 — the layer exports no React component and no reader-facing copy', () => {
  for (const [name, value] of Object.entries(runtimeEntry)) {
    if (typeof value !== 'function') continue;
    // A React component is conventionally PascalCase. Every function here is a factory, a reader or
    // a class, and `ConversationSessionApiClient` is a plain class with no render.
    // W1B-01's two account transports are plain classes too.
    // W3-MEGA-U's Understanding transport is a plain class too, and so are A3-01's Activity and A3-02's push transports,
    // and S4-01's Shared World transport, and S5-01's Public World transport, and S5-02's Public authoring transport.
    // S6-05's Introduction World transport is a plain class too, and so are S6-06's sharing and continuation transports.
    // S7-02's Replay entry transport is a plain class too, and so is S7-03's read-only Replay history transport, and S7-04's
    // Replay lifecycle transport. RECOVERY-01 Task 9's prepared-action transport is a plain class too.
    if (['ConversationSessionApiClient', 'ConversationTurnApiClient', 'AccountApiClient', 'LoginIdAvailabilityClient', 'UnderstandingApiClient', 'ActivityApiClient', 'PushApiClient', 'SharedWorldApiClient', 'PublicWorldApiClient', 'PublicAuthoringApiClient', 'InteractionPreferencesApiClient', 'IntroductionsApiClient', 'IntroductionProposalsApiClient', 'IntroductionWorldsApiClient', 'IntroductionSharingApiClient', 'IntroductionContinuationApiClient', 'IntroductionAlertsApiClient', 'IntroductionsEnrollmentApiClient', 'ReplayApiClient', 'ReplayHistoryApiClient', 'CallTruthApiClient', 'ConversationCatalogApiClient', 'CurrentPersonalWorldApiClient', 'ReplyActionApiClient'].includes(name)) continue;
    expect(name[0]).toBe(name[0].toLowerCase());
  }
  // The only strings the layer exports are config KEY NAMES and client option flags — never a
  // sentence a reader could see. Product copy belongs to VI-01 and is not T-12P's to write.
  for (const key of runtimeEntry.MOBILE_PUBLIC_CONFIG_KEYS) {
    expect(key).not.toMatch(/\s/u);
  }
});

test('P59 — nothing in the ready bundle offers a persistence route', async () => {
  const http = httpDouble();
  serveHappyPath(http);
  const built = createMobileRuntimeEntry({
    config: TEST_CONFIG,
    authPort: authPortDouble({ userId: 'alice', accessToken: 'token-alice-1' }),
    foreground: createManualForegroundSignal('ACTIVE'),
    httpFetch: http.fetch,
  });
  if (!built.ok) throw new Error('unreachable');
  await built.runtime.start();
  const result = await built.runtime.bootstrap();
  if (result.kind !== 'READY') throw new Error('unreachable');

  // The bundle is the handoff to T-12. Restart, recovery and Product persistence are T-13's, so the
  // bundle exposes no save, restore, hydrate or persist of any kind.
  expect(Object.keys(result.bundle).sort()).toEqual([
    'authGeneration',
    'cursors',
    'initialDisclosure',
    'projection',
    'runtimeGeneration',
    'sessionId',
    // R3 WP3: starting the conversation on the first act; it stores nothing.
    'start',
    'store',
    'userId',
  ]);
  for (const forbidden of ['persist', 'save', 'restore', 'hydrate', 'rehydrate', 'snapshotToDisk']) {
    expect(forbidden in result.bundle).toBe(false);
  }
  built.runtime.dispose();
});

test('P58 — the layer implements no T-12 backlog item', () => {
  // The nine T-12 items stay T-12's. None of these concepts has a seam here: no journey origin, no
  // composite spatial cause, no Meaning Ignition, no locale provider, no responsive composition.
  const surface = Object.keys(runtimeEntry).join(' ').toLowerCase();
  for (const forbidden of ['exactreturn', 'ignition', 'locale', 'numeral', 'responsive', 'chrome']) {
    expect(surface).not.toContain(forbidden);
  }
});
