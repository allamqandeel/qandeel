// Evaluation harness only (Cognitive Freedom directive, PO 2026-12-22, §11): the verifier's disposition CODES of one
// capture, so a fact, an ending or a correction that was not applied can be told from one the model never proposed.
//
// Inert in the product: it writes only when ANDEEL_EVAL_CAPTURE_DISPOSITIONS names a file AND the process is not a
// production one. No deployment sets that variable; the local evaluation launcher does (isr-stage4-launch.mjs). What is
// written is content-free: verdict codes, counts and the message length. Never a word of the person's, never the model's
// answer, never an id of theirs.
import { appendFileSync } from 'node:fs';

export interface CaptureDispositionSource {
  readonly audit: ReadonlyArray<{ readonly part: string; readonly index: number; readonly verdict: string }>;
  readonly items: ReadonlyArray<{ readonly sources?: { readonly turnIds: readonly string[]; readonly memoryIds: readonly string[] } }>;
  readonly corrections: readonly unknown[];
  readonly ended: readonly unknown[];
  readonly forget: readonly unknown[];
}

export function traceCaptureDispositions(messageChars: number, command: CaptureDispositionSource): void {
  const file = process.env.ANDEEL_EVAL_CAPTURE_DISPOSITIONS;
  if (!file || process.env.NODE_ENV === 'production') return;
  try {
    appendFileSync(file, `${JSON.stringify({
      at: new Date().toISOString(), messageChars,
      verdicts: command.audit.map((entry) => `${entry.part}:${entry.verdict}`),
      kept: command.items.length, corrected: command.corrections.length, ended: command.ended.length, forgotten: command.forget.length,
      citingEarlierTurns: command.items.filter((item) => (item.sources?.turnIds.length ?? 0) > 0).length,
      citingKnownItems: command.items.filter((item) => (item.sources?.memoryIds.length ?? 0) > 0).length,
    })}\n`);
  } catch {
    // The trace never affects a capture.
  }
}
