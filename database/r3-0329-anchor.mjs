// R3 WP4-B (0329): the definitions 0329 replaced, for the earlier verifiers that pin one of them. Their text moved into shared bodies, so there is no edit
// to undo: the text before it is kept whole in r3-0329-before.sql. verify-migration-0329 runs all of them beside the new ones on the same knowledge.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TEXT = readFileSync(new URL('./r3-0329-before.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
/** signature -> the whole CREATE OR REPLACE statement as it was. */
export const BEFORE_0329 = Object.freeze(Object.fromEntries(TEXT.split('\n--#### ').slice(1).map((part) => {
  const at = part.indexOf('\n'); return [part.slice(0, at), part.slice(at + 1).trimEnd().replace(/;$/u, '\n')];
})));
assert.equal(Object.keys(BEFORE_0329).length, 7, '0329 replaces seven definitions');
const HISTORY = ['cognition_private.analysed_history_v1(uuid,uuid)', 'cognition_private.incomplete_batch_v1(uuid,uuid,integer)', 'cognition_private.require_analysed_history_v1(uuid,uuid,integer,integer)'];
/** Where the text of each lives since 0329. */
export const CORES_0329 = Object.freeze({
  'cognition_private.withheld_spans_but_v1(uuid,uuid)': ['cognition_private.withheld_spans_of_v1(uuid[],uuid)'],
  'public.server_read_interpretation_topics_v1(uuid,uuid)': ['public.server_read_interpretation_topics_v2(uuid,uuid,uuid[],integer)'],
  ...Object.fromEntries(Object.keys(BEFORE_0329).filter((k) => k.includes('_runtime_context_')).map((k) => [k, HISTORY])),
});
export const applied0329 = async (rows) => (await rows("SELECT to_regprocedure('cognition_private.withheld_spans_of_v1(uuid[],uuid)') IS NOT NULL AS ok"))[0].ok;
const isNow = (text) => ['analysed_history_v1', 'withheld_spans_of_v1', 'server_read_interpretation_topics_v2'].some((name) => text.includes(name));

/** The text as it was before 0329 (a whole definition for a whole definition, a body for a body); unchanged where 0329 is not applied or does not replace it. */
export function before0329(signature, text) {
  if (BEFORE_0329[signature] === undefined || !isNow(text)) return text;
  const whole = BEFORE_0329[signature];
  return /^CREATE OR REPLACE FUNCTION/u.test(text) ? whole : whole.split('$function$')[1];
}
/** The signature that holds this one's text now (the first of its bodies), where the database has 0329. */
export async function holder0329(rows, signature) { return CORES_0329[signature] !== undefined && await applied0329(rows) ? CORES_0329[signature][0] : signature; }
/** Everything `signature` runs now: its own definition and its shared bodies'. */
export async function whole0329(rows, signature) {
  const all = [signature, ...(await applied0329(rows) ? CORES_0329[signature] ?? [] : [])];
  return (await Promise.all(all.map(async (fn) => (await rows('SELECT pg_get_functiondef($1::regprocedure) AS d', [fn]))[0].d))).join('\n');
}
