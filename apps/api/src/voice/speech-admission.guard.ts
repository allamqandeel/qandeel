import type { SpeechSynthesisFailure } from './speech-synthesis.adapter';

/**
 * S8B-04 (CP1, contract v1.2 §9.3, AC-11) — the per-instance protection in front of the paid route. Provider-agnostic; the
 * route supplies its limits (Vertex: VERTEX_SPEECH_LIMITS, every value PROPOSED, a governed setting, not a capacity
 * measurement):
 *   - admission: at most 4 syntheses running and 8 waiting; a waiter gets a slot within 1 s or is refused;
 *   - a circuit breaker: 5 capacity / system errors within 60 s open it for 30 s; while open, every request is refused at
 *     once, before any database write or provider call.
 * A refusal is immediate and carries only its class. The per-user bound (one listen, two segments synthesizing) is the
 * database's (0187), so it holds across instances.
 */
export type AdmissionRefusal = 'QUEUE_FULL' | 'QUEUE_TIMEOUT' | 'CIRCUIT_OPEN' | 'RATE_LIMITED';

export class SpeechAdmissionRefused extends Error {
  constructor(readonly refusal: AdmissionRefusal) {
    super(`SPEECH_ADMISSION_${refusal}`);
    this.name = 'SpeechAdmissionRefused';
  }
}

export type ReleaseSlot = () => void;

/**
 * RECOVERY-01 Task 9.1 (closure; QAN-BL-VOICE-10): the instance's request RATE toward the provider. Gemini TTS (Dynamic
 * Shared Quota, no fixed per-project limit) refuses with 429 at a capacity that MOVES and favours smooth traffic: in the
 * closure's real runs the first 429 came after 21 accepted requests in a minute once, after 11 – 13 another time; two
 * concurrent calls drew 55 429s of 90 requests, and per-segment retries multiplied them. A count ceiling over a rolling
 * minute was tried on the real route and REJECTED: lowered to the provider's count after a 429, it let nothing start for
 * 32 s, and whole replies became recovery lines. So the rate is a token bucket:
 *   - requests are spaced at `perMinute` (beginning there; never above it), with at most `burst` started back to back;
 *   - a 429 multiplies the rate by `overloadedFactor` (never below `minPerMinute`), empties the burst, and pauses every
 *     start for the provider's own Retry-After when it names one, otherwise `overloadedCooldownMs` - instead of each
 *     segment retrying on its own. Every whole minute without a 429 adds one request a minute back. The refused request's
 *     token is returned (it used no capacity);
 *   - a reply's FIRST segment (the person waiting in silence; a Listen) is never held by the pacing, only by a cooldown;
 *     it borrows its token (the bucket may go down to `-burst`), so later segments yield to it;
 *   - waiting later segments are served by when their call's audio runs out, earliest first: the fairness between calls.
 * A wait never reaches the provider and writes nothing. Values are PROPOSED (a governed setting).
 */
export interface SpeechRateLimits {
  /** Requests a minute, at the start and at most. */
  readonly perMinute: number;
  /** The lowest the rate is brought down to by 429s. */
  readonly minPerMinute: number;
  /** Requests that may start back to back. */
  readonly burst: number;
  /** A 429 multiplies the rate by this (0 < factor < 1). */
  readonly overloadedFactor: number;
  readonly overloadedCooldownMs: number;
}

/** What one admission asks for; every field is optional (a request with none is a first segment with the default wait). */
export interface SpeechAdmissionRequest {
  /** A reply's first segment (or a Listen): never held by the pacing (only by a 429 cooldown); served before any later one. */
  readonly first?: boolean;
  /**
   * For a later segment: the audio its reply still has to play before it, in ms. The waiter is served by the instant that
   * audio runs out (now + this, fixed when it starts waiting): the earliest first, across calls, and within one call
   * always in segment order (a later segment's instant is never earlier).
   */
  readonly neededInMs?: number;
  /** How long the request may wait for the rate; past it, RATE_LIMITED. Default: `maxQueueWaitMs`. */
  readonly maxRateWaitMs?: number;
  /** The wait ends at the abort (RATE_LIMITED): a reply that is gone asks for nothing. */
  readonly signal?: AbortSignal;
}

export interface SpeechAdmissionLimits {
  /** Absent: no rate bound (the instance's concurrency and breaker only). */
  readonly rate?: SpeechRateLimits;
  readonly maxInFlight: number;
  readonly maxQueued: number;
  readonly maxQueueWaitMs: number;
  readonly breakerErrors: number;
  readonly breakerWindowMs: number;
  readonly breakerOpenMs: number;
}

export class SpeechAdmissionGuard {
  private inFlight = 0;
  private readonly waiters: Array<{ grant: () => void }> = [];
  private errors: number[] = [];
  private openUntil = 0;
  private cooldownUntil = 0;
  private tokens: number | null = null;
  private refilledAt = 0;
  private perMinute: number | null = null;
  private raisedAt = 0;
  private rateWaiters: RateWaiter[] = [];
  private rateTimer: ReturnType<typeof setTimeout> | null = null;
  private arrivals = 0;

  constructor(private readonly limits: SpeechAdmissionLimits, private readonly now: () => number = Date.now) {}

  get circuitOpen(): boolean {
    return this.now() < this.openUntil;
  }

  /** RECOVERY-01 Task 9.1 (VOICE-10): how long the open breaker still refuses (0 when closed). */
  get openForMs(): number {
    return Math.max(0, this.openUntil - this.now());
  }

  /** A slot, or an immediate refusal (open breaker, full queue) or one after the bounded wait (rate, then slot). */
  async enter(request: SpeechAdmissionRequest = {}): Promise<ReleaseSlot> {
    if (this.circuitOpen) throw new SpeechAdmissionRefused('CIRCUIT_OPEN');
    if (this.limits.rate) await this.takeRate(this.limits.rate, request);
    if (this.inFlight < this.limits.maxInFlight) {
      this.inFlight += 1;
      return this.releaser();
    }
    if (this.waiters.length >= this.limits.maxQueued) throw new SpeechAdmissionRefused('QUEUE_FULL');
    return new Promise<ReleaseSlot>((resolve, reject) => {
      const waiter = {
        grant: () => {
          clearTimeout(timer);
          resolve(this.releaser());
        },
      };
      const timer = setTimeout(() => {
        const at = this.waiters.indexOf(waiter);
        if (at >= 0) this.waiters.splice(at, 1);
        reject(new SpeechAdmissionRefused('QUEUE_TIMEOUT'));
      }, this.limits.maxQueueWaitMs);
      this.waiters.push(waiter);
    });
  }

  /** Counts a failed attempt toward the breaker when it is a capacity or system error; a 429 pauses every start. */
  recordFailure(failure: SpeechSynthesisFailure): void {
    const rate = this.limits.rate;
    if (rate && failure.kind === 'OVERLOADED' && !failure.permanent) {
      const now = this.now();
      this.cooldownUntil = Math.max(this.cooldownUntil, now + (failure.retryAfterMs ?? rate.overloadedCooldownMs));
      // The refused request used none of the provider's capacity (its token comes back), but the rate was too high for it
      // now: slower from here, no stored burst.
      this.refill(rate, now);
      this.perMinute = Math.max(rate.minPerMinute, this.currentPerMinute(rate, now) * rate.overloadedFactor);
      this.raisedAt = now;
      this.tokens = Math.min(0, (this.tokens ?? 0) + 1);
      this.serveRate();
    }
    if (!failure.capacityOrSystem) return;
    const now = this.now();
    this.errors = this.errors.filter((t) => now - t < this.limits.breakerWindowMs);
    this.errors.push(now);
    if (this.errors.length >= this.limits.breakerErrors) {
      this.openUntil = now + this.limits.breakerOpenMs;
      this.errors = [];
    }
  }

  /** Resolves when this request may start (its start is then counted); RATE_LIMITED past its wait or at its abort. */
  private takeRate(rate: SpeechRateLimits, request: SpeechAdmissionRequest): Promise<void> {
    if (request.signal?.aborted) return Promise.reject(new SpeechAdmissionRefused('RATE_LIMITED'));
    return new Promise<void>((resolve, reject) => {
      const leave = () => {
        clearTimeout(timer);
        request.signal?.removeEventListener('abort', refuse);
        const at = this.rateWaiters.indexOf(waiter);
        if (at >= 0) this.rateWaiters.splice(at, 1);
      };
      const refuse = () => {
        leave();
        reject(new SpeechAdmissionRefused('RATE_LIMITED'));
        this.serveRate();
      };
      const waiter: RateWaiter = {
        first: request.first ?? true, neededAt: this.now() + Math.max(0, request.neededInMs ?? 0), arrival: this.arrivals++,
        grant: () => {
          leave();
          this.tokens = Math.max(-rate.burst, (this.tokens ?? rate.burst) - 1);
          resolve();
        },
      };
      const timer = setTimeout(refuse, Math.max(0, request.maxRateWaitMs ?? this.limits.maxQueueWaitMs));
      request.signal?.addEventListener('abort', refuse, { once: true });
      this.rateWaiters.push(waiter);
      this.serveRate();
    });
  }

  /** How long until a start is allowed for this class (0: now). */
  private rateFreeInMs(rate: SpeechRateLimits, first: boolean): number {
    const now = this.now();
    if (now < this.cooldownUntil) return this.cooldownUntil - now;
    if (first) return 0;
    const tokens = this.refill(rate, now);
    if (tokens >= 1) return 0;
    return Math.max(1, Math.ceil(((1 - tokens) * 60_000) / this.currentPerMinute(rate, now)));
  }

  /** The bucket now (full at the start), refilled at the current rate. */
  private refill(rate: SpeechRateLimits, now: number): number {
    const perMinute = this.currentPerMinute(rate, now);
    const tokens = this.tokens === null ? rate.burst : Math.min(rate.burst, this.tokens + ((now - this.refilledAt) * perMinute) / 60_000);
    this.tokens = tokens;
    this.refilledAt = now;
    return tokens;
  }

  /** The rate now: lowered by 429s, raised by one a minute for every whole minute without one. */
  private currentPerMinute(rate: SpeechRateLimits, now: number): number {
    if (this.perMinute === null) return rate.perMinute;
    const minutes = Math.floor((now - this.raisedAt) / 60_000);
    if (minutes > 0) {
      this.perMinute = Math.min(rate.perMinute, this.perMinute + minutes);
      this.raisedAt += minutes * 60_000;
      if (this.perMinute >= rate.perMinute) this.perMinute = null;
    }
    return this.perMinute ?? rate.perMinute;
  }

  /** Grants every waiter that may start now, most urgent first; otherwise wakes when the most urgent one may. */
  private serveRate(): void {
    const rate = this.limits.rate;
    if (this.rateTimer) clearTimeout(this.rateTimer);
    this.rateTimer = null;
    if (!rate) return;
    for (;;) {
      const next = [...this.rateWaiters].sort((a, b) => Number(b.first) - Number(a.first) || a.neededAt - b.neededAt || a.arrival - b.arrival)[0];
      if (!next) return;
      const wait = this.rateFreeInMs(rate, next.first);
      if (wait > 0) {
        this.rateTimer = setTimeout(() => this.serveRate(), wait);
        return;
      }
      next.grant();
    }
  }

  private releaser(): ReleaseSlot {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const next = this.waiters.shift();
      // The slot passes straight to the next waiter (still counted in flight); otherwise it is freed.
      if (next) next.grant();
      else this.inFlight -= 1;
    };
  }
}

interface RateWaiter {
  readonly first: boolean;
  readonly neededAt: number;
  readonly arrival: number;
  readonly grant: () => void;
}
