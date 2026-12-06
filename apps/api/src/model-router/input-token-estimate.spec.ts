import {
  BYTE_FLOOR_UNITS_PER_BYTE,
  estimateInputTokens,
  estimateSerializedRequestTokens,
  INPUT_TOKEN_ESTIMATE_SCALE,
  INPUT_TOKEN_WEIGHTS,
  inputTokenUnits,
  MESSAGE_OVERHEAD_TOKEN_UNITS,
  REQUEST_OVERHEAD_TOKEN_UNITS,
  tokensFromUnits,
} from './input-token-estimate';

const utf8 = (text: string): number => Buffer.byteLength(text, 'utf8');

// QIR-004 Amendment A3 (CROSS-TOPIC-KNOWLEDGE-LINKS-01, PO 2026-12-05): the one provider-neutral, conservative input-token
// estimate. Every expected number below is the documented weight table applied by hand (Amendment A3 §A3.3), never a
// tokenizer's output: this suite proves the estimator does what the contract says, not that it equals any provider.
describe('QIR-004 A3 input-token estimate', () => {
  it('weighs Arabic letters at 0.55 each, never by their two UTF-8 bytes', () => {
    const arabic = 'مرحبا'; // 5 letters, 10 bytes
    expect(inputTokenUnits(arabic)).toBe(5 * INPUT_TOKEN_WEIGHTS.ARABIC_LETTER);
    expect(estimateInputTokens(arabic)).toBe(3); // ceil(2.75)
    // Diacritics (marks) are Arabic-script code points and weigh the same.
    expect(inputTokenUnits('مَ')).toBe(2 * INPUT_TOKEN_WEIGHTS.ARABIC_LETTER);
    // An Arabic sentence: 25 letters, 4 spaces, one Arabic question mark.
    const sentence = 'كيف حالك اليوم يا صديقي؟';
    const letters = [...sentence].filter((c) => /\p{L}/u.test(c)).length;
    expect(inputTokenUnits(sentence)).toBe(letters * 55 + 4 * 25 + 100);
  });

  it('weighs English letters at 0.19 a byte, spaces at 0.25, ASCII punctuation at 0.40', () => {
    expect(inputTokenUnits('hello')).toBe(5 * 19);
    expect(inputTokenUnits('hello world.')).toBe(10 * 19 + 25 + 40);
    expect(estimateInputTokens('hello world.')).toBe(3); // ceil(2.55)
    // An accented Latin letter is two bytes: 0.38.
    expect(inputTokenUnits('é')).toBe(2 * 19);
  });

  it('is exactly additive over concatenation (the assembler accounting identity depends on it)', () => {
    const parts = ['صباح الخير', ' - good morning, ', '{"type":"PERSONAL_FACT","content":"يتعلم الألمانية"}', '\n', '😀', '٣ 3'];
    const whole = parts.join('');
    expect(inputTokenUnits(whole)).toBe(parts.reduce((sum, part) => sum + inputTokenUnits(part), 0));
  });

  it('handles mixed Arabic and English text by script, code point by code point', () => {
    const mixed = 'meeting الساعة 3';
    expect(inputTokenUnits(mixed)).toBe(7 * 19 + 25 + 6 * 55 + 25 + 100);
  });

  it('charges digits (any script) one token each, and newlines one token each', () => {
    expect(inputTokenUnits('2026')).toBe(4 * 100);
    expect(inputTokenUnits('٢٠٢٦')).toBe(4 * 100); // Arabic-Indic digits
    expect(inputTokenUnits('\n\n\t')).toBe(3 * 100);
  });

  it('charges emoji and other scripts at the byte-level upper bound: one token per UTF-8 byte', () => {
    expect(inputTokenUnits('😀')).toBe(4 * 100);
    expect(inputTokenUnits('👍🏽')).toBe((4 + 4) * 100); // emoji + skin-tone modifier
    expect(inputTokenUnits('日本')).toBe(2 * 3 * 100);
    expect(inputTokenUnits('“')).toBe(100); // other punctuation
  });

  it('measures JSON context by the same weights (structure punctuation 0.40, keys as Latin letters)', () => {
    const json = JSON.stringify({ type: 'PERSONAL_FACT', content: 'يتعلم', tier: 'CORE' });
    // {"type":"PERSONAL_FACT","content":"يتعلم","tier":"CORE"}
    const latinLetters = 'type'.length + 'PERSONALFACT'.length + 'content'.length + 'tier'.length + 'CORE'.length;
    const punctuation = [...json].filter((c) => /[!-/:-@[-`{-~]/u.test(c)).length; // ASCII punctuation, '_' included
    expect(inputTokenUnits(json)).toBe(latinLetters * 19 + punctuation * 40 + 5 * 55);
  });

  it('presentation forms (3-byte Arabic) keep the quarter-token-per-byte floor', () => {
    expect(utf8('ﻻ')).toBe(3);
    expect(inputTokenUnits('ﻻ')).toBe(Math.max(INPUT_TOKEN_WEIGHTS.ARABIC_LETTER, 3 * BYTE_FLOOR_UNITS_PER_BYTE));
  });

  it('THE FLOOR: any text without Latin letters costs at most 4 UTF-8 bytes per estimated token', () => {
    const samples = [
      'فاكر لما كلمتك عن المدير؟ حصل نفس الموضوع تاني النهارده',
      'ﻻ ﷲ ﷺ', '٢٠٢٦/١٢/٠٥', '😀👍🏽 日本語 Ωμέγα', '{"":[1,2,3],"":"ق"}', '\n\t  ...;;;',
      'مَرْحَبًا بِكُمْ',
    ];
    for (const text of samples) {
      expect(/[A-Za-z]/u.test(text)).toBe(false);
      expect(utf8(text) * BYTE_FLOOR_UNITS_PER_BYTE).toBeLessThanOrEqual(inputTokenUnits(text));
    }
    // A Latin letter is the one exception (0.19 per byte): Latin-heavy text CAN reach a byte ceiling first.
    expect(utf8('abcd') * BYTE_FLOOR_UNITS_PER_BYTE).toBeGreaterThan(inputTokenUnits('abcd'));
  });

  it('rounds units up to whole tokens and never rounds a fraction away', () => {
    expect(tokensFromUnits(0)).toBe(0);
    expect(tokensFromUnits(1)).toBe(1);
    expect(tokensFromUnits(INPUT_TOKEN_ESTIMATE_SCALE)).toBe(1);
    expect(tokensFromUnits(INPUT_TOKEN_ESTIMATE_SCALE + 1)).toBe(2);
    expect(estimateInputTokens('')).toBe(0);
  });

  it('estimates the FULL serialized request: instructions, every message, schema, role and priming overhead', () => {
    const instructions = 'You are QANDEEL.';
    const messages = ['صباح الخير', 'good morning'];
    const schema = { type: 'object', properties: { reply: { type: 'string' } } };
    const expected = REQUEST_OVERHEAD_TOKEN_UNITS
      + MESSAGE_OVERHEAD_TOKEN_UNITS + inputTokenUnits(instructions)
      + messages.reduce((sum, m) => sum + MESSAGE_OVERHEAD_TOKEN_UNITS + inputTokenUnits(m), 0)
      + MESSAGE_OVERHEAD_TOKEN_UNITS + inputTokenUnits(JSON.stringify(schema));
    expect(estimateSerializedRequestTokens({ instructions, messages, schema })).toBe(tokensFromUnits(expected));
    // Overheads are counted even when the content is empty: the request is never estimated at zero.
    expect(estimateSerializedRequestTokens({ instructions: '', messages: [''] })).toBe(tokensFromUnits(REQUEST_OVERHEAD_TOKEN_UNITS + 2 * MESSAGE_OVERHEAD_TOKEN_UNITS));
  });

  it('is pure: no tokenizer package and no provider token-count call in the module', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const source: string = require('fs').readFileSync(require('path').join(__dirname, 'input-token-estimate.ts'), 'utf8');
    const code = source.split('\n').filter((line) => !line.trimStart().startsWith('//') && !line.trimStart().startsWith('*') && !line.trimStart().startsWith('/**')).join('\n');
    expect(code).not.toMatch(/\bimport\b|\brequire\(|tiktoken|encoding_for_model|countTokens|input_tokens|inputTokens|fetch\(/u);
  });
});
