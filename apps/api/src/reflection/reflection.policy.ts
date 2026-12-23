/** Workload, never meaning: when to look, how much one request reads, how long it may take. */
export const REFLECTION_POLICY = Object.freeze({
  intervalMs: 5_000, perAsk: 8, quietMs: 300_000, leaseMs: 180_000, timeoutMs: 120_000, maxOutputTokens: 16_000,
  /** One stretch, and each part of what is known beside it (the database's own over-estimate of tokens). */
  stretchTokens: 12_000, knownTokens: 6_000,
  /** Unlearned words come due before they leave the conversation window of their surface. */
  textTokens: 6_000, callTokens: 1_100,
  /** Joining and splitting wait for a pause; the conversation's own is five minutes. */
  laterMs: 600_000,
});
export type ReflectionPolicy = { readonly [K in keyof typeof REFLECTION_POLICY]: number };
