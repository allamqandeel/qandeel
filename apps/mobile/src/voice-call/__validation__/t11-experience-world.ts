/**
 * RECOVERY-01 Task 11 (iOS REAL EXPERIENCE) — the iPhone experience app's world. VALIDATION ONLY; this branch never merges.
 *
 * Task 10's Android experience world (kept outside the repo) with one difference: an iPhone has no `adb reverse`, so the
 * local servers are reached over the home network through TLS (`https://` / `wss://`, a certificate the phone's owner
 * trusts), exactly as the shipped client reaches a hosted origin. No cleartext exception and no loopback permission.
 *
 * NOTHING private is in this file or in the built app. The two origins and the experience's one identity are read at
 * launch from `qandeel-experience.json`, a file the owner's PC places in the app bundle AFTER the build and BEFORE
 * signing. A build without that file starts nothing (`readExperiencePairing` returns null).
 */
import { File, Paths } from 'expo-file-system';

import type { MobilePublicConfig, RuntimeHttpFetch, SupabaseAuthPort } from '../../runtime-entry';

export const EXPERIENCE_PAIRING_FILE = 'qandeel-experience.json';

export interface ExperiencePairing {
  readonly apiBaseUrl: string;
  readonly replayMediaBaseUrl: string;
  readonly user: string;
  readonly bearer: string;
  readonly publishable: string;
}

const isHttps = (v: unknown): v is string => typeof v === 'string' && /^https:\/\/[^/]+$/u.test(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export function readExperiencePairing(): ExperiencePairing | null {
  try {
    const file = new File(Paths.bundle, EXPERIENCE_PAIRING_FILE);
    if (!file.exists) return null;
    const p = JSON.parse(file.textSync()) as Record<string, unknown>;
    if (!isHttps(p.apiBaseUrl) || !isHttps(p.replayMediaBaseUrl) || !isText(p.user) || !isText(p.bearer) || !isText(p.publishable)) return null;
    return { apiBaseUrl: p.apiBaseUrl, replayMediaBaseUrl: p.replayMediaBaseUrl, user: p.user, bearer: p.bearer, publishable: p.publishable };
  } catch {
    return null;
  }
}

const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

export interface ExperienceWorld {
  readonly config: MobilePublicConfig;
  readonly auth: SupabaseAuthPort;
  readonly fetch: RuntimeHttpFetch;
}

export function createExperienceWorld(pairing: ExperiencePairing): ExperienceWorld {
  const config: MobilePublicConfig = Object.freeze({
    apiBaseUrl: pairing.apiBaseUrl,
    replayMediaBaseUrl: pairing.replayMediaBaseUrl,
    supabaseUrl: 'https://t11-experience.invalid',
    supabasePublishableKey: pairing.publishable,
  });
  // The platform response itself: the media seams read raw bytes through it untouched.
  const forward = (input: string, init: Parameters<RuntimeHttpFetch>[1]) => {
    const method = init?.method ?? 'GET';
    return globalThis.fetch(input, {
      method, ...(init?.headers ? { headers: init.headers } : {}), ...(init?.body === undefined ? {} : { body: init.body as BodyInit }), ...(init?.signal ? { signal: init.signal } : {}),
    });
  };
  const fetch: RuntimeHttpFetch = async (input, init) => {
    if (input.startsWith(`${config.replayMediaBaseUrl}/`) || input.startsWith(`${config.apiBaseUrl}/`)) return forward(input, init);
    return respond(404, {});
  };

  const reader = { userId: pairing.user, accessToken: pairing.bearer };
  const refused = (detail: string) => async () => ({ ok: false as const, failure: { kind: 'REFUSED' as const, detail } });
  const unexpected = (detail: string) => async () => ({ ok: false as const, failure: { kind: 'UNEXPECTED' as const, detail } });
  const auth: SupabaseAuthPort = {
    restoreSession: async () => ({ ok: true, value: reader }),
    signInWithPassword: async () => ({ ok: true, value: reader }),
    signUp: refused('the experience creates no account'),
    verifyEmailCode: unexpected('the experience verifies nothing'),
    resendEmailCode: refused('the experience sends nothing'),
    verifyLoginIdEmailCode: unexpected('the experience has no Login ID'),
    resendLoginIdEmailCode: refused('the experience has no Login ID'),
    signInWithLoginId: async () => ({ ok: false, failure: { kind: 'INVALID_CREDENTIALS', detail: 'the experience has no Login ID' } }),
    requestPasswordRecovery: async () => ({ ok: true }),
    verifyRecoveryCode: unexpected('the experience recovers nothing'),
    updateRecoveredPassword: unexpected('the experience recovers nothing'),
    retireRecoveryGrant: async () => undefined,
    signOut: async () => ({ ok: true, value: null }),
    onSessionChange: () => () => undefined,
    startAutoRefresh: () => undefined,
    stopAutoRefresh: () => undefined,
  };

  return { config, auth, fetch };
}
