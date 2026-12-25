// Since 0304 whoever agrees to the analysis is on the one path from that moment. The verifiers of the migrations before it prove what THOSE
// built, for a person as they stood then: agreed, with only the responsibilities the scenario activates. This puts a synthetic person back
// there (around the guards; no product command can).
export async function asBefore0304(q, userId) {
  const inside = (await q('SELECT pg_catalog.pg_current_xact_id_if_assigned() IS NOT NULL AS yes')).rows[0].yes; // a scenario that is rolled back holds its own transaction
  if (!inside) await q('BEGIN');
  try {
    await q("SET LOCAL session_replication_role = 'replica'");
    for (const t of ['activation_modes', 'activation_mode_events', 'unified_people']) await q(`DELETE FROM cognition_private.${t} WHERE user_id = $1`, [userId]);
    await q("SET LOCAL session_replication_role = 'origin'");
    if (!inside) await q('COMMIT');
  } catch (e) { if (!inside) await q('ROLLBACK'); throw e; }
}
