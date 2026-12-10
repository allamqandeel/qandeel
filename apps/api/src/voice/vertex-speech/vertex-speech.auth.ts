import { GoogleAuth } from 'google-auth-library';
import { VERTEX_SPEECH_SCOPE } from './vertex-speech.config';

/**
 * S8B-04 (CP1) — the access token for one Vertex request. Application Default Credentials ONLY (VA-11R): no API key, no
 * key file named here, nothing read from a client. The token lives in memory for the one request; it is never logged,
 * returned, stored or put in an error.
 */
export interface AccessTokenSource {
  accessToken(): Promise<string>;
}

export class AdcAccessTokenSource implements AccessTokenSource {
  private readonly auth = new GoogleAuth({ scopes: [VERTEX_SPEECH_SCOPE] });

  async accessToken(): Promise<string> {
    const token = await this.auth.getAccessToken();
    if (typeof token !== 'string' || token.length < 20) throw new Error('VERTEX_SPEECH_NO_CREDENTIALS');
    return token;
  }
}

let callSpeechTokens: AccessTokenSource | undefined;

/**
 * RECOVERY-01 Task 10 (QRE-02, silent replies) — the ONE token source of the live call's reply synthesis, shared with the
 * call's warm-up so the token the warm-up obtained is the one the first reply uses.
 */
export function liveCallSpeechTokens(): AccessTokenSource {
  callSpeechTokens ??= new AdcAccessTokenSource();
  return callSpeechTokens;
}

/**
 * RECOVERY-01 Task 10 (QRE-02, silent replies) — obtains (or refreshes) the speech credential ahead of the first reply.
 * Evidence: in both real calls (2026-12-08, 2026-12-10) the first reply's synthesis stayed in flight 3.8 – 4.4 s without
 * a sound and the person repeated themselves; a cold credential measured 4.0 s on this host, it is fetched before the
 * adapter's first-byte bound starts, and the connection warm-up (an unauthenticated HEAD) never fetched it. A token is
 * not a provider request and nothing is billed. Never throws: a failure is the warm-up's alone, and the reply asks again.
 */
export function warmAccessToken(source: AccessTokenSource): Promise<boolean> {
  return source.accessToken().then(() => true, () => false);
}
