'use strict';
// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1 Stage 3 - the CONTENT-FREE read of what stewardship and the person's corrections
// left in a database (operator-only; never a CI step; never imported by production code). One reader for every Stage 3
// evaluation tool: isr-replay.ts (understanding.json `stage3`), isr-w-dryrun.mjs (before / after snapshots of a W copy) and
// isr-call-harness.ts. Ids, kinds, codes, instants and counts only: no name, gist, statement or unit text is read here.
//
//   stage3Dump(q, user)   q = async (sql, params) => rows, run as the database owner (the ledger is cognition_private)
//
// Columns that arrive in parallel are read only when they exist (information_schema), never assumed:
//   understanding_revisions.detached   0272 - a REATTRIBUTION of one unit to NO topic (contract amendment 1, 2026-12-20:
//                                      there is no DETACHMENT kind; a detachment is a REATTRIBUTION with detached = true)
//   understanding_act_revisions        0281 (contract amendment 2, 2026-12-20: NOT a column of the ledger) - the act table:
//                                      (act_id, revision_ordinal, revision_id UNIQUE -> the ledger, user_id, act_kind, author).
//                                      A revision's act is read by joining it on revision_id; earlier rows have none (NULL).
//   cognition_private.pending_corrections / understanding_notes   0282 (counts only)
// What is absent is reported as absent (`columns`, `tables`), so a measure that needs it says NOT_RECORDED instead of zero.

const SCHEMA = 'ISR01_STAGE3_DUMP_V1';

async function columnsOf(q, schema, table) {
  const rows = await q('SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2', [schema, table]);
  return new Set(rows.map((r) => r.column_name));
}
async function tableExists(q, schema, table) {
  const rows = await q('SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = $2', [schema, table]);
  return rows.length > 0;
}
const iso = (v) => (v === null || v === undefined ? null : new Date(v).toISOString());

/** The ledger rows of one person, content-free (no name_text), oldest first. */
async function revisionsOf(q, user, cols, acts) {
  const extra = [cols.has('detached') ? 'r.detached' : 'false AS detached', acts ? 'a.act_id, a.act_kind, a.author AS act_author' : 'NULL::uuid AS act_id, NULL::text AS act_kind, NULL::text AS act_author'].join(', ');
  const rows = await q(`SELECT r.id, r.seq, r.revision_kind, r.author, r.reason_code, r.thread_id, r.related_thread_id, r.relation, r.subject_cu_id, r.subject_focus_id,
      r.reinstates_revision_id, r.supersedes_revision_id, r.evidence_item_id, r.anchor_session_id, r.source_cu_id, r.committed_at, ${extra}
    FROM cognition_private.understanding_revisions r${acts ? ' LEFT JOIN cognition_private.understanding_act_revisions a ON a.revision_id = r.id' : ''}
   WHERE r.user_id = $1 ORDER BY r.seq`, [user]);
  return rows.map((r) => ({
    id: r.id, seq: Number(r.seq), kind: r.revision_kind, author: r.author, reason: r.reason_code, thread: r.thread_id, related: r.related_thread_id ?? null,
    relation: r.relation ?? null, cu: r.subject_cu_id ?? null, focus: r.subject_focus_id ?? null, reinstates: r.reinstates_revision_id ?? null,
    supersedes: r.supersedes_revision_id ?? null, evidence: r.evidence_item_id ?? null, session: r.anchor_session_id ?? null, sourceCu: r.source_cu_id ?? null,
    at: iso(r.committed_at), detached: r.detached === true, act: r.act_id ?? null, actKind: r.act_kind ?? null, actAuthor: r.act_author ?? null,
  }));
}

/** Every topic's status in the CURRENT projection (0242 / 0253: understanding_status_at_v1 at (NULL, NULL)). */
async function statusOf(q, user) {
  const rows = await q(`SELECT t.id, t.created_at, s.status, s.merged_into_thread_id
    FROM public.conversation_threads t CROSS JOIN LATERAL cognition_private.understanding_status_at_v1($1, t.id, NULL, NULL) s
   WHERE t.user_id = $1 ORDER BY t.created_at, t.id`, [user]);
  return rows.map((r) => ({ thread: r.id, createdAt: iso(r.created_at), status: r.status, mergedInto: r.merged_into_thread_id ?? null }));
}

/** The current attribution of every unit result of the person (0253's projected relation; detached = NULL thread). */
async function currentPlacementOf(q, user) {
  const rows = await q('SELECT x.cu_id, x.thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) x WHERE x.user_id = $1', [user]);
  return rows.map((r) => ({ cu: r.cu_id, thread: r.thread_id ?? null }));
}

async function stage3Dump(q, user) {
  const cols = await columnsOf(q, 'cognition_private', 'understanding_revisions');
  const tables = {
    pendingCorrections: await tableExists(q, 'cognition_private', 'pending_corrections'),
    understandingNotes: await tableExists(q, 'cognition_private', 'understanding_notes'),
    actRevisions: await tableExists(q, 'cognition_private', 'understanding_act_revisions'),
  };
  const count = async (table) => Number((await q(`SELECT count(*)::int AS n FROM cognition_private.${table} WHERE user_id = $1`, [user]))[0].n);
  return {
    schema: SCHEMA,
    // actId: whether acts are recorded (0281's act table), so measures may group by act.
    columns: { detached: cols.has('detached'), actId: tables.actRevisions },
    tables,
    revisions: await revisionsOf(q, user, cols, tables.actRevisions),
    status: await statusOf(q, user),
    unitTimes: (await q('SELECT id, source_role, created_at FROM public.conversation_units WHERE user_id = $1 ORDER BY created_at, id', [user]))
      .map((r) => ({ cu: r.id, role: r.source_role, at: iso(r.created_at) })),
    episodes: (await q('SELECT session_id, ordinal, started_at, boundary_at FROM cognition_private.conversation_episodes WHERE user_id = $1 ORDER BY started_at', [user]))
      .map((r) => ({ session: r.session_id, ordinal: Number(r.ordinal), startedAt: iso(r.started_at), boundaryAt: iso(r.boundary_at) })),
    aliases: (await q('SELECT thread_id, created_at FROM public.conversation_thread_aliases WHERE user_id = $1 ORDER BY id', [user]))
      .map((r) => ({ thread: r.thread_id, at: iso(r.created_at) })),
    pendingCorrections: tables.pendingCorrections ? await count('pending_corrections') : null,
    understandingNotes: tables.understandingNotes ? await count('understanding_notes') : null,
  };
}

module.exports = { SCHEMA, stage3Dump, revisionsOf, statusOf, currentPlacementOf, columnsOf };
