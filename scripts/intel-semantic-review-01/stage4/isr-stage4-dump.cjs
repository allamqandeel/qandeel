// ISR-01 ARC 2 / Stage 4 - what a replay run left of personal knowledge formation and organization, for the observed
// record (STAGE4_CASE_FORMAT.md section 5) and the report. Read-only, owner connection of the DISPOSABLE run database.
// Content (a Memory's text, a Reading's statement, a Picture sentence, key names) is returned for the run's own output
// directory, which is outside the repository; nothing here is logged.
'use strict';

async function stage4Dump(q, user) {
  const safe = (sql) => q(sql, [user]).catch((e) => [{ error: String(e?.message ?? e).split('\n')[0] }]);
  return {
    schema: 'ISR01_STAGE4_DUMP_V1',
    modes: await safe('SELECT responsibility, mode FROM cognition_private.activation_modes WHERE user_id = $1 ORDER BY responsibility'),
    formationActive: (await safe('SELECT cognition_private.formation_active_v1($1) AS v'))[0]?.v ?? null,
    organizationActive: (await safe('SELECT cognition_private.organization_active_v1($1) AS v'))[0]?.v ?? null,
    // Every Memory row of the person, whatever its status: the scorer decides what "retained" and "current" mean.
    memories: await safe(`SELECT m.id, m.type, m.source, m.status, m.content, m.created_at, (m.expires_at IS NOT NULL AND m.expires_at <= clock_timestamp()) AS expired,
        public.memory_subject_v1(m.user_id, m.id) AS subject, p.slot, p.temporal, (p.ended_at IS NOT NULL) AS ended, p.pending_state, p.pending_since, p.pending_closed_at,
        (to_jsonb(p) ->> 'set_aside_at') IS NOT NULL AS set_aside, coalesce(to_jsonb(p) ->> 'importance', to_jsonb(m) ->> 'importance') AS importance,
        (to_jsonb(p) ->> 'asked_at') IS NOT NULL AS asked,
        ARRAY(SELECT k.context_key FROM cognition_private.memory_context_keys k WHERE k.memory_id = m.id ORDER BY k.context_key) AS context_keys,
        (m.id IN (SELECT cognition_private.servable_memory_ids_v1(m.user_id, ARRAY[m.id]))) AS servable
      FROM public.memories m LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
     WHERE m.user_id = $1 ORDER BY m.created_at, m.id`),
    // Content-free: how many topics each Reading is associated with now (the optional association of a formed Reading).
    readingTopics: await safe('SELECT b.hypothesis_id AS reading, count(*)::int AS topics FROM public.thread_reading_bindings b WHERE b.user_id = $1 AND b.unbound_sp IS NULL GROUP BY 1 ORDER BY 1'),
    readings: await safe(`SELECT h.id, h.version, h.status, h.type, h.domain, h.origin, h.statement, h.supporting_evidence_ids, h.contradicting_evidence_ids, h.created_at
      FROM public.hypotheses h WHERE h.user_id = $1 ORDER BY h.created_at, h.id`),
    picture: await safe(`SELECT s.id, s.sentence, s.memory_ids, s.reading_ids, s.episode_id, s.formed_at,
        (s.id IN (SELECT v.id FROM cognition_private.personal_picture_valid_v1($1) v)) AS valid
      FROM cognition_private.personal_picture s WHERE s.user_id = $1 ORDER BY s.formed_at, s.id`),
    episodes: await safe(`SELECT d.id, d.session_id, d.state, d.attempt, d.through_at, d.claimed_at, d.completed_at
      FROM cognition_private.formation_episodes d WHERE d.user_id = $1 ORDER BY d.through_at`),
    captureEffects: await safe(`SELECT f.state, count(*)::int AS n FROM public.post_response_intelligence_effects f
      JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id
     WHERE e.user_id = $1 AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' GROUP BY 1 ORDER BY 1`),
  };
}

/** The rows a checkpoint needs (what stood after a turn): no keys, no Picture. */
async function stage4Checkpoint(q, user) {
  const full = await stage4Dump(q, user);
  return { schema: 'ISR01_STAGE4_CHECKPOINT_V1', memories: full.memories, readings: full.readings };
}

module.exports = { stage4Dump, stage4Checkpoint };
