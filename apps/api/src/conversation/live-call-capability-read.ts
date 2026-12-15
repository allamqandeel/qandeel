import { personCachePurge, type PersonCachePurge } from '../cognition/person-cache-purge';
import { UNREAD_TURN_CAPABILITIES, type CapabilityReadOutcome, type TurnCapabilities } from '../reply-intents/reply-intents.service';

/**
 * RECOVERY-01 Task 9.1, Directive v1.4 §4 — the live call's capability read, isolated from a slow Data API.
 *
 * Before v1.4 the call reply awaited the person's capability read (0233) one-for-one before it could ask the brain, so a
 * slow Data API delayed the first spoken words by exactly its own delay (v1.3 X2-09: 1 500 ms read, 1 500 ms later).
 * Now the read has a bound, and what the turn uses when it is not answered in time is decided here:
 *   - READ within the bound: used, and kept as this person's last-known-good reading for THIS conversation;
 *   - FAILED (transport, server error) or not answered within the bound: the last-known-good reading is used only when it
 *     is VALID (a decoded READ), RECENT (at most `lastKnownGoodMaxAgeMs` old) and SAFE (the same verified person and the
 *     same conversation; the read did not refuse since). Otherwise the turn is UNREAD: every gated capability is UNKNOWN,
 *     never AVAILABLE, and no topic is named - QANDEEL never claims what it could not read;
 *   - REFUSED (401 / 403, or an answer that is not a valid reading): UNREAD, and the kept reading is dropped. The cache
 *     never stands in for a permission: it only ever holds what the person's own token read, and a refusal clears it.
 * A read that missed the bound still completes beside the call and refreshes (or, refused, drops) the kept reading, so
 * the next turn recovers. A prepared action is still re-validated against the capability NOW when it is opened.
 *
 * Evidence for the bound (v1.3 §C): the read is one RPC; on real PostgreSQL its p95 is 1.3 ms for a typical person and
 * 2.6 ms for a heavy one, and the whole pre-provider context stage of the v1.3 real-provider turns measured p99 8 ms,
 * max 18 ms. 250 ms is two orders of magnitude above every observed healthy read; a read slower than that is the Data API
 * being slow, and the person should not wait for it: the bound is the most it can add to the first text (warm first-text
 * p95 0.79 s, target 2 s). Nothing here logs or stores a capability, a topic or a token.
 *
 * ISR-01 WP1.0 (contract §4.6 step 6, DEC-11): the kept reading names the person's topics, so it is dropped at once when
 * the person pauses, withdraws or deletes (cognition/person-cache-purge.ts); the next turn reads afresh.
 * ISR-01 integration (DEC-11, drill A1-P4): the purge is a signal of the process that ran the command, and another API
 * instance's kept reading is not reached by it. So a LAST_KNOWN_GOOD reading never names a topic: it supplies only the
 * capability states (what the app can do, not what was understood), and the topics come from a fresh READ alone. A topic
 * the person deleted on another instance can therefore never be named from a stale copy; the bound (250 ms), the age
 * (30 s) and every other rule above are unchanged.
 */
export interface CallCapabilityReadPolicy {
  readonly boundMs: number;
  readonly lastKnownGoodMaxAgeMs: number;
  /** At most this many people's readings are kept (the oldest is dropped first). */
  readonly maxEntries: number;
}

export const CALL_CAPABILITY_READ: CallCapabilityReadPolicy = Object.freeze({ boundMs: 250, lastKnownGoodMaxAgeMs: 30_000, maxEntries: 512 });

const NO_TOPICS: readonly string[] = Object.freeze([]) as readonly string[];

export type CallCapabilitySource = 'READ' | 'LAST_KNOWN_GOOD' | 'UNREAD';

export interface CallCapabilities {
  readonly capabilities: TurnCapabilities;
  readonly source: CallCapabilitySource;
}

type Reader = (accessToken: string, sessionId: string | null) => Promise<CapabilityReadOutcome>;

export class CallCapabilityRead {
  private readonly kept = new Map<string, { at: number; capabilities: TurnCapabilities }>();

  constructor(
    private readonly read: Reader,
    private readonly policy: CallCapabilityReadPolicy = CALL_CAPABILITY_READ,
    private readonly now: () => number = () => Date.now(),
    purge: PersonCachePurge | null = personCachePurge,
  ) {
    purge?.register((userId) => this.purgePerson(userId));
  }

  /** Every kept reading of the person (each of their conversations) is dropped. */
  purgePerson(userId: string): void {
    for (const key of [...this.kept.keys()]) if (key.startsWith(`${userId}\u0000`)) this.kept.delete(key);
  }

  async forTurn(request: { readonly userId: string; readonly accessToken: string; readonly sessionId: string | null }): Promise<CallCapabilities> {
    const key = `${request.userId}\u0000${request.sessionId ?? ''}`;
    const settled = this.read(request.accessToken, request.sessionId)
      .catch((): CapabilityReadOutcome => ({ outcome: 'FAILED' }))
      .then((read) => {
        this.learn(key, read);
        return read;
      });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bound = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), this.policy.boundMs); });
    const read = await Promise.race([settled, bound]);
    clearTimeout(timer);
    if (read?.outcome === 'READ') return { capabilities: read.capabilities, source: 'READ' };
    if (read?.outcome === 'REFUSED') return { capabilities: UNREAD_TURN_CAPABILITIES, source: 'UNREAD' };
    const kept = this.kept.get(key);
    if (kept && this.now() - kept.at <= this.policy.lastKnownGoodMaxAgeMs) return { capabilities: { states: kept.capabilities.states, topics: NO_TOPICS }, source: 'LAST_KNOWN_GOOD' };
    return { capabilities: UNREAD_TURN_CAPABILITIES, source: 'UNREAD' };
  }

  private learn(key: string, read: CapabilityReadOutcome): void {
    if (read.outcome === 'REFUSED') {
      this.kept.delete(key);
      return;
    }
    if (read.outcome !== 'READ') return;
    this.kept.delete(key);
    this.kept.set(key, { at: this.now(), capabilities: read.capabilities });
    while (this.kept.size > this.policy.maxEntries) this.kept.delete(this.kept.keys().next().value!);
  }
}
