/**
 * ISR-01 (DEC-01) — the client for the cognitive-analysis consent routes (the consent screen and its management on the
 * «فهم قنديل» / QANDEEL Understanding surface).
 *
 *   GET  /understanding/consent              — the person's state, the CURRENT installed text exactly as the catalogue
 *                                              holds it (null while none is installed), and whether to ask now
 *   POST /understanding/consent/grant        { commandId, version } — «أوافق» / "I agree", for the version shown
 *   POST /understanding/consent/defer        { version }            — «لا أوافق الآن» / "Not now", for the version shown
 *   POST /understanding/consent/pause        { commandId }
 *   POST /understanding/consent/resume       { commandId }
 *   POST /understanding/consent/withdraw     { commandId }
 *   POST /understanding/consent/erase        { commandId }          — delete all the knowledge, now
 *
 * A transport and nothing else, exactly like the Understanding client: no credential (the AC-01 request-time seam is
 * handed in), no user id, never a repeated request, and a STRICT decode — an answer with a missing, extra or mistyped field
 * is not an answer, so nothing the view model does not name can reach a surface. The text is passed through untouched:
 * the surface shows exactly the characters the server holds (the API checks them against their SHA-256 before sending).
 */
import type { RuntimeHttpFetch } from './conversation/conversation-session-api';

export type CognitiveConsentState = 'GATE_NOT_INSTALLED' | 'NOT_GRANTED' | 'GRANTED_CURRENT' | 'VERSION_NOT_CURRENT' | 'PAUSED' | 'WITHDRAWN';
/**
 * The erasure of the person's current withdrawal - or (ISR-01 0258, DEC-17) of their latest "delete everything" request when
 * they never granted: being done, done, or held by another part of the product.
 */
export type CognitiveErasure = 'ERASING' | 'ERASED' | 'BLOCKED';

export interface CognitiveConsentText {
  readonly version: string;
  /** Title, a blank line, then the paragraphs separated by blank lines — exactly as installed. */
  readonly ar: string;
  readonly en: string;
}

export interface CognitiveConsentView {
  readonly state: CognitiveConsentState;
  readonly grantedVersion: string | null;
  readonly currentVersion: string | null;
  /** Whether analysis may run now (GRANTED_CURRENT, or the transition with nothing installed). */
  readonly understandingActive: boolean;
  /** Whether existing knowledge is used now (a pause keeps it; a withdrawal stops it). */
  readonly knowledgeInUse: boolean;
  /** WITHDRAWN: when the knowledge is erased unless consent is renewed. */
  readonly erasureDueAt: string | null;
  readonly erasure: CognitiveErasure | null;
  /** A text is installed and the person has no decision on it and has not said "Not now" to it. */
  readonly askNow: boolean;
  /** ISR-01 (0258, DEC-17): QANDEEL holds some understanding of the person now (the "delete everything" entry is offered). */
  readonly hasUnderstanding: boolean;
  readonly text: CognitiveConsentText | null;
}

export type CognitiveConsentReadOutcome = { readonly kind: 'READ'; readonly view: CognitiveConsentView } | { readonly kind: 'UNAVAILABLE' };
export type CognitiveConsentAct = 'pause' | 'resume' | 'withdraw' | 'erase';
/**
 * What one act came to: its own server outcome; CONFLICT (this command identity was spent on something else — nothing
 * happened; the next attempt is a new command); FAILED (unknown — the SAME command may be sent again).
 */
export type CognitiveConsentActOutcome =
  | 'GRANTED' | 'VERSION_NOT_CURRENT' | 'PAUSED' | 'RESUMED' | 'NOT_PAUSED' | 'WITHDRAWN' | 'NOT_GRANTED' | 'ERASED' | 'ERASING' | 'BLOCKED'
  | 'CONFLICT' | 'FAILED';
export type CognitiveConsentDeferOutcome = 'DEFERRED' | 'VERSION_NOT_CURRENT' | 'NOT_ASKED' | 'FAILED';

/** What the consent screen and the Understanding surface need from the transport. */
export interface CognitiveConsentTransport {
  readConsent(): Promise<CognitiveConsentReadOutcome>;
  grantConsent(commandId: string, version: string): Promise<CognitiveConsentActOutcome>;
  deferConsent(version: string): Promise<CognitiveConsentDeferOutcome>;
  consentAct(act: CognitiveConsentAct, commandId: string): Promise<CognitiveConsentActOutcome>;
}

const STATES: readonly string[] = Object.freeze(['GATE_NOT_INSTALLED', 'NOT_GRANTED', 'GRANTED_CURRENT', 'VERSION_NOT_CURRENT', 'PAUSED', 'WITHDRAWN']);
const ERASURES: readonly string[] = Object.freeze(['ERASING', 'ERASED', 'BLOCKED']);
const VERSION = /^COGNITIVE_ANALYSIS_V[1-9][0-9]{0,3}$/u;
const SHA256 = /^[0-9a-f]{64}$/u;
const COMMAND = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}(?::?\d{2})?)$/u;
const MAX_TEXT = 8000;
const VIEW_KEYS = ['consentState', 'grantedVersion', 'currentVersion', 'understandingActive', 'knowledgeInUse', 'erasureDueAt', 'erasure', 'askNow', 'hasUnderstanding', 'text'];
const TEXT_KEYS = ['version', 'ar', 'en', 'arSha256', 'enSha256'];
const ACT_OUTCOMES: Readonly<Record<CognitiveConsentAct, readonly string[]>> = {
  pause: ['PAUSED', 'NOT_GRANTED'],
  // ISR-01 (0258, DEC-19): a resume while a newer version is current is refused; the person agrees to the current text.
  resume: ['RESUMED', 'NOT_PAUSED', 'VERSION_NOT_CURRENT'],
  withdraw: ['WITHDRAWN', 'NOT_GRANTED'],
  // ISR-01 (0258, DEC-17): a person who never granted is erased too; NOT_GRANTED is no longer an answer.
  erase: ['ERASED', 'ERASING', 'BLOCKED'],
};

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasExactly = (value: Record<string, unknown>, keys: readonly string[]) => {
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
};
const isConsentText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_TEXT;
const isVersionOrNull = (value: unknown) => value === null || (typeof value === 'string' && VERSION.test(value));

function decodeText(value: unknown, currentVersion: unknown): CognitiveConsentText | null | undefined {
  if (value === null) return currentVersion === null ? null : undefined;
  if (!isRecord(value) || !hasExactly(value, TEXT_KEYS)) return undefined;
  const { version, ar, en, arSha256, enSha256 } = value;
  if (typeof version !== 'string' || version !== currentVersion || !isConsentText(ar) || !isConsentText(en)) return undefined;
  if (typeof arSha256 !== 'string' || !SHA256.test(arSha256) || typeof enSha256 !== 'string' || !SHA256.test(enSha256)) return undefined;
  return { version, ar, en };
}

export function decodeCognitiveConsent(body: unknown): CognitiveConsentView | null {
  if (!isRecord(body) || !hasExactly(body, VIEW_KEYS)) return null;
  const { consentState, grantedVersion, currentVersion, understandingActive, knowledgeInUse, erasureDueAt, erasure, askNow, hasUnderstanding } = body;
  if (typeof consentState !== 'string' || !STATES.includes(consentState)) return null;
  if (!isVersionOrNull(grantedVersion) || !isVersionOrNull(currentVersion)) return null;
  if (typeof understandingActive !== 'boolean' || typeof knowledgeInUse !== 'boolean' || typeof askNow !== 'boolean' || typeof hasUnderstanding !== 'boolean') return null;
  if (erasureDueAt !== null && (typeof erasureDueAt !== 'string' || !INSTANT.test(erasureDueAt))) return null;
  if (erasure !== null && (typeof erasure !== 'string' || !ERASURES.includes(erasure))) return null;
  const text = decodeText(body.text, currentVersion);
  if (text === undefined) return null;
  // Nobody is asked about a text that is not there.
  if (askNow && text === null) return null;
  return {
    state: consentState as CognitiveConsentState, grantedVersion: grantedVersion as string | null, currentVersion: currentVersion as string | null,
    understandingActive, knowledgeInUse, erasureDueAt: erasureDueAt as string | null, erasure: erasure as CognitiveErasure | null, askNow, hasUnderstanding, text,
  };
}

export interface CognitiveConsentApiConfig {
  /** Origin plus any base path, without a trailing slash. */
  readonly baseUrl: string;
  readonly fetch: RuntimeHttpFetch;
}

type Response = Awaited<ReturnType<RuntimeHttpFetch>>;

async function post(config: CognitiveConsentApiConfig, path: string, body: Record<string, string>): Promise<Response | null> {
  try {
    return await config.fetch(`${config.baseUrl}/understanding/consent/${path}`, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  } catch {
    return null;
  }
}

async function outcomeOf(response: Response | null, allowed: readonly string[]): Promise<string> {
  if (response === null) return 'FAILED';
  if (response.status === 400) return 'CONFLICT';
  if (!response.ok) return 'FAILED';
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return 'FAILED';
  }
  return isRecord(body) && hasExactly(body, ['outcome']) && typeof body.outcome === 'string' && allowed.includes(body.outcome) ? body.outcome : 'FAILED';
}

export async function readCognitiveConsent(config: CognitiveConsentApiConfig): Promise<CognitiveConsentReadOutcome> {
  let response: Response;
  try {
    response = await config.fetch(`${config.baseUrl}/understanding/consent`, { method: 'GET', headers: { Accept: 'application/json' } });
  } catch {
    return { kind: 'UNAVAILABLE' };
  }
  if (!response.ok) return { kind: 'UNAVAILABLE' };
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { kind: 'UNAVAILABLE' };
  }
  const view = decodeCognitiveConsent(body);
  return view === null ? { kind: 'UNAVAILABLE' } : { kind: 'READ', view };
}

/** «أوافق» / "I agree" for the version the person was shown. Issued once. */
export async function grantCognitiveConsent(config: CognitiveConsentApiConfig, commandId: string, version: string): Promise<CognitiveConsentActOutcome> {
  if (!COMMAND.test(commandId) || !VERSION.test(version)) return 'FAILED';
  return (await outcomeOf(await post(config, 'grant', { commandId, version }), ['GRANTED', 'VERSION_NOT_CURRENT'])) as CognitiveConsentActOutcome;
}

/** «لا أوافق الآن» / "Not now" for the version the person was shown. Not a consent act. */
export async function deferCognitiveConsent(config: CognitiveConsentApiConfig, version: string): Promise<CognitiveConsentDeferOutcome> {
  if (!VERSION.test(version)) return 'FAILED';
  const outcome = await outcomeOf(await post(config, 'defer', { version }), ['DEFERRED', 'VERSION_NOT_CURRENT', 'NOT_ASKED']);
  return (outcome === 'CONFLICT' ? 'FAILED' : outcome) as CognitiveConsentDeferOutcome;
}

export async function cognitiveConsentAct(config: CognitiveConsentApiConfig, act: CognitiveConsentAct, commandId: string): Promise<CognitiveConsentActOutcome> {
  if (!COMMAND.test(commandId)) return 'FAILED';
  return (await outcomeOf(await post(config, act, { commandId }), ACT_OUTCOMES[act])) as CognitiveConsentActOutcome;
}
