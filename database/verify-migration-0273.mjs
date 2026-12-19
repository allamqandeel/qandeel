// Real-PostgreSQL verifier for migration 0273 (INTEL-SEMANTIC-REVIEW-01, QAN-BL-INTEL-26 exit criterion (a)): THE PERSON'S
// OWN TABLES READ THE BAR. Synthetic data only: no provider is called, every text is placeholder text. Every scenario
// runs inside one transaction that is ROLLED BACK.
//
//   C0  THE EXHAUSTIVE CENSUS: every relation a signed-in person can read (SELECT granted to `authenticated` in a schema
//       it may use) is, by name, either COVERED (exactly one restrictive SELECT policy TO authenticated, of the declared
//       shape) or EXEMPT (listed here with its reason); the exposed views read as their caller and rest only on covered
//       or person-free tables; anon reads no table; nothing was weakened (every table keeps its one permissive owner
//       policy, row security on); `authenticated` has no write privilege on a covered table (no write path of its own to
//       break); the definer path is governed (owner, STABLE, pinned search path, `authenticated` only, a schema the Data
//       API does not expose; no application role gained cognition_private)
//   C1  PER QUERY, NOT PER ROW: the plan reads the bar in InitPlans and has no SubPlan; over several rows the definer is
//       called once per statement (counted by PostgreSQL's own function statistics)
//   L1  NOTHING ABOUT ANYONE ELSE: the functions take no person; another signed-in person gets the empty set while the
//       owner's is not empty; without a signed-in person, empty; anon and service_role are refused; an unknown kind is
//       refused
//   G1  EVERY COVERED TABLE, AS `authenticated`, ROW BY ROW: a row naming nothing barred is read by its owner; the same row
//       naming a barred subject (each declared reference in turn) is not; restored, it is read again; another person
//       reads none of it. The declared NOT-hidden references (a command row naming a barred Memory, an evaluation's
//       alternatives, a HIM row of a non-conversation context with the same id) stay readable. THE ROWS: the policies and
//       the bar are the real ones; the rows are minimal (in the rolled-back transaction the covered tables' CHECK / NOT
//       NULL constraints are relaxed and triggers suspended, so one generic row per table can name exactly one reference)
//   R1  THE REAL PATH, real rows, the real commands: a conversation is deleted (server_delete_my_cognitive_subject_v1) -
//       from the command's commit, before any erasure pass, its row, its turns, its command rows, the Memory formed in it
//       and its Reading are not read by their owner through the tables, while they still exist; the kept conversation,
//       its turns and its Reading are read exactly as before, and the API's own invoker reader still lists it; a Reading
//       deleted by its own command is hidden with its updates; THE ERASURE RUNS UNAFFECTED (it finishes ERASED) and the
//       kept rows are still read after it
//   N1  NEGATIVE CONTROL: the 27 policies dropped - every barred row of G1 is read by its owner again (the permissive
//       policies alone expose them: G1 fails without 0273)
//   N2  NEGATIVE CONTROL: the real path without the policies - the deleted conversation's turns and the Memory formed in
//       it are read by their owner during the run
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const one = async (sql, v = []) => (await rows(sql, v))[0];
const PLACEHOLDER = 'نص اصطناعي';
const IDS = 'owner_read_bar_private.my_barred_ids_v1';
const REFS = 'owner_read_bar_private.my_barred_refs_v1';
const ID_KINDS = Object.freeze(['SESSION', 'MEMORY', 'READING', 'INFORMATION_GAP', 'HIM_MEASUREMENT_EVENT']);
const REF_KINDS = Object.freeze(['SESSION_CONTEXT', 'MEMORY_EVIDENCE']);

/** The tables the read bar covers: the functions its policy must read, in the policy's own text. */
const COVERED = Object.freeze({
  conversation_sessions: ["my_barred_ids_v1('SESSION'"],
  conversation_turns: ["my_barred_ids_v1('SESSION'"],
  conversation_call_turns: ["my_barred_ids_v1('SESSION'"],
  memory_control_commands: ["my_barred_ids_v1('SESSION'"],
  background_memory_commands: ["my_barred_ids_v1('SESSION'"],
  memories: ["my_barred_ids_v1('MEMORY'"],
  memory_equivalence_dispositions: ["my_barred_ids_v1('MEMORY'"],
  memory_person_labels: ["my_barred_ids_v1('MEMORY'"],
  memory_retrieval_profiles: ["my_barred_ids_v1('MEMORY'"],
  memory_retrieval_terms: ["my_barred_ids_v1('MEMORY'"],
  memory_subject_attributions: ["my_barred_ids_v1('MEMORY'"],
  memory_typed_confirmations: ["my_barred_ids_v1('MEMORY'"],
  hypotheses: ["my_barred_ids_v1('READING'"],
  hypothesis_updates: ["my_barred_ids_v1('READING'", "my_barred_refs_v1('MEMORY_EVIDENCE'"],
  hypothesis_lifecycle_transitions: ["my_barred_ids_v1('READING'"],
  hypothesis_evidence_withdrawal_reevaluations: ["my_barred_ids_v1('READING'"],
  understanding_contests: ["my_barred_ids_v1('READING'"],
  understanding_discussion_focus: ["my_barred_ids_v1('READING'"],
  confidence_evaluations: ["my_barred_ids_v1('READING'"],
  information_gaps: ["my_barred_ids_v1('INFORMATION_GAP'"],
  question_candidates: ["my_barred_ids_v1('READING'", "my_barred_ids_v1('INFORMATION_GAP'"],
  him_measurement_events: ["my_barred_refs_v1('SESSION_CONTEXT'"],
  him_measurement_observations: ["my_barred_refs_v1('SESSION_CONTEXT'"],
  him_calculation_results: ["my_barred_refs_v1('SESSION_CONTEXT'"],
  him_calibration_evaluations: ["my_barred_refs_v1('SESSION_CONTEXT'"],
  him_metric_snapshots: ["my_barred_refs_v1('SESSION_CONTEXT'"],
  him_energy_calculation_supersessions: ["my_barred_ids_v1('HIM_MEASUREMENT_EVENT'"],
});
/** The exposed tables the read bar does not cover, each with its reason (0273's header states the same). */
const EXEMPT = Object.freeze({
  users: 'the account row: names no session, Memory, Reading or topic',
  activity_preferences: 'notification settings: names no session, Memory, Reading or topic',
  interaction_preferences: 'reply settings: names no session, Memory, Reading or topic',
  activity_context_mutes: 'a muted Shared / Public context reference: never a personal conversation',
  activity_items: 'a personal item carries no reference (context_ref and entry_ref NULL by its CHECKs): no bar can be evaluated on the row (reported residue)',
  him_measurement_targets: 'a goal / situation / decision / relationship target: never a conversation (its CHECK)',
});
const VIEWS = Object.freeze(['him_current_energy_measurements', 'him_current_structured_measurements']);
const names = (o) => Object.keys(o).sort();

// ------------------------------------------------------------------------------------------------------------ fixtures
async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  await owner();
  return id;
}
/** Work as the owner with triggers and foreign keys suspended (fixture rows only; row security is not affected). */
async function replica(work) {
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
  const out = await work();
  await q("SET LOCAL session_replication_role = 'origin'");
  return out;
}
/** `sql` read as role `role` with `u`'s own claims (u null: the role without a signed-in person). */
async function readAs(role, u, sql, v = []) {
  await owner();
  await q('SAVEPOINT read_as');
  try {
    await asRole(role, u ?? undefined);
    if (!u) await q("SELECT set_config('request.jwt.claims', '', true)");
    const out = await rows(sql, v);
    await q('RELEASE SAVEPOINT read_as');
    return out;
  } catch (e) {
    await q('ROLLBACK TO SAVEPOINT read_as');
    return e.code ?? 'ERROR';
  } finally { await owner(); }
}
const mark = (u, kind, id) => replica(() => q(`INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
    VALUES ($1, $2, $3, 'OWNER_DELETION', gen_random_uuid())`, [u, kind, id]));
const pkOf = async (table) => rows(`SELECT a.attname AS name, a.atttypid::regtype::text AS type FROM pg_index i
    CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(att, ord) JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.att
    WHERE i.indrelid = $1::regclass AND i.indisprimary ORDER BY k.ord`, [`public.${table}`]);
/** The covered tables accept one minimal row each (this transaction only; no policy, grant or function is touched). */
async function relax() {
  await owner();
  for (const table of names(COVERED)) {
    for (const c of await rows("SELECT conname FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'c'", [`public.${table}`])) {
      await q(`ALTER TABLE public.${table} DROP CONSTRAINT "${c.conname}"`);
    }
    const pk = (await pkOf(table)).map((c) => c.name);
    for (const c of await rows(`SELECT attname FROM pg_attribute WHERE attrelid = $1::regclass AND attnum > 0 AND NOT attisdropped AND attnotnull`, [`public.${table}`])) {
      if (!pk.includes(c.attname)) await q(`ALTER TABLE public.${table} ALTER COLUMN "${c.attname}" DROP NOT NULL`);
    }
  }
}
/** One row of `table` for `u`: its key generated, `cols` set. Returns the row's key (column -> value). */
async function put(table, u, cols) {
  const key = {};
  for (const c of await pkOf(table)) key[c.name] = cols[c.name] ?? (c.name === 'user_id' ? u : c.type === 'uuid' ? randomUUID() : 'x');
  const all = { user_id: u, ...cols, ...key };
  const k = Object.keys(all);
  await replica(() => q(`INSERT INTO public.${table} (${k.map((c) => `"${c}"`).join(', ')}) VALUES (${k.map((_, i) => `$${i + 1}`).join(', ')})`, k.map((c) => all[c])));
  return key;
}
/** Set `cols` on the row `key`; returns the row's key after the change (a key column may be among `cols`). */
async function set(table, key, cols) {
  const k = Object.keys(cols);
  const w = Object.keys(key);
  await replica(() => q(`UPDATE public.${table} SET ${k.map((c, i) => `"${c}" = $${i + 1}`).join(', ')} WHERE ${w.map((c, i) => `"${c}" = $${k.length + i + 1}`).join(' AND ')}`,
    [...k.map((c) => cols[c]), ...w.map((c) => key[c])]));
  return { ...key, ...Object.fromEntries(k.filter((c) => c in key).map((c) => [c, cols[c]])) };
}
/** How many rows with this key `u` reads through the table as `authenticated` (the Data API's role). */
async function seen(table, key, u) {
  const w = Object.keys(key);
  const out = await readAs('authenticated', u, `SELECT count(*)::int AS n FROM public.${table} WHERE ${w.map((c, i) => `"${c}" = $${i + 1}`).join(' AND ')}`, w.map((c) => key[c]));
  assert.ok(Array.isArray(out), `${table}: the read is answered (${out})`);
  return out[0].n;
}
async function exists(table, key) {
  await owner();
  const w = Object.keys(key);
  return (await one(`SELECT count(*)::int AS n FROM public.${table} WHERE ${w.map((c, i) => `"${c}" = $${i + 1}`).join(' AND ')}`, w.map((c) => key[c]))).n;
}

/**
 * The generic world: person `u` with a marked conversation, a marked Memory and a marked Reading (the bar's own marks),
 * the derived subjects resting on them, and - per covered table - the row specification: `kept` names nothing barred,
 * each of `barred` names one barred reference, each of `open` names a barred id through a DECLARED not-hidden reference.
 */
async function genericWorld() {
  const [u, stranger] = [await human(), await human()];
  await relax();
  const bar = { s: randomUUID(), m: randomUUID(), r: randomUUID() };
  const keep = { s: randomUUID(), m: randomUUID(), m2: randomUUID(), r: randomUUID(), gap: randomUUID(), event: randomUUID() };
  await mark(u, 'SESSION', bar.s);
  await mark(u, 'MEMORY', bar.m);
  await mark(u, 'READING', bar.r);
  // The derived subjects: an evaluation of the barred Reading, three gaps about it (one per relation of the erasure), a
  // measurement event taken in the marked conversation.
  const evaluation = (await put('confidence_evaluations', u, { target_id: bar.r })).id;
  const gapByList = (await put('information_gaps', u, { related_hypothesis_ids: [bar.r] })).id;
  const gapByLink = (await put('information_gaps', u, { related_hypothesis_ids: [] })).id;
  await replica(() => q('INSERT INTO public.information_gap_hypotheses (gap_id, hypothesis_id, user_id) VALUES ($1, $2, $3)', [gapByLink, bar.r, u]));
  const event = (await put('him_measurement_events', u, { context_kind: 'CONVERSATION_SESSION', context_id: bar.s })).id;
  const session = (cols) => ({ kept: { session_id: keep.s }, barred: [{ session_id: bar.s }], ...cols });
  const memory = { kept: { memory_id: keep.m }, barred: [{ memory_id: bar.m }] };
  const reading = { kept: { hypothesis_id: keep.r }, barred: [{ hypothesis_id: bar.r }] };
  const him = { kept: { context_kind: 'CONVERSATION_SESSION', context_id: keep.s }, barred: [{ context_id: bar.s }],
    open: [{ context_kind: 'GOAL', context_id: bar.s }] };
  const spec = {
    conversation_sessions: { kept: {}, barred: [{ id: bar.s }] },
    conversation_turns: session({}),
    conversation_call_turns: session({}),
    memory_control_commands: session({ open: [{ target_memory_id: bar.m, result_memory_id: bar.m, candidate_memory_ids: [bar.m] }] }),
    background_memory_commands: session({ open: [{ target_memory_id: bar.m, new_memory_id: bar.m }] }),
    memories: { kept: {}, barred: [{ id: bar.m }] },
    memory_equivalence_dispositions: { kept: { memory_id: keep.m, primary_memory_id: keep.m2 }, barred: [{ memory_id: bar.m }, { primary_memory_id: bar.m }] },
    memory_person_labels: memory,
    memory_retrieval_profiles: memory,
    memory_retrieval_terms: memory,
    memory_subject_attributions: memory,
    memory_typed_confirmations: memory,
    hypotheses: { kept: {}, barred: [{ id: bar.r }], open: [{ competing_hypothesis_ids: [bar.r] }] },
    hypothesis_updates: { kept: { hypothesis_id: keep.r, evidence_id: `memory:${keep.m}` }, barred: [{ hypothesis_id: bar.r }, { evidence_id: `memory:${bar.m}` }] },
    hypothesis_lifecycle_transitions: reading,
    hypothesis_evidence_withdrawal_reevaluations: reading,
    understanding_contests: reading,
    understanding_discussion_focus: reading,
    confidence_evaluations: { kept: { target_id: keep.r }, barred: [{ target_id: bar.r }], open: [{ alternative_hypothesis_ids: [bar.r] }] },
    information_gaps: { kept: { related_hypothesis_ids: [keep.r] }, barred: [{ related_hypothesis_ids: [bar.r] }, { confidence_evaluation_id: evaluation }] },
    question_candidates: { kept: { target_hypothesis_ids: [keep.r], information_gap_id: keep.gap },
      barred: [{ target_hypothesis_ids: [bar.r] }, { information_gap_id: gapByList }, { information_gap_id: gapByLink }] },
    him_measurement_events: him,
    him_measurement_observations: him,
    him_calculation_results: him,
    him_calibration_evaluations: him,
    him_metric_snapshots: him,
    him_energy_calculation_supersessions: { kept: { measurement_event_id: keep.event }, barred: [{ measurement_event_id: event }] },
  };
  assert.deepEqual(names(spec), names(COVERED), 'the generic world specifies every covered table');
  return { u, stranger, bar, spec };
}

// ------------------------------------------------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 THE EXHAUSTIVE CENSUS: every relation a signed-in person reads is covered or exempt by name; nothing weakened; the path governed', async () => {
    await owner();
    const exposed = await rows(`SELECT n.nspname AS schema, c.relname AS name, c.relkind::text AS kind, c.relrowsecurity AS rls, coalesce(c.reloptions, '{}') AS options
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
         AND has_schema_privilege('authenticated', n.oid, 'USAGE') AND has_table_privilege('authenticated', c.oid, 'SELECT') ORDER BY 1, 2`);
    assert.deepEqual([...new Set(exposed.map((r) => r.schema))], ['public'], 'a signed-in person reads tables in schema public only');
    assert.deepEqual(exposed.filter((r) => r.kind !== 'v').map((r) => r.name), [...names(COVERED), ...names(EXEMPT)].sort(),
      'every table a signed-in person can read is covered by the read bar or exempt with a reason - a new exposed table must be placed in one of the two lists');
    assert.deepEqual(exposed.filter((r) => r.kind === 'v').map((r) => r.name), [...VIEWS], 'the exposed views are the two HIM views');
    for (const v of exposed.filter((r) => r.kind === 'v')) {
      assert.ok(v.options.includes('security_invoker=true'), `${v.name} reads as its caller (it inherits the bar)`);
      const rests = (await rows(`SELECT DISTINCT c.relname AS name, EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'user_id') AS personal
          FROM pg_rewrite w JOIN pg_depend d ON d.objid = w.oid AND d.classid = 'pg_rewrite'::regclass AND d.refclassid = 'pg_class'::regclass
          JOIN pg_class c ON c.oid = d.refobjid WHERE w.ev_class = $1::regclass AND c.oid <> w.ev_class AND c.relkind IN ('r', 'p', 'v')`, [`public.${v.name}`]));
      assert.ok(rests.length > 0, `${v.name}: its tables are found`);
      for (const t of rests.filter((x) => x.personal)) assert.ok(t.name in COVERED || VIEWS.includes(t.name), `${v.name} rests on ${t.name}, which the bar covers`);
    }
    assert.equal((await one(`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind IN ('r', 'p', 'v', 'm') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
          AND has_schema_privilege('anon', n.oid, 'USAGE') AND has_table_privilege('anon', c.oid, 'SELECT')`)).n, 0, 'anon reads no table');
    // The policies: one restrictive read bar per covered table, the one permissive owner policy untouched on every table.
    const policies = await rows(`SELECT c.relname AS tbl, p.polname AS name, p.polpermissive AS permissive, p.polcmd::text AS cmd,
          ARRAY(SELECT r.rolname::text FROM pg_roles r WHERE r.oid = ANY (p.polroles)) AS roles, pg_get_expr(p.polqual, p.polrelid) AS qual, p.polwithcheck IS NULL AS no_check
        FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid WHERE c.relnamespace = 'public'::regnamespace AND c.relname = ANY ($1::text[]) ORDER BY 1, 2`,
    [[...names(COVERED), ...names(EXEMPT)]]);
    const OWNER_QUAL = /^\((?:user_id|id) = \( SELECT auth\.uid\(\) AS uid\)\)$/u;
    for (const t of exposed.filter((r) => r.kind !== 'v')) {
      const mine = policies.filter((p) => p.tbl === t.name);
      assert.equal(t.rls, true, `${t.name}: row security stays on`);
      const permissive = mine.filter((p) => p.permissive);
      assert.equal(permissive.length, 1, `${t.name}: its one permissive policy, no other`);
      assert.deepEqual([permissive[0].cmd, permissive[0].roles, OWNER_QUAL.test(permissive[0].qual)], ['r', ['authenticated'], true], `${t.name}: the owner policy is unchanged (${permissive[0].qual})`);
      const restrictive = mine.filter((p) => !p.permissive);
      if (t.name in EXEMPT) { assert.deepEqual(restrictive, [], `${t.name} is exempt: ${EXEMPT[t.name]}`); continue; }
      assert.equal(restrictive.length, 1, `${t.name}: one read bar`);
      const [bar] = restrictive;
      assert.deepEqual([bar.name, bar.cmd, bar.roles, bar.no_check], [`${t.name}_owner_read_bar`, 'r', ['authenticated'], true], `${t.name}: restrictive, SELECT, TO authenticated`);
      assert.match(bar.qual, /^\(.* IS NOT TRUE\)$/su, `${t.name}: NULL-safe (a row without the reference stays readable)`);
      const reads = [...bar.qual.matchAll(/\( SELECT owner_read_bar_private\.(my_barred_(?:ids|refs)_v1\('[A-Z_]+')::text\) AS my_barred_(?:ids|refs)_v1\)/gu)].map((m) => m[1]);
      assert.deepEqual([...new Set(reads)].sort(), [...COVERED[t.name]].sort(), `${t.name}: the bar it reads, each through an uncorrelated sub-select (${bar.qual})`);
      assert.equal((bar.qual.match(/my_barred_/gu) ?? []).length, reads.length * 2, `${t.name}: no other read of the bar outside a sub-select`);
      assert.doesNotMatch(bar.qual, /cognition_private|auth\.uid/u, `${t.name}: the policy names no private relation and no person`);
      // No write path of its own.
      const w = await one(`SELECT has_table_privilege('authenticated', $1::regclass, 'INSERT') OR has_table_privilege('authenticated', $1::regclass, 'UPDATE')
          OR has_table_privilege('authenticated', $1::regclass, 'DELETE') AS writes`, [`public.${t.name}`]);
      assert.equal(w.writes, false, `${t.name}: a signed-in person holds SELECT only (the bar cannot break a write of its own)`);
    }
    assert.equal((await one("SELECT count(*)::int AS n FROM pg_policy WHERE polname LIKE '%\\_owner\\_read\\_bar'")).n, names(COVERED).length, 'no read bar outside the covered tables');
    // The governed definer path.
    const fns = await rows(`SELECT p.oid::regprocedure::text AS sig, p.prosecdef AS definer, pg_get_userbyid(p.proowner) AS owner, p.provolatile::text AS vol, p.proconfig AS config,
          pg_get_function_arguments(p.oid) AS args,
          ARRAY(SELECT r FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) r WHERE has_function_privilege(r, p.oid, 'EXECUTE')) AS may
        FROM pg_proc p WHERE p.pronamespace = 'owner_read_bar_private'::regnamespace ORDER BY 1`);
    assert.deepEqual(fns.map((f) => f.sig), [`${IDS}(text)`, `${REFS}(text)`], 'the schema holds the two functions only');
    for (const f of fns) {
      assert.deepEqual([f.definer, f.owner, f.vol, f.config, f.may, f.args], [true, 'postgres', 's', ['search_path=""'], ['authenticated'], 'p_kind text'],
        `${f.sig}: a STABLE definer, pinned search path, executed by authenticated only, no person parameter`);
      assert.equal((await rows(`SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
          WHERE p.oid = $1::regprocedure AND a.grantee = 0`, [f.sig])).length, 0, `${f.sig}: no PUBLIC entry`);
    }
    const schema = await one(`SELECT has_schema_privilege('authenticated', 'owner_read_bar_private', 'USAGE') AS a, has_schema_privilege('anon', 'owner_read_bar_private', 'USAGE') AS n,
        has_schema_privilege('service_role', 'owner_read_bar_private', 'USAGE') AS s, has_schema_privilege('authenticated', 'cognition_private', 'USAGE') AS c,
        (SELECT count(*)::int FROM pg_class c WHERE c.relnamespace = 'owner_read_bar_private'::regnamespace) AS relations,
        (SELECT count(*)::int FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
            AND (has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE'))) AS leaked`);
    assert.deepEqual(schema, { a: true, n: false, s: false, c: false, relations: 0, leaked: 0 },
      'the schema: authenticated may use it, nobody else; it holds no relation; cognition_private stays closed to every application role');
    assert.equal((await rows(`SELECT 1 FROM pg_db_role_setting s CROSS JOIN LATERAL unnest(s.setconfig) c WHERE c ~ '^pgrst\\.db_schemas=' AND c ~ 'owner_read_bar_private'`)).length, 0,
      'the Data API is not configured to expose the schema');
  });
}

// ------------------------------------------------------------------------------------------------------------ behaviour
async function verifyBehaviour(scenario) {
  await scenario('C1 PER QUERY, NOT PER ROW: InitPlans only, and one call of the definer per statement over several rows', async () => {
    const u = await human();
    const s = randomUUID();
    await owner();
    await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [s, u]);
    const turns = [randomUUID(), randomUUID(), randomUUID()];
    for (const t of turns) await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [t, s, u, PLACEHOLDER]);
    await mark(u, 'SESSION', randomUUID());
    for (const table of names(COVERED)) {
      const plan = (await readAs('authenticated', u, `EXPLAIN (COSTS OFF) SELECT * FROM public.${table}`)).map((r) => r['QUERY PLAN']).join('\n');
      assert.match(plan, /InitPlan/u, `${table}: the bar is an InitPlan`);
      assert.doesNotMatch(plan, /SubPlan/u, `${table}: no per-row sub-plan`);
    }
    await q("SET LOCAL track_functions = 'all'");
    const calls = async () => Number((await one("SELECT coalesce(sum(calls), 0) AS n FROM pg_stat_xact_user_functions WHERE schemaname = 'owner_read_bar_private'")).n);
    const before = await calls();
    const read = await readAs('authenticated', u, 'SELECT id FROM public.conversation_turns ORDER BY 1');
    assert.deepEqual(read.map((r) => r.id), [...turns].sort(), 'the person reads every turn of the conversation');
    assert.equal(await calls() - before, 1, 'one call of the definer for the whole statement, not one per row');
  });

  await scenario('L1 NOTHING ABOUT ANYONE ELSE: no person parameter; a stranger and a caller without a person get the empty set; anon and service_role refused', async () => {
    const w = await genericWorld();
    const ask = async (role, u) => {
      const out = {};
      for (const k of ID_KINDS) out[k] = await readAs(role, u, `SELECT ${IDS}($1)::text[] AS x`, [k]);
      for (const k of REF_KINDS) out[k] = await readAs(role, u, `SELECT ${REFS}($1) AS x`, [k]);
      return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Array.isArray(v) ? v[0].x : v]));
    };
    const mine = await ask('authenticated', w.u);
    assert.deepEqual([mine.SESSION, mine.MEMORY, mine.READING], [[w.bar.s], [w.bar.m], [w.bar.r]], 'the owner: exactly the bar\'s own ids');
    assert.deepEqual([mine.SESSION_CONTEXT, mine.MEMORY_EVIDENCE], [[w.bar.s], [`memory:${w.bar.m}`]], 'the owner: the same ids as references');
    assert.ok(mine.INFORMATION_GAP.length > 0 && mine.HIM_MEASUREMENT_EVENT.length > 0, 'the owner: the derived subjects');
    const empty = Object.fromEntries([...ID_KINDS, ...REF_KINDS].map((k) => [k, []]));
    assert.deepEqual(await ask('authenticated', w.stranger), empty, 'another signed-in person: the empty set of every kind');
    assert.deepEqual(await ask('authenticated', null), empty, 'authenticated without a person: the empty set');
    for (const role of ['anon', 'service_role']) {
      assert.deepEqual([...new Set(Object.values(await ask(role, w.u)))], ['42501'], `${role} is refused (permission denied)`);
    }
    assert.equal(await readAs('authenticated', w.u, `SELECT ${IDS}('THREAD')`), '22023', 'a kind the bar does not answer is refused');
    assert.equal(await readAs('authenticated', w.u, `SELECT ${REFS}('SESSION')`), '22023', 'the same for the references');
  });

  await scenario('G1 EVERY COVERED TABLE as authenticated: an unbarred row is read, each barred reference hides it, restored it is read; a stranger reads none', async () => {
    const w = await genericWorld();
    for (const [table, s] of Object.entries(w.spec)) {
      let key = await put(table, w.u, s.kept);
      assert.equal(await seen(table, key, w.u), 1, `${table}: a row naming nothing barred is read by its owner`);
      assert.equal(await seen(table, key, w.stranger), 0, `${table}: not by another person`);
      for (const b of s.barred) {
        const restore = Object.fromEntries(Object.keys(b).map((c) => [c, c in key ? key[c] : s.kept[c] ?? null]));
        key = await set(table, key, b);
        assert.equal(await exists(table, key), 1, `${table} ${JSON.stringify(Object.keys(b))}: the row exists`);
        assert.equal(await seen(table, key, w.u), 0, `${table} ${JSON.stringify(Object.keys(b))}: naming a barred subject, it is NOT read by its owner`);
        key = await set(table, key, restore);
        assert.equal(await seen(table, key, w.u), 1, `${table} ${JSON.stringify(Object.keys(b))}: restored, it is read again`);
      }
      for (const o of s.open ?? []) {
        await set(table, key, o);
        assert.equal(await seen(table, key, w.u), 1, `${table} ${JSON.stringify(Object.keys(o))}: a declared not-hidden reference leaves the row readable`);
      }
    }
  });

  await scenario('R1 THE REAL PATH: a deleted conversation and a deleted Reading are hidden from the commit; the kept rows read as before; the erasure finishes', async () => {
    const w = await realWorld();
    const before = await realView(w);
    assert.deepEqual(before, { sessions: [w.s1, w.s2].sort(), turns: [...w.t1, ...w.t2].sort(), commands: [w.command], memories: [w.formed, w.other].sort(),
      readings: [w.r1, w.r2, w.r3].sort(), updates: [w.update2, w.update3].sort() }, 'before any deletion the owner reads all of it');
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    assert.equal(run.state, 'EXPANDED', 'the run is open: nothing is erased yet');
    await owner();
    assert.equal((await one('SELECT count(*)::int AS n FROM public.conversation_turns WHERE session_id = $1', [w.s1])).n, w.t1.length, 'the deleted conversation\'s turns still exist');
    assert.equal((await one('SELECT count(*)::int AS n FROM public.memories WHERE id = $1', [w.formed])).n, 1, 'the Memory formed in it still exists');
    assert.equal((await one('SELECT count(*)::int AS n FROM public.hypotheses WHERE id = $1', [w.r1])).n, 1, 'its Reading still exists');
    const during = await realView(w);
    assert.deepEqual(during, { sessions: [w.s2], turns: [...w.t2].sort(), commands: [], memories: [w.other], readings: [w.r2, w.r3].sort(), updates: [w.update2, w.update3].sort() },
      'from the commit: the conversation, its turns, its command row, the Memory formed in it and its Reading are not read; everything kept is');
    const listed = await readAs('authenticated', w.u, 'SELECT id FROM public.list_conversation_sessions_v1(50)');
    assert.ok(Array.isArray(listed) && listed.some((p) => p.id === w.s2) && !listed.some((p) => p.id === w.s1), 'the API\'s own invoker reader still lists the kept conversation');
    // A Reading deleted by its own command.
    assert.equal(await del(w.u, 'READING', w.r3), 'DELETED');
    const after3 = await realView(w);
    assert.deepEqual([after3.readings, after3.updates], [[w.r2], [w.update2]], 'the deleted Reading and its update are hidden; the other Reading and its update are read');
    // The erasure is not subject to the policies: both runs finish.
    assert.equal(await erase(run.id), 'ERASED', 'the conversation\'s erasure finishes');
    assert.equal(await erase((await runOf(w.u, 'READING', w.r3)).id), 'ERASED', 'the Reading\'s erasure finishes');
    await owner();
    assert.equal((await one('SELECT count(*)::int AS n FROM public.conversation_turns WHERE session_id = $1', [w.s1])).n, 0, 'the erasure erased the turns (it read them)');
    const after = await realView(w);
    assert.deepEqual(after, { sessions: [w.s2], turns: [...w.t2].sort(), commands: [], memories: [w.other], readings: [w.r2], updates: [w.update2] },
      'after the runs the kept rows are read exactly as before');
  });
}

// ----------------------------------------------------------------------------------------------- the real path's world
async function srv(sql, v = []) {
  await asRole('service_role');
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
const del = async (u, kind, id) => (await srv('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, gen_random_uuid(), $2, $3)', [u, kind, id]))[0].outcome;
const runOf = async (u, kind, id) => one('SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]);
async function erase(run) {
  for (let i = 1; i <= 40; i += 1) {
    const [r] = await srv('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r.outcome;
  }
  throw new Error('the erasure did not finish in 40 passes');
}
/**
 * Real rows (every constraint in force): conversation s1 (to delete) and s2 (kept), their turns; a Memory formed in s1 (its
 * command row) and another Memory; Reading r1 formed in s1 (its scope), r2 and r3 personal, each of r2 / r3 with one update.
 */
async function realWorld() {
  const u = await human();
  const out = { u, t1: [], t2: [] };
  for (const [name, list] of [['s1', out.t1], ['s2', out.t2]]) {
    out[name] = randomUUID();
    await owner();
    await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [out[name], u]);
    for (let i = 0; i < 2; i += 1) {
      list.push(randomUUID());
      await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [list.at(-1), out[name], u, PLACEHOLDER]);
    }
  }
  for (const name of ['formed', 'other']) {
    out[name] = randomUUID();
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [out[name], u, `${PLACEHOLDER} ${name}`]);
  }
  out.command = randomUUID();
  await replica(() => q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
      VALUES ($1, $2, $3, $4, 'REMEMBER', 'REMEMBERED', $5)`, [out.command, u, out.s1, out.t1[0], out.formed]));
  for (const [name, scope] of [['r1', `CONVERSATION_SESSION:${out.s1}`], ['r2', 'PERSONAL'], ['r3', 'PERSONAL']]) {
    out[name] = randomUUID();
    await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
        VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', $4, 'SYSTEM_GENERATED', 'CANDIDATE', '{}', '{}')`, [out[name], u, `${PLACEHOLDER} ${name}`, scope]));
  }
  for (const [name, r] of [['update2', out.r2], ['update3', out.r3]]) {
    out[name] = randomUUID();
    await replica(() => q(`INSERT INTO public.hypothesis_updates (id, user_id, hypothesis_id, before_version, after_version, evidence_id, evidence_role, source)
        VALUES ($1, $2, $3, 1, 2, $4, 'SUPPORTING', 'QANDEEL_HYPOTHESIS_UPDATE_LOOP')`, [out[name], u, r, `memory:${out.other}`]));
  }
  return out;
}
/** What the person reads of the real world through the tables, as `authenticated`. */
async function realView(w) {
  const ids = async (sql) => {
    const out = await readAs('authenticated', w.u, sql);
    assert.ok(Array.isArray(out), `the read is answered (${out})`);
    return out.map((r) => r.id).sort();
  };
  return {
    sessions: await ids('SELECT id FROM public.conversation_sessions'),
    turns: await ids('SELECT id FROM public.conversation_turns'),
    commands: await ids('SELECT id FROM public.memory_control_commands'),
    memories: await ids('SELECT id FROM public.memories'),
    readings: await ids('SELECT id FROM public.hypotheses'),
    updates: await ids('SELECT id FROM public.hypothesis_updates'),
  };
}

// ------------------------------------------------------------------------------------------------------------- controls
async function dropPolicies() {
  await owner();
  for (const table of names(COVERED)) await q(`DROP POLICY "${table}_owner_read_bar" ON public.${table}`);
}
async function verifyControls(scenario) {
  await scenario('N1 NEGATIVE CONTROL: the read bars dropped - every barred row of G1 is read by its owner (G1 fails without 0273)', async () => {
    const w = await genericWorld();
    const placed = [];
    for (const [table, s] of Object.entries(w.spec)) {
      for (const b of s.barred) {
        const key = await set(table, await put(table, w.u, s.kept), b);
        assert.equal(await seen(table, key, w.u), 0, `${table}: hidden with 0273`);
        placed.push([table, key]);
        if (Object.keys(key).some((c) => c in b) || Object.keys(key).includes('user_id')) break;
      }
    }
    await dropPolicies();
    for (const [table, key] of placed) assert.equal(await seen(table, key, w.u), 1, `${table}: without the read bar its owner reads the barred row (the gap QAN-BL-INTEL-26 names)`);
  });
  await scenario('N2 NEGATIVE CONTROL: the real path without the read bars - the deleted conversation\'s turns and Memory are read during the run', async () => {
    const w = await realWorld();
    await dropPolicies();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    assert.equal((await runOf(w.u, 'SESSION', w.s1)).state, 'EXPANDED', 'the run is open');
    const during = await realView(w);
    assert.ok(w.t1.every((t) => during.turns.includes(t)) && during.sessions.includes(w.s1) && during.memories.includes(w.formed) && during.readings.includes(w.r1),
      'without 0273 the deleted conversation, its turns, its Memory and its Reading are read by their owner during the run (R1 fails)');
  });
}

runVerifier('0273', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '180s'");
  await owner();
  const report = createScenarioReport('0273', { query: q, restore: () => owner() });
  const only = process.env.VERIFY_0273_ONLY ? new RegExp(process.env.VERIFY_0273_ONLY, 'u') : null;
  const scenario = async (name, body) => {
    if (only && !only.test(name)) return;
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };
  setStage('catalogue');
  if (!only) await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(scenario);
  setStage('controls');
  await verifyControls(scenario);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
