// R3 WP2 (0328): the definitions 0328 replaced, for the earlier verifiers that pin one of them. 0328 writes them anew (V1's and V2's text moved into two private
// cores), so there is no edit to undo: the text before it is kept whole in r3-0328-before.sql. Its two name readers are derived from their origin statements by
// verify-migration-0210 (T0d), and verify-migration-0328 (P10) runs all of them beside the new ones on the same knowledge.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TEXT = readFileSync(new URL('./r3-0328-before.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
/** signature -> the whole CREATE OR REPLACE statement as it was. */
export const BEFORE_0328 = Object.freeze(Object.fromEntries(TEXT.split('\n--#### ').slice(1).map((part) => {
  const at = part.indexOf('\n'); return [part.slice(0, at), part.slice(at + 1).trimEnd().replace(/;$/u, '\n')];
})));
assert.equal(Object.keys(BEFORE_0328).length, 7, '0328 replaces seven definitions');
/** Where the text of the two projections lives since 0328. */
export const CORE_0328 = Object.freeze({
  'public.get_session_historical_projection_v1(uuid,integer)': 'public.session_knowledge_at_v1(uuid,integer,uuid[])',
  'public.get_session_historical_projection_v2(uuid,integer)': 'public.live_map_at_v1(uuid,integer,uuid[],uuid[])',
});
const isNow = (signature, text) => /0328/u.test(text) || Object.values(CORE_0328).some((core) => text.includes(core.split('(')[0]));

/** The text as it was before 0328 (a whole definition for a whole definition, a body for a body); unchanged where 0328 is not applied or does not replace it. */
export function before0328(signature, text) {
  const key = Object.keys(BEFORE_0328).find((k) => k === signature || k.split('(')[0] === signature);
  if (key === undefined || !isNow(key, text)) return text;
  const whole = BEFORE_0328[key];
  if (/^CREATE OR REPLACE FUNCTION/u.test(text)) return whole;
  const [, body] = whole.split('$function$'); assert.ok(body, key); return body;
}
/** The function that holds this signature's text now, where the database has 0328. */
export async function holder0328(rows, signature) {
  const core = CORE_0328[signature]; if (core === undefined) return signature;
  return (await rows('SELECT to_regprocedure($1) IS NOT NULL AS there', [core]))[0].there ? core : signature;
}
