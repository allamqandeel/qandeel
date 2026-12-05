// S8B-05 CP3 - the post-response execution's place in the shared background work (contract v1.1 §1.6, v1.2 A1 §3),
// as AMENDED by the Product Owner's "Live Intelligence & Analysis Execution Recovery" decision (2026-12-05) and the
// CTKL-01 Analysis Execution Architecture (AEA, M1, as amended by Addendum D).
//
// One post-response delivery is one unit of background provider work: it takes ONE shared background permit (L2
// respected, A1 §3 - unchanged). It takes NO session semantic lease at all, neither for the delivery nor for a write: the
// analysis commits revalidate exactly their inputs (migration 0222: current_sp and the world Thread identity version),
// which no post-response write moves, and each write still serializes on the Session clock row lock. A permit not
// granted in time leaves the delivery not started (null): the consumer keeps the entry and retries it in-process with a
// bounded backoff. Delayed, never cancelled and never dropped; the dispatcher, its semantics and its budget are untouched.

import type { BackgroundPermitGate } from './background-permits';

export const POST_RESPONSE_BACKGROUND_GATE = Symbol('POST_RESPONSE_BACKGROUND_GATE');

export interface PostResponseBackgroundEntry {
  release(): Promise<void>;
}

export interface PostResponseBackgroundGate {
  /** The entry for one delivery, or null when its permit was not granted in time (nothing was started). */
  enter(envelope: string): Promise<PostResponseBackgroundEntry | null>;
}

export const POST_RESPONSE_GATE_POLICY = Object.freeze({ permitWaitMs: 5_000 });

const PASS: PostResponseBackgroundEntry = Object.freeze({ release: async () => undefined });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function subjectUserOf(envelope: string): string | null {
  try {
    const event = JSON.parse(envelope) as { subject_user_id?: unknown; subject_session_id?: unknown };
    if (typeof event?.subject_user_id === 'string' && UUID.test(event.subject_user_id)
      && typeof event.subject_session_id === 'string' && UUID.test(event.subject_session_id)) {
      return event.subject_user_id;
    }
  } catch {
    // An unreadable envelope names no subject; the dispatcher refuses it on its own terms.
  }
  return null;
}

export class DatabasePostResponseBackgroundGate implements PostResponseBackgroundGate {
  constructor(private readonly permits: BackgroundPermitGate) {}

  async enter(envelope: string): Promise<PostResponseBackgroundEntry | null> {
    const userId = subjectUserOf(envelope);
    // No valid subject: no provider can be reached for it (the dispatcher and the ledger refuse), so nothing to gate.
    if (!userId) return PASS;
    const permit = await this.permits.acquire(userId, 'POST_RESPONSE_INTELLIGENCE', {
      respectCriticalWindow: true,
      maxWaitMs: POST_RESPONSE_GATE_POLICY.permitWaitMs,
    });
    if (!permit) return null;
    return { release: () => permit.release() };
  }
}
