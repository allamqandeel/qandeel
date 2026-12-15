// INTEL-SEMANTIC-REVIEW-01 (ISR-01) DEC-12 - the READ-ONLY dry run of the historical FORGET tombstones' erasure.
//
// The Product Owner (Stage 1 Completion Decisions, 2026-12-15, DEC-12): "The actual deletion of the content of Memories the
// person asked to forget is approved. Dry run first." This module answers, on ANY database of the product (with or without
// the 0235+ objects), what the governed erasure of those Memories would delete - AGGREGATES ONLY: no id, no content, no
// person is ever returned; persons are pseudonymised P1, P2, ... in descending order of their tombstones.
//
// Scope (the same as cognition_private.historical_forget_tombstones_v1, 0245): every FORGET deletion record - typed / spoken
// (memory_control_commands FORGET / FORGOTTEN) and the capture's (background_memory_commands FORGET) - created before 0244's
// install instant (every record, when 0244 is absent) whose target is not already marked. Integrity verdict per tombstone:
// BIND (the target exists, is the person's own, and is DELETED), TARGET_MISSING, TARGET_OF_ANOTHER_PERSON,
// TARGET_NOT_DELETED, ALREADY_BOUND - only BIND would ever be erased.
//
// What the real run would delete: 0237's OWNER_DELETION closure of the BIND targets (whole version chains, recorded
// equivalents, covered compounds, to a fixpoint), every row of every table that references a closure Memory by a
// memory-id column (counted per table, discovered from the catalogue), and the Readings citing them that have no remaining
// support (another live Memory outside the closure, or a topic binding) - 0237's multi-source rule. Independent evidence is
// reported as the Readings kept by that rule and the person's live Memories restating the same words (never touched).
//
// Every statement runs inside one READ ONLY transaction that is rolled back.

const exists = async (client, rel) => (await client.query('SELECT to_regclass($1) IS NOT NULL AS e', [rel])).rows[0].e;
const fnExists = async (client, fn) => (await client.query('SELECT to_regprocedure($1) IS NOT NULL AS e', [fn])).rows[0].e;
const countBy = (items, key) => items.reduce((acc, x) => { acc[x[key]] = (acc[x[key]] ?? 0) + 1; return acc; }, {});

/** The tombstones with their verdicts (ids stay inside this module). */
async function tombstones(client) {
  const installed = await fnExists(client, 'cognition_private.person_commands_installed_at_v1()');
  const cutoff = installed ? 'cognition_private.person_commands_installed_at_v1()' : "'infinity'::timestamptz";
  const marks = await exists(client, 'cognition_private.suppression_marks');
  const background = await exists(client, 'public.background_memory_commands');
  const sql = `
    SELECT d.user_id, d.subject_id, d.source,
           CASE WHEN m.id IS NULL THEN 'TARGET_MISSING'
                WHEN m.user_id <> d.user_id THEN 'TARGET_OF_ANOTHER_PERSON'
                WHEN m.status <> 'DELETED' THEN 'TARGET_NOT_DELETED'
                ${marks ? `WHEN EXISTS (SELECT 1 FROM cognition_private.suppression_marks s
                             WHERE s.user_id = d.user_id AND s.subject_kind = 'MEMORY' AND s.subject_id = d.subject_id) THEN 'ALREADY_BOUND'` : ''}
                ELSE 'BIND' END AS verdict
      FROM (SELECT c.user_id, c.target_memory_id AS subject_id, 'TYPED_OR_SPOKEN' AS source FROM public.memory_control_commands c
             WHERE c.kind = 'FORGET' AND c.outcome = 'FORGOTTEN' AND c.target_memory_id IS NOT NULL AND c.created_at < ${cutoff}
            ${background ? `UNION ALL SELECT b.user_id, b.target_memory_id, 'CAPTURE' FROM public.background_memory_commands b
             WHERE b.kind = 'FORGET' AND b.target_memory_id IS NOT NULL AND b.created_at < ${cutoff}` : ''}) d
      LEFT JOIN public.memories m ON m.id = d.subject_id`;
  return { installed, rows: (await client.query(sql)).rows };
}

/** 0237's OWNER_DELETION closure of a person's Memories (chains, equivalents, covered compounds), to a fixpoint. */
async function closure(client, user, ids) {
  const has = {
    equivalence: await exists(client, 'public.memory_equivalence_dispositions'),
    coverage: await exists(client, 'public.memory_compound_coverages'),
    compound: await exists(client, 'public.memory_compound_dispositions'),
  };
  let set = [...new Set(ids)];
  for (let i = 0; i < 100; i += 1) {
    const parts = [`SELECT m.id FROM public.memories m WHERE m.user_id = $1 AND (m.id = ANY ($2) OR m.supersedes_memory_id = ANY ($2)
                     OR m.id IN (SELECT x.supersedes_memory_id FROM public.memories x WHERE x.id = ANY ($2)))`];
    if (has.equivalence) {
      parts.push('SELECT d.memory_id FROM public.memory_equivalence_dispositions d WHERE d.user_id = $1 AND d.primary_memory_id = ANY ($2)');
      parts.push('SELECT d.primary_memory_id FROM public.memory_equivalence_dispositions d WHERE d.user_id = $1 AND d.memory_id = ANY ($2) AND d.primary_memory_id IS NOT NULL');
    }
    if (has.coverage) parts.push('SELECT c.compound_memory_id FROM public.memory_compound_coverages c WHERE c.user_id = $1 AND c.covering_memory_ids && $2::uuid[]');
    if (has.compound) parts.push('SELECT d.compound_memory_id FROM public.memory_compound_dispositions d WHERE d.user_id = $1 AND d.cause_memory_id = ANY ($2)');
    const found = (await client.query(parts.join(' UNION '), [user, set])).rows.map((r) => Object.values(r)[0]).filter(Boolean);
    const next = [...new Set([...set, ...found])];
    if (next.length === set.length) return set;
    set = next;
  }
  return set;
}

/** Tables (outside public.memories) with a memory-id column, discovered from the catalogue. */
async function referencingColumns(client) {
  return (await client.query(`
    SELECT c.table_schema AS s, c.table_name AS t, c.column_name AS col, c.data_type AS type
      FROM information_schema.columns c JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
     WHERE t.table_type = 'BASE TABLE' AND c.table_schema IN ('public', 'cognition_private', 'personal_data_private', 'replay_private', 'voice_private')
       AND (c.column_name ~ 'memory_id$' OR c.column_name ~ 'memory_ids$') AND c.udt_name IN ('uuid', '_uuid')
       AND NOT (c.table_schema = 'public' AND c.table_name = 'memories')
     ORDER BY 1, 2, 3`)).rows;
}

/**
 * The dry run. `client` is a connected pg client; the database is never written (READ ONLY, rolled back).
 * Returns content-free aggregates.
 */
export async function dryRunForgetTombstones(client) {
  await client.query('BEGIN TRANSACTION READ ONLY');
  try {
    const { installed, rows } = await tombstones(client);
    const columns = await referencingColumns(client);
    const hypotheses = await exists(client, 'public.hypotheses');
    const bindings = await exists(client, 'public.thread_reading_bindings');
    const byPerson = new Map();
    for (const r of rows) {
      if (!byPerson.has(r.user_id)) byPerson.set(r.user_id, []);
      byPerson.get(r.user_id).push(r);
    }
    const ordered = [...byPerson.entries()].sort((x, y) => y[1].length - x[1].length || (x[0] < y[0] ? -1 : 1));
    const persons = [];
    const totals = { memories: 0, readingsErased: 0, readingsKept: 0, restatements: 0, perTable: {} };
    for (const [index, [user, list]] of ordered.entries()) {
      const targets = [...new Set(list.filter((x) => x.verdict === 'BIND').map((x) => x.subject_id))];
      const entry = { person: `P${index + 1}`, tombstones: list.length, bySource: countBy(list, 'source'), byVerdict: countBy(list, 'verdict'),
        duplicateTargets: list.length - new Set(list.map((x) => x.subject_id)).size };
      if (targets.length > 0) {
        const all = await closure(client, user, targets);
        const memories = (await client.query('SELECT count(*)::int n, count(*) FILTER (WHERE status = \'DELETED\')::int d FROM public.memories WHERE user_id = $1 AND id = ANY ($2)', [user, all])).rows[0];
        const perTable = {};
        for (const col of columns) {
          const cond = col.type === 'ARRAY' ? `"${col.col}" && $1::uuid[]` : `"${col.col}" = ANY ($1)`;
          const n = (await client.query(`SELECT count(*)::int n FROM "${col.s}"."${col.t}" WHERE ${cond}`, [all])).rows[0].n;
          if (n > 0) perTable[`${col.s}.${col.t}.${col.col}`] = n;
        }
        let readings = { erased: 0, kept: 0 };
        if (hypotheses) {
          const links = all.map((id) => `memory:${id}`);
          readings = (await client.query(`
            SELECT count(*) FILTER (WHERE NOT supported)::int erased, count(*) FILTER (WHERE supported)::int kept FROM (
              SELECT EXISTS (SELECT 1 FROM unnest(h.supporting_evidence_ids) e JOIN public.memories m ON m.user_id = $1 AND e = 'memory:' || m.id::text
                              WHERE NOT (m.id = ANY ($3)) AND m.status <> 'DELETED')
                     ${bindings ? 'OR EXISTS (SELECT 1 FROM public.thread_reading_bindings b WHERE b.user_id = $1 AND b.hypothesis_id = h.id)' : ''} AS supported
                FROM public.hypotheses h WHERE h.user_id = $1 AND (h.supporting_evidence_ids || h.contradicting_evidence_ids) && $2::text[]) x`,
          [user, links, all])).rows[0];
        }
        const restatements = (await client.query(`SELECT count(*)::int n FROM public.memories live WHERE live.user_id = $1 AND live.status <> 'DELETED'
            AND NOT (live.id = ANY ($2)) AND lower(btrim(live.content)) IN (SELECT lower(btrim(t.content)) FROM public.memories t WHERE t.id = ANY ($3))`,
        [user, all, targets])).rows[0].n;
        entry.wouldErase = { memories: memories.n, memoriesNotDeleted: memories.n - memories.d, closureBeyondTargets: memories.n - targets.length,
          readingsRestingOnlyOnThem: readings.erased, referencingRows: perTable };
        entry.independentEvidence = { readingsKeptByRemainingSupport: readings.kept, liveRestatementsKept: restatements };
        totals.memories += memories.n;
        totals.readingsErased += readings.erased;
        totals.readingsKept += readings.kept;
        totals.restatements += restatements;
        for (const [k, n] of Object.entries(perTable)) totals.perTable[k] = (totals.perTable[k] ?? 0) + n;
      }
      persons.push(entry);
    }
    const deletedWithoutRecord = (await client.query(`SELECT count(*)::int n FROM public.memories m WHERE m.status = 'DELETED'
        AND NOT EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.target_memory_id = m.id AND c.kind = 'FORGET')
        ${await exists(client, 'public.background_memory_commands') ? "AND NOT EXISTS (SELECT 1 FROM public.background_memory_commands b WHERE b.target_memory_id = m.id AND b.kind = 'FORGET')" : ''}`)).rows[0].n;
    return {
      readOnly: true,
      cutoff: installed ? 'BEFORE_0244_INSTALL_INSTANT' : 'ALL_RECORDS (0244 absent)',
      objects0235Plus: { marks: await exists(client, 'cognition_private.suppression_marks'), operator: await fnExists(client, 'cognition_private.operator_bind_historical_forget_tombstones_v1(boolean,integer)') },
      tombstones: { total: rows.length, persons: persons.length, bySource: countBy(rows, 'source'), byVerdict: countBy(rows, 'verdict') },
      integrity: { anomalies: rows.filter((x) => !['BIND', 'ALREADY_BOUND'].includes(x.verdict)).length,
        deletedMemoriesWithoutForgetRecord: deletedWithoutRecord },
      wouldErase: { memories: totals.memories, readingsRestingOnlyOnThem: totals.readingsErased, referencingRows: totals.perTable },
      independentEvidenceKept: { readingsKeptByRemainingSupport: totals.readingsKept, liveRestatementsKept: totals.restatements },
      persons,
    };
  } finally {
    await client.query('ROLLBACK');
  }
}
