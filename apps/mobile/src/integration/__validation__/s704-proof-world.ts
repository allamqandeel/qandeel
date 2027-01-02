/**
 * S7-04 — the visual-proof world. VALIDATION ONLY, FIXTURE ONLY.
 *
 * The S7-04 visual proof renders the PRODUCTION phase surface (`RuntimePhaseSurface`) over a runtime built by the
 * production `createIntegrationRuntime`, exactly as the W1A-01 proof does, so the Replay player is seen where it lives:
 * over the Personal depth composition, entered from the Conversation's Replay entry and from the Analysis, and closed
 * back to the depth it came from (REPLAY-RECOVERY-01: Replay → the whole conversation → watch, one act; the saved line
 * and the S7-04 lifecycle it led to are retired). Two things cannot exist in a proof build, and this file stands in for exactly those:
 *
 *   - the identity: an in-memory `SupabaseAuthPort` that is already authenticated, so no credential is entered,
 *     stored or sent anywhere;
 *   - the network: a scripted HTTP implementation. The Replay routes are answered by the REAL-PATH captured Replay
 *     wire (`replay-player/__fixtures__/replay-player-wire.json`, what the real `ReplayService` answered over a real
 *     PostgreSQL database), through `playerServer` in its composition mode (the composition mints its own random
 *     command ids, so a request is matched without its `commandId` and `sessionId`; every other field must be exactly
 *     the captured one). The conversation, its committed units and the live Analysis are fixtures.
 *
 * REPLAY-RECOVERY-01 (the iOS Replay gate's journey): every open act the entry sends is recorded as one line - what it
 * named: the whole, a call, or a part's two ends by the last four characters of each id - for the proof readout
 * (`openRequests`). The captured wire holds ONE open act, the whole conversation; a part is answered with that captured
 * version, a declared STAND-IN, so the journey proves the act, what it sent and its hand-off to the player. What a
 * part contains is proven by verify-migration-0209 and the API's specs, never by this world.
 *
 * Every conversational sentence below is FIXTURE TEXT written for the proof. No model generated it, it is not Product
 * copy, and nothing here is reachable from the Product route: this directory is outside the production import closure,
 * and the proof build selects it through one recorded change of the manifest's `main`.
 */
import type { ConversationalUnitsCommittedWireEvent, HistoricalSemanticDepth } from '@andeel/runtime';

import { exchange, historyBody } from '../../conversation/__fixtures__/conversation';
import { disclosureFixture } from '../../map/__fixtures__/disclosure';
import { playerServer } from '../../replay-player/__fixtures__/player-wire';
import type { MobilePublicConfig, RuntimeHttpFetch, SupabaseAuthPort } from '../../runtime-entry';
import { CONVERSATIONAL_UNITS_COMMITTED } from '../../temporal';
import { proofContinuity, type ProofContinuity } from './proof-continuity';

const SESSION = 'a7040000-0000-4000-8000-000000000001';
const LIVE_HEAD = 8;

/** Proof-only config. The origin is a reserved `.invalid` name: nothing can ever be reached through it. */
export const S704_PROOF_CONFIG: MobilePublicConfig = Object.freeze({
  apiBaseUrl: 'https://s704-proof.invalid',
  supabaseUrl: 'https://s704-proof.invalid',
  supabasePublishableKey: 'sb_publishable_s704proofs704proofs704p_proofkey',
});

const THREADS = [
  { id: 's704-proof-thread-1', x: '0', y: '0' },
  { id: 's704-proof-thread-2', x: '900000', y: '-420000' },
  { id: 's704-proof-thread-3', x: '-760000', y: '610000' },
];

/** The fixture conversation (fixture words). The captured Replay played over it is the whole captured conversation. */
const HISTORY = [
  exchange('اليوم كان طويل ومش قادر أركّز', { reply: 'واضح إن اليوم كان تقيل. إيه أكتر حاجة شدّت انتباهك؟', order: 1 }),
  exchange('الـdeadline بتاع الـproject اتقدّم يومين', { reply: 'ده تغيير كبير في وقت قصير. إيه اللي لسه ناقص؟', order: 2 }),
  exchange('ممكن نرتّب أولوياتي لبكرة؟', { reply: 'خلّينا نبدأ بأهم حاجة لازم تخلص بكرة.', order: 3 }),
];
/** One committed-unit event for one message (the 0065 shape the Replay entry maps messages through). */
const turnEvent = (turnId: string, firstSp: number, lastSp: number, sessionId: string): ConversationalUnitsCommittedWireEvent => ({
  type: CONVERSATIONAL_UNITS_COMMITTED, version: 1, sessionId, batchId: `batch-${firstSp}-${lastSp}`, sourceTurnId: turnId, firstSp, lastSp,
  unitCount: lastSp - firstSp + 1,
});
/** The committed units of the fixture conversation, SP 1 .. 8. */
const EVENTS = [
  turnEvent(HISTORY[0].userTurn.id, 1, 2, SESSION), turnEvent(HISTORY[0].reply!.id, 3, 3, SESSION),
  turnEvent(HISTORY[1].userTurn.id, 4, 4, SESSION), turnEvent(HISTORY[1].reply!.id, 5, 6, SESSION),
  turnEvent(HISTORY[2].userTurn.id, 7, 7, SESSION), turnEvent(HISTORY[2].reply!.id, 8, 8, SESSION),
];

const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

/** REPLAY-RECOVERY-01: the last open act the entry sent, as one readout line (`open=none` before the first). */
export interface S704OpenRequests {
  get(): string;
  subscribe(listener: () => void): () => void;
}

export interface S704ProofWorld {
  readonly config: MobilePublicConfig;
  readonly auth: SupabaseAuthPort;
  readonly fetch: RuntimeHttpFetch;
  /** R3 WP3: the scripted conversation this world opens in. */
  readonly continuity: ProofContinuity;
  readonly openRequests: S704OpenRequests;
}

export function createS704ProofWorld(): S704ProofWorld {
  const replay = playerServer({ base: S704_PROOF_CONFIG.apiBaseUrl, composition: true });
  let lastOpen = 'open=none';
  const openListeners = new Set<() => void>();
  const tail = (id: unknown) => String(id).slice(-4);
  const openRequests: S704OpenRequests = {
    get: () => lastOpen,
    subscribe: (listener) => {
      openListeners.add(listener);
      return () => {
        openListeners.delete(listener);
      };
    },
  };

  const fetch: RuntimeHttpFetch = async (input, init) => {
    const method = init?.method ?? 'GET';
    const [path, query = ''] = input.split('?');
    // The Replay routes (the first path segment), answered from the captured wire.
    if (path.startsWith(S704_PROOF_CONFIG.apiBaseUrl) && path.slice(S704_PROOF_CONFIG.apiBaseUrl.length).split('/')[1] === 'replay') {
      if (method === 'POST' && /^\/replay\/open$/u.test(path.slice(S704_PROOF_CONFIG.apiBaseUrl.length)) && typeof init?.body === 'string') {
        const body = JSON.parse(init.body) as Record<string, unknown>;
        // R3 WP6: a part travels as `parts`, each by its two ends; several are read one after another.
        const parts = Array.isArray(body.parts) ? (body.parts as Record<string, unknown>[]) : null;
        lastOpen = typeof body.callId === 'string' ? `open=CALL:${tail(body.callId)}`
          : parts !== null ? `open=PART:${parts.map((part) => `${tail(part.firstTurnId)}-${tail(part.lastTurnId)}`).join('+')}` : 'open=WHOLE';
        for (const listener of Array.from(openListeners)) listener();
        // The declared stand-in (above): a part is answered with the one captured open act.
        if (parts !== null) {
          return replay.fetch(input, { method, body: JSON.stringify({ commandId: body.commandId, sessionId: body.sessionId }) });
        }
      }
      return replay.fetch(input, { method, ...(init?.body === undefined ? {} : { body: init.body }) });
    }
    if (path.endsWith('/turns') && method === 'GET') return respond(200, historyBody(HISTORY));
    if (path.endsWith('/historical-projection')) {
      const params = Object.fromEntries(query.split('&').filter(Boolean).map((pair) => pair.split('=') as [string, string]));
      const tc = Number(params.tc ?? LIVE_HEAD);
      const depth = (params.depth ?? 'WORLD') as HistoricalSemanticDepth;
      return respond(200, disclosureFixture({ depth, sessionId: SESSION, tc, liveHead: LIVE_HEAD, threads: THREADS }));
    }
    if (path.endsWith('/temporal/events')) return respond(200, { sessionId: SESSION, events: EVENTS });
    if (path.endsWith('/temporal/live-focus-events')) return respond(200, { sessionId: SESSION, events: [] });
    if (path.endsWith('/temporal')) {
      return respond(200, { sessionId: SESSION, liveHead: LIVE_HEAD, liveFocus: { kind: 'NONE' }, liveFocusAtSp: null });
    }
    if (method === 'POST' && path.endsWith('/conversation/sessions')) {
      return respond(201, { id: SESSION, status: 'ACTIVE', channel: 'TEXT', created_at: 'now', updated_at: 'now', last_activity_at: 'now', closed_at: null });
    }
    if (path.endsWith('/account/first-use')) {
      return respond(200, { displayName: null, welcomePending: false, firstConversationOpening: false });
    }
    return respond(404, {});
  };

  // Already authenticated, in memory only. It never signs in, never stores and never refreshes.
  const reader = { userId: 's704-proof-reader', accessToken: 's704-proof-bearer' };
  const auth: SupabaseAuthPort = {
    restoreSession: async () => ({ ok: true, value: reader }),
    signInWithPassword: async () => ({ ok: true, value: reader }),
    signUp: async () => ({ ok: false, failure: { kind: 'REFUSED', detail: 'the S7-04 proof creates no account' } }),
    verifyEmailCode: async () => ({ ok: false, failure: { kind: 'UNEXPECTED', detail: 'the S7-04 proof verifies nothing' } }),
    resendEmailCode: async () => ({ ok: false, failure: { kind: 'REFUSED', detail: 'the S7-04 proof sends nothing' } }),
    verifyLoginIdEmailCode: async () => ({ ok: false, failure: { kind: 'UNEXPECTED', detail: 'the S7-04 proof has no Login ID' } }),
    resendLoginIdEmailCode: async () => ({ ok: false, failure: { kind: 'REFUSED', detail: 'the S7-04 proof has no Login ID' } }),
    signInWithLoginId: async () => ({ ok: false, failure: { kind: 'INVALID_CREDENTIALS', detail: 'the S7-04 proof has no Login ID' } }),
    requestPasswordRecovery: async () => ({ ok: true }),
    verifyRecoveryCode: async () => ({ ok: false, failure: { kind: 'UNEXPECTED', detail: 'the S7-04 proof recovers nothing' } }),
    updateRecoveredPassword: async () => ({ ok: false, failure: { kind: 'UNEXPECTED', detail: 'the S7-04 proof recovers nothing' } }),
    retireRecoveryGrant: async () => undefined,
    signOut: async () => ({ ok: true, value: null }),
    onSessionChange: () => () => undefined,
    startAutoRefresh: () => undefined,
    stopAutoRefresh: () => undefined,
  };

  return { config: S704_PROOF_CONFIG, auth, fetch, openRequests, continuity: proofContinuity(reader.userId, SESSION) };
}
