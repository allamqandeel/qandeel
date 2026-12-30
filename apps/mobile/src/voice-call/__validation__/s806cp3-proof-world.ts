/**
 * S8B-06 CP3 — the integrated device proof's world. VALIDATION ONLY.
 *
 * The PRODUCTION runtime (`createIntegrationRuntime`) over a REAL local S8B-05 server (`apps/api/scripts/
 * s8b-06-cp3-device-proof-server.ts`), reached on the phone's loopback through `adb reverse tcp:8806 tcp:8806`. Every
 * call route, the call truth, the voice capability, the conversation's history and written turns, and (R2, the Product
 * Owner's review of CP3) every read behind the Analysis — the temporal snapshot, its committed and Live Focus events and
 * the historical projection — are the server's: the REAL controllers over the server's REAL live analysis (S8B-05 CP3's
 * worker and semantic establishment, synthetic layer providers). So what the Living Map shows on the device is what the
 * server established from the call's committed turns. Only the Session's creation (the server's ONE synthetic Session)
 * and the first-use read are answered here from fixtures. This world logs nothing (S8B-06 CP2: nothing in voice-call/ is
 * logged); the APK 1 – 3 builds of the device proof carried a request counter here and answered the Analysis's reads
 * from fixtures, archived with their exact sources in the CP3 evidence (`apk3-source/`).
 *
 * The identity is in memory: the proof server's ONE synthetic bearer for its ONE synthetic person. Nothing here is
 * reachable from the Product route: this directory is outside the production import closure, and the proof build selects
 * it through one recorded change of the manifest's `main`.
 */
import type { MobilePublicConfig, RuntimeHttpFetch, SupabaseAuthPort } from '../../runtime-entry';

/** The proof server's synthetic person and Session (s8b-06-cp3-device-proof-server.ts). */
export const S806CP3_PROOF_SESSION = 'a8060000-0000-4000-8000-000000000003';
const PROOF_USER = 'a8060000-0000-4000-8000-0000000000a1';
const PROOF_BEARER = 's806cp3-proof-bearer';

/** The phone's loopback, forwarded by `adb reverse` to the proof server on the host. Never a hosted origin. */
export const S806CP3_PROOF_CONFIG: MobilePublicConfig = Object.freeze({
  apiBaseUrl: ((globalThis as { __andeelProofBase?: string }).__andeelProofBase ?? 'http://127.0.0.1:8806'),
  supabaseUrl: 'https://s806cp3-proof.invalid',
  supabasePublishableKey: 'sb_publishable_s806cp3proofs806cp3pr_proofkey',
});

const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

/**
 * RECOVERY-01 Task 9 (ITG-T9): a reply's prepared action opened, and the preferences it proposed confirmed, by the proof
 * server's REAL reply intents controller (the reply line's own client, `reply-action-api.ts`). What a reply prepared is
 * read with the history (`replyIntents`), which the proof server already answers.
 */
const REPLY_ACTION_ROUTE = /^\/andeel-actions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(?:open|preferences\/confirm)$/u;

/**
 * The routes the proof server answers: the call, its truth, the voice capability, the history and written turns, the
 * Analysis's reads, and a reply's prepared action and proposed preferences (open, confirm).
 */
function served(path: string, method: string): boolean {
  if (path.startsWith('/voice/')) return true;
  if (method === 'POST' && REPLY_ACTION_ROUTE.test(path)) return true;
  if (method === 'PATCH' && /^\/conversation\/threads\/(?!c800000)[^/]+\/alias$/u.test(path)) return true;
  const session = `/conversation/sessions/${S806CP3_PROOF_SESSION}`;
  if (method === 'GET' && (path === `${session}/temporal` || path.startsWith(`${session}/temporal/`) || path === `${session}/historical-projection`)) return true;
  return path === `${session}/turns` && (method === 'GET' || method === 'POST');
}

export interface S806Cp3ProofWorld {
  readonly config: MobilePublicConfig;
  readonly auth: SupabaseAuthPort;
  readonly fetch: RuntimeHttpFetch;
}

export function createS806Cp3ProofWorld(): S806Cp3ProofWorld {
  const fetch: RuntimeHttpFetch = async (input, init) => {
    const method = init?.method ?? 'GET';
    const base = S806CP3_PROOF_CONFIG.apiBaseUrl;
    if (!input.startsWith(base)) return respond(404, {});
    const [path] = input.slice(base.length).split('?');
    if (served(path, method)) {
      const response = await globalThis.fetch(input, {
        method, ...(init?.headers ? { headers: init.headers } : {}), ...(init?.body === undefined ? {} : { body: init.body }), ...(init?.signal ? { signal: init.signal } : {}),
      });
      return { ok: response.ok, status: response.status, json: () => response.json() as Promise<unknown> };
    }
    if (method === 'POST' && path === '/conversation/sessions') {
      return respond(201, { id: S806CP3_PROOF_SESSION, status: 'ACTIVE', channel: 'TEXT', created_at: 'now', updated_at: 'now', last_activity_at: 'now', closed_at: null });
    }
    const named = /^\/conversation\/threads\/(c800000[^/]+)\/alias$/u.exec(path);
    if (method === 'PATCH' && named) {
      const alias = (JSON.parse(String(init?.body)) as { alias: string }).alias.trim(); const g = globalThis as any; (g.__names ??= {})[named[1]!] = alias;
      return respond(200, { thread_id: named[1], alias });
    }
    if (path.endsWith('/conversation/personal-world')) {
      const g = globalThis as any; g.__reads = (g.__reads ?? 0) + 1;
      const names = ['سفر الصيف مع العائلة', 'الشغل الجديد', 'الدراسة'];
      const threads = Array.from({ length: 3 + g.__reads }, (_, i) => ({ id: `c800000${i % 10}-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`, home: { x: String((i % 4) * 700000), y: String(Math.floor(i / 4) * 700000) }, name: { text: (g.__rename && i === 0 ? `سفر الصيف ${g.__reads}` : names[i]) ?? `موضوع ${i}`, source: g.__rename && i === 0 ? 'QANDEEL_NAME' : 'GROUNDING_WORDING' }, origin: { sessionId: S806CP3_PROOF_SESSION, sp: 1 } }));
      for (const t of threads as any[]) { const n = (globalThis as any).__names?.[t.id]; if (n) t.name = { text: n, source: 'USER_ALIAS' }; }
      return respond(200, { asOf: '2026-12-30T10:00:00.000Z', threads, relations: [] });
    }
    if (/\/personal-world\/threads\/[^/]+\/conversations$/u.test(path)) return respond(200, { conversations: [{ sessionId: S806CP3_PROOF_SESSION, latestSp: 1, latestAt: '2026-12-30T10:00:00.000Z', title: 'رحلة', opening: null, covered: true }], next: null });
    const topic = /\/conversation\/threads\/([^/]+)\/knowledge$/u.exec(path);
    if (topic) {
      const n = (globalThis as any).__reads ?? 1;
      const at = '2026-12-30T10:00:00.000Z';
      const readings = Array.from({ length: Math.min(8, n) }, (_, i) => ({ id: `d8000000-0000-4000-8000-0000000000${String(10 + i)}`, type: 'INFERENCE', domain: 'PERSONAL', origin: 'CONVERSATION', scope: 'USER', status: 'ACTIVE', version: 1, firstFormed: at, lastRevised: at, evidenceChange: 'NONE', statement: `استنتاج رقم ${i + 1} عن السفر مع العائلة`, assumptions: [], disconfirmingConditions: [], appearances: [], lineage: [], evidence: [], contests: [], confidence: null, openGaps: [], competingReadingIds: null, relatedReadingIds: null }));
      return respond(200, { as_of: at, thread: { id: topic[1], name: { text: 'x', source: 'GROUNDING_WORDING' }, origin: { sessionId: S806CP3_PROOF_SESSION, sp: 1 } }, sessions: [], relations: [], reading_count: readings.length, readings, next_after: null });
    }
    if (path.endsWith('/account/first-use')) {
      return respond(200, { displayName: null, welcomePending: false, firstConversationOpening: false });
    }
    return respond(404, {});
  };

  // Already authenticated, in memory only. It never signs in, never stores and never refreshes.
  const reader = { userId: PROOF_USER, accessToken: PROOF_BEARER };
  const auth: SupabaseAuthPort = {
    restoreSession: async () => ({ ok: true, value: reader }),
    signInWithPassword: async () => ({ ok: true, value: reader }),
    signUp: async () => ({ ok: false, failure: { kind: 'REFUSED', detail: 'the S8B-06 CP3 proof creates no account' } }),
    verifyEmailCode: async () => ({ ok: false, failure: { kind: 'UNEXPECTED', detail: 'the S8B-06 CP3 proof verifies nothing' } }),
    resendEmailCode: async () => ({ ok: false, failure: { kind: 'REFUSED', detail: 'the S8B-06 CP3 proof sends nothing' } }),
    verifyLoginIdEmailCode: async () => ({ ok: false, failure: { kind: 'UNEXPECTED', detail: 'the S8B-06 CP3 proof has no Login ID' } }),
    resendLoginIdEmailCode: async () => ({ ok: false, failure: { kind: 'REFUSED', detail: 'the S8B-06 CP3 proof has no Login ID' } }),
    signInWithLoginId: async () => ({ ok: false, failure: { kind: 'INVALID_CREDENTIALS', detail: 'the S8B-06 CP3 proof has no Login ID' } }),
    requestPasswordRecovery: async () => ({ ok: true }),
    verifyRecoveryCode: async () => ({ ok: false, failure: { kind: 'UNEXPECTED', detail: 'the S8B-06 CP3 proof recovers nothing' } }),
    updateRecoveredPassword: async () => ({ ok: false, failure: { kind: 'UNEXPECTED', detail: 'the S8B-06 CP3 proof recovers nothing' } }),
    retireRecoveryGrant: async () => undefined,
    signOut: async () => ({ ok: true, value: null }),
    onSessionChange: () => () => undefined,
    startAutoRefresh: () => undefined,
    stopAutoRefresh: () => undefined,
  };

  return { config: S806CP3_PROOF_CONFIG, auth, fetch };
}
