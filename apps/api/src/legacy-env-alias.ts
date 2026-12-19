// ANDEEL FULL IDENTITY MIGRATION-01, decision D-6: a TEMPORARY fallback for the former variable names.
// Every runtime reads ANDEEL_* only. A deployment that still sets QANDEEL_<NAME> keeps working: when
// ANDEEL_<NAME> is unset, it takes the former value, and the process logs each name it carried over
// (names only, never values). REMOVE before commercial release (PO D-6), once every environment is renamed.
const FORMER = 'QANDEEL_';
const CURRENT = 'ANDEEL_';

export function applyLegacyEnvAlias(env: NodeJS.ProcessEnv = process.env): string[] {
  const carried: string[] = [];
  for (const name of Object.keys(env)) {
    if (!name.startsWith(FORMER)) continue;
    const current = CURRENT + name.slice(FORMER.length);
    if (env[current] === undefined) {
      env[current] = env[name];
      carried.push(current);
    }
  }
  return carried.sort();
}

const carried = applyLegacyEnvAlias();
if (carried.length > 0) {
  // eslint-disable-next-line no-console
  console.warn(`[env] D-6 legacy fallback: ${carried.length} ANDEEL_* name(s) taken from QANDEEL_*: ${carried.join(', ')}. Rename them; the fallback is removed before commercial release.`);
}
