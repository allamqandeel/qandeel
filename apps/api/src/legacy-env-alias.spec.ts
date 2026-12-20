import { applyLegacyEnvAlias } from './legacy-env-alias';

describe('D-6 legacy env fallback (temporary)', () => {
  it('fills an unset ANDEEL_* name from its QANDEEL_* former name and reports names only', () => {
    const env: NodeJS.ProcessEnv = { QANDEEL_MODEL_ROUTER_MODE: 'deepseek', QANDEEL_X: 'old', ANDEEL_X: 'new', OTHER: '1' };
    expect(applyLegacyEnvAlias(env)).toEqual(['ANDEEL_MODEL_ROUTER_MODE']);
    expect(env.ANDEEL_MODEL_ROUTER_MODE).toBe('deepseek');
    expect(env.ANDEEL_X).toBe('new');
    expect(env.OTHER).toBe('1');
  });

  it('changes nothing when no former name is set', () => {
    const env: NodeJS.ProcessEnv = { ANDEEL_X: 'new' };
    expect(applyLegacyEnvAlias(env)).toEqual([]);
    expect(env).toEqual({ ANDEEL_X: 'new' });
  });
});
