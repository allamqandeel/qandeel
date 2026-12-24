// RETIRED by ISR-01 Stage 5 (CA-S5): both guidances it compared are the former text guidance; a voice note and a call receive the one Personal instruction set.
// It is not rebuilt: running it says so and exits. Its code is in this file's history before Stage 5; below is what it did.
//
/**
 * RECOVERY-01 Task 8 (Final Completion directive, 2026-12-07, §4 B) — the old-versus-new performance-direction comparison
 * through GPT-6 Luna (operator-only; never a CI step). Run ONLY by scripts/voice-recovery-01/t8-launch.mjs, under the
 * CTKL-01 network and spend guard (`--require scripts/ctkl-01/openai-guard.cjs`): HTTPS to api.openai.com/v1/responses
 * only, every request reserved before a byte is sent, the stage's cap enforced by the guard.
 *
 * For each of the ten synthetic cases (t8-cases.ts), two streams through the REAL reply router and the REAL incremental
 * release guard, in order:
 *   BASELINE - the guidance as it was before Task 8: the text guidance + TM-01 (voice note) / + TM-02 only (call), from
 *              the reviewed base 3818d096, verbatim (BASELINE_TM_01 below);
 *   TASK8    - the production guidance now: withVoiceNoteChannel (TM-04) / withSpokenCallReply (TM-02 + TM-04).
 * Measured: time to the first released text, the provider's first delta, total time, reported tokens and cost; the
 * performance written (language, directions, their offsets), the released pieces with their per-piece performance (for the
 * speech stage), and the leak checks (no marker, label or direction text in any visible piece). Synthetic only; the
 * replies are written beside the result for the review (no personal data exists in them).
 */
export {};
console.error('[t8 brain] RETIRED by ISR-01 Stage 5: the guidance it compared is no longer what a reply receives. Nothing ran.');
process.exit(3);
