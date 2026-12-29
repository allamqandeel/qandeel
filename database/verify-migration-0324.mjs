// Real-PostgreSQL verifier for migration 0324 (Protection & Memory Control Completion; QAN-BL-INTEL-47): what waits to be read is told without what was forgotten.
// Synthetic data only; no provider. No message here has been divided unless a scenario says so: that is analysis that is late, interrupted or failed.
//   C0  the function keeps its rights: the server only
//   R1  the message right after a forgetting: the request to forget is not in it, named or not yet named; an unrelated message before it that waits still is
//   R2  several messages in a row before any analysis: never the forgotten matter, always the others
//   R3  a request that also said something else: that stays, the matter does not
//   R4  the request itself, not confirmed or refused: given as before, so that Luna understands it
//   R5  the message divided: no longer told, as before
//   R6  a context put together before the forgetting may not be sent after it, on another connection too; read again, it is clean
//   R7  the neighbouring doors at that same moment: history, the start of a reading, retrieval of what was said, the material of a reflection
//   R8  another person's forgetting hides nothing; and what was said is unchanged where the person and Replay read it
//   N1  NEGATIVE CONTROL: as 0303 wrote it, the forgotten words are given (after a finished and after an unfinished search)
//   N2  NEGATIVE CONTROL: the withholding taken away from the words themselves, R2 fails
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, commandOf, continuity, control, count, erase, exchange, finalize, newSession, one, open, q, replica, rows, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';

const MATTER = 'رسبت في امتحان السواقة';
const ASKED = `انسى إني ${MATTER}`;
const OTHER = 'عايز أفصل موضوع الشغل عن موضوع البيت';
const MARK = '[removed at their request]';
const direct = async (sql, v) => (await q(sql, v)).rows;
const someone = async () => { const u = await unifiedPerson(); return { u, s: await newSession(u) }; };
const waits = async (x) => (await continuity(x.u, x.s)).notWorkedThrough ?? [];
const clean = (value, why) => assert.ok(!JSON.stringify(value).includes(MATTER), `${why}: ${JSON.stringify(value)}`);
const head = async (u) => Number((await one('SELECT coalesce((SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1), 1) AS e', [u])).e);
const scopeOf = (u) => one('SELECT state, named_at FROM cognition_private.forget_scopes WHERE user_id = $1', [u]);

/** Asked for in words, then a yes, exactly as the application does it. The search for the words has not run yet. */
async function ask(x, words = ASKED) {
  x.asked = await exchange(x.u, x.s, words);
  assert.equal(await open(x.u, x.asked, 'FORGET', words, []), 'OPENED');
}
async function confirm(x) {
  x.yes = await turn(x.u, x.s, { content: `أيوه، انسى إني ${MATTER}`, status: 'GENERATING' });
  assert.equal((await finalize(x.u, x.s, x.yes, { outcome: 'TARGET_NOT_FOUND', answers: (await commandOf(x.asked)).id }))[0].outcome, 'TARGET_NOT_FOUND');
  assert.equal((await scopeOf(x.u)).state, 'CONFIRMED');
}
/** The search for the words, finished: the whole of these messages, or only the matter in them. */
async function name(x, turns, { whole = true } = {}) {
  const scope = (await direct('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [x.u]))[0].s;
  const words = scope.turns.filter((t) => turns.includes(t.turnId)).map((t) => {
    const at = whole ? 0 : Array.from(t.content.slice(0, t.content.indexOf(MATTER))).length;
    return { turnId: t.turnId, start: at, end: at + Array.from(whole ? t.content : MATTER).length };
  });
  await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [scope.scopeId, scope.userId, scope.originTurnIds, JSON.stringify(words), [], scope.attempt]);
  assert.ok((await scopeOf(x.u)).named_at, 'the search is finished');
}
const divided = (x, t) => replica(() => q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
  SELECT gen_random_uuid(), t.user_id, t.session_id, t.id, sha256(convert_to(t.id::text, 'UTF8')), sha256(convert_to(t.content, 'UTF8')), 1, 'v1', 'v1', 'SYNTHETIC', 'synthetic', 'v1' FROM public.conversation_turns t WHERE t.id = $1`, [t]));
/** The function as 0303 left it: the migration's own edits, taken back one by one. */
const asBefore = async () => {
  const sql = readFileSync(new URL('./migrations/0324_protection_memory_control_unread_messages_v1.sql', import.meta.url), 'utf8').replaceAll('\r', '');
  const texts = [...sql.matchAll(/\$e\$([\s\S]*?)\$e\$/gu)].map((m) => m[1]);
  assert.equal(texts.length, 4, 'two edits, each from and to');
  const { now } = await one("SELECT replace(pg_get_functiondef('public.server_reply_continuity_v1(uuid,uuid,text)'::regprocedure), E'\\r', '') AS now");
  let old = now;
  for (const [from, to] of [[texts[0], texts[1]], [texts[2], texts[3]]]) {
    const parts = old.split(to);
    assert.equal(parts.length, 2, 'the edit is there once');
    old = parts.join(from);
  }
  assert.notEqual(old, now, 'the control really is the older text');
  await q(old);
};

async function scenarios(report) {
  await section(report, 'C0 rights', async () => {
    const r = await one(`SELECT has_function_privilege('service_role', f, 'EXECUTE') AS s, has_function_privilege('authenticated', f, 'EXECUTE') AS u, has_function_privilege('anon', f, 'EXECUTE') AS n, p.prosecdef AS d
      FROM (SELECT 'public.server_reply_continuity_v1(uuid,uuid,text)'::regprocedure AS f) x JOIN pg_proc p ON p.oid = x.f`);
    assert.deepEqual(r, { s: true, u: false, n: false, d: true });
  });

  for (const searched of [false, true]) await section(report, `R1 the next message, ${searched ? 'the search finished' : 'the search still to come'}`, async () => {
    const x = await someone();
    await ask(x); await confirm(x);
    if (searched) await name(x, [x.asked]);
    const other = await exchange(x.u, x.s, OTHER);
    await turn(x.u, x.s, { content: 'صباح الخير', status: 'GENERATING' });
    const told = await continuity(x.u, x.s);
    clean(told, 'nothing of the whole answer holds it');
    assert.deepEqual(told.notWorkedThrough, [OTHER], 'what waits and was not forgotten is still told');
    assert.ok(other);
  });

  await section(report, 'R2 several messages before any analysis', async () => {
    const x = await someone();
    await ask(x); await confirm(x);
    const said = [];
    for (let i = 1; i <= 5; i += 1) {
      await exchange(x.u, x.s, `رسالة عادية رقم ${i}`);
      const now = await waits(x);
      clean(now, `after message ${i}`);
      assert.deepEqual(now, said.slice(-3), `after message ${i}`);
      said.push(`رسالة عادية رقم ${i}`);
      if (i === 3) await name(x, [x.asked]);
    }
  });

  await section(report, 'R3 a request that also said something else', async () => {
    const x = await someone();
    await ask(x, `${ASKED}، و${OTHER}`); await confirm(x); await name(x, [x.asked], { whole: false });
    await turn(x.u, x.s, { content: 'تمام', status: 'GENERATING' });
    const now = await waits(x);
    clean(now, 'the matter');
    assert.equal(now.length, 1);
    assert.ok(now[0].includes(OTHER) && now[0].includes(MARK), now[0]);
  });

  await section(report, 'R4 not confirmed, or refused', async () => {
    const x = await someone();
    await ask(x);
    await turn(x.u, x.s, { content: 'ثانية واحدة', status: 'GENERATING' });
    assert.deepEqual(await waits(x), [ASKED], 'an open request is given as it was said');
    const y = await someone();
    await ask(y);
    const no = await turn(y.u, y.s, { content: 'لا خلاص سيبها', status: 'GENERATING' });
    assert.equal((await finalize(y.u, y.s, no, { outcome: 'CLARIFICATION_DECLINED', answers: (await commandOf(y.asked)).id }))[0].outcome, 'CLARIFICATION_DECLINED');
    await turn(y.u, y.s, { content: 'المهم', status: 'GENERATING' });
    assert.deepEqual(await waits(y), [ASKED, 'لا خلاص سيبها'], 'nothing was forgotten: nothing is hidden');
  });

  await section(report, 'R5 the message divided', async () => {
    const x = await someone();
    const first = await exchange(x.u, x.s, OTHER);
    await turn(x.u, x.s, { content: 'تمام', status: 'GENERATING' });
    assert.deepEqual(await waits(x), [OTHER]);
    await divided(x, first);
    assert.deepEqual(await waits(x), []);
  });

  await section(report, 'R6 a context put together before the forgetting', async () => {
    const x = await someone();
    await ask(x);
    const waiting = await turn(x.u, x.s, { content: 'سؤال تاني', status: 'GENERATING' });
    const before = await head(x.u);
    assert.deepEqual(await waits(x), [ASKED]);
    await confirm(x);
    const begin = async (epoch, run) => (await run("SELECT * FROM public.begin_ai_provider_call_v4($1, $2, $3, $4, 'OPENAI', 'gpt-6-luna', 'OPENAI_RESPONSES_CREATE', 'CONVERSATION_REPLY', 'FAST', $5)", [randomUUID(), x.u, x.s, waiting, epoch]))[0].begin_outcome;
    assert.equal(await begin(before, direct), 'KNOWLEDGE_CHANGED');
    const b = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await b.connect();
    try {
      const other = async (sql, v) => (await b.query(sql, v)).rows;
      assert.equal(await begin(before, other), 'KNOWLEDGE_CHANGED', 'nor from another server');
      clean((await other("SELECT public.server_reply_continuity_v1($1, $2, 'UTC') AS k", [x.u, x.s]))[0].k, 'read again there');
      assert.equal(await begin(await head(x.u), other), 'BEGUN');
    } finally { await b.end(); }
  });

  await section(report, 'R7 the neighbouring doors', async () => {
    const x = await someone();
    await ask(x); await confirm(x);
    for (const step of ['before the search', 'after it']) {
      const shown = await server('SELECT * FROM public.server_withheld_words_v1($1, $2)', [x.u, x.s]);
      const words = await rows('SELECT id, content FROM public.conversation_turns WHERE session_id = $1', [x.s]);
      clean(words.map((t) => shown.find((r) => r.turn_id === t.id)?.words ?? t.content), `the history, ${step}`);
      for (const t of [x.asked, x.yes]) assert.equal((await server('SELECT public.server_read_begin_v1($1, $2::uuid[]) AS r', [x.u, [t]]))[0].r.withheld, true, `a reading of it asks no model, ${step}`);
      clean(await rows('SELECT cognition_private.said_elsewhere_v1($1, $2, 8) AS s', [x.u, await newSession(x.u)]), `what was said elsewhere, ${step}`);
      if (step === 'before the search') await name(x, [x.asked]);
    }
  });

  await section(report, "R8 another person's, and what was said", async () => {
    const [x, y] = [await someone(), await someone()];
    await ask(x); await exchange(y.u, y.s, ASKED); await confirm(x); await name(x, [x.asked]);
    await turn(y.u, y.s, { content: 'تمام', status: 'GENERATING' });
    assert.deepEqual(await waits(y), [ASKED], 'the same words of somebody else are theirs');
    assert.equal((await one('SELECT content FROM public.conversation_turns WHERE id = $1', [x.asked])).content, ASKED);
  });

  for (const searched of [true, false]) await section(report, `N1 NEGATIVE CONTROL: as 0303 wrote it, the search ${searched ? 'finished' : 'still to come'}`, async () => {
    const x = await someone();
    await ask(x); await confirm(x);
    if (searched) await name(x, [x.asked]);
    await turn(x.u, x.s, { content: 'صباح الخير', status: 'GENERATING' });
    const read = async () => (await direct("SELECT public.server_reply_continuity_v1($1, $2, 'UTC') AS k", [x.u, x.s]))[0].k;
    clean(await read(), 'now');
    await control(async () => { await asBefore(); assert.ok(JSON.stringify((await read()).notWorkedThrough).includes(MATTER), 'the forgotten words are given'); });
  });

  await section(report, 'N2 NEGATIVE CONTROL: words shown without asking', async () => {
    const x = await someone();
    await ask(x); await confirm(x); await turn(x.u, x.s, { content: 'صباح الخير', status: 'GENERATING' });
    await control(async () => {
      await q('CREATE OR REPLACE FUNCTION cognition_private.shown_words_v1(p_user_id uuid, p_turn_id uuid, p_content text) RETURNS text LANGUAGE sql STABLE AS $$ SELECT p_content $$');
      assert.ok(JSON.stringify((await direct("SELECT public.server_reply_continuity_v1($1, $2, 'UTC') AS k", [x.u, x.s]))[0].k).includes(MATTER));
    });
  });
}

runVerifier('0324', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0324', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); assert.equal(await count('SELECT count(*) FROM cognition_private.forget_scopes'), 0); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
