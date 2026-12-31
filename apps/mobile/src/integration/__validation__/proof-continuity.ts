/**
 * R3 WP3 — a scripted world has ONE scripted conversation, and its proof is about that conversation. This is the app already in
 * it at every opening (and after every sign-in), with nothing of the phone read or written. What a real new opening does is
 * proven over the production decision (`integration/__tests__/continuity.test.ts`), never here.
 */
import { createEphemeralContinuityStorage, type ContinuityStorage, type ProcessMemory } from '../../continuity';

export interface ProofContinuity {
  readonly storage: ContinuityStorage;
  readonly process: ProcessMemory;
}

export function proofContinuity(owner: string, sessionId: string): ProofContinuity {
  const current = { owner, sessionId, started: true };
  return { storage: createEphemeralContinuityStorage(), process: { get current() { return current; }, set current(_ignored) { /* scripted */ } } };
}
