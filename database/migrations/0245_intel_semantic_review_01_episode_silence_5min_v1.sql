-- =====================================================================================================================
-- 0245 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1 completion, DEC-02: the episode silence is FIVE MINUTES.
--
-- Authority: the Product Owner's Stage 1 completion decisions
-- (docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE1_COMPLETION_DECISIONS_v1.md), DEC-02: "The
-- silence boundary is 5 minutes, not 30. Written and voice runs are split after 5 minutes without interaction, with no loss
-- of knowledge context and no break in topic continuity ... The end of an episode is never the end of a topic". It sets the
-- value 0240 left open (CA-12: "initial value set from the reference set and verified" - 0240 began at a conservative 30
-- minutes, FLAGGED FOR THE PRODUCT OWNER) and that the Product Owner has now set.
--
-- WHAT CHANGES: one value. The silence of the rule EPISODE_V1 (cognition_private.episode_policy.silence_ms) goes from
--   1 800 000 ms to 300 000 ms, through 0240's OWN operator act (cognition_private.operator_set_episode_silence_v1), the
--   way 0240 made it tunable ("held in the database so that it changes without a deployment"); the reason recorded is
--   PO_DEC_02_FIVE_MINUTES. The silence stays tunable (1 minute - 24 hours) by the same act.
--
-- WHAT DOES NOT CHANGE (nothing else is touched; no counted edit is needed, and none is made):
--   - the rule itself (derive_episodes_v1): a CALL IS ONE EPISODE whatever its length or its silences (rule 1); written
--     messages and Voice Notes alike form runs split at gap >= silence (rule 2b; a reply never opens a run); the boundary is
--     last activity + silence, or the start of a call (rule 3). 0240's file and every function it created are unchanged;
--   - the live call: its own 5-minute two-sided silence end (DEC-02, second sentence) is the connection's
--     (apps/api/src/voice/call/live-call.connection.ts, LIVE_CALL_CONVERSATION_SILENCE), not this value - a call stays one
--     episode, and its end (any end reason) closes that episode (CALL_ENDED);
--   - THE END OF AN EPISODE IS NEVER THE END OF A TOPIC (DEC-02, PO-14, CA-12): nothing reads an episode except 0240's own
--     derive / read family and 0237's erasure; nothing that forms, names, ends, splits or reads a topic (conversation_threads
--     and their tables), a Reading or a Memory reads an episode, its boundary or this policy; the 0243 EPISODE_DIGEST is
--     keyed by the episode's conversation (STRUCTURE: the anchor conversation), never by its boundary. A shorter silence
--     makes more episodes of the same evidence; it takes nothing away from any topic or knowledge (verify-migration-0245);
--   - episodes already derived keep the silence they record until their conversation is derived again (0240: "the next
--     derivation of a conversation replaces rows derived with another silence"). Under LEGACY (every person today) nothing
--     derives or reads an episode, so nothing changes in what anyone sees.
--   - no prompt, provider, reply, queue order, permit or latency rule changes here.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE SILENCE: five minutes (DEC-02), through 0240's own operator act
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  r record;
BEGIN
  SELECT * INTO r FROM cognition_private.operator_set_episode_silence_v1(300000, 'PO_DEC_02_FIVE_MINUTES');
  IF r.outcome IS DISTINCT FROM 'CHANGED' OR r.silence_ms IS DISTINCT FROM 300000 THEN
    RAISE EXCEPTION 'ISR-01 0245: the episode silence was not set (%, %)', r.outcome, r.silence_ms;
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT count(*) FROM cognition_private.episode_policy) <> 1
     OR NOT EXISTS (SELECT 1 FROM cognition_private.episode_policy p
                     WHERE p.singleton AND p.rule_version = 'EPISODE_V1' AND p.silence_ms = 300000 AND p.reason = 'PO_DEC_02_FIVE_MINUTES') THEN
    RAISE EXCEPTION 'ISR-01 0245: the episode policy is not EPISODE_V1 at 300000 ms (DEC-02)';
  END IF;
  -- The rule is 0240's, unchanged: a call is one episode, the threshold is inclusive (gap >= silence), a reply never opens.
  IF NOT (SELECT p.prosrc LIKE '%WHEN e.kind = ''CALL'' THEN 1%'
             AND p.prosrc LIKE '%WHEN NOT e.is_reply AND e.at - lag(e.at) OVER w >= (SELECT p.silence FROM params p) THEN 1%'
             AND p.prosrc LIKE '%AND NOT EXISTS (SELECT 1 FROM public.conversation_call_turns ct WHERE ct.turn_id = t.id)),%'
            FROM pg_proc p WHERE p.oid = 'cognition_private.derive_episodes_v1(uuid,uuid,integer)'::regprocedure) THEN
    RAISE EXCEPTION 'ISR-01 0245: the rule EPISODE_V1 is not 0240''s';
  END IF;
  -- Never a gate, never a topic's end: only 0240's family and 0237's erasure read the episodes or their policy.
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE p.prosrc ~ '(conversation_episodes|episode_policy|derive_episodes_v1|materialise_episodes_v1)'
                AND n.nspname || '.' || p.proname NOT IN (
                  'cognition_private.derive_episodes_v1', 'cognition_private.materialise_episodes_v1',
                  'cognition_private.operator_set_episode_silence_v1', 'cognition_private.guard_episode_record_v1',
                  'cognition_private.erasure_step_v1', 'cognition_private.erasure_remaining_v1',
                  'public.server_derive_conversation_episodes_v1', 'public.server_read_conversation_episodes_v1')) THEN
    RAISE EXCEPTION 'ISR-01 0245: something outside 0240''s family and 0237''s erasure reads the episodes';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
              WHERE NOT t.tgisinternal
                AND t.tgrelid NOT IN ('cognition_private.conversation_episodes'::regclass, 'cognition_private.episode_policy'::regclass)
                AND p.prosrc ~ '(conversation_episodes|episode_policy|derive_episodes_v1|materialise_episodes_v1)') THEN
    RAISE EXCEPTION 'ISR-01 0245: a trigger outside the episode tables reads the episodes';
  END IF;
  -- Every earlier counted edit of 0237's live erasure is still present (0238, 0239, 0240, 0242, 0243).
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erasure_understanding_revisions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_episode_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_hearing_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_evidence_items_v1(%')
             AND bool_and(p.prosrc LIKE '%cognition_private.erase_knowledge_embeddings_v1(%' OR p.prosrc LIKE '%cognition_private.erasure_embedding_targeted_v1(%')
            FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0245: 0237''s live erasure lost an earlier counted edit (0238 / 0239 / 0240 / 0242 / 0243)';
  END IF;
END$$;
