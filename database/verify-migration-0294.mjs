// Real-PostgreSQL verifier for migration 0294 (INTEL-SEMANTIC-REVIEW-01, ARC 2 Stage 5, QAN-BL-INTEL-43): the write fence
// reads the person's barred set once for a question, and answers exactly as before. Synthetic rows only.
//
//   C0  both functions STABLE internals no application role runs; the derived Readings are the live text of 0263 plus exactly
//       the declared edits; the query of what is held for review is 0290's
//   E1  EQUIVALENCE on 30 seeded random worlds of two people (marks, deletion closures, kept items of open and finished runs,
//       recorded sources reviewed or not, corrected / ended / forgotten sources, the person's own acts, Readings on Memories
//       and topics): old and new text return the same sets, and the fence's answer is the same for every Reading
//   W1  the work: one question reads what is held for review once and asks the bar of no single item, however many Memories
//   R1  nothing is remembered: in one open transaction, a deletion another connection commits refuses the very next row
//   N1  NEGATIVE CONTROL: a derived bar that ignores what is held for review is caught by E1's comparison
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';
import { MIGRATION_0294, PENDING_0294, RESTING_0294, before0294 } from './isr-01-0294-anchor.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const b = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const S = 'isr0294_old';
const lf = (s) => s.replace(/\r\n/gu, '\n');
const M0290 = lf(readFileSync(new URL('./migrations/0290_intel_semantic_review_01_knowledge_provenance_v1.sql', import.meta.url), 'utf8'));
const M0294 = lf(readFileSync(new URL(`./migrations/${MIGRATION_0294}`, import.meta.url), 'utf8'));
const flat = (s) => s.replace(/\s+/gu, ' ').trim();
const oldPendingText = () => {
  const from = M0290.indexOf('CREATE FUNCTION cognition_private.memories_pending_review_v1(');
  return M0290.slice(from, M0290.indexOf('$$;', from) + 3);
};
const evidence = {};
const committed = [];

/** The two old texts beside the live ones; the old derived Readings read the bar as it was: its review branch the old one. */
async function installOld() {
  await q(`CREATE SCHEMA ${S}`);
  await q('SET LOCAL check_function_bodies = off');
  // RE-ANCHORED by Protection & Memory Control (0319, 2026-12-28; declared): what rests on something that waits waits with it. The old query is 0290's word for word; its
  // chain is written here on its own, over that query.
  await q(oldPendingText().replace('cognition_private.memories_pending_review_v1(', `${S}.waiting_0290(`));
  await q(`CREATE FUNCTION ${S}.memories_pending_review_v1(p uuid) RETURNS SETOF uuid LANGUAGE plpgsql STABLE AS $$
    DECLARE v uuid[] := ARRAY(SELECT x FROM ${S}.waiting_0290(p) x); n integer; gone uuid[];
    BEGIN
      IF to_regprocedure('cognition_private.held_for_review_v1(uuid)') IS NULL THEN RETURN QUERY SELECT unnest(v); RETURN; END IF;
      gone := cognition_private.memories_resting_on_barred_v1(p);
      LOOP
        n := cardinality(v);
        v := ARRAY(SELECT unnest(v) UNION SELECT s.memory_id FROM cognition_private.memory_evidence_sources s JOIN public.memories m ON m.id = s.memory_id AND m.user_id = p AND m.status = 'ACTIVE'
          WHERE s.user_id = p AND s.source_memory_id = ANY (v) AND s.reviewed_at IS NULL AND NOT cognition_private.memory_source_independent_v1(p, m.id)
            AND NOT m.id = ANY (gone) AND NOT EXISTS (SELECT 1 FROM cognition_private.suppression_marks k WHERE k.user_id = p AND k.subject_kind = 'MEMORY' AND k.subject_id = m.id));
        EXIT WHEN cardinality(v) = n;
      END LOOP;
      RETURN QUERY SELECT unnest(v);
    END$$`);
  const def = async (fn) => lf((await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d);
  const move = (text) => ['barred_subjects_v1', 'subject_barred_v1', 'memories_pending_review_v1', 'readings_resting_on_barred_memories_v1', 'barred_set_v1']
    .reduce((t, n) => t.replaceAll(`cognition_private.${n}(`, `${S}.${n}(`), text);
  for (const fn of ['cognition_private.barred_subjects_v1(uuid)', 'cognition_private.subject_barred_v1(uuid,text,uuid)', RESTING_0294,
    'cognition_private.barred_set_v1(uuid)']) await q(move(before0294(await def(fn))));
}
/** A small deterministic generator (mulberry32). */
const random = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

async function world(r, { memories = 24, readings = 24 } = {}) {
  const u = randomUUID(); const pick = (list) => list[Math.floor(r() * list.length)]; const list = (n) => Array.from({ length: n }, randomUUID);
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  await q("SET LOCAL session_replication_role = 'replica'");
  const [mem, topics, sessions] = [list(memories), list(5), list(2)];
  for (const [i, m] of mem.entries()) await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
      VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.8, 0.6, $4)`, [m, u, `verifier-0294 ${i}`, r() < 0.65 ? 'ACTIVE' : pick(['SUPERSEDED', 'DELETED', 'EXPIRED'])]);
  for (const m of mem) {
    if (r() < 0.2) await q("INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, temporal, ended_at, ended_execution_id) VALUES ($1, $2, false, 'PAST', now(), gen_random_uuid())", [m, u]);
    if (r() < 0.6) await q(`INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_memory_id, reviewed_at)
        SELECT $1, $2, $3, CASE WHEN $4 THEN now() END WHERE $1::uuid <> $3::uuid`, [m, u, pick(mem), r() < 0.25]);
    if (r() < 0.15) await q("INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id) VALUES (gen_random_uuid(), $1, $2, gen_random_uuid(), 'REMEMBER', 'REMEMBERED', $3)", [u, pick(sessions), m]);
  }
  const mark = (kind, id) => q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, $2, $3, 'OWNER_DELETION', gen_random_uuid()) ON CONFLICT DO NOTHING", [u, kind, id]);
  for (const m of mem) if (r() < 0.12) await mark('MEMORY', m);
  for (const t of topics) if (r() < 0.25) await mark('THREAD', t);
  if (r() < 0.3) await mark('SESSION', sessions[0]);
  for (const state of ['PENDING', 'EXPANDED', 'ERASED']) if (r() < 0.6) {
    const run = randomUUID();
    await q(`INSERT INTO cognition_private.erasure_runs (id, user_id, origin, subject_kind, subject_id, command_id, state, expanded_at, finished_at)
        VALUES ($1, $2, 'OWNER_DELETION', 'MEMORY', $3, gen_random_uuid(), $4, now(), CASE WHEN $4 = 'ERASED' THEN now() END)`, [run, u, randomUUID(), state]);
    for (const [kind, id] of [['MEMORY', pick(mem)], ['MEMORY_KEPT', pick(mem)], ['THREAD', pick(topics)], ['THREAD_KEPT', pick(topics)]]) {
      if (r() < 0.6) await q('INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [run, u, kind, id]);
    }
  }
  const made = list(readings);
  for (const [i, h] of made.entries()) {
    const cite = () => [...new Set(Array.from({ length: Math.floor(r() * 4) }, () => `memory:${pick(mem)}`))];
    const supporting = cite(); const against = r() < 0.3 ? cite().filter((m) => !supporting.includes(m)) : [];
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
        VALUES ($1, $2, $3, 'BEHAVIORAL', 'WORK', $4, 'SYSTEM_GENERATED', 'ACTIVE', 1, $5, $6, ARRAY['x'])`,
    [h, u, `verifier-0294 ${i}`, r() < 0.2 ? `CONVERSATION_SESSION:${sessions[0]}` : 'verifier-0294', supporting, against]);
    if (r() < 0.6) await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
        VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, $5, 1)`, [u, pick(sessions), pick(topics), h, i + 1]);
  }
  await q("SET LOCAL session_replication_role = 'origin'");
  return { u, mem, made };
}
const compare = (u) => one(`SELECT
  ARRAY(SELECT x FROM cognition_private.memories_pending_review_v1($1) x ORDER BY 1)::text AS pending, ARRAY(SELECT x FROM ${S}.memories_pending_review_v1($1) x ORDER BY 1)::text AS pending_old,
  ARRAY(SELECT x FROM unnest(cognition_private.readings_resting_on_barred_memories_v1($1)) x ORDER BY 1)::text AS resting, ARRAY(SELECT x FROM unnest(${S}.readings_resting_on_barred_memories_v1($1)) x ORDER BY 1)::text AS resting_old,
  (SELECT count(*) FROM cognition_private.memories_pending_review_v1($1))::int AS n_pending, cardinality(cognition_private.readings_resting_on_barred_memories_v1($1)) AS n_resting`, [u]);
const same = (c) => c.pending === c.pending_old && c.resting === c.resting_old;
const fence = (client, u, id) => client.query("SELECT cognition_private.evidence_fence_v1($1, '{}', '{}', jsonb_build_array(jsonb_build_object('kind', 'READING', 'id', $2::uuid)), true) AS o", [u, id]).then((x) => x.rows[0].o);
async function rolledBack(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK'); }
}

runVerifier('0294', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET statement_timeout = '60s'"); await b.query("SET statement_timeout = '60s'");
  const report = createScenarioReport('0294', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); } });
  setStage('verify');
  await report.section('C0 catalogue: STABLE internals, the declared edits and 0290\'s query, nothing else', async () => {
    const fns = await rows(`SELECT p.oid::regprocedure::text f, p.provolatile v, p.prosecdef d, pg_get_userbyid(p.proowner) o, p.proconfig c,
        (SELECT count(*)::int FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) roles
        FROM pg_proc p WHERE p.oid IN ($1::regprocedure, $2::regprocedure) ORDER BY 1`, [PENDING_0294, RESTING_0294]);
    assert.deepEqual(fns, [
      { f: PENDING_0294, v: 's', d: false, o: 'postgres', c: ['search_path=""', 'plan_cache_mode=auto'], roles: 0 },
      { f: RESTING_0294, v: 's', d: false, o: 'postgres', c: ['search_path=""', 'plan_cache_mode=force_custom_plan'], roles: 0 }]);
    const live = lf((await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [RESTING_0294])).s);
    assert.ok(!/subject_barred_v1/u.test(live) && live.split('barred_subjects_v1(').length === 2, 'the bar is read once and asked of no single item');
    assert.equal(before0294(live).split('subject_barred_v1(').length, 3);
    // 0290's query word for word, but for the Memories resting on a deleted one: read once, the same function.
    const older = flat(oldPendingText().split('$$')[1]);
    const body = M0294.slice(M0294.indexOf('  RETURN QUERY\n') + 15, M0294.indexOf(';\nEND$$;', M0294.indexOf('  RETURN QUERY\n')));
    assert.equal(flat(body), older.replace('cognition_private.memories_resting_on_barred_v1(p_user_id)', 'v_resting').replace(/;$/u, ''));
  });

  await report.section('E1 equivalence on 30 seeded random worlds of two people', async () => {
    const total = { worlds: 0, pending: 0, resting: 0, refused: 0, admitted: 0 };
    for (let seed = 1; seed <= 30; seed += 1) {
      await rolledBack(async () => {
        await installOld();
        const r = random(seed); const worlds = [await world(r, { memories: 14, readings: 18 }), await world(r, { memories: 14, readings: 18 })];
        for (const { u, made } of worlds) {
          const c = await compare(u);
          assert.ok(same(c), `seed ${seed}: the same sets`);
          total.worlds += 1; total.pending += c.n_pending; total.resting += c.n_resting;
          // The whole barred set, every kind: what subject_barred_v1, reading_barred_v1 and the read bar are defined by.
          const set = (schema) => rows(`SELECT DISTINCT kind, id FROM ${schema}.barred_set_v1($1) ORDER BY 1, 2`, [u]);
          const [live, old] = [await set('cognition_private'), await set(S)];
          assert.deepEqual(live, old, `seed ${seed}: the same barred set`);
          const barredReadings = new Set(old.filter((x) => x.kind === 'READING').map((x) => x.id));
          for (const id of made.slice(0, 6)) {
            const barred = barredReadings.has(id);
            assert.equal(await fence(a, u, id), barred ? 'DISCARD_SUPPRESSED' : 'PROCEED', `seed ${seed}: the fence`);
            total[barred ? 'refused' : 'admitted'] += 1;
          }
        }
      });
    }
    assert.ok(total.pending > 20 && total.resting > 20 && total.refused > 20 && total.admitted > 20, 'both answers and both reasons occur');
    evidence.E1 = total;
  });

  await report.section('W1 one question: what is held for review is read once, the bar is asked of no single item', async () => {
    await rolledBack(async () => {
      await q("SET LOCAL track_functions = 'all'");
      const w = await world(random(7), { memories: 120, readings: 60 });
      const calls = async () => Object.fromEntries((await rows('SELECT funcname, calls::int FROM pg_stat_xact_user_functions')).map((x) => [x.funcname, x.calls]));
      const before = await calls();
      for (const id of w.made.slice(0, 10)) await fence(a, w.u, id);
      const after = await calls(); const used = (n) => (after[n] ?? 0) - (before[n] ?? 0);
      evidence.W1 = { questions: 10, pending: used('memories_pending_review_v1'), single: used('subject_barred_v1') };
      assert.deepEqual(evidence.W1, { questions: 10, pending: 10, single: 0 });
    });
  });

  await report.section('R1 nothing is remembered between rows: a deletion committed meanwhile refuses the next row of an open transaction', async () => {
    await q('BEGIN');
    const u = randomUUID(); const [memory, held, reading, derived] = Array.from({ length: 4 }, randomUUID);
    await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
    committed.push(u);
    await q("SET LOCAL session_replication_role = 'replica'");
    for (const m of [memory, held]) await q("INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status) VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'verifier-0294', 'USER_STATED', 0.8, 0.6, 'ACTIVE')", [m, u]);
    await q('INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_memory_id) VALUES ($1, $2, $3)', [held, u, memory]);
    for (const [h, m] of [[reading, memory], [derived, held]]) await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
        VALUES ($1, $2, 'verifier-0294', 'BEHAVIORAL', 'WORK', 'verifier-0294', 'SYSTEM_GENERATED', 'ACTIVE', 1, ARRAY['memory:' || $3::text], '{}', ARRAY['x'])`, [h, u, m]);
    await q('COMMIT');
    await q('BEGIN');
    for (let i = 0; i < 12; i += 1) for (const h of [reading, derived]) assert.equal(await fence(a, u, h), 'PROCEED');
    // The row lock the fence holds is the person's; the mark itself is written as the deletion's owner writes it.
    await b.query(`BEGIN; SET LOCAL session_replication_role = 'replica'; UPDATE public.memories SET status = 'DELETED' WHERE id = '${memory}';
      INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ('${u}', 'MEMORY', '${memory}', 'OWNER_DELETION', gen_random_uuid()); COMMIT`);
    for (const h of [reading, derived]) assert.equal(await fence(a, u, h), 'DISCARD_SUPPRESSED', 'the next row sees the deletion, and what rested on it');
    await q('COMMIT');
  });

  await report.section('N1 NEGATIVE CONTROL: a derived bar blind to what is held for review is caught', async () => {
    let caught = 0;
    for (let seed = 1; seed <= 8; seed += 1) {
      await rolledBack(async () => {
        await installOld();
        const w = await world(random(seed));
        const live = lf((await one('SELECT pg_get_functiondef($1::regprocedure) d', [PENDING_0294])).d);
        const weak = live.replace('THEN RETURN; END IF;', 'THEN RETURN; END IF; RETURN;');
        assert.notEqual(weak, live);
        await q(weak);
        if (!same(await compare(w.u))) caught += 1;
      });
    }
    assert.ok(caught >= 4, `caught in ${caught} of 8 worlds`);
    evidence.N1 = { caught };
  });
  report.print();
  console.log(`0294 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, async () => {
  await a.query('ROLLBACK').catch(() => undefined);
  for (const u of committed) {
    await a.query(`BEGIN; SET LOCAL session_replication_role = 'replica'; DELETE FROM cognition_private.suppression_marks WHERE user_id = '${u}'; DELETE FROM cognition_private.memory_evidence_sources WHERE user_id = '${u}';
      DELETE FROM public.hypotheses WHERE user_id = '${u}'; DELETE FROM public.memories WHERE user_id = '${u}'; COMMIT`).catch((e) => console.error(e.message));
    await a.query('DELETE FROM public.users WHERE id = $1', [u]).catch((e) => console.error(e.message));
    await a.query('DELETE FROM auth.users WHERE id = $1', [u]).catch((e) => console.error(e.message));
  }
  await a.end().catch(() => undefined); await b.end().catch(() => undefined);
});
