import { FocusResolutionProviderError } from './focus-resolution-provider.types';
import { MAX_FOCUS_ANSWER_CHARS, readFocusResolutionProposal } from './focus-resolution-proposal-reader';

const code = (content: unknown): string => {
  try {
    readFocusResolutionProposal(content);
  } catch (error) {
    if (error instanceof FocusResolutionProviderError) return error.code;
    throw error;
  }
  return 'READ';
};

describe('readFocusResolutionProposal (INTEL-RECOVERY-01, provider-neutral)', () => {
  it('reads any JSON object - field checking is the normaliser\'s job, not the reader\'s', () => {
    expect(readFocusResolutionProposal('{"functions":["ASK"],"extra":1}')).toEqual({ functions: ['ASK'], extra: 1 });
    expect(readFocusResolutionProposal('{}')).toEqual({});
  });

  it('tolerates a fenced JSON answer, which some providers wrap around JSON output', () => {
    expect(readFocusResolutionProposal('```json\n{"functions":["ASK"]}\n```')).toEqual({ functions: ['ASK'] });
    expect(readFocusResolutionProposal('```\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('refuses only what is not one JSON object', () => {
    for (const content of [undefined, null, 42, '', 'not json', '[]', '"text"', 'null', '{"a":', 'x'.repeat(MAX_FOCUS_ANSWER_CHARS + 1)]) {
      expect(code(content)).toBe('INVALID_STRUCTURED_OUTPUT');
    }
  });
});
