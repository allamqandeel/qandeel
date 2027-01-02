// R3 WP6 (0342): what it edits in two live functions, read from the migration itself, for the earlier verifiers that stand on them (declared re-anchors).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TEXT = readFileSync(new URL('./migrations/0342_r3_wp6_replay_parts_v1.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const GUARDED = ['replay_private.read_my_replay_video_availability_v1(uuid, uuid)', 'replay_private.prepare_my_replay_video_package_v1(uuid, uuid, uuid, text)'];

/** `body` with 0342's edits of `signature` undone, each found once; unchanged where 0342 is not applied. */
export function before0342(signature, body) {
  if (!/\b0342\b/u.test(body)) return body;
  const start = TEXT.indexOf(`SELECT pg_temp.r3_0342_edit('${signature}'`);
  assert.ok(start > 0, `0342 edits ${signature}`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)].reduce((out, [, from, to]) => {
    assert.equal(out.split(to).length, 2, `${signature}: 0342's edit is live once`);
    return out.replace(to, () => from);
  }, body);
}

const INTENTS = ['andeel_reply_intent_private.action_valid_v1(text, jsonb)', 'public.server_record_reply_intents_v1(uuid, uuid, jsonb, jsonb, integer, boolean)'];
const OPEN_ACTION = 'public.open_my_reply_action_v1(uuid)';
/**
 * For 0279's rename proof, inside its rolled-back transaction: the reply-intent functions as 0279 wrote them. `former` is 0279's own statement of the open
 * read, whose answer 0342 gives one more column. Nothing is done where 0342 is not applied.
 */
export async function withoutReplyParts0342(q, rows, former) {
  const [{ applied }] = await rows("SELECT to_regprocedure('replay_private.parts_valid_v1(jsonb)') IS NOT NULL AS applied");
  if (!applied) return;
  for (const fn of INTENTS) {
    const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [fn]);
    const before = before0342(fn, def.replace(/\r\n/gu, '\n'));
    assert.notEqual(before, def, `${fn}: 0342's edits are live`);
    await q(before);
  }
  await q(`DROP FUNCTION ${OPEN_ACTION}`);
  await q(former);
  await q(`ALTER FUNCTION ${OPEN_ACTION} OWNER TO postgres`);
  await q(`REVOKE ALL ON FUNCTION ${OPEN_ACTION} FROM PUBLIC, anon, authenticated, service_role`);
  await q(`GRANT EXECUTE ON FUNCTION ${OPEN_ACTION} TO authenticated`);
}

/**
 * The Replays the fixtures of 0207, 0208 and 0254 make videos of are parts of a conversation, which 0342 refuses a video of (verify-0342 proves it). What those two
 * prove is the video itself, or its erasure, so their fixtures run without that refusal, and it is put back before they end. Answers the act that puts it back.
 */
export async function withoutPartRefusal0342(q, rows) {
  const live = [];
  for (const fn of GUARDED) {
    const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [fn]);
    const before = before0342(fn, def.replace(/\r\n/gu, '\n'));
    if (before !== def) { live.push(def); await q(before); }
  }
  return async () => { for (const def of live) await q(def); };
}
