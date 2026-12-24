/**
 * ISR-01 Stage 5, Steps 2 and 3: a forgetting was asked for (or confirmed) in this process. The host that finds the words
 * registers here and starts at once, so they are usually found before the person has answered. The signal is only haste: the
 * request is durable (0297, forget_scopes), the host's own round finds it too, and until the words are found everything they
 * could be in is withheld.
 */
export type ForgettingAsked = (userId: string) => void;

class ForgettingAskedSignal {
  private listener: ForgettingAsked | null = null;

  listen(listener: ForgettingAsked): () => void {
    this.listener = listener;
    return () => { if (this.listener === listener) this.listener = null; };
  }

  asked(userId: string): void {
    try { this.listener?.(userId); } catch { /* the durable request stands */ }
  }
}

export const forgettingAsked = new ForgettingAskedSignal();
