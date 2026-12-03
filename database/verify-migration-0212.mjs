// SEMANTIC-ZOOM-RICHNESS-01 - verification of migration 0212 on a real PostgreSQL (the whole chain applied). Everything
// runs in ONE transaction that is rolled back, so nothing is retained. No provider is called. Every word is synthetic.
//
//   Z0  catalogue: the H-3 rule reaches no role; v4 (both halves) and E-B reach `authenticated` only; the superseded
//       moment reads v1 / v2 / v3 (both halves) reach no client role; postgres-owned, empty search_path; v4 = v3's shape
//   Z1  H-1 / H-2 over a real finalized Replay: each state at each moment - relied with evidence, no evidence existed,
//       not relied (REVIEW_PENDING, NO_REMAINING_SUPPORT) where the record places it, unpositioned (a world-only change
//       recorded before the moment), a LATER correction that never hides the past (G-1), and a supporting Material the
//       person withdrew after the conversation (H-4: words and Material gone, the challenging one hides only itself)
//   Z2  the wire: no withheld statement, assumption or withdrawn Material content appears anywhere in the v4 row; every
//       other part of the answer is v3's; two reads are identical (H-5 / G-2)
//   Z3  P-1 boundary by direct RPC: a stranger reads no analysis; `authenticated` cannot call v1 / v2 / v3 (either half)
//       or the rule; `anon` cannot call v4
//   Z4  pre-gate: a moment before the 0152 gate's own instant is UNAVAILABLE_PRE_GATE, its words shown (H-2)
//   Z5  E-B: every conversation of a topic reachable page by page (50, 50, 20) - binding only, unit result only, the
//       establishment only - no duplicate, no gap, newest first, a stable cursor while a newer one arrives; nothing of
//       another person; the refusals (no caller, page size 51, half a cursor)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

const RULE = 'replay_private.reading_evidence_at_v1(uuid,uuid,integer,uuid,jsonb,jsonb)';
const MOMENT4 = 'public.read_my_replay_moment_analysis_v4(uuid,uuid,integer)';
const MOMENT4_PRIVATE = 'replay_private.read_my_replay_moment_analysis_v4(uuid,uuid,integer)';
const MOMENT3 = 'public.read_my_replay_moment_analysis_v3(uuid,uuid,integer)';
const SUPERSEDED = ['public.read_my_replay_moment_analysis_v1(uuid,uuid,integer)', 'replay_private.read_my_replay_moment_analysis_v1(uuid,uuid,integer)',
  'public.read_my_replay_moment_analysis_v2(uuid,uuid,integer)', 'replay_private.read_my_replay_moment_analysis_v2(uuid,uuid,integer)',
  MOMENT3, 'replay_private.read_my_replay_moment_analysis_v3(uuid,uuid,integer)'];
const EB = 'public.get_my_thread_conversations_v1(uuid,timestamptz,uuid,integer)';
const nameOf = (fn) => fn.replace(/\(.*$/u, '');

async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
async function refused(operation, codes, message) {
  await q('SAVEPOINT refusal');
  try {
    await operation();
  } catch (error) {
    await q('ROLLBACK TO SAVEPOINT refusal');
    await owner();
    assert.ok(codes.includes(error.code), `refused with ${error.code} (${error.message})`);
    if (message) assert.match(error.message, message);
    return;
  }
  await q('ROLLBACK TO SAVEPOINT refusal');
  await owner();
  assert.fail('the operation was not refused');
}
const directly = async (role, uid, fn, args) => {
  await asRole(role, uid);
  await q(`SELECT * FROM ${nameOf(fn)}(${args.map((_, i) => `$${i + 1}`).join(', ')})`, args);
};

/** The analytical world of one conversation, written as the 0072 capture would have anchored it (replica: no hook). */
function analyticalWorld(user, conv) {
  let world = conv.baseline + 100;
  const T0 = async () => (await rows('SELECT max(created_at) AS t FROM public.conversation_units WHERE session_id = $1', [conv.session]))[0].t;
  return {
    async material(label, { status = 'ACTIVE', attribution = 'SELF', legacyAt = null } = {}) {
      const id = randomUUID();
      const content = `SZR-MATERIAL-${label}-${id.slice(0, 8)}`;
      await rt.asReplica(async () => {
        await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
                 VALUES ($1, $2, 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.8, $4)`, [id, user, content, status]);
        if (attribution === 'SELF') {
          await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis) VALUES ($1, $2, 'SELF', 'EXPLICIT_STATEMENT')", [id, user]);
        } else if (attribution === 'LEGACY') {
          await q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, created_at)
                   VALUES ($1, $2, 'SELF', 'LEGACY_FIRST_PERSON_CAPTURE', $3)`, [id, user, legacyAt]);
        }
        await q(`INSERT INTO public.historical_material_events (event_id, user_id, memory_id, event_kind, from_status, to_status, memory_version,
                   session_id, session_position, same_sp_event_sequence, world_version)
                 VALUES ($1, $2, $3, 'CREATED', NULL, 'ACTIVE', 1, $4, 1, 0, $5)`, [randomUUID(), user, id, conv.session, world += 1]);
      });
      await owner();
      return { id, content };
    },
    /** A status change: anchored at `sp` of this conversation, or world-only (sp null) recorded at `createdAt`. */
    async status(materialId, from, to, { sp = null, createdAt = null } = {}) {
      await rt.asReplica(async () => {
        await q(`INSERT INTO public.historical_material_events (event_id, user_id, memory_id, event_kind, from_status, to_status, memory_version,
                   session_id, session_position, same_sp_event_sequence, world_version, created_at)
                 VALUES ($1, $2, $3, 'STATUS_TRANSITION', $4, $5, 1, $6, $7, $8, $9, coalesce($10, CURRENT_TIMESTAMP))`,
        [randomUUID(), user, materialId, from, to, sp === null ? null : conv.session, sp, sp === null ? null : 0, world += 1, createdAt]);
      });
      await owner();
    },
    async reading(label, { supporting = [], contradicting = [] } = {}) {
      const id = randomUUID();
      const words = { statement: `SZR-STATEMENT-${label}-${id.slice(0, 8)}`, assumption: `SZR-ASSUMPTION-${label}-${id.slice(0, 8)}` };
      await rt.asReplica(async () => {
        await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids,
                   contradicting_evidence_ids, assumptions)
                 VALUES ($1, $2, $3, 'CAUSAL', 'GENERAL', $4, 'SYSTEM_GENERATED', 'CANDIDATE', 1, $5, $6, ARRAY[$7])`,
        [id, user, words.statement, `CONVERSATION_SESSION:${conv.session}`, supporting.map((m) => `memory:${m.id}`),
          contradicting.map((m) => `memory:${m.id}`), words.assumption]);
        await q(`INSERT INTO public.historical_reading_events (event_id, user_id, hypothesis_id, event_kind, from_status, to_status, from_version,
                   to_version, session_id, session_position, same_sp_event_sequence, world_version)
                 VALUES ($1, $2, $3, 'CREATED', NULL, 'CANDIDATE', NULL, 1, $4, 1, 0, $5)`, [randomUUID(), user, id, conv.session, world += 1]);
        for (const [role, list] of [['SUPPORTING', supporting], ['CONTRADICTING', contradicting]]) {
          for (const m of list) {
            await q(`INSERT INTO public.historical_evidence_participation_events (event_id, user_id, hypothesis_id, evidence_id, evidence_role,
                       event_kind, reading_version, session_id, session_position, same_sp_event_sequence, world_version)
                     VALUES ($1, $2, $3, $4, $5, 'ATTACHED', 1, $6, 1, 0, $7)`, [randomUUID(), user, id, `memory:${m.id}`, role, conv.session, world += 1]);
          }
        }
      });
      await owner();
      return { id, words };
    },
    T0,
  };
}

async function verifyCatalogue(report) {
  await report.section('Z0a the rule reaches no role; v4 and E-B reach authenticated only; the superseded reads reach no client role', async () => {
    await owner();
    const expected = [[RULE, false, []], [MOMENT4_PRIVATE, true, ['authenticated']], [MOMENT4, false, ['authenticated']], [EB, true, ['authenticated']],
      ...SUPERSEDED.map((fn) => [fn, fn.startsWith('replay_private.'), []])];
    for (const [fn, definer, granted] of expected) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', definer, ['search_path=""']], fn);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const [{ ok }] = await rows("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]);
        assert.equal(ok, granted.includes(role), `${role} on ${fn}`);
      }
      const [{ pub }] = await rows("SELECT has_function_privilege('public', $1, 'EXECUTE') AS pub", [fn]);
      assert.equal(pub, false, `PUBLIC on ${fn}`);
    }
  });
  await report.section('Z0b v4 answers in v3\'s exact shape; the core and the projections are not replaced', async () => {
    await owner();
    const [{ m3, m4 }] = await rows('SELECT pg_get_function_result($1::regprocedure) AS m3, pg_get_function_result($2::regprocedure) AS m4', [MOMENT3, MOMENT4]);
    assert.equal(m4, m3, 'v4 = v3 in shape');
    const [{ n }] = await rows(`SELECT count(*)::int AS n FROM pg_proc WHERE proname IN ('hypothesis_evidence_change_core_v1', 'personal_evidence_standing_v1',
                                 'get_session_historical_projection_v1', 'get_session_historical_projection_v2')`);
    assert.equal(n, 4, 'each exists exactly once (0212 replaces none)');
  });
}

async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('Z1 / Z2 / Z3 each historical state at each moment, the wire, the boundary', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 5, unitsPerTurn: 1 });
      await owner();
      const w = analyticalWorld(A, conv);
      const T0 = await w.T0();
      const before = new Date(new Date(T0).getTime() - 60_000).toISOString();
      const after = new Date(new Date(T0).getTime() + 3_600_000).toISOString();

      const m1 = await w.material('relied');
      const m2 = await w.material('support-of-review');
      const m3 = await w.material('challenge-withdrawn', { status: 'DELETED' });
      await w.status(m3.id, 'ACTIVE', 'DELETED', { sp: 3 });
      const m4 = await w.material('corrected-in-session', { status: 'SUPERSEDED' });
      await w.status(m4.id, 'ACTIVE', 'SUPERSEDED', { sp: 3 });
      const m5 = await w.material('unpositioned', { status: 'SUPERSEDED' });
      await w.status(m5.id, 'ACTIVE', 'SUPERSEDED', { createdAt: before });
      const m6 = await w.material('corrected-later', { status: 'SUPERSEDED' });
      await w.status(m6.id, 'ACTIVE', 'SUPERSEDED', { createdAt: after });
      const m7 = await w.material('withdrawn-later', { status: 'DELETED' });
      await w.status(m7.id, 'ACTIVE', 'DELETED', { createdAt: after });

      const R = {
        relied: await w.reading('relied', { supporting: [m1] }),
        none: await w.reading('no-evidence'),
        review: await w.reading('review', { supporting: [m2], contradicting: [m3] }),
        noSupport: await w.reading('no-support', { supporting: [m4] }),
        unpositioned: await w.reading('unpositioned', { supporting: [m5] }),
        later: await w.reading('later-correction', { supporting: [m6] }),
        withdrawn: await w.reading('withdrawn-by-you', { supporting: [m7] }),
      };
      await rt.setGate();
      const r = await rt.bringTo(A, conv, 'FINALIZED', { first: 1, last: 4 });
      const read4 = async (ordinal, user = A) => (await rt.call(user, MOMENT4, [r.replay, r.version, ordinal]))[0];
      const expect = {
        relied: () => ['RELIED', 'RECORDED', 'NONE', true],
        none: () => ['RELIED', 'NONE_EXISTED', 'NONE', true],
        review: (tc) => (tc >= 3 ? ['NOT_RELIED_REVIEW_PENDING', 'RECORDED', 'NONE', false] : ['RELIED', 'RECORDED', 'NONE', true]),
        noSupport: (tc) => (tc >= 3 ? ['NOT_RELIED_NO_REMAINING_SUPPORT', 'RECORDED', 'NONE', false] : ['RELIED', 'RECORDED', 'NONE', true]),
        unpositioned: () => ['UNKNOWN', 'UNAVAILABLE_UNPOSITIONED', 'NONE', true],
        later: () => ['RELIED', 'RECORDED', 'NONE', true],
        withdrawn: () => ['RELIED', 'RECORDED', 'SUPPORT_WITHDRAWN_BY_YOU', false],
      };
      for (let ordinal = 1; ordinal <= 4; ordinal += 1) {
        const v4 = await read4(ordinal);
        const v3 = (await rt.call(A, MOMENT3, [r.replay, r.version, ordinal]))[0];
        assert.equal(v4.outcome, 'AVAILABLE', `moment ${ordinal}`);
        assert.equal(v4.tc, ordinal);
        const byId = Object.fromEntries(v4.analysis.readings.map((x) => [x.id, x]));
        for (const [key, reading] of Object.entries(R)) {
          const got = byId[reading.id];
          const [reliance, record, restriction, words] = expect[key](v4.tc);
          assert.deepEqual([got.relianceAtTc, got.evidenceRecordAtTc, got.presentRestriction], [reliance, record, restriction], `${key} at TC ${v4.tc}`);
          assert.equal(got.statement, words ? reading.words.statement : null, `${key} words at TC ${v4.tc}`);
          assert.deepEqual(got.assumptions, words ? [reading.words.assumption] : [], `${key} assumptions at TC ${v4.tc}`);
        }
        // Z2: the wire.
        const wire = JSON.stringify(v4);
        for (const [key, reading] of Object.entries(R)) {
          if (!expect[key](v4.tc)[3]) {
            assert.ok(!wire.includes(reading.words.statement) && !wire.includes(reading.words.assumption), `${key}'s withheld words never cross`);
          }
        }
        for (const m of [m3, m7]) {
          assert.ok(!wire.includes(m.content) && !wire.includes(m.id), 'a Material the person withdrew is not on the wire at all');
        }
        assert.ok(wire.includes(m4.content) && wire.includes(m6.content), 'a corrected Material stays (correction is not deletion)');
        const strip = (analysis) => {
          const rest = { ...analysis };
          for (const k of ['readings', 'confidences', 'materials', 'evidence_participations']) delete rest[k];
          return rest;
        };
        assert.deepEqual(strip(v4.analysis), strip(v3.analysis), 'every other family is v3\'s');
        assert.deepEqual([v4.thread_names, v4.thread_relations], [v3.thread_names, v3.thread_relations]);
        assert.deepEqual(v4.analysis.materials, v3.analysis.materials.filter((m) => ![m3.id, m7.id].includes(m.id)), 'only the withdrawn leave');
        assert.deepEqual(await read4(ordinal), v4, 'G-2: the same answer under the same inputs');
      }
      // Z3: the boundary by direct RPC.
      const B = await human();
      const stranger = await rt.call(B, MOMENT4, [r.replay, r.version, 2]);
      assert.ok(stranger.every((x) => x.outcome !== 'AVAILABLE' && x.analysis === null), 'a stranger reads no analysis');
      for (const fn of SUPERSEDED) {
        await refused(() => directly('authenticated', A, fn, [r.replay, r.version, 2]), ['42501']);
      }
      await refused(() => directly('authenticated', A, RULE, [A, conv.session, 2, R.relied.id, '[]', '[]']), ['42501']);
      await refused(() => directly('anon', null, MOMENT4, [r.replay, r.version, 2]), ['42501']);
    });

    await report.isolated('Z4 a moment before the 0152 gate\'s own instant: records unavailable, the words shown', async () => {
      await owner();
      const [{ n }] = await rows("SELECT count(*)::int AS n FROM public.memory_subject_attributions WHERE basis = 'LEGACY_FIRST_PERSON_CAPTURE'");
      assert.equal(n, 0, 'precondition: no legacy backfill row exists (a fresh chain), so the fixture alone dates the gate');
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 3, unitsPerTurn: 1 });
      await owner();
      const w = analyticalWorld(A, conv);
      const after = new Date(new Date(await w.T0()).getTime() + 3_600_000).toISOString();
      const m = await w.material('pre-gate', { attribution: 'LEGACY', legacyAt: after });
      const pre = await w.reading('pre-gate', { supporting: [m] });
      const bare = await w.reading('pre-gate-no-evidence');
      await rt.setGate();
      const r = await rt.bringTo(A, conv, 'FINALIZED', { first: 1, last: 2 });
      for (let ordinal = 1; ordinal <= 2; ordinal += 1) {
        const v4 = (await rt.call(A, MOMENT4, [r.replay, r.version, ordinal]))[0];
        const byId = Object.fromEntries(v4.analysis.readings.map((x) => [x.id, x]));
        assert.deepEqual([byId[pre.id].relianceAtTc, byId[pre.id].evidenceRecordAtTc, byId[pre.id].statement],
          ['UNKNOWN', 'UNAVAILABLE_PRE_GATE', pre.words.statement], 'records unavailable, never "no evidence"; the words shown');
        assert.deepEqual([byId[bare.id].relianceAtTc, byId[bare.id].evidenceRecordAtTc], ['RELIED', 'NONE_EXISTED'], 'no evidence existed stays distinct');
      }
    });

    await report.isolated('Z5 E-B: every conversation reachable page by page, no duplicate or gap, stable cursor, owner-scoped', async () => {
      const A = await human();
      const B = await human();
      await owner();
      const T0 = Date.now();
      const sessions = [];
      async function session(user, minutesAgo) {
        const id = randomUUID();
        const at = new Date(T0 - minutesAgo * 60_000).toISOString();
        await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel, created_at) VALUES ($1, $2, 'ACTIVE', 'TEXT', $3)", [id, user, at]);
        const unit = randomUUID();
        await rt.asReplica(async () => {
          await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
                     ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position, created_at)
                   VALUES ($1, $2, $3, gen_random_uuid(), gen_random_uuid(), 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), 1, $4)`,
          [unit, user, id, at]);
        });
        await owner();
        return { id, unit, at };
      }
      const origin = await session(A, 500);
      const topic = randomUUID();
      await rt.asReplica(async () => {
        await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
                   established_sp, established_event_sequence, establishment_path) VALUES ($1, $2, gen_random_uuid(), $3, $4, 1, 2, 'TE-01')`,
        [topic, A, origin.id, origin.unit]);
      });
      sessions.push(origin.id);
      for (let i = 1; i <= 119; i += 1) {
        const s = await session(A, 500 - i);
        await rt.asReplica(async () => {
          if (i % 2 === 0) {
            await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id,
                       bound_sp, same_sp_event_sequence, binding_kind) VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2, $3, $4, 1, 2, 'SESSION_CONTINUITY')`,
            [topic, A, s.id, s.unit]);
          } else {
            await q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
                       thread_id, emerging_focus_id) VALUES ($1, gen_random_uuid(), $2, $3, 1, 'ATTEND_EXISTING', $4, gen_random_uuid())`, [s.unit, A, s.id, topic]);
          }
        });
        sessions.push(s.id);
      }
      await owner();
      const page = async (after = null, limit = 50, user = A) => rt.call(user, EB, [topic, after?.at ?? null, after?.id ?? null, limit]);
      const p1 = await page();
      // A newer conversation of the topic arrives between two pages: the cursor is stable (it is not inserted mid-walk).
      const newer = await session(A, 0);
      await rt.asReplica(async () => {
        await q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
                   thread_id, emerging_focus_id) VALUES ($1, gen_random_uuid(), $2, $3, 1, 'ATTEND_EXISTING', $4, gen_random_uuid())`, [newer.unit, A, newer.id, topic]);
      });
      await owner();
      const last = (p) => ({ at: p.at(-1).latest_at, id: p.at(-1).session_id });
      const p2 = await page(last(p1));
      const p3 = await page(last(p2));
      assert.deepEqual([p1.length, p2.length, p3.length], [50, 50, 20], 'pages of 50, never a cap');
      assert.deepEqual([p1.at(-1).more, p2.at(-1).more, p3.at(-1).more], [true, true, false]);
      const walked = [...p1, ...p2, ...p3].map((x) => x.session_id);
      assert.equal(new Set(walked).size, 120, 'no duplicate');
      assert.deepEqual([...walked].sort(), [...sessions].sort(), 'no gap: binding only, unit result only and the establishment only are all reachable');
      const times = [...p1, ...p2, ...p3].map((x) => new Date(x.latest_at).getTime());
      assert.ok(times.every((t, i) => i === 0 || times[i - 1] >= t), 'newest first');
      assert.equal((await page())[0].session_id, newer.id, 'the newer conversation leads a fresh walk');
      assert.deepEqual(await page(null, 50, B), [], 'nothing of another person');
      await refused(async () => { await asRole('authenticated'); await q(`SELECT * FROM ${nameOf(EB)}($1, NULL, NULL, 50)`, [topic]); }, ['42501'], /FORBIDDEN/u);
      await refused(() => page(null, 51), ['22023']);
      await refused(() => rt.call(A, EB, [topic, new Date().toISOString(), null, 50]), ['22023']);
      await refused(() => directly('anon', null, EB, [topic, null, null, 50]), ['42501']);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0212', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0212', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
