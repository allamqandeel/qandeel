/**
 * ISR-01 (DEC-01) — the person's cognitive-analysis consent, for ONE runtime generation: what the consent screen and the
 * management on the «فهم قنديل» / QANDEEL Understanding surface show, and the person's acts.
 *
 * It holds exactly what the server said and nothing it has not been told; no identity, no credential, no persistence.
 *
 *   - The screen asks only when the SERVER says so (`askNow`: a text is installed, the person has no decision on it and has
 *     not said "Not now" to it). With an empty catalogue it never asks: the transition state. An unreadable state never
 *     asks either — the conversation stays fully usable and the server's gate decides what is analysed.
 *   - «أوافق» / "I agree" is bound to the version the person was shown and to ONE command identity; a retry after a lost
 *     answer is the SAME command. When the version changed meanwhile, nothing is recorded and the new text is read.
 *   - «لا أوافق الآن» / "Not now" closes the screen AT ONCE (the conversation is never held behind it) and tells the server,
 *     which then does not ask again for that version. If that answer is lost, this generation still does not ask again.
 *   - Pause, resume, withdraw and "delete all the knowledge now" are each one command identity, by the same rule. After
 *     every answer the state is read again; nothing is assumed.
 *   - One act at a time.
 */
import type {
  CognitiveConsentAct,
  CognitiveConsentActOutcome,
  CognitiveConsentReadOutcome,
  CognitiveConsentTransport,
  CognitiveConsentView,
} from '../runtime-entry';
import { mintUnderstandingCommandId } from './understanding-controller';

export type CognitiveConsentCommand = 'GRANT' | 'DEFER' | 'PAUSE' | 'RESUME' | 'WITHDRAW' | 'ERASE';

export interface CognitiveConsentControllerState {
  readonly read: 'LOADING' | 'READY' | 'UNAVAILABLE';
  readonly view: CognitiveConsentView | null;
  /** The act in flight. */
  readonly pending: CognitiveConsentCommand | null;
  /** The last act whose answer did not come (it may be asked again: the same command). */
  readonly failed: CognitiveConsentCommand | null;
  /** The version the person said "Not now" to in this generation. */
  readonly declinedVersion: string | null;
}

export interface CognitiveConsentController {
  getState(): CognitiveConsentControllerState;
  subscribe(listener: () => void): () => void;
  /** Read the state. Called when the runtime starts and when the Understanding surface is shown. */
  refresh(): void;
  agree(): Promise<CognitiveConsentActOutcome | null>;
  notNow(): Promise<void>;
  pause(): Promise<CognitiveConsentActOutcome | null>;
  resume(): Promise<CognitiveConsentActOutcome | null>;
  withdraw(): Promise<CognitiveConsentActOutcome | null>;
  eraseNow(): Promise<CognitiveConsentActOutcome | null>;
  retire(): void;
}

export interface CognitiveConsentControllerOptions {
  readonly transport: CognitiveConsentTransport;
  readonly isCurrent: () => boolean;
  readonly newCommandId?: () => string;
}

/**
 * ISR-01 (DEC-01 / DEC-19) — WHERE the consent screen may appear at all: only over the Conversation depth of a signed-in
 * person, never over the Analysis depth, a live call, Replay, the «فهم قنديل» / Understanding surface, or the notification
 * education sheet. (Whether it appears THERE is `consentScreenShown`: the server must ask.)
 */
export interface ConsentScreenPlace {
  readonly depth: 'CONVERSATION' | 'ANALYSIS';
  readonly signedIn: boolean;
  readonly educationShown: boolean;
  readonly replayOpen: boolean;
  readonly callLive: boolean;
  readonly understandingShown: boolean;
}
export function consentScreenPlaceAllows(place: ConsentScreenPlace): boolean {
  return place.depth === 'CONVERSATION' && place.signedIn && !place.educationShown && !place.replayOpen && !place.callLive && !place.understandingShown;
}

/** Whether the consent screen is shown now: the server asks, and the person has not just said "Not now" to this text. */
export function consentScreenShown(state: CognitiveConsentControllerState): boolean {
  const view = state.view;
  return state.read === 'READY' && view !== null && view.askNow && view.text !== null && state.declinedVersion !== view.text.version;
}

const ACT_OF: Readonly<Record<Exclude<CognitiveConsentCommand, 'GRANT' | 'DEFER'>, CognitiveConsentAct>> = {
  PAUSE: 'pause', RESUME: 'resume', WITHDRAW: 'withdraw', ERASE: 'erase',
};

const INITIAL: CognitiveConsentControllerState = Object.freeze({ read: 'LOADING', view: null, pending: null, failed: null, declinedVersion: null });

export function createCognitiveConsentController({
  transport,
  isCurrent,
  newCommandId = mintUnderstandingCommandId,
}: CognitiveConsentControllerOptions): CognitiveConsentController {
  let state: CognitiveConsentControllerState = INITIAL;
  let retired = false;
  let reads = 0;
  /** The ONE command identity of the act being made: the same act (and, for a grant, the same version) → the same command. */
  let command: { readonly key: string; readonly id: string } | null = null;
  const listeners = new Set<() => void>();
  const live = () => !retired && isCurrent();
  const update = (next: Partial<CognitiveConsentControllerState>) => {
    state = { ...state, ...next };
    for (const listener of Array.from(listeners)) listener();
  };

  const read = () => {
    if (!live()) return Promise.resolve();
    const n = ++reads;
    if (state.view === null) update({ read: 'LOADING' });
    return transport.readConsent().catch((): CognitiveConsentReadOutcome => ({ kind: 'UNAVAILABLE' })).then((outcome) => {
      if (!live() || n !== reads) return;
      if (outcome.kind === 'READ') update({ read: 'READY', view: outcome.view });
      else update({ read: 'UNAVAILABLE' });
    });
  };

  const commandFor = (key: string) => {
    if (command === null || command.key !== key) command = { key, id: newCommandId() };
    return command.id;
  };

  async function run(kind: CognitiveConsentCommand, key: string, send: (commandId: string) => Promise<CognitiveConsentActOutcome>) {
    if (!live() || state.pending !== null) return null;
    const commandId = commandFor(key);
    update({ pending: kind, failed: null });
    const outcome = await send(commandId).catch((): CognitiveConsentActOutcome => 'FAILED');
    if (!live()) return outcome;
    // Unknown: the SAME command is sent again next time, so it is recorded at most once.
    if (outcome === 'FAILED') {
      update({ pending: null, failed: kind });
      return outcome;
    }
    // Answered (or this identity was spent elsewhere, and nothing happened): the next act is a new command.
    command = null;
    update({ pending: null, failed: outcome === 'CONFLICT' ? kind : null });
    await read();
    return outcome;
  }

  const act = (kind: Exclude<CognitiveConsentCommand, 'GRANT' | 'DEFER'>) => run(kind, kind, (id) => transport.consentAct(ACT_OF[kind], id));

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh() {
      void read();
    },
    agree() {
      const version = state.view?.text?.version;
      if (version === undefined) return Promise.resolve(null);
      return run('GRANT', `GRANT:${version}`, (id) => transport.grantConsent(id, version));
    },
    async notNow() {
      const version = state.view?.text?.version;
      if (!live() || version === undefined || state.pending !== null) return;
      // The screen closes at once: the conversation is never held behind the server's answer.
      update({ declinedVersion: version, pending: 'DEFER', failed: null });
      await transport.deferConsent(version).catch(() => 'FAILED' as const);
      if (!live()) return;
      update({ pending: null });
      await read();
    },
    pause: () => act('PAUSE'),
    resume: () => act('RESUME'),
    withdraw: () => act('WITHDRAW'),
    eraseNow: () => act('ERASE'),
    retire() {
      retired = true;
      listeners.clear();
    },
  };
}
