// CROSS-TOPIC-KNOWLEDGE-LINKS-01 - QIR-004 Amendment A3, the token-measured context budget (QAN-BL-INTEL-11; the
// Product Owner's decision, 2026-12-05): "a token-based measured budget (a model-compatible tokenizer or a calibrated
// conservative estimator) ... measure the full serialized request ... no Arabic UTF-8 penalty, no fixed count, no paid
// per-turn token count."
//
// This is the ONE provider-neutral input-token ESTIMATE of QANDEEL. It is pure CPU work: no tokenizer package, no
// network, no provider token-count endpoint, ever (a provider count would be a paid or networked call per turn). It is
// calibrated against provider-REPORTED input tokens (docs/integrated-context-budget-conflict-resolution-v1.md, Amendment
// A3 §A3.3: 27 GPT-6 Luna requests of 2026-12-05 rebuilt offline byte for byte), and it is deliberately CONSERVATIVE:
// on every calibration request it estimates 10 - 15 % ABOVE what the provider reported.
//
// The estimate is a SUM OF PER-CODE-POINT WEIGHTS, in hundredths of a token. Nothing depends on a code point's
// neighbours, so the estimate is exactly ADDITIVE over concatenation: units(a + b) === units(a) + units(b). The integrated
// context assembler relies on that to keep its exact per-source accounting identity (QIR-004) in tokens.
//
// Weights (tokens per code point) and where each comes from (A3 §A3.3):
//   Latin letter         0.19 per UTF-8 byte  Luna's guidance prose fits 0.16 - 0.17 a letter (with spaces at 0.25);
//                                             0.19 is +12 - 18 %. An accented letter (2 bytes) costs 0.38.
//   Arabic letter / mark 0.55                 Luna's reported deltas of nine Arabic messages imply 0.33 - 0.53 a letter
//                                             (median 0.48); 0.55 is at or above every one (+15 % over the median).
//   ASCII space          0.25                 a space mostly merges into the next word; 0.25 keeps a 1-byte space at no
//                                             less than bytes / 4 (see the floor below).
//   ASCII punctuation    0.40                 JSON-heavy context (`","`, `":"` merge); the 230-item memory sweep fits 0.35.
//   digit (any script)   1                    the byte-level upper bound for an ASCII digit; exact for digit-by-digit
//                                             tokenizers, above o200k-style 1-3 digit groups.
//   newline, other space 1                    one token at most each (a run of newlines is often one token).
//   other punctuation    1                    one token at most each (Arabic comma / question mark, typographic quotes).
//   anything else        1 per UTF-8 byte     the byte-level BPE upper bound: no token is shorter than one byte (emoji,
//                                             CJK, other scripts - rare in QANDEEL, never under-counted).
//   per message          7                    role framing of each message, the instructions included (the reported
//                                             two-message deltas imply 4 - 6.5).
//   per request          3                    the reply priming.
//
// THE FLOOR (why the byte ceilings can never bind Arabic): every code point except a Latin letter weighs at least a
// quarter token per UTF-8 byte (Arabic 0.55 per 2 bytes, space 0.25, ASCII punctuation 0.40, digit 1, the rest >= 1 per
// <= 4 bytes). So for any text without Latin letters, UTF8(text) <= 4 x estimate(text): a text within T estimated tokens
// is within 4T bytes, and the QIR-004 byte resource ceilings (exactly 4 bytes per budget token) cannot omit it first.
//
// What it is NOT: not a tokenizer, not a provider's count, not a billing figure (the provider-call ledger, migration 0135,
// is the accounting authority), and not calibrated for DeepSeek's tokenizer (no DeepSeek Arabic count is recorded in the
// repository; its retained, non-default reply path is covered only by the same weights - Amendment A3 §A3.9).

/** Estimate units per token: weights are in hundredths of a token so the sum stays an exact integer. */
export const INPUT_TOKEN_ESTIMATE_SCALE = 100;

export const INPUT_TOKEN_WEIGHTS = {
  LATIN_LETTER_PER_BYTE: 19,
  ARABIC_LETTER: 55,
  ASCII_SPACE: 25,
  ASCII_PUNCTUATION: 40,
  DIGIT: 100,
  NEWLINE_OR_OTHER_SPACE: 100,
  OTHER_PUNCTUATION: 100,
  OTHER_PER_BYTE: 100,
} as const;

/** The floor every class but a Latin letter keeps: a quarter token per UTF-8 byte (see THE FLOOR above). */
export const BYTE_FLOOR_UNITS_PER_BYTE = 25;

/** The role framing of one message (the instructions count as one), in estimate units. */
export const MESSAGE_OVERHEAD_TOKEN_UNITS = 700;
/** The reply priming of one request, in estimate units. */
export const REQUEST_OVERHEAD_TOKEN_UNITS = 300;

const ARABIC = /\p{scx=Arabic}/u;
const LETTER_OR_MARK = /[\p{L}\p{M}]/u;
const LATIN = /\p{scx=Latin}/u;
const DIGIT = /\p{Nd}/u;
const SPACE = /\s/u;
const PUNCTUATION = /\p{P}/u;

function codePointUnits(character: string, codePoint: number): number {
  const w = INPUT_TOKEN_WEIGHTS;
  if (codePoint < 0x80) {
    if ((codePoint >= 0x41 && codePoint <= 0x5a) || (codePoint >= 0x61 && codePoint <= 0x7a)) return w.LATIN_LETTER_PER_BYTE;
    if (codePoint >= 0x30 && codePoint <= 0x39) return w.DIGIT;
    if (codePoint === 0x20) return w.ASCII_SPACE;
    if (codePoint > 0x20 && codePoint < 0x7f) return w.ASCII_PUNCTUATION;
    return w.NEWLINE_OR_OTHER_SPACE; // newline, tab, carriage return and the other control characters
  }
  if (DIGIT.test(character)) return w.DIGIT;
  if (LETTER_OR_MARK.test(character)) {
    // A presentation form (U+FB50 - U+FEFF) is 3 bytes: the floor (a quarter token per byte) applies.
    if (ARABIC.test(character)) return Math.max(w.ARABIC_LETTER, BYTE_FLOOR_UNITS_PER_BYTE * Buffer.byteLength(character, 'utf8'));
    if (LATIN.test(character)) return w.LATIN_LETTER_PER_BYTE * Buffer.byteLength(character, 'utf8');
    return w.OTHER_PER_BYTE * Buffer.byteLength(character, 'utf8');
  }
  if (SPACE.test(character)) return w.NEWLINE_OR_OTHER_SPACE;
  if (PUNCTUATION.test(character)) return w.OTHER_PUNCTUATION;
  return w.OTHER_PER_BYTE * Buffer.byteLength(character, 'utf8');
}

/** The exact, additive estimate of a text in units (hundredths of a token). */
export function inputTokenUnits(text: string): number {
  let units = 0;
  for (const character of text) units += codePointUnits(character, character.codePointAt(0) as number);
  return units;
}

/** Whole tokens for a number of estimate units (rounded up: the estimate never rounds a fraction away). */
export function tokensFromUnits(units: number): number {
  return Math.ceil(units / INPUT_TOKEN_ESTIMATE_SCALE);
}

/** The conservative input-token estimate of one text (content only, no message framing). */
export function estimateInputTokens(text: string): number {
  return tokensFromUnits(inputTokenUnits(text));
}

/**
 * The full serialized request: the instructions (system) message, every conversation message, and the JSON schema of a
 * structured answer when there is one, each with its role framing, plus the reply priming. Output and reasoning are not
 * input: they are reserved separately (integrated-context-budget-contract: MODEL_OUTPUT_RESERVE_TOKENS).
 */
export function estimateSerializedRequestTokens(request: {
  readonly instructions: string;
  readonly messages: ReadonlyArray<string>;
  readonly schema?: unknown;
}): number {
  let units = REQUEST_OVERHEAD_TOKEN_UNITS + MESSAGE_OVERHEAD_TOKEN_UNITS + inputTokenUnits(request.instructions);
  for (const message of request.messages) units += MESSAGE_OVERHEAD_TOKEN_UNITS + inputTokenUnits(message);
  if (request.schema !== undefined) units += MESSAGE_OVERHEAD_TOKEN_UNITS + inputTokenUnits(JSON.stringify(request.schema));
  return tokensFromUnits(units);
}
