/**
 * RECOVERY-01 Task 9.1, Directive v1.4 §5 — a live call opens its provider connections when it starts. voice/call/ stays
 * provider-free: it only knows that something may be warmed; which origins, and how, is the VoiceModule's
 * (voice/live-call-provider-origins.ts and the call's keep-alive transport). Without the binding nothing is warmed.
 */
export const LIVE_CALL_PROVIDER_WARM_UP = Symbol('LIVE_CALL_PROVIDER_WARM_UP');
export type LiveCallProviderWarmUp = () => void;
