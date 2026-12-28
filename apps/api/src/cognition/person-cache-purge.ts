/**
 * INTEL-SEMANTIC-REVIEW-01 WP1.0 (contract §4.6 step 6; DEC-11; drill A1-P4): the in-process caches that can hold
 * something derived from a person's conversations are purged AT ONCE when that person's command commits - a pause, a
 * withdrawal, a deletion (a Memory FORGET, a topic, a conversation). Each such cache registers its own purge here, keyed by
 * the person; the command's caller purges after its database commit (a cache refilled before the commit is refilled again
 * from the committed state, which already excludes the item).
 *
 * The signal is this process's. Another API instance's copy of the same cache is held to the guarantee the cache states
 * for itself (a fence re-check at commit, a re-read through the database read filter, or its own short bound); the
 * inventory and the proof of each are in person-cache-purge.spec.ts.
 *
 * A purge never throws into the command that triggered it, and nothing here logs: it holds no content, only callbacks.
 */
export type PersonCachePurger = (userId: string) => void;

export interface PersonUse {
  readonly stands: () => boolean;
  /** The reply itself carried the act out. */
  readonly endedByReply: () => void;
  /** The database refused something of this reply: it is over for this reply, whoever committed the change. */
  readonly end: () => void;
}

/** What a released piece of a reply rests on (0317, 0323): asked again before each sentence of it goes to the voice. `epoch`: the permission number it was written under (null: its message's). */
export interface SpokenUse { readonly stands: () => boolean; readonly end: () => void; readonly epoch: number | null }

export class PersonCachePurge {
  private readonly purgers = new Set<PersonCachePurger>();
  private readonly changes = new Map<string, number>();
  private readonly endings = new Map<string, number>();
  private announce: ((userId: string) => void) | undefined;

  /** Registers one cache's purge; the returned function unregisters it (a cache owner's shutdown). */
  register(purger: PersonCachePurger): () => void {
    this.purgers.add(purger);
    return () => { this.purgers.delete(purger); };
  }

  /** Every registered cache drops what it holds of the person. Returns how many purges ran; one failing stops no other. */
  purgePerson(userId: string): number {
    this.changes.set(userId, this.changesOf(userId) + 1);
    let ran = 0;
    for (const purger of [...this.purgers]) {
      try {
        purger(userId);
        ran += 1;
      } catch {
        // A cache that cannot purge still has its own bound; the command and the other caches are not held back.
      }
    }
    return ran;
  }

  /** They paused, withdrew, deleted or had something forgotten (never a mere correction): the caches are purged, and a reply being written says nothing new. */
  endUse(userId: string): number {
    const ran = this.endedElsewhere(userId);
    try { this.announce?.(userId); } catch { /* another instance still asks the database before anything leaves it */ }
    return ran;
  }

  /** Such an act another instance carried out, and told of (0323). Told of late or never, the database still refuses what is asked for next. */
  endedElsewhere(userId: string): number {
    this.endings.set(userId, (this.endings.get(userId) ?? 0) + 1);
    return this.purgePerson(userId);
  }

  /** How the other instances are told: the person's id, nothing else. */
  tellOthers(announce: ((userId: string) => void) | undefined): void { this.announce = announce; }

  /**
   * The use one reply makes of what was read: it stands until such an act is heard of here. An act the reply itself carries out does not take back its own
   * words.
   */
  useOf(userId: string): PersonUse {
    const count = () => this.endings.get(userId) ?? 0;
    let at = count();
    let over = false;
    return {
      stands: () => !over && count() === at,
      end: () => { over = true; },
      endedByReply: () => { const stood = count() === at; this.endUse(userId); if (stood) at = count(); },
    };
  }

  /** How many changes of the person this process has heard of: a request that is about to leave asks again if it grew (0317). */
  changesOf(userId: string): number { return this.changes.get(userId) ?? 0; }

  /** How many caches are registered (a count; for the specs and the census). */
  get size(): number { return this.purgers.size; }
}

/** The one registry of this process. */
export const personCachePurge = new PersonCachePurge();
